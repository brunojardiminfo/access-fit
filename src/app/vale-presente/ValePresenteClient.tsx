"use client";

import { useState } from "react";
import { CORES } from "@/lib/natal";
import { sloganEmFrase } from "@/lib/valePresente";
import { eventoProprio, emReais } from "@/lib/pixel";
import { registrarLead } from "@/lib/lead";

const moeda = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

const CAIXA = {
  backgroundColor: "rgba(255,255,255,0.04)",
  border: "1px solid rgba(232,199,102,0.22)",
  borderRadius: "1rem",
} as const;

const campo = {
  width: "100%", padding: "0.75rem 0.9rem", borderRadius: "0.7rem",
  border: "1px solid rgba(232,199,102,0.3)", backgroundColor: "rgba(0,0,0,0.25)",
  color: CORES.creme, fontSize: "0.95rem", outline: "none",
} as const;

const rotulo = {
  display: "block", fontSize: "0.72rem", fontWeight: 800, letterSpacing: "0.06em",
  textTransform: "uppercase" as const, color: CORES.ouro, marginBottom: "0.35rem",
};

/**
 * O vale-presente em três passos, e nunca mais de um na tela.
 *
 * UM PASSO POR VEZ, de propósito: formulário com cadastro, valor e pagamento
 * tudo junto parece trabalho, e quem está comprando presente em dezembro está
 * com pressa. Três telas curtas parecem três decisões fáceis.
 *
 * A CHAVE PIX SÓ APARECE DEPOIS DE GRAVAR O PEDIDO. Mostrar antes deixaria
 * alguém pagar sem que exista pedido nenhum do lado de cá — e aí o dinheiro
 * chegou e ninguém sabe de quem é.
 */
export default function ValePresenteClient({
  pix, titular, whats, sugestoes, minimo, maximo,
}: {
  pix: string; titular: string; whats: string;
  sugestoes: number[]; minimo: number; maximo: number;
}) {
  const [passo, setPasso] = useState<1 | 2 | 3>(1);
  const [form, setForm] = useState({
    nome: "", email: "", telefone: "", nascimento: "", paraQuem: "", mensagem: "",
  });
  const [valor, setValor] = useState<number | "">("");
  const [erros, setErros] = useState<Record<string, string>>({});
  const [enviando, setEnviando] = useState(false);
  const [copiado, setCopiado] = useState(false);

  const set = (k: string, v: string) => {
    setForm(f => ({ ...f, [k]: v }));
    setErros(e => { const n = { ...e }; delete n[k]; return n; });
  };

  const enviar = async () => {
    setEnviando(true); setErros({});
    const r = await fetch("/api/vale-presente", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...form, valor: Number(valor) }),
    });
    if (r.ok) {
      /*
       * EVENTO PRÓPRIO, não "Purchase": aqui ninguém pagou ainda. O Pix só
       * é conferido no extrato depois. Contar isto como compra encheria a
       * campanha de conversões que podem não existir, e a Meta passaria a
       * procurar mais gente que pede e não paga.
       */
      eventoProprio("PedidoDeVale", { ...emReais(Number(valor)) });
      registrarLead({ origem: "vale", valor: Number(valor) });
      setPasso(3);
    } else {
      const d = await r.json().catch(() => ({}));
      const mapa: Record<string, string> = {};
      for (const p of d.problemas || []) mapa[p.campo] = p.erro;
      setErros(Object.keys(mapa).length ? mapa : { geral: "Não consegui registrar agora. Tenta de novo." });
      // volta ao passo do campo com problema, senão ele vê o erro e não acha o campo
      if (["nome", "email", "telefone", "nascimento"].some(c => mapa[c])) setPasso(1);
    }
    setEnviando(false);
  };

  const copiarPix = async () => {
    try { await navigator.clipboard.writeText(pix.replace(/\D/g, "")); setCopiado(true); setTimeout(() => setCopiado(false), 2500); }
    catch { /* copiar é conveniência: a chave está escrita na tela do mesmo jeito */ }
  };

  return (
    <div style={{
      minHeight: "100vh", padding: "2rem 1rem 5rem",
      background: `radial-gradient(1100px 520px at 50% -10%, ${CORES.vinho} 0%, #120a0c 55%, #0b0708 100%)`,
    }}>
      <div style={{ maxWidth: 560, margin: "0 auto" }}>

        <div style={{ textAlign: "center", marginBottom: "1.6rem" }}>
          <div style={{ fontSize: "0.72rem", fontWeight: 800, letterSpacing: "0.18em", color: CORES.ouro, textTransform: "uppercase" }}>
            Natal Access Fit
          </div>
          <h1 style={{ color: CORES.creme, fontSize: "2rem", fontWeight: 900, margin: "0.4rem 0 0.6rem", lineHeight: 1.15 }}>
            Vale-presente
          </h1>
          <p style={{ color: "rgba(246,241,230,0.78)", fontSize: "0.95rem", lineHeight: 1.6, margin: 0 }}>
            {sloganEmFrase()}. Você escolhe o valor, ela escolhe
            a peça que ama — na cor, no tamanho e na hora dela.
          </p>
        </div>

        {/* ── passo 1: cadastro ── */}
        {passo === 1 && (
          <div style={{ ...CAIXA, padding: "1.4rem 1.3rem" }}>
            <Passo n={1} de={3} titulo="Seus dados" />
            <p style={{ color: "rgba(246,241,230,0.6)", fontSize: "0.8rem", margin: "0 0 1.1rem" }}>
              É com eles que eu confirmo o Pix e te mando o voucher.
            </p>

            <Campo rotulo="Nome completo" erro={erros.nome}>
              <input style={campo} value={form.nome} onChange={e => set("nome", e.target.value)}
                placeholder="Como no seu documento" autoComplete="name" />
            </Campo>

            <Campo rotulo="E-mail" erro={erros.email}>
              <input style={campo} type="email" value={form.email} onChange={e => set("email", e.target.value)}
                placeholder="voce@email.com" autoComplete="email" />
            </Campo>

            <Campo rotulo="Celular com DDD" erro={erros.telefone}>
              <input style={campo} type="tel" value={form.telefone} onChange={e => set("telefone", e.target.value)}
                placeholder="(51) 99999-9999" autoComplete="tel" />
            </Campo>

            <Campo rotulo="Data de nascimento" erro={erros.nascimento}>
              <input style={campo} type="date" value={form.nascimento} onChange={e => set("nascimento", e.target.value)} />
            </Campo>

            <button onClick={() => setPasso(2)}
              disabled={!form.nome || !form.email || !form.telefone || !form.nascimento}
              style={{
                width: "100%", marginTop: "0.6rem", padding: "0.85rem", borderRadius: "0.8rem", border: "none",
                backgroundColor: CORES.vermelho, color: "#fff", fontWeight: 900, fontSize: "0.95rem",
                cursor: "pointer", opacity: form.nome && form.email && form.telefone && form.nascimento ? 1 : 0.45,
              }}>
              Continuar
            </button>
          </div>
        )}

        {/* ── passo 2: valor ── */}
        {passo === 2 && (
          <div style={{ ...CAIXA, padding: "1.4rem 1.3rem" }}>
            <Passo n={2} de={3} titulo="Valor do vale" />
            <p style={{ color: "rgba(246,241,230,0.6)", fontSize: "0.8rem", margin: "0 0 1rem" }}>
              De {moeda(minimo)} a {moeda(maximo)}. Ela usa de uma vez ou em
              várias compras — o saldo fica guardado.
            </p>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(110px,1fr))", gap: "0.5rem", marginBottom: "0.9rem" }}>
              {sugestoes.map(v => (
                <button key={v} onClick={() => setValor(v)}
                  style={{
                    padding: "0.8rem 0.5rem", borderRadius: "0.75rem", cursor: "pointer", fontWeight: 900, fontSize: "1rem",
                    border: `1px solid ${valor === v ? CORES.ouro : "rgba(232,199,102,0.25)"}`,
                    backgroundColor: valor === v ? "rgba(232,199,102,0.14)" : "transparent",
                    color: valor === v ? CORES.ouro : CORES.creme,
                  }}>
                  {moeda(v)}
                </button>
              ))}
            </div>

            <Campo rotulo="Ou outro valor" erro={erros.valor}>
              <input style={campo} type="number" min={minimo} max={maximo} step="10"
                value={valor} onChange={e => setValor(e.target.value === "" ? "" : Number(e.target.value))}
                placeholder={`${minimo} a ${maximo}`} />
            </Campo>

            <Campo rotulo="Para quem é (opcional)">
              <input style={campo} value={form.paraQuem} onChange={e => set("paraQuem", e.target.value)}
                placeholder="O nome dela, para eu escrever no voucher" />
            </Campo>

            <Campo rotulo="Mensagem no voucher (opcional)">
              <input style={campo} value={form.mensagem} onChange={e => set("mensagem", e.target.value)}
                placeholder="Feliz Natal, te amo…" maxLength={90} />
            </Campo>

            {erros.geral && (
              <p style={{ color: CORES.vermelhoClaro, fontSize: "0.82rem", margin: "0 0 0.6rem" }}>{erros.geral}</p>
            )}

            <div style={{ display: "flex", gap: "0.5rem" }}>
              <button onClick={() => setPasso(1)}
                style={{ padding: "0.85rem 1rem", borderRadius: "0.8rem", border: "1px solid rgba(232,199,102,0.3)", background: "none", color: "rgba(246,241,230,0.7)", fontWeight: 700, cursor: "pointer" }}>
                voltar
              </button>
              <button onClick={enviar} disabled={!valor || enviando}
                style={{
                  flex: 1, padding: "0.85rem", borderRadius: "0.8rem", border: "none",
                  backgroundColor: CORES.vermelho, color: "#fff", fontWeight: 900, fontSize: "0.95rem",
                  cursor: enviando ? "wait" : "pointer", opacity: valor ? 1 : 0.45,
                }}>
                {enviando ? "registrando…" : "Ir para o pagamento"}
              </button>
            </div>
          </div>
        )}

        {/* ── passo 3: o Pix ── */}
        {passo === 3 && (
          <div style={{ ...CAIXA, padding: "1.4rem 1.3rem", borderColor: "rgba(232,199,102,0.45)" }}>
            <Passo n={3} de={3} titulo="Pagamento" />

            <div style={{ backgroundColor: "rgba(232,199,102,0.1)", borderRadius: "0.85rem", padding: "1rem 1.1rem", marginBottom: "1rem" }}>
              <div style={{ color: "rgba(246,241,230,0.7)", fontSize: "0.78rem" }}>Valor do vale</div>
              <div style={{ color: CORES.ouro, fontSize: "1.9rem", fontWeight: 900 }}>{moeda(Number(valor))}</div>
            </div>

            <div style={{ marginBottom: "1rem" }}>
              <div style={rotulo}>Chave Pix (celular)</div>
              <div style={{ display: "flex", gap: "0.5rem", alignItems: "center", flexWrap: "wrap" }}>
                <code style={{ color: CORES.creme, fontSize: "1.15rem", fontWeight: 800, letterSpacing: "0.02em" }}>{pix}</code>
                <button onClick={copiarPix}
                  style={{ padding: "0.45rem 0.85rem", borderRadius: "0.6rem", border: "1px solid rgba(232,199,102,0.4)", background: "none", color: CORES.ouro, fontWeight: 800, fontSize: "0.78rem", cursor: "pointer" }}>
                  {copiado ? "✓ copiada" : "copiar"}
                </button>
              </div>
              {/*
                Dito em voz alta porque é onde a cliente desconfia: o banco vai
                mostrar o nome da pessoa, não o da loja, e sem este aviso ela
                acha que errou a chave.
              */}
              <div style={{ color: "rgba(246,241,230,0.6)", fontSize: "0.8rem", marginTop: "0.35rem", lineHeight: 1.45 }}>
                Titular: <strong style={{ color: "rgba(246,241,230,0.85)" }}>{titular}</strong>
                <br />É esse nome que vai aparecer no seu banco ao confirmar.
              </div>
            </div>

            <ol style={{ color: "rgba(246,241,230,0.82)", fontSize: "0.88rem", lineHeight: 1.65, paddingLeft: "1.1rem", margin: "0 0 1rem" }}>
              <li>Faça o Pix de <strong>{moeda(Number(valor))}</strong> para a chave acima.</li>
              <li>Me manda o comprovante no WhatsApp.</li>
              <li>Assim que eu confirmar, te envio o voucher com o código.</li>
            </ol>

            <p style={{ color: "rgba(246,241,230,0.55)", fontSize: "0.78rem", lineHeight: 1.5, margin: "0 0 1rem" }}>
              {/* Dito antes de ela perguntar: a espera é a parte que gera dúvida. */}
              O voucher sai depois que o Pix aparece na conta — normalmente no
              mesmo dia. Seu pedido já está registrado aqui com seu nome.
            </p>

            {/*
              O atalho para quem tem pressa — e o alívio para quem não tem.
              A mensagem já vai com nome e valor: sem isso chega um "oi, fiz o
              Pix" e a loja precisa de duas mensagens para descobrir qual
              pedido é, justamente quando a pessoa está esperando.
              As duas frases juntas importam: oferecer só o botão faria quem
              não mandar mensagem achar que o pedido dela ficou parado.
            */}
            <div style={{ borderTop: "1px solid rgba(232,199,102,0.2)", paddingTop: "1rem" }}>
              <p style={{ color: "rgba(246,241,230,0.82)", fontSize: "0.85rem", lineHeight: 1.55, margin: "0 0 0.7rem" }}>
                Quer agilizar? Me manda o comprovante no WhatsApp que eu confirmo
                na hora. <strong>Se preferir, é só aguardar</strong> — eu confiro
                o Pix e te envio o voucher do mesmo jeito.
              </p>
              <a
                href={`https://wa.me/${whats}?text=${encodeURIComponent(
                  `Oi! Fiz o Pix do vale-presente de ${moeda(Number(valor))} — ${form.nome.trim()}. Segue o comprovante 🎁`)}`}
                target="_blank" rel="noopener noreferrer"
                style={{
                  display: "flex", alignItems: "center", justifyContent: "center", gap: "0.5rem",
                  backgroundColor: "#25D366", color: "#fff", fontWeight: 900, fontSize: "0.9rem",
                  padding: "0.8rem", borderRadius: "0.8rem", textDecoration: "none",
                }}>
                📱 Enviar o comprovante no WhatsApp
              </a>
            </div>
          </div>
        )}

        {/* ── por que vale a pena, para quem ainda está decidindo ── */}
        {passo !== 3 && (
          <div style={{ marginTop: "1.4rem", display: "grid", gap: "0.6rem" }}>
            {[
              ["🎁", "Sem risco de errar o tamanho", "Ela escolhe a peça, a cor e o tamanho dela."],
              ["🕒", "Ela usa quando quiser", "O saldo fica guardado na conta dela, inteiro ou em partes."],
              ["💬", "Você entrega do seu jeito", "Te mando o voucher para imprimir, mandar no WhatsApp ou colocar num cartão."],
            ].map(([emoji, titulo, texto]) => (
              <div key={titulo} style={{ display: "flex", gap: "0.7rem", alignItems: "flex-start" }}>
                <span style={{ fontSize: "1.1rem" }}>{emoji}</span>
                <div>
                  <div style={{ color: CORES.creme, fontWeight: 800, fontSize: "0.88rem" }}>{titulo}</div>
                  <div style={{ color: "rgba(246,241,230,0.65)", fontSize: "0.82rem", lineHeight: 1.5 }}>{texto}</div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function Passo({ n, de, titulo }: { n: number; de: number; titulo: string }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: "0.6rem", marginBottom: "0.5rem" }}>
      <span style={{
        width: 26, height: 26, borderRadius: 999, display: "grid", placeItems: "center",
        backgroundColor: CORES.ouro, color: "#2a1008", fontWeight: 900, fontSize: "0.78rem",
      }}>{n}</span>
      <strong style={{ color: CORES.creme, fontSize: "1.05rem" }}>{titulo}</strong>
      <span style={{ color: "rgba(246,241,230,0.45)", fontSize: "0.75rem", marginLeft: "auto" }}>{n} de {de}</span>
    </div>
  );
}

function Campo({ rotulo: r, erro, children }: { rotulo: string; erro?: string; children: React.ReactNode }) {
  return (
    <div style={{ marginBottom: "0.85rem" }}>
      <label style={rotulo}>{r}</label>
      {children}
      {erro && <p style={{ color: CORES.vermelhoClaro, fontSize: "0.78rem", margin: "0.3rem 0 0" }}>{erro}</p>}
    </div>
  );
}
