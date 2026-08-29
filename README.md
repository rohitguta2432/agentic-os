# Agentic OS

An interactive, force-directed map of every skill in my Claude Code setup —
**387 skills across 34 clusters** (67 hand-made, 320 from plugins), rendered as
a living galaxy you can search, filter, and click through.

Each skill is a star. Each cluster is a category. The center is the OS itself.
Hand-made skills wear a white ring; everything else is pulled from installed
plugins.

## Run it

```bash
npm install
npm run dev        # http://localhost:3000
```

## Regenerate the skill map

The graph is built from a committed snapshot at `data/skills.json`. To rebuild
it from your own `~/.claude` skills:

```bash
npm run skills     # scans local skills → data/skills.json
```

`scripts/generate-skills.mjs` walks your personal skills and installed plugin
skills, reads each `SKILL.md` front-matter, and writes the snapshot. The app's
`/api/graph` route reshapes that snapshot into nodes + links at build time.

> The snapshot is committed on purpose: a deployed build can't read your local
> `~/.claude`, so the data travels with the repo.

## Stack

- **Next.js 16** (App Router) + **React 19**
- **react-force-graph-2d** — canvas force simulation
- **framer-motion** — panel + overlay motion
- **Tailwind CSS v4**

## Layout

```
app/
  page.tsx              client shell — search, filters, detail panel, color map
  api/graph/route.ts    snapshot → { nodes, links, categories, stats }
components/
  graph-canvas.tsx      the canvas galaxy (physics, render, camera)
data/skills.json        committed skill snapshot
scripts/generate-skills.mjs   rebuilds the snapshot from ~/.claude
```

---

### 🤝 Work with me

I'm an **AI Consultant · Forward Deployed Engineer** — I embed with teams and ship AI to production: agents, MCP integrations, and LLM features, with evals proving they work.

**→ [rohitraj.tech/en/hire](https://rohitraj.tech/en/hire)**
