/**
 * O lembrete do vale tem dia marcado, e a abertura não promete número.
 *
 * POR QUE SEM NAVEGADOR. A tela do admin só sabe mostrar o roteiro de HOJE.
 * A regra que este teste cobre é sobre a SEMANA — "entra na segunda, na
 * quarta e na sexta" — e pelo navegador a única forma de verificar a quarta
 * seria esperar a quarta. Aqui o dia é um argumento.
 *
 * O QUE ERRARIA EM SILÊNCIO:
 *  1. o lembrete do vale sumir junto com o Natal no dia 26, quando ele é
 *     produto da loja o ano inteiro e não enfeite de dezembro;
 *  2. o lembrete virar diário fora de dezembro — anúncio todo dia é o que
 *     faz a seguidora passar a pular a sequência inteira;
 *  3. a abertura voltar a prometer "N peças pra você escolher". Foi
 *     exatamente isso que fez ele não usar aquele story uma vez sequer: ele
 *     posta as que couberem no dia, não as N que o card anuncia.
 */
import { register } from 'node:module';
import { pathToFileURL } from 'node:url';

/*
 * O loader é registrado aqui dentro, e a agenda entra por import dinâmico
 * depois dele: um import estático seria resolvido ANTES do register e o
 * teste morreria em "@/lib/pauta não encontrado". Assim ele roda como os
 * outros, `node testes/agenda-vale.mjs`, sem flag na linha de comando.
 */
register('./_alias.mjs', import.meta.url);
const { AGENDA, DIAS_DO_VALE, montarRoteiro } = await import('../src/lib/agenda.ts');
const { SAUDACOES, saudacaoDoDia } = await import('../src/lib/pauta.ts');
void pathToFileURL;

const ok = [], falhou = [];
const checa = (n, c, d = '') => (c ? ok : falhou).push(n + (d ? ` (${d})` : ''));

// peças de mentira, só o que montarRoteiro lê
const peca = (i) => ({
  id: `p${i}`, name: `Peça ${i}`, slug: `p${i}`, price: 100, images: '["/x.jpg"]',
  stock: 5, createdAt: new Date('2026-01-01'), restockedAt: null,
  category: { name: 'Conjuntos' },
});
const todas = [1, 2, 3, 4, 5, 6, 7, 8].map(peca);
const preco = () => ({ preco: 100, desconto: 0 });

/** Um domingo..sábado reais, no fuso de Brasília, dentro e fora do Natal. */
const semanaDe = (domingoISO) =>
  AGENDA.map((dia, i) => ({ dia, quando: new Date(Date.parse(domingoISO) + i * 86400000) }));

const roteiroDe = (dia, quando) =>
  montarRoteiro(dia, todas, todas, new Map(), preco, quando);

const tem = (passos, tipo) => passos.some(p => p.tipo === tipo);

// ── fora do Natal: segunda, quarta e sexta, e só ──
/*
 * OS DIAS ESTÃO ESCRITOS AQUI, não lidos de DIAS_DO_VALE. Na primeira versão
 * eu derivava a expectativa da própria constante — e aí trocar a constante
 * por "todo dia" passava no teste, porque o teste mudava junto. Um teste que
 * acompanha o código não testa o código.
 */
const SEGUNDA_QUARTA_SEXTA = [1, 3, 5];
// 2027-02-07 é um domingo
for (const { dia, quando } of semanaDe('2027-02-07T12:00:00-03:00')) {
  const passos = roteiroDe(dia, quando);
  const esperado = SEGUNDA_QUARTA_SEXTA.includes(dia.diaDaSemana) && dia.pecas > 0;
  checa(`${dia.nome}: lembrete do vale ${esperado ? 'entra' : 'não entra'}`,
        tem(passos, 'vale') === esperado);
  checa(`${dia.nome}: sem card de novidade fora de dezembro`, !tem(passos, 'novidade'));
}

checa('são três dias por semana', DIAS_DO_VALE.length === 3, DIAS_DO_VALE.join(','));
checa('e são segunda, quarta e sexta',
      JSON.stringify([...DIAS_DO_VALE].sort()) === JSON.stringify(SEGUNDA_QUARTA_SEXTA));

// ── em dezembro: todo dia, porque é campanha ──
// 2026-12-06 é um domingo, e a janela do Natal vai até o dia 25
for (const { dia, quando } of semanaDe('2026-12-06T12:00:00-03:00')) {
  if (dia.pecas === 0) continue;                       // domingo não tem roteiro de peça
  const passos = roteiroDe(dia, quando);
  checa(`${dia.nome} de dezembro: o vale entra`, tem(passos, 'vale'));
  checa(`${dia.nome} de dezembro: a novidade entra`, tem(passos, 'novidade'));
  /*
   * A ordem é o que faz os dois cards funcionarem: o primeiro anuncia e faz
   * parar, o segundo explica para quem parou. Invertido, o explicativo
   * aparece para quem não pediu explicação nenhuma.
   */
  const iNov = passos.findIndex(p => p.tipo === 'novidade');
  const iVale = passos.findIndex(p => p.tipo === 'vale');
  const iFim = passos.findIndex(p => p.tipo === 'fechamento');
  checa(`${dia.nome}: novidade → vale → fechamento`, iNov < iVale && iVale < iFim,
        `${iNov} < ${iVale} < ${iFim}`);
}

// ── a abertura não promete quantidade ──
for (const quando of ['2026-12-09T12:00:00-03:00', '2027-02-09T12:00:00-03:00']) {
  const d = new Date(quando);
  const dia = AGENDA[new Date(d.getTime() - 3 * 3600000).getUTCDay()];
  const abertura = roteiroDe(dia, d).find(p => p.tipo === 'abertura');
  const quando_ = quando.slice(0, 10);
  checa(`${quando_}: a abertura existe`, !!abertura);
  checa(`${quando_}: a abertura não conta peças`,
        !/\d+\s*peças/i.test(abertura.texto) && !/\d+\s*peças/i.test(abertura.capa.subtitulo),
        abertura.texto);
  checa(`${quando_}: a abertura diz bom dia`, /bom dia/i.test(abertura.texto),
        abertura.texto);
  checa(`${quando_}: o card abre com "bom dia,"`, abertura.capa.sobretitulo === 'bom dia,');
  checa(`${quando_}: e chama por uma das saudações`,
        SAUDACOES.includes(abertura.capa.titulo), abertura.capa.titulo);
  checa(`${quando_}: a legenda traz a mesma palavra do card`,
        abertura.texto.includes(abertura.capa.titulo),
        `${abertura.capa.titulo} em "${abertura.texto}"`);
}

// em dezembro a abertura fala do Natal; fora, não
const dez = roteiroDe(AGENDA[3], new Date('2026-12-09T12:00:00-03:00')).find(p => p.tipo === 'abertura');
const fev = roteiroDe(AGENDA[2], new Date('2027-02-09T12:00:00-03:00')).find(p => p.tipo === 'abertura');
checa('em dezembro a abertura conta os dias pro Natal', /Natal/i.test(dez.texto), dez.texto);
checa('fora de dezembro ela não fala de Natal', !/Natal/i.test(fev.texto), fev.texto);

// ── a saudação gira, e gira do mesmo jeito se ele gerar duas vezes ──
/*
 * O QUE ERRARIA EM SILÊNCIO: sortear em vez de girar pela data. Ele gera a
 * imagem, não gosta do enquadramento, gera de novo — e sai outra palavra.
 * Aí ele posta uma coisa tendo visto outra.
 */
const manha = new Date('2026-12-09T08:00:00-03:00');
const tarde = new Date('2026-12-09T17:30:00-03:00');
checa('a mesma data dá sempre a mesma palavra',
      saudacaoDoDia(manha) === saudacaoDoDia(tarde), saudacaoDoDia(manha));

const trinta = [...Array(30)].map((_, i) =>
  saudacaoDoDia(new Date(Date.parse('2026-12-01T12:00:00-03:00') + i * 86400000)));
checa('dias seguidos nunca repetem a palavra',
      trinta.every((p, i) => i === 0 || p !== trinta[i - 1]), trinta.slice(0, 8).join(' '));
checa('e todas aparecem no mês', new Set(trinta).size === SAUDACOES.length,
      [...new Set(trinta)].join(' '));
/*
 * SEGUNDAS DO MESMO MÊS, que é onde a primeira versão quebrava.
 *
 * Ela tinha sete saudações e girava pelo dia do mês. Sete encaixa na semana:
 * toda segunda de dezembro caía em "Divas", e quem acompanha só às segundas
 * nunca veria outra palavra — justamente o que a rotação existe para evitar.
 * A asserção abaixo olhava seis semanas e passava, porque a janela cruzava
 * janeiro e ali a palavra mudava. Agora ela fica dentro de um mês só.
 */
// o zero à esquerda importa: "2026-12-7" é Invalid Date e viraria índice NaN
const dezembro = (d) => new Date(`2026-12-${String(d).padStart(2, '0')}T12:00:00-03:00`);
const segundasDeDezembro = [7, 14, 21, 28].map(d => saudacaoDoDia(dezembro(d)));
checa('segundas do mesmo mês não repetem a palavra',
      new Set(segundasDeDezembro).size === 4, segundasDeDezembro.join(' '));

// e o mesmo vale para qualquer dia da semana, não só segunda
const quartas = [2, 9, 16, 23].map(d => saudacaoDoDia(dezembro(d)));
checa('quartas do mesmo mês também não', new Set(quartas).size === 4, quartas.join(' '));

// a virada do mês não pode repetir: 31 e 1 são dias seguidos
checa('a virada do mês não repete',
      saudacaoDoDia(new Date('2026-12-31T12:00:00-03:00'))
        !== saudacaoDoDia(new Date('2027-01-01T12:00:00-03:00')),
      `${saudacaoDoDia(new Date('2026-12-31T12:00:00-03:00'))} → ${saudacaoDoDia(new Date('2027-01-01T12:00:00-03:00'))}`);
checa('ele pediu Divas, Deusas e Amores — estão lá',
      ['Divas', 'Deusas', 'Amores'].every(x => SAUDACOES.includes(x)), SAUDACOES.join(' '));

// ── a frase do dia fecha o bom dia, uma por dia da semana ──
/*
 * O QUE ERRARIA EM SILÊNCIO: um dia ficar sem frase. A abertura sairia com
 * o fecho vazio e nada reclamaria — o card só pareceria inacabado.
 */
for (const dia of AGENDA) {
  checa(`${dia.nome}: tem frase`, typeof dia.frase === 'string' && dia.frase.length > 10, dia.frase);
  checa(`${dia.nome}: a frase não diz "você"`, !/\bvoc[êe]\b/i.test(dia.frase), dia.frase);
}
checa('as sete frases são diferentes',
      new Set(AGENDA.map(d => d.frase)).size === 7);

/*
 * A REPETIÇÃO É O DEFEITO, não a palavra.
 *
 * "para nós" é a voz dele e está nas duas frases que ele escreveu. Nas sete
 * seguidas virava tique — ele leu a semana inteira de uma vez e foi a
 * primeira coisa que notou. A regra não pode ser "nunca diga para nós", que
 * jogaria fora as frases dele; é "não termine todas igual".
 */
const terminamIgual = AGENDA.filter(d => /para nós$/.test(d.frase)).length;
checa('"para nós" não fecha mais que duas frases', terminamIgual <= 2,
      `${terminamIgual} de 7`);

// e a abertura de cada frase também não pode ser sempre a mesma
const primeiras = AGENDA.map(d => d.frase.split(" ")[0].toLowerCase());
checa('as frases não começam todas pela mesma palavra',
      new Set(primeiras).size >= 5, primeiras.join(" "));
// as duas que ele escreveu, palavra por palavra
checa('segunda é a frase que ele escreveu',
      AGENDA[1].frase === 'que seja uma semana incrível para nós', AGENDA[1].frase);
checa('terça é a frase que ele escreveu',
      AGENDA[2].frase === 'um excelente dia para nós', AGENDA[2].frase);

for (const { dia, quando } of semanaDe('2026-12-06T12:00:00-03:00')) {
  if (dia.pecas === 0) continue;
  const abertura = roteiroDe(dia, quando).find(p => p.tipo === 'abertura');
  checa(`${dia.nome}: o card fecha com a frase do dia`,
        abertura.capa.chamada === dia.frase, abertura.capa.chamada);
}

console.log('PASSOU:'); ok.forEach(o => console.log('  ✓', o));
if (falhou.length) { console.log('FALHOU:'); falhou.forEach(f => console.log('  ✗', f)); }
console.log(`\n${ok.length}/${ok.length + falhou.length}`);
process.exit(falhou.length ? 1 : 0);
