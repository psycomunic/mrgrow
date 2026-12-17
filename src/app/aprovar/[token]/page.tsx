import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { carregarConteudoPorToken } from "@/lib/conteudo";
import { AprovadorCliente } from "./aprovador";

export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ token: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { token } = await params;
  const { conteudo } = await carregarConteudoPorToken(token);
  if (!conteudo) return { title: "Aprovação não encontrada" };
  return {
    title: { absolute: `Aprovar · ${conteudo.titulo} · MR Grow` },
    robots: { index: false, follow: false },
  };
}

export default async function PaginaAprovarConteudo({ params }: Props) {
  const { token } = await params;
  const { conteudo } = await carregarConteudoPorToken(token);
  if (!conteudo) notFound();
  return <AprovadorCliente conteudo={conteudo} />;
}
