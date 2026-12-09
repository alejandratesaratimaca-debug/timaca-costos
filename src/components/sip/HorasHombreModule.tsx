import { formatLocaleVE } from '../../utils/formato';
import { sipApiFetch } from '../../lib/sipStaticApi';
import React, { useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  Calendar,
  ChevronDown,
  ChevronRight,
  Clock,
  Download,
  ExternalLink,
  HardHat,
  RefreshCw,
  Search,
  Upload,
  Users,
  Zap,
} from 'lucide-react';
import EcoImportPanel from './EcoImportPanel';

export interface HorasHombreWorkerEquipo {
  cuenta_aux: string;
  descripcion: string;
  hh: number;
  costoUsd: number;
}

export interface HorasHombreCategoryWorker {
  nombre: string;
  esExterno: boolean;
  hh: number;
  pctCategoria: number;
  tarifaPromedio: number;
  costoUsd: number;
  semanas: Record<string, number>;
  equipos: HorasHombreWorkerEquipo[];
}

export interface HorasHombreCategoria {
  grupo: string;
  categoria: string;
  clasificacion: string;
  trabajadoresCount: number;
  equiposCount: number;
  hh: number;
  pctHh: number;
  tarifaPromedio: number;
  costoUsd: number;
  trabajadores: HorasHombreCategoryWorker[];
}

export interface HorasHombreSeccion {
  key: string;
  label: string;
  categorias: HorasHombreCategoria[];
}

export interface HorasHombreSemanaCat {
  grupo: string;
  categoria: string;
  hh: number;
  costoUsd: number;
  trabajadoresCount: number;
}

export interface HorasHombreSemana {
  key: string;
  semana: number;
  label: string;
  fechaDesde: string;
  fechaHasta: string;
  trabajadoresCount: number;
  hh: number;
  pctHh: number;
  tarifaPromedio: number;
  costoUsd: number;
  categorias: HorasHombreSemanaCat[];
}

export interface HorasHombreWorkerCat {
  grupo: string;
  categoria: string;
  hh: number;
  costoUsd: number;
}

export interface HorasHombreWorker {
  nombre: string;
  cargo: string;
  esExterno: boolean;
  hh: number;
  pctHh: number;
  tarifaPromedio: number;
  costoUsd: number;
  equiposCount: number;
  categoriasCount: number;
  semanas: Record<string, number>;
  categorias: HorasHombreWorkerCat[];
}

export interface HorasHombreIntervencion {
  id?: number;
  fecha: string;
  diaSemana: string;
  semana: number;
  codigo: string;
  cuenta_aux: string;
  datos_descripcion?: string;
  descripcion: string;
  tipo_equipo: string;
  area?: string;
  componentes?: string;
  motivo?: string;
  tipo_costo?: string;
  trabajador: string;
  cargo: string;
  hh: number;
  paquete_semanal?: number;
  tarifa: number;
  total_usd: number;
}

export interface HorasHombreFechaGroup {
  fecha: string;
  diaSemana: string;
  totalHh: number;
  totalUsd: number;
  trabajadoresCount: number;
  intervenciones: HorasHombreIntervencion[];
}

export interface HorasHombreSemanaDetalle {
  semana: number;
  label: string;
  fechaDesde: string;
  fechaHasta: string;
  totalHh: number;
  totalUsd: number;
  trabajadoresCount: number;
  fechas: HorasHombreFechaGroup[];
}

export interface HorasHombreData {
  ano: number;
  selectedMes: string;
  selectedMesNombre: string;
  hasData: boolean;
  maxFecha?: string;
  kpis: {
    trabajadoresTotal: number;
    hhTotal: number;
    costoTotalMod: number;
    tarifaPromedio: number;
    externoHh: number;
    externoUsd: number;
    maxFecha?: string;
  };
  secciones: HorasHombreSeccion[];
  semanas: HorasHombreSemana[];
  trabajadores: HorasHombreWorker[];
  fechasDetalle?: HorasHombreSemanaDetalle[];
  registrosDetalle?: HorasHombreIntervencion[];
  mesesDisponibles: Array<{ key: string; label: string; nombre: string; hh: number }>;
}

interface Props {
  data: HorasHombreData | null;
  loading: boolean;
  selectedAno: string;
  selectedMes: string;
  onChangeAno: (ano: string) => void;
  onChangeMes: (mes: string) => void;
  onRefresh: () => void;
  onDrillDown: (params: { mes?: string; tipo?: string; cta?: string; tipoEquipo?: string }) => void;
  onEcoImported?: (result: { ano: number; mes: string; horasHombre?: HorasHombreData }) => void;
  onGoToCargas?: () => void;
}

const fmtHrs = (val: number | undefined | null) =>
  `${formatLocaleVE(Math.round(Number(val || 0)))} Hrs`;

const fmtInt = (val: number | undefined | null) =>
  formatLocaleVE(Math.round(Number(val || 0)));

const fmtRate = (val: number | undefined | null) =>
  formatLocaleVE(Number(val || 0), { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const fmtUsd = (val: number | undefined | null, decimals = 0) =>
  `$${formatLocaleVE(Number(val || 0), {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}`;

export default function HorasHombreModule({
  data,
  loading,
  selectedAno,
  selectedMes,
  onChangeAno,
  onChangeMes,
  onRefresh,
  onDrillDown,
  onEcoImported,
  onGoToCargas,
}: Props) {
  const [expandedCats, setExpandedCats] = useState<Record<string, boolean>>({});
  const [selectedWeekKey, setSelectedWeekKey] = useState<string | null>(null);
  const [workerSearch, setWorkerSearch] = useState('');
  const [workerCatFilter, setWorkerCatFilter] = useState<string>('TODAS');
  const [showImporter, setShowImporter] = useState(false);
  const [autoSyncSheets, setAutoSyncSheets] = useState(false);
  const [isSyncingLiveNow, setIsSyncingLiveNow] = useState(false);
  const [liveSyncMsg, setLiveSyncMsg] = useState<{ type: 'ok' | 'error'; text: string } | null>(null);

  const handleSyncLiveNow = async () => {
    setIsSyncingLiveNow(true);
    setLiveSyncMsg(null);
    try {
      const resp = await sipApiFetch('/api/horas-hombre/sync-live-now', { method: 'POST' });
      const res = await resp.json();
      if (res.success) {
        setLiveSyncMsg({
          type: 'ok',
          text: `✓ Sincronizado en tiempo real con Google Sheets (+${res.result?.insertedRows || 0} registros actualizados).`
        });
        onRefresh();
      } else {
        setLiveSyncMsg({
          type: 'error',
          text: `Error al sincronizar: ${res.error || 'No se pudo conectar a Google Sheets'}`
        });
      }
    } catch (err: any) {
      setLiveSyncMsg({
        type: 'error',
        text: `Error de conexión: ${err.message}`
      });
    } finally {
      setIsSyncingLiveNow(false);
      setTimeout(() => setLiveSyncMsg(null), 8000);
    }
  };

  const allCategoryNames = useMemo(() => {
    if (!data) return [];
    const list: string[] = [];
    for (const sec of data.secciones) {
      for (const cat of sec.categorias) {
        if (!list.includes(cat.categoria)) list.push(cat.categoria);
      }
    }
    return list;
  }, [data]);

  const maxWeekHh = useMemo(() => {
    if (!data || !data.semanas.length) return 1;
    return Math.max(...data.semanas.map((w) => w.hh), 1);
  }, [data]);

  const filteredWorkers = useMemo(() => {
    if (!data) return [];
    const q = workerSearch.trim().toLowerCase();
    return data.trabajadores.filter((w) => {
      if (workerCatFilter !== 'TODAS') {
        const hasCat = w.categorias.some((c) => c.categoria === workerCatFilter);
        if (!hasCat) return false;
      }
      if (!q) return true;
      if (w.nombre.toLowerCase().includes(q)) return true;
      return w.categorias.some((c) => c.categoria.toLowerCase().includes(q));
    });
  }, [data, workerSearch, workerCatFilter]);

  const toggleCat = (catKey: string) => {
    setExpandedCats((prev) => ({ ...prev, [catKey]: !prev[catKey] }));
  };

  const expandAllCats = () => {
    if (!data) return;
    const anyCollapsed = data.secciones.some((s) =>
      s.categorias.some((c) => !expandedCats[`${s.key}-${c.categoria}`])
    );
    if (!anyCollapsed) {
      setExpandedCats({});
      return;
    }
    const next: Record<string, boolean> = {};
    for (const s of data.secciones) {
      for (const c of s.categorias) next[`${s.key}-${c.categoria}`] = true;
    }
    setExpandedCats(next);
  };

  const handleExportExcel = () => {
    if (!data) return;
    const wb = XLSX.utils.book_new();

    const catRows: Array<Record<string, string | number>> = [];
    for (const sec of data.secciones) {
      for (const cat of sec.categorias) {
        catRows.push({
          Sección: sec.label,
          'Tipo de Equipo / Categoría': cat.categoria,
          'Cant. Trabajadores': cat.trabajadoresCount,
          'Equipos / Cuentas': cat.equiposCount,
          'Total HH (Hrs)': cat.hh,
          'Tarifa Promedio ($/Hr)': cat.tarifaPromedio,
          'Costo Total MOD ($)': cat.costoUsd,
        });
      }
    }
    catRows.push({
      Sección: 'TOTAL GENERAL',
      'Tipo de Equipo / Categoría': 'TOTAL MES',
      'Cant. Trabajadores': data.kpis.trabajadoresTotal,
      'Equipos / Cuentas': '',
      'Total HH (Hrs)': data.kpis.hhTotal,
      'Tarifa Promedio ($/Hr)': data.kpis.tarifaPromedio,
      'Costo Total MOD ($)': data.kpis.costoTotalMod,
    });
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(catRows), 'Resumen Categorías');

    const semRows: Array<Record<string, string | number>> = data.semanas.map((s) => ({
      Semana: `Sem. ${s.semana}`,
      Periodo: s.label,
      Desde: s.fechaDesde,
      Hasta: s.fechaHasta,
      'Cant. Trabajadores': s.trabajadoresCount,
      'Horas Trabajadas (HH)': s.hh,
      '% Mes': `${s.pctHh}%`,
      'Tarifa Promedio ($/Hr)': s.tarifaPromedio,
      'Costo MOD ($)': s.costoUsd,
    }));
    semRows.push({
      Semana: 'TOTAL',
      Periodo: 'Total general',
      Desde: '',
      Hasta: '',
      'Cant. Trabajadores': data.kpis.trabajadoresTotal,
      'Horas Trabajadas (HH)': data.kpis.hhTotal,
      '% Mes': '100%',
      'Tarifa Promedio ($/Hr)': data.kpis.tarifaPromedio,
      'Costo MOD ($)': data.kpis.costoTotalMod,
    });
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(semRows), 'Horas por Semana');

    const workerRows = data.trabajadores.map((w) => {
      const obj: Record<string, string | number> = {
        Trabajador: w.nombre,
        Tipo: w.esExterno ? 'Externo' : 'Personal Propio',
      };
      for (const s of data.semanas) {
        obj[s.label] = w.semanas[s.key] || 0;
      }
      obj['Total HH (Hrs)'] = w.hh;
      obj['% Total'] = `${w.pctHh}%`;
      obj['Tarifa Prom. ($/Hr)'] = w.tarifaPromedio;
      obj['Costo MOD ($)'] = w.costoUsd;
      obj['Categorías'] = w.categorias.map((c) => `${c.categoria} (${Math.round(c.hh)}h)`).join(', ');
      return obj;
    });
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(workerRows), 'Detalle Trabajadores');

    XLSX.writeFile(wb, `Mano_Obra_Directa_${data.selectedMesNombre}_${data.ano}.xlsx`);
  };

  if (loading && !data) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-12 text-center shadow-xs">
        <RefreshCw className="w-8 h-8 text-[#0f2952] animate-spin mx-auto mb-3" />
        <p className="text-sm font-semibold text-slate-700">
          Cargando Mano de Obra Directa y Horas Hombre...
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5 animate-fadeIn">
      {/* HEADER BAR */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-[#0f2952] text-white shadow-xs">
            <HardHat className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg sm:text-xl font-black text-slate-900 tracking-tight">
              Mano de Obra Directa – {data?.selectedMesNombre || 'Octubre'} {data?.ano || selectedAno}
            </h2>
            <p className="text-xs text-slate-500 flex flex-wrap items-center gap-2">
              <span>Control de Horas Hombre (HH), personal por categoría y evolutivo semanal</span>
              {(data?.maxFecha || data?.kpis?.maxFecha) && (
                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 mr-1.5 animate-pulse"></span>
                  Datos en vivo hasta: {data?.maxFecha || data?.kpis?.maxFecha}
                </span>
              )}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5">
            <Calendar className="w-3.5 h-3.5 text-slate-500" />
            <select
              value={selectedAno}
              onChange={(e) => onChangeAno(e.target.value)}
              className="bg-transparent text-xs font-bold text-slate-800 focus:outline-none cursor-pointer"
            >
              <option value="2026">2026</option>
              <option value="2025">2025</option>
            </select>
          </div>

          <select
            value={selectedMes === 'todos' ? 'octubre' : selectedMes}
            onChange={(e) => onChangeMes(e.target.value)}
            className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 text-xs font-bold text-slate-800 focus:outline-none cursor-pointer"
          >
            {(data?.mesesDisponibles || []).length > 0 ? (
              data!.mesesDisponibles.map((m) => (
                <option key={m.key} value={m.key}>
                  {m.nombre} {m.hh > 0 ? `(${formatLocaleVE(Math.round(m.hh))} Hrs)` : '(Sin HH)'}
                </option>
              ))
            ) : (
              <>
                <option value="agosto">Agosto</option>
                <option value="septiembre">Septiembre</option>
                <option value="octubre">Octubre</option>
                <option value="noviembre">Noviembre</option>
              </>
            )}
          </select>

          <button
            type="button"
            onClick={onRefresh}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Actualizar
          </button>

          <button
            type="button"
            onClick={handleSyncLiveNow}
            disabled={isSyncingLiveNow}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold shadow-xs cursor-pointer transition-colors"
            title="Conectar a Google Sheets y actualizar los datos en tiempo real a SQLite"
          >
            <Zap className={`w-3.5 h-3.5 fill-current ${isSyncingLiveNow ? 'animate-spin' : ''}`} />
            {isSyncingLiveNow ? 'Sincronizando...' : 'Sincronizar Google Sheets'}
          </button>

          <button
            type="button"
            onClick={() => {
              setAutoSyncSheets(false);
              setShowImporter((v) => !v);
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
              showImporter && !autoSyncSheets
                ? 'border-[#0f2952] bg-blue-50 text-[#0f2952]'
                : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
            }`}
          >
            <Upload className="w-3.5 h-3.5" />
            {showImporter ? 'Cerrar Panel' : 'Subir Excel ECO'}
          </button>

          <button
            type="button"
            onClick={handleExportExcel}
            disabled={!data || !data.hasData}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0f2952] hover:bg-[#163a72] disabled:opacity-40 text-white text-xs font-bold cursor-pointer transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            Exportar Excel
          </button>
        </div>
      </div>

      {liveSyncMsg && (
        <div
          className={`px-4 py-2.5 rounded-xl border text-xs font-semibold flex items-center justify-between ${
            liveSyncMsg.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          <span>{liveSyncMsg.text}</span>
          <button
            type="button"
            onClick={() => setLiveSyncMsg(null)}
            className="text-slate-400 hover:text-slate-600 text-xs ml-3 font-bold cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {showImporter && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs">
          <div className="flex items-center justify-between pb-3 mb-3 border-b border-slate-200">
            <div className="font-bold text-sm text-slate-900 flex items-center gap-2">
              <Zap className="w-4 h-4 text-emerald-600" />
              Carga y Sincronización de Horas Hombre (ECO)
            </div>
            <button
              type="button"
              onClick={() => {
                setShowImporter(false);
                setAutoSyncSheets(false);
              }}
              className="text-xs font-semibold text-slate-500 hover:text-slate-800 cursor-pointer"
            >
              ✕ Cerrar
            </button>
          </div>
          <EcoImportPanel
            compact
            autoSyncSheets={autoSyncSheets}
            onSuccess={(res) => {
              setShowImporter(false);
              setAutoSyncSheets(false);
              if (onEcoImported) onEcoImported(res);
              else onRefresh();
            }}
          />
        </div>
      )}

      {!data || !data.hasData ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center shadow-xs">
          <Clock className="w-12 h-12 text-slate-300 mx-auto mb-3" />
          <div className="text-base font-bold text-slate-800">
            Sin registros de Horas Hombre (ECO) cargados para {data?.selectedMesNombre || selectedMes} {data?.ano || selectedAno}
          </div>
          <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
            Puedes sincronizar directamente las respuestas de Google Sheets en vivo con un solo clic, o subir un archivo Excel.
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => {
                setAutoSyncSheets(true);
                setShowImporter(true);
              }}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm cursor-pointer transition-all hover:shadow"
            >
              <Zap className="w-4 h-4 fill-current" />
              Sincronizar Google Sheets en vivo
            </button>
            <button
              type="button"
              onClick={() => {
                setAutoSyncSheets(false);
                setShowImporter(true);
              }}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer transition-colors"
            >
              <Upload className="w-4 h-4" />
              Subir archivo Excel (.xlsx)
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* 3 KPI CARDS (EXACTAS AL INFORME) */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 max-w-5xl mx-auto">
            <div className="bg-white border-2 border-[#0f2952] border-t-[6px] rounded-xl p-4 text-center shadow-xs">
              <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-600">
                N° DE TRABAJADORES
              </div>
              <div className="text-3xl sm:text-4xl font-black text-slate-900 mt-1 tracking-tight tabular-nums">
                {data.kpis.trabajadoresTotal}
              </div>
              <div className="text-[10px] text-slate-500 font-medium mt-1">
                Personal propio activo en el mes
                {data.kpis.externoHh > 0 ? ` (+${Math.round(data.kpis.externoHh)} Hrs externo)` : ''}
              </div>
            </div>

            <div className="bg-white border-2 border-[#0f2952] border-t-[6px] rounded-xl p-4 text-center shadow-xs">
              <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-600">
                HORAS HOMBRES TOTALES
              </div>
              <div className="text-3xl sm:text-4xl font-black text-slate-900 mt-1 tracking-tight tabular-nums">
                {fmtHrs(data.kpis.hhTotal)}
              </div>
              <div className="text-[10px] text-slate-500 font-medium mt-1">
                Acumulado de {data.semanas.length} semanas del mes
              </div>
            </div>

            <div className="bg-white border-2 border-[#0f2952] border-t-[6px] rounded-xl p-4 text-center shadow-xs">
              <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-600">
                COSTO TOTAL MOD
              </div>
              <div className="text-3xl sm:text-4xl font-black text-slate-900 mt-1 tracking-tight tabular-nums">
                {fmtUsd(data.kpis.costoTotalMod, 0)}
              </div>
              <div className="text-[10px] text-slate-500 font-medium mt-1 tabular-nums">
                Tarifa promedio: ${fmtRate(data.kpis.tarifaPromedio)} / hr
              </div>
            </div>
          </div>

          {/* BLOQUE PRINCIPAL: TABLA POR CATEGORÍA (IZQ) + EVOLUTIVO & TABLA SEMANAL (DER) */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
            {/* TABLA POR TIPO DE EQUIPO / CATEGORÍA */}
            <div className="xl:col-span-7 bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
              <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-900">
                    Distribución por Tipo de Equipo / Categoría
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Haz clic en cualquier categoría para ver las personas que trabajaron y sus horas
                  </p>
                </div>
                <button
                  type="button"
                  onClick={expandAllCats}
                  className="px-2.5 py-1 rounded-md border border-slate-300 bg-white hover:bg-slate-100 text-[11px] font-semibold text-slate-700 cursor-pointer transition-colors"
                >
                  {data.secciones.some((s) => s.categorias.some((c) => !expandedCats[`${s.key}-${c.categoria}`]))
                    ? 'Ver personas en todas'
                    : 'Colapsar detalle'}
                </button>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="bg-[#0f2952] text-white text-[10.5px] uppercase tracking-wide">
                      <th className="py-2.5 px-3 text-left font-extrabold">TIPO DE EQUIPO</th>
                      <th className="py-2.5 px-2.5 text-center font-extrabold leading-tight">
                        CANT.<br />TRABAJADORES
                      </th>
                      <th className="py-2.5 px-3 text-right font-extrabold">TOTAL HH</th>
                      <th className="py-2.5 px-2.5 text-right font-extrabold leading-tight">
                        TARIFA PROMEDIO<br />($/HR)
                      </th>
                      <th className="py-2.5 px-3 text-right font-extrabold leading-tight">
                        COSTO TOTAL<br />MOD ($)
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.secciones.map((sec) => (
                      <React.Fragment key={sec.key}>
                        <tr className="bg-slate-100 border-t border-b border-slate-300">
                          <td colSpan={5} className="py-1.5 px-3 text-[11px] font-extrabold uppercase text-slate-900">
                            {sec.label}
                          </td>
                        </tr>
                        {sec.categorias.map((cat) => {
                          const catKey = `${sec.key}-${cat.categoria}`;
                          const isOpen = Boolean(expandedCats[catKey]);
                          return (
                            <React.Fragment key={catKey}>
                              <tr
                                onClick={() => toggleCat(catKey)}
                                title={`Clic para ver los ${cat.trabajadoresCount} trabajadores de ${cat.categoria}`}
                                className={`border-b border-slate-100 cursor-pointer transition-colors ${
                                  isOpen ? 'bg-blue-50/60' : 'hover:bg-slate-50'
                                }`}
                              >
                                <td className="py-1.5 px-3 font-semibold text-slate-800">
                                  <div className="flex items-center gap-1.5">
                                    {isOpen ? (
                                      <ChevronDown className="w-3.5 h-3.5 text-[#0f2952] shrink-0" />
                                    ) : (
                                      <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                    )}
                                    <span>{cat.categoria}</span>
                                  </div>
                                </td>
                                <td className="py-1.5 px-2.5 text-center tabular-nums font-semibold text-slate-700">
                                  {cat.trabajadoresCount}
                                </td>
                                <td className="py-1.5 px-3 text-right tabular-nums font-bold text-slate-900">
                                  {fmtHrs(cat.hh)}
                                </td>
                                <td className="py-1.5 px-2.5 text-right tabular-nums text-slate-700">
                                  {fmtRate(cat.tarifaPromedio)}
                                </td>
                                <td className="py-1.5 px-3 text-right tabular-nums font-bold text-slate-900">
                                  {fmtInt(cat.costoUsd)}
                                </td>
                              </tr>

                              {isOpen && (
                                <tr className="bg-slate-50/90 border-b border-slate-200">
                                  <td colSpan={5} className="px-4 py-2.5">
                                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                                      <div className="text-[10.5px] font-bold uppercase text-[#0f2952] flex items-center gap-1.5">
                                        <Users className="w-3.5 h-3.5" />
                                        Trabajadores en {cat.categoria} ({cat.trabajadoresCount} personas · {fmtHrs(cat.hh)})
                                      </div>
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          onDrillDown({
                                            mes: data.selectedMes,
                                            tipo: 'Mano de Obra Directa ECO',
                                            tipoEquipo: cat.categoria,
                                          });
                                        }}
                                        className="inline-flex items-center gap-1 text-[10px] font-bold text-blue-700 hover:text-blue-900 cursor-pointer"
                                      >
                                        Ver registros en Sábana Master <ExternalLink className="w-3 h-3" />
                                      </button>
                                    </div>

                                    <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
                                      <table className="w-full text-[11px] border-collapse">
                                        <thead>
                                          <tr className="bg-slate-100 text-slate-600 border-b border-slate-200 text-[10px] uppercase">
                                            <th className="py-1.5 px-2.5 text-left font-bold">Trabajador</th>
                                            {data.semanas.map((s) => (
                                              <th key={s.key} className="py-1.5 px-2 text-right font-bold whitespace-nowrap">
                                                {s.label}
                                              </th>
                                            ))}
                                            <th className="py-1.5 px-2.5 text-right font-bold">HH</th>
                                            <th className="py-1.5 px-2 text-right font-bold">% Cat.</th>
                                            <th className="py-1.5 px-2.5 text-right font-bold">MOD ($)</th>
                                          </tr>
                                        </thead>
                                        <tbody>
                                          {cat.trabajadores.map((w) => (
                                            <tr key={w.nombre} className="border-b border-slate-100 last:border-b-0">
                                              <td className="py-1.5 px-2.5">
                                                <div className="font-semibold text-slate-800 flex items-center gap-1.5">
                                                  <span>{w.nombre}</span>
                                                  {w.esExterno && (
                                                    <span className="px-1.5 py-0.2 rounded bg-amber-100 text-amber-800 text-[9px] font-bold">
                                                      Externo
                                                    </span>
                                                  )}
                                                </div>
                                                <div className="flex flex-wrap gap-1 mt-0.5">
                                                  {w.equipos.slice(0, 4).map((eq) => (
                                                    <button
                                                      key={eq.cuenta_aux}
                                                      type="button"
                                                      title={`${eq.cuenta_aux} — ${eq.descripcion}: ${eq.hh} Hrs`}
                                                      onClick={(e) => {
                                                        e.stopPropagation();
                                                        onDrillDown({
                                                          mes: data.selectedMes,
                                                          tipo: 'Mano de Obra Directa ECO',
                                                          cta: eq.cuenta_aux,
                                                        });
                                                      }}
                                                      className="px-1.5 py-0.2 rounded bg-slate-100 hover:bg-blue-100 text-[#0f2952] font-mono text-[9.5px] cursor-pointer"
                                                    >
                                                      {eq.cuenta_aux} ({Math.round(eq.hh)}h)
                                                    </button>
                                                  ))}
                                                  {w.equipos.length > 4 && (
                                                    <span className="text-[9.5px] text-slate-400">
                                                      +{w.equipos.length - 4} equipos
                                                    </span>
                                                  )}
                                                </div>
                                              </td>
                                              {data.semanas.map((s) => {
                                                const wh = w.semanas[s.key] || 0;
                                                return (
                                                  <td key={s.key} className="py-1.5 px-2 text-right tabular-nums text-slate-600">
                                                    {wh > 0 ? Math.round(wh) : '-'}
                                                  </td>
                                                );
                                              })}
                                              <td className="py-1.5 px-2.5 text-right tabular-nums font-bold text-[#0f2952]">
                                                {Math.round(w.hh)} Hrs
                                              </td>
                                              <td className="py-1.5 px-2 text-right tabular-nums text-slate-500">
                                                {w.pctCategoria.toFixed(1)}%
                                              </td>
                                              <td className="py-1.5 px-2.5 text-right tabular-nums font-semibold text-slate-800">
                                                {fmtUsd(w.costoUsd, 2)}
                                              </td>
                                            </tr>
                                          ))}
                                        </tbody>
                                      </table>
                                    </div>
                                  </td>
                                </tr>
                              )}
                            </React.Fragment>
                          );
                        })}
                      </React.Fragment>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="bg-slate-100 border-t-2 border-slate-900 font-black text-slate-900">
                      <td className="py-2.5 px-3 uppercase">Total</td>
                      <td className="py-2.5 px-2.5 text-center tabular-nums">{data.kpis.trabajadoresTotal}</td>
                      <td className="py-2.5 px-3 text-right tabular-nums">{fmtHrs(data.kpis.hhTotal)}</td>
                      <td className="py-2.5 px-2.5 text-right tabular-nums">{fmtRate(data.kpis.tarifaPromedio)}</td>
                      <td className="py-2.5 px-3 text-right tabular-nums">{fmtInt(data.kpis.costoTotalMod)}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>

            {/* DERECHA: EVOLUTIVO SEMANAL (GRÁFICA DE BARRAS + TABLA POR SEMANA, SIN ANÁLISIS TEXTUAL) */}
            <div className="xl:col-span-5 space-y-4">
              {/* GRÁFICA EVOLUTIVO MANO DE OBRA DIRECTA */}
              <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs">
                <h3 className="text-sm font-black uppercase tracking-wide text-slate-900 text-center mb-5">
                  EVOLUTIVO MANO DE OBRA DIRECTA
                </h3>

                <div className="h-60 flex items-end justify-around gap-3 pt-7 pb-1 px-2 border-b border-slate-300">
                  {data.semanas.map((sem) => {
                    const barHeightPct = Math.max((sem.hh / maxWeekHh) * 100, 6);
                    const isSelected = selectedWeekKey === sem.key;
                    return (
                      <button
                        key={sem.key}
                        type="button"
                        onClick={() => setSelectedWeekKey((prev) => (prev === sem.key ? null : sem.key))}
                        title={`${sem.label} (${sem.fechaDesde} a ${sem.fechaHasta}): ${fmtHrs(sem.hh)} · ${sem.trabajadoresCount} trabajadores`}
                        className="flex-1 h-full flex flex-col items-center justify-end group cursor-pointer focus:outline-none"
                      >
                        <span className="text-xs font-extrabold text-slate-800 mb-1.5 tabular-nums group-hover:text-[#0f2952]">
                          {fmtInt(sem.hh)}
                        </span>
                        <div className="w-full max-w-[54px] flex-1 flex items-end justify-center">
                          <div
                            className={`w-full rounded-t-sm transition-all duration-300 ${
                              isSelected
                                ? 'bg-[#0e7490] ring-2 ring-cyan-300'
                                : 'bg-[#0f2952] group-hover:bg-[#19407d]'
                            }`}
                            style={{ height: `${barHeightPct}%` }}
                          />
                        </div>
                      </button>
                    );
                  })}
                </div>
                <div className="flex items-start justify-around gap-3 px-2 pt-2">
                  {data.semanas.map((sem) => (
                    <div
                      key={sem.key}
                      className={`flex-1 text-center text-[11px] font-semibold ${
                        selectedWeekKey === sem.key ? 'text-[#0e7490] font-bold' : 'text-slate-600'
                      }`}
                    >
                      {sem.label}
                    </div>
                  ))}
                </div>
              </div>

              {/* TABLA POR SEMANA (COMO LA FOTO 2 DEL EXCEL) */}
              <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
                <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
                  <div>
                    <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-900">
                      Horas Trabajadas por Semana
                    </h4>
                    <p className="text-[11px] text-slate-500">
                      Haz clic en una semana para ver qué categorías se trabajaron
                    </p>
                  </div>
                  {selectedWeekKey && (
                    <button
                      type="button"
                      onClick={() => setSelectedWeekKey(null)}
                      className="text-[11px] font-semibold text-blue-700 hover:underline cursor-pointer"
                    >
                      Limpiar selección
                    </button>
                  )}
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-xs border-collapse">
                    <thead>
                      <tr className="bg-[#0f2952] text-white text-[10.5px] uppercase">
                        <th className="py-2 px-3 text-left font-bold">Semana</th>
                        <th className="py-2 px-2 text-center font-bold">Trab.</th>
                        <th className="py-2 px-3 text-right font-bold">Horas Trabajadas</th>
                        <th className="py-2 px-2 text-right font-bold">% Mes</th>
                        <th className="py-2 px-3 text-right font-bold">Costo MOD</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.semanas.map((sem) => {
                        const isOpen = selectedWeekKey === sem.key;
                        return (
                          <React.Fragment key={sem.key}>
                            <tr
                              onClick={() => setSelectedWeekKey((prev) => (prev === sem.key ? null : sem.key))}
                              className={`border-b border-slate-100 cursor-pointer transition-colors ${
                                isOpen ? 'bg-cyan-50/70 font-semibold' : 'hover:bg-slate-50'
                              }`}
                            >
                              <td className="py-2 px-3 text-slate-800">
                                <div className="flex items-center gap-1.5 font-semibold">
                                  {isOpen ? (
                                    <ChevronDown className="w-3.5 h-3.5 text-[#0e7490] shrink-0" />
                                  ) : (
                                    <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                  )}
                                  <span>{sem.label}</span>
                                </div>
                              </td>
                              <td className="py-2 px-2 text-center tabular-nums text-slate-600">
                                {sem.trabajadoresCount}
                              </td>
                              <td className="py-2 px-3 text-right tabular-nums font-bold text-slate-900">
                                {fmtInt(sem.hh)}
                              </td>
                              <td className="py-2 px-2 text-right tabular-nums text-slate-600">
                                {sem.pctHh.toFixed(1)}%
                              </td>
                              <td className="py-2 px-3 text-right tabular-nums font-semibold text-slate-800">
                                {fmtUsd(sem.costoUsd, 0)}
                              </td>
                            </tr>
                            {isOpen && (
                              <tr className="bg-slate-50 border-b border-slate-200">
                                <td colSpan={5} className="px-4 py-2.5">
                                  <div className="text-[10px] font-bold uppercase text-slate-600 mb-1.5">
                                    Categorías trabajadas {sem.label} ({sem.fechaDesde} al {sem.fechaHasta}):
                                  </div>
                                  <div className="flex flex-wrap gap-1.5">
                                    {sem.categorias.map((c) => (
                                      <span
                                        key={`${c.grupo}-${c.categoria}`}
                                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white border border-slate-200 text-[10.5px]"
                                      >
                                        <span className="font-semibold text-slate-700">{c.categoria}:</span>
                                        <span className="font-bold text-[#0f2952] tabular-nums">{fmtInt(c.hh)} Hrs</span>
                                        <span className="text-slate-400">({c.trabajadoresCount} pers.)</span>
                                      </span>
                                    ))}
                                  </div>
                                </td>
                              </tr>
                            )}
                          </React.Fragment>
                        );
                      })}
                    </tbody>
                    <tfoot>
                      <tr className="bg-slate-100 border-t-2 border-slate-900 font-black text-slate-900">
                        <td className="py-2 px-3">Total general</td>
                        <td className="py-2 px-2 text-center tabular-nums">{data.kpis.trabajadoresTotal}</td>
                        <td className="py-2 px-3 text-right tabular-nums">{fmtInt(data.kpis.hhTotal)}</td>
                        <td className="py-2 px-2 text-right tabular-nums">100%</td>
                        <td className="py-2 px-3 text-right tabular-nums">{fmtUsd(data.kpis.costoTotalMod, 0)}</td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>
            </div>
          </div>

          {/* DIRECTORIO DE TRABAJADORES: HORAS POR PERSONA, SEMANA Y CATEGORÍA */}
          <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
            <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-900 flex items-center gap-2">
                  <Users className="w-4 h-4 text-[#0f2952]" />
                  Detalle de Trabajadores y Horas por Semana / Categoría ({filteredWorkers.filter((w) => !w.esExterno).length} personas)
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Consulta cuántas personas trabajaron en cada categoría y el desglose semanal por trabajador
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={workerSearch}
                    onChange={(e) => setWorkerSearch(e.target.value)}
                    placeholder="Buscar trabajador o categoría..."
                    className="pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white focus:outline-none focus:border-[#0f2952] w-56"
                  />
                </div>
                <select
                  value={workerCatFilter}
                  onChange={(e) => setWorkerCatFilter(e.target.value)}
                  className="bg-white border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-700 focus:outline-none cursor-pointer"
                >
                  <option value="TODAS">Todas las categorías ({allCategoryNames.length})</option>
                  {allCategoryNames.map((catName) => (
                    <option key={catName} value={catName}>
                      {catName}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="bg-[#0f2952] text-white text-[10.5px] uppercase">
                    <th className="py-2 px-3 text-left font-bold">Trabajador</th>
                    {data.semanas.map((s) => (
                      <th key={s.key} className="py-2 px-2.5 text-right font-bold whitespace-nowrap">
                        {s.label}
                      </th>
                    ))}
                    <th className="py-2 px-3 text-right font-bold whitespace-nowrap">Total HH</th>
                    <th className="py-2 px-3 text-left font-bold">Categorías atendidas</th>
                    <th className="py-2 px-2.5 text-right font-bold whitespace-nowrap">Tarifa ($/Hr)</th>
                    <th className="py-2 px-3 text-right font-bold whitespace-nowrap">Costo MOD ($)</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredWorkers.map((w, idx) => (
                    <tr
                      key={w.nombre}
                      className={`border-b border-slate-100 ${idx % 2 === 0 ? 'bg-white' : 'bg-slate-50/40'} hover:bg-blue-50/40`}
                    >
                      <td className="py-2 px-3 font-semibold text-slate-800 whitespace-nowrap">
                        <span>{w.nombre}</span>
                        {w.esExterno && (
                          <span className="ml-1.5 px-1.5 py-0.2 rounded bg-amber-100 text-amber-800 text-[9px] font-bold">
                            Externo
                          </span>
                        )}
                      </td>
                      {data.semanas.map((s) => {
                        const wh = w.semanas[s.key] || 0;
                        return (
                          <td key={s.key} className="py-2 px-2.5 text-right tabular-nums text-slate-600">
                            {wh > 0 ? Math.round(wh) : '-'}
                          </td>
                        );
                      })}
                      <td className="py-2 px-3 text-right tabular-nums font-black text-[#0f2952] whitespace-nowrap">
                        {fmtHrs(w.hh)}
                      </td>
                      <td className="py-2 px-3">
                        <div className="flex flex-wrap gap-1">
                          {w.categorias.map((c) => (
                            <span
                              key={`${c.grupo}-${c.categoria}`}
                              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-[10px] text-slate-700"
                            >
                              <span className="font-medium">{c.categoria}:</span>
                              <span className="font-bold text-slate-900 tabular-nums">{Math.round(c.hh)}h</span>
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="py-2 px-2.5 text-right tabular-nums text-slate-600">
                        {fmtRate(w.tarifaPromedio)}
                      </td>
                      <td className="py-2 px-3 text-right tabular-nums font-bold text-slate-900">
                        {fmtUsd(w.costoUsd, 2)}
                      </td>
                    </tr>
                  ))}
                  {filteredWorkers.length === 0 && (
                    <tr>
                      <td colSpan={data.semanas.length + 5} className="py-8 text-center text-xs text-slate-400">
                        No hay trabajadores que coincidan con el filtro seleccionado.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
