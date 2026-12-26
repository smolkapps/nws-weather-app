import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const DIST = path.join(ROOT, 'dist');
const LOCALES_DIR = path.join(ROOT, 'src', 'i18n', 'locales');
const SITE_ORIGIN = 'https://nws-weather-app.apps.smolkin.org';
const POLICY_REVISION = '2026-12-26-v1';
const EXPECTED_UMAMI_SDK_SHA256 =
  '04af9d95b0c6a3a923fdfa6f2232c7f999c6474329857ac67831ea0fd091771a';

const LOCALES = [
  { code: 'en', nativeName: 'English', englishName: 'English (US)', dir: 'ltr', ogLocale: 'en_US' },
  { code: 'es', nativeName: 'Español', englishName: 'Spanish', dir: 'ltr', ogLocale: 'es_ES' },
  { code: 'es-MX', nativeName: 'Español (México)', englishName: 'Spanish (Mexico)', dir: 'ltr', ogLocale: 'es_MX' },
  { code: 'pt-BR', nativeName: 'Português (Brasil)', englishName: 'Portuguese (Brazil)', dir: 'ltr', ogLocale: 'pt_BR' },
  { code: 'fr', nativeName: 'Français', englishName: 'French', dir: 'ltr', ogLocale: 'fr_FR' },
  { code: 'de', nativeName: 'Deutsch', englishName: 'German', dir: 'ltr', ogLocale: 'de_DE' },
  { code: 'it', nativeName: 'Italiano', englishName: 'Italian', dir: 'ltr', ogLocale: 'it_IT' },
  { code: 'nl', nativeName: 'Nederlands', englishName: 'Dutch', dir: 'ltr', ogLocale: 'nl_NL' },
  { code: 'ja', nativeName: '日本語', englishName: 'Japanese', dir: 'ltr', ogLocale: 'ja_JP' },
  { code: 'ko', nativeName: '한국어', englishName: 'Korean', dir: 'ltr', ogLocale: 'ko_KR' },
  { code: 'zh-Hans', nativeName: '简体中文', englishName: 'Chinese (Simplified)', dir: 'ltr', ogLocale: 'zh_CN' },
  { code: 'zh-Hant', nativeName: '繁體中文（台灣）', englishName: 'Chinese (Traditional, Taiwan)', dir: 'ltr', ogLocale: 'zh_TW' },
  { code: 'ru', nativeName: 'Русский', englishName: 'Russian', dir: 'ltr', ogLocale: 'ru_RU' },
  { code: 'uk', nativeName: 'Українська', englishName: 'Ukrainian', dir: 'ltr', ogLocale: 'uk_UA' },
  { code: 'pl', nativeName: 'Polski', englishName: 'Polish', dir: 'ltr', ogLocale: 'pl_PL' },
  { code: 'tr', nativeName: 'Türkçe', englishName: 'Turkish', dir: 'ltr', ogLocale: 'tr_TR' },
  { code: 'ar', nativeName: 'العربية', englishName: 'Arabic', dir: 'rtl', ogLocale: 'ar_SA' },
  { code: 'he', nativeName: 'עברית', englishName: 'Hebrew', dir: 'rtl', ogLocale: 'he_IL' },
  { code: 'hi', nativeName: 'हिन्दी', englishName: 'Hindi', dir: 'ltr', ogLocale: 'hi_IN' },
  { code: 'id', nativeName: 'Bahasa Indonesia', englishName: 'Indonesian', dir: 'ltr', ogLocale: 'id_ID' },
  { code: 'vi', nativeName: 'Tiếng Việt', englishName: 'Vietnamese', dir: 'ltr', ogLocale: 'vi_VN' },
  { code: 'th', nativeName: 'ไทย', englishName: 'Thai', dir: 'ltr', ogLocale: 'th_TH' },
  { code: 'my', nativeName: 'မြန်မာ', englishName: 'Burmese', dir: 'ltr', ogLocale: 'my_MM' },
];

function escHtml(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function appUrl(code) {
  return code === 'en' ? `${SITE_ORIGIN}/` : `${SITE_ORIGIN}/${code}/`;
}

function privacyUrl(code) {
  return code === 'en' ? `${SITE_ORIGIN}/privacy.html` : `${SITE_ORIGIN}/${code}/privacy.html`;
}

function buildHreflangHtml(urlFn) {
  const lines = LOCALES.map(
    (l) => `    <link rel="alternate" hreflang="${l.code}" href="${urlFn(l.code)}" />`,
  );
  lines.push(`    <link rel="alternate" hreflang="x-default" href="${urlFn('en')}" />`);
  return lines.join('\n');
}

function buildHreflangXml(urlFn) {
  const lines = LOCALES.map(
    (l) => `    <xhtml:link rel="alternate" hreflang="${l.code}" href="${urlFn(l.code)}" />`,
  );
  lines.push(`    <xhtml:link rel="alternate" hreflang="x-default" href="${urlFn('en')}" />`);
  return lines.join('\n');
}

const enCatalog = JSON.parse(fs.readFileSync(path.join(LOCALES_DIR, 'en.json'), 'utf8'));
const requiredKeys = Object.keys(enCatalog);
const catalogs = {};
let totalMissing = 0;

for (const loc of LOCALES) {
  const p = path.join(LOCALES_DIR, `${loc.code}.json`);
  if (!fs.existsSync(p)) {
    throw new Error(`Missing locale catalog: ${p}`);
  }
  const cat = JSON.parse(fs.readFileSync(p, 'utf8'));
  if (cat._policyRevision !== POLICY_REVISION) {
    throw new Error(`Policy revision mismatch in ${loc.code}: ${cat._policyRevision}`);
  }
  for (const k of requiredKeys) {
    if (typeof cat[k] !== 'string' || !cat[k].trim()) {
      totalMissing += 1;
      console.error(`Missing key ${k} in ${loc.code}`);
    }
  }
  catalogs[loc.code] = cat;
}
if (totalMissing > 0) {
  throw new Error(`Aborting postbuild: totalMissing=${totalMissing}`);
}

const baseIndexHtml = fs.readFileSync(path.join(DIST, 'index.html'), 'utf8');
const basePrivacyHtml = fs.readFileSync(path.join(DIST, 'privacy.html'), 'utf8');
const appHreflangBlock = buildHreflangHtml(appUrl);
const privacyHreflangBlock = buildHreflangHtml(privacyUrl);

function renderLocalizedIndex(loc, cat) {
  let html = baseIndexHtml;
  html = html.replace(/<html\s+lang="en"\s+dir="ltr">/i, `<html lang="${loc.code}" dir="${loc.dir}">`);
  html = html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${escHtml(cat.metaTitle)}</title>`);
  html = html.replace(
    /<meta\s+name="description"\s+content="[^"]*"\s*\/>/i,
    `<meta name="description" content="${escHtml(cat.metaDescription)}" />`,
  );
  html = html.replace(
    /<link\s+rel="canonical"\s+href="[^"]*"\s*\/>/i,
    `<link rel="canonical" href="${appUrl(loc.code)}" />`,
  );
  html = html.replace(
    /<meta\s+property="og:locale"\s+content="[^"]*"\s*\/>/i,
    `<meta property="og:locale" content="${loc.ogLocale}" />`,
  );
  html = html.replace(
    /<meta\s+property="og:title"\s+content="[^"]*"\s*\/>/i,
    `<meta property="og:title" content="${escHtml(cat.ogTitle)}" />`,
  );
  html = html.replace(
    /<meta\s+property="og:description"\s+content="[^"]*"\s*\/>/i,
    `<meta property="og:description" content="${escHtml(cat.ogDescription)}" />`,
  );
  html = html.replace(
    /<meta\s+property="og:url"\s+content="[^"]*"\s*\/>/i,
    `<meta property="og:url" content="${appUrl(loc.code)}" />`,
  );
  html = html.replace(
    /<meta\s+property="og:image:alt"\s+content="[^"]*"\s*\/>/i,
    `<meta property="og:image:alt" content="${escHtml(cat.ogImageAlt)}" />`,
  );
  html = html.replace(
    /<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/>/i,
    `<meta name="twitter:title" content="${escHtml(cat.ogTitle)}" />`,
  );
  html = html.replace(
    /<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/>/i,
    `<meta name="twitter:description" content="${escHtml(cat.ogDescription)}" />`,
  );
  html = html.replace(
    /<meta\s+name="twitter:image:alt"\s+content="[^"]*"\s*\/>/i,
    `<meta name="twitter:image:alt" content="${escHtml(cat.ogImageAlt)}" />`,
  );
  html = html.replace('<!-- HREFLANG_LINKS -->', appHreflangBlock);
  html = html.replace(
    /<noscript>[\s\S]*?<\/noscript>/i,
    `<noscript><p style="font-family: system-ui, sans-serif; padding: 1.5rem; text-align: center">${escHtml(cat.noscriptText)} <a href="https://www.weather.gov">weather.gov</a></p></noscript>`,
  );
  return html;
}

function renderLocalizedPrivacy(loc, cat) {
  const governingBanner =
    loc.code === 'en'
      ? ''
      : `\n      <div class="governing-note"><p style="margin:0">${escHtml(cat.privacyGoverningNotice)} <a href="/privacy.html">${escHtml(cat.privacyEnglishLink)}</a>.</p></div>`;
  const returnHref = loc.code === 'en' ? '/' : `/${loc.code}/`;

  let html = basePrivacyHtml;
  html = html.replace(
    /<html\s+lang="en"\s+dir="ltr"\s+data-policy-revision="[^"]*">/i,
    `<html lang="${loc.code}" dir="${loc.dir}" data-policy-revision="${POLICY_REVISION}">`,
  );
  html = html.replace(
    /<link\s+rel="canonical"\s+href="[^"]*"\s*\/>/i,
    `<link rel="canonical" href="${privacyUrl(loc.code)}" />`,
  );
  html = html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${escHtml(cat.privacyTitle)}</title>`);
  html = html.replace('<!-- HREFLANG_LINKS -->', privacyHreflangBlock);
  html = html.replace(
    /<main>[\s\S]*?<\/main>/i,
    `<main>${governingBanner}
      <h1>${escHtml(cat.privacyHeading)}</h1>
      <h2>${escHtml(cat.privacySubheading)}</h2>
      <p>${escHtml(cat.privacyP1)}</p>
      <p>${escHtml(cat.privacyP2)}</p>
      <p>${escHtml(cat.privacyP3)}</p>
      <p>${escHtml(cat.privacyP4)}</p>
      <p><a href="${returnHref}">${escHtml(cat.privacyReturn)}</a></p>
    </main>`,
  );
  return html;
}

for (const loc of LOCALES) {
  const cat = catalogs[loc.code];
  const indexOut = renderLocalizedIndex(loc, cat);
  const privacyOut = renderLocalizedPrivacy(loc, cat);
  if (loc.code === 'en') {
    fs.writeFileSync(path.join(DIST, 'index.html'), indexOut, 'utf8');
    fs.writeFileSync(path.join(DIST, 'privacy.html'), privacyOut, 'utf8');
  } else {
    const dir = path.join(DIST, loc.code);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'index.html'), indexOut, 'utf8');
    fs.writeFileSync(path.join(dir, 'privacy.html'), privacyOut, 'utf8');
  }
}

// Generate merged sitemap.xml with full 23-locale hreflang + x-default + llms.txt
const appXmlAlternates = buildHreflangXml(appUrl);
const privacyXmlAlternates = buildHreflangXml(privacyUrl);
const urlEntries = [];
for (const loc of LOCALES) {
  urlEntries.push(`  <url>\n    <loc>${appUrl(loc.code)}</loc>\n${appXmlAlternates}\n    <changefreq>daily</changefreq>\n    <priority>${loc.code === 'en' ? '1.0' : '0.9'}</priority>\n  </url>`);
}
for (const loc of LOCALES) {
  urlEntries.push(`  <url>\n    <loc>${privacyUrl(loc.code)}</loc>\n${privacyXmlAlternates}\n    <changefreq>monthly</changefreq>\n    <priority>0.4</priority>\n  </url>`);
}
urlEntries.push(`  <url>\n    <loc>${SITE_ORIGIN}/llms.txt</loc>\n    <changefreq>monthly</changefreq>\n    <priority>0.5</priority>\n  </url>`);

const sitemapXml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urlEntries.join('\n')}\n</urlset>\n`;
fs.writeFileSync(path.join(DIST, 'sitemap.xml'), sitemapXml, 'utf8');

// Generate /llms.txt and /index.json machine-readable mirror
const llmsTxt = `# PlainWeather

> Free, keyless weather forecasts for the United States and NWS-covered U.S. territories straight from the U.S. National Weather Service (api.weather.gov), localized across 23 languages.

- Canonical URL: ${SITE_ORIGIN}/
- Structured JSON Mirror: ${SITE_ORIGIN}/index.json
- Geographic Coverage: United States (50 states & D.C.) and NWS-covered U.S. territories (Puerto Rico, U.S. Virgin Islands, Guam, Northern Mariana Islands) via NOAA / NWS \`api.weather.gov\`. Non-U.S. cities and territories without NWS gridpoint forecasts (such as American Samoa) are not covered.
- Geocoding: Built-in coordinates for major U.S./Puerto Rico quick-pick cities, direct \`lat,lon\` coordinates, Zippopotam.us (\`api.zippopotam.us\`) for 5-digit U.S. ZIP codes, and OpenStreetMap Nominatim (\`nominatim.openstreetmap.org\`) for city, territory, and street searches.
- Features: Current station observations, 12-hour collapsible local-timezone hourly forecast, 7-day outlook, severity-sorted NWS safety alerts (with failure notice if alerts cannot load), instant °F/mph and °C/km/h unit switching, contextual links to Kalshi daily high-temperature markets for seven supported U.S. cities (settled on The Weather Company data; reference only, no live prices or affiliation), URL-hash (#q=) sharing, automatic sample fallback on the default view when live requests fail, and manual sample preview from error states.
- Privacy Policy (${POLICY_REVISION}): ${SITE_ORIGIN}/privacy.html

## Localized Entry Points (23 Locales)
${LOCALES.map((l) => `- [${l.nativeName} — ${l.englishName} (${l.code})](${appUrl(l.code)}): ${catalogs[l.code].metaTitle}`).join('\n')}
`;
fs.writeFileSync(path.join(DIST, 'llms.txt'), llmsTxt, 'utf8');

const indexJson = {
  name: 'PlainWeather',
  canonicalUrl: `${SITE_ORIGIN}/`,
  llmsTxtUrl: `${SITE_ORIGIN}/llms.txt`,
  sitemapUrl: `${SITE_ORIGIN}/sitemap.xml`,
  policyRevision: POLICY_REVISION,
  coverage: {
    provider: 'U.S. National Weather Service (NOAA / api.weather.gov)',
    geocoders: ['OpenStreetMap Nominatim (nominatim.openstreetmap.org)', 'Zippopotam.us (api.zippopotam.us)'],
    regions: [
      'United States (50 states & D.C.)',
      'Puerto Rico',
      'U.S. Virgin Islands',
      'Guam',
      'Northern Mariana Islands',
    ],
    notes: 'Non-U.S. locations and territories without NWS gridpoint point forecasts (such as American Samoa) are not covered.',
    globalCoverage: false,
  },
  unitsSupported: ['F (mph)', 'C (km/h)'],
  locales: LOCALES.map((l) => ({
    code: l.code,
    nativeName: l.nativeName,
    englishName: l.englishName,
    dir: l.dir,
    url: appUrl(l.code),
    privacyUrl: privacyUrl(l.code),
    title: catalogs[l.code].metaTitle,
    description: catalogs[l.code].metaDescription,
  })),
};
fs.writeFileSync(path.join(DIST, 'index.json'), JSON.stringify(indexJson, null, 2) + '\n', 'utf8');

// Quality & security gates
const cssDir = path.join(DIST, 'assets');
const cssFiles = fs.existsSync(cssDir) ? fs.readdirSync(cssDir).filter((f) => f.endsWith('.css')) : [];
const combinedCss = cssFiles.map((f) => fs.readFileSync(path.join(cssDir, f), 'utf8')).join('\n');
if (!/prefers-color-scheme:\s*dark/i.test(combinedCss)) {
  throw new Error('CSS gate failed: shipped CSS lacks @media (prefers-color-scheme: dark)');
}

// Verify required static files
for (const reqFile of [
  '404.html',
  'robots.txt',
  'sitemap.xml',
  'llms.txt',
  'index.json',
  'manifest.webmanifest',
  'favicon.svg',
  'favicon.ico',
  'website-pageviews.js',
  'umami-pageview-sdk.js',
]) {
  if (!fs.existsSync(path.join(DIST, reqFile))) {
    throw new Error(`Required build file missing: dist/${reqFile}`);
  }
}

// Verify Umami SDK SHA-256 unchanged
const sdkHash = crypto
  .createHash('sha256')
  .update(fs.readFileSync(path.join(DIST, 'umami-pageview-sdk.js')))
  .digest('hex');
if (sdkHash !== EXPECTED_UMAMI_SDK_SHA256) {
  throw new Error(`Umami SDK SHA-256 mismatch: got ${sdkHash}`);
}

// Verify PNG dimensions and opaque RGB (colorType === 2)
const PNG_SPECS = [
  ['og.png', 1200, 630],
  ['apple-touch-icon.png', 180, 180],
  ['icons/icon-192.png', 192, 192],
  ['icons/icon-512.png', 512, 512],
  ['icons/icon-maskable-512.png', 512, 512],
];
for (const [rel, expW, expH] of PNG_SPECS) {
  const full = path.join(DIST, rel);
  if (!fs.existsSync(full)) throw new Error(`Missing PNG asset: dist/${rel}`);
  const buf = fs.readFileSync(full);
  if (buf.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a') {
    throw new Error(`Invalid PNG signature: dist/${rel}`);
  }
  const w = buf.readUInt32BE(16);
  const h = buf.readUInt32BE(20);
  const colorType = buf.readUInt8(25);
  if (w !== expW || h !== expH) {
    throw new Error(`PNG dimension mismatch for dist/${rel}: got ${w}x${h}, expected ${expW}x${expH}`);
  }
  if (colorType !== 2) {
    throw new Error(`PNG must be opaque RGB (colorType=2) for dist/${rel}: got colorType=${colorType}`);
  }
}

// Verify manifest JSON + icons
const manifest = JSON.parse(fs.readFileSync(path.join(DIST, 'manifest.webmanifest'), 'utf8'));
for (const icon of manifest.icons || []) {
  const iconPath = path.join(DIST, String(icon.src || '').replace(/^\//, ''));
  if (!fs.existsSync(iconPath)) {
    throw new Error(`Manifest icon missing in dist: ${icon.src}`);
  }
}

function walkHtml(dir, acc = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkHtml(full, acc);
    else if (entry.name.endsWith('.html')) acc.push(full);
  }
  return acc;
}

for (const htmlFile of walkHtml(DIST)) {
  const raw = fs.readFileSync(htmlFile, 'utf8');
  const relFile = path.relative(DIST, htmlFile);
  const doctypes = raw.match(/<!doctype\s+html>/gi) || [];
  if (doctypes.length !== 1) {
    throw new Error(`Expected exactly 1 <!doctype html> in ${relFile}, got ${doctypes.length}`);
  }
  if (/smolkapps\.github\.io|geocoding\.geo\.census\.gov/i.test(raw)) {
    throw new Error(`Stale URL reference in ${relFile}`);
  }
  if (relFile !== '404.html') {
    if (/<meta\s+name="referrer"/i.test(raw)) {
      throw new Error(`Page-wide meta referrer forbidden in ${relFile}`);
    }
    if (!/<script referrerpolicy="no-referrer"[^>]+src="\/website-pageviews\.js"[^>]+data-website-id="0ee0e19b-b29b-4c98-b3f6-a92a43b4ba5a"/i.test(raw)) {
      throw new Error(`Missing scoped pageview script in ${relFile}`);
    }
  }
  const imgs = raw.match(/<img\b[^>]*>/gi) || [];
  for (const img of imgs) {
    if (!/\balt=/i.test(img)) throw new Error(`Image missing alt attribute in ${relFile}: ${img}`);
  }
  for (const m of raw.matchAll(/\b(?:href|src)="(\/[^"#?]*)"/gi)) {
    const rel = m[1];
    if (rel === '/') continue;
    const candidate = path.join(DIST, rel);
    const exists = fs.existsSync(candidate) || fs.existsSync(path.join(candidate, 'index.html'));
    if (!exists) throw new Error(`Dead internal link ${rel} in ${relFile}`);
  }
}

for (const textFile of ['llms.txt', 'index.json', 'sitemap.xml', 'robots.txt']) {
  const raw = fs.readFileSync(path.join(DIST, textFile), 'utf8');
  if (/smolkapps\.github\.io|geocoding\.geo\.census\.gov|U\.S\. Census/i.test(raw)) {
    throw new Error(`Stale reference found in dist/${textFile}`);
  }
}

console.log(`postbuild-i18n: generated & verified ${LOCALES.length} locales (index + privacy), sitemap.xml, llms.txt, index.json, PNGs, and Umami SDK (totalMissing=0).`);
