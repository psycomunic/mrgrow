"use client";

import { useState } from "react";
import { ChevronLeft, ChevronRight, KeyRound, Lock, Pencil, Plus } from "lucide-react";
import { toast } from "sonner";
import { Botao } from "@/components/ui/botao";
import {
  aPagar,
  contasDe,
  mesAMes,
  resumirMes,
  somarMes,
  type CategoriaPessoal,
  type ContaPessoal,
  type DaAgencia,
  type Gasto,
  type Pessoal,
  type Vencimento,
} from "@/lib/pessoal";
import { comItem } from "@/lib/plano-contas";
import { brl, cn, dataCurta } from "@/lib/utils";
import { devolverParaAgencia, excluirGasto, pagarConta, type DadosContaPessoal, type DadosGasto } from "./acoes";
import { trancar } from "./acoes-senha";
import { IconeCategoria } from "./icones";
import {
  JanelaCategoria,
  JanelaConta,
  JanelaGasto,
  JanelaParaGastar,
  JanelaRecebimento,
  JanelaSenha,
  type DadosRecebimento,
} from "./janelas";

type Aberta =
  | { janela: "gasto"; dados: DadosGasto }
  | { janela: "recebimento"; dados: DadosRecebimento }
  | { janela: "conta"; dados: DadosContaPessoal }
  | { janela: "categoria"; dados: Omit<CategoriaPessoal, "id"> & { id: string | null } }
  | { janela: "para-gastar" }
  | { janela: "senha" };

const PRIMEIROS = 8;

function nomeDoMes(mes: string) {
  return new Date(`${mes}-15T12:00:00`).toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
}

/** "Vence amanhã" diz mais que uma data na hora de decidir o que pagar. */
function quando(v: Vencimento) {
  if (v.dias < -1) return `Venceu há ${-v.dias} dias`;
  if (v.dias === -1) return "Venceu ontem";
  if (v.dias === 0) return "Vence hoje";
  if (v.dias === 1) return "Vence amanhã";
  if (v.dias <= 7) return `Vence em ${v.dias} dias`;
  return `Vence em ${dataCurta(v.vencimento)}`;
}

function quandoCai(v: Vencimento) {
  if (v.dias < 0) return `Era para ${dataCurta(v.vencimento)}`;
  if (v.dias === 0) return "Cai hoje";
  if (v.dias === 1) return "Cai amanhã";
  return `Cai em ${dataCurta(v.vencimento)}`;
}

function Secao({
  titulo,
  extra,
  acao,
  children,
}: {
  titulo: string;
  extra?: string;
  acao?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section aria-label={titulo} className="cartao rounded-2xl p-4 sm:p-5">
      <div className="mb-3 flex min-h-9 items-center justify-between gap-3">
        <h2 className="font-display text-base font-bold text-tinta">
          {titulo}
          {extra && <span className="ml-2 text-sm font-medium text-cinza">{extra}</span>}
        </h2>
        {acao}
      </div>
      {children}
    </section>
  );
}

export function MinhasFinancas({ dados, hoje }: { dados: Pessoal; hoje: string }) {
  const [p, setP] = useState(dados);
  const [doServidor, setDoServidor] = useState(dados);
  const [mes, setMes] = useState(hoje.slice(0, 7));
  const [aberta, setAberta] = useState<Aberta | null>(null);
  const [todos, setTodos] = useState(false);
  const [ocupado, setOcupado] = useState<string | null>(null);

  // Sincroniza com o que o servidor devolve depois de gravar.
  if (dados !== doServidor) {
    setDoServidor(dados);
    setP(dados);
  }

  const atual = hoje.slice(0, 7);
  const corrente = mes === atual;
  const r = resumirMes(p, mes, hoje);
  const contas = contasDe(p, false);
  const rendas = contasDe(p, true);
  const pendentes = aPagar(contas, p.gastos, hoje);
  const aCair = corrente ? aPagar(rendas, p.gastos, hoje) : [];
  const historico = mesAMes(p, hoje);
  const maior = Math.max(1, ...historico.flatMap((m) => [m.recebido, m.gasto]));
  const total = r.base ?? 0;
  const largura = (v: number) => `${total ? Math.min(100, (v / total) * 100) : 0}%`;
  const categoria = (id: string | null) => p.categorias.find((c) => c.id === id);

  const fechar = () => setAberta(null);
  const comGasto = (g: Gasto) =>
    setP((x) => ({
      ...x,
      gastos: [g, ...x.gastos.filter((i) => i.id !== g.id)],
      da_agencia: x.da_agencia.filter((a) => a.id !== g.lancamento_id),
    }));
  const semGasto = (id: string) =>
    setP((x) => ({ ...x, gastos: x.gastos.filter((g) => g.id !== id) }));

  const novoGasto = (x: Partial<DadosGasto> = {}) =>
    setAberta({
      janela: "gasto",
      dados: {
        id: null, descricao: "", valor: 0, data: hoje, categoria_id: null,
        conta_id: null, mes_conta: null, lancamento_id: null, entrada: false, ...x,
      },
    });
  const novoRecebimento = () =>
    setAberta({ janela: "recebimento", dados: { id: null, descricao: "", valor: 0, data: hoje, fixo: false } });
  const editarRenda = (c: ContaPessoal) =>
    setAberta({
      janela: "recebimento",
      dados: { id: c.id, descricao: c.descricao, valor: c.valor, data: c.primeiro_vencimento, fixo: true },
    });
  const comConta = (c: ContaPessoal) =>
    setP((x) => ({ ...x, contas: [...x.contas.filter((i) => i.id !== c.id), c] }));
  const semConta = (id: string) =>
    setP((x) => ({ ...x, contas: x.contas.filter((c) => c.id !== id) }));
  const novaConta = () =>
    setAberta({
      janela: "conta",
      dados: { id: null, descricao: "", valor: 0, categoria_id: null, primeiro_vencimento: hoje, parcelas: null, entrada: false },
    });

  async function pagar(v: Vencimento) {
    const chave = `${v.conta.id}:${v.mes}`;
    setOcupado(chave);
    try {
      const x = await pagarConta(v.conta, v.mes);
      if (!x.ok || !x.item) return void toast.error(x.erro ?? "Não foi possível salvar.");
      const pago = x.item;
      comGasto(pago);
      toast.success(`${v.conta.descricao}: ${v.conta.entrada ? "recebido" : "pago"}.`, {
        action: {
          label: "Desfazer",
          onClick: async () => {
            const d = await excluirGasto(pago.id).catch(() => null);
            if (d?.ok) semGasto(pago.id);
            else toast.error(d?.erro ?? "Não foi possível desfazer.");
          },
        },
      });
    } catch {
      toast.error("Falha de rede. Tente novamente.");
    } finally {
      setOcupado(null);
    }
  }

  async function devolver(a: DaAgencia) {
    setOcupado(a.id);
    try {
      const x = await devolverParaAgencia(a.id);
      if (!x.ok) return void toast.error(x.erro ?? "Não foi possível devolver.");
      setP((s) => ({ ...s, da_agencia: s.da_agencia.filter((i) => i.id !== a.id) }));
      toast.success("Devolvido para a agência.");
    } catch {
      toast.error("Falha de rede. Tente novamente.");
    } finally {
      setOcupado(null);
    }
  }

  async function trancarAgora() {
    setOcupado("trancar");
    const x = await trancar().catch(() => null);
    setOcupado(null);
    if (!x?.ok) toast.error(x?.erro ?? "Não foi possível trancar.");
  }

  return (
    <>
      <div className="flex justify-end gap-2">
        <Botao type="button" tamanho="sm" variante="fantasma" onClick={() => setAberta({ janela: "senha" })}>
          <KeyRound className="size-4" />
          Trocar senha
        </Botao>
        <Botao type="button" tamanho="sm" variante="contorno" disabled={ocupado === "trancar"} onClick={trancarAgora}>
          <Lock className="size-4" />
          Trancar
        </Botao>
      </div>

      <section aria-label="Resumo do mês" className="cartao rounded-2xl p-5 sm:p-6">
        <div className="flex items-center justify-between">
          <button
            type="button"
            aria-label="Mês anterior"
            disabled={mes <= somarMes(atual, -11)}
            onClick={() => setMes(somarMes(mes, -1))}
            className="foco-anel grid size-10 place-items-center rounded-full text-cinza hover:bg-nevoa hover:text-tinta disabled:opacity-30"
          >
            <ChevronLeft className="size-5" />
          </button>
          <p className="text-sm font-semibold text-grafite first-letter:uppercase">{nomeDoMes(mes)}</p>
          <button
            type="button"
            aria-label="Próximo mês"
            disabled={corrente}
            onClick={() => setMes(somarMes(mes, 1))}
            className="foco-anel grid size-10 place-items-center rounded-full text-cinza hover:bg-nevoa hover:text-tinta disabled:opacity-30"
          >
            <ChevronRight className="size-5" />
          </button>
        </div>

        <div className="mt-3 text-center">
          {corrente && r.sobra !== null ? (
            <>
              <p className="text-sm text-cinza">
                {r.sobra >= 0 ? "Você ainda pode gastar" : "Você passou do seu mês em"}
              </p>
              <p
                data-testid="sobra"
                className={cn(
                  "mt-1 font-display text-4xl font-extrabold tabular-nums sm:text-5xl",
                  r.sobra >= 0 ? "text-tinta" : "text-perigo",
                )}
              >
                {brl(Math.abs(r.sobra))}
              </p>
              {r.porDia > 0 && (
                <p className="mt-1.5 text-sm text-cinza">
                  dá uns {brl(r.porDia)} por dia até o fim do mês
                </p>
              )}
            </>
          ) : (
            <>
              <p className="text-sm text-cinza">{corrente ? "Você já gastou" : "Você gastou"}</p>
              <p className="mt-1 font-display text-4xl font-extrabold text-tinta tabular-nums sm:text-5xl">
                {brl(r.gasto)}
              </p>
            </>
          )}
        </div>

        {corrente && r.base === null && (
          <Botao type="button" largura="cheia" className="mt-4" onClick={() => setAberta({ janela: "para-gastar" })}>
            Dizer quanto tenho por mês
          </Botao>
        )}

        {corrente && r.base !== null && (
          <>
            <div aria-hidden className="mt-5 flex h-3 overflow-hidden rounded-full bg-nevoa-2">
              <span className="bg-mrg-500" style={{ width: largura(r.gasto) }} />
              <span className="bg-alerta" style={{ width: largura(r.falta) }} />
            </div>
            <dl className="mt-3 grid grid-cols-3 gap-2 text-center text-xs text-cinza">
              <div>
                <dt className="flex items-center justify-center gap-1.5">
                  <span aria-hidden className="size-2 rounded-full bg-mrg-500" />
                  Já gastei
                </dt>
                <dd className="mt-0.5 text-sm font-bold text-tinta tabular-nums">{brl(r.gasto)}</dd>
              </div>
              <div>
                <dt className="flex items-center justify-center gap-1.5">
                  <span aria-hidden className="size-2 rounded-full bg-alerta" />
                  Falta pagar
                </dt>
                <dd className="mt-0.5 text-sm font-bold text-tinta tabular-nums">{brl(r.falta)}</dd>
              </div>
              <div>
                <dt>Tenho no mês</dt>
                <dd>
                  <button
                    type="button"
                    aria-label="Mudar quanto tenho no mês"
                    onClick={() => setAberta({ janela: "para-gastar" })}
                    className="foco-anel mt-0.5 inline-flex items-center gap-1 rounded text-sm font-bold text-acento-forte tabular-nums"
                  >
                    {brl(r.base)}
                    <Pencil className="size-3" />
                  </button>
                </dd>
              </div>
            </dl>
          </>
        )}

        <dl aria-label="Entrou e saiu" className="mt-5 grid grid-cols-3 gap-2 border-t border-borda pt-4 text-center text-xs text-cinza">
          <div>
            <dt>Recebi</dt>
            <dd data-testid="recebido" className="mt-0.5 text-sm font-bold text-sucesso tabular-nums sm:text-base">
              {brl(r.recebido)}
            </dd>
          </div>
          <div>
            <dt>Gastei</dt>
            <dd className="mt-0.5 text-sm font-bold text-tinta tabular-nums sm:text-base">{brl(r.gasto)}</dd>
          </div>
          <div>
            <dt>{r.saldo >= 0 ? "Saldo do mês" : "Gastei a mais"}</dt>
            <dd
              data-testid="saldo"
              className={cn("mt-0.5 text-sm font-bold tabular-nums sm:text-base", r.saldo >= 0 ? "text-tinta" : "text-perigo")}
            >
              {brl(Math.abs(r.saldo))}
            </dd>
          </div>
        </dl>
        {r.aReceber > 0 && (
          <p className="mt-2 text-center text-xs text-cinza">Ainda deve cair {brl(r.aReceber)} neste mês</p>
        )}
      </section>

      <div className="grid items-start gap-5 lg:grid-cols-2">
        <div className="space-y-5">
          {corrente && p.da_agencia.length > 0 && (
            <Secao titulo="Vieram da agência" extra={String(p.da_agencia.length)}>
              <p className="-mt-2 mb-3 text-sm text-cinza">
                A agência pagou e o financeiro marcou como seu. É mesmo?
              </p>
              <ul className="space-y-3">
                {p.da_agencia.map((a) => (
                  <li key={a.id} className="rounded-xl border border-borda p-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold break-words text-tinta" data-dado>{a.descricao}</p>
                        <p className="text-xs text-cinza">{dataCurta(a.data)}</p>
                      </div>
                      <p className="shrink-0 text-sm font-bold text-tinta tabular-nums">{brl(a.valor)}</p>
                    </div>
                    <div className="mt-3 grid grid-cols-2 gap-2">
                      <Botao type="button" tamanho="sm" variante="contorno" disabled={ocupado === a.id} onClick={() => devolver(a)}>
                        Não é meu
                      </Botao>
                      <Botao
                        type="button"
                        tamanho="sm"
                        disabled={ocupado === a.id}
                        onClick={() =>
                          novoGasto({ descricao: a.descricao.slice(0, 120), valor: a.valor, data: a.data, lancamento_id: a.id })
                        }
                      >
                        É meu
                      </Botao>
                    </div>
                  </li>
                ))}
              </ul>
            </Secao>
          )}

          {corrente && (
            <Secao
              titulo="Falta pagar"
              acao={
                <Botao type="button" tamanho="sm" variante="contorno" onClick={novaConta}>
                  <Plus className="size-4" />
                  Conta
                </Botao>
              }
            >
              {pendentes.length ? (
                <ul className="divide-y divide-borda">
                  {pendentes.map((v) => (
                    <li key={`${v.conta.id}:${v.mes}`} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
                      <button
                        type="button"
                        aria-label={`Editar conta ${v.conta.descricao}`}
                        onClick={() => setAberta({ janela: "conta", dados: v.conta })}
                        className="foco-anel flex min-w-0 flex-1 items-center gap-3 rounded-lg text-left"
                      >
                        <IconeCategoria nome={categoria(v.conta.categoria_id)?.icone} />
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-semibold text-tinta" data-dado>
                            {v.conta.descricao}
                            {v.conta.parcelas && (
                              <span className="ml-1.5 text-xs font-medium text-cinza">
                                {v.parcela} de {v.conta.parcelas}
                              </span>
                            )}
                          </span>
                          <span
                            className={cn(
                              "block text-xs",
                              v.dias < 0
                                ? "font-semibold text-perigo"
                                : v.dias <= 3
                                  ? "font-semibold text-alerta"
                                  : "text-cinza",
                            )}
                          >
                            {quando(v)}
                          </span>
                          <span className="block text-sm font-bold text-tinta tabular-nums">{brl(v.conta.valor)}</span>
                        </span>
                      </button>
                      <Botao
                        type="button"
                        tamanho="sm"
                        aria-label={`Paguei ${v.conta.descricao}`}
                        disabled={ocupado === `${v.conta.id}:${v.mes}`}
                        onClick={() => pagar(v)}
                      >
                        Paguei
                      </Botao>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-cinza">
                  {contas.length
                    ? "Tudo pago por aqui."
                    : "Cadastre aluguel, internet, parcelas… Elas voltam sozinhas todo mês."}
                </p>
              )}
              {contas.length > 0 && (
                <details className="mt-3 border-t border-borda pt-3">
                  <summary className="foco-anel cursor-pointer rounded text-sm font-semibold text-acento-forte">
                    Todas as minhas contas ({contas.length})
                  </summary>
                  <ul className="mt-2 space-y-1">
                    {contas.map((c) => (
                      <li key={c.id}>
                        <button
                          type="button"
                          onClick={() => setAberta({ janela: "conta", dados: c })}
                          className="foco-anel flex w-full items-center justify-between gap-3 rounded-lg px-2 py-2.5 text-left text-sm text-tinta hover:bg-nevoa"
                        >
                          <span className="min-w-0 truncate" data-dado>
                            {c.descricao}
                            <span className="ml-2 text-xs text-cinza">
                              {c.parcelas ? `${c.parcelas} parcelas` : "todo mês"} · dia {Number(c.primeiro_vencimento.slice(8))}
                            </span>
                          </span>
                          <span className="shrink-0 tabular-nums">{brl(c.valor)}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </Secao>
          )}

          <Secao
            titulo="Para onde foi"
            acao={
              <Botao
                type="button"
                tamanho="sm"
                variante="contorno"
                onClick={() => setAberta({ janela: "categoria", dados: { id: null, nome: "", icone: "outros", limite: null } })}
              >
                <Plus className="size-4" />
                Categoria
              </Botao>
            }
          >
            <ul className="space-y-1">
              {r.porCategoria.map(({ categoria: c, gasto, situacao }) => {
                /* Com limite, a barra mede o limite; sem, a parte do mês. */
                const base = c?.limite ?? r.gasto;
                const conteudo = (
                  <>
                    <IconeCategoria nome={c?.icone} />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-baseline justify-between gap-2">
                        <span className="truncate text-sm font-semibold text-tinta">{c?.nome ?? "Sem categoria"}</span>
                        <span className="shrink-0 text-sm font-bold text-tinta tabular-nums">
                          {brl(gasto)}
                          {c?.limite && <span className="text-xs font-medium text-cinza"> de {brl(c.limite)}</span>}
                        </span>
                      </span>
                      <span aria-hidden className="mt-1.5 block h-2 overflow-hidden rounded-full bg-nevoa-2">
                        <span
                          className={cn(
                            "block h-full rounded-full",
                            { ok: "bg-mrg-500", perto: "bg-alerta", passou: "bg-perigo" }[situacao],
                          )}
                          style={{ width: `${base ? Math.min(100, (gasto / base) * 100) : 0}%` }}
                        />
                      </span>
                      {situacao !== "ok" && c?.limite && (
                        <span className={cn("mt-1 block text-xs font-semibold", situacao === "passou" ? "text-perigo" : "text-alerta")}>
                          {situacao === "passou"
                            ? `Passou ${brl(gasto - c.limite)} do limite`
                            : gasto === c.limite
                              ? "Chegou no limite"
                              : `Perto do limite: restam ${brl(c.limite - gasto)}`}
                        </span>
                      )}
                    </span>
                  </>
                );
                return (
                  <li key={c?.id ?? "sem"}>
                    {c ? (
                      <button
                        type="button"
                        aria-label={`Editar categoria ${c.nome}`}
                        onClick={() => setAberta({ janela: "categoria", dados: c })}
                        className="foco-anel -mx-2 flex w-[calc(100%+1rem)] items-center gap-3 rounded-xl px-2 py-2 text-left hover:bg-nevoa"
                      >
                        {conteudo}
                      </button>
                    ) : (
                      <div className="flex items-center gap-3 py-2">{conteudo}</div>
                    )}
                  </li>
                );
              })}
            </ul>
          </Secao>
        </div>

        <div className="space-y-5">
          <Secao titulo="Recebimentos" extra={r.recebimentos.length ? String(r.recebimentos.length) : undefined}>
            {aCair.length || r.recebimentos.length ? (
              <ul className="divide-y divide-borda">
                {aCair.map((v) => (
                  <li key={`${v.conta.id}:${v.mes}`} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
                    <button
                      type="button"
                      aria-label={`Editar renda ${v.conta.descricao}`}
                      onClick={() => editarRenda(v.conta)}
                      className="foco-anel min-w-0 flex-1 rounded-lg text-left"
                    >
                      <span className="block truncate text-sm font-semibold text-tinta" data-dado>{v.conta.descricao}</span>
                      <span className="block text-xs text-cinza">{quandoCai(v)}</span>
                      <span className="block text-sm font-bold text-tinta tabular-nums">{brl(v.conta.valor)}</span>
                    </button>
                    <Botao
                      type="button"
                      tamanho="sm"
                      aria-label={`Recebi ${v.conta.descricao}`}
                      disabled={ocupado === `${v.conta.id}:${v.mes}`}
                      onClick={() => pagar(v)}
                    >
                      Recebi
                    </Botao>
                  </li>
                ))}
                {r.recebimentos.map((g) => (
                  <li key={g.id}>
                    <button
                      type="button"
                      aria-label={`Editar recebimento ${g.descricao || "sem nome"}`}
                      onClick={() =>
                        setAberta({
                          janela: "recebimento",
                          dados: { id: g.id, descricao: g.descricao, valor: g.valor, data: g.data, fixo: false },
                        })
                      }
                      className="foco-anel flex w-full items-center gap-3 rounded-lg py-3 text-left"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold text-tinta" data-dado>{g.descricao || "Recebimento"}</span>
                        <span className="block text-xs text-cinza">{g.data === hoje ? "Hoje" : dataCurta(g.data)}</span>
                      </span>
                      <span className="shrink-0 text-sm font-bold text-sucesso tabular-nums">+ {brl(g.valor)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-cinza">
                {corrente
                  ? "Toque em “Recebimento” para anotar o que entrou. O que cai todo mês volta sozinho."
                  : "Nenhum recebimento anotado neste mês."}
              </p>
            )}
            {corrente && rendas.length > 0 && (
              <details className="mt-3 border-t border-borda pt-3">
                <summary className="foco-anel cursor-pointer rounded text-sm font-semibold text-acento-forte">
                  O que recebo todo mês ({rendas.length})
                </summary>
                <ul className="mt-2 space-y-1">
                  {rendas.map((c) => (
                    <li key={c.id}>
                      <button
                        type="button"
                        onClick={() => editarRenda(c)}
                        className="foco-anel flex w-full items-center justify-between gap-3 rounded-lg px-2 py-2.5 text-left text-sm text-tinta hover:bg-nevoa"
                      >
                        <span className="min-w-0 truncate" data-dado>
                          {c.descricao}
                          <span className="ml-2 text-xs text-cinza">dia {Number(c.primeiro_vencimento.slice(8))}</span>
                        </span>
                        <span className="shrink-0 tabular-nums">{brl(c.valor)}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </Secao>

          <Secao titulo="Gastos do mês" extra={r.gastos.length ? String(r.gastos.length) : undefined}>
            {r.gastos.length ? (
              <ul className="divide-y divide-borda">
                {(todos ? r.gastos : r.gastos.slice(0, PRIMEIROS)).map((g) => {
                  const c = categoria(g.categoria_id);
                  const nome = g.descricao || c?.nome || "Gasto";
                  return (
                    <li key={g.id}>
                      <button
                        type="button"
                        aria-label={`Editar gasto ${nome}`}
                        onClick={() => setAberta({ janela: "gasto", dados: g })}
                        className="foco-anel flex w-full items-center gap-3 rounded-lg py-3 text-left"
                      >
                        <IconeCategoria nome={c?.icone} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold text-tinta" data-dado>{nome}</span>
                          <span className="block text-xs text-cinza">
                            {g.data === hoje ? "Hoje" : dataCurta(g.data)}
                            {g.descricao && c ? ` · ${c.nome}` : ""}
                          </span>
                        </span>
                        <span className="shrink-0 text-sm font-bold text-tinta tabular-nums">{brl(g.valor)}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="text-sm text-cinza">
                {corrente ? "Nada por enquanto. Toque em “Gasto” para começar." : "Nenhum gasto anotado neste mês."}
              </p>
            )}
            {r.gastos.length > PRIMEIROS && (
              <Botao type="button" variante="contorno" tamanho="sm" largura="cheia" className="mt-3" onClick={() => setTodos((v) => !v)}>
                {todos ? "Mostrar menos" : `Ver todos os ${r.gastos.length}`}
              </Botao>
            )}
          </Secao>

          {historico.length > 1 && (
            <Secao titulo="Mês a mês">
              <ul className="space-y-1">
                {historico.map((m) => (
                  <li key={m.mes}>
                    <button
                      type="button"
                      aria-current={m.mes === mes || undefined}
                      onClick={() => {
                        setMes(m.mes);
                        window.scrollTo({ top: 0, behavior: "smooth" });
                      }}
                      className={cn(
                        "foco-anel -mx-2 block w-[calc(100%+1rem)] rounded-xl px-2 py-2.5 text-left hover:bg-nevoa",
                        m.mes === mes && "bg-nevoa",
                      )}
                    >
                      <span className="block text-sm font-semibold text-tinta first-letter:uppercase">{nomeDoMes(m.mes)}</span>
                      {[
                        { nome: "Recebi", valor: m.recebido, cor: "bg-sucesso" },
                        { nome: "Gastei", valor: m.gasto, cor: "bg-mrg-500" },
                      ].map((b) => (
                        <span key={b.nome} className="mt-1.5 flex items-center gap-2 text-xs text-cinza">
                          <span className="w-11 shrink-0">{b.nome}</span>
                          <span aria-hidden className="h-2 flex-1 overflow-hidden rounded-full bg-nevoa-2">
                            <span className={cn("block h-full rounded-full", b.cor)} style={{ width: `${(b.valor / maior) * 100}%` }} />
                          </span>
                          <span className="w-24 shrink-0 text-right font-semibold text-tinta tabular-nums">{brl(b.valor)}</span>
                        </span>
                      ))}
                    </button>
                  </li>
                ))}
              </ul>
            </Secao>
          )}
        </div>
      </div>

      {/* Sempre ao alcance do polegar: é o que se faz dez vezes por dia. */}
      <div className="fixed bottom-[max(1rem,env(safe-area-inset-bottom))] left-1/2 z-20 flex gap-2 max-sm:-translate-x-1/2 sm:right-8 sm:bottom-8 sm:left-auto">
        <button
          type="button"
          onClick={novoRecebimento}
          className="foco-anel inline-flex h-14 items-center gap-2 rounded-full border border-borda-forte bg-carta px-5 text-base font-bold text-tinta shadow-card hover:bg-nevoa"
        >
          <Plus className="size-5 text-sucesso" />
          Recebimento
        </button>
        <button
          type="button"
          onClick={() => novoGasto()}
          className="foco-anel inline-flex h-14 items-center gap-2 rounded-full bg-mrg-500 px-6 text-base font-bold text-white shadow-[0_10px_30px_-8px_rgba(22,104,245,.8)] hover:bg-mrg-600"
        >
          <Plus className="size-5" />
          Gasto
        </button>
      </div>

      {aberta?.janela === "gasto" && (
        <JanelaGasto inicial={aberta.dados} categorias={p.categorias} aoFechar={fechar} aoSalvar={comGasto} aoExcluir={semGasto} />
      )}
      {aberta?.janela === "conta" && (
        <JanelaConta
          inicial={aberta.dados}
          categorias={p.categorias}
          aoFechar={fechar}
          aoSalvar={comConta}
          aoExcluir={semConta}
        />
      )}
      {aberta?.janela === "recebimento" && (
        <JanelaRecebimento
          inicial={aberta.dados}
          aoFechar={fechar}
          /* Editar não mexe na origem: ela diz qual mês da renda já caiu. */
          aoSalvarAvulso={(g) => {
            const antes = p.gastos.find((x) => x.id === g.id);
            comGasto(antes ? { ...g, conta_id: antes.conta_id, mes_conta: antes.mes_conta } : g);
          }}
          aoSalvarFixo={comConta}
          aoExcluir={(id, fixo) => (fixo ? semConta(id) : semGasto(id))}
        />
      )}
      {aberta?.janela === "categoria" && (
        <JanelaCategoria
          inicial={aberta.dados}
          aoFechar={fechar}
          aoSalvar={(c) => setP((x) => ({ ...x, categorias: comItem(x.categorias, c) }))}
          aoExcluir={(id) => setP((x) => ({ ...x, categorias: x.categorias.filter((c) => c.id !== id) }))}
        />
      )}
      {aberta?.janela === "senha" && <JanelaSenha aoFechar={fechar} />}
      {aberta?.janela === "para-gastar" && (
        <JanelaParaGastar
          valor={p.para_gastar}
          recebe={r.recebido + r.aReceber}
          aoFechar={fechar}
          aoSalvar={(v) => setP((x) => ({ ...x, para_gastar: v }))}
        />
      )}
    </>
  );
}
