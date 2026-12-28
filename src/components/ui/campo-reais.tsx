"use client";

import { useState } from "react";
import { Campo, Entrada } from "@/components/ui/campo";
import { cn } from "@/lib/utils";
import { escreverValor, lerValor } from "@/lib/valor";

/** Texto livre enquanto digita; ao sair, mostra como ficou entendido. */
export function CampoReais({
  rotulo,
  valor,
  aoMudar,
  grande = false,
  dica,
  placeholder = "0,00",
  autoFocus,
}: {
  rotulo: string;
  valor: number;
  aoMudar: (v: number) => void;
  grande?: boolean;
  dica?: string;
  placeholder?: string;
  autoFocus?: boolean;
}) {
  const [texto, setTexto] = useState(valor ? escreverValor(valor) : "");
  const lido = lerValor(texto);
  return (
    <Campo rotulo={rotulo} dica={dica} erro={texto && Number.isNaN(lido) ? "Valor não entendido." : undefined}>
      <span className="relative block">
        <span
          aria-hidden
          className={cn(
            "pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-cinza",
            grande ? "text-base font-semibold" : "text-sm",
          )}
        >
          R$
        </span>
        <Entrada
          aria-label={rotulo}
          inputMode="decimal"
          autoFocus={autoFocus}
          autoComplete="off"
          value={texto}
          placeholder={placeholder}
          onChange={(e) => {
            setTexto(e.target.value);
            aoMudar(lerValor(e.target.value) || 0);
          }}
          onBlur={() => lido > 0 && setTexto(escreverValor(lido))}
          className={cn("pl-11 tabular-nums", grande && "h-14 font-display text-2xl font-bold")}
        />
      </span>
    </Campo>
  );
}
