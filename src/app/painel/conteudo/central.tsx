"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  Building2,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Film,
  Grid3x3,
  Image as ImageIcon,
  KanbanSquare,
  Layers,
  List,
  Megaphone,
  Plus,
  Search,
  Smartphone,
  Sparkles,
  Target,
} from "lucide-react";
import { Lampada } from "@/components/marca";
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
import { SelecaoPessoa } from "@/components/ui/selecao-pessoa";
import type { ClienteSimples, MembroEquipe } from "@/lib/conteudo";
import { criarConteudo, moverEtapaConteudo, reagendarConteudo, salvarMetaConteudo } from "./acoes";
import { FichaConteudo } from "./ficha-conteudo";

type Visao = "clientes" | "kanban" | "calendario" | "grid" | "lista";

const CORES_MONOGRAMA = [
  "from-blue-500/30 to-indigo-600/30 text-blue-200 border-blue-400/35",
  "from-emerald-500/30 to-teal-600/30 text-emerald-200 border-emerald-400/35",
  "from-violet-500/30 to-purple-600/30 text-violet-200 border-violet-400/35",
  "from-amber-500/30 to-orange-600/30 text-amber-200 border-amber-400/35",
  "from-rose-500/30 to-pink-600/30 text-rose-200 border-rose-400/35",
  "from-cyan-500/30 to-sky-600/30 text-cyan-200 border-cyan-400/35",
];

function corDoNome(nome: string) {
  let hash = 0;
  for (let i = 0; i < nome.length; i++) hash = (hash * 31 + nome.charCodeAt(i)) | 0;
  return CORES_MONOGRAMA[Math.abs(hash) % CORES_MONOGRAMA.length];
}

function iniciaisNome(nome: string) {
  const partes = nome.trim().split(/\s+/).filter(Boolean);
  if (partes.length === 0) return "?";
  if (partes.length === 1) return partes[0].slice(0, 2).toUpperCase();
  return `${partes[0][0]}${partes[partes.length - 1][0]}`.toUpperCase();
}

function AvatarCliente({
  nome,
  logoUrl,
  agencia = false,
  tamanho = "sm",
}: {
  nome: string;
  logoUrl?: string | null;
  agencia?: boolean;
  tamanho?: "xs" | "sm" | "md";
}) {
  const dim =
    tamanho === "xs"
      ? "h-7 w-11 rounded-lg text-[10px]"
      : tamanho === "md"
        ? "h-14 w-24 rounded-2xl text-sm shadow-md"
        : "h-10 w-16 rounded-xl text-xs shadow-sm";

  if (agencia) {
    return (
      <span
        className={`grid shrink-0 place-items-center border border-mrg-400/40 bg-mrg-500/20 text-acento-forte ${dim}`}
      >
        <Lampada
          className={
            tamanho === "md" ? "h-8 w-auto" : tamanho === "sm" ? "h-5 w-auto" : "h-4 w-auto"
          }
        />
      </span>
    );
  }

  if (logoUrl) {
    return (
      <span className={`shrink-0 overflow-hidden border border-white/15 bg-nevoa ${dim}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={logoUrl} alt={nome} className="size-full object-cover" />
      </span>
    );
  }

  return (
    <span
      className={`grid shrink-0 place-items-center border bg-gradient-to-br font-display font-bold ${corDoNome(nome)} ${dim}`}
      data-dado
    >
      {iniciaisNome(nome)}
    </span>
  );
}

function obterMiniatura(card: Conteudo): { url: string; tipo: "imagem" | "video" } | null {
  if (card.capa_url) return { url: card.capa_url, tipo: "imagem" };
  if (card.midia_url && card.midia_tipo !== "video") {
    return { url: card.midia_url, tipo: "imagem" };
  }
  if (card.laminas && card.laminas.length > 0 && card.laminas[0]) {
    return { url: card.laminas[0], tipo: "imagem" };
  }
  if (card.midia_url && card.midia_tipo === "video") {
    return { url: card.midia_url, tipo: "video" };
  }
  return null;
}

function MiniaturaPost({
  card,
  altura = "h-32",
}: {
  card: Conteudo;
  altura?: string;
}) {
  const mini = obterMiniatura(card);
  if (!mini) return null;

  const badgeAprovacao =
    card.status_aprovacao === "aprovado"
      ? { texto: "✔ Aprovado", cls: "border-emerald-400/40 bg-emerald-500/85 text-white" }
      : card.status_aprovacao === "aguardando"
        ? { texto: "⏳ P/ aprovação", cls: "border-amber-400/40 bg-amber-500/85 text-black" }
        : card.status_aprovacao === "ajustes"
          ? { texto: "✎ Ajustes", cls: "border-rose-400/40 bg-rose-500/85 text-white" }
          : null;

  return (
    <div className={`relative mb-2.5 w-full overflow-hidden rounded-lg bg-nevoa ${altura}`}>
      {mini.tipo === "video" ? (
        <video
          src={mini.url}
          muted
          playsInline
          preload="metadata"
          className="size-full object-cover"
        />
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={mini.url}
          alt={card.titulo}
          loading="lazy"
          className="size-full object-cover transition-transform duration-300 group-hover:scale-105"
        />
      )}
      {badgeAprovacao && (
        <span
          className={`absolute top-1.5 right-1.5 rounded-full border px-2 py-0.5 text-[9.5px] font-bold shadow-md backdrop-blur-md ${badgeAprovacao.cls}`}
        >
          {badgeAprovacao.texto}
        </span>
      )}
      {card.laminas.length > 1 && (
        <span className="absolute bottom-1.5 right-1.5 rounded-md bg-black/70 px-1.5 py-0.5 text-[9.5px] font-bold text-white backdrop-blur-sm">
          1/{card.laminas.length}
        </span>
      )}
    </div>
  );
}

function estiloFormato(formato: string) {
  switch (formato) {
    case "reels":
    case "tiktok":
    case "youtube":
      return {
        cor: "border-violet-400/35 bg-violet-500/15 text-violet-300",
        icone: <Film className="size-3" />,
      };
    case "carrossel":
      return {
        cor: "border-amber-400/35 bg-amber-500/15 text-amber-300",
        icone: <Layers className="size-3" />,
      };
    case "stories":
      return {
        cor: "border-pink-400/35 bg-pink-500/15 text-pink-300",
        icone: <Smartphone className="size-3" />,
      };
    case "criativo_ads":
      return {
        cor: "border-emerald-400/35 bg-emerald-500/15 text-emerald-300",
        icone: <Megaphone className="size-3" />,
      };
    default:
      return {
        cor: "border-sky-400/35 bg-sky-500/15 text-sky-300",
        icone: <ImageIcon className="size-3" />,
      };
  }
}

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

  const [visao, setVisao] = useState<Visao>("clientes");
  const [clienteFiltro, setClienteFiltro] = useState<string>("todos");
  const [formatoFiltro, setFormatoFiltro] = useState<string>("todos");
  const [canalFiltro, setCanalFiltro] = useState<string>("todos");
  const [busca, setBusca] = useState("");
  const [expandidosCliente, setExpandidosCliente] = useState<Record<string, boolean>>({});
  const [expandidosColuna, setExpandidosColuna] = useState<Record<string, boolean>>({});

  // Navegação lateral suave do Kanban com setas flutuantes + barra azul sincronizada no topo
  const kanbanRef = useRef<HTMLDivElement>(null);
  const kanbanTopoScrollRef = useRef<HTMLDivElement>(null);
  const sincronizandoScroll = useRef<"topo" | "corpo" | null>(null);
  const [larguraKanban, setLarguraKanban] = useState(2700);
  const [podeRolarEsq, setPodeRolarEsq] = useState(false);
  const [podeRolarDir, setPodeRolarDir] = useState(true);

  const atualizarSetasKanban = useCallback(() => {
    const el = kanbanRef.current;
    if (!el) return;
    setLarguraKanban(el.scrollWidth);
    setPodeRolarEsq(el.scrollLeft > 8);
    setPodeRolarDir(el.scrollLeft + el.clientWidth < el.scrollWidth - 8);
    if (sincronizandoScroll.current === "topo") return;
    if (kanbanTopoScrollRef.current) {
      sincronizandoScroll.current = "corpo";
      kanbanTopoScrollRef.current.scrollLeft = el.scrollLeft;
      requestAnimationFrame(() => {
        if (sincronizandoScroll.current === "corpo") sincronizandoScroll.current = null;
      });
    }
  }, []);

  useEffect(() => {
    if (visao !== "kanban") return;
    atualizarSetasKanban();
    window.addEventListener("resize", atualizarSetasKanban);
    return () => window.removeEventListener("resize", atualizarSetasKanban);
  }, [visao, atualizarSetasKanban, conteudos.length]);

  function rolarKanban(direcao: -1 | 1) {
    const el = kanbanRef.current;
    if (!el) return;
    el.scrollBy({ left: direcao * 340, behavior: "smooth" });
  }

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

  const clientePorId = useMemo(() => {
    const m = new Map<string, ClienteSimples>();
    for (const c of clientes) m.set(c.id, c);
    return m;
  }, [clientes]);

  const filtrados = useMemo(() => {
    const q = busca.trim().toLowerCase();
    return conteudos.filter((c) => {
      if (clienteFiltro === "agencia" && c.cliente_id !== null) return false;
      if (clienteFiltro !== "todos" && clienteFiltro !== "agencia" && c.cliente_id !== clienteFiltro) {
        return false;
      }
      if (formatoFiltro !== "todos" && c.formato !== formatoFiltro) return false;
      if (canalFiltro !== "todos" && !c.canais.includes(canalFiltro)) return false;
      if (q && !`${c.titulo} ${c.cliente_nome ?? "mr grow"} ${c.gancho ?? ""}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [conteudos, clienteFiltro, formatoFiltro, canalFiltro, busca]);

  // Lista de clientes para a faixa visual (ativos primeiro + quem tem conteúdo)
  const faixaClientes = useMemo(() => {
    const contagem = new Map<string, number>();
    let qtdAgencia = 0;
    for (const c of conteudos) {
      if (!c.cliente_id) qtdAgencia += 1;
      else contagem.set(c.cliente_id, (contagem.get(c.cliente_id) ?? 0) + 1);
    }

    const itens: { id: string; nome: string; logoUrl?: string | null; qtd: number; agencia?: boolean; ativo?: boolean }[] = [];
    if (qtdAgencia > 0) {
      itens.push({ id: "agencia", nome: "MR Grow", qtd: qtdAgencia, agencia: true, ativo: true });
    }
    for (const cli of clientes) {
      const qtd = contagem.get(cli.id) ?? 0;
      if (qtd > 0 || cli.status === "ativo") {
        itens.push({
          id: cli.id,
          nome: cli.nome,
          logoUrl: cli.logo_url,
          qtd,
          ativo: cli.status === "ativo",
        });
      }
    }
    return itens.sort((a, b) => {
      if (a.agencia) return -1;
      if (b.agencia) return 1;
      if (Boolean(a.ativo) !== Boolean(b.ativo)) return a.ativo ? -1 : 1;
      if (b.qtd !== a.qtd) return b.qtd - a.qtd;
      return a.nome.localeCompare(b.nome, "pt-BR");
    });
  }, [clientes, conteudos]);

  // Contadores de formato respeitando o cliente selecionado
  const contagemFormatos = useMemo(() => {
    const base = conteudos.filter((c) => {
      if (clienteFiltro === "agencia") return c.cliente_id === null;
      if (clienteFiltro !== "todos") return c.cliente_id === clienteFiltro;
      return true;
    });
    const mapa: Record<string, number> = { todos: base.length };
    for (const c of base) {
      mapa[c.formato] = (mapa[c.formato] ?? 0) + 1;
    }
    return mapa;
  }, [conteudos, clienteFiltro]);

  // Agrupamento limpo por cliente para a visão "Por Cliente"
  const gruposPorCliente = useMemo(() => {
    const mapa = new Map<
      string,
      { id: string; nome: string; logoUrl?: string | null; agencia?: boolean; itens: Conteudo[] }
    >();
    for (const c of filtrados) {
      const chave = c.cliente_id ?? "agencia";
      const cli = c.cliente_id ? clientePorId.get(c.cliente_id) : null;
      if (!mapa.has(chave)) {
        mapa.set(chave, {
          id: chave,
          nome: cli?.nome ?? c.cliente_nome ?? "MR Grow (Agência)",
          logoUrl: cli?.logo_url ?? null,
          agencia: !c.cliente_id,
          itens: [],
        });
      }
      mapa.get(chave)!.itens.push(c);
    }
    return [...mapa.values()].sort((a, b) => {
      if (a.agencia) return -1;
      if (b.agencia) return 1;
      return b.itens.length - a.itens.length;
    });
  }, [filtrados, clientePorId]);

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

  function abrirModalCriar(
    etapaInicial: EtapaConteudo = "ideias",
    dataIso?: string,
    clienteIdForcado?: string,
  ) {
    setNovaEtapa(etapaInicial);
    const cliDefault =
      clienteIdForcado !== undefined
        ? clienteIdForcado === "agencia"
          ? ""
          : clienteIdForcado
        : clienteFiltro !== "todos" && clienteFiltro !== "agencia"
          ? clienteFiltro
          : "";
    setNovoClienteId(cliDefault);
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
      {/* ── CENTRO DE COMANDO GLASSMORPHISM (VISÕES + CLIENTES COM LOGO + TIPOS) ── */}
      <div className="cartao-vidro space-y-4 rounded-2xl p-4">
        {/* Linha 1: Visões + Busca + Novo Conteúdo */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1 rounded-xl border border-borda bg-concha/75 p-1">
            {(
              [
                { id: "clientes", rotulo: "Por Cliente", icone: <Building2 className="size-3.5" /> },
                { id: "kanban", rotulo: "Pipeline", icone: <KanbanSquare className="size-3.5" /> },
                { id: "calendario", rotulo: "Calendário", icone: <CalendarDays className="size-3.5" /> },
                { id: "grid", rotulo: "Grid Feed", icone: <Grid3x3 className="size-3.5" /> },
                { id: "lista", rotulo: "Tabela", icone: <List className="size-3.5" /> },
              ] as { id: Visao; rotulo: string; icone: React.ReactNode }[]
            ).map((v) => (
              <button
                key={v.id}
                type="button"
                onClick={() => setVisao(v.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all ${
                  visao === v.id
                    ? "bg-gradient-to-r from-mrg-500/25 to-mrg-500/10 text-acento-forte ring-1 ring-inset ring-mrg-400/35 shadow-sm"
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
              value={canalFiltro}
              onChange={(e) => setCanalFiltro(e.target.value)}
              className="h-9 rounded-xl border border-borda bg-concha/80 px-3 text-xs font-medium text-tinta"
            >
              <option value="todos">Todos os canais</option>
              {CANAIS_CONTEUDO.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.curto}
                </option>
              ))}
            </select>

            <div className="relative">
              <Search className="absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-cinza" />
              <input
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                placeholder="Buscar pauta ou cliente…"
                className="h-9 w-48 rounded-xl border border-borda bg-concha/80 pl-8.5 pr-3 text-xs text-tinta placeholder:text-cinza-claro focus:border-mrg-400/50 focus:outline-none"
              />
            </div>

            <button
              type="button"
              onClick={() => abrirModalCriar("ideias")}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-mrg-500 px-4 text-xs font-semibold text-white shadow-[0_8px_22px_-8px_rgba(22,104,245,0.85)] transition-all hover:bg-mrg-600"
            >
              <Plus className="size-4" />
              Novo conteúdo
            </button>
          </div>
        </div>

        {/* Linha 2: Faixa visual de CLIENTES com Logos (1 clique para focar) */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-[10.5px] font-bold tracking-[0.14em] text-cinza uppercase">
              Clientes
            </span>
            {clienteFiltro !== "todos" && (
              <button
                type="button"
                onClick={() => setClienteFiltro("todos")}
                className="text-[11px] font-semibold text-acento-forte hover:underline"
              >
                Ver todos os clientes
              </button>
            )}
          </div>
          <div className="scroll-azul flex items-center gap-2 overflow-x-auto pb-2.5">
            <button
              type="button"
              onClick={() => setClienteFiltro("todos")}
              className={`inline-flex shrink-0 items-center gap-2.5 rounded-2xl border px-4 py-2 text-xs font-semibold transition-all ${
                clienteFiltro === "todos"
                  ? "border-mrg-400/50 bg-mrg-500/20 text-acento-forte shadow-[0_0_16px_-6px_rgba(22,104,245,0.75)]"
                  : "border-borda bg-concha/65 text-grafite hover:border-borda-forte hover:text-tinta"
              }`}
            >
              <span>Todos</span>
              <span className="rounded-md bg-white/10 px-1.5 py-0.5 text-[10px] font-bold tabular-nums">
                {conteudos.length}
              </span>
            </button>

            {faixaClientes.map((cli) => {
              const ativo = clienteFiltro === cli.id;
              return (
                <button
                  key={cli.id}
                  type="button"
                  onClick={() => setClienteFiltro(ativo ? "todos" : cli.id)}
                  className={`inline-flex shrink-0 items-center gap-2.5 rounded-2xl border py-1.5 pl-2 pr-3.5 text-xs font-semibold transition-all ${
                    ativo
                      ? "border-mrg-400/55 bg-mrg-500/20 text-acento-forte shadow-[0_0_16px_-6px_rgba(22,104,245,0.75)]"
                      : "border-borda bg-concha/65 text-grafite hover:border-borda-forte hover:bg-nevoa hover:text-tinta"
                  }`}
                >
                  <AvatarCliente
                    nome={cli.nome}
                    logoUrl={cli.logoUrl}
                    agencia={cli.agencia}
                    tamanho="sm"
                  />
                  <span className="max-w-36 truncate" data-dado>{cli.nome}</span>
                  <span
                    className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
                      ativo ? "bg-mrg-500/30 text-white" : "bg-nevoa text-cinza"
                    }`}
                  >
                    {cli.qtd}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Linha 3: Chips coloridos por TIPO / FORMATO de conteúdo */}
        <div className="flex flex-wrap items-center gap-2 border-t border-borda/60 pt-3">
          <span className="mr-1 text-[10.5px] font-bold tracking-[0.14em] text-cinza uppercase">
            Tipo:
          </span>
          <button
            type="button"
            onClick={() => setFormatoFiltro("todos")}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-semibold transition-all ${
              formatoFiltro === "todos"
                ? "border-mrg-400/50 bg-mrg-500/20 text-acento-forte"
                : "border-borda bg-concha/60 text-grafite hover:text-tinta"
            }`}
          >
            Todos
            <span className="tabular-nums opacity-75">({contagemFormatos.todos ?? 0})</span>
          </button>

          {FORMATOS_CONTEUDO.map((f) => {
            const qtd = contagemFormatos[f.id] ?? 0;
            const est = estiloFormato(f.id);
            const ativo = formatoFiltro === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setFormatoFiltro(ativo ? "todos" : f.id)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-semibold transition-all ${
                  ativo
                    ? `${est.cor} ring-1 ring-inset ring-current shadow-sm`
                    : "border-borda bg-concha/60 text-grafite hover:border-borda-forte hover:text-tinta"
                }`}
              >
                {est.icone}
                <span>{f.curto}</span>
                <span className="tabular-nums opacity-75">({qtd})</span>
              </button>
            );
          })}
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

      {/* ── VISÃO 0: SEPARADO POR CLIENTE (ORGANIZAÇÃO CLARA COM LOGOS) ── */}
      {visao === "clientes" && (
        <div className="space-y-5">
          {gruposPorCliente.length === 0 ? (
            <div className="cartao-vidro rounded-2xl p-12 text-center text-sm text-cinza">
              Nenhum conteúdo encontrado com esses filtros.
            </div>
          ) : (
            gruposPorCliente.map((grupo) => {
              const expandido = Boolean(expandidosCliente[grupo.id]);
              const visiveisGrupo = expandido ? grupo.itens : grupo.itens.slice(0, 8);
              const resumoFmt: Record<string, number> = {};
              for (const item of grupo.itens) {
                resumoFmt[item.formato] = (resumoFmt[item.formato] ?? 0) + 1;
              }

              return (
                <section
                  key={grupo.id}
                  className="cartao-vidro overflow-hidden rounded-2xl p-5"
                >
                  {/* Cabeçalho do cliente com Logo + Resumo de tipos + Atalhos */}
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-borda/70 pb-4">
                    <div className="flex items-center gap-3.5">
                      <AvatarCliente
                        nome={grupo.nome}
                        logoUrl={grupo.logoUrl}
                        agencia={grupo.agencia}
                        tamanho="md"
                      />
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="font-display text-base font-extrabold text-tinta" data-dado>
                            {grupo.nome}
                          </h2>
                          <span className="rounded-full border border-mrg-400/30 bg-mrg-500/15 px-2.5 py-0.5 text-[11px] font-bold tabular-nums text-acento-forte">
                            {grupo.itens.length}{" "}
                            {grupo.itens.length === 1 ? "conteúdo" : "conteúdos"}
                          </span>
                        </div>
                        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                          {Object.entries(resumoFmt).map(([fmt, qtd]) => {
                            const est = estiloFormato(fmt);
                            const rotulo =
                              FORMATOS_CONTEUDO.find((f) => f.id === fmt)?.curto ?? fmt;
                            return (
                              <span
                                key={fmt}
                                className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${est.cor}`}
                              >
                                {est.icone}
                                {qtd} {rotulo}
                              </span>
                            );
                          })}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setClienteFiltro(grupo.id);
                          setVisao("kanban");
                        }}
                        className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-borda-forte bg-concha/80 px-3 text-xs font-semibold text-grafite transition-colors hover:border-mrg-400/40 hover:text-tinta"
                      >
                        <KanbanSquare className="size-3.5" />
                        Ver Pipeline
                      </button>
                      <button
                        type="button"
                        onClick={() => abrirModalCriar("ideias", undefined, grupo.id)}
                        className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-mrg-400/35 bg-mrg-500/15 px-3 text-xs font-semibold text-acento-forte transition-colors hover:bg-mrg-500/25"
                      >
                        <Plus className="size-3.5" />
                        Novo card
                      </button>
                    </div>
                  </div>

                  {/* Grade limpa de conteúdos do cliente */}
                  <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                    {visiveisGrupo.map((card) => {
                      const etapaInfo = ETAPAS_CONTEUDO.find((e) => e.id === card.etapa);
                      const est = estiloFormato(card.formato);
                      const formatoCurto =
                        FORMATOS_CONTEUDO.find((f) => f.id === card.formato)?.curto ?? card.formato;
                      const feitos = card.checklist.filter((x) => x.feito).length;
                      const dataStr = dataCurtaBR(card.data_publicacao);

                      return (
                        <button
                          key={card.id}
                          type="button"
                          onClick={() => setAbertoId(card.id)}
                          className="group flex flex-col justify-between rounded-xl border border-borda/80 bg-concha/70 p-3.5 text-left transition-all hover:-translate-y-0.5 hover:border-mrg-400/50 hover:bg-nevoa/70"
                        >
                          <div>
                            <MiniaturaPost card={card} altura="h-36" />
                            <div className="flex flex-wrap items-center justify-between gap-1.5">
                              <span
                                className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${est.cor}`}
                              >
                                {est.icone}
                                {formatoCurto}
                              </span>
                              <span className="inline-flex items-center gap-1.5 rounded-full border border-borda bg-carta px-2 py-0.5 text-[10px] font-semibold text-grafite">
                                <span
                                  className="size-1.5 rounded-full"
                                  style={{ backgroundColor: etapaInfo?.cor ?? "#5798ff" }}
                                />
                                {etapaInfo?.rotulo ?? card.etapa}
                              </span>
                            </div>

                            <p className="mt-2.5 line-clamp-2 text-xs font-bold leading-snug text-tinta group-hover:text-acento-forte" data-dado>
                              {card.titulo}
                            </p>
                          </div>

                          <div className="mt-3 flex items-center justify-between gap-2 border-t border-borda/50 pt-2 text-[11px] text-cinza">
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
                        </button>
                      );
                    })}
                  </div>

                  {grupo.itens.length > 8 && (
                    <button
                      type="button"
                      onClick={() =>
                        setExpandidosCliente((prev) => ({ ...prev, [grupo.id]: !expandido }))
                      }
                      className="mt-3 w-full rounded-xl border border-borda/80 bg-concha/50 py-2 text-xs font-semibold text-acento-forte transition-colors hover:border-mrg-400/40 hover:bg-mrg-500/10"
                    >
                      {expandido
                        ? "Mostrar menos"
                        : `Mostrar todos os ${grupo.itens.length} conteúdos de ${grupo.nome}`}
                    </button>
                  )}
                </section>
              );
            })
          )}
        </div>
      )}

      {/* ── VISÃO 1: PIPELINE KANBAN ESTILO TRELLO ──────────────────── */}
      {visao === "kanban" && (
        <div className="relative">
          {/* Setas flutuantes esquerda / direita sempre visíveis na altura da tela */}
          {podeRolarEsq && (
            <button
              type="button"
              onClick={() => rolarKanban(-1)}
              aria-label="Ver colunas à esquerda"
              title="Rolar para a esquerda"
              className="fixed top-1/2 left-4 z-40 grid size-11 -translate-y-1/2 place-items-center rounded-full border border-mrg-400/60 bg-carta/90 text-acento-forte shadow-[0_0_24px_-2px_rgba(22,104,245,0.85)] backdrop-blur-md transition-all hover:scale-110 hover:bg-mrg-500 hover:text-white lg:left-[5.5rem] foco-anel"
            >
              <ChevronLeft className="size-5 stroke-[2.5]" />
            </button>
          )}

          {podeRolarDir && (
            <button
              type="button"
              onClick={() => rolarKanban(1)}
              aria-label="Ver colunas à direita"
              title="Ver mais colunas à direita"
              className="fixed top-1/2 right-5 z-40 grid size-11 -translate-y-1/2 place-items-center rounded-full border border-mrg-400/60 bg-carta/90 text-acento-forte shadow-[0_0_24px_-2px_rgba(22,104,245,0.85)] backdrop-blur-md transition-all hover:scale-110 hover:bg-mrg-500 hover:text-white foco-anel"
            >
              <ChevronRight className="size-5 stroke-[2.5]" />
            </button>
          )}

          {/* Barra de rolagem azul sincronizada no topo do Kanban para fácil acesso */}
          <div className="mb-2.5 flex items-center gap-2">
            <button
              type="button"
              onClick={() => rolarKanban(-1)}
              disabled={!podeRolarEsq}
              aria-label="Rolar esquerda"
              className="grid size-7 shrink-0 place-items-center rounded-lg border border-mrg-400/40 bg-mrg-500/15 text-acento-forte transition-colors hover:bg-mrg-500 hover:text-white disabled:opacity-30"
            >
              <ChevronLeft className="size-4" />
            </button>
            <div
              ref={kanbanTopoScrollRef}
              onScroll={(e) => {
                if (sincronizandoScroll.current === "corpo") return;
                const alvo = kanbanRef.current;
                if (alvo) {
                  sincronizandoScroll.current = "topo";
                  const x = e.currentTarget.scrollLeft;
                  alvo.scrollLeft = x;
                  setPodeRolarEsq(x > 8);
                  setPodeRolarDir(x + alvo.clientWidth < alvo.scrollWidth - 8);
                  requestAnimationFrame(() => {
                    if (sincronizandoScroll.current === "topo") sincronizandoScroll.current = null;
                  });
                }
              }}
              className="scroll-azul flex-1 overflow-x-auto py-1"
            >
              <div style={{ width: larguraKanban, height: 1 }} />
            </div>
            <button
              type="button"
              onClick={() => rolarKanban(1)}
              disabled={!podeRolarDir}
              aria-label="Rolar direita"
              className="grid size-7 shrink-0 place-items-center rounded-lg border border-mrg-400/40 bg-mrg-500/15 text-acento-forte transition-colors hover:bg-mrg-500 hover:text-white disabled:opacity-30"
            >
              <ChevronRight className="size-4" />
            </button>
          </div>

          <div
            ref={kanbanRef}
            onScroll={atualizarSetasKanban}
            className="scroll-azul flex gap-3.5 overflow-x-auto pb-4"
          >
          {ETAPAS_CONTEUDO.map((etapa) => {
            const itens = filtrados.filter((c) => c.etapa === etapa.id);
            const colExpandida = Boolean(expandidosColuna[etapa.id]);
            const visiveisCol = colExpandida ? itens : itens.slice(0, 12);

            return (
              <div
                key={etapa.id}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => aoSoltarNaEtapa(etapa.id)}
                className="cartao-vidro flex w-[288px] shrink-0 flex-col rounded-2xl"
              >
                <div className="flex items-center justify-between border-b border-borda/70 px-3.5 py-3">
                  <div className="flex items-center gap-2">
                    <span
                      className="size-2.5 rounded-full"
                      style={{ backgroundColor: etapa.cor }}
                    />
                    <h3 className="text-xs font-bold text-tinta">{etapa.rotulo}</h3>
                  </div>
                  <span className="rounded-full bg-concha px-2 py-0.5 text-[11px] font-bold tabular-nums text-grafite">
                    {itens.length}
                  </span>
                </div>

                <div className="flex flex-1 flex-col gap-2.5 p-2.5">
                  {visiveisCol.map((card) => {
                    const feitos = card.checklist.filter((x) => x.feito).length;
                    const dataStr = dataCurtaBR(card.data_publicacao);
                    const formatoCurto =
                      FORMATOS_CONTEUDO.find((f) => f.id === card.formato)?.curto ?? card.formato;
                    const est = estiloFormato(card.formato);
                    const cliInfo = card.cliente_id ? clientePorId.get(card.cliente_id) : null;

                    return (
                      <div
                        key={card.id}
                        draggable
                        onDragStart={() => setArrastandoId(card.id)}
                        onClick={() => setAbertoId(card.id)}
                        className="group cursor-pointer rounded-xl border border-borda/80 bg-concha/85 p-3 shadow-xs transition-all hover:-translate-y-0.5 hover:border-mrg-400/50"
                      >
                        <MiniaturaPost card={card} altura="h-32" />

                        <div className="flex items-center justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-1.5">
                            <AvatarCliente
                              nome={cliInfo?.nome ?? card.cliente_nome ?? "MR Grow"}
                              logoUrl={cliInfo?.logo_url}
                              agencia={!card.cliente_id}
                              tamanho="xs"
                            />
                            <span className="truncate text-[11px] font-semibold text-grafite" data-dado>
                              {cliInfo?.nome ?? card.cliente_nome ?? "MR Grow"}
                            </span>
                          </div>
                          <span
                            className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[9.5px] font-semibold ${est.cor}`}
                          >
                            {est.icone}
                            {formatoCurto}
                          </span>
                        </div>

                        <p className="mt-2 text-xs font-bold leading-snug text-tinta" data-dado>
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

                  {itens.length > 12 && (
                    <button
                      type="button"
                      onClick={() =>
                        setExpandidosColuna((prev) => ({ ...prev, [etapa.id]: !colExpandida }))
                      }
                      className="rounded-xl border border-borda/70 bg-concha/60 py-1.5 text-[11px] font-semibold text-acento-forte hover:bg-mrg-500/10"
                    >
                      {colExpandida ? "Recolher lista" : `Ver todos os ${itens.length} cards`}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => abrirModalCriar(etapa.id)}
                    className="mt-1 inline-flex w-full items-center justify-center gap-1 rounded-xl border border-dashed border-borda py-2 text-[11px] font-medium text-cinza hover:border-mrg-400/50 hover:text-tinta"
                  >
                    <Plus className="size-3.5" />
                    Adicionar card
                  </button>
                </div>
              </div>
            );
          })}
          </div>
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
                                <span className="font-semibold text-acento-forte" data-dado>
                                  {item.cliente_nome.split(" ")[0]} ·{" "}
                                </span>
                              ) : null}
                              <span data-dado>{item.titulo}</span>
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
            {filtrados.map((item) => {
              const mini = obterMiniatura(item);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setAbertoId(item.id)}
                  className="group relative aspect-[4/5] overflow-hidden rounded bg-concha text-left"
                >
                  {mini ? (
                    mini.tipo === "video" ? (
                      <video
                        src={mini.url}
                        muted
                        playsInline
                        preload="metadata"
                        className="size-full object-cover"
                      />
                    ) : (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={mini.url}
                        alt={item.titulo}
                        className="size-full object-cover transition-transform group-hover:scale-105"
                      />
                    )
                  ) : (
                    <div className="flex size-full flex-col justify-between p-2">
                      <span className="text-[9px] font-bold uppercase text-cinza">
                        {item.formato}
                      </span>
                      <span className="line-clamp-3 text-[10px] font-semibold leading-tight text-tinta" data-dado>
                        {item.titulo}
                      </span>
                    </div>
                  )}
                </button>
              );
            })}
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
                const mini = obterMiniatura(item);
                return (
                  <tr
                    key={item.id}
                    onClick={() => setAbertoId(item.id)}
                    className="cursor-pointer hover:bg-concha"
                  >
                    <td className="px-4 py-2.5 font-semibold text-tinta">
                      <div className="flex items-center gap-2.5">
                        {mini && mini.tipo === "imagem" && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={mini.url}
                            alt=""
                            loading="lazy"
                            className="size-9 shrink-0 rounded-lg border border-borda object-cover"
                          />
                        )}
                        <span className="truncate" data-dado>{item.titulo}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-cinza" data-dado>{item.cliente_nome ?? "—"}</td>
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
                  <select data-dado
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
                  <SelecaoPessoa
                    valor={novoSocialId}
                    aoMudar={setNovoSocialId}
                    pessoas={equipe}
                    placeholder="Eu mesmo"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-cinza">Editor de Vídeo</label>
                  <SelecaoPessoa
                    valor={novoEditorId}
                    aoMudar={setNovoEditorId}
                    pessoas={equipe}
                    placeholder="Não definido"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-cinza">Designer</label>
                  <SelecaoPessoa
                    valor={novoDesignerId}
                    aoMudar={setNovoDesignerId}
                    pessoas={equipe}
                    placeholder="Não definido"
                  />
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
