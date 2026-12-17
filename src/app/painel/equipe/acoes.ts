"use server";

import { revalidatePath } from "next/cache";
import { registrarFalha } from "@/lib/dados";
import { contextoDeAcao, falha, pertence, type Banco, type Resultado } from "@/lib/acoes";
import { ROTULO_PAPEL, type Papel } from "@/lib/papeis";
import { criarClienteAdmin } from "@/lib/supabase/servidor";
import { enviarEmail, templateEmailMrGrow, urlSiteEmail } from "@/lib/email";

export type { Resultado };

/** O convite não é enviado por e-mail: quem convida copia o link e manda. */
export type ResultadoConvite = Resultado & { link?: string; aviso?: string | null };

const PAPEIS = Object.keys(ROTULO_PAPEL) as Papel[];
const EMAIL = /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i;

type Vinculo = { id: string; usuario_id: string; papel: Papel; ativo: boolean };

async function buscarMembro(db: Banco, membroId: string, organizacaoId: string) {
  const { data } = await db
    .from("membros_organizacao")
    .select("id, usuario_id, papel, ativo")
    .eq("id", membroId)
    .eq("organizacao_id", organizacaoId)
    .maybeSingle();
  return (data ?? null) as Vinculo | null;
}

/**
 * Quantos proprietários ativos a organização tem.
 *
 * É a conta que impede o cenário sem volta: rebaixar ou desativar o último
 * proprietário deixa a organização sem ninguém que possa mexer em equipe,
 * cobrança e integrações — e a correção passaria pelo SQL do Supabase.
 */
async function proprietariosAtivos(db: Banco, organizacaoId: string) {
  const { count, error } = await db
    .from("membros_organizacao")
    .select("id", { count: "exact", head: true })
    .eq("organizacao_id", organizacaoId)
    .eq("papel", "proprietario")
    .eq("ativo", true);
  return { total: count ?? 0, error };
}

const SEM_PROPRIETARIO =
  "A organização precisa de pelo menos um proprietário ativo. Promova outra pessoa antes.";

export async function alterarPapel(membroId: string, papel: string): Promise<Resultado> {
  if (!PAPEIS.includes(papel as Papel)) return { ok: false, demo: false, erro: "Papel inválido." };

  const ctx = await contextoDeAcao("equipe", "editar");
  if (ctx.estado === "demo") return { ok: true, demo: true };
  if (ctx.estado === "negado") return { ok: false, demo: false, erro: ctx.erro };
  const { sessao, db } = ctx;

  try {
    const membro = await buscarMembro(db, membroId, sessao.organizacaoId);
    if (!membro) return { ok: false, demo: false, erro: "Membro não encontrado." };
    if (membro.papel === papel) return { ok: true, demo: false };

    if (membro.usuario_id === sessao.usuarioId) {
      return {
        ok: false,
        demo: false,
        erro: "Você não pode alterar o seu próprio papel. Peça a outro proprietário.",
      };
    }
    if (papel === "proprietario" && sessao.papel !== "proprietario") {
      return { ok: false, demo: false, erro: "Só um proprietário promove alguém a proprietário." };
    }

    // Rebaixar proprietário: confere se ainda sobra algum depois da mudança.
    if (membro.papel === "proprietario" && membro.ativo) {
      const { total, error } = await proprietariosAtivos(db, sessao.organizacaoId);
      if (error) return falha("alterarPapel/contagem", error, "Não foi possível conferir a equipe.");
      if (total <= 1) return { ok: false, demo: false, erro: SEM_PROPRIETARIO };
    }

    const { error } = await db
      .from("membros_organizacao")
      .update({ papel })
      .eq("id", membroId)
      .eq("organizacao_id", sessao.organizacaoId);

    if (error) return falha("alterarPapel", error, "Não foi possível alterar o papel.");
    revalidatePath("/painel/equipe");
    return { ok: true, demo: false };
  } catch (e) {
    return falha("alterarPapel", e, "Não foi possível alterar o papel.");
  }
}

export async function desativarMembro(membroId: string): Promise<Resultado> {
  const ctx = await contextoDeAcao("equipe", "excluir");
  if (ctx.estado === "demo") return { ok: true, demo: true };
  if (ctx.estado === "negado") return { ok: false, demo: false, erro: ctx.erro };
  const { sessao, db } = ctx;

  try {
    const membro = await buscarMembro(db, membroId, sessao.organizacaoId);
    if (!membro) return { ok: false, demo: false, erro: "Membro não encontrado." };
    if (!membro.ativo) return { ok: true, demo: false };

    if (membro.usuario_id === sessao.usuarioId) {
      return { ok: false, demo: false, erro: "Você não pode desativar o seu próprio acesso." };
    }

    if (membro.papel === "proprietario") {
      const { total, error } = await proprietariosAtivos(db, sessao.organizacaoId);
      if (error) return falha("desativarMembro/contagem", error, "Não foi possível conferir a equipe.");
      if (total <= 1) return { ok: false, demo: false, erro: SEM_PROPRIETARIO };
    }

    const { error } = await db
      .from("membros_organizacao")
      .update({ ativo: false })
      .eq("id", membroId)
      .eq("organizacao_id", sessao.organizacaoId);

    if (error) return falha("desativarMembro", error, "Não foi possível desativar o acesso.");
    revalidatePath("/painel/equipe");
    return { ok: true, demo: false };
  } catch (e) {
    return falha("desativarMembro", e, "Não foi possível desativar o acesso.");
  }
}

export async function reativarMembro(membroId: string): Promise<Resultado> {
  const ctx = await contextoDeAcao("equipe", "editar");
  if (ctx.estado === "demo") return { ok: true, demo: true };
  if (ctx.estado === "negado") return { ok: false, demo: false, erro: ctx.erro };
  const { sessao, db } = ctx;

  try {
    const membro = await buscarMembro(db, membroId, sessao.organizacaoId);
    if (!membro) return { ok: false, demo: false, erro: "Membro não encontrado." };
    if (membro.ativo) return { ok: true, demo: false };

    if (membro.papel === "proprietario" && sessao.papel !== "proprietario") {
      return {
        ok: false,
        demo: false,
        erro: "Esse acesso é de proprietário; só outro proprietário pode reativá-lo.",
      };
    }

    const { error } = await db
      .from("membros_organizacao")
      .update({ ativo: true })
      .eq("id", membroId)
      .eq("organizacao_id", sessao.organizacaoId);

    if (error) return falha("reativarMembro", error, "Não foi possível reativar o acesso.");
    revalidatePath("/painel/equipe");
    return { ok: true, demo: false };
  } catch (e) {
    return falha("reativarMembro", e, "Não foi possível reativar o acesso.");
  }
}

/**
 * Cria o convite e devolve o link de entrada.
 *
 * Não há disparo de e-mail nem uso da Admin API: o convite é uma linha na
 * própria organização e o link vai por onde a agência já fala com a pessoa.
 * O token é a credencial, então ele só aparece para quem administra a equipe
 * (a RLS de `convites` exige `e_gestor`).
 */
/**
 * Manda o e-mail de convite e devolve um aviso quando não deu.
 *
 * Nunca derruba o convite: a linha em `convites` já existe e o link
 * funciona de qualquer jeito, então falha de e-mail vira aviso na tela —
 * "copie o link e mande você mesmo" — e não erro que apaga o trabalho.
 *
 * Quem já tem conta cai no `already registered` do Auth. Não é problema:
 * essa pessoa não precisa criar senha, só entrar e aceitar. O aviso diz
 * isso em vez de fingir que o e-mail saiu.
 */
async function enviarConvitePorEmail(
  email: string,
  destino: string,
  papel: string,
): Promise<string | null> {
  try {
    const site = urlSiteEmail();
    const linkCompleto = `${site}${destino}`;
    const rotuloPapel = ROTULO_PAPEL[papel as Papel] ?? papel;

    /* Prioriza envio direto via Resend (domínio verificado mrgrowagencia.com.br). */
    if (process.env.RESEND_API_KEY) {
      const res = await enviarEmail({
        para: email,
        assunto: "Seu convite para o painel da MR Grow",
        html: templateEmailMrGrow({
          titulo: "Você foi convidado para a equipe MR Grow",
          corpo: `<p>Seu acesso foi liberado com o perfil de <strong>${rotuloPapel}</strong>.</p>
                  <p>Clique no botão abaixo para criar sua senha e entrar na plataforma:</p>`,
          botaoTexto: "Aceitar convite e entrar",
          botaoUrl: linkCompleto,
        }),
      });
      if (res.ok) return null;
      return `Convite criado, mas o envio falhou (${res.erro}). Copie o link e mande você mesmo.`;
    }

    const admin = criarClienteAdmin();
    const { error } = await admin.auth.admin.inviteUserByEmail(email, {
      redirectTo: linkCompleto,
    });
    if (!error) return null;

    if (/already|registered|exists/i.test(error.message ?? "")) {
      return "Essa pessoa já tem conta na plataforma — mande o link para ela entrar e aceitar.";
    }
    registrarFalha("enviarConvitePorEmail", error);
    return "Convite criado, mas o e-mail não saiu. Copie o link e mande você mesmo.";
  } catch (e) {
    registrarFalha("enviarConvitePorEmail", e);
    return "Convite criado, mas o e-mail não saiu. Copie o link e mande você mesmo.";
  }
}

export async function convidarMembro(email: string, papel: string): Promise<ResultadoConvite> {
  const alvo = email.trim().toLowerCase();
  if (!EMAIL.test(alvo) || alvo.length > 160) {
    return { ok: false, demo: false, erro: "Informe um e-mail válido." };
  }
  if (!PAPEIS.includes(papel as Papel)) return { ok: false, demo: false, erro: "Papel inválido." };

  const ctx = await contextoDeAcao("equipe", "criar");
  if (ctx.estado === "demo") {
    return { ok: true, demo: true, link: "/entrar?convite=demonstracao" };
  }
  if (ctx.estado === "negado") return { ok: false, demo: false, erro: ctx.erro };
  const { sessao, db } = ctx;

  if (papel === "proprietario" && sessao.papel !== "proprietario") {
    return { ok: false, demo: false, erro: "Só um proprietário convida outro proprietário." };
  }

  try {
    /* A RLS de `perfis` só expõe perfis da própria organização, então achar
       este e-mail aqui já significa que a pessoa é (ou foi) da casa. */
    const { data: perfil } = await db
      .from("perfis")
      .select("id")
      .eq("email", alvo)
      .maybeSingle();

    if (perfil) {
      const { data: vinculo } = await db
        .from("membros_organizacao")
        .select("ativo")
        .eq("organizacao_id", sessao.organizacaoId)
        .eq("usuario_id", (perfil as { id: string }).id)
        .maybeSingle();

      if (vinculo) {
        return {
          ok: false,
          demo: false,
          erro: (vinculo as { ativo: boolean }).ativo
            ? "Essa pessoa já está na equipe."
            : "Esse acesso existe e está desativado — reative na tabela em vez de convidar.",
        };
      }
    }

    const { data, error } = await db
      .from("convites")
      .insert({
        organizacao_id: sessao.organizacaoId,
        email: alvo,
        papel,
        criado_por: sessao.usuarioId,
      })
      .select("token")
      .single();

    if (error) {
      // 23505: o índice parcial já guarda um convite em aberto para o e-mail.
      if ((error as { code?: string }).code === "23505") {
        return { ok: false, demo: false, erro: "Já existe um convite em aberto para esse e-mail." };
      }
      return falha("convidarMembro", error, "Não foi possível gerar o convite.");
    }

    const token = (data as { token: string }).token;
    const destino = `/convite/${token}`;

    /* O convite precisa chegar por e-mail — e, para quem ainda não tem
       conta, precisa criar o acesso e pedir uma senha. Isso é exatamente
       o que o `inviteUserByEmail` do Auth faz: cria o usuário sem senha,
       manda o modelo "Você foi convidado" pelo SMTP configurado e, depois
       que a pessoa escolhe a senha, devolve ela em `redirectTo`.

       Antes nada disso acontecia: a ação só gravava a linha em `convites`
       e devolvia um link para `/entrar?convite=…`, que a tela de login
       ignora. Quem recebia o link via a tela de login e mais nada. */
    const aviso = await enviarConvitePorEmail(alvo, destino, papel);

    revalidatePath("/painel/equipe");
    return { ok: true, demo: false, link: destino, aviso };
  } catch (e) {
    return falha("convidarMembro", e, "Não foi possível gerar o convite.");
  }
}

export async function revogarConvite(conviteId: string): Promise<Resultado> {
  const ctx = await contextoDeAcao("equipe", "excluir");
  if (ctx.estado === "demo") return { ok: true, demo: true };
  if (ctx.estado === "negado") return { ok: false, demo: false, erro: ctx.erro };
  const { sessao, db } = ctx;

  try {
    if (!(await pertence(db, "convites", conviteId, sessao.organizacaoId))) {
      return { ok: false, demo: false, erro: "Convite não encontrado." };
    }

    const { error } = await db
      .from("convites")
      .delete()
      .eq("id", conviteId)
      .eq("organizacao_id", sessao.organizacaoId);

    if (error) return falha("revogarConvite", error, "Não foi possível revogar o convite.");
    revalidatePath("/painel/equipe");
    return { ok: true, demo: false };
  } catch (e) {
    return falha("revogarConvite", e, "Não foi possível revogar o convite.");
  }
}

/**
 * Cria a pessoa já com senha, sem passar pelo convite.
 *
 * O convite serve para quem vai se cadastrar sozinho; isto serve para quem
 * administra querer entregar o acesso pronto — cria o usuário no Auth com a
 * senha definida, o e-mail já confirmado, e vincula à organização.
 *
 * Precisa da service role: criar usuário é operação de administrador do Auth
 * e não passa pelo cliente com RLS. Por isso a permissão é conferida antes,
 * aqui no servidor, e a chave nunca sai daqui.
 */
export async function criarUsuario(
  email: string,
  senha: string,
  nome: string,
  papel: string,
): Promise<Resultado> {
  const alvo = email.trim().toLowerCase();
  if (!EMAIL.test(alvo) || alvo.length > 160) {
    return { ok: false, demo: false, erro: "Informe um e-mail válido." };
  }
  if (senha.length < 8) return { ok: false, demo: false, erro: "A senha precisa de 8 caracteres." };
  if (senha.length > 72) {
    /* O bcrypt do Auth ignora o que passa de 72 bytes: a senha seria aceita
       e truncada em silêncio, e quem cadastrou nunca saberia. */
    return { ok: false, demo: false, erro: "A senha passou de 72 caracteres." };
  }
  if (!nome.trim()) return { ok: false, demo: false, erro: "Informe o nome da pessoa." };
  if (!PAPEIS.includes(papel as Papel)) return { ok: false, demo: false, erro: "Papel inválido." };

  const ctx = await contextoDeAcao("equipe", "criar");
  if (ctx.estado === "demo") return { ok: true, demo: true };
  if (ctx.estado === "negado") return { ok: false, demo: false, erro: ctx.erro };
  const { sessao, db } = ctx;

  if (papel === "proprietario" && sessao.papel !== "proprietario") {
    return { ok: false, demo: false, erro: "Só um proprietário cria outro proprietário." };
  }

  try {
    const admin = criarClienteAdmin();

    const { data, error } = await admin.auth.admin.createUser({
      email: alvo,
      password: senha,
      email_confirm: true,
      user_metadata: { nome_completo: nome.trim() },
    });

    let usuarioId = data?.user?.id ?? null;

    if (error) {
      /* Já existe no Auth — pode ser alguém de outra organização, ou um
         acesso desativado aqui. Em vez de recusar, segue para o vínculo,
         que é onde a duplicidade é de fato tratada. */
      const jaExiste = /already|exists|registered/i.test(error.message ?? "");
      if (!jaExiste) return falha("criarUsuario", error, "Não foi possível criar o acesso.");

      const { data: perfil } = await admin
        .from("perfis")
        .select("id")
        .eq("email", alvo)
        .maybeSingle();
      usuarioId = (perfil as { id: string } | null)?.id ?? null;
      if (!usuarioId) {
        return { ok: false, demo: false, erro: "Esse e-mail já existe e não foi possível localizá-lo." };
      }
    }

    if (!usuarioId) return { ok: false, demo: false, erro: "Não foi possível criar o acesso." };

    const { data: vinculo } = await db
      .from("membros_organizacao")
      .select("ativo")
      .eq("organizacao_id", sessao.organizacaoId)
      .eq("usuario_id", usuarioId)
      .maybeSingle();

    if (vinculo) {
      return {
        ok: false,
        demo: false,
        erro: (vinculo as { ativo: boolean }).ativo
          ? "Essa pessoa já está na equipe."
          : "Esse acesso existe e está desativado — reative na tabela.",
      };
    }

    const { error: erroVinculo } = await db.from("membros_organizacao").insert({
      organizacao_id: sessao.organizacaoId,
      usuario_id: usuarioId,
      papel,
      ativo: true,
    });

    if (erroVinculo) return falha("criarUsuario/vinculo", erroVinculo, "Acesso criado, mas o vínculo falhou.");

    /* Envia e-mail de boas-vindas com login e senha via Resend. */
    if (process.env.RESEND_API_KEY) {
      const site = urlSiteEmail();
      const rotuloPapel = ROTULO_PAPEL[papel as Papel] ?? papel;
      await enviarEmail({
        para: alvo,
        assunto: "Seu acesso ao painel MR Grow está pronto",
        html: templateEmailMrGrow({
          titulo: `Olá, ${nome.trim()}!`,
          corpo: `<p>Seu acesso à plataforma <strong>MR Grow</strong> foi criado com o perfil de <strong>${rotuloPapel}</strong>.</p>
                  <p><strong>E-mail:</strong> ${alvo}<br/><strong>Senha temporária:</strong> ${senha}</p>
                  <p>Você pode alterar sua senha assim que entrar em <em>Meu perfil</em>.</p>`,
          botaoTexto: "Entrar no painel MR Grow",
          botaoUrl: `${site}/entrar`,
        }),
      });
    }

    revalidatePath("/painel/equipe");
    return { ok: true, demo: false };
  } catch (e) {
    return falha("criarUsuario", e, "Não foi possível criar o acesso.");
  }
}

/**
 * Gera um link seguro de definição/recuperação de senha no Supabase Auth
 * e envia diretamente pelo Resend (mrgrowagencia.com.br).
 */
export async function reenviarAcessoPorEmail(membroId: string): Promise<Resultado> {
  const ctx = await contextoDeAcao("equipe", "editar");
  if (ctx.estado === "demo") return { ok: true, demo: true };
  if (ctx.estado === "negado") return { ok: false, demo: false, erro: ctx.erro };
  const { sessao, db } = ctx;

  try {
    const membro = await buscarMembro(db, membroId, sessao.organizacaoId);
    if (!membro) return { ok: false, demo: false, erro: "Membro não encontrado." };

    const admin = criarClienteAdmin();
    const { data: userRes, error: errUser } = await admin.auth.admin.getUserById(membro.usuario_id);
    const email = userRes?.user?.email;
    const nome =
      (userRes?.user?.user_metadata?.nome_completo as string | undefined) ||
      email?.split("@")[0] ||
      "";

    if (errUser || !email) {
      return { ok: false, demo: false, erro: "Não foi possível localizar o e-mail deste usuário." };
    }

    const site = urlSiteEmail();
    const { data: linkData, error: errLink } = await admin.auth.admin.generateLink({
      type: "recovery",
      email,
      options: { redirectTo: `${site}/api/auth/callback?next=/painel/perfil` },
    });

    const linkAcesso = linkData?.properties?.action_link ?? `${site}/entrar`;
    if (errLink) {
      registrarFalha("reenviarAcessoPorEmail/generateLink", errLink);
    }

    const res = await enviarEmail({
      para: email,
      assunto: "Seu link de acesso ao painel MR Grow",
      html: templateEmailMrGrow({
        titulo: `Olá${nome ? `, ${nome}` : ""}!`,
        corpo: `<p>Seu acesso à plataforma <strong>MR Grow</strong> está ativo como <strong>${ROTULO_PAPEL[membro.papel]}</strong>.</p>
                <p>Clique no botão abaixo para entrar diretamente e definir sua senha:</p>
                <p style="font-size:12px;color:#94a3b8;">Login: <strong>${email}</strong></p>`,
        botaoTexto: "Acessar painel e definir senha",
        botaoUrl: linkAcesso,
      }),
    });

    if (!res.ok) return { ok: false, demo: false, erro: res.erro };
    return { ok: true, demo: false };
  } catch (e) {
    return falha("reenviarAcessoPorEmail", e, "Não foi possível enviar o e-mail de acesso.");
  }
}

/**
 * Remove permanentemente o membro da organização e, se ele não pertencer a
 * nenhuma outra organização, exclui também a conta do Supabase Auth (liberando o e-mail).
 */
export async function excluirMembro(membroId: string): Promise<Resultado> {
  const ctx = await contextoDeAcao("equipe", "editar");
  if (ctx.estado === "demo") return { ok: true, demo: true };
  if (ctx.estado === "negado") return { ok: false, demo: false, erro: ctx.erro };
  const { sessao, db } = ctx;

  try {
    const membro = await buscarMembro(db, membroId, sessao.organizacaoId);
    if (!membro) return { ok: false, demo: false, erro: "Membro não encontrado." };
    if (membro.usuario_id === sessao.usuarioId) {
      return { ok: false, demo: false, erro: "Você não pode excluir o próprio usuário." };
    }
    if (membro.papel === "proprietario") {
      return {
        ok: false,
        demo: false,
        erro: "Não é possível excluir um proprietário. Altere o papel antes.",
      };
    }

    const admin = criarClienteAdmin();
    const { error: errDel } = await admin
      .from("membros_organizacao")
      .delete()
      .eq("id", membroId)
      .eq("organizacao_id", sessao.organizacaoId);

    if (errDel) {
      return falha("excluirMembro/vinculo", errDel, "Não foi possível remover o membro.");
    }

    // Se o usuário não pertence a nenhuma outra organização, remove também do Auth
    const { count } = await admin
      .from("membros_organizacao")
      .select("id", { count: "exact", head: true })
      .eq("usuario_id", membro.usuario_id);

    if (!count || count === 0) {
      await admin.from("perfis").delete().eq("id", membro.usuario_id);
      const { error: errAuth } = await admin.auth.admin.deleteUser(membro.usuario_id);
      if (errAuth) {
        registrarFalha("excluirMembro/auth", errAuth);
      }
    }

    revalidatePath("/painel/equipe");
    return { ok: true, demo: false };
  } catch (e) {
    return falha("excluirMembro", e, "Não foi possível excluir o usuário.");
  }
}
