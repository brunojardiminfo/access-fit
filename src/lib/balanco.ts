import { SO_VENDA } from "@/lib/financeiro";
import { prisma } from "@/lib/prisma";

/**
 * O balanço do ano, num lugar só.
 *
 * VENDIDO E RECEBIDO SÃO DUAS LINHAS, NUNCA UMA. Foi o erro que já custou
 * caro aqui uma vez: a venda do link de pagamento aparecia como dinheiro em
 * caixa no mês da venda, e o dinheiro só chegava 31 dias depois. Num balanço
 * de ano inteiro misturar os dois dá um lucro que não existe no extrato.
 * Vendido mede o quanto a loja vendeu; recebido mede o quanto entrou.
 *
 * O CMV SÓ VALE O QUE TEM CUSTO CADASTRADO. Peça sem custo entra na receita
 * e não entra no custo, o que infla a margem. Por isso o balanço devolve
 * quantos itens ficaram de fora — número de margem sem essa ressalva é
 * número que engana quem confia nele.
 */

export type MesDoAno = {
  mes: number;            // 1..12
  vendido: number;        // pedidos do mês (menos cancelados)
  recebido: number;       // dinheiro que entrou no mês
  despesas: number;       // tudo que saiu, pela data da despesa
  pedidos: number;
};

export type FatiaDoBalanco = { nome: string; valor: number };

export type Balanco = {
  ano: number;
  meses: MesDoAno[];
  vendido: number;
  recebido: number;
  despesas: number;
  cmv: number;
  itensSemCusto: number;
  itensTotal: number;
  pedidos: number;
  clientes: number;
  ticket: number;
  porCategoria: FatiaDoBalanco[];
  porFornecedor: FatiaDoBalanco[];
  topPecas: FatiaDoBalanco[];
  primeiroPedido: Date | null;
};

const z = () => Array.from({ length: 12 }, (_, i) => ({
  mes: i + 1, vendido: 0, recebido: 0, despesas: 0, pedidos: 0,
}));

/** O mês no fuso de Brasília: o servidor roda em UTC e vira o dia às 21h. */
const mesDe = (d: Date) => new Date(d.getTime() - 3 * 3600000).getUTCMonth();

export async function balancoDoAno(ano: number): Promise<Balanco> {
  const inicio = new Date(Date.UTC(ano, 0, 1, 3, 0, 0));
  const fim = new Date(Date.UTC(ano + 1, 0, 1, 2, 59, 59));

  const [pedidos, pagamentos, despesas, primeiro] = await Promise.all([
    prisma.order.findMany({
      where: { createdAt: { gte: inicio, lte: fim }, ...SO_VENDA },
      select: {
        id: true, total: true, createdAt: true, userId: true,
        items: { select: { quantity: true, price: true, product: { select: { name: true, costPrice: true } } } },
      },
    }),
    prisma.payment.findMany({
      where: { receivedAt: { gte: inicio, lte: fim } },
      select: { amount: true, receivedAt: true },
    }),
    prisma.expense.findMany({
      where: { date: { gte: inicio, lte: fim } },
      select: { amount: true, date: true, category: true, supplier: { select: { name: true } } },
    }),
    prisma.order.findFirst({ where: SO_VENDA, orderBy: { createdAt: "asc" }, select: { createdAt: true } }),
  ]);

  const meses = z();
  const clientes = new Set<string>();
  let cmv = 0, itensSemCusto = 0, itensTotal = 0;
  const pecas = new Map<string, number>();

  for (const p of pedidos) {
    const m = meses[mesDe(p.createdAt)];
    m.vendido += p.total;
    m.pedidos += 1;
    if (p.userId) clientes.add(p.userId);
    for (const it of p.items) {
      itensTotal += it.quantity;
      if (it.product?.costPrice != null) cmv += it.product.costPrice * it.quantity;
      else itensSemCusto += it.quantity;
      const nome = it.product?.name?.trim() || "Sem nome";
      pecas.set(nome, (pecas.get(nome) || 0) + it.price * it.quantity);
    }
  }
  for (const p of pagamentos) meses[mesDe(p.receivedAt)].recebido += p.amount;

  const porCategoria = new Map<string, number>();
  const porFornecedor = new Map<string, number>();
  for (const d of despesas) {
    meses[mesDe(d.date)].despesas += d.amount;
    porCategoria.set(d.category, (porCategoria.get(d.category) || 0) + d.amount);
    if (d.supplier?.name) porFornecedor.set(d.supplier.name, (porFornecedor.get(d.supplier.name) || 0) + d.amount);
  }

  const ordena = (m: Map<string, number>, n: number): FatiaDoBalanco[] =>
    [...m.entries()].map(([nome, valor]) => ({ nome, valor }))
      .sort((a, b) => b.valor - a.valor).slice(0, n);

  const vendido = meses.reduce((s, m) => s + m.vendido, 0);
  const totalPedidos = meses.reduce((s, m) => s + m.pedidos, 0);

  return {
    ano, meses,
    vendido,
    recebido: meses.reduce((s, m) => s + m.recebido, 0),
    despesas: meses.reduce((s, m) => s + m.despesas, 0),
    cmv, itensSemCusto, itensTotal,
    pedidos: totalPedidos,
    clientes: clientes.size,
    ticket: totalPedidos > 0 ? vendido / totalPedidos : 0,
    porCategoria: ordena(porCategoria, 8),
    porFornecedor: ordena(porFornecedor, 6),
    topPecas: ordena(pecas, 6),
    primeiroPedido: primeiro?.createdAt ?? null,
  };
}
