export const dynamic = "force-dynamic";
import { NextResponse } from "next/server";
import { exigirAdmin } from "@/lib/crm/guard";
import { funil, moverCartao } from "@/lib/crm/funil";
import { ehEtapa } from "@/lib/crm/etapas";

const NEGADO = NextResponse.json({ error: "Não autorizado" }, { status: 401 });

export async function GET() {
  const sessao = await exigirAdmin();
  if (!sessao.ok) return NEGADO;
  return NextResponse.json({ colunas: await funil() });
}

export async function PATCH(req: Request) {
  const sessao = await exigirAdmin();
  if (!sessao.ok) return NEGADO;

  const { id, etapa } = await req.json().catch(() => ({}));
  if (typeof id !== "string" || !ehEtapa(etapa)) {
    return NextResponse.json({ erro: "cartão ou etapa inválidos" }, { status: 400 });
  }
  await moverCartao(id, etapa);
  return NextResponse.json({ ok: true });
}
