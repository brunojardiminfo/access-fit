/**
 * Toda tela do admin tem que ter porta de entrada.
 *
 * O DEFEITO QUE ISTO PEGA já aconteceu duas vezes, e a segunda custou caro:
 * /admin/sale — a tela que DESLIGA o desconto — não estava no menu. Só se
 * chegava nela digitando o endereço. Foi por isso que a Black November
 * continuou no ar depois de acabar, com 60 peças a 31% de desconto médio: não
 * era esquecimento, era uma tela sem porta. E /admin/vale-presente nasceu com
 * o mesmo problema, construída e nunca ligada ao menu.
 *
 * Tela sem link não dá erro, não aparece em nenhum log e funciona
 * perfeitamente quando alguém digita o endereço. Só não existe para quem usa.
 *
 * COMO ELE DECIDE. Lê as pastas de src/app/admin e exige que cada uma esteja
 * no menu (AdminNav) ou na lista de exceções abaixo — que é curta e explica
 * cada caso, porque exceção sem motivo escrito vira depósito.
 */
import { readdirSync, readFileSync, statSync } from 'fs';

const ok = [], falhou = [];
const checa = (n, c, d = '') => (c ? ok : falhou).push(n + (d ? ` (${d})` : ''));

/** Telas que se alcança de outro lugar, de propósito. */
const PORTA_EM_OUTRO_LUGAR = {
  'caixa': 'aberta pelo painel completo do financeiro',
  'analytics': 'aberta pelo painel completo do financeiro',
  'metricas': 'aberta pelo painel completo do financeiro',
  'relatorios': 'aberta pela Gestão',
  'relatorios-componentes': 'aberta pela Gestão',
  'giro-estoque': 'aberta pela Gestão',
  'fornecedores': 'aberta pela Gestão',
  'produtos-sem-custo': 'aberta pela Gestão',
  'importar': 'aberta pela Gestão',
  'importar-dados': 'aberta pela Gestão',
  'cupons': 'aberta pelo Marketing',
  'pos-venda': 'aberta pela ficha do pedido',
};

const nav = readFileSync('src/app/admin/AdminNav.tsx', 'utf8');
const noMenu = new Set(
  [...nav.matchAll(/href:\s*"\/admin\/([a-z0-9-]+)/g)].map(m => m[1]),
);

const pastas = readdirSync('src/app/admin')
  .filter(n => !n.includes('.') && statSync(`src/app/admin/${n}`).isDirectory())
  .filter(n => !n.startsWith('[') && !n.startsWith('('));

const orfas = pastas.filter(p => !noMenu.has(p) && !PORTA_EM_OUTRO_LUGAR[p]);

checa(`as ${pastas.length} telas do admin têm porta de entrada`,
      orfas.length === 0, orfas.length ? `sem link: ${orfas.join(', ')}` : '');

// as duas que originaram o teste, nomeadas: se alguém tirar do menu, reprova
for (const tela of ['sale', 'vale-presente']) {
  checa(`/admin/${tela} está no menu`, noMenu.has(tela));
}

// e a lista de exceções não pode guardar tela que já ganhou link
const excecoesInuteis = Object.keys(PORTA_EM_OUTRO_LUGAR).filter(e => noMenu.has(e));
checa('nenhuma exceção sobrando na lista', excecoesInuteis.length === 0,
      excecoesInuteis.join(', '));

// e nenhuma exceção aponta para pasta que não existe mais
const excecoesFantasma = Object.keys(PORTA_EM_OUTRO_LUGAR).filter(e => !pastas.includes(e));
checa('nenhuma exceção aponta para tela que não existe', excecoesFantasma.length === 0,
      excecoesFantasma.join(', '));

console.log(ok.map(n => `✓ ${n}`).join('\n'));
if (falhou.length) console.log('\n' + falhou.map(n => `✗ ${n}`).join('\n'));
console.log(`\n${ok.length}/${ok.length + falhou.length}`);
process.exit(falhou.length ? 1 : 0);
