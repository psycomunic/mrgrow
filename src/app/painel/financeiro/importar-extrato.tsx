"use client";

import { useMemo, useRef, useState } from "react";
import {
  Camera,
  Check,
  FileSpreadsheet,
  FileText,
  Loader2,
  Sparkles,
  Trash2,
  UploadCloud,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Sobreposicao } from "@/components/ui/sobreposicao";
import { Botao } from "@/components/ui/botao";
import { brl, cn } from "@/lib/utils";
import type { Lancamento } from "@/lib/financeiro";
import type { LancamentoExtraido } from "@/app/api/financeiro/importar-documento/route";
import { importarLancamentosEmLote, type ItemImportacao } from "./acoes";
import { buscarCorrespondencias } from "./acoes-contas";
import { lerValor } from "@/lib/valor";
import { DECIDIR, type Candidato, type SaldoConta } from "@/lib/conciliacao";
import { dataCurta } from "@/lib/utils";
import {
  aoEscolherCategoria,
  aoEscolherClassificacao,
  type Categoria,
  type Classificacao,
} from "@/lib/plano-contas";
import {
  OpcoesCategoria,
  SelecaoCategoria,
  SelecaoClassificacao,
  type PedidoCriar,
} from "./plano-contas";

type ItemEditavel = LancamentoExtraido & {
  _id: string;
  selecionado: boolean;
  /* Só da tela: o que se grava é a categoria, e a classificação vem dela. */
  classificacao_id: string | null;
  jaImportado: boolean;
  candidatos: Candidato[];
  /** id do lançamento, null para criar novo, ou DECIDIR. */
  vinculo: string | null;
};

type Conferencia = "parada" | "conferindo" | "pronta" | "falhou";

export function ModalImportarExtrato({
  clientes,
  categorias,
  classificacoes,
  contas,
  aoPedirConta,
  aoPedirCriar,
  aoFechar,
  aoImportar,
}: {
  clientes: { id: string; nome: string }[];
  categorias: Categoria[];
  classificacoes: Classificacao[];
  contas: SaldoConta[];
  aoPedirConta: (aoCriar: (id: string) => void) => void;
  aoPedirCriar: (p: PedidoCriar) => void;
  aoFechar: () => void;
  aoImportar: (novos: Lancamento[]) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [arrastando, setArrastando] = useState(false);
  const [analisando, setAnalisando] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [nomeArquivo, setNomeArquivo] = useState<string | null>(null);
  const [origemLeitura, setOrigemLeitura] = useState<"gemini" | "ofx" | null>(null);
  const [itens, setItens] = useState<ItemEditavel[]>([]);
  const [contaId, setContaId] = useState<string | null>(contas.length === 1 ? contas[0].id : null);
  const [saldoFinal, setSaldoFinal] = useState("");
  const [saldoEm, setSaldoEm] = useState("");
  const [conferencia, setConferencia] = useState<Conferencia>("parada");
  /* Trocar de conta no meio da consulta não pode aplicar a resposta velha. */
  const consulta = useRef(0);
  const [categoriaEmLote, setCategoriaEmLote] = useState("");

  /** Marca o que já entrou e sugere o que cada linha paga. */
  async function conferir(lista: ItemEditavel[], conta: string | null) {
    const vez = ++consulta.current;
    setConferencia("conferindo");
    setErro(null);
    try {
      const r = await buscarCorrespondencias(
        conta,
        lista
          .filter((i) => i.status === "pago")
          .map((i) => ({
            ref: i._id,
            tipo: i.tipo,
            valor: i.valor,
            data: i.pago_em ?? i.vencimento,
            descricao: i.descricao,
            chave: i.id_extrato,
          })),
      );
      if (vez !== consulta.current) return;
      if (!r.ok) {
        setConferencia("falhou");
        return setErro(r.erro ?? "Não foi possível conferir o que já existe.");
      }
      const ja = new Set(r.jaImportadas);
      const sugestoes = new Map(r.sugestoes);
      setItens((prev) =>
        prev.map((it) => {
          const s = sugestoes.get(it._id);
          const jaImportado = ja.has(it._id);
          return comVinculo(
            {
              ...it,
              jaImportado,
              selecionado: jaImportado ? false : it.jaImportado || it.selecionado,
              candidatos: s?.candidatos ?? [],
            },
            s?.escolha ?? null,
          );
        }),
      );
      setConferencia("pronta");
    } catch {
      if (vez !== consulta.current) return;
      setConferencia("falhou");
      setErro("Falha de rede ao conferir o que já existe. Tente de novo.");
    }
  }

  /** Vincular traz a categoria que o lançamento já tinha. */
  function comVinculo(it: ItemEditavel, vinculo: string | null): ItemEditavel {
    const cat = categorias.find(
      (c) => c.id === it.candidatos.find((x) => x.id === vinculo)?.categoria_id,
    );
    return cat
      ? { ...it, vinculo, categoria_id: cat.id, classificacao_id: cat.classificacao_id }
      : { ...it, vinculo };
  }

  function mudarConta(id: string | null) {
    setContaId(id);
    if (itens.length) conferir(itens, id);
  }

  async function processarArquivo(arquivo: File) {
    setErro(null);
    setAnalisando(true);
    setNomeArquivo(arquivo.name);
    try {
      const fd = new FormData();
      fd.append("arquivo", arquivo);

      const res = await fetch("/api/financeiro/importar-documento", {
        method: "POST",
        body: fd,
        credentials: "include",
      });
      const json = (await res.json()) as {
        ok?: boolean;
        erro?: string;
        origem?: "gemini" | "ofx";
        saldo?: { valor: number; em: string | null } | null;
        lancamentos?: LancamentoExtraido[];
      };

      if (!res.ok || !json.ok) {
        setErro(json.erro ?? "Não foi possível ler este documento.");
        setItens([]);
        return;
      }

      const lista = json.lancamentos ?? [];
      if (!lista.length) {
        setErro("Nenhum lançamento financeiro foi encontrado neste arquivo.");
        setItens([]);
        return;
      }

      setOrigemLeitura(json.origem ?? "gemini");
      const novos = lista.map(
        (l, idx): ItemEditavel => ({
          ...l,
          _id: `imp-${Date.now()}-${idx}`,
          selecionado: true,
          classificacao_id:
            categorias.find((c) => c.id === l.categoria_id)?.classificacao_id ?? null,
          jaImportado: false,
          candidatos: [],
          vinculo: null,
        }),
      );
      setItens(novos);
      setSaldoFinal(json.saldo ? json.saldo.valor.toFixed(2).replace(".", ",") : "");
      setSaldoEm(json.saldo?.em ?? novos.map((n) => n.vencimento).sort().at(-1) ?? "");
      void conferir(novos, contaId);
      toast.success(
        `${lista.length} ${lista.length === 1 ? "lançamento identificado" : "lançamentos identificados"}! Revise antes de salvar.`,
      );
    } catch {
      setErro("Falha de rede ao enviar o arquivo. Tente novamente.");
    } finally {
      setAnalisando(false);
    }
  }

  function atualizarItem<K extends keyof ItemEditavel>(id: string, campo: K, valor: ItemEditavel[K]) {
    setItens((prev) =>
      prev.map((it) => {
        if (it._id !== id) return it;
        const prox = { ...it, [campo]: valor };
        if (campo === "vencimento" && typeof valor === "string") {
          prox.competencia = `${valor.slice(0, 7)}-01`;
          if (prox.status === "pago") prox.pago_em = valor;
        }
        if (campo === "status") {
          prox.pago_em = valor === "pago" ? prox.vencimento : null;
        }
        /* Receita e despesa têm listas próprias: a categoria antiga não
           existe no outro tipo e seguiria gravada sem aparecer na tela. */
        if (campo === "tipo" && valor !== it.tipo) {
          prox.categoria_id = null;
          prox.classificacao_id = null;
        }
        /* A sugestão valia para os dados antigos. */
        if (campo === "tipo" || campo === "valor" || campo === "vencimento" || campo === "status") {
          prox.candidatos = [];
          prox.vinculo = null;
        }
        return prox;
      }),
    );
  }

  function marcar(id: string, m: Pick<ItemEditavel, "categoria_id" | "classificacao_id">) {
    setItens((prev) => prev.map((it) => (it._id === id ? { ...it, ...m } : it)));
  }

  function removerItem(id: string) {
    setItens((prev) => prev.filter((it) => it._id !== id));
  }

  const selecionados = useMemo(() => itens.filter((i) => i.selecionado), [itens]);

  const aDecidir = selecionados.filter((i) => i.vinculo === DECIDIR).length;
  const vinculados = selecionados.filter((i) => i.vinculo && i.vinculo !== DECIDIR).length;
  const jaImportados = itens.filter((i) => i.jaImportado).length;
  const emUso = useMemo(() => new Set(selecionados.map((i) => i.vinculo)), [selecionados]);

  /* Classificação sozinha não é gravada: avisa antes, em vez de sumir depois. */
  const semCategoria = selecionados.filter((i) => i.classificacao_id && !i.categoria_id).length;

  const catDoLote = categorias.find((c) => c.id === categoriaEmLote);
  const alvosDoLote = catDoLote ? selecionados.filter((i) => i.tipo === catDoLote.tipo).length : 0;

  function aplicarEmLote() {
    if (!catDoLote) return;
    setItens((prev) =>
      prev.map((it) =>
        it.selecionado && it.tipo === catDoLote.tipo
          ? { ...it, categoria_id: catDoLote.id, classificacao_id: catDoLote.classificacao_id }
          : it,
      ),
    );
    toast.success(
      `"${catDoLote.nome}" aplicada a ${alvosDoLote} ${alvosDoLote === 1 ? "linha" : "linhas"}.`,
    );
  }

  const totais = useMemo(() => {
    let receitas = 0;
    let despesas = 0;
    for (const it of selecionados) {
      if (it.tipo === "receita") receitas += it.valor;
      else despesas += it.valor;
    }
    return { receitas, despesas, saldo: receitas - despesas };
  }, [selecionados]);

  async function confirmarImportacao() {
    if (!selecionados.length || aDecidir || conferencia !== "pronta") return;
    const saldo = contaId && saldoFinal.trim() ? lerValor(saldoFinal) : null;
    if (saldo !== null && !Number.isFinite(saldo)) return setErro("Saldo final do extrato inválido.");
    setSalvando(true);
    setErro(null);
    try {
      const payload: ItemImportacao[] = selecionados.map((it) => ({
        descricao: it.descricao.trim() || "Lançamento importado",
        tipo: it.tipo,
        status: it.status,
        valor: Number(it.valor) || 0,
        valor_pago: it.status === "pago" ? Number(it.valor) || 0 : 0,
        vencimento: it.vencimento,
        competencia: it.competencia || `${it.vencimento.slice(0, 7)}-01`,
        pago_em: it.status === "pago" ? it.pago_em || it.vencimento : null,
        forma_pagamento: it.forma_pagamento || "",
        categoria_id: it.categoria_id || null,
        cliente_id: it.cliente_id || null,
        comprovante: null,
        observacoes: it.observacoes || "",
        id_extrato: it.id_extrato,
        lancamento_id: it.vinculo,
      }));

      const r = await importarLancamentosEmLote(payload, {
        conta_id: contaId,
        arquivo: nomeArquivo ?? "",
        saldo_final: saldo,
        saldo_em: saldoEm || null,
      });
      if (!r.ok) {
        setErro(r.erro ?? "Erro ao salvar lançamentos.");
        return;
      }

      const cliMap = new Map(clientes.map((c) => [c.id, c.nome]));
      const catMap = new Map(categorias.map((c) => [c.id, c.nome]));

      const novosLancamentos: Lancamento[] = selecionados.map((it, idx) => ({
        id: it.vinculo ?? `imp-local-${Date.now()}-${idx}`,
        conta_id: contaId,
        conciliado_em: contaId && it.status === "pago" ? new Date().toISOString() : null,
        pessoal_de: null,
        descricao: it.candidatos.find((c) => c.id === it.vinculo)?.descricao ?? it.descricao,
        cliente: it.cliente_id ? cliMap.get(it.cliente_id) ?? null : null,
        cliente_id: it.cliente_id,
        tipo: it.tipo,
        status: it.status,
        valor: it.valor,
        vencimento: it.vencimento,
        pago_em: it.status === "pago" ? it.pago_em || it.vencimento : null,
        observacoes: it.observacoes || null,
        competencia: it.competencia,
        valor_pago: it.status === "pago" ? it.valor : 0,
        forma_pagamento: it.forma_pagamento || null,
        categoria_id: it.categoria_id,
        categoria: it.categoria_id ? catMap.get(it.categoria_id) ?? null : null,
        comprovante: null,
        comprovante_nome: null,
      }));

      if (r.demo) aoImportar(novosLancamentos);
      toast.success(
        [
          `${r.criados ?? 0} ${r.criados === 1 ? "criado" : "criados"}`,
          `${r.vinculados ?? 0} ${r.vinculados === 1 ? "vinculado" : "vinculados"}`,
          ...(r.ignorados ? [`${r.ignorados} já ${r.ignorados === 1 ? "importado" : "importados"}`] : []),
        ].join(" · "),
      );
      aoFechar();
    } finally {
      setSalvando(false);
    }
  }

  return (
    <Sobreposicao
      className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-black/65 p-4 backdrop-blur-md"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !analisando && !salvando) aoFechar();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Importar extratos, PDFs e fotos com IA"
        className="cartao-vidro my-auto flex max-h-[90vh] w-full max-w-[88rem] flex-col overflow-hidden rounded-2xl"
      >
        {/* Cabeçalho */}
        <div className="flex items-center justify-between gap-3 border-b border-borda px-6 py-4">
          <div className="flex items-center gap-3">
            <span className="grid size-10 place-items-center rounded-xl border border-mrg-400/35 bg-mrg-500/15 text-acento-forte shadow-[0_0_20px_-4px_rgba(22,104,245,0.65)]">
              <Sparkles className="size-5" />
            </span>
            <div>
              <h2 className="font-display text-lg font-extrabold text-tinta">
                Importar Extrato, PDF ou Foto (IA)
              </h2>
              <p className="text-xs text-cinza">
                Envie extratos bancários (Asaas, Itaú, Nubank, Cora), PDFs, OFX, CSV ou foto de comprovantes/notas.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={aoFechar}
            disabled={analisando || salvando}
            aria-label="Fechar"
            className="rounded-lg p-1.5 text-cinza transition-colors hover:bg-nevoa hover:text-tinta"
          >
            <X className="size-5" />
          </button>
        </div>

        {/* Corpo */}
        <div className="flex-1 overflow-y-auto p-6">
          {erro && (
            <div className="mb-4 rounded-xl border border-perigo/35 bg-perigo/10 px-4 py-3 text-xs font-medium text-perigo">
              {erro}
            </div>
          )}

          {itens.length === 0 ? (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setArrastando(true);
              }}
              onDragLeave={() => setArrastando(false)}
              onDrop={(e) => {
                e.preventDefault();
                setArrastando(false);
                const arq = e.dataTransfer.files?.[0];
                if (arq) processarArquivo(arq);
              }}
              onClick={() => !analisando && inputRef.current?.click()}
              className={cn(
                "flex min-h-64 cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed p-8 text-center transition-all",
                arrastando
                  ? "border-mrg-400 bg-mrg-500/15"
                  : "border-borda-forte bg-concha/55 hover:border-mrg-400/60 hover:bg-mrg-500/[0.06]",
              )}
            >
              <input
                ref={inputRef}
                type="file"
                accept=".pdf,.ofx,.qfx,.csv,.txt,image/*"
                className="hidden"
                onChange={(e) => {
                  const arq = e.target.files?.[0];
                  if (arq) processarArquivo(arq);
                  e.target.value = "";
                }}
              />

              {analisando ? (
                <div className="flex flex-col items-center gap-3">
                  <span className="grid size-14 place-items-center rounded-2xl border border-mrg-400/40 bg-mrg-500/15 text-acento-forte">
                    <Loader2 className="size-7 animate-spin" />
                  </span>
                  <p className="font-display text-base font-bold text-tinta">
                    Lendo {nomeArquivo ?? "documento"} com Google Gemini…
                  </p>
                  <p className="max-w-md text-xs text-cinza">
                    Extraindo valores, datas, descrições e cruzando automaticamente com seus clientes e categorias.
                  </p>
                </div>
              ) : (
                <>
                  <span className="grid size-14 place-items-center rounded-2xl border border-mrg-400/30 bg-mrg-500/15 text-acento-forte">
                    <UploadCloud className="size-7" />
                  </span>
                  <p className="mt-4 font-display text-base font-bold text-tinta">
                    Arraste seu arquivo aqui ou clique para selecionar
                  </p>
                  <p className="mt-1 text-xs text-cinza">
                    Aceita até 15 MB · leitura automática de múltiplos lançamentos ou foto individual
                  </p>

                  <div className="mt-5 flex flex-wrap items-center justify-center gap-2 text-[11px] font-semibold text-grafite">
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-borda bg-nevoa/80 px-3 py-1">
                      <Camera className="size-3.5 text-acento-forte" />
                      Fotos (JPG, PNG, WEBP)
                    </span>
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-borda bg-nevoa/80 px-3 py-1">
                      <FileText className="size-3.5 text-perigo" />
                      Extratos & Notas (PDF)
                    </span>
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-borda bg-nevoa/80 px-3 py-1">
                      <FileSpreadsheet className="size-3.5 text-sucesso" />
                      Bancos (OFX, CSV)
                    </span>
                  </div>
                </>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              {/* Faixa resumo do lote */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-mrg-400/25 bg-mrg-500/[0.07] px-4 py-3 text-xs">
                <div className="flex flex-wrap items-center gap-4">
                  <span className="font-semibold text-tinta">
                    {nomeArquivo}{" "}
                    <span className="ml-1 rounded-md bg-nevoa px-1.5 py-0.5 text-[10px] font-bold text-acento-forte uppercase">
                      {origemLeitura === "ofx" ? "OFX nativo" : "Google Gemini IA"}
                    </span>
                  </span>
                  <span className="text-grafite">
                    Receitas: <strong className="text-sucesso tabular-nums">+ {brl(totais.receitas)}</strong>
                  </span>
                  <span className="text-grafite">
                    Despesas: <strong className="text-perigo tabular-nums">− {brl(totais.despesas)}</strong>
                  </span>
                  <span className="text-grafite">
                    Saldo:{" "}
                    <strong
                      className={cn(
                        "font-display font-bold tabular-nums",
                        totais.saldo >= 0 ? "text-sucesso" : "text-perigo",
                      )}
                    >
                      {brl(totais.saldo)}
                    </strong>
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    consulta.current++;
                    setConferencia("parada");
                    setItens([]);
                    setNomeArquivo(null);
                    setErro(null);
                  }}
                  className="text-xs font-semibold text-acento-forte hover:underline"
                >
                  Enviar outro arquivo
                </button>
              </div>

              {/* Conta e saldo: é o que permite conferir com o banco */}
              <div className="flex flex-wrap items-end gap-3 text-xs text-grafite">
                <label className="space-y-1">
                  <span className="block font-semibold">Conta do extrato</span>
                  <select
                    value={contaId ?? ""}
                    disabled={salvando}
                    onChange={(e) =>
                      e.target.value === "__criar__"
                        ? aoPedirConta(mudarConta)
                        : mudarConta(e.target.value || null)
                    }
                    className="foco-anel h-8 w-52 rounded-lg border border-borda bg-carta px-2 text-xs text-tinta"
                  >
                    <option value="">Sem conta</option>
                    {contas.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nome}
                      </option>
                    ))}
                    <option value="__criar__">+ Criar conta…</option>
                  </select>
                </label>
                {contaId ? (
                  <>
                    <label className="space-y-1">
                      <span className="block font-semibold">Saldo final no banco (R$)</span>
                      <input
                        inputMode="decimal"
                        value={saldoFinal}
                        onChange={(e) => setSaldoFinal(e.target.value)}
                        placeholder="Opcional"
                        className="foco-anel h-8 w-40 rounded-lg border border-borda bg-carta px-2 text-right text-xs font-bold text-tinta"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="block font-semibold">Saldo do dia</span>
                      <input
                        type="date"
                        value={saldoEm}
                        onChange={(e) => setSaldoEm(e.target.value)}
                        className="foco-anel h-8 rounded-lg border border-borda bg-carta px-2 text-xs text-tinta"
                      />
                    </label>
                  </>
                ) : (
                  <span className="pb-2 text-alerta">
                    Sem conta, o saldo não é conferido e o arquivo pode ser importado em dobro.
                  </span>
                )}
                <span className="pb-2">
                  {conferencia === "conferindo" && "Conferindo com o que já existe…"}
                  {conferencia === "falhou" && (
                    <button
                      type="button"
                      onClick={() => conferir(itens, contaId)}
                      className="foco-anel rounded font-semibold text-acento-forte hover:underline"
                    >
                      Conferir de novo
                    </button>
                  )}
                  {conferencia === "pronta" && (
                    <>
                      <strong>{vinculados}</strong> {vinculados === 1 ? "vinculada" : "vinculadas"} ·{" "}
                      <strong>{selecionados.length - vinculados - aDecidir}</strong> a criar
                      {jaImportados > 0 && (
                        <>
                          {" "}· <strong>{jaImportados}</strong> já {jaImportados === 1 ? "importada" : "importadas"}
                        </>
                      )}
                    </>
                  )}
                </span>
                {aDecidir > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      setItens((prev) =>
                        prev.map((it) =>
                          it.selecionado && it.vinculo === DECIDIR ? { ...it, vinculo: null } : it,
                        ),
                      )
                    }
                    className="foco-anel mb-2 rounded font-semibold text-acento-forte hover:underline"
                  >
                    Criar como {aDecidir === 1 ? "nova a linha" : `novas as ${aDecidir}`} a decidir
                  </button>
                )}
              </div>

              {/* Categoria para várias linhas de uma vez */}
              <div className="flex flex-wrap items-center gap-2 text-xs text-grafite">
                <label htmlFor="categoria-lote" className="font-semibold">
                  Aplicar categoria às linhas marcadas:
                </label>
                <select
                  id="categoria-lote"
                  value={catDoLote ? categoriaEmLote : ""}
                  onChange={(e) => setCategoriaEmLote(e.target.value)}
                  className="foco-anel h-8 w-60 rounded-lg border border-borda bg-carta px-2 text-xs text-tinta"
                >
                  <option value="">Escolha a categoria…</option>
                  <option disabled>── Despesas ──</option>
                  <OpcoesCategoria categorias={categorias} classificacoes={classificacoes} tipo="despesa" />
                  <option disabled>── Receitas ──</option>
                  <OpcoesCategoria categorias={categorias} classificacoes={classificacoes} tipo="receita" />
                </select>
                <Botao
                  type="button"
                  tamanho="sm"
                  variante="contorno"
                  onClick={aplicarEmLote}
                  disabled={!alvosDoLote}
                >
                  {catDoLote
                    ? `Aplicar a ${alvosDoLote} ${catDoLote.tipo}${alvosDoLote === 1 ? "" : "s"}`
                    : "Aplicar"}
                </Botao>
              </div>

              {/* Tabela editável de revisão */}
              <div className="overflow-x-auto rounded-xl border border-borda">
                <table className="w-full min-w-[1080px] table-fixed text-left text-xs">
                  <thead className="border-b border-borda bg-nevoa/90 text-[10.5px] font-bold text-cinza uppercase">
                    <tr>
                      <th className="w-11 px-3 py-2.5 text-center">
                        <input
                          type="checkbox"
                          checked={selecionados.length > 0 && selecionados.length === itens.length - jaImportados}
                          onChange={(e) =>
                            setItens((prev) =>
                              prev.map((it) => ({ ...it, selecionado: e.target.checked && !it.jaImportado })),
                            )
                          }
                          aria-label="Selecionar todos"
                        />
                      </th>
                      <th className="w-28 px-2 py-2.5">Tipo</th>
                      <th className="px-2 py-2.5">Descrição</th>
                      <th className="w-32 px-2 py-2.5">Data</th>
                      <th className="w-28 px-2 py-2.5">Valor (R$)</th>
                      <th className="w-28 px-2 py-2.5">Status</th>
                      <th className="w-44 px-2 py-2.5">Classificação</th>
                      <th className="w-44 px-2 py-2.5">Categoria</th>
                      <th className="w-11 px-2 py-2.5" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-borda/70">
                    {itens.map((it) => (
                      <tr
                        key={it._id}
                        className={cn(
                          "transition-colors",
                          it.selecionado ? "bg-concha/40" : "opacity-45",
                        )}
                      >
                        <td className="px-3 py-2 text-center">
                          <input
                            type="checkbox"
                            checked={it.selecionado}
                            disabled={it.jaImportado}
                            aria-label={`Importar ${it.descricao}`}
                            onChange={(e) =>
                              atualizarItem(it._id, "selecionado", e.target.checked)
                            }
                          />
                        </td>
                        <td className="px-2 py-2">
                          <select
                            value={it.tipo}
                            onChange={(e) =>
                              atualizarItem(it._id, "tipo", e.target.value as "receita" | "despesa")
                            }
                            className={cn(
                              "h-8 w-full rounded-lg border border-borda bg-carta px-2 text-xs font-semibold",
                              it.tipo === "receita" ? "text-sucesso" : "text-perigo",
                            )}
                          >
                            <option value="receita">Receita</option>
                            <option value="despesa">Despesa</option>
                          </select>
                        </td>
                        <td className="px-2 py-2">
                          <textarea
                            rows={2}
                            aria-label="Descrição"
                            title={it.descricao}
                            value={it.descricao}
                            maxLength={200}
                            onChange={(e) =>
                              atualizarItem(it._id, "descricao", e.target.value.replace(/\s*\n\s*/g, " "))
                            }
                            className="foco-anel block w-full resize-none rounded-lg border border-borda bg-carta px-2.5 py-1.5 text-xs leading-snug text-tinta"
                          />
                          {it.jaImportado && (
                            <strong className="mt-1 block text-[11px] text-cinza">Já importado</strong>
                          )}
                          {it.candidatos.length > 0 && (
                            <select
                              aria-label="Vincular a lançamento"
                              value={it.vinculo ?? ""}
                              onChange={(e) =>
                                setItens((prev) =>
                                  prev.map((x) =>
                                    x._id === it._id ? comVinculo(x, e.target.value || null) : x,
                                  ),
                                )
                              }
                              data-dado
                              className={cn(
                                "foco-anel mt-1 h-7 w-full rounded-lg border bg-carta px-2 text-[11px] font-semibold",
                                it.vinculo === DECIDIR
                                  ? "border-alerta text-alerta"
                                  : it.vinculo
                                    ? "border-sucesso/50 text-sucesso"
                                    : "border-borda text-grafite",
                              )}
                            >
                              {it.vinculo === DECIDIR && (
                                <option value={DECIDIR}>Já existe um parecido: escolha…</option>
                              )}
                              <option value="">Criar lançamento novo</option>
                              {it.candidatos.map((c) => (
                                <option key={c.id} value={c.id} disabled={c.id !== it.vinculo && emUso.has(c.id)}>
                                  {`Vincular: ${c.descricao}${c.cliente ? ` · ${c.cliente}` : ""} · ${c.status === "pago" ? "pago" : "vence"} ${dataCurta(c.pago_em ?? c.vencimento)}`}
                                </option>
                              ))}
                            </select>
                          )}
                          {it.cliente_id && !it.vinculo && (
                            <span className="mt-1 inline-flex max-w-full items-center gap-1 rounded-full bg-nevoa px-2 py-0.5 text-[11px] text-grafite">
                              <span className="truncate">
                                Cliente: {clientes.find((c) => c.id === it.cliente_id)?.nome ?? "reconhecido"}
                              </span>
                              <button
                                type="button"
                                onClick={() => atualizarItem(it._id, "cliente_id", null)}
                                aria-label="Desvincular cliente"
                                title="Desvincular cliente"
                                className="foco-anel rounded-full p-0.5 text-cinza hover:text-perigo"
                              >
                                <X className="size-3" />
                              </button>
                            </span>
                          )}
                        </td>
                        <td className="px-2 py-2">
                          <input
                            type="date"
                            value={it.vencimento}
                            onChange={(e) => atualizarItem(it._id, "vencimento", e.target.value)}
                            className="h-8 w-full rounded-lg border border-borda bg-carta px-2 text-xs text-tinta"
                          />
                        </td>
                        <td className="px-2 py-2">
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            value={it.valor}
                            onChange={(e) =>
                              atualizarItem(it._id, "valor", Math.max(0, Number(e.target.value) || 0))
                            }
                            className="h-8 w-full rounded-lg border border-borda bg-carta px-2 text-right font-bold tabular-nums text-tinta"
                          />
                        </td>
                        <td className="px-2 py-2">
                          <select
                            value={it.status}
                            onChange={(e) =>
                              atualizarItem(
                                it._id,
                                "status",
                                e.target.value as ItemEditavel["status"],
                              )
                            }
                            className="h-8 w-full rounded-lg border border-borda bg-carta px-2 text-xs text-tinta"
                          >
                            <option value="pago">Pago</option>
                            <option value="pendente">Pendente</option>
                            <option value="previsto">Previsto</option>
                            <option value="atrasado">Atrasado</option>
                          </select>
                        </td>
                        <td className="px-2 py-2">
                          <SelecaoClassificacao
                            valor={it.classificacao_id}
                            tipo={it.tipo}
                            classificacoes={classificacoes}
                            aoMudar={(id) => marcar(it._id, aoEscolherClassificacao(it, id, categorias))}
                            aoPedirCriar={() =>
                              aoPedirCriar({
                                alvo: "classificacao",
                                tipo: it.tipo,
                                aoCriar: (novo) =>
                                  marcar(it._id, { classificacao_id: novo.id, categoria_id: null }),
                              })
                            }
                          />
                        </td>
                        <td className="px-2 py-2">
                          <SelecaoCategoria
                            valor={it.categoria_id}
                            tipo={it.tipo}
                            classificacaoId={it.classificacao_id}
                            categorias={categorias}
                            classificacoes={classificacoes}
                            aoMudar={(id) => marcar(it._id, aoEscolherCategoria(it, id, categorias))}
                            aoPedirCriar={() =>
                              aoPedirCriar({
                                alvo: "categoria",
                                tipo: it.tipo,
                                classificacaoId: it.classificacao_id,
                                aoCriar: (nova) =>
                                  marcar(it._id, {
                                    classificacao_id: nova.classificacao_id,
                                    categoria_id: nova.id,
                                  }),
                              })
                            }
                            className={
                              it.selecionado && it.classificacao_id && !it.categoria_id
                                ? "border-alerta"
                                : undefined
                            }
                          />
                        </td>
                        <td className="px-2 py-2 text-center">
                          <button
                            type="button"
                            onClick={() => removerItem(it._id)}
                            title="Remover linha"
                            className="rounded-lg p-1 text-cinza hover:bg-perigo/15 hover:text-perigo"
                          >
                            <Trash2 className="size-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Rodapé */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-borda px-6 py-4">
          <span className="text-xs text-cinza">
            {itens.length > 0
              ? `${selecionados.length} de ${itens.length} selecionados para lançar`
              : "Dica: tire foto de notas/comprovantes Pix ou exporte o extrato PDF/OFX do Asaas."}
            {aDecidir > 0 && (
              <strong className="ml-2 font-semibold text-alerta">
                {aDecidir === 1 ? "Falta decidir 1 linha." : `Faltam decidir ${aDecidir} linhas.`}
              </strong>
            )}
            {semCategoria > 0 && (
              <strong className="ml-2 font-semibold text-alerta">
                {semCategoria === 1
                  ? "1 linha tem classificação, mas falta a categoria: a classificação não será salva."
                  : `${semCategoria} linhas têm classificação, mas falta a categoria: a classificação não será salva.`}
              </strong>
            )}
          </span>
          <div className="flex items-center gap-2">
            <Botao type="button" variante="contorno" tamanho="sm" onClick={aoFechar} disabled={salvando}>
              Cancelar
            </Botao>
            {itens.length > 0 && (
              <Botao
                type="button"
                tamanho="sm"
                onClick={confirmarImportacao}
                disabled={
                  salvando || !selecionados.length || aDecidir > 0 || conferencia !== "pronta"
                }
              >
                {salvando ? (
                  <>
                    <Loader2 className="size-4 animate-spin" />
                    Importando…
                  </>
                ) : (
                  <>
                    <Check className="size-4" />
                    Importar {selecionados.length}{" "}
                    {selecionados.length === 1 ? "lançamento" : "lançamentos"}
                  </>
                )}
              </Botao>
            )}
          </div>
        </div>
      </div>
    </Sobreposicao>
  );
}
