"use client";

import { useEffect, useRef } from "react";
import {
  ArrowUpRight,
  Calendar,
  Camera,
  Clock,
  Globe,
  GraduationCap,
  Instagram,
  Link2,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  ShoppingBag,
  Sparkles,
  Youtube,
} from "lucide-react";
import {
  montarLinkWhatsapp,
  PRESETS_TEMA_BIO,
  type LinkBio,
  type PaginaBio,
} from "@/lib/bio-temas";

const SERIFA_EDITORIAL =
  "'Iowan Old Style', 'Palatino Linotype', 'Book Antiqua', Georgia, serif";

function IconeLink({
  nome,
  tipo,
  className = "size-4",
}: {
  nome: string | null;
  tipo: LinkBio["tipo"];
  className?: string;
}) {
  const chave =
    nome || (tipo === "whatsapp" ? "whatsapp" : tipo === "mapa" ? "map-pin" : "link");
  switch (chave) {
    case "whatsapp":
      return <MessageCircle className={className} />;
    case "instagram":
      return <Instagram className={className} />;
    case "sparkles":
      return <Sparkles className={className} />;
    case "calendar":
      return <Calendar className={className} />;
    case "map-pin":
      return <MapPin className={className} />;
    case "globe":
      return <Globe className={className} />;
    case "camera":
      return <Camera className={className} />;
    case "graduation":
      return <GraduationCap className={className} />;
    case "phone":
      return <Phone className={className} />;
    case "mail":
      return <Mail className={className} />;
    case "shopping":
      return <ShoppingBag className={className} />;
    default:
      return <Link2 className={className} />;
  }
}

function iniciais(nome: string) {
  return nome
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
}

function resolverUrlLink(link: LinkBio): string {
  const bruto = (link.url ?? "").trim();
  if (!bruto) return "#";
  if (link.tipo === "whatsapp" && !/^https?:\/\//i.test(bruto)) {
    return montarLinkWhatsapp(bruto);
  }
  if (/^(https?:|mailto:|tel:)/i.test(bruto)) return bruto;
  return `https://${bruto}`;
}

function registrarEvento(
  paginaId: string,
  tipo: "visualizacao" | "clique",
  linkId?: string,
) {
  try {
    const params = new URLSearchParams(window.location.search);
    const payload = JSON.stringify({
      pagina_bio_id: paginaId,
      link_bio_id: linkId ?? null,
      tipo,
      utm_source: params.get("utm_source"),
      utm_medium: params.get("utm_medium"),
      utm_campaign: params.get("utm_campaign"),
      referrer: document.referrer ? document.referrer.slice(0, 240) : null,
    });
    if (navigator.sendBeacon) {
      navigator.sendBeacon(
        "/api/bio/evento",
        new Blob([payload], { type: "application/json" }),
      );
    } else {
      void fetch("/api/bio/evento", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: payload,
        keepalive: true,
      });
    }
  } catch {
    // Rastreamento nunca pode atrapalhar a navegação do visitante.
  }
}

export function PaginaBioPublica({
  pagina,
  modoPreview = false,
}: {
  pagina: PaginaBio;
  modoPreview?: boolean;
}) {
  const preset =
    PRESETS_TEMA_BIO[pagina.tema.preset] ?? PRESETS_TEMA_BIO.estetica_nude;
  const cor = pagina.tema.cor_destaque || preset.corPadrao;
  const registrouView = useRef(false);

  useEffect(() => {
    if (modoPreview || registrouView.current || pagina.id.startsWith("demo-")) return;
    registrouView.current = true;
    registrarEvento(pagina.id, "visualizacao");
  }, [modoPreview, pagina.id]);

  const linksVisiveis = pagina.links.filter((l) => l.ativo);
  const redes = pagina.redes_sociais ?? {};
  const modoEditorial = Boolean(pagina.capa_url);

  const atalhosSociais = [
    redes.instagram
      ? {
          id: "instagram",
          href: redes.instagram,
          rotulo: "Instagram",
          icon: <Instagram className="size-4" />,
        }
      : null,
    redes.whatsapp
      ? {
          id: "whatsapp",
          href: montarLinkWhatsapp(redes.whatsapp),
          rotulo: "WhatsApp",
          icon: <MessageCircle className="size-4" />,
        }
      : null,
    redes.maps
      ? {
          id: "maps",
          href: redes.maps,
          rotulo: "Localização",
          icon: <MapPin className="size-4" />,
        }
      : null,
    redes.youtube
      ? {
          id: "youtube",
          href: redes.youtube,
          rotulo: "YouTube",
          icon: <Youtube className="size-4" />,
        }
      : null,
    redes.site
      ? {
          id: "site",
          href: redes.site,
          rotulo: "Site",
          icon: <Globe className="size-4" />,
        }
      : null,
    redes.email
      ? {
          id: "email",
          href: redes.email.startsWith("mailto:")
            ? redes.email
            : `mailto:${redes.email}`,
          rotulo: "E-mail",
          icon: <Mail className="size-4" />,
        }
      : null,
  ].filter(Boolean) as {
    id: string;
    href: string;
    rotulo: string;
    icon: React.ReactNode;
  }[];

  function aoClicarLink(link: LinkBio) {
    if (modoPreview) return;
    if (!pagina.id.startsWith("demo-")) {
      registrarEvento(pagina.id, "clique", link.id);
    }
    const w = window as unknown as { fbq?: (...args: unknown[]) => void };
    if (typeof w.fbq === "function") {
      w.fbq("track", link.tipo === "whatsapp" ? "Contact" : "ViewContent", {
        content_name: link.titulo,
      });
    }
  }

  /* ═══════════════════════════════════════════════════════════════
     MODO BIO COLLECTION EDITORIAL (Hero full-bleed + Cards alternados
     em dois tons + Bloco "Quem é" + Rodapé full-bleed com foto)
     ═══════════════════════════════════════════════════════════════ */
  if (modoEditorial) {
    const mapaLink = linksVisiveis.find((l) => l.tipo === "mapa");
    const itensPrincipais = linksVisiveis.filter((l) => l.tipo !== "mapa");

    // Separa os primeiros destaques (antes da seção "Quem é") do restante dos serviços
    const idxPrimeiroDivisor = itensPrincipais.findIndex(
      (l, i) => l.tipo === "divisor" && i > 0,
    );
    const blocoTopo =
      idxPrimeiroDivisor > 0
        ? itensPrincipais.slice(0, idxPrimeiroDivisor)
        : itensPrincipais.slice(0, 3);
    const blocoRestante =
      idxPrimeiroDivisor > 0
        ? itensPrincipais.slice(idxPrimeiroDivisor)
        : itensPrincipais.slice(3);

    const fotosMini = linksVisiveis
      .filter((l) => l.imagem_url)
      .slice(0, 3)
      .map((l) => l.imagem_url as string);

    const whatsappPrincipal = redes.whatsapp
      ? montarLinkWhatsapp(
          redes.whatsapp,
          `Olá ${pagina.titulo}! Vim pelo seu link da bio e gostaria de tirar uma dúvida.`,
        )
      : itensPrincipais.find((l) => l.tipo === "whatsapp")?.url || "#";

    const renderizarCardEditorial = (link: LinkBio, indiceVisual: number) => {
      if (link.tipo === "divisor") {
        return (
          <div key={link.id} className="px-2 pb-1 pt-5 text-center">
            <h2
              className="text-[22px] font-medium leading-tight tracking-tight"
              style={{ color: cor, fontFamily: SERIFA_EDITORIAL }}
            >
              {link.titulo}
            </h2>
          </div>
        );
      }

      const ehEscuro = link.destaque || indiceVisual % 2 === 1;
      const fotoNaEsquerda = indiceVisual % 2 === 1;
      const temFoto = Boolean(link.imagem_url);
      const textoBotao =
        link.tipo === "whatsapp"
          ? "AGENDAR"
          : link.tipo === "destaque"
            ? "QUERO SABER MAIS"
            : "SAIBA MAIS";

      return (
        <a
          key={link.id}
          href={modoPreview ? undefined : resolverUrlLink(link)}
          target={modoPreview ? undefined : "_blank"}
          rel="noopener noreferrer"
          onClick={(e) => {
            if (modoPreview) {
              e.preventDefault();
              return;
            }
            aoClicarLink(link);
          }}
          className={`group relative flex w-full items-stretch gap-3.5 overflow-hidden rounded-[24px] p-3.5 backdrop-blur-xl transition-all duration-200 hover:-translate-y-0.5 active:scale-[0.99] ${
            fotoNaEsquerda ? "flex-row-reverse" : "flex-row"
          }`}
          style={
            ehEscuro
              ? {
                  backgroundColor: "rgba(74, 41, 26, 0.78)",
                  backgroundImage:
                    "linear-gradient(135deg, rgba(255,244,230,0.16) 0%, rgba(255,244,230,0.03) 42%, rgba(28,14,8,0.22) 100%)",
                  color: "#faf6f0",
                  border: "1px solid rgba(255, 236, 210, 0.28)",
                  boxShadow:
                    "inset 0 1px 1px rgba(255,248,238,0.32), inset 0 -1px 0 rgba(0,0,0,0.25), 0 18px 36px -18px rgba(42, 22, 12, 0.62)",
                }
              : {
                  backgroundColor: "rgba(255, 252, 247, 0.56)",
                  backgroundImage:
                    "linear-gradient(135deg, rgba(255,255,255,0.78) 0%, rgba(244,236,225,0.44) 50%, rgba(226,213,196,0.52) 100%)",
                  color: preset.texto,
                  border: "1px solid rgba(255, 255, 255, 0.72)",
                  boxShadow:
                    "inset 0 1px 1px rgba(255,255,255,0.92), inset 0 -1px 0 rgba(90,52,34,0.08), 0 16px 34px -18px rgba(58, 34, 20, 0.28)",
                }
          }
        >
          {/* Reflexo diagonal sutil de vidro */}
          <span
            aria-hidden
            className="pointer-events-none absolute -left-10 -top-12 h-28 w-44 rotate-12 rounded-full blur-2xl"
            style={{
              backgroundColor: ehEscuro
                ? "rgba(255, 226, 186, 0.14)"
                : "rgba(255, 255, 255, 0.65)",
            }}
          />

          {/* Coluna de texto + botão pill de alto destaque */}
          <div className="relative z-10 flex min-w-0 flex-1 flex-col justify-between py-1 text-left">
            <div>
              <h3
                className="text-[18px] font-semibold leading-tight tracking-tight"
                style={{
                  color: ehEscuro ? "#fffaf3" : cor,
                }}
              >
                {link.titulo}
              </h3>
              {link.subtitulo && (
                <p
                  className="mt-1.5 line-clamp-3 text-[12px] leading-[1.45]"
                  style={{
                    color: ehEscuro ? "rgba(255, 248, 240, 0.86)" : preset.textoSuave,
                  }}
                >
                  {link.subtitulo}
                </p>
              )}
            </div>

            <div className="mt-3.5">
              <span
                className="inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-[11px] font-bold uppercase tracking-[0.12em] transition-all duration-200 group-hover:scale-[1.03]"
                style={
                  ehEscuro
                    ? {
                        backgroundImage:
                          "linear-gradient(135deg, #fbf0dc 0%, #e9c996 55%, #d6a96a 100%)",
                        color: "#2b160c",
                        border: "1px solid rgba(255, 250, 240, 0.7)",
                        boxShadow:
                          "inset 0 1px 0 rgba(255,255,255,0.85), 0 10px 22px -8px rgba(0,0,0,0.45)",
                      }
                    : {
                        backgroundImage:
                          "linear-gradient(135deg, #4f2a19 0%, #7d4628 52%, #b07443 100%)",
                        color: "#fffaf3",
                        border: "1px solid rgba(255, 224, 188, 0.32)",
                        boxShadow:
                          "inset 0 1px 0 rgba(255,235,210,0.4), 0 10px 22px -8px rgba(90, 52, 34, 0.58)",
                      }
                }
              >
                {textoBotao}
                <ArrowUpRight className="size-3.5 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              </span>
            </div>
          </div>

          {/* Foto editorial grande enquadrada no card */}
          {temFoto ? (
            <div className="relative h-[126px] w-[118px] shrink-0 overflow-hidden rounded-[16px] bg-black/10 shadow-sm">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={link.imagem_url!}
                alt={link.titulo}
                className="h-full w-full object-cover object-top transition-transform duration-500 group-hover:scale-105"
              />
            </div>
          ) : (
            <div
              className="flex h-[112px] w-[96px] shrink-0 items-center justify-center rounded-[16px]"
              style={{
                backgroundColor: ehEscuro
                  ? "rgba(255,255,255,0.12)"
                  : `${cor}14`,
                color: ehEscuro ? "#faf6f0" : cor,
              }}
            >
              <IconeLink nome={link.icone} tipo={link.tipo} className="size-7" />
            </div>
          )}
        </a>
      );
    };

    let contadorCard = 0;

    const texturaPapel =
      "url(\"data:image/svg+xml,%3Csvg viewBox='0 0 240 240' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='0.55'/%3E%3C/svg%3E\")";

    return (
      <div
        className={
          modoPreview
            ? "min-h-full w-full overflow-y-auto"
            : "min-h-dvh w-full sm:py-8"
        }
        style={{
          backgroundColor: modoPreview ? preset.fundo : "#d9cec0",
          backgroundImage: modoPreview
            ? undefined
            : "radial-gradient(ellipse 70% 50% at 20% 10%, rgba(255,248,238,0.65), transparent 60%), radial-gradient(ellipse 60% 50% at 85% 90%, rgba(138,104,78,0.22), transparent 65%)",
        }}
      >
        <div
          className={
            modoPreview
              ? "relative mx-auto w-full"
              : "relative mx-auto w-full max-w-[440px] overflow-hidden sm:rounded-[34px] sm:shadow-[0_28px_80px_-24px_rgba(45,24,14,0.42)]"
          }
          style={{
            backgroundColor: preset.fundo,
            backgroundImage: [
              "radial-gradient(ellipse 95% 32% at 15% 32%, rgba(210, 189, 162, 0.34), transparent 68%)",
              "radial-gradient(ellipse 85% 28% at 92% 58%, rgba(196, 170, 140, 0.28), transparent 65%)",
              "radial-gradient(ellipse 90% 26% at 10% 80%, rgba(215, 195, 170, 0.32), transparent 70%)",
              "linear-gradient(180deg, #f5f0e8 0%, #efe8dd 48%, #ebe2d5 100%)",
            ].join(", "),
            color: preset.texto,
          }}
        >
          {/* Textura sutil de papel algodão / linho em toda a página */}
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 z-0 opacity-[0.06] mix-blend-multiply"
            style={{ backgroundImage: texturaPapel, backgroundSize: "220px 220px" }}
          />

          <div className="relative z-10">
          {/* 1. HERO FULL-BLEED COM RETRATO EDITORIAL */}
          <section className="relative w-full overflow-hidden">
            <div className="relative h-[430px] w-full overflow-hidden">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={pagina.capa_url!}
                alt={pagina.titulo}
                className="h-full w-full object-cover object-top"
              />
              {/* Gradiente superior suave + fusão cremosa na base */}
              <div
                className="pointer-events-none absolute inset-x-0 top-0 h-24"
                style={{
                  background:
                    "linear-gradient(180deg, rgba(42,26,18,0.38) 0%, transparent 100%)",
                }}
              />
              <div
                className="pointer-events-none absolute inset-x-0 bottom-0 h-44"
                style={{
                  background: `linear-gradient(180deg, transparent 0%, ${preset.fundo}cc 68%, ${preset.fundo} 100%)`,
                }}
              />

              {/* Selo da marca no topo */}
              {pagina.subtitulo && (
                <div className="absolute inset-x-0 top-5 flex justify-center px-4">
                  <span className="rounded-full border border-white/30 bg-black/25 px-3.5 py-1 text-[10px] font-semibold uppercase tracking-[0.22em] text-white backdrop-blur-md">
                    {pagina.subtitulo}
                  </span>
                </div>
              )}
            </div>

            {/* Card flutuante de prova social / atalho rápido (vidro fosco) */}
            <div className="relative z-10 -mt-14 px-5">
              <div
                className="mx-auto flex max-w-[338px] flex-col items-center rounded-[22px] px-4 py-3.5 text-center backdrop-blur-xl"
                style={{
                  backgroundColor: "rgba(255, 251, 245, 0.62)",
                  backgroundImage:
                    "linear-gradient(135deg, rgba(255,255,255,0.78) 0%, rgba(232,221,206,0.52) 100%)",
                  border: "1px solid rgba(255, 255, 255, 0.78)",
                  boxShadow:
                    "inset 0 1px 1px rgba(255,255,255,0.9), 0 16px 36px -16px rgba(45, 24, 14, 0.34)",
                }}
              >
                <div className="flex items-center gap-2.5">
                  {fotosMini.length > 0 && (
                    <div className="flex -space-x-2">
                      {fotosMini.map((src, i) => (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          key={i}
                          src={src}
                          alt=""
                          className="size-8 rounded-full border-2 border-[#f2ede6] object-cover"
                        />
                      ))}
                    </div>
                  )}
                  <div className="text-left">
                    <p
                      className="text-xs font-bold leading-tight"
                      style={{ color: cor }}
                    >
                      Beleza com naturalidade
                    </p>
                    <p
                      className="text-[10px] leading-tight"
                      style={{ color: preset.textoSuave }}
                    >
                      Atendimento humanizado · RJ
                    </p>
                  </div>
                </div>

                <a
                  href={modoPreview ? undefined : whatsappPrincipal}
                  target={modoPreview ? undefined : "_blank"}
                  rel="noopener noreferrer"
                  onClick={(e) => {
                    if (modoPreview) e.preventDefault();
                  }}
                  className="-mb-7 mt-3 inline-flex items-center gap-2 rounded-full px-6 py-2.5 text-[11px] font-bold uppercase tracking-[0.12em] text-[#fffaf3] transition-transform duration-150 hover:scale-[1.03]"
                  style={{
                    backgroundImage:
                      "linear-gradient(135deg, #4f2a19 0%, #7f482a 52%, #b57945 100%)",
                    border: "1px solid rgba(255, 232, 200, 0.45)",
                    boxShadow:
                      "inset 0 1px 0 rgba(255,240,220,0.45), 0 14px 28px -10px rgba(90, 52, 34, 0.72)",
                  }}
                >
                  <MessageCircle className="size-3.5" />
                  Agende seu horário
                  <ArrowUpRight className="size-3.5" />
                </a>
              </div>
            </div>

            {/* Nome principal editorial + redes */}
            <div className="px-5 pt-9 text-center">
              <h1
                className="text-[40px] font-bold leading-[1.02] tracking-tight"
                style={{ color: cor }}
              >
                {pagina.titulo}
              </h1>

              {atalhosSociais.length > 0 && (
                <div className="mt-4 flex items-center justify-center gap-2.5">
                  {atalhosSociais.map((item) => (
                    <a
                      key={item.id}
                      href={modoPreview ? undefined : item.href}
                      target={modoPreview ? undefined : "_blank"}
                      rel="noopener noreferrer"
                      aria-label={item.rotulo}
                      onClick={(e) => {
                        if (modoPreview) e.preventDefault();
                      }}
                      className="flex size-9 items-center justify-center rounded-full border transition-transform hover:-translate-y-0.5"
                      style={{
                        borderColor: preset.borda,
                        backgroundColor: preset.superficie,
                        color: cor,
                      }}
                    >
                      {item.icon}
                    </a>
                  ))}
                </div>
              )}
            </div>
          </section>

          {/* 2. BANNERS PRINCIPAIS (ALTERNADOS EM AREIA E MARROM CAFÉ) */}
          <section className="space-y-3.5 px-4 pt-6">
            {blocoTopo.map((link) => {
              const idx = link.tipo === "divisor" ? 0 : contadorCard++;
              return renderizarCardEditorial(link, idx);
            })}
          </section>

          {/* 3. BLOCO ESCURO "QUEM É" (HISTÓRIA & AUTORIDADE) */}
          {pagina.bio && (
            <section className="px-4 pt-7">
              <div
                className="relative overflow-hidden rounded-[26px] border border-white/10 px-6 py-8 text-center shadow-[0_18px_40px_-20px_rgba(45,24,14,0.58)]"
                style={{
                  backgroundColor: cor,
                  backgroundImage:
                    "radial-gradient(ellipse 85% 65% at 50% 0%, rgba(255,232,208,0.16), transparent 65%), linear-gradient(180deg, rgba(255,255,255,0.04) 0%, rgba(0,0,0,0.16) 100%)",
                  color: "#faf6f0",
                }}
              >
                <p className="text-[10px] font-semibold uppercase tracking-[0.24em] text-[#e4dbce]/80">
                  Sobre mim
                </p>
                <h2
                  className="mt-1.5 text-[24px] font-normal leading-tight"
                  style={{ fontFamily: SERIFA_EDITORIAL }}
                >
                  Quem é <strong className="font-bold">{pagina.titulo}</strong>
                </h2>
                <p className="mx-auto mt-4 max-w-[34ch] whitespace-pre-line text-[13px] leading-relaxed text-[#f2ede6]/90">
                  {pagina.bio}
                </p>
              </div>
            </section>
          )}

          {/* 4. BANNERS DOS PROCEDIMENTOS / SERVIÇOS */}
          {blocoRestante.length > 0 && (
            <section className="space-y-3.5 px-4 pt-4">
              {blocoRestante.map((link) => {
                const idx = link.tipo === "divisor" ? 0 : contadorCard++;
                return renderizarCardEditorial(link, idx);
              })}
            </section>
          )}

          {/* 5. SEÇÃO DE FECHAMENTO FULL-BLEED ("Ficou com alguma dúvida?") */}
          <section className="relative mt-8 overflow-hidden rounded-t-[28px]">
            {pagina.avatar_url && (
              <div
                className="relative h-[460px] w-full overflow-hidden"
                style={{ backgroundColor: cor }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={pagina.avatar_url}
                  alt={pagina.titulo}
                  className="h-full w-full object-cover object-[50%_18%]"
                />
                <div
                  className="pointer-events-none absolute inset-x-0 bottom-0 h-28"
                  style={{
                    background: `linear-gradient(180deg, transparent 0%, ${cor}e6 88%, ${cor} 100%)`,
                  }}
                />
              </div>
            )}

            <div
              className="px-5 pb-8 pt-1"
              style={{
                backgroundColor: pagina.avatar_url ? cor : "transparent",
                backgroundImage: pagina.avatar_url
                  ? "linear-gradient(180deg, rgba(0,0,0,0) 0%, rgba(0,0,0,0.14) 100%)"
                  : undefined,
              }}
            >
              <div
                className={`relative z-10 rounded-[24px] px-6 py-6 text-center backdrop-blur-xl ${
                  pagina.avatar_url ? "-mt-14" : ""
                }`}
                style={{
                  backgroundColor: "rgba(255, 251, 245, 0.78)",
                  backgroundImage:
                    "linear-gradient(145deg, rgba(255,255,255,0.86) 0%, rgba(240,231,218,0.72) 100%)",
                  border: "1px solid rgba(255, 255, 255, 0.8)",
                  boxShadow:
                    "inset 0 1px 1px rgba(255,255,255,0.92), 0 20px 44px -18px rgba(26, 12, 6, 0.45)",
                  color: preset.texto,
                }}
              >
                <h2
                  className="text-[24px] font-normal leading-tight"
                  style={{ color: cor, fontFamily: SERIFA_EDITORIAL }}
                >
                  Ficou com <br />
                  alguma <strong className="font-bold">dúvida?</strong>
                </h2>

                {mapaLink?.subtitulo ? (
                  <p
                    className="mt-3 whitespace-pre-line text-[12px] leading-relaxed"
                    style={{ color: preset.textoSuave }}
                  >
                    {mapaLink.subtitulo}
                  </p>
                ) : (
                  <p
                    className="mt-2.5 text-[12px] leading-relaxed"
                    style={{ color: preset.textoSuave }}
                  >
                    Clique abaixo para falar diretamente pelo WhatsApp e tirar
                    todas as suas dúvidas.
                  </p>
                )}

                <a
                  href={modoPreview ? undefined : whatsappPrincipal}
                  target={modoPreview ? undefined : "_blank"}
                  rel="noopener noreferrer"
                  onClick={(e) => {
                    if (modoPreview) e.preventDefault();
                  }}
                  className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-full px-5 py-3.5 text-[12px] font-bold uppercase tracking-[0.12em] text-[#fffaf3] transition-transform duration-150 hover:scale-[1.02]"
                  style={{
                    backgroundImage:
                      "linear-gradient(135deg, #4f2a19 0%, #7f482a 52%, #b57945 100%)",
                    border: "1px solid rgba(255, 232, 200, 0.45)",
                    boxShadow:
                      "inset 0 1px 0 rgba(255,240,220,0.45), 0 14px 28px -10px rgba(90, 52, 34, 0.72)",
                  }}
                >
                  <MessageCircle className="size-4" />
                  Fale comigo no WhatsApp
                  <ArrowUpRight className="size-4" />
                </a>

                {mapaLink?.url && (
                  <a
                    href={modoPreview ? undefined : resolverUrlLink(mapaLink)}
                    target={modoPreview ? undefined : "_blank"}
                    rel="noopener noreferrer"
                    onClick={(e) => {
                      if (modoPreview) {
                        e.preventDefault();
                        return;
                      }
                      aoClicarLink(mapaLink);
                    }}
                    className="mt-3 inline-flex items-center gap-1.5 text-[11px] font-semibold underline-offset-4 hover:underline"
                    style={{ color: cor }}
                  >
                    <MapPin className="size-3.5" />
                    Abrir endereço no Google Maps
                  </a>
                )}
              </div>
            </div>
          </section>

          {/* Rodapé */}
          <footer
            className="px-5 py-5 text-center text-[11px]"
            style={{
              backgroundColor: preset.fundo,
              color: preset.textoSuave,
            }}
          >
            <p className="inline-flex items-center gap-1.5 opacity-80">
              <Clock className="size-3" />
              {pagina.titulo} · Todos os direitos reservados
            </p>
            {pagina.tema.mostrar_marca_agencia && (
              <div className="mt-2">
                <a
                  href={modoPreview ? undefined : "https://mrgrowagencia.com.br"}
                  target={modoPreview ? undefined : "_blank"}
                  rel="noopener noreferrer"
                  onClick={(e) => {
                    if (modoPreview) e.preventDefault();
                  }}
                  className="inline-flex items-center gap-1 rounded-full border px-3 py-0.5 text-[10px] font-medium opacity-75 transition-opacity hover:opacity-100"
                  style={{ borderColor: preset.borda }}
                >
                  <span>Feito por</span>
                  <strong style={{ color: cor }}>MR Grow</strong>
                </a>
              </div>
            )}
          </footer>
          </div>
        </div>
      </div>
    );
  }

  /* ═══════════════════════════════════════════════════════════════
     MODO CLÁSSICO (quando o cliente não definiu foto de capa hero)
     ═══════════════════════════════════════════════════════════════ */
  const raioBotao =
    pagina.tema.estilo_botao === "pilula" ? "rounded-full" : "rounded-2xl";

  return (
    <div
      className={
        modoPreview
          ? "relative min-h-full w-full overflow-y-auto px-4 pb-8 pt-6"
          : "relative min-h-dvh w-full px-4 pb-14 pt-8 sm:pt-12"
      }
      style={{
        backgroundColor: preset.fundo,
        backgroundImage: preset.fundoGradiente,
        color: preset.texto,
      }}
    >
      <div className="mx-auto flex w-full max-w-[440px] flex-col items-center">
        <div
          className="relative flex size-24 items-center justify-center overflow-hidden rounded-full border-2 p-1 shadow-md"
          style={{
            borderColor: cor,
            backgroundColor: preset.escuro ? "#171412" : "#faf7f2",
          }}
        >
          <div className="flex size-full items-center justify-center overflow-hidden rounded-full">
            {pagina.avatar_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={pagina.avatar_url}
                alt={pagina.titulo}
                className="h-full w-full object-cover object-top"
              />
            ) : (
              <span className="text-2xl font-bold" style={{ color: cor }}>
                {iniciais(pagina.titulo || "MG")}
              </span>
            )}
          </div>
        </div>

        <div className="mt-4 text-center">
          <h1 className="font-display text-2xl font-extrabold tracking-tight">
            {pagina.titulo || "Nome do cliente"}
          </h1>
          {pagina.subtitulo && (
            <p
              className="mt-1 text-xs font-semibold uppercase tracking-[0.14em]"
              style={{ color: cor }}
            >
              {pagina.subtitulo}
            </p>
          )}
          {pagina.bio && (
            <p
              className="mx-auto mt-3 max-w-[36ch] whitespace-pre-line text-sm leading-relaxed"
              style={{ color: preset.textoSuave }}
            >
              {pagina.bio}
            </p>
          )}
        </div>

        <div className="mt-6 flex w-full flex-col gap-3">
          {linksVisiveis.map((link) => {
            if (link.tipo === "divisor") {
              return (
                <div key={link.id} className="flex items-center gap-3 py-2">
                  <div className="h-px flex-1" style={{ backgroundColor: preset.borda }} />
                  <span className="text-[11px] font-semibold uppercase tracking-[0.16em]" style={{ color: preset.textoSuave }}>
                    {link.titulo}
                  </span>
                  <div className="h-px flex-1" style={{ backgroundColor: preset.borda }} />
                </div>
              );
            }
            const ehDestaque = link.destaque || link.tipo === "destaque";
            return (
              <a
                key={link.id}
                href={modoPreview ? undefined : resolverUrlLink(link)}
                target={modoPreview ? undefined : "_blank"}
                rel="noopener noreferrer"
                onClick={(e) => {
                  if (modoPreview) {
                    e.preventDefault();
                    return;
                  }
                  aoClicarLink(link);
                }}
                className={`group flex w-full items-center gap-3.5 border px-4 py-3.5 transition-all duration-150 hover:-translate-y-0.5 ${raioBotao}`}
                style={
                  ehDestaque
                    ? { backgroundColor: cor, borderColor: cor, color: preset.botaoTextoDestaque }
                    : { backgroundColor: preset.superficie, borderColor: preset.borda, color: preset.texto }
                }
              >
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl" style={ehDestaque ? { backgroundColor: "rgba(255,255,255,0.18)" } : { backgroundColor: `${cor}1a`, color: cor }}>
                  <IconeLink nome={link.icone} tipo={link.tipo} className="size-4" />
                </span>
                <span className="min-w-0 flex-1 text-left">
                  <span className="block truncate text-sm font-semibold">{link.titulo}</span>
                  {link.subtitulo && (
                    <span className="mt-0.5 block truncate text-xs opacity-80">{link.subtitulo}</span>
                  )}
                </span>
                <ArrowUpRight className="size-4 shrink-0 opacity-65" />
              </a>
            );
          })}
        </div>
      </div>
    </div>
  );
}
