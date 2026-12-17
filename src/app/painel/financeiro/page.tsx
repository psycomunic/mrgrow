import type { Metadata } from "next";
import Link from "next/link";
import { CalendarDays, CheckSquare } from "lucide-react";
import { Topo } from "../_componentes/topo";
import { Lancamentos } from "./lancamentos";
import { AvisoDemo } from "@/components/painel/aviso-demo";
import { carregarFinanceiro, listarCategorias, listarClientesSimples } from "@/lib/financeiro";
import { hoje } from "@/lib/tempo";

export const metadata: Metadata = { title: "Financeiro" };

const MESES_EXTENSO = [
  "Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho",
  "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro",
];

export default async function PaginaFinanceiro() {
  const [{ lancamentos, demo }, clientes, categorias] = await Promise.all([
    carregarFinanceiro(),
    listarClientesSimples(),
    listarCategorias(),
  ]);

  const dataHoje = hoje();
  const [anoStr, mesStr, diaStr] = dataHoje.split("-");
  const mesAnoAtual = `${MESES_EXTENSO[Number(mesStr) - 1] ?? mesStr} de ${anoStr}`;

  return (
    <>
      <Topo
        titulo="Financeiro"
        descricao="Receitas, despesas, cobranças e fluxo de caixa da agência."
      />

      <div className="space-y-6 p-5 sm:p-8">
        {demo && <AvisoDemo />}

        {/* Destaque do mês e ano atuais no topo (pedido da reunião) */}
        <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-borda bg-superficie px-5 py-3.5">
          <div className="flex items-center gap-3">
            <span className="flex size-10 items-center justify-center rounded-lg bg-mrg-500/15 text-acento-forte">
              <CalendarDays className="size-5" />
            </span>
            <div>
              <p className="text-[11px] font-semibold tracking-wider text-cinza uppercase">
                Competência atual
              </p>
              <h2 className="font-display text-lg font-extrabold tracking-tight text-tinta">
                {mesAnoAtual}
              </h2>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <span className="rounded-md border border-borda bg-concha px-3 py-1.5 text-xs font-medium text-cinza">
              Hoje: <strong className="text-tinta">{diaStr}/{mesStr}/{anoStr}</strong>
            </span>
            <Link
              href="/painel/recebimentos"
              className="inline-flex items-center gap-1.5 rounded-md border border-borda-forte bg-nevoa px-3 py-1.5 text-xs font-semibold text-tinta transition-colors hover:bg-nevoa-2"
            >
              <CheckSquare className="size-3.5 text-sucesso" />
              Grade de Recebimentos (✔ Pago)
            </Link>
          </div>
        </section>

        <Lancamentos lancamentos={lancamentos} clientes={clientes} categorias={categorias} />
      </div>
    </>
  );
}
