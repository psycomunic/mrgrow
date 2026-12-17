"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LogOut, Menu, PanelLeftClose, PanelLeftOpen, X } from "lucide-react";
import { Lampada, Logotipo } from "@/components/marca";
import { MARCA } from "@/lib/marca";
import { Icone } from "@/components/painel/icone";
import { GRUPOS, MENU_LISTA, MENU_RODAPE } from "@/lib/navegacao";
import { pode, ROTULO_PAPEL, type Papel } from "@/lib/papeis";
import { cn, iniciais } from "@/lib/utils";

export function BarraLateral({
  papel,
  nome,
  organizacao,
  avatarUrl,
  recolhida = false,
  aoAlternarRecolhida,
}: {
  papel: Papel;
  avatarUrl?: string | null;
  nome: string | null;
  organizacao: string;
  recolhida?: boolean;
  aoAlternarRecolhida?: () => void;
}) {
  const caminho = usePathname();
  const [aberto, setAberto] = useState(false);

  const daLista = MENU_LISTA.filter((i) => pode(papel, i.recurso, "ver"));
  const doRodape = MENU_RODAPE.filter((i) => pode(papel, i.recurso, "ver"));

  const ativo = (href: string) =>
    href === "/painel" ? caminho === "/painel" : caminho.startsWith(href);

  const daCasa = organizacao.trim() === MARCA.nome;

  const fechar = () => setAberto(false);

  function renderizarConteudo(compacto: boolean) {
    return (
      <div className="flex h-full flex-col">
        {/* Cabeçalho com marca + botão de recolher/expandir */}
        <div
          className={cn(
            "relative flex h-[4.5rem] shrink-0 items-center border-b border-white/[0.06]",
            compacto ? "justify-center px-2" : "justify-between gap-2 px-4",
          )}
        >
          <Link
            href="/painel"
            onClick={fechar}
            className={cn(
              "flex min-w-0 items-center gap-2.5 rounded-lg py-1 transition-opacity hover:opacity-90 foco-anel",
              compacto ? "justify-center" : "",
            )}
            aria-label="Ir para a visão geral"
            title={compacto ? organizacao : undefined}
          >
            {compacto ? (
              <span className="grid size-10 shrink-0 place-items-center rounded-xl border border-mrg-400/30 bg-mrg-500/15 text-acento-forte shadow-[0_0_20px_-4px_rgba(22,104,245,0.55)]">
                <Lampada className="h-5 w-auto" />
              </span>
            ) : daCasa ? (
              <span className="min-w-0">
                <Logotipo className="h-5 w-auto text-tinta" />
                <span className="mt-1 block text-[11px] font-medium text-cinza-claro">
                  Plataforma da agência
                </span>
              </span>
            ) : (
              <>
                <span className="grid size-9 shrink-0 place-items-center rounded-xl border border-mrg-400/25 bg-mrg-500/15 text-acento-forte">
                  <Lampada className="h-5 w-auto" />
                </span>
                <span className="min-w-0">
                  <span className="block truncate font-display text-sm font-bold text-tinta">
                    {organizacao}
                  </span>
                  <span className="block text-[11px] text-cinza-claro">
                    Plataforma da agência
                  </span>
                </span>
              </>
            )}
          </Link>

          {/* Botão de recolher no desktop quando expandido */}
          {!compacto && aoAlternarRecolhida && (
            <button
              type="button"
              onClick={aoAlternarRecolhida}
              title="Recolher menu (Ctrl+B)"
              aria-label="Recolher menu lateral"
              className="hidden size-8 shrink-0 place-items-center rounded-lg border border-white/[0.08] bg-white/[0.04] text-cinza transition-all hover:border-mrg-400/35 hover:bg-mrg-500/15 hover:text-acento-forte lg:grid foco-anel"
            >
              <PanelLeftClose className="size-4" />
            </button>
          )}
        </div>

        {/* Botão para expandir quando recolhido */}
        {compacto && aoAlternarRecolhida && (
          <div className="flex shrink-0 justify-center pt-2.5">
            <button
              type="button"
              onClick={aoAlternarRecolhida}
              title="Expandir menu (Ctrl+B)"
              aria-label="Expandir menu lateral"
              className="grid size-9 place-items-center rounded-xl border border-white/[0.08] bg-white/[0.04] text-cinza transition-all hover:border-mrg-400/40 hover:bg-mrg-500/15 hover:text-acento-forte foco-anel"
            >
              <PanelLeftOpen className="size-4" />
            </button>
          </div>
        )}

        {/* Navegação principal */}
        <nav
          className={cn(
            "sidebar-nav-scroll flex-1 space-y-5 overflow-y-auto py-3.5 [mask-image:linear-gradient(to_bottom,transparent,black_10px,black_calc(100%-10px),transparent)]",
            compacto ? "px-2" : "px-3",
          )}
          aria-label="Navegação do painel"
        >
          {GRUPOS.map((grupo) => {
            const doGrupo = daLista.filter((i) => i.grupo === grupo);
            if (!doGrupo.length) return null;
            return (
              <div key={grupo}>
                {compacto ? (
                  <div
                    aria-hidden
                    className="mx-auto mb-2.5 h-px w-6 rounded-full bg-white/10"
                  />
                ) : (
                  <p className="px-3 pb-1.5 text-[10px] font-bold tracking-[0.16em] text-cinza-claro/85 uppercase">
                    {grupo}
                  </p>
                )}

                <ul className="space-y-1">
                  {doGrupo.map((item) => {
                    const estaAtivo = ativo(item.href);
                    return (
                      <li key={item.href}>
                        <Link
                          href={item.href}
                          onClick={fechar}
                          title={compacto ? item.rotulo : undefined}
                          aria-label={compacto ? item.rotulo : undefined}
                          aria-current={estaAtivo ? "page" : undefined}
                          className={cn(
                            "group relative flex items-center rounded-xl text-[13.5px] transition-all duration-200 foco-anel",
                            compacto
                              ? "mx-auto size-10 justify-center p-0"
                              : "gap-3 px-3 py-2",
                            estaAtivo
                              ? "bg-gradient-to-r from-mrg-500/28 via-mrg-500/16 to-mrg-400/5 font-semibold text-acento-forte ring-1 ring-inset ring-mrg-400/35 shadow-[0_6px_20px_-8px_rgba(22,104,245,0.65)]"
                              : "font-medium text-grafite hover:bg-white/[0.06] hover:text-tinta",
                          )}
                        >
                          {estaAtivo && !compacto && (
                            <span
                              aria-hidden
                              className="absolute inset-y-2 left-0 w-[3px] rounded-r-full bg-mrg-400 shadow-[0_0_10px_#5798ff]"
                            />
                          )}
                          <Icone
                            nome={item.icone}
                            className={cn(
                              "size-[17px] shrink-0 transition-transform duration-200 group-hover:scale-105",
                              estaAtivo
                                ? "text-acento-forte drop-shadow-[0_0_8px_rgba(87,152,255,0.55)]"
                                : "text-cinza-claro group-hover:text-tinta",
                            )}
                          />
                          {!compacto && <span className="truncate">{item.rotulo}</span>}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
        </nav>

        {/* Rodapé (Configurações + Perfil) */}
        <div
          className={cn(
            "shrink-0 border-t border-white/[0.07]",
            compacto ? "space-y-2 p-2" : "space-y-2 p-3",
          )}
        >
          {doRodape.map((item) => {
            const estaAtivo = ativo(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={fechar}
                title={compacto ? item.rotulo : undefined}
                aria-label={compacto ? item.rotulo : undefined}
                aria-current={estaAtivo ? "page" : undefined}
                className={cn(
                  "group flex items-center rounded-xl text-[13.5px] transition-all duration-200 foco-anel",
                  compacto ? "mx-auto size-10 justify-center p-0" : "gap-3 px-3 py-2",
                  estaAtivo
                    ? "bg-gradient-to-r from-mrg-500/28 via-mrg-500/16 to-mrg-400/5 font-semibold text-acento-forte ring-1 ring-inset ring-mrg-400/35"
                    : "font-medium text-grafite hover:bg-white/[0.06] hover:text-tinta",
                )}
              >
                <Icone
                  nome={item.icone}
                  className={cn(
                    "size-[17px] shrink-0",
                    estaAtivo ? "text-acento-forte" : "text-cinza-claro group-hover:text-tinta",
                  )}
                />
                {!compacto && <span className="truncate">{item.rotulo}</span>}
              </Link>
            );
          })}

          <div
            className={cn(
              "flex items-center rounded-xl border border-white/[0.08] bg-white/[0.04] backdrop-blur-md transition-colors hover:border-white/[0.14]",
              compacto ? "flex-col gap-1.5 py-2" : "gap-2.5 px-2.5 py-2",
            )}
          >
            <Link
              href="/painel/perfil"
              onClick={fechar}
              className={cn(
                "foco-anel flex min-w-0 items-center rounded-lg",
                compacto ? "justify-center" : "flex-1 gap-2.5",
              )}
              title={compacto ? `${nome ?? "Usuário"} · Abrir meu perfil` : "Abrir meu perfil"}
            >
              <span className="grid size-9 shrink-0 place-items-center overflow-hidden rounded-full bg-gradient-to-br from-mrg-500 to-mrg-700 text-xs font-bold text-white ring-2 ring-mrg-400/30">
                {avatarUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={avatarUrl} alt="" className="size-full object-cover" />
                ) : (
                  iniciais(nome)
                )}
              </span>
              {!compacto && (
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold text-tinta">
                    {nome ?? "Usuário"}
                  </span>
                  <span className="block text-[11px] text-cinza-claro">
                    {ROTULO_PAPEL[papel]}
                  </span>
                </span>
              )}
            </Link>

            <form action="/api/auth/sair" method="post">
              <button
                type="submit"
                aria-label="Sair da conta"
                title="Sair"
                className="grid size-8 place-items-center rounded-lg text-cinza transition-colors hover:bg-perigo/15 hover:text-perigo foco-anel"
              >
                <LogOut className="size-4" />
              </button>
            </form>
          </div>
        </div>
      </div>
    );
  }

  return (
    <>
      {/* Sidebar desktop com efeito de vidro e largura animada */}
      <aside
        className={cn(
          "sidebar-vidro fixed inset-y-3 left-3 z-40 hidden rounded-2xl transition-[width] duration-300 ease-out lg:block",
          recolhida ? "w-[4.5rem]" : "w-60",
        )}
      >
        {renderizarConteudo(recolhida)}
      </aside>

      {/* Botão flutuante mobile */}
      <button
        onClick={() => setAberto(true)}
        className="sidebar-vidro fixed top-3.5 left-4 z-50 rounded-xl p-2 text-tinta lg:hidden foco-anel"
        aria-label="Abrir menu"
        aria-expanded={aberto}
      >
        <Menu className="size-5" />
      </button>

      {/* Gaveta mobile com vidro fosco */}
      {aberto && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="absolute inset-0 bg-black/55 backdrop-blur-sm"
            onClick={() => setAberto(false)}
          />
          <aside className="sidebar-vidro absolute inset-y-2 left-2 w-72 rounded-2xl">
            <button
              onClick={() => setAberto(false)}
              className="absolute top-4 right-3 z-10 rounded-lg p-2 text-grafite hover:bg-white/10 hover:text-tinta foco-anel"
              aria-label="Fechar menu"
            >
              <X className="size-5" />
            </button>
            {renderizarConteudo(false)}
          </aside>
        </div>
      )}
    </>
  );
}
