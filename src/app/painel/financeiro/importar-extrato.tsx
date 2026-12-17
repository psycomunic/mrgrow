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
import { importarLancamentosEmLote, type DadosLancamento } from "./acoes";
import type { Categoria } from "./lancamentos";

type ItemEditavel = LancamentoExtraido & {
  _id: string;
  selecionado: boolean;
};

export function ModalImportarExtrato({
  clientes,
  categorias,
  aoFechar,
  aoImportar,
}: {
  clientes: { id: string; nome: string }[];
  categorias: Categoria[];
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
      setItens(
        lista.map((l, idx) => ({
          ...l,
          _id: `imp-${Date.now()}-${idx}`,
          selecionado: true,
        })),
      );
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
        return prox;
      }),
    );
  }

  function removerItem(id: string) {
    setItens((prev) => prev.filter((it) => it._id !== id));
  }

  const selecionados = useMemo(() => itens.filter((i) => i.selecionado), [itens]);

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
    if (!selecionados.length) return;
    setSalvando(true);
    setErro(null);
    try {
      const payload: DadosLancamento[] = selecionados.map((it) => ({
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
      }));

      const r = await importarLancamentosEmLote(payload);
      if (!r.ok) {
        setErro(r.erro ?? "Erro ao salvar lançamentos.");
        return;
      }

      const cliMap = new Map(clientes.map((c) => [c.id, c.nome]));
      const catMap = new Map(categorias.map((c) => [c.id, c.nome]));

      const novosLancamentos: Lancamento[] = selecionados.map((it, idx) => ({
        id: r.ids?.[idx] ?? `imp-local-${Date.now()}-${idx}`,
        descricao: it.descricao,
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

      aoImportar(novosLancamentos);
      toast.success(
        `${novosLancamentos.length} ${novosLancamentos.length === 1 ? "lançamento importado" : "lançamentos importados"} no Financeiro!`,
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
        className="cartao-vidro my-auto flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl"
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
                    setItens([]);
                    setNomeArquivo(null);
                    setErro(null);
                  }}
                  className="text-xs font-semibold text-acento-forte hover:underline"
                >
                  Enviar outro arquivo
                </button>
              </div>

              {/* Tabela editável de revisão */}
              <div className="overflow-x-auto rounded-xl border border-borda">
                <table className="w-full min-w-[820px] text-left text-xs">
                  <thead className="border-b border-borda bg-nevoa/90 text-[10.5px] font-bold text-cinza uppercase">
                    <tr>
                      <th className="w-9 px-3 py-2.5 text-center">
                        <input
                          type="checkbox"
                          checked={selecionados.length === itens.length && itens.length > 0}
                          onChange={(e) =>
                            setItens((prev) =>
                              prev.map((it) => ({ ...it, selecionado: e.target.checked })),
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
                      <th className="w-40 px-2 py-2.5">Cliente</th>
                      <th className="w-40 px-2 py-2.5">Categoria</th>
                      <th className="w-9 px-2 py-2.5" />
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
                          <input
                            value={it.descricao}
                            onChange={(e) => atualizarItem(it._id, "descricao", e.target.value)}
                            className="h-8 w-full rounded-lg border border-borda bg-carta px-2.5 text-xs text-tinta"
                          />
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
                          <select
                            value={it.cliente_id ?? ""}
                            onChange={(e) =>
                              atualizarItem(it._id, "cliente_id", e.target.value || null)
                            }
                            className="h-8 w-full rounded-lg border border-borda bg-carta px-2 text-xs text-tinta"
                          >
                            <option value="">Sem cliente</option>
                            {clientes.map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.nome}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-2 py-2">
                          <select
                            value={it.categoria_id ?? ""}
                            onChange={(e) =>
                              atualizarItem(it._id, "categoria_id", e.target.value || null)
                            }
                            className="h-8 w-full rounded-lg border border-borda bg-carta px-2 text-xs text-tinta"
                          >
                            <option value="">Sem categoria</option>
                            {categorias
                              .filter((c) => c.tipo === it.tipo)
                              .map((c) => (
                                <option key={c.id} value={c.id}>
                                  {c.nome}
                                </option>
                              ))}
                          </select>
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
                disabled={salvando || selecionados.length === 0}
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
