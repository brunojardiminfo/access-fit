/**
 * Cor sem peça não aparece para a cliente. Em lugar nenhum.
 *
 * O PEDIDO FOI LITERAL: "quando não tem no estoque aquela cor tem que sair
 * dali do catálogo". Não é mostrar apagada, não é riscar, não é desabilitar —
 * é sumir. Uma cor apagada ainda é lida: a cliente entende que a peça vem
 * naquele tom e só descobre que não vem depois de escolher.
 *
 * SÃO TRÊS LUGARES, e o teste olha os três porque já estiveram em desacordo:
 *   1. a lista "N cores: ..." no cartão da vitrine;
 *   2. as bolinhas sobre a foto do cartão;
 *   3. as pílulas de cor na página da peça.
 *
 * O ESTOQUE É MEXIDO PELO ADMIN, nunca por SQL. A vitrine é cacheada e quem a
 * mantém em dia é o aviso que sai do cliente do Prisma a cada escrita; um
 * UPDATE direto no Postgres não dispara esse aviso e o teste acusaria um
 * defeito que não existe.
 */
import { chromium } from 'playwright';
import { execSync } from 'child_process';
import { writeFileSync, chmodSync } from 'fs';

const B = process.env.BASE || 'http://localhost:3101';
const ok = [], falhou = [];
const checa = (n, c, d = '') => (c ? ok : falhou).push(n + (d ? ` (${d})` : ''));
const sql = q => { writeFileSync('/tmp/t-cor.sql', q + '\n'); chmodSync('/tmp/t-cor.sql', 0o644);
  return execSync('su postgres -c "psql -d afdemo -Atqf /tmp/t-cor.sql"').toString().trim(); };

const TEM = 'Preto', NAO_TEM = 'Rosa Teste';

const alvo = sql(`select id || '|' || slug || '|' || name
                  from "Product" where active = true and stock > 0
                  order by "createdAt" desc limit 1`);
if (!alvo) { console.log('FALHOU: sem peça ativa com estoque'); process.exit(1); }
const [id, slug, nome] = alvo.split('|');
const antes = JSON.parse(sql(`select json_build_object(
  'colors', colors, 'sizeStock', "sizeStock", 'stock', stock, 'sizes', sizes)
  from "Product" where id = '${id}'`));

const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
const salvar = async (pg, corpo) => pg.evaluate(async ([pid, c]) => {
  const r = await fetch(`/api/admin/produtos/${pid}`, {
    method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(c),
  });
  return r.status;
}, [id, corpo]);

try {
  const pg = await (await b.newContext({ viewport: { width: 1280, height: 1800 } })).newPage();
  await pg.goto(`${B}/login`, { waitUntil: 'networkidle' });
  await pg.fill('input[type=email]', 'admin@accessfit.com.br');
  await pg.fill('input[type=password]', process.env.ADMIN_PW);
  await pg.click('button[type=submit]');
  await pg.waitForTimeout(3500);

  // Preto tem 3 peças no P; a Rosa Teste está cadastrada e zerada.
  const st = await salvar(pg, {
    colors: JSON.stringify([TEM, NAO_TEM]),
    sizes: JSON.stringify(['P']),
    sizeStock: JSON.stringify({ [`${TEM}|P`]: 3, [`${NAO_TEM}|P`]: 0 }),
    stock: 3,
  });
  checa('o admin aceitou o estoque por cor', st === 200, `HTTP ${st}`);

  // ── 1 e 2: o cartão na vitrine ──
  await pg.goto(`${B}/produtos`, { waitUntil: 'networkidle' });
  await pg.waitForTimeout(1200);
  const cartao = await pg.evaluate((s) => {
    const a = [...document.querySelectorAll(`a[href="/produtos/${s}"]`)][0];
    if (!a) return null;
    return { texto: a.innerText, bolinhas: a.querySelectorAll('span[aria-label]').length,
             rotulos: [...a.querySelectorAll('span[aria-label]')].map(x => x.getAttribute('aria-label')) };
  }, slug);
  checa('o cartão da peça está na vitrine', !!cartao, slug);
  if (cartao) {
    checa('a cor com peça aparece na lista do cartão', cartao.texto.includes(TEM), cartao.texto.replace(/\n/g, ' · ').slice(0, 90));
    checa('a cor esgotada NÃO aparece na lista do cartão', !cartao.texto.includes(NAO_TEM),
          cartao.texto.replace(/\n/g, ' · ').slice(0, 90));
    checa('e não tem bolinha para a cor esgotada', !cartao.rotulos.includes(NAO_TEM), cartao.rotulos.join(', '));
  }

  // ── 3: a página da peça ──
  await pg.goto(`${B}/produtos/${slug}`, { waitUntil: 'networkidle' });
  await pg.waitForTimeout(1200);
  const pecas = await pg.evaluate(() => {
    const pills = [...document.querySelectorAll('button')].filter(x => x.querySelector('span[aria-hidden]'));
    return pills.map(p => ({ nome: p.innerText.trim(), op: getComputedStyle(p).opacity,
                             risco: getComputedStyle(p).textDecorationLine, off: p.disabled }));
  });
  checa('a cor com peça é oferecida na página', pecas.some(p => p.nome === TEM), pecas.map(p => p.nome).join(', '));
  checa('a cor esgotada NÃO é oferecida na página', !pecas.some(p => p.nome === NAO_TEM),
        pecas.map(p => p.nome).join(', ') || 'nenhuma');
  /*
   * Esta é a assertiva que pega o jeito antigo: ele NÃO removia a cor, só
   * deixava ela com 45% de opacidade e um risco por cima. Se alguém voltar
   * a "mostrar esgotada de leve", cai aqui.
   */
  checa('nenhuma cor aparece apagada ou riscada',
        pecas.every(p => parseFloat(p.op) > 0.99 && p.risco === 'none' && !p.off),
        pecas.map(p => `${p.nome}@${p.op}${p.off ? ' off' : ''}`).join(' · ') || 'nenhuma');
  /*
   * Contando as pílulas, não procurando um texto. A primeira versão desta
   * assertiva procurava "Cores disponíveis (2)" na página — e passou no
   * próprio controle, porque com cor escolhível o rótulo é "Cor: escolha" e
   * aquele texto nunca aparece de qualquer jeito.
   */
  checa('só uma pílula de cor é desenhada', pecas.length === 1, `${pecas.length} pílulas`);
} finally {
  // devolve a peça exatamente como estava
  const pg2 = await (await b.newContext()).newPage();
  await pg2.goto(`${B}/login`, { waitUntil: 'networkidle' });
  await pg2.fill('input[type=email]', 'admin@accessfit.com.br');
  await pg2.fill('input[type=password]', process.env.ADMIN_PW);
  await pg2.click('button[type=submit]');
  await pg2.waitForTimeout(3000);
  await salvar(pg2, antes);
  await b.close();
}

const depois = JSON.parse(sql(`select json_build_object(
  'colors', colors, 'sizeStock', "sizeStock", 'stock', stock, 'sizes', sizes)
  from "Product" where id = '${id}'`));
checa('a peça foi devolvida como estava',
      JSON.stringify(depois) === JSON.stringify(antes),
      `${JSON.stringify(depois).slice(0, 80)}`);

console.log('PASSOU:'); ok.forEach(o => console.log('  ✓', o));
if (falhou.length) { console.log('FALHOU:'); falhou.forEach(f => console.log('  ✗', f)); }
console.log(`\n${ok.length}/${ok.length + falhou.length}`);
process.exit(falhou.length ? 1 : 0);
