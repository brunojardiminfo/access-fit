"use client";

import type { Balanco } from "@/lib/balanco";

/*
 * Paleta conferida com o validador da skill de visualização, não escolhida
 * no olho. A da marca (ouro, vinho, verde) REPROVOU: o verde cai fora da
 * faixa de luminosidade e o par azul/roxo fica com ΔE 1,1 para quem tem
 * deuteranopia — duas séries que viram uma só. Estes passam em todos os
 * testes; o aviso que sobra é de contraste, e a skill resolve esse com
 * rótulo visível em cada marca, que é o que esta tela faz.
 */
const AZUL = "#257de0";      // vendido
const LARANJA = "#f47230";   // despesas
const SERIES = ["#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac", "#008a17"];

const MES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
const brlExato = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

const CARTAO = { backgroundColor: "#fff", border: "1px solid rgba(140,100,20,0.12)", borderRadius: "1rem", padding: "1.1rem 1.2rem" } as const;
const TINTA = "#1a1510", SUAVE = "#9a8060";

/** Número grande com rótulo. O destaque é o número, não a caixa. */
function Numero({ rotulo, valor, nota, cor }: { rotulo: string; valor: string; nota?: string; cor?: string }) {
  return (
    <div style={CARTAO}>
      <div style={{ fontSize: "0.72rem", fontWeight: 700, color: SUAVE, letterSpacing: "0.04em", textTransform: "uppercase" }}>{rotulo}</div>
      <div style={{ fontSize: "1.55rem", fontWeight: 900, color: cor || TINTA, marginTop: "0.25rem", fontVariantNumeric: "tabular-nums" }}>{valor}</div>
      {nota && <div style={{ fontSize: "0.74rem", color: SUAVE, marginTop: "0.2rem", lineHeight: 1.45 }}>{nota}</div>}
    </div>
  );
}

/**
 * Vendido e despesas, mês a mês.
 *
 * UM EIXO SÓ, com as duas séries em reais. Dois eixos fariam qualquer par de
 * linhas parecer que se cruza onde o desenhista quis.
 */
function LinhaDoAno({ dados }: { dados: Balanco }) {
  const L = 760, A = 260, m = { t: 18, r: 16, b: 28, e: 64 };
  const pontos = dados.meses;
  const teto = Math.max(1, ...pontos.map(p => Math.max(p.vendido, p.despesas)));
  const x = (i: number) => m.e + (i * (L - m.e - m.r)) / 11;
  const y = (v: number) => m.t + (1 - v / teto) * (A - m.t - m.b);
  const caminho = (campo: "vendido" | "despesas") =>
    pontos.map((p, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)},${y(p[campo]).toFixed(1)}`).join(" ");

  const ticks = [0, 0.5, 1].map(f => f * teto);

  return (
    <div style={{ ...CARTAO }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", flexWrap: "wrap", gap: "0.5rem", marginBottom: "0.6rem" }}>
        <strong style={{ color: TINTA, fontSize: "0.95rem" }}>Mês a mês</strong>
        {/* legenda: identidade nunca por cor sozinha */}
        <div style={{ display: "flex", gap: "0.9rem", fontSize: "0.78rem", color: SUAVE }}>
          <span><span style={{ display: "inline-block", width: 10, height: 10, borderRadius: 2, backgroundColor: AZUL, marginRight: 5 }} />Vendido</span>
          <span><span style={{ display: "inline-block", width: 10, height: 10, borderRadius: 2, backgroundColor: LARANJA, marginRight: 5 }} />Despesas</span>
        </div>
      </div>

      <div style={{ overflowX: "auto" }}>
        <svg viewBox={`0 0 ${L} ${A}`} width="100%" style={{ minWidth: 560, display: "block" }} role="img"
          aria-label="Vendido e despesas por mês">
          {ticks.map((t, i) => (
            <g key={i}>
              <line x1={m.e} x2={L - m.r} y1={y(t)} y2={y(t)} stroke="rgba(26,21,16,0.10)" strokeWidth={1} />
              <text x={m.e - 8} y={y(t) + 4} textAnchor="end" fontSize={11} fill={SUAVE}>{brl(t)}</text>
            </g>
          ))}
          {pontos.map((p, i) => (
            <text key={i} x={x(i)} y={A - 8} textAnchor="middle" fontSize={11} fill={SUAVE}>{MES[i]}</text>
          ))}
          <path d={caminho("vendido")} fill="none" stroke={AZUL} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
          <path d={caminho("despesas")} fill="none" stroke={LARANJA} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
          {pontos.map((p, i) => (
            <g key={`pt${i}`}>
              {/* anel da superfície onde as duas se cruzam */}
              <circle cx={x(i)} cy={y(p.vendido)} r={4} fill={AZUL} stroke="#fff" strokeWidth={2} />
              <circle cx={x(i)} cy={y(p.despesas)} r={4} fill={LARANJA} stroke="#fff" strokeWidth={2} />
              <title>{`${MES[i]} · vendido ${brlExato(p.vendido)} · despesas ${brlExato(p.despesas)}`}</title>
            </g>
          ))}
        </svg>
      </div>

      {/* a tabela é o que cumpre o aviso de contraste do validador */}
      <details style={{ marginTop: "0.7rem" }}>
        <summary style={{ cursor: "pointer", fontSize: "0.78rem", color: SUAVE }}>Ver os números</summary>
        <div style={{ overflowX: "auto", marginTop: "0.5rem" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.78rem" }}>
            <thead><tr style={{ textAlign: "left", color: SUAVE }}>
              <th style={{ padding: "0.3rem 0.5rem" }}>Mês</th><th style={{ padding: "0.3rem 0.5rem" }}>Vendido</th>
              <th style={{ padding: "0.3rem 0.5rem" }}>Recebido</th><th style={{ padding: "0.3rem 0.5rem" }}>Despesas</th>
              <th style={{ padding: "0.3rem 0.5rem" }}>Pedidos</th>
            </tr></thead>
            <tbody>
              {pontos.map((p, i) => (
                <tr key={i} style={{ borderTop: "1px solid rgba(140,100,20,0.1)", fontVariantNumeric: "tabular-nums" }}>
                  <td style={{ padding: "0.3rem 0.5rem" }}>{MES[i]}</td>
                  <td style={{ padding: "0.3rem 0.5rem" }}>{brlExato(p.vendido)}</td>
                  <td style={{ padding: "0.3rem 0.5rem" }}>{brlExato(p.recebido)}</td>
                  <td style={{ padding: "0.3rem 0.5rem" }}>{brlExato(p.despesas)}</td>
                  <td style={{ padding: "0.3rem 0.5rem" }}>{p.pedidos}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}

/** Barras horizontais: comparação de grandeza entre nomes. Cada barra rotulada. */
function Barras({ titulo, fatias, vazio }: { titulo: string; fatias: { nome: string; valor: number }[]; vazio: string }) {
  const teto = Math.max(1, ...fatias.map(f => f.valor));
  return (
    <div style={CARTAO}>
      <strong style={{ color: TINTA, fontSize: "0.95rem" }}>{titulo}</strong>
      {fatias.length === 0 ? (
        <p style={{ color: SUAVE, fontSize: "0.82rem", margin: "0.6rem 0 0" }}>{vazio}</p>
      ) : (
        <div style={{ display: "grid", gap: "0.5rem", marginTop: "0.7rem" }}>
          {fatias.map((f, i) => (
            <div key={f.nome}>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.78rem", color: TINTA, marginBottom: "0.18rem" }}>
                <span style={{ fontWeight: 600 }}>{f.nome}</span>
                <span style={{ fontVariantNumeric: "tabular-nums", color: SUAVE }}>{brlExato(f.valor)}</span>
              </div>
              <div style={{ height: 10, backgroundColor: "rgba(26,21,16,0.06)", borderRadius: 5 }}>
                <div style={{ width: `${Math.max(2, (f.valor / teto) * 100)}%`, height: "100%", backgroundColor: SERIES[i % SERIES.length], borderRadius: 5 }} />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default function BalancoClient({ dados, anoAtual }: { dados: Balanco; anoAtual: number }) {
  const bruto = dados.vendido - dados.cmv;
  const resultado = dados.vendido - dados.cmv - dados.despesas;
  const margem = dados.vendido > 0 ? (bruto / dados.vendido) * 100 : 0;
  const custoIncompleto = dados.itensSemCusto > 0;
  const mesesComVenda = dados.meses.filter(m => m.vendido > 0);
  const melhor = [...dados.meses].sort((a, b) => b.vendido - a.vendido)[0];
  const aReceber = dados.vendido - dados.recebido;

  return (
    <div style={{ maxWidth: 1100, margin: "0 auto", padding: "1.6rem 1rem 7rem", backgroundColor: "#FAF6EE", minHeight: "100vh" }}>
      <a href="/admin" style={{ color: "#b8891a", fontSize: "0.85rem", textDecoration: "none" }}>← Admin</a>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", flexWrap: "wrap", gap: "0.6rem" }}>
        <h1 style={{ color: TINTA, fontSize: "1.6rem", fontWeight: 900, margin: "0.2rem 0 0.3rem" }}>📅 Balanço de {dados.ano}</h1>
        <div style={{ display: "flex", gap: "0.4rem" }}>
          {[anoAtual - 1, anoAtual].map(a => (
            <a key={a} href={`/admin/balanco?ano=${a}`} data-ano={a}
              style={{ padding: "0.35rem 0.75rem", borderRadius: "0.5rem", fontSize: "0.82rem", fontWeight: 700, textDecoration: "none",
                       backgroundColor: a === dados.ano ? "#b8891a" : "#fff", color: a === dados.ano ? "#fff" : "#5a4a2a",
                       border: "1px solid rgba(140,100,20,0.25)" }}>{a}</a>
          ))}
        </div>
      </div>

      {dados.pedidos === 0 ? (
        <div style={{ ...CARTAO, marginTop: "1rem" }}>
          <p style={{ margin: 0, color: "#5a4a2a", lineHeight: 1.6 }}>
            Nenhum pedido em {dados.ano}. {dados.primeiroPedido
              ? `O primeiro pedido da loja foi em ${new Date(dados.primeiroPedido).toLocaleDateString("pt-BR")}.`
              : "Ainda não há pedidos registrados."}
          </p>
        </div>
      ) : (
        <>
          <div data-bloco="numeros" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(190px,1fr))", gap: "0.8rem", margin: "1rem 0 1.2rem" }}>
            <Numero rotulo="Vendido" valor={brlExato(dados.vendido)} nota={`${dados.pedidos} pedidos · ticket ${brlExato(dados.ticket)}`} />
            <Numero rotulo="Recebido" valor={brlExato(dados.recebido)}
              nota={aReceber > 0.5 ? `${brlExato(aReceber)} ainda a receber` : "tudo recebido"} />
            <Numero rotulo="Custo das peças" valor={brlExato(dados.cmv)}
              nota={custoIncompleto ? `⚠️ ${dados.itensSemCusto} de ${dados.itensTotal} itens sem custo cadastrado` : "todos os itens com custo"} />
            <Numero rotulo="Despesas" valor={brlExato(dados.despesas)} />
            <Numero rotulo="Resultado" valor={brlExato(resultado)} cor={resultado >= 0 ? "#1f8a3a" : "#c04040"}
              nota={`vendido − custo − despesas${custoIncompleto ? " (custo incompleto)" : ""}`} />
            <Numero rotulo="Margem bruta" valor={`${margem.toFixed(1)}%`}
              nota={custoIncompleto ? "⚠️ otimista: há itens sem custo" : "sobre o vendido"} />
          </div>

          {custoIncompleto && (
            <div style={{ ...CARTAO, marginBottom: "1.2rem", backgroundColor: "#fff8e1", borderColor: "rgba(184,137,26,0.4)" }}>
              <p style={{ margin: 0, color: "#5a4a2a", fontSize: "0.85rem", lineHeight: 1.6 }}>
                <strong>Leia a margem com reserva.</strong> {dados.itensSemCusto} itens vendidos não têm custo
                cadastrado. Eles entram na receita e ficam de fora do custo, então a margem acima está
                mais alta do que a real. Cadastrando os custos em{" "}
                <a href="/admin/produtos-sem-custo" style={{ color: "#b8891a" }}>Produtos sem custo</a>, este número fica correto sozinho.
              </p>
            </div>
          )}

          <div style={{ display: "grid", gap: "1rem" }}>
            <LinhaDoAno dados={dados} />
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(300px,1fr))", gap: "1rem" }}>
              <Barras titulo="Para onde foi o dinheiro" fatias={dados.porCategoria} vazio="Nenhuma despesa lançada no ano." />
              <Barras titulo="Compras por fornecedor" fatias={dados.porFornecedor} vazio="Nenhuma despesa com fornecedor." />
              <Barras titulo="Peças que mais venderam" fatias={dados.topPecas} vazio="Nenhum item vendido." />
            </div>
          </div>

          <div style={{ ...CARTAO, marginTop: "1.2rem" }} data-bloco="leitura">
            <strong style={{ color: TINTA, fontSize: "0.95rem" }}>Em uma leitura</strong>
            <ul style={{ margin: "0.6rem 0 0", paddingLeft: "1.1rem", color: "#5a4a2a", fontSize: "0.86rem", lineHeight: 1.7 }}>
              <li>A loja vendeu <strong>{brlExato(dados.vendido)}</strong> em {mesesComVenda.length} {mesesComVenda.length === 1 ? "mês" : "meses"} com venda, para <strong>{dados.clientes}</strong> {dados.clientes === 1 ? "cliente" : "clientes"}.</li>
              {melhor && melhor.vendido > 0 && <li>O melhor mês foi <strong>{MES[melhor.mes - 1]}</strong>, com {brlExato(melhor.vendido)}.</li>}
              <li>{aReceber > 0.5
                ? <>Do que foi vendido, <strong>{brlExato(aReceber)}</strong> ainda não entrou na conta — é venda feita, não dinheiro em caixa.</>
                : <>Tudo o que foi vendido já entrou na conta.</>}</li>
              <li>O resultado do ano {resultado >= 0 ? "ficou positivo em" : "ficou negativo em"} <strong>{brlExato(Math.abs(resultado))}</strong>
                {custoIncompleto ? ", com a ressalva do custo incompleto acima." : "."}</li>
            </ul>
          </div>
        </>
      )}
    </div>
  );
}
