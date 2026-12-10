/**
 * SIGMA · Servicio de Costos Indirectos — Solo lectura (Etapa 5C · CONTEXTO §7.6 · D4 · D11 · D18 · D23)
 *
 * Fuentes de datos (sin crear tablas nuevas ni modificar costosCentralService.ts):
 * - 2024 a junio 2026 (Cerrado · Master congelado D11/D23):
 *   Lee `sigma_oficial_items` (carga activa, categoria = 'Costos Indirectos').
 *   El % de prorrateo se calcula directamente con los montos del Master
 *   (`monto de la cuenta / total del período`), sin recalcular nada.
 *   La columna Base muestra "Según Master".
 * - Desde julio 2026 (Preliminar · Drive + MOD pagada D18/D23):
 *   Lee `sigma_preliminar_items` (categoria = 'Costos Indirectos', ya prorrateados
 *   por la Etapa 2B sobre la MOD pagada del mes) y `sigma_preliminar_mod` (solo lectura,
 *   para mostrar la columna Base = MOD pagada del período).
 *   Meses sin registros en `sigma_preliminar_items` (ej. nov–dic 2026) quedan marcados
 *   con `sinDatos = true` ("Pendiente de carga", nunca 0).
 *
 * Reglas:
 * - Cero cifras escritas en código (D17).
 * - Conciliación mes a mes contra `getCostos()` de `costosCentralService.ts` (solo lectura),
 *   reportando cualquier diferencia sin corregirla en silencio (§1.9).
 */

import { supabase } from '../lib/supabaseClient';
import {
  ClasificacionFiltro,
  EstadoCierreMes,
  FiltrosGlobalesState,
  MESES_SIGMA,
  NOMBRES_CORTOS_CUENTAS,
  getEstadoCierreMes,
} from '../context/FiltrosGlobalesContext';
import {
  ParametrosCostos,
  filtrosGlobalesAParametros,
  formatearEtiquetaPeriodo,
  getCostos,
  resolverMesesPeriodo,
} from './costosCentralService';

export type AlcanceIndirectos = 'global' | 'externos';

export interface ParametrosCostosIndirectos {
  anio: number;
  tipoPeriodo: 'mes' | 'acumulado' | 'personalizado';
  mes: number;
  mesDesde: number;
  mesHasta: number;
  alcance: AlcanceIndirectos;
  proyectos?: string[];
}

export interface RubroEnProyecto {
  rubro: string;
  montoUsd: number;
  porcentaje: number;
}

export interface FilaProrrateoIndirecto {
  cuentaAux: string;
  proyectoNombre: string;
  proyectoNombreCorto: string;
  clasificacion: string;
  /** Monto de la base (MOD pagada en jul+), o null cuando rige "Según Master" o falta dato */
  baseUsd: number | null;
  /** Etiqueta explicativa de la columna Base */
  baseTipo: 'master' | 'mod_pagada' | 'mixto' | 'sin_datos';
  baseTexto: string;
  /** % de prorrateo sobre el total del período (0..100) */
  porcentajeProrrateo: number;
  /** Monto prorrateado normal + ajuste de conciliación */
  montoProrrateadoUsd: number;
  /** Normalización aparte (D13) si existiera */
  ajusteUsd: number;
  totalConAjusteUsd: number;
  /** Desglose mensual (1..12) del año */
  porMes: Record<number, number>;
  /** Desglose por rubro dentro del período */
  rubrosDetalle: RubroEnProyecto[];
}

export interface ProyectoEnRubro {
  cuentaAux: string;
  proyectoNombre: string;
  proyectoNombreCorto: string;
  clasificacion: string;
  montoUsd: number;
  porcentajeDelRubro: number;
  porMes: Record<number, number>;
}

export interface FilaRubroIndirecto {
  rubro: string;
  esConsolidadoMaster: boolean;
  porMes: Record<number, number>;
  totalPeriodoUsd: number;
  totalAnioUsd: number;
  porcentajePeriodo: number;
  porProyecto: ProyectoEnRubro[];
}

export interface PuntoEvolutivoIndirecto {
  anio: number;
  mes: number;
  mesCorto: string;
  mesNombre: string;
  estadoCierre: EstadoCierreMes;
  sinDatos: boolean;
  etiquetaEstado: string;
  totalUsd: number;
  ajusteUsd: number;
  totalConAjusteUsd: number;
  cuentasCount: number;
  enPeriodoSeleccionado: boolean;
}

export interface ConciliacionIndirectosMes {
  mes: number;
  mesNombre: string;
  estadoCierre: EstadoCierreMes;
  sinDatosVista: boolean;
  sinDatosCentral: boolean;
  totalVistaUsd: number;
  totalCentralUsd: number;
  diferenciaUsd: number;
  cuadra: boolean;
  nota: string;
}

export interface ProyectoOpcionIndirectos {
  cuentaAux: string;
  nombre: string;
  nombreCorto: string;
  clasificacion: string;
}

export interface ResultadoCostosIndirectos {
  anio: number;
  mesesConsultados: number[];
  periodoLabel: string;
  alcance: AlcanceIndirectos;
  clasificacionConsultada: ClasificacionFiltro;
  estadoCierre: EstadoCierreMes | 'mixto';
  etiquetaEstado: string;
  sinDatos: boolean;
  requiereSesionSupabase: boolean;
  mensajeEstado: string | null;
  advertencias: string[];
  tieneMesesCerrados: boolean;
  tieneMesesPreliminares: boolean;
  tieneDesgloseRubros: boolean;
  /** Nota sobre proyectos internos (hoy 100 % del prorrateo recae en Externos) */
  soloProyectosExternosEnDatos: boolean;

  // KPIs
  totalPeriodoUsd: number;
  ajusteNormalizacionUsd: number;
  totalConAjusteUsd: number;
  totalAnteriorUsd: number | null;
  variacionPct: number | null;
  acumuladoAnioUsd: number;
  cuentasActivasCount: number;
  rubrosActivosCount: number;
  sumaPorcentajesProrrateo: number;
  diferenciaCuadreProrrateoUsd: number;

  // Vistas
  prorrateoPorCuenta: FilaProrrateoIndirecto[];
  serieMensual: PuntoEvolutivoIndirecto[];
  porRubro: FilaRubroIndirecto[];
  conciliacionMensual: ConciliacionIndirectosMes[];
  proyectosDisponibles: ProyectoOpcionIndirectos[];
}

// ============================================================================
// Tipos internos y cachés de solo lectura
// ============================================================================

interface RawOficialItemInd {
  id: number | string;
  anio: number;
  mes: number;
  clasificacion: string | null;
  categoria: string | null;
  voz_gasto: string | null;
  cuenta_aux: string | null;
  descripcion: string | null;
  total_usd: number | string | null;
  tipo_linea: string | null;
  cuenta_descripcion: string | null;
}

interface RawPreliminarItemInd {
  id: number | string;
  anio: number;
  mes: number;
  clasificacion: string | null;
  categoria: string | null;
  voz_gasto: string | null;
  cuenta_aux: string | null;
  descripcion: string | null;
  total_usd: number | string | null;
  es_ajuste: boolean | null;
  tipo_linea: string | null;
  fuente: string | null;
}

interface RawPreliminarModRow {
  id: number | string;
  anio: number;
  mes: number;
  clasificacion: string | null;
  cuenta_aux: string | null;
  total_usd: number | string | null;
}

interface RegistroIndirectoUnificado {
  anio: number;
  mes: number;
  clasificacion: string;
  cuentaAux: string;
  proyectoDescripcion: string | null;
  rubro: string;
  esConsolidadoMaster: boolean;
  totalUsd: number;
  esAjusteNormalizacion: boolean;
  origen: 'Master Oficial' | 'Preliminar Drive';
}

const PAGE_SIZE = 1000;
const CACHE_TTL_MS = 5 * 60 * 1000;

let cacheCargaActivaId: { id: string | null; ts: number } | null = null;
const cacheOficialPorAnio = new Map<number, { rows: RawOficialItemInd[]; ts: number }>();
const cachePreliminarPorAnio = new Map<number, { rows: RawPreliminarItemInd[]; ts: number }>();
const cachePreliminarModPorAnio = new Map<number, { rows: RawPreliminarModRow[]; ts: number }>();
let cacheNombresCuentas: { map: Map<string, { nombre: string; nombreCorto: string }>; ts: number } | null = null;

export function limpiarCacheCostosIndirectos(): void {
  cacheCargaActivaId = null;
  cacheOficialPorAnio.clear();
  cachePreliminarPorAnio.clear();
  cachePreliminarModPorAnio.clear();
  cacheNombresCuentas = null;
}

function round2(n: number): number {
  return Math.round((Number(n) || 0) * 100) / 100;
}

function toNum(v: unknown): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

function normCuenta(c: unknown): string {
  return String(c || '').trim().toUpperCase();
}

function normClasificacion(c: unknown): string {
  const raw = String(c || '').trim();
  if (!raw) return 'Externo';
  return raw;
}

function esExterno(clasificacion: string): boolean {
  const low = clasificacion.toLowerCase();
  return low === 'externo' || low.startsWith('extern');
}

function clienteSupabase() {
  if (!supabase) throw new Error('Supabase no está configurado en este entorno.');
  return supabase;
}

async function tieneSesionSupabase(): Promise<boolean> {
  try {
    const { data } = await clienteSupabase().auth.getSession();
    return Boolean(data?.session?.access_token);
  } catch {
    return false;
  }
}

async function fetchCargaActivaId(): Promise<string | null> {
  if (cacheCargaActivaId && Date.now() - cacheCargaActivaId.ts < CACHE_TTL_MS) {
    return cacheCargaActivaId.id;
  }
  const { data, error } = await clienteSupabase()
    .from('sigma_oficial_cargas')
    .select('id')
    .eq('estado', 'activa')
    .order('cargado_en', { ascending: false })
    .limit(1);

  if (error) {
    throw new Error(`No se pudo consultar sigma_oficial_cargas: ${error.message}`);
  }
  const id = data && data.length > 0 ? String(data[0].id) : null;
  cacheCargaActivaId = { id, ts: Date.now() };
  return id;
}

async function fetchNombresCuentas(): Promise<Map<string, { nombre: string; nombreCorto: string }>> {
  if (cacheNombresCuentas && Date.now() - cacheNombresCuentas.ts < CACHE_TTL_MS) {
    return cacheNombresCuentas.map;
  }
  const map = new Map<string, { nombre: string; nombreCorto: string }>();

  try {
    const { data, error } = await clienteSupabase()
      .from('sigma_cuentas_nombres_cortos')
      .select('cuenta_aux, nombre_oficial, nombre_corto');

    if (!error && Array.isArray(data)) {
      for (const row of data) {
        const cta = normCuenta((row as any).cuenta_aux);
        if (!cta) continue;
        const nombreCorto = String((row as any).nombre_corto || '').trim();
        const nombreOficial = String((row as any).nombre_oficial || '').trim();
        map.set(cta, {
          nombre: nombreOficial || nombreCorto || cta,
          nombreCorto: nombreCorto || NOMBRES_CORTOS_CUENTAS[cta] || nombreOficial || cta,
        });
      }
    }
  } catch {
    // Tabla opcional; si falla seguimos con NOMBRES_CORTOS_CUENTAS y cuenta_descripcion
  }

  for (const [cta, corto] of Object.entries(NOMBRES_CORTOS_CUENTAS)) {
    const prev = map.get(cta);
    if (!prev) {
      map.set(cta, { nombre: corto, nombreCorto: corto });
    } else if (!prev.nombreCorto || prev.nombreCorto === cta) {
      map.set(cta, { nombre: prev.nombre, nombreCorto: corto });
    }
  }

  cacheNombresCuentas = { map, ts: Date.now() };
  return map;
}

async function fetchOficialIndirectosAnio(anio: number): Promise<RawOficialItemInd[]> {
  const cached = cacheOficialPorAnio.get(anio);
  if (cached && Date.now() - cached.ts < CACHE_TTL_MS) {
    return cached.rows;
  }

  const cargaId = await fetchCargaActivaId();
  if (!cargaId) return [];

  const all: RawOficialItemInd[] = [];
  let from = 0;
  while (true) {
    let q = clienteSupabase()
      .from('sigma_oficial_items')
      .select('id,anio,mes,clasificacion,categoria,voz_gasto,cuenta_aux,descripcion,total_usd,tipo_linea,cuenta_descripcion')
      .eq('carga_id', cargaId)
      .eq('anio', anio)
      .eq('categoria', 'Costos Indirectos')
      .order('id', { ascending: true })
      .range(from, from + PAGE_SIZE - 1);

    if (anio === 2026) {
      q = q.lte('mes', 6);
    }

    const { data, error } = await q;
    if (error) {
      throw new Error(`No se pudo leer sigma_oficial_items (${anio}): ${error.message}`);
    }
    const batch = (data || []) as RawOficialItemInd[];
    all.push(...batch);
    if (batch.length < PAGE_SIZE) break;
    from += PAGE_SIZE;
  }

  cacheOficialPorAnio.set(anio, { rows: all, ts: Date.now() });
  return all;
}

async function fetchPreliminarIndirectosAnio(anio: number): Promise<RawPreliminarItemInd[]> {
  if (anio < 2026) return [];
  const cached = cachePreliminarPorAnio.get(anio);
  if (cached && Date.now() - cached.ts < CACHE_TTL_MS) {
    return cached.rows;
  }

  const all: RawPreliminarItemInd[] = [];
  let from = 0;
  while (true) {
    let q = clienteSupabase()
      .from('sigma_preliminar_items')
      .select('id,anio,mes,clasificacion,categoria,voz_gasto,cuenta_aux,descripcion,total_usd,es_ajuste,tipo_linea,fuente')
      .eq('anio', anio)
      .eq('categoria', 'Costos Indirectos')
      .order('id', { ascending: true })
      .range(from, from + PAGE_SIZE - 1);

    if (anio === 2026) {
      q = q.gte('mes', 7);
    }

    const { data, error } = await q;
    if (error) {
      throw new Error(`No se pudo leer sigma_preliminar_items (${anio}): ${error.message}`);
    }
    const batch = (data || []) as RawPreliminarItemInd[];
    all.push(...batch);
    if (batch.length < PAGE_SIZE) break;
    from += PAGE_SIZE;
  }

  cachePreliminarPorAnio.set(anio, { rows: all, ts: Date.now() });
  return all;
}

async function fetchPreliminarModAnio(anio: number): Promise<RawPreliminarModRow[]> {
  if (anio < 2026) return [];
  const cached = cachePreliminarModPorAnio.get(anio);
  if (cached && Date.now() - cached.ts < CACHE_TTL_MS) {
    return cached.rows;
  }

  const all: RawPreliminarModRow[] = [];
  let from = 0;
  while (true) {
    let q = clienteSupabase()
      .from('sigma_preliminar_mod')
      .select('id,anio,mes,clasificacion,cuenta_aux,total_usd')
      .eq('anio', anio)
      .order('id', { ascending: true })
      .range(from, from + PAGE_SIZE - 1);

    if (anio === 2026) {
      q = q.gte('mes', 7);
    }

    const { data, error } = await q;
    if (error) {
      throw new Error(`No se pudo leer sigma_preliminar_mod (${anio}): ${error.message}`);
    }
    const batch = (data || []) as RawPreliminarModRow[];
    all.push(...batch);
    if (batch.length < PAGE_SIZE) break;
    from += PAGE_SIZE;
  }

  cachePreliminarModPorAnio.set(anio, { rows: all, ts: Date.now() });
  return all;
}

function resolverNombreCuenta(
  cuentaAux: string,
  nombresMap: Map<string, { nombre: string; nombreCorto: string }>,
  descripcionFallback?: string | null
): { nombre: string; nombreCorto: string } {
  const fromMap = nombresMap.get(cuentaAux);
  if (fromMap) {
    return {
      nombre: fromMap.nombre || descripcionFallback || cuentaAux,
      nombreCorto: fromMap.nombreCorto || NOMBRES_CORTOS_CUENTAS[cuentaAux] || fromMap.nombre || cuentaAux,
    };
  }
  const desc = String(descripcionFallback || '').trim();
  const corto = NOMBRES_CORTOS_CUENTAS[cuentaAux] || desc || cuentaAux;
  return {
    nombre: desc || corto || cuentaAux,
    nombreCorto: corto,
  };
}

function estadoCierreDelPeriodo(anio: number, meses: number[]): {
  estadoCierre: EstadoCierreMes | 'mixto';
  etiquetaEstado: string;
  tieneCerrados: boolean;
  tienePreliminares: boolean;
} {
  let tieneCerrados = false;
  let tienePreliminares = false;
  for (const m of meses) {
    if (getEstadoCierreMes(anio, m) === 'cerrado') tieneCerrados = true;
    else tienePreliminares = true;
  }
  if (tieneCerrados && tienePreliminares) {
    return {
      estadoCierre: 'mixto',
      etiquetaEstado: 'Mixto (Cerrado + Preliminar)',
      tieneCerrados,
      tienePreliminares,
    };
  }
  if (tieneCerrados) {
    return {
      estadoCierre: 'cerrado',
      etiquetaEstado: 'Cerrado · Master Oficial',
      tieneCerrados,
      tienePreliminares,
    };
  }
  return {
    estadoCierre: 'preliminar',
    etiquetaEstado: 'Preliminar (uso interno)',
    tieneCerrados,
    tienePreliminares,
  };
}

// ============================================================================
// Función principal
// ============================================================================

export function filtrosGlobalesAParametrosIndirectos(
  filtros: FiltrosGlobalesState,
  alcance: AlcanceIndirectos
): ParametrosCostosIndirectos {
  const base = filtrosGlobalesAParametros(filtros);
  return {
    anio: base.anio,
    tipoPeriodo: base.tipoPeriodo,
    mes: base.mes,
    mesDesde: base.mesDesde,
    mesHasta: base.mesHasta,
    alcance,
    proyectos: base.proyectos,
  };
}

export async function getCostosIndirectos(
  params: ParametrosCostosIndirectos
): Promise<ResultadoCostosIndirectos> {
  const clasificacionConsultada: ClasificacionFiltro =
    params.alcance === 'externos' ? 'externos' : 'todas';
  // El servicio central recibe un objeto ParametrosCostos (no argumentos sueltos).
  const paramsPeriodo: ParametrosCostos = {
    anio: params.anio,
    tipoPeriodo: params.tipoPeriodo,
    mes: params.mes,
    mesDesde: params.mesDesde,
    mesHasta: params.mesHasta,
    clasificacion: clasificacionConsultada,
    proyectos: params.proyectos || [],
  };
  const mesesConsultados = resolverMesesPeriodo(paramsPeriodo);
  const periodoLabel = formatearEtiquetaPeriodo(paramsPeriodo, mesesConsultados);

  const estadoInfo = estadoCierreDelPeriodo(params.anio, mesesConsultados);
  const advertencias: string[] = [];

  const haySesion = await tieneSesionSupabase();
  if (!haySesion) {
    return {
      anio: params.anio,
      mesesConsultados,
      periodoLabel,
      alcance: params.alcance,
      clasificacionConsultada,
      estadoCierre: estadoInfo.estadoCierre,
      etiquetaEstado: estadoInfo.etiquetaEstado,
      sinDatos: true,
      requiereSesionSupabase: true,
      mensajeEstado:
        'Inicia sesión con Supabase Auth para consultar Costos Indirectos desde el Master Oficial y las fuentes preliminares de Drive.',
      advertencias: [],
      tieneMesesCerrados: estadoInfo.tieneCerrados,
      tieneMesesPreliminares: estadoInfo.tienePreliminares,
      tieneDesgloseRubros: false,
      soloProyectosExternosEnDatos: true,
      totalPeriodoUsd: 0,
      ajusteNormalizacionUsd: 0,
      totalConAjusteUsd: 0,
      totalAnteriorUsd: null,
      variacionPct: null,
      acumuladoAnioUsd: 0,
      cuentasActivasCount: 0,
      rubrosActivosCount: 0,
      sumaPorcentajesProrrateo: 0,
      diferenciaCuadreProrrateoUsd: 0,
      prorrateoPorCuenta: [],
      serieMensual: MESES_SIGMA.map((m) => ({
        anio: params.anio,
        mes: m.num,
        mesCorto: m.corto,
        mesNombre: m.nombre,
        estadoCierre: getEstadoCierreMes(params.anio, m.num),
        sinDatos: true,
        etiquetaEstado: 'Pendiente de carga',
        totalUsd: 0,
        ajusteUsd: 0,
        totalConAjusteUsd: 0,
        cuentasCount: 0,
        enPeriodoSeleccionado: mesesConsultados.includes(m.num),
      })),
      porRubro: [],
      conciliacionMensual: [],
      proyectosDisponibles: [],
    };
  }

  // 1. Cargar datos en paralelo (solo lectura)
  const [
    nombresMap,
    oficialRes,
    preliminarRes,
    modRes,
    centralAnioRes,
  ] = await Promise.all([
    fetchNombresCuentas(),
    fetchOficialIndirectosAnio(params.anio).catch((err) => {
      advertencias.push(err?.message || 'Error leyendo Master Oficial (sigma_oficial_items).');
      return [] as RawOficialItemInd[];
    }),
    fetchPreliminarIndirectosAnio(params.anio).catch((err) => {
      advertencias.push(err?.message || 'Error leyendo preliminar de Drive (sigma_preliminar_items).');
      return [] as RawPreliminarItemInd[];
    }),
    fetchPreliminarModAnio(params.anio).catch((err) => {
      advertencias.push(err?.message || 'Error leyendo base de MOD pagada (sigma_preliminar_mod).');
      return [] as RawPreliminarModRow[];
    }),
    getCostos({
      anio: params.anio,
      tipoPeriodo: 'personalizado',
      mes: 12,
      mesDesde: 1,
      mesHasta: 12,
      clasificacion: clasificacionConsultada,
      proyectos: params.proyectos || [],
    } as ParametrosCostos).catch((err) => {
      advertencias.push(`No se pudo conciliar contra el servicio central: ${err?.message || 'error'}`);
      return null;
    }),
  ]);

  // 2. Unificar registros del año completo (respetando Regla Fija D23)
  const registrosAnioRaw: RegistroIndirectoUnificado[] = [];
  const mesesConCargaPreliminar = new Set<number>();
  const mesesConCargaOficial = new Set<number>();

  for (const r of oficialRes) {
    const mes = Number(r.mes);
    if (!Number.isFinite(mes) || mes < 1 || mes > 12) continue;
    if (params.anio === 2026 && mes > 6) continue; // Regla fija
    mesesConCargaOficial.add(mes);
    const clasif = normClasificacion(r.clasificacion);
    const cta = normCuenta(r.cuenta_aux) || 'SIN-CUENTA';
    const voz = String(r.voz_gasto || '').trim();
    const rubro = voz && voz.toLowerCase() !== 'costos indirectos' ? voz : 'Costos Indirectos (Master Oficial)';
    const esConsolidadoMaster = !voz || voz.toLowerCase() === 'costos indirectos';
    const esAjusteNorm = String(r.tipo_linea || '').trim() === 'Ajuste';

    registrosAnioRaw.push({
      anio: params.anio,
      mes,
      clasificacion: clasif,
      cuentaAux: cta,
      proyectoDescripcion: r.cuenta_descripcion ? String(r.cuenta_descripcion).trim() : null,
      rubro,
      esConsolidadoMaster,
      totalUsd: toNum(r.total_usd),
      esAjusteNormalizacion: esAjusteNorm,
      origen: 'Master Oficial',
    });
  }

  for (const r of preliminarRes) {
    const mes = Number(r.mes);
    if (!Number.isFinite(mes) || mes < 1 || mes > 12) continue;
    if (params.anio === 2026 && mes <= 6) continue; // Regla fija
    mesesConCargaPreliminar.add(mes);
    const clasif = normClasificacion(r.clasificacion);
    const cta = normCuenta(r.cuenta_aux) || 'SIN-CUENTA';
    const voz = String(r.voz_gasto || r.descripcion || '').trim() || 'Costos Indirectos';
    const esAjusteNorm = Boolean(r.es_ajuste) || String(r.tipo_linea || '').trim() === 'Ajuste';

    registrosAnioRaw.push({
      anio: params.anio,
      mes,
      clasificacion: clasif,
      cuentaAux: cta,
      proyectoDescripcion: null,
      rubro: voz,
      esConsolidadoMaster: false,
      totalUsd: toNum(r.total_usd),
      esAjusteNormalizacion: esAjusteNorm,
      origen: 'Preliminar Drive',
    });
  }

  // Filtrar por alcance ('global' = todas las clasificaciones, 'externos' = solo Externo)
  const registrosAlcance = registrosAnioRaw.filter((r) =>
    params.alcance === 'externos' ? esExterno(r.clasificacion) : true
  );

  const soloProyectosExternosEnDatos =
    registrosAnioRaw.length === 0 || registrosAnioRaw.every((r) => esExterno(r.clasificacion));

  // Catálogo de proyectos disponibles en el año (antes de filtrar por params.proyectos)
  const proyectosMap = new Map<string, ProyectoOpcionIndirectos>();
  for (const r of registrosAlcance) {
    if (!proyectosMap.has(r.cuentaAux)) {
      const info = resolverNombreCuenta(r.cuentaAux, nombresMap, r.proyectoDescripcion);
      proyectosMap.set(r.cuentaAux, {
        cuentaAux: r.cuentaAux,
        nombre: info.nombre,
        nombreCorto: info.nombreCorto,
        clasificacion: r.clasificacion,
      });
    }
  }
  const proyectosDisponibles = Array.from(proyectosMap.values()).sort((a, b) =>
    a.cuentaAux.localeCompare(b.cuentaAux)
  );

  // Filtro por proyectos seleccionados (si aplica)
  const proyectosFiltroSet =
    params.proyectos && params.proyectos.length > 0
      ? new Set(params.proyectos.map((p) => normCuenta(p)))
      : null;

  const registrosFiltrados = proyectosFiltroSet
    ? registrosAlcance.filter((r) => proyectosFiltroSet.has(r.cuentaAux))
    : registrosAlcance;

  // Determinar qué meses del año tienen carga real de Indirectos
  const mesTieneCarga = (mes: number): boolean => {
    const estado = getEstadoCierreMes(params.anio, mes);
    if (estado === 'cerrado') {
      // En 2024 el Master oficial no tiene Costos Indirectos; en 2025 y ene-jun 2026 sí.
      return mesesConCargaOficial.has(mes);
    }
    return mesesConCargaPreliminar.has(mes);
  };

  // 3. Serie evolutiva mensual (1..12)
  const mesesSet = new Set(mesesConsultados);
  const serieMensual: PuntoEvolutivoIndirecto[] = MESES_SIGMA.map((m) => {
    const estado = getEstadoCierreMes(params.anio, m.num);
    const cargado = mesTieneCarga(m.num);
    const rowsMes = registrosFiltrados.filter((r) => r.mes === m.num);
    let totalUsd = 0;
    let ajusteUsd = 0;
    const ctasMes = new Set<string>();
    for (const r of rowsMes) {
      if (r.esAjusteNormalizacion) ajusteUsd += r.totalUsd;
      else totalUsd += r.totalUsd;
      if (r.totalUsd > 0) ctasMes.add(r.cuentaAux);
    }
    totalUsd = round2(totalUsd);
    ajusteUsd = round2(ajusteUsd);
    const sinDatosMes = !cargado;
    const etiquetaMes = sinDatosMes
      ? 'Pendiente de carga'
      : estado === 'cerrado'
      ? 'Cerrado · Master Oficial'
      : 'Preliminar (uso interno)';

    return {
      anio: params.anio,
      mes: m.num,
      mesCorto: m.corto,
      mesNombre: m.nombre,
      estadoCierre: estado,
      sinDatos: sinDatosMes,
      etiquetaEstado: etiquetaMes,
      totalUsd,
      ajusteUsd,
      totalConAjusteUsd: round2(totalUsd + ajusteUsd),
      cuentasCount: ctasMes.size,
      enPeriodoSeleccionado: mesesSet.has(m.num),
    };
  });

  // 4. Evaluar si el período consultado tiene datos
  const mesesConsultadosConCarga = mesesConsultados.filter((m) => mesTieneCarga(m));
  const sinDatosPeriodo = mesesConsultadosConCarga.length === 0;

  // Filtrar registros al período consultado
  const registrosPeriodo = registrosFiltrados.filter((r) => mesesSet.has(r.mes));

  let totalPeriodoUsd = 0;
  let ajusteNormalizacionUsd = 0;
  for (const r of registrosPeriodo) {
    if (r.esAjusteNormalizacion) ajusteNormalizacionUsd += r.totalUsd;
    else totalPeriodoUsd += r.totalUsd;
  }
  totalPeriodoUsd = round2(totalPeriodoUsd);
  ajusteNormalizacionUsd = round2(ajusteNormalizacionUsd);
  const totalConAjusteUsd = round2(totalPeriodoUsd + ajusteNormalizacionUsd);

  // Acumulado del año (ene hasta el último mes del período consultado)
  const mesTopeAcum = mesesConsultados.length > 0 ? Math.max(...mesesConsultados) : 12;
  const acumuladoAnioUsd = round2(
    serieMensual
      .filter((p) => p.mes <= mesTopeAcum && !p.sinDatos)
      .reduce((acc, p) => acc + p.totalUsd, 0)
  );

  // Variación contra mes anterior (solo cuando tipoPeriodo === 'mes' y mes > 1)
  let totalAnteriorUsd: number | null = null;
  let variacionPct: number | null = null;
  if (params.tipoPeriodo === 'mes' && params.mes > 1 && !sinDatosPeriodo) {
    const pAnt = serieMensual.find((p) => p.mes === params.mes - 1);
    if (pAnt && !pAnt.sinDatos) {
      totalAnteriorUsd = pAnt.totalUsd;
      if (pAnt.totalUsd > 0) {
        variacionPct = round2(((totalPeriodoUsd - pAnt.totalUsd) / pAnt.totalUsd) * 100);
      }
    }
  }

  // 5. Base de MOD pagada para meses preliminares (jul 2026+)
  const modPorCuentaPeriodo = new Map<string, number>();
  let hayModBaseEnPeriodo = false;
  for (const m of modRes) {
    const mes = Number(m.mes);
    if (!mesesSet.has(mes)) continue;
    if (params.anio === 2026 && mes <= 6) continue;
    const clasif = normClasificacion(m.clasificacion);
    // D18 prorratea sobre MOD pagada de Externos (o todas si en algún futuro hubiera)
    if (params.alcance === 'externos' && !esExterno(clasif)) continue;
    const cta = normCuenta(m.cuenta_aux);
    if (!cta) continue;
    if (proyectosFiltroSet && !proyectosFiltroSet.has(cta)) continue;
    const monto = toNum(m.total_usd);
    if (monto <= 0) continue;
    hayModBaseEnPeriodo = true;
    modPorCuentaPeriodo.set(cta, (modPorCuentaPeriodo.get(cta) || 0) + monto);
  }

  // 6. Construir tabla de Prorrateo por Cuenta Auxiliar (Cta. Auxiliar · Proyecto · Base · % · Monto)
  const cuentaAgg = new Map<
    string,
    {
      cuentaAux: string;
      clasificacion: string;
      descripcionFallback: string | null;
      montoPeriodo: number;
      ajustePeriodo: number;
      porMes: Record<number, number>;
      rubros: Map<string, number>;
    }
  >();

  // Inicializar con todos los registros del período (y poblar porMes del año completo para esa cuenta)
  for (const r of registrosPeriodo) {
    let entry = cuentaAgg.get(r.cuentaAux);
    if (!entry) {
      entry = {
        cuentaAux: r.cuentaAux,
        clasificacion: r.clasificacion,
        descripcionFallback: r.proyectoDescripcion,
        montoPeriodo: 0,
        ajustePeriodo: 0,
        porMes: {},
        rubros: new Map<string, number>(),
      };
      cuentaAgg.set(r.cuentaAux, entry);
    } else if (!entry.descripcionFallback && r.proyectoDescripcion) {
      entry.descripcionFallback = r.proyectoDescripcion;
    }

    if (r.esAjusteNormalizacion) {
      entry.ajustePeriodo += r.totalUsd;
    } else {
      entry.montoPeriodo += r.totalUsd;
      entry.rubros.set(r.rubro, (entry.rubros.get(r.rubro) || 0) + r.totalUsd);
    }
  }

  // Completar porMes del año completo para las cuentas activas en el período
  for (const r of registrosFiltrados) {
    const entry = cuentaAgg.get(r.cuentaAux);
    if (!entry || r.esAjusteNormalizacion) continue;
    entry.porMes[r.mes] = round2((entry.porMes[r.mes] || 0) + r.totalUsd);
  }

  const tieneCerradosConCarga = mesesConsultadosConCarga.some(
    (m) => getEstadoCierreMes(params.anio, m) === 'cerrado'
  );
  const tienePreliminaresConCarga = mesesConsultadosConCarga.some(
    (m) => getEstadoCierreMes(params.anio, m) === 'preliminar'
  );

  const prorrateoPorCuenta: FilaProrrateoIndirecto[] = Array.from(cuentaAgg.values())
    .filter((e) => Math.abs(e.montoPeriodo) > 0.004 || Math.abs(e.ajustePeriodo) > 0.004)
    .map((e) => {
      const info = resolverNombreCuenta(e.cuentaAux, nombresMap, e.descripcionFallback);
      const montoProrrateadoUsd = round2(e.montoPeriodo);
      const ajusteUsd = round2(e.ajustePeriodo);
      const porcentajeProrrateo =
        totalPeriodoUsd > 0 ? (montoProrrateadoUsd / totalPeriodoUsd) * 100 : 0;

      let baseUsd: number | null = null;
      let baseTipo: FilaProrrateoIndirecto['baseTipo'] = 'sin_datos';
      let baseTexto = 'Información no disponible';

      if (tieneCerradosConCarga && !tienePreliminaresConCarga) {
        // 2024–junio 2026: según Master (sin recalcular base)
        baseUsd = null;
        baseTipo = 'master';
        baseTexto = 'Según Master';
      } else if (tienePreliminaresConCarga && !tieneCerradosConCarga) {
        // Julio 2026+: Base = MOD pagada (D18)
        const modVal = modPorCuentaPeriodo.get(e.cuentaAux);
        if (hayModBaseEnPeriodo && modVal !== undefined && modVal > 0) {
          baseUsd = round2(modVal);
          baseTipo = 'mod_pagada';
          baseTexto = 'MOD pagada';
        } else {
          baseUsd = null;
          baseTipo = 'sin_datos';
          baseTexto = 'Información no disponible';
        }
      } else if (tieneCerradosConCarga && tienePreliminaresConCarga) {
        // Período mixto (ej. acumulado ene–oct)
        const modVal = modPorCuentaPeriodo.get(e.cuentaAux);
        baseUsd = modVal !== undefined && modVal > 0 ? round2(modVal) : null;
        baseTipo = 'mixto';
        baseTexto = 'Master (ene–jun) + MOD pagada (jul+)';
      }

      const rubrosDetalle: RubroEnProyecto[] = Array.from(e.rubros.entries())
        .filter(([, val]) => Math.abs(val) > 0.004)
        .map(([rubro, val]) => ({
          rubro,
          montoUsd: round2(val),
          porcentaje: montoProrrateadoUsd > 0 ? round2((val / montoProrrateadoUsd) * 100) : 0,
        }))
        .sort((a, b) => b.montoUsd - a.montoUsd);

      return {
        cuentaAux: e.cuentaAux,
        proyectoNombre: info.nombre,
        proyectoNombreCorto: info.nombreCorto,
        clasificacion: e.clasificacion,
        baseUsd,
        baseTipo,
        baseTexto,
        porcentajeProrrateo,
        montoProrrateadoUsd,
        ajusteUsd,
        totalConAjusteUsd: round2(montoProrrateadoUsd + ajusteUsd),
        porMes: e.porMes,
        rubrosDetalle,
      };
    })
    .sort((a, b) => b.montoProrrateadoUsd - a.montoProrrateadoUsd);

  const sumaMontosProrrateo = round2(
    prorrateoPorCuenta.reduce((acc, f) => acc + f.montoProrrateadoUsd, 0)
  );
  const sumaPorcentajesProrrateo = round2(
    prorrateoPorCuenta.reduce((acc, f) => acc + f.porcentajeProrrateo, 0)
  );
  const diferenciaCuadreProrrateoUsd = round2(sumaMontosProrrateo - totalPeriodoUsd);

  // 7. Construir Segunda Vista: "Por categoría" (Rubros × Meses, con doble clic → monto por proyecto)
  const rubroAgg = new Map<
    string,
    {
      rubro: string;
      esConsolidadoMaster: boolean;
      porMes: Record<number, number>;
      totalPeriodo: number;
      totalAnio: number;
      proyectosPeriodo: Map<
        string,
        {
          cuentaAux: string;
          clasificacion: string;
          descripcionFallback: string | null;
          montoPeriodo: number;
          porMes: Record<number, number>;
        }
      >;
    }
  >();

  for (const r of registrosFiltrados) {
    if (r.esAjusteNormalizacion) continue;
    let entry = rubroAgg.get(r.rubro);
    if (!entry) {
      entry = {
        rubro: r.rubro,
        esConsolidadoMaster: r.esConsolidadoMaster,
        porMes: {},
        totalPeriodo: 0,
        totalAnio: 0,
        proyectosPeriodo: new Map(),
      };
      rubroAgg.set(r.rubro, entry);
    }

    entry.porMes[r.mes] = round2((entry.porMes[r.mes] || 0) + r.totalUsd);
    entry.totalAnio += r.totalUsd;

    if (mesesSet.has(r.mes)) {
      entry.totalPeriodo += r.totalUsd;
      let pEntry = entry.proyectosPeriodo.get(r.cuentaAux);
      if (!pEntry) {
        pEntry = {
          cuentaAux: r.cuentaAux,
          clasificacion: r.clasificacion,
          descripcionFallback: r.proyectoDescripcion,
          montoPeriodo: 0,
          porMes: {},
        };
        entry.proyectosPeriodo.set(r.cuentaAux, pEntry);
      }
      pEntry.montoPeriodo += r.totalUsd;
      pEntry.porMes[r.mes] = round2((pEntry.porMes[r.mes] || 0) + r.totalUsd);
    }
  }

  const porRubro: FilaRubroIndirecto[] = Array.from(rubroAgg.values())
    .filter((e) => Math.abs(e.totalAnio) > 0.004 || Math.abs(e.totalPeriodo) > 0.004)
    .map((e) => {
      const totalRubroPeriodo = round2(e.totalPeriodo);
      const totalRubroAnio = round2(e.totalAnio);
      const porProyecto: ProyectoEnRubro[] = Array.from(e.proyectosPeriodo.values())
        .filter((p) => Math.abs(p.montoPeriodo) > 0.004)
        .map((p) => {
          const info = resolverNombreCuenta(p.cuentaAux, nombresMap, p.descripcionFallback);
          const montoUsd = round2(p.montoPeriodo);
          return {
            cuentaAux: p.cuentaAux,
            proyectoNombre: info.nombre,
            proyectoNombreCorto: info.nombreCorto,
            clasificacion: p.clasificacion,
            montoUsd,
            porcentajeDelRubro:
              totalRubroPeriodo > 0 ? round2((montoUsd / totalRubroPeriodo) * 100) : 0,
            porMes: p.porMes,
          };
        })
        .sort((a, b) => b.montoUsd - a.montoUsd);

      return {
        rubro: e.rubro,
        esConsolidadoMaster: e.esConsolidadoMaster,
        porMes: e.porMes,
        totalPeriodoUsd: totalRubroPeriodo,
        totalAnioUsd: totalRubroAnio,
        porcentajePeriodo:
          totalPeriodoUsd > 0 ? round2((totalRubroPeriodo / totalPeriodoUsd) * 100) : 0,
        porProyecto,
      };
    })
    .sort((a, b) => b.totalPeriodoUsd - a.totalPeriodoUsd || b.totalAnioUsd - a.totalAnioUsd);

  const tieneDesgloseRubros = porRubro.some(
    (r) => !r.esConsolidadoMaster && r.totalPeriodoUsd > 0
  );

  // 8. Conciliación mes a mes contra costosCentralService (solo lectura, §1.9)
  const conciliacionMensual: ConciliacionIndirectosMes[] = [];
  if (centralAnioRes) {
    for (const punto of serieMensual) {
      const centralMes = centralAnioRes.serieMensual.find((c) => c.mes === punto.mes);
      const totalCentralUsd = round2(centralMes?.porCategoria['Costos Indirectos'] || 0);
      const sinDatosCentral = Boolean(centralMes?.sinDatos) || (punto.estadoCierre === 'preliminar' && totalCentralUsd === 0 && punto.sinDatos);
      const dif = round2(punto.totalUsd - totalCentralUsd);
      const cuadra = (punto.sinDatos && totalCentralUsd === 0) || Math.abs(dif) <= 1;

      let nota = 'Cuadra con el servicio central';
      if (punto.sinDatos && totalCentralUsd === 0) {
        nota = 'Pendiente de carga en ambas fuentes';
      } else if (!cuadra) {
        nota = `Diferencia detectada frente al servicio central (se reporta sin ocultar · §1.9)`;
      }

      conciliacionMensual.push({
        mes: punto.mes,
        mesNombre: punto.mesNombre,
        estadoCierre: punto.estadoCierre,
        sinDatosVista: punto.sinDatos,
        sinDatosCentral,
        totalVistaUsd: punto.totalUsd,
        totalCentralUsd,
        diferenciaUsd: dif,
        cuadra,
        nota,
      });
    }
  }

  let mensajeEstado: string | null = null;
  if (sinDatosPeriodo) {
    if (params.anio === 2024) {
      mensajeEstado =
        'El Master Oficial de 2024 no registra Costos Indirectos para este período.';
    } else {
      mensajeEstado =
        'Pendiente de carga: aún no existe archivo de Costos Indirectos sincronizado desde Drive para este período. La sincronización lo incorporará automáticamente al subirse.';
    }
  }

  return {
    anio: params.anio,
    mesesConsultados,
    periodoLabel,
    alcance: params.alcance,
    clasificacionConsultada,
    estadoCierre: estadoInfo.estadoCierre,
    etiquetaEstado: sinDatosPeriodo ? 'Pendiente de carga' : estadoInfo.etiquetaEstado,
    sinDatos: sinDatosPeriodo,
    requiereSesionSupabase: false,
    mensajeEstado,
    advertencias,
    tieneMesesCerrados: tieneCerradosConCarga,
    tieneMesesPreliminares: tienePreliminaresConCarga,
    tieneDesgloseRubros,
    soloProyectosExternosEnDatos,
    totalPeriodoUsd,
    ajusteNormalizacionUsd,
    totalConAjusteUsd,
    totalAnteriorUsd,
    variacionPct,
    acumuladoAnioUsd,
    cuentasActivasCount: prorrateoPorCuenta.length,
    rubrosActivosCount: porRubro.filter((r) => r.totalPeriodoUsd > 0).length,
    sumaPorcentajesProrrateo,
    diferenciaCuadreProrrateoUsd,
    prorrateoPorCuenta,
    serieMensual,
    porRubro,
    conciliacionMensual,
    proyectosDisponibles,
  };
}
