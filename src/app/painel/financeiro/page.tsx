import type { Metadata } from "next";
import { Topo } from "../_componentes/topo";
import { Lancamentos } from "./lancamentos";
import { AvisoDemo } from "@/components/painel/aviso-demo";
import { carregarFinanceiro, listarCategorias, listarClientesSimples } from "@/lib/financeiro";

export const metadata: Metadata = { title: "Financeiro" };

export default async function PaginaFinanceiro() {
  const [{ lancamentos, demo }, clientes, categorias] = await Promise.all([
    carregarFinanceiro(),
    listarClientesSimples(),
    listarCategorias(),
  ]);

  return (
    <>
      <Topo
        titulo="Financeiro"
        descricao="Controle completo de receitas, despesas, histórico mensal e fluxo de caixa."
      />

      <div className="space-y-6 p-5 sm:p-8">
        {demo && <AvisoDemo />}
        <Lancamentos lancamentos={lancamentos} clientes={clientes} categorias={categorias} />
      </div>
    </>
  );
}
