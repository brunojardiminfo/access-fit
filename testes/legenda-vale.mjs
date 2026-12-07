/**
 * A legenda do post do vale-presente.
 *
 * O QUE ERRARIA EM SILÊNCIO: a contagem de dias. Ela é a única parte da
 * legenda que pode estar FACTUALMENTE errada — o resto é texto fixo. Uma
 * legenda dizendo "faltam 19 dias" publicada no dia 24 não parece um bug,
 * parece uma loja desatenta, e ninguém revisa legenda antes de colar.
 *
 * Sem navegador: é texto puro, e aqui a data é um argumento.
 */
import { register } from 'node:module';
register('./_alias.mjs', import.meta.url);
const { legendaDoVale } = await import('../src/lib/legendaVale.ts');
const { SLOGAN_DO_VALE, sloganEmFrase } = await import('../src/lib/valePresente.ts');
const { readdirSync, readFileSync, statSync } = await import('node:fs');
const { join, dirname } = await import('node:path');
const { fileURLToPath } = await import('node:url');

const ok = [], falhou = [];
const checa = (n, c, d = '') => (c ? ok : falhou).push(n + (d ? ` (${d})` : ''));

const em = (iso) => legendaDoVale(new Date(iso));

// ── a contagem bate com o dia ──
const casos = [
  ['2026-12-07T09:00:00-03:00', 19],
  ['2026-12-18T09:00:00-03:00', 8],
  ['2026-12-20T09:00:00-03:00', 6],
  ['2026-12-24T09:00:00-03:00', 2],
];
for (const [iso, dias] of casos) {
  const t = em(iso);
  checa(`${iso.slice(0, 10)}: diz "faltam ${dias} dias"`,
        t.includes(`Faltam ${dias} dias`), t.match(/Faltam \d+ dias/)?.[0] || 'não diz');
}

// no dia 25 não se diz "faltam": já é
const vespera = em('2026-12-25T09:00:00-03:00');
checa('no dia 25 não diz "faltam"', !/Faltam/.test(vespera));
checa('no dia 25 diz que é hoje', /é hoje/i.test(vespera), vespera.split('\n').find(l => /hoje/i.test(l)) || '');

/*
 * NA RETA FINAL A LEGENDA MUDA DE ARGUMENTO. Até uma semana antes, prazo é
 * informação. A sete dias ou menos, prazo vira objeção — "não vai chegar a
 * tempo" — e aí a legenda precisa responder isso, não só contar.
 */
checa('a 8 dias ainda é só contagem', !/última hora/.test(em('2026-12-18T09:00:00-03:00')));
checa('a 6 dias responde o "não chega a tempo"',
      /última hora/.test(em('2026-12-20T09:00:00-03:00')));

// ── fora do Natal a legenda não fala de Natal ──
const fora = em('2027-02-10T09:00:00-03:00');
checa('fora de dezembro não conta dias', !/Faltam/.test(fora));
checa('fora de dezembro não fala de Natal no texto',
      !/pro Natal/.test(fora));

// ── o que toda legenda tem que ter ──
for (const [rotulo, iso] of [['dezembro', '2026-12-07T09:00:00-03:00'], ['fevereiro', '2027-02-10T09:00:00-03:00']]) {
  const t = em(iso);
  checa(`${rotulo}: traz o endereço do site`, t.includes('accessfit.com.br/vale-presente'));
  checa(`${rotulo}: manda chamar no direct`, /direct/i.test(t));
  checa(`${rotulo}: explica como funciona`, /Como funciona/.test(t));
  checa(`${rotulo}: tem hashtags`, (t.match(/#\w+/g) || []).length >= 5,
        `${(t.match(/#\w+/g) || []).length} hashtags`);
  // legenda do Instagram corta em 2200 caracteres
  checa(`${rotulo}: cabe no limite do Instagram`, t.length <= 2200, `${t.length} caracteres`);
}

// ── o slogan mora num lugar só ──
/*
 * O DEFEITO QUE ISTO IMPEDE JÁ ACONTECEU. O primeiro slogan estava digitado
 * à mão em seis arquivos. Quando ele pediu para trocar, bastava um esquecido
 * para a campanha dizer duas coisas diferentes ao mesmo tempo — e ninguém
 * percebe isso olhando uma tela de cada vez.
 *
 * Então: o texto do slogan não pode aparecer literal em lugar nenhum do
 * código além do arquivo que o define.
 */
checa('a legenda usa o slogan', legendaDoVale(new Date('2026-12-07T09:00:00-03:00')).includes(SLOGAN_DO_VALE));
checa('sloganEmFrase começa com maiúscula',
      sloganEmFrase() === SLOGAN_DO_VALE[0].toUpperCase() + SLOGAN_DO_VALE.slice(1), sloganEmFrase());

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..', 'src');
const DONO = 'valePresente.ts';
const varrer = (dir) => readdirSync(dir).flatMap(n => {
  const cheio = join(dir, n);
  return statSync(cheio).isDirectory() ? varrer(cheio)
       : /\.tsx?$/.test(n) ? [cheio] : [];
});
const digitaram = varrer(RAIZ).filter(f =>
  !f.endsWith(DONO) && readFileSync(f, 'utf8').includes(SLOGAN_DO_VALE));
checa('ninguém digitou o slogan à mão fora do arquivo que o define',
      digitaram.length === 0,
      digitaram.map(f => f.replace(RAIZ, 'src')).join(', ') || 'nenhum');

console.log('PASSOU:'); ok.forEach(o => console.log('  ✓', o));
if (falhou.length) { console.log('FALHOU:'); falhou.forEach(f => console.log('  ✗', f)); }
console.log(`\n${ok.length}/${ok.length + falhou.length}`);
process.exit(falhou.length ? 1 : 0);
