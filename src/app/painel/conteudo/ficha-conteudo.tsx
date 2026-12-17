"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import {
  Check,
  CheckSquare,
  Copy,
  ExternalLink,
  FileText,
  Image as ImageIcon,
  MessageCircle,
  Plus,
  Save,
  Send,
  Sparkles,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import {
  CANAIS_CONTEUDO,
  ETAPAS_CONTEUDO,
  FORMATOS_CONTEUDO,
  OBJETIVOS_CONTEUDO,
  PILARES_CONTEUDO,
  TEMPLATES_ROTEIRO,
  urlAprovacaoConteudo,
  type Conteudo,
  type EtapaConteudo,
  type FormatoConteudo,
  type StatusAprovacao,
} from "@/lib/conteudo-dados";
import { ChipsComOutro, SelecaoComOutro } from "@/components/ui/selecao-com-outro";
import type { ClienteSimples, MembroEquipe } from "@/lib/conteudo";
import { enviarMidiaConteudo, excluirConteudo, salvarConteudo } from "./acoes";

type AbaFicha = "producao" | "legenda" | "midia" | "aprovacao";

function paraDatetimeLocal(iso: string | null): string {
  if (!iso) return "";
  return iso.slice(0, 16);
}

export function FichaConteudo({
  conteudo,
  clientes,
  equipe,
  aoFechar,
  aoAtualizar,
  aoExcluir,
}: {
  conteudo: Conteudo;
  clientes: ClienteSimples[];
  equipe: MembroEquipe[];
  aoFechar: () => void;
  aoAtualizar: (atualizado: Conteudo) => void;
  aoExcluir: (id: string) => void;
}) {
  const [aba, setAba] = useState<AbaFicha>("producao");
  const [salvando, iniciarSalvar] = useTransition();
  const [enviando, setEnviando] = useState<"capa" | "midia" | null>(null);
  const [novoItemCheck, setNovoItemCheck] = useState("");
  const [copiado, setCopiado] = useState(false);

  const [d, setD] = useState<Conteudo>(conteudo);

  function set<K extends keyof Conteudo>(campo: K, valor: Conteudo[K]) {
    setD((prev) => ({ ...prev, [campo]: valor }));
  }

  function aplicarTemplate(tplId: string) {
    const tpl = TEMPLATES_ROTEIRO.find((t) => t.id === tplId);
    if (!tpl) return;
    setD((prev) => ({
      ...prev,
      gancho: prev.gancho || tpl.gancho,
      roteiro: tpl.roteiro,
      cta: prev.cta || tpl.cta,
    }));
    toast.success(`Template "${tpl.nome}" aplicado!`);
  }

  function adicionarChecklist() {
    const texto = novoItemCheck.trim();
    if (!texto) return;
    set("checklist", [
      ...d.checklist,
      { id: `chk-${Date.now()}`, texto, feito: false },
    ]);
    setNovoItemCheck("");
  }

  async function subirArquivo(alvo: "capa" | "midia", arquivo: File | undefined) {
    if (!arquivo) return;
    setEnviando(alvo);
    try {
      const fd = new FormData();
      fd.append("arquivo", arquivo);
      if (d.cliente_id) fd.append("cliente_id", d.cliente_id);
      const res = await enviarMidiaConteudo(fd);
      if (!res.ok) {
        toast.error(res.erro);
        return;
      }
      if (alvo === "capa") {
        set("capa_url", res.url);
      } else {
        setD((prev) => ({
          ...prev,
          midia_url: res.url,
          midia_tipo: res.tipo,
          capa_url: prev.capa_url || (res.tipo === "imagem" ? res.url : prev.capa_url),
        }));
      }
      toast.success(alvo === "capa" ? "Capa enviada!" : "Mídia enviada!");
    } finally {
      setEnviando(null);
    }
  }

  function aoSalvar() {
    iniciarSalvar(async () => {
      const res = await salvarConteudo(d.id, {
        titulo: d.titulo,
        cliente_id: d.cliente_id,
        etapa: d.etapa,
        formato: d.formato,
        canais: d.canais,
        pilar: d.pilar,
        objetivo: d.objetivo,
        gancho: d.gancho,
        roteiro: d.roteiro,
        legenda: d.legenda,
        hashtags: d.hashtags,
        primeiro_comentario: d.primeiro_comentario,
        cta: d.cta,
        audio_referencia: d.audio_referencia,
        link_brutos: d.link_brutos,
        referencias: d.referencias,
        checklist: d.checklist,
        capa_url: d.capa_url,
        midia_url: d.midia_url,
        midia_tipo: d.midia_tipo,
        laminas: d.laminas,
        data_publicacao: d.data_publicacao,
        prazo_entrega: d.prazo_entrega,
        link_publicado: d.link_publicado,
        social_media_id: d.social_media_id,
        editor_id: d.editor_id,
        designer_id: d.designer_id,
        status_aprovacao: d.status_aprovacao,
      });

      if (!res.ok) {
        toast.error(res.erro ?? "Erro ao salvar.");
        return;
      }

      const cli = clientes.find((c) => c.id === d.cliente_id);
      const social = equipe.find((m) => m.id === d.social_media_id);
      const editor = equipe.find((m) => m.id === d.editor_id);
      const designer = equipe.find((m) => m.id === d.designer_id);

      aoAtualizar({
        ...d,
        cliente_nome: cli?.nome ?? null,
        social_media_nome: social?.nome ?? null,
        editor_nome: editor?.nome ?? null,
        designer_nome: designer?.nome ?? null,
      });
      toast.success("Conteúdo salvo!");
    });
  }

  function aoRemover() {
    if (!window.confirm(`Excluir o conteúdo "${d.titulo}"?`)) return;
    iniciarSalvar(async () => {
      const res = await excluirConteudo(d.id);
      if (!res.ok) {
        toast.error(res.erro ?? "Erro ao excluir.");
        return;
      }
      toast.success("Conteúdo excluído.");
      aoExcluir(d.id);
      aoFechar();
    });
  }

  function copiarLegenda() {
    const partes = [d.legenda, d.cta, d.hashtags].filter(Boolean).join("\n\n");
    if (!partes) return toast.error("Preencha a legenda antes de copiar.");
    void navigator.clipboard.writeText(partes);
    toast.success("Legenda + CTA + hashtags copiadas!");
  }

  const linkAprovacao = urlAprovacaoConteudo(d.token_aprovacao);
  const whatsappAprovacao = `https://wa.me/?text=${encodeURIComponent(
    `Olá! O conteúdo "${d.titulo}" está pronto para sua aprovação.\n\nAcesse para visualizar e aprovar em 1 clique:\n${linkAprovacao}`,
  )}`;

  const feitos = d.checklist.filter((c) => c.feito).length;

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-black/65 p-3 backdrop-blur-md sm:p-5"
      onClick={aoFechar}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="cartao-vidro flex h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl shadow-2xl"
      >
        {/* Cabeçalho */}
        <div className="flex items-start justify-between gap-3 border-b border-borda px-6 py-4">
          <div className="min-w-0 flex-1">
            <input
              value={d.titulo}
              onChange={(e) => set("titulo", e.target.value)}
              className="w-full bg-transparent font-display text-xl font-extrabold text-tinta outline-none focus:underline"
              placeholder="Título da peça de conteúdo..."
            />
            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-cinza">
              <span>{d.cliente_nome || "Sem cliente"}</span>
              <span>·</span>
              <span>
                Checklist {feitos}/{d.checklist.length}
              </span>
              {d.status_aprovacao === "aprovado" && (
                <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-600">
                  ✔ Aprovado pelo cliente
                </span>
              )}
              {d.status_aprovacao === "ajustes" && (
                <span className="rounded-full bg-red-500/15 px-2 py-0.5 text-[11px] font-semibold text-red-600">
                  ✎ Cliente pediu ajuste
                </span>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={aoFechar}
            className="rounded-lg p-1.5 text-cinza hover:bg-nevoa hover:text-tinta"
          >
            <X className="size-5" />
          </button>
        </div>

        {/* Abas da Ficha */}
        <div className="flex flex-wrap gap-1.5 border-b border-borda bg-concha/60 px-6 py-2.5">
          {(
            [
              { id: "producao", rotulo: "Roteiro & Pauta", icone: <FileText className="size-3.5" /> },
              { id: "legenda", rotulo: "Legenda & Data", icone: <Send className="size-3.5" /> },
              { id: "midia", rotulo: "Mídia & Checklist", icone: <ImageIcon className="size-3.5" /> },
              { id: "aprovacao", rotulo: "Aprovação", icone: <CheckSquare className="size-3.5" /> },
            ] as { id: AbaFicha; rotulo: string; icone: React.ReactNode }[]
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setAba(item.id)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-semibold transition-all ${
                aba === item.id
                  ? "bg-gradient-to-r from-mrg-500/25 to-mrg-500/10 text-acento-forte ring-1 ring-inset ring-mrg-400/35"
                  : "text-cinza hover:bg-nevoa hover:text-tinta"
              }`}
            >
              {item.icone}
              {item.rotulo}
            </button>
          ))}
        </div>

        {/* Corpo com scroll */}
        <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
          {aba === "producao" && (
            <div className="grid gap-6 lg:grid-cols-12">
              {/* Coluna principal (esquerda): Roteiro, Gancho, Templates e Links */}
              <div className="space-y-4 lg:col-span-7">
                <div>
                  <label className="block text-[11px] font-semibold text-cinza">
                    Gancho (Hook dos primeiros 3 segundos / Capa)
                  </label>
                  <input
                    value={d.gancho ?? ""}
                    onChange={(e) => set("gancho", e.target.value || null)}
                    placeholder="Frase forte que segura a atenção..."
                    className="mt-1 w-full rounded-xl border border-borda bg-superficie px-3.5 py-2.5 text-sm font-medium text-tinta"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-cinza">
                    Roteiro / Como fazer (cenas, falas, texto na tela, B-roll)
                  </label>
                  <textarea
                    rows={13}
                    value={d.roteiro ?? ""}
                    onChange={(e) => set("roteiro", e.target.value || null)}
                    placeholder="Descreva cenas, falas, enquadramento e instruções para gravação e edição..."
                    className="mt-1 w-full rounded-xl border border-borda bg-superficie px-3.5 py-2.5 text-sm leading-relaxed text-tinta"
                  />
                </div>

                {/* Templates de roteiro 1-clique */}
                <div className="rounded-xl border border-borda bg-superficie/70 p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-tinta">
                      <Sparkles className="size-3.5 text-amber-500" />
                      Templates de roteiro (1 clique)
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {TEMPLATES_ROTEIRO.map((t) => (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => aplicarTemplate(t.id)}
                          className="rounded-lg border border-borda bg-concha px-2.5 py-1 text-[11px] font-medium text-cinza hover:border-mrg-400/50 hover:text-tinta"
                        >
                          {t.nome}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-[11px] font-semibold text-cinza">
                      Áudio / Trend de referência
                    </label>
                    <input
                      value={d.audio_referencia ?? ""}
                      onChange={(e) => set("audio_referencia", e.target.value || null)}
                      placeholder="Link do áudio ou nome da trend"
                      className="mt-1 w-full rounded-xl border border-borda bg-superficie px-3 py-2 text-xs text-tinta"
                    />
                  </div>
                  <div>
                    <div className="flex items-center justify-between">
                      <label className="block text-[11px] font-semibold text-cinza">
                        Pasta de brutos (Google Drive)
                      </label>
                      {d.link_brutos && (
                        <a
                          href={d.link_brutos}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-acento-forte hover:underline"
                        >
                          Abrir
                          <ExternalLink className="size-3" />
                        </a>
                      )}
                    </div>
                    <input
                      value={d.link_brutos ?? ""}
                      onChange={(e) => set("link_brutos", e.target.value || null)}
                      placeholder="https://drive.google.com/..."
                      className="mt-1 w-full rounded-xl border border-borda bg-superficie px-3 py-2 text-xs text-tinta"
                    />
                  </div>
                </div>
              </div>

              {/* Coluna lateral (direita): Metadados, Canais, Pilar e Referências */}
              <div className="space-y-4 rounded-xl border border-borda/70 bg-concha/45 p-4 lg:col-span-5">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-[11px] font-semibold text-cinza">Cliente</label>
                    <select
                      value={d.cliente_id ?? ""}
                      onChange={(e) => set("cliente_id", e.target.value || null)}
                      className="mt-1 w-full rounded-lg border border-borda bg-superficie px-2.5 py-2 text-xs text-tinta"
                    >
                      <option value="">Sem cliente (MR Grow)</option>
                      {clientes.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.nome}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-cinza">
                      Etapa no Pipeline
                    </label>
                    <select
                      value={d.etapa}
                      onChange={(e) => set("etapa", e.target.value as EtapaConteudo)}
                      className="mt-1 w-full rounded-lg border border-borda bg-superficie px-2.5 py-2 text-xs text-tinta"
                    >
                      {ETAPAS_CONTEUDO.map((e) => (
                        <option key={e.id} value={e.id}>
                          {e.rotulo}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-cinza">Formato</label>
                  <SelecaoComOutro
                    chaveStorage="conteudo_formato"
                    valor={d.formato}
                    aoMudar={(v) => set("formato", v as FormatoConteudo)}
                    opcoes={FORMATOS_CONTEUDO.map((f) => ({ valor: f.id, rotulo: f.rotulo }))}
                    placeholderOutro="Ex.: Live, Podcast, UGC, VSL…"
                    rotuloAdicionar="+ Adicionar outro formato…"
                  />
                </div>

                {/* Onde postar (Canais) */}
                <div>
                  <label className="block text-[11px] font-semibold text-cinza">
                    Onde postar (canais de destino)
                  </label>
                  <ChipsComOutro
                    chaveStorage="conteudo_canais"
                    selecionados={d.canais}
                    aoMudar={(novos) => set("canais", novos)}
                    opcoes={CANAIS_CONTEUDO.map((c) => ({ valor: c.id, rotulo: c.rotulo }))}
                    placeholder="Novo canal…"
                  />
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-[11px] font-semibold text-cinza">
                      Pilar editorial
                    </label>
                    <SelecaoComOutro
                      chaveStorage="conteudo_pilar"
                      valor={d.pilar}
                      aoMudar={(v) => set("pilar", v)}
                      opcoes={PILARES_CONTEUDO.map((p) => ({ valor: p.id, rotulo: p.rotulo }))}
                      placeholderOutro="Ex.: Storytelling, Institucional…"
                      rotuloAdicionar="+ Adicionar outro pilar…"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-cinza">
                      Objetivo da peça
                    </label>
                    <SelecaoComOutro
                      chaveStorage="conteudo_objetivo"
                      valor={d.objetivo ?? ""}
                      aoMudar={(v) => set("objetivo", v || null)}
                      opcoes={[
                        { valor: "", rotulo: "Selecione um objetivo" },
                        ...OBJETIVOS_CONTEUDO.map((o) => ({ valor: o.id, rotulo: o.rotulo })),
                      ]}
                      placeholderOutro="Ex.: Leads qualificados, Retenção…"
                      rotuloAdicionar="+ Adicionar outro objetivo…"
                    />
                  </div>
                </div>

                {d.referencias.length > 0 && (
                  <div className="border-t border-borda/60 pt-3">
                    <span className="block text-[11px] font-semibold text-cinza">
                      Anexos & Referências ({d.referencias.length})
                    </span>
                    <ul className="mt-2 max-h-40 space-y-1.5 overflow-y-auto pr-1">
                      {d.referencias.map((ref, idx) => (
                        <li key={`${ref.url}-${idx}`}>
                          <a
                            href={ref.url}
                            target="_blank"
                            rel="noreferrer"
                            className="flex items-center justify-between gap-2 rounded-lg border border-borda/70 bg-superficie/70 px-2.5 py-1.5 text-[11px] text-grafite transition-colors hover:border-mrg-400/45 hover:text-acento-forte"
                          >
                            <span className="truncate">{ref.titulo || ref.url}</span>
                            <ExternalLink className="size-3 shrink-0" />
                          </a>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </div>
          )}

          {aba === "legenda" && (
            <>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-[11px] font-semibold text-cinza">
                    Data e hora da publicação
                  </label>
                  <input
                    type="datetime-local"
                    value={paraDatetimeLocal(d.data_publicacao)}
                    onChange={(e) =>
                      set(
                        "data_publicacao",
                        e.target.value ? new Date(e.target.value).toISOString() : null,
                      )
                    }
                    className="mt-1 w-full rounded-lg border border-borda bg-superficie px-3 py-2 text-xs text-tinta"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-cinza">
                    Prazo interno (edição/design)
                  </label>
                  <input
                    type="date"
                    value={d.prazo_entrega ?? ""}
                    onChange={(e) => set("prazo_entrega", e.target.value || null)}
                    className="mt-1 w-full rounded-lg border border-borda bg-superficie px-3 py-2 text-xs text-tinta"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label className="text-[11px] font-semibold text-cinza">
                    Copy / Legenda ({(d.legenda ?? "").length} caracteres)
                  </label>
                  <button
                    type="button"
                    onClick={copiarLegenda}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-acento-forte hover:underline"
                  >
                    <Copy className="size-3" />
                    Copiar legenda completa
                  </button>
                </div>
                <textarea
                  rows={7}
                  value={d.legenda ?? ""}
                  onChange={(e) => set("legenda", e.target.value || null)}
                  placeholder="Escreva a legenda final pronta para colar no Instagram/TikTok..."
                  className="mt-1 w-full rounded-lg border border-borda bg-superficie px-3 py-2 text-xs leading-relaxed text-tinta"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-cinza">CTA (Chamada para ação)</label>
                <input
                  value={d.cta ?? ""}
                  onChange={(e) => set("cta", e.target.value || null)}
                  placeholder="Ex.: Comente QUERO ou clique no link da bio!"
                  className="mt-1 w-full rounded-lg border border-borda bg-superficie px-3 py-2 text-xs text-tinta"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-[11px] font-semibold text-cinza">Hashtags</label>
                  <input
                    value={d.hashtags ?? ""}
                    onChange={(e) => set("hashtags", e.target.value || null)}
                    placeholder="#mrgrow #trafegopago #marketing"
                    className="mt-1 w-full rounded-lg border border-borda bg-superficie px-3 py-2 text-xs text-tinta"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-cinza">Link do post publicado</label>
                  <input
                    value={d.link_publicado ?? ""}
                    onChange={(e) => set("link_publicado", e.target.value || null)}
                    placeholder="https://www.instagram.com/reel/..."
                    className="mt-1 w-full rounded-lg border border-borda bg-superficie px-3 py-2 text-xs text-tinta"
                  />
                </div>
              </div>
            </>
          )}

          {aba === "midia" && (
            <>
              {/* Uploads de Capa e Arte/Vídeo */}
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="rounded-xl border border-borda bg-superficie p-4">
                  <span className="block text-xs font-bold text-tinta">Capa / Thumbnail (Grid do Feed)</span>
                  <div className="mt-3 flex items-center gap-3">
                    <div className="flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-borda bg-concha text-[10px] text-cinza">
                      {d.capa_url ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={d.capa_url} alt="" className="size-full object-cover" />
                      ) : (
                        "Sem capa"
                      )}
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-borda bg-concha px-3 py-1.5 text-xs font-semibold text-tinta hover:bg-nevoa">
                        <Upload className="size-3.5" />
                        {enviando === "capa" ? "Enviando..." : "Subir capa"}
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          className="hidden"
                          onChange={(e) => void subirArquivo("capa", e.target.files?.[0])}
                        />
                      </label>
                      {d.capa_url && (
                        <button
                          type="button"
                          onClick={() => set("capa_url", null)}
                          className="text-left text-[11px] text-cinza hover:text-red-500"
                        >
                          Remover
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                <div className="rounded-xl border border-borda bg-superficie p-4">
                  <span className="block text-xs font-bold text-tinta">Arte / Vídeo Final</span>
                  <div className="mt-3 flex flex-col gap-2">
                    <label className="inline-flex w-fit cursor-pointer items-center gap-1.5 rounded-lg border border-borda bg-concha px-3 py-1.5 text-xs font-semibold text-tinta hover:bg-nevoa">
                      <Upload className="size-3.5" />
                      {enviando === "midia" ? "Enviando..." : "Subir arte ou MP4"}
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp,video/mp4"
                        className="hidden"
                        onChange={(e) => void subirArquivo("midia", e.target.files?.[0])}
                      />
                    </label>
                    {d.midia_url && (
                      <p className="truncate text-[11px] text-emerald-600">
                        ✔ Arquivo anexado ({d.midia_tipo || "mídia"})
                      </p>
                    )}
                  </div>
                </div>
              </div>

              {/* Responsáveis por frente */}
              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="block text-[11px] font-semibold text-cinza">Social Media</label>
                  <select
                    value={d.social_media_id ?? ""}
                    onChange={(e) => set("social_media_id", e.target.value || null)}
                    className="mt-1 w-full rounded-lg border border-borda bg-superficie px-2.5 py-2 text-xs text-tinta"
                  >
                    <option value="">Não definido</option>
                    {equipe.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.nome}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-cinza">Editor de Vídeo</label>
                  <select
                    value={d.editor_id ?? ""}
                    onChange={(e) => set("editor_id", e.target.value || null)}
                    className="mt-1 w-full rounded-lg border border-borda bg-superficie px-2.5 py-2 text-xs text-tinta"
                  >
                    <option value="">Não definido</option>
                    {equipe.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.nome}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-cinza">Designer</label>
                  <select
                    value={d.designer_id ?? ""}
                    onChange={(e) => set("designer_id", e.target.value || null)}
                    className="mt-1 w-full rounded-lg border border-borda bg-superficie px-2.5 py-2 text-xs text-tinta"
                  >
                    <option value="">Não definido</option>
                    {equipe.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.nome}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Checklist de produção */}
              <div className="rounded-xl border border-borda bg-superficie p-4">
                <h4 className="text-xs font-bold text-tinta">
                  Checklist de produção ({feitos}/{d.checklist.length})
                </h4>
                <div className="mt-3 space-y-2">
                  {d.checklist.map((item) => (
                    <div key={item.id} className="flex items-center justify-between gap-2 text-xs">
                      <label className="flex flex-1 cursor-pointer items-center gap-2">
                        <input
                          type="checkbox"
                          checked={item.feito}
                          onChange={(e) =>
                            set(
                              "checklist",
                              d.checklist.map((x) =>
                                x.id === item.id ? { ...x, feito: e.target.checked } : x,
                              ),
                            )
                          }
                        />
                        <span className={item.feito ? "line-through text-cinza" : "text-tinta"}>
                          {item.texto}
                        </span>
                      </label>
                      <button
                        type="button"
                        onClick={() =>
                          set(
                            "checklist",
                            d.checklist.filter((x) => x.id !== item.id),
                          )
                        }
                        className="text-cinza hover:text-red-500"
                      >
                        <X className="size-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
                <div className="mt-3 flex gap-2">
                  <input
                    value={novoItemCheck}
                    onChange={(e) => setNovoItemCheck(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        adicionarChecklist();
                      }
                    }}
                    placeholder="Adicionar nova etapa ao checklist..."
                    className="flex-1 rounded-lg border border-borda bg-concha px-3 py-1.5 text-xs text-tinta"
                  />
                  <button
                    type="button"
                    onClick={adicionarChecklist}
                    className="inline-flex items-center gap-1 rounded-lg bg-tinta px-3 py-1.5 text-xs font-semibold text-concha"
                  >
                    <Plus className="size-3.5" />
                    Adicionar
                  </button>
                </div>
              </div>
            </>
          )}

          {aba === "aprovacao" && (
            <div className="space-y-4">
              <div className="rounded-xl border border-borda bg-superficie p-4">
                <h4 className="text-xs font-bold text-tinta">Link de aprovação em 1 clique (sem login)</h4>
                <p className="mt-1 text-xs text-cinza">
                  Envie este link para o cliente ver a prévia, aprovar (move automaticamente para{" "}
                  <strong>Agendado</strong>) ou pedir ajuste (move para <strong>Ajustes</strong>).
                </p>
                <div className="mt-3 flex items-center gap-2 rounded-lg border border-borda bg-concha px-3 py-2 text-xs">
                  <span className="flex-1 truncate font-mono text-cinza">{linkAprovacao}</span>
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard.writeText(linkAprovacao);
                      setCopiado(true);
                      toast.success("Link de aprovação copiado!");
                      setTimeout(() => setCopiado(false), 1800);
                    }}
                    className="text-tinta"
                  >
                    {copiado ? <Check className="size-4 text-emerald-500" /> : <Copy className="size-4" />}
                  </button>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  <a
                    href={whatsappAprovacao}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                  >
                    <MessageCircle className="size-3.5" />
                    Enviar no WhatsApp
                  </a>
                  <a
                    href={`/aprovar/${d.token_aprovacao}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-borda bg-concha px-3.5 py-2 text-xs font-semibold text-tinta hover:bg-nevoa"
                  >
                    <ExternalLink className="size-3.5" />
                    Abrir tela do cliente
                  </a>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-cinza">Status de aprovação</label>
                <select
                  value={d.status_aprovacao}
                  onChange={(e) => set("status_aprovacao", e.target.value as StatusAprovacao)}
                  className="mt-1 w-full rounded-lg border border-borda bg-superficie px-3 py-2 text-xs text-tinta"
                >
                  <option value="rascunho">Rascunho (interno)</option>
                  <option value="aguardando">Aguardando aprovação do cliente</option>
                  <option value="aprovado">Aprovado ✔</option>
                  <option value="ajustes">Ajustes solicitados</option>
                </select>
              </div>

              {d.feedback_cliente && (
                <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-xs">
                  <strong className="text-amber-700 dark:text-amber-300">
                    Feedback do cliente {d.aprovado_por_nome ? `(${d.aprovado_por_nome})` : ""}:
                  </strong>
                  <p className="mt-1 whitespace-pre-line text-tinta">{d.feedback_cliente}</p>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Rodapé fixo */}
        <div className="flex items-center justify-between border-t border-borda bg-superficie px-6 py-3.5">
          <button
            type="button"
            disabled={salvando}
            onClick={aoRemover}
            className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold text-cinza hover:bg-red-500/10 hover:text-red-500"
          >
            <Trash2 className="size-3.5" />
            Excluir
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={aoFechar}
              className="rounded-lg border border-borda px-4 py-2 text-xs font-semibold text-cinza hover:text-tinta"
            >
              Fechar
            </button>
            <button
              type="button"
              disabled={salvando}
              onClick={aoSalvar}
              className="inline-flex items-center gap-1.5 rounded-lg bg-tinta px-4 py-2 text-xs font-semibold text-concha transition-opacity hover:opacity-90 disabled:opacity-50"
            >
              <Save className="size-3.5" />
              {salvando ? "Salvando..." : "Salvar alterações"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
