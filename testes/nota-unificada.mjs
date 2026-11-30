/**
 * A nota unificada vira nota de verdade, não um resumo digitado.
 *
 * O QUE ESTAVA ERRADO. A nota de UM pedido manda o link de /nota/[id] — uma
 * página que a cliente abre e salva em PDF. A unificada mandava três linhas
 * de texto ("Total, Já pago, Saldo"), porque nunca existiu página para um
 * grupo de pedidos: a cliente não via o que comprou nem tinha o que salvar.
 *
 * O que erraria em silêncio, e o teste cobre:
 *  1. o botão continuar mandando texto — link errado não dá erro, só silêncio;
 *  2. a página somar pedidos de DUAS clientes se os ids forem misturados, que
 *     é vazamento e não erro de tela;
 *  3. o saldo contar pedido já quitado, cobrando de novo quem já pagou;
 *  4. a página abrir sem os itens, que é o motivo de ela existir.
 */
import { chromium } from 'playwright';
import { execSync } from 'child_process';
import { writeFileSync, chmodSync } from 'fs';

const B = process.env.BASE || 'http://localhost:3101';
const ok = [], falhou = [];
const checa = (n, c, d = '') => (c ? ok : falhou).push(n + (d ? ` (${d})` : ''));
const sql = q => { writeFileSync('/tmp/teste-nota.sql', q + '\n'); chmodSync('/tmp/teste-nota.sql', 0o644);
  return execSync('su postgres -c "psql -d afdemo -Atf /tmp/teste-nota.sql"').toString().trim(); };

const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
const ctx = await b.newContext({ viewport: { width: 1100, height: 1200 } });
const pg = await ctx.newPage();
const quebras = []; pg.on('pageerror', e => quebras.push(e.message));

await pg.goto(`${B}/login`, { waitUntil: 'networkidle' });
await pg.fill('input[type=email]', 'admin@accessfit.com.br');
await pg.fill('input[type=password]', process.env.ADMIN_PW);
await pg.click('button[type=submit]'); await pg.waitForTimeout(3500);

const PRODUTO = sql(`select id from "Product" where active and name <> 'Venda Manual' limit 1`);
const marca = Date.now();

/** Cria um pedido e devolve o pedido inteiro. */
async function pedido(nome, preco, pago) {
  const r = await pg.request.post(`${B}/api/admin/pedidos`, {
    data: {
      newCustomer: { name: nome, phone: "51999990000", email: `${nome.toLowerCase().replace(/\s+/g, ".")}@teste.local` },
      items: [{ productId: PRODUTO, quantity: 1, size: "M", color: "Preto", price: preco }],
      paymentMethod: "pix",
      paymentStatus: pago >= preco ? "paid" : pago > 0 ? "partial" : "pending",
      amountPaid: pago,
    },
    headers: { 'Content-Type': 'application/json' },
  });
  if (!r.ok()) throw new Error(`pedido ${nome}: HTTP ${r.status()} ${await r.text()}`);
  return r.json();
}

// a mesma cliente, dois pedidos: um quitado e um em aberto
const a = await pedido(`Cliente Unificada ${marca}`, 150, 150);
const c = await pedido(`Cliente Unificada ${marca}`, 90, 0);
checa('os dois pedidos são da mesma cliente', a.userId === c.userId, `${a.userId} / ${c.userId}`);

// uma segunda cliente, para a checagem de vazamento
const outra = await pedido(`Outra Cliente ${marca}`, 70, 0);
checa('a segunda cliente é outra pessoa', outra.userId !== a.userId);

// ── o botão do admin manda o LINK da nota, não um resumo ──
await pg.goto(`${B}/admin/pedidos/multi-nota?ids=${a.id},${c.id}`, { waitUntil: 'networkidle' });
await pg.waitForTimeout(1200);

const zap = await pg.evaluate(() => {
  const botao = [...document.querySelectorAll('button')].find(b => b.textContent?.includes('WhatsApp'));
  if (!botao) return null;
  let capturado = null;
  const original = window.open;
  window.open = (u) => { capturado = u; return null; };
  botao.click();
  window.open = original;
  return capturado;
});

checa('o botão do WhatsApp abre alguma coisa', !!zap, zap || 'nada');
const texto = decodeURIComponent((zap || '').split('text=')[1] || '');
checa('e manda o link da nota, não um resumo', /\/nota\/varios\?ids=/.test(texto),
      texto.slice(0, 90).replace(/\n/g, ' | '));
checa('com os dois pedidos no link',
      texto.includes(a.id) && texto.includes(c.id));
checa('a mensagem não é mais uma lista de totais digitada',
      !/Total:/.test(texto) && !/Já pago:/.test(texto), texto.slice(0, 70));

// ── a página que a cliente abre ──
await pg.goto(`${B}/nota/varios?ids=${a.id},${c.id}`, { waitUntil: 'networkidle' });
await pg.waitForTimeout(900);
const nota = await pg.evaluate(() => document.body.innerText);

checa('a nota abre', /NOTA UNIFICADA/i.test(nota));
checa('e diz de quem é', nota.includes(`Cliente Unificada ${marca}`));
checa('mostra os dois pedidos', nota.includes(a.id.slice(-6).toUpperCase()) && nota.includes(c.id.slice(-6).toUpperCase()));
checa('mostra os ITENS, que é o motivo dela existir', /Tam\. M|Preto/.test(nota), nota.slice(0, 60).replace(/\n/g, ' '));
checa('soma o total dos dois', /240,00/.test(nota), nota.match(/R\$\s?[\d.]+,\d{2}/g)?.join(' ') || '');

/*
 * O saldo é 90, não 240: o pedido quitado não volta a ser cobrado. É a conta
 * que mais importa aqui — ela abre o link para saber quanto deve.
 */
checa('o saldo ignora o pedido já quitado', /Saldo a pagar[\s\S]{0,40}90,00/.test(nota),
      nota.match(/Saldo a pagar[\s\S]{0,40}/)?.[0]?.replace(/\n/g, ' ') || 'sem saldo na tela');
checa('dá para salvar em PDF', /Salvar PDF/i.test(nota));

/*
 * O botão não pode estar debaixo do botão verde do site.
 * Os dois são fixos no canto inferior direito, e o verde tem z-index 999:
 * sobrepostos, quem toca em "Salvar PDF" cai na conversa da loja. Compara as
 * duas caixas em vez de confiar no CSS.
 */
const caixas = await pg.evaluate(() => {
  const pdf = [...document.querySelectorAll('button')].find(b => /Salvar PDF/i.test(b.textContent || ''));
  const zap = document.querySelector('a[aria-label="Falar no WhatsApp"]');
  if (!pdf || !zap) return null;
  const a = pdf.getBoundingClientRect(), b = zap.getBoundingClientRect();
  return { sobrepoe: !(a.right < b.left || a.left > b.right || a.bottom < b.top || a.top > b.bottom) };
});
checa('o botão de PDF não fica debaixo do WhatsApp do site',
      caixas ? !caixas.sobrepoe : false, caixas ? '' : 'não achei os dois botões');

/*
 * CONTROLE: a asserção acima só vale se ela souber reprovar.
 * Devolve o botão à posição antiga (1.5rem, onde ele nasceu) e mede de novo —
 * ali os dois TÊM de se sobrepor. Sem este par, "não sobrepõe" poderia estar
 * passando porque a medição não encontra nada.
 */
const controle = await pg.evaluate(() => {
  const pdf = [...document.querySelectorAll('button')].find(b => /Salvar PDF/i.test(b.textContent || ''));
  const zap = document.querySelector('a[aria-label="Falar no WhatsApp"]');
  if (!pdf || !zap) return null;
  const caixa = pdf.closest('div');
  caixa.style.bottom = '1.5rem';
  const a = pdf.getBoundingClientRect(), b = zap.getBoundingClientRect();
  const sobrepoe = !(a.right < b.left || a.left > b.right || a.bottom < b.top || a.top > b.bottom);
  caixa.style.bottom = '';
  return { sobrepoe };
});
checa('o teste reprova a posição antiga (controle)', controle?.sobrepoe === true,
      controle ? `sobrepõe: ${controle.sobrepoe}` : 'não mediu');

// ── duas clientes na mesma nota: não ──
const misturado = await pg.request.get(`${B}/nota/varios?ids=${a.id},${outra.id}`);
checa('misturar clientes não abre', misturado.status() === 404, `HTTP ${misturado.status()}`);

const vazio = await pg.request.get(`${B}/nota/varios?ids=`);
checa('sem ids não abre', vazio.status() === 404, `HTTP ${vazio.status()}`);

// ── não aparece no Google ──
const robots = await pg.evaluate(() =>
  document.querySelector('meta[name="robots"]')?.getAttribute('content') || '');
checa('a nota não é indexada', /noindex/i.test(robots), robots || 'sem meta robots');

checa('nenhum erro de JavaScript', quebras.length === 0, quebras[0] || '');

// limpeza
for (const o of [a, c, outra]) {
  sql(`delete from "Payment" where "orderId"='${o.id}';
       delete from "OrderItem" where "orderId"='${o.id}';
       delete from "OrderStatusHistory" where "orderId"='${o.id}';
       delete from "Order" where id='${o.id}'`);
}
sql(`delete from "User" where email like '%@teste.local'`);

await b.close();
console.log(ok.map(n => `✓ ${n}`).join('\n'));
if (falhou.length) console.log('\n' + falhou.map(n => `✗ ${n}`).join('\n'));
console.log(`\n${ok.length}/${ok.length + falhou.length}`);
process.exit(falhou.length ? 1 : 0);
