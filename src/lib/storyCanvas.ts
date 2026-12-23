/**
 * Monta o story 1080×1920 no navegador, em canvas.
 *
 * POR QUE NO NAVEGADOR E NÃO NO SERVIDOR. O Bruno pediu sem custos novos.
 * Desenhar aqui não gasta função da Vercel nem serviço de imagem: o celular
 * dele faz a conta. O Cloudinary serve as fotos com `access-control-allow-origin: *`,
 * então o canvas consegue LER os pixels e exportar o arquivo — sem isso o
 * `toBlob` falharia com o canvas "sujo" e nada disso funcionaria.
 *
 * O ALVO É O COMPARTILHAMENTO DIRETO. O problema dele é procurar a foto na
 * galeria. Gerar a imagem e abrir o menu de compartilhar do celular corta a
 * galeria inteira do caminho: da tela do admin para o Instagram, sem escala.
 */

export type PecaDoStory = {
  nome: string;
  categoria?: string | null;
  foto: string;
  preco: number;
  precoCheio: number;
  desconto: number;
};

const L = 1080, A = 1920;
import { natalAtivo, diasParaONatal } from "@/lib/natal";
import { SLOGAN_DO_VALE } from "@/lib/valePresente";

/**
 * As cores do story mudam com a época.
 *
 * O PRETO ERA DA BLACK. Preto com dourado é a assinatura visual da Black
 * Friday — em dezembro ele faz o story parecer promoção atrasada, que é o
 * contrário do que a loja quer dizer no Natal. Na janela do Natal o fundo
 * vira vinho e o acento ganha o vermelho; fora dela tudo volta ao de sempre,
 * sozinho, no dia 26.
 *
 * É LIDO NA HORA DE DESENHAR, não no carregamento do módulo: o admin fica
 * aberto por horas, e uma constante congelada na virada do dia 25 desenharia
 * Natal no dia 26.
 */
/** O fundo em rgba, para os véus acompanharem a cor da época. */
function veuDoFundo(fundo: string, alfa: number) {
  const n = parseInt(fundo.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alfa})`;
}

function paleta() {
  return natalAtivo()
    ? { ouro: "#e8c766", fundo: "#2a0e14", acento: "#b3202f", claro: "#f6f1e6", natal: true }
    : { ouro: "#e8c766", fundo: "#07060a", acento: "#e8c766", claro: "#f6f1e6", natal: false };
}

/**
 * Pinta o fundo da época.
 *
 * O PRIMEIRO VINHO QUE EU TENTEI NÃO RESOLVIA: escuro demais, continuava
 * lendo como o preto da Black. Só vi isso gerando a imagem e olhando — no
 * código os dois eram "cores diferentes". Agora é um degradê de vinho para
 * verde: ninguém confunde isso com Black Friday, e as duas cores são as
 * mesmas da faixa e da home, para as três peças da campanha lerem como uma.
 */
function pintarFundo(ctx: CanvasRenderingContext2D) {
  const { fundo, natal } = paleta();
  if (!natal) {
    ctx.fillStyle = fundo;
    ctx.fillRect(0, 0, L, A);
    return;
  }
  const g = ctx.createLinearGradient(0, 0, L * 0.35, A);
  g.addColorStop(0, "#3d111b");
  g.addColorStop(0.52, "#241016");
  g.addColorStop(1, "#102a1d");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, L, A);
}

/** Carrega a imagem já pronta para o canvas ler os pixels dela. */
function carregar(src: string): Promise<HTMLImageElement> {
  return new Promise((ok, erro) => {
    const img = new Image();
    // Sem isto o canvas fica "sujo" e o toBlob lança — a imagem até desenha,
    // mas não dá para exportar, que é justamente o ponto.
    img.crossOrigin = "anonymous";
    img.onload = () => ok(img);
    img.onerror = () => erro(new Error("não deu para carregar a foto"));
    img.src = src;
  });
}

const moeda = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

/** Texto que não estoura a largura: diminui a fonte até caber. */
/**
 * Escreve encolhendo até caber na largura dada.
 *
 * `fonte` existe porque o cartão da caixa usa a serifada em itálico: sem
 * ela, a função trocava a fonte por Inter no meio do desenho e o cartão
 * saía com a frase na tipografia errada — sem erro nenhum, só errado.
 */
function escreverCabendo(
  ctx: CanvasRenderingContext2D, texto: string, x: number, y: number,
  larguraMax: number, tamanhoInicial: number, peso: number | string = 900,
  fonte = "Inter, system-ui, sans-serif",
) {
  let t = tamanhoInicial;
  do {
    ctx.font = `${peso} ${t}px ${fonte}`;
    if (ctx.measureText(texto).width <= larguraMax) break;
    t -= 4;
  } while (t > 28);
  ctx.fillText(texto, x, y);
  return t;
}

type Area = { x: number; y: number; w: number; h: number };

/**
 * A peça INTEIRA dentro da área, sobre uma cópia desfocada dela mesma.
 *
 * Cortar para preencher decapitava a modelo nas fotos verticais — num story
 * que vende roupa, a roupa tem que caber na tela. O desfoque atrás existe só
 * para a sobra não virar faixa preta.
 */
function pecaNaArea(ctx: CanvasRenderingContext2D, foto: HTMLImageElement, area: Area) {
  const escalaFundo = Math.max(area.w / foto.width, area.h / foto.height);
  ctx.save();
  ctx.beginPath(); ctx.rect(area.x, area.y, area.w, area.h); ctx.clip();
  // `filter` do canvas não existe em todo navegador: sem ele o fundo fica só
  // escurecido, que continua legível.
  try { ctx.filter = "blur(36px) brightness(0.45)"; } catch { /* segue sem desfoque */ }
  ctx.drawImage(foto,
    area.x + (area.w - foto.width * escalaFundo) / 2 - 40,
    area.y + (area.h - foto.height * escalaFundo) / 2 - 40,
    foto.width * escalaFundo + 80, foto.height * escalaFundo + 80);
  ctx.filter = "none";

  const escala = Math.min(area.w / foto.width, area.h / foto.height);
  ctx.drawImage(foto,
    area.x + (area.w - foto.width * escala) / 2,
    area.y + (area.h - foto.height * escala) / 2,
    foto.width * escala, foto.height * escala);
  ctx.restore();
}

/**
 * A peça PREENCHENDO a área, cortada só dos lados.
 *
 * Na enquete cada coluna é alta e estreita (540×1060), e a foto é quase
 * quadrada: colocá-la inteira deixava metade da coluna em borrão cinza, e a
 * peça — que é o que se está escolhendo — aparecia pequena no meio. Aqui a
 * escala é mandada pela ALTURA, então o corpo cabe de cima a baixo e o corte
 * acontece nas laterais, onde só tem fundo de estúdio.
 *
 * Quando a foto é alta demais para isso (mais estreita que a coluna), cai no
 * corte vertical puxado para cima, que é onde está o rosto.
 */
function pecaPreenchendo(ctx: CanvasRenderingContext2D, foto: HTMLImageElement, area: Area) {
  const escala = Math.max(area.w / foto.width, area.h / foto.height);
  const larg = foto.width * escala, alt = foto.height * escala;
  ctx.save();
  ctx.beginPath(); ctx.rect(area.x, area.y, area.w, area.h); ctx.clip();
  ctx.drawImage(foto,
    area.x + (area.w - larg) / 2,
    // 35% da sobra em cima e 65% embaixo: corta pé antes de cortar cabeça
    area.y + (area.h - alt) * 0.35,
    larg, alt);
  ctx.restore();
}

/**
 * O enfeite de Natal, por cima de tudo.
 *
 * MOLDURA E BRILHOS, NÃO GUIRLANDA. A tentação é pôr pinheiro, sino e boneco
 * de neve — e aí o story vira cartão de Natal genérico, igual ao de qualquer
 * loja, e a roupa deixa de ser o assunto. Uma moldura fina dourada e alguns
 * brilhos dizem "é Natal" em meio segundo sem disputar com a peça.
 *
 * OS BRILHOS FICAM NAS BORDAS, nunca no meio: o meio é onde está o corpo da
 * modelo e o preço. Enfeite em cima da informação é enfeite que atrapalha.
 *
 * NEVE NÃO ENTRA. Natal em Porto Alegre é 35 graus — floco de neve numa loja
 * de roupa fitness de verão é a decoração dizendo uma coisa e a peça dizendo
 * outra.
 *
 * Posições fixas, não sorteadas: dois stories gerados seguidos têm que sair
 * iguais, senão ele gera de novo achando que mudou alguma coisa.
 */
function brilho(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, cor: string) {
  ctx.save();
  ctx.fillStyle = cor;
  ctx.beginPath();
  // estrela de quatro pontas, desenhada com curvas: lê como brilho, não como asterisco
  ctx.moveTo(x, y - r);
  ctx.quadraticCurveTo(x + r * 0.18, y - r * 0.18, x + r, y);
  ctx.quadraticCurveTo(x + r * 0.18, y + r * 0.18, x, y + r);
  ctx.quadraticCurveTo(x - r * 0.18, y + r * 0.18, x - r, y);
  ctx.quadraticCurveTo(x - r * 0.18, y - r * 0.18, x, y - r);
  ctx.fill();
  ctx.restore();
}

/**
 * @param topoDaFoto true quando a foto da peça ocupa o alto da imagem — aí os
 * brilhos de cima não entram. Brilho dourado sobre a modelo não enfeita, suja:
 * a peça é o assunto, e nada pode disputar com ela.
 */
/**
 * A etiqueta de presente pendurada no canto de cima, à direita.
 *
 * O selo de desconto já ocupa a esquerda. Esta é a única coisa que entra
 * SOBRE a foto, e por isso vai no canto: é onde a peça não está em nenhuma
 * das fotos do catálogo (a modelo fica centrada). Pendurada por um fio
 * dourado, inclinada, para ler como etiqueta de presente e não como selo.
 */
function etiquetaDePresente(ctx: CanvasRenderingContext2D, px = L - 86, py = 92) {
  const { acento, ouro, claro, natal } = paleta();
  if (!natal) return;

  /*
   * DUAS LINHAS, nao uma. "🎁 NATAL ACCESS FIT" em linha unica passava de 430px
   * de etiqueta no topo da foto — enfeite daquele tamanho deixa de ser enfeite
   * e vira o assunto. Empilhado, a etiqueta fica estreita e ainda ganha a
   * proporcao de etiqueta de verdade, mais alta do que larga.
   */
  const linha1 = "🎁 NATAL", linha2 = "ACCESS FIT";
  ctx.save();
  ctx.font = "900 34px Inter, system-ui, sans-serif";
  const l1 = ctx.measureText(linha1).width;
  ctx.font = "700 30px Inter, system-ui, sans-serif";
  ctx.letterSpacing = "6px";
  const l2 = ctx.measureText(linha2).width;
  ctx.letterSpacing = "0px";
  const larg = Math.max(l1, l2) + 68;
  const alt = 132;
  /*
   * SEM FIO. A primeira versão pendurava a etiqueta por um fio dourado que
   * subia até a borda. Sobre a foto aquilo não leu como barbante: leu como
   * risco. O furo já basta para a forma dizer "etiqueta".
   */
  ctx.translate(px, py);
  ctx.rotate(-7 * Math.PI / 180);

  // a etiqueta propriamente dita, ancorada pelo canto de cima à direita
  const x = -larg, y = 0;
  ctx.fillStyle = acento;
  ctx.beginPath(); ctx.roundRect(x, y, larg, alt, 18); ctx.fill();
  ctx.strokeStyle = ouro; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.roundRect(x + 6, y + 6, larg - 12, alt - 12, 13); ctx.stroke();
  // o furo do barbante
  ctx.fillStyle = ouro;
  ctx.beginPath(); ctx.arc(x + larg - 26, y + alt / 2, 8, 0, Math.PI * 2); ctx.fill();

  const meio = x + (larg - 26) / 2;
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillStyle = claro;
  ctx.font = "900 34px Inter, system-ui, sans-serif";
  ctx.fillText(linha1, meio, y + 48);
  ctx.fillStyle = ouro;
  ctx.font = "700 30px Inter, system-ui, sans-serif";
  ctx.letterSpacing = "6px";
  ctx.fillText(linha2, meio + 3, y + 90);
  ctx.letterSpacing = "0px";
  ctx.restore();
}

function enfeitarNatal(ctx: CanvasRenderingContext2D, topoDaFoto = false) {
  const { ouro, natal } = paleta();
  if (!natal) return;

  // moldura fina, afastada da borda para não sumir no corte do Instagram
  ctx.save();
  ctx.strokeStyle = `${ouro}59`;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(34, 34, L - 68, A - 68, 28);
  ctx.stroke();
  ctx.restore();

  const noAlto: [number, number, number, number][] = [
    [120, 150, 26, 0.85], [205, 92, 13, 0.5], [92, 250, 11, 0.45],
    [960, 150, 26, 0.85], [875, 92, 13, 0.5], [988, 250, 11, 0.45],
  ];
  const embaixo: [number, number, number, number][] = [
    [110, A - 180, 20, 0.6], [196, A - 110, 11, 0.4],
    [970, A - 180, 20, 0.6], [884, A - 110, 11, 0.4],
  ];
  const brilhos = topoDaFoto ? embaixo : [...noAlto, ...embaixo];
  for (const [x, y, r, a] of brilhos) brilho(ctx, x, y, r, `${ouro}${Math.round(a * 255).toString(16).padStart(2, "0")}`);
}

/** Logo no canto e o endereço embaixo — o rodapé é igual nos dois formatos. */
function assinatura(ctx: CanvasRenderingContext2D, logo: HTMLImageElement | null) {
  if (logo) {
    const d = 112;
    ctx.save();
    ctx.beginPath();
    ctx.arc(L - 64 - d / 2, A - 118 - d / 2, d / 2, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(logo, L - 64 - d, A - 118 - d, d, d);
    ctx.restore();
  }
  ctx.fillStyle = "rgba(246,241,230,0.6)";
  ctx.font = "700 34px Inter, system-ui, sans-serif";
  ctx.letterSpacing = "4px";
  ctx.fillText("ACCESSFIT.COM.BR", 64, A - 92);
  ctx.letterSpacing = "0px";
}

export async function desenharStory(peca: PecaDoStory): Promise<Blob> {
  await prepararFontes();

  const canvas = document.createElement("canvas");
  canvas.width = L; canvas.height = A;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas indisponível");

  const { ouro: OURO, fundo: PRETO, acento: ACENTO } = paleta();
  pintarFundo(ctx);

  const [foto, logo] = await Promise.all([
    carregar(peca.foto),
    carregar("/logo-story.png").catch(() => null as any),
  ]);

  /**
   * A peça aparece INTEIRA, sobre ela mesma desfocada.
   *
   * Cortar para preencher decapitava a modelo nas fotos verticais — num story
   * que vende roupa, a roupa tem que caber na tela.
   */
  pecaNaArea(ctx, foto, { x: 0, y: 0, w: L, h: Math.round(A * 0.74) });

  // véu para o texto descolar da foto
  const veu = ctx.createLinearGradient(0, A * 0.50, 0, A);
  veu.addColorStop(0, veuDoFundo(PRETO, 0));
  veu.addColorStop(0.42, veuDoFundo(PRETO, 0.85));
  veu.addColorStop(1, PRETO);
  ctx.fillStyle = veu;
  ctx.fillRect(0, A * 0.50, L, A * 0.50);

  // selo do desconto — vermelho no Natal, dourado no resto do ano
  if (peca.desconto > 0) {
    const texto = `${peca.desconto}% OFF`;
    ctx.font = "900 46px Inter, system-ui, sans-serif";
    const larg = ctx.measureText(texto).width + 76;
    const x = 64, y = 74, h = 92;
    ctx.fillStyle = ACENTO;
    ctx.beginPath(); ctx.roundRect(x, y, larg, h, 46); ctx.fill();
    ctx.fillStyle = ACENTO === OURO ? PRETO : "#fff";
    ctx.textBaseline = "middle";
    ctx.fillText(texto, x + 38, y + h / 2 + 2);
  }

  // nome e categoria
  ctx.textBaseline = "alphabetic";
  let y = Math.round(A * 0.805);
  if (peca.categoria) {
    ctx.fillStyle = OURO;
    ctx.font = "700 32px Inter, system-ui, sans-serif";
    ctx.letterSpacing = "6px";
    ctx.fillText(peca.categoria.toUpperCase(), 64, y - 70);
    ctx.letterSpacing = "0px";
  }
  ctx.fillStyle = "#f6f1e6";
  escreverCabendo(ctx, peca.nome.trim(), 64, y, L - 128, 84);

  // preço: o novo grande, o antigo riscado ao lado
  y += 112;
  ctx.fillStyle = peca.desconto > 0 ? OURO : "#f6f1e6";
  ctx.font = "900 110px Inter, system-ui, sans-serif";
  const txtPreco = moeda(peca.preco);
  ctx.fillText(txtPreco, 64, y);

  if (peca.desconto > 0) {
    const larguraPreco = ctx.measureText(txtPreco).width;
    ctx.font = "600 44px Inter, system-ui, sans-serif";
    ctx.fillStyle = "rgba(246,241,230,0.55)";
    const antigo = moeda(peca.precoCheio);
    const xAntigo = 64 + larguraPreco + 28;
    ctx.fillText(antigo, xAntigo, y - 14);
    const w = ctx.measureText(antigo).width;
    ctx.strokeStyle = "rgba(246,241,230,0.55)";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(xAntigo, y - 28); ctx.lineTo(xAntigo + w, y - 28); ctx.stroke();
  }

  assinatura(ctx, logo);

  etiquetaDePresente(ctx);
  enfeitarNatal(ctx, true);

  return await new Promise<Blob>((ok, erro) =>
    canvas.toBlob(b => (b ? ok(b) : erro(new Error("não deu para gerar a imagem"))), "image/jpeg", 0.92));
}

/**
 * Manda o story para onde o celular souber mandar.
 *
 * `navigator.share` com arquivo é o que corta a galeria do caminho: abre o
 * menu do sistema e o Instagram está lá. No computador isso não existe, então
 * cai no download — e o retorno diz qual dos dois aconteceu, para a tela
 * poder explicar o que fazer em seguida.
 */
export async function enviarStory(blob: Blob, nome: string): Promise<"compartilhado" | "baixado"> {
  const arquivo = new File([blob], `${nome}.jpg`, { type: "image/jpeg" });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };

  if (nav.canShare?.({ files: [arquivo] })) {
    try {
      await navigator.share({ files: [arquivo] });
      return "compartilhado";
    } catch (e) {
      // Cancelar não é erro: a pessoa desistiu, e baixar por cima seria
      // encher a galeria dela de arquivo que ela não quis.
      if ((e as Error)?.name === "AbortError") return "compartilhado";
    }
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = `${nome}.jpg`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return "baixado";
}

/**
 * A enquete: duas peças da mesma categoria, lado a lado.
 *
 * POR QUE LADO A LADO E NÃO UMA EM CIMA DA OUTRA. A enquete do Instagram tem
 * dois botões, um à esquerda e outro à direita. A imagem imita essa divisão,
 * então o "1" da foto é o "1" do botão sem ninguém precisar explicar. Empilhar
 * obrigaria a seguidora a traduzir "de cima" para "esquerda" antes de votar, e
 * cada segundo de tradução é um voto a menos.
 *
 * MESMA CATEGORIA, de propósito: "legging preta ou legging verde" é escolha;
 * "legging ou top" é pergunta sem resposta, porque as duas servem para coisas
 * diferentes.
 *
 * O PREÇO FICA. Sem ele a enquete vira brincadeira; com ele, quem votou já
 * sabe quanto custa o que escolheu.
 */
export async function desenharEnquete(
  a: PecaDoStory, b: PecaDoStory, titulo = "QUAL VOCÊ LEVARIA?",
): Promise<Blob> {
  await prepararFontes();

  const canvas = document.createElement("canvas");
  canvas.width = L; canvas.height = A;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas indisponível");

  const { ouro: OURO, fundo: PRETO, acento: ACENTO } = paleta();
  void ACENTO;
  pintarFundo(ctx);

  const [fa, fb, logo] = await Promise.all([
    carregar(a.foto), carregar(b.foto),
    carregar("/logo-story.png").catch(() => null as any),
  ]);

  // ── título ──
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  if (a.categoria) {
    ctx.fillStyle = OURO;
    ctx.font = "700 30px Inter, system-ui, sans-serif";
    ctx.letterSpacing = "8px";
    ctx.fillText(a.categoria.toUpperCase(), L / 2, 150);
    ctx.letterSpacing = "0px";
  }
  ctx.fillStyle = "#f6f1e6";
  escreverCabendo(ctx, titulo, L / 2, 232, L - 120, 78);

  // ── as duas colunas ──
  const topo = 290, alturaFoto = 1060, meio = L / 2;
  pecaPreenchendo(ctx, fa, { x: 0, y: topo, w: meio, h: alturaFoto });
  pecaPreenchendo(ctx, fb, { x: meio, y: topo, w: meio, h: alturaFoto });

  /**
   * O véu fica no PÉ das colunas, não na cabeça.
   *
   * Os números nasceram no topo e o "2" caiu bem em cima do rosto da modelo.
   * Embaixo é fundo de estúdio em praticamente toda foto de catálogo, então
   * ali o número não tapa nada do que se está escolhendo.
   */
  const base = topo + alturaFoto;
  const veuPe = ctx.createLinearGradient(0, base - 240, 0, base);
  veuPe.addColorStop(0, veuDoFundo(PRETO, 0));
  veuPe.addColorStop(1, veuDoFundo(PRETO, 0.8));
  ctx.fillStyle = veuPe;
  ctx.fillRect(0, base - 240, L, 240);

  // risco de ouro separando: sem ele as duas fotos viram uma só
  ctx.strokeStyle = OURO; ctx.lineWidth = 6;
  ctx.beginPath(); ctx.moveTo(meio, topo); ctx.lineTo(meio, topo + alturaFoto); ctx.stroke();

  // ── o número de cada lado, no mesmo lugar dos botões da enquete ──
  for (const [i, x] of [[1, meio / 2], [2, meio + meio / 2]] as const) {
    const r = 62, cy = topo + alturaFoto - 88;
    ctx.fillStyle = OURO;
    ctx.beginPath(); ctx.arc(x, cy, r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = PRETO;
    ctx.font = "900 70px Inter, system-ui, sans-serif";
    ctx.textBaseline = "middle";
    ctx.fillText(String(i), x, cy + 3);
    ctx.textBaseline = "alphabetic";
  }

  // ── nome e preço de cada uma ──
  for (const [peca, x] of [[a, meio / 2], [b, meio + meio / 2]] as const) {
    let y = topo + alturaFoto + 92;
    ctx.fillStyle = "#f6f1e6";
    escreverCabendo(ctx, peca.nome.trim(), x, y, meio - 70, 52, 800);

    y += 86;
    ctx.fillStyle = peca.desconto > 0 ? OURO : "#f6f1e6";
    ctx.font = "900 68px Inter, system-ui, sans-serif";
    ctx.fillText(moeda(peca.preco), x, y);

    if (peca.desconto > 0) {
      ctx.font = "600 34px Inter, system-ui, sans-serif";
      ctx.fillStyle = "rgba(246,241,230,0.55)";
      const antigo = moeda(peca.precoCheio);
      ctx.fillText(antigo, x, y + 50);
      const w = ctx.measureText(antigo).width;
      ctx.strokeStyle = "rgba(246,241,230,0.55)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(x - w / 2, y + 38); ctx.lineTo(x + w / 2, y + 38); ctx.stroke();
    }
  }

  // ── a chamada para votar ──
  ctx.fillStyle = "rgba(246,241,230,0.75)";
  ctx.font = "700 36px Inter, system-ui, sans-serif";
  ctx.fillText("vota aí na enquete 👆", L / 2, A - 190);

  ctx.textAlign = "left";
  assinatura(ctx, logo);

  enfeitarNatal(ctx, true);

  return await new Promise<Blob>((ok, erro) =>
    canvas.toBlob(b2 => (b2 ? ok(b2) : erro(new Error("não deu para gerar a imagem"))), "image/jpeg", 0.92));
}

/**
 * A capa do dia: logo, o tema e as peças que vêm a seguir.
 *
 * POR QUE A ABERTURA PRECISA DE IMAGEM PRÓPRIA. Sem ela a sequência começa
 * numa foto de roupa, e quem abre não sabe que está entrando numa sequência —
 * acha que é mais um story solto e passa. A capa diz "tem mais aqui", e é o
 * que faz a pessoa ficar até o 7.
 *
 * AS MINIATURAS NÃO SÃO ENFEITE: são a promessa. Quatro quadradinhos do que
 * vem a seguir fazem a seguidora esperar pela que ela já gostou, em vez de
 * sair no segundo story.
 */
/**
 * Garante que as fontes estão carregadas ANTES de desenhar.
 *
 * O canvas desenha síncrono: se o peso 900 ainda não chegou na hora do
 * fillText, ele usa o que tiver e segue em frente, sem erro nenhum. O
 * resultado é um card com a tipografia errada que parece apenas "meio
 * estranho" — e foi assim que estes cards saíram até agora, porque o
 * next/font só busca cada peso quando alguém pede.
 */
async function prepararFontes() {
  if (typeof document === "undefined" || !document.fonts) return;
  const faces = [
    "900 100px Inter", "800 36px Inter", "700 32px Inter",
    "600 42px Inter", "500 44px Inter",
    'italic 400 104px "Playfair Display"', '400 44px "Playfair Display"',
  ];
  await Promise.all(faces.map(f => document.fonts.load(f).catch(() => undefined)));
  await document.fonts.ready;
}

/**
 * Quebra um texto em linhas que caibam na largura dada.
 *
 * A frase do dia vem da agenda e muda de tamanho conforme o dia — "um
 * excelente dia para nós" cabe numa linha, "que seja uma semana incrível
 * para nós" não cabe. Encolher a fonte até caber faria a terça ter letra
 * maior que a segunda, e aí o card muda de peso de um dia para o outro.
 */
function quebrarEmLinhas(ctx: CanvasRenderingContext2D, texto: string, larguraMax: number): string[] {
  const palavras = texto.split(" ");
  const linhas: string[] = [];
  let atual = "";
  for (const p of palavras) {
    const tentativa = atual ? `${atual} ${p}` : p;
    if (ctx.measureText(tentativa).width <= larguraMax || !atual) atual = tentativa;
    else { linhas.push(atual); atual = p; }
  }
  if (atual) linhas.push(atual);
  return linhas;
}

/**
 * Quebra em linhas de tamanhos parecidos, em vez de encher a primeira.
 *
 * "que seja uma semana incrível para nós" enche a primeira linha e deixa
 * "nós" sozinho na segunda. Palavra órfã é o defeito que mais entrega um
 * card como não-diagramado — mais do que fonte ou cor.
 *
 * Acha, por bisseção, a MENOR largura que ainda dá o mesmo número de linhas:
 * nessa largura o texto se distribui sozinho.
 */
function quebrarEquilibrado(ctx: CanvasRenderingContext2D, texto: string, larguraMax: number): string[] {
  const alvo = quebrarEmLinhas(ctx, texto, larguraMax).length;
  if (alvo < 2) return [texto];
  let estreito = 0, largo = larguraMax;
  for (let i = 0; i < 24; i++) {
    const meio = (estreito + largo) / 2;
    if (quebrarEmLinhas(ctx, texto, meio).length <= alvo) largo = meio;
    else estreito = meio;
  }
  return quebrarEmLinhas(ctx, texto, largo);
}

/** Um losango pequeno: o ponto que separa dois fios sem virar enfeite. */
function diamante(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, cor: string) {
  ctx.save();
  ctx.fillStyle = cor;
  ctx.beginPath();
  ctx.moveTo(x, y - r); ctx.lineTo(x + r, y); ctx.lineTo(x, y + r); ctx.lineTo(x - r, y);
  ctx.closePath(); ctx.fill();
  ctx.restore();
}

/** Fio fino com um losango no meio: a régua que separa o bloco do resto. */
function fioComLosango(ctx: CanvasRenderingContext2D, y: number, largura: number, cor: string) {
  const meio = L / 2, vao = 26;
  ctx.save();
  ctx.strokeStyle = cor; ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(meio - largura / 2, y); ctx.lineTo(meio - vao, y);
  ctx.moveTo(meio + vao, y); ctx.lineTo(meio + largura / 2, y);
  ctx.stroke();
  ctx.restore();
  diamante(ctx, meio, y, 8, cor);
}

/**
 * A abertura do dia: a loja dando bom dia.
 *
 * O QUE SAIU E POR QUE. Primeiro ela dizia "hoje é dia de LEGGINGS — 9 peças
 * pra você escolher", com as miniaturas das nove: ele não posta as nove, e um
 * card que mente sobre o próximo card é pior do que card nenhum.
 *
 * A segunda versão já era bom dia, mas em Inter nos três tamanhos, tudo
 * centralizado e igualmente espaçado — e ele disse, com razão, que dava para
 * ver que não tinha sido feito por gente. É um diagnóstico certo: composição
 * sem hierarquia é o que todo gerador devolve.
 *
 * O QUE ESTA FAZ DIFERENTE, e é só isso:
 *  1. DUAS FAMÍLIAS. "bom dia," em serifada itálica minúscula contra a palavra
 *     em sans pesada maiúscula. Contraste de família é o que separa um card
 *     desenhado de um card empilhado — mais do que qualquer enfeite.
 *  2. UM SALTO DE ESCALA GRANDE, não três médios. A palavra é quase o dobro
 *     do "bom dia,", e tudo o mais é pequeno. Três tamanhos parecidos leem
 *     como indecisão.
 *  3. FIO E LOSANGO em vez de caixa. A pílula vermelha gorda da versão
 *     anterior gritava; um fio de dois pixels organiza sem gritar.
 *  4. A COR APARECE UMA VEZ SÓ: o número de dias, em vermelho, no meio de uma
 *     linha creme. Vermelho em tudo não destaca nada.
 */
export async function desenharBomDia(
  { sobretitulo, titulo, chamada }: {
    sobretitulo: string; titulo: string; subtitulo?: string; chamada: string;
  },
): Promise<Blob> {
  await prepararFontes();

  const canvas = document.createElement("canvas");
  canvas.width = L; canvas.height = A;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas indisponível");

  const { ouro: OURO, claro: CLARO, acento: ACENTO, natal } = paleta();
  pintarFundo(ctx);

  const logo = await carregar("/logo-story.png").catch(() => null as unknown as HTMLImageElement);

  const halo = ctx.createRadialGradient(L / 2, 500, 30, L / 2, 500, 560);
  halo.addColorStop(0, "rgba(232,199,102,0.20)");
  halo.addColorStop(1, "rgba(232,199,102,0)");
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, L, 1100);

  // o logo como marca, não como herói: menor do que era, com dois anéis finos
  if (logo) {
    const d = 230;
    ctx.save();
    ctx.beginPath(); ctx.arc(L / 2, 500, d / 2, 0, Math.PI * 2); ctx.clip();
    ctx.drawImage(logo, (L - d) / 2, 500 - d / 2, d, d);
    ctx.restore();
    ctx.strokeStyle = `${OURO}73`; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(L / 2, 500, d / 2 + 14, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = `${OURO}2e`; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(L / 2, 500, d / 2 + 30, 0, Math.PI * 2); ctx.stroke();
  }

  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";

  // ── o bloco: "bom dia," pequeno e inclinado, a palavra grande e firme ──
  ctx.fillStyle = OURO;
  ctx.font = 'italic 400 104px "Playfair Display", Georgia, serif';
  ctx.fillText(sobretitulo, L / 2, 870);

  ctx.fillStyle = CLARO;
  ctx.letterSpacing = "10px";
  escreverCabendo(ctx, titulo.toUpperCase(), L / 2 + 5, 1070, L - 230, 168);
  ctx.letterSpacing = "0px";

  fioComLosango(ctx, 1168, 420, `${OURO}80`);

  // ── o Natal, numa linha só, com a cor num lugar só ──
  if (natal) {
    const d = diasParaONatal();
    ctx.font = "700 32px Inter, system-ui, sans-serif";
    ctx.letterSpacing = "8px";
    if (d <= 1) {
      ctx.fillStyle = ACENTO;
      ctx.fillText("O NATAL É HOJE", L / 2, 1302);
    } else {
      /*
       * Medido em três pedaços para o número sair vermelho no meio de uma
       * linha creme. fillText centralizado não daria isso: cada pedaço
       * precisa saber onde o anterior terminou.
       */
      const a = "FALTAM ", n = String(d), b = " DIAS PARA O NATAL";
      const wa = ctx.measureText(a).width, wn = ctx.measureText(n).width, wb = ctx.measureText(b).width;
      const x0 = (L - (wa + wn + wb)) / 2;
      ctx.textAlign = "left";
      ctx.fillStyle = `${CLARO}cc`; ctx.fillText(a, x0, 1302);
      ctx.fillStyle = ACENTO;     ctx.fillText(n, x0 + wa, 1302);
      ctx.fillStyle = `${CLARO}cc`; ctx.fillText(b, x0 + wa + wn, 1302);
      ctx.textAlign = "center";
    }
    ctx.letterSpacing = "0px";
  }

  // ── o desejo do dia, na mesma voz do "bom dia," ──
  /*
   * Na serifada itálica de novo, e não em caixa alta espaçada: isto é a loja
   * falando, não um rótulo. Caixa alta seria a loja gritando um desejo, que
   * é contraditório.
   */
  ctx.font = 'italic 400 54px "Playfair Display", Georgia, serif';
  ctx.fillStyle = `${CLARO}e0`;
  const linhas = quebrarEquilibrado(ctx, chamada, L - 260);
  const yFrase = natal ? 1452 : 1370;
  linhas.forEach((linha, i) => ctx.fillText(linha, L / 2, yFrase + i * 72));

  /*
   * O SITE SAI DO RODAPÉ. Ali embaixo é onde o Instagram põe a barra de
   * responder, e ele contou que o endereço simplesmente não aparecia. Sobe
   * para logo abaixo da frase, bem dentro da área visível.
   *
   * E sem o logo de assinatura: ele já é a primeira coisa do card, grande,
   * no alto. Repetir embaixo era redundância que agora nem seria vista.
   */
  ctx.fillStyle = `${OURO}99`;
  ctx.font = "700 26px Inter, system-ui, sans-serif";
  ctx.letterSpacing = "10px";
  /*
   * TRAVADO EM 1620, não solto depois da última linha. A frase de segunda
   * ocupa duas linhas e empurrava o endereço para 1672 — de volta para
   * dentro da faixa que a barra de responder cobre, que é o defeito que
   * esta mudança veio consertar. 1620 fica acima dela nas duas situações.
   */
  ctx.fillText("ACCESSFIT.COM.BR", L / 2 + 5,
               Math.min(yFrase + linhas.length * 72 + 76, 1620));
  ctx.letterSpacing = "0px";

  ctx.textAlign = "left";
  enfeitarNatal(ctx);

  return await new Promise<Blob>((ok, erro) =>
    canvas.toBlob(b => (b ? ok(b) : erro(new Error("não deu para gerar a imagem"))), "image/jpeg", 0.92));
}

export async function desenharCapa(
  { sobretitulo, titulo, subtitulo, chamada }: {
    sobretitulo: string; titulo: string; subtitulo: string; chamada: string;
  },
): Promise<Blob> {
  await prepararFontes();

  const canvas = document.createElement("canvas");
  canvas.width = L; canvas.height = A;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas indisponível");

  const { ouro: OURO, fundo: PRETO, acento: ACENTO } = paleta();
  void ACENTO;
  pintarFundo(ctx);

  const logo = await carregar("/logo-story.png").catch(() => null as unknown as HTMLImageElement);

  // brilho dourado atrás do logo, para o preto não ficar chapado
  const brilho = ctx.createRadialGradient(L / 2, 560, 40, L / 2, 560, 620);
  brilho.addColorStop(0, "rgba(232,199,102,0.22)");
  brilho.addColorStop(1, "rgba(232,199,102,0)");
  ctx.fillStyle = brilho;
  ctx.fillRect(0, 0, L, 1200);

  if (logo) {
    const d = 400;
    ctx.save();
    ctx.beginPath(); ctx.arc(L / 2, 560, d / 2, 0, Math.PI * 2); ctx.clip();
    ctx.drawImage(logo, (L - d) / 2, 560 - d / 2, d, d);
    ctx.restore();
    ctx.strokeStyle = "rgba(232,199,102,0.45)";
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(L / 2, 560, d / 2 + 16, 0, Math.PI * 2); ctx.stroke();
  }

  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";

  ctx.fillStyle = OURO;
  ctx.font = "700 32px Inter, system-ui, sans-serif";
  ctx.letterSpacing = "10px";
  ctx.fillText(sobretitulo.toUpperCase(), L / 2, 940);
  ctx.letterSpacing = "0px";

  ctx.fillStyle = "#f6f1e6";
  escreverCabendo(ctx, titulo.toUpperCase(), L / 2, 1052, L - 110, 96);

  ctx.fillStyle = "rgba(246,241,230,0.72)";
  ctx.font = "600 40px Inter, system-ui, sans-serif";
  ctx.fillText(subtitulo, L / 2, 1130);

  ctx.fillStyle = OURO;
  ctx.font = "900 44px Inter, system-ui, sans-serif";
  ctx.fillText(chamada, L / 2, 1420);

  ctx.textAlign = "left";
  assinatura(ctx, logo);

  enfeitarNatal(ctx);

  return await new Promise<Blob>((ok, erro) =>
    canvas.toBlob(b => (b ? ok(b) : erro(new Error("não deu para gerar a imagem"))), "image/jpeg", 0.92));
}

/**
 * O story do vale-presente.
 *
 * O QUE ELE PRECISA VENCER. Quem assiste não está procurando vale-presente —
 * está passando o dedo. A primeira linha tem que nomear o problema que ela
 * TEM ("não sei o tamanho dela") antes de oferecer a solução, senão "vale-
 * presente" lê como anúncio e some no próximo toque.
 *
 * TRÊS MOTIVOS, NÃO SETE. A tela do story some em cinco segundos; lista longa
 * não é lida, é pulada. Ficaram os três que respondem as três objeções reais:
 * erro de tamanho, prazo e como entregar.
 *
 * O ENDEREÇO APARECE ESCRITO, porque nem todo story leva link e o print
 * circula no WhatsApp depois — onde não existe "arrasta pra cima".
 */
/**
 * O vale-presente no formato do feed, não no do story.
 *
 * 1080x1350 (4:5), que é o que ocupa mais tela na linha do tempo. MAS a
 * grade do perfil corta isso num quadrado central — então tudo o que
 * precisa ser lido mora entre y=135 e y=1215, e o que fica fora é só fundo
 * e enfeite. Sem esse cuidado, o post fica certo na linha do tempo e
 * decapitado na grade, que é onde a loja é julgada de relance.
 *
 * MENOS TEXTO QUE O STORY, de propósito. No story a pessoa está parada
 * naquele card; no feed ela está rolando, e o que explica é a legenda. Aqui
 * a imagem só precisa fazer parar e dizer o nome da coisa.
 */
/**
 * A peça no formato do feed: 1080x1350, foto cheia e o preço por cima.
 *
 * A MESMA REGRA DO CORTE: a grade do perfil mostra só o quadrado central
 * (135 a 1215), então nome e preço moram ali dentro. Abaixo de 1215 fica só
 * o véu e o pé da foto — o que some na grade não faz falta.
 *
 * FOTO INTEIRA, NÃO CORTADA PARA PREENCHER. É a mesma decisão do story: num
 * post que vende roupa, a roupa tem que caber na tela. Foto mais alta que
 * 4:5 entra inteira sobre ela mesma desfocada, em vez de ter a modelo
 * decapitada para encher o quadro.
 *
 * SEM BOTÃO E SEM ENDEREÇO, ao contrário do card do vale. No feed de produto
 * quem chama é a legenda; um botão desenhado numa imagem que não é clicável
 * promete o que a imagem não cumpre.
 */
export async function desenharFeedPeca(peca: PecaDoStory): Promise<Blob> {
  await prepararFontes();

  const LF = 1080, AF = 1350;
  const SEGURO_BASE = 1215;

  const canvas = document.createElement("canvas");
  canvas.width = LF; canvas.height = AF;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas indisponível");

  const { ouro: OURO, fundo: PRETO, claro: CLARO, acento: ACENTO, natal } = paleta();

  const fundo = ctx.createLinearGradient(0, 0, 0, AF);
  if (natal) { fundo.addColorStop(0, "#5c0f1c"); fundo.addColorStop(1, "#123a25"); }
  else { fundo.addColorStop(0, "#14101a"); fundo.addColorStop(1, "#07060a"); }
  ctx.fillStyle = fundo;
  ctx.fillRect(0, 0, LF, AF);

  const [foto, logo] = await Promise.all([
    carregar(peca.foto),
    carregar("/logo-story.png").catch(() => null as unknown as HTMLImageElement),
  ]);
  pecaNaArea(ctx, foto, { x: 0, y: 0, w: LF, h: AF });

  // véu só na parte de baixo: a foto fica limpa onde ela é a peça
  const veu = ctx.createLinearGradient(0, 760, 0, AF);
  veu.addColorStop(0, veuDoFundo(PRETO, 0));
  veu.addColorStop(0.5, veuDoFundo(PRETO, 0.86));
  veu.addColorStop(1, PRETO);
  ctx.fillStyle = veu;
  ctx.fillRect(0, 760, LF, AF - 760);

  ctx.textBaseline = "middle";
  ctx.textAlign = "left";

  // selo do desconto, dentro do quadrado que a grade mostra
  if (peca.desconto > 0) {
    const texto = `${peca.desconto}% OFF`;
    ctx.font = "900 44px Inter, system-ui, sans-serif";
    const larg = ctx.measureText(texto).width + 72;
    const x = 62, y = 188, h = 88;
    ctx.fillStyle = ACENTO;
    ctx.beginPath(); ctx.roundRect(x, y, larg, h, 44); ctx.fill();
    ctx.fillStyle = ACENTO === OURO ? PRETO : "#fff";
    ctx.fillText(texto, x + 36, y + h / 2 + 2);
  }

  /*
   * Mais para dentro do que no story: lá a moldura dourada dava a folga
   * visual da borda, e aqui não há moldura — encostada, a etiqueta lê como
   * se tivesse sido cortada pelo enquadramento.
   */
  if (natal) etiquetaDePresente(ctx, LF - 124, 186);

  ctx.textBaseline = "alphabetic";

  // nome e preço: o bloco inteiro acima de 1215
  if (peca.categoria) {
    ctx.fillStyle = OURO;
    ctx.font = "700 30px Inter, system-ui, sans-serif";
    ctx.letterSpacing = "6px";
    ctx.fillText(peca.categoria.toUpperCase(), 62, SEGURO_BASE - 196);
    ctx.letterSpacing = "0px";
  }

  ctx.fillStyle = CLARO;
  escreverCabendo(ctx, peca.nome.trim(), 62, SEGURO_BASE - 126, LF - 124, 72);

  ctx.fillStyle = peca.desconto > 0 ? OURO : CLARO;
  ctx.font = "900 92px Inter, system-ui, sans-serif";
  const txtPreco = moeda(peca.preco);
  ctx.fillText(txtPreco, 62, SEGURO_BASE - 28);

  if (peca.desconto > 0) {
    const w0 = ctx.measureText(txtPreco).width;
    ctx.font = "600 40px Inter, system-ui, sans-serif";
    ctx.fillStyle = `${CLARO}8c`;
    const antigo = moeda(peca.precoCheio);
    const xa = 62 + w0 + 26;
    ctx.fillText(antigo, xa, SEGURO_BASE - 40);
    const w = ctx.measureText(antigo).width;
    ctx.strokeStyle = `${CLARO}8c`; ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(xa, SEGURO_BASE - 53); ctx.lineTo(xa + w, SEGURO_BASE - 53); ctx.stroke();
  }

  // o logo no canto oposto ao preço, ainda dentro do quadrado
  if (logo) {
    const d = 92;
    ctx.save();
    ctx.beginPath(); ctx.arc(LF - 62 - d / 2, SEGURO_BASE - 70, d / 2, 0, Math.PI * 2); ctx.clip();
    ctx.drawImage(logo, LF - 62 - d, SEGURO_BASE - 70 - d / 2, d, d);
    ctx.restore();
  }

  return await new Promise<Blob>((ok, erro) =>
    canvas.toBlob(b => (b ? ok(b) : erro(new Error("não deu para gerar a imagem"))), "image/jpeg", 0.92));
}

/**
 * O cartão que vai dentro da caixa, pronto para imprimir.
 *
 * 10x10cm a 300dpi (1181px). Não é post: é papel. A gráfica pede o arquivo
 * nessa medida e o resto é problema dela.
 *
 * FUNDO CLARO, NÃO O VINHO DA MARCA. Cartão escuro 10x10 é um banho de
 * tinta: encarece, borra no corte e sai com a cor diferente a cada lote. O
 * creme da marca já é o fundo de papel que a loja usa, e o dourado aparece
 * nele.
 *
 * O DOURADO AQUI É O ESCURO (#b8891a), não o #e8c766 das telas. Dourado
 * claro sobre creme tem contraste quase nenhum no papel — na tela parece
 * delicado, impresso some. Foi o único ajuste de cor que a mudança de meio
 * obrigou.
 *
 * MARGEM LARGA de propósito: o corte da gráfica varia uns milímetros, e
 * texto encostado na borda sai decapitado em parte da tiragem.
 */
const CREME_DO_CARTAO = "#f6f1e6", TINTA_DO_CARTAO = "#1a1510", OURO_DO_CARTAO = "#b8891a";

/**
 * Pinta o cartão dentro de um quadrado, na escala que couber.
 *
 * Existe separado porque o mesmo cartão aparece em dois lugares: o arquivo
 * de 10x10 que vai para a gráfica e a foto do pacote, onde ele entra
 * pequeno sobre a peça. Desenhar duas vezes significaria mudar a frase num
 * lugar e esquecer no outro — e os dois são a mesma peça de papel.
 *
 * Tudo em proporção do lado, para o cartão pequeno não virar outro desenho.
 */
function pintarCartao(ctx: CanvasRenderingContext2D, x0: number, y0: number, lado: number,
                      logo: HTMLImageElement | null) {
  const k = lado / 1181;                 // escala a partir do tamanho de impressão
  const px = (v: number) => v * k;
  const MARGEM = px(130);
  const meioX = x0 + lado / 2;

  ctx.save();
  ctx.fillStyle = CREME_DO_CARTAO;
  ctx.fillRect(x0, y0, lado, lado);

  ctx.strokeStyle = `${OURO_DO_CARTAO}55`;
  ctx.lineWidth = Math.max(1, px(2));
  ctx.beginPath();
  ctx.roundRect(x0 + MARGEM - px(44), y0 + MARGEM - px(44),
                lado - (MARGEM - px(44)) * 2, lado - (MARGEM - px(44)) * 2, px(16));
  ctx.stroke();

  if (logo) {
    const d = px(190);
    ctx.save();
    ctx.beginPath(); ctx.arc(meioX, y0 + MARGEM + px(110), d / 2, 0, Math.PI * 2); ctx.clip();
    ctx.drawImage(logo, meioX - d / 2, y0 + MARGEM + px(110) - d / 2, d, d);
    ctx.restore();
  }

  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";

  ctx.fillStyle = OURO_DO_CARTAO;
  ctx.font = `700 ${px(24)}px Inter, system-ui, sans-serif`;
  ctx.letterSpacing = `${px(11)}px`;
  ctx.fillText("ACCESS FIT", meioX + px(5), y0 + MARGEM + px(262));
  ctx.letterSpacing = "0px";

  /*
   * Encolhe se não couber, em vez de vazar. A frase já mudou uma vez
   * ("seu novo favorito" → esta, que é mais longa) e vai mudar de novo; com
   * fillText puro, a próxima atravessaria a margem do corte sem avisar.
   */
  ctx.fillStyle = `${TINTA_DO_CARTAO}cc`;
  ctx.font = `italic 400 ${px(54)}px "Playfair Display", Georgia, serif`;
  escreverCabendo(ctx, "seu pré-treino favorito", meioX, y0 + MARGEM + px(400),
                  lado - MARGEM * 2 - px(40), px(54), "italic 400",
                  '"Playfair Display", Georgia, serif');

  ctx.fillStyle = TINTA_DO_CARTAO;
  ctx.letterSpacing = `${px(6)}px`;
  escreverCabendo(ctx, "CHEGOU", meioX + px(3), y0 + MARGEM + px(510), lado - MARGEM * 2 - px(40), px(104));
  ctx.letterSpacing = "0px";

  const vao = px(22), larg = px(300), yFio = y0 + MARGEM + px(580);
  ctx.strokeStyle = `${OURO_DO_CARTAO}99`;
  ctx.lineWidth = Math.max(1, px(2));
  ctx.beginPath();
  ctx.moveTo(meioX - larg / 2, yFio); ctx.lineTo(meioX - vao, yFio);
  ctx.moveTo(meioX + vao, yFio); ctx.lineTo(meioX + larg / 2, yFio);
  ctx.stroke();
  diamante(ctx, meioX, yFio, px(7), OURO_DO_CARTAO);

  ctx.fillStyle = `${TINTA_DO_CARTAO}99`;
  ctx.font = `500 ${px(30)}px Inter, system-ui, sans-serif`;
  ctx.fillText("obrigada por vestir Access Fit.", meioX, y0 + MARGEM + px(660));
  ctx.fillText("marca a gente ao usar — a gente reposta.", meioX, y0 + MARGEM + px(706));

  ctx.fillStyle = OURO_DO_CARTAO;
  ctx.font = `800 ${px(28)}px Inter, system-ui, sans-serif`;
  ctx.letterSpacing = `${px(3)}px`;
  ctx.fillText("@use_accessfit", meioX + px(2), y0 + lado - MARGEM - px(46));
  ctx.letterSpacing = "0px";
  ctx.fillStyle = `${TINTA_DO_CARTAO}80`;
  ctx.font = `500 ${px(26)}px Inter, system-ui, sans-serif`;
  ctx.fillText("accessfit.com.br", meioX, y0 + lado - MARGEM - px(6));
  ctx.restore();
}

/**
 * A foto do pacote: a peça ao fundo, o cartão por cima.
 *
 * O QUE ISTO É E O QUE NÃO É. Ele mandou um flat-lay de concorrente — peça
 * dobrada, mão segurando um cartão. Aquilo é fotografia: roupa de verdade,
 * luz de janela, mão. Isto é a composição digital mais próxima que dá para
 * montar com o que a loja já tem — a foto do catálogo ao fundo e o cartão
 * desenhado por cima, inclinado e com sombra. Serve para postar hoje;
 * quando ele imprimir o cartão, a foto de verdade fica melhor.
 *
 * O FUNDO ENTRA DESFOCADO E ESCURECIDO, e não é enfeite: as fotos do
 * catálogo são de modelo vestindo, não de peça dobrada. Cartão nítido
 * sobre um rosto nítido briga; desfocado, a foto vira tecido e o cartão
 * vira o assunto, que é o que a referência faz.
 *
 * Mesma regra de corte do resto do feed: o cartão inteiro mora dentro do
 * quadrado que a grade do perfil mostra.
 */
export async function desenharFotoDoPacote(peca: PecaDoStory): Promise<Blob> {
  await prepararFontes();

  const LF = 1080, AF = 1350;
  const canvas = document.createElement("canvas");
  canvas.width = LF; canvas.height = AF;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas indisponível");

  const [foto, logo] = await Promise.all([
    carregar(peca.foto),
    carregar("/logo-story.png").catch(() => null as unknown as HTMLImageElement),
  ]);

  // a peça preenche o quadro: aqui ela é superfície, não vitrine
  ctx.save();
  ctx.filter = "blur(7px)";
  pecaPreenchendo(ctx, foto, { x: -20, y: -20, w: LF + 40, h: AF + 40 });
  ctx.restore();

  // véu quente, para o creme do cartão não gritar sobre a foto
  ctx.fillStyle = "rgba(26,21,16,0.30)";
  ctx.fillRect(0, 0, LF, AF);

  /*
   * O cartão inclinado e com sombra. Reto e sem sombra ele lê como adesivo
   * colado na imagem; inclinado três graus, lê como objeto pousado sobre a
   * peça — que é a diferença entre parecer montagem e parecer foto.
   */
  const lado = 660;
  const cx = LF / 2, cy = 660;            // bem dentro do quadrado da grade
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-3.2 * Math.PI / 180);
  ctx.shadowColor = "rgba(0,0,0,0.42)";
  ctx.shadowBlur = 46;
  ctx.shadowOffsetY = 18;
  // a sombra precisa de uma forma opaca antes do cartão: o fillRect de
  // dentro de pintarCartao a herdaria em cada desenho seguinte
  ctx.fillStyle = CREME_DO_CARTAO;
  ctx.fillRect(-lado / 2, -lado / 2, lado, lado);
  ctx.shadowColor = "transparent"; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
  pintarCartao(ctx, -lado / 2, -lado / 2, lado, logo);
  ctx.restore();

  /*
   * SEM O NOME DA PEÇA. Ele tirou, e a referência que ele mandou também não
   * tem texto nenhum sobre a foto — quem diz o que é, ali, é a legenda. Nome
   * escrito por cima transformava a imagem num anúncio de produto, e o que
   * ela quer dizer é outra coisa: que chegou um pacote.
   */

  return await new Promise<Blob>((ok, erro) =>
    canvas.toBlob(b => (b ? ok(b) : erro(new Error("não deu para gerar a imagem"))), "image/jpeg", 0.93));
}

export async function desenharCartaoDaCaixa(): Promise<Blob> {
  await prepararFontes();

  const L10 = 1181;                       // 10x10cm a 300dpi
  const canvas = document.createElement("canvas");
  canvas.width = L10; canvas.height = L10;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas indisponível");

  const logo = await carregar("/logo-story.png").catch(() => null as unknown as HTMLImageElement);
  pintarCartao(ctx, 0, 0, L10, logo);

  /*
   * PNG, não JPEG. Gráfica trabalha melhor com arquivo sem perda, e num
   * fundo chapado o JPEG ainda deixa sujeira visível em volta das letras.
   */
  return await new Promise<Blob>((ok, erro) =>
    canvas.toBlob(b => (b ? ok(b) : erro(new Error("não deu para gerar o cartão"))), "image/png"));
}

export async function desenharFeedVale(): Promise<Blob> {
  await prepararFontes();

  const LF = 1080, AF = 1350;          // 4:5
  const SEGURO_TOPO = 150, SEGURO_BASE = 1200;   // o quadrado que a grade mostra

  const canvas = document.createElement("canvas");
  canvas.width = LF; canvas.height = AF;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas indisponível");

  const { ouro: OURO, claro: CLARO, acento: ACENTO, natal } = paleta();

  // fundo: o mesmo degradê da campanha, nas proporções deste formato
  const fundo = ctx.createLinearGradient(0, 0, 0, AF);
  if (natal) {
    fundo.addColorStop(0, "#5c0f1c"); fundo.addColorStop(0.5, "#2a0e14");
    fundo.addColorStop(1, "#123a25");
  } else {
    fundo.addColorStop(0, "#14101a"); fundo.addColorStop(1, "#07060a");
  }
  ctx.fillStyle = fundo;
  ctx.fillRect(0, 0, LF, AF);

  const halo = ctx.createRadialGradient(LF / 2, 330, 30, LF / 2, 330, 520);
  halo.addColorStop(0, "rgba(232,199,102,0.18)");
  halo.addColorStop(1, "rgba(232,199,102,0)");
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, LF, 900);

  /*
   * A MOLDURA FICA DENTRO DO QUADRADO SEGURO, não na borda do 4:5. Na borda
   * ela seria cortada em cima e embaixo na grade, e sobrariam dois trilhos
   * soltos nas laterais — pior do que não ter moldura.
   */
  ctx.strokeStyle = `${OURO}4d`; ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(46, SEGURO_TOPO, LF - 92, SEGURO_BASE - SEGURO_TOPO, 26);
  ctx.stroke();

  const logo = await carregar("/logo-story.png").catch(() => null as unknown as HTMLImageElement);
  if (logo) {
    const d = 160;
    ctx.save();
    ctx.beginPath(); ctx.arc(LF / 2, 330, d / 2, 0, Math.PI * 2); ctx.clip();
    ctx.drawImage(logo, (LF - d) / 2, 330 - d / 2, d, d);
    ctx.restore();
    ctx.strokeStyle = `${OURO}73`; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(LF / 2, 330, d / 2 + 13, 0, Math.PI * 2); ctx.stroke();
  }

  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";

  ctx.fillStyle = `${OURO}d9`;
  ctx.font = "700 28px Inter, system-ui, sans-serif";
  ctx.letterSpacing = "12px";
  ctx.fillText(natal ? "NATAL ACCESS FIT" : "ACCESS FIT", LF / 2 + 6, 486);
  ctx.letterSpacing = "0px";

  // o herói
  ctx.fillStyle = CLARO;
  ctx.letterSpacing = "4px";
  let t = 124;
  do {
    ctx.font = `900 ${t}px Inter, system-ui, sans-serif`;
    // para 115px da borda, não 80: a moldura entra a 46 e a palavra encostava nela
    if (ctx.measureText("VALE-PRESENTE").width <= LF - 230) break;
    t -= 4;
  } while (t > 40);
  ctx.fillText("VALE-PRESENTE", LF / 2 + 2, 614);
  ctx.letterSpacing = "0px";

  // fio com losango, na largura deste formato
  const meio = LF / 2, vao = 24, larg = 380;
  ctx.strokeStyle = `${OURO}80`; ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(meio - larg / 2, 690); ctx.lineTo(meio - vao, 690);
  ctx.moveTo(meio + vao, 690); ctx.lineTo(meio + larg / 2, 690);
  ctx.stroke();
  diamante(ctx, meio, 690, 8, `${OURO}80`);

  // a promessa, na voz da loja
  ctx.fillStyle = `${CLARO}e6`;
  ctx.font = 'italic 400 52px "Playfair Display", Georgia, serif';
  ctx.fillText(SLOGAN_DO_VALE, LF / 2, 790);

  ctx.fillStyle = `${CLARO}a6`;
  ctx.font = "500 36px Inter, system-ui, sans-serif";
  /*
   * "define" e "monta", não "escolhe" duas vezes. O slogan que vem logo
   * acima já usa o verbo escolher, e a linha antiga o repetia mais duas —
   * três vezes em dois renques. É o mesmo tique que ele pegou nas frases do
   * bom dia lendo a semana inteira de uma vez.
   *
   * (E o slogan não aparece citado aqui de propósito: comentário que repete
   * o texto envelhece calado na próxima vez que ele trocar a frase.)
   */
  ctx.fillText("você define o valor · ela monta o look", LF / 2, 862);

  // a chamada
  const cy = 950, h = 112;
  ctx.fillStyle = OURO;
  ctx.beginPath(); ctx.roundRect(140, cy, LF - 280, h, 56); ctx.fill();
  ctx.fillStyle = "#2a1008";
  ctx.font = "900 42px Inter, system-ui, sans-serif";
  ctx.textBaseline = "middle";
  ctx.fillText("PEÇA O SEU NO DIRECT", LF / 2, cy + h / 2 + 2);
  ctx.textBaseline = "alphabetic";

  ctx.fillStyle = `${CLARO}8c`;
  ctx.font = "600 30px Inter, system-ui, sans-serif";
  ctx.fillText("accessfit.com.br/vale-presente", LF / 2, cy + h + 62);

  // os brilhos, só nos cantos do quadrado seguro
  if (natal) {
    const cantos: [number, number, number, number][] = [
      [118, SEGURO_TOPO + 74, 20, 0.6], [196, SEGURO_TOPO + 148, 11, 0.4],
      [962, SEGURO_TOPO + 74, 20, 0.6], [884, SEGURO_TOPO + 148, 11, 0.4],
      [118, SEGURO_BASE - 84, 16, 0.45], [962, SEGURO_BASE - 84, 16, 0.45],
    ];
    for (const [x, y, r, a] of cantos) {
      brilho(ctx, x, y, r, `${OURO}${Math.round(a * 255).toString(16).padStart(2, "0")}`);
    }
    void ACENTO;
  }

  return await new Promise<Blob>((ok, erro) =>
    canvas.toBlob(b => (b ? ok(b) : erro(new Error("não deu para gerar a imagem"))), "image/jpeg", 0.92));
}

export async function desenharValePresente(): Promise<Blob> {
  await prepararFontes();

  const canvas = document.createElement("canvas");
  canvas.width = L; canvas.height = A;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas indisponível");

  const { ouro: OURO, claro: CLARO } = paleta();
  pintarFundo(ctx);

  const logo = await carregar("/logo-story.png").catch(() => null as unknown as HTMLImageElement);

  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";

  if (logo) {
    const d = 190;
    ctx.save();
    ctx.beginPath(); ctx.arc(L / 2, 300, d / 2, 0, Math.PI * 2); ctx.clip();
    ctx.drawImage(logo, (L - d) / 2, 300 - d / 2, d, d);
    ctx.restore();
    ctx.strokeStyle = `${OURO}66`;
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(L / 2, 300, d / 2 + 12, 0, Math.PI * 2); ctx.stroke();
  }

  // o problema dela, antes da solução
  ctx.fillStyle = "rgba(246,241,230,0.85)";
  ctx.font = "600 44px Inter, system-ui, sans-serif";
  ctx.fillText("Quer presentear e não sabe", L / 2, 520);
  ctx.fillText("o tamanho dela?", L / 2, 578);

  ctx.fillStyle = OURO;
  ctx.font = "700 30px Inter, system-ui, sans-serif";
  ctx.letterSpacing = "10px";
  ctx.fillText("A SOLUÇÃO É", L / 2, 690);
  ctx.letterSpacing = "0px";

  ctx.fillStyle = CLARO;
  escreverCabendo(ctx, "VALE-PRESENTE", L / 2, 800, L - 220, 104);

  ctx.fillStyle = "rgba(246,241,230,0.75)";
  ctx.font = "500 38px Inter, system-ui, sans-serif";
  ctx.fillText("Você escolhe o valor.", L / 2, 880);
  ctx.fillText("Ela escolhe a peça.", L / 2, 932);

  // os três motivos
  const motivos = [
    "Sem risco de errar o tamanho",
    "Ela usa quando quiser",
    "Você entrega do seu jeito",
  ];
  /*
    Os três ✓ numa coluna só.
    Centrar cada linha sozinha deixava os ✓ em três posições diferentes — o
    olho lê isso como desleixo antes de ler o texto. O bloco inteiro é
    centrado pela linha mais larga, e dentro dele tudo alinha à esquerda.
  */
  ctx.font = "600 40px Inter, system-ui, sans-serif";
  const maisLarga = Math.max(...motivos.map(m => ctx.measureText(m).width));
  const x0 = (L - (maisLarga + 62)) / 2;

  ctx.textAlign = "left";
  let y = 1070;
  for (const m of motivos) {
    ctx.fillStyle = OURO;
    ctx.font = "900 40px Inter, system-ui, sans-serif";
    ctx.fillText("✓", x0, y);
    ctx.fillStyle = "rgba(246,241,230,0.92)";
    ctx.font = "600 40px Inter, system-ui, sans-serif";
    ctx.fillText(m, x0 + 62, y);
    y += 86;
  }
  ctx.textAlign = "center";

  // a chamada
  const cy = 1430, h = 120;
  ctx.fillStyle = OURO;
  ctx.beginPath(); ctx.roundRect(110, cy, L - 220, h, 60); ctx.fill();
  ctx.fillStyle = "#2a1008";
  ctx.font = "900 44px Inter, system-ui, sans-serif";
  ctx.textBaseline = "middle";
  ctx.fillText("PEÇA O SEU NO DIRECT", L / 2, cy + h / 2 + 2);
  ctx.textBaseline = "alphabetic";

  ctx.fillStyle = "rgba(246,241,230,0.7)";
  ctx.font = "600 34px Inter, system-ui, sans-serif";
  ctx.fillText("ou em accessfit.com.br/vale-presente", L / 2, cy + h + 72);

  ctx.textAlign = "left";
  assinatura(ctx, logo);

  enfeitarNatal(ctx);

  return await new Promise<Blob>((ok, erro) =>
    canvas.toBlob(b => (b ? ok(b) : erro(new Error("não deu para gerar a imagem"))), "image/jpeg", 0.92));
}

/**
 * O card de novidade: o story que ABRE o assunto.
 *
 * POR QUE DOIS CARDS E NÃO UM. O explicativo responde "o que é e por que
 * vale" — mas só para quem já parou. Este aqui existe para fazer parar: ele
 * não explica nada, anuncia. "Novidade" é a única palavra que ainda segura o
 * dedo de quem está passando story, porque promete uma informação que a
 * pessoa ainda não tem.
 *
 * POUCAS PALAVRAS, DE PROPÓSITO. Quem tenta explicar no card de abertura
 * perde as duas coisas: não para ninguém e não explica direito. Aqui só o
 * suficiente para a pessoa querer ver o próximo.
 */
export async function desenharNovidadeVale(): Promise<Blob> {
  await prepararFontes();

  const canvas = document.createElement("canvas");
  canvas.width = L; canvas.height = A;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas indisponível");

  const { ouro: OURO, claro: CLARO, acento: ACENTO } = paleta();
  pintarFundo(ctx);

  const logo = await carregar("/logo-story.png").catch(() => null as unknown as HTMLImageElement);

  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";

  // selo de novidade
  const texto = "NOVIDADE";
  ctx.font = "900 46px Inter, system-ui, sans-serif";
  ctx.letterSpacing = "8px";
  const larg = ctx.measureText(texto).width + 90;
  const sx = (L - larg) / 2, sy = 300, sh = 104;
  ctx.fillStyle = ACENTO;
  ctx.beginPath(); ctx.roundRect(sx, sy, larg, sh, 52); ctx.fill();
  ctx.fillStyle = "#fff";
  ctx.textBaseline = "middle";
  ctx.fillText(texto, L / 2 + 4, sy + sh / 2 + 2);
  ctx.textBaseline = "alphabetic";
  ctx.letterSpacing = "0px";

  ctx.fillStyle = "rgba(246,241,230,0.8)";
  ctx.font = "500 44px Inter, system-ui, sans-serif";
  ctx.fillText("Agora a Access Fit tem", L / 2, 560);

  ctx.fillStyle = CLARO;
  // a moldura dourada entra a 34px da borda: o título tem de parar antes dela,
  // senão a palavra encosta no enfeite e o card fica apertado
  escreverCabendo(ctx, "VALE-PRESENTE", L / 2, 700, L - 220, 118);

  // o laço, grande, no lugar de qualquer outra explicação
  ctx.font = "160px serif";
  ctx.fillText("🎁", L / 2, 1000);

  /*
   * QUEBRADO NA HORA, não escrito em duas linhas à mão. O slogan antigo
   * ocupava duas e estava digitado assim; trocar por um de quatro palavras
   * deixaria a segunda linha vazia. Agora o card aceita qualquer slogan.
   */
  ctx.fillStyle = OURO;
  ctx.font = "600 42px Inter, system-ui, sans-serif";
  const doVale = quebrarEquilibrado(ctx, SLOGAN_DO_VALE, L - 220);
  // o bloco fica centrado no mesmo ponto, caia ele em uma linha ou em duas
  const y0 = 1190 + (2 - doVale.length) * 30;
  doVale.forEach((linha, i) => ctx.fillText(linha, L / 2, y0 + i * 60));

  // a seta para o próximo story: este card não fecha nada, ele abre
  /*
    O logo aqui no meio saiu: a assinatura já põe um no rodapé, e dois logos
    na mesma imagem leem como erro de montagem, não como marca.
  */
  ctx.fillStyle = "rgba(246,241,230,0.6)";
  ctx.font = "700 38px Inter, system-ui, sans-serif";
  ctx.fillText("vem ver como funciona", L / 2, 1480);
  ctx.font = "600 64px Inter, system-ui, sans-serif";
  ctx.fillStyle = `${OURO}cc`;
  ctx.fillText("↓", L / 2, 1575);

  ctx.textAlign = "left";
  assinatura(ctx, logo);

  enfeitarNatal(ctx);

  return await new Promise<Blob>((ok, erro) =>
    canvas.toBlob(b => (b ? ok(b) : erro(new Error("não deu para gerar a imagem"))), "image/jpeg", 0.92));
}

/**
 * O card do marco: quantos pedidos a loja fez no ano, e o obrigada.
 *
 * O NÚMERO VEM DO BANCO, nunca digitado. Um story é a loja dizendo um número
 * em público; errar para cima é vergonhoso e errar para baixo é jogar fora
 * um resultado que custou um ano. Quem chama esta função passa a contagem
 * real dos pedidos — e se ela chegar zerada, o card não é desenhado.
 *
 * A HIERARQUIA É: o número é o herói, o obrigada é a voz. O número grande em
 * Inter 900, porque número quer peso e clareza; o agradecimento na serifada
 * itálica, porque é a loja falando com quem comprou, e não um rótulo.
 *
 * O site fica travado em 1620 pelo mesmo motivo do "bom dia": abaixo disso é
 * onde o Instagram põe a barra de responder, e o endereço some.
 */
export async function desenharMarco(
  { quantidade, ano, agradecimento }: { quantidade: number; ano: number; agradecimento: string },
): Promise<Blob> {
  if (!Number.isFinite(quantidade) || quantidade <= 0)
    throw new Error("sem número de pedidos para mostrar");

  await prepararFontes();

  const canvas = document.createElement("canvas");
  canvas.width = L; canvas.height = A;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas indisponível");

  const { ouro: OURO, claro: CLARO, natal } = paleta();
  pintarFundo(ctx);

  const logo = await carregar("/logo-story.png").catch(() => null as unknown as HTMLImageElement);

  const halo = ctx.createRadialGradient(L / 2, 900, 60, L / 2, 900, 700);
  halo.addColorStop(0, "rgba(232,199,102,0.22)");
  halo.addColorStop(1, "rgba(232,199,102,0)");
  ctx.fillStyle = halo;
  ctx.fillRect(0, 180, L, 1340);

  if (logo) {
    const d = 170;
    ctx.save();
    ctx.beginPath(); ctx.arc(L / 2, 440, d / 2, 0, Math.PI * 2); ctx.clip();
    ctx.drawImage(logo, (L - d) / 2, 440 - d / 2, d, d);
    ctx.restore();
    ctx.strokeStyle = `${OURO}73`; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(L / 2, 440, d / 2 + 13, 0, Math.PI * 2); ctx.stroke();
  }

  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";

  // ── o selo de ano, pequeno, acima do número ──
  ctx.fillStyle = `${OURO}cc`;
  ctx.font = "700 30px Inter, system-ui, sans-serif";
  ctx.letterSpacing = "14px";
  ctx.fillText(`EM ${ano}`, L / 2 + 7, 672);
  ctx.letterSpacing = "0px";

  /*
   * O NÚMERO: 340px, não 400. A 400 os algarismos subiam tanto que o topo
   * deles encostava no "EM 2026" logo acima — o selo do ano saía grudado no
   * número, e a primeira leitura do card virava uma mancha só. 340 abre o ar
   * entre os dois e ainda sobra margem nas laterais para um número de quatro
   * algarismos, quando a loja chegar lá.
   */
  ctx.fillStyle = CLARO;
  escreverCabendo(ctx, String(quantidade), L / 2, 1030, L - 260, 340);

  ctx.fillStyle = `${OURO}e6`;
  ctx.font = "800 48px Inter, system-ui, sans-serif";
  ctx.letterSpacing = "18px";
  ctx.fillText(quantidade === 1 ? "PEDIDO" : "PEDIDOS", L / 2 + 9, 1126);
  ctx.letterSpacing = "0px";

  fioComLosango(ctx, 1224, 420, `${OURO}80`);

  // ── o obrigada, na voz da loja ──
  ctx.font = 'italic 400 56px "Playfair Display", Georgia, serif';
  ctx.fillStyle = `${CLARO}e8`;
  const linhas = quebrarEquilibrado(ctx, agradecimento, L - 250);
  const yFrase = 1348;
  linhas.forEach((linha, i) => ctx.fillText(linha, L / 2, yFrase + i * 76));

  ctx.fillStyle = `${OURO}99`;
  ctx.font = "700 26px Inter, system-ui, sans-serif";
  ctx.letterSpacing = "10px";
  ctx.fillText("ACCESSFIT.COM.BR", L / 2 + 5,
               Math.min(yFrase + linhas.length * 76 + 86, 1620));
  ctx.letterSpacing = "0px";

  ctx.textAlign = "left";
  if (natal) enfeitarNatal(ctx);

  return await new Promise<Blob>((ok, erro) =>
    canvas.toBlob(b => (b ? ok(b) : erro(new Error("não deu para gerar a imagem"))), "image/jpeg", 0.92));
}
