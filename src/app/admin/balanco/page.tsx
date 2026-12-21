import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import { balancoDoAno } from "@/lib/balanco";
import BalancoClient from "./BalancoClient";

export const dynamic = "force-dynamic";
export const metadata = { title: "Balanço do ano" };

export default async function Page({ searchParams }: { searchParams: Promise<{ ano?: string }> }) {
  const session = await auth();
  if (!session || (session.user as { role?: string })?.role !== "admin") redirect("/");

  const sp = await searchParams;
  const hoje = new Date(Date.now() - 3 * 3600000);
  const ano = Number(sp.ano) || hoje.getUTCFullYear();

  return <BalancoClient dados={await balancoDoAno(ano)} anoAtual={hoje.getUTCFullYear()} />;
}
