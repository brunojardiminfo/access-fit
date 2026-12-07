import { prisma } from "@/lib/prisma";
import { ETAPAS, type Etapa, type CartaoDoFunil } from "./etapas";

/**
 * O funil: as mesmas tarefas da fila, olhadas por etapa.
 *
 * NÃO É OUTRO BANCO DE DADOS. Fila e funil respondem duas perguntas sobre a
 * mesma conversa — "o que eu faço hoje" e "em que pé isso está". Se fossem
 * dois registros, a mesma cliente apareceria nas duas telas com estados
 * diferentes, e a errada seria justamente a que ele abrisse.
 *
 * As etapas e o tipo do cartão moram em etapas.ts, que não toca o banco: a
 * tela do kanban é cliente e precisa deles sem arrastar o prisma junto.
 */

/**
 * FECHADAS E PERDIDAS SÓ DOS ÚLTIMOS 30 DIAS.
 *
 * Essas duas colunas só crescem. Sem corte, em três meses o kanban abre com
 * mil cartões mortos e o que importa — chamar, conversando — fica embaixo
 * deles. O histórico completo continua no cliente, não some.
 */
const DIAS_DE_FECHADAS = 30;

/** A origem gravada no meta, sem deixar JSON torto derrubar a tela. */
function leuOrigem(meta: string): string | null {
  try {
    const v = (JSON.parse(meta || "{}") as { veioDe?: string }).veioDe;
    return v && v !== "direto" ? v : null;
  } catch {
    return null;
  }
}

export async function funil(): Promise<Record<string, CartaoDoFunil[]>> {
  const corte = new Date(Date.now() - DIAS_DE_FECHADAS * 86400000);

  const tarefas = await prisma.crmTask.findMany({
    where: {
      OR: [
        { etapa: { in: ["chamar", "conversando", "proposta"] }, status: { not: "descartada" } },
        { etapa: { in: ["fechou", "perdeu"] }, updatedAt: { gte: corte } },
      ],
    },
    orderBy: [{ priority: "desc" }, { updatedAt: "desc" }],
    take: 400,
    include: { user: { select: { name: true, phone: true } } },
  });

  const por: Record<string, CartaoDoFunil[]> = {};
  for (const e of ETAPAS) por[e.id] = [];
  for (const t of tarefas) {
    (por[t.etapa] ||= []).push({
      id: t.id, etapa: t.etapa, kind: t.kind, title: t.title, detail: t.detail,
      valor: t.valueAtStake, nome: t.user?.name ?? null, telefone: t.user?.phone ?? null,
      userId: t.userId, desde: (t.etapaEm ?? t.createdAt).toISOString(),
      veioDe: leuOrigem(t.meta),
    });
  }
  return por;
}

/**
 * Move um cartão de coluna.
 *
 * Mover para "fechou" ou "perdeu" também FECHA a tarefa na fila do dia. Sem
 * isso ele arrasta o cartão para Fechou e no dia seguinte a fila manda
 * cobrar a mesma pessoa de novo — e aí ele para de confiar nas duas telas.
 */
export async function moverCartao(id: string, etapa: Etapa) {
  const encerra = etapa === "fechou" || etapa === "perdeu";
  return prisma.crmTask.update({
    where: { id },
    data: {
      etapa,
      etapaEm: new Date(),
      ...(encerra
        ? { status: etapa === "fechou" ? "feita" : "descartada", doneAt: new Date() }
        : { status: "aberta", doneAt: null }),
    },
  });
}
