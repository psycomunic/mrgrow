"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  BarChart3,
  Check,
  Copy,
  ExternalLink,
  Eye,
  Globe,
  Link2,
  MousePointerClick,
  Palette,
  Plus,
  Save,
  Sparkles,
  Trash2,
  Upload,
  User,
} from "lucide-react";
import {
  ICONES_BIO,
  normalizarSlugBio,
  PRESETS_TEMA_BIO,
  urlPublicaBio,
  type EstiloBotaoBio,
  type LinkBio,
  type PaginaBio,
  type PresetTemaBio,
  type TipoLinkBio,
} from "@/lib/bio-temas";
import { PaginaBioPublica } from "@/components/bio/pagina-bio-publica";
import { enviarImagemBio, salvarPaginaBio } from "../acoes";

type Aba = "perfil" | "links" | "aparencia" | "rastreamento" | "metricas";

type ClienteResumo = {
  id: string;
  nome: string;
  slug: string;
  instagram: string | null;
};

export function EditorBio({
  inicial,
  clientes,
  ultimos30Dias,
}: {
  inicial: PaginaBio;
  clientes: ClienteResumo[];
  ultimos30Dias: { visualizacoes: number; cliques: number };
}) {
  const router = useRouter();
  const [salvando, iniciarSalvar] = useTransition();
  const [enviandoImg, setEnviandoImg] = useState<string | null>(null);
  const [aba, setAba] = useState<Aba>("perfil");
  const [copiado, setCopiado] = useState(false);

  const [rascunho, setRascunho] = useState<PaginaBio>(inicial);

  function atualizar<K extends keyof PaginaBio>(campo: K, valor: PaginaBio[K]) {
    setRascunho((prev) => ({ ...prev, [campo]: valor }));
  }

  function atualizarTema<K extends keyof PaginaBio["tema"]>(
    campo: K,
    valor: PaginaBio["tema"][K],
  ) {
    setRascunho((prev) => ({ ...prev, tema: { ...prev.tema, [campo]: valor } }));
  }

  function escolherPreset(preset: PresetTemaBio) {
    setRascunho((prev) => ({
      ...prev,
      tema: {
        ...prev.tema,
        preset,
        cor_destaque: PRESETS_TEMA_BIO[preset].corPadrao,
      },
    }));
  }

  function atualizarRede(chave: keyof PaginaBio["redes_sociais"], valor: string) {
    setRascunho((prev) => ({
      ...prev,
      redes_sociais: { ...prev.redes_sociais, [chave]: valor },
    }));
  }

  function adicionarLink(tipo: TipoLinkBio = "link") {
    const novo: LinkBio = {
      id: `novo-${crypto.randomUUID()}`,
      pagina_bio_id: rascunho.id,
      tipo,
      titulo:
        tipo === "whatsapp"
          ? "Agendar pelo WhatsApp"
          : tipo === "destaque"
            ? "Banner em destaque"
            : tipo === "mapa"
              ? "Horários & Localização"
              : tipo === "divisor"
                ? "CONHEÇA NOSSOS SERVIÇOS"
                : "Novo serviço / link",
      subtitulo: null,
      url: tipo === "divisor" ? null : tipo === "whatsapp" ? "https://wa.me/" : "https://",
      icone: tipo === "whatsapp" ? "whatsapp" : tipo === "mapa" ? "map-pin" : "link",
      imagem_url: null,
      destaque: tipo === "whatsapp",
      ativo: true,
      ordem: rascunho.links.length,
      cliques: 0,
    };
    setRascunho((prev) => ({ ...prev, links: [...prev.links, novo] }));
  }

  function editarLink(id: string, patch: Partial<LinkBio>) {
    setRascunho((prev) => ({
      ...prev,
      links: prev.links.map((l) => (l.id === id ? { ...l, ...patch } : l)),
    }));
  }

  function moverLink(indice: number, direcao: -1 | 1) {
    const destino = indice + direcao;
    if (destino < 0 || destino >= rascunho.links.length) return;
    setRascunho((prev) => {
      const lista = [...prev.links];
      const [item] = lista.splice(indice, 1);
      lista.splice(destino, 0, item);
      return { ...prev, links: lista.map((l, idx) => ({ ...l, ordem: idx })) };
    });
  }

  function removerLink(id: string) {
    setRascunho((prev) => ({
      ...prev,
      links: prev.links.filter((l) => l.id !== id).map((l, idx) => ({ ...l, ordem: idx })),
    }));
  }

  async function aoEnviarImagem(campo: "avatar" | "capa", arquivo: File | undefined) {
    if (!arquivo) return;
    setEnviandoImg(campo);
    try {
      const fd = new FormData();
      fd.append("arquivo", arquivo);
      if (rascunho.cliente_id) fd.append("cliente_id", rascunho.cliente_id);
      const res = await enviarImagemBio(fd);
      if (!res.ok) {
        toast.error(res.erro);
        return;
      }
      atualizar(campo === "avatar" ? "avatar_url" : "capa_url", res.url);
      toast.success(campo === "avatar" ? "Avatar atualizado!" : "Capa atualizada!");
    } finally {
      setEnviandoImg(null);
    }
  }

  async function aoEnviarImagemLink(linkId: string, arquivo: File | undefined) {
    if (!arquivo) return;
    setEnviandoImg(linkId);
    try {
      const fd = new FormData();
      fd.append("arquivo", arquivo);
      if (rascunho.cliente_id) fd.append("cliente_id", rascunho.cliente_id);
      const res = await enviarImagemBio(fd);
      if (!res.ok) {
        toast.error(res.erro);
        return;
      }
      editarLink(linkId, { imagem_url: res.url });
      toast.success("Imagem do banner atualizada!");
    } finally {
      setEnviandoImg(null);
    }
  }

  function aoSalvar(publicadaOverride?: boolean) {
    const publicadaFinal = publicadaOverride ?? rascunho.publicada;
    iniciarSalvar(async () => {
      const res = await salvarPaginaBio(rascunho.id, {
        slug: rascunho.slug,
        publicada: publicadaFinal,
        cliente_id: rascunho.cliente_id,
        titulo: rascunho.titulo,
        subtitulo: rascunho.subtitulo,
        bio: rascunho.bio,
        avatar_url: rascunho.avatar_url,
        capa_url: rascunho.capa_url,
        tema: rascunho.tema,
        redes_sociais: rascunho.redes_sociais,
        rastreamento: rascunho.rastreamento,
        seo: rascunho.seo,
        links: rascunho.links.map(({ id, tipo, titulo, subtitulo, url, icone, imagem_url, destaque, ativo, ordem }) => ({
          id,
          tipo,
          titulo,
          subtitulo,
          url,
          icone,
          imagem_url,
          destaque,
          ativo,
          ordem,
        })),
      });

      if (!res.ok) {
        toast.error(res.erro ?? "Não foi possível salvar.");
        return;
      }

      if (publicadaOverride !== undefined) {
        atualizar("publicada", publicadaFinal);
      }
      toast.success(publicadaFinal ? "Alterações salvas e publicadas!" : "Rascunho salvo!");
      router.refresh();
    });
  }

  function copiarLink() {
    void navigator.clipboard.writeText(urlPublicaBio(rascunho.slug));
    setCopiado(true);
    toast.success("Link copiado!");
    setTimeout(() => setCopiado(false), 1800);
  }

  const urlPublica = urlPublicaBio(rascunho.slug);
  const ctr30 =
    ultimos30Dias.visualizacoes > 0
      ? ((ultimos30Dias.cliques / ultimos30Dias.visualizacoes) * 100).toFixed(1)
      : "0.0";

  const ABAS: { id: Aba; rotulo: string; icone: React.ReactNode }[] = [
    { id: "perfil", rotulo: "Perfil", icone: <User className="size-4" /> },
    { id: "links", rotulo: `Links (${rascunho.links.length})`, icone: <Link2 className="size-4" /> },
    { id: "aparencia", rotulo: "Aparência", icone: <Palette className="size-4" /> },
    { id: "rastreamento", rotulo: "Pixel & SEO", icone: <Globe className="size-4" /> },
    { id: "metricas", rotulo: "Métricas", icone: <BarChart3 className="size-4" /> },
  ];

  return (
    <div className="space-y-6">
      {/* Barra superior de ações */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-borda bg-superficie p-4">
        <div className="flex flex-wrap items-center gap-3">
          <Link
            href="/painel/bio"
            className="inline-flex items-center gap-1.5 rounded-lg border border-borda bg-concha px-3 py-1.5 text-xs font-medium text-tinta hover:bg-papel"
          >
            <ArrowLeft className="size-3.5" />
            Voltar
          </Link>

          <button
            type="button"
            onClick={copiarLink}
            className="inline-flex items-center gap-2 rounded-lg border border-borda bg-concha px-3 py-1.5 font-mono text-xs text-cinza hover:text-tinta"
          >
            <span data-dado className="max-w-[240px] truncate">{urlPublica}</span>
            {copiado ? <Check className="size-3.5 text-emerald-500" /> : <Copy className="size-3.5" />}
          </button>

          <a
            href={`/bio/${rascunho.slug}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-xs font-medium text-cinza hover:text-tinta"
          >
            <ExternalLink className="size-3.5" />
            Abrir preview
          </a>
        </div>

        <div className="flex items-center gap-2.5">
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-borda bg-concha px-3 py-1.5 text-xs font-semibold text-tinta">
            <input
              type="checkbox"
              checked={rascunho.publicada}
              onChange={(e) => atualizar("publicada", e.target.checked)}
              className="size-3.5 accent-emerald-600"
            />
            {rascunho.publicada ? "Publicada no ar" : "Rascunho"}
          </label>

          <button
            type="button"
            disabled={salvando}
            onClick={() => aoSalvar()}
            className="inline-flex items-center gap-2 rounded-lg bg-tinta px-4 py-2 text-xs font-semibold text-concha transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            <Save className="size-3.5" />
            {salvando ? "Salvando..." : "Salvar alterações"}
          </button>
        </div>
      </div>

      {/* Grid principal: Editor à esquerda + Preview Mobile à direita */}
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_390px]">
        {/* Coluna do editor */}
        <div className="space-y-4">
          {/* Abas */}
          <div className="flex flex-wrap gap-1.5 rounded-xl border border-borda bg-superficie p-1.5">
            {ABAS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setAba(item.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
                  aba === item.id
                    ? "bg-tinta text-concha"
                    : "text-cinza hover:bg-concha hover:text-tinta"
                }`}
              >
                {item.icone}
                {item.rotulo}
              </button>
            ))}
          </div>

          {/* Conteúdo da aba */}
          <div className="rounded-2xl border border-borda bg-superficie p-5">
            {aba === "perfil" && (
              <div className="space-y-5">
                {/* Uploads de avatar e capa */}
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="rounded-xl border border-borda bg-concha p-4">
                    <span className="block text-xs font-semibold text-tinta">Foto de perfil (Avatar)</span>
                    <div className="mt-3 flex items-center gap-3">
                      <div className="flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-full border border-borda bg-superficie text-xs font-bold text-cinza">
                        {rascunho.avatar_url ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={rascunho.avatar_url} alt="" className="size-full object-cover" />
                        ) : (
                          "Foto"
                        )}
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-borda bg-superficie px-3 py-1.5 text-xs font-semibold text-tinta hover:bg-papel">
                          <Upload className="size-3.5" />
                          {enviandoImg === "avatar" ? "Enviando..." : "Subir foto"}
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp"
                            className="hidden"
                            onChange={(e) => void aoEnviarImagem("avatar", e.target.files?.[0])}
                          />
                        </label>
                        {rascunho.avatar_url && (
                          <button
                            type="button"
                            onClick={() => atualizar("avatar_url", null)}
                            className="text-xs text-cinza hover:text-red-500"
                          >
                            Remover
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="rounded-xl border border-borda bg-concha p-4">
                    <span className="block text-xs font-semibold text-tinta">Imagem de capa (opcional)</span>
                    <div className="mt-3 flex items-center gap-3">
                      <div className="flex h-14 w-24 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-borda bg-superficie text-[11px] text-cinza">
                        {rascunho.capa_url ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={rascunho.capa_url} alt="" className="size-full object-cover" />
                        ) : (
                          "Sem capa"
                        )}
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-borda bg-superficie px-3 py-1.5 text-xs font-semibold text-tinta hover:bg-papel">
                          <Upload className="size-3.5" />
                          {enviandoImg === "capa" ? "Enviando..." : "Subir capa"}
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp"
                            className="hidden"
                            onChange={(e) => void aoEnviarImagem("capa", e.target.files?.[0])}
                          />
                        </label>
                        {rascunho.capa_url && (
                          <button
                            type="button"
                            onClick={() => atualizar("capa_url", null)}
                            className="text-xs text-cinza hover:text-red-500"
                          >
                            Remover
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-semibold text-cinza">Nome exibido *</label>
                    <input
                      value={rascunho.titulo}
                      onChange={(e) => atualizar("titulo", e.target.value)}
                      className="mt-1 w-full rounded-lg border border-borda bg-concha px-3 py-2 text-sm text-tinta"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-cinza">Slug (URL) *</label>
                    <input
                      value={rascunho.slug}
                      onChange={(e) => atualizar("slug", normalizarSlugBio(e.target.value))}
                      className="mt-1 w-full rounded-lg border border-borda bg-concha px-3 py-2 font-mono text-sm text-tinta"
                    />
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-semibold text-cinza">Subtítulo / Especialidade</label>
                    <input
                      value={rascunho.subtitulo ?? ""}
                      onChange={(e) => atualizar("subtitulo", e.target.value || null)}
                      placeholder="Ex.: Micropigmentação • PMU"
                      className="mt-1 w-full rounded-lg border border-borda bg-concha px-3 py-2 text-sm text-tinta"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-cinza">Cliente vinculado</label>
                    <select data-dado
                      value={rascunho.cliente_id ?? ""}
                      onChange={(e) => atualizar("cliente_id", e.target.value || null)}
                      className="mt-1 w-full rounded-lg border border-borda bg-concha px-3 py-2 text-sm text-tinta"
                    >
                      <option value="">Sem vínculo</option>
                      {clientes.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.nome}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-cinza">Texto da bio</label>
                  <textarea
                    rows={3}
                    value={rascunho.bio ?? ""}
                    onChange={(e) => atualizar("bio", e.target.value || null)}
                    placeholder="Apresentação curta do cliente..."
                    className="mt-1 w-full rounded-lg border border-borda bg-concha px-3 py-2 text-sm text-tinta"
                  />
                </div>

                {/* Atalhos sociais */}
                <div className="border-t border-borda pt-4">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-cinza">
                    Ícones sociais no topo
                  </h3>
                  <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="block text-[11px] font-medium text-cinza">Instagram (URL)</label>
                      <input
                        value={rascunho.redes_sociais.instagram ?? ""}
                        onChange={(e) => atualizarRede("instagram", e.target.value)}
                        placeholder="https://www.instagram.com/..."
                        className="mt-1 w-full rounded-lg border border-borda bg-concha px-3 py-1.5 text-xs text-tinta"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-cinza">WhatsApp (DDD + número ou link)</label>
                      <input
                        value={rascunho.redes_sociais.whatsapp ?? ""}
                        onChange={(e) => atualizarRede("whatsapp", e.target.value)}
                        placeholder="21999999999"
                        className="mt-1 w-full rounded-lg border border-borda bg-concha px-3 py-1.5 text-xs text-tinta"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-cinza">Google Maps (URL)</label>
                      <input
                        value={rascunho.redes_sociais.maps ?? ""}
                        onChange={(e) => atualizarRede("maps", e.target.value)}
                        placeholder="https://maps.google.com/..."
                        className="mt-1 w-full rounded-lg border border-borda bg-concha px-3 py-1.5 text-xs text-tinta"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-cinza">Site</label>
                      <input
                        value={rascunho.redes_sociais.site ?? ""}
                        onChange={(e) => atualizarRede("site", e.target.value)}
                        placeholder="https://..."
                        className="mt-1 w-full rounded-lg border border-borda bg-concha px-3 py-1.5 text-xs text-tinta"
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}

            {aba === "links" && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => adicionarLink("destaque")}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-tinta px-3 py-1.5 text-xs font-semibold text-concha"
                  >
                    <Plus className="size-3.5" />
                    Banner destaque
                  </button>
                  <button
                    type="button"
                    onClick={() => adicionarLink("whatsapp")}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-borda bg-concha px-3 py-1.5 text-xs font-semibold text-tinta hover:bg-papel"
                  >
                    <Plus className="size-3.5" />
                    Card / WhatsApp
                  </button>
                  <button
                    type="button"
                    onClick={() => adicionarLink("link")}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-borda bg-concha px-3 py-1.5 text-xs font-semibold text-tinta hover:bg-papel"
                  >
                    <Plus className="size-3.5" />
                    Link normal
                  </button>
                  <button
                    type="button"
                    onClick={() => adicionarLink("mapa")}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-borda bg-concha px-3 py-1.5 text-xs font-semibold text-tinta hover:bg-papel"
                  >
                    <Plus className="size-3.5" />
                    Localização
                  </button>
                  <button
                    type="button"
                    onClick={() => adicionarLink("divisor")}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-borda bg-concha px-3 py-1.5 text-xs font-semibold text-cinza hover:text-tinta"
                  >
                    <Plus className="size-3.5" />
                    Divisor de seção
                  </button>
                </div>

                {rascunho.links.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-borda py-8 text-center text-sm text-cinza">
                    Nenhum link ainda. Use os botões acima para adicionar.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {rascunho.links.map((link, idx) => (
                      <div
                        key={link.id}
                        className={`rounded-xl border p-4 ${
                          link.ativo
                            ? "border-borda bg-concha"
                            : "border-borda/60 bg-concha/40 opacity-65"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="rounded bg-superficie px-2 py-0.5 text-[10px] font-bold uppercase text-cinza">
                              {link.tipo}
                            </span>
                            {link.cliques > 0 && (
                              <span className="text-[11px] text-cinza">
                                {link.cliques} clique(s)
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => moverLink(idx, -1)}
                              className="rounded p-1 text-cinza hover:bg-superficie hover:text-tinta disabled:opacity-30"
                              title="Subir"
                            >
                              <ArrowUp className="size-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === rascunho.links.length - 1}
                              onClick={() => moverLink(idx, 1)}
                              className="rounded p-1 text-cinza hover:bg-superficie hover:text-tinta disabled:opacity-30"
                              title="Descer"
                            >
                              <ArrowDown className="size-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => removerLink(link.id)}
                              className="rounded p-1 text-cinza hover:bg-superficie hover:text-red-500"
                              title="Remover"
                            >
                              <Trash2 className="size-3.5" />
                            </button>
                          </div>
                        </div>

                        <div className="mt-3 grid gap-3 sm:grid-cols-2">
                          <div>
                            <label className="block text-[11px] font-medium text-cinza">
                              {link.tipo === "divisor" ? "Título da seção" : "Título do botão"}
                            </label>
                            <input
                              value={link.titulo}
                              onChange={(e) => editarLink(link.id, { titulo: e.target.value })}
                              className="mt-1 w-full rounded-lg border border-borda bg-superficie px-2.5 py-1.5 text-xs text-tinta"
                            />
                          </div>

                          {link.tipo !== "divisor" && (
                            <div>
                              <label className="block text-[11px] font-medium text-cinza">
                                Subtítulo (opcional)
                              </label>
                              <input
                                value={link.subtitulo ?? ""}
                                onChange={(e) =>
                                  editarLink(link.id, { subtitulo: e.target.value || null })
                                }
                                placeholder="Descrição curta abaixo do título"
                                className="mt-1 w-full rounded-lg border border-borda bg-superficie px-2.5 py-1.5 text-xs text-tinta"
                              />
                            </div>
                          )}
                        </div>

                        {link.tipo !== "divisor" && (
                          <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_140px]">
                            <div>
                              <label className="block text-[11px] font-medium text-cinza">
                                {link.tipo === "whatsapp"
                                  ? "WhatsApp (DDD + número ou link wa.me)"
                                  : "URL de destino"}
                              </label>
                              <input
                                value={link.url ?? ""}
                                onChange={(e) => editarLink(link.id, { url: e.target.value })}
                                placeholder={
                                  link.tipo === "whatsapp"
                                    ? "21999999999 ou https://wa.me/..."
                                    : "https://..."
                                }
                                className="mt-1 w-full rounded-lg border border-borda bg-superficie px-2.5 py-1.5 text-xs text-tinta"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-medium text-cinza">Ícone</label>
                              <select
                                value={link.icone ?? "link"}
                                onChange={(e) => editarLink(link.id, { icone: e.target.value })}
                                className="mt-1 w-full rounded-lg border border-borda bg-superficie px-2 py-1.5 text-xs text-tinta"
                              >
                                {ICONES_BIO.map((ic) => (
                                  <option key={ic.id} value={ic.id}>
                                    {ic.rotulo}
                                  </option>
                                ))}
                              </select>
                            </div>
                          </div>
                        )}

                        {link.tipo !== "divisor" && link.tipo !== "mapa" && (
                          <div className="mt-3 flex flex-wrap items-center gap-3 rounded-lg border border-borda/80 bg-superficie px-3 py-2">
                            <div className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-borda bg-concha text-[10px] text-cinza">
                              {link.imagem_url ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img src={link.imagem_url} alt="" className="size-full object-cover" />
                              ) : (
                                "Sem foto"
                              )}
                            </div>
                            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-borda bg-concha px-2.5 py-1 text-[11px] font-semibold text-tinta hover:bg-papel">
                              <Upload className="size-3" />
                              {enviandoImg === link.id ? "Enviando..." : "Subir imagem do banner"}
                              <input
                                type="file"
                                accept="image/png,image/jpeg,image/webp"
                                className="hidden"
                                onChange={(e) => void aoEnviarImagemLink(link.id, e.target.files?.[0])}
                              />
                            </label>
                            {link.imagem_url && (
                              <button
                                type="button"
                                onClick={() => editarLink(link.id, { imagem_url: null })}
                                className="text-[11px] text-cinza hover:text-red-500"
                              >
                                Remover imagem
                              </button>
                            )}
                          </div>
                        )}

                        <div className="mt-3 flex flex-wrap items-center gap-4 text-xs">
                          <label className="inline-flex cursor-pointer items-center gap-1.5 text-tinta">
                            <input
                              type="checkbox"
                              checked={link.ativo}
                              onChange={(e) => editarLink(link.id, { ativo: e.target.checked })}
                            />
                            Visível
                          </label>
                          {link.tipo !== "divisor" && (
                            <label className="inline-flex cursor-pointer items-center gap-1.5 text-tinta">
                              <input
                                type="checkbox"
                                checked={link.destaque}
                                onChange={(e) => editarLink(link.id, { destaque: e.target.checked })}
                              />
                              <Sparkles className="size-3 text-amber-500" />
                              Botão em destaque (CTA principal)
                            </label>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {aba === "aparencia" && (
              <div className="space-y-5">
                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-cinza">
                    Preset visual
                  </h3>
                  <div className="mt-2.5 grid gap-3 sm:grid-cols-2">
                    {Object.values(PRESETS_TEMA_BIO).map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => escolherPreset(p.id)}
                        className={`rounded-xl border p-3.5 text-left transition-all ${
                          rascunho.tema.preset === p.id
                            ? "border-tinta ring-1 ring-tinta"
                            : "border-borda hover:border-cinza"
                        }`}
                      >
                        <div className="flex items-center gap-2.5">
                          <span
                            className="size-6 shrink-0 rounded-full border border-black/15"
                            style={{ backgroundColor: p.fundo }}
                          />
                          <span
                            className="size-4 shrink-0 rounded-full"
                            style={{ backgroundColor: p.corPadrao }}
                          />
                          <span className="text-sm font-bold text-tinta">{p.nome}</span>
                        </div>
                        <p className="mt-1.5 text-xs text-cinza">{p.descricao}</p>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-semibold text-cinza">Cor de destaque</label>
                    <div className="mt-1.5 flex items-center gap-2">
                      <input
                        type="color"
                        value={rascunho.tema.cor_destaque}
                        onChange={(e) => atualizarTema("cor_destaque", e.target.value)}
                        className="h-9 w-12 cursor-pointer rounded border border-borda bg-concha p-0.5"
                      />
                      <input
                        value={rascunho.tema.cor_destaque}
                        onChange={(e) => atualizarTema("cor_destaque", e.target.value)}
                        className="w-full rounded-lg border border-borda bg-concha px-3 py-2 font-mono text-xs text-tinta"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-cinza">Formato dos botões</label>
                    <div className="mt-1.5 grid grid-cols-3 gap-1.5">
                      {(["arredondado", "pilula", "contorno"] as EstiloBotaoBio[]).map((est) => (
                        <button
                          key={est}
                          type="button"
                          onClick={() => atualizarTema("estilo_botao", est)}
                          className={`rounded-lg border px-2 py-2 text-xs font-semibold capitalize ${
                            rascunho.tema.estilo_botao === est
                              ? "border-tinta bg-tinta text-concha"
                              : "border-borda bg-concha text-cinza hover:text-tinta"
                          }`}
                        >
                          {est}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-tinta">
                  <input
                    type="checkbox"
                    checked={rascunho.tema.mostrar_marca_agencia}
                    onChange={(e) => atualizarTema("mostrar_marca_agencia", e.target.checked)}
                  />
                  Exibir selo discreto &quot;Feito por MR Grow&quot; no rodapé
                </label>
              </div>
            )}

            {aba === "rastreamento" && (
              <div className="space-y-4">
                <p className="text-xs text-cinza">
                  Configure o Pixel do Meta ou Google Analytics 4 do próprio cliente para rastrear
                  visitas e cliques no WhatsApp (evento <code className="rounded bg-concha px-1">Contact</code>).
                </p>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-semibold text-cinza">Meta Pixel ID</label>
                    <input
                      value={rascunho.rastreamento.meta_pixel_id ?? ""}
                      onChange={(e) =>
                        atualizar("rastreamento", {
                          ...rascunho.rastreamento,
                          meta_pixel_id: e.target.value.replace(/\D/g, ""),
                        })
                      }
                      placeholder="Ex.: 123456789012345"
                      className="mt-1 w-full rounded-lg border border-borda bg-concha px-3 py-2 font-mono text-sm text-tinta"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-cinza">Google Analytics 4 (ID)</label>
                    <input
                      value={rascunho.rastreamento.ga4_id ?? ""}
                      onChange={(e) =>
                        atualizar("rastreamento", {
                          ...rascunho.rastreamento,
                          ga4_id: e.target.value.trim(),
                        })
                      }
                      placeholder="Ex.: G-XXXXXXXXXX"
                      className="mt-1 w-full rounded-lg border border-borda bg-concha px-3 py-2 font-mono text-sm text-tinta"
                    />
                  </div>
                </div>

                <div className="border-t border-borda pt-4">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-cinza">
                    SEO e Compartilhamento (WhatsApp / Instagram)
                  </h3>
                  <div className="mt-3 space-y-3">
                    <div>
                      <label className="block text-xs font-semibold text-cinza">Título da aba / link</label>
                      <input
                        value={rascunho.seo.titulo ?? ""}
                        onChange={(e) =>
                          atualizar("seo", { ...rascunho.seo, titulo: e.target.value })
                        }
                        placeholder={`${rascunho.titulo} · Links oficiais`}
                        className="mt-1 w-full rounded-lg border border-borda bg-concha px-3 py-2 text-sm text-tinta"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-cinza">Descrição</label>
                      <textarea
                        rows={2}
                        value={rascunho.seo.descricao ?? ""}
                        onChange={(e) =>
                          atualizar("seo", { ...rascunho.seo, descricao: e.target.value })
                        }
                        placeholder="Texto exibido ao compartilhar o link no WhatsApp."
                        className="mt-1 w-full rounded-lg border border-borda bg-concha px-3 py-2 text-sm text-tinta"
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}

            {aba === "metricas" && (
              <div className="space-y-5">
                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="rounded-xl border border-borda bg-concha p-4">
                    <span className="flex items-center gap-1.5 text-xs text-cinza">
                      <Eye className="size-3.5" /> Visitas (30 dias)
                    </span>
                    <p className="mt-1.5 font-display text-2xl font-bold text-tinta">
                      {ultimos30Dias.visualizacoes.toLocaleString("pt-BR")}
                    </p>
                    <p className="text-[11px] text-cinza">
                      Total: {rascunho.visualizacoes_total.toLocaleString("pt-BR")}
                    </p>
                  </div>
                  <div className="rounded-xl border border-borda bg-concha p-4">
                    <span className="flex items-center gap-1.5 text-xs text-cinza">
                      <MousePointerClick className="size-3.5" /> Cliques (30 dias)
                    </span>
                    <p className="mt-1.5 font-display text-2xl font-bold text-tinta">
                      {ultimos30Dias.cliques.toLocaleString("pt-BR")}
                    </p>
                    <p className="text-[11px] text-cinza">
                      Total: {rascunho.cliques_total.toLocaleString("pt-BR")}
                    </p>
                  </div>
                  <div className="rounded-xl border border-borda bg-concha p-4">
                    <span className="text-xs text-cinza">Taxa de clique (CTR)</span>
                    <p className="mt-1.5 font-display text-2xl font-bold text-tinta">{ctr30}%</p>
                    <p className="text-[11px] text-cinza">Últimos 30 dias</p>
                  </div>
                </div>

                <div>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-cinza">
                    Desempenho por botão
                  </h3>
                  <div className="mt-2.5 divide-y divide-borda rounded-xl border border-borda bg-concha">
                    {rascunho.links
                      .filter((l) => l.tipo !== "divisor")
                      .map((l) => (
                        <div key={l.id} className="flex items-center justify-between px-4 py-2.5 text-xs">
                          <span className="truncate font-medium text-tinta">{l.titulo}</span>
                          <span className="shrink-0 font-mono font-semibold text-cinza">
                            {l.cliques.toLocaleString("pt-BR")} clique(s)
                          </span>
                        </div>
                      ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Coluna do Preview Mobile */}
        <div className="xl:sticky xl:top-24 xl:self-start">
          <div className="mx-auto w-full max-w-[360px] rounded-[2.6rem] border-[8px] border-neutral-900 bg-neutral-950 p-1.5 shadow-2xl">
            {/* Notch superior */}
            <div className="mx-auto mb-1.5 mt-1 h-4 w-24 rounded-full bg-neutral-900" />
            <div className="h-[640px] overflow-hidden rounded-[2rem]">
              <div data-dado="bloco" className="h-full">
                <PaginaBioPublica pagina={rascunho} modoPreview />
              </div>
            </div>
          </div>
          <p className="mt-2.5 text-center text-xs text-cinza">
            Pré-visualização em tempo real · clique em <strong>Salvar alterações</strong> para publicar
          </p>
        </div>
      </div>
    </div>
  );
}
