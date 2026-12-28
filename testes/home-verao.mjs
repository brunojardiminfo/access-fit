/**
 * A home de verão: as peças que mais saem na frente, e o SALE depois.
 *
 * O QUE ELE RECLAMOU, em duas frases: "ali ainda está Nova Coleção 2026" e
 * "as peças que estão em evidência é o SALE, tem que estar as que mais
 * saem". A segunda é a que vale dinheiro: a primeira vitrine da home era a
 * do SALE, então o que ganhava a tela era o que estava SOBRANDO. Quem chega
 * pelo Instagram vem atrás da peça que viu no story, e essa tem que ser a
 * primeira coisa.
 *
 * O QUE ESTE TESTE SEGURA:
 *   1. A seleção aparece ANTES do SALE na página. Esta é a asserção do
 *      pedido dele, e é por posição no documento, não por existir.
 *   2. O herói não diz mais 2026.
 *   3. A ordem é a da lista escolhida, não a que o banco devolver.
 *   4. Peça esgotada não entra — a home é o pior lugar para oferecer o que
 *      não dá para comprar.
 */
import { chromium } from 'playwright';
import { execSync } from 'child_process';
import { writeFileSync, chmodSync } from 'fs';
import { readFileSync } from 'fs';

/*
 * A lista vem do ARQUIVO DA LIB, lida como texto. Repetir os slugs aqui
 * faria o teste concordar consigo mesmo: trocar a seleção no código e
 * esquecer o teste passaria despercebido, que é o oposto do que ele serve.
 * Importar o .ts direto não dá — o teste roda em node puro.
 */
const fonteVerao = readFileSync('src/lib/verao.ts', 'utf8');
const SELECAO_DE_VERAO = [...fonteVerao.matchAll(/^\s{2}"([a-z0-9-]+)",$/gm)].map(m => m[1]);
const selo = (fonteVerao.match(/selo:\s*`Ver[^`]*`/) || [''])[0].replace(/.*`(.*)`.*/, '$1').replace('${ANO}', '2027');
const destaque = (fonteVerao.match(/destaque:\s*"([^"]+)"/) || [, ''])[1];
const CHAMADA = { selo, destaque };

/*
 * O mapa de vídeos, lido da mesma fonte. Se eu escrevesse os caminhos aqui
 * à mão, o teste passaria a conferir o que EU digitei em vez do que o site
 * usa — e deixaria de pegar justamente um caminho trocado na lib.
 */
const VIDEOS_DE_VERAO = Object.fromEntries(
  [...fonteVerao.matchAll(/"([a-z0-9-]+)":\s*\{\s*video:\s*"([^"]+)",\s*poster:\s*"([^"]+)"\s*\}/g)]
    .map(m => [m[1], { video: m[2], poster: m[3] }])
);

const B = process.env.BASE || 'http://localhost:3101';
const ok = [], falhou = [];
const checa = (n, c, d = '') => (c ? ok : falhou).push(n + (d ? ` (${d})` : ''));
const sql = q => { writeFileSync('/tmp/t-verao.sql', q + '\n'); chmodSync('/tmp/t-verao.sql', 0o644);
  return execSync('su postgres -c "psql -d afdemo -Atqf /tmp/t-verao.sql"').toString().trim(); };

checa('a lista de verão foi lida da lib', SELECAO_DE_VERAO.length === 5,
      `${SELECAO_DE_VERAO.length}: ${SELECAO_DE_VERAO.join(', ')}`);
if (SELECAO_DE_VERAO.length !== 5) { console.log('FALHOU: não consegui ler a seleção de src/lib/verao.ts'); process.exit(1); }

/*
 * O banco de demonstração não tem as peças da loja real, então o teste
 * empresta os slugs dela para peças daqui — e devolve tudo no fim.
 */
/*
 * O ESTOQUE ORIGINAL VAI JUNTO. A primeira versão devolvia com
 * `greatest(stock, 1)` e deixava a peça com UMA unidade — o teste das peças
 * cedidas, que precisa de três, passou a falhar com "sem peça com custo e
 * estoque". Um teste que estraga o banco para o próximo é pior do que um
 * teste a menos.
 */
const demo = sql(`select id || '|' || slug || '|' || stock from "Product"
                  where active = true and stock > 0 order by "createdAt" desc limit 5`).split('\n');
if (demo.length < 5) { console.log('FALHOU: banco de demonstração sem 5 peças'); process.exit(1); }
const original = demo.map(l => ({ id: l.split('|')[0], slug: l.split('|')[1], stock: Number(l.split('|')[2]) }));

/*
 * OS SLUGS SÃO TROCADOS PELO ADMIN, não por SQL.
 *
 * A home é cacheada, e quem a mantém em dia é o aviso que sai do cliente do
 * Prisma a cada escrita. Mexendo direto no Postgres o aviso não acontece, a
 * home serve a lista velha, e o teste acusa que a seção de verão "não
 * existe" — um defeito inteiramente meu. Já tinha acontecido no teste da
 * peça esgotada; aqui aconteceu de novo.
 */
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
let nomes = [];
try {
  const pg = await (await b.newContext({ viewport: { width: 1200, height: 1400 } })).newPage();
  const quebras = []; pg.on('pageerror', e => quebras.push(e.message));

  await pg.goto(`${B}/login`, { waitUntil: 'networkidle' });
  await pg.fill('input[type=email]', 'admin@accessfit.com.br');
  await pg.fill('input[type=password]', process.env.ADMIN_PW);
  await pg.click('button[type=submit]');
  await pg.waitForTimeout(3500);

  const salvarPeca = (id, corpo) => pg.evaluate(async ([i, c]) => {
    const r = await fetch(`/api/admin/produtos/${i}`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(c),
    });
    return r.status;
  }, [id, corpo]);

  for (let i = 0; i < 5; i++) await salvarPeca(original[i].id, { slug: SELECAO_DE_VERAO[i] });
  nomes = SELECAO_DE_VERAO.map(s => sql(`select name from "Product" where slug = '${s}'`));
  checa('os slugs de teste foram aplicados', nomes.every(n => n && n.length > 0), nomes.join(' · '));

  await pg.goto(B, { waitUntil: 'networkidle' });
  await pg.waitForTimeout(2500);
  const corpo = await pg.locator('body').innerText();

  // 2. o herói
  checa('o herói não diz mais "2026"', !/Nova Cole[çc][ãa]o 2026/i.test(corpo),
        (corpo.match(/Nova Cole[çc][ãa]o \d{4}/) || ['fora'])[0]);
  checa('o herói anuncia o verão', corpo.toUpperCase().includes(CHAMADA.selo.toUpperCase()), CHAMADA.selo);
  checa('e traz a chamada da estação', corpo.includes(CHAMADA.destaque), CHAMADA.destaque);

  // 1. A ASSERÇÃO DO PEDIDO: a seleção vem antes do SALE
  /*
   * A ORDEM É LIDA DO DOM, não procurando a palavra "SALE" no texto.
   * A primeira versão fazia indexOf("SALE") — e "SALE" aparece antes em
   * outros lugares, como o selo de desconto num cartão de peça. Resultado:
   * a asserção passava MESMO com a seção movida para baixo do SALE, que é
   * justamente o que ela existe para impedir. Só descobri rodando o
   * controle. compareDocumentPosition responde a ordem de verdade.
   */
  const pos = await pg.evaluate(() => {
    const sec = document.querySelector('[data-secao="selecao-verao"]');
    const sale = document.querySelector('[data-secao="sale"]');
    if (!sec || !sale) return { temSecao: !!sec, temSale: !!sale, antes: false };
    const rel = sec.compareDocumentPosition(sale);
    return { temSecao: true, temSale: true, antes: !!(rel & Node.DOCUMENT_POSITION_FOLLOWING) };
  });
  checa('a seção de verão existe', pos.temSecao);
  checa('a seção do SALE existe', pos.temSale);
  checa('e a seleção vem ANTES do SALE na página', pos.antes,
        pos.antes ? "" : "a seleção está depois do SALE");

  /*
   * 2. O CARROSSEL DO TOPO.
   *
   * A asserção que faltou na primeira versão. Mover a ordem das seções não
   * resolve o pedido do Bruno se o carrossel — a primeira coisa que se vê —
   * continua abrindo com uma peça de SALE. Em produção abria mesmo: Legging
   * Elite Prime, SALE -20%, antes de qualquer seção.
   */
  const noHeroi = await pg.evaluate(() => {
    const h = document.querySelector('.hero-secao');
    return h ? [...h.querySelectorAll('a[href^="/produtos/"]')].map(a => a.getAttribute('href').replace('/produtos/', '')) : null;
  });
  checa('o carrossel do topo existe', Array.isArray(noHeroi) && noHeroi.length > 0,
        noHeroi === null ? 'sem .hero-secao' : `${(noHeroi || []).length} peças`);
  checa('e só traz peças da seleção de verão',
        (noHeroi || []).length > 0 && noHeroi.every(sl => SELECAO_DE_VERAO.includes(sl)),
        (noHeroi || []).filter(sl => !SELECAO_DE_VERAO.includes(sl)).join(', ') || 'todas da seleção');

  /*
   * 2b. O VÍDEO DA VITRINE.
   *
   * O vídeo do conjunto Milano abre o carrossel. Três coisas têm que valer
   * ao mesmo tempo, e cada uma já quebrou sozinha em alguma versão:
   *  - o <video> existe e aponta para o arquivo do mapa;
   *  - ele é mudo e em linha, senão o celular recusa tocar e o cartão fica
   *    no cartaz para sempre;
   *  - existe UM só. As lâminas de trás ficam no cartaz; cinco vídeos
   *    decodificando atrás de um desfoque é bateria gasta à toa.
   */
  const v = await pg.evaluate(() => {
    const h = document.querySelector('.hero-secao');
    if (!h) return null;
    const vs = [...h.querySelectorAll('video')];
    const f = vs[0];
    return {
      quantos: vs.length,
      src: f ? (f.getAttribute('src') || '') : '',
      poster: f ? (f.getAttribute('poster') || '') : '',
      mudo: f ? f.muted : false,
      emLinha: f ? f.playsInline : false,
      emLaco: f ? f.loop : false,
      cartazes: h.querySelectorAll('img[src$=".jpg"], img[src$=".png"]').length,
    };
  });
  const esperado = VIDEOS_DE_VERAO['top-milano'];
  checa('o vídeo do Milano está no carrossel', !!v && v.quantos >= 1, v ? `${v.quantos} vídeo(s)` : 'sem .hero-secao');
  checa('apontando para o arquivo do mapa', !!v && v.src === esperado.video, v ? v.src : '');
  checa('com cartaz, para não abrir preto', !!v && v.poster === esperado.poster, v ? v.poster : '');
  checa('mudo e em linha, senão o celular não toca', !!v && v.mudo && v.emLinha,
        v ? `mudo=${v.mudo} emLinha=${v.emLinha}` : '');
  /*
   * `v.quantos >= 1` não é enfeite. A primeira versão checava só
   * `v.emLaco === false` — e sem vídeo nenhum no DOM a asserção lia
   * `false === false` e PASSAVA. O controle 1, que tira os vídeos, foi quem
   * mostrou: 19/24, e esta linha entre as que continuaram verdes.
   */
  checa('sem laço: toca uma vez e passa a vez',
        !!v && v.quantos >= 1 && v.emLaco === false, v ? `vídeos=${v.quantos} loop=${v.emLaco}` : '');
  /*
   * TOCANDO DE VERDADE, não só presente no DOM.
   *
   * Um <video> com os atributos certos ainda pode ficar parado: basta o
   * arquivo não existir, o caminho estar trocado ou o navegador recusar o
   * autoplay. O que prova que tocou é o relógio dele andar.
   */
  const rodou = await pg.evaluate(async () => {
    const v = document.querySelector('.hero-secao video');
    if (!v) return null;
    const t0 = v.currentTime;
    await new Promise(r => setTimeout(r, 1500));
    return { t0, t1: v.currentTime, parado: v.paused, dur: v.duration, larg: v.videoWidth };
  });
  /*
   * O ENQUADRAMENTO. A primeira versão usava `cover` e o cartão quase
   * quadrado cortava cabeça e pés da modelo — numa prova de roupa, o
   * caimento no corpo todo é exatamente o que a cliente quer ver. Só
   * descobri olhando a captura; nenhuma asserção pegava isso.
   */
  const corte = await pg.evaluate(() => {
    const v = document.querySelector('.hero-secao video');
    if (!v) return null;
    const r = v.getBoundingClientRect();
    if (!v.videoWidth || !r.width) return { folga: null };
    const rv = v.videoWidth / v.videoHeight;   // proporção do arquivo
    const rc = r.width / r.height;             // proporção da caixa na tela
    return {
      ajuste: getComputedStyle(v).objectFit,
      razaoVideo: +rv.toFixed(3),
      razaoCartao: +rc.toFixed(3),
      folga: +Math.abs(rv - rc).toFixed(3),
    };
  });
  /*
   * SEM BARRA E SEM CORTE: o arquivo tem a proporção do cartão.
   *
   * Duas versões erradas antes desta. `cover` num cartão quase quadrado
   * cortava cabeça e pés. `contain` mostrava o corpo inteiro mas deixava
   * barra cinza dos dois lados — o Bruno viu no celular e chamou, com
   * razão, de espaço vazio dentro do produto.
   *
   * A asserção que importa não é qual `object-fit` está escrito no CSS: é
   * se sobra faixa. Com as duas proporções iguais não sobra, qualquer que
   * seja o ajuste. Então é isso que o teste mede.
   */
  checa('a proporção do vídeo bate com a do cartão (sem barra, sem corte)',
        !!corte && corte.folga !== null && corte.folga < 0.04,
        corte && corte.folga !== null
          ? `vídeo ${corte.razaoVideo} × cartão ${corte.razaoCartao} (folga ${corte.folga})`
          : 'sem <video>');

  checa('o arquivo do vídeo carregou', !!rodou && rodou.larg > 0,
        rodou ? `${rodou.larg}px de largura` : 'sem <video>');
  checa('e está tocando (o relógio dele anda)', !!rodou && !rodou.parado && rodou.t1 > rodou.t0,
        rodou ? `${rodou.t0.toFixed(2)}s → ${rodou.t1.toFixed(2)}s` : '');

  /*
   * "SÓ A DA FRENTE TOCA" — medido saindo da lâmina do vídeo.
   *
   * A primeira versão checava `v.quantos === 1`, o que não prova nada: só
   * uma peça tem vídeo no mapa, então nunca existiriam dois elementos de
   * qualquer jeito. O controle 2, que faz TODA lâmina tocar, passou 24/24
   * em cima dessa asserção vazia.
   *
   * O teste de verdade é avançar para outra peça: o Milano sai da frente,
   * e aí o <video> tem que sumir e dar lugar ao cartaz. Se a lâmina de trás
   * continuasse tocando, o vídeo ainda estaria no DOM.
   */
  const fora = await pg.evaluate(async () => {
    const h = document.querySelector('.hero-secao');
    const bolinhas = [...h.querySelectorAll('button[aria-label^="Ver "]')];
    if (bolinhas.length < 3) return { bolinhas: bolinhas.length };
    bolinhas[2].click();
    await new Promise(r => setTimeout(r, 1200));
    return {
      bolinhas: bolinhas.length,
      videos: h.querySelectorAll('video').length,
      cartaz: h.querySelectorAll('img[src="/videos/top-milano.jpg"]').length,
    };
  });
  checa('dá para trocar de peça pelas bolinhas', fora.bolinhas >= 3, `${fora.bolinhas}`);
  checa('o Milano fora da frente para de tocar', fora.videos === 0, `${fora.videos} vídeo(s) ainda no DOM`);
  checa('e vira cartaz atrás das outras', fora.cartaz === 1, `${fora.cartaz} cartaz(es)`);

  /*
   * 2d. O IPHONE QUE RECUSA O AUTOPLAY.
   *
   * Não dá para pôr um iPhone em modo de baixo consumo aqui, mas dá para
   * reproduzir o que ele faz: `play()` rejeitando. Uma aba nova com
   * `HTMLMediaElement.prototype.play` trocado por uma promessa rejeitada
   * encena exatamente o caso da gravação do Bruno.
   *
   * O certo é a lâmina virar foto: nada de <video> parado, que é onde o iOS
   * desenha o botão de play gigante por cima da peça.
   */
  const aba = await pg.context().newPage();
  await aba.addInitScript(() => {
    HTMLMediaElement.prototype.play = function () {
      return Promise.reject(new DOMException('recusado pelo teste', 'NotAllowedError'));
    };
  });
  await aba.goto(B + '/', { waitUntil: 'networkidle' });
  await aba.waitForTimeout(2500);
  const semAutoplay = await aba.evaluate(() => {
    const h = document.querySelector('.hero-secao');
    return h ? {
      videos: h.querySelectorAll('video').length,
      cartaz: h.querySelectorAll('img[src="/videos/top-milano.jpg"]').length,
    } : null;
  });
  await aba.close();
  checa('autoplay recusado: nenhum vídeo parado na tela',
        !!semAutoplay && semAutoplay.videos === 0,
        semAutoplay ? `${semAutoplay.videos} vídeo(s)` : 'sem .hero-secao');
  checa('e a lâmina vira o cartaz, sem botão de play',
        !!semAutoplay && semAutoplay.cartaz >= 1,
        semAutoplay ? `${semAutoplay.cartaz} cartaz(es)` : '');

  // 3. a ordem
  const naSecao = await pg.evaluate(() => {
    const sec = document.querySelector('[data-secao="selecao-verao"]');
    return sec ? [...sec.querySelectorAll('a[href^="/produtos/"]')].map(a => a.getAttribute('href').replace('/produtos/', '')) : [];
  });
  checa('mostra as cinco peças escolhidas', naSecao.length === 5, `${naSecao.length}: ${naSecao.join(', ')}`);
  checa('na ordem da lista, não na do banco',
        naSecao.join(',') === SELECAO_DE_VERAO.join(','),
        `${naSecao.join(', ')}`);
  checa('com os nomes certos', nomes.every(n => corpo.includes(n.trim())), nomes.join(' · '));

  // 4. esgotada nao entra
  await salvarPeca(original[0].id, { stock: 0 });
  await pg.goto(B, { waitUntil: 'networkidle' });
  await pg.waitForTimeout(2000);
  const depois = await pg.evaluate(() => {
    const sec = document.querySelector('[data-secao="selecao-verao"]');
    return sec ? [...sec.querySelectorAll('a[href^="/produtos/"]')].map(a => a.getAttribute('href').replace('/produtos/', '')) : [];
  });
  checa('peça esgotada sai da seleção', !depois.includes(SELECAO_DE_VERAO[0]), depois.join(', '));
  checa('e as outras continuam, sem buraco', depois.length === 4, `${depois.length}`);

  checa('sem quebra de JavaScript', quebras.length === 0, quebras[0] || '');
} finally {
  original.forEach((p, i) => sql(`update "Product" set slug = '${p.slug}' where id = '${p.id}'`));
  sql(`update "Product" set stock = ${original[0].stock} where id = '${original[0].id}'`);
  await b.close();
}

checa('os slugs foram devolvidos',
      sql(`select count(*) from "Product" where slug in (${SELECAO_DE_VERAO.map(s => `'${s}'`).join(',')})`) === '0');
checa('e o estoque voltou ao que era',
      Number(sql(`select stock from "Product" where id = '${original[0].id}'`)) === original[0].stock,
      `${sql(`select stock from "Product" where id = '${original[0].id}'`)} (era ${original[0].stock})`);

console.log('PASSOU:'); ok.forEach(o => console.log('  ✓', o));
if (falhou.length) { console.log('FALHOU:'); falhou.forEach(f => console.log('  ✗', f)); }
console.log(`\n${ok.length}/${ok.length + falhou.length}`);
process.exit(falhou.length ? 1 : 0);
