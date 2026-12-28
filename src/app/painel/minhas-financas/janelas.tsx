"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, Loader2, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import type { ReciboLido } from "@/app/api/pessoal/ler-recibo/route";
import { Botao } from "@/components/ui/botao";
import { Campo, Entrada } from "@/components/ui/campo";
import { CampoReais } from "@/components/ui/campo-reais";
import { Sobreposicao } from "@/components/ui/sobreposicao";
import type { Resultado } from "@/lib/acoes";
import type { CategoriaPessoal, ContaPessoal, Gasto } from "@/lib/pessoal";
import { brl, cn } from "@/lib/utils";
import {
  excluirCategoriaPessoal,
  excluirContaPessoal,
  excluirGasto,
  salvarCategoriaPessoal,
  salvarContaPessoal,
  salvarGasto,
  salvarParaGastar,
  type DadosContaPessoal,
  type DadosGasto,
} from "./acoes";
import { trocarSenha } from "./acoes-senha";
import { ICONES } from "./icones";
import { CampoSenha } from "./trava";

/**
 * Moldura das janelas: sobe da base no celular, centralizada no computador.
 *
 * `excluir` pede um segundo toque no próprio botão, em vez de outra janela
 * por cima desta.
 */
function Janela({
  titulo,
  salvar,
  aoSalvar,
  excluir,
  aoFechar,
  children,
}: {
  titulo: string;
  salvar: string;
  aoSalvar: () => Promise<string | null>;
  excluir?: { aviso: string; fazer: () => Promise<string | null> };
  aoFechar: () => void;
  children: React.ReactNode;
}) {
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [confirmando, setConfirmando] = useState(false);

  useEffect(() => {
    const aoTeclar = (e: KeyboardEvent) => e.key === "Escape" && aoFechar();
    document.addEventListener("keydown", aoTeclar);
    return () => document.removeEventListener("keydown", aoTeclar);
  }, [aoFechar]);

  async function executar(fazer: () => Promise<string | null>) {
    if (ocupado) return;
    setErro(null);
    setOcupado(true);
    try {
      const falhou = await fazer();
      if (falhou) setErro(falhou);
      else aoFechar();
    } catch {
      setErro("Falha de rede. Tente novamente.");
    } finally {
      setOcupado(false);
    }
  }

  return (
    <Sobreposicao
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/65 backdrop-blur-sm sm:items-center sm:p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) aoFechar();
      }}
    >
      <form
        role="dialog"
        aria-modal="true"
        aria-label={titulo}
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          executar(aoSalvar);
        }}
        className="flex max-h-[94dvh] w-full flex-col overflow-hidden rounded-t-3xl bg-carta shadow-concha sm:max-w-md sm:rounded-xl"
      >
        <div className="flex items-center justify-between border-b border-borda px-5 py-4">
          <h2 className="font-display text-lg font-bold text-tinta">{titulo}</h2>
          <button
            type="button"
            onClick={aoFechar}
            aria-label="Fechar"
            className="foco-anel grid size-10 place-items-center rounded-full text-cinza hover:bg-nevoa hover:text-tinta"
          >
            <X className="size-5" />
          </button>
        </div>
        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-5">{children}</div>
        <div className="space-y-2 border-t border-borda p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          {erro && (
            <p role="alert" className="text-sm font-medium text-perigo">
              {erro}
            </p>
          )}
          {confirmando && excluir && <p className="text-sm text-grafite">{excluir.aviso}</p>}
          <div className="flex gap-2">
            {excluir && (
              <Botao
                type="button"
                variante={confirmando ? "perigo" : "contorno"}
                aria-label={confirmando ? "Confirmar exclusão" : "Excluir"}
                disabled={ocupado}
                onClick={() => (confirmando ? executar(excluir.fazer) : setConfirmando(true))}
              >
                <Trash2 className="size-4" />
                {confirmando && "Excluir mesmo"}
              </Botao>
            )}
            <Botao type="submit" disabled={ocupado} className="flex-1">
              {ocupado ? "Um instante…" : salvar}
            </Botao>
          </div>
        </div>
      </form>
    </Sobreposicao>
  );
}

function EscolhaCategoria({
  categorias,
  valor,
  aoMudar,
}: {
  categorias: CategoriaPessoal[];
  valor: string | null;
  aoMudar: (id: string | null) => void;
}) {
  return (
    <div role="group" aria-label="Categoria" className="grid grid-cols-3 gap-2">
      {categorias.map((c) => {
        const { Icone } = ICONES[c.icone] ?? ICONES.outros;
        const ativa = c.id === valor;
        return (
          <button
            key={c.id}
            type="button"
            aria-pressed={ativa}
            onClick={() => aoMudar(ativa ? null : c.id)}
            className={cn(
              "foco-anel flex min-h-18 flex-col items-center justify-center gap-1.5 rounded-xl border px-1.5 py-2 text-center text-xs font-semibold transition-colors",
              ativa
                ? "border-mrg-500 bg-mrg-500/15 text-acento-forte"
                : "border-borda bg-nevoa text-grafite hover:border-borda-forte",
            )}
          >
            <Icone className="size-5" />
            <span className="line-clamp-2 break-words">{c.nome}</span>
          </button>
        );
      })}
    </div>
  );
}

const erroDe = (r: Resultado) => (r.ok ? null : (r.erro ?? "Não foi possível salvar."));

export function JanelaGasto({
  inicial,
  categorias,
  aoFechar,
  aoSalvar,
  aoExcluir,
}: {
  inicial: DadosGasto;
  categorias: CategoriaPessoal[];
  aoFechar: () => void;
  aoSalvar: (g: Gasto) => void;
  aoExcluir: (id: string) => void;
}) {
  const [d, setD] = useState(inicial);
  const mudar = (x: Partial<DadosGasto>) => setD((a) => ({ ...a, ...x }));
  const [lendo, setLendo] = useState(false);
  /* Muda quando a foto preenche o valor: o campo guarda o próprio texto. */
  const [leitura, setLeitura] = useState(0);
  const foto = useRef<HTMLInputElement>(null);
  const { id } = inicial;

  async function ler(arquivo: File | undefined) {
    if (!arquivo) return;
    setLendo(true);
    try {
      const corpo = new FormData();
      corpo.append("arquivo", arquivo);
      const r = await fetch("/api/pessoal/ler-recibo", { method: "POST", body: corpo });
      const j = (await r.json().catch(() => ({}))) as { erro?: string; recibo?: ReciboLido };
      if (!r.ok || !j.recibo) {
        toast.error(j.erro ?? "Não consegui ler o recibo. Digite o valor.");
        return;
      }
      const { recibo } = j;
      setD((a) => ({ ...a, ...recibo, categoria_id: recibo.categoria_id ?? a.categoria_id }));
      setLeitura((n) => n + 1);
      toast.success("Recibo lido. Confira e salve.");
    } catch {
      toast.error("Falha de rede. Digite o valor.");
    } finally {
      setLendo(false);
      if (foto.current) foto.current.value = "";
    }
  }

  return (
    <Janela
      titulo={id ? "Editar gasto" : "Novo gasto"}
      salvar="Salvar gasto"
      aoFechar={aoFechar}
      aoSalvar={async () => {
        if (lendo) return "Espere a leitura do recibo terminar.";
        const r = await salvarGasto(d);
        if (r.ok && r.item) {
          aoSalvar(r.item);
          toast.success("Gasto salvo.");
        }
        return erroDe(r);
      }}
      excluir={
        id
          ? {
              aviso: d.conta_id
                ? "A conta fixa volta para a lista do que falta pagar."
                : "Este gasto sai do seu mês.",
              fazer: async () => {
                const r = await excluirGasto(id);
                if (r.ok) aoExcluir(id);
                return erroDe(r);
              },
            }
          : undefined
      }
    >
      <CampoReais
        key={leitura}
        grande
        autoFocus
        rotulo="Quanto foi?"
        valor={d.valor}
        aoMudar={(valor) => mudar({ valor })}
      />
      {!id && (
        <>
          <input
            ref={foto}
            type="file"
            accept="image/*,application/pdf"
            className="sr-only"
            tabIndex={-1}
            aria-label="Foto do recibo"
            onChange={(e) => ler(e.target.files?.[0])}
          />
          <Botao
            type="button"
            variante="contorno"
            largura="cheia"
            disabled={lendo}
            onClick={() => foto.current?.click()}
          >
            {lendo ? <Loader2 className="size-4 animate-spin" /> : <Camera className="size-4" />}
            {lendo ? "Lendo o recibo…" : "Preencher com foto do recibo"}
          </Botao>
        </>
      )}
      <Campo rotulo="Com o quê?">
        <EscolhaCategoria
          categorias={categorias}
          valor={d.categoria_id}
          aoMudar={(categoria_id) => mudar({ categoria_id })}
        />
      </Campo>
      <div className="grid grid-cols-2 gap-3">
        <Campo rotulo="Descrição (opcional)">
          <Entrada
            aria-label="Descrição"
            maxLength={120}
            value={d.descricao}
            onChange={(e) => mudar({ descricao: e.target.value })}
            placeholder="Ex.: Feira"
          />
        </Campo>
        <Campo rotulo="Quando">
          <Entrada
            type="date"
            aria-label="Quando"
            value={d.data}
            onChange={(e) => mudar({ data: e.target.value })}
          />
        </Campo>
      </div>
    </Janela>
  );
}

export type DadosRecebimento = {
  id: string | null;
  descricao: string;
  valor: number;
  data: string;
  /** Todo mês: guarda a renda, e cada "Recebi" vira um recebimento. */
  fixo: boolean;
};

export function JanelaRecebimento({
  inicial,
  aoFechar,
  aoSalvarAvulso,
  aoSalvarFixo,
  aoExcluir,
}: {
  inicial: DadosRecebimento;
  aoFechar: () => void;
  aoSalvarAvulso: (g: Gasto) => void;
  aoSalvarFixo: (c: ContaPessoal) => void;
  aoExcluir: (id: string, fixo: boolean) => void;
}) {
  const [d, setD] = useState(inicial);
  const mudar = (x: Partial<DadosRecebimento>) => setD((a) => ({ ...a, ...x }));
  const { id } = inicial;

  async function salvar() {
    const comum = { id, descricao: d.descricao, valor: d.valor, categoria_id: null, entrada: true };
    if (d.fixo) {
      const r = await salvarContaPessoal({ ...comum, primeiro_vencimento: d.data, parcelas: null });
      if (r.ok && r.item) aoSalvarFixo(r.item);
      return r;
    }
    const r = await salvarGasto({ ...comum, data: d.data, conta_id: null, mes_conta: null, lancamento_id: null });
    if (r.ok && r.item) aoSalvarAvulso(r.item);
    return r;
  }

  return (
    <Janela
      titulo={id ? (d.fixo ? "Editar renda fixa" : "Editar recebimento") : "Novo recebimento"}
      salvar="Salvar recebimento"
      aoFechar={aoFechar}
      aoSalvar={async () => {
        const r = await salvar();
        if (r.ok) toast.success("Recebimento salvo.");
        return erroDe(r);
      }}
      excluir={
        id
          ? {
              aviso: d.fixo
                ? "Ela não aparece mais nos próximos meses. O que você já recebeu continua anotado."
                : "Este recebimento sai do seu mês.",
              fazer: async () => {
                const r = await (d.fixo ? excluirContaPessoal(id) : excluirGasto(id));
                if (r.ok) aoExcluir(id, d.fixo);
                return erroDe(r);
              },
            }
          : undefined
      }
    >
      <CampoReais grande autoFocus rotulo="Quanto é?" valor={d.valor} aoMudar={(valor) => mudar({ valor })} />
      {!id && (
        <div role="group" aria-label="Repetição" className="grid grid-cols-2 gap-1 rounded-xl border border-borda bg-nevoa p-1">
          {[
            { v: false, r: "Uma vez" },
            { v: true, r: "Todo mês" },
          ].map((o) => (
            <button
              key={o.r}
              type="button"
              aria-pressed={d.fixo === o.v}
              onClick={() => mudar({ fixo: o.v })}
              className={cn(
                "foco-anel h-10 rounded-lg text-sm font-semibold",
                d.fixo === o.v
                  ? "bg-carta text-acento-forte shadow-card ring-1 ring-borda-forte"
                  : "text-cinza hover:text-tinta",
              )}
            >
              {o.r}
            </button>
          ))}
        </div>
      )}
      <Campo rotulo="De onde vem?">
        <Entrada
          aria-label="De onde vem?"
          maxLength={120}
          value={d.descricao}
          onChange={(e) => mudar({ descricao: e.target.value })}
          placeholder="Ex.: Pró-labore, aluguel, venda"
        />
      </Campo>
      <Campo
        rotulo={d.fixo ? (id ? "Desde quando" : "Próximo dia que cai") : "Quando caiu"}
        dica={d.fixo ? "Volta sozinho todo mês nesse dia. Quando o dinheiro cair, toque em “Recebi”." : undefined}
      >
        <Entrada type="date" aria-label="Quando" value={d.data} onChange={(e) => mudar({ data: e.target.value })} />
      </Campo>
    </Janela>
  );
}

export function JanelaConta({
  inicial,
  categorias,
  aoFechar,
  aoSalvar,
  aoExcluir,
}: {
  inicial: DadosContaPessoal;
  categorias: CategoriaPessoal[];
  aoFechar: () => void;
  aoSalvar: (c: ContaPessoal) => void;
  aoExcluir: (id: string) => void;
}) {
  const [d, setD] = useState(inicial);
  const mudar = (x: Partial<DadosContaPessoal>) => setD((a) => ({ ...a, ...x }));
  const [parcelas, setParcelas] = useState(String(inicial.parcelas ?? ""));
  const parcelada = d.parcelas !== null;
  const { id } = inicial;

  return (
    <Janela
      titulo={id ? "Editar conta" : "Nova conta"}
      salvar="Salvar conta"
      aoFechar={aoFechar}
      aoSalvar={async () => {
        const r = await salvarContaPessoal(d);
        if (r.ok && r.item) {
          aoSalvar(r.item);
          toast.success("Conta salva.");
        }
        return erroDe(r);
      }}
      excluir={
        id
          ? {
              aviso: "Ela não aparece mais nos próximos meses. O que você já pagou continua nos gastos.",
              fazer: async () => {
                const r = await excluirContaPessoal(id);
                if (r.ok) aoExcluir(id);
                return erroDe(r);
              },
            }
          : undefined
      }
    >
      <Campo rotulo="Que conta é?">
        <Entrada
          autoFocus
          aria-label="Que conta é?"
          maxLength={120}
          value={d.descricao}
          onChange={(e) => mudar({ descricao: e.target.value })}
          placeholder="Ex.: Aluguel, Internet, Geladeira"
        />
      </Campo>
      <div role="group" aria-label="Repetição" className="grid grid-cols-2 gap-1 rounded-xl border border-borda bg-nevoa p-1">
        {[
          { v: false, r: "Todo mês" },
          { v: true, r: "Parcelada" },
        ].map((o) => (
          <button
            key={o.r}
            type="button"
            aria-pressed={parcelada === o.v}
            onClick={() => mudar({ parcelas: o.v ? Number(parcelas) || 0 : null })}
            className={cn(
              "foco-anel h-10 rounded-lg text-sm font-semibold",
              parcelada === o.v
                ? "bg-carta text-acento-forte shadow-card ring-1 ring-borda-forte"
                : "text-cinza hover:text-tinta",
            )}
          >
            {o.r}
          </button>
        ))}
      </div>
      <CampoReais
        rotulo={parcelada ? "Valor de cada parcela" : "Valor por mês"}
        valor={d.valor}
        aoMudar={(valor) => mudar({ valor })}
      />
      <div className="grid grid-cols-2 items-start gap-3">
        <Campo rotulo={parcelada ? "Vencimento da 1ª" : id ? "Primeiro vencimento" : "Próximo vencimento"}>
          <Entrada
            type="date"
            aria-label="Vencimento"
            value={d.primeiro_vencimento}
            onChange={(e) => mudar({ primeiro_vencimento: e.target.value })}
          />
        </Campo>
        {parcelada && (
          <Campo rotulo="Quantas parcelas">
            <Entrada
              aria-label="Quantas parcelas"
              inputMode="numeric"
              value={parcelas}
              onChange={(e) => {
                const so = e.target.value.replace(/\D/g, "").slice(0, 3);
                setParcelas(so);
                mudar({ parcelas: Number(so) });
              }}
              placeholder="Ex.: 10"
            />
          </Campo>
        )}
      </div>
      <Campo rotulo="Categoria">
        <EscolhaCategoria
          categorias={categorias}
          valor={d.categoria_id}
          aoMudar={(categoria_id) => mudar({ categoria_id })}
        />
      </Campo>
    </Janela>
  );
}

export function JanelaCategoria({
  inicial,
  aoFechar,
  aoSalvar,
  aoExcluir,
}: {
  inicial: Omit<CategoriaPessoal, "id"> & { id: string | null };
  aoFechar: () => void;
  aoSalvar: (c: CategoriaPessoal) => void;
  aoExcluir: (id: string) => void;
}) {
  const [d, setD] = useState(inicial);
  const { id } = inicial;
  return (
    <Janela
      titulo={id ? "Editar categoria" : "Nova categoria"}
      salvar="Salvar categoria"
      aoFechar={aoFechar}
      aoSalvar={async () => {
        const r = await salvarCategoriaPessoal(d);
        if (r.ok && r.item) aoSalvar(r.item);
        return erroDe(r);
      }}
      excluir={
        id
          ? {
              aviso: "Os gastos dela continuam na lista, sem categoria.",
              fazer: async () => {
                const r = await excluirCategoriaPessoal(id);
                if (r.ok) aoExcluir(id);
                return erroDe(r);
              },
            }
          : undefined
      }
    >
      <Campo rotulo="Nome">
        <Entrada
          autoFocus
          aria-label="Nome"
          maxLength={40}
          value={d.nome}
          onChange={(e) => setD((a) => ({ ...a, nome: e.target.value }))}
          placeholder="Ex.: Academia"
        />
      </Campo>
      <CampoReais
        rotulo="Limite por mês (opcional)"
        dica="A barra fica amarela perto do limite e vermelha quando passa."
        valor={d.limite ?? 0}
        aoMudar={(v) => setD((a) => ({ ...a, limite: v || null }))}
        placeholder="Sem limite"
      />
      <Campo rotulo="Ícone">
        <div role="group" aria-label="Ícone" className="grid grid-cols-8 gap-1.5">
          {Object.entries(ICONES).map(([chave, { rotulo, Icone }]) => (
            <button
              key={chave}
              type="button"
              aria-label={rotulo}
              aria-pressed={d.icone === chave}
              onClick={() => setD((a) => ({ ...a, icone: chave }))}
              className={cn(
                "foco-anel grid aspect-square place-items-center rounded-lg border",
                d.icone === chave
                  ? "border-mrg-500 bg-mrg-500/15 text-acento-forte"
                  : "border-borda bg-nevoa text-cinza hover:text-tinta",
              )}
            >
              <Icone className="size-4" />
            </button>
          ))}
        </div>
      </Campo>
    </Janela>
  );
}

export function JanelaParaGastar({
  valor,
  recebe,
  aoFechar,
  aoSalvar,
}: {
  valor: number | null;
  /** O que entra neste mês, contando o que ainda vai cair. */
  recebe: number;
  aoFechar: () => void;
  aoSalvar: (v: number | null) => void;
}) {
  const [v, setV] = useState(valor ?? 0);
  const [automatico, setAutomatico] = useState(valor === null && recebe > 0);
  return (
    <Janela
      titulo="Quanto você tem por mês"
      salvar="Salvar"
      aoFechar={aoFechar}
      aoSalvar={async () => {
        const novo = automatico ? null : v;
        const r = await salvarParaGastar(novo);
        if (r.ok) aoSalvar(novo);
        return erroDe(r);
      }}
    >
      <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-borda bg-nevoa p-3">
        <input
          type="checkbox"
          checked={automatico}
          onChange={(e) => setAutomatico(e.target.checked)}
          className="mt-0.5 size-5 shrink-0 accent-mrg-500"
        />
        <span className="text-sm">
          <span className="block font-semibold text-tinta">Usar tudo o que eu recebo</span>
          <span className="block text-cinza">
            {recebe > 0 ? `Neste mês, ${brl(recebe)}.` : "Anote um recebimento para começar a contar."}
          </span>
        </span>
      </label>
      {!automatico && (
        <CampoReais
          grande
          rotulo="Para gastar no mês"
          dica="Se quer guardar uma parte, ponha aqui só o que pode gastar. Vale para todos os meses."
          valor={v}
          aoMudar={setV}
        />
      )}
    </Janela>
  );
}

export function JanelaSenha({ aoFechar }: { aoFechar: () => void }) {
  const [atual, setAtual] = useState("");
  const [nova, setNova] = useState("");
  const [repetida, setRepetida] = useState("");
  return (
    <Janela
      titulo="Trocar a senha"
      salvar="Trocar senha"
      aoFechar={aoFechar}
      aoSalvar={async () => {
        if (nova !== repetida) return "As duas senhas novas estão diferentes.";
        const r = await trocarSenha(atual, nova);
        if (r.ok) toast.success("Senha trocada.");
        return erroDe(r);
      }}
    >
      <CampoSenha autoFocus rotulo="Senha atual" valor={atual} aoMudar={setAtual} />
      <CampoSenha rotulo="Nova senha" valor={nova} aoMudar={setNova} dica="Pelo menos 6 caracteres." />
      <CampoSenha rotulo="Repita a nova senha" valor={repetida} aoMudar={setRepetida} />
    </Janela>
  );
}
