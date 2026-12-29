/**
 * QUAL FOTO VAI PARA O STORY.
 *
 * O PEDIDO DELE: "a primeira foto do Top Aline é um top cinza, que não é o
 * que mais sai. Eu queria selecionar ou vermelho ou amarelo."
 *
 * A tela sempre usava a PRIMEIRA foto do catálogo, sem escolha. E a primeira
 * foto do catálogo não é a que mais vende.
 *
 * O QUE ESTE TESTE SEGURA, e por que ele não se contenta com a interface:
 * conferir que o botão ficou dourado não prova nada — prova que o CSS mudou.
 * O que importa é a foto escolhida chegar ao DESENHO. Então o teste espiona
 * o `drawImage` do canvas e lê a URL que de fato foi pintada.
 */
import { chromium } from 'playwright';
import { execSync } from 'child_process';
import { writeFileSync, chmodSync, readFileSync } from 'fs';

const B = process.env.BASE || 'http://localhost:3101';
const ok = [], falhou = [];
const checa = (n, c, d = '') => (c ? ok : falhou).push(n + (d ? ` (${d})` : ''));
const sql = q => { writeFileSync('/tmp/t-foto.sql', q + '\n'); chmodSync('/tmp/t-foto.sql', 0o644);
  return execSync('su postgres -c "psql -d afdemo -Atqf /tmp/t-foto.sql"').toString().trim(); };

/*
 * DUAS FOTOS EMBUTIDAS, não arquivos em public/.
 *
 * A primeira versão escrevia dois JPEGs em public/products/ — e eles davam
 * 404: o `next start` não enxerga arquivo criado ali depois de já ter
 * subido, então o desenho morria com "não deu para carregar a foto" e o
 * teste não provava nada. Como `data:` elas sempre carregam, não dependem
 * do servidor e não sujam o repositório.
 */
const VERM = readFileSync('/tmp/claude-0/du-vermelho.txt', 'utf8').trim();
const AMAR = readFileSync('/tmp/claude-0/du-amarelo.txt', 'utf8').trim();

const alvo = sql(`select id || '|' || name from "Product"
                  where active = true and stock > 0 order by "createdAt" desc limit 1`);
if (!alvo) { console.log('FALHOU: sem peça ativa com estoque'); process.exit(1); }
const [pid, nomePeca] = alvo.split('|');
const imagensAntes = sql(`select images from "Product" where id = '${pid}'`);

const devolve = () =>
  sql(`update "Product" set images = '${imagensAntes.replace(/'/g, "''")}' where id = '${pid}'`);

sql(`update "Product" set images = '${JSON.stringify([VERM, AMAR]).replace(/'/g, "''")}' where id = '${pid}'`);

const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
try {
  const ctx = await b.newContext({ viewport: { width: 420, height: 1100 }, acceptDownloads: true });
  const pg = await ctx.newPage();
  const quebras = []; pg.on('pageerror', e => quebras.push(e.message));

  /*
   * O ESPIÃO. Guarda a URL de tudo que for pintado no canvas, antes de a
   * página carregar, para não perder nenhum desenho.
   */
  await pg.addInitScript(() => {
    const orig = CanvasRenderingContext2D.prototype.drawImage;
    window.__pintadas = [];
    CanvasRenderingContext2D.prototype.drawImage = function (img, ...resto) {
      const u = img && (img.currentSrc || img.src);
      if (u) window.__pintadas.push(u);
      return orig.call(this, img, ...resto);
    };
  });

  await pg.goto(`${B}/login`, { waitUntil: 'networkidle' });
  await pg.fill('input[type=email]', 'admin@accessfit.com.br');
  await pg.fill('input[type=password]', process.env.ADMIN_PW);
  await pg.click('button[type=submit]'); await pg.waitForTimeout(3500);

  await pg.goto(`${B}/admin/stories`, { waitUntil: 'networkidle' });
  await pg.waitForTimeout(1500);
  await pg.locator('button:has-text("Postar outra peça")').click();
  await pg.waitForTimeout(800);

  const fileira = pg.locator(`[data-escolha-da-grade="${pid}"]`);
  checa('a peça com duas fotos ganha a fileira de escolha',
        await fileira.count() === 1, nomePeca);
  const opcoes = await fileira.locator('button').count();
  checa('com uma miniatura por foto', opcoes === 2, `${opcoes}`);

  const srcInicial = await pg.getAttribute(`[data-foto-da-grade="${pid}"]`, 'src');
  checa('começa na primeira foto, como era antes',
        srcInicial === VERM, (srcInicial || '').slice(0, 42));

  // escolhe a SEGUNDA — o amarelo
  await pg.locator(`[data-foto-opcao="${pid}-1"]`).first().click();
  await pg.waitForTimeout(600);
  const srcDepois = await pg.getAttribute(`[data-foto-da-grade="${pid}"]`, 'src');
  checa('clicar na segunda troca a foto mostrada',
        srcDepois === AMAR, (srcDepois || '').slice(0, 42));

  /*
   * A ASSERÇÃO QUE VALE: o que foi PINTADO no canvas.
   */
  await pg.evaluate(() => { window.__pintadas = []; });
  await pg.locator(`[data-foto-da-grade="${pid}"]`).click();
  await pg.waitForTimeout(6000);

  const pintadas = await pg.evaluate(() => window.__pintadas || []);
  const pintouAmarelo = pintadas.some(u => u === AMAR);
  const pintouVermelho = pintadas.some(u => u === VERM);

  checa('o canvas pintou alguma coisa', pintadas.length > 0, `${pintadas.length} desenho(s)`);
  checa('a imagem gerada usa a foto ESCOLHIDA (amarelo)', pintouAmarelo,
        pintouAmarelo ? '' : 'a foto escolhida não foi pintada');
  /*
   * `pintouAmarelo &&` não é enfeite: sem ele esta asserção passa quando
   * NADA foi pintado, lendo "não pintou o vermelho" como sucesso. Foi o que
   * aconteceu na primeira rodada, com as fotos dando 404.
   */
  checa('e NÃO a primeira do catálogo (vermelho)', pintouAmarelo && !pintouVermelho,
        pintouVermelho ? 'pintou o vermelho' : (pintouAmarelo ? 'fora' : 'nada foi pintado'));

  checa('sem quebra de JavaScript', quebras.length === 0, quebras[0] || '');
} finally {
  await b.close();
  devolve();
}

checa('as fotos de teste foram devolvidas',
      sql(`select images from "Product" where id = '${pid}'`) === imagensAntes);

console.log('PASSOU:'); ok.forEach(o => console.log('  ✓', o));
if (falhou.length) { console.log('FALHOU:'); falhou.forEach(f => console.log('  ✗', f)); }
console.log(`\n${ok.length}/${ok.length + falhou.length}`);
process.exit(falhou.length ? 1 : 0);
