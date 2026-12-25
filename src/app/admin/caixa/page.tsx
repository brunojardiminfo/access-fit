import { redirect } from "next/navigation";

/**
 * Esta tela foi absorvida pelo Financeiro.
 *
 * Ela mostrava números que o Financeiro já mostra — lucro do mês, receita
 * contra despesa — em outra página, com outro recorte de data. Dois lugares
 * respondendo "quanto sobrou este mês" é como se descobre que eles
 * discordam. O endereço continua de pé porque está em links e favoritos.
 */
export default function TelaAbsorvida() {
  redirect("/admin/financeiro");
}
