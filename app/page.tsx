"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import GraphCanvas, { type GraphData, type GraphNode } from "@/components/graph-canvas";

type ApiResponse = {
  nodes: GraphNode[];
  links: { source: string; target: string }[];
  categories: string[];
  stats: { total: number; personal: number; plugin: number; categories: number };
  generatedAt: string;
};

const ACCENT = "#22d3ee";

export default function Home() {
  const [api, setApi] = useState<ApiResponse | null>(null);
  const [selected, setSelected] = useState<GraphNode | null>(null);
  const [query, setQuery] = useState("");
  const [activeCategory, setActiveCategory] = useState<string | null>(null);
  const [focusNonce, setFocusNonce] = useState(0);
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    fetch("/api/graph")
      .then((r) => r.json())
      .then(setApi)
      .catch(() => setApi(null));
  }, []);

  // Escape clears the current focus (selection → search → category).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setSelected(null);
        setQuery("");
        setActiveCategory(null);
      }
      if (e.key === "/" && document.activeElement !== searchRef.current) {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Golden-angle hue spread → 34 well-separated, stable category colors.
  const colorMap = useMemo(() => {
    const m = new Map<string, string>();
    (api?.categories ?? []).forEach((c, i) => {
      const h = Math.round((i * 137.508) % 360);
      m.set(c, `hsl(${h} 75% 62%)`);
    });
    return m;
  }, [api]);
  const colorFor = (c?: string) => (c ? colorMap.get(c) : undefined) ?? "#94a3b8";

  // Stable node/link references across renders so the physics never re-heats.
  const data: GraphData = useMemo(
    () => ({ nodes: api?.nodes ?? [], links: api?.links ?? [] }),
    [api],
  );

  // Per-category skill counts for the legend.
  const countByCat = useMemo(() => {
    const m = new Map<string, number>();
    for (const n of data.nodes)
      if (n.kind === "skill" && n.category)
        m.set(n.category, (m.get(n.category) ?? 0) + 1);
    return m;
  }, [data]);

  // Search + category filter → set of matching skill ids. null = no filter active.
  // We highlight/dim rather than remove nodes, so the galaxy stays put (no jank).
  const matchIds = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q && !activeCategory) return null;
    const ids = new Set<string>();
    for (const n of data.nodes) {
      if (n.kind !== "skill") continue;
      if (activeCategory && n.category !== activeCategory) continue;
      if (
        q &&
        !n.label.toLowerCase().includes(q) &&
        !(n.description ?? "").toLowerCase().includes(q)
      )
        continue;
      ids.add(n.id);
    }
    return ids;
  }, [query, activeCategory, data]);

  const matchCount = matchIds?.size ?? 0;
  const s = api?.stats;

  return (
    <div className="relative h-dvh w-screen overflow-hidden bg-[#04060f]">
      {/* starfield + radial vignette behind the graph */}
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(34,211,238,0.07),transparent_60%)]" />

      <div className="absolute inset-0">
        <GraphCanvas
          data={data}
          colorFor={colorFor}
          accent={ACCENT}
          selectedId={selected?.id ?? null}
          matchIds={matchIds}
          onSelect={setSelected}
          focusNonce={focusNonce}
        />
      </div>

      {/* header */}
      <motion.header
        initial={{ opacity: 0, y: -12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, ease: "easeOut" }}
        className="pointer-events-none absolute left-5 top-5 select-none"
      >
        <h1 className="text-2xl font-semibold tracking-tight text-white">
          Agentic<span className="text-cyan-300"> OS</span>
        </h1>
        <p className="mt-1 text-sm text-slate-400">
          {s ? (
            <>
              <span className="text-slate-200">{s.total}</span> skills ·{" "}
              <span className="text-slate-200">{s.categories}</span> clusters ·{" "}
              <span className="text-slate-200">{s.personal}</span> hand-made
            </>
          ) : (
            "mapping the constellation…"
          )}
        </p>
      </motion.header>

      {/* search */}
      <motion.div
        initial={{ opacity: 0, y: -12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, ease: "easeOut", delay: 0.08 }}
        className="absolute right-5 top-5 w-64"
      >
        <div className="flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-4 py-2 backdrop-blur-xl">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" className="shrink-0 text-slate-400">
            <circle cx="11" cy="11" r="7" stroke="currentColor" strokeWidth="2" />
            <path d="m20 20-3-3" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
          <input
            ref={searchRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search skills   /"
            className="w-full bg-transparent text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none"
          />
        </div>
        {matchIds && (
          <p className="mt-2 pl-4 text-xs text-cyan-300/80">
            {matchCount} match{matchCount === 1 ? "" : "es"}
          </p>
        )}
      </motion.div>

      {/* legend */}
      <motion.aside
        initial={{ opacity: 0, x: -12 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.6, ease: "easeOut", delay: 0.16 }}
        className="absolute bottom-5 left-5 max-h-[46vh] w-56 overflow-y-auto rounded-2xl border border-white/10 bg-white/5 p-3 backdrop-blur-xl [scrollbar-width:thin]"
      >
        <div className="mb-2 flex items-center justify-between px-1">
          <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
            Clusters
          </span>
          {activeCategory && (
            <button
              onClick={() => setActiveCategory(null)}
              className="text-xs text-cyan-300 hover:text-cyan-200"
            >
              clear
            </button>
          )}
        </div>
        <ul className="space-y-0.5">
          {(api?.categories ?? []).map((c) => {
            const on = activeCategory === c;
            return (
              <li key={c}>
                <button
                  onClick={() => setActiveCategory(on ? null : c)}
                  className={`flex w-full items-center gap-2 rounded-lg px-2 py-1 text-left text-sm transition-colors ${
                    on ? "bg-white/10 text-white" : "text-slate-300 hover:bg-white/5"
                  }`}
                >
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ background: colorFor(c), boxShadow: `0 0 8px ${colorFor(c)}` }}
                  />
                  <span className="truncate">{c}</span>
                  <span className="ml-auto shrink-0 text-xs text-slate-500">
                    {countByCat.get(c) ?? 0}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
        <p className="mt-2 border-t border-white/5 px-2 pt-2 text-[11px] leading-snug text-slate-500">
          <span className="mr-1 inline-block h-2 w-2 rounded-full ring-1 ring-white/60" />
          ringed = hand-made personal skill
        </p>
      </motion.aside>

      {/* reset button */}
      <button
        onClick={() => {
          setSelected(null);
          setQuery("");
          setActiveCategory(null);
          setFocusNonce((n) => n + 1);
        }}
        className="absolute bottom-5 right-5 rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm text-slate-300 backdrop-blur-xl transition-colors hover:bg-white/10 hover:text-white"
      >
        Reset view
      </button>

      {/* detail panel */}
      <AnimatePresence>
        {selected && (
          <motion.div
            key={selected.id}
            initial={{ opacity: 0, x: 40 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 40 }}
            transition={{ type: "spring", stiffness: 260, damping: 28 }}
            className="absolute right-5 top-24 w-80 rounded-2xl border border-white/10 bg-white/[0.07] p-5 shadow-2xl backdrop-blur-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2">
                <span
                  className="h-3 w-3 rounded-full"
                  style={{
                    background: colorFor(selected.category),
                    boxShadow: `0 0 10px ${colorFor(selected.category)}`,
                  }}
                />
                <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
                  {selected.category}
                </span>
              </div>
              <button
                onClick={() => setSelected(null)}
                className="text-slate-500 transition-colors hover:text-white"
                aria-label="Close"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
                  <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                </svg>
              </button>
            </div>

            <h2 className="mt-3 text-lg font-semibold leading-tight text-white">
              {selected.label}
            </h2>

            <div className="mt-2 flex items-center gap-2">
              <span
                className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                  selected.source === "personal"
                    ? "bg-cyan-400/15 text-cyan-200 ring-1 ring-cyan-300/40"
                    : "bg-slate-400/10 text-slate-300 ring-1 ring-white/10"
                }`}
              >
                {selected.source === "personal" ? "hand-made" : "plugin"}
              </span>
            </div>

            {selected.description && (
              <p className="mt-3 max-h-48 overflow-y-auto text-sm leading-relaxed text-slate-300 [scrollbar-width:thin]">
                {selected.description}
              </p>
            )}

            <p className="mt-4 border-t border-white/10 pt-3 text-xs text-slate-500">
              {selected.source === "personal"
                ? "A skill you built yourself."
                : `Shipped by the ${selected.category} plugin.`}
            </p>
          </motion.div>
        )}
      </AnimatePresence>

      {/* first-load overlay */}
      <AnimatePresence>
        {!api && (
          <motion.div
            initial={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.5 }}
            className="pointer-events-none absolute inset-0 grid place-items-center"
          >
            <div className="text-sm text-slate-500">summoning the galaxy…</div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
