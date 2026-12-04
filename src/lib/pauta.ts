/**
 * O vocabulário da agenda: o que é uma peça, e o que dizer quando não há peça.
 *
 * ESTE ARQUIVO ERA UM GERADOR DE IDEIAS. Ele montava dez sugestões a partir do
 * banco — "restam 2", "parada há 400 dias", "40% off" — e a tela pedia que o
 * Bruno escolhesse entre elas. A agenda (src/lib/agenda.ts) tomou o lugar
 * daquilo: o dia já vem decidido, e escolher deixou de ser tarefa dele.
 *
 * Ficou o que a agenda ainda usa. O resto foi embora em vez de continuar aqui
 * parecendo vivo — código morto que compila é o que faz alguém, daqui a seis
 * meses, mudar a regra no lugar que não roda.
 */

export type PecaDaPauta = {
  id: string; name: string; slug: string; price: number; images: string;
  stock: number; createdAt: Date | string; restockedAt: Date | string | null;
  onSale?: boolean; saleDiscount?: number | null; saleBlocked?: boolean;
  category?: { name: string } | null;
};

/**
 * Domingo: a prova de que a loja é gente, não vitrine.
 *
 * É o conteúdo mais fácil de fazer — foto do que já está acontecendo — e o
 * que mais constrói confiança em quem ainda não comprou. Gira pela data em
 * vez de sorteio, para o domingo de hoje ser o mesmo se ele abrir a tela duas
 * vezes.
 */
export const BASTIDORES: string[] = [
  "Domingo por aqui ✨ Semana nova vem com novidade — fica de olho 💛",
  "Separando os pedidos da semana 📦 Cada peça conferida uma a uma antes de sair.",
  "Print do feedback de quem já está usando 💛 Nada que eu falar vende mais que isso.",
  "Fim de semana por aqui. Obrigada a cada uma que confiou 💛",
  "Chegou coisa nova essa semana 👀 Segunda eu mostro tudo.",
];

/**
 * Como a loja chama quem está do outro lado, no bom dia de cada manhã.
 *
 * Ele pediu "bom dia Divas, bom dia Deusas, bom dia Amores — cada dia uma
 * diferente". São sete, e a lista é curta de propósito: quem acompanha todo
 * dia percebe a repetição de uma lista longa tanto quanto a de uma curta, e
 * palavra forçada para encher lista soa pior do que palavra repetida.
 *
 * GIRA PELA DATA, não por sorteio: ele pode gerar a imagem duas vezes na
 * mesma manhã — se saísse diferente da primeira, ele postaria uma coisa e
 * teria visto outra.
 *
 * Não gira pelo dia DA SEMANA: aí "Divas" seria para sempre segunda-feira, e
 * quem só acompanha às segundas nunca veria outra palavra.
 */
/*
 * SEIS, E SEIS NÃO É NÚMERO REDONDO POR ACASO.
 *
 * Com SETE a lista encaixa na semana: girando um por dia, toda segunda-feira
 * cai na mesma palavra, para sempre. Quem acompanha só às segundas via
 * "Divas" e mais nada — exatamente o que a rotação existia para evitar. Seis
 * não divide a semana, então cada dia da semana anda uma palavra por semana e
 * em seis semanas passa por todas.
 *
 * Quem pegou isso foi o teste, não eu: a primeira versão tinha sete e eu só
 * vi o defeito porque a asserção imprimiu "Divas Divas Divas Divas".
 */
export const SAUDACOES = [
  "Divas", "Deusas", "Amores", "Lindas", "Guerreiras", "Rainhas",
];

export function saudacaoDoDia(agora: Date = new Date()): string {
  // dias corridos desde a época, no fuso de Brasília: avança de um em um,
  // inclusive na virada do mês. O dia DO MÊS saltaria de 31 para 1 e repetiria
  // a palavra em dois dias seguidos.
  const dias = Math.floor((agora.getTime() - 3 * 3600000) / 86400000);
  return SAUDACOES[((dias % SAUDACOES.length) + SAUDACOES.length) % SAUDACOES.length];
}

export function bastidorDoDia(agora: Date = new Date()): string {
  const dia = new Date(agora.getTime() - 3 * 3600000).getUTCDate();
  return BASTIDORES[dia % BASTIDORES.length];
}
