import { test } from "node:test";
import assert from "node:assert/strict";
import { escreverValor, lerValor } from "./valor.ts";

test("lê o valor como se escreve em reais", () => {
  for (const [texto, v] of [
    ["1.234,56", 1234.56], ["R$ 1.500", 1500], ["1.500.000", 1500000], ["99.90", 99.9],
    ["4826,75", 4826.75], ["1500", 1500], ["-20,5", -20.5], ["0,10", 0.1],
  ] as const) assert.equal(lerValor(texto), v, texto);
  assert.ok(Number.isNaN(lerValor("")) && Number.isNaN(lerValor("abc")));
});

test("o que o campo mostra é lido de volta igual", () => {
  for (const v of [0.01, 1500, 1234.56, 13979.52]) assert.equal(lerValor(escreverValor(v)), v);
});
