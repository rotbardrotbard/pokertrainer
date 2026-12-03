// Генерация иконок Suited — 1-в-1 эмблема главного экрана:
// тёмный скруглённый квадрат с градиентом #262a30 → #0e0f12, золотая кайма
// border-gold/70 и золотой крест (lucide Club, заливка + тонкий хвост).
// Запуск: node scripts/gen-icons.mjs
//  - src/app/icon.svg            — фавикон вкладки браузера (скруглённый квадрат)
//  - public/icons/*.png          — apple-touch-icon 180, манифест 192/512
//                                  (полный залив фона: маску скругления накладывает ОС,
//                                   золотая кайма слегка утоплена, чтобы маска её не срезала)
import sharp from "sharp";
import { writeFileSync, mkdirSync } from "node:fs";
import path from "node:path";

const ROOT = path.resolve(process.cwd());

// Крест (клуба) — ровно тот же путь, что у lucide Club на главном экране (viewBox 24).
// Эмблема приложения рендерит его с fill="currentColor" и strokeWidth 0.8.
const CLUB_TREFOIL =
  "M17.28 9.05a5.5 5.5 0 1 0-10.56 0A5.5 5.5 0 1 0 12 17.66a5.5 5.5 0 1 0 5.28-8.6Z";
const CLUB_STEM = "M12 17.66L12 22";

// Пропорции эмблемы на главной (HomeView): плитка 76px, rounded-[22px], border-2,
// клуб w-10 h-10 (40/76 высоты квадрата 24-пиксельного вьюбокса).
const TILE = 76;
const RADIUS = 22 / TILE; // 0.289
const BORDER = 2 / TILE; // 0.026
const CLUB = 40 / TILE; // 0.526 — размер вьюбокса клуба относительно плитки

function clubGroup(size) {
  const k = (size * CLUB) / 24;
  // в приложении вьюбокс 24 центрируется в плитке — визуальный центр глифа
  // (y ≈ 12.8) оказывается чуть ниже геометрического центра; повторяем 1-в-1
  const tx = size / 2 - k * 12;
  const ty = size / 2 - k * 12;
  return `<g transform="translate(${tx.toFixed(3)} ${ty.toFixed(3)}) scale(${k.toFixed(5)})" fill="#d4af37" stroke="#d4af37" stroke-width="0.8" stroke-linecap="round">
    <path d="${CLUB_TREFOIL}"/>
    <path d="${CLUB_STEM}" fill="none"/>
  </g>`;
}

const DEFS = (size) => `
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="0" y2="${size}" gradientUnits="userSpaceOnUse">
      <stop offset="0" stop-color="#262a30"/>
      <stop offset="1" stop-color="#0e0f12"/>
    </linearGradient>
    <radialGradient id="glow" cx="0.5" cy="0.42" r="0.55">
      <stop offset="0" stop-color="#d4af37" stop-opacity="0.26"/>
      <stop offset="1" stop-color="#d4af37" stop-opacity="0"/>
    </radialGradient>
  </defs>`;

// rounded=true — фавикон вкладки: скруглённая плитка (как эмблема на странице).
// rounded=false — полный залив под маски iOS/Android, кайма утоплена на 6%.
function emblemSvg(size, rounded) {
  const bw = BORDER * size;
  const rx = RADIUS * size;
  const inset = rounded ? 0 : 0.06 * size;
  const inner = size - 2 * inset;
  const glow = `<circle cx="${size / 2}" cy="${size * 0.42}" r="${size * 0.34}" fill="url(#glow)"/>`;
  const ring = rounded
    ? `<rect x="${(bw / 2).toFixed(2)}" y="${(bw / 2).toFixed(2)}" width="${(size - bw).toFixed(2)}" height="${(size - bw).toFixed(2)}" rx="${(rx - bw / 2).toFixed(2)}" fill="none" stroke="#d4af37" stroke-opacity="0.7" stroke-width="${bw.toFixed(2)}"/>`
    : `<rect x="${inset.toFixed(2)}" y="${inset.toFixed(2)}" width="${inner.toFixed(2)}" height="${inner.toFixed(2)}" rx="${(RADIUS * inner).toFixed(2)}" fill="none" stroke="#d4af37" stroke-opacity="0.7" stroke-width="${bw.toFixed(2)}"/>`;
  const bgRect = rounded
    ? `<rect width="${size}" height="${size}" rx="${rx.toFixed(2)}" fill="url(#bg)"/>`
    : `<rect width="${size}" height="${size}" fill="url(#bg)"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}">
  ${DEFS(size)}
  ${bgRect}
  ${ring}
  ${glow}
  ${clubGroup(size)}
</svg>`;
}

mkdirSync(path.join(ROOT, "public/icons"), { recursive: true });

// SVG-фавикон вкладки браузера — 1-в-1 эмблема главного экрана.
writeFileSync(path.join(ROOT, "src/app/icon.svg"), emblemSvg(64, true));
console.log("OK src/app/icon.svg (64, rounded, club-эмблема)");

// PNG: полный залив фона — маску скругления накладывает ОС.
const pngTargets = [
  ["public/icons/apple-touch-icon.png", 180],
  ["public/icons/icon-192.png", 192],
  ["public/icons/icon-512.png", 512],
];
for (const [file, size] of pngTargets) {
  const density = Math.ceil((72 * size) / 64);
  await sharp(Buffer.from(emblemSvg(size, false)), { density })
    .resize(size, size)
    .png()
    .toFile(path.join(ROOT, file));
  console.log(`OK ${file} ${size}x${size}`);
}
