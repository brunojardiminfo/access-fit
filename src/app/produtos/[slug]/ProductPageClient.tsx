"use client";

import { useEffect, useState } from "react";
import { evento, emReais } from "@/lib/pixel";
import { useParams } from "next/navigation";
import { useCart } from "@/store/cart";
import { formatCurrency, parseJson } from "@/lib/utils";
import { getSaleInfo, calculateSalePrice } from "@/lib/saleHelper";
import Link from "next/link";
import SizeGuide from "@/app/components/SizeGuide";
import RecommendedProducts from "@/app/components/RecommendedProducts";
import CompleteOLook from "@/app/components/CompleteOLook";
import { bolinhasDeCor } from "@/lib/cores";
import {
  parseEstoque, quantidadeDe, totalDaCor, coresParaVitrine, tamanhosDaCor,
  temEstoquePorVariacao, temCorNoEstoque, SEM_COR,
} from "@/lib/variacoes";

type ConjuntoItem = { id: string; name: string; price: number; quantity: number; stock?: number | null };

type Product = {
  id: string; name: string; slug: string; description: string | null;
  price: number; compareAt: number | null; images: string;
  sizes: string; sizeRange: string | null; colors: string; stock: number; sku: string | null; sizeStock: string;
  isConjunto: boolean; sellComponentsSeparately: boolean; conjuntoItems: ConjuntoItem[];
  createdAt: string | Date; restockedAt?: string | Date | null;
  onSale?: boolean; saleDiscount?: number | null; saleBlocked?: boolean;
  category: { name: string; slug: string };
};

export default function ProductPageClient() {
  const params = useParams();
  const { addItem, openCart } = useCart();
  const [product, setProduct] = useState<Product | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFoundState, setNotFoundState] = useState(false);
  const [selectedSize, setSelectedSize] = useState("");
  const [selectedColor, setSelectedColor] = useState("");
  const [selectedImage, setSelectedImage] = useState(0);
  const [added, setAdded] = useState(false);
  const [lightbox, setLightbox] = useState(false);
  const [selectedComponent, setSelectedComponent] = useState<string | null>(null);
  const [showWaitlist, setShowWaitlist] = useState(false);
  const [waitName, setWaitName] = useState("");
  const [waitPhone, setWaitPhone] = useState("");
  const [waitSaved, setWaitSaved] = useState(false);

  useEffect(() => {
    fetch(`/api/produtos/${params.slug}`)
      .then(r => { if (!r.ok) { setNotFoundState(true); setLoading(false); return null; } return r.json(); })
      .then(data => {
        if (!data) return;
        setProduct(data);
        const sizes = parseJson<string[]>(data.sizes, []);
        const sizeStock = parseJson<Record<string, number>>(data.sizeStock, {});
        const hasSizeStock = Object.keys(sizeStock).length > 0;
        const firstAvailable = hasSizeStock ? sizes.find(s => (sizeStock[s] ?? 0) > 0) : sizes[0];
        setSelectedSize(firstAvailable || sizes[0] || "");
        setLoading(false);
        /*
         * ViewContent é o que ensina a Meta QUE TIPO de peça atrai cada
         * pessoa. Sem ele a campanha sabe que alguém visitou a loja, mas não
         * o quê — e o público parecido que ela monta vira o de quem gosta de
         * loja, não o de quem gosta destas peças.
         *
         * Disparado aqui dentro, e não num efeito separado: a peça chega por
         * fetch, e um efeito que olhasse `product` rodaria uma vez com ele
         * ainda nulo.
         */
        evento("ViewContent", {
          ...emReais(data.price),
          content_type: "product",
          content_ids: [data.id],
          content_name: data.name,
        });
      });
  }, [params.slug]);

  if (loading) return (
    <div style={{ minHeight: "60vh", display: "flex", alignItems: "center", justifyContent: "center", backgroundColor: "var(--bg)" }}>
      <div style={{ width: 36, height: 36, border: "3px solid rgba(184,137,26,0.2)", borderTopColor: "var(--gold)", borderRadius: "50%", animation: "spin 0.8s linear infinite" }} />
      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </div>
  );

  if (notFoundState || !product) return (
    <div style={{ minHeight: "60vh", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: "1rem", backgroundColor: "var(--bg)" }}>
      <p style={{ color: "var(--text-sub)" }}>Produto não encontrado.</p>
      <Link href="/produtos" style={{ color: "var(--gold)", textDecoration: "none", fontWeight: 700 }}>← Ver todos os produtos</Link>
    </div>
  );

  const images = parseJson<string[]>(product.images, []);
  const sizes = parseJson<string[]>(product.sizes, []);
  const coresCadastradas = parseJson<string[]>(product.colors, []);
  const estoque = parseEstoque(product.sizeStock);
  const hasSizeStock = temEstoquePorVariacao(estoque);
  const estoquePorCor = temCorNoEstoque(estoque);

  // Só entram as cores com peça na prateleira: cor cadastrada e esgotada não
  // é oferecida. Enquanto o estoque estiver no formato antigo, sem cor, as
  // cores seguem informativas — igual ao que a vitrine já mostra.
  const coresEmEstoque = estoquePorCor
    ? coresParaVitrine(coresCadastradas, estoque)
    : [];
  const cores = bolinhasDeCor(estoquePorCor ? coresEmEstoque : coresCadastradas);
  const precisaEscolherCor = coresEmEstoque.length > 0;
  const corAtual = precisaEscolherCor ? selectedColor : "";

  const corDisponivel = (cor: string) => totalDaCor(estoque, cor) > 0;

  /** O que de fato vai para a tela — e o que o rótulo deve contar. */
  const coresVisiveis = cores.filter(c => !precisaEscolherCor || corDisponivel(c.nome));

  // Sem estoque lançado, tudo disponível (comportamento antigo). Com cor
  // escolhida, o tamanho é julgado dentro daquela cor.
  const isSizeAvailable = (size: string) => {
    if (!hasSizeStock) return true;
    // Antes de escolher a cor nao da para dizer se o tamanho existe: depende
    // da cor. Nenhum tamanho aparece riscado ate a cliente escolher.
    if (precisaEscolherCor) return !corAtual || quantidadeDe(estoque, corAtual, size) > 0;
    return quantidadeDe(estoque, SEM_COR, size) > 0;
  };

  // Tamanhos que aparecem: os da cor escolhida, senão os cadastrados na peça
  const tamanhosVisiveis = precisaEscolherCor && corAtual
    ? (() => {
        const daCor = tamanhosDaCor(estoque, corAtual, sizes);
        return daCor.length > 0 ? daCor : sizes;
      })()
    : sizes;

  const selectedSizeAvailable = !selectedSize || isSizeAvailable(selectedSize);
  const faltaEscolherCor = precisaEscolherCor && !corAtual;
  const discount = product.compareAt ? Math.round((1 - product.price / product.compareAt) * 100) : null;
  const createdDate = typeof product.createdAt === "string" ? new Date(product.createdAt) : product.createdAt;
  const saleInfo = getSaleInfo({
    price: product.price,
    createdAt: createdDate,
    restockedAt: product.restockedAt ?? null,
    onSale: product.onSale,
    saleDiscount: product.saleDiscount,
    saleBlocked: product.saleBlocked,
  });
  const finalPrice = saleInfo ? saleInfo.salePrice : product.price;
  // Componentes do conjunto seguem o mesmo percentual de desconto da peca
  const componentPrice = (value: number) => saleInfo ? calculateSalePrice(value, saleInfo.discount) : value;
  // Levar so o top desmonta um conjunto, entao quem manda no que da para vender
  // e sempre o estoque do conjunto — nao existe contador por peca.
  const outOfStock = product.stock === 0;

  // Calcular economia do conjunto
  const calculateComponentsTotal = () => {
    if (!product.isConjunto || product.conjuntoItems.length === 0) return 0;
    return product.conjuntoItems.reduce((sum, c) => sum + c.price, 0);
  };
  const componentsTotalPrice = calculateComponentsTotal();
  const bundleSavings = product.isConjunto && componentsTotalPrice > 0 ? componentsTotalPrice - product.price : 0;
  const bundleSavingsPercent = bundleSavings > 0 ? Math.round((bundleSavings / componentsTotalPrice) * 100) : 0;

  const handleAddToCart = () => {
    if (product.isConjunto && product.sellComponentsSeparately && !selectedComponent) {
      alert("Selecione qual opção deseja comprar");
      return;
    }
    if (outOfStock) return;
    if (!selectedSizeAvailable) return;
    if (faltaEscolherCor) return;

    let itemName = product.name;
    let itemPrice = finalPrice;
    let itemCheio = product.price;
    let peca = "";

    if (selectedComponent && selectedComponent !== "completo") {
      const component = product.conjuntoItems.find(c => c.id === selectedComponent);
      if (component) {
        itemName = `${product.name} - ${component.name}`;
        itemPrice = componentPrice(component.price);
        itemCheio = component.price;
        peca = component.name;
      }
    }

    addItem({
      productId: product.id, name: itemName, price: itemPrice,
      precoCheio: itemCheio, descontoSale: saleInfo?.discount ?? 0,
      image: images[0] || "", size: selectedSize || "Único",
      color: corAtual || "Padrão", componentName: peca || undefined, quantity: 1,
    });
    evento("AddToCart", {
      ...emReais(itemPrice),
      content_type: "product",
      content_ids: [product.id],
      content_name: itemName,
    });
    setAdded(true);
    setTimeout(() => setAdded(false), 2500);
    openCart();
  };

  return (
    <div style={{ backgroundColor: "var(--bg)", minHeight: "100vh" }}>
      {/* Breadcrumb */}
      <div style={{ backgroundColor: "var(--bg-card)", borderBottom: "1px solid var(--border)", padding: "0.875rem 2rem" }}>
        <div style={{ maxWidth: 1200, margin: "0 auto", fontSize: "0.78rem", color: "var(--text-muted)" }}>
          <Link href="/" style={{ color: "var(--gold)", textDecoration: "none" }}>Início</Link>
          <span style={{ margin: "0 0.4rem" }}>›</span>
          <Link href="/produtos" style={{ color: "var(--gold)", textDecoration: "none" }}>Coleção</Link>
          <span style={{ margin: "0 0.4rem" }}>›</span>
          <Link href={`/produtos?categoria=${product.category.slug}`} style={{ color: "var(--gold)", textDecoration: "none" }}>{product.category.name}</Link>
          <span style={{ margin: "0 0.4rem" }}>›</span>
          <span style={{ color: "var(--text-sub)" }}>{product.name}</span>
        </div>
      </div>

      <div style={{ maxWidth: 1200, margin: "0 auto", padding: "2rem 1.5rem" }}>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: "3rem", alignItems: "flex-start" }}>

          {/* Galeria */}
          <div>
            <div onClick={() => images[selectedImage] && setLightbox(true)}
              className="foto-zoom"
              style={{ borderRadius: "1.25rem", overflow: "hidden", backgroundColor: "var(--bg-soft)", aspectRatio: "3/4", border: "1px solid var(--border)", boxShadow: "0 4px 20px rgba(0,0,0,0.08)", cursor: images[selectedImage] ? "zoom-in" : "default", position: "relative" }}>
              {images[selectedImage] ? (
                // A key troca o elemento a cada foto, e é isso que faz a
                // animação de entrada rodar de novo em vez de só na primeira.
                <img key={selectedImage} className="troca-suave" src={images[selectedImage]} alt={product.name} style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
              ) : (
                <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", color: "var(--gold)", fontSize: "0.875rem", opacity: 0.5 }}>
                  Foto em breve
                </div>
              )}
              {images[selectedImage] && (
                <div style={{ position: "absolute", bottom: 10, right: 10, backgroundColor: "rgba(0,0,0,0.45)", borderRadius: "0.5rem", padding: "4px 8px", fontSize: "0.65rem", color: "var(--text-main)", fontWeight: 700 }}>
                  🔍 Ampliar
                </div>
              )}
            </div>
            {images.length > 1 && (
              <div style={{ display: "flex", gap: "0.5rem", marginTop: "0.875rem", flexWrap: "wrap" }}>
                {images.map((img, i) => (
                  <button key={i} onClick={() => setSelectedImage(i)}
                    style={{ width: 68, height: 68, borderRadius: "0.625rem", overflow: "hidden", border: `2px solid ${selectedImage === i ? "var(--gold)" : "var(--border)"}`, cursor: "pointer", padding: 0, backgroundColor: "var(--bg-soft)", flexShrink: 0 }}>
                    <img src={img} alt="" style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Lightbox */}
          {lightbox && (
            <div onClick={() => setLightbox(false)}
              style={{ position: "fixed", inset: 0, backgroundColor: "rgba(0,0,0,0.92)", zIndex: 1000, display: "flex", alignItems: "center", justifyContent: "center" }}>
              {/* Fechar */}
              <button onClick={() => setLightbox(false)}
                style={{ position: "absolute", top: 20, right: 20, background: "rgba(255,255,255,0.1)", border: "none", color: "var(--text-main)", width: 44, height: 44, borderRadius: "50%", fontSize: "1.25rem", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" }}>
                ✕
              </button>
              {/* Seta esquerda */}
              {images.length > 1 && (
                <button onClick={e => { e.stopPropagation(); setSelectedImage(i => (i - 1 + images.length) % images.length); }}
                  style={{ position: "absolute", left: 16, background: "rgba(255,255,255,0.1)", border: "none", color: "var(--text-main)", width: 48, height: 48, borderRadius: "50%", fontSize: "1.5rem", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" }}>
                  ‹
                </button>
              )}
              {/* Imagem */}
              <img src={images[selectedImage]} alt={product.name} onClick={e => e.stopPropagation()}
                style={{ maxHeight: "90vh", maxWidth: "90vw", objectFit: "contain", borderRadius: "0.75rem", boxShadow: "0 8px 40px rgba(0,0,0,0.5)" }} />
              {/* Seta direita */}
              {images.length > 1 && (
                <button onClick={e => { e.stopPropagation(); setSelectedImage(i => (i + 1) % images.length); }}
                  style={{ position: "absolute", right: 16, background: "rgba(255,255,255,0.1)", border: "none", color: "var(--text-main)", width: 48, height: 48, borderRadius: "50%", fontSize: "1.5rem", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" }}>
                  ›
                </button>
              )}
              {/* Contador */}
              {images.length > 1 && (
                <div style={{ position: "absolute", bottom: 20, left: "50%", transform: "translateX(-50%)", display: "flex", gap: "6px" }}>
                  {images.map((_, i) => (
                    <div key={i} onClick={e => { e.stopPropagation(); setSelectedImage(i); }}
                      style={{ width: i === selectedImage ? 20 : 8, height: 8, borderRadius: "999px", backgroundColor: i === selectedImage ? "var(--gold)" : "rgba(255,255,255,0.4)", cursor: "pointer", transition: "width 0.2s" }} />
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Detalhes */}
          <div>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "1rem" }}>
              <p style={{ fontSize: "0.75rem", color: "var(--gold)", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.1em" }}>
                {product.category.name}
              </p>
              {product.sku && (
                <span style={{ fontSize: "0.68rem", color: "var(--text-muted)", fontFamily: "monospace", backgroundColor: "var(--bg-soft)", padding: "0.2rem 0.6rem", borderRadius: "999px", fontWeight: 700 }}>
                  {product.sku}
                </span>
              )}
            </div>
            <h1 style={{ fontSize: "clamp(1.5rem, 3vw, 2rem)", fontWeight: 900, color: "var(--text-main)", marginTop: "0.4rem", lineHeight: 1.2 }}>
              {product.name}
            </h1>

            <div style={{ display: "flex", alignItems: "center", gap: "0.875rem", marginTop: "1.25rem", flexWrap: "wrap" }}>
              <span style={{ fontSize: "2rem", fontWeight: 900, color: saleInfo ? "#e74c3c" : "var(--gold)" }}>{formatCurrency(finalPrice)}</span>
              {saleInfo ? (
                <>
                  <span style={{ fontSize: "1.1rem", color: "var(--text-muted)", textDecoration: "line-through" }}>{formatCurrency(product.compareAt || product.price)}</span>
                  <span style={{ backgroundColor: "var(--sale)", color: "var(--bg)", fontSize: "0.8rem", fontWeight: 900, padding: "0.2rem 0.7rem", borderRadius: "999px" }}>SALE -{saleInfo.discount}%</span>
                </>
              ) : product.compareAt ? (
                <>
                  <span style={{ fontSize: "1.1rem", color: "var(--text-muted)", textDecoration: "line-through" }}>{formatCurrency(product.compareAt)}</span>
                  <span style={{ backgroundColor: "rgba(184,137,26,0.12)", color: "var(--gold)", fontSize: "0.8rem", fontWeight: 900, padding: "0.2rem 0.7rem", borderRadius: "999px" }}>-{discount}%</span>
                </>
              ) : null}
            </div>

            {outOfStock && (
              <div style={{ marginTop: "0.75rem", padding: "0.6rem 1rem", backgroundColor: "rgba(255,138,122,0.14)", borderRadius: "0.625rem", fontSize: "0.8rem", color: "#ff8a7a", fontWeight: 700 }}>
                Produto esgotado no momento
              </div>
            )}

            {/* Cores */}
            {coresVisiveis.length > 0 && (
              <div style={{ marginTop: "1.75rem" }}>
                <p style={{ fontSize: "0.78rem", fontWeight: 700, color: "var(--text-sub)", marginBottom: "0.625rem", textTransform: "uppercase", letterSpacing: "0.05em" }}>
                  {precisaEscolherCor
                    ? <>Cor: <span style={{ color: "var(--gold)" }}>{corAtual || "escolha"}</span></>
                    : coresVisiveis.length === 1 ? "Cor" : `Cores disponíveis (${coresVisiveis.length})`}
                </p>
                <div style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap" }}>
                  {/*
                    COR ESGOTADA NÃO APARECE — nem apagada, nem riscada.
                    Antes, uma cor sem peça ficava na lista com 45% de opacidade
                    e um risco em cima. A intenção era "mostrar que existe"; o
                    efeito é o contrário do que a loja quer: a cliente ainda lê
                    a cor, entende que a peça vem naquele tom e só descobre que
                    não vem depois de tentar. Quem decide isso é
                    `coresParaVitrine`, que já corta as esgotadas antes de
                    chegar aqui; este filtro é a segunda tranca, para nenhuma
                    cor sem peça conseguir ser desenhada por outro caminho.
                  */}
                  {cores.filter(c => !precisaEscolherCor || corDisponivel(c.nome)).map(c => {
                    const escolhida = corAtual === c.nome;
                    return (
                      <button key={c.nome} type="button"
                        onClick={() => {
                          if (!precisaEscolherCor) return;
                          setSelectedColor(c.nome);
                          // Tamanho escolhido antes pode nao existir nesta cor
                          if (selectedSize && quantidadeDe(estoque, c.nome, selectedSize) <= 0) setSelectedSize("");
                        }}
                        style={{ display: "flex", alignItems: "center", gap: "0.4rem", padding: "0.35rem 0.7rem 0.35rem 0.4rem", borderRadius: "999px", border: `2px solid ${escolhida ? "var(--gold)" : "var(--border)"}`, backgroundColor: escolhida ? "var(--bg-soft)" : "var(--bg-card)", cursor: precisaEscolherCor ? "pointer" : "default" }}>
                        <span aria-hidden style={{ width: 16, height: 16, borderRadius: "50%", backgroundColor: c.fundo, border: `1px solid ${c.borda}`, display: "block", flexShrink: 0 }} />
                        {/* Cor sólida e texto cheio na pílula escolhida, de propósito.
                            Um fundo translúcido não tem cor própria: ele vira a
                            mistura do que estiver atrás. Se a folha de estilo
                            vier velha do cache do navegador, o que está atrás é
                            claro, o dourado a 16% vira creme e o rótulo creme
                            desaparece — 1,03:1. Sólido não depende do fundo. */}
                        <span style={{ fontSize: "0.82rem", fontWeight: escolhida ? 800 : 600, color: escolhida ? "var(--text-main)" : "var(--text-sub)" }}>{c.nome}</span>
                      </button>
                    );
                  })}
                </div>
                {faltaEscolherCor && (
                  <p style={{ fontSize: "0.75rem", color: "var(--gold)", fontWeight: 700, marginTop: "0.5rem" }}>
                    Escolha a cor para ver os tamanhos disponíveis.
                  </p>
                )}
                {!precisaEscolherCor && (
                  <p style={{ fontSize: "0.72rem", color: "var(--text-muted)", marginTop: "0.5rem" }}>
                    Combine a cor com a gente no WhatsApp ao finalizar o pedido.
                  </p>
                )}
              </div>
            )}

            {/* Tamanhos */}
            {sizes.length > 0 && (
              <div style={{ marginTop: "1.75rem" }}>
                <p style={{ fontSize: "0.78rem", fontWeight: 700, color: "var(--text-sub)", marginBottom: "0.625rem", textTransform: "uppercase", letterSpacing: "0.05em" }}>
                  Tamanho: <span style={{ color: "var(--gold)" }}>{selectedSize}</span>
                </p>
                <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
                  {tamanhosVisiveis.map(size => {
                    const available = isSizeAvailable(size);
                    return (
                      <button key={size} onClick={() => available && setSelectedSize(size)} disabled={!available}
                        style={{ position: "relative", padding: "0.55rem 1.1rem", borderRadius: "0.625rem", border: `2px solid ${!available ? "var(--border)" : selectedSize === size ? "var(--gold)" : "var(--border)"}`, backgroundColor: !available ? "var(--bg-soft)" : selectedSize === size ? "var(--gold)" : "var(--bg-card)", color: !available ? "var(--text-muted)" : selectedSize === size ? "var(--bg)" : "var(--text-sub)", fontWeight: 700, fontSize: "0.9rem", cursor: available ? "pointer" : "not-allowed", transition: "all 0.15s", textDecoration: !available ? "line-through" : "none" }}>
                        {size}
                      </button>
                    );
                  })}
                </div>
                {selectedSize && !selectedSizeAvailable && (
                  <p style={{ fontSize: "0.78rem", color: "#ff8a7a", marginTop: "0.5rem" }}>Esgotado nesse tamanho.</p>
                )}
              </div>
            )}

            {/* Guia de Tamanho Inteligente */}
            <SizeGuide productSizeRange={product.sizeRange} productName={product.name} />

            {/* Seleção de Componentes */}
            {product.isConjunto && product.sellComponentsSeparately && (
              <div style={{ marginTop: "1.75rem", padding: "1.25rem", backgroundColor: "var(--bg-card)", borderRadius: "0.875rem", border: "1px solid rgba(184,137,26,0.2)" }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "1rem" }}>
                  <h3 style={{ fontSize: "0.72rem", fontWeight: 800, color: "var(--gold)", letterSpacing: "0.1em", textTransform: "uppercase" }}>💰 Escolha o que comprar</h3>
                  {bundleSavings > 0 && (
                    <div style={{ backgroundColor: "rgba(95,211,122,0.14)", color: "#5fd37a", padding: "0.4rem 0.8rem", borderRadius: "999px", fontSize: "0.75rem", fontWeight: 700 }}>
                      💚 Economize {formatCurrency(bundleSavings)} ({bundleSavingsPercent}%)
                    </div>
                  )}
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
                  {/* Conjunto Completo */}
                  {(() => {
                    const compSoldOut = product.stock === 0;
                    return (
                      <label style={{ display: "flex", alignItems: "center", gap: "0.75rem", padding: "0.75rem", backgroundColor: compSoldOut ? "var(--bg-soft)" : selectedComponent === "completo" ? "rgba(184,137,26,0.08)" : "var(--bg)", borderRadius: "0.625rem", border: `2px solid ${compSoldOut ? "var(--border)" : selectedComponent === "completo" ? "var(--gold)" : "var(--border)"}`, cursor: compSoldOut ? "not-allowed" : "pointer", opacity: compSoldOut ? 0.55 : 1 }}>
                        <input type="radio" name="component" value="completo" checked={selectedComponent === "completo"} onChange={() => !compSoldOut && setSelectedComponent("completo")} disabled={compSoldOut} style={{ width: "1.1rem", height: "1.1rem", accentColor: "var(--gold)", cursor: compSoldOut ? "not-allowed" : "pointer" }} />
                        <div style={{ flex: 1 }}>
                          <p style={{ fontWeight: 700, color: compSoldOut ? "var(--text-muted)" : "var(--text-main)", fontSize: "0.9rem", textDecoration: compSoldOut ? "line-through" : "none" }}>Conjunto Completo</p>
                          <p style={{ fontSize: "0.8rem", color: "var(--text-muted)" }}>{compSoldOut ? "Esgotado" : "Todas as peças juntas"}</p>
                        </div>
                        <span style={{ fontSize: "1rem", fontWeight: 900, color: compSoldOut ? "var(--text-muted)" : saleInfo ? "#e74c3c" : "var(--gold)" }}>{formatCurrency(finalPrice)}</span>
                      </label>
                    );
                  })()}
                  {/* Componentes individuais */}
                  {product.conjuntoItems.map(comp => {
                    const compStock = comp.stock ?? 0;
                    const compSoldOut = compStock < 0; // < 0 = foi vendido e esgotou
                    return (
                      <label key={comp.id} style={{ display: "flex", alignItems: "center", gap: "0.75rem", padding: "0.75rem", backgroundColor: compSoldOut ? "var(--bg-soft)" : selectedComponent === comp.id ? "rgba(184,137,26,0.08)" : "var(--bg)", borderRadius: "0.625rem", border: `2px solid ${compSoldOut ? "var(--border)" : selectedComponent === comp.id ? "var(--gold)" : "var(--border)"}`, cursor: compSoldOut ? "not-allowed" : "pointer", opacity: compSoldOut ? 0.55 : 1 }}>
                        <input type="radio" name="component" value={comp.id} checked={selectedComponent === comp.id} onChange={() => !compSoldOut && setSelectedComponent(comp.id)} disabled={compSoldOut} style={{ width: "1.1rem", height: "1.1rem", accentColor: "var(--gold)", cursor: compSoldOut ? "not-allowed" : "pointer" }} />
                        <div style={{ flex: 1 }}>
                          <p style={{ fontWeight: 700, color: compSoldOut ? "var(--text-muted)" : "var(--text-main)", fontSize: "0.9rem", textDecoration: compSoldOut ? "line-through" : "none" }}>{comp.name}</p>
                          {compSoldOut && <p style={{ fontSize: "0.75rem", color: "#ff8a7a" }}>Esgotado</p>}
                        </div>
                        <span style={{ fontSize: "1rem", fontWeight: 900, color: compSoldOut ? "var(--text-muted)" : saleInfo ? "#e74c3c" : "var(--gold)" }}>{formatCurrency(componentPrice(comp.price))}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Botão */}
            {(() => {
              const selectedComp = selectedComponent && selectedComponent !== "completo"
                ? product.conjuntoItems.find(c => c.id === selectedComponent) : null;
              const selectedCompSoldOut = selectedComponent === "completo" ? product.stock === 0
                : selectedComp ? (selectedComp.stock ?? 0) < 0 : false;
              const btnDisabled = outOfStock || selectedCompSoldOut || !selectedSizeAvailable || faltaEscolherCor;
              return (
                <button onClick={handleAddToCart} disabled={btnDisabled}
                  style={{ width: "100%", marginTop: "2rem", padding: "1rem 1.5rem", backgroundColor: added ? "#2a6a2a" : btnDisabled ? "var(--bg-card)" : "var(--bg-soft)", color: added ? "var(--text-main)" : btnDisabled ? "var(--text-muted)" : "var(--text-main)", fontWeight: 900, fontSize: "1rem", border: "none", borderRadius: "0.875rem", cursor: btnDisabled ? "not-allowed" : "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: "0.5rem", transition: "background-color 0.3s", letterSpacing: "0.03em", boxShadow: btnDisabled ? "none" : "0 4px 14px rgba(26,21,16,0.25)" }}>
                  {added ? "✓ Adicionado ao carrinho!"
                    : faltaEscolherCor ? "Escolha a cor"
                    : btnDisabled ? "Esgotado"
                    : "🛍️ Adicionar ao Carrinho"}
                </button>
              );
            })()}

            <CompleteOLook productSlug={product.slug} />

            {/* Me avise quando voltar */}
            {outOfStock && (
              <div style={{ marginTop: "0.75rem" }}>
                {!waitSaved ? (!showWaitlist ? (
                  <button onClick={() => setShowWaitlist(true)} style={{ width: "100%", padding: "0.875rem", backgroundColor: "var(--bg)", border: "2px solid var(--gold)", borderRadius: "0.875rem", color: "var(--gold)", fontWeight: 700, fontSize: "0.95rem", cursor: "pointer" }}>
                    🔔 Me avise quando voltar ao estoque
                  </button>
                ) : (
                  <div style={{ backgroundColor: "var(--bg)", border: "1px solid rgba(184,137,26,0.3)", borderRadius: "0.875rem", padding: "1.25rem" }}>
                    <p style={{ fontWeight: 700, color: "var(--text-main)", marginBottom: "0.875rem" }}>🔔 Lista de espera</p>
                    <div style={{ display: "flex", flexDirection: "column", gap: "0.625rem", marginBottom: "0.875rem" }}>
                      <input placeholder="Seu nome" value={waitName} onChange={e => setWaitName(e.target.value)} style={{ padding: "0.625rem 0.875rem", border: "1px solid var(--border)", borderRadius: "0.5rem", fontSize: "0.875rem", backgroundColor: "var(--bg-card)", outline: "none" }} />
                      <input placeholder="WhatsApp (51) 9..." value={waitPhone} onChange={e => setWaitPhone(e.target.value)} style={{ padding: "0.625rem 0.875rem", border: "1px solid var(--border)", borderRadius: "0.5rem", fontSize: "0.875rem", backgroundColor: "var(--bg-card)", outline: "none" }} />
                    </div>
                    <div style={{ display: "flex", gap: "0.5rem" }}>
                      <button onClick={async () => { if (!waitName || !waitPhone) return; await fetch("/api/lista-espera", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ productId: product.id, name: waitName, phone: waitPhone }) }); setWaitSaved(true); }}
                        style={{ flex: 1, backgroundColor: "var(--gold)", color: "#16110b", border: "none", borderRadius: "0.625rem", padding: "0.625rem", fontWeight: 700, cursor: "pointer" }}>
                        Entrar na lista
                      </button>
                      <button onClick={() => setShowWaitlist(false)} style={{ backgroundColor: "var(--bg-card)", border: "1px solid var(--border)", color: "var(--text-muted)", borderRadius: "0.625rem", padding: "0.625rem 0.875rem", fontWeight: 700, cursor: "pointer" }}>✕</button>
                    </div>
                  </div>
                )) : (
                  <div style={{ backgroundColor: "rgba(95,211,122,0.12)", border: "1px solid rgba(95,211,122,0.25)", borderRadius: "0.875rem", padding: "1rem", textAlign: "center" }}>
                    <p style={{ fontWeight: 700, color: "#5fd37a" }}>✅ Você está na lista!</p>
                    <p style={{ fontSize: "0.8rem", color: "#5a8a5a", marginTop: "0.25rem" }}>Avisaremos quando chegar.</p>
                  </div>
                )}
              </div>
            )}

            {/* Descrição */}
            {product.description && (
              <div style={{ marginTop: "1.75rem", padding: "1.25rem", backgroundColor: "var(--bg-card)", borderRadius: "0.875rem", border: "1px solid var(--border)" }}>
                <h3 style={{ fontSize: "0.72rem", fontWeight: 800, color: "var(--gold)", letterSpacing: "0.1em", textTransform: "uppercase", marginBottom: "0.625rem" }}>Descrição</h3>
                <p style={{ color: "var(--text-sub)", fontSize: "0.875rem", lineHeight: 1.75 }}>{product.description}</p>
              </div>
            )}

            {/* Info */}
            <div style={{ marginTop: "1.25rem", display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.75rem" }}>
              {[
                { icon: "🚚", title: "Entrega", desc: "Enviamos para todo o Brasil" },
                { icon: "🔄", title: "Troca", desc: "Troca em até 7 dias" },
              ].map(item => (
                <div key={item.title} style={{ padding: "0.875rem", backgroundColor: "var(--bg-card)", borderRadius: "0.75rem", border: "1px solid var(--border)" }}>
                  <div style={{ fontSize: "1.25rem", marginBottom: "0.3rem" }}>{item.icon}</div>
                  <p style={{ fontSize: "0.75rem", fontWeight: 800, color: "var(--text-main)" }}>{item.title}</p>
                  <p style={{ fontSize: "0.72rem", color: "var(--text-muted)", marginTop: "0.1rem" }}>{item.desc}</p>
                </div>
              ))}
            </div>

            {/* Produtos Recomendados */}
            <RecommendedProducts productSlug={product.slug} />
          </div>
        </div>
      </div>
    </div>
  );
}
