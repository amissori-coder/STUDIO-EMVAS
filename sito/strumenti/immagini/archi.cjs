// Veduta dal basso di una facciata ad archi, in prospettiva; poi tinta e grana con finisci.py
//   node archi.cjs archi.png && python3 finisci.py archi.png ../../risorse/img/archi.jpg   (servono Playwright, Pillow e numpy)
const { chromium } = require("playwright");
const g = (v) => { const n = Math.round(v * 255); return `rgb(${n},${n},${n})`; };
function facciata({ righe, colonne, luce, rivela }) {
  const cw = 260, ch = 470, W = cw * colonne, H = ch * righe + 60;
  let s = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><defs>
  <linearGradient id="vuoto" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${g(0.02)}"/><stop offset="1" stop-color="${g(luce * 0.2)}"/></linearGradient>
  <linearGradient id="muro" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${g(luce * 0.98)}"/><stop offset="1" stop-color="${g(luce * 0.84)}"/></linearGradient>
  <filter id="pietra" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.012 0.05" numOctaves="3" seed="7"/><feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0.5 0.5 0 0 -0.42"/></filter>
  </defs><rect width="${W}" height="${H}" fill="url(#muro)"/><rect width="${W}" height="${H}" filter="url(#pietra)" opacity="0.5"/>`;
  for (let r = 0; r < righe; r++) for (let c = 0; c < colonne; c++) {
    const x = c * cw + 50, yb = 60 + r * ch + ch - 44, yt = yb - 250, R = 80, ow = 160;
    const arco = (dx, dy) => `M${x + dx},${yb + dy + 2}V${yt + dy}A${R},${R} 0 0 1 ${x + ow + dx},${yt + dy}V${yb + dy + 2}Z`;
    // l'apertura: prima lo spessore del muro (stipite lontano e intradosso), poi il vuoto spostato
    s += `<path d="${arco(0, 0)}" fill="${g(luce * rivela)}"/><clipPath id="c${r}_${c}"><path d="${arco(0, 0)}"/></clipPath><path d="${arco(-34, 26)}" fill="url(#vuoto)" clip-path="url(#c${r}_${c})"/>`;
    s += `<path d="M${x},${yb}h${ow}" stroke="${g(luce * 0.55)}" stroke-width="5"/>`;
  }
  for (let r = 0; r <= righe; r++) { const y = 60 + r * ch - 30; s += `<rect x="0" y="${y}" width="${W}" height="16" fill="${g(Math.min(1, luce * 1.08))}"/><rect x="0" y="${y + 16}" width="${W}" height="22" fill="${g(luce * 0.5)}" opacity="0.75"/>`; }
  for (let c = 1; c < colonne; c++) s += `<path d="M${c * cw},0V${H}" stroke="${g(luce * 0.7)}" stroke-width="2" opacity="0.5"/>`;
  return s + "</svg>";
}
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 2000, height: 2400 } });
  const V = JSON.parse(process.argv[3] || "{}"), o = Object.assign({ rx: 16, ry: 34, left: -900, top: -800, per: 1500, po: "60% 100%", fb: false }, V);
  const A = facciata({ righe: 7, colonne: 10, luce: 0.9, rivela: 0.5 }), B = facciata({ righe: 7, colonne: 8, luce: 0.3, rivela: 0.62 });
  await p.setContent(`<style>*{margin:0}body{width:2000px;height:2400px;overflow:hidden;background:linear-gradient(200deg,${g(0.36)} 0%,${g(0.58)} 55%,${g(0.8)} 100%)}
  .scena{position:absolute;inset:0;perspective:${o.per}px;perspective-origin:${o.po}}
  .palazzo{position:absolute;left:${o.left}px;top:${o.top}px;transform-style:preserve-3d;transform:rotateX(${o.rx}deg) rotateY(${o.ry}deg)}
  .f{position:absolute;left:0;top:0;transform-origin:0 0}.b{transform:rotateY(${o.by ?? 90}deg)}</style>
  <div class="scena"><div class="palazzo"><div class="f a">${A}</div>${o.fb ? `<div class="f b">${B}</div>` : ""}</div></div>`);
  await p.waitForTimeout(400); await p.screenshot({ path: process.argv[2] || "archi-grezzo.png" }); await b.close();
})();
