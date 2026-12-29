"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { desenharStory, desenharEnquete, desenharCapa, desenharBomDia, desenharValePresente, desenharNovidadeVale, desenharFeedPeca, desenharFotoDoPacote, desenharMarco, enviarStory } from "@/lib/storyCanvas";
import { whatsDaPeca, whatsDaEnquete } from "@/lib/loja";
import { legendaDaPeca, legendaDoMarco } from "@/lib/legendas";

type Peca = {
  id: string; nome: string; categoria: string | null; foto: string; fotos?: string[];
  preco: number; precoCheio: number; desconto: number; estoque: number;
};
type Passo = {
  slot: number; tipo: string; etiqueta: string; instrucao: string; texto: string;
  pecaId: string | null; dueloIds: [string, string] | null; avisoDeRepeticao: string | null;
  capa: { sobretitulo: string; titulo: string; subtitulo: string; chamada: string } | null;
};

const CARTAO = { backgroundColor: "#fff", border: "1px solid rgba(140,100,20,0.12)", borderRadius: "1rem" } as const;
const moeda = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const BOTAO = {
  fontSize: "0.75rem", fontWeight: 800, padding: "0.5rem 0.9rem",
  borderRadius: "0.6rem", border: "none", cursor: "pointer",
} as const;

/**
 * O dia em sete passos numerados.
 *
 * A VERSÃO ANTERIOR DAVA ESCOLHA, E A ESCOLHA ERA O TRABALHO. Três sugestões
 * com botão de "trocar" ainda deixavam a decisão de pé todo dia, e decisão
 * todo dia é o que faz parar de postar. Aqui ele abre e executa de 1 a 7.
 *
 * O PASSO FEITO SOME DO CAMINHO (fica cinza e encolhe) para o próximo ser
 * sempre o primeiro que ele vê.
 */
export default function StoriesClient({
  pecas, roteiro, dia, semana, postadosHoje, descanso, marco,
}: {
  pecas: Peca[]; roteiro: Passo[];
  marco: { pedidos: number; ano: number };
  dia: { nome: string; tema: string; categorias: string[] };
  semana: { nome: string; tema: string; hoje: boolean }[];
  postadosHoje: number; descanso: number;
}) {
  const router = useRouter();
  const [feitos, setFeitos] = useState<Set<number>>(new Set());
  const [verTodas, setVerTodas] = useState(false);
  const [busca, setBusca] = useState("");
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [aviso, setAviso] = useState("");
  const [copiado, setCopiado] = useState<string | null>(null);

  const porId = useMemo(() => new Map(pecas.map(p => [p.id, p])), [pecas]);

  const lista = useMemo(() => {
    const q = busca.trim().toLowerCase();
    if (!q) return pecas;
    return pecas.filter(p => p.nome.toLowerCase().includes(q) || (p.categoria || "").toLowerCase().includes(q));
  }, [pecas, busca]);

  /**
   * Registra a passagem pelo ar.
   *
   * Chamado ao gerar a imagem E ao marcar o passo — depender só do botão seria
   * depender de ele lembrar, e no dia que esquecesse a agenda congelava e
   * ofereceria as mesmas peças para sempre.
   */
  const registrar = async (slot: number, tipo: string, productId?: string | null) => {
    await fetch("/api/admin/stories", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ slot, kind: tipo, productId: productId || null }),
    }).catch(() => {});
  };

  const marcar = async (p: Passo) => {
    setFeitos(s => new Set(s).add(p.slot));
    await registrar(p.slot, p.tipo, p.pecaId);
    router.refresh();
  };

  /*
   * QUAL FOTO VAI PARA O STORY.
   *
   * Guarda a escolha por peça, só enquanto a tela está aberta: é uma decisão
   * do momento de postar ("hoje quero o vermelho"), não um ajuste de
   * catálogo. Mudar a ordem das fotos do produto é outra tela e tem outro
   * efeito — mexe na vitrine inteira.
   */
  const [fotoEscolhida, setFotoEscolhida] = useState<Record<string, number>>({});

  /*
   * Troca a foto da peça ANTES de qualquer desenho. Assim nenhuma das
   * funções de gerar precisa saber que existe escolha: elas continuam
   * recebendo uma peça com um campo `foto`.
   */
  const comAFotoEscolhida = (p: Peca): Peca => {
    const lista = p.fotos?.length ? p.fotos : [p.foto];
    const i = fotoEscolhida[p.id] ?? 0;
    return { ...p, foto: lista[i] ?? p.foto };
  };

  const gerar = async (peca: Peca, passo?: Passo) => {
    setAviso(""); setOcupado(peca.id);
    try {
      const blob = await desenharStory(comAFotoEscolhida(peca));
      const onde = await enviarStory(blob, `story-${peca.nome.toLowerCase().replace(/\s+/g, "-")}`);
      setAviso(onde === "compartilhado"
        ? "Story gerado — escolhe o Instagram no menu que abriu."
        : "Story baixado. No computador o compartilhamento direto não existe: o arquivo foi para os downloads.");
      await registrar(passo?.slot ?? 0, "peca", peca.id);
    } catch (e) {
      setAviso(`Não deu para gerar: ${(e as Error).message}`);
    }
    setOcupado(null);
  };

  const gerarEnquete = async (a: Peca, b: Peca, passo: Passo) => {
    setAviso(""); setOcupado(`enquete-${a.id}`);
    try {
      const blob = await desenharEnquete(comAFotoEscolhida(a), comAFotoEscolhida(b));
      const onde = await enviarStory(blob, "enquete-access-fit");
      setAviso(onde === "compartilhado"
        ? "Enquete gerada — põe a enquete do Instagram por cima, opções 1 e 2."
        : "Enquete baixada. Posta e põe a enquete do Instagram por cima, opções 1 e 2.");
      await registrar(passo.slot, "enquete", null);
    } catch (e) {
      setAviso(`Não deu para gerar: ${(e as Error).message}`);
    }
    setOcupado(null);
  };

  /**
   * A imagem da abertura e a do fechamento: as duas com o logo da loja,
   * desenhos diferentes. A abertura abre o dia, o fechamento manda ela para
   * o direct — e um card só tentando fazer as duas coisas não faz nenhuma.
   */
  /*
   * O POST DE FEED DA PEÇA É OUTRO BOTÃO, não o mesmo.
   *
   * Story e feed não são a mesma imagem em dois tamanhos: o story some em
   * 24h e o post fica no perfil. Juntar os dois num clique faria ele postar
   * no feed toda peça que passa no roteiro do dia — e perfil com quatro
   * posts por dia é o que faz a seguidora silenciar a loja.
   */
  const gerarFeedDaPeca = async (pOriginal: Peca) => {
    const p = comAFotoEscolhida(pOriginal);
    setAviso(""); setOcupado(`feed-${p.id}`);
    try {
      const blob = await desenharFeedPeca({
        nome: p.nome, categoria: p.categoria, foto: p.foto,
        preco: p.preco, precoCheio: p.precoCheio, desconto: p.desconto,
      });
      const onde = await enviarStory(blob, `feed-${p.nome.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`);
      setAviso(onde === "compartilhado"
        ? "Imagem do feed gerada — escolhe o Instagram no menu que abriu."
        : "Imagem do feed baixada. Use o botão ao lado para copiar a legenda.");
    } catch (e) {
      setAviso(`Não deu para gerar: ${(e as Error).message}`);
    }
    setOcupado(null);
  };

  const gerarFotoDoPacote = async (pOriginal: Peca) => {
    const p = comAFotoEscolhida(pOriginal);
    setAviso(""); setOcupado(`pacote-${p.id}`);
    try {
      const blob = await desenharFotoDoPacote({
        nome: p.nome, categoria: p.categoria, foto: p.foto,
        preco: p.preco, precoCheio: p.precoCheio, desconto: p.desconto,
      });
      const onde = await enviarStory(blob, `pacote-${p.nome.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`);
      setAviso(onde === "compartilhado"
        ? "Imagem gerada — escolhe o Instagram no menu que abriu."
        : "Imagem baixada. É a peça ao fundo com o cartão por cima.");
    } catch (e) {
      setAviso(`Não deu para gerar: ${(e as Error).message}`);
    }
    setOcupado(null);
  };

  const copiarLegendaDaPeca = async (p: Peca) => {
    try {
      await navigator.clipboard.writeText(legendaDaPeca({
        nome: p.nome, preco: p.preco, precoCheio: p.precoCheio,
        desconto: p.desconto, categoria: p.categoria,
      }));
      setCopiado(p.id); setTimeout(() => setCopiado(null), 2600);
    } catch {
      setAviso("O navegador não deixou copiar a legenda.");
    }
  };

  const gerarCapa = async (passo: Passo) => {
    if (!passo.capa) return;
    setAviso(""); setOcupado(`capa-${passo.slot}`);
    try {
      /*
       * A abertura tem card próprio. O da capa mostrava as miniaturas das
       * peças do dia e dizia quantas eram — e ele não posta todas, então
       * aquele story prometia o que a sequência não entregava.
       */
      const blob = passo.tipo === "abertura"
        ? await desenharBomDia(passo.capa)
        : await desenharCapa(passo.capa);
      const onde = await enviarStory(blob, `${passo.tipo}-access-fit`);
      setAviso(onde === "compartilhado"
        ? "Imagem gerada — escolhe o Instagram no menu que abriu."
        : "Imagem baixada. No computador o compartilhamento direto não existe.");
      await registrar(passo.slot, passo.tipo, null);
    } catch (e) {
      setAviso(`Não deu para gerar: ${(e as Error).message}`);
    }
    setOcupado(null);
  };

  /** Os dois stories do vale: o que anuncia e o que explica. */
  const gerarVale = async (passo: Passo) => {
    setAviso(""); setOcupado(`vale-${passo.slot}`);
    try {
      const novidade = passo.tipo === "novidade";
      const blob = novidade ? await desenharNovidadeVale() : await desenharValePresente();
      const onde = await enviarStory(blob, novidade ? "novidade-vale-access-fit" : "vale-presente-access-fit");
      setAviso(onde === "compartilhado"
        ? "Imagem gerada — escolhe o Instagram e cola o link do vale no sticker."
        : "Imagem baixada. Posta e cola o link accessfit.com.br/vale-presente no sticker.");
      await registrar(passo.slot, passo.tipo, null);
    } catch (e) {
      setAviso(`Não deu para gerar: ${(e as Error).message}`);
    }
    setOcupado(null);
  };

  /**
   * O story do marco: quantos pedidos no ano.
   *
   * Fica fora do roteiro de propósito. O roteiro é a rotina de todo dia, e
   * isto acontece uma vez: enfiar no meio dos sete passos faria o dia
   * seguinte abrir pedindo para postar de novo o mesmo número.
   */
  const gerarMarco = async () => {
    setAviso(""); setOcupado("marco");
    try {
      const blob = await desenharMarco({
        quantidade: marco.pedidos, ano: marco.ano,
        agradecimento: "obrigada por cada um deles",
      });
      const onde = await enviarStory(blob, `marco-${marco.pedidos}-pedidos-${marco.ano}`);
      setAviso(onde === "compartilhado"
        ? "Imagem gerada — escolhe o Instagram."
        : "Imagem baixada. É só postar.");
    } catch (e) {
      setAviso(`Não deu para gerar: ${(e as Error).message}`);
    }
    setOcupado(null);
  };

  const copiar = async (texto: string, id: string) => {
    try { await navigator.clipboard.writeText(texto); setCopiado(id); setTimeout(() => setCopiado(null), 2000); }
    catch { prompt("Copie o texto:", texto); }
  };

  const total = roteiro.length;
  const prontos = Math.max(feitos.size, Math.min(postadosHoje, total));

  return (
    <div style={{ maxWidth: 820, margin: "0 auto",
      /* A folga embaixo é o dobro da altura do menu fixo do admin: sem ela o
         menu cobre o último botão e no celular ele fica inalcançável. */
      padding: "1.75rem 1.1rem 7rem", backgroundColor: "#FAF6EE", minHeight: "100vh" }}>
      <a href="/admin" style={{ color: "#b8891a", fontSize: "0.85rem", textDecoration: "none" }}>← Admin</a>

      <h1 style={{ color: "#1a1510", fontSize: "1.6rem", fontWeight: 900, margin: "0.2rem 0 0.2rem" }}>
        📱 {dia.nome}: {dia.tema}
      </h1>
      <p style={{ color: "#9a8060", fontSize: "0.85rem", lineHeight: 1.5, marginBottom: "0.9rem" }}>
        {total} stories, nesta ordem. {prontos > 0 ? `${prontos} de ${total} já foram.` : "Começa pelo 1."}
      </p>

      {/* ── a semana inteira, para ele saber o que vem ── */}
      <div style={{ display: "flex", gap: "0.3rem", overflowX: "auto", paddingBottom: "0.3rem", marginBottom: "1.1rem" }}>
        {semana.map(d => (
          <div key={d.nome} style={{
            flex: "1 0 auto", minWidth: 84, textAlign: "center", padding: "0.45rem 0.4rem",
            borderRadius: "0.6rem", backgroundColor: d.hoje ? "#1a1510" : "#fff",
            border: `1px solid ${d.hoje ? "#1a1510" : "rgba(140,100,20,0.14)"}`,
          }}>
            <div style={{ color: d.hoje ? "#e8c766" : "#9a8060", fontSize: "0.62rem", fontWeight: 900, letterSpacing: "0.08em", textTransform: "uppercase" }}>
              {d.nome}
            </div>
            <div style={{ color: d.hoje ? "#f6f1e6" : "#5a4a2a", fontSize: "0.68rem", lineHeight: 1.25, marginTop: "0.15rem" }}>
              {d.tema}
            </div>
          </div>
        ))}
      </div>

      {aviso && (
        <div style={{ ...CARTAO, padding: "0.8rem 1rem", marginBottom: "1.1rem", backgroundColor: "#fff8e1", borderColor: "rgba(184,137,26,0.4)", color: "#5a4a2a", fontSize: "0.83rem" }}>
          {aviso}
        </div>
      )}

      {/* ── o marco do ano: fora do roteiro, porque acontece uma vez ── */}
      {marco.pedidos > 0 && (
        <div data-bloco="marco" style={{ ...CARTAO, padding: "1rem 1.1rem", marginBottom: "1.1rem", borderColor: "rgba(184,137,26,0.45)", backgroundColor: "#fffdf6" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "0.75rem", flexWrap: "wrap" }}>
            <div>
              <div style={{ color: "#b8891a", fontSize: "0.66rem", fontWeight: 900, letterSpacing: "0.1em", textTransform: "uppercase" }}>
                Extra · marco do ano
              </div>
              <div style={{ color: "#1a1510", fontSize: "1.05rem", fontWeight: 900, marginTop: "0.15rem" }}>
                <span data-valor="marco">{marco.pedidos}</span> pedido{marco.pedidos === 1 ? "" : "s"} em {marco.ano}
              </div>
              <div style={{ color: "#9a8060", fontSize: "0.74rem", marginTop: "0.1rem" }}>
                Contado agora, direto dos pedidos. Cancelado não entra.
              </div>
            </div>
            <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
              <button onClick={gerarMarco} disabled={ocupado === "marco"} data-acao="gerar-marco"
                style={{ ...BOTAO, backgroundColor: "#b8891a", color: "#fff" }}>
                {ocupado === "marco" ? "montando…" : "Gerar story"}
              </button>
              <button onClick={() => copiar(legendaDoMarco(marco.pedidos, marco.ano), "marco")}
                data-acao="copiar-legenda-marco"
                style={{ ...BOTAO, backgroundColor: "transparent", border: "1px solid rgba(140,100,20,0.3)", color: "#9a8060" }}>
                {copiado === "marco" ? "copiada ✓" : "Copiar legenda"}
              </button>
            </div>
          </div>
        </div>
      )}

      <div style={{ display: "grid", gap: "0.7rem" }}>
        {roteiro.map((passo, idx) => {
          const p = passo.pecaId ? porId.get(passo.pecaId) : undefined;
          const duo = passo.dueloIds
            ? [porId.get(passo.dueloIds[0]), porId.get(passo.dueloIds[1])].filter(Boolean) as Peca[]
            : [];
          const temDuo = duo.length === 2;
          const feito = feitos.has(passo.slot);
          /*
            A instrução das quatro peças é a mesma frase. Repetida quatro
            vezes ela deixa de ser instrução e vira parede de texto — que é
            exatamente o que fazia ele não achar nada na tela antiga. Aparece
            na primeira e some nas iguais seguintes.
          */
          const instrucaoNova = idx === 0 || roteiro[idx - 1].instrucao !== passo.instrucao;

          return (
            <div key={passo.slot} style={{
              ...CARTAO, overflow: "hidden", opacity: feito ? 0.5 : 1,
              borderColor: feito ? "rgba(26,138,42,0.4)" : CARTAO.border,
            }}>
              <div style={{ display: "flex", gap: "0.8rem", padding: "0.85rem 1rem", alignItems: "flex-start" }}>
                <div style={{
                  flexShrink: 0, width: 30, height: 30, borderRadius: 999, display: "grid", placeItems: "center",
                  backgroundColor: feito ? "#1a8a2a" : "#1a1510", color: feito ? "#fff" : "#e8c766",
                  fontWeight: 900, fontSize: "0.82rem",
                }}>
                  {feito ? "✓" : passo.slot}
                </div>

                {p && !feito && (
                  <div style={{ flexShrink: 0 }}>
                    <img src={comAFotoEscolhida(p).foto} alt="" data-foto-do-passo={p.id}
                      style={{ width: 66, height: 88, objectFit: "cover", borderRadius: "0.6rem", display: "block" }} />
                    {/*
                      A FILEIRA DE CORES. Só aparece quando a peça tem mais de
                      uma foto — numa peça de foto única ela seria um enfeite
                      que não faz nada.
                    */}
                    {(p.fotos?.length ?? 0) > 1 && (
                      <div data-escolha-de-foto={p.id}
                        style={{ display: "flex", gap: 3, marginTop: 4, flexWrap: "wrap", width: 66 }}>
                        {p.fotos!.map((u, i) => {
                          const ativa = (fotoEscolhida[p.id] ?? 0) === i;
                          return (
                            <button key={u + i} type="button" title={`Foto ${i + 1}`}
                              data-foto-opcao={`${p.id}-${i}`} aria-pressed={ativa}
                              onClick={() => setFotoEscolhida(f => ({ ...f, [p.id]: i }))}
                              style={{
                                width: 19, height: 19, padding: 0, borderRadius: "0.3rem", cursor: "pointer",
                                border: ativa ? "2px solid #b8891a" : "1px solid rgba(140,100,20,0.3)",
                                backgroundImage: `url(${u})`, backgroundSize: "cover", backgroundPosition: "center",
                                opacity: ativa ? 1 : 0.65,
                              }} />
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
                {temDuo && !feito && (
                  <div style={{ display: "flex", gap: 2, flexShrink: 0 }}>
                    {duo.map((d, n) => (
                      <div key={d.id} style={{ position: "relative" }}>
                        <img src={d.foto} alt="" style={{ width: 46, height: 88, objectFit: "cover", borderRadius: n === 0 ? "0.6rem 0 0 0.6rem" : "0 0.6rem 0.6rem 0" }} />
                        <span style={{ position: "absolute", top: 3, left: "50%", transform: "translateX(-50%)", backgroundColor: "#e8c766", color: "#07060a", fontSize: "0.55rem", fontWeight: 900, width: 15, height: 15, borderRadius: 999, display: "grid", placeItems: "center" }}>
                          {n + 1}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "0.4rem", flexWrap: "wrap" }}>
                    <span style={{ color: "#9a8060", fontSize: "0.62rem", fontWeight: 900, letterSpacing: "0.08em", textTransform: "uppercase" }}>
                      {passo.etiqueta}
                    </span>
                    {p && <strong style={{ color: "#1a1510", fontSize: "0.86rem" }}>{p.nome}</strong>}
                    {temDuo && (
                      <strong style={{ color: "#1a1510", fontSize: "0.8rem" }}>
                        {duo[0].nome} <span style={{ color: "#9a8060", fontWeight: 600 }}>ou</span> {duo[1].nome}
                      </strong>
                    )}
                  </div>

                  {!feito && (
                    <>
                      {/* O aviso de repetição existe para ele não achar que é novidade. */}
                      {passo.avisoDeRepeticao && (
                        <div style={{ color: "#c08030", fontSize: "0.7rem", fontWeight: 700, marginTop: "0.25rem" }}>
                          ⚠ {passo.avisoDeRepeticao} — categoria pequena para {descanso} dias de descanso
                        </div>
                      )}
                      {instrucaoNova && (
                        <div style={{ color: "#9a8060", fontSize: "0.72rem", lineHeight: 1.45, margin: "0.3rem 0 0.45rem" }}>
                          {passo.instrucao}
                        </div>
                      )}
                      <div style={{ color: "#3a2a10", fontSize: "0.83rem", lineHeight: 1.5, backgroundColor: "#FAF6EE", padding: "0.55rem 0.7rem", borderRadius: "0.6rem" }}>
                        {passo.texto}
                      </div>

                      <div style={{ display: "flex", gap: "0.4rem", marginTop: "0.6rem", flexWrap: "wrap" }}>
                        {p && (
                          <button onClick={() => gerar(p, passo)} disabled={ocupado === p.id} data-passo="peca"
                            style={{ ...BOTAO, backgroundColor: "#b8891a", color: "#fff", cursor: ocupado === p.id ? "wait" : "pointer" }}>
                            {ocupado === p.id ? "montando…" : "Gerar imagem"}
                          </button>
                        )}
                        {p && (
                          <>
                            <button onClick={() => gerarFeedDaPeca(p)} disabled={ocupado === `feed-${p.id}`} data-feed="peca"
                              style={{ ...BOTAO, backgroundColor: "#1f5c3a", color: "#fff" }}>
                              {ocupado === `feed-${p.id}` ? "montando…" : "Post do feed"}
                            </button>
                            <button onClick={() => gerarFotoDoPacote(p)} disabled={ocupado === `pacote-${p.id}`} data-feed="pacote"
                              style={{ ...BOTAO, backgroundColor: "#7a4fb3", color: "#fff" }}>
                              {ocupado === `pacote-${p.id}` ? "montando…" : "Foto do pacote"}
                            </button>
                            <button onClick={() => copiarLegendaDaPeca(p)} data-feed="legenda"
                              style={{ ...BOTAO, backgroundColor: "#fff", color: "#5a4a2a", border: "1px solid rgba(140,100,20,0.35)" }}>
                              {copiado === p.id ? "✓ copiada" : "Legenda do feed"}
                            </button>
                          </>
                        )}
                        {(passo.tipo === "vale" || passo.tipo === "novidade") && (
                          <button onClick={() => gerarVale(passo)} disabled={ocupado === `vale-${passo.slot}`}
                            data-passo={passo.tipo}
                            style={{ ...BOTAO, backgroundColor: "#b3202f", color: "#fff" }}>
                            {ocupado === `vale-${passo.slot}` ? "montando…" : "Gerar imagem"}
                          </button>
                        )}
                        {passo.capa && (
                          <button onClick={() => gerarCapa(passo)} disabled={ocupado === `capa-${passo.slot}`}
                            data-passo={passo.tipo}
                            style={{ ...BOTAO, backgroundColor: "#b8891a", color: "#fff" }}>
                            {ocupado === `capa-${passo.slot}` ? "montando…" : "Gerar imagem"}
                          </button>
                        )}
                        {temDuo && (
                          <button onClick={() => gerarEnquete(duo[0], duo[1], passo)} disabled={ocupado === `enquete-${duo[0].id}`} data-passo="enquete"
                            style={{ ...BOTAO, backgroundColor: "#b8891a", color: "#fff" }}>
                            {ocupado === `enquete-${duo[0].id}` ? "montando…" : "Gerar imagem"}
                          </button>
                        )}
                        {/*
                          No story de peça o texto já está na imagem: ali o que
                          falta é o link do sticker, que faz a conversa chegar
                          com o nome da peça dentro. Onde não há imagem, o
                          texto é tudo o que ele tem.
                        */}
                        {(p || temDuo) ? (
                          <button onClick={() => copiar(
                            p ? whatsDaPeca(p.nome) : whatsDaEnquete(duo[0].nome, duo[1].nome), `zap-${passo.slot}`)}
                            style={{ ...BOTAO, fontWeight: 700, border: "1px solid rgba(37,211,102,0.5)", backgroundColor: "#eafaf0", color: "#0b6b35" }}>
                            {copiado === `zap-${passo.slot}` ? "✓ link copiado" : "Copiar link do WhatsApp"}
                          </button>
                        ) : (
                          <button onClick={() => copiar(passo.texto, `txt-${passo.slot}`)}
                            style={{ ...BOTAO, fontWeight: 700, border: "1px solid rgba(140,100,20,0.25)", backgroundColor: "#FAF6EE", color: "#5a4a2a" }}>
                            {copiado === `txt-${passo.slot}` ? "✓ copiado" : "Copiar texto"}
                          </button>
                        )}
                        <button onClick={() => marcar(passo)}
                          style={{ ...BOTAO, fontWeight: 700, background: "none", color: "#9a8060", textDecoration: "underline" }}>
                          postei
                        </button>
                      </div>
                    </>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* ── A grade das peças fica guardada: ela é a exceção, não o caminho ── */}
      <button onClick={() => setVerTodas(!verTodas)}
        style={{ width: "100%", marginTop: "1.25rem", padding: "0.8rem", borderRadius: "0.8rem", border: "1px dashed rgba(140,100,20,0.35)", backgroundColor: "transparent", color: "#9a8060", fontWeight: 700, fontSize: "0.82rem", cursor: "pointer" }}>
        {verTodas ? "▲ fechar" : `▼ Postar outra peça (${pecas.length} com foto)`}
      </button>

      {verTodas && (
        <div style={{ marginTop: "1rem" }}>
          <input value={busca} onChange={e => setBusca(e.target.value)}
            placeholder="🔍 Buscar peça ou categoria…"
            style={{ width: "100%", padding: "0.6rem 0.9rem", border: "1px solid rgba(140,100,20,0.25)", borderRadius: "0.7rem", fontSize: "0.85rem", backgroundColor: "#fff", outline: "none", marginBottom: "0.9rem" }} />
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(150px,1fr))", gap: "0.8rem" }}>
            {lista.map(p => (
              /*
                O cartão deixou de ser um <button> só. Ele envolvia a imagem e
                o texto inteiros, e botão dentro de botão é HTML inválido — não
                havia onde pendurar a escolha de cor. Agora o cartão é uma
                caixa: a foto gera o story, e a fileira de cores fica embaixo.
              */
              <div key={p.id} style={{ ...CARTAO, padding: 0, overflow: "hidden", textAlign: "left" }}>
                <button onClick={() => gerar(p)} disabled={ocupado === p.id}
                  style={{ display: "block", width: "100%", padding: 0, border: "none", background: "none",
                           textAlign: "left", cursor: ocupado === p.id ? "wait" : "pointer" }}>
                <div style={{ position: "relative", aspectRatio: "3/4", backgroundColor: "#f0e8d0" }}>
                  <img src={comAFotoEscolhida(p).foto} alt="" data-foto-da-grade={p.id}
                    style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                  {p.desconto > 0 && (
                    <span style={{ position: "absolute", top: 7, left: 7, backgroundColor: "#c04040", color: "#fff", fontSize: "0.6rem", fontWeight: 900, padding: "0.12rem 0.45rem", borderRadius: 999 }}>
                      -{p.desconto}%
                    </span>
                  )}
                  {p.estoque <= 2 && (
                    <span style={{ position: "absolute", top: 7, right: 7, backgroundColor: "#1a1510", color: "#e8c766", fontSize: "0.58rem", fontWeight: 900, padding: "0.12rem 0.45rem", borderRadius: 999 }}>
                      {p.estoque} un
                    </span>
                  )}
                </div>
                <div style={{ padding: "0.55rem 0.65rem" }}>
                  <div style={{ color: "#1a1510", fontWeight: 700, fontSize: "0.78rem", lineHeight: 1.25 }}>{p.nome}</div>
                  <div style={{ color: p.desconto > 0 ? "#c04040" : "#b8891a", fontWeight: 900, fontSize: "0.82rem", marginTop: "0.18rem" }}>
                    {moeda(p.preco)}
                    {p.desconto > 0 && (
                      <s style={{ color: "#b8a080", fontWeight: 600, fontSize: "0.7rem", marginLeft: "0.3rem" }}>{moeda(p.precoCheio)}</s>
                    )}
                  </div>
                </div>
                </button>
                {(p.fotos?.length ?? 0) > 1 && (
                  <div data-escolha-da-grade={p.id}
                    style={{ display: "flex", gap: 4, flexWrap: "wrap", padding: "0 0.65rem 0.6rem" }}>
                    {p.fotos!.map((u, i) => {
                      const ativa = (fotoEscolhida[p.id] ?? 0) === i;
                      return (
                        <button key={u + i} type="button" title={`Foto ${i + 1}`}
                          data-foto-opcao={`${p.id}-${i}`} aria-pressed={ativa}
                          onClick={() => setFotoEscolhida(f => ({ ...f, [p.id]: i }))}
                          style={{
                            width: 24, height: 24, padding: 0, borderRadius: "0.35rem", cursor: "pointer",
                            border: ativa ? "2px solid #b8891a" : "1px solid rgba(140,100,20,0.3)",
                            backgroundImage: `url(${u})`, backgroundSize: "cover", backgroundPosition: "center",
                            opacity: ativa ? 1 : 0.65,
                          }} />
                      );
                    })}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
