"use client";

import { useEffect, useRef } from "react";
import {
  ArrowUpRight,
  Calendar,
  Camera,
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
  "'Iowan Old Style', 'Palatino Linotype', 'Book Antiqua', 'Times New Roman', Georgia, serif";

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
  const estilo = pagina.tema.estilo_botao;
  const usaSerifa =
    pagina.tema.preset === "estetica_nude" || pagina.tema.preset === "luxo_escuro";
  const registrouView = useRef(false);

  useEffect(() => {
    if (modoPreview || registrouView.current || pagina.id.startsWith("demo-")) return;
    registrouView.current = true;
    registrarEvento(pagina.id, "visualizacao");
  }, [modoPreview, pagina.id]);

  const raioBotao = estilo === "pilula" ? "rounded-full" : "rounded-2xl";
  const linksVisiveis = pagina.links.filter((l) => l.ativo);
  const redes = pagina.redes_sociais ?? {};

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
    redes.youtube
      ? {
          id: "youtube",
          href: redes.youtube,
          rotulo: "YouTube",
          icon: <Youtube className="size-4" />,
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
        {/* Capa opcional */}
        {pagina.capa_url && (
          <div
            className="mb-4 h-32 w-full overflow-hidden rounded-3xl border shadow-sm"
            style={{ borderColor: preset.borda }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={pagina.capa_url}
              alt=""
              className="h-full w-full object-cover"
            />
          </div>
        )}

        {/* Avatar com aro fino e sombra suave */}
        <div
          className={`relative flex size-[104px] items-center justify-center overflow-hidden rounded-full border-2 p-1 shadow-[0_14px_34px_-14px_rgba(42,33,27,0.35)] ${
            pagina.capa_url ? "-mt-16" : ""
          }`}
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
              <span
                className="text-2xl font-semibold tracking-tight"
                style={{
                  color: cor,
                  fontFamily: usaSerifa ? SERIFA_EDITORIAL : undefined,
                }}
              >
                {iniciais(pagina.titulo || "MG")}
              </span>
            )}
          </div>
        </div>

        {/* Nome, subtítulo e card de boas-vindas */}
        <div className="mt-4 w-full text-center">
          {pagina.subtitulo && (
            <p
              className="text-[11px] font-semibold uppercase tracking-[0.22em]"
              style={{ color: cor }}
            >
              {pagina.subtitulo}
            </p>
          )}
          <h1
            className="mt-1.5 text-[28px] font-normal leading-tight tracking-[0.04em]"
            style={{
              fontFamily: usaSerifa ? SERIFA_EDITORIAL : undefined,
              fontWeight: usaSerifa ? 500 : 800,
            }}
          >
            {pagina.titulo || "Nome do cliente"}
          </h1>

          {pagina.bio && (
            <div
              className="mx-auto mt-4 w-full rounded-2xl border px-5 py-4 text-center shadow-[0_10px_28px_-18px_rgba(42,33,27,0.22)] backdrop-blur-sm"
              style={{
                borderColor: preset.borda,
                backgroundColor: preset.escuro
                  ? "rgba(255,255,255,0.04)"
                  : "rgba(235, 227, 213, 0.55)",
              }}
            >
              <p
                className="whitespace-pre-line text-[13px] leading-relaxed"
                style={{ color: preset.textoSuave }}
              >
                {pagina.bio}
              </p>
            </div>
          )}
        </div>

        {/* Ícones de redes sociais */}
        {atalhosSociais.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
            {atalhosSociais.map((item) => (
              <a
                key={item.id}
                href={modoPreview ? undefined : item.href}
                target={modoPreview ? undefined : "_blank"}
                rel="noopener noreferrer"
                aria-label={item.rotulo}
                title={item.rotulo}
                onClick={(e) => {
                  if (modoPreview) e.preventDefault();
                }}
                className="flex size-10 items-center justify-center rounded-full border transition-all duration-150 hover:-translate-y-0.5 active:scale-95"
                style={{
                  backgroundColor: preset.superficie,
                  borderColor: preset.borda,
                  color: cor,
                }}
              >
                {item.icon}
              </a>
            ))}
          </div>
        )}

        {/* Lista de banners e links */}
        <div className="mt-6 flex w-full flex-col gap-3.5">
          {linksVisiveis.map((link) => {
            // 1. Divisor editorial de seção
            if (link.tipo === "divisor") {
              return (
                <div key={link.id} className="flex items-center gap-3 pb-1 pt-3">
                  <div
                    className="h-px flex-1"
                    style={{ backgroundColor: preset.borda }}
                  />
                  <span
                    className="text-[11px] font-medium uppercase tracking-[0.22em]"
                    style={{
                      color: preset.texto,
                      fontFamily: usaSerifa ? SERIFA_EDITORIAL : undefined,
                    }}
                  >
                    {link.titulo}
                  </span>
                  <div
                    className="h-px flex-1"
                    style={{ backgroundColor: preset.borda }}
                  />
                </div>
              );
            }

            // 2. Banner Full-Bleed Editorial (destaque com imagem)
            if (link.tipo === "destaque" && link.imagem_url) {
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
                  className="group relative flex min-h-[126px] w-full items-end overflow-hidden rounded-[22px] border p-5 text-left shadow-[0_14px_34px_-16px_rgba(24,18,12,0.45)] transition-all duration-200 hover:-translate-y-0.5 active:scale-[0.99]"
                  style={{ borderColor: `${cor}66` }}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={link.imagem_url}
                    alt=""
                    className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                  <div
                    className="absolute inset-0"
                    style={{
                      background:
                        "linear-gradient(95deg, rgba(24,18,14,0.88) 0%, rgba(24,18,14,0.68) 55%, rgba(24,18,14,0.22) 100%)",
                    }}
                  />
                  <div className="relative z-10 flex w-full items-end justify-between gap-3">
                    <div className="min-w-0">
                      <span
                        className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.14em]"
                        style={{
                          backgroundColor: `${cor}dd`,
                          color: "#ffffff",
                        }}
                      >
                        <IconeLink
                          nome={link.icone}
                          tipo={link.tipo}
                          className="size-3"
                        />
                        Destaque
                      </span>
                      <span
                        className="mt-2 block text-[19px] font-medium leading-snug text-[#fbf8f3]"
                        style={{
                          fontFamily: usaSerifa ? SERIFA_EDITORIAL : undefined,
                        }}
                      >
                        {link.titulo}
                      </span>
                      {link.subtitulo && (
                        <span className="mt-1 block text-xs leading-relaxed text-[#e8dfd2]">
                          {link.subtitulo}
                        </span>
                      )}
                    </div>
                    <span
                      className="flex size-9 shrink-0 items-center justify-center rounded-full border border-white/25 bg-white/15 text-white backdrop-blur-md transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                    >
                      <ArrowUpRight className="size-4" />
                    </span>
                  </div>
                </a>
              );
            }

            // 3. Banner de Serviço / Procedimento (foto circular sobreposta + card editorial com borda dourada)
            if (link.imagem_url && link.tipo !== "mapa") {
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
                  className="group relative flex w-full items-center transition-transform duration-200 hover:-translate-y-0.5 active:scale-[0.99]"
                >
                  {/* Foto circular sobreposta à esquerda */}
                  <div
                    className="relative z-10 -mr-7 size-[84px] shrink-0 overflow-hidden rounded-full border-2 shadow-[0_10px_24px_-8px_rgba(42,33,27,0.38)]"
                    style={{
                      borderColor: cor,
                      backgroundColor: preset.fundo,
                    }}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={link.imagem_url}
                      alt={link.titulo}
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                  </div>

                  {/* Card horizontal com borda fina dourada */}
                  <div
                    className="flex min-h-[92px] flex-1 items-center gap-2.5 rounded-[24px] border py-3.5 pl-10 pr-4 text-left shadow-[0_8px_24px_-18px_rgba(42,33,27,0.28)] backdrop-blur-sm transition-colors"
                    style={{
                      backgroundColor: preset.superficie,
                      borderColor: preset.borda,
                    }}
                  >
                    <div className="min-w-0 flex-1">
                      <span
                        className="block text-[16px] font-medium leading-snug"
                        style={{
                          color: preset.texto,
                          fontFamily: usaSerifa ? SERIFA_EDITORIAL : undefined,
                        }}
                      >
                        {link.titulo}
                      </span>
                      {link.subtitulo && (
                        <span
                          className="mt-1 block text-[12px] leading-snug"
                          style={{ color: preset.textoSuave }}
                        >
                          {link.subtitulo}
                        </span>
                      )}
                    </div>
                    <span
                      className="flex size-7 shrink-0 items-center justify-center rounded-full border transition-all duration-150 group-hover:translate-x-0.5"
                      style={{
                        borderColor: preset.borda,
                        color: cor,
                      }}
                    >
                      <ArrowUpRight className="size-3.5" />
                    </span>
                  </div>
                </a>
              );
            }

            // 4. Card Boutique de Endereço & Horário (mapa)
            if (link.tipo === "mapa") {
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
                  className="group mt-1 flex w-full flex-col items-center rounded-2xl border px-5 py-4 text-center shadow-[0_12px_28px_-18px_rgba(42,33,27,0.25)] transition-all duration-150 hover:-translate-y-0.5"
                  style={{
                    backgroundColor: preset.superficie,
                    borderColor: preset.borda,
                  }}
                >
                  <span
                    className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.16em]"
                    style={{ color: cor }}
                  >
                    <MapPin className="size-3.5" />
                    {link.titulo}
                  </span>
                  {link.subtitulo && (
                    <span
                      className="mt-2 whitespace-pre-line text-xs leading-relaxed"
                      style={{ color: preset.textoSuave }}
                    >
                      {link.subtitulo}
                    </span>
                  )}
                  <span
                    className="mt-3 inline-flex items-center gap-1 rounded-full border px-3 py-1 text-[11px] font-semibold transition-colors"
                    style={{
                      borderColor: preset.borda,
                      color: preset.texto,
                    }}
                  >
                    Abrir no Google Maps
                    <ArrowUpRight className="size-3" />
                  </span>
                </a>
              );
            }

            // 5. Botão padrão / CTA em destaque
            const ehDestaque = link.destaque || link.tipo === "destaque";
            const ehContorno = estilo === "contorno" && !ehDestaque;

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
                className={`group flex w-full items-center gap-3.5 border px-4 py-3.5 transition-all duration-150 hover:-translate-y-0.5 active:scale-[0.99] ${raioBotao}`}
                style={
                  ehDestaque
                    ? {
                        backgroundColor: cor,
                        borderColor: cor,
                        color: preset.botaoTextoDestaque,
                        boxShadow: `0 12px 28px -12px ${cor}aa`,
                      }
                    : {
                        backgroundColor: ehContorno ? "transparent" : preset.superficie,
                        borderColor: ehContorno ? cor : preset.borda,
                        color: preset.texto,
                      }
                }
              >
                <span
                  className="flex size-10 shrink-0 items-center justify-center rounded-xl"
                  style={
                    ehDestaque
                      ? { backgroundColor: "rgba(255,255,255,0.18)" }
                      : { backgroundColor: `${cor}1a`, color: cor }
                  }
                >
                  <IconeLink
                    nome={link.icone}
                    tipo={link.tipo}
                    className="size-4"
                  />
                </span>

                <span className="min-w-0 flex-1 text-left">
                  <span className="block truncate text-sm font-semibold leading-snug">
                    {link.titulo}
                  </span>
                  {link.subtitulo && (
                    <span
                      className="mt-0.5 block truncate text-xs"
                      style={{
                        color: ehDestaque
                          ? `${preset.botaoTextoDestaque}d0`
                          : preset.textoSuave,
                      }}
                    >
                      {link.subtitulo}
                    </span>
                  )}
                </span>

                <ArrowUpRight className="size-4 shrink-0 opacity-65 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              </a>
            );
          })}
        </div>

        {/* Rodapé discreto MR Grow */}
        {pagina.tema.mostrar_marca_agencia && (
          <footer className="mt-10 pt-4 text-center">
            <a
              href={modoPreview ? undefined : "https://mrgrowagencia.com.br"}
              target={modoPreview ? undefined : "_blank"}
              rel="noopener noreferrer"
              onClick={(e) => {
                if (modoPreview) e.preventDefault();
              }}
              className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-medium opacity-75 transition-opacity hover:opacity-100"
              style={{
                borderColor: preset.borda,
                color: preset.textoSuave,
              }}
            >
              <span>Feito por</span>
              <strong style={{ color: preset.texto }}>MR Grow</strong>
            </a>
          </footer>
        )}
      </div>
    </div>
  );
}
