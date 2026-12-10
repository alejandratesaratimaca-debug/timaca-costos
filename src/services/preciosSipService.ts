import { isSupabaseConfigured, supabase } from '../lib/supabaseClient';

export type TipoEventoBitacoraPrecio = 'sincronizacion' | 'ajuste_manual' | 'reversion';

export interface BitacoraPrecioSipRow {
  id: string;
  codigo: string;
  descripcion: string | null;
  precio_anterior: number;
  precio_nuevo: number;
  orden_compra: string | null;
  fecha_oc: string | null;
  proveedor: string | null;
  aplica_desde: string;
  tipo_evento: TipoEventoBitacoraPrecio;
  motivo: string | null;
  usuario: string;
  created_at: string;
}

export interface NuevaEntradaBitacoraPrecio {
  codigo: string;
  descripcion?: string;
  precio_anterior: number;
  precio_nuevo: number;
  orden_compra?: string;
  fecha_oc?: string;
  proveedor?: string;
  aplica_desde?: string;
  tipo_evento?: TipoEventoBitacoraPrecio;
  motivo?: string;
  usuario: string;
}

export interface TasaBcvRow {
  fecha: string; // YYYY-MM-DD
  tasa_bcv: number;
  fuente?: string;
  usuario?: string | null;
  updated_at?: string;
}

export const FECHA_MINIMA_VIGENCIA_PRECIO = '2026-07-01';
const TASAS_BCV_CACHE_KEY = 'sigma_tasas_bcv_readonly_cache_v1';

/**
 * Verifica si existe una sesión activa de Supabase Auth.
 * Para escribir en la bitácora o importar tasas BCV no se permite respaldo local.
 */
export async function verificarSesionSupabase(): Promise<{
  autenticado: boolean;
  email?: string;
  mensaje?: string;
}> {
  if (!isSupabaseConfigured() || !supabase) {
    return {
      autenticado: false,
      mensaje:
        'Supabase no está configurado en este entorno. Inicia sesión con tu cuenta de Supabase para registrar cambios.',
    };
  }
  try {
    const { data, error } = await supabase.auth.getSession();
    if (error || !data?.session?.user) {
      return {
        autenticado: false,
        mensaje:
          'Entraste con el acceso de respaldo local. Para sincronizar precios en la bitácora o importar tasas BCV debes iniciar sesión con tu cuenta de Supabase.',
      };
    }
    return {
      autenticado: true,
      email: data.session.user.email || undefined,
    };
  } catch {
    return {
      autenticado: false,
      mensaje:
        'No se pudo validar la sesión de Supabase. Inicia sesión nuevamente para registrar cambios.',
    };
  }
}

function isMissingTableError(error: any): boolean {
  const code = String(error?.code || '');
  const msg = String(error?.message || '').toLowerCase();
  return (
    code === '42P01' ||
    code === 'PGRST205' ||
    msg.includes('does not exist') ||
    msg.includes('schema cache')
  );
}

/**
 * Lee la bitácora inmutable de precios SIP (solo lectura).
 */
export async function listarBitacoraPreciosSip(): Promise<{
  items: BitacoraPrecioSipRow[];
  missingTable: boolean;
  error?: string;
}> {
  if (!isSupabaseConfigured() || !supabase) {
    return { items: [], missingTable: false };
  }
  try {
    const { data, error } = await supabase
      .from('sigma_precios_sip_bitacora')
      .select(
        'id,codigo,descripcion,precio_anterior,precio_nuevo,orden_compra,fecha_oc,proveedor,aplica_desde,tipo_evento,motivo,usuario,created_at'
      )
      .order('created_at', { ascending: false })
      .limit(2000);

    if (error) {
      if (isMissingTableError(error)) {
        return { items: [], missingTable: true };
      }
      return { items: [], missingTable: false, error: error.message };
    }

    const items: BitacoraPrecioSipRow[] = (data || []).map((row: any) => ({
      id: String(row.id),
      codigo: String(row.codigo || '').trim().toUpperCase(),
      descripcion: row.descripcion ?? null,
      precio_anterior: Number(row.precio_anterior) || 0,
      precio_nuevo: Number(row.precio_nuevo) || 0,
      orden_compra: row.orden_compra ?? null,
      fecha_oc: row.fecha_oc ?? null,
      proveedor: row.proveedor ?? null,
      aplica_desde: String(row.aplica_desde || FECHA_MINIMA_VIGENCIA_PRECIO),
      tipo_evento: (row.tipo_evento || 'sincronizacion') as TipoEventoBitacoraPrecio,
      motivo: row.motivo ?? null,
      usuario: String(row.usuario || ''),
      created_at: String(row.created_at || ''),
    }));

    return { items, missingTable: false };
  } catch (err: any) {
    return {
      items: [],
      missingTable: false,
      error: err?.message || 'Error consultando la bitácora de precios SIP.',
    };
  }
}

/**
 * Devuelve el último registro por código (la bitácora viene ordenada de más reciente a más antigua).
 */
export function mapearPrecioVigenteBitacora(
  bitacora: BitacoraPrecioSipRow[]
): Record<string, BitacoraPrecioSipRow> {
  const mapa: Record<string, BitacoraPrecioSipRow> = {};
  for (const row of bitacora) {
    const cod = (row.codigo || '').trim().toUpperCase();
    if (!cod) continue;
    if (!mapa[cod]) {
      mapa[cod] = row;
    }
  }
  return mapa;
}

/**
 * Inserta una o más filas inmutables en sigma_precios_sip_bitacora.
 * Exige sesión activa de Supabase y vigencia >= 2026-07-01 (P2 / D19).
 */
export async function registrarEnBitacoraPreciosSip(
  entradas: NuevaEntradaBitacoraPrecio[]
): Promise<{ ok: boolean; insertados: BitacoraPrecioSipRow[]; error?: string }> {
  if (!entradas.length) {
    return { ok: true, insertados: [] };
  }

  const sesion = await verificarSesionSupabase();
  if (!sesion.autenticado || !supabase) {
    return {
      ok: false,
      insertados: [],
      error: sesion.mensaje || 'Sesión de Supabase requerida.',
    };
  }

  const filas = entradas.map((e) => {
    const aplica =
      e.aplica_desde && e.aplica_desde >= FECHA_MINIMA_VIGENCIA_PRECIO
        ? e.aplica_desde
        : FECHA_MINIMA_VIGENCIA_PRECIO;
    return {
      codigo: String(e.codigo || '').trim().toUpperCase(),
      descripcion: e.descripcion ? String(e.descripcion).slice(0, 300) : null,
      precio_anterior: Number(e.precio_anterior) || 0,
      precio_nuevo: Number(e.precio_nuevo) || 0,
      orden_compra: e.orden_compra || null,
      fecha_oc: e.fecha_oc || null,
      proveedor: e.proveedor || null,
      aplica_desde: aplica,
      tipo_evento: e.tipo_evento || 'sincronizacion',
      motivo: e.motivo || null,
      usuario: e.usuario || sesion.email || 'Usuario SIGMA',
    };
  });

  try {
    const { data, error } = await supabase
      .from('sigma_precios_sip_bitacora')
      .insert(filas)
      .select(
        'id,codigo,descripcion,precio_anterior,precio_nuevo,orden_compra,fecha_oc,proveedor,aplica_desde,tipo_evento,motivo,usuario,created_at'
      );

    if (error) {
      if (isMissingTableError(error)) {
        return {
          ok: false,
          insertados: [],
          error:
            'La tabla sigma_precios_sip_bitacora aún no ha sido creada en Supabase. Aplica la migración 20261209_sigma_precios_sip_bitacora.sql.',
        };
      }
      return { ok: false, insertados: [], error: error.message };
    }

    const insertados: BitacoraPrecioSipRow[] = (data || []).map((row: any) => ({
      id: String(row.id),
      codigo: String(row.codigo || '').trim().toUpperCase(),
      descripcion: row.descripcion ?? null,
      precio_anterior: Number(row.precio_anterior) || 0,
      precio_nuevo: Number(row.precio_nuevo) || 0,
      orden_compra: row.orden_compra ?? null,
      fecha_oc: row.fecha_oc ?? null,
      proveedor: row.proveedor ?? null,
      aplica_desde: String(row.aplica_desde || FECHA_MINIMA_VIGENCIA_PRECIO),
      tipo_evento: (row.tipo_evento || 'sincronizacion') as TipoEventoBitacoraPrecio,
      motivo: row.motivo ?? null,
      usuario: String(row.usuario || ''),
      created_at: String(row.created_at || ''),
    }));

    return { ok: true, insertados };
  } catch (err: any) {
    return {
      ok: false,
      insertados: [],
      error: err?.message || 'Error al registrar en la bitácora de precios SIP.',
    };
  }
}

/**
 * Lee las tasas BCV registradas en sigma_tasas_bcv.
 * Solo la lectura puede usar respaldo en caché local si no hay conexión.
 */
export async function listarTasasBcv(): Promise<{
  tasas: Record<string, number>;
  count: number;
  missingTable: boolean;
}> {
  const leerCacheLectura = (): Record<string, number> => {
    try {
      const raw = localStorage.getItem(TASAS_BCV_CACHE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') return parsed;
      }
    } catch {}
    return {};
  };

  if (!isSupabaseConfigured() || !supabase) {
    const cache = leerCacheLectura();
    return { tasas: cache, count: Object.keys(cache).length, missingTable: false };
  }

  try {
    const { data, error } = await supabase
      .from('sigma_tasas_bcv')
      .select('fecha,tasa_bcv')
      .order('fecha', { ascending: false })
      .limit(3000);

    if (error) {
      const cache = leerCacheLectura();
      return {
        tasas: cache,
        count: Object.keys(cache).length,
        missingTable: isMissingTableError(error),
      };
    }

    const tasas: Record<string, number> = {};
    for (const row of data || []) {
      const f = String(row.fecha || '').slice(0, 10);
      const t = Number(row.tasa_bcv);
      if (f && Number.isFinite(t) && t > 0) {
        tasas[f] = t;
      }
    }

    try {
      localStorage.setItem(TASAS_BCV_CACHE_KEY, JSON.stringify(tasas));
    } catch {}

    return { tasas, count: Object.keys(tasas).length, missingTable: false };
  } catch {
    const cache = leerCacheLectura();
    return { tasas: cache, count: Object.keys(cache).length, missingTable: false };
  }
}

/**
 * Importa tasas BCV (fecha, tasa_bcv) en sigma_tasas_bcv.
 * Exige sesión activa de Supabase.
 */
export async function importarTasasBcv(
  filas: Array<{ fecha: string; tasa_bcv: number }>,
  usuario: string
): Promise<{ ok: boolean; totalImportadas: number; error?: string }> {
  const sesion = await verificarSesionSupabase();
  if (!sesion.autenticado || !supabase) {
    return {
      ok: false,
      totalImportadas: 0,
      error: sesion.mensaje || 'Sesión de Supabase requerida.',
    };
  }

  const mapaLimpio = new Map<string, { fecha: string; tasa_bcv: number; fuente: string; usuario: string }>();
  for (const r of filas) {
    const f = String(r.fecha || '').slice(0, 10);
    const t = Number(r.tasa_bcv);
    if (/^\d{4}-\d{2}-\d{2}$/.test(f) && Number.isFinite(t) && t > 0) {
      mapaLimpio.set(f, {
        fecha: f,
        tasa_bcv: t,
        fuente: 'excel',
        usuario: usuario || sesion.email || 'Usuario SIGMA',
      });
    }
  }

  const payload = Array.from(mapaLimpio.values());
  if (payload.length === 0) {
    return {
      ok: false,
      totalImportadas: 0,
      error: 'No se encontraron filas válidas con fecha (AAAA-MM-DD) y tasa > 0.',
    };
  }

  try {
    const { error } = await supabase
      .from('sigma_tasas_bcv')
      .upsert(payload, { onConflict: 'fecha' });

    if (error) {
      if (isMissingTableError(error)) {
        return {
          ok: false,
          totalImportadas: 0,
          error:
            'La tabla sigma_tasas_bcv aún no ha sido creada en Supabase. Aplica la migración 20261209_sigma_precios_sip_bitacora.sql.',
        };
      }
      return { ok: false, totalImportadas: 0, error: error.message };
    }

    return { ok: true, totalImportadas: payload.length };
  } catch (err: any) {
    return {
      ok: false,
      totalImportadas: 0,
      error: err?.message || 'Error importando tasas BCV.',
    };
  }
}
