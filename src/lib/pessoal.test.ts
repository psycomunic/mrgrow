import { test } from "node:test";
import assert from "node:assert/strict";
import { aPagar, mesAMes, resumirMes, situacaoDoLimite, somarMes, type ContaPessoal, type Gasto, type Pessoal } from "./pessoal.ts";

const conta = (x: Partial<ContaPessoal>): ContaPessoal => ({
  id: "c", descricao: "Aluguel", valor: 100, categoria_id: null, primeiro_vencimento: "2026-01-10", parcelas: null, entrada: false, ...x,
});
const gasto = (x: Partial<Gasto>): Gasto => ({
  id: "g", descricao: "", valor: 10, data: "2026-12-05", categoria_id: null, conta_id: null, mes_conta: null, lancamento_id: null, entrada: false, ...x,
});
const datas = (c: ContaPessoal[], g: Gasto[], hoje: string) => aPagar(c, g, hoje).map((v) => v.vencimento);

test("somar mês atravessa o ano nos dois sentidos", () => {
  assert.equal(somarMes("2026-12", 1), "2027-01");
  assert.equal(somarMes("2026-01", -1), "2025-12");
});

test("dia 31 cai no último dia do mês curto e volta ao 31", () => {
  const c = [conta({ primeiro_vencimento: "2027-01-31" })];
  assert.deepEqual(datas(c, [], "2027-02-10"), ["2027-01-31", "2027-02-28"]);
  assert.ok(datas(c, [], "2027-03-10").includes("2027-03-31"));
  assert.ok(datas([conta({ primeiro_vencimento: "2028-01-31" })], [], "2028-02-10").includes("2028-02-29"));
});

test("parcelas terminam, e não existem antes da primeira", () => {
  const c = [conta({ primeiro_vencimento: "2026-11-10", parcelas: 2 })];
  assert.deepEqual(aPagar(c, [], "2026-12-05").map((v) => v.parcela), [1, 2]);
  assert.deepEqual(datas(c, [], "2027-02-05"), []);
  assert.deepEqual(datas(c, [], "2026-10-05"), []);
});

test("paga some, e só a do mês pago", () => {
  const pago = gasto({ conta_id: "c", mes_conta: "2026-11-01", data: "2026-12-02" });
  assert.deepEqual(datas([conta({})], [pago], "2026-12-15"), ["2026-12-10"]);
});

test("mês que vem aparece só na última semana antes de vencer", () => {
  const c = [conta({ primeiro_vencimento: "2027-01-03" })];
  assert.deepEqual(datas(c, [], "2026-12-28"), ["2027-01-03"]);
  assert.deepEqual(datas(c, [], "2026-12-20"), []);
});

const p = (x: Partial<Pessoal>): Pessoal => ({ para_gastar: 1000, categorias: [], contas: [], gastos: [], da_agencia: [], ...x });

test("sobra desconta o gasto e o que ainda falta pagar no mês", () => {
  const r = resumirMes(
    p({
      contas: [conta({ primeiro_vencimento: "2026-12-30" }), conta({ id: "d", primeiro_vencimento: "2027-01-02" })],
      gastos: [gasto({ valor: 200.1 }), gasto({ valor: 0.2 }), gasto({ data: "2026-11-30", valor: 999 })],
    }),
    "2026-12", "2026-12-28",
  );
  assert.deepEqual([r.gasto, r.falta, r.sobra, r.gastos.length], [200.3, 100, 699.7, 2]);
  assert.equal(r.porDia, 699.7 / 4);
});

test("pagar uma conta não muda a sobra", () => {
  const contas = [conta({ primeiro_vencimento: "2026-12-30" })];
  const antes = resumirMes(p({ contas }), "2026-12", "2026-12-28");
  const pago = gasto({ valor: 100, data: "2026-12-28", conta_id: "c", mes_conta: "2026-12-01" });
  assert.equal(resumirMes(p({ contas, gastos: [pago] }), "2026-12", "2026-12-28").sobra, antes.sobra);
});

test("sem dizer quanto tem, não inventa sobra", () => {
  assert.equal(resumirMes(p({ para_gastar: null }), "2026-12", "2026-12-28").sobra, null);
});

test("categoria: limite e gasto sem categoria", () => {
  assert.deepEqual([79, 80, 100, 101].map((v) => situacaoDoLimite(v, 100)), ["ok", "perto", "perto", "passou"]);
  const c = { id: "m", nome: "Mercado", icone: "mercado", limite: 100 };
  const r = resumirMes(p({ categorias: [c], gastos: [gasto({ categoria_id: "m", valor: 120 }), gasto({ categoria_id: "apagada", valor: 5 })] }), "2026-12", "2026-12-28");
  assert.deepEqual(r.porCategoria.map((x) => [x.categoria?.nome ?? null, x.gasto, x.situacao]), [["Mercado", 120, "passou"], [null, 5, "ok"]]);
});

test("recebimento não vira gasto, e o saldo é o que entrou menos o que saiu", () => {
  const r = resumirMes(
    p({ gastos: [gasto({ valor: 200.1 }), gasto({ id: "r", valor: 1000.3, entrada: true })] }),
    "2026-12", "2026-12-28",
  );
  assert.deepEqual([r.gasto, r.recebido, r.saldo, r.gastos.length, r.recebimentos.length], [200.1, 1000.3, 800.2, 1, 1]);
  assert.equal(r.sobra, 799.9);
});

test("renda fixa não entra no que falta pagar, e recebê-la não muda a sobra", () => {
  const contas = [conta({ primeiro_vencimento: "2026-12-30", entrada: true, valor: 3000 })];
  const antes = resumirMes(p({ para_gastar: null, contas }), "2026-12", "2026-12-28");
  assert.deepEqual([antes.falta, antes.aReceber, antes.base, antes.sobra], [0, 3000, 3000, 3000]);
  const caiu = gasto({ valor: 3000, data: "2026-12-28", conta_id: "c", mes_conta: "2026-12-01", entrada: true });
  const depois = resumirMes(p({ para_gastar: null, contas, gastos: [caiu] }), "2026-12", "2026-12-28");
  assert.deepEqual([depois.recebido, depois.aReceber, depois.sobra], [3000, 0, 3000]);
});

test("sem valor fixado e sem receber nada, não inventa quanto pode gastar", () => {
  assert.equal(resumirMes(p({ para_gastar: null }), "2026-12", "2026-12-28").sobra, null);
});

test("mês a mês separa o que entrou do que saiu e corta os vazios do começo", () => {
  const m = mesAMes(p({ gastos: [gasto({}), gasto({ data: "2026-10-01", valor: 50, entrada: true })] }), "2026-12-28");
  assert.deepEqual(m, [
    { mes: "2026-12", recebido: 0, gasto: 10 },
    { mes: "2026-11", recebido: 0, gasto: 0 },
    { mes: "2026-10", recebido: 50, gasto: 0 },
  ]);
});
