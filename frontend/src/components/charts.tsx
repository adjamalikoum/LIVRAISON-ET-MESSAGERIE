import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Palette de graphiques : variables CSS (adaptées au mode sombre). */
export const chart = (n: 1 | 2 | 3 | 4 | 5 | 6, alpha?: number) =>
  alpha === undefined ? `hsl(var(--chart-${n}))` : `hsl(var(--chart-${n}) / ${alpha})`;

export function KpiCard({
  label,
  value,
  hint,
  icon,
  tone = 1,
  spark,
  className,
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  icon: ReactNode;
  tone?: 1 | 2 | 3 | 4 | 5 | 6;
  spark?: number[];
  className?: string;
}) {
  return (
    <div className={cn("relative overflow-hidden rounded-2xl border bg-card p-4 shadow-sm sm:p-5", className)}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-xs font-medium text-muted-foreground">{label}</p>
          <p className="mt-1.5 font-display text-2xl font-extrabold tabular-nums sm:text-3xl">{value}</p>
          {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
        </div>
        <span
          className="grid size-10 shrink-0 place-items-center rounded-xl"
          style={{ background: chart(tone, 0.14), color: chart(tone) }}
        >
          {icon}
        </span>
      </div>
      {spark && spark.length > 1 && <Sparkline values={spark} tone={tone} className="mt-3 h-10 w-full" />}
    </div>
  );
}

export function Sparkline({ values, tone = 1, className }: { values: number[]; tone?: 1 | 2 | 3 | 4 | 5 | 6; className?: string }) {
  const max = Math.max(...values, 1);
  const pts = values.map((v, i) => [(i / (values.length - 1)) * 100, 28 - (v / max) * 24] as const);
  const line = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join(" ");
  return (
    <svg viewBox="0 0 100 30" preserveAspectRatio="none" className={className} aria-hidden="true">
      <path d={`${line} L100 30 L0 30 Z`} fill={chart(tone, 0.14)} />
      <path d={line} fill="none" stroke={chart(tone)} strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

export interface Slice {
  label: string;
  value: number;
  color: string;
}

export function DonutChart({
  data,
  centerValue,
  centerLabel,
  format = (n: number) => String(n),
  className,
}: {
  data: Slice[];
  centerValue?: ReactNode;
  centerLabel?: string;
  format?: (n: number) => string;
  className?: string;
}) {
  const total = data.reduce((s, d) => s + d.value, 0);
  const r = 46;
  const C = 2 * Math.PI * r;
  let offset = 0;
  return (
    <div className={cn("flex flex-col items-center gap-5 sm:flex-row", className)}>
      <div className="relative size-44 shrink-0">
        <svg viewBox="0 0 120 120" className="size-full -rotate-90" role="img" aria-label={`Répartition : ${data.map((d) => `${d.label} ${d.value}`).join(", ")}`}>
          <circle cx="60" cy="60" r={r} fill="none" stroke="hsl(var(--muted))" strokeWidth="14" />
          {total > 0 &&
            data.map((d) => {
              const len = (d.value / total) * C;
              const el = (
                <circle
                  key={d.label}
                  cx="60"
                  cy="60"
                  r={r}
                  fill="none"
                  stroke={d.color}
                  strokeWidth="14"
                  strokeDasharray={`${Math.max(len - 1.5, 0)} ${C}`}
                  strokeDashoffset={-offset}
                />
              );
              offset += len;
              return el;
            })}
        </svg>
        <div className="absolute inset-0 grid place-items-center text-center">
          <div>
            <p className="font-display text-3xl font-extrabold tabular-nums">{centerValue ?? total}</p>
            {centerLabel && <p className="text-xs text-muted-foreground">{centerLabel}</p>}
          </div>
        </div>
      </div>
      <ul className="w-full min-w-0 flex-1 space-y-2">
        {data.map((d) => (
          <li key={d.label} className="flex items-center gap-2.5 text-sm">
            <span className="size-3 shrink-0 rounded-[4px]" style={{ background: d.color }} />
            <span className="min-w-0 flex-1 truncate">{d.label}</span>
            <span className="font-semibold tabular-nums">{format(d.value)}</span>
            <span className="w-10 text-right text-xs tabular-nums text-muted-foreground">
              {total ? Math.round((d.value / total) * 100) : 0}%
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function BarChart({
  labels,
  series,
  height = 220,
  width = 560,
}: {
  labels: string[];
  series: { name: string; color: string; values: number[] }[];
  height?: number;
  width?: number;
}) {
  const W = width;
  const padL = 30;
  const padB = 28;
  const padT = 10;
  const max = Math.max(1, ...series.flatMap((s) => s.values));
  const niceMax = Math.ceil(max / 4) * 4 || 4;
  const innerW = W - padL - 6;
  const innerH = height - padB - padT;
  const group = innerW / labels.length;
  const bw = Math.min(26, (group * 0.72) / series.length);
  return (
    <div>
      <div className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-xs">
        {series.map((s) => (
          <span key={s.name} className="inline-flex items-center gap-1.5 text-muted-foreground">
            <span className="size-2.5 rounded-[3px]" style={{ background: s.color }} /> {s.name}
          </span>
        ))}
      </div>
      <svg viewBox={`0 0 ${W} ${height}`} className="h-auto w-full" role="img" aria-label="Histogramme">
        {[0, 1, 2, 3, 4].map((i) => {
          const y = padT + innerH - (i / 4) * innerH;
          return (
            <g key={i}>
              <line x1={padL} x2={W - 6} y1={y} y2={y} stroke="hsl(var(--border))" strokeDasharray={i ? "3 4" : undefined} />
              <text x={padL - 6} y={y + 4} textAnchor="end" fontSize="11" fill="hsl(var(--muted-foreground))">
                {Math.round((niceMax * i) / 4)}
              </text>
            </g>
          );
        })}
        {labels.map((l, gi) => {
          const gx = padL + gi * group + (group - bw * series.length - (series.length - 1) * 3) / 2;
          return (
            <g key={l + gi}>
              {series.map((s, si) => {
                const h = (s.values[gi] / niceMax) * innerH;
                return (
                  <rect key={s.name} x={gx + si * (bw + 3)} y={padT + innerH - h} width={bw} height={Math.max(h, 0)} rx="4" fill={s.color}>
                    <title>{`${s.name} · ${l} : ${s.values[gi]}`}</title>
                  </rect>
                );
              })}
              <text x={padL + gi * group + group / 2} y={height - 8} textAnchor="middle" fontSize="11" fill="hsl(var(--muted-foreground))">
                {l}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export function HBar({ rows, format = (n: number) => String(n) }: { rows: { label: string; value: number; color?: string }[]; format?: (n: number) => string }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className="space-y-3.5">
      {rows.map((r, i) => (
        <li key={r.label}>
          <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
            <span className="min-w-0 truncate">{r.label}</span>
            <span className="font-semibold tabular-nums">{format(r.value)}</span>
          </div>
          <div className="h-2.5 overflow-hidden rounded-full bg-muted">
            <div className="h-full rounded-full" style={{ width: `${(r.value / max) * 100}%`, background: r.color ?? chart(((i % 6) + 1) as 1) }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

export function ProgressBar({ value, tone = 1 }: { value: number; tone?: 1 | 2 | 3 | 4 | 5 | 6 }) {
  return (
    <div className="h-2 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={Math.round(value)} aria-valuemin={0} aria-valuemax={100}>
      <div className="h-full rounded-full transition-[width] duration-500" style={{ width: `${value}%`, background: chart(tone) }} />
    </div>
  );
}

export function Panel({ title, subtitle, action, children, className }: { title: string; subtitle?: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn("rounded-2xl border bg-card p-5 shadow-sm", className)}>
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-display text-lg font-bold">{title}</h2>
          {subtitle && <p className="text-xs text-muted-foreground">{subtitle}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}
