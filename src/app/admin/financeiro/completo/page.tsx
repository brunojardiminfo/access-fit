import { redirect } from "next/navigation";

/**
 * O "painel completo" virou abas dentro do Financeiro.
 *
 * Havia duas telas chamadas Financeiro, com abas que se repetiam, mais
 * Caixa e Relatórios mostrando os mesmos números por fora. O endereço antigo
 * continua existindo porque está em links, em favoritos e nos testes — ele
 * só leva para o lugar certo agora.
 */
export default function PainelCompletoAntigo() {
  redirect("/admin/financeiro?aba=lancamentos");
}
