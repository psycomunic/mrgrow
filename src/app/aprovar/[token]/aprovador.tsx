"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { CalendarDays, CheckCircle2, Edit3 } from "lucide-react";
import { CANAIS_CONTEUDO, type Conteudo } from "@/lib/conteudo-dados";
import { responderAprovacaoConteudo } from "./acoes";

export function AprovadorCliente({ conteudo }: { conteudo: Conteudo }) {
  const [pendente, iniciar] = useTransition();
  const [status, setStatus] = useState(conteudo.status_aprovacao);
  const [nome, setNome] = useState(conteudo.aprovado_por_nome ?? "");
  const [pedindoAjuste, setPedindoAjuste] = useState(false);
  const [feedback, setFeedback] = useState("");

  function enviar(decisao: "aprovado" | "ajustes") {
    iniciar(async () => {
      const res = await responderAprovacaoConteudo({
        token: conteudo.token_aprovacao,
        decisao,
        nome,
        feedback: decisao === "ajustes" ? feedback : undefined,
      });
      if (!res.ok) {
        toast.error(res.erro ?? "Não foi possível enviar.");
        return;
      }
      setStatus(decisao);
      setPedindoAjuste(false);
      toast.success(
        decisao === "aprovado"
          ? "Conteúdo aprovado! Nossa equipe já foi notificada."
          : "Solicitação de ajuste enviada para nossa equipe!",
      );
    });
  }

  const canaisTexto = conteudo.canais
    .map((id) => CANAIS_CONTEUDO.find((c) => c.id === id)?.rotulo ?? id)
    .join(" · ");

  return (
    <div className="min-h-dvh bg-[#070a12] px-4 py-10 text-slate-100">
      <div className="mx-auto max-w-lg space-y-6">
        <div className="text-center">
          <span className="rounded-full border border-white/15 bg-white/5 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-sky-300">
            Aprovação de Conteúdo · MR Grow
          </span>
          <h1 className="mt-3 font-display text-2xl font-extrabold text-white">
            {conteudo.titulo}
          </h1>
          <p className="mt-1 text-xs text-slate-400">
            {conteudo.cliente_nome ? `${conteudo.cliente_nome} · ` : ""}
            {canaisTexto}
          </p>
          {conteudo.data_publicacao && (
            <p className="mt-2 inline-flex items-center gap-1.5 text-xs text-slate-300">
              <CalendarDays className="size-3.5 text-sky-400" />
              Previsão de postagem:{" "}
              {new Date(conteudo.data_publicacao).toLocaleDateString("pt-BR")}
            </p>
          )}
        </div>

        {/* Prévia visual */}
        <div className="overflow-hidden rounded-2xl border border-white/10 bg-white/[0.04]">
          {(conteudo.capa_url || conteudo.midia_url) && (
            <div className="bg-black/40">
              {conteudo.midia_tipo === "video" && conteudo.midia_url ? (
                <video
                  src={conteudo.midia_url}
                  poster={conteudo.capa_url ?? undefined}
                  controls
                  className="mx-auto max-h-[460px] w-full object-contain"
                />
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={conteudo.capa_url || conteudo.midia_url!}
                  alt={conteudo.titulo}
                  className="mx-auto max-h-[460px] w-full object-contain"
                />
              )}
            </div>
          )}

          <div className="space-y-4 p-5 text-sm">
            {conteudo.gancho && (
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-sky-400">
                  Gancho / Chamada
                </span>
                <p className="mt-1 font-semibold text-white">{conteudo.gancho}</p>
              </div>
            )}

            {conteudo.roteiro && (
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Roteiro
                </span>
                <p className="mt-1 whitespace-pre-line text-xs leading-relaxed text-slate-300">
                  {conteudo.roteiro}
                </p>
              </div>
            )}

            {conteudo.legenda && (
              <div className="border-t border-white/10 pt-4">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Legenda
                </span>
                <p className="mt-1 whitespace-pre-line text-xs leading-relaxed text-slate-200">
                  {conteudo.legenda}
                </p>
                {conteudo.hashtags && (
                  <p className="mt-2 text-xs text-sky-300">{conteudo.hashtags}</p>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Bloco de decisão */}
        {status === "aprovado" ? (
          <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-5 text-center">
            <CheckCircle2 className="mx-auto size-8 text-emerald-400" />
            <h2 className="mt-2 font-display text-base font-bold text-emerald-300">
              Conteúdo aprovado!
            </h2>
            <p className="mt-1 text-xs text-slate-300">
              Nossa equipe já foi notificada e o post seguiu para agendamento.
            </p>
          </div>
        ) : (
          <div className="space-y-4 rounded-2xl border border-white/10 bg-white/[0.04] p-5">
            <div>
              <label className="block text-xs font-semibold text-slate-300">
                Seu nome (opcional)
              </label>
              <input
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                placeholder="Ex.: Rayle / Alex / Marcel"
                className="mt-1 w-full rounded-lg border border-white/15 bg-black/30 px-3 py-2 text-sm text-white"
              />
            </div>

            {pedindoAjuste ? (
              <div className="space-y-3">
                <textarea
                  rows={4}
                  value={feedback}
                  onChange={(e) => setFeedback(e.target.value)}
                  placeholder="Descreva exatamente o que gostaria de ajustar na arte, vídeo ou legenda..."
                  className="w-full rounded-lg border border-white/15 bg-black/30 px-3 py-2 text-sm text-white"
                />
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setPedindoAjuste(false)}
                    className="flex-1 rounded-xl border border-white/15 py-2.5 text-xs font-semibold text-slate-300"
                  >
                    Voltar
                  </button>
                  <button
                    type="button"
                    disabled={pendente}
                    onClick={() => enviar("ajustes")}
                    className="flex-1 rounded-xl bg-amber-500 py-2.5 text-xs font-bold text-black hover:bg-amber-400 disabled:opacity-50"
                  >
                    {pendente ? "Enviando..." : "Enviar pedido de ajuste"}
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid gap-2.5 sm:grid-cols-2">
                <button
                  type="button"
                  disabled={pendente}
                  onClick={() => enviar("aprovado")}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 py-3 text-xs font-bold uppercase tracking-wider text-black hover:bg-emerald-400 disabled:opacity-50"
                >
                  <CheckCircle2 className="size-4" />
                  Aprovar conteúdo
                </button>
                <button
                  type="button"
                  disabled={pendente}
                  onClick={() => setPedindoAjuste(true)}
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/20 bg-white/5 py-3 text-xs font-bold uppercase tracking-wider text-white hover:bg-white/10"
                >
                  <Edit3 className="size-4" />
                  Pedir ajuste
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
