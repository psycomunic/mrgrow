"use client";

import { useEffect, useRef, useState } from "react";
import {
  Camera,
  Check,
  Loader2,
  Move,
  RotateCcw,
  Trash2,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { toast } from "sonner";
import { Botao } from "@/components/ui/botao";
import { Sobreposicao } from "@/components/ui/sobreposicao";
import { enviarArquivo } from "@/app/painel/_acoes/arquivos";
import { iniciais } from "@/lib/utils";

const TAMANHO_AREA = 280; // px da janela circular de recorte
const TAMANHO_SAIDA = 512; // px da imagem final recortada

export function AvatarComRecorte({
  valorUrl,
  nome,
  aoMudarUrl,
  escopo = "perfis",
  recurso = "visao",
}: {
  valorUrl: string;
  nome: string;
  aoMudarUrl: (url: string) => void;
  escopo?: string;
  recurso?: string;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [srcOriginal, setSrcOriginal] = useState<string | null>(null);
  const [dimensoes, setDimensoes] = useState<{ w: number; h: number } | null>(null);
  const [zoom, setZoom] = useState(1);
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const [arrastando, setArrastando] = useState(false);
  const inicioArrasto = useRef({ x: 0, y: 0, ox: 0, oy: 0 });
  const [enviando, setEnviando] = useState(false);

  // Limpa objectURL ao fechar o modal
  useEffect(() => {
    return () => {
      if (srcOriginal) URL.revokeObjectURL(srcOriginal);
    };
  }, [srcOriginal]);

  // Escala base para a imagem cobrir toda a área 280x280 (cover)
  const escalaBase = dimensoes
    ? Math.max(TAMANHO_AREA / dimensoes.w, TAMANHO_AREA / dimensoes.h)
    : 1;
  const escalaAtual = escalaBase * zoom;
  const larguraRender = dimensoes ? dimensoes.w * escalaAtual : TAMANHO_AREA;
  const alturaRender = dimensoes ? dimensoes.h * escalaAtual : TAMANHO_AREA;

  function limitarPos(nx: number, ny: number, z = zoom) {
    if (!dimensoes) return { x: 0, y: 0 };
    const esc = Math.max(TAMANHO_AREA / dimensoes.w, TAMANHO_AREA / dimensoes.h) * z;
    const maxX = Math.max(0, (dimensoes.w * esc - TAMANHO_AREA) / 2);
    const maxY = Math.max(0, (dimensoes.h * esc - TAMANHO_AREA) / 2);
    return {
      x: Math.min(maxX, Math.max(-maxX, nx)),
      y: Math.min(maxY, Math.max(-maxY, ny)),
    };
  }

  function aoEscolherArquivo(arquivo: File | undefined) {
    if (!arquivo) return;
    if (!arquivo.type.startsWith("image/")) {
      toast.error("Escolha uma imagem (PNG, JPG ou WEBP).");
      return;
    }
    if (arquivo.size > 12 * 1024 * 1024) {
      toast.error("A imagem deve ter no máximo 12 MB.");
      return;
    }

    const url = URL.createObjectURL(arquivo);
    const img = new Image();
    img.onload = () => {
      setDimensoes({ w: img.naturalWidth, h: img.naturalHeight });
      setZoom(1);
      setPos({ x: 0, y: 0 });
      setSrcOriginal(url);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      toast.error("Não foi possível abrir esta imagem.");
    };
    img.src = url;
  }

  function aoAlterarZoom(novoZoom: number) {
    const z = Math.min(3, Math.max(1, novoZoom));
    setZoom(z);
    setPos((p) => limitarPos(p.x, p.y, z));
  }

  function fecharModal() {
    if (enviando) return;
    setSrcOriginal(null);
    setDimensoes(null);
  }

  async function recortarEEnviar() {
    if (!srcOriginal || !dimensoes) return;
    setEnviando(true);
    try {
      const img = new Image();
      img.crossOrigin = "anonymous";
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error("Erro ao carregar imagem"));
        img.src = srcOriginal;
      });

      const canvas = document.createElement("canvas");
      canvas.width = TAMANHO_SAIDA;
      canvas.height = TAMANHO_SAIDA;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Canvas indisponível");

      const fatorSaida = TAMANHO_SAIDA / TAMANHO_AREA;
      const drawW = larguraRender * fatorSaida;
      const drawH = alturaRender * fatorSaida;
      const drawX = (TAMANHO_SAIDA - drawW) / 2 + pos.x * fatorSaida;
      const drawY = (TAMANHO_SAIDA - drawH) / 2 + pos.y * fatorSaida;

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(img, drawX, drawY, drawW, drawH);

      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), "image/jpeg", 0.92),
      );
      if (!blob) throw new Error("Falha ao gerar imagem recortada");

      const arquivoRecortado = new File([blob], `avatar-${Date.now()}.jpg`, {
        type: "image/jpeg",
      });

      const fd = new FormData();
      fd.set("arquivo", arquivoRecortado);
      fd.set("escopo", escopo);
      fd.set("recurso", recurso);
      fd.set("publico", "1");

      const r = await enviarArquivo(fd);
      if (!r.ok) {
        toast.error(r.erro ?? "Não foi possível enviar a foto.");
        return;
      }

      aoMudarUrl(r.arquivo.url ?? "");
      toast.success("Foto recortada e enviada! Clique em Salvar perfil para confirmar.");
      setSrcOriginal(null);
      setDimensoes(null);
    } catch {
      toast.error("Não foi possível recortar a imagem. Tente novamente.");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="space-y-2">
      <span className="block text-xs font-medium text-grafite">Foto de perfil</span>

      <div className="flex flex-wrap items-center gap-4 rounded-xl border border-borda bg-nevoa/50 p-3.5">
        <div className="relative size-18 shrink-0 overflow-hidden rounded-full border-2 border-mrg-400/40 bg-gradient-to-br from-mrg-500 to-mrg-700 shadow-md">
          {valorUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={valorUrl} alt={nome} className="size-full object-cover" />
          ) : (
            <span className="grid size-full place-items-center font-display text-lg font-bold text-white">
              {iniciais(nome)}
            </span>
          )}
        </div>

        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-mrg-400/35 bg-mrg-500/15 px-3.5 text-xs font-semibold text-acento-forte transition-all hover:bg-mrg-500/25 foco-anel"
            >
              <Camera className="size-3.5" />
              {valorUrl ? "Trocar e recortar foto" : "Enviar e recortar foto"}
            </button>

            {valorUrl && (
              <button
                type="button"
                onClick={() => aoMudarUrl("")}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-borda bg-carta px-3 text-xs font-medium text-cinza transition-colors hover:border-perigo/40 hover:text-perigo foco-anel"
              >
                <Trash2 className="size-3.5" />
                Remover
              </button>
            )}
          </div>
          <p className="text-[11px] text-cinza">
            PNG, JPG ou WEBP · você escolhe o zoom e o enquadramento circular antes de salvar.
          </p>
        </div>

        <input
          ref={inputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="hidden"
          onChange={(e) => {
            aoEscolherArquivo(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
      </div>

      {/* Modal Glassmorphism de Recorte Circular */}
      {srcOriginal && dimensoes && (
        <Sobreposicao
          className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4 backdrop-blur-md"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) fecharModal();
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Recortar foto de perfil"
            className="cartao-vidro w-full max-w-md overflow-hidden rounded-2xl"
          >
            <div className="flex items-center justify-between border-b border-borda px-5 py-4">
              <div>
                <h3 className="font-display text-base font-extrabold text-tinta">
                  Recortar foto de perfil
                </h3>
                <p className="mt-0.5 flex items-center gap-1 text-[11px] text-cinza">
                  <Move className="size-3" />
                  Arraste a foto para enquadrar e ajuste o zoom
                </p>
              </div>
              <button
                type="button"
                onClick={fecharModal}
                disabled={enviando}
                aria-label="Fechar"
                className="rounded-lg p-1.5 text-cinza hover:bg-nevoa hover:text-tinta"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="flex flex-col items-center gap-5 p-6">
              {/* Área interativa de recorte circular */}
              <div
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId);
                  setArrastando(true);
                  inicioArrasto.current = {
                    x: e.clientX,
                    y: e.clientY,
                    ox: pos.x,
                    oy: pos.y,
                  };
                }}
                onPointerMove={(e) => {
                  if (!arrastando) return;
                  const dx = e.clientX - inicioArrasto.current.x;
                  const dy = e.clientY - inicioArrasto.current.y;
                  setPos(limitarPos(inicioArrasto.current.ox + dx, inicioArrasto.current.oy + dy));
                }}
                onPointerUp={() => setArrastando(false)}
                onPointerCancel={() => setArrastando(false)}
                onWheel={(e) => {
                  e.preventDefault();
                  aoAlterarZoom(zoom + (e.deltaY < 0 ? 0.12 : -0.12));
                }}
                style={{ width: TAMANHO_AREA, height: TAMANHO_AREA }}
                className="relative touch-none select-none overflow-hidden rounded-2xl border border-borda bg-[#070a12] cursor-grab active:cursor-grabbing"
              >
                {/* Imagem arrastável */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={srcOriginal}
                  alt="Prévia do recorte"
                  draggable={false}
                  style={{
                    width: larguraRender,
                    height: alturaRender,
                    transform: `translate(-50%, -50%) translate(${pos.x}px, ${pos.y}px)`,
                  }}
                  className="pointer-events-none absolute top-1/2 left-1/2 max-w-none"
                />

                {/* Máscara circular com contorno luminoso */}
                <div
                  aria-hidden
                  className="pointer-events-none absolute inset-0 rounded-full ring-2 ring-mrg-400/90"
                  style={{ boxShadow: "0 0 0 9999px rgba(7, 10, 18, 0.72)" }}
                />
              </div>

              {/* Controle de Zoom */}
              <div className="flex w-full items-center gap-3">
                <button
                  type="button"
                  onClick={() => aoAlterarZoom(zoom - 0.15)}
                  className="grid size-8 shrink-0 place-items-center rounded-lg border border-borda bg-concha text-grafite hover:text-tinta"
                  title="Diminuir zoom"
                >
                  <ZoomOut className="size-4" />
                </button>
                <input
                  type="range"
                  min={1}
                  max={3}
                  step={0.02}
                  value={zoom}
                  onChange={(e) => aoAlterarZoom(Number(e.target.value))}
                  aria-label="Zoom da foto"
                  className="h-1.5 flex-1 cursor-pointer accent-mrg-500"
                />
                <button
                  type="button"
                  onClick={() => aoAlterarZoom(zoom + 0.15)}
                  className="grid size-8 shrink-0 place-items-center rounded-lg border border-borda bg-concha text-grafite hover:text-tinta"
                  title="Aumentar zoom"
                >
                  <ZoomIn className="size-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setZoom(1);
                    setPos({ x: 0, y: 0 });
                  }}
                  className="grid size-8 shrink-0 place-items-center rounded-lg border border-borda bg-concha text-cinza hover:text-tinta"
                  title="Centralizar"
                >
                  <RotateCcw className="size-3.5" />
                </button>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-borda px-5 py-3.5">
              <Botao
                type="button"
                variante="contorno"
                tamanho="sm"
                onClick={fecharModal}
                disabled={enviando}
              >
                Cancelar
              </Botao>
              <Botao
                type="button"
                tamanho="sm"
                onClick={recortarEEnviar}
                disabled={enviando}
              >
                {enviando ? (
                  <>
                    <Loader2 className="size-4 animate-spin" />
                    Enviando…
                  </>
                ) : (
                  <>
                    <Check className="size-4" />
                    Recortar e aplicar
                  </>
                )}
              </Botao>
            </div>
          </div>
        </Sobreposicao>
      )}
    </div>
  );
}
