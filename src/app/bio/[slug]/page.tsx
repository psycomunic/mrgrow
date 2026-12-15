import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Script from "next/script";
import { carregarPaginaBioPublica } from "@/lib/bio";
import { urlPublicaBio } from "@/lib/bio-temas";
import { PaginaBioPublica } from "@/components/bio/pagina-bio-publica";

export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ slug: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const pagina = await carregarPaginaBioPublica(slug);

  if (!pagina) {
    return {
      title: "Página não encontrada",
      robots: { index: false, follow: false },
    };
  }

  const titulo = pagina.seo?.titulo || `${pagina.titulo}${pagina.subtitulo ? ` · ${pagina.subtitulo}` : ""}`;
  const descricao = pagina.seo?.descricao || pagina.bio || `Links oficiais de ${pagina.titulo}`;
  const imagem = pagina.avatar_url || pagina.capa_url || "/marca/og.png";
  const url = urlPublicaBio(pagina.slug);

  return {
    title: { absolute: titulo },
    description: descricao,
    alternates: { canonical: url },
    openGraph: {
      type: "profile",
      url,
      title: titulo,
      description: descricao,
      images: [{ url: imagem, alt: pagina.titulo }],
    },
    twitter: {
      card: "summary_large_image",
      title: titulo,
      description: descricao,
      images: [imagem],
    },
  };
}

export default async function PaginaBioRotaPublica({ params }: Props) {
  const { slug } = await params;
  const pagina = await carregarPaginaBioPublica(slug);

  if (!pagina) notFound();

  const pixelId = pagina.rastreamento?.meta_pixel_id?.trim();
  const ga4Id = pagina.rastreamento?.ga4_id?.trim();

  return (
    <>
      {pixelId && /^\d+$/.test(pixelId) && (
        <Script id="bio-meta-pixel" strategy="afterInteractive">
          {`!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq('init','${pixelId}');fbq('track','PageView');`}
        </Script>
      )}

      {ga4Id && /^G-[A-Z0-9]+$/i.test(ga4Id) && (
        <>
          <Script
            src={`https://www.googletagmanager.com/gtag/js?id=${ga4Id}`}
            strategy="afterInteractive"
          />
          <Script id="bio-ga4" strategy="afterInteractive">
            {`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','${ga4Id}');`}
          </Script>
        </>
      )}

      <PaginaBioPublica pagina={pagina} />
    </>
  );
}
