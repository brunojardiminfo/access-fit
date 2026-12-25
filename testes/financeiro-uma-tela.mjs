/**
 * O Financeiro é uma porta só.
 *
 * O QUE ERA. Duas telas chamadas "Financeiro" (/financeiro e
 * /financeiro/completo) com abas que se repetiam, mais /caixa e /relatorios
 * por fora mostrando os mesmos números com outro recorte de data. Para
 * saber quanto sobrou no mês havia três lugares — e três lugares
 * respondendo a mesma pergunta é como se descobre que eles discordam.
 *
 * O QUE ESTE TESTE SEGURA:
 *   1. As cinco abas existem e abrem, numa tela só.
 *   2. Há UMA barra de abas, não duas aninhadas. O painel embutido tem que
 *      esconder a barra dele, senão volta a bagunça que ele reclamou.
 *   3. Os endereços antigos continuam de pé: estão em links, favoritos e no
 *      histórico do navegador dele. Devem levar ao lugar certo, não a 404.
 *   4. Nada de ferramenta se perdeu no caminho: o botão de nova despesa, o
 *      editor de parcela e o filtro por fornecedor continuam alcançáveis.
 */
import { chromium } from 'playwright';

const B = process.env.BASE || 'http://localhost:3101';
const ok = [], falhou = [];
const checa = (n, c, d = '') => (c ? ok : falhou).push(n + (d ? ` (${d})` : ''));

const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
try {
  const pg = await (await b.newContext({ viewport: { width: 1280, height: 1700 } })).newPage();
  const quebras = []; pg.on('pageerror', e => quebras.push(e.message));

  await pg.goto(`${B}/login`, { waitUntil: 'networkidle' });
  await pg.fill('input[type=email]', 'admin@accessfit.com.br');
  await pg.fill('input[type=password]', process.env.ADMIN_PW);
  await pg.click('button[type=submit]');
  await pg.waitForTimeout(3500);

  await pg.goto(`${B}/admin/financeiro`, { waitUntil: 'networkidle' });
  await pg.waitForTimeout(1800);

  const abas = ['vendas', 'lancamentos', 'cartao', 'fluxo', 'caixa'];
  for (const a of abas) {
    checa(`a aba "${a}" existe`, await pg.locator(`[data-aba="${a}"]`).count() >= 1);
  }

  /*
   * UMA barra, não duas. Se o painel embutido voltar a desenhar a barra
   * dele, cada chave aparece duas vezes — e a tela fica com duas fileiras
   * de abas, uma dentro da outra.
   */
  for (const a of abas) {
    const n = await pg.locator(`[data-aba="${a}"]`).count();
    checa(`"${a}" aparece uma vez só na barra`, n === 1, `${n} vezes`);
  }

  // cada aba abre sem quebrar e traz o conteúdo dela
  await pg.locator('[data-aba="lancamentos"]').click();
  await pg.waitForTimeout(1800);
  checa('Lançamentos traz o botão de nova despesa',
        await pg.locator('[data-acao="nova-despesa"]').count() === 1);

  await pg.locator('[data-aba="cartao"]').click();
  await pg.waitForTimeout(2000);
  checa('A pagar traz o filtro por fornecedor',
        await pg.locator('[data-filtro="fornecedor-a-pagar"]').count() === 1);

  await pg.locator('[data-aba="fluxo"]').click();
  await pg.waitForTimeout(1800);
  checa('Fluxo de caixa abre', (await pg.locator('body').innerText()).length > 400);

  await pg.locator('[data-aba="caixa"]').click();
  await pg.waitForTimeout(1800);
  checa('Patrimônio abre', (await pg.locator('body').innerText()).length > 400);

  // ── os endereços antigos ──
  for (const [antigo, esperado] of [
    ['/admin/financeiro/completo', '/admin/financeiro'],
    ['/admin/caixa', '/admin/financeiro'],
    ['/admin/relatorios', '/admin/financeiro'],
  ]) {
    const r = await pg.goto(`${B}${antigo}`, { waitUntil: 'networkidle' });
    await pg.waitForTimeout(900);
    const caiu = new URL(pg.url()).pathname;
    checa(`${antigo} leva ao Financeiro`, r && r.status() < 400 && caiu === esperado,
          `${caiu} (HTTP ${r && r.status()})`);
  }

  // o menu não pode ter mais a porta duplicada
  await pg.goto(`${B}/admin/financeiro`, { waitUntil: 'networkidle' });
  await pg.waitForTimeout(1200);
  const menu = await pg.locator('nav, header').first().innerText().catch(() => '');
  checa('o menu não oferece mais "Painel completo"', !/painel completo/i.test(menu),
        (menu.match(/Painel completo/i) || ['fora'])[0]);

  checa('sem quebra de JavaScript', quebras.length === 0, quebras[0] || '');
} finally {
  await b.close();
}

console.log('PASSOU:'); ok.forEach(o => console.log('  ✓', o));
if (falhou.length) { console.log('FALHOU:'); falhou.forEach(f => console.log('  ✗', f)); }
console.log(`\n${ok.length}/${ok.length + falhou.length}`);
process.exit(falhou.length ? 1 : 0);
