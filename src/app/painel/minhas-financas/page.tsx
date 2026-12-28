import type { Metadata } from "next";
import { Topo } from "../_componentes/topo";
import { AvisoDemo, AvisoFalha } from "@/components/painel/aviso-demo";
import { modoDemonstracao } from "@/lib/dados";
import { carregarPessoal } from "@/lib/pessoal-dados";
import { exigirPermissao } from "@/lib/sessao";
import { hoje } from "@/lib/tempo";
import { estadoDaTrava } from "@/lib/pessoal-trava";
import { Trava, TrancaSozinha } from "./trava";
import { MinhasFinancas } from "./minhas-financas";

export const metadata: Metadata = { title: "Minhas finanças" };

export default async function PaginaMinhasFinancas() {
  const sessao = await exigirPermissao("pessoal");
  /* Trancada, os dados nem são lidos: nada deles chega ao navegador. */
  const estado = await estadoDaTrava();
  const dados = estado === "aberta" ? await carregarPessoal(sessao) : null;

  return (
    <>
      <Topo titulo="Minhas finanças" descricao="O que entra e o que sai. Área particular, com senha própria." />
      <div className="space-y-5 p-4 pb-28 sm:p-8 sm:pb-28">
        {modoDemonstracao() && <AvisoDemo />}
        {estado === "criar" || estado === "trancada" ? (
          <Trava key={estado} criar={estado === "criar"} />
        ) : dados ? (
          <>
            <TrancaSozinha />
            <MinhasFinancas dados={dados} hoje={hoje()} />
          </>
        ) : (
          <AvisoFalha o_que="suas finanças" />
        )}
      </div>
    </>
  );
}
