"use client";

import { useEffect, useRef, useState } from "react";

export type GraphNode = {
  id: string;
  label: string;
  kind: "root" | "category" | "skill";
  val: number;
  category?: string;
  source?: "personal" | "plugin";
  description?: string;
  x?: number;
  y?: number;
};
export type GraphLink = { source: string | GraphNode; target: string | GraphNode };
export type GraphData = { nodes: GraphNode[]; links: GraphLink[] };

type Props = {
  data: GraphData;
  colorFor: (category?: string) => string;
  accent: string;
  selectedId: string | null;
  matchIds: Set<string> | null;
  onSelect: (node: GraphNode | null) => void;
  focusNonce: number;
};

const linkKind = (l: GraphLink): string | undefined =>
  typeof l.source === "object" ? l.source.kind : undefined;

export default function GraphCanvas({
  data,
  colorFor,
  accent,
  selectedId,
  matchIds,
  onSelect,
  focusNonce,
}: Props) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [FG, setFG] = useState<any>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const fgRef = useRef<any>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [hoverId, setHoverId] = useState<string | null>(null);
  const fittedRef = useRef(false);

  // Client-only import: keeps `window`-dependent lib out of SSR and gives a real ref.
  useEffect(() => {
    let ok = true;
    import("react-force-graph-2d").then((m) => {
      if (ok) setFG(() => m.default);
    });
    return () => {
      ok = false;
    };
  }, []);

  // Track container size.
  useEffect(() => {
    if (!wrapRef.current) return;
    const el = wrapRef.current;
    const ro = new ResizeObserver(() => {
      setSize({ w: el.clientWidth, h: el.clientHeight });
    });
    ro.observe(el);
    setSize({ w: el.clientWidth, h: el.clientHeight });
    return () => ro.disconnect();
  }, [FG]);

  // Tune the physics for a hub → cluster → skill galaxy.
  useEffect(() => {
    const fg = fgRef.current;
    if (!fg) return;
    fg.d3Force("charge")?.strength(-95);
    fg.d3Force("link")
      ?.distance((l: GraphLink) => (linkKind(l) === "root" ? 95 : 24))
      .strength(0.85);
  }, [FG, data]);

  // Recenter when asked (reset button / filter change).
  useEffect(() => {
    if (fgRef.current) fgRef.current.zoomToFit(600, 60);
  }, [focusNonce]);

  // Fly the camera to the matched constellation (search / category), or back out.
  // Skip the very first run: at mount the sim hasn't spread yet, so let
  // onEngineStop own the initial fit instead of framing a collapsed graph.
  const prevMatch = useRef<Set<string> | null | undefined>(undefined);
  useEffect(() => {
    const fg = fgRef.current;
    const first = prevMatch.current === undefined;
    prevMatch.current = matchIds;
    if (!fg || first) return;
    const t = setTimeout(() => {
      if (matchIds && matchIds.size > 0) {
        fg.zoomToFit(700, 90, (n: GraphNode) => matchIds.has(n.id));
      } else if (matchIds === null) {
        fg.zoomToFit(700, 60);
      }
    }, 60);
    return () => clearTimeout(t);
  }, [matchIds]);

  if (!FG) {
    return (
      <div ref={wrapRef} className="h-full w-full grid place-items-center">
        <div className="h-10 w-10 animate-spin rounded-full border-2 border-white/15 border-t-cyan-300" />
      </div>
    );
  }

  const radiusOf = (n: GraphNode) =>
    n.kind === "root" ? 11 : n.kind === "category" ? 4 + Math.sqrt(n.val) : 2.4;

  return (
    <div ref={wrapRef} className="h-full w-full">
      <FG
        ref={fgRef}
        width={size.w}
        height={size.h}
        graphData={data}
        backgroundColor="rgba(0,0,0,0)"
        nodeLabel={() => ""}
        nodeRelSize={4}
        d3VelocityDecay={0.28}
        warmupTicks={40}
        cooldownTicks={140}
        onEngineStop={() => {
          if (!fittedRef.current && fgRef.current) {
            fgRef.current.zoomToFit(600, 60);
            fittedRef.current = true;
          }
        }}
        linkColor={(l: GraphLink) =>
          linkKind(l) === "root" ? "rgba(34,211,238,0.22)" : "rgba(148,163,184,0.10)"
        }
        linkWidth={(l: GraphLink) => (linkKind(l) === "root" ? 1.1 : 0.5)}
        linkDirectionalParticles={(l: GraphLink) => (linkKind(l) === "root" ? 2 : 0)}
        linkDirectionalParticleWidth={2}
        linkDirectionalParticleSpeed={0.006}
        linkDirectionalParticleColor={() => accent}
        onNodeHover={(n: GraphNode | null) => {
          setHoverId(n ? n.id : null);
          document.body.style.cursor = n ? "pointer" : "default";
        }}
        onNodeClick={(n: GraphNode) => {
          onSelect(n.kind === "skill" ? n : null);
          if (fgRef.current && n.x != null && n.y != null) {
            fgRef.current.centerAt(n.x, n.y, 600);
            fgRef.current.zoom(Math.max(2.4, fgRef.current.zoom()), 600);
          }
        }}
        onBackgroundClick={() => onSelect(null)}
        nodePointerAreaPaint={(
          n: GraphNode,
          color: string,
          ctx: CanvasRenderingContext2D,
        ) => {
          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.arc(n.x ?? 0, n.y ?? 0, radiusOf(n) + 2, 0, 2 * Math.PI);
          ctx.fill();
        }}
        nodeCanvasObject={(
          n: GraphNode,
          ctx: CanvasRenderingContext2D,
          globalScale: number,
        ) => {
          const x = n.x ?? 0;
          const y = n.y ?? 0;
          const isSel = n.id === selectedId;
          const isHover = n.id === hoverId;
          const matched = matchIds ? matchIds.has(n.id) : null;
          const active = isSel || isHover || matched === true;
          // Spotlight: while filtering, fade skills that don't match.
          const dim = matchIds != null && n.kind === "skill" && !matchIds.has(n.id);
          ctx.globalAlpha = dim ? 0.12 : 1;
          const color = n.kind === "root" ? accent : colorFor(n.category);
          let r = radiusOf(n);
          if (n.kind === "skill" && active) r *= 1.9;

          // glow
          if (n.kind !== "skill" || active) {
            ctx.shadowColor = color;
            ctx.shadowBlur = n.kind === "root" ? 26 : active ? 16 : 10;
          }
          ctx.beginPath();
          ctx.arc(x, y, r, 0, 2 * Math.PI);
          ctx.fillStyle = color;
          ctx.fill();
          ctx.shadowBlur = 0;

          // mark hand-made (personal) skills with a ring
          if (n.kind === "skill" && n.source === "personal") {
            ctx.beginPath();
            ctx.arc(x, y, r + 1.1, 0, 2 * Math.PI);
            ctx.strokeStyle = "rgba(255,255,255,0.55)";
            ctx.lineWidth = 0.6;
            ctx.stroke();
          }
          if (isSel) {
            ctx.beginPath();
            ctx.arc(x, y, r + 3, 0, 2 * Math.PI);
            ctx.strokeStyle = "#ffffff";
            ctx.lineWidth = 1.2;
            ctx.stroke();
          }

          // labels: categories/root always; skills only when hovered/selected or zoomed in
          const showLabel =
            n.kind === "root" ||
            n.kind === "category" ||
            active ||
            globalScale > 3.2;
          if (showLabel) {
            const fontSize =
              (n.kind === "root" ? 13 : n.kind === "category" ? 11 : 9) / globalScale;
            ctx.font = `${n.kind === "skill" ? "" : "600 "}${fontSize}px ui-sans-serif, system-ui, sans-serif`;
            const text = n.label;
            const pad = 3 / globalScale;
            const tw = ctx.measureText(text).width;
            const ly = y + r + fontSize + pad;
            ctx.fillStyle = "rgba(4,6,15,0.72)";
            const rectR = 3 / globalScale;
            const rx = x - tw / 2 - pad;
            const ry = ly - fontSize;
            ctx.beginPath();
            ctx.roundRect(rx, ry, tw + pad * 2, fontSize + pad, rectR);
            ctx.fill();
            ctx.fillStyle = active || n.kind !== "skill" ? "#e5f6ff" : "rgba(226,232,240,0.85)";
            ctx.textAlign = "center";
            ctx.textBaseline = "alphabetic";
            ctx.fillText(text, x, ly - pad / 2);
          }
          ctx.globalAlpha = 1;
        }}
        nodeCanvasObjectMode={() => "replace"}
      />
    </div>
  );
}
