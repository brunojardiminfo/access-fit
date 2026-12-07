/**
 * O Pixel da Meta: o que o anúncio precisa saber para parar de ser às cegas.
 *
 * SEM O PIXEL, ANUNCIAR É PAGAR PARA ADIVINHAR. A Meta otimiza a entrega
 * pelo que acontece DEPOIS do clique — quem comprou, quem só olhou. Sem esse
 * retorno ela entrega para quem clica, não para quem compra, e os dois
 * públicos não são o mesmo. É por isso que vale instalar antes de ter
 * campanha: o Pixel precisa de algumas semanas de histórico para a primeira
 * campanha já começar sabendo alguma coisa.
 *
 * INERTE ENQUANTO NÃO HOUVER ID. Sem NEXT_PUBLIC_META_PIXEL_ID nada é
 * carregado e nenhuma função faz nada — o site não quebra e nada é enviado
 * para a Meta. É de propósito: o ID é dele, sai da conta dele, e inventar um
 * mandaria dados da loja para o Pixel de um estranho.
 */

export const PIXEL_ID = process.env.NEXT_PUBLIC_META_PIXEL_ID?.trim() || "";
export const pixelLigado = () => PIXEL_ID.length > 0;

type Janela = Window & { fbq?: (...a: unknown[]) => void };

/*
 * Os eventos de clique (AddToCart, Purchase) não passam pelo layout: eles
 * chamam fbq direto. Mas se o layout não carregou o Pixel — porque é o dono
 * navegando — `fbq` nem existe, e as funções abaixo saem sem fazer nada. A
 * regra de "quem mexe na loja não é público da loja" vale de graça aqui.
 */

/**
 * Dispara um evento padrão da Meta.
 *
 * Silencioso quando o Pixel não existe ou ainda não carregou: evento de
 * marketing não pode derrubar um checkout. O try/catch não é preguiça — é a
 * regra de que nada daqui pode impedir uma venda de ser registrada.
 */
export function evento(nome: string, dados?: Record<string, unknown>) {
  if (!pixelLigado() || typeof window === "undefined") return;
  try {
    (window as Janela).fbq?.("track", nome, dados);
  } catch {
    /* um evento perdido não é motivo para quebrar a página */
  }
}

/** Evento que não existe no catálogo da Meta (vale-presente, por exemplo). */
export function eventoProprio(nome: string, dados?: Record<string, unknown>) {
  if (!pixelLigado() || typeof window === "undefined") return;
  try {
    (window as Janela).fbq?.("trackCustom", nome, dados);
  } catch { /* idem */ }
}

/** O que a Meta precisa para saber quanto vale cada compra. */
export const emReais = (valor: number) => ({ value: Number(valor.toFixed(2)), currency: "BRL" });
