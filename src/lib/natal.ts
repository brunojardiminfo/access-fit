/**
 * O Natal da loja, num lugar só — como a Black November foi.
 *
 * ANÚNCIO, NÃO PREÇO. Esta data não mexe em valor nenhum: ela decide se a
 * faixa e o tema aparecem. Desconto continua sendo marca peça a peça no SALE,
 * e misturar as duas coisas foi exatamente o que deixou a loja de dezembro
 * dando 31% de desconto em média sem nada anunciando.
 *
 * SOME SOZINHA. Dia 26 o tema desaparece sem ninguém lembrar dele. Decoração
 * de Natal esquecida no ar em janeiro diz "ninguém cuida desta loja" mais alto
 * do que qualquer coisa que a loja escreva sobre si mesma.
 */

const INICIO = new Date("2026-12-01T00:00:00-03:00");
const FIM = new Date("2026-12-25T23:59:59-03:00");

export const PERIODO = "até 25 de dezembro";

export function natalAtivo(agora: Date = new Date()): boolean {
  return agora >= INICIO && agora <= FIM;
}

/**
 * Quantos dias faltam para o Natal, contando hoje. No dia 25 vale 1.
 *
 * Contado no fuso de Brasília, não no do servidor: o servidor roda em UTC e
 * entre 21h e meia-noite em Porto Alegre ele já virou o dia — sem isso a
 * faixa diria "é hoje" numa noite em que ainda falta um dia.
 */
export function diasParaONatal(agora: Date = new Date()): number {
  const emPOA = (d: Date) =>
    new Date(d.toLocaleString("en-US", { timeZone: "America/Sao_Paulo" }));
  const hoje = emPOA(agora);
  const fim = emPOA(FIM);
  hoje.setHours(0, 0, 0, 0);
  fim.setHours(0, 0, 0, 0);
  return Math.max(0, Math.round((fim.getTime() - hoje.getTime()) / 86400000) + 1);
}

/** O que a faixa diz sobre o tempo. Só vira contagem quando aperta de verdade. */
export function chamadaDoNatal(agora: Date = new Date()): string {
  const d = diasParaONatal(agora);
  if (d <= 1) return "é hoje";
  if (d <= 7) return `faltam ${d} dias`;
  return PERIODO;
}

/**
 * As cores do Natal, num lugar só.
 *
 * Elas existem aqui e não espalhadas pelas telas porque o mesmo vermelho tem
 * que ser o mesmo vermelho na faixa, na home e no voucher: três vermelhos
 * parecidos e diferentes leem como três campanhas diferentes.
 */
export const CORES = {
  vinho: "#7a1020",
  vermelho: "#b3202f",
  vermelhoClaro: "#d94452",
  verde: "#1f5c3a",
  verdeEscuro: "#123a25",
  ouro: "#e8c766",
  creme: "#f6f1e6",
} as const;
