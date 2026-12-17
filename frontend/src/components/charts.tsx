'use client';

/** Thin-mark charts with hover detail and a table view. One y-axis per chart. */
import { useState } from 'react';
import { Bar, BarChart, CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { calendarDate } from '@/lib/format';
import { Card } from './ui/layout';

export interface Series {
  key: string;
  label: string;
  /** 1 = blue, 2 = orange, 3 = violet (validated against both themes). */
  color: 1 | 2 | 3;
}

interface Props {
  title: string;
  data: ({ date: string } & Record<string, unknown>)[];
  series: Series[];
  type?: 'bar' | 'line';
  format?: (value: number) => string;
  /** Converts stored values into axis units (e.g. seconds to hours). */
  scale?: number;
  target?: { value: number; label: string };
  height?: number;
}

const colour = (slot: number) => `var(--series-${slot})`;

/** Round-numbered axis ticks from zero that cover `max`. */
function niceTicks(max: number) {
  const rough = Math.max(max, 1) / 4;
  const magnitude = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map((n) => n * magnitude).find((n) => n >= rough)!;
  return Array.from({ length: Math.ceil(Math.max(max, 1) / step) + 1 }, (_, i) => i * step);
}

export function TrendChart({ title, data, series, type = 'bar', format = String, scale = 1, target, height = 220 }: Props) {
  const [asTable, setAsTable] = useState(false);
  const rows = data.map((row) => ({
    ...row,
    ...Object.fromEntries(series.map((s) => [s.key, row[s.key] == null ? null : (row[s.key] as number) / scale])),
  }));
  const show = (value: unknown) => (value == null ? 'No data' : format(Math.round((value as number) * scale)));
  const empty = data.every((row) => series.every((s) => !row[s.key]));
  const tick = { fill: 'var(--muted)', fontSize: 11 };
  const many = data.length > 10;

  const ticks = niceTicks(Math.max((target?.value ?? 0) / scale, ...rows.flatMap((row) => series.map((s) => Number((row as Record<string, unknown>)[s.key] ?? 0)))));

  const common = (
    <>
      <CartesianGrid stroke="var(--line)" vertical={false} />
      <XAxis dataKey="date" tick={tick} tickLine={false} axisLine={{ stroke: 'var(--line)' }} minTickGap={8}
        tickFormatter={(d: string) => calendarDate(d, many ? { day: 'numeric', month: 'short' } : { weekday: 'short' })} />
      <YAxis tick={tick} tickLine={false} axisLine={false} width={44}
        ticks={ticks} domain={[0, ticks.at(-1)!]}
        tickFormatter={(v: number) => String(Math.round(v * 10) / 10)} />
      <Tooltip
        cursor={type === 'bar' ? { fill: 'var(--raised)' } : { stroke: 'var(--muted)' }}
        content={({ active, payload, label }) =>
          active && payload?.length ? (
            <div className="rounded-xl border border-line bg-solid px-3 py-2 text-xs shadow-xl">
              <p className="mb-1 font-semibold">{calendarDate(String(label), { weekday: 'short', day: 'numeric', month: 'short' })}</p>
              {series.map((s) => (
                <p key={s.key} className="flex items-center gap-2">
                  <span className="size-2 rounded-full" style={{ background: colour(s.color) }} />
                  <span className="text-muted">{s.label}</span>
                  <span className="ml-auto pl-3 font-semibold">{show((payload[0]!.payload as Record<string, unknown>)[s.key])}</span>
                </p>
              ))}
            </div>
          ) : null
        }
      />
      {target && (
        <ReferenceLine y={target.value / scale} stroke="var(--muted)" strokeDasharray="4 4"
          label={{ value: target.label, position: 'insideTopRight', fill: 'var(--muted)', fontSize: 11 }} />
      )}
    </>
  );

  return (
    <Card>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold">{title}</h2>
        <div className="flex items-center gap-4 text-xs text-muted">
          {series.length > 1 && series.map((s) => (
            <span key={s.key} className="flex items-center gap-1.5">
              <span className="size-2.5 rounded-sm" style={{ background: colour(s.color) }} />{s.label}
            </span>
          ))}
          <button type="button" className="cursor-pointer underline underline-offset-2 hover:text-ink" onClick={() => setAsTable(!asTable)}>
            {asTable ? 'Show chart' : 'Show table'}
          </button>
        </div>
      </div>
      {asTable ? (
        <div className="overflow-auto" style={{ height }}>
          <table className="w-full text-sm">
            <thead className="text-left text-muted">
              <tr><th className="py-1 font-semibold">Date</th>{series.map((s) => <th key={s.key} className="text-right font-semibold">{s.label}</th>)}</tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.date} className="border-t border-line">
                  <td className="py-1.5">{calendarDate(row.date, { weekday: 'short', day: 'numeric', month: 'short' })}</td>
                  {series.map((s) => <td key={s.key} className="text-right tabular-nums">{show((row as Record<string, unknown>)[s.key])}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : empty ? (
        <div className="grid place-items-center text-sm text-muted" style={{ height }}>No data for this period yet.</div>
      ) : (
        <ResponsiveContainer width="100%" height={height}>
          {type === 'bar' ? (
            <BarChart data={rows} margin={{ top: 8, right: 4, bottom: 0, left: -8 }} barGap={2}>
              {common}
              {series.map((s) => (
                <Bar key={s.key} dataKey={s.key} fill={colour(s.color)} radius={[4, 4, 0, 0]} maxBarSize={18} />
              ))}
            </BarChart>
          ) : (
            <LineChart data={rows} margin={{ top: 8, right: 8, bottom: 0, left: -8 }}>
              {common}
              {series.map((s) => (
                <Line key={s.key} dataKey={s.key} type="monotone" stroke={colour(s.color)} strokeWidth={2} connectNulls
                  dot={{ r: 4, fill: colour(s.color), stroke: 'var(--surface-solid)', strokeWidth: 2 }} />
              ))}
            </LineChart>
          )}
        </ResponsiveContainer>
      )}
    </Card>
  );
}

/** Ranked horizontal bars with direct labels, for "time by application". */
export function RankedBars({ rows, format }: { rows: { label: string; note?: string; value: number }[]; format: (v: number) => string }) {
  const max = Math.max(...rows.map((r) => r.value), 1);
  return (
    <ul className="space-y-3">
      {rows.map((row) => (
        <li key={row.label} title={`${row.label}: ${format(row.value)}`}>
          <div className="mb-1 flex justify-between gap-3 text-sm">
            <span className="truncate">{row.label}{row.note && <span className="ml-2 text-xs text-muted">{row.note}</span>}</span>
            <span className="font-semibold tabular-nums">{format(row.value)}</span>
          </div>
          <div className="h-2 rounded-r bg-raised">
            <div className="h-full rounded-r" style={{ width: `${(row.value / max) * 100}%`, background: colour(1) }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

export function ScoreRing({ score, size = 132 }: { score: number | null; size?: number }) {
  const radius = 52;
  const length = 2 * Math.PI * radius;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }} role="img"
      aria-label={score === null ? 'No wellness score yet' : `Wellness score ${score} out of 100`}>
      <svg viewBox="0 0 120 120" className="-rotate-90">
        <defs>
          <linearGradient id="score-ring" x1="0" x2="1" y1="0" y2="1">
            <stop offset="0" stopColor="#3b9bff" /><stop offset="1" stopColor="#a855f7" />
          </linearGradient>
        </defs>
        <circle cx="60" cy="60" r={radius} fill="none" stroke="var(--raised)" strokeWidth="9" />
        <circle cx="60" cy="60" r={radius} fill="none" stroke="url(#score-ring)" strokeWidth="9" strokeLinecap="round"
          strokeDasharray={length} strokeDashoffset={length * (1 - (score ?? 0) / 100)} style={{ transition: 'stroke-dashoffset 900ms ease' }} />
      </svg>
      <div className="absolute inset-0 grid place-content-center text-center">
        <span className="font-display text-3xl font-semibold">{score ?? '–'}</span>
        <span className="text-xs text-muted">out of 100</span>
      </div>
    </div>
  );
}
