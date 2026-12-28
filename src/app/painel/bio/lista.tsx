"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  Check,
  Copy,
  ExternalLink,
  Eye,
  Link2,
  MousePointerClick,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
} from "lucide-react";
import {
  normalizarSlugBio,
  PRESETS_TEMA_BIO,
  urlPublicaBio,
  type PaginaBio,
  type PresetTemaBio,
} from "@/lib/bio-temas";
import { criarPaginaBio, excluirPaginaBio } from "./acoes";

type ClienteResumo = {
  id: string;
  nome: string;
  slug: string;
  instagram: string | null;
};

export function ListaBios({
  paginas,
  clientes,
}: {
  paginas: PaginaBio[];
  clientes: ClienteResumo[];
}) {
  const router = useRouter();
  const [pendente, iniciar] = useTransition();
  const [modalAberta, setModalAberta] = useState(false);
  const [copiadoId, setCopiadoId] = useState<string | null>(null);

  const [titulo, setTitulo] = useState("");
  const [slug, setSlug] = useState("");
  const [slugManual, setSlugManual] = useState(false);
  const [subtitulo, setSubtitulo] = useState("");
  const [clienteId, setClienteId] = useState("");
  const [preset, setPreset] = useState<PresetTemaBio>("estetica_nude");
  const [instagram, setInstagram] = useState("");
  const [whatsapp, setWhatsapp] = useState("");

  const totalViews = paginas.reduce((s, p) => s + p.visualizacoes_total, 0);
  const totalCliques = paginas.reduce((s, p) => s + p.cliques_total, 0);
  const ctr = totalViews > 0 ? ((totalCliques / totalViews) * 100).toFixed(1) : "0.0";
  const publicadas = paginas.filter((p) => p.publicada).length;

  function copiarUrl(p: PaginaBio) {
    const url = urlPublicaBio(p.slug);
    void navigator.clipboard.writeText(url);
    setCopiadoId(p.id);
    toast.success("Link copiado!");
    setTimeout(() => setCopiadoId(null), 1800);
  }

  function aoSelecionarCliente(id: string) {
    setClienteId(id);
    const cli = clientes.find((c) => c.id === id);
    if (!cli) return;
    if (!titulo) setTitulo(cli.nome);
    if (!slugManual) setSlug(normalizarSlugBio(cli.slug || cli.nome));
    if (cli.instagram && !instagram) {
      const ig = cli.instagram.startsWith("http")
        ? cli.instagram
        : `https://www.instagram.com/${cli.instagram.replace(/^@/, "")}/`;
      setInstagram(ig);
    }
  }

  function preencherModeloRayle() {
    setTitulo("Rayle Cunha");
    setSlug("rayle");
    setSlugManual(true);
    setSubtitulo("Micropigmentação • PMU & Beleza Natural");
    setPreset("estetica_nude");
    setInstagram("https://www.instagram.com/raylecunhapmu/");
    setModalAberta(true);
  }

  function aoCriar(e: React.FormEvent) {
    e.preventDefault();
    iniciar(async () => {
      const res = await criarPaginaBio({
        titulo,
        slug: slug || normalizarSlugBio(titulo),
        subtitulo: subtitulo || null,
        cliente_id: clienteId || null,
        preset,
        instagram: instagram || null,
        whatsapp: whatsapp || null,
        incluirLinksIniciais: true,
      });

      if (!res.ok) {
        toast.error(res.erro ?? "Erro ao criar página de bio.");
        return;
      }

      toast.success("Página de bio criada!");
      setModalAberta(false);
      if (res.id) {
        router.push(`/painel/bio/${res.id}`);
      } else {
        router.refresh();
      }
    });
  }

  function aoExcluir(p: PaginaBio) {
    if (!window.confirm(`Excluir a página de bio "${p.titulo}" (${p.slug})?`)) return;
    iniciar(async () => {
      const res = await excluirPaginaBio(p.id);
      if (!res.ok) {
        toast.error(res.erro ?? "Erro ao excluir.");
        return;
      }
      toast.success("Página removida.");
      router.refresh();
    });
  }

  return (
    <div className="space-y-6">
      {/* KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-borda bg-superficie p-4">
          <div className="flex items-center justify-between text-xs font-medium text-cinza">
            <span>Páginas criadas</span>
            <Link2 className="size-4 opacity-70" />
          </div>
          <p className="mt-2 font-display text-2xl font-bold text-tinta">{paginas.length}</p>
          <p className="mt-0.5 text-xs text-cinza">{publicadas} publicada(s) no ar</p>
        </div>

        <div className="rounded-xl border border-borda bg-superficie p-4">
          <div className="flex items-center justify-between text-xs font-medium text-cinza">
            <span>Visualizações</span>
            <Eye className="size-4 opacity-70" />
          </div>
          <p className="mt-2 font-display text-2xl font-bold text-tinta">
            {totalViews.toLocaleString("pt-BR")}
          </p>
          <p className="mt-0.5 text-xs text-cinza">Total acumulado</p>
        </div>

        <div className="rounded-xl border border-borda bg-superficie p-4">
          <div className="flex items-center justify-between text-xs font-medium text-cinza">
            <span>Cliques nos links</span>
            <MousePointerClick className="size-4 opacity-70" />
          </div>
          <p className="mt-2 font-display text-2xl font-bold text-tinta">
            {totalCliques.toLocaleString("pt-BR")}
          </p>
          <p className="mt-0.5 text-xs text-cinza">Conversão média: {ctr}% CTR</p>
        </div>

        <div className="flex flex-col justify-between rounded-xl border border-borda bg-superficie p-4">
          <span className="text-xs font-medium text-cinza">Ação rápida</span>
          <button
            type="button"
            onClick={() => setModalAberta(true)}
            className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-tinta px-4 py-2.5 text-sm font-semibold text-concha transition-opacity hover:opacity-90"
          >
            <Plus className="size-4" />
            Nova Página de Bio
          </button>
        </div>
      </div>

      {/* Lista vazia ou grid */}
      {paginas.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-borda bg-superficie/60 px-6 py-14 text-center">
          <div className="flex size-12 items-center justify-center rounded-2xl border border-borda bg-concha">
            <Sparkles className="size-5 text-tinta" />
          </div>
          <h2 className="mt-4 font-display text-lg font-bold text-tinta">
            Nenhuma página de bio criada ainda
          </h2>
          <p className="mt-1 max-w-md text-sm text-cinza">
            Crie a primeira página de bio dos clientes da MR Grow com preview ao vivo, Pixel do Meta
            e link curto em <span className="font-medium text-tinta">bio.mrgrowagencia.com.br</span>.
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={preencherModeloRayle}
              className="inline-flex items-center gap-2 rounded-lg bg-tinta px-4 py-2.5 text-sm font-semibold text-concha transition-opacity hover:opacity-90"
            >
              <Sparkles className="size-4" />
              Criar bio da Rayle (@raylecunhapmu)
            </button>
            <button
              type="button"
              onClick={() => setModalAberta(true)}
              className="inline-flex items-center gap-2 rounded-lg border border-borda bg-concha px-4 py-2.5 text-sm font-semibold text-tinta transition-colors hover:bg-superficie"
            >
              <Plus className="size-4" />
              Criar outra página
            </button>
          </div>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {paginas.map((p) => {
            const presetInfo = PRESETS_TEMA_BIO[p.tema.preset] ?? PRESETS_TEMA_BIO.estetica_nude;
            const url = urlPublicaBio(p.slug);
            return (
              <div
                key={p.id}
                className="flex flex-col justify-between rounded-2xl border border-borda bg-superficie p-5 transition-shadow hover:shadow-md"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div
                        className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 font-display text-sm font-bold"
                        style={{
                          borderColor: p.tema.cor_destaque,
                          backgroundColor: presetInfo.fundo,
                          color: p.tema.cor_destaque,
                        }}
                      >
                        {p.avatar_url ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={p.avatar_url} alt={p.titulo} className="size-full object-cover" />
                        ) : (
                          p.titulo.slice(0, 2).toUpperCase()
                        )}
                      </div>
                      <div className="min-w-0">
                        <h3 className="truncate font-display text-base font-bold text-tinta" data-dado>
                          {p.titulo}
                        </h3>
                        <p className="truncate text-xs text-cinza" data-dado>
                          {p.cliente_nome || p.subtitulo || presetInfo.nome}
                        </p>
                      </div>
                    </div>

                    <span
                      className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        p.publicada
                          ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                          : "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                      }`}
                    >
                      {p.publicada ? "No ar" : "Rascunho"}
                    </span>
                  </div>

                  {/* URL copiável */}
                  <div className="mt-4 flex items-center justify-between gap-2 rounded-lg border border-borda bg-concha px-3 py-2 text-xs">
                    <span className="truncate font-mono text-cinza">{url}</span>
                    <button
                      type="button"
                      onClick={() => copiarUrl(p)}
                      className="shrink-0 text-tinta transition-opacity hover:opacity-75"
                      title="Copiar link"
                    >
                      {copiadoId === p.id ? <Check className="size-3.5 text-emerald-500" /> : <Copy className="size-3.5" />}
                    </button>
                  </div>

                  {/* Métricas do card */}
                  <div className="mt-3 flex items-center gap-4 text-xs text-cinza">
                    <span className="inline-flex items-center gap-1">
                      <Eye className="size-3.5" />
                      {p.visualizacoes_total.toLocaleString("pt-BR")} visitas
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <MousePointerClick className="size-3.5" />
                      {p.cliques_total.toLocaleString("pt-BR")} cliques
                    </span>
                    <span>{p.links.length} link(s)</span>
                  </div>
                </div>

                {/* Ações */}
                <div className="mt-5 flex items-center gap-2 border-t border-borda pt-4">
                  <Link
                    href={`/painel/bio/${p.id}`}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-tinta px-3 py-2 text-xs font-semibold text-concha transition-opacity hover:opacity-90"
                  >
                    <Pencil className="size-3.5" />
                    Editar bio
                  </Link>
                  <a
                    href={`/bio/${p.slug}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-1 rounded-lg border border-borda bg-concha px-3 py-2 text-xs font-medium text-tinta transition-colors hover:bg-papel"
                    title="Abrir página pública"
                  >
                    <ExternalLink className="size-3.5" />
                    Abrir
                  </a>
                  <button
                    type="button"
                    disabled={pendente}
                    onClick={() => aoExcluir(p)}
                    className="inline-flex items-center justify-center rounded-lg border border-borda bg-concha p-2 text-cinza transition-colors hover:border-red-500/40 hover:text-red-500"
                    title="Excluir página"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal de criação */}
      {modalAberta && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-2xl border border-borda bg-concha p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-tinta">Nova Página de Bio</h2>
              <button
                type="button"
                onClick={() => setModalAberta(false)}
                className="text-sm text-cinza hover:text-tinta"
              >
                Fechar
              </button>
            </div>

            <form onSubmit={aoCriar} className="mt-4 space-y-4">
              {clientes.length > 0 && (
                <div>
                  <label className="block text-xs font-semibold text-cinza">
                    Vincular a um cliente (opcional)
                  </label>
                  <select data-dado
                    value={clienteId}
                    onChange={(e) => aoSelecionarCliente(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-borda bg-superficie px-3 py-2 text-sm text-tinta"
                  >
                    <option value="">Sem vínculo</option>
                    {clientes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nome}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-cinza">Nome na página *</label>
                  <input
                    required
                    value={titulo}
                    onChange={(e) => {
                      setTitulo(e.target.value);
                      if (!slugManual) setSlug(normalizarSlugBio(e.target.value));
                    }}
                    placeholder="Ex.: Rayle Cunha"
                    className="mt-1 w-full rounded-lg border border-borda bg-superficie px-3 py-2 text-sm text-tinta"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-cinza">Slug da URL *</label>
                  <input
                    required
                    value={slug}
                    onChange={(e) => {
                      setSlugManual(true);
                      setSlug(normalizarSlugBio(e.target.value));
                    }}
                    placeholder="rayle"
                    className="mt-1 w-full rounded-lg border border-borda bg-superficie px-3 py-2 font-mono text-sm text-tinta"
                  />
                  <p className="mt-1 text-[11px] text-cinza">
                    bio.mrgrowagencia.com.br/<strong data-dado>{slug || "cliente"}</strong>
                  </p>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-cinza">Subtítulo / Especialidade</label>
                <input
                  value={subtitulo}
                  onChange={(e) => setSubtitulo(e.target.value)}
                  placeholder="Ex.: Micropigmentação • PMU"
                  className="mt-1 w-full rounded-lg border border-borda bg-superficie px-3 py-2 text-sm text-tinta"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-cinza">Instagram</label>
                  <input
                    value={instagram}
                    onChange={(e) => setInstagram(e.target.value)}
                    placeholder="https://instagram.com/..."
                    className="mt-1 w-full rounded-lg border border-borda bg-superficie px-3 py-2 text-sm text-tinta"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-cinza">WhatsApp (número ou link)</label>
                  <input
                    value={whatsapp}
                    onChange={(e) => setWhatsapp(e.target.value)}
                    placeholder="21999999999"
                    className="mt-1 w-full rounded-lg border border-borda bg-superficie px-3 py-2 text-sm text-tinta"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-cinza">Tema visual inicial</label>
                <div className="mt-1.5 grid grid-cols-2 gap-2">
                  {Object.values(PRESETS_TEMA_BIO).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setPreset(t.id)}
                      className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-left text-xs transition-colors ${
                        preset === t.id
                          ? "border-tinta bg-superficie font-semibold text-tinta"
                          : "border-borda bg-concha text-cinza hover:text-tinta"
                      }`}
                    >
                      <span
                        className="size-4 shrink-0 rounded-full border border-black/10"
                        style={{ backgroundColor: t.corPadrao }}
                      />
                      <span className="truncate">{t.nome}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalAberta(false)}
                  className="rounded-lg border border-borda px-4 py-2 text-sm font-medium text-cinza hover:text-tinta"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={pendente}
                  className="rounded-lg bg-tinta px-4 py-2 text-sm font-semibold text-concha transition-opacity hover:opacity-90 disabled:opacity-50"
                >
                  {pendente ? "Criando..." : "Criar e abrir editor"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
