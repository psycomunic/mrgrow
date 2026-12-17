import type { Metadata } from "next";
import { Topo } from "../_componentes/topo";
import { AvisoDemo } from "@/components/painel/aviso-demo";
import { carregarCentralConteudo } from "@/lib/conteudo";
import { CentralConteudo } from "./central";

export const metadata: Metadata = { title: "Criação de Conteúdo" };

export default async function PaginaConteudo() {
  const { conteudos, clientes, equipe, metas, demo, tabelaAusente } =
    await carregarCentralConteudo();

  return (
    <>
      <Topo
        titulo="Criação de Conteúdo"
        descricao="Pipeline estilo Trello, calendário editorial, roteiros e aprovação de clientes."
      />

      <div className="space-y-6 p-5 sm:p-8">
        {demo && <AvisoDemo />}
        {tabelaAusente && (
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-900 dark:text-amber-200">
            <strong>Migration pendente no Supabase:</strong> execute o arquivo{" "}
            <code className="rounded bg-black/10 px-1.5 py-0.5 text-xs">
              supabase/migrations/20260101000019_conteudo_social_media.sql
            </code>{" "}
            no SQL Editor do Supabase para ativar a área de Criação de Conteúdo.
          </div>
        )}
        <CentralConteudo
          iniciais={conteudos}
          clientes={clientes}
          equipe={equipe}
          metasIniciais={metas}
        />
      </div>
    </>
  );
}
