/**
 * Resolve "@/..." como o Next resolve, e completa a extensão.
 *
 * É o que permite testar a regra da agenda SEM navegador. A tela só sabe
 * mostrar o dia de hoje — não dá para pedir a ela "e na quarta?" — e a regra
 * do lembrete do vale é justamente sobre dias da semana. Sem isto, a única
 * forma de testar seria esperar a quarta chegar.
 */
import { pathToFileURL, fileURLToPath } from 'node:url';
import { resolve as juntar, dirname } from 'node:path';
import { existsSync } from 'node:fs';

/** A raiz do projeto, achada a partir deste arquivo: não depende do cwd. */
const RAIZ = juntar(dirname(fileURLToPath(import.meta.url)), '..');

const completar = (base) => {
  for (const ext of ['', '.ts', '.tsx', '/index.ts']) {
    if (existsSync(base + ext)) return base + ext;
  }
  return base;
};

export async function resolve(spec, ctx, next) {
  if (spec.startsWith('@/')) {
    const alvo = completar(juntar(RAIZ, 'src', spec.slice(2)));
    return next(pathToFileURL(alvo).href, ctx);
  }
  if ((spec.startsWith('./') || spec.startsWith('../')) && ctx.parentURL?.endsWith('.ts')) {
    const pai = new URL('.', ctx.parentURL).pathname;
    const alvo = completar(juntar(pai, spec));
    if (existsSync(alvo)) return next(pathToFileURL(alvo).href, ctx);
  }
  return next(spec, ctx);
}
