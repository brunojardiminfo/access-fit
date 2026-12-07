import { natalAtivo, diasParaONatal } from "@/lib/natal";
import { SLOGAN_DO_VALE } from "@/lib/valePresente";

/**
 * A legenda do post do vale-presente, pronta para colar no Instagram.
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
