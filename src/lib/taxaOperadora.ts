import { prisma } from "@/lib/prisma";

/**
 * A taxa que a operadora fica, registrada como custo da loja.
 *
 * O QUE ACONTECE NA VENDA. A cliente paga R$ 159,80 no link; caem R$ 150,00.
 * O pedido está quitado — a cliente não deve nada — e os R$ 9,80 são custo
 * da loja, não desconto dado. Sem lançar, o lucro aparece R$ 9,80 maior do
 * que foi, em toda venda no link, todo mês.
 *
 * POR QUE AQUI E NÃO NA TELA. Isto morava no navegador: depois de salvar o
 * pagamento, a tela fazia uma SEGUNDA chamada para criar a despesa, com
 * `.catch(() => {})` no fim. Quer dizer: se a segunda falhasse, o pedido
 * ficava pago, a taxa não era lançada e nada avisava. E só a tela de pedidos
 * fazia isso — pelo Caderno, pela API ou por uma importação, a taxa nunca
 * existia. Aqui é no servidor, no mesmo caminho que marca o pagamento.
 *
 * É IDEMPOTENTE, e isso importa mais do que parece: ele reabre o pedido e
 * salva de novo o tempo todo. A despesa é procurada pela descrição, que
 * carrega o número do pedido; salvar duas vezes corrige o valor em vez de
 * lançar a taxa duas vezes. Corrigir o recebido para o valor cheio apaga a
 * despesa, porque aí não houve taxa nenhuma.
 */

/** Formas em que a operadora desconta antes de repassar. */
export const FORMAS_COM_TAXA = new Set(["link", "cartao"]);

const centavos = (n: number) => Math.round(n * 100) / 100;

export function descricaoDaTaxa(orderId: string): string {
  return `Taxa operadora - Pedido #${orderId.slice(-8).toUpperCase()}`;
}

export async function sincronizarTaxaDaOperadora(orderId: string): Promise<number> {
  const pedido = await prisma.order.findUnique({
    where: { id: orderId },
    select: { id: true, total: true, amountPaid: true, paymentMethod: true, paymentStatus: true, status: true },
  });
  if (!pedido) return 0;

  const descricao = descricaoDaTaxa(pedido.id);
  const existente = await prisma.expense.findFirst({ where: { description: descricao } });

  /*
   * Só há taxa quando o pedido está QUITADO e entrou menos do que o total.
   * Pedido parcial não: ali a diferença é o que a cliente ainda deve, e
   * lançar como taxa transformaria dívida em custo.
   */
  const temTaxa =
    pedido.status !== "cancelled" &&
    pedido.paymentStatus === "paid" &&
    FORMAS_COM_TAXA.has(pedido.paymentMethod) &&
    pedido.amountPaid > 0 &&
    pedido.amountPaid < pedido.total;

  const valor = temTaxa ? centavos(pedido.total - pedido.amountPaid) : 0;

  if (valor < 0.01) {
    if (existente) await prisma.expense.delete({ where: { id: existente.id } });
    return 0;
  }

  const dados = {
    description: descricao,
    amount: valor,
    category: "taxa_operadora",
    paymentMethod: pedido.paymentMethod,
    notes: `Venda de ${pedido.total.toFixed(2)}, recebido ${pedido.amountPaid.toFixed(2)}.`,
  };

  if (existente) {
    await prisma.expense.update({ where: { id: existente.id }, data: dados });
  } else {
    await prisma.expense.create({ data: { ...dados, date: new Date() } });
  }
  return valor;
}
