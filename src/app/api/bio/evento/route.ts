import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { criarClienteAdmin } from "@/lib/supabase/servidor";
import { modoDemonstracao, registrarFalha } from "@/lib/dados";

const EsquemaEvento = z.object({
  pagina_bio_id: z.string().uuid(),
  link_bio_id: z.string().uuid().nullable().optional(),
  tipo: z.enum(["visualizacao", "clique"]),
  utm_source: z.string().max(120).nullable().optional(),
  utm_medium: z.string().max(120).nullable().optional(),
  utm_campaign: z.string().max(120).nullable().optional(),
  referrer: z.string().max(240).nullable().optional(),
});

export async function POST(request: NextRequest) {
  if (modoDemonstracao()) {
    return NextResponse.json({ ok: true });
  }

  let corpo: unknown;
  try {
    corpo = await request.json();
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }

  const parsed = EsquemaEvento.safeParse(corpo);
  if (!parsed.success) {
    return NextResponse.json({ ok: false }, { status: 400 });
  }

  const dados = parsed.data;
  try {
    const admin = criarClienteAdmin();

    const { data: pagina } = await admin
      .from("paginas_bio")
      .select("id, organizacao_id, publicada")
      .eq("id", dados.pagina_bio_id)
      .eq("publicada", true)
      .maybeSingle();

    if (!pagina) {
      return NextResponse.json({ ok: false }, { status: 404 });
    }

    const { error } = await admin.from("eventos_bio").insert({
      organizacao_id: (pagina as { organizacao_id: string }).organizacao_id,
      pagina_bio_id: dados.pagina_bio_id,
      link_bio_id: dados.link_bio_id ?? null,
      tipo: dados.tipo,
      utm_source: dados.utm_source ?? null,
      utm_medium: dados.utm_medium ?? null,
      utm_campaign: dados.utm_campaign ?? null,
      referrer: dados.referrer ?? null,
    });

    if (error) {
      registrarFalha("api/bio/evento", error);
      return NextResponse.json({ ok: false }, { status: 500 });
    }

    return NextResponse.json({ ok: true });
  } catch (e) {
    registrarFalha("api/bio/evento", e);
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
