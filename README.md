# revpov — Photography Portfolio

A lightweight, no-build-step photography portfolio site — just drop photos into folders, run one command, and deploy.

![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-38B2AC?style=flat&logo=tailwind-css&logoColor=white)
![Alpine.js](https://img.shields.io/badge/Alpine.js-8BC0D0?style=flat&logo=alpine.js&logoColor=black)
![Node.js](https://img.shields.io/badge/Node.js-339933?style=flat&logo=nodedotjs&logoColor=white)

---

## ✨ Features

- **Folder-based photo management** — each folder inside `photos/` becomes a "series" on the site
- **Automatic image compression** — `build.js` resizes & compresses all photos (max 2000px, JPEG 82%) so your site loads fast even with DSLR originals
- **Masonry gallery layout** — responsive 1–4 column grid
- **Fancybox lightbox** — click any photo to open fullscreen viewer
- **Dark mode** — toggle with system-preference detection, persisted in localStorage
- **Obfuscated production build** — `dist/` output has minified HTML & obfuscated JS, ready to deploy
- **No framework lock-in** — static HTML + vanilla JS, served from any web server

---

## 🚀 Quick Start

### Prerequisites

- [Node.js](https://nodejs.org/) 18+ (only needed for the build script; the site itself is static HTML)

### 1. Clone & install

```bash
git clone <your-repo-url>
cd portfolio
npm install
```

### 2. Add your photos

Drop your photos into folders inside `photos/`. Each folder becomes a **series**:

```
photos/
├── gti-shooting/
│   ├── DSC05822.JPG
│   ├── DSC05837.JPG
│   └── ...
├── s1k-shooting/
│   ├── DSC00001.JPG
│   └── ...
└── rolling-shots/          # add as many folders as you like
    ├── ...
```

> 💡 Supported formats: `.jpg`, `.jpeg`, `.png`, `.webp`, `.gif`, `.avif`

### 3. Run the build

```bash
npm run build
```

This does three things:

| Step | What it does |
|------|--------------|
| **Compress** | Scans `photos/`, resizes images to max 2000px, compresses to JPEG 82% quality. Already-compressed JPEGs are skipped so re-runs are fast. |
| **Generate** | Reads folder names → prompts you for new series details → creates `data/series.js`. |
| **Build `dist/`** | Copies compressed photos, minifies HTML, obfuscates JS → a production-ready folder you can point any web server at. |

**If you added new folders**, the terminal will prompt you:

```
  📋 2 new series found — enter details below
     (press Enter to accept defaults / leave empty)

  ── sunset-drive  (8 photos) ──
    Title [Sunset Drive]: Golden Hour Cruise
    Description: Evening rolling shots around Putrajaya
    Year: 2025
    Location: Putrajaya
```

Press Enter on any field to accept the default (or leave it empty). Already-existing series are never re-prompted — they keep whatever you entered before.

### 4. Updating series info later

Need to change a title or add a description? Just edit **`data/series.js`** (the one in your project root, **not** inside `dist/`):

```js
{
  "id": "gti-shooting",
  "number": "05",
  "title": "Gti Shooting",           // ← edit this
  "description": "Sunset shoot...",  // ← write a description
  "year": "2025",                    // ← add year
  "location": "Putrajaya",           // ← add location
  "photos": [ ... ]                  // ← auto-managed, don't touch
}
```

Then run `npm run build` again to push your edits into `dist/`.

> ⚠️ **Never edit files inside `dist/`** — the entire `dist/` folder is deleted and recreated on every build.

### 5. Preview locally

Open `index.html` in your browser to preview with live data. No dev server needed.

### 6. Deploy

Upload the **`dist/`** folder to any static host — GitHub Pages, Netlify, Vercel, or a plain Apache/Nginx server.

---

## 🏗️ Project Structure

```
portfolio/
├── index.html              # main page (Tailwind CDN, Alpine.js, Fancybox)
├── js/
│   ├── fade_in.js          # staggered fade-in animation for images
│   └── menu.js             # responsive hamburger menu
├── data/
│   └── series.js           # auto-generated — series & photo metadata
├── photos/
│   ├── gti-shooting/       # each folder = one series on the site
│   └── s1k-shooting/
├── build.js                # the magic script (compress → generate → build)
├── package.json
├── update.sh               # example deploy script (git pull + build)
└── dist/                   # production output (deploy this folder)
    ├── index.html
    ├── js/
    ├── data/
    └── photos/
```

---

## 🔧 How the build pipeline works

```
photos/                   data/series.js              dist/
┌───────────────┐          ┌──────────────┐          ┌──────────────┐
│ gti-shooting/ │──(1)──▶  │ compress &   │──(3)──▶ │ index.html   │
│ s1k-shooting/ │          │  resize      │          │ js/          │
│ ...           │          └──────┬───────┘          │ photos/      │ 
└───────────────┘                 │                  │ data/        │
       │                          ▼                  └──────────────┘
       └───────────(2)───▶  scan folders
                            generate JSON
```

1. **Compress** (Sharp): walks `photos/`, resizes to ≤2000px, converts to JPEG 82% with mozjpeg. Skips files that don't need it.
2. **Generate**: reads folder names & file lists → writes `data/series.js` as a `const SERIES = [...]` array.
3. **Build dist**: minifies HTML, obfuscates JS, copies optimized photos → deployment-ready `dist/`.

---

## 📸 Adding a new photo shoot

1. Create a new folder in `photos/`, e.g. `photos/night-drive/`
2. Drop your RAW/JPEG exports into it
3. Run `npm run build`
4. Edit the new entry in `data/series.js` to set title, description, year, location
5. Re-deploy `dist/`

---

## 🎨 Customization

### Change your name / brand

Edit the `<title>` tag and the `<a>` in the navbar inside `index.html`.

### Change social links

The footer has Facebook, Instagram, LinkedIn, and Behance icons — swap the `href` values in `index.html`.

### Change the portfolio intro

Edit the `<p>` inside the `#series-nav` section in `index.html`.

### Change styling

Tailwind classes are inlined — just edit `index.html`. Dark mode colors use the `dark:` prefix convention.

---

## 📦 Dependencies

| Package | Purpose |
|---------|---------|
| [sharp](https://sharp.pixelplumbing.com/) | Image compression (resize + JPEG encoding) |
| [html-minifier](https://github.com/kangax/html-minifier) | Minify HTML for production |
| [javascript-obfuscator](https://github.com/javascript-obfuscator/javascript-obfuscator) | Obfuscate JS for production |

> Build still works without `sharp` (skips compression) or without the obfuscator (skips dist/ build). The site itself runs on zero npm dependencies — just CDN-loaded Tailwind, Alpine, and Fancybox.

---

## 🙏 Credits

This project started from [JoaoFranco03/photography-portfolio](https://github.com/JoaoFranco03/photography-portfolio) — a clean, minimal photography portfolio template that provided the gallery foundations and layout inspiration.

Since then, I've made substantial changes:

- **Series/collections system** — the original shows one flat gallery; I added the concept of grouping photos into series, each with its own title, description, year, and location metadata
- **`build.js` image pipeline** — automatic compression & resize via Sharp, addressing the hard-coded-photos problem. No more manually editing HTML to swap images
- **Data-driven rendering** — photos and series are generated from the folder structure at build time, not hard-coded in HTML
- **Obfuscated production build** — `dist/` output with minified HTML & obfuscated JS
- **UI rework** — sidebar series info, sticky nav, dark mode toggle, and responsive masonry refinements

---

## 📄 License

ISC — same as the original project.

---

*Built by Gan • [Instagram @revpov_](https://www.instagram.com/revpov_/) • KL / Selangor / JB*
