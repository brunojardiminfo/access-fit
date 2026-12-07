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

// ── 2b. a marcação do link sobrevive à navegação ──
/*
 * O DEFEITO QUE ISTO IMPEDE é o que torna a marcação inútil: ela entra pelo
 * link da bio, OLHA A VITRINE, e só então chama no WhatsApp. Nesse clique a
 * URL já não tem marcação nenhuma. Se a origem não tiver sido guardada, o
 * cartão diz "direto" e a pergunta "o anúncio deu retorno?" fica sem
 * resposta — sem erro em lugar nenhum.
 */
sql(`delete from "CrmTask" where kind='lead-whats'`);
const vinda = await b.newContext({ viewport: { width: 420, height: 900 } });
const pb = await vinda.newPage();
await pb.goto(`${B}/?origem=bio&campanha=natal`, { waitUntil: 'networkidle' });
await pb.waitForTimeout(700);
// navega para longe: é aqui que a marcação se perderia
await pb.goto(`${B}/produtos`, { waitUntil: 'networkidle' });
await pb.waitForTimeout(600);
await pb.goto(`${B}/`, { waitUntil: 'networkidle' });
await pb.waitForTimeout(700);
await pb.evaluate(() => {
  const a = [...document.querySelectorAll('a')].find(x => /wa\.me/.test(x.href));
  if (a) { a.removeAttribute('target'); a.addEventListener('click', e => e.preventDefault(), true); a.click(); }
});
await pb.waitForTimeout(1500);
const meta = sql(`select coalesce(max(meta),'{}') from "CrmTask" where kind='lead-whats'`);
checa('a origem do link sobrevive a duas navegações', /"veioDe":"bio"/.test(meta), meta);
checa('e a campanha vem junto', /"campanha":"natal"/.test(meta), meta);

// marcação velha não pode creditar venda nova
/*
 * Envelhecer o que ESTIVER guardado, sem supor que há algo. Quando a
 * gravação está quebrada não há nada no localStorage, e a versão anterior
 * disto estourava com "Cannot set properties of null" — levando junto o
 * relatório das asserções que já tinham acusado o defeito de verdade.
 */
const envelheceu = await pb.evaluate(() => {
  const cru = localStorage.getItem('af_origem');
  if (!cru) return false;
  const d = JSON.parse(cru);
  d.em = Date.now() - 40 * 86400000;           // 40 dias atrás
  localStorage.setItem('af_origem', JSON.stringify(d));
  return true;
});
checa('havia marcação guardada para envelhecer', envelheceu);
sql(`delete from "CrmTask" where kind='lead-whats'`);
await pb.goto(`${B}/`, { waitUntil: 'networkidle' });
await pb.waitForTimeout(700);
await pb.evaluate(() => {
  const a = [...document.querySelectorAll('a')].find(x => /wa\.me/.test(x.href));
  if (a) { a.removeAttribute('target'); a.addEventListener('click', e => e.preventDefault(), true); a.click(); }
});
await pb.waitForTimeout(1500);
const velha = sql(`select coalesce(max(meta),'{}') from "CrmTask" where kind='lead-whats'`);
checa('marcação de 40 dias expira e vira "direto"', /"veioDe":"direto"/.test(velha), velha);
await vinda.close();
sql(`delete from "CrmTask" where kind='lead-whats'`);

// recria o cartão sem marcação para o resto do teste
const sem = await b.newContext({ viewport: { width: 420, height: 900 } });
const ps = await sem.newPage();
await ps.goto(`${B}/`, { waitUntil: 'networkidle' });
await ps.waitForTimeout(700);
await ps.evaluate(() => {
  const a = [...document.querySelectorAll('a')].find(x => /wa\.me/.test(x.href));
  if (a) { a.removeAttribute('target'); a.addEventListener('click', e => e.preventDefault(), true); a.click(); }
});
await ps.waitForTimeout(1400);
await sem.close();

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
