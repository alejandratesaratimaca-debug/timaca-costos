/**
 * SIGMA · Servicio Central de Costos (CONTEXTO §4.5)
 *
 * Única fuente de verdad desacoplada de la UI para totales por categoría,
 * proyectos, línea "Ajuste" (D13), conciliación (D16) y Explorador de Detalle (§5).
 *
 * Reglas implementadas:
 * - Hasta junio de 2026 (Cerrado · D11, D12, D13, D16):
 *   Lee las tablas `sigma_oficial_*` de Supabase (carga con `estado = 'activa'`).
 *   Las normalizaciones (`tipo_linea = 'Ajuste'`) van en la línea "Ajuste" aparte,
 *   sumada al total (`Total mes + Total Ajuste = Total`), y los `Ajuste de conciliación`
 *   se suman a su mes/categoría correspondiente (o a la línea Ajuste si son de Normalización).
 * - Desde julio de 2026 (Preliminar · D14, D15, D22):
 *   - Externos julio–octubre 2026 (D22): muestra por ahora las cifras de
 *     `TABLA_PPT_DISTRIBUCION_2026` (Tablero actual), marcadas "Preliminar (uso interno)".
 *     No usa `unificada_{mes}.json` para esos totales; ese cálculo se conserva solo como
 *     comparación interna (`compararUnificadaVsTableroExternos`).
 *   - Externos noviembre–diciembre 2026: "Pendiente de carga" (§4.4).
 *   - Otras clasificaciones (Internos/OPEX/Admon) desde julio: fuente preliminar actual
 *     marcada "Preliminar (uso interno)" hasta que se cargue su Master aprobado.
 */

import { supabase } from '../lib/supabaseClient';
import {
  ClasificacionFiltro,
  EstadoCierreMes,
  FiltrosGlobalesState,
  MESES_SIGMA,
  NOMBRES_CORTOS_CUENTAS,
  esMesSinDatosExternos,
  getEstadoCierreMes,
  registrarMesesPreliminaresExternos,
} from '../context/FiltrosGlobalesContext';
import { TABLA_PPT_DISTRIBUCION_2026 } from '../data/mockCostosTimaca';
import { MATRIZ_REAL_PROYECTOS_MENSUAL_2026 } from '../data/realProyectosMensual2026';
import type { RegistroManoObraDiaria } from '../types/manoObra';

export const CATEGORIAS_OFICIALES = [
  'Materiales Directos',
  'Servicios Directos',
  'Mano de Obra Directa',
  'Horas Máquina',
  'Costos Indirectos',
] as const;

export type CategoriaOficial = (typeof CATEGORIAS_OFICIALES)[number];
export type NivelAgrupacionExplorador = 'proyecto' | 'voz_gasto' | 'item';

export interface ParametrosCostos {
  anio: number;
  tipoPeriodo: 'mes' | 'acumulado' | 'personalizado';
  mes: number;
  mesDesde: number;
  mesHasta: number;
  clasificacion: ClasificacionFiltro;
  proyectos: string[];
  cuentaAuxiliar?: string;
  categoria?: string;
  zona?: string;
  tipoEquipo?: string;
  incluirNormalizaciones?: boolean;
}

export interface ResumenCategoriaPeriodo {
  categoria: CategoriaOficial;
  /** Monto base (Normal + Ajuste de conciliación de la categoría, sin Normalización) */
  totalMesUsd: number;
  /** Normalizaciones de esta categoría (línea Ajuste D13) */
  ajusteNormalizacionUsd: number;
  /** Total incluyendo Normalización */
  totalConAjusteUsd: number;
  /** Porcentaje de participación sobre totalMesUsd global */
  porcentajeParticipacion: number;
  /** Monto del período comparativo anterior (cuando tipoPeriodo === 'mes' y mes > 1) */
  totalAnteriorUsd: number | null;
  variacionPct: number | null;
  /** Comparación jul–oct contra LINEA_BASE.md §2 (Tablero), sin corregir */
  lineaBaseSec2Usd: number | null;
  diferenciaVsSec2Usd: number | null;
  /** True si la categoría no tiene datos cargados en ningún mes consultado (ej. nov+ sin archivo) */
  pendienteCarga?: boolean;
}

export interface ResumenProyectoPeriodo {
  cuentaAux: string;
  nombre: string;
  nombreCorto: string;
  clasificacion: string;
  totalMesUsd: number;
  ajusteUsd: number;
  totalConAjusteUsd: number;
  porcentaje: number;
  porMes: Record<number, number>;
  /** Parte de porMes que es Normalización (línea Ajuste D13), por mes */
  ajustePorMes?: Record<number, number>;
  porCategoria: Record<CategoriaOficial, number>;
  /** Montos por mes y categoría, sin Normalizaciones (las Normalizaciones están en ajustePorMes) */
  porMesCategoria?: Record<number, Partial<Record<CategoriaOficial, number>>>;
}

export interface ResumenMesSerie {
  anio: number;
  mes: number;
  mesCorto: string;
  mesNombre: string;
  estadoCierre: EstadoCierreMes;
  sinDatos: boolean;
  etiquetaEstado: string;
  totalMesUsd: number;
  ajusteUsd: number;
  totalConAjusteUsd: number;
  porCategoria: Record<CategoriaOficial, number>;
  /** Categorías de Externos que ese mes siguen "Pendiente de carga" (D23: Materiales/Servicios desde noviembre). */
  categoriasPendientes?: CategoriaOficial[];
}

export interface ComparacionLineaBaseMes {
  mes: number;
  mesNombre: string;
  categoria: CategoriaOficial;
  servicioCentralUsd: number;
  lineaBaseSec2Usd: number;
  diferenciaUsd: number;
  nota: string;
}

export interface ResultadoCostosCentral {
  anio: number;
  mesesConsultados: number[];
  periodoLabel: string;
  estadoCierre: EstadoCierreMes | 'mixto';
  etiquetaEstado: string;
  sinDatos: boolean;
  requiereSesionSupabase: boolean;
  mensajeEstado: string | null;
  advertencias: string[];
  totalMesUsd: number;
  totalAjusteUsd: number;
  totalGeneralUsd: number;
  totalAnteriorUsd: number | null;
  variacionTotalPct: number | null;
  porCategoria: ResumenCategoriaPeriodo[];
  porProyecto: ResumenProyectoPeriodo[];
  serieMensual: ResumenMesSerie[];
  comparacionesSec2: ComparacionLineaBaseMes[];
}

export interface ExploradorRegistroFuente {
  id: string;
  fecha: string | null;
  mes: number;
  documento: string;
  pedido: string | null;
  cuentaAux: string;
  proyectoNombre: string;
  categoria: CategoriaOficial;
  vozGasto: string;
  codigo: string | null;
  descripcion: string;
  unidad: string | null;
  cantidad: number | null;
  precioUnitarioUsd: number | null;
  totalUsd: number;
  tipoLinea: 'Normal' | 'Ajuste' | 'Ajuste de conciliación';
  origen: string;
  motivo: string | null;
  semana?: number | null;
  equipo?: string | null;
  tipoEquipo?: string | null;
}

export interface ExploradorNodoNivel3 {
  id: string;
  codigo: string | null;
  descripcion: string;
  unidad: string | null;
  cantidad: number | null;
  precioUnitarioUsd: number | null;
  totalUsd: number;
  porMes: Record<number, number>;
  registrosCount: number;
  registrosFuente: ExploradorRegistroFuente[];
}

export interface ExploradorNodoNivel2 {
  id: string;
  clave: string;
  titulo: string;
  totalUsd: number;
  porcentaje: number;
  porMes: Record<number, number>;
  items: ExploradorNodoNivel3[];
  registrosFuente: ExploradorRegistroFuente[];
}

export interface ExploradorNodoNivel1 {
  id: string;
  clave: string;
  titulo: string;
  subtitulo?: string;
  totalUsd: number;
  porcentaje: number;
  porMes: Record<number, number>;
  hijos: ExploradorNodoNivel2[];
}

export interface ExploradorQuery {
  filtros: ParametrosCostos;
  categoria: CategoriaOficial;
  agruparPor: NivelAgrupacionExplorador;
  incluirAjustes?: boolean;
  filtroProyectoCuenta?: string;
  busqueda?: string;
  tituloOrigen?: string;
  montoOrigenEsperado?: number;
}

export interface ExploradorResultado {
  categoria: CategoriaOficial;
  agruparPor: NivelAgrupacionExplorador;
  mesesColumnas: Array<{ mes: number; corto: string; nombre: string }>;
  nodos: ExploradorNodoNivel1[];
  registrosFuentePlanos: ExploradorRegistroFuente[];
  totalOrigenUsd: number;
  totalMesDetalleUsd: number;
  totalAjusteDetalleUsd: number;
  sumaDetalleUsd: number;
  diferenciaCuadreUsd: number;
  cuadra: boolean;
  estadoCierre: EstadoCierreMes | 'mixto';
  etiquetaEstado: string;
  requiereSesionSupabase: boolean;
  mensajeEstado: string | null;
}

// ============================================================================
// Normalización de nombres y mapeo de clasificaciones
// ============================================================================

export function normalizarCategoriaOficial(raw?: string | null): CategoriaOficial {
  const s = String(raw || '').trim().toLowerCase();
  if (s.includes('material')) return 'Materiales Directos';
  if (s.includes('servicio')) return 'Servicios Directos';
  if (s.includes('obra') || s === 'mod' || s === 'mdo') return 'Mano de Obra Directa';
  if (s.includes('maquina') || s.includes('máquina') || s === 'hm') return 'Horas Máquina';
  if (s.includes('indirect')) return 'Costos Indirectos';
  return 'Materiales Directos';
}

function mapClasificacionToMaster(c: ClasificacionFiltro): string[] | null {
  switch (c) {
    case 'todas':
      return null;
    case 'externos':
      return ['Externo'];
    case 'internos-capex':
      return ['Interno'];
    case 'opex-flota':
      return ['Mantto Flota (OPEX)'];
    case 'opex-infra':
      return ['Mantto Infraestructura (OPEX)'];
    case 'admon':
      return ['Admon'];
    default:
      return null;
  }
}

const CLASIFS_NO_EXTERNO = [
  'Interno',
  'Mantto Flota (OPEX)',
  'Mantto Infraestructura (OPEX)',
  'Admon',
];

export function filtrosGlobalesAParametros(
  f: FiltrosGlobalesState,
  overrides?: Partial<ParametrosCostos>
): ParametrosCostos {
  return {
    anio: f.anio,
    tipoPeriodo: f.tipoPeriodo,
    mes: f.mes,
    mesDesde: f.mesDesde,
    mesHasta: f.mesHasta,
    clasificacion: f.clasificacion,
    proyectos: f.proyectos,
    cuentaAuxiliar: f.cuentaAuxiliar || undefined,
    categoria: f.categoria || undefined,
    zona: f.zona || undefined,
    tipoEquipo: f.tipoEquipo || undefined,
    incluirNormalizaciones: true,
    ...overrides,
  };
}

export function resolverMesesPeriodo(params: ParametrosCostos): number[] {
  if (params.tipoPeriodo === 'mes') {
    const m = Math.min(12, Math.max(1, params.mes));
    return [m];
  }
  if (params.tipoPeriodo === 'personalizado') {
    const d = Math.min(12, Math.max(1, params.mesDesde));
    const h = Math.min(12, Math.max(d, params.mesHasta));
    const out: number[] = [];
    for (let m = d; m <= h; m++) out.push(m);
    return out;
  }
  // Acumulado del año: hasta el mes seleccionado (o 10 en 2026 si es default)
  const limite = params.anio === 2026 ? Math.max(1, Math.min(12, params.mes || 10)) : 12;
  const out: number[] = [];
  for (let m = 1; m <= limite; m++) out.push(m);
  return out;
}

export function formatearEtiquetaPeriodo(params: ParametrosCostos, meses: number[]): string {
  if (params.tipoPeriodo === 'mes') {
    const info = MESES_SIGMA.find((m) => m.num === meses[0]);
    return `${info?.nombre || `Mes ${meses[0]}`} ${params.anio}`;
  }
  const primero = MESES_SIGMA.find((m) => m.num === meses[0])?.corto || '';
  const ultimo = MESES_SIGMA.find((m) => m.num === meses[meses.length - 1])?.corto || '';
  return `${primero}–${ultimo} ${params.anio}`;
}

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function emptyCatRecord(): Record<CategoriaOficial, number> {
  return {
    'Materiales Directos': 0,
    'Servicios Directos': 0,
    'Mano de Obra Directa': 0,
    'Horas Máquina': 0,
    'Costos Indirectos': 0,
  };
}

function getNombreProyecto(cuentaAux: string, fallbackDesc?: string | null): string {
  const matriz = MATRIZ_REAL_PROYECTOS_MENSUAL_2026[cuentaAux];
  return NOMBRES_CORTOS_CUENTAS[cuentaAux] || matriz?.descripcion || fallbackDesc || cuentaAux;
}

function getLineaBaseSec2(mes: number, categoria: CategoriaOficial): number | null {
  if (mes < 7 || mes > 10) return null;
  const row = TABLA_PPT_DISTRIBUCION_2026.find(
    (r) => normalizarCategoriaOficial(r.categoria) === categoria
  );
  if (!row) return null;
  const val = row.meses[mes - 1];
  return typeof val === 'number' ? val : null;
}

// ============================================================================
// Capa de datos oficiales (Supabase: carga activa sigma_oficial_*)
// ============================================================================

interface TotalMesOficialRow {
  anio: number;
  mes: number;
  clasificacion: string;
  categoria: string;
  tipo_linea: 'Normal' | 'Ajuste' | 'Ajuste de conciliación';
  total_usd: number;
  filas: number;
}

interface TotalCuentaOficialRow {
  anio: number;
  mes: number;
  clasificacion: string;
  cuenta_aux: string;
  categoria: string;
  tipo_linea: 'Normal' | 'Ajuste' | 'Ajuste de conciliación';
  total_usd: number;
  filas: number;
}

interface ItemOficialRow {
  id: number;
  anio: number;
  mes: number;
  clasificacion: string;
  categoria: string;
  voz_gasto: string | null;
  cuenta_aux: string | null;
  fecha: string | null;
  vale: string | null;
  pedido: string | null;
  codigo: string | null;
  descripcion: string | null;
  cantidad: number | null;
  unidad: string | null;
  precio_final: number | null;
  precio_usd: number | null;
  total_usd: number;
  tipo_linea: 'Normal' | 'Ajuste' | 'Ajuste de conciliación';
  origen: string;
  motivo: string | null;
  semana: number | null;
  equipo: string | null;
  tipo_equipo: string | null;
  cuenta_descripcion: string | null;
  cuenta_zona: string | null;
}

let cachedCargaActivaId: string | null = null;
let cachedTotalesMes: TotalMesOficialRow[] | null = null;
let cachedTotalesCuenta: TotalCuentaOficialRow[] | null = null;
const cachedItemsByKey = new Map<string, ItemOficialRow[]>();
const cachedPreliminarMod = new Map<number, PreliminarModRow[]>();
const cachedPreliminarItems = new Map<number, PreliminarItemRow[]>();

export function limpiarCacheCostosCentral(): void {
  cachedCargaActivaId = null;
  cachedTotalesMes = null;
  cachedTotalesCuenta = null;
  cachedItemsByKey.clear();
  cachedPreliminarMod.clear();
  cachedPreliminarItems.clear();
  cachedUnificadaMes.clear();
  cachedOctubreMod = null;
}

interface PreliminarModRow {
  id: number;
  anio: number;
  mes: number;
  semana: number;
  clasificacion: string;
  cuenta_aux: string;
  horas: number;
  total_usd: number;
  trabajadores_distintos: number;
  registros: number;
  fuente: string;
}

interface PreliminarItemRow {
  id: number;
  anio: number;
  mes: number;
  clasificacion: string;
  categoria: CategoriaOficial;
  voz_gasto: string | null;
  cuenta_aux: string;
  fecha: string | null;
  vale: string | null;
  pedido: string | null;
  codigo: string | null;
  descripcion: string | null;
  cantidad: number | null;
  unidad: string | null;
  precio_usd: number | null;
  total_usd: number;
  es_ajuste: boolean;
  tipo_linea: 'Normal' | 'Ajuste';
  equipo: string | null;
  codigo_equipo: string | null;
  tipo_equipo: string | null;
  zona: string | null;
  tarifa: number | null;
  fuente: string;
}

/**
 * D23: Categorías preliminares (julio 2026 en adelante) que leen de `sigma_preliminar_*` (Drive).
 * Materiales Directos y Servicios Directos conservan D22 hasta calibrar SIP en vivo contra junio.
 */
const CATEGORIAS_DESDE_PRELIMINAR_DRIVE = new Set<CategoriaOficial>([
  'Mano de Obra Directa',
  'Horas Máquina',
  'Costos Indirectos',
]);

async function cargarPreliminarModAnio(anio: number): Promise<PreliminarModRow[]> {
  const hit = cachedPreliminarMod.get(anio);
  if (hit) return hit;
  if (!supabase) return [];
  try {
    const out: PreliminarModRow[] = [];
    const pageSize = 1000;
    let from = 0;
    while (true) {
      const { data, error } = await supabase
        .from('sigma_preliminar_mod')
        .select('id,anio,mes,semana,clasificacion,cuenta_aux,horas,total_usd,trabajadores_distintos,registros,fuente')
        .eq('anio', anio)
        .gte('mes', 7)
        .order('id', { ascending: true })
        .range(from, from + pageSize - 1);
      if (error || !data || data.length === 0) break;
      out.push(...(data as PreliminarModRow[]));
      if (data.length < pageSize) break;
      from += pageSize;
    }
    cachedPreliminarMod.set(anio, out);
    const mesesExt = out.filter((r) => r.clasificacion === 'Externo').map((r) => `${r.anio}-${String(r.mes).padStart(2, '0')}`);
    if (mesesExt.length > 0) registrarMesesPreliminaresExternos(mesesExt);
    return out;
  } catch {
    return [];
  }
}

async function cargarPreliminarItemsAnio(anio: number): Promise<PreliminarItemRow[]> {
  const hit = cachedPreliminarItems.get(anio);
  if (hit) return hit;
  if (!supabase) return [];
  try {
    const out: PreliminarItemRow[] = [];
    const pageSize = 1000;
    let from = 0;
    while (true) {
      const { data, error } = await supabase
        .from('sigma_preliminar_items')
        .select('id,anio,mes,clasificacion,categoria,voz_gasto,cuenta_aux,fecha,vale,pedido,codigo,descripcion,cantidad,unidad,precio_usd,total_usd,es_ajuste,tipo_linea,equipo,codigo_equipo,tipo_equipo,zona,tarifa,fuente')
        .eq('anio', anio)
        .gte('mes', 7)
        .order('id', { ascending: true })
        .range(from, from + pageSize - 1);
      if (error || !data || data.length === 0) break;
      out.push(...(data as PreliminarItemRow[]));
      if (data.length < pageSize) break;
      from += pageSize;
    }
    cachedPreliminarItems.set(anio, out);
    const mesesExt = out.filter((r) => r.clasificacion === 'Externo').map((r) => `${r.anio}-${String(r.mes).padStart(2, '0')}`);
    if (mesesExt.length > 0) registrarMesesPreliminaresExternos(mesesExt);
    return out;
  } catch {
    return [];
  }
}

async function tieneSesionSupabase(): Promise<boolean> {
  if (!supabase) return false;
  try {
    const { data } = await supabase.auth.getSession();
    return Boolean(data?.session?.user);
  } catch {
    return false;
  }
}

async function obtenerCargaActivaId(): Promise<string | null> {
  if (cachedCargaActivaId) return cachedCargaActivaId;
  if (!supabase) return null;
  const { data, error } = await supabase
    .from('sigma_oficial_cargas')
    .select('id')
    .eq('estado', 'activa')
    .order('cargado_en', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error || !data?.id) return null;
  cachedCargaActivaId = data.id;
  return cachedCargaActivaId;
}

async function fetchPaginated<T>(
  buildQuery: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>
): Promise<T[]> {
  const pageSize = 1000;
  let from = 0;
  const all: T[] = [];
  while (true) {
    const { data, error } = await buildQuery(from, from + pageSize - 1);
    if (error) throw new Error(error.message);
    if (!data || data.length === 0) break;
    all.push(...data);
    if (data.length < pageSize) break;
    from += pageSize;
  }
  return all;
}

async function cargarTotalesMesOficial(): Promise<TotalMesOficialRow[] | null> {
  if (cachedTotalesMes) return cachedTotalesMes;
  if (!supabase) return null;
  const cargaId = await obtenerCargaActivaId();
  if (!cargaId) return null;

  const rows = await fetchPaginated<TotalMesOficialRow>((from, to) =>
    supabase!
      .from('sigma_oficial_totales_mes')
      .select('anio,mes,clasificacion,categoria,tipo_linea,total_usd,filas')
      .eq('carga_id', cargaId)
      .range(from, to)
  );
  cachedTotalesMes = rows.map((r) => ({ ...r, total_usd: Number(r.total_usd) || 0 }));
  return cachedTotalesMes;
}

async function cargarTotalesCuentaOficial(): Promise<TotalCuentaOficialRow[] | null> {
  if (cachedTotalesCuenta) return cachedTotalesCuenta;
  if (!supabase) return null;
  const cargaId = await obtenerCargaActivaId();
  if (!cargaId) return null;

  const rows = await fetchPaginated<TotalCuentaOficialRow>((from, to) =>
    supabase!
      .from('sigma_oficial_totales_cuenta')
      .select('anio,mes,clasificacion,cuenta_aux,categoria,tipo_linea,total_usd,filas')
      .eq('carga_id', cargaId)
      .range(from, to)
  );
  cachedTotalesCuenta = rows.map((r) => ({ ...r, total_usd: Number(r.total_usd) || 0 }));
  return cachedTotalesCuenta;
}

async function cargarItemsOficial(
  anio: number,
  meses: number[],
  clasifs: string[] | null,
  categoria: CategoriaOficial,
  cuentaAux?: string
): Promise<ItemOficialRow[]> {
  if (!supabase) return [];
  const cargaId = await obtenerCargaActivaId();
  if (!cargaId) return [];

  const cats = categoria === 'Materiales Directos'
    ? [categoria, 'Ajuste (Normalización)']
    : [categoria];

  const cacheKey = `${cargaId}|${anio}|${meses.join(',')}|${clasifs?.join(',') || '*'}|${categoria}|${cuentaAux || '*'}`;
  const hit = cachedItemsByKey.get(cacheKey);
  if (hit) return hit;

  const rows = await fetchPaginated<ItemOficialRow>((from, to) => {
    let q = supabase!
      .from('sigma_oficial_items')
      .select(
        'id,anio,mes,clasificacion,categoria,voz_gasto,cuenta_aux,fecha,vale,pedido,codigo,descripcion,cantidad,unidad,precio_final,precio_usd,total_usd,tipo_linea,origen,motivo,semana,equipo,tipo_equipo,cuenta_descripcion,cuenta_zona'
      )
      .eq('carga_id', cargaId)
      .eq('anio', anio)
      .in('mes', meses)
      .in('categoria', cats);
    if (clasifs && clasifs.length > 0) q = q.in('clasificacion', clasifs);
    if (cuentaAux) q = q.eq('cuenta_aux', cuentaAux);
    return q.order('id', { ascending: true }).range(from, to);
  });

  const parsed = rows.map((r) => ({
    ...r,
    total_usd: Number(r.total_usd) || 0,
    cantidad: r.cantidad !== null ? Number(r.cantidad) : null,
    precio_final: r.precio_final !== null ? Number(r.precio_final) : null,
    precio_usd: r.precio_usd !== null ? Number(r.precio_usd) : null,
  }));
  cachedItemsByKey.set(cacheKey, parsed);
  return parsed;
}

// ============================================================================
// Capa de datos preliminares (julio 2026 en adelante · D14 / D15)
// ============================================================================

interface UnificadaJsonItem {
  id: number | string;
  tipo: string;
  almacen?: string;
  fecha?: string;
  numero?: string;
  pedido?: string;
  cuenta_aux?: string;
  codigo?: string;
  descripcion?: string;
  cantidad?: number;
  unidad?: string;
  motivo?: string;
  ajuste?: string;
  categoria?: string;
  precio_final?: number;
  total_usd?: number;
  precio_dolar?: number;
  semana?: number;
  equipo?: string;
  tipo_equipo?: string;
  datos_descripcion?: string;
  datos_tipo_costo?: string;
  datos_tipo_equipo?: string;
  datos_zona?: string;
  nombre_mes?: string;
  oc?: string;
}

const cachedUnificadaMes = new Map<number, UnificadaJsonItem[]>();
let cachedOctubreMod: RegistroManoObraDiaria[] | null = null;

async function cargarUnificadaMes(mes: number): Promise<UnificadaJsonItem[]> {
  const hit = cachedUnificadaMes.get(mes);
  if (hit) return hit;

  const mesInfo = MESES_SIGMA.find((m) => m.num === mes);
  if (!mesInfo) return [];
  try {
    const res = await fetch(`/data/sip/unificada_${mesInfo.clave}.json`);
    if (!res.ok) return [];
    const data = await res.json();
    const items: UnificadaJsonItem[] = Array.isArray(data) ? data : Array.isArray(data?.items) ? data.items : [];
    cachedUnificadaMes.set(mes, items);
    return items;
  } catch {
    return [];
  }
}

async function cargarOctubreMod(): Promise<RegistroManoObraDiaria[]> {
  if (cachedOctubreMod) return cachedOctubreMod;
  try {
    const mod = await import('../data/realManoObraOctubre2026');
    cachedOctubreMod = mod.REGISTROS_REALES_MANO_OBRA_OCTUBRE_2026 || [];
    return cachedOctubreMod;
  } catch {
    return [];
  }
}

function esNormalizacionItem(ajuste?: string | null): boolean {
  const a = String(ajuste || '').toLowerCase().trim();
  return a.includes('normaliz');
}

function clasificarItemJson(r: UnificadaJsonItem): string {
  const tc = String(r.datos_tipo_costo || '').trim();
  if (tc) return tc;
  const cta = String(r.cuenta_aux || '').trim().toUpperCase();
  if (cta.startsWith('TTE-C-')) return 'Externo';
  if (cta.startsWith('TTI-C-') || cta.startsWith('TSI-')) return 'Interno';
  return 'Sin clasificar';
}

/**
 * Construye registros preliminares normalizados para un mes >= 7 de 2026.
 * Aplica D15: MOD = monto pagado según el mes de la fecha de pago (`fecha`).
 */
async function obtenerRegistrosPreliminaresMes(
  mes: number,
  clasifs: string[] | null,
  proyectosSet: Set<string> | null
): Promise<ExploradorRegistroFuente[]> {
  // En Externos nov–dic 2026 no hay carga oficial/preliminar aprobada (§4.4)
  if (clasifs?.includes('Externo') && esMesSinDatosExternos(2026, mes)) {
    return [];
  }

  // Para MOD pagada en mes M (D15), revisamos el mes M y M+1 (porque ej. ago JSON trae S31 pagada 2026-07-30)
  const mesesFuente = new Set<number>([mes]);
  if (mes >= 7 && mes <= 9) mesesFuente.add(mes + 1);

  const cargas = await Promise.all(
    Array.from(mesesFuente).map(async (m) => ({
      mesArchivo: m,
      items: await cargarUnificadaMes(m),
    }))
  );

  const out: ExploradorRegistroFuente[] = [];
  let hasHmEnUnificada = false;
  let hasIndEnUnificada = false;
  let modUsdEnUnificada = 0;

  for (const { mesArchivo, items } of cargas) {
    for (const r of items) {
      const cat = normalizarCategoriaOficial(r.tipo);
      const clasif = clasificarItemJson(r);
      if (clasifs && !clasifs.includes(clasif)) continue;

      const cta = String(r.cuenta_aux || 'Sin cuenta').trim() || 'Sin cuenta';
      if (proyectosSet && !proyectosSet.has(cta)) continue;

      // D15: Para MOD, manda el mes de la fecha de pago
      if (cat === 'Mano de Obra Directa') {
        const fechaPagoMes = r.fecha && /^\d{4}-\d{2}/.test(r.fecha) ? Number(r.fecha.slice(5, 7)) : mesArchivo;
        if (fechaPagoMes !== mes) continue;
        // En octubre unificada_octubre.json tiene solo 7 filas ($71) incompletas; se usa la nómina de octubre (D15)
        if (mes === 10) {
          modUsdEnUnificada += Number(r.total_usd) || 0;
          continue;
        }
        modUsdEnUnificada += Number(r.total_usd) || 0;
      } else {
        // Las demás categorías pertenecen al archivo del mes consultado
        if (mesArchivo !== mes) continue;
        if (cat === 'Horas Máquina') hasHmEnUnificada = true;
        if (cat === 'Costos Indirectos') hasIndEnUnificada = true;
      }

      const esNorm = esNormalizacionItem(r.ajuste);
      const totalUsd = Number(r.total_usd) || 0;
      if (totalUsd === 0) continue;

      out.push({
        id: `PRE-${mesArchivo}-${r.id}`,
        fecha: r.fecha || null,
        mes,
        documento: r.numero || r.oc || r.pedido || 'S/N',
        pedido: r.pedido || r.oc || null,
        cuentaAux: cta,
        proyectoNombre: getNombreProyecto(cta, r.datos_descripcion),
        categoria: cat,
        vozGasto: String(r.categoria || cat).trim() || cat,
        codigo: r.codigo || null,
        descripcion: String(r.descripcion || r.motivo || r.categoria || 'Sin descripción').trim(),
        unidad: r.unidad || null,
        cantidad: typeof r.cantidad === 'number' ? r.cantidad : null,
        precioUnitarioUsd: typeof r.precio_final === 'number' ? r.precio_final : typeof r.precio_dolar === 'number' ? r.precio_dolar : null,
        totalUsd,
        tipoLinea: esNorm ? 'Ajuste' : 'Normal',
        origen: 'Preliminar SIP',
        motivo: r.motivo || null,
        semana: r.semana ?? null,
        equipo: r.equipo || null,
        tipoEquipo: r.tipo_equipo || r.datos_tipo_equipo || null,
      });
    }
  }

  // En octubre 2026 `unificada_octubre.json` casi no trae MOD/HM/Indirectos.
  // Complementar desde las fuentes actuales existentes (MOD pagada oct + Matriz actual HM/Indirectos).
  const permiteExterno = !clasifs || clasifs.includes('Externo');
  if (permiteExterno && mes === 10) {
    if (modUsdEnUnificada < 1000) {
      const modOct = await cargarOctubreMod();
      for (const r of modOct) {
        const cta = r.cuentaAuxiliar || 'Sin cuenta';
        if (proyectosSet && !proyectosSet.has(cta)) continue;
        // D15: solo registros con fecha de pago en octubre (excluye semana 39 pagada 2026-09-24)
        const fecMes = r.fecha && /^\d{4}-\d{2}/.test(r.fecha) ? Number(r.fecha.slice(5, 7)) : 10;
        if (fecMes !== 10) continue;
        out.push({
          id: `PRE-MOD-10-${r.id}`,
          fecha: r.fecha,
          mes: 10,
          documento: `SEM-${r.semana}`,
          pedido: null,
          cuentaAux: cta,
          proyectoNombre: getNombreProyecto(cta, r.proyectoCorto),
          categoria: 'Mano de Obra Directa',
          vozGasto: `Semana ${r.semana}`,
          codigo: null,
          descripcion: `Nómina semanal (Semana ${r.semana})`,
          unidad: 'HH',
          cantidad: r.totalHoras,
          precioUnitarioUsd: r.tarifaHoraUsd,
          totalUsd: r.totalPagarUsd,
          tipoLinea: 'Normal',
          origen: 'Nómina Preliminar (D15)',
          motivo: r.sourceFile,
          semana: r.semana,
        });
      }
    }

    if (!hasHmEnUnificada || !hasIndEnUnificada) {
      for (const proj of Object.values(MATRIZ_REAL_PROYECTOS_MENSUAL_2026)) {
        const cta = proj.cuentaAuxiliar;
        if (proyectosSet && !proyectosSet.has(cta)) continue;
        const catMap = proj.byCategoriaMes?.[mes - 1];
        if (!catMap) continue;
        if (!hasHmEnUnificada && (catMap['Horas Maquina'] || 0) > 0) {
          out.push({
            id: `PRE-HM-10-${cta}`,
            fecha: '2026-10-31',
            mes: 10,
            documento: 'MATRIZ-HM-OCT',
            pedido: null,
            cuentaAux: cta,
            proyectoNombre: getNombreProyecto(cta, proj.descripcion),
            categoria: 'Horas Máquina',
            vozGasto: 'Horas Máquina',
            codigo: null,
            descripcion: 'Consolidado preliminar Horas Máquina',
            unidad: 'H',
            cantidad: null,
            precioUnitarioUsd: null,
            totalUsd: Number(catMap['Horas Maquina']) || 0,
            tipoLinea: 'Normal',
            origen: 'Matriz Preliminar',
            motivo: null,
          });
        }
        if (!hasIndEnUnificada && (catMap['Costos Indirectos'] || 0) > 0) {
          out.push({
            id: `PRE-IND-10-${cta}`,
            fecha: '2026-10-31',
            mes: 10,
            documento: 'MATRIZ-IND-OCT',
            pedido: null,
            cuentaAux: cta,
            proyectoNombre: getNombreProyecto(cta, proj.descripcion),
            categoria: 'Costos Indirectos',
            vozGasto: 'Prorrateo Costos Indirectos',
            codigo: null,
            descripcion: 'Costos Indirectos prorrateados',
            unidad: null,
            cantidad: null,
            precioUnitarioUsd: null,
            totalUsd: Number(catMap['Costos Indirectos']) || 0,
            tipoLinea: 'Normal',
            origen: 'Matriz Preliminar',
            motivo: null,
          });
        }
      }
    }
  }

  return out;
}

/**
 * Comparación interna (D22): contrasta el cálculo preliminar de `unificada_{mes}.json`
 * (más nómina D15 / matriz en octubre) contra `TABLA_PPT_DISTRIBUCION_2026` para
 * Externos julio–octubre 2026. No se usa para los totales oficiales del servicio central.
 */
export async function compararUnificadaVsTableroExternos(
  meses: number[] = [7, 8, 9, 10]
): Promise<ComparacionLineaBaseMes[]> {
  const mesesValidos = meses.filter((m) => m >= 7 && m <= 10);
  const comparaciones: ComparacionLineaBaseMes[] = [];

  const resultados = await Promise.all(
    mesesValidos.map(async (mes) => ({
      mes,
      regs: await obtenerRegistrosPreliminaresMes(mes, ['Externo'], null),
    }))
  );

  for (const { mes, regs } of resultados) {
    const porCatMes = emptyCatRecord();
    for (const r of regs) {
      if (r.tipoLinea === 'Ajuste') continue;
      porCatMes[r.categoria] += r.totalUsd;
    }
    const mesNombre = MESES_SIGMA.find((x) => x.num === mes)?.nombre || '';
    for (const cat of CATEGORIAS_OFICIALES) {
      const lb = getLineaBaseSec2(mes, cat);
      if (lb === null) continue;
      const unificadaUsd = round2(porCatMes[cat]);
      const dif = round2(unificadaUsd - lb);
      if (Math.abs(dif) >= 1) {
        comparaciones.push({
          mes,
          mesNombre,
          categoria: cat,
          servicioCentralUsd: unificadaUsd,
          lineaBaseSec2Usd: lb,
          diferenciaUsd: dif,
          nota:
            cat === 'Mano de Obra Directa'
              ? 'Comparación interna (D22): unificada_{mes}.json / nómina pagada (D15) frente a TABLA_PPT_DISTRIBUCION_2026.'
              : 'Comparación interna (D22): unificada_{mes}.json frente a TABLA_PPT_DISTRIBUCION_2026 (no usada en totales).',
        });
      }
    }
  }

  return comparaciones;
}

// ============================================================================
// Servicio principal: getCostos
// ============================================================================

export async function getCostos(params: ParametrosCostos): Promise<ResultadoCostosCentral> {
  const meses = resolverMesesPeriodo(params);
  const periodoLabel = formatearEtiquetaPeriodo(params, meses);
  const clasifs = mapClasificacionToMaster(params.clasificacion);
  const proyectosSet =
    params.proyectos.length > 0
      ? new Set(params.proyectos)
      : params.cuentaAuxiliar
      ? new Set([params.cuentaAuxiliar])
      : null;

  const mesesCerrados = meses.filter((m) => getEstadoCierreMes(params.anio, m) === 'cerrado');
  const mesesPrelim = meses.filter((m) => getEstadoCierreMes(params.anio, m) === 'preliminar');

  const estadoCierre: EstadoCierreMes | 'mixto' =
    mesesCerrados.length === meses.length
      ? 'cerrado'
      : mesesPrelim.length === meses.length
      ? 'preliminar'
      : 'mixto';

  const etiquetaEstado =
    estadoCierre === 'cerrado'
      ? 'Cerrado · Master Oficial'
      : estadoCierre === 'preliminar'
      ? 'Preliminar (uso interno)'
      : 'Mixto (Cerrado + Preliminar)';

  const esExternoSinDatos =
    params.tipoPeriodo === 'mes' &&
    (params.clasificacion === 'externos' || params.clasificacion === 'todas') &&
    esMesSinDatosExternos(params.anio, meses[0]) &&
    params.clasificacion === 'externos';

  if (esExternoSinDatos) {
    return {
      anio: params.anio,
      mesesConsultados: meses,
      periodoLabel,
      estadoCierre: 'preliminar',
      etiquetaEstado: 'Pendiente de carga',
      sinDatos: true,
      requiereSesionSupabase: false,
      mensajeEstado: `Pendiente de carga: ${periodoLabel} aún no cuenta con cierre ni registros oficiales de Proyectos Externos.`,
      advertencias: [],
      totalMesUsd: 0,
      totalAjusteUsd: 0,
      totalGeneralUsd: 0,
      totalAnteriorUsd: null,
      variacionTotalPct: null,
      porCategoria: CATEGORIAS_OFICIALES.map((cat) => ({
        categoria: cat,
        totalMesUsd: 0,
        ajusteNormalizacionUsd: 0,
        totalConAjusteUsd: 0,
        porcentajeParticipacion: 0,
        totalAnteriorUsd: null,
        variacionPct: null,
        lineaBaseSec2Usd: null,
        diferenciaVsSec2Usd: null,
      })),
      porProyecto: [],
      serieMensual: meses.map((m) => ({
        anio: params.anio,
        mes: m,
        mesCorto: MESES_SIGMA.find((x) => x.num === m)?.corto || '',
        mesNombre: MESES_SIGMA.find((x) => x.num === m)?.nombre || '',
        estadoCierre: 'preliminar',
        sinDatos: true,
        etiquetaEstado: 'Pendiente de carga',
        totalMesUsd: 0,
        ajusteUsd: 0,
        totalConAjusteUsd: 0,
        porCategoria: emptyCatRecord(),
      })),
      comparacionesSec2: [],
    };
  }

  let requiereSesionSupabase = false;
  const advertencias: string[] = [];

  // Acumuladores
  const catNormal = emptyCatRecord();
  const catAjuste = emptyCatRecord();
  const catAnterior = emptyCatRecord();
  const projMap = new Map<string, ResumenProyectoPeriodo>();
  const serieMap = new Map<number, ResumenMesSerie>();

  for (const m of meses) {
    const info = MESES_SIGMA.find((x) => x.num === m)!;
    const est = getEstadoCierreMes(params.anio, m);
    const sinDat = (params.clasificacion === 'externos') && esMesSinDatosExternos(params.anio, m);
    serieMap.set(m, {
      anio: params.anio,
      mes: m,
      mesCorto: info.corto,
      mesNombre: info.nombre,
      estadoCierre: est,
      sinDatos: sinDat,
      etiquetaEstado: sinDat
        ? 'Pendiente de carga'
        : est === 'cerrado'
        ? 'Cerrado'
        : 'Preliminar (uso interno)',
      totalMesUsd: 0,
      ajusteUsd: 0,
      totalConAjusteUsd: 0,
      porCategoria: emptyCatRecord(),
    });
  }

  const addProyectoMonto = (
    cta: string,
    clasif: string,
    mes: number,
    cat: CategoriaOficial,
    esAjusteNorm: boolean,
    monto: number
  ) => {
    let p = projMap.get(cta);
    if (!p) {
      p = {
        cuentaAux: cta,
        nombre: getNombreProyecto(cta),
        nombreCorto: NOMBRES_CORTOS_CUENTAS[cta] || getNombreProyecto(cta),
        clasificacion: clasif,
        totalMesUsd: 0,
        ajusteUsd: 0,
        totalConAjusteUsd: 0,
        porcentaje: 0,
        porMes: {},
        ajustePorMes: {},
        porCategoria: emptyCatRecord(),
        porMesCategoria: {},
      };
      projMap.set(cta, p);
    }
    if (esAjusteNorm) {
      p.ajusteUsd += monto;
      p.ajustePorMes![mes] = (p.ajustePorMes![mes] || 0) + monto;
    } else {
      p.totalMesUsd += monto;
      p.porCategoria[cat] += monto;
      const pmc = (p.porMesCategoria ||= {});
      const fila = (pmc[mes] ||= {});
      fila[cat] = (fila[cat] || 0) + monto;
    }
    p.totalConAjusteUsd += monto;
    p.porMes[mes] = (p.porMes[mes] || 0) + monto;
  };

  // 1. Procesar meses CERRADOS (Master Oficial en Supabase)
  if (mesesCerrados.length > 0) {
    const conSesion = await tieneSesionSupabase();
    if (!conSesion) {
      requiereSesionSupabase = true;
      advertencias.push(
        'Inicia sesión con Supabase Auth (correo y contraseña) para consultar las tablas oficiales sigma_oficial_* (2024 – junio 2026).'
      );
    } else {
      const [totMesRows, totCtaRows] = await Promise.all([
        cargarTotalesMesOficial(),
        cargarTotalesCuentaOficial(),
      ]);

      if (!totMesRows || !totCtaRows) {
        requiereSesionSupabase = true;
        advertencias.push(
          'No se encontró la carga oficial activa en Supabase o la sesión no tiene permisos.'
        );
      } else {
        const mesPrev = params.tipoPeriodo === 'mes' && meses[0] > 1 ? meses[0] - 1 : null;
        const mesesCerradosSet = new Set(mesesCerrados);

        // Si hay filtro por proyectos específico, los totales salen de totCtaRows;
        // si no hay filtro por proyectos, usamos totMesRows (100% idéntico a LINEA_BASE §12).
        if (proyectosSet) {
          for (const r of totCtaRows) {
            if (r.anio !== params.anio) continue;
            if (clasifs && !clasifs.includes(r.clasificacion)) continue;
            if (!proyectosSet.has(r.cuenta_aux)) continue;

            const esAjusteNorm =
              r.tipo_linea === 'Ajuste' || r.categoria === 'Ajuste (Normalización)';
            const cat: CategoriaOficial =
              r.categoria === 'Ajuste (Normalización)'
                ? 'Materiales Directos'
                : normalizarCategoriaOficial(r.categoria);

            if (mesPrev && r.mes === mesPrev && !esAjusteNorm) {
              catAnterior[cat] += r.total_usd;
            }
            if (!mesesCerradosSet.has(r.mes)) continue;

            const sMes = serieMap.get(r.mes)!;
            if (esAjusteNorm) {
              catAjuste[cat] += r.total_usd;
              sMes.ajusteUsd += r.total_usd;
            } else {
              catNormal[cat] += r.total_usd;
              sMes.totalMesUsd += r.total_usd;
              sMes.porCategoria[cat] += r.total_usd;
            }
            sMes.totalConAjusteUsd += r.total_usd;
            addProyectoMonto(r.cuenta_aux, r.clasificacion, r.mes, cat, esAjusteNorm, r.total_usd);
          }
        } else {
          for (const r of totMesRows) {
            if (r.anio !== params.anio) continue;
            if (clasifs && !clasifs.includes(r.clasificacion)) continue;

            const esAjusteNorm =
              r.tipo_linea === 'Ajuste' || r.categoria === 'Ajuste (Normalización)';
            const cat: CategoriaOficial =
              r.categoria === 'Ajuste (Normalización)'
                ? 'Materiales Directos'
                : normalizarCategoriaOficial(r.categoria);

            if (mesPrev && r.mes === mesPrev && !esAjusteNorm) {
              catAnterior[cat] += r.total_usd;
            }
            if (!mesesCerradosSet.has(r.mes)) continue;

            const sMes = serieMap.get(r.mes)!;
            if (esAjusteNorm) {
              catAjuste[cat] += r.total_usd;
              sMes.ajusteUsd += r.total_usd;
            } else {
              catNormal[cat] += r.total_usd;
              sMes.totalMesUsd += r.total_usd;
              sMes.porCategoria[cat] += r.total_usd;
            }
            sMes.totalConAjusteUsd += r.total_usd;
          }

          for (const r of totCtaRows) {
            if (r.anio !== params.anio || !mesesCerradosSet.has(r.mes)) continue;
            if (clasifs && !clasifs.includes(r.clasificacion)) continue;
            const esAjusteNorm =
              r.tipo_linea === 'Ajuste' || r.categoria === 'Ajuste (Normalización)';
            const cat: CategoriaOficial =
              r.categoria === 'Ajuste (Normalización)'
                ? 'Materiales Directos'
                : normalizarCategoriaOficial(r.categoria);
            addProyectoMonto(r.cuenta_aux, r.clasificacion, r.mes, cat, esAjusteNorm, r.total_usd);
          }
        }
      }
    }
  }

  // 2. Procesar meses PRELIMINARES (julio 2026 en adelante · D14 / D15 / D22)
  // D22: Para Externos jul–oct 2026, los totales provienen de TABLA_PPT_DISTRIBUCION_2026
  // marcados "Preliminar (uso interno)" sin usar unificada_{mes}.json (que queda solo
  // en compararUnificadaVsTableroExternos para comparación interna).
  // Noviembre y diciembre en Externos siguen como "Pendiente de carga".
  const comparacionesSec2: ComparacionLineaBaseMes[] = [];
  const categoriasPendientes = new Set<CategoriaOficial>();
  const categoriasConDatosPrelim = new Set<CategoriaOficial>();
  if (mesesPrelim.length > 0 && params.anio === 2026) {
    const mesPrev = params.tipoPeriodo === 'mes' && meses[0] > 1 ? meses[0] - 1 : null;
    const todosMesesACargar = new Set(mesesPrelim);
    if (mesPrev && getEstadoCierreMes(params.anio, mesPrev) === 'preliminar') {
      todosMesesACargar.add(mesPrev);
    }

    const incluyeExternos = params.clasificacion === 'externos' || params.clasificacion === 'todas';
    const incluyeNoExternos = params.clasificacion !== 'externos';

    // 2a. Externos julio 2026 en adelante (D23):
    // Decisión por categoría (nunca por mes completo):
    // - Para MOD, Horas Máquina y Costos Indirectos: si hay datos de ESA categoría en `sigma_preliminar_*`, se usan.
    //   Si no hay datos de esa categoría: en jul–oct se usa el Tablero (D22); desde noviembre queda "Pendiente de carga" (nunca 0).
    // - Materiales Directos y Servicios Directos conservan D22 en jul–oct; desde nov salen del SIP en vivo (D31).
    if (incluyeExternos) {
      const conSesion = await tieneSesionSupabase();
      const [prelimModRows, prelimItemRows] = conSesion
        ? await Promise.all([cargarPreliminarModAnio(params.anio), cargarPreliminarItemsAnio(params.anio)])
        : [[], []];

      for (const mes of todosMesesACargar) {
        if (mes < 7) continue;
        const esMesConsultado = mesesPrelim.includes(mes);
        const sMes = esMesConsultado ? serieMap.get(mes)! : null;
        const catTienePrelimDrive = new Set<CategoriaOficial>();

        // (i) MOD desde `sigma_preliminar_mod`
        const modMes = prelimModRows.filter(
          (r) => r.mes === mes && r.clasificacion === 'Externo' && (!proyectosSet || proyectosSet.has(r.cuenta_aux))
        );
        if (modMes.length > 0) {
          catTienePrelimDrive.add('Mano de Obra Directa');
          if (esMesConsultado) categoriasConDatosPrelim.add('Mano de Obra Directa');
          for (const r of modMes) {
            const monto = Number(r.total_usd) || 0;
            if (mesPrev && mes === mesPrev) catAnterior['Mano de Obra Directa'] += monto;
            if (esMesConsultado && sMes) {
              catNormal['Mano de Obra Directa'] += monto;
              sMes.totalMesUsd += monto;
              sMes.porCategoria['Mano de Obra Directa'] += monto;
              sMes.totalConAjusteUsd += monto;
              addProyectoMonto(r.cuenta_aux, 'Externo', mes, 'Mano de Obra Directa', false, monto);
            }
          }
        }

        // (ii) Horas Máquina y Costos Indirectos desde `sigma_preliminar_items` (por separado).
        // D31: desde noviembre 2026, Materiales y Servicios salen del SIP en vivo (preliminar) hasta que llegue el cierre.
        const catsItems: CategoriaOficial[] =
          mes >= 11
            ? ['Materiales Directos', 'Servicios Directos', 'Horas Máquina', 'Costos Indirectos']
            : ['Horas Máquina', 'Costos Indirectos'];
        for (const catItem of catsItems) {
          const rowsCat = prelimItemRows.filter(
            (r) =>
              r.mes === mes &&
              r.clasificacion === 'Externo' &&
              r.categoria === catItem &&
              (!proyectosSet || proyectosSet.has(r.cuenta_aux))
          );
          if (rowsCat.length > 0) {
            catTienePrelimDrive.add(catItem);
            if (esMesConsultado) categoriasConDatosPrelim.add(catItem);
            for (const r of rowsCat) {
              const monto = Number(r.total_usd) || 0;
              const esAj = r.tipo_linea === 'Ajuste';
              if (mesPrev && mes === mesPrev && !esAj) catAnterior[catItem] += monto;
              if (esMesConsultado && sMes) {
                if (esAj) {
                  catAjuste[catItem] += monto;
                  sMes.ajusteUsd += monto;
                } else {
                  catNormal[catItem] += monto;
                  sMes.totalMesUsd += monto;
                  sMes.porCategoria[catItem] += monto;
                }
                sMes.totalConAjusteUsd += monto;
                addProyectoMonto(r.cuenta_aux, 'Externo', mes, catItem, esAj, monto);
              }
            }
          }
        }

        // (iii) Respaldo independiente por categoría: jul–oct -> D22 (Tablero/Matriz); nov+ -> Pendiente de carga
        const categoriasParaFallback = CATEGORIAS_OFICIALES.filter((c) => !catTienePrelimDrive.has(c));
        if (mes >= 7 && mes <= 10) {
          if (esMesConsultado) {
            for (const c of categoriasParaFallback) categoriasConDatosPrelim.add(c);
          }
          if (!proyectosSet) {
            for (const cat of categoriasParaFallback) {
              const valTablero = getLineaBaseSec2(mes, cat) ?? 0;
              if (mesPrev && mes === mesPrev) catAnterior[cat] += valTablero;
              if (esMesConsultado && sMes) {
                catNormal[cat] += valTablero;
                sMes.totalMesUsd += valTablero;
                sMes.porCategoria[cat] += valTablero;
                sMes.totalConAjusteUsd += valTablero;
              }
            }
            if (esMesConsultado) {
              for (const proj of Object.values(MATRIZ_REAL_PROYECTOS_MENSUAL_2026)) {
                const catMap = proj.byCategoriaMes?.[mes - 1];
                if (!catMap) continue;
                for (const [rawCat, rawVal] of Object.entries(catMap)) {
                  const monto = Number(rawVal) || 0;
                  if (monto === 0) continue;
                  const cat = normalizarCategoriaOficial(rawCat);
                  if (!catTienePrelimDrive.has(cat)) {
                    addProyectoMonto(proj.cuentaAuxiliar, 'Externo', mes, cat, false, monto);
                  }
                }
              }
            }
          } else {
            for (const proj of Object.values(MATRIZ_REAL_PROYECTOS_MENSUAL_2026)) {
              if (!proyectosSet.has(proj.cuentaAuxiliar)) continue;
              const catMap = proj.byCategoriaMes?.[mes - 1];
              if (!catMap) continue;
              for (const [rawCat, rawVal] of Object.entries(catMap)) {
                const monto = Number(rawVal) || 0;
                if (monto === 0) continue;
                const cat = normalizarCategoriaOficial(rawCat);
                if (catTienePrelimDrive.has(cat)) continue;
                if (mesPrev && mes === mesPrev) catAnterior[cat] += monto;
                if (esMesConsultado && sMes) {
                  catNormal[cat] += monto;
                  sMes.totalMesUsd += monto;
                  sMes.porCategoria[cat] += monto;
                  sMes.totalConAjusteUsd += monto;
                  addProyectoMonto(proj.cuentaAuxiliar, 'Externo', mes, cat, false, monto);
                }
              }
            }
          }
        } else if (mes >= 11 && esMesConsultado) {
          const mesInfo = MESES_SIGMA.find((x) => x.num === mes);
          if (sMes) sMes.categoriasPendientes = [...categoriasParaFallback];
          for (const cat of categoriasParaFallback) {
            categoriasPendientes.add(cat);
            advertencias.push(`${cat} (${mesInfo?.nombre || mes} ${params.anio}): Pendiente de carga.`);
          }
        }
      }
    }

    // 2b. Clasificaciones no externas (Internos/OPEX/Admon) desde fuente preliminar actual
    if (incluyeNoExternos) {
      const clasifsNoExt = clasifs ?? CLASIFS_NO_EXTERNO;
      const resultadosNoExt = await Promise.all(
        Array.from(todosMesesACargar).map(async (m) => ({
          mes: m,
          regs: await obtenerRegistrosPreliminaresMes(m, clasifsNoExt, proyectosSet),
        }))
      );

      for (const { mes, regs } of resultadosNoExt) {
        const esMesConsultado = mesesPrelim.includes(mes);
        for (const r of regs) {
          const esAjusteNorm = r.tipoLinea === 'Ajuste';
          if (mesPrev && mes === mesPrev && !esAjusteNorm) {
            catAnterior[r.categoria] += r.totalUsd;
          }
          if (!esMesConsultado) continue;

          const sMes = serieMap.get(mes)!;
          if (esAjusteNorm) {
            catAjuste[r.categoria] += r.totalUsd;
            sMes.ajusteUsd += r.totalUsd;
          } else {
            catNormal[r.categoria] += r.totalUsd;
            sMes.totalMesUsd += r.totalUsd;
            sMes.porCategoria[r.categoria] += r.totalUsd;
          }
          sMes.totalConAjusteUsd += r.totalUsd;
          addProyectoMonto(
            r.cuentaAux,
            clasifsNoExt.length === 1 ? clasifsNoExt[0] : 'Interno',
            mes,
            r.categoria,
            esAjusteNorm,
            r.totalUsd
          );
        }
      }
    }

    // Si mesPrev era junio (cerrado) y el mes consultado es julio (preliminar), traer junio cerrado como anterior
    if (mesPrev === 6 && meses.length === 1 && meses[0] === 7) {
      const conSesion = await tieneSesionSupabase();
      if (conSesion) {
        const totMesRows = await cargarTotalesMesOficial();
        const totCtaRows = await cargarTotalesCuentaOficial();
        if (proyectosSet && totCtaRows) {
          for (const r of totCtaRows) {
            if (r.anio !== 2026 || r.mes !== 6) continue;
            if (clasifs && !clasifs.includes(r.clasificacion)) continue;
            if (!proyectosSet.has(r.cuenta_aux)) continue;
            const esAj = r.tipo_linea === 'Ajuste' || r.categoria === 'Ajuste (Normalización)';
            if (!esAj) catAnterior[normalizarCategoriaOficial(r.categoria)] += r.total_usd;
          }
        } else if (totMesRows) {
          for (const r of totMesRows) {
            if (r.anio !== 2026 || r.mes !== 6) continue;
            if (clasifs && !clasifs.includes(r.clasificacion)) continue;
            const esAj = r.tipo_linea === 'Ajuste' || r.categoria === 'Ajuste (Normalización)';
            if (!esAj) catAnterior[normalizarCategoriaOficial(r.categoria)] += r.total_usd;
          }
        }
      }
    }
  }

  if (comparacionesSec2.length > 0) {
    advertencias.push(
      `Se detectaron ${comparacionesSec2.length} diferencias entre la fuente preliminar (jul–oct) y la Línea Base §2 del Tablero (reportadas sin corregir, §1.9).`
    );
  }

  const totalMesUsd = round2(
    CATEGORIAS_OFICIALES.reduce((acc, c) => acc + catNormal[c], 0)
  );
  const totalAjusteUsd = round2(
    CATEGORIAS_OFICIALES.reduce((acc, c) => acc + catAjuste[c], 0)
  );
  const totalGeneralUsd = round2(totalMesUsd + totalAjusteUsd);

  const hasMesPrev = params.tipoPeriodo === 'mes' && meses[0] > 1;
  const totalAnteriorUsd = hasMesPrev
    ? round2(CATEGORIAS_OFICIALES.reduce((acc, c) => acc + catAnterior[c], 0))
    : null;
  // Si en el período hay categorías de Externos pendientes de carga, el total está incompleto:
  // no se calcula variación (compararía un mes parcial contra uno completo).
  const hayPendientesExternos = Array.from(categoriasPendientes).some((c) => !categoriasConDatosPrelim.has(c));
  const variacionTotalPct =
    !hayPendientesExternos && totalAnteriorUsd !== null && totalAnteriorUsd > 0
      ? ((totalMesUsd - totalAnteriorUsd) / totalAnteriorUsd) * 100
      : null;

  const porCategoria: ResumenCategoriaPeriodo[] = CATEGORIAS_OFICIALES.map((cat) => {
    const valMes = round2(catNormal[cat]);
    const valAj = round2(catAjuste[cat]);
    const valAnt = hasMesPrev ? round2(catAnterior[cat]) : null;
    const catIncompleta = categoriasPendientes.has(cat) && !categoriasConDatosPrelim.has(cat);
    const varPct = !catIncompleta && valAnt !== null && valAnt > 0 ? ((valMes - valAnt) / valAnt) * 100 : null;

    let lbSec2: number | null = null;
    if (
      !proyectosSet &&
      params.anio === 2026 &&
      params.clasificacion === 'externos' &&
      mesesPrelim.some((m) => m >= 7 && m <= 10) &&
      mesesCerrados.length === 0
    ) {
      const sumLb = mesesPrelim
        .map((m) => getLineaBaseSec2(m, cat))
        .filter((v): v is number => v !== null);
      if (sumLb.length > 0) lbSec2 = round2(sumLb.reduce((a, b) => a + b, 0));
    }

    return {
      categoria: cat,
      totalMesUsd: valMes,
      ajusteNormalizacionUsd: valAj,
      totalConAjusteUsd: round2(valMes + valAj),
      porcentajeParticipacion: totalMesUsd > 0 ? (valMes / totalMesUsd) * 100 : 0,
      totalAnteriorUsd: valAnt,
      variacionPct: varPct,
      lineaBaseSec2Usd: lbSec2,
      diferenciaVsSec2Usd: lbSec2 !== null ? round2(valMes - lbSec2) : null,
      pendienteCarga:
        mesesCerrados.length === 0 &&
        valMes === 0 &&
        valAj === 0 &&
        categoriasPendientes.has(cat) &&
        !categoriasConDatosPrelim.has(cat),
    };
  });

  const porProyecto = Array.from(projMap.values())
    .map((p) => ({
      ...p,
      totalMesUsd: round2(p.totalMesUsd),
      ajusteUsd: round2(p.ajusteUsd),
      totalConAjusteUsd: round2(p.totalConAjusteUsd),
      porcentaje: totalMesUsd > 0 ? (p.totalMesUsd / totalMesUsd) * 100 : 0,
    }))
    .sort((a, b) => b.totalMesUsd - a.totalMesUsd);

  const serieMensual = meses.map((m) => {
    const s = serieMap.get(m)!;
    return {
      ...s,
      totalMesUsd: round2(s.totalMesUsd),
      ajusteUsd: round2(s.ajusteUsd),
      totalConAjusteUsd: round2(s.totalConAjusteUsd),
    };
  });

  return {
    anio: params.anio,
    mesesConsultados: meses,
    periodoLabel,
    estadoCierre,
    etiquetaEstado,
    sinDatos: false,
    requiereSesionSupabase,
    mensajeEstado: requiereSesionSupabase
      ? 'Inicia sesión con Supabase Auth para visualizar las cifras oficiales cerradas (2024 – junio 2026).'
      : null,
    advertencias,
    totalMesUsd,
    totalAjusteUsd,
    totalGeneralUsd,
    totalAnteriorUsd,
    variacionTotalPct,
    porCategoria,
    porProyecto,
    serieMensual,
    comparacionesSec2,
  };
}

// ============================================================================
// Explorador de Detalle (§5) · Carga jerárquica y regla de cuadre
// ============================================================================

export async function getDetalleExplorador(query: ExploradorQuery): Promise<ExploradorResultado> {
  const { filtros, categoria, agruparPor, incluirAjustes = false, filtroProyectoCuenta, busqueda } = query;
  const meses = resolverMesesPeriodo(filtros);
  const mesesColumnas = meses.map((m) => {
    const info = MESES_SIGMA.find((x) => x.num === m)!;
    return { mes: m, corto: info.corto, nombre: info.nombre };
  });

  const clasifs = mapClasificacionToMaster(filtros.clasificacion);
  const proyectosEfectivos = filtroProyectoCuenta
    ? [filtroProyectoCuenta]
    : filtros.proyectos.length > 0
    ? filtros.proyectos
    : filtros.cuentaAuxiliar
    ? [filtros.cuentaAuxiliar]
    : [];
  const proyectosSet = proyectosEfectivos.length > 0 ? new Set(proyectosEfectivos) : null;

  const mesesCerrados = meses.filter((m) => getEstadoCierreMes(filtros.anio, m) === 'cerrado');
  const mesesPrelim = meses.filter((m) => getEstadoCierreMes(filtros.anio, m) === 'preliminar');

  const estadoCierre: EstadoCierreMes | 'mixto' =
    mesesCerrados.length === meses.length
      ? 'cerrado'
      : mesesPrelim.length === meses.length
      ? 'preliminar'
      : 'mixto';

  const etiquetaEstado =
    estadoCierre === 'cerrado'
      ? 'Cerrado · Master Oficial'
      : estadoCierre === 'preliminar'
      ? 'Preliminar (uso interno)'
      : 'Mixto (Cerrado + Preliminar)';

  // Calcular total origen desde el mismo servicio central para garantizar regla de cuadre
  const resumenOrigen = await getCostos({
    ...filtros,
    proyectos: proyectosEfectivos,
  });

  if (resumenOrigen.requiereSesionSupabase && mesesCerrados.length > 0 && mesesPrelim.length === 0) {
    return {
      categoria,
      agruparPor,
      mesesColumnas,
      nodos: [],
      registrosFuentePlanos: [],
      totalOrigenUsd: 0,
      totalMesDetalleUsd: 0,
      totalAjusteDetalleUsd: 0,
      sumaDetalleUsd: 0,
      diferenciaCuadreUsd: 0,
      cuadra: true,
      estadoCierre,
      etiquetaEstado,
      requiereSesionSupabase: true,
      mensajeEstado: resumenOrigen.mensajeEstado,
    };
  }

  const registros: ExploradorRegistroFuente[] = [];

  // 1. Ítems cerrados desde Supabase (`sigma_oficial_items`)
  if (mesesCerrados.length > 0 && !resumenOrigen.requiereSesionSupabase) {
    const cuentaUnica = proyectosEfectivos.length === 1 ? proyectosEfectivos[0] : undefined;
    const rows = await cargarItemsOficial(filtros.anio, mesesCerrados, clasifs, categoria, cuentaUnica);
    for (const r of rows) {
      const cta = r.cuenta_aux || 'Sin cuenta';
      if (proyectosSet && !proyectosSet.has(cta)) continue;
      const esAjNorm = r.tipo_linea === 'Ajuste' || r.categoria === 'Ajuste (Normalización)';
      if (!incluirAjustes && esAjNorm) continue;

      registros.push({
        id: `OF-${r.id}`,
        fecha: r.fecha,
        mes: r.mes,
        documento: r.vale || r.pedido || (r.semana ? `SEM-${r.semana}` : 'OFICIAL'),
        pedido: r.pedido,
        cuentaAux: cta,
        proyectoNombre: getNombreProyecto(cta, r.cuenta_descripcion),
        categoria,
        vozGasto:
          r.tipo_linea === 'Ajuste de conciliación'
            ? 'Ajuste de conciliación (D16)'
            : esAjNorm
            ? 'Normalización (Ajuste D13)'
            : (r.voz_gasto || categoria).trim(),
        codigo: r.codigo,
        descripcion:
          (r.descripcion || r.motivo || r.voz_gasto || r.equipo || 'Registro oficial').trim(),
        unidad: r.unidad,
        cantidad: r.cantidad,
        precioUnitarioUsd: r.precio_final ?? r.precio_usd,
        totalUsd: r.total_usd,
        tipoLinea: esAjNorm ? 'Ajuste' : r.tipo_linea,
        origen: r.origen,
        motivo: r.motivo,
        semana: r.semana,
        equipo: r.equipo,
        tipoEquipo: r.tipo_equipo,
      });
    }
  }

  // 2. Registros preliminares (julio 2026 en adelante)
  if (mesesPrelim.length > 0 && filtros.anio >= 2026) {
    const conSesion = await tieneSesionSupabase();
    let cargadosDesdePrelimDrive = false;

    if (conSesion && CATEGORIAS_DESDE_PRELIMINAR_DRIVE.has(categoria)) {
      if (categoria === 'Mano de Obra Directa') {
        const modRows = await cargarPreliminarModAnio(filtros.anio);
        const filtrados = modRows.filter(
          (r) =>
            mesesPrelim.includes(r.mes) &&
            (!clasifs || clasifs.includes(r.clasificacion)) &&
            (!proyectosSet || proyectosSet.has(r.cuenta_aux))
        );
        if (filtrados.length > 0) {
          cargadosDesdePrelimDrive = true;
          for (const r of filtrados) {
            registros.push({
              id: `PRE-MOD-${r.id}`,
              fecha: `${r.anio}-${String(r.mes).padStart(2, '0')}-01`,
              mes: r.mes,
              documento: r.semana ? `SEM-${r.semana}` : 'NOMINA',
              pedido: null,
              cuentaAux: r.cuenta_aux,
              proyectoNombre: getNombreProyecto(r.cuenta_aux),
              categoria: 'Mano de Obra Directa',
              vozGasto: r.semana ? `Semana ${r.semana}` : 'MOD Pagada (Drive)',
              codigo: null,
              descripcion: `Nómina pagada (${r.trabajadores_distintos} trabajadores · ${r.registros} reg.)`,
              unidad: 'h',
              cantidad: r.horas,
              precioUnitarioUsd: r.horas > 0 ? round2(r.total_usd / r.horas) : null,
              totalUsd: r.total_usd,
              tipoLinea: 'Normal',
              origen: r.fuente,
              motivo: null,
              semana: r.semana,
              equipo: null,
              tipoEquipo: null,
            });
          }
        }
      } else {
        const itemRows = await cargarPreliminarItemsAnio(filtros.anio);
        const filtrados = itemRows.filter(
          (r) =>
            r.categoria === categoria &&
            mesesPrelim.includes(r.mes) &&
            (!clasifs || clasifs.includes(r.clasificacion)) &&
            (!proyectosSet || proyectosSet.has(r.cuenta_aux))
        );
        if (filtrados.length > 0) {
          cargadosDesdePrelimDrive = true;
          for (const r of filtrados) {
            if (!incluirAjustes && r.tipo_linea === 'Ajuste') continue;
            registros.push({
              id: `PRE-IT-${r.id}`,
              fecha: r.fecha,
              mes: r.mes,
              documento: r.vale || r.pedido || r.codigo_equipo || 'DRIVE',
              pedido: r.pedido,
              cuentaAux: r.cuenta_aux,
              proyectoNombre: getNombreProyecto(r.cuenta_aux),
              categoria: r.categoria,
              vozGasto: (r.voz_gasto || r.categoria).trim(),
              codigo: r.codigo,
              descripcion: (r.descripcion || r.equipo || r.categoria).trim(),
              unidad: r.unidad,
              cantidad: r.cantidad,
              precioUnitarioUsd: r.precio_usd,
              totalUsd: r.total_usd,
              tipoLinea: r.tipo_linea,
              origen: r.fuente,
              motivo: null,
              semana: null,
              equipo: r.equipo,
              tipoEquipo: r.tipo_equipo,
            });
          }
        }
      }
    }

    // D31: desde noviembre, Materiales y Servicios de Externos salen de los vales del SIP en vivo
    // (`sigma_preliminar_items`), igual que en getCostos, para que el detalle sume lo mismo que los totales.
    const mesesD31 = new Set<number>();
    const incluyeExtD31 = !clasifs || clasifs.includes('Externo');
    if (
      !cargadosDesdePrelimDrive &&
      filtros.anio === 2026 &&
      incluyeExtD31 &&
      (categoria === 'Materiales Directos' || categoria === 'Servicios Directos') &&
      mesesPrelim.some((m) => m >= 11)
    ) {
      for (const m of mesesPrelim) if (m >= 11) mesesD31.add(m);
      if (conSesion) {
        const itemRows = await cargarPreliminarItemsAnio(filtros.anio);
        for (const r of itemRows) {
          if (
            r.categoria !== categoria ||
            !mesesD31.has(r.mes) ||
            r.clasificacion !== 'Externo' ||
            (proyectosSet && !proyectosSet.has(r.cuenta_aux))
          )
            continue;
          if (!incluirAjustes && r.tipo_linea === 'Ajuste') continue;
          registros.push({
            id: `PRE-IT-${r.id}`,
            fecha: r.fecha,
            mes: r.mes,
            documento: r.vale || r.pedido || r.codigo_equipo || 'SIP',
            pedido: r.pedido,
            cuentaAux: r.cuenta_aux,
            proyectoNombre: getNombreProyecto(r.cuenta_aux),
            categoria: r.categoria,
            vozGasto: (r.voz_gasto || r.categoria).trim(),
            codigo: r.codigo,
            descripcion: (r.descripcion || r.equipo || r.categoria).trim(),
            unidad: r.unidad,
            cantidad: r.cantidad,
            precioUnitarioUsd: r.precio_usd,
            totalUsd: r.total_usd,
            tipoLinea: r.tipo_linea,
            origen: r.fuente,
            motivo: null,
            semana: null,
            equipo: r.equipo,
            tipoEquipo: r.tipo_equipo,
          });
        }
      }
    }

    if (!cargadosDesdePrelimDrive && filtros.anio === 2026) {
      const clasifsSinExt = (clasifs ?? ['Externo', ...CLASIFS_NO_EXTERNO]).filter((c) => c !== 'Externo');
      const prelimPorMes = await Promise.all(
        mesesPrelim.map((m) =>
          mesesD31.has(m)
            ? clasifsSinExt.length > 0
              ? obtenerRegistrosPreliminaresMes(m, clasifsSinExt, proyectosSet)
              : Promise.resolve([] as ExploradorRegistroFuente[])
            : obtenerRegistrosPreliminaresMes(m, clasifs, proyectosSet)
        )
      );
      for (const lista of prelimPorMes) {
        for (const r of lista) {
          if (r.categoria !== categoria) continue;
          if (!incluirAjustes && r.tipoLinea === 'Ajuste') continue;
          registros.push(r);
        }
      }
    }
  }

  // Cierre oficial (D22): en julio–octubre 2026 Materiales y Servicios de Externos son los montos de la
  // presentación de cierre, que salieron del análisis y de corregir imputaciones. Cada proyecto se lleva a su
  // monto oficial con una línea de corrección dentro del mismo proyecto (los vales del SIP quedan como detalle).
  if (
    filtros.anio === 2026 &&
    (categoria === 'Materiales Directos' || categoria === 'Servicios Directos') &&
    (filtros.clasificacion === 'externos' || filtros.clasificacion === 'todas')
  ) {
    const claveMatriz = categoria === 'Materiales Directos' ? 'Materiales Directos' : 'Servicios';
    for (const mes of mesesPrelim) {
      if (mes < 7 || mes > 10) continue;
      const sMesOrigen = resumenOrigen.serieMensual.find((x) => x.mes === mes);
      if (!sMesOrigen || sMesOrigen.sinDatos) continue;
      const info = MESES_SIGMA.find((x) => x.num === mes);
      const fechaFin = `2026-${String(mes).padStart(2, '0')}-${String(new Date(Date.UTC(2026, mes, 0)).getUTCDate()).padStart(2, '0')}`;
      const lineaCierre = (cuentaAux: string, monto: number, voz: string, descripcion: string) =>
        registros.push({
          id: `CIERRE-${mes}-${categoria}-${cuentaAux}`,
          fecha: fechaFin,
          mes,
          documento: `CIERRE ${String(info?.nombre || mes).toUpperCase()}`,
          pedido: null,
          cuentaAux,
          proyectoNombre: getNombreProyecto(cuentaAux),
          categoria,
          vozGasto: voz,
          codigo: null,
          descripcion,
          unidad: null,
          cantidad: null,
          precioUnitarioUsd: null,
          totalUsd: round2(monto),
          tipoLinea: 'Normal',
          origen: 'Presentación de cierre (D22)',
          motivo: 'Análisis de cierre y corrección de imputaciones',
          semana: null,
          equipo: null,
          tipoEquipo: null,
        });

      // Monto oficial por proyecto (matriz de la presentación) frente a lo que traen los vales
      const detallePorProyecto = new Map<string, number>();
      for (const r of registros) {
        if (r.mes !== mes || r.tipoLinea === 'Ajuste') continue;
        detallePorProyecto.set(r.cuentaAux, (detallePorProyecto.get(r.cuentaAux) || 0) + (Number(r.totalUsd) || 0));
      }
      const oficialPorProyecto = new Map<string, number>();
      for (const proj of Object.values(MATRIZ_REAL_PROYECTOS_MENSUAL_2026)) {
        if (proyectosSet && !proyectosSet.has(proj.cuentaAuxiliar)) continue;
        const v = Number(proj.byCategoriaMes?.[mes - 1]?.[claveMatriz] || 0);
        if (v !== 0) oficialPorProyecto.set(proj.cuentaAuxiliar, v);
      }
      const cuentas = new Set<string>([...oficialPorProyecto.keys(), ...detallePorProyecto.keys()]);
      for (const cta of cuentas) {
        if (!cta.startsWith('TTE-C-')) continue;
        const dif = (oficialPorProyecto.get(cta) || 0) - (detallePorProyecto.get(cta) || 0);
        if (Math.abs(dif) < 1) continue;
        lineaCierre(
          cta,
          dif,
          'Corrección de imputación (cierre)',
          `Correcciones de imputación del análisis de cierre de ${info?.nombre || mes}: lleva el proyecto al monto de la presentación oficial`
        );
      }

      // Si el cuadro por categoría de la presentación no suma lo mismo que su matriz por proyecto,
      // la diferencia queda en una línea propia (no se reparte a ningún proyecto).
      const totalDetalleMes = registros
        .filter((r) => r.mes === mes && r.tipoLinea !== 'Ajuste')
        .reduce((acc, r) => acc + (Number(r.totalUsd) || 0), 0);
      const oficialMes = Number(sMesOrigen.porCategoria[categoria] || 0);
      const residual = round2(oficialMes - totalDetalleMes);
      if (!proyectosSet && Math.abs(residual) >= 1) {
        lineaCierre(
          'CIERRE-CATEGORIA',
          residual,
          'Diferencia cuadro por categoría vs. matriz por proyecto',
          `En la presentación de ${info?.nombre || mes}, el total de ${categoria} del cuadro por categoría no coincide con la suma de su matriz por proyecto`
        );
      }
    }
  }

  // Totales antes de filtro de búsqueda textual (para regla de cuadre contra origen)
  let totalMesSinFiltro = 0;
  let totalAjusteSinFiltro = 0;
  for (const r of registros) {
    if (r.tipoLinea === 'Ajuste') totalAjusteSinFiltro += r.totalUsd;
    else totalMesSinFiltro += r.totalUsd;
  }

  const catResumen = resumenOrigen.porCategoria.find((c) => c.categoria === categoria);
  const totalOrigenUsd =
    query.montoOrigenEsperado !== undefined
      ? round2(query.montoOrigenEsperado)
      : incluirAjustes
      ? round2(catResumen?.totalConAjusteUsd || 0)
      : round2(catResumen?.totalMesUsd || 0);

  // Filtro de búsqueda textual dentro del panel
  const q = (busqueda || '').trim().toLowerCase();
  const registrosFiltrados = q
    ? registros.filter(
        (r) =>
          r.cuentaAux.toLowerCase().includes(q) ||
          r.proyectoNombre.toLowerCase().includes(q) ||
          r.vozGasto.toLowerCase().includes(q) ||
          (r.codigo || '').toLowerCase().includes(q) ||
          r.descripcion.toLowerCase().includes(q) ||
          r.documento.toLowerCase().includes(q)
      )
    : registros;

  // Construcción jerárquica según "Agrupar por" (§5)
  const sumaFiltrada = registrosFiltrados.reduce((s, r) => s + r.totalUsd, 0);
  const denomPct = Math.abs(sumaFiltrada) > 0.01 ? sumaFiltrada : 1;

  const getNivel1Info = (r: ExploradorRegistroFuente) => {
    if (agruparPor === 'voz_gasto') {
      return { clave: r.vozGasto, titulo: r.vozGasto, subtitulo: undefined };
    }
    if (agruparPor === 'item') {
      const clave = r.codigo ? `${r.codigo} · ${r.descripcion}` : r.descripcion;
      return { clave, titulo: r.descripcion, subtitulo: r.codigo || r.vozGasto };
    }
    return {
      clave: r.cuentaAux,
      titulo: `${r.cuentaAux} · ${r.proyectoNombre}`,
      subtitulo: r.proyectoNombre,
    };
  };

  const getNivel2Info = (r: ExploradorRegistroFuente) => {
    if (agruparPor === 'voz_gasto') {
      return { clave: r.cuentaAux, titulo: `${r.cuentaAux} · ${r.proyectoNombre}` };
    }
    if (agruparPor === 'item') {
      return { clave: r.cuentaAux, titulo: `${r.cuentaAux} · ${r.proyectoNombre}` };
    }
    // Por proyecto (default): Nivel 2 depende de categoría (§5)
    if (categoria === 'Mano de Obra Directa') {
      const semLabel = r.semana ? `Semana ${r.semana}` : r.vozGasto;
      return { clave: semLabel, titulo: semLabel };
    }
    if (categoria === 'Horas Máquina') {
      const eqLabel = r.tipoEquipo || r.equipo || r.vozGasto;
      return { clave: eqLabel, titulo: eqLabel };
    }
    return { clave: r.vozGasto, titulo: r.vozGasto };
  };

  interface N2Acc {
    id: string;
    clave: string;
    titulo: string;
    totalUsd: number;
    porMes: Record<number, number>;
    itemsMap: Map<string, ExploradorNodoNivel3>;
    registrosFuente: ExploradorRegistroFuente[];
  }

  interface N1Acc {
    id: string;
    clave: string;
    titulo: string;
    subtitulo?: string;
    totalUsd: number;
    porMes: Record<number, number>;
    hijosMap: Map<string, N2Acc>;
  }

  const n1Map = new Map<string, N1Acc>();

  for (const r of registrosFiltrados) {
    const n1Info = getNivel1Info(r);
    let n1 = n1Map.get(n1Info.clave);
    if (!n1) {
      n1 = {
        id: `n1:${n1Info.clave}`,
        clave: n1Info.clave,
        titulo: n1Info.titulo,
        subtitulo: n1Info.subtitulo,
        totalUsd: 0,
        porMes: {},
        hijosMap: new Map(),
      };
      n1Map.set(n1Info.clave, n1);
    }
    n1.totalUsd += r.totalUsd;
    n1.porMes[r.mes] = (n1.porMes[r.mes] || 0) + r.totalUsd;

    const n2Info = getNivel2Info(r);
    let n2 = n1.hijosMap.get(n2Info.clave);
    if (!n2) {
      n2 = {
        id: `n2:${n1Info.clave}|${n2Info.clave}`,
        clave: n2Info.clave,
        titulo: n2Info.titulo,
        totalUsd: 0,
        porMes: {},
        itemsMap: new Map(),
        registrosFuente: [],
      };
      n1.hijosMap.set(n2Info.clave, n2);
    }
    n2.totalUsd += r.totalUsd;
    n2.porMes[r.mes] = (n2.porMes[r.mes] || 0) + r.totalUsd;
    n2.registrosFuente.push(r);

    const n3Clave = `${r.codigo || ''}|${r.descripcion}|${r.unidad || ''}`;
    let n3 = n2.itemsMap.get(n3Clave);
    if (!n3) {
      n3 = {
        id: `n3:${n1Info.clave}|${n2Info.clave}|${n3Clave}`,
        codigo: r.codigo,
        descripcion: r.descripcion,
        unidad: r.unidad,
        cantidad: r.cantidad !== null ? 0 : null,
        precioUnitarioUsd: r.precioUnitarioUsd,
        totalUsd: 0,
        porMes: {},
        registrosCount: 0,
        registrosFuente: [],
      };
      n2.itemsMap.set(n3Clave, n3);
    }
    if (r.cantidad !== null) {
      n3.cantidad = (n3.cantidad ?? 0) + r.cantidad;
    }
    n3.totalUsd += r.totalUsd;
    n3.porMes[r.mes] = (n3.porMes[r.mes] || 0) + r.totalUsd;
    n3.registrosCount += 1;
    n3.registrosFuente.push(r);
  }

  // Ordenar de mayor a menor en cada nivel (§5)
  const nodos: ExploradorNodoNivel1[] = Array.from(n1Map.values())
    .map((n1) => ({
      id: n1.id,
      clave: n1.clave,
      titulo: n1.titulo,
      subtitulo: n1.subtitulo,
      totalUsd: round2(n1.totalUsd),
      porcentaje: (n1.totalUsd / denomPct) * 100,
      porMes: n1.porMes,
      hijos: Array.from(n1.hijosMap.values())
        .map((n2) => ({
          id: n2.id,
          clave: n2.clave,
          titulo: n2.titulo,
          totalUsd: round2(n2.totalUsd),
          porcentaje: (n2.totalUsd / denomPct) * 100,
          porMes: n2.porMes,
          registrosFuente: n2.registrosFuente.sort((a, b) => b.totalUsd - a.totalUsd),
          items: Array.from(n2.itemsMap.values())
            .map((it) => ({
              ...it,
              totalUsd: round2(it.totalUsd),
              precioUnitarioUsd:
                it.cantidad && it.cantidad > 0
                  ? round2(it.totalUsd / it.cantidad)
                  : it.precioUnitarioUsd,
              registrosFuente: it.registrosFuente.sort((a, b) => b.totalUsd - a.totalUsd),
            }))
            .sort((a, b) => b.totalUsd - a.totalUsd),
        }))
        .sort((a, b) => b.totalUsd - a.totalUsd),
    }))
    .sort((a, b) => b.totalUsd - a.totalUsd);

  const sumaDetalleUsd = round2(
    incluirAjustes ? totalMesSinFiltro + totalAjusteSinFiltro : totalMesSinFiltro
  );
  const diferenciaCuadreUsd = round2(totalOrigenUsd - sumaDetalleUsd);

  return {
    categoria,
    agruparPor,
    mesesColumnas,
    nodos,
    registrosFuentePlanos: registrosFiltrados.sort((a, b) => b.totalUsd - a.totalUsd),
    totalOrigenUsd,
    totalMesDetalleUsd: round2(totalMesSinFiltro),
    totalAjusteDetalleUsd: round2(totalAjusteSinFiltro),
    sumaDetalleUsd,
    diferenciaCuadreUsd,
    cuadra: Math.abs(diferenciaCuadreUsd) < 1,
    estadoCierre,
    etiquetaEstado,
    requiereSesionSupabase: false,
    mensajeEstado: null,
  };
}
