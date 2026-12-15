import type { Metadata } from "next";
import { Topo } from "../_componentes/topo";
import { AvisoDemo } from "@/components/painel/aviso-demo";
import { carregarPaginasBio } from "@/lib/bio";
import { ListaBios } from "./lista";

export const metadata: Metadata = { title: "Páginas de Bio" };

export default async function PaginaBios() {
  const { paginas, clientes, demo, tabelaAusente } = await carregarPaginasBio();

  return (
    <>
      <Topo
        titulo="Páginas de Bio"
        descricao="Links personalizados dos clientes em bio.mrgrowagencia.com.br/<cliente>."
      />

      <div className="space-y-6 p-5 sm:p-8">
        {demo && <AvisoDemo />}
        {tabelaAusente && (
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-900 dark:text-amber-200">
            <strong>Migration pendente no Supabase:</strong> aplique o arquivo{" "}
            <code className="rounded bg-black/10 px-1.5 py-0.5 text-xs">
              supabase/migrations/20260101000017_paginas_bio.sql
            </code>{" "}
            no banco para ativar as tabelas de Páginas de Bio.
          </div>
        )}
        <ListaBios paginas={paginas} clientes={clientes} />
      </div>
    </>
  );
}
