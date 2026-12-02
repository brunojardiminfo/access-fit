export const dynamic = "force-dynamic";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { diasParada, DIAS_PARA_SALE } from "@/lib/saleHelper";

/**
 * Encerra a promoção de uma vez.
 *
 * POR QUE ISTO PRECISA EXISTIR. O desconto é marca peça a peça, e desmarcar
 * 60 peças uma a uma é o motivo real pelo qual a Black November continuou no
 * ar três dias depois de acabar: ninguém faz 60 cliques. Promoção fácil de
 * ligar e difícil de desligar vira preço novo sem ninguém decidir isso.
 *
 * O SISTEMA NÃO SABE QUAL DESCONTO É DE QUÊ. Black e liquidação de peça
 * encalhada gravam os mesmos dois campos (`onSale`, `saleDiscount`), então
 * não existe "tirar só os da Black". O que dá para separar é o FATO: peça
 * parada há mais de 90 dias tem motivo próprio para seguir com desconto,
 * campanha nenhuma. Por isso `manterParadas` existe — e por isso o GET conta
 * as duas coisas antes de ele decidir.
 *
 * NUNCA MEXE EM PREÇO. Só desliga a marca; o `price` de tabela fica como
 * está, porque é ele que volta a valer.
 */

async function souAdmin() {
  const s = await auth();
  return !!s && (s.user as { role?: string })?.role === "admin";
}

async function emPromocao() {
  return prisma.product.findMany({
    where: { onSale: true, active: true },
    select: { id: true, name: true, price: true, saleDiscount: true, createdAt: true, restockedAt: true },
  });
}

export async function GET() {
  if (!(await souAdmin())) return NextResponse.json({ error: "Não autorizado" }, { status: 401 });

  const pecas = await emPromocao();
  const paradas = pecas.filter(p => diasParada(p) >= DIAS_PARA_SALE);
  const descontos = pecas.map(p => p.saleDiscount || 0).filter(d => d > 0);

  return NextResponse.json({
    total: pecas.length,
    paradas: paradas.length,
    recentes: pecas.length - paradas.length,
    maior: descontos.length ? Math.max(...descontos) : 0,
    media: descontos.length ? Math.round(descontos.reduce((a, c) => a + c, 0) / descontos.length) : 0,
    exemplos: pecas.slice(0, 6).map(p => ({
      nome: p.name.trim(), desconto: p.saleDiscount || 0,
      dias: diasParada(p),
    })),
  });
}

export async function POST(req: Request) {
  if (!(await souAdmin())) return NextResponse.json({ error: "Não autorizado" }, { status: 401 });

  const { manterParadas } = await req.json().catch(() => ({}));
  const pecas = await emPromocao();
  const alvos = manterParadas
    ? pecas.filter(p => diasParada(p) < DIAS_PARA_SALE)
    : pecas;

  if (!alvos.length) return NextResponse.json({ encerradas: 0 });

  await prisma.product.updateMany({
    where: { id: { in: alvos.map(p => p.id) } },
    data: { onSale: false, saleDiscount: null },
  });

  return NextResponse.json({ encerradas: alvos.length, mantidas: pecas.length - alvos.length });
}
