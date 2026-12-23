import { strict as assert } from "node:assert";
import { describe, it } from "node:test";
import {
  agrupar,
  aoEscolherCategoria,
  aoEscolherClassificacao,
  comItem,
  nomeDaClassificacao,
  type Categoria,
  type Classificacao,
} from "./plano-contas.ts";

const classes: Classificacao[] = [
  { id: "pes", nome: "Pessoal", tipo: "despesa" },
  { id: "adm", nome: "Administrativas", tipo: "despesa" },
  { id: "rec", nome: "Vendas", tipo: "receita" },
];
const cats: Categoria[] = [
  { id: "sal", nome: "Salários", tipo: "despesa", classificacao_id: "pes" },
  { id: "fgts", nome: "FGTS", tipo: "despesa", classificacao_id: "pes" },
  { id: "imp", nome: "Impostos", tipo: "despesa", classificacao_id: null },
  { id: "fee", nome: "Fee", tipo: "receita", classificacao_id: "rec" },
];

describe("agrupar", () => {
  it("separa por classificação, em ordem, com as soltas no fim", () => {
    const g = agrupar(cats, classes, "despesa");
    assert.deepEqual(g.map((x) => [x.nome, x.categorias.map((c) => c.id)]), [
      ["Pessoal", ["fgts", "sal"]],
      ["Sem classificação", ["imp"]],
    ]);
  });
  it("mostra a classificação vazia só quando pedida", () => {
    assert.equal(agrupar(cats, classes, "despesa", true)[0].nome, "Administrativas");
  });
  it("não perde a categoria cuja classificação sumiu", () => {
    const orfa = [{ ...cats[0], classificacao_id: "apagada" }];
    assert.equal(agrupar(orfa, classes, "despesa")[0].categorias.length, 1);
  });
});

describe("escolhas na linha", () => {
  const linha = { tipo: "despesa", classificacao_id: "pes", categoria_id: "sal" };
  it("trocar a classificação solta a categoria de outro grupo", () => {
    assert.deepEqual(aoEscolherClassificacao(linha, "adm", cats), {
      classificacao_id: "adm",
      categoria_id: null,
    });
  });
  it("mesma classificação mantém a categoria", () => {
    assert.equal(aoEscolherClassificacao(linha, "pes", cats).categoria_id, "sal");
  });
  it("limpar a classificação limpa a categoria que a traria de volta", () => {
    assert.equal(aoEscolherClassificacao(linha, null, cats).categoria_id, null);
  });
  it("escolher a categoria preenche a classificação", () => {
    const vazia = { tipo: "despesa", classificacao_id: null, categoria_id: null };
    assert.equal(aoEscolherCategoria(vazia, "sal", cats).classificacao_id, "pes");
  });
  it("limpar a categoria mantém a classificação", () => {
    assert.equal(aoEscolherCategoria(linha, null, cats).classificacao_id, "pes");
  });
});

it("comItem não duplica o que o servidor já devolveu", () => {
  assert.equal(comItem(cats, { ...cats[0], nome: "Salário" }).length, cats.length);
});

it("nomeDaClassificacao", () => {
  assert.equal(nomeDaClassificacao("sal", cats, classes), "Pessoal");
  assert.equal(nomeDaClassificacao("imp", cats, classes), null);
});
