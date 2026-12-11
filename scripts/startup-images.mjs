/**
 * Renders the iOS launch images ("apple-touch-startup-image") for the web app
 * and writes the matching <link> tags into public/index.html.
 *
 * A home-screen web app on iPhone shows its launch image from the instant the
 * icon is tapped until the page paints. Without one it shows a blank screen.
 * Each image here is the HTML splash in index.html, drawn by a real browser at
 * the device's exact size, so the hand-over from image to page is invisible.
 *
 * Run after changing the splash (colours, mark, size):
 *
 *   npx -y -p playwright@1.63.0 node scripts/startup-images.mjs
 *
 * or, with Playwright installed somewhere else, point at it:
 *
 *   PLAYWRIGHT_MODULE=/path/to/node_modules/playwright/index.mjs node scripts/startup-images.mjs
 *
 * iOS reads launch images when the app is added to the Home Screen, so an
 * existing install picks up new ones after being removed and added again.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, 'public', 'splash');
const indexHtml = path.join(root, 'public', 'index.html');

/** Portrait CSS size and pixel ratio of every iPhone and iPad that can install a web app. */
const DEVICES = [
  // iPhone
  [440, 956, 3], // 16 Pro Max, 17 Pro Max
  [430, 932, 3], // 14 Pro Max, 15 Plus / Pro Max, 16 Plus
  [428, 926, 3], // 12 / 13 Pro Max, 14 Plus
  [420, 912, 3], // Air
  [414, 896, 3], // XS Max, 11 Pro Max
  [414, 896, 2], // XR, 11
  [414, 736, 3], // 6s / 7 / 8 Plus
  [402, 874, 3], // 16 Pro, 17, 17 Pro
  [393, 852, 3], // 14 Pro, 15, 15 Pro, 16
  [390, 844, 3], // 12, 13, 14, 16e
  [375, 812, 3], // X, XS, 11 Pro, 12 / 13 mini
  [375, 667, 2], // 6s / 7 / 8, SE 2nd / 3rd gen
  [320, 568, 2], // SE 1st gen
  // iPad
  [1032, 1376, 2], // Pro 13" (M4)
  [1024, 1366, 2], // Pro 12.9"
  [834, 1210, 2], // Pro 11" (M4)
  [834, 1194, 2], // Pro 11"
  [834, 1112, 2], // Air 10.5"
  [820, 1180, 2], // Air, 10th gen
  [810, 1080, 2], // 9th gen
  [768, 1024, 2], // mini 5th gen and older
  [744, 1133, 2], // mini 6th gen
];

/**
 * Must match #paisa-splash in public/index.html, which is always dark (as the
 * native splash is). One image per device, with no colour-scheme condition:
 * iOS does not reliably honour prefers-color-scheme in launch-image media
 * queries, and when no query matches it shows a blank screen instead.
 */
const SCHEMES = {
  dark: '#0e1013',
};

const MARK_SVG = `<svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg" width="76" height="76">
  <rect width="64" height="64" fill="#34A97D" />
  <g fill="#04130D" transform="translate(17 17)">
    <rect x="0" y="0" width="18.5" height="6" />
    <path d="M18.5 0A11.5 11.5 0 0 1 18.5 23V17A5.5 5.5 0 0 0 18.5 6Z" />
    <rect x="6.5" y="17" width="12" height="6" />
    <rect x="6.5" y="0" width="6" height="30" />
    <rect x="0" y="8.5" width="9.5" height="6" />
  </g>
</svg>`;

const page = (background) => `<!doctype html><html><head><style>
  html, body { margin: 0; height: 100%; background: ${background}; }
  body { display: flex; align-items: center; justify-content: center; }
  .mark { width: 76px; height: 76px; border-radius: 18px; overflow: hidden; }
  svg { display: block; }
</style></head><body><div class="mark">${MARK_SVG}</div></body></html>`;

async function loadPlaywright() {
  const specifier = process.env.PLAYWRIGHT_MODULE
    ? pathToFileURL(path.resolve(process.env.PLAYWRIGHT_MODULE)).href
    : 'playwright';
  try {
    return await import(specifier);
  } catch {
    console.error(
      'Playwright is not installed in this project. Run:\n' +
        '  npx -y -p playwright@1.63.0 node scripts/startup-images.mjs\n' +
        'or set PLAYWRIGHT_MODULE to an installed playwright/index.mjs.',
    );
    process.exit(1);
  }
}

const { chromium } = await loadPlaywright();
const browser = await chromium.launch();
await mkdir(outDir, { recursive: true });

const links = [];
for (const [scheme, background] of Object.entries(SCHEMES)) {
  for (const [width, height, ratio] of DEVICES) {
    const context = await browser.newContext({
      viewport: { width, height },
      deviceScaleFactor: ratio,
    });
    const tab = await context.newPage();
    await tab.setContent(page(background));
    const name = `${scheme}-${width * ratio}x${height * ratio}.png`;
    await tab.screenshot({ path: path.join(outDir, name) });
    await context.close();

    links.push(
      `    <link rel="apple-touch-startup-image" href="/splash/${name}" media="screen and (device-width: ${width}px) and (device-height: ${height}px) and (-webkit-device-pixel-ratio: ${ratio}) and (orientation: portrait)" />`,
    );
  }
}
await browser.close();

const html = await readFile(indexHtml, 'utf8');
const start = '<!-- startup-images:start -->';
const end = '<!-- startup-images:end -->';
const from = html.indexOf(start);
const to = html.indexOf(end);
if (from < 0 || to < 0) {
  console.error(`Markers ${start} / ${end} not found in public/index.html`);
  process.exit(1);
}
const updated = `${html.slice(0, from + start.length)}\n${links.join('\n')}\n    ${html.slice(to)}`;
await writeFile(indexHtml, updated);
console.log(`Wrote ${links.length} launch images to public/splash and linked them in index.html`);
