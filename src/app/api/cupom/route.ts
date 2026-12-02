export const dynamic = 'force-dynamic';
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const code = searchParams.get("code");
  if (!code) return NextResponse.json({ error: "Código obrigatório" }, { status: 400 });

  const coupon = await prisma.coupon.findUnique({ where: { code: code.toUpperCase() } });

  /**
   * O mesmo campo aceita vale-presente.
   *
   * POR QUE AQUI E NÃO NUM CAMPO SÓ DELE. Quem ganhou um vale recebeu um
   * código; o único campo de código que a loja tem é o do cupom, e é lá que
   * ela vai digitar. Um segundo campo "tem um vale?" seria um lugar a mais
   * para procurar, e quem não procurar conclui que o vale não serve no site.
   *
   * MAS VALE NÃO É DESCONTO, e é por isso que ele volta com `tipo: "vale"`.
   * Se virasse desconto, a compra de R$ 250 paga com vale de R$ 200 seria
   * gravada como venda de R$ 200 a menos — e o dinheiro do vale já tinha
   * entrado em outro mês. A rota do pedido trata disso; aqui a resposta só
   * precisa dizer o que é, para o carrinho escrever a palavra certa.
   */
  if (!coupon) {
    const vale = await prisma.valePresente.findUnique({
      where: { codigo: code.toUpperCase() },
      select: { codigo: true, valor: true, status: true },
    });
    if (vale?.status === "emitido") {
      return NextResponse.json({
        tipo: "vale", code: vale.codigo, valor: vale.valor,
        discount: vale.valor, type: "fixed",
      });
    }
    if (vale?.status === "usado")
      return NextResponse.json({ error: "Este vale-presente já foi usado." }, { status: 400 });
    if (vale?.status === "pendente")
      return NextResponse.json({ error: "Este vale ainda não foi liberado. Fale com a loja." }, { status: 400 });
  }

  if (!coupon || !coupon.active)
    return NextResponse.json({ error: "Cupom inválido ou inativo" }, { status: 404 });

  if (coupon.expiresAt && new Date() > coupon.expiresAt)
    return NextResponse.json({ error: "Cupom expirado" }, { status: 400 });

  if (coupon.maxUses && coupon.usedCount >= coupon.maxUses)
    return NextResponse.json({ error: "Cupom esgotado" }, { status: 400 });

  /**
   * Valor mínimo da sacola.
   *
   * O erro diz QUANTO FALTA, não só que não deu. "Cupom válido acima de
   * R$ 200" faz a cliente fechar o carrinho; "faltam R$ 38 para usar este
   * cupom" faz ela voltar e completar — e é a mesma informação.
   *
   * A base vem da sacola porque o servidor não conhece o carrinho dela. Sem o
   * parâmetro, o mínimo não é conferido aqui — por isso a rota do pedido
   * confere de novo, com os itens na mão, antes de gravar.
   */
  const base = Number(searchParams.get("base"));
  if (coupon.minValue && Number.isFinite(base) && base > 0 && base < coupon.minValue) {
    const falta = Math.round((coupon.minValue - base) * 100) / 100;
    const moeda = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
    return NextResponse.json({
      error: `Faltam ${moeda(falta)} para usar este cupom (mínimo de ${moeda(coupon.minValue)}).`,
      minValue: coupon.minValue, falta,
    }, { status: 400 });
  }

  return NextResponse.json({
    code: coupon.code, discount: coupon.discount, type: coupon.type,
    minValue: coupon.minValue,
  });
}
