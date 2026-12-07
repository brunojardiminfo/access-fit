import { bastidorDoDia, saudacaoDoDia, type PecaDaPauta } from "@/lib/pauta";
import { natalAtivo, diasParaONatal } from "@/lib/natal";
import { sloganEmFrase } from "@/lib/valePresente";

/**
 * A agenda da semana: que categoria em que dia, e o roteiro de cada dia.
 *
 * POR QUE AGENDA E NÃO LISTA DE SUGESTÕES. A tela antiga entregava ideias
 * boas e deixava a escolha com ele — e escolher, todo dia, é o trabalho que
 * fazia o Instagram parar. Aqui o dia já está decidido: ele abre e executa.
 *
 * O QUE É FIXO E O QUE NÃO É. Fixo é o TIPO do dia (segunda é dia de
 * conjuntos) e a forma do roteiro. A PEÇA é resolvida na hora, com o estoque
 * de verdade — uma semana inteira gerada na segunda estaria mentindo na
 * quinta, quando a peça das "últimas 2" já esgotou.
 *
 * CATEGORIA PEQUENA NUNCA VAI SOZINHA. Quatro peças por dia numa categoria de
 * quatro repete toda semana. Jaquetas e Camisetas entram emparelhadas; o
 * sábado não tem categoria, é o dia das campeãs.
 */

export type DiaDaAgenda = {
  /** 0 = domingo, como o JavaScript conta. */
  diaDaSemana: number;
  nome: string;
  /** Vazio no sábado (campeãs) e no domingo (bastidor). */
  categorias: string[];
  tema: string;
  /** Quantas peças o dia pede. */
  pecas: number;
  /**
   * O desejo que fecha o bom dia daquele dia.
   *
   * Está aqui, e não numa lista paralela, porque é dado de dia da semana — e
   * o dia da semana já mora nesta tabela. Duas listas indexadas pelo mesmo
   * número é onde uma sai de ordem e ninguém percebe.
   *
   * A VOZ É INCLUSIVA, A CONSTRUÇÃO NÃO SE REPETE. "para nós" é a voz dele e
   * está nas duas frases que ele escreveu — mas nas sete seguidas virava
   * tique: ele leu a semana inteira de uma vez e foi a primeira coisa que
   * notou. Então só as duas dele terminam assim; as outras dizem a mesma
   * coisa por outro caminho ("a gente merece", "é nosso", "por aqui").
   *
   * O que não muda é não dizer "você": isso põe a loja do lado de quem vende
   * e quem lê do lado de quem compra. Sexta e sábado são mais soltas a
   * pedido dele — é quando ninguém quer ler desejo de bom dia formal.
   */
  frase: string;
};

export const AGENDA: DiaDaAgenda[] = [
  { diaDaSemana: 0, nome: "Domingo", categorias: [], tema: "Só bastidor", pecas: 0, frase: "domingo é pra descansar, e a gente merece" },
  { diaDaSemana: 1, nome: "Segunda", categorias: ["Conjuntos"], tema: "Dia de conjuntos", pecas: 4, frase: "que seja uma semana incrível para nós" },
  { diaDaSemana: 2, nome: "Terça", categorias: ["Tops", "Camisetas básicas"], tema: "O que usar em cima", pecas: 4, frase: "um excelente dia para nós" },
  { diaDaSemana: 3, nome: "Quarta", categorias: ["Leggings"], tema: "Dia de legging", pecas: 4, frase: "quarta já é meio caminho andado" },
  { diaDaSemana: 4, nome: "Quinta", categorias: ["Shorts"], tema: "Dia de short", pecas: 4, frase: "quinta com energia boa por aqui" },
  { diaDaSemana: 5, nome: "Sexta", categorias: ["Macaquinhos", "Macacão"], tema: "Vestiu e saiu", pecas: 4, frase: "sextou! que venha o fim de semana" },
  { diaDaSemana: 6, nome: "Sábado", categorias: [], tema: "As campeãs da semana", pecas: 4, frase: "sábado é nosso, bora aproveitar" },
];

/** O dia da agenda, no fuso de Brasília. */
export function diaDaAgenda(agora: Date = new Date()): DiaDaAgenda {
  const brasilia = new Date(agora.getTime() - 3 * 3600000);
  return AGENDA[brasilia.getUTCDay()];
}

export type PassoDoRoteiro = {
  /** 1 a 7: a ordem em que ele posta. */
  slot: number;
  tipo: "abertura" | "peca" | "enquete" | "fechamento" | "conversa" | "novidade" | "vale";
  etiqueta: string;
  /** O que ele precisa saber para executar sem pensar. */
  instrucao: string;
  texto: string;
  peca?: PecaDaPauta;
  duelo?: { a: PecaDaPauta; b: PecaDaPauta };
  /** Abertura e fechamento têm imagem própria, com o logo da loja. */
  capa?: { sobretitulo: string; titulo: string; subtitulo: string; chamada: string };
  /** Quando a peça já foi postada há pouco e mesmo assim precisou voltar. */
  avisoDeRepeticao?: string;
};

const DIA = 86400000;
export const DESCANSO_DA_PECA = 14;

/**
 * Escolhe as peças do dia: as que estão há mais tempo fora do ar primeiro.
 *
 * NÃO É SORTEIO. Sorteio devolve a mesma peça duas vezes na semana e some com
 * outra por um mês, e nenhum dos dois é visível para quem está postando. Aqui
 * a ordem é "nunca postada, depois a mais antiga" — o catálogo gira inteiro
 * sozinho, e sem ninguém precisar controlar nada.
 *
 * Quando a categoria é pequena demais para o dia, ele repete a menos recente e
 * DIZ que está repetindo, em vez de fingir que é novidade.
 */
export function pecasDoDia(
  candidatas: PecaDaPauta[],
  ultimoPost: Map<string, Date>,
  quantas: number,
  agora: Date = new Date(),
): { peca: PecaDaPauta; aviso?: string }[] {
  const quando = (p: PecaDaPauta) => ultimoPost.get(p.id)?.getTime() ?? 0;
  const ordenadas = [...candidatas].sort((a, b) => {
    const d = quando(a) - quando(b);
    return d !== 0 ? d : a.id.localeCompare(b.id);
  });

  return ordenadas.slice(0, quantas).map(peca => {
    const t = quando(peca);
    if (!t) return { peca };
    const dias = Math.floor((agora.getTime() - t) / DIA);
    return dias < DESCANSO_DA_PECA
      ? { peca, aviso: `repetindo: foi ao ar há ${dias === 0 ? "menos de um dia" : `${dias} dia${dias === 1 ? "" : "s"}`}` }
      : { peca };
  });
}

/** Duas peças da mesma categoria para a enquete, fora das que já abriram o dia. */
export function duploDoDia(
  candidatas: PecaDaPauta[],
  jaUsadas: Set<string>,
  ultimoPost: Map<string, Date>,
): { a: PecaDaPauta; b: PecaDaPauta } | null {
  const sobra = candidatas.filter(p => !jaUsadas.has(p.id));
  const fonte = sobra.length >= 2 ? sobra : candidatas;
  if (fonte.length < 2) return null;

  const porCategoria = new Map<string, PecaDaPauta[]>();
  for (const p of fonte) {
    const c = p.category?.name?.trim() || "";
    porCategoria.set(c, [...(porCategoria.get(c) || []), p]);
  }
  const grupo = [...porCategoria.values()].filter(l => l.length >= 2).sort((x, y) => y.length - x.length)[0];
  if (!grupo) return null;

  const quando = (p: PecaDaPauta) => ultimoPost.get(p.id)?.getTime() ?? 0;
  const [a, b] = [...grupo].sort((x, y) => quando(x) - quando(y) || x.id.localeCompare(y.id));
  return { a, b };
}

/** Segunda, quarta e sexta: os dias em que o lembrete do vale entra no roteiro. */
export const DIAS_DO_VALE = [1, 3, 5];

const moeda = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

/**
 * O roteiro do dia, numerado na ordem de postar.
 *
 * ABERTURA E FECHAMENTO NÃO SÃO ENFEITE. Sem a abertura, a seguidora cai no
 * meio de quatro fotos de roupa sem saber que é uma sequência e sai na
 * segunda. Sem o fechamento, ela gostou de uma peça e não sabe o que fazer
 * com isso — e "o que fazer com isso" é a venda.
 *
 * A ENQUETE FICA NO 6, não no fim: quem responde faz o Instagram entregar o
 * story de amanhã para mais gente, e no 7 metade já saiu.
 */
export function montarRoteiro(
  dia: DiaDaAgenda,
  doDia: PecaDaPauta[],
  todas: PecaDaPauta[],
  ultimoPost: Map<string, Date>,
  precoDe: (p: PecaDaPauta) => { preco: number; desconto: number },
  agora: Date = new Date(),
): PassoDoRoteiro[] {
  const passos: PassoDoRoteiro[] = [];
  const candidatas = doDia.length ? doDia : todas;

  if (dia.pecas === 0) {
    // Domingo: nenhuma peça. Perfil que vende sete dias por semana cansa.
    return [{
      slot: 1, tipo: "conversa", etiqueta: "Bastidor",
      instrucao: "Um story só, do que está acontecendo: a loja, a separação, o fim de semana. Sem peça, sem preço.",
      texto: bastidorDoDia(agora),
    }];
  }

  /*
   * A ABERTURA NÃO PROMETE MAIS NÚMERO NENHUM.
   *
   * Ela dizia "hoje é dia de LEGGINGS — 9 peças pra você escolher", com as
   * miniaturas das nove. Ele nunca usou esse story uma vez: não posta as
   * nove, posta as que couberem no dia, e aí a abertura mentia sobre o que
   * vinha a seguir. Agora é bom dia, o logo e — em dezembro — o Natal:
   * verdade em qualquer dia, poste ele quatro peças ou uma.
   */
  passos.push({
    slot: 1, tipo: "abertura", etiqueta: "Abertura",
    instrucao: "Imagem com o logo. Abre o dia e avisa que vem sequência, sem prometer quantas peças — você posta as que der.",
    texto: natalAtivo(agora)
      ? `Bom dia, ${saudacaoDoDia(agora)} 🎄 ${diasParaONatal(agora) <= 1 ? "É hoje" : `Faltam ${diasParaONatal(agora)} dias pro Natal`} — vem ver o que tem por aqui 👇`
      : `Bom dia, ${saudacaoDoDia(agora)} 💛 Vem ver o que tem por aqui hoje 👇`,
    capa: {
      sobretitulo: "bom dia,",
      titulo: saudacaoDoDia(agora),
      subtitulo: "",
      chamada: dia.frase,
    },
  });

  const escolhidas = pecasDoDia(candidatas, ultimoPost, dia.pecas, agora);
  escolhidas.forEach(({ peca, aviso }, i) => {
    const { preco, desconto } = precoDe(peca);
    passos.push({
      slot: 2 + i, tipo: "peca", etiqueta: `Peça ${i + 1}`,
      instrucao: desconto > 0
        ? "Imagem pronta. Cola o link do WhatsApp no sticker — com desconto, a dúvida dela é tamanho, não preço."
        : "Imagem pronta. Cola o link do WhatsApp no sticker.",
      texto: desconto > 0
        ? `${peca.name.trim()} com ${desconto}% OFF — ${moeda(preco)} 🖤`
        : `${peca.name.trim()} — ${moeda(preco)} 💛`,
      peca, avisoDeRepeticao: aviso,
    });
  });

  const duelo = duploDoDia(candidatas, new Set(escolhidas.map(e => e.peca.id)), ultimoPost);
  if (duelo) {
    passos.push({
      slot: 2 + escolhidas.length, tipo: "enquete", etiqueta: "Enquete",
      instrucao: "Põe a enquete do Instagram por cima, opções 1 e 2. Quem responde faz o story de amanhã alcançar mais gente.",
      texto: "Qual dessas duas você levaria? 👇 (a mais votada eu posto amanhã com um mimo)",
      duelo,
    });
  }

  /**
   * O vale-presente entra no roteiro enquanto o Natal durar.
   *
   * ANTES DO FECHAMENTO, não depois: o fechamento manda ela para o direct, e
   * o vale é justamente o motivo pelo qual alguém que não ia comprar nada
   * chama no direct em dezembro. Invertido, ela sai antes de saber que existe.
   *
   * UMA VEZ POR DIA, não a cada peça: anúncio repetido dentro da mesma
   * sequência de stories é o que faz a seguidora pular a sequência inteira
   * amanhã.
   */
  const noDiaDoVale = DIAS_DO_VALE.includes(dia.diaDaSemana);

  if (natalAtivo(agora)) {
    /*
      DOIS CARDS, NESTA ORDEM, E É A ORDEM QUE FAZ FUNCIONAR.
      O primeiro não explica nada: anuncia. "Novidade" é o que ainda segura o
      dedo de quem está passando story, porque promete informação que a pessoa
      não tem. O segundo explica, e só é lido por quem o primeiro fez parar.
      Invertido, o explicativo aparece para quem não pediu explicação nenhuma.
    */
    passos.push({
      slot: passos.length + 1, tipo: "novidade", etiqueta: "Novidade",
      instrucao: "Imagem pronta. Este é o card que faz parar — posta ele primeiro, e o próximo logo em seguida.",
      texto: `NOVIDADE 🎁 Agora a Access Fit tem vale-presente. ${sloganEmFrase()} — vem ver 👇`,
    });

  }

  /**
   * O LEMBRETE DO VALE TEM DIA MARCADO: segunda, quarta e sexta.
   *
   * Ele pediu "pelo menos uma 3 vezes por semana", e dia fixo é o que faz
   * isso acontecer sem ninguém decidir nada: ele abre a tela na segunda e o
   * card está lá. Todo dia seria anúncio demais — a seguidora que vê o mesmo
   * card sete dias seguidos passa a pular a sequência inteira. Nenhum dia
   * fixo vira "quando eu lembrar", que é não lembrar.
   *
   * NÃO EXPIRA COM O NATAL. O vale-presente é produto da loja, não enfeite
   * de dezembro: no dia 26 some a novidade e some a cor, e este lembrete
   * continua, porque aniversário e Dia das Mães também existem.
   */
  if (natalAtivo(agora) || noDiaDoVale) {
    passos.push({
      slot: passos.length + 1, tipo: "vale", etiqueta: "Vale-presente",
      instrucao: natalAtivo(agora)
        ? "Vai logo depois da novidade. Cola o link de accessfit.com.br/vale-presente no sticker — quem chegou aqui está decidindo um presente agora."
        : "Imagem pronta. Cola o link de accessfit.com.br/vale-presente no sticker. Entra toda segunda, quarta e sexta.",
      texto: "Quer presentear e não sabe o tamanho dela? 🎁 Vale-presente Access Fit: você escolhe o valor, ela escolhe a peça. Me chama no direct 💛",
    });
  }

  passos.push({
    slot: passos.length + 1, tipo: "fechamento", etiqueta: "Fechamento",
    instrucao: "Imagem com o logo. Fecha dizendo o que fazer — ela gostou de uma peça e sem isto não sabe o que fazer com isso.",
    texto: "Gostou de alguma? Me chama no direct que eu te digo o tamanho certo e já separo 💛",
    capa: {
      sobretitulo: "gostou de alguma?",
      titulo: "me chama no direct",
      subtitulo: "eu digo o tamanho certo e já separo",
      // "responde esse story" e não o endereço do site: responder o story ABRE
      // o direct, que é exatamente para onde esta imagem quer levar. O site já
      // está na assinatura embaixo — repetir ali seria dizer duas vezes a
      // mesma coisa e nenhuma vez o que fazer.
      chamada: "RESPONDE ESSE STORY 💛",
    },
  });

  return passos;
}
