"use client";

import { useCallback, useEffect, useState } from "react";
import { ETAPAS, type CartaoDoFunil } from "@/lib/crm/etapas";
import { formatCurrency } from "@/lib/utils";
import { WHATSAPP_DA_LOJA } from "@/lib/loja";
import { LINKS_MARCADOS, linkMarcado } from "@/lib/origem";

const CARTAO = { backgroundColor: "#fff", border: "1px solid rgba(140,100,20,0.12)", borderRadius: "0.8rem" } as const;

const dias = (iso: string) =>
  Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 86400000));

/**
 * O funil, em colunas.
 *
 * BOTÃO, NÃO ARRASTAR. Arrastar cartão em celular briga com a rolagem da
 * página — e é no celular que ele usa isto, entre um atendimento e outro.
 * Dois botõezinhos movem para a coluna anterior e a seguinte, e funcionam
 * com o polegar.
 *
 * O WHATSAPP SAI DO PRÓPRIO CARTÃO. Kanban que obriga a abrir o cliente
 * para só então achar o telefone acrescenta dois toques em cima da única
 * ação que importa, e a tela deixa de ser usada por isso.
 */
export default function FunilClient() {
  const [colunas, setColunas] = useState<Record<string, CartaoDoFunil[]>>({});
  const [carregando, setCarregando] = useState(true);
  const [movendo, setMovendo] = useState<string | null>(null);
  const [erro, setErro] = useState("");

  const carregar = useCallback(async () => {
    try {
      const r = await fetch("/api/admin/crm/funil");
      if (!r.ok) throw new Error("não consegui carregar");
      setColunas((await r.json()).colunas || {});
      setErro("");
    } catch {
      setErro("Não consegui carregar o funil. Recarrega a página.");
    }
    setCarregando(false);
  }, []);

  useEffect(() => { void carregar(); }, [carregar]);

  const mover = async (cartao: CartaoDoFunil, destino: string) => {
    setMovendo(cartao.id);
    /*
     * Move na tela antes da resposta: sem isso o cartão fica parado por um
     * segundo e ele clica de novo achando que não pegou.
     */
    setColunas(atual => {
      const copia: Record<string, CartaoDoFunil[]> = {};
      for (const e of ETAPAS) copia[e.id] = (atual[e.id] || []).filter(c => c.id !== cartao.id);
      copia[destino] = [{ ...cartao, etapa: destino, desde: new Date().toISOString() }, ...(copia[destino] || [])];
      return copia;
    });
    try {
      const r = await fetch("/api/admin/crm/funil", {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: cartao.id, etapa: destino }),
      });
      if (!r.ok) throw new Error();
    } catch {
      setErro("O cartão não ficou salvo — recarreguei para mostrar o que está no banco.");
      await carregar();
    }
    setMovendo(null);
  };

  const total = ETAPAS.reduce((n, e) => n + (colunas[e.id]?.length || 0), 0);

  return (
    <div style={{ maxWidth: 1400, margin: "0 auto", padding: "1.6rem 1rem 7rem", backgroundColor: "#FAF6EE", minHeight: "100vh" }}>
      <a href="/admin" style={{ color: "#b8891a", fontSize: "0.85rem", textDecoration: "none" }}>← Admin</a>
      <h1 style={{ color: "#1a1510", fontSize: "1.6rem", fontWeight: 900, margin: "0.2rem 0 0.3rem" }}>🗂️ Funil</h1>
      <p style={{ color: "#9a8060", fontSize: "0.85rem", margin: "0 0 1.2rem", lineHeight: 1.5 }}>
        As mesmas conversas da <a href="/admin/fila" style={{ color: "#b8891a" }}>Fila de hoje</a>, vistas por etapa.
        Mover para Fechou ou Perdeu também tira da fila.
      </p>

      <LinksMarcados />

      {erro && (
        <div style={{ ...CARTAO, padding: "0.8rem 1rem", marginBottom: "1rem", backgroundColor: "#fff1f1", borderColor: "rgba(192,64,64,0.4)", color: "#7a2020", fontSize: "0.84rem" }}>
          {erro}
        </div>
      )}

      {carregando ? (
        <p style={{ color: "#9a8060" }}>Carregando…</p>
      ) : total === 0 ? (
        <div style={{ ...CARTAO, padding: "1.4rem" }}>
          <p style={{ margin: 0, color: "#5a4a2a", lineHeight: 1.6 }}>
            Nenhuma conversa aberta. Os cartões entram sozinhos quando alguém clica no
            WhatsApp pelo site, pede um vale ou fecha pedido — e também pela varredura
            da <a href="/admin/fila" style={{ color: "#b8891a" }}>Fila de hoje</a>.
          </p>
        </div>
      ) : (
        <div style={{ display: "flex", gap: "0.8rem", overflowX: "auto", paddingBottom: "1rem" }}>
          {ETAPAS.map((etapa, i) => {
            const lista = colunas[etapa.id] || [];
            const soma = lista.reduce((n, c) => n + c.valor, 0);
            return (
              <div key={etapa.id} data-coluna={etapa.id}
                style={{ minWidth: 268, flex: "1 0 268px", display: "flex", flexDirection: "column", gap: "0.6rem" }}>
                <div style={{ display: "flex", alignItems: "baseline", gap: "0.45rem", paddingLeft: "0.15rem" }}>
                  <span style={{ width: 9, height: 9, borderRadius: 9, backgroundColor: etapa.cor }} />
                  <strong style={{ color: "#1a1510", fontSize: "0.92rem" }}>{etapa.nome}</strong>
                  <span style={{ color: "#9a8060", fontSize: "0.78rem" }}>
                    {lista.length}{soma > 0 ? ` · ${formatCurrency(soma)}` : ""}
                  </span>
                </div>

                {lista.map(c => (
                  <div key={c.id} data-cartao={c.id} style={{ ...CARTAO, padding: "0.7rem 0.8rem" }}>
                    <div style={{ fontWeight: 700, color: "#1a1510", fontSize: "0.86rem", lineHeight: 1.35 }}>
                      {c.nome || c.title}
                    </div>
                    <div style={{ color: "#7a6648", fontSize: "0.76rem", marginTop: "0.2rem", lineHeight: 1.4 }}>
                      {c.nome ? c.title : c.detail}
                    </div>
                    <div style={{ display: "flex", gap: "0.5rem", alignItems: "center", marginTop: "0.45rem", flexWrap: "wrap" }}>
                      {c.valor > 0 && (
                        <span style={{ color: "#1f8a3a", fontWeight: 800, fontSize: "0.8rem" }}>{formatCurrency(c.valor)}</span>
                      )}
                      <span style={{ color: "#b0a08a", fontSize: "0.72rem" }}>
                        {dias(c.desde) === 0 ? "hoje" : `há ${dias(c.desde)}d`}
                      </span>
                      {c.veioDe && (
                        <span data-origem={c.veioDe}
                          style={{ backgroundColor: "#f0e6d2", color: "#7a6648", fontSize: "0.68rem", fontWeight: 700, padding: "0.12rem 0.4rem", borderRadius: "0.3rem", letterSpacing: "0.03em" }}>
                          {c.veioDe}
                        </span>
                      )}
                    </div>

                    <div style={{ display: "flex", gap: "0.35rem", marginTop: "0.55rem", flexWrap: "wrap" }}>
                      {i > 0 && (
                        <button onClick={() => mover(c, ETAPAS[i - 1].id)} disabled={movendo === c.id}
                          data-mover="tras" aria-label="voltar etapa"
                          style={{ padding: "0.3rem 0.5rem", borderRadius: "0.45rem", border: "1px solid rgba(140,100,20,0.3)", backgroundColor: "#fff", cursor: "pointer", fontSize: "0.78rem" }}>←</button>
                      )}
                      {i < ETAPAS.length - 1 && (
                        <button onClick={() => mover(c, ETAPAS[i + 1].id)} disabled={movendo === c.id}
                          data-mover="frente" aria-label="avançar etapa"
                          style={{ padding: "0.3rem 0.6rem", borderRadius: "0.45rem", border: "none", backgroundColor: etapa.cor, color: "#fff", cursor: "pointer", fontSize: "0.78rem", fontWeight: 700 }}>→</button>
                      )}
                      {c.telefone && (
                        <a href={`https://wa.me/55${c.telefone.replace(/\D/g, "")}`} target="_blank" rel="noopener noreferrer"
                          data-whats="cartao"
                          style={{ padding: "0.3rem 0.55rem", borderRadius: "0.45rem", backgroundColor: "#1f8a3a", color: "#fff", textDecoration: "none", fontSize: "0.76rem", fontWeight: 700 }}>
                          WhatsApp
                        </a>
                      )}
                      {!c.telefone && (
                        <a href={`https://wa.me/${WHATSAPP_DA_LOJA}`} target="_blank" rel="noopener noreferrer"
                          style={{ padding: "0.3rem 0.55rem", borderRadius: "0.45rem", border: "1px solid rgba(140,100,20,0.3)", color: "#7a6648", textDecoration: "none", fontSize: "0.76rem" }}>
                          sem telefone
                        </a>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}


/**
 * Os links que ele cola em cada lugar.
 *
 * MONTADOS NA TELA, não escritos à mão num papel. Link de marcação é uma
 * URL com um parâmetro no fim: digitado errado uma vez, aquele lugar fica
 * meses sem aparecer no funil e nada reclama. Aqui ele copia e cola.
 *
 * A base vem do próprio navegador: em produção dá accessfit.com.br, e em
 * teste dá o endereço de teste — nunca um domínio errado colado na bio.
 */
function LinksMarcados() {
  const [aberto, setAberto] = useState(false);
  const [copiado, setCopiado] = useState<string | null>(null);
  const base = typeof window === "undefined" ? "" : window.location.origin;

  const copiar = async (texto: string, id: string) => {
    try {
      await navigator.clipboard.writeText(texto);
      setCopiado(id); setTimeout(() => setCopiado(null), 2400);
    } catch { /* o link está à vista: dá para copiar à mão */ }
  };

  return (
    <div style={{ ...CARTAO, padding: "0.9rem 1.05rem", marginBottom: "1.1rem" }}>
      <button onClick={() => setAberto(a => !a)} data-links="abrir"
        style={{ background: "none", border: "none", padding: 0, cursor: "pointer", fontWeight: 800, color: "#1a1510", fontSize: "0.92rem" }}>
        🔗 Links marcados {aberto ? "▴" : "▾"}
      </button>
      {!aberto && (
        <p style={{ color: "#9a8060", fontSize: "0.8rem", margin: "0.3rem 0 0", lineHeight: 1.5 }}>
          Use estes no lugar do endereço simples: o cartão chega no funil já dizendo de onde veio.
        </p>
      )}
      {aberto && (
        <div style={{ marginTop: "0.7rem", display: "grid", gap: "0.5rem" }}>
          {LINKS_MARCADOS.map(l => {
            const url = linkMarcado(base, l.caminho, l.origem);
            return (
              <div key={l.origem} data-link={l.origem}
                style={{ display: "flex", gap: "0.5rem", alignItems: "center", flexWrap: "wrap", backgroundColor: "#FAF6EE", padding: "0.5rem 0.65rem", borderRadius: "0.55rem" }}>
                <strong style={{ fontSize: "0.8rem", color: "#5a4a2a", minWidth: 150 }}>{l.rotulo}</strong>
                <code style={{ fontSize: "0.74rem", color: "#7a6648", wordBreak: "break-all", flex: 1 }}>{url}</code>
                <button onClick={() => copiar(url, l.origem)}
                  style={{ padding: "0.3rem 0.6rem", borderRadius: "0.45rem", border: "1px solid rgba(140,100,20,0.3)", backgroundColor: "#fff", cursor: "pointer", fontSize: "0.76rem", fontWeight: 700, color: "#5a4a2a" }}>
                  {copiado === l.origem ? "✓" : "copiar"}
                </button>
              </div>
            );
          })}
          <p style={{ color: "#9a8060", fontSize: "0.76rem", margin: "0.2rem 0 0", lineHeight: 1.5 }}>
            A marcação fica guardada por 30 dias: se ela entrar pela bio hoje e só chamar
            na quinta, o cartão ainda vai dizer “bio”. Anúncio da Meta já manda a marcação
            sozinho — não precisa alterar o link lá.
          </p>
        </div>
      )}
    </div>
  );
}
