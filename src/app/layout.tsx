import type { Metadata, Viewport } from "next";
import { Inter, Playfair_Display } from "next/font/google";
import "./globals.css";
import Header from "@/components/layout/Header";
import FaixaBlackNovember from "@/components/layout/FaixaBlackNovember";
import FaixaNatal from "@/components/layout/FaixaNatal";
import { blackNovemberAtiva, chamadaDePrazo } from "@/lib/blackNovember";
import { natalAtivo, chamadaDoNatal } from "@/lib/natal";
import { maiorDescontoDoSale } from "@/lib/descontoDoSale";
import Footer from "@/components/layout/Footer";
import CartDrawer from "@/components/cart/CartDrawer";
import RegistroDeSacola from "@/components/cart/RegistroDeSacola";
import IdentificacaoModal from "@/components/cart/IdentificacaoModal";
import WhatsAppButton from "@/components/layout/WhatsAppButton";
import CampanhaBar from "@/components/layout/CampanhaBar";
import NotificationSubscriber from "@/components/NotificationSubscriber";
import { SessionProvider } from "next-auth/react";
import { headers } from "next/headers";
import MetaPixel from "@/components/MetaPixel";
import CapturaDeOrigem from "@/components/CapturaDeOrigem";
import { auth } from "@/lib/auth";

const inter = Inter({ subsets: ["latin"] });

/*
 * A serifada existe para UMA coisa: o "bom dia," do story de abertura.
 *
 * Aquele card era Inter em três tamanhos, tudo centralizado — e ele disse,
 * com razão, que dava para ver que não foi feito por gente. Contraste de
 * família (serifada em itálico contra sans pesada) é o que separa um card
 * desenhado de um card empilhado. Entra por next/font, que a nomeia pelo
 * nome real, e é por esse nome que o canvas a encontra.
 */
const playfair = Playfair_Display({
  subsets: ["latin"],
  style: ["normal", "italic"],
  weight: ["400", "500", "600"],
  display: "swap",
  variable: "--fonte-serifada",
});

export const metadata: Metadata = {
  title: "Access Fit — Desbloqueie sua energia infinita",
  description: "Moda fitness feminina com estilo, conforto e qualidade. Leggings, tops, conjuntos e mais.",
  icons: { icon: "/favicon.ico", apple: "/logo.png" },
  metadataBase: new URL("https://www.accessfit.com.br"),
  openGraph: {
    type: "website",
    locale: "pt_BR",
    url: "https://www.accessfit.com.br",
    siteName: "Access Fit",
    title: "Access Fit — Desbloqueie sua energia infinita",
    description: "Moda fitness feminina com estilo, conforto e qualidade. Leggings, tops, conjuntos e mais.",
    images: [{ url: "/logo.png", width: 512, height: 512, alt: "Access Fit" }],
  },
  twitter: {
    card: "summary",
    title: "Access Fit",
    description: "Moda fitness feminina com estilo, conforto e qualidade.",
    images: ["/logo.png"],
  },
  alternates: { canonical: "https://www.accessfit.com.br" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const headersList = await headers();
  const pathname = headersList.get("x-pathname") || "";
  const isAdmin = pathname.startsWith("/admin");

  /*
   * QUEM MEXE NA LOJA NÃO É PÚBLICO DA LOJA.
   *
   * Tirar o Pixel só do /admin não bastava: ele passa o dia na VITRINE,
   * conferindo foto, preço e estoque peça por peça. Cada uma dessas visitas
   * viraria um ViewContent, e a Meta aprenderia a procurar gente parecida
   * com o dono — a única pessoa que nunca vai comprar. O defeito não
   * apareceria em tela nenhuma: apareceria meses depois, como campanha cara
   * que não vende.
   *
   * Por sessão, não por caminho, porque é disso que se trata: é a PESSOA que
   * não deve ser medida, esteja ela onde estiver no site.
   */
  const sessao = await auth();
  const ehDaCasa = (sessao?.user as { role?: string } | undefined)?.role === "admin";
  // No checkout a barra sai de cena: o link do WhatsApp tiraria a cliente
  // da finalização do pedido
  const isCheckout = pathname.startsWith("/checkout");

  // A faixa da Black November. A consulta só acontece dentro da janela da
  // promoção e fora do admin — passada a data, nem o banco é tocado.
  const naBlack = !isAdmin && blackNovemberAtiva();
  const descontoDoSale = naBlack ? await maiorDescontoDoSale() : 0;

  /*
    O Natal entra onde a Black saiu — e nunca as duas juntas.
    Duas faixas empilhadas no topo roubam metade da primeira tela do celular,
    e a segunda delas nunca é lida.
  */
  const noNatal = !isAdmin && !naBlack && natalAtivo();

  return (
    <html lang="pt-BR">
      <body className={`${inter.className} ${playfair.variable}${isAdmin ? " area-admin" : ""}`} style={{ display: "flex", flexDirection: "column", minHeight: "100vh" }}>
        {!isAdmin && !ehDaCasa && <MetaPixel />}
        {!isAdmin && <CapturaDeOrigem />}
        <SessionProvider>
          <NotificationSubscriber />
          {/* Antes do menu: é a primeira coisa que a cliente vê ao abrir a
              loja, em qualquer página. Só aparece se houver desconto de fato
              no SALE — anunciar "até 0%" seria pior que não anunciar. */}
          {naBlack && descontoDoSale > 0 && (
            <FaixaBlackNovember desconto={descontoDoSale} prazo={chamadaDePrazo()} />
          )}
          {noNatal && <FaixaNatal prazo={chamadaDoNatal()} />}
          {!isAdmin && <Header />}
          {!isAdmin && !isCheckout && <CampanhaBar />}
          <main style={{ flex: 1 }}>{children}</main>
          {!isAdmin && <Footer />}
          {!isAdmin && <CartDrawer />}
          {!isAdmin && <RegistroDeSacola />}
          {!isAdmin && <IdentificacaoModal />}
          {!isAdmin && <WhatsAppButton />}
        </SessionProvider>
      </body>
    </html>
  );
}
// rebuild
