/**
 * Lead sem ler o WhatsApp.
 *
 * O CAMINHO GRATUITO DE VERDADE. Ler as mensagens exigiria a API oficial
 * (paga, e o número sai do celular) ou uma biblioteca não oficial que
 * automatiza o WhatsApp Web — essa é grátis, mas viola os termos da Meta, o
 * risco é o número da loja ser banido, e ela precisa de uma máquina ligada
 * 24h, coisa que a Vercel não é.
 *
 * Então não se lê a conversa: registra-se a INTENÇÃO, no clique, antes de o
 * WhatsApp abrir. Quem clicou, de qual página, sobre qual peça, a que horas.
 * Isso é tudo o que o funil precisa para ter o cartão esperando quando a
 * mensagem chegar — e não custa nada nem arrisca o número.
 *
 * O QUE ISTO NÃO PEGA, e é honesto dizer: mensagem que chega direto do
 * Instagram, sem passar pelo site. Essas continuam entrando à mão.
 */

import { origemGuardada } from "@/lib/origem";

export type OrigemDoLead =
  | "peca" | "vale" | "voucher" | "checkout" | "home" | "cadastro" | "barra" | "lancamento";

type Dados = {
  origem: OrigemDoLead;
  pecaId?: string;
  pecaNome?: string;
  valor?: number;
};

/**
 * Avisa o servidor e NÃO espera resposta.
 *
 * sendBeacon porque este clique abre o WhatsApp em seguida: no celular o
 * navegador congela ou descarrega a aba assim que o aplicativo assume a
 * tela, e um fetch comum morreria no meio. O beacon é entregue pelo
 * navegador mesmo depois da página sair.
 *
 * Nunca lança: registrar lead não pode impedir ninguém de falar com a loja.
 */
export function registrarLead(dados: Dados) {
  if (typeof navigator === "undefined") return;
  try {
    /*
     * A origem guardada vai junto. Ela foi capturada quando a visitante
     * chegou pelo link marcado, que pode ter sido dias atrás e em outra
     * página — neste clique a URL já não tem marcação nenhuma.
     */
    const marcada = origemGuardada();
    const corpo = JSON.stringify({
      ...dados,
      pagina: location.pathname,
      veioDe: marcada?.origem,
      campanha: marcada?.campanha,
    });
    if (navigator.sendBeacon) {
      navigator.sendBeacon("/api/lead", new Blob([corpo], { type: "application/json" }));
      return;
    }
    // navegador antigo: tenta e segue a vida
    void fetch("/api/lead", {
      method: "POST", body: corpo, keepalive: true,
      headers: { "Content-Type": "application/json" },
    }).catch(() => undefined);
  } catch {
    /* um lead perdido não vale uma venda perdida */
  }
}
