<p align="center">
  <a href="https://docs.cloud.ce.kmitl.ac.th">
    <img src="./.github/assets/readme-banner.png" alt="CE Cloud Documentation" width="100%" />
  </a>
</p>

<p align="center">
  <a href="https://docs.cloud.ce.kmitl.ac.th"><img src="https://img.shields.io/badge/Docs-docs.cloud.ce.kmitl.ac.th-f6871f?style=flat-square&logo=astro&logoColor=white" alt="Live Documentation" /></a>
  <a href="https://github.com/CE-CLOUD-PLATFORM/docs.cloud.ce.kmitl.ac.th/actions/workflows/deploy.yml"><img src="https://img.shields.io/github/actions/workflow/status/CE-CLOUD-PLATFORM/docs.cloud.ce.kmitl.ac.th/deploy.yml?style=flat-square&label=Deploy" alt="Deploy Status" /></a>
  <a href="https://starlight.astro.build"><img src="https://img.shields.io/badge/Built%20with-Starlight-0f172a?style=flat-square&logo=astro&logoColor=f6871f" alt="Built with Starlight" /></a>
</p>

Official documentation and interactive platform showcase for **CE Cloud Platform** — self-service cloud computing for Computer Engineering (CE) KMITL students.

---

## Getting Started

### Prerequisites

- **Node.js** `24+` (recommended) and **npm**

### Local Development

```sh
# Install dependencies
npm install

# Start the development server in the background (http://localhost:4321)
npm run dev -- --background
```

Manage the background dev server with:

```sh
npm run astro -- dev status
npm run astro -- dev logs
npm run astro -- dev stop
```

### Available Commands

| Command | Description |
| :--- | :--- |
| `npm install` | Install project dependencies |
| `npm run dev` | Start local dev server at `localhost:4321` |
| `npm run dev -- --background` | Start local dev server in background mode |
| `npm run build` | Build static production site into `./dist/` |
| `npm run preview` | Preview the production build locally |

---

## Project Structure

```text
.
├── .github/
│   ├── assets/             # Repository-only assets (README banner)
│   ├── labeler.yml         # Path-based PR label rules
│   └── workflows/
│       ├── ci.yml          # PR build, internal link check, and OG artifact upload
│       ├── deploy.yml      # GitHub Pages deployment workflow
│       └── pr-labeler.yml  # Automatic PR labeling workflow
├── public/
│   ├── authors/            # Contributor portraits for the landing page
│   ├── brand/              # Brand logo assets
│   ├── textures/           # 3D rack hardware textures
│   ├── CNAME               # Custom domain for GitHub Pages
│   ├── favicon.svg         # CE Cloud Docs book favicon
│   └── og.png              # Default Open Graph image (landing page & fallback)
├── src/
│   ├── assets/             # Optimized brand SVGs & documentation images
│   ├── components/
│   │   ├── Head.astro      # Dynamic per-page Open Graph / Twitter meta tags
│   │   ├── IconCard.astro  # Starlight-compatible card with custom SVG icons (e.g., user)
│   │   └── ThemeToggle.astro
│   ├── content/
│   │   └── docs/           # Markdown & MDX documentation pages
│   ├── home/               # Interactive 3D rack landing page (React + Three.js + GSAP)
│   ├── lib/
│   │   └── og.ts           # SVG/PNG Open Graph card generator
│   ├── pages/
│   │   ├── index.astro     # Custom landing page
│   │   └── og/
│   │       └── [...slug].png.ts  # Build-time OG image endpoint
│   ├── styles/
│   │   └── custom.css      # Starlight theme customization
│   └── content.config.ts   # Starlight content collection schema
├── astro.config.mjs        # Astro & Starlight configuration
├── package.json
└── wrangler.jsonc          # Cloudflare Workers static assets configuration
```

---

## Contributing Documentation

1. **Add or edit a page** under `src/content/docs/` using `.md` or `.mdx`:

   ```markdown
   ---
   title: Your Page Title
   description: Brief summary shown in search results and metadata.
   ---

   Your documentation content here.
   ```

2. **Update the sidebar** (if adding a new top-level guide) in `astro.config.mjs` under `starlight.sidebar`. Directories configured with `autogenerate` (such as `reference/`) update automatically.
3. **Add images** to `src/assets/` and reference them with relative paths (e.g., `![Diagram](../../assets/diagram.png)`) so Astro optimizes and converts them automatically at build time.
4. **Open Graph images** are generated automatically during `npm run build` from each page's `title` — no manual image creation is needed.
5. **Verify locally** with `npm run build` before opening a pull request.

---

## Deployment

Pushes to `main` automatically trigger [`.github/workflows/deploy.yml`](./.github/workflows/deploy.yml), which builds the static site via `withastro/action` and publishes `./dist/` to GitHub Pages at **[docs.cloud.ce.kmitl.ac.th](https://docs.cloud.ce.kmitl.ac.th)**.

---

## Compiler Compatibility Note

`package.json` pins `@astrojs/compiler-rs` to `0.5.2` via `overrides`. Version `0.5.3` of the Linux x64 native binary triggers `Illegal instruction` on older Xeon E5-2650 v2 hosts, including when imported without starting Astro. Keep this override in place until a newer release is verified on that hardware.
