/**
 * Marcar de uma vez as contas antigas que já foram pagas.
 *
 * POR QUE PRECISOU EXISTIR. O campo "pago" das parcelas nasceu agora. Antes
 * dele, toda linha com vencimento contava como em aberto para sempre —
 * então, no dia em que entrou, um ano de parcelas já quitadas apareceu como
 * dívida e inflou o "a pagar" da tela inicial. Marcar uma a uma seriam
 * dezenas de cliques.
 *
 * O QUE ESTE TESTE SEGURA, em ordem de estrago:
 *
 *   1. NÃO PASSA DA DATA. Conta que vence depois do corte continua em
 *      aberto. Se passar, ele marca como pago o que ainda vai pagar e perde
 *      o controle do que deve.
 *   2. NÃO REESCREVE QUEM JÁ ESTAVA PAGO. A data do pagamento registrada
 *      antes é um fato; sobrescrever com a de hoje apagaria quando saiu.
 *   3. NÃO TOCA EM DESPESA À VISTA. Sem vencimento não há o que quitar.
 *   4. A PRÉVIA CONTA O MESMO que a ação marca — ela é o que protege contra
 *      um dia errado no campo da data.
 */
import { chromium } from 'playwright';
import { execSync } from 'child_process';
import { writeFileSync, chmodSync } from 'fs';

const B = process.env.BASE || 'http://localhost:3101';
const ok = [], falhou = [];
const checa = (n, c, d = '') => (c ? ok : falhou).push(n + (d ? ` (${d})` : ''));
const sql = q => { writeFileSync('/tmp/t-quitar.sql', q + '\n'); chmodSync('/tmp/t-quitar.sql', 0o644);
  return execSync('su postgres -c "psql -d afdemo -Atqf /tmp/t-quitar.sql"').toString().trim(); };

const MARCA = 'QUITAR TESTE';
const limpa = () => sql(`delete from "Expense" where description like '${MARCA}%'`);
limpa();

const CORTE = '2026-12-01';
const PAGO_ANTES = '2026-10-15 10:00:00';

const cria = (sufixo, vence, pagoEm) => sql(`
  insert into "Expense" (id,date,description,amount,category,"paymentMethod","dueDate","paidAt",installments,"installmentNumber","createdAt","updatedAt")
  values ('quitar-${sufixo}', ${vence ? `timestamp '${vence}'` : 'now()'}, '${MARCA} ${sufixo}', 100,
          'estoque','quinzenal', ${vence ? `timestamp '${vence}'` : 'null'},
          ${pagoEm ? `timestamp '${pagoEm}'` : 'null'}, 1, 1, now(), now())`);

cria('velha-1', '2026-09-10 00:00:00', null);
cria('velha-2', '2026-11-20 00:00:00', null);
cria('no-corte', '2026-12-01 00:00:00', null);   // o próprio dia tem que entrar
cria('futura',  '2027-01-10 00:00:00', null);    // não pode ser tocada
cria('ja-paga', '2026-10-05 00:00:00', PAGO_ANTES);
cria('a-vista', null, null);                      // sem vencimento

const semeadas = Number(sql(`select count(*) from "Expense" where description like '${MARCA}%'`));
if (semeadas !== 6) { console.log(`FALHOU: semeou ${semeadas} de 6`); limpa(); process.exit(1); }

const estado = id => sql(`select case when "paidAt" is null then 'aberto'
  else to_char("paidAt",'YYYY-MM-DD HH24:MI') end from "Expense" where id='quitar-${id}'`);

const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
try {
  const pg = await (await b.newContext({ viewport: { width: 1280, height: 1600 } })).newPage();
  const quebras = []; pg.on('pageerror', e => quebras.push(e.message));
  pg.on('dialog', d => d.accept());   // o confirm() da tela

  await pg.goto(`${B}/login`, { waitUntil: 'networkidle' });
  await pg.fill('input[type=email]', 'admin@accessfit.com.br');
  await pg.fill('input[type=password]', process.env.ADMIN_PW);
  await pg.click('button[type=submit]');
  await pg.waitForTimeout(3500);

  // ── a prévia, pela API: quantas o sistema diz que vai marcar ──
  const previa = await pg.evaluate(async (ate) => {
    const r = await fetch(`/api/admin/despesas/quitar-ate?ate=${ate}`);
    return r.ok ? await r.json() : null;
  }, CORTE);
  checa('a prévia responde', !!previa, previa ? `${previa.quantas} contas` : 'sem resposta');
  /*
   * São exatamente as três minhas: velha-1, velha-2 e no-corte. O banco de
   * demonstração tem outras despesas, então o teste conta as DELE, não o
   * total — somar o resto faria o número variar conforme o banco.
   */
  const minhasNaPrevia = Number(sql(`select count(*) from "Expense"
    where description like '${MARCA}%' and "paidAt" is null and "dueDate" is not null
      and "dueDate" <= timestamp '${CORTE} 23:59:59'`));
  checa('a prévia enxerga as três que vencem até o corte', minhasNaPrevia === 3, `${minhasNaPrevia}`);

  // ── a tela mostra a prévia antes do botão ──
  await pg.goto(`${B}/admin/financeiro/completo`, { waitUntil: 'networkidle' });
  await pg.waitForTimeout(1500);
  await pg.locator('[data-aba="cartao"]').click();
  await pg.waitForTimeout(1800);
  checa('o bloco de quitar aparece', await pg.locator('[data-bloco="quitar-antigas"]').count() === 1);
  const mostrado = Number(await pg.locator('[data-valor="previa-quantas"]').innerText().catch(() => '0'));
  checa('a tela mostra o mesmo número da prévia', mostrado === (previa?.quantas ?? -1),
        `tela ${mostrado} · api ${previa?.quantas}`);

  // ── confirma ──
  await pg.locator('[data-campo="quitar-ate"]').fill(CORTE);
  await pg.waitForTimeout(600);
  await pg.locator('[data-acao="quitar-antigas"]').click();
  await pg.waitForTimeout(2500);

  checa('a conta de setembro ficou paga', estado('velha-1') !== 'aberto', estado('velha-1'));
  checa('a de novembro ficou paga', estado('velha-2') !== 'aberto', estado('velha-2'));
  checa('a que vence no próprio dia do corte entrou', estado('no-corte') !== 'aberto', estado('no-corte'));

  checa('a que vence em janeiro CONTINUA em aberto', estado('futura') === 'aberto', estado('futura'));
  checa('a que já estava paga manteve a data original',
        estado('ja-paga').startsWith('2026-10-15'), estado('ja-paga'));
  checa('despesa à vista não foi tocada', estado('a-vista') === 'aberto', estado('a-vista'));

  checa('a tela avisa quantas marcou',
        /conta\(s\) marcada/i.test(await pg.locator('[data-recado="quitar"]').innerText().catch(() => '')),
        await pg.locator('[data-recado="quitar"]').innerText().catch(() => 'sem recado'));
  checa('sem quebra de JavaScript', quebras.length === 0, quebras[0] || '');
} finally {
  limpa();
  await b.close();
}

checa('as despesas de teste foram apagadas',
      Number(sql(`select count(*) from "Expense" where description like '${MARCA}%'`)) === 0);

console.log('PASSOU:'); ok.forEach(o => console.log('  ✓', o));
if (falhou.length) { console.log('FALHOU:'); falhou.forEach(f => console.log('  ✗', f)); }
console.log(`\n${ok.length}/${ok.length + falhou.length}`);
process.exit(falhou.length ? 1 : 0);
