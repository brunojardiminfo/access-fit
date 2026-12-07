/**
 * O Pixel só existe quando ele configurar o ID — e some sem deixar rastro.
 *
 * O QUE ERRARIA EM SILÊNCIO, e é o pior dos dois lados:
 *  1. o site carregar o script da Meta sem ID nenhum, ou com um ID vazio:
 *     manda dado para lugar nenhum e ainda atrasa a vitrine;
 *  2. o Pixel entrar no ADMIN. Ele mexe no sistema o dia inteiro — cada
 *     tela que ele abre viraria "visita" e cada venda que ele registra
 *     viraria conversão. A campanha passaria a procurar gente parecida com
 *     o dono da loja, que é a única pessoa que nunca vai comprar.
 *
 * Nenhum dos dois aparece na tela: o segundo só apareceria meses depois,
 * como campanha cara que não vende.
 */
import { chromium } from 'playwright';

const B = process.env.BASE || 'http://localhost:3101';
const ok = [], falhou = [];
const checa = (n, c, d = '') => (c ? ok : falhou).push(n + (d ? ` (${d})` : ''));

const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
const ctx = await b.newContext({ viewport: { width: 420, height: 1200 } });

// tudo que sair para a Meta, de qualquer página
const paraMeta = [];
/*
 * ABORTADAS, não deixadas passar. Com um ID de teste a chamada iria mesmo
 * para a Meta e levaria junto a URL da página. Registrar a TENTATIVA prova
 * o que o teste precisa provar; transmitir não prova nada a mais.
 */
await ctx.route('**/*', r => {
  const u = r.request().url();
  if (/facebook\.(net|com)|connect\.facebook/.test(u)) { paraMeta.push(u); return r.abort(); }
  return r.continue();
});

const pg = await ctx.newPage();
const quebras = []; pg.on('pageerror', e => quebras.push(e.message));

const temId = !!(process.env.NEXT_PUBLIC_META_PIXEL_ID || '').trim();

for (const rota of ['/', '/produtos', '/vale-presente']) {
  await pg.goto(`${B}${rota}`, { waitUntil: 'networkidle' });
  await pg.waitForTimeout(900);
}
const fbqPublico = await pg.evaluate(() => typeof window.fbq);

if (temId) {
  checa('com ID configurado, o fbq existe no site', fbqPublico === 'function', fbqPublico);
  checa('e o script da Meta é carregado', paraMeta.length > 0, `${paraMeta.length} chamadas`);
} else {
  /*
   * Este é o estado em que o código vai para produção hoje: ele ainda não
   * criou o Pixel. Nada pode sair daqui.
   */
  checa('sem ID, o fbq nem é criado', fbqPublico === 'undefined', fbqPublico);
  checa('sem ID, nada é pedido à Meta', paraMeta.length === 0, paraMeta[0] || 'nenhuma');
  checa('sem ID, nenhum script da Meta no HTML',
        !(await pg.content()).includes('connect.facebook.net'));
}

// ── logado como dono, o Pixel some do site inteiro ──
/*
 * A lista é zerada DEPOIS do login, não antes. A primeira versão zerava
 * antes e acusava uma chamada à Meta no admin — que na verdade tinha saído
 * da página /login, que é pública e compartilhada com as clientes. O teste
 * estava medindo a própria etapa de preparação.
 */
await pg.goto(`${B}/login`, { waitUntil: 'networkidle' });
await pg.fill('input[type=email]', 'admin@accessfit.com.br');
await pg.fill('input[type=password]', process.env.ADMIN_PW);
await pg.click('button[type=submit]'); await pg.waitForTimeout(3500);
paraMeta.length = 0;

/*
 * A VITRINE, não só o admin. Ele passa o dia conferindo peça no site —
 * cada visita dessas viraria ViewContent e ensinaria a Meta a procurar
 * gente parecida com ele.
 */
for (const rota of ['/', '/produtos', '/vale-presente']) {
  await pg.goto(`${B}${rota}`, { waitUntil: 'networkidle' });
  await pg.waitForTimeout(900);
}
const fbqDono = await pg.evaluate(() => typeof window.fbq);
checa('logado como dono, a vitrine não carrega o Pixel', fbqDono === 'undefined', fbqDono);
checa('logado como dono, a vitrine não pede nada à Meta',
      paraMeta.length === 0, paraMeta[0] || 'nenhuma');

paraMeta.length = 0;
for (const rota of ['/admin', '/admin/stories', '/admin/vale-presente']) {
  await pg.goto(`${B}${rota}`, { waitUntil: 'networkidle' });
  await pg.waitForTimeout(800);
}
const fbqAdmin = await pg.evaluate(() => typeof window.fbq);
checa('o admin não carrega o Pixel', fbqAdmin === 'undefined', fbqAdmin);
checa('o admin não pede nada à Meta', paraMeta.length === 0, paraMeta[0] || 'nenhuma');
checa('o admin não traz o script no HTML',
      !(await pg.content()).includes('connect.facebook.net'));

checa('sem quebra de JavaScript', quebras.length === 0, quebras[0] || '');

console.log(`ID configurado: ${temId ? 'sim' : 'não'}`);
console.log('PASSOU:'); ok.forEach(o => console.log('  ✓', o));
if (falhou.length) { console.log('FALHOU:'); falhou.forEach(f => console.log('  ✗', f)); }
console.log(`\n${ok.length}/${ok.length + falhou.length}`);
await b.close(); process.exit(falhou.length ? 1 : 0);
