"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, KeyRound, Lock } from "lucide-react";
import { Botao } from "@/components/ui/botao";
import { Campo, Entrada } from "@/components/ui/campo";
import { abrirComSenha, criarSenha, trancar } from "./acoes-senha";

/**
 * Campo de senha que o navegador não oferece para salvar.
 *
 * O computador é dividido: se a senha ficasse guardada no navegador, quem
 * sentasse nele entraria. Por isso é texto coberto por CSS, e não
 * `type="password"`, que dispara a oferta de salvar.
 */
export function CampoSenha({
  rotulo,
  valor,
  aoMudar,
  dica,
  autoFocus,
}: {
  rotulo: string;
  valor: string;
  aoMudar: (v: string) => void;
  dica?: string;
  autoFocus?: boolean;
}) {
  const [ver, setVer] = useState(false);
  return (
    <Campo rotulo={rotulo} dica={dica}>
      <span className="relative block">
        <Entrada
          data-publico
          aria-label={rotulo}
          autoFocus={autoFocus}
          type="text"
          autoComplete="off"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          data-1p-ignore
          data-lpignore="true"
          maxLength={60}
          value={valor}
          onChange={(e) => aoMudar(e.target.value)}
          style={{ WebkitTextSecurity: ver ? "none" : "disc" } as React.CSSProperties}
          className="h-12 pr-12 text-base"
        />
        <button
          type="button"
          aria-label={ver ? "Esconder senha" : "Mostrar senha"}
          aria-pressed={ver}
          onClick={() => setVer((v) => !v)}
          className="foco-anel absolute top-1/2 right-1.5 grid size-9 -translate-y-1/2 place-items-center rounded-lg text-cinza hover:text-tinta"
        >
          {ver ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
        </button>
      </span>
    </Campo>
  );
}

let saindo: ReturnType<typeof setTimeout> | undefined;

export function Trava({ criar }: { criar: boolean }) {
  const [senha, setSenha] = useState("");
  const [repetida, setRepetida] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  /* Já está trancada: a tranca agendada ao sair da tela fecharia de novo
     logo depois de a pessoa entrar. */
  useEffect(() => clearTimeout(saindo), []);

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    if (enviando) return;
    if (criar && senha !== repetida) return setErro("As duas senhas estão diferentes.");
    setErro(null);
    setEnviando(true);
    try {
      const r = await (criar ? criarSenha(senha) : abrirComSenha(senha));
      if (!r.ok) {
        setErro(r.erro ?? "Não foi possível abrir.");
        if (!criar) setSenha("");
      }
    } catch {
      setErro("Falha de rede. Tente novamente.");
    } finally {
      setEnviando(false);
    }
  }

  const Icone = criar ? KeyRound : Lock;
  return (
    <section aria-label={criar ? "Criar senha" : "Área trancada"} className="cartao mx-auto max-w-md rounded-2xl p-6 sm:mt-8 sm:p-8">
      <span aria-hidden className="mx-auto grid size-14 place-items-center rounded-2xl bg-nevoa text-acento-forte">
        <Icone className="size-6" />
      </span>
      <h2 className="mt-4 text-center font-display text-xl font-bold text-tinta">
        {criar ? "Crie a sua senha" : "Digite a sua senha"}
      </h2>
      <p className="mt-1.5 text-center text-sm text-cinza">
        {criar
          ? "Ela é só desta área, e vale mesmo que outra pessoa use este acesso. Escolha uma que ninguém da equipe conheça."
          : "Esta área é particular."}
      </p>
      <form onSubmit={enviar} noValidate className="mt-6 space-y-4">
        <CampoSenha
          autoFocus
          rotulo={criar ? "Nova senha" : "Senha"}
          valor={senha}
          aoMudar={setSenha}
          dica={criar ? "Pelo menos 6 caracteres. Não use a mesma do login." : undefined}
        />
        {criar && <CampoSenha rotulo="Repita a senha" valor={repetida} aoMudar={setRepetida} />}
        {erro && (
          <p role="alert" className="text-sm font-medium text-perigo">
            {erro}
          </p>
        )}
        <Botao type="submit" largura="cheia" disabled={enviando}>
          {enviando ? "Um instante…" : criar ? "Criar senha e entrar" : "Entrar"}
        </Botao>
      </form>
      {criar && (
        <p className="mt-4 text-center text-xs text-cinza">
          Guarde bem: ela não volta por e-mail. Se esquecer, será preciso criar outra pelo suporte do sistema.
        </p>
      )}
    </section>
  );
}

const PARADA = 15 * 60_000;

/**
 * Tranca ao sair da tela e depois de 15 minutos parada.
 *
 * O banco já vence a chave sozinho; isto tira os valores da tela e obriga
 * a senha a cada entrada, sem esperar esse prazo.
 */
export function TrancaSozinha() {
  const router = useRouter();
  const ultima = useRef(0);

  useEffect(() => {
    /* A espera curta existe porque o React, em desenvolvimento, desmonta e
       monta de novo na mesma hora: sem ela a tela se trancaria ao abrir. */
    clearTimeout(saindo);
    return () => {
      saindo = setTimeout(async () => {
        await fetch("/api/pessoal/trancar", { method: "POST", keepalive: true }).catch(() => {});
        /* Joga fora a cópia da tela que o "voltar" mostraria sem senha. */
        router.refresh();
      }, 200);
    };
  }, [router]);

  useEffect(() => {
    const mexeu = () => {
      ultima.current = Date.now();
    };
    mexeu();
    const conferir = async () => {
      if (Date.now() - ultima.current < PARADA) return;
      await trancar().catch(() => {});
      router.refresh();
    };
    const eventos = ["pointerdown", "keydown", "scroll"] as const;
    eventos.forEach((e) => window.addEventListener(e, mexeu, { passive: true }));
    /* No celular o relógio para com a tela apagada: confere ao voltar. */
    document.addEventListener("visibilitychange", conferir);
    const relogio = setInterval(conferir, 30_000);
    return () => {
      eventos.forEach((e) => window.removeEventListener(e, mexeu));
      document.removeEventListener("visibilitychange", conferir);
      clearInterval(relogio);
    };
  }, [router]);

  return null;
}
