/**
 * O vale-presente, do pedido na loja ao voucher no WhatsApp.
 *
 * O que erraria em silêncio, e cada um custa dinheiro de verdade:
 *  1. a rota pública emitir sozinha — voucher válido sem ninguém ter pago;
 *  2. o voucher abrir enquanto o Pix não foi conferido, pelo mesmo motivo;
 *  3. o código voltar para a loja no momento do pedido, que é o mesmo bug
 *     vestido de outra roupa;
 *  4. aplicar o vale duas vezes, creditando o dobro;
 *  5. o crédito cair na conta de quem COMPROU em vez da de quem ganhou.
 */
import { chromium } from 'playwright';
import { execSync } from 'child_process';
import { writeFileSync, chmodSync } from 'fs';

const B = process.env.BASE || 'http://localhost:3101';
const ok = [], falhou = [];
const checa = (n, c, d = '') => (c ? ok : falhou).push(n + (d ? ` (${d})` : ''));
/**
 * Consulta no banco de teste — e ela QUEBRA quando o SQL falha.
 *
 * Sem ON_ERROR_STOP o psql sai com código 0 mesmo depois de um erro: um
 * INSERT quebrado devolvia string vazia, o teste seguia com um id inexistente
 * e o que falhava era a asserção três linhas adiante, apontando para o lugar
 * errado. Erro de fixture tem que parecer erro de fixture.
 */
const sql = q => {
  writeFileSync('/tmp/teste-vale.sql', q + '\n');
  chmodSync('/tmp/teste-vale.sql', 0o644);
  // -q cala as etiquetas de comando ("INSERT 0 1"), que vinham grudadas no
  // valor devolvido e transformavam um id em id + lixo
  return execSync('su postgres -c "psql -q -v ON_ERROR_STOP=1 -d afdemo -Atf /tmp/teste-vale.sql"',
    { stdio: ['ignore', 'pipe', 'pipe'] }).toString().trim();
};

const marca = Date.now();
const EMAIL = `presenteador.${marca}@vale.local`;

const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
const ctx = await b.newContext({ viewport: { width: 430, height: 1000 } });
const pg = await ctx.newPage();
const quebras = []; pg.on('pageerror', e => quebras.push(e.message));

// ── 1. a loja: cadastro + valor, sem login ──────────────────────────────
await pg.goto(`${B}/vale-presente`, { waitUntil: 'networkidle' });
await pg.waitForTimeout(900);
const tela = await pg.evaluate(() => document.body.innerText);
checa('a página do vale abre sem login', /Vale-presente/i.test(tela));
checa('e explica por que vale a pena', /errar o tamanho/i.test(tela));

const pedido = await pg.request.post(`${B}/api/vale-presente`, {
  data: {
    nome: `Presenteador Teste ${marca}`, email: EMAIL,
    telefone: "51999887766", nascimento: "1990-05-14",
    valor: 200, paraQuem: "Marina", mensagem: "Feliz Natal!",
  },
  headers: { 'Content-Type': 'application/json' },
});
checa('a loja registra o pedido', pedido.ok(), `HTTP ${pedido.status()}`);
const resp = await pedido.json();

/*
 * O código NÃO pode voltar aqui: quem pede ainda não pagou. Devolver seria
 * entregar o voucher antes do Pix — e o voucher é dinheiro.
 */
checa('o código não volta para quem ainda não pagou',
      !JSON.stringify(resp).match(/AF[A-Z2-9]{8}/), JSON.stringify(resp).slice(0, 80));

const vale = sql(`select codigo || '|' || status || '|' || valor from "ValePresente"
  where "compradorId" = (select id from "User" where email='${EMAIL}')`);
const [codigo, status, valor] = vale.split('|');
checa('nasce pendente, nunca emitido', status === 'pendente', status);
checa('com o valor pedido', Number(valor) === 200, valor);

// o cadastro é o subproduto que importa
const cliente = sql(`select name || '|' || coalesce(phone,'-') || '|' || coalesce("birthDate"::date::text,'-')
  from "User" where email='${EMAIL}'`);
checa('e cadastra a cliente com aniversário e telefone',
      cliente.includes('51999887766') && cliente.includes('1990-05-14'), cliente);

/*
 * A CHAVE PIX NA TELA É A CERTA.
 * Eu já troquei o Pix pelo WhatsApp da loja uma vez. Chave errada não dá erro
 * em lugar nenhum: o dinheiro cai na conta de outra pessoa e quem descobre é
 * a cliente, depois de pagar. Por isso é asserção, não revisão de código.
 */
await pg.goto(`${B}/vale-presente`, { waitUntil: 'networkidle' });
await pg.waitForTimeout(600);
await pg.fill('input[autocomplete=name]', `Conferindo Pix ${marca}`);
await pg.fill('input[type=email]', `pix.${marca}@vale.local`);
await pg.fill('input[type=tel]', '51999887766');
await pg.fill('input[type=date]', '1990-05-14');
await pg.click('button:has-text("Continuar")');
await pg.waitForTimeout(400);
await pg.click('button:has-text("R$ 100")');
await pg.click('button:has-text("Ir para o pagamento")');
await pg.waitForTimeout(1500);
/*
 * Olha SÓ a caixa do pagamento, não a página inteira: o rodapé da loja e o
 * botão flutuante mostram o WhatsApp de atendimento, e é certo que mostrem.
 * A pergunta é qual número está escrito como CHAVE.
 */
const caixaPix = await pg.evaluate(() => {
  const titulo = [...document.querySelectorAll('*')]
    .filter(e => e.children.length === 0 && /Chave Pix/i.test(e.textContent || ''))[0];
  return titulo?.parentElement?.innerText || '';
});
checa('a tela mostra a chave Pix do Bruno', /99722-8290/.test(caixaPix),
      caixaPix.replace(/\n/g, ' ').slice(0, 70) || 'não achei a caixa da chave');
checa('e não o WhatsApp da loja no lugar dela', !/98659-6705/.test(caixaPix));
/*
 * O titular tem de ser o nome da CONTA. O app do banco mostra o titular real
 * antes de confirmar: se a página disser "Access Fit" e o banco disser outro
 * nome, a cliente conclui que errou a chave — ou que é golpe — e não paga.
 */
checa('o titular é o nome que o banco vai mostrar', /Bruno Jardim Paulino/.test(caixaPix),
      caixaPix.match(/Titular:[^\n]*/)?.[0] || 'sem titular na caixa');

// ── 2. o voucher não existe antes do Pix ────────────────────────────────
const cedo = await pg.request.get(`${B}/vale/${codigo}`);
checa('o voucher não abre com o vale pendente', cedo.status() === 404, `HTTP ${cedo.status()}`);

// ── 3. a rota do admin exige admin ──────────────────────────────────────
const semLogin = await pg.request.get(`${B}/api/admin/vale-presente`);
checa('quem não é admin não vê os vales', semLogin.status() === 401, `HTTP ${semLogin.status()}`);

// ── 4. o admin emite depois de conferir o Pix ───────────────────────────
await pg.goto(`${B}/login`, { waitUntil: 'networkidle' });
await pg.fill('input[type=email]', 'admin@accessfit.com.br');
await pg.fill('input[type=password]', process.env.ADMIN_PW);
await pg.click('button[type=submit]'); await pg.waitForTimeout(3500);

await pg.goto(`${B}/admin/vale-presente`, { waitUntil: 'networkidle' });
await pg.waitForTimeout(1500);
const admin = await pg.evaluate(() => document.body.innerText);
checa('a aba lista o pedido', admin.includes(codigo), codigo);
checa('e mostra que está esperando o Pix', /Aguardando o Pix/i.test(admin));

const id = sql(`select id from "ValePresente" where codigo='${codigo}'`);
const emitir = await pg.request.put(`${B}/api/admin/vale-presente`, {
  data: { id, acao: "emitir" }, headers: { 'Content-Type': 'application/json' },
});
checa('emite quando ele confirma', emitir.ok(), `HTTP ${emitir.status()}`);
checa('o vale fica emitido', sql(`select status from "ValePresente" where codigo='${codigo}'`) === 'emitido');

const denovo = await pg.request.put(`${B}/api/admin/vale-presente`, {
  data: { id, acao: "emitir" }, headers: { 'Content-Type': 'application/json' },
});
checa('emitir duas vezes é recusado', denovo.status() === 400, `HTTP ${denovo.status()}`);

// ── 5. agora o voucher existe ───────────────────────────────────────────
await pg.goto(`${B}/vale/${codigo}`, { waitUntil: 'networkidle' });
await pg.waitForTimeout(800);
const voucher = await pg.evaluate(() => document.body.innerText);
checa('o voucher abre depois de emitido', voucher.includes(codigo));
checa('mostra o valor', /200,00/.test(voucher), voucher.slice(0, 50).replace(/\n/g, ' '));
checa('diz para quem é', /Marina/.test(voucher));
checa('leva a mensagem de quem deu', /Feliz Natal/.test(voucher));
const robots = await pg.evaluate(() => document.querySelector('meta[name="robots"]')?.getAttribute('content') || '');
checa('o voucher não é indexado', /noindex/i.test(robots), robots || 'sem meta');

// ── 6. o crédito vai para quem GANHOU, não para quem comprou ────────────
const ganhadora = sql(`insert into "User" (id,name,email,role,"createdAt","updatedAt")
  values ('ganha-${marca}', 'Ganhadora Teste', 'ganhadora.${marca}@vale.local', 'customer', now(), now())
  returning id`);
checa('a fixture criou a ganhadora', /^ganha-\d+$/.test(ganhadora), ganhadora || '(vazio)');
const aplicar = await pg.request.put(`${B}/api/admin/vale-presente`, {
  data: { id, acao: "aplicar", userId: ganhadora }, headers: { 'Content-Type': 'application/json' },
});
checa('aplica o vale na conta de quem ganhou', aplicar.ok(), `HTTP ${aplicar.status()}`);

const saldoDela = Number(sql(`select coalesce(sum(amount),0) from "CustomerCredit" where "userId"='${ganhadora}'`));
const saldoDele = Number(sql(`select coalesce(sum(amount),0) from "CustomerCredit"
  where "userId" = (select id from "User" where email='${EMAIL}')`));
checa('o crédito é dela', saldoDela === 200, `${saldoDela}`);
checa('e não de quem comprou', saldoDele === 0, `${saldoDele}`);

const duasVezes = await pg.request.put(`${B}/api/admin/vale-presente`, {
  data: { id, acao: "aplicar", userId: ganhadora }, headers: { 'Content-Type': 'application/json' },
});
checa('aplicar o mesmo vale duas vezes é recusado', duasVezes.status() === 400, `HTTP ${duasVezes.status()}`);
checa('e o saldo dela não dobrou',
      Number(sql(`select coalesce(sum(amount),0) from "CustomerCredit" where "userId"='${ganhadora}'`)) === 200);

// ── 7. cadastro mal preenchido não vira vale ────────────────────────────
const ruim = await pg.request.post(`${B}/api/vale-presente`, {
  data: { nome: "Zé", email: "nao-e-email", telefone: "123", nascimento: "2030-01-01", valor: 5 },
  headers: { 'Content-Type': 'application/json' },
});
checa('cadastro inválido é recusado', ruim.status() === 400, `HTTP ${ruim.status()}`);
const problemas = (await ruim.json()).problemas || [];
checa('e diz o que está errado, campo a campo', problemas.length >= 4,
      problemas.map(p => p.campo).join(', '));

checa('nenhum erro de JavaScript', quebras.length === 0, quebras[0] || '');

// limpeza
sql(`delete from "CustomerCredit" where "userId"='${ganhadora}';
     delete from "ValePresente" where "compradorId" in (select id from "User" where email like '%@vale.local');
     delete from "User" where email like '%@vale.local'`);

await b.close();
console.log(ok.map(n => `✓ ${n}`).join('\n'));
if (falhou.length) console.log('\n' + falhou.map(n => `✗ ${n}`).join('\n'));
console.log(`\n${ok.length}/${ok.length + falhou.length}`);
process.exit(falhou.length ? 1 : 0);
