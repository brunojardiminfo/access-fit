/**
 * Os motivos de uma peça sair sem venda — e NADA MAIS neste arquivo.
 *
 * POR QUE SEPARADO. A tela de novo pedido é client component e precisa desta
 * lista para desenhar os botões. Se ela importasse de `@/lib/brindes`, que
 * fala com o banco, o Prisma seria arrastado para o pacote do navegador e o
 * build quebraria. Já aconteceu três vezes neste projeto — com
 * `valePresente.ts`, com `crm/funil.ts` e agora aqui. Parte pura mora
 * sozinha; o que toca o banco fica do outro lado.
 */

export const MOTIVOS_DE_BRINDE = [
  { valor: "parceria", rotulo: "Parceria / divulgação", descricao: "Peça enviada para parceira divulgar" },
  { valor: "modelo", rotulo: "Uso como modelo", descricao: "Peça usada pela loja para mostrar vestida" },
  { valor: "cortesia", rotulo: "Cortesia para cliente", descricao: "Presente, brinde ou acerto" },
] as const;

export type MotivoDeBrinde = typeof MOTIVOS_DE_BRINDE[number]["valor"];

const VALIDOS = new Set(MOTIVOS_DE_BRINDE.map(m => m.valor as string));

export function ehMotivoValido(v: unknown): v is MotivoDeBrinde {
  return typeof v === "string" && VALIDOS.has(v);
}

export function rotuloDoMotivo(v: string | null | undefined): string {
  return MOTIVOS_DE_BRINDE.find(m => m.valor === v)?.rotulo || "Brinde";
}
