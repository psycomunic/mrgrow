import { NextResponse } from "next/server";
import { pode, type Papel } from "@/lib/papeis";
import { criarClienteAdmin, criarClienteServidor } from "@/lib/supabase/servidor";
import { hoje } from "@/lib/tempo";

export const runtime = "nodejs";
export const maxDuration = 60;

export type LancamentoExtraido = {
  descricao: string;
  tipo: "receita" | "despesa";
  valor: number;
  vencimento: string; // YYYY-MM-DD
  competencia: string; // YYYY-MM-DD
  pago_em: string | null;
  status: "pago" | "pendente" | "previsto" | "atrasado";
  forma_pagamento: string;
  cliente_id: string | null;
  categoria_id: string | null;
  observacoes: string;
};

const MAX_BYTES = 15 * 1024 * 1024; // 15 MB

function normalizarData(v: unknown, fallback: string): string {
  if (typeof v !== "string") return fallback;
  const limpo = v.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(limpo)) return limpo;
  const br = limpo.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (br) return `${br[3]}-${br[2]}-${br[1]}`;
  const ofx = limpo.match(/^(\d{4})(\d{2})(\d{2})/);
  if (ofx) return `${ofx[1]}-${ofx[2]}-${ofx[3]}`;
  return fallback;
}

/** Parser nativo e determinístico de arquivos OFX 1.x (SGML) e 2.x (XML) — bancos brasileiros e Asaas. */
function parsearOfx(
  conteudo: string,
  clientes: { id: string; nome: string }[],
  categorias: { id: string; nome: string; tipo: string }[],
): LancamentoExtraido[] {
  // Suporta blocos com </STMTTRN> explícito OU OFX 1.02 SGML sem tag de fechamento
  let blocos: string[] = Array.from(conteudo.match(/<STMTTRN>[\s\S]*?<\/STMTTRN>/gi) ?? []);
  if (blocos.length === 0 && /<STMTTRN>/i.test(conteudo)) {
    blocos = conteudo
      .split(/<STMTTRN>/i)
      .slice(1)
      .map((parte) => `<STMTTRN>${parte.split(/<\/BANKTRANLIST>|<\/STMTTRN>/i)[0]}`);
  }
  const dataHoje = hoje();
  const resultado: LancamentoExtraido[] = [];

  for (const bloco of blocos) {
    const pegar = (tag: string) => {
      const m = bloco.match(new RegExp(`<${tag}>([^<\\r\\n]+)`, "i"));
      return m ? m[1].trim() : "";
    };
    const trnamt = Number(pegar("TRNAMT").replace(",", "."));
    if (!Number.isFinite(trnamt) || trnamt === 0) continue;

    const dt = normalizarData(pegar("DTPOSTED"), dataHoje);
    const memo = pegar("MEMO") || pegar("NAME") || "Movimentação bancária";
    const tipo: "receita" | "despesa" = trnamt > 0 ? "receita" : "despesa";
    const valor = Math.abs(trnamt);
    const memoLower = memo.toLowerCase();

    const cliente = clientes.find((c) => memoLower.includes(c.nome.toLowerCase()));
    const categoria = categorias.find(
      (cat) => cat.tipo === tipo && memoLower.includes(cat.nome.toLowerCase()),
    );

    let forma = "transferencia";
    if (memoLower.includes("pix")) forma = "pix";
    else if (memoLower.includes("boleto") || memoLower.includes("cobranca") || memoLower.includes("cobrança")) forma = "boleto";
    else if (memoLower.includes("cartao") || memoLower.includes("cartão") || memoLower.includes("credito")) forma = "cartao";

    resultado.push({
      descricao: memo.slice(0, 180),
      tipo,
      valor,
      vencimento: dt,
      competencia: `${dt.slice(0, 7)}-01`,
      pago_em: dt,
      status: "pago",
      forma_pagamento: forma,
      cliente_id: cliente?.id ?? null,
      categoria_id: categoria?.id ?? null,
      observacoes: "Importado via arquivo OFX",
    });
  }

  return resultado;
}

export async function POST(req: Request) {
  const supabase = await criarClienteServidor();
  let {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    const { data: refreshed } = await supabase.auth.refreshSession();
    user = refreshed?.user ?? null;
  }

  if (!user) {
    return NextResponse.json(
      { erro: "Sessão expirada. Atualize a página (F5) ou faça login novamente." },
      { status: 401 },
    );
  }

  const admin = criarClienteAdmin();
  const { data: vinculo } = await admin
    .from("membros_organizacao")
    .select("papel, organizacao_id")
    .eq("usuario_id", user.id)
    .eq("ativo", true)
    .order("criado_em", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (!vinculo) {
    return NextResponse.json({ erro: "Usuário sem organização ativa." }, { status: 403 });
  }

  const papel = vinculo.papel as Papel;
  const organizacaoId = vinculo.organizacao_id as string;

  if (!pode(papel, "financeiro", "criar")) {
    return NextResponse.json({ erro: "Sem permissão para lançar no financeiro." }, { status: 403 });
  }

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return NextResponse.json({ erro: "Envie um arquivo válido." }, { status: 400 });
  }

  const arquivo = form.get("arquivo");
  if (!(arquivo instanceof File)) {
    return NextResponse.json({ erro: "Nenhum arquivo recebido." }, { status: 400 });
  }
  if (arquivo.size === 0) {
    return NextResponse.json({ erro: "O arquivo enviado está vazio." }, { status: 400 });
  }
  if (arquivo.size > MAX_BYTES) {
    return NextResponse.json(
      { erro: "Arquivo muito grande. Limite máximo: 15 MB." },
      { status: 400 },
    );
  }

  // Carrega clientes e categorias da organização para o matching automático
  const [{ data: cliRows }, { data: catRows }] = await Promise.all([
    admin
      .from("clientes")
      .select("id, nome, status")
      .eq("organizacao_id", organizacaoId)
      .order("nome", { ascending: true })
      .limit(200),
    admin
      .from("categorias_financeiras")
      .select("id, nome, tipo")
      .eq("organizacao_id", organizacaoId)
      .order("nome", { ascending: true })
      .limit(100),
  ]);

  const clientes = (cliRows ?? []) as { id: string; nome: string; status: string }[];
  const categorias = (catRows ?? []) as { id: string; nome: string; tipo: string }[];
  const nomeLower = arquivo.name.toLowerCase();

  // 1. Caminho rápido e nativo para OFX (sem custo de API)
  if (nomeLower.endsWith(".ofx") || nomeLower.endsWith(".qfx")) {
    const bytes = await arquivo.arrayBuffer();
    let texto = new TextDecoder("utf-8", { fatal: false }).decode(bytes);
    if (texto.includes("\uFFFD")) {
      texto = new TextDecoder("iso-8859-1").decode(bytes);
    }
    const lancamentos = parsearOfx(texto, clientes, categorias);
    return NextResponse.json({
      ok: true,
      origem: "ofx",
      arquivo: arquivo.name,
      lancamentos,
    });
  }

  // 2. Caminho com Google Gemini API para fotos, PDFs, extratos e CSVs
  const apiKey = (process.env.GEMINI_API_KEY || process.env.GOOGLE_AI_API_KEY || "").trim();
  if (!apiKey) {
    return NextResponse.json(
      {
        erro:
          "Chave da API do Google Gemini não configurada (GEMINI_API_KEY). Cole sua chave no .env.local e nas variáveis da Hostinger para ativar a leitura por IA.",
      },
      { status: 503 },
    );
  }

  const buffer = Buffer.from(await arquivo.arrayBuffer());
  const ehTexto =
    nomeLower.endsWith(".csv") ||
    nomeLower.endsWith(".txt") ||
    arquivo.type.startsWith("text/");

  let mimeType = arquivo.type || "application/octet-stream";
  if (nomeLower.endsWith(".pdf")) mimeType = "application/pdf";
  else if (nomeLower.endsWith(".jpg") || nomeLower.endsWith(".jpeg")) mimeType = "image/jpeg";
  else if (nomeLower.endsWith(".png")) mimeType = "image/png";
  else if (nomeLower.endsWith(".webp")) mimeType = "image/webp";
  else if (nomeLower.endsWith(".heic")) mimeType = "image/heic";

  const dataHoje = hoje();
  const listaClientes = clientes
    .slice(0, 80)
    .map((c) => `${c.id} => ${c.nome} (${c.status})`)
    .join("\n");
  const listaCategorias = categorias
    .map((c) => `${c.id} => ${c.nome} [${c.tipo}]`)
    .join("\n");

  const prompt = `Você é um analista financeiro especialista da agência MR Grow.
Analise o documento/extrato/foto anexado e extraia TODOS os lançamentos financeiros (receitas e despesas) presentes.

Data de referência (hoje): ${dataHoje}.

Regras obrigatórias:
1. Retorne APENAS um JSON válido no formato:
{
  "lancamentos": [
    {
      "descricao": "Descrição clara e concisa (ex.: Pix recebido - Target Suplementos ou Energia elétrica)",
      "tipo": "receita" ou "despesa",
      "valor": 1250.50,
      "vencimento": "YYYY-MM-DD",
      "competencia": "YYYY-MM-01",
      "pago_em": "YYYY-MM-DD" ou null,
      "status": "pago" ou "pendente" ou "previsto" ou "atrasado",
      "forma_pagamento": "pix" | "boleto" | "cartao" | "transferencia" | "Asaas" (ou outra se aplicável),
      "cliente_id": "UUID exato da lista abaixo ou null",
      "categoria_id": "UUID exato da lista abaixo ou null",
      "observacoes": "Detalhes úteis (banco, CNPJ/pagador, nº documento) ou string vazia"
    }
  ]
}
2. Se for um comprovante de pagamento/Pix/nota fiscal já paga ou linha de extrato bancário já liquidada, use status "pago" e preencha "pago_em" com a mesma data de "vencimento".
3. Se for um boleto/fatura em aberto, use status "pendente" (ou "atrasado" se vencimento < ${dataHoje}) e "pago_em": null.
4. "valor" deve ser sempre número positivo (ex.: 3500.00). O campo "tipo" define se é "receita" (entrada/crédito) ou "despesa" (saída/débito).
5. Ignore saldos totais, saldos anteriores, cabeçalhos e linhas duplicadas. Extraia somente movimentações reais.
6. Sempre tente vincular "cliente_id" e "categoria_id" usando EXATAMENTE os UUIDs abaixo quando houver correspondência clara; caso contrário use null.

CLIENTES CADASTRADOS:
${listaClientes || "(nenhum)"}

CATEGORIAS CADASTRADAS:
${listaCategorias || "(nenhuma)"}`;

  const parts: Record<string, unknown>[] = [{ text: prompt }];
  if (ehTexto) {
    const conteudoTexto = buffer.toString("utf8").slice(0, 120_000);
    parts.push({ text: `CONTEÚDO DO ARQUIVO (${arquivo.name}):\n\n${conteudoTexto}` });
  } else {
    parts.push({
      inlineData: {
        mimeType,
        data: buffer.toString("base64"),
      },
    });
  }

  try {
    const modelo = (process.env.GEMINI_MODEL || "gemini-3.5-flash-lite").trim();
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelo)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const resposta = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ role: "user", parts }],
        generationConfig: {
          temperature: 0.1,
          responseMimeType: "application/json",
        },
      }),
    });

    if (!resposta.ok) {
      const detalhe = await resposta.text();
      console.error("[financeiro/importar-documento] Gemini erro:", resposta.status, detalhe.slice(0, 400));
      return NextResponse.json(
        {
          erro:
            resposta.status === 400 || resposta.status === 403
              ? "Chave da API do Google Gemini inválida ou sem permissão. Verifique GEMINI_API_KEY."
              : `A API do Google retornou erro (${resposta.status}). Tente novamente em instantes.`,
        },
        { status: 502 },
      );
    }

    const dados = (await resposta.json()) as {
      candidates?: { content?: { parts?: { text?: string }[] } }[];
    };
    const textoBruto = dados.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
    const limpo = textoBruto.replace(/^```json\s*/i, "").replace(/```\s*$/i, "").trim();

    let parsed: { lancamentos?: Record<string, unknown>[] };
    try {
      parsed = JSON.parse(limpo);
    } catch {
      return NextResponse.json(
        { erro: "Não foi possível interpretar o retorno da IA para este documento. Tente uma foto mais nítida ou PDF." },
        { status: 422 },
      );
    }

    const clienteIdsValidos = new Set(clientes.map((c) => c.id));
    const catIdsValidos = new Set(categorias.map((c) => c.id));

    const lancamentos: LancamentoExtraido[] = (parsed.lancamentos ?? [])
      .map((item) => {
        const valor = Math.abs(Number(String(item.valor ?? 0).replace(",", ".")));
        if (!Number.isFinite(valor) || valor <= 0) return null;

        const tipo: "receita" | "despesa" = item.tipo === "receita" ? "receita" : "despesa";
        const vencimento = normalizarData(item.vencimento, dataHoje);
        const competencia = normalizarData(item.competencia, `${vencimento.slice(0, 7)}-01`);
        const statusBruto = String(item.status ?? "pago");
        const status: LancamentoExtraido["status"] =
          statusBruto === "pendente" || statusBruto === "previsto" || statusBruto === "atrasado"
            ? statusBruto
            : "pago";
        const pago_em =
          status === "pago" ? normalizarData(item.pago_em, vencimento) : null;

        const cliId =
          typeof item.cliente_id === "string" && clienteIdsValidos.has(item.cliente_id)
            ? item.cliente_id
            : null;
        const catId =
          typeof item.categoria_id === "string" && catIdsValidos.has(item.categoria_id)
            ? item.categoria_id
            : null;

        return {
          descricao: String(item.descricao ?? "Lançamento importado").trim().slice(0, 180),
          tipo,
          valor,
          vencimento,
          competencia,
          pago_em,
          status,
          forma_pagamento: String(item.forma_pagamento ?? "").trim().slice(0, 60),
          cliente_id: cliId,
          categoria_id: catId,
          observacoes: String(item.observacoes ?? "").trim().slice(0, 500),
        };
      })
      .filter((x): x is LancamentoExtraido => x !== null);

    return NextResponse.json({
      ok: true,
      origem: "gemini",
      arquivo: arquivo.name,
      lancamentos,
    });
  } catch (err) {
    console.error("[financeiro/importar-documento] Falha inesperada:", err);
    return NextResponse.json(
      { erro: "Erro de conexão ao consultar a API do Google Gemini." },
      { status: 500 },
    );
  }
}
