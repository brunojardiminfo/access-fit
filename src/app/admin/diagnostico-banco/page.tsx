import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";
export const metadata = { title: "Qual banco estou usando" };

/*
 * MOSTRA QUAL BANCO A LOJA ESTÁ USANDO — sem nunca mostrar a senha.
 *
 * POR QUE ISTO EXISTE. A conta tem mais de um projeto no Neon e o
 * DATABASE_URL está guardado na Vercel como "Secret": ninguém consegue ler
 * o valor depois de salvo, nem pelo painel nem pela API. Sem isso não dá
 * para saber em qual banco rodar um comando — e rodar no banco errado é o
 * tipo de erro que só aparece depois, quando o número não bate.
 *
 * A SENHA NUNCA É IMPRESSA. O endereço é quebrado com `new URL` e só o
 * host, a porta e o nome do banco saem daqui. O campo da senha é trocado
 * por um aviso de que existe, nunca pelo conteúdo. Se um dia alguém for
 * mexer nesta tela: não imprima `url.password`, nem a string inteira.
 */
function enderecoSemSenha(bruto: string | undefined) {
  if (!bruto) return { erro: "A variável DATABASE_URL não está definida." };
  try {
    const u = new URL(bruto);
    return {
      servidor: u.hostname,
      porta: u.port || "(padrão)",
      banco: u.pathname.replace(/^\//, "") || "(não informado)",
      usuario: u.username ? u.username.slice(0, 3) + "…" : "(não informado)",
      temSenha: u.password ? "sim (não é mostrada aqui)" : "não",
      eNeon: /neon\.tech$/i.test(u.hostname),
    };
  } catch {
    return { erro: "Não consegui ler o formato do DATABASE_URL." };
  }
}

export default async function Page() {
  const session = await auth();
  if (!session || (session.user as { role?: string })?.role !== "admin") redirect("/");

  const end = enderecoSemSenha(process.env.DATABASE_URL);

  // conferência de conteúdo: é o banco da loja mesmo, ou um vazio?
  const [produtos, pedidos, despesas, missBlessed] = await Promise.all([
    prisma.product.count(),
    prisma.order.count(),
    prisma.expense.count(),
    prisma.supplier.findFirst({ where: { name: { contains: "lessed" } }, select: { id: true, name: true } }),
  ]).catch(() => [null, null, null, null] as const);

  const caixa: React.CSSProperties = {
    backgroundColor: "#fff", border: "1px solid rgba(140,100,20,0.2)",
    borderRadius: "0.875rem", padding: "1.25rem", marginBottom: "1rem",
  };
  const linha = (rotulo: string, valor: React.ReactNode) => (
    <div style={{ display: "flex", justifyContent: "space-between", gap: "1rem", padding: "0.5rem 0", borderBottom: "1px solid rgba(140,100,20,0.08)" }}>
      <span style={{ color: "#9a8060", fontSize: "0.85rem" }}>{rotulo}</span>
      <span style={{ color: "#1a1510", fontSize: "0.9rem", fontWeight: 700, fontFamily: "ui-monospace, monospace", textAlign: "right", wordBreak: "break-all" }}>{valor}</span>
    </div>
  );

  return (
    <div style={{ maxWidth: 760, margin: "0 auto", padding: "2rem 1.25rem", backgroundColor: "#FAF6EE", minHeight: "100vh" }}>
      <h1 style={{ color: "#1a1510", fontSize: "1.6rem", fontWeight: 900 }}>🔌 Qual banco estou usando</h1>
      <p style={{ color: "#9a8060", fontSize: "0.85rem", margin: "0.3rem 0 1.5rem" }}>
        Serve para achar o projeto certo no Neon. A senha não aparece aqui.
      </p>

      <div style={caixa}>
        <h2 style={{ fontSize: "0.95rem", fontWeight: 800, color: "#b8891a", marginBottom: "0.5rem" }}>Endereço</h2>
        {"erro" in end ? (
          <p style={{ color: "#b3202f", fontWeight: 700 }}>{end.erro}</p>
        ) : (
          <>
            {linha("Servidor", end.servidor)}
            {linha("Porta", end.porta)}
            {linha("Nome do banco", end.banco)}
            {linha("Usuário", end.usuario)}
            {linha("Senha", end.temSenha)}
            {linha("É Neon?", end.eNeon ? "sim" : "não — está em outro serviço")}
          </>
        )}
      </div>

      <div style={caixa}>
        <h2 style={{ fontSize: "0.95rem", fontWeight: 800, color: "#b8891a", marginBottom: "0.5rem" }}>O que tem dentro</h2>
        {produtos === null ? (
          <p style={{ color: "#b3202f", fontWeight: 700 }}>Não consegui consultar as tabelas.</p>
        ) : (
          <>
            {linha("Produtos", produtos)}
            {linha("Pedidos", pedidos)}
            {linha("Despesas", despesas)}
            {linha("Fornecedor Miss Blessed", missBlessed ? missBlessed.name : "não encontrado")}
          </>
        )}
      </div>

      <p style={{ color: "#9a8060", fontSize: "0.8rem", lineHeight: 1.6 }}>
        Procura esse <strong>servidor</strong> no Neon: ele é o endereço do projeto certo.
        Se os números acima baterem com a loja de verdade, é nesse banco que os comandos devem rodar.
      </p>
    </div>
  );
}
