import type { Metadata } from "next";
import { exigirEquipe } from "@/lib/sessao";
import { ShellPainel } from "./_componentes/shell-painel";
import { SessaoPainel } from "./_componentes/sessao-cliente";
import { RegistrarServiceWorker } from "@/components/painel/instalar";
import { Sigilo } from "@/components/painel/sigilo";
import { RedeDeSeguranca } from "@/components/painel/rede-de-seguranca";

export const metadata: Metadata = { title: { default: "Painel", template: "%s · Painel MR Grow" } };
/**
 * Sempre renderizado por requisição.
 *
 * Sem isto, o build de produção pré-renderiza o painel como estático — foi o
 * que o `next build` mostrou. Em modo demonstração nada aqui toca cookie, então
 * o Next conclui que a página é estática e a congela no instante do deploy:
 * "vence hoje" passa a significar o dia do deploy, e o prazo que aparece
 * vermelho hoje continua vermelho no mês que vem. Um app atrás de login não
 * tem o que ganhar sendo estático.
 */
export const dynamic = "force-dynamic";


export default async function LayoutPainel({ children }: { children: React.ReactNode }) {
  const sessao = await exigirEquipe();

  return (
    <SessaoPainel
      valor={{
        papel: sessao.papel,
        nome: sessao.nome,
        organizacao: sessao.organizacaoNome,
      }}
    >
      {/* `tema-painel` é o escopo do tema claro: a landing divide o
          `body` com o painel e precisa continuar escura. */}
      <RegistrarServiceWorker />
      <RedeDeSeguranca />
      <Sigilo />
      <ShellPainel
        papel={sessao.papel}
        nome={sessao.nome}
        organizacao={sessao.organizacaoNome}
        avatarUrl={sessao.avatarUrl}
      >
        {children}
      </ShellPainel>
    </SessaoPainel>
  );
}
