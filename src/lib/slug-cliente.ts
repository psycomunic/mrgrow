import "server-only";
import type { Banco } from "@/lib/acoes";
import { slugificar } from "@/lib/utils";

/**
 * Endereço livre para um cliente novo; `null` se o nome não tem letra nem
 * número. O índice é único por organização, então dois clientes de nome
 * parecido colidiriam: um sufixo numérico resolve sem perguntar nada.
 */
export async function slugLivre(db: Banco, organizacaoId: string, nome: string) {
  const base = slugificar(nome).slice(0, 60);
  if (!base) return null;
  const { data } = await db
    .from("clientes")
    .select("slug")
    .eq("organizacao_id", organizacaoId)
    .like("slug", `${base}%`);
  const ocupados = new Set(((data ?? []) as { slug: string }[]).map((x) => x.slug));
  let slug = base;
  for (let i = 2; ocupados.has(slug); i++) slug = `${base}-${i}`;
  return slug;
}
