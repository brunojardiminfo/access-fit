/**
 * Compra parcelada por quinzena, com entrada — o jeito da Miss Blessed.
 *
 * O QUE ERRAVA ANTES: parcelar só existia dentro de "cartão de crédito", e
 * espaçado de mês em mês. Para lançar a compra dele havia duas saídas, as
 * duas erradas: jogar tudo num mês só (e o mês da compra ficava gigante) ou
 * dizer que foi no cartão (e aí as parcelas caíam nos meses errados). Era
 * por isso que os valores divergiam.
 *
 * O QUE ERRARIA EM SILÊNCIO AGORA:
 *  1. a entrada entrar na divisão. Cada parcela sairia maior e a soma ainda
 *     fecharia com o total — ninguém percebe olhando o total;
 *  2. a entrada cair no futuro em vez do dia da compra, deixando o mês da
 *     compra mais leve do que foi;
 *  3. o espaçamento voltar a ser mensal. A soma continua certa; só as datas
 *     ficam erradas, e aí o fluxo de caixa mente sobre quando o dinheiro sai;
 *  4. centavos sobrando: 4 parcelas de um valor que não divide exato.
 */
import { chromium } from 'playwright';
import { execSync } from 'child_process';
import { writeFileSync, chmodSync } from 'fs';

const B = process.env.BASE || 'http://localhost:3101';
const ok = [], falhou = [];
const checa = (n, c, d = '') => (c ? ok : falhou).push(n + (d ? ` (${d})` : ''));
const sql = q => { writeFileSync('/tmp/t-quinz.sql', q + '\n'); chmodSync('/tmp/t-quinz.sql', 0o644);
  return execSync('su postgres -c "psql -d afdemo -Atqf /tmp/t-quinz.sql"').toString().trim(); };

const MARCA = 'TESTE QUINZENAL';
sql(`delete from "Expense" where description like '${MARCA}%'`);

const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
const ctx = await b.newContext({ viewport: { width: 1280, height: 1000 } });
const pg = await ctx.newPage();
const quebras = []; pg.on('pageerror', e => quebras.push(e.message));

await pg.goto(`${B}/login`, { waitUntil: 'networkidle' });
await pg.fill('input[type=email]', 'admin@accessfit.com.br');
await pg.fill('input[type=password]', process.env.ADMIN_PW);
await pg.click('button[type=submit]'); await pg.waitForTimeout(3500);

/*
 * Pela API, não pela tela: a conta das parcelas é do servidor, e é ela que
 * precisa estar certa. A tela é verificada depois, separadamente.
 */
const criar = async (corpo) => pg.evaluate(async (c) => {
  const r = await fetch('/api/admin/despesas', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(c),
  });
  return { status: r.status, corpo: await r.json().catch(() => null) };
}, corpo);

// R$ 1.000, entrada 200, 4 quinzenais de 200, primeira em 20/12
const r1 = await criar({
  date: '2026-12-10', description: `${MARCA} A`, amount: 1000,
  category: 'estoque', paymentMethod: 'quinzenal', installments: 4,
  entrada: 200, dueDate: '2026-12-20',
});
checa('a API aceita a compra quinzenal', r1.status === 201, `HTTP ${r1.status}`);

const linhas = sql(`select installment_number || '|' || amount || '|' || to_char(date,'YYYY-MM-DD') || '|' || to_char("dueDate",'YYYY-MM-DD') || '|' || "paymentMethod"
                    from (select "installmentNumber" as installment_number, amount, date, "dueDate", "paymentMethod"
                          from "Expense" where description like '${MARCA} A%') t
                    order by installment_number`).split('\n').filter(Boolean);

checa('gera 1 entrada + 4 parcelas', linhas.length === 5, `${linhas.length} linhas`);

const [entrada, ...parcelas] = linhas.map(l => {
  const [n, valor, data, venc, forma] = l.split('|');
  return { n: Number(n), valor: Number(valor), data, venc, forma };
});

checa('a entrada é de R$ 200', entrada?.valor === 200, String(entrada?.valor));
checa('a entrada sai no dia da compra', entrada?.data === '2026-12-10', entrada?.data);
checa('as 4 parcelas são de R$ 200', parcelas.every(p => p.valor === 200),
      parcelas.map(p => p.valor).join(' '));

/*
 * O teste do espaçamento é o motivo deste arquivo existir: é a única coisa
 * que o jeito antigo não sabia fazer.
 */
/*
 * 14 DIAS, confirmado nas três compras reais da Miss Blessed: as parcelas
 * 2, 3 e 4 caem todas na quarta-feira, de duas em duas semanas. Eu tinha
 * assumido 15 e errava duas das quatro datas em cada compra.
 */
const esperadas = ['2026-12-20', '2027-01-03', '2027-01-17', '2027-01-31'];
checa('as parcelas caem de 14 em 14 dias',
      JSON.stringify(parcelas.map(p => p.venc)) === JSON.stringify(esperadas),
      parcelas.map(p => p.venc).join(' '));
checa('cada parcela vive no mês em que é paga',
      parcelas.every(p => p.data === p.venc), parcelas.map(p => p.data).join(' '));
checa('todas marcadas como quinzenal',
      linhas.every(l => l.endsWith('|quinzenal')));

const soma = Number(sql(`select round(sum(amount)::numeric, 2) from "Expense" where description like '${MARCA} A%'`));
checa('entrada + parcelas fecham com o total', soma === 1000, String(soma));

const grupos = Number(sql(`select count(distinct "groupId") from "Expense" where description like '${MARCA} A%'`));
checa('é uma compra só, num grupo só', grupos === 1, `${grupos} grupos`);

// ── centavos: valor que não divide exato ──
const r2 = await criar({
  date: '2026-12-10', description: `${MARCA} B`, amount: 1000,
  category: 'estoque', paymentMethod: 'quinzenal', installments: 3,
  entrada: 100, dueDate: '2026-12-20',
});
checa('aceita valor que não divide exato', r2.status === 201, `HTTP ${r2.status}`);
const somaB = Number(sql(`select round(sum(amount)::numeric, 2) from "Expense" where description like '${MARCA} B%'`));
checa('os centavos não somem nem sobram', somaB === 1000, String(somaB));

// ── entrada maior que o total é recusada ──
const r3 = await criar({
  date: '2026-12-10', description: `${MARCA} C`, amount: 300,
  category: 'estoque', paymentMethod: 'quinzenal', installments: 2,
  entrada: 500, dueDate: '2026-12-20',
});
checa('entrada maior que o total é recusada', r3.status === 400, `HTTP ${r3.status}`);
checa('e não deixa lançamento pela metade',
      Number(sql(`select count(*) from "Expense" where description like '${MARCA} C%'`)) === 0);

// ── o cartão continua mensal, como era ──
const r4 = await criar({
  date: '2026-12-10', description: `${MARCA} D`, amount: 600,
  category: 'estoque', paymentMethod: 'cartao_credito', installments: 3,
  dueDate: '2027-01', modo: 'parcelado',
});
checa('o cartão segue aceitando parcelado', r4.status === 201, `HTTP ${r4.status}`);
const vencCartao = sql(`select string_agg(to_char("dueDate",'YYYY-MM-DD'), ' ' order by "dueDate")
                        from "Expense" where description like '${MARCA} D%'`);
checa('e continua espaçando de mês em mês',
      vencCartao === '2027-01-10 2027-02-10 2027-03-10', vencCartao);

// ── a tela mostra a conta antes de salvar ──
await pg.goto(`${B}/admin/financeiro/completo`, { waitUntil: 'networkidle' });
await pg.waitForTimeout(1500);
// a tela abre na aba do caixa; o lançamento mora em "lançamentos"
await pg.locator('[data-aba="lancamentos"]').click();
await pg.waitForTimeout(900);
await pg.locator('[data-acao="nova-despesa"]').click();
await pg.waitForTimeout(800);

// o bloco só existe depois de escolher a forma de pagamento
checa('o bloco quinzenal fica escondido nas outras formas',
      await pg.locator('[data-campo="entrada"]').count() === 0);

await pg.locator('select').filter({ hasText: 'Parcelado quinzenal' }).selectOption('quinzenal');
await pg.waitForTimeout(500);
checa('escolher "quinzenal" abre o bloco',
      await pg.locator('[data-campo="entrada"]').count() === 1);
checa('e traz data da 1ª parcela, não mês',
      await pg.locator('[data-campo="primeira-parcela"][type="date"]').count() === 1);

/*
 * O RESUMO É O QUE DEIXA O ERRO DE DIGITAÇÃO APARECER antes de virar seis
 * lançamentos errados. Se ele sumir, nada quebra — só volta a ser possível
 * salvar uma conta errada sem ver.
 */
await pg.fill('input[placeholder="0,00"] >> nth=0', '1000').catch(() => {});
const campoValor = pg.locator('input').filter({ hasNot: pg.locator('[type=date]') });
void campoValor;
await pg.locator('[data-campo="entrada"]').fill('200');
await pg.locator('[data-campo="parcelas-quinzenais"]').selectOption('4');
await pg.locator('[data-campo="primeira-parcela"]').fill('2026-12-20');
await pg.waitForTimeout(400);
const resumo = await pg.locator('[data-resumo="quinzenal"]').innerText().catch(() => '');
checa('o resumo mostra a conta antes de salvar', /entrada/i.test(resumo) && /4x/.test(resumo), resumo || 'sem resumo');

/*
 * AS PARCELAS SÃO EDITÁVEIS, e o que vale é o que está escrito.
 * A compra real tem parcela de 254,32 e três de 254,30 — divisão nenhuma
 * produz isso. Sem poder corrigir linha a linha, o lançamento nunca fecha
 * com o extrato do fornecedor.
 */
checa('mostra uma linha por parcela',
      await pg.locator('[data-parcela-data]').count() === 4,
      `${await pg.locator('[data-parcela-data]').count()}`);
const primeiraData = await pg.locator('[data-parcela-data="0"]').inputValue();
const segundaData = await pg.locator('[data-parcela-data="1"]').inputValue();
checa('o palpite já vem com 14 dias entre elas',
      primeiraData === '2026-12-20' && segundaData === '2027-01-03',
      `${primeiraData} → ${segundaData}`);
checa('avisa quando as parcelas não fecham com o total',
      /somam exatamente/.test(await pg.locator('[data-bloco="parcelas"]').innerText()),
      await pg.locator('[data-bloco="parcelas"]').innerText().then(t => t.split('\n').pop()));

/*
 * A PARCELA QUINZENAL PRECISA APARECER NO "A PAGAR".
 *
 * Esta aba filtrava só cartão de crédito. Quando o quinzenal entrou, as
 * parcelas do crediário existiam no banco, somavam no mês certo e não
 * apareciam em NENHUMA tela que olha para a frente — ele lançaria a compra
 * e no dia seguinte não acharia o que falta pagar. Nada quebra; só some.
 */
const naAba = await pg.evaluate(async () => {
  const r = await fetch('/api/admin/despesas?cartao=1&from=2026-12-01&to=2027-03-31');
  const d = await r.json();
  return (d.expenses || []).map(e => e.paymentMethod);
});
checa('a aba "a pagar" enxerga o quinzenal', naAba.includes('quinzenal'),
      [...new Set(naAba)].join(' ') || 'nenhuma');
checa('e continua enxergando o cartão', naAba.includes('cartao_credito'),
      [...new Set(naAba)].join(' ') || 'nenhuma');

// o modal de lançamento ainda está aberto e intercepta o clique na aba
await pg.keyboard.press('Escape').catch(() => {});
await pg.waitForTimeout(400);
if (await pg.locator('[data-campo="entrada"]').count() > 0) {
  await pg.evaluate(() => {
    const b = [...document.querySelectorAll('button')].find(x => /cancelar|fechar/i.test(x.innerText || ''));
    b?.click();
  });
  await pg.waitForTimeout(500);
}
await pg.locator('[data-aba="cartao"]').click();
await pg.waitForTimeout(1200);
checa('a aba tem filtro por fornecedor',
      await pg.locator('[data-filtro="fornecedor-a-pagar"]').count() === 1);

checa('sem quebra de JavaScript', quebras.length === 0, quebras[0] || '');

sql(`delete from "Expense" where description like '${MARCA}%'`);
console.log('PASSOU:'); ok.forEach(o => console.log('  ✓', o));
if (falhou.length) { console.log('FALHOU:'); falhou.forEach(f => console.log('  ✗', f)); }
console.log(`\n${ok.length}/${ok.length + falhou.length}`);
await b.close(); process.exit(falhou.length ? 1 : 0);
