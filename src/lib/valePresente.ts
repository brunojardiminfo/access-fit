/**
 * Vale-presente: regras num lugar só.
 *
 * ESTE ARQUIVO NÃO TOCA O BANCO, de propósito. A tela do admin importa daqui
 * os rótulos de status, e um `import { prisma }` nesta linha arrastaria o
 * servidor inteiro para dentro do pacote do navegador — foi exatamente isso
 * que quebrou o build na primeira versão. Quem precisa do banco (gerar um
 * código inédito) faz isso na rota.
 *
 * O FLUXO, E POR QUE ELE TEM TRÊS PASSOS. A cliente se cadastra e escolhe o
 * valor; o pedido nasce PENDENTE e mostra a chave Pix. O Bruno confere o
 * extrato e só então emite. Emitir no ato do pedido seria entregar o voucher
 * antes de o dinheiro chegar, e vale-presente é dinheiro.
 *
 * O CÓDIGO É CURTO E SEM AMBIGUIDADE. Oito caracteres sem O, 0, I e 1: esse
 * código vai ser ditado no WhatsApp e lido de um print, e "O ou zero?" é uma
 * conversa que ninguém precisa ter.
 */

const ALFABETO = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function novoCodigo(): string {
  let s = "";
  for (let i = 0; i < 8; i++) s += ALFABETO[Math.floor(Math.random() * ALFABETO.length)];
  return `AF${s}`;
}

/**
 * O slogan do vale-presente, num lugar só.
 *
 * ESTAVA EM SEIS ARQUIVOS. O primeiro slogan ("o presente que não erra o
 * tamanho") foi escrito seis vezes à mão — card do feed, card de novidade,
 * legenda do post, página pública, texto do story. Ele quis trocar e a troca
 * virou uma caça: bastava um esquecido para a campanha falar duas coisas ao
 * mesmo tempo, e ninguém percebe isso olhando uma tela de cada vez.
 *
 * Minúsculo, porque é assim que ele aparece nos cards, em itálico. Quem
 * precisa dele no meio de um parágrafo usa sloganEmFrase().
 */
export const SLOGAN_DO_VALE = "ela escolhe, você acerta";

/** O mesmo slogan com inicial maiúscula, para começar frase. */
export function sloganEmFrase(): string {
  return SLOGAN_DO_VALE[0].toUpperCase() + SLOGAN_DO_VALE.slice(1);
}

export const VALOR_MINIMO = 50;
export const VALOR_MAXIMO = 2000;

/** Valores sugeridos nos botões. O campo aberto continua valendo. */
export const SUGESTOES = [100, 150, 200, 300];

export type Problema = { campo: string; erro: string };

/**
 * Confere o cadastro ANTES de gravar.
 *
 * O mesmo texto vale no cliente e no servidor: validar só na tela deixa
 * qualquer requisição direta criar vale de R$ 0,01 ou com e-mail vazio, e o
 * cadastro da cliente é o que ele vai usar depois para achar a pessoa.
 */
export function conferir(d: {
  nome?: string; email?: string; telefone?: string; nascimento?: string; valor?: number;
}): Problema[] {
  const p: Problema[] = [];
  const nome = (d.nome || "").trim();
  if (nome.length < 3 || !nome.includes(" ")) p.push({ campo: "nome", erro: "Escreva o nome completo." });

  const email = (d.email || "").trim();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(email)) p.push({ campo: "email", erro: "E-mail inválido." });

  const fone = (d.telefone || "").replace(/\D/g, "");
  if (fone.length < 10 || fone.length > 11) p.push({ campo: "telefone", erro: "Celular com DDD, 10 ou 11 dígitos." });

  const nasc = (d.nascimento || "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(nasc)) {
    p.push({ campo: "nascimento", erro: "Data de nascimento no formato dia/mês/ano." });
  } else {
    const data = new Date(`${nasc}T12:00:00-03:00`);
    const anos = (Date.now() - data.getTime()) / (365.25 * 86400000);
    // 120 anos e 10 anos não são regra de negócio, são defesa contra digitação:
    // "19/12/2026" no lugar do nascimento passaria sem isto.
    if (!(anos > 10 && anos < 120)) p.push({ campo: "nascimento", erro: "Confira a data de nascimento." });
  }

  const valor = Number(d.valor);
  if (!(valor >= VALOR_MINIMO && valor <= VALOR_MAXIMO)) {
    p.push({ campo: "valor", erro: `O vale vai de R$ ${VALOR_MINIMO} a R$ ${VALOR_MAXIMO}.` });
  }
  return p;
}

export const ROTULO_STATUS: Record<string, string> = {
  pendente: "Aguardando o Pix",
  emitido: "Emitido",
  usado: "Usado",
  cancelado: "Cancelado",
};
