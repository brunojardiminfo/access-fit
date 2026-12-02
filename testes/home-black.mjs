/**
 * A vitrine de campanha na home, com o preço já abaixado.
 *
 * ESTE TESTE DEIXOU DE SER SOBRE NOVEMBRO. Ele exigia a palavra "BLACK
 * NOVEMBER" na home e passou a reprovar todo dia a partir de 1º de dezembro —
 * um teste que falha pela passagem do tempo some do radar em uma semana,
 * porque todo mundo aprende a ignorar o vermelho dele.
 *
 * Agora ele testa a REGRA, que não vence: dentro da janela da campanha a
 * seção veste a campanha; fora dela, a campanha vencida NÃO pode ter ficado no
 * ar. As duas coisas importam, e a segunda é a que ninguém se lembra de olhar.
 *
 * Dois riscos:
 *  1. a cliente ver o preço de tabela no cartão e desistir antes de clicar —
 *     o desconto tem que estar no cartão, não só na página da peça;
 *  2. a seção virar uma segunda lista igual à do SALE, empilhada, porque as
 *     peças são as mesmas. Por isso é a MESMA seção vestida de outro jeito.
 */
import { chromium } from 'playwright';
const B = process.env.BASE || 'http://localhost:3101';
const ok = [], falhou = [];
const checa = (n, c, d='') => (c ? ok : falhou).push(n + (d ? ` (${d})` : ''));

const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });

for (const [nome, vp] of [['desktop', { width: 1366, height: 1000 }], ['celular', { width: 390, height: 844 }]]) {
  const pg = await (await b.newContext({ viewport: vp, deviceScaleFactor: 2 })).newPage();
  const quebras = []; pg.on('pageerror', e => quebras.push(e.message));
  await pg.goto(`${B}/`, { waitUntil: 'networkidle' });
  await pg.waitForTimeout(1500);

  const corpo = await pg.evaluate(() => document.body.innerText);

  // a janela da Black, lida do mesmo lugar que o site lê
  const { blackNovemberAtiva } = await import('../src/lib/blackNovember.ts').catch(() => ({}));
  const naBlack = typeof blackNovemberAtiva === 'function'
    ? blackNovemberAtiva()
    : (() => { const m = new Date(); return m.getMonth() === 10 && m.getDate() >= 20; })();

  if (naBlack) {
    checa(`${nome}: a seção se chama Black November`, corpo.includes('BLACK NOVEMBER'));
  } else {
    // promoção vencida esquecida no ar anuncia uma data que já passou
    checa(`${nome}: a Black vencida não ficou no ar`, !corpo.includes('BLACK NOVEMBER'));
  }
  checa(`${nome}: o SALE não aparece duas vezes`, (corpo.match(/🔥 SALE/g) || []).length <= 1);

  // cada cartão da seção mostra o preço COM desconto e o de tabela riscado
  const cartoes = await pg.evaluate(() => {
    // a seção da vitrine, com o nome que ela tiver hoje
    const sec = [...document.querySelectorAll('section')]
      .find(s => /BLACK NOVEMBER|Para presentear|🔥 SALE/.test(s.innerText || ''));
    if (!sec) return null;
    return [...sec.querySelectorAll('a[href^="/produtos/"]')].map(a => {
      const txts = [...a.querySelectorAll('*')].filter(e => e.children.length === 0 && /R\$/.test(e.textContent || ''));
      return {
        nome: a.innerText.trim().split('\n')[0],
        precos: txts.map(e => e.textContent.trim()),
        riscados: txts.filter(e => getComputedStyle(e).textDecorationLine.includes('line-through')).length,
      };
    });
  });
  /*
    Sem peça em promoção no banco não há o que conferir — e isso não é falha
    do site, é falta de dado. Mas também não pode virar um passe livre: o
    teste DIZ que pulou, em vez de aprovar em silêncio uma seção que ele não
    chegou a olhar.
  */
  const temPecas = cartoes && cartoes.length > 0;
  if (!temPecas) {
    ok.push(`${nome}: PULADO — nenhuma peça em promoção neste banco, nada a conferir`);
  } else {
    checa(`${nome}: a seção tem peças`, true, `${cartoes.length}`);
  }

  const semRiscado = temPecas ? cartoes.filter(c => c.riscados === 0) : [];
  checa(`${nome}: toda peça mostra o preço antigo riscado`, semRiscado.length === 0,
        semRiscado.map(c => c.nome).join(', '));

  // o preço cobrado tem que ser MENOR que o de tabela — não só "tem dois preços"
  const virou = (s) => Number(s.replace(/[^\d,]/g, '').replace(',', '.'));
  const invertidos = (cartoes || []).filter(c => {
    const vs = c.precos.map(virou).filter(n => n > 0);
    return vs.length >= 2 && Math.min(...vs) === vs[0] ? false : vs.length >= 2 && vs[0] >= Math.max(...vs);
  });
  checa(`${nome}: o preço em destaque é o menor`, invertidos.length === 0,
        invertidos.map(c => `${c.nome}: ${c.precos.join(' / ')}`).join(' | '));

  const estoura = await pg.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  checa(`${nome}: sem rolagem lateral`, !estoura);
  checa(`${nome}: sem quebra de JavaScript`, quebras.length === 0, quebras[0] || '');

  await pg.screenshot({ path: `/tmp/claude-0/home-black-${nome}.png`, fullPage: false });
}

console.log('PASSOU:'); ok.forEach(o => console.log('  ✓', o));
if (falhou.length) { console.log('FALHOU:'); falhou.forEach(f => console.log('  ✗', f)); }
console.log(`\n${ok.length}/${ok.length + falhou.length}`);
await b.close(); process.exit(falhou.length ? 1 : 0);
