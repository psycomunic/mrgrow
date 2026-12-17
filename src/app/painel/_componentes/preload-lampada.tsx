"use client";

import { useEffect, useState } from "react";
import { Lampada, Logotipo } from "@/components/marca";

const CHAVE_PRELOAD = "mrgrow_preload_sessao_v1";

/**
 * Tela de pré-carregamento exibida ao abrir o painel:
 * a lâmpada oficial da logo MR Grow acende com pulso elétrico azul,
 * ondas de luz e revela o painel suavemente em ~1,35s.
 * Roda uma vez por sessão de navegador para encantar sem atrapalhar navegações internas.
 */
export function PreloadLampada() {
  const [fase, setFase] = useState<"oculto" | "ativo" | "saindo">("oculto");

  useEffect(() => {
    try {
      if (sessionStorage.getItem(CHAVE_PRELOAD)) {
        return;
      }
      sessionStorage.setItem(CHAVE_PRELOAD, "1");
    } catch {
      // Se sessionStorage estiver bloqueado, exibe normalmente uma vez no mount
    }

    const reduzido = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    setFase("ativo");

    const tSair = window.setTimeout(() => setFase("saindo"), reduzido ? 250 : 1150);
    const tFim = window.setTimeout(() => setFase("oculto"), reduzido ? 450 : 1550);

    return () => {
      window.clearTimeout(tSair);
      window.clearTimeout(tFim);
    };
  }, []);

  if (fase === "oculto") return null;

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Carregando painel MR Grow"
      className={[
        "fixed inset-0 z-[100] flex flex-col items-center justify-center overflow-hidden",
        "bg-[#06080d]/92 backdrop-blur-2xl transition-all duration-400 ease-out",
        fase === "saindo" ? "pointer-events-none scale-105 opacity-0" : "scale-100 opacity-100",
      ].join(" ")}
    >
      {/* Aura radial azul atrás da lâmpada */}
      <div
        aria-hidden
        className="pointer-events-none absolute size-[28rem] rounded-full opacity-60 blur-3xl"
        style={{
          background:
            "radial-gradient(circle, rgba(22,104,245,0.42) 0%, rgba(87,152,255,0.12) 45%, transparent 72%)",
        }}
      />

      {/* Lâmpada oficial com anéis de luz expansivos */}
      <div className="relative flex size-32 items-center justify-center">
        <span
          aria-hidden
          className="animar-onda-luz absolute inset-2 rounded-full border border-mrg-400/50"
        />
        <span
          aria-hidden
          className="animar-onda-luz absolute inset-5 rounded-full border border-mrg-300/40"
          style={{ animationDelay: "0.65s" }}
        />

        <div className="relative grid size-24 place-items-center rounded-3xl border border-white/15 bg-white/[0.04] shadow-[inset_0_1px_0_rgba(255,255,255,0.18),0_20px_50px_-15px_rgba(22,104,245,0.55)] backdrop-blur-xl">
          <Lampada className="animar-lampada-acender h-12 w-auto text-white" />
        </div>
      </div>

      {/* Logotipo + barra de progresso luminosa */}
      <div className="relative mt-6 flex flex-col items-center gap-3">
        <Logotipo className="h-5 w-auto text-white/95" />
        <div className="h-1 w-36 overflow-hidden rounded-full bg-white/10">
          <div className="animar-barra-carregar h-full w-full rounded-full bg-gradient-to-r from-transparent via-mrg-400 to-transparent" />
        </div>
        <span className="text-[11px] font-medium tracking-[0.18em] text-mrg-200/70 uppercase">
          Iniciando plataforma
        </span>
      </div>
    </div>
  );
}
