"use client";

import Script from "next/script";
import { PIXEL_ID, pixelLigado } from "@/lib/pixel";

/**
 * O trecho do Pixel, carregado depois que a página já está de pé.
 *
 * strategy="afterInteractive": marketing não pode atrasar a primeira pintura
 * da vitrine. A Meta não perde o PageView por isso — o fbq enfileira as
 * chamadas antes do script chegar.
 *
 * Não renderiza nada quando não há ID configurado.
 */
export default function MetaPixel() {
  if (!pixelLigado()) return null;

  return (
    <>
      <Script id="meta-pixel" strategy="afterInteractive">
        {`!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?
n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;
n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;
t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,
document,'script','https://connect.facebook.net/en_US/fbevents.js');
fbq('init','${PIXEL_ID}');fbq('track','PageView');`}
      </Script>
      {/* o <img> cobre quem navega com JavaScript desligado */}
      <noscript>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img height="1" width="1" alt="" style={{ display: "none" }}
          src={`https://www.facebook.com/tr?id=${PIXEL_ID}&ev=PageView&noscript=1`} />
      </noscript>
    </>
  );
}
