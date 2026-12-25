# Life is short

A polished, responsive greeting-card creator built with React, Vite, and Tailwind CSS.

## Run locally

Requirements: Node.js 18 or newer.

```powershell
npm install
npm run dev
```

Open the local URL printed by Vite (normally `http://localhost:5173`).

## Build

```powershell
npm run build
npm run preview
```

The deployable static site is written to `dist/`.

## Deploy

Deploy the contents of `dist/` to any static host. For route/host support, no server rewrite is needed because cards use URL hashes. Example hosts:

- **Netlify:** drag `dist/` into Netlify Drop or set build command `npm run build`, publish directory `dist`
- **Vercel:** import the folder and use framework preset Vite
- **GitHub Pages:** build locally and publish `dist/` as the Pages artifact

Shared card links contain encoded card content in the URL fragment. Anyone with the link can read the card. Data is not sent to a server.
