import { formatLocaleVE } from '../../utils/formato';
import React, { useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  TrendingUp,
  PieChart as PieChartIcon,
  Calendar,
  Download,
  RefreshCw,
  Search,
  ArrowRightLeft,
  CheckCircle2,
  ExternalLink,
  Truck,
  Layers,
} from 'lucide-react';

export interface ResumenMonthRow {
  mes: string;
  label: string;
  nombre: string;
  proyectosCapex: number;
  activosCapex: number;
  flotaOpex: number;
  infraOpex: number;
  admonOpex: number;
  totalCapex: number;
  totalOpex: number;
  totalMes: number;
  hasMdo: boolean;
  hasData: boolean;
  capexEquiposCount: number;
  rowCount: number;
  index: number;
}

export interface ResumenKpiMetric {
  valor: number;
  prevValor: number;
  diff: number;
  pct: number | null;
  proyectosCapex?: number;
  activosCapex?: number;
  flotaOpex?: number;
  infraOpex?: number;
  admonOpex?: number;
}

export interface EquipoFlotaResumen {
  cuenta_aux: string;
  descripcion: string;
  tipo_equipo: string;
  materiales: number;
  servicios: number;
  mdo: number;
  otros: number;
  total_usd: number;
  movimientos: number;
  isCapex: boolean;
  motivoCapex: string;
}

export interface ResumenCuentaTop {
  cuenta_aux: string;
  descripcion: string;
  total_usd: number;
  movimientos: number;
}

export interface ResumenEjecutivoData {
  ano: number;
  selectedMes: string;
  selectedMesNombre: string;
  prevMes: string | null;
  prevMesNombre: string | null;
  incluyeHorasHombre: boolean;
  kpis: {
    totalCapex: ResumenKpiMetric;
    flotaOpex: ResumenKpiMetric;
    admonOpex?: ResumenKpiMetric;
    totalOpex: ResumenKpiMetric;
    totalMes: ResumenKpiMetric;
    acumuladoAnual: {
      valor: number;
      hastaMesNombre: string;
      incluyeHorasHombre: boolean;
    };
  };
  distribucion: Array<{
    key: 'proyectosCapex' | 'activosCapex' | 'flotaOpex' | 'infraOpex' | 'admonOpex';
    label: string;
    usd: number;
    pct: number;
  }>;
  meses: ResumenMonthRow[];
  acumulado: {
    proyectosCapex: number;
    activosCapex: number;
    flotaOpex: number;
    infraOpex: number;
    admonOpex: number;
    totalCapex: number;
    totalOpex: number;
    totalGeneral: number;
  };
  equiposFlotaMes: EquipoFlotaResumen[];
  topInternosMes: ResumenCuentaTop[];
  topInfraMes: ResumenCuentaTop[];
  topAdmonMes?: ResumenCuentaTop[];
}

interface Props {
  data: ResumenEjecutivoData | null;
  loading: boolean;
  togglingCuenta: string | null;
  selectedAno: string;
  selectedMes: string;
  onChangeAno: (ano: string) => void;
  onChangeMes: (mes: string) => void;
  onRefresh: () => void;
  onToggleCapexFlota: (cuentaAux: string, esCapex: boolean, motivo: string) => Promise<void>;
  onDrillDown: (opts: { mes?: string; clasificacion?: string; cta?: string }) => void;
}

type SeriesKey = 'proyectosCapex' | 'activosCapex' | 'flotaOpex' | 'infraOpex' | 'admonOpex';

const SERIES_META: Array<{
  key: SeriesKey;
  label: string;
  shortLabel: string;
  color: string;
  pieColor: string;
  clasificacionFiltro: string;
}> = [
  {
    key: 'proyectosCapex',
    label: 'Proyectos Internos (CAPEX)',
    shortLabel: 'Proy. Internos (CAPEX)',
    color: '#155e75',
    pieColor: '#155e75',
    clasificacionFiltro: 'Interno',
  },
  {
    key: 'activosCapex',
    label: 'Activos Productivos (CAPEX)',
    shortLabel: 'Activos Prod. (CAPEX)',
    color: '#0f2952',
    pieColor: '#0f2952',
    clasificacionFiltro: 'Mantto Flota (OPEX)',
  },
  {
    key: 'flotaOpex',
    label: 'Mantto. Activos Productivos (OPEX)',
    shortLabel: 'Mantto. Activos Prod. (OPEX)',
    color: '#3b82f6',
    pieColor: '#94a3b8',
    clasificacionFiltro: 'Mantto Flota (OPEX)',
  },
  {
    key: 'infraOpex',
    label: 'Mantto. Infraestructura (OPEX)',
    shortLabel: 'Mantto. Infraestructura (OPEX)',
    color: '#94a3b8',
    pieColor: '#0284c7',
    clasificacionFiltro: 'Mantto Infraestructura (OPEX)',
  },
  {
    key: 'admonOpex',
    label: 'Gastos de Administración (OPEX)',
    shortLabel: 'Gastos Admon (OPEX)',
    color: '#6366f1',
    pieColor: '#6366f1',
    clasificacionFiltro: 'Admon',
  },
];

function fmtUsd(val: number, decimals = false): string {
  return formatLocaleVE(val || 0, {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: decimals ? 2 : 0,
    maximumFractionDigits: decimals ? 2 : 0,
  });
}

export function buildSmoothPath(
  pts: Array<{ x: number; y: number }>,
  minY: number,
  maxY: number
): string {
  if (pts.length === 0) return '';
  if (pts.length === 1) return `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  const clampY = (y: number) => Math.max(minY, Math.min(maxY, y));
  let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(i - 1, 0)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(i + 2, pts.length - 1)];
    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = clampY(p1.y + (p2.y - p0.y) / 6);
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = clampY(p2.y - (p3.y - p1.y) / 6);
    d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  }
  return d;
}

function formatAxisTick(val: number): string {
  if (val >= 1_000_000) return `$${(val / 1_000_000).toFixed(1)}M`;
  if (val >= 1_000) return `$${Math.round(val / 1_000)}k`;
  return `$${Math.round(val)}`;
}

function KpiCard({
  title,
  metric,
  prevMesNombre,
  showDecimals,
  subDetail,
}: {
  title: string;
  metric: ResumenKpiMetric;
  prevMesNombre: string | null;
  showDecimals: boolean;
  subDetail?: string;
}) {
  const pct = metric.pct;
  const isUp = (pct ?? 0) > 0;
  const isDown = (pct ?? 0) < 0;
  return (
    <div
      className="bg-white border border-slate-200 rounded-lg shadow-xs overflow-hidden flex flex-col justify-between"
      title={`Exacto: ${fmtUsd(metric.valor, true)}`}
    >
      <div className="h-2 bg-[#0f2952]" />
      <div className="px-4 py-3.5 text-center flex-1 flex flex-col justify-between">
        <div className="text-[11px] font-bold uppercase tracking-wider text-slate-600">{title}</div>
        <div className="text-2xl font-black text-slate-900 font-mono mt-1.5 tracking-tight">
          {fmtUsd(metric.valor, showDecimals)}
        </div>
        {subDetail && (
          <div className="text-[10px] text-slate-500 font-medium mt-1">{subDetail}</div>
        )}
        <div className="mt-2 text-[11px] font-semibold flex items-center justify-center gap-1">
          {prevMesNombre && pct !== null ? (
            <>
              <span className={isUp ? 'text-emerald-600' : isDown ? 'text-rose-600' : 'text-slate-500'}>
                {isUp ? '▲' : isDown ? '▼' : '•'} {Math.abs(pct).toFixed(0)}%
              </span>
              <span className="text-slate-500">
                vs {prevMesNombre} ({fmtUsd(metric.prevValor, showDecimals)})
              </span>
            </>
          ) : (
            <span className="text-slate-400">Sin mes previo comparable</span>
          )}
        </div>
      </div>
    </div>
  );
}

function EvolutivoChart({
  meses,
  selectedMes,
  showDecimals,
  onSelectMes,
}: {
  meses: ResumenMonthRow[];
  selectedMes: string;
  showDecimals: boolean;
  onSelectMes: (mes: string) => void;
}) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [showFullYear, setShowFullYear] = useState<boolean>(false);

  const visibleMeses = useMemo(() => {
    const sel = meses.find((m) => m.mes === selectedMes);
    const maxIdx = sel ? sel.index : meses.length - 1;
    if (showFullYear) {
      return meses.filter((m) => m.hasData || m.index <= maxIdx);
    }
    return meses.slice(0, maxIdx + 1);
  }, [meses, selectedMes, showFullYear]);

  const width = 680;
  const height = 250;
  const padL = 54;
  const padR = 20;
  const padT = 18;
  const padB = 34;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const maxVal = useMemo(() => {
    let m = 10000;
    for (const row of visibleMeses) {
      for (const s of SERIES_META) {
        if (row[s.key] > m) m = row[s.key];
      }
    }
    return Math.ceil((m * 1.12) / 10000) * 10000;
  }, [visibleMeses]);

  const n = Math.max(visibleMeses.length, 1);
  const getX = (i: number) => (n === 1 ? padL + plotW / 2 : padL + (i / (n - 1)) * plotW);
  const getY = (val: number) => padT + plotH - (Math.max(val, 0) / maxVal) * plotH;

  const gridTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => maxVal * t);
  const activeHover = hoverIdx !== null ? visibleMeses[hoverIdx] : null;

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs flex flex-col">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <h3 className="text-sm font-extrabold text-slate-900 uppercase tracking-wide flex items-center gap-2">
          <TrendingUp className="w-4 h-4 text-[#155e75]" />
          Evolutivo General ({visibleMeses[0]?.label || 'Ene'} – {visibleMeses[visibleMeses.length - 1]?.label || 'Oct'})
        </h3>
        <button
          onClick={() => setShowFullYear((v) => !v)}
          className="text-[11px] font-semibold px-2.5 py-1 rounded-md border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
        >
          {showFullYear ? `Ver hasta ${visibleMeses.find((m) => m.mes === selectedMes)?.nombre || selectedMes}` : 'Incluir meses posteriores'}
        </button>
      </div>

      <div className="relative">
        <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto overflow-visible select-none">
          {gridTicks.map((tick, idx) => {
            const y = getY(tick);
            return (
              <g key={idx}>
                <line
                  x1={padL}
                  y1={y}
                  x2={width - padR}
                  y2={y}
                  stroke="#e2e8f0"
                  strokeDasharray={idx === 0 ? undefined : '3 3'}
                />
                <text
                  x={padL - 8}
                  y={y + 3}
                  textAnchor="end"
                  fontSize="10"
                  fill="#64748b"
                  fontFamily="monospace"
                >
                  {formatAxisTick(tick)}
                </text>
              </g>
            );
          })}

          {/* Highlight column for selected or hovered month */}
          {visibleMeses.map((row, i) => {
            const isSel = row.mes === selectedMes;
            const isHov = hoverIdx === i;
            if (!isSel && !isHov) return null;
            return (
              <line
                key={`hl-${row.mes}`}
                x1={getX(i)}
                y1={padT}
                x2={getX(i)}
                y2={padT + plotH}
                stroke={isHov ? '#155e75' : '#94a3b8'}
                strokeWidth={isHov ? 1.5 : 1}
                strokeDasharray="4 3"
              />
            );
          })}

          {/* Curves */}
          {SERIES_META.map((s) => {
            const pts = visibleMeses.map((row, i) => ({
              x: getX(i),
              y: getY(row[s.key]),
              val: row[s.key],
              mes: row.mes,
            }));
            // For activosCapex, if early months are 0, only draw continuous line across points or all points cleanly
            const d = buildSmoothPath(pts, padT, padT + plotH);
            return (
              <g key={s.key}>
                <path
                  d={d}
                  fill="none"
                  stroke={s.color}
                  strokeWidth={2.5}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                {pts.map((pt, i) => {
                  const isActive = hoverIdx === i || pt.mes === selectedMes;
                  if (s.key === 'activosCapex' && pt.val === 0 && hoverIdx !== i) return null;
                  return (
                    <circle
                      key={`${s.key}-${i}`}
                      cx={pt.x}
                      cy={pt.y}
                      r={isActive ? 4.5 : 3}
                      fill={s.color}
                      stroke="#ffffff"
                      strokeWidth={1.5}
                    />
                  );
                })}
              </g>
            );
          })}

          {/* Month labels + invisible hover/click hit strips */}
          {visibleMeses.map((row, i) => {
            const x = getX(i);
            const colW = n > 1 ? plotW / (n - 1) : plotW;
            const isSel = row.mes === selectedMes;
            return (
              <g
                key={row.mes}
                className="cursor-pointer"
                onMouseEnter={() => setHoverIdx(i)}
                onMouseLeave={() => setHoverIdx(null)}
                onClick={() => onSelectMes(row.mes)}
              >
                <rect
                  x={x - colW / 2}
                  y={padT}
                  width={colW}
                  height={plotH + padB}
                  fill="transparent"
                />
                <text
                  x={x}
                  y={height - 10}
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight={isSel ? '700' : '500'}
                  fill={isSel ? '#0f2952' : '#475569'}
                >
                  {row.label}
                </text>
              </g>
            );
          })}
        </svg>

        {activeHover && (
          <div className="mt-2 px-3 py-2 bg-slate-900 text-white rounded-lg text-[11px] flex flex-wrap items-center justify-between gap-3 shadow-md">
            <span className="font-bold text-cyan-300">
              {activeHover.nombre} — Total: {fmtUsd(activeHover.totalMes, showDecimals)}
            </span>
            <div className="flex flex-wrap items-center gap-3 font-mono">
              {SERIES_META.map((s) => (
                <span key={s.key} className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full inline-block" style={{ backgroundColor: s.color }} />
                  <span className="text-slate-300">{s.shortLabel}:</span>
                  <span className="font-bold">{fmtUsd(activeHover[s.key], showDecimals)}</span>
                </span>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Legend */}
      <div className="mt-3 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-center gap-x-5 gap-y-1.5 text-xs">
        {SERIES_META.map((s) => (
          <div key={s.key} className="inline-flex items-center gap-2 text-slate-700 font-medium">
            <span className="w-5 h-0.5 inline-block rounded-full relative" style={{ backgroundColor: s.color }}>
              <span
                className="w-2 h-2 rounded-full absolute -top-[3px] left-1.5"
                style={{ backgroundColor: s.color }}
              />
            </span>
            <span>{s.label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function DistribucionPieChart({
  distribucion,
  mesNombre,
  showDecimals,
  onSliceClick,
}: {
  distribucion: ResumenEjecutivoData['distribucion'];
  mesNombre: string;
  showDecimals: boolean;
  onSliceClick: (key: SeriesKey) => void;
}) {
  const [hoveredKey, setHoveredKey] = useState<SeriesKey | null>(null);
  const total = distribucion.reduce((s, d) => s + d.usd, 0);

  const colorByKey: Record<SeriesKey, string> = {
    proyectosCapex: '#155e75',
    activosCapex: '#0f2952',
    flotaOpex: '#94a3b8',
    infraOpex: '#0284c7',
  };

  const slices = useMemo(() => {
    if (total <= 0) return [];
    const r = 90;
    const cx = 110;
    const cy = 110;
    let angle = -Math.PI / 2;

    return distribucion
      .filter((d) => d.usd > 0)
      .map((d) => {
        const frac = d.usd / total;
        const delta = frac * Math.PI * 2;
        const startAngle = angle;
        const endAngle = angle + delta;
        const midAngle = startAngle + delta / 2;
        angle = endAngle;

        const x1 = cx + r * Math.cos(startAngle);
        const y1 = cy + r * Math.sin(startAngle);
        const x2 = cx + r * Math.cos(endAngle);
        const y2 = cy + r * Math.sin(endAngle);
        const lx = cx + r * 0.62 * Math.cos(midAngle);
        const ly = cy + r * 0.62 * Math.sin(midAngle);
        const largeArc = delta > Math.PI ? 1 : 0;

        return {
          ...d,
          frac,
          color: colorByKey[d.key],
          path:
            frac >= 0.999
              ? null
              : `M ${cx} ${cy} L ${x1.toFixed(2)} ${y1.toFixed(2)} A ${r} ${r} 0 ${largeArc} 1 ${x2.toFixed(2)} ${y2.toFixed(2)} Z`,
          lx,
          ly,
        };
      });
  }, [distribucion, total]);

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs flex flex-col justify-between min-w-0 overflow-hidden">
      <h3 className="text-sm font-extrabold text-slate-900 uppercase tracking-wide flex items-center gap-2 mb-3">
        <PieChartIcon className="w-4 h-4 text-[#0f2952] shrink-0" />
        Distribución CAPEX y OPEX – {mesNombre}
      </h3>

      {total <= 0 ? (
        <div className="py-12 text-center text-xs text-slate-400">
          Sin movimientos CAPEX/OPEX registrados en {mesNombre}.
        </div>
      ) : (
        <div className="flex flex-col sm:flex-row items-center gap-4 my-auto min-w-0">
          <div className="w-40 h-40 xl:w-48 xl:h-48 shrink-0">
            <svg viewBox="0 0 220 220" className="w-full h-full select-none">
              {slices.map((s) => {
                const isHov = hoveredKey === s.key;
                return (
                  <g
                    key={s.key}
                    className="cursor-pointer transition-opacity"
                    style={{ opacity: hoveredKey && !isHov ? 0.65 : 1 }}
                    onMouseEnter={() => setHoveredKey(s.key)}
                    onMouseLeave={() => setHoveredKey(null)}
                    onClick={() => onSliceClick(s.key)}
                  >
                    {s.path === null ? (
                      <circle cx={110} cy={110} r={90} fill={s.color} stroke="#ffffff" strokeWidth={2} />
                    ) : (
                      <path d={s.path} fill={s.color} stroke="#ffffff" strokeWidth={2} />
                    )}
                    {s.frac >= 0.04 && (
                      <text
                        x={s.lx}
                        y={s.ly + 4}
                        textAnchor="middle"
                        fontSize="12"
                        fontWeight="800"
                        fill="#ffffff"
                      >
                        {Math.round(s.pct)}%
                      </text>
                    )}
                  </g>
                );
              })}
            </svg>
          </div>

          <div className="flex-1 min-w-0 w-full space-y-2">
            {distribucion.map((item) => {
              const color = colorByKey[item.key];
              const isHov = hoveredKey === item.key;
              return (
                <button
                  key={item.key}
                  onMouseEnter={() => setHoveredKey(item.key)}
                  onMouseLeave={() => setHoveredKey(null)}
                  onClick={() => onSliceClick(item.key)}
                  title={`${item.label}: ${fmtUsd(item.usd, showDecimals)} (${item.pct.toFixed(1)}%)`}
                  className={`w-full min-w-0 text-left px-2.5 py-2 rounded-lg border transition-all flex items-center justify-between gap-2 cursor-pointer ${
                    isHov
                      ? 'border-slate-400 bg-slate-50 shadow-2xs'
                      : 'border-slate-100 hover:border-slate-200 hover:bg-slate-50/70'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    <span className="w-3 h-3 rounded-xs shrink-0" style={{ backgroundColor: color }} />
                    <span className="text-[11px] xl:text-xs font-semibold text-slate-700 truncate">{item.label}</span>
                  </div>
                  <div className="text-right shrink-0 font-mono pl-1">
                    <div className="text-[11px] xl:text-xs font-bold text-slate-900">{fmtUsd(item.usd, showDecimals)}</div>
                    <div className="text-[10px] font-semibold text-slate-500">{item.pct.toFixed(1)}%</div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

export default function ResumenEjecutivo({
  data,
  loading,
  togglingCuenta,
  selectedAno,
  selectedMes,
  onChangeAno,
  onChangeMes,
  onRefresh,
  onToggleCapexFlota,
  onDrillDown,
}: Props) {
  const [showDecimals, setShowDecimals] = useState<boolean>(false);
  const [searchEquipo, setSearchEquipo] = useState<string>('');
  const [filtroCapexEquipo, setFiltroCapexEquipo] = useState<'todos' | 'capex' | 'opex'>('todos');
  const [motivoByCuenta, setMotivoByCuenta] = useState<Record<string, string>>({});
  const [detailSubTab, setDetailSubTab] = useState<'flota' | 'internos' | 'infra' | 'admon'>('flota');
  const flotaPanelRef = useRef<HTMLDivElement | null>(null);

  const visibleMatrixMeses = useMemo(() => {
    if (!data) return [];
    const hasNovOrLater = data.meses.some((m) => m.index >= 10 && m.hasData);
    return data.meses.filter((m) => m.hasData || m.index <= (hasNovOrLater ? 10 : 9));
  }, [data]);

  const filteredEquipos = useMemo(() => {
    if (!data) return [];
    const q = searchEquipo.trim().toLowerCase();
    return data.equiposFlotaMes.filter((eq) => {
      if (filtroCapexEquipo === 'capex' && !eq.isCapex) return false;
      if (filtroCapexEquipo === 'opex' && eq.isCapex) return false;
      if (!q) return true;
      return (
        eq.cuenta_aux.toLowerCase().includes(q) ||
        eq.descripcion.toLowerCase().includes(q) ||
        eq.tipo_equipo.toLowerCase().includes(q)
      );
    });
  }, [data, searchEquipo, filtroCapexEquipo]);

  const capexCountMes = useMemo(
    () => (data ? data.equiposFlotaMes.filter((e) => e.isCapex).length : 0),
    [data]
  );

  const handleExportExcel = () => {
    if (!data) return;
    const wb = XLSX.utils.book_new();

    const matrixHeaders = ['Descripción', ...visibleMatrixMeses.map((m) => m.label), `Acum. ${data.ano} ($)`];
    const matrixRows: Array<Array<string | number>> = [
      matrixHeaders,
      [
        'Proyectos Internos (CAPEX)',
        ...visibleMatrixMeses.map((m) => m.proyectosCapex),
        data.acumulado.proyectosCapex,
      ],
      [
        'Activos Productivos (CAPEX)',
        ...visibleMatrixMeses.map((m) => m.activosCapex),
        data.acumulado.activosCapex,
      ],
      [
        'Mantto. Activos Productivos (OPEX)',
        ...visibleMatrixMeses.map((m) => m.flotaOpex),
        data.acumulado.flotaOpex,
      ],
      [
        'Mantto. Infraestructura (OPEX)',
        ...visibleMatrixMeses.map((m) => m.infraOpex),
        data.acumulado.infraOpex,
      ],
      [
        'Gastos de Administración (OPEX)',
        ...visibleMatrixMeses.map((m) => m.admonOpex),
        data.acumulado.admonOpex,
      ],
      [
        'Total',
        ...visibleMatrixMeses.map((m) => m.totalMes),
        data.acumulado.totalGeneral,
      ],
    ];
    const wsMatrix = XLSX.utils.aoa_to_sheet(matrixRows);
    XLSX.utils.book_append_sheet(wb, wsMatrix, 'Resumen Ejecutivo');

    const flotaSheetRows = data.equiposFlotaMes.map((eq) => ({
      Cuenta: eq.cuenta_aux,
      Equipo: eq.descripcion,
      Clasificacion: eq.isCapex ? 'Activos Productivos (CAPEX)' : 'Mantto. Activos Productivos (OPEX)',
      Motivo_CAPEX: eq.motivoCapex || '',
      Materiales_USD: eq.materiales,
      Servicios_USD: eq.servicios,
      Horas_Hombre_USD: eq.mdo,
      Total_USD: eq.total_usd,
      Movimientos: eq.movimientos,
    }));
    const wsFlota = XLSX.utils.json_to_sheet(flotaSheetRows);
    XLSX.utils.book_append_sheet(wb, wsFlota, `Flota_${data.selectedMesNombre}`);

    XLSX.writeFile(wb, `Resumen_Ejecutivo_${data.selectedMesNombre}_${data.ano}.xlsx`);
  };

  const scrollToFlota = () => {
    setDetailSubTab('flota');
    flotaPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  if (loading && !data) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-slate-500 text-sm">
        <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-[#0f2952]" />
        Calculando Resumen Ejecutivo CAPEX / OPEX en tiempo real...
      </div>
    );
  }

  if (!data) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-slate-500 text-sm">
        No se pudo cargar el Resumen Ejecutivo.
      </div>
    );
  }

  return (
    <div className="space-y-5 animate-fadeIn">
      {/* BARRA DE CONTROLES DEL RESUMEN EJECUTIVO */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
            <Layers className="w-5 h-5 text-[#0f2952]" />
            Resumen Ejecutivo — Control CAPEX & OPEX ({data.selectedMesNombre} {data.ano})
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Consolidación automática en vivo desde Núcleo/SIP (Salidas 17:13 + Compras/Servicios 17:9) y reclasificaciones CAPEX de flota.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Año */}
          <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5">
            <Calendar className="w-3.5 h-3.5 text-slate-500" />
            <select
              value={selectedAno}
              onChange={(e) => onChangeAno(e.target.value)}
              className="bg-transparent text-xs font-bold text-slate-800 focus:outline-none cursor-pointer"
            >
              <option value="2026">Año 2026</option>
              <option value="2025">Año 2025</option>
            </select>
          </div>

          {/* Mes */}
          <select
            value={data.selectedMes}
            onChange={(e) => onChangeMes(e.target.value)}
            className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 text-xs font-bold text-slate-800 focus:outline-none focus:border-blue-500 cursor-pointer"
          >
            {data.meses
              .filter((m) => m.hasData || m.mes === selectedMes)
              .map((m) => (
                <option key={m.mes} value={m.mes}>
                  Mes de Corte: {m.nombre}
                </option>
              ))}
          </select>

          <button
            onClick={() => setShowDecimals((v) => !v)}
            className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
              showDecimals
                ? 'bg-slate-800 text-white border-slate-800'
                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
            }`}
            title="Alternar visualización de centavos"
          >
            .00
          </button>

          <button
            onClick={scrollToFlota}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-[#0f2952] hover:bg-[#173b73] text-white shadow-2xs transition-colors cursor-pointer"
          >
            <ArrowRightLeft className="w-3.5 h-3.5" />
            Equipos Flota a CAPEX ({capexCountMes})
          </button>

          <button
            onClick={handleExportExcel}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white shadow-2xs transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Exportar Excel
          </button>

          <button
            onClick={onRefresh}
            disabled={loading}
            className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer disabled:opacity-50"
            title="Actualizar resumen ahora"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* 6 TARJETAS KPI EJECUTIVAS (CON CAPEX, OPEX FLOTA, ADMON, TOTALES) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3.5">
        <KpiCard
          title="TOTAL CAPEX"
          metric={data.kpis.totalCapex}
          prevMesNombre={data.prevMesNombre}
          showDecimals={showDecimals}
          subDetail={`Internos ${fmtUsd(data.kpis.totalCapex.proyectosCapex || 0, showDecimals)} + Activos ${fmtUsd(data.kpis.totalCapex.activosCapex || 0, showDecimals)}`}
        />

        <KpiCard
          title="MANTTO. ACTIVOS (OPEX)"
          metric={data.kpis.flotaOpex}
          prevMesNombre={data.prevMesNombre}
          showDecimals={showDecimals}
          subDetail="Flota operativa no reclasificada"
        />

        <KpiCard
          title="GASTOS ADMON (OPEX)"
          metric={data.kpis.admonOpex || { valor: 0, prevValor: 0, diff: 0, pct: null }}
          prevMesNombre={data.prevMesNombre}
          showDecimals={showDecimals}
          subDetail="Gastos de Administración"
        />

        <KpiCard
          title="TOTAL OPEX"
          metric={data.kpis.totalOpex}
          prevMesNombre={data.prevMesNombre}
          showDecimals={showDecimals}
          subDetail={`Flota ${fmtUsd(data.kpis.totalOpex.flotaOpex || 0, showDecimals)} + Infra ${fmtUsd(data.kpis.totalOpex.infraOpex || 0, showDecimals)} + Admon ${fmtUsd(data.kpis.totalOpex.admonOpex || 0, showDecimals)}`}
        />

        <KpiCard
          title={`TOTAL ${data.selectedMesNombre.toUpperCase()}`}
          metric={data.kpis.totalMes}
          prevMesNombre={data.prevMesNombre}
          showDecimals={showDecimals}
          subDetail="CAPEX Total + OPEX Total"
        />

        <div
          className="bg-white border border-slate-200 rounded-lg shadow-xs overflow-hidden flex flex-col justify-between"
          title={`Exacto: ${fmtUsd(data.kpis.acumuladoAnual.valor, true)}`}
        >
          <div className="h-2 bg-[#0f2952]" />
          <div className="px-4 py-3.5 text-center flex-1 flex flex-col justify-between">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
              TOTAL ACUMULADO {data.ano}
            </div>
            <div className="text-2xl font-black text-slate-900 font-mono mt-1.5 tracking-tight">
              {fmtUsd(data.kpis.acumuladoAnual.valor, showDecimals)}
            </div>
            <div className="mt-2 text-[11px] text-slate-500 font-medium">
              Ene – {data.kpis.acumuladoAnual.hastaMesNombre}{' '}
              {data.kpis.acumuladoAnual.incluyeHorasHombre
                ? '(Incluye Horas Hombre)'
                : '(Sin MDO cargada en mes)'}
            </div>
          </div>
        </div>
      </div>

      {/* GRAFICAS: EVOLUTIVO GENERAL + DISTRIBUCION CAPEX Y OPEX */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-7">
          <EvolutivoChart
            meses={data.meses}
            selectedMes={data.selectedMes}
            showDecimals={showDecimals}
            onSelectMes={onChangeMes}
          />
        </div>
        <div className="xl:col-span-5">
          <DistribucionPieChart
            distribucion={data.distribucion}
            mesNombre={data.selectedMesNombre}
            showDecimals={showDecimals}
            onSliceClick={(key) => {
              if (key === 'activosCapex' || key === 'flotaOpex') {
                scrollToFlota();
              } else {
                const meta = SERIES_META.find((s) => s.key === key);
                onDrillDown({ mes: data.selectedMes, clasificacion: meta?.clasificacionFiltro });
              }
            }}
          />
        </div>
      </div>

      {/* TABLA MATRIZ MENSUAL (ENE - OCT/NOV + ACUMULADO) */}
      <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-bold text-slate-800">
            Tabla Resumen Mensual CAPEX & OPEX — Haz clic en cualquier mes para cambiar el corte o en una celda para auditar en Sábana Master
          </div>
          <div className="text-[11px] text-slate-500">
            Acumulado calculado desde <span className="font-bold">Enero</span> hasta <span className="font-bold">{data.selectedMesNombre}</span>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="bg-[#0f2952] text-white">
                <th className="py-2.5 px-4 text-left font-bold min-w-[230px]">Descripción</th>
                {visibleMatrixMeses.map((m) => {
                  const isSel = m.mes === data.selectedMes;
                  return (
                    <th
                      key={m.mes}
                      onClick={() => onChangeMes(m.mes)}
                      className={`py-2.5 px-3 text-right font-bold cursor-pointer transition-colors ${
                        isSel ? 'bg-cyan-700 text-white' : 'hover:bg-[#193d75]'
                      }`}
                      title={`Seleccionar ${m.nombre} como mes de corte`}
                    >
                      {m.label}
                    </th>
                  );
                })}
                <th className="py-2.5 px-4 text-right font-extrabold bg-[#091c3a]">
                  Acum. {data.ano} ($)
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {SERIES_META.map((s) => {
                const acumVal = data.acumulado[s.key];
                return (
                  <tr key={s.key} className="hover:bg-slate-50/90 transition-colors">
                    <td className="py-2.5 px-4 font-semibold text-slate-800 flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: s.color }} />
                      <span>{s.label}</span>
                    </td>
                    {visibleMatrixMeses.map((m) => {
                      const val = m[s.key];
                      const isSel = m.mes === data.selectedMes;
                      return (
                        <td
                          key={`${s.key}-${m.mes}`}
                          onClick={() => {
                            if (s.key === 'activosCapex') {
                              onChangeMes(m.mes);
                              scrollToFlota();
                            } else {
                              onDrillDown({ mes: m.mes, clasificacion: s.clasificacionFiltro });
                            }
                          }}
                          className={`py-2.5 px-3 text-right font-mono cursor-pointer transition-colors ${
                            isSel ? 'bg-cyan-50/70 font-bold text-slate-900' : 'text-slate-700 hover:bg-blue-50/60'
                          }`}
                          title={`Ver detalle de ${s.label} en ${m.nombre}: ${fmtUsd(val, true)}`}
                        >
                          {val > 0 || s.key !== 'activosCapex' ? fmtUsd(val, showDecimals) : <span className="text-slate-300">—</span>}
                          {s.key === 'activosCapex' && m.capexEquiposCount > 0 && (
                            <span className="ml-1 text-[9px] px-1 py-0.5 rounded bg-slate-200 text-slate-700 font-sans font-bold">
                              {m.capexEquiposCount}eq
                            </span>
                          )}
                        </td>
                      );
                    })}
                    <td className="py-2.5 px-4 text-right font-mono font-bold text-slate-900 bg-slate-50">
                      {fmtUsd(acumVal, showDecimals)}
                    </td>
                  </tr>
                );
              })}

              <tr className="bg-slate-100 font-extrabold text-slate-900 border-t-2 border-slate-300">
                <td className="py-2.5 px-4">Total</td>
                {visibleMatrixMeses.map((m) => {
                  const isSel = m.mes === data.selectedMes;
                  return (
                    <td
                      key={`total-${m.mes}`}
                      className={`py-2.5 px-3 text-right font-mono ${isSel ? 'bg-cyan-100/80 text-[#0f2952]' : ''}`}
                    >
                      {fmtUsd(m.totalMes, showDecimals)}
                    </td>
                  );
                })}
                <td className="py-2.5 px-4 text-right font-mono text-[#0f2952] bg-slate-200/70">
                  {fmtUsd(data.acumulado.totalGeneral, showDecimals)}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* PANEL DE DESGLOSE Y RECLASIFICACION DE EQUIPOS DE FLOTA A CAPEX */}
      <div ref={flotaPanelRef} className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-200 bg-slate-50/70 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
              <Truck className="w-4 h-4 text-[#0f2952]" />
              Detalle del Mes ({data.selectedMesNombre} {data.ano}) — Activos Productivos (Flota CAPEX/OPEX), Proyectos e Infraestructura
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Marca cualquier equipo de flota (ej. <span className="font-mono font-bold text-slate-700">EEA-C-BS05</span>) para pasar el 100% de sus materiales, servicios y MDO del mes a <span className="font-bold text-[#0f2952]">Activos Productivos (CAPEX)</span>.
            </p>
          </div>

          <div className="flex items-center gap-1 bg-white border border-slate-200 rounded-lg p-1 self-start">
            <button
              onClick={() => setDetailSubTab('flota')}
              className={`px-3 py-1 rounded-md text-xs font-bold transition-colors cursor-pointer ${
                detailSubTab === 'flota' ? 'bg-[#0f2952] text-white' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              Flota ({data.equiposFlotaMes.length})
            </button>
            <button
              onClick={() => setDetailSubTab('internos')}
              className={`px-3 py-1 rounded-md text-xs font-bold transition-colors cursor-pointer ${
                detailSubTab === 'internos' ? 'bg-[#155e75] text-white' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              Proy. Internos ({data.topInternosMes.length})
            </button>
            <button
              onClick={() => setDetailSubTab('infra')}
              className={`px-3 py-1 rounded-md text-xs font-bold transition-colors cursor-pointer ${
                detailSubTab === 'infra' ? 'bg-slate-700 text-white' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              Infraestructura ({data.topInfraMes.length})
            </button>
            <button
              onClick={() => setDetailSubTab('admon')}
              className={`px-3 py-1 rounded-md text-xs font-bold transition-colors cursor-pointer ${
                detailSubTab === 'admon' ? 'bg-[#6366f1] text-white' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              Admon ({data.topAdmonMes?.length || 0})
            </button>
          </div>
        </div>

        {detailSubTab === 'flota' && (
          <div>
            <div className="px-4 py-3 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="relative flex-1 max-w-md">
                <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchEquipo}
                  onChange={(e) => setSearchEquipo(e.target.value)}
                  placeholder="Buscar equipo o código (ej. BS05, GR23, Case, Cargo)..."
                  className="w-full bg-white border border-slate-200 rounded-lg pl-8 pr-3 py-1.5 text-xs text-slate-800 focus:outline-none focus:border-blue-500"
                />
              </div>

              <div className="flex items-center gap-1.5 text-xs">
                {(['todos', 'capex', 'opex'] as const).map((f) => (
                  <button
                    key={f}
                    onClick={() => setFiltroCapexEquipo(f)}
                    className={`px-2.5 py-1 rounded-md font-semibold border cursor-pointer transition-colors ${
                      filtroCapexEquipo === f
                        ? 'bg-slate-800 text-white border-slate-800'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {f === 'todos' ? 'Todos' : f === 'capex' ? `En CAPEX (${capexCountMes})` : 'Solo OPEX'}
                  </button>
                ))}
              </div>
            </div>

            <div className="overflow-x-auto max-h-[440px]">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-100 text-slate-600 uppercase text-[10px] font-bold sticky top-0 z-10 border-b border-slate-200">
                  <tr>
                    <th className="py-2.5 px-4">Clasificación CAPEX / OPEX</th>
                    <th className="py-2.5 px-3">Cuenta Auxiliar</th>
                    <th className="py-2.5 px-3">Equipo / Activo Productivo</th>
                    <th className="py-2.5 px-3 text-right">Materiales</th>
                    <th className="py-2.5 px-3 text-right">Servicios</th>
                    <th className="py-2.5 px-3 text-right">Horas Hombre</th>
                    <th className="py-2.5 px-3 text-right font-extrabold text-slate-900">Total Mes USD</th>
                    <th className="py-2.5 px-3">Motivo Reclasificación</th>
                    <th className="py-2.5 px-3 text-center">Detalle</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredEquipos.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="py-8 text-center text-slate-400">
                        No hay equipos de flota con esos criterios en {data.selectedMesNombre}.
                      </td>
                    </tr>
                  ) : (
                    filteredEquipos.map((eq) => {
                      const busy = togglingCuenta === eq.cuenta_aux;
                      const motivoVal = motivoByCuenta[eq.cuenta_aux] ?? eq.motivoCapex ?? '';
                      return (
                        <tr
                          key={eq.cuenta_aux}
                          className={`transition-colors ${eq.isCapex ? 'bg-blue-50/70' : 'hover:bg-slate-50'}`}
                        >
                          <td className="py-2 px-4 whitespace-nowrap">
                            <button
                              disabled={busy}
                              onClick={() => onToggleCapexFlota(eq.cuenta_aux, !eq.isCapex, motivoVal)}
                              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-bold border transition-all cursor-pointer disabled:opacity-50 ${
                                eq.isCapex
                                  ? 'bg-[#0f2952] text-white border-[#0f2952] hover:bg-rose-700 hover:border-rose-700'
                                  : 'bg-white text-slate-700 border-slate-300 hover:border-[#0f2952] hover:text-[#0f2952]'
                              }`}
                              title={eq.isCapex ? 'Clic para devolver este equipo a OPEX' : 'Clic para reclasificar todo el equipo en este mes a CAPEX'}
                            >
                              {busy ? (
                                <RefreshCw className="w-3 h-3 animate-spin" />
                              ) : eq.isCapex ? (
                                <CheckCircle2 className="w-3 h-3" />
                              ) : (
                                <ArrowRightLeft className="w-3 h-3" />
                              )}
                              {eq.isCapex ? 'CAPEX (Activo Prod.)' : 'OPEX → Pasar a CAPEX'}
                            </button>
                          </td>
                          <td className="py-2 px-3 font-mono font-bold text-slate-900">{eq.cuenta_aux}</td>
                          <td className="py-2 px-3 text-slate-700 max-w-[260px]">
                            <div className="font-medium truncate" title={eq.descripcion}>{eq.descripcion}</div>
                            {eq.tipo_equipo && (
                              <span className="text-[10px] text-slate-400">{eq.tipo_equipo} · {eq.movimientos} mov.</span>
                            )}
                          </td>
                          <td className="py-2 px-3 text-right font-mono text-emerald-700">{fmtUsd(eq.materiales, true)}</td>
                          <td className="py-2 px-3 text-right font-mono text-blue-700">{fmtUsd(eq.servicios, true)}</td>
                          <td className="py-2 px-3 text-right font-mono text-slate-600">{fmtUsd(eq.mdo, true)}</td>
                          <td className="py-2 px-3 text-right font-mono font-extrabold text-slate-900">{fmtUsd(eq.total_usd, true)}</td>
                          <td className="py-2 px-3">
                            <input
                              type="text"
                              value={motivoVal}
                              onChange={(e) =>
                                setMotivoByCuenta((prev) => ({ ...prev, [eq.cuenta_aux]: e.target.value }))
                              }
                              onBlur={() => {
                                if (eq.isCapex && motivoVal !== eq.motivoCapex) {
                                  onToggleCapexFlota(eq.cuenta_aux, true, motivoVal);
                                }
                              }}
                              placeholder="Ej: Cambio de motor / Overhaul"
                              className="w-44 bg-white border border-slate-200 rounded px-2 py-1 text-[11px] text-slate-700 focus:outline-none focus:border-blue-500"
                            />
                          </td>
                          <td className="py-2 px-3 text-center">
                            <button
                              onClick={() => onDrillDown({ mes: data.selectedMes, cta: eq.cuenta_aux })}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-semibold text-blue-600 hover:bg-blue-50 cursor-pointer"
                              title="Ver movimientos de este equipo en Sábana Master"
                            >
                              <ExternalLink className="w-3 h-3" />
                              Ver
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {(detailSubTab === 'internos' || detailSubTab === 'infra' || detailSubTab === 'admon') && (
          <div className="overflow-x-auto max-h-[380px]">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-100 text-slate-600 uppercase text-[10px] font-bold sticky top-0 border-b border-slate-200">
                <tr>
                  <th className="py-2.5 px-4">Cuenta Auxiliar</th>
                  <th className="py-2.5 px-4">Descripción</th>
                  <th className="py-2.5 px-4 text-right">Movimientos</th>
                  <th className="py-2.5 px-4 text-right">Total Mes USD</th>
                  <th className="py-2.5 px-4 text-center">Auditar</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(detailSubTab === 'internos'
                  ? data.topInternosMes
                  : detailSubTab === 'infra'
                  ? data.topInfraMes
                  : data.topAdmonMes || []
                ).map((row) => (
                  <tr key={row.cuenta_aux} className="hover:bg-slate-50">
                    <td className="py-2.5 px-4 font-mono font-bold text-[#0f2952]">{row.cuenta_aux}</td>
                    <td className="py-2.5 px-4 text-slate-800 font-medium">{row.descripcion}</td>
                    <td className="py-2.5 px-4 text-right font-mono text-slate-600">{row.movimientos}</td>
                    <td className="py-2.5 px-4 text-right font-mono font-bold text-slate-900">{fmtUsd(row.total_usd, true)}</td>
                    <td className="py-2.5 px-4 text-center">
                      <button
                        onClick={() => onDrillDown({ mes: data.selectedMes, cta: row.cuenta_aux })}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-semibold text-blue-600 hover:bg-blue-50 cursor-pointer"
                      >
                        <ExternalLink className="w-3 h-3" />
                        Ver
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
