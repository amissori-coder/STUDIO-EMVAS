// Altre vedute: facciata moderna a griglia, portico con colonne, scala a chiocciola.
//   node scene.cjs griglia|portico|scala uscita.png && python3 finisci.py uscita.png ../../risorse/img/nome.jpg
// La griglia pubblicata è specchiata, per avere il palazzo a destra.
const { chromium } = require("playwright");
const g = (v) => { const n = Math.round(Math.max(0, Math.min(1, v)) * 255); return `rgb(${n},${n},${n})`; };
let seme = 5; const caso = () => (seme = (seme * 16807) % 2147483647) / 2147483647;
const PIETRA = `<filter id="pietra" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.012 0.05" numOctaves="3" seed="7"/><feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0.5 0.5 0 0 -0.42"/></filter>`;

function griglia({ righe, colonne, luce }) {
  const cw = 200, ch = 290, W = cw * colonne, H = ch * righe;
  let s = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><defs>${PIETRA}
  <linearGradient id="vetro" x1="0" y1="0" x2="0.35" y2="1"><stop offset="0" stop-color="${g(luce * 0.62)}"/><stop offset="0.5" stop-color="${g(luce * 0.2)}"/><stop offset="1" stop-color="${g(luce * 0.07)}"/></linearGradient></defs>
  <rect width="${W}" height="${H}" fill="${g(luce * 0.9)}"/><rect width="${W}" height="${H}" filter="url(#pietra)" opacity="0.35"/>`;
  for (let r = 0; r < righe; r++) for (let c = 0; c < colonne; c++) {
    const x = c * cw + 26, y = r * ch + 30, w = cw - 52, h = ch - 60, t = caso();
    // lo spessore del telaio (lato lontano e lato alto), poi il vetro, ogni tanto una tenda
    s += `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${g(luce * 0.48)}"/><rect x="${x}" y="${y + 20}" width="${w - 22}" height="${h - 20}" fill="url(#vetro)"/>`;
    if (t < 0.16) s += `<rect x="${x}" y="${y + 20}" width="${w - 22}" height="${(h - 20) * (0.3 + 0.5 * caso())}" fill="${g(luce * 0.55)}" opacity="0.55"/>`;
  }
  return s + "</svg>";
}

async function prospettiva(p, facce, o) {
  await p.setContent(`<style>*{margin:0}body{width:2000px;height:2400px;overflow:hidden;background:linear-gradient(${o.cielo || 200}deg,${g(0.34)} 0%,${g(0.56)} 55%,${g(0.8)} 100%)}
  .scena{position:absolute;inset:0;perspective:${o.per}px;perspective-origin:${o.po}}
  .palazzo{position:absolute;left:${o.left}px;top:${o.top}px;transform-style:preserve-3d;transform:rotateX(${o.rx}deg) rotateY(${o.ry}deg)}
  .f{position:absolute;left:0;top:0;transform-origin:0 0}.b{transform:rotateY(${o.by}deg)}</style>
  <div class="scena"><div class="palazzo"><div class="f a">${facce[0]}</div>${facce[1] ? `<div class="f b">${facce[1]}</div>` : ""}</div></div>`);
}

// Portico: pavimento, colonne a sinistra, muro a destra, soffitto; il sole entra tra le colonne
async function portico(p) {
  const N = 12, passo = 620, alt = 1700, larg = 1500, prof = N * passo;
  const colonna = `<svg xmlns="http://www.w3.org/2000/svg" width="230" height="${alt}" viewBox="0 0 230 ${alt}"><defs><linearGradient id="f" x1="0" x2="1"><stop offset="0" stop-color="${g(0.5)}"/><stop offset="0.22" stop-color="${g(0.96)}"/><stop offset="0.55" stop-color="${g(0.72)}"/><stop offset="1" stop-color="${g(0.16)}"/></linearGradient><linearGradient id="k" x1="0" x2="1"><stop offset="0" stop-color="${g(0.6)}"/><stop offset="0.3" stop-color="${g(0.98)}"/><stop offset="1" stop-color="${g(0.22)}"/></linearGradient></defs>
  <rect x="35" y="70" width="160" height="${alt - 150}" fill="url(#f)"/><rect x="0" y="0" width="230" height="46" fill="url(#k)"/><rect x="16" y="46" width="198" height="28" fill="url(#k)"/><rect x="16" y="${alt - 84}" width="198" height="30" fill="url(#k)"/><rect x="0" y="${alt - 54}" width="230" height="54" fill="url(#k)"/>
  ${[0.2, 0.34, 0.48, 0.62, 0.76].map((x) => `<path d="M${35 + 160 * x},74V${alt - 84}" stroke="${g(0.3)}" stroke-width="3" opacity="0.35"/>`).join("")}</svg>`;
  // ombre delle colonne sul pavimento: strisce oblique che partono da ogni colonna
  let ombre = ""; for (let k = 0; k < N; k++) { const y = prof - k * passo - 140; ombre += `<polygon points="60,${y} 290,${y} ${larg},${y - 520} ${larg},${y - 760}" fill="${g(0.2)}" opacity="0.78"/>`; }
  const pavimento = `<svg xmlns="http://www.w3.org/2000/svg" width="${larg}" height="${prof}" viewBox="0 0 ${larg} ${prof}"><defs>${PIETRA}</defs><rect width="${larg}" height="${prof}" fill="${g(0.86)}"/>${Array.from({ length: Math.ceil(prof / 310) }, (_, i) => `<path d="M0,${i * 310}H${larg}" stroke="${g(0.6)}" stroke-width="3" opacity="0.5"/>`).join("")}${[1, 2, 3, 4].map((i) => `<path d="M${i * 300},0V${prof}" stroke="${g(0.6)}" stroke-width="3" opacity="0.5"/>`).join("")}${ombre}<rect width="${larg}" height="${prof}" filter="url(#pietra)" opacity="0.4"/></svg>`;
  let muroOmbre = ""; for (let k = 0; k < N; k++) { const x = prof - k * passo - 140 - 520; muroOmbre += `<polygon points="${x},${alt} ${x - 240},${alt} ${x - 620},0 ${x - 380},0" fill="${g(0.2)}" opacity="0.6"/>`; }
  const muro = `<svg xmlns="http://www.w3.org/2000/svg" width="${prof}" height="${alt}" viewBox="0 0 ${prof} ${alt}"><defs>${PIETRA}</defs><rect width="${prof}" height="${alt}" fill="${g(0.74)}"/>${muroOmbre}<rect y="${alt - 150}" width="${prof}" height="150" fill="${g(0.5)}" opacity="0.35"/><rect width="${prof}" height="${alt}" filter="url(#pietra)" opacity="0.45"/></svg>`;
  const soffitto = `<svg xmlns="http://www.w3.org/2000/svg" width="${larg + 230}" height="${prof}" viewBox="0 0 ${larg + 230} ${prof}"><rect width="${larg + 230}" height="${prof}" fill="${g(0.2)}"/>${Array.from({ length: N + 1 }, (_, i) => `<rect x="0" y="${prof - i * passo - 250}" width="${larg + 230}" height="70" fill="${g(0.1)}"/>`).join("")}</svg>`;
  // il piazzale fuori dal portico, in pieno sole
  const fuori = `<svg xmlns="http://www.w3.org/2000/svg" width="3200" height="${prof}" viewBox="0 0 3200 ${prof}"><defs>${PIETRA}</defs><rect width="3200" height="${prof}" fill="${g(0.95)}"/>${Array.from({ length: Math.ceil(prof / 620) }, (_, i) => `<path d="M0,${i * 620}H3200" stroke="${g(0.72)}" stroke-width="3" opacity="0.4"/>`).join("")}<rect width="3200" height="${prof}" filter="url(#pietra)" opacity="0.3"/></svg>`;
  let col = ""; for (let k = 0; k < N; k++) col += `<div class="c" style="transform:translate3d(-230px,${-alt}px,${-k * passo - 140}px)">${colonna}</div>`;
  await p.setContent(`<style>*{margin:0}body{width:2000px;height:2400px;overflow:hidden;background:linear-gradient(180deg,${g(0.62)} 0%,${g(0.9)} 70%,${g(0.98)} 100%)}
  .scena{position:absolute;inset:0;perspective:1700px;perspective-origin:58% 62%}
  .mondo{position:absolute;left:560px;top:2080px;transform-style:preserve-3d;transform:translateZ(1050px)}
  .mondo>*{position:absolute;left:0;top:0;transform-origin:0 0}
  .pav{transform:translate3d(0,0,${-prof}px) rotateX(90deg);transform-origin:0 0}
  .fuori{transform:translate3d(-3200px,0,${-prof}px) rotateX(90deg);transform-origin:0 0}
  .muro{transform:translate3d(${larg}px,${-alt}px,0) rotateY(90deg)}
  .sof{transform:translate3d(-230px,${-alt}px,${-prof}px) rotateX(90deg)}</style>
  <div class="scena"><div class="mondo"><div class="fuori">${fuori}</div><div class="pav">${pavimento}</div><div class="muro">${muro}</div><div class="sof">${soffitto}</div>${col}</div></div>`);
}

// Scala a chiocciola vista dal basso: i giri più lontani sono più piccoli e più scuri
async function scala(p) {
  const W = 2000, H = 2400, cx = 1010, cy = 1150, giri = 5.2, perGiro = 22, n = Math.round(giri * perGiro);
  let s = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><defs><radialGradient id="pozzo"><stop offset="0" stop-color="${g(1)}"/><stop offset="0.5" stop-color="${g(0.9)}"/><stop offset="1" stop-color="${g(0.55)}"/></radialGradient></defs><rect width="${W}" height="${H}" fill="${g(0.1)}"/><circle cx="${cx}" cy="${cy}" r="330" fill="url(#pozzo)"/>`;
  const P = (r, a) => `${(cx + r * Math.cos(a)).toFixed(1)},${(cy + r * Math.sin(a) * 0.94).toFixed(1)}`;
  for (let i = 0; i < n; i++) {
    const a0 = -Math.PI / 2 + (i / perGiro) * 2 * Math.PI, a1 = a0 + (2 * Math.PI) / perGiro * 1.02, k = i / n;
    const R = 150 * Math.exp(k * 2.55), r = R * 0.5, lontano = 0.3 + 0.7 * k;
    const luce = (0.55 + 0.4 * Math.cos(a0 - 0.9)) * lontano;
    s += `<polygon points="${P(r, a0)} ${P(R, a0)} ${P(R, a1)} ${P(r, a1)}" fill="${g(0.12 + 0.82 * luce)}"/>`;
    s += `<polygon points="${P(r, a0)} ${P(R, a0)} ${P(R, a0 + 0.035)} ${P(r, a0 + 0.035)}" fill="${g(0.05 + 0.25 * luce)}"/>`;
    s += `<polygon points="${P(R, a0)} ${P(R * 1.075, a0)} ${P(R * 1.075, a1)} ${P(R, a1)}" fill="${g(0.03 + 0.2 * luce)}"/><polygon points="${P(r * 0.93, a0)} ${P(r, a0)} ${P(r, a1)} ${P(r * 0.93, a1)}" fill="${g(0.9 * lontano + 0.05)}"/>`;
  }
  await p.setContent(`<style>*{margin:0}body{background:#000}</style>${s}</svg>`);
}

(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 2000, height: 2400 } }); const [, , quale, esce] = process.argv;
  if (quale === "griglia") await prospettiva(p, [griglia({ righe: 13, colonne: 13, luce: 0.92 })], { rx: 17, ry: 36, left: -1050, top: -1150, per: 1500, po: "62% 100%", by: 90, cielo: 200 });
  if (quale === "portico") await portico(p);
  if (quale === "scala") await scala(p);
  await p.waitForTimeout(500); await p.screenshot({ path: esce }); await b.close();
})();
