/**
 * Utilitario central de formato venezolano (CONTEXTO.md §4.3, D7)
 * y manejo de meses sin datos (§4.4) para todo SIGMA.
 *
 * Reglas:
 * - Miles con punto (.), decimales con coma (,): 1.234.567 · 1.234.567,89 · 65,4 %
 * - Montos en USD sin decimales por defecto en tarjetas y tablas;
 *   con ".00 Decimales" activo, muestra 2 decimales con coma.
 * - Nunca "%%".
 * - Variaciones con ▲ / ▼ (▲ rojo si el costo sube, ▼ verde si baja).
 * - Meses sin carga: "Pendiente de carga", nunca 0.
 */

export const PENDIENTE_DE_CARGA = 'Pendiente de carga';
export const INFORMACION_NO_DISPONIBLE = 'Información no disponible';

let _mostrarDecimalesGlobal = false;

/** Activa o desactiva el modo ".00 Decimales" de forma global (§4.3). */
export function setMostrarDecimalesGlobal(activo: boolean): void {
  _mostrarDecimalesGlobal = Boolean(activo);
}

/** Devuelve si el modo ".00 Decimales" global está activo. */
export function getMostrarDecimalesGlobal(): boolean {
  return _mostrarDecimalesGlobal;
}

/** Convierte de forma segura cualquier valor a número finito. */
export function toFiniteNumber(value: unknown, fallback = 0): number {
  if (value === null || value === undefined || value === '') return fallback;
  if (typeof value === 'number') return Number.isFinite(value) ? value : fallback;
  if (typeof value === 'boolean') return value ? 1 : 0;
  if (typeof value === 'string') {
    const clean = value.trim().replace(/%/g, '').replace(/USD/gi, '').replace(/\$/g, '').trim();
    if (!clean) return fallback;
    if (clean.includes(',') && clean.includes('.')) {
      const normalized =
        clean.lastIndexOf(',') > clean.lastIndexOf('.')
          ? clean.replace(/\./g, '').replace(',', '.')
          : clean.replace(/,/g, '');
      const parsed = parseFloat(normalized);
      return Number.isFinite(parsed) ? parsed : fallback;
    }
    if (clean.includes(',')) {
      const parsed = parseFloat(clean.replace(',', '.'));
      return Number.isFinite(parsed) ? parsed : fallback;
    }
    const parsed = parseFloat(clean);
    return Number.isFinite(parsed) ? parsed : fallback;
  }
  return fallback;
}

/**
 * Formatea un número en estilo venezolano determinista (independiente del locale ICU del navegador).
 * Ejemplos:
 *   formatNumeroVE(1234567) -> "1.234.567"
 *   formatNumeroVE(1234567.89, 2) -> "1.234.567,89"
 *   formatNumeroVE(1234.5, 1) -> "1.234,5"
 */
export function formatNumeroVE(
  value: unknown,
  decimals = 0,
  minDecimals?: number
): string {
  const num = toFiniteNumber(value, 0);
  const safeDec = Math.max(0, Math.min(6, Math.floor(decimals)));
  const safeMin = minDecimals !== undefined ? Math.max(0, Math.min(safeDec, Math.floor(minDecimals))) : safeDec;

  const isNeg = num < 0 && Math.abs(num) >= Math.pow(10, -safeDec) / 2;
  const fixed = Math.abs(num).toFixed(safeDec);
  const [intPart, rawFrac = ''] = fixed.split('.');

  const intWithDots = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, '.');

  let fracPart = rawFrac;
  if (safeMin < safeDec && fracPart.length > 0) {
    let end = fracPart.length;
    while (end > safeMin && fracPart[end - 1] === '0') end--;
    fracPart = fracPart.slice(0, end);
  }

  const sign = isNeg ? '-' : '';
  return fracPart.length > 0 ? `${sign}${intWithDots},${fracPart}` : `${sign}${intWithDots}`;
}

export interface FormatUSDOptions {
  /** Si true, muestra 2 decimales con coma (ej. 1.234,56). Por defecto false (sin decimales). */
  decimales?: boolean;
  /** Prefijo monetario: '$' (por defecto) o '' si se muestra con sufijo USD. */
  simbolo?: '$' | '';
  /** Sufijo opcional: 'USD' o '' (por defecto ''). */
  sufijo?: 'USD' | '';
}

/**
 * Formatea un monto en USD en formato venezolano.
 * Por defecto: "$1.234.567" (sin decimales) o "$1.234.567,89" si decimales=true.
 */
export function formatUSDVE(
  value: unknown,
  decimalesOrOptions?: boolean | FormatUSDOptions
): string {
  const opts: FormatUSDOptions =
    decimalesOrOptions === undefined
      ? { decimales: _mostrarDecimalesGlobal, simbolo: '$', sufijo: '' }
      : typeof decimalesOrOptions === 'boolean'
      ? { decimales: decimalesOrOptions, simbolo: '$', sufijo: '' }
      : {
          decimales: decimalesOrOptions.decimales ?? _mostrarDecimalesGlobal,
          simbolo: '$',
          sufijo: '',
          ...decimalesOrOptions,
        };

  const num = toFiniteNumber(value, 0);
  const dec = opts.decimales ? 2 : 0;
  const isNeg = num < 0 && Math.abs(num) >= (dec === 2 ? 0.005 : 0.5);
  const absFormatted = formatNumeroVE(Math.abs(num), dec);
  const sign = isNeg ? '-' : '';
  const sym = opts.simbolo ?? '$';
  const suf = opts.sufijo ? ` ${opts.sufijo}` : '';
  return `${sign}${sym}${absFormatted}${suf}`;
}

/**
 * Reemplazo unificado en formato venezolano para llamadas a toLocaleString / Intl.NumberFormat.
 * Garantiza separador de miles con punto (.) incluso en 4 dígitos y coma (,) para decimales.
 * Si `esMoneda` o `style === 'currency'`, respeta el botón global ".00 Decimales" cuando no se
 * solicitan decimales fijos mayores que 0.
 */
export function formatLocaleVE(
  value: unknown,
  options?: {
    style?: string;
    currency?: string;
    minimumFractionDigits?: number;
    maximumFractionDigits?: number;
    respetarToggleDecimales?: boolean;
  }
): string {
  const isCurrency = options?.style === 'currency';
  let minD = options?.minimumFractionDigits;
  let maxD = options?.maximumFractionDigits;

  if (options?.respetarToggleDecimales || (isCurrency && maxD === 0)) {
    if (_mostrarDecimalesGlobal) {
      minD = 2;
      maxD = 2;
    }
  }

  if (maxD === undefined && minD === undefined) {
    // Por defecto: si es moneda usa toggle global; si es número entero o decimal, hasta 2 decimales sin ceros extra
    if (isCurrency) {
      return formatUSDVE(value, _mostrarDecimalesGlobal);
    }
    const num = toFiniteNumber(value, 0);
    const hasFrac = Math.abs(num % 1) > 1e-6;
    return formatNumeroVE(num, hasFrac ? 2 : 0, 0);
  }

  const finalMax = maxD ?? minD ?? 0;
  const finalMin = minD ?? 0;
  const formatted = formatNumeroVE(value, finalMax, finalMin);
  if (isCurrency) {
    return formatted.startsWith('-') ? `-$${formatted.slice(1)}` : `$${formatted}`;
  }
  return formatted;
}

/**
 * Formatea un monto compacto en formato venezolano (ej. "$1,2 M", "$450,5 k").
 */
export function formatUSDCompactoVE(value: unknown, decimales = 1): string {
  const num = toFiniteNumber(value, 0);
  const sign = num < 0 ? '-' : '';
  const abs = Math.abs(num);
  if (abs >= 1_000_000) {
    return `${sign}$${formatNumeroVE(abs / 1_000_000, decimales)} M`;
  }
  if (abs >= 1_000) {
    return `${sign}$${formatNumeroVE(abs / 1_000, decimales)} k`;
  }
  return `${sign}$${formatNumeroVE(abs, 0)}`;
}

/**
 * Formatea un porcentaje en formato venezolano: "65,4 %".
 * Garantiza que nunca aparezca "%%".
 */
export function formatPorcentajeVE(value: unknown, decimals = 1): string {
  const num = toFiniteNumber(value, 0);
  return `${formatNumeroVE(num, decimals)} %`;
}

/**
 * Calcula y formatea un porcentaje a partir de numerador y denominador.
 * Nunca produce NaN, Infinity ni "%%".
 */
export function calcPorcentajeVE(
  numerator: unknown,
  denominator: unknown,
  decimals = 1
): string {
  const num = toFiniteNumber(numerator, 0);
  const den = toFiniteNumber(denominator, 0);
  if (den === 0) return formatPorcentajeVE(0, decimals);
  return formatPorcentajeVE((num / den) * 100, decimals);
}

/**
 * Formatea una variación porcentual según §4.3:
 * - ▲ en rojo cuando el costo sube (> 0)
 * - ▼ en verde cuando el costo baja (< 0)
 * - Sin flecha y gris cuando es 0
 */
export function formatVariacionVE(
  pct: unknown,
  decimals = 1
): {
  texto: string;
  direccion: 'sube' | 'baja' | 'igual';
  colorClass: string;
  badgeClass: string;
} {
  const num = toFiniteNumber(pct, 0);
  const umbral = Math.pow(10, -decimals) / 2;
  if (num > umbral) {
    return {
      texto: `▲ ${formatNumeroVE(Math.abs(num), decimals)} %`,
      direccion: 'sube',
      colorClass: 'text-red-600',
      badgeClass: 'bg-red-50 text-red-700 border-red-200',
    };
  }
  if (num < -umbral) {
    return {
      texto: `▼ ${formatNumeroVE(Math.abs(num), decimals)} %`,
      direccion: 'baja',
      colorClass: 'text-emerald-600',
      badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    };
  }
  return {
    texto: `${formatNumeroVE(0, decimals)} %`,
    direccion: 'igual',
    colorClass: 'text-slate-500',
    badgeClass: 'bg-slate-100 text-slate-600 border-slate-200',
  };
}

/**
 * Devuelve "Pendiente de carga" si el mes/dato está marcado sin carga (§4.4),
 * o el monto formateado en USD venezolano en caso contrario.
 */
export function formatMontoOPendiente(
  value: unknown,
  pendiente: boolean,
  decimales = false
): string {
  if (pendiente) return PENDIENTE_DE_CARGA;
  return formatUSDVE(value, decimales);
}

/**
 * Colores oficiales de las 5 categorías (§4.7):
 * Materiales azul, Servicios naranja, MOD verde, HM morado, Indirectos ámbar.
 */
export const COLORES_CATEGORIA_SIGMA = {
  'Materiales Directos': { hex: '#2563EB', bg: 'bg-blue-50', text: 'text-blue-700', border: 'border-blue-200' },
  'Servicios Directos': { hex: '#EA580C', bg: 'bg-orange-50', text: 'text-orange-700', border: 'border-orange-200' },
  'Servicios': { hex: '#EA580C', bg: 'bg-orange-50', text: 'text-orange-700', border: 'border-orange-200' },
  'Mano de Obra Directa': { hex: '#16A34A', bg: 'bg-emerald-50', text: 'text-emerald-700', border: 'border-emerald-200' },
  'Horas Máquina': { hex: '#7C3AED', bg: 'bg-purple-50', text: 'text-purple-700', border: 'border-purple-200' },
  'Horas Maquina': { hex: '#7C3AED', bg: 'bg-purple-50', text: 'text-purple-700', border: 'border-purple-200' },
  'Costos Indirectos': { hex: '#D97706', bg: 'bg-amber-50', text: 'text-amber-700', border: 'border-amber-200' },
} as const;
