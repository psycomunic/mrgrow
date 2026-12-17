import type { Metadata } from "next";
import Link from "next/link";
import { Topo } from "../_componentes/topo";
import { Kanban } from "./kanban";
import { CrmProvider } from "./contexto";
import { AcaoNovoNegocio, Indicadores } from "./indicadores";
import { BotaoEditarFunil } from "./funil";
import { AvisoDemo } from "@/components/painel/aviso-demo";
import { carregarFunil } from "@/lib/crm";

export const metadata: Metadata = { title: "CRM" };

export default async function PaginaCrm({
  searchParams,
}: {
  searchParams: Promise<{ negocio?: string; funil?: string }>;
}) {
  const { negocio, funil } = await searchParams;
  const { etapas, negocios, funilId, funis, demo } = await carregarFunil(funil);

  return (
    <CrmProvider etapas={etapas} negociosIniciais={negocios} funilId={funilId} demo={demo}>
      <Topo
        titulo="CRM"
        descricao="Funil comercial da agência, do lead ao contrato assinado."
        acao={
          <div className="flex items-center gap-2">
            <BotaoEditarFunil etapas={etapas} funilId={funilId} />
            <AcaoNovoNegocio />
          </div>
        }
      />

      <div className="space-y-6 p-5 sm:p-8">
        {demo && <AvisoDemo />}
        {funis.length > 1 && (
          <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-borda bg-superficie p-1.5">
            {funis.map((f) => {
              const ativo = f.id === funilId;
              return (
                <Link
                  key={f.id}
                  href={`/painel/crm?funil=${f.id}`}
                  className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                    ativo
                      ? "bg-tinta text-concha shadow-sm"
                      : "text-cinza hover:bg-concha hover:text-tinta"
                  }`}
                >
                  {f.nome}
                </Link>
              );
            })}
          </div>
        )}
        <Indicadores />
        <Kanban aberturaInicial={negocio ?? null} />
      </div>
    </CrmProvider>
  );
}
