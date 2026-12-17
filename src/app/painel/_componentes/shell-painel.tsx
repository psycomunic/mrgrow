"use client";

import { useEffect, useState } from "react";
import type { Papel } from "@/lib/papeis";
import { cn } from "@/lib/utils";
import { BarraLateral } from "./barra-lateral";
import { PreloadLampada } from "./preload-lampada";

const CHAVE_RECOLHIDA = "mrgrow_sidebar_recolhida";

export function ShellPainel({
  papel,
  nome,
  organizacao,
  avatarUrl,
  children,
}: {
  papel: Papel;
  nome: string | null;
  organizacao: string;
  avatarUrl?: string | null;
  children: React.ReactNode;
}) {
  const [recolhida, setRecolhida] = useState(false);

  useEffect(() => {
    try {
      if (localStorage.getItem(CHAVE_RECOLHIDA) === "1") {
        setRecolhida(true);
      }
    } catch {
      // ignora erro de storage
    }
  }, []);

  function alternarRecolhida() {
    setRecolhida((anterior) => {
      const proximo = !anterior;
      try {
        localStorage.setItem(CHAVE_RECOLHIDA, proximo ? "1" : "0");
      } catch {
        // ignora erro de storage
      }
      return proximo;
    });
  }

  useEffect(() => {
    function aoTeclar(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "b") {
        const alvo = e.target as HTMLElement | null;
        if (alvo && ["INPUT", "TEXTAREA", "SELECT"].includes(alvo.tagName)) return;
        e.preventDefault();
        alternarRecolhida();
      }
    }
    window.addEventListener("keydown", aoTeclar);
    return () => window.removeEventListener("keydown", aoTeclar);
  }, []);

  return (
    <div className="tema-painel relative min-h-dvh overflow-x-clip bg-papel">
      <PreloadLampada />

      {/* Brilho ambiente sutil atrás da barra lateral para dar vida ao efeito de vidro */}
      <div
        aria-hidden
        className="pointer-events-none fixed top-0 left-0 z-0 hidden h-96 w-80 rounded-full opacity-45 blur-3xl lg:block"
        style={{
          background:
            "radial-gradient(circle at 20% 20%, rgba(22, 104, 245, 0.28), rgba(87, 152, 255, 0.06) 55%, transparent 75%)",
        }}
      />

      <BarraLateral
        papel={papel}
        nome={nome}
        organizacao={organizacao}
        avatarUrl={avatarUrl}
        recolhida={recolhida}
        aoAlternarRecolhida={alternarRecolhida}
      />

      {/* A concha acompanha suavemente a largura da barra lateral recolhida ou expandida */}
      <div
        className={cn(
          "relative z-10 transition-[padding] duration-300 ease-out",
          recolhida ? "lg:pl-[5.75rem]" : "lg:pl-[16.75rem]",
        )}
      >
        <main className="min-h-dvh bg-concha lg:my-3 lg:mr-3 lg:min-h-[calc(100dvh-1.5rem)] lg:rounded-xl lg:shadow-concha">
          {children}
        </main>
      </div>
    </div>
  );
}
