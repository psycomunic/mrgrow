"use client";

import { useMemo } from "react";
import { Search, X } from "lucide-react";
import { Selecao } from "@/components/ui/campo";
import { brl, cn } from "@/lib/utils";
import { STATUS_LANCAMENTO } from "@/lib/rotulos";
import { limitesDoMes } from "@/lib/resumo";
import { agrupar, type Categoria, type Classificacao } from "@/lib/plano-contas";

/**
 * O recorte que a tela do financeiro está mostrando.
 *
 * Vive como um objeto só, e não como oito estados soltos, porque quase
 * toda ação mexe em mais de um campo: escolher "mês passado" precisa
 * limpar as datas soltas, e digitar uma data precisa marcar o período
 * como personalizado. Com estados separados, cada combinação virava um
 * `setX` esquecido em algum lugar.
 */
export type Recorte = {
  periodo: string;
  mesEspecifico: string; // "AAAA-MM" quando periodo === "mes_especifico"
  de: string;
  ate: string;
  tipo: string;
  status: string;
  clienteId: string;
  /** id da categoria, "todos", "sem" ou `cls:<id>` para a classificação inteira. */
  categoriaId: string;
  forma: string;
  valorMin: string;
  valorMax: string;
  busca: string;
  ordem: string;
  /** "todos", "nao", "sim" ou `nao:<conta>` para as pendências de uma conta. */
  conciliacao: string;
};

export const RECORTE_PADRAO: Recorte = {
  periodo: "mes",
  mesEspecifico: "",
  de: "",
  ate: "",
  tipo: "todos",
  status: "todos",
  clienteId: "todos",
  categoriaId: "todos",
  forma: "todos",
  valorMin: "",
  valorMax: "",
  busca: "",
  ordem: "vencimento-desc",
  conciliacao: "todos",
};

export const PERIODOS = [
  { v: "mes", r: "Este mês" },
  { v: "passado", r: "Mês passado" },
  { v: "trimestre", r: "3 meses" },
  { v: "semestre", r: "6 meses" },
  { v: "ano", r: "2026" },
  { v: "ano_2025", r: "2025" },
  { v: "ano_2024", r: "2024" },
  { v: "tudo", r: "Todo histórico" },
  { v: "livre", r: "Datas" },
];

export const ORDENS = [
  { v: "vencimento-desc", r: "Vencimento, do mais novo" },
  { v: "vencimento-asc", r: "Vencimento, do mais antigo" },
  { v: "valor-desc", r: "Maior valor" },
  { v: "valor-asc", r: "Menor valor" },
  { v: "cliente", r: "Cliente, A a Z" },
];

const TIPOS = [
  { v: "todos", r: "Tudo" },
  { v: "receita", r: "Receitas" },
  { v: "despesa", r: "Despesas" },
];

const STATUS = ["todos", "pago", "pendente", "previsto", "atrasado", "cancelado"];

/** Mês a partir de hoje, recuando `n` meses. */
function mesRecuado(hoje: string, n: number) {
  const [ano, mes] = hoje.slice(0, 7).split("-").map(Number);
  const total = ano * 12 + (mes - 1) - n;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, "0")}`;
}

/**
 * As datas do recorte, resolvidas.
 *
 * Um só lugar traduz "3 meses" em primeiro e último dia, e é ele que
 * garante os dois lados fechados — era a falta do limite superior que
 * fazia "este mês" somar outubro e novembro.
 */
export function janelaDo(recorte: Recorte, hoje: string): { de: string; ate: string } | null {
  const mesAtual = hoje.slice(0, 7);

  switch (recorte.periodo) {
    case "tudo":
      return null;
    case "livre":
      return recorte.de && recorte.ate
        ? { de: recorte.de, ate: recorte.ate }
        : recorte.de
          ? { de: recorte.de, ate: "9999-12-31" }
          : recorte.ate
            ? { de: "0000-01-01", ate: recorte.ate }
            : null;
    case "mes":
      return limitesDoMes(mesAtual);
    case "passado": {
      const m = mesRecuado(hoje, 1);
      return limitesDoMes(m);
    }
    case "mes_especifico":
      return recorte.mesEspecifico ? limitesDoMes(recorte.mesEspecifico) : limitesDoMes(mesAtual);
    case "ano":
      return { de: `${hoje.slice(0, 4)}-01-01`, ate: `${hoje.slice(0, 4)}-12-31` };
    case "ano_2025":
      return { de: "2025-01-01", ate: "2025-12-31" };
    case "ano_2024":
      return { de: "2024-01-01", ate: "2024-12-31" };
    case "trimestre":
      return { de: limitesDoMes(mesRecuado(hoje, 2)).de, ate: limitesDoMes(mesAtual).ate };
    case "semestre":
      return { de: limitesDoMes(mesRecuado(hoje, 5)).de, ate: limitesDoMes(mesAtual).ate };
    default:
      return limitesDoMes(mesAtual);
  }
}

/** Quantos filtros estão fora do padrão — vira o contador do botão de limpar. */
export function quantosAtivos(r: Recorte) {
  return (
    Number(r.tipo !== "todos") +
    Number(r.status !== "todos") +
    Number(r.clienteId !== "todos") +
    Number(r.categoriaId !== "todos") +
    Number(r.forma !== "todos") +
    Number(r.conciliacao !== "todos") +
    Number(r.valorMin.trim() !== "") +
    Number(r.valorMax.trim() !== "") +
    Number(r.busca.trim() !== "") +
    Number(r.periodo !== RECORTE_PADRAO.periodo)
  );
}

export type ResumoFiltro = {
  receitas: number;
  despesas: number;
  saldo: number;
  totalBruto: number;
  qtdReceitas: number;
  qtdDespesas: number;
};

export function BarraFiltros({
  recorte,
  aoMudar,
  clientes,
  categorias,
  classificacoes,
  contas,
  formas,
  encontrados,
  resumoFiltro,
  acao,
}: {
  recorte: Recorte;
  aoMudar: (r: Recorte) => void;
  clientes: { id: string; nome: string }[];
  categorias: Categoria[];
  classificacoes: Classificacao[];
  contas: { id: string; nome: string }[];
  formas: { valor: string; rotulo: string }[];
  encontrados: number;
  resumoFiltro?: ResumoFiltro;
  acao?: React.ReactNode;
}) {
  const ativos = quantosAtivos(recorte);

  /* As categorias seguem o tipo escolhido: com "Receitas" na tela, oferecer
     "Aluguel do escritório" só gera recorte vazio. */
  const grupos = useMemo(
    () =>
      (recorte.tipo === "todos" ? ["despesa", "receita"] : [recorte.tipo]).flatMap((t) =>
        agrupar(categorias, classificacoes, t).map((g) => ({
          ...g,
          chave: `${t}:${g.id ?? "soltas"}`,
          /* As soltas existem nos dois tipos; o sufixo diz de qual são. */
          rotulo: g.id ? g.nome : `${g.nome} (${t}s)`,
        })),
      ),
    [categorias, classificacoes, recorte.tipo],
  );

  const mudar = (campo: keyof Recorte, valor: string) => {
    const novo = { ...recorte, [campo]: valor };
    /* Digitar data sozinha não ligava o período livre, e o recorte ficava
       preso no mês corrente ignorando o que a pessoa acabou de escrever. */
    if (campo === "de" || campo === "ate") novo.periodo = "livre";
    if (campo === "periodo" && valor !== "livre") {
      novo.de = "";
      novo.ate = "";
    }
    if (campo === "tipo" && valor !== "todos") {
      const cat =
        categorias.find((c) => c.id === novo.categoriaId) ??
        classificacoes.find((c) => `cls:${c.id}` === novo.categoriaId);
      if (cat && cat.tipo !== valor) novo.categoriaId = "todos";
    }
    aoMudar(novo);
  };

  return (
    <div className="cartao-vidro space-y-3.5 rounded-2xl p-5">
      {/* Linha 1: período, que é o filtro que todo mundo mexe primeiro. */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex flex-wrap gap-0.5 rounded-xl border border-borda bg-concha/70 p-1">
          {PERIODOS.map((p) => (
            <button
              key={p.v}
              type="button"
              onClick={() => mudar("periodo", p.v)}
              aria-pressed={recorte.periodo === p.v}
              className={cn(
                "foco-anel rounded-lg px-3 py-1.5 text-xs font-semibold transition-all",
                recorte.periodo === p.v
                  ? "bg-gradient-to-r from-mrg-500/25 to-mrg-500/10 text-acento-forte ring-1 ring-inset ring-mrg-400/35"
                  : "text-cinza hover:text-tinta",
              )}
            >
              {p.r}
            </button>
          ))}
        </div>

        {recorte.periodo === "livre" && (
          <div className="flex items-center gap-1.5">
            <input
              type="date"
              value={recorte.de}
              onChange={(e) => mudar("de", e.target.value)}
              aria-label="Data inicial"
              className="foco-anel h-9 rounded-sm border border-borda bg-concha px-2.5 text-xs text-tinta"
            />
            <span className="text-xs text-cinza">até</span>
            <input
              type="date"
              value={recorte.ate}
              onChange={(e) => mudar("ate", e.target.value)}
              aria-label="Data final"
              className="foco-anel h-9 rounded-sm border border-borda bg-concha px-2.5 text-xs text-tinta"
            />
          </div>
        )}

        {acao && <div className="ml-auto">{acao}</div>}
      </div>

      {/* Linha 2: os cortes que dependem do que se está procurando. */}
      <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-6">
        <label className="relative sm:col-span-2 xl:col-span-2">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-cinza-claro" />
          <input
            value={recorte.busca}
            onChange={(e) => mudar("busca", e.target.value)}
            placeholder="Buscar descrição ou cliente…"
            aria-label="Buscar lançamento"
            className="foco-anel h-9 w-full rounded-sm border border-borda bg-concha pl-9 pr-3 text-sm text-tinta placeholder:text-cinza-claro"
          />
        </label>

        <Selecao
          value={recorte.tipo}
          onChange={(e) => mudar("tipo", e.target.value)}
          aria-label="Tipo"
          className="h-9 text-xs"
        >
          {TIPOS.map((t) => (
            <option key={t.v} value={t.v}>
              {t.r}
            </option>
          ))}
        </Selecao>

        <Selecao
          value={recorte.status}
          onChange={(e) => mudar("status", e.target.value)}
          aria-label="Situação"
          className="h-9 text-xs"
        >
          {STATUS.map((s) => (
            <option key={s} value={s}>
              {s === "todos" ? "Qualquer situação" : STATUS_LANCAMENTO.rotulo(s)}
            </option>
          ))}
        </Selecao>

        <Selecao data-dado
          value={recorte.clienteId}
          onChange={(e) => mudar("clienteId", e.target.value)}
          aria-label="Cliente"
          className="h-9 text-xs"
        >
          <option value="todos">Todos os clientes</option>
          <option value="agencia">Sem cliente (agência)</option>
          {clientes.map((c) => (
            <option key={c.id} value={c.id}>
              {c.nome}
            </option>
          ))}
        </Selecao>

        <Selecao
          value={recorte.categoriaId}
          onChange={(e) => mudar("categoriaId", e.target.value)}
          aria-label="Categoria"
          className="h-9 text-xs"
        >
          <option value="todos">Todas as categorias</option>
          <option value="sem">Sem categoria</option>
          {grupos.map((g) => (
            <optgroup key={g.chave} label={g.rotulo} className="bg-carta text-tinta">
              {g.id && <option value={`cls:${g.id}`}>Tudo em {g.nome}</option>}
              {g.categorias.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nome}
                </option>
              ))}
            </optgroup>
          ))}
        </Selecao>
      </div>

      {/* Linha 3: o que quase ninguém mexe, mais o estado do recorte. */}
      <div className="flex flex-wrap items-center gap-2 pt-0.5">
        <Selecao
          value={recorte.forma}
          onChange={(e) => mudar("forma", e.target.value)}
          aria-label="Forma de pagamento"
          className="h-9 w-auto text-xs"
        >
          <option value="todos">Qualquer forma</option>
          {formas.map((f) => (
            <option key={f.valor} value={f.valor}>
              {f.rotulo}
            </option>
          ))}
        </Selecao>

        <Selecao
          value={recorte.conciliacao}
          onChange={(e) => mudar("conciliacao", e.target.value)}
          aria-label="Conciliação"
          className="h-9 w-auto text-xs"
        >
          <option value="todos">Conciliados ou não</option>
          <option value="nao">Pagos não conciliados</option>
          <option value="sim">Conciliados</option>
          {contas.map((c) => (
            <option key={c.id} value={`nao:${c.id}`}>
              Não conciliados · {c.nome}
            </option>
          ))}
        </Selecao>

        <div className="flex items-center gap-1.5">
          <input
            type="number"
            min={0}
            step="100"
            value={recorte.valorMin}
            onChange={(e) => mudar("valorMin", e.target.value)}
            placeholder="Mín R$"
            aria-label="Valor mínimo"
            className="foco-anel h-9 w-24 rounded-sm border border-borda bg-concha px-2.5 text-xs text-tinta placeholder:text-cinza-claro"
          />
          <span className="text-xs text-cinza-claro">–</span>
          <input
            type="number"
            min={0}
            step="100"
            value={recorte.valorMax}
            onChange={(e) => mudar("valorMax", e.target.value)}
            placeholder="Máx R$"
            aria-label="Valor máximo"
            className="foco-anel h-9 w-24 rounded-sm border border-borda bg-concha px-2.5 text-xs text-tinta placeholder:text-cinza-claro"
          />
        </div>

        <Selecao
          value={recorte.ordem}
          onChange={(e) => mudar("ordem", e.target.value)}
          aria-label="Ordenação"
          className="h-9 w-auto text-xs"
        >
          {ORDENS.map((o) => (
            <option key={o.v} value={o.v}>
              {o.r}
            </option>
          ))}
        </Selecao>

        <span className="text-xs text-cinza">
          {encontrados === 1 ? "1 lançamento" : `${encontrados.toLocaleString("pt-BR")} lançamentos`}
        </span>

        {ativos > 0 && (
          <button
            type="button"
            onClick={() => aoMudar(RECORTE_PADRAO)}
            className="foco-anel ml-auto inline-flex items-center gap-1.5 rounded-xl border border-borda-forte bg-nevoa/80 px-3 py-1.5 text-xs font-semibold text-grafite transition-colors hover:border-perigo/40 hover:bg-perigo/10 hover:text-perigo"
          >
            <X className="size-3.5" />
            Limpar {ativos} {ativos === 1 ? "filtro" : "filtros"}
          </button>
        )}
      </div>

      {/* Faixa de soma automática do resultado filtrado */}
      {resumoFiltro && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-mrg-400/25 bg-mrg-500/[0.07] px-4 py-3">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs">
            <span className="inline-flex items-center gap-1.5 font-semibold text-tinta">
              <span className="size-2 rounded-full bg-mrg-400 shadow-[0_0_8px_#5798ff]" />
              {encontrados === 1
                ? "1 resultado"
                : `${encontrados.toLocaleString("pt-BR")} resultados`}
            </span>

            {resumoFiltro.qtdReceitas > 0 && (
              <span className="text-grafite">
                Receitas ({resumoFiltro.qtdReceitas}):{" "}
                <strong className="font-display font-bold tabular-nums text-sucesso">
                  + {brl(resumoFiltro.receitas)}
                </strong>
              </span>
            )}

            {resumoFiltro.qtdDespesas > 0 && (
              <span className="text-grafite">
                Despesas ({resumoFiltro.qtdDespesas}):{" "}
                <strong className="font-display font-bold tabular-nums text-perigo">
                  − {brl(resumoFiltro.despesas)}
                </strong>
              </span>
            )}

            {encontrados > 1 && (
              <span className="text-cinza">
                Média:{" "}
                <strong className="font-semibold tabular-nums text-grafite">
                  {brl(resumoFiltro.totalBruto / encontrados)}
                </strong>
              </span>
            )}
          </div>

          <div className="flex items-center gap-2.5">
            <span className="text-[11px] font-bold tracking-wider text-cinza uppercase">
              {resumoFiltro.qtdReceitas > 0 && resumoFiltro.qtdDespesas > 0
                ? "Saldo filtrado"
                : "Soma do filtro"}
            </span>
            <span
              className={cn(
                "rounded-lg border px-3 py-1 font-display text-base font-extrabold tabular-nums",
                resumoFiltro.saldo >= 0
                  ? "border-sucesso/35 bg-sucesso/15 text-sucesso"
                  : "border-perigo/35 bg-perigo/15 text-perigo",
              )}
            >
              {brl(
                resumoFiltro.qtdReceitas > 0 && resumoFiltro.qtdDespesas > 0
                  ? resumoFiltro.saldo
                  : resumoFiltro.totalBruto,
              )}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
