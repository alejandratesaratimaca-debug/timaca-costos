import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  FileCheck2,
  Info,
  Loader2,
  Presentation,
  RefreshCw,
  RotateCcw,
  Save,
} from 'lucide-react';
import { MESES_SIGMA, useFiltrosGlobales } from '../context/FiltrosGlobalesContext';
import {
  ComentarioLamimaMap,
  InformeExternosDataModel,
  TipoInformePeriodo,
  buildInformeExternosData,
  guardarComentarioInforme,
} from '../services/informeExternosDataService';
import {
  InformeInternosDataModel,
  buildInformeInternosData,
} from '../services/informeInternosDataService';
import { generateInformeExternosPPTX } from '../utils/exportInformeExternosSigmaPPTX';
import { generateInformeInternosPPTX } from '../utils/exportInformeInternosSigmaPPTX';
import { InformeInternosPreview } from './InformeInternosPreview';
import { formatLocaleVE, INFORMACION_NO_DISPONIBLE, PENDIENTE_DE_CARGA } from '../utils/formato';

interface SlideDescriptor {
  id: string;
  numero: number;
  titulo: string;
  subtitulo: string;
  commentKeys: Array<{ key: string; label: string }>;
}

const fmtVE = (v: number | null | undefined, dec = 0): string => {
  if (v === null || v === undefined || !Number.isFinite(v)) return INFORMACION_NO_DISPONIBLE;
  return formatLocaleVE(v, {
    minimumFractionDigits: dec,
    maximumFractionDigits: dec,
    respetarToggleDecimales: false,
  });
};

const fmtUsd = (v: number | null | undefined, dec = 0): string =>
  v === null || v === undefined || !Number.isFinite(v) ? INFORMACION_NO_DISPONIBLE : `$ ${fmtVE(v, dec)}`;

export interface InformeExternosSigmaViewProps {
  initialTipoInforme?: 'externos' | 'internos' | 'ambos';
  soloLectura?: boolean;
}

export const InformeExternosSigmaView: React.FC<InformeExternosSigmaViewProps> = ({
  initialTipoInforme = 'externos',
  soloLectura = false,
}) => {
  const { filtros } = useFiltrosGlobales();

  const [anio, setAnio] = useState<number>(filtros.anio || 2026);
  const [tipoPeriodo, setTipoPeriodo] = useState<TipoInformePeriodo>(filtros.tipoPeriodo || 'mes');
  const [mes, setMes] = useState<number>(filtros.mes || 6);
  const [mesDesde, setMesDesde] = useState<number>(filtros.mesDesde || 1);
  const [mesHasta, setMesHasta] = useState<number>(filtros.mesHasta || 6);
  const [incluirNormalizaciones, setIncluirNormalizaciones] = useState<boolean>(true);
  const [tipoInforme, setTipoInforme] = useState<'externos' | 'internos' | 'ambos'>(initialTipoInforme);
  const [vistaPreviaTab, setVistaPreviaTab] = useState<'externos' | 'internos'>(
    initialTipoInforme === 'internos' ? 'internos' : 'externos'
  );
  const [proyectosDetallados, setProyectosDetallados] = useState<string[]>([]);

  const [model, setModel] = useState<InformeExternosDataModel | null>(null);
  const [modelInternos, setModelInternos] = useState<InformeInternosDataModel | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const [comentarios, setComentarios] = useState<ComentarioLamimaMap>({});
  const [comentariosInternos, setComentariosInternos] = useState<ComentarioLamimaMap>({});
  const [savingCommentKey, setSavingCommentKey] = useState<string | null>(null);
  const [commentFeedback, setCommentFeedback] = useState<string | null>(null);

  const [slideIdx, setSlideIdx] = useState<number>(0);
  const [exporting, setExporting] = useState<boolean>(false);
  const [exportStatus, setExportStatus] = useState<string | null>(null);

  useEffect(() => {
    setTipoInforme(initialTipoInforme);
    setVistaPreviaTab(initialTipoInforme === 'internos' ? 'internos' : 'externos');
  }, [initialTipoInforme]);

  // Sincronizar cuando cambian los filtros globales
  useEffect(() => {
    setAnio(filtros.anio || 2026);
    setTipoPeriodo(filtros.tipoPeriodo || 'mes');
    setMes(filtros.mes || 6);
    setMesDesde(filtros.mesDesde || 1);
    setMesHasta(filtros.mesHasta || 6);
  }, [filtros.anio, filtros.tipoPeriodo, filtros.mes, filtros.mesDesde, filtros.mesHasta]);

  const cargarInforme = async (proysOverride?: string[]) => {
    setLoading(true);
    setError(null);
    setExportStatus(null);
    try {
      const necesitaExternos = tipoInforme === 'externos' || tipoInforme === 'ambos';
      const necesitaInternos = tipoInforme === 'internos' || tipoInforme === 'ambos';

      const [dataExt, dataInt] = await Promise.all([
        necesitaExternos
          ? buildInformeExternosData({
              anio,
              tipoPeriodo,
              mes,
              mesDesde,
              mesHasta,
              incluirNormalizaciones,
              proyectosDetallados: proysOverride ?? proyectosDetallados,
            })
          : Promise.resolve(null),
        necesitaInternos
          ? buildInformeInternosData({
              anio,
              tipoPeriodo,
              mes,
              mesDesde,
              mesHasta,
              incluirNormalizaciones,
            })
          : Promise.resolve(null),
      ]);

      if (dataExt) {
        setModel(dataExt);
        if ((proysOverride ?? proyectosDetallados).length === 0 && dataExt.proyectosDetalladosSeleccionados.length > 0) {
          setProyectosDetallados(dataExt.proyectosDetalladosSeleccionados);
        }
        setComentarios({
          ...dataExt.comentariosDefault,
          ...dataExt.comentariosGuardados,
        });
      }
      if (dataInt) {
        setModelInternos(dataInt);
        setComentariosInternos({
          ...dataInt.comentariosDefault,
          ...dataInt.comentariosGuardados,
        });
      }
      setSlideIdx(0);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error construyendo datos del informe.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void cargarInforme();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [anio, tipoPeriodo, mes, mesDesde, mesHasta, incluirNormalizaciones, tipoInforme]);

  const slides = useMemo<SlideDescriptor[]>(() => {
    if (!model) return [];
    const list: SlideDescriptor[] = [
      {
        id: 'portada',
        numero: 1,
        titulo: 'Portada',
        subtitulo: `INFORME GESTIÓN DE COSTOS · ${model.mesNombre.toUpperCase()} ${model.anio}`,
        commentKeys: [],
      },
      {
        id: 'lamina-2',
        numero: 2,
        titulo: 'Distribución Total de Costos TIMACA',
        subtitulo: 'KPIs, evolución mensual, distribución por tipo y tabla 2025 vs. año actual',
        commentKeys: [],
      },
      {
        id: 'lamina-3',
        numero: 3,
        titulo: 'Costos Proyectos Externos',
        subtitulo: 'KPIs, evolutivo, barras comparativas y Top 80 % Proyectos Externos',
        commentKeys: [{ key: 'lamina-3-externos', label: 'Observación de Proyectos Externos' }],
      },
      {
        id: 'lamina-4',
        numero: 4,
        titulo: 'Proyectos Externos – variaciones',
        subtitulo: `Variaciones importantes (D6: ±${model.lamina4.umbralPct} % y ±$ ${fmtVE(model.lamina4.umbralUsd)})`,
        commentKeys: [
          { key: 'lamina-4-variaciones-proyectos', label: 'Comentario de variaciones por proyecto' },
          { key: 'lamina-4-variaciones-voces', label: 'Comentario de variaciones por voz de gasto' },
        ],
      },
      {
        id: 'lamina-5',
        numero: 5,
        titulo: `Total Proyectos Externos con Despachos ${model.mesNombre} ${model.anio}`,
        subtitulo: 'Acumulado desde 2024, presupuesto y % de consumo (paginada si > 24 filas)',
        commentKeys: [],
      },
      {
        id: 'lamina-6',
        numero: 6,
        titulo: `Top Materiales Directos ${model.mesNombre}`,
        subtitulo: 'Matriz Voz × Top 3 proyectos, detalle en k USD y Top 10 voces acumuladas',
        commentKeys: [],
      },
    ];

    let num = 7;
    for (const pd of model.proyectosDetallados) {
      list.push({
        id: `proy-${pd.cuentaAux}-general`,
        numero: num++,
        titulo: `PROYECTO ${pd.nombreCorto.toUpperCase()}: GENERAL`,
        subtitulo: `${pd.cuentaAux} · Evolutivo general, trabajadores MOD por mes y tabla por categoría`,
        commentKeys: [{ key: `proyecto-${pd.cuentaAux}-general`, label: `Comentario general (${pd.nombreCorto})` }],
      });
      list.push({
        id: `proy-${pd.cuentaAux}-servicios`,
        numero: num++,
        titulo: `PROYECTO ${pd.nombreCorto.toUpperCase()}: SERVICIOS DIRECTOS`,
        subtitulo: `${pd.cuentaAux} · Tipo de servicio × meses y evolutivo`,
        commentKeys: [{ key: `proyecto-${pd.cuentaAux}-servicios`, label: `Comentario Servicios Directos (${pd.nombreCorto})` }],
      });
      list.push({
        id: `proy-${pd.cuentaAux}-hm`,
        numero: num++,
        titulo: `PROYECTO ${pd.nombreCorto.toUpperCase()}: HORAS MAQUINA`,
        subtitulo: `${pd.cuentaAux} · Horas acumuladas por equipo y distribución por tipo de equipo`,
        commentKeys: [{ key: `proyecto-${pd.cuentaAux}-hm`, label: `Comentario Horas Máquina (${pd.nombreCorto})` }],
      });
    }

    list.push({
      id: 'indirectos',
      numero: num,
      titulo: 'COSTOS INDIRECTOS',
      subtitulo: 'Rubros a prorratear, prorrateo por proyecto (base MOD) y evolutivo',
      commentKeys: [],
    });

    return list;
  }, [model]);

  const activeSlide = slides[slideIdx] || slides[0];

  const handleToggleProyecto = (cuentaAux: string) => {
    setProyectosDetallados((prev) => {
      const next = prev.includes(cuentaAux) ? prev.filter((c) => c !== cuentaAux) : [...prev, cuentaAux];
      return next;
    });
  };

  const handleGuardarComentario = async (clave: string) => {
    if (!model) return;
    setSavingCommentKey(clave);
    setCommentFeedback(null);
    const res = await guardarComentarioInforme({
      anio: model.anio,
      mes: model.mesCorte,
      tipoInforme: 'externos',
      claveLamina: clave,
      comentario: comentarios[clave] ?? '',
      esAutomatico: false,
    });
    setSavingCommentKey(null);
    setCommentFeedback(
      res.advertencia
        ? res.advertencia
        : `Comentario guardado para ${model.mesNombre} ${model.anio}.`
    );
  };

  const handleGuardarComentarioInternos = async (clave: string) => {
    if (!modelInternos) return;
    setSavingCommentKey(clave);
    setCommentFeedback(null);
    const res = await guardarComentarioInforme({
      anio: modelInternos.anio,
      mes: modelInternos.mesCorte,
      tipoInforme: 'internos',
      claveLamina: clave,
      comentario: comentariosInternos[clave] ?? '',
      esAutomatico: false,
    });
    setSavingCommentKey(null);
    setCommentFeedback(
      res.advertencia
        ? res.advertencia
        : `Comentario guardado para ${modelInternos.mesNombre} ${modelInternos.anio} (Internos).`
    );
  };

  const triggerDownload = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleDescargarPPTX = async () => {
    setExporting(true);
    setExportStatus(null);
    try {
      const descargados: string[] = [];
      if ((tipoInforme === 'externos' || tipoInforme === 'ambos') && model) {
        const resExt = await generateInformeExternosPPTX(model, comentarios);
        triggerDownload(resExt.blob, resExt.filename);
        descargados.push(`${resExt.filename} (${resExt.totalLaminas} láminas)`);
      }
      if ((tipoInforme === 'internos' || tipoInforme === 'ambos') && modelInternos) {
        if (descargados.length > 0) {
          await new Promise((r) => setTimeout(r, 400));
        }
        const resInt = await generateInformeInternosPPTX(modelInternos, comentariosInternos);
        triggerDownload(resInt.blob, resInt.filename);
        descargados.push(`${resInt.filename} (${resInt.totalLaminas} láminas)`);
      }
      if (descargados.length > 0) {
        setExportStatus(`Descargado: ${descargados.join(' + ')}.`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error generando el archivo .pptx');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-5 pb-10">
      {/* Encabezado */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-2xs flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#002060] text-white flex items-center justify-center">
              <Presentation className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                Informes de Gestión (PowerPoint) ·{' '}
                {tipoInforme === 'internos'
                  ? 'Proyectos Internos'
                  : tipoInforme === 'ambos'
                  ? 'Externos + Internos'
                  : 'Proyectos Externos'}
              </h2>
              <p className="text-xs text-slate-500">
                Fuente única: Servicio Central de Costos, Semanas MOD y Horas Máquina · Formato 16:9 editable
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {model && (
            <span
              className={`px-3 py-1 rounded-full text-xs font-semibold border ${
                model.sinDatos
                  ? 'bg-amber-50 text-amber-800 border-amber-300'
                  : model.esPreliminar
                  ? 'bg-orange-50 text-orange-800 border-orange-300'
                  : 'bg-emerald-50 text-emerald-800 border-emerald-300'
              }`}
            >
              {model.sinDatos ? PENDIENTE_DE_CARGA : model.etiquetaEstado}
            </span>
          )}
          <button
            type="button"
            onClick={() => void cargarInforme()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Actualizar vista previa
          </button>
          <button
            type="button"
            onClick={() => void handleDescargarPPTX()}
            disabled={
              loading ||
              exporting ||
              (tipoInforme === 'externos' && (!model || model.requiereSesionSupabase)) ||
              (tipoInforme === 'internos' && (!modelInternos || modelInternos.requiereSesionSupabase)) ||
              (tipoInforme === 'ambos' && (!model || !modelInternos || model.requiereSesionSupabase || modelInternos.requiereSesionSupabase))
            }
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#002060] text-white text-xs font-semibold hover:bg-[#001744] cursor-pointer disabled:opacity-50 shadow-xs"
          >
            {exporting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
            {tipoInforme === 'ambos' ? 'Descargar ambos .pptx' : 'Generar y descargar .pptx'}
          </button>
        </div>
      </div>

      {/* Controles §10.1: Período, Tipo de informe y Proyectos a detallar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-2xs space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
              Año
            </label>
            <select
              value={anio}
              onChange={(e) => setAnio(Number(e.target.value))}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-800 bg-white"
            >
              {[2024, 2025, 2026].map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
              Período (§10.5)
            </label>
            <select
              value={tipoPeriodo}
              onChange={(e) => setTipoPeriodo(e.target.value as TipoInformePeriodo)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-800 bg-white"
            >
              <option value="mes">Mes seleccionado</option>
              <option value="acumulado">Acumulado anual (Ene–Mes)</option>
              <option value="personalizado">Período personalizado</option>
            </select>
          </div>

          {tipoPeriodo !== 'personalizado' ? (
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                {tipoPeriodo === 'mes' ? 'Mes del informe' : 'Mes de corte'}
              </label>
              <select
                value={mes}
                onChange={(e) => setMes(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-800 bg-white"
              >
                {MESES_SIGMA.map((m) => (
                  <option key={m.num} value={m.num}>
                    {m.nombre}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                  Desde
                </label>
                <select
                  value={mesDesde}
                  onChange={(e) => setMesDesde(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-300 px-2.5 py-2 text-sm text-slate-800 bg-white"
                >
                  {MESES_SIGMA.map((m) => (
                    <option key={m.num} value={m.num}>
                      {m.corto}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                  Hasta
                </label>
                <select
                  value={mesHasta}
                  onChange={(e) => setMesHasta(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-300 px-2.5 py-2 text-sm text-slate-800 bg-white"
                >
                  {MESES_SIGMA.map((m) => (
                    <option key={m.num} value={m.num}>
                      {m.corto}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          {/* Tipo de informe (§10.1 punto 1 + ajuste #3) */}
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
              Tipo de informe
            </label>
            <div className="space-y-1.5">
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer">
                <input
                  type="radio"
                  name="tipoInforme"
                  checked={tipoInforme === 'externos'}
                  onChange={() => setTipoInforme('externos')}
                />
                Proyectos Externos
              </label>
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer">
                <input
                  type="radio"
                  name="tipoInforme"
                  checked={tipoInforme === 'internos'}
                  onChange={() => {
                    setTipoInforme('internos');
                    setVistaPreviaTab('internos');
                  }}
                />
                <span>Proyectos Internos (11 láminas)</span>
              </label>
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer">
                <input
                  type="radio"
                  name="tipoInforme"
                  checked={tipoInforme === 'ambos'}
                  onChange={() => setTipoInforme('ambos')}
                />
                <span>Ambos (Externos + Internos)</span>
              </label>
            </div>
          </div>
        </div>

        {/* Opciones de cierre y proyectos a detallar (D21) */}
        <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-4">
          <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={incluirNormalizaciones}
              onChange={(e) => setIncluirNormalizaciones(e.target.checked)}
              className="rounded border-slate-300"
            />
            <span>Incluir ajustes posteriores / normalizaciones (línea Ajuste D13)</span>
          </label>

          {model && (
            <div className="text-xs text-slate-500">
              <span className="font-semibold text-slate-700">Fecha de corte:</span> {model.fechaCorteTexto}
            </div>
          )}
        </div>

        {tipoInforme !== 'internos' && model && model.proyectosActivosDisponibles.length > 0 && (
          <div className="pt-3 border-t border-slate-100 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-700">
                Proyectos activos a detallar en bloque de 3 láminas (D21):
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const top1 = model.proyectosActivosDisponibles.slice(0, 1).map((p) => p.cuentaAux);
                    setProyectosDetallados(top1);
                    void cargarInforme(top1);
                  }}
                  className="px-2.5 py-1 rounded-lg border border-slate-200 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Principal (#1)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const top3 = model.proyectosActivosDisponibles.slice(0, 3).map((p) => p.cuentaAux);
                    setProyectosDetallados(top3);
                    void cargarInforme(top3);
                  }}
                  className="px-2.5 py-1 rounded-lg border border-slate-200 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Top 3 activos
                </button>
                <button
                  type="button"
                  onClick={() => void cargarInforme(proyectosDetallados)}
                  className="px-2.5 py-1 rounded-lg bg-slate-900 text-white text-[11px] font-semibold hover:bg-slate-800 cursor-pointer"
                >
                  Aplicar selección
                </button>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {model.proyectosActivosDisponibles.slice(0, 12).map((p) => {
                const checked = proyectosDetallados.includes(p.cuentaAux);
                return (
                  <label
                    key={p.cuentaAux}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs cursor-pointer transition-colors ${
                      checked
                        ? 'bg-[#002060]/10 border-[#002060] text-[#002060] font-semibold'
                        : 'bg-slate-50 border-slate-200 text-slate-600'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => handleToggleProyecto(p.cuentaAux)}
                    />
                    <span>{p.nombreCorto}</span>
                    <span className="text-[10px] opacity-75">({fmtUsd(p.totalMesUsd)})</span>
                  </label>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Avisos y estado */}
      {error && (
        <div className="bg-rose-50 border border-rose-200 text-rose-800 rounded-xl p-4 text-xs flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {exportStatus && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl p-4 text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{exportStatus}</span>
        </div>
      )}

      {model?.requiereSesionSupabase && (
        <div className="bg-amber-50 border border-amber-200 text-amber-900 rounded-xl p-4 text-xs flex items-center gap-2">
          <Info className="w-4 h-4 shrink-0" />
          <span>
            Inicia sesión con tu cuenta de Supabase para consultar las cifras oficiales y preliminares del informe.
          </span>
        </div>
      )}

      {loading && (
        <div className="bg-white border border-slate-200 rounded-2xl p-10 flex flex-col items-center justify-center gap-3 text-slate-500">
          <Loader2 className="w-7 h-7 animate-spin text-[#002060]" />
          <p className="text-sm font-medium">Construyendo láminas desde el servicio central de costos...</p>
        </div>
      )}

      {/* Selector de vista previa en modo "Ambos" */}
      {!loading && tipoInforme === 'ambos' && (
        <div className="flex items-center gap-2 bg-white border border-slate-200 rounded-xl p-1.5 w-fit">
          <button
            type="button"
            onClick={() => setVistaPreviaTab('externos')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
              vistaPreviaTab === 'externos'
                ? 'bg-[#002060] text-white'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            Vista previa: Proyectos Externos
          </button>
          <button
            type="button"
            onClick={() => setVistaPreviaTab('internos')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
              vistaPreviaTab === 'internos'
                ? 'bg-[#002060] text-white'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            Vista previa: Proyectos Internos (11 láminas)
          </button>
        </div>
      )}

      {/* Vista Previa Internos */}
      {!loading &&
        (tipoInforme === 'internos' || (tipoInforme === 'ambos' && vistaPreviaTab === 'internos')) &&
        modelInternos && (
          <InformeInternosPreview
            model={modelInternos}
            comentarios={comentariosInternos}
            onChangeComentario={(k, v) =>
              setComentariosInternos((prev) => ({ ...prev, [k]: v }))
            }
            onGuardarComentario={handleGuardarComentarioInternos}
            savingCommentKey={savingCommentKey}
            soloLectura={soloLectura}
          />
        )}

      {/* Validación §10.7 + Vista Previa lámina por lámina (Externos) */}
      {!loading &&
        (tipoInforme === 'externos' || (tipoInforme === 'ambos' && vistaPreviaTab === 'externos')) &&
        model && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Columna izquierda: Navegador de láminas + Validaciones §10.7 */}
          <div className="lg:col-span-4 space-y-4">
            <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-2xs space-y-2">
              <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                  Láminas ({slides.length})
                </h3>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setSlideIdx((i) => Math.max(0, i - 1))}
                    disabled={slideIdx === 0}
                    className="p-1 rounded-lg border border-slate-200 disabled:opacity-40 cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setSlideIdx((i) => Math.min(slides.length - 1, i + 1))}
                    disabled={slideIdx >= slides.length - 1}
                    className="p-1 rounded-lg border border-slate-200 disabled:opacity-40 cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="space-y-1 max-h-[380px] overflow-y-auto pr-1">
                {slides.map((s, idx) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setSlideIdx(idx)}
                    className={`w-full text-left px-3 py-2 rounded-xl text-xs transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                      idx === slideIdx
                        ? 'bg-[#002060] text-white font-semibold'
                        : 'hover:bg-slate-100 text-slate-700'
                    }`}
                  >
                    <span className="truncate">
                      {s.numero}. {s.titulo}
                    </span>
                    {s.commentKeys.length > 0 && (
                      <span
                        className={`text-[10px] px-1.5 py-0.5 rounded ${
                          idx === slideIdx ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-600'
                        }`}
                      >
                        {s.commentKeys.length} com.
                      </span>
                    )}
                  </button>
                ))}
              </div>
            </div>

            {/* Validación §10.7 */}
            <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-2xs space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-700">
                <FileCheck2 className="w-4 h-4 text-[#002060]" />
                <span>Validación antes de entregar (§10.7)</span>
              </div>
              <div className="space-y-2">
                {model.validaciones.map((v) => (
                  <div
                    key={v.id}
                    className={`p-2.5 rounded-xl border text-xs ${
                      v.estado === 'ok'
                        ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
                        : 'bg-amber-50/70 border-amber-200 text-amber-900'
                    }`}
                  >
                    <div className="font-semibold flex items-center gap-1.5">
                      {v.estado === 'ok' ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      ) : (
                        <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                      )}
                      <span>{v.regla}</span>
                    </div>
                    <p className="mt-1 text-[11px] opacity-90">{v.detalle}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Columna derecha: Vista previa de la lámina activa + Comentarios editables */}
          <div className="lg:col-span-8 space-y-4">
            {activeSlide && (
              <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-2xs space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4">
                  <div>
                    <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                      Lámina {activeSlide.numero} de {slides.length} · 16:9 (13,333 × 7,5 in)
                    </div>
                    <h3 className="text-xl font-bold text-slate-900 mt-0.5">{activeSlide.titulo}</h3>
                    <p className="text-xs text-slate-500 mt-0.5">{activeSlide.subtitulo}</p>
                  </div>
                  {(model.esPreliminar || model.sinDatos) && (
                    <span className="px-2.5 py-1 rounded-lg bg-orange-50 border border-orange-200 text-orange-800 text-[11px] font-bold">
                      {model.sinDatos ? 'PENDIENTE DE CARGA' : 'PRELIMINAR (USO INTERNO)'}
                    </span>
                  )}
                </div>

                {/* Resumen visual de datos de la lámina seleccionada */}
                {activeSlide.id === 'portada' && (
                  <div className="border border-slate-200 rounded-xl p-8 text-center space-y-3 bg-white">
                    <div className="text-xs font-bold text-[#002060] tracking-widest">TIMACA</div>
                    <div className="text-3xl font-extrabold text-slate-900">INFORME GESTIÓN DE COSTOS</div>
                    <div className="text-xl font-bold text-[#002060]">
                      {model.mesNombre.toUpperCase()} {model.anio}
                    </div>
                    <div className="text-base text-slate-600">Proyectos Externos</div>
                    <div className="text-xs italic text-slate-400 pt-2">{model.fechaCorteTexto}</div>
                  </div>
                )}

                {activeSlide.id === 'lamina-2' && (
                  <div className="space-y-4">
                    <div className="grid grid-cols-2 gap-3 max-w-md">
                      <div className="border border-slate-300 rounded-lg overflow-hidden text-center">
                        <div className="bg-[#002060] text-white text-xs font-bold py-1">
                          Total {model.mesNombre.slice(0, 3)}
                        </div>
                        <div className="bg-[#F2F2F2] py-2 text-base font-bold text-slate-900">
                          {model.sinDatos ? PENDIENTE_DE_CARGA : fmtUsd(model.lamina2.totalMesUsd)}
                        </div>
                      </div>
                      <div className="border border-slate-300 rounded-lg overflow-hidden text-center">
                        <div className="bg-[#002060] text-white text-xs font-bold py-1">
                          Variación {model.mesNombre.slice(0, 3)}
                        </div>
                        <div className="bg-[#F2F2F2] py-2 text-base font-bold text-slate-900">
                          {model.lamina2.variacionPct !== null
                            ? `${model.lamina2.variacionPct >= 0 ? '▲' : '▼'} ${fmtVE(Math.abs(model.lamina2.variacionPct), 1)} %`
                            : '—'}
                        </div>
                      </div>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs border-collapse">
                        <thead>
                          <tr className="bg-[#002060] text-white">
                            <th className="text-left p-2">Tipo de Costos</th>
                            <th className="text-right p-2">{model.anio - 1}</th>
                            <th className="text-right p-2">Ajuste {model.anio - 1}</th>
                            {model.mesesTabla.map((m) => (
                              <th key={m} className="text-right p-2">
                                {MESES_SIGMA.find((x) => x.num === m)?.corto}
                              </th>
                            ))}
                            <th className="text-right p-2">Total {model.anio}</th>
                          </tr>
                        </thead>
                        <tbody>
                          {model.lamina2.distribucionTipos.map((f) => (
                            <tr key={f.id} className="border-b border-slate-200">
                              <td className="p-2 font-medium text-slate-800">{f.label}</td>
                              <td className="p-2 text-right font-mono">{fmtVE(f.total2025Usd)}</td>
                              <td className="p-2 text-right font-mono">{fmtVE(f.ajuste2025Usd)}</td>
                              {model.mesesTabla.map((m) => (
                                <td key={m} className="p-2 text-right font-mono">
                                  {fmtVE(f.porMes[m] || 0)}
                                </td>
                              ))}
                              <td className="p-2 text-right font-mono font-bold">{fmtVE(f.totalAnioUsd)}</td>
                            </tr>
                          ))}
                          <tr className="bg-[#D9D9D9] border-b border-slate-200 italic">
                            <td className="p-2">Ajuste (Normalizaciones)</td>
                            <td className="p-2 text-right font-mono">—</td>
                            <td className="p-2 text-right font-mono">{fmtVE(model.lamina2.ajuste2025Usd)}</td>
                            {model.mesesTabla.map((m) => (
                              <td key={m} className="p-2 text-right font-mono">
                                {fmtVE(model.lamina2.ajustePorMes[m] || 0)}
                              </td>
                            ))}
                            <td className="p-2 text-right font-mono font-bold">
                              {fmtVE(model.lamina2.ajusteTotalAnioUsd)}
                            </td>
                          </tr>
                          <tr className="bg-[#002060] text-white font-bold">
                            <td className="p-2">Total General</td>
                            <td className="p-2 text-right font-mono">{fmtVE(model.lamina2.total2025Usd)}</td>
                            <td className="p-2 text-right font-mono">{fmtVE(model.lamina2.ajuste2025Usd)}</td>
                            {model.lamina2.serieMensual.map((s) => (
                              <td key={s.mes} className="p-2 text-right font-mono">
                                {s.sinDatos ? PENDIENTE_DE_CARGA : fmtVE(s.totalUsd)}
                              </td>
                            ))}
                            <td className="p-2 text-right font-mono">
                              {fmtVE(model.lamina2.totalGeneralAnioUsd)}
                            </td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {activeSlide.id === 'lamina-3' && (
                  <div className="space-y-4">
                    <div className="grid grid-cols-3 gap-3 max-w-xl">
                      <div className="border border-slate-300 rounded-lg overflow-hidden text-center">
                        <div className="bg-[#002060] text-white text-xs font-bold py-1">
                          Total {model.mesNombre.slice(0, 3)}
                        </div>
                        <div className="bg-[#F2F2F2] py-2 text-sm font-bold">
                          {model.sinDatos ? PENDIENTE_DE_CARGA : fmtUsd(model.lamina3.totalMesUsd)}
                        </div>
                      </div>
                      <div className="border border-slate-300 rounded-lg overflow-hidden text-center">
                        <div className="bg-[#002060] text-white text-xs font-bold py-1">
                          Variación {model.mesNombre.slice(0, 3)}
                        </div>
                        <div className="bg-[#F2F2F2] py-2 text-sm font-bold">
                          {model.lamina3.variacionPct !== null
                            ? `${model.lamina3.variacionPct >= 0 ? '▲' : '▼'} ${fmtVE(Math.abs(model.lamina3.variacionPct), 1)} %`
                            : '—'}
                        </div>
                      </div>
                      <div className="border border-slate-300 rounded-lg overflow-hidden text-center">
                        <div className="bg-[#002060] text-white text-xs font-bold py-1">Nº Proyectos</div>
                        <div className="bg-[#F2F2F2] py-2 text-sm font-bold">
                          {model.lamina3.numProyectosActivos}
                        </div>
                      </div>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs border-collapse">
                        <thead>
                          <tr className="bg-[#002060] text-white">
                            <th className="text-left p-2">Proyecto</th>
                            <th className="text-center p-2">Cta. Auxiliar</th>
                            <th className="text-right p-2">{model.mesNombre}</th>
                            <th className="text-right p-2">Total {model.anio}</th>
                            <th className="text-right p-2">%</th>
                          </tr>
                        </thead>
                        <tbody>
                          {model.lamina3.top80Proyectos.map((p) => (
                            <tr
                              key={p.cuentaAux}
                              className={`border-b border-slate-200 ${p.esOtros ? 'bg-[#D9D9D9] font-semibold' : ''}`}
                            >
                              <td className="p-2">{p.nombreCorto}</td>
                              <td className="p-2 text-center font-mono">{p.esOtros ? '—' : p.cuentaAux}</td>
                              <td className="p-2 text-right font-mono">{fmtVE(p.totalMesUsd)}</td>
                              <td className="p-2 text-right font-mono">{fmtVE(p.totalAnioUsd)}</td>
                              <td className="p-2 text-right font-mono">{fmtVE(p.porcentajeMes, 1)} %</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {activeSlide.id === 'lamina-4' && (
                  <div className="space-y-4">
                    <div>
                      <h4 className="text-xs font-bold text-slate-700 mb-1.5">
                        Proyectos con variaciones importantes ({model.lamina4.proyectosVariacion.length})
                      </h4>
                      <div className="overflow-x-auto">
                        <table className="w-full text-xs border-collapse">
                          <thead>
                            <tr className="bg-[#002060] text-white">
                              <th className="text-left p-2">Proyecto</th>
                              <th className="text-right p-2">Mes ant.</th>
                              <th className="text-right p-2">{model.mesNombre}</th>
                              <th className="text-right p-2">Diferencia</th>
                              <th className="text-right p-2">Variación</th>
                            </tr>
                          </thead>
                          <tbody>
                            {model.lamina4.proyectosVariacion.map((p) => (
                              <tr key={p.cuentaAux} className="border-b border-slate-200">
                                <td className="p-2">{p.nombreCorto}</td>
                                <td className="p-2 text-right font-mono">{fmtVE(p.mesAnteriorUsd)}</td>
                                <td className="p-2 text-right font-mono">{fmtVE(p.mesActualUsd)}</td>
                                <td className="p-2 text-right font-mono">{fmtUsd(p.diferenciaUsd)}</td>
                                <td className="p-2 text-right font-mono font-bold">
                                  {p.variacionPct >= 0 ? '▲' : '▼'} {fmtVE(Math.abs(p.variacionPct), 1)} %
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                    <div>
                      <h4 className="text-xs font-bold text-slate-700 mb-1.5">
                        Voces de gasto con variaciones importantes ({model.lamina4.vocesVariacion.length})
                      </h4>
                      <div className="overflow-x-auto max-h-52">
                        <table className="w-full text-xs border-collapse">
                          <thead>
                            <tr className="bg-[#002060] text-white">
                              <th className="text-left p-2">Categoría</th>
                              <th className="text-left p-2">Voz de Gasto</th>
                              <th className="text-right p-2">Diferencia</th>
                              <th className="text-right p-2">Variación</th>
                            </tr>
                          </thead>
                          <tbody>
                            {model.lamina4.vocesVariacion.slice(0, 10).map((v, i) => (
                              <tr key={`${v.categoria}-${v.vozGasto}-${i}`} className="border-b border-slate-200">
                                <td className="p-2">{v.categoria}</td>
                                <td className="p-2">{v.vozGasto}</td>
                                <td className="p-2 text-right font-mono">{fmtUsd(v.diferenciaUsd)}</td>
                                <td className="p-2 text-right font-mono font-bold">
                                  {v.variacionPct >= 0 ? '▲' : '▼'} {fmtVE(Math.abs(v.variacionPct), 1)} %
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>
                )}

                {activeSlide.id === 'lamina-5' && (
                  <div className="overflow-x-auto max-h-96">
                    <table className="w-full text-xs border-collapse">
                      <thead>
                        <tr className="bg-[#002060] text-white">
                          <th className="text-center p-2">Cta. Auxiliar</th>
                          <th className="text-left p-2">Proyecto</th>
                          <th className="text-right p-2">{model.mesNombre}</th>
                          <th className="text-right p-2">Acumulado 2024+</th>
                          <th className="text-right p-2">Presupuesto</th>
                          <th className="text-right p-2">% consumo</th>
                        </tr>
                      </thead>
                      <tbody>
                        {model.lamina5.filas.map((f) => (
                          <tr
                            key={f.cuentaAux}
                            className={`border-b border-slate-200 ${f.esSoloNormalizacion ? 'bg-[#D9D9D9]' : ''}`}
                          >
                            <td className="p-2 text-center font-mono">{f.cuentaAux}</td>
                            <td className="p-2">{f.nombreCorto}</td>
                            <td className="p-2 text-right font-mono">
                              {fmtVE(f.totalMesUsd + f.ajusteMesUsd)}
                            </td>
                            <td className="p-2 text-right font-mono">{fmtVE(f.acumuladoDesde2024Usd)}</td>
                            <td className="p-2 text-right font-mono">
                              {f.presupuestoUsd !== null ? fmtVE(f.presupuestoUsd) : 'Sin presupuesto'}
                            </td>
                            <td
                              className={`p-2 text-right font-mono font-bold ${
                                f.excedePresupuesto ? 'bg-[#FFC7CE] text-[#9C0006]' : ''
                              }`}
                            >
                              {f.porcentajeConsumo !== null ? `${fmtVE(f.porcentajeConsumo, 1)} %` : '—'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {activeSlide.id === 'lamina-6' && (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs border-collapse">
                      <thead>
                        <tr className="bg-[#002060] text-white">
                          <th className="text-left p-2">Voz de Gasto</th>
                          {model.lamina6.top3Proyectos.map((tp) => (
                            <th key={tp.cuentaAux} className="text-right p-2">
                              {tp.nombreCorto}
                            </th>
                          ))}
                          <th className="text-right p-2">Otros</th>
                          <th className="text-right p-2">Total</th>
                        </tr>
                      </thead>
                      <tbody>
                        {model.lamina6.matrizVoces.slice(0, 8).map((v) => (
                          <tr key={v.vozGasto} className="border-b border-slate-200">
                            <td className="p-2">{v.vozGasto}</td>
                            {model.lamina6.top3Proyectos.map((tp) => (
                              <td key={tp.cuentaAux} className="p-2 text-right font-mono">
                                {fmtVE(v.porProyecto[tp.cuentaAux] || 0)}
                              </td>
                            ))}
                            <td className="p-2 text-right font-mono">{fmtVE(v.otrosUsd)}</td>
                            <td className="p-2 text-right font-mono font-bold">{fmtVE(v.totalUsd)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {activeSlide.id === 'indirectos' && (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs border-collapse">
                      <thead>
                        <tr className="bg-[#002060] text-white">
                          <th className="text-left p-2">Cta. Auxiliar</th>
                          <th className="text-right p-2">Base MOD</th>
                          <th className="text-right p-2">%</th>
                          <th className="text-right p-2">Prorrateo Indirectos</th>
                        </tr>
                      </thead>
                      <tbody>
                        {model.laminaIndirectos.prorrateo.map((p) => (
                          <tr key={p.cuentaAux} className="border-b border-slate-200">
                            <td className="p-2">
                              {p.cuentaAux} ({p.nombreCorto})
                            </td>
                            <td className="p-2 text-right font-mono">{fmtVE(p.baseModUsd)}</td>
                            <td className="p-2 text-right font-mono">{fmtVE(p.porcentaje, 1)} %</td>
                            <td className="p-2 text-right font-mono font-bold">{fmtVE(p.prorrateoUsd)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {activeSlide.id.startsWith('proy-') && (
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700">
                    Vista previa del bloque de proyecto detallado ({activeSlide.titulo}). Los datos y gráficos
                    nativos (Evolutivo, Mano de Obra por semana/mes, Servicios Directos y Horas Máquina) se
                    incluirán completos en el `.pptx`.
                  </div>
                )}

                {/* Cuadros de comentario editables (§10.1 punto 3) */}
                {activeSlide.commentKeys.length > 0 && (
                  <div className="pt-4 border-t border-slate-200 space-y-3">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600">
                      {soloLectura
                        ? `Comentarios de la lámina (solo lectura · ${model.mesNombre} ${model.anio})`
                        : `Comentarios editables de la lámina (guardados para ${model.mesNombre} ${model.anio})`}
                    </h4>
                    {!soloLectura && commentFeedback && (
                      <div className="text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
                        {commentFeedback}
                      </div>
                    )}
                    {activeSlide.commentKeys.map((ck) => (
                      <div key={ck.key} className="bg-[#F2F2F2] border border-[#AEAEAE] rounded-xl p-3 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <label className="text-xs font-bold text-slate-800">{ck.label}</label>
                          {!soloLectura && (
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() =>
                                  setComentarios((prev) => ({
                                    ...prev,
                                    [ck.key]: model.comentariosDefault[ck.key] || INFORMACION_NO_DISPONIBLE,
                                  }))
                                }
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white border border-slate-300 text-[11px] font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                              >
                                <RotateCcw className="w-3 h-3" />
                                Sugerencia automática
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleGuardarComentario(ck.key)}
                                disabled={savingCommentKey === ck.key}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#002060] text-white text-[11px] font-semibold hover:bg-[#001744] cursor-pointer disabled:opacity-50"
                              >
                                {savingCommentKey === ck.key ? (
                                  <Loader2 className="w-3 h-3 animate-spin" />
                                ) : (
                                  <Save className="w-3 h-3" />
                                )}
                                Guardar
                              </button>
                            </div>
                          )}
                        </div>
                        <textarea
                          rows={2}
                          readOnly={soloLectura}
                          value={comentarios[ck.key] ?? ''}
                          onChange={(e) => {
                            if (soloLectura) return;
                            setComentarios((prev) => ({ ...prev, [ck.key]: e.target.value }));
                          }}
                          placeholder={INFORMACION_NO_DISPONIBLE}
                          className={`w-full rounded-lg border border-slate-300 px-3 py-2 text-xs italic focus:outline-none ${
                            soloLectura
                              ? 'bg-slate-100/80 text-slate-700 cursor-default'
                              : 'bg-white text-slate-800 focus:ring-2 focus:ring-[#002060]/30'
                          }`}
                        />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
