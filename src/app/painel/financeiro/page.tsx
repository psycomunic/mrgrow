import type { Metadata } from "next";
import { Topo } from "../_componentes/topo";
import { Lancamentos } from "./lancamentos";
import { AvisoDemo } from "@/components/painel/aviso-demo";
import {
  carregarFinanceiro,
  listarCategorias,
  listarClassificacoes,
  listarClientesSimples,
  listarContas,
  listarFormas,
  listarSocios,
} from "@/lib/financeiro";

export const metadata: Metadata = { title: "Financeiro" };

export default async function PaginaFinanceiro() {
  const [{ lancamentos, demo }, clientes, categorias, classificacoes, contas, formas, socios] = await Promise.all([
    carregarFinanceiro(),
    listarClientesSimples(),
    listarCategorias(),
    listarClassificacoes(),
    listarContas(),
    listarFormas(),
    listarSocios(),
  ]);

  return (
    <>
      <Topo
        titulo="Financeiro"
        descricao="Controle completo de receitas, despesas, histórico mensal e fluxo de caixa."
      />

      <div className="space-y-6 p-5 sm:p-8">
        {demo && <AvisoDemo />}
        <Lancamentos
          lancamentos={lancamentos}
          clientes={clientes}
          categorias={categorias}
          classificacoes={classificacoes}
          contas={contas}
          formas={formas}
          socios={socios}
        />
      </div>
    </>
  );
}
