"use client";

import * as React from "react";
import { useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { MostrarNaJanela } from "@/components/painel/sigilo";
import { cn } from "@/lib/utils";

/* Nada muda depois de montar, então a inscrição é vazia: só queremos o
   par servidor/cliente para saber se o `document` já existe. Um efeito
   com setState faria o mesmo, mas o React 19 reclama disso com razão. */
const inscrever = () => () => {};
const noCliente = () => true;
const noServidor = () => false;

/**
 * Raiz de um modal ou painel lateral, montada direto no `<body>`.
 *
 * Sem isso a sobreposição fica presa em quem a renderizou: `backdrop-filter`,
 * `transform` e `filter` fazem do elemento um bloco de contenção para
 * descendentes `position: fixed`, e aí `inset-0` passa a valer a caixa do
 * ancestral em vez da janela. Era o que acontecia com todo diálogo aberto
 * pelo botão de ação do cabeçalho, que tem `backdrop-blur`: o modal
 * aparecia espremido na faixa do topo.
 *
 * Fora da casca do painel, o modal também sai do escopo do tema: a classe
 * `tema-painel` aqui é o que o faz abrir claro no tema claro.
 */
export function Sobreposicao({
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  const montado = useSyncExternalStore(inscrever, noCliente, noServidor);
  if (!montado) return null;
  return createPortal(
    <div data-janela className={cn("tema-painel text-tinta", className)} {...props}>
      {children}
      <MostrarNaJanela />
    </div>,
    document.body,
  );
}
