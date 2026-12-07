/**
 * As etapas do funil e o formato do cartão — SEM TOCAR O BANCO.
 *
 * Este arquivo existe separado de funil.ts por um motivo só: a tela do
 * kanban é um componente de cliente e precisa da lista de etapas. Se ela
 * importasse de funil.ts, que importa o prisma, o Turbopack arrastaria o
 * servidor inteiro para dentro do bundle do navegador e o build quebraria —
 * exatamente o que aconteceu com valePresente.ts quando ele tinha prisma
 * dentro.
 */
export const ETAPAS = [
  { id: "chamar",      nome: "Chamar",      cor: "#b8891a" },
  { id: "conversando", nome: "Conversando", cor: "#2f6fb3" },
  { id: "proposta",    nome: "Proposta",    cor: "#7a4fb3" },
  { id: "fechou",      nome: "Fechou",      cor: "#1f8a3a" },
  { id: "perdeu",      nome: "Perdeu",      cor: "#9a8060" },
] as const;

export type Etapa = (typeof ETAPAS)[number]["id"];
export const ehEtapa = (v: unknown): v is Etapa =>
  typeof v === "string" && ETAPAS.some(e => e.id === v);

export type CartaoDoFunil = {
  id: string; etapa: string; kind: string; title: string; detail: string;
  valor: number; nome: string | null; telefone: string | null;
  userId: string | null; desde: string; veioDe: string | null;
};
