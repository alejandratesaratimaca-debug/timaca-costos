/**
 * SIGMA · Servicio de Horas Máquina — Solo lectura (Etapa 5B · CONTEXTO §7.5)
 *
 * Fuentes de datos (sin crear tablas nuevas ni modificar costosCentralService.ts):
 * - 2024 a junio 2026 (Cerrado · Master congelado):
 *   Lee `sigma_oficial_items` (carga activa, categoria = 'Horas Máquina')
 *   y `sigma_oficial_mod_hm` (horas por tipo de equipo/cuenta y semana).
 *   Si `sigma_oficial_items` no trae código de equipo, tarifa u horas por equipo,
 *   se dejan como `null` para mostrar "Información no disponible" (nunca se inventan
 *   ni se completan con otra fuente).
 * - Desde julio 2026 (Preliminar · Etapa 2B):
 *   Lee `sigma_preliminar_items` (filas con categoria = 'Horas Máquina', que traen
 *   zona, equipo, codigo_equipo, tipo_equipo, tarifa, total_usd y horas/cantidad).
 *   Meses sin carga quedan marcados con `sinDatos = true` ("Pendiente de carga", nunca 0).
 *
 * Conciliación:
 * - Compara los totales mensuales de HM contra `getCostos()` de `costosCentralService.ts`
 *   (solo lectura) y reporta cualquier diferencia sin corregirla en silencio (§1.9).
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

export const TIPOS_EQUIPO_HM = [
  'Camiones',
  'Chutos',
  'Equipos especiales',
  'Grúas',
  'Montacargas',
] as const;

export type TipoEquipoOficialHM = (typeof TIPOS_EQUIPO_HM)[number];
export type TipoEquipoHM = TipoEquipoOficialHM | 'Otros / Sin clasificar';

export const TODOS_TIPOS_EQUIPO_HM: TipoEquipoHM[] = [
  ...TIPOS_EQUIPO_HM,
  'Otros / Sin clasificar',
];

export const ZONAS_HM_PRINCIPALES = [
  'Briquetas',
  'PMH',
  'Macagua/Tocoma',
] as const;

export type ValidacionEstadoHM = 'cuadra' | 'diferencia' | 'sin_datos';

export interface RegistroHM {
  id: string;
  anio: number;
  mes: number;
  mesCorto: string;
  fecha: string | null;
  semana: number | null;
  clasificacion: string;
  cuentaAux: string;
  proyectoNombre: string;
  proyectoNombreCorto: string;
  zona: string;
  zonaOriginal: string | null;
  codigoEquipo: string | null;
  equipo: string;
  tipoEquipo: TipoEquipoHM;
  tipoEquipoOriginal: string | null;
  tarifaUsd: number | null;
  horas: number | null;
  totalUsd: number;
  esperadoUsd: number | null;
  diferenciaValidacionUsd: number | null;
  tieneDiferenciaValidacion: boolean;
  validacionEstado: ValidacionEstadoHM;
  esAjuste: boolean;
  tipoLinea: string;
  origen: 'Master Oficial' | 'Preliminar Drive';
  estadoCierre: EstadoCierreMes;
  vale: string | null;
  area: string | null;
  actividad: string | null;
  descripcion: string | null;
}

export interface ResumenEquipoProyectoHM {
  cuentaAux: string;
  nombreProyecto: string;
  nombreCorto: string;
  clasificacion: string;
  zonas: string[];
  horas: number | null;
  totalUsd: number;
  esperadoUsd: number | null;
  diferenciaValidacionUsd: number | null;
  tieneDiferenciaValidacion: boolean;
  registrosCount: number;
  registros: RegistroHM[];
}

export interface ResumenEquipoHM {
  equipoKey: string;
  codigoEquipo: string | null;
  equipo: string;
  tipoEquipo: TipoEquipoHM;
  tipoEquipoOriginal: string | null;
  zonas: string[];
  tarifaUsd: number | null;
  tarifaMultiple: boolean;
  tarifasDistintas: number[];
  horas: number | null;
  totalUsd: number;
  esperadoUsd: number | null;
  diferenciaValidacionUsd: number | null;
  tieneDiferenciaValidacion: boolean;
  validacionEstado: ValidacionEstadoHM;
  registrosCount: number;
  registrosConDiferencia: number;
  proyectosCount: number;
  proyectos: ResumenEquipoProyectoHM[];
}

export interface ResumenProyectoHM {
  cuentaAux: string;
  nombre: string;
  nombreCorto: string;
  clasificacion: string;
  zonas: string[];
  equiposCount: number;
  horas: number | null;
  totalUsd: number;
  ajusteUsd: number;
  porcentaje: number;
  registrosCount: number;
  registrosConDiferencia: number;
}

export interface DistribucionMensualHM {
  anio: number;
  mes: number;
  mesCorto: string;
  mesNombre: string;
  estadoCierre: EstadoCierreMes;
  sinDatos: boolean;
  etiquetaEstado: string;
  totalUsd: number;
  ajusteUsd: number;
  horas: number | null;
  porTipoUsd: Record<TipoEquipoHM, number>;
  porTipoHoras: Record<TipoEquipoHM, number | null>;
  registrosCount: number;
}

export interface ConciliacionMensualHM {
  mes: number;
  mesCorto: string;
  mesNombre: string;
  estadoCierre: EstadoCierreMes;
  horasMaquinaUsd: number;
  servicioCentralUsd: number | null;
  diferenciaUsd: number | null;
  cuadra: boolean;
  sinDatosHM: boolean;
  sinDatosCentral: boolean;
  nota: string;
}

export interface ResumenOtrosSinClasificarHM {
  equiposCount: number;
  registrosCount: number;
  totalUsd: number;
  detalleTiposOriginales: Array<{
    tipoOriginal: string;
    equipos: number;
    registros: number;
    totalUsd: number;
  }>;
}

export interface ResultadoHorasMaquina {
  anio: number;
  mesesConsultados: number[];
  periodoLabel: string;
  estadoCierre: EstadoCierreMes | 'mixto';
  etiquetaEstado: string;
  sinDatos: boolean;
  requiereSesionSupabase: boolean;
  mensajeEstado: string | null;
  advertencias: string[];
  kpis: {
    gastoTotalUsd: number;
    ajusteNormalizacionUsd: number;
    gastoConAjusteUsd: number;
    horasAcumuladas: number | null;
    fuenteHoras: 'registros' | 'sigma_oficial_mod_hm' | 'mixta' | 'sin_datos';
    tarifaPromedioUsd: number | null;
    totalEquipos: number;
    totalProyectos: number;
    totalRegistros: number;
    registrosConDiferencia: number;
    registrosSinValidacion: number;
    montoDiferenciaValidacionUsd: number;
  };
  porEquipo: ResumenEquipoHM[];
  porProyecto: ResumenProyectoHM[];
  distribucionMensual: DistribucionMensualHM[];
  registros: RegistroHM[];
  zonasDisponibles: string[];
  proyectosDisponibles: Array<{ cuentaAux: string; nombre: string }>;
  conciliacion: {
    mensual: ConciliacionMensualHM[];
    totalHMPeriodoUsd: number;
    totalCentralPeriodoUsd: number | null;
    diferenciaPeriodoUsd: number | null;
    cuadraPeriodo: boolean;
    mesesConDiferencia: number;
    disponible: boolean;
    notaGeneral: string;
  };
  otrosSinClasificar: ResumenOtrosSinClasificarHM;
}

export interface ParametrosHorasMaquina {
  filtrosGlobales: FiltrosGlobalesState;
  zonaLocal?: string;
  tipoEquipoLocal?: string;
  proyectoLocal?: string;
}

// ============================================================================
// Normalización y helpers
// ============================================================================

const TOLERANCIA_VALIDACION_USD = 0.01;
const PAGE_SIZE = 1000;

function stripAccents(str: string): string {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function cleanText(val: unknown): string | null {
  if (val === null || val === undefined) return null;
  const s = String(val).trim();
  return s.length > 0 ? s : null;
}

function toNullableNumber(val: unknown): number | null {
  if (val === null || val === undefined || val === '') return null;
  if (typeof val === 'number') return Number.isFinite(val) ? val : null;
  if (typeof val === 'string') {
    const clean = val.trim().replace(/,/g, '.');
    if (!clean) return null;
    const n = Number(clean);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function parseTiempoTotalAHoras(val: unknown): number | null {
  const s = cleanText(val);
  if (!s) return null;
  // Formato "HH:MM" o "HH:MM:SS"
  const hhmm = s.match(/^(\d+):(\d{1,2})(?::(\d{1,2}))?$/);
  if (hhmm) {
    const h = Number(hhmm[1]);
    const m = Number(hhmm[2]);
    const sec = hhmm[3] ? Number(hhmm[3]) : 0;
    if (Number.isFinite(h) && Number.isFinite(m) && Number.isFinite(sec)) {
      return Math.round((h + m / 60 + sec / 3600) * 10000) / 10000;
    }
  }
  const num = toNullableNumber(s.replace(/\s*h(rs|oras)?\.?$/i, ''));
  return num !== null && num >= 0 ? num : null;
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

function normalizarClasificacionTexto(raw: unknown): string {
  const s = cleanText(raw);
  if (!s) return 'Externo';
  const norm = stripAccents(s);
  if (norm.includes('extern')) return 'Externo';
  if (norm.includes('flota') || norm.includes('grua') || norm.includes('activo')) {
    return 'Mantto Flota (OPEX)';
  }
  if (norm.includes('infra')) return 'Mantto Infraestructura (OPEX)';
  if (norm.includes('admon') || norm.includes('admin')) return 'Admon';
  if (norm.includes('intern') || norm.includes('capex')) return 'Interno';
  return s;
}

function clasificacionCoincide(clasifRegistro: string, filtro: ClasificacionFiltro): boolean {
  const permitidas = mapClasificacionToMaster(filtro);
  if (!permitidas) return true;
  const normReg = stripAccents(normalizarClasificacionTexto(clasifRegistro));
  return permitidas.some((p) => stripAccents(p) === normReg);
}

/**
 * Normaliza el campo Zona unificando Briquetas, PMH y Macagua/Tocoma (§7.5)
 * y conservando otras zonas operativas si están presentes en la data.
 */
export function normalizarZonaHM(
  rawZona?: string | null,
  rawArea?: string | null,
  rawCuentaDesc?: string | null,
  rawCuentaAux?: string | null
): string {
  const candidatos = [rawZona, rawArea, rawCuentaDesc, rawCuentaAux]
    .map((v) => cleanText(v))
    .filter((v): v is string => Boolean(v));

  for (const c of candidatos) {
    const n = stripAccents(c);
    if (n.includes('briquet') || n.includes('orinoq') || n.includes('briqu')) {
      return 'Briquetas';
    }
    if (
      n.includes('pmh') ||
      n.includes('manejo de mineral') ||
      n.includes('planta manejo') ||
      n.includes('linea 2')
    ) {
      return 'PMH';
    }
    if (n.includes('macagua') || n.includes('tocoma') || n.includes('caroni')) {
      return 'Macagua/Tocoma';
    }
    if (n.includes('pellas') || n.includes('pella') || n.includes('linea 1')) {
      return 'Pellas';
    }
    if (n.includes('boca grande') || n.includes('bocagrande')) {
      return 'Boca Grande';
    }
    if (n.includes('galpon') || n.includes('planta timaca') || n.includes('taller')) {
      return 'Planta / Galpones';
    }
  }

  const directa = cleanText(rawZona);
  if (directa) return directa;
  return 'Sin zona';
}

/**
 * Clasifica el Tipo de equipo en los 5 grupos oficiales de §7.5:
 * Camiones, Chutos, Equipos especiales, Grúas y Montacargas.
 * Lo que no coincide se mantiene trazable en "Otros / Sin clasificar".
 */
export function clasificarTipoEquipoHM(
  rawTipo?: string | null,
  rawEquipo?: string | null,
  rawDesc?: string | null
): TipoEquipoHM {
  const texto = [rawTipo, rawEquipo, rawDesc]
    .map((v) => cleanText(v))
    .filter(Boolean)
    .join(' ');

  if (!texto) return 'Otros / Sin clasificar';
  const n = stripAccents(texto);

  // 1. Montacargas
  if (
    n.includes('montacarga') ||
    n.includes('monta carga') ||
    n.includes('forklift') ||
    /\bm\/c\b/.test(n) ||
    /\bmontac\b/.test(n)
  ) {
    return 'Montacargas';
  }

  // 2. Grúas (evaluar antes que Camiones para que "Camión Grúa" quede en Grúas)
  if (
    n.includes('grua') ||
    n.includes('crane') ||
    n.includes('hiab') ||
    n.includes('brazo hidraulico') ||
    n.includes('brazo articulado') ||
    n.includes('grove') ||
    n.includes('tadano') ||
    n.includes('terex') ||
    n.includes('link-belt') ||
    n.includes('linkbelt') ||
    n.includes('ph ') ||
    n.includes('p&h')
  ) {
    return 'Grúas';
  }

  // 3. Chutos
  if (
    n.includes('chuto') ||
    n.includes('cabezote') ||
    n.includes('tractor camion') ||
    n.includes('tractocamion') ||
    n.includes('lowboy') ||
    n.includes('low boy') ||
    n.includes('gandola') ||
    n.includes('batea')
  ) {
    return 'Chutos';
  }

  // 4. Camiones
  if (
    n.includes('camion') ||
    n.includes('volteo') ||
    n.includes('volqueta') ||
    n.includes('cisterna') ||
    n.includes('pick up') ||
    n.includes('pickup') ||
    n.includes('camioneta') ||
    n.includes('f-350') ||
    n.includes('f350') ||
    n.includes('f-750') ||
    n.includes('npr') ||
    n.includes('cargo 815') ||
    n.includes('cargo 1721') ||
    n.includes('plataforma') ||
    n.includes('cesta') ||
    n.includes('furgon')
  ) {
    return 'Camiones';
  }

  // 5. Equipos especiales
  if (
    n.includes('especial') ||
    n.includes('excavadora') ||
    n.includes('retroexcavadora') ||
    n.includes('retro excavadora') ||
    n.includes('cargador') ||
    n.includes('payloader') ||
    n.includes('minicargador') ||
    n.includes('mini cargador') ||
    n.includes('bobcat') ||
    n.includes('manlift') ||
    n.includes('elevador') ||
    n.includes('tijera') ||
    n.includes('jlg') ||
    n.includes('genie') ||
    n.includes('haulotte') ||
    n.includes('compresor') ||
    n.includes('generador') ||
    n.includes('planta electrica') ||
    n.includes('soldadora') ||
    n.includes('maquina de soldar') ||
    n.includes('maquinas de soldar') ||
    n.includes('torre de iluminacion') ||
    n.includes('torre iluminacion') ||
    n.includes('compactador') ||
    n.includes('vibro') ||
    n.includes('martillo') ||
    n.includes('hidrolavadora') ||
    n.includes('bomba') ||
    n.includes('bulldozer') ||
    n.includes('motoniveladora') ||
    n.includes('tractor') ||
    n.includes('caterpillar') ||
    n.includes('komatsu') ||
    n.includes('telehandler') ||
    n.includes('manipulador') ||
    n.includes('andamio') ||
    n.includes('barredora') ||
    n.includes('rodillo') ||
    n.includes('vactor') ||
    n.includes('vacuum')
  ) {
    return 'Equipos especiales';
  }

  return 'Otros / Sin clasificar';
}

function crearMapaTiposCero(): Record<TipoEquipoHM, number> {
  return {
    Camiones: 0,
    Chutos: 0,
    'Equipos especiales': 0,
    Grúas: 0,
    Montacargas: 0,
    'Otros / Sin clasificar': 0,
  };
}

function crearMapaTiposNull(): Record<TipoEquipoHM, number | null> {
  return {
    Camiones: null,
    Chutos: null,
    'Equipos especiales': null,
    Grúas: null,
    Montacargas: null,
    'Otros / Sin clasificar': null,
  };
}

function getMesCorto(mes: number): string {
  return MESES_SIGMA.find((m) => m.num === mes)?.corto || `M${mes}`;
}

function getMesNombre(mes: number): string {
  return MESES_SIGMA.find((m) => m.num === mes)?.nombre || `Mes ${mes}`;
}

// ============================================================================
// Caché en memoria (solo lectura por año)
// ============================================================================

interface OficialAnioCache {
  cargaId: string | null;
  items: any[];
  modHm: any[];
  /** Motivo por el que el Master Oficial no se pudo leer completo (no se guarda en caché si hay error) */
  errorMensaje: string | null;
}

interface PreliminarAnioCache {
  items: any[];
  tablaDisponible: boolean;
  errorMensaje: string | null;
}

const cacheOficialPorAnio = new Map<number, OficialAnioCache>();
const cachePreliminarPorAnio = new Map<number, PreliminarAnioCache>();

export function limpiarCacheHorasMaquina(): void {
  cacheOficialPorAnio.clear();
  cachePreliminarPorAnio.clear();
}

async function verificarSesionSupabase(): Promise<boolean> {
  if (!supabase) return false;
  try {
    const { data } = await supabase.auth.getSession();
    return Boolean(data?.session?.access_token);
  } catch {
    return false;
  }
}

async function fetchPaginated<T = any>(
  buildQuery: (from: number, to: number) => any
): Promise<{ rows: T[]; error: any }> {
  const all: T[] = [];
  let from = 0;
  while (true) {
    const to = from + PAGE_SIZE - 1;
    const { data, error } = await buildQuery(from, to);
    if (error) {
      return { rows: all, error };
    }
    const batch = (data || []) as T[];
    all.push(...batch);
    if (batch.length < PAGE_SIZE) break;
    from += PAGE_SIZE;
  }
  return { rows: all, error: null };
}

async function cargarOficialHMAnio(anio: number): Promise<OficialAnioCache> {
  const cached = cacheOficialPorAnio.get(anio);
  if (cached) return cached;

  const sb = supabase;
  if (!sb) {
    return { cargaId: null, items: [], modHm: [], errorMensaje: 'Cliente Supabase no inicializado.' };
  }

  const { data: cargas, error: errCarga } = await sb
    .from('sigma_oficial_cargas')
    .select('id')
    .eq('estado', 'activa')
    .order('cargado_en', { ascending: false })
    .limit(1);

  if (errCarga || !cargas || cargas.length === 0) {
    const empty: OficialAnioCache = {
      cargaId: null,
      items: [],
      modHm: [],
      errorMensaje: errCarga
        ? String(errCarga.message || 'No se pudo consultar sigma_oficial_cargas')
        : 'No hay una carga activa del Master Oficial en sigma_oficial_cargas.',
    };
    return empty;
  }

  const cargaId = String(cargas[0].id);

  // Master oficial cubre 2024, 2025 y ene–jun 2026
  const maxMesOficial = anio === 2026 ? 6 : 12;

  const [resItems, resModHm] = await Promise.all([
    fetchPaginated((from, to) =>
      sb
        .from('sigma_oficial_items')
        .select(
          'id, anio, mes, clasificacion, categoria, cuenta_aux, cuenta_descripcion, cuenta_zona, area, actividad, fecha, semana, vale, codigo, descripcion, cantidad, tiempo_total, equipo, posesion, tarifa, tipo_equipo, cuenta_tipo_equipo, total_usd, es_ajuste, tipo_linea, origen'
        )
        .eq('carga_id', cargaId)
        .eq('anio', anio)
        .lte('mes', maxMesOficial)
        .eq('categoria', 'Horas Máquina')
        .order('id', { ascending: true })
        .range(from, to)
    ),
    fetchPaginated((from, to) =>
      sb
        .from('sigma_oficial_mod_hm')
        .select('id, anio, mes, semana, clasificacion, cuenta_aux, tipo_equipo, horas, total_usd, registros')
        .eq('carga_id', cargaId)
        .eq('anio', anio)
        .lte('mes', maxMesOficial)
        .eq('categoria', 'Horas Máquina')
        .order('id', { ascending: true })
        .range(from, to)
    ),
  ]);

  const errorLectura = resItems.error || resModHm.error;
  const entry: OficialAnioCache = {
    cargaId,
    items: resItems.rows,
    modHm: resModHm.rows,
    errorMensaje: errorLectura
      ? String(errorLectura.message || errorLectura.details || 'Error al leer el Master Oficial')
      : null,
  };
  // Solo se guarda en caché una lectura completa; si falló, se reintenta en la próxima consulta
  if (!errorLectura) cacheOficialPorAnio.set(anio, entry);
  return entry;
}

async function cargarPreliminarHMAnio(anio: number): Promise<PreliminarAnioCache> {
  // Preliminar aplica únicamente desde julio 2026 en adelante
  if (anio < 2026) {
    return { items: [], tablaDisponible: true, errorMensaje: null };
  }

  const cached = cachePreliminarPorAnio.get(anio);
  if (cached) return cached;

  const sb = supabase;
  if (!sb) {
    return { items: [], tablaDisponible: false, errorMensaje: 'Cliente Supabase no inicializado.' };
  }

  const res = await fetchPaginated((from, to) =>
    sb
      .from('sigma_preliminar_items')
      .select('*')
      .eq('anio', anio)
      .gte('mes', 7)
      .eq('categoria', 'Horas Máquina')
      .order('id', { ascending: true })
      .range(from, to)
  );

  if (res.error) {
    const msg = String(res.error.message || res.error.details || 'No se pudo consultar sigma_preliminar_items');
    return {
      items: [],
      tablaDisponible: false,
      errorMensaje: msg,
    };
  }

  const entry: PreliminarAnioCache = {
    items: res.rows,
    tablaDisponible: true,
    errorMensaje: null,
  };
  cachePreliminarPorAnio.set(anio, entry);
  return entry;
}

// ============================================================================
// Conversión de filas fuente a RegistroHM unificado
// ============================================================================

function esActividadEquipoSinUso(actividad: string | null, descripcion: string | null): boolean {
  const texto = stripAccents(`${actividad || ''} ${descripcion || ''}`.toUpperCase());
  return /\b(SIN ACTIVIDAD|FUERA DE SERVICIO|STAND\s*BY|PARADO|NO UTILIZADO|SIN USO)\b/.test(texto);
}

function calcularValidacionRegistroHM(
  totalUsd: number,
  horas: number | null,
  tarifaUsd: number | null,
  actividad: string | null,
  descripcion: string | null
): {
  esperadoUsd: number | null;
  diferenciaValidacionUsd: number | null;
  tieneDiferenciaValidacion: boolean;
  validacionEstado: ValidacionEstadoHM;
} {
  if (Math.abs(totalUsd) < TOLERANCIA_VALIDACION_USD && esActividadEquipoSinUso(actividad, descripcion)) {
    return {
      esperadoUsd: 0,
      diferenciaValidacionUsd: 0,
      tieneDiferenciaValidacion: false,
      validacionEstado: 'cuadra',
    };
  }
  const esperadoUsd =
    horas !== null && tarifaUsd !== null ? Math.round(horas * tarifaUsd * 10000) / 10000 : null;
  const diferenciaValidacionUsd =
    esperadoUsd !== null ? Math.round((totalUsd - esperadoUsd) * 10000) / 10000 : null;
  const tieneDiferenciaValidacion =
    diferenciaValidacionUsd !== null && Math.abs(diferenciaValidacionUsd) >= TOLERANCIA_VALIDACION_USD;
  const validacionEstado: ValidacionEstadoHM =
    esperadoUsd === null ? 'sin_datos' : tieneDiferenciaValidacion ? 'diferencia' : 'cuadra';
  return {
    esperadoUsd,
    diferenciaValidacionUsd,
    tieneDiferenciaValidacion,
    validacionEstado,
  };
}

function mapFilaOficialARegistro(row: any): RegistroHM {
  const anio = Number(row.anio);
  const mes = Number(row.mes);
  const cuentaAux = cleanText(row.cuenta_aux) || 'SIN-CUENTA';
  const proyectoNombre = cleanText(row.cuenta_descripcion) || NOMBRES_CORTOS_CUENTAS[cuentaAux] || cuentaAux;
  const proyectoNombreCorto = NOMBRES_CORTOS_CUENTAS[cuentaAux] || proyectoNombre;

  // Ajuste 1: si sigma_oficial_items no trae código, tarifa u horas, dejar null ("Información no disponible")
  const codigoEquipo = cleanText(row.codigo);
  const equipoRaw = cleanText(row.equipo) || cleanText(row.descripcion) || cleanText(row.tipo_equipo) || 'Equipo sin especificar';
  const tipoOriginal = cleanText(row.tipo_equipo) || cleanText(row.cuenta_tipo_equipo);
  const tipoEquipo = clasificarTipoEquipoHM(tipoOriginal, equipoRaw, cleanText(row.descripcion));
  const zonaOriginal = cleanText(row.cuenta_zona) || cleanText(row.area);
  const zona = normalizarZonaHM(row.cuenta_zona, row.area, row.cuenta_descripcion, cuentaAux);

  const tarifaRaw = toNullableNumber(row.tarifa);
  const tarifaUsd = tarifaRaw !== null && tarifaRaw > 0 ? tarifaRaw : null;

  const cantRaw = toNullableNumber(row.cantidad);
  const horas =
    cantRaw !== null && cantRaw !== 0
      ? cantRaw
      : parseTiempoTotalAHoras(row.tiempo_total);

  const totalUsd = Number(row.total_usd || 0);
  const {
    esperadoUsd,
    diferenciaValidacionUsd,
    tieneDiferenciaValidacion,
    validacionEstado,
  } = calcularValidacionRegistroHM(
    totalUsd,
    horas,
    tarifaUsd,
    cleanText(row.actividad),
    cleanText(row.descripcion)
  );

  const tipoLinea = cleanText(row.tipo_linea) || 'Normal';
  const esAjuste = Boolean(row.es_ajuste) || tipoLinea === 'Ajuste';

  return {
    id: `of-${row.id}`,
    anio,
    mes,
    mesCorto: getMesCorto(mes),
    fecha: cleanText(row.fecha),
    semana: toNullableNumber(row.semana),
    clasificacion: normalizarClasificacionTexto(row.clasificacion),
    cuentaAux,
    proyectoNombre,
    proyectoNombreCorto,
    zona,
    zonaOriginal,
    codigoEquipo,
    equipo: equipoRaw,
    tipoEquipo,
    tipoEquipoOriginal: tipoOriginal,
    tarifaUsd,
    horas,
    totalUsd,
    esperadoUsd,
    diferenciaValidacionUsd,
    tieneDiferenciaValidacion,
    validacionEstado,
    esAjuste,
    tipoLinea,
    origen: 'Master Oficial',
    estadoCierre: 'cerrado',
    vale: cleanText(row.vale),
    area: cleanText(row.area),
    actividad: cleanText(row.actividad),
    descripcion: cleanText(row.descripcion),
  };
}

function mapFilaPreliminarARegistro(row: any, idx: number): RegistroHM {
  const anio = Number(row.anio);
  const mes = Number(row.mes);
  const cuentaAux =
    cleanText(row.cuenta_aux) ||
    cleanText(row.cuenta_auxiliar) ||
    cleanText(row.proyecto_codigo) ||
    'SIN-CUENTA';
  const proyectoNombre =
    cleanText(row.cuenta_descripcion) ||
    cleanText(row.proyecto) ||
    cleanText(row.nombre_proyecto) ||
    NOMBRES_CORTOS_CUENTAS[cuentaAux] ||
    cuentaAux;
  const proyectoNombreCorto = NOMBRES_CORTOS_CUENTAS[cuentaAux] || proyectoNombre;

  const codigoEquipo =
    cleanText(row.codigo_equipo) || cleanText(row.codigo) || null;
  const equipoRaw =
    cleanText(row.equipo) ||
    cleanText(row.descripcion) ||
    cleanText(row.tipo_equipo) ||
    'Equipo sin especificar';
  const tipoOriginal = cleanText(row.tipo_equipo) || cleanText(row.cuenta_tipo_equipo);
  const tipoEquipo = clasificarTipoEquipoHM(tipoOriginal, equipoRaw, cleanText(row.descripcion));
  const zonaOriginal = cleanText(row.zona) || cleanText(row.cuenta_zona) || cleanText(row.area);
  const zona = normalizarZonaHM(zonaOriginal, row.area, proyectoNombre, cuentaAux);

  const tarifaRaw = toNullableNumber(row.tarifa ?? row.tarifa_usd ?? row.precio_usd);
  const tarifaUsd = tarifaRaw !== null && tarifaRaw > 0 ? tarifaRaw : null;

  const horasRaw = toNullableNumber(row.horas ?? row.cantidad);
  const horas = horasRaw !== null ? horasRaw : parseTiempoTotalAHoras(row.tiempo_total);

  const totalUsd = Number(row.total_usd ?? row.monto_usd ?? 0);
  const {
    esperadoUsd,
    diferenciaValidacionUsd,
    tieneDiferenciaValidacion,
    validacionEstado,
  } = calcularValidacionRegistroHM(
    totalUsd,
    horas,
    tarifaUsd,
    cleanText(row.actividad),
    cleanText(row.descripcion)
  );

  const tipoLinea = cleanText(row.tipo_linea) || 'Normal';
  const esAjuste = Boolean(row.es_ajuste) || tipoLinea === 'Ajuste';

  return {
    id: `pre-${row.id ?? idx}`,
    anio,
    mes,
    mesCorto: getMesCorto(mes),
    fecha: cleanText(row.fecha),
    semana: toNullableNumber(row.semana),
    clasificacion: normalizarClasificacionTexto(row.clasificacion),
    cuentaAux,
    proyectoNombre,
    proyectoNombreCorto,
    zona,
    zonaOriginal,
    codigoEquipo,
    equipo: equipoRaw,
    tipoEquipo,
    tipoEquipoOriginal: tipoOriginal,
    tarifaUsd,
    horas,
    totalUsd,
    esperadoUsd,
    diferenciaValidacionUsd,
    tieneDiferenciaValidacion,
    validacionEstado,
    esAjuste,
    tipoLinea,
    origen: 'Preliminar Drive',
    estadoCierre: 'preliminar',
    vale: cleanText(row.vale) || cleanText(row.documento) || null,
    area: cleanText(row.area),
    actividad: cleanText(row.actividad) || cleanText(row.observacion) || null,
    descripcion: cleanText(row.descripcion),
  };
}

// ============================================================================
// Función principal: getHorasMaquinaData
// ============================================================================

export async function getHorasMaquinaData(
  params: ParametrosHorasMaquina
): Promise<ResultadoHorasMaquina> {
  const { filtrosGlobales, zonaLocal, tipoEquipoLocal, proyectoLocal } = params;
  const centralParams: ParametrosCostos = filtrosGlobalesAParametros(filtrosGlobales);
  const anio = centralParams.anio;
  const mesesConsultados = resolverMesesPeriodo(centralParams);
  const periodoLabel = formatearEtiquetaPeriodo(centralParams, mesesConsultados);

  const estados = new Set<EstadoCierreMes>(mesesConsultados.map((m) => getEstadoCierreMes(anio, m)));
  const estadoCierre: EstadoCierreMes | 'mixto' =
    estados.size > 1 ? 'mixto' : estados.has('cerrado') ? 'cerrado' : 'preliminar';
  const etiquetaEstado =
    estadoCierre === 'cerrado'
      ? 'Cerrado · Master Oficial'
      : estadoCierre === 'preliminar'
      ? 'Preliminar (uso interno)'
      : 'Mixto (Cerrado + Preliminar)';

  const advertencias: string[] = [];
  const sesionOk = await verificarSesionSupabase();

  if (!sesionOk) {
    return buildResultadoVacio({
      anio,
      mesesConsultados,
      periodoLabel,
      estadoCierre,
      etiquetaEstado,
      requiereSesionSupabase: true,
      mensajeEstado:
        'Inicia sesión con tu cuenta de Supabase para consultar los registros oficiales y preliminares de Horas Máquina.',
      advertencias: ['Sin sesión autenticada en Supabase.'],
    });
  }

  // Cargar Master oficial (2024–jun 2026) y Preliminar Drive (jul 2026+) en paralelo
  const [oficial, preliminar] = await Promise.all([
    cargarOficialHMAnio(anio),
    cargarPreliminarHMAnio(anio),
  ]);

  if (!preliminar.tablaDisponible && anio >= 2026 && mesesConsultados.some((m) => m >= 7)) {
    advertencias.push(
      'No se pudo leer sigma_preliminar_items desde Supabase (pendiente de carga o migración de Etapa 2B). Los meses desde julio sin registros se muestran como "Pendiente de carga".'
    );
  }

  const consultaMesesOficiales = anio < 2026 || mesesConsultados.some((m) => m <= 6);
  if (oficial.errorMensaje && consultaMesesOficiales) {
    advertencias.push(
      `No se pudo leer completo el Master Oficial de Horas Máquina desde Supabase (${oficial.errorMensaje}). Las cifras de los meses cerrados pueden estar incompletas; vuelve a cargar la página.`
    );
  }

  // Mapear todos los registros del año (unificados)
  const todosRegistrosAnio: RegistroHM[] = [
    ...oficial.items.map(mapFilaOficialARegistro),
    ...preliminar.items.map(mapFilaPreliminarARegistro),
  ];

  // Filtrar por clasificación global (Proyectos Externos, Todas, etc.)
  const registrosClasif = todosRegistrosAnio.filter((r) =>
    clasificacionCoincide(r.clasificacion, centralParams.clasificacion)
  );

  // Catálogo de zonas y proyectos disponibles en el año (antes de aplicar filtros locales de zona/tipo/proyecto)
  const zonasSet = new Set<string>(ZONAS_HM_PRINCIPALES);
  const proyectosMapCat = new Map<string, string>();
  for (const r of registrosClasif) {
    if (r.zona && r.zona !== 'Sin zona') zonasSet.add(r.zona);
    if (!proyectosMapCat.has(r.cuentaAux)) {
      proyectosMapCat.set(r.cuentaAux, r.proyectoNombre);
    }
  }
  const zonasDisponibles = Array.from(zonasSet);
  const proyectosDisponibles = Array.from(proyectosMapCat.entries())
    .map(([cuentaAux, nombre]) => ({ cuentaAux, nombre }))
    .sort((a, b) => a.cuentaAux.localeCompare(b.cuentaAux));

  // Determinar filtros activos de proyecto, zona y tipo de equipo
  const zonaFiltro = cleanText(zonaLocal) || cleanText(centralParams.zona) || null;
  const tipoEquipoFiltro = cleanText(tipoEquipoLocal) || cleanText(centralParams.tipoEquipo) || null;
  const proyectosFiltroSet = new Set<string>();
  for (const p of centralParams.proyectos || []) {
    if (p) proyectosFiltroSet.add(p.toUpperCase());
  }
  if (centralParams.cuentaAuxiliar) {
    proyectosFiltroSet.add(centralParams.cuentaAuxiliar.toUpperCase());
  }
  if (proyectoLocal && proyectoLocal !== 'TODOS') {
    proyectosFiltroSet.add(proyectoLocal.toUpperCase());
  }

  const coincideFiltrosHM = (r: RegistroHM): boolean => {
    if (proyectosFiltroSet.size > 0 && !proyectosFiltroSet.has(r.cuentaAux.toUpperCase())) {
      return false;
    }
    if (zonaFiltro && zonaFiltro !== 'TODAS') {
      if (stripAccents(r.zona) !== stripAccents(zonaFiltro)) return false;
    }
    if (tipoEquipoFiltro && tipoEquipoFiltro !== 'TODOS') {
      if (stripAccents(r.tipoEquipo) !== stripAccents(tipoEquipoFiltro)) return false;
    }
    return true;
  };

  // Registros del año filtrados por proyecto/zona/tipo (para la serie mensual de 12 meses)
  const registrosAnioFiltrados = registrosClasif.filter(coincideFiltrosHM);

  // Registros del período seleccionado
  const mesesSet = new Set<number>(mesesConsultados);
  const registrosPeriodo = registrosAnioFiltrados.filter((r) => mesesSet.has(r.mes));

  // Filtrar también sigma_oficial_mod_hm (solo lectura) para horas de 2024–jun 2026 (Ajuste #1)
  const modHmFiltradoAnio = oficial.modHm.filter((row) => {
    if (!clasificacionCoincide(String(row.clasificacion || 'Externo'), centralParams.clasificacion)) {
      return false;
    }
    if (proyectosFiltroSet.size > 0) {
      const cta = cleanText(row.cuenta_aux)?.toUpperCase() || '';
      if (!proyectosFiltroSet.has(cta)) return false;
    }
    if (tipoEquipoFiltro && tipoEquipoFiltro !== 'TODOS') {
      const te = clasificarTipoEquipoHM(cleanText(row.tipo_equipo), null, null);
      if (stripAccents(te) !== stripAccents(tipoEquipoFiltro)) return false;
    }
    return true;
  });

  // Mapa de horas desde sigma_oficial_mod_hm por mes y tipo de equipo (solo si no hay filtro de zona, ya que mod_hm no tiene columna zona)
  const modHmHorasPorMes = new Map<number, number>();
  const modHmHorasPorMesTipo = new Map<string, number>();
  const puedeUsarModHm = !zonaFiltro || zonaFiltro === 'TODAS';
  if (puedeUsarModHm) {
    for (const row of modHmFiltradoAnio) {
      const m = Number(row.mes);
      const h = toNullableNumber(row.horas);
      if (h === null || h <= 0) continue;
      modHmHorasPorMes.set(m, (modHmHorasPorMes.get(m) || 0) + h);
      const te = clasificarTipoEquipoHM(cleanText(row.tipo_equipo), null, null);
      const key = `${m}|${te}`;
      modHmHorasPorMesTipo.set(key, (modHmHorasPorMesTipo.get(key) || 0) + h);
    }
  }

  // D25: determinar qué meses preliminares tienen carga en sigma_preliminar_items ANTES de filtrar por zona
  const mesesConCargaPreliminar = new Set<number>();
  for (const r of registrosClasif) {
    if (r.estadoCierre === 'preliminar') {
      mesesConCargaPreliminar.add(r.mes);
    }
  }
  const ZONAS_D25_EN_CERO = new Set<string>(ZONAS_HM_PRINCIPALES.map((z) => stripAccents(z)));
  const esZonaD25 = Boolean(zonaFiltro && ZONAS_D25_EN_CERO.has(stripAccents(zonaFiltro)));

  // ==========================================================================
  // 1. Distribución mensual por tipo de equipo (12 meses del año)
  // ==========================================================================
  const distribucionMensual: DistribucionMensualHM[] = MESES_SIGMA.map((mInfo) => {
    const mes = mInfo.num;
    const estadoMes = getEstadoCierreMes(anio, mes);
    const regsMes = registrosAnioFiltrados.filter((r) => r.mes === mes);

    const porTipoUsd = crearMapaTiposCero();
    const porTipoHoras = crearMapaTiposNull();
    let totalUsd = 0;
    let ajusteUsd = 0;
    let horasItems = 0;
    let hayHorasItems = false;

    for (const r of regsMes) {
      if (r.esAjuste) {
        ajusteUsd += r.totalUsd;
      } else {
        totalUsd += r.totalUsd;
        porTipoUsd[r.tipoEquipo] += r.totalUsd;
      }
      if (r.horas !== null) {
        hayHorasItems = true;
        horasItems += r.horas;
        porTipoHoras[r.tipoEquipo] = (porTipoHoras[r.tipoEquipo] || 0) + r.horas;
      }
    }

    // D25: "Pendiente de carga" se decide por mes ANTES de filtrar por zona.
    // Si el mes preliminar sí tiene carga (ej. jul–nov con Pellas) y la zona filtrada es
    // Briquetas, PMH o Macagua/Tocoma sin filas, se muestra en 0 sin alerta.
    const tieneCargaMes = estadoMes !== 'preliminar' || mesesConCargaPreliminar.has(mes);
    const sinDatos = estadoMes === 'preliminar' && !tieneCargaMes;

    // Ajuste #1: si es mes oficial (2024–jun 2026) y los ítems no traen horas, usar sigma_oficial_mod_hm
    let horasMes: number | null = hayHorasItems ? horasItems : null;
    if (!hayHorasItems && estadoMes === 'cerrado' && puedeUsarModHm) {
      const hMod = modHmHorasPorMes.get(mes);
      if (hMod !== undefined && hMod > 0) {
        horasMes = hMod;
        for (const te of TODOS_TIPOS_EQUIPO_HM) {
          const hTe = modHmHorasPorMesTipo.get(`${mes}|${te}`);
          if (hTe !== undefined && hTe > 0) {
            porTipoHoras[te] = hTe;
          }
        }
      }
    } else if (
      !hayHorasItems &&
      estadoMes === 'preliminar' &&
      tieneCargaMes &&
      esZonaD25 &&
      regsMes.length === 0
    ) {
      horasMes = 0;
    }

    const etiquetaMes = sinDatos
      ? 'Pendiente de carga'
      : estadoMes === 'cerrado'
      ? 'Cerrado · Master Oficial'
      : 'Preliminar (uso interno)';

    return {
      anio,
      mes,
      mesCorto: mInfo.corto,
      mesNombre: mInfo.nombre,
      estadoCierre: estadoMes,
      sinDatos,
      etiquetaEstado: etiquetaMes,
      totalUsd,
      ajusteUsd,
      horas: horasMes,
      porTipoUsd,
      porTipoHoras,
      registrosCount: regsMes.length,
    };
  });

  const mesesPeriodoObj = distribucionMensual.filter((m) => mesesSet.has(m.mes));
  const sinDatosPeriodo =
    mesesPeriodoObj.length > 0 && mesesPeriodoObj.every((m) => m.sinDatos);

  // ==========================================================================
  // 2. KPIs y Validación Total = horas × tarifa
  // ==========================================================================
  let gastoTotalUsd = 0;
  let ajusteNormalizacionUsd = 0;
  let horasDesdeRegistros = 0;
  let hayHorasDesdeRegistros = false;
  let registrosConDiferencia = 0;
  let registrosSinValidacion = 0;
  let montoDiferenciaValidacionUsd = 0;

  for (const r of registrosPeriodo) {
    if (r.esAjuste) {
      ajusteNormalizacionUsd += r.totalUsd;
    } else {
      gastoTotalUsd += r.totalUsd;
    }
    if (r.horas !== null) {
      hayHorasDesdeRegistros = true;
      horasDesdeRegistros += r.horas;
    }
    if (r.validacionEstado === 'diferencia') {
      registrosConDiferencia++;
      montoDiferenciaValidacionUsd += r.diferenciaValidacionUsd || 0;
    } else if (r.validacionEstado === 'sin_datos') {
      registrosSinValidacion++;
    }
  }

  // Determinar horas acumuladas combinando registros + sigma_oficial_mod_hm para meses cerrados sin horas en ítems
  let horasAcumuladas: number | null = null;
  let fuenteHoras: 'registros' | 'sigma_oficial_mod_hm' | 'mixta' | 'sin_datos' = 'sin_datos';
  let usoModHm = false;
  let usoRegistros = false;
  let sumaHoras = 0;

  for (const mObj of mesesPeriodoObj) {
    const regsMes = registrosPeriodo.filter((r) => r.mes === mObj.mes);
    const hayEnRegs = regsMes.some((r) => r.horas !== null);
    if (hayEnRegs) {
      usoRegistros = true;
      sumaHoras += regsMes.reduce((acc, r) => acc + (r.horas || 0), 0);
    } else if (mObj.estadoCierre === 'cerrado' && puedeUsarModHm) {
      const hMod = modHmHorasPorMes.get(mObj.mes);
      if (hMod !== undefined && hMod > 0) {
        usoModHm = true;
        sumaHoras += hMod;
      }
    }
  }

  if (usoRegistros && usoModHm) {
    horasAcumuladas = sumaHoras;
    fuenteHoras = 'mixta';
  } else if (usoRegistros) {
    horasAcumuladas = horasDesdeRegistros;
    fuenteHoras = 'registros';
  } else if (usoModHm) {
    horasAcumuladas = sumaHoras;
    fuenteHoras = 'sigma_oficial_mod_hm';
  } else if (hayHorasDesdeRegistros) {
    horasAcumuladas = horasDesdeRegistros;
    fuenteHoras = 'registros';
  } else if (!sinDatosPeriodo && esZonaD25 && registrosPeriodo.length === 0) {
    // D25: zonas sin archivos en Drive se muestran en 0,0 h cuando el mes tiene carga preliminar
    horasAcumuladas = 0;
    fuenteHoras = 'registros';
  }

  const tarifaPromedioUsd =
    horasAcumuladas !== null && horasAcumuladas > 0
      ? gastoTotalUsd / horasAcumuladas
      : null;

  // ==========================================================================
  // 3. Tabla "Horas acumuladas por equipo" (equipo → proyectos → registros)
  // ==========================================================================
  const equiposMap = new Map<
    string,
    {
      equipoKey: string;
      codigoEquipo: string | null;
      equipo: string;
      tipoEquipo: TipoEquipoHM;
      tipoEquipoOriginal: string | null;
      zonasSet: Set<string>;
      tarifasSet: Set<number>;
      horasSuma: number;
      hayHoras: boolean;
      totalUsd: number;
      esperadoSuma: number;
      hayEsperado: boolean;
      registrosCount: number;
      registrosConDiferencia: number;
      proyectosMap: Map<string, RegistroHM[]>;
    }
  >();

  for (const r of registrosPeriodo) {
    if (r.esAjuste) continue;
    const key = `${r.codigoEquipo || 'SIN-COD'}||${stripAccents(r.equipo)}||${r.tipoEquipo}`;
    let acc = equiposMap.get(key);
    if (!acc) {
      acc = {
        equipoKey: key,
        codigoEquipo: r.codigoEquipo,
        equipo: r.equipo,
        tipoEquipo: r.tipoEquipo,
        tipoEquipoOriginal: r.tipoEquipoOriginal,
        zonasSet: new Set<string>(),
        tarifasSet: new Set<number>(),
        horasSuma: 0,
        hayHoras: false,
        totalUsd: 0,
        esperadoSuma: 0,
        hayEsperado: false,
        registrosCount: 0,
        registrosConDiferencia: 0,
        proyectosMap: new Map<string, RegistroHM[]>(),
      };
      equiposMap.set(key, acc);
    }

    if (r.zona) acc.zonasSet.add(r.zona);
    if (r.tarifaUsd !== null) acc.tarifasSet.add(Math.round(r.tarifaUsd * 100) / 100);
    if (r.horas !== null) {
      acc.hayHoras = true;
      acc.horasSuma += r.horas;
    }
    acc.totalUsd += r.totalUsd;
    if (r.esperadoUsd !== null) {
      acc.hayEsperado = true;
      acc.esperadoSuma += r.esperadoUsd;
    }
    acc.registrosCount++;
    if (r.tieneDiferenciaValidacion) acc.registrosConDiferencia++;

    const list = acc.proyectosMap.get(r.cuentaAux) || [];
    list.push(r);
    acc.proyectosMap.set(r.cuentaAux, list);
  }

  const porEquipo: ResumenEquipoHM[] = Array.from(equiposMap.values())
    .map((acc) => {
      const tarifasDistintas = Array.from(acc.tarifasSet).sort((a, b) => a - b);
      const tarifaMultiple = tarifasDistintas.length > 1;
      const tarifaUsd =
        tarifasDistintas.length === 1
          ? tarifasDistintas[0]
          : tarifasDistintas.length > 1 && acc.hayHoras && acc.horasSuma > 0
          ? acc.esperadoSuma / acc.horasSuma
          : tarifasDistintas.length > 1
          ? tarifasDistintas[0]
          : null;

      const horas = acc.hayHoras ? acc.horasSuma : null;
      const esperadoUsd = acc.hayEsperado ? acc.esperadoSuma : null;
      const diferenciaValidacionUsd =
        esperadoUsd !== null ? Math.round((acc.totalUsd - esperadoUsd) * 10000) / 10000 : null;
      const tieneDiferenciaValidacion =
        acc.registrosConDiferencia > 0 ||
        (diferenciaValidacionUsd !== null &&
          Math.abs(diferenciaValidacionUsd) >= TOLERANCIA_VALIDACION_USD);
      const validacionEstado: ValidacionEstadoHM =
        esperadoUsd === null ? 'sin_datos' : tieneDiferenciaValidacion ? 'diferencia' : 'cuadra';

      const proyectos: ResumenEquipoProyectoHM[] = Array.from(acc.proyectosMap.entries())
        .map(([cuentaAux, regs]) => {
          const zonasP = Array.from(new Set(regs.map((x) => x.zona).filter(Boolean)));
          const hayH = regs.some((x) => x.horas !== null);
          const hP = hayH ? regs.reduce((s, x) => s + (x.horas || 0), 0) : null;
          const tP = regs.reduce((s, x) => s + x.totalUsd, 0);
          const hayEsp = regs.some((x) => x.esperadoUsd !== null);
          const espP = hayEsp ? regs.reduce((s, x) => s + (x.esperadoUsd || 0), 0) : null;
          const difP = espP !== null ? Math.round((tP - espP) * 10000) / 10000 : null;
          const tieneDifP =
            regs.some((x) => x.tieneDiferenciaValidacion) ||
            (difP !== null && Math.abs(difP) >= TOLERANCIA_VALIDACION_USD);

          return {
            cuentaAux,
            nombreProyecto: regs[0]?.proyectoNombre || cuentaAux,
            nombreCorto: regs[0]?.proyectoNombreCorto || cuentaAux,
            clasificacion: regs[0]?.clasificacion || 'Externo',
            zonas: zonasP,
            horas: hP,
            totalUsd: tP,
            esperadoUsd: espP,
            diferenciaValidacionUsd: difP,
            tieneDiferenciaValidacion: tieneDifP,
            registrosCount: regs.length,
            registros: regs.sort((a, b) => b.totalUsd - a.totalUsd),
          };
        })
        .sort((a, b) => b.totalUsd - a.totalUsd);

      return {
        equipoKey: acc.equipoKey,
        codigoEquipo: acc.codigoEquipo,
        equipo: acc.equipo,
        tipoEquipo: acc.tipoEquipo,
        tipoEquipoOriginal: acc.tipoEquipoOriginal,
        zonas: Array.from(acc.zonasSet),
        tarifaUsd,
        tarifaMultiple,
        tarifasDistintas,
        horas,
        totalUsd: acc.totalUsd,
        esperadoUsd,
        diferenciaValidacionUsd,
        tieneDiferenciaValidacion,
        validacionEstado,
        registrosCount: acc.registrosCount,
        registrosConDiferencia: acc.registrosConDiferencia,
        proyectosCount: proyectos.length,
        proyectos,
      };
    })
    .sort((a, b) => b.totalUsd - a.totalUsd);

  // ==========================================================================
  // 4. Gasto y horas por proyecto (de mayor a menor)
  // ==========================================================================
  const proyectosMap = new Map<
    string,
    {
      cuentaAux: string;
      nombre: string;
      nombreCorto: string;
      clasificacion: string;
      zonasSet: Set<string>;
      equiposSet: Set<string>;
      horasSuma: number;
      hayHoras: boolean;
      totalUsd: number;
      ajusteUsd: number;
      registrosCount: number;
      registrosConDiferencia: number;
    }
  >();

  for (const r of registrosPeriodo) {
    let acc = proyectosMap.get(r.cuentaAux);
    if (!acc) {
      acc = {
        cuentaAux: r.cuentaAux,
        nombre: r.proyectoNombre,
        nombreCorto: r.proyectoNombreCorto,
        clasificacion: r.clasificacion,
        zonasSet: new Set<string>(),
        equiposSet: new Set<string>(),
        horasSuma: 0,
        hayHoras: false,
        totalUsd: 0,
        ajusteUsd: 0,
        registrosCount: 0,
        registrosConDiferencia: 0,
      };
      proyectosMap.set(r.cuentaAux, acc);
    }
    if (r.zona) acc.zonasSet.add(r.zona);
    acc.equiposSet.add(`${r.codigoEquipo || ''}|${r.equipo}`);
    if (r.esAjuste) {
      acc.ajusteUsd += r.totalUsd;
    } else {
      acc.totalUsd += r.totalUsd;
    }
    if (r.horas !== null) {
      acc.hayHoras = true;
      acc.horasSuma += r.horas;
    }
    acc.registrosCount++;
    if (r.tieneDiferenciaValidacion) acc.registrosConDiferencia++;
  }

  const porProyecto: ResumenProyectoHM[] = Array.from(proyectosMap.values())
    .map((p) => ({
      cuentaAux: p.cuentaAux,
      nombre: p.nombre,
      nombreCorto: p.nombreCorto,
      clasificacion: p.clasificacion,
      zonas: Array.from(p.zonasSet),
      equiposCount: p.equiposSet.size,
      horas: p.hayHoras ? p.horasSuma : null,
      totalUsd: p.totalUsd,
      ajusteUsd: p.ajusteUsd,
      porcentaje: gastoTotalUsd > 0 ? (p.totalUsd / gastoTotalUsd) * 100 : 0,
      registrosCount: p.registrosCount,
      registrosConDiferencia: p.registrosConDiferencia,
    }))
    .sort((a, b) => b.totalUsd - a.totalUsd);

  // ==========================================================================
  // 5. Resumen de "Otros / Sin clasificar" (Ajuste #3)
  // ==========================================================================
  const otrosRegs = registrosPeriodo.filter(
    (r) => !r.esAjuste && r.tipoEquipo === 'Otros / Sin clasificar'
  );
  const otrosEquiposSet = new Set(otrosRegs.map((r) => `${r.codigoEquipo || ''}|${stripAccents(r.equipo)}`));
  const otrosPorTipoOrig = new Map<
    string,
    { equipos: Set<string>; registros: number; totalUsd: number }
  >();
  for (const r of otrosRegs) {
    const key = r.tipoEquipoOriginal || '(Sin tipo_equipo en origen)';
    let entry = otrosPorTipoOrig.get(key);
    if (!entry) {
      entry = { equipos: new Set<string>(), registros: 0, totalUsd: 0 };
      otrosPorTipoOrig.set(key, entry);
    }
    entry.equipos.add(`${r.codigoEquipo || ''}|${stripAccents(r.equipo)}`);
    entry.registros++;
    entry.totalUsd += r.totalUsd;
  }

  const otrosSinClasificar: ResumenOtrosSinClasificarHM = {
    equiposCount: otrosEquiposSet.size,
    registrosCount: otrosRegs.length,
    totalUsd: otrosRegs.reduce((s, r) => s + r.totalUsd, 0),
    detalleTiposOriginales: Array.from(otrosPorTipoOrig.entries())
      .map(([tipoOriginal, v]) => ({
        tipoOriginal,
        equipos: v.equipos.size,
        registros: v.registros,
        totalUsd: v.totalUsd,
      }))
      .sort((a, b) => b.totalUsd - a.totalUsd),
  };

  // ==========================================================================
  // 6. Conciliación mensual contra el servicio central (solo lectura)
  // ==========================================================================
  const conciliacion = await construirConciliacionContraCentral({
    anio,
    centralParams,
    distribucionMensual,
    mesesSet,
    hayFiltrosLocalesHM: Boolean(
      (zonaFiltro && zonaFiltro !== 'TODAS') ||
        (tipoEquipoFiltro && tipoEquipoFiltro !== 'TODOS')
    ),
  });

  if (conciliacion.disponible && conciliacion.mesesConDiferencia > 0) {
    advertencias.push(conciliacion.notaGeneral);
  }

  return {
    anio,
    mesesConsultados,
    periodoLabel,
    estadoCierre,
    etiquetaEstado: sinDatosPeriodo ? 'Pendiente de carga' : etiquetaEstado,
    sinDatos: sinDatosPeriodo,
    requiereSesionSupabase: false,
    mensajeEstado: sinDatosPeriodo
      ? `No hay registros de Horas Máquina cargados para ${periodoLabel}.`
      : null,
    advertencias,
    kpis: {
      gastoTotalUsd,
      ajusteNormalizacionUsd,
      gastoConAjusteUsd: gastoTotalUsd + ajusteNormalizacionUsd,
      horasAcumuladas,
      fuenteHoras,
      tarifaPromedioUsd,
      totalEquipos: porEquipo.length,
      totalProyectos: porProyecto.length,
      totalRegistros: registrosPeriodo.length,
      registrosConDiferencia,
      registrosSinValidacion,
      montoDiferenciaValidacionUsd,
    },
    porEquipo,
    porProyecto,
    distribucionMensual,
    registros: registrosPeriodo.sort((a, b) => b.totalUsd - a.totalUsd),
    zonasDisponibles,
    proyectosDisponibles,
    conciliacion,
    otrosSinClasificar,
  };
}

// ============================================================================
// Conciliación contra costosCentralService.ts (solo lectura)
// ============================================================================

async function construirConciliacionContraCentral(args: {
  anio: number;
  centralParams: ParametrosCostos;
  distribucionMensual: DistribucionMensualHM[];
  mesesSet: Set<number>;
  hayFiltrosLocalesHM: boolean;
}): Promise<ResultadoHorasMaquina['conciliacion']> {
  const { anio, centralParams, distribucionMensual, mesesSet, hayFiltrosLocalesHM } = args;

  if (hayFiltrosLocalesHM) {
    return {
      mensual: [],
      totalHMPeriodoUsd: distribucionMensual
        .filter((m) => mesesSet.has(m.mes))
        .reduce((s, m) => s + m.totalUsd, 0),
      totalCentralPeriodoUsd: null,
      diferenciaPeriodoUsd: null,
      cuadraPeriodo: true,
      mesesConDiferencia: 0,
      disponible: false,
      notaGeneral:
        'La conciliación exacta contra el servicio central se evalúa sin filtros locales de Zona o Tipo de equipo.',
    };
  }

  try {
    // Consultar todo el año al servicio central para comparar mes a mes
    const resCentral = await getCostos({
      ...centralParams,
      tipoPeriodo: 'personalizado',
      mesDesde: 1,
      mesHasta: 12,
    });

    const mensual: ConciliacionMensualHM[] = distribucionMensual.map((mHM) => {
      const mCentral = resCentral.serieMensual.find((s) => s.mes === mHM.mes);
      const sinDatosCentral = Boolean(mCentral?.sinDatos);
      const centralUsd =
        mCentral && !sinDatosCentral ? mCentral.porCategoria['Horas Máquina'] ?? 0 : null;
      const hmUsd = mHM.sinDatos ? 0 : mHM.totalUsd;

      const diferenciaUsd =
        centralUsd !== null && !mHM.sinDatos
          ? Math.round((hmUsd - centralUsd) * 100) / 100
          : centralUsd !== null && mHM.sinDatos
          ? Math.round((0 - centralUsd) * 100) / 100
          : null;

      const cuadra =
        (mHM.sinDatos && sinDatosCentral) ||
        (diferenciaUsd !== null && Math.abs(diferenciaUsd) < 1);

      let nota = 'Cuadra con el servicio central.';
      if (mHM.sinDatos && sinDatosCentral) {
        nota = 'Ambos en Pendiente de carga.';
      } else if (mHM.sinDatos && centralUsd !== null && centralUsd > 0) {
        nota = 'Sin registros en sigma_preliminar_items para este mes (servicio central tiene monto).';
      } else if (!cuadra) {
        nota = 'Diferencia real detectada frente al servicio central bajo D23 (no corregida en silencio, §1.9).';
      }

      return {
        mes: mHM.mes,
        mesCorto: mHM.mesCorto,
        mesNombre: mHM.mesNombre,
        estadoCierre: mHM.estadoCierre,
        horasMaquinaUsd: hmUsd,
        servicioCentralUsd: centralUsd,
        diferenciaUsd,
        cuadra,
        sinDatosHM: mHM.sinDatos,
        sinDatosCentral,
        nota,
      };
    });

    const delPeriodo = mensual.filter((m) => mesesSet.has(m.mes));
    const totalHMPeriodoUsd = delPeriodo.reduce((s, m) => s + m.horasMaquinaUsd, 0);
    const hayCentral = delPeriodo.some((m) => m.servicioCentralUsd !== null);
    const totalCentralPeriodoUsd = hayCentral
      ? delPeriodo.reduce((s, m) => s + (m.servicioCentralUsd || 0), 0)
      : null;
    const diferenciaPeriodoUsd =
      totalCentralPeriodoUsd !== null
        ? Math.round((totalHMPeriodoUsd - totalCentralPeriodoUsd) * 100) / 100
        : null;
    const mesesConDiferencia = delPeriodo.filter((m) => !m.cuadra).length;
    const cuadraPeriodo = mesesConDiferencia === 0;

    const notaGeneral = cuadraPeriodo
      ? 'Los totales mensuales de Horas Máquina coinciden con el servicio central.'
      : `Se detectaron diferencias reales frente al servicio central en ${mesesConDiferencia} mes(es) del período (D23; no corregidas en silencio).`;

    return {
      mensual,
      totalHMPeriodoUsd,
      totalCentralPeriodoUsd,
      diferenciaPeriodoUsd,
      cuadraPeriodo,
      mesesConDiferencia,
      disponible: true,
      notaGeneral,
    };
  } catch {
    return {
      mensual: [],
      totalHMPeriodoUsd: distribucionMensual
        .filter((m) => mesesSet.has(m.mes))
        .reduce((s, m) => s + m.totalUsd, 0),
      totalCentralPeriodoUsd: null,
      diferenciaPeriodoUsd: null,
      cuadraPeriodo: false,
      mesesConDiferencia: 0,
      disponible: false,
      notaGeneral: 'No se pudo consultar el servicio central para conciliar.',
    };
  }
}

function buildResultadoVacio(args: {
  anio: number;
  mesesConsultados: number[];
  periodoLabel: string;
  estadoCierre: EstadoCierreMes | 'mixto';
  etiquetaEstado: string;
  requiereSesionSupabase: boolean;
  mensajeEstado: string;
  advertencias: string[];
}): ResultadoHorasMaquina {
  return {
    anio: args.anio,
    mesesConsultados: args.mesesConsultados,
    periodoLabel: args.periodoLabel,
    estadoCierre: args.estadoCierre,
    etiquetaEstado: args.etiquetaEstado,
    sinDatos: true,
    requiereSesionSupabase: args.requiereSesionSupabase,
    mensajeEstado: args.mensajeEstado,
    advertencias: args.advertencias,
    kpis: {
      gastoTotalUsd: 0,
      ajusteNormalizacionUsd: 0,
      gastoConAjusteUsd: 0,
      horasAcumuladas: null,
      fuenteHoras: 'sin_datos',
      tarifaPromedioUsd: null,
      totalEquipos: 0,
      totalProyectos: 0,
      totalRegistros: 0,
      registrosConDiferencia: 0,
      registrosSinValidacion: 0,
      montoDiferenciaValidacionUsd: 0,
    },
    porEquipo: [],
    porProyecto: [],
    distribucionMensual: MESES_SIGMA.map((m) => ({
      anio: args.anio,
      mes: m.num,
      mesCorto: m.corto,
      mesNombre: m.nombre,
      estadoCierre: getEstadoCierreMes(args.anio, m.num),
      sinDatos: true,
      etiquetaEstado: 'Pendiente de carga',
      totalUsd: 0,
      ajusteUsd: 0,
      horas: null,
      porTipoUsd: crearMapaTiposCero(),
      porTipoHoras: crearMapaTiposNull(),
      registrosCount: 0,
    })),
    registros: [],
    zonasDisponibles: [...ZONAS_HM_PRINCIPALES],
    proyectosDisponibles: [],
    conciliacion: {
      mensual: [],
      totalHMPeriodoUsd: 0,
      totalCentralPeriodoUsd: null,
      diferenciaPeriodoUsd: null,
      cuadraPeriodo: true,
      mesesConDiferencia: 0,
      disponible: false,
      notaGeneral: 'Sin datos para conciliar.',
    },
    otrosSinClasificar: {
      equiposCount: 0,
      registrosCount: 0,
      totalUsd: 0,
      detalleTiposOriginales: [],
    },
  };
}
