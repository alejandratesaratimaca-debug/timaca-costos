import { sipApiFetch } from '../../lib/sipStaticApi';
import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileSpreadsheet,
  Loader2,
  RefreshCw,
  SlidersHorizontal,
  Upload,
  Zap,
} from 'lucide-react';
import { HorasHombreData } from './HorasHombreModule';

interface PreviewMonth {
  ano: number;
  mes: string;
  existingRows: number;
  existingHh: number;
  existingUsd: number;
}

interface PreviewSemana {
  semana: number;
  hh: number;
  usd: number;
  rows: number;
  fechaMin: string;
  fechaMax: string;
}

interface PreviewSampleRow {
  fecha: string;
  semana: number;
  codigo?: string;
  datos_descripcion?: string;
  trabajador: string;
  cuenta_aux: string;
  tipo_equipo: string;
  horas: number;
  tarifa: number;
  total_usd: number;
}

interface EcoPreview {
  sheetName: string;
  sheetNames: string[];
  formatDetected: 'horizontal' | 'vertical';
  rowCount: number;
  workersCount: number;
  externoHh: number;
  totalHh: number;
  totalUsd: number;
  tarifaPromedio: number;
  fechaMin: string;
  fechaMax: string;
  datesCount: number;
  months: PreviewMonth[];
  existingOnSameDatesRows: number;
  existingOnSameDatesHh: number;
  semanas: PreviewSemana[];
  formulaCount: number;
  excelPriceCount: number;
  reducedWorkersDetected: string[];
  warnings: string[];
  sampleRows: PreviewSampleRow[];
}

interface Props {
  compact?: boolean;
  onSuccess?: (result: { ano: number; mes: string; horasHombre?: HorasHombreData }) => void;
  onGoToModulo?: () => void;
  autoSyncSheets?: boolean;
}

const fmtUsd = (v: number, dec = 2) =>
  `$${Number(v || 0).toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec })}`;

const fmtHrs = (v: number) =>
  `${Math.round(Number(v || 0)).toLocaleString('en-US')} Hrs`;

export default function EcoImportPanel({
  compact = false,
  onSuccess,
  onGoToModulo,
  autoSyncSheets = false,
}: Props) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [fileName, setFileName] = useState('');
  const [fileBase64, setFileBase64] = useState('');

  const [sheetName, setSheetName] = useState('');
  const [recalcMode, setRecalcMode] = useState<'auto' | 'formula' | 'excel'>('auto');
  const [replaceScope, setReplaceScope] = useState<'dates' | 'month' | 'append'>('dates');

  const [showRuleEditor, setShowRuleEditor] = useState(false);
  const [defaultPackage, setDefaultPackage] = useState(130);
  const [reducedPackage, setReducedPackage] = useState(112);
  const [reducedWorkersText, setReducedWorkersText] = useState(
    'MARIA FERMIN, BIRMANIA GAZCON, ANGELA NUNEZ'
  );
  const [divMonThu, setDivMonThu] = useState(10);
  const [divFri, setDivFri] = useState(8);
  const [divSat, setDivSat] = useState(7);

  const [isLoadingPreview, setIsLoadingPreview] = useState(false);
  const [isCommitting, setIsCommitting] = useState(false);
  const [preview, setPreview] = useState<EcoPreview | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [commitSuccess, setCommitSuccess] = useState<{
    insertedRows: number;
    deletedRows: number;
    totalHh: number;
    totalUsd: number;
    mesLabel: string;
  } | null>(null);

  const buildPayload = (action: 'preview' | 'commit', b64Override?: string, sheetOverride?: string) => {
    const reducedWorkers = reducedWorkersText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    return {
      action,
      contentBase64: b64Override ?? fileBase64,
      sheetName: sheetOverride !== undefined ? sheetOverride : sheetName,
      recalcMode,
      replaceScope,
      defaultPackage: Number(defaultPackage) || 130,
      reducedPackage: Number(reducedPackage) || 112,
      reducedWorkers,
      divMonThu: Number(divMonThu) || 10,
      divFri: Number(divFri) || 8,
      divSat: Number(divSat) || 7,
      divSun: Number(divSat) || 7,
    };
  };

  const runPreview = async (b64: string, targetSheet = '') => {
    setIsLoadingPreview(true);
    setErrorMsg(null);
    setCommitSuccess(null);
    try {
      const res = await sipApiFetch('/api/horas-hombre/importar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(buildPayload('preview', b64, targetSheet)),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || `Error HTTP ${res.status}`);
      }
      setPreview(json.preview);
      setSheetName(json.preview.sheetName || '');
    } catch (e: any) {
      setPreview(null);
      setErrorMsg(e.message || 'No se pudo leer el archivo Excel.');
    } finally {
      setIsLoadingPreview(false);
    }
  };

  const [sourceType, setSourceType] = useState<'excel' | 'sheets'>('sheets');

  const runSyncSheets = async (forceRefresh = false) => {
    setIsLoadingPreview(true);
    setErrorMsg(null);
    setCommitSuccess(null);
    setSourceType('sheets');
    try {
      const reducedWorkers = reducedWorkersText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const res = await sipApiFetch('/api/horas-hombre/sync-sheets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'preview',
          forceRefresh,
          defaultPackage: Number(defaultPackage) || 130,
          reducedPackage: Number(reducedPackage) || 112,
          reducedWorkers,
          divMonThu: Number(divMonThu) || 10,
          divFri: Number(divFri) || 8,
          divSat: Number(divSat) || 7,
          divSun: Number(divSat) || 7,
          recalcMode,
          replaceScope,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || `Error HTTP ${res.status}`);
      }
      setPreview(json.preview);
      setFileName(`Google Sheets (${json.totalRawRows || 0} respuestas)`);
      setSheetName(json.preview.sheetName || 'Respuestas de formulario 1');
    } catch (e: any) {
      setPreview(null);
      setErrorMsg(e.message || 'No se pudo sincronizar desde Google Sheets.');
    } finally {
      setIsLoadingPreview(false);
    }
  };

  useEffect(() => {
    if (autoSyncSheets) {
      runSyncSheets(false);
    }
  }, [autoSyncSheets]);

  const handleFile = (file: File | undefined | null) => {
    if (!file) return;
    if (!/\.(xlsx|xlsm)$/i.test(file.name)) {
      setErrorMsg('Selecciona un archivo Excel válido (.xlsx o .xlsm).');
      return;
    }
    setSourceType('excel');
    setFileName(file.name);
    setSheetName('');
    const reader = new FileReader();
    reader.onload = () => {
      const b64 = String(reader.result || '');
      setFileBase64(b64);
      runPreview(b64, '');
    };
    reader.onerror = () => setErrorMsg('Error leyendo el archivo desde el navegador.');
    reader.readAsDataURL(file);
  };

  const handleCommit = async () => {
    if (!preview) return;
    setIsCommitting(true);
    setErrorMsg(null);
    try {
      const endpoint = sourceType === 'sheets' ? '/api/horas-hombre/sync-sheets' : '/api/horas-hombre/importar';
      const body = sourceType === 'sheets'
        ? {
            action: 'commit',
            replaceScope,
            recalcMode,
            defaultPackage: Number(defaultPackage) || 130,
            reducedPackage: Number(reducedPackage) || 112,
            reducedWorkers: reducedWorkersText.split(',').map((s) => s.trim()).filter(Boolean),
            divMonThu: Number(divMonThu) || 10,
            divFri: Number(divFri) || 8,
            divSat: Number(divSat) || 7,
            divSun: Number(divSat) || 7,
          }
        : buildPayload('commit');

      const res = await sipApiFetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || `Error HTTP ${res.status}`);
      }
      const firstM = preview.months?.[0] || { ano: 2026, mes: 'noviembre' };
      const mesCap = `${firstM.mes.charAt(0).toUpperCase()}${firstM.mes.slice(1)} ${firstM.ano}`;
      setCommitSuccess({
        insertedRows: json.commitResult?.insertedRows || preview.rowCount,
        deletedRows: json.commitResult?.deletedRows || 0,
        totalHh: preview.totalHh,
        totalUsd: preview.totalUsd,
        mesLabel: mesCap,
      });
      if (onSuccess) {
        onSuccess({
          ano: firstM.ano,
          mes: firstM.mes,
          horasHombre: json.horasHombre,
        });
      }
    } catch (e: any) {
      setErrorMsg(e.message || 'Error al guardar los registros en base de datos.');
    } finally {
      setIsCommitting(false);
    }
  };

  return (
    <div className="space-y-4">
      <input
        ref={fileInputRef}
        type="file"
        accept=".xlsx,.xlsm"
        className="hidden"
        onChange={(e) => {
          handleFile(e.target.files?.[0]);
          e.target.value = '';
        }}
      />

      {/* Regla de tarifas + Toggle editor */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs">
        <div className="text-slate-600">
          <span className="font-bold text-slate-800">Tarifario automático ECO:</span>{' '}
          <span>
            General <strong className="font-mono text-slate-900">${defaultPackage}</strong> · Especial ({' '}
            <strong className="font-mono text-slate-900">${reducedPackage}</strong> María / Birmania / Ángela) · Jornada{' '}
            <strong className="font-mono text-slate-900">÷{divMonThu}</strong> Lun–Jue,{' '}
            <strong className="font-mono text-slate-900">÷{divFri}</strong> Vie,{' '}
            <strong className="font-mono text-slate-900">÷{divSat}</strong> Sáb
          </span>
        </div>
        <button
          type="button"
          onClick={() => setShowRuleEditor((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
        >
          <SlidersHorizontal className="w-3.5 h-3.5 text-[#0f2952]" />
          {showRuleEditor ? 'Ocultar parámetros' : 'Ajustar paquetes / cálculo'}
        </button>
      </div>

      {showRuleEditor && (
        <div className="rounded-xl border border-slate-200 bg-white p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Paquete Semanal General ($)</label>
            <input
              type="number"
              value={defaultPackage}
              onChange={(e) => setDefaultPackage(Number(e.target.value))}
              className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono text-slate-900"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Paquete Semanal Especial ($)</label>
            <input
              type="number"
              value={reducedPackage}
              onChange={(e) => setReducedPackage(Number(e.target.value))}
              className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono text-slate-900"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Modo de Tarifa</label>
            <select
              value={recalcMode}
              onChange={(e) => setRecalcMode(e.target.value as 'auto' | 'formula' | 'excel')}
              className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 bg-white text-slate-900"
            >
              <option value="auto">Automático (usa Excel si trae tarifa; sino fórmula)</option>
              <option value="formula">Forzar siempre fórmula oficial ($130 / $112)</option>
              <option value="excel">Respetar siempre columnas del Excel</option>
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="block font-semibold text-slate-700 mb-1">
              Trabajadores con paquete especial (${reducedPackage}) — separados por coma
            </label>
            <input
              type="text"
              value={reducedWorkersText}
              onChange={(e) => setReducedWorkersText(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-slate-900"
            />
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Lun–Jue (h)</label>
              <input
                type="number"
                value={divMonThu}
                onChange={(e) => setDivMonThu(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-300 px-2 py-1.5 font-mono text-slate-900"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Vie (h)</label>
              <input
                type="number"
                value={divFri}
                onChange={(e) => setDivFri(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-300 px-2 py-1.5 font-mono text-slate-900"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Sáb (h)</label>
              <input
                type="number"
                value={divSat}
                onChange={(e) => setDivSat(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-300 px-2 py-1.5 font-mono text-slate-900"
              />
            </div>
          </div>
          {fileBase64 && (
            <div className="sm:col-span-2 lg:col-span-3 flex justify-end">
              <button
                type="button"
                onClick={() => runPreview(fileBase64, sheetName)}
                disabled={isLoadingPreview}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0f2952] text-white px-3 py-1.5 text-xs font-semibold hover:bg-[#193d75] cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isLoadingPreview ? 'animate-spin' : ''}`} />
                Recalcular Vista Previa
              </button>
            </div>
          )}
        </div>
      )}

      {/* Sincronización en vivo con Google Sheets */}
      <div className="rounded-xl border border-emerald-200 bg-gradient-to-r from-emerald-50 via-teal-50 to-emerald-50 p-4 text-xs shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-sm shrink-0">
              <Zap className="h-5 w-5" />
            </div>
            <div>
              <div className="font-bold text-slate-900 text-sm flex items-center gap-2">
                Google Sheets en vivo (Respuestas de formulario 1)
                <span className="inline-flex items-center rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-bold text-emerald-800 border border-emerald-200">
                  Conectado 🟢
                </span>
              </div>
              <div className="text-slate-600 text-xs mt-0.5">
                Absorbe automáticamente las respuestas del formulario en tiempo real, convierte a vertical y aplica cuentas y tarifas.
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => runSyncSheets(true)}
            disabled={isLoadingPreview || isCommitting}
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-emerald-700 cursor-pointer disabled:opacity-50 transition-all hover:shadow"
          >
            {isLoadingPreview && sourceType === 'sheets' ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <RefreshCw className="h-4 w-4" />
            )}
            {isLoadingPreview && sourceType === 'sheets' ? 'Sincronizando Sheets…' : 'Sincronizar Google Sheets en vivo'}
          </button>
        </div>
      </div>

      <div className="relative flex items-center justify-center my-1">
        <div className="absolute inset-0 flex items-center">
          <div className="w-full border-t border-slate-200"></div>
        </div>
        <div className="relative bg-white px-3 text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
          O subir archivo Excel manual
        </div>
      </div>

      {/* Dropzone */}
      <div
        onClick={() => fileInputRef.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          handleFile(e.dataTransfer.files?.[0]);
        }}
        className={`border-2 border-dashed rounded-xl ${
          compact ? 'p-5' : 'p-7'
        } text-center transition-all cursor-pointer ${
          dragOver
            ? 'border-[#0f2952] bg-blue-50/50'
            : 'border-slate-300 hover:border-[#0f2952]/70 bg-slate-50/80 hover:bg-blue-50/20'
        }`}
      >
        {isLoadingPreview ? (
          <div className="flex flex-col items-center gap-2 py-2">
            <Loader2 className="w-8 h-8 text-[#0f2952] animate-spin" />
            <div className="text-xs font-semibold text-slate-700">Analizando archivo {fileName}…</div>
          </div>
        ) : (
          <>
            <FileSpreadsheet className="w-9 h-9 text-[#0f2952] mx-auto mb-2" />
            <div className="text-xs font-bold text-slate-800">
              {fileName
                ? `Archivo cargado: ${fileName} (clic para cambiar)`
                : 'Arrastra o haz clic para subir la planilla de Mano de Obra ECO (.xlsx)'}
            </div>
            <div className="text-[11px] text-slate-500 mt-1">
              Soporta formato <strong>Horizontal crudo de ECO</strong> (Trabajador 1..N) y formato{' '}
              <strong>Base Vertical</strong> (como Octubre / Agosto).
            </div>
          </>
        )}
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800 flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
          <span>{errorMsg}</span>
        </div>
      )}

      {commitSuccess && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-900 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
            <div>
              <div className="font-bold">
                Carga aplicada en {commitSuccess.mesLabel}: {commitSuccess.insertedRows.toLocaleString('en-US')}{' '}
                registros guardados ({fmtHrs(commitSuccess.totalHh)} · {fmtUsd(commitSuccess.totalUsd)}).
              </div>
              {commitSuccess.deletedRows > 0 && (
                <div className="text-[11px] text-emerald-800 mt-0.5">
                  Se reemplazaron {commitSuccess.deletedRows.toLocaleString('en-US')} filas ECO previas del rango seleccionado.
                </div>
              )}
            </div>
          </div>
          {onGoToModulo && (
            <button
              type="button"
              onClick={onGoToModulo}
              className="rounded-lg bg-emerald-700 text-white px-3 py-1.5 text-xs font-bold hover:bg-emerald-800 cursor-pointer"
            >
              Ver en Horas Hombre (MOD)
            </button>
          )}
        </div>
      )}

      {/* Preview summary */}
      {preview && !isLoadingPreview && (
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden shadow-xs">
          <div className="bg-slate-900 text-white px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs">
              <span className="font-bold">Vista Previa de Importación</span>
              <span className="px-2 py-0.5 rounded bg-blue-500/20 text-blue-200 font-semibold text-[11px]">
                Formato: {preview.formatDetected === 'horizontal' ? 'Horizontal ECO (Unpivot)' : 'Vertical'}
              </span>
              <span className="text-slate-300 text-[11px]">
                {preview.fechaMin} → {preview.fechaMax}
              </span>
            </div>
            {preview.sheetNames.length > 1 && (
              <div className="flex items-center gap-1.5 text-xs">
                <span className="text-slate-300 text-[11px]">Hoja:</span>
                <select
                  value={sheetName}
                  onChange={(e) => {
                    const next = e.target.value;
                    setSheetName(next);
                    runPreview(fileBase64, next);
                  }}
                  className="rounded bg-slate-800 border border-slate-600 text-white px-2 py-0.5 text-[11px]"
                >
                  {preview.sheetNames.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <div className="p-4 space-y-4">
            {/* KPI preview grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                <div className="text-[10px] font-bold uppercase text-slate-500">Filas a insertar</div>
                <div className="text-base font-extrabold text-slate-900 tabular-nums">
                  {preview.rowCount.toLocaleString('en-US')}
                </div>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                <div className="text-[10px] font-bold uppercase text-slate-500">Trabajadores</div>
                <div className="text-base font-extrabold text-slate-900 tabular-nums">{preview.workersCount}</div>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                <div className="text-[10px] font-bold uppercase text-slate-500">Total Horas Hombre</div>
                <div className="text-base font-extrabold text-[#0f2952] tabular-nums">{fmtHrs(preview.totalHh)}</div>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                <div className="text-[10px] font-bold uppercase text-slate-500">Costo Total MOD</div>
                <div className="text-base font-extrabold text-emerald-700 tabular-nums">{fmtUsd(preview.totalUsd)}</div>
              </div>
            </div>

            {/* Semanas */}
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-semibold text-slate-600">Semanas detectadas:</span>
              {preview.semanas.map((s) => (
                <span
                  key={s.semana}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px]"
                >
                  <strong className="text-slate-900">Sem {s.semana}</strong>
                  <span className="text-slate-500">({s.fechaMin.slice(5)}..{s.fechaMax.slice(5)})</span>
                  <span className="font-mono font-bold text-[#0f2952]">{fmtHrs(s.hh)}</span>
                  <span className="font-mono text-emerald-700">{fmtUsd(s.usd)}</span>
                </span>
              ))}
            </div>

            {/* Existing overlap warning */}
            {(preview.existingOnSameDatesRows > 0 || preview.months.some((m) => m.existingRows > 0)) && (
              <div className="rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
                <div className="font-bold flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                  Ya existen registros ECO en base de datos para estas fechas / mes:
                </div>
                <div className="mt-1 text-[11px] space-y-0.5">
                  {preview.existingOnSameDatesRows > 0 && (
                    <div>
                      • En exactamente estas {preview.datesCount} fechas:{' '}
                      <strong>{preview.existingOnSameDatesRows.toLocaleString('en-US')} filas</strong> (
                      {fmtHrs(preview.existingOnSameDatesHh)}).
                    </div>
                  )}
                  {preview.months
                    .filter((m) => m.existingRows > 0)
                    .map((m) => (
                      <div key={`${m.ano}-${m.mes}`}>
                        • Mes completo <strong className="capitalize">{m.mes} {m.ano}</strong>:{' '}
                        <strong>{m.existingRows.toLocaleString('en-US')} filas</strong> ({fmtHrs(m.existingHh)} ·{' '}
                        {fmtUsd(m.existingUsd)}).
                      </div>
                    ))}
                </div>
              </div>
            )}

            {/* Replace scope selector */}
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-2">
              <div className="text-xs font-bold text-slate-800">¿Cómo aplicar esta carga?</div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-2 text-xs">
                <label
                  className={`rounded-lg border p-2.5 cursor-pointer transition-colors ${
                    replaceScope === 'dates'
                      ? 'border-[#0f2952] bg-blue-50/70 text-slate-900'
                      : 'border-slate-200 bg-white text-slate-600'
                  }`}
                >
                  <div className="flex items-center gap-2 font-bold">
                    <input
                      type="radio"
                      name="ecoReplaceScope"
                      checked={replaceScope === 'dates'}
                      onChange={() => setReplaceScope('dates')}
                    />
                    Solo fechas del archivo
                  </div>
                  <div className="text-[11px] mt-0.5 pl-5 text-slate-500">
                    Ideal si subes una semana nueva sin borrar semanas previas del mes.
                  </div>
                </label>

                <label
                  className={`rounded-lg border p-2.5 cursor-pointer transition-colors ${
                    replaceScope === 'month'
                      ? 'border-[#0f2952] bg-blue-50/70 text-slate-900'
                      : 'border-slate-200 bg-white text-slate-600'
                  }`}
                >
                  <div className="flex items-center gap-2 font-bold">
                    <input
                      type="radio"
                      name="ecoReplaceScope"
                      checked={replaceScope === 'month'}
                      onChange={() => setReplaceScope('month')}
                    />
                    Reemplazar todo el mes
                  </div>
                  <div className="text-[11px] mt-0.5 pl-5 text-slate-500">
                    Ideal para el consolidado de cierre completo del mes ECO.
                  </div>
                </label>

                <label
                  className={`rounded-lg border p-2.5 cursor-pointer transition-colors ${
                    replaceScope === 'append'
                      ? 'border-[#0f2952] bg-blue-50/70 text-slate-900'
                      : 'border-slate-200 bg-white text-slate-600'
                  }`}
                >
                  <div className="flex items-center gap-2 font-bold">
                    <input
                      type="radio"
                      name="ecoReplaceScope"
                      checked={replaceScope === 'append'}
                      onChange={() => setReplaceScope('append')}
                    />
                    Agregar sin borrar
                  </div>
                  <div className="text-[11px] mt-0.5 pl-5 text-slate-500">
                    Añade las filas sin eliminar registros previos.
                  </div>
                </label>
              </div>
            </div>

            {/* Sample rows */}
            <div className="overflow-x-auto border border-slate-200 rounded-lg">
              <table className="w-full text-[11px] border-collapse">
                <thead>
                  <tr className="bg-slate-100 text-slate-700 font-bold border-b border-slate-200">
                    <th className="py-1.5 px-2.5 text-left">Fecha</th>
                    <th className="py-1.5 px-2.5 text-center">Sem</th>
                    <th className="py-1.5 px-2.5 text-left">Trabajador</th>
                    <th className="py-1.5 px-2.5 text-left">Cuenta Aux / Cód</th>
                    <th className="py-1.5 px-2.5 text-left">Descripción Oficial</th>
                    <th className="py-1.5 px-2.5 text-left">Tipo Equipo</th>
                    <th className="py-1.5 px-2.5 text-right">Hrs</th>
                    <th className="py-1.5 px-2.5 text-right">Tarifa ($/hr)</th>
                    <th className="py-1.5 px-2.5 text-right">Total USD</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {preview.sampleRows.map((r, i) => (
                    <tr key={i} className="hover:bg-slate-50">
                      <td className="py-1.5 px-2.5 font-mono text-slate-700">{r.fecha}</td>
                      <td className="py-1.5 px-2.5 text-center text-slate-600">{r.semana}</td>
                      <td className="py-1.5 px-2.5 font-semibold text-slate-900">{r.trabajador}</td>
                      <td className="py-1.5 px-2.5 font-mono text-slate-700">
                        <span className="font-semibold">{r.cuenta_aux || '—'}</span>
                        {r.codigo && r.codigo !== r.cuenta_aux && (
                          <span className="ml-1 text-[10px] text-slate-400">({r.codigo})</span>
                        )}
                      </td>
                      <td className="py-1.5 px-2.5 text-slate-800 max-w-[240px] truncate" title={r.datos_descripcion || ''}>
                        {r.datos_descripcion || '—'}
                      </td>
                      <td className="py-1.5 px-2.5 text-slate-600 whitespace-nowrap">{r.tipo_equipo}</td>
                      <td className="py-1.5 px-2.5 text-right font-mono">{r.horas}</td>
                      <td className="py-1.5 px-2.5 text-right font-mono text-slate-600">{r.tarifa.toFixed(4)}</td>
                      <td className="py-1.5 px-2.5 text-right font-mono font-bold text-slate-900">
                        {fmtUsd(r.total_usd)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {preview.warnings.length > 0 && (
              <div className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                <strong>Observaciones ({preview.warnings.length}):</strong> {preview.warnings.slice(0, 3).join(' · ')}
              </div>
            )}

            {/* Commit action */}
            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setPreview(null);
                  setFileBase64('');
                  setFileName('');
                  setCommitSuccess(null);
                }}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                Limpiar
              </button>
              <button
                type="button"
                onClick={handleCommit}
                disabled={isCommitting}
                className="inline-flex items-center gap-2 rounded-lg bg-[#0f2952] text-white px-4 py-2 text-xs font-bold hover:bg-[#193d75] cursor-pointer disabled:opacity-50 shadow-xs"
              >
                {isCommitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                Confirmar e Importar {preview.rowCount.toLocaleString('en-US')} filas
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
