// Generate the OG title glyphs from Noto Sans JP; run through run-playwright.cjs.
// Supply the Google Fonts NotoSansJP[wght].ttf as the first argument.
const fs = require('node:fs');
const { chromium } = require('playwright');

(async () => {
  const catalog = JSON.parse(fs.readFileSync('site/catalog.js', 'utf8').trim().replace(/^const gameCatalog = /, '').replace(/;$/, ''));
  const chars = [...new Set(Object.values(catalog).flatMap(item => [...item.title]))].sort();
  const font = fs.readFileSync(process.argv[2]).toString('base64');
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, headless: true });
  try {
    const page = await browser.newPage();
    const glyphs = await page.evaluate(async ({ chars, font }) => {
      const face = new FontFace('OGGlyphs', `url(data:font/ttf;base64,${font})`, { weight: '700' });
      document.fonts.add(await face.load());
      const canvas = document.createElement('canvas');
      canvas.width = 48; canvas.height = 60;
      const context = canvas.getContext('2d', { willReadFrequently: true });
      context.font = '700 46px OGGlyphs'; context.textBaseline = 'top';
      return Object.fromEntries(chars.map(char => {
        context.clearRect(0, 0, 48, 60);
        context.fillText(char, 1, 0);
        const rgba = context.getImageData(0, 0, 48, 60).data;
        let mask = '';
        for (let i = 3; i < rgba.length; i += 4) mask += String.fromCharCode(rgba[i]);
        return [char, btoa(mask)];
      }));
    }, { chars, font });
    fs.writeFileSync('ops/og-glyphs.json', JSON.stringify(glyphs) + '\n');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
