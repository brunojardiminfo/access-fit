/**
 * A taxa da operadora é custo da loja, e o dinheiro do link cai em 31 dias.
 *
 * DUAS PERGUNTAS DELE, as duas viram asserção aqui.
 *
 * 1. "Os valores vendidos no cartão entram só em 31 dias, tá contando isso?"
 *    O pagamento tem que nascer com a data lá na frente, senão o mês da
 *    venda aparece com dinheiro que ainda não existe na conta.
 *
 * 2. "Os descontos das taxas têm que entrar como custo."
 *    A cliente paga R$ 159,80 no link e caem R$ 150,00: os R$ 9,80 são
 *    custo da loja. Sem lançar, o lucro sai R$ 9,80 maior do que foi — em
 *    toda venda no link, todo mês.
 *
 * O QUE ESTE TESTE SEGURA ALÉM DISSO:
 *
 *   - lançar DUAS VEZES não cria duas despesas. Ele reabre o pedido e salva
 *     de novo o tempo todo;
 *   - corrigir o recebido para o valor cheio APAGA a taxa, porque aí não
 *     houve taxa;
 *   - pagamento PARCIAL não vira taxa: ali a diferença é o que a cliente
 *     ainda deve, e lançar como custo transformaria dívida em despesa;
 *   - a taxa é lançada pelo SERVIDOR. Antes era uma segunda chamada da tela,
 *     com o erro engolido — falhando, o pedido ficava pago e a taxa sumia.
 *     O teste chama a API direto, sem passar pela tela: se voltar a depender
 *     dela, não aparece despesa nenhuma.
 */
import { chromium } from 'playwright';
import { execSync } from 'child_process';
import { writeFileSync, chmodSync } from 'fs';

const B = process.env.BASE || 'http://localhost:3101';
const ok = [], falhou = [];
const checa = (n, c, d = '') => (c ? ok : falhou).push(n + (d ? ` (${d})` : ''));
const sql = q => { writeFileSync('/tmp/t-taxa.sql', q + '\n'); chmodSync('/tmp/t-taxa.sql', 0o644);
  return execSync('su postgres -c "psql -d afdemo -Atqf /tmp/t-taxa.sql"').toString().trim(); };

const limpa = () => sql(`
  delete from "Payment" where "orderId" like 'taxa-teste-%';
  delete from "Expense" where category = 'taxa_operadora' and description in (
    'Taxa operadora - Pedido #' || upper(right('taxa-teste-a-link', 8)),
    'Taxa operadora - Pedido #' || upper(right('taxa-teste-a-cartao', 8)),
    'Taxa operadora - Pedido #' || upper(right('taxa-teste--parcial', 8)));
  delete from "Order" where id like 'taxa-teste-%';`);
limpa();

const u = sql('select id from "User" limit 1');
if (!u) { console.log('FALHOU: sem usuário'); process.exit(1); }

const cria = (sufixo, forma, total) => sql(`
  insert into "Order" (id,"userId",status,"paymentStatus","paymentMethod","amountPaid",total,subtotal,"createdAt","updatedAt")
  values ('taxa-teste-${sufixo}','${u}','confirmed','pending','${forma}',0,${total},${total},now(),now())`);

cria('a-link', 'link', 159.80);
cria('a-cartao', 'cartao', 200.00);
cria('-parcial', 'pix', 300.00);

const despesaDe = id => sql(`select coalesce(sum(amount)::text,'0') from "Expense"
  where description = 'Taxa operadora - Pedido #' || upper(right('taxa-teste-${id}', 8))`);
const contaDespesas = id => Number(sql(`select count(*) from "Expense"
  where description = 'Taxa operadora - Pedido #' || upper(right('taxa-teste-${id}', 8))`));

const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
try {
  const pg = await (await b.newContext()).newPage();
  await pg.goto(`${B}/login`, { waitUntil: 'networkidle' });
  await pg.fill('input[type=email]', 'admin@accessfit.com.br');
  await pg.fill('input[type=password]', process.env.ADMIN_PW);
  await pg.click('button[type=submit]');
  await pg.waitForTimeout(3500);

  const salvar = (id, corpo) => pg.evaluate(async ([i, c]) => {
    const r = await fetch(`/api/admin/pedidos/${i}`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(c),
    });
    return r.status;
  }, [`taxa-teste-${id}`, corpo]);

  // ── 1. os 31 dias ──
  checa('a API aceitou o pagamento no link',
        (await salvar('a-link', { paymentStatus: 'paid', paymentMethod: 'link', amountPaid: 150.00 })) === 200);
  const dias = Number(sql(`select round(extract(epoch from ("receivedAt" - now()))/86400)
                           from "Payment" where "orderId"='taxa-teste-a-link' limit 1`));
  checa('o dinheiro do link cai 31 dias depois, não hoje', dias === 31, `${dias} dias`);

  // ── 2. a taxa virou custo ──
  checa('a taxa do link foi lançada como despesa', Number(despesaDe('a-link')) === 9.80, `R$ ${despesaDe('a-link')}`);
  /*
   * A descrição é montada com os ÚLTIMOS OITO caracteres do id, então para
   * 'taxa-teste-a-link' ela termina em 'E-A-LINK', não em 'A-LINK'. A
   * primeira versão desta asserção escreveu o nome à mão, errou o sufixo e
   * falhou por causa do teste, não do sistema. Agora monta igual ao código.
   */
  const categoriaDe = id => sql(`select category from "Expense"
    where description = 'Taxa operadora - Pedido #' || upper(right('taxa-teste-${id}', 8))`);
  checa('na categoria da operadora', categoriaDe('a-link') === 'taxa_operadora', categoriaDe('a-link') || 'sem despesa');

  // ── salvar de novo não duplica ──
  await salvar('a-link', { paymentStatus: 'paid', paymentMethod: 'link', amountPaid: 150.00 });
  await salvar('a-link', { paymentStatus: 'paid', paymentMethod: 'link', amountPaid: 150.00 });
  checa('salvar três vezes não cria três despesas', contaDespesas('a-link') === 1, `${contaDespesas('a-link')} despesas`);
  checa('e o valor continua o mesmo', Number(despesaDe('a-link')) === 9.80, `R$ ${despesaDe('a-link')}`);

  // ── corrigir para o valor cheio apaga a taxa ──
  await salvar('a-link', { paymentStatus: 'paid', paymentMethod: 'link', amountPaid: 159.80 });
  checa('receber o valor cheio apaga a taxa', contaDespesas('a-link') === 0, `${contaDespesas('a-link')} despesas`);

  // ── o cartão também ──
  await salvar('a-cartao', { paymentStatus: 'paid', paymentMethod: 'cartao', amountPaid: 190.00 });
  checa('a taxa do cartão também é lançada', Number(despesaDe('a-cartao')) === 10.00, `R$ ${despesaDe('a-cartao')}`);

  // ── parcial não é taxa ──
  await salvar('-parcial', { paymentStatus: 'partial', paymentMethod: 'pix', amountPaid: 100.00 });
  checa('pagamento parcial NÃO vira taxa', contaDespesas('-parcial') === 0,
        `${contaDespesas('-parcial')} despesas de R$ ${despesaDe('-parcial')}`);

  // ── e a taxa aparece como saída no mês ──
  await pg.goto(`${B}/admin/financeiro`, { waitUntil: 'networkidle' });
  await pg.waitForTimeout(1500);
  // a aba "Saídas" virou "Lançamentos" quando as telas financeiras viraram uma só
  await pg.locator('[data-aba="lancamentos"]').first().click().catch(() => {});
  await pg.waitForTimeout(1500);
  const saidas = await pg.locator('body').innerText();
  checa('a taxa aparece na lista de saídas', /Taxa operadora/i.test(saidas),
        (saidas.match(/Taxa operadora[^\n]*/) || ['não achei'])[0].slice(0, 60));
} finally {
  limpa();
  await b.close();
}

checa('os dados de teste foram apagados',
      Number(sql(`select count(*) from "Order" where id like 'taxa-teste-%'`)) === 0);

console.log('PASSOU:'); ok.forEach(o => console.log('  ✓', o));
if (falhou.length) { console.log('FALHOU:'); falhou.forEach(f => console.log('  ✗', f)); }
console.log(`\n${ok.length}/${ok.length + falhou.length}`);
process.exit(falhou.length ? 1 : 0);
