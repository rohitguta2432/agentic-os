import { readFileSync } from "node:fs";
import { join } from "node:path";

type Skill = {
  id: string;
  name: string;
  description: string;
  category: string;
  source: "personal" | "plugin";
  plugin: string | null;
};
type SkillsFile = {
  generatedAt: string;
  stats: Record<string, number>;
  skills: Skill[];
};

type GraphNode = {
  id: string;
  label: string;
  kind: "root" | "category" | "skill";
  val: number;
  category?: string;
  source?: "personal" | "plugin";
  description?: string;
};
type GraphLink = { source: string; target: string };

// Read once at module load; the dataset is static (regenerated via `npm run skills`).
const data: SkillsFile = JSON.parse(
  readFileSync(join(process.cwd(), "data", "skills.json"), "utf8"),
);

export const dynamic = "force-static";

export async function GET() {
  const { skills, stats, generatedAt } = data;

  const categories = [...new Set(skills.map((s) => s.category))].sort();
  const countByCat = new Map<string, number>();
  for (const s of skills) countByCat.set(s.category, (countByCat.get(s.category) ?? 0) + 1);

  const nodes: GraphNode[] = [
    { id: "__root__", label: "Agentic OS", kind: "root", val: 60 },
    ...categories.map((c) => {
      const count = countByCat.get(c) ?? 1;
      const source = skills.find((s) => s.category === c)?.source ?? "plugin";
      return {
        id: `cat:${c}`,
        label: c,
        kind: "category" as const,
        category: c,
        source,
        val: 10 + count,
      };
    }),
    ...skills.map((s) => ({
      id: s.id,
      label: s.name,
      kind: "skill" as const,
      category: s.category,
      source: s.source,
      description: s.description,
      val: 3,
    })),
  ];

  const links: GraphLink[] = [
    ...categories.map((c) => ({ source: "__root__", target: `cat:${c}` })),
    ...skills.map((s) => ({ source: `cat:${s.category}`, target: s.id })),
  ];

  return Response.json({ nodes, links, categories, stats, generatedAt });
}
