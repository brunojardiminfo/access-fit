"use client";

import Link from "next/link";
import { useMobileView } from "@/hooks/useMediaQuery";
import { CORES } from "@/lib/natal";

/**
 * A faixa de Natal, no topo de todas as páginas da loja.
 *
 * ELA VENDE UMA COISA SÓ: o vale-presente. A faixa da Black anunciava
 * desconto, que todo mundo já estava vendo nos preços; esta anuncia algo que
 * não existe em lugar nenhum da loja — e é justamente o que destrava quem
 * quer presentear e trava no tamanho.
 *
 * Quem decide se ela aparece é o servidor (layout.tsx). Aqui dentro não há
 * relógio: ler a data no cliente faria a faixa piscar na hidratação e os dois
 * lados discordarem na virada do dia.
 */
export default function FaixaNatal({ prazo }: { prazo: string }) {
  const isMobile = useMobileView();

  return (
    <Link
      href="/vale-presente"
      aria-label={`Vale-presente Access Fit, ${prazo}`}
      style={{
        display: "block",
        textDecoration: "none",
        background: `linear-gradient(90deg, ${CORES.verdeEscuro} 0%, ${CORES.vinho} 38%, ${CORES.vermelho} 50%, ${CORES.vinho} 62%, ${CORES.verdeEscuro} 100%)`,
        borderBottom: `1px solid ${CORES.ouro}4d`,
        padding: isMobile ? "0.6rem 0.85rem" : "0.72rem 1.5rem",
      }}
    >
      <div style={{
        maxWidth: 1200, margin: "0 auto", display: "flex", alignItems: "center",
        justifyContent: "center", gap: isMobile ? "0.5rem" : "0.9rem", flexWrap: "wrap",
      }}>
        <span style={{ fontSize: isMobile ? "0.95rem" : "1.05rem" }} aria-hidden>🎁</span>
        <span style={{
          color: CORES.creme, fontWeight: 900,
          fontSize: isMobile ? "0.8rem" : "0.92rem", letterSpacing: "0.01em",
        }}>
          Vale-presente Access Fit
        </span>
        <span style={{
          color: "rgba(246,241,230,0.82)", fontSize: isMobile ? "0.72rem" : "0.84rem",
        }}>
          presenteie sem medo de errar o tamanho
        </span>
        {/* No celular o botão sai: três blocos de texto numa linha de 360px
            viram uma mancha, e a faixa inteira já é clicável. */}
        {!isMobile && (
          <span style={{
            backgroundColor: CORES.ouro, color: "#2a1008", fontWeight: 900,
            fontSize: "0.76rem", padding: "0.25rem 0.8rem", borderRadius: 999,
          }}>
            adquira aqui →
          </span>
        )}
      </div>
    </Link>
  );
}
