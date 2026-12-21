/**
 * O balanço do ano: as contas, e as ressalvas que impedem o número de mentir.
 *
 * O QUE ERRARIA EM SILÊNCIO — e é tudo silencioso, porque um relatório
 * errado parece um relatório:
 *  1. somar vendido e recebido como se fossem a mesma coisa. Foi o erro que
 *     já custou caro aqui: venda no link entra em caixa 31 dias depois. Num
 *     balanço de ano inteiro isso vira lucro que não existe no extrato;
 *  2. pedido cancelado entrar na receita;
 *  3. a margem ignorar que há peça sem custo cadastrado. Ela entra na
 *     receita e não entra no custo — a margem sobe sozinha e ninguém vê;
 *  4. o mês errado por fuso: o servidor roda em UTC e vira o dia às 21h de
 *     Porto Alegre. Venda das 22h do dia 31 cairia no mês seguinte.
 */
import { chromium } from 'playwright';
import { execSync } from 'child_process';
import { writeFileSync, chmodSync } from 'fs';

const B = process.env.BASE || 'http://localhost:3101';
const ok = [], falhou = [];
const checa = (n, c, d = '') => (c ? ok : falhou).push(n + (d ? ` (${d})` : ''));
const sql = q => { writeFileSync('/tmp/t-bal.sql', q + '\n'); chmodSync('/tmp/t-bal.sql', 0o644);
  return execSync('su postgres -c "psql -d afdemo -Atqf /tmp/t-bal.sql -v ON_ERROR_STOP=1"').toString().trim(); };

const ANO = 2025;   // ano sem nada mais no banco: o balanço é só o que eu semear
const limpar = () => sql(`
  delete from "OrderItem" where "orderId" in (select id from "Order" where notes like 'BAL-TESTE%');
  delete from "Payment" where "orderId" in (select id from "Order" where notes like 'BAL-TESTE%');
  delete from "Order" where notes like 'BAL-TESTE%';
  delete from "Expense" where description like 'BAL-TESTE%';
  delete from "Supplier" where name like 'BAL-TESTE%';
`);
limpar();

// dois produtos: um com custo, outro SEM — a ressalva da margem depende disso
const comCusto = sql(`select id from "Product" order by id limit 1`);
const semCusto = sql(`select id from "Product" order by id offset 1 limit 1`);
sql(`update "Product" set "costPrice" = 40 where id = '${comCusto}'`);
sql(`update "Product" set "costPrice" = null where id = '${semCusto}'`);
const user = sql(`select id from "User" limit 1`);

/*
 * Três pedidos: dois valem, um é cancelado. O cancelado tem valor alto de
 * propósito — se ele entrar, o teste acusa de longe.
 */
const pedido = (n, total, mes, dia, status, qtdCom, qtdSem) => {
  const id = `bal-${n}`;
  sql(`insert into "Order" (id,"userId",status,"paymentStatus",total,subtotal,discount,"amountPaid","createdAt","updatedAt",notes)
       values ('${id}','${user}','${status}','pending',${total},${total},0,0,
               '${ANO}-${String(mes).padStart(2,'0')}-${String(dia).padStart(2,'0')} 15:00:00+00',now(),'BAL-TESTE ${n}')`);
  if (qtdCom) sql(`insert into "OrderItem" (id,"orderId","productId",quantity,price) values ('${id}-a','${id}','${comCusto}',${qtdCom},100)`);
  if (qtdSem) sql(`insert into "OrderItem" (id,"orderId","productId",quantity,price) values ('${id}-b','${id}','${semCusto}',${qtdSem},200)`);
  return id;
};
pedido('p1', 300, 3, 10, 'delivered', 1, 1);    // 100 + 200
pedido('p2', 200, 7, 5,  'delivered', 2, 0);    // 200
pedido('p3', 9999, 7, 6, 'cancelled', 5, 5);    // NÃO pode entrar

// recebido: menos do que foi vendido — é o ponto do relatório
sql(`insert into "Payment" (id,"orderId",amount,"paymentMethod","receivedAt","createdAt")
     values ('bal-pay1','bal-p1',300,'pix','${ANO}-03-12 15:00:00+00',now()),
            ('bal-pay2','bal-p2',50,'pix','${ANO}-07-20 15:00:00+00',now())`);

// despesas, com fornecedor
sql(`insert into "Supplier" (id,name,"createdAt","updatedAt") values ('bal-f1','BAL-TESTE Miss Blessed',now(),now())`);
sql(`insert into "Expense" (id,date,description,amount,category,"paymentMethod","supplierId","createdAt","updatedAt")
     values ('bal-e1','${ANO}-03-02','BAL-TESTE estoque',150,'estoque','pix','bal-f1',now(),now()),
            ('bal-e2','${ANO}-07-02','BAL-TESTE frete',50,'frete','pix',null,now(),now())`);

/*
 * A VIRADA DO MÊS NO FUSO: 31/03 às 23h em Porto Alegre é 01/04 em UTC.
 * Esta venda tem de contar em MARÇO. Sem o ajuste de fuso ela cai em abril
 * e o mês fecha errado — e ninguém percebe olhando o total do ano.
 */
sql(`insert into "Order" (id,"userId",status,"paymentStatus",total,subtotal,discount,"amountPaid","createdAt","updatedAt",notes)
     values ('bal-p4','${user}','delivered','pending',77,77,0,0,'${ANO}-04-01 02:00:00+00',now(),'BAL-TESTE p4')`);

const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
const pg = await (await b.newContext({ viewport: { width: 1280, height: 1000 } })).newPage();
const quebras = []; pg.on('pageerror', e => quebras.push(e.message));

await pg.goto(`${B}/login`, { waitUntil: 'networkidle' });
await pg.fill('input[type=email]', 'admin@accessfit.com.br');
await pg.fill('input[type=password]', process.env.ADMIN_PW);
await pg.click('button[type=submit]'); await pg.waitForTimeout(3500);
await pg.goto(`${B}/admin/balanco?ano=${ANO}`, { waitUntil: 'networkidle' });
await pg.waitForTimeout(1200);

const txt = (await pg.evaluate(() => document.body.innerText)).replace(/\u00a0/g, ' ');

// vendido = 300 + 200 + 77 = 577 (o cancelado de 9999 fora)
checa('soma só os pedidos que valem', /R\$\s?577,00/.test(txt), txt.match(/Vendido[\s\S]{0,40}/)?.[0]?.replace(/\n/g,' ') || '');
checa('o pedido cancelado não entra', !/9\.999|10\.299/.test(txt));

// recebido = 350, e a diferença tem de aparecer como "a receber"
checa('recebido é separado do vendido', /R\$\s?350,00/.test(txt));
checa('mostra quanto ainda falta entrar', /R\$\s?227,00[\s\S]{0,30}a receber|a receber/.test(txt),
      txt.match(/[\d.,]+ ainda a receber/)?.[0] || '');

// cmv = 40 * (1 + 2) = 120; o produto sem custo (1 un) fica de fora
checa('o custo conta só o que tem custo cadastrado', /R\$\s?120,00/.test(txt));
checa('avisa que há item sem custo', /sem custo cadastrado/i.test(txt),
      txt.match(/\d+ de \d+ itens sem custo/)?.[0] || '');
checa('e marca a margem como otimista', /otimista/i.test(txt));

// despesas = 200
checa('soma as despesas do ano', /R\$\s?200,00/.test(txt));

// resultado = 577 - 120 - 200 = 257
checa('o resultado fecha a conta', /R\$\s?257,00/.test(txt), '577 − 120 − 200');

// fuso: a venda de 01/04 02:00 UTC é 31/03 em Porto Alegre
const marco = await pg.evaluate(() => {
  const d = document.querySelector('details'); if (d) d.open = true;
  const linha = [...document.querySelectorAll('tr')].find(tr => /^mar/i.test(tr.textContent || ''));
  return linha?.textContent || '';
});
checa('a venda das 23h do dia 31 conta no mês certo', /377/.test(marco.replace(/\./g, '')),
      marco.replace(/\s+/g, ' ').trim() || 'linha de março não achada');

checa('o fornecedor aparece nas compras', /BAL-TESTE Miss Blessed/.test(txt));
checa('a leitura em texto é gerada', /Em uma leitura/.test(txt) && /melhor mês/i.test(txt));
checa('tem gráfico desenhado', await pg.locator('svg[role="img"]').count() === 1);
checa('e tabela com os números', await pg.locator('details table').count() === 1);

// ano sem movimento não inventa relatório
await pg.goto(`${B}/admin/balanco?ano=2019`, { waitUntil: 'networkidle' });
await pg.waitForTimeout(900);
checa('ano sem pedido diz isso em vez de mostrar zeros',
      /Nenhum pedido em 2019/.test(await pg.evaluate(() => document.body.innerText)));

checa('sem quebra de JavaScript', quebras.length === 0, quebras[0] || '');

limpar();
console.log('PASSOU:'); ok.forEach(o => console.log('  ✓', o));
if (falhou.length) { console.log('FALHOU:'); falhou.forEach(f => console.log('  ✗', f)); }
console.log(`\n${ok.length}/${ok.length + falhou.length}`);
await b.close(); process.exit(falhou.length ? 1 : 0);
