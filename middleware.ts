import { NextResponse, type NextRequest } from "next/server";
import { atualizarSessao } from "@/lib/supabase/middleware";

/* `/sem-acesso` fica de fora das duas listas de propósito: é a única
   página que quem está autenticado sem organização consegue abrir, e
   pôr ela em qualquer uma das listas recria o laço. */
const ROTAS_PRIVADAS = ["/painel", "/portal"];
const ROTAS_AUTH = ["/entrar", "/cadastro", "/recuperar-senha"];

export async function middleware(request: NextRequest) {
  const host = (request.headers.get("host") ?? "").toLowerCase().split(":")[0];
  const { pathname } = request.nextUrl;

  /* Subdomínio dedicado para páginas de bio (`bio.mrgrowagencia.com.br/<slug>`).
     Reescreve internamente para `/bio/<slug>` mantendo a URL limpa no navegador. */
  if (host === "bio.mrgrowagencia.com.br" || host.startsWith("bio.")) {
    if (pathname === "/") {
      return NextResponse.redirect("https://mrgrowagencia.com.br");
    }
    if (!pathname.startsWith("/bio/") && !pathname.startsWith("/api/")) {
      const url = request.nextUrl.clone();
      url.pathname = `/bio${pathname}`;
      return NextResponse.rewrite(url);
    }
    return NextResponse.next();
  }

  const { resposta, user, configurado } = await atualizarSessao(request);

  const ehPrivada = ROTAS_PRIVADAS.some((r) => pathname.startsWith(r));
  const ehAuth = ROTAS_AUTH.some((r) => pathname.startsWith(r));

  // Modo demonstração: sem Supabase configurado, o painel abre livremente.
  if (!configurado) return resposta;

  if (ehPrivada && !user) {
    const url = request.nextUrl.clone();
    url.pathname = "/entrar";
    url.searchParams.set("proximo", pathname);
    return NextResponse.redirect(url);
  }

  if (ehAuth && user) {
    const url = request.nextUrl.clone();
    url.pathname = "/painel";
    url.search = "";
    return NextResponse.redirect(url);
  }

  return resposta;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|txt|xml)$).*)"],
};
