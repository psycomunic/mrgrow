"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Check, ChevronDown, Loader2, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { cn, slugificar } from "@/lib/utils";

export type ItemLista = {
  valor: string;
  rotulo: string;
  /** Sem lápis nem lixeira: opção do sistema, e não da equipe. */
  fixo?: boolean;
};
export type GrupoLista = { chave: string; titulo?: string; itens: ItemLista[] };

/** Devolve a mensagem de erro, ou `null` quando deu certo. */
type Resposta = Promise<string | null>;

/**
 * Lista de escolha com busca, no lugar do `<select>` do navegador.
 *
 * Existe porque o nativo não deixa procurar, nem criar ou renomear uma
 * opção sem sair do formulário. A lista abre no fluxo do próprio modal
 * (absoluta, sem portal): assim ela rola junto e não se descola do campo
 * quando o teclado do celular sobe.
 */
export function ListaEscolha({
  rotulo,
  valor,
  grupos,
  vazio,
  aoMudar,
  nova,
  aoCriar,
  aoRenomear,
  aoExcluir,
}: {
  rotulo: string;
  valor: string | null;
  grupos: GrupoLista[];
  /** Texto da opção que limpa o campo. */
  vazio: string;
  aoMudar: (valor: string | null) => void;
  /** "Nova categoria", "Novo cliente"… */
  nova?: string;
  aoCriar?: (nome: string) => Resposta;
  aoRenomear?: (valor: string, nome: string) => Resposta;
  aoExcluir?: (item: ItemLista) => void;
}) {
  const id = useId();
  const [aberta, setAberta] = useState(false);
  const [busca, setBusca] = useState("");
  const [ativo, setAtivo] = useState(0);
  const [renomeando, setRenomeando] = useState<{ valor: string; nome: string } | null>(null);
  const [pedindoNome, setPedindoNome] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const raiz = useRef<HTMLDivElement>(null);
  const gatilho = useRef<HTMLButtonElement>(null);
  const campoBusca = useRef<HTMLInputElement>(null);
  const painel = useRef<HTMLDivElement>(null);

  const termo = slugificar(busca);
  const achados = grupos
    .map((g) => ({
      ...g,
      itens: g.itens.filter(
        (i) => !termo || slugificar(`${i.rotulo} ${g.titulo ?? ""}`).includes(termo),
      ),
    }))
    .filter((g) => g.itens.length);
  const planos = achados.flatMap((g) => g.itens);
  const escolhido = grupos.flatMap((g) => g.itens).find((i) => i.valor === valor);
  const nome = busca.trim();
  const existe = planos.some((i) => slugificar(i.rotulo) === termo);
  const podeCriar = !!aoCriar && !!nome && !existe;
  /* A linha de limpar só ocupa a posição 0 quando não há busca. */
  const deslocamento = termo ? 0 : 1;
  const total = planos.length + deslocamento + (podeCriar ? 1 : 0);

  useEffect(() => {
    if (!aberta) return;
    painel.current?.scrollIntoView({ block: "nearest" });
    const fora = (e: PointerEvent) => {
      if (!raiz.current?.contains(e.target as Node)) setAberta(false);
    };
    document.addEventListener("pointerdown", fora);
    return () => document.removeEventListener("pointerdown", fora);
  }, [aberta]);

  useEffect(() => {
    if (aberta) document.getElementById(`${id}-${ativo}`)?.scrollIntoView({ block: "nearest" });
  }, [aberta, ativo, id]);

  function abrir() {
    setBusca("");
    setErro(null);
    setRenomeando(null);
    setPedindoNome(false);
    const i = grupos.flatMap((g) => g.itens).findIndex((x) => x.valor === valor);
    setAtivo(i + 1);
    setAberta(true);
  }

  function fechar() {
    setAberta(false);
    gatilho.current?.focus();
  }

  function escolher(v: string | null) {
    aoMudar(v);
    fechar();
  }

  async function executar(acao: () => Resposta, depois: () => void) {
    if (ocupado) return;
    setErro(null);
    setOcupado(true);
    try {
      const falhou = await acao();
      if (falhou) setErro(falhou);
      else depois();
    } catch {
      setErro("Falha de rede. Tente novamente.");
    } finally {
      setOcupado(false);
    }
  }

  const criar = () => aoCriar && executar(() => aoCriar(nome), fechar);
  const gravarNome = () =>
    renomeando &&
    aoRenomear &&
    executar(
      () => aoRenomear(renomeando.valor, renomeando.nome.trim()),
      () => {
        setRenomeando(null);
        campoBusca.current?.focus();
      },
    );

  function aoTeclar(e: React.KeyboardEvent) {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (total) setAtivo((a) => (a + (e.key === "ArrowDown" ? 1 : -1) + total) % total);
    } else if (e.key === "Enter") {
      /* Sem isto o Enter enviaria o formulário em volta. */
      e.preventDefault();
      if (ativo < deslocamento) return escolher(null);
      const item = planos[ativo - deslocamento];
      if (item) escolher(item.valor);
      else if (podeCriar) criar();
    }
  }

  const linha =
    "flex w-full min-w-0 items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm text-tinta";

  return (
    <div
      ref={raiz}
      className="relative"
      onKeyDown={(e) => {
        /* Esc fecha a lista, e não o modal em volta. */
        if (e.key !== "Escape" || !aberta) return;
        e.stopPropagation();
        if (renomeando) setRenomeando(null);
        else fechar();
      }}
      onBlur={(e) => {
        if (e.relatedTarget && !raiz.current?.contains(e.relatedTarget)) setAberta(false);
      }}
    >
      <button
        ref={gatilho}
        type="button"
        aria-label={`${rotulo}: ${escolhido?.rotulo ?? vazio}`}
        aria-haspopup="listbox"
        aria-expanded={aberta}
        onClick={() => (aberta ? fechar() : abrir())}
        className={cn(
          "foco-anel flex h-11 w-full items-center gap-2 rounded-md border bg-nevoa px-3.5 text-left text-sm transition-colors hover:border-borda-forte",
          aberta ? "border-mrg-500/60" : "border-borda",
        )}
      >
        <span className={cn("min-w-0 flex-1 truncate", escolhido ? "text-tinta" : "text-cinza")}>
          {escolhido?.rotulo ?? vazio}
        </span>
        <ChevronDown
          aria-hidden
          className={cn("size-4 shrink-0 text-cinza transition-transform", aberta && "rotate-180")}
        />
      </button>

      {aberta && (
        <div
          ref={painel}
          className="absolute inset-x-0 top-full z-30 mt-1.5 scroll-m-3 overflow-hidden rounded-xl border border-borda-forte bg-carta shadow-concha"
        >
          <div className="relative border-b border-borda">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-cinza" />
            {/* 16px no celular: abaixo disso o iPhone dá zoom ao focar. */}
            <input
              ref={campoBusca}
              autoFocus
              role="combobox"
              aria-label={`Buscar em ${rotulo}`}
              aria-expanded
              aria-controls={`${id}-lista`}
              aria-activedescendant={`${id}-${ativo}`}
              autoComplete="off"
              maxLength={80}
              value={busca}
              onChange={(e) => {
                setBusca(e.target.value);
                setErro(null);
                /* Digitando, o primeiro resultado já fica pronto no Enter. */
                setAtivo(e.target.value.trim() ? 0 : 1);
              }}
              onKeyDown={aoTeclar}
              placeholder={pedindoNome ? "Digite o nome…" : aoCriar ? "Buscar ou criar…" : "Buscar…"}
              className="h-11 w-full bg-transparent pr-3 pl-9 text-base text-tinta outline-none placeholder:text-cinza sm:text-sm"
            />
          </div>

          <div
            id={`${id}-lista`}
            role="listbox"
            aria-label={rotulo}
            className="max-h-60 overflow-y-auto overscroll-contain p-1.5"
          >
            {!termo && (
              <button
                type="button"
                id={`${id}-0`}
                role="option"
                aria-selected={!valor}
                tabIndex={-1}
                onClick={() => escolher(null)}
                className={cn(linha, "text-cinza hover:bg-nevoa", ativo === 0 && "bg-nevoa")}
              >
                {vazio}
              </button>
            )}

            {achados.map((g) => (
              <div key={g.chave} role="group" aria-label={g.titulo}>
                {g.titulo && (
                  <p className="px-2.5 pt-2.5 pb-1 text-[11px] font-bold tracking-wide text-cinza uppercase">
                    {g.titulo}
                  </p>
                )}
                {g.itens.map((i) => {
                  const n = planos.indexOf(i) + deslocamento;
                  if (renomeando?.valor === i.valor) {
                    return (
                      <div key={i.valor} className="flex items-center gap-1 p-1">
                        <input
                          autoFocus
                          aria-label={`Novo nome de ${i.rotulo}`}
                          maxLength={80}
                          value={renomeando.nome}
                          onChange={(e) => setRenomeando({ valor: i.valor, nome: e.target.value })}
                          onKeyDown={(e) => {
                            if (e.key !== "Enter") return;
                            e.preventDefault();
                            gravarNome();
                          }}
                          className="foco-anel h-9 min-w-0 flex-1 rounded-lg border border-mrg-500/60 bg-nevoa px-2.5 text-base text-tinta sm:text-sm"
                        />
                        <button
                          type="button"
                          aria-label="Salvar nome"
                          disabled={ocupado}
                          onClick={gravarNome}
                          className="foco-anel grid size-9 shrink-0 place-items-center rounded-lg bg-mrg-600 text-white"
                        >
                          {ocupado ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />}
                        </button>
                      </div>
                    );
                  }
                  return (
                    <div
                      key={i.valor}
                      className={cn(
                        "group flex items-center rounded-lg hover:bg-nevoa",
                        ativo === n && "bg-nevoa",
                      )}
                    >
                      <button
                        type="button"
                        id={`${id}-${n}`}
                        role="option"
                        aria-selected={i.valor === valor}
                        tabIndex={-1}
                        onClick={() => escolher(i.valor)}
                        className={cn(linha, "flex-1")}
                      >
                        <Check
                          className={cn(
                            "size-4 shrink-0 text-acento-forte",
                            i.valor !== valor && "invisible",
                          )}
                        />
                        <span className="min-w-0 break-words">{i.rotulo}</span>
                      </button>
                      {!i.fixo && aoRenomear && (
                        <button
                          type="button"
                          aria-label={`Renomear ${i.rotulo}`}
                          title="Renomear"
                          onClick={() => {
                            setErro(null);
                            setRenomeando({ valor: i.valor, nome: i.rotulo });
                          }}
                          className="foco-anel grid size-9 shrink-0 place-items-center rounded-lg text-cinza hover:text-tinta"
                        >
                          <Pencil className="size-3.5" />
                        </button>
                      )}
                      {!i.fixo && aoExcluir && (
                        <button
                          type="button"
                          aria-label={`Excluir ${i.rotulo}`}
                          title="Excluir"
                          onClick={() => {
                            setAberta(false);
                            aoExcluir(i);
                          }}
                          className="foco-anel grid size-9 shrink-0 place-items-center rounded-lg text-cinza hover:text-perigo"
                        >
                          <Trash2 className="size-3.5" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            ))}

            {!planos.length && !podeCriar && (
              <p className="px-2.5 py-3 text-xs text-cinza">
                {termo ? "Nada encontrado." : "Nada cadastrado ainda."}
              </p>
            )}
          </div>

          {erro && (
            <p role="alert" className="border-t border-borda px-3 py-2 text-xs text-perigo">
              {erro}
            </p>
          )}

          {aoCriar && !(nome && existe) && (
            <button
              type="button"
              id={podeCriar ? `${id}-${total - 1}` : undefined}
              disabled={ocupado}
              onClick={() => {
                if (podeCriar) return criar();
                setPedindoNome(true);
                campoBusca.current?.focus();
              }}
              className={cn(
                "foco-anel flex w-full items-center gap-2 border-t border-borda px-3.5 py-3 text-left text-sm font-semibold text-acento-forte hover:bg-nevoa",
                podeCriar && ativo === total - 1 && "bg-nevoa",
              )}
            >
              {ocupado ? (
                <Loader2 className="size-4 shrink-0 animate-spin" />
              ) : (
                <Plus className="size-4 shrink-0" />
              )}
              <span className="min-w-0 truncate">{podeCriar ? `Criar “${nome}”` : nova}</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
