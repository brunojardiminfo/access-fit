import { natalAtivo, diasParaONatal } from "@/lib/natal";
import { SLOGAN_DO_VALE } from "@/lib/valePresente";

/**
 * As legendas dos posts de feed, prontas para colar no Instagram.
 *
 * MORA AQUI E NÃO NUM ARQUIVO QUE EU MANDE UMA VEZ. A campanha vai até o
 * dia 25 e ele vai postar mais de uma vez; legenda mandada por conversa
 * serve hoje e some amanhã — e, pior, a contagem de dias nela estaria
 * errada no segundo post.
 *
 * É MONTADA NA HORA DE COPIAR, não quando a tela carregou: a aba do admin
 * fica aberta por horas, e "faltam 19 dias" copiado de uma tela aberta
 * ontem vai para o Instagram errado.
 *
 * SEM EMOJI NO MEIO DAS FRASES. Eles entram nos marcadores e no fecho; no
 * meio do texto quebram a leitura e envelhecem o post rápido.
 */
export function legendaDoVale(agora: Date = new Date()): string {
  const natal = natalAtivo(agora);
  const dias = diasParaONatal(agora);

  const abertura = natal
    ? `Chegou o Vale-Presente Access Fit — ${SLOGAN_DO_VALE}.`
    : `Vale-Presente Access Fit: ${SLOGAN_DO_VALE}.`;

  const prazo = !natal ? ""
    : dias <= 1
      ? "\n\nO Natal é hoje. Dá tempo: o voucher é digital e chega na hora."
      : dias <= 7
        ? `\n\nFaltam ${dias} dias pro Natal. O voucher é digital, então dá tempo até a última hora.`
        : `\n\nFaltam ${dias} dias pro Natal.`;

  return `${abertura}

Sabe aquela dúvida de sempre — será que ela veste M ou G? Com o vale-presente ela simplesmente não existe. Você escolhe o valor, ela escolhe a peça, o tamanho e a cor.

Como funciona:
🎁 Você escolhe quanto quer presentear
💬 A gente te manda o voucher pronto pra entregar
✨ Ela usa quando quiser, no site ou aqui no direct${prazo}

Chama no direct ou acessa accessfit.com.br/vale-presente 💛

#AccessFit #ValePresente #PresenteDeNatal #ModaFitness #FitnessFeminino #PortoAlegre #NatalAccessFit`;
}


/**
 * A legenda do post de uma peça.
 *
 * A IMAGEM JÁ DIZ NOME E PREÇO. Repetir os dois na primeira linha da legenda
 * é o erro mais comum de loja no feed: gasta a única linha que aparece antes
 * do "mais" com informação que a pessoa acabou de ler na foto. Então a
 * legenda começa pelo que a foto NÃO mostra — como a peça veste, para que
 * serve — e o preço entra depois, quando ela já quer saber.
 *
 * O TAMANHO NÃO É PERGUNTADO AQUI. "qual seu tamanho?" na legenda não gera
 * resposta: gera scroll. O convite é para o direct, onde ele responde.
 */
export function legendaDaPeca(
  { nome, preco, precoCheio, desconto, categoria }: {
    nome: string; preco: number; precoCheio: number; desconto: number; categoria?: string | null;
  },
  agora: Date = new Date(),
): string {
  const moeda = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  const natal = natalAtivo(agora);

  const valor = desconto > 0
    ? `De ${moeda(precoCheio)} por ${moeda(preco)} — ${desconto}% OFF.`
    : `${moeda(preco)}.`;

  const presente = natal
    ? "\n\nServe de presente também: se não souber o tamanho dela, tem vale-presente em accessfit.com.br/vale-presente."
    : "";

  return `${nome.trim()} ✨

${categoria ? `${categoria} que ` : "Peça que "}acompanha o movimento e não precisa de ajuste no meio do treino.

${valor}

Chama no direct que a gente te diz o tamanho certo e já separa 💛${presente}

#AccessFit #ModaFitness #FitnessFeminino #PortoAlegre${natal ? " #NatalAccessFit" : ""}`;
}

/**
 * A legenda do story do marco: o número do ano e o obrigada.
 *
 * O NÚMERO VEM DE FORA, do banco — esta função não inventa nenhum. Se um dia
 * alguém passar zero, não há marco para comemorar e a função diz isso em vez
 * de montar um texto sobre "0 pedidos".
 */
export function legendaDoMarco(quantidade: number, ano: number): string {
  if (!Number.isFinite(quantidade) || quantidade <= 0)
    return "Ainda não há pedidos suficientes no ano para esse story.";

  const plural = quantidade === 1 ? "pedido" : "pedidos";
  return [
    `${quantidade} ${plural} em ${ano}. 🤍`,
    "",
    "Cada um desses números é uma de vocês: escolhendo, mandando mensagem perguntando do tamanho, mandando foto depois de vestir. A gente abriu esse ano sem saber onde ia dar, e quem respondeu foram vocês.",
    "",
    "Obrigada por confiar na gente. De verdade.",
    "",
    "Que em breve a gente volte aqui com um número maior ainda. 🚀",
    "",
    "#accessfit #moldefitness #portoalegre",
  ].join("\n");
}
