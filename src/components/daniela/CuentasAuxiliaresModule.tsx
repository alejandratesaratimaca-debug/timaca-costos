import React, { useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  BookOpen,
  CheckCircle2,
  Clock,
  Download,
  FolderKanban,
  Layers,
  RefreshCw,
  Search,
  Building2,
  Truck,
  AlertCircle,
  X,
} from 'lucide-react';

export interface CuentaAuxiliarDefinicionItem {
  empresa: number;
  cuenta_aux: string;
  clasif_code: string;
  clasificacion: string;
  cuenta_contable: string;
  nombre: string;
  estatus: string;
  nombre_corto: string;
  updated_at: string;
}

export interface CuentaAuxiliarGrupo {
  key: string;
  titulo: string;
  subtitulo: string;
  count: number;
  cuentas: CuentaAuxiliarDefinicionItem[];
}

export interface CuentasAuxiliaresDefinicionesData {
  success: boolean;
  totalActivas: number;
  totalInactivas: number;
  totalDefinidas: number;
  syncedLive: boolean;
  syncError: string | null;
  lastSync: string;
  grupos: CuentaAuxiliarGrupo[];
  cuentas: CuentaAuxiliarDefinicionItem[];
}

interface CuentasAuxiliaresModuleProps {
  data: CuentasAuxiliaresDefinicionesData | null;
  loading: boolean;
  onRefresh: (force?: boolean) => void;
}

const GROUP_THEME: Record<
  string,
  {
    headerBg: string;
    border: string;
    badge: string;
    pill: string;
    cardAccent: string;
    icon: React.ReactNode;
  }
> = {
  I: {
    headerBg: 'bg-gradient-to-r from-cyan-900 to-cyan-800 text-white',
    border: 'border-cyan-200',
    badge: 'bg-white/20 text-white border border-white/25',
    pill: 'bg-cyan-50 text-cyan-800 border-cyan-200',
    cardAccent: 'border-l-4 border-l-cyan-600',
    icon: <FolderKanban className="w-4 h-4" />,
  },
  X: {
    headerBg: 'bg-gradient-to-r from-[#0f2952] to-blue-800 text-white',
    border: 'border-blue-200',
    badge: 'bg-white/20 text-white border border-white/25',
    pill: 'bg-blue-50 text-blue-800 border-blue-200',
    cardAccent: 'border-l-4 border-l-blue-700',
    icon: <Layers className="w-4 h-4" />,
  },
  E: {
    headerBg: 'bg-gradient-to-r from-indigo-900 to-violet-800 text-white',
    border: 'border-indigo-200',
    badge: 'bg-white/20 text-white border border-white/25',
    pill: 'bg-indigo-50 text-indigo-800 border-indigo-200',
    cardAccent: 'border-l-4 border-l-indigo-600',
    icon: <Building2 className="w-4 h-4" />,
  },
  O: {
    headerBg: 'bg-gradient-to-r from-emerald-900 to-teal-800 text-white',
    border: 'border-emerald-200',
    badge: 'bg-white/20 text-white border border-white/25',
    pill: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    cardAccent: 'border-l-4 border-l-emerald-600',
    icon: <Truck className="w-4 h-4" />,
  },
};

const DEFAULT_THEME = {
  headerBg: 'bg-slate-800 text-white',
  border: 'border-slate-200',
  badge: 'bg-white/20 text-white border border-white/25',
  pill: 'bg-slate-100 text-slate-700 border-slate-200',
  cardAccent: 'border-l-4 border-l-slate-600',
  icon: <BookOpen className="w-4 h-4" />,
};

export default function CuentasAuxiliaresModule({
  data,
  loading,
  onRefresh,
}: CuentasAuxiliaresModuleProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedGrupoKey, setSelectedGrupoKey] = useState<string>('TODOS');
  const [nombreCortoFilter, setNombreCortoFilter] = useState<string>('TODOS');

  const uniqueNombresCortos = useMemo(() => {
    const set = new Set<string>();
    for (const c of data?.cuentas || []) {
      const nc = (c.nombre_corto || '').trim();
      if (nc) set.add(nc);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'es'));
  }, [data]);

  const filteredGrupos = useMemo(() => {
    if (!data?.grupos) return [];
    const q = searchTerm.trim().toLowerCase();
    return data.grupos
      .filter((g) => selectedGrupoKey === 'TODOS' || g.key === selectedGrupoKey)
      .map((g) => {
        const filteredCuentas = g.cuentas.filter((c) => {
          if (nombreCortoFilter !== 'TODOS' && (c.nombre_corto || '').trim() !== nombreCortoFilter) {
            return false;
          }
          if (!q) return true;
          return (
            c.cuenta_aux.toLowerCase().includes(q) ||
            (c.nombre_corto || '').toLowerCase().includes(q) ||
            (c.nombre || '').toLowerCase().includes(q) ||
            (c.clasificacion || '').toLowerCase().includes(q)
          );
        });
        return {
          ...g,
          filteredCuentas,
        };
      });
  }, [data, searchTerm, selectedGrupoKey, nombreCortoFilter]);

  const totalMostradas = useMemo(
    () => filteredGrupos.reduce((acc, g) => acc + g.filteredCuentas.length, 0),
    [filteredGrupos]
  );

  const mapCuentaRowForExcel = (c: CuentaAuxiliarDefinicionItem, fallbackTitulo: string) => ({
    'Cuenta Auxiliar': c.cuenta_aux,
    'Nombre Corto': c.nombre_corto || '',
    'Nombre / Descripción': c.nombre || '',
    'Clasificación': c.clasificacion || fallbackTitulo,
    'Estatus': c.estatus === 'A' ? 'ACTIVA' : c.estatus,
    'Cuenta Contable': c.cuenta_contable || '',
  });

  const buildStyledSheet = (rows: Record<string, any>[], emptyTitulo: string) => {
    const safeRows =
      rows.length > 0
        ? rows
        : [
            {
              'Cuenta Auxiliar': 'Sin registros',
              'Nombre Corto': '',
              'Nombre / Descripción': '',
              'Clasificación': emptyTitulo,
              'Estatus': '',
              'Cuenta Contable': '',
            },
          ];
    const ws = XLSX.utils.json_to_sheet(safeRows);
    ws['!cols'] = [
      { wch: 18 }, // Cuenta Auxiliar
      { wch: 26 }, // Nombre Corto
      { wch: 58 }, // Nombre / Descripción
      { wch: 20 }, // Clasificación
      { wch: 10 }, // Estatus
      { wch: 16 }, // Cuenta Contable
    ];
    return ws;
  };

  const handleExportExcel = () => {
    if (!data) return;
    const wb = XLSX.utils.book_new();

    const summaryRows = filteredGrupos.map((g) => ({
      'Código Clasificación': g.key,
      'Clasificación': g.titulo,
      'Cuentas Activas': g.filteredCuentas.length,
      'Total Activas SIP': g.count,
      'Descripción': g.subtitulo,
    }));
    summaryRows.push({
      'Código Clasificación': 'TOTAL',
      'Clasificación': 'Total Cuentas Activas',
      'Cuentas Activas': totalMostradas,
      'Total Activas SIP': data.totalActivas,
      'Descripción': `Inactivas excluidas en SIP: ${data.totalInactivas}`,
    });
    const wsResumen = XLSX.utils.json_to_sheet(summaryRows);
    wsResumen['!cols'] = [{ wch: 20 }, { wch: 24 }, { wch: 16 }, { wch: 18 }, { wch: 46 }];
    XLSX.utils.book_append_sheet(wb, wsResumen, 'Resumen');

    const allRows = filteredGrupos.flatMap((g) =>
      g.filteredCuentas.map((c) => mapCuentaRowForExcel(c, g.titulo))
    );
    XLSX.utils.book_append_sheet(wb, buildStyledSheet(allRows, 'Todas'), 'Todas Activas');

    for (const g of filteredGrupos) {
      const rows = g.filteredCuentas.map((c) => mapCuentaRowForExcel(c, g.titulo));
      const sheetName = g.titulo.slice(0, 31).replace(/[\\/?*[\]]/g, '');
      XLSX.utils.book_append_sheet(wb, buildStyledSheet(rows, g.titulo), sheetName || g.key);
    }

    const today = new Date().toISOString().slice(0, 10);
    XLSX.writeFile(wb, `Cuentas_Auxiliares_Activas_Todos_${today}.xlsx`);
  };

  const handleExportGrupoExcel = (g: CuentaAuxiliarGrupo & { filteredCuentas: CuentaAuxiliarDefinicionItem[] }) => {
    const wb = XLSX.utils.book_new();
    const rows = g.filteredCuentas.map((c) => mapCuentaRowForExcel(c, g.titulo));
    const sheetName = g.titulo.slice(0, 31).replace(/[\\/?*[\]]/g, '');
    XLSX.utils.book_append_sheet(wb, buildStyledSheet(rows, g.titulo), sheetName || g.key);
    const today = new Date().toISOString().slice(0, 10);
    const fileSlug = g.titulo.replace(/\s+/g, '_').replace(/[^a-zA-Z0-9_-]/g, '');
    XLSX.writeFile(wb, `Cuentas_${fileSlug}_${today}.xlsx`);
  };

  return (
    <div className="space-y-5">
      {/* HEADER BAR */}
      <div className="bg-gradient-to-r from-[#0f2952] via-[#133466] to-[#1a4380] text-white rounded-2xl p-5 shadow-md border border-[#1e4976]">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5 flex-wrap">
              <div className="p-2 rounded-xl bg-white/15 border border-white/20">
                <BookOpen className="w-5 h-5 text-cyan-200" />
              </div>
              <div>
                <h2 className="text-lg font-extrabold tracking-tight">
                  Definiciones SIP · Cuentas Auxiliares Activas
                </h2>
                <p className="text-xs text-blue-100">
                  Sincronizado automáticamente desde <span className="font-semibold text-white">Definiciones → Cuentas Auxiliares</span> · solo cuentas con estatus <span className="font-bold text-emerald-300">ACTIVA</span>
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {data?.lastSync && (
              <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10 border border-white/15 text-[11px] text-blue-100">
                <Clock className="w-3.5 h-3.5 text-cyan-300" />
                <span>Última sync: <strong className="text-white">{data.lastSync}</strong></span>
              </div>
            )}

            <button
              type="button"
              onClick={() => onRefresh(true)}
              disabled={loading}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-60 text-[#0b2545] font-bold text-xs shadow-sm transition-all cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              {loading ? 'Sincronizando SIP...' : 'Actualizar desde SIP'}
            </button>

            <button
              type="button"
              onClick={handleExportExcel}
              disabled={!data || loading}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-[#0b2545] font-bold text-xs shadow-sm transition-all cursor-pointer"
              title="Descargar Excel completo con todos los cuadros visibles"
            >
              <Download className="w-3.5 h-3.5" />
              Exportar Todos (Excel)
            </button>
          </div>
        </div>

        {data?.syncError && (
          <div className="mt-3 flex items-center gap-2 bg-amber-500/20 border border-amber-300/40 text-amber-100 text-xs px-3 py-2 rounded-xl">
            <AlertCircle className="w-4 h-4 shrink-0 text-amber-300" />
            <span>
              Mostrando última copia sincronizada en caché (SIP no respondió en vivo: {data.syncError}).
            </span>
          </div>
        )}
      </div>

      {/* KPI SUMMARY CARDS (CLICKABLE PARA FILTRAR POR CLASIFICACIÓN) */}
      {data && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          <button
            type="button"
            onClick={() => setSelectedGrupoKey('TODOS')}
            className={`text-left rounded-xl p-3.5 bg-white border transition-all cursor-pointer shadow-2xs ${
              selectedGrupoKey === 'TODOS'
                ? 'border-[#0f2952] ring-2 ring-[#0f2952]/20'
                : 'border-slate-200 hover:border-slate-300'
            }`}
          >
            <div className="text-[11px] font-bold uppercase tracking-wide text-slate-500 flex items-center justify-between">
              <span>Total Activas</span>
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            </div>
            <div className="text-2xl font-extrabold text-[#0f2952] mt-1">
              {data.totalActivas}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              {data.totalInactivas} inactivas omitidas
            </div>
          </button>

          {data.grupos.map((g) => {
            const theme = GROUP_THEME[g.key] || DEFAULT_THEME;
            const active = selectedGrupoKey === g.key;
            return (
              <button
                key={g.key}
                type="button"
                onClick={() => setSelectedGrupoKey((prev) => (prev === g.key ? 'TODOS' : g.key))}
                className={`text-left rounded-xl p-3.5 bg-white border transition-all cursor-pointer shadow-2xs ${theme.cardAccent} ${
                  active
                    ? 'border-[#0f2952] ring-2 ring-[#0f2952]/20'
                    : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <div className="text-[11px] font-bold uppercase tracking-wide text-slate-600 flex items-center justify-between gap-1">
                  <span className="truncate">{g.titulo}</span>
                  <span className="text-slate-400">{theme.icon}</span>
                </div>
                <div className="text-2xl font-extrabold text-slate-900 mt-1">
                  {g.count}
                </div>
                <div className="text-[10px] text-slate-500 truncate mt-0.5">
                  {active ? 'Mostrando solo este cuadro' : 'Clic para filtrar'}
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* FILTER BAR */}
      <div className="bg-white rounded-2xl border border-slate-200 p-3.5 shadow-2xs flex flex-col md:flex-row md:items-center gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Buscar por cuenta auxiliar (ej. TTI-C-0095), nombre corto (ej. PELLAS) o descripción..."
            className="w-full pl-9 pr-8 py-2 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
          />
          {searchTerm && (
            <button
              type="button"
              onClick={() => setSearchTerm('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <select
            value={nombreCortoFilter}
            onChange={(e) => setNombreCortoFilter(e.target.value)}
            className="text-xs rounded-xl border border-slate-200 px-3 py-2 bg-slate-50 text-slate-700 font-medium focus:outline-none focus:ring-2 focus:ring-blue-500/30"
          >
            <option value="TODOS">Todos los nombres cortos ({uniqueNombresCortos.length})</option>
            {uniqueNombresCortos.map((nc) => (
              <option key={nc} value={nc}>
                {nc}
              </option>
            ))}
          </select>

          {(selectedGrupoKey !== 'TODOS' || nombreCortoFilter !== 'TODOS' || searchTerm) && (
            <button
              type="button"
              onClick={() => {
                setSelectedGrupoKey('TODOS');
                setNombreCortoFilter('TODOS');
                setSearchTerm('');
              }}
              className="text-xs px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold cursor-pointer transition-colors"
            >
              Limpiar filtros
            </button>
          )}

          <div className="text-xs text-slate-500 px-2 font-medium">
            Mostrando <strong className="text-slate-800">{totalMostradas}</strong> activas
          </div>
        </div>
      </div>

      {/* LOADING STATE */}
      {loading && !data ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center text-slate-500">
          <RefreshCw className="w-7 h-7 animate-spin mx-auto mb-3 text-[#0f2952]" />
          <div className="text-sm font-semibold text-slate-700">
            Consultando Definiciones → Cuentas Auxiliares en SIP...
          </div>
        </div>
      ) : (
        /* CUADROS POR CLASIFICACIÓN */
        <div
          className={`grid gap-5 ${
            selectedGrupoKey === 'TODOS' ? 'grid-cols-1 xl:grid-cols-2' : 'grid-cols-1'
          }`}
        >
          {filteredGrupos.map((g) => {
            const theme = GROUP_THEME[g.key] || DEFAULT_THEME;
            return (
              <section
                key={g.key}
                className={`bg-white rounded-2xl border ${theme.border} shadow-sm overflow-hidden flex flex-col`}
              >
                <div className={`${theme.headerBg} px-4 py-3 flex items-center justify-between gap-3`}>
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="p-1.5 rounded-lg bg-white/15 shrink-0">{theme.icon}</div>
                    <div className="min-w-0">
                      <h3 className="text-sm font-extrabold tracking-tight truncate">
                        {g.titulo}
                      </h3>
                      <p className="text-[11px] text-white/80 truncate">{g.subtitulo}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className={`px-2.5 py-1 rounded-full text-xs font-extrabold ${theme.badge}`}>
                      {g.filteredCuentas.length}
                      {g.filteredCuentas.length !== g.count ? ` / ${g.count}` : ''} activas
                    </span>
                    <button
                      type="button"
                      onClick={() => handleExportGrupoExcel(g)}
                      disabled={g.filteredCuentas.length === 0}
                      title={`Descargar Excel solo de ${g.titulo}`}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/30 disabled:opacity-40 text-white font-bold text-[11px] border border-white/25 transition-all cursor-pointer"
                    >
                      <Download className="w-3 h-3" />
                      Excel
                    </button>
                  </div>
                </div>

                <div className="overflow-auto max-h-[520px]">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="sticky top-0 z-10 bg-slate-50 border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-600">
                      <tr>
                        <th className="py-2.5 px-3.5 font-bold whitespace-nowrap">Cuenta Auxiliar</th>
                        <th className="py-2.5 px-3.5 font-bold whitespace-nowrap">Nombre Corto</th>
                        <th className="py-2.5 px-3.5 font-bold">Nombre / Descripción</th>
                        <th className="py-2.5 px-3.5 font-bold text-center whitespace-nowrap">Estatus</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {g.filteredCuentas.length === 0 ? (
                        <tr>
                          <td colSpan={4} className="py-8 text-center text-slate-400 italic">
                            No hay cuentas activas que coincidan con el filtro en {g.titulo}.
                          </td>
                        </tr>
                      ) : (
                        g.filteredCuentas.map((c) => (
                          <tr key={c.cuenta_aux} className="hover:bg-slate-50/80 transition-colors">
                            <td className="py-2.5 px-3.5 whitespace-nowrap">
                              <span className={`inline-flex items-center px-2 py-0.5 rounded-md border font-mono font-bold text-[11px] ${theme.pill}`}>
                                {c.cuenta_aux}
                              </span>
                            </td>
                            <td className="py-2.5 px-3.5 whitespace-nowrap">
                              {c.nombre_corto ? (
                                <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-slate-100 text-slate-800 font-bold text-[11px] border border-slate-200">
                                  {c.nombre_corto}
                                </span>
                              ) : (
                                <span className="text-slate-400 italic text-[11px]">Sin nombre corto</span>
                              )}
                            </td>
                            <td className="py-2.5 px-3.5 text-slate-700 leading-snug min-w-[200px]">
                              {c.nombre || '-'}
                            </td>
                            <td className="py-2.5 px-3.5 text-center whitespace-nowrap">
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold text-[10px]">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                                ACTIVA
                              </span>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
