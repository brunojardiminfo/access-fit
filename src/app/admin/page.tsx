import { SO_VENDA } from "@/lib/financeiro";
import { prisma } from "@/lib/prisma";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { parseJson } from "@/lib/utils";
import { resumoDoMes, ultimosMeses } from "@/lib/resumoDoMes";
import PainelInicial, { DadosDoPainel } from "./PainelInicial";

export const dynamic = "force-dynamic";

/**
 * A tela inicial do admin: o que ele precisa ver na primeira hora do dia.
 *
 * O QUE SAIU, E POR QUÊ. A tela antiga abria com Home Try-On, envios do dia,
 * caderno atrasado, lucro acumulado, projeção de caixa e mais seis cartões.
 * Tudo isso existe e continua existindo nas telas próprias — mas numa tela de
 * abertura, informação que não muda o que ele vai fazer agora é ruído, e
 * ruído faz a pessoa parar de olhar.
 *
 * A ORDEM É A DA DECISÃO: primeiro o que exige ação hoje (pedido atrasado,
 * peça esgotada na vitrine), depois os números do mês, depois a tendência,
 * depois o estoque.
 *
 * VENDIDO E ENTROU APARECEM OS DOIS. Vender R$ 10 mil e receber R$ 6 mil são
 * as duas coisas verdadeiras ao mesmo tempo quando se vende no link, que cai
 * 31 dias depois. Mostrar só um e chamar de "faturamento" é o que faz o dono
 * se enganar sobre o próprio mês.
 *
 * SALDO EM CAIXA NÃO APARECE: o dinheiro da loja mora junto com o pessoal,
 * então qualquer saldo que o sistema calculasse seria ficção.
 */
export default async function AdminPage() {
  const session = await auth();
  if (!session || (session.user as { role?: string })?.role !== "admin") redirect("/");

  const agora = new Date();
  const ano = agora.getUTCFullYear(), mes = agora.getUTCMonth();
  const inicioDoDia = new Date(agora); inicioDoDia.setUTCHours(3, 0, 0, 0);

  const [esteMes, passado, grafico, vendasHoje, emAtraso, pecas, esperando, aPagar, naEspera] = await Promise.all([
    resumoDoMes(ano, mes),
    resumoDoMes(mes === 0 ? ano - 1 : ano, mes === 0 ? 11 : mes - 1),
    ultimosMeses(6, agora),
    prisma.order.findMany({
      where: { ...SO_VENDA, createdAt: { gte: inicioDoDia } },
      select: { total: true },
    }),
    prisma.order.findMany({
      where: {
        ...SO_VENDA, paymentStatus: { not: "paid" },
        dueDate: { lt: agora },
      },
      select: { id: true, total: true, amountPaid: true, dueDate: true, user: { select: { name: true, email: true } } },
      orderBy: { dueDate: "asc" },
    }),
    prisma.product.findMany({
      where: { active: true },
      select: { id: true, name: true, stock: true, price: true, images: true },
    }),
    /*
     * O QUE A LOJA DEVE E AINDA NÃO PAGOU.
     *
     * Faltava na abertura, e é exatamente o tipo de número que muda o que ele
     * faz hoje: as parcelas do crediário do fornecedor saem do caixa em data
     * marcada e não apareciam em lugar nenhum antes da aba "a pagar". Só
     * conta o que tem vencimento e não foi marcado como pago.
     */
    /*
     * QUEM ESTÁ ESPERANDO UMA PEÇA QUE JÁ CHEGOU.
     *
     * Calculado aqui, ao vivo, e não pela rotina do CRM: a rotina roda uma
     * vez por dia, e um dia de atraso num "chegou o que ela queria" é a
     * venda que ele disse que estava perdendo. Casa por PEÇA, de propósito
     * — pode chegar em outra cor ou outro tamanho, e ele quer saber do
     * mesmo jeito para poder oferecer.
     */
    prisma.waitlist.findMany({
      where: { notified: false, product: { active: true, stock: { gt: 0 } } },
      select: {
        id: true, name: true, phone: true, tamanho: true, observacao: true,
        origem: true, createdAt: true,
        product: { select: { id: true, name: true, stock: true } },
      },
      orderBy: { createdAt: "asc" },
      take: 30,
    }),
    prisma.expense.findMany({
      where: {
        paidAt: null,
        dueDate: { not: null, lte: new Date(agora.getTime() + 30 * 86400000) },
        paymentMethod: { in: ["cartao_credito", "quinzenal"] },
      },
      select: { id: true, description: true, amount: true, dueDate: true, supplier: { select: { name: true } } },
      orderBy: { dueDate: "asc" },
    }),
    /*
     * QUANTAS CLIENTES ESPERAM ALGUMA PEÇA — todas, não só as cujas peças já
     * chegaram. O bloco de aviso lá em cima mostra só as que chegaram; este
     * número alimenta o atalho fixo, que precisa existir mesmo em dia que
     * não chegou nada.
     */
    prisma.waitlist.count({ where: { notified: false } }),
  ]);

  const DIA = 86400000;
  const dados: DadosDoPainel = {
    hoje: {
      vendido: arredonda(vendasHoje.reduce((s, o) => s + o.total, 0)),
      pedidos: vendasHoje.length,
    },
    mes: {
      vendido: esteMes.vendido, pedidos: esteMes.pedidos, ticket: esteMes.ticket,
      entrou: esteMes.entrou, saiu: esteMes.saiu, aReceber: esteMes.aReceber,
      porForma: esteMes.porForma, naoEntrou: esteMes.naoEntrou,
    },
    mesPassado: { vendido: passado.vendido },
    grafico: grafico.map(m => ({ rotulo: m.rotulo, vendido: m.vendido, entrou: m.entrou, saiu: m.saiu })),
    atrasados: emAtraso.map(o => ({
      id: o.id,
      cliente: o.user?.name || o.user?.email || "sem nome",
      valor: arredonda(Math.max(0, o.total - o.amountPaid)),
      dias: o.dueDate ? Math.max(1, Math.floor((agora.getTime() - new Date(o.dueDate).getTime()) / DIA)) : 1,
    })),
    semEstoque: pecas.filter(p => p.stock === 0).length,
    naEspera,
    /**
     * "Acabando" é 1 ou 2 unidades, não 5.
     *
     * Com 5 a lista enche de peça que ainda tem semanas de folga, e a que vai
     * acabar amanhã se perde no meio — que é o oposto do que a lista serve.
     */
    estoqueBaixo: pecas.filter(p => p.stock > 0 && p.stock <= 2)
      .sort((a, b) => a.stock - b.stock)
      .map(p => ({ id: p.id, nome: p.name.trim(), estoque: p.stock })),
    semFoto: pecas.filter(p => parseJson<string[]>(p.images, []).filter(u => (u || "").trim()).length === 0).length,
    valorEmEstoque: arredonda(pecas.reduce((s, p) => s + p.price * Math.max(0, p.stock), 0)),
    esperando: esperando.map(e => ({
      id: e.id,
      quem: e.name,
      telefone: e.phone,
      peca: e.product.name.trim(),
      pecaId: e.product.id,
      estoque: e.product.stock,
      pediu: e.tamanho || e.observacao || null,
      origem: e.origem,
      desde: e.createdAt.toISOString().slice(0, 10),
    })),
    aPagar: {
      total: arredonda(aPagar.reduce((s, e) => s + e.amount, 0)),
      vencidas: aPagar.filter(e => e.dueDate! < agora).length,
      parcelas: aPagar.slice(0, 4).map(e => ({
        id: e.id,
        quem: e.supplier?.name || e.description,
        valor: arredonda(e.amount),
        vence: e.dueDate!.toISOString().slice(0, 10),
        atrasada: e.dueDate! < agora,
      })),
      quantas: aPagar.length,
    },
  };

  const primeiroNome = (session.user as { name?: string })?.name?.split(" ")[0] || "";

  return (
    <div style={{ maxWidth: 1100, margin: "0 auto", padding: "1.75rem 1.1rem 6rem", backgroundColor: "#FAF6EE", minHeight: "100vh" }}>
      <div style={{ marginBottom: "1.25rem" }}>
        <h1 style={{ color: "#1a1510", fontSize: "1.6rem", fontWeight: 900, margin: 0 }}>
          Olá{primeiroNome ? `, ${primeiroNome}` : ""} 👋
        </h1>
        <p style={{ color: "#9a8060", fontSize: "0.86rem", marginTop: "0.2rem" }}>
          {dados.hoje.pedidos > 0
            ? `Hoje já são ${dados.hoje.pedidos} pedido${dados.hoje.pedidos === 1 ? "" : "s"} · ${dados.hoje.vendido.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}`
            : "Nenhuma venda registrada hoje ainda."}
        </p>
      </div>
      <PainelInicial d={dados} />
    </div>
  );
}

function arredonda(v: number) {
  return Math.round(v * 100) / 100;
}
