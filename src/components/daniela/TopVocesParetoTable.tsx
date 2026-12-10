import { formatLocaleVE } from '../../utils/formato';
import React, { useState } from 'react';
import { Layers, ChevronDown, ChevronRight, ExternalLink, Info } from 'lucide-react';

export interface ParetoColumna {
  key: string;
  label: string;
  sublabel?: string;
  fullLabel: string;
  isOtros: boolean;
  totalUsd: number;
}

export interface ParetoTailItem {
  voz: string;
  totalUsd: number;
}

export interface ParetoRow {
  voz: string;
  section: 'materiales' | 'servicios' | 'mdo' | 'otros_costos';
  isOtrosRow: boolean;
  values: Record<string, number>;
  totalUsd: number;
  sharePct: number;
  cumPct: number;
  hh?: number;
  tailCount?: number;
  tailItems?: ParetoTailItem[];
}

export interface ParetoSection {
  key: 'materiales' | 'servicios' | 'mdo' | 'otros_costos';
  label: string;
  subtotalLabel: string;
  cutoffPct: number;
  rows: ParetoRow[];
  allRows?: ParetoRow[];
  subtotals: Record<string, number>;
  totalUsd: number;
  hhTotal?: number;
}

export interface ParetoSectionCutoffs {
  materiales: number;
  servicios: number;
}

export type ParetoCutoffConfig = number | ParetoSectionCutoffs;

export interface ParetoVocesMatrix {
  titulo: string;
  subtitulo: string;
  mesKey: string;
  mesNombre: string;
  ano: number;
  topN: number;
  paretoPct: number;
  columns: ParetoColumna[];
  sections: ParetoSection[];
  grandTotals: Record<string, number>;
  grandTotal: number;
  totalHh: number;
}

interface TopVocesParetoTableProps {
  data?: ParetoVocesMatrix | null;
  columnType: 'proyecto' | 'equipo' | 'categoria';
  cutoffPct?: ParetoCutoffConfig;
  onChangeCutoffPct?: (next: ParetoSectionCutoffs) => void;
  onColumnClick?: (col: ParetoColumna, mesKey: string) => void;
  emptyMessage?: string;
}

const fmtCell = (val: number | undefined | null) => {
  const n = Number(val || 0);
  if (Math.abs(n) < 0.5) return '';
  return formatLocaleVE(Math.round(n));
};

const fmtTotalCell = (val: number | undefined | null) => {
  const n = Number(val || 0);
  if (Math.abs(n) < 0.005) return '-';
  return `$${formatLocaleVE(Math.round(n))}`;
};

const fmtExactUsd = (val: number | undefined | null) => {
  const n = Number(val || 0);
  return `$${formatLocaleVE(n, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};

export function applyParetoCutoff(
  sec: ParetoSection,
  columns: ParetoColumna[],
  cutoffPct: number
): ParetoRow[] {
  if (sec.key === 'mdo' || cutoffPct >= 100) {
    return sec.allRows && sec.allRows.length > 0 ? sec.allRows : sec.rows;
  }
  if (Math.abs(cutoffPct - sec.cutoffPct) < 0.01 || !sec.allRows || sec.allRows.length === 0) {
    return sec.rows;
  }

  const colKeys = columns.map((c) => c.key);
  const literalOtrosVoz =
    sec.key === 'materiales'
      ? 'OTROS MATERIALES DIRECTOS'
      : sec.key === 'servicios'
      ? 'OTROS SERVICIOS DIRECTOS'
      : 'OTROS COSTOS DIRECTOS';

  const otrosBucket: Record<string, number> = {};
  for (const k of colKeys) otrosBucket[k] = 0;
  let hasLiteralOtros = false;
  const candidates: ParetoRow[] = [];

  for (const r of sec.allRows) {
    if (r.isOtrosRow || r.voz === literalOtrosVoz || r.voz === 'OTROS') {
      hasLiteralOtros = true;
      for (const k of colKeys) otrosBucket[k] += r.values[k] || 0;
    } else {
      candidates.push(r);
    }
  }

  const target = sec.totalUsd > 0 ? sec.totalUsd * (cutoffPct / 100) : 0;
  let cum = 0;
  const kept: ParetoRow[] = [];
  const tail: ParetoRow[] = [];

  for (const r of candidates) {
    if (r.totalUsd > 0 && (cum < target - 1e-6 || kept.length === 0)) {
      cum += r.totalUsd;
      kept.push({
        ...r,
        cumPct: sec.totalUsd ? Number(((cum / sec.totalUsd) * 100).toFixed(1)) : 0,
      });
    } else {
      tail.push(r);
    }
  }

  if (tail.length === 1 && !hasLiteralOtros) {
    kept.push({ ...tail[0], cumPct: 100 });
  } else if (tail.length > 0 || hasLiteralOtros) {
    const merged: Record<string, number> = { ...otrosBucket };
    const tailItems: ParetoTailItem[] = [];
    if (hasLiteralOtros) {
      const litTot = colKeys.reduce((s, k) => s + (otrosBucket[k] || 0), 0);
      if (Math.abs(litTot) >= 0.005) {
        tailItems.push({ voz: `${literalOtrosVoz} (Base)`, totalUsd: Number(litTot.toFixed(2)) });
      }
    }
    for (const tr of tail) {
      for (const k of colKeys) merged[k] = (merged[k] || 0) + (tr.values[k] || 0);
      tailItems.push({ voz: tr.voz, totalUsd: tr.totalUsd });
    }
    tailItems.sort((a, b) => b.totalUsd - a.totalUsd || a.voz.localeCompare(b.voz));
    const mergedTot = colKeys.reduce((s, k) => s + (merged[k] || 0), 0);
    const roundedCols: Record<string, number> = {};
    for (const k of colKeys) roundedCols[k] = Number((merged[k] || 0).toFixed(2));
    kept.push({
      voz: literalOtrosVoz,
      section: sec.key,
      isOtrosRow: true,
      values: roundedCols,
      totalUsd: Number(mergedTot.toFixed(2)),
      sharePct: sec.totalUsd ? Number(((mergedTot / sec.totalUsd) * 100).toFixed(1)) : 0,
      cumPct: 100,
      tailCount: tailItems.length,
      tailItems,
    });
  }

  return kept;
}

const PARETO_PRESETS = [80, 85, 90, 95, 100] as const;

const clampParetoPct = (v: number) => {
  if (!Number.isFinite(v)) return 90;
  return Math.min(100, Math.max(50, Math.round(v)));
};

export function normalizeParetoCutoffs(
  config?: ParetoCutoffConfig,
  fallback = 90
): ParetoSectionCutoffs {
  if (typeof config === 'number') {
    const clean = clampParetoPct(config);
    return { materiales: clean, servicios: clean };
  }
  if (config && typeof config === 'object') {
    return {
      materiales: clampParetoPct(config.materiales ?? fallback),
      servicios: clampParetoPct(config.servicios ?? fallback),
    };
  }
  const clean = clampParetoPct(fallback);
  return { materiales: clean, servicios: clean };
}

export function buildParetoExcelSheetRows(
  pareto: ParetoVocesMatrix,
  cutoffConfig: ParetoCutoffConfig = pareto.paretoPct || 90
): Record<string, string | number>[] {
  const rows: Record<string, string | number>[] = [];
  const mesCol = `TOTAL ${pareto.mesNombre.toUpperCase()}`;
  const cutoffs = normalizeParetoCutoffs(cutoffConfig, pareto.paretoPct || 90);

  const mapValues = (label: string, values: Record<string, number>, totalUsd: number, sharePct?: number | string) => {
    const obj: Record<string, string | number> = { 'VOZ DE GASTO': label };
    for (const col of pareto.columns) {
      const h = col.sublabel && !col.isOtros && col.label !== col.sublabel
        ? `${col.label} (${col.sublabel})`
        : col.label;
      obj[h] = Number((values[col.key] || 0).toFixed(2));
    }
    obj[mesCol] = Number(totalUsd.toFixed(2));
    if (sharePct !== undefined) {
      obj['% Sección'] = sharePct;
    }
    return obj;
  };

  for (const sec of pareto.sections) {
    if (sec.key !== 'mdo') {
      rows.push({ 'VOZ DE GASTO': sec.label });
    }
    const secCutoff = sec.key === 'servicios' ? cutoffs.servicios : cutoffs.materiales;
    const list = applyParetoCutoff(sec, pareto.columns, secCutoff);
    for (const r of list) {
      const vozLabel = r.hh && r.hh > 0 ? `${r.voz} (${formatLocaleVE(r.hh)} HH)` : r.voz;
      rows.push(mapValues(vozLabel, r.values, r.totalUsd, `${r.sharePct}%`));
    }
    if (sec.subtotalLabel) {
      rows.push(mapValues(sec.subtotalLabel, sec.subtotals, sec.totalUsd, '100%'));
    }
  }

  rows.push(mapValues('TOTAL COSTOS DIRECTOS', pareto.grandTotals, pareto.grandTotal, ''));
  return rows;
}

interface ParetoCalibratorBarProps {
  label: string;
  value: number;
  onChange: (pct: number) => void;
}

function ParetoCalibratorBar({ label, value, onChange }: ParetoCalibratorBarProps) {
  return (
    <div className="inline-flex flex-wrap items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-bold">
      <span className="text-[10px] font-bold uppercase tracking-wide text-[#0f2952] mr-0.5">{label}</span>
      {PARETO_PRESETS.map((pctOpt) => (
        <button
          key={pctOpt}
          type="button"
          onClick={() => onChange(pctOpt)}
          className={`px-2 py-0.5 rounded-md transition-colors cursor-pointer ${
            value === pctOpt
              ? 'bg-[#0f2952] text-white'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          {pctOpt}%
        </button>
      ))}
      <div className="flex items-center gap-1 pl-1.5 ml-0.5 border-l border-slate-200">
        <button
          type="button"
          title="Reducir 1%"
          disabled={value <= 50}
          onClick={() => onChange(value - 1)}
          className="w-5 h-5 rounded border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 disabled:opacity-40 cursor-pointer flex items-center justify-center"
        >
          -
        </button>
        <input
          type="range"
          min={50}
          max={100}
          step={1}
          value={value}
          onChange={(e) => onChange(Number(e.target.value))}
          title={`Calibrar ${label} ${value}%`}
          className="w-20 accent-[#0f2952] cursor-pointer"
        />
        <button
          type="button"
          title="Aumentar 1%"
          disabled={value >= 100}
          onClick={() => onChange(value + 1)}
          className="w-5 h-5 rounded border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 disabled:opacity-40 cursor-pointer flex items-center justify-center"
        >
          +
        </button>
        <div className="inline-flex items-center bg-slate-100 border border-slate-200 rounded px-1 py-0.5">
          <input
            type="number"
            min={50}
            max={100}
            step={1}
            value={value}
            onChange={(e) => {
              const n = Number(e.target.value);
              if (e.target.value !== '') onChange(n);
            }}
            aria-label={`Porcentaje exacto de ${label}`}
            className="w-8 bg-transparent text-right text-[11px] font-extrabold text-[#0f2952] focus:outline-none tabular-nums"
          />
          <span className="text-[10px] font-bold text-slate-500">%</span>
        </div>
      </div>
    </div>
  );
}

export default function TopVocesParetoTable({
  data,
  columnType,
  cutoffPct,
  onChangeCutoffPct,
  onColumnClick,
  emptyMessage = 'Sin movimientos registrados en el mes seleccionado para generar el Pareto de voces de gasto.',
}: TopVocesParetoTableProps) {
  const [internalCutoffs, setInternalCutoffs] = useState<ParetoSectionCutoffs>(() =>
    normalizeParetoCutoffs(data?.paretoPct || 90)
  );
  const [expandedOtros, setExpandedOtros] = useState<Record<string, boolean>>({});

  const activeCutoffs =
    cutoffPct !== undefined
      ? normalizeParetoCutoffs(cutoffPct, data?.paretoPct || 90)
      : internalCutoffs;
  const isMixed = activeCutoffs.materiales !== activeCutoffs.servicios;

  const commitCutoffs = (next: ParetoSectionCutoffs) => {
    const clean: ParetoSectionCutoffs = {
      materiales: clampParetoPct(next.materiales),
      servicios: clampParetoPct(next.servicios),
    };
    if (cutoffPct === undefined) {
      setInternalCutoffs(clean);
    }
    onChangeCutoffPct?.(clean);
  };

  const updateSectionCutoff = (secKey: ParetoSection['key'], nextPct: number) => {
    const clean = clampParetoPct(nextPct);
    if (secKey === 'servicios') {
      commitCutoffs({ ...activeCutoffs, servicios: clean });
    } else {
      commitCutoffs({ ...activeCutoffs, materiales: clean });
    }
  };

  if (!data || data.columns.length === 0 || data.sections.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-6 text-center text-xs text-slate-500 shadow-xs">
        {emptyMessage}
      </div>
    );
  }

  const totalColCount = data.columns.length + 2;
  const hasMateriales = data.sections.some((s) => s.key === 'materiales');
  const hasServicios = data.sections.some((s) => s.key === 'servicios');

  const toggleOtrosDetail = (secKey: string) => {
    setExpandedOtros((prev) => ({ ...prev, [secKey]: !prev[secKey] }));
  };

  return (
    <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
      {/* Header bar */}
      <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex flex-col gap-2.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <div className="p-1.5 rounded-lg bg-[#0f2952] text-white shrink-0 mt-0.5">
              <Layers className="w-4 h-4" />
            </div>
            <div>
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-900">
                {data.titulo}
              </h4>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {data.subtitulo}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
              <Info className="w-3 h-3" />
              Cuadre exacto: {fmtExactUsd(data.grandTotal)}
            </span>
            {data.totalHh > 0 && (
              <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-blue-50 text-[#0f2952] border border-blue-200 tabular-nums">
                HH completas: {formatLocaleVE(data.totalHh, { maximumFractionDigits: 1 })} hrs
              </span>
            )}
          </div>
        </div>

        {(hasMateriales || hasServicios) && (
          <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-slate-200/80">
            {hasMateriales && (
              <ParetoCalibratorBar
                label="Materiales Directos:"
                value={activeCutoffs.materiales}
                onChange={(pct) => updateSectionCutoff('materiales', pct)}
              />
            )}
            {hasServicios && (
              <ParetoCalibratorBar
                label="Servicios Directos:"
                value={activeCutoffs.servicios}
                onChange={(pct) => updateSectionCutoff('servicios', pct)}
              />
            )}
          </div>
        )}
      </div>

      {/* Matrix Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-[11px] border-collapse">
          <thead>
            <tr className="border-b-2 border-slate-900">
              <th className="py-2.5 px-3 text-left font-extrabold text-slate-900 bg-white sticky left-0 z-10 min-w-[270px] border-r border-slate-200">
                VOZ DE GASTO
              </th>
              {data.columns.map((col) => {
                const clickable = !col.isOtros && Boolean(onColumnClick);
                return (
                  <th
                    key={col.key}
                    title={`${col.fullLabel} — Total ${data.mesNombre}: ${fmtExactUsd(col.totalUsd)}${clickable ? ' (Clic para ver en Sábana Master)' : ''}`}
                    onClick={clickable ? () => onColumnClick!(col, data.mesKey) : undefined}
                    className={`py-2 px-2.5 text-center font-bold bg-[#0f2952] text-white min-w-[106px] max-w-[148px] align-middle border-r border-[#1a3c75] ${
                      clickable ? 'cursor-pointer hover:bg-[#163a72] transition-colors' : ''
                    } ${col.isOtros ? 'bg-[#17376b]' : ''}`}
                  >
                    <div className="leading-tight uppercase tracking-tight break-words line-clamp-2 flex items-center justify-center gap-1">
                      <span>{col.label}</span>
                      {clickable && <ExternalLink className="w-2.5 h-2.5 opacity-60 shrink-0" />}
                    </div>
                    {col.sublabel && (
                      <div className="text-[9px] font-normal text-cyan-200/90 mt-0.5 truncate" title={col.sublabel}>
                        {col.sublabel}
                      </div>
                    )}
                  </th>
                );
              })}
              <th className="py-2.5 px-3 text-right font-extrabold text-slate-900 bg-slate-100 whitespace-nowrap min-w-[110px] border-l border-slate-300">
                TOTAL {data.mesNombre.toUpperCase()}
              </th>
            </tr>
          </thead>

          <tbody>
            {data.sections.map((sec) => {
              const isMdoSingle = sec.key === 'mdo';
              const secCutoff = sec.key === 'servicios' ? activeCutoffs.servicios : activeCutoffs.materiales;
              const isSecFull = secCutoff >= 100;
              const displayRows = applyParetoCutoff(sec, data.columns, secCutoff);
              const totalSecCount = sec.allRows?.length || sec.rows.length;
              const keptMainCount = displayRows.filter((r) => !r.isOtrosRow).length;
              const allShownAtCutoff =
                !isSecFull && totalSecCount > 0 && displayRows.length === totalSecCount && keptMainCount === totalSecCount;
              const firstShare = displayRows[0]?.sharePct;

              return (
                <React.Fragment key={sec.key}>
                  {/* Section header row (MATERIALES DIRECTOS / SERVICIOS DIRECTOS) */}
                  {!isMdoSingle && (
                    <tr className="bg-slate-100/90 border-t border-slate-300">
                      <td
                        colSpan={totalColCount}
                        className="py-1.5 px-3 font-extrabold text-[11px] uppercase tracking-wide text-slate-900 sticky left-0 bg-slate-100/90"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span>{sec.label}</span>
                          <span className="text-[10px] font-semibold normal-case text-slate-500">
                            {isSecFull
                              ? `${displayRows.length} categorías (100%)`
                              : allShownAtCutoff
                              ? `${totalSecCount} de ${totalSecCount} (100% visible — 1er ítem ya cubre ${firstShare}%)`
                              : `Top ${secCutoff}% Pareto (${keptMainCount} de ${totalSecCount} principales)`}
                          </span>
                        </div>
                      </td>
                    </tr>
                  )}

                  {/* Voice rows */}
                  {displayRows.map((row) => {
                    const hasTail = Boolean(row.isOtrosRow && row.tailItems && row.tailItems.length > 0 && !isSecFull);
                    const tailOpen = Boolean(expandedOtros[sec.key]);

                    return (
                      <React.Fragment key={`${sec.key}-${row.voz}`}>
                        <tr
                          onClick={hasTail ? () => toggleOtrosDetail(sec.key) : undefined}
                          className={`border-b border-slate-100 transition-colors ${
                            isMdoSingle
                              ? 'bg-amber-50/50 font-bold text-slate-900 border-t border-slate-300'
                              : row.isOtrosRow
                              ? 'bg-slate-50/70 hover:bg-slate-100/80 text-slate-700'
                              : 'hover:bg-blue-50/40 text-slate-800'
                          } ${hasTail ? 'cursor-pointer' : ''}`}
                        >
                          <td
                            className={`py-1.5 px-3 sticky left-0 z-10 border-r border-slate-200 ${
                              isMdoSingle
                                ? 'bg-amber-50/90 font-extrabold uppercase text-slate-900'
                                : row.isOtrosRow
                                ? 'bg-slate-50 font-semibold'
                                : 'bg-white'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="flex items-center gap-1">
                                {hasTail && (
                                  tailOpen
                                    ? <ChevronDown className="w-3.5 h-3.5 text-[#0f2952] shrink-0" />
                                    : <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                )}
                                <span>{row.voz}</span>
                              </span>
                              <span className="flex items-center gap-1.5 shrink-0">
                                {isMdoSingle && row.hh && row.hh > 0 ? (
                                  <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 text-[9px] font-bold tabular-nums">
                                    {formatLocaleVE(row.hh, { maximumFractionDigits: 1 })} HH
                                  </span>
                                ) : null}
                                {hasTail && row.tailCount ? (
                                  <span className="px-1.5 py-0.5 rounded bg-slate-200/80 text-slate-700 text-[9px] font-bold">
                                    +{row.tailCount}
                                  </span>
                                ) : null}
                              </span>
                            </div>
                          </td>

                          {data.columns.map((col) => {
                            const v = row.values[col.key] || 0;
                            const formatted = fmtCell(v);
                            const canDrill = !col.isOtros && !row.isOtrosRow && Math.abs(v) >= 0.01 && Boolean(onColumnClick);
                            return (
                              <td
                                key={col.key}
                                title={v ? `${row.voz} · ${col.fullLabel}: ${fmtExactUsd(v)}` : undefined}
                                onClick={
                                  canDrill && !hasTail
                                    ? (e) => {
                                        e.stopPropagation();
                                        onColumnClick!(col, data.mesKey);
                                      }
                                    : undefined
                                }
                                className={`py-1.5 px-2.5 text-right tabular-nums border-r border-slate-100 ${
                                  col.isOtros ? 'bg-slate-50/40' : ''
                                } ${canDrill ? 'hover:text-[#0f2952] hover:font-semibold' : ''}`}
                              >
                                {formatted}
                              </td>
                            );
                          })}

                          <td
                            title={`${row.voz}: ${fmtExactUsd(row.totalUsd)} (${row.sharePct}% de ${sec.label}${!row.isOtrosRow && !isMdoSingle ? ` · Acum. Pareto ${row.cumPct}%` : ''})`}
                            className={`py-1.5 px-3 text-right tabular-nums font-bold border-l border-slate-200 ${
                              isMdoSingle ? 'bg-amber-50/90 text-slate-900' : 'bg-slate-50/70 text-slate-900'
                            }`}
                          >
                            {fmtCell(row.totalUsd) || '0'}
                          </td>
                        </tr>

                        {/* Expandable tail breakdown inside OTROS MATERIALES/SERVICIOS DIRECTOS */}
                        {hasTail && tailOpen && row.tailItems && (
                          <tr className="bg-slate-50/90 border-b border-slate-200">
                            <td colSpan={totalColCount} className="px-4 py-2">
                              <div className="text-[10px] font-bold text-slate-600 mb-1 uppercase">
                                Detalle incluido en {row.voz} ({row.tailCount} conceptos fuera del {secCutoff}% Pareto):
                              </div>
                              <div className="flex flex-wrap gap-1.5">
                                {row.tailItems.map((ti, idx) => (
                                  <span
                                    key={`${ti.voz}-${idx}`}
                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white border border-slate-200 text-[10px] text-slate-700"
                                  >
                                    <span className="font-medium">{ti.voz}:</span>
                                    <span className="font-bold text-slate-900 tabular-nums">{fmtExactUsd(ti.totalUsd)}</span>
                                  </span>
                                ))}
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })}

                  {/* Section subtotal row (TOTAL MATERIALES DIRECTOS / TOTAL SERVICIOS DIRECTOS) */}
                  {sec.subtotalLabel && (
                    <tr className="bg-slate-100/80 border-t border-b-2 border-slate-300 font-extrabold text-slate-900">
                      <td className="py-2 px-3 sticky left-0 z-10 bg-slate-100 border-r border-slate-200">
                        {sec.subtotalLabel}
                      </td>
                      {data.columns.map((col) => (
                        <td
                          key={col.key}
                          title={`${sec.subtotalLabel} · ${col.fullLabel}: ${fmtExactUsd(sec.subtotals[col.key] || 0)}`}
                          className="py-2 px-2.5 text-right tabular-nums border-r border-slate-200"
                        >
                          {fmtCell(sec.subtotals[col.key]) || ''}
                        </td>
                      ))}
                      <td
                        title={`${sec.subtotalLabel}: ${fmtExactUsd(sec.totalUsd)}`}
                        className="py-2 px-3 text-right tabular-nums bg-slate-200/70 border-l border-slate-300"
                      >
                        {fmtTotalCell(sec.totalUsd)}
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              );
            })}
          </tbody>

          {/* Grand Total Row matching main table */}
          <tfoot>
            <tr className="bg-[#0f2952] text-white font-extrabold text-xs border-t-2 border-slate-900">
              <td className="py-2.5 px-3 sticky left-0 z-10 bg-[#0f2952] border-r border-[#1a3c75]">
                TOTAL COSTOS DIRECTOS
              </td>
              {data.columns.map((col) => (
                <td
                  key={col.key}
                  title={`Total ${col.fullLabel}: ${fmtExactUsd(data.grandTotals[col.key] || 0)}`}
                  className="py-2.5 px-2.5 text-right tabular-nums border-r border-[#1a3c75]"
                >
                  {fmtTotalCell(data.grandTotals[col.key])}
                </td>
              ))}
              <td
                title={`Total ${data.mesNombre} ${data.ano}: ${fmtExactUsd(data.grandTotal)}`}
                className="py-2.5 px-3 text-right tabular-nums bg-[#0a1d3b] border-l border-[#1a3c75]"
              >
                {fmtTotalCell(data.grandTotal)}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>

      <div className="px-4 py-2 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-[10px] text-slate-500">
        <span>
          * Valores mostrados en USD redondeados (pasa el cursor para ver centavos exactos).{' '}
          {!isMixed
            ? activeCutoffs.materiales >= 100
              ? 'Materiales y Servicios muestran detalle al 100%'
              : `Materiales y Servicios aplican corte Pareto ${activeCutoffs.materiales}%`
            : `Materiales aplica ${activeCutoffs.materiales >= 100 ? 'detalle 100%' : `Pareto ${activeCutoffs.materiales}%`} y Servicios aplica ${activeCutoffs.servicios >= 100 ? 'detalle 100%' : `Pareto ${activeCutoffs.servicios}%`}`}; Mano de Obra Directa se muestra completa al 100%.
        </span>
        <span>
          {columnType === 'proyecto'
            ? 'Cuadrada 100% con tabla Proyectos Internos (CAPEX)'
            : columnType === 'equipo'
            ? 'Cuadrada 100% con tabla Activos Productivos (CAPEX)'
            : 'Cuadrada 100% con tabla Mantto. Activos Productivos (OPEX)'}
        </span>
      </div>
    </div>
  );
}
