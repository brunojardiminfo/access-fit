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
