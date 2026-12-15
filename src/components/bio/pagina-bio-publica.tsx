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

function IconeLink({
  nome,
  tipo,
  className = "size-4",
}: {
  nome: string | null;
  tipo: LinkBio["tipo"];
  className?: string;
}) {
  const chave = nome || (tipo === "whatsapp" ? "whatsapp" : tipo === "mapa" ? "map-pin" : "link");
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

function registrarEvento(paginaId: string, tipo: "visualizacao" | "clique", linkId?: string) {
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
  const preset = PRESETS_TEMA_BIO[pagina.tema.preset] ?? PRESETS_TEMA_BIO.estetica_nude;
  const cor = pagina.tema.cor_destaque || preset.corPadrao;
  const estilo = pagina.tema.estilo_botao;
  const registrouView = useRef(false);

  useEffect(() => {
    if (modoPreview || registrouView.current || pagina.id.startsWith("demo-")) return;
    registrouView.current = true;
    registrarEvento(pagina.id, "visualizacao");
  }, [modoPreview, pagina.id]);

  const raioBotao =
    estilo === "pilula" ? "rounded-full" : "rounded-2xl";

  const linksVisiveis = pagina.links.filter((l) => l.ativo);
  const redes = pagina.redes_sociais ?? {};

  const atalhosSociais = [
    redes.instagram ? { id: "instagram", href: redes.instagram, rotulo: "Instagram", icon: <Instagram className="size-4" /> } : null,
    redes.whatsapp ? { id: "whatsapp", href: montarLinkWhatsapp(redes.whatsapp), rotulo: "WhatsApp", icon: <MessageCircle className="size-4" /> } : null,
    redes.youtube ? { id: "youtube", href: redes.youtube, rotulo: "YouTube", icon: <Youtube className="size-4" /> } : null,
    redes.maps ? { id: "maps", href: redes.maps, rotulo: "Localização", icon: <MapPin className="size-4" /> } : null,
    redes.site ? { id: "site", href: redes.site, rotulo: "Site", icon: <Globe className="size-4" /> } : null,
    redes.email ? { id: "email", href: redes.email.startsWith("mailto:") ? redes.email : `mailto:${redes.email}`, rotulo: "E-mail", icon: <Mail className="size-4" /> } : null,
  ].filter(Boolean) as { id: string; href: string; rotulo: string; icon: React.ReactNode }[];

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
          : "relative min-h-dvh w-full px-4 pb-12 pt-8 sm:pt-12"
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
            className="mb-4 h-28 w-full overflow-hidden rounded-3xl border shadow-sm"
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

        {/* Avatar */}
        <div
          className={`relative flex size-24 items-center justify-center overflow-hidden rounded-full border-2 shadow-md ${
            pagina.capa_url ? "-mt-14" : ""
          }`}
          style={{
            borderColor: cor,
            backgroundColor: preset.escuro ? "rgba(255,255,255,0.08)" : "#ffffff",
          }}
        >
          {pagina.avatar_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={pagina.avatar_url}
              alt={pagina.titulo}
              className="h-full w-full object-cover"
            />
          ) : (
            <span
              className="font-display text-2xl font-bold tracking-tight"
              style={{ color: cor }}
            >
              {iniciais(pagina.titulo || "MG")}
            </span>
          )}
        </div>

        {/* Nome, subtítulo e bio */}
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

        {/* Ícones de redes sociais */}
        {atalhosSociais.length > 0 && (
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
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
                className="flex size-10 items-center justify-center rounded-full border transition-transform duration-150 hover:-translate-y-0.5 active:scale-95"
                style={{
                  backgroundColor: preset.superficie,
                  borderColor: preset.borda,
                  color: preset.texto,
                }}
              >
                {item.icon}
              </a>
            ))}
          </div>
        )}

        {/* Lista de links */}
        <div className="mt-6 flex w-full flex-col gap-3">
          {linksVisiveis.map((link) => {
            if (link.tipo === "divisor") {
              return (
                <div key={link.id} className="flex items-center gap-3 py-2">
                  <div className="h-px flex-1" style={{ backgroundColor: preset.borda }} />
                  <span
                    className="text-[11px] font-semibold uppercase tracking-[0.16em]"
                    style={{ color: preset.textoSuave }}
                  >
                    {link.titulo}
                  </span>
                  <div className="h-px flex-1" style={{ backgroundColor: preset.borda }} />
                </div>
              );
            }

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
                        boxShadow: `0 10px 26px -10px ${cor}88`,
                      }
                    : {
                        backgroundColor: ehContorno ? "transparent" : preset.superficie,
                        borderColor: ehContorno ? cor : preset.borda,
                        color: preset.texto,
                      }
                }
              >
                {link.imagem_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={link.imagem_url}
                    alt=""
                    className="size-10 shrink-0 rounded-xl object-cover"
                  />
                ) : (
                  <span
                    className="flex size-10 shrink-0 items-center justify-center rounded-xl"
                    style={
                      ehDestaque
                        ? { backgroundColor: "rgba(255,255,255,0.18)" }
                        : { backgroundColor: `${cor}1a`, color: cor }
                    }
                  >
                    <IconeLink nome={link.icone} tipo={link.tipo} className="size-4" />
                  </span>
                )}

                <span className="min-w-0 flex-1 text-left">
                  <span className="block truncate text-sm font-semibold leading-snug">
                    {link.titulo}
                  </span>
                  {link.subtitulo && (
                    <span
                      className="mt-0.5 block truncate text-xs"
                      style={{
                        color: ehDestaque ? `${preset.botaoTextoDestaque}cc` : preset.textoSuave,
                      }}
                    >
                      {link.subtitulo}
                    </span>
                  )}
                </span>

                <ArrowUpRight
                  className="size-4 shrink-0 opacity-65 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                />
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
