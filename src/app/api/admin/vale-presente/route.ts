export const dynamic = "force-dynamic";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { concederCredito } from "@/lib/credito";

/**
 * Os vales-presente do ponto de vista dele.
 *
 * EMITIR É DECISÃO DELE, NUNCA AUTOMÁTICA. O pedido nasce pendente na loja e
 * só vira voucher aqui, depois de ele ver o Pix no extrato. É por isso que
 * esta ação existe como botão e não como consequência do cadastro.
 *
 * APLICAR NA CONTA É OUTRO MOMENTO. O voucher emitido é um código no bolso de
 * alguém; o crédito só nasce quando a presenteada aparece para gastar, na
 * conta DELA. Creditar na emissão poria o saldo na conta de quem comprou — a
 * pessoa errada.
 */

async function souAdmin() {
  const session = await auth();
  return !!session && (session.user as { role?: string })?.role === "admin";
}

export async function GET() {
  if (!(await souAdmin())) return NextResponse.json({ error: "Não autorizado" }, { status: 401 });

  const vales = await prisma.valePresente.findMany({
    orderBy: [{ status: "asc" }, { createdAt: "desc" }],
    take: 200,
    include: {
      comprador: { select: { id: true, name: true, email: true, phone: true } },
      usadoPor: { select: { name: true, email: true } },
    },
  });

  return NextResponse.json({
    vales: vales.map(v => ({
      id: v.id, codigo: v.codigo, valor: v.valor, status: v.status,
      paraQuem: v.paraQuem, mensagem: v.mensagem,
      comprador: {
        id: v.comprador.id,
        nome: v.comprador.name || v.comprador.email,
        telefone: v.comprador.phone,
      },
      usadoPor: v.usadoPor ? (v.usadoPor.name || v.usadoPor.email) : null,
      createdAt: v.createdAt, emitidoEm: v.emitidoEm, usadoEm: v.usadoEm,
    })),
    pendentes: vales.filter(v => v.status === "pendente").length,
    aberto: Math.round(vales.filter(v => v.status === "emitido").reduce((s, v) => s + v.valor, 0) * 100) / 100,
  });
}

export async function PUT(req: Request) {
  if (!(await souAdmin())) return NextResponse.json({ error: "Não autorizado" }, { status: 401 });

  const { id, acao, userId } = await req.json().catch(() => ({}));
  const vale = await prisma.valePresente.findUnique({ where: { id }, select: { id: true, status: true, valor: true, codigo: true } });
  if (!vale) return NextResponse.json({ error: "Vale não encontrado" }, { status: 404 });

  if (acao === "emitir") {
    if (vale.status !== "pendente")
      return NextResponse.json({ error: `Este vale já está ${vale.status}.` }, { status: 400 });
    const v = await prisma.valePresente.update({
      where: { id }, data: { status: "emitido", emitidoEm: new Date() },
      select: { codigo: true, valor: true },
    });
    return NextResponse.json({ ok: true, ...v });
  }

  if (acao === "cancelar") {
    if (vale.status === "usado")
      return NextResponse.json({ error: "Vale já usado não dá para cancelar." }, { status: 400 });
    await prisma.valePresente.update({ where: { id }, data: { status: "cancelado" } });
    return NextResponse.json({ ok: true });
  }

  /**
   * A presenteada apareceu: o valor entra na conta dela como crédito, e o
   * vale fecha. Duas escritas que precisam andar juntas — por isso o vale só
   * é marcado como usado DEPOIS de o crédito existir. Na ordem inversa, uma
   * falha no crédito deixaria o vale queimado sem ninguém ter recebido nada.
   */
  if (acao === "aplicar") {
    if (vale.status !== "emitido")
      return NextResponse.json({ error: `Só dá para aplicar um vale emitido — este está ${vale.status}.` }, { status: 400 });
    if (!userId) return NextResponse.json({ error: "Escolha a cliente que vai receber o crédito." }, { status: 400 });

    const r = await concederCredito({
      userId, valor: vale.valor, kind: "cortesia",
      note: `Vale-presente ${vale.codigo}`,
    });
    if (!r.ok) return NextResponse.json({ error: r.erro }, { status: 400 });

    await prisma.valePresente.update({
      where: { id }, data: { status: "usado", usadoEm: new Date(), usadoPorId: userId },
    });
    return NextResponse.json({ ok: true, saldo: r.saldo });
  }

  return NextResponse.json({ error: "Ação desconhecida" }, { status: 400 });
}
