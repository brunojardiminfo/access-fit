import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth";

/**
 * Recebe o clique no botão do WhatsApp e põe um cartão no funil.
 *
 * SEMPRE 204, mesmo quando dá errado. Quem chama isto é um sendBeacon que
 * está prestes a abrir o WhatsApp; não há ninguém para ler um erro, e um 500
 * aqui não muda nada do lado de lá. O que não pode acontecer é a rota
 * demorar.
 *
 * UM CARTÃO POR PESSOA POR DIA, por causa da `key`. Sem isso, cliente que
 * clica três vezes no botão (porque o WhatsApp demorou a abrir) viraria três
 * cartões no kanban, e um kanban cheio de duplicata é um kanban que ninguém
 * abre.
 */
const ROTULOS: Record<string, string> = {
  peca: "Perguntou sobre uma peça",
  vale: "Interessada no vale-presente",
  voucher: "Abriu um voucher",
  checkout: "Fechou pedido pelo site",
  home: "Chamou pela home",
  cadastro: "Chamou no cadastro",
  barra: "Chamou pela barra da campanha",
  lancamento: "Chamou pelo aviso de lançamento",
};

export async function POST(req: Request) {
  try {
    const d = await req.json().catch(() => null);
    if (!d || typeof d.origem !== "string" || !ROTULOS[d.origem]) {
      return new NextResponse(null, { status: 204 });
    }

    const sessao = await auth();
    const u = sessao?.user as { id?: string; role?: string } | undefined;
    // a própria loja clicando no próprio site não é lead
    if (u?.role === "admin") return new NextResponse(null, { status: 204 });

    const userId = u?.id || null;
    const hoje = new Date().toISOString().slice(0, 10);
    const quem = userId || `anon-${(d.pecaId || d.origem).toString().slice(0, 24)}`;
    const key = `lead:${d.origem}:${quem}:${hoje}`;

    const peca = typeof d.pecaNome === "string" ? d.pecaNome.slice(0, 120) : "";
    const limpa = (v: unknown) =>
      typeof v === "string" ? v.trim().toLowerCase().replace(/[^a-z0-9_-]/g, "").slice(0, 24) : "";
    const veioDe = limpa(d.veioDe);
    const campanha = limpa(d.campanha);

    const detalhe = [
      peca && `Peça: ${peca}`,
      typeof d.pagina === "string" ? `Página: ${d.pagina.slice(0, 80)}` : null,
      userId ? null : "Visitante não identificada — o nome chega na conversa",
    ].filter(Boolean).join(" · ");

    await prisma.crmTask.upsert({
      where: { key },
      update: {},                       // já existe hoje: não duplica nem reabre
      create: {
        key,
        userId,
        kind: "lead-whats",
        title: ROTULOS[d.origem],
        detail: detalhe || ROTULOS[d.origem],
        priority: 80,                   // alto: é alguém falando com a loja AGORA
        valueAtStake: Number(d.valor) > 0 ? Number(d.valor) : 0,
        etapa: "chamar",
        etapaEm: new Date(),
        // a atribuição vai no meta, não no detalhe: o cartão lê de lá para
        // mostrar a etiqueta, e relatório futuro agrupa sem fazer parse de texto
        meta: JSON.stringify({ veioDe: veioDe || "direto", ...(campanha ? { campanha } : {}) }),
      },
    });
  } catch {
    /* ver o comentário do topo: silêncio é o comportamento certo aqui */
  }
  return new NextResponse(null, { status: 204 });
}
