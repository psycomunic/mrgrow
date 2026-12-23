"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Building2,
  CalendarDays,
  Check,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Download,
  LayoutList,
  Pencil,
  Plus,
  Rows3,
  Scale,
  Sparkles,
  Table2,
  Tag,
  TrendingDown,
  TrendingUp,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Botao } from "@/components/ui/botao";
import { Sobreposicao } from "@/components/ui/sobreposicao";
import {
  EnvioArquivo,
  type ArquivoAnexado,
} from "@/components/painel/envio-arquivo";
import { Campo, Entrada, AreaTexto, Selecao } from "@/components/ui/campo";
import { SelecaoComOutro } from "@/components/ui/selecao-com-outro";
import { Etiqueta } from "@/components/ui/etiqueta";
import { GraficoArea } from "@/components/painel/grafico-area";
import { Tabela, Cabecalhos, Linha, Celula } from "@/components/painel/tabela";
import {
  brl,
  cn,
  dataCompleta,
  dataCurta,
  numero,
  slugificar,
} from "@/lib/utils";
import { STATUS_LANCAMENTO } from "@/lib/rotulos";
import { noPeriodo as emJanela, porMes, resumirFinanceiro } from "@/lib/resumo";
import {
  BarraFiltros,
  janelaDo,
  PERIODOS,
  RECORTE_PADRAO,
  type Recorte,
} from "./filtros";
import { ModalImportarExtrato } from "./importar-extrato";
import { hoje } from "@/lib/tempo";
import {
  criarLancamento,
  atualizarLancamento,
  excluirLancamento,
  marcarPago,
  type DadosLancamento,
} from "./acoes";
import { FORMAS_PAGAMENTO, ROTULO_FORMA } from "@/lib/rotulos";
import type { Lancamento } from "@/lib/financeiro";
import {
  aoEscolherCategoria,
  aoEscolherClassificacao,
  comItem,
  nomeDaClassificacao,
  SEM_CLASSIFICACAO,
  type Categoria,
  type Classificacao,
} from "@/lib/plano-contas";
import { trocarCategoria } from "./acoes-plano";
import type { SaldoConta } from "@/lib/conciliacao";
import { DialogoConciliar, DialogoConta, PainelContas } from "./contas";
import {
  DialogoCriar,
  PlanoDeContas,
  SelecaoCategoria,
  SelecaoClassificacao,
  type PedidoCriar,
} from "./plano-contas";

const BARRA: Record<string, string> = {
  pago: "bg-sucesso",
  pendente: "bg-alerta",
  previsto: "bg-mrg-500",
  atrasado: "bg-perigo",
};

/**
 * Recorte temporal do razão.
 *
 * Sem ele, "Receitas no período" somava tudo o que existia na tabela — com
 * seis meses de histórico isso vira um número de semestre com rótulo de mês.
 * O gráfico de fluxo continua olhando seis meses sempre, porque é a
 * comparação que ele existe para mostrar.
 */
/** De quantas em quantas linhas a tabela cresce. */
const PAGINA = 40;

function vazio(): DadosLancamento {
  return {
    descricao: "",
    tipo: "receita",
    status: "pendente",
    valor: 0,
    valor_pago: 0,
    vencimento: hoje(),
    /* Competência começa no primeiro dia do mês do vencimento: é o caso
       comum, e quem precisa de outro mês troca em um clique. */
    competencia: hoje().slice(0, 8) + "01",
    pago_em: null,
    forma_pagamento: "",
    categoria_id: null,
    cliente_id: null,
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
    comprovante: l.comprovante,
    observacoes: l.observacoes ?? "",
  };
}

/** Chave "AAAA-MM" lida do texto, sem passar por Date e sem risco de fuso. */
function mesDe(iso: string) {
  const m = /^(\d{4})-(\d{2})/.exec(iso);
  return m ? `${m[1]}-${m[2]}` : "";
}

export function Lancamentos({
  lancamentos: iniciais,
  clientes,
  categorias: categoriasIniciais,
  classificacoes: classificacoesIniciais,
  contas: contasIniciais,
}: {
  lancamentos: Lancamento[];
  clientes: { id: string; nome: string }[];
  categorias: Categoria[];
  classificacoes: Classificacao[];
  contas: SaldoConta[];
}) {
  const [lancamentos, setLancamentos] = useState(iniciais);
  const [categorias, setCategorias] = useState(categoriasIniciais);
  const [classificacoes, setClassificacoes] = useState(classificacoesIniciais);
  const [contas, setContas] = useState(contasIniciais);
  const [pedidoConta, setPedidoConta] = useState<{
    conta: SaldoConta | null;
    aoCriar?: (id: string) => void;
  } | null>(null);
  const [conciliando, setConciliando] = useState<Lancamento | null>(null);
  const [planoAberto, setPlanoAberto] = useState(false);
  const [pedidoCriar, setPedidoCriar] = useState<PedidoCriar | null>(null);
  const [abaFinanceiro, setAbaFinanceiro] = useState<"geral" | "mensal" | "clientes">("geral");
  const [doServidor, setDoServidor] = useState(iniciais);
  const [recorte, setRecorte] = useState<Recorte>(RECORTE_PADRAO);
  /* Quantas linhas a tabela mostra. Com 410 lançamentos, desenhar todos
     de uma vez custava meio segundo de travada a cada troca de filtro —
     e ninguém rola 410 linhas: procura. */
  const [mostrando, setMostrando] = useState(PAGINA);
  /* Blocos por categoria, ligado de saída.
     O dono da agência abriu a tela e disse que estava "tudo misturado":
     salário ao lado de imposto, de software e de aluguel, em fila única.
     A planilha dele separa por rubrica, e é assim que ele lê o mês. */
  const [agrupado, setAgrupado] = useState(true);
  const [criando, setCriando] = useState(false);
  const [importandoExtrato, setImportandoExtrato] = useState(false);
  /* O financeiro é uma tela longa, e o botão de lançar mora no meio dela.
     Quem está conferindo a tabela lá embaixo teria que voltar ao topo só
     para achá-lo. O flutuante entra quando o de cima sai de vista — nunca
     os dois ao mesmo tempo, que seria a mesma ação pedida duas vezes. */
  const ancora = useRef<HTMLDivElement>(null);
  const [lancarLonge, setLancarLonge] = useState(false);
  const [editando, setEditando] = useState<Lancamento | null>(null);

  useEffect(() => {
    const alvo = ancora.current;
    if (!alvo) return;
    const observador = new IntersectionObserver(
      ([entrada]) => setLancarLonge(!entrada.isIntersecting),
      /* A margem negativa desconta o cabeçalho fixo: sem ela o botão
         conta como visível enquanto está escondido atrás dele. */
      { rootMargin: "-72px 0px 0px 0px" },
    );
    observador.observe(alvo);
    return () => observador.disconnect();
  }, []);
  /* Baixa é irreversível pela tela: uma vez pago, só editando o lançamento
     se volta atrás. E a linha inteira do mês vizinho fica a um pixel de
     distância, então o clique errado acontece. */
  const [baixando, setBaixando] = useState<Lancamento | null>(null);

  // Sincroniza com o que o servidor devolve depois de gravar.
  if (iniciais !== doServidor) {
    setDoServidor(iniciais);
    setLancamentos(iniciais);
    setCategorias(categoriasIniciais);
    setClassificacoes(classificacoesIniciais);
    setContas(contasIniciais);
  }

  /* Corte do período em texto: comparar "2026-08-26" >= "2026-06-01" resolve
     sem construir Date, e sem o risco de fuso que isso traria. Os dois
     lados são fechados — foi a falta do limite superior que fazia "este
     mês" somar outubro e novembro. */
  const janela = useMemo(() => janelaDo(recorte, hoje()), [recorte]);

  const noPeriodo = useMemo(
    () =>
      janela
        ? lancamentos.filter((l) => emJanela(l, janela.de, janela.ate))
        : lancamentos,
    [lancamentos, janela],
  );

  /* Lida do plano de contas, e não gravada no lançamento: mover uma
     categoria de classificação reorganiza o histórico inteiro. */
  const classeDe = useMemo(() => {
    const mapa = new Map(
      categorias.map((c) => [c.id, nomeDaClassificacao(c.id, categorias, classificacoes)]),
    );
    return (l: Lancamento) => (l.categoria_id ? (mapa.get(l.categoria_id) ?? null) : null);
  }, [categorias, classificacoes]);

  const visiveis = useMemo(() => {
    const daClasse = recorte.categoriaId.startsWith("cls:")
      ? new Set(
          categorias
            .filter((c) => `cls:${c.classificacao_id}` === recorte.categoriaId)
            .map((c) => c.id),
        )
      : null;
    const termo = slugificar(recorte.busca.trim());

    const filtrados = noPeriodo.filter((l) => {
      if (recorte.tipo !== "todos" && l.tipo !== recorte.tipo) return false;
      if (recorte.status !== "todos" && l.status !== recorte.status)
        return false;
      if (recorte.clienteId === "agencia" && l.cliente_id) return false;
      if (
        recorte.clienteId !== "todos" &&
        recorte.clienteId !== "agencia" &&
        l.cliente_id !== recorte.clienteId
      )
        return false;
      if (recorte.categoriaId === "sem" && l.categoria_id) return false;
      if (daClasse && !(l.categoria_id && daClasse.has(l.categoria_id))) return false;
      if (
        !daClasse &&
        recorte.categoriaId !== "todos" &&
        recorte.categoriaId !== "sem" &&
        l.categoria_id !== recorte.categoriaId
      )
        return false;
      if (recorte.conciliacao === "sim" && !l.conciliado_em) return false;
      if (recorte.conciliacao.startsWith("nao")) {
        if (l.status !== "pago" || l.conciliado_em) return false;
        const conta = recorte.conciliacao.slice(4);
        if (conta && l.conta_id !== conta) return false;
      }
      if (recorte.forma !== "todos" && l.forma_pagamento !== recorte.forma)
        return false;
      if (recorte.valorMin.trim() !== "") {
        const min = Number(recorte.valorMin.replace(",", "."));
        if (Number.isFinite(min) && l.valor < min) return false;
      }
      if (recorte.valorMax.trim() !== "") {
        const max = Number(recorte.valorMax.replace(",", "."));
        if (Number.isFinite(max) && l.valor > max) return false;
      }
      if (termo) {
        const alvo = slugificar(
          `${l.descricao} ${l.cliente ?? ""} ${l.categoria ?? ""} ${classeDe(l) ?? ""}`,
        );
        if (!alvo.includes(termo)) return false;
      }
      return true;
    });

    const ordenado = [...filtrados];
    switch (recorte.ordem) {
      case "vencimento-asc":
        ordenado.sort((a, b) => a.vencimento.localeCompare(b.vencimento));
        break;
      case "valor-desc":
        ordenado.sort((a, b) => b.valor - a.valor);
        break;
      case "valor-asc":
        ordenado.sort((a, b) => a.valor - b.valor);
        break;
      case "cliente":
        ordenado.sort((a, b) =>
          (a.cliente ?? "Agência").localeCompare(
            b.cliente ?? "Agência",
            "pt-BR",
          ),
        );
        break;
      default:
        ordenado.sort((a, b) => b.vencimento.localeCompare(a.vencimento));
    }
    return ordenado;
  }, [noPeriodo, recorte, categorias, classeDe]);

  /* Volta ao topo da paginação a cada troca de recorte: manter a página 4
     depois de filtrar mostra uma tabela vazia num recorte que tem linhas. */
  const assinatura = JSON.stringify(recorte);
  const [ultimoRecorte, setUltimoRecorte] = useState(assinatura);
  if (assinatura !== ultimoRecorte) {
    setUltimoRecorte(assinatura);
    setMostrando(PAGINA);
  }

  const naTela = visiveis.slice(0, mostrando);

  const MESES_EXTENSO = [
    "Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho",
    "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro",
  ];

  const dataHoje = hoje();
  const mesAtualChave = dataHoje.slice(0, 7);
  const mesSelecionadoChave =
    recorte.periodo === "mes_especifico" && recorte.mesEspecifico
      ? recorte.mesEspecifico
      : recorte.periodo === "mes"
        ? mesAtualChave
        : null;

  const tituloPeriodoTopo = (() => {
    if (mesSelecionadoChave) {
      const [a, m] = mesSelecionadoChave.split("-");
      return `${MESES_EXTENSO[Number(m) - 1] ?? m} de ${a}`;
    }
    if (recorte.periodo === "passado") {
      const [a, m] = mesAtualChave.split("-").map(Number);
      const dt = new Date(a, m - 2, 1);
      return `${MESES_EXTENSO[dt.getMonth()]} de ${dt.getFullYear()}`;
    }
    return PERIODOS.find((x) => x.v === recorte.periodo)?.r ?? "Período selecionado";
  })();

  function navegarMes(delta: -1 | 1) {
    const base = mesSelecionadoChave ?? mesAtualChave;
    const [a, m] = base.split("-").map(Number);
    const dt = new Date(a, m - 1 + delta, 1);
    const chave = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}`;
    setRecorte((r) => ({
      ...r,
      periodo: chave === mesAtualChave ? "mes" : "mes_especifico",
      mesEspecifico: chave === mesAtualChave ? "" : chave,
      de: "",
      ate: "",
    }));
  }

  function irParaMes(chave: string) {
    setRecorte((r) => ({
      ...r,
      periodo: chave === mesAtualChave ? "mes" : "mes_especifico",
      mesEspecifico: chave === mesAtualChave ? "" : chave,
      de: "",
      ate: "",
    }));
    setAbaFinanceiro("geral");
  }

  const rotuloPeriodo =
    recorte.periodo === "mes_especifico" && recorte.mesEspecifico
      ? `${recorte.mesEspecifico.slice(5, 7)}/${recorte.mesEspecifico.slice(0, 4)}`
      : (PERIODOS.find((x) => x.v === recorte.periodo)?.r ?? "").toLowerCase();

  /* Fluxo dos ultimos 6 meses somado dos proprios lancamentos. Antes era
     uma constante inventada dentro do arquivo da pagina. */
  const fluxo = useMemo(() => {
    const agora = new Date();
    const meses = Array.from({ length: 6 }, (_, i) => {
      const d = new Date(agora.getFullYear(), agora.getMonth() - (5 - i), 1);
      return {
        chave: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`,
        data: d
          .toLocaleDateString("pt-BR", { month: "short" })
          .replace(".", ""),
        receitas: 0,
        despesas: 0,
      };
    });
    const porChave = new Map(meses.map((m) => [m.chave, m]));
    for (const l of lancamentos) {
      const m = porChave.get(mesDe(l.vencimento));
      if (!m || l.status === "cancelado") continue;
      if (l.tipo === "receita") m.receitas += l.valor;
      else m.despesas += l.valor;
    }
    return meses;
  }, [lancamentos]);

  /* Mesma função da visão geral e dos recebimentos. Antes cada tela tinha
     a sua conta, e "em atraso" aparecia como R$ 12.650, R$ 8.500 e
     R$ 3.500 em três lugares diferentes. */
  const kpis = useMemo(
    () =>
      resumirFinanceiro(visiveis, {
        de: janela?.de ?? "0000-01-01",
        ate: janela?.ate ?? "9999-12-31",
        hoje: hoje(),
      }),
    [visiveis, janela],
  );

  /**
   * Para onde o dinheiro sai, por categoria.
   *
   * A tela mostrava o total de despesas e parava aí. Com 76% do custo em
   * equipe e o resto espalhado por oito rubricas, o total sozinho não diz
   * onde mexer — e era justamente essa a pergunta de quem abre o
   * financeiro depois de ver o resultado no vermelho.
   */
  const porCategoria = useMemo(() => {
    const despesas = visiveis.filter(
      (l) => l.tipo === "despesa" && l.status !== "cancelado",
    );
    const total = despesas.reduce((s, l) => s + l.valor, 0);
    const mapa = new Map<string, { valor: number; itens: Map<string, number> }>();
    for (const l of despesas) {
      const classe = classeDe(l) ?? SEM_CLASSIFICACAO;
      const g = mapa.get(classe) ?? { valor: 0, itens: new Map<string, number>() };
      const cat = l.categoria ?? "Sem categoria";
      g.valor += l.valor;
      g.itens.set(cat, (g.itens.get(cat) ?? 0) + l.valor);
      mapa.set(classe, g);
    }

    const fatia = ([nome, valor]: [string, number]) => ({
      nome,
      valor,
      parte: total ? valor / total : 0,
    });
    return {
      total,
      grupos: [...mapa.entries()]
        .map(([nome, g]) => ({
          ...fatia([nome, g.valor]),
          itens: [...g.itens.entries()].map(fatia).sort((x, y) => y.valor - x.valor),
        }))
        .sort((x, y) => y.valor - x.valor),
    };
  }, [visiveis, classeDe]);

  /**
   * A tabela, já pronta para desenhar.
   *
   * Sai achatada de propósito: cabeçalho de bloco e lançamento no mesmo
   * array. Assim o JSX da linha existe uma vez só — duplicá-lo para o
   * modo agrupado seria garantir que um dia os dois divergissem.
   *
   * O corte por `mostrando` atravessa os blocos, então "mostrar mais"
   * continua valendo: o que se corta é sempre o fim do último bloco.
   */
  const daTabela = useMemo(() => {
    type Item =
      | { chave: string; bloco: { nome: string; qtd: number; soma: number } }
      | { chave: string; lancamento: Lancamento };

    if (!agrupado) {
      return visiveis
        .slice(0, mostrando)
        .map((l): Item => ({ chave: l.id, lancamento: l }));
    }

    const mapa = new Map<string, Lancamento[]>();
    for (const l of visiveis) {
      const classe = classeDe(l);
      const k = `${classe ? `${classe} › ` : ""}${l.categoria ?? "Sem categoria"}`;
      const atual = mapa.get(k);
      if (atual) atual.push(l);
      else mapa.set(k, [l]);
    }

    const blocos = [...mapa.entries()]
      .map(([nome, itens]) => ({
        nome,
        itens,
        soma: itens.reduce((s, l) => s + l.valor, 0),
      }))
      // O maior primeiro: é onde o dinheiro está, e é a pergunta de quem abre.
      .sort((a, b) => b.soma - a.soma);

    const saida: Item[] = [];
    let resta = mostrando;
    for (const b of blocos) {
      if (resta <= 0) break;
      saida.push({
        chave: `bloco:${b.nome}`,
        bloco: { nome: b.nome, qtd: b.itens.length, soma: b.soma },
      });
      for (const l of b.itens.slice(0, resta))
        saida.push({ chave: l.id, lancamento: l });
      resta -= Math.min(resta, b.itens.length);
    }
    return saida;
  }, [visiveis, agrupado, mostrando, classeDe]);

  /* Recebiveis por situacao: onde o dinheiro a receber esta parado. */
  const recebiveis = useMemo(() => {
    const receita = visiveis.filter(
      (l) => l.tipo === "receita" && l.status !== "cancelado",
    );
    const total = receita.reduce((s, l) => s + l.valor, 0) || 1;
    return (["pago", "pendente", "previsto", "atrasado"] as const)
      .map((s) => {
        const doStatus = receita.filter((l) => l.status === s);
        const valor = doStatus.reduce((a, l) => a + l.valor, 0);
        return {
          status: s as string,
          valor,
          qtd: doStatus.length,
          parte: valor / total,
        };
      })
      .filter((f) => f.qtd > 0);
  }, [visiveis]);

  async function baixar(l: Lancamento) {
    setBaixando(null);
    const anterior = lancamentos;
    setLancamentos((x) =>
      x.map((i) =>
        i.id === l.id ? { ...i, status: "pago", pago_em: hoje() } : i,
      ),
    );
    const r = await marcarPago(l.id);
    if (!r.ok) {
      setLancamentos(anterior);
      return toast.error(r.erro ?? "Não foi possível dar baixa.");
    }
    toast.success(
      r.demo
        ? "Baixa registrada (não salva: demonstração)."
        : "Baixa registrada.",
    );
  }

  /**
   * Baixa o recorte visível em CSV.
   *
   * Exporta o que está filtrado, e não a tabela inteira: quem clica aqui
   * acabou de montar um recorte e quer justamente ele — para mandar ao
   * contador, conferir na planilha ou anexar num fechamento.
   *
   * Separador ponto e vírgula e BOM no começo porque o destino quase
   * sempre é o Excel em português: com vírgula ele joga tudo numa coluna
   * só, e sem o BOM os acentos chegam quebrados.
   */
  function exportar() {
    const cabecalho = [
      "Tipo",
      "Descrição",
      "Cliente",
      "Classificação",
      "Categoria",
      "Competência",
      "Vencimento",
      "Status",
      "Valor",
      "Valor pago",
      "Forma",
      "Pago em",
      "Conta",
      "Conciliado",
    ];
    const campo = (v: string | number | null) => {
      const t = String(v ?? "");
      return /[";\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
    };
    const linhas = visiveis.map((l) =>
      [
        l.tipo === "receita" ? "Receita" : "Despesa",
        l.descricao,
        l.cliente ?? "Agência",
        classeDe(l) ?? "",
        l.categoria ?? "",
        l.competencia,
        l.vencimento,
        STATUS_LANCAMENTO.rotulo(l.status),
        l.valor.toFixed(2).replace(".", ","),
        (l.valor_pago ?? 0).toFixed(2).replace(".", ","),
        l.forma_pagamento
          ? (ROTULO_FORMA[l.forma_pagamento] ?? l.forma_pagamento)
          : "",
        l.pago_em ?? "",
        contas.find((c) => c.id === l.conta_id)?.nome ?? "",
        l.conciliado_em ? "Sim" : "Não",
      ]
        .map(campo)
        .join(";"),
    );

    const csv = "\uFEFF" + [cabecalho.join(";"), ...linhas].join("\r\n");
    const url = URL.createObjectURL(
      new Blob([csv], { type: "text/csv;charset=utf-8" }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = `financeiro-${hoje()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success(
      `${visiveis.length} ${visiveis.length === 1 ? "lançamento exportado" : "lançamentos exportados"}.`,
    );
  }

  const resumoMensalPlanilha = useMemo(() => {
    return porMes(lancamentos)
      .map((m) => ({ mes: m.competencia, previsto: m.previsto, recebido: m.recebido }))
      .reverse();
  }, [lancamentos]);

  const totalHistoricoPlanilha = useMemo(
    () =>
      resumoMensalPlanilha.reduce(
        (acc, m) => ({
          previsto: acc.previsto + m.previsto,
          recebido: acc.recebido + m.recebido,
        }),
        { previsto: 0, recebido: 0 },
      ),
    [resumoMensalPlanilha],
  );

  const porClientePeriodo = useMemo(() => {
    const mapa = new Map<
      string,
      { id: string | null; nome: string; previsto: number; recebido: number; qtd: number }
    >();
    let totalRec = 0;
    for (const l of visiveis) {
      if (l.tipo !== "receita" || l.status === "cancelado") continue;
      const chave = l.cliente_id ?? `avulso:${l.cliente ?? "Sem cliente"}`;
      const nome = l.cliente ?? "Avulso / Mentoria";
      const item = mapa.get(chave) ?? { id: l.cliente_id, nome, previsto: 0, recebido: 0, qtd: 0 };
      item.previsto += l.valor;
      if (l.status === "pago") item.recebido += l.valor_pago && l.valor_pago > 0 ? l.valor_pago : l.valor;
      item.qtd += 1;
      totalRec += l.valor;
      mapa.set(chave, item);
    }
    return {
      total: totalRec,
      itens: [...mapa.values()].sort((a, b) => b.previsto - a.previsto),
    };
  }, [visiveis]);

  const resumoFiltrado = useMemo(() => {
    let receitas = 0;
    let despesas = 0;
    let qtdReceitas = 0;
    let qtdDespesas = 0;
    for (const l of visiveis) {
      if (l.tipo === "receita") {
        receitas += l.valor;
        qtdReceitas += 1;
      } else {
        despesas += l.valor;
        qtdDespesas += 1;
      }
    }
    return {
      receitas,
      despesas,
      saldo: receitas - despesas,
      totalBruto: receitas + despesas,
      qtdReceitas,
      qtdDespesas,
    };
  }, [visiveis]);

  const pctRecebido = kpis.previsto > 0 ? Math.min(100, Math.round((kpis.recebido / kpis.previsto) * 100)) : 0;

  async function mudarCategoria(l: Lancamento, categoriaId: string | null, nome?: string) {
    const aplicar = (id: string | null, rotulo: string | null) =>
      setLancamentos((x) =>
        x.map((i) => (i.id === l.id ? { ...i, categoria_id: id, categoria: rotulo } : i)),
      );
    aplicar(categoriaId, nome ?? categorias.find((c) => c.id === categoriaId)?.nome ?? null);
    const r = await trocarCategoria(l.id, l.tipo, categoriaId);
    if (!r.ok) {
      aplicar(l.categoria_id, l.categoria);
      toast.error(r.erro ?? "Não foi possível trocar a categoria.");
    }
  }

  async function remover(l: Lancamento) {
    if (!confirm(`Excluir "${l.descricao}"? Isso não pode ser desfeito.`))
      return;
    const anterior = lancamentos;
    setLancamentos((x) => x.filter((i) => i.id !== l.id));
    const r = await excluirLancamento(l.id);
    if (!r.ok) {
      setLancamentos(anterior);
      return toast.error(r.erro ?? "Não foi possível excluir.");
    }
    toast.success("Lançamento excluído.");
  }

  return (
    <>
      {/* ── CABEÇALHO EXECUTIVO GLASSMORPHISM (MÊS/ANO + ABAS + AÇÕES) ── */}
      <section className="cartao-vidro relative overflow-hidden rounded-2xl p-5">
        <div
          aria-hidden
          className="pointer-events-none absolute -top-24 -left-24 size-64 rounded-full opacity-40 blur-3xl"
          style={{
            background: "radial-gradient(circle, rgba(22,104,245,0.45), transparent 70%)",
          }}
        />

        <div className="relative flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3.5">
            <span className="grid size-11 shrink-0 place-items-center rounded-xl border border-mrg-400/30 bg-mrg-500/15 text-acento-forte shadow-[0_0_24px_-6px_rgba(22,104,245,0.65)]">
              <CalendarDays className="size-5" />
            </span>

            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[10.5px] font-bold tracking-[0.14em] text-cinza uppercase">
                  Competência ativa
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-borda bg-nevoa/80 px-2.5 py-0.5 text-[11px] font-medium text-grafite">
                  <span className="size-1.5 rounded-full bg-sucesso shadow-[0_0_8px_#2fd39b]" />
                  Hoje · {dataHoje.split("-").reverse().join("/")}
                </span>
              </div>

              <div className="mt-1 flex flex-wrap items-center gap-2.5">
                <h2 className="font-display text-2xl font-extrabold tracking-tight text-tinta">
                  {tituloPeriodoTopo}
                </h2>
                <div className="inline-flex items-center gap-0.5 rounded-xl border border-borda-forte bg-concha/80 p-0.5 backdrop-blur-md">
                  <button
                    type="button"
                    onClick={() => navegarMes(-1)}
                    title="Mês anterior"
                    className="grid size-7 place-items-center rounded-lg text-grafite transition-colors hover:bg-nevoa hover:text-tinta"
                  >
                    <ChevronLeft className="size-4" />
                  </button>
                  <select
                    aria-label="Ir para mês específico"
                    value={mesSelecionadoChave ?? ""}
                    onChange={(e) => {
                      if (e.target.value) irParaMes(e.target.value);
                    }}
                    className="cursor-pointer bg-transparent px-2 text-xs font-semibold text-tinta outline-none"
                  >
                    <option value="">Selecionar mês…</option>
                    {resumoMensalPlanilha.map((m) => {
                      const [a, mes] = m.mes.split("-");
                      return (
                        <option key={m.mes} value={m.mes}>
                          {MESES_EXTENSO[Number(mes) - 1]?.slice(0, 3)}/{a}
                        </option>
                      );
                    })}
                  </select>
                  <button
                    type="button"
                    onClick={() => navegarMes(1)}
                    title="Próximo mês"
                    className="grid size-7 place-items-center rounded-lg text-grafite transition-colors hover:bg-nevoa hover:text-tinta"
                  >
                    <ChevronRight className="size-4" />
                  </button>
                </div>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/painel/recebimentos"
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-sucesso/25 bg-sucesso/10 px-3.5 text-xs font-semibold text-sucesso transition-all hover:border-sucesso/45 hover:bg-sucesso/15"
            >
              <CheckSquare className="size-3.5" />
              Recebimentos
            </Link>
            <button
              type="button"
              onClick={() => setImportandoExtrato(true)}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-mrg-400/35 bg-mrg-500/15 px-3.5 text-xs font-semibold text-acento-forte transition-all hover:border-mrg-300/60 hover:bg-mrg-500/25"
            >
              <Sparkles className="size-3.5" />
              Importar Extrato / Foto
            </button>
            <button
              type="button"
              onClick={() => setPlanoAberto(true)}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-borda-forte bg-nevoa/80 px-3.5 text-xs font-semibold text-grafite transition-all hover:border-mrg-400/35 hover:bg-nevoa-2 hover:text-tinta"
            >
              <Tag className="size-3.5" />
              Plano de contas
            </button>
            <Botao tamanho="sm" onClick={() => setCriando(true)} className="h-9 rounded-xl shadow-[0_8px_24px_-8px_rgba(22,104,245,0.75)]">
              <Plus className="size-4" />
              Novo lançamento
            </Botao>
          </div>
        </div>

        {/* Barra inferior: Abas segmentadas + Meta de recebimento */}
        <div className="relative mt-4 flex flex-wrap items-center justify-between gap-4 border-t border-borda/70 pt-4">
          <div className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-borda bg-concha/70 p-1">
            {(
              [
                { id: "geral", rotulo: "Visão Geral", icone: <LayoutList className="size-3.5" /> },
                { id: "mensal", rotulo: `Resumo Mensal (${resumoMensalPlanilha.length}m)`, icone: <Table2 className="size-3.5" /> },
                { id: "clientes", rotulo: "Por Cliente", icone: <Building2 className="size-3.5" /> },
              ] as const
            ).map((aba) => (
              <button
                key={aba.id}
                type="button"
                onClick={() => setAbaFinanceiro(aba.id)}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all",
                  abaFinanceiro === aba.id
                    ? "bg-gradient-to-r from-mrg-500/25 to-mrg-500/10 text-acento-forte ring-1 ring-inset ring-mrg-400/35 shadow-sm"
                    : "text-cinza hover:text-tinta",
                )}
              >
                {aba.icone}
                {aba.rotulo}
              </button>
            ))}
          </div>

          <div className="flex min-w-60 flex-1 items-center gap-3 sm:max-w-sm">
            <div className="flex-1">
              <div className="flex items-baseline justify-between gap-2 text-xs">
                <span className="font-medium text-grafite">
                  Recebido no período
                </span>
                <span className="font-display font-bold tabular-nums text-sucesso">
                  {pctRecebido}%{" "}
                  <span className="font-sans text-[11px] font-normal text-cinza">
                    ({brl(kpis.recebido)} / {brl(kpis.previsto)})
                  </span>
                </span>
              </div>
              <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-nevoa-2">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-sucesso/80 to-sucesso shadow-[0_0_12px_rgba(47,211,155,0.55)] transition-all duration-500"
                  style={{ width: `${pctRecebido}%` }}
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── 4 CARDS EXECUTIVOS FINTECH (GLASS BENTO) ── */}
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {/* Card 1: Recebido */}
        <div className="cartao-vidro group relative overflow-hidden rounded-2xl p-5 transition-all hover:border-sucesso/35">
          <div
            aria-hidden
            className="pointer-events-none absolute -top-12 -right-12 size-32 rounded-full opacity-25 blur-2xl transition-opacity group-hover:opacity-45"
            style={{ background: "radial-gradient(circle, #2fd39b, transparent 70%)" }}
          />
          <div className="relative flex items-center justify-between gap-2">
            <span className="grid size-9 place-items-center rounded-xl border border-sucesso/25 bg-sucesso/15 text-sucesso">
              <TrendingUp className="size-4" />
            </span>
            <span className="rounded-full border border-sucesso/25 bg-sucesso/10 px-2.5 py-0.5 text-[11px] font-bold tabular-nums text-sucesso">
              {pctRecebido}% recebido
            </span>
          </div>
          <p className="relative mt-4 text-xs font-semibold text-cinza">
            Recebido · {rotuloPeriodo}
          </p>
          <p className="relative mt-1 font-display text-[26px] leading-tight font-extrabold tracking-tight tabular-nums text-tinta">
            {brl(kpis.recebido)}
          </p>
          <div className="relative mt-3 flex items-center justify-between border-t border-borda/60 pt-2.5 text-[11.5px]">
            <span className="text-grafite">Previsto: <strong className="font-semibold text-tinta tabular-nums">{brl(kpis.previsto)}</strong></span>
            <span className="text-cinza tabular-nums">{numero(kpis.cobrancas)} {kpis.cobrancas === 1 ? "cob." : "cobs."}</span>
          </div>
        </div>

        {/* Card 2: Despesas */}
        <div className="cartao-vidro group relative overflow-hidden rounded-2xl p-5 transition-all hover:border-perigo/35">
          <div
            aria-hidden
            className="pointer-events-none absolute -top-12 -right-12 size-32 rounded-full opacity-20 blur-2xl transition-opacity group-hover:opacity-40"
            style={{ background: "radial-gradient(circle, #ff6b7d, transparent 70%)" }}
          />
          <div className="relative flex items-center justify-between gap-2">
            <span className="grid size-9 place-items-center rounded-xl border border-perigo/25 bg-perigo/15 text-perigo">
              <TrendingDown className="size-4" />
            </span>
            <span className="rounded-full border border-borda bg-nevoa/80 px-2.5 py-0.5 text-[11px] font-semibold tabular-nums text-grafite">
              {kpis.recebido > 0 ? `${Math.round((kpis.despesas / kpis.recebido) * 100)}% da receita` : "Saídas"}
            </span>
          </div>
          <p className="relative mt-4 text-xs font-semibold text-cinza">
            Despesas · {rotuloPeriodo}
          </p>
          <p className="relative mt-1 font-display text-[26px] leading-tight font-extrabold tracking-tight tabular-nums text-tinta">
            {brl(kpis.despesas)}
          </p>
          <div className="relative mt-3 flex items-center justify-between border-t border-borda/60 pt-2.5 text-[11.5px]">
            <span className="text-grafite">Custos operacionais e equipe</span>
            <span className="text-cinza">No período</span>
          </div>
        </div>

        {/* Card 3: Resultado Líquido */}
        <div className="cartao-vidro group relative overflow-hidden rounded-2xl p-5 transition-all hover:border-mrg-400/40">
          <div
            aria-hidden
            className="pointer-events-none absolute -top-12 -right-12 size-32 rounded-full opacity-25 blur-2xl transition-opacity group-hover:opacity-45"
            style={{
              background:
                kpis.resultado >= 0
                  ? "radial-gradient(circle, #5798ff, transparent 70%)"
                  : "radial-gradient(circle, #ff6b7d, transparent 70%)",
            }}
          />
          <div className="relative flex items-center justify-between gap-2">
            <span
              className={cn(
                "grid size-9 place-items-center rounded-xl border",
                kpis.resultado >= 0
                  ? "border-mrg-400/30 bg-mrg-500/15 text-acento-forte"
                  : "border-perigo/30 bg-perigo/15 text-perigo",
              )}
            >
              <Scale className="size-4" />
            </span>
            <span
              className={cn(
                "rounded-full border px-2.5 py-0.5 text-[11px] font-bold tabular-nums",
                kpis.resultado >= 0
                  ? "border-mrg-400/30 bg-mrg-500/15 text-acento-forte"
                  : "border-perigo/30 bg-perigo/15 text-perigo",
              )}
            >
              {kpis.recebido > 0
                ? `Margem ${Math.round((kpis.resultado / kpis.recebido) * 100)}%`
                : kpis.resultado >= 0
                  ? "No azul"
                  : "No vermelho"}
            </span>
          </div>
          <p className="relative mt-4 text-xs font-semibold text-cinza">
            {kpis.resultado >= 0 ? "Saldo líquido (no azul)" : "Saldo líquido (no vermelho)"}
          </p>
          <p className="relative mt-1 font-display text-[26px] leading-tight font-extrabold tracking-tight tabular-nums text-tinta">
            {brl(kpis.resultado)}
          </p>
          <div className="relative mt-3 flex items-center justify-between border-t border-borda/60 pt-2.5 text-[11.5px]">
            <span className="text-grafite">
              Projetado: <strong className="font-semibold text-tinta tabular-nums">{brl(kpis.resultadoPrevisto)}</strong>
            </span>
            <span className="text-cinza">se todos pagarem</span>
          </div>
        </div>

        {/* Card 4: Atrasado */}
        <div className="cartao-vidro group relative overflow-hidden rounded-2xl p-5 transition-all hover:border-alerta/40">
          <div
            aria-hidden
            className="pointer-events-none absolute -top-12 -right-12 size-32 rounded-full opacity-25 blur-2xl transition-opacity group-hover:opacity-45"
            style={{ background: "radial-gradient(circle, #f5a524, transparent 70%)" }}
          />
          <div className="relative flex items-center justify-between gap-2">
            <span className="grid size-9 place-items-center rounded-xl border border-alerta/30 bg-alerta/15 text-alerta">
              <AlertTriangle className="size-4" />
            </span>
            <span
              className={cn(
                "rounded-full border px-2.5 py-0.5 text-[11px] font-bold tabular-nums",
                kpis.qtdAtrasada > 0
                  ? "border-alerta/35 bg-alerta/15 text-alerta"
                  : "border-sucesso/30 bg-sucesso/10 text-sucesso",
              )}
            >
              {kpis.qtdAtrasada > 0
                ? `${numero(kpis.qtdAtrasada)} vencida${kpis.qtdAtrasada === 1 ? "" : "s"}`
                : "Em dia"}
            </span>
          </div>
          <p className="relative mt-4 text-xs font-semibold text-cinza">
            A receber em atraso
          </p>
          <p className="relative mt-1 font-display text-[26px] leading-tight font-extrabold tracking-tight tabular-nums text-tinta">
            {brl(kpis.atrasado)}
          </p>
          <div className="relative mt-3 flex items-center justify-between border-t border-borda/60 pt-2.5 text-[11.5px]">
            <span className="text-grafite">
              {kpis.qtdAtrasada > 0 ? "Ação de cobrança pendente" : "Nenhuma cobrança vencida"}
            </span>
            {kpis.qtdAtrasada > 0 && (
              <button
                type="button"
                onClick={() => {
                  setRecorte((r) => ({ ...r, status: "atrasado" }));
                  setAbaFinanceiro("geral");
                }}
                className="font-semibold text-alerta transition-colors hover:underline"
              >
                Filtrar →
              </button>
            )}
          </div>
        </div>
      </section>

      {/* ── ABA 2: RESUMO MENSAL COMPLETO (ESPELHO DA PLANILHA — 33 MESES) ── */}
      {abaFinanceiro === "mensal" && (
        <section className="cartao-vidro overflow-hidden rounded-2xl">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-borda px-5 py-4">
            <div>
              <h3 className="font-display text-base font-bold text-tinta">
                Resumo Mensal · Histórico Completo ({resumoMensalPlanilha.length} meses)
              </h3>
              <p className="text-xs text-cinza">
                Clique em qualquer mês para abrir os lançamentos detalhados daquela competência.
              </p>
            </div>
            <div className="flex flex-wrap gap-3 text-xs">
              <span className="rounded-lg bg-nevoa px-3 py-1.5 text-cinza">
                Total previsto:{" "}
                <strong className="text-tinta">{brl(totalHistoricoPlanilha.previsto)}</strong>
              </span>
              <span className="rounded-lg bg-sucesso/15 px-3 py-1.5 text-sucesso">
                Total recebido:{" "}
                <strong>{brl(totalHistoricoPlanilha.recebido)}</strong>
              </span>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-borda bg-nevoa text-[11px] text-cinza uppercase">
                <tr>
                  <th className="px-5 py-3">Mês / Ano</th>
                  <th className="px-5 py-3 text-right">Total Previsto</th>
                  <th className="px-5 py-3 text-right">Total Recebido</th>
                  <th className="px-5 py-3 text-right">Em aberto</th>
                  <th className="px-5 py-3 w-44">Adimplência</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-borda">
                {resumoMensalPlanilha.map((m) => {
                  const aberto = Math.max(0, m.previsto - m.recebido);
                  const pct = m.previsto > 0 ? Math.min(100, Math.round((m.recebido / m.previsto) * 100)) : 0;
                  const [ano, mes] = m.mes.split("-");
                  return (
                    <tr
                      key={m.mes}
                      onClick={() => irParaMes(m.mes)}
                      className="cursor-pointer transition-colors hover:bg-nevoa/60"
                    >
                      <td className="px-5 py-3 font-semibold text-tinta">
                        {MESES_EXTENSO[Number(mes) - 1] ?? mes} / {ano}
                      </td>
                      <td className="px-5 py-3 text-right tabular-nums text-grafite">
                        {brl(m.previsto)}
                      </td>
                      <td className="px-5 py-3 text-right font-semibold tabular-nums text-sucesso">
                        {brl(m.recebido)}
                      </td>
                      <td
                        className={`px-5 py-3 text-right tabular-nums ${
                          aberto > 0 ? "font-semibold text-alerta" : "text-cinza-claro"
                        }`}
                      >
                        {aberto > 0 ? brl(aberto) : "—"}
                      </td>
                      <td className="px-5 py-3">
                        <div className="flex items-center gap-2">
                          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-nevoa-2">
                            <div
                              className="h-full rounded-full bg-sucesso"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <span className="w-9 text-right text-[11px] font-semibold tabular-nums text-cinza">
                            {pct}%
                          </span>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* ── ABA 3: FATURAMENTO POR CLIENTE NO PERÍODO ── */}
      {abaFinanceiro === "clientes" && (
        <section className="cartao-vidro overflow-hidden rounded-2xl">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-borda px-5 py-4">
            <div>
              <h3 className="font-display text-base font-bold text-tinta">
                Faturamento por Cliente · {tituloPeriodoTopo}
              </h3>
              <p className="text-xs text-cinza">
                Clique em um cliente para filtrar todos os lançamentos dele.
              </p>
            </div>
            <span className="font-display text-sm font-bold text-tinta">
              {brl(porClientePeriodo.total)}
            </span>
          </div>
          {porClientePeriodo.itens.length === 0 ? (
            <p className="p-8 text-center text-sm text-cinza">
              Nenhuma receita encontrada neste período.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-borda bg-nevoa text-[11px] text-cinza uppercase">
                  <tr>
                    <th className="px-5 py-3">Cliente</th>
                    <th className="px-5 py-3 text-right">Cobranças</th>
                    <th className="px-5 py-3 text-right">Previsto</th>
                    <th className="px-5 py-3 text-right">Recebido</th>
                    <th className="px-5 py-3 text-right">Em aberto</th>
                    <th className="px-5 py-3 w-36">Participação</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-borda">
                  {porClientePeriodo.itens.map((c) => {
                    const aberto = Math.max(0, c.previsto - c.recebido);
                    const part =
                      porClientePeriodo.total > 0
                        ? Math.round((c.previsto / porClientePeriodo.total) * 100)
                        : 0;
                    return (
                      <tr
                        key={c.nome}
                        onClick={() => {
                          setRecorte((r) => ({
                            ...r,
                            clienteId: c.id ?? "agencia",
                          }));
                          setAbaFinanceiro("geral");
                        }}
                        className="cursor-pointer transition-colors hover:bg-nevoa/60"
                      >
                        <td className="px-5 py-3 font-semibold text-tinta">{c.nome}</td>
                        <td className="px-5 py-3 text-right tabular-nums text-cinza">{c.qtd}</td>
                        <td className="px-5 py-3 text-right tabular-nums text-grafite">
                          {brl(c.previsto)}
                        </td>
                        <td className="px-5 py-3 text-right font-semibold tabular-nums text-sucesso">
                          {brl(c.recebido)}
                        </td>
                        <td
                          className={`px-5 py-3 text-right tabular-nums ${
                            aberto > 0 ? "font-semibold text-alerta" : "text-cinza-claro"
                          }`}
                        >
                          {aberto > 0 ? brl(aberto) : "—"}
                        </td>
                        <td className="px-5 py-3">
                          <div className="flex items-center gap-2">
                            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-nevoa-2">
                              <div
                                className="h-full rounded-full bg-mrg-500"
                                style={{ width: `${Math.max(part, 2)}%` }}
                              />
                            </div>
                            <span className="w-8 text-right text-[11px] tabular-nums text-cinza">
                              {part}%
                            </span>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {abaFinanceiro === "geral" && (
      <>
      <section className="grid gap-4 lg:grid-cols-3">
        <div className="cartao-vidro rounded-2xl p-5 lg:col-span-2">
          <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-bold text-tinta">
                Fluxo de caixa
              </h2>
              <p className="mt-0.5 text-xs text-cinza">
                Entradas e saídas somadas por mês de vencimento · últimos 6 meses
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-sucesso/25 bg-sucesso/10 px-2.5 py-1 text-sucesso">
                <span className="size-2 rounded-full bg-sucesso" />
                Entradas
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-perigo/25 bg-perigo/10 px-2.5 py-1 text-perigo">
                <span className="size-2 rounded-full bg-perigo" />
                Saídas
              </span>
            </div>
          </div>
          <GraficoArea
            dados={fluxo}
            series={[
              { chave: "receitas", rotulo: "Receitas", cor: "menta" },
              { chave: "despesas", rotulo: "Despesas", cor: "vermelho" },
            ]}
            altura={256}
            rotuloX={(v) => v}
          />
        </div>

        <div className="cartao-vidro flex flex-col justify-between rounded-2xl p-5">
          <div>
            <h2 className="font-display text-base font-bold text-tinta">
              Saúde dos recebíveis
            </h2>
            <p className="mt-0.5 text-xs text-cinza">
              Distribuição das cobranças do período (clique para filtrar)
            </p>
          </div>

          {recebiveis.length === 0 ? (
            <p className="my-auto py-10 text-center text-sm text-cinza-claro">
              Nenhuma receita lançada ainda.
            </p>
          ) : (
            <div className="mt-4 flex flex-1 flex-col justify-between gap-4">
              {/* Donut SVG com percentual recebido no centro */}
              <div className="relative mx-auto flex size-36 items-center justify-center">
                <svg viewBox="0 0 120 120" className="size-full -rotate-90">
                  <circle
                    cx="60"
                    cy="60"
                    r="46"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="12"
                    className="text-nevoa-2"
                  />
                  {(() => {
                    const circ = 2 * Math.PI * 46;
                    let offset = 0;
                    const cores: Record<string, string> = {
                      pago: "#2fd39b",
                      pendente: "#f5a524",
                      previsto: "#5798ff",
                      atrasado: "#ff6b7d",
                    };
                    return recebiveis.map((f) => {
                      const len = Math.max(f.parte * circ, 4);
                      const seg = (
                        <circle
                          key={f.status}
                          cx="60"
                          cy="60"
                          r="46"
                          fill="none"
                          stroke={cores[f.status] ?? "#5798ff"}
                          strokeWidth="12"
                          strokeDasharray={`${len} ${circ}`}
                          strokeDashoffset={-offset}
                          strokeLinecap="butt"
                        />
                      );
                      offset += len;
                      return seg;
                    });
                  })()}
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                  <span className="font-display text-2xl font-extrabold tabular-nums text-tinta">
                    {pctRecebido}%
                  </span>
                  <span className="text-[10px] font-semibold tracking-wider text-cinza uppercase">
                    recebido
                  </span>
                </div>
              </div>

              <ul className="space-y-2">
                {recebiveis.map((f) => (
                  <li key={f.status}>
                    <button
                      type="button"
                      onClick={() =>
                        setRecorte((r) => ({
                          ...r,
                          status: r.status === f.status ? "todos" : f.status,
                        }))
                      }
                      className={cn(
                        "flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left transition-all",
                        recorte.status === f.status
                          ? "border-mrg-400/45 bg-mrg-500/15"
                          : "border-borda/70 bg-nevoa/50 hover:border-borda-forte hover:bg-nevoa",
                      )}
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span className={`size-2.5 shrink-0 rounded-full ${BARRA[f.status]}`} />
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-tinta">
                            {STATUS_LANCAMENTO.rotulo(f.status)}
                          </p>
                          <p className="text-[10.5px] text-cinza">
                            {numero(f.qtd)} {f.qtd === 1 ? "lançamento" : "lançamentos"} · {numero(f.parte * 100, 0)}%
                          </p>
                        </div>
                      </div>
                      <span className="shrink-0 font-display text-xs font-bold tabular-nums text-tinta">
                        {brl(f.valor)}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </section>

      <PainelContas
        contas={contas}
        aoPedirConta={(conta) => setPedidoConta({ conta })}
        aoArquivar={(id) => setContas((x) => x.filter((c) => c.id !== id))}
        aoVerPendentes={(id) => {
          /* A pendência pode ser de qualquer mês: só o período inteiro mostra todas. */
          setRecorte({ ...RECORTE_PADRAO, periodo: "tudo", conciliacao: `nao:${id}` });
          ancora.current?.scrollIntoView({ block: "center" });
        }}
      />

      {porCategoria.total > 0 && (
        <section className="cartao-vidro rounded-2xl p-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-bold text-tinta">
                Para onde vai o dinheiro
              </h2>
              <p className="mt-0.5 text-xs text-cinza">
                Despesas do recorte, por classificação e categoria
              </p>
            </div>
            <p className="font-display text-sm font-bold tabular-nums text-perigo">
              {brl(porCategoria.total)}
            </p>
          </div>

          <div className="mt-4 space-y-5">
            {porCategoria.grupos.map((g) => (
              <div key={g.nome}>
                {/* Sem nenhuma classificação criada, o título só repetiria o total. */}
                {(porCategoria.grupos.length > 1 || g.nome !== SEM_CLASSIFICACAO) && (
                  <div className="flex items-baseline justify-between gap-3 border-b border-borda pb-1.5 text-[13px] font-bold text-tinta">
                    <span className="min-w-0 truncate">{g.nome}</span>
                    <span className="shrink-0 tabular-nums">
                      {brl(g.valor)}
                      <span className="ml-2 inline-block w-9 text-right text-cinza">
                        {Math.round(g.parte * 100)}%
                      </span>
                    </span>
                  </div>
                )}
                <ul className="mt-3 grid gap-x-8 gap-y-3 sm:grid-cols-2">
                  {g.itens.map((c) => (
                    <li key={c.nome}>
                      <div className="flex items-baseline justify-between gap-3">
                        <span className="min-w-0 truncate text-[13px] text-grafite">
                          {c.nome}
                        </span>
                        <span className="shrink-0 text-[13px] tabular-nums text-cinza">
                          {brl(c.valor)}
                          <span className="ml-2 inline-block w-9 text-right text-cinza-claro">
                            {Math.round(c.parte * 100)}%
                          </span>
                        </span>
                      </div>
                      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-nevoa-2">
                        <div
                          className="h-full rounded-full bg-perigo"
                          style={{ width: `${Math.max(c.parte * 100, 1)}%` }}
                        />
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="space-y-4 pb-20">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-base font-bold text-tinta">
            Lançamentos
          </h2>
          <div ref={ancora} className="flex items-center gap-2">
            {/* Alternar, não decidir para sempre: quem procura um
                lançamento quer a fila corrida; quem fecha o mês quer os
                blocos. */}
            <button
              type="button"
              onClick={() => setAgrupado((v) => !v)}
              aria-pressed={agrupado}
              title={agrupado ? "Ver em fila única" : "Separar por categoria"}
              className="foco-anel inline-flex h-9 items-center gap-1.5 rounded-sm border border-borda-forte bg-nevoa px-3 text-xs font-medium text-grafite transition-colors hover:bg-nevoa-2 hover:text-tinta"
            >
              {agrupado ? (
                <Rows3 className="size-4" />
              ) : (
                <LayoutList className="size-4" />
              )}
              {agrupado ? "Em blocos" : "Em lista"}
            </button>
            <button
              type="button"
              onClick={exportar}
              disabled={!visiveis.length}
              className="foco-anel inline-flex h-9 items-center gap-1.5 rounded-sm border border-borda-forte bg-nevoa px-3 text-xs font-medium text-grafite transition-colors hover:bg-nevoa-2 hover:text-tinta disabled:opacity-40"
            >
              <Download className="size-4" />
              Exportar
            </button>
            <Botao tamanho="sm" onClick={() => setCriando(true)}>
              <Plus className="size-4" />
              Novo lançamento
            </Botao>
          </div>
        </div>

        <BarraFiltros
          recorte={recorte}
          aoMudar={setRecorte}
          clientes={clientes}
          categorias={categorias}
          classificacoes={classificacoes}
          contas={contas}
          encontrados={visiveis.length}
          resumoFiltro={resumoFiltrado}
        />

        {visiveis.length === 0 ? (
          <p className="cartao p-10 text-center text-sm text-cinza-claro">
            Nenhum lançamento neste recorte.
          </p>
        ) : (
          <Tabela>
            <Cabecalhos
              colunas={[
                "Descrição",
                "Cliente",
                "Categoria",
                "Vencimento",
                "Status",
                "Valor",
                "",
              ]}
            />
            <tbody>
              {daTabela.map((item) => {
                if ("bloco" in item) {
                  return (
                    <tr
                      key={item.chave}
                      className="border-b border-borda bg-nevoa/70"
                    >
                      <Celula
                        colSpan={5}
                        className="py-2 text-[11px] font-semibold tracking-wider text-cinza-claro uppercase"
                      >
                        {item.bloco.nome}
                        <span className="ml-2 tracking-normal text-cinza normal-case">
                          {item.bloco.qtd}{" "}
                          {item.bloco.qtd === 1 ? "lançamento" : "lançamentos"}
                        </span>
                      </Celula>
                      <Celula className="py-2 text-right font-display text-xs font-bold whitespace-nowrap text-tinta">
                        {brl(item.bloco.soma)}
                      </Celula>
                      <Celula className="py-2" />
                    </tr>
                  );
                }
                const l = item.lancamento;
                return (
                  <Linha key={item.chave}>
                    <Celula>
                      <div className="flex items-center gap-3">
                        <span
                          className={`grid size-8 shrink-0 place-items-center rounded-full ${
                            l.tipo === "receita"
                              ? "bg-chip-menta text-sucesso"
                              : "bg-chip-rosa text-perigo"
                          }`}
                        >
                          {l.tipo === "receita" ? (
                            <TrendingUp className="size-4" />
                          ) : (
                            <TrendingDown className="size-4" />
                          )}
                        </span>
                        <span className="font-medium text-tinta">
                          {l.descricao}
                        </span>
                      </div>
                    </Celula>
                    <Celula className="text-cinza">
                      {l.cliente ?? "Agência"}
                    </Celula>
                    <Celula className="text-cinza">
                      <SelecaoCategoria
                        rotulo={`Categoria de ${l.descricao}`}
                        valor={l.categoria_id}
                        tipo={l.tipo}
                        categorias={categorias}
                        classificacoes={classificacoes}
                        aoMudar={(id) => mudarCategoria(l, id)}
                        aoPedirCriar={() =>
                          setPedidoCriar({
                            alvo: "categoria",
                            tipo: l.tipo,
                            aoCriar: (nova) => mudarCategoria(l, nova.id, nova.nome),
                          })
                        }
                        className="w-44"
                      />
                    </Celula>
                    <Celula className="text-cinza">
                      {dataCompleta(l.vencimento)}
                    </Celula>
                    <Celula>
                      <Etiqueta tom={STATUS_LANCAMENTO.tom(l.status)}>
                        {STATUS_LANCAMENTO.rotulo(l.status)}
                      </Etiqueta>
                      {l.status === "pago" && (
                        <button
                          type="button"
                          onClick={() => setConciliando(l)}
                          aria-label={`Conciliar ou revisar ${l.descricao}`}
                          className={cn(
                            "foco-anel mt-1.5 block rounded text-[11px] font-semibold whitespace-nowrap hover:underline",
                            l.conciliado_em ? "text-sucesso" : "text-acento-forte",
                          )}
                        >
                          {l.conciliado_em
                            ? `✓ ${contas.find((c) => c.id === l.conta_id)?.nome ?? "Conciliado"}`
                            : "Conciliar / revisar"}
                        </button>
                      )}
                    </Celula>
                    <Celula
                      className={`text-right font-display font-bold whitespace-nowrap ${
                        l.tipo === "receita" ? "text-sucesso" : "text-perigo"
                      }`}
                    >
                      {l.tipo === "receita" ? "+" : "−"} {brl(l.valor)}
                    </Celula>
                    <Celula>
                      <div className="flex items-center justify-end gap-1">
                        {/* Verde e com contorno desde o repouso, não só no
                          hover: era o cinza igual ao dos outros dois, e a
                          ação mais usada da tela ficava indistinguível de
                          "editar" e "excluir" — e vizinha da lixeira. */}
                        {l.status !== "pago" && (
                          <button
                            type="button"
                            title="Dar baixa"
                            aria-label={`Dar baixa em ${l.descricao}`}
                            onClick={() => setBaixando(l)}
                            className="foco-anel flex items-center gap-1.5 rounded-full border border-sucesso/40 bg-sucesso/12 px-2.5 py-1.5 text-[12px] font-semibold text-sucesso transition-colors hover:bg-sucesso hover:text-papel"
                          >
                            <Check className="size-4" strokeWidth={2.5} />
                            <span className="hidden sm:inline">Baixa</span>
                          </button>
                        )}
                        <Acao rotulo="Editar" onClick={() => setEditando(l)}>
                          <Pencil className="size-4" />
                        </Acao>
                        <Acao
                          rotulo="Excluir"
                          onClick={() => remover(l)}
                          classe="hover:bg-chip-rosa hover:text-perigo"
                        >
                          <Trash2 className="size-4" />
                        </Acao>
                      </div>
                    </Celula>
                  </Linha>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-borda-forte bg-nevoa/80">
                <Celula colSpan={5} className="py-3.5 text-xs font-bold tracking-wider text-grafite uppercase">
                  Total dos {visiveis.length.toLocaleString("pt-BR")}{" "}
                  {visiveis.length === 1 ? "lançamento filtrado" : "lançamentos filtrados"}
                </Celula>
                <Celula
                  className={cn(
                    "py-3.5 text-right font-display text-sm font-extrabold whitespace-nowrap tabular-nums",
                    resumoFiltrado.saldo >= 0 ? "text-sucesso" : "text-perigo",
                  )}
                >
                  {brl(
                    resumoFiltrado.qtdReceitas > 0 && resumoFiltrado.qtdDespesas > 0
                      ? resumoFiltrado.saldo
                      : resumoFiltrado.totalBruto,
                  )}
                </Celula>
                <Celula className="py-3.5" />
              </tr>
            </tfoot>
          </Tabela>
        )}

        {visiveis.length > naTela.length && (
          <button
            onClick={() => setMostrando((n) => n + PAGINA)}
            className="foco-anel w-full rounded-md border border-borda py-2.5 text-xs font-semibold text-grafite transition-colors hover:border-borda-forte hover:text-tinta"
          >
            Mostrar mais {Math.min(PAGINA, visiveis.length - naTela.length)} de{" "}
            {(visiveis.length - naTela.length).toLocaleString("pt-BR")}{" "}
            restantes
          </button>
        )}
      </section>
      </>
      )}

      {baixando && (
        <ConfirmarBaixa
          lancamento={baixando}
          aoFechar={() => setBaixando(null)}
          aoConfirmar={() => baixar(baixando)}
        />
      )}

      {importandoExtrato && (
        <ModalImportarExtrato
          clientes={clientes}
          categorias={categorias}
          classificacoes={classificacoes}
          aoPedirCriar={setPedidoCriar}
          aoFechar={() => setImportandoExtrato(false)}
          contas={contas}
          aoPedirConta={(aoCriar) => setPedidoConta({ conta: null, aoCriar })}
          aoImportar={(novos) => {
            /* Só na demonstração: com banco, o servidor já devolve a lista. */
            const ids = new Set(novos.map((n) => n.id));
            setLancamentos((x) => [...novos, ...x.filter((l) => !ids.has(l.id))]);
          }}
        />
      )}

      {criando && (
        <Dialogo
          clientes={clientes}
          categorias={categorias}
          classificacoes={classificacoes}
          aoPedirCriar={setPedidoCriar}
          aoFechar={() => setCriando(false)}
          aoSalvar={(l) => setLancamentos((x) => [l, ...x])}
        />
      )}
      {editando && (
        <Dialogo
          clientes={clientes}
          categorias={categorias}
          classificacoes={classificacoes}
          aoPedirCriar={setPedidoCriar}
          lancamento={editando}
          aoFechar={() => setEditando(null)}
          aoSalvar={(l) =>
            setLancamentos((x) => x.map((i) => (i.id === l.id ? l : i)))
          }
        />
      )}

      {planoAberto && (
        <PlanoDeContas
          categorias={categorias}
          classificacoes={classificacoes}
          aoFechar={() => setPlanoAberto(false)}
          aoPedirCriar={setPedidoCriar}
          aoMudarClassificacao={(c) => setClassificacoes((x) => comItem(x, c))}
          aoMudarCategoria={(c) => {
            setCategorias((x) => comItem(x, c));
            setLancamentos((x) =>
              x.map((l) => (l.categoria_id === c.id ? { ...l, categoria: c.nome } : l)),
            );
          }}
          aoExcluirClassificacao={(id) => {
            setClassificacoes((x) => x.filter((c) => c.id !== id));
            setCategorias((x) =>
              x.map((c) => (c.classificacao_id === id ? { ...c, classificacao_id: null } : c)),
            );
          }}
          aoExcluirCategoria={(id, destino) => {
            const nome = categorias.find((c) => c.id === destino)?.nome ?? null;
            setCategorias((x) => x.filter((c) => c.id !== id));
            setLancamentos((x) =>
              x.map((l) =>
                l.categoria_id === id ? { ...l, categoria_id: destino, categoria: nome } : l,
              ),
            );
          }}
        />
      )}

      {conciliando && (
        <DialogoConciliar
          lancamento={conciliando}
          contas={contas}
          aoFechar={() => setConciliando(null)}
          aoEditar={() => {
            setEditando(conciliando);
            setConciliando(null);
          }}
          aoSalvar={(l) => setLancamentos((x) => x.map((i) => (i.id === l.id ? l : i)))}
        />
      )}

      {/* Por último: abrem por cima de quem pediu. */}
      {pedidoConta && (
        <DialogoConta
          conta={pedidoConta.conta}
          aoFechar={() => setPedidoConta(null)}
          aoSalvar={(c) => {
            /* Editando, os saldos certos chegam do servidor em seguida. */
            setContas((x) => comItem(x, c));
            pedidoConta.aoCriar?.(c.id);
          }}
        />
      )}
      {pedidoCriar && (
        <DialogoCriar
          pedido={pedidoCriar}
          classificacoes={classificacoes}
          aoFechar={() => setPedidoCriar(null)}
          aoCriarClassificacao={(c) => setClassificacoes((x) => comItem(x, c))}
          aoCriarCategoria={(c) => setCategorias((x) => comItem(x, c))}
        />
      )}
    </>
  );
}

function Acao({
  rotulo,
  onClick,
  classe = "",
  children,
}: {
  rotulo: string;
  onClick: () => void;
  classe?: string;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      title={rotulo}
      aria-label={rotulo}
      onClick={onClick}
      className={`rounded-full p-2 text-cinza-claro transition-colors hover:bg-nevoa hover:text-tinta foco-anel ${classe}`}
    >
      {children}
    </button>
  );
}

function Dialogo({
  clientes,
  categorias,
  classificacoes,
  aoPedirCriar,
  lancamento,
  aoFechar,
  aoSalvar,
}: {
  clientes: { id: string; nome: string }[];
  categorias: Categoria[];
  classificacoes: Classificacao[];
  aoPedirCriar: (p: PedidoCriar) => void;
  lancamento?: Lancamento;
  aoFechar: () => void;
  aoSalvar: (l: Lancamento) => void;
}) {
  const [d, setD] = useState<DadosLancamento>(() =>
    lancamento ? doLancamento(lancamento) : vazio(),
  );
  /* O anexo é estado à parte do formulário: o arquivo já subiu, e o que
     entra em `d.comprovante` é só o caminho. Guardar o objeto aqui é o
     que permite mostrar nome e tamanho sem ir ao banco. */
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
  const marcacao = {
    tipo: d.tipo,
    classificacao_id: classificacaoId,
    categoria_id: d.categoria_id,
  };
  const marcar = (m: { classificacao_id: string | null; categoria_id: string | null }) => {
    setClassificacaoId(m.classificacao_id);
    setD((x) => ({ ...x, categoria_id: m.categoria_id }));
  };
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    const aoTeclar = (e: KeyboardEvent) => {
      if (e.key === "Escape") aoFechar();
    };
    document.addEventListener("keydown", aoTeclar);
    return () => document.removeEventListener("keydown", aoTeclar);
  }, [aoFechar]);

  const focar = useCallback((el: HTMLInputElement | null) => el?.focus(), []);

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setEnviando(true);
    const r = lancamento
      ? await atualizarLancamento(lancamento.id, d)
      : await criarLancamento(d);
    setEnviando(false);

    if (!r.ok) return setErro(r.erro ?? "Não foi possível salvar.");

    aoSalvar({
      id: lancamento?.id ?? `local-${Date.now()}`,
      descricao: d.descricao,
      cliente:
        clientes.find((c) => c.id === d.cliente_id)?.nome ??
        lancamento?.cliente ??
        null,
      cliente_id: d.cliente_id,
      tipo: d.tipo,
      status: d.status,
      valor: d.valor,
      vencimento: d.vencimento,
      pago_em: d.status === "pago" ? d.pago_em : null,
      observacoes: d.observacoes || null,
      competencia: d.competencia,
      valor_pago: d.status === "pago" ? d.valor_pago || d.valor : 0,
      forma_pagamento: d.forma_pagamento || null,
      categoria_id: d.categoria_id,
      categoria: categorias.find((c) => c.id === d.categoria_id)?.nome ?? null,
      conta_id: lancamento?.conta_id ?? null,
      conciliado_em: lancamento?.conciliado_em ?? null,
      comprovante: d.comprovante,
      comprovante_nome: anexo?.nome ?? lancamento?.comprovante_nome ?? null,
    });
    toast.success(
      r.demo
        ? "Lançamento salvo (não persistido: demonstração)."
        : "Lançamento salvo.",
    );
    aoFechar();
  }

  return (
    <Sobreposicao
      className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-tinta/25 p-4 backdrop-blur-sm"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) aoFechar();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={lancamento ? "Editar lançamento" : "Novo lançamento"}
        className="my-auto w-full max-w-xl overflow-hidden rounded-xl bg-carta shadow-concha"
      >
        <div className="flex items-center justify-between border-b border-borda px-6 py-4">
          <h2 className="font-display text-lg font-bold text-tinta">
            {lancamento ? "Editar lançamento" : "Novo lançamento"}
          </h2>
          <button
            onClick={aoFechar}
            aria-label="Fechar"
            className="rounded-full p-1.5 text-cinza transition-colors hover:bg-nevoa hover:text-tinta foco-anel"
          >
            <X className="size-4" />
          </button>
        </div>

        <form onSubmit={enviar} className="space-y-4 p-6" noValidate>
          <Campo rotulo="Descrição">
            <Entrada
              ref={focar}
              value={d.descricao}
              onChange={(e) =>
                setD((x) => ({ ...x, descricao: e.target.value }))
              }
              placeholder="Ex.: Fee mensal · Vitrine Prime"
            />
          </Campo>

          <div className="grid gap-4 sm:grid-cols-2">
            <Campo rotulo="Tipo">
              <Selecao
                value={d.tipo}
                onChange={(e) => {
                  /* Cada tipo tem a sua lista: a categoria antiga não serve. */
                  setClassificacaoId(null);
                  setD((x) => ({ ...x, tipo: e.target.value, categoria_id: null }));
                }}
              >
                <option value="receita">Receita</option>
                <option value="despesa">Despesa</option>
              </Selecao>
            </Campo>
            <Campo rotulo="Valor previsto (R$)" dica="Valor esperado na competência">
              <Entrada
                inputMode="decimal"
                value={String(d.valor)}
                onChange={(e) =>
                  setD((x) => ({
                    ...x,
                    valor: Number(e.target.value.replace(",", ".")) || 0,
                  }))
                }
              />
            </Campo>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Campo rotulo="Vencimento">
              <Entrada
                type="date"
                value={d.vencimento}
                onChange={(e) =>
                  setD((x) => ({ ...x, vencimento: e.target.value }))
                }
              />
            </Campo>
            <Campo rotulo="Status">
              <Selecao
                value={d.status}
                onChange={(e) =>
                  setD((x) => ({ ...x, status: e.target.value }))
                }
              >
                <option value="pendente">Pendente</option>
                <option value="previsto">Previsto</option>
                <option value="pago">Pago</option>
                <option value="atrasado">Atrasado</option>
                <option value="cancelado">Cancelado</option>
              </Selecao>
            </Campo>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            {/* Competência decide a que mês o valor pertence no resultado;
                vencimento decide quando o dinheiro entra no caixa. Um fee
                de setembro pago em outubro conta nos dois lugares certos. */}
            <Campo rotulo="Competência" dica="Mês a que o valor se refere">
              <Entrada
                type="date"
                value={d.competencia}
                onChange={(e) =>
                  setD((x) => ({ ...x, competencia: e.target.value }))
                }
              />
            </Campo>
            <Campo rotulo="Forma de pagamento" dica="Opcional">
              <SelecaoComOutro
                chaveStorage="financeiro_forma_pagamento"
                valor={d.forma_pagamento}
                aoMudar={(v) => setD((x) => ({ ...x, forma_pagamento: v }))}
                opcoes={[
                  { valor: "", rotulo: "Não informada" },
                  ...FORMAS_PAGAMENTO.map((f) => ({
                    valor: f,
                    rotulo: ROTULO_FORMA[f],
                  })),
                ]}
                placeholderOutro="Ex.: Asaas, Link de pagamento, Dinheiro…"
                rotuloAdicionar="+ Adicionar outra forma…"
                className="w-full rounded-full border border-borda bg-nevoa px-4 py-2.5 text-sm text-tinta transition-colors hover:border-borda-forte foco-anel"
              />
            </Campo>
          </div>

          {/* Só quando está pago: perguntar quando e quanto entrou num
              lançamento pendente não faz sentido e só ocupa a tela. */}
          {d.status === "pago" && (
            <div className="grid gap-4 rounded-md border border-borda bg-nevoa p-4 sm:grid-cols-2">
              <Campo rotulo="Pago em">
                <Entrada
                  type="date"
                  value={d.pago_em ?? ""}
                  onChange={(e) =>
                    setD((x) => ({ ...x, pago_em: e.target.value || null }))
                  }
                />
              </Campo>
              <Campo rotulo="Valor pago (R$)" dica="Em branco quita o total">
                <Entrada
                  inputMode="decimal"
                  value={d.valor_pago ? String(d.valor_pago) : ""}
                  onChange={(e) =>
                    setD((x) => ({
                      ...x,
                      valor_pago: Number(e.target.value.replace(",", ".")) || 0,
                    }))
                  }
                  placeholder={String(d.valor)}
                />
              </Campo>
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            {clientes.length > 0 && (
              <Campo rotulo="Cliente" dica="Opcional">
                <Selecao
                  value={d.cliente_id ?? ""}
                  onChange={(e) =>
                    setD((x) => ({ ...x, cliente_id: e.target.value || null }))
                  }
                >
                  <option value="">Sem cliente</option>
                  {clientes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nome}
                    </option>
                  ))}
                </Selecao>
              </Campo>
            )}
          </div>

          {/* A lista segue o tipo: oferecer "Impostos" numa receita só
              serviria para errar a classificação. */}
          <div className="grid gap-4 sm:grid-cols-2">
            <Campo rotulo="Classificação" dica="Opcional">
              <SelecaoClassificacao
                valor={classificacaoId}
                tipo={d.tipo}
                classificacoes={classificacoes}
                aoMudar={(id) => marcar(aoEscolherClassificacao(marcacao, id, categorias))}
                aoPedirCriar={() =>
                  aoPedirCriar({
                    alvo: "classificacao",
                    tipo: d.tipo,
                    aoCriar: (nova) => marcar({ classificacao_id: nova.id, categoria_id: null }),
                  })
                }
                className="h-10 rounded-md bg-carta px-3 text-sm"
              />
            </Campo>
            <Campo
              rotulo="Categoria"
              dica={
                classificacaoId && !d.categoria_id
                  ? "Escolha a categoria: sem ela, a classificação não é salva."
                  : "Opcional"
              }
            >
              <SelecaoCategoria
                valor={d.categoria_id}
                tipo={d.tipo}
                classificacaoId={classificacaoId}
                categorias={categorias}
                classificacoes={classificacoes}
                aoMudar={(id) => marcar(aoEscolherCategoria(marcacao, id, categorias))}
                aoPedirCriar={() =>
                  aoPedirCriar({
                    alvo: "categoria",
                    tipo: d.tipo,
                    classificacaoId,
                    aoCriar: (nova) =>
                      marcar({ classificacao_id: nova.classificacao_id, categoria_id: nova.id }),
                  })
                }
                className="h-10 rounded-md bg-carta px-3 text-sm"
              />
            </Campo>
          </div>

          <EnvioArquivo
            valor={anexo}
            aoMudar={(a) => {
              setAnexo(a);
              setD((x) => ({ ...x, comprovante: a?.caminho ?? null }));
            }}
            escopo="financeiro"
            recurso="financeiro"
            clienteId={d.cliente_id}
            rotulo="Comprovante de pagamento"
            dica="PDF ou imagem do comprovante, nota ou recibo — até 25 MB."
          />

          <Campo rotulo="Observações" dica="Opcional">
            <AreaTexto
              value={d.observacoes}
              onChange={(e) =>
                setD((x) => ({ ...x, observacoes: e.target.value }))
              }
            />
          </Campo>

          {erro && <p className="text-xs text-perigo">{erro}</p>}

          <div className="flex justify-end gap-2 pt-1">
            <Botao type="button" variante="contorno" onClick={aoFechar}>
              Cancelar
            </Botao>
            <Botao type="submit" disabled={enviando}>
              {enviando ? "Salvando…" : "Salvar lançamento"}
            </Botao>
          </div>
        </form>
      </div>
    </Sobreposicao>
  );
}

/**
 * Confirmação da baixa.
 *
 * A tela não desfaz uma baixa: uma vez pago, só editando o lançamento se
 * volta atrás. E o botão fica a poucos pixels da lixeira, numa lista onde
 * as linhas de meses diferentes se parecem. Mostrar quem, quanto e quando
 * antes de gravar custa um clique e evita o telefonema para o cliente
 * errado.
 */
function ConfirmarBaixa({
  lancamento,
  aoFechar,
  aoConfirmar,
}: {
  lancamento: Lancamento;
  aoFechar: () => void;
  aoConfirmar: () => void;
}) {
  useEffect(() => {
    const aoTeclar = (e: KeyboardEvent) => {
      if (e.key === "Escape") aoFechar();
    };
    document.addEventListener("keydown", aoTeclar);
    return () => document.removeEventListener("keydown", aoTeclar);
  }, [aoFechar]);

  const receita = lancamento.tipo === "receita";

  return (
    <Sobreposicao
      className="fixed inset-0 z-[60] grid place-items-center overflow-y-auto bg-papel/85 p-4 backdrop-blur-sm"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) aoFechar();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="titulo-baixa"
        className="cartao my-auto w-full max-w-md overflow-hidden rounded-xl"
      >
        <div className="flex items-start gap-3 border-b border-borda px-6 py-4">
          <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-full bg-sucesso/15 text-sucesso">
            <Check className="size-4" strokeWidth={2.5} />
          </span>
          <div>
            <h2
              id="titulo-baixa"
              className="font-display text-lg font-bold text-tinta"
            >
              Confirmar {receita ? "recebimento" : "pagamento"}?
            </h2>
            <p className="mt-0.5 text-xs text-cinza">
              O lançamento passa a contar como quitado no caixa.
            </p>
          </div>
        </div>

        <dl className="space-y-3 px-6 py-5 text-sm">
          <div className="flex items-baseline justify-between gap-4">
            <dt className="text-cinza">Descrição</dt>
            <dd className="text-right font-medium text-tinta">
              {lancamento.descricao}
            </dd>
          </div>
          {lancamento.cliente && (
            <div className="flex items-baseline justify-between gap-4">
              <dt className="text-cinza">Cliente</dt>
              <dd className="text-right font-medium text-tinta">
                {lancamento.cliente}
              </dd>
            </div>
          )}
          <div className="flex items-baseline justify-between gap-4">
            <dt className="text-cinza">Vencimento</dt>
            <dd className="text-right font-medium text-tinta">
              {dataCurta(lancamento.vencimento)}
            </dd>
          </div>
          <div className="flex items-baseline justify-between gap-4 border-t border-borda pt-3">
            <dt className="text-cinza">Valor</dt>
            <dd
              className={cn(
                "text-right font-display text-lg font-bold tabular-nums",
                receita ? "text-sucesso" : "text-perigo",
              )}
            >
              {receita ? "+" : "−"} {brl(lancamento.valor)}
            </dd>
          </div>
        </dl>

        <div className="flex justify-end gap-2 border-t border-borda px-6 py-4">
          <Botao variante="contorno" onClick={aoFechar}>
            Cancelar
          </Botao>
          <Botao variante="sucesso" onClick={aoConfirmar}>
            Confirmar baixa
          </Botao>
        </div>
      </div>
    </Sobreposicao>
  );
}
