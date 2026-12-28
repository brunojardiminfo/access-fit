/**
 * Quando a venda vira dinheiro na conta.
 *
 * O PROBLEMA QUE ISTO RESOLVE. O pedido gravava o recebimento com
 * `receivedAt: order.createdAt` — a data da VENDA — qualquer que fosse a
 * forma de pagamento. O Pix cai na hora, então para ele estava certo; mas a
 * venda no link, que só cai 31 dias depois, aparecia como dinheiro que entrou
 * no mês da venda. Novembro parecia ter recebido o que só chega em dezembro.
 *
 * VENDA E RECEBIMENTO SÃO DOIS NÚMEROS. "Vendi R$ 10 mil este mês" e "entrou
 * R$ 6 mil este mês" podem ser as duas coisas verdadeiras ao mesmo tempo, e
 * as telas mostram as duas lado a lado em vez de escolher uma e chamar de
 * "faturamento".
 *
 * SALDO EM CAIXA NÃO APARECE em lugar nenhum, de propósito: o dinheiro da
 * loja mora junto com o pessoal, então qualquer "saldo" que o sistema
 * calculasse seria uma ficção.
 */

/**
 * Quantos dias cada forma leva para virar dinheiro na conta.
 *
 * Está aqui, num lugar só, porque é a informação que mais muda: basta a
 * maquininha ou o gateway mudarem de prazo. Mudar o número aqui corrige todas
 * as telas de uma vez.
 */
export const PRAZO_DE_RECEBIMENTO: Record<string, number> = {
  pix: 0,
  dinheiro: 0,
  link: 31,
  cartao: 31,
  // o vale já foi pago quando foi comprado: nada entra na conta agora
  vale: 0,
  // caderno não entra aqui: o dinheiro dele chega quando a cliente paga a
  // parcela, e isso já é registrado como um pagamento com a data real.
};

/** O dia em que o dinheiro desta forma de pagamento cai. */
export function quandoEntra(metodo: string, dataDaVenda: Date): Date {
  const dias = PRAZO_DE_RECEBIMENTO[metodo] ?? 0;
  if (dias === 0) return dataDaVenda;
  const d = new Date(dataDaVenda);
  d.setUTCDate(d.getUTCDate() + dias);
  return d;
}

/**
 * O dia em que cai o dinheiro de um pagamento registrado AGORA.
 *
 * Todo lugar que registra um recebimento usa isto. Era a falha: só a criação
 * do pedido aplicava o prazo. Quem marcasse o link como pago editando o pedido,
 * quitando uma parcela ou acertando o caderno gravava a data de hoje — e a
 * venda no link voltava a aparecer no mês errado por outra porta.
 */
export function entradaAgora(metodo: string): Date {
  return quandoEntra(metodo, new Date());
}

/** Formas cujo dinheiro não cai no mesmo dia da venda. */
export function temPrazo(metodo: string): boolean {
  return (PRAZO_DE_RECEBIMENTO[metodo] ?? 0) > 0;
}

export const ROTULO_FORMA: Record<string, string> = {
  pix: "Pix", dinheiro: "Dinheiro", link: "Link de pagamento",
  cartao: "Cartão", caderno: "Caderno", credito: "Crédito da cliente",
  vale: "Vale-presente",
};

/** Primeiro instante do mês, no fuso de Brasília. */
export function inicioDoMes(ano: number, mes: number): Date {
  return new Date(Date.UTC(ano, mes, 1, 3, 0, 0));
}

/** Primeiro instante do mês seguinte — o limite superior, exclusivo. */
export function fimDoMes(ano: number, mes: number): Date {
  return inicioDoMes(mes === 11 ? ano + 1 : ano, mes === 11 ? 0 : mes + 1);
}

/** "2026-11" → { ano, mes } com mes de 0 a 11, como o JavaScript conta. */
export function lerMes(ym: string): { ano: number; mes: number } {
  const [a, m] = ym.split("-").map(Number);
  return { ano: a, mes: m - 1 };
}

export function nomeDoMes(ano: number, mes: number): string {
  return new Date(Date.UTC(ano, mes, 15)).toLocaleDateString("pt-BR", {
    month: "long", year: "numeric", timeZone: "UTC",
  });
}

export type Entrada = { amount: number; paymentMethod: string };

/**
 * Formas que NÃO são dinheiro novo na conta.
 *
 * Dois casos, pelo mesmo motivo: a venda aconteceu e está no faturamento, mas
 * o dinheiro não entra agora.
 *
 * CRÉDITO DA CLIENTE: entrou meses atrás, na compra que o gerou — ou nunca
 * entrou, quando é cashback de indicação, em que a loja deu o crédito.
 *
 * VALE-PRESENTE: entrou no dia em que alguém comprou o vale. Contar de novo
 * quando ela gasta somaria o mesmo Pix duas vezes, em dois meses diferentes.
 */
const NAO_E_DINHEIRO = new Set(["credito", "vale"]);

/**
 * O que entrou no mês, somado e separado por forma.
 *
 * A LISTA SÓ MOSTRA O QUE ENTROU DE VERDADE. Antes o crédito ficava fora do
 * total mas aparecia entre as barras de "como entrou" — e aí a soma das linhas
 * não fechava com o total, o que faz quem lê desconfiar do número certo. Agora
 * o crédito sai da lista e vira uma nota à parte, dizendo o que é.
 */
export function somarEntradas(entradas: Entrada[]) {
  const porForma = new Map<string, number>();
  const fora = new Map<string, number>();
  let total = 0;
  for (const e of entradas) {
    const onde = NAO_E_DINHEIRO.has(e.paymentMethod) ? fora : porForma;
    onde.set(e.paymentMethod, arredonda((onde.get(e.paymentMethod) || 0) + e.amount));
    if (!NAO_E_DINHEIRO.has(e.paymentMethod)) total += e.amount;
  }
  const lista = (m: Map<string, number>) => [...m.entries()]
    .map(([forma, valor]) => ({ forma, rotulo: ROTULO_FORMA[forma] || forma, valor }))
    .sort((a, b) => b.valor - a.valor);

  return {
    total: arredonda(total),
    porForma: lista(porForma),
    naoEntrou: lista(fora),
  };
}

/** Esta forma de pagamento põe dinheiro na conta? */
export function eDinheiroNaConta(metodo: string): boolean {
  return !NAO_E_DINHEIRO.has(metodo);
}

function arredonda(v: number) {
  return Math.round(v * 100) / 100;
}

/**
 * Os status que NÃO são venda.
 *
 * `cancelled` é óbvio. `try-on` é a Home Try-On: a peça saiu para a cliente
 * experimentar em casa e volta se ela não quiser. Enquanto está assim, não há
 * venda — há uma peça emprestada. Contar como venda infla o mês e, pior,
 * infla o "em aberto", porque a cliente não deve nada: ela está provando.
 *
 * `brinde` é a peça que saiu sem ser vendida: a que vai para a parceira
 * divulgar, ou a que a dona usa no treino para as meninas verem. Ela sai do
 * estoque mas não entra em faturamento nenhum — e, contada como venda,
 * geraria até comissão sobre dinheiro que não entrou.
 *
 * O CRM já pensava assim (`notIn: ["cancelled", "try-on"]` em tarefas.ts) e o
 * financeiro não, então as duas telas discordavam sobre o que é uma venda.
 * Esta constante existe para não haver duas respostas.
 */
export const NAO_E_VENDA = ["cancelled", "try-on", "brinde"];

/** O filtro de pedido que conta como venda, para usar no `where` do Prisma. */
export const SO_VENDA = { status: { notIn: NAO_E_VENDA } };

/**
 * O que ainda falta receber de um pedido.
 *
 * O PEDIDO QUITADO DEVE ZERO, mesmo quando `amountPaid` é menor que o total.
 * Acontece toda vez que a venda sai no link: a operadora fica com a taxa, a
 * cliente pagou tudo e o pedido é marcado como `paid` com o líquido no
 * `amountPaid`. A conta crua `total - amountPaid` transformava a taxa da
 * operadora numa dívida da cliente — era isso que fazia um pedido de R$ 159,80
 * já pago aparecer com "R$ 9,80 em aberto" na lista do mês.
 */
export function saldoEmAberto(pedido: { total: number; amountPaid: number; paymentStatus: string }): number {
  if (pedido.paymentStatus === "paid") return 0;
  return Math.max(0, Math.round((pedido.total - pedido.amountPaid) * 100) / 100);
}
