/**
 * O que conta como venda do mês, e quanto cada pedido ainda deve.
 *
 * DOIS DEFEITOS, os dois vistos na tela dele:
 *
 * 1. PEDIDO QUITADO APARECENDO COM SALDO. Quando a venda sai no link, a
 *    operadora fica com a taxa: a cliente pagou os R$ 159,80, caíram
 *    R$ 150,00, e o pedido é marcado como `paid` com o líquido no
 *    `amountPaid`. A lista fazia `total - amountPaid` e anunciava
 *    "R$ 9,80 em aberto" — transformando a taxa da operadora numa dívida da
 *    cliente. O resumo no alto da mesma tela já descontava certo, então as
 *    duas metades da tela discordavam.
 *
 * 2. HOME TRY-ON CONTANDO COMO VENDA. A peça saiu para a cliente
 *    experimentar e volta se ela não quiser; enquanto está assim não há
 *    venda, há peça emprestada. O CRM já tratava assim; o financeiro não.
 *
 * Nenhum dos dois quebra nada: só saem números errados, com cara de certos.
 */
import { chromium } from 'playwright';
import { execSync } from 'child_process';
import { writeFileSync, chmodSync } from 'fs';

const B = process.env.BASE || 'http://localhost:3101';
const ok = [], falhou = [];
const checa = (n, c, d = '') => (c ? ok : falhou).push(n + (d ? ` (${d})` : ''));
const sql = q => { writeFileSync('/tmp/t-vendas.sql', q + '\n'); chmodSync('/tmp/t-vendas.sql', 0o644);
  return execSync('su postgres -c "psql -d afdemo -Atqf /tmp/t-vendas.sql"').toString().trim(); };

const MARCA = 'venda-teste-';
const limpa = () => sql(`delete from "Order" where id like '${MARCA}%'`);
limpa();

const agora = new Date(Date.now() - 3 * 3600000);
const ANO = agora.getUTCFullYear(), MES = agora.getUTCMonth() + 1;
const DIA = `${ANO}-${String(MES).padStart(2, '0')}-05 12:00:00`;
const usuario = sql('select id from "User" limit 1');
if (!usuario) { console.log('FALHOU: sem usuário no banco'); process.exit(1); }

const cria = (sufixo, status, pagStatus, total, pago, forma) => sql(`
  insert into "Order" (id,"userId",status,"paymentStatus","paymentMethod","amountPaid",total,subtotal,"createdAt","updatedAt")
  values ('${MARCA}${sufixo}','${usuario}','${status}','${pagStatus}','${forma}',${pago},${total},${total},
          timestamp '${DIA}', now())`);

let antesDoTeste = null;   // "Vendido no mês" antes de qualquer semeadura
let pagasAntes = 0, abertasAntes = 0;

/*
 * SEM DIFERENCIAR MAIÚSCULAS. O rótulo é escrito "Vendido no mês" no código,
 * mas a folha de estilo aplica text-transform: uppercase e o innerText
 * devolve "VENDIDO NO MÊS". Procurar a forma escrita no código não acha
 * nada — e o teste vira dois nulos que parecem defeito do sistema.
 */
const emReais = (t, rotulo) => {
  const i = (t || '').toLowerCase().indexOf(rotulo.toLowerCase());
  if (i === -1) return null;
  const m = t.slice(i, i + 160).match(/R\$\s*([\d.]+,\d{2})/);
  return m ? Number(m[1].replace(/\./g, '').replace(',', '.')) : null;
};

const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
try {
  const pg = await (await b.newContext({ viewport: { width: 1280, height: 2000 } })).newPage();
  const quebras = []; pg.on('pageerror', e => quebras.push(e.message));
  await pg.goto(`${B}/login`, { waitUntil: 'networkidle' });
  await pg.fill('input[type=email]', 'admin@accessfit.com.br');
  await pg.fill('input[type=password]', process.env.ADMIN_PW);
  await pg.click('button[type=submit]');
  await pg.waitForTimeout(3500);

  await pg.goto(`${B}/admin`, { waitUntil: 'networkidle' });
  await pg.waitForTimeout(1800);
  antesDoTeste = emReais(await pg.locator('body').innerText(), 'Vendido no mês');
  checa('consegui ler o "vendido no mês" antes de semear', antesDoTeste !== null, String(antesDoTeste));

  await pg.goto(`${B}/admin/financeiro`, { waitUntil: 'networkidle' });
  await pg.waitForTimeout(1800);
  const inicial = await pg.locator('body').innerText();
  pagasAntes = Number((inicial.match(/Vendas pagas do mês \((\d+)\)/) || [0, '0'])[1]);
  abertasAntes = Number((inicial.match(/Aguardando pagamento \((\d+)\)/) || [0, '0'])[1]);

  // quitada no link, taxa de 9,80 absorvida pela loja
  cria('link-quitado', 'delivered', 'paid', 159.80, 150.00, 'link');
  // de fato em aberto: Pix que ninguem pagou
  cria('pix-aberto', 'confirmed', 'pending', 100.00, 0, 'pix');
  // peca emprestada para provar em casa — nao e venda
  cria('tryon', 'try-on', 'pending', 222.00, 0, 'pix');
  const semeados = Number(sql(`select count(*) from "Order" where id like '${MARCA}%'`));
  checa('semeou os três pedidos de teste', semeados === 3, `${semeados} de 3`);

  await pg.goto(`${B}/admin/financeiro`, { waitUntil: 'networkidle' });
  await pg.waitForTimeout(2000);
  const tela = await pg.locator('body').innerText();

  /*
   * Procurando o VALOR do pedido quitado e o texto "9,80 em aberto" no
   * mesmo corpo: se o pedido sumisse da lista o teste passaria à toa, então
   * a primeira assertiva confirma que ele está lá.
   */
  checa('o pedido do link está na tela', /159,80/.test(tela));
  checa('pedido quitado no link não mostra saldo em aberto',
        !/9,80 em aberto/.test(tela),
        (tela.match(/[\d.,]+ em aberto/g) || []).join(' · ') || 'nenhum');
  checa('pedido realmente em aberto continua mostrando o saldo',
        /100,00 em aberto/.test(tela),
        (tela.match(/[\d.,]+ em aberto/g) || []).join(' · ') || 'nenhum');

  checa('a peça em Home Try-On não entra nas vendas do mês',
        !/222,00/.test(tela), /222,00/.test(tela) ? 'apareceu' : 'fora');

  /*
   * A CONTAGEM DO TÍTULO É SÓ DO QUE FOI PAGO. Semeei um pago e um em
   * aberto: se o título somasse os dois, contaria dois a mais.
   */
  const pagas = tela.match(/Vendas pagas do mês \((\d+)\)/);
  const abertas = tela.match(/Aguardando pagamento \((\d+)\)/);
  checa('existe a lista de vendas pagas', !!pagas, pagas ? pagas[0] : 'não achei');
  checa('existe a lista de aguardando pagamento', !!abertas, abertas ? abertas[0] : 'não achei');
  checa('o pedido quitado conta como venda paga',
        !!pagas && Number(pagas[1]) === pagasAntes + 1,
        pagas ? `${pagas[1]} (eram ${pagasAntes})` : 'sem título');
  checa('o pedido em aberto NÃO conta como venda paga, e sim na outra lista',
        !!abertas && Number(abertas[1]) === abertasAntes + 1,
        abertas ? `${abertas[1]} (eram ${abertasAntes})` : 'sem título');

  /*
   * A TELA INICIAL É MEDIDA, não lida por texto. Ela não lista pedidos: só
   * mostra "Vendido no mês" somado. A primeira versão desta assertiva
   * procurava "222,00" na página e passava no próprio controle, porque
   * aquele número nunca apareceria lá de qualquer jeito. Agora o teste
   * compara o total ANTES e DEPOIS de semear: a diferença tem que ser
   * 159,80 + 100,00 — os R$ 222,00 da peça emprestada ficam de fora.
   */
  await pg.goto(`${B}/admin`, { waitUntil: 'networkidle' });
  await pg.waitForTimeout(1800);
  const depois = emReais(await pg.locator('body').innerText(), 'Vendido no mês');
  checa('a tela inicial soma só as vendas de verdade',
        antesDoTeste !== null && depois !== null &&
        Math.abs((depois - antesDoTeste) - 259.80) < 0.01,
        `antes ${antesDoTeste} → depois ${depois} (diferença ${depois !== null && antesDoTeste !== null ? (depois - antesDoTeste).toFixed(2) : '?'}, esperado 259.80)`);

  checa('sem quebra de JavaScript', quebras.length === 0, quebras[0] || '');
} finally {
  limpa();
  await b.close();
}

checa('os pedidos de teste foram apagados',
      Number(sql(`select count(*) from "Order" where id like '${MARCA}%'`)) === 0);

console.log('PASSOU:'); ok.forEach(o => console.log('  ✓', o));
if (falhou.length) { console.log('FALHOU:'); falhou.forEach(f => console.log('  ✗', f)); }
console.log(`\n${ok.length}/${ok.length + falhou.length}`);
process.exit(falhou.length ? 1 : 0);
