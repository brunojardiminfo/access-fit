/**
 * "Chegou a peça que a cliente está esperando" — na tela inicial.
 *
 * O PEDIDO DELE: cliente pergunta por uma peça que não tem, ele anota, e
 * quando a peça entra no estoque o sistema avisa — para não perder a venda
 * que chegou por WhatsApp ou Direct e ficou na cabeça dele.
 *
 * CASA POR PEÇA, NÃO POR COR OU TAMANHO. Ele foi explícito: a peça pode
 * chegar em outra cor e ele quer saber do mesmo jeito, para poder oferecer.
 * O tamanho que ela pediu fica guardado só para ele saber o que conversar.
 *
 * AO VIVO, NÃO PELA ROTINA. O CRM já gerava uma tarefa parecida, mas pela
 * varredura que roda uma vez por dia — e um dia de atraso num "chegou o que
 * ela queria" é exatamente a venda que ele quer parar de perder.
 *
 * O QUE ESTE TESTE SEGURA:
 *   1. Peça sem estoque NÃO avisa. Avisar antes de ter é pior que não
 *      avisar: ele chama a cliente e não tem o que entregar.
 *   2. Peça com estoque avisa, mesmo que a cor seja outra.
 *   3. Quem já foi avisada sai da lista e não volta.
 *   4. Dá para anotar pelo admin, que é por onde o pedido realmente chega.
 */
import { chromium } from 'playwright';
import { execSync } from 'child_process';
import { writeFileSync, chmodSync } from 'fs';

const B = process.env.BASE || 'http://localhost:3101';
const ok = [], falhou = [];
const checa = (n, c, d = '') => (c ? ok : falhou).push(n + (d ? ` (${d})` : ''));
const sql = q => { writeFileSync('/tmp/t-esp.sql', q + '\n'); chmodSync('/tmp/t-esp.sql', 0o644);
  return execSync('su postgres -c "psql -d afdemo -Atqf /tmp/t-esp.sql"').toString().trim(); };

const limpa = () => sql(`delete from "Waitlist" where name like 'ESPERA TESTE%'`);
limpa();

const peca = sql(`select id || '|' || name || '|' || stock from "Product"
                  where active = true and stock > 0 order by "createdAt" desc limit 1`);
if (!peca) { console.log('FALHOU: sem peça com estoque'); process.exit(1); }
const [pid, nomePeca, estoque] = peca.split('|');

// uma peça zerada, para provar que ela NÃO avisa
const zerada = sql(`select id from "Product" where active = true and stock = 0 limit 1`);
let pidZerado = zerada;
let zereiEu = false;
if (!pidZerado) {
  pidZerado = sql(`select id from "Product" where id <> '${pid}' order by "createdAt" asc limit 1`);
  sql(`update "Product" set stock = 0 where id = '${pidZerado}'`);
  zereiEu = true;
}
const estoqueZeradoAntes = zereiEu ? sql(`select stock from "Product" where id='${pidZerado}'`) : null;

sql(`insert into "Waitlist" (id,"productId",name,phone,tamanho,origem,notified,"createdAt")
     values ('w-tem','${pid}','ESPERA TESTE Com Estoque','51999990001','P','whatsapp',false,now()),
            ('w-nao','${pidZerado}','ESPERA TESTE Sem Estoque','51999990002','M','instagram',false,now()),
            ('w-ja','${pid}','ESPERA TESTE Ja Avisada','51999990003',null,'site',true,now())`);

const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
try {
  const pg = await (await b.newContext({ viewport: { width: 1280, height: 1700 } })).newPage();
  const quebras = []; pg.on('pageerror', e => quebras.push(e.message));
  await pg.goto(`${B}/login`, { waitUntil: 'networkidle' });
  await pg.fill('input[type=email]', 'admin@accessfit.com.br');
  await pg.fill('input[type=password]', process.env.ADMIN_PW);
  await pg.click('button[type=submit]');
  await pg.waitForTimeout(3500);

  await pg.goto(`${B}/admin`, { waitUntil: 'networkidle' });
  await pg.waitForTimeout(2000);
  const tela = await pg.locator('body').innerText();

  checa('o bloco de espera aparece na tela inicial',
        await pg.locator('[data-painel="esperando"]').count() === 1);
  checa('avisa de quem espera a peça QUE CHEGOU', /ESPERA TESTE Com Estoque/.test(tela));
  checa('mostra o tamanho que ela pediu', /pediu P/.test(tela),
        (tela.match(/pediu [^\n·]*/) || ['não achei'])[0]);
  checa('e o nome da peça', tela.includes(nomePeca.trim()), nomePeca);

  /* 1. o erro caro: chamar a cliente sem ter a peça. */
  checa('NÃO avisa de peça que ainda não chegou',
        !/ESPERA TESTE Sem Estoque/.test(tela),
        /ESPERA TESTE Sem Estoque/.test(tela) ? 'apareceu' : 'fora');
  /* 3. */
  checa('quem já foi avisada não aparece de novo',
        !/ESPERA TESTE Ja Avisada/.test(tela),
        /ESPERA TESTE Ja Avisada/.test(tela) ? 'apareceu' : 'fora');

  checa('tem botão de chamar no WhatsApp',
        await pg.locator('[data-linha-espera] a[href^="https://wa.me/"]').count() >= 1);

  // marcar como avisada tira da tela e do banco
  await pg.locator('[data-acao="ja-avisei"][data-espera="w-tem"]').click();
  await pg.waitForTimeout(1500);
  checa('"já avisei" grava no banco',
        sql(`select notified from "Waitlist" where id='w-tem'`) === 't',
        sql(`select notified from "Waitlist" where id='w-tem'`));
  checa('e a linha some da tela sem recarregar',
        !/ESPERA TESTE Com Estoque/.test(await pg.locator('body').innerText()));

  /*
   * 4b. O CAMINHO DA TELA INICIAL ATÉ A LISTA.
   *
   * Dois defeitos que o Bruno achou e eu não: o atalho só existia DENTRO do
   * bloco de aviso, que aparece quando chega peça — nos outros dias não
   * havia porta nenhuma; e os links que já apontavam para ?aba=lista caíam
   * na visão geral, porque ninguém lia essa query.
   *
   * O teste anda o caminho inteiro: clica no atalho da tela inicial e
   * confere que chegou na aba certa, com o formulário à vista.
   */
  await pg.goto(`${B}/admin`, { waitUntil: 'networkidle' });
  await pg.waitForTimeout(1200);
  const atalho = pg.locator('[data-atalho="lista-espera"]');
  checa('a tela inicial tem atalho fixo para a lista de espera',
        await atalho.count() === 1);
  if (await atalho.count() === 1) {
    await atalho.click();
    await pg.waitForTimeout(2200);
    checa('o atalho leva para o Marketing', /\/admin\/marketing/.test(pg.url()), pg.url());
    /*
     * A prova de que a aba certa abriu é o formulário estar na tela — ele só
     * existe dentro da aba Lista de Espera. Conferir só a URL não valeria:
     * a URL já estava certa antes, e mesmo assim a tela abria na visão geral.
     */
    checa('e abre JÁ na aba Lista de Espera, não na visão geral',
          await pg.locator('[data-campo="espera-peca"]').count() === 1,
          await pg.locator('[data-campo="espera-peca"]').count() === 1
            ? '' : 'o formulário não está na tela');
  }

  /*
   * 4a. O FORMULÁRIO DA TELA, NÃO A API.
   *
   * O teste antigo anotava chamando /api/admin/lista-espera direto — a API
   * funcionava, então ele passava 14/14. Só que o seletor "Qual peça?" da
   * tela buscava em /api/admin/products/search com a busca VAZIA, e essa
   * rota devolve lista vazia para menos de duas letras: o seletor nunca
   * teve uma única opção. O Bruno clicou nele e não abriu nada.
   *
   * Testar a API e não a tela é testar o que não quebrou. Daqui em diante
   * este teste preenche o formulário como ele preencheria.
   */
  // Já estamos na aba, trazidos pelo atalho de 4b.

  const opcoes = await pg.locator('[data-campo="espera-peca"] option').count();
  checa('o seletor "Qual peça?" abre com peças de verdade', opcoes > 1,
        `${opcoes} opção(ões) — 1 significa só o "Qual peça?" vazio`);

  const temAPeca = await pg.locator(`[data-campo="espera-peca"] option[value="${pid}"]`).count();
  checa('e a peça do teste está entre elas', temAPeca === 1);

  if (opcoes > 1) {
    await pg.selectOption('[data-campo="espera-peca"]', pid);
    await pg.fill('[data-campo="espera-nome"]', 'ESPERA TESTE Pela Tela');
    await pg.fill('[data-campo="espera-fone"]', '51999990004');
    await pg.fill('[data-campo="espera-tamanho"]', 'GG');
    await pg.getByRole('button', { name: /Anotar/i }).last().click();
    await pg.waitForTimeout(1800);
  }
  checa('anotar pelo formulário grava no banco',
        sql(`select count(*) from "Waitlist" where name = 'ESPERA TESTE Pela Tela'`) === '1',
        sql(`select count(*) from "Waitlist" where name = 'ESPERA TESTE Pela Tela'`));

  /* 4. anotar pelo admin — por onde o pedido realmente chega. */
  const r = await pg.evaluate(async (pid) => {
    const res = await fetch('/api/admin/lista-espera', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ productId: pid, name: 'ESPERA TESTE Anotada', phone: '51988887777', tamanho: 'GG', origem: 'instagram' }),
    });
    return res.status;
  }, pid);
  checa('dá para anotar pelo admin', r === 201, `HTTP ${r}`);
  checa('a anotação ficou com o tamanho e a origem',
        sql(`select tamanho || '|' || origem from "Waitlist" where name='ESPERA TESTE Anotada'`) === 'GG|instagram',
        sql(`select coalesce(tamanho,'-') || '|' || origem from "Waitlist" where name='ESPERA TESTE Anotada'`));

  const semFone = await pg.evaluate(async (pid) => {
    const res = await fetch('/api/admin/lista-espera', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ productId: pid, name: 'ESPERA TESTE Sem Fone', phone: '' }),
    });
    return res.status;
  }, pid);
  checa('sem telefone é recusado — o aviso não teria para quem ir', semFone === 400, `HTTP ${semFone}`);

  checa('sem quebra de JavaScript', quebras.length === 0, quebras[0] || '');
} finally {
  if (zereiEu) sql(`update "Product" set stock = ${Number(estoqueZeradoAntes) || 0} where id = '${pidZerado}'`);
  limpa();
  await b.close();
}

checa('os dados de teste foram apagados',
      Number(sql(`select count(*) from "Waitlist" where name like 'ESPERA TESTE%'`)) === 0);

console.log('PASSOU:'); ok.forEach(o => console.log('  ✓', o));
if (falhou.length) { console.log('FALHOU:'); falhou.forEach(f => console.log('  ✗', f)); }
console.log(`\n${ok.length}/${ok.length + falhou.length}`);
process.exit(falhou.length ? 1 : 0);
