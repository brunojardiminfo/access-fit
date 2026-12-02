/**
 * O vale-presente digitado no campo do cupom.
 *
 * A DECISÃO QUE ESTE TESTE PROTEGE: vale NÃO é desconto, é pagamento. Se
 * virasse desconto, uma compra de R$ 250 paga com vale de R$ 200 seria
 * gravada como venda de R$ 50 — o mês perderia R$ 200 de faturamento, a peça
 * sairia do estoque do mesmo jeito, e o dinheiro do vale (que entrou em outro
 * mês) sumiria da conta duas vezes. Por isso o teste mede o TOTAL do pedido,
 * não só se o checkout aceitou o código.
 *
 * Também cobre: vale usado não serve de novo, vale pendente não é aceito, e a
 * sobra de um vale maior que a compra não evapora.
 */
import { chromium } from 'playwright';
import { execSync } from 'child_process';
import { writeFileSync, chmodSync } from 'fs';

const B = process.env.BASE || 'http://localhost:3101';
const ok = [], falhou = [];
const checa = (n, c, d = '') => (c ? ok : falhou).push(n + (d ? ` (${d})` : ''));
const sql = q => { writeFileSync('/tmp/teste-vc.sql', q + '\n'); chmodSync('/tmp/teste-vc.sql', 0o644);
  return execSync('su postgres -c "psql -q -v ON_ERROR_STOP=1 -d afdemo -Atf /tmp/teste-vc.sql"',
    { stdio: ['ignore', 'pipe', 'pipe'] }).toString().trim(); };

const marca = Date.now();
const PRODUTO = sql(`select id from "Product" where active and name <> 'Venda Manual' limit 1`);
const PRECO = Number(sql(`select price::text from "Product" where id='${PRODUTO}'`));

/** Cria um vale já emitido, direto no banco: a emissão tem teste próprio. */
function criaVale(codigo, valor, status = 'emitido') {
  sql(`insert into "User" (id,name,email,role,"createdAt","updatedAt")
       values ('comp-${codigo}','Comprador ${codigo}','comp.${codigo}@vc.local','customer',now(),now());
       insert into "ValePresente" (id,codigo,valor,status,"compradorId","createdAt","emitidoEm")
       values ('vp-${codigo}','${codigo}',${valor},'${status}','comp-${codigo}',now(),now())`);
}

const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
const pg = await (await b.newContext()).newPage();

// ── o campo do cupom reconhece o vale ──
const CODIGO = `AFTESTE${String(marca).slice(-3)}`;
criaVale(CODIGO, 200);
const r = await (await pg.request.get(`${B}/api/cupom?code=${CODIGO}&base=250`)).json();
checa('o campo do cupom reconhece o vale', r.tipo === 'vale', JSON.stringify(r).slice(0, 70));
checa('e devolve o valor dele', r.valor === 200, `${r.valor}`);

// ── o pedido sai pelo valor CHEIO, com o vale como pagamento ──
const pedido = await pg.request.post(`${B}/api/pedidos`, {
  data: {
    items: [{ productId: PRODUTO, quantity: 2, size: 'M', color: 'Preto' }],
    paymentMethod: 'pix', couponCode: CODIGO,
    cliente: { nome: `Ganhadora ${marca}`, telefone: '51988887777' },
  },
  headers: { 'Content-Type': 'application/json' },
});
checa('o checkout aceita o vale', pedido.ok(), `HTTP ${pedido.status()}`);
const criado = await pedido.json().catch(() => ({}));
const id = criado?.order?.id || criado?.id;
checa('o pedido foi criado', !!id, JSON.stringify(Object.keys(criado || {})).slice(0, 60));

if (id) {
  const linha = sql(`select total::text || '|' || discount::text || '|' || "amountPaid"::text || '|' || "paymentStatus"
                       from "Order" where id='${id}'`).split('|');
  const [total, desconto, pago, statusPag] = linha;
  /*
   * A asserção que importa, medida contra um CONTROLE: o mesmo carrinho sem
   * vale nenhum. Se o vale tivesse virado desconto, o pedido com vale sairia
   * 200 mais barato que o controle.
   *
   * Comparar com preço × quantidade não serviria: a peça pode estar em SALE
   * ou pegar o desconto progressivo da campanha, e aí o teste reprovaria por
   * um desconto legítimo, apontando para o lugar errado.
   */
  const controle = await pg.request.post(`${B}/api/pedidos`, {
    data: {
      items: [{ productId: PRODUTO, quantity: 2, size: 'M', color: 'Preto' }],
      paymentMethod: 'pix',
      cliente: { nome: `Controle ${marca}`, telefone: '51966665555' },
    },
    headers: { 'Content-Type': 'application/json' },
  });
  const idc = (await controle.json().catch(() => ({})))?.id;
  const totalControle = idc ? Number(sql(`select total::text from "Order" where id='${idc}'`)) : null;

  checa('o pedido com vale custa o mesmo que o sem vale',
        totalControle !== null && Math.abs(Number(total) - totalControle) < 0.02,
        `com vale ${total} · controle ${totalControle}`);
  checa('e o vale NÃO entrou como desconto', Number(desconto) === 0, `desconto ${desconto}`);
  checa('o vale entrou como pagamento', Math.abs(Number(pago) - 200) < 0.02, `pago ${pago}`);
  checa('e o pedido ficou parcial, não quitado', statusPag === 'partial', statusPag);

  const forma = sql(`select "paymentMethod" from "Payment" where "orderId"='${id}'`);
  checa('o pagamento é da forma "vale"', forma === 'vale', forma);

  checa('o vale foi marcado como usado',
        sql(`select status from "ValePresente" where codigo='${CODIGO}'`) === 'usado');
}

// ── o mesmo vale não serve duas vezes ──
const denovo = await (await pg.request.get(`${B}/api/cupom?code=${CODIGO}&base=250`)).json();
checa('vale usado é recusado no carrinho', /já foi usado/i.test(denovo.error || ''), denovo.error || '');

// ── vale pendente não vale ──
const PEND = `AFPEND${String(marca).slice(-3)}`;
criaVale(PEND, 150, 'pendente');
const pend = await (await pg.request.get(`${B}/api/cupom?code=${PEND}&base=250`)).json();
checa('vale ainda não liberado é recusado', /não foi liberado/i.test(pend.error || ''), pend.error || '');

// ── sobra não evapora ──
const GRANDE = `AFSOBRA${String(marca).slice(-2)}`;
criaVale(GRANDE, Math.round((PRECO + 100) * 100) / 100);
const p2 = await pg.request.post(`${B}/api/pedidos`, {
  data: {
    items: [{ productId: PRODUTO, quantity: 1, size: 'M', color: 'Preto' }],
    paymentMethod: 'pix', couponCode: GRANDE,
    cliente: { nome: `Sobra ${marca}`, telefone: '51977776666' },
  },
  headers: { 'Content-Type': 'application/json' },
});
const c2 = await p2.json().catch(() => ({}));
const id2 = c2?.order?.id || c2?.id;
if (id2) {
  const dono = sql(`select "userId" from "Order" where id='${id2}'`);
  const saldo = Number(sql(`select coalesce(sum(amount),0) from "CustomerCredit" where "userId"='${dono}'`));
  const totalDela = Number(sql(`select total::text from "Order" where id='${id2}'`));
  const sobraEsperada = Math.round((Math.round((PRECO + 100) * 100) / 100 - totalDela) * 100) / 100;
  checa('a sobra do vale vira saldo dela, não evapora',
        Math.abs(saldo - sobraEsperada) < 0.02, `saldo ${saldo} · esperado ${sobraEsperada}`);
  const quitado = sql(`select "paymentStatus" from "Order" where id='${id2}'`);
  checa('e a compra menor que o vale sai quitada', quitado === 'paid', quitado);
}

// limpeza — os aliases evitam "column reference id is ambiguous"
sql(`
  create temp table alvo as
    select o.id from "Order" o join "User" u on u.id = o."userId"
     where u.phone in ('51988887777','51977776666','51966665555');
  delete from "CustomerCredit" where "userId" in
    (select id from "User" where email like '%@vc.local' or phone in ('51988887777','51977776666','51966665555'));
  delete from "Payment" where "orderId" in (select id from alvo);
  delete from "OrderItem" where "orderId" in (select id from alvo);
  delete from "OrderStatusHistory" where "orderId" in (select id from alvo);
  delete from "Order" where id in (select id from alvo);
  delete from "ValePresente" where codigo in ('${CODIGO}','${PEND}','${GRANDE}');
  delete from "User" where email like '%@vc.local' or phone in ('51988887777','51977776666','51966665555')`);

await b.close();
console.log(ok.map(n => `✓ ${n}`).join('\n'));
if (falhou.length) console.log('\n' + falhou.map(n => `✗ ${n}`).join('\n'));
console.log(`\n${ok.length}/${ok.length + falhou.length}`);
process.exit(falhou.length ? 1 : 0);
