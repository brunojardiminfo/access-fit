import { prisma } from "@/lib/prisma";
import { notFound } from "next/navigation";
import VoucherClient from "./VoucherClient";

export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false } };

/**
 * O voucher que a cliente abre, imprime ou repassa.
 *
 * VALE PENDENTE NÃO TEM PÁGINA. Enquanto o Pix não foi conferido o código não
 * existe para ninguém — e um voucher que abre antes do pagamento é um voucher
 * que alguém vai tentar usar sem ter pago.
 */
export default async function VoucherPage({
  params,
}: { params: Promise<{ codigo: string }> }) {
  const { codigo } = await params;

  const vale = await prisma.valePresente.findUnique({
    where: { codigo: codigo.toUpperCase() },
    select: {
      codigo: true, valor: true, status: true, paraQuem: true, mensagem: true,
      emitidoEm: true, usadoEm: true,
      comprador: { select: { name: true } },
    },
  });

  if (!vale || vale.status === "pendente" || vale.status === "cancelado") notFound();

  return (
    <VoucherClient
      codigo={vale.codigo}
      valor={vale.valor}
      usado={vale.status === "usado"}
      paraQuem={vale.paraQuem}
      mensagem={vale.mensagem}
      de={vale.comprador.name}
      emitidoEm={vale.emitidoEm ? vale.emitidoEm.toISOString() : null}
    />
  );
}
