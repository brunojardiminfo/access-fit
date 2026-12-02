/**
 * Os enfeites de Natal existem MESMO na imagem gerada.
 *
 * Os outros testes de story olham a tela: botão presente, texto certo. A
 * camada de Natal não está na tela — está dentro do JPEG. Se natalAtivo()
 * voltar false por um erro de fuso, ou se alguém reordenar o desenho e um
 * brilho cair em cima do enfeite, nenhum teste de tela reclama e o story
 * sai sem Natal em plena véspera.
 *
 * Então aqui a imagem é decodificada e os pixels são contados nas duas
 * regiões onde o vermelho tem de estar. É o único jeito de a falha aparecer.
 */
import { chromium } from 'playwright';
import { readFileSync } from 'fs';

const B = process.env.BASE || 'http://localhost:3101';
const ok = [], falhou = [];
const checa = (n, c, d = '') => (c ? ok : falhou).push(n + (d ? ` (${d})` : ''));

const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
const ctx = await b.newContext({ viewport: { width: 420, height: 1200 }, acceptDownloads: true });
const pg = await ctx.newPage();

await pg.goto(`${B}/login`, { waitUntil: 'networkidle' });
await pg.fill('input[type=email]', 'admin@accessfit.com.br');
await pg.fill('input[type=password]', process.env.ADMIN_PW);
await pg.click('button[type=submit]'); await pg.waitForTimeout(3500);
await pg.goto(`${B}/admin/stories`, { waitUntil: 'networkidle' });
await pg.waitForTimeout(1500);

const esperaNatal = await pg.evaluate(() => {
  // mesma janela de natal.ts, lida do próprio navegador que desenhou
  const h = new Date(Date.now() - 3 * 3600000);
  const m = h.getUTCMonth() + 1, d = h.getUTCDate();
  return m === 12 && d <= 25;
});

const botao = pg.locator('button[data-passo="peca"]').first();
checa('tem um story de peça para gerar', await botao.count() === 1);

const espera = pg.waitForEvent('download', { timeout: 30000 }).catch(() => null);
await botao.click();
const dl = await espera;
checa('o story foi gerado', !!dl);
if (!dl) { console.log('FALHOU: sem imagem'); await b.close(); process.exit(1); }
const arq = '/tmp/natal-no-story.jpg';
await dl.saveAs(arq);

// decodifica no próprio navegador: node não lê JPEG sozinho
const b64 = readFileSync(arq).toString('base64');
const pixels = await pg.evaluate(async (dados) => {
  const img = new Image();
  await new Promise((r, e) => { img.onload = r; img.onerror = e; img.src = `data:image/jpeg;base64,${dados}`; });
  const c = document.createElement('canvas');
  c.width = img.width; c.height = img.height;
  const x = c.getContext('2d');
  x.drawImage(img, 0, 0);
  // vermelho do Natal é #b3202f: muito vermelho, pouco verde e pouco azul
  const vermelho = (r, g, bl) => r > 120 && r < 215 && g < 95 && bl < 110 && r - g > 70;
  const contar = (x0, y0, w, h) => {
    const d = x.getImageData(x0, y0, w, h).data;
    let n = 0;
    for (let i = 0; i < d.length; i += 4) if (vermelho(d[i], d[i + 1], d[i + 2])) n++;
    return n / (w * h);
  };
  return {
    largura: img.width, altura: img.height,
    etiqueta: contar(760, 100, 260, 110),   // canto de cima à direita
    // embaixo não tem nada vermelho: a tarja "ideia de presente" saiu a
    // pedido dele. A amostra fica como guarda de que o rodapé continua
    // limpo — era ali que um brilho caía em cima do enfeite.
    rodape: contar(70, 1660, 500, 130)
  };
}, b64);

checa('a imagem tem o tamanho de story', pixels.largura === 1080 && pixels.altura === 1920,
      `${pixels.largura}x${pixels.altura}`);

if (esperaNatal) {
  /*
   * Os limiares são frouxos de propósito: o que importa é "há vermelho de
   * Natal aqui", não quantos pixels. Um limiar justo quebraria ao mudar uma
   * palavra do enfeite, e aí o teste viraria barulho em vez de aviso.
   */
  checa('a etiqueta de presente está na imagem', pixels.etiqueta > 0.15,
        `${(pixels.etiqueta * 100).toFixed(0)}% de vermelho no canto`);
  checa('o rodapé do story fica limpo', pixels.rodape < 0.05,
        `${(pixels.rodape * 100).toFixed(0)}% de vermelho embaixo`);
} else {
  // fora de dezembro o enfeite NÃO pode aparecer: o story volta ao normal sozinho
  checa('fora do Natal não tem etiqueta', pixels.etiqueta < 0.05,
        `${(pixels.etiqueta * 100).toFixed(0)}%`);
  checa('fora do Natal o rodapé também fica limpo', pixels.rodape < 0.05,
        `${(pixels.rodape * 100).toFixed(0)}%`);
}

console.log(`janela de Natal: ${esperaNatal ? 'sim' : 'não'}`);
console.log('PASSOU:'); ok.forEach(o => console.log('  ✓', o));
if (falhou.length) { console.log('FALHOU:'); falhou.forEach(f => console.log('  ✗', f)); }
console.log(`\n${ok.length}/${ok.length + falhou.length}`);
await b.close(); process.exit(falhou.length ? 1 : 0);
