import type { Metadata } from "next";
import { Topo } from "../_componentes/topo";
import { AvisoDemo, AvisoFalha } from "@/components/painel/aviso-demo";
import { modoDemonstracao } from "@/lib/dados";
import { carregarPessoal } from "@/lib/pessoal-dados";
import { exigirPermissao } from "@/lib/sessao";
import { hoje } from "@/lib/tempo";
import { MinhasFinancas } from "./minhas-financas";

export const metadata: Metadata = { title: "Minhas finanças" };

export default async function PaginaMinhasFinancas() {
  const sessao = await exigirPermissao("pessoal");
  const dados = await carregarPessoal(sessao);

  return (
    <>
      <Topo titulo="Minhas finanças" descricao="Seus gastos pessoais. Só você vê esta área." />
      <div className="space-y-5 p-4 pb-28 sm:p-8 sm:pb-28">
        {modoDemonstracao() && <AvisoDemo />}
        {dados ? (
          <MinhasFinancas dados={dados} hoje={hoje()} />
        ) : (
          <AvisoFalha o_que="suas finanças" />
        )}
      </div>
    </>
  );
}
