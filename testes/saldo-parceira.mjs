/**
 * O saldo da parceira abate o que ela já gastou.
 *
 * A PERGUNTA DELE, inteira: "ela fez vendas, parte do saldo já foi usada, e
 * agora ela está com quase R$ 50 de novo — abateu mesmo, ou é o antigo que
 * não saiu?". Olhando a tela não dava para responder: havia "já creditado"
 * e "saldo na loja", e a diferença entre os dois só seria "o que ela gastou"
 * se TODO o crédito dela viesse da parceria. Uma devolução ou cortesia entra
 * no saldo sem passar pelo cashback, e aí a subtração de cabeça mente.
 *
 * O CENÁRIO AQUI É O DELA: R$ 30 de cashback creditado, R$ 30 gastos numa
 * compra, depois R$ 48 de cashback novo. O saldo tem que ser R$ 48 — não
 * R$ 78 (não abateu) nem R$ 18 (abateu duas vezes).
 *
 * E SEGURA UM ERRO SILENCIOSO: se o "a creditar" passasse a descontar o que
 * ela gastou, o sistema ofereceria creditar de novo um cashback já pago. O
 * teste confere que gastar NÃO muda o quanto falta creditar.
 */
import { chromium } from 'playwright';
import { execSync } from 'child_process';
import { writeFileSync, chmodSync } from 'fs';

const B = process.env.BASE || 'http://localhost:3101';
const ok = [], falhou = [];
const checa = (n, c, d = '') => (c ? ok : falhou).push(n + (d ? ` (${d})` : ''));
const sql = q => { writeFileSync('/tmp/t-parc.sql', q + '\n'); chmodSync('/tmp/t-parc.sql', 0o644);
  return execSync('su postgres -c "psql -d afdemo -Atqf /tmp/t-parc.sql"').toString().trim(); };

const limpa = () => sql(`
  delete from "CustomerCredit" where "userId" = 'u-parc-teste';
  delete from "Order" where id like 'ped-parc-%';
  delete from "Parceira" where id = 'parc-teste';
  delete from "User" where id = 'u-parc-teste';`);
limpa();

sql(`insert into "User" (id,name,email,role,"createdAt","updatedAt")
     values ('u-parc-teste','Parceira Teste','parceira.teste@exemplo.invalid','customer',now(),now())`);
sql(`insert into "Parceira" (id,nome,codigo,comissao,"userId",token,ativa,"createdAt","updatedAt")
     values ('parc-teste','Parceira Teste','PARCTESTE',10,'u-parc-teste','tok-parc-teste-0123456789',true,now(),now())`);

// vendas dela: base 300 + 480 = 780, a 10% => R$ 78 de cashback gerado
const venda = (sufixo, subtotal) => sql(`
  insert into "Order" (id,"userId",status,"paymentStatus","paymentMethod",total,subtotal,discount,"parceiraId","amountPaid","createdAt","updatedAt")
  values ('ped-parc-${sufixo}','u-parc-teste','delivered','paid','pix',${subtotal},${subtotal},0,'parc-teste',${subtotal},now(),now())`);
venda('a', 300);
venda('b', 480);

// o extrato: creditou 30, ela gastou 30, creditou mais 48
const mov = (sufixo, valor, kind, quando) => sql(`
  insert into "CustomerCredit" (id,"userId",amount,kind,note,"createdAt")
  values ('cc-parc-${sufixo}','u-parc-teste',${valor},'${kind}','teste', timestamp '${quando}')`);
mov('1', 30, 'cashback-parceira', '2026-11-01 10:00:00');
mov('2', -30, 'uso',              '2026-11-20 10:00:00');
mov('3', 48, 'cashback-parceira', '2026-12-15 10:00:00');

const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
try {
  const pg = await (await b.newContext({ viewport: { width: 1280, height: 1700 } })).newPage();
  const quebras = []; pg.on('pageerror', e => quebras.push(e.message));
  await pg.goto(`${B}/login`, { waitUntil: 'networkidle' });
  await pg.fill('input[type=email]', 'admin@accessfit.com.br');
  await pg.fill('input[type=password]', process.env.ADMIN_PW);
  await pg.click('button[type=submit]');
  await pg.waitForTimeout(3500);

  const dados = await pg.evaluate(async () => {
    const r = await fetch('/api/admin/parceiras');
    const d = await r.json();
    return (d.parceiras || []).find(p => p.id === 'parc-teste') || null;
  });
  checa('a parceira aparece na API', !!dados, dados ? dados.nome : 'não achei');
  if (dados) {
    checa('o vendido é a base das duas vendas', dados.vendido === 780, `R$ ${dados.vendido}`);
    checa('o cashback gerado é 10% disso', dados.cashbackGerado === 78, `R$ ${dados.cashbackGerado}`);
    checa('já creditado soma só os cashbacks', dados.jaCreditado === 78, `R$ ${dados.jaCreditado}`);
    checa('recebido soma tudo que entrou', dados.recebido === 78, `R$ ${dados.recebido}`);
    checa('usado soma o que saiu', dados.usado === 30, `R$ ${dados.usado}`);
    /* O NÚMERO DA PERGUNTA: 78 recebidos − 30 gastos = 48. */
    checa('o saldo abate o que ela gastou', dados.saldoNaLoja === 48, `R$ ${dados.saldoNaLoja}`);
    checa('e a conta fecha: recebido − usado = saldo',
          Math.abs(dados.recebido - dados.usado - dados.saldoNaLoja) < 0.01,
          `${dados.recebido} − ${dados.usado} ≠ ${dados.saldoNaLoja}`);
    /* Gastar não pode reabrir cashback já pago. */
    checa('gastar não faz o cashback voltar a "falta creditar"', dados.aCreditar === 0, `R$ ${dados.aCreditar}`);
    checa('o extrato veio com os três movimentos',
          (dados.extrato || []).length === 3, `${(dados.extrato || []).length}`);
  }

  // ── a tela ──
  await pg.goto(`${B}/admin/parceiras`, { waitUntil: 'networkidle' });
  await pg.waitForTimeout(2200);
  const tela = await pg.locator('body').innerText();
  checa('a tela diz quanto ela já usou', /já usou/i.test(tela));
  checa('e escreve a conta por extenso',
        /Recebeu .*já usou .*sobra/i.test(tela.replace(/\n/g, ' ')),
        (tela.replace(/\n/g, ' ').match(/Recebeu[^·]*·[^·]*·[^\n]{0,30}/) || ['não achei'])[0]);
  checa('o extrato pode ser aberto', await pg.locator('[data-bloco="extrato-parceira"]').count() >= 1);
  await pg.locator('[data-bloco="extrato-parceira"]').first().click().catch(() => {});
  await pg.waitForTimeout(600);
  const linhas = await pg.locator('[data-linha-extrato]').count();
  checa('o extrato lista os movimentos', linhas >= 3, `${linhas} linhas`);
  checa('e marca a saída com sinal de menos',
        /−\s*R\$\s*30,00/.test(await pg.locator('body').innerText()),
        (await pg.locator('body').innerText()).match(/[−-]\s*R\$\s*30,00/)?.[0] || 'não achei');

  // ── a página dela ──
  await pg.goto(`${B}/parceira/tok-parc-teste-0123456789`, { waitUntil: 'networkidle' });
  await pg.waitForTimeout(1500);
  const dela = await pg.locator('body').innerText();
  checa('a página dela mostra o saldo certo', /R\$\s*48,00/.test(dela),
        (dela.match(/R\$\s*[\d.,]+/g) || []).slice(0, 4).join(' · '));
  checa('e explica quanto já foi usado', /você já usou/i.test(dela));

  checa('sem quebra de JavaScript', quebras.length === 0, quebras[0] || '');
} finally {
  limpa();
  await b.close();
}

checa('os dados de teste foram apagados',
      Number(sql(`select count(*) from "Parceira" where id='parc-teste'`)) === 0);

console.log('PASSOU:'); ok.forEach(o => console.log('  ✓', o));
if (falhou.length) { console.log('FALHOU:'); falhou.forEach(f => console.log('  ✗', f)); }
console.log(`\n${ok.length}/${ok.length + falhou.length}`);
process.exit(falhou.length ? 1 : 0);
