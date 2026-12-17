import "server-only";
import { registrarFalha } from "@/lib/dados";

export type DadosEmail = {
  para: string;
  assunto: string;
  html: string;
};

/**
 * Envia e-mail transacional via Resend (`RESEND_API_KEY`).
 * Domínio verificado: `mrgrowagencia.com.br`.
 */
export async function enviarEmail(
  dados: DadosEmail,
): Promise<{ ok: true; id?: string } | { ok: false; erro: string }> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const remetente =
    process.env.RESEND_FROM?.trim() || "MR Grow <contato@mrgrowagencia.com.br>";

  if (!apiKey) {
    return { ok: false, erro: "RESEND_API_KEY não configurada no servidor." };
  }

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: remetente,
        to: [dados.para],
        subject: dados.assunto,
        html: dados.html,
      }),
    });

    const json = (await res.json().catch(() => ({}))) as { id?: string; message?: string };
    if (!res.ok) {
      registrarFalha("enviarEmail/resend", json);
      return { ok: false, erro: json.message ?? "Falha ao enviar e-mail pelo Resend." };
    }

    return { ok: true, id: json.id };
  } catch (e) {
    registrarFalha("enviarEmail", e);
    return { ok: false, erro: "Erro de conexão ao enviar e-mail." };
  }
}

export function templateEmailMrGrow({
  titulo,
  corpo,
  botaoTexto,
  botaoUrl,
  rodape,
}: {
  titulo: string;
  corpo: string;
  botaoTexto?: string;
  botaoUrl?: string;
  rodape?: string;
}) {
  return `<!doctype html>
<html lang="pt-BR">
<body style="margin:0;padding:32px 16px;background:#070a12;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#f8fafc;">
  <div style="max-width:520px;margin:0 auto;background:#0e1422;border:1px solid #1e293b;border-radius:16px;padding:32px;">
    <div style="font-size:12px;font-weight:700;letter-spacing:0.16em;text-transform:uppercase;color:#38bdf8;">
      MR GROW · PLATAFORMA
    </div>
    <h1 style="margin:12px 0 16px;font-size:22px;line-height:1.25;color:#ffffff;">
      ${titulo}
    </h1>
    <div style="font-size:14px;line-height:1.6;color:#cbd5e1;">
      ${corpo}
    </div>
    ${
      botaoTexto && botaoUrl
        ? `<div style="margin:28px 0 8px;">
            <a href="${botaoUrl}" style="display:inline-block;background:#1668f5;color:#ffffff;text-decoration:none;font-weight:700;font-size:14px;padding:12px 24px;border-radius:10px;">
              ${botaoTexto}
            </a>
          </div>`
        : ""
    }
    <p style="margin:24px 0 0;padding-top:16px;border-top:1px solid #1e293b;font-size:12px;color:#64748b;">
      ${rodape ?? "Enviado automaticamente pela plataforma MR Grow · mrgrowagencia.com.br"}
    </p>
  </div>
</body>
</html>`;
}
