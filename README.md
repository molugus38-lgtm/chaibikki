# ChaiBikki — Scroll Experience & Online Store

A 72-frame seamless canvas scroll animation paired with the full **ChaiBikki** storefront (signature pairings, gift boxes, monthly club, tasting bars, slide-over bag drawer, and checkout).

## Project Structure

- `index.html` — Scroll animation stage, transparent navigation bar, storefront sections, bag drawer, and interactive checkout
- `styles.css` — Scroll stage, transparent navbar, and layout styles (paired with Tailwind CSS CDN)
- `js/app.js` — 72-frame preloader, high-DPI `contain` canvas renderer, and damped scroll interpolation (kept in `js/` so Vercel does not auto-detect it as a Node.js entrypoint)
- `scripts/server.js` — Zero-dependency Node.js local static server with image caching (kept in `scripts/` so Vercel serves the static site directly without invoking a serverless function)
- `images/` — Local high-resolution product and tasting bar photographs
- `ezgif-frame-001.jpg` … `ezgif-frame-072.jpg` — Animation frame sequence
- `package.json` — Local run scripts (`npm start`)
- `vercel.json` — Vercel static deployment and caching configuration

## Run Locally

Requires Node.js 18+:

```bash
npm start
```

Then open [http://localhost:3000](http://localhost:3000).

## Deploy to Vercel

1. Import this GitHub repository in [Vercel](https://vercel.com/new).
2. Leave the **Framework Preset** as **Other** and **Output Directory** as default (root).
3. Click **Deploy** — `vercel.json` automatically configures clean URLs and long-term asset caching.
