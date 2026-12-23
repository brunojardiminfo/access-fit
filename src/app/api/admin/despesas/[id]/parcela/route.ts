export const dynamic = "force-dynamic";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

/*
 * EDITA UMA PARCELA SOZINHA — e só ela.
 *
 * POR QUE NÃO USAR O PUT QUE JÁ EXISTE. Aquele endpoint trata a despesa
 * como "a compra inteira": ele apaga TODAS as linhas do mesmo groupId e
 * recria a série do zero, com espaçamento mensal. Para o cartão faz
 * sentido. Para consertar uma parcela que veio com valor ou data errada,
 * seria um desastre: ajustar a terceira parcela apagaria as outras três e
 * devolveria datas que ninguém pediu — e o estrago só apareceria depois,
 * ao conferir com o extrato do fornecedor.
 *
 * Então aqui o escopo é uma linha. Os irmãos do mesmo grupo não são lidos,
 * não são tocados e não são recalculados.
 *
 * A DATA ACOMPANHA O VENCIMENTO. A regra da casa é que a parcela some no
 * mês em que é cobrada (ver /api/admin/despesas/alinhar). Se mudasse só o
 * vencimento, a linha continuaria pesando no mês antigo e o painel abriria
 * pedindo "corrigir os meses".
 */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session || (session.user as { role?: string })?.role !== "admin")
    return NextResponse.json({ error: "Não autorizado" }, { status: 401 });

  const { id } = await params;
  const body = await req.json().catch(() => ({}));

  const atual = await prisma.expense.findUnique({ where: { id }, select: { id: true } });
  if (!atual) return NextResponse.json({ error: "Parcela não encontrada" }, { status: 404 });

  const dados: { dueDate?: Date; date?: Date; amount?: number; description?: string; paidAt?: Date | null } = {};

  if (typeof body.dueDate === "string" && body.dueDate.length === 10) {
    const d = new Date(body.dueDate + "T12:00:00.000Z");
    if (isNaN(d.getTime())) return NextResponse.json({ error: "Data inválida" }, { status: 400 });
    dados.dueDate = d;
    dados.date = d;
  }

  if (body.amount !== undefined) {
    const v = Number(body.amount);
    if (!isFinite(v) || v <= 0)
      return NextResponse.json({ error: "O valor precisa ser maior que zero" }, { status: 400 });
    dados.amount = Math.round(v * 100) / 100;
  }

  if (typeof body.description === "string" && body.description.trim())
    dados.description = body.description.trim();

  /*
   * MARCAR COMO PAGA NÃO APAGA A LINHA. O gasto aconteceu e precisa continuar
   * somando nos relatórios do mês; o que muda é só deixar de ser cobrança
   * futura. Desmarcar devolve ao estado anterior, porque o clique errado tem
   * que ter volta.
   */
  if (body.paid === true) dados.paidAt = new Date();
  if (body.paid === false) dados.paidAt = null;

  if (Object.keys(dados).length === 0)
    return NextResponse.json({ error: "Nada para alterar" }, { status: 400 });

  const parcela = await prisma.expense.update({
    where: { id },
    data: dados,
    include: { supplier: { select: { id: true, name: true } } },
  });

  return NextResponse.json(parcela);
}
