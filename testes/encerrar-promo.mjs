/**
 * Encerrar a promoção em lote, sem encostar em preço.
 *
 * POR QUE ISTO EXISTE. O desconto é marca peça a peça, e desligar 60 peças
 * uma a uma é o motivo real pelo qual a Black November seguiu no ar depois de
 * acabar. Promoção fácil de ligar e difícil de desligar vira preço novo sem
 * ninguém ter decidido isso.
 *
 * O que erraria em silêncio:
 *  1. o botão mexer no PREÇO DE TABELA em vez da marca — e aí o desconto
 *     viraria permanente, exatamente o oposto do que ele quer;
 *  2. levar junto as peças encalhadas, que têm motivo próprio para seguir com
 *     desconto e nada a ver com campanha;
 *  3. a rota aceitar quem não é admin.
 */
import { chromium } from 'playwright';
import { execSync } from 'child_process';
import { writeFileSync, chmodSync } from 'fs';

const B = process.env.BASE || 'http://localhost:3101';
const ok = [], falhou = [];
const checa = (n, c, d = '') => (c ? ok : falhou).push(n + (d ? ` (${d})` : ''));
const sql = q => { writeFileSync('/tmp/teste-promo.sql', q + '\n'); chmodSync('/tmp/teste-promo.sql', 0o644);
  return execSync('su postgres -c "psql -q -v ON_ERROR_STOP=1 -d afdemo -Atf /tmp/teste-promo.sql"',
    { stdio: ['ignore', 'pipe', 'pipe'] }).toString().trim(); };

// duas peças em promoção: uma recém-chegada e uma encalhada há muito tempo
const ids = sql(`select id from "Product" where active order by id limit 2`).split('\n');
const [recente, encalhada] = ids;
sql(`update "Product" set "onSale"=true, "saleDiscount"=40, "createdAt"=now(), "restockedAt"=now() where id='${recente}';
     update "Product" set "onSale"=true, "saleDiscount"=25, "createdAt"=now() - interval '400 days', "restockedAt"=null where id='${encalhada}'`);

const precoAntes = sql(`select price::text from "Product" where id in ('${recente}','${encalhada}') order by id`);

const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
const pg = await (await b.newContext()).newPage();

// ── a rota é só do admin ──
const anon = await pg.request.post(`${B}/api/admin/sale/encerrar`, {
  data: {}, headers: { 'Content-Type': 'application/json' } });
checa('quem não é admin não encerra nada', anon.status() === 401, `HTTP ${anon.status()}`);

await pg.goto(`${B}/login`, { waitUntil: 'networkidle' });
await pg.fill('input[type=email]', 'admin@accessfit.com.br');
await pg.fill('input[type=password]', process.env.ADMIN_PW);
await pg.click('button[type=submit]'); await pg.waitForTimeout(3500);

// ── o resumo separa encalhada de recente ──
const resumo = await (await pg.request.get(`${B}/api/admin/sale/encerrar`)).json();
checa('o resumo conta as peças em promoção', resumo.total >= 2, `${resumo.total}`);
checa('e separa a encalhada da recente', resumo.paradas >= 1 && resumo.recentes >= 1,
      `${resumo.paradas} paradas · ${resumo.recentes} recentes`);

// ── encerrar só as recentes poupa a encalhada ──
const parcial = await pg.request.post(`${B}/api/admin/sale/encerrar`, {
  data: { manterParadas: true }, headers: { 'Content-Type': 'application/json' } });
checa('encerra só as que não estão encalhadas', parcial.ok(), `HTTP ${parcial.status()}`);
checa('a recente saiu da promoção',
      sql(`select "onSale"::text from "Product" where id='${recente}'`) === 'false');
checa('e a encalhada continua com desconto',
      sql(`select "onSale"::text from "Product" where id='${encalhada}'`) === 'true');

// ── o teto: encerrar tudo ──
const tudo = await pg.request.post(`${B}/api/admin/sale/encerrar`, {
  data: {}, headers: { 'Content-Type': 'application/json' } });
checa('encerra o resto quando ele manda', tudo.ok(), `HTTP ${tudo.status()}`);
checa('nenhuma peça segue em promoção',
      Number(sql(`select count(*) from "Product" where "onSale" and active`)) === 0);
checa('e nenhuma guardou desconto solto',
      Number(sql(`select count(*) from "Product" where "saleDiscount" is not null and active`)) === 0);

/*
 * A asserção que importa: o PREÇO não pode ter se mexido. Se o botão baixasse
 * o preço de tabela em vez de desligar a marca, o desconto da Black viraria
 * permanente — o oposto exato do que ele pediu, e invisível na tela.
 */
const precoDepois = sql(`select price::text from "Product" where id in ('${recente}','${encalhada}') order by id`);
checa('nenhum preço de tabela foi alterado', precoAntes === precoDepois,
      `${precoAntes.replace(/\n/g, ' / ')} → ${precoDepois.replace(/\n/g, ' / ')}`);

// ── o aviso some quando não há mais promoção ──
const vazio = await (await pg.request.get(`${B}/api/admin/sale/encerrar`)).json();
checa('o aviso some sozinho depois', vazio.total === 0, `${vazio.total}`);

await b.close();
console.log(ok.map(n => `✓ ${n}`).join('\n'));
if (falhou.length) console.log('\n' + falhou.map(n => `✗ ${n}`).join('\n'));
console.log(`\n${ok.length}/${ok.length + falhou.length}`);
process.exit(falhou.length ? 1 : 0);
