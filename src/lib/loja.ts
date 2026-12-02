/**
 * Os dados da loja que aparecem em link e mensagem.
 *
 * O número estava escrito à mão em sete arquivos. Enquanto ele não muda isso
 * não incomoda; no dia em que mudar, seis lugares continuam mandando a
 * cliente para o número velho e ninguém percebe — porque link errado não dá
 * erro, só silêncio. O código novo lê daqui.
 */
export const WHATSAPP_DA_LOJA = "5551986596705";

/**
 * A chave Pix que aparece na página do vale-presente.
 *
 * NÃO É O NÚMERO DO WHATSAPP DA LOJA. São dois números diferentes, e eu
 * cheguei a trocar um pelo outro: o Pix cai no 51997228290, enquanto o
 * 51986596705 é o WhatsApp de atendimento (WHATSAPP_DA_LOJA, acima). Chave
 * errada não dá erro em lugar nenhum — o dinheiro cai na conta de outra
 * pessoa, e quem descobre é a cliente, depois de pagar.
 */
export const PIX_DA_LOJA = "51997228290";
export const PIX_FORMATADO = "(51) 99722-8290";
/**
 * O nome que o banco mostra quando a cliente digita a chave.
 *
 * TEM DE SER O NOME DA CONTA, não o da loja. O app do banco mostra o titular
 * real antes de confirmar; se a página disser "Access Fit" e o banco disser
 * outro nome, a cliente conclui que errou a chave — ou que é golpe — e não
 * paga. O nome da loja entra entre parênteses só para ligar as duas coisas.
 */
export const TITULAR_DO_PIX = "Bruno Jardim Paulino";
export const TITULAR_EXPLICADO = "Bruno Jardim Paulino (Access Fit)";

/**
 * O link que vai no sticker de link do story.
 *
 * O GANHO NÃO É O TOQUE A MENOS DELA, É O QUE CHEGA PARA ELE. Sem isto o
 * direct abre com "oi" e ele responde "oi, qual peça?" — duas mensagens para
 * descobrir o que ela já sabia. Com o nome da peça na mensagem, a primeira
 * frase dela já diz qual peça, e ele responde preço e tamanho de uma vez.
 */
export function linkDoWhats(mensagem: string): string {
  return `https://wa.me/${WHATSAPP_DA_LOJA}?text=${encodeURIComponent(mensagem)}`;
}

export function whatsDaPeca(nome: string): string {
  return linkDoWhats(`Oi! Vi a ${nome.trim()} no story e queria mais informações 💛`);
}

export function whatsDaEnquete(a: string, b: string): string {
  return linkDoWhats(`Oi! Vi a enquete no story e queria saber mais sobre a ${a.trim()} e a ${b.trim()} 💛`);
}
