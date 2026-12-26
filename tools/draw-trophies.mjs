// Draws the small pictures of the trophies into src/ui/trophies/, from src/scene/trophy.ts. Run by hand after a change there:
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
// For 52 px, on screens of two and of three pixels to one.
for (const scale of [2, 3]) {
  const looks = ['outline', 'bronze', 'silver', 'gold'];
  const pictures = await page.evaluate(async ([looks, size]) => {
    const { trophyPictures } = await import('/src/scene/trophy.ts');
    return Promise.all(trophyPictures(looks, size).map(async (address) => {
      const image = new Image();
      image.src = address;
      await image.decode();
      const canvas = Object.assign(document.createElement('canvas'), { width: size, height: size });
      canvas.getContext('2d').drawImage(image, 0, 0);
      return canvas.toDataURL('image/webp', 0.9).split(',')[1];
    }));
  }, [looks, 52 * scale]);
  pictures.forEach((data, i) => writeFileSync(new URL(`${looks[i]}-${scale}x.webp`, out), Buffer.from(data, 'base64')));
}
await browser.close();
