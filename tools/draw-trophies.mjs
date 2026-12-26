// Draws the pictures of the trophies into src/ui/trophies/, from src/scene/trophy.ts. Run by hand after a change there:
//   npx vite --port 5199 &   node tools/draw-trophies.mjs <path of the playwright package> http://localhost:5199/
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const [, , playwright, address] = process.argv;
const { chromium } = createRequire(import.meta.url)(playwright);
const out = new URL('../src/ui/trophies/', import.meta.url);
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage();
await page.goto(address);
mkdirSync(out, { recursive: true });
/** Files `name` of these looks, `size` pixels wide and high. */
async function draw(looks, size, name) {
  const pictures = await page.evaluate(async ([looks, size]) => {
    const { trophyPictures } = await import('/src/scene/trophy.ts');
    return trophyPictures(looks, size);
  }, [looks, size]);
  pictures.forEach((data, i) => writeFileSync(new URL(`${looks[i]}-${name}.webp`, out), Buffer.from(data.split(',')[1], 'base64')));
}
// For 52 px, on screens of two and of three pixels to one; the large ones for up to 380 px.
for (const scale of [2, 3]) await draw(['outline', 'bronze', 'silver', 'gold'], 52 * scale, `${scale}x`);
await draw(['bronze', 'silver', 'gold'], 960, 'large');
await browser.close();
