import "server-only";

export type RespostaGemini =
  | { ok: true; dados: Record<string, unknown> }
  | { ok: false; erro: string; status: number };

/** Tipo do arquivo pela extensão: o celular às vezes manda sem `type`. */
export function mimeDoArquivo(arquivo: File) {
  const ext = arquivo.name.toLowerCase().split(".").pop() ?? "";
  const mapa: Record<string, string> = {
    pdf: "application/pdf",
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    png: "image/png",
    webp: "image/webp",
    heic: "image/heic",
  };
  return mapa[ext] ?? (arquivo.type || "application/octet-stream");
}

/** Pede ao Gemini a leitura de um documento e devolve o JSON já lido. */
export async function lerComGemini(
  onde: string,
  parts: Record<string, unknown>[],
): Promise<RespostaGemini> {
  const apiKey = (process.env.GEMINI_API_KEY || process.env.GOOGLE_AI_API_KEY || "").trim();
  if (!apiKey) {
    return {
      ok: false,
      status: 503,
      erro: "Chave da API do Google Gemini não configurada (GEMINI_API_KEY). Cole sua chave no .env.local e nas variáveis da Hostinger para ativar a leitura por IA.",
    };
  }

  const modelo = (process.env.GEMINI_MODEL || "gemini-3.5-flash-lite").trim();
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelo)}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const resposta = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{ role: "user", parts }],
      generationConfig: { temperature: 0.1, responseMimeType: "application/json" },
    }),
  });

  if (!resposta.ok) {
    const detalhe = await resposta.text();
    console.error(`[${onde}] Gemini erro:`, resposta.status, detalhe.slice(0, 400));
    return {
      ok: false,
      status: 502,
      erro:
        resposta.status === 400 || resposta.status === 403
          ? "Chave da API do Google Gemini inválida ou sem permissão. Verifique GEMINI_API_KEY."
          : `A API do Google retornou erro (${resposta.status}). Tente novamente em instantes.`,
    };
  }

  const corpo = (await resposta.json()) as {
    candidates?: { content?: { parts?: { text?: string }[] } }[];
  };
  const bruto = corpo.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
  try {
    const limpo = bruto.replace(/^```json\s*/i, "").replace(/```\s*$/i, "").trim();
    return { ok: true, dados: JSON.parse(limpo) as Record<string, unknown> };
  } catch {
    return {
      ok: false,
      status: 422,
      erro: "Não foi possível interpretar o retorno da IA para este documento. Tente uma foto mais nítida ou PDF.",
    };
  }
}
