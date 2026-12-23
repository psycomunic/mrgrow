/**
 * Plano de contas: classificação → categoria.
 *
 * Funções puras, sem React nem banco, porque a mesma regra vale em cinco
 * lugares (importação, formulário, filtros, lista e totais) e precisa dar
 * a mesma resposta em todos.
 */
export type Classificacao = { id: string; nome: string; tipo: string };

export type Categoria = {
  id: string;
  nome: string;
  tipo: string;
  classificacao_id: string | null;
};

export const SEM_CLASSIFICACAO = "Sem classificação";

const porNome = (a: { nome: string }, b: { nome: string }) =>
  a.nome.localeCompare(b.nome, "pt-BR");

/** Acrescenta (ou substitui) mantendo a ordem alfabética, sem duplicar. */
export function comItem<T extends { id: string; nome: string }>(lista: T[], item: T): T[] {
  return [...lista.filter((x) => x.id !== item.id), item].sort(porNome);
}

export type Grupo = { id: string | null; nome: string; categorias: Categoria[] };

/**
 * Categorias de um tipo, separadas por classificação.
 *
 * Classificação vazia aparece só quando pedida: na tela de cadastro ela
 * precisa existir, num seletor seria um título sem opção embaixo. As
 * categorias soltas ficam por último.
 */
export function agrupar(
  categorias: Categoria[],
  classificacoes: Classificacao[],
  tipo: string,
  incluirVazias = false,
): Grupo[] {
  const doTipo = categorias.filter((c) => c.tipo === tipo).sort(porNome);
  const grupos: Grupo[] = classificacoes
    .filter((c) => c.tipo === tipo)
    .sort(porNome)
    .map((c) => ({
      id: c.id,
      nome: c.nome,
      categorias: doTipo.filter((x) => x.classificacao_id === c.id),
    }));

  const conhecidas = new Set(grupos.map((g) => g.id));
  const soltas = doTipo.filter((c) => !conhecidas.has(c.classificacao_id));
  const saida = incluirVazias ? grupos : grupos.filter((g) => g.categorias.length);
  if (soltas.length) saida.push({ id: null, nome: SEM_CLASSIFICACAO, categorias: soltas });
  return saida;
}

/** Nome da classificação de uma categoria; `null` quando ela está solta. */
export function nomeDaClassificacao(
  categoriaId: string | null,
  categorias: Categoria[],
  classificacoes: Classificacao[],
): string | null {
  const cat = categorias.find((c) => c.id === categoriaId);
  if (!cat?.classificacao_id) return null;
  return classificacoes.find((c) => c.id === cat.classificacao_id)?.nome ?? null;
}

export type Marcacao = {
  tipo: string;
  classificacao_id: string | null;
  categoria_id: string | null;
};

/** Escolher a classificação solta a categoria que não pertence a ela. */
export function aoEscolherClassificacao(
  m: Marcacao,
  classificacaoId: string | null,
  categorias: Categoria[],
): Pick<Marcacao, "classificacao_id" | "categoria_id"> {
  const atual = categorias.find((c) => c.id === m.categoria_id);
  /* Limpar a classificação com a categoria escolhida limpa as duas: a
     categoria traria a classificação de volta. */
  if (!classificacaoId) {
    return {
      classificacao_id: null,
      categoria_id: atual && !atual.classificacao_id ? atual.id : null,
    };
  }
  return {
    classificacao_id: classificacaoId,
    categoria_id: atual?.classificacao_id === classificacaoId ? atual.id : null,
  };
}

/** Escolher a categoria preenche a classificação dela. */
export function aoEscolherCategoria(
  m: Marcacao,
  categoriaId: string | null,
  categorias: Categoria[],
): Pick<Marcacao, "classificacao_id" | "categoria_id"> {
  const cat = categorias.find((c) => c.id === categoriaId);
  if (!cat) return { classificacao_id: m.classificacao_id, categoria_id: null };
  return { classificacao_id: cat.classificacao_id, categoria_id: cat.id };
}
