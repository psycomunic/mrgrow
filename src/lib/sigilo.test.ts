import { test } from "node:test";
import assert from "node:assert/strict";
import { ehDado } from "./sigilo.ts";

test("valores, resultados e contatos são dados", () => {
  for (const t of [
    "R$ 34.900,00", "R$\u00a00,00", "R$ 5", "- R$ 20,00", "12 contratados · ticket R$ 2.908,33", "0,00x", "4x", "35%", "12,5 %",
    "1.234", "12,3 mil", "8 mil", "15321", "(11) 98765-4321", "11987654321", "ana@loja.com.br", "@lojabella", "12.345.678/0001-90",
  ]) assert.ok(ehDado(t), t);
});

test("rótulo, data e período continuam à vista", () => {
  for (const t of [
    "30 dias", "Dezembro de 2026", "28/12/2026", "2026-12-28", "28 de dez.", "14:30", "Receita recorrente (MRR)", "3 de 10", "Vence dia 5", "—", "", "R$",
  ]) assert.ok(!ehDado(t), t);
});

test("célula esconde qualquer texto, e coluna de número esconde inteiro solto", () => {
  assert.ok(ehDado("Loja Bella", { celula: true }));
  assert.ok(!ehDado("—", { celula: true }));
  assert.ok(ehDado("12", { numerico: true }));
  assert.ok(!ehDado("28/12", { numerico: true }));
});
