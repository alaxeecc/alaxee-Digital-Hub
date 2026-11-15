// Render each logo-concept SVG to PNG bitmaps: dark, light, and transparent (checker).
// Uses headless Chrome. Re-run after editing any SVG.
const { execFile } = require('child_process');
const fs = require('fs');
const path = require('path');

const CHROME = process.env.CHROME || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const DIR = __dirname;
const W = 320, DPR = 4; // final PNG = W*DPR px

const svgs = fs.readdirSync(DIR).filter(f => f.toLowerCase().endsWith('.svg') && !f.startsWith('_'));

const variants = [
  { key: 'dark', type: 'solid', bg: '#0a0c12', label: 'Dark' },
  { key: 'light', type: 'solid', bg: '#f2f3f7', label: 'Light' },
  { key: 'trans', type: 'checker', bg: '#0a0c12', label: 'Transparent' },
  { key: 'trans-light', type: 'checker', bg: '#ffffff', label: 'Transparent (light)' },
];

const checkerCss = (dark) => {
  const a = dark ? '#161922' : '#e6e8ee';
  const b = dark ? '#0a0c12' : '#ffffff';
  return `background-color:${b};` +
    `background-image:linear-gradient(45deg ${a} 25%,transparent 25%),linear-gradient(-45deg ${a} 25%,transparent 25%),` +
    `linear-gradient(45deg,transparent 75% ${a}),linear-gradient(-45deg,transparent 75% ${a});` +
    `background-size:24px 24px;background-position:0 0,0 12px,12px -12px,-12px 0;`;
};

const page = (svgBody, v) => {
  const style = v.type === 'checker' ? checkerCss(v.key === 'trans' || v.key === 'trans-light') : `background-color:${v.bg};`;
  return `<!doctype html><html><head<meta charset="utf-8"><style>html,body{margin:0;height:100%;overflow:hidden;}${style}
    .stage{width:100%;height:100%;display:flex;align-items:center;justify-content:center;} .stage svg{width:232px;height:232px;display:block;} </style></head>` +
    `<body><div class="stage">${svgBody.replace(/^\s*<svg[^>]*>/, '<svg').replace(/<\/svg>\s*$/, '</svg></div></body></html>'>`;
};

function shot(htmlFile, outFile) {
  return new Promise((resolve) => {
    execFile(CHROME,
      ['--headless=new', '--no-sandbox', '--disable-gpu', '--hide-scrollbars',
       `--force-device-scale-factor=${DPR}`, `--window-size=${W},${W}`,
       `--screenshot=${outFile}`, `file://${htmlFile.replace(/\\/g, '/')}`],
      { timeout: 25000 }, (err, stdout, stderr) => {
        if (err) { console.error('CHROME ERR (likely still shutting down):', stderr.trim()); }
        resolve();
      });
  });
}

(async () => {
  const wdir = path.join(DIR, '_w');
  fs.mkdirSync(wdir, { recursive: true });
  let n = 0;
  for (const svg of svgs) {
    const base = svg.slice(0, -4);
    const svgBody = fs.readFileSync(path.join(DIR, svg), 'utf8');
    for (const v of variants) {
      const htmlFile = path.join(wdir, `${base}_${v.key}.html`);
      fs.writeFileSync(htmlFile, page(svgBody, v));
      const outFile = path.join(DIR, `${base}-${v.key}.png`);
      await shot(htmlFile, outFile);
      n++;
    }
  }
  fs.rmSync(wdir, { recursive: true, force: true });
  console.log(`Rendered ${n} PNGs (${svgs.length} SVGs x ${variants.length} variants).`);
})();
