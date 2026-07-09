#!/usr/bin/env node
// Scans installed Claude Code skills (personal + plugins) into data/skills.json.
// ponytail: filesystem scan + keyword categorization; run `npm run skills` to refresh.
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from "node:fs";
import { join, dirname, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { homedir } from "node:os";

const __dir = dirname(fileURLToPath(import.meta.url));
const OUT = join(__dir, "..", "data", "skills.json");
const HOME = homedir();
const PERSONAL_ROOT = join(HOME, ".claude", "skills");
const PLUGIN_ROOT = join(HOME, ".claude", "plugins", "cache");

function findSkillFiles(root) {
  const out = [];
  const walk = (dir) => {
    let entries;
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch {
      return; // root may not exist on a given machine
    }
    for (const e of entries) {
      const p = join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.isFile() && e.name.toLowerCase() === "skill.md") out.push(p);
    }
  };
  walk(root);
  return out;
}

function parseFrontmatter(text, fallbackName) {
  const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  const block = m ? m[1] : "";
  const grab = (key) => {
    const r = block.match(new RegExp(`^${key}:\\s*(.+)$`, "m"));
    return r ? r[1].trim().replace(/^["']|["']$/g, "") : "";
  };
  const name = grab("name") || fallbackName;
  let description = grab("description");
  if (!description) {
    const body = m ? text.slice(m[0].length) : text;
    description =
      body
        .split("\n")
        .map((s) => s.trim())
        .find((s) => s && !s.startsWith("#") && !s.startsWith("<")) || "";
  }
  return { name, description };
}

// First matching theme wins. ponytail: keyword heuristic — hand-tune a rule if a
// personal skill lands in the wrong bucket; plugin skills use their plugin name.
const THEMES = [
  ["SEO", /seo|keyword|serp|backlink|prospect|\bhunt\b|content|coach|link-/i],
  ["Investing", /invest|earning|portfolio|thesis|\bcompany|industry|quality-screen|financial|management|valuation|stock|deep-company|\bdyp|funnel|checklist/i],
  ["Content", /linkedin|blog|article|wechat|grammar|ghost|\bwrite|caveman|story|fable|obsidian/i],
  ["MyFinancial", /myfinancial|\bitr\b|jira|\bpp-|noesa/i],
  ["Dev", /commit|\bgit\b|\bcode\b|refactor|migrat|diagnos|prototype|scaffold|\btdd\b|architect|improve|guardrail|shoehorn|pre-?commit|bottleneck/i],
  ["Memory & Meta", /memory|recall|remember|forget|brain|session|handoff|\bnote|karpathy|\bskill|connect|\btrace|\bdrift|emerge|\btoday|weekplan|closeday|graduate|challenge|\bidea|observer|competit|recap|hermes|triage|taste/i],
];
function themeOf(name, desc) {
  const hay = `${name} ${desc}`;
  for (const [theme, re] of THEMES) if (re.test(hay)) return theme;
  return "Misc";
}

function vcompare(a, b) {
  const pa = a.split(".").map((n) => parseInt(n, 10) || 0);
  const pb = b.split(".").map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d) return d;
  }
  return 0;
}

// Dedupe by id, keeping the highest plugin version seen.
const byId = new Map();
function add(skill, version = "") {
  const cur = byId.get(skill.id);
  if (!cur) {
    byId.set(skill.id, { ...skill, _v: version });
  } else if (version && vcompare(version, cur._v || "") > 0) {
    byId.set(skill.id, { ...skill, _v: version });
  }
}

for (const file of findSkillFiles(PERSONAL_ROOT)) {
  const fallback = dirname(file).split("/").pop() || "skill";
  const { name, description } = parseFrontmatter(readFileSync(file, "utf8"), fallback);
  add({
    id: `personal/${name}`,
    name,
    description,
    category: themeOf(name, description),
    source: "personal",
    plugin: null,
  });
}

for (const file of findSkillFiles(PLUGIN_ROOT)) {
  const rel = relative(PLUGIN_ROOT, file).split("/"); // [marketplace, plugin, version, skills, ..., SKILL.md]
  const plugin = rel[1] || "plugin";
  const version = rel[2] || "";
  const fallback = dirname(file).split("/").pop() || "skill";
  const { name, description } = parseFrontmatter(readFileSync(file, "utf8"), fallback);
  add(
    {
      id: `${plugin}/${name}`,
      name,
      description,
      category: plugin,
      source: "plugin",
      plugin,
    },
    version,
  );
}

const skills = [...byId.values()]
  .map(({ _v, ...s }) => s)
  .sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name));

// --- self-check: fails loudly if the scan or parse breaks ---
const ids = new Set();
for (const s of skills) {
  if (!s.id || !s.name || !s.category) throw new Error(`bad skill: ${JSON.stringify(s)}`);
  if (ids.has(s.id)) throw new Error(`duplicate id: ${s.id}`);
  ids.add(s.id);
}
if (skills.length < 50) throw new Error(`only ${skills.length} skills found — scan likely broke`);

const categories = [...new Set(skills.map((s) => s.category))].sort();
const payload = {
  generatedAt: new Date().toISOString(),
  stats: {
    total: skills.length,
    personal: skills.filter((s) => s.source === "personal").length,
    plugin: skills.filter((s) => s.source === "plugin").length,
    categories: categories.length,
  },
  skills,
};

mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, JSON.stringify(payload, null, 2));
console.log(
  `Wrote ${skills.length} skills across ${categories.length} categories → ${relative(process.cwd(), OUT)}`,
);
