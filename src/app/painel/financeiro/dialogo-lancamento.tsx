"use client";

import { useEffect, useRef, useState } from "react";
import { Plus, TrendingDown, TrendingUp, X } from "lucide-react";
import { toast } from "sonner";
import { Botao } from "@/components/ui/botao";
import { AreaTexto, Campo, Entrada, Selecao } from "@/components/ui/campo";
import { CampoReais } from "@/components/ui/campo-reais";
import { ListaEscolha } from "@/components/ui/lista-escolha";
import { Sobreposicao } from "@/components/ui/sobreposicao";
import { EnvioArquivo, type ArquivoAnexado } from "@/components/painel/envio-arquivo";
import type { SaldoConta } from "@/lib/conciliacao";
import type { Lancamento } from "@/lib/financeiro";
import { opcoesDeForma, type FormaPagamento } from "@/lib/formas-pagamento";
import {
  agrupar,
  aoEscolherCategoria,
  aoEscolherClassificacao,
  type Categoria,
  type Classificacao,
} from "@/lib/plano-contas";
import { STATUS_LANCAMENTO } from "@/lib/rotulos";
import { hoje } from "@/lib/tempo";
import { cn } from "@/lib/utils";
import { escreverValor } from "@/lib/valor";
import { atualizarLancamento, criarLancamento, type DadosLancamento } from "./acoes";
import { criarClientePeloNome, criarForma, excluirForma, renomearForma } from "./acoes-listas";
import {
  atualizarCategoria,
  criarCategoria,
  criarClassificacao,
  renomearClassificacao,
} from "./acoes-plano";
import { CaixaExclusao, prepararExclusao, type Exclusao } from "./plano-contas";

const NAO_DEU = "Não foi possível salvar.";
const STATUS = ["pendente", "previsto", "pago", "atrasado", "cancelado"];
const primeiroDia = (iso: string) => iso.slice(0, 8) + "01";

function vazio(): DadosLancamento {
  return {
    descricao: "",
    tipo: "receita",
    status: "pendente",
    valor: 0,
    valor_pago: 0,
    vencimento: hoje(),
    competencia: primeiroDia(hoje()),
    pago_em: null,
    forma_pagamento: "",
    categoria_id: null,
    cliente_id: null,
    conta_id: null,
    comprovante: null,
    observacoes: "",
  };
}

function doLancamento(l: Lancamento): DadosLancamento {
  return {
    descricao: l.descricao,
    tipo: l.tipo,
    status: l.status,
    valor: l.valor,
    valor_pago: l.valor_pago,
    vencimento: l.vencimento,
    competencia: l.competencia,
    pago_em: l.pago_em,
    forma_pagamento: l.forma_pagamento ?? "",
    categoria_id: l.categoria_id,
    cliente_id: l.cliente_id,
    conta_id: l.conta_id,
    comprovante: l.comprovante,
    observacoes: l.observacoes ?? "",
  };
}

function Bloco({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <section aria-label={titulo} className="space-y-4 border-t border-borda pt-5">
      <h3 className="text-xs font-bold tracking-wide text-cinza uppercase">{titulo}</h3>
      {children}
    </section>
  );
}

export function DialogoLancamento({
  lancamento,
  clientes,
  categorias,
  classificacoes,
  contas,
  formas,
  formasUsadas,
  aoMudarClassificacao,
  aoMudarCategoria,
  aoExcluirClassificacao,
  aoExcluirCategoria,
  aoCriarCliente,
  aoMudarForma,
  aoExcluirForma,
  aoPedirConta,
  aoFechar,
  aoSalvar,
}: {
  lancamento?: Lancamento;
  clientes: { id: string; nome: string }[];
  categorias: Categoria[];
  classificacoes: Classificacao[];
  contas: SaldoConta[];
  formas: FormaPagamento[];
  formasUsadas: (string | null)[];
  aoMudarClassificacao: (c: Classificacao) => void;
  aoMudarCategoria: (c: Categoria) => void;
  aoExcluirClassificacao: (id: string) => void;
  aoExcluirCategoria: (id: string, destino: string | null) => void;
  aoCriarCliente: (c: { id: string; nome: string }) => void;
  aoMudarForma: (f: FormaPagamento) => void;
  aoExcluirForma: (id: string) => void;
  aoPedirConta: (nome: string, aoCriar: (id: string) => void) => void;
  aoFechar: () => void;
  aoSalvar: (l: Lancamento) => void;
}) {
  const [d, setD] = useState<DadosLancamento>(() =>
    lancamento ? doLancamento(lancamento) : vazio(),
  );
  const mudar = (parte: Partial<DadosLancamento>) => setD((x) => ({ ...x, ...parte }));
  /* O anexo é estado à parte: o arquivo já subiu, e o que entra em
     `d.comprovante` é só o caminho. Guardar o objeto aqui é o que permite
     mostrar nome e tamanho sem ir ao banco. */
  const [anexo, setAnexo] = useState<ArquivoAnexado | null>(
    lancamento?.comprovante
      ? {
          id: null,
          nome: lancamento.comprovante_nome ?? "Comprovante",
          caminho: lancamento.comprovante,
          mime: "",
          tamanho: 0,
          url: null,
        }
      : null,
  );
  const [classificacaoId, setClassificacaoId] = useState<string | null>(
    () => categorias.find((c) => c.id === lancamento?.categoria_id)?.classificacao_id ?? null,
  );
  const [exclusao, setExclusao] = useState<Exclusao | null>(null);
  const [formaSaindo, setFormaSaindo] = useState<FormaPagamento | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  /* Muda a cada "lançar outro": remonta os campos que guardam texto. */
  const [rodada, setRodada] = useState(0);
  const descricao = useRef<HTMLInputElement>(null);

  const marcacao = {
    tipo: d.tipo,
    classificacao_id: classificacaoId,
    categoria_id: d.categoria_id,
  };
  const marcar = (m: { classificacao_id: string | null; categoria_id: string | null }) => {
    setClassificacaoId(m.classificacao_id);
    mudar({ categoria_id: m.categoria_id });
  };

  useEffect(() => {
    const aoTeclar = (e: KeyboardEvent) => {
      if (e.key === "Escape") aoFechar();
    };
    document.addEventListener("keydown", aoTeclar);
    return () => document.removeEventListener("keydown", aoTeclar);
  }, [aoFechar]);

  useEffect(() => descricao.current?.focus(), [rodada]);

  async function salvar(continuar: boolean) {
    if (enviando) return;
    setErro(null);
    setEnviando(true);
    try {
      const r = lancamento
        ? await atualizarLancamento(lancamento.id, d)
        : await criarLancamento(d);
      if (!r.ok) return setErro(r.erro ?? NAO_DEU);

      const pago = d.status === "pago";
      aoSalvar({
        id: lancamento?.id ?? `local-${Date.now()}`,
        descricao: d.descricao,
        cliente:
          clientes.find((c) => c.id === d.cliente_id)?.nome ??
          (d.cliente_id ? (lancamento?.cliente ?? null) : null),
        cliente_id: d.cliente_id,
        tipo: d.tipo,
        status: d.status,
        valor: d.valor,
        vencimento: d.vencimento,
        pago_em: pago ? d.pago_em : null,
        observacoes: d.observacoes || null,
        competencia: d.competencia,
        valor_pago: pago ? d.valor_pago || d.valor : 0,
        forma_pagamento: d.forma_pagamento || null,
        categoria_id: d.categoria_id,
        categoria: categorias.find((c) => c.id === d.categoria_id)?.nome ?? null,
        conta_id: d.conta_id,
        conciliado_em: lancamento?.conciliado_em ?? null,
        pessoal_de: lancamento?.pessoal_de ?? null,
        comprovante: d.comprovante,
        comprovante_nome: anexo?.nome ?? null,
      });
      toast.success(
        r.demo ? "Lançamento salvo (não persistido: demonstração)." : "Lançamento salvo.",
      );
      if (!continuar) return aoFechar();

      /* Quem lança em sequência repete datas, conta e forma; o que muda é
         a descrição, o valor e o cliente. */
      setD((x) => ({
        ...vazio(),
        tipo: x.tipo,
        status: x.status,
        vencimento: x.vencimento,
        competencia: x.competencia,
        pago_em: x.pago_em,
        forma_pagamento: x.forma_pagamento,
        conta_id: x.conta_id,
      }));
      setClassificacaoId(null);
      setAnexo(null);
      setRodada((n) => n + 1);
    } catch {
      setErro("Falha de rede. Tente novamente.");
    } finally {
      setEnviando(false);
    }
  }

  const classesDoTipo = classificacoes.filter((c) => c.tipo === d.tipo);
  const categoriasVisiveis = classificacaoId
    ? categorias.filter((c) => c.classificacao_id === classificacaoId)
    : categorias;
  const todasFormas = opcoesDeForma(formas, [...formasUsadas, d.forma_pagamento]);
  const itensConta = contas.map((c) => ({ valor: c.id, rotulo: c.nome }));
  /* Arquivada não vem na lista, mas o lançamento antigo continua nela. */
  if (d.conta_id && !contas.some((c) => c.id === d.conta_id)) {
    itensConta.push({ valor: d.conta_id, rotulo: "Conta arquivada" });
  }
  const titulo = lancamento ? "Editar lançamento" : "Novo lançamento";

  return (
    <>
      <Sobreposicao
        className="fixed inset-0 z-50 grid place-items-center bg-black/65 backdrop-blur-sm sm:p-4"
        onMouseDown={(e) => {
          if (e.target === e.currentTarget) aoFechar();
        }}
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-label={titulo}
          className="flex h-dvh w-full flex-col overflow-hidden bg-carta shadow-concha sm:h-auto sm:max-h-[92dvh] sm:max-w-2xl sm:rounded-xl"
        >
          <div className="flex items-center justify-between border-b border-borda px-5 py-4 sm:px-6">
            <h2 className="font-display text-lg font-bold text-tinta">{titulo}</h2>
            <button
              type="button"
              onClick={aoFechar}
              aria-label="Fechar"
              className="foco-anel rounded-full p-1.5 text-cinza transition-colors hover:bg-nevoa hover:text-tinta"
            >
              <X className="size-4" />
            </button>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              salvar(false);
            }}
            className="flex min-h-0 flex-1 flex-col"
            noValidate
          >
            <div key={rodada} className="min-h-0 flex-1 space-y-5 overflow-y-auto p-5 sm:p-6">
              <section aria-label="Essencial" className="space-y-4">
                <div role="group" aria-label="Tipo" className="grid grid-cols-2 gap-1 rounded-xl border border-borda bg-nevoa p-1">
                  {[
                    { v: "receita", r: "Receita", Icone: TrendingUp, cor: "text-sucesso" },
                    { v: "despesa", r: "Despesa", Icone: TrendingDown, cor: "text-perigo" },
                  ].map(({ v, r, Icone, cor }) => (
                    <button
                      key={v}
                      type="button"
                      aria-pressed={d.tipo === v}
                      onClick={() => {
                        if (d.tipo === v) return;
                        /* Cada tipo tem a sua lista: a categoria antiga não serve. */
                        setClassificacaoId(null);
                        mudar({ tipo: v, categoria_id: null });
                      }}
                      className={cn(
                        "foco-anel flex h-10 items-center justify-center gap-2 rounded-lg text-sm font-semibold transition-colors",
                        d.tipo === v
                          ? cn("bg-carta shadow-card ring-1 ring-borda-forte", cor)
                          : "text-cinza hover:text-tinta",
                      )}
                    >
                      <Icone className="size-4" />
                      {r}
                    </button>
                  ))}
                </div>

                <Campo rotulo="Descrição">
                  <Entrada
                    ref={descricao}
                    aria-label="Descrição"
                    maxLength={200}
                    value={d.descricao}
                    onChange={(e) => mudar({ descricao: e.target.value })}
                    placeholder={
                      d.tipo === "receita" ? "Ex.: Fee mensal · Vitrine Prime" : "Ex.: Aluguel do escritório"
                    }
                  />
                </Campo>

                <CampoReais
                  grande
                  rotulo="Valor"
                  valor={d.valor}
                  aoMudar={(valor) => mudar({ valor })}
                />

                <div className="grid gap-4 sm:grid-cols-2">
                  <Campo rotulo="Vencimento">
                    <Entrada
                      type="date"
                      aria-label="Vencimento"
                      value={d.vencimento}
                      onChange={(e) => {
                        const vencimento = e.target.value;
                        /* A competência acompanha enquanto ninguém a mudou. */
                        const segue =
                          !lancamento && !!vencimento && d.competencia === primeiroDia(d.vencimento);
                        mudar({ vencimento, ...(segue && { competencia: primeiroDia(vencimento) }) });
                      }}
                    />
                  </Campo>
                  <Campo rotulo="Status">
                    <Selecao
                      aria-label="Status"
                      value={d.status}
                      onChange={(e) =>
                        mudar({
                          status: e.target.value,
                          ...(e.target.value === "pago" && !d.pago_em && { pago_em: hoje() }),
                        })
                      }
                    >
                      {STATUS.map((s) => (
                        <option key={s} value={s}>
                          {STATUS_LANCAMENTO.rotulo(s)}
                        </option>
                      ))}
                    </Selecao>
                  </Campo>
                </div>

                {/* Só quando está pago: perguntar quando e quanto entrou num
                    lançamento pendente não faz sentido e só ocupa a tela. */}
                {d.status === "pago" && (
                  <div className="grid gap-4 rounded-md border border-borda p-4 sm:grid-cols-2">
                    <Campo rotulo="Pago em">
                      <Entrada
                        type="date"
                        aria-label="Pago em"
                        value={d.pago_em ?? ""}
                        onChange={(e) => mudar({ pago_em: e.target.value || null })}
                      />
                    </Campo>
                    <CampoReais
                      rotulo="Valor pago"
                      dica="Em branco, vale o total"
                      valor={d.valor_pago}
                      aoMudar={(valor_pago) => mudar({ valor_pago })}
                      placeholder={escreverValor(d.valor)}
                    />
                  </div>
                )}
              </section>

              <Bloco titulo="Classificação">
                <div className="grid gap-4 sm:grid-cols-2">
                  <Campo rotulo="Classificação">
                    <ListaEscolha
                      rotulo="Classificação"
                      vazio="Sem classificação"
                      nova="Nova classificação"
                      valor={classificacaoId}
                      grupos={[
                        {
                          chave: "todas",
                          itens: classesDoTipo.map((c) => ({ valor: c.id, rotulo: c.nome })),
                        },
                      ]}
                      aoMudar={(id) => marcar(aoEscolherClassificacao(marcacao, id, categorias))}
                      aoCriar={async (nome) => {
                        const r = await criarClassificacao({ nome, tipo: d.tipo });
                        if (!r.ok || !r.item) return r.erro ?? NAO_DEU;
                        aoMudarClassificacao(r.item);
                        marcar({ classificacao_id: r.item.id, categoria_id: null });
                        return null;
                      }}
                      aoRenomear={async (id, nome) => {
                        const r = await renomearClassificacao(id, nome);
                        if (!r.ok) return r.erro ?? NAO_DEU;
                        aoMudarClassificacao({ id, nome, tipo: d.tipo });
                        return null;
                      }}
                      aoExcluir={(i) => {
                        const item = classificacoes.find((c) => c.id === i.valor);
                        if (!item) return;
                        setExclusao({
                          alvo: "classificacao",
                          item,
                          categorias: categorias.filter((c) => c.classificacao_id === item.id).length,
                        });
                      }}
                    />
                  </Campo>
                  <Campo
                    rotulo="Categoria"
                    dica={
                      classificacaoId && !d.categoria_id
                        ? "Escolha a categoria: sem ela, a classificação não é salva."
                        : undefined
                    }
                  >
                    <ListaEscolha
                      rotulo="Categoria"
                      vazio="Sem categoria"
                      nova="Nova categoria"
                      valor={d.categoria_id}
                      grupos={agrupar(categoriasVisiveis, classificacoes, d.tipo).map((g) => ({
                        chave: g.id ?? "soltas",
                        titulo: g.nome,
                        itens: g.categorias.map((c) => ({ valor: c.id, rotulo: c.nome })),
                      }))}
                      aoMudar={(id) => marcar(aoEscolherCategoria(marcacao, id, categorias))}
                      aoCriar={async (nome) => {
                        const r = await criarCategoria({
                          nome,
                          tipo: d.tipo,
                          classificacao_id: classificacaoId,
                        });
                        if (!r.ok || !r.item) return r.erro ?? NAO_DEU;
                        aoMudarCategoria(r.item);
                        marcar({ classificacao_id: r.item.classificacao_id, categoria_id: r.item.id });
                        return null;
                      }}
                      aoRenomear={async (id, nome) => {
                        const atual = categorias.find((c) => c.id === id);
                        if (!atual) return "Categoria não encontrada.";
                        const r = await atualizarCategoria({ ...atual, nome });
                        if (!r.ok) return r.erro ?? NAO_DEU;
                        aoMudarCategoria({ ...atual, nome });
                        return null;
                      }}
                      aoExcluir={async (i) => {
                        const item = categorias.find((c) => c.id === i.valor);
                        const pedido = item && (await prepararExclusao(item));
                        if (pedido) setExclusao(pedido);
                      }}
                    />
                  </Campo>
                  <Campo rotulo="Cliente">
                    <div data-dado>
                    <ListaEscolha
                      rotulo="Cliente"
                      vazio="Sem cliente"
                      nova="Novo cliente"
                      valor={d.cliente_id}
                      grupos={[
                        { chave: "todos", itens: clientes.map((c) => ({ valor: c.id, rotulo: c.nome })) },
                      ]}
                      aoMudar={(cliente_id) => mudar({ cliente_id })}
                      aoCriar={async (nome) => {
                        const r = await criarClientePeloNome(nome);
                        if (!r.ok || !r.item) return r.erro ?? NAO_DEU;
                        aoCriarCliente(r.item);
                        mudar({ cliente_id: r.item.id });
                        toast.success(`Cliente "${r.item.nome}" criado.`);
                        return null;
                      }}
                    />
                    </div>
                  </Campo>
                  <Campo rotulo="Conta">
                    <ListaEscolha
                      rotulo="Conta"
                      vazio="Sem conta"
                      nova="Nova conta"
                      valor={d.conta_id}
                      grupos={[{ chave: "todas", itens: itensConta }]}
                      aoMudar={(conta_id) => mudar({ conta_id })}
                      /* A conta precisa do saldo inicial: quem cria é a janela dela. */
                      aoCriar={async (nome) => {
                        aoPedirConta(nome, (conta_id) => mudar({ conta_id }));
                        return null;
                      }}
                    />
                  </Campo>
                </div>
              </Bloco>

              <Bloco titulo="Detalhes">
                <div className="grid gap-4 sm:grid-cols-2">
                  <Campo rotulo="Forma de pagamento">
                    <ListaEscolha
                      rotulo="Forma de pagamento"
                      vazio="Não informada"
                      nova="Nova forma de pagamento"
                      valor={d.forma_pagamento || null}
                      grupos={[
                        {
                          chave: "todas",
                          itens: todasFormas.map((f) => ({
                            valor: f.valor,
                            rotulo: f.rotulo,
                            fixo: !f.id,
                          })),
                        },
                      ]}
                      aoMudar={(v) => mudar({ forma_pagamento: v ?? "" })}
                      aoCriar={async (nome) => {
                        const r = await criarForma(nome);
                        if (!r.ok || !r.item) return r.erro ?? NAO_DEU;
                        aoMudarForma(r.item);
                        mudar({ forma_pagamento: r.item.nome });
                        return null;
                      }}
                      aoRenomear={async (antigo, nome) => {
                        const forma = formas.find((f) => f.nome === antigo);
                        if (!forma) return "Forma de pagamento não encontrada.";
                        const r = await renomearForma(forma.id, nome);
                        if (!r.ok) return r.erro ?? NAO_DEU;
                        aoMudarForma({ id: forma.id, nome });
                        if (d.forma_pagamento === antigo) mudar({ forma_pagamento: nome });
                        return null;
                      }}
                      aoExcluir={(i) => setFormaSaindo(formas.find((f) => f.nome === i.valor) ?? null)}
                    />
                  </Campo>
                  {/* Competência decide a que mês o valor pertence no resultado;
                      vencimento decide quando o dinheiro entra no caixa. */}
                  <Campo rotulo="Competência" dica="Mês a que o valor se refere">
                    <Entrada
                      type="date"
                      aria-label="Competência"
                      value={d.competencia}
                      onChange={(e) => mudar({ competencia: e.target.value })}
                    />
                  </Campo>
                </div>

                <EnvioArquivo
                  valor={anexo}
                  aoMudar={(a) => {
                    setAnexo(a);
                    mudar({ comprovante: a?.caminho ?? null });
                  }}
                  escopo="financeiro"
                  recurso="financeiro"
                  clienteId={d.cliente_id}
                  rotulo="Comprovante"
                  dica="PDF ou imagem do comprovante, nota ou recibo — até 25 MB."
                />

                <Campo rotulo="Observações">
                  <AreaTexto
                    aria-label="Observações"
                    className="min-h-20"
                    value={d.observacoes}
                    onChange={(e) => mudar({ observacoes: e.target.value })}
                  />
                </Campo>
              </Bloco>
            </div>

            {/* Fora da rolagem: salvar fica sempre à mão. */}
            <div className="space-y-2 border-t border-borda px-5 py-3.5 sm:px-6">
              {erro && (
                <p role="alert" className="text-sm font-medium text-perigo">
                  {erro}
                </p>
              )}
              <div className="flex flex-wrap items-center justify-end gap-2">
                <Botao
                  type="button"
                  variante="contorno"
                  onClick={aoFechar}
                  className="max-sm:hidden"
                >
                  Cancelar
                </Botao>
                {!lancamento && (
                  <Botao
                    type="button"
                    variante="contorno"
                    disabled={enviando}
                    onClick={() => salvar(true)}
                    className="max-sm:flex-1"
                  >
                    <Plus className="size-4" />
                    <span className="sm:hidden">Salvar e outro</span>
                    <span className="max-sm:hidden">Salvar e lançar outro</span>
                  </Botao>
                )}
                <Botao type="submit" disabled={enviando} className="max-sm:flex-1">
                  {enviando ? "Salvando…" : "Salvar"}
                </Botao>
              </div>
            </div>
          </form>
        </div>
      </Sobreposicao>

      {(exclusao || formaSaindo) && (
        <Sobreposicao
          className="fixed inset-0 z-50 grid place-items-center bg-black/65 p-4"
          onKeyDown={(e) => {
            if (e.key !== "Escape") return;
            e.stopPropagation();
            setExclusao(null);
            setFormaSaindo(null);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Confirmar exclusão"
            className="w-full max-w-md rounded-xl bg-carta shadow-concha"
          >
            {exclusao && (
              <CaixaExclusao
                exclusao={exclusao}
                categorias={categorias}
                classificacoes={classificacoes}
                aoFechar={() => setExclusao(null)}
                aoExcluirClassificacao={(id) => {
                  aoExcluirClassificacao(id);
                  if (classificacaoId === id) setClassificacaoId(null);
                }}
                aoExcluirCategoria={(id, destino) => {
                  aoExcluirCategoria(id, destino);
                  if (d.categoria_id === id) mudar({ categoria_id: destino });
                }}
              />
            )}
            {formaSaindo && (
              <div className="space-y-3 rounded-xl border border-perigo/35 bg-perigo/10 p-4 text-sm text-tinta">
                <p>
                  Tirar <strong>{formaSaindo.nome}</strong> da lista? Os lançamentos que já usam esta
                  forma continuam como estão.
                </p>
                <div className="flex justify-end gap-2">
                  <Botao
                    type="button"
                    tamanho="sm"
                    variante="contorno"
                    autoFocus
                    onClick={() => setFormaSaindo(null)}
                  >
                    Cancelar
                  </Botao>
                  <Botao
                    type="button"
                    tamanho="sm"
                    disabled={enviando}
                    onClick={async () => {
                      setEnviando(true);
                      const r = await excluirForma(formaSaindo.id).catch(() => null);
                      setEnviando(false);
                      if (!r?.ok) return void toast.error(r?.erro ?? "Não foi possível excluir.");
                      aoExcluirForma(formaSaindo.id);
                      if (d.forma_pagamento === formaSaindo.nome) mudar({ forma_pagamento: "" });
                      setFormaSaindo(null);
                    }}
                  >
                    Excluir
                  </Botao>
                </div>
              </div>
            )}
          </div>
        </Sobreposicao>
      )}
    </>
  );
}
