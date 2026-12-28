"use client";

import { useState } from "react";
import { Archive, Check, Landmark, Pencil, Plus } from "lucide-react";
import { toast } from "sonner";
import type { Categoria } from "@/lib/plano-contas";
import { lerValor } from "@/lib/valor";
import { Botao } from "@/components/ui/botao";
import { Campo, Entrada, Selecao } from "@/components/ui/campo";
import { Sobreposicao } from "@/components/ui/sobreposicao";
import { brl, cn, dataCompleta } from "@/lib/utils";
import { hoje } from "@/lib/tempo";
import { diferenca, type SaldoConta } from "@/lib/conciliacao";
import type { Lancamento } from "@/lib/financeiro";
import { arquivarConta, conciliar, desfazerConciliacao, marcarPessoal, salvarConta } from "./acoes-contas";

function Janela({
  titulo,
  aoFechar,
  children,
}: {
  titulo: string;
  aoFechar: () => void;
  children: React.ReactNode;
}) {
  return (
    <Sobreposicao
      className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-black/65 p-4 backdrop-blur-md"
      onKeyDown={(e) => {
        if (e.key !== "Escape") return;
        e.stopPropagation();
        aoFechar();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={titulo}
        className="my-auto w-full max-w-md rounded-xl bg-carta p-6 shadow-concha"
      >
        <h3 className="font-display text-base font-bold text-tinta">{titulo}</h3>
        {children}
      </div>
    </Sobreposicao>
  );
}

export function DialogoConta({
  conta,
  nomeInicial = "",
  aoFechar,
  aoSalvar,
}: {
  conta: SaldoConta | null;
  nomeInicial?: string;
  aoFechar: () => void;
  aoSalvar: (c: SaldoConta) => void;
}) {
  const [nome, setNome] = useState(conta?.nome ?? nomeInicial);
  const [banco, setBanco] = useState(conta?.instituicao ?? "");
  const [saldo, setSaldo] = useState(String(conta?.saldo_inicial ?? 0).replace(".", ","));
  const [em, setEm] = useState(conta?.saldo_inicial_em ?? `${hoje().slice(0, 7)}-01`);
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    setSalvando(true);
    try {
      const r = await salvarConta({
        id: conta?.id ?? null,
        nome,
        instituicao: banco,
        saldo_inicial: lerValor(saldo),
        saldo_inicial_em: em,
      });
      if (!r.ok || !r.conta) return setErro(r.erro ?? "Não foi possível salvar.");
      aoSalvar(r.conta);
      toast.success("Conta salva.");
      aoFechar();
    } catch {
      setErro("Falha de rede. Tente novamente.");
    } finally {
      setSalvando(false);
    }
  }

  return (
    <Janela titulo={conta ? "Editar conta" : "Nova conta"} aoFechar={aoFechar}>
      <form onSubmit={salvar} className="mt-4 space-y-4" noValidate>
        <Campo rotulo="Nome da conta">
          <Entrada autoFocus aria-label="Nome da conta" value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Ex.: ASAAS MEI" />
        </Campo>
        <Campo rotulo="Banco" dica="Opcional">
          <Entrada aria-label="Banco" value={banco} onChange={(e) => setBanco(e.target.value)} placeholder="Ex.: Asaas" />
        </Campo>
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo rotulo="Saldo inicial (R$)">
            <Entrada aria-label="Saldo inicial" inputMode="decimal" value={saldo} onChange={(e) => setSaldo(e.target.value)} />
          </Campo>
          <Campo rotulo="No começo do dia">
            <Entrada aria-label="Data do saldo inicial" type="date" value={em} onChange={(e) => setEm(e.target.value)} />
          </Campo>
        </div>
        <p className="text-xs text-cinza">
          Use o saldo do banco antes do primeiro lançamento que vai entrar aqui. O que foi pago antes desta data não entra na conta.
        </p>
        {erro && <p className="text-xs text-perigo">{erro}</p>}
        <div className="flex justify-end gap-2">
          <Botao type="button" variante="contorno" onClick={aoFechar} disabled={salvando}>Cancelar</Botao>
          <Botao type="submit" disabled={salvando}>{salvando ? "Salvando…" : "Salvar conta"}</Botao>
        </div>
      </form>
    </Janela>
  );
}

/** Saldo do sistema contra o do banco, por conta. */
export function PainelContas({
  contas,
  aoPedirConta,
  aoArquivar,
  aoVerPendentes,
}: {
  contas: SaldoConta[];
  aoPedirConta: (c: SaldoConta | null) => void;
  aoArquivar: (id: string) => void;
  aoVerPendentes: (contaId: string) => void;
}) {
  async function arquivar(c: SaldoConta) {
    if (!confirm(`Arquivar "${c.nome}"? Ela sai desta lista; os lançamentos continuam.`)) return;
    const r = await arquivarConta(c.id);
    if (!r.ok) return void toast.error(r.erro ?? "Não foi possível arquivar.");
    aoArquivar(c.id);
    toast.success("Conta arquivada.");
  }

  return (
    <section aria-label="Contas e conciliação" className="cartao-vidro rounded-2xl p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-base font-bold text-tinta">Contas e conciliação</h2>
          <p className="mt-0.5 text-xs text-cinza">O saldo do sistema precisa bater com o do banco.</p>
        </div>
        <Botao type="button" tamanho="sm" variante="contorno" onClick={() => aoPedirConta(null)}>
          <Plus className="size-4" />
          Nova conta
        </Botao>
      </div>

      {!contas.length ? (
        <p className="mt-4 rounded-xl border border-dashed border-borda-forte p-5 text-center text-sm text-cinza">
          Cadastre a conta do Asaas para conferir o saldo a cada extrato importado.
        </p>
      ) : (
        <ul className="mt-4 grid gap-3 lg:grid-cols-2">
          {contas.map((c) => {
            const dif = diferenca(c);
            return (
              <li key={c.id} className="rounded-xl border border-borda bg-concha/60 p-4">
                <div className="flex items-center gap-2">
                  <Landmark className="size-4 shrink-0 text-acento-forte" />
                  <strong className="min-w-0 flex-1 truncate text-sm text-tinta">{c.nome}</strong>
                  <button type="button" aria-label={`Editar conta ${c.nome}`} title="Editar conta" onClick={() => aoPedirConta(c)} className="foco-anel rounded-lg p-1.5 text-cinza hover:bg-nevoa hover:text-tinta">
                    <Pencil className="size-4" />
                  </button>
                  <button type="button" aria-label={`Arquivar conta ${c.nome}`} title="Arquivar conta" onClick={() => arquivar(c)} className="foco-anel rounded-lg p-1.5 text-cinza hover:bg-nevoa hover:text-tinta">
                    <Archive className="size-4" />
                  </button>
                </div>
                <dl className="mt-3 space-y-1.5 text-[13px] tabular-nums">
                  <div className="flex justify-between gap-3 text-tinta">
                    <dt>Saldo no sistema</dt>
                    <dd className="font-bold">{brl(c.saldo_atual)}</dd>
                  </div>
                  {c.extrato_saldo !== null && c.extrato_em && c.sistema_no_extrato !== null && (
                    <>
                      <div className="flex justify-between gap-3 text-grafite">
                        <dt>No banco em {dataCompleta(c.extrato_em)}</dt>
                        <dd>{brl(c.extrato_saldo)}</dd>
                      </div>
                      <div className="flex justify-between gap-3 text-grafite">
                        <dt>No sistema na mesma data</dt>
                        <dd>{brl(c.sistema_no_extrato)}</dd>
                      </div>
                    </>
                  )}
                </dl>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-borda pt-3 text-xs">
                  <span className={cn("font-bold", dif === null ? "text-cinza" : dif === 0 ? "text-sucesso" : "text-perigo")}>
                    {dif === null
                      ? "Importe um extrato para comparar"
                      : dif === 0
                        ? "Saldo bate com o banco"
                        : `Diferença: sistema ${brl(Math.abs(dif))} ${dif > 0 ? "a mais" : "a menos"}`}
                  </span>
                  {c.nao_conciliados > 0 && (
                    <button type="button" onClick={() => aoVerPendentes(c.id)} className="foco-anel rounded font-semibold text-acento-forte hover:underline">
                      {c.nao_conciliados} não {c.nao_conciliados === 1 ? "conciliado" : "conciliados"}
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

/** Confere à mão um lançamento pago, ou desfaz a conferência. */
export function DialogoConciliar({
  lancamento: l,
  contas,
  socios,
  aoMarcarPessoal,
  aoFechar,
  aoSalvar,
  aoEditar,
}: {
  lancamento: Lancamento;
  contas: SaldoConta[];
  socios: { id: string; nome: string }[];
  aoMarcarPessoal: (l: Lancamento, categoria?: Categoria) => void;
  aoFechar: () => void;
  aoSalvar: (l: Lancamento) => void;
  aoEditar: () => void;
}) {
  const [contaId, setContaId] = useState(l.conta_id ?? (contas.length === 1 ? contas[0].id : ""));
  const [em, setEm] = useState(l.pago_em ?? l.vencimento);
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);

  async function executar(fazer: () => ReturnType<typeof conciliar>, novo: Lancamento, aviso: string) {
    setSalvando(true);
    try {
      const r = await fazer();
      if (!r.ok) return setErro(r.erro ?? "Não foi possível salvar.");
      aoSalvar(novo);
      toast.success(aviso);
      aoFechar();
    } catch {
      setErro("Falha de rede. Tente novamente.");
    } finally {
      setSalvando(false);
    }
  }

  async function marcar(socio: string | null) {
    setErro(null);
    setSalvando(true);
    try {
      const r = await marcarPessoal(l.id, socio);
      if (!r.ok) return setErro(r.erro ?? "Não foi possível salvar.");
      aoMarcarPessoal(
        { ...l, pessoal_de: socio, categoria_id: r.categoria?.id ?? null, categoria: r.categoria?.nome ?? null },
        r.categoria,
      );
      toast.success(socio ? "Marcado como gasto pessoal." : "Voltou a ser da agência. Escolha a categoria.");
      aoFechar();
    } catch {
      setErro("Falha de rede. Tente novamente.");
    } finally {
      setSalvando(false);
    }
  }

  return (
    <Janela titulo="Conciliar / revisar" aoFechar={aoFechar}>
      <p className="mt-3 text-sm text-grafite" data-dado>{l.descricao}</p>
      <p className={cn("mt-1 font-display text-lg font-bold", l.tipo === "receita" ? "text-sucesso" : "text-perigo")}>
        {l.tipo === "receita" ? "+" : "−"} {brl(l.valor_pago || l.valor)}
      </p>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <Campo rotulo="Conta">
          <Selecao autoFocus aria-label="Conta" value={contaId} onChange={(e) => setContaId(e.target.value)}>
            <option value="">Escolha…</option>
            {contas.map((c) => (
              <option key={c.id} value={c.id}>{c.nome}</option>
            ))}
          </Selecao>
        </Campo>
        <Campo rotulo="Data no banco">
          <Entrada aria-label="Data no banco" type="date" value={em} onChange={(e) => setEm(e.target.value)} />
        </Campo>
      </div>
      {l.tipo === "despesa" && socios.length > 0 && (
        <Campo
          className="mt-4"
          rotulo="De quem é este gasto?"
          dica={
            l.pessoal_de
              ? "Na agência conta como retirada de sócio."
              : "Se for pessoal, vira retirada de sócio e aparece em Minhas finanças da pessoa."
          }
        >
          <Selecao
            aria-label="De quem é este gasto?"
            value={l.pessoal_de ?? ""}
            disabled={salvando}
            onChange={(e) => marcar(e.target.value || null)}
          >
            <option value="">Da agência</option>
            {socios.map((s) => (
              <option key={s.id} value={s.id}>Pessoal de {s.nome}</option>
            ))}
          </Selecao>
        </Campo>
      )}
      {!contas.length && <p className="mt-3 text-xs text-alerta">Cadastre uma conta primeiro, em Contas e conciliação.</p>}
      {erro && <p className="mt-3 text-xs text-perigo">{erro}</p>}
      <div className="mt-5 flex flex-wrap justify-end gap-2">
        <Botao type="button" tamanho="sm" variante="contorno" onClick={aoFechar} disabled={salvando}>Cancelar</Botao>
        <Botao type="button" tamanho="sm" variante="contorno" onClick={aoEditar} disabled={salvando}>Editar valores</Botao>
        {l.conciliado_em && (
          <Botao type="button" tamanho="sm" variante="contorno" disabled={salvando} onClick={() => executar(() => desfazerConciliacao(l.id), { ...l, conciliado_em: null }, "Conciliação desfeita.")}>
            Desfazer
          </Botao>
        )}
        <Botao
          type="button"
          tamanho="sm"
          disabled={salvando || !contaId || !em}
          onClick={() =>
            executar(
              () => conciliar(l.id, contaId, em),
              { ...l, conta_id: contaId, pago_em: em, conciliado_em: new Date().toISOString() },
              "Lançamento conciliado.",
            )
          }
        >
          <Check className="size-4" />
          Conciliar
        </Botao>
      </div>
    </Janela>
  );
}
