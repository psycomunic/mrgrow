"use server";

import { revalidatePath } from "next/cache";
import { contextoDeAcao, falha, type Resultado } from "@/lib/acoes";
import { clientePessoal, fecharArea, guardarChave } from "@/lib/pessoal-trava";

const TELA = "/painel/minhas-financas";
const recusa = (erro: string) => ({ ok: false, demo: false, erro }) as const;

type Resposta = { chave?: string; erro?: string; restam?: number };

function mensagem(r: Resposta) {
  switch (r.erro) {
    case "senha":
      return `Senha errada. ${r.restam === 1 ? "Resta 1 tentativa." : `Restam ${r.restam} tentativas.`}`;
    case "bloqueada":
      return "Muitas tentativas erradas. Espere 15 minutos e tente de novo.";
    case "tamanho":
      return "A senha precisa ter de 6 a 60 caracteres.";
    case "existe":
      return "Já existe uma senha. Atualize a página.";
    case "criar":
      return "Ainda não há senha. Atualize a página para criar.";
    default:
      return "Não foi possível abrir. Tente novamente.";
  }
}

async function pedir(funcao: string, args: Record<string, string>): Promise<Resultado> {
  const ctx = await contextoDeAcao("pessoal", "ver");
  if (ctx.estado === "negado") return recusa(ctx.erro);
  if (ctx.estado === "demo") {
    await guardarChave("demo");
    revalidatePath(TELA);
    return { ok: true, demo: true };
  }
  try {
    const { data, error } = await (await clientePessoal()).rpc(funcao, args);
    if (error) return falha(funcao, error, "Não foi possível abrir. Tente novamente.");
    const r = (data ?? {}) as unknown as Resposta;
    if (!r.chave) return recusa(mensagem(r));
    await guardarChave(r.chave);
    revalidatePath(TELA);
    return { ok: true, demo: false };
  } catch (e) {
    return falha(funcao, e, "Não foi possível abrir. Tente novamente.");
  }
}

const curta = (s: string) => s.length < 6 || s.length > 60;

export async function criarSenha(senha: string) {
  if (curta(senha)) return recusa(mensagem({ erro: "tamanho" }));
  return pedir("pessoal_criar_senha", { p_senha: senha });
}

export async function abrirComSenha(senha: string) {
  if (!senha || senha.length > 60) return recusa("Digite a senha.");
  return pedir("pessoal_abrir", { p_senha: senha });
}

export async function trocarSenha(atual: string, nova: string) {
  if (!atual || atual.length > 60) return recusa("Digite a senha atual.");
  if (curta(nova)) return recusa(mensagem({ erro: "tamanho" }));
  return pedir("pessoal_trocar_senha", { p_atual: atual, p_nova: nova });
}

/** O `revalidatePath` também limpa o que o navegador guardou da tela. */
export async function trancar(): Promise<Resultado> {
  try {
    await fecharArea();
    revalidatePath(TELA);
    return { ok: true, demo: false };
  } catch (e) {
    return falha("trancar", e, "Não foi possível trancar.");
  }
}
