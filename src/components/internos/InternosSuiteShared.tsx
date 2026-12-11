import React from 'react';
import { AlertTriangle, Clock, Lock } from 'lucide-react';
import { EstadoCierreMes } from '../../context/FiltrosGlobalesContext';
import {
  ExploradorRegistroFuente,
  normalizarCategoriaOficial,
} from '../../services/costosCentralService';
import {
  PENDIENTE_DE_CARGA,
  formatUSDVE,
  formatVariacionVE,
} from '../../utils/formato';
import type {
  ParetoColumna,
  ParetoRow,
  ParetoSection,
  ParetoVocesMatrix,
} from '../daniela/TopVocesParetoTable';

export const MESES_CORTOS_SUITE = [
  'Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun',
  'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic',
];

export const MESES_NOMBRES_SUITE = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
];

export type SuiteKpiVariant = 'capex' | 'navy' | 'indigo' | 'gruas';

interface SuiteKpiCardProps {
  variant?: SuiteKpiVariant;
  title: React.ReactNode;
  mainValue: string;
  pct?: number | null;
  prevText?: string | null;
  subtitle?: React.ReactNode;
  onDoubleClick?: () => void;
  titleTooltip?: string;
}

export const SuiteKpiCard: React.FC<SuiteKpiCardProps> = ({
  variant = 'navy',
  title,
  mainValue,
  pct,
  prevText,
  subtitle,
  onDoubleClick,
  titleTooltip,
}) => {
  const varInfo = pct !== undefined && pct !== null ? formatVariacionVE(pct, 0) : null;
  const interactive = Boolean(onDoubleClick);

  if (variant === 'gruas') {
    return (
      <div
        onDoubleClick={onDoubleClick}
        title={titleTooltip || (interactive ? 'Doble clic para abrir el Explorador de Detalle' : undefined)}
        className={`bg-white border-2 border-[#0b2545] rounded-xl overflow-hidden shadow-xs flex flex-col justify-between ${
          interactive ? 'cursor-pointer hover:shadow-md transition-all' : ''
        }`}
      >
        <div className="bg-[#0b2545] py-2 px-3 text-center flex items-center justify-center gap-1">
          <span className="text-[11px] font-black uppercase tracking-wider text-white">
            {title}
          </span>
        </div>
        <div className="p-4 text-center flex-1 flex flex-col justify-center">
          <div
            className={`${
              mainValue.length > 14 ? 'text-xl sm:text-2xl' : 'text-2xl sm:text-3xl'
            } font-black text-slate-900 tracking-tight font-mono tabular-nums`}
          >
            {mainValue}
          </div>
          {varInfo && prevText && (
            <div className="mt-1.5 text-xs font-semibold flex items-center justify-center gap-1 flex-wrap">
              <span className={varInfo.colorClass}>{varInfo.texto}</span>
              <span className="text-slate-500">{prevText}</span>
            </div>
          )}
          {subtitle && (
            <div className="mt-1 text-[11px] font-semibold text-slate-500 leading-snug">
              {subtitle}
            </div>
          )}
        </div>
      </div>
    );
  }

  if (variant === 'capex') {
    return (
      <div
        onDoubleClick={onDoubleClick}
        title={titleTooltip || (interactive ? 'Doble clic para abrir el Explorador de Detalle' : undefined)}
        className={`bg-white border border-slate-300 rounded-xl shadow-xs overflow-hidden flex flex-col justify-between transition-all ${
          interactive ? 'cursor-pointer hover:border-[#0f2952] hover:shadow-md' : ''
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
            } font-black text-slate-900 tracking-tight mt-1 font-mono tabular-nums break-words`}
          >
            {mainValue}
          </div>
          {varInfo && prevText && (
            <div className="mt-1.5 text-[11px] font-semibold flex items-center justify-center gap-1 flex-wrap">
              <span className={varInfo.colorClass}>{varInfo.texto}</span>
              <span className="text-slate-500 font-medium">{prevText}</span>
            </div>
          )}
          {subtitle && (
            <div className="mt-1 text-[11px] text-slate-500 font-medium leading-snug break-words">
              {subtitle}
            </div>
          )}
        </div>
      </div>
    );
  }

  const borderColor = variant === 'indigo' ? 'border-[#4338ca]' : 'border-[#0f2952]';
  const hoverBorder = variant === 'indigo' ? 'hover:border-[#3730a3]' : 'hover:border-[#1e3a8a]';

  return (
    <div
      onDoubleClick={onDoubleClick}
      title={titleTooltip || (interactive ? 'Doble clic para abrir el Explorador de Detalle' : undefined)}
      className={`bg-white border-2 ${borderColor} border-t-[6px] rounded-xl p-3.5 text-center shadow-xs flex flex-col justify-center transition-all ${
        interactive ? `cursor-pointer ${hoverBorder} hover:shadow-md` : ''
      }`}
    >
      <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 flex items-center justify-center gap-1">
        {title}
      </div>
      <div
        className={`${
          mainValue.length > 14 ? 'text-xl sm:text-2xl leading-snug' : 'text-2xl sm:text-3xl leading-tight'
        } font-black text-slate-900 mt-1 tracking-tight font-mono tabular-nums`}
      >
        {mainValue}
      </div>
      {varInfo && prevText && (
        <div className="mt-1.5 text-[11px] font-semibold flex items-center justify-center gap-1 flex-wrap">
          <span className={varInfo.colorClass}>{varInfo.texto}</span>
          <span className="text-slate-500">{prevText}</span>
        </div>
      )}
      {subtitle && (
        <div className="mt-1 text-[11px] font-medium text-slate-500 leading-snug truncate">
          {subtitle}
        </div>
      )}
    </div>
  );
};

export const SuiteEstadoBadge: React.FC<{
  sinDatos: boolean;
  estadoCierre?: EstadoCierreMes | 'mixto';
  etiquetaEstado?: string;
}> = ({ sinDatos, estadoCierre, etiquetaEstado }) => {
  if (!etiquetaEstado && !sinDatos) return null;
  return (
    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
      {sinDatos ? (
        <Clock className="w-3 h-3" />
      ) : estadoCierre === 'cerrado' ? (
        <Lock className="w-3 h-3" />
      ) : (
        <AlertTriangle className="w-3 h-3" />
      )}
      <span>{sinDatos ? PENDIENTE_DE_CARGA : etiquetaEstado}</span>
    </span>
  );
};

export interface BuildParetoParams {
  registros: ExploradorRegistroFuente[];
  titulo: string;
  subtitulo: string;
  mesKey: string;
  mesNombre: string;
  ano: number;
  maxCols?: number;
  columnResolver: (reg: ExploradorRegistroFuente) => {
    key: string;
    label: string;
    sublabel?: string;
    fullLabel: string;
  };
  paretoPct?: number;
}

const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

/**
 * Construye una matriz Pareto compatible con `TopVocesParetoTable`
 * a partir de los registros planos oficiales del servicio central (`getDetalleExplorador`).
 */
export function construirParetoVocesMatrix(params: BuildParetoParams): ParetoVocesMatrix | null {
  const {
    registros,
    titulo,
    subtitulo,
    mesKey,
    mesNombre,
    ano,
    maxCols = 6,
    columnResolver,
    paretoPct = 90,
  } = params;

  if (!registros || registros.length === 0) return null;

  // 1. Calcular totales por columna
  const colTotals = new Map<
    string,
    { key: string; label: string; sublabel?: string; fullLabel: string; totalUsd: number }
  >();

  for (const r of registros) {
    const col = columnResolver(r);
    const prev = colTotals.get(col.key);
    if (prev) {
      prev.totalUsd += Number(r.totalUsd || 0);
    } else {
      colTotals.set(col.key, { ...col, totalUsd: Number(r.totalUsd || 0) });
    }
  }

  const sortedCols = Array.from(colTotals.values())
    .filter((c) => Math.abs(c.totalUsd) >= 0.01)
    .sort((a, b) => b.totalUsd - a.totalUsd);

  if (sortedCols.length === 0) return null;

  const topCols = sortedCols.slice(0, maxCols);
  const tailCols = sortedCols.slice(maxCols);
  const topKeySet = new Set(topCols.map((c) => c.key));

  const columns: ParetoColumna[] = topCols.map((c) => ({
    key: c.key,
    label: c.label,
    sublabel: c.sublabel,
    fullLabel: c.fullLabel,
    isOtros: false,
    totalUsd: round2(c.totalUsd),
  }));

  if (tailCols.length > 0) {
    const otrosSum = tailCols.reduce((s, c) => s + c.totalUsd, 0);
    columns.push({
      key: '__OTROS__',
      label: `OTRAS (${tailCols.length})`,
      fullLabel: `Otras ${tailCols.length} cuentas/grupos`,
      isOtros: true,
      totalUsd: round2(otrosSum),
    });
  }

  // 2. Agrupar registros por sección y voz de gasto
  type SecKey = 'materiales' | 'servicios' | 'mdo' | 'otros_costos';
  const secMap = new Map<
    SecKey,
    Map<string, { values: Record<string, number>; totalUsd: number; hh: number }>
  >();

  let totalHh = 0;

  for (const r of registros) {
    const monto = Number(r.totalUsd || 0);
    if (Math.abs(monto) < 0.001) continue;

    const cat = normalizarCategoriaOficial(r.categoria);
    let secKey: SecKey = 'materiales';
    if (cat === 'Servicios Directos') secKey = 'servicios';
    else if (cat === 'Mano de Obra Directa') secKey = 'mdo';
    else if (cat === 'Horas Máquina' || cat === 'Costos Indirectos') secKey = 'otros_costos';

    const resolvedCol = columnResolver(r);
    const colKey = topKeySet.has(resolvedCol.key) ? resolvedCol.key : '__OTROS__';

    const rawVoz = (r.vozGasto || r.descripcion || cat).trim();
    const voz =
      secKey === 'mdo'
        ? 'MANO DE OBRA DIRECTA (HH / NÓMINA)'
        : rawVoz.startsWith('Reclasificación NIC 16')
        ? (r.descripcion || rawVoz).replace(/^Reclasificación NIC 16:\s*/i, '').trim() || cat
        : rawVoz;

    if (!secMap.has(secKey)) secMap.set(secKey, new Map());
    const vozMap = secMap.get(secKey)!;
    const entry = vozMap.get(voz) || { values: {}, totalUsd: 0, hh: 0 };
    entry.values[colKey] = (entry.values[colKey] || 0) + monto;
    entry.totalUsd += monto;
    if (secKey === 'mdo' && r.cantidad && r.cantidad > 0) {
      entry.hh += Number(r.cantidad);
      totalHh += Number(r.cantidad);
    }
    vozMap.set(voz, entry);
  }

  const secConfigs: Array<{ key: SecKey; label: string; subtotalLabel: string }> = [
    { key: 'materiales', label: 'MATERIALES DIRECTOS', subtotalLabel: 'TOTAL MATERIALES DIRECTOS' },
    { key: 'servicios', label: 'SERVICIOS DIRECTOS', subtotalLabel: 'TOTAL SERVICIOS DIRECTOS' },
    { key: 'otros_costos', label: 'OTROS COSTOS DIRECTOS / AJUSTES', subtotalLabel: 'TOTAL OTROS COSTOS' },
    { key: 'mdo', label: 'MANO DE OBRA DIRECTA', subtotalLabel: '' },
  ];

  const sections: ParetoSection[] = [];
  const grandTotals: Record<string, number> = {};
  for (const col of columns) grandTotals[col.key] = 0;

  for (const cfg of secConfigs) {
    const vozMap = secMap.get(cfg.key);
    if (!vozMap || vozMap.size === 0) continue;

    const secSubtotals: Record<string, number> = {};
    for (const col of columns) secSubtotals[col.key] = 0;

    const allRowsRaw = Array.from(vozMap.entries())
      .map(([voz, val]) => {
        const roundedVals: Record<string, number> = {};
        for (const col of columns) {
          const v = round2(val.values[col.key] || 0);
          roundedVals[col.key] = v;
          secSubtotals[col.key] += v;
          grandTotals[col.key] += v;
        }
        return {
          voz,
          section: cfg.key,
          isOtrosRow: false,
          values: roundedVals,
          totalUsd: round2(val.totalUsd),
          hh: val.hh > 0 ? round2(val.hh) : undefined,
        };
      })
      .filter((r) => Math.abs(r.totalUsd) >= 0.01)
      .sort((a, b) => b.totalUsd - a.totalUsd);

    const secTotal = round2(allRowsRaw.reduce((s, r) => s + r.totalUsd, 0));
    if (allRowsRaw.length === 0) continue;

    let cum = 0;
    const allRows: ParetoRow[] = allRowsRaw.map((r) => {
      cum += r.totalUsd;
      return {
        ...r,
        sharePct: secTotal > 0 ? Number(((r.totalUsd / secTotal) * 100).toFixed(1)) : 0,
        cumPct: secTotal > 0 ? Number(((cum / secTotal) * 100).toFixed(1)) : 0,
      };
    });

    for (const col of columns) {
      secSubtotals[col.key] = round2(secSubtotals[col.key]);
    }

    sections.push({
      key: cfg.key,
      label: cfg.label,
      subtotalLabel: cfg.subtotalLabel,
      cutoffPct: cfg.key === 'mdo' ? 100 : paretoPct,
      rows: allRows,
      allRows,
      subtotals: secSubtotals,
      totalUsd: secTotal,
      hhTotal: cfg.key === 'mdo' && totalHh > 0 ? round2(totalHh) : undefined,
    });
  }

  if (sections.length === 0) return null;

  for (const col of columns) {
    grandTotals[col.key] = round2(grandTotals[col.key]);
  }
  const grandTotal = round2(sections.reduce((s, sec) => s + sec.totalUsd, 0));

  return {
    titulo,
    subtitulo,
    mesKey,
    mesNombre,
    ano,
    topN: maxCols,
    paretoPct,
    columns,
    sections,
    grandTotals,
    grandTotal,
    totalHh: round2(totalHh),
  };
}

export function formatMesAnioLabel(mes: number, anio: number): string {
  return `${MESES_NOMBRES_SUITE[mes - 1] || `Mes ${mes}`} ${anio}`;
}

export function formatPrevText(prevValor: number | null | undefined, prevMesNombre: string | null, showDecimals: boolean): string | null {
  if (prevValor === null || prevValor === undefined || !prevMesNombre) return null;
  return `vs ${prevMesNombre} (${formatUSDVE(prevValor, showDecimals)})`;
}
