import { test } from "node:test";
import assert from "node:assert/strict";
import { eFormaFixa, opcoesDeForma } from "./formas-pagamento.ts";

test("forma fixa é reconhecida pelo código e pelo nome", () => {
  assert.ok(eFormaFixa("PIX") && eFormaFixa("cartão") && eFormaFixa("cartao"));
  assert.ok(!eFormaFixa("Asaas"));
});

test("lista fixas, da equipe e as usadas, sem repetir", () => {
  const o = opcoesDeForma([{ id: "1", nome: "Asaas" }], ["pix", "Asaas", "Cheque", null, "Cheque"]);
  assert.deepEqual(o.slice(5).map((x) => [x.valor, x.id]), [["Asaas", "1"], ["Cheque", null]]);
});
