import React, { useState } from 'react';
import { formatPorcentajeVE, formatUSDVE } from '../../utils/formato';

export interface LineSeriesDef {
  key: string;
  label: string;
  color: string;
  values: number[];
}

interface SvgEvolutivoLineChartProps {
  labels: string[];
  series: LineSeriesDef[];
  showDecimals?: boolean;
  height?: number;
}

function buildSmoothPath(pts: Array<{ x: number; y: number }>): string {
  if (pts.length === 0) return '';
  if (pts.length === 1) return `M ${pts[0].x} ${pts[0].y}`;
  let d = `M ${pts[0].x} ${pts[0].y}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i];
    const p1 = pts[i + 1];
    const cx = (p0.x + p1.x) / 2;
    d += ` C ${cx} ${p0.y}, ${cx} ${p1.y}, ${p1.x} ${p1.y}`;
  }
  return d;
}

export const SvgEvolutivoLineChart: React.FC<SvgEvolutivoLineChartProps> = ({
  labels,
  series,
  showDecimals = false,
  height = 220,
}) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [hiddenKeys, setHiddenKeys] = useState<Set<string>>(new Set());

  const activeSeries = series.filter((s) => !hiddenKeys.has(s.key));
  const maxVal = Math.max(
    ...activeSeries.flatMap((s) => s.values),
    1
  );

  const W = 960;
  const H = height;
  const padL = 48;
  const padR = 16;
  const padT = 14;
  const padB = 26;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const getX = (i: number) =>
    labels.length <= 1 ? padL + plotW / 2 : padL + (i / (labels.length - 1)) * plotW;
  const getY = (v: number) => padT + plotH - (Math.max(0, v) / maxVal) * plotH;

  const toggleKey = (k: string) => {
    setHiddenKeys((prev) => {
      const next = new Set(prev);
      if (next.has(k)) next.delete(k);
      else if (activeSeries.length > 1) next.add(k);
      return next;
    });
  };

  return (
    <div className="space-y-2">
      <div className="relative w-full">
        {hoverIdx !== null && (
          <div className="absolute top-1 right-2 z-10 px-2.5 py-1 rounded-lg bg-slate-900/95 text-white text-[11px] flex flex-wrap items-center gap-2.5 shadow-sm pointer-events-none">
            <span className="font-bold">{labels[hoverIdx]}:</span>
            {activeSeries.map((s) => (
              <span key={s.key} className="inline-flex items-center gap-1 font-mono">
                <span
                  className="w-2 h-2 rounded-full"
                  style={{ backgroundColor: s.color }}
                />
                <span>{s.label}:</span>
                <strong>{formatUSDVE(s.values[hoverIdx] || 0, showDecimals)}</strong>
              </span>
            ))}
          </div>
        )}
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="w-full overflow-visible"
          style={{ height: `${height}px` }}
        >
          {[0, 0.25, 0.5, 0.75, 1].map((t) => {
            const y = padT + plotH * (1 - t);
            const val = maxVal * t;
            const lbl =
              val >= 1000
                ? `$${Math.round(val / 1000)}k`
                : `$${Math.round(val)}`;
            return (
              <g key={t}>
                <line
                  x1={padL}
                  y1={y}
                  x2={W - padR}
                  y2={y}
                  stroke="#e2e8f0"
                  strokeDasharray="3 3"
                />
                <text
                  x={padL - 8}
                  y={y + 3}
                  textAnchor="end"
                  className="fill-slate-400 text-[10px] font-mono"
                >
                  {lbl}
                </text>
              </g>
            );
          })}

          {hoverIdx !== null && (
            <line
              x1={getX(hoverIdx)}
              y1={padT}
              x2={getX(hoverIdx)}
              y2={padT + plotH}
              stroke="#94a3b8"
              strokeDasharray="3 3"
            />
          )}

          {activeSeries.map((s) => {
            const pts = labels.map((_, i) => ({
              x: getX(i),
              y: getY(s.values[i] || 0),
            }));
            return (
              <g key={s.key}>
                <path
                  d={buildSmoothPath(pts)}
                  fill="none"
                  stroke={s.color}
                  strokeWidth={2.5}
                />
                {pts.map((pt, i) => (
                  <circle
                    key={i}
                    cx={pt.x}
                    cy={pt.y}
                    r={hoverIdx === i ? 4.5 : 3}
                    fill={s.color}
                    stroke="#ffffff"
                    strokeWidth={1.5}
                  />
                ))}
              </g>
            );
          })}

          {labels.map((lbl, i) => {
            const x = getX(i);
            const colW = labels.length <= 1 ? plotW : plotW / (labels.length - 1);
            return (
              <g key={lbl}>
                <text
                  x={x}
                  y={H - 6}
                  textAnchor="middle"
                  className={`text-[10px] font-bold ${
                    hoverIdx === i ? 'fill-slate-900' : 'fill-slate-500'
                  }`}
                >
                  {lbl}
                </text>
                <rect
                  x={x - colW / 2}
                  y={padT}
                  width={colW}
                  height={plotH + 18}
                  fill="transparent"
                  onMouseEnter={() => setHoverIdx(i)}
                  onMouseLeave={() => setHoverIdx(null)}
                />
              </g>
            );
          })}
        </svg>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
        {series.map((s) => {
          const hidden = hiddenKeys.has(s.key);
          return (
            <button
              key={s.key}
              type="button"
              onClick={() => toggleKey(s.key)}
              className={`inline-flex items-center gap-1.5 text-[11px] font-semibold cursor-pointer transition-opacity ${
                hidden ? 'opacity-40 line-through' : 'opacity-100'
              }`}
            >
              <span
                className="w-2.5 h-2.5 rounded-full"
                style={{ backgroundColor: s.color }}
              />
              <span className="text-slate-700">{s.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
};

export interface PieSliceDef {
  label: string;
  value: number;
  color: string;
}

export const SvgDistribucionPieChart: React.FC<{
  slices: PieSliceDef[];
  showDecimals?: boolean;
}> = ({ slices, showDecimals = false }) => {
  const valid = slices.filter((s) => s.value > 0.01);
  const total = valid.reduce((acc, s) => acc + s.value, 0);

  const cx = 80;
  const cy = 80;
  const r = 72;

  let startAngle = -Math.PI / 2;
  const paths = valid.map((s) => {
    const pct = total > 0 ? s.value / total : 0;
    const angle = pct * Math.PI * 2;
    const endAngle = startAngle + angle;
    const x1 = cx + r * Math.cos(startAngle);
    const y1 = cy + r * Math.sin(startAngle);
    const x2 = cx + r * Math.cos(endAngle);
    const y2 = cy + r * Math.sin(endAngle);
    const largeArc = angle > Math.PI ? 1 : 0;
    const midAngle = startAngle + angle / 2;
    const lx = cx + r * 0.62 * Math.cos(midAngle);
    const ly = cy + r * 0.62 * Math.sin(midAngle);
    const d =
      pct >= 0.999
        ? `M ${cx} ${cy - r} A ${r} ${r} 0 1 1 ${cx - 0.01} ${cy - r} Z`
        : `M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 ${largeArc} 1 ${x2} ${y2} Z`;
    startAngle = endAngle;
    return { ...s, d, pct: pct * 100, lx, ly };
  });

  return (
    <div className="flex flex-col sm:flex-row items-center gap-5">
      <svg viewBox="0 0 160 160" className="w-40 h-40 shrink-0">
        {total <= 0 ? (
          <circle cx={cx} cy={cy} r={r} fill="#e2e8f0" />
        ) : (
          paths.map((p) => (
            <g key={p.label}>
              <path d={p.d} fill={p.color} stroke="#ffffff" strokeWidth={1.5} />
              {p.pct >= 6 && (
                <text
                  x={p.lx}
                  y={p.ly + 3}
                  textAnchor="middle"
                  className="fill-white text-[10px] font-bold font-mono"
                >
                  {Math.round(p.pct)}%
                </text>
              )}
            </g>
          ))
        )}
      </svg>

      <div className="flex-1 w-full space-y-2.5">
        {slices.map((s) => {
          const pct = total > 0 ? (s.value / total) * 100 : 0;
          return (
            <div key={s.label} className="flex items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="w-2.5 h-2.5 rounded-xs shrink-0"
                  style={{ backgroundColor: s.color }}
                />
                <span className="font-semibold text-slate-700 truncate">{s.label}</span>
              </div>
              <div className="text-right font-mono shrink-0">
                <div className="font-bold text-slate-900">
                  {formatUSDVE(s.value, showDecimals)}
                </div>
                <div className="text-[10px] text-slate-400">
                  {formatPorcentajeVE(pct, 1)}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
