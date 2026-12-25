export const dynamic = "force-dynamic";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

/**
 * Marca de uma vez as contas antigas que já foram pagas.
 *
 * POR QUE EXISTE. O campo "pago" das parcelas nasceu agora. Antes dele, toda
 * linha com vencimento contava como em aberto para sempre — então, no dia em
 * que ele entrou, um ano inteiro de parcelas já quitadas apareceu como
 * dívida: o "a pagar" da tela inicial e o total da fatura ficaram inflados
 * com contas pagas há meses. Marcar uma a uma seriam dezenas de cliques.
 *
 * SÓ LINHA COM VENCIMENTO. Despesa à vista não tem vencimento nem o que
 * quitar: ela já saiu do caixa no dia em que foi lançada.
 *
 * SÓ PARA TRÁS, E SÓ O QUE AINDA ESTÁ EM ABERTO. Nada que já esteja marcado
 * é tocado, então a data do pagamento registrada antes não é reescrita.
 *
 * O GET NÃO ALTERA NADA: é a prévia. Marcar em massa é difícil de desfazer,
 * então a tela mostra quantas linhas e quanto dinheiro ANTES de confirmar —
 * um dia errado no campo da data seria meio ano de contas marcado sem querer.
 */

function limite(param: string | null): Date | null {
  if (!param || !/^\d{4}-\d{2}-\d{2}$/.test(param)) return null;
  // o dia inteiro conta: vencimento no próprio 01/12 entra
  const d = new Date(param + "T23:59:59.999Z");
  return isNaN(d.getTime()) ? null : d;
}

async function alvos(ate: Date) {
  return prisma.expense.findMany({
    where: { paidAt: null, dueDate: { not: null, lte: ate } },
    select: {
      id: true, description: true, amount: true, dueDate: true,
      supplier: { select: { name: true } },
    },
    orderBy: { dueDate: "asc" },
  });
}

export async function GET(req: Request) {
  const session = await auth();
  if (!session || (session.user as { role?: string })?.role !== "admin")
    return NextResponse.json({ error: "Não autorizado" }, { status: 401 });

  const ate = limite(new URL(req.url).searchParams.get("ate"));
  if (!ate) return NextResponse.json({ error: "Informe a data no formato AAAA-MM-DD" }, { status: 400 });

  const lista = await alvos(ate);
  return NextResponse.json({
    quantas: lista.length,
    total: Math.round(lista.reduce((s, e) => s + e.amount, 0) * 100) / 100,
    exemplos: lista.slice(0, 5).map(e => ({
      descricao: e.description,
      fornecedor: e.supplier?.name ?? null,
      valor: e.amount,
      vence: e.dueDate,
    })),
  });
}

export async function POST(req: Request) {
  const session = await auth();
  if (!session || (session.user as { role?: string })?.role !== "admin")
    return NextResponse.json({ error: "Não autorizado" }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  const ate = limite(typeof body.ate === "string" ? body.ate : null);
  if (!ate) return NextResponse.json({ error: "Informe a data no formato AAAA-MM-DD" }, { status: 400 });

  const agora = new Date();
  const r = await prisma.expense.updateMany({
    where: { paidAt: null, dueDate: { not: null, lte: ate } },
    data: { paidAt: agora },
  });

  return NextResponse.json({ marcadas: r.count });
}
