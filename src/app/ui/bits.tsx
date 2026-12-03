// Small building blocks: buttons, bars, icons, plane drawings and charts.
import type { ComponentChildren, JSX } from "preact";
import type { PlaneType } from "../../sim/planes";
import { sfx } from "../store";

const ICONS: Record<string, string> = {
  routes: "M4 18c3-9 13-9 16 0M4 18h.01M20 18h.01M12 11.2V11",
  plane: "M21 12c0-1-1-1.6-2.2-1.6h-4.3L10 3H8l2.2 7.4H6.3L4.6 8.3H3L4.2 12 3 15.7h1.6l1.7-2.1h3.9L8 21h2l4.5-7.4h4.3C20 13.6 21 13 21 12z",
  money: "M12 3v18M16.5 7.5c-.6-1.4-2.3-2.2-4.5-2.2-2.6 0-4.5 1.2-4.5 3.2 0 4.4 9.3 2.2 9.3 6.8 0 2-2 3.4-4.8 3.4-2.5 0-4.4-1-5-2.7",
  rivals: "M4 20V10l4-3 4 3v10M12 20V6l4-3 4 3v14M2 20h20",
  more: "M5 12h.01M12 12h.01M19 12h.01",
  news: "M4 5h13v14H6a2 2 0 0 1-2-2V5zm13 4h3v8a2 2 0 0 1-2 2M7 9h7M7 12.5h7M7 16h4",
  goals: "M8 4h8v5a4 4 0 0 1-8 0V4zM8 6H5c0 3 1 4.5 3.2 4.8M16 6h3c0 3-1 4.500-3.200 4.800M12 13v4M8.500 20h7",
  settings: "M12 8.500a3.500 3.500 0 1 0 0 7 3.500 3.500 0 0 0 0-7zM19 12a7 7 0 0 0-.1-1.300l2-1.500-2-3.400-2.300.9a7 7 0 0 0-2.200-1.300L14 3h-4l-.4 2.400a7 7 0 0 0-2.200 1.300l-2.300-.9-2 3.400 2 1.500a7 7 0 0 0 0 2.600l-2 1.500 2 3.400 2.300-.9a7 7 0 0 0 2.200 1.300L10 21h4l.4-2.400a7 7 0 0 0 2.200-1.300l2.300.9 2-3.400-2-1.500c.07-.4.1-.9.1-1.300z",
  play: "M7 4.500v15l12-7.500z",
  pause: "M7 5h3.500v14H7zM13.500 5H17v14h-3.500z",
  close: "M6 6l12 12M18 6L6 18",
  back: "M14 5l-7 7 7 7",
  plus: "M12 5v14M5 12h14",
  minus: "M5 12h14",
  shop: "M4 8h16l-1.500 11h-13zM8 8V6a4 4 0 0 1 8 0v2",
  world: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18",
  good: "M5 12.500l4.500 4.500L19 7.500",
  bad: "M12 4l9 16H3zM12 10v4.500M12 17.500v.01",
  rival: "M4 20V10l4-3 4 3v10M12 20V6l4-3 4 3v14",
  goal: "M12 3l2.600 5.600 6.100.700-4.500 4.200 1.200 6-5.400-3-5.400 3 1.200-6L3.300 9.300l6.100-.700z",
  eye: "M2 12s3.600-6.500 10-6.500S22 12 22 12s-3.600 6.500-10 6.500S2 12 2 12zm10-3a3 3 0 1 0 0 6 3 3 0 0 0 0-6z",
  pin: "M12 21s6.500-6 6.500-11a6.500 6.500 0 0 0-13 0c0 5 6.500 11 6.500 11zm0-13.500a2.500 2.500 0 1 0 0 5 2.500 2.500 0 0 0 0-5z",
  trash: "M5 7h14M9 7V4.500h6V7M7 7l1 13h8l1-13",
  wrench: "M14.500 6a4 4 0 0 0 4.800 4.800L21 12.500l-8.500 8.500-3-3L18 9.500M5 19l5-5",
  seat: "M7 4v9h9v6M7 13l-2 6M16 13h2.500",
};
export function Icon({ n, size = 20 }: { n: string; size?: number }) {
  const fill = n === "play" || n === "pause";
  return (
    <svg class="ico" width={size} height={size} viewBox="0 0 24 24" fill={fill ? "currentColor" : "none"} stroke={fill ? "none" : "currentColor"} stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d={ICONS[n] ?? ICONS.more} />
    </svg>
  );
}

type BtnProps = { children: ComponentChildren; onClick?: () => void; kind?: "main" | "plain" | "ghost" | "danger"; disabled?: boolean; small?: boolean; wide?: boolean; tut?: string; title?: string; quiet?: boolean; cls?: string };
export function Btn({ children, onClick, kind = "plain", disabled, small, wide, tut, title, quiet, cls }: BtnProps) {
  return (
    <button
      type="button"
      class={`btn btn-${kind}${small ? " btn-s" : ""}${wide ? " btn-w" : ""}${cls ? " " + cls : ""}`}
      disabled={disabled}
      data-tut={tut}
      title={title}
      aria-label={title}
      onClick={() => {
        if (!quiet) sfx("ui_click", 0.7);
        onClick?.();
      }}
    >
      {children}
    </button>
  );
}

export function Seg<T extends string | number>({ value, options, onChange }: { value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div class="seg" role="tablist" data-n={options.length}>
      {options.map(([v, label]) => (
        <button type="button" role="tab" aria-selected={v === value} class={v === value ? "on" : ""} onClick={() => { sfx("ui_click", 0.6); onChange(v); }}>
          {label}
        </button>
      ))}
    </div>
  );
}

export function Stat({ label, value, tone, sub }: { label: string; value: ComponentChildren; tone?: "good" | "bad" | "warn" | ""; sub?: ComponentChildren }) {
  return (
    <div class="stat">
      <div class="stat-l">{label}</div>
      <div class={`stat-v num ${tone ?? ""}`}>{value}</div>
      {sub ? <div class="stat-s">{sub}</div> : null}
    </div>
  );
}

export function Bar({ v, tone }: { v: number; tone?: string }) {
  const p = Math.max(0, Math.min(1, v || 0));
  return (
    <div class="bar" role="img" aria-label={Math.round(p * 100) + "%"}>
      <i class={tone ?? (p > 0.85 ? "good" : p < 0.45 ? "bad" : "")} style={{ width: p * 100 + "%" }} />
    </div>
  );
}

export function Slider({ value, min, max, step, onInput, label }: { value: number; min: number; max: number; step: number; onInput: (v: number) => void; label?: string }) {
  return <input class="slider" type="range" aria-label={label} min={min} max={max} step={step} value={value} onInput={(e) => onInput(+(e.currentTarget as HTMLInputElement).value)} />;
}

export function Stepper({ value, onChange, min, max, label }: { value: number; onChange: (v: number) => void; min: number; max: number; label?: string }) {
  return (
    <div class="stepper" aria-label={label}>
      <button type="button" disabled={value <= min} onClick={() => { sfx("ui_click", 0.6); onChange(Math.max(min, value - 1)); }} aria-label="−"><Icon n="minus" size={18} /></button>
      <span class="num">{value}</span>
      <button type="button" disabled={value >= max} onClick={() => { sfx("ui_click", 0.6); onChange(Math.min(max, value + 1)); }} aria-label="+"><Icon n="plus" size={18} /></button>
    </div>
  );
}

/** A plane seen from above, drawn from its type's shape. */
export function PlaneArt({ t, size = 64, color }: { t: PlaneType; size?: number; color?: string }) {
  const s = t.shape;
  const len = 46 * s.len + (t.kind === "sst" ? 8 : 0);
  const fat = (s.fat ?? 1) * (3.2 + t.size * 0.75);
  const nose = 50 - len / 2 - 2, tail = 50 + len / 2;
  const span = Math.min(47, (20 + t.size * 5.2) * (t.kind === "sst" ? 0.62 : t.kind === "hydrogen" ? 1.05 : 1));
  const sweep = s.sweep;
  const rootY = 50 - len * 0.08 + sweep * 2, tipBack = sweep * span * 0.75;
  const chord = 7 + t.size * 1.6 + (t.kind === "sst" ? 18 : 0), tipChord = t.kind === "sst" ? 2 : 3 + t.size * 0.4;
  const parts: JSX.Element[] = [];
  const wing = (side: number) => `M50 ${rootY} L${50 + side * span} ${rootY + tipBack} L${50 + side * span} ${rootY + tipBack + tipChord} L50 ${rootY + chord} Z`;
  const stabY = tail - 7, stabSpan = span * 0.36;
  const stab = (side: number) => `M50 ${stabY - 3} L${50 + side * stabSpan} ${stabY + 1 + sweep * 5} L${50 + side * stabSpan} ${stabY + 4 + sweep * 5} L50 ${stabY + 3} Z`;
  const body = `M50 ${nose} C${50 + fat} ${nose + 5} ${50 + fat} ${nose + 12} ${50 + fat} ${nose + 16} L${50 + fat * 0.9} ${tail - 12} Q${50 + fat * 0.3} ${tail} 50 ${tail} Q${50 - fat * 0.3} ${tail} ${50 - fat * 0.9} ${tail - 12} L${50 - fat} ${nose + 16} C${50 - fat} ${nose + 12} ${50 - fat} ${nose + 5} 50 ${nose} Z`;
  const eng = s.eng;
  const engines: JSX.Element[] = [];
  const perSide = Math.ceil(eng / 2);
  if (s.pos === "tail" || (s.pos === "mix" && eng === 3)) {
    const n = s.pos === "mix" ? 0 : perSide;
    for (let i = 0; i < n; i++) for (const side of [-1, 1]) engines.push(<rect x={50 + side * (fat + 1.6) - 1.7} y={tail - 20 + i * 2} width="3.4" height="8" rx="1.6" />);
    if (eng % 2) engines.push(<rect x={48.4} y={tail - 15} width="3.2" height="9" rx="1.5" />);
  }
  if (s.pos === "wing" || s.pos === "prop" || s.pos === "mix") {
    const n = s.pos === "mix" ? 1 : perSide;
    for (let i = 0; i < n; i++) {
      const f = n === 1 ? 0.4 : 0.3 + i * 0.3;
      for (const side of [-1, 1]) {
        const x = 50 + side * span * f, y = rootY + tipBack * f;
        if (s.pos === "prop") {
          engines.push(<rect x={x - 1.6} y={y - 6} width="3.2" height="9" rx="1.4" />);
          engines.push(<rect x={x - 5} y={y - 7.4} width="10" height="1.3" rx="0.6" />);
        } else engines.push(<rect x={x - 1.8} y={y - 5} width="3.6" height={7 + t.size * 0.5} rx="1.7" />);
      }
    }
  }
  parts.push(<path d={wing(-1)} />, <path d={wing(1)} />);
  if (t.kind !== "sst") parts.push(<path d={stab(-1)} />, <path d={stab(1)} />);
  parts.push(<g>{engines}</g>, <path d={body} />);
  return (
    <svg class="plane-art" width={size} height={size} viewBox="0 0 100 100" aria-hidden="true">
      <g fill="var(--panel)" stroke="var(--ink)" stroke-width="1.6" stroke-linejoin="round">{parts}</g>
      <path d={`M50 ${tail - 16} L50 ${tail - 1}`} stroke={color ?? "var(--accent)"} stroke-width={Math.max(2.2, fat * 0.5)} stroke-linecap="round" />
      <path d={`M${50 - fat * 0.5} ${nose + 9} Q50 ${nose + 5.5} ${50 + fat * 0.5} ${nose + 9}`} stroke="var(--ink)" stroke-width="1.5" fill="none" />
    </svg>
  );
}

/** Bars (profit by month) or a line (value by year). */
export function Chart({ data, kind = "bars", height = 110, labels, fmt }: { data: number[]; kind?: "bars" | "line"; height?: number; labels?: string[]; fmt?: (v: number) => string }) {
  const w = 300, h = height, padB = labels ? 14 : 4, padT = 12;
  if (!data.length) return <div class="chart-empty">–</div>;
  const max = Math.max(0, ...data), min = Math.min(0, ...data);
  const span = max - min || 1;
  const y = (v: number) => padT + ((max - v) / span) * (h - padT - padB);
  const n = data.length;
  const bw = (w - 8) / n;
  const els: JSX.Element[] = [];
  if (kind === "bars") {
    data.forEach((v, i) => {
      const y0 = y(Math.max(0, v)), y1 = y(Math.min(0, v));
      els.push(<rect class={v >= 0 ? "c-good" : "c-bad"} x={4 + i * bw + bw * 0.12} y={y0} width={Math.max(1, bw * 0.76)} height={Math.max(1, y1 - y0)} />);
    });
  } else {
    const pts = data.map((v, i) => `${4 + (n === 1 ? 0.5 : i / (n - 1)) * (w - 8)},${y(v)}`).join(" ");
    els.push(<polygon class="c-area" points={`4,${y(0)} ${pts} ${w - 4},${y(0)}`} />);
    els.push(<polyline class="c-line" points={pts} fill="none" />);
  }
  return (
    <svg class="chart" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" role="img" style={{ height: h + "px" }}>
      <line class="c-axis" x1="0" x2={w} y1={y(0)} y2={y(0)} />
      {els}
      {fmt ? <text class="c-text" x="4" y="9">{fmt(max)}</text> : null}
      {labels ? labels.map((l, i) => (l ? <text class="c-text" x={4 + (kind === "bars" ? i * bw + bw / 2 : (n === 1 ? 0.5 : i / (n - 1)) * (w - 8))} y={h - 2} text-anchor={i === 0 ? "start" : i === n - 1 ? "end" : "middle"}>{l}</text> : null)) : null}
    </svg>
  );
}

/** A row of parts that add up, with a legend. */
export function Stack({ parts }: { parts: [string, number][] }) {
  const tot = parts.reduce((s, p) => s + Math.max(0, p[1]), 0) || 1;
  return (
    <div class="stack">
      <div class="stack-bar">{parts.map((p, i) => (p[1] > 0 ? <i class={`k${i % 8}`} style={{ width: (p[1] / tot) * 100 + "%" }} /> : null))}</div>
      <div class="stack-legend">
        {parts.map((p, i) => (p[1] > 0 ? <span><i class={`k${i % 8}`} />{p[0]} <b class="num">{Math.round((p[1] / tot) * 100)}%</b></span> : null))}
      </div>
    </div>
  );
}

export function Logo({ size = 1 }: { size?: number }) {
  return (
    <span class="logo" style={{ fontSize: size + "em" }}>
      <span class="logo-word">Contrail</span>
      <svg class="logo-trail" viewBox="0 0 120 14" preserveAspectRatio="none" aria-hidden="true">
        <path d="M2 11 C40 12 80 9 104 4" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-dasharray="1 5 4 5 9 5 200" />
        <path d="M118 2l-12 1 5 5z" fill="currentColor" />
      </svg>
    </span>
  );
}
