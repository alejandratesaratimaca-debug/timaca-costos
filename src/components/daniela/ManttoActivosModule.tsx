import { formatLocaleVE } from '../../utils/formato';
import React, { useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import { buildSmoothPath } from './ResumenEjecutivo';
import TopVocesParetoTable, {
  ParetoSectionCutoffs,
  ParetoVocesMatrix,
  buildParetoExcelSheetRows,
} from './TopVocesParetoTable';
import {
  Calendar,
  Download,
  RefreshCw,
  Search,
  ArrowRightLeft,
  ExternalLink,
  Truck,
  Wrench,
  ChevronRight,
  ChevronDown,
  BarChart3,
  Layers,
} from 'lucide-react';

export interface ManttoKpiMetric {
  valor: number;
  prevValor: number;
  diff: number;
  pct: number | null;
}

export interface ManttoMayorVariacion {
  categoria: string;
  currUsd: number;
  prevUsd: number;
  diff: number;
  pct: number | null;
  topImpactoUsd?: {
    categoria: string;
    currUsd: number;
    prevUsd: number;
    diff: number;
    pct: number | null;
  } | null;
}

export interface ManttoEvolutivoItem {
  mes: string;
  label: string;
  nombre: string;
  totalOpex: number;
  gruasOpex: number;
  otrosEquiposOpex: number;
  descontadoCapex: number;
  hasData: boolean;
  hasMdo: boolean;
  index: number;
}

export interface ManttoEquipoMetric {
  cuenta_aux: string;
  descripcion: string;
  shortDesc: string;
  shortLabel: string;
  tipo_equipo: string;
  currUsd: number;
  prevUsd: number;
  diff: number;
  pct: number | null;
}

export interface ManttoEquipoDetalle {
  cuenta_aux: string;
  descripcion: string;
  shortDesc: string;
  shortLabel: string;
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
}

export interface ManttoCategoriaRow {
  categoria: string;
  anioAnterior: number;
  meses: Record<string, number>;
  capexMeses: Record<string, number>;
  currUsd: number;
  prevUsd: number;
  diff: number;
  pct: number | null;
  acumHastaMes: number;
  totalAnoCompleto: number;
  descontadoMes: number;
  descontadoAcum: number;
  equiposMes: ManttoEquipoDetalle[];
}

export interface ManttoActivosData {
  ano: number;
  prevAno: number;
  selectedMes: string;
  selectedMesNombre: string;
  prevMes: string | null;
  prevMesNombre: string | null;
  incluyeHorasHombre: boolean;
  conciliacion?: {
    brutoMes: number;
    capexMes: number;
    netoMes: number;
    brutoAcum: number;
    capexAcum: number;
    netoAcum: number;
  };
  kpis: {
    totalMes: ManttoKpiMetric;
    acumuladoAnual: {
      valor: number;
      desdeMesNombre: string;
      hastaMesNombre: string;
      totalAnoAnterior: number;
    };
    mayorVariacion: ManttoMayorVariacion | null;
    horasHombreMod?: {
      valor: number;
      prevValor: number;
      acumulado: number;
      diff: number;
      pct: number | null;
    };
    costoTotalMod?: {
      valor: number;
      prevValor: number;
      acumulado: number;
      diff: number;
      pct: number | null;
    };
    descuentoCapexMes: {
      equiposCount: number;
      usdDescontado: number;
      equipos: Array<{
        cuenta_aux: string;
        descripcion: string;
        categoria: string;
        motivo: string;
        usd: number;
      }>;
    };
  };
  evolutivo: ManttoEvolutivoItem[];
  top10EquiposGasto: ManttoEquipoMetric[];
  top10EquiposVariacion: ManttoEquipoMetric[];
  tablaCategorias: ManttoCategoriaRow[];
  totalesMeses: Record<string, number>;
  totalesCapexDescontadoMeses: Record<string, number>;
  paretoVoces?: ParetoVocesMatrix;
}

interface ManttoActivosModuleProps {
  data: ManttoActivosData | null;
  loading: boolean;
  togglingCuenta: string | null;
  selectedAno: string;
  selectedMes: string;
  onChangeAno: (ano: string) => void;
  onChangeMes: (mes: string) => void;
  onRefresh: () => void;
  onToggleCapexFlota: (cuentaAux: string, esCapex: boolean, motivo: string) => Promise<void>;
  onDrillDown: (opts: { mes?: string; clasificacion?: string; cta?: string; tipoEquipo?: string }) => void;
  onNavigateToGruas?: () => void;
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

const fmtUsd = (val: number | null | undefined, decimals = 0) => {
  const n = Number(val || 0);
  return `$${formatLocaleVE(n, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}`;
};

const fmtCompact = (val: number) => {
  const n = Number(val || 0);
  if (Math.abs(n) >= 1000) {
    return `${(n / 1000).toFixed(1).replace(/\.0$/, '')}k`;
  }
  return `${Math.round(n)}`;
};

export default function ManttoActivosModule({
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
  onNavigateToGruas,
}: ManttoActivosModuleProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [soloConMovimientoMes, setSoloConMovimientoMes] = useState(false);
  const [expandedCategorias, setExpandedCategorias] = useState<Record<string, boolean>>({});
  const [topChartMode, setTopChartMode] = useState<'gasto' | 'variacion'>('gasto');
  const [hoveredEvoIdx, setHoveredEvoIdx] = useState<number | null>(null);
  const [hoveredDualIdx, setHoveredDualIdx] = useState<number | null>(null);
  const [showCapexDescontadosModal, setShowCapexDescontadosModal] = useState(false);
  const [manttoParetoPct, setManttoParetoPct] = useState<ParetoSectionCutoffs>({ materiales: 90, servicios: 90 });

  const selectedMesIdx = useMemo(() => {
    const idx = MONTH_META.findIndex((m) => m.key === (data?.selectedMes || selectedMes));
    return idx >= 0 ? idx : 9;
  }, [data?.selectedMes, selectedMes]);

  const visibleMonths = useMemo(() => MONTH_META.slice(0, selectedMesIdx + 1), [selectedMesIdx]);

  const visibleEvo = useMemo(() => {
    if (!data?.evolutivo) return [];
    return data.evolutivo.slice(0, selectedMesIdx + 1);
  }, [data?.evolutivo, selectedMesIdx]);

  const filteredCategorias = useMemo(() => {
    if (!data?.tablaCategorias) return [];
    const q = searchTerm.trim().toLowerCase();
    return data.tablaCategorias.filter((cat) => {
      if (soloConMovimientoMes && cat.currUsd === 0 && cat.descontadoMes === 0) {
        return false;
      }
      if (!q) return true;
      if (cat.categoria.toLowerCase().includes(q)) return true;
      return cat.equiposMes.some(
        (eq) =>
          eq.cuenta_aux.toLowerCase().includes(q) ||
          eq.descripcion.toLowerCase().includes(q)
      );
    });
  }, [data?.tablaCategorias, searchTerm, soloConMovimientoMes]);

  const activeTopList = useMemo(() => {
    if (!data) return [];
    return topChartMode === 'gasto'
      ? data.top10EquiposGasto || []
      : data.top10EquiposVariacion || [];
  }, [data, topChartMode]);

  const topMaxVal = useMemo(() => {
    if (!activeTopList.length) return 1;
    if (topChartMode === 'gasto') {
      return Math.max(...activeTopList.map((e) => Math.abs(e.currUsd)), 1);
    }
    return Math.max(...activeTopList.map((e) => Math.abs(e.diff)), 1);
  }, [activeTopList, topChartMode]);

  const toggleExpand = (cat: string) => {
    setExpandedCategorias((prev) => ({ ...prev, [cat]: !prev[cat] }));
  };

  const handleExportExcel = () => {
    if (!data) return;
    const wb = XLSX.utils.book_new();

    const rowsCat = data.tablaCategorias.map((row) => {
      const obj: Record<string, string | number> = {
        'Categoría / Descripción': row.categoria,
        [`Total ${data.prevAno}`]: row.anioAnterior,
      };
      for (const m of MONTH_META) {
        obj[m.label] = row.meses[m.key] ?? 0;
      }
      obj[`Acum. Ene-${data.selectedMesNombre} ${data.ano}`] = row.acumHastaMes;
      obj[`Total ${data.ano}`] = row.totalAnoCompleto;
      obj[`(-) Descontado a CAPEX (${data.selectedMesNombre})`] = row.descontadoMes;
      obj[`(-) Descontado a CAPEX (Acum)`] = row.descontadoAcum;
      return obj;
    });

    const totalRow: Record<string, string | number> = {
      'Categoría / Descripción': 'TOTAL MANTTO ACTIVOS PRODUCTIVOS (OPEX)',
      [`Total ${data.prevAno}`]: data.kpis.acumuladoAnual.totalAnoAnterior,
    };
    for (const m of MONTH_META) {
      totalRow[m.label] = data.totalesMeses[m.key] ?? 0;
    }
    totalRow[`Acum. Ene-${data.selectedMesNombre} ${data.ano}`] = data.kpis.acumuladoAnual.valor;
    totalRow[`Total ${data.ano}`] = Object.values(data.totalesMeses).reduce((a, b) => a + b, 0);
    totalRow[`(-) Descontado a CAPEX (${data.selectedMesNombre})`] = data.kpis.descuentoCapexMes.usdDescontado;
    rowsCat.push(totalRow);

    const ws1 = XLSX.utils.json_to_sheet(rowsCat);
    XLSX.utils.book_append_sheet(wb, ws1, 'Mantto OPEX Categorías');

    const rowsTop = (data.top10EquiposGasto || []).map((eq, idx) => ({
      '#': idx + 1,
      'Cuenta Auxiliar': eq.cuenta_aux,
      'Equipo (Cta + Nombre Corto)': eq.shortLabel,
      'Categoría': eq.tipo_equipo,
      [`Gasto ${data.selectedMesNombre} (USD)`]: eq.currUsd,
      [`Gasto ${data.prevMesNombre || 'Mes Ant.'} (USD)`]: eq.prevUsd,
      'Variación (USD)': eq.diff,
      'Variación (%)': eq.pct != null ? eq.pct : '',
    }));
    const ws2 = XLSX.utils.json_to_sheet(rowsTop);
    XLSX.utils.book_append_sheet(wb, ws2, `Top 10 ${data.selectedMesNombre}`);

    if (data.kpis.descuentoCapexMes.equipos.length > 0) {
      const rowsCap = data.kpis.descuentoCapexMes.equipos.map((e) => ({
        'Cuenta Auxiliar': e.cuenta_aux,
        'Categoría Descontada': e.categoria,
        'Descripción': e.descripcion,
        'Motivo CAPEX': e.motivo,
        'Monto Descontado de OPEX (USD)': e.usd,
      }));
      const ws3 = XLSX.utils.json_to_sheet(rowsCap);
      XLSX.utils.book_append_sheet(wb, ws3, 'Descontados a CAPEX');
    }

    if (data.paretoVoces) {
      XLSX.utils.book_append_sheet(
        wb,
        XLSX.utils.json_to_sheet(buildParetoExcelSheetRows(data.paretoVoces, manttoParetoPct)),
        'Pareto Voces Flota'
      );
    }

    XLSX.writeFile(wb, `Mantto_Activos_OPEX_${data.selectedMesNombre}_${data.ano}.xlsx`);
  };

  // Coordenadas para Evolutivo Total (Chart 1)
  const evoChart = useMemo(() => {
    const w = 440;
    const h = 190;
    const padL = 26;
    const padR = 26;
    const padT = 30;
    const padB = 34;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;
    const maxV = Math.max(...visibleEvo.map((d) => d.totalOpex), 1) * 1.15;
    const pts = visibleEvo.map((d, i) => {
      const x = visibleEvo.length <= 1 ? padL + plotW / 2 : padL + (i * plotW) / (visibleEvo.length - 1);
      const y = padT + plotH - (d.totalOpex / maxV) * plotH;
      return { ...d, x, y };
    });
    const smoothPath = buildSmoothPath(pts, padT, padT + plotH);
    const areaPath =
      pts.length > 1
        ? `${smoothPath} L ${pts[pts.length - 1].x.toFixed(1)} ${(padT + plotH).toFixed(1)} L ${pts[0].x.toFixed(1)} ${(padT + plotH).toFixed(1)} Z`
        : '';
    return { w, h, padT, padB, plotH, pts, smoothPath, areaPath };
  }, [visibleEvo]);

  // Coordenadas para Evolutivo Dual: Grúas vs Otros Equipos (Chart 2)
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
      ...visibleEvo.map((d) => Math.max(d.gruasOpex, d.otrosEquiposOpex)),
      1
    ) * 1.15;
    const pts = visibleEvo.map((d, i) => {
      const x = visibleEvo.length <= 1 ? padL + plotW / 2 : padL + (i * plotW) / (visibleEvo.length - 1);
      const yGruas = padT + plotH - (d.gruasOpex / maxV) * plotH;
      const yOtros = padT + plotH - (d.otrosEquiposOpex / maxV) * plotH;
      return { ...d, x, yGruas, yOtros };
    });
    const pathGruas = buildSmoothPath(
      pts.map((p) => ({ x: p.x, y: p.yGruas })),
      padT,
      padT + plotH
    );
    const pathOtros = buildSmoothPath(
      pts.map((p) => ({ x: p.x, y: p.yOtros })),
      padT,
      padT + plotH
    );
    return { w, h, padT, plotH, pts, pathGruas, pathOtros };
  }, [visibleEvo]);

  const kpiMes = data?.kpis.totalMes;
  const kpiAcum = data?.kpis.acumuladoAnual;
  const kpiVar = data?.kpis.mayorVariacion;
  const descCapex = data?.kpis.descuentoCapexMes;
  const kpiHh = data?.kpis.horasHombreMod;
  const kpiMod = data?.kpis.costoTotalMod;

  return (
    <div className="space-y-5 animate-fadeIn">
      {/* HEADER CORPORATIVO */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-xs flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="p-2 rounded-xl bg-[#0f2952] text-white shadow-xs">
              <Truck className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg sm:text-xl font-black tracking-tight text-[#0f2952] uppercase">
                MANTTO ACTIVOS PRODUCTIVOS (OPEX) - {data?.selectedMesNombre || selectedMes} {data?.ano || selectedAno}
              </h2>
              <p className="text-xs text-slate-500">
                Desglose por categoría de flota • Descuento automático de equipos reclasificados a CAPEX
              </p>
            </div>
          </div>
        </div>

        {/* Controles Año / Mes / Acciones */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200">
            {['2026', '2025', '2024'].map((a) => (
              <button
                key={a}
                type="button"
                onClick={() => onChangeAno(a)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  selectedAno === a
                    ? 'bg-[#0f2952] text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-white'
                }`}
              >
                {a}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5 bg-slate-100 px-3 py-1.5 rounded-xl border border-slate-200">
            <Calendar className="w-3.5 h-3.5 text-[#0f2952]" />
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

          {descCapex && descCapex.equiposCount > 0 && (
            <button
              type="button"
              onClick={() => setShowCapexDescontadosModal((v) => !v)}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-cyan-50 text-cyan-800 border border-cyan-200 hover:bg-cyan-100 transition-colors cursor-pointer"
              title="Ver equipos reclasificados a CAPEX que fueron descontados de OPEX este mes"
            >
              <ArrowRightLeft className="w-3.5 h-3.5" />
              <span>
                -{fmtUsd(descCapex.usdDescontado, 0)} CAPEX ({descCapex.equiposCount} eq.)
              </span>
            </button>
          )}

          {onNavigateToGruas && (
            <button
              type="button"
              onClick={onNavigateToGruas}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-[#0f2952] hover:bg-[#1a4175] text-white shadow-xs transition-all cursor-pointer"
              title="Ir al módulo exclusivo de Control y Mantenimiento de Grúas (26 Grúas Activas)"
            >
              <span>🚜 Control Grúas (26)</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </button>
          )}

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
            Excel
          </button>
        </div>
      </div>

      {/* PANEL DESPLEGABLE DE EQUIPOS DESCONTADOS A CAPEX EN EL MES */}
      {showCapexDescontadosModal && descCapex && descCapex.equiposCount > 0 && (
        <div className="bg-cyan-50/70 border border-cyan-200 rounded-2xl p-4 space-y-3 animate-fadeIn">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Layers className="w-4 h-4 text-cyan-800" />
              <h3 className="text-xs font-extrabold uppercase tracking-wide text-cyan-900">
                Equipos reclasificados a CAPEX en {data?.selectedMesNombre} (descontados de sus categorías OPEX)
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setShowCapexDescontadosModal(false)}
              className="text-xs font-bold text-cyan-800 hover:underline cursor-pointer"
            >
              Ocultar detalle
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {descCapex.equipos.map((eq) => (
              <div
                key={eq.cuenta_aux}
                className="bg-white border border-cyan-200 rounded-xl p-2.5 flex items-center justify-between gap-2 shadow-2xs"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono text-[11px] font-bold text-[#0f2952]">{eq.cuenta_aux}</span>
                    <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                      {eq.categoria}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-600 truncate" title={eq.descripcion}>
                    {eq.descripcion}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-xs font-black text-cyan-800">-{fmtUsd(eq.usd, 2)}</div>
                  <button
                    type="button"
                    disabled={togglingCuenta === eq.cuenta_aux}
                    onClick={() => onToggleCapexFlota(eq.cuenta_aux, false, '')}
                    className="text-[10px] font-bold text-amber-700 hover:underline cursor-pointer disabled:opacity-50"
                  >
                    {togglingCuenta === eq.cuenta_aux ? 'Moviendo...' : 'Devolver a OPEX'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 5 KPI CARDS SUPERIORES (ESTILO CORPORATIVO TIMACA) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5 max-w-7xl mx-auto">
        {/* Card 1: Total Mes */}
        <div className="bg-white border-2 border-[#0f2952] border-t-[6px] rounded-xl p-3.5 text-center shadow-xs flex flex-col justify-center">
          <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
            TOTAL {data?.selectedMesNombre || selectedMes}
          </div>
          <div className="text-2xl sm:text-3xl font-black text-slate-900 mt-1 tracking-tight">
            {fmtUsd(kpiMes?.valor, 0)}
          </div>
          <div className="mt-1.5 text-xs font-semibold flex items-center justify-center gap-1">
            {data?.prevMesNombre && kpiMes ? (
              <span
                className={`inline-flex items-center gap-1 ${
                  (kpiMes.diff ?? 0) > 0
                    ? 'text-emerald-700'
                    : (kpiMes.diff ?? 0) < 0
                    ? 'text-rose-700'
                    : 'text-slate-500'
                }`}
              >
                {(kpiMes.diff ?? 0) > 0 ? '▲' : (kpiMes.diff ?? 0) < 0 ? '▼' : '•'}{' '}
                {kpiMes.pct != null ? `${Math.abs(kpiMes.pct).toFixed(0)}%` : 'N/A'} vs {data.prevMesNombre} (
                {fmtUsd(kpiMes.prevValor, 0)})
              </span>
            ) : (
              <span className="text-slate-400 text-[11px]">Primer mes del año</span>
            )}
          </div>
        </div>

        {/* Card 2: Total Acumulado Año */}
        <div className="bg-white border-2 border-[#0f2952] border-t-[6px] rounded-xl p-3.5 text-center shadow-xs flex flex-col justify-center">
          <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
            TOTAL ACUMULADO {data?.ano || selectedAno}
          </div>
          <div className="text-2xl sm:text-3xl font-black text-slate-900 mt-1 tracking-tight">
            {fmtUsd(kpiAcum?.valor, 0)}
          </div>
          <div className="mt-1.5 text-[11px] font-medium text-slate-500">
            {kpiAcum?.desdeMesNombre || 'Enero'} - {kpiAcum?.hastaMesNombre || data?.selectedMesNombre}{' '}
            {data?.ano || selectedAno}
          </div>
        </div>

        {/* Card 3: Categoría / Equipo con Mayor Variación */}
        <div className="bg-white border-2 border-[#0f2952] border-t-[6px] rounded-xl p-3.5 text-center shadow-xs flex flex-col justify-center">
          <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
            MAYOR VARIACIÓN {data?.selectedMesNombre?.slice(0, 3) || 'MES'}
          </div>
          <div
            className={`${
              (kpiVar?.categoria?.length || 0) > 14
                ? 'text-base sm:text-lg leading-snug'
                : 'text-xl sm:text-2xl leading-tight'
            } font-black text-slate-900 mt-1 tracking-tight truncate px-1`}
            title={kpiVar?.categoria}
          >
            {kpiVar ? kpiVar.categoria : 'Sin comparación'}
          </div>
          <div className="mt-1.5 text-xs font-semibold flex flex-col items-center gap-0.5">
            {kpiVar && data?.prevMesNombre ? (
              <span
                className={
                  kpiVar.diff > 0 ? 'text-emerald-700' : kpiVar.diff < 0 ? 'text-rose-700' : 'text-slate-500'
                }
              >
                {kpiVar.diff > 0 ? '▲' : kpiVar.diff < 0 ? '▼' : '•'}{' '}
                {kpiVar.pct != null ? `${Math.abs(kpiVar.pct).toFixed(0)}%` : 'N/A'} vs {data.prevMesNombre}
              </span>
            ) : (
              <span className="text-slate-400 text-[11px]">Requiere mes previo</span>
            )}
          </div>
        </div>

        {/* Card 4: HH Manto Activos Productivos (OPEX) */}
        <div className="bg-white border-2 border-[#0f2952] border-t-[6px] rounded-xl p-3.5 text-center shadow-xs flex flex-col justify-center">
          <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
            HH MANTTO ACTIVOS (OPEX)
          </div>
          <div className="text-2xl sm:text-3xl font-black text-slate-900 mt-1 tracking-tight">
            {formatLocaleVE(Number(kpiHh?.valor || 0), { maximumFractionDigits: 1 })}{' '}
            <span className="text-sm font-bold text-slate-500">Hrs</span>
          </div>
          <div className="mt-1.5 text-xs font-semibold flex items-center justify-center gap-1">
            {data?.prevMesNombre && kpiHh ? (
              <span
                className={`inline-flex items-center gap-1 ${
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
                Acumulado: {formatLocaleVE(Number(kpiHh?.acumulado || 0), { maximumFractionDigits: 0 })} Hrs
              </span>
            )}
          </div>
        </div>

        {/* Card 5: Costo Total MOD */}
        <div className="bg-white border-2 border-[#0f2952] border-t-[6px] rounded-xl p-3.5 text-center shadow-xs flex flex-col justify-center">
          <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
            COSTO TOTAL MOD
          </div>
          <div className="text-2xl sm:text-3xl font-black text-slate-900 mt-1 tracking-tight">
            {fmtUsd(kpiMod?.valor, 0)}
          </div>
          <div className="mt-1.5 text-xs font-semibold flex items-center justify-center gap-1">
            {data?.prevMesNombre && kpiMod ? (
              <span
                className={`inline-flex items-center gap-1 ${
                  (kpiMod.diff ?? 0) > 0
                    ? 'text-emerald-700'
                    : (kpiMod.diff ?? 0) < 0
                    ? 'text-rose-700'
                    : 'text-slate-500'
                }`}
              >
                {(kpiMod.diff ?? 0) > 0 ? '▲' : (kpiMod.diff ?? 0) < 0 ? '▼' : '•'}{' '}
                {kpiMod.pct != null ? `${Math.abs(kpiMod.pct).toFixed(0)}%` : 'N/A'} vs {data.prevMesNombre} (
                {fmtUsd(kpiMod.prevValor, 0)})
              </span>
            ) : (
              <span className="text-slate-400 text-[11px]">
                Acumulado: {fmtUsd(kpiMod?.acumulado, 0)}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* CONCILIACIÓN DEL MES: SIN RECLASIFICACIÓN VS CON RECLASIFICACIÓN CAPEX */}
      {data?.conciliacion && (
        <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 shadow-2xs max-w-7xl mx-auto">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <div className="p-1.5 rounded-lg bg-[#0f2952] text-white">
                <ArrowRightLeft className="w-3.5 h-3.5" />
              </div>
              <div>
                <div className="text-xs font-extrabold uppercase tracking-wide text-[#0f2952]">
                  Conciliación {data.selectedMesNombre} {data.ano}: Sin Reclasificación vs. Con Reclasificación CAPEX
                </div>
                <div className="text-[11px] text-slate-500">
                  Gasto real total de flota antes de mover equipos mayores a CAPEX
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 flex-1 max-w-3xl">
              <div className="bg-white border border-slate-200 rounded-xl px-3 py-2 flex items-center justify-between gap-2">
                <div>
                  <div className="text-[10px] font-bold uppercase text-slate-500">Real (Sin Reclasif.)</div>
                  <div className="text-sm font-black text-slate-900">{fmtUsd(data.conciliacion.brutoMes, 2)}</div>
                </div>
                <div className="text-[10px] text-slate-400 text-right">
                  Acum.<br />{fmtUsd(data.conciliacion.brutoAcum, 0)}
                </div>
              </div>

              <button
                type="button"
                onClick={() => descCapex && descCapex.equiposCount > 0 && setShowCapexDescontadosModal((v) => !v)}
                className={`bg-cyan-50/80 border border-cyan-200 rounded-xl px-3 py-2 flex items-center justify-between gap-2 text-left transition-colors ${
                  descCapex && descCapex.equiposCount > 0 ? 'hover:bg-cyan-100 cursor-pointer' : ''
                }`}
                title="Equipos descontados de OPEX por reclasificación a CAPEX"
              >
                <div>
                  <div className="text-[10px] font-bold uppercase text-cyan-800">(-) Reclasif. a CAPEX</div>
                  <div className="text-sm font-black text-cyan-900">-{fmtUsd(data.conciliacion.capexMes, 2)}</div>
                </div>
                <div className="text-[10px] text-cyan-700 text-right font-semibold">
                  {descCapex?.equiposCount || 0} eq.<br />Acum: {fmtUsd(data.conciliacion.capexAcum, 0)}
                </div>
              </button>

              <div className="bg-[#0f2952]/5 border border-[#0f2952]/25 rounded-xl px-3 py-2 flex items-center justify-between gap-2">
                <div>
                  <div className="text-[10px] font-bold uppercase text-[#0f2952]">(=) OPEX Neto (Con Reclasif.)</div>
                  <div className="text-sm font-black text-[#0f2952]">{fmtUsd(data.conciliacion.netoMes, 2)}</div>
                </div>
                <div className="text-[10px] text-slate-500 text-right font-semibold">
                  Acum.<br />{fmtUsd(data.conciliacion.netoAcum, 0)}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* FILA DE 3 GRÁFICAS */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        {/* Gráfica 1: EVOLUTIVO EQUIPOS MÓVILES */}
        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs flex flex-col">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-xs font-extrabold uppercase tracking-wide text-[#0f2952]">
              EVOLUTIVO EQUIPOS MÓVILES
            </h3>
            <span className="text-[10px] font-semibold text-slate-400">OPEX Mensual (USD)</span>
          </div>

          <div className="relative flex-1 flex items-center justify-center min-h-[200px]">
            {evoChart.pts.length > 0 ? (
              <svg viewBox={`0 0 ${evoChart.w} ${evoChart.h}`} className="w-full h-48 overflow-visible">
                <defs>
                  <linearGradient id="manttoEvoGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#0e7490" stopOpacity="0.14" />
                    <stop offset="100%" stopColor="#0e7490" stopOpacity="0.01" />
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
                  <path d={evoChart.areaPath} fill="url(#manttoEvoGrad)" />
                )}
                {evoChart.pts.length > 1 && (
                  <path
                    d={evoChart.smoothPath}
                    fill="none"
                    stroke="#0e7490"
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
                        fill={isActive ? '#0f2952' : '#334155'}
                      >
                        {fmtCompact(pt.totalOpex)}
                      </text>
                      <circle
                        cx={pt.x}
                        cy={pt.y}
                        r={isActive ? 5 : 3.5}
                        fill={isActive ? '#0f2952' : '#0e7490'}
                        stroke="#ffffff"
                        strokeWidth={1.5}
                      />
                      <text
                        x={pt.x}
                        y={evoChart.h - 14}
                        textAnchor="middle"
                        fontSize={9.5}
                        fontWeight={isActive ? 800 : 500}
                        fill={isActive ? '#0f2952' : '#64748b'}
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
                <div>OPEX Neto: {fmtUsd(evoChart.pts[hoveredEvoIdx].totalOpex, 2)}</div>
                {evoChart.pts[hoveredEvoIdx].descontadoCapex > 0 && (
                  <div className="text-cyan-300">
                    Descontado CAPEX: -{fmtUsd(evoChart.pts[hoveredEvoIdx].descontadoCapex, 2)}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Gráfica 2: EVOLUTIVO 2 LÍNEAS (GRÚAS vs OTROS EQUIPOS) */}
        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs flex flex-col">
          <div className="flex items-center justify-between mb-1">
            <h3 className="text-xs font-extrabold uppercase tracking-wide text-[#0f2952]">
              EVOLUTIVO: GRÚAS VS OTROS EQUIPOS
            </h3>
          </div>
          <div className="flex items-center justify-center gap-4 text-[11px] font-bold mb-1">
            <span className="inline-flex items-center gap-1.5 text-[#0f2952]">
              <span className="w-3.5 h-1 rounded-full bg-[#0f2952] inline-block" /> GRÚAS
            </span>
            <span className="inline-flex items-center gap-1.5 text-rose-700">
              <span className="w-3.5 h-1 rounded-full bg-rose-600 inline-block" /> OTROS EQUIPOS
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
                      d={dualChart.pathOtros}
                      fill="none"
                      stroke="#dc2626"
                      strokeWidth={2.5}
                      strokeLinejoin="round"
                      strokeLinecap="round"
                    />
                    <path
                      d={dualChart.pathGruas}
                      fill="none"
                      stroke="#0f2952"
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
                        cy={pt.yOtros}
                        r={isActive ? 4.5 : 3}
                        fill="#dc2626"
                        stroke="#ffffff"
                        strokeWidth={1.5}
                      />
                      <circle
                        cx={pt.x}
                        cy={pt.yGruas}
                        r={isActive ? 4.5 : 3}
                        fill="#0f2952"
                        stroke="#ffffff"
                        strokeWidth={1.5}
                      />
                      <text
                        x={pt.x}
                        y={dualChart.h - 14}
                        textAnchor="middle"
                        fontSize={9.5}
                        fontWeight={isActive ? 800 : 500}
                        fill={isActive ? '#0f2952' : '#64748b'}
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
                <div className="text-rose-300">Otros Equipos: {fmtUsd(dualChart.pts[hoveredDualIdx].otrosEquiposOpex, 2)}</div>
                <div className="text-cyan-300">Grúas: {fmtUsd(dualChart.pts[hoveredDualIdx].gruasOpex, 2)}</div>
              </div>
            )}
          </div>
        </div>

        {/* Gráfica 3: TOP 10 EQUIPOS (SIEMPRE CON CUENTA AUXILIAR + NOMBRE CORTO) */}
        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <h3 className="text-xs font-extrabold uppercase tracking-wide text-[#0f2952] flex items-center gap-1.5">
              <BarChart3 className="w-3.5 h-3.5" />
              {topChartMode === 'gasto' ? 'TOP 10 EQUIPOS MAYOR GASTO' : 'TOP 10 MAYOR VARIACIÓN'}
            </h3>
            <div className="flex items-center bg-slate-100 p-0.5 rounded-lg border border-slate-200 text-[10px] font-bold">
              <button
                type="button"
                onClick={() => setTopChartMode('gasto')}
                className={`px-2 py-1 rounded-md transition-colors cursor-pointer ${
                  topChartMode === 'gasto' ? 'bg-[#0f2952] text-white' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Mayor Gasto
              </button>
              <button
                type="button"
                onClick={() => setTopChartMode('variacion')}
                className={`px-2 py-1 rounded-md transition-colors cursor-pointer ${
                  topChartMode === 'variacion' ? 'bg-[#0f2952] text-white' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Mayor Variación
              </button>
            </div>
          </div>

          <div className="space-y-2 flex-1">
            {activeTopList.length > 0 ? (
              activeTopList.map((eq) => {
                const barVal = topChartMode === 'gasto' ? Math.abs(eq.currUsd) : Math.abs(eq.diff);
                const barPct = Math.max((barVal / topMaxVal) * 100, 3);
                const isUp = eq.diff > 0;
                return (
                  <button
                    key={eq.cuenta_aux}
                    type="button"
                    onClick={() =>
                      onDrillDown({
                        mes: data?.selectedMes || selectedMes,
                        clasificacion: 'Mantto Flota (OPEX)',
                        cta: eq.cuenta_aux,
                      })
                    }
                    title={`${eq.cuenta_aux} — ${eq.descripcion}\nClic para ver movimientos en Master Unificado`}
                    className="w-full text-left group cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2 text-[10.5px] leading-tight mb-0.5">
                      <span className="font-semibold text-slate-700 group-hover:text-[#0f2952] truncate">
                        <strong className="font-mono text-[#0f2952]">{eq.cuenta_aux}</strong> · {eq.shortDesc}
                      </span>
                      <span className="font-bold text-slate-900 shrink-0 tabular-nums">
                        {topChartMode === 'gasto' ? (
                          fmtUsd(eq.currUsd, 0)
                        ) : (
                          <span className={isUp ? 'text-emerald-700' : eq.diff < 0 ? 'text-rose-700' : 'text-slate-500'}>
                            {isUp ? '+' : ''}
                            {fmtUsd(eq.diff, 0)}
                            {eq.pct != null ? ` (${eq.pct > 0 ? '+' : ''}${eq.pct.toFixed(0)}%)` : ''}
                          </span>
                        )}
                      </span>
                    </div>
                    <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          topChartMode === 'gasto'
                            ? 'bg-[#0e7490] group-hover:bg-[#0f2952]'
                            : isUp
                            ? 'bg-emerald-600 group-hover:bg-emerald-700'
                            : 'bg-rose-500 group-hover:bg-rose-600'
                        }`}
                        style={{ width: `${barPct}%` }}
                      />
                    </div>
                  </button>
                );
              })
            ) : (
              <div className="text-xs text-slate-400 text-center py-8">
                Sin equipos OPEX registrados en {data?.selectedMesNombre}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* TABLA MATRIZ POR CATEGORÍA Y MES (CON DESCUENTO CAPEX Y EXPANSIÓN POR EQUIPO) */}
      <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50/70">
          <div>
            <h3 className="text-sm font-black text-[#0f2952] flex items-center gap-2">
              <Wrench className="w-4 h-4" />
              Matriz Mensual de Mantto. Activos Productivos (OPEX)
            </h3>
            <p className="text-[11px] text-slate-500">
              Haz clic en cualquier categoría para ver sus equipos individuales y reclasificar a CAPEX o OPEX al instante
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Buscar categoría o equipo..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#0f2952] w-56"
              />
            </div>

            <button
              type="button"
              onClick={() => setSoloConMovimientoMes((v) => !v)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                soloConMovimientoMes
                  ? 'bg-[#0f2952] text-white border-[#0f2952]'
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
              }`}
            >
              {soloConMovimientoMes ? `Solo con gasto en ${data?.selectedMesNombre}` : 'Todas del año'}
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="bg-[#0f2952] text-white text-[11px] uppercase tracking-wider">
                <th className="text-left py-2.5 px-3 font-bold sticky left-0 bg-[#0f2952] z-10 min-w-[230px]">
                  Descripción (Categoría)
                </th>
                {visibleMonths.map((m) => (
                  <th
                    key={m.key}
                    onClick={() => onChangeMes(m.key)}
                    className={`text-right py-2.5 px-2.5 font-bold whitespace-nowrap cursor-pointer transition-colors ${
                      m.key === (data?.selectedMes || selectedMes)
                        ? 'bg-cyan-700 text-white'
                        : 'hover:bg-[#194078]'
                    }`}
                  >
                    {m.label}
                  </th>
                ))}
                <th className="text-right py-2.5 px-3 font-bold whitespace-nowrap bg-[#0a1d3b]">
                  Total {data?.ano || selectedAno}
                </th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100">
              {filteredCategorias.map((row) => {
                const isExp = !!expandedCategorias[row.categoria];
                return (
                  <React.Fragment key={row.categoria}>
                    <tr
                      onClick={() => toggleExpand(row.categoria)}
                      className={`hover:bg-slate-50/90 transition-colors cursor-pointer ${
                        isExp ? 'bg-blue-50/40' : ''
                      }`}
                    >
                      <td className="py-2 px-3 font-semibold text-slate-800 sticky left-0 bg-inherit z-10 border-r border-slate-100">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 min-w-0">
                            {isExp ? (
                              <ChevronDown className="w-3.5 h-3.5 text-[#0f2952] shrink-0" />
                            ) : (
                              <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            )}
                            <span className="truncate">{row.categoria}</span>
                          </div>
                          {row.descontadoMes > 0 && (
                            <span
                              className="text-[9.5px] font-bold px-1.5 py-0.5 rounded bg-cyan-50 text-cyan-800 border border-cyan-200 shrink-0"
                              title={`Descontado por CAPEX en ${data?.selectedMesNombre}: ${fmtUsd(row.descontadoMes, 2)}`}
                            >
                              -CAPEX {fmtUsd(row.descontadoMes, 0)}
                            </span>
                          )}
                        </div>
                      </td>

                      {visibleMonths.map((m) => {
                        const val = row.meses[m.key] ?? 0;
                        const isSel = m.key === (data?.selectedMes || selectedMes);
                        return (
                          <td
                            key={m.key}
                            className={`py-2 px-2.5 text-right tabular-nums ${
                              isSel ? 'font-extrabold text-slate-900 bg-cyan-50/40' : 'text-slate-700'
                            }`}
                          >
                            {val !== 0 ? fmtUsd(val, 0) : ''}
                          </td>
                        );
                      })}

                      <td className="py-2 px-3 text-right tabular-nums font-bold text-[#0f2952] bg-slate-50/70">
                        {row.acumHastaMes !== 0 ? fmtUsd(row.acumHastaMes, 0) : ''}
                      </td>
                    </tr>

                    {/* DESGLOSE POR EQUIPO INDIVIDUAL AL EXPANDIR CATEGORÍA */}
                    {isExp && (
                      <tr>
                        <td colSpan={visibleMonths.length + 2} className="bg-slate-50/90 px-4 py-3 border-b border-slate-200">
                          <div className="space-y-2">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="text-[11px] font-bold text-[#0f2952]">
                                Equipos de <span className="underline">{row.categoria}</span> en {data?.selectedMesNombre} (
                                {row.equiposMes.length})
                              </div>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onDrillDown({
                                    mes: data?.selectedMes || selectedMes,
                                    clasificacion: 'Mantto Flota (OPEX)',
                                    tipoEquipo: row.categoria,
                                  });
                                }}
                                className="inline-flex items-center gap-1 text-[11px] font-bold text-blue-700 hover:underline cursor-pointer"
                              >
                                <ExternalLink className="w-3 h-3" />
                                Ver todos en Master Unificado
                              </button>
                            </div>

                            {row.equiposMes.length > 0 ? (
                              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                                <table className="w-full text-[11px]">
                                  <thead>
                                    <tr className="bg-slate-100 text-slate-600 uppercase text-[10px]">
                                      <th className="text-left py-1.5 px-2.5">Cuenta Auxiliar &amp; Equipo</th>
                                      <th className="text-right py-1.5 px-2">Mat.</th>
                                      <th className="text-right py-1.5 px-2">Serv.</th>
                                      <th className="text-right py-1.5 px-2">MDO (HH)</th>
                                      <th className="text-right py-1.5 px-2">Total Mes</th>
                                      <th className="text-center py-1.5 px-2">Clasificación</th>
                                      <th className="text-right py-1.5 px-2.5">Acción</th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-slate-100">
                                    {row.equiposMes.map((eq) => (
                                      <tr
                                        key={eq.cuenta_aux}
                                        className={eq.isCapex ? 'bg-cyan-50/50 text-slate-500' : 'hover:bg-slate-50'}
                                      >
                                        <td className="py-1.5 px-2.5">
                                          <div className="flex items-center gap-1.5">
                                            <button
                                              type="button"
                                              onClick={(e) => {
                                                e.stopPropagation();
                                                onDrillDown({
                                                  mes: data?.selectedMes || selectedMes,
                                                  clasificacion: 'Mantto Flota (OPEX)',
                                                  cta: eq.cuenta_aux,
                                                });
                                              }}
                                              className="font-mono font-bold text-[#0f2952] hover:underline cursor-pointer"
                                            >
                                              {eq.cuenta_aux}
                                            </button>
                                            <span className="text-slate-700 truncate max-w-[300px]" title={eq.descripcion}>
                                              {eq.descripcion}
                                            </span>
                                          </div>
                                        </td>
                                        <td className="py-1.5 px-2 text-right tabular-nums">{fmtUsd(eq.materiales, 2)}</td>
                                        <td className="py-1.5 px-2 text-right tabular-nums">{fmtUsd(eq.servicios, 2)}</td>
                                        <td className="py-1.5 px-2 text-right tabular-nums">
                                          {fmtUsd(eq.mdo, 2)} {eq.hh > 0 ? `(${eq.hh}h)` : ''}
                                        </td>
                                        <td className="py-1.5 px-2 text-right tabular-nums font-bold text-slate-900">
                                          {fmtUsd(eq.total_usd, 2)}
                                        </td>
                                        <td className="py-1.5 px-2 text-center">
                                          {eq.isCapex ? (
                                            <span className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-cyan-100 text-cyan-800 border border-cyan-300">
                                              Descontado → CAPEX
                                            </span>
                                          ) : (
                                            <span className="inline-flex items-center px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                              OPEX Flota
                                            </span>
                                          )}
                                        </td>
                                        <td className="py-1.5 px-2.5 text-right">
                                          <button
                                            type="button"
                                            disabled={togglingCuenta === eq.cuenta_aux}
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              onToggleCapexFlota(
                                                eq.cuenta_aux,
                                                !eq.isCapex,
                                                !eq.isCapex
                                                  ? `${eq.shortDesc} — Reclasificado a CAPEX desde Mantto Activos`
                                                  : ''
                                              );
                                            }}
                                            className={`px-2 py-1 rounded-lg text-[10px] font-bold transition-colors cursor-pointer disabled:opacity-50 ${
                                              eq.isCapex
                                                ? 'bg-amber-100 hover:bg-amber-200 text-amber-800'
                                                : 'bg-[#0f2952]/10 hover:bg-[#0f2952] text-[#0f2952] hover:text-white'
                                            }`}
                                          >
                                            {togglingCuenta === eq.cuenta_aux
                                              ? '...'
                                              : eq.isCapex
                                              ? 'Devolver a OPEX'
                                              : 'Pasar a CAPEX'}
                                          </button>
                                        </td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            ) : (
                              <div className="text-[11px] text-slate-400 italic">
                                Sin movimientos en {data?.selectedMesNombre} para esta categoría (tuvo movimientos en otros meses del año).
                              </div>
                            )}
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}
            </tbody>

            {/* TOTAL FOOTER */}
            {data && (
              <tfoot>
                <tr className="bg-[#0f2952] text-white font-extrabold text-xs">
                  <td className="py-2.5 px-3 sticky left-0 bg-[#0f2952] z-10">
                    TOTAL MANTTO ACTIVOS PRODUCTIVOS (OPEX)
                  </td>
                  {visibleMonths.map((m) => (
                    <td
                      key={m.key}
                      className={`py-2.5 px-2.5 text-right tabular-nums ${
                        m.key === data.selectedMes ? 'bg-cyan-700' : ''
                      }`}
                    >
                      {fmtUsd(data.totalesMeses[m.key], 0)}
                    </td>
                  ))}
                  <td className="py-2.5 px-3 text-right tabular-nums bg-[#0a1d3b]">
                    {fmtUsd(data.kpis.acumuladoAnual.valor, 0)}
                  </td>
                </tr>

                <tr className="bg-cyan-50/70 text-cyan-900 font-semibold text-[11px] border-t border-cyan-200">
                  <td className="py-2 px-3 sticky left-0 bg-cyan-50/95 z-10">
                    (-) Equipos reclasificados a CAPEX (descontados)
                  </td>
                  {visibleMonths.map((m) => {
                    const capV = data.totalesCapexDescontadoMeses[m.key] || 0;
                    return (
                      <td key={m.key} className="py-2 px-2.5 text-right tabular-nums">
                        {capV > 0 ? `-${fmtUsd(capV, 0)}` : '-'}
                      </td>
                    );
                  })}
                  <td className="py-2 px-3 text-right tabular-nums font-bold">
                    -
                    {fmtUsd(
                      visibleMonths.reduce(
                        (s, m) => s + (data.totalesCapexDescontadoMeses[m.key] || 0),
                        0
                      ),
                      0
                    )}
                  </td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>

      {/* TOP VOCES DE GASTO | MANTTO ACTIVOS PRODUCTIVOS (OPEX) - PARETO CALIBRABLE + MDO COMPLETA */}
      <TopVocesParetoTable
        data={data?.paretoVoces}
        columnType="categoria"
        cutoffPct={manttoParetoPct}
        onChangeCutoffPct={setManttoParetoPct}
        onColumnClick={(col, mesKey) => onDrillDown({ mes: mesKey, tipoEquipo: col.key })}
        emptyMessage={`Sin movimientos de Mantto. Activos Productivos (OPEX) en ${data?.selectedMesNombre || ''} ${data?.ano || ''}.`}
      />
    </div>
  );
}
