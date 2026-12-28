import "server-only";
import { cookies } from "next/headers";
import { contextoDeAcao, type Banco, type Contexto } from "@/lib/acoes";
import { modoDemonstracao, registrarFalha } from "@/lib/dados";
import type { Acao } from "@/lib/papeis";
import { criarClienteServidor } from "@/lib/supabase/servidor";

/**
 * Trava de "Minhas finanças".
 *
 * Quem decide é o banco (migração 0024): aqui só se carrega a chave de uso,
 * do cookie para o cabeçalho que a RLS confere. Apagar uma destas checagens
 * não abre nada — as consultas voltam vazias.
 */
const COOKIE = "mrgrow_pessoal";

export type EstadoTrava = "criar" | "trancada" | "aberta";

export async function clientePessoal(): Promise<Banco> {
  const chave = (await cookies()).get(COOKIE)?.value;
  return criarClienteServidor(chave ? { "x-pessoal": chave } : undefined);
}

/** `null` quando não deu para conferir: a tela não abre na dúvida. */
export async function estadoDaTrava(): Promise<EstadoTrava | null> {
  if (modoDemonstracao()) {
    const v = (await cookies()).get(COOKIE)?.value;
    return v === "demo" ? "aberta" : v ? "trancada" : "criar";
  }
  try {
    const { data, error } = await (await clientePessoal()).rpc("pessoal_estado");
    if (error) throw error;
    return data as unknown as EstadoTrava;
  } catch (e) {
    registrarFalha("estadoDaTrava", e);
    return null;
  }
}

/** Cookie de sessão: some ao fechar o navegador, e o banco o vence antes. */
export async function guardarChave(chave: string) {
  (await cookies()).set(COOKIE, chave, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
  });
}

/** Mata a chave no banco e no navegador. Sem chave, não há o que fazer. */
export async function fecharArea() {
  const guardados = await cookies();
  if (!guardados.has(COOKIE)) return;
  if (modoDemonstracao()) return guardarChave("trancada");
  const { error } = await (await clientePessoal()).rpc("pessoal_trancar");
  if (error) throw error;
  guardados.delete(COOKIE);
}

/** `contextoDeAcao` da área pessoal: exige a senha e usa o banco liberado. */
export async function contextoPessoal(acao: Acao): Promise<Contexto> {
  const ctx = await contextoDeAcao("pessoal", acao);
  if (ctx.estado === "negado") return ctx;
  if ((await estadoDaTrava()) !== "aberta") {
    return { estado: "negado", erro: "A área trancou. Atualize a página e digite a senha." };
  }
  return ctx.estado === "demo" ? ctx : { ...ctx, db: await clientePessoal() };
}
