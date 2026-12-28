import { NextResponse } from "next/server";
import { registrarFalha } from "@/lib/dados";
import { fecharArea } from "@/lib/pessoal-trava";

/**
 * Tranca "Minhas finanças" ao sair da tela.
 *
 * É rota, e não ação de servidor, porque roda quando a pessoa já está em
 * outra página: ali o Next repassa a ação, e o cookie novo se perde.
 */
export async function POST() {
  try {
    await fecharArea();
    return NextResponse.json({ ok: true });
  } catch (e) {
    registrarFalha("pessoal/trancar", e);
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
