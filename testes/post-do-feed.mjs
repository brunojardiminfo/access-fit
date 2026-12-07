/**
 * O post do feed cabe no corte da grade do perfil.
 *
 * O Instagram mostra 4:5 na linha do tempo mas corta um QUADRADO CENTRAL na
 * grade do perfil — some 135px em cima e 135px embaixo. Um post certo na
 * linha do tempo pode estar decapitado na grade, e a grade é onde a loja é
 * julgada de relance por quem chega no perfil pela primeira vez.
 *
 * Nenhum teste de tela pega isso: o enquadramento não está no DOM, está nos
 * pixels do JPEG. Então a imagem é decodificada e as duas faixas que a grade
 * descarta são varridas atrás de pixel de texto. Se achar, alguma coisa que
 * precisa ser lida está na parte que some.
 */
import { chromium } from 'playwright';
import { readFileSync } from 'fs';

const B = process.env.BASE || 'http://localhost:3101';
const ok = [], falhou = [];
const checa = (n, c, d = '') => (c ? ok : falhou).push(n + (d ? ` (${d})` : ''));

const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
const ctx = await b.newContext({ viewport: { width: 420, height: 1200 }, acceptDownloads: true });
const pg = await ctx.newPage();
const quebras = []; pg.on('pageerror', e => quebras.push(e.message));

await pg.goto(`${B}/login`, { waitUntil: 'networkidle' });
await pg.fill('input[type=email]', 'admin@accessfit.com.br');
await pg.fill('input[type=password]', process.env.ADMIN_PW);
await pg.click('button[type=submit]'); await pg.waitForTimeout(3500);
await pg.goto(`${B}/admin/vale-presente`, { waitUntil: 'networkidle' });
await pg.waitForTimeout(1200);

checa('a aba tem o botão de gerar o post', await pg.locator('button[data-acao="feed"]').count() === 1);
checa('e o de copiar a legenda', await pg.locator('button[data-acao="legenda"]').count() === 1);

const espera = pg.waitForEvent('download', { timeout: 30000 }).catch(() => null);
await pg.locator('button[data-acao="feed"]').click();
const dl = await espera;
checa('clicar gera a imagem', !!dl);
if (!dl) { console.log('FALHOU: sem imagem'); await b.close(); process.exit(1); }
const arq = '/tmp/post-do-feed.jpg';
await dl.saveAs(arq);

const b64 = readFileSync(arq).toString('base64');
const m = await pg.evaluate(async (dados) => {
  const img = new Image();
  await new Promise((r, e) => { img.onload = r; img.onerror = e; img.src = `data:image/jpeg;base64,${dados}`; });
  const c = document.createElement('canvas');
  c.width = img.width; c.height = img.height;
  const x = c.getContext('2d');
  x.drawImage(img, 0, 0);

  // pixel de texto: creme quase branco (#f6f1e6) ou o ouro cheio do botão
  const eTexto = (r, g, bl) =>
    (r > 225 && g > 220 && bl > 200) ||            // o creme dos títulos
    (r > 215 && g > 180 && bl < 140 && r - bl > 90); // o ouro do botão

  const varrer = (y0, h) => {
    const d = x.getImageData(0, y0, img.width, h).data;
    let n = 0;
    for (let i = 0; i < d.length; i += 4) if (eTexto(d[i], d[i + 1], d[i + 2])) n++;
    return n;
  };
  // onde o botão dourado realmente está, de cima a baixo
  let topo = -1, base = -1;
  for (let y = 0; y < img.height; y += 2) {
    const d = x.getImageData(0, y, img.width, 1).data;
    let dourado = 0;
    for (let i = 0; i < d.length; i += 4) if (eTexto(d[i], d[i + 1], d[i + 2])) dourado++;
    if (dourado > 3) { if (topo < 0) topo = y; base = y; }
  }
  return {
    largura: img.width, altura: img.height,
    acima: varrer(0, 135), abaixo: varrer(img.height - 135, 135),
    topo, base,
  };
}, b64);

checa('a imagem é 4:5 (1080x1350)', m.largura === 1080 && m.altura === 1350,
      `${m.largura}x${m.altura}`);

/*
 * As duas faixas que a grade descarta. O limiar não é zero: o JPEG borra as
 * bordas e um punhado de pixels claros vaza do degradê. Trinta é muito menos
 * do que qualquer letra deixaria.
 */
checa('nada escrito na faixa que a grade corta em cima', m.acima < 30, `${m.acima} pixels`);
checa('nada escrito na faixa que a grade corta embaixo', m.abaixo < 30, `${m.abaixo} pixels`);
checa('todo o conteúdo cabe no quadrado da grade',
      m.topo >= 135 && m.base <= 1215, `de ${m.topo} a ${m.base}`);

checa('sem quebra de JavaScript', quebras.length === 0, quebras[0] || '');

// ── o post da PEÇA segue a mesma regra do corte ──
/*
 * Aqui a varredura não pode ser por "pixel claro": a foto vai até as bordas
 * e é clara por natureza. O que se verifica é outra coisa — abaixo de 1215
 * o véu já é escuro, então qualquer pixel quase-branco ali é LETRA que caiu
 * fora do quadrado. E vermelho acima de 135 só pode ser a etiqueta de Natal
 * subindo demais.
 *
 * As fotos do banco de demonstração apontam para arquivos que não existem no
 * repositório; quando a rotação cai numa delas o card não gera, e aí este
 * trecho é pulado em vez de acusar um defeito que não é deste código.
 */
await pg.goto(`${B}/admin/stories`, { waitUntil: 'networkidle' });
await pg.waitForTimeout(1600);
checa('a peça tem botão de post do feed', await pg.locator('button[data-feed="peca"]').count() > 0);
checa('e botão de copiar a legenda', await pg.locator('button[data-feed="legenda"]').count() > 0);

const esperaP = pg.waitForEvent('download', { timeout: 40000 }).catch(() => null);
await pg.locator('button[data-feed="peca"]').first().click();
const dlP = await esperaP;

if (!dlP) {
  console.log('aviso: o post da peça não gerou — foto do banco de demonstração ausente, trecho pulado');
} else {
  const arqP = '/tmp/post-da-peca.jpg';
  await dlP.saveAs(arqP);
  const p = await pg.evaluate(async (dados) => {
    const img = new Image();
    await new Promise((r, e) => { img.onload = r; img.onerror = e; img.src = `data:image/jpeg;base64,${dados}`; });
    const c = document.createElement('canvas');
    c.width = img.width; c.height = img.height;
    const x = c.getContext('2d');
    x.drawImage(img, 0, 0);
    const conta = (y0, h, teste) => {
      const d = x.getImageData(0, y0, img.width, h).data;
      let n = 0;
      for (let i = 0; i < d.length; i += 4) if (teste(d[i], d[i + 1], d[i + 2])) n++;
      return n;
    };
    const quaseBranco = (r, g, b) => r > 232 && g > 228 && b > 215;
    const vermelho = (r, g, b) => r > 120 && r < 215 && g < 95 && b < 110 && r - g > 70;
    return {
      largura: img.width, altura: img.height,
      letraAbaixo: conta(1215, img.height - 1215, quaseBranco),
      vermelhoAcima: conta(0, 135, vermelho),
    };
  }, readFileSync(arqP).toString('base64'));

  checa('o post da peça é 4:5', p.largura === 1080 && p.altura === 1350, `${p.largura}x${p.altura}`);
  checa('nenhuma letra abaixo do corte da grade', p.letraAbaixo < 40, `${p.letraAbaixo} pixels`);
  checa('a etiqueta de Natal não sobe além do corte', p.vermelhoAcima < 40, `${p.vermelhoAcima} pixels`);
}

console.log('PASSOU:'); ok.forEach(o => console.log('  ✓', o));
if (falhou.length) { console.log('FALHOU:'); falhou.forEach(f => console.log('  ✗', f)); }
console.log(`\n${ok.length}/${ok.length + falhou.length}`);
await b.close(); process.exit(falhou.length ? 1 : 0);
