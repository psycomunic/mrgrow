"use client";

import { useEffect, useState } from "react";
import { Check, Plus, X } from "lucide-react";

export type OpcaoSelecao = {
  valor: string;
  rotulo: string;
};

const VALOR_ADICIONAR = "__adicionar_outro__";

/**
 * Select reutilizável que exibe as opções pré-prontas + opções personalizadas
 * salvas localmente + a opção "+ Adicionar outra opção…".
 */
export function SelecaoComOutro({
  chaveStorage,
  valor,
  aoMudar,
  opcoes,
  placeholderOutro = "Digite a nova opção…",
  rotuloAdicionar = "+ Adicionar outra opção…",
  className = "mt-1 w-full rounded-lg border border-borda bg-superficie px-2.5 py-2 text-xs text-tinta",
}: {
  chaveStorage: string;
  valor: string;
  aoMudar: (novoValor: string) => void;
  opcoes: OpcaoSelecao[];
  placeholderOutro?: string;
  rotuloAdicionar?: string;
  className?: string;
}) {
  const [extras, setExtras] = useState<OpcaoSelecao[]>([]);
  const [adicionando, setAdicionando] = useState(false);
  const [textoNovo, setTextoNovo] = useState("");

  useEffect(() => {
    try {
      const bruto = localStorage.getItem(`mrgrow_opcoes_${chaveStorage}`);
      if (bruto) {
        const parsed = JSON.parse(bruto) as OpcaoSelecao[];
        if (Array.isArray(parsed)) setExtras(parsed);
      }
    } catch {
      // ignora erro de storage
    }
  }, [chaveStorage]);

  const todasOpcoes: OpcaoSelecao[] = [...opcoes];
  for (const ex of extras) {
    if (!todasOpcoes.some((o) => o.valor.toLowerCase() === ex.valor.toLowerCase())) {
      todasOpcoes.push(ex);
    }
  }
  if (
    valor &&
    !todasOpcoes.some((o) => o.valor.toLowerCase() === valor.toLowerCase())
  ) {
    todasOpcoes.push({ valor, rotulo: valor });
  }

  function confirmarNovo() {
    const limpo = textoNovo.trim();
    if (!limpo) return;
    const nova: OpcaoSelecao = { valor: limpo, rotulo: limpo };
    const proximas = [
      ...extras.filter((e) => e.valor.toLowerCase() !== limpo.toLowerCase()),
      nova,
    ];
    setExtras(proximas);
    try {
      localStorage.setItem(`mrgrow_opcoes_${chaveStorage}`, JSON.stringify(proximas));
    } catch {
      // ignora
    }
    aoMudar(limpo);
    setTextoNovo("");
    setAdicionando(false);
  }

  if (adicionando) {
    return (
      <div className="mt-1 flex items-center gap-1.5">
        <input
          autoFocus
          value={textoNovo}
          onChange={(e) => setTextoNovo(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              confirmarNovo();
            } else if (e.key === "Escape") {
              setAdicionando(false);
            }
          }}
          placeholder={placeholderOutro}
          className="min-w-0 flex-1 rounded-lg border border-mrg-500 bg-superficie px-2.5 py-2 text-xs text-tinta outline-none"
        />
        <button
          type="button"
          onClick={confirmarNovo}
          title="Confirmar"
          className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg bg-tinta text-concha hover:opacity-90"
        >
          <Check className="size-3.5" />
        </button>
        <button
          type="button"
          onClick={() => setAdicionando(false)}
          title="Cancelar"
          className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg border border-borda text-cinza hover:text-tinta"
        >
          <X className="size-3.5" />
        </button>
      </div>
    );
  }

  return (
    <select
      value={valor}
      onChange={(e) => {
        if (e.target.value === VALOR_ADICIONAR) {
          setAdicionando(true);
          return;
        }
        aoMudar(e.target.value);
      }}
      className={className}
    >
      {todasOpcoes.map((o) => (
        <option key={o.valor} value={o.valor}>
          {o.rotulo}
        </option>
      ))}
      <option value={VALOR_ADICIONAR}>{rotuloAdicionar}</option>
    </select>
  );
}

/**
 * Chips multi-seleção com botão "+ Adicionar" inline (ex.: Canais de destino).
 */
export function ChipsComOutro({
  chaveStorage,
  selecionados,
  aoMudar,
  opcoes,
  placeholder = "Novo canal…",
}: {
  chaveStorage: string;
  selecionados: string[];
  aoMudar: (novos: string[]) => void;
  opcoes: OpcaoSelecao[];
  placeholder?: string;
}) {
  const [extras, setExtras] = useState<OpcaoSelecao[]>([]);
  const [adicionando, setAdicionando] = useState(false);
  const [texto, setTexto] = useState("");

  useEffect(() => {
    try {
      const bruto = localStorage.getItem(`mrgrow_chips_${chaveStorage}`);
      if (bruto) {
        const parsed = JSON.parse(bruto) as OpcaoSelecao[];
        if (Array.isArray(parsed)) setExtras(parsed);
      }
    } catch {
      // ignora
    }
  }, [chaveStorage]);

  const todas: OpcaoSelecao[] = [...opcoes];
  for (const ex of extras) {
    if (!todas.some((o) => o.valor.toLowerCase() === ex.valor.toLowerCase())) {
      todas.push(ex);
    }
  }
  for (const s of selecionados) {
    if (!todas.some((o) => o.valor.toLowerCase() === s.toLowerCase())) {
      todas.push({ valor: s, rotulo: s });
    }
  }

  function alternar(v: string) {
    const existe = selecionados.includes(v);
    const proximo = existe ? selecionados.filter((x) => x !== v) : [...selecionados, v];
    aoMudar(proximo.length ? proximo : [v]);
  }

  function confirmar() {
    const limpo = texto.trim();
    if (!limpo) return;
    const nova = { valor: limpo, rotulo: limpo };
    const proxExtras = [...extras.filter((x) => x.valor.toLowerCase() !== limpo.toLowerCase()), nova];
    setExtras(proxExtras);
    try {
      localStorage.setItem(`mrgrow_chips_${chaveStorage}`, JSON.stringify(proxExtras));
    } catch {
      // ignora
    }
    if (!selecionados.includes(limpo)) {
      aoMudar([...selecionados, limpo]);
    }
    setTexto("");
    setAdicionando(false);
  }

  return (
    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
      {todas.map((item) => {
        const ativo = selecionados.includes(item.valor);
        return (
          <button
            key={item.valor}
            type="button"
            onClick={() => alternar(item.valor)}
            className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
              ativo
                ? "border-tinta bg-tinta text-concha"
                : "border-borda bg-superficie text-cinza hover:text-tinta"
            }`}
          >
            {item.rotulo}
          </button>
        );
      })}

      {adicionando ? (
        <div className="inline-flex items-center gap-1">
          <input
            autoFocus
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                confirmar();
              } else if (e.key === "Escape") {
                setAdicionando(false);
              }
            }}
            placeholder={placeholder}
            className="h-7 w-32 rounded-full border border-mrg-500 bg-superficie px-2.5 text-[11px] text-tinta outline-none"
          />
          <button
            type="button"
            onClick={confirmar}
            className="inline-flex size-6 items-center justify-center rounded-full bg-tinta text-concha"
          >
            <Check className="size-3" />
          </button>
          <button
            type="button"
            onClick={() => setAdicionando(false)}
            className="inline-flex size-6 items-center justify-center rounded-full border border-borda text-cinza"
          >
            <X className="size-3" />
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setAdicionando(true)}
          className="inline-flex items-center gap-1 rounded-full border border-dashed border-borda px-2.5 py-1 text-[11px] font-semibold text-cinza hover:border-tinta hover:text-tinta"
        >
          <Plus className="size-3" />
          Outro
        </button>
      )}
    </div>
  );
}
