import type { Metadata } from "next";
import ValePresenteClient from "./ValePresenteClient";
import { PIX_FORMATADO, TITULAR_EXPLICADO, WHATSAPP_DA_LOJA } from "@/lib/loja";
import { SUGESTOES, VALOR_MINIMO, VALOR_MAXIMO } from "@/lib/valePresente";

export const metadata: Metadata = {
  title: "Vale-presente — Access Fit",
  description:
    "Presenteie sem medo de errar o tamanho: ela escolhe a peça que ama, no tamanho certo, na hora que quiser.",
};

/**
 * A página do vale-presente.
 *
 * POR QUE ELA EXISTE. Roupa é o presente que mais gente desiste de comprar, e
 * sempre pelo mesmo motivo: o medo de errar o tamanho. O vale tira esse medo
 * inteiro — quem presenteia escolhe o valor, quem ganha escolhe a peça.
 */
export default function ValePresentePage() {
  return (
    <ValePresenteClient
      pix={PIX_FORMATADO}
      titular={TITULAR_EXPLICADO}
      whats={WHATSAPP_DA_LOJA}
      sugestoes={SUGESTOES}
      minimo={VALOR_MINIMO}
      maximo={VALOR_MAXIMO}
    />
  );
}
