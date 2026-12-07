"use client";

import { useEffect, useState } from "react";
import { formatCurrency } from "@/lib/utils";
import { ROTULO_STATUS } from "@/lib/valePresente";
import { linkDoWhats } from "@/lib/loja";
import { desenharFeedVale, enviarStory } from "@/lib/storyCanvas";
import { legendaDoVale } from "@/lib/legendaVale";

type Vale = {
  id: string; codigo: string; valor: number; status: string;
  paraQuem: string | null; mensagem: string | null;
  comprador: { id: string; nome: string; telefone: string | null };
  usadoPor: string | null;
  createdAt: string; emitidoEm: string | null; usadoEm: string | null;
};

const CARTAO = { backgroundColor: "#fff", border: "1px solid rgba(140,100,20,0.12)", borderRadius: "1rem" } as const;
const dia = (iso: string | null) => iso ? new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" }) : "—";

const COR_STATUS: Record<string, string> = {
  pendente: "#b8891a", emitido: "#1a8a2a", usado: "#9a8060", cancelado: "#c04040",
};

/**
 * A aba do vale-presente.
 *
 * OS PENDENTES VÊM PRIMEIRO E SOZINHOS NO TOPO. Cada um deles é dinheiro que
 * pode já ter caído na conta e ninguém entregou — é a única coisa desta tela
 * que exige ação hoje. O resto é histórico.
 *
 * EMITIR E ENVIAR SÃO DOIS BOTÕES. Emitir é dizer "o Pix chegou"; enviar é
 * mandar o voucher. Juntar os dois num clique faria a confirmação do pagamento
 * acontecer sem ninguém olhar o extrato, que é justamente o passo que ele
 * pediu para não ser automático.
 */
export default function ValePresenteAdmin() {
  const [vales, setVales] = useState<Vale[]>([]);
  const [resumo, setResumo] = useState({ pendentes: 0, aberto: 0 });
  const [carregando, setCarregando] = useState(true);
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [aviso, setAviso] = useState("");
  const [copiado, setCopiado] = useState(false);
  const [gerando, setGerando] = useState(false);

  /*
   * A legenda é montada no clique, não aqui no corpo do componente: esta aba
   * fica aberta por horas e a contagem de dias congelaria na hora em que ele
   * abriu a tela.
   */
  const copiarLegenda = async () => {
    try {
      await navigator.clipboard.writeText(legendaDoVale());
      setCopiado(true); setTimeout(() => setCopiado(false), 2600);
    } catch {
      setAviso("O navegador não deixou copiar. Abre a legenda e copia à mão.");
    }
  };

  const gerarPostDoFeed = async () => {
    setAviso(""); setGerando(true);
    try {
      const blob = await desenharFeedVale();
      const onde = await enviarStory(blob, "vale-presente-feed");
      setAviso(onde === "compartilhado"
        ? "Imagem gerada — escolhe o Instagram no menu que abriu."
        : "Imagem baixada. No computador o compartilhamento direto não existe.");
    } catch (e) {
      setAviso(`Não deu para gerar: ${(e as Error).message}`);
    }
    setGerando(false);
  };
  /** A lista de clientes, para aplicar o vale na conta de quem ganhou. */
  const [clientes, setClientes] = useState<{ id: string; name: string | null; email: string }[]>([]);

  const buscar = async () => {
    const r = await fetch("/api/admin/vale-presente");
    if (r.ok) {
      const d = await r.json();
      setVales(d.vales || []);
      setResumo({ pendentes: d.pendentes || 0, aberto: d.aberto || 0 });
    }
    setCarregando(false);
  };

  useEffect(() => { buscar(); }, []);
  useEffect(() => {
    fetch("/api/admin/clientes").then(r => (r.ok ? r.json() : [])).then(setClientes).catch(() => {});
  }, []);

  const agir = async (id: string, acao: string, userId?: string) => {
    setOcupado(id); setAviso("");
    const r = await fetch("/api/admin/vale-presente", {
      method: "PUT", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, acao, userId }),
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) setAviso(d.error || "Não deu certo.");
    else if (acao === "emitir") setAviso(`Vale ${d.codigo} emitido. Agora manda no WhatsApp.`);
    else if (acao === "aplicar") setAviso(`Crédito aplicado. Saldo dela agora: ${formatCurrency(d.saldo || 0)}.`);
    setOcupado(null);
    buscar();
  };

  /**
   * A mensagem do voucher, pronta para enviar.
   *
   * Leva o LINK do voucher, não só o código: a cliente abre uma página com
   * cara de presente, que ela pode imprimir ou repassar. Mandar só o código
   * seria mandar uma senha solta — não se entrega presente assim.
   */
  const mensagemDoVoucher = (v: Vale) => {
    const url = `https://www.accessfit.com.br/vale/${v.codigo}`;
    const nome = v.comprador.nome.split(" ")[0];
    return `Oi ${nome}! Seu vale-presente da Access Fit está pronto 🎁\n\n` +
      `Valor: ${formatCurrency(v.valor)}\nCódigo: ${v.codigo}\n\n` +
      `O voucher está aqui, dá para imprimir ou repassar:\n${url}\n\n` +
      `Quem receber é só me chamar com o código que eu libero o saldo na conta dela 💛`;
  };

  const zap = (v: Vale) => {
    const fone = (v.comprador.telefone || "").replace(/\D/g, "");
    if (!fone) return null;
    const ddi = fone.startsWith("55") ? fone : `55${fone}`;
    return `https://wa.me/${ddi}?text=${encodeURIComponent(mensagemDoVoucher(v))}`;
  };

  const pendentes = vales.filter(v => v.status === "pendente");
  const resto = vales.filter(v => v.status !== "pendente");

  return (
    <div style={{ maxWidth: 900, margin: "0 auto", padding: "1.75rem 1.1rem 7rem", backgroundColor: "#FAF6EE", minHeight: "100vh" }}>
      <a href="/admin" style={{ color: "#b8891a", fontSize: "0.85rem", textDecoration: "none" }}>← Admin</a>
      <h1 style={{ color: "#1a1510", fontSize: "1.6rem", fontWeight: 900, margin: "0.2rem 0 0.3rem" }}>🎁 Vale-presente</h1>
      <p style={{ color: "#9a8060", fontSize: "0.85rem", marginBottom: "1.2rem", lineHeight: 1.5 }}>
        Confere o Pix no extrato antes de emitir. Depois de emitir, o botão verde manda o voucher.
      </p>

      {aviso && (
        <div style={{ ...CARTAO, padding: "0.8rem 1rem", marginBottom: "1rem", backgroundColor: "#fff8e1", borderColor: "rgba(184,137,26,0.4)", color: "#5a4a2a", fontSize: "0.84rem" }}>
          {aviso}
        </div>
      )}

      {/*
        * DIVULGAR MORA AQUI, e não na tela de stories.
        *
        * A tela de stories é o roteiro do dia: abre, posta na ordem, fecha.
        * Um post de feed não tem dia nem ordem — ele sai quando ele decide.
        * Enfiado lá no meio do roteiro ele viraria mais um passo a pular.
        */}
      <div style={{ ...CARTAO, padding: "1rem 1.1rem", marginBottom: "1.4rem" }}>
        <div style={{ fontWeight: 800, color: "#1a1510", marginBottom: "0.2rem" }}>Post do feed</div>
        <p style={{ color: "#9a8060", fontSize: "0.82rem", margin: "0 0 0.8rem", lineHeight: 1.5 }}>
          Imagem 4:5 e a legenda pronta. A contagem de dias pro Natal entra na hora de gerar,
          então dá para usar de novo semana que vem sem sair errado.
        </p>
        <div style={{ display: "flex", gap: "0.6rem", flexWrap: "wrap" }}>
          <button onClick={gerarPostDoFeed} disabled={gerando} data-acao="feed"
            style={{ padding: "0.7rem 1.1rem", borderRadius: "0.7rem", border: "none", cursor: "pointer",
                     backgroundColor: "#b8891a", color: "#fff", fontWeight: 800, fontSize: "0.88rem" }}>
            {gerando ? "Gerando…" : "🖼️ Gerar a imagem"}
          </button>
          <button onClick={copiarLegenda} data-acao="legenda"
            style={{ padding: "0.7rem 1.1rem", borderRadius: "0.7rem", cursor: "pointer",
                     border: "1px solid rgba(140,100,20,0.35)", backgroundColor: "#fff",
                     color: "#5a4a2a", fontWeight: 700, fontSize: "0.88rem" }}>
            {copiado ? "✓ Legenda copiada" : "📋 Copiar a legenda"}
          </button>
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(190px,1fr))", gap: "0.8rem", marginBottom: "1.4rem" }}>
        {[
          { r: "Esperando o Pix", v: String(resumo.pendentes), cor: resumo.pendentes > 0 ? "#b8891a" : "#9a8060" },
          { r: "Emitido e não usado", v: formatCurrency(resumo.aberto), cor: "#1a1510" },
        ].map(k => (
          <div key={k.r} style={{ ...CARTAO, padding: "0.95rem 1.1rem" }}>
            <div style={{ color: "#9a8060", fontSize: "0.7rem", fontWeight: 800, letterSpacing: "0.08em", textTransform: "uppercase" }}>{k.r}</div>
            <div style={{ color: k.cor, fontSize: "1.5rem", fontWeight: 900, marginTop: "0.2rem" }}>{k.v}</div>
          </div>
        ))}
      </div>

      {carregando && <p style={{ color: "#9a8060", fontSize: "0.85rem" }}>carregando…</p>}

      {!carregando && pendentes.length > 0 && (
        <>
          <h2 style={{ color: "#1a1510", fontSize: "1rem", fontWeight: 900, margin: "0 0 0.6rem" }}>
            Precisa de você ({pendentes.length})
          </h2>
          <div style={{ display: "grid", gap: "0.7rem", marginBottom: "1.6rem" }}>
            {pendentes.map(v => <Linha key={v.id} v={v} ocupado={ocupado} agir={agir} zap={zap(v)} clientes={clientes} />)}
          </div>
        </>
      )}

      {!carregando && resto.length > 0 && (
        <>
          <h2 style={{ color: "#9a8060", fontSize: "0.85rem", fontWeight: 800, letterSpacing: "0.06em", textTransform: "uppercase", margin: "0 0 0.6rem" }}>
            Histórico
          </h2>
          <div style={{ display: "grid", gap: "0.7rem" }}>
            {resto.map(v => <Linha key={v.id} v={v} ocupado={ocupado} agir={agir} zap={zap(v)} clientes={clientes} />)}
          </div>
        </>
      )}

      {!carregando && vales.length === 0 && (
        <div style={{ ...CARTAO, padding: "1.6rem", textAlign: "center", color: "#9a8060", fontSize: "0.88rem" }}>
          Nenhum vale-presente ainda. Quando alguém pedir pela loja, cai aqui.
        </div>
      )}
    </div>
  );
}

function Linha({ v, ocupado, agir, zap, clientes }: {
  v: Vale; ocupado: string | null;
  agir: (id: string, acao: string, userId?: string) => void;
  zap: string | null;
  clientes: { id: string; name: string | null; email: string }[];
}) {
  const trabalhando = ocupado === v.id;
  const [aplicando, setAplicando] = useState(false);
  const [busca, setBusca] = useState("");

  /*
    A busca é local, sobre a lista já carregada: são centenas de clientes, não
    milhares, e ir ao servidor a cada tecla daria espera sem ganho nenhum.
  */
  const achados = busca.trim().length < 2 ? [] : clientes.filter(c =>
    (c.name || c.email).toLowerCase().includes(busca.trim().toLowerCase())).slice(0, 6);
  return (
    <div style={{ ...CARTAO, padding: "0.95rem 1.1rem" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "0.8rem", flexWrap: "wrap" }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", flexWrap: "wrap" }}>
            <strong style={{ color: "#1a1510", fontSize: "1rem" }}>{v.comprador.nome}</strong>
            <span style={{ backgroundColor: "#f0e8d0", color: "#7a5a10", fontWeight: 800, fontSize: "0.7rem", padding: "0.15rem 0.55rem", borderRadius: 999, letterSpacing: "0.04em" }}>
              {v.codigo}
            </span>
            <span style={{ color: COR_STATUS[v.status] || "#9a8060", fontWeight: 800, fontSize: "0.72rem" }}>
              {ROTULO_STATUS[v.status] || v.status}
            </span>
          </div>
          <div style={{ color: "#9a8060", fontSize: "0.76rem", marginTop: "0.25rem" }}>
            pedido em {dia(v.createdAt)}
            {v.paraQuem && ` · para ${v.paraQuem}`}
            {v.usadoPor && ` · usado por ${v.usadoPor}`}
            {!v.comprador.telefone && " · ⚠ sem telefone, não dá para enviar"}
          </div>
          {v.mensagem && (
            <div style={{ color: "#5a4a2a", fontSize: "0.78rem", fontStyle: "italic", marginTop: "0.25rem" }}>“{v.mensagem}”</div>
          )}
        </div>
        <div style={{ color: "#1a1510", fontWeight: 900, fontSize: "1.25rem", whiteSpace: "nowrap" }}>
          {formatCurrency(v.valor)}
        </div>
      </div>

      <div style={{ display: "flex", gap: "0.45rem", marginTop: "0.8rem", flexWrap: "wrap" }}>
        {v.status === "pendente" && (
          <button onClick={() => agir(v.id, "emitir")} disabled={trabalhando}
            style={{ backgroundColor: "#b8891a", color: "#fff", border: "none", borderRadius: "0.6rem", padding: "0.5rem 1rem", fontWeight: 800, fontSize: "0.78rem", cursor: trabalhando ? "wait" : "pointer" }}>
            {trabalhando ? "…" : "Pix conferido — emitir"}
          </button>
        )}
        {v.status === "emitido" && zap && (
          <a href={zap} target="_blank" rel="noopener noreferrer"
            style={{ backgroundColor: "#25D366", color: "#fff", borderRadius: "0.6rem", padding: "0.5rem 1rem", fontWeight: 800, fontSize: "0.78rem", textDecoration: "none" }}>
            📱 Enviar o voucher
          </a>
        )}
        {(v.status === "emitido" || v.status === "usado") && (
          <a href={`/vale/${v.codigo}`} target="_blank" rel="noopener noreferrer"
            style={{ border: "1px solid rgba(140,100,20,0.25)", color: "#5a4a2a", borderRadius: "0.6rem", padding: "0.5rem 1rem", fontWeight: 700, fontSize: "0.78rem", textDecoration: "none" }}>
            ver o voucher
          </a>
        )}
        {v.status === "emitido" && (
          <button onClick={() => setAplicando(a => !a)}
            style={{ border: "1px solid rgba(140,100,20,0.25)", background: "none", color: "#5a4a2a", borderRadius: "0.6rem", padding: "0.5rem 1rem", fontWeight: 700, fontSize: "0.78rem", cursor: "pointer" }}>
            {aplicando ? "fechar" : "aplicar na conta de alguém"}
          </button>
        )}
        {(v.status === "pendente" || v.status === "emitido") && (
          <button onClick={() => agir(v.id, "cancelar")} disabled={trabalhando}
            style={{ background: "none", border: "none", color: "#9a8060", fontSize: "0.74rem", textDecoration: "underline", cursor: "pointer" }}>
            cancelar
          </button>
        )}
      </div>

      {aplicando && v.status === "emitido" && (
        <div style={{ marginTop: "0.8rem", padding: "0.8rem", backgroundColor: "#FAF6EE", borderRadius: "0.7rem" }}>
          <div style={{ color: "#9a8060", fontSize: "0.74rem", marginBottom: "0.4rem" }}>
            Quem vai receber os {formatCurrency(v.valor)} de crédito?
          </div>
          <input value={busca} onChange={e => setBusca(e.target.value)} placeholder="nome da cliente…"
            style={{ width: "100%", padding: "0.55rem 0.8rem", border: "1px solid rgba(140,100,20,0.25)", borderRadius: "0.6rem", fontSize: "0.85rem", backgroundColor: "#fff", outline: "none" }} />
          <div style={{ display: "grid", gap: "0.3rem", marginTop: "0.5rem" }}>
            {achados.map(c => (
              <button key={c.id} onClick={() => { agir(v.id, "aplicar", c.id); setAplicando(false); }}
                disabled={trabalhando}
                style={{ textAlign: "left", padding: "0.5rem 0.7rem", borderRadius: "0.5rem", border: "1px solid rgba(140,100,20,0.18)", backgroundColor: "#fff", cursor: "pointer", fontSize: "0.84rem", color: "#1a1510" }}>
                {c.name || c.email}
              </button>
            ))}
            {busca.trim().length >= 2 && achados.length === 0 && (
              <span style={{ color: "#9a8060", fontSize: "0.78rem" }}>nenhuma cliente com esse nome</span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
