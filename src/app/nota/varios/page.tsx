import { prisma } from "@/lib/prisma";
import { notFound } from "next/navigation";
import NotaVariosClient from "./NotaVariosClient";

export const dynamic = "force-dynamic";

/**
 * A nota unificada que a cliente abre — o que faltava para o botão do
 * WhatsApp mandar a nota em vez de um resumo digitado.
 *
 * A nota de UM pedido já manda o link de /nota/[id], e a cliente abre uma
 * página que ela pode salvar em PDF. A unificada mandava três linhas de texto
 * ("Total, Já pago, Saldo") porque não existia página para um grupo de
 * pedidos. Agora existe.
 *
 * QUEM PODE VER. O mesmo que vale para a nota de um pedido: o id é um cuid,
 * que não se adivinha, e quem tem o link já tinha o do pedido sozinho. Além
 * disso os pedidos precisam ser TODOS DA MESMA CLIENTE — sem essa checagem,
 * dois links somados mostrariam compras de duas pessoas na mesma página.
 */
export const metadata = { robots: { index: false, follow: false } };

export default async function NotaVariosPage({
  searchParams,
}: { searchParams: Promise<{ ids?: string }> }) {
  const { ids } = await searchParams;
  const lista = (ids || "").split(",").map(s => s.trim()).filter(Boolean).slice(0, 30);
  if (lista.length < 1) notFound();

  const orders = await prisma.order.findMany({
    where: { id: { in: lista }, status: { not: "cancelled" } },
    include: {
      user: { select: { id: true, name: true, phone: true } },
      address: true,
      items: { include: { product: { select: { name: true } } } },
      installments: { orderBy: { number: "asc" } },
    },
    orderBy: { createdAt: "asc" },
  });

  if (!orders.length) notFound();

  // Todos da mesma cliente, sempre. Pedido de outra pessoa na mesma página
  // seria vazamento, não erro de tela.
  const donos = new Set(orders.map(o => o.userId));
  if (donos.size > 1) notFound();

  return <NotaVariosClient orders={JSON.parse(JSON.stringify(orders))} />;
}
