import { strict as assert } from "node:assert";
import { describe, it } from "node:test";
import { DECIDIR, diferenca, sugerir, type Candidato, type SaldoConta } from "./conciliacao.ts";
import { lerOfx } from "./ofx.ts";

const trn = (id: string, v: string, memo: string, d = "20261211120000[-3:BRT]") =>
  `<STMTTRN><TRNTYPE>X<DTPOSTED>${d}<TRNAMT>${v}<FITID>${id}<MEMO>${memo}`;

describe("lerOfx", () => {
  const sgml = `<OFX><BANKTRANLIST>\n${trn("a1", "-650.00", "Pix Maria")}\n${trn("a2", "1.000,50", "Fatura")}\n</BANKTRANLIST><LEDGERBAL><BALAMT>4826.75<DTASOF>20261215</LEDGERBAL></OFX>`;
  it("lê SGML sem fechamento, com saldo", () => {
    const r = lerOfx(sgml);
    assert.deepEqual(r.transacoes.map((t) => [t.data, t.valor, t.memo]), [
      ["2026-12-11", -650, "Pix Maria"],
      ["2026-12-11", 1000.5, "Fatura"],
    ]);
    assert.deepEqual(r.saldo, { valor: 4826.75, em: "2026-12-15" });
  });
  it("a chave é igual a cada leitura", () => {
    assert.deepEqual(lerOfx(sgml), lerOfx(sgml));
  });
  it("lê XML, e iguais sem FITID continuam sendo duas", () => {
    const x = "<STMTTRN><DTPOSTED>20261211</DTPOSTED><TRNAMT>-10.00</TRNAMT><MEMO>Tarifa</MEMO></STMTTRN>";
    const r = lerOfx(x + x);
    assert.equal(new Set(r.transacoes.map((t) => t.chave)).size, 2);
    assert.equal(r.saldo, null);
  });
});

const cand = (p: Partial<Candidato> & { id: string }): Candidato => ({
  tipo: "receita", status: "pendente", valor: 1000, vencimento: "2026-12-10", pago_em: null,
  descricao: "Fee mensal", cliente: null, categoria_id: null, ...p,
});
const linha = (ref: string, descricao: string, data = "2026-12-14") => ({
  ref, tipo: "receita", valor: 1000, data, descricao,
});

describe("sugerir", () => {
  it("vincula quando o nome do cliente confirma, mesmo com valores iguais", () => {
    const r = sugerir(
      [linha("1", "Cobranca recebida - fatura nr. 1 Marcel Natividade Da Silva"),
       linha("2", "Cobranca recebida - fatura nr. 2 Luiz Guilherme De Souza Teixeira")],
      [cand({ id: "luiz", cliente: "Luiz Guilherme" }), cand({ id: "marcel", cliente: "Marcel Natividade" })],
    );
    assert.equal(r.get("1")!.escolha, "marcel");
    assert.equal(r.get("2")!.escolha, "luiz");
  });
  it("só valor e data não bastam: pede decisão", () => {
    assert.equal(sugerir([linha("1", "Pix recebido")], [cand({ id: "a", cliente: "Vitrine Prime" })]).get("1")!.escolha, DECIDIR);
  });
  it("sobrenome comum não confirma", () => {
    assert.equal(sugerir([linha("1", "Pix Maria Silva Santos")], [cand({ id: "a", cliente: "João Silva Santos" })]).get("1")!.escolha, DECIDIR);
  });
  it("reconhece o que já foi importado sem chave", () => {
    const antigo = cand({ id: "v", status: "pago", pago_em: "2026-12-14", vencimento: "2026-12-14", descricao: "Pix X" });
    assert.equal(sugerir([linha("1", "Pix X")], [antigo]).get("1")!.escolha, "v");
  });
  it("não usa o mesmo lançamento para duas linhas", () => {
    const r = sugerir([linha("1", "Pix X"), linha("2", "Pix X")], [cand({ id: "v", descricao: "Pix X" })]);
    assert.deepEqual([r.get("1")!.escolha, r.get("2")!.escolha], ["v", null]);
  });
  it("ignora outro tipo, outro valor, cancelado e data distante", () => {
    const r = sugerir([linha("1", "Fee mensal")], [
      cand({ id: "a", tipo: "despesa" }), cand({ id: "b", valor: 999.99 }),
      cand({ id: "c", status: "cancelado" }), cand({ id: "d", vencimento: "2026-08-01" }),
    ]);
    assert.deepEqual(r.get("1"), { candidatos: [], escolha: null });
  });
});

it("diferenca não deixa resto de ponto flutuante", () => {
  const c = { sistema_no_extrato: 0.1 + 0.2, extrato_saldo: 0.3 } as SaldoConta;
  assert.equal(diferenca(c), 0);
  assert.equal(diferenca({ ...c, extrato_saldo: null }), null);
});
