export const dynamic = 'force-dynamic';
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { randomUUID } from "crypto";

// Salva datas como meio-dia UTC para evitar problema de timezone (UTC-3 Brasil)
function dateOnly(s: string): Date { return new Date(s + "T12:00:00.000Z"); }

function monthToDueDate(month: string): Date {
  // month = "YYYY-MM" → dia 10
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, 10, 12, 0, 0));
}

/**
 * Catorze dias por parcela, a partir da data que ele escolher.
 *
 * O FORNECEDOR QUE PAGA ASSIM É UM SÓ (Miss Blessed, por um aplicativo de
 * crediário), mas o recurso não é preso ao nome dele: nome de fornecedor
 * muda, e um `if (nome === "Miss Blessed")` quebraria calado no dia em que
 * ele corrigisse um acento no cadastro.
 *
 * CATORZE, NÃO QUINZE — e isso saiu dos dados, não de um palpite. Eu tinha
 * assumido 15 dias e as duas compras reais da Miss Blessed desmentiram:
 *
 *   29/11 (dom) → 16/12, 30/12, 13/01 — todas quarta-feira
 *   20/11 (sex) → 09/12, 23/12, 06/01 — todas quarta-feira
 *
 * O aplicativo cobra de duas em duas SEMANAS, em dia fixo da semana. Por
 * isso o primeiro intervalo varia (17 dias numa compra, 19 na outra: é o
 * salto até a quarta do ciclo) e todos os seguintes são exatamente 14.
 * Com 14 dias a partir da primeira parcela, as duas compras batem na data.
 */
function addDays(date: Date, n: number): Date {
  const d = new Date(date);
  d.setUTCDate(d.getUTCDate() + n);
  return d;
}

function addMonths(date: Date, n: number): Date {
  const d = new Date(date);
  d.setMonth(d.getMonth() + n);
  if (d.getDate() !== date.getDate()) d.setDate(0); // ajuste fim de mês
  return d;
}

export async function GET(req: Request) {
  const session = await auth();
  if (!session || (session.user as any)?.role !== "admin")
    return NextResponse.json({ error: "Não autorizado" }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const from = searchParams.get("from");
  const to = searchParams.get("to");
  const supplierId = searchParams.get("supplierId");
  const category = searchParams.get("category");
  const cartao = searchParams.get("cartao");

  const where: any = {};

  if (cartao) {
    /*
     * A ABA DO "A PAGAR" MOSTRA TUDO QUE É PARCELADO, não só o cartão.
     *
     * Ela filtrava `paymentMethod = "cartao_credito"` e pronto. Quando o
     * quinzenal entrou, as parcelas do crediário do fornecedor ficaram
     * invisíveis: existiam no banco, somavam no mês certo, e não apareciam
     * em NENHUMA tela que olha para a frente. Ele lançaria a compra e no
     * dia seguinte não acharia mais o que tem a pagar.
     *
     * As duas coisas são a mesma pergunta — "quanto já está comprometido e
     * quando sai" —, então vivem na mesma lista.
     */
    where.paymentMethod = { in: ["cartao_credito", "quinzenal"] };
    // o filtro por fornecedor valia só na outra aba; aqui é justamente onde
    // ele precisa ("quanto ainda falta pagar para a Miss Blessed")
    if (supplierId) where.supplierId = supplierId;
    if (from || to) {
      where.dueDate = {};
      if (from) where.dueDate.gte = new Date(from + "T00:00:00.000Z");
      if (to) where.dueDate.lte = new Date(to + "T23:59:59.999Z");
    }
  } else {
    if (from || to) {
      where.date = {};
      if (from) where.date.gte = new Date(from + "T00:00:00.000Z");
      if (to) where.date.lte = new Date(to + "T23:59:59.999Z");
    }
    if (supplierId) where.supplierId = supplierId;
    if (category) where.category = category;
  }

  const expenses = await prisma.expense.findMany({
    where,
    orderBy: cartao ? { dueDate: "asc" } : { date: "desc" },
    include: { supplier: { select: { id: true, name: true } } },
  });

  const total = expenses.reduce((s, e) => s + e.amount, 0);
  return NextResponse.json({ expenses, total });
}

export async function POST(req: Request) {
  const session = await auth();
  if (!session || (session.user as any)?.role !== "admin")
    return NextResponse.json({ error: "Não autorizado" }, { status: 401 });

  const body = await req.json();
  const { date, description, amount, category, paymentMethod, supplierId, notes, installments, dueDate } = body;

  if (!description?.trim()) return NextResponse.json({ error: "Descrição obrigatória" }, { status: 400 });
  if (!amount || isNaN(amount) || amount <= 0) return NextResponse.json({ error: "Valor inválido" }, { status: 400 });
  if (!date) return NextResponse.json({ error: "Data obrigatória" }, { status: 400 });

  const isCard = paymentMethod === "cartao_credito";
  /*
   * O quinzenal não é cartão: o parcelamento vem de um aplicativo de
   * crediário do fornecedor. Antes, parcelar só existia dentro do cartão —
   * e era por isso que a compra da Miss Blessed não fechava: ou ele lançava
   * tudo num mês só, ou mentia que foi no cartão para conseguir parcelar.
   */
  const isQuinzenal = paymentMethod === "quinzenal";
  const entrada = isQuinzenal ? Math.max(0, parseFloat(body.entrada || "0") || 0) : 0;
  // Parcelado divide o valor; recorrente repete o valor cheio todo mês. Eram a
  // mesma coisa no código, e lançar uma assinatura mensal de R$ 113,48 "em 12x"
  // virava doze cobranças de R$ 9,46.
  const recorrente = body.modo === "recorrente";
  const totalInst = (isCard || isQuinzenal) && installments > 1 ? parseInt(installments) : 1;
  // No quinzenal a entrada sai do total antes de dividir: ela é paga na hora,
  // não é uma das parcelas. Dividir o total cheio inflaria cada parcela.
  const aParcelar = isQuinzenal ? parseFloat(amount) - entrada : parseFloat(amount);
  if (isQuinzenal && aParcelar < 0)
    return NextResponse.json({ error: "A entrada é maior que o total da compra" }, { status: 400 });
  const instAmt = recorrente ? parseFloat(amount) : parseFloat((aParcelar / totalInst).toFixed(2));
  const groupId = totalInst > 1 ? randomUUID() : null;

  // dueDate vem como "YYYY-MM" → converte para dia 10
  /*
   * O cartão pede o MÊS da fatura; o quinzenal pede a DATA da primeira
   * parcela. Um "YYYY-MM" aqui viraria sempre dia 10, e a contagem de 15 em
   * 15 dias sairia errada já na primeira.
   */
  const firstDue = isCard && dueDate ? monthToDueDate(dueDate)
    : isQuinzenal && dueDate ? dateOnly(dueDate)
    : (dueDate ? new Date(dueDate) : null);
  const temProntas = isQuinzenal && Array.isArray(body.parcelas)
    && body.parcelas.length === totalInst
    && body.parcelas.every((p: { dueDate?: string; amount?: number }) =>
         typeof p?.dueDate === "string" && p.dueDate.length === 10 && Number(p?.amount) > 0);
  if (isQuinzenal && totalInst > 1 && !firstDue && !temProntas)
    return NextResponse.json({ error: "Informe a data da 1ª parcela" }, { status: 400 });

  if (totalInst === 1) {
    const expense = await prisma.expense.create({
      data: {
        date: dateOnly(date), description: description.trim(),
        amount: parseFloat(amount), category: category || "outros",
        paymentMethod: paymentMethod || "pix",
        supplierId: supplierId || null, notes: notes || null,
        dueDate: firstDue, installments: 1, installmentNumber: 1,
      },
      include: { supplier: { select: { id: true, name: true } } },
    });
    return NextResponse.json(expense, { status: 201 });
  }

  const created = [];

  /*
   * A ENTRADA É UMA LINHA PRÓPRIA, na data da compra.
   *
   * Ela já saiu do caixa no dia; embutir no total parcelado jogaria esse
   * dinheiro para o futuro e o mês da compra apareceria mais leve do que
   * foi. Fica no mesmo groupId que as parcelas, então continua sendo uma
   * compra só quando ele olhar por fornecedor.
   */
  if (isQuinzenal && entrada > 0) {
    created.push(await prisma.expense.create({
      data: {
        date: dateOnly(date),
        description: `${description.trim()} (entrada)`,
        amount: entrada, category: category || "outros",
        paymentMethod: "quinzenal",
        supplierId: supplierId || null, notes: notes || null,
        dueDate: dateOnly(date), installments: totalInst, installmentNumber: 0,
        groupId,
      },
    }));
  }

  /*
   * AS PARCELAS PODEM VIR PRONTAS, uma a uma, da tela.
   *
   * Eu tinha assumido 15 dias corridos. Os dados reais dele desmentiram:
   * 29/11, 16/12, 30/12, 13/01 — intervalos de 17, 14 e 14 dias. A primeira
   * e a última caem na grade de 15; as do meio, não. O aplicativo do
   * fornecedor tem calendário próprio, e nenhuma fórmula minha vai adivinhar
   * qual é.
   *
   * E o valor também não fecha por divisão: 4 x 254,30 dá 1017,20 numa
   * compra de 1017,22. Dois centavos que a divisão nunca produziria no lugar
   * certo. Então quem manda é o que está escrito na tela; a geração por 15
   * dias fica só como primeiro palpite para ele corrigir.
   */
  const pronta: { dueDate: string; amount: number }[] =
    Array.isArray(body.parcelas) ? body.parcelas : [];
  const usarProntas = temProntas;

  for (let i = 0; i < totalInst; i++) {
    const due = usarProntas ? dateOnly(pronta[i].dueDate)
      : isQuinzenal ? addDays(firstDue!, i * 14)
      : addMonths(firstDue!, i);
    const isLast = i === totalInst - 1;
    // Na recorrente cada mês é o valor cheio. No parcelado a última parcela
    // absorve a sobra do arredondamento, para a soma fechar com o total.
    const parcAmt = usarProntas ? Number(pronta[i].amount)
      : recorrente ? instAmt
      : isLast ? parseFloat((aParcelar - instAmt * (totalInst - 1)).toFixed(2)) : instAmt;
    created.push(await prisma.expense.create({
      data: {
        /**
         * CADA LINHA VIVE NO MÊS EM QUE É COBRADA, não no dia do lançamento.
         *
         * Era aqui que a assinatura mensal multiplicava. As doze linhas
         * nasciam todas com a MESMA `date` — o dia em que foi lançada — e só
         * o vencimento mudava. Como todo relatório soma por `date`
         * (`where: { date: { gte: startOfMonth } }` no painel, no caixa e nas
         * métricas), os doze meses caíam no mesmo mês: R$ 113 viravam
         * R$ 1.356 em novembro e R$ 0 no resto do ano.
         *
         * Vale igual para o parcelado: a fatura de 12x chega uma por mês, e
         * jogar as doze no mês da compra inflava aquele mês e esvaziava os
         * onze seguintes.
         */
        date: due,
        // A recorrente não numera: cada mês é uma cobrança inteira, não a
        // fatia de uma compra. O mês do vencimento já separa uma da outra.
        description: recorrente ? description.trim() : `${description.trim()} (${i + 1}/${totalInst})`,
        amount: parcAmt, category: category || "outros",
        paymentMethod: isQuinzenal ? "quinzenal" : "cartao_credito",
        supplierId: supplierId || null, notes: notes || null,
        dueDate: due,
        installments: recorrente ? 1 : totalInst,
        installmentNumber: recorrente ? 1 : i + 1,
        groupId,
      },
    }));
  }
  return NextResponse.json(created, { status: 201 });
}
