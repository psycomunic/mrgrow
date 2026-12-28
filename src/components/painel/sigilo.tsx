"use client";

import { useEffect, useLayoutEffect, useSyncExternalStore } from "react";
import { Eye, EyeOff } from "lucide-react";
import { toast } from "sonner";
import { CHAVE_DADOS as CHAVE, ehDado } from "@/lib/sigilo";
import { cn } from "@/lib/utils";

const ouvintes = new Set<() => void>();
const inscrever = (f: () => void) => {
  ouvintes.add(f);
  return () => {
    ouvintes.delete(f);
  };
};
const noCliente = () => document.documentElement.dataset.sigilo === "1";
const noServidor = () => true;

function aplicar(oculto: boolean) {
  const raiz = document.documentElement;
  if (oculto) raiz.dataset.sigilo = "1";
  else delete raiz.dataset.sigilo;
  for (const avisar of ouvintes) avisar();
}

function alternar() {
  const oculto = !noCliente();
  try {
    if (oculto) sessionStorage.removeItem(CHAVE);
    else sessionStorage.setItem(CHAVE, "visiveis");
  } catch {
    /* Sem armazenamento, a escolha vale até recarregar. */
  }
  aplicar(oculto);
}

const useSigilo = () => useSyncExternalStore(inscrever, noCliente, noServidor);

const FORA = "aside,[data-publico],[data-dado],option,script,style,noscript,defs";

function avaliar(el: Element) {
  let texto = "";
  for (const n of el.childNodes) if (n.nodeType === Node.TEXT_NODE) texto += n.nodeValue;
  const dado =
    !!texto.trim() &&
    !el.closest(FORA) &&
    ehDado(texto, { celula: !!el.closest("td") && !el.closest("[data-etiqueta]"), numerico: !!el.closest(".tabular-nums") });
  if (dado) el.setAttribute("data-oculto", "");
  else if (el.hasAttribute("data-oculto")) el.removeAttribute("data-oculto");
}

function varrer(raiz: Element) {
  avaliar(raiz);
  raiz.querySelectorAll("*").forEach(avaliar);
}

/**
 * Cobre os dados enquanto o olhinho estiver fechado.
 *
 * O observador roda antes da pintura seguinte, então o que chega depois
 * (outra tela, uma janela, a dica do gráfico) já aparece coberto. Até a
 * primeira varredura terminar, o CSS borra a página inteira.
 */
export function Sigilo() {
  const oculto = useSigilo();

  /* Quem vem do login por navegação interna não passou pelo script. */
  useLayoutEffect(() => {
    let visiveis = false;
    try {
      visiveis = sessionStorage.getItem(CHAVE) === "visiveis";
    } catch {
      /* Fica coberto. */
    }
    aplicar(!visiveis);
    return () => aplicar(false);
  }, []);

  useEffect(() => {
    if (!oculto) return;
    const raiz = document.documentElement;
    varrer(document.body);
    raiz.dataset.sigiloPronto = "1";

    const observador = new MutationObserver((mudancas) => {
      for (const m of mudancas) {
        const alvo = m.target instanceof Element ? m.target : m.target.parentElement;
        if (alvo) avaliar(alvo);
        m.addedNodes.forEach((n) => n instanceof Element && varrer(n));
      }
    });
    observador.observe(document.body, { childList: true, subtree: true, characterData: true });

    /* A legenda do navegador mostraria por extenso o que está coberto. */
    const guardados = new Map<Element, string>();
    const semLegenda = (e: Event) => {
      const el = e.target instanceof Element ? e.target.closest("[title]") : null;
      const titulo = el?.getAttribute("title");
      if (!el || !titulo) return;
      const cobre = "[data-dado],[data-oculto]";
      if (!el.closest(`td,${cobre}`) && !el.querySelector(cobre) && !ehDado(titulo)) return;
      guardados.set(el, titulo);
      el.removeAttribute("title");
    };
    /* A lista de um `select` é desenhada pelo sistema, e ali o CSS não
       alcança. As que têm nome de cliente ficam fechadas. */
    const listaFechada = (e: Event) => {
      if (e.target instanceof Element && e.target.querySelector(":scope > select[data-dado]")) {
        toast.info("Clique no olho para mostrar os dados e usar esta lista.");
      }
    };
    document.addEventListener("mouseover", semLegenda, true);
    document.addEventListener("click", listaFechada, true);

    return () => {
      observador.disconnect();
      document.removeEventListener("mouseover", semLegenda, true);
      document.removeEventListener("click", listaFechada, true);
      delete raiz.dataset.sigiloPronto;
      document.querySelectorAll("[data-oculto]").forEach((el) => el.removeAttribute("data-oculto"));
      guardados.forEach((titulo, el) => el.setAttribute("title", titulo));
    };
  }, [oculto]);

  return null;
}

/** O olhinho do topo, como nos aplicativos de banco. */
export function BotaoSigilo() {
  const oculto = useSigilo();
  const rotulo = oculto ? "Mostrar os dados" : "Esconder os dados";
  return (
    <button
      type="button"
      onClick={alternar}
      aria-label={rotulo}
      title={rotulo}
      className={cn(
        "foco-anel grid size-9 shrink-0 place-items-center rounded-sm border transition-colors",
        oculto
          ? "border-mrg-500 bg-mrg-500/15 text-acento-forte"
          : "border-borda-forte bg-nevoa text-grafite hover:bg-nevoa-2 hover:text-tinta",
      )}
    >
      {oculto ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
    </button>
  );
}

/** Dentro das janelas, que cobrem o topo e o olhinho junto. */
export function MostrarNaJanela() {
  const oculto = useSigilo();
  if (!oculto) return null;
  return (
    <button
      type="button"
      onClick={alternar}
      className="foco-anel fixed top-1.5 left-1/2 z-10 inline-flex h-8 -translate-x-1/2 items-center gap-1.5 rounded-full border border-borda-forte bg-carta px-3 text-xs font-semibold whitespace-nowrap text-tinta shadow-card"
    >
      <Eye className="size-3.5" />
      Mostrar os dados
    </button>
  );
}
