/**
 * O story do marco diz um número verdadeiro.
 *
 * É um card que vai para o Instagram com um número em letras gigantes. Esse
 * número não pode ser digitado em lugar nenhum: errar para cima deixa a loja
 * falsa na frente das clientes, errar para baixo joga fora um resultado que
 * custou um ano. Então ele é contado no banco, toda vez que a tela abre.
 *
 * O QUE ESTE TESTE SEGURA, em ordem de estrago:
 *
 *   1. O número da tela bate com a contagem real dos pedidos.
 *   2. Pedido CANCELADO não entra. Cancelado não é venda, e contar seria
 *      inflar o número justamente com o que deu errado.
 *   3. O ano é o de Brasília, não o de Greenwich. Três horas de diferença
 *      jogam os pedidos das últimas noites de dezembro para o ano errado.
 *   4. O card desenha de verdade, sem erro de JavaScript.
 */
import { chromium } from 'playwright';
import { execSync } from 'child_process';
import { writeFileSync, chmodSync } from 'fs';

const B = process.env.BASE || 'http://localhost:3101';
const ok = [], falhou = [];
const checa = (n, c, d = '') => (c ? ok : falhou).push(n + (d ? ` (${d})` : ''));
const sql = q => { writeFileSync('/tmp/t-marco.sql', q + '\n'); chmodSync('/tmp/t-marco.sql', 0o644);
  return execSync('su postgres -c "psql -d afdemo -Atqf /tmp/t-marco.sql"').toString().trim(); };

const MARCA = 'marco-teste-';
const limpa = () => sql(`delete from "Order" where id like '${MARCA}%'`);
limpa();

const ANO = new Date(Date.now() - 3 * 3600000).getUTCFullYear();
const usuario = sql('select id from "User" limit 1');
if (!usuario) { console.log('FALHOU: sem usuário no banco de demonstração'); process.exit(1); }

const jaExistiam = Number(sql(`select count(*) from "Order"
  where status <> 'cancelled' and "createdAt" >= timestamp '${ANO}-01-01 03:00:00'`));

// 12 válidos + 5 cancelados: se o cancelado entrar, a conta dá 17 e o teste vê
/*
 * O RÓTULO ENTRA NO ID. Sem ele os três lotes colidiam na chave primária: o
 * pedido do ano passado nascia com o mesmo id do primeiro 'delivered', o
 * insert falhava, e a asserção sobre o ano passado ficava passando sem
 * nenhuma linha para testar — um teste verde sobre coisa nenhuma.
 */
const cria = (rotulo, quantos, status, quando) => sql(`
  insert into "Order" (id, "userId", status, total, subtotal, "createdAt", "updatedAt")
  select '${MARCA}${rotulo}-' || g, '${usuario}', '${status}', 100, 100,
         timestamp '${quando}', now()
  from generate_series(1, ${quantos}) g`);
cria('deste-ano', 12, 'delivered', `${ANO}-06-15 12:00:00`);
cria('cancelados', 5, 'cancelled', `${ANO}-06-15 12:00:00`);
// 31/12 às 22h de Brasília = 1º/01 às 01h em UTC: é do ano que termina
cria('ano-passado', 1, 'delivered', `${ANO - 1}-12-31 22:00:00`);

// se algum insert falhou, o resto do teste não vale nada
const semeados = Number(sql(`select count(*) from "Order" where id like '${MARCA}%'`));
if (semeados !== 18) {
  console.log(`FALHOU: esperava semear 18 pedidos de teste, semeou ${semeados}`);
  limpa(); process.exit(1);
}

const esperado = jaExistiam + 12;

const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
try {
  const pg = await (await b.newContext({ acceptDownloads: true })).newPage();
  const quebras = []; pg.on('pageerror', e => quebras.push(e.message));

  await pg.goto(`${B}/login`, { waitUntil: 'networkidle' });
  await pg.fill('input[type=email]', 'admin@accessfit.com.br');
  await pg.fill('input[type=password]', process.env.ADMIN_PW);
  await pg.click('button[type=submit]');
  await pg.waitForTimeout(3500);

  await pg.goto(`${B}/admin/stories`, { waitUntil: 'networkidle' });
  await pg.waitForTimeout(2000);

  checa('o bloco do marco aparece', await pg.locator('[data-bloco="marco"]').count() === 1);

  const naTela = Number(await pg.locator('[data-valor="marco"]').innerText().catch(() => 'x'));
  checa('o número da tela é o do banco', naTela === esperado, `tela ${naTela} · banco ${esperado}`);
  checa('pedido cancelado não entra na conta', naTela !== esperado + 5, `${naTela}`);
  checa('pedido do ano passado não entra', naTela !== esperado + 1, `${naTela}`);

  const baixou = pg.waitForEvent('download', { timeout: 30000 }).catch(() => null);
  await pg.locator('[data-acao="gerar-marco"]').click();
  const arquivo = await baixou;
  checa('o card é gerado', !!arquivo, arquivo ? await arquivo.suggestedFilename() : 'nenhum download');
  checa('e o nome do arquivo leva o número', !!arquivo && (await arquivo.suggestedFilename()).includes(String(esperado)),
        arquivo ? await arquivo.suggestedFilename() : '');

  checa('a legenda pode ser copiada', await pg.locator('[data-acao="copiar-legenda-marco"]').count() === 1);
  checa('sem quebra de JavaScript', quebras.length === 0, quebras[0] || '');
} finally {
  limpa();
  await b.close();
}

checa('os pedidos de teste foram apagados',
      Number(sql(`select count(*) from "Order" where id like '${MARCA}%'`)) === 0);

console.log('PASSOU:'); ok.forEach(o => console.log('  ✓', o));
if (falhou.length) { console.log('FALHOU:'); falhou.forEach(f => console.log('  ✗', f)); }
console.log(`\n${ok.length}/${ok.length + falhou.length}`);
process.exit(falhou.length ? 1 : 0);
