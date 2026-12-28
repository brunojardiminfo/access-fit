import { prisma } from "@/lib/prisma";

/**
 * A peça que sai da loja sem ser vendida.
 *
 * SÃO DOIS CASOS REAIS, e nenhum dos dois cabia no sistema:
 *
 *   parceria — a peça que vai para a influencer divulgar;
 *   modelo   — a peça que a dona usa no treino para as meninas verem.
 *
 * Antes só havia "lançar como venda" ou "não lançar". Lançar como venda
 * inflava o faturamento e ainda gerava comissão sobre dinheiro que não
 * entrou. Não lançar deixava a peça no estoque para sempre: a vitrine
 * oferecia uma peça que não existe mais na prateleira.
 *
 * É PEDIDO, E NÃO UMA TABELA NOVA, de propósito. O pedido já sabe escolher
 * peça com cor e tamanho, dar baixa no estoque, guardar o custo do dia e
 * aparecer no histórico da pessoa. Uma tabela paralela teria que aprender
 * tudo isso de novo — e discordaria da primeira no dia em que uma das duas
 * mudasse. O que muda é só o status: `SO_VENDA` já é o lugar único que diz
 * o que conta como venda, e o brinde fica de fora por lá.
 *
 * O CUSTO VIRA DESPESA. A peça dada não é receita zero e pronto: ela custou
 * dinheiro à loja. Sem lançar, o mês parece mais lucrativo do que foi, e
 * divulgação — que é o que isto é — fica parecendo de graça.
 */

export { MOTIVOS_DE_BRINDE, ehMotivoValido, rotuloDoMotivo } from "@/lib/brinde/motivos";
import { rotuloDoMotivo } from "@/lib/brinde/motivos";
export type { MotivoDeBrinde } from "@/lib/brinde/motivos";

/** A categoria da despesa. Divulgação é marketing; cortesia também sai do bolso. */
const CATEGORIA = "marketing";

const centavos = (n: number) => Math.round(n * 100) / 100;

export function descricaoDoCusto(orderId: string): string {
  return `Peças cedidas - Pedido #${orderId.slice(-8).toUpperCase()}`;
}

/**
 * Lança (ou corrige) o custo das peças cedidas como despesa.
 *
 * É IDEMPOTENTE pelo mesmo motivo da taxa da operadora: o pedido é reaberto
 * e salvo várias vezes, e lançar de novo dobraria a despesa. A linha é
 * procurada pela descrição, que carrega o número do pedido.
 *
 * PEÇA SEM CUSTO CADASTRADO NÃO INVENTA NÚMERO. Ela entra como zero e o
 * total devolvido diz quantos itens ficaram de fora, para a tela poder
 * avisar em vez de mostrar uma despesa menor do que a verdade.
 */
export async function sincronizarCustoDoBrinde(orderId: string): Promise<{ custo: number; semCusto: number }> {
  const pedido = await prisma.order.findUnique({
    where: { id: orderId },
    select: {
      id: true, status: true, createdAt: true, brindeMotivo: true,
      user: { select: { name: true, email: true } },
      items: { select: { quantity: true, costPrice: true } },
    },
  });
  if (!pedido) return { custo: 0, semCusto: 0 };

  const descricao = descricaoDoCusto(pedido.id);
  const existente = await prisma.expense.findFirst({ where: { description: descricao } });

  if (pedido.status !== "brinde") {
    if (existente) await prisma.expense.delete({ where: { id: existente.id } });
    return { custo: 0, semCusto: 0 };
  }

  let custo = 0, semCusto = 0;
  for (const it of pedido.items) {
    if (it.costPrice == null) { semCusto += it.quantity; continue; }
    custo += it.costPrice * it.quantity;
  }
  custo = centavos(custo);

  if (custo < 0.01) {
    if (existente) await prisma.expense.delete({ where: { id: existente.id } });
    return { custo: 0, semCusto };
  }

  const quem = pedido.user?.name || pedido.user?.email || "sem nome";
  const dados = {
    description: descricao,
    amount: custo,
    category: CATEGORIA,
    paymentMethod: "brinde",
    notes: `${rotuloDoMotivo(pedido.brindeMotivo)} — ${quem}. ${pedido.items.length} item(ns) ao custo.`,
  };

  if (existente) await prisma.expense.update({ where: { id: existente.id }, data: dados });
  else await prisma.expense.create({ data: { ...dados, date: pedido.createdAt } });

  return { custo, semCusto };
}
