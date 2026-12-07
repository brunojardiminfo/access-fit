/**
 * De onde a visitante veio, guardado até ela falar com a loja.
 *
 * O PROBLEMA QUE ISTO RESOLVE: ela clica no link da bio hoje, olha a
 * vitrine, fecha. Três dias depois volta e chama no WhatsApp. No momento do
 * clique no botão a URL não tem mais marcação nenhuma — a origem já se
 * perdeu duas navegações atrás. Sem guardar, todo lead vira "direto" e a
 * pergunta "o anúncio deu retorno?" não tem resposta.
 *
 * ÚLTIMO TOQUE VENCE. Se ela chega de novo por outro link marcado, a origem
 * nova substitui a antiga: foi aquele anúncio que a trouxe desta vez.
 *
 * TRINTA DIAS E EXPIRA. Marcação de três meses atrás creditaria ao anúncio
 * uma venda que veio de outro lugar, e aí o número engana em vez de informar.
 */

const CHAVE = "af_origem";
const JANELA = 30 * 86400000;

export type Origem = { origem: string; campanha?: string; em: number };

/** Nomes curtos, porque aparecem no cartão do funil. */
const LIMPA = (v: string) => v.trim().toLowerCase().replace(/[^a-z0-9_-]/g, "").slice(0, 24);

/**
 * Lê a marcação da URL e guarda. Chamada uma vez, quando a página abre.
 *
 * Aceita `origem` (o que a gente escreve nos links da loja) e `utm_source`
 * (o que a Meta acrescenta sozinha nos anúncios) — os dois existem no mundo
 * real e ignorar o segundo deixaria todo lead de anúncio sem origem.
 */
export function capturarOrigem(busca: string) {
  if (typeof localStorage === "undefined") return;
  try {
    const p = new URLSearchParams(busca);
    const bruta = p.get("origem") || p.get("utm_source");
    if (!bruta) return;
    const origem = LIMPA(bruta);
    if (!origem) return;
    const campanha = LIMPA(p.get("campanha") || p.get("utm_campaign") || "");
    const dados: Origem = { origem, em: Date.now(), ...(campanha ? { campanha } : {}) };
    localStorage.setItem(CHAVE, JSON.stringify(dados));
  } catch {
    /* navegador sem localStorage (aba anônima com dados bloqueados): segue sem origem */
  }
}

/** A origem guardada, se ainda estiver dentro da janela. */
export function origemGuardada(): Origem | null {
  if (typeof localStorage === "undefined") return null;
  try {
    const cru = localStorage.getItem(CHAVE);
    if (!cru) return null;
    const d = JSON.parse(cru) as Origem;
    if (!d?.origem || typeof d.em !== "number") return null;
    if (Date.now() - d.em > JANELA) { localStorage.removeItem(CHAVE); return null; }
    return d;
  } catch {
    return null;
  }
}

/** Os links que ele cola em cada lugar. */
export const LINKS_MARCADOS = [
  { rotulo: "Bio do Instagram",      caminho: "/",               origem: "bio" },
  { rotulo: "Figurinha de story",    caminho: "/",               origem: "story" },
  { rotulo: "Vale-presente na bio",  caminho: "/vale-presente",  origem: "bio-vale" },
  { rotulo: "Anúncio pago",          caminho: "/",               origem: "anuncio" },
] as const;

export function linkMarcado(base: string, caminho: string, origem: string) {
  return `${base.replace(/\/$/, "")}${caminho}${caminho.includes("?") ? "&" : "?"}origem=${origem}`;
}
