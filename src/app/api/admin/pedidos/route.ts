export const dynamic = 'force-dynamic';
// v2
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { decrementProductStock, consomeEstoque } from "@/lib/stock";
import { montarItemDoPedido } from "@/lib/itensDoPedido";
import { quandoEntra } from "@/lib/financeiro";
import { ehMotivoValido, sincronizarCustoDoBrinde } from "@/lib/brindes";

export async function GET(req: Request) {
  const session = await auth();
  if (!session || (session.user as any)?.role !== "admin")
    return NextResponse.json({ error: "Não autorizado" }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const userId = searchParams.get("userId");
  const date = searchParams.get("date");
  const paymentMethod = searchParams.get("paymentMethod");

  const where: Record<string, unknown> = {};
  if (userId) where.userId = userId;
  if (paymentMethod) where.paymentMethod = paymentMethod;
  if (date) {
    const d = new Date(date);
    const start = new Date(d); start.setHours(0, 0, 0, 0);
    const end = new Date(d); end.setHours(23, 59, 59, 999);
    where.createdAt = { gte: start, lte: end };
  }

  const orders = await prisma.order.findMany({
    where,
    include: { items: true },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json(orders);
}

export async function POST(req: Request) {
  const session = await auth();
  if (!session || (session.user as any)?.role !== "admin")
    return NextResponse.json({ error: "Não autorizado" }, { status: 401 });

  const body = await req.json();
  const { userId, newCustomer, items, paymentMethod, paymentStatus, amountPaid, notes, createdAt, dueDate, installments, discount, couponCode } = body;

  /*
   * PEÇA CEDIDA NÃO TEM DINHEIRO ENVOLVIDO.
   *
   * A loja não recebe nada, então o total é zero e nada fica em aberto —
   * senão a peça dada para a parceira apareceria na cobrança dela. O valor
   * de tabela das peças fica guardado como desconto, que é o jeito de saber
   * depois quanto a loja deu em peças sem inventar um campo novo.
   */
  const ehBrinde = body.status === "brinde";
  if (ehBrinde && !ehMotivoValido(body.brindeMotivo))
    return NextResponse.json({ error: "Escolha o motivo da peça cedida" }, { status: 400 });

  let customerId = userId;

  if (newCustomer?.name) {
    const email = newCustomer.email || `${newCustomer.name.toLowerCase().replace(/\s+/g, ".")}.${Date.now()}@cliente.accessfit.com.br`;
    const existing = await prisma.user.findFirst({ where: { email } });
    if (existing) {
      customerId = existing.id;
    } else {
      const user = await prisma.user.create({
        data: { name: newCustomer.name, email, phone: newCustomer.phone || null, role: "customer" },
      });
      customerId = user.id;
    }
  }

  if (!customerId) return NextResponse.json({ error: "Cliente obrigatório" }, { status: 400 });
  if (!items?.length) return NextResponse.json({ error: "Adicione ao menos um item" }, { status: 400 });

  // "Venda Manual" só é necessário como fallback se algum item não tiver productId
  const needsFallback = items.some((i: any) => !i.productId);
  let fallbackProductId: string | null = null;
  if (needsFallback) {
    const vendaManual = await prisma.product.findFirst({ where: { name: "Venda Manual" } });
    if (!vendaManual) return NextResponse.json({ error: "Selecione um produto do catálogo ou cadastre 'Venda Manual'." }, { status: 400 });
    fallbackProductId = vendaManual.id;
  }

  const subtotal = items.reduce((s: number, i: any) => s + i.price * i.quantity, 0);

  /**
   * Cupom na venda feita aqui dentro.
   *
   * Antes isto só existia no site: a venda que sai pelo WhatsApp virava pedido
   * manual sem cupom, e o relatório por cupom — que soma Order.couponCode —
   * não via nada. Quem tinha cupom de parceria aparecia valendo muito menos do
   * que vendeu, justamente porque o grosso da venda não passa pelo site.
   *
   * O desconto vem do cupom, não do que a tela mandou: aceitar o número do
   * cliente deixaria o pedido dizer "cupom X" com um valor que não é o de X, e
   * o relatório da parceira passaria a mentir sem ninguém perceber.
   *
   * Cupom inválido é erro, não silêncio. Salvar o pedido ignorando o cupom
   * esconderia o problema justamente de quem precisa saber dele.
   */
  let cupomDoPedido: string | null = null;
  let descontoDoCupom: number | null = null;

  if (couponCode) {
    const cupom = await prisma.coupon.findUnique({ where: { code: String(couponCode).toUpperCase() } });
    if (!cupom) return NextResponse.json({ error: "Cupom não encontrado." }, { status: 400 });
    if (!cupom.active) return NextResponse.json({ error: `O cupom ${cupom.code} está desativado.` }, { status: 400 });
    if (cupom.expiresAt && new Date() > cupom.expiresAt)
      return NextResponse.json({ error: `O cupom ${cupom.code} está vencido.` }, { status: 400 });
    if (cupom.maxUses && cupom.usedCount >= cupom.maxUses)
      return NextResponse.json({ error: `O cupom ${cupom.code} já atingiu o limite de usos.` }, { status: 400 });

    /**
     * O mínimo é conferido AQUI, com os itens na mão.
     *
     * A tela da loja também confere, mas tela é sugestão: quem monta o pedido
     * no admin não passa por ela, e quem chama esta rota direto também não.
     * Mínimo conferido só no navegador não é mínimo.
     */
    if (cupom.minValue && subtotal < cupom.minValue) {
      const moeda = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
      return NextResponse.json({
        error: `O cupom ${cupom.code} vale a partir de ${moeda(cupom.minValue)}. Esta sacola está em ${moeda(subtotal)}.`,
      }, { status: 400 });
    }

    cupomDoPedido = cupom.code;
    descontoDoCupom = cupom.type === "fixed" || cupom.type === "valor"
      ? Math.min(cupom.discount, subtotal)
      : Math.round(((subtotal * cupom.discount) / 100) * 100) / 100;
  }

  const desconto = descontoDoCupom !== null
    ? Math.min(descontoDoCupom, subtotal)
    : Math.min(Math.max(0, Number(discount) || 0), subtotal);
  const totalComDesconto = ehBrinde ? 0 : Math.round((subtotal - desconto) * 100) / 100;
  const descontoFinal = ehBrinde ? subtotal : desconto;
  const paid = ehBrinde ? 0 : (parseFloat(amountPaid) || 0);

  try {

    const order = await prisma.order.create({
      include: { items: true },
      data: {
        userId: customerId,
        status: body.status || "delivered",
        paymentMethod: ehBrinde ? "brinde" : (paymentMethod || "pix"),
        paymentStatus: ehBrinde ? "paid" : (paymentStatus || "paid"),
        brindeMotivo: ehBrinde ? body.brindeMotivo : null,
        amountPaid: paid,
        total: totalComDesconto,
        subtotal,
        shipping: 0,
        discount: descontoFinal,
        couponCode: cupomDoPedido,
        notes: notes || null,
        dueDate: dueDate ? new Date(dueDate) : null,
        installmentCount: installments || 1,
        createdAt: createdAt ? new Date(createdAt) : new Date(),
        items: {
          create: await Promise.all(items.map(async (i: any) => {
            const pid = i.productId || fallbackProductId!;
            const prod = await prisma.product.findUnique({ where: { id: pid }, select: { costPrice: true } });
            return montarItemDoPedido(i, fallbackProductId, prod?.costPrice ?? null);
          })),
        },
      },
    });

    await prisma.orderStatusHistory.create({ data: { orderId: order.id, status: order.status } });

    /*
     * O custo da peça cedida vira despesa. Sem isto o mês parece mais
     * lucrativo do que foi, e divulgação fica parecendo de graça.
     */
    if (ehBrinde) await sincronizarCustoDoBrinde(order.id);

    // A baixa vem DEPOIS do pedido existir. Antes ela era a primeira coisa do
    // try: se o create falhasse — uma data inválida basta — o catch devolvia
    // erro e as peças já tinham saído do estoque, sem pedido nenhum para
    // explicar o sumiço. Medido: 2 peças perdidas por tentativa falha.
    //
    // E sai dos itens JÁ GRAVADOS, não do corpo da requisição, para a baixa e
    // a futura devolução lerem exatamente os mesmos campos.
    // Nascendo como "aguardando", a baixa acontece ao confirmar.
    if (consomeEstoque(order.status)) {
      for (const item of order.items) {
        if (item.productId === fallbackProductId) continue;  // venda avulsa não tem estoque
        await decrementProductStock(item.productId, item.quantity, item.size, item.color);
      }
    }

    if (paid > 0) {
      /**
       * O dinheiro entra quando entra, não no dia da venda.
       *
       * Gravar `receivedAt: order.createdAt` para tudo fazia a venda no link
       * — que só cai 31 dias depois — aparecer como dinheiro recebido no mês
       * da venda. Novembro mostrava o que só chega em dezembro, e o mês
       * seguinte aparecia vazio.
       *
       * Pix e dinheiro continuam caindo no mesmo dia: para eles o prazo é
       * zero e nada muda.
       */
      await prisma.payment.create({
        data: {
          orderId: order.id, amount: paid, paymentMethod: order.paymentMethod,
          receivedAt: quandoEntra(order.paymentMethod, order.createdAt),
        },
      });
    }

    // Peca de conjunto nao tem contador proprio: quem sai do estoque e o
    // conjunto, ja debitado acima. Baixar os dois tirava um conjunto inteiro
    // a mais a cada peca vendida.

    // O uso do cupom conta igual ao do site. Sem isto, um cupom com limite de
    // usos nunca se esgotaria pela venda feita aqui dentro — e o limite que a
    // parceira combinou deixaria de valer para o canal onde mais se vende.
    if (cupomDoPedido) {
      await prisma.coupon.update({
        where: { code: cupomDoPedido },
        data: { usedCount: { increment: 1 } },
      });
    }

    return NextResponse.json(order);
  } catch (e: any) {
    console.error("Erro ao criar pedido:", e);
    return NextResponse.json({ error: e?.message || "Erro interno ao criar pedido." }, { status: 500 });
  }
}
