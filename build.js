/**
 * build.js
 *
 * One command to rule them all:
 *   1. Compress all images under photos/ (max 2000px, JPEG 82%)
 *   2. Scan photos/ — prompt for new series titles & details
 *   3. Generate data/series.js + build dist/
 *
 * Usage:  node build.js
 *
 * For new series, you'll be prompted to enter title / description /
 * year / location right in the terminal. Press Enter to accept
 * defaults (or leave empty). You can always edit data/series.js
 * later and re-run.
 */

const fs = require('fs');
const path = require('path');
const readline = require('readline');

// Optional dependencies — build still works without them
let sharp = null;
try { sharp = require('sharp'); } catch { console.log('  (sharp not available — skipping image compression)\n'); }

let JavaScriptObfuscator = null;
let htmlMinifier = null;
try {
  JavaScriptObfuscator = require('javascript-obfuscator');
  htmlMinifier = require('html-minifier');
} catch { console.log('  (obfuscator not available — skipping dist/ build)\n'); }

const PHOTOS_DIR = path.join(__dirname, 'photos');
const DATA_FILE = path.join(__dirname, 'data', 'series.js');
const IMAGE_EXTS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif', '.avif']);
const MAX_PX = 2000;
const JPEG_QUALITY = 82;

// ════════════════════════════════════════════════
//  STEP 1 — Compress
// ════════════════════════════════════════════════

function walk(dir) {
  const results = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) results.push(...walk(full));
    else if (e.isFile() && IMAGE_EXTS.has(path.extname(e.name).toLowerCase())) results.push(full);
  }
  return results;
}

function mb(n) { return (n / (1024 * 1024)).toFixed(1) + ' MB'; }

async function compress() {
  if (!sharp) { console.log('  (skipped — sharp not installed)\n'); return; }
  const files = walk(PHOTOS_DIR);
  if (!files.length) return console.log('  (no images found)\n');

  let before = 0, after = 0, done = 0, skipped = 0;

  for (const file of files) {
    const originalSize = fs.statSync(file).size;
    before += originalSize;

    let meta;
    try { meta = await sharp(file).metadata(); }
    catch { skipped++; after += originalSize; continue; }

    const needsResize = (meta.width > MAX_PX) || (meta.height > MAX_PX);
    const ext = path.extname(file).toLowerCase();

    // Skip JPEGs that don't need resize — already compressed by a previous build
    if (!needsResize && (ext === '.jpg' || ext === '.jpeg')) {
      skipped++; after += originalSize;
      continue;
    }

    // Skip small non-JPEG images that don't need resize
    if (!needsResize && originalSize < 300 * 1024) {
      skipped++; after += originalSize;
      continue;
    }

    const tmp = file + '.tmp';
    try {
      let pipe = sharp(file);
      if (needsResize) pipe = pipe.resize(MAX_PX, MAX_PX, { fit: 'inside', withoutEnlargement: true });
      await pipe.jpeg({ quality: JPEG_QUALITY, mozjpeg: true }).toFile(tmp);

      const newSize = fs.statSync(tmp).size;
      if (newSize < originalSize) {
        fs.renameSync(tmp, file);
        after += newSize; done++;
        console.log('  ' + path.basename(path.dirname(file)) + '/' + path.basename(file)
          + '  ' + mb(originalSize) + ' → ' + mb(newSize)
          + '  (-' + Math.round((1 - newSize / originalSize) * 100) + '%)');
      } else {
        try { fs.unlinkSync(tmp); } catch {}
        after += originalSize; skipped++;
      }
    } catch (err) {
      try { fs.unlinkSync(tmp); } catch {}
      console.log('  ⚠ ' + path.basename(file) + ': ' + err.message);
      after += originalSize; skipped++;
    }
  }

  console.log('  ' + done + ' compressed, ' + skipped + ' skipped  |  '
    + mb(before) + ' → ' + mb(after)
    + '  (-' + Math.round((1 - after / before) * 100) + '%)\n');
}

// ════════════════════════════════════════════════
//  STEP 2 — Generate data/series.js
// ════════════════════════════════════════════════

function humanize(slug) {
  return slug.replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
}

function ask(rl, question, defaultVal) {
  return new Promise(resolve => {
    const prompt = defaultVal ? `${question} [${defaultVal}]: ` : `${question}: `;
    try {
      rl.question(prompt, (answer) => {
        try {
          const val = (answer && answer.trim()) ? answer.trim() : (defaultVal || '');
          resolve(val);
        } catch { resolve(defaultVal || ''); }
      });
    } catch { resolve(defaultVal || ''); }
  });
}

function loadExisting() {
  try {
    const raw = fs.readFileSync(DATA_FILE, 'utf-8');
    const s = raw.indexOf('['), e = raw.lastIndexOf(']');
    return (s === -1 || e === -1) ? [] : JSON.parse(raw.slice(s, e + 1));
  } catch { return []; }
}

async function generate() {
  // If photos/ doesn't exist (e.g. fresh clone), create an empty series.js so the site loads
  if (!fs.existsSync(PHOTOS_DIR)) {
    console.log('  (photos/ not found — generating empty series)\n');
    const out = [
      '// Auto-generated by build.js — ' + new Date().toISOString(),
      '// Run  node build.js  after adding photos/ directories.',
      '',
      'const SERIES = [];',
      '',
    ];
    fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
    fs.writeFileSync(DATA_FILE, out.join('\n'), 'utf-8');
    console.log('✓  ' + DATA_FILE + ' (empty)');
    return;
  }

  const folders = fs.readdirSync(PHOTOS_DIR, { withFileTypes: true })
    .filter(d => d.isDirectory())
    .map(d => d.name).sort();

  const existing = loadExisting();
  const existingMap = {};
  existing.forEach(s => { existingMap[s.id] = s; });

  let nextNum = 1;
  existing.forEach(s => { const n = parseInt(s.number, 10); if (n >= nextNum) nextNum = n + 1; });

  // Collect new series that need prompting
  const newFolders = folders.filter(slug => !existingMap[slug]);

  const detailsMap = {};
  if (newFolders.length > 0) {
    const isTTY = process.stdin.isTTY;

    if (isTTY) {
      const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
      console.log(`\n  📋 ${newFolders.length} new series found — enter details below`);
      console.log('     (press Enter to accept defaults / leave empty)\n');

      for (const slug of newFolders) {
        const fileCount = fs.readdirSync(path.join(PHOTOS_DIR, slug))
          .filter(f => IMAGE_EXTS.has(path.extname(f).toLowerCase())).length;

        console.log(`  ── ${slug}  (${fileCount} photos) ──`);
        const title = await ask(rl, '    Title', humanize(slug));
        const description = await ask(rl, '    Description', '');
        const year = await ask(rl, '    Year', '');
        const location = await ask(rl, '    Location', '');
        detailsMap[slug] = { title, description, year, location };
        console.log('');
      }

      rl.close();
    } else {
      // Non-TTY (pipe / CI) — use defaults, user can edit data/series.js later
      console.log(`\n  📋 ${newFolders.length} new series found (non-interactive — using defaults):`);
      for (const slug of newFolders) {
        detailsMap[slug] = { title: humanize(slug), description: '', year: '', location: '' };
        console.log('     ' + slug + '  →  "' + humanize(slug) + '"');
      }
      console.log('     (edit data/series.js to customize, then re-run build)\n');
    }
  }

  const series = folders.map(slug => {
    const files = fs.readdirSync(path.join(PHOTOS_DIR, slug))
      .filter(f => IMAGE_EXTS.has(path.extname(f).toLowerCase())).sort();

    const photos = files.map((f, i) => ({
      src: `photos/${slug}/${f}`,
      alt: `${humanize(slug)} — ${String(i + 1).padStart(2, '0')}`,
    }));

    const saved = existingMap[slug];
    if (saved) {
      return { id: slug, number: saved.number || String(nextNum).padStart(2, '0'),
        title: saved.title || humanize(slug), description: saved.description || '',
        year: saved.year || '', location: saved.location || '', photos };
    }

    // New series — use prompted details
    const d = detailsMap[slug] || { title: humanize(slug), description: '', year: '', location: '' };
    const num = String(nextNum).padStart(2, '0'); nextNum++;
    return { id: slug, number: num,
      title: d.title || humanize(slug), description: d.description || '',
      year: d.year || '', location: d.location || '', photos };
  });

  series.sort((a, b) => {
    const na = parseInt(a.number, 10), nb = parseInt(b.number, 10);
    return (!isNaN(na) && !isNaN(nb)) ? na - nb : a.number.localeCompare(b.number);
  });

  const out = [
    '// Auto-generated by build.js — ' + new Date().toISOString(),
    '// Edit title, description, year, location here if you want to update them.',
    '// Run  node build.js  to refresh after adding/removing photos.',
    '// New series will prompt you interactively in the terminal.',
    '',
    'const SERIES = ' + JSON.stringify(series, null, 2) + ';',
    '',
  ];
  fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
  fs.writeFileSync(DATA_FILE, out.join('\n'), 'utf-8');

  console.log('✓  ' + DATA_FILE);
  series.forEach(s => console.log('   ' + s.number + '  ' + s.title + '  (' + s.photos.length + ' photos)'));
  console.log('');
}

// ════════════════════════════════════════════════
//  STEP 3 — Build dist/ (obfuscated + minified)
// ════════════════════════════════════════════════

function copyDir(src, dest) {
  if (!fs.existsSync(dest)) fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDir(srcPath, destPath);
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

function buildDist() {
  if (!JavaScriptObfuscator || !htmlMinifier) {
    console.log('── Building dist/ ───────────────────────────\n');
    console.log('  (skipped — obfuscator not installed)\n');
    return;
  }
  const DIST = path.join(__dirname, 'dist');
  const JS_DIR = path.join(__dirname, 'js');

  console.log('── Building dist/ ───────────────────────────\n');

  // Clean + recreate dist/
  if (fs.existsSync(DIST)) fs.rmSync(DIST, { recursive: true });
  fs.mkdirSync(DIST, { recursive: true });

  // (a) Copy photos/
  const photosSrc = path.join(__dirname, 'photos');
  const photosDest = path.join(DIST, 'photos');
  if (fs.existsSync(photosSrc)) {
    copyDir(photosSrc, photosDest);
    console.log('  ✓ photos/ copied');
  }

  // (b) Obfuscate js/*.js → dist/js/*.js
  const jsDest = path.join(DIST, 'js');
  fs.mkdirSync(jsDest, { recursive: true });
  if (fs.existsSync(JS_DIR)) {
    for (const file of fs.readdirSync(JS_DIR)) {
      if (!file.endsWith('.js')) continue;
      const src = fs.readFileSync(path.join(JS_DIR, file), 'utf-8');
      const result = JavaScriptObfuscator.obfuscate(src, {
        compact: true,
        controlFlowFlattening: true,
        controlFlowFlatteningThreshold: 0.75,
        deadCodeInjection: true,
        deadCodeInjectionThreshold: 0.3,
        stringArray: true,
        stringArrayEncoding: ['base64'],
        stringArrayThreshold: 0.75,
        renameGlobals: false,
        selfDefending: true,
        target: 'browser',
      });
      const outPath = path.join(jsDest, file);
      fs.writeFileSync(outPath, result.getObfuscatedCode(), 'utf-8');
      const kb = (fs.statSync(outPath).size / 1024).toFixed(1);
      console.log('  ✓ ' + file + ' → dist/js/' + file + '  (' + kb + ' KB)');
    }
  }

  // (c) Minify index.html → dist/index.html
  const htmlSrc = path.join(__dirname, 'index.html');
  if (fs.existsSync(htmlSrc)) {
    const html = fs.readFileSync(htmlSrc, 'utf-8');
    const minified = htmlMinifier.minify(html, {
      collapseWhitespace: true,
      removeComments: true,
      minifyCSS: true,
      minifyJS: true,
      removeAttributeQuotes: true,
      removeRedundantAttributes: true,
      removeScriptTypeAttributes: true,
      removeStyleLinkTypeAttributes: true,
      useShortDoctype: true,
    });
    const htmlDest = path.join(DIST, 'index.html');
    fs.writeFileSync(htmlDest, minified, 'utf-8');
    const kb = (fs.statSync(htmlDest).size / 1024).toFixed(1);
    console.log('  ✓ index.html → dist/index.html  (' + kb + ' KB)');
  }

  // (d) Copy data/series.js
  const dataSrc = path.join(__dirname, 'data', 'series.js');
  const dataDestDir = path.join(DIST, 'data');
  fs.mkdirSync(dataDestDir, { recursive: true });
  if (fs.existsSync(dataSrc)) {
    fs.copyFileSync(dataSrc, path.join(dataDestDir, 'series.js'));
    console.log('  ✓ data/series.js copied');
  }

  console.log('\n  → dist/ ready for deployment\n');
}

// ════════════════════════════════════════════════

(async () => {
  console.log('── Compressing ──────────────────────────────\n');
  await compress();

  console.log('── Generating ───────────────────────────────\n');
  await generate();

  buildDist();

  console.log('Done. Edit data/series.js if you want to update titles later.');
})();
