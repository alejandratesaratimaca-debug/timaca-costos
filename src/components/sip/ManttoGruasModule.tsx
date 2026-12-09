import { formatLocaleVE } from '../../utils/formato';
import React, { useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import { buildSmoothPath } from './ResumenEjecutivo';
import {
  Calendar,
  Download,
  RefreshCw,
  Search,
  Truck,
  Wrench,
  TrendingUp,
  TrendingDown,
  Clock,
  DollarSign,
  Layers,
  ArrowRightLeft,
  ChevronRight,
  ExternalLink,
} from 'lucide-react';

export interface ManttoGruasKPIs {
  totalMes: {
    valor: number;
    prevValor: number;
    diff: number;
    pct: number | null;
  };
  totalAcumulado: {
    valor: number;
    desdeMesNombre: string;
    hastaMesNombre: string;
    ano: number;
  };
  gruaMayorGasto: {
    cuenta_aux: string;
    descripcion: string;
    shortDesc: string;
    shortLabel: string;
    usd: number;
    pctOfTotal?: number;
  } | null;
  gruasActivas: number; // 26
  horasHombre: {
    valor: number;
    prevValor: number;
    acumulado: number;
    totalHoras?: number;
    horasOpex?: number;
    diff: number;
    pct: number | null;
  };
  costoMod: {
    valor: number;
    prevValor: number;
    acumulado: number;
    totalUsd?: number;
    usdOpex?: number;
    diff: number;
    pct: number | null;
  };
}

export interface CraneEvolutivoItem {
  mes: string;
  label: string;
  nombre: string;
  totalOpex: number;
  hasData: boolean;
  index: number;
}

export interface CraneTop5Item {
  cuenta_aux: string;
  descripcion: string;
  shortDesc: string;
  usd: number;
  pctOfTotal: number;
}

export interface CraneRow {
  cuenta_aux: string;
  descripcion: string;
  shortDesc: string;
  shortLabel: string;
  meses: Record<string, number>;
  capexMeses?: Record<string, number>;
  isCapex: boolean;
  capexUsdMes?: number;
  brutoUsdMes?: number;
  currUsd: number;
  prevUsd: number;
  diff: number;
  pct: number | null;
  hh: number;
  mdo: number;
}

export interface ManttoGruasConciliacion {
  brutoMes: number;
  capexMes: number;
  netoMes: number;
  brutoAcum: number;
  capexAcum: number;
  netoAcum: number;
  equiposCapexMes: {
    cuenta_aux: string;
    shortDesc: string;
    descripcion: string;
    capexUsd: number;
  }[];
}

export interface ManttoGruasData {
  ano: number;
  selectedMes: string;
  selectedMesNombre: string;
  prevMes: string | null;
  prevMesNombre: string | null;
  conciliacion?: ManttoGruasConciliacion;
  kpis: ManttoGruasKPIs;
  evolutivo: CraneEvolutivoItem[];
  top5Gasto: CraneTop5Item[];
  gruasVariacion: CraneRow[];
  todasLasGruas: CraneRow[];
}

interface ManttoGruasModuleProps {
  data: ManttoGruasData | null;
  loading: boolean;
  selectedAno: string;
  selectedMes: string;
  onChangeAno: (ano: string) => void;
  onChangeMes: (mes: string) => void;
  onRefresh: () => void;
  onDrillDown?: (opts: { cta?: string; mes?: string; tipoEquipo?: string }) => void;
  onNavigateToActivos?: () => void;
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

// Formato ejecutivo de moneda estilo lámina ejecutiva ($10.168 / $366.419)
const fmtSlideMiles = (val: number | null | undefined, prefix = '$') => {
  const n = Math.round(Number(val || 0));
  if (n === 0) return '-';
  // Formato punto como separador de miles: 10.168
  const s = formatLocaleVE(n);
  return prefix ? `${prefix}${s}` : s;
};

const fmtUsdExact = (val: number | null | undefined, decimals = 0) => {
  const n = Number(val || 0);
  return `$${formatLocaleVE(n, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}`;
};

export default function ManttoGruasModule({
  data,
  loading,
  selectedAno,
  selectedMes,
  onChangeAno,
  onChangeMes,
  onRefresh,
  onDrillDown,
  onNavigateToActivos,
}: ManttoGruasModuleProps) {
  const [tablaModo, setTablaModo] = useState<'variacion' | 'todas'>('variacion');
  const [filtroTexto, setFiltroTexto] = useState('');
  const [hoveredEvoIdx, setHoveredEvoIdx] = useState<number | null>(null);

  const selectedMesIdx = useMemo(() => {
    const idx = MONTH_META.findIndex((m) => m.key === (data?.selectedMes || selectedMes));
    return idx >= 0 ? idx : 9;
  }, [data?.selectedMes, selectedMes]);

  const visibleMonths = useMemo(() => MONTH_META.slice(0, selectedMesIdx + 1), [selectedMesIdx]);

  const visibleEvo = useMemo(() => {
    if (!data?.evolutivo) return [];
    return data.evolutivo.slice(0, selectedMesIdx + 1);
  }, [data?.evolutivo, selectedMesIdx]);

  // Lista activa de grúas según modo y búsqueda
  const listaGruas = useMemo(() => {
    if (!data) return [];
    const base = tablaModo === 'variacion' ? data.gruasVariacion : data.todasLasGruas;
    const q = filtroTexto.trim().toLowerCase();
    if (!q) return base;
    return base.filter(
      (c) =>
        c.cuenta_aux.toLowerCase().includes(q) ||
        c.descripcion.toLowerCase().includes(q) ||
        c.shortDesc.toLowerCase().includes(q)
    );
  }, [data, tablaModo, filtroTexto]);

  // SVG Geometry para Evolutivo Mantto Grúas
  const evoSvg = useMemo(() => {
    const w = 560;
    const h = 220;
    const padL = 35;
    const padR = 35;
    const padT = 35;
    const padB = 40;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;

    if (!visibleEvo || visibleEvo.length === 0) {
      return { w, h, padT, padB, padL, plotW, plotH, pts: [], pathLine: '', maxY: 100 };
    }

    const maxVal = Math.max(...visibleEvo.map((e) => e.totalOpex), 1000);
    const maxY = Math.ceil(maxVal * 1.15);

    const stepX = visibleEvo.length > 1 ? plotW / (visibleEvo.length - 1) : plotW / 2;
    const pts = visibleEvo.map((e, idx) => {
      const x = padL + (visibleEvo.length === 1 ? plotW / 2 : idx * stepX);
      const ratio = Math.max(0, Math.min(1, e.totalOpex / maxY));
      const y = padT + plotH - ratio * plotH;
      return { x, y, item: e, idx };
    });

    const pathLine = buildSmoothPath(
      pts.map((p) => ({ x: p.x, y: p.y })),
      padT - 10,
      padT + plotH + 5
    );

    return { w, h, padT, padB, padL, plotW, plotH, pts, pathLine, maxY };
  }, [visibleEvo]);

  // Exportar detalle de grúas a Excel
  const handleExportExcel = () => {
    if (!data) return;
    const wb = XLSX.utils.book_new();

    const rows = (data.todasLasGruas || []).map((g) => {
      const obj: Record<string, string | number> = {
        'Cta Auxiliar': g.cuenta_aux,
        'Proyecto / Grúa': g.descripcion,
      };
      for (const m of MONTH_META) {
        obj[m.label] = g.meses[m.key] ?? 0;
      }
      obj[`Total ${data.selectedMesNombre} ${data.ano}`] = g.currUsd;
      obj[`Mes Anterior (${data.prevMesNombre || 'Prev'})`] = g.prevUsd;
      obj['Variación $'] = g.diff;
      obj['Variación %'] = g.pct != null ? `${g.pct.toFixed(1)}%` : 'N/A';
      obj['HH MOD Mes'] = g.hh;
      obj['Costo MOD Mes'] = g.mdo;
      return obj;
    });

    const ws = XLSX.utils.json_to_sheet(rows);
    XLSX.utils.book_append_sheet(wb, ws, 'Mantto Grúas');
    XLSX.writeFile(wb, `Control_Gruas_${data.selectedMesNombre}_${data.ano}.xlsx`);
  };

  const kpis = data?.kpis;
  const kpiMes = kpis?.totalMes;
  const kpiAcum = kpis?.totalAcumulado;
  const kpiMayor = kpis?.gruaMayorGasto;
  const kpiHh = kpis?.horasHombre;
  const kpiMod = kpis?.costoMod;

  return (
    <div className="space-y-6 animate-fadeIn pb-12">
      {/* 1. HEADER CORPORATIVO TIMACA */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-xs flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="p-2.5 rounded-xl bg-[#0b2545] text-white shadow-xs">
              <Truck className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg sm:text-xl font-black tracking-tight text-[#0b2545] uppercase">
                  CONTROL Y MANTTO DE GRÚAS (26 ACTIVAS)
                </h2>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wide bg-blue-100 text-blue-900 border border-blue-200">
                  {data?.selectedMesNombre || selectedMes} {data?.ano || selectedAno}
                </span>
              </div>
              <p className="text-xs text-slate-500">
                Flota Móvil Pesada TIMACA • Costos OPEX, Horas Trabajadas y Mano de Obra Directa (MOD)
              </p>
            </div>
          </div>
        </div>

        {/* Controles Año / Mes / Acciones */}
        <div className="flex flex-wrap items-center gap-2.5">
          {onNavigateToActivos && (
            <button
              type="button"
              onClick={onNavigateToActivos}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 transition-all cursor-pointer"
              title="Volver al módulo general de Mantto Activos Productivos"
            >
              <span>← Mantto Activos</span>
            </button>
          )}

          <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200">
            {['2026', '2025', '2024'].map((a) => (
              <button
                key={a}
                type="button"
                onClick={() => onChangeAno(a)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  selectedAno === a
                    ? 'bg-[#0b2545] text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-white'
                }`}
              >
                {a}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5 bg-slate-100 px-3 py-1.5 rounded-xl border border-slate-200">
            <Calendar className="w-3.5 h-3.5 text-[#0b2545]" />
            <select
              value={data?.selectedMes || selectedMes}
              onChange={(e) => onChangeMes(e.target.value)}
              className="bg-transparent text-xs font-bold text-slate-800 focus:outline-none cursor-pointer"
            >
              {MONTH_META.map((m) => (
                <option key={m.key} value={m.key}>
                  {m.nombre}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 transition-all cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Actualizar
          </button>

          <button
            type="button"
            onClick={handleExportExcel}
            disabled={!data}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs transition-all cursor-pointer disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            Descargar XLSX
          </button>
        </div>
      </div>

      {/* 2. FILA DE 6 KPI CARDS (REPLICANDO EXACTAMENTE LA LÁMINA EJECUTIVA + HH Y MOD) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3.5">
        {/* Card 1: TOTAL [MES] */}
        <div className="bg-white border-2 border-[#0b2545] rounded-xl overflow-hidden shadow-xs flex flex-col justify-between">
          <div className="bg-[#0b2545] py-2 px-3 text-center">
            <span className="text-[11px] font-black uppercase tracking-wider text-white">
              TOTAL {data?.selectedMesNombre || selectedMes}
            </span>
          </div>
          <div className="p-4 text-center flex-1 flex flex-col justify-center">
            <div className="text-3xl font-black text-slate-900 tracking-tight">
              {fmtSlideMiles(kpiMes?.valor)}
            </div>
            <div className="mt-1.5 text-xs font-semibold flex items-center justify-center gap-1">
              {data?.prevMesNombre && kpiMes ? (
                <span
                  className={`inline-flex items-center gap-0.5 ${
                    (kpiMes.diff ?? 0) > 0
                      ? 'text-emerald-700'
                      : (kpiMes.diff ?? 0) < 0
                      ? 'text-rose-700'
                      : 'text-slate-500'
                  }`}
                >
                  {(kpiMes.diff ?? 0) > 0 ? '▲' : (kpiMes.diff ?? 0) < 0 ? '▼' : '•'}{' '}
                  {kpiMes.pct != null ? `${Math.abs(kpiMes.pct).toFixed(0)}%` : 'N/A'} vs {data.prevMesNombre} (
                  {fmtSlideMiles(kpiMes.prevValor)})
                </span>
              ) : (
                <span className="text-slate-400 text-[11px]">Línea base</span>
              )}
            </div>
          </div>
        </div>

        {/* Card 2: TOTAL ACUMULADO [AÑO] */}
        <div className="bg-white border-2 border-[#0b2545] rounded-xl overflow-hidden shadow-xs flex flex-col justify-between">
          <div className="bg-[#0b2545] py-2 px-3 text-center">
            <span className="text-[11px] font-black uppercase tracking-wider text-white">
              TOTAL ACUMULADO {data?.ano || selectedAno}
            </span>
          </div>
          <div className="p-4 text-center flex-1 flex flex-col justify-center">
            <div className="text-3xl font-black text-slate-900 tracking-tight">
              {fmtSlideMiles(kpiAcum?.valor)}
            </div>
            <div className="mt-1.5 text-[11px] font-medium text-slate-500">
              {kpiAcum?.desdeMesNombre || 'Enero'} - {kpiAcum?.hastaMesNombre || data?.selectedMesNombre}{' '}
              {data?.ano || selectedAno}
            </div>
          </div>
        </div>

        {/* Card 3: GRÚA DE MAYOR GASTO - [MES] */}
        <div className="bg-white border-2 border-[#0b2545] rounded-xl overflow-hidden shadow-xs flex flex-col justify-between">
          <div className="bg-[#0b2545] py-2 px-3 text-center">
            <span className="text-[11px] font-black uppercase tracking-wider text-white">
              GRÚA DE MAYOR GASTO - {data?.selectedMesNombre?.slice(0, 3)?.toUpperCase() || 'OCT'}
            </span>
          </div>
          <div className="p-4 text-center flex-1 flex flex-col justify-center">
            <div className="text-3xl font-black text-slate-900 tracking-tight">
              {kpiMayor?.cuenta_aux || 'N/A'}
            </div>
            <div className="mt-1 text-xs font-bold text-[#0b2545]">
              {kpiMayor ? fmtSlideMiles(kpiMayor.usd ?? (kpiMayor as any).currUsd) : '$0'}
            </div>
            <div className="mt-1.5 text-xs font-semibold text-slate-600 leading-snug px-1" title={kpiMayor?.descripcion}>
              {kpiMayor?.descripcion || kpiMayor?.shortDesc || 'Sin gasto'}
            </div>
          </div>
        </div>

        {/* Card 4: GRÚAS ACTIVAS (26 GRÚAS - INMÓVIL COMO SOLICITADO) */}
        <div className="bg-white border-2 border-[#0b2545] rounded-xl overflow-hidden shadow-xs flex flex-col justify-between">
          <div className="bg-[#0b2545] py-2 px-3 text-center">
            <span className="text-[11px] font-black uppercase tracking-wider text-white">
              GRÚAS ACTIVAS
            </span>
          </div>
          <div className="p-4 text-center flex-1 flex flex-col justify-center">
            <div className="text-3xl font-black text-slate-900 tracking-tight">
              26 GRÚAS
            </div>
            <div className="mt-1.5 text-[11px] font-semibold text-slate-500">
              Flota Móvil TIMACA (Inmóvil)
            </div>
          </div>
        </div>

        {/* Card 5: HORAS TRABAJADAS (HH) - SOLICITADO POR LA USUARIA */}
        <div className="bg-white border-2 border-[#0b2545] rounded-xl overflow-hidden shadow-xs flex flex-col justify-between">
          <div className="bg-[#0b2545] py-2 px-3 text-center flex items-center justify-center gap-1">
            <Clock className="w-3.5 h-3.5 text-blue-200" />
            <span className="text-[11px] font-black uppercase tracking-wider text-white">
              HORAS TRABAJADAS (HH)
            </span>
          </div>
          <div className="p-4 text-center flex-1 flex flex-col justify-center">
            <div className="text-3xl font-black text-slate-900 tracking-tight">
              {formatLocaleVE(Number(kpiHh?.valor || 0), { maximumFractionDigits: 0 })}{' '}
              <span className="text-base font-bold text-slate-500">Hrs</span>
            </div>
            <div className="mt-1.5 text-xs font-semibold flex items-center justify-center gap-1">
              {data?.prevMesNombre && kpiHh ? (
                <span
                  className={`inline-flex items-center gap-0.5 ${
                    (kpiHh.diff ?? 0) > 0
                      ? 'text-emerald-700'
                      : (kpiHh.diff ?? 0) < 0
                      ? 'text-rose-700'
                      : 'text-slate-500'
                  }`}
                >
                  {(kpiHh.diff ?? 0) > 0 ? '▲' : (kpiHh.diff ?? 0) < 0 ? '▼' : '•'}{' '}
                  {kpiHh.pct != null ? `${Math.abs(kpiHh.pct).toFixed(0)}%` : 'N/A'} vs {data.prevMesNombre} (
                  {formatLocaleVE(Number(kpiHh.prevValor || 0), { maximumFractionDigits: 0 })} Hrs)
                </span>
              ) : (
                <span className="text-slate-400 text-[11px]">
                  Acum: {formatLocaleVE(Number(kpiHh?.acumulado || 0), { maximumFractionDigits: 0 })} Hrs
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Card 6: COSTO TOTAL MOD GRÚAS - SOLICITADO POR LA USUARIA */}
        <div className="bg-white border-2 border-[#0b2545] rounded-xl overflow-hidden shadow-xs flex flex-col justify-between">
          <div className="bg-[#0b2545] py-2 px-3 text-center flex items-center justify-center gap-1">
            <DollarSign className="w-3.5 h-3.5 text-blue-200" />
            <span className="text-[11px] font-black uppercase tracking-wider text-white">
              COSTO TOTAL MOD GRÚAS
            </span>
          </div>
          <div className="p-4 text-center flex-1 flex flex-col justify-center">
            <div className="text-3xl font-black text-slate-900 tracking-tight">
              {fmtSlideMiles(kpiMod?.valor)}
            </div>
            <div className="mt-1.5 text-xs font-semibold flex items-center justify-center gap-1">
              {data?.prevMesNombre && kpiMod ? (
                <span
                  className={`inline-flex items-center gap-0.5 ${
                    (kpiMod.diff ?? 0) > 0
                      ? 'text-emerald-700'
                      : (kpiMod.diff ?? 0) < 0
                      ? 'text-rose-700'
                      : 'text-slate-500'
                  }`}
                >
                  {(kpiMod.diff ?? 0) > 0 ? '▲' : (kpiMod.diff ?? 0) < 0 ? '▼' : '•'}{' '}
                  {kpiMod.pct != null ? `${Math.abs(kpiMod.pct).toFixed(0)}%` : 'N/A'} vs {data.prevMesNombre} (
                  {fmtSlideMiles(kpiMod.prevValor)})
                </span>
              ) : (
                <span className="text-slate-400 text-[11px]">
                  Acum: {fmtSlideMiles(kpiMod?.acumulado)}
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* CONCILIACIÓN GRÚAS: SIN RECLASIFICACIÓN (REAL) VS CON RECLASIFICACIÓN CAPEX */}
      {data?.conciliacion && (
        <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 shadow-2xs space-y-3">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-[#0b2545] text-white shrink-0">
                <ArrowRightLeft className="w-4 h-4" />
              </div>
              <div>
                <div className="text-xs font-black uppercase tracking-wide text-[#0b2545]">
                  Conciliación Grúas · {data.selectedMesNombre} {data.ano}: Sin Reclasificación vs. Con Reclasificación
                </div>
                <div className="text-[11px] text-slate-500">
                  Muestra el gasto real completo en las 26 grúas antes y después de pasar grúas a CAPEX
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 flex-1 max-w-3xl">
              <div className="bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-2">
                <div>
                  <div className="text-[10px] font-bold uppercase text-slate-500">Total Real (Sin Reclasif.)</div>
                  <div className="text-base font-black text-slate-900">{fmtUsdExact(data.conciliacion.brutoMes, 2)}</div>
                </div>
                <div className="text-[10px] text-slate-400 text-right">
                  Acum.<br />{fmtUsdExact(data.conciliacion.brutoAcum, 0)}
                </div>
              </div>

              <div className="bg-cyan-50/80 border border-cyan-200 rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-2">
                <div>
                  <div className="text-[10px] font-bold uppercase text-cyan-800">(-) Reclasif. a CAPEX</div>
                  <div className="text-base font-black text-cyan-900">-{fmtUsdExact(data.conciliacion.capexMes, 2)}</div>
                </div>
                <div className="text-[10px] text-cyan-700 text-right font-semibold">
                  {data.conciliacion.equiposCapexMes.length} grúa(s)<br />Acum: {fmtUsdExact(data.conciliacion.capexAcum, 0)}
                </div>
              </div>

              <div className="bg-[#0b2545]/5 border border-[#0b2545]/25 rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-2">
                <div>
                  <div className="text-[10px] font-bold uppercase text-[#0b2545]">(=) OPEX Neto (Con Reclasif.)</div>
                  <div className="text-base font-black text-[#0b2545]">{fmtUsdExact(data.conciliacion.netoMes, 2)}</div>
                </div>
                <div className="text-[10px] text-slate-500 text-right font-semibold">
                  Acum.<br />{fmtUsdExact(data.conciliacion.netoAcum, 0)}
                </div>
              </div>
            </div>
          </div>

          {data.conciliacion.equiposCapexMes.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200/80">
              <span className="text-[11px] font-bold text-slate-600">
                Desglose CAPEX en {data.selectedMesNombre}:
              </span>
              {data.conciliacion.equiposCapexMes.map((eq) => (
                <button
                  key={eq.cuenta_aux}
                  type="button"
                  onClick={() => onDrillDown?.({ cta: eq.cuenta_aux, tipoEquipo: 'Gruas' })}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-cyan-200 hover:border-cyan-400 text-[11px] font-semibold text-slate-800 shadow-2xs cursor-pointer transition-colors"
                  title={`${eq.descripcion} • Clic para ver movimientos`}
                >
                  <span className="font-mono font-bold text-[#0b2545]">{eq.cuenta_aux}</span>
                  <span className="font-black text-cyan-800">{fmtUsdExact(eq.capexUsd, 2)}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 3. FILA DE 2 GRÁFICAS: EVOLUTIVO + TOP 5 GRÚAS (IDÉNTICO A LA LÁMINA) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Gráfica Izquierda: EVOLUTIVO MANTTO GRÚAS */}
        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs flex flex-col">
          <div className="text-center mb-3">
            <h3 className="text-sm font-black uppercase tracking-wider text-slate-900">
              EVOLUTIVO MANTTO GRÚAS
            </h3>
            <span className="text-[11px] font-semibold text-slate-400">
              Cifras mensuales en miles (USD)
            </span>
          </div>

          <div className="flex-1 flex items-center justify-center">
            <div className="w-full max-w-[560px]">
              <svg
                viewBox={`0 0 ${evoSvg.w} ${evoSvg.h}`}
                className="w-full h-auto overflow-visible"
              >
                <defs>
                  <linearGradient id="gruasEvoGlow" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#3b82f6" stopOpacity="0.25" />
                    <stop offset="100%" stopColor="#3b82f6" stopOpacity="0.0" />
                  </linearGradient>
                </defs>

                {/* Línea horizontal base sutil */}
                <line
                  x1={evoSvg.padL}
                  y1={evoSvg.padT + evoSvg.plotH}
                  x2={evoSvg.w - evoSvg.padL}
                  y2={evoSvg.padT + evoSvg.plotH}
                  stroke="#e2e8f0"
                  strokeWidth="1.5"
                />

                {/* Curva suave de evolutivo */}
                {evoSvg.pathLine && (
                  <path
                    d={evoSvg.pathLine}
                    fill="none"
                    stroke="#2563eb"
                    strokeWidth="3"
                    strokeLinecap="round"
                  />
                )}

                {/* Puntos y etiquetas de valores sobre los puntos */}
                {evoSvg.pts.map((p) => {
                  const isHovered = hoveredEvoIdx === p.idx;
                  const isSelectedMonth = p.item.mes === (data?.selectedMes || selectedMes);
                  const displayValue = fmtSlideMiles(p.item.totalOpex, '');

                  return (
                    <g key={p.item.mes}>
                      {/* Cifra flotante sobre el punto */}
                      <text
                        x={p.x}
                        y={p.y - 12}
                        textAnchor="middle"
                        fontSize={isSelectedMonth ? '11' : '10'}
                        fontWeight={isSelectedMonth ? '800' : '700'}
                        fill={isSelectedMonth ? '#0b2545' : '#334155'}
                      >
                        {displayValue}
                      </text>

                      {/* Círculo indicador exactamente en el vértice de la curva */}
                      <circle
                        cx={p.x}
                        cy={p.y}
                        r={isSelectedMonth ? 5 : isHovered ? 4.5 : 3.5}
                        fill={isSelectedMonth ? '#0b2545' : '#2563eb'}
                        stroke="#ffffff"
                        strokeWidth={isSelectedMonth ? 2 : 1.5}
                        className="transition-all cursor-pointer"
                        onMouseEnter={() => setHoveredEvoIdx(p.idx)}
                        onMouseLeave={() => setHoveredEvoIdx(null)}
                        onClick={() => onChangeMes(p.item.mes)}
                      />

                      {/* Etiqueta del mes debajo */}
                      <text
                        x={p.x}
                        y={evoSvg.h - 12}
                        textAnchor="middle"
                        fontSize="10"
                        fontWeight={isSelectedMonth ? '800' : '600'}
                        fill={isSelectedMonth ? '#0b2545' : '#64748b'}
                      >
                        {p.item.label}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
          </div>
        </div>

        {/* Gráfica Derecha: TOP 5 GRÚAS CON MAYOR GASTO */}
        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs flex flex-col justify-between">
          <div className="text-center mb-4">
            <h3 className="text-sm font-black uppercase tracking-wider text-slate-900">
              TOP 5 GRÚAS CON MAYOR GASTO
            </h3>
            <span className="text-[11px] font-semibold text-slate-400">
              Desglose {data?.selectedMesNombre || selectedMes} {data?.ano || selectedAno}
            </span>
          </div>

          <div className="flex-1 flex flex-col justify-center space-y-3.5 pr-2">
            {(data?.top5Gasto || []).map((item) => {
              const maxVal = Math.max(...(data?.top5Gasto || []).map((x) => x.usd), 1);
              const barWidthPct = Math.max(8, Math.min(100, (item.usd / maxVal) * 100));
              const isOtras = item.cuenta_aux === 'OTRAS';
              const displayVal = fmtSlideMiles(item.usd, '');

              return (
                <div key={item.cuenta_aux} className="flex items-center gap-3">
                  {/* Etiqueta de la grúa (truncada como en el slide) */}
                  <div
                    className="w-48 sm:w-56 text-right text-xs font-semibold text-slate-700 truncate shrink-0"
                    title={item.descripcion}
                  >
                    {item.shortDesc || item.descripcion}
                  </div>

                  {/* Barra horizontal azul corporativa TIMACA */}
                  <div className="flex-1 flex items-center gap-2.5">
                    <div className="flex-1 h-5 bg-slate-100 rounded-r-md overflow-hidden flex items-center">
                      <div
                        className={`h-full rounded-r-md transition-all duration-500 ${
                          isOtras ? 'bg-[#4b729f]' : 'bg-[#3b82f6]'
                        }`}
                        style={{ width: `${barWidthPct}%` }}
                      />
                    </div>
                    {/* Monto al final de la barra */}
                    <span className="text-xs font-black text-slate-900 w-12 text-left shrink-0">
                      {displayVal}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* 4. TABLA: DETALLE GRÚAS CON MAYOR VARIACIÓN (O TODAS LAS 26) */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
        {/* Barra superior de la tabla */}
        <div className="p-4 sm:p-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50/50">
          <div>
            <h3 className="text-sm font-black uppercase tracking-wider text-slate-900">
              {tablaModo === 'variacion'
                ? `Detalle Grúas con mayor variación – ${data?.selectedMesNombre || selectedMes} ${data?.ano || selectedAno}`
                : `Flota Completa de Grúas (26 Activas) – ${data?.ano || selectedAno}`}
            </h3>
            <p className="text-xs text-slate-500">
              {tablaModo === 'variacion'
                ? 'Principales grúas con fluctuación respecto al mes anterior o reclasificadas a CAPEX'
                : 'Inventario de 26 cuentas auxiliares EEI-C-GR con histórico mes a mes'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Switch Toggle */}
            <div className="flex items-center gap-1 bg-slate-200/70 p-1 rounded-xl">
              <button
                type="button"
                onClick={() => setTablaModo('variacion')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  tablaModo === 'variacion'
                    ? 'bg-[#0b2545] text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Mayor Variación (Top 7)
              </button>
              <button
                type="button"
                onClick={() => setTablaModo('todas')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  tablaModo === 'todas'
                    ? 'bg-[#0b2545] text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Todas las Grúas (26)
              </button>
            </div>

            {/* Buscador */}
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Buscar grúa o cta..."
                value={filtroTexto}
                onChange={(e) => setFiltroTexto(e.target.value)}
                className="pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-1 focus:ring-[#0b2545]"
              />
            </div>
          </div>
        </div>

        {/* Tabla responsive con cabecera azul marino profundo (#0b2545) idéntico a la lámina */}
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left border-collapse">
            <thead>
              <tr className="bg-[#0b2545] text-white font-extrabold uppercase tracking-wider text-[11px]">
                <th className="py-2.5 px-3 whitespace-nowrap sticky left-0 bg-[#0b2545] z-10 border-r border-blue-900/60">
                  Cta Auxiliar
                </th>
                <th className="py-2.5 px-3 min-w-[280px] border-r border-blue-900/60">
                  Proyecto / Equipo
                </th>
                {visibleMonths.map((m) => (
                  <th
                    key={m.key}
                    className={`py-2.5 px-2 text-right border-r border-blue-900/60 ${
                      m.key === (data?.selectedMes || selectedMes) ? 'bg-[#153a70]' : ''
                    }`}
                  >
                    {m.label}
                  </th>
                ))}
                <th className="py-2.5 px-3 text-center border-r border-blue-900/60">
                  Variación
                </th>
                <th className="py-2.5 px-3 text-center min-w-[90px] border-r border-blue-900/60">
                  Tendencia
                </th>
                <th className="py-2.5 px-2.5 text-right border-r border-blue-900/60">
                  HH MOD
                </th>
                <th className="py-2.5 px-2.5 text-right">
                  Costo MOD
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 bg-white font-medium text-slate-800">
              {listaGruas.length === 0 ? (
                <tr>
                  <td colSpan={visibleMonths.length + 6} className="py-8 text-center text-slate-400 font-bold">
                    No se encontraron grúas con el filtro aplicado
                  </td>
                </tr>
              ) : (
                listaGruas.map((crane, idx) => {
                  const isCurrentSelected = crane.isCapex;
                  const maxMonthVal = Math.max(...visibleMonths.map((m) => crane.meses[m.key] || 0), 1);

                  return (
                    <tr
                      key={crane.cuenta_aux}
                      className={`hover:bg-blue-50/50 transition-colors ${
                        idx % 2 === 1 ? 'bg-slate-50/40' : 'bg-white'
                      }`}
                    >
                      {/* Cta Auxiliar */}
                      <td className="py-2 px-3 font-mono font-black text-slate-900 whitespace-nowrap sticky left-0 bg-inherit z-10 border-r border-slate-200">
                        <button
                          type="button"
                          onClick={() => onDrillDown?.({ cta: crane.cuenta_aux, tipoEquipo: 'Gruas' })}
                          className="hover:text-blue-700 hover:underline cursor-pointer flex items-center gap-1"
                          title="Filtrar movimientos en Data Unificada"
                        >
                          <span>{crane.cuenta_aux}</span>
                        </button>
                      </td>

                      {/* Proyecto / Modelo sin cortar */}
                      <td className="py-2.5 px-3 border-r border-slate-200 text-slate-800 font-semibold">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="leading-snug">{crane.descripcion}</span>
                          {crane.isCapex && (
                            <span
                              className="px-1.5 py-0.2 rounded text-[10px] font-black uppercase bg-cyan-100 text-cyan-800 border border-cyan-200 shrink-0"
                              title={`Reclasificada a CAPEX en ${data?.selectedMesNombre}: ${fmtUsdExact(crane.capexUsdMes || 0, 2)}`}
                            >
                              CAPEX{(crane.capexUsdMes || 0) > 0 ? ` (${fmtSlideMiles(crane.capexUsdMes)})` : ''}
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Columnas de Meses (Ene..Oct..) */}
                      {visibleMonths.map((m) => {
                        const val = crane.meses[m.key] || 0;
                        const capexVal = crane.capexMeses?.[m.key] || 0;
                        const isCurrentMonth = m.key === (data?.selectedMes || selectedMes);

                        return (
                          <td
                            key={m.key}
                            className={`py-2 px-2 text-right tabular-nums border-r border-slate-200 ${
                              isCurrentMonth ? 'bg-blue-50/70 font-black text-[#0b2545]' : 'text-slate-700'
                            }`}
                          >
                            {val > 0 ? (
                              fmtSlideMiles(val, '')
                            ) : capexVal > 0 ? (
                              <span
                                className="inline-block px-1.5 py-0.2 rounded text-[10px] font-bold bg-cyan-50 text-cyan-800 border border-cyan-200"
                                title={`Reclasificado a CAPEX: ${fmtUsdExact(capexVal, 2)}`}
                              >
                                {fmtSlideMiles(capexVal, '')} CAPEX
                              </span>
                            ) : (
                              '-'
                            )}
                          </td>
                        );
                      })}

                      {/* Columna Variación */}
                      <td className="py-2 px-3 text-center border-r border-slate-200 whitespace-nowrap">
                        {crane.pct != null ? (
                          <span
                            className={`inline-flex items-center gap-0.5 font-black text-[11px] ${
                              crane.pct > 0
                                ? 'text-slate-900'
                                : crane.pct < 0
                                ? 'text-slate-900'
                                : 'text-slate-400'
                            }`}
                          >
                            {crane.pct > 0 ? '▲' : crane.pct < 0 ? '▼' : '•'}{' '}
                            {Math.abs(crane.pct).toFixed(0)}%
                          </span>
                        ) : crane.currUsd > 0 && crane.prevUsd === 0 ? (
                          <span className="text-[11px] font-bold text-blue-700">Nuevo</span>
                        ) : (
                          <span className="text-slate-400">-</span>
                        )}
                      </td>

                      {/* Tendencia (Mini Sparkline en barras con la columna activa destacada) */}
                      <td className="py-2 px-3 text-center border-r border-slate-200">
                        <div className="inline-flex items-end gap-1 h-5 w-20">
                          {visibleMonths.map((m) => {
                            const val = (crane.meses[m.key] || 0) + (crane.capexMeses?.[m.key] || 0);
                            const maxBruto = Math.max(
                              ...visibleMonths.map((vm) => (crane.meses[vm.key] || 0) + (crane.capexMeses?.[vm.key] || 0)),
                              1
                            );
                            const hPct = Math.max(15, Math.min(100, (val / maxBruto) * 100));
                            const isCurrent = m.key === (data?.selectedMes || selectedMes);

                            return (
                              <div
                                key={m.key}
                                className={`flex-1 rounded-t-xs transition-all ${
                                  val === 0
                                    ? 'bg-slate-200 h-1'
                                    : isCurrent
                                    ? 'bg-red-500' // Destacado rojo como en el slide
                                    : 'bg-[#4b729f]' // Azul pizarra
                                }`}
                                style={{ height: val > 0 ? `${hPct}%` : '4px' }}
                                title={`${m.label}: ${fmtSlideMiles(val)}`}
                              />
                            );
                          })}
                        </div>
                      </td>

                      {/* HH MOD */}
                      <td className="py-2 px-2.5 text-right tabular-nums border-r border-slate-200 text-slate-600">
                        {crane.hh > 0 ? `${crane.hh.toFixed(1)}h` : '-'}
                      </td>

                      {/* Costo MOD */}
                      <td className="py-2 px-2.5 text-right tabular-nums font-bold text-slate-800">
                        {crane.mdo > 0 ? fmtSlideMiles(crane.mdo) : '-'}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
