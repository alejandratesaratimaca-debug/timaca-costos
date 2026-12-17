import { supabase, isSupabaseConfigured } from '../lib/supabaseClient';
import { USUARIOS_INICIALES_TIMACA } from '../types/usuarios';
import type { ResumenEjecutivoData } from '../components/daniela/ResumenEjecutivo';
import type { CapexModuleData } from '../components/daniela/CapexModule';
import type { ManttoActivosData } from '../components/daniela/ManttoActivosModule';
import type { HorasHombreData, HorasHombreIntervencion } from '../components/daniela/HorasHombreModule';

export const CORRECCIONES_LOCAL_KEY = 'timaca_correcciones_locales';
export const CORRECCIONES_REVERTED_KEY = 'timaca_correcciones_reverted';
export const COMPRAS_RECEPCION_OVERRIDES_KEY = 'timaca_compras_recepcion_overrides';
export const COMPRAS_RECEPCION_AUDIT_KEY = 'timaca_correcciones_recepcion_manual';
export const COMPRAS_PAGO_OVERRIDES_KEY = 'timaca_compras_pago_overrides';
export const COMPRAS_PAGO_AUDIT_KEY = 'timaca_correcciones_pago_manual';
export const PRECIOS_MANUALES_LOCAL_KEY = 'timaca_precios_manuales_v1';
export const CAPEX_FLOTA_LOCAL_KEY = 'TIMACA_DANIELA_CAPEX_FLOTA_OVERRIDES_V1';
export const MDO_ASIGNACIONES_LOCAL_KEY = 'TIMACA_MDO_ASIGNACIONES_V1';

export interface CloudSyncState {
  configured: boolean;
  schemaMissing: boolean;
  lastError: string | null;
  lastSyncedAt: string | null;
}

const syncState: CloudSyncState = {
  configured: isSupabaseConfigured(),
  schemaMissing: false,
  lastError: null,
  lastSyncedAt: null,
};

export function getCostosCloudSyncState(): CloudSyncState {
  return { ...syncState };
}

function isMissingTableError(error: any): boolean {
  if (!error) return false;
  const code = String(error.code || '');
  const msg = String(error.message || '').toLowerCase();
  return (
    code === 'PGRST205' ||
    code === '42P01' ||
    msg.includes('could not find the table') ||
    msg.includes('does not exist') ||
    msg.includes('404')
  );
}

function handleSupabaseError(error: any) {
  if (!error) return;
  if (isMissingTableError(error)) {
    syncState.schemaMissing = true;
    syncState.lastError = 'Falta ejecutar la migración SQL de sincronización en Supabase.';
  } else {
    syncState.lastError = error.message || 'Error de conexión con Supabase';
  }
}

export function getActiveCostosUsername(): string {
  try {
    const raw = localStorage.getItem('TIMACA_AUTH_USER');
    if (raw) {
      const u = JSON.parse(raw);
      if (u?.usuario || u?.correo || u?.nombre) {
        return String(u.usuario || u.correo || u.nombre).trim();
      }
    }
    const activeId =
      localStorage.getItem('TIMACA_ACTIVE_USER_ID') ||
      localStorage.getItem('TIMACA_ACTIVE_USER_ID_V7_PERMISOS_HSE');
    if (activeId) {
      const found = USUARIOS_INICIALES_TIMACA.find((u) => u.id === activeId);
      if (found) return String(found.usuario || found.correo || found.nombre).trim();
    }
  } catch {
    // ignore
  }
  return 'usuario';
}

export function buildCorrectionKey(entry: any): string {
  const rid = entry?.recordId ?? entry?.id;
  if (rid !== undefined && rid !== null && String(rid).trim() !== '') {
    return String(rid).trim();
  }
  const doc = String(entry?.documento || entry?.dp || entry?.sc || entry?.oc || entry?.numero || '').trim();
  const cod = String(entry?.codigo || '').trim();
  if (doc || cod) return `${doc}-${cod}`;
  return `MANUAL-${Date.now()}`;
}

export function readLocalCorrecciones(): any[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(CORRECCIONES_LOCAL_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function writeLocalCorrecciones(list: any[], detail: any = { source: 'cloud_sync' }): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(CORRECCIONES_LOCAL_KEY, JSON.stringify(list));
    window.dispatchEvent(new CustomEvent('timaca:correccion-aplicada', { detail }));
  } catch {
    // ignore quota errors
  }
}

function buildCorreccionRow(entry: any) {
  const recordKey = buildCorrectionKey(entry);
  return {
    record_key: recordKey,
    tipo_item: String(entry?.tipoItem || entry?.tipo || ''),
    documento: String(entry?.documento || entry?.dp || entry?.sc || entry?.numero || ''),
    codigo: String(entry?.codigo || ''),
    nueva_cuenta: String(entry?.nuevaCuenta || entry?.cuentaAuxiliar || ''),
    nuevo_proyecto: String(entry?.nuevoProyecto || ''),
    nuevo_mes: String(entry?.nuevoMes || ''),
    motivo: String(entry?.motivo || ''),
    usuario: String(entry?.usuario || getActiveCostosUsername()),
    payload: { ...entry, recordId: entry?.recordId ?? recordKey },
    activo: true,
    updated_at: new Date().toISOString(),
  };
}

export async function pullCloudCorrecciones(emitEvent = true): Promise<any[]> {
  const localList = readLocalCorrecciones();
  if (!supabase) return localList;

  try {
    const { data, error } = await supabase
      .from('costos_correcciones')
      .select('record_key, payload, activo, updated_at')
      .order('updated_at', { ascending: false })
      .limit(5000);

    if (error) {
      handleSupabaseError(error);
      return localList;
    }

    syncState.schemaMissing = false;
    syncState.lastError = null;
    syncState.lastSyncedAt = new Date().toISOString();

    const cloudMap = new Map<string, any>();
    const revertedKeys = new Set<string>();
    const cloudRecMap = new Map<string, any>();
    const revertedRecKeys = new Set<string>();

    for (const row of data || []) {
      const k = String(row.record_key);
      const isRecMan = String(row.tipo_item || '') === 'recepcion_manual' || k.startsWith('RECMAN-');
      if (isRecMan) {
        if (row.activo === false) {
          revertedRecKeys.add(k);
          revertedRecKeys.add(k.replace(/^RECMAN-/, ''));
          continue;
        }
        const p = (row.payload && typeof row.payload === 'object') ? row.payload : {};
        cloudRecMap.set(k, {
          ...p,
          id: p.id || k,
          recordId: String(p.recordId || k.replace(/^RECMAN-/, '')),
          tipoCorreccion: 'recepcion_manual',
          usuario: p.usuario || row.usuario || getActiveCostosUsername(),
          cloudSynced: true,
          updated_at: row.updated_at,
        });
        continue;
      }

      if (row.activo === false) {
        revertedKeys.add(k);
        continue;
      }
      const p = (row.payload && typeof row.payload === 'object') ? row.payload : {};
      cloudMap.set(k, {
        ...p,
        recordId: p.recordId ?? k,
        cloudSynced: true,
        updated_at: row.updated_at,
      });
    }

    // Mantener correcciones locales aún no subidas que no hayan sido revertidas en la nube
    for (const item of localList) {
      const k = buildCorrectionKey(item);
      if (revertedKeys.has(k)) continue;
      if (!cloudMap.has(k) && !item.cloudSynced) {
        cloudMap.set(k, item);
      }
    }

    const merged = Array.from(cloudMap.values());
    if (typeof window !== 'undefined') {
      localStorage.setItem(CORRECCIONES_LOCAL_KEY, JSON.stringify(merged));

      // Sincronizar Recepciones Manuales (auditoría + overrides) entre usuarios
      try {
        const rawRec = localStorage.getItem(COMPRAS_RECEPCION_AUDIT_KEY);
        const localRecs: any[] = rawRec ? JSON.parse(rawRec) : [];
        const activeUser = getActiveCostosUsername();
        const unsyncedRecs: any[] = [];

        if (Array.isArray(localRecs)) {
          for (const item of localRecs) {
            const recId = String(item?.recordId || '').trim();
            const recKey = String(item?.id || '').startsWith('RECMAN-')
              ? String(item.id)
              : `RECMAN-${recId}`;
            if (!recKey || revertedRecKeys.has(recKey) || (recId && revertedRecKeys.has(recId))) continue;
            if (!cloudRecMap.has(recKey)) {
              // Corregir atribuciones locales previas que cayeron en 'drivero' por defecto cuando el usuario activo es otro
              const fixedItem = {
                ...item,
                usuario:
                  (!item.usuario || item.usuario === 'drivero') && activeUser && activeUser !== 'drivero' && activeUser !== 'usuario'
                    ? activeUser
                    : (item.usuario || activeUser),
              };
              cloudRecMap.set(recKey, fixedItem);
              unsyncedRecs.push(fixedItem);
            }
          }
        }

        const mergedRecs = Array.from(cloudRecMap.values());
        localStorage.setItem(COMPRAS_RECEPCION_AUDIT_KEY, JSON.stringify(mergedRecs));

        const rawOv = localStorage.getItem(COMPRAS_RECEPCION_OVERRIDES_KEY);
        const mapOv: Record<string, any> = rawOv ? JSON.parse(rawOv) : {};
        // Purgar claves heredadas OC:* y registros revertidos para evitar que reaparezcan como recepcionados
        for (const existingKey of Object.keys(mapOv)) {
          if (existingKey.startsWith('OC:')) {
            delete mapOv[existingKey];
          }
        }
        for (const rk of revertedRecKeys) {
          delete mapOv[rk];
        }
        for (const rec of mergedRecs) {
          const rid = String(rec?.recordId || '').trim();
          if (!rid) continue;
          const valParts = String(rec?.valorNuevo || '').split('|');
          const recepcionVal = String(rec?.recepcion || valParts[0] || 'RECEPCIONADA').trim() || 'RECEPCIONADA';
          const fechaVal = String(rec?.fechaRecepcion || rec?.fechaMovimiento || '').trim();
          mapOv[rid] = {
            recepcion: recepcionVal,
            fecha_recepcion: fechaVal,
            recepcion_manual: 1,
          };
        }
        localStorage.setItem(COMPRAS_RECEPCION_OVERRIDES_KEY, JSON.stringify(mapOv));

        if (unsyncedRecs.length > 0) {
          void upsertCloudRecepcionesManuales(unsyncedRecs);
        }
      } catch {
        // ignore localStorage errors
      }

      if (emitEvent) {
        window.dispatchEvent(new CustomEvent('timaca:correccion-aplicada', { detail: { source: 'supabase_pull' } }));
      }
    }
    return merged;
  } catch (err: any) {
    handleSupabaseError(err);
    return localList;
  }
}

export async function upsertCloudRecepcionesManuales(entries: any[]): Promise<{ ok: boolean; cloudSynced: boolean; count: number }> {
  if (!entries || entries.length === 0) return { ok: true, cloudSynced: true, count: 0 };
  if (!supabase) return { ok: true, cloudSynced: false, count: entries.length };

  try {
    const activeUser = getActiveCostosUsername();
    const nowIso = new Date().toISOString();
    const rows = entries.map((e) => {
      const recId = String(e?.recordId || '').trim();
      const recordKey = String(e?.id || '').startsWith('RECMAN-') ? String(e.id) : `RECMAN-${recId}`;
      const usuario = String(e?.usuario || activeUser);
      return {
        record_key: recordKey,
        tipo_item: 'recepcion_manual',
        documento: String(e?.documento || ''),
        codigo: String(e?.codigo || ''),
        nueva_cuenta: String(e?.cuentaAuxiliar || e?.nuevaCuenta || ''),
        nuevo_proyecto: String(e?.nuevoProyecto || ''),
        nuevo_mes: String(e?.nombreMes || ''),
        motivo: String(e?.motivo || ''),
        usuario,
        payload: { ...e, id: recordKey, recordId: recId, usuario, cloudSynced: true },
        activo: true,
        updated_at: nowIso,
      };
    });

    for (let i = 0; i < rows.length; i += 200) {
      const chunk = rows.slice(i, i + 200);
      const { error } = await supabase
        .from('costos_correcciones')
        .upsert(chunk, { onConflict: 'record_key' });
      if (error) {
        handleSupabaseError(error);
        return { ok: false, cloudSynced: false, count: rows.length };
      }
    }
    syncState.schemaMissing = false;
    syncState.lastSyncedAt = nowIso;
    return { ok: true, cloudSynced: true, count: rows.length };
  } catch (err: any) {
    handleSupabaseError(err);
    return { ok: false, cloudSynced: false, count: entries.length };
  }
}

export async function revertCloudRecepcionesManuales(recordIds: string[]): Promise<{ ok: boolean; cloudSynced: boolean }> {
  if (!recordIds || recordIds.length === 0) return { ok: true, cloudSynced: true };
  if (!supabase) return { ok: true, cloudSynced: false };
  try {
    const keys = recordIds
      .map((id) => String(id || '').trim())
      .filter(Boolean)
      .map((id) => (id.startsWith('RECMAN-') ? id : `RECMAN-${id}`));
    if (keys.length === 0) return { ok: true, cloudSynced: true };
    const { error } = await supabase
      .from('costos_correcciones')
      .update({ activo: false, updated_at: new Date().toISOString() })
      .in('record_key', keys);
    if (error) {
      handleSupabaseError(error);
      return { ok: false, cloudSynced: false };
    }
    syncState.lastSyncedAt = new Date().toISOString();
    return { ok: true, cloudSynced: true };
  } catch (err: any) {
    handleSupabaseError(err);
    return { ok: false, cloudSynced: false };
  }
}

export async function upsertCloudCorreccion(entry: any): Promise<{ ok: boolean; cloudSynced: boolean; schemaMissing?: boolean }> {
  const existing = readLocalCorrecciones();
  const targetKey = buildCorrectionKey(entry);
  const filtered = existing.filter((x) => buildCorrectionKey(x) !== targetKey);
  const enriched = {
    ...entry,
    recordId: entry?.recordId ?? targetKey,
    usuario: entry?.usuario || getActiveCostosUsername(),
    fecha: entry?.fecha || new Date().toISOString(),
  };
  filtered.push(enriched);
  writeLocalCorrecciones(filtered, enriched);

  if (!supabase) return { ok: true, cloudSynced: false };
  try {
    const row = buildCorreccionRow(enriched);
    const { error } = await supabase
      .from('costos_correcciones')
      .upsert(row, { onConflict: 'record_key' });
    if (error) {
      handleSupabaseError(error);
      return { ok: false, cloudSynced: false, schemaMissing: syncState.schemaMissing };
    }
    syncState.schemaMissing = false;
    syncState.lastSyncedAt = new Date().toISOString();
    return { ok: true, cloudSynced: true };
  } catch (err: any) {
    handleSupabaseError(err);
    return { ok: false, cloudSynced: false, schemaMissing: syncState.schemaMissing };
  }
}

export async function upsertCloudCorreccionesBatch(entries: any[]): Promise<{ ok: boolean; cloudSynced: boolean; count: number }> {
  if (!entries || entries.length === 0) return { ok: true, cloudSynced: true, count: 0 };

  const localMap = new Map<string, any>();
  for (const item of readLocalCorrecciones()) {
    localMap.set(buildCorrectionKey(item), item);
  }
  const rows: any[] = [];
  for (const entry of entries) {
    const enriched = {
      ...entry,
      recordId: entry?.recordId ?? buildCorrectionKey(entry),
      usuario: entry?.usuario || getActiveCostosUsername(),
    };
    localMap.set(buildCorrectionKey(enriched), enriched);
    rows.push(buildCorreccionRow(enriched));
  }
  writeLocalCorrecciones(Array.from(localMap.values()), { count: entries.length });

  if (!supabase) return { ok: true, cloudSynced: false, count: entries.length };
  try {
    const CHUNK = 200;
    for (let i = 0; i < rows.length; i += CHUNK) {
      const slice = rows.slice(i, i + CHUNK);
      const { error } = await supabase
        .from('costos_correcciones')
        .upsert(slice, { onConflict: 'record_key' });
      if (error) {
        handleSupabaseError(error);
        return { ok: false, cloudSynced: false, count: i };
      }
    }
    syncState.schemaMissing = false;
    syncState.lastSyncedAt = new Date().toISOString();
    return { ok: true, cloudSynced: true, count: rows.length };
  } catch (err: any) {
    handleSupabaseError(err);
    return { ok: false, cloudSynced: false, count: 0 };
  }
}

export async function revertCloudCorreccion(recordId: string): Promise<{ ok: boolean; cloudSynced: boolean }> {
  const key = String(recordId).trim();
  const filtered = readLocalCorrecciones().filter(
    (x) =>
      String(x.recordId ?? '') !== key &&
      String(x.id ?? '') !== key &&
      `${x.documento || ''}-${x.codigo || ''}` !== key
  );
  writeLocalCorrecciones(filtered, { recordId: key, action: 'revert' });

  if (!supabase) return { ok: true, cloudSynced: false };
  try {
    const { error } = await supabase
      .from('costos_correcciones')
      .update({ activo: false, updated_at: new Date().toISOString() })
      .eq('record_key', key);

    if (error) {
      handleSupabaseError(error);
      return { ok: false, cloudSynced: false };
    }
    syncState.schemaMissing = false;
    syncState.lastSyncedAt = new Date().toISOString();
    return { ok: true, cloudSynced: true };
  } catch (err: any) {
    handleSupabaseError(err);
    return { ok: false, cloudSynced: false };
  }
}

export async function clearAllCloudCorrecciones(): Promise<boolean> {
  writeLocalCorrecciones([], { action: 'clear' });
  if (!supabase) return false;
  try {
    const { error } = await supabase
      .from('costos_correcciones')
      .update({ activo: false, updated_at: new Date().toISOString() })
      .eq('activo', true);
    if (error) {
      handleSupabaseError(error);
      return false;
    }
    return true;
  } catch (err: any) {
    handleSupabaseError(err);
    return false;
  }
}

// =========================================================================
// 2. CAPEX / OPEX FLOTA OVERRIDES
// =========================================================================

export interface CapexFlotaOverrideItem {
  cuenta_aux: string;
  isCapex: boolean;
  motivo: string;
  updated_at?: string;
}

export function readLocalCapexFlotaOverrides(): Record<string, CapexFlotaOverrideItem> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(CAPEX_FLOTA_LOCAL_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    const out: Record<string, CapexFlotaOverrideItem> = {};
    for (const [k, v] of Object.entries(parsed || {})) {
      const normK = k.trim().toUpperCase();
      if (typeof v === 'boolean') {
        out[normK] = { cuenta_aux: normK, isCapex: v, motivo: v ? 'Reclasificado CAPEX' : 'OPEX' };
      } else if (v && typeof v === 'object') {
        out[normK] = {
          cuenta_aux: normK,
          isCapex: Boolean((v as any).isCapex),
          motivo: String((v as any).motivo || ''),
        };
      }
    }
    return out;
  } catch {
    return {};
  }
}

export async function pullCloudCapexFlotaOverrides(): Promise<Record<string, CapexFlotaOverrideItem>> {
  const localMap = readLocalCapexFlotaOverrides();
  if (!supabase) return localMap;
  try {
    const { data, error } = await supabase
      .from('costos_capex_flota')
      .select('cuenta_aux, is_capex, motivo, updated_at');
    if (error) {
      handleSupabaseError(error);
      return localMap;
    }
    syncState.schemaMissing = false;
    const merged: Record<string, CapexFlotaOverrideItem> = { ...localMap };
    for (const row of data || []) {
      const k = String(row.cuenta_aux || '').trim().toUpperCase();
      if (!k) continue;
      merged[k] = {
        cuenta_aux: k,
        isCapex: Boolean(row.is_capex),
        motivo: String(row.motivo || ''),
        updated_at: row.updated_at,
      };
    }
    if (typeof window !== 'undefined') {
      localStorage.setItem(CAPEX_FLOTA_LOCAL_KEY, JSON.stringify(merged));
    }
    return merged;
  } catch (err: any) {
    handleSupabaseError(err);
    return localMap;
  }
}

export async function upsertCloudCapexFlotaOverride(
  cuentaAux: string,
  isCapex: boolean,
  motivo = '',
  ano = '2026',
  mes = 'noviembre'
): Promise<{ cloudSaved: boolean; schemaMissing?: boolean }> {
  const key = cuentaAux.trim().toUpperCase();
  const current = readLocalCapexFlotaOverrides();
  current[key] = { cuenta_aux: key, isCapex, motivo };
  if (typeof window !== 'undefined') {
    localStorage.setItem(CAPEX_FLOTA_LOCAL_KEY, JSON.stringify(current));
  }

  if (!supabase) return { cloudSaved: false };
  try {
    const { error } = await supabase.from('costos_capex_flota').upsert(
      {
        cuenta_aux: key,
        is_capex: isCapex,
        motivo,
        ano: Number(ano) || 2026,
        mes: mes.toLowerCase(),
        usuario: getActiveCostosUsername(),
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'cuenta_aux' }
    );
    if (error) {
      handleSupabaseError(error);
      return { cloudSaved: false, schemaMissing: syncState.schemaMissing };
    }
    syncState.schemaMissing = false;
    return { cloudSaved: true };
  } catch (err: any) {
    handleSupabaseError(err);
    return { cloudSaved: false, schemaMissing: syncState.schemaMissing };
  }
}

export function applyOverridesToCapexData(
  data: CapexModuleData,
  overrides: Record<string, CapexFlotaOverrideItem>
): CapexModuleData {
  if (!data?.activosProductivos || !overrides || Object.keys(overrides).length === 0) return data;

  const disponibles = (data.activosProductivos.equiposDisponiblesMes || []).map((eq) => {
    const ov = overrides[eq.cuenta_aux.trim().toUpperCase()];
    if (!ov) return eq;
    return {
      ...eq,
      isCapex: ov.isCapex,
      motivoCapex: ov.isCapex ? (ov.motivo || eq.motivoCapex || 'CAPEX Flota (Nube)') : '',
    };
  });

  const activosCapexMes = disponibles.filter((eq) => eq.isCapex);
  const newActivosMesUsd = activosCapexMes.reduce((s, eq) => s + Number(eq.total_usd || 0), 0);
  const prevActivosMesUsd = Number(data.activosProductivos.kpis?.totalMes?.valor || 0);
  const delta = newActivosMesUsd - prevActivosMesUsd;

  const prevValor = Number(data.activosProductivos.kpis?.totalMes?.prevValor || 0);
  const newDiff = newActivosMesUsd - prevValor;
  const totalCapexValor = Number(data.resumenCapex?.proyectosInternosMes || 0) + newActivosMesUsd;
  const totalCapexPrev = Number(data.resumenCapex?.totalCapexMes?.prevValor || 0);

  return {
    ...data,
    resumenCapex: {
      ...data.resumenCapex,
      activosProductivosMes: newActivosMesUsd,
      totalCapexMes: {
        ...data.resumenCapex.totalCapexMes,
        valor: totalCapexValor,
        diff: totalCapexValor - totalCapexPrev,
        pct: totalCapexPrev > 0 ? ((totalCapexValor - totalCapexPrev) / totalCapexPrev) * 100 : null,
      },
      acumuladoCapexAnual: Number(data.resumenCapex.acumuladoCapexAnual || 0) + delta,
    },
    activosProductivos: {
      ...data.activosProductivos,
      kpis: {
        ...data.activosProductivos.kpis,
        totalMes: {
          ...data.activosProductivos.kpis.totalMes,
          valor: newActivosMesUsd,
          diff: newDiff,
          pct: prevValor > 0 ? (newDiff / prevValor) * 100 : null,
        },
        acumuladoAnual: Number(data.activosProductivos.kpis.acumuladoAnual || 0) + delta,
        activosCount: activosCapexMes.length,
        totalHh: activosCapexMes.reduce((s, eq) => s + Number(eq.hh || 0), 0),
        costoTotalMod: activosCapexMes.reduce((s, eq) => s + Number(eq.mdo || 0), 0),
      },
      activosCapexMes,
      equiposDisponiblesMes: disponibles,
    },
  };
}

export function applyOverridesToManttoActivosData(
  data: ManttoActivosData,
  overrides: Record<string, CapexFlotaOverrideItem>
): ManttoActivosData {
  if (!data?.tablaCategorias || !overrides || Object.keys(overrides).length === 0) return data;

  let capexDeltaTotal = 0;
  const capexEquipos: Array<{ cuenta_aux: string; descripcion: string; categoria: string; motivo: string; usd: number }> = [];

  const tablaCategorias = data.tablaCategorias.map((cat) => {
    let catDeltaCapex = 0;
    const equiposMes = (cat.equiposMes || []).map((eq) => {
      const ov = overrides[eq.cuenta_aux.trim().toUpperCase()];
      const effectiveCapex = ov ? ov.isCapex : eq.isCapex;
      if (ov && ov.isCapex !== eq.isCapex) {
        catDeltaCapex += ov.isCapex ? Number(eq.total_usd || 0) : -Number(eq.total_usd || 0);
      }
      const nextEq = ov
        ? { ...eq, isCapex: ov.isCapex, motivoCapex: ov.isCapex ? (ov.motivo || eq.motivoCapex || 'CAPEX Flota') : '' }
        : eq;
      if (effectiveCapex) {
        capexEquipos.push({
          cuenta_aux: nextEq.cuenta_aux,
          descripcion: nextEq.descripcion,
          categoria: cat.categoria,
          motivo: nextEq.motivoCapex || 'CAPEX Flota',
          usd: Number(nextEq.total_usd || 0),
        });
      }
      return nextEq;
    });

    capexDeltaTotal += catDeltaCapex;
    const newCurrUsd = Math.max(0, Number(cat.currUsd || 0) - catDeltaCapex);
    const newDescontado = Math.max(0, Number(cat.descontadoMes || 0) + catDeltaCapex);
    return {
      ...cat,
      equiposMes,
      currUsd: newCurrUsd,
      diff: newCurrUsd - Number(cat.prevUsd || 0),
      pct: Number(cat.prevUsd || 0) > 0 ? ((newCurrUsd - Number(cat.prevUsd || 0)) / Number(cat.prevUsd || 0)) * 100 : null,
      descontadoMes: newDescontado,
      descontadoAcum: Math.max(0, Number(cat.descontadoAcum || 0) + catDeltaCapex),
      acumHastaMes: Math.max(0, Number(cat.acumHastaMes || 0) - catDeltaCapex),
      totalAnoCompleto: Math.max(0, Number(cat.totalAnoCompleto || 0) - catDeltaCapex),
    };
  });

  if (capexDeltaTotal === 0 && capexEquipos.length === (data.kpis?.descuentoCapexMes?.equiposCount || 0)) {
    return data;
  }

  const newTotalMes = Math.max(0, Number(data.kpis?.totalMes?.valor || 0) - capexDeltaTotal);
  const prevMes = Number(data.kpis?.totalMes?.prevValor || 0);
  const usdCapex = capexEquipos.reduce((s, e) => s + e.usd, 0);

  return {
    ...data,
    tablaCategorias,
    conciliacion: data.conciliacion
      ? {
          ...data.conciliacion,
          capexMes: usdCapex,
          netoMes: Math.max(0, Number(data.conciliacion.brutoMes || 0) - usdCapex),
          capexAcum: Math.max(0, Number(data.conciliacion.capexAcum || 0) + capexDeltaTotal),
          netoAcum: Math.max(0, Number(data.conciliacion.netoAcum || 0) - capexDeltaTotal),
        }
      : undefined,
    kpis: {
      ...data.kpis,
      totalMes: {
        ...data.kpis.totalMes,
        valor: newTotalMes,
        diff: newTotalMes - prevMes,
        pct: prevMes > 0 ? ((newTotalMes - prevMes) / prevMes) * 100 : null,
      },
      acumuladoAnual: {
        ...data.kpis.acumuladoAnual,
        valor: Math.max(0, Number(data.kpis.acumuladoAnual?.valor || 0) - capexDeltaTotal),
      },
      descuentoCapexMes: {
        equiposCount: capexEquipos.length,
        usdDescontado: usdCapex,
        equipos: capexEquipos,
      },
    },
  };
}

export function applyOverridesToResumenData(
  data: ResumenEjecutivoData,
  overrides: Record<string, CapexFlotaOverrideItem>
): ResumenEjecutivoData {
  if (!data?.equiposFlotaMes || !overrides || Object.keys(overrides).length === 0) return data;

  let deltaCapex = 0;
  const equiposFlotaMes = data.equiposFlotaMes.map((eq) => {
    const ov = overrides[eq.cuenta_aux.trim().toUpperCase()];
    if (!ov || ov.isCapex === eq.isCapex) return eq;
    deltaCapex += ov.isCapex ? Number(eq.total_usd || 0) : -Number(eq.total_usd || 0);
    return {
      ...eq,
      isCapex: ov.isCapex,
      motivoCapex: ov.isCapex ? (ov.motivo || eq.motivoCapex || 'CAPEX Flota') : '',
    };
  });

  if (deltaCapex === 0) return data;

  const newTotalCapex = Math.max(0, Number(data.kpis.totalCapex.valor || 0) + deltaCapex);
  const newActivosCapex = Math.max(0, Number(data.kpis.totalCapex.activosCapex || 0) + deltaCapex);
  const newFlotaOpex = Math.max(0, Number(data.kpis.flotaOpex.valor || 0) - deltaCapex);
  const newTotalOpex = Math.max(0, Number(data.kpis.totalOpex.valor || 0) - deltaCapex);

  return {
    ...data,
    equiposFlotaMes,
    kpis: {
      ...data.kpis,
      totalCapex: {
        ...data.kpis.totalCapex,
        valor: newTotalCapex,
        activosCapex: newActivosCapex,
        diff: newTotalCapex - Number(data.kpis.totalCapex.prevValor || 0),
      },
      flotaOpex: {
        ...data.kpis.flotaOpex,
        valor: newFlotaOpex,
        flotaOpex: newFlotaOpex,
        diff: newFlotaOpex - Number(data.kpis.flotaOpex.prevValor || 0),
      },
      totalOpex: {
        ...data.kpis.totalOpex,
        valor: newTotalOpex,
        flotaOpex: newFlotaOpex,
        diff: newTotalOpex - Number(data.kpis.totalOpex.prevValor || 0),
      },
    },
  };
}

// =========================================================================
// 3. ASIGNACIONES MDO / ECO
// =========================================================================

export interface MdoAsignacionCloud {
  item_key: string;
  item_id?: number;
  codigo?: string;
  cuenta_aux: string;
  datos_descripcion: string;
  tipo_costo: string;
  tipo_equipo: string;
  aplicar_a_todo_equipo: boolean;
  ano: number;
  mes: string;
  usuario?: string;
  updated_at?: string;
}

function readLocalMdoAsignaciones(): MdoAsignacionCloud[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(MDO_ASIGNACIONES_LOCAL_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function pullCloudMdoAsignaciones(): Promise<MdoAsignacionCloud[]> {
  const local = readLocalMdoAsignaciones();
  if (!supabase) return local;
  try {
    const { data, error } = await supabase
      .from('costos_mdo_asignaciones')
      .select('*')
      .order('updated_at', { ascending: true });
    if (error) {
      handleSupabaseError(error);
      return local;
    }
    syncState.schemaMissing = false;
    const map = new Map<string, MdoAsignacionCloud>();
    for (const r of local) map.set(r.item_key, r);
    for (const r of (data || []) as MdoAsignacionCloud[]) map.set(r.item_key, r);
    const list = Array.from(map.values());
    if (typeof window !== 'undefined') {
      localStorage.setItem(MDO_ASIGNACIONES_LOCAL_KEY, JSON.stringify(list));
    }
    return list;
  } catch (err: any) {
    handleSupabaseError(err);
    return local;
  }
}

export async function saveCloudMdoAsignacion(payload: {
  id?: number;
  codigo?: string;
  cuentaAux: string;
  datosDescripcion: string;
  tipoCosto: string;
  tipoEquipo: string;
  aplicarATodoElEquipo: boolean;
  ano: number;
  mes: string;
}): Promise<{ ok: boolean; cloudSaved: boolean; schemaMissing?: boolean }> {
  const code = String(payload.codigo || '').trim().toUpperCase();
  const mes = String(payload.mes || 'noviembre').trim().toLowerCase();
  const itemKey = payload.aplicarATodoElEquipo && code
    ? `CODIGO:${code}`
    : `ID:${payload.id ?? code}-${payload.ano}-${mes}`;

  const entry: MdoAsignacionCloud = {
    item_key: itemKey,
    item_id: payload.id,
    codigo: code,
    cuenta_aux: payload.cuentaAux.trim().toUpperCase(),
    datos_descripcion: payload.datosDescripcion.trim(),
    tipo_costo: payload.tipoCosto.trim(),
    tipo_equipo: payload.tipoEquipo.trim(),
    aplicar_a_todo_equipo: Boolean(payload.aplicarATodoElEquipo),
    ano: Number(payload.ano) || 2026,
    mes,
    usuario: getActiveCostosUsername(),
    updated_at: new Date().toISOString(),
  };

  const current = readLocalMdoAsignaciones().filter((x) => x.item_key !== itemKey);
  current.push(entry);
  if (typeof window !== 'undefined') {
    localStorage.setItem(MDO_ASIGNACIONES_LOCAL_KEY, JSON.stringify(current));
  }

  if (!supabase) return { ok: true, cloudSaved: false };
  try {
    const { error } = await supabase
      .from('costos_mdo_asignaciones')
      .upsert(entry, { onConflict: 'item_key' });
    if (error) {
      handleSupabaseError(error);
      return { ok: false, cloudSaved: false, schemaMissing: syncState.schemaMissing };
    }
    syncState.schemaMissing = false;
    return { ok: true, cloudSaved: true };
  } catch (err: any) {
    handleSupabaseError(err);
    return { ok: false, cloudSaved: false, schemaMissing: syncState.schemaMissing };
  }
}

export function applyMdoAsignacionesToHorasHombre(
  data: HorasHombreData,
  asignaciones: MdoAsignacionCloud[]
): HorasHombreData {
  if (!data || !asignaciones || asignaciones.length === 0) return data;

  const byId = new Map<number, MdoAsignacionCloud>();
  const byCodigo = new Map<string, MdoAsignacionCloud>();

  for (const a of asignaciones) {
    if (Number(a.ano || 2026) !== Number(data.ano || 2026)) continue;
    const code = String(a.codigo || '').trim().toUpperCase();
    if (a.aplicar_a_todo_equipo && code) {
      byCodigo.set(code, a);
    } else if (a.item_id !== undefined && a.item_id !== null && String(a.mes || '').toLowerCase() === String(data.selectedMes || '').toLowerCase()) {
      byId.set(Number(a.item_id), a);
    }
  }

  if (byId.size === 0 && byCodigo.size === 0) return data;

  const patchRow = (row: HorasHombreIntervencion): HorasHombreIntervencion => {
    const code = String(row.codigo || '').trim().toUpperCase();
    const match = (row.id !== undefined ? byId.get(Number(row.id)) : undefined) || (code ? byCodigo.get(code) : undefined);
    if (!match) return row;
    return {
      ...row,
      cuenta_aux: match.cuenta_aux || row.cuenta_aux,
      datos_descripcion: match.datos_descripcion || row.datos_descripcion,
      descripcion: match.datos_descripcion || row.descripcion,
      tipo_costo: match.tipo_costo || row.tipo_costo,
      tipo_equipo: match.tipo_equipo || row.tipo_equipo,
    };
  };

  return {
    ...data,
    registrosDetalle: data.registrosDetalle ? data.registrosDetalle.map(patchRow) : data.registrosDetalle,
    fechasDetalle: data.fechasDetalle
      ? data.fechasDetalle.map((sem) => ({
          ...sem,
          fechas: sem.fechas.map((f) => ({
            ...f,
            intervenciones: f.intervenciones.map(patchRow),
          })),
        }))
      : data.fechasDetalle,
  };
}

// =========================================================================
// 4. PRECIOS MANUALES DEL CATÁLOGO
// =========================================================================

export interface PrecioManualCloud {
  precio: number;
  motivo: string;
  fecha: string;
  usuario?: string;
}

export function readLocalPreciosManuales(): Record<string, PrecioManualCloud> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(PRECIOS_MANUALES_LOCAL_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export async function pullCloudPreciosManuales(): Promise<Record<string, PrecioManualCloud>> {
  const localMap = readLocalPreciosManuales();
  if (!supabase) return localMap;
  try {
    const { data, error } = await supabase
      .from('costos_precios_manuales')
      .select('codigo, precio, motivo, fecha_texto, usuario, activo')
      .eq('origen', 'catalogo');
    if (error) {
      handleSupabaseError(error);
      return localMap;
    }
    syncState.schemaMissing = false;
    const next: Record<string, PrecioManualCloud> = { ...localMap };
    for (const row of data || []) {
      const c = String(row.codigo || '').trim();
      if (!c) continue;
      if (row.activo === false) {
        delete next[c];
      } else {
        next[c] = {
          precio: Number(row.precio || 0),
          motivo: String(row.motivo || 'Ajuste manual de costos'),
          fecha: String(row.fecha_texto || ''),
          usuario: row.usuario || undefined,
        };
      }
    }
    if (typeof window !== 'undefined') {
      localStorage.setItem(PRECIOS_MANUALES_LOCAL_KEY, JSON.stringify(next));
    }
    return next;
  } catch (err: any) {
    handleSupabaseError(err);
    return localMap;
  }
}

export async function upsertCloudPrecioManual(
  codigo: string,
  precio: number,
  motivo: string,
  fechaTexto: string
): Promise<{ cloudSaved: boolean }> {
  if (!supabase) return { cloudSaved: false };
  try {
    const { error } = await supabase.from('costos_precios_manuales').upsert(
      {
        codigo: codigo.trim(),
        precio: Math.round(precio * 100) / 100,
        motivo,
        fecha_texto: fechaTexto,
        origen: 'catalogo',
        usuario: getActiveCostosUsername(),
        activo: true,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'codigo' }
    );
    if (error) {
      handleSupabaseError(error);
      return { cloudSaved: false };
    }
    syncState.schemaMissing = false;
    return { cloudSaved: true };
  } catch (err: any) {
    handleSupabaseError(err);
    return { cloudSaved: false };
  }
}
export async function upsertCloudPreciosBatch(
  items: Array<{ codigo: string; precio: number; motivo: string; fecha: string }>
): Promise<{ cloudSaved: boolean }> {
  if (!supabase || items.length === 0) return { cloudSaved: false };
  try {
    const now = new Date().toISOString();
    const user = getActiveCostosUsername();
    const rows = items.map((it) => ({
      codigo: it.codigo.trim(),
      precio: Math.round(it.precio * 100) / 100,
      motivo: it.motivo,
      fecha_texto: it.fecha,
      origen: 'catalogo',
      usuario: user,
      activo: true,
      updated_at: now,
    }));
    const { error } = await supabase.from('costos_precios_manuales').upsert(rows, { onConflict: 'codigo' });
    if (error) {
      handleSupabaseError(error);
      return { cloudSaved: false };
    }
    syncState.schemaMissing = false;
    return { cloudSaved: true };
  } catch (err: any) {
    handleSupabaseError(err);
    return { cloudSaved: false };
  }
}
export async function revertCloudPrecioManual(codigo?: string): Promise<{ cloudSaved: boolean }> {
  if (!supabase) return { cloudSaved: false };
  try {
    let query = supabase
      .from('costos_precios_manuales')
      .update({ activo: false, updated_at: new Date().toISOString() })
      .eq('origen', 'catalogo');
    if (codigo) {
      query = query.eq('codigo', codigo.trim());
    }
    const { error } = await query;
    if (error) {
      handleSupabaseError(error);
      return { cloudSaved: false };
    }
    syncState.schemaMissing = false;
    return { cloudSaved: true };
  } catch (err: any) {
    handleSupabaseError(err);
    return { cloudSaved: false };
  }
}

export interface LiveSipTunnelInfo {
  online: boolean;
  operatorName?: string;
  machineName?: string;
  sipOrigin?: string;
  lastHeartbeat?: string;
  tableMissing?: boolean;
}

export interface LiveSipBatchRow {
  batch_key: string;
  ano: number;
  mes: string;
  desde: string;
  hasta: string;
  synced_at: string;
  synced_by?: string;
  via_operator?: string;
  master_items: any[];
  consumos_items?: any[];
  compras_items?: any[];
  stats?: Record<string, any>;
}

/**
 * Consulta si hay un túnel cloudflared de Jessica o Alejandra activo en los últimos 2 minutos.
 */
export async function fetchLiveSipTunnelStatus(): Promise<LiveSipTunnelInfo> {
  if (!supabase) return { online: false };
  try {
    const { data, error } = await supabase
      .from('costos_sip_tunnel')
      .select('id, operator_name, machine_name, sip_origin, is_active, last_heartbeat')
      .eq('is_active', true)
      .order('last_heartbeat', { ascending: false })
      .limit(3);

    if (error) {
      const msg = String(error.message || '');
      if (msg.includes('does not exist') || error.code === 'PGRST205') {
        return { online: false, tableMissing: true };
      }
      return { online: false };
    }

    const nowMs = Date.now();
    const fresh = (data || []).find((r: any) => {
      const hb = Date.parse(r.last_heartbeat || '');
      return Number.isFinite(hb) && (nowMs - hb) <= 135000;
    });

    if (!fresh) return { online: false };
    return {
      online: true,
      operatorName: fresh.operator_name || fresh.machine_name || 'Túnel SIP',
      machineName: fresh.machine_name || '',
      sipOrigin: fresh.sip_origin || '',
      lastHeartbeat: fresh.last_heartbeat,
    };
  } catch {
    return { online: false };
  }
}

const LIVE_SIP_CACHE_TTL_MS = 60 * 1000;
const liveSipCache = new Map<string, { ts: number; data: LiveSipBatchRow[] }>();

/** Limpia la caché en memoria de lotes SIP en vivo (llamar tras sincronizar). */
export function clearLiveSipBatchesCache(): void {
  liveSipCache.clear();
}

/**
 * Descarga lotes mensuales sincronizados en vivo desde SIP y guardados en Supabase.
 */
export async function fetchLiveSipBatches(mesKey?: string, ano = 2026, forceRefresh = false): Promise<LiveSipBatchRow[]> {
  if (!supabase) return [];
  const cleanMes = (mesKey || '').trim().toLowerCase();
  const cacheKey = `${ano}|${cleanMes || 'todos'}`;
  if (!forceRefresh) {
    const cached = liveSipCache.get(cacheKey);
    if (cached && Date.now() - cached.ts < LIVE_SIP_CACHE_TTL_MS) {
      return cached.data;
    }
  }
  try {
    let query = supabase
      .from('costos_sip_live_batches')
      .select('batch_key, ano, mes, desde, hasta, synced_at, synced_by, via_operator, master_items, compras_items, stats')
      .eq('ano', ano)
      .order('synced_at', { ascending: false });

    if (cleanMes && cleanMes !== 'todos') {
      query = query.eq('mes', cleanMes);
    }

    const { data, error } = await query;
    if (error) return [];
    const rows = Array.isArray(data) ? (data as LiveSipBatchRow[]) : [];
    liveSipCache.set(cacheKey, { ts: Date.now(), data: rows });
    return rows;
  } catch {
    return [];
  }
}

/**
 * Fusiona registros estáticos de Sábana Master con los lotes vivos de Supabase sin tocar MDO/HM/CIF/Normalizaciones.
 */
export function mergeMasterWithLiveSipBatches(staticItems: any[], batches: LiveSipBatchRow[]): any[] {
  if (!Array.isArray(batches) || batches.length === 0) return staticItems;
  let merged = Array.isArray(staticItems) ? [...staticItems] : [];
  let changed = false;

  // Agrupar por mes para soportar lotes partidos (-p2, -p3) sin sobrescribirse entre sí
  const byMes = new Map<string, LiveSipBatchRow[]>();
  for (const batch of batches) {
    const m = String(batch.mes || '').toLowerCase();
    if (!m || m === 'catalogo') continue;
    const list = byMes.get(m) || [];
    list.push(batch);
    byMes.set(m, list);
  }

  for (const [targetMes, mesBatches] of byMes.entries()) {
    const liveItems: any[] = [];
    const seenLive = new Set<string>();
    let minDesde = '';
    let maxHasta = '';

    for (const batch of mesBatches) {
      const items = Array.isArray(batch.master_items) ? batch.master_items : [];
      if (items.length === 0) continue;
      if (batch.desde && (!minDesde || batch.desde < minDesde)) minDesde = batch.desde;
      if (batch.hasta && (!maxHasta || batch.hasta > maxHasta)) maxHasta = batch.hasta;
      for (const it of items) {
        const k = `${it.tipo || ''}|${it.fecha || ''}|${it.numero || ''}|${it.pedido || ''}|${it.codigo || ''}|${it.cantidad || ''}|${it.total_usd || ''}`;
        if (seenLive.has(k)) continue;
        seenLive.add(k);
        liveItems.push(it);
      }
    }

    if (liveItems.length === 0) continue;
    changed = true;

    const liveServKeys = new Set(
      liveItems
        .filter((x: any) => x.tipo === 'Servicios')
        .map((x: any) => `${String(x.sc || x.numero || '').toUpperCase()}|${String(x.oc || x.pedido || '').toUpperCase()}|${String(x.codigo || '').toUpperCase()}`)
    );

    merged = merged.filter((row: any) => {
      const rowMes = String(row.nombre_mes || '').toLowerCase();
      if (rowMes !== targetMes) return true;

      const ajuste = String(row.ajuste || '');
      if (ajuste.toLowerCase().includes('normaliz')) return true;

      const tipo = String(row.tipo || '');
      const isSipMaterial = tipo === 'Materiales Directos' || tipo === 'Materiales Directos (Consumo)' || tipo === 'Consumos' || tipo === 'Consumos SIP' || !tipo;
      const isSipServ = tipo === 'Servicios';
      if (!isSipMaterial && !isSipServ) return true; // Preservar MDO, Horas Máquina, CIF

      const f = String(row.fecha || '');
      if (isSipMaterial) {
        if ((!minDesde || f >= minDesde) && (!maxHasta || f <= maxHasta)) return false;
        return true;
      }

      // Para Servicios: reemplazar si coincide clave SC|OC|codigo o cae dentro del rango sincronizado
      const sk = `${String(row.sc || row.numero || '').toUpperCase()}|${String(row.oc || row.pedido || '').toUpperCase()}|${String(row.codigo || '').toUpperCase()}`;
      if (liveServKeys.has(sk)) return false;
      if ((!minDesde || f >= minDesde) && (!maxHasta || f <= maxHasta)) return false;
      return true;
    });

    merged = [...liveItems, ...merged];
  }

  if (changed) {
    merged.sort((a: any, b: any) =>
      String(b.fecha || '').localeCompare(String(a.fecha || '')) || (Number(b.id) || 0) - (Number(a.id) || 0)
    );
  }
  return merged;
}

/** Normaliza una fila de `compras_items` (lote vivo SIP) al esquema snake_case de `compras.json`. */
function normalizeLiveCompraRow(it: any, anoFallback: number, mesFallback: string): any {
  const sc = String(it.solicitudCompra || it.sc || '').trim();
  const oc = String(it.ordenCompra || it.oc || '').trim();
  const cantSc = Number(it.cantidadSolicitada ?? it.cantidad_solicitada ?? 0);
  const cantOc = Number(it.cantidadOC ?? it.cantidad_oc ?? 0);
  const cantRec = Number(it.cantidadRecepcionada ?? it.cantidad_recibida ?? 0);
  const cantPend = Math.max(0, (cantOc || cantSc) - cantRec);
  const fecha = String(it.fecha || it.fechaOC || it.fechaSolicitud || '').slice(0, 10);
  const ano = Number(it.ano || (fecha ? fecha.slice(0, 4) : anoFallback) || anoFallback);
  return {
    id: it.id,
    almacen: String(it.almacen || ''),
    sc,
    oc,
    fecha_solicitud: String(it.fechaSolicitud || it.fecha_solicitud || ''),
    fecha_oc: String(it.fechaOC || it.fecha_oc || ''),
    fecha,
    ano,
    nombre_mes: String(it.nombre_mes || mesFallback || '').toLowerCase(),
    codigo: String(it.codigo || ''),
    descripcion: String(it.descripcion || ''),
    motivo: String(it.motivo || ''),
    categoria: String(it.categoria || ''),
    tipo: String(it.tipo || 'Compras / Materiales'),
    cantidad_solicitada: cantSc,
    cantidad_oc: cantOc,
    cantidad_recibida: cantRec,
    cantidad_pendiente: cantPend,
    unidad: String(it.unidad || 'UND'),
    cuenta_aux: String(it.cuentaAuxiliar || it.cuenta_aux || ''),
    proveedor: String(it.proveedor || ''),
    comprador: String(it.comprador || ''),
    solicitante: String(it.solicitante || ''),
    precio_unitario: Number(it.precioUnitario ?? it.precio_unitario ?? 0),
    total_usd: Number(it.totalUSD ?? it.total_usd ?? 0),
    estatus_sc: String(it.estatusSC || it.estatus_sc || ''),
    estatus_oc: String(it.estatusOC || it.estatus_oc || ''),
    recepcion: String(it.recepcion || ''),
    fecha_recepcion: String(it.fechaRecepcion || it.fecha_recepcion || ''),
    datos_descripcion: String(it.datos_descripcion || ''),
    datos_tipo_costo: String(it.datos_tipo_costo || ''),
    clasificacion: String(it.clasificacion || it.datos_tipo_costo || 'Sin Clasificar'),
    condicion: String(it.condicion || ''),
    administracion: String(it.administracion || ''),
    ajuste: it.esReclasificado ? 'CORREGIDO' : String(it.ajuste || ''),
  };
}

/**
 * Fusiona `compras.json` con los lotes vivos `compras_items` de Supabase.
 */
export function mergeComprasWithLiveSipBatches(staticItems: any[], batches: LiveSipBatchRow[]): any[] {
  if (!Array.isArray(batches) || batches.length === 0) return staticItems;
  let merged = Array.isArray(staticItems) ? [...staticItems] : [];
  let changed = false;

  for (const batch of batches) {
    const rawCompras = Array.isArray(batch.compras_items) ? batch.compras_items : [];
    if (rawCompras.length === 0) continue;
    changed = true;

    const targetMes = String(batch.mes || '').toLowerCase();
    const d = batch.desde || '';
    const h = batch.hasta || '';
    const normalized = rawCompras.map((it: any) => normalizeLiveCompraRow(it, Number(batch.ano || 2026), targetMes));

    const liveKeys = new Set(
      normalized.map((x: any) => `${String(x.sc || '').toUpperCase()}|${String(x.oc || '').toUpperCase()}|${String(x.codigo || '').toUpperCase()}`)
    );

    merged = merged.filter((row: any) => {
      const rowMes = String(row.nombre_mes || '').toLowerCase();
      if (targetMes && rowMes !== targetMes) return true;
      const sk = `${String(row.sc || '').toUpperCase()}|${String(row.oc || '').toUpperCase()}|${String(row.codigo || '').toUpperCase()}`;
      if (liveKeys.has(sk)) return false;
      const f = String(row.fecha || '');
      if (d && h && f >= d && f <= h) return false;
      return true;
    });

    merged = [...normalized, ...merged];
  }

  if (changed) {
    merged.sort((a: any, b: any) =>
      String(b.fecha || '').localeCompare(String(a.fecha || '')) || (Number(b.id) || 0) - (Number(a.id) || 0)
    );
  }
  return merged;
}

/**
 * Fusiona `servicios_ejecutados.json` con los servicios de `master_items` en `costos_sip_live_batches`.
 */
export function mergeServiciosEjecutadosWithLiveSipBatches(staticItems: any[], batches: LiveSipBatchRow[]): any[] {
  if (!Array.isArray(batches) || batches.length === 0) return staticItems;
  let merged = Array.isArray(staticItems) ? [...staticItems] : [];
  let changed = false;

  for (const batch of batches) {
    const master = Array.isArray(batch.master_items) ? batch.master_items : [];
    const servRows = master.filter((it: any) => String(it.tipo || '').trim() === 'Servicios');
    if (servRows.length === 0) continue;
    changed = true;

    const targetMes = String(batch.mes || '').toLowerCase();
    const d = batch.desde || '';
    const h = batch.hasta || '';

    const normalized = servRows.map((it: any) => {
      const fechaIso = String(it.fecha || '').slice(0, 10);
      const parts = fechaIso.split('-');
      const fechaSip = parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0]}` : fechaIso;
      return {
        id: it.id,
        almacen: String(it.almacen || 'ALMSE'),
        fecha: fechaIso,
        fecha_sip: fechaSip,
        ano: Number(it.ano || batch.ano || 2026),
        nombre_mes: String(it.nombre_mes || targetMes || '').toLowerCase(),
        nroSol: String(it.sc || it.numero || ''),
        orden: String(it.oc || it.pedido || ''),
        cuenta: String(it.cuenta_aux || ''),
        datos_descripcion: String(it.datos_descripcion || ''),
        datos_tipo_costo: String(it.datos_tipo_costo || ''),
        clasificacion: String(it.datos_tipo_costo || it.clasificacion || 'Sin Clasificar'),
        ceco: String(it.ceco || ''),
        codigo: String(it.codigo || ''),
        descripcion: String(it.descripcion || ''),
        cantEjecutada: Number(it.cantidad ?? 1),
        unidad: String(it.unidad || 'USE'),
        solicitado: String(it.solicitante || ''),
        motivo: String(it.motivo || ''),
        costoBs: Number(it.costo_bs ?? 0),
        costoUsd: Number(it.total_usd || it.precio_final || it.precio_dolar || 0),
        estatus: 'EJECUTADO',
        odt: String(it.odt || ''),
        precioOC: Number(it.precio_final || it.precio_dolar || it.total_usd || 0),
        porcEjec: 100,
        porcAcum: 100,
        proveedor: String(it.proveedor || ''),
      };
    });

    const liveKeys = new Set(
      normalized.map((x: any) => `${String(x.nroSol || '').toUpperCase()}|${String(x.orden || '').toUpperCase()}|${String(x.codigo || '').toUpperCase()}`)
    );

    merged = merged.filter((row: any) => {
      const rowMes = String(row.nombre_mes || '').toLowerCase();
      if (targetMes && rowMes !== targetMes) return true;
      const sk = `${String(row.nroSol || '').toUpperCase()}|${String(row.orden || '').toUpperCase()}|${String(row.codigo || '').toUpperCase()}`;
      if (liveKeys.has(sk)) return false;
      const f = String(row.fecha || '');
      if (d && h && f >= d && f <= h) return false;
      return true;
    });

    merged = [...normalized, ...merged];
  }

  if (changed) {
    merged.sort((a: any, b: any) =>
      String(b.fecha || '').localeCompare(String(a.fecha || '')) || (Number(b.id) || 0) - (Number(a.id) || 0)
    );
  }
  return merged;
}
