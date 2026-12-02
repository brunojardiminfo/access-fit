export const dynamic = "force-dynamic";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { conferir, novoCodigo } from "@/lib/valePresente";

/**
 * Um código que ainda não existe.
 *
 * Mora aqui e não na lib porque precisa do banco, e a lib é importada pela
 * tela do admin — levar o prisma junto poria o servidor dentro do pacote do
 * navegador. Colisão acontece uma vez em um milhão, mas quando acontece
 * estraga dois vales, que é dinheiro de duas pessoas.
 */
async function codigoInedito(): Promise<string> {
  for (let i = 0; i < 6; i++) {
    const c = novoCodigo();
    if (!(await prisma.valePresente.findUnique({ where: { codigo: c }, select: { id: true } }))) return c;
  }
  throw new Error("não consegui gerar um código livre");
}

/**
 * O pedido de vale-presente que sai da loja.
 *
 * NASCE PENDENTE, SEMPRE. Esta rota não emite nada: ela registra o pedido e
 * cadastra a cliente. Quem emite é o Bruno, na aba do admin, depois de ver o
 * Pix no extrato. Rota pública que emitisse sozinha seria uma rota pública que
 * fabrica dinheiro.
 *
 * O CADASTRO É O SUBPRODUTO QUE IMPORTA. Mesmo que o Pix nunca chegue, ele
 * fica com nome, e-mail, telefone e aniversário de alguém que quis comprar —
 * e aniversário, numa loja de roupa, é motivo de conversa em qualquer mês.
 *
 * CLIENTE QUE JÁ EXISTE NÃO VIRA DUAS. Procura pelo e-mail e completa o que
 * faltava no cadastro em vez de criar uma segunda ficha com o mesmo nome.
 */
export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const problemas = conferir(body);
  if (problemas.length) return NextResponse.json({ problemas }, { status: 400 });

  const nome = String(body.nome).trim();
  const email = String(body.email).trim().toLowerCase();
  const telefone = String(body.telefone).replace(/\D/g, "");
  const nascimento = new Date(`${body.nascimento}T12:00:00-03:00`);
  const valor = Math.round(Number(body.valor) * 100) / 100;

  const existente = await prisma.user.findFirst({ where: { email }, select: { id: true, phone: true, birthDate: true } });

  const comprador = existente
    ? await prisma.user.update({
        where: { id: existente.id },
        // só preenche o que estava vazio: sobrescrever o telefone dela com o
        // que veio de um formulário público seria deixar qualquer um trocar
        // o contato de uma cliente cadastrada
        data: {
          phone: existente.phone || telefone,
          birthDate: existente.birthDate || nascimento,
        },
        select: { id: true },
      })
    : await prisma.user.create({
        data: { name: nome, email, phone: telefone, birthDate: nascimento, role: "customer" },
        select: { id: true },
      });

  const vale = await prisma.valePresente.create({
    data: {
      codigo: await codigoInedito(),
      valor,
      compradorId: comprador.id,
      paraQuem: (body.paraQuem || "").trim() || null,
      mensagem: (body.mensagem || "").trim() || null,
    },
    select: { id: true, valor: true, status: true },
  });

  // O código NÃO volta para a loja: ele só existe para a cliente depois que o
  // Bruno emitir. Devolver aqui seria entregar o voucher antes do pagamento.
  return NextResponse.json({ ok: true, pedido: vale.id, valor: vale.valor });
}
