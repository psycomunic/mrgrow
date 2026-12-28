"use client";

import { useState } from "react";
import { FolderPlus, Loader2, Plus, Tag, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { Botao } from "@/components/ui/botao";
import { Campo, Entrada, Selecao } from "@/components/ui/campo";
import { Sobreposicao } from "@/components/ui/sobreposicao";
import { cn } from "@/lib/utils";
import { agrupar, type Categoria, type Classificacao } from "@/lib/plano-contas";
import {
  atualizarCategoria,
  criarCategoria,
  criarClassificacao,
  excluirCategoria,
  excluirClassificacao,
  renomearClassificacao,
  usoDaCategoria,
} from "./acoes-plano";

/** Valor da opção "+ Criar": nunca chega a ser gravado. */
const CRIAR = "__criar__";

const FUNDO =
  "fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-black/65 p-4 backdrop-blur-md";

/** O que está sendo criado, e já com o que a tela sabe sobre ele. */
export type PedidoCriar = {
  alvo: "classificacao" | "categoria";
  tipo: string;
  classificacaoId?: string | null;
  /** Recebe o item pronto, para a tela que pediu já deixá-lo escolhido. */
  aoCriar?: (item: { id: string; nome: string; classificacao_id: string | null }) => void;
};

/** Opções de categoria agrupadas por classificação, como no plano de contas. */
export function OpcoesCategoria({
  categorias,
  classificacoes,
  tipo,
}: {
  categorias: Categoria[];
  classificacoes: Classificacao[];
  tipo: string;
}) {
  return agrupar(categorias, classificacoes, tipo).map((g) => (
    <optgroup key={g.id ?? "soltas"} label={g.nome} className="bg-carta text-tinta">
      {g.categorias.map((c) => (
        <option key={c.id} value={c.id}>
          {c.nome}
        </option>
      ))}
    </optgroup>
  ));
}

export function SelecaoCategoria({
  valor,
  tipo,
  classificacaoId,
  categorias,
  classificacoes,
  aoMudar,
  aoPedirCriar,
  className,
  rotulo = "Categoria",
}: {
  valor: string | null;
  tipo: string;
  /** Quando escolhida, a lista mostra só as categorias dela. */
  classificacaoId?: string | null;
  categorias: Categoria[];
  classificacoes: Classificacao[];
  aoMudar: (id: string | null) => void;
  aoPedirCriar: () => void;
  className?: string;
  rotulo?: string;
}) {
  const lista = classificacaoId
    ? categorias.filter((c) => c.classificacao_id === classificacaoId)
    : categorias;
  return (
    <select
      aria-label={rotulo}
      value={valor ?? ""}
      onChange={(e) =>
        e.target.value === CRIAR ? aoPedirCriar() : aoMudar(e.target.value || null)
      }
      className={cn(
        "foco-anel h-8 w-full rounded-lg border border-borda bg-carta px-2 text-xs text-tinta",
        className,
      )}
    >
      <option value="">Sem categoria</option>
      <OpcoesCategoria categorias={lista} classificacoes={classificacoes} tipo={tipo} />
      <option value={CRIAR}>+ Criar categoria…</option>
    </select>
  );
}

export function SelecaoClassificacao({
  valor,
  tipo,
  classificacoes,
  aoMudar,
  aoPedirCriar,
  className,
}: {
  valor: string | null;
  tipo: string;
  classificacoes: Classificacao[];
  aoMudar: (id: string | null) => void;
  aoPedirCriar: () => void;
  className?: string;
}) {
  return (
    <select
      aria-label="Classificação"
      value={valor ?? ""}
      onChange={(e) =>
        e.target.value === CRIAR ? aoPedirCriar() : aoMudar(e.target.value || null)
      }
      className={cn(
        "foco-anel h-8 w-full rounded-lg border border-borda bg-carta px-2 text-xs text-tinta",
        className,
      )}
    >
      <option value="">Sem classificação</option>
      {classificacoes
        .filter((c) => c.tipo === tipo)
        .map((c) => (
          <option key={c.id} value={c.id}>
            {c.nome}
          </option>
        ))}
      <option value={CRIAR}>+ Criar classificação…</option>
    </select>
  );
}

/** Janela pequena de criação, aberta por cima da tela que pediu. */
export function DialogoCriar({
  pedido,
  classificacoes,
  aoFechar,
  aoCriarClassificacao,
  aoCriarCategoria,
}: {
  pedido: PedidoCriar;
  classificacoes: Classificacao[];
  aoFechar: () => void;
  aoCriarClassificacao: (c: Classificacao) => void;
  aoCriarCategoria: (c: Categoria) => void;
}) {
  const [nome, setNome] = useState("");
  const [classificacaoId, setClassificacaoId] = useState(pedido.classificacaoId ?? "");
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);
  const ehCategoria = pedido.alvo === "categoria";
  const palavra = ehCategoria ? "categoria" : "classificação";

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);
    setSalvando(true);
    try {
      if (ehCategoria) {
        const r = await criarCategoria({
          nome,
          tipo: pedido.tipo,
          classificacao_id: classificacaoId || null,
        });
        if (!r.ok || !r.item) return setErro(r.erro ?? "Não foi possível criar.");
        aoCriarCategoria(r.item);
        pedido.aoCriar?.(r.item);
      } else {
        const r = await criarClassificacao({ nome, tipo: pedido.tipo });
        if (!r.ok || !r.item) return setErro(r.erro ?? "Não foi possível criar.");
        aoCriarClassificacao(r.item);
        pedido.aoCriar?.({ ...r.item, classificacao_id: r.item.id });
      }
      toast.success(`"${nome.trim()}" criada.`);
      aoFechar();
    } catch {
      setErro("Falha de rede. Tente novamente.");
    } finally {
      setSalvando(false);
    }
  }

  return (
    <Sobreposicao
      className={FUNDO}
      /* Esc fecha só esta janela, e não a que está por baixo. */
      onKeyDown={(e) => {
        if (e.key !== "Escape") return;
        e.stopPropagation();
        aoFechar();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Nova ${palavra}`}
        className="my-auto w-full max-w-md rounded-xl bg-carta p-6 shadow-concha"
      >
        <h3 className="font-display text-base font-bold text-tinta">
          Nova {palavra} de {pedido.tipo}
        </h3>
        <form onSubmit={salvar} className="mt-4 space-y-4" noValidate>
          <Campo rotulo="Nome" erro={erro ?? undefined}>
            <Entrada
              autoFocus
              aria-label="Nome"
              maxLength={80}
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              placeholder={ehCategoria ? "Ex.: Salários" : "Ex.: Despesas com Pessoal"}
            />
          </Campo>
          {ehCategoria && (
            <Campo rotulo="Dentro da classificação">
              <Selecao
                aria-label="Dentro da classificação"
                value={classificacaoId}
                onChange={(e) => setClassificacaoId(e.target.value)}
              >
                <option value="">Sem classificação</option>
                {classificacoes
                  .filter((c) => c.tipo === pedido.tipo)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nome}
                    </option>
                  ))}
              </Selecao>
            </Campo>
          )}
          <div className="flex justify-end gap-2">
            <Botao type="button" variante="contorno" onClick={aoFechar} disabled={salvando}>
              Cancelar
            </Botao>
            <Botao type="submit" disabled={salvando}>
              {salvando ? "Criando…" : `Criar ${palavra}`}
            </Botao>
          </div>
        </form>
      </div>
    </Sobreposicao>
  );
}

/** Nome editável no lugar: grava ao sair do campo ou no Enter. */
function NomeEditavel({
  nome,
  rotulo,
  className,
  aoSalvar,
}: {
  nome: string;
  rotulo: string;
  className?: string;
  aoSalvar: (novo: string) => Promise<boolean>;
}) {
  const [texto, setTexto] = useState(nome);
  async function gravar() {
    const novo = texto.trim();
    if (novo === nome) return setTexto(nome);
    if (!(await aoSalvar(novo))) setTexto(nome);
  }
  return (
    <input
      aria-label={rotulo}
      value={texto}
      maxLength={80}
      onChange={(e) => setTexto(e.target.value)}
      onBlur={gravar}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
      }}
      className={cn(
        "foco-anel h-8 min-w-0 flex-1 rounded-lg border border-transparent bg-transparent px-2 text-tinta hover:border-borda focus:border-borda focus:bg-carta",
        className,
      )}
    />
  );
}

export type Exclusao =
  | { alvo: "classificacao"; item: Classificacao; categorias: number }
  | { alvo: "categoria"; item: Categoria; uso: number };

/** Conta quem usa a categoria antes de perguntar; `null` se não deu. */
export async function prepararExclusao(c: Categoria): Promise<Exclusao | null> {
  const r = await usoDaCategoria(c.id).catch(() => null);
  if (!r?.ok) {
    toast.error(r?.erro ?? "Não foi possível conferir o uso.");
    return null;
  }
  return { alvo: "categoria", item: c, uso: r.uso ?? 0 };
}

/** A pergunta de exclusão, igual no plano de contas e no lançamento. */
export function CaixaExclusao({
  exclusao,
  categorias,
  classificacoes,
  className,
  aoFechar,
  aoExcluirClassificacao,
  aoExcluirCategoria,
}: {
  exclusao: Exclusao;
  categorias: Categoria[];
  classificacoes: Classificacao[];
  className?: string;
  aoFechar: () => void;
  aoExcluirClassificacao: (id: string) => void;
  aoExcluirCategoria: (id: string, destino: string | null) => void;
}) {
  /* Começa vazio de propósito: com lançamentos em uso, o destino tem que
     ser escolhido, inclusive quando a escolha é deixar sem categoria. */
  const [destino, setDestino] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const { item } = exclusao;
  const emUso = exclusao.alvo === "categoria" && exclusao.uso > 0;

  async function confirmar() {
    setOcupado(true);
    try {
      if (exclusao.alvo === "classificacao") {
        const r = await excluirClassificacao(item.id);
        if (!r.ok) return toast.error(r.erro ?? "Não foi possível excluir.");
        aoExcluirClassificacao(item.id);
      } else {
        const escolhido = destino === "nenhuma" ? null : destino || undefined;
        const r = await excluirCategoria(item.id, item.tipo, escolhido);
        if (!r.ok) return toast.error(r.erro ?? "Não foi possível excluir.");
        aoExcluirCategoria(item.id, escolhido ?? null);
      }
      toast.success(`"${item.nome}" excluída.`);
      aoFechar();
    } catch {
      toast.error("Falha de rede. Tente novamente.");
    } finally {
      setOcupado(false);
    }
  }

  return (
    <div
      className={cn(
        "space-y-3 rounded-xl border border-perigo/35 bg-perigo/10 p-4 text-sm text-tinta",
        className,
      )}
    >
      <p>
        Excluir <strong>{item.nome}</strong>?{" "}
        {exclusao.alvo === "classificacao"
          ? exclusao.categorias > 0
            ? `${exclusao.categorias === 1 ? "A categoria dela continua" : `As ${exclusao.categorias} categorias dela continuam`} existindo, sem classificação. Nenhum lançamento muda.`
            : "Ela não tem categorias."
          : exclusao.uso > 0
            ? `${exclusao.uso === 1 ? "1 lançamento usa" : `${exclusao.uso} lançamentos usam`} esta categoria. Para onde ${exclusao.uso === 1 ? "ele vai" : "eles vão"}?`
            : "Nenhum lançamento usa esta categoria."}
      </p>
      {emUso && (
        <Selecao
          aria-label="Destino dos lançamentos"
          value={destino}
          onChange={(e) => setDestino(e.target.value)}
        >
          <option value="">Escolha o destino…</option>
          <option value="nenhuma">Deixar sem categoria</option>
          <OpcoesCategoria
            categorias={categorias.filter((c) => c.id !== item.id)}
            classificacoes={classificacoes}
            tipo={item.tipo}
          />
        </Selecao>
      )}
      <div className="flex justify-end gap-2">
        <Botao
          type="button"
          tamanho="sm"
          variante="contorno"
          autoFocus
          onClick={aoFechar}
          disabled={ocupado}
        >
          Cancelar
        </Botao>
        <Botao
          type="button"
          tamanho="sm"
          onClick={confirmar}
          disabled={ocupado || (emUso && !destino)}
        >
          {ocupado ? <Loader2 className="size-4 animate-spin" /> : <Trash2 className="size-4" />}
          Excluir
        </Botao>
      </div>
    </div>
  );
}

/** Onde o financeiro monta a própria lista de classificações e categorias. */
export function PlanoDeContas({
  categorias,
  classificacoes,
  aoFechar,
  aoPedirCriar,
  aoMudarClassificacao,
  aoMudarCategoria,
  aoExcluirClassificacao,
  aoExcluirCategoria,
}: {
  categorias: Categoria[];
  classificacoes: Classificacao[];
  aoFechar: () => void;
  aoPedirCriar: (p: PedidoCriar) => void;
  aoMudarClassificacao: (c: Classificacao) => void;
  aoMudarCategoria: (c: Categoria) => void;
  aoExcluirClassificacao: (id: string) => void;
  aoExcluirCategoria: (id: string, destino: string | null) => void;
}) {
  const [tipo, setTipo] = useState("despesa");
  const [exclusao, setExclusao] = useState<Exclusao | null>(null);
  const [ocupado, setOcupado] = useState(false);

  const grupos = agrupar(categorias, classificacoes, tipo, true);
  const opcoesClasse = classificacoes.filter((c) => c.tipo === tipo);

  async function salvarCategoria(c: Categoria) {
    const r = await atualizarCategoria(c);
    if (!r.ok) {
      toast.error(r.erro ?? "Não foi possível salvar.");
      return false;
    }
    aoMudarCategoria(c);
    return true;
  }

  async function salvarClassificacao(c: Classificacao) {
    const r = await renomearClassificacao(c.id, c.nome);
    if (!r.ok) {
      toast.error(r.erro ?? "Não foi possível renomear.");
      return false;
    }
    aoMudarClassificacao(c);
    return true;
  }

  async function pedirExclusao(c: Categoria) {
    setOcupado(true);
    const pedido = await prepararExclusao(c);
    setOcupado(false);
    if (pedido) setExclusao(pedido);
  }

  return (
    <Sobreposicao
      className={FUNDO}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) aoFechar();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Plano de contas"
        className="my-auto flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl bg-carta shadow-concha"
      >
        <div className="flex items-start justify-between gap-3 border-b border-borda px-6 py-4">
          <div>
            <h2 className="font-display text-lg font-bold text-tinta">Plano de contas</h2>
            <p className="text-xs text-cinza">
              As categorias ficam dentro das classificações. Clique em um nome para renomear.
            </p>
          </div>
          <button
            type="button"
            onClick={aoFechar}
            aria-label="Fechar"
            className="foco-anel rounded-full p-1.5 text-cinza hover:bg-nevoa hover:text-tinta"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4">
          <div className="inline-flex gap-1 rounded-xl border border-borda bg-concha/70 p-1">
            {[
              { v: "despesa", r: "Despesas" },
              { v: "receita", r: "Receitas" },
            ].map((t) => (
              <button
                key={t.v}
                type="button"
                aria-pressed={tipo === t.v}
                onClick={() => {
                  setTipo(t.v);
                  setExclusao(null);
                }}
                className={cn(
                  "foco-anel rounded-lg px-3 py-1.5 text-xs font-semibold",
                  tipo === t.v ? "bg-mrg-500/20 text-acento-forte" : "text-cinza hover:text-tinta",
                )}
              >
                {t.r}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            <Botao
              type="button"
              tamanho="sm"
              variante="contorno"
              onClick={() => aoPedirCriar({ alvo: "classificacao", tipo })}
            >
              <FolderPlus className="size-4" />
              Classificação
            </Botao>
            <Botao
              type="button"
              tamanho="sm"
              onClick={() => aoPedirCriar({ alvo: "categoria", tipo })}
            >
              <Plus className="size-4" />
              Categoria
            </Botao>
          </div>
        </div>

        {exclusao && (
          <CaixaExclusao
            key={exclusao.item.id}
            className="mx-6 mb-4"
            exclusao={exclusao}
            categorias={categorias}
            classificacoes={classificacoes}
            aoFechar={() => setExclusao(null)}
            aoExcluirClassificacao={aoExcluirClassificacao}
            aoExcluirCategoria={aoExcluirCategoria}
          />
        )}

        <div className="flex-1 space-y-4 overflow-y-auto px-6 pb-6">
          {!grupos.length && (
            <p className="rounded-xl border border-dashed border-borda-forte p-8 text-center text-sm text-cinza">
              Nada cadastrado ainda. Comece criando uma classificação.
            </p>
          )}
          {grupos.map((g) => (
            <section key={g.id ?? "soltas"} className="rounded-xl border border-borda">
              <div className="flex items-center gap-2 border-b border-borda bg-nevoa/80 px-3 py-2">
                {g.id ? (
                  <>
                    <NomeEditavel
                      key={g.nome}
                      nome={g.nome}
                      rotulo={`Nome da classificação ${g.nome}`}
                      className="text-sm font-bold"
                      aoSalvar={(nome) => salvarClassificacao({ id: g.id!, nome, tipo })}
                    />
                    <button
                      type="button"
                      onClick={() =>
                        aoPedirCriar({ alvo: "categoria", tipo, classificacaoId: g.id })
                      }
                      className="foco-anel inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-semibold text-acento-forte hover:bg-nevoa-2"
                    >
                      <Plus className="size-3.5" />
                      Categoria
                    </button>
                    <button
                      type="button"
                      aria-label={`Excluir classificação ${g.nome}`}
                      title="Excluir classificação"
                      onClick={() =>
                        setExclusao({
                          alvo: "classificacao",
                          item: { id: g.id!, nome: g.nome, tipo },
                          categorias: g.categorias.length,
                        })
                      }
                      className="foco-anel rounded-lg p-1.5 text-cinza hover:bg-perigo/15 hover:text-perigo"
                    >
                      <Trash2 className="size-4" />
                    </button>
                  </>
                ) : (
                  <span className="px-2 py-1.5 text-sm font-bold text-cinza">{g.nome}</span>
                )}
              </div>
              <ul className="divide-y divide-borda/60">
                {g.categorias.map((c) => (
                  <li key={c.id} className="flex items-center gap-2 px-3 py-1.5">
                    <Tag className="ml-2 size-3.5 shrink-0 text-cinza-claro" />
                    <NomeEditavel
                      key={c.nome}
                      nome={c.nome}
                      rotulo={`Nome da categoria ${c.nome}`}
                      className="text-sm"
                      aoSalvar={(nome) => salvarCategoria({ ...c, nome })}
                    />
                    <select
                      aria-label={`Classificação de ${c.nome}`}
                      value={g.id ?? ""}
                      onChange={(e) =>
                        salvarCategoria({ ...c, classificacao_id: e.target.value || null })
                      }
                      className="foco-anel h-8 w-36 rounded-lg border border-borda bg-carta px-2 text-xs text-tinta sm:w-52"
                    >
                      <option value="">Sem classificação</option>
                      {opcoesClasse.map((o) => (
                        <option key={o.id} value={o.id}>
                          {o.nome}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={ocupado}
                      aria-label={`Excluir categoria ${c.nome}`}
                      title="Excluir categoria"
                      onClick={() => pedirExclusao(c)}
                      className="foco-anel rounded-lg p-1.5 text-cinza hover:bg-perigo/15 hover:text-perigo"
                    >
                      <Trash2 className="size-4" />
                    </button>
                  </li>
                ))}
                {!g.categorias.length && (
                  <li className="px-5 py-3 text-xs text-cinza">Nenhuma categoria aqui ainda.</li>
                )}
              </ul>
            </section>
          ))}
        </div>
      </div>
    </Sobreposicao>
  );
}
