import { secureFetch } from './apiClient';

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
async function fetchDanielaDataset<T = any>(apiPath: string, staticFile: string): Promise<T> {
  try {
    const apiRes = await secureFetch<any>(apiPath, { timeoutMs: 2500 });
    if (apiRes && !apiRes.fallbackToStatic) {
      return apiRes as T;
    }
  } catch {
    // Usar snapshot estático de Vercel CDN sin interrumpir la UI
  }
  return await secureFetch<T>(`${DANIELA_STATIC_BASE}/${staticFile}`, { timeoutMs: 10000 });
}

export async function fetchResumenEjecutivo(ano = '2026', mes = 'noviembre') {
  const m = normalizeMonth(mes);
  return fetchDanielaDataset(
    `/api/resumen-ejecutivo?ano=${encodeURIComponent(ano)}&mes=${encodeURIComponent(m)}`,
    `resumen_ejecutivo_2026_${m}.json`
  );
}

export async function fetchCapex(ano = '2026', mes = 'noviembre') {
  const m = normalizeMonth(mes);
  return fetchDanielaDataset(
    `/api/capex?ano=${encodeURIComponent(ano)}&mes=${encodeURIComponent(m)}`,
    `capex_2026_${m}.json`
  );
}

export async function fetchManttoActivos(ano = '2026', mes = 'noviembre') {
  const m = normalizeMonth(mes);
  return fetchDanielaDataset(
    `/api/mantto-activos?ano=${encodeURIComponent(ano)}&mes=${encodeURIComponent(m)}`,
    `mantto_activos_2026_${m}.json`
  );
}

export async function fetchManttoGruas(ano = '2026', mes = 'noviembre') {
  const m = normalizeMonth(mes);
  return fetchDanielaDataset(
    `/api/mantto-gruas?ano=${encodeURIComponent(ano)}&mes=${encodeURIComponent(m)}`,
    `mantto_gruas_2026_${m}.json`
  );
}

export async function fetchManttoInfra(ano = '2026', mes = 'noviembre') {
  const m = normalizeMonth(mes);
  return fetchDanielaDataset(
    `/api/mantto-infra?ano=${encodeURIComponent(ano)}&mes=${encodeURIComponent(m)}`,
    `mantto_infra_2026_${m}.json`
  );
}

export async function fetchAdmon(ano = '2026', mes = 'noviembre') {
  const m = normalizeMonth(mes);
  return fetchDanielaDataset(
    `/api/admon?ano=${encodeURIComponent(ano)}&mes=${encodeURIComponent(m)}`,
    `admon_2026_${m}.json`
  );
}

export async function fetchHorasHombre(ano = '2026', mes = 'noviembre') {
  const m = normalizeMonth(mes);
  return fetchDanielaDataset(
    `/api/horas-hombre?ano=${encodeURIComponent(ano)}&mes=${encodeURIComponent(m)}`,
    `horas_hombre_2026_${m}.json`
  );
}

export async function fetchCuentasAuxiliaresDefiniciones(refresh = false) {
  return fetchDanielaDataset(
    `/api/cuentas-auxiliares-definiciones${refresh ? '?refresh=1' : ''}`,
    'cuentas_auxiliares_definiciones.json'
  );
}

export async function fetchCuentasCatalogo() {
  return fetchDanielaDataset(
    '/api/horas-hombre/cuentas-catalogo',
    'cuentas_catalogo.json'
  );
}

export async function fetchInformeCorrecciones() {
  return fetchDanielaDataset(
    '/api/informe-correcciones?ano=2026&mes=todos&tipo=todos',
    'informe_correcciones_2026.json'
  );
}

export async function postToggleCapexFlota(
  cuentaAux: string,
  isCapex: boolean,
  ano = '2026',
  mes = 'noviembre',
  descripcion = ''
) {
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
    return res;
  } catch {
    return { success: true, cloudLocalOverride: true };
  }
}

export function getCapexFlotaLocalOverrides(): Record<string, boolean> {
  try {
    const raw = localStorage.getItem(CAPEX_FLOTA_OVERRIDE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function setCapexFlotaLocalOverride(cuentaAux: string, isCapex: boolean) {
  try {
    const current = getCapexFlotaLocalOverrides();
    current[cuentaAux.trim().toUpperCase()] = isCapex;
    localStorage.setItem(CAPEX_FLOTA_OVERRIDE_KEY, JSON.stringify(current));
  } catch {
    // Ignore storage quota errors
  }
}
