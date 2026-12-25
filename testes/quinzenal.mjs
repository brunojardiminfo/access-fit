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

const FORNECEDOR = 'Fornecedor Teste Quinzenal';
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

/*
 * Uma compra amarrada a um fornecedor de verdade, para a tela poder ser
 * conferida mais abaixo. Sem isso a coluna só teria travessões.
 */
const FORNECEDOR_ID = 'forn-teste-quinzenal';
sql(`insert into "Supplier" (id,name,"createdAt","updatedAt")
     values ('${FORNECEDOR_ID}','${FORNECEDOR}',now(),now())
     on conflict (name) do nothing`);
const rF = await criar({
  date: '2026-12-10', description: `${MARCA} F`, amount: 400,
  category: 'estoque', paymentMethod: 'quinzenal', installments: 2,
  entrada: 0, dueDate: '2027-01-08', supplierId: FORNECEDOR_ID,
});
checa('aceita compra quinzenal com fornecedor', rF.status === 201, `HTTP ${rF.status}`);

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

/*
 * O FORNECEDOR PRECISA APARECER NA LINHA, não só no filtro.
 *
 * A tabela mostrava data, vencimento, descrição, parcela e valor — e mais
 * nada. Com três compras do mesmo fornecedor em aberto, cada uma com quatro
 * parcelas, a lista vira doze linhas parecidas e não dá para saber de quem
 * é a cobrança sem abrir uma por uma. O dado já vinha da API; só não era
 * desenhado. Nada quebra se sumir de novo — a tela fica ilegível, que é
 * pior de achar.
 */
await pg.locator('input[type="month"]').fill('2027-01');
await pg.waitForTimeout(1800);
const colunas = await pg.locator('thead th').allInnerTexts();
checa('a tabela do "a pagar" tem coluna de fornecedor',
      colunas.some(c => /fornecedor/i.test(c)), colunas.join(' | '));
const celulas = await pg.locator('[data-celula="fornecedor"]').allInnerTexts();
checa('e a linha mostra o nome do fornecedor',
      celulas.some(c => c.includes(FORNECEDOR)),
      celulas.join(' | ') || 'nenhuma linha');

/*
 * AJUSTAR UMA PARCELA NÃO PODE MEXER NAS IRMÃS.
 *
 * O PUT que já existia trata a despesa como "a compra inteira": apaga todas
 * as linhas do mesmo groupId e recria a série com espaçamento mensal. Se a
 * edição de parcela fosse ligada nele, consertar a terceira parcela
 * apagaria as outras três e devolveria datas que ninguém pediu — e o
 * estrago só apareceria ao conferir com o extrato do fornecedor. Por isso
 * existe uma rota separada, e por isso este teste olha as IRMÃS, não só a
 * linha editada.
 */
const irmas = () => sql(`select string_agg(to_char("dueDate",'YYYY-MM-DD') || '=' || amount, ' ' order by "installmentNumber")
                         from "Expense" where description like '${MARCA} F%'`);
const antes = irmas();
checa('a compra com fornecedor nasceu com 2 parcelas',
      (antes || '').split(' ').length === 2, antes);

const alvo = sql(`select id from "Expense" where description like '${MARCA} F%' order by "installmentNumber" limit 1`);
const rP = await pg.evaluate(async (id) => {
  const r = await fetch(`/api/admin/despesas/${id}/parcela`, {
    method: 'PATCH', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ dueDate: '2027-01-20', amount: 250.45 }),
  });
  return r.status;
}, alvo);
checa('a rota da parcela aceita o ajuste', rP === 200, `HTTP ${rP}`);

const depois = irmas();
checa('a parcela editada mudou data e valor',
      /2027-01-20=250.45/.test(depois || ''), depois);
checa('e a irmã continuou intacta',
      (depois || '').split(' ')[1] === (antes || '').split(' ')[1],
      `antes ${(antes||'').split(' ')[1]} → depois ${(depois||'').split(' ')[1]}`);
checa('nenhuma parcela foi apagada no caminho',
      (depois || '').split(' ').length === 2, depois);

/*
 * A DATA ACOMPANHA O VENCIMENTO, senão a linha continua pesando no mês
 * antigo e o painel volta a pedir "corrigir os meses".
 */
const dataDaEditada = sql(`select to_char(date,'YYYY-MM-DD') from "Expense" where id = '${alvo}'`);
checa('a data da linha acompanhou o vencimento',
      dataDaEditada === '2027-01-20', dataDaEditada);

// valor zero ou negativo é recusado, não salvo
const rZero = await pg.evaluate(async (id) => {
  const r = await fetch(`/api/admin/despesas/${id}/parcela`, {
    method: 'PATCH', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ amount: 0 }),
  });
  return r.status;
}, alvo);
checa('valor zero é recusado', rZero === 400, `HTTP ${rZero}`);

// a tela: clicar na linha abre o editor
await pg.reload({ waitUntil: 'networkidle' });
await pg.waitForTimeout(1200);
await pg.locator('[data-aba="cartao"]').click();
await pg.waitForTimeout(1000);
await pg.locator('input[type="month"]').fill('2027-01');
await pg.waitForTimeout(1800);
const temLinha = await pg.locator('[data-linha-parcela]').count();
checa('as linhas do "a pagar" são clicáveis', temLinha > 0, `${temLinha} linhas`);
if (temLinha > 0) {
  await pg.locator('[data-linha-parcela]').first().click();
  await pg.waitForTimeout(700);
  checa('clicar na linha abre o editor da parcela',
        await pg.locator('[data-modal="parcela"]').count() === 1);
  checa('o editor já vem preenchido',
        /^\d{4}-\d{2}-\d{2}$/.test(await pg.locator('[data-campo="parcela-vencimento"]').inputValue().catch(() => '')) &&
        (await pg.locator('[data-campo="parcela-valor"]').inputValue().catch(() => '')).length > 0,
        `${await pg.locator('[data-campo="parcela-vencimento"]').inputValue().catch(() => '')} / ${await pg.locator('[data-campo="parcela-valor"]').inputValue().catch(() => '')}`);
  await pg.keyboard.press('Escape').catch(() => {});
}

/*
 * MARCAR COMO PAGA NÃO PODE APAGAR A LINHA.
 *
 * A tentação é remover a parcela quitada da lista. Seria errado: o gasto
 * aconteceu e precisa continuar somando nos relatórios do mês. O que muda é
 * deixar de ser cobrança futura. Se um dia alguém trocar isto por um
 * delete, o balanço do mês encolhe sozinho e ninguém liga uma coisa à outra.
 */
const rPaga = await pg.evaluate(async (id) => {
  const r = await fetch(`/api/admin/despesas/${id}/parcela`, {
    method: 'PATCH', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ paid: true }),
  });
  return r.status;
}, alvo);
checa('a parcela aceita ser marcada como paga', rPaga === 200, `HTTP ${rPaga}`);
checa('a linha continua existindo depois de paga',
      Number(sql(`select count(*) from "Expense" where id = '${alvo}'`)) === 1);
checa('e o valor não foi alterado ao marcar',
      sql(`select amount from "Expense" where id = '${alvo}'`) === '250.45',
      sql(`select amount from "Expense" where id = '${alvo}'`));
checa('o banco guardou a data do pagamento',
      sql(`select case when "paidAt" is null then 'nulo' else 'preenchido' end from "Expense" where id = '${alvo}'`) === 'preenchido');

// desmarcar tem que ter volta — clique errado acontece
await pg.evaluate(async (id) => {
  await fetch(`/api/admin/despesas/${id}/parcela`, {
    method: 'PATCH', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ paid: false }),
  });
}, alvo);
checa('desmarcar devolve a parcela para em aberto',
      sql(`select case when "paidAt" is null then 'nulo' else 'preenchido' end from "Expense" where id = '${alvo}'`) === 'nulo');

/*
 * O "FALTA PAGAR" É O NÚMERO QUE IMPORTA: quanto ainda sai do caixa. Se ele
 * continuasse somando o que já foi quitado, marcar como paga não serviria
 * para nada.
 */
await pg.evaluate(async (id) => {
  await fetch(`/api/admin/despesas/${id}/parcela`, {
    method: 'PATCH', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ paid: true }),
  });
}, alvo);
await pg.reload({ waitUntil: 'networkidle' });
await pg.waitForTimeout(1200);
await pg.locator('[data-aba="cartao"]').click();
await pg.waitForTimeout(1000);
await pg.locator('input[type="month"]').fill('2027-01');
await pg.waitForTimeout(1800);
/*
 * A INVARIANTE: falta + já pago = total do mês. Procurar um valor literal no
 * texto não serve — a primeira versão deste teste passava mesmo com o
 * resumo mostrando o total, porque o número que ela procurava por acaso não
 * aparecia. A conta fecha ou não fecha.
 */
const emReais = (t) => {
  const m = (t || '').match(/R\$\s*([\d.]+,\d{2})/);
  return m ? Number(m[1].replace(/\./g, '').replace(',', '.')) : null;
};
const falta = emReais(await pg.locator('[data-resumo="falta-pagar"]').innerText().catch(() => ''));
const rodape = await pg.locator('[data-resumo="falta-pagar"] + p').innerText().catch(() => '');
const jaPago = emReais(rodape);
const noMes = emReais((rodape.split('·')[1] || ''));
checa('o resumo separa o que falta do que já foi pago',
      falta !== null && jaPago !== null && noMes !== null &&
      Math.abs(falta + jaPago - noMes) < 0.01 && jaPago > 0 && falta < noMes,
      `falta ${falta} + pago ${jaPago} = mês ${noMes}`);
const botaoPago = await pg.locator(`[data-parcela="${alvo}"]`).getAttribute('data-paga').catch(() => null);
checa('a linha paga aparece marcada na tela', botaoPago === 'sim', String(botaoPago));
checa('o botão de marcar existe em todas as linhas',
      await pg.locator('[data-acao="marcar-paga"]').count() === await pg.locator('[data-linha-parcela]').count(),
      `${await pg.locator('[data-acao="marcar-paga"]').count()} botões / ${await pg.locator('[data-linha-parcela]').count()} linhas`);

/*
 * E A TELA INICIAL PRECISA MOSTRAR ISSO. Vendido e recebido não dizem nada
 * sobre o que já está comprometido: a parcela vence tendo a semana sido boa
 * ou não.
 */
await pg.goto(`${B}/admin`, { waitUntil: 'networkidle' });
await pg.waitForTimeout(1800);
checa('a tela inicial mostra o bloco "a pagar"',
      await pg.locator('[data-painel="a-pagar"]').count() === 1);
const valorPainel = await pg.locator('[data-valor="a-pagar"]').innerText().catch(() => '');
checa('e traz um valor',
      /R\$/.test(valorPainel) && !/R\$\s*0,00/.test(valorPainel), valorPainel || 'vazio');
const textoPainel = await pg.locator('[data-painel="a-pagar"]').innerText().catch(() => '');
checa('a parcela já paga não entra na conta da tela inicial',
      !/250,45/.test(textoPainel), textoPainel.replace(/\n/g, ' · ').slice(0, 120));

/*
 * ACRESCENTAR E APAGAR UMA PARCELA, sem destruir a compra.
 *
 * Ele lançou uma compra com entrada + 3, mas no aplicativo do fornecedor a
 * entrada já é a primeira das quatro: faltava uma linha para o lançamento
 * fechar com o extrato. A única saída era apagar a compra e relançar,
 * perdendo as parcelas já marcadas como pagas.
 *
 * E O PERIGO DO BOTÃO DE APAGAR: o DELETE de /api/admin/despesas/[id] apaga
 * o GRUPO INTEIRO. Ligado a um botão que diz "apagar esta parcela", sumiria
 * a compra toda com um clique. Por isso existe rota separada — e por isso
 * este teste conta as irmãs depois de apagar uma.
 */
const grupoF = () => sql(`select string_agg(to_char("dueDate",'YYYY-MM-DD') || '=' || amount, ' ' order by "installmentNumber")
                          from "Expense" where description like '${MARCA} F%'`);
const quantasF = () => Number(sql(`select count(*) from "Expense" where description like '${MARCA} F%'`));

const antesDeAcrescentar = quantasF();
/*
 * O groupId ORIGINAL, guardado antes. Comparar só "todas têm o mesmo grupo"
 * não serve: ao criar a linha nova o código também carimba as irmãs com o
 * grupo dela, então essa conta dá 1 mesmo quando a compra inteira foi
 * movida para um grupo novo — foi exatamente o que passou no controle.
 */
const grupoOriginal = sql(`select "groupId" from "Expense" where description like '${MARCA} F%' limit 1`);
const rNova = await pg.evaluate(async (id) => {
  const r = await fetch(`/api/admin/despesas/${id}/parcela`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ dueDate: '2027-02-03', amount: 111.11 }),
  });
  return r.status;
}, alvo);
checa('a rota aceita acrescentar uma parcela', rNova === 201, `HTTP ${rNova}`);
checa('a compra ganhou uma linha', quantasF() === antesDeAcrescentar + 1,
      `${quantasF()} (eram ${antesDeAcrescentar})`);
checa('a parcela nova tem a data e o valor pedidos',
      /2027-02-03=111.11/.test(grupoF() || ''), grupoF());
checa('e entrou na MESMA compra, não numa nova',
      sql(`select "groupId" from "Expense" where description like '${MARCA} F%'
           order by "installmentNumber" desc limit 1`) === grupoOriginal,
      `grupo ${sql(`select "groupId" from "Expense" where description like '${MARCA} F%' order by "installmentNumber" desc limit 1`)} · original ${grupoOriginal}`);
checa('e as irmãs não foram movidas de compra',
      Number(sql(`select count(*) from "Expense" where description like '${MARCA} F%' and "groupId" = '${grupoOriginal}'`)) === quantasF(),
      `${sql(`select count(*) from "Expense" where description like '${MARCA} F%' and "groupId" = '${grupoOriginal}'`)} de ${quantasF()}`);
checa('o total de parcelas de todas as linhas subiu junto',
      Number(sql(`select count(distinct installments) from "Expense"
                  where description like '${MARCA} F%' and "installmentNumber" > 0`)) === 1,
      sql(`select string_agg(distinct installments::text, ' / ') from "Expense" where description like '${MARCA} F%'`));

// apagar UMA não pode levar a compra junto
const novaId = sql(`select id from "Expense" where description like '${MARCA} F%' order by "installmentNumber" desc limit 1`);
const rDel = await pg.evaluate(async (id) => {
  const r = await fetch(`/api/admin/despesas/${id}/parcela`, { method: 'DELETE' });
  return r.status;
}, novaId);
checa('a rota aceita apagar uma parcela', rDel === 200, `HTTP ${rDel}`);
checa('apagar UMA parcela não apaga a compra', quantasF() === antesDeAcrescentar,
      `${quantasF()} (esperado ${antesDeAcrescentar})`);

checa('sem quebra de JavaScript', quebras.length === 0, quebras[0] || '');

sql(`delete from "Expense" where description like '${MARCA}%'`);
sql(`delete from "Supplier" where id = '${FORNECEDOR_ID}'`);
console.log('PASSOU:'); ok.forEach(o => console.log('  ✓', o));
if (falhou.length) { console.log('FALHOU:'); falhou.forEach(f => console.log('  ✗', f)); }
console.log(`\n${ok.length}/${ok.length + falhou.length}`);
await b.close(); process.exit(falhou.length ? 1 : 0);
