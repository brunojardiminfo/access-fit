import { chromium } from 'playwright';
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
const pg = await (await b.newContext({ viewport: { width: 1280, height: 1900 } })).newPage();
await pg.goto('https://accessfit.com.br/produtos/short-aline', { waitUntil: 'networkidle', timeout: 60000 });
await pg.waitForTimeout(2000);
const pills = await pg.$$('button');
for (const p of pills) { if (await p.$('span[aria-hidden]')) { await p.click(); break; } }
await pg.waitForTimeout(1200);
const r = await pg.evaluate(() => {
  const botoes = [...document.querySelectorAll('button')];
  const tam = botoes.filter(x => !x.querySelector('span[aria-hidden]') && /^(P|M|G|GG|U|Único|P\/M|G\/GG)$/i.test(x.innerText.trim()));
  return tam.map(t => ({ nome: t.innerText.trim(), op: getComputedStyle(t).opacity, risco: getComputedStyle(t).textDecorationLine, off: t.disabled }));
});
console.log('tamanhos depois de escolher a cor:');
r.forEach(t => console.log(`  ${t.nome.padEnd(8)} opacidade ${t.op}  ${t.risco}  ${t.off ? 'DESABILITADO' : ''}`));
await b.close();
