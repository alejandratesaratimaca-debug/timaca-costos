import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  CloudDownload,
  FileSpreadsheet,
  FolderCheck,
  Info,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react';
import { supabase } from '../lib/supabaseClient';
import { UsuarioSistema } from '../types/usuarios';

interface CargaRow {
  id: string;
  origen: string;
  estado: string;
  archivos_procesados: number;
  archivos_omitidos: number;
  filas_cargadas: number;
  alertas_count: number;
  solicitado_por: string | null;
  notas: string | null;
  iniciado_en: string;
  finalizado_en: string | null;
}

interface ArchivoRow {
  drive_file_id: string;
  fuente: string;
  categoria: string;
  carpeta: string | null;
  nombre: string;
  fecha_modificacion: string | null;
  filas: number;
  estado: string;
  alertas: string[];
  actualizado_en: string;
}

interface AlertaRow {
  id: number;
  anio: number | null;
  mes: number | null;
  categoria: string | null;
  tipo_alerta: string;
  severidad: 'info' | 'warning' | 'error';
  mensaje: string;
  creada_en: string;
}

interface ImportacionesSincronizacionViewProps {
  currentUser: UsuarioSistema;
  onBack: () => void;
  onOpenImportModal: () => void;
  onSyncCompleted?: () => void;
}

export const ImportacionesSincronizacionView: React.FC<ImportacionesSincronizacionViewProps> = ({
  currentUser,
  onBack,
  onOpenImportModal,
  onSyncCompleted,
}) => {
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [syncProgress, setSyncProgress] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [hasSupabaseSession, setHasSupabaseSession] = useState<boolean>(false);
  const [ultimaCarga, setUltimaCarga] = useState<CargaRow | null>(null);
  const [archivos, setArchivos] = useState<ArchivoRow[]>([]);
  const [alertas, setAlertas] = useState<AlertaRow[]>([]);
  const [filtroSeveridad, setFiltroSeveridad] = useState<'todas' | 'error' | 'warning' | 'info'>('todas');

  const cargarEstado = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      if (!supabase) {
        setHasSupabaseSession(false);
        setLoading(false);
        return;
      }
      const { data: sessionData } = await supabase.auth.getSession();
      const session = sessionData?.session || null;
      setHasSupabaseSession(Boolean(session?.access_token));

      if (!session?.access_token) {
        setLoading(false);
        return;
      }

      const [cargasRes, archivosRes, alertasRes] = await Promise.all([
        supabase
          .from('sigma_preliminar_cargas')
          .select('*')
          .order('iniciado_en', { ascending: false })
          .limit(1),
        supabase
          .from('sigma_preliminar_archivos')
          .select('*')
          .order('categoria', { ascending: true })
          .order('nombre', { ascending: true }),
        supabase
          .from('sigma_preliminar_alertas')
          .select('*')
          .eq('resuelta', false)
          .order('severidad', { ascending: false })
          .order('anio', { ascending: true })
          .order('mes', { ascending: true })
          .limit(150),
      ]);

      if (cargasRes.error) {
        if (cargasRes.error.message.includes('does not exist') || cargasRes.error.code === '42P01') {
          setErrorMsg('Las tablas preliminares (sigma_preliminar_*) aún no han sido creadas en Supabase. Ejecuta la migración 20261209_sigma_preliminar_drive.sql.');
        } else {
          setErrorMsg(cargasRes.error.message);
        }
      } else {
        setUltimaCarga((cargasRes.data || [])[0] || null);
        setArchivos((archivosRes.data || []) as ArchivoRow[]);
        setAlertas((alertasRes.data || []) as AlertaRow[]);
      }
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Error al consultar el estado de sincronización.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void cargarEstado();
  }, [cargarEstado]);

  const handleSincronizarAhora = async (force = false) => {
    setErrorMsg(null);
    setSyncProgress(null);

    if (!supabase) {
      setErrorMsg('Supabase no está configurado en este entorno.');
      return;
    }

    const { data: sessionData } = await supabase.auth.getSession();
    const token = sessionData?.session?.access_token;
    if (!token) {
      setErrorMsg(
        'Ingresaste con el acceso de respaldo local (sin sesión activa de Supabase). Para ejecutar la sincronización con Drive, cierra sesión e inicia con tu usuario y clave de Supabase.'
      );
      return;
    }

    setSyncing(true);
    try {
      let hasMore = true;
      let round = 0;
      let totalProc = 0;
      let totalSkip = 0;
      let offset = 0;

      while (hasMore && round < 40) {
        round += 1;
        setSyncProgress(`Sincronizando lote ${round} desde Drive y SIP en vivo...`);
        const res = await fetch('/api/preliminar/sync', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ maxFiles: 12, force, offset }),
        });

        const payload = await res.json().catch(() => ({}));
        if (!res.ok || !payload?.ok) {
          throw new Error(payload?.error || `Error HTTP ${res.status} al sincronizar.`);
        }

        totalProc += Number(payload.processed || 0);
        totalSkip += Number(payload.skipped || 0);
        hasMore = Boolean(payload.hasMore);
        offset = Number(payload.nextOffset ?? offset);
        const totalArch = Number(payload.totalArchivos || 0);

        setSyncProgress(
          hasMore
            ? `Lote ${round}: revisados ${offset} de ${totalArch} archivos (${totalProc} cargados o actualizados, ${totalSkip} sin cambios). Continúa solo...`
            : `Sincronización completada: ${totalProc} archivos procesados, ${totalSkip} sin cambios, ${payload.alertsCount || 0} alertas.`
        );
      }

      await cargarEstado();
      if (onSyncCompleted) onSyncCompleted();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo completar la sincronización.');
      setSyncProgress(null);
    } finally {
      setSyncing(false);
    }
  };

  const alertasFiltradas = alertas.filter((a) =>
    filtroSeveridad === 'todas' ? true : a.severidad === filtroSeveridad
  );

  const erroresCount = alertas.filter((a) => a.severidad === 'error').length;
  const warningsCount = alertas.filter((a) => a.severidad === 'warning').length;
  const infoCount = alertas.filter((a) => a.severidad === 'info').length;

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      {/* Cabecera */}
      <div className="bg-white rounded-2xl p-6 border border-neutral-200 shadow-xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            onClick={onBack}
            className="flex items-center gap-1.5 font-medium text-slate-600 hover:text-slate-900 bg-white hover:bg-slate-100 border border-slate-200/90 px-2.5 py-1.5 rounded-lg transition-colors text-xs shadow-2xs shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Volver</span>
          </button>
          <div>
            <h2 className="text-xl font-bold text-neutral-900 tracking-tight">
              Importaciones y Sincronización (Drive + SIP)
            </h2>
            <p className="text-xs text-neutral-500 mt-0.5">
              Carga incremental desde Google Drive (julio 2026 en adelante) y alertas de calidad de fuente. Enero–junio 2026 se mantienen congelados en el Master oficial.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => void handleSincronizarAhora(false)}
            disabled={syncing}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white font-semibold text-xs rounded-xl shadow-xs transition-colors"
          >
            <RefreshCw className={`w-4 h-4 ${syncing ? 'animate-spin' : ''}`} />
            <span>{syncing ? 'Sincronizando...' : 'Sincronizar ahora'}</span>
          </button>
          <button
            onClick={() => void handleSincronizarAhora(true)}
            disabled={syncing}
            className="inline-flex items-center gap-1.5 px-3 py-2.5 bg-slate-100 hover:bg-slate-200 disabled:opacity-60 text-slate-700 font-semibold text-xs rounded-xl border border-slate-200 transition-colors"
            title="Reprocesar todos los archivos aunque no hayan cambiado"
          >
            <CloudDownload className="w-4 h-4" />
            <span>Forzar recarga</span>
          </button>
        </div>
      </div>

      {/* Aviso de respaldo local sin sesión Supabase */}
      {!loading && !hasSupabaseSession && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex items-start gap-3 text-xs text-amber-900">
          <ShieldAlert className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <p className="font-bold">Acceso en modo respaldo local (sin sesión de Supabase)</p>
            <p className="mt-1 text-amber-800">
              Para consultar el historial en la nube o usar el botón <strong>Sincronizar ahora</strong>, inicia sesión con tu correo y clave de Supabase Auth. El acceso de respaldo local no tiene permisos de lectura sobre las tablas protegidas.
            </p>
          </div>
        </div>
      )}

      {/* Mensajes de estado o error */}
      {errorMsg && (
        <div className="bg-red-50 border border-red-200 rounded-2xl p-4 flex items-start gap-3 text-xs text-red-900">
          <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
          <div>
            <p className="font-bold">No se pudo completar la operación</p>
            <p className="mt-1">{errorMsg}</p>
          </div>
        </div>
      )}

      {syncProgress && (
        <div className="bg-blue-50 border border-blue-200 rounded-2xl p-4 flex items-center gap-3 text-xs text-blue-900">
          <CheckCircle2 className="w-4 h-4 text-blue-600 shrink-0" />
          <span className="font-medium">{syncProgress}</span>
        </div>
      )}

      {/* Resumen de última sincronización */}
      {ultimaCarga && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="bg-white rounded-xl p-4 border border-neutral-200">
            <div className="text-[11px] font-semibold text-neutral-500 uppercase">Última sincronización</div>
            <div className="text-sm font-bold text-neutral-900 mt-1">
              {new Date(ultimaCarga.iniciado_en).toLocaleString('es-VE')}
            </div>
            <div className="text-[11px] text-neutral-500 mt-0.5">
              Origen: {ultimaCarga.origen === 'apps_script' ? 'Automática (Apps Script)' : 'Manual (UI)'}
            </div>
          </div>
          <div className="bg-white rounded-xl p-4 border border-neutral-200">
            <div className="text-[11px] font-semibold text-neutral-500 uppercase">Archivos rastreados</div>
            <div className="text-lg font-bold text-neutral-900 mt-1">{archivos.length}</div>
            <div className="text-[11px] text-neutral-500 mt-0.5">
              Última corrida: {ultimaCarga.archivos_procesados} proc. / {ultimaCarga.archivos_omitidos} sin cambios
            </div>
          </div>
          <div className="bg-white rounded-xl p-4 border border-neutral-200">
            <div className="text-[11px] font-semibold text-neutral-500 uppercase">Alertas activas</div>
            <div className="text-lg font-bold text-neutral-900 mt-1">{alertas.length}</div>
            <div className="text-[11px] text-neutral-500 mt-0.5">
              {erroresCount} errores · {warningsCount} avisos · {infoCount} info
            </div>
          </div>
          <div className="bg-white rounded-xl p-4 border border-neutral-200">
            <div className="text-[11px] font-semibold text-neutral-500 uppercase">Estado</div>
            <div className="text-sm font-bold text-emerald-700 mt-1 capitalize">{ultimaCarga.estado}</div>
            <div className="text-[11px] text-neutral-500 mt-0.5 truncate">
              Por: {ultimaCarga.solicitado_por || 'SIGMA'}
            </div>
          </div>
        </div>
      )}

      {/* Panel de Alertas (fechas raras como 2029, sin fecha, sin cuenta, faltantes) */}
      <div className="bg-white rounded-2xl border border-neutral-200 shadow-xs overflow-hidden">
        <div className="px-5 py-4 border-b border-neutral-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-neutral-900">
              Alertas de validación y fuentes faltantes ({alertasFiltradas.length})
            </h3>
            <p className="text-xs text-neutral-500">
              Filas con fecha inválida (ej. año 2029), sin fecha o sin cuenta auxiliar no se suman y quedan reportadas aquí.
            </p>
          </div>
          <div className="flex items-center gap-1.5 text-xs">
            {(['todas', 'error', 'warning', 'info'] as const).map((sev) => (
              <button
                key={sev}
                onClick={() => setFiltroSeveridad(sev)}
                className={`px-2.5 py-1 rounded-lg font-medium capitalize transition-colors ${
                  filtroSeveridad === sev
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {sev === 'todas' ? 'Todas' : sev === 'error' ? 'Errores' : sev === 'warning' ? 'Avisos' : 'Info'}
              </button>
            ))}
          </div>
        </div>

        <div className="divide-y divide-neutral-100 max-h-80 overflow-y-auto">
          {alertasFiltradas.length === 0 ? (
            <div className="p-6 text-center text-xs text-neutral-500">
              {loading ? 'Cargando alertas...' : 'Sin alertas registradas para el filtro seleccionado.'}
            </div>
          ) : (
            alertasFiltradas.map((a) => (
              <div key={a.id} className="px-5 py-3 flex items-start gap-3 text-xs">
                {a.severidad === 'error' ? (
                  <AlertTriangle className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
                ) : a.severidad === 'warning' ? (
                  <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                ) : (
                  <Info className="w-4 h-4 text-blue-500 shrink-0 mt-0.5" />
                )}
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-neutral-900">{a.categoria || 'General'}</span>
                    {a.mes && (
                      <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-medium">
                        {a.anio || 2026}-{String(a.mes).padStart(2, '0')}
                      </span>
                    )}
                    <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px]">
                      {a.tipo_alerta}
                    </span>
                  </div>
                  <p className="text-neutral-700 mt-0.5">{a.mensaje}</p>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Tabla de archivos rastreados */}
      <div className="bg-white rounded-2xl border border-neutral-200 shadow-xs overflow-hidden">
        <div className="px-5 py-4 border-b border-neutral-100 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-neutral-900">Archivos en Drive y lotes SIP ({archivos.length})</h3>
            <p className="text-xs text-neutral-500">
              Solo se reprocesan archivos nuevos o con fecha de modificación distinta.
            </p>
          </div>
        </div>
        <div className="overflow-x-auto max-h-96">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 text-slate-600 uppercase text-[10px] sticky top-0">
              <tr>
                <th className="px-4 py-2.5">Categoría</th>
                <th className="px-4 py-2.5">Archivo</th>
                <th className="px-4 py-2.5">Carpeta</th>
                <th className="px-4 py-2.5 text-right">Filas</th>
                <th className="px-4 py-2.5">Estado</th>
                <th className="px-4 py-2.5">Actualizado</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {archivos.map((ar) => (
                <tr key={ar.drive_file_id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-2 font-medium text-neutral-800">{ar.categoria}</td>
                  <td className="px-4 py-2 text-neutral-700 flex items-center gap-1.5">
                    <FileSpreadsheet className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span className="truncate max-w-xs" title={ar.nombre}>{ar.nombre}</span>
                  </td>
                  <td className="px-4 py-2 text-neutral-500">{ar.carpeta || '—'}</td>
                  <td className="px-4 py-2 text-right font-mono">{ar.filas}</td>
                  <td className="px-4 py-2">
                    <span
                      className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                        ar.estado === 'ok'
                          ? 'bg-emerald-50 text-emerald-700'
                          : ar.estado === 'con_alertas'
                            ? 'bg-amber-50 text-amber-700'
                            : 'bg-red-50 text-red-700'
                      }`}
                    >
                      {ar.estado}
                    </span>
                  </td>
                  <td className="px-4 py-2 text-neutral-500">
                    {new Date(ar.actualizado_en).toLocaleDateString('es-VE')}
                  </td>
                </tr>
              ))}
              {archivos.length === 0 && !loading && (
                <tr>
                  <td colSpan={6} className="px-4 py-6 text-center text-neutral-500">
                    No hay archivos sincronizados aún en `sigma_preliminar_archivos`.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Importación manual Excel (existente) */}
      <div className="bg-neutral-50 p-5 rounded-2xl border border-neutral-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="text-xs space-y-1">
          <div className="font-bold text-neutral-800">Importación manual de hojas de cálculo (.xlsx)</div>
          <p className="text-neutral-600">
            Si necesitas cargar manualmente un archivo Excel local sin pasar por Drive, usa el asistente clásico.
          </p>
        </div>
        {currentUser.permisos.canImportFiles ? (
          <button
            onClick={onOpenImportModal}
            className="shrink-0 py-2.5 px-4 bg-white hover:bg-slate-100 text-slate-800 font-semibold text-xs rounded-xl border border-slate-300 shadow-2xs transition-colors flex items-center gap-2"
          >
            <FolderCheck className="w-4 h-4 text-blue-600" />
            <span>Abrir Asistente Excel</span>
          </button>
        ) : (
          <div className="text-xs text-slate-600 font-medium">
            Solo usuarias con permiso de importación pueden cargar archivos locales.
          </div>
        )}
      </div>
    </div>
  );
};
