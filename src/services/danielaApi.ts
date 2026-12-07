import { secureFetch } from './apiClient';
import {
  applyMdoAsignacionesToHorasHombre,
  applyOverridesToCapexData,
  applyOverridesToManttoActivosData,
  applyOverridesToResumenData,
  pullCloudCapexFlotaOverrides,
  pullCloudMdoAsignaciones,
  readLocalCapexFlotaOverrides,
  upsertCloudCapexFlotaOverride,
} from './costosCloudSync';

const DANIELA_STATIC_BASE = '/data/daniela';
const CAPEX_FLOTA_OVERRIDE_KEY = 'TIMACA_DANIELA_CAPEX_FLOTA_OVERRIDES_V1';

const VALID_MONTHS = new Set([
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
]);

function normalizeMonth(mes: string): string {
  const m = (mes || 'noviembre').trim().toLowerCase();
  return VALID_MONTHS.has(m) ? m : 'noviembre';
}

/**
 * Consulta primero el JSON estático optimizado en CDN (/data/daniela/...).
 * Si existe un túnel vivo configurado en el servidor (/api/... sin fallbackToStatic),
 * prioriza los datos en vivo cuando estén disponibles.
 */
async function fetchDanielaDataset<T = any>(apiPath: string, staticFile: string): Promise<{ data: T; fromLiveTunnel: boolean }> {
  try {
    const apiRes = await secureFetch<any>(apiPath, { timeoutMs: 2500 });
    if (apiRes && !apiRes.fallbackToStatic) {
      return { data: apiRes as T, fromLiveTunnel: true };
    }
  } catch {
    // Usar snapshot estático de Vercel CDN sin interrumpir la UI
  }
  const staticData = await secureFetch<T>(`${DANIELA_STATIC_BASE}/${staticFile}`, { timeoutMs: 10000 });
  return { data: staticData, fromLiveTunnel: false };
}

export async function fetchResumenEjecutivo(ano = '2026', mes = 'noviembre') {
  const m = normalizeMonth(mes);
  const { data, fromLiveTunnel } = await fetchDanielaDataset(
    `/api/resumen-ejecutivo?ano=${encodeURIComponent(ano)}&mes=${encodeURIComponent(m)}`,
    `resumen_ejecutivo_2026_${m}.json`
  );
  if (fromLiveTunnel) return data;
  const overrides = await pullCloudCapexFlotaOverrides();
  return applyOverridesToResumenData(data, overrides);
}

export async function fetchCapex(ano = '2026', mes = 'noviembre') {
  const m = normalizeMonth(mes);
  const { data, fromLiveTunnel } = await fetchDanielaDataset(
    `/api/capex?ano=${encodeURIComponent(ano)}&mes=${encodeURIComponent(m)}`,
    `capex_2026_${m}.json`
  );
  if (fromLiveTunnel) return data;
  const overrides = await pullCloudCapexFlotaOverrides();
  return applyOverridesToCapexData(data, overrides);
}

export async function fetchManttoActivos(ano = '2026', mes = 'noviembre') {
  const m = normalizeMonth(mes);
  const { data, fromLiveTunnel } = await fetchDanielaDataset(
    `/api/mantto-activos?ano=${encodeURIComponent(ano)}&mes=${encodeURIComponent(m)}`,
    `mantto_activos_2026_${m}.json`
  );
  if (fromLiveTunnel) return data;
  const overrides = await pullCloudCapexFlotaOverrides();
  return applyOverridesToManttoActivosData(data, overrides);
}

export async function fetchManttoGruas(ano = '2026', mes = 'noviembre') {
  const m = normalizeMonth(mes);
  const { data } = await fetchDanielaDataset(
    `/api/mantto-gruas?ano=${encodeURIComponent(ano)}&mes=${encodeURIComponent(m)}`,
    `mantto_gruas_2026_${m}.json`
  );
  return data;
}

export async function fetchManttoInfra(ano = '2026', mes = 'noviembre') {
  const m = normalizeMonth(mes);
  const { data } = await fetchDanielaDataset(
    `/api/mantto-infra?ano=${encodeURIComponent(ano)}&mes=${encodeURIComponent(m)}`,
    `mantto_infra_2026_${m}.json`
  );
  return data;
}

export async function fetchAdmon(ano = '2026', mes = 'noviembre') {
  const m = normalizeMonth(mes);
  const { data } = await fetchDanielaDataset(
    `/api/admon?ano=${encodeURIComponent(ano)}&mes=${encodeURIComponent(m)}`,
    `admon_2026_${m}.json`
  );
  return data;
}

export async function fetchHorasHombre(ano = '2026', mes = 'noviembre') {
  const m = normalizeMonth(mes);
  const { data, fromLiveTunnel } = await fetchDanielaDataset(
    `/api/horas-hombre?ano=${encodeURIComponent(ano)}&mes=${encodeURIComponent(m)}`,
    `horas_hombre_2026_${m}.json`
  );
  if (fromLiveTunnel) return data;
  const asignaciones = await pullCloudMdoAsignaciones();
  return applyMdoAsignacionesToHorasHombre(data, asignaciones);
}

export async function fetchCuentasAuxiliaresDefiniciones(refresh = false) {
  const { data } = await fetchDanielaDataset(
    `/api/cuentas-auxiliares-definiciones${refresh ? '?refresh=1' : ''}`,
    'cuentas_auxiliares_definiciones.json'
  );
  return data;
}

export async function fetchCuentasCatalogo() {
  const { data } = await fetchDanielaDataset(
    '/api/horas-hombre/cuentas-catalogo',
    'cuentas_catalogo.json'
  );
  return data;
}

export async function fetchInformeCorrecciones() {
  const { data } = await fetchDanielaDataset(
    '/api/informe-correcciones?ano=2026&mes=todos&tipo=todos',
    'informe_correcciones_2026.json'
  );
  return data;
}

export async function postToggleCapexFlota(
  cuentaAux: string,
  isCapex: boolean,
  ano = '2026',
  mes = 'noviembre',
  descripcion = ''
) {
  const cloudRes = await upsertCloudCapexFlotaOverride(cuentaAux, isCapex, descripcion, ano, mes);
  try {
    const res = await secureFetch<any>('/api/capex/flota', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        cuenta_aux: cuentaAux,
        is_capex: isCapex,
        ano,
        mes,
        descripcion,
      }),
      timeoutMs: 4000,
    });
    return {
      ...res,
      cloudSaved: cloudRes.cloudSaved,
      schemaMissing: cloudRes.schemaMissing,
    };
  } catch {
    return {
      success: true,
      cloudSaved: cloudRes.cloudSaved,
      cloudLocalOverride: !cloudRes.cloudSaved,
      schemaMissing: cloudRes.schemaMissing,
    };
  }
}

export function getCapexFlotaLocalOverrides(): Record<string, boolean> {
  const map = readLocalCapexFlotaOverrides();
  const out: Record<string, boolean> = {};
  for (const [k, v] of Object.entries(map)) {
    out[k] = v.isCapex;
  }
  return out;
}

export function setCapexFlotaLocalOverride(cuentaAux: string, isCapex: boolean, motivo = '') {
  try {
    const current = readLocalCapexFlotaOverrides();
    const key = cuentaAux.trim().toUpperCase();
    current[key] = { cuenta_aux: key, isCapex, motivo };
    localStorage.setItem(CAPEX_FLOTA_OVERRIDE_KEY, JSON.stringify(current));
  } catch {
    // Ignore storage quota errors
  }
}
