"use client";

import Link from "next/link";
import { formatCurrency, parseJson } from "@/lib/utils";
import { getSaleInfo } from "@/lib/saleHelper";
import { seloDeFrescor, TEXTO_SELO } from "@/lib/selos";
import { bolinhasDeCor } from "@/lib/cores";
import { coresParaVitrine, parseEstoque } from "@/lib/variacoes";
import { useCart } from "@/store/cart";

type Product = {
  id: string; name: string; slug: string; price: number;
  compareAt: number | null; images: string; sizes: string;
  colors: string; sizeStock?: string | null; stock: number; createdAt: string | Date;
  restockedAt?: string | Date | null;
  onSale?: boolean; saleDiscount?: number | null; saleBlocked?: boolean;
  category: { name: string };
};

/**
 * `indice` só serve para a entrada em cascata da vitrine: cada card espera um
 * pouquinho mais que o anterior. Opcional — fora da vitrine o card entra direto.
 */
export default function ProductCard({ product, indice = 0 }: { product: Product; indice?: number }) {
  const { addItem, openCart } = useCart();
  const images = parseJson<string[]>(product.images, []);
  const sizes  = parseJson<string[]>(product.sizes, []);
  const discount = product.compareAt ? Math.round((1 - product.price / product.compareAt) * 100) : null;
  const createdDate = typeof product.createdAt === "string" ? new Date(product.createdAt) : product.createdAt;
  const selo = seloDeFrescor(product);
  // A bolinha e a lista de cores mostram só o que há na prateleira: cor
  // cadastrada e esgotada não aparece para a cliente.
  const cores = bolinhasDeCor(
    coresParaVitrine(parseJson<string[]>(product.colors, []), parseEstoque(product.sizeStock))
  );
  const saleInfo = getSaleInfo({
    price: product.price,
    createdAt: createdDate,
    restockedAt: product.restockedAt ?? null,
    onSale: product.onSale,
    saleDiscount: product.saleDiscount,
    saleBlocked: product.saleBlocked,
  });
  const finalPrice = saleInfo ? saleInfo.salePrice : product.price;
  const outOfStock = product.stock === 0;

  const handleAddToCart = (e: React.MouseEvent) => {
    e.preventDefault();
    if (outOfStock) return;
    window.location.href = `/produtos/${product.slug}`;
  };

  return (
    <Link href={`/produtos/${product.slug}`} style={{ textDecoration: "none", display: "block", height: "100%" }}>
      <div className="surgir cartao-peca"
        style={{
          borderRadius: "1rem", overflow: "hidden", backgroundColor: "var(--bg-card)",
          border: "1px solid var(--border)", boxShadow: "0 2px 8px rgba(0,0,0,0.05)",
          // Trava em 8: numa vitrine grande, a última peça não pode ficar meio
          // segundo esperando a vez de aparecer.
          ["--atraso" as string]: Math.min(indice, 8),
        }}>

        {/* Foto */}
        <div className="foto-zoom" style={{ position: "relative", aspectRatio: "3/4", backgroundColor: "var(--bg-soft)", overflow: "hidden" }}>
          {images[0] ? (
            <img src={images[0]} alt={product.name} style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
          ) : (
            <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: "0.5rem" }}>
              <svg width="40" height="40" viewBox="0 0 40 40" fill="none"><rect width="40" height="40" rx="20" fill="rgba(184,137,26,0.08)"/><path d="M14 28C14 21 17 15 20 15C23 15 26 21 26 28" stroke="var(--gold)" strokeWidth="1.5" strokeLinecap="round" opacity="0.5"/><circle cx="20" cy="11" r="3" stroke="var(--gold)" strokeWidth="1.5" opacity="0.5"/></svg>
              <span style={{ color: "var(--text-sub)", fontSize: "0.7rem", fontWeight: 600, textAlign: "center", padding: "0 0.5rem" }}>Foto em breve</span>
            </div>
          )}

          <div style={{ position: "absolute", top: 6, left: 6, display: "flex", flexDirection: "column", gap: "3px" }}>
            {selo && !outOfStock && (
              <span style={{ backgroundColor: selo === "novidade" ? "#2f8f52" : "var(--gold)", color: "var(--bg)", fontSize: "0.6rem", fontWeight: 900, padding: "2px 8px", borderRadius: "999px", whiteSpace: "nowrap" }}>
                {TEXTO_SELO[selo]}
              </span>
            )}
            {saleInfo && !outOfStock && (
              <span style={{ backgroundColor: "var(--sale)", color: "var(--bg)", fontSize: "0.6rem", fontWeight: 900, padding: "2px 8px", borderRadius: "999px", whiteSpace: "nowrap" }}>SALE</span>
            )}
            {discount && !saleInfo && !outOfStock && (
              <span style={{ backgroundColor: "var(--gold)", color: "#16110b", fontSize: "0.6rem", fontWeight: 900, padding: "2px 8px", borderRadius: "999px", whiteSpace: "nowrap" }}>-{discount}%</span>
            )}
            {outOfStock && (
              <span style={{ backgroundColor: "rgba(0,0,0,0.55)", color: "var(--text-main)", fontSize: "0.6rem", fontWeight: 900, padding: "2px 8px", borderRadius: "999px", whiteSpace: "nowrap" }}>Esgotado</span>
            )}
          </div>

          {cores.length > 0 && !outOfStock && (
            <div style={{ position: "absolute", bottom: 6, left: 6, display: "flex", alignItems: "center", gap: 4, backgroundColor: "rgba(255,255,255,0.88)", padding: "3px 6px", borderRadius: "999px", backdropFilter: "blur(3px)" }}>
              {cores.slice(0, 4).map(c => (
                <span key={c.nome} title={c.nome} aria-label={c.nome}
                  style={{ width: 11, height: 11, borderRadius: "50%", backgroundColor: c.fundo, border: `1px solid ${c.borda}`, display: "block", flexShrink: 0 }} />
              ))}
              {/* A pílula das bolinhas é branca de propósito, para a cor da peça
                  aparecer por cima da foto. Então o "+2" é escuro: creme sobre
                  branco some. */}
              {cores.length > 4 && (
                <span style={{ fontSize: "0.55rem", fontWeight: 800, color: "#3a2f1e", lineHeight: 1 }}>+{cores.length - 4}</span>
              )}
            </div>
          )}
        </div>

        {/* Info. O corpo estica e o preço desce para o rodapé: assim todos os
            cartões da linha terminam na mesma altura, mesmo com nome de duas
            linhas ou lista de cores mais longa. */}
        <div className="corpo-cartao" style={{ padding: "0.75rem" }}>
          <p style={{ fontSize: "0.65rem", color: "var(--gold)", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: "0.25rem" }}>
            {product.category.name}
          </p>
          <p style={{ fontSize: "0.8rem", fontWeight: 700, color: "var(--text-main)", lineHeight: 1.3, marginBottom: "0.4rem", overflow: "hidden", display: "-webkit-box", WebkitBoxOrient: "vertical" as const, WebkitLineClamp: 2, minHeight: "2.2em" }}>
            {product.name}
          </p>

          {sizes.length > 0 && (
            <div style={{ display: "flex", gap: "2px", flexWrap: "wrap", marginBottom: "0.5rem" }}>
              {sizes.slice(0, 4).map(s => (
                <span key={s} style={{ fontSize: "0.55rem", fontWeight: 700, padding: "1px 4px", borderRadius: "3px", backgroundColor: "var(--bg)", color: "var(--text-muted)", border: "1px solid var(--border)" }}>{s}</span>
              ))}
              {sizes.length > 4 && <span style={{ fontSize: "0.55rem", color: "var(--gold)", fontWeight: 700 }}>+{sizes.length - 4}</span>}
            </div>
          )}

          {/*
            A LISTA DE NOMES SEGUE AS BOLINHAS. As bolinhas já sumiam quando a
            peça esgotava; esta linha não, e o cartão ficava anunciando
            "3 cores: Preto, Rosa, Verde" embaixo de uma foto com o selo
            "Esgotado". Ler as duas coisas juntas é entender que a peça existe
            naquelas cores e está só faltando — o que é justamente o que não se
            quer prometer.
          */}
          {cores.length > 0 && !outOfStock && (
            <p style={{ fontSize: "0.58rem", color: "var(--text-muted)", fontWeight: 600, marginBottom: "0.5rem", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              {cores.length === 1 ? cores[0].nome : `${cores.length} cores: ${cores.map(c => c.nome).join(", ")}`}
            </p>
          )}

          {/* Preço e botão descem juntos para o pé do cartão, alinhados entre
              as peças da mesma linha. */}
          <div className="rodape-cartao" style={{ display: "flex", alignItems: "center", gap: "0.3rem", marginBottom: "0.6rem", flexWrap: "wrap" }}>
            <span style={{ fontSize: "1rem", fontWeight: 900, color: saleInfo ? "var(--sale-text)" : "var(--gold)" }}>{formatCurrency(finalPrice)}</span>
            {(product.compareAt || saleInfo) && (
              <span style={{ fontSize: "0.7rem", color: "var(--text-muted)", textDecoration: "line-through" }}>
                {formatCurrency(product.compareAt || product.price)}
              </span>
            )}
          </div>

          <button onClick={handleAddToCart} disabled={outOfStock}
            style={{ width: "100%", padding: "0.5rem", backgroundColor: outOfStock ? "var(--bg-card)" : "var(--bg-soft)", color: outOfStock ? "var(--text-muted)" : "var(--text-main)", fontWeight: 800, fontSize: "0.75rem", border: "none", borderRadius: "0.5rem", cursor: outOfStock ? "not-allowed" : "pointer", letterSpacing: "0.03em" }}>
            {outOfStock ? "Esgotado" : "Ver produto"}
          </button>
        </div>
      </div>
    </Link>
  );
}
