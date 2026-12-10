import { formatLocaleVE } from '../../utils/formato';
import React, { useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import { buildSmoothPath } from './ResumenEjecutivo';
import TopVocesParetoTable, {
  buildParetoExcelSheetRows,
  ParetoSectionCutoffs,
  ParetoVocesMatrix,
} from './TopVocesParetoTable';
import {
  Briefcase,
  Calendar,
  Download,
  RefreshCw,
  Search,
  ExternalLink,
  ChevronRight,
  ChevronDown,
  Clock,
  DollarSign,
  TrendingUp,
  TrendingDown,
  Layers,
  ArrowRight,
  Boxes,
  ShoppingBag,
  Building,
  CheckCircle2,
  BarChart3,
} from 'lucide-react';

export interface AdmonKpiTotal {
  valor: number;
  prevValor: number;
  diff: number;
  pct: number | null;
  materiales: number;
  servicios: number;
}

export interface AdmonTopCuenta {
  cuenta_aux: string;
  descripcion: string;
  currUsd: number;
  prevUsd: number;
  diff: number;
  pct: number | null;
  pctDelMes?: number;
}

export interface AdmonEvolutivoItem {
  mes: string;
  label: string;
  nombre: string;
  total: number;
  materiales: number;
  servicios: number;
  hasData: boolean;
  index: number;
}

export interface AdmonDesgloseTipo {
  tipo: string;
  usd: number;
  movimientos: number;
}

export interface AdmonTopItem {
  codigo: string;
  descripcion: string;
  tipo: string;
  total_usd: number;
}

export interface AdmonCuentaRow {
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
  materialesMes: number;
  serviciosMes: number;
  desgloseMes: AdmonDesgloseTipo[];
  topItemsMes: AdmonTopItem[];
}

export interface AdmonModuleData {
  ano: number;
  prevAno: number;
  selectedMes: string;
  selectedMesNombre: string;
  prevMes: string | null;
  prevMesNombre: string | null;
  kpis: {
    totalMes: AdmonKpiTotal;
    acumuladoAnual: {
      valor: number;
      desdeMesNombre: string;
      hastaMesNombre: string;
      totalAnoAnterior: number;
      acumPrevAnoMismoPeriodo: number;
      diffVsAnoAnt: number;
    };
    cuentaMayorGasto: AdmonTopCuenta | null;
    cuentaMayorVariacion: AdmonTopCuenta | null;
  };
  evolutivo: AdmonEvolutivoItem[];
  variacionPorCuenta: AdmonCuentaRow[];
  tablaCuentas: AdmonCuentaRow[];
  paretoVoces?: ParetoVocesMatrix | null;
  totalesMeses: Record<string, number>;
  totalesMateriales: Record<string, number>;
  totalesServicios: Record<string, number>;
}

interface AdmonModuleProps {
  data: AdmonModuleData | null;
  loading: boolean;
  selectedAno: string;
  selectedMes: string;
  onChangeAno: (ano: string) => void;
  onChangeMes: (mes: string) => void;
  onRefresh: () => void;
  onDrillDown: (opts: { mes?: string; clasificacion?: string; cta?: string }) => void;
}

const MONTH_META = [
  { key: 'enero', label: 'Ene', nombre: 'Enero' },
  { key: 'febrero', label: 'Feb', nombre: 'Febrero' },
  { key: 'marzo', label: 'Mar', nombre: 'Marzo' },
  { key: 'abril', label: 'Abr', nombre: 'Abril' },
  { key: 'mayo', label: 'May', nombre: 'Mayo' },
  { key: 'junio', label: 'Jun', nombre: 'Junio' },
  { key: 'julio', label: 'Jul', nombre: 'Julio' },
  { key: 'agosto', label: 'Ago', nombre: 'Agosto' },
  { key: 'septiembre', label: 'Sep', nombre: 'Septiembre' },
  { key: 'octubre', label: 'Oct', nombre: 'Octubre' },
  { key: 'noviembre', label: 'Nov', nombre: 'Noviembre' },
  { key: 'diciembre', label: 'Dic', nombre: 'Diciembre' },
];

const fmtUsd = (val: number | null | undefined, decimals = 2) => {
  const n = Number(val || 0);
  return `$${formatLocaleVE(n, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}`;
};

const fmtNum = (val: number | null | undefined) => {
  const n = Number(val || 0);
  return formatLocaleVE(n, { maximumFractionDigits: 0 });
};

const fmtCompact = (val: number) => {
  const n = Number(val || 0);
  if (Math.abs(n) >= 1000) {
    return `${(n / 1000).toFixed(1).replace(/\.0$/, '')}k`;
  }
  return `${Math.round(n)}`;
};

const PIE_COLORS: Record<string, string> = {
  materiales: '#3b82f6',
  servicios: '#4338ca',
  otros: '#94a3b8',
};

const AdmonKpiCard: React.FC<{
  title: string;
  mainValue: string;
  diff?: number | null;
  pct?: number | null;
  prevValor?: number | null;
  prevMesNombre?: string | null;
  subtitle?: string;
  onClick?: () => void;
}> = ({ title, mainValue, diff, pct, prevValor, prevMesNombre, subtitle, onClick }) => {
  return (
    <div
      onClick={onClick}
      className={`bg-white border-2 border-[#4338ca] border-t-[6px] rounded-xl p-3.5 text-center shadow-xs flex flex-col justify-center ${
        onClick ? 'cursor-pointer hover:border-[#3730a3]' : ''
      }`}
    >
      <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
        {title}
      </div>
      <div className="text-2xl sm:text-3xl font-black text-slate-900 mt-1 tracking-tight">
        {mainValue}
      </div>
      <div className="mt-1.5 text-xs font-semibold flex items-center justify-center gap-1">
        {prevMesNombre && pct != null ? (
          <span
            className={`inline-flex items-center gap-1 ${
              (diff ?? 0) > 0
                ? 'text-rose-700'
                : (diff ?? 0) < 0
                ? 'text-emerald-700'
                : 'text-slate-500'
            }`}
          >
            {(diff ?? 0) > 0 ? '▲' : (diff ?? 0) < 0 ? '▼' : '•'}{' '}
            {Math.abs(pct).toFixed(0)}% vs {prevMesNombre}
            {prevValor != null ? ` (${fmtUsd(prevValor, 0)})` : ''}
          </span>
        ) : subtitle ? (
          <span className="text-slate-500 text-[11px] font-medium truncate max-w-[240px]" title={subtitle}>
            {subtitle}
          </span>
        ) : (
          <span className="text-slate-400 text-[11px]">Primer mes del año</span>
        )}
      </div>
    </div>
  );
};

const AdmonDistribucionPieChart: React.FC<{
  materialesUsd: number;
  serviciosUsd: number;
  totalUsd: number;
}> = ({ materialesUsd, serviciosUsd, totalUsd }) => {
  const [hoverKey, setHoverKey] = useState<string | null>(null);

  const rawSlices = useMemo(() => {
    const list = [
      { key: 'materiales', label: 'Materiales Directos', usd: materialesUsd },
      { key: 'servicios', label: 'Servicios Directos', usd: serviciosUsd },
    ];
    return list
      .map((s) => ({
        ...s,
        pct: totalUsd > 0 ? (s.usd / totalUsd) * 100 : 0,
        color: PIE_COLORS[s.key] || '#64748b',
      }))
      .filter((s) => s.usd > 0);
  }, [materialesUsd, serviciosUsd, totalUsd]);

  const slices = useMemo(() => {
    if (totalUsd <= 0 || rawSlices.length === 0) return [];
    let angle = -Math.PI / 2;
    const r = 80;
    const cx = 110;
    const cy = 95;
    return rawSlices.map((s) => {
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
      return { ...s, d, lx, ly };
    });
  }, [rawSlices, totalUsd]);

  const hovered = slices.find((s) => s.key === hoverKey) || null;

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs flex flex-col items-center justify-between h-full">
      <div className="text-center mb-1">
        <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-800">
          Composición del Mes (Torta)
        </h3>
        <p className="text-[11px] text-slate-500">Materiales Directos vs Servicios</p>
      </div>

      {slices.length === 0 ? (
        <div className="py-12 text-center text-xs text-slate-400">
          Sin costos registrados en el mes para calcular composición.
        </div>
      ) : (
        <div className="flex flex-col items-center w-full">
          <svg viewBox="0 0 220 190" className="w-56 h-44 select-none">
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
                {s.pct >= 6 && (
                  <text
                    x={s.lx}
                    y={s.ly + 4}
                    textAnchor="middle"
                    className="text-[12px] font-bold fill-white pointer-events-none"
                  >
                    {Math.round(s.pct)}%
                  </text>
                )}
              </g>
            ))}
          </svg>

          {hovered && (
            <div className="mb-2 px-3 py-1 rounded-md bg-[#4338ca] text-white text-[11px] font-semibold shadow-xs">
              {hovered.label}: {fmtUsd(hovered.usd)} ({hovered.pct.toFixed(1)}%)
            </div>
          )}

          <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-[11px] text-slate-700 mt-1">
            {rawSlices.map((s) => (
              <div key={s.key} className="flex items-center gap-1.5">
                <span
                  className="w-2.5 h-2.5 rounded-xs inline-block shrink-0"
                  style={{ backgroundColor: s.color }}
                />
                <span className="font-semibold uppercase text-[10px]">{s.label}</span>
                <span className="text-slate-500 font-mono">({fmtUsd(s.usd)})</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

const VariacionCuentasChart: React.FC<{
  cuentas: AdmonCuentaRow[];
  currMesNombre: string;
  prevMesNombre: string | null;
  onDrillDown: (cta: string) => void;
}> = ({ cuentas, currMesNombre, prevMesNombre, onDrillDown }) => {
  const [showAll, setShowAll] = useState(false);
  const items = useMemo(() => {
    return cuentas.filter((c) => c.currUsd > 0 || c.prevUsd > 0);
  }, [cuentas]);

  const shown = showAll ? items.slice(0, 15) : items.slice(0, 7);
  const maxBar = useMemo(() => {
    let m = 0;
    for (const it of shown) {
      m = Math.max(m, it.currUsd, it.prevUsd);
    }
    return Math.max(m, 1);
  }, [shown]);

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs flex flex-col justify-between h-full">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div>
          <h3 className="text-xs font-extrabold uppercase tracking-wide text-[#4338ca]">
            Variación Por Cuenta – {prevMesNombre ? `${prevMesNombre} vs ${currMesNombre}` : currMesNombre}
          </h3>
          <p className="text-[11px] text-slate-500">Comparativa mensual por cuenta departamental (VS)</p>
        </div>
        {items.length > 7 && (
          <button
            type="button"
            onClick={() => setShowAll((v) => !v)}
            className="px-2.5 py-1 rounded-md text-[11px] font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
          >
            {showAll ? 'Ver Top 7' : `Ver Top ${Math.min(15, items.length)}`}
          </button>
        )}
      </div>

      {shown.length === 0 ? (
        <div className="py-12 text-center text-xs text-slate-400">
          Sin gastos registrados en Administración para {currMesNombre}.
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
                title={`${it.cuenta_aux} — ${it.descripcion}\n${currMesNombre}: ${fmtUsd(it.currUsd)} | ${prevMesNombre || 'Prev'}: ${fmtUsd(it.prevUsd)}`}
                className="grid grid-cols-12 items-center gap-2 group cursor-pointer"
              >
                <div className="col-span-5 pr-1 text-right">
                  <div className="text-[11px] font-mono font-extrabold text-[#4338ca] truncate group-hover:text-indigo-900">
                    {it.cuenta_aux}
                  </div>
                  <div className="text-[10px] text-slate-500 truncate">{it.descripcion}</div>
                </div>
                <div className="col-span-5 relative h-7 flex items-center border-l border-slate-300 pl-0.5">
                  {/* Barra ancha gris: Mes anterior */}
                  {prevMesNombre && it.prevUsd > 0 && (
                    <div
                      className="absolute left-0.5 h-6 bg-slate-300/90 rounded-r-md transition-all"
                      style={{ width: `${Math.max(prevW, 2)}%` }}
                    />
                  )}
                  {/* Barra interna índigo: Mes actual */}
                  {it.currUsd > 0 && (
                    <div
                      className="relative z-10 h-3.5 bg-[#4338ca] group-hover:bg-indigo-900 rounded-r-full transition-all"
                      style={{ width: `${Math.max(currW, 2)}%` }}
                    />
                  )}
                </div>
                <div className="col-span-2 text-left pl-1 leading-tight">
                  <div className="text-[11px] font-bold text-slate-800 font-mono">{fmtNum(it.currUsd)}</div>
                  {it.pct != null ? (
                    <div className={`text-[10px] font-bold ${isUp ? 'text-rose-600' : isDown ? 'text-emerald-600' : 'text-slate-500'}`}>
                      {isUp ? '▲' : isDown ? '▼' : '•'} {Math.abs(it.pct).toFixed(0)}%
                    </div>
                  ) : it.currUsd > 0 && prevMesNombre ? (
                    <div className="text-[10px] font-bold text-indigo-600">Nuevo</div>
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
              <span className="w-2.5 h-2.5 bg-[#4338ca] inline-block rounded-xs" />
              {currMesNombre}
            </span>
          </div>
        </div>
      )}
    </div>
  );
};

export default function AdmonModule({
  data,
  loading,
  selectedAno,
  selectedMes,
  onChangeAno,
  onChangeMes,
  onRefresh,
  onDrillDown,
}: AdmonModuleProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [soloConGastoMes, setSoloConGastoMes] = useState(false);
  const [mostrarAnoCompleto, setMostrarAnoCompleto] = useState(false);
  const [expandedCuentas, setExpandedCuentas] = useState<Record<string, boolean>>({});
  const [hoveredEvoIdx, setHoveredEvoIdx] = useState<number | null>(null);
  const [admonParetoPct, setAdmonParetoPct] = useState<ParetoSectionCutoffs>({
    materiales: 90,
    servicios: 90,
  });

  const selectedMesIdx = useMemo(() => {
    const idx = MONTH_META.findIndex((m) => m.key === (data?.selectedMes || selectedMes));
    return idx >= 0 ? idx : 10;
  }, [data?.selectedMes, selectedMes]);

  const visibleMonths = useMemo(
    () => (mostrarAnoCompleto ? MONTH_META : MONTH_META.slice(0, selectedMesIdx + 1)),
    [mostrarAnoCompleto, selectedMesIdx]
  );

  const visibleEvo = useMemo(() => {
    if (!data?.evolutivo) return [];
    return data.evolutivo.slice(0, selectedMesIdx + 1);
  }, [data?.evolutivo, selectedMesIdx]);

  const filteredCuentas = useMemo(() => {
    if (!data?.tablaCuentas) return [];
    const q = searchTerm.trim().toLowerCase();
    return data.tablaCuentas.filter((row) => {
      if (soloConGastoMes && row.currUsd === 0) return false;
      if (!q) return true;
      return (
        row.cuenta_aux.toLowerCase().includes(q) ||
        row.descripcion.toLowerCase().includes(q)
      );
    });
  }, [data?.tablaCuentas, searchTerm, soloConGastoMes]);

  const [topChartMode, setTopChartMode] = useState<'gasto' | 'variacion'>('gasto');
  const [dualChartMode, setDualChartMode] = useState<'lineas' | 'torta'>('lineas');
  const [hoveredDualIdx, setHoveredDualIdx] = useState<number | null>(null);

  const top10CuentasGasto = useMemo(() => {
    if (!data?.tablaCuentas) return [];
    return [...data.tablaCuentas]
      .filter((c) => c.currUsd > 0)
      .sort((a, b) => b.currUsd - a.currUsd)
      .slice(0, 10);
  }, [data?.tablaCuentas]);

  const top10CuentasVariacion = useMemo(() => {
    if (!data?.tablaCuentas) return [];
    return [...data.tablaCuentas]
      .filter((c) => c.currUsd > 0 || c.prevUsd > 0)
      .sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff))
      .slice(0, 10);
  }, [data?.tablaCuentas]);

  const activeTopList = useMemo(() => {
    return topChartMode === 'gasto' ? top10CuentasGasto : top10CuentasVariacion;
  }, [topChartMode, top10CuentasGasto, top10CuentasVariacion]);

  const topMaxVal = useMemo(() => {
    if (!activeTopList.length) return 1;
    if (topChartMode === 'gasto') {
      return Math.max(...activeTopList.map((e) => Math.abs(e.currUsd)), 1);
    }
    return Math.max(...activeTopList.map((e) => Math.abs(e.diff)), 1);
  }, [activeTopList, topChartMode]);

  // Curva suavizada Evolutivo Mensual
  const evoChart = useMemo(() => {
    const w = 440;
    const h = 190;
    const padL = 26;
    const padR = 26;
    const padT = 30;
    const padB = 34;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;
    const maxV = Math.max(...visibleEvo.map((d) => d.total), 1) * 1.15;
    const pts = visibleEvo.map((d, i) => {
      const x = visibleEvo.length <= 1 ? padL + plotW / 2 : padL + (i * plotW) / (visibleEvo.length - 1);
      const y = padT + plotH - (d.total / maxV) * plotH;
      return { ...d, x, y };
    });
    const smoothPath = buildSmoothPath(pts, padT, padT + plotH);
    const areaPath =
      pts.length > 1
        ? `${smoothPath} L ${pts[pts.length - 1].x.toFixed(1)} ${(padT + plotH).toFixed(1)} L ${pts[0].x.toFixed(1)} ${(padT + plotH).toFixed(1)} Z`
        : '';
    return { w, h, padT, padB, plotH, pts, smoothPath, areaPath };
  }, [visibleEvo]);

  // Coordenadas para Evolutivo Dual: Materiales vs Servicios
  const dualChart = useMemo(() => {
    const w = 440;
    const h = 190;
    const padL = 26;
    const padR = 26;
    const padT = 26;
    const padB = 34;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;
    const maxV = Math.max(
      ...visibleEvo.map((d) => Math.max(d.materiales, d.servicios)),
      1
    ) * 1.15;
    const pts = visibleEvo.map((d, i) => {
      const x = visibleEvo.length <= 1 ? padL + plotW / 2 : padL + (i * plotW) / (visibleEvo.length - 1);
      const yMat = padT + plotH - (d.materiales / maxV) * plotH;
      const yServ = padT + plotH - (d.servicios / maxV) * plotH;
      return { ...d, x, yMat, yServ };
    });
    const pathMat = buildSmoothPath(
      pts.map((p) => ({ x: p.x, y: p.yMat })),
      padT,
      padT + plotH
    );
    const pathServ = buildSmoothPath(
      pts.map((p) => ({ x: p.x, y: p.yServ })),
      padT,
      padT + plotH
    );
    return { w, h, padT, plotH, pts, pathMat, pathServ };
  }, [visibleEvo]);

  const toggleExpand = (cta: string) => {
    setExpandedCuentas((prev) => ({ ...prev, [cta]: !prev[cta] }));
  };

  const handleExportExcel = () => {
    if (!data) return;
    const wb = XLSX.utils.book_new();

    const rowsCuentas = data.tablaCuentas.map((row) => {
      const obj: Record<string, string | number> = {
        'Cuenta Auxiliar': row.cuenta_aux,
        'Departamento / Área': row.descripcion,
        [`Total ${data.prevAno}`]: row.anioAnterior,
      };
      for (const m of MONTH_META) {
        obj[m.label] = row.meses[m.key] ?? 0;
      }
      obj[`Total Mes (${data.selectedMesNombre})`] = row.currUsd;
      obj['Materiales Mes'] = row.materialesMes;
      obj['Servicios Mes'] = row.serviciosMes;
      obj[`Acum. Ene-${data.selectedMesNombre} ${data.ano}`] = row.acumHastaMes;
      obj[`Total Año ${data.ano}`] = row.totalAnoCompleto;
      obj[`Variación vs ${data.prevMesNombre || 'Mes Ant.'} ($)`] = row.diff;
      obj['Variación (%)'] = row.pct != null ? `${row.pct}%` : 'N/A';
      return obj;
    });

    const ws = XLSX.utils.json_to_sheet(rowsCuentas);
    XLSX.utils.book_append_sheet(wb, ws, 'Gastos Administracion');

    if (data.paretoVoces) {
      const paretoRows = buildParetoExcelSheetRows(data.paretoVoces, admonParetoPct);
      const wsPareto = XLSX.utils.json_to_sheet(paretoRows);
      XLSX.utils.book_append_sheet(wb, wsPareto, `Pareto_${data.selectedMesNombre}`);
    }

    XLSX.writeFile(
      wb,
      `Gastos_Administracion_TIMACA_${data.ano}_${data.selectedMes}.xlsx`
    );
  };

  const pctMateriales = useMemo(() => {
    if (!data?.kpis?.totalMes?.valor) return 0;
    return Math.round((data.kpis.totalMes.materiales / data.kpis.totalMes.valor) * 100);
  }, [data]);

  const pctServicios = useMemo(() => {
    if (!data?.kpis?.totalMes?.valor) return 0;
    return 100 - pctMateriales;
  }, [data, pctMateriales]);

  return (
    <div className="space-y-6">
      {/* 1. HEADER GERENCIAL & CONTROLES */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-[#4338ca] to-[#312e81] text-white flex items-center justify-center shadow-md shadow-[#4338ca]/20 shrink-0">
            <Briefcase className="w-6 h-6" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-black text-slate-900 tracking-tight">
                Gastos de Administración (Admon)
              </h1>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#4338ca]/10 text-[#4338ca] border border-[#4338ca]/20">
                OPEX Administrativo
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Cuentas Departamentales, Evolutivo Mensual, Torta de Composición y Top Voces Pareto
            </p>
          </div>
        </div>

        {/* CONTROLES: AÑO, MES, EXPORT & REFRESH */}
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Selector de Año */}
          <div className="flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200">
            {['2026', '2025', '2024'].map((ano) => (
              <button
                key={ano}
                onClick={() => onChangeAno(ano)}
                className={`px-3 py-1 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                  selectedAno === ano
                    ? 'bg-[#4338ca] text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                }`}
              >
                {ano}
              </button>
            ))}
          </div>

          {/* Selector de Mes */}
          <div className="flex items-center gap-1.5 bg-slate-100 px-2.5 py-1 rounded-xl border border-slate-200">
            <Calendar className="w-3.5 h-3.5 text-slate-500" />
            <select
              value={selectedMes === 'todos' ? 'noviembre' : selectedMes}
              onChange={(e) => onChangeMes(e.target.value)}
              className="bg-transparent text-xs font-bold text-slate-800 focus:outline-none cursor-pointer capitalize"
            >
              {MONTH_META.map((m) => (
                <option key={m.key} value={m.key} className="capitalize">
                  {m.nombre}
                </option>
              ))}
            </select>
          </div>

          {/* Exportar Excel */}
          <button
            onClick={handleExportExcel}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-xl transition-all cursor-pointer shadow-2xs"
            title="Descargar matriz completa a Excel"
          >
            <Download className="w-3.5 h-3.5 text-emerald-600" />
            <span className="hidden sm:inline">Excel</span>
          </button>

          {/* Botón Refrescar */}
          <button
            onClick={onRefresh}
            disabled={loading}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-xl transition-all cursor-pointer disabled:opacity-50"
            title="Refrescar datos"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-slate-600 ${loading ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Actualizar</span>
          </button>
        </div>
      </div>

      {/* 2. TARJETAS KPI PRINCIPALES (ESTILO IDÉNTICO A MANTTO ACTIVOS / EQUIPOS MÓVILES) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 max-w-7xl mx-auto">
        {/* Card 1: Total Mes */}
        <AdmonKpiCard
          title={`TOTAL ${data?.selectedMesNombre || selectedMes}`}
          mainValue={fmtUsd(data?.kpis?.totalMes?.valor, 0)}
          diff={data?.kpis?.totalMes?.diff}
          pct={data?.kpis?.totalMes?.pct}
          prevValor={data?.kpis?.totalMes?.prevValor}
          prevMesNombre={data?.prevMesNombre}
        />

        {/* Card 2: Total Acumulado Año */}
        <AdmonKpiCard
          title={`TOTAL ACUMULADO ${data?.ano || selectedAno}`}
          mainValue={fmtUsd(data?.kpis?.acumuladoAnual?.valor, 0)}
          subtitle={`${data?.kpis?.acumuladoAnual?.desdeMesNombre || 'Enero'} - ${data?.kpis?.acumuladoAnual?.hastaMesNombre || data?.selectedMesNombre} ${data?.ano || selectedAno}`}
        />

        {/* Card 3: Cuenta Mayor Gasto */}
        <AdmonKpiCard
          title="CUENTA MAYOR GASTO"
          mainValue={fmtUsd(data?.kpis?.cuentaMayorGasto?.currUsd, 0)}
          subtitle={
            data?.kpis?.cuentaMayorGasto
              ? `${data.kpis.cuentaMayorGasto.cuenta_aux} · ${data.kpis.cuentaMayorGasto.descripcion} (${data.kpis.cuentaMayorGasto.pctDelMes || 0}%)`
              : 'Sin movimientos'
          }
          onClick={
            data?.kpis?.cuentaMayorGasto
              ? () => onDrillDown({ mes: data.selectedMes, cta: data.kpis.cuentaMayorGasto?.cuenta_aux })
              : undefined
          }
        />

        {/* Card 4: Mayor Variación */}
        <AdmonKpiCard
          title={`MAYOR VARIACIÓN ${data?.selectedMesNombre?.slice(0, 3)?.toUpperCase() || 'MES'}`}
          mainValue={fmtUsd(data?.kpis?.cuentaMayorVariacion?.currUsd, 0)}
          diff={data?.kpis?.cuentaMayorVariacion?.diff}
          pct={data?.kpis?.cuentaMayorVariacion?.pct}
          prevValor={data?.kpis?.cuentaMayorVariacion?.prevUsd}
          prevMesNombre={data?.prevMesNombre}
          subtitle={
            data?.kpis?.cuentaMayorVariacion
              ? `${data.kpis.cuentaMayorVariacion.cuenta_aux} · ${data.kpis.cuentaMayorVariacion.descripcion}`
              : 'Sin variación relevante'
          }
          onClick={
            data?.kpis?.cuentaMayorVariacion
              ? () => onDrillDown({ mes: data.selectedMes, cta: data.kpis.cuentaMayorVariacion?.cuenta_aux })
              : undefined
          }
        />
      </div>

      {/* 3. FILA DE 3 GRÁFICAS (ESTILO EXACTO A EQUIPOS MÓVILES) */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        {/* Gráfica 1: EVOLUTIVO GASTOS ADMON (OPEX) */}
        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs flex flex-col">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-xs font-extrabold uppercase tracking-wide text-[#4338ca]">
              EVOLUTIVO GASTOS ADMON
            </h3>
            <span className="text-[10px] font-semibold text-slate-400">OPEX Mensual (USD)</span>
          </div>

          <div className="relative flex-1 flex items-center justify-center min-h-[200px]">
            {evoChart.pts.length > 0 ? (
              <svg viewBox={`0 0 ${evoChart.w} ${evoChart.h}`} className="w-full h-48 overflow-visible">
                <defs>
                  <linearGradient id="admonEvoGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#4338ca" stopOpacity="0.18" />
                    <stop offset="100%" stopColor="#4338ca" stopOpacity="0.02" />
                  </linearGradient>
                </defs>
                <line
                  x1={20}
                  y1={evoChart.padT + evoChart.plotH}
                  x2={evoChart.w - 20}
                  y2={evoChart.padT + evoChart.plotH}
                  stroke="#e2e8f0"
                  strokeWidth={1}
                />
                {evoChart.areaPath && (
                  <path d={evoChart.areaPath} fill="url(#admonEvoGrad)" />
                )}
                {evoChart.pts.length > 1 && (
                  <path
                    d={evoChart.smoothPath}
                    fill="none"
                    stroke="#4338ca"
                    strokeWidth={2.5}
                    strokeLinejoin="round"
                    strokeLinecap="round"
                  />
                )}
                {evoChart.pts.map((pt, i) => {
                  const isActive = pt.mes === data?.selectedMes || hoveredEvoIdx === i;
                  return (
                    <g
                      key={pt.mes}
                      onMouseEnter={() => setHoveredEvoIdx(i)}
                      onMouseLeave={() => setHoveredEvoIdx(null)}
                      onClick={() => onChangeMes(pt.mes)}
                      className="cursor-pointer"
                    >
                      <text
                        x={pt.x}
                        y={pt.y - 10}
                        textAnchor="middle"
                        fontSize={9.5}
                        fontWeight={isActive ? 800 : 600}
                        fill={isActive ? '#4338ca' : '#334155'}
                      >
                        {fmtCompact(pt.total)}
                      </text>
                      <circle
                        cx={pt.x}
                        cy={pt.y}
                        r={isActive ? 5 : 3.5}
                        fill={isActive ? '#4338ca' : '#6366f1'}
                        stroke="#ffffff"
                        strokeWidth={1.5}
                      />
                      <text
                        x={pt.x}
                        y={evoChart.h - 14}
                        textAnchor="middle"
                        fontSize={9.5}
                        fontWeight={isActive ? 800 : 500}
                        fill={isActive ? '#4338ca' : '#64748b'}
                      >
                        {pt.label}
                      </text>
                    </g>
                  );
                })}
              </svg>
            ) : (
              <div className="text-xs text-slate-400">Sin datos evolutivos</div>
            )}

            {hoveredEvoIdx != null && evoChart.pts[hoveredEvoIdx] && (
              <div className="absolute top-1 right-1 bg-slate-900/95 text-white rounded-lg px-2.5 py-1.5 text-[11px] shadow-md pointer-events-none">
                <div className="font-bold">{evoChart.pts[hoveredEvoIdx].nombre}</div>
                <div>Total Admon: {fmtUsd(evoChart.pts[hoveredEvoIdx].total, 2)}</div>
                <div className="text-cyan-300">Materiales: {fmtUsd(evoChart.pts[hoveredEvoIdx].materiales, 2)}</div>
                <div className="text-rose-300">Servicios: {fmtUsd(evoChart.pts[hoveredEvoIdx].servicios, 2)}</div>
              </div>
            )}
          </div>
        </div>

        {/* Gráfica 2: EVOLUTIVO: MATERIALES VS SERVICIOS (CON OPCIÓN TORTA) */}
        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs flex flex-col">
          <div className="flex items-center justify-between mb-1">
            <h3 className="text-xs font-extrabold uppercase tracking-wide text-[#4338ca]">
              {dualChartMode === 'lineas' ? 'EVOLUTIVO: MATERIALES VS SERVICIOS' : 'COMPOSICIÓN DEL MES'}
            </h3>
            <div className="flex items-center bg-slate-100 p-0.5 rounded-lg border border-slate-200 text-[10px] font-bold">
              <button
                type="button"
                onClick={() => setDualChartMode('lineas')}
                className={`px-2 py-1 rounded-md transition-colors cursor-pointer ${
                  dualChartMode === 'lineas' ? 'bg-[#4338ca] text-white' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Líneas
              </button>
              <button
                type="button"
                onClick={() => setDualChartMode('torta')}
                className={`px-2 py-1 rounded-md transition-colors cursor-pointer ${
                  dualChartMode === 'torta' ? 'bg-[#4338ca] text-white' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Torta
              </button>
            </div>
          </div>

          {dualChartMode === 'lineas' ? (
            <>
              <div className="flex items-center justify-center gap-4 text-[11px] font-bold mb-1">
                <span className="inline-flex items-center gap-1.5 text-[#4338ca]">
                  <span className="w-3.5 h-1 rounded-full bg-[#4338ca] inline-block" /> MATERIALES
                </span>
                <span className="inline-flex items-center gap-1.5 text-rose-700">
                  <span className="w-3.5 h-1 rounded-full bg-rose-600 inline-block" /> SERVICIOS
                </span>
              </div>

              <div className="relative flex-1 flex items-center justify-center min-h-[190px]">
                {dualChart.pts.length > 0 ? (
                  <svg viewBox={`0 0 ${dualChart.w} ${dualChart.h}`} className="w-full h-48 overflow-visible">
                    <line
                      x1={20}
                      y1={dualChart.padT + dualChart.plotH}
                      x2={dualChart.w - 20}
                      y2={dualChart.padT + dualChart.plotH}
                      stroke="#e2e8f0"
                      strokeWidth={1}
                    />
                    {dualChart.pts.length > 1 && (
                      <>
                        <path
                          d={dualChart.pathServ}
                          fill="none"
                          stroke="#dc2626"
                          strokeWidth={2.5}
                          strokeLinejoin="round"
                          strokeLinecap="round"
                        />
                        <path
                          d={dualChart.pathMat}
                          fill="none"
                          stroke="#4338ca"
                          strokeWidth={2.5}
                          strokeLinejoin="round"
                          strokeLinecap="round"
                        />
                      </>
                    )}
                    {dualChart.pts.map((pt, i) => {
                      const isActive = pt.mes === data?.selectedMes || hoveredDualIdx === i;
                      return (
                        <g
                          key={pt.mes}
                          onMouseEnter={() => setHoveredDualIdx(i)}
                          onMouseLeave={() => setHoveredDualIdx(null)}
                          onClick={() => onChangeMes(pt.mes)}
                          className="cursor-pointer"
                        >
                          <circle
                            cx={pt.x}
                            cy={pt.yServ}
                            r={isActive ? 4.5 : 3}
                            fill="#dc2626"
                            stroke="#ffffff"
                            strokeWidth={1.5}
                          />
                          <circle
                            cx={pt.x}
                            cy={pt.yMat}
                            r={isActive ? 4.5 : 3}
                            fill="#4338ca"
                            stroke="#ffffff"
                            strokeWidth={1.5}
                          />
                          <text
                            x={pt.x}
                            y={dualChart.h - 14}
                            textAnchor="middle"
                            fontSize={9.5}
                            fontWeight={isActive ? 800 : 500}
                            fill={isActive ? '#4338ca' : '#64748b'}
                          >
                            {pt.label}
                          </text>
                        </g>
                      );
                    })}
                  </svg>
                ) : (
                  <div className="text-xs text-slate-400">Sin datos evolutivos</div>
                )}

                {hoveredDualIdx != null && dualChart.pts[hoveredDualIdx] && (
                  <div className="absolute top-1 right-1 bg-slate-900/95 text-white rounded-lg px-2.5 py-1.5 text-[11px] shadow-md pointer-events-none space-y-0.5">
                    <div className="font-bold">{dualChart.pts[hoveredDualIdx].nombre}</div>
                    <div className="text-cyan-300">Materiales: {fmtUsd(dualChart.pts[hoveredDualIdx].materiales, 2)}</div>
                    <div className="text-rose-300">Servicios: {fmtUsd(dualChart.pts[hoveredDualIdx].servicios, 2)}</div>
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="flex-1 flex items-center justify-center min-h-[190px]">
              <AdmonDistribucionPieChart
                materialesUsd={data?.kpis?.totalMes?.materiales || 0}
                serviciosUsd={data?.kpis?.totalMes?.servicios || 0}
                totalUsd={data?.kpis?.totalMes?.valor || 0}
              />
            </div>
          )}
        </div>

        {/* Gráfica 3: VARIACIÓN POR CUENTA (VS MES ANTERIOR - ESTILO CAPEX) */}
        <VariacionCuentasChart
          cuentas={data?.tablaCuentas || []}
          currMesNombre={data?.selectedMesNombre || ''}
          prevMesNombre={data?.prevMesNombre || null}
          onDrillDown={(cta) => onDrillDown({ mes: data?.selectedMes, cta })}
        />
      </div>

      {/* 4. TABLA MATRIZ COMPLETA DE CUENTAS ADMINISTRATIVAS */}
      <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
        {/* Barra superior de la tabla con filtros */}
        <div className="p-4 bg-slate-50/80 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-lg bg-[#4338ca]/10 text-[#4338ca] border border-[#4338ca]/20">
              <Briefcase className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Matriz de Cuentas Administrativas ({filteredCuentas.length} Cuentas)
              </h3>
              <p className="text-[11px] text-slate-500">
                Evolutivo mensual consolidado y desglose de materiales vs servicios
              </p>
            </div>
          </div>

          {/* Filtros de la tabla */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Buscador */}
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Buscar cuenta o departamento..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-8 pr-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-indigo-600 w-52 sm:w-64"
              />
              {searchTerm && (
                <button
                  onClick={() => setSearchTerm('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 text-xs font-bold"
                >
                  ×
                </button>
              )}
            </div>

            {/* Switch Solo con Gasto en el Mes */}
            <label className="flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer bg-white px-2.5 py-1.5 rounded-lg border border-slate-200 select-none">
              <input
                type="checkbox"
                checked={soloConGastoMes}
                onChange={(e) => setSoloConGastoMes(e.target.checked)}
                className="rounded text-indigo-600 focus:ring-0 cursor-pointer"
              />
              <span className="font-semibold text-[11px]">Solo con gasto en mes</span>
            </label>

            {/* Switch Mostrar 12 Meses */}
            <label className="flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer bg-white px-2.5 py-1.5 rounded-lg border border-slate-200 select-none">
              <input
                type="checkbox"
                checked={mostrarAnoCompleto}
                onChange={(e) => setMostrarAnoCompleto(e.target.checked)}
                className="rounded text-indigo-600 focus:ring-0 cursor-pointer"
              />
              <span className="font-semibold text-[11px]">Ver 12 meses</span>
            </label>
          </div>
        </div>

        {/* Tabla Responsiva */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-700">
            <thead className="bg-slate-100/80 text-slate-700 uppercase tracking-wider text-[10px] font-black border-b border-slate-200">
              <tr>
                <th className="py-2.5 px-3 w-8" />
                <th className="py-2.5 px-3 font-mono">Cuenta</th>
                <th className="py-2.5 px-3">Departamento / Área</th>
                {visibleMonths.map((m) => (
                  <th
                    key={m.key}
                    className={`py-2.5 px-2.5 text-right ${
                      m.key === (data?.selectedMes || selectedMes)
                        ? 'bg-indigo-100/70 text-[#4338ca] font-extrabold'
                        : ''
                    }`}
                  >
                    {m.label}
                  </th>
                ))}
                <th className="py-2.5 px-3 text-right font-black">
                  Total {data?.ano || selectedAno}
                </th>
                <th className="py-2.5 px-2 text-center">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredCuentas.length > 0 ? (
                filteredCuentas.map((row) => {
                  const isExpanded = expandedCuentas[row.cuenta_aux];
                  return (
                    <React.Fragment key={row.cuenta_aux}>
                      <tr className="hover:bg-slate-50/80 transition-colors">
                        {/* Botón Acordeón */}
                        <td className="py-2.5 px-3">
                          <button
                            onClick={() => toggleExpand(row.cuenta_aux)}
                            className="p-1 rounded text-slate-400 hover:text-slate-700 hover:bg-slate-200 transition-colors cursor-pointer"
                            title="Ver desglose de compras y servicios"
                          >
                            {isExpanded ? (
                              <ChevronDown className="w-3.5 h-3.5 text-indigo-600" />
                            ) : (
                              <ChevronRight className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </td>

                        {/* Cuenta Auxiliar */}
                        <td className="py-2.5 px-3 font-mono font-bold text-indigo-700 whitespace-nowrap">
                          {row.cuenta_aux}
                        </td>

                        {/* Departamento / Descripción */}
                        <td className="py-2.5 px-3 font-semibold text-slate-900 max-w-xs truncate" title={row.descripcion}>
                          {row.descripcion}
                        </td>

                        {/* Columnas Mensuales */}
                        {visibleMonths.map((m) => {
                          const val = row.meses[m.key] || 0;
                          const isSelected = m.key === (data?.selectedMes || selectedMes);
                          return (
                            <td
                              key={m.key}
                              className={`py-2.5 px-2.5 text-right font-mono ${
                                isSelected
                                  ? 'bg-indigo-50/60 font-bold text-indigo-950'
                                  : val > 0
                                  ? 'text-slate-800'
                                  : 'text-slate-300'
                              }`}
                            >
                              {val > 0 ? fmtUsd(val) : '-'}
                            </td>
                          );
                        })}

                        {/* Total Anual Ene-Corte */}
                        <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-900">
                          {fmtUsd(row.acumHastaMes)}
                        </td>

                        {/* Acción Drill-down */}
                        <td className="py-2.5 px-2 text-center">
                          <button
                            onClick={() =>
                              onDrillDown({
                                mes: data?.selectedMes || selectedMes,
                                cta: row.cuenta_aux,
                              })
                            }
                            className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-700 hover:bg-indigo-50 transition-colors cursor-pointer"
                            title={`Ver movimientos en Master Unificado para ${row.cuenta_aux}`}
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>

                      {/* Fila Desplegable (Acordeón con Desglose y Top Ítems) */}
                      {isExpanded && (
                        <tr className="bg-slate-50/90 border-y border-slate-200">
                          <td colSpan={visibleMonths.length + 5} className="py-3 px-6">
                            <div className="space-y-3">
                              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200">
                                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                                  <Briefcase className="w-3.5 h-3.5 text-indigo-600" />
                                  Detalle de Gastos de {row.cuenta_aux} en {data?.selectedMesNombre}
                                </span>
                                <div className="flex items-center gap-3 text-xs font-mono font-bold">
                                  <span className="text-blue-700">
                                    Materiales: {fmtUsd(row.materialesMes)}
                                  </span>
                                  <span className="text-emerald-700">
                                    Servicios: {fmtUsd(row.serviciosMes)}
                                  </span>
                                </div>
                              </div>

                              {/* Principales compras / consumos del mes */}
                              {row.topItemsMes && row.topItemsMes.length > 0 ? (
                                <div className="space-y-1.5">
                                  <div className="text-[10px] font-bold uppercase text-slate-500">
                                    Principales ítems / servicios imputados:
                                  </div>
                                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
                                    {row.topItemsMes.map((it, idx) => (
                                      <div
                                        key={idx}
                                        className="bg-white p-2 rounded-lg border border-slate-200 shadow-2xs flex items-center justify-between gap-2 text-xs"
                                      >
                                        <div className="min-w-0">
                                          <div className="font-mono font-bold text-[10px] text-slate-500">
                                            {it.codigo} • {it.tipo}
                                          </div>
                                          <div className="font-semibold text-slate-800 text-[11px] truncate" title={it.descripcion}>
                                            {it.descripcion}
                                          </div>
                                        </div>
                                        <span className="font-mono font-bold text-slate-900 shrink-0">
                                          {fmtUsd(it.total_usd)}
                                        </span>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              ) : (
                                <div className="text-xs text-slate-400 italic">
                                  No hay ítems registrados en este mes para esta cuenta.
                                </div>
                              )}
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })
              ) : (
                <tr>
                  <td
                    colSpan={visibleMonths.length + 5}
                    className="py-8 text-center text-xs text-slate-400 italic"
                  >
                    No se encontraron cuentas administrativas con los filtros aplicados.
                  </td>
                </tr>
              )}
            </tbody>

            {/* Totales de pie de tabla */}
            {filteredCuentas.length > 0 && (
              <tfoot className="bg-slate-100 font-bold border-t-2 border-slate-300 text-slate-900 text-[11px]">
                <tr>
                  <td className="py-2.5 px-3" />
                  <td className="py-2.5 px-3 font-black uppercase">Totales</td>
                  <td className="py-2.5 px-3 text-slate-500 font-semibold">
                    {filteredCuentas.length} Cuentas
                  </td>
                  {visibleMonths.map((m) => {
                    const colTotal = filteredCuentas.reduce((acc, r) => acc + (r.meses[m.key] || 0), 0);
                    const isSelected = m.key === (data?.selectedMes || selectedMes);
                    return (
                      <td
                        key={m.key}
                        className={`py-2.5 px-2.5 text-right font-mono ${
                          isSelected ? 'bg-indigo-100 font-black text-indigo-950' : ''
                        }`}
                      >
                        {fmtUsd(colTotal)}
                      </td>
                    );
                  })}
                  <td className="py-2.5 px-3 text-right font-mono font-black">
                    {fmtUsd(filteredCuentas.reduce((acc, r) => acc + r.acumHastaMes, 0))}
                  </td>
                  <td className="py-2.5 px-2" />
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>

      {/* 5. TOP VOCES DE GASTO PARETO CALIBRABLE */}
      <TopVocesParetoTable
        data={data?.paretoVoces}
        columnType="proyecto"
        cutoffPct={admonParetoPct}
        onChangeCutoffPct={setAdmonParetoPct}
        onColumnClick={(col, mesKey) => onDrillDown({ mes: mesKey, cta: col.key })}
        emptyMessage={`Sin movimientos de Gastos de Administración en ${data?.selectedMesNombre} ${data?.ano}.`}
      />
    </div>
  );
}
