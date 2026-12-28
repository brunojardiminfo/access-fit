"use client";
import Link from "next/link";
import { registrarLead } from "@/lib/lead";
import { ArrowRight } from "lucide-react";
import Image from "next/image";
import { useMobileView } from "@/hooks/useMediaQuery";
import ProductCard from "@/components/products/ProductCard";
import HeroCarousel from "./components/HeroCarousel";
import AvisoLancamento from "./components/AvisoLancamento";

interface HomeClientProps {
  newArrivals: any[];
  heroProducts: any[];
  videosDoHeroi?: Record<string, { video: string; poster: string }>;
  mostrarAviso?: boolean;
  featuredProducts: any[];
  saleProducts: any[];
  /** Quando a Black November está no ar, com o prazo já escrito. */
  black?: { prazo: string } | null;
  natal?: { prazo: string } | null;
  verao?: {
    pecas: any[];
    chamada: { selo: string; titulo: string; destaque: string; subtitulo: string; secao: string; secaoSub: string };
  } | null;
  categories: any[];
  categoryIcons: Record<string, string>;
}

export default function HomeClient({
  newArrivals,
  heroProducts,
  videosDoHeroi = {},
  mostrarAviso = false,
  featuredProducts,
  saleProducts,
  black = null,
  natal = null,
  verao = null,
  categories,
  categoryIcons,
}: HomeClientProps) {
  const isMobile = useMobileView();

  return (
    <div style={{ backgroundColor: "var(--bg)" }}>
      {/* HERO */}
      {mostrarAviso && <AvisoLancamento />}

      {/* A altura, o respiro e o número de colunas vêm do CSS (.hero-secao e
          .hero-grade). Decididos por isMobile, o servidor mandava a versão de
          desktop e no celular o carrossel das peças saía cortado para fora da
          tela até o JS corrigir. */}
      {/*
        O HERÓI VESTE A ESTAÇÃO. Fora dela volta ao dourado de sempre sozinho,
        sem ninguém lembrar — o mesmo motivo de o Natal ter data de fim.
        O fundo do verão termina em terracota escuro, e não num laranja de
        sol: cor clara aqui embaixo engoliria o texto creme por cima.
      */}
      <section className="hero-secao" style={{ background: verao
          /*
            NADA DE VERDE AQUI. A primeira versão ia de verde-piscina escuro
            para terracota, e no celular do Bruno o encontro das duas deu um
            tom encardido, de charco — não de verão. Areia quente resolve por
            dois motivos: não briga com o dourado do texto e do botão, e
            escurece para cima, onde o texto creme precisa de contraste.
          */
          ? "linear-gradient(160deg, #1b1309 0%, #4a2a12 48%, #8a4a1c 100%)"
          : "linear-gradient(160deg, #1a1510 0%, #2d2010 60%, #1a1510 100%)", position: "relative", overflow: "hidden", display: "flex", alignItems: "center" }}>
        {/* Glow */}
        <div style={{ position: "absolute", left: "50%", top: "50%", transform: "translate(-50%,-50%)", width: 700, height: 700, borderRadius: "50%", background: verao ? "radial-gradient(circle, rgba(255,196,120,0.18) 0%, transparent 65%)" : "radial-gradient(circle, rgba(184,137,26,0.12) 0%, transparent 65%)", pointerEvents: "none" }} />

        <div className="hero-grade" style={{ maxWidth: 1200, margin: "0 auto", width: "100%", position: "relative" }}>
          {/* Texto */}
          <div>
            <span style={{ display: "inline-flex", alignItems: "center", gap: "0.4rem", border: "1px solid rgba(184,137,26,0.35)", color: "var(--gold)", fontSize: isMobile ? "0.65rem" : "0.68rem", fontWeight: 700, letterSpacing: "0.15em", textTransform: "uppercase", padding: "0.4rem 1rem", borderRadius: "999px", marginBottom: "1.75rem", backgroundColor: "rgba(184,137,26,0.08)" }}>
              ✦ {verao ? verao.chamada.selo : "Nova Coleção 2027"}
            </span>
            <h1 style={{ fontSize: isMobile ? "clamp(1.75rem, 5vw, 2rem)" : "clamp(2.5rem, 5.5vw, 4.5rem)", fontWeight: 900, lineHeight: 1.05, color: "var(--text-main)", marginBottom: "1.5rem" }}>
              {verao ? (
                <>
                  {verao.chamada.titulo}{" "}
                  <span className="gold-shimmer">{verao.chamada.destaque}</span>.
                </>
              ) : (
                <>
                  Desbloqueie{" "}
                  <span className="gold-shimmer">sua energia</span>
                  <br />infinita.
                </>
              )}
            </h1>
            <p style={{ color: "rgba(250,246,238,0.65)", fontSize: isMobile ? "0.9rem" : "clamp(0.9rem, 1.8vw, 1.05rem)", lineHeight: 1.8, marginBottom: "2.5rem", maxWidth: 440 }}>
              {verao ? verao.chamada.subtitulo
                : "Cada peça criada para despertar a força que existe em você. Vista-se com intenção, mova-se com poder."}
            </p>
            <div className="hero-botoes">
              <Link href="/produtos" style={{ backgroundColor: "var(--gold)", color: "#16110b", fontWeight: 900, padding: isMobile ? "0.75rem 1.5rem" : "0.95rem 2.25rem", borderRadius: "0.875rem", textDecoration: "none", fontSize: isMobile ? "0.85rem" : "0.95rem", display: "inline-flex", alignItems: "center", justifyContent: "center", gap: "0.5rem", boxShadow: "0 4px 20px rgba(184,137,26,0.4)", width: isMobile ? "100%" : "auto" }}>
                Ver Coleção <ArrowRight size={16} />
              </Link>
              <a onClick={() => registrarLead({ origem: "home" })}
                href="https://wa.me/5551986596705?text=Olá! Quero conhecer os produtos da Access Fit" target="_blank" rel="noopener noreferrer"
                style={{ border: "1.5px solid rgba(255,255,255,0.2)", color: "rgba(250,246,238,0.85)", fontWeight: 700, padding: isMobile ? "0.75rem 1.5rem" : "0.95rem 2rem", borderRadius: "0.875rem", textDecoration: "none", fontSize: isMobile ? "0.85rem" : "0.95rem", backgroundColor: "rgba(255,255,255,0.06)", display: "inline-flex", alignItems: "center", justifyContent: "center", gap: "0.5rem", width: isMobile ? "100%" : "auto" }}>
                📲 Falar no WhatsApp
              </a>
            </div>
          </div>

          {/* Carrossel de peças */}
          <HeroCarousel produtos={heroProducts} isMobile={isMobile} videos={videosDoHeroi} />
        </div>
      </section>

      {/*
        NATAL: o vale-presente antes da vitrine.
        Quem chega em dezembro procurando presente trava no tamanho, não no
        preço — e essa é a única coisa da loja que resolve isso. Fica acima do
        SALE porque é a resposta para uma pergunta que a vitrine não responde.
      */}
      {natal && (
        <section style={{
          padding: isMobile ? "2.25rem 1rem" : "4rem 1.5rem",
          background: "linear-gradient(165deg, #123a25 0%, #7a1020 52%, #2a0d13 100%)",
          borderTop: "3px solid #e8c766",
        }}>
          <div style={{ maxWidth: 820, margin: "0 auto", textAlign: "center" }}>
            <span style={{ display: "inline-block", backgroundColor: "#e8c766", color: "#2a1008", fontSize: isMobile ? "0.6rem" : "0.7rem", fontWeight: 900, letterSpacing: "0.18em", padding: "0.35rem 1rem", borderRadius: 999, marginBottom: "0.9rem" }}>
              {natal.prazo.toUpperCase()}
            </span>
            <div style={{ fontSize: isMobile ? "2.2rem" : "3rem", lineHeight: 1 }} aria-hidden>🎁</div>
            <h2 style={{ fontSize: isMobile ? "1.8rem" : "2.8rem", fontWeight: 900, color: "#f6f1e6", margin: "0.6rem 0 0.7rem", lineHeight: 1.08 }}>
              Vale-presente Access Fit
            </h2>
            <p style={{ color: "rgba(246,241,230,0.82)", fontSize: isMobile ? "0.9rem" : "1.05rem", lineHeight: 1.6, margin: "0 auto 1.6rem", maxWidth: 560 }}>
              Presenteie a amiga, a irmã, a mãe — sem o medo de errar o tamanho.
              Você escolhe o valor, ela escolhe a peça que ama, na cor e no
              tamanho dela, na hora que quiser.
            </p>
            <Link href="/vale-presente" style={{
              display: "inline-flex", alignItems: "center", gap: "0.5rem",
              backgroundColor: "#e8c766", color: "#2a1008", fontWeight: 900,
              padding: isMobile ? "0.8rem 1.6rem" : "0.95rem 2.2rem", borderRadius: "0.875rem",
              textDecoration: "none", fontSize: isMobile ? "0.9rem" : "1rem",
              boxShadow: "0 4px 22px rgba(232,199,102,0.3)",
            }}>
              Adquira o seu <ArrowRight size={16} />
            </Link>
          </div>
        </section>
      )}

      {/*
        AS QUE MAIS SAEM VÊM ANTES DO SALE.
        A primeira vitrine da home era a do SALE, então o que ganhava a tela
        era o que estava sobrando, e não o que a loja mais vende. Quem chega
        pelo Instagram vem atrás da peça que viu no story — essa tem que ser
        a primeira coisa, e o desconto vem depois, para quem rolar.
      */}
      {verao && verao.pecas.length > 0 && (
        <section data-secao="selecao-verao" style={{ padding: isMobile ? "2.5rem 1rem" : "4rem 1.5rem", backgroundColor: "var(--bg)" }}>
          <div style={{ maxWidth: 1200, margin: "0 auto" }}>
            <div style={{ textAlign: "center", marginBottom: isMobile ? "1.5rem" : "2.25rem" }}>
              {/*
                O selo usa o dourado da marca, e não o verde do herói: esta
                seção fica sobre o fundo da loja, que é escuro, e verde-escuro
                sobre escuro não se lê. Foi o que a primeira versão fez.
              */}
              <span style={{ display: "inline-block", backgroundColor: "rgba(184,137,26,0.16)", color: "var(--gold)", border: "1px solid rgba(184,137,26,0.35)", fontSize: isMobile ? "0.6rem" : "0.68rem", fontWeight: 900, letterSpacing: "0.18em", padding: "0.35rem 1rem", borderRadius: 999, marginBottom: "0.75rem", textTransform: "uppercase" }}>
                {verao.chamada.selo}
              </span>
              <h2 style={{ fontSize: isMobile ? "1.6rem" : "2.4rem", fontWeight: 900, color: "var(--text-main)", margin: 0, lineHeight: 1.1 }}>
                {verao.chamada.secao}
              </h2>
              <p style={{ color: "var(--text-muted)", fontSize: isMobile ? "0.85rem" : "0.98rem", marginTop: "0.5rem" }}>
                {verao.chamada.secaoSub}
              </p>
            </div>
            <div className="grade-vitrine">
              {verao.pecas.map((product, i) => (
                <ProductCard key={product.id} product={product} indice={i} />
              ))}
            </div>
            <div style={{ textAlign: "center", marginTop: isMobile ? "1.5rem" : "2rem" }}>
              <Link href="/produtos" style={{ display: "inline-flex", alignItems: "center", gap: "0.5rem", border: "1.5px solid var(--border)", color: "var(--text-main)", fontWeight: 800, padding: isMobile ? "0.7rem 1.4rem" : "0.85rem 1.9rem", borderRadius: "0.875rem", textDecoration: "none", fontSize: isMobile ? "0.85rem" : "0.92rem" }}>
                Ver a loja inteira <ArrowRight size={16} />
              </Link>
            </div>
          </div>
        </section>
      )}

      {/* SALE — e, na janela da promoção, a Black November */}
      <section data-secao="sale" style={black
        ? { padding: isMobile ? "2.25rem 1rem" : "4.5rem 1.5rem", background: "linear-gradient(180deg, #07060a 0%, #140f06 55%, var(--bg) 100%)", borderTop: "3px solid #e8c766" }
        : natal
        /* o mesmo vinho da faixa e do vale, para a página inteira ler como
           uma campanha só e não como três avisos empilhados */
        ? { padding: isMobile ? "2.25rem 1rem" : "4.5rem 1.5rem", background: "linear-gradient(180deg, #2a0d13 0%, #1a0a0e 55%, var(--bg) 100%)", borderTop: "3px solid #b3202f" }
        : { padding: isMobile ? "2rem 1rem" : "4.5rem 1.5rem", background: "linear-gradient(180deg, var(--sale-veu) 0%, var(--bg) 100%)", borderTop: "3px solid var(--sale)" }}>
        <div style={{ maxWidth: 1200, margin: "0 auto" }}>
          <div style={{ textAlign: "center", marginBottom: "0.75rem" }}>
            <span style={{ display: "inline-block", backgroundColor: black ? "#e8c766" : natal ? "#b3202f" : "var(--sale)", color: black ? "#07060a" : natal ? "#fff" : "var(--bg)", fontSize: isMobile ? "0.6rem" : "0.7rem", fontWeight: 900, letterSpacing: "0.18em", padding: "0.35rem 1rem", borderRadius: "999px", marginBottom: "0.75rem" }}>
              {black ? black.prazo.toUpperCase() : natal ? "PRESENTES DE NATAL" : "PREÇOS REDUZIDOS"}
            </span>
            {black ? (
              /* O mesmo dourado varrendo as letras do vídeo e da faixa do topo:
                 quem chega pelo anúncio tem que reconhecer a promoção aqui. */
              <h2 style={{
                fontSize: isMobile ? "2rem" : "3.25rem", fontWeight: 900, margin: 0, lineHeight: 1.05,
                background: "linear-gradient(100deg,#8d6f14,#e8c766 36%,#fff6d8 50%,#e8c766 64%,#8d6f14)",
                WebkitBackgroundClip: "text", backgroundClip: "text", color: "transparent",
              }}>
                BLACK NOVEMBER
              </h2>
            ) : (
              <h2 style={{ fontSize: isMobile ? "1.75rem" : "3rem", fontWeight: 900, color: natal ? "#f6f1e6" : "var(--sale-text)", margin: 0, lineHeight: 1 }}>
                {natal ? "🎄 Para presentear" : "🔥 SALE"}
              </h2>
            )}
          </div>
          <p style={{ textAlign: "center", color: black || natal ? "rgba(246,241,230,0.72)" : "var(--text-muted)", marginBottom: isMobile ? "1.5rem" : "2.5rem", fontSize: isMobile ? "0.8rem" : "1rem" }}>
            {saleProducts.length > 0
              ? black
                ? `${saleProducts.length} peças com o preço já abaixado — enquanto durar o estoque`
                : `${saleProducts.length} peça${saleProducts.length === 1 ? "" : "s"} com desconto agora — enquanto durar o estoque`
              : "Fique atento para nossas promoções exclusivas"}
          </p>
          {saleProducts.length > 0 ? (
            <div className="grade-vitrine">
              {saleProducts.map((product, i) => (
                <ProductCard key={product.id} product={product} indice={i} />
              ))}
            </div>
          ) : null}
          {saleProducts.length > 0 ? (
            <div style={{ textAlign: "center", marginTop: isMobile ? "1.25rem" : "2rem" }}>
              <Link href="/produtos?sale=1" style={{ display: "inline-flex", alignItems: "center", gap: "0.5rem", backgroundColor: black ? "#e8c766" : "var(--sale)", color: black ? "#07060a" : "var(--bg)", fontWeight: 900, padding: isMobile ? "0.75rem 1.5rem" : "0.9rem 2rem", borderRadius: "0.875rem", textDecoration: "none", fontSize: isMobile ? "0.85rem" : "0.95rem", boxShadow: black ? "0 4px 22px rgba(232,199,102,0.35)" : "0 4px 18px rgba(231,76,60,0.35)" }}>
                {black || natal ? "Ver todas as peças" : "Ver tudo em SALE"} <ArrowRight size={16} />
              </Link>
            </div>
          ) : (
            <div style={{ textAlign: "center", padding: "3rem 1rem", backgroundColor: "var(--bg-card)", borderRadius: "1rem", border: "1px solid rgba(231,76,60,0.2)" }}>
              <span style={{ fontSize: "3rem", display: "block", marginBottom: "1rem" }}>🎉</span>
              <p style={{ color: "var(--text-muted)", fontSize: "1rem", fontWeight: 600 }}>Volte em breve para aproveitar ofertas especiais!</p>
            </div>
          )}
        </div>
      </section>

      {/* Home Try-On */}
      <section style={{ padding: isMobile ? "2rem 1rem" : "4.5rem 1.5rem", backgroundColor: "var(--bg-card)", borderBottom: "1px solid var(--border)" }}>
        <div style={{ maxWidth: 1100, margin: "0 auto", textAlign: "center" }}>
          <p style={{ fontSize: "0.72rem", fontWeight: 700, color: "var(--gold)", letterSpacing: "0.15em", marginBottom: "0.75rem" }}>COMO FUNCIONA</p>
          <h2 style={{ fontSize: isMobile ? "1.4rem" : "2rem", fontWeight: 900, color: "var(--text-main)", marginBottom: "0.75rem" }}>
            Experimente em casa. Compre só se amar.
          </h2>
          <p style={{ color: "var(--text-sub)", fontSize: isMobile ? "0.85rem" : "1rem", lineHeight: 1.7, maxWidth: 560, margin: "0 auto 2.5rem" }}>
            Escolha suas peças, receba em casa, experimente com calma — e leve só o que decidir ficar. Sem risco, sem pressa.
          </p>
          <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "repeat(3, 1fr)", gap: isMobile ? "1rem" : "1.5rem", textAlign: isMobile ? "left" : "center" }}>
            {[
              { icon: "🛍️", title: "Escolha suas peças", desc: "Monte seu pedido com o que combina com você." },
              { icon: "🏠", title: "Experimente em casa", desc: "No seu tempo, sem fila de provador e sem pressa." },
              { icon: "💛", title: "Fique só com o que amar", desc: "Devolva o resto, sem burocracia." },
            ].map(step => (
              <div key={step.title} style={{ padding: isMobile ? "1rem" : "1.5rem", backgroundColor: "var(--bg)", borderRadius: "1rem", border: "1px solid var(--border)" }}>
                <div style={{ fontSize: "1.75rem", marginBottom: "0.5rem" }}>{step.icon}</div>
                <p style={{ fontWeight: 800, color: "var(--text-main)", fontSize: "0.95rem", marginBottom: "0.25rem" }}>{step.title}</p>
                <p style={{ color: "var(--text-muted)", fontSize: "0.82rem", lineHeight: 1.5 }}>{step.desc}</p>
              </div>
            ))}
          </div>
          <Link href="/sobre" style={{ display: "inline-flex", alignItems: "center", gap: "0.4rem", marginTop: "2rem", color: "var(--gold)", fontWeight: 700, fontSize: "0.9rem", textDecoration: "none" }}>
            Como funciona o Home Try-On <ArrowRight size={15} />
          </Link>
        </div>
      </section>

      {/* Categorias */}
      <section style={{ padding: isMobile ? "1.5rem 1rem" : "5rem 1.5rem", backgroundColor: "var(--bg)" }}>
        <div style={{ maxWidth: 1200, margin: "0 auto" }}>
          <h2 style={{ fontSize: isMobile ? "1.25rem" : "2.2rem", fontWeight: 900, color: "var(--text-main)", marginBottom: isMobile ? "1.5rem" : "2.5rem", textAlign: "center" }}>
            Explora por Coleção
          </h2>
          <div style={{ display: "grid", gridTemplateColumns: isMobile ? "repeat(auto-fit, minmax(85px, 1fr))" : "repeat(auto-fill, minmax(140px, 1fr))", gap: isMobile ? "0.5rem" : "0.875rem" }}>
            {categories.map(cat => (
              <Link key={cat.id} href={`/produtos?categoria=${cat.slug}`}
                style={{ padding: isMobile ? "0.5rem" : "1rem", backgroundColor: "var(--bg-card)", border: "1px solid var(--border)", borderRadius: "0.625rem", textAlign: "center", textDecoration: "none", color: "var(--text-main)", fontSize: isMobile ? "0.7rem" : "0.85rem", fontWeight: 700, transition: "all 0.2s", cursor: "pointer" }}>
                <span style={{ fontSize: isMobile ? "1.25rem" : "2rem", marginRight: isMobile ? "0.25rem" : "0.5rem", display: "block", marginBottom: "0.25rem" }}>{categoryIcons[cat.name] || "✨"}</span>
                {cat.name}
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Destaques */}
      <section style={{ padding: isMobile ? "1.5rem 1rem" : "5rem 1.5rem", backgroundColor: "var(--bg-card)" }}>
        <div style={{ maxWidth: 1200, margin: "0 auto" }}>
          <h2 style={{ fontSize: isMobile ? "1.25rem" : "2.2rem", fontWeight: 900, color: "var(--text-main)", marginBottom: "0.75rem", textAlign: "center" }}>
            ✨ Destaques
          </h2>
          <p style={{ textAlign: "center", color: "var(--text-muted)", marginBottom: isMobile ? "1.5rem" : "2.5rem", fontSize: isMobile ? "0.8rem" : "1rem" }}>
            As peças mais procuradas da coleção
          </p>
          <div className="grade-vitrine">
            {featuredProducts.map((product, i) => (
              <ProductCard key={product.id} product={product} indice={i} />
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
