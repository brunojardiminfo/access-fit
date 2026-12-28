/**
 * O verão da loja — como a Black November e o Natal foram.
 *
 * ANÚNCIO, NÃO PREÇO. A estação decide a cara da home e quais peças abrem a
 * vitrine. Desconto continua sendo marcado peça a peça no SALE: misturar as
 * duas coisas foi o que deixou dezembro dando 31% de desconto médio sem nada
 * anunciando.
 *
 * SOME SOZINHA, no fim de março. Decoração de estação esquecida no ar diz
 * "ninguém cuida desta loja" mais alto do que qualquer coisa que a loja
 * escreva sobre si mesma — foi o motivo de o Natal nascer com data de fim, e
 * vale igual aqui.
 */

const INICIO = new Date("2026-12-26T00:00:00-03:00");
const FIM = new Date("2027-03-20T23:59:59-03:00");

export const ANO = 2027;

export function veraoAtivo(agora: Date = new Date()): boolean {
  return agora >= INICIO && agora <= FIM;
}

/**
 * As peças que abrem a vitrine no verão, na ordem em que aparecem.
 *
 * ESCOLHIDAS A DEDO, e não por uma regra. "Mais vendidas" traria o que já
 * vende sozinho; "novidades" traria o que acabou de chegar, que nem sempre é
 * de verão. Esta é a seleção da loja para a estação, e trocar é editar esta
 * lista — por isso ela mora aqui em cima, legível, e não escondida numa
 * consulta.
 *
 * PEÇA FORA DE ESTOQUE OU APAGADA SIMPLESMENTE NÃO ENTRA. A seção se monta
 * com o que sobrar e some inteira se não sobrar nada: uma vitrine de verão
 * com buraco no meio é pior do que não ter vitrine de verão.
 */
export const SELECAO_DE_VERAO = [
  "top-milano",
  "short-milano",
  "top-aline",
  "top-speed",
  "short-aline",
] as const;

export const CHAMADA = {
  selo: `Verão ${ANO}`,
  titulo: "Leve no corpo,",
  destaque: "firme no treino",
  subtitulo:
    "Tecido que respira, cós que não desce e cor que aguenta sol. A seleção de verão da Access Fit.",
  secao: "Seleção de verão",
  secaoSub: "As peças que a gente escolheu para encarar o calor.",
};

/**
 * OS VÍDEOS DA VITRINE, por slug.
 *
 * Mapa num arquivo, não coluna no banco. Não é preguiça: trocar o vídeo de
 * uma peça vira um commit, que sobe sozinho pela Vercel, em vez de um SQL
 * que o Bruno tem que rodar no Neon na mão. Enquanto forem cinco peças
 * escolhidas a dedo, o arquivo é o lugar certo. Se um dia cada peça tiver o
 * seu, aí sim vira coluna.
 *
 * O cartaz (poster) é o primeiro quadro do próprio vídeo. Sem ele o cartão
 * abre preto enquanto o vídeo carrega, e um buraco preto no topo da home é
 * pior do que não ter vídeo nenhum.
 */
export const VIDEOS_DE_VERAO: Record<string, { video: string; poster: string }> = {
  "top-milano": { video: "/videos/top-milano.mp4", poster: "/videos/top-milano.jpg" },
};
