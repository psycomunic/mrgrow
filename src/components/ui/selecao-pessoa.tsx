"use client";

import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, User } from "lucide-react";
import { cn, iniciais } from "@/lib/utils";

export type PessoaOpcao = {
  id: string;
  nome: string;
  avatar_url?: string | null;
};

function FotoMini({
  nome,
  avatarUrl,
}: {
  nome: string;
  avatarUrl?: string | null;
}) {
  return (
    <span className="grid size-6 shrink-0 place-items-center overflow-hidden rounded-full border border-mrg-400/35 bg-gradient-to-br from-mrg-500 to-mrg-700 text-[10px] font-bold text-white">
      {avatarUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={avatarUrl} alt={nome} className="size-full object-cover" />
      ) : (
        iniciais(nome)
      )}
    </span>
  );
}

/**
 * Seletor de membro da equipe com foto de perfil circular tanto no botão
 * quanto em todas as opções da lista suspensa.
 */
export function SelecaoPessoa({
  valor,
  aoMudar,
  pessoas,
  placeholder = "Não definido",
}: {
  valor: string;
  aoMudar: (novoId: string) => void;
  pessoas: PessoaOpcao[];
  placeholder?: string;
}) {
  const [aberto, setAberto] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const selecionada = pessoas.find((p) => p.id === valor) ?? null;

  useEffect(() => {
    if (!aberto) return;
    function aoClicarFora(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setAberto(false);
      }
    }
    function aoTeclar(e: KeyboardEvent) {
      if (e.key === "Escape") setAberto(false);
    }
    document.addEventListener("mousedown", aoClicarFora);
    document.addEventListener("keydown", aoTeclar);
    return () => {
      document.removeEventListener("mousedown", aoClicarFora);
      document.removeEventListener("keydown", aoTeclar);
    };
  }, [aberto]);

  return (
    <div ref={containerRef} className="relative mt-1">
      <button
        type="button"
        onClick={() => setAberto((v) => !v)}
        aria-expanded={aberto}
        className="flex h-10 w-full items-center justify-between gap-2 rounded-xl border border-borda bg-superficie px-2.5 text-left text-xs text-tinta transition-colors hover:border-mrg-400/45 foco-anel"
      >
        <span className="flex min-w-0 items-center gap-2">
          {selecionada ? (
            <>
              <FotoMini nome={selecionada.nome} avatarUrl={selecionada.avatar_url} />
              <span className="truncate font-medium text-tinta">{selecionada.nome}</span>
            </>
          ) : (
            <>
              <span className="grid size-6 shrink-0 place-items-center rounded-full border border-dashed border-borda-forte bg-concha text-cinza-claro">
                <User className="size-3" />
              </span>
              <span className="truncate text-cinza">{placeholder}</span>
            </>
          )}
        </span>
        <ChevronDown
          className={cn(
            "size-3.5 shrink-0 text-cinza transition-transform duration-150",
            aberto && "rotate-180",
          )}
        />
      </button>

      {aberto && (
        <div className="cartao-vidro absolute right-0 left-0 z-50 mt-1.5 max-h-56 overflow-y-auto rounded-xl p-1 shadow-2xl">
          <button
            type="button"
            onClick={() => {
              aoMudar("");
              setAberto(false);
            }}
            className={cn(
              "flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition-colors",
              !valor
                ? "bg-mrg-500/20 font-semibold text-acento-forte"
                : "text-cinza hover:bg-nevoa hover:text-tinta",
            )}
          >
            <span className="flex items-center gap-2">
              <span className="grid size-6 shrink-0 place-items-center rounded-full border border-dashed border-borda-forte bg-concha text-cinza-claro">
                <User className="size-3" />
              </span>
              <span>{placeholder}</span>
            </span>
            {!valor && <Check className="size-3.5 shrink-0" />}
          </button>

          {pessoas.map((p) => {
            const ativo = p.id === valor;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  aoMudar(p.id);
                  setAberto(false);
                }}
                className={cn(
                  "flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition-colors",
                  ativo
                    ? "bg-mrg-500/20 font-semibold text-acento-forte"
                    : "text-tinta hover:bg-nevoa",
                )}
              >
                <span className="flex min-w-0 items-center gap-2">
                  <FotoMini nome={p.nome} avatarUrl={p.avatar_url} />
                  <span className="truncate">{p.nome}</span>
                </span>
                {ativo && <Check className="size-3.5 shrink-0" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
