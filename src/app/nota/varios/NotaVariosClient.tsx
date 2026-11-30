"use client";
import { useEffect } from "react";
import CondicoesHomeTryOn from "@/components/CondicoesHomeTryOn";
import { ehHomeTryOn } from "@/lib/homeTryOn";

const METHOD_LABEL: Record<string, string> = {
  pix: "Pix", cartao: "Cartão de Crédito", dinheiro: "Dinheiro",
  caderno: "Caderno / Fiado", link: "Link de Pagamento", credito: "Crédito da cliente",
};
const PAY_LABEL: Record<string, string> = {
  paid: "Pago", partial: "Pagamento Parcial", pending: "Pendente",
};

function fmt(n: number) {
  return n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

function itemDisplayName(item: any): string {
  if (item.product?.name === "Venda Manual") return item.size || "Item";
  const parts = [item.product?.name || "Produto"];
  if (item.size && item.product?.name !== "Venda Manual") parts.push(`Tam. ${item.size}`);
  if (item.color) parts.push(item.color);
  if (item.componentName) parts.push(`(${item.componentName})`);
  return parts.join(" — ");
}

/**
 * A nota unificada como a cliente vê.
 *
 * O SALDO VEM PRIMEIRO, não no fim. Ela abre este link para saber quanto deve;
 * fazer ela rolar três pedidos até achar o número é esconder a resposta atrás
 * do histórico.
 *
 * PEDIDO QUITADO NÃO ENTRA NO SALDO, mesmo quando `amountPaid` ficou abaixo do
 * total: essa diferença é taxa da operadora, que é custo da loja. Cobrar isso
 * dela seria cobrar duas vezes.
 */
export default function NotaVariosClient({ orders }: { orders: any[] }) {
  const cliente = orders[0]?.user;
  const total = orders.reduce((s, o) => s + o.total, 0);
  const pago = orders.reduce((s, o) => s + (o.paymentStatus === "paid" ? o.total : o.amountPaid), 0);
  const saldo = orders.reduce(
    (s, o) => s + (o.paymentStatus === "paid" ? 0 : Math.max(0, o.total - o.amountPaid)), 0);
  const temTryOn = orders.some(o => ehHomeTryOn(o.status));

  useEffect(() => {
    document.title = `Seus pedidos — Access Fit`;
  }, []);

  return (
    <>
      <style>{`
        @media print {
          .no-print { display: none !important; }
          body { margin: 0; background: white; }
          .nota-container { box-shadow: none !important; border: none !important; max-width: 100% !important; margin: 0 !important; padding: 1.5rem !important; border-radius: 0 !important; }
          .pedido-bloco { break-inside: avoid; }
        }
        @page { margin: 1.5cm; size: A4; }
        * { box-sizing: border-box; }
        body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; background: #f5f0e8; margin: 0; padding: 1rem; }
      `}</style>

      {/*
        ACIMA DO BOTÃO FLUTUANTE DO WHATSAPP, não embaixo dele.
        O site tem um botão verde fixo em bottom/right 1.5rem com z-index 999.
        Este nascia na mesma posição com z-index 100: no celular o verde cobria
        metade do "Salvar PDF", e quem tocava caía na conversa da loja em vez
        de salvar a nota — o mesmo defeito que a barra de liquidação já teve.
        56px do botão + 1.5rem de base + folga = 6rem.
      */}
      <div className="no-print" style={{ position: "fixed", bottom: "6rem", right: "1.5rem", zIndex: 100 }}>
        <button onClick={() => window.print()}
          style={{ backgroundColor: "var(--gold)", color: "#16110b", border: "none", borderRadius: "999px", padding: "0.75rem 1.5rem", fontWeight: 700, fontSize: "0.875rem", cursor: "pointer", boxShadow: "0 4px 16px rgba(184,137,26,0.4)" }}>
          🖨️ Salvar PDF
        </button>
      </div>

      <div className="nota-container" style={{ maxWidth: 640, margin: "1rem auto 5rem", backgroundColor: "var(--bg-card)", borderRadius: "1.25rem", boxShadow: "0 4px 24px rgba(0,0,0,0.08)", padding: "2rem 2.5rem", border: "1px solid #e8dfc8" }}>

        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "1.75rem", paddingBottom: "1.25rem", borderBottom: "2px solid var(--border)" }}>
          <div>
            <h1 style={{ fontSize: "1.6rem", fontWeight: 900, color: "var(--gold)", margin: 0 }}>Access Fit</h1>
            <p style={{ color: "var(--text-muted)", fontSize: "0.78rem", marginTop: "0.2rem" }}>Moda fitness com propósito</p>
          </div>
          <div style={{ textAlign: "right" }}>
            <div style={{ fontSize: "0.65rem", fontWeight: 700, color: "var(--text-muted)", letterSpacing: "0.08em" }}>NOTA UNIFICADA</div>
            <div style={{ fontSize: "1.3rem", fontWeight: 900, color: "var(--text-main)", marginTop: "0.2rem" }}>
              {orders.length} {orders.length === 1 ? "pedido" : "pedidos"}
            </div>
            <div style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>
              {new Date().toLocaleDateString("pt-BR", { day: "2-digit", month: "long", year: "numeric" })}
            </div>
          </div>
        </div>

        <div style={{ marginBottom: "1.5rem" }}>
          <p style={{ fontSize: "0.65rem", fontWeight: 700, color: "var(--text-muted)", letterSpacing: "0.08em", marginBottom: "0.5rem" }}>CLIENTE</p>
          <p style={{ fontWeight: 700, color: "var(--text-main)", fontSize: "0.95rem", margin: 0 }}>{cliente?.name || "—"}</p>
        </div>

        {/* ── O resumo vem antes dos pedidos: é a pergunta que ela abriu o link para responder ── */}
        <div style={{ backgroundColor: "var(--bg)", borderRadius: "0.875rem", padding: "1.1rem 1.25rem", marginBottom: "1.75rem", border: "1px solid var(--border)" }}>
          <div style={{ display: "flex", justifyContent: "space-between", padding: "0.25rem 0", fontSize: "0.85rem" }}>
            <span style={{ color: "var(--text-muted)" }}>Total dos pedidos</span>
            <span style={{ color: "var(--text-main)", fontWeight: 700 }}>{fmt(total)}</span>
          </div>
          {pago > 0.01 && (
            <div style={{ display: "flex", justifyContent: "space-between", padding: "0.25rem 0", fontSize: "0.85rem" }}>
              <span style={{ color: "var(--text-muted)" }}>Já pago</span>
              <span style={{ color: "#5fd37a", fontWeight: 700 }}>{fmt(pago)}</span>
            </div>
          )}
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "0.6rem 0.875rem", marginTop: "0.5rem", borderRadius: "0.625rem", backgroundColor: saldo > 0.01 ? "#fee8e8" : "#e8f8e8" }}>
            <span style={{ fontWeight: 700, color: saldo > 0.01 ? "#ff8a7a" : "#3a8a4a" }}>
              {saldo > 0.01 ? "Saldo a pagar" : "Tudo quitado"}
            </span>
            <span style={{ fontWeight: 900, fontSize: "1.05rem", color: saldo > 0.01 ? "#ff8a7a" : "#3a8a4a" }}>
              {saldo > 0.01 ? fmt(saldo) : "✓"}
            </span>
          </div>
        </div>

        {/* ── Cada pedido, com seus itens ── */}
        {orders.map((order: any) => {
          const quitado = order.paymentStatus === "paid";
          const saldoDele = quitado ? 0 : Math.max(0, order.total - order.amountPaid);
          return (
            <div key={order.id} className="pedido-bloco" style={{ marginBottom: "1.5rem", border: "1px solid var(--border)", borderRadius: "0.875rem", overflow: "hidden" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "0.4rem", padding: "0.7rem 1rem", backgroundColor: "var(--bg)", borderBottom: "1px solid var(--border)" }}>
                <strong style={{ color: "var(--text-main)", fontSize: "0.88rem" }}>
                  Pedido #{order.id.slice(-6).toUpperCase()}
                </strong>
                <span style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>
                  {new Date(order.createdAt).toLocaleDateString("pt-BR")} · {METHOD_LABEL[order.paymentMethod] || order.paymentMethod}
                </span>
              </div>

              <table style={{ width: "100%", borderCollapse: "collapse" }}>
                <tbody>
                  {order.items.map((item: any, i: number) => (
                    <tr key={item.id} style={{ backgroundColor: i % 2 === 0 ? "var(--bg-card)" : "var(--bg)" }}>
                      <td style={{ padding: "0.6rem 1rem", fontSize: "0.84rem", color: "var(--text-main)" }}>
                        {itemDisplayName(item)}
                        {item.quantity > 1 && <span style={{ color: "var(--text-muted)" }}> × {item.quantity}</span>}
                      </td>
                      <td style={{ padding: "0.6rem 1rem", fontSize: "0.84rem", color: "var(--text-main)", fontWeight: 700, textAlign: "right", whiteSpace: "nowrap" }}>
                        {fmt(item.price * item.quantity)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div style={{ padding: "0.7rem 1rem", borderTop: "1px solid var(--border)", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "0.4rem" }}>
                <span style={{ fontSize: "0.78rem", fontWeight: 700, color: quitado ? "#3a8a4a" : saldoDele > 0.01 ? "#ff8a7a" : "var(--text-muted)" }}>
                  {PAY_LABEL[order.paymentStatus] || order.paymentStatus}
                  {saldoDele > 0.01 && ` — falta ${fmt(saldoDele)}`}
                </span>
                <span style={{ fontSize: "0.9rem", fontWeight: 900, color: "var(--text-main)" }}>{fmt(order.total)}</span>
              </div>

              {order.installments?.length > 0 && (
                <div style={{ padding: "0 1rem 0.8rem" }}>
                  {order.installments.map((inst: any) => {
                    const isPaid = inst.status === "paid";
                    const isOverdue = !isPaid && new Date(inst.dueDate) < new Date();
                    return (
                      <div key={inst.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "0.35rem 0.625rem", marginTop: "0.25rem", borderRadius: "0.4rem", backgroundColor: isPaid ? "#e8f8e8" : isOverdue ? "#fee8e8" : "#fff8e1" }}>
                        <span style={{ fontSize: "0.76rem", color: "var(--text-sub)" }}>
                          {inst.number}ª parcela — {new Date(inst.dueDate).toLocaleDateString("pt-BR")}
                        </span>
                        <span style={{ fontSize: "0.76rem", fontWeight: 700, color: isPaid ? "#3a8a4a" : isOverdue ? "#ff8a7a" : "var(--gold)" }}>
                          {fmt(inst.amount)} · {isPaid ? "pago" : isOverdue ? "vencida" : "pendente"}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}

        {temTryOn && <CondicoesHomeTryOn variante="tela" />}

        <div style={{ marginTop: "2rem", paddingTop: "1.25rem", borderTop: "2px solid #f0e8d0", textAlign: "center" }}>
          <p style={{ fontSize: "0.72rem", color: "var(--text-muted)", margin: 0 }}>
            Access Fit • {orders.length} {orders.length === 1 ? "pedido" : "pedidos"} • {new Date().toLocaleDateString("pt-BR")}
          </p>
        </div>
      </div>
    </>
  );
}
