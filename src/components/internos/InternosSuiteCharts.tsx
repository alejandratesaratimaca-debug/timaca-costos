import React, { useMemo, useState } from 'react';
import { formatNumeroVE, formatPorcentajeVE, formatUSDCompactoVE, formatUSDVE, formatVariacionVE } from '../../utils/formato';

export interface LineSeriesDef {
  key: string;
  label: string;
  color: string;
  values: number[];
  dashed?: boolean;
}

interface SvgEvolutivoLineChartProps {
  labels: string[];
  series: LineSeriesDef[];
  showDecimals?: boolean;
  height?: number;
  showPointValues?: boolean;
  activeIndex?: number | null;
  areaGradientColor?: string;
  onPointClick?: (idx: number) => void;
}

function buildSmoothPath(pts: Array<{ x: number; y: number }>, minY = 0, maxY = 1000): string {
  if (pts.length === 0) return '';
  if (pts.length === 1) return `M ${pts[0].x} ${pts[0].y}`;
  let d = `M ${pts[0].x} ${pts[0].y}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i];
    const p1 = pts[i + 1];
    const cx = (p0.x + p1.x) / 2;
    const cy0 = Math.max(minY, Math.min(maxY, p0.y));
    const cy1 = Math.max(minY, Math.min(maxY, p1.y));
    d += ` C ${cx} ${cy0}, ${cx} ${cy1}, ${p1.x} ${p1.y}`;
  }
  return d;
}

export const SvgEvolutivoLineChart: React.FC<SvgEvolutivoLineChartProps> = ({
  labels,
  series,
  showDecimals = false,
  height = 220,
  showPointValues = false,
  activeIndex = null,
  areaGradientColor,
  onPointClick,
}) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [hiddenKeys, setHiddenKeys] = useState<Set<string>>(new Set());
  const gradId = useMemo(() => `suiteEvoGrad-${Math.random().toString(36).slice(2, 8)}`, []);

  const activeSeries = series.filter((s) => !hiddenKeys.has(s.key));
  const maxVal = Math.max(
    ...activeSeries.flatMap((s) => s.values),
    1
  );

  const W = 960;
  const H = height;
  const padL = 52;
  const padR = 20;
  const padT = showPointValues ? 22 : 14;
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
          {areaGradientColor && (
            <defs>
              <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={areaGradientColor} stopOpacity="0.16" />
                <stop offset="100%" stopColor={areaGradientColor} stopOpacity="0.01" />
              </linearGradient>
            </defs>
          )}
          {[0, 0.25, 0.5, 0.75, 1].map((t) => {
            const y = padT + plotH * (1 - t);
            const val = maxVal * t;
            const lbl =
              val >= 1000
                ? `$${formatNumeroVE(Math.round(val / 1000), 0)}k`
                : `$${formatNumeroVE(Math.round(val), 0)}`;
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

          {activeSeries.map((s, sIdx) => {
            const pts = labels.map((_, i) => ({
              x: getX(i),
              y: getY(s.values[i] || 0),
            }));
            const smoothPath = buildSmoothPath(pts, padT, padT + plotH);
            const areaPath =
              areaGradientColor && sIdx === 0 && pts.length > 1
                ? `${smoothPath} L ${pts[pts.length - 1].x} ${padT + plotH} L ${pts[0].x} ${padT + plotH} Z`
                : '';
            return (
              <g key={s.key}>
                {areaPath && <path d={areaPath} fill={`url(#${gradId})`} />}
                <path
                  d={smoothPath}
                  fill="none"
                  stroke={s.color}
                  strokeWidth={s.dashed ? 2 : 2.6}
                  strokeDasharray={s.dashed ? '5 4' : undefined}
                  opacity={s.dashed ? 0.8 : 1}
                />
                {pts.map((pt, i) => {
                  const isActive = hoverIdx === i || activeIndex === i;
                  return (
                    <g key={i}>
                      {showPointValues && sIdx === 0 && (
                        <text
                          x={pt.x}
                          y={Math.max(11, pt.y - 9)}
                          textAnchor="middle"
                          className={`text-[10px] font-mono ${
                            isActive ? 'fill-[#0f2952] font-extrabold' : 'fill-slate-600 font-semibold'
                          }`}
                        >
                          {formatUSDCompactoVE(s.values[i] || 0, 0)}
                        </text>
                      )}
                      <circle
                        cx={pt.x}
                        cy={pt.y}
                        r={isActive ? 5 : 3.2}
                        fill={isActive && sIdx === 0 ? '#0f2952' : s.color}
                        stroke="#ffffff"
                        strokeWidth={1.6}
                      />
                    </g>
                  );
                })}
              </g>
            );
          })}

          {labels.map((lbl, i) => {
            const x = getX(i);
            const colW = labels.length <= 1 ? plotW : plotW / Math.max(1, labels.length - 1);
            const isSel = hoverIdx === i || activeIndex === i;
            return (
              <g key={lbl}>
                <text
                  x={x}
                  y={H - 6}
                  textAnchor="middle"
                  className={`text-[10px] ${
                    isSel ? 'fill-[#0f2952] font-black' : 'fill-slate-500 font-bold'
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
                  className={onPointClick ? 'cursor-pointer' : undefined}
                  onMouseEnter={() => setHoverIdx(i)}
                  onMouseLeave={() => setHoverIdx(null)}
                  onClick={onPointClick ? () => onPointClick(i) : undefined}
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

export interface VariacionBarItem {
  cuentaAux: string;
  nombre: string;
  currUsd: number;
  prevUsd: number;
  pct: number | null;
}

export const SuiteVariacionChart: React.FC<{
  items: VariacionBarItem[];
  title: string;
  subtitle?: string;
  currMesLabel: string;
  prevMesLabel: string | null;
  defaultLimit?: number;
  expandedLimit?: number;
  emphasizeCuenta?: boolean;
  accentColor?: string;
  showDecimals?: boolean;
  emptyText?: string;
  onItemDoubleClick?: (item: VariacionBarItem) => void;
}> = ({
  items,
  title,
  subtitle = 'Doble clic en cualquier barra abre el Explorador de Detalle',
  currMesLabel,
  prevMesLabel,
  defaultLimit = 5,
  expandedLimit = 10,
  emphasizeCuenta = false,
  accentColor = '#0f2952',
  showDecimals = false,
  emptyText = 'Sin movimientos registrados en el período.',
  onItemDoubleClick,
}) => {
  const [showAll, setShowAll] = useState(false);
  const shown = showAll ? items.slice(0, expandedLimit) : items.slice(0, defaultLimit);
  const maxBar = useMemo(() => {
    let m = 0;
    for (const it of shown) {
      m = Math.max(m, Math.abs(it.currUsd), Math.abs(it.prevUsd));
    }
    return Math.max(m, 1);
  }, [shown]);

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs flex flex-col justify-between h-full">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div>
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-800">
            {title}
          </h3>
          <p className="text-[11px] text-slate-500">{subtitle}</p>
        </div>
        {items.length > defaultLimit && (
          <button
            type="button"
            onClick={() => setShowAll((v) => !v)}
            className="px-2.5 py-1 rounded-md text-[11px] font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
          >
            {showAll ? `Ver Top ${defaultLimit}` : `Ver Top ${Math.min(expandedLimit, items.length)}`}
          </button>
        )}
      </div>

      {shown.length === 0 ? (
        <div className="py-12 text-center text-xs text-slate-400">{emptyText}</div>
      ) : (
        <div className="space-y-2.5 flex-1">
          {shown.map((it) => {
            const prevW = (Math.max(0, it.prevUsd) / maxBar) * 100;
            const currW = (Math.max(0, it.currUsd) / maxBar) * 100;
            const varInfo = it.pct !== null ? formatVariacionVE(it.pct, 0) : null;
            return (
              <div
                key={it.cuentaAux}
                onDoubleClick={() => onItemDoubleClick?.(it)}
                title={`${it.cuentaAux} — ${it.nombre}\n${currMesLabel}: ${formatUSDVE(it.currUsd, showDecimals)}${prevMesLabel ? ` | ${prevMesLabel}: ${formatUSDVE(it.prevUsd, showDecimals)}` : ''}\nDoble clic abre el Explorador`}
                className={`grid grid-cols-12 items-center gap-2 group ${onItemDoubleClick ? 'cursor-pointer' : ''}`}
              >
                <div className="col-span-5 pr-1 text-right">
                  {emphasizeCuenta ? (
                    <>
                      <div className="text-[11px] font-mono font-extrabold text-[#0f2952] truncate group-hover:text-blue-700">
                        {it.cuentaAux}
                      </div>
                      <div className="text-[10px] text-slate-500 truncate">{it.nombre}</div>
                    </>
                  ) : (
                    <>
                      <div className="text-[11px] font-semibold text-slate-800 truncate group-hover:text-blue-700">
                        {it.nombre}
                      </div>
                      <div className="text-[10px] font-mono text-slate-400">{it.cuentaAux}</div>
                    </>
                  )}
                </div>
                <div className="col-span-5 relative h-7 flex items-center border-l border-slate-300 pl-0.5">
                  {prevMesLabel && it.prevUsd > 0 && (
                    <div
                      className="absolute left-0.5 h-6 bg-slate-300/90 rounded-r-md transition-all"
                      style={{ width: `${Math.max(prevW, 2)}%` }}
                    />
                  )}
                  {it.currUsd > 0 && (
                    <div
                      className="relative z-10 h-3.5 rounded-r-full transition-all"
                      style={{ width: `${Math.max(currW, 2)}%`, backgroundColor: accentColor }}
                    />
                  )}
                </div>
                <div className="col-span-2 text-left pl-1 leading-tight font-mono">
                  <div className="text-[11px] font-bold text-slate-800 tabular-nums">
                    {formatNumeroVE(it.currUsd, showDecimals ? 2 : 0)}
                  </div>
                  {varInfo ? (
                    <div className={`text-[10px] font-bold ${varInfo.colorClass}`}>
                      {varInfo.texto}
                    </div>
                  ) : it.currUsd > 0 && prevMesLabel ? (
                    <div className="text-[10px] font-bold text-blue-600">Nuevo</div>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div className="flex items-center justify-center gap-5 pt-2 mt-2 border-t border-slate-100 text-[11px] text-slate-600">
        {prevMesLabel && (
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 bg-slate-300 inline-block rounded-xs" />
            {prevMesLabel}
          </span>
        )}
        <span className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 inline-block rounded-xs" style={{ backgroundColor: accentColor }} />
          {currMesLabel}
        </span>
      </div>
    </div>
  );
};

export interface TopHorizontalItem {
  cuentaAux: string;
  nombre: string;
  currUsd: number;
  diff: number;
  pct: number | null;
}

export const SuiteTopHorizontalChart: React.FC<{
  items: TopHorizontalItem[];
  titleGasto: string;
  titleVariacion?: string;
  allowToggle?: boolean;
  limit?: number;
  barStyle?: 'compact' | 'gruas';
  subtitle?: string;
  showDecimals?: boolean;
  emptyText?: string;
  onItemDoubleClick?: (item: TopHorizontalItem) => void;
}> = ({
  items,
  titleGasto,
  titleVariacion = 'TOP 10 MAYOR VARIACIÓN',
  allowToggle = false,
  limit = 10,
  barStyle = 'compact',
  subtitle,
  showDecimals = false,
  emptyText = 'Sin movimientos en el período.',
  onItemDoubleClick,
}) => {
  const [mode, setMode] = useState<'gasto' | 'variacion'>('gasto');

  const activeList = useMemo(() => {
    const base = [...items];
    if (mode === 'variacion' && allowToggle) {
      return base.sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff)).slice(0, limit);
    }
    return base.sort((a, b) => b.currUsd - a.currUsd).slice(0, limit);
  }, [items, mode, allowToggle, limit]);

  const maxVal = useMemo(() => {
    return Math.max(
      ...activeList.map((x) => (mode === 'gasto' ? Math.abs(x.currUsd) : Math.abs(x.diff))),
      1
    );
  }, [activeList, mode]);

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs flex flex-col justify-between h-full">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div>
          <h3 className="text-xs font-extrabold uppercase tracking-wide text-[#0f2952]">
            {mode === 'gasto' ? titleGasto : titleVariacion}
          </h3>
          {subtitle && <p className="text-[11px] text-slate-400">{subtitle}</p>}
        </div>
        {allowToggle && (
          <div className="flex items-center bg-slate-100 p-0.5 rounded-lg border border-slate-200 text-[10px] font-bold">
            <button
              type="button"
              onClick={() => setMode('gasto')}
              className={`px-2 py-1 rounded-md transition-colors cursor-pointer ${
                mode === 'gasto' ? 'bg-[#0f2952] text-white' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Mayor Gasto
            </button>
            <button
              type="button"
              onClick={() => setMode('variacion')}
              className={`px-2 py-1 rounded-md transition-colors cursor-pointer ${
                mode === 'variacion' ? 'bg-[#0f2952] text-white' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Mayor Variación
            </button>
          </div>
        )}
      </div>

      {activeList.length === 0 ? (
        <div className="text-xs text-slate-400 text-center py-8">{emptyText}</div>
      ) : barStyle === 'gruas' ? (
        <div className="flex-1 flex flex-col justify-center space-y-3.5 pr-1">
          {activeList.map((item) => {
            const barPct = Math.max(8, Math.min(100, (Math.abs(item.currUsd) / maxVal) * 100));
            const isOtras = item.cuentaAux === 'OTRAS';
            return (
              <div
                key={item.cuentaAux}
                onDoubleClick={() => !isOtras && onItemDoubleClick?.(item)}
                title={`${item.cuentaAux} — ${item.nombre}: ${formatUSDVE(item.currUsd, showDecimals)}`}
                className={`flex items-center gap-3 ${!isOtras && onItemDoubleClick ? 'cursor-pointer group' : ''}`}
              >
                <div className="w-44 sm:w-52 text-right text-xs font-semibold text-slate-700 truncate shrink-0 group-hover:text-[#0b2545]">
                  {item.nombre}
                </div>
                <div className="flex-1 flex items-center gap-2.5">
                  <div className="flex-1 h-5 bg-slate-100 rounded-r-md overflow-hidden flex items-center">
                    <div
                      className={`h-full rounded-r-md transition-all duration-300 ${
                        isOtras ? 'bg-[#4b729f]' : 'bg-[#3b82f6] group-hover:bg-[#0b2545]'
                      }`}
                      style={{ width: `${barPct}%` }}
                    />
                  </div>
                  <span className="text-xs font-black font-mono text-slate-900 w-20 text-right shrink-0 tabular-nums">
                    {formatUSDVE(item.currUsd, showDecimals)}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="space-y-2 flex-1">
          {activeList.map((eq) => {
            const barVal = mode === 'gasto' ? Math.abs(eq.currUsd) : Math.abs(eq.diff);
            const barPct = Math.max((barVal / maxVal) * 100, 3);
            const isUp = eq.diff > 0;
            const varInfo = eq.pct !== null ? formatVariacionVE(eq.pct, 0) : null;
            return (
              <button
                key={eq.cuentaAux}
                type="button"
                onDoubleClick={() => onItemDoubleClick?.(eq)}
                title={`${eq.cuentaAux} — ${eq.nombre} · Doble clic abre el Explorador`}
                className="w-full text-left group cursor-pointer"
              >
                <div className="flex items-center justify-between gap-2 text-[10.5px] leading-tight mb-0.5">
                  <span className="font-semibold text-slate-700 group-hover:text-[#0f2952] truncate">
                    <strong className="font-mono text-[#0f2952]">{eq.cuentaAux}</strong> · {eq.nombre}
                  </span>
                  <span className="font-bold font-mono text-slate-900 shrink-0 tabular-nums">
                    {mode === 'gasto' ? (
                      formatUSDVE(eq.currUsd, showDecimals)
                    ) : (
                      <span className={varInfo?.colorClass || 'text-slate-500'}>
                        {isUp ? '+' : ''}
                        {formatUSDVE(eq.diff, showDecimals)}
                        {varInfo ? ` (${varInfo.texto})` : ''}
                      </span>
                    )}
                  </span>
                </div>
                <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      mode === 'gasto'
                        ? 'bg-[#0e7490] group-hover:bg-[#0f2952]'
                        : isUp
                        ? 'bg-rose-500 group-hover:bg-rose-600'
                        : 'bg-emerald-600 group-hover:bg-emerald-700'
                    }`}
                    style={{ width: `${barPct}%` }}
                  />
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
