/**
 * A peça esgotada sai sozinha da vitrine — e a página dela continua de pé.
 *
 * SÃO DUAS COISAS OPOSTAS E AS DUAS PRECISAM SER VERDADE.
 *
 * Sair das listagens: ninguém quer clicar numa peça da home e descobrir no
 * carrinho que não tem. Isso depende de `stock > 0` estar em TODA consulta
 * pública — home, /produtos, coleções, navegação, recomendações, look. Basta
 * uma escapar para a peça esgotada voltar a aparecer num canto.
 *
 * Mas a PÁGINA da peça tem que continuar abrindo, marcada como esgotada,
 * com o "me avise quando voltar". É por ali que a venda é recuperada e que
 * se descobre o que vale repor. Esconder a página junto mataria a lista de
 * espera e transformaria todo link antigo, todo favorito e todo story
 * publicado em erro 404.
 *
 * O teste zera o estoque de uma peça de verdade, olha a loja, e devolve o
 * estoque no fim — inclusive se falhar no meio.
 *
 * O ESTOQUE É MUDADO PELA TELA DO ADMIN, não com um UPDATE no banco. A
 * vitrine é cacheada, e quem a mantém em dia é o aviso que sai do cliente do
 * Prisma a cada escrita. Mexendo direto no Postgres, o aviso não acontece, a
 * vitrine continua servindo a lista velha e o teste acusa um defeito que não
 * existe — foi exatamente o que aconteceu na primeira versão disto.
 */
import { chromium } from 'playwright';
import { execSync } from 'child_process';
import { writeFileSync as escreve, chmodSync } from 'fs';

const B = process.env.BASE || 'http://localhost:3101';
const ok = [], falhou = [];
const checa = (n, c, d = '') => (c ? ok : falhou).push(n + (d ? ` (${d})` : ''));
const sql = q => { escreve('/tmp/t-esgot.sql', q + '\n'); chmodSync('/tmp/t-esgot.sql', 0o644);
  return execSync('su postgres -c "psql -d afdemo -Atqf /tmp/t-esgot.sql"').toString().trim(); };

// uma peça ativa, com estoque, que apareça mesmo na vitrine
const alvo = sql(`select id || '|' || slug || '|' || name || '|' || stock
                  from "Product" where active = true and stock > 0
                  order by "createdAt" desc limit 1`);
if (!alvo) { console.log('FALHOU: sem peça ativa com estoque no banco de demonstração'); process.exit(1); }
const [id, slug, nome, estoqueOriginal] = alvo.split('|');

const devolveEstoque = () => sql(`update "Product" set stock = ${Number(estoqueOriginal)} where id = '${id}'`);

const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
try {
  const pg = await (await b.newContext({ viewport: { width: 1280, height: 1000 } })).newPage();

  // logado como admin, para poder mexer no estoque pelo caminho real
  await pg.goto(`${B}/login`, { waitUntil: 'networkidle' });
  await pg.fill('input[type=email]', 'admin@accessfit.com.br');
  await pg.fill('input[type=password]', process.env.ADMIN_PW);
  await pg.click('button[type=submit]');
  await pg.waitForTimeout(3000);

  const mudaEstoque = async (quanto) => pg.evaluate(async ([pid, n]) => {
    const r = await fetch(`/api/admin/produtos/${pid}`, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ stock: n }),
    });
    return r.status;
  }, [id, quanto]);

  // ── com estoque, ela aparece ──
  await pg.goto(`${B}/produtos`, { waitUntil: 'networkidle' });
  await pg.waitForTimeout(800);
  const comEstoque = (await pg.locator('body').innerText()).toLowerCase().includes(nome.trim().toLowerCase());
  checa('com estoque, a peça aparece na vitrine', comEstoque, nome);

  // ── zera o estoque, pela tela do admin ──
  checa('o admin consegue zerar o estoque', (await mudaEstoque(0)) === 200);

  const some = async (caminho, rotulo) => {
    await pg.goto(`${B}${caminho}`, { waitUntil: 'networkidle' });
    await pg.waitForTimeout(900);
    const texto = (await pg.locator('body').innerText()).toLowerCase();
    checa(`esgotada some de ${rotulo}`, !texto.includes(nome.trim().toLowerCase()), caminho);
  };
  await some('/produtos', 'a listagem');
  await some('/', 'a home');

  // ── mas a página dela continua de pé ──
  const r = await pg.goto(`${B}/produtos/${slug}`, { waitUntil: 'networkidle' });
  await pg.waitForTimeout(900);
  checa('a página da peça esgotada continua abrindo', r && r.status() === 200, `HTTP ${r && r.status()}`);
  const daPeca = await pg.locator('body').innerText();
  checa('e diz que está esgotada', /esgotad|sem estoque|indisponív/i.test(daPeca),
        daPeca.slice(0, 80).replace(/\n/g, ' '));
  checa('e oferece avisar quando voltar', /me avise|avise.me|avisar/i.test(daPeca));

  // ── repondo, ela volta sozinha ──
  await mudaEstoque(Number(estoqueOriginal));
  await pg.goto(`${B}/produtos`, { waitUntil: 'networkidle' });
  await pg.waitForTimeout(900);
  checa('repondo o estoque, volta sozinha para a vitrine',
        (await pg.locator('body').innerText()).toLowerCase().includes(nome.trim().toLowerCase()));
} finally {
  devolveEstoque();   // nunca deixar a loja de demonstração com a peça zerada
  await b.close();
}

const voltou = sql(`select stock from "Product" where id = '${id}'`);
checa('o estoque foi devolvido no fim do teste', voltou === String(estoqueOriginal),
      `${voltou} (era ${estoqueOriginal})`);

console.log('PASSOU:'); ok.forEach(o => console.log('  ✓', o));
if (falhou.length) { console.log('FALHOU:'); falhou.forEach(f => console.log('  ✗', f)); }
console.log(`\n${ok.length}/${ok.length + falhou.length}`);
process.exit(falhou.length ? 1 : 0);
