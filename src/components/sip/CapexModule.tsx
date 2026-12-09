import { formatLocaleVE } from '../../utils/formato';
import React, { useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  Calendar,
  Download,
  RefreshCw,
  Search,
  ArrowRightLeft,
  ExternalLink,
  Truck,
  FolderKanban,
  Plus,
  X,
  BarChart3,
} from 'lucide-react';
import TopVocesParetoTable, {
  ParetoSectionCutoffs,
  ParetoVocesMatrix,
  buildParetoExcelSheetRows,
} from './TopVocesParetoTable';

export interface CapexKpiMetric {
  valor: number;
  prevValor: number;
  diff: number;
  pct: number | null;
}

export interface CapexEvolutivoItem {
  mes: string;
  label: string;
  nombre: string;
  proyectosInternos: number;
  activosProductivos: number;
  totalCapex: number;
  hasData: boolean;
  index: number;
}

export interface CapexVariacionProyecto {
  cuenta_aux: string;
  descripcion: string;
  currUsd: number;
  prevUsd: number;
  diff: number;
  pct: number | null;
}

export interface CapexProyectoRow {
  cuenta_aux: string;
  descripcion: string;
  anioAnterior: number;
  meses: Record<string, number>;
  currUsd: number;
  prevUsd: number;
  diff: number;
  pct: number | null;
  acumHastaMes: number;
  totalAnoCompleto: number;
  movimientosMes: number;
}

export interface CapexActivoEquipo {
  cuenta_aux: string;
  descripcion: string;
  tipo_equipo: string;
  materiales: number;
  servicios: number;
  mdo: number;
  hh: number;
  otros: number;
  total_usd: number;
  movimientos: number;
  isCapex: boolean;
  motivoCapex: string;
  topConceptoDesc: string;
  topConceptoUsd: number;
}

export interface CapexDistribucionSlice {
  key: string;
  label: string;
  usd: number;
  pct: number;
}

export interface CapexVozGasto {
  cuenta_aux: string;
  equipo_desc: string;
  concepto: string;
  tipo: string;
  cantidad: number;
  total_usd: number;
  movimientos: number;
}

export interface CapexModuleData {
  ano: number;
  prevAno: number;
  selectedMes: string;
  selectedMesNombre: string;
  prevMes: string | null;
  prevMesNombre: string | null;
  incluyeHorasHombre: boolean;
  resumenCapex: {
    totalCapexMes: CapexKpiMetric;
    proyectosInternosMes: number;
    activosProductivosMes: number;
    acumuladoCapexAnual: number;
  };
  proyectosInternos: {
    kpis: {
      totalMes: CapexKpiMetric;
      acumuladoAnual: {
        valor: number;
        desdeMesNombre: string;
        hastaMesNombre: string;
        totalAnoAnterior: number;
      };
      proyectoMayorGasto: {
        cuenta_aux: string;
        descripcion: string;
        valor: number;
        prevValor: number;
        diff: number;
        pct: number | null;
      } | null;
    };
    evolutivo: CapexEvolutivoItem[];
    variacionTopProyectos: CapexVariacionProyecto[];
    tablaProyectos: CapexProyectoRow[];
    totalesMeses: Record<string, number>;
    paretoVoces?: ParetoVocesMatrix;
  };
  activosProductivos: {
    kpis: {
      totalMes: CapexKpiMetric;
      acumuladoAnual: number;
      activosCount: number;
      totalHh: number;
      costoTotalMod: number;
      proyectoMayorGasto: {
        cuenta_aux: string;
        descripcion: string;
        valor: number;
        topConceptoDesc: string;
        topConceptoUsd: number;
      } | null;
    };
    activosCapexMes: CapexActivoEquipo[];
    equiposDisponiblesMes: CapexActivoEquipo[];
    distribucion: CapexDistribucionSlice[];
    topVoces: CapexVozGasto[];
    paretoVoces?: ParetoVocesMatrix;
  };
}

interface Props {
  data: CapexModuleData | null;
  loading: boolean;
  togglingCuenta: string | null;
  selectedAno: string;
  selectedMes: string;
  onChangeAno: (ano: string) => void;
  onChangeMes: (mes: string) => void;
  onRefresh: () => void;
  onToggleCapexFlota: (cuentaAux: string, esCapex: boolean, motivo: string) => Promise<void>;
  onDrillDown: (opts: { mes?: string; clasificacion?: string; cta?: string; search?: string }) => void;
}

const MESES_TABLA = [
  { key: 'enero', label: 'Ene' },
  { key: 'febrero', label: 'Feb' },
  { key: 'marzo', label: 'Mar' },
  { key: 'abril', label: 'Abr' },
  { key: 'mayo', label: 'May' },
  { key: 'junio', label: 'Jun' },
  { key: 'julio', label: 'Jul' },
  { key: 'agosto', label: 'Ago' },
  { key: 'septiembre', label: 'Sept' },
  { key: 'octubre', label: 'Oct' },
  { key: 'noviembre', label: 'Nov' },
  { key: 'diciembre', label: 'Dic' },
];

const PIE_COLORS: Record<string, string> = {
  materiales: '#1e4b85',
  servicios: '#60a5fa',
  mdo: '#cbd5e1',
  otros: '#64748b',
};

function fmtUsd(val: number, decimals = false): string {
  return formatLocaleVE(val || 0, {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: decimals ? 2 : 0,
    maximumFractionDigits: decimals ? 2 : 0,
  });
}

function fmtNum(val: number): string {
  return formatLocaleVE(val || 0, {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  });
}

function buildSmoothPath(pts: Array<{ x: number; y: number }>, minY: number, maxY: number): string {
  if (pts.length === 0) return '';
  if (pts.length === 1) return `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  const clampY = (y: number) => Math.max(minY, Math.min(maxY, y));
  let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];
    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = clampY(p1.y + (p2.y - p0.y) / 6);
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = clampY(p2.y - (p3.y - p1.y) / 6);
    d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  }
  return d;
}

const CapexKpiCard: React.FC<{
  title: string;
  mainValue: string;
  pct?: number | null;
  prevText?: string;
  subtitle?: string;
  onClick?: () => void;
}> = ({ title, mainValue, pct, prevText, subtitle, onClick }) => {
  const isUp = pct != null && pct > 0;
  const isDown = pct != null && pct < 0;
  return (
    <div
      onClick={onClick}
      className={`bg-white border border-slate-300 shadow-xs overflow-hidden flex flex-col justify-between transition-all ${
        onClick ? 'cursor-pointer hover:border-[#0f2952] hover:shadow-md' : ''
      }`}
    >
      <div className="h-2.5 bg-[#0f2952] w-full" />
      <div className="px-4 py-3.5 text-center flex-1 flex flex-col justify-center">
        <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-600">
          {title}
        </div>
        <div
          className={`${
            mainValue.length > 14 ? 'text-lg sm:text-xl leading-snug' : 'text-2xl sm:text-[26px] leading-tight'
          } font-black text-slate-900 tracking-tight mt-1 break-words`}
        >
          {mainValue}
        </div>
        {pct != null && prevText && (
          <div className="mt-1.5 text-[11px] font-semibold flex items-center justify-center gap-1 flex-wrap">
            <span className={isUp ? 'text-emerald-600' : isDown ? 'text-rose-600' : 'text-slate-500'}>
              {isUp ? '▲' : isDown ? '▼' : '•'} {Math.abs(pct).toFixed(0)}%
            </span>
            <span className="text-slate-500 font-medium">{prevText}</span>
          </div>
        )}
        {subtitle && (
          <div className="mt-1 text-[11px] text-slate-500 font-medium leading-snug break-words" title={subtitle}>
            {subtitle}
          </div>
        )}
      </div>
    </div>
  );
};

const EvolutivoInternosChart: React.FC<{
  evolutivo: CapexEvolutivoItem[];
  selectedMes: string;
  showCombined: boolean;
  onToggleCombined: () => void;
  onSelectMes: (mes: string) => void;
}> = ({ evolutivo, selectedMes, showCombined, onToggleCombined, onSelectMes }) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const visibleMonths = useMemo(() => {
    const selectedIdx = evolutivo.findIndex((m) => m.mes === selectedMes);
    const lastDataIdx = evolutivo.reduce((acc, m, idx) => (m.hasData ? idx : acc), -1);
    const cutoff = Math.max(selectedIdx, lastDataIdx, 9);
    return evolutivo.slice(0, Math.min(evolutivo.length, cutoff + 1));
  }, [evolutivo, selectedMes]);

  const W = 680;
  const H = 250;
  const padL = 32;
  const padR = 32;
  const padT = 32;
  const padB = 34;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const maxVal = useMemo(() => {
    let mx = 0;
    for (const m of visibleMonths) {
      mx = Math.max(mx, m.proyectosInternos, showCombined ? m.totalCapex : 0);
    }
    return Math.max(mx * 1.18, 10000);
  }, [visibleMonths, showCombined]);

  const ptsInternos = visibleMonths.map((m, idx) => {
    const x = visibleMonths.length > 1 ? padL + (idx / (visibleMonths.length - 1)) * plotW : padL + plotW / 2;
    const y = padT + plotH - (m.proyectosInternos / maxVal) * plotH;
    return { x, y, m };
  });

  const ptsTotalCapex = visibleMonths.map((m, idx) => {
    const x = visibleMonths.length > 1 ? padL + (idx / (visibleMonths.length - 1)) * plotW : padL + plotW / 2;
    const y = padT + plotH - (m.totalCapex / maxVal) * plotH;
    return { x, y, m };
  });

  const pathInternos = buildSmoothPath(ptsInternos, padT, padT + plotH);
  const pathTotal = showCombined ? buildSmoothPath(ptsTotalCapex, padT, padT + plotH) : '';
  const areaInternos = ptsInternos.length > 1
    ? `${pathInternos} L ${ptsInternos[ptsInternos.length - 1].x.toFixed(1)} ${(padT + plotH).toFixed(1)} L ${ptsInternos[0].x.toFixed(1)} ${(padT + plotH).toFixed(1)} Z`
    : '';

  const hovered = hoverIdx !== null ? visibleMonths[hoverIdx] : null;

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs flex flex-col justify-between">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
        <div>
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-800">
            EVOLUTIVO PROYECTOS INTERNOS
          </h3>
          <p className="text-[11px] text-slate-500">Clic en cualquier mes para inspeccionar su detalle</p>
        </div>
        <button
          type="button"
          onClick={onToggleCombined}
          className={`px-2.5 py-1 rounded-md text-[11px] font-semibold border transition-colors cursor-pointer ${
            showCombined
              ? 'bg-[#0f2952] text-white border-[#0f2952]'
              : 'bg-slate-50 text-slate-700 border-slate-300 hover:bg-slate-100'
          }`}
        >
          {showCombined ? '✓ + Total CAPEX' : '+ Superponer Total CAPEX'}
        </button>
      </div>

      <div className="relative">
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-56 select-none overflow-visible">
          <defs>
            <linearGradient id="internosAreaGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#1e6091" stopOpacity="0.16" />
              <stop offset="100%" stopColor="#1e6091" stopOpacity="0.01" />
            </linearGradient>
          </defs>

          <line x1={padL} y1={padT + plotH} x2={W - padR} y2={padT + plotH} stroke="#cbd5e1" strokeWidth="1" />
          {[0.25, 0.5, 0.75, 1].map((f) => {
            const y = padT + plotH * (1 - f);
            return (
              <line
                key={f}
                x1={padL}
                y1={y}
                x2={W - padR}
                y2={y}
                stroke="#f1f5f9"
                strokeDasharray="3 3"
                strokeWidth="1"
              />
            );
          })}

          {areaInternos && <path d={areaInternos} fill="url(#internosAreaGrad)" />}
          {showCombined && pathTotal && (
            <path d={pathTotal} fill="none" stroke="#0f2952" strokeWidth="2" strokeDasharray="5 4" opacity={0.75} />
          )}
          <path d={pathInternos} fill="none" stroke="#1e6091" strokeWidth="2.8" strokeLinecap="round" />

          {ptsInternos.map(({ x, y, m }, idx) => {
            const isSelected = m.mes === selectedMes;
            const isHover = idx === hoverIdx;
            return (
              <g
                key={m.mes}
                className="cursor-pointer"
                onMouseEnter={() => setHoverIdx(idx)}
                onMouseLeave={() => setHoverIdx(null)}
                onClick={() => onSelectMes(m.mes)}
              >
                <rect x={x - 22} y={padT - 10} width={44} height={plotH + 30} fill="transparent" />
                {showCombined && ptsTotalCapex[idx] && m.activosProductivos > 0 && (
                  <circle
                    cx={ptsTotalCapex[idx].x}
                    cy={ptsTotalCapex[idx].y}
                    r={isHover ? 4.5 : 3.2}
                    fill="#0f2952"
                    stroke="#ffffff"
                    strokeWidth="1.5"
                  />
                )}
                <circle
                  cx={x}
                  cy={y}
                  r={isSelected ? 5.5 : isHover ? 5 : 3.8}
                  fill={isSelected ? '#0f2952' : '#1e6091'}
                  stroke="#ffffff"
                  strokeWidth="2"
                />
                <text
                  x={x}
                  y={Math.max(12, y - 10)}
                  textAnchor="middle"
                  className={`text-[10px] ${isSelected || isHover ? 'font-extrabold fill-[#0f2952]' : 'font-semibold fill-slate-700'}`}
                >
                  {fmtNum(m.proyectosInternos)}
                </text>
                <text
                  x={x}
                  y={H - 8}
                  textAnchor="middle"
                  className={`text-[11px] ${isSelected ? 'font-black fill-[#0f2952]' : 'font-medium fill-slate-500'}`}
                >
                  {m.label}
                </text>
              </g>
            );
          })}
        </svg>

        {hovered && (
          <div className="mt-1 px-3 py-1.5 rounded-lg bg-slate-900 text-white text-[11px] flex flex-wrap items-center justify-between gap-3">
            <span className="font-bold">{hovered.nombre}:</span>
            <span>Proy. Internos: <strong>{fmtUsd(hovered.proyectosInternos, true)}</strong></span>
            <span>Activos Prod. CAPEX: <strong>{fmtUsd(hovered.activosProductivos, true)}</strong></span>
            <span>Total CAPEX: <strong>{fmtUsd(hovered.totalCapex, true)}</strong></span>
          </div>
        )}
      </div>
    </div>
  );
};

export const VariacionProyectoChart: React.FC<{
  items: CapexVariacionProyecto[];
  currMesNombre: string;
  prevMesNombre: string | null;
  onDrillDown: (cta: string) => void;
  titlePrefix?: string;
  subtitle?: string;
  emptyText?: string;
  defaultLimit?: number;
  expandedLimit?: number;
  emphasizeCuenta?: boolean;
  roundedContainer?: boolean;
}> = ({
  items,
  currMesNombre,
  prevMesNombre,
  onDrillDown,
  titlePrefix = 'Variación Por Proyecto',
  subtitle = 'Top proyectos con mayor gasto del mes seleccionado',
  emptyText,
  defaultLimit = 5,
  expandedLimit = 10,
  emphasizeCuenta = false,
  roundedContainer = false,
}) => {
  const [showAll, setShowAll] = useState(false);
  const shown = showAll ? items.slice(0, expandedLimit) : items.slice(0, defaultLimit);
  const maxBar = useMemo(() => {
    let m = 0;
    for (const it of shown) {
      m = Math.max(m, it.currUsd, it.prevUsd);
    }
    return Math.max(m, 1);
  }, [shown]);

  return (
    <div
      className={`bg-white border border-slate-200 ${
        roundedContainer ? 'rounded-2xl' : 'rounded-xl'
      } p-4 shadow-xs flex flex-col justify-between h-full`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div>
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-800">
            {titlePrefix} – {prevMesNombre ? `${prevMesNombre} vs ${currMesNombre}` : currMesNombre}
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
        <div className="py-12 text-center text-xs text-slate-400">
          {emptyText || `Sin gastos registrados en Proyectos Internos para ${currMesNombre}.`}
        </div>
      ) : (
        <div className="space-y-2.5">
          {shown.map((it) => {
            const prevW = (it.prevUsd / maxBar) * 100;
            const currW = (it.currUsd / maxBar) * 100;
            const isUp = it.pct != null && it.pct > 0;
            const isDown = it.pct != null && it.pct < 0;
            return (
              <div
                key={it.cuenta_aux}
                onClick={() => onDrillDown(it.cuenta_aux)}
                title={`${it.cuenta_aux} — ${it.descripcion}\n${currMesNombre}: ${fmtUsd(it.currUsd, true)} | ${prevMesNombre || 'Prev'}: ${fmtUsd(it.prevUsd, true)}`}
                className="grid grid-cols-12 items-center gap-2 group cursor-pointer"
              >
                <div className="col-span-5 pr-1 text-right">
                  {emphasizeCuenta ? (
                    <>
                      <div className="text-[11px] font-mono font-extrabold text-[#0f2952] truncate group-hover:text-blue-700">
                        {it.cuenta_aux}
                      </div>
                      <div className="text-[10px] text-slate-500 truncate">{it.descripcion}</div>
                    </>
                  ) : (
                    <>
                      <div className="text-[11px] font-semibold text-slate-800 truncate group-hover:text-blue-700">
                        {it.descripcion}
                      </div>
                      <div className="text-[10px] font-mono text-slate-400">{it.cuenta_aux}</div>
                    </>
                  )}
                </div>
                <div className="col-span-5 relative h-7 flex items-center border-l border-slate-300 pl-0.5">
                  {/* Barra ancha gris: Mes anterior */}
                  {prevMesNombre && it.prevUsd > 0 && (
                    <div
                      className="absolute left-0.5 h-6 bg-slate-300/90 rounded-r-md transition-all"
                      style={{ width: `${Math.max(prevW, 2)}%` }}
                    />
                  )}
                  {/* Barra interna azul oscuro: Mes actual */}
                  {it.currUsd > 0 && (
                    <div
                      className="relative z-10 h-3.5 bg-[#0f2952] group-hover:bg-blue-700 rounded-r-full transition-all"
                      style={{ width: `${Math.max(currW, 2)}%` }}
                    />
                  )}
                </div>
                <div className="col-span-2 text-left pl-1 leading-tight">
                  <div className="text-[11px] font-bold text-slate-800">{fmtNum(it.currUsd)}</div>
                  {it.pct != null ? (
                    <div className={`text-[10px] font-bold ${isUp ? 'text-emerald-600' : isDown ? 'text-rose-600' : 'text-slate-500'}`}>
                      {isUp ? '▲' : isDown ? '▼' : '•'} {Math.abs(it.pct).toFixed(0)}%
                    </div>
                  ) : it.currUsd > 0 && prevMesNombre ? (
                    <div className="text-[10px] font-bold text-blue-600">Nuevo</div>
                  ) : null}
                </div>
              </div>
            );
          })}

          <div className="flex items-center justify-center gap-5 pt-2 border-t border-slate-100 text-[11px] text-slate-600">
            {prevMesNombre && (
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 bg-slate-300 inline-block rounded-xs" />
                {prevMesNombre}
              </span>
            )}
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 bg-[#0f2952] inline-block rounded-xs" />
              {currMesNombre}
            </span>
          </div>
        </div>
      )}
    </div>
  );
};

const ActivosDistribucionPieChart: React.FC<{
  distribucion: CapexDistribucionSlice[];
  totalUsd: number;
}> = ({ distribucion, totalUsd }) => {
  const [hoverKey, setHoverKey] = useState<string | null>(null);
  const nonZero = distribucion.filter((s) => s.usd > 0);

  const slices = useMemo(() => {
    if (totalUsd <= 0 || nonZero.length === 0) return [];
    let angle = -Math.PI / 2;
    const r = 82;
    const cx = 110;
    const cy = 100;
    return nonZero.map((s) => {
      const frac = s.usd / totalUsd;
      const sweep = frac * Math.PI * 2;
      const start = angle;
      const end = angle + sweep;
      const mid = start + sweep / 2;
      angle = end;

      const large = sweep > Math.PI ? 1 : 0;
      const x1 = cx + r * Math.cos(start);
      const y1 = cy + r * Math.sin(start);
      const x2 = cx + r * Math.cos(end);
      const y2 = cy + r * Math.sin(end);
      const d =
        frac >= 0.999
          ? `M ${cx} ${cy - r} A ${r} ${r} 0 1 1 ${cx - 0.01} ${cy - r} Z`
          : `M ${cx} ${cy} L ${x1.toFixed(2)} ${y1.toFixed(2)} A ${r} ${r} 0 ${large} 1 ${x2.toFixed(2)} ${y2.toFixed(2)} Z`;

      const lx = cx + r * 0.62 * Math.cos(mid);
      const ly = cy + r * 0.62 * Math.sin(mid);
      return {
        ...s,
        d,
        lx,
        ly,
        color: PIE_COLORS[s.key] || '#64748b',
      };
    });
  }, [nonZero, totalUsd]);

  const hovered = slices.find((s) => s.key === hoverKey) || null;

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs flex flex-col items-center">
      <div className="text-center mb-2">
        <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">DISTRIBUCIÓN</h3>
      </div>

      {slices.length === 0 ? (
        <div className="py-10 text-center text-xs text-slate-400">
          Sin costos registrados para calcular distribución.
        </div>
      ) : (
        <div className="flex flex-col items-center w-full">
          <svg viewBox="0 0 220 200" className="w-64 h-56 select-none">
            {slices.map((s) => (
              <g
                key={s.key}
                className="cursor-pointer transition-opacity"
                onMouseEnter={() => setHoverKey(s.key)}
                onMouseLeave={() => setHoverKey(null)}
              >
                <path
                  d={s.d}
                  fill={s.color}
                  stroke="#ffffff"
                  strokeWidth="2"
                  opacity={hoverKey && hoverKey !== s.key ? 0.6 : 1}
                />
                {s.pct >= 4 && (
                  <text
                    x={s.lx}
                    y={s.ly + 4}
                    textAnchor="middle"
                    className={`text-[12px] font-bold pointer-events-none ${
                      s.key === 'mdo' ? 'fill-slate-800' : 'fill-white'
                    }`}
                  >
                    {Math.round(s.pct)}%
                  </text>
                )}
              </g>
            ))}
          </svg>

          {hovered && (
            <div className="mb-2 px-3 py-1 rounded-md bg-slate-900 text-white text-[11px] font-semibold">
              {hovered.label}: {fmtUsd(hovered.usd, true)} ({hovered.pct.toFixed(1)}%)
            </div>
          )}

          <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-[11px] text-slate-700 mt-2">
            {distribucion.map((s) => (
              <div key={s.key} className="flex items-center gap-1.5">
                <span
                  className="w-2.5 h-2.5 rounded-xs inline-block shrink-0"
                  style={{ backgroundColor: PIE_COLORS[s.key] || '#64748b' }}
                />
                <span className="font-semibold uppercase text-[10px]">{s.label}</span>
                <span className="text-slate-500 tabular-nums">({fmtUsd(s.usd)})</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

const CapexModule: React.FC<Props> = ({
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
}) => {
  const [sectionView, setSectionView] = useState<'ambos' | 'internos' | 'activos'>('ambos');
  const [showCombinedEvolutivo, setShowCombinedEvolutivo] = useState(false);
  const [showFlotaSelector, setShowFlotaSelector] = useState(false);
  const [searchFlota, setSearchFlota] = useState('');
  const [motivoInput, setMotivoInput] = useState('');
  const [piParetoPct, setPiParetoPct] = useState<ParetoSectionCutoffs>({ materiales: 90, servicios: 90 });
  const [apParetoPct, setApParetoPct] = useState<ParetoSectionCutoffs>({ materiales: 90, servicios: 90 });

  const visibleMesesCols = useMemo(() => {
    if (!data) return MESES_TABLA.slice(0, 10);
    const selIdx = MESES_TABLA.findIndex((m) => m.key === data.selectedMes);
    const endIdx = Math.max(selIdx, 0);
    return MESES_TABLA.slice(0, endIdx + 1);
  }, [data]);

  const filteredDisponibles = useMemo(() => {
    if (!data) return [];
    const q = searchFlota.trim().toLowerCase();
    return data.activosProductivos.equiposDisponiblesMes.filter(
      (eq) =>
        !q ||
        eq.cuenta_aux.toLowerCase().includes(q) ||
        eq.descripcion.toLowerCase().includes(q) ||
        (eq.tipo_equipo || '').toLowerCase().includes(q)
    );
  }, [data, searchFlota]);

  const handleExportExcel = () => {
    if (!data) return;
    const wb = XLSX.utils.book_new();

    const resumenRows = [
      {
        Concepto: 'Proyectos Internos (CAPEX)',
        [`${data.selectedMesNombre} ${data.ano} ($)`]: data.resumenCapex.proyectosInternosMes,
        [`Acumulado ${data.proyectosInternos.kpis.acumuladoAnual.desdeMesNombre}-${data.selectedMesNombre} ($)`]:
          data.proyectosInternos.kpis.acumuladoAnual.valor,
      },
      {
        Concepto: 'Activos Productivos Reclasificados (CAPEX)',
        [`${data.selectedMesNombre} ${data.ano} ($)`]: data.resumenCapex.activosProductivosMes,
        [`Acumulado ${data.proyectosInternos.kpis.acumuladoAnual.desdeMesNombre}-${data.selectedMesNombre} ($)`]:
          data.activosProductivos.kpis.acumuladoAnual,
      },
      {
        Concepto: 'TOTAL CAPEX',
        [`${data.selectedMesNombre} ${data.ano} ($)`]: data.resumenCapex.totalCapexMes.valor,
        [`Acumulado ${data.proyectosInternos.kpis.acumuladoAnual.desdeMesNombre}-${data.selectedMesNombre} ($)`]:
          data.resumenCapex.acumuladoCapexAnual,
      },
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(resumenRows), 'Resumen CAPEX');

    const intRows = data.proyectosInternos.tablaProyectos.map((p) => {
      const row: Record<string, string | number> = {
        'Cuenta Auxiliar': p.cuenta_aux,
        'Proyecto': p.descripcion,
        [`${data.prevAno}`]: p.anioAnterior,
      };
      for (const m of visibleMesesCols) {
        row[m.label] = p.meses[m.key] || 0;
      }
      row[`Total ${data.ano}`] = p.acumHastaMes;
      return row;
    });
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(intRows), 'Proyectos Internos');

    const actRows = data.activosProductivos.activosCapexMes.map((eq) => ({
      'Cuenta Auxiliar': eq.cuenta_aux,
      'Proyectos / Equipo': eq.descripcion,
      'Tipo Equipo': eq.tipo_equipo,
      'Materiales ($)': eq.materiales,
      'Servicios ($)': eq.servicios,
      'HH (Hrs)': eq.hh,
      'MOD ($)': eq.mdo,
      'Costo Total (USD)': eq.total_usd,
      'Motivo': eq.motivoCapex,
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(actRows), 'Activos Productivos');

    if (data.proyectosInternos.paretoVoces) {
      XLSX.utils.book_append_sheet(
        wb,
        XLSX.utils.json_to_sheet(buildParetoExcelSheetRows(data.proyectosInternos.paretoVoces, piParetoPct)),
        'Pareto Voces Proyectos'
      );
    }

    if (data.activosProductivos.paretoVoces) {
      XLSX.utils.book_append_sheet(
        wb,
        XLSX.utils.json_to_sheet(buildParetoExcelSheetRows(data.activosProductivos.paretoVoces, apParetoPct)),
        'Pareto Voces Activos'
      );
    }

    XLSX.writeFile(wb, `CAPEX_TIMACA_${data.selectedMesNombre}_${data.ano}.xlsx`);
  };

  if (loading && !data) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-12 text-center shadow-xs">
        <RefreshCw className="w-7 h-7 animate-spin text-[#0f2952] mx-auto mb-3" />
        <p className="text-sm font-semibold text-slate-700">Cargando Módulo CAPEX...</p>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-xs text-slate-500">
        No se pudo cargar la información CAPEX. Presiona actualizar.
      </div>
    );
  }

  const pi = data.proyectosInternos;
  const ap = data.activosProductivos;
  const piPctShare = data.resumenCapex.totalCapexMes.valor > 0
    ? Math.round((data.resumenCapex.proyectosInternosMes / data.resumenCapex.totalCapexMes.valor) * 100)
    : 0;
  const apPctShare = data.resumenCapex.totalCapexMes.valor > 0 ? 100 - piPctShare : 0;

  return (
    <div className="space-y-6 animate-fadeIn">
      {/* BARRA SUPERIOR DE CONTROLES */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="flex items-start sm:items-center gap-3">
          <div className="p-2.5 rounded-xl bg-[#0f2952] text-white shadow-xs">
            <FolderKanban className="w-5 h-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-extrabold text-slate-900">
                Módulo CAPEX — {data.selectedMesNombre} {data.ano}
              </h2>
              <span className="px-2 py-0.5 text-[10px] font-bold uppercase rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                Proyectos Internos + Activos Productivos
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Proyectos de inversión ({fmtUsd(data.resumenCapex.proyectosInternosMes)}) + Equipos reclasificados ({fmtUsd(data.resumenCapex.activosProductivosMes)}) ={' '}
              <strong className="text-[#0f2952]">{fmtUsd(data.resumenCapex.totalCapexMes.valor)} CAPEX Total</strong>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Selector de Sub-vista */}
          <div className="inline-flex rounded-lg border border-slate-300 bg-slate-50 p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setSectionView('ambos')}
              className={`px-2.5 py-1 rounded-md font-semibold transition-colors cursor-pointer ${
                sectionView === 'ambos' ? 'bg-[#0f2952] text-white' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Todo CAPEX
            </button>
            <button
              type="button"
              onClick={() => setSectionView('internos')}
              className={`px-2.5 py-1 rounded-md font-semibold transition-colors cursor-pointer ${
                sectionView === 'internos' ? 'bg-[#0f2952] text-white' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Proyectos Internos
            </button>
            <button
              type="button"
              onClick={() => setSectionView('activos')}
              className={`px-2.5 py-1 rounded-md font-semibold transition-colors cursor-pointer ${
                sectionView === 'activos' ? 'bg-[#0f2952] text-white' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Activos Productivos ({ap.kpis.activosCount})
            </button>
          </div>

          <div className="flex items-center gap-1.5 bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs">
            <Calendar className="w-3.5 h-3.5 text-slate-500" />
            <select
              value={selectedAno === 'todos' ? '2026' : selectedAno}
              onChange={(e) => onChangeAno(e.target.value)}
              className="font-bold text-slate-800 bg-transparent focus:outline-none cursor-pointer"
            >
              <option value="2026">2026</option>
              <option value="2025">2025</option>
              <option value="2024">2024</option>
            </select>
            <span className="text-slate-300">/</span>
            <select
              value={selectedMes === 'todos' ? data.selectedMes : selectedMes}
              onChange={(e) => onChangeMes(e.target.value)}
              className="font-bold text-[#0f2952] bg-transparent focus:outline-none cursor-pointer"
            >
              {MESES_TABLA.map((m) => (
                <option key={m.key} value={m.key}>
                  {m.key.charAt(0).toUpperCase() + m.key.slice(1)}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Actualizar
          </button>

          <button
            type="button"
            onClick={handleExportExcel}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0f2952] hover:bg-[#173b73] text-white text-xs font-semibold shadow-xs cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Exportar Excel
          </button>
        </div>
      </div>

      {/* BANNER COMPOSICIÓN TOTAL CAPEX */}
      <div className="bg-white border border-slate-200 rounded-xl px-5 py-3 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-6">
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
              TOTAL CAPEX {data.selectedMesNombre.toUpperCase()} {data.ano}
            </div>
            <div className="flex items-baseline gap-2">
              <span className="text-xl font-black text-[#0f2952]">
                {fmtUsd(data.resumenCapex.totalCapexMes.valor)}
              </span>
              {data.resumenCapex.totalCapexMes.pct != null && data.prevMesNombre && (
                <span className="text-[11px] font-semibold text-slate-500">
                  vs {data.prevMesNombre} ({fmtUsd(data.resumenCapex.totalCapexMes.prevValor)})
                </span>
              )}
            </div>
          </div>
          <div className="h-8 w-px bg-slate-200 hidden sm:block" />
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-cyan-800">
              Proyectos Internos ({piPctShare}%)
            </div>
            <div className="text-sm font-extrabold text-slate-800">
              {fmtUsd(data.resumenCapex.proyectosInternosMes)}
            </div>
          </div>
          <div>
            <div className="text-[10px] font-bold uppercase tracking-wider text-[#0f2952]">
              Activos Productivos ({apPctShare}%)
            </div>
            <div className="text-sm font-extrabold text-slate-800">
              {fmtUsd(data.resumenCapex.activosProductivosMes)}{' '}
              <span className="text-[11px] font-medium text-slate-500">({ap.kpis.activosCount} equipos)</span>
            </div>
          </div>
        </div>
        <div className="w-full md:w-64">
          <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden flex">
            <div className="bg-[#155e75] h-full transition-all" style={{ width: `${piPctShare}%` }} />
            <div className="bg-[#0f2952] h-full transition-all" style={{ width: `${apPctShare}%` }} />
          </div>
          <div className="flex justify-between text-[10px] text-slate-500 font-medium mt-1">
            <span>Acum. CAPEX {data.ano}: {fmtUsd(data.resumenCapex.acumuladoCapexAnual)}</span>
          </div>
        </div>
      </div>

      {/* ===================================================================== */}
      {/* PARTE 1: PROYECTOS INTERNOS - CAPEX                                   */}
      {/* ===================================================================== */}
      {(sectionView === 'ambos' || sectionView === 'internos') && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
            <div className="flex items-center gap-2">
              <BarChart3 className="w-5 h-5 text-[#0f2952]" />
              <h3 className="text-lg font-black text-slate-900">
                Proyectos Internos - CAPEX {data.selectedMesNombre} {data.ano}
              </h3>
            </div>
            <button
              type="button"
              onClick={() => onDrillDown({ mes: data.selectedMes, clasificacion: 'Interno' })}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 hover:text-blue-900 cursor-pointer"
            >
              Ver registros en Sábana Master <ExternalLink className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* 3 KPIs DE PROYECTOS INTERNOS (EXACTO A FOTO 2) */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <CapexKpiCard
              title={`TOTAL ${data.selectedMesNombre.toUpperCase()}`}
              mainValue={fmtUsd(pi.kpis.totalMes.valor)}
              pct={pi.kpis.totalMes.pct}
              prevText={data.prevMesNombre ? `vs ${data.prevMesNombre} (${fmtUsd(pi.kpis.totalMes.prevValor)})` : undefined}
              onClick={() => onDrillDown({ mes: data.selectedMes, clasificacion: 'Interno' })}
            />
            <CapexKpiCard
              title={`TOTAL ACUMULADO ${data.ano}`}
              mainValue={fmtUsd(pi.kpis.acumuladoAnual.valor)}
              subtitle={`${pi.kpis.acumuladoAnual.desdeMesNombre} - ${pi.kpis.acumuladoAnual.hastaMesNombre} ${data.ano} (${data.prevAno}: ${fmtUsd(pi.kpis.acumuladoAnual.totalAnoAnterior)})`}
              onClick={() => onDrillDown({ mes: 'todos', clasificacion: 'Interno' })}
            />
            <CapexKpiCard
              title={`PROYECTO CON MAYOR GASTO ${data.selectedMesNombre.toUpperCase().slice(0, 3)}`}
              mainValue={pi.kpis.proyectoMayorGasto ? pi.kpis.proyectoMayorGasto.cuenta_aux : 'Sin gasto'}
              pct={pi.kpis.proyectoMayorGasto?.pct ?? null}
              prevText={
                pi.kpis.proyectoMayorGasto && data.prevMesNombre
                  ? `vs ${data.prevMesNombre} (${fmtUsd(pi.kpis.proyectoMayorGasto.prevValor)})`
                  : undefined
              }
              subtitle={
                pi.kpis.proyectoMayorGasto
                  ? `${pi.kpis.proyectoMayorGasto.descripcion} (${fmtUsd(pi.kpis.proyectoMayorGasto.valor)})`
                  : undefined
              }
              onClick={
                pi.kpis.proyectoMayorGasto
                  ? () => onDrillDown({ mes: data.selectedMes, cta: pi.kpis.proyectoMayorGasto!.cuenta_aux })
                  : undefined
              }
            />
          </div>

          {/* GRÁFICAS: EVOLUTIVO PROYECTOS INTERNOS + VARIACIÓN POR PROYECTO (FOTO 1 & FOTO 3) */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
            <div className="xl:col-span-6">
              <EvolutivoInternosChart
                evolutivo={pi.evolutivo}
                selectedMes={data.selectedMes}
                showCombined={showCombinedEvolutivo}
                onToggleCombined={() => setShowCombinedEvolutivo((v) => !v)}
                onSelectMes={onChangeMes}
              />
            </div>
            <div className="xl:col-span-6">
              <VariacionProyectoChart
                items={pi.variacionTopProyectos}
                currMesNombre={data.selectedMesNombre}
                prevMesNombre={data.prevMesNombre}
                onDrillDown={(cta) => onDrillDown({ mes: data.selectedMes, cta })}
              />
            </div>
          </div>

          {/* TABLA MENSUAL DE PROYECTOS INTERNOS (EXACTA A FOTOS 1 & 2) */}
          <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
            <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <span className="text-xs font-bold text-slate-800">
                Detalle Mensual por Proyecto Interno ({pi.tablaProyectos.length} proyectos)
              </span>
              <span className="text-[11px] text-slate-500">
                Haz clic en cualquier cuenta o monto para ver sus documentos y salidas en Sábana Master
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-[11px] border-collapse">
                <thead>
                  <tr className="bg-[#0f2952] text-white">
                    <th className="py-2 px-3 text-left font-bold sticky left-0 bg-[#0f2952] z-10 whitespace-nowrap">
                      Cuenta Auxiliar
                    </th>
                    <th className="py-2 px-3 text-left font-bold min-w-[230px]">Proyectos</th>
                    {visibleMesesCols.map((m) => (
                      <th
                        key={m.key}
                        onClick={() => onChangeMes(m.key)}
                        className={`py-2 px-2.5 text-right font-bold whitespace-nowrap cursor-pointer hover:bg-blue-900 ${
                          m.key === data.selectedMes ? 'bg-blue-700 underline' : ''
                        }`}
                      >
                        {m.label}
                      </th>
                    ))}
                    <th className="py-2 px-3 text-right font-extrabold whitespace-nowrap bg-[#0b1f3d]">
                      Total {data.ano}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {pi.tablaProyectos.map((row) => (
                    <tr key={row.cuenta_aux} className="hover:bg-blue-50/50 transition-colors">
                      <td
                        onClick={() => onDrillDown({ mes: data.selectedMes, cta: row.cuenta_aux })}
                        className="py-1.5 px-3 font-mono font-bold text-[#0f2952] sticky left-0 bg-white hover:underline cursor-pointer whitespace-nowrap"
                      >
                        {row.cuenta_aux}
                      </td>
                      <td
                        onClick={() => onDrillDown({ mes: 'todos', cta: row.cuenta_aux })}
                        className="py-1.5 px-3 text-slate-800 font-medium hover:text-blue-700 cursor-pointer"
                      >
                        {row.descripcion}
                      </td>
                      {visibleMesesCols.map((m) => {
                        const val = row.meses[m.key] || 0;
                        const isCurr = m.key === data.selectedMes;
                        return (
                          <td
                            key={m.key}
                            onClick={() => val > 0 && onDrillDown({ mes: m.key, cta: row.cuenta_aux })}
                            className={`py-1.5 px-2.5 text-right tabular-nums whitespace-nowrap ${
                              val > 0 ? 'cursor-pointer hover:text-blue-700' : 'text-slate-300'
                            } ${isCurr ? 'font-extrabold text-[#0f2952] bg-blue-50/70' : 'text-slate-700'}`}
                          >
                            {val ? fmtNum(val) : ''}
                          </td>
                        );
                      })}
                      <td
                        onClick={() => onDrillDown({ mes: 'todos', cta: row.cuenta_aux })}
                        className="py-1.5 px-3 text-right font-extrabold text-slate-900 tabular-nums whitespace-nowrap bg-slate-50 cursor-pointer hover:text-blue-700"
                      >
                        {fmtNum(row.acumHastaMes)}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="bg-slate-100 border-t-2 border-[#0f2952] font-black text-slate-900">
                    <td className="py-2 px-3 sticky left-0 bg-slate-100">TOTAL</td>
                    <td className="py-2 px-3 text-slate-600 font-semibold">
                      Todos los Proyectos Internos ({pi.tablaProyectos.length})
                    </td>
                    {visibleMesesCols.map((m) => (
                      <td
                        key={m.key}
                        className={`py-2 px-2.5 text-right tabular-nums ${
                          m.key === data.selectedMes ? 'bg-blue-100 text-[#0f2952]' : ''
                        }`}
                      >
                        {fmtNum(pi.totalesMeses[m.key] || 0)}
                      </td>
                    ))}
                    <td className="py-2 px-3 text-right tabular-nums text-[#0f2952]">
                      {fmtNum(pi.kpis.acumuladoAnual.valor)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>

          <TopVocesParetoTable
            data={pi.paretoVoces}
            columnType="proyecto"
            cutoffPct={piParetoPct}
            onChangeCutoffPct={setPiParetoPct}
            onColumnClick={(col, mesKey) => onDrillDown({ mes: mesKey, cta: col.key })}
            emptyMessage={`Sin movimientos de Proyectos Internos en ${data.selectedMesNombre} ${data.ano}.`}
          />
        </section>
      )}

      {/* ===================================================================== */}
      {/* PARTE 2: ACTIVOS PRODUCTIVOS - CAPEX (RECLASIFICACIÓN DE EQUIPOS)     */}
      {/* ===================================================================== */}
      {(sectionView === 'ambos' || sectionView === 'activos') && (
        <section className="space-y-4 pt-2">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-2">
            <div className="flex items-center gap-2">
              <Truck className="w-5 h-5 text-[#0f2952]" />
              <h3 className="text-lg font-black text-slate-900">
                Activos Productivos - CAPEX {data.selectedMesNombre} {data.ano}
              </h3>
              <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-[#0f2952]/10 text-[#0f2952]">
                {ap.kpis.activosCount} equipos reclasificados a CAPEX
              </span>
            </div>

            <button
              type="button"
              onClick={() => setShowFlotaSelector((v) => !v)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                showFlotaSelector
                  ? 'bg-[#0f2952] text-white border-[#0f2952]'
                  : 'bg-white text-[#0f2952] border-[#0f2952] hover:bg-blue-50'
              }`}
            >
              {showFlotaSelector ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
              {showFlotaSelector
                ? 'Cerrar selector de flota'
                : `Gestionar Equipos a CAPEX (${ap.equiposDisponiblesMes.length} en ${data.selectedMesNombre})`}
            </button>
          </div>

          {/* PANEL DESPLEGABLE PARA AGREGAR/QUITAR EQUIPOS DE FLOTA EN CAPEX DEL MES */}
          {showFlotaSelector && (
            <div className="bg-slate-50 border border-[#0f2952]/30 rounded-xl p-4 space-y-3 shadow-xs">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div>
                  <h4 className="text-xs font-extrabold uppercase text-[#0f2952]">
                    Reclasificar Equipos de Flota a CAPEX ({data.selectedMesNombre} {data.ano})
                  </h4>
                  <p className="text-[11px] text-slate-600">
                    Al pasar un equipo a CAPEX, el 100% de sus Materiales, Servicios y MDO de {data.selectedMesNombre} se mueve de Mantto. Flota (OPEX) a Activos Productivos (CAPEX) aquí y en Resumen Ejecutivo.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
                    <input
                      type="text"
                      value={searchFlota}
                      onChange={(e) => setSearchFlota(e.target.value)}
                      placeholder="Buscar código (ej. BS05, GR02)..."
                      className="pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white w-56 focus:outline-none focus:border-[#0f2952]"
                    />
                  </div>
                  <input
                    type="text"
                    value={motivoInput}
                    onChange={(e) => setMotivoInput(e.target.value)}
                    placeholder="Motivo opcional (ej. Cambio motor)"
                    className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white w-56 focus:outline-none focus:border-[#0f2952]"
                  />
                </div>
              </div>

              <div className="max-h-64 overflow-y-auto bg-white border border-slate-200 rounded-lg divide-y divide-slate-100">
                {filteredDisponibles.slice(0, 60).map((eq) => {
                  const busy = togglingCuenta === eq.cuenta_aux;
                  return (
                    <div
                      key={eq.cuenta_aux}
                      className={`px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs ${
                        eq.isCapex ? 'bg-blue-50/60' : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0 flex-1">
                        <span className="font-mono font-bold text-[#0f2952] shrink-0">{eq.cuenta_aux}</span>
                        <span className="text-slate-700 font-medium truncate">{eq.descripcion}</span>
                        {eq.isCapex && (
                          <span className="px-1.5 py-0.5 text-[10px] font-bold rounded bg-[#0f2952] text-white shrink-0">
                            CAPEX Activo
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <span className="font-bold text-slate-800 tabular-nums">{fmtUsd(eq.total_usd, true)}</span>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => onToggleCapexFlota(eq.cuenta_aux, !eq.isCapex, motivoInput || eq.motivoCapex || 'Extensión de vida útil / CAPEX')}
                          className={`px-2.5 py-1 rounded-md text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition-colors ${
                            eq.isCapex
                              ? 'bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100'
                              : 'bg-[#0f2952] text-white hover:bg-blue-800'
                          }`}
                        >
                          <ArrowRightLeft className="w-3 h-3" />
                          {busy ? 'Guardando...' : eq.isCapex ? 'Devolver a OPEX' : 'Pasar a CAPEX'}
                        </button>
                      </div>
                    </div>
                  );
                })}
                {filteredDisponibles.length === 0 && (
                  <div className="p-4 text-center text-xs text-slate-400">
                    No se encontraron equipos con "{searchFlota}".
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 4 KPIs DE ACTIVOS PRODUCTIVOS (EXACTOS A FOTO 4) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <CapexKpiCard
              title={`TOTAL ${data.selectedMesNombre.toUpperCase()}`}
              mainValue={fmtUsd(ap.kpis.totalMes.valor)}
              pct={ap.kpis.totalMes.pct}
              prevText={
                data.prevMesNombre && ap.kpis.totalMes.prevValor > 0
                  ? `vs ${data.prevMesNombre} (${fmtUsd(ap.kpis.totalMes.prevValor)})`
                  : undefined
              }
              subtitle={`${ap.kpis.activosCount} activos con extensión de vida útil`}
            />
            <CapexKpiCard
              title={`PROYECTO CON MAYOR GASTO ${data.selectedMesNombre.toUpperCase().slice(0, 3)}`}
              mainValue={ap.kpis.proyectoMayorGasto ? ap.kpis.proyectoMayorGasto.cuenta_aux : 'N/A'}
              subtitle={
                ap.kpis.proyectoMayorGasto
                  ? ap.kpis.proyectoMayorGasto.topConceptoDesc
                    ? `${ap.kpis.proyectoMayorGasto.topConceptoDesc} (${fmtUsd(ap.kpis.proyectoMayorGasto.topConceptoUsd)})`
                    : `${ap.kpis.proyectoMayorGasto.descripcion} (${fmtUsd(ap.kpis.proyectoMayorGasto.valor)})`
                  : undefined
              }
              onClick={
                ap.kpis.proyectoMayorGasto
                  ? () => onDrillDown({ mes: data.selectedMes, cta: ap.kpis.proyectoMayorGasto!.cuenta_aux })
                  : undefined
              }
            />
            <CapexKpiCard
              title="HH ACTIVOS PROD (CAPEX)"
              mainValue={`${fmtNum(ap.kpis.totalHh)}Hrs`}
              subtitle="Horas hombre directas acumuladas"
            />
            <CapexKpiCard
              title="COSTO TOTAL MOD"
              mainValue={fmtUsd(ap.kpis.costoTotalMod)}
              subtitle="Mano de obra directa en activos CAPEX"
            />
          </div>

          {/* TABLA ACTIVOS CON EXTENSIÓN DE VIDA ÚTIL + TORTA DISTRIBUCIÓN (EXACTO A FOTO 4) */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
            <div className="xl:col-span-7 bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden flex flex-col">
              <div className="px-4 py-2 bg-slate-100 border-b border-slate-200 flex items-center justify-between">
                <span className="text-xs font-extrabold text-slate-800">
                  Activos con Extensión de Vida Útil
                </span>
                <span className="text-[11px] text-slate-500">Clic en la cuenta para ver detalle completo</span>
              </div>
              <div className="overflow-x-auto flex-1">
                <table className="w-full text-[11px] border-collapse">
                  <thead>
                    <tr className="bg-[#0f2952] text-white">
                      <th className="py-2 px-3 text-left font-bold whitespace-nowrap">Cuenta Auxiliar</th>
                      <th className="py-2 px-3 text-left font-bold">Proyectos</th>
                      <th className="py-2 px-2.5 text-right font-bold whitespace-nowrap">Mat.</th>
                      <th className="py-2 px-2.5 text-right font-bold whitespace-nowrap">Serv.</th>
                      <th className="py-2 px-2.5 text-right font-bold whitespace-nowrap">MOD (HH)</th>
                      <th className="py-2 px-3 text-right font-extrabold whitespace-nowrap bg-[#0b1f3d]">
                        Costo (USD)
                      </th>
                      <th className="py-2 px-2 text-center font-bold w-14">Acción</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {ap.activosCapexMes.map((eq) => {
                      const busy = togglingCuenta === eq.cuenta_aux;
                      return (
                        <tr key={eq.cuenta_aux} className="hover:bg-blue-50/50 transition-colors">
                          <td
                            onClick={() => onDrillDown({ mes: data.selectedMes, cta: eq.cuenta_aux })}
                            className="py-1.5 px-3 font-mono font-extrabold text-[#0f2952] whitespace-nowrap cursor-pointer hover:underline"
                          >
                            {eq.cuenta_aux}
                          </td>
                          <td
                            onClick={() => onDrillDown({ mes: data.selectedMes, cta: eq.cuenta_aux })}
                            className="py-1.5 px-3 text-slate-800 font-medium cursor-pointer hover:text-blue-700"
                          >
                            <div>{eq.descripcion}</div>
                            {eq.motivoCapex && (
                              <div className="text-[10px] text-slate-400 truncate max-w-xs">{eq.motivoCapex}</div>
                            )}
                          </td>
                          <td className="py-1.5 px-2.5 text-right text-slate-600 tabular-nums whitespace-nowrap">
                            {fmtNum(eq.materiales)}
                          </td>
                          <td className="py-1.5 px-2.5 text-right text-slate-600 tabular-nums whitespace-nowrap">
                            {fmtNum(eq.servicios)}
                          </td>
                          <td className="py-1.5 px-2.5 text-right text-slate-600 tabular-nums whitespace-nowrap">
                            {fmtNum(eq.mdo)} {eq.hh > 0 ? <span className="text-[10px] text-slate-400">({fmtNum(eq.hh)}h)</span> : ''}
                          </td>
                          <td
                            onClick={() => onDrillDown({ mes: data.selectedMes, cta: eq.cuenta_aux })}
                            className="py-1.5 px-3 text-right font-extrabold text-slate-900 tabular-nums whitespace-nowrap bg-slate-50 cursor-pointer hover:text-blue-700"
                          >
                            {fmtNum(eq.total_usd)}
                          </td>
                          <td className="py-1.5 px-2 text-center">
                            <button
                              type="button"
                              disabled={busy}
                              title="Devolver a Mantto Flota (OPEX)"
                              onClick={() => onToggleCapexFlota(eq.cuenta_aux, false, '')}
                              className="px-1.5 py-0.5 rounded text-[10px] font-semibold text-rose-700 hover:bg-rose-50 border border-transparent hover:border-rose-200 cursor-pointer"
                            >
                              {busy ? '...' : 'OPEX'}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                    {ap.activosCapexMes.length === 0 && (
                      <tr>
                        <td colSpan={7} className="py-8 text-center text-xs text-slate-400">
                          No hay equipos reclasificados a CAPEX en {data.selectedMesNombre}. Usa "Gestionar Equipos a CAPEX" para marcar activos.
                        </td>
                      </tr>
                    )}
                  </tbody>
                  {ap.activosCapexMes.length > 0 && (
                    <tfoot>
                      <tr className="bg-slate-100 border-t-2 border-[#0f2952] font-black text-slate-900">
                        <td className="py-2 px-3">TOTAL</td>
                        <td className="py-2 px-3 text-slate-600 font-semibold">
                          {ap.activosCapexMes.length} Activos Productivos (CAPEX)
                        </td>
                        <td className="py-2 px-2.5 text-right tabular-nums">
                          {fmtNum(ap.activosCapexMes.reduce((s, r) => s + r.materiales, 0))}
                        </td>
                        <td className="py-2 px-2.5 text-right tabular-nums">
                          {fmtNum(ap.activosCapexMes.reduce((s, r) => s + r.servicios, 0))}
                        </td>
                        <td className="py-2 px-2.5 text-right tabular-nums">
                          {fmtNum(ap.kpis.costoTotalMod)} ({fmtNum(ap.kpis.totalHh)}h)
                        </td>
                        <td className="py-2 px-3 text-right tabular-nums text-[#0f2952]">
                          {fmtNum(ap.kpis.totalMes.valor)}
                        </td>
                        <td />
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>
            </div>

            <div className="xl:col-span-5">
              <ActivosDistribucionPieChart distribucion={ap.distribucion} totalUsd={ap.kpis.totalMes.valor} />
            </div>
          </div>

          {/* TOP VOCES DE GASTO | ACTIVOS PRODUCTIVOS (CAPEX) - PARETO CALIBRABLE + MDO COMPLETA */}
          <TopVocesParetoTable
            data={ap.paretoVoces}
            columnType="equipo"
            cutoffPct={apParetoPct}
            onChangeCutoffPct={setApParetoPct}
            onColumnClick={(col, mesKey) => onDrillDown({ mes: mesKey, cta: col.key })}
            emptyMessage={`No hay equipos reclasificados a CAPEX en ${data.selectedMesNombre} ${data.ano}. Marca equipos en "Gestionar Equipos a CAPEX" (o selecciona Octubre) para generar el Top Pareto automáticamente.`}
          />
        </section>
      )}
    </div>
  );
};

export default CapexModule;
