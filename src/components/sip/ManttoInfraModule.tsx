import { formatLocaleVE } from '../../utils/formato';
import React, { useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import { buildSmoothPath } from './ResumenEjecutivo';
import { VariacionProyectoChart } from './CapexModule';
import {
  Building2,
  Calendar,
  Download,
  RefreshCw,
  Search,
  ExternalLink,
  ChevronRight,
  ChevronDown,
  Clock,
  DollarSign,
} from 'lucide-react';

export interface ManttoInfraKpiTotal {
  valor: number;
  prevValor: number;
  diff: number;
  pct: number | null;
}

export interface ManttoInfraTopProyecto {
  cuenta_aux: string;
  descripcion: string;
  currUsd: number;
  prevUsd: number;
  diff: number;
  pct: number | null;
}

export interface ManttoInfraEvolutivoItem {
  mes: string;
  label: string;
  nombre: string;
  totalOpex: number;
  modUsd: number;
  hh: number;
  hasData: boolean;
  hasMdo: boolean;
  index: number;
}

export interface ManttoInfraVariacionItem {
  cuenta_aux: string;
  descripcion: string;
  currUsd: number;
  prevUsd: number;
  diff: number;
  pct: number | null;
  hhMes: number;
  modMes: number;
}

export interface ManttoInfraDesgloseTipo {
  tipo: string;
  usd: number;
  hh: number;
  movimientos: number;
}

export interface ManttoInfraCuentaRow {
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
  hhMes: number;
  modMes: number;
  hhAcum: number;
  modAcum: number;
  desgloseMes: ManttoInfraDesgloseTipo[];
}

export interface ManttoInfraData {
  ano: number;
  prevAno: number;
  selectedMes: string;
  selectedMesNombre: string;
  prevMes: string | null;
  prevMesNombre: string | null;
  incluyeHorasHombre: boolean;
  kpis: {
    totalMes: ManttoInfraKpiTotal;
    acumuladoAnual: {
      valor: number;
      desdeMesNombre: string;
      hastaMesNombre: string;
      totalAnoAnterior: number;
    };
    proyectoMayorGasto: ManttoInfraTopProyecto | null;
    manoObraMes: {
      horas: number;
      modUsd: number;
      prevHoras: number;
      prevModUsd: number;
      pctDelMes: number;
    };
  };
  evolutivo: ManttoInfraEvolutivoItem[];
  variacionPorCuenta: ManttoInfraVariacionItem[];
  tablaCuentas: ManttoInfraCuentaRow[];
  totalesMeses: Record<string, number>;
  totalesHhMeses: Record<string, number>;
  totalesModMeses: Record<string, number>;
}

interface ManttoInfraModuleProps {
  data: ManttoInfraData | null;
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

const fmtUsd = (val: number | null | undefined, decimals = 0) => {
  const n = Number(val || 0);
  return `$${formatLocaleVE(n, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}`;
};

const fmtNum = (val: number | null | undefined, decimals = 0) => {
  const n = Number(val || 0);
  return formatLocaleVE(n, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
};

const fmtCompact = (val: number) => {
  const n = Number(val || 0);
  if (Math.abs(n) >= 1000) {
    return `${(n / 1000).toFixed(1).replace(/\.0$/, '')}k`;
  }
  return `${Math.round(n)}`;
};

export default function ManttoInfraModule({
  data,
  loading,
  selectedAno,
  selectedMes,
  onChangeAno,
  onChangeMes,
  onRefresh,
  onDrillDown,
}: ManttoInfraModuleProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [soloConGastoMes, setSoloConGastoMes] = useState(false);
  const [mostrarAnoCompleto, setMostrarAnoCompleto] = useState(false);
  const [expandedCuentas, setExpandedCuentas] = useState<Record<string, boolean>>({});
  const [hoveredEvoIdx, setHoveredEvoIdx] = useState<number | null>(null);

  const selectedMesIdx = useMemo(() => {
    const idx = MONTH_META.findIndex((m) => m.key === (data?.selectedMes || selectedMes));
    return idx >= 0 ? idx : 9;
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

  // Coordenadas para curva suavizada Evolutivo Mensual
  const evoChart = useMemo(() => {
    const w = 440;
    const h = 195;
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

  const toggleExpand = (cta: string) => {
    setExpandedCuentas((prev) => ({ ...prev, [cta]: !prev[cta] }));
  };

  const handleExportExcel = () => {
    if (!data) return;
    const wb = XLSX.utils.book_new();

    const rowsCuentas = data.tablaCuentas.map((row) => {
      const obj: Record<string, string | number> = {
        'Cuenta Auxiliar': row.cuenta_aux,
        Proyecto: row.descripcion,
        [`Total ${data.prevAno}`]: row.anioAnterior,
      };
      for (const m of MONTH_META) {
        obj[m.label] = row.meses[m.key] ?? 0;
      }
      obj[`Acum. Ene-${data.selectedMesNombre} ${data.ano}`] = row.acumHastaMes;
      obj[`Total ${data.ano}`] = row.totalAnoCompleto;
      obj[`HH ${data.selectedMesNombre}`] = row.hhMes;
      obj[`Costo MOD ${data.selectedMesNombre} (USD)`] = row.modMes;
      return obj;
    });

    const totalRow: Record<string, string | number> = {
      'Cuenta Auxiliar': 'TOTAL',
      Proyecto: 'TOTAL MANTTO INFRAESTRUCTURA (OPEX)',
      [`Total ${data.prevAno}`]: data.kpis.acumuladoAnual.totalAnoAnterior,
    };
    for (const m of MONTH_META) {
      totalRow[m.label] = data.totalesMeses[m.key] ?? 0;
    }
    totalRow[`Acum. Ene-${data.selectedMesNombre} ${data.ano}`] = data.kpis.acumuladoAnual.valor;
    totalRow[`Total ${data.ano}`] = Object.values(data.totalesMeses).reduce((a, b) => a + b, 0);
    totalRow[`HH ${data.selectedMesNombre}`] = data.kpis.manoObraMes.horas;
    totalRow[`Costo MOD ${data.selectedMesNombre} (USD)`] = data.kpis.manoObraMes.modUsd;
    rowsCuentas.push(totalRow);

    const ws1 = XLSX.utils.json_to_sheet(rowsCuentas);
    XLSX.utils.book_append_sheet(wb, ws1, 'Mantto Infra Cuentas');

    const rowsVar = data.variacionPorCuenta.map((v) => ({
      'Cuenta Auxiliar': v.cuenta_aux,
      Proyecto: v.descripcion,
      [`${data.prevMesNombre || 'Mes Ant.'} (USD)`]: v.prevUsd,
      [`${data.selectedMesNombre} (USD)`]: v.currUsd,
      'Variación (USD)': v.diff,
      'Variación (%)': v.pct != null ? v.pct : '',
      [`HH ${data.selectedMesNombre}`]: v.hhMes,
      [`MOD ${data.selectedMesNombre} (USD)`]: v.modMes,
    }));
    const ws2 = XLSX.utils.json_to_sheet(rowsVar);
    XLSX.utils.book_append_sheet(wb, ws2, `Variación ${data.selectedMesNombre}`);

    XLSX.writeFile(wb, `Mantto_Infraestructura_OPEX_${data.selectedMesNombre}_${data.ano}.xlsx`);
  };

  const kpiMes = data?.kpis.totalMes;
  const kpiAcum = data?.kpis.acumuladoAnual;
  const kpiTop = data?.kpis.proyectoMayorGasto;
  const kpiMod = data?.kpis.manoObraMes;

  return (
    <div className="space-y-5 animate-fadeIn">
      {/* HEADER CORPORATIVO */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-xs flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="p-2 rounded-xl bg-[#0f2952] text-white shadow-xs">
              <Building2 className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg sm:text-xl font-black tracking-tight text-[#0f2952] uppercase">
                MANTTO INFRAESTRUCTURA (OPEX) - {data?.selectedMesNombre || selectedMes} {data?.ano || selectedAno}
              </h2>
              <p className="text-xs text-slate-500">
                Galpones, adecuaciones, herramientas y Mano de Obra Directa (HH / MOD) por cuenta auxiliar
              </p>
            </div>
          </div>
        </div>

        {/* Controles Año / Mes / Acciones */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200">
            {['2024', '2025', '2026'].map((a) => (
              <button
                key={a}
                type="button"
                onClick={() => onChangeAno(a)}
                className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  (data?.ano ? String(data.ano) : selectedAno) === a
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

      {/* 5 KPI CARDS SUPERIORES (ESTILO CORPORATIVO TIMACA) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
        {/* Card 1: Total Mes */}
        <div className="bg-white border-2 border-[#0f2952] border-t-[6px] rounded-xl p-3.5 text-center shadow-xs flex flex-col justify-center">
          <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
            TOTAL {data?.selectedMesNombre || selectedMes}
          </div>
          <div className="text-3xl font-black text-slate-900 mt-1 tracking-tight">
            {fmtUsd(kpiMes?.valor, 0)}
          </div>
          <div className="mt-1.5 text-[11px] font-semibold flex items-center justify-center gap-1">
            {data?.prevMesNombre && kpiMes ? (
              <span
                className={
                  (kpiMes.diff ?? 0) > 0
                    ? 'text-emerald-700'
                    : (kpiMes.diff ?? 0) < 0
                    ? 'text-rose-700'
                    : 'text-slate-500'
                }
              >
                {(kpiMes.diff ?? 0) > 0 ? '▲' : (kpiMes.diff ?? 0) < 0 ? '▼' : '•'}{' '}
                {kpiMes.pct != null ? `${Math.abs(kpiMes.pct).toFixed(0)}%` : 'N/A'} vs {data.prevMesNombre} (
                {fmtUsd(kpiMes.prevValor, 0)})
              </span>
            ) : (
              <span className="text-slate-400">Primer mes del año</span>
            )}
          </div>
        </div>

        {/* Card 2: Total Acumulado Año */}
        <div className="bg-white border-2 border-[#0f2952] border-t-[6px] rounded-xl p-3.5 text-center shadow-xs flex flex-col justify-center">
          <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
            TOTAL ACUMULADO {data?.ano || selectedAno}
          </div>
          <div className="text-3xl font-black text-slate-900 mt-1 tracking-tight">
            {fmtUsd(kpiAcum?.valor, 0)}
          </div>
          <div className="mt-1.5 text-[11px] font-medium text-slate-500 leading-snug">
            {kpiAcum?.desdeMesNombre || 'Enero'} - {kpiAcum?.hastaMesNombre || data?.selectedMesNombre}{' '}
            {data?.ano || selectedAno}{' '}
            <span className="font-semibold text-slate-600">
              ({data?.incluyeHorasHombre ? 'Incluye Horas Hombres' : 'Materiales + Servicios'})
            </span>
          </div>
        </div>

        {/* Card 3: Proyecto con Mayor Gasto del Mes */}
        <div className="bg-white border-2 border-[#0f2952] border-t-[6px] rounded-xl p-3.5 text-center shadow-xs flex flex-col justify-center">
          <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
            PROYECTO CON MAYOR GASTO {data?.selectedMesNombre?.slice(0, 3) || 'MES'}
          </div>
          {kpiTop ? (
            <button
              type="button"
              onClick={() =>
                onDrillDown({
                  mes: data?.selectedMes || selectedMes,
                  clasificacion: 'Mantto Infraestructura (OPEX)',
                  cta: kpiTop.cuenta_aux,
                })
              }
              title={`${kpiTop.cuenta_aux} — ${kpiTop.descripcion}\nClic para ver movimientos en Master Unificado`}
              className="mt-1 text-2xl sm:text-[26px] font-black font-mono text-slate-900 hover:text-[#0e7490] tracking-tight truncate px-1 cursor-pointer transition-colors"
            >
              {kpiTop.cuenta_aux}
            </button>
          ) : (
            <div className="mt-1 text-xl font-black text-slate-400">Sin datos</div>
          )}
          <div className="mt-1 text-[11px] font-semibold flex flex-col items-center gap-0.5">
            {kpiTop && data?.prevMesNombre ? (
              <span
                className={
                  kpiTop.diff > 0 ? 'text-emerald-700' : kpiTop.diff < 0 ? 'text-rose-700' : 'text-slate-500'
                }
              >
                {kpiTop.diff > 0 ? '▲' : kpiTop.diff < 0 ? '▼' : '•'}{' '}
                {kpiTop.pct != null ? `${Math.abs(kpiTop.pct).toFixed(0)}%` : 'Nuevo'} vs {data.prevMesNombre} (
                {fmtUsd(kpiTop.prevUsd, 0)})
              </span>
            ) : (
              <span className="text-slate-400">{kpiTop ? fmtUsd(kpiTop.currUsd, 0) : 'Sin comparación'}</span>
            )}
            {kpiTop && (
              <span className="text-[10px] font-medium text-slate-400 truncate max-w-full" title={kpiTop.descripcion}>
                {kpiTop.descripcion} ({fmtUsd(kpiTop.currUsd, 0)})
              </span>
            )}
          </div>
        </div>

        {/* Card 4: HH Mantto Infraestructura */}
        <div className="bg-white border-2 border-[#0f2952] border-t-[6px] rounded-xl p-3.5 text-center shadow-xs flex flex-col justify-center">
          <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 flex items-center justify-center gap-1">
            <Clock className="w-3.5 h-3.5 text-[#0e7490]" />
            HH MANTTO INFRAESTRUCTURA
          </div>
          <div className="text-3xl font-black text-slate-900 mt-1 tracking-tight">
            {fmtNum(kpiMod?.horas, 0)}Hrs
          </div>
          <div className="mt-1.5 text-[11px] font-medium text-slate-500">
            {(kpiMod?.horas ?? 0) > 0
              ? `Mano de obra en ${data?.selectedMesNombre}${
                  (kpiMod?.prevHoras ?? 0) > 0 ? ` (ant: ${fmtNum(kpiMod?.prevHoras, 0)} Hrs)` : ''
                }`
              : `Sin horas cargadas en ${data?.selectedMesNombre || selectedMes}`}
          </div>
        </div>

        {/* Card 5: Costo Total MOD */}
        <div className="bg-white border-2 border-[#0f2952] border-t-[6px] rounded-xl p-3.5 text-center shadow-xs flex flex-col justify-center">
          <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 flex items-center justify-center gap-1">
            <DollarSign className="w-3.5 h-3.5 text-[#0e7490]" />
            COSTO TOTAL MOD
          </div>
          <div className="text-3xl font-black text-slate-900 mt-1 tracking-tight">
            {fmtUsd(kpiMod?.modUsd, 0)}
          </div>
          <div className="mt-1.5 text-[11px] font-medium text-slate-500">
            {(kpiMod?.modUsd ?? 0) > 0
              ? `${kpiMod?.pctDelMes?.toFixed(1)}% del OPEX de ${data?.selectedMesNombre}`
              : `Sin MOD en ${data?.selectedMesNombre || selectedMes}`}
          </div>
        </div>
      </div>

      {/* FILA DE 2 GRÁFICOS REDONDEADOS */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        {/* Gráfico 1 (Izquierda): EVOLUTIVO SUAVIZADO */}
        <div className="xl:col-span-5 bg-white border border-slate-200 rounded-2xl p-4 shadow-xs flex flex-col">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-xs font-extrabold uppercase tracking-wide text-[#0f2952]">
              EVOLUTIVO
            </h3>
            <span className="text-[10px] font-semibold text-slate-400">
              OPEX Mensual Infraestructura (USD)
            </span>
          </div>

          <div className="relative flex-1 flex items-center justify-center min-h-[230px]">
            {evoChart.pts.length > 0 ? (
              <svg viewBox={`0 0 ${evoChart.w} ${evoChart.h}`} className="w-full h-56 overflow-visible">
                <defs>
                  <linearGradient id="manttoInfraEvoGrad" x1="0" y1="0" x2="0" y2="1">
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
                  <path d={evoChart.areaPath} fill="url(#manttoInfraEvoGrad)" />
                )}
                {evoChart.pts.length > 1 && (
                  <path
                    d={evoChart.smoothPath}
                    fill="none"
                    stroke="#0e7490"
                    strokeWidth={2.6}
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
                        fontSize={9}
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
              <div className="absolute top-1 right-1 bg-slate-900/95 text-white rounded-lg px-2.5 py-1.5 text-[11px] shadow-md pointer-events-none space-y-0.5">
                <div className="font-bold">{evoChart.pts[hoveredEvoIdx].nombre}</div>
                <div>OPEX Total: {fmtUsd(evoChart.pts[hoveredEvoIdx].totalOpex, 2)}</div>
                {evoChart.pts[hoveredEvoIdx].hh > 0 && (
                  <div className="text-cyan-300">
                    MOD: {fmtNum(evoChart.pts[hoveredEvoIdx].hh, 0)} Hrs ({fmtUsd(evoChart.pts[hoveredEvoIdx].modUsd, 2)})
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Gráfico 2 (Derecha): VARIACIÓN POR CTA AUXILIAR (MISMO ESTILO DE BARRAS QUE PROYECTOS INTERNOS) */}
        <div className="xl:col-span-7">
          <VariacionProyectoChart
            items={data?.variacionPorCuenta || []}
            currMesNombre={data?.selectedMesNombre || selectedMes}
            prevMesNombre={data?.prevMesNombre || null}
            titlePrefix="Variación Por Cta Auxiliar"
            subtitle="Comparativo OPEX vs mes anterior (clic para ver movimientos en Master)"
            emptyText={`Sin cuentas OPEX registradas en ${data?.selectedMesNombre || selectedMes}.`}
            defaultLimit={11}
            expandedLimit={25}
            emphasizeCuenta
            roundedContainer
            onDrillDown={(cta) =>
              onDrillDown({
                mes: data?.selectedMes || selectedMes,
                clasificacion: 'Mantto Infraestructura (OPEX)',
                cta,
              })
            }
          />
        </div>
      </div>

      {/* TABLA MATRIZ POR CUENTA AUXILIAR × MES */}
      <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-slate-50/60">
          <div>
            <h3 className="text-xs font-extrabold uppercase tracking-wide text-[#0f2952]">
              Matriz de Costos por Cuenta Auxiliar ({data?.ano || selectedAno})
            </h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Expande una cuenta para ver Materiales, Servicios y Mano de Obra del mes, o haz clic para ir a Master Unificado
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Buscar cuenta o proyecto..."
                className="pl-8 pr-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:border-[#0f2952] w-56"
              />
            </div>

            <button
              type="button"
              onClick={() => setSoloConGastoMes((v) => !v)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                soloConGastoMes
                  ? 'bg-[#0f2952] text-white border-[#0f2952]'
                  : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-100'
              }`}
            >
              {soloConGastoMes ? `✓ Con gasto en ${data?.selectedMesNombre}` : `Solo gasto en ${data?.selectedMesNombre || 'mes'}`}
            </button>

            <button
              type="button"
              onClick={() => setMostrarAnoCompleto((v) => !v)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                mostrarAnoCompleto
                  ? 'bg-cyan-700 text-white border-cyan-700'
                  : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-100'
              }`}
            >
              {mostrarAnoCompleto ? 'Ver Ene–Mes' : 'Ver 12 meses'}
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="bg-[#0f2952] text-white text-[11px] font-bold uppercase tracking-wider">
                <th className="py-2.5 px-3 text-left whitespace-nowrap">Cuenta Auxiliar</th>
                <th className="py-2.5 px-3 text-left min-w-[230px]">Proyecto</th>
                {visibleMonths.map((m) => {
                  const isSel = m.key === (data?.selectedMes || selectedMes);
                  return (
                    <th
                      key={m.key}
                      onClick={() => onChangeMes(m.key)}
                      title={`Ver ${m.nombre}`}
                      className={`py-2.5 px-2.5 text-right whitespace-nowrap cursor-pointer transition-colors ${
                        isSel ? 'bg-cyan-700 text-white' : 'hover:bg-white/10'
                      }`}
                    >
                      {m.label}
                    </th>
                  );
                })}
                <th className="py-2.5 px-3 text-right whitespace-nowrap bg-[#0a1d3b]">
                  {mostrarAnoCompleto ? `Total ${data?.ano || selectedAno}` : `Acum. ${data?.ano || selectedAno}`}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filteredCuentas.length > 0 ? (
                filteredCuentas.map((row) => {
                  const isOpen = !!expandedCuentas[row.cuenta_aux];
                  const rowTotalCol = mostrarAnoCompleto ? row.totalAnoCompleto : row.acumHastaMes;
                  return (
                    <React.Fragment key={row.cuenta_aux}>
                      <tr className="hover:bg-slate-50/90 transition-colors">
                        <td className="py-2 px-3 whitespace-nowrap font-mono font-bold text-[#0f2952]">
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => toggleExpand(row.cuenta_aux)}
                              className="p-0.5 rounded hover:bg-slate-200 text-slate-500 cursor-pointer"
                              title="Ver desglose del mes"
                            >
                              {isOpen ? (
                                <ChevronDown className="w-3.5 h-3.5" />
                              ) : (
                                <ChevronRight className="w-3.5 h-3.5" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onDrillDown({
                                  mes: data?.selectedMes || selectedMes,
                                  clasificacion: 'Mantto Infraestructura (OPEX)',
                                  cta: row.cuenta_aux,
                                })
                              }
                              className="hover:text-[#0e7490] hover:underline cursor-pointer"
                              title="Ver movimientos en Master Unificado"
                            >
                              {row.cuenta_aux}
                            </button>
                          </div>
                        </td>
                        <td className="py-2 px-3 text-slate-700 font-medium">
                          <div className="flex items-center justify-between gap-2">
                            <span className="truncate max-w-[260px]" title={row.descripcion}>
                              {row.descripcion}
                            </span>
                            {row.hhMes > 0 && (
                              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-cyan-50 text-cyan-800 border border-cyan-200 shrink-0">
                                {fmtNum(row.hhMes, 0)}h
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
                              className={`py-2 px-2.5 text-right font-mono tabular-nums ${
                                isSel
                                  ? 'bg-cyan-50/70 font-extrabold text-[#0f2952]'
                                  : 'text-slate-700'
                              }`}
                            >
                              {val !== 0 ? fmtNum(val, 0) : ''}
                            </td>
                          );
                        })}
                        <td className="py-2 px-3 text-right font-mono font-extrabold text-slate-900 bg-slate-50 tabular-nums">
                          {fmtNum(rowTotalCol, 0)}
                        </td>
                      </tr>

                      {isOpen && (
                        <tr className="bg-slate-50/80">
                          <td colSpan={visibleMonths.length + 4} className="px-6 py-3">
                            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                              <div className="text-[11px] font-bold text-[#0f2952]">
                                Desglose de {row.cuenta_aux} ({row.descripcion}) en {data?.selectedMesNombre}:
                              </div>
                              <button
                                type="button"
                                onClick={() =>
                                  onDrillDown({
                                    mes: data?.selectedMes || selectedMes,
                                    clasificacion: 'Mantto Infraestructura (OPEX)',
                                    cta: row.cuenta_aux,
                                  })
                                }
                                className="inline-flex items-center gap-1 text-[11px] font-bold text-[#0e7490] hover:underline cursor-pointer"
                              >
                                <ExternalLink className="w-3 h-3" />
                                Ver movimientos en Master Unificado
                              </button>
                            </div>

                            {row.desgloseMes.length > 0 ? (
                              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                                {row.desgloseMes.map((d) => (
                                  <div
                                    key={d.tipo}
                                    className="bg-white border border-slate-200 rounded-xl px-3 py-2 flex items-center justify-between gap-2"
                                  >
                                    <div>
                                      <div className="text-[11px] font-bold text-slate-800">{d.tipo}</div>
                                      <div className="text-[10px] text-slate-500">
                                        {d.movimientos} mov.{d.hh > 0 ? ` • ${fmtNum(d.hh, 0)} Hrs` : ''}
                                      </div>
                                    </div>
                                    <div className="text-xs font-black font-mono text-[#0f2952]">
                                      {fmtUsd(d.usd, 2)}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            ) : (
                              <div className="text-[11px] text-slate-400">
                                Sin movimientos en {data?.selectedMesNombre}
                              </div>
                            )}
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={visibleMonths.length + 3} className="py-8 text-center text-xs text-slate-400">
                    {loading ? 'Cargando datos de Mantto Infraestructura...' : 'No hay cuentas para los filtros actuales'}
                  </td>
                </tr>
              )}
            </tbody>

            {data && (
              <tfoot>
                <tr className="bg-slate-900 text-white font-bold text-xs">
                  <td className="py-2.5 px-3 uppercase tracking-wider" colSpan={2}>
                    Total Mantto Infraestructura (OPEX)
                  </td>
                  {visibleMonths.map((m) => {
                    const tot = data.totalesMeses[m.key] ?? 0;
                    const isSel = m.key === (data.selectedMes || selectedMes);
                    return (
                      <td
                        key={m.key}
                        className={`py-2.5 px-2.5 text-right font-mono tabular-nums ${
                          isSel ? 'bg-cyan-700 text-white' : ''
                        }`}
                      >
                        {fmtUsd(tot, 0)}
                      </td>
                    );
                  })}
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums bg-slate-950">
                    {fmtUsd(
                      mostrarAnoCompleto
                        ? Object.values(data.totalesMeses).reduce((a, b) => a + b, 0)
                        : data.kpis.acumuladoAnual.valor,
                      0
                    )}
                  </td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>
    </div>
  );
}
