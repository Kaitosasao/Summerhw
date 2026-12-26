// Draws the app icon and saves every size the phone asks for.
// Run by hand after a design change: node tools/make-icons.cjs
const { join } = require('node:path');
const { chromium } = require('playwright');

const plate = (x, w, h, color) =>
  `<rect x="${x}" y="${256 - h / 2}" width="${w}" height="${h}" rx="13" fill="${color}"/>`;
const mark = `
  <rect x="0" y="243" width="150" height="26" fill="#a9afb4"/>
  <rect x="150" y="205" width="24" height="102" rx="8" fill="#d6dadd"/>
  ${plate(182, 62, 330, '#d8363a')}
  ${plate(252, 56, 330, '#2f6fd8')}
  ${plate(316, 42, 262, '#efb300')}
  <rect x="366" y="234" width="82" height="44" rx="8" fill="#d6dadd"/>`;
const svg = (scale) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <rect width="512" height="512" fill="#15171a"/>
  <g transform="translate(256 256) scale(${scale}) translate(-256 -256)">
    <rect x="-300" y="243" width="310" height="26" fill="#a9afb4"/>${mark}
  </g></svg>`;

(async () => {
  const browser = await chromium.launch();
  for (const [name, size, scale] of [
    ['apple-touch-icon', 180, 1],
    ['icon-192', 192, 1],
    ['icon-512', 512, 1],
    ['icon-maskable-512', 512, 0.8],
  ]) {
    const page = await browser.newPage({ viewport: { width: size, height: size } });
    await page.setContent(`<style>*{margin:0}svg{display:block;width:100vw;height:100vh}</style>${svg(scale)}`);
    await page.screenshot({ path: join(__dirname, '../public/icons', `${name}.png`) });
  }
  await browser.close();
})();
