/**
 * A peça que sai sem ser vendida: parceria e uso como modelo.
 *
 * O CASO DELE, nas palavras dele: peças que vão para as parceiras
 * divulgarem, e peças que a esposa usa no treino para as meninas verem.
 * Antes só havia "lançar como venda" ou "não lançar", e as duas estavam
 * erradas:
 *
 *   lançar como venda  → infla o faturamento e gera comissão sobre
 *                        dinheiro que não entrou;
 *   não lançar         → a peça fica no estoque para sempre e a vitrine
 *                        oferece o que não existe mais na prateleira.
 *
 * O QUE ESTE TESTE SEGURA, em ordem de estrago:
 *   1. Sai do estoque. É o motivo de existir — senão vende-se o que já foi.
 *   2. NÃO entra em faturamento. Nem no vendido, nem no ticket, nem no
 *      cashback da parceira.
 *   3. Não vira cobrança. Total zero e nada em aberto, senão a peça dada
 *      aparece na conta da parceira.
 *   4. O CUSTO VIRA DESPESA. Sem isto o mês parece mais lucrativo do que
 *      foi e divulgação fica parecendo de graça.
 *   5. Corrigir o status desfaz a despesa, em vez de deixá-la órfã somando.
 */
import { chromium } from 'playwright';
import { execSync } from 'child_process';
import { writeFileSync, chmodSync } from 'fs';

const B = process.env.BASE || 'http://localhost:3101';
const ok = [], falhou = [];
const checa = (n, c, d = '') => (c ? ok : falhou).push(n + (d ? ` (${d})` : ''));
const sql = q => { writeFileSync('/tmp/t-brinde.sql', q + '\n'); chmodSync('/tmp/t-brinde.sql', 0o644);
  return execSync('su postgres -c "psql -d afdemo -Atqf /tmp/t-brinde.sql"').toString().trim(); };

const limpa = () => sql(`
  delete from "Expense" where description like 'Peças cedidas - Pedido #%';
  delete from "OrderItem" where "orderId" in (select id from "Order" where notes = 'BRINDE TESTE');
  delete from "OrderStatusHistory" where "orderId" in (select id from "Order" where notes = 'BRINDE TESTE');
  delete from "Order" where notes = 'BRINDE TESTE';
  delete from "User" where id = 'u-brinde-teste';`);
limpa();

sql(`insert into "User" (id,name,email,role,"createdAt","updatedAt")
     values ('u-brinde-teste','Parceira Brinde','brinde.teste@exemplo.invalid','customer',now(),now())`);

const peca = sql(`select id || '|' || stock || '|' || coalesce("costPrice"::text,'sem')
                  from "Product" where active = true and stock >= 3 and "costPrice" is not null
                  order by "createdAt" desc limit 1`);
if (!peca) { console.log('FALHOU: sem peça com custo e estoque no banco'); limpa(); process.exit(1); }
const [pid, estoqueAntes, custoUnit] = peca.split('|');

const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
let pedidoId = null;
try {
  const pg = await (await b.newContext()).newPage();
  const quebras = []; pg.on('pageerror', e => quebras.push(e.message));
  await pg.goto(`${B}/login`, { waitUntil: 'networkidle' });
  await pg.fill('input[type=email]', 'admin@accessfit.com.br');
  await pg.fill('input[type=password]', process.env.ADMIN_PW);
  await pg.click('button[type=submit]');
  await pg.waitForTimeout(3500);

  /*
   * O "vendido" é medido ANTES e DEPOIS. A primeira versão desta asserção só
   * conferia que o número existia na tela — passava com qualquer valor,
   * inclusive com a peça cedida somada dentro. Medir a diferença é o que
   * testa alguma coisa.
   */
  const emReais = (t, rotulo) => {
    const i = (t || '').toLowerCase().indexOf(rotulo.toLowerCase());
    if (i === -1) return null;
    const m = t.slice(i, i + 160).match(/R\$\s*([\d.]+,\d{2})/);
    return m ? Number(m[1].replace(/\./g, '').replace(',', '.')) : null;
  };
  await pg.goto(`${B}/admin/financeiro`, { waitUntil: 'networkidle' });
  await pg.waitForTimeout(1800);
  const vendidoAntes = emReais(await pg.locator('body').innerText(), 'Vendido');
  checa('consegui ler o "vendido" antes', vendidoAntes !== null, String(vendidoAntes));

  const criar = (corpo) => pg.evaluate(async (c) => {
    const r = await fetch('/api/admin/pedidos', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(c),
    });
    return { status: r.status, corpo: await r.json().catch(() => null) };
  }, corpo);

  const base = {
    userId: 'u-brinde-teste', status: 'brinde', notes: 'BRINDE TESTE',
    items: [{ productId: pid, quantity: 2, price: 120, size: '', color: '' }],
  };

  // ── sem motivo, recusa ──
  const semMotivo = await criar(base);
  checa('peça cedida sem motivo é recusada', semMotivo.status === 400, `HTTP ${semMotivo.status}`);

  // ── com motivo ──
  const r = await criar({ ...base, brindeMotivo: 'parceria' });
  checa('aceita a peça cedida com motivo', r.status === 201 || r.status === 200, `HTTP ${r.status}`);
  pedidoId = r.corpo?.id || sql(`select id from "Order" where notes = 'BRINDE TESTE' limit 1`);

  // 1. estoque
  const estoqueDepois = Number(sql(`select stock from "Product" where id = '${pid}'`));
  checa('as peças saíram do estoque', estoqueDepois === Number(estoqueAntes) - 2,
        `${estoqueAntes} → ${estoqueDepois}`);

  // 3. nao vira cobranca
  const ped = sql(`select total || '|' || "paymentStatus" || '|' || "paymentMethod" || '|' || coalesce("brindeMotivo",'-')
                   from "Order" where id = '${pedidoId}'`).split('|');
  checa('o total é zero', Number(ped[0]) === 0, `R$ ${ped[0]}`);
  checa('não fica nada em aberto', ped[1] === 'paid', ped[1]);
  checa('a forma fica marcada como brinde', ped[2] === 'brinde', ped[2]);
  checa('o motivo foi guardado', ped[3] === 'parceria', ped[3]);

  // 4. o custo virou despesa
  const custo = Number(sql(`select coalesce(sum(amount)::text,'0') from "Expense"
    where description = 'Peças cedidas - Pedido #' || upper(right('${pedidoId}', 8))`));
  checa('o custo das peças virou despesa', Math.abs(custo - Number(custoUnit) * 2) < 0.01,
        `R$ ${custo} (custo unitário ${custoUnit} × 2)`);
  checa('na categoria de marketing',
        sql(`select category from "Expense" where description = 'Peças cedidas - Pedido #' || upper(right('${pedidoId}', 8))`) === 'marketing');

  // 2. nao entra em faturamento
  await pg.goto(`${B}/admin/financeiro`, { waitUntil: 'networkidle' });
  await pg.waitForTimeout(2000);
  const fin = await pg.locator('body').innerText();
  checa('não aparece em "vendas pagas do mês"',
        !/Parceira Brinde/.test(fin), /Parceira Brinde/.test(fin) ? 'apareceu' : 'fora');
  const vendidoDepois = emReais(fin, 'Vendido');
  checa('o "vendido" do mês não mudou com a peça cedida',
        vendidoDepois !== null && vendidoAntes !== null && Math.abs(vendidoDepois - vendidoAntes) < 0.01,
        `antes ${vendidoAntes} → depois ${vendidoDepois}`);

  // 5. corrigir o status desfaz a despesa
  await pg.evaluate(async (id) => {
    await fetch(`/api/admin/pedidos/${id}`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'delivered' }),
    });
  }, pedidoId);
  const sobrou = Number(sql(`select count(*) from "Expense"
    where description = 'Peças cedidas - Pedido #' || upper(right('${pedidoId}', 8))`));
  checa('virando venda, a despesa do custo sai', sobrou === 0, `${sobrou} despesas`);

  checa('sem quebra de JavaScript', quebras.length === 0, quebras[0] || '');
} finally {
  if (pedidoId) sql(`update "Product" set stock = ${Number(estoqueAntes)} where id = '${pid}'`);
  limpa();
  await b.close();
}

checa('o estoque foi devolvido', Number(sql(`select stock from "Product" where id='${pid}'`)) === Number(estoqueAntes),
      `${sql(`select stock from "Product" where id='${pid}'`)} (era ${estoqueAntes})`);

console.log('PASSOU:'); ok.forEach(o => console.log('  ✓', o));
if (falhou.length) { console.log('FALHOU:'); falhou.forEach(f => console.log('  ✗', f)); }
console.log(`\n${ok.length}/${ok.length + falhou.length}`);
process.exit(falhou.length ? 1 : 0);
