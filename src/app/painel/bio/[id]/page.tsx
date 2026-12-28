import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Topo } from "../../_componentes/topo";
import { AvisoDemo } from "@/components/painel/aviso-demo";
import { carregarPaginaBioPorId } from "@/lib/bio";
import { EditorBio } from "./editor";

export const metadata: Metadata = { title: "Editar Página de Bio" };

type Props = {
  params: Promise<{ id: string }>;
};

export default async function PaginaEditarBio({ params }: Props) {
  const { id } = await params;
  const { pagina, clientes, ultimos30Dias, demo } = await carregarPaginaBioPorId(id);

  if (!pagina) notFound();

  return (
    <>
      <Topo
        titulo={`Bio · ${pagina.titulo}`}
        particular
        descricao={`bio.mrgrowagencia.com.br/${pagina.slug}`}
      />
      <div className="space-y-6 p-5 sm:p-8">
        {demo && <AvisoDemo />}
        <EditorBio
          inicial={pagina}
          clientes={clientes}
          ultimos30Dias={ultimos30Dias}
        />
      </div>
    </>
  );
}
