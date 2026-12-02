"use client";

import { useEffect } from "react";
import { CORES } from "@/lib/natal";
import { WHATSAPP_DA_LOJA } from "@/lib/loja";

const moeda = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

/**
 * O voucher.
 *
 * TEM CARA DE PRESENTE, NÃO DE RECIBO. Ele vai ser mandado no WhatsApp ou
 * impresso e posto num cartão — é a última coisa que a pessoa presenteada vê
 * antes de conhecer a loja, e um comprovante cinza com um código não é um
 * presente.
 *
 * O CÓDIGO É GRANDE E ESPAÇADO porque vai ser lido de um print e ditado em voz
 * alta. Já nasce sem O, 0, I e 1 por isso mesmo.
 */
export default function VoucherClient({
  codigo, valor, usado, paraQuem, mensagem, de, emitidoEm,
}: {
  codigo: string; valor: number; usado: boolean;
  paraQuem: string | null; mensagem: string | null; de: string | null; emitidoEm: string | null;
}) {
  useEffect(() => { document.title = `Vale-presente ${codigo} — Access Fit`; }, [codigo]);

  const zap = `https://wa.me/${WHATSAPP_DA_LOJA}?text=${encodeURIComponent(
    `Oi! Tenho um vale-presente da Access Fit: ${codigo} 🎁`)}`;

  return (
    <>
      <style>{`
        @media print {
          .no-print { display: none !important; }
          body { background: #fff !important; }
          .voucher { box-shadow: none !important; }
        }
        @page { margin: 1.2cm; }
        body { margin: 0; }
      `}</style>

      <div style={{
        minHeight: "100vh", padding: "2rem 1rem 4rem", display: "grid", placeItems: "start center",
        background: `radial-gradient(900px 480px at 50% -10%, ${CORES.vinho} 0%, #140a0c 60%, #0b0708 100%)`,
      }}>
        <div className="voucher" style={{
          width: "100%", maxWidth: 480, borderRadius: "1.5rem", overflow: "hidden",
          border: `1px solid ${CORES.ouro}55`, boxShadow: "0 20px 60px rgba(0,0,0,0.45)",
          background: `linear-gradient(170deg, ${CORES.vinho} 0%, #2a0d13 55%, #16080b 100%)`,
          position: "relative",
        }}>
          {usado && (
            <div style={{ backgroundColor: "#4a4a4a", color: "#fff", textAlign: "center", padding: "0.5rem", fontWeight: 900, fontSize: "0.8rem", letterSpacing: "0.1em" }}>
              JÁ UTILIZADO
            </div>
          )}

          <div style={{ padding: "2.2rem 1.8rem 1.6rem", textAlign: "center" }}>
            <div style={{ fontSize: "0.68rem", fontWeight: 800, letterSpacing: "0.22em", color: CORES.ouro, textTransform: "uppercase" }}>
              Access Fit
            </div>
            <div style={{ fontSize: "2.2rem", margin: "0.9rem 0 0.2rem" }}>🎁</div>
            <h1 style={{ color: CORES.creme, fontSize: "1.45rem", fontWeight: 900, margin: "0 0 0.15rem" }}>
              Vale-presente
            </h1>
            {paraQuem && (
              <p style={{ color: "rgba(246,241,230,0.8)", fontSize: "0.95rem", margin: "0.5rem 0 0" }}>
                para <strong style={{ color: CORES.ouro }}>{paraQuem}</strong>
              </p>
            )}
            {de && (
              <p style={{ color: "rgba(246,241,230,0.55)", fontSize: "0.82rem", margin: "0.15rem 0 0" }}>
                de {de.split(" ")[0]}
              </p>
            )}
          </div>

          <div style={{ textAlign: "center", padding: "0 1.8rem" }}>
            <div style={{
              color: CORES.ouro, fontSize: "3.1rem", fontWeight: 900, lineHeight: 1,
              textShadow: "0 2px 18px rgba(232,199,102,0.25)",
            }}>
              {moeda(valor)}
            </div>
          </div>

          {mensagem && (
            <p style={{ color: "rgba(246,241,230,0.85)", fontSize: "0.95rem", fontStyle: "italic", textAlign: "center", margin: "1.2rem 1.8rem 0", lineHeight: 1.5 }}>
              “{mensagem}”
            </p>
          )}

          <div style={{ margin: "1.6rem 1.8rem 0", padding: "1rem", borderRadius: "0.9rem", backgroundColor: "rgba(0,0,0,0.3)", border: `1px dashed ${CORES.ouro}55`, textAlign: "center" }}>
            <div style={{ color: "rgba(246,241,230,0.6)", fontSize: "0.68rem", fontWeight: 800, letterSpacing: "0.12em", textTransform: "uppercase", marginBottom: "0.35rem" }}>
              Código do vale
            </div>
            <div style={{ color: CORES.creme, fontSize: "1.5rem", fontWeight: 900, letterSpacing: "0.22em", fontFamily: "ui-monospace, Menlo, monospace" }}>
              {codigo}
            </div>
          </div>

          <div style={{ padding: "1.3rem 1.8rem 1.8rem", textAlign: "center" }}>
            <p style={{ color: "rgba(246,241,230,0.72)", fontSize: "0.84rem", lineHeight: 1.6, margin: 0 }}>
              Para usar, é só chamar a Access Fit no WhatsApp com este código.
              O valor entra como saldo na sua conta e você escolhe as peças —
              de uma vez ou aos poucos.
            </p>
            {emitidoEm && (
              <p style={{ color: "rgba(246,241,230,0.4)", fontSize: "0.72rem", marginTop: "0.9rem" }}>
                emitido em {new Date(emitidoEm).toLocaleDateString("pt-BR")} · accessfit.com.br
              </p>
            )}
          </div>
        </div>

        {!usado && (
          <div className="no-print" style={{ display: "flex", gap: "0.6rem", marginTop: "1.2rem", flexWrap: "wrap", justifyContent: "center" }}>
            <a href={zap} target="_blank" rel="noopener noreferrer"
              style={{ backgroundColor: "#25D366", color: "#fff", borderRadius: "999px", padding: "0.75rem 1.4rem", fontWeight: 800, fontSize: "0.86rem", textDecoration: "none" }}>
              Usar meu vale
            </a>
            <button onClick={() => window.print()}
              style={{ backgroundColor: "transparent", color: CORES.ouro, border: `1px solid ${CORES.ouro}66`, borderRadius: "999px", padding: "0.75rem 1.4rem", fontWeight: 800, fontSize: "0.86rem", cursor: "pointer" }}>
              🖨️ Imprimir
            </button>
          </div>
        )}
      </div>
    </>
  );
}
