export const dynamic = 'force-dynamic';
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const session = await auth();
  if (!session || (session.user as any)?.role !== "admin") return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  const lista = await prisma.waitlist.findMany({
    include: { product: { select: { name: true, sku: true, stock: true } } },
    orderBy: { createdAt: "desc" },
  });
  return NextResponse.json(lista);
}

/**
 * Anota alguém que está esperando uma peça.
 *
 * POR QUE O ADMIN PRECISA DISTO. A lista de espera só podia ser preenchida
 * pela cliente, no botão "me avise quando voltar" da página da peça. Mas o
 * pedido quase nunca chega por ali: chega no WhatsApp e no Direct — "tem a
 * legging X no P?" — e ficava na cabeça dele até ser esquecido, que é a
 * venda perdida que ele queria parar de perder.
 */
export async function POST(req: Request) {
  const session = await auth();
  if (!session || (session.user as { role?: string })?.role !== "admin")
    return NextResponse.json({ error: "Não autorizado" }, { status: 401 });

  const b = await req.json().catch(() => ({}));
  const nome = typeof b.name === "string" ? b.name.trim() : "";
  const telefone = typeof b.phone === "string" ? b.phone.trim() : "";

  if (!b.productId) return NextResponse.json({ error: "Escolha a peça" }, { status: 400 });
  if (!nome) return NextResponse.json({ error: "Diga de quem é o pedido" }, { status: 400 });
  /*
   * O TELEFONE É OBRIGATÓRIO porque sem ele o aviso não serve para nada:
   * a peça chega, o sistema avisa, e não há para quem mandar a mensagem.
   */
  if (telefone.replace(/\D/g, "").length < 10)
    return NextResponse.json({ error: "Informe o WhatsApp dela, com DDD" }, { status: 400 });

  const peca = await prisma.product.findUnique({ where: { id: b.productId }, select: { id: true } });
  if (!peca) return NextResponse.json({ error: "Peça não encontrada" }, { status: 404 });

  const criada = await prisma.waitlist.create({
    data: {
      productId: peca.id,
      name: nome,
      phone: telefone,
      tamanho: typeof b.tamanho === "string" && b.tamanho.trim() ? b.tamanho.trim() : null,
      observacao: typeof b.observacao === "string" && b.observacao.trim() ? b.observacao.trim() : null,
      origem: ["site", "whatsapp", "instagram", "loja"].includes(b.origem) ? b.origem : "whatsapp",
    },
    include: { product: { select: { name: true, stock: true } } },
  });
  return NextResponse.json(criada, { status: 201 });
}

export async function PUT(req: Request) {
  const session = await auth();
  if (!session || (session.user as any)?.role !== "admin") return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  const { id } = await req.json();
  return NextResponse.json(await prisma.waitlist.update({ where: { id }, data: { notified: true } }));
}

export async function DELETE(req: Request) {
  const session = await auth();
  if (!session || (session.user as any)?.role !== "admin") return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
  const { id } = await req.json();
  await prisma.waitlist.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
