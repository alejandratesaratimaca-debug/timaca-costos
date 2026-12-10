/**
 * SIGMA · Servicio de Datos para Informe PPT de Proyectos Internos (Etapa 9)
 *
 * Fuente única (solo lectura, idéntica a Etapa 6):
 * - Totales, series, cuentas y variaciones: `costosCentralService.ts` (`getCostos`, `getDetalleExplorador`)
 * - Mano de Obra Directa Flota (2024–jun 2026): `internosModFlotaService.ts` (`getModFlotaOficial`)
 * - Mano de Obra Directa Flota (jul 2026+, D27 mes calendario): `sigma_preliminar_mod`
 * - Fecha de corte y comentarios por lámina: Supabase (`costos_cierres_mes`, `sigma_informes_comentarios` con `tipo_informe = 'internos'`)
 *
 * Reglas (§1, D7, D11–D27, INFORME_INTERNOS_SPEC.md):
 * - Cero datos ficticios o cifras escritas en código (D17).
 * - D24: CAPEX incluye Activos Productivos; Mantto. Flota incluye MOD de equipos móviles;
 *   Total OPEX = Flota + Infraestructura; Administración NO entra en Total OPEX ni en Total del mes.
 * - Si un dato no existe, se devuelve null / vacío para mostrar "Información no disponible".
 */

import { supabase } from '../lib/supabaseClient';
import {
  DEFAULT_FILTROS_GLOBALES,
  EstadoCierreMes,
  MESES_SIGMA,
  NOMBRES_CORTOS_CUENTAS,
  acortarNombreProyecto,
  esMesSinDatosExternos,
  getEstadoCierreMes,
} from '../context/FiltrosGlobalesContext';
import {
  CategoriaOficial,
  ExploradorRegistroFuente,
  ParametrosCostos,
  ResultadoCostosCentral,
  getCostos,
  getDetalleExplorador,
} from './costosCentralService';
import {
  ModFlotaPorGrupo,
  ModFlotaResultado,
  ModFlotaSemana,
  getModFlotaOficial,
} from './internosModFlotaService';
import {
  GRUPOS_EQUIPO_PLANTILLA,
  GrupoEquipoPlantilla,
  calcVariacionPct,
  clasificarTipoEquipoPlantilla,
  esCuentaGrua,
} from '../components/internos/internosUtils';
import {
  ComentarioLamimaMap,
  TipoInformePeriodo,
} from './informeExternosDataService';
import { formatLocaleVE, INFORMACION_NO_DISPONIBLE } from '../utils/formato';
import {
  fetchAdmon,
  fetchCapex,
  fetchHorasHombre,
  fetchManttoActivos,
  fetchManttoGruas,
  fetchManttoInfra,
  fetchResumenEjecutivo,
} from './danielaApi';
import type { ResumenEjecutivoData } from '../components/daniela/ResumenEjecutivo';
import type { CapexModuleData } from '../components/daniela/CapexModule';
import type { ManttoActivosData } from '../components/daniela/ManttoActivosModule';
import type { ManttoGruasData } from '../components/daniela/ManttoGruasModule';
import type { ManttoInfraData } from '../components/daniela/ManttoInfraModule';
import type { AdmonModuleData } from '../components/daniela/AdmonModule';
import type { HorasHombreData } from '../components/daniela/HorasHombreModule';
import type { ParetoVocesMatrix } from '../components/daniela/TopVocesParetoTable';

const STORAGE_KEY_COMENTARIOS = 'sigma_informes_comentarios_fallback_v1';

export interface InformeInternosParams {
  anio: number;
  tipoPeriodo: TipoInformePeriodo;
  mes: number;
  mesDesde: number;
  mesHasta: number;
  incluirNormalizaciones?: boolean;
}

export interface FilaResumenMensualInternos {
  id: 'capex' | 'flota' | 'infra' | 'total';
  label: string;
  porMes: Record<number, number>;
  acumuladoUsd: number;
}

export interface FilaCapexProyecto {
  cuentaAux: string;
  nombre: string;
  nombreCorto: string;
  monto2025: number;
  ajuste2025: number;
  porMes: Record<number, number>;
  totalAnioSinAjuste: number;
  totalAnioConAjuste: number;
  montoMes: number;
  montoMesAnt: number | null;
  diferenciaUsd: number;
  variacionPct: number | null;
}

export interface TarjetaVariacionCapex {
  cuentaAux: string;
  nombreCorto: string;
  montoMesUsd: number;
  variacionPct: number | null;
  claveComentario: string;
  vocesDefault: string;
}

export interface MatrizVozProyectoRow {
  categoria: CategoriaOficial;
  vozGasto: string;
  porProyecto: Record<string, number>;
  otrosUsd: number;
  totalUsd: number;
  itemsDetalle: Array<{
    descripcion: string;
    cuentaAux: string;
    nombreCorto: string;
    totalUsd: number;
  }>;
}

export interface FilaEquipoFlota {
  cuentaAux: string;
  nombre: string;
  nombreCorto: string;
  grupo: GrupoEquipoPlantilla;
  esGrua: boolean;
  ajuste2025: number;
  porMes: Record<number, number>;
  totalAnio: number;
  montoMes: number;
  montoMesAnt: number | null;
  diferenciaUsd: number;
  variacionPct: number | null;
  miniSerie: number[];
}

export interface FilaGrupoFlota {
  grupo: GrupoEquipoPlantilla;
  ajuste2025: number;
  porMes: Record<number, number>;
  totalAnio: number;
  montoMes: number;
}

export interface MatrizVozGrupoFlotaRow {
  categoria: 'Materiales Directos' | 'Servicios Directos' | 'Mano de Obra Directa';
  vozGasto: string;
  porGrupo: Record<GrupoEquipoPlantilla, number>;
  totalUsd: number;
  itemsDetalle: Array<{
    descripcion: string;
    cuentaAux: string;
    nombreCorto: string;
    totalUsd: number;
  }>;
}

export interface FilaCuentaInfra {
  cuentaAux: string;
  nombre: string;
  nombreCorto: string;
  ajuste2025: number;
  porMes: Record<number, number>;
  totalAnio: number;
  montoMes: number;
  montoMesAnt: number | null;
  diferenciaUsd: number;
  variacionPct: number | null;
}

export interface FilaCuentaAdmon {
  cuentaAux: string;
  nombre: string;
  nombreCorto: string;
  porMes: Record<number, number>;
  totalAnio: number;
  montoMes: number;
  montoMesAnt: number | null;
  diferenciaUsd: number;
  variacionPct: number | null;
}

export interface InformeInternosDataModel {
  anio: number;
  tipoPeriodo: TipoInformePeriodo;
  mesCorte: number;
  mesDesde: number;
  mesHasta: number;
  mesNombre: string;
  mesAnteriorNombre: string | null;
  etiquetaPeriodo: string;
  estadoCierre: EstadoCierreMes | 'mixto';
  etiquetaEstado: string;
  esPreliminar: boolean;
  sinDatos: boolean;
  fechaCorteTexto: string;
  requiereSesionSupabase: boolean;
  mesesColumnas: number[];

  // Lámina 2: Resumen Ejecutivo
  lamina2: {
    capexMes: number;
    capexAnt: number | null;
    capexVarPct: number | null;
    flotaMes: number;
    flotaAnt: number | null;
    flotaVarPct: number | null;
    infraMes: number;
    infraAnt: number | null;
    infraVarPct: number | null;
    totalOpex: number;
    opexAnt: number | null;
    opexVarPct: number | null;
    totalMes: number;
    totalMesAnt: number | null;
    totalVarPct: number | null;
    serieEvolutivo: Array<{
      mes: number;
      mesCorto: string;
      capex: number;
      flota: number;
      infra: number;
    }>;
    distribucionTorta: Array<{
      label: string;
      montoUsd: number;
      porcentaje: number;
    }>;
    tabla: FilaResumenMensualInternos[];
  };

  // Lámina 3: Proyectos Internos - CAPEX
  lamina3: {
    totalMesUsd: number;
    totalMesAntUsd: number | null;
    variacionPct: number | null;
    acumuladoSinAjusteUsd: number;
    mayorProyecto: FilaCapexProyecto | null;
    serieEvolutivo: Array<{ mes: number; mesCorto: string; montoUsd: number }>;
    proyectos: FilaCapexProyecto[];
    total2025: number;
    totalAjuste2025: number;
    totalPorMes: Record<number, number>;
    totalAnioConAjuste: number;
  };

  // Lámina 4: Variación Por Proyecto (CAPEX)
  lamina4: {
    barras: FilaCapexProyecto[];
    tarjetas: TarjetaVariacionCapex[];
  };

  // Lámina 5: Voces de Gasto - Top 80% | CAPEX
  lamina5: {
    proyectosColumnas: Array<{ cuentaAux: string; nombreCorto: string }>;
    filasMateriales: MatrizVozProyectoRow[];
    subtotalMaterialesPorProyecto: Record<string, number>;
    subtotalMaterialesOtros: number;
    subtotalMaterialesTotal: number;
    filasServicios: MatrizVozProyectoRow[];
    subtotalServiciosPorProyecto: Record<string, number>;
    subtotalServiciosOtros: number;
    subtotalServiciosTotal: number;
    totalGeneralPorProyecto: Record<string, number>;
    totalGeneralOtros: number;
    totalGeneral: number;
    topVocesBarras: Array<{ vozGasto: string; totalUsd: number }>;
    detalleVocesDefault: string;
  };

  // Lámina 6: Mantto. Flota - OPEX
  lamina6: {
    totalMesUsd: number;
    totalMesAntUsd: number | null;
    variacionPct: number | null;
    acumuladoAnioUsd: number;
    equipoMayorVar: FilaEquipoFlota | null;
    serieEvolutivoTotal: Array<{ mes: number; mesCorto: string; montoUsd: number }>;
    serieGruasVsOtros: Array<{
      mes: number;
      mesCorto: string;
      gruasUsd: number;
      otrosUsd: number;
    }>;
    porGrupo: FilaGrupoFlota[];
    totalAjuste2025: number;
    totalPorMes: Record<number, number>;
    totalAnio: number;
    top10Equipos: FilaEquipoFlota[];
  };

  // Lámina 7: Voces de Gasto - Top 80% | Mantto. Flota (OPEX)
  lamina7: {
    grupos: readonly GrupoEquipoPlantilla[];
    filasMateriales: MatrizVozGrupoFlotaRow[];
    subtotalMateriales: Record<GrupoEquipoPlantilla, number>;
    totalMateriales: number;
    filasServicios: MatrizVozGrupoFlotaRow[];
    subtotalServicios: Record<GrupoEquipoPlantilla, number>;
    totalServicios: number;
    filasMod: MatrizVozGrupoFlotaRow[];
    subtotalMod: Record<GrupoEquipoPlantilla, number>;
    totalMod: number;
    totalDirectosPorGrupo: Record<GrupoEquipoPlantilla, number>;
    totalCostosDirectos: number;
    distribucionTorta: Array<{ label: string; montoUsd: number; porcentaje: number }>;
    detalleVocesDefault: string;
  };

  // Lámina 8: Mantto. Equipos Móviles - OPEX: MOD
  lamina8: ModFlotaResultado;

  // Lámina 9: Mantto. Infraestructura - OPEX
  lamina9: {
    totalMesUsd: number;
    totalMesAntUsd: number | null;
    variacionPct: number | null;
    acumuladoAnioUsd: number;
    mayorIncremento: FilaCuentaInfra | null;
    serieEvolutivo: Array<{ mes: number; mesCorto: string; montoUsd: number }>;
    barrasVariacion: FilaCuentaInfra[];
    cuentas: FilaCuentaInfra[];
    totalAjuste2025: number;
    totalPorMes: Record<number, number>;
    totalAnio: number;
  };

  // Lámina 10: Mantto. Grúas - OPEX
  lamina10: {
    totalMesUsd: number;
    totalMesAntUsd: number | null;
    variacionPct: number | null;
    acumuladoAnioUsd: number;
    gruaMayorGasto: FilaEquipoFlota | null;
    gruasActivas: number;
    serieEvolutivo: Array<{ mes: number; mesCorto: string; montoUsd: number }>;
    top5Gruas: Array<{ label: string; montoUsd: number }>;
    detalleVariaciones: FilaEquipoFlota[];
    textoSubieronBajaronDefault: string;
  };

  // Lámina 11: Gastos de Administración
  lamina11: {
    totalMesUsd: number;
    totalMesAntUsd: number | null;
    variacionPct: number | null;
    acumuladoAnioUsd: number;
    materialesMesUsd: number;
    serviciosMesUsd: number;
    cuentaMayorGasto: FilaCuentaAdmon | null;
    cuentaMayorVariacion: FilaCuentaAdmon | null;
    serieEvolutivo: Array<{
      mes: number;
      mesCorto: string;
      montoUsd: number;
      materialesUsd: number;
      serviciosUsd: number;
    }>;
    cuentas: FilaCuentaAdmon[];
    totalPorMes: Record<number, number>;
    totalAnio: number;
  };

  comentariosDefault: ComentarioLamimaMap;
  comentariosGuardados: ComentarioLamimaMap;
}

function getMesInfo(mesNum: number) {
  return MESES_SIGMA.find((m) => m.num === mesNum) || MESES_SIGMA[0];
}

function nombreCortoCuenta(cuentaAux: string, nombreLargo?: string): string {
  return acortarNombreProyecto(cuentaAux, nombreLargo);
}

function fmtVE(v: number, dec = 0): string {
  return formatLocaleVE(v, {
    minimumFractionDigits: dec,
    maximumFractionDigits: dec,
    respetarToggleDecimales: false,
  });
}

async function cargarComentariosInternos(anio: number, mes: number): Promise<ComentarioLamimaMap> {
  const out: ComentarioLamimaMap = {};
  try {
    const raw = localStorage.getItem(`${STORAGE_KEY_COMENTARIOS}:${anio}:${mes}:internos`);
    if (raw) Object.assign(out, JSON.parse(raw));
  } catch {
    // ignore storage errors
  }

  if (!supabase) return out;
  try {
    const { data, error } = await supabase
      .from('sigma_informes_comentarios')
      .select('clave_lamina, comentario')
      .eq('anio', anio)
      .eq('mes', mes)
      .eq('tipo_informe', 'internos');
    if (!error && Array.isArray(data)) {
      for (const row of data) {
        if (row.clave_lamina) {
          out[String(row.clave_lamina)] = String(row.comentario ?? '');
        }
      }
    }
  } catch {
    // fallback localStorage
  }
  return out;
}

async function obtenerFechaCorteTexto(anio: number, mesCorte: number): Promise<string> {
  const mesInfo = getMesInfo(mesCorte);
  const estado = getEstadoCierreMes(anio, mesCorte);
  const fallback =
    estado === 'cerrado'
      ? `Corte cerrado (${mesInfo.nombre} ${anio} · Master Oficial)`
      : `Corte preliminar al cierre de ${mesInfo.nombre} ${anio}`;

  if (!supabase) return fallback;
  try {
    const { data, error } = await supabase
      .from('costos_cierres_mes')
      .select('fecha_cierre, estado')
      .eq('anio', anio)
      .eq('mes', mesCorte)
      .limit(1);
    if (!error && data && data.length > 0 && data[0].fecha_cierre) {
      return `Corte al ${String(data[0].fecha_cierre)} (${String(data[0].estado || estado)})`;
    }
  } catch {
    // ignore
  }
  return fallback;
}

async function explorarRegistrosInternos(
  filtros: ParametrosCostos,
  categorias: CategoriaOficial[],
  incluirAjustes: boolean
): Promise<ExploradorRegistroFuente[]> {
  const resultados = await Promise.all(
    categorias.map((categoria) =>
      getDetalleExplorador({ filtros, categoria, agruparPor: 'voz_gasto', incluirAjustes })
    )
  );
  return resultados.flatMap((r) => r.registrosFuentePlanos || []);
}

/**
 * Consulta MOD Flota para cualquier rango de meses:
 * - <= jun 2026: `getModFlotaOficial` (`sigma_oficial_mod_hm`)
 * - >= jul 2026: `sigma_preliminar_mod` (`clasificacion = 'Mantto Flota (OPEX)'`),
 *   ya prorrateado por mes calendario según D27.
 */
async function getModFlotaCompleto(
  anio: number,
  meses: number[]
): Promise<ModFlotaResultado> {
  const mesesOficiales = meses.filter((m) => anio < 2026 || (anio === 2026 && m <= 6));
  const mesesPreliminares = meses.filter((m) => anio > 2026 || (anio === 2026 && m >= 7));

  if (mesesPreliminares.length === 0) {
    return getModFlotaOficial(anio, mesesOficiales);
  }

  const grupoMap = new Map<
    GrupoEquipoPlantilla,
    { trabajadores: number; horas: number; costoUsd: number }
  >();
  GRUPOS_EQUIPO_PLANTILLA.forEach((g) =>
    grupoMap.set(g, { trabajadores: 0, horas: 0, costoUsd: 0 })
  );
  const semanaMap = new Map<
    number,
    { horas: number; costoUsd: number; trabajadores: number }
  >();

  let tieneDatos = false;
  let requiereSesion = false;

  if (mesesOficiales.length > 0) {
    const oficial = await getModFlotaOficial(anio, mesesOficiales);
    if (oficial.requiereSesion) requiereSesion = true;
    if (oficial.disponible) {
      tieneDatos = true;
      for (const g of oficial.porGrupo) {
        const entry = grupoMap.get(g.grupo)!;
        entry.horas += g.horas;
        entry.costoUsd += g.costoUsd;
        entry.trabajadores = Math.max(entry.trabajadores, g.trabajadores);
      }
      for (const s of oficial.porSemana) {
        const entry = semanaMap.get(s.semana) || { horas: 0, costoUsd: 0, trabajadores: 0 };
        entry.horas += s.horas;
        entry.costoUsd += s.costoUsd;
        entry.trabajadores = Math.max(entry.trabajadores, s.trabajadores);
        semanaMap.set(s.semana, entry);
      }
    }
  }

  if (mesesPreliminares.length > 0 && supabase) {
    const { data: sess } = await supabase.auth.getSession();
    if (!sess?.session) {
      requiereSesion = true;
    } else {
      const { data: rows, error } = await supabase
        .from('sigma_preliminar_mod')
        .select('anio, mes, semana, cuenta_aux, horas, total_usd, trabajadores_distintos')
        .eq('anio', anio)
        .in('mes', mesesPreliminares)
        .eq('clasificacion', 'Mantto Flota (OPEX)');

      if (!error && Array.isArray(rows) && rows.length > 0) {
        tieneDatos = true;
        for (const r of rows) {
          const grupo = clasificarTipoEquipoPlantilla(null, null, String(r.cuenta_aux || ''));
          const entry = grupoMap.get(grupo)!;
          const hrs = Number(r.horas) || 0;
          const usd = Number(r.total_usd) || 0;
          const trab = Number(r.trabajadores_distintos) || 0;

          entry.horas += hrs;
          entry.costoUsd += usd;
          entry.trabajadores += trab;

          const sem = Number(r.semana) || 0;
          if (sem > 0) {
            const sEntry = semanaMap.get(sem) || { horas: 0, costoUsd: 0, trabajadores: 0 };
            sEntry.horas += hrs;
            sEntry.costoUsd += usd;
            sEntry.trabajadores += trab;
            semanaMap.set(sem, sEntry);
          }
        }
      }
    }
  }

  if (!tieneDatos) {
    return {
      disponible: false,
      requiereSesion,
      nota: requiereSesion
        ? 'Inicia sesión con Supabase Auth para consultar la MOD de equipos móviles.'
        : 'Información no disponible para el período seleccionado (MOD calendario D27).',
      totalTrabajadores: 0,
      totalHoras: 0,
      totalCostoUsd: 0,
      porGrupo: [],
      porSemana: [],
    };
  }

  const porGrupo: ModFlotaPorGrupo[] = GRUPOS_EQUIPO_PLANTILLA.map((grupo) => {
    const g = grupoMap.get(grupo)!;
    return {
      grupo,
      trabajadores: g.trabajadores,
      horas: g.horas,
      costoUsd: g.costoUsd,
      tarifaPromedio: g.horas > 0 ? g.costoUsd / g.horas : 0,
    };
  }).filter((g) => g.horas > 0 || g.costoUsd > 0);

  const porSemana: ModFlotaSemana[] = Array.from(semanaMap.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([semana, s]) => ({
      semana,
      etiqueta: `Sem ${semana}`,
      horas: s.horas,
      costoUsd: s.costoUsd,
      trabajadores: s.trabajadores,
    }));

  return {
    disponible: true,
    requiereSesion: false,
    nota: mesesPreliminares.length > 0 ? 'Preliminar (D27 · mes calendario)' : null,
    totalTrabajadores: porGrupo.reduce((s, g) => s + g.trabajadores, 0),
    totalHoras: porGrupo.reduce((s, g) => s + g.horas, 0),
    totalCostoUsd: porGrupo.reduce((s, g) => s + g.costoUsd, 0),
    porGrupo,
    porSemana,
  };
}

const MES_KEYS_DANIELA = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
] as const;

function mesKeyFromNum(m: number): string {
  return MES_KEYS_DANIELA[m - 1] || 'enero';
}

function mapMesesRecord(
  mesesObj: Record<string, number> | undefined,
  mesesColumnas: number[]
): Record<number, number> {
  const out: Record<number, number> = {};
  if (!mesesObj) return out;
  for (const m of mesesColumnas) {
    out[m] = Number(mesesObj[mesKeyFromNum(m)] || 0);
  }
  return out;
}

function mapParetoCapex(
  pareto: ParetoVocesMatrix | undefined,
  fallbackCols: Array<{ cuentaAux: string; nombreCorto: string }>
) {
  if (!pareto || !Array.isArray(pareto.sections) || pareto.sections.length === 0) {
    return {
      proyectosColumnas: fallbackCols,
      filasMateriales: [] as MatrizVozProyectoRow[],
      subtotalMaterialesPorProyecto: {} as Record<string, number>,
      subtotalMaterialesOtros: 0,
      subtotalMaterialesTotal: 0,
      filasServicios: [] as MatrizVozProyectoRow[],
      subtotalServiciosPorProyecto: {} as Record<string, number>,
      subtotalServiciosOtros: 0,
      subtotalServiciosTotal: 0,
      totalGeneralPorProyecto: {} as Record<string, number>,
      totalGeneralOtros: 0,
      totalGeneral: 0,
      topVocesBarras: [] as Array<{ vozGasto: string; totalUsd: number }>,
      detalleVocesDefault: INFORMACION_NO_DISPONIBLE,
    };
  }

  const nonOtrosCols = (pareto.columns || []).filter((c) => !c.isOtros).slice(0, 4);
  const proyectosColumnas =
    nonOtrosCols.length > 0
      ? nonOtrosCols.map((c) => ({
          cuentaAux: c.key,
          nombreCorto: c.label || c.key,
        }))
      : fallbackCols;
  const otrosCols = (pareto.columns || []).filter(
    (c) => c.isOtros || !proyectosColumnas.some((pc) => pc.cuentaAux === c.key)
  );

  const mapSection = (
    secKey: 'materiales' | 'servicios',
    categoria: CategoriaOficial
  ): {
    filas: MatrizVozProyectoRow[];
    porProy: Record<string, number>;
    otros: number;
    total: number;
  } => {
    const sec = pareto.sections.find((s) => s.key === secKey);
    const porProy: Record<string, number> = {};
    proyectosColumnas.forEach((c) => {
      porProy[c.cuentaAux] = 0;
    });
    if (!sec) return { filas: [], porProy, otros: 0, total: 0 };

    const filas: MatrizVozProyectoRow[] = (sec.rows || []).slice(0, 8).map((r) => {
      const porProyecto: Record<string, number> = {};
      proyectosColumnas.forEach((c) => {
        porProyecto[c.cuentaAux] = Number(r.values?.[c.cuentaAux] || 0);
      });
      const otrosUsd = otrosCols.reduce((s, oc) => s + Number(r.values?.[oc.key] || 0), 0);
      return {
        categoria,
        vozGasto: r.voz,
        porProyecto,
        otrosUsd,
        totalUsd: Number(r.totalUsd || 0),
        itemsDetalle: [],
      };
    });

    proyectosColumnas.forEach((c) => {
      porProy[c.cuentaAux] = Number(
        sec.subtotals?.[c.cuentaAux] ?? filas.reduce((s, f) => s + (f.porProyecto[c.cuentaAux] || 0), 0)
      );
    });
    const otros = otrosCols.reduce(
      (s, oc) => s + Number(sec.subtotals?.[oc.key] || 0),
      0
    );
    const total = Number(sec.totalUsd ?? filas.reduce((s, f) => s + f.totalUsd, 0));
    return { filas, porProy, otros, total };
  };

  const mat = mapSection('materiales', 'Materiales Directos');
  const serv = mapSection('servicios', 'Servicios Directos');
  const totalGeneralPorProyecto: Record<string, number> = {};
  proyectosColumnas.forEach((c) => {
    totalGeneralPorProyecto[c.cuentaAux] =
      (mat.porProy[c.cuentaAux] || 0) + (serv.porProy[c.cuentaAux] || 0);
  });

  const todasVoces = [...mat.filas, ...serv.filas].sort((a, b) => b.totalUsd - a.totalUsd);
  const detalleVocesDefault =
    todasVoces.length > 0
      ? todasVoces
          .slice(0, 4)
          .map((v) => `${v.vozGasto.toUpperCase()}: $ ${fmtVE(v.totalUsd / 1000, 1)}k.`)
          .join('\n')
      : INFORMACION_NO_DISPONIBLE;

  return {
    proyectosColumnas,
    filasMateriales: mat.filas,
    subtotalMaterialesPorProyecto: mat.porProy,
    subtotalMaterialesOtros: mat.otros,
    subtotalMaterialesTotal: mat.total,
    filasServicios: serv.filas,
    subtotalServiciosPorProyecto: serv.porProy,
    subtotalServiciosOtros: serv.otros,
    subtotalServiciosTotal: serv.total,
    totalGeneralPorProyecto,
    totalGeneralOtros: mat.otros + serv.otros,
    totalGeneral: mat.total + serv.total,
    topVocesBarras: todasVoces.slice(0, 8).map((v) => ({
      vozGasto: v.vozGasto,
      totalUsd: v.totalUsd,
    })),
    detalleVocesDefault,
  };
}

function mapParetoFlota(pareto: ParetoVocesMatrix | undefined) {
  const emptySub = () => {
    const out = {} as Record<GrupoEquipoPlantilla, number>;
    GRUPOS_EQUIPO_PLANTILLA.forEach((g) => {
      out[g] = 0;
    });
    return out;
  };

  if (!pareto || !Array.isArray(pareto.sections) || pareto.sections.length === 0) {
    return {
      grupos: GRUPOS_EQUIPO_PLANTILLA,
      filasMateriales: [] as MatrizVozGrupoFlotaRow[],
      subtotalMateriales: emptySub(),
      totalMateriales: 0,
      filasServicios: [] as MatrizVozGrupoFlotaRow[],
      subtotalServicios: emptySub(),
      totalServicios: 0,
      filasMod: [] as MatrizVozGrupoFlotaRow[],
      subtotalMod: emptySub(),
      totalMod: 0,
      totalDirectosPorGrupo: emptySub(),
      totalCostosDirectos: 0,
      distribucionTorta: [
        { label: 'Materiales Directos', montoUsd: 0, porcentaje: 0 },
        { label: 'Servicios Directos', montoUsd: 0, porcentaje: 0 },
        { label: 'Mano de Obra Directa', montoUsd: 0, porcentaje: 0 },
      ],
      detalleVocesDefault: INFORMACION_NO_DISPONIBLE,
    };
  }

  const mapColToGrupo = (colKey: string, colLabel: string): GrupoEquipoPlantilla =>
    clasificarTipoEquipoPlantilla(colLabel || colKey, colLabel || colKey, colKey);

  const mapSec = (
    secKey: 'materiales' | 'servicios' | 'mdo',
    categoria: 'Materiales Directos' | 'Servicios Directos' | 'Mano de Obra Directa'
  ) => {
    const sec = pareto.sections.find((s) => s.key === secKey);
    const subtotal = emptySub();
    if (!sec) return { filas: [] as MatrizVozGrupoFlotaRow[], subtotal, total: 0 };

    const filas: MatrizVozGrupoFlotaRow[] = (sec.rows || []).slice(0, 8).map((r) => {
      const porGrupo = emptySub();
      for (const col of pareto.columns || []) {
        const g = mapColToGrupo(col.key, col.label || col.fullLabel || col.key);
        porGrupo[g] += Number(r.values?.[col.key] || 0);
      }
      return {
        categoria,
        vozGasto: r.voz,
        porGrupo,
        totalUsd: Number(r.totalUsd || 0),
        itemsDetalle: [],
      };
    });

    for (const col of pareto.columns || []) {
      const g = mapColToGrupo(col.key, col.label || col.fullLabel || col.key);
      subtotal[g] += Number(sec.subtotals?.[col.key] || 0);
    }
    const total = Number(sec.totalUsd ?? filas.reduce((s, f) => s + f.totalUsd, 0));
    return { filas, subtotal, total };
  };

  const mat = mapSec('materiales', 'Materiales Directos');
  const serv = mapSec('servicios', 'Servicios Directos');
  const mod = mapSec('mdo', 'Mano de Obra Directa');

  const totalDirectosPorGrupo = emptySub();
  GRUPOS_EQUIPO_PLANTILLA.forEach((g) => {
    totalDirectosPorGrupo[g] = (mat.subtotal[g] || 0) + (serv.subtotal[g] || 0) + (mod.subtotal[g] || 0);
  });
  const totalCostosDirectos = mat.total + serv.total + mod.total;
  const todasVoces = [...mat.filas, ...serv.filas, ...mod.filas].sort((a, b) => b.totalUsd - a.totalUsd);
  const detalleVocesDefault =
    todasVoces.length > 0
      ? todasVoces
          .slice(0, 4)
          .map((v) => `${v.vozGasto.toUpperCase()}: $ ${fmtVE(v.totalUsd / 1000, 1)}k.`)
          .join('\n')
      : INFORMACION_NO_DISPONIBLE;

  return {
    grupos: GRUPOS_EQUIPO_PLANTILLA,
    filasMateriales: mat.filas,
    subtotalMateriales: mat.subtotal,
    totalMateriales: mat.total,
    filasServicios: serv.filas,
    subtotalServicios: serv.subtotal,
    totalServicios: serv.total,
    filasMod: mod.filas,
    subtotalMod: mod.subtotal,
    totalMod: mod.total,
    totalDirectosPorGrupo,
    totalCostosDirectos,
    distribucionTorta: [
      {
        label: 'Materiales Directos',
        montoUsd: mat.total,
        porcentaje: totalCostosDirectos > 0 ? (mat.total / totalCostosDirectos) * 100 : 0,
      },
      {
        label: 'Servicios Directos',
        montoUsd: serv.total,
        porcentaje: totalCostosDirectos > 0 ? (serv.total / totalCostosDirectos) * 100 : 0,
      },
      {
        label: 'Mano de Obra Directa',
        montoUsd: mod.total,
        porcentaje: totalCostosDirectos > 0 ? (mod.total / totalCostosDirectos) * 100 : 0,
      },
    ],
    detalleVocesDefault,
  };
}

function mapHorasHombreToModFlota(hhData: HorasHombreData | null): ModFlotaResultado {
  if (!hhData || !hhData.hasData) {
    return {
      disponible: false,
      requiereSesion: false,
      nota: 'Sin registros de MOD / Horas Hombre ECO para el período seleccionado.',
      totalTrabajadores: 0,
      totalHoras: 0,
      totalCostoUsd: 0,
      porGrupo: [],
      porSemana: [],
    };
  }

  const grupoMap = new Map<GrupoEquipoPlantilla, { trabajadores: number; horas: number; costoUsd: number }>();
  GRUPOS_EQUIPO_PLANTILLA.forEach((g) => {
    grupoMap.set(g, { trabajadores: 0, horas: 0, costoUsd: 0 });
  });

  for (const sec of hhData.secciones || []) {
    for (const cat of sec.categorias || []) {
      const grupo = clasificarTipoEquipoPlantilla(cat.categoria, cat.grupo, '');
      const entry = grupoMap.get(grupo)!;
      entry.trabajadores += Number(cat.trabajadoresCount || 0);
      entry.horas += Number(cat.hh || 0);
      entry.costoUsd += Number(cat.costoUsd || 0);
    }
  }

  const porGrupo: ModFlotaPorGrupo[] = GRUPOS_EQUIPO_PLANTILLA.map((grupo) => {
    const g = grupoMap.get(grupo)!;
    return {
      grupo,
      trabajadores: g.trabajadores,
      horas: g.horas,
      costoUsd: g.costoUsd,
      tarifaPromedio: g.horas > 0 ? g.costoUsd / g.horas : 0,
    };
  }).filter((g) => g.horas > 0 || g.costoUsd > 0 || g.trabajadores > 0);

  const porSemana: ModFlotaSemana[] = (hhData.semanas || []).map((s, idx) => ({
    semana: s.semana || idx + 1,
    etiqueta: s.label || `Sem ${s.semana || idx + 1}`,
    horas: Number(s.hh || 0),
    costoUsd: Number(s.costoUsd || 0),
    trabajadores: Number(s.trabajadoresCount || 0),
  }));

  return {
    disponible: true,
    requiereSesion: false,
    nota: hhData.maxFecha ? `Corte ECO: ${hhData.maxFecha}` : null,
    totalTrabajadores: Number(hhData.kpis?.trabajadoresTotal || 0),
    totalHoras: Number(hhData.kpis?.hhTotal || 0),
    totalCostoUsd: Number(hhData.kpis?.costoTotalMod || 0),
    porGrupo,
    porSemana,
  };
}

export async function buildInformeInternosData(
  params: InformeInternosParams
): Promise<InformeInternosDataModel> {
  const anio = params.anio || DEFAULT_FILTROS_GLOBALES.anio;
  const tipoPeriodo = params.tipoPeriodo || 'mes';
  const mesCorte =
    tipoPeriodo === 'personalizado'
      ? Math.max(params.mesDesde, params.mesHasta)
      : params.mes;
  const mesDesde = tipoPeriodo === 'personalizado' ? Math.min(params.mesDesde, params.mesHasta) : 1;
  const mesHasta = mesCorte;

  const mesInfo = getMesInfo(mesCorte);
  const mesAntInfo = mesCorte > 1 ? getMesInfo(mesCorte - 1) : null;
  const mesKey = mesKeyFromNum(mesCorte);
  const mesAntKey = mesCorte > 1 ? mesKeyFromNum(mesCorte - 1) : null;

  const etiquetaPeriodo =
    tipoPeriodo === 'mes'
      ? `${mesInfo.nombre} ${anio}`
      : tipoPeriodo === 'acumulado'
      ? `Acumulado Ene–${mesInfo.corto} ${anio}`
      : `${getMesInfo(mesDesde).corto}–${mesInfo.corto} ${anio}`;

  const mesesColumnas = Array.from({ length: mesCorte }, (_, i) => i + 1);
  const anoStr = String(anio);

  const [
    resumenRes,
    capexRes,
    flotaRes,
    gruasRes,
    infraRes,
    admonRes,
    hhRes,
    fechaCorteTexto,
    comentariosGuardados,
  ] = await Promise.all([
    fetchResumenEjecutivo(anoStr, mesKey).catch(() => null),
    fetchCapex(anoStr, mesKey).catch(() => null),
    fetchManttoActivos(anoStr, mesKey).catch(() => null),
    fetchManttoGruas(anoStr, mesKey).catch(() => null),
    fetchManttoInfra(anoStr, mesKey).catch(() => null),
    fetchAdmon(anoStr, mesKey).catch(() => null),
    fetchHorasHombre(anoStr, mesKey).catch(() => null),
    obtenerFechaCorteTexto(anio, mesCorte),
    cargarComentariosInternos(anio, mesCorte),
  ]);

  const resumenData = resumenRes as ResumenEjecutivoData | null;
  const capexData = capexRes as CapexModuleData | null;
  const flotaData = flotaRes as ManttoActivosData | null;
  const gruasData = gruasRes as ManttoGruasData | null;
  const infraData = infraRes as ManttoInfraData | null;
  const admonData = admonRes as AdmonModuleData | null;
  const hhData = hhRes as HorasHombreData | null;

  const estadoCierre = getEstadoCierreMes(anio, mesCorte);
  const esPreliminar = estadoCierre !== 'cerrado';

  // ==================== LÁMINA 2: RESUMEN EJECUTIVO ====================
  const mesResumenRow = resumenData?.meses?.find((m) => m.mes === mesKey);
  const prevMesResumenRow = mesAntKey
    ? resumenData?.meses?.find((m) => m.mes === mesAntKey)
    : undefined;

  const capexMes = Number(
    resumenData?.kpis?.totalCapex?.valor ??
      capexData?.resumenCapex?.totalCapexMes?.valor ??
      0
  );
  const capexAnt =
    resumenData?.kpis?.totalCapex?.prevValor ??
    (prevMesResumenRow ? prevMesResumenRow.totalCapex : null);

  const flotaMes = Number(
    resumenData?.kpis?.flotaOpex?.valor ?? flotaData?.kpis?.totalMes?.valor ?? 0
  );
  const flotaAnt =
    resumenData?.kpis?.flotaOpex?.prevValor ??
    flotaData?.kpis?.totalMes?.prevValor ??
    (prevMesResumenRow ? prevMesResumenRow.flotaOpex : null);

  const infraMes = Number(
    mesResumenRow?.infraOpex ?? infraData?.kpis?.totalMes?.valor ?? 0
  );
  const infraAnt =
    infraData?.kpis?.totalMes?.prevValor ??
    (prevMesResumenRow ? prevMesResumenRow.infraOpex : null);

  const totalOpex = Number(
    resumenData?.kpis?.totalOpex?.valor ?? flotaMes + infraMes
  );
  const opexAnt =
    resumenData?.kpis?.totalOpex?.prevValor ??
    (flotaAnt !== null || infraAnt !== null ? (flotaAnt || 0) + (infraAnt || 0) : null);

  const totalMes = Number(
    resumenData?.kpis?.totalMes?.valor ?? capexMes + totalOpex
  );
  const totalMesAnt =
    resumenData?.kpis?.totalMes?.prevValor ??
    (capexAnt !== null || opexAnt !== null ? (capexAnt || 0) + (opexAnt || 0) : null);

  const sinDatos =
    esMesSinDatosExternos(anio, mesCorte) &&
    Math.abs(totalMes + Number(admonData?.kpis?.totalMes?.valor || 0)) < 0.01;
  const etiquetaEstado = sinDatos
    ? 'Pendiente de carga'
    : estadoCierre === 'cerrado'
    ? 'Cerrado'
    : 'Preliminar (uso interno)';

  const capexPorMesMap: Record<number, number> = {};
  const flotaPorMesMap: Record<number, number> = {};
  const infraPorMesMap: Record<number, number> = {};
  const totalPorMesResumen: Record<number, number> = {};

  for (const m of mesesColumnas) {
    const k = mesKeyFromNum(m);
    const row = resumenData?.meses?.find((r) => r.mes === k);
    capexPorMesMap[m] = Number(row?.totalCapex || 0);
    flotaPorMesMap[m] = Number(row?.flotaOpex || 0);
    infraPorMesMap[m] = Number(row?.infraOpex || 0);
    totalPorMesResumen[m] =
      capexPorMesMap[m] + flotaPorMesMap[m] + infraPorMesMap[m];
  }

  const sumMeses = (map: Record<number, number>) =>
    mesesColumnas.reduce((s, m) => s + (map[m] || 0), 0);

  const serieEvolutivo = mesesColumnas.map((m) => ({
    mes: m,
    mesCorto: getMesInfo(m).corto.toLowerCase(),
    capex: capexPorMesMap[m] || 0,
    flota: flotaPorMesMap[m] || 0,
    infra: infraPorMesMap[m] || 0,
  }));

  const lamina2 = {
    capexMes,
    capexAnt,
    capexVarPct: calcVariacionPct(capexMes, capexAnt),
    flotaMes,
    flotaAnt,
    flotaVarPct: calcVariacionPct(flotaMes, flotaAnt),
    infraMes,
    infraAnt,
    infraVarPct: calcVariacionPct(infraMes, infraAnt),
    totalOpex,
    opexAnt,
    opexVarPct: calcVariacionPct(totalOpex, opexAnt),
    totalMes,
    totalMesAnt,
    totalVarPct: calcVariacionPct(totalMes, totalMesAnt),
    serieEvolutivo,
    distribucionTorta: [
      {
        label: 'Proyectos Internos (CAPEX)',
        montoUsd: capexMes,
        porcentaje: totalMes > 0 ? (capexMes / totalMes) * 100 : 0,
      },
      {
        label: 'Mantto. Flota (OPEX)',
        montoUsd: flotaMes,
        porcentaje: totalMes > 0 ? (flotaMes / totalMes) * 100 : 0,
      },
      {
        label: 'Mantto. Infraestructura (OPEX)',
        montoUsd: infraMes,
        porcentaje: totalMes > 0 ? (infraMes / totalMes) * 100 : 0,
      },
    ],
    tabla: [
      {
        id: 'capex' as const,
        label: 'Proyectos Internos (CAPEX)',
        porMes: capexPorMesMap,
        acumuladoUsd: sumMeses(capexPorMesMap),
      },
      {
        id: 'flota' as const,
        label: 'Mantto. Flota (OPEX)',
        porMes: flotaPorMesMap,
        acumuladoUsd: sumMeses(flotaPorMesMap),
      },
      {
        id: 'infra' as const,
        label: 'Mantto. Infraestructura (OPEX)',
        porMes: infraPorMesMap,
        acumuladoUsd: sumMeses(infraPorMesMap),
      },
      {
        id: 'total' as const,
        label: 'Total',
        porMes: totalPorMesResumen,
        acumuladoUsd: sumMeses(totalPorMesResumen),
      },
    ],
  };

  // ==================== LÁMINA 3 y 4: CAPEX ====================
  const capexProyRows = capexData?.proyectosInternos?.tablaProyectos || [];
  const proyectosCapex: FilaCapexProyecto[] = capexProyRows
    .map((p) => {
      const porMes = mapMesesRecord(p.meses, mesesColumnas);
      const montoMes = Number(p.currUsd || 0);
      const montoMesAnt = mesAntKey ? Number(p.prevUsd ?? porMes[mesCorte - 1] ?? 0) : null;
      return {
        cuentaAux: p.cuenta_aux,
        nombre: p.descripcion,
        nombreCorto: nombreCortoCuenta(p.cuenta_aux, p.descripcion),
        monto2025: Number(p.anioAnterior || 0),
        ajuste2025: 0,
        porMes,
        totalAnioSinAjuste: Number(p.acumHastaMes || 0),
        totalAnioConAjuste: Number(p.acumHastaMes || 0),
        montoMes,
        montoMesAnt,
        diferenciaUsd: Number(p.diff ?? (montoMesAnt !== null ? montoMes - montoMesAnt : 0)),
        variacionPct: p.pct ?? calcVariacionPct(montoMes, montoMesAnt),
      };
    })
    .sort((a, b) => b.montoMes - a.montoMes || b.totalAnioConAjuste - a.totalAnioConAjuste);

  const capexProyPorMes: Record<number, number> = {};
  for (const m of mesesColumnas) {
    const k = mesKeyFromNum(m);
    capexProyPorMes[m] = Number(
      capexData?.proyectosInternos?.totalesMeses?.[k] ??
        proyectosCapex.reduce((s, p) => s + (p.porMes[m] || 0), 0)
    );
  }

  const capexProyMes = Number(
    capexData?.proyectosInternos?.kpis?.totalMes?.valor ?? capexMes
  );
  const capexProyMesAnt =
    capexData?.proyectosInternos?.kpis?.totalMes?.prevValor ?? capexAnt;

  const lamina3 = {
    totalMesUsd: capexProyMes,
    totalMesAntUsd: capexProyMesAnt,
    variacionPct:
      capexData?.proyectosInternos?.kpis?.totalMes?.pct ??
      calcVariacionPct(capexProyMes, capexProyMesAnt),
    acumuladoSinAjusteUsd: Number(
      capexData?.proyectosInternos?.kpis?.acumuladoAnual?.valor ??
        sumMeses(capexProyPorMes)
    ),
    mayorProyecto: proyectosCapex[0] || null,
    serieEvolutivo: mesesColumnas.map((m) => ({
      mes: m,
      mesCorto: getMesInfo(m).corto.toLowerCase(),
      montoUsd: capexProyPorMes[m] || 0,
    })),
    proyectos: proyectosCapex,
    total2025: proyectosCapex.reduce((s, p) => s + p.monto2025, 0),
    totalAjuste2025: 0,
    totalPorMes: capexProyPorMes,
    totalAnioConAjuste: proyectosCapex.reduce((s, p) => s + p.totalAnioConAjuste, 0),
  };

  const proyectosPorVariacion = [...proyectosCapex]
    .filter((p) => Math.abs(p.montoMes) > 0.01 || Math.abs(p.montoMesAnt || 0) > 0.01)
    .sort((a, b) => Math.abs(b.diferenciaUsd) - Math.abs(a.diferenciaUsd));

  const tarjetasCapex: TarjetaVariacionCapex[] = proyectosPorVariacion.slice(0, 4).map((p) => ({
    cuentaAux: p.cuentaAux,
    nombreCorto: p.nombreCorto,
    montoMesUsd: p.montoMes,
    variacionPct: p.variacionPct,
    claveComentario: `lamina-4-var-${p.cuentaAux}`,
    vocesDefault:
      p.variacionPct !== null
        ? `${p.variacionPct >= 0 ? 'Incremento' : 'Reducción'} de $ ${fmtVE(Math.abs(p.diferenciaUsd))} vs ${mesAntInfo?.nombre || 'mes anterior'}`
        : `Gasto del mes: $ ${fmtVE(p.montoMes)}`,
  }));

  const lamina4 = {
    barras: proyectosPorVariacion.slice(0, 6),
    tarjetas: tarjetasCapex,
  };

  // ==================== LÁMINA 5: VOCES DE GASTO CAPEX ====================
  const fallbackCapexCols = proyectosCapex
    .filter((p) => p.montoMes > 0)
    .slice(0, 4)
    .map((p) => ({ cuentaAux: p.cuentaAux, nombreCorto: p.nombreCorto }));
  const lamina5 = mapParetoCapex(capexData?.proyectosInternos?.paretoVoces, fallbackCapexCols);

  // ==================== LÁMINA 6: MANTTO. FLOTA ====================
  const porGrupoFlota: FilaGrupoFlota[] = GRUPOS_EQUIPO_PLANTILLA.map((grupo) => {
    const cat = flotaData?.tablaCategorias?.find(
      (c) => clasificarTipoEquipoPlantilla(c.categoria, c.categoria, '') === grupo
    );
    const porMes = mapMesesRecord(cat?.meses, mesesColumnas);
    return {
      grupo,
      ajuste2025: 0,
      porMes,
      totalAnio: Number(cat?.acumHastaMes || sumMeses(porMes)),
      montoMes: Number(cat?.currUsd || 0),
    };
  });

  const top10Equipos: FilaEquipoFlota[] = (flotaData?.top10EquiposGasto || [])
    .slice(0, 10)
    .map((eq) => ({
      cuentaAux: eq.cuenta_aux,
      nombre: eq.descripcion,
      nombreCorto: eq.shortDesc || nombreCortoCuenta(eq.cuenta_aux, eq.descripcion),
      grupo: clasificarTipoEquipoPlantilla(eq.tipo_equipo, eq.descripcion, eq.cuenta_aux),
      esGrua: esCuentaGrua(eq.cuenta_aux, eq.descripcion),
      ajuste2025: 0,
      porMes: {},
      totalAnio: Number(eq.currUsd || 0),
      montoMes: Number(eq.currUsd || 0),
      montoMesAnt: eq.prevUsd ?? null,
      diferenciaUsd: Number(eq.diff || 0),
      variacionPct: eq.pct ?? null,
      miniSerie: [],
    }));

  const flotaPorMesSuite: Record<number, number> = {};
  for (const m of mesesColumnas) {
    const k = mesKeyFromNum(m);
    const ev = flotaData?.evolutivo?.find((e) => e.mes === k);
    flotaPorMesSuite[m] = Number(ev?.totalOpex ?? flotaPorMesMap[m] ?? 0);
  }

  const serieGruasVsOtros = mesesColumnas.map((m) => {
    const k = mesKeyFromNum(m);
    const ev = flotaData?.evolutivo?.find((e) => e.mes === k);
    return {
      mes: m,
      mesCorto: getMesInfo(m).corto.toLowerCase(),
      gruasUsd: Number(ev?.gruasOpex || 0),
      otrosUsd: Number(ev?.otrosEquiposOpex || 0),
    };
  });

  const equipoMayorVar =
    [...(flotaData?.top10EquiposVariacion || [])]
      .slice(0, 1)
      .map((eq) => ({
        cuentaAux: eq.cuenta_aux,
        nombre: eq.descripcion,
        nombreCorto: eq.shortDesc || nombreCortoCuenta(eq.cuenta_aux, eq.descripcion),
        grupo: clasificarTipoEquipoPlantilla(eq.tipo_equipo, eq.descripcion, eq.cuenta_aux),
        esGrua: esCuentaGrua(eq.cuenta_aux, eq.descripcion),
        ajuste2025: 0,
        porMes: {},
        totalAnio: Number(eq.currUsd || 0),
        montoMes: Number(eq.currUsd || 0),
        montoMesAnt: eq.prevUsd ?? null,
        diferenciaUsd: Number(eq.diff || 0),
        variacionPct: eq.pct ?? null,
        miniSerie: [],
      }))[0] || top10Equipos[0] || null;

  const lamina6 = {
    totalMesUsd: flotaMes,
    totalMesAntUsd: flotaAnt,
    variacionPct: flotaData?.kpis?.totalMes?.pct ?? calcVariacionPct(flotaMes, flotaAnt),
    acumuladoAnioUsd: Number(flotaData?.kpis?.acumuladoAnual?.valor ?? sumMeses(flotaPorMesSuite)),
    equipoMayorVar,
    serieEvolutivoTotal: mesesColumnas.map((m) => ({
      mes: m,
      mesCorto: getMesInfo(m).corto.toLowerCase(),
      montoUsd: flotaPorMesSuite[m] || 0,
    })),
    serieGruasVsOtros,
    porGrupo: porGrupoFlota,
    totalAjuste2025: 0,
    totalPorMes: flotaPorMesSuite,
    totalAnio: porGrupoFlota.reduce((s, g) => s + g.totalAnio, 0),
    top10Equipos,
  };

  // ==================== LÁMINA 7: VOCES DE GASTO FLOTA ====================
  const lamina7 = mapParetoFlota(flotaData?.paretoVoces);

  // ==================== LÁMINA 8: MOD / ECO ====================
  const lamina8 = mapHorasHombreToModFlota(hhData);

  // ==================== LÁMINA 9: INFRAESTRUCTURA ====================
  const cuentasInfra: FilaCuentaInfra[] = (infraData?.tablaCuentas || [])
    .map((c) => {
      const porMes = mapMesesRecord(c.meses, mesesColumnas);
      return {
        cuentaAux: c.cuenta_aux,
        nombre: c.descripcion,
        nombreCorto: nombreCortoCuenta(c.cuenta_aux, c.descripcion),
        ajuste2025: 0,
        porMes,
        totalAnio: Number(c.acumHastaMes || sumMeses(porMes)),
        montoMes: Number(c.currUsd || 0),
        montoMesAnt: c.prevUsd ?? null,
        diferenciaUsd: Number(c.diff || 0),
        variacionPct: c.pct ?? null,
      };
    })
    .sort((a, b) => b.montoMes - a.montoMes || b.totalAnio - a.totalAnio);

  const infraPorMesSuite: Record<number, number> = {};
  for (const m of mesesColumnas) {
    const k = mesKeyFromNum(m);
    const ev = infraData?.evolutivo?.find((e) => e.mes === k);
    infraPorMesSuite[m] = Number(ev?.totalOpex ?? infraPorMesMap[m] ?? 0);
  }

  const mayorIncrementoInfra =
    [...cuentasInfra].sort((a, b) => b.diferenciaUsd - a.diferenciaUsd)[0] || null;

  const lamina9 = {
    totalMesUsd: infraMes,
    totalMesAntUsd: infraAnt,
    variacionPct: infraData?.kpis?.totalMes?.pct ?? calcVariacionPct(infraMes, infraAnt),
    acumuladoAnioUsd: Number(infraData?.kpis?.acumuladoAnual?.valor ?? sumMeses(infraPorMesSuite)),
    mayorIncremento: mayorIncrementoInfra,
    serieEvolutivo: mesesColumnas.map((m) => ({
      mes: m,
      mesCorto: getMesInfo(m).corto.toLowerCase(),
      montoUsd: infraPorMesSuite[m] || 0,
    })),
    barrasVariacion: [...cuentasInfra]
      .filter((c) => Math.abs(c.montoMes) > 0.01 || Math.abs(c.montoMesAnt || 0) > 0.01)
      .slice(0, 7),
    cuentas: cuentasInfra,
    totalAjuste2025: 0,
    totalPorMes: infraPorMesSuite,
    totalAnio: cuentasInfra.reduce((s, c) => s + c.totalAnio, 0),
  };

  // ==================== LÁMINA 10: MANTTO. GRÚAS ====================
  const gruasRows: FilaEquipoFlota[] = (gruasData?.todasLasGruas || []).map((g) => {
    const porMes = mapMesesRecord(g.meses, mesesColumnas);
    return {
      cuentaAux: g.cuenta_aux,
      nombre: g.descripcion,
      nombreCorto: g.shortDesc || nombreCortoCuenta(g.cuenta_aux, g.descripcion),
      grupo: 'Grúas',
      esGrua: true,
      ajuste2025: 0,
      porMes,
      totalAnio: sumMeses(porMes),
      montoMes: Number(g.currUsd || 0),
      montoMesAnt: g.prevUsd ?? null,
      diferenciaUsd: Number(g.diff || 0),
      variacionPct: g.pct ?? null,
      miniSerie: mesesColumnas.map((m) => porMes[m] || 0),
    };
  });

  const totalGruasMes = Number(
    gruasData?.kpis?.totalMes?.valor ?? gruasRows.reduce((s, g) => s + g.montoMes, 0)
  );
  const totalGruasAnt = gruasData?.kpis?.totalMes?.prevValor ?? null;

  const top5GruasList = (gruasData?.top5Gasto || []).slice(0, 5).map((g) => ({
    label: g.shortDesc || nombreCortoCuenta(g.cuenta_aux, g.descripcion),
    montoUsd: Number(g.usd || 0),
  }));
  const top5Sum = top5GruasList.reduce((s, g) => s + g.montoUsd, 0);
  if (totalGruasMes - top5Sum > 0.01) {
    top5GruasList.push({ label: 'Otras grúas', montoUsd: totalGruasMes - top5Sum });
  }

  const gruasVariacion = [...gruasRows]
    .filter((g) => Math.abs(g.montoMes) > 0.01 || Math.abs(g.montoMesAnt || 0) > 0.01)
    .sort((a, b) => Math.abs(b.diferenciaUsd) - Math.abs(a.diferenciaUsd))
    .slice(0, 8);

  const subieron = gruasVariacion
    .filter((g) => g.diferenciaUsd > 0)
    .slice(0, 3)
    .map((g) => `${g.nombreCorto} (+$ ${fmtVE(g.diferenciaUsd)})`);
  const bajaron = gruasVariacion
    .filter((g) => g.diferenciaUsd < 0)
    .slice(0, 3)
    .map((g) => `${g.nombreCorto} (-$ ${fmtVE(Math.abs(g.diferenciaUsd))})`);

  const textoSubieronBajaronDefault =
    subieron.length > 0 || bajaron.length > 0
      ? `Subieron: ${subieron.length > 0 ? subieron.join(', ') : 'ninguna'}. / Bajaron: ${
          bajaron.length > 0 ? bajaron.join(', ') : 'ninguna'
        }.`
      : INFORMACION_NO_DISPONIBLE;

  const gruaMayor =
    gruasData?.kpis?.gruaMayorGasto
      ? gruasRows.find((g) => g.cuentaAux === gruasData.kpis.gruaMayorGasto!.cuenta_aux) || {
          cuentaAux: gruasData.kpis.gruaMayorGasto.cuenta_aux,
          nombre: gruasData.kpis.gruaMayorGasto.descripcion,
          nombreCorto: gruasData.kpis.gruaMayorGasto.shortDesc,
          grupo: 'Grúas' as const,
          esGrua: true,
          ajuste2025: 0,
          porMes: {},
          totalAnio: gruasData.kpis.gruaMayorGasto.usd,
          montoMes: gruasData.kpis.gruaMayorGasto.usd,
          montoMesAnt: null,
          diferenciaUsd: 0,
          variacionPct: null,
          miniSerie: [],
        }
      : [...gruasRows].sort((a, b) => b.montoMes - a.montoMes)[0] || null;

  const lamina10 = {
    totalMesUsd: totalGruasMes,
    totalMesAntUsd: totalGruasAnt,
    variacionPct: gruasData?.kpis?.totalMes?.pct ?? calcVariacionPct(totalGruasMes, totalGruasAnt),
    acumuladoAnioUsd: Number(
      gruasData?.kpis?.totalAcumulado?.valor ?? gruasRows.reduce((s, g) => s + g.totalAnio, 0)
    ),
    gruaMayorGasto: gruaMayor,
    gruasActivas: Number(
      gruasData?.kpis?.gruasActivas ?? gruasRows.filter((g) => Math.abs(g.montoMes) > 0.01).length
    ),
    serieEvolutivo: mesesColumnas.map((m) => {
      const k = mesKeyFromNum(m);
      const ev = gruasData?.evolutivo?.find((e) => e.mes === k);
      return {
        mes: m,
        mesCorto: getMesInfo(m).corto.toLowerCase(),
        montoUsd: Number(ev?.totalOpex || 0),
      };
    }),
    top5Gruas: top5GruasList,
    detalleVariaciones: gruasVariacion,
    textoSubieronBajaronDefault,
  };

  // ==================== LÁMINA 11: GASTOS DE ADMINISTRACIÓN ====================
  const cuentasAdmon: FilaCuentaAdmon[] = (admonData?.tablaCuentas || [])
    .map((c) => {
      const porMes = mapMesesRecord(c.meses, mesesColumnas);
      return {
        cuentaAux: c.cuenta_aux,
        nombre: c.descripcion,
        nombreCorto: nombreCortoCuenta(c.cuenta_aux, c.descripcion),
        porMes,
        totalAnio: Number(c.acumHastaMes || sumMeses(porMes)),
        montoMes: Number(c.currUsd || 0),
        montoMesAnt: c.prevUsd ?? null,
        diferenciaUsd: Number(c.diff || 0),
        variacionPct: c.pct ?? null,
      };
    })
    .sort((a, b) => b.montoMes - a.montoMes || b.totalAnio - a.totalAnio);

  const admonPorMes: Record<number, number> = {};
  for (const m of mesesColumnas) {
    const k = mesKeyFromNum(m);
    const ev = admonData?.evolutivo?.find((e) => e.mes === k);
    admonPorMes[m] = Number(ev?.total ?? admonData?.totalesMeses?.[k] ?? 0);
  }

  const admonMes = Number(admonData?.kpis?.totalMes?.valor || 0);
  const admonAnt = admonData?.kpis?.totalMes?.prevValor ?? null;
  const cuentaMayorGastoAdmon = cuentasAdmon[0] || null;
  const cuentaMayorVarAdmon =
    [...cuentasAdmon].sort((a, b) => Math.abs(b.diferenciaUsd) - Math.abs(a.diferenciaUsd))[0] ||
    null;

  const lamina11 = {
    totalMesUsd: admonMes,
    totalMesAntUsd: admonAnt,
    variacionPct: admonData?.kpis?.totalMes?.pct ?? calcVariacionPct(admonMes, admonAnt),
    acumuladoAnioUsd: Number(admonData?.kpis?.acumuladoAnual?.valor ?? sumMeses(admonPorMes)),
    materialesMesUsd: Number(admonData?.kpis?.totalMes?.materiales || 0),
    serviciosMesUsd: Number(admonData?.kpis?.totalMes?.servicios || 0),
    cuentaMayorGasto: cuentaMayorGastoAdmon,
    cuentaMayorVariacion: cuentaMayorVarAdmon,
    serieEvolutivo: mesesColumnas.map((m) => {
      const k = mesKeyFromNum(m);
      const ev = admonData?.evolutivo?.find((e) => e.mes === k);
      return {
        mes: m,
        mesCorto: getMesInfo(m).corto.toLowerCase(),
        montoUsd: Number(ev?.total || 0),
        materialesUsd: Number(ev?.materiales || 0),
        serviciosUsd: Number(ev?.servicios || 0),
      };
    }),
    cuentas: cuentasAdmon,
    totalPorMes: admonPorMes,
    totalAnio: cuentasAdmon.reduce((s, c) => s + c.totalAnio, 0),
  };

  // ==================== COMENTARIOS DEFAULT ====================
  const mayorVarCapex = proyectosPorVariacion[0];
  const notaLamina3Default = mayorVarCapex
    ? `${mayorVarCapex.nombreCorto} (${mayorVarCapex.cuentaAux}): $ ${fmtVE(
        mayorVarCapex.montoMes
      )} (${
        mayorVarCapex.variacionPct !== null
          ? `${mayorVarCapex.variacionPct >= 0 ? '▲' : '▼'} ${fmtVE(
              Math.abs(mayorVarCapex.variacionPct),
              1
            )} % vs ${mesAntInfo?.nombre || 'mes anterior'}`
          : 'sin base anterior'
      }).`
    : INFORMACION_NO_DISPONIBLE;

  const comentariosDefault: ComentarioLamimaMap = {
    'lamina-3-capex-nota': notaLamina3Default,
    'lamina-5-detalle-voces': lamina5.detalleVocesDefault,
    'lamina-7-detalle-voces': lamina7.detalleVocesDefault,
    'lamina-10-gruas-variacion': textoSubieronBajaronDefault,
  };
  for (const t of tarjetasCapex) {
    comentariosDefault[t.claveComentario] = t.vocesDefault;
  }

  return {
    anio,
    tipoPeriodo,
    mesCorte,
    mesDesde,
    mesHasta,
    mesNombre: mesInfo.nombre,
    mesAnteriorNombre: mesAntInfo ? mesAntInfo.nombre : null,
    etiquetaPeriodo,
    estadoCierre,
    etiquetaEstado,
    esPreliminar,
    sinDatos,
    fechaCorteTexto,
    requiereSesionSupabase: false,
    mesesColumnas,
    lamina2,
    lamina3,
    lamina4,
    lamina5,
    lamina6,
    lamina7,
    lamina8,
    lamina9,
    lamina10,
    lamina11,
    comentariosDefault,
    comentariosGuardados,
  };
}
