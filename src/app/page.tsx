import { prisma } from "@/lib/prisma";
import { avisoDoLancamentoAtivo } from "@/lib/lancamento";
import HomeClient from "./HomeClient";
import { saleWhere } from "@/lib/saleHelper";
import { PECA_NA_VITRINE } from "@/lib/vitrine";
import { consultaDaVitrine } from "@/lib/cacheDaVitrine";
import { PECA_PUBLICA } from "@/lib/pecaPublica";
import { blackNovemberAtiva, chamadaDePrazo } from "@/lib/blackNovember";
import { natalAtivo, chamadaDoNatal } from "@/lib/natal";
import { veraoAtivo, SELECAO_DE_VERAO, VIDEOS_DE_VERAO, CHAMADA as CHAMADA_VERAO } from "@/lib/verao";

export const dynamic = "force-dynamic";

/**
 * As cinco consultas da home, guardadas juntas: é uma visita só, e separá-las
 * faria o banco acordar cinco vezes em vez de uma.
 *
 * `saleWhere()` é chamado aqui dentro de propósito. Ele usa a data de hoje
 * para saber quem já tem os 90 dias; calculado fora, a data congelaria no
 * fechamento do cache. Dentro, ela é recalculada a cada remontagem — e, numa
 * regra de 90 dias, uma hora de atraso não muda nada.
 */
const vitrineDaHome = consultaDaVitrine(["home"], async () => {
  const [heroProducts, featuredProducts, newArrivals, saleProducts, categories, selecaoVerao] = await Promise.all([
    prisma.product.findMany({
      where: { featuredHero: true, ...PECA_NA_VITRINE },
      select: PECA_PUBLICA,
      take: 6,
    }),
    prisma.product.findMany({
      where: { featured: true, ...PECA_NA_VITRINE },
      select: PECA_PUBLICA,
      take: 4,
    }),
    prisma.product.findMany({
      where: PECA_NA_VITRINE,
      select: PECA_PUBLICA,
      orderBy: { createdAt: "desc" },
      take: 20,
    }),
    prisma.product.findMany({
      where: { ...PECA_NA_VITRINE, ...saleWhere() },
      select: PECA_PUBLICA,
      // Na Black November esta seção é a vitrine da promoção, não uma amostra:
      // 12 peças enchem a grade em qualquer largura e dão o que escolher sem
      // ter que clicar para ver mais.
      orderBy: { createdAt: "asc" },
      take: 12,
    }),
    prisma.category.findMany({ orderBy: { name: "asc" } }),
    /*
     * A seleção de verão, buscada pelos slugs escolhidos a dedo.
     *
     * `PECA_NA_VITRINE` entra aqui também: peça esgotada não aparece em
     * lugar nenhum da loja, e abrir a home com uma que não dá para comprar
     * seria o pior lugar possível para quebrar essa regra.
     */
    prisma.product.findMany({
      where: { slug: { in: [...SELECAO_DE_VERAO] }, ...PECA_NA_VITRINE },
      select: PECA_PUBLICA,
    }),
  ]);
  return { heroProducts, featuredProducts, newArrivals, saleProducts, categories, selecaoVerao };
});

export default async function HomePage() {
  const { heroProducts, featuredProducts, newArrivals, saleProducts, categories, selecaoVerao } =
    await vitrineDaHome();

  /*
   * A ORDEM DA SELEÇÃO É A DA LISTA, não a do banco. O `in` do Prisma devolve
   * na ordem que quiser, e a vitrine de verão foi montada numa sequência
   * pensada — top, short, top, top, short — que o banco não tem como saber.
   */
  const verao = veraoAtivo()
    ? SELECAO_DE_VERAO
        .map(slug => selecaoVerao.find(p => p.slug === slug))
        .filter((p): p is NonNullable<typeof p> => !!p)
    : [];

  /*
   * O CARROSSEL DO TOPO É A SELEÇÃO DE VERÃO, não o `featuredHero` do banco.
   *
   * Bruno: "as peças que estão em evidência é o sale, tem que estar as que
   * mais saem". A primeira versão só mudou a ORDEM das seções mais abaixo e
   * deixou o carrossel como estava — e o carrossel abria com uma legging
   * marcada SALE -20%. Era exatamente a peça em evidência de que ele
   * reclamou.
   *
   * Fora da temporada nada muda: volta a ser o `featuredHero`.
   */
  const heroDaVez = verao.length >= 4 ? verao : heroProducts;

  // O carrossel do topo quer ao menos 4 peças: completa com as novidades
  const displayHeroProducts = heroDaVez.length >= 4
    ? heroDaVez
    : [...heroDaVez, ...newArrivals.filter(n => !heroDaVez.some(h => h.id === n.id))].slice(0, 6);
  const displayFeaturedProducts = featuredProducts.length >= 4 ? featuredProducts : newArrivals.slice(4, 8);
  const displaySaleProducts = saleProducts.slice(0, 12);

  /**
   * Durante a promoção, a seção do SALE veste a Black November.
   *
   * É a mesma vitrine — as peças em desconto são as mesmas —, então criar uma
   * seção à parte deixaria duas listas iguais na mesma página, uma embaixo da
   * outra. O que muda é o nome e a cara: quem chega pelo anúncio procura
   * "Black November" e precisa achar isso, não "🔥 SALE".
   *
   * A data manda: passado o dia 30, a seção volta a ser o SALE de sempre sem
   * ninguém mexer em nada.
   */
  const naBlack = blackNovemberAtiva();
  // Natal onde a Black saiu, e nunca os dois ao mesmo tempo.
  const noNatal = !naBlack && natalAtivo();

  const categoryIcons: Record<string, string> = {
    "Conjuntos": "👗", "Leggings": "🩱", "Tops": "👙",
    "Macaquinhos": "🤸", "Macacões": "🦋", "Camisetas": "👕",
    "Shorts": "🩳", "Jaquetas": "🧥", "Casacos": "🧣",
  };

  return (
    <HomeClient
      mostrarAviso={avisoDoLancamentoAtivo()}
      newArrivals={newArrivals}
      heroProducts={displayHeroProducts}
      // Fora da temporada o mapa vai vazio: nenhum vídeo, nenhum download.
      videosDoHeroi={verao.length >= 4 ? VIDEOS_DE_VERAO : {}}
      featuredProducts={displayFeaturedProducts}
      saleProducts={displaySaleProducts}
      black={naBlack ? { prazo: chamadaDePrazo() } : null}
      natal={noNatal ? { prazo: chamadaDoNatal() } : null}
      verao={verao.length > 0 ? { pecas: verao, chamada: CHAMADA_VERAO } : null}
      categories={categories}
      categoryIcons={categoryIcons}
    />
  );
}
