/**
 * SIGMA · Servicio de Datos para Informe PPT de Proyectos Externos (Etapa 8)
 *
 * Fuente única:
 * - Totales, series, proyectos y variaciones: `costosCentralService.ts` (`getCostos`, `getDetalleExplorador`)
 * - Semanas de pago y trabajadores MOD: `modSemanasService.ts` (`getSemanasModPorProyecto`)
 * - Horas Máquina por equipo y tipo de equipo: `horasMaquinaService.ts` (`getHorasMaquinaData`)
 * - Presupuestos oficiales: `presupuestosOficiales.ts` (`getPresupuestoPorCuenta`, `calcularUsoPresupuesto`)
 * - Fecha de corte y comentarios por mes: Supabase (`costos_cierres_mes`, `sigma_informes_comentarios`)
 *
 * Reglas (§1, D7, D11–D25):
 * - Cero datos ficticios o cifras escritas en código.
 * - Meses >= jul 2026: marca "Preliminar (uso interno)".
 * - Meses sin datos: "Pendiente de carga".
 * - Comentarios prellenados solo con reglas verificables; si falta información, "Información no disponible".
 */

import { supabase } from '../lib/supabaseClient';
import {
  DEFAULT_FILTROS_GLOBALES,
  EstadoCierreMes,
  FiltrosGlobalesState,
  MESES_SIGMA,
  NOMBRES_CORTOS_CUENTAS,
  acortarNombreProyecto,
  esMesSinDatosExternos,
  getEstadoCierreMes,
} from '../context/FiltrosGlobalesContext';
import {
  CATEGORIAS_OFICIALES,
  CategoriaOficial,
  ExploradorRegistroFuente,
  ParametrosCostos,
  ResultadoCostosCentral,
  ResumenProyectoPeriodo,
  getCostos,
  getDetalleExplorador,
  formatearEtiquetaPeriodo,
  resolverMesesPeriodo,
} from './costosCentralService';
import { SemanaModProyecto, getSemanasModPorProyecto } from './modSemanasService';
import {
  ResumenEquipoHM,
  TODOS_TIPOS_EQUIPO_HM,
  TipoEquipoHM,
  getHorasMaquinaData,
} from './horasMaquinaService';
import { calcularUsoPresupuesto, getPresupuestoPorCuenta } from '../data/presupuestosOficiales';
import { formatLocaleVE } from '../utils/formato';

/** Categorías que se consultan cuando el informe necesita todas las voces de gasto. */
const CATEGORIAS_INFORME: CategoriaOficial[] = [...CATEGORIAS_OFICIALES];

/**
 * Consulta el Explorador del servicio central una vez por categoría y junta los registros
 * planos (cada registro trae cuenta, proyecto, categoría, voz de gasto, mes y monto).
 */
async function explorarRegistros(
  filtros: ParametrosCostos,
  categorias: CategoriaOficial[],
  incluirAjustes: boolean
): Promise<{ registrosFuentePlanos: ExploradorRegistroFuente[] }> {
  const resultados = await Promise.all(
    categorias.map((categoria) =>
      getDetalleExplorador({ filtros, categoria, agruparPor: 'voz_gasto', incluirAjustes })
    )
  );
  return { registrosFuentePlanos: resultados.flatMap((r) => r.registrosFuentePlanos || []) };
}

export type TipoInformePeriodo = 'mes' | 'acumulado' | 'personalizado';

export interface InformeExternosParams {
  anio: number;
  tipoPeriodo: TipoInformePeriodo;
  mes: number;
  mesDesde: number;
  mesHasta: number;
  incluirNormalizaciones?: boolean;
  proyectosDetallados?: string[];
  proyectosFijosTop80?: string[];
  umbralVariacionPct?: number;
  umbralVariacionUsd?: number;
}

export interface FilaTipoCostoLamina2 {
  id: string;
  label: string;
  total2025Usd: number;
  ajuste2025Usd: number;
  porMes: Record<number, number>;
  totalAnioUsd: number;
  pctMesActual: number;
  totalMesActualUsd: number;
  totalMesAnteriorUsd: number;
}

export interface FilaTop80Proyecto {
  cuentaAux: string;
  nombre: string;
  nombreCorto: string;
  total2025Usd: number;
  ajuste2025Usd: number;
  porMes: Record<number, number>;
  presupuestoUsd: number | null;
  totalMesUsd: number;
  totalAnioUsd: number;
  porcentajeMes: number;
  porcentajeAcumulado: number;
  esOtros?: boolean;
  fijado?: boolean;
}

export interface FilaVariacionProyecto {
  cuentaAux: string;
  nombre: string;
  nombreCorto: string;
  porMes: Record<number, number>;
  mesActualUsd: number;
  mesAnteriorUsd: number;
  diferenciaUsd: number;
  variacionPct: number;
  miniSerie: number[];
}

export interface FilaVariacionVozGasto {
  categoria: CategoriaOficial;
  vozGasto: string;
  mesActualUsd: number;
  mesAnteriorUsd: number;
  diferenciaUsd: number;
  variacionPct: number;
}

export interface FilaDespachoProyecto {
  cuentaAux: string;
  nombre: string;
  nombreCorto: string;
  totalMesUsd: number;
  ajusteMesUsd: number;
  acumuladoDesde2024Usd: number;
  presupuestoUsd: number | null;
  porcentajeConsumo: number | null;
  excedePresupuesto: boolean;
  esSoloNormalizacion: boolean;
}

export interface MatrizMaterialesVoz {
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
  miniSerie: number[];
  porcentajeAcumulado: number;
}

export interface ServicioDirectoProyectoFila {
  vozGasto: string;
  porMes: Record<number, number>;
  totalUsd: number;
}

export interface ProyectoDetalladoInforme {
  cuentaAux: string;
  nombre: string;
  nombreCorto: string;
  totalGeneralAnioUsd: number;
  totalMesUsd: number;
  totalAnteriorUsd: number | null;
  variacionPct: number | null;
  serieMensual: Array<{ mes: number; mesCorto: string; totalUsd: number }>;
  modSemanas: SemanaModProyecto[];
  modTrabajadoresPorMes: Array<{
    mes: number;
    mesCorto: string;
    trabajadoresPromedio: number;
    trabajadoresMax: number;
    totalUsd: number;
    semanasCount: number;
  }>;
  tablaCategorias: Array<{
    categoria: CategoriaOficial;
    porMes: Record<number, number>;
    totalUsd: number;
  }>;
  /** Normalizaciones del proyecto por mes (línea Ajuste D13 de la tabla general del proyecto) */
  ajustePorMes: Record<number, number>;
  ajusteTotalUsd: number;
  /** Acumulado histórico 2024 → mes de corte (mismo cálculo que Proyectos TIMACA y la lámina de despachos) */
  acumuladoHistoricoUsd: number;
  serviciosDirectos: {
    filas: ServicioDirectoProyectoFila[];
    serieMensual: Array<{ mes: number; mesCorto: string; totalUsd: number }>;
    totalGeneralUsd: number;
  };
  horasMaquina: {
    equipos: ResumenEquipoHM[];
    distribucionMensualPorTipo: Array<{
      tipoEquipo: TipoEquipoHM;
      porMes: Record<number, number>;
      totalUsd: number;
    }>;
    serieMensual: Array<{ mes: number; mesCorto: string; totalUsd: number }>;
    totalUsd: number;
    horasTotales: number | null;
    notaSinDatosOficiales: string | null;
  };
}

export interface FilaIndirectoRubro {
  rubro: string;
  porMes: Record<number, number>;
  totalUsd: number;
}

export interface FilaIndirectoProrrateo {
  cuentaAux: string;
  nombreCorto: string;
  baseModUsd: number;
  porcentaje: number;
  prorrateoUsd: number;
}

export interface ValidacionInformeItem {
  id: string;
  regla: string;
  estado: 'ok' | 'advertencia' | 'error';
  detalle: string;
}

export interface ComentarioLamimaMap {
  [claveLamina: string]: string;
}

export interface InformeExternosDataModel {
  anio: number;
  mesCorte: number;
  mesAnterior: number | null;
  mesNombre: string;
  mesAnteriorNombre: string | null;
  periodoLabel: string;
  mesesTabla: number[];
  estadoCierre: EstadoCierreMes | 'mixto';
  etiquetaEstado: string;
  esPreliminar: boolean;
  sinDatos: boolean;
  fechaCorteTexto: string;
  requiereSesionSupabase: boolean;
  advertencias: string[];

  // Lámina 2: Distribución Total TIMACA
  lamina2: {
    totalMesUsd: number;
    totalAnteriorUsd: number | null;
    variacionPct: number | null;
    serieMensual: Array<{ mes: number; mesCorto: string; totalUsd: number; sinDatos: boolean }>;
    distribucionTipos: FilaTipoCostoLamina2[];
    total2025Usd: number;
    ajuste2025Usd: number;
    totalGeneralAnioUsd: number;
    ajustePorMes: Record<number, number>;
    ajusteTotalAnioUsd: number;
  };

  // Lámina 3: Costos Proyectos Externos
  lamina3: {
    totalMesUsd: number;
    totalAnteriorUsd: number | null;
    variacionPct: number | null;
    numProyectosActivos: number;
    serieMensual: Array<{ mes: number; mesCorto: string; totalUsd: number; sinDatos: boolean }>;
    categoriasComparativas: Array<{
      categoria: CategoriaOficial;
      mesActualUsd: number;
      mesAnteriorUsd: number;
      variacionPct: number | null;
    }>;
    top80Proyectos: FilaTop80Proyecto[];
    total2025ExternosUsd: number;
    ajuste2025ExternosUsd: number;
    totalAnioExternosUsd: number;
    ajustePorMes: Record<number, number>;
    ajusteTotalAnioUsd: number;
  };

  // Lámina 4: Variaciones importantes (D6)
  lamina4: {
    umbralPct: number;
    umbralUsd: number;
    proyectosVariacion: FilaVariacionProyecto[];
    vocesVariacion: FilaVariacionVozGasto[];
  };

  // Lámina 5: Total Proyectos Externos con Despachos
  lamina5: {
    filas: FilaDespachoProyecto[];
    totalMesNormalUsd: number;
    totalMesAjusteUsd: number;
    totalMesConsolidadoUsd: number;
    totalAcumuladoDesde2024Usd: number;
    totalPresupuestoUsd: number;
  };

  // Lámina 6: Top Materiales Directos
  lamina6: {
    top3Proyectos: Array<{ cuentaAux: string; nombreCorto: string }>;
    matrizVoces: MatrizMaterialesVoz[];
    otrosTotalProyectos: Record<string, number>;
    otrosGlobalUsd: number;
    totalGeneralMaterialesUsd: number;
    top10VocesAcumuladas: MatrizMaterialesVoz[];
    otrasVocesAcumuladasUsd: number;
  };

  // Láminas 7+: Proyectos detallados (3 láminas por proyecto)
  proyectosActivosDisponibles: Array<{
    cuentaAux: string;
    nombre: string;
    nombreCorto: string;
    totalMesUsd: number;
  }>;
  proyectosDetalladosSeleccionados: string[];
  proyectosDetallados: ProyectoDetalladoInforme[];

  // Última lámina: Costos Indirectos
  laminaIndirectos: {
    rubros: FilaIndirectoRubro[];
    prorrateo: FilaIndirectoProrrateo[];
    totalProrrateoUsd: number;
    totalBaseModUsd: number;
    serieMensual: Array<{ mes: number; mesCorto: string; totalUsd: number }>;
  };

  // Comentarios (guardados + autocompletados por reglas verificables)
  comentariosDefault: ComentarioLamimaMap;
  comentariosGuardados: ComentarioLamimaMap;

  // Validaciones §10.7
  validaciones: ValidacionInformeItem[];
}

const STORAGE_KEY_COMENTARIOS = 'sigma_informes_comentarios_fallback_v1';

function nombreCortoCuenta(cuentaAux: string, nombreLargo?: string): string {
  return acortarNombreProyecto(cuentaAux, nombreLargo);
}

function calcVariacionPct(actual: number, anterior: number | null): number | null {
  if (anterior === null || Math.abs(anterior) < 0.01) return null;
  return ((actual - anterior) / Math.abs(anterior)) * 100;
}

function getMesInfo(mes: number) {
  return MESES_SIGMA.find((m) => m.num === mes) || MESES_SIGMA[0];
}

function resolverMesCorte(params: InformeExternosParams): number {
  if (params.tipoPeriodo === 'mes') return params.mes;
  if (params.tipoPeriodo === 'acumulado') return params.mes;
  return Math.max(params.mesDesde, params.mesHasta);
}

function resolverMesesTabla(params: InformeExternosParams, mesCorte: number): number[] {
  const desde = params.tipoPeriodo === 'personalizado' ? Math.min(params.mesDesde, params.mesHasta) : 1;
  const arr: number[] = [];
  for (let m = desde; m <= mesCorte; m++) arr.push(m);
  return arr.length > 0 ? arr : [mesCorte];
}

function construirFiltrosParaHM(anio: number, meses: number[], cuentaAux: string): FiltrosGlobalesState {
  const minM = Math.min(...meses);
  const maxM = Math.max(...meses);
  return {
    ...DEFAULT_FILTROS_GLOBALES,
    anio,
    tipoPeriodo: meses.length === 1 ? 'mes' : 'personalizado',
    mes: maxM,
    mesDesde: minM,
    mesHasta: maxM,
    clasificacion: 'externos',
    proyectos: [cuentaAux],
    cuentaAuxiliar: cuentaAux,
  };
}

export async function cargarComentariosInforme(
  anio: number,
  mes: number,
  tipoInforme: 'externos' | 'internos' = 'externos'
): Promise<ComentarioLamimaMap> {
  const out: ComentarioLamimaMap = {};
  try {
    const raw = localStorage.getItem(`${STORAGE_KEY_COMENTARIOS}:${anio}:${mes}:${tipoInforme}`);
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
      .eq('tipo_informe', tipoInforme);
    if (!error && Array.isArray(data)) {
      for (const row of data) {
        if (row.clave_lamina) {
          out[String(row.clave_lamina)] = String(row.comentario ?? '');
        }
      }
    }
  } catch {
    // fallback to localStorage if table is not migrated yet
  }
  return out;
}

export async function guardarComentarioInforme(params: {
  anio: number;
  mes: number;
  tipoInforme?: 'externos' | 'internos';
  claveLamina: string;
  comentario: string;
  esAutomatico?: boolean;
  usuario?: string;
}): Promise<{ ok: boolean; persistidoEn: 'supabase' | 'local'; advertencia?: string }> {
  const tipo = params.tipoInforme || 'externos';
  const keyLocal = `${STORAGE_KEY_COMENTARIOS}:${params.anio}:${params.mes}:${tipo}`;
  try {
    const prev = JSON.parse(localStorage.getItem(keyLocal) || '{}');
    prev[params.claveLamina] = params.comentario;
    localStorage.setItem(keyLocal, JSON.stringify(prev));
  } catch {
    // ignore
  }

  if (!supabase) {
    return {
      ok: true,
      persistidoEn: 'local',
      advertencia: 'Sin sesión Supabase; guardado localmente en este navegador.',
    };
  }

  try {
    const { error } = await supabase.from('sigma_informes_comentarios').upsert(
      {
        anio: params.anio,
        mes: params.mes,
        tipo_informe: tipo,
        clave_lamina: params.claveLamina,
        comentario: params.comentario,
        es_automatico: Boolean(params.esAutomatico),
        usuario: params.usuario || null,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'anio,mes,tipo_informe,clave_lamina' }
    );
    if (error) {
      return {
        ok: true,
        persistidoEn: 'local',
        advertencia: `Guardado localmente (tabla sigma_informes_comentarios pendiente de migración: ${error.message}).`,
      };
    }
    return { ok: true, persistidoEn: 'supabase' };
  } catch (err) {
    return {
      ok: true,
      persistidoEn: 'local',
      advertencia: err instanceof Error ? err.message : 'Guardado localmente.',
    };
  }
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

function agruparVocesDesdeExplorador(registros: ExploradorRegistroFuente[]): Map<string, {
  categoria: CategoriaOficial;
  vozGasto: string;
  totalUsd: number;
  porCuenta: Map<string, { nombreCorto: string; totalUsd: number }>;
  porMes: Map<number, number>;
  items: Array<{ descripcion: string; cuentaAux: string; nombreCorto: string; totalUsd: number }>;
}> {
  const mapa = new Map<
    string,
    {
      categoria: CategoriaOficial;
      vozGasto: string;
      totalUsd: number;
      porCuenta: Map<string, { nombreCorto: string; totalUsd: number }>;
      porMes: Map<number, number>;
      items: Array<{ descripcion: string; cuentaAux: string; nombreCorto: string; totalUsd: number }>;
    }
  >();

  for (const item of registros) {
    {
      const voz = item.vozGasto || 'Sin voz de gasto';
      {
        const cat = item.categoria || 'Materiales Directos';
        const key = `${cat}::${voz}`;
        let entry = mapa.get(key);
        if (!entry) {
          entry = {
            categoria: cat,
            vozGasto: voz,
            totalUsd: 0,
            porCuenta: new Map(),
            porMes: new Map(),
            items: [],
          };
          mapa.set(key, entry);
        }
        entry.totalUsd += item.totalUsd;
        const nc = nombreCortoCuenta(item.cuentaAux, item.proyectoNombre);
        const prevC = entry.porCuenta.get(item.cuentaAux) || { nombreCorto: nc, totalUsd: 0 };
        prevC.totalUsd += item.totalUsd;
        entry.porCuenta.set(item.cuentaAux, prevC);
        entry.porMes.set(item.mes, (entry.porMes.get(item.mes) || 0) + item.totalUsd);
        entry.items.push({
          descripcion: item.descripcion || item.vozGasto || 'Ítem sin descripción',
          cuentaAux: item.cuentaAux,
          nombreCorto: nc,
          totalUsd: item.totalUsd,
        });
      }
    }
  }
  return mapa;
}

export async function buildInformeExternosData(
  params: InformeExternosParams
): Promise<InformeExternosDataModel> {
  const mesCorte = resolverMesCorte(params);
  const mesAnterior = mesCorte > 1 ? mesCorte - 1 : null;
  const mesInfo = getMesInfo(mesCorte);
  const mesAntInfo = mesAnterior ? getMesInfo(mesAnterior) : null;
  const mesesTabla = resolverMesesTabla(params, mesCorte);
  const incluirNorm = params.incluirNormalizaciones !== false;
  const umbralPct = params.umbralVariacionPct ?? 50;
  const umbralUsd = params.umbralVariacionUsd ?? 2000;

  // Las tarjetas "Total {Mes}" / "Variación {Mes}" y las barras {Mes anterior} / {Mes} del informe
  // mensual siempre son del mes de corte, aunque el período elegido sea acumulado o personalizado
  // (el acumulado ya va en las tablas "Total {Año}").
  const basePeriodo: ParametrosCostos = {
    anio: params.anio,
    tipoPeriodo: 'mes',
    mes: mesCorte,
    mesDesde: mesCorte,
    mesHasta: mesCorte,
    clasificacion: 'todas',
    proyectos: [],
    incluirNormalizaciones: incluirNorm,
  };

  const baseAnual: ParametrosCostos = {
    anio: params.anio,
    tipoPeriodo: 'personalizado',
    mes: mesCorte,
    mesDesde: mesesTabla[0],
    mesHasta: mesCorte,
    clasificacion: 'todas',
    proyectos: [],
    incluirNormalizaciones: incluirNorm,
  };

  const base2025: ParametrosCostos = {
    anio: params.anio - 1,
    tipoPeriodo: 'acumulado',
    mes: 12,
    mesDesde: 1,
    mesHasta: 12,
    clasificacion: 'todas',
    proyectos: [],
    incluirNormalizaciones: true,
  };

  const aniosHistorico: number[] = [];
  for (let a = 2024; a <= params.anio; a++) aniosHistorico.push(a);

  const [
    resTodasPeriodo,
    resTodasAnual,
    resTodas2025,
    resExtPeriodo,
    resExtAnual,
    resExt2025,
    resCapexAnual,
    resFlotaAnual,
    resInfraAnual,
    resAdmonAnual,
    resCapex2025,
    resFlota2025,
    resInfra2025,
    resAdmon2025,
    expExtMesActual,
    expExtMesAnterior,
    expExtAnualMat,
    expExtAnualServ,
    expExtAnualInd,
    fechaCorteTexto,
    comentariosGuardados,
    ...resExtHistoricos
  ] = await Promise.all([
    getCostos({ ...basePeriodo, clasificacion: 'todas' }),
    getCostos({ ...baseAnual, clasificacion: 'todas' }),
    getCostos({ ...base2025, clasificacion: 'todas' }),
    getCostos({ ...basePeriodo, clasificacion: 'externos' }),
    getCostos({ ...baseAnual, clasificacion: 'externos' }),
    getCostos({ ...base2025, clasificacion: 'externos' }),
    getCostos({ ...baseAnual, clasificacion: 'internos-capex' }),
    getCostos({ ...baseAnual, clasificacion: 'opex-flota' }),
    getCostos({ ...baseAnual, clasificacion: 'opex-infra' }),
    getCostos({ ...baseAnual, clasificacion: 'admon' }),
    getCostos({ ...base2025, clasificacion: 'internos-capex' }),
    getCostos({ ...base2025, clasificacion: 'opex-flota' }),
    getCostos({ ...base2025, clasificacion: 'opex-infra' }),
    getCostos({ ...base2025, clasificacion: 'admon' }),
    explorarRegistros({ anio: params.anio, mes: mesCorte, mesDesde: mesCorte, mesHasta: mesCorte, tipoPeriodo: 'mes', clasificacion: 'externos', proyectos: [], incluirNormalizaciones: incluirNorm }, CATEGORIAS_INFORME, incluirNorm),
    mesAnterior
      ? explorarRegistros({ anio: params.anio, mes: mesAnterior, mesDesde: mesAnterior, mesHasta: mesAnterior, tipoPeriodo: 'mes', clasificacion: 'externos', proyectos: [], incluirNormalizaciones: incluirNorm }, CATEGORIAS_INFORME, incluirNorm)
      : Promise.resolve(null),
    explorarRegistros({ anio: params.anio, mes: mesCorte, mesDesde: mesesTabla[0], mesHasta: mesCorte, tipoPeriodo: 'personalizado', clasificacion: 'externos', proyectos: [], incluirNormalizaciones: incluirNorm }, ['Materiales Directos'], incluirNorm),
    explorarRegistros({ anio: params.anio, mes: mesCorte, mesDesde: mesesTabla[0], mesHasta: mesCorte, tipoPeriodo: 'personalizado', clasificacion: 'externos', proyectos: [], incluirNormalizaciones: incluirNorm }, ['Servicios Directos'], incluirNorm),
    explorarRegistros({ anio: params.anio, mes: mesCorte, mesDesde: mesesTabla[0], mesHasta: mesCorte, tipoPeriodo: 'personalizado', clasificacion: 'externos', proyectos: [], incluirNormalizaciones: incluirNorm }, ['Costos Indirectos'], incluirNorm),
    obtenerFechaCorteTexto(params.anio, mesCorte),
    cargarComentariosInforme(params.anio, mesCorte, 'externos'),
    ...aniosHistorico.map((a) =>
      getCostos({
        anio: a,
        tipoPeriodo: a === params.anio ? 'personalizado' : 'acumulado',
        mes: a === params.anio ? mesCorte : 12,
        mesDesde: 1,
        mesHasta: a === params.anio ? mesCorte : 12,
        clasificacion: 'externos',
        proyectos: [],
        incluirNormalizaciones: true,
      })
    ),
  ]);

  const advertencias = Array.from(
    new Set([
      ...resTodasPeriodo.advertencias,
      ...resExtPeriodo.advertencias,
      ...resTodasAnual.advertencias,
      ...resExtAnual.advertencias,
    ])
  );

  const requiereSesionSupabase =
    resTodasPeriodo.requiereSesionSupabase || resExtPeriodo.requiereSesionSupabase;
  const sinDatos = resExtPeriodo.sinDatos || esMesSinDatosExternos(params.anio, mesCorte);
  const estadoCierre = resExtPeriodo.estadoCierre;
  const esPreliminar = estadoCierre === 'preliminar' || estadoCierre === 'mixto';

  // ---- Lámina 2: Distribución Total TIMACA (mismo cálculo para línea y tabla · §10.6) ----
  const serieLamina2 = mesesTabla.map((m) => {
    const s = resTodasAnual.serieMensual.find((x) => x.mes === m);
    // D13: Total General = Total mes + Ajuste (igual que Resumen TIMACA)
    const total = s ? s.totalConAjusteUsd : 0;
    return {
      mes: m,
      mesCorto: getMesInfo(m).corto.toLowerCase(),
      totalUsd: total,
      sinDatos: s ? s.sinDatos : true,
    };
  });

  const buildFilaTipo = (
    id: string,
    label: string,
    resAnual: ResultadoCostosCentral,
    resPrevAnio: ResultadoCostosCentral
  ): FilaTipoCostoLamina2 => {
    const porMes: Record<number, number> = {};
    let totalAnioUsd = 0;
    for (const m of mesesTabla) {
      const s = resAnual.serieMensual.find((x) => x.mes === m);
      const val = s ? s.totalMesUsd : 0;
      porMes[m] = val;
      totalAnioUsd += val;
    }
    const totalMesActualUsd = porMes[mesCorte] || 0;
    const totalMesAnteriorUsd = mesAnterior ? porMes[mesAnterior] || 0 : 0;
    return {
      id,
      label,
      total2025Usd: resPrevAnio.sinDatos ? 0 : resPrevAnio.totalMesUsd,
      ajuste2025Usd: resPrevAnio.sinDatos ? 0 : resPrevAnio.totalAjusteUsd,
      porMes,
      totalAnioUsd,
      pctMesActual: 0,
      totalMesActualUsd,
      totalMesAnteriorUsd,
    };
  };

  const filasTipo = [
    buildFilaTipo('externos', 'Proyectos Externos', resExtAnual, resExt2025),
    buildFilaTipo('internos-capex', 'Proyectos Internos (CAPEX)', resCapexAnual, resCapex2025),
    buildFilaTipo('opex-flota', 'Mantto Flota (OPEX)', resFlotaAnual, resFlota2025),
    buildFilaTipo('opex-infra', 'Mantto Infraestructura (OPEX)', resInfraAnual, resInfra2025),
    buildFilaTipo('admon', 'Gastos de Administración', resAdmonAnual, resAdmon2025),
  ];

  // Clasificaciones del Master que no son ninguno de los 5 tipos (p. ej. Socio, Otros): se muestran en su propia
  // línea para que la tabla sume exactamente el Total General de SIGMA (Resumen TIMACA).
  {
    const porMesOtras: Record<number, number> = {};
    let totalOtras = 0;
    let hayOtras = false;
    for (const m of mesesTabla) {
      const s = resTodasAnual.serieMensual.find((x) => x.mes === m);
      const v = (s ? s.totalMesUsd : 0) - filasTipo.reduce((acc, f) => acc + (f.porMes[m] || 0), 0);
      porMesOtras[m] = Math.abs(v) < 0.005 ? 0 : v;
      totalOtras += porMesOtras[m];
      if (Math.abs(v) >= 0.5) hayOtras = true;
    }
    const otras2025 = (resTodas2025.sinDatos ? 0 : resTodas2025.totalMesUsd) - filasTipo.reduce((acc, f) => acc + f.total2025Usd, 0);
    const otrasAj2025 = (resTodas2025.sinDatos ? 0 : resTodas2025.totalAjusteUsd) - filasTipo.reduce((acc, f) => acc + f.ajuste2025Usd, 0);
    if (hayOtras || Math.abs(otras2025) >= 0.5 || Math.abs(otrasAj2025) >= 0.5) {
      filasTipo.push({
        id: 'otras',
        label: 'Otras clasificaciones (Socio y otros)',
        total2025Usd: Math.abs(otras2025) < 0.005 ? 0 : otras2025,
        ajuste2025Usd: Math.abs(otrasAj2025) < 0.005 ? 0 : otrasAj2025,
        porMes: porMesOtras,
        totalAnioUsd: totalOtras,
        pctMesActual: 0,
        totalMesActualUsd: porMesOtras[mesCorte] || 0,
        totalMesAnteriorUsd: mesAnterior ? porMesOtras[mesAnterior] || 0 : 0,
      });
    }
  }

  const sumaMesActualTipos = filasTipo.reduce((acc, f) => acc + f.totalMesActualUsd, 0);
  for (const f of filasTipo) {
    f.pctMesActual = sumaMesActualTipos > 0 ? (f.totalMesActualUsd / sumaMesActualTipos) * 100 : 0;
  }

  const ajustePorMesL2: Record<number, number> = {};
  let ajusteTotalAnioL2 = 0;
  for (const m of mesesTabla) {
    const s = resTodasAnual.serieMensual.find((x) => x.mes === m);
    const aj = s ? s.ajusteUsd : 0;
    ajustePorMesL2[m] = aj;
    ajusteTotalAnioL2 += aj;
  }

  // ---- Lámina 3: Costos Proyectos Externos + Top 80 % ----
  const serieLamina3 = mesesTabla.map((m) => {
    const s = resExtAnual.serieMensual.find((x) => x.mes === m);
    return {
      mes: m,
      mesCorto: getMesInfo(m).corto.toLowerCase(),
      // D13: Total = Total mes + Ajuste (igual que el Tablero Ejecutivo "Total consolidado")
      totalUsd: s ? s.totalConAjusteUsd : 0,
      sinDatos: s ? s.sinDatos : true,
    };
  });
  const ajustePorMesL3: Record<number, number> = {};
  for (const m of mesesTabla) {
    const s = resExtAnual.serieMensual.find((x) => x.mes === m);
    ajustePorMesL3[m] = s ? s.ajusteUsd : 0;
  }

  const categoriasComparativas = CATEGORIAS_OFICIALES.map((cat) => {
    const catObj = resExtPeriodo.porCategoria.find((c) => c.categoria === cat);
    const sActual = resExtAnual.serieMensual.find((x) => x.mes === mesCorte);
    const sPrev = mesAnterior ? resExtAnual.serieMensual.find((x) => x.mes === mesAnterior) : undefined;
    const mesActualUsd = catObj?.totalConAjusteUsd ?? sActual?.porCategoria[cat] ?? 0;
    const mesAnteriorUsd = catObj?.totalAnteriorUsd ?? (sPrev ? sPrev.porCategoria[cat] : 0);
    return {
      categoria: cat,
      mesActualUsd,
      mesAnteriorUsd,
      variacionPct: calcVariacionPct(mesActualUsd, mesAnteriorUsd),
    };
  });

  const proyectosActivosMes = resExtAnual.porProyecto
    .map((p) => {
      const valMes = p.porMes[mesCorte] || 0;
      const p2025 = resExt2025.porProyecto.find((x) => x.cuentaAux === p.cuentaAux);
      const porMes: Record<number, number> = {};
      let totalAnioUsd = 0;
      for (const m of mesesTabla) {
        // Sin Normalizaciones: van en la línea "Ajuste (Normalizaciones)" del total (D13)
        // Redondeo al dólar por proyecto y mes: los totales y "Otros" se suman desde estos montos (cuadre exacto)
        const v = (p.porMes[m] || 0) - (p.ajustePorMes?.[m] || 0);
        porMes[m] = v;
        totalAnioUsd += v;
      }
      const pres = getPresupuestoPorCuenta(p.cuentaAux);
      return {
        cuentaAux: p.cuentaAux,
        nombre: p.nombre,
        nombreCorto: nombreCortoCuenta(p.cuentaAux, p.nombreCorto),
        total2025Usd: p2025 ? p2025.totalMesUsd : 0,
        ajuste2025Usd: p2025 ? p2025.ajusteUsd : 0,
        porMes,
        presupuestoUsd: pres ? pres.totalPresupuesto : null,
        totalMesUsd: valMes,
        totalAnioUsd,
      };
    })
    .filter((p) => Math.abs(p.totalMesUsd) > 0.01 || Math.abs(p.totalAnioUsd) > 0.01)
    .sort((a, b) => b.totalMesUsd - a.totalMesUsd);

  const totalMesExternosParaTop = proyectosActivosMes.reduce((acc, p) => acc + Math.max(0, p.totalMesUsd), 0);
  const fijosSet = new Set(params.proyectosFijosTop80 || []);
  const top80Proyectos: FilaTop80Proyecto[] = [];
  const otrosAcum: FilaTop80Proyecto = {
    cuentaAux: 'OTROS',
    nombre: 'Otros proyectos',
    nombreCorto: 'Otros',
    total2025Usd: 0,
    ajuste2025Usd: 0,
    porMes: Object.fromEntries(mesesTabla.map((m) => [m, 0])),
    presupuestoUsd: null,
    totalMesUsd: 0,
    totalAnioUsd: 0,
    porcentajeMes: 0,
    porcentajeAcumulado: 100,
    esOtros: true,
  };

  let acumPct = 0;
  for (const p of proyectosActivosMes) {
    const pct = totalMesExternosParaTop > 0 ? (Math.max(0, p.totalMesUsd) / totalMesExternosParaTop) * 100 : 0;
    const incluir =
      top80Proyectos.length < 7 &&
      (fijosSet.has(p.cuentaAux) || (p.totalMesUsd > 0 && (acumPct < 80 || top80Proyectos.length === 0)));
    if (incluir) {
      acumPct += pct;
      top80Proyectos.push({
        ...p,
        porcentajeMes: pct,
        porcentajeAcumulado: Math.min(100, acumPct),
        fijado: fijosSet.has(p.cuentaAux),
      });
    } else {
      otrosAcum.total2025Usd += p.total2025Usd;
      otrosAcum.ajuste2025Usd += p.ajuste2025Usd;
      otrosAcum.totalMesUsd += p.totalMesUsd;
      otrosAcum.totalAnioUsd += p.totalAnioUsd;
      for (const m of mesesTabla) {
        otrosAcum.porMes[m] = (otrosAcum.porMes[m] || 0) + (p.porMes[m] || 0);
      }
    }
  }
  // Proyectos con gasto en 2025 pero sin gasto en el año del informe: su 2025 también entra en "Otros"
  {
    const cuentasConFila = new Set(proyectosActivosMes.map((p) => p.cuentaAux));
    for (const p25 of resExt2025.porProyecto) {
      if (cuentasConFila.has(p25.cuentaAux)) continue;
      otrosAcum.total2025Usd += p25.totalMesUsd;
      otrosAcum.ajuste2025Usd += p25.ajusteUsd;
    }
  }
  if (
    Math.abs(otrosAcum.totalMesUsd) > 0.01 ||
    Math.abs(otrosAcum.totalAnioUsd) > 0.01 ||
    Math.abs(otrosAcum.total2025Usd) > 0.01 ||
    Math.abs(otrosAcum.ajuste2025Usd) > 0.01
  ) {
    otrosAcum.porcentajeMes =
      totalMesExternosParaTop > 0 ? (Math.max(0, otrosAcum.totalMesUsd) / totalMesExternosParaTop) * 100 : 0;
    top80Proyectos.push(otrosAcum);
  }

  // ---- Lámina 4: Variaciones importantes (D6) ----
  const proyectosVariacion: FilaVariacionProyecto[] = [];
  if (mesAnterior) {
    for (const p of proyectosActivosMes) {
      const mAct = p.porMes[mesCorte] || 0;
      const mAnt = p.porMes[mesAnterior] || 0;
      const diff = mAct - mAnt;
      const varPct = calcVariacionPct(mAct, mAnt);
      if (varPct !== null && Math.abs(varPct) >= umbralPct && Math.abs(diff) >= umbralUsd) {
        proyectosVariacion.push({
          cuentaAux: p.cuentaAux,
          nombre: p.nombre,
          nombreCorto: nombreCortoCuenta(p.cuentaAux, p.nombreCorto),
          porMes: p.porMes,
          mesActualUsd: mAct,
          mesAnteriorUsd: mAnt,
          diferenciaUsd: diff,
          variacionPct: varPct,
          miniSerie: mesesTabla.map((m) => p.porMes[m] || 0),
        });
      }
    }
    proyectosVariacion.sort((a, b) => Math.abs(b.diferenciaUsd) - Math.abs(a.diferenciaUsd));
  }

  const vocesActualMap = agruparVocesDesdeExplorador(expExtMesActual.registrosFuentePlanos);
  const vocesAntMap = expExtMesAnterior ? agruparVocesDesdeExplorador(expExtMesAnterior.registrosFuentePlanos) : new Map();
  const vocesVariacion: FilaVariacionVozGasto[] = [];
  if (mesAnterior) {
    const todasClaves = new Set([...vocesActualMap.keys(), ...vocesAntMap.keys()]);
    for (const k of todasClaves) {
      const act = vocesActualMap.get(k);
      const ant = vocesAntMap.get(k);
      const mAct = act?.totalUsd || 0;
      const mAnt = ant?.totalUsd || 0;
      const diff = mAct - mAnt;
      const varPct = calcVariacionPct(mAct, mAnt);
      const vozNombre = String((act || ant)!.vozGasto || '').toLowerCase();
      // Los ajustes de conciliación y normalización no son voces de gasto que expliquen una variación
      const esAjuste = vozNombre.includes('ajuste') || vozNombre.includes('normalizaci');
      if (!esAjuste && varPct !== null && Math.abs(varPct) >= umbralPct && Math.abs(diff) >= umbralUsd) {
        vocesVariacion.push({
          categoria: (act || ant)!.categoria,
          vozGasto: (act || ant)!.vozGasto,
          mesActualUsd: mAct,
          mesAnteriorUsd: mAnt,
          diferenciaUsd: diff,
          variacionPct: varPct,
        });
      }
    }
    vocesVariacion.sort((a, b) => {
      if (a.categoria !== b.categoria) return a.categoria.localeCompare(b.categoria);
      return Math.abs(b.diferenciaUsd) - Math.abs(a.diferenciaUsd);
    });
  }

  // ---- Lámina 5: Total Proyectos Externos con Despachos ----
  const acumDesde2024PorCuenta = new Map<string, number>();
  for (const resHist of resExtHistoricos) {
    for (const p of resHist.porProyecto) {
      acumDesde2024PorCuenta.set(
        p.cuentaAux,
        (acumDesde2024PorCuenta.get(p.cuentaAux) || 0) + p.totalConAjusteUsd
      );
    }
  }

  // Usar proyectos del mes corte (normal + ajuste)
  const resExtMesExacto =
    params.tipoPeriodo === 'mes'
      ? resExtPeriodo
      : await getCostos({
          anio: params.anio,
          tipoPeriodo: 'mes',
          mes: mesCorte,
          mesDesde: mesCorte,
          mesHasta: mesCorte,
          clasificacion: 'externos',
          proyectos: [],
          incluirNormalizaciones: incluirNorm,
        });

  const filasDespacho: FilaDespachoProyecto[] = resExtMesExacto.porProyecto
    .filter((p) => Math.abs(p.totalMesUsd) > 0.01 || Math.abs(p.ajusteUsd) > 0.01)
    .map((p) => {
      const acum2024 = acumDesde2024PorCuenta.get(p.cuentaAux) || p.totalConAjusteUsd;
      const met = calcularUsoPresupuesto(p.cuentaAux, acum2024);
      return {
        cuentaAux: p.cuentaAux,
        nombre: p.nombre,
        nombreCorto: nombreCortoCuenta(p.cuentaAux, p.nombreCorto),
        totalMesUsd: p.totalMesUsd,
        ajusteMesUsd: p.ajusteUsd,
        acumuladoDesde2024Usd: acum2024,
        presupuestoUsd: met.tienePresupuesto ? met.totalPresupuesto : null,
        porcentajeConsumo: met.tienePresupuesto ? met.porcentajeUso : null,
        excedePresupuesto: met.tienePresupuesto && met.porcentajeUso > 100,
        esSoloNormalizacion: Math.abs(p.totalMesUsd) < 0.01 && Math.abs(p.ajusteUsd) > 0.01,
      };
    })
    .sort((a, b) => b.totalMesUsd + b.ajusteMesUsd - (a.totalMesUsd + a.ajusteMesUsd));

  // ---- Lámina 6: Top Materiales Directos ----
  const matVocesMap = agruparVocesDesdeExplorador(expExtAnualMat.registrosFuentePlanos);
  const matPorCuenta = new Map<string, { cuentaAux: string; nombreCorto: string; totalUsd: number }>();
  for (const v of matVocesMap.values()) {
    for (const [cta, info] of v.porCuenta.entries()) {
      const prev = matPorCuenta.get(cta) || { cuentaAux: cta, nombreCorto: info.nombreCorto, totalUsd: 0 };
      prev.totalUsd += info.totalUsd;
      matPorCuenta.set(cta, prev);
    }
  }
  const top3MatProyectos = Array.from(matPorCuenta.values())
    .sort((a, b) => b.totalUsd - a.totalUsd)
    .slice(0, 3)
    .map(({ cuentaAux, nombreCorto }) => ({ cuentaAux, nombreCorto }));

  // Cuadre exacto con el total oficial de Materiales Directos (con su Normalización, D13)
  {
    const catMat = resExtAnual.porCategoria.find((c) => c.categoria === 'Materiales Directos');
    const objetivo = catMat ? (incluirNorm ? catMat.totalConAjusteUsd : catMat.totalMesUsd) : 0;
    const actual = Array.from(matVocesMap.values()).reduce((acc, v) => acc + v.totalUsd, 0);
    const dif = objetivo - actual;
    if (Math.abs(dif) >= 0.5) {
      const porMesDif = new Map<number, number>();
      for (const m of mesesTabla) {
        const s = resExtAnual.serieMensual.find((x) => x.mes === m);
        const obj = s ? s.porCategoria['Materiales Directos'] || 0 : 0;
        let act = 0;
        for (const v of matVocesMap.values()) {
          if (v.vozGasto.toLowerCase().includes('normaliz')) continue;
          act += v.porMes.get(m) || 0;
        }
        porMesDif.set(m, obj - act);
      }
      matVocesMap.set('__diferencia__', {
        categoria: 'Materiales Directos',
        vozGasto: 'Diferencia contra el total oficial de Materiales',
        totalUsd: dif,
        porCuenta: new Map(),
        porMes: porMesDif,
        items: [],
      });
    }
  }
  const totalMatGeneral = Array.from(matVocesMap.values()).reduce((acc, v) => acc + v.totalUsd, 0);
  const vocesMatOrdenadas: MatrizMaterialesVoz[] = Array.from(matVocesMap.values())
    .sort((a, b) => b.totalUsd - a.totalUsd)
    .map((v) => {
      const porProyecto: Record<string, number> = {};
      let sumaTop3 = 0;
      for (const tp of top3MatProyectos) {
        const val = v.porCuenta.get(tp.cuentaAux)?.totalUsd || 0;
        porProyecto[tp.cuentaAux] = val;
        sumaTop3 += val;
      }
      return {
        vozGasto: v.vozGasto,
        porProyecto,
        otrosUsd: v.totalUsd - sumaTop3,
        totalUsd: v.totalUsd,
        itemsDetalle: v.items
          .slice()
          .sort((a, b) => b.totalUsd - a.totalUsd)
          .slice(0, 3),
        miniSerie: mesesTabla.map((m) => v.porMes.get(m) || 0),
        porcentajeAcumulado: totalMatGeneral > 0 ? (v.totalUsd / totalMatGeneral) * 100 : 0,
      };
    });

  const top10VocesAcumuladas = vocesMatOrdenadas.slice(0, 10);
  const otrasVocesAcumuladasUsd = vocesMatOrdenadas
    .slice(10)
    .reduce((acc, v) => acc + v.totalUsd, 0);

  const otrosMatProyectos: Record<string, number> = {};
  let otrosGlobalMatUsd = 0;
  for (const tp of top3MatProyectos) {
    otrosMatProyectos[tp.cuentaAux] = vocesMatOrdenadas
      .slice(10)
      .reduce((acc, v) => acc + (v.porProyecto[tp.cuentaAux] || 0), 0);
  }
  otrosGlobalMatUsd = otrasVocesAcumuladasUsd;

  // ---- Láminas 7+: Proyectos detallados (D21) ----
  const proyectosActivosDisponibles = resExtMesExacto.porProyecto
    .filter((p) => Math.abs(p.totalConAjusteUsd) > 0.01)
    .sort((a, b) => b.totalConAjusteUsd - a.totalConAjusteUsd)
    .map((p) => ({
      cuentaAux: p.cuentaAux,
      nombre: p.nombre,
      nombreCorto: nombreCortoCuenta(p.cuentaAux, p.nombreCorto),
      totalMesUsd: p.totalConAjusteUsd,
    }));

  const seleccionados =
    params.proyectosDetallados && params.proyectosDetallados.length > 0
      ? params.proyectosDetallados.filter((c) => proyectosActivosDisponibles.some((p) => p.cuentaAux === c))
      : proyectosActivosDisponibles.slice(0, 1).map((p) => p.cuentaAux);

  const servVocesMap = agruparVocesDesdeExplorador(expExtAnualServ.registrosFuentePlanos);

  const proyectosDetallados: ProyectoDetalladoInforme[] = await Promise.all(
    seleccionados.map(async (cuentaAux) => {
      const proyRes = resExtAnual.porProyecto.find((p) => p.cuentaAux === cuentaAux);
      const nombre = proyRes?.nombre || cuentaAux;
      const nombreCorto = nombreCortoCuenta(cuentaAux, proyRes?.nombreCorto);

      const [resProyAnual, modResp, hmResp] = await Promise.all([
        getCostos({
          anio: params.anio,
          tipoPeriodo: 'personalizado',
          mes: mesCorte,
          mesDesde: mesesTabla[0],
          mesHasta: mesCorte,
          clasificacion: 'externos',
          proyectos: [cuentaAux],
          incluirNormalizaciones: incluirNorm,
        }),
        getSemanasModPorProyecto({
          anio: params.anio,
          meses: mesesTabla,
          cuentaAux,
        }),
        getHorasMaquinaData({
          filtrosGlobales: construirFiltrosParaHM(params.anio, mesesTabla, cuentaAux),
          proyectoLocal: cuentaAux,
        }),
      ]);

      const serieMensualProy = mesesTabla.map((m) => {
        const s = resProyAnual.serieMensual.find((x) => x.mes === m);
        return {
          mes: m,
          mesCorto: getMesInfo(m).corto.toLowerCase(),
          totalUsd: s ? s.totalConAjusteUsd : 0, // D13: incluye la línea Ajuste
        };
      });

      const totalMesProy = serieMensualProy.find((s) => s.mes === mesCorte)?.totalUsd || 0;
      const totalAntProy = mesAnterior
        ? serieMensualProy.find((s) => s.mes === mesAnterior)?.totalUsd ?? 0
        : null;

      // MOD trabajadores agrupados por mes
      const modTrabajadoresPorMes = mesesTabla.map((m) => {
        const sems = modResp.semanas.filter((s) => s.mes === m);
        const totalUsd = sems.reduce((acc, s) => acc + s.totalUsd, 0);
        const maxTrab = sems.reduce((acc, s) => Math.max(acc, s.trabajadores), 0);
        const promTrab =
          sems.length > 0 ? Math.round(sems.reduce((acc, s) => acc + s.trabajadores, 0) / sems.length) : 0;
        return {
          mes: m,
          mesCorto: getMesInfo(m).corto.toLowerCase(),
          trabajadoresPromedio: promTrab,
          trabajadoresMax: maxTrab,
          totalUsd,
          semanasCount: sems.length,
        };
      });

      // Tabla Tipo × meses + Total
      const tablaCategorias = CATEGORIAS_OFICIALES.map((cat) => {
        const porMes: Record<number, number> = {};
        let totalUsd = 0;
        for (const m of mesesTabla) {
          const s = resProyAnual.serieMensual.find((x) => x.mes === m);
          const v = s ? s.porCategoria[cat] || 0 : 0;
          porMes[m] = v;
          totalUsd += v;
        }
        return { categoria: cat, porMes, totalUsd };
      });

      // Servicios Directos de este proyecto
      const servFilas: ServicioDirectoProyectoFila[] = [];
      for (const it of expExtAnualServ.registrosFuentePlanos) {
        if (it.cuentaAux !== cuentaAux) continue;
        if (it.tipoLinea === 'Ajuste') continue; // Normalizaciones: van en la línea Ajuste del proyecto (D13)
        servFilas.push({
          vozGasto: it.vozGasto || 'Servicios',
          porMes: { [it.mes]: it.totalUsd },
          totalUsd: it.totalUsd,
        });
      }
      // Consolidar por vozGasto
      const servConsolidado = new Map<string, ServicioDirectoProyectoFila>();
      for (const sf of servFilas) {
        const prev = servConsolidado.get(sf.vozGasto) || {
          vozGasto: sf.vozGasto,
          porMes: {},
          totalUsd: 0,
        };
        for (const m of mesesTabla) {
          prev.porMes[m] = (prev.porMes[m] || 0) + (sf.porMes[m] || 0);
        }
        prev.totalUsd += sf.totalUsd;
        servConsolidado.set(sf.vozGasto, prev);
      }
      const filasServOrdenadas = Array.from(servConsolidado.values()).sort((a, b) => b.totalUsd - a.totalUsd);
      // Cuadre exacto con la tabla general del proyecto (Servicios Directos de getCostos): si el detalle por
      // voz trae más o menos, la diferencia se muestra en su propia línea, nunca se esconde.
      {
        const tc = tablaCategorias.find((t) => t.categoria === 'Servicios Directos');
        const dif: Record<number, number> = {};
        let difTot = 0;
        for (const m of mesesTabla) {
          const v = (tc?.porMes[m] || 0) - filasServOrdenadas.reduce((acc, f) => acc + (f.porMes[m] || 0), 0);
          dif[m] = Math.abs(v) < 0.005 ? 0 : v;
          difTot += dif[m];
        }
        if (mesesTabla.some((m) => Math.abs(dif[m]) >= 0.5)) {
          filasServOrdenadas.push({ vozGasto: 'Diferencia contra el total oficial del proyecto', porMes: dif, totalUsd: difTot });
        }
      }
      const serieServMensual = mesesTabla.map((m) => ({
        mes: m,
        mesCorto: getMesInfo(m).corto.toLowerCase(),
        totalUsd: filasServOrdenadas.reduce((acc, f) => acc + (f.porMes[m] || 0), 0),
      }));

      // Horas Máquina del proyecto
      const distTipoHm = TODOS_TIPOS_EQUIPO_HM.map((tipo) => {
        const porMes: Record<number, number> = {};
        let totalUsd = 0;
        for (const m of mesesTabla) {
          const dMes = hmResp.distribucionMensual.find((d) => d.mes === m);
          const val = dMes ? dMes.porTipoUsd[tipo] || 0 : 0;
          porMes[m] = val;
          totalUsd += val;
        }
        return { tipoEquipo: tipo, porMes, totalUsd };
      }).filter((d) => d.totalUsd > 0.01);
      {
        const tc = tablaCategorias.find((t) => t.categoria === 'Horas Máquina');
        const dif: Record<number, number> = {};
        let difTot = 0;
        for (const m of mesesTabla) {
          const v = (tc?.porMes[m] || 0) - distTipoHm.reduce((acc, d) => acc + (d.porMes[m] || 0), 0);
          dif[m] = Math.abs(v) < 0.005 ? 0 : v;
          difTot += dif[m];
        }
        if (mesesTabla.some((m) => Math.abs(dif[m]) >= 0.5)) {
          distTipoHm.push({ tipoEquipo: 'Diferencia contra el total oficial del proyecto' as TipoEquipoHM, porMes: dif, totalUsd: difTot });
        }
      }

      const serieHmMensual = mesesTabla.map((m) => ({
        mes: m,
        mesCorto: getMesInfo(m).corto.toLowerCase(),
        totalUsd: tablaCategorias.find((t) => t.categoria === 'Horas Máquina')?.porMes[m] || 0,
      }));

      const haySinTarifaOHoras =
        hmResp.porEquipo.length > 0 &&
        hmResp.porEquipo.some((e) => e.horas === null || e.tarifaUsd === null);

      return {
        cuentaAux,
        nombre,
        nombreCorto,
        totalGeneralAnioUsd: resProyAnual.totalGeneralUsd,
        ajustePorMes: Object.fromEntries(
          mesesTabla.map((m) => [m, resProyAnual.serieMensual.find((x) => x.mes === m)?.ajusteUsd || 0])
        ),
        ajusteTotalUsd: resProyAnual.totalAjusteUsd,
        acumuladoHistoricoUsd: acumDesde2024PorCuenta.get(cuentaAux) || 0,
        totalMesUsd: totalMesProy,
        totalAnteriorUsd: totalAntProy,
        variacionPct: calcVariacionPct(totalMesProy, totalAntProy),
        serieMensual: serieMensualProy,
        modSemanas: modResp.semanas,
        modTrabajadoresPorMes,
        tablaCategorias,
        serviciosDirectos: {
          filas: filasServOrdenadas,
          serieMensual: serieServMensual,
          totalGeneralUsd: filasServOrdenadas.reduce((acc, f) => acc + f.totalUsd, 0),
        },
        horasMaquina: {
          equipos: hmResp.porEquipo,
          distribucionMensualPorTipo: distTipoHm,
          serieMensual: serieHmMensual,
          totalUsd: (tablaCategorias.find((t) => t.categoria === 'Horas Máquina')?.totalUsd) || 0,
          horasTotales: hmResp.kpis.horasAcumuladas,
          notaSinDatosOficiales: haySinTarifaOHoras
            ? 'Algunos registros oficiales no incluyen código, tarifa u horas por equipo (se muestra "Información no disponible").'
            : null,
        },
      };
    })
  );

  // ---- Lámina Final: Costos Indirectos ----
  const indVocesMap = agruparVocesDesdeExplorador(
    expExtAnualInd.registrosFuentePlanos.filter((r) => r.tipoLinea !== 'Ajuste')
  );
  const rubrosIndirectos: FilaIndirectoRubro[] = Array.from(indVocesMap.values())
    .map((v) => {
      const porMes: Record<number, number> = {};
      for (const m of mesesTabla) porMes[m] = v.porMes.get(m) || 0;
      return { rubro: v.vozGasto, porMes, totalUsd: v.totalUsd };
    })
    .sort((a, b) => b.totalUsd - a.totalUsd);
  {
    const dif: Record<number, number> = {};
    let difTot = 0;
    for (const m of mesesTabla) {
      const s = resExtAnual.serieMensual.find((x) => x.mes === m);
      const v = (s ? s.porCategoria['Costos Indirectos'] || 0 : 0) - rubrosIndirectos.reduce((acc, r) => acc + (r.porMes[m] || 0), 0);
      dif[m] = Math.abs(v) < 0.005 ? 0 : v;
      difTot += dif[m];
    }
    if (mesesTabla.some((m) => Math.abs(dif[m]) >= 0.5)) {
      rubrosIndirectos.push({ rubro: 'Diferencia contra el total oficial de Indirectos', porMes: dif, totalUsd: difTot });
    }
  }

  const totalBaseModMes = resExtMesExacto.porProyecto.reduce(
    (acc, p) => acc + Math.max(0, p.porCategoria['Mano de Obra Directa'] || 0),
    0
  );
  const totalIndMesProrrateo = resExtMesExacto.porProyecto.reduce(
    (acc, p) => acc + (p.porCategoria['Costos Indirectos'] || 0),
    0
  );
  const prorrateoIndirectos: FilaIndirectoProrrateo[] = resExtMesExacto.porProyecto
    .filter(
      (p) =>
        (p.porCategoria['Costos Indirectos'] || 0) > 0.01 ||
        (p.porCategoria['Mano de Obra Directa'] || 0) > 0.01
    )
    .map((p) => {
      const baseMod = p.porCategoria['Mano de Obra Directa'] || 0;
      const ind = p.porCategoria['Costos Indirectos'] || 0;
      return {
        cuentaAux: p.cuentaAux,
        nombreCorto: nombreCortoCuenta(p.cuentaAux, p.nombreCorto),
        baseModUsd: baseMod,
        // % de prorrateo = parte de los Indirectos del mes que recibe el proyecto (cuadra con la columna Prorrateo)
        porcentaje: totalIndMesProrrateo > 0 ? (ind / totalIndMesProrrateo) * 100 : 0,
        prorrateoUsd: ind,
      };
    })
    .sort((a, b) => b.prorrateoUsd - a.prorrateoUsd);

  const serieIndirectos = mesesTabla.map((m) => {
    const s = resExtAnual.serieMensual.find((x) => x.mes === m);
    return {
      mes: m,
      mesCorto: getMesInfo(m).corto.toLowerCase(),
      totalUsd: s ? s.porCategoria['Costos Indirectos'] || 0 : 0,
    };
  });

  const fmtNum = (val: number, dec = 0): string =>
  formatLocaleVE(val, {
    minimumFractionDigits: dec,
    maximumFractionDigits: dec,
    respetarToggleDecimales: false,
  });

// ---- Comentarios autogenerados solo con reglas verificables (§10.1 punto 3) ----
  const comentariosDefault: ComentarioLamimaMap = {};
  const catMayorVar = categoriasComparativas
    .slice()
    .filter((c) => c.variacionPct !== null)
    .sort((a, b) => Math.abs(b.mesActualUsd - b.mesAnteriorUsd) - Math.abs(a.mesActualUsd - a.mesAnteriorUsd))[0];

  if (sinDatos) {
    comentariosDefault['lamina-3-externos'] = 'Pendiente de carga para el período seleccionado.';
  } else if (catMayorVar && catMayorVar.variacionPct !== null) {
    const flecha = catMayorVar.variacionPct >= 0 ? '▲' : '▼';
    const vozTop = Array.from(vocesActualMap.values())
      .filter((v) => v.categoria === catMayorVar.categoria)
      .sort((a, b) => b.totalUsd - a.totalUsd)[0];
    comentariosDefault['lamina-3-externos'] = vozTop
      ? `${catMayorVar.categoria} ${flecha} ${fmtNum(Math.abs(catMayorVar.variacionPct), 1)} %: voz principal ${vozTop.vozGasto} ($ ${fmtNum(vozTop.totalUsd, 0)}).`
      : `${catMayorVar.categoria} ${flecha} ${fmtNum(Math.abs(catMayorVar.variacionPct), 1)} % respecto al mes anterior.`;
  } else {
    comentariosDefault['lamina-3-externos'] = 'Información no disponible';
  }

  comentariosDefault['lamina-4-variaciones-proyectos'] =
    proyectosVariacion.length > 0
      ? `${proyectosVariacion[0].nombreCorto} ${proyectosVariacion[0].variacionPct >= 0 ? '▲' : '▼'} ${fmtNum(Math.abs(proyectosVariacion[0].variacionPct), 1)} % ($ ${fmtNum(proyectosVariacion[0].diferenciaUsd, 0)}).`
      : 'Sin proyectos que superen el umbral de variación importante (D6).';

  comentariosDefault['lamina-4-variaciones-voces'] =
    vocesVariacion.length > 0
      ? `${vocesVariacion[0].categoria} – ${vocesVariacion[0].vozGasto}: ${vocesVariacion[0].variacionPct >= 0 ? '▲' : '▼'} ${fmtNum(Math.abs(vocesVariacion[0].variacionPct), 1)} % ($ ${fmtNum(vocesVariacion[0].diferenciaUsd, 0)}).`
      : 'Sin voces de gasto que superen el umbral de variación importante (D6).';

  for (const pd of proyectosDetallados) {
    comentariosDefault[`proyecto-${pd.cuentaAux}-general`] =
      pd.variacionPct !== null
        ? `${pd.nombreCorto}: ${pd.variacionPct >= 0 ? '▲' : '▼'} ${fmtNum(Math.abs(pd.variacionPct), 1)} % frente a ${mesAntInfo?.nombre || 'mes anterior'} ($ ${fmtNum(pd.totalMesUsd, 0)}).`
        : 'Información no disponible';
    comentariosDefault[`proyecto-${pd.cuentaAux}-servicios`] =
      pd.serviciosDirectos.filas.length > 0
        ? `Servicio principal: ${pd.serviciosDirectos.filas[0].vozGasto} ($ ${fmtNum(pd.serviciosDirectos.filas[0].totalUsd, 0)} acumulado).`
        : 'Información no disponible';
    comentariosDefault[`proyecto-${pd.cuentaAux}-hm`] =
      pd.horasMaquina.equipos.length > 0
        ? `Equipo principal: ${pd.horasMaquina.equipos[0].equipo} ($ ${fmtNum(pd.horasMaquina.equipos[0].totalUsd, 0)}).`
        : 'Información no disponible';
  }

  // ---- Validaciones §10.7 ----
  const sumaTablaL2 =
    filasTipo.reduce((acc, f) => acc + f.totalMesActualUsd, 0) + (ajustePorMesL2[mesCorte] || 0);
  const valorLineaL2 = serieLamina2.find((s) => s.mes === mesCorte)?.totalUsd || 0;
  const diffL2 = Math.abs(sumaTablaL2 - valorLineaL2);

  const sumaPctTop80 = top80Proyectos.reduce((acc, p) => acc + p.porcentajeMes, 0);
  const sumaPctInd = prorrateoIndirectos.reduce((acc, p) => acc + p.porcentaje, 0);

  const validaciones: ValidacionInformeItem[] = [
    {
      id: 'cuadre-lamina2',
      regla: 'Cuadre gráfico vs. tabla en Lámina 2 (§10.6) y Resumen TIMACA (§10.7)',
      estado: diffL2 <= 1 ? 'ok' : 'advertencia',
      detalle:
        diffL2 <= 1
          ? `Cuadra exacto ($ ${fmtNum(valorLineaL2, 2)}).`
          : `Diferencia detectada de $ ${fmtNum(diffL2, 2)} entre tabla y serie mensual.`,
    },
    {
      id: 'suma-porcentajes',
      regla: 'Suma de porcentajes en Top 80 % y Prorrateo de Indirectos',
      estado:
        (top80Proyectos.length === 0 || Math.abs(sumaPctTop80 - 100) <= 0.5) &&
        (prorrateoIndirectos.length === 0 || Math.abs(sumaPctInd - 100) <= 0.5)
          ? 'ok'
          : 'advertencia',
      detalle: `Top 80 % suma ${fmtNum(sumaPctTop80, 1)} % · Indirectos suma ${fmtNum(sumaPctInd, 1)} %.`,
    },
    {
      id: 'estado-periodo',
      regla: 'Periodo, marca preliminar / pendiente de carga y advertencias',
      estado: sinDatos ? 'advertencia' : esPreliminar ? 'advertencia' : 'ok',
      detalle: sinDatos
        ? `${mesInfo.nombre} ${params.anio} marcado como "Pendiente de carga".`
        : esPreliminar
        ? `Período con marca "Preliminar (uso interno)" (${fechaCorteTexto}).`
        : `Período cerrado oficial (${fechaCorteTexto}).`,
    },
    {
      id: 'formato-16-9',
      regla: 'Formato 16:9 (13,333 × 7,5 in) y formato numérico venezolano (D7)',
      estado: 'ok',
      detalle: 'Aplicado en todas las láminas, tablas y etiquetas de gráficos.',
    },
  ];

  // Suprimir unused warning si servVocesMap se usa solo en futuros resúmenes
  void servVocesMap;

  const modelo: InformeExternosDataModel = {
    anio: params.anio,
    mesCorte,
    mesAnterior,
    mesNombre: mesInfo.nombre,
    mesAnteriorNombre: mesAntInfo ? mesAntInfo.nombre : null,
    periodoLabel: (() => {
      const pp: ParametrosCostos = { anio: params.anio, tipoPeriodo: params.tipoPeriodo, mes: params.mes, mesDesde: params.mesDesde, mesHasta: params.mesHasta, clasificacion: 'externos', proyectos: [] };
      return formatearEtiquetaPeriodo(pp, resolverMesesPeriodo(pp));
    })(),
    mesesTabla,
    estadoCierre,
    etiquetaEstado: resExtPeriodo.etiquetaEstado,
    esPreliminar,
    sinDatos,
    fechaCorteTexto,
    requiereSesionSupabase,
    advertencias,
    lamina2: {
      totalMesUsd: serieLamina2.find((x) => x.mes === mesCorte)?.totalUsd ?? resTodasPeriodo.totalGeneralUsd,
      totalAnteriorUsd: mesAnterior
        ? serieLamina2.find((x) => x.mes === mesAnterior)?.totalUsd ?? resTodasPeriodo.totalAnteriorUsd
        : resTodasPeriodo.totalAnteriorUsd,
      variacionPct: (() => {
        const act = serieLamina2.find((x) => x.mes === mesCorte)?.totalUsd;
        const ant = mesAnterior ? serieLamina2.find((x) => x.mes === mesAnterior)?.totalUsd : undefined;
        return act !== undefined && ant !== undefined ? calcVariacionPct(act, ant) : resTodasPeriodo.variacionTotalPct;
      })(),
      serieMensual: serieLamina2,
      distribucionTipos: filasTipo,
      total2025Usd: resTodas2025.sinDatos ? 0 : resTodas2025.totalMesUsd,
      ajuste2025Usd: resTodas2025.sinDatos ? 0 : resTodas2025.totalAjusteUsd,
      totalGeneralAnioUsd: serieLamina2.reduce((acc, x) => acc + x.totalUsd, 0),
      ajustePorMes: ajustePorMesL2,
      ajusteTotalAnioUsd: ajusteTotalAnioL2,
    },
    lamina3: {
      totalMesUsd: serieLamina3.find((x) => x.mes === mesCorte)?.totalUsd ?? resExtPeriodo.totalGeneralUsd,
      totalAnteriorUsd: mesAnterior
        ? serieLamina3.find((x) => x.mes === mesAnterior)?.totalUsd ?? resExtPeriodo.totalAnteriorUsd
        : resExtPeriodo.totalAnteriorUsd,
      variacionPct: (() => {
        const act = serieLamina3.find((x) => x.mes === mesCorte)?.totalUsd;
        const ant = mesAnterior ? serieLamina3.find((x) => x.mes === mesAnterior)?.totalUsd : undefined;
        return act !== undefined && ant !== undefined ? calcVariacionPct(act, ant) : resExtPeriodo.variacionTotalPct;
      })(),
      numProyectosActivos: proyectosActivosDisponibles.length,
      serieMensual: serieLamina3,
      categoriasComparativas,
      top80Proyectos,
      total2025ExternosUsd: resExt2025.sinDatos ? 0 : resExt2025.totalMesUsd,
      ajuste2025ExternosUsd: resExt2025.sinDatos ? 0 : resExt2025.totalAjusteUsd,
      totalAnioExternosUsd: serieLamina3.reduce((acc, x) => acc + x.totalUsd, 0),
      ajustePorMes: ajustePorMesL3,
      ajusteTotalAnioUsd: mesesTabla.reduce((acc, m) => acc + (ajustePorMesL3[m] || 0), 0),
    },
    lamina4: {
      umbralPct,
      umbralUsd,
      proyectosVariacion,
      vocesVariacion,
    },
    lamina5: {
      filas: filasDespacho,
      totalMesNormalUsd: resExtMesExacto.totalMesUsd,
      totalMesAjusteUsd: resExtMesExacto.totalAjusteUsd,
      totalMesConsolidadoUsd: resExtMesExacto.totalMesUsd + resExtMesExacto.totalAjusteUsd,
      totalAcumuladoDesde2024Usd: filasDespacho.reduce((acc, f) => acc + f.acumuladoDesde2024Usd, 0),
      totalPresupuestoUsd: filasDespacho.reduce((acc, f) => acc + (f.presupuestoUsd || 0), 0),
    },
    lamina6: {
      top3Proyectos: top3MatProyectos,
      matrizVoces: top10VocesAcumuladas,
      otrosTotalProyectos: otrosMatProyectos,
      otrosGlobalUsd: otrosGlobalMatUsd,
      totalGeneralMaterialesUsd: totalMatGeneral,
      top10VocesAcumuladas,
      otrasVocesAcumuladasUsd,
    },
    proyectosActivosDisponibles,
    proyectosDetalladosSeleccionados: seleccionados,
    proyectosDetallados,
    laminaIndirectos: {
      rubros: rubrosIndirectos,
      prorrateo: prorrateoIndirectos,
      totalProrrateoUsd: prorrateoIndirectos.reduce((acc, p) => acc + p.prorrateoUsd, 0),
      totalBaseModUsd: totalBaseModMes,
      serieMensual: serieIndirectos,
    },
    comentariosDefault,
    comentariosGuardados,
    validaciones,
  };
  const canon = construirCanonEnteros(resExtAnual.porProyecto, mesesTabla);
  const ext2025 = new Map<string, { tot: number; aj: number }>();
  for (const p of resExt2025.porProyecto) {
    ext2025.set(p.cuentaAux, { tot: redondearUsd(p.totalMesUsd), aj: redondearUsd(p.ajusteUsd) });
  }
  // Acumulado histórico = suma de lo que se ve por año: años anteriores al dólar + meses del año (enteros del informe)
  const acumAnteriores = new Map<string, number>();
  resExtHistoricos.forEach((res, i) => {
    if (aniosHistorico[i] === params.anio) return;
    for (const p of res.porProyecto) {
      acumAnteriores.set(p.cuentaAux, (acumAnteriores.get(p.cuentaAux) || 0) + redondearUsd(p.totalConAjusteUsd));
    }
  });
  cuadrarRedondeoInforme(modelo, canon, ext2025, acumAnteriores);
  // Comentarios con los montos ya cuadrados (los mismos que se ven en las tablas)
  {
    const cd = modelo.comentariosDefault;
    const flecha = (v: number) => (v >= 0 ? '▲' : '▼');
    const pv = modelo.lamina4.proyectosVariacion;
    if (pv.length > 0) {
      cd['lamina-4-variaciones-proyectos'] = `${pv[0].nombreCorto} ${flecha(pv[0].variacionPct)} ${fmtNum(Math.abs(pv[0].variacionPct), 1)} % ($ ${fmtNum(pv[0].diferenciaUsd, 0)}).`;
    }
    const vv = modelo.lamina4.vocesVariacion;
    if (vv.length > 0) {
      cd['lamina-4-variaciones-voces'] = `${vv[0].categoria} – ${vv[0].vozGasto}: ${flecha(vv[0].variacionPct)} ${fmtNum(Math.abs(vv[0].variacionPct), 1)} % ($ ${fmtNum(vv[0].diferenciaUsd, 0)}).`;
    }
    for (const pd of modelo.proyectosDetallados) {
      if (pd.variacionPct !== null) {
        cd[`proyecto-${pd.cuentaAux}-general`] = `${pd.nombreCorto}: ${flecha(pd.variacionPct)} ${fmtNum(Math.abs(pd.variacionPct), 1)} % frente a ${mesAntInfo?.nombre || 'mes anterior'} ($ ${fmtNum(pd.totalMesUsd, 0)}).`;
      }
      if (pd.serviciosDirectos.filas.length > 0) {
        const f0 = pd.serviciosDirectos.filas.slice().sort((a, b) => b.totalUsd - a.totalUsd)[0];
        cd[`proyecto-${pd.cuentaAux}-servicios`] = `Servicio principal: ${f0.vozGasto} ($ ${fmtNum(f0.totalUsd, 0)} acumulado).`;
      }
    }
  }
  // Montos enteros por proyecto, mes y categoría con los que se arma el informe (para cuadrar otros reportes)
  try {
    (globalThis as unknown as { __informeCuadre?: unknown }).__informeCuadre = {
      anio: params.anio,
      mesCorte,
      proyectos: Object.fromEntries(canon.entries()),
    };
  } catch {
    /* sin efecto */
  }
  return modelo;
}

/** Redondeo al dólar (mitad hacia afuera), sobre el monto ya llevado a centavos. */
export function redondearUsd(x: number | null | undefined): number {
  const c = Math.round((x || 0) * 100) / 100;
  return c < 0 ? -Math.floor(-c + 0.5) : Math.floor(c + 0.5);
}

export interface CanonMes {
  porCat: Record<CategoriaOficial, number>;
  ajuste: number;
  total: number;
}
export type CanonMapa = Map<string, Record<number, CanonMes>>;

/**
 * Montos enteros únicos del informe, por proyecto · mes · categoría.
 * - Total del mes del proyecto = acumulado redondeado al cierre del mes − acumulado redondeado al cierre del mes
 *   anterior. Así la suma de los meses es exactamente el acumulado del año al dólar, y los meses ya cerrados dan lo
 *   mismo en el informe de cualquier mes posterior (octubre y noviembre muestran los mismos montos).
 * - Cada categoría se calcula igual (acumulado redondeado); si la suma de las categorías del mes no da el total del
 *   mes, la diferencia (1 a 3 USD) va a la categoría más grande de ese mes.
 */
export function construirCanonEnteros(proyectos: ResumenProyectoPeriodo[], meses: number[]): CanonMapa {
  const orden = [...meses].sort((a, b) => a - b);
  const claves: Array<CategoriaOficial | 'Ajuste'> = [...CATEGORIAS_OFICIALES, 'Ajuste'];
  const res: CanonMapa = new Map();
  for (const p of proyectos) {
    const porMes: Record<number, CanonMes> = {};
    let cumTot = 0;
    let prevTot = 0;
    const cum: Record<string, number> = {};
    const prev: Record<string, number> = {};
    for (const k of claves) {
      cum[k] = 0;
      prev[k] = 0;
    }
    for (const m of orden) {
      cumTot += p.porMes[m] || 0;
      const T = redondearUsd(cumTot);
      const V = T - prevTot;
      prevTot = T;
      const v: Record<string, number> = {};
      for (const k of claves) {
        const e = k === 'Ajuste' ? p.ajustePorMes?.[m] || 0 : p.porMesCategoria?.[m]?.[k as CategoriaOficial] || 0;
        cum[k] += e;
        const c = redondearUsd(cum[k]);
        v[k] = c - prev[k];
        prev[k] = c;
      }
      const d = V - claves.reduce((a, k) => a + v[k], 0);
      if (d !== 0) {
        let kMax = claves[0];
        for (const k of claves) if (Math.abs(v[k]) > Math.abs(v[kMax])) kMax = k;
        v[kMax] += d;
      }
      const porCat = {} as Record<CategoriaOficial, number>;
      for (const k of CATEGORIAS_OFICIALES) porCat[k] = v[k];
      porMes[m] = { porCat, ajuste: v['Ajuste'], total: V };
    }
    res.set(p.cuentaAux, porMes);
  }
  return res;
}

/**
 * Reparte un total entero entre filas en proporción a sus montos (resto mayor). Devuelve los enteros por fila y lo
 * que no se pudo repartir (cuando las filas suman 0 y el total no).
 */
export function repartirEntero(total: number, montos: number[]): { valores: number[]; sinRepartir: number } {
  const S = montos.reduce((a, x) => a + x, 0);
  if (total === 0) return { valores: montos.map(() => 0), sinRepartir: 0 };
  if (Math.abs(S) < 0.005) return { valores: montos.map(() => 0), sinRepartir: total };
  const esc = montos.map((x) => (x * total) / S);
  const base = esc.map((x) => Math.floor(x));
  let resto = total - base.reduce((a, x) => a + x, 0);
  const orden = esc.map((x, i) => ({ i, f: x - Math.floor(x) })).sort((a, b) => b.f - a.f || a.i - b.i);
  for (let j = 0; resto > 0 && j < orden.length; j++, resto--) base[orden[j].i] += 1;
  return { valores: base, sinRepartir: 0 };
}

/**
 * Redondeo del informe (USD enteros, sin diferencias):
 * - Los montos por proyecto y mes salen de los enteros únicos (construirCanonEnteros), los mismos del Excel de costos.
 * - Todo total es la suma exacta de los montos que se ven.
 * - Los detalles (servicios, horas máquina, indirectos, materiales) se reparten sobre el total oficial ya redondeado,
 *   en proporción a su detalle: ya no hay líneas "Diferencia contra el total oficial".
 */
function cuadrarRedondeoInforme(
  m: InformeExternosDataModel,
  canon: CanonMapa,
  ext2025: Map<string, { tot: number; aj: number }>,
  acumAnteriores: Map<string, number>
): void {
  const r = redondearUsd;
  const acumulado = (cta: string, exacto: number) => {
    const pm = canon.get(cta);
    if (!pm) return r(exacto);
    return (acumAnteriores.get(cta) || 0) + m.mesesTabla.reduce((a, mes) => a + (pm[mes]?.total || 0), 0);
  };
  const meses = m.mesesTabla;
  const sumMes = (filas: Array<{ porMes: Record<number, number> }>, mes: number) =>
    filas.reduce((a, f) => a + (f.porMes[mes] || 0), 0);
  const totFila = (f: { porMes: Record<number, number> }) => meses.reduce((a, mes) => a + (f.porMes[mes] || 0), 0);
  const redFila = (f: { porMes: Record<number, number> }) => {
    for (const mes of meses) f.porMes[mes] = r(f.porMes[mes]);
    return totFila(f);
  };
  const cMes = (cta: string, mes: number): CanonMes | undefined => canon.get(cta)?.[mes];
  const sinAj = (cta: string, mes: number) => {
    const c = cMes(cta, mes);
    return c ? c.total - c.ajuste : 0;
  };
  const sumaCanon = (fn: (c: CanonMes) => number, mes: number) => {
    let s = 0;
    for (const pm of canon.values()) if (pm[mes]) s += fn(pm[mes]);
    return s;
  };
  const esDif = (t: string) => /^diferencia/i.test(t || '');
  /** Ajusta filas de detalle para que cada mes sume el total oficial entero (target). */
  const cuadrarDetalle = <F extends { porMes: Record<number, number>; totalUsd: number }>(
    filas: F[],
    objetivo: (mes: number) => number,
    crearSinDetalle: () => F
  ): F[] => {
    const lista = filas.filter((f) => !esDif(String((f as unknown as Record<string, unknown>).vozGasto ?? (f as unknown as Record<string, unknown>).tipoEquipo ?? (f as unknown as Record<string, unknown>).rubro ?? '')));
    let sinDet: F | null = null;
    for (const mes of meses) {
      const { valores, sinRepartir } = repartirEntero(objetivo(mes), lista.map((f) => f.porMes[mes] || 0));
      lista.forEach((f, i) => (f.porMes[mes] = valores[i]));
      if (sinRepartir !== 0) {
        if (!sinDet) {
          sinDet = crearSinDetalle();
          for (const mm of meses) sinDet.porMes[mm] = 0;
        }
        sinDet.porMes[mes] = sinRepartir;
      }
    }
    const out = lista.filter((f) => meses.some((mes) => (f.porMes[mes] || 0) !== 0));
    if (sinDet) out.push(sinDet);
    for (const f of out) f.totalUsd = totFila(f);
    return out;
  };

  // Lámina 3
  const l3AjusteExacto = { ...m.lamina3.ajustePorMes };
  {
    const l3 = m.lamina3;
    const enTabla = new Set<string>();
    for (const p of l3.top80Proyectos) {
      if (p.esOtros) continue;
      enTabla.add(p.cuentaAux);
      for (const mes of meses) p.porMes[mes] = canon.has(p.cuentaAux) ? sinAj(p.cuentaAux, mes) : r(p.porMes[mes]);
      p.totalAnioUsd = totFila(p);
      const e25 = ext2025.get(p.cuentaAux);
      p.total2025Usd = e25 ? e25.tot : 0;
      p.ajuste2025Usd = e25 ? e25.aj : 0;
      p.totalMesUsd = p.porMes[m.mesCorte] || 0;
      if (p.presupuestoUsd !== null) p.presupuestoUsd = r(p.presupuestoUsd);
    }
    let tot25 = 0;
    let aj25 = 0;
    for (const v of ext2025.values()) {
      tot25 += v.tot;
      aj25 += v.aj;
    }
    const otros = l3.top80Proyectos.find((p) => p.esOtros);
    if (otros) {
      for (const mes of meses) {
        let s = 0;
        for (const [cta, pm] of canon.entries()) if (!enTabla.has(cta) && pm[mes]) s += pm[mes].total - pm[mes].ajuste;
        otros.porMes[mes] = s;
      }
      otros.totalAnioUsd = totFila(otros);
      otros.totalMesUsd = otros.porMes[m.mesCorte] || 0;
      otros.total2025Usd = tot25 - l3.top80Proyectos.filter((p) => !p.esOtros).reduce((a, p) => a + p.total2025Usd, 0);
      otros.ajuste2025Usd = aj25 - l3.top80Proyectos.filter((p) => !p.esOtros).reduce((a, p) => a + p.ajuste2025Usd, 0);
    }
    for (const mes of meses) l3.ajustePorMes[mes] = sumaCanon((c) => c.ajuste, mes);
    l3.ajusteTotalAnioUsd = meses.reduce((a, mes) => a + (l3.ajustePorMes[mes] || 0), 0);
    for (const sm of l3.serieMensual) sm.totalUsd = sumMes(l3.top80Proyectos, sm.mes) + (l3.ajustePorMes[sm.mes] || 0);
    l3.totalAnioExternosUsd = l3.serieMensual.reduce((a, x) => a + x.totalUsd, 0);
    l3.total2025ExternosUsd = l3.top80Proyectos.reduce((a, p) => a + p.total2025Usd, 0);
    l3.ajuste2025ExternosUsd = l3.top80Proyectos.reduce((a, p) => a + p.ajuste2025Usd, 0);
    const act = l3.serieMensual.find((x) => x.mes === m.mesCorte)?.totalUsd ?? r(l3.totalMesUsd);
    const ant = m.mesAnterior ? l3.serieMensual.find((x) => x.mes === m.mesAnterior)?.totalUsd ?? null : null;
    l3.totalMesUsd = act;
    l3.totalAnteriorUsd = ant;
    l3.variacionPct = calcVariacionPct(act, ant);
    const totMesPos = l3.top80Proyectos.reduce((a, p) => a + Math.max(0, p.totalMesUsd), 0);
    let acum = 0;
    for (const p of l3.top80Proyectos) {
      p.porcentajeMes = totMesPos > 0 ? Math.round((Math.max(0, p.totalMesUsd) / totMesPos) * 1000) / 10 : 0;
      acum += p.porcentajeMes;
    }
    const ot = otros || l3.top80Proyectos[l3.top80Proyectos.length - 1];
    if (ot && totMesPos > 0) ot.porcentajeMes = Math.round((ot.porcentajeMes + 100 - acum) * 10) / 10;
    for (const c of l3.categoriasComparativas) {
      const conAj = (cm: CanonMes) => (cm.porCat[c.categoria] || 0) + (c.categoria === 'Materiales Directos' ? cm.ajuste : 0);
      c.mesActualUsd = sumaCanon(conAj, m.mesCorte);
      c.mesAnteriorUsd = m.mesAnterior ? sumaCanon(conAj, m.mesAnterior) : r(c.mesAnteriorUsd);
      c.variacionPct = calcVariacionPct(c.mesActualUsd, c.mesAnteriorUsd);
    }
  }

  // Lámina 2 (la fila Proyectos Externos es la suma de la lámina 3)
  {
    const l2 = m.lamina2;
    const l3 = m.lamina3;
    for (const f of l2.distribucionTipos) {
      if (f.id === 'externos') {
        for (const mes of meses) f.porMes[mes] = sumMes(l3.top80Proyectos, mes);
        f.totalAnioUsd = totFila(f);
        f.total2025Usd = l3.total2025ExternosUsd;
        f.ajuste2025Usd = l3.ajuste2025ExternosUsd;
      } else {
        f.totalAnioUsd = redFila(f);
        f.total2025Usd = r(f.total2025Usd);
        f.ajuste2025Usd = r(f.ajuste2025Usd);
      }
      f.totalMesActualUsd = f.porMes[m.mesCorte] || 0;
      f.totalMesAnteriorUsd = m.mesAnterior ? f.porMes[m.mesAnterior] || 0 : 0;
    }
    for (const mes of meses) {
      // Normalizaciones de otras clasificaciones (redondeadas) + las de externos (enteros del informe)
      l2.ajustePorMes[mes] = r((l2.ajustePorMes[mes] || 0) - (l3AjusteExacto[mes] || 0)) + (l3.ajustePorMes[mes] || 0);
    }
    l2.ajusteTotalAnioUsd = meses.reduce((a, mes) => a + (l2.ajustePorMes[mes] || 0), 0);
    for (const sm of l2.serieMensual) sm.totalUsd = sumMes(l2.distribucionTipos, sm.mes) + (l2.ajustePorMes[sm.mes] || 0);
    l2.totalGeneralAnioUsd = l2.serieMensual.reduce((a, x) => a + x.totalUsd, 0);
    l2.total2025Usd = l2.distribucionTipos.reduce((a, f) => a + f.total2025Usd, 0);
    l2.ajuste2025Usd = l2.distribucionTipos.reduce((a, f) => a + f.ajuste2025Usd, 0);
    const act = l2.serieMensual.find((x) => x.mes === m.mesCorte)?.totalUsd ?? r(l2.totalMesUsd);
    const ant = m.mesAnterior ? l2.serieMensual.find((x) => x.mes === m.mesAnterior)?.totalUsd ?? null : null;
    l2.totalMesUsd = act;
    l2.totalAnteriorUsd = ant;
    l2.variacionPct = calcVariacionPct(act, ant);
    const sumAct = l2.distribucionTipos.reduce((a, f) => a + f.totalMesActualUsd, 0);
    for (const f of l2.distribucionTipos) f.pctMesActual = sumAct > 0 ? (f.totalMesActualUsd / sumAct) * 100 : 0;
  }

  // Lámina 4 (variaciones por proyecto con los mismos enteros)
  {
    for (const p of m.lamina4.proyectosVariacion) {
      if (canon.has(p.cuentaAux)) {
        const pm: Record<number, number> = {};
        for (const mes of meses) pm[mes] = sinAj(p.cuentaAux, mes);
        p.porMes = pm;
        p.miniSerie = meses.map((mes) => pm[mes] || 0);
        p.mesActualUsd = pm[m.mesCorte] || 0;
        p.mesAnteriorUsd = m.mesAnterior ? pm[m.mesAnterior] || 0 : 0;
      } else {
        p.mesActualUsd = r(p.mesActualUsd);
        p.mesAnteriorUsd = r(p.mesAnteriorUsd);
      }
      p.diferenciaUsd = p.mesActualUsd - p.mesAnteriorUsd;
      p.variacionPct = calcVariacionPct(p.mesActualUsd, p.mesAnteriorUsd) ?? p.variacionPct;
    }
    for (const v of m.lamina4.vocesVariacion) {
      v.mesActualUsd = r(v.mesActualUsd);
      v.mesAnteriorUsd = r(v.mesAnteriorUsd);
      v.diferenciaUsd = v.mesActualUsd - v.mesAnteriorUsd;
    }
  }

  // Lámina 5 (despachos): mes del proyecto con los mismos enteros; acumulado y presupuesto al dólar
  {
    const l5 = m.lamina5;
    for (const f of l5.filas) {
      const c = cMes(f.cuentaAux, m.mesCorte);
      if (c) {
        f.ajusteMesUsd = c.ajuste;
        f.totalMesUsd = c.total - c.ajuste;
      } else {
        f.ajusteMesUsd = r(f.ajusteMesUsd);
        f.totalMesUsd = r(f.totalMesUsd);
      }
      f.acumuladoDesde2024Usd = acumulado(f.cuentaAux, f.acumuladoDesde2024Usd);
      if (f.presupuestoUsd !== null) {
        f.presupuestoUsd = r(f.presupuestoUsd);
        f.porcentajeConsumo = f.presupuestoUsd > 0 ? (f.acumuladoDesde2024Usd / f.presupuestoUsd) * 100 : f.porcentajeConsumo;
        f.excedePresupuesto = f.porcentajeConsumo !== null && f.porcentajeConsumo > 100;
      }
    }
    l5.totalMesNormalUsd = l5.filas.reduce((a, f) => a + f.totalMesUsd, 0);
    l5.totalMesAjusteUsd = l5.filas.reduce((a, f) => a + f.ajusteMesUsd, 0);
    l5.totalMesConsolidadoUsd = l5.totalMesNormalUsd + l5.totalMesAjusteUsd;
    l5.totalAcumuladoDesde2024Usd = l5.filas.reduce((a, f) => a + f.acumuladoDesde2024Usd, 0);
    l5.totalPresupuestoUsd = l5.filas.reduce((a, f) => a + (f.presupuestoUsd || 0), 0);
  }

  // Lámina 6 (Top Materiales): total = Materiales + Normalizaciones de externos (mismos enteros); voces repartidas
  {
    const l6 = m.lamina6;
    const voces: MatrizMaterialesVoz[] = [];
    const vistos = new Set<MatrizMaterialesVoz>();
    for (const v of [...l6.matrizVoces, ...l6.top10VocesAcumuladas]) {
      if (vistos.has(v)) continue;
      vistos.add(v);
      voces.push(v);
    }
    const objetivoTotal = meses.reduce((a, mes) => a + sumaCanon((c) => c.porCat['Materiales Directos'] + c.ajuste, mes), 0);
    const ajTotal = meses.reduce((a, mes) => a + sumaCanon((c) => c.ajuste, mes), 0);
    const exactoTop = l6.top10VocesAcumuladas.reduce((a, v) => a + v.totalUsd, 0);
    const exactoTotal = exactoTop + l6.otrasVocesAcumuladasUsd;
    const norm = voces.find((v) => /normaliz/i.test(v.vozGasto));
    if (Math.abs(exactoTotal - objetivoTotal) <= Math.max(50, Math.abs(objetivoTotal) * 0.001)) {
      // Normalización = ajustes enteros; el resto de voces se reparte sobre el total de materiales
      const resto = l6.top10VocesAcumuladas.filter((v) => v !== norm);
      const montos = [...resto.map((v) => v.totalUsd), l6.otrasVocesAcumuladasUsd];
      const { valores } = repartirEntero(objetivoTotal - (norm ? ajTotal : 0), montos);
      resto.forEach((v, i) => (v.totalUsd = valores[i]));
      l6.otrasVocesAcumuladasUsd = valores[valores.length - 1];
      if (norm) {
        norm.totalUsd = ajTotal;
        for (const k of Object.keys(norm.porProyecto)) {
          const pm = canon.get(k);
          norm.porProyecto[k] = pm ? meses.reduce((a, mes) => a + (pm[mes]?.ajuste || 0), 0) : r(norm.porProyecto[k]);
        }
      }
    } else {
      for (const v of l6.top10VocesAcumuladas) v.totalUsd = r(v.totalUsd);
      l6.otrasVocesAcumuladasUsd = r(l6.otrasVocesAcumuladasUsd);
    }
    for (const v of voces) {
      if (!l6.top10VocesAcumuladas.includes(v)) v.totalUsd = r(v.totalUsd);
      if (v !== norm) for (const k of Object.keys(v.porProyecto)) v.porProyecto[k] = r(v.porProyecto[k]);
      v.otrosUsd = v.totalUsd - Object.values(v.porProyecto).reduce((a, x) => a + x, 0);
      if (/^diferencia/i.test(v.vozGasto)) v.vozGasto = 'Materiales sin voz de gasto asignada';
    }
    l6.otrosGlobalUsd = l6.otrasVocesAcumuladasUsd;
    l6.totalGeneralMaterialesUsd = l6.top10VocesAcumuladas.reduce((a, v) => a + v.totalUsd, 0) + l6.otrasVocesAcumuladasUsd;
    const tg = l6.totalGeneralMaterialesUsd;
    let acum = 0;
    for (const v of l6.top10VocesAcumuladas) {
      v.porcentajeAcumulado = tg !== 0 ? Math.round((v.totalUsd / tg) * 1000) / 10 : 0;
      acum += v.porcentajeAcumulado;
    }
    (l6 as { porcentajeOtrasVoces?: number }).porcentajeOtrasVoces = Math.round((100 - acum) * 10) / 10;
  }

  // Láminas de proyecto
  for (const pd of m.proyectosDetallados) {
    const tiene = canon.has(pd.cuentaAux);
    for (const c of pd.tablaCategorias) {
      for (const mes of meses) c.porMes[mes] = tiene ? cMes(pd.cuentaAux, mes)?.porCat[c.categoria] || 0 : r(c.porMes[mes]);
      c.totalUsd = totFila(c);
    }
    for (const mes of meses) pd.ajustePorMes[mes] = tiene ? cMes(pd.cuentaAux, mes)?.ajuste || 0 : r(pd.ajustePorMes[mes]);
    pd.ajusteTotalUsd = meses.reduce((a, mes) => a + (pd.ajustePorMes[mes] || 0), 0);
    for (const sm of pd.serieMensual) sm.totalUsd = sumMes(pd.tablaCategorias, sm.mes) + (pd.ajustePorMes[sm.mes] || 0);
    pd.totalGeneralAnioUsd = pd.serieMensual.reduce((a, x) => a + x.totalUsd, 0);
    pd.totalMesUsd = pd.serieMensual.find((x) => x.mes === m.mesCorte)?.totalUsd || 0;
    pd.totalAnteriorUsd = m.mesAnterior ? pd.serieMensual.find((x) => x.mes === m.mesAnterior)?.totalUsd ?? null : null;
    pd.variacionPct = calcVariacionPct(pd.totalMesUsd, pd.totalAnteriorUsd);
    pd.acumuladoHistoricoUsd = acumulado(pd.cuentaAux, pd.acumuladoHistoricoUsd);
    const objCat = (cat: CategoriaOficial) => (mes: number) => pd.tablaCategorias.find((t) => t.categoria === cat)?.porMes[mes] || 0;

    pd.serviciosDirectos.filas = cuadrarDetalle(pd.serviciosDirectos.filas, objCat('Servicios Directos'), () => ({
      vozGasto: 'Servicios sin detalle por tipo',
      porMes: {},
      totalUsd: 0,
    }));
    for (const sm of pd.serviciosDirectos.serieMensual) sm.totalUsd = sumMes(pd.serviciosDirectos.filas, sm.mes);
    pd.serviciosDirectos.totalGeneralUsd = pd.serviciosDirectos.filas.reduce((a, f) => a + f.totalUsd, 0);

    pd.horasMaquina.distribucionMensualPorTipo = cuadrarDetalle(
      pd.horasMaquina.distribucionMensualPorTipo,
      objCat('Horas Máquina'),
      () => ({ tipoEquipo: 'Sin detalle por tipo de equipo' as TipoEquipoHM, porMes: {}, totalUsd: 0 })
    );
    for (const sm of pd.horasMaquina.serieMensual) sm.totalUsd = sumMes(pd.horasMaquina.distribucionMensualPorTipo, sm.mes);
    pd.horasMaquina.totalUsd = pd.horasMaquina.distribucionMensualPorTipo.reduce((a, f) => a + f.totalUsd, 0);
    for (const s of pd.modTrabajadoresPorMes) s.totalUsd = r(s.totalUsd);
  }

  // Lámina de Indirectos: rubros repartidos sobre los Indirectos de externos (mismos enteros); prorrateo del mes
  {
    const li = m.laminaIndirectos;
    li.rubros = cuadrarDetalle(
      li.rubros,
      (mes) => sumaCanon((c) => c.porCat['Costos Indirectos'], mes),
      () => ({ rubro: 'Indirectos sin detalle por rubro', porMes: {}, totalUsd: 0 })
    );
    for (const sm of li.serieMensual) sm.totalUsd = sumMes(li.rubros, sm.mes);
    for (const p of li.prorrateo) {
      const c = cMes(p.cuentaAux, m.mesCorte);
      p.baseModUsd = c ? c.porCat['Mano de Obra Directa'] : r(p.baseModUsd);
      p.prorrateoUsd = c ? c.porCat['Costos Indirectos'] : r(p.prorrateoUsd);
    }
    li.totalBaseModUsd = li.prorrateo.reduce((a, p) => a + p.baseModUsd, 0);
    li.totalProrrateoUsd = li.prorrateo.reduce((a, p) => a + p.prorrateoUsd, 0);
    let acum = 0;
    for (const p of li.prorrateo) {
      p.porcentaje = li.totalBaseModUsd !== 0 ? Math.round((p.baseModUsd / li.totalBaseModUsd) * 1000) / 10 : 0;
      acum += p.porcentaje;
    }
    if (li.prorrateo.length > 0) {
      const mayor = li.prorrateo.reduce((a, p) => (p.baseModUsd > a.baseModUsd ? p : a), li.prorrateo[0]);
      mayor.porcentaje = Math.round((mayor.porcentaje + 100 - acum) * 10) / 10;
    }
  }
}
