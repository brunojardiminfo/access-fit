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

/**
 * Acrescenta UMA parcela à mesma compra.
 *
 * POR QUE PRECISA EXISTIR. Ele lançou a compra com entrada + 3 parcelas, mas
 * no aplicativo do fornecedor a entrada JÁ É a primeira das quatro — faltou
 * uma linha para o lançamento fechar com o extrato. Sem isto a saída seria
 * apagar a compra e lançar tudo de novo, perdendo as parcelas já marcadas
 * como pagas.
 *
 * A nova linha entra no MESMO groupId, então continua sendo uma compra só
 * quando ele olha por fornecedor, e o total de parcelas de todas as linhas
 * do grupo sobe junto — senão uma diria "3/4" e a outra "4/5".
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session || (session.user as { role?: string })?.role !== "admin")
    return NextResponse.json({ error: "Não autorizado" }, { status: 401 });

  const { id } = await params;
  const body = await req.json().catch(() => ({}));

  const base = await prisma.expense.findUnique({ where: { id } });
  if (!base) return NextResponse.json({ error: "Parcela não encontrada" }, { status: 404 });

  if (typeof body.dueDate !== "string" || body.dueDate.length !== 10)
    return NextResponse.json({ error: "Informe a data de vencimento" }, { status: 400 });
  const vence = new Date(body.dueDate + "T12:00:00.000Z");
  if (isNaN(vence.getTime())) return NextResponse.json({ error: "Data inválida" }, { status: 400 });

  const valor = Number(body.amount);
  if (!isFinite(valor) || valor <= 0)
    return NextResponse.json({ error: "O valor precisa ser maior que zero" }, { status: 400 });

  /*
   * Compra lançada à vista não tem grupo. Criar a segunda parcela é o que
   * transforma as duas num parcelamento, então o grupo nasce aqui e a linha
   * original entra nele.
   */
  const grupo = base.groupId || `grp-${base.id}`;

  const irmas = await prisma.expense.findMany({
    where: base.groupId ? { groupId: base.groupId } : { id: base.id },
    select: { id: true, installmentNumber: true },
  });
  // a entrada é a de número 0 e não conta como parcela
  const parcelas = irmas.filter(i => i.installmentNumber > 0).length;
  const proxima = Math.max(0, ...irmas.map(i => i.installmentNumber)) + 1;
  const novoTotal = parcelas + 1;

  /* O rótulo "(3/4)" sai da descrição e é reescrito com a contagem nova. */
  const semRotulo = base.description.replace(/\s*\(\d+\/\d+\)\s*$/, "").replace(/\s*\(entrada\)\s*$/, "").trim();

  const criada = await prisma.expense.create({
    data: {
      date: vence,
      description: `${semRotulo} (${proxima}/${novoTotal})`,
      amount: Math.round(valor * 100) / 100,
      category: base.category,
      paymentMethod: base.paymentMethod,
      supplierId: base.supplierId,
      notes: base.notes,
      dueDate: vence,
      installments: novoTotal,
      installmentNumber: proxima,
      groupId: grupo,
    },
    include: { supplier: { select: { id: true, name: true } } },
  });

  await prisma.expense.updateMany({
    where: { id: { in: irmas.map(i => i.id) } },
    data: { installments: novoTotal, groupId: grupo },
  });

  return NextResponse.json(criada, { status: 201 });
}

/**
 * Apaga SÓ esta parcela.
 *
 * O DELETE de /api/admin/despesas/[id] apaga o GRUPO INTEIRO — faz sentido
 * para "cancelar a compra", e seria um desastre ligado a um botão que diz
 * "excluir esta parcela". Por isso a exclusão de uma linha mora aqui.
 *
 * A última parcela não é apagada: uma compra sem nenhuma linha é uma compra
 * que sumiu do financeiro sem ninguém mandar apagá-la.
 */
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session || (session.user as { role?: string })?.role !== "admin")
    return NextResponse.json({ error: "Não autorizado" }, { status: 401 });

  const { id } = await params;
  const alvo = await prisma.expense.findUnique({ where: { id }, select: { id: true, groupId: true } });
  if (!alvo) return NextResponse.json({ error: "Parcela não encontrada" }, { status: 404 });

  if (!alvo.groupId)
    return NextResponse.json({ error: "Esta despesa não é parcelada — apague pela tela de lançamentos" }, { status: 400 });

  const irmas = await prisma.expense.findMany({
    where: { groupId: alvo.groupId },
    select: { id: true, installmentNumber: true },
  });
  if (irmas.length <= 1)
    return NextResponse.json({ error: "É a única linha da compra. Apague a compra inteira pelos lançamentos." }, { status: 400 });

  await prisma.expense.delete({ where: { id } });

  const restantes = irmas.filter(i => i.id !== id);
  const parcelas = restantes.filter(i => i.installmentNumber > 0).length;
  await prisma.expense.updateMany({
    where: { id: { in: restantes.map(i => i.id) } },
    data: { installments: Math.max(1, parcelas) },
  });

  return NextResponse.json({ ok: true, restantes: restantes.length });
}
