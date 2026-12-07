/**
 * O caminho gratuito inteiro: clique no site → cartão no funil → arrastar.
 *
 * O QUE ERRARIA EM SILÊNCIO:
 *  1. o beacon não sair, ou a rota não gravar. Ninguém percebe: o WhatsApp
 *     abre igual, a cliente é atendida igual, e o funil fica vazio para
 *     sempre sem nenhum erro em lugar nenhum;
 *  2. clicar três vezes virar três cartões. Kanban com duplicata é kanban
 *     que ninguém abre;
 *  3. mover para "Fechou" não encerrar a tarefa na fila — e aí no dia
 *     seguinte a fila manda cobrar de novo quem já comprou;
 *  4. a própria loja clicando virar lead.
 */
import { chromium } from 'playwright';
import { execSync } from 'child_process';
import { writeFileSync, chmodSync } from 'fs';

const B = process.env.BASE || 'http://localhost:3101';
const ok = [], falhou = [];
const checa = (n, c, d = '') => (c ? ok : falhou).push(n + (d ? ` (${d})` : ''));
const sql = q => { writeFileSync('/tmp/t-funil.sql', q + '\n'); chmodSync('/tmp/t-funil.sql', 0o644);
  return execSync('su postgres -c "psql -d afdemo -Atqf /tmp/t-funil.sql"').toString().trim(); };

sql(`delete from "CrmTask" where kind = 'lead-whats'`);

const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });

// ── 1. visitante anônima clica no WhatsApp da home ──
const anon = await b.newContext({ viewport: { width: 420, height: 900 } });
const pv = await anon.newPage();
await pv.goto(`${B}/`, { waitUntil: 'networkidle' });
await pv.waitForTimeout(800);
// o link abre outra aba; o que importa é o beacon, então o clique é interceptado
await pv.evaluate(() => {
  const a = [...document.querySelectorAll('a')].find(x => /wa\.me/.test(x.href));
  if (a) { a.removeAttribute('target'); a.addEventListener('click', e => e.preventDefault(), true); a.click(); }
});
await pv.waitForTimeout(1500);
checa('o clique no site virou cartão', Number(sql(`select count(*) from "CrmTask" where kind='lead-whats'`)) === 1,
      sql(`select coalesce(string_agg(title, ' | '), 'nenhum') from "CrmTask" where kind='lead-whats'`));
checa('e o cartão nasce na coluna "chamar"',
      sql(`select coalesce(max(etapa),'-') from "CrmTask" where kind='lead-whats'`) === 'chamar');

// ── 2. clicar de novo não duplica ──
for (let i = 0; i < 2; i++) {
  await pv.evaluate(() => {
    const a = [...document.querySelectorAll('a')].find(x => /wa\.me/.test(x.href));
    if (a) a.click();
  });
  await pv.waitForTimeout(700);
}
checa('clicar de novo não duplica o cartão',
      Number(sql(`select count(*) from "CrmTask" where kind='lead-whats'`)) === 1,
      `${sql(`select count(*) from "CrmTask" where kind='lead-whats'`)} cartões`);
await anon.close();

// ── 3. o funil mostra o cartão e move ──
const ctx = await b.newContext({ viewport: { width: 1200, height: 900 } });
const pg = await ctx.newPage();
const quebras = []; pg.on('pageerror', e => quebras.push(e.message));
await pg.goto(`${B}/login`, { waitUntil: 'networkidle' });
await pg.fill('input[type=email]', 'admin@accessfit.com.br');
await pg.fill('input[type=password]', process.env.ADMIN_PW);
await pg.click('button[type=submit]'); await pg.waitForTimeout(3500);
await pg.goto(`${B}/admin/funil`, { waitUntil: 'networkidle' });
await pg.waitForTimeout(1500);

checa('o funil tem as cinco colunas', await pg.locator('[data-coluna]').count() === 5,
      `${await pg.locator('[data-coluna]').count()}`);
const naChamar = await pg.locator('[data-coluna="chamar"] [data-cartao]').count();
checa('o cartão aparece em "chamar"', naChamar === 1, `${naChamar}`);

/*
 * PARA AQUI SE NÃO HÁ CARTÃO, em vez de seguir e estourar num seletor que
 * nunca vai aparecer. Na primeira vez que rodei o controle, o teste morreu
 * com um TimeoutError e levou junto o relatório das asserções que já tinham
 * passado — ninguém lendo aquilo saberia o que falhou de verdade.
 */
if (naChamar === 0) {
  console.log('FALHOU:'); falhou.forEach(f => console.log('  ✗', f));
  console.log('  (sem cartão no funil, o resto do teste não tem o que exercitar)');
  console.log(`\n${ok.length}/${ok.length + falhou.length}`);
  await b.close(); process.exit(1);
}

await pg.locator('[data-coluna="chamar"] [data-mover="frente"]').first().click();
await pg.waitForTimeout(1200);
checa('avançar move de coluna no banco',
      sql(`select coalesce(max(etapa),'-') from "CrmTask" where kind='lead-whats'`) === 'conversando',
      sql(`select coalesce(max(etapa),'-') from "CrmTask" where kind='lead-whats'`));

// ── 4. fechar na coluna também encerra a tarefa da fila ──
sql(`update "CrmTask" set etapa='proposta' where kind='lead-whats'`);
await pg.reload({ waitUntil: 'networkidle' }); await pg.waitForTimeout(1300);
await pg.locator('[data-coluna="proposta"] [data-mover="frente"]').first().click();
await pg.waitForTimeout(1200);
const fechado = sql(`select etapa || '/' || status from "CrmTask" where kind='lead-whats'`);
checa('mover para Fechou encerra a tarefa da fila', fechado === 'fechou/feita', fechado);

// ── 5. a própria loja clicando não vira lead ──
sql(`delete from "CrmTask" where kind='lead-whats'`);
await pg.goto(`${B}/`, { waitUntil: 'networkidle' });
await pg.waitForTimeout(800);
await pg.evaluate(() => {
  const a = [...document.querySelectorAll('a')].find(x => /wa\.me/.test(x.href));
  if (a) { a.removeAttribute('target'); a.addEventListener('click', e => e.preventDefault(), true); a.click(); }
});
await pg.waitForTimeout(1500);
checa('a própria loja clicando não vira lead',
      Number(sql(`select count(*) from "CrmTask" where kind='lead-whats'`)) === 0,
      `${sql(`select count(*) from "CrmTask" where kind='lead-whats'`)} cartões`);

checa('sem quebra de JavaScript', quebras.length === 0, quebras[0] || '');

sql(`delete from "CrmTask" where kind='lead-whats'`);
console.log('PASSOU:'); ok.forEach(o => console.log('  ✓', o));
if (falhou.length) { console.log('FALHOU:'); falhou.forEach(f => console.log('  ✗', f)); }
console.log(`\n${ok.length}/${ok.length + falhou.length}`);
await b.close(); process.exit(falhou.length ? 1 : 0);
