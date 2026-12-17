"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Grid3x3,
  KanbanSquare,
  List,
  Plus,
  Search,
  Sparkles,
  Target,
} from "lucide-react";
import {
  CANAIS_CONTEUDO,
  ETAPAS_CONTEUDO,
  FORMATOS_CONTEUDO,
  OBJETIVOS_CONTEUDO,
  PILARES_CONTEUDO,
  TEMPLATES_ROTEIRO,
  type Conteudo,
  type EtapaConteudo,
  type FormatoConteudo,
  type MetaConteudoCliente,
} from "@/lib/conteudo-dados";
import { ChipsComOutro, SelecaoComOutro } from "@/components/ui/selecao-com-outro";
import type { ClienteSimples, MembroEquipe } from "@/lib/conteudo";
import { criarConteudo, moverEtapaConteudo, reagendarConteudo, salvarMetaConteudo } from "./acoes";
import { FichaConteudo } from "./ficha-conteudo";

type Visao = "kanban" | "calendario" | "grid" | "lista";

const MESES_PT = [
  "Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho",
  "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro",
];
const DIAS_SEMANA = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

function dataCurtaBR(iso: string | null) {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export function CentralConteudo({
  iniciais,
  clientes,
  equipe,
  metasIniciais,
}: {
  iniciais: Conteudo[];
  clientes: ClienteSimples[];
  equipe: MembroEquipe[];
  metasIniciais: MetaConteudoCliente[];
}) {
  const router = useRouter();
  const [pendente, iniciar] = useTransition();
  const [conteudos, setConteudos] = useState<Conteudo[]>(iniciais);
  const [metas, setMetas] = useState<MetaConteudoCliente[]>(metasIniciais);

  const [visao, setVisao] = useState<Visao>("kanban");
  const [clienteFiltro, setClienteFiltro] = useState<string>("todos");
  const [formatoFiltro, setFormatoFiltro] = useState<string>("todos");
  const [canalFiltro, setCanalFiltro] = useState<string>("todos");
  const [busca, setBusca] = useState("");

  const [abertoId, setAbertoId] = useState<string | null>(null);
  const [arrastandoId, setArrastandoId] = useState<string | null>(null);

  // Estado do calendário
  const agora = new Date();
  const [mesCal, setMesCal] = useState(agora.getMonth());
  const [anoCal, setAnoCal] = useState(agora.getFullYear());

  // Modal de criação completa
  const [modalCriar, setModalCriar] = useState(false);
  const [novoTitulo, setNovoTitulo] = useState("");
  const [novoClienteId, setNovoClienteId] = useState("");
  const [novaEtapa, setNovaEtapa] = useState<EtapaConteudo>("ideias");
  const [novoFormato, setNovoFormato] = useState<FormatoConteudo>("reels");
  const [novosCanais, setNovosCanais] = useState<string[]>(["instagram_reels"]);
  const [novoPilar, setNovoPilar] = useState("autoridade");
  const [novoObjetivo, setNovoObjetivo] = useState("");
  const [novaDataPub, setNovaDataPub] = useState("");
  const [novoPrazo, setNovoPrazo] = useState("");
  const [novoSocialId, setNovoSocialId] = useState("");
  const [novoEditorId, setNovoEditorId] = useState("");
  const [novoDesignerId, setNovoDesignerId] = useState("");
  const [novoGancho, setNovoGancho] = useState("");
  const [novoRoteiro, setNovoRoteiro] = useState("");
  const [novoLinkBrutos, setNovoLinkBrutos] = useState("");
  const [templateEscolhido, setTemplateEscolhido] = useState("");

  // Modal de meta mensal do cliente
  const [editandoMeta, setEditandoMeta] = useState(false);
  const [metaForm, setMetaForm] = useState<MetaConteudoCliente>({
    cliente_id: "",
    reels_mes: 8,
    carrosseis_mes: 4,
    estaticos_mes: 4,
    stories_mes: 20,
    criativos_ads_mes: 4,
  });

  const filtrados = useMemo(() => {
    const q = busca.trim().toLowerCase();
    return conteudos.filter((c) => {
      if (clienteFiltro !== "todos" && c.cliente_id !== clienteFiltro) return false;
      if (formatoFiltro !== "todos" && c.formato !== formatoFiltro) return false;
      if (canalFiltro !== "todos" && !c.canais.includes(canalFiltro)) return false;
      if (q && !`${c.titulo} ${c.cliente_nome ?? ""} ${c.gancho ?? ""}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [conteudos, clienteFiltro, formatoFiltro, canalFiltro, busca]);

  const aberto = conteudos.find((c) => c.id === abertoId) ?? null;

  // Meta do cliente selecionado
  const metaClienteAtivo =
    clienteFiltro !== "todos"
      ? metas.find((m) => m.cliente_id === clienteFiltro) ?? {
          cliente_id: clienteFiltro,
          reels_mes: 8,
          carrosseis_mes: 4,
          estaticos_mes: 4,
          stories_mes: 20,
          criativos_ads_mes: 4,
        }
      : null;

  const entregasMesCliente = useMemo(() => {
    if (clienteFiltro === "todos") return null;
    const prefixo = `${anoCal}-${String(mesCal + 1).padStart(2, "0")}`;
    const doMes = conteudos.filter(
      (c) =>
        c.cliente_id === clienteFiltro &&
        ((c.data_publicacao && c.data_publicacao.startsWith(prefixo)) ||
          (!c.data_publicacao && c.criado_em.startsWith(prefixo))),
    );
    return {
      reels: doMes.filter((c) => c.formato === "reels" || c.formato === "tiktok").length,
      carrosseis: doMes.filter((c) => c.formato === "carrossel").length,
      estaticos: doMes.filter((c) => c.formato === "estatico").length,
      stories: doMes.filter((c) => c.formato === "stories").length,
      ads: doMes.filter((c) => c.formato === "criativo_ads").length,
    };
  }, [conteudos, clienteFiltro, anoCal, mesCal]);

  function abrirModalCriar(etapaInicial: EtapaConteudo = "ideias", dataIso?: string) {
    setNovaEtapa(etapaInicial);
    setNovoClienteId(clienteFiltro !== "todos" ? clienteFiltro : "");
    setNovaDataPub(dataIso ? `${dataIso}T12:00` : "");
    setNovoPrazo("");
    setNovoTitulo("");
    setNovoObjetivo("");
    setNovoGancho("");
    setNovoRoteiro("");
    setNovoLinkBrutos("");
    setNovosCanais(["instagram_reels"]);
    setTemplateEscolhido("");
    setModalCriar(true);
  }

  function aoCriar(e: React.FormEvent) {
    e.preventDefault();
    const tpl = TEMPLATES_ROTEIRO.find((t) => t.id === templateEscolhido);
    iniciar(async () => {
      const res = await criarConteudo({
        titulo: novoTitulo,
        cliente_id: novoClienteId || null,
        etapa: novaEtapa,
        formato: novoFormato,
        canais: novosCanais.length ? novosCanais : ["instagram_reels"],
        pilar: novoPilar,
        objetivo: novoObjetivo || null,
        data_publicacao: novaDataPub ? new Date(novaDataPub).toISOString() : null,
        prazo_entrega: novoPrazo || null,
        gancho: novoGancho.trim() || tpl?.gancho || null,
        roteiro: novoRoteiro.trim() || tpl?.roteiro || null,
        cta: tpl?.cta ?? null,
        link_brutos: novoLinkBrutos.trim() || null,
        social_media_id: novoSocialId || null,
        editor_id: novoEditorId || null,
        designer_id: novoDesignerId || null,
      });

      if (!res.ok) {
        toast.error(res.erro ?? "Não foi possível criar.");
        return;
      }

      toast.success("Conteúdo criado!");
      setModalCriar(false);
      router.refresh();
    });
  }

  function aoSoltarNaEtapa(etapaDestino: EtapaConteudo) {
    if (!arrastandoId) return;
    const id = arrastandoId;
    setArrastandoId(null);
    const anterior = conteudos;
    setConteudos((prev) =>
      prev.map((c) => (c.id === id ? { ...c, etapa: etapaDestino } : c)),
    );
    iniciar(async () => {
      const res = await moverEtapaConteudo(id, etapaDestino);
      if (!res.ok) {
        setConteudos(anterior);
        toast.error(res.erro ?? "Erro ao mover card.");
      }
    });
  }

  function aoSoltarNoDia(diaStr: string) {
    if (!arrastandoId) return;
    const id = arrastandoId;
    setArrastandoId(null);
    const novaIso = new Date(`${diaStr}T12:00:00`).toISOString();
    const anterior = conteudos;
    setConteudos((prev) =>
      prev.map((c) => (c.id === id ? { ...c, data_publicacao: novaIso } : c)),
    );
    iniciar(async () => {
      const res = await reagendarConteudo(id, novaIso);
      if (!res.ok) {
        setConteudos(anterior);
        toast.error(res.erro ?? "Erro ao reagendar.");
      } else {
        toast.success(`Reagendado para ${diaStr.split("-").reverse().join("/")}`);
      }
    });
  }

  function aoSalvarMeta(e: React.FormEvent) {
    e.preventDefault();
    iniciar(async () => {
      const res = await salvarMetaConteudo(metaForm);
      if (!res.ok) {
        toast.error(res.erro ?? "Erro ao salvar meta.");
        return;
      }
      setMetas((prev) => [
        ...prev.filter((m) => m.cliente_id !== metaForm.cliente_id),
        metaForm,
      ]);
      setEditandoMeta(false);
      toast.success("Meta mensal do cliente salva!");
    });
  }

  // Dias do calendário mensal
  const diasCalendario = useMemo(() => {
    const primeiroDia = new Date(anoCal, mesCal, 1);
    const ultimoDia = new Date(anoCal, mesCal + 1, 0);
    const celulas: { data: string | null; dia: number | null }[] = [];
    for (let i = 0; i < primeiroDia.getDay(); i++) {
      celulas.push({ data: null, dia: null });
    }
    for (let d = 1; d <= ultimoDia.getDate(); d++) {
      const iso = `${anoCal}-${String(mesCal + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      celulas.push({ data: iso, dia: d });
    }
    return celulas;
  }, [anoCal, mesCal]);

  return (
    <div className="space-y-5">
      {/* Barra superior: Troca de visão + Filtros + Novo Conteúdo */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-borda bg-superficie p-3">
        <div className="flex flex-wrap items-center gap-1 rounded-lg bg-concha p-1">
          {(
            [
              { id: "kanban", rotulo: "Pipeline Trello", icone: <KanbanSquare className="size-3.5" /> },
              { id: "calendario", rotulo: "Calendário", icone: <CalendarDays className="size-3.5" /> },
              { id: "grid", rotulo: "Grid Feed", icone: <Grid3x3 className="size-3.5" /> },
              { id: "lista", rotulo: "Tabela", icone: <List className="size-3.5" /> },
            ] as { id: Visao; rotulo: string; icone: React.ReactNode }[]
          ).map((v) => (
            <button
              key={v.id}
              type="button"
              onClick={() => setVisao(v.id)}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                visao === v.id
                  ? "bg-tinta text-concha shadow-xs"
                  : "text-cinza hover:text-tinta"
              }`}
            >
              {v.icone}
              {v.rotulo}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={clienteFiltro}
            onChange={(e) => setClienteFiltro(e.target.value)}
            className="h-9 rounded-lg border border-borda bg-concha px-2.5 text-xs font-medium text-tinta"
          >
            <option value="todos">Todos os clientes</option>
            {clientes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nome}
              </option>
            ))}
          </select>

          <select
            value={formatoFiltro}
            onChange={(e) => setFormatoFiltro(e.target.value)}
            className="h-9 rounded-lg border border-borda bg-concha px-2.5 text-xs text-tinta"
          >
            <option value="todos">Todos formatos</option>
            {FORMATOS_CONTEUDO.map((f) => (
              <option key={f.id} value={f.id}>
                {f.curto}
              </option>
            ))}
          </select>

          <select
            value={canalFiltro}
            onChange={(e) => setCanalFiltro(e.target.value)}
            className="h-9 rounded-lg border border-borda bg-concha px-2.5 text-xs text-tinta"
          >
            <option value="todos">Todos canais</option>
            {CANAIS_CONTEUDO.map((c) => (
              <option key={c.id} value={c.id}>
                {c.curto}
              </option>
            ))}
          </select>

          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-cinza" />
            <input
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder="Buscar pauta..."
              className="h-9 w-40 rounded-lg border border-borda bg-concha pl-8 pr-3 text-xs text-tinta"
            />
          </div>

          <button
            type="button"
            onClick={() => abrirModalCriar("ideias")}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-tinta px-3.5 text-xs font-semibold text-concha hover:opacity-90"
          >
            <Plus className="size-4" />
            Novo conteúdo
          </button>
        </div>
      </div>

      {/* Faixa de Metas Mensais quando 1 cliente está filtrado */}
      {metaClienteAtivo && entregasMesCliente && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-borda bg-superficie px-5 py-3">
          <div className="flex items-center gap-2 text-xs font-bold text-tinta">
            <Target className="size-4 text-acento-forte" />
            <span>
              Escopo de {MESES_PT[mesCal]}/{anoCal}:
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-xs">
            <span>
              Reels: <strong>{entregasMesCliente.reels}/{metaClienteAtivo.reels_mes}</strong>
            </span>
            <span>
              Carrosséis: <strong>{entregasMesCliente.carrosseis}/{metaClienteAtivo.carrosseis_mes}</strong>
            </span>
            <span>
              Estáticos: <strong>{entregasMesCliente.estaticos}/{metaClienteAtivo.estaticos_mes}</strong>
            </span>
            <span>
              Stories: <strong>{entregasMesCliente.stories}/{metaClienteAtivo.stories_mes}</strong>
            </span>
            <span>
              Ads: <strong>{entregasMesCliente.ads}/{metaClienteAtivo.criativos_ads_mes}</strong>
            </span>
            <button
              type="button"
              onClick={() => {
                setMetaForm(metaClienteAtivo);
                setEditandoMeta(true);
              }}
              className="text-[11px] font-semibold text-acento-forte hover:underline"
            >
              Editar meta
            </button>
          </div>
        </div>
      )}

      {/* ── VISÃO 1: PIPELINE KANBAN ESTILO TRELLO ──────────────────── */}
      {visao === "kanban" && (
        <div className="flex gap-3.5 overflow-x-auto pb-4">
          {ETAPAS_CONTEUDO.map((etapa) => {
            const itens = filtrados.filter((c) => c.etapa === etapa.id);
            return (
              <div
                key={etapa.id}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => aoSoltarNaEtapa(etapa.id)}
                className="flex w-[278px] shrink-0 flex-col rounded-xl border border-borda bg-superficie/80"
              >
                <div className="flex items-center justify-between border-b border-borda px-3.5 py-2.5">
                  <div className="flex items-center gap-2">
                    <span
                      className="size-2.5 rounded-full"
                      style={{ backgroundColor: etapa.cor }}
                    />
                    <h3 className="text-xs font-bold text-tinta">{etapa.rotulo}</h3>
                  </div>
                  <span className="rounded-full bg-concha px-2 py-0.5 text-[11px] font-semibold text-cinza">
                    {itens.length}
                  </span>
                </div>

                <div className="flex flex-1 flex-col gap-2.5 p-2.5">
                  {itens.map((card) => {
                    const feitos = card.checklist.filter((x) => x.feito).length;
                    const dataStr = dataCurtaBR(card.data_publicacao);
                    const formatoCurto =
                      FORMATOS_CONTEUDO.find((f) => f.id === card.formato)?.curto ?? card.formato;

                    return (
                      <div
                        key={card.id}
                        draggable
                        onDragStart={() => setArrastandoId(card.id)}
                        onClick={() => setAbertoId(card.id)}
                        className="cursor-pointer rounded-lg border border-borda bg-concha p-3 shadow-xs transition-all hover:-translate-y-0.5 hover:border-mrg-500/40"
                      >
                        {card.capa_url && (
                          <div className="mb-2.5 h-28 w-full overflow-hidden rounded-md bg-nevoa">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={card.capa_url}
                              alt=""
                              className="size-full object-cover"
                            />
                          </div>
                        )}

                        <div className="flex flex-wrap items-center gap-1.5">
                          {card.cliente_nome && (
                            <span className="rounded bg-mrg-500/15 px-1.5 py-0.5 text-[10px] font-bold text-acento-forte">
                              {card.cliente_nome}
                            </span>
                          )}
                          <span className="rounded bg-nevoa px-1.5 py-0.5 text-[10px] font-semibold text-cinza">
                            {formatoCurto}
                          </span>
                        </div>

                        <p className="mt-2 text-xs font-bold leading-snug text-tinta">
                          {card.titulo}
                        </p>

                        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-cinza">
                          <span className="inline-flex items-center gap-1">
                            <Clock className="size-3" />
                            {dataStr ?? "Sem data"}
                          </span>
                          {card.checklist.length > 0 && (
                            <span className="inline-flex items-center gap-1">
                              <CheckCircle2 className="size-3" />
                              {feitos}/{card.checklist.length}
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}

                  <button
                    type="button"
                    onClick={() => abrirModalCriar(etapa.id)}
                    className="mt-1 inline-flex w-full items-center justify-center gap-1 rounded-lg border border-dashed border-borda py-2 text-[11px] font-medium text-cinza hover:border-tinta hover:text-tinta"
                  >
                    <Plus className="size-3.5" />
                    Adicionar card
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ── VISÃO 2: CALENDÁRIO EDITORIAL (GLASSMORPHISM + 100% CLICÁVEL) ── */}
      {visao === "calendario" && (() => {
        const hojeIso = `${agora.getFullYear()}-${String(agora.getMonth() + 1).padStart(2, "0")}-${String(agora.getDate()).padStart(2, "0")}`;
        const prefixoMes = `${anoCal}-${String(mesCal + 1).padStart(2, "0")}`;
        const agendadosNoMes = filtrados.filter((c) => c.data_publicacao?.startsWith(prefixoMes)).length;

        return (
          <div className="cartao-vidro relative overflow-hidden rounded-2xl p-5">
            <div
              aria-hidden
              className="pointer-events-none absolute -top-24 -left-24 size-72 rounded-full opacity-30 blur-3xl"
              style={{
                background: "radial-gradient(circle, rgba(22,104,245,0.45), transparent 70%)",
              }}
            />

            {/* Cabeçalho do calendário */}
            <div className="relative mb-5 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3">
                <h2 className="font-display text-xl font-extrabold tracking-tight text-tinta">
                  {MESES_PT[mesCal]} de {anoCal}
                </h2>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-mrg-400/30 bg-mrg-500/15 px-3 py-0.5 text-xs font-semibold text-acento-forte">
                  <CalendarDays className="size-3.5" />
                  {agendadosNoMes} {agendadosNoMes === 1 ? "post no mês" : "posts no mês"}
                </span>
                <span className="hidden text-xs text-cinza md:inline">
                  Clique em qualquer dia para agendar · arraste cards para reagendar
                </span>
              </div>

              <div className="inline-flex items-center gap-1 rounded-xl border border-borda-forte bg-concha/80 p-1 backdrop-blur-md">
                <button
                  type="button"
                  onClick={() => {
                    if (mesCal === 0) {
                      setMesCal(11);
                      setAnoCal((a) => a - 1);
                    } else {
                      setMesCal((m) => m - 1);
                    }
                  }}
                  title="Mês anterior"
                  className="grid size-8 place-items-center rounded-lg text-grafite transition-colors hover:bg-nevoa hover:text-tinta"
                >
                  <ChevronLeft className="size-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMesCal(agora.getMonth());
                    setAnoCal(agora.getFullYear());
                  }}
                  className="rounded-lg bg-mrg-500/15 px-3.5 py-1.5 text-xs font-semibold text-acento-forte transition-colors hover:bg-mrg-500/25"
                >
                  Hoje
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (mesCal === 11) {
                      setMesCal(0);
                      setAnoCal((a) => a + 1);
                    } else {
                      setMesCal((m) => m + 1);
                    }
                  }}
                  title="Próximo mês"
                  className="grid size-8 place-items-center rounded-lg text-grafite transition-colors hover:bg-nevoa hover:text-tinta"
                >
                  <ChevronRight className="size-4" />
                </button>
              </div>
            </div>

            {/* Dias da semana */}
            <div className="relative grid grid-cols-7 gap-2 rounded-xl border border-borda/70 bg-concha/60 px-2 py-2 text-center text-[11px] font-bold tracking-[0.12em] uppercase">
              {DIAS_SEMANA.map((d, i) => (
                <div
                  key={d}
                  className={i === 0 || i === 6 ? "text-acento-forte/75" : "text-grafite"}
                >
                  {d}
                </div>
              ))}
            </div>

            {/* Grade de dias clicáveis */}
            <div className="relative mt-2 grid grid-cols-7 gap-2">
              {diasCalendario.map((cel, idx) => {
                if (!cel.data) {
                  return (
                    <div
                      key={`empty-${idx}`}
                      className="min-h-[7.5rem] rounded-xl border border-borda/25 bg-concha/20"
                    />
                  );
                }

                const doDia = filtrados.filter((c) => c.data_publicacao?.startsWith(cel.data!));
                const ehHoje = cel.data === hojeIso;
                const ehFimDeSemana = idx % 7 === 0 || idx % 7 === 6;

                return (
                  <div
                    key={cel.data}
                    role="button"
                    tabIndex={0}
                    onClick={() => abrirModalCriar("roteiro", cel.data!)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        abrirModalCriar("roteiro", cel.data!);
                      }
                    }}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      aoSoltarNoDia(cel.data!);
                    }}
                    title={`Clique para agendar conteúdo em ${cel.dia}/${String(mesCal + 1).padStart(2, "0")}/${anoCal}`}
                    className={[
                      "group flex min-h-[7.5rem] cursor-pointer flex-col rounded-xl border p-2.5 text-left transition-all duration-200 foco-anel",
                      ehHoje
                        ? "border-mrg-400/60 bg-mrg-500/[0.10] shadow-[inset_0_1px_0_rgba(255,255,255,0.14),0_0_24px_-10px_rgba(22,104,245,0.7)] hover:border-mrg-300"
                        : ehFimDeSemana
                          ? "border-borda/60 bg-concha/55 hover:border-mrg-400/45 hover:bg-mrg-500/[0.06]"
                          : "border-borda/80 bg-nevoa/45 hover:border-mrg-400/50 hover:bg-mrg-500/[0.07]",
                    ].join(" ")}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={[
                            "grid size-6 place-items-center rounded-lg text-xs font-bold tabular-nums transition-colors",
                            ehHoje
                              ? "bg-mrg-500 text-white shadow-[0_0_12px_rgba(22,104,245,0.85)]"
                              : "text-grafite group-hover:bg-mrg-500/20 group-hover:text-acento-forte",
                          ].join(" ")}
                        >
                          {cel.dia}
                        </span>
                        {ehHoje && (
                          <span className="rounded-md bg-mrg-500/20 px-1.5 py-0.5 text-[9px] font-bold tracking-wider text-acento-forte uppercase">
                            Hoje
                          </span>
                        )}
                      </div>

                      <span className="inline-flex items-center gap-0.5 rounded-md border border-mrg-400/30 bg-mrg-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-acento-forte opacity-0 transition-all group-hover:opacity-100">
                        <Plus className="size-3" />
                        <span className="hidden xl:inline">Criar</span>
                      </span>
                    </div>

                    <div className="mt-2 flex-1 space-y-1.5">
                      {doDia.map((item) => {
                        const et = ETAPAS_CONTEUDO.find((e) => e.id === item.etapa);
                        const cor = et?.cor ?? "#5798ff";
                        const hora = item.data_publicacao?.slice(11, 16);
                        return (
                          <button
                            key={item.id}
                            type="button"
                            draggable
                            onDragStart={(e) => {
                              e.stopPropagation();
                              setArrastandoId(item.id);
                            }}
                            onClick={(e) => {
                              e.stopPropagation();
                              setAbertoId(item.id);
                            }}
                            className="flex w-full items-center gap-1.5 rounded-lg border border-white/[0.08] bg-carta/90 px-2 py-1 text-left text-[11px] font-medium text-tinta shadow-sm transition-all hover:scale-[1.02] hover:border-mrg-400/50"
                            style={{ borderLeftWidth: 3, borderLeftColor: cor }}
                            title={`${item.titulo}${item.cliente_nome ? ` · ${item.cliente_nome}` : ""}`}
                          >
                            <span className="min-w-0 flex-1 truncate">
                              {hora && hora !== "00:00" && (
                                <span className="mr-1 font-bold tabular-nums text-cinza">
                                  {hora}
                                </span>
                              )}
                              {item.cliente_nome ? (
                                <span className="font-semibold text-acento-forte">
                                  {item.cliente_nome.split(" ")[0]} ·{" "}
                                </span>
                              ) : null}
                              {item.titulo}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })()}

      {/* ── VISÃO 3: SIMULADOR DE GRID DO INSTAGRAM (3×N) ───────────── */}
      {visao === "grid" && (
        <div className="mx-auto max-w-md rounded-2xl border border-borda bg-superficie p-5">
          <div className="mb-4 flex items-center justify-between border-b border-borda pb-3">
            <div>
              <h3 className="font-display text-sm font-bold text-tinta">
                Preview do Feed (Grid 3×N)
              </h3>
              <p className="text-xs text-cinza">
                {clienteFiltro === "todos"
                  ? "Selecione um cliente no filtro acima para simular o feed exato"
                  : clientes.find((c) => c.id === clienteFiltro)?.nome}
              </p>
            </div>
            <span className="text-xs font-semibold text-cinza">{filtrados.length} posts</span>
          </div>

          <div className="grid grid-cols-3 gap-1">
            {filtrados.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setAbertoId(item.id)}
                className="group relative aspect-[4/5] overflow-hidden rounded bg-concha text-left"
              >
                {item.capa_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={item.capa_url}
                    alt={item.titulo}
                    className="size-full object-cover transition-transform group-hover:scale-105"
                  />
                ) : (
                  <div className="flex size-full flex-col justify-between p-2">
                    <span className="text-[9px] font-bold uppercase text-cinza">
                      {item.formato}
                    </span>
                    <span className="line-clamp-3 text-[10px] font-semibold leading-tight text-tinta">
                      {item.titulo}
                    </span>
                  </div>
                )}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* ── VISÃO 4: TABELA OPERACIONAL ─────────────────────────────── */}
      {visao === "lista" && (
        <div className="overflow-x-auto rounded-xl border border-borda bg-superficie">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-borda bg-nevoa text-[11px] text-cinza uppercase">
              <tr>
                <th className="px-4 py-3">Título</th>
                <th className="px-4 py-3">Cliente</th>
                <th className="px-4 py-3">Formato</th>
                <th className="px-4 py-3">Etapa</th>
                <th className="px-4 py-3">Publicação</th>
                <th className="px-4 py-3">Aprovação</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-borda">
              {filtrados.map((item) => {
                const et = ETAPAS_CONTEUDO.find((e) => e.id === item.etapa);
                return (
                  <tr
                    key={item.id}
                    onClick={() => setAbertoId(item.id)}
                    className="cursor-pointer hover:bg-concha"
                  >
                    <td className="px-4 py-3 font-semibold text-tinta">{item.titulo}</td>
                    <td className="px-4 py-3 text-cinza">{item.cliente_nome ?? "—"}</td>
                    <td className="px-4 py-3 uppercase text-cinza">{item.formato}</td>
                    <td className="px-4 py-3">
                      <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${et?.badge ?? ""}`}>
                        {et?.rotulo ?? item.etapa}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-cinza">{dataCurtaBR(item.data_publicacao) ?? "—"}</td>
                    <td className="px-4 py-3 text-cinza">{item.status_aprovacao}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Drawer da Ficha Completa */}
      {aberto && (
        <FichaConteudo
          conteudo={aberto}
          clientes={clientes}
          equipe={equipe}
          aoFechar={() => setAbertoId(null)}
          aoAtualizar={(up) =>
            setConteudos((prev) => prev.map((c) => (c.id === up.id ? up : c)))
          }
          aoExcluir={(id) => setConteudos((prev) => prev.filter((c) => c.id !== id))}
        />
      )}

      {/* Modal de Novo Conteúdo (Completo com + Adicionar outra opção) */}
      {modalCriar && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
          onClick={() => setModalCriar(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[90dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-borda bg-concha shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-borda px-6 py-4">
              <div>
                <h2 className="font-display text-lg font-bold text-tinta">Novo Conteúdo</h2>
                <p className="text-xs text-cinza">
                  Preencha o briefing completo — qualquer lista permite adicionar opções personalizadas.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalCriar(false)}
                className="text-xs font-semibold text-cinza hover:text-tinta"
              >
                Fechar
              </button>
            </div>

            <form onSubmit={aoCriar} className="flex-1 space-y-4 overflow-y-auto px-6 py-5">
              <div>
                <label className="block text-xs font-semibold text-cinza">Título / Tema *</label>
                <input
                  required
                  value={novoTitulo}
                  onChange={(e) => setNovoTitulo(e.target.value)}
                  placeholder="Ex.: Reels Antes e Depois Brow Lamination"
                  className="mt-1 w-full rounded-lg border border-borda bg-superficie px-3 py-2 text-sm text-tinta"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-semibold text-cinza">Cliente</label>
                  <select
                    value={novoClienteId}
                    onChange={(e) => setNovoClienteId(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-borda bg-superficie px-2.5 py-2 text-xs text-tinta"
                  >
                    <option value="">Sem cliente</option>
                    {clientes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nome}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-cinza">Etapa inicial</label>
                  <select
                    value={novaEtapa}
                    onChange={(e) => setNovaEtapa(e.target.value as EtapaConteudo)}
                    className="mt-1 w-full rounded-lg border border-borda bg-superficie px-2.5 py-2 text-xs text-tinta"
                  >
                    {ETAPAS_CONTEUDO.map((et) => (
                      <option key={et.id} value={et.id}>
                        {et.rotulo}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-cinza">Formato</label>
                  <SelecaoComOutro
                    chaveStorage="conteudo_formato"
                    valor={novoFormato}
                    aoMudar={(v) => setNovoFormato(v)}
                    opcoes={FORMATOS_CONTEUDO.map((f) => ({ valor: f.id, rotulo: f.rotulo }))}
                    placeholderOutro="Ex.: Live, Podcast, UGC, VSL…"
                    rotuloAdicionar="+ Adicionar outro formato…"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-cinza">
                  Onde postar (canais de destino)
                </label>
                <ChipsComOutro
                  chaveStorage="conteudo_canais"
                  selecionados={novosCanais}
                  aoMudar={setNovosCanais}
                  opcoes={CANAIS_CONTEUDO.map((c) => ({ valor: c.id, rotulo: c.rotulo }))}
                  placeholder="Novo canal…"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-cinza">Pilar editorial</label>
                  <SelecaoComOutro
                    chaveStorage="conteudo_pilar"
                    valor={novoPilar}
                    aoMudar={setNovoPilar}
                    opcoes={PILARES_CONTEUDO.map((p) => ({ valor: p.id, rotulo: p.rotulo }))}
                    placeholderOutro="Ex.: Storytelling, Institucional…"
                    rotuloAdicionar="+ Adicionar outro pilar…"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-cinza">Objetivo da peça</label>
                  <SelecaoComOutro
                    chaveStorage="conteudo_objetivo"
                    valor={novoObjetivo}
                    aoMudar={setNovoObjetivo}
                    opcoes={[
                      { valor: "", rotulo: "Selecione um objetivo" },
                      ...OBJETIVOS_CONTEUDO.map((o) => ({ valor: o.id, rotulo: o.rotulo })),
                    ]}
                    placeholderOutro="Ex.: Leads qualificados, Retenção…"
                    rotuloAdicionar="+ Adicionar outro objetivo…"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-cinza">Data e hora da publicação</label>
                  <input
                    type="datetime-local"
                    value={novaDataPub}
                    onChange={(e) => setNovaDataPub(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-borda bg-superficie px-2.5 py-2 text-xs text-tinta"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-cinza">Prazo interno de entrega</label>
                  <input
                    type="date"
                    value={novoPrazo}
                    onChange={(e) => setNovoPrazo(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-borda bg-superficie px-2.5 py-2 text-xs text-tinta"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-semibold text-cinza">Social Media</label>
                  <select
                    value={novoSocialId}
                    onChange={(e) => setNovoSocialId(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-borda bg-superficie px-2.5 py-2 text-xs text-tinta"
                  >
                    <option value="">Eu mesmo</option>
                    {equipe.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.nome}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-cinza">Editor de Vídeo</label>
                  <select
                    value={novoEditorId}
                    onChange={(e) => setNovoEditorId(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-borda bg-superficie px-2.5 py-2 text-xs text-tinta"
                  >
                    <option value="">Não definido</option>
                    {equipe.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.nome}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-cinza">Designer</label>
                  <select
                    value={novoDesignerId}
                    onChange={(e) => setNovoDesignerId(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-borda bg-superficie px-2.5 py-2 text-xs text-tinta"
                  >
                    <option value="">Não definido</option>
                    {equipe.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.nome}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="inline-flex items-center gap-1 text-xs font-semibold text-cinza">
                  <Sparkles className="size-3.5 text-amber-500" />
                  Usar template de roteiro pronto (opcional)
                </label>
                <select
                  value={templateEscolhido}
                  onChange={(e) => {
                    const id = e.target.value;
                    setTemplateEscolhido(id);
                    const tpl = TEMPLATES_ROTEIRO.find((t) => t.id === id);
                    if (tpl) {
                      setNovoGancho(tpl.gancho);
                      setNovoRoteiro(tpl.roteiro);
                    }
                  }}
                  className="mt-1 w-full rounded-lg border border-borda bg-superficie px-3 py-2 text-xs text-tinta"
                >
                  <option value="">Em branco</option>
                  {TEMPLATES_ROTEIRO.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.nome}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-cinza">Gancho (3 primeiros segundos / Capa)</label>
                <input
                  value={novoGancho}
                  onChange={(e) => setNovoGancho(e.target.value)}
                  placeholder="Frase forte para prender a atenção logo no início…"
                  className="mt-1 w-full rounded-lg border border-borda bg-superficie px-3 py-2 text-xs text-tinta"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-cinza">Roteiro / Instruções de produção</label>
                <textarea
                  rows={4}
                  value={novoRoteiro}
                  onChange={(e) => setNovoRoteiro(e.target.value)}
                  placeholder="Descreva cenas, falas, texto na tela e direcionamento para gravação/edição…"
                  className="mt-1 w-full rounded-lg border border-borda bg-superficie px-3 py-2 text-xs text-tinta"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-cinza">Pasta de brutos / referências (Google Drive)</label>
                <input
                  value={novoLinkBrutos}
                  onChange={(e) => setNovoLinkBrutos(e.target.value)}
                  placeholder="https://drive.google.com/…"
                  className="mt-1 w-full rounded-lg border border-borda bg-superficie px-3 py-2 text-xs text-tinta"
                />
              </div>

              <div className="flex justify-end gap-2 border-t border-borda pt-4">
                <button
                  type="button"
                  onClick={() => setModalCriar(false)}
                  className="rounded-lg border border-borda px-4 py-2 text-xs font-semibold text-cinza hover:text-tinta"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={pendente}
                  className="rounded-lg bg-tinta px-4 py-2 text-xs font-semibold text-concha hover:opacity-90 disabled:opacity-50"
                >
                  {pendente ? "Criando..." : "Criar conteúdo"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Editar Meta Mensal */}
      {editandoMeta && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-borda bg-concha p-6 shadow-2xl">
            <h2 className="font-display text-base font-bold text-tinta">
              Meta mensal de conteúdo do cliente
            </h2>
            <form onSubmit={aoSalvarMeta} className="mt-4 space-y-3">
              {(
                [
                  { k: "reels_mes", r: "Reels / Vídeos por mês" },
                  { k: "carrosseis_mes", r: "Carrosséis por mês" },
                  { k: "estaticos_mes", r: "Posts estáticos por mês" },
                  { k: "stories_mes", r: "Sequências de Stories por mês" },
                  { k: "criativos_ads_mes", r: "Criativos de Tráfego Pago por mês" },
                ] as { k: keyof Omit<MetaConteudoCliente, "cliente_id">; r: string }[]
              ).map((campo) => (
                <div key={campo.k} className="flex items-center justify-between gap-3">
                  <label className="text-xs font-medium text-tinta">{campo.r}</label>
                  <input
                    type="number"
                    min={0}
                    value={metaForm[campo.k]}
                    onChange={(e) =>
                      setMetaForm((prev) => ({ ...prev, [campo.k]: Number(e.target.value) || 0 }))
                    }
                    className="w-20 rounded-lg border border-borda bg-superficie px-2.5 py-1.5 text-right text-xs text-tinta"
                  />
                </div>
              ))}
              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setEditandoMeta(false)}
                  className="rounded-lg border border-borda px-4 py-2 text-xs font-semibold text-cinza"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={pendente}
                  className="rounded-lg bg-tinta px-4 py-2 text-xs font-semibold text-concha"
                >
                  Salvar meta
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
