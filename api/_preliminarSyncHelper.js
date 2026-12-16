/**
 * SIGMA · Etapa 2B: Sincronización incremental Drive + SIP en vivo -> Supabase (sigma_preliminar_*)
 *
 * Reglas:
 * - Solo procesa julio 2026 en adelante (dinámico, sin límite fijo a noviembre).
 * - Carga incremental por archivo: compara `fecha_modificacion` en `sigma_preliminar_archivos`
 *   y reemplaza únicamente las filas de archivos nuevos o modificados.
 * - Procesamiento por lotes (`maxFiles`) para respetar el límite de tiempo de Vercel.
 * - Sin datos personales: MOD se agrega por (anio, mes, semana, clasificacion, cuenta_aux)
 *   conservando únicamente `trabajadores_distintos`; se descartan nombres, cédulas y solicitantes.
 * - Validación estricta de fechas y cuentas: filas sin fecha, con año fuera de rango (ej. 2029)
 *   o sin cuenta auxiliar NO se suman y se registran como alertas en `sigma_preliminar_alertas`.
 */

import { createHash } from 'crypto';
import * as XLSXNamespace from 'xlsx';
import {
  DRIVE_FOLDERS,
  MESES_ES,
  HM_TARIFAS_HORA,
  collectDriveFiles,
  downloadDriveBuffer,
  parseExcelDate,
  toNum,
  inferCuentaFromFolder,
} from './_driveCostosHelper.js';
import { getLiveBatches } from './_sipLiveHelper.js';

const XLSX = XLSXNamespace.default || XLSXNamespace;

const SUPABASE_URL = (
  process.env.SUPABASE_URL ||
  process.env.VITE_SUPABASE_URL ||
  'https://apwohxxbenrizyuibmst.supabase.co'
).replace(/\/+$/, '');

function getServiceKey() {
  return process.env.SUPABASE_SERVICE_ROLE_KEY || '';
}

function getAnonKey() {
  return (
    process.env.SUPABASE_ANON_KEY ||
    process.env.VITE_SUPABASE_ANON_KEY ||
    'sb_publishable_rYUYypBWwijf6TI_bkjf6g_xAbfvx_k'
  );
}

function serviceHeaders(extra = {}) {
  const key = getServiceKey();
  return {
    apikey: key,
    Authorization: `Bearer ${key}`,
    'Content-Type': 'application/json',
    ...extra,
  };
}

function round2(n) {
  return Math.round((Number(n) || 0) * 100) / 100;
}

function round4(n) {
  return Math.round((Number(n) || 0) * 10000) / 10000;
}

function classifyCuenta(cuentaAux, rawTipoCosto = '') {
  const tc = String(rawTipoCosto || '').trim();
  if (tc === 'Externo' || tc === 'Interno') return tc;
  const cta = String(cuentaAux || '').trim().toUpperCase();
  if (cta.startsWith('TTE-C-')) return 'Externo';
  if (cta.startsWith('TTI-C-') || cta.startsWith('TSI-') || cta.startsWith('EE-') || cta.startsWith('TT-')) {
    return 'Interno';
  }
  return tc || 'Sin clasificar';
}

function inferZonaFromContext(cuentaAux, folderPath = '', equipo = '') {
  const cta = String(cuentaAux || '').toUpperCase();
  const fp = String(folderPath || '').toLowerCase();
  const eq = String(equipo || '').toLowerCase();
  if (cta === 'TTE-C-0668' || fp.includes('briquetas') || eq.includes('briquetas')) return 'Briquetas';
  if (cta === 'TTE-C-0671' || fp.includes('pmh') || eq.includes('pmh')) return 'PMH';
  if (cta === 'TTE-C-0680' || fp.includes('boca') || eq.includes('boca grande')) return 'Boca Grande';
  if (cta === 'TTE-C-0706' || fp.includes('pellas') || eq.includes('pellas')) return 'Pellas';
  if (fp.includes('macagua') || fp.includes('tocoma') || eq.includes('macagua') || eq.includes('tocoma')) {
    return 'Macagua/Tocoma';
  }
  return 'Pellas';
}

function inferTipoEquipo(codEq = '', nombreEq = '') {
  const cod = String(codEq || '').toUpperCase();
  const nom = String(nombreEq || '').toLowerCase();
  if (cod.startsWith('GR') || nom.includes('grúa') || nom.includes('grua')) return 'Grúas';
  if (cod.startsWith('CH') || nom.includes('chuto')) return 'Chutos';
  if (cod.startsWith('CA') || nom.includes('camión') || nom.includes('camion') || nom.includes('volteo')) return 'Camiones';
  if (cod.startsWith('MC') || nom.includes('montacarga')) return 'Montacargas';
  return 'Equipos especiales';
}

function isPreliminaryPeriod(ano, mes) {
  return (ano === 2026 && mes >= 7) || ano > 2026;
}

function validateStrictDate(parsed, currentMaxYear) {
  if (!parsed || !parsed.iso) return { ok: false, reason: 'sin_fecha' };
  if (parsed.ano < 2024 || parsed.ano > currentMaxYear || parsed.mes_num < 1 || parsed.mes_num > 12) {
    return { ok: false, reason: 'fecha_invalida', ano: parsed.ano, mes: parsed.mes_num };
  }
  return { ok: true, ...parsed };
}

/**
 * Verifica autorización del request:
 * 1) Token compartido `Authorization: Bearer <DRIVE_SYNC_SECRET>` (Apps Script / API).
 * 2) JWT de usuario autenticado en Supabase Auth (`sigma_perfiles` activo).
 */
export async function authorizePreliminarSync(req) {
  const authHeader = String(req?.headers?.authorization || '');
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const syncSecret = process.env.DRIVE_SYNC_SECRET || '';

  if (!token) {
    return { ok: false, status: 401, error: 'Falta token de autorización (sesión de Supabase o DRIVE_SYNC_SECRET).' };
  }

  if (syncSecret && token === syncSecret) {
    return { ok: true, origen: 'apps_script', usuario: 'Apps Script' };
  }

  // Verificar JWT contra Supabase Auth
  try {
    const anonKey = getAnonKey();
    const userRes = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
      headers: {
        apikey: anonKey,
        Authorization: `Bearer ${token}`,
      },
      signal: AbortSignal.timeout(8000),
    });
    if (!userRes.ok) {
      return {
        ok: false,
        status: 401,
        error: 'Sesión de Supabase inválida o vencida. Si ingresaste con el respaldo local, inicia sesión con tu usuario de Supabase para sincronizar.',
      };
    }
    const user = await userRes.json();
    const email = String(user?.email || '').toLowerCase();
    return { ok: true, origen: 'manual_ui', usuario: email || user?.id || 'Usuaria SIGMA' };
  } catch (err) {
    return { ok: false, status: 401, error: `Error verificando sesión: ${err?.message || 'desconocido'}` };
  }
}

async function supaFetch(path, options = {}) {
  const key = getServiceKey();
  if (!key) {
    throw new Error('Falta SUPABASE_SERVICE_ROLE_KEY en las variables de entorno del servidor.');
  }
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    ...options,
    headers: serviceHeaders(options.headers || {}),
    signal: options.signal || AbortSignal.timeout(25000),
  });
  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    throw new Error(`Supabase ${path} HTTP ${res.status}: ${txt.slice(0, 300)}`);
  }
  const contentType = res.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    return res.json();
  }
  return null;
}

/** Lee todas las filas paginando de 1000 en 1000 (Supabase devuelve como máximo 1000 por consulta). */
async function supaFetchAll(path, pageSize = 1000) {
  const out = [];
  for (let offset = 0; offset < 200000; offset += pageSize) {
    const sep = path.includes('?') ? '&' : '?';
    const page = await supaFetch(`${path}${sep}limit=${pageSize}&offset=${offset}`);
    if (!Array.isArray(page) || page.length === 0) break;
    out.push(...page);
    if (page.length < pageSize) break;
  }
  return out;
}

async function insertInChunks(table, rows, chunkSize = 400) {
  for (let i = 0; i < rows.length; i += chunkSize) {
    const slice = rows.slice(i, i + chunkSize);
    await supaFetch(table, {
      method: 'POST',
      headers: { Prefer: 'return=minimal' },
      body: JSON.stringify(slice),
    });
  }
}

// ----------------------------------------------------------------------------
// Parsers estrictos (sin fallbacks silenciosos a octubre ni datos personales)
// ----------------------------------------------------------------------------

/**
 * D27 · MOD por mes calendario: reparte una semana [desde, hasta] entre los meses
 * según los días que caen en cada uno (del 1 al 30/31). Devuelve [{ano, mes_num, fraccion}].
 * Si las fechas no sirven (vacías, invertidas o un rango de más de 31 días) devuelve null.
 */
function repartirPorMesCalendario(desdeParsed, hastaParsed) {
  if (!desdeParsed || !desdeParsed.iso || !hastaParsed || !hastaParsed.iso) return null;
  const d0 = Date.parse(`${desdeParsed.iso}T00:00:00Z`);
  const d1 = Date.parse(`${hastaParsed.iso}T00:00:00Z`);
  if (!Number.isFinite(d0) || !Number.isFinite(d1) || d1 < d0) return null;
  const totalDias = Math.round((d1 - d0) / 86400000) + 1;
  if (totalDias < 1 || totalDias > 31) return null;
  const porMes = new Map();
  for (let i = 0; i < totalDias; i++) {
    const d = new Date(d0 + i * 86400000);
    const key = `${d.getUTCFullYear()}|${d.getUTCMonth() + 1}`;
    porMes.set(key, (porMes.get(key) || 0) + 1);
  }
  return Array.from(porMes.entries()).map(([key, dias]) => {
    const [ano, mes] = key.split('|').map(Number);
    const ultimoDia = new Date(Date.UTC(ano, mes, 0)).getUTCDate();
    return {
      ano,
      mes_num: mes,
      fraccion: dias / totalDias,
      iso: `${ano}-${String(mes).padStart(2, '0')}-${String(ultimoDia).padStart(2, '0')}`,
    };
  });
}

function parseModStrict(wb, file, currentMaxYear) {
  const hintCuenta = inferCuentaFromFolder(file.folderPath);
  const aggMap = new Map(); // key -> { anio, mes, semana, clasificacion, cuenta_aux, horas, total_usd, workers: Set, registros }
  const alerts = [];
  let rawValidRows = 0;
  let historicalIgnoredCount = 0;

  for (const sheetName of wb.SheetNames) {
    const rawRows = XLSX.utils.sheet_to_json(wb.Sheets[sheetName], { header: 1, defval: '' });
    if (rawRows.length < 2) continue;

    let headerIdx = -1;
    for (let i = 0; i < Math.min(12, rawRows.length); i++) {
      const rowStr = JSON.stringify(rawRows[i] || '').toLowerCase();
      if (
        (rowStr.includes('cedula') || rowStr.includes('cédula') || rowStr.includes('trabajador') || rowStr.includes('apellidos')) &&
        (rowStr.includes('total') || rowStr.includes('devengado') || rowStr.includes('semana') || rowStr.includes('cuenta'))
      ) {
        headerIdx = i;
        break;
      }
    }
    if (headerIdx === -1) continue;

    const headers = (rawRows[headerIdx] || []).map((h) => String(h || '').trim().toLowerCase());
    const idxSemana = headers.findIndex((h) => h.includes('semana'));
    const idxFechaPago = headers.findIndex((h) => h.includes('fecha de pago') || h.includes('fecha pago'));
    const idxDesde = headers.findIndex((h) => h.includes('desde') || h === 'fecha');
    // D27: sin columna de fecha de pago, cada semana se reparte por días calendario entre los meses
    // que toca (Fecha Desde → Fecha Hasta). Si falta Fecha Desde, se usa "Fecha Hasta" completa (D26).
    const idxHasta = headers.findIndex((h) => h.includes('hasta'));
    const idxCedula = headers.findIndex((h) => h.includes('cedula') || h.includes('cédula'));
    const idxNombre = headers.findIndex((h) => h.includes('apellidos') || h.includes('trabajador') || h.includes('nombre'));
    const idxCuenta = headers.findIndex((h) => h.includes('cuenta') || h.includes('auxiliar'));
    const idxHoras = headers.findIndex((h) => h.includes('horas trabajadas') || h.includes('total horas') || h === 'horas');
    const idxExtras = headers.findIndex((h) => h.includes('extra'));
    const idxTotal = headers.findIndex((h) => h.includes('total a pagar') || h.includes('total pagar') || h.includes('devengado') || h.includes('total usd'));

    const rowsToProcess = rawRows.slice(headerIdx + 1);
    const fechaDeFila = (r) => (idxFechaPago !== -1 && r[idxFechaPago] !== ''
      ? r[idxFechaPago]
      : (idxHasta !== -1 && r[idxHasta] !== '' ? r[idxHasta] : (idxDesde !== -1 ? r[idxDesde] : '')));
    // Cada hoja es una semana: si una fila trae trabajador y monto pero la fecha vacía,
    // se usa la fecha más frecuente de la misma hoja y se deja un aviso (no se descarta en silencio).
    const conteoFechas = new Map();
    for (const r of rowsToProcess) {
      const f = fechaDeFila(r);
      if (f !== '' && f !== null && f !== undefined) conteoFechas.set(String(f), (conteoFechas.get(String(f)) || 0) + 1);
    }
    let fechaHoja = '';
    let maxConteo = 0;
    for (const [k, n] of conteoFechas.entries()) {
      if (n > maxConteo) { maxConteo = n; fechaHoja = k; }
    }
    const fechaHojaRaw = fechaHoja
      ? rowsToProcess.map(fechaDeFila).find((f) => String(f) === fechaHoja)
      : '';
    // Fecha Desde más frecuente de la hoja (para filas que la traen vacía)
    const conteoDesde = new Map();
    if (idxDesde !== -1 && idxHasta !== -1) {
      for (const r of rowsToProcess) {
        const f = r[idxDesde];
        if (f !== '' && f !== null && f !== undefined) conteoDesde.set(String(f), (conteoDesde.get(String(f)) || 0) + 1);
      }
    }
    let desdeHojaKey = '';
    let maxDesde = 0;
    for (const [k, n] of conteoDesde.entries()) {
      if (n > maxDesde) { maxDesde = n; desdeHojaKey = k; }
    }
    const desdeHojaRaw = desdeHojaKey
      ? rowsToProcess.map((r) => r[idxDesde]).find((f) => String(f) === desdeHojaKey)
      : '';
    let filasConFechaDeHoja = 0;
    // Semana más frecuente de la hoja, para filas que la traen vacía
    const conteoSem = new Map();
    if (idxSemana !== -1) {
      for (const r of rowsToProcess) {
        const n = Number(r[idxSemana]) || 0;
        if (n > 0) conteoSem.set(n, (conteoSem.get(n) || 0) + 1);
      }
    }
    let semanaHoja = 0;
    let maxSem = 0;
    for (const [k, n] of conteoSem.entries()) {
      if (n > maxSem) { maxSem = n; semanaHoja = k; }
    }

    rowsToProcess.forEach((r, rIdx) => {
      const nom = idxNombre !== -1 ? String(r[idxNombre] || '').trim() : '';
      const totUsd = idxTotal !== -1 ? toNum(r[idxTotal]) : 0;
      if (!nom || totUsd <= 0) return;

      let rawDate = fechaDeFila(r);
      if ((rawDate === '' || rawDate === null || rawDate === undefined) && fechaHojaRaw) {
        rawDate = fechaHojaRaw;
        filasConFechaDeHoja += 1;
      }
      const parsedDate = parseExcelDate(rawDate);
      const dateCheck = validateStrictDate(parsedDate, currentMaxYear);
      if (!dateCheck.ok) {
        alerts.push({
          anio: dateCheck.ano || null,
          mes: dateCheck.mes || null,
          categoria: 'Mano de Obra Directa',
          tipo_alerta: dateCheck.reason,
          severidad: 'error',
          mensaje: dateCheck.reason === 'fecha_invalida'
            ? `Fecha fuera de rango (año ${dateCheck.ano}) en ${file.name} · hoja "${sheetName}" fila ${headerIdx + rIdx + 2}. Fila excluida.`
            : `Fila sin fecha de pago en ${file.name} · hoja "${sheetName}" fila ${headerIdx + rIdx + 2}. Fila excluida.`,
          detalle: { file: file.name, sheet: sheetName, fila: headerIdx + rIdx + 2, anoDetectado: dateCheck.ano || null },
        });
        return;
      }

      // Piezas por mes: D27 reparte por días calendario; si no hay Fecha Desde, va completo al mes de la fecha (D26).
      let piezas = [{ ano: dateCheck.ano, mes_num: dateCheck.mes_num, fraccion: 1 }];
      const usaFechaPago = idxFechaPago !== -1 && r[idxFechaPago] !== '';
      if (!usaFechaPago && idxDesde !== -1 && idxHasta !== -1) {
        const rawDesde = r[idxDesde] !== '' && r[idxDesde] !== null && r[idxDesde] !== undefined ? r[idxDesde] : desdeHojaRaw;
        const reparto = repartirPorMesCalendario(parseExcelDate(rawDesde), parsedDate);
        if (reparto && reparto.every((p) => validateStrictDate(p, currentMaxYear).ok)) piezas = reparto;
      }
      const piezasVigentes = piezas.filter((p) => isPreliminaryPeriod(p.ano, p.mes_num));
      if (piezasVigentes.length === 0) {
        historicalIgnoredCount += 1;
        return;
      }

      const rawCta = idxCuenta !== -1 ? String(r[idxCuenta] || '').trim().toUpperCase() : '';
      const cta = rawCta || hintCuenta || '';
      if (!cta) {
        alerts.push({
          anio: dateCheck.ano,
          mes: dateCheck.mes_num,
          categoria: 'Mano de Obra Directa',
          tipo_alerta: 'sin_cuenta_aux',
          severidad: 'error',
          mensaje: `Fila sin cuenta auxiliar en ${file.name} · hoja "${sheetName}" fila ${headerIdx + rIdx + 2}. Fila excluida.`,
          detalle: { file: file.name, sheet: sheetName, fila: headerIdx + rIdx + 2 },
        });
        return;
      }

      const sem = (idxSemana !== -1 ? Number(r[idxSemana]) || 0 : 0) || semanaHoja;
      const ced = idxCedula !== -1 ? String(r[idxCedula] || '').trim() : '';
      const workerKey = ced || `W-${nom.toUpperCase()}`;
      const hNorm = idxHoras !== -1 ? toNum(r[idxHoras]) : 0;
      const hExt = idxExtras !== -1 ? toNum(r[idxExtras]) : 0;
      const horas = round2(hNorm + hExt);
      const clasificacion = classifyCuenta(cta);

      for (const pieza of piezasVigentes) {
        const key = `${pieza.ano}|${pieza.mes_num}|${sem}|${clasificacion}|${cta}`;
        let acc = aggMap.get(key);
        if (!acc) {
          acc = {
            drive_file_id: file.id,
            anio: pieza.ano,
            mes: pieza.mes_num,
            semana: sem,
            clasificacion,
            cuenta_aux: cta,
            horas: 0,
            total_usd: 0,
            workers: new Set(),
            registros: 0,
            fuente: `Drive: ${file.name}`,
          };
          aggMap.set(key, acc);
        }
        acc.horas = round4(acc.horas + horas * pieza.fraccion);
        acc.total_usd = round4(acc.total_usd + totUsd * pieza.fraccion);
        acc.workers.add(workerKey);
        acc.registros += 1;
      }
      rawValidRows += 1;
    });

    if (filasConFechaDeHoja > 0) {
      const fechaRef = parseExcelDate(fechaHojaRaw);
      const chk = validateStrictDate(fechaRef, currentMaxYear);
      alerts.push({
        anio: chk.ok ? chk.ano : null,
        mes: chk.ok ? chk.mes_num : null,
        categoria: 'Mano de Obra Directa',
        tipo_alerta: 'sin_fecha',
        severidad: 'warning',
        mensaje: `${filasConFechaDeHoja} fila(s) sin fecha en ${file.name} · hoja "${sheetName}": se usó la fecha de la misma hoja. Conviene completarla en el archivo.`,
        detalle: { file: file.name, sheet: sheetName, filas: filasConFechaDeHoja },
      });
    }
  }

  const modRows = Array.from(aggMap.values()).map((a) => ({
    drive_file_id: a.drive_file_id,
    anio: a.anio,
    mes: a.mes,
    semana: a.semana,
    clasificacion: a.clasificacion,
    cuenta_aux: a.cuenta_aux,
    horas: round2(a.horas),
    total_usd: round2(a.total_usd),
    trabajadores_distintos: a.workers.size,
    registros: a.registros,
    fuente: a.fuente,
  }));

  if (historicalIgnoredCount > 0 && rawValidRows === 0) {
    alerts.push({
      anio: 2026,
      mes: 6,
      categoria: 'Mano de Obra Directa',
      tipo_alerta: 'archivo_historico_ignorado',
      severidad: 'info',
      mensaje: `Archivo histórico "${file.name}" (${historicalIgnoredCount} filas ≤ junio 2026) ignorado: rige Master oficial (sigma_oficial_*).`,
      detalle: { file: file.name, filasHistoricas: historicalIgnoredCount },
    });
  }

  return { modRows, rawValidRows, alerts };
}

function parseHorasMaquinaStrict(wb, file, currentMaxYear) {
  const items = [];
  const alerts = [];
  let historicalIgnoredCount = 0;

  if (/10\s+noviembre/i.test(file.name)) {
    alerts.push({
      anio: 2026,
      mes: 10,
      categoria: 'Horas Máquina',
      tipo_alerta: 'nombre_anomalo',
      severidad: 'warning',
      mensaje: `Archivo "${file.name}" tiene prefijo 10 con nombre "Noviembre". Verifica si corresponde a octubre o noviembre.`,
      detalle: { file: file.name },
    });
  }

  const candidateSheets = wb.SheetNames.includes('BD_Horas_Maq')
    ? ['BD_Horas_Maq']
    : wb.SheetNames.filter((s) => !['Resumen', 'Ref', 'Ref2', 'Hoja1'].includes(s));

  for (const sheetName of candidateSheets) {
    const rawRows = XLSX.utils.sheet_to_json(wb.Sheets[sheetName], { header: 1, defval: '' });
    if (rawRows.length < 2) continue;

    let headerIdx = -1;
    for (let i = 0; i < Math.min(12, rawRows.length); i++) {
      const rowStr = JSON.stringify(rawRows[i] || '').toLowerCase();
      if (
        rowStr.includes('equipo') &&
        (rowStr.includes('fecha') || rowStr.includes('cuenta') || rowStr.includes('horas'))
      ) {
        headerIdx = i;
        break;
      }
    }
    if (headerIdx === -1) continue;

    const headers = (rawRows[headerIdx] || []).map((h) => String(h || '').trim().toLowerCase());
    const findIdx = (pred) => headers.findIndex(pred);

    const idxFecha = findIdx((h) => h.includes('fecha'));
    const idxCuenta = findIdx((h) => h.includes('cuenta') || h.includes('auxiliar'));
    const idxCodEq = findIdx((h) => h === '# eq.' || h === 'eq.' || h.includes('codigo') || h.includes('código'));
    const idxEquipo = findIdx((h) => h === 'equipo' || (h.includes('equipo') && !h.includes('eq.')));
    const idxHorasOp = findIdx((h) => h.includes('horas de op') || h.includes('horas op') || h === 'horas' || h.includes('horometro'));
    const idxActividad = findIdx((h) => h.includes('actividad') || h.includes('descrip'));
    const idxZona = findIdx((h) => h.includes('zona') || h.includes('planta') || h.includes('proyecto'));
    const idxTarifa = findIdx((h) => h.includes('tarifa'));
    const idxTotalUsd = findIdx((h) => (h.includes('total') && h.includes('usd')) || h === 'monto' || h === 'costo');

    const rowsToProcess = rawRows.slice(headerIdx + 1);
    rowsToProcess.forEach((r, idx) => {
      const equipoRaw = idxEquipo !== -1 ? String(r[idxEquipo] || '').trim() : '';
      const codEq = idxCodEq !== -1 ? String(r[idxCodEq] || '').trim().toUpperCase() : '';
      const cuenta = idxCuenta !== -1 ? String(r[idxCuenta] || '').trim().toUpperCase() : '';
      const horas = idxHorasOp !== -1 ? toNum(r[idxHorasOp]) : 0;
      const explicitUsd = idxTotalUsd !== -1 ? toNum(r[idxTotalUsd]) : 0;

      if (!equipoRaw && !codEq && horas <= 0 && explicitUsd <= 0) return;
      if (equipoRaw.toLowerCase().includes('total')) return;

      const parsedDate = parseExcelDate(idxFecha !== -1 ? r[idxFecha] : '');
      const dateCheck = validateStrictDate(parsedDate, currentMaxYear);
      if (!dateCheck.ok) {
        alerts.push({
          anio: dateCheck.ano || null,
          mes: dateCheck.mes || null,
          categoria: 'Horas Máquina',
          tipo_alerta: dateCheck.reason,
          severidad: 'error',
          mensaje: dateCheck.reason === 'fecha_invalida'
            ? `Fecha fuera de rango (año ${dateCheck.ano}) en ${file.name} · hoja "${sheetName}" fila ${headerIdx + idx + 2}. Fila excluida.`
            : `Fila sin fecha en ${file.name} · hoja "${sheetName}" fila ${headerIdx + idx + 2}. Fila excluida.`,
          detalle: { file: file.name, sheet: sheetName, fila: headerIdx + idx + 2 },
        });
        return;
      }

      if (!isPreliminaryPeriod(dateCheck.ano, dateCheck.mes_num)) {
        historicalIgnoredCount += 1;
        return;
      }

      if (!cuenta) {
        alerts.push({
          anio: dateCheck.ano,
          mes: dateCheck.mes_num,
          categoria: 'Horas Máquina',
          tipo_alerta: 'sin_cuenta_aux',
          severidad: 'error',
          mensaje: `Fila sin cuenta auxiliar en ${file.name} · hoja "${sheetName}" fila ${headerIdx + idx + 2}. Fila excluida.`,
          detalle: { file: file.name, sheet: sheetName, fila: headerIdx + idx + 2 },
        });
        return;
      }

      const explicitTarifa = idxTarifa !== -1 ? toNum(r[idxTarifa]) : 0;
      const rate = explicitTarifa > 0 ? explicitTarifa : (HM_TARIFAS_HORA[codEq] || 45);
      const calcUsd = round2(horas * rate);
      const totalUsd = explicitUsd > 0 ? round2(explicitUsd) : calcUsd;
      if (totalUsd <= 0 && horas <= 0) return;

      if (explicitUsd > 0 && horas > 0 && Math.abs(explicitUsd - calcUsd) > 1.0) {
        alerts.push({
          anio: dateCheck.ano,
          mes: dateCheck.mes_num,
          categoria: 'Horas Máquina',
          tipo_alerta: 'tarifa_diferencia',
          severidad: 'info',
          mensaje: `Diferencia entre Total USD y horas × tarifa en ${file.name} · fila ${headerIdx + idx + 2} (${codEq || equipoRaw}).`,
          detalle: { file: file.name, fila: headerIdx + idx + 2, codEq },
        });
      }

      const equipoClean = equipoRaw.split(' - ')[0].trim() || codEq || 'Equipo / Maquinaria';
      const actividad = idxActividad !== -1 ? String(r[idxActividad] || '').trim() : '';
      const rawZona = idxZona !== -1 ? String(r[idxZona] || '').trim() : '';
      const zona = rawZona || inferZonaFromContext(cuenta, `${file.folderPath || ''} ${file.name}`, equipoRaw);

      items.push({
        drive_file_id: file.id,
        anio: dateCheck.ano,
        mes: dateCheck.mes_num,
        clasificacion: classifyCuenta(cuenta),
        categoria: 'Horas Máquina',
        voz_gasto: inferTipoEquipo(codEq, equipoClean),
        cuenta_aux: cuenta,
        fecha: dateCheck.iso,
        vale: null,
        pedido: null,
        codigo: codEq || null,
        descripcion: actividad ? `${equipoClean} · ${actividad}` : equipoClean,
        cantidad: round4(horas || 1),
        unidad: 'h',
        precio_usd: round4(rate),
        total_usd: totalUsd,
        es_ajuste: false,
        tipo_linea: 'Normal',
        equipo: equipoClean,
        codigo_equipo: codEq || null,
        tipo_equipo: inferTipoEquipo(codEq, equipoClean),
        zona,
        tarifa: round4(rate),
        fuente: `Drive: ${file.name}`,
      });
    });
  }

  if (historicalIgnoredCount > 0 && items.length === 0) {
    alerts.push({
      anio: 2026,
      mes: 6,
      categoria: 'Horas Máquina',
      tipo_alerta: 'archivo_historico_ignorado',
      severidad: 'info',
      mensaje: `Archivo histórico "${file.name}" (${historicalIgnoredCount} filas ≤ junio 2026) ignorado: rige Master oficial (sigma_oficial_*).`,
      detalle: { file: file.name, filasHistoricas: historicalIgnoredCount },
    });
  }

  return { items, alerts };
}

function parseIndirectosRubrosMatrix(wb, file) {
  const rubrosMensuales = [];
  for (const sheetName of wb.SheetNames) {
    const matrix = XLSX.utils.sheet_to_json(wb.Sheets[sheetName], { header: 1, defval: '' });
    const headerIdx = matrix.findIndex((row) =>
      row.some((cell) => String(cell || '').toLowerCase().includes('costos indirectos a prorratear'))
    );
    if (headerIdx === -1) continue;

    const hdr = matrix[headerIdx].map((c) => String(c || '').trim().toLowerCase());
    const colRubro = hdr.findIndex((h) => h.includes('costos indirectos'));
    const monthTokens = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sept', 'oct', 'nov', 'dic'];
    const monthCols = monthTokens.map((m) => hdr.findIndex((h) => h === m || h.startsWith(m)));

    for (let i = headerIdx + 1; i < matrix.length; i++) {
      const row = matrix[i];
      const rubro = String(row[colRubro] || '').trim();
      if (!rubro || rubro.toLowerCase() === 'total') break;
      const meses = monthCols.map((cIdx) => (cIdx >= 0 ? round2(toNum(row[cIdx])) : 0));
      if (meses.some((v) => v > 0)) {
        rubrosMensuales.push({ rubro, meses, sourceFile: file.name });
      }
    }
    break;
  }
  return rubrosMensuales;
}

/**
 * Prorratea los rubros de Costos Indirectos de cada mes >= 7 sobre la MOD pagada (D18).
 */
function buildIndirectosItemsFromMod(rubrosMensuales, file, modRowsByMonth) {
  const items = [];
  const alerts = [];

  // Regla fija: si el archivo trae rubros en ene–jun 2026, se ignoran y solo se deja alerta informativa
  const tieneHistorico = rubrosMensuales.some((r) => r.meses.slice(0, 6).some((v) => v > 0));
  if (tieneHistorico) {
    alerts.push({
      anio: 2026,
      mes: 6,
      categoria: 'Costos Indirectos',
      tipo_alerta: 'archivo_historico_ignorado',
      severidad: 'info',
      mensaje: `El archivo "${file.name}" incluye columnas enero–junio 2026; esos meses se ignoraron (rige sigma_oficial_*).`,
      detalle: { file: file.name },
    });
  }

  for (let mes = 7; mes <= 12; mes++) {
    const idx = mes - 1;
    const rubrosMes = rubrosMensuales
      .map((r) => ({ rubro: r.rubro, monto: r.meses[idx] || 0 }))
      .filter((r) => r.monto > 0);
    if (rubrosMes.length === 0) continue;

    const modList = modRowsByMonth.get(mes) || [];
    const modPorCuenta = new Map();
    let totalModMes = 0;
    for (const m of modList) {
      if (m.clasificacion !== 'Externo') continue;
      const prev = modPorCuenta.get(m.cuenta_aux) || 0;
      modPorCuenta.set(m.cuenta_aux, prev + Number(m.total_usd || 0));
      totalModMes += Number(m.total_usd || 0);
    }

    if (totalModMes <= 0) {
      alerts.push({
        anio: 2026,
        mes,
        categoria: 'Costos Indirectos',
        tipo_alerta: 'archivo_faltante',
        severidad: 'warning',
        mensaje: `Hay Costos Indirectos para ${MESES_ES[mes]} 2026, pero no hay MOD pagada cargada para calcular el prorrateo (D18).`,
        detalle: { mes },
      });
      continue;
    }

    const lastDay = new Date(Date.UTC(2026, mes, 0)).getUTCDate();
    const fechaMes = `2026-${String(mes).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;

    for (const r of rubrosMes) {
      for (const [cuentaAux, modCuenta] of modPorCuenta.entries()) {
        const pct = modCuenta / totalModMes;
        const montoProrrateado = round2(r.monto * pct);
        if (montoProrrateado <= 0) continue;
        items.push({
          drive_file_id: file.id,
          anio: 2026,
          mes,
          clasificacion: 'Externo',
          categoria: 'Costos Indirectos',
          voz_gasto: r.rubro,
          cuenta_aux: cuentaAux,
          fecha: fechaMes,
          vale: null,
          pedido: null,
          codigo: null,
          descripcion: `${r.rubro} (Prorrateo MOD pagada ${round2(pct * 100)}%)`,
          cantidad: 1,
          unidad: 'Prorrateo',
          precio_usd: montoProrrateado,
          total_usd: montoProrrateado,
          es_ajuste: false,
          tipo_linea: 'Normal',
          equipo: null,
          codigo_equipo: null,
          tipo_equipo: null,
          zona: inferZonaFromContext(cuentaAux),
          tarifa: null,
          fuente: `Drive: ${file.name}`,
        });
      }
    }
  }

  return { items, alerts };
}

/**
 * Normaliza Materiales Directos y Servicios Directos desde un lote SIP en vivo
 * usando las reglas calibradas contra junio (`sigma_oficial_*`).
 */
export function normalizeSipMasterItems(masterItems, driveFileId, fuenteLabel, currentMaxYear) {
  const items = [];
  const alerts = [];
  let historicalIgnoredCount = 0;

  for (let i = 0; i < (masterItems || []).length; i++) {
    const r = masterItems[i];
    const rawTipo = String(r.tipo || '').trim().toLowerCase();
    let categoria = null;
    if (rawTipo.includes('material')) categoria = 'Materiales Directos';
    else if (rawTipo.includes('servic')) categoria = 'Servicios Directos';
    if (!categoria) continue; // MOD, HM e Indirectos vienen de Drive

    const parsedDate = parseExcelDate(r.fecha);
    const dateCheck = validateStrictDate(parsedDate, currentMaxYear);
    if (!dateCheck.ok) {
      alerts.push({
        anio: dateCheck.ano || null,
        mes: dateCheck.mes || null,
        categoria,
        tipo_alerta: dateCheck.reason,
        severidad: 'error',
        mensaje: `Registro SIP sin fecha válida (${r.numero || r.pedido || i + 1}) en ${fuenteLabel}. Excluido.`,
        detalle: { fuente: fuenteLabel },
      });
      continue;
    }

    // Regla fija: lo de junio 2026 o antes lo manda el Master; no se carga.
    if (!isPreliminaryPeriod(dateCheck.ano, dateCheck.mes_num)) {
      historicalIgnoredCount += 1;
      continue;
    }

    const cta = String(r.cuenta_aux || '').trim().toUpperCase();
    if (!cta) {
      alerts.push({
        anio: dateCheck.ano,
        mes: dateCheck.mes_num,
        categoria,
        tipo_alerta: 'sin_cuenta_aux',
        severidad: 'error',
        mensaje: `Registro SIP sin cuenta auxiliar (${r.numero || r.descripcion || i + 1}) en ${fuenteLabel}. Excluido.`,
        detalle: { fuente: fuenteLabel },
      });
      continue;
    }

    const totalUsd = round2(toNum(r.total_usd));
    if (totalUsd === 0) continue;

    const ajusteRaw = String(r.ajuste || '').trim().toLowerCase();
    const esAjuste = ajusteRaw.includes('normaliz');

    items.push({
      drive_file_id: driveFileId,
      anio: dateCheck.ano,
      mes: dateCheck.mes_num,
      clasificacion: classifyCuenta(cta, r.datos_tipo_costo),
      categoria,
      voz_gasto: String(r.categoria || '').trim() || null,
      cuenta_aux: cta,
      fecha: dateCheck.iso,
      vale: r.numero ? String(r.numero).trim() : null,
      pedido: r.pedido ? String(r.pedido).trim() : null,
      codigo: r.codigo ? String(r.codigo).trim() : null,
      descripcion: String(r.descripcion || '').trim() || categoria,
      cantidad: toNum(r.cantidad) || null,
      unidad: r.unidad ? String(r.unidad).trim() : null,
      precio_usd: toNum(r.precio_final || r.precio_dolar) || null,
      total_usd: totalUsd,
      es_ajuste: esAjuste,
      tipo_linea: esAjuste ? 'Ajuste' : 'Normal',
      equipo: r.equipo ? String(r.equipo).trim() : null,
      codigo_equipo: null,
      tipo_equipo: r.tipo_equipo ? String(r.tipo_equipo).trim() : null,
      zona: r.datos_zona ? String(r.datos_zona).trim() : inferZonaFromContext(cta),
      tarifa: null,
      fuente: fuenteLabel,
    });
  }

  if (historicalIgnoredCount > 0 && items.length === 0) {
    alerts.push({
      anio: 2026,
      mes: 6,
      categoria: 'Materiales Directos',
      tipo_alerta: 'archivo_historico_ignorado',
      severidad: 'info',
      mensaje: `${fuenteLabel}: ${historicalIgnoredCount} registros ≤ junio 2026 ignorados (rige Master oficial, sigma_oficial_*).`,
      detalle: { fuente: fuenteLabel, filasHistoricas: historicalIgnoredCount },
    });
  }

  return { items, alerts };
}

/**
 * Ejecuta una pasada de sincronización incremental (Drive + SIP en vivo).
 */
/** Separa la firma guardada "fechaISO|hash". Valores antiguos sin "|" se toman como fecha. */
function leerFirma(valor) {
  const v = String(valor || '');
  const i = v.indexOf('|');
  if (i === -1) return { iso: v, sha: '' };
  return { iso: v.slice(0, i), sha: v.slice(i + 1) };
}

export async function runPreliminarSync({
  origen = 'manual_ui',
  usuario = 'SIGMA',
  force = false,
  maxFiles = 12,
  fileMetadata = {},
  offset = 0,
} = {}) {
  const inicioMs = Date.now();
  const MAX_REVISADOS_POR_LLAMADA = 36;
  const CONCURRENCIA = 6;
  const PRESUPUESTO_MS = 25000;
  if (!getServiceKey()) {
    return {
      ok: false,
      status: 500,
      error: 'Falta SUPABASE_SERVICE_ROLE_KEY en las variables de entorno de Vercel.',
    };
  }

  const now = new Date();
  const currentMaxYear = now.getUTCFullYear();
  const currentMonth = now.getUTCMonth() + 1;

  // 0. Candado: una sola sincronización a la vez (botón y Apps Script). Las funciones duran
  // máximo 60 s, así que una carga "en_proceso" de hace más de 90 s se considera abandonada.
  const haceNoventa = new Date(Date.now() - 90000).toISOString();
  const enCurso = await supaFetch(
    `sigma_preliminar_cargas?select=id,iniciado_en&estado=eq.en_proceso&iniciado_en=gt.${encodeURIComponent(haceNoventa)}&limit=1`
  );
  if (Array.isArray(enCurso) && enCurso.length > 0) {
    return {
      ok: false,
      status: 409,
      error: 'Ya hay una sincronización en curso. Espera un minuto y vuelve a intentar.',
    };
  }

  // 1. Registrar inicio de carga
  const [cargaRow] = await supaFetch('sigma_preliminar_cargas', {
    method: 'POST',
    headers: { Prefer: 'return=representation' },
    body: JSON.stringify({
      origen,
      estado: 'en_proceso',
      solicitado_por: usuario,
    }),
  });
  const cargaId = cargaRow.id;

  try {
    // 2. Listar archivos en Drive (MOD, HM, Indirectos) y estado previo en Supabase
    const [modFiles, hmFiles, indFiles, existingArchRows] = await Promise.all([
      collectDriveFiles(DRIVE_FOLDERS.mod),
      collectDriveFiles(DRIVE_FOLDERS.horasMaquina),
      collectDriveFiles(DRIVE_FOLDERS.indirectos),
      supaFetch('sigma_preliminar_archivos?select=drive_file_id,fecha_modificacion,estado,filas'),
    ]);

    const existingMap = new Map(
      (existingArchRows || []).map((r) => [r.drive_file_id, r])
    );

    const allDriveFiles = [
      ...modFiles.map((f) => ({ ...f, categoria: 'Mano de Obra Directa', carpeta: `MOD/${f.folderPath || ''}` })),
      ...hmFiles.map((f) => ({ ...f, categoria: 'Horas Máquina', carpeta: `Horas Máquina/${f.folderPath || ''}` })),
      ...indFiles.map((f) => ({ ...f, categoria: 'Costos Indirectos', carpeta: `Costos Indirectos/${f.folderPath || ''}` })),
    ];

    // Separar archivos nuevos o modificados (nota: Indirectos siempre se re-prorratea si hubo cambios en MOD)
    const toProcess = [];
    const skipped = [];
    const indirectosQueue = [];

    for (const f of allDriveFiles) {
      if (f.categoria === 'Costos Indirectos') {
        indirectosQueue.push(f);
        continue;
      }
      const prev = existingMap.get(f.id);
      const remoteMod = fileMetadata[f.id] ? String(fileMetadata[f.id]) : null;
      if (!force && prev && remoteMod && leerFirma(prev.fecha_modificacion).iso === remoteMod) {
        skipped.push(f);
      } else {
        toProcess.push(f);
      }
    }

    // Orden estable para poder avanzar por partes (offset) entre llamadas del botón
    toProcess.sort((a, b) => String(a.id).localeCompare(String(b.id)));
    const desde = Math.min(Math.max(0, Number(offset) || 0), toProcess.length);
    let revisados = 0;

    let processedCount = 0;
    let totalFilasCargadas = 0;
    const newAlerts = [];

    // 3. Procesar lote de MOD y Horas Máquina, varios archivos a la vez (CONCURRENCIA)
    const ventana = toProcess.slice(desde, desde + MAX_REVISADOS_POR_LLAMADA);
    const procesarArchivo = async (f) => {
      const remoteIso = fileMetadata[f.id] ? String(fileMetadata[f.id]) : '';
      const prev = existingMap.get(f.id);
      const prevFirma = leerFirma(prev?.fecha_modificacion);
      try {
        const { buf, wb } = await downloadDriveBuffer(f);
        const sha = createHash('sha256').update(buf).digest('hex').slice(0, 16);
        // Firma = "fechaISO|hashContenido". El Apps Script compara la fecha; el botón compara el contenido.
        const sig = `${remoteIso || prevFirma.iso || ''}|${sha}`;

        if (!force && prev && prev.estado !== 'error' && prevFirma.sha === sha) {
          if (remoteIso && prevFirma.iso !== remoteIso) {
            await supaFetch(`sigma_preliminar_archivos?drive_file_id=eq.${encodeURIComponent(f.id)}`, {
              method: 'PATCH',
              headers: { Prefer: 'return=minimal' },
              body: JSON.stringify({ fecha_modificacion: sig }),
            });
          }
          skipped.push(f);
          return;
        }

        let rowsToInsert = [];
        let fileAlerts = [];
        let filasCount = 0;

        if (f.categoria === 'Mano de Obra Directa') {
          const parsed = parseModStrict(wb, f, currentMaxYear);
          rowsToInsert = parsed.modRows;
          fileAlerts = parsed.alerts;
          filasCount = parsed.rawValidRows;
        } else if (f.categoria === 'Horas Máquina') {
          const parsed = parseHorasMaquinaStrict(wb, f, currentMaxYear);
          rowsToInsert = parsed.items;
          fileAlerts = parsed.alerts;
          filasCount = parsed.items.length;
        }

        // Upsert archivo
        await supaFetch('sigma_preliminar_archivos?on_conflict=drive_file_id', {
          method: 'POST',
          headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
          body: JSON.stringify({
            drive_file_id: f.id,
            fuente: 'drive',
            categoria: f.categoria,
            carpeta: f.carpeta,
            nombre: f.name,
            fecha_modificacion: sig,
            filas: filasCount,
            estado: fileAlerts.some((a) => a.severidad === 'error') ? 'con_alertas' : 'ok',
            alertas: fileAlerts.map((a) => a.mensaje).slice(0, 20),
            ultima_carga_id: cargaId,
            actualizado_en: new Date().toISOString(),
          }),
        });

        // Reemplazar únicamente filas y alertas de este archivo
        const targetTable = f.categoria === 'Mano de Obra Directa'
          ? 'sigma_preliminar_mod'
          : 'sigma_preliminar_items';
        await supaFetch(`${targetTable}?drive_file_id=eq.${encodeURIComponent(f.id)}`, { method: 'DELETE' });
        await supaFetch(`sigma_preliminar_alertas?drive_file_id=eq.${encodeURIComponent(f.id)}`, { method: 'DELETE' });

        if (rowsToInsert.length > 0) {
          await insertInChunks(targetTable, rowsToInsert);
        }
        if (fileAlerts.length > 0) {
          await insertInChunks(
            'sigma_preliminar_alertas',
            fileAlerts.map((a) => ({ ...a, carga_id: cargaId, drive_file_id: f.id }))
          );
          newAlerts.push(...fileAlerts);
        }

        processedCount += 1;
        totalFilasCargadas += rowsToInsert.length;
      } catch (err) {
        const errAlert = {
          carga_id: cargaId,
          drive_file_id: f.id,
          categoria: f.categoria,
          tipo_alerta: 'error_archivo',
          severidad: 'error',
          mensaje: `Error leyendo ${f.name}: ${err?.message || 'desconocido'}`,
          detalle: { file: f.name },
        };
        await supaFetch('sigma_preliminar_archivos?on_conflict=drive_file_id', {
          method: 'POST',
          headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
          body: JSON.stringify({
            drive_file_id: f.id,
            fuente: 'drive',
            categoria: f.categoria,
            carpeta: f.carpeta,
            nombre: f.name,
            fecha_modificacion: `${remoteIso}|error`,
            estado: 'error',
            alertas: [errAlert.mensaje],
            ultima_carga_id: cargaId,
            actualizado_en: new Date().toISOString(),
          }),
        });
        await insertInChunks('sigma_preliminar_alertas', [errAlert]).catch(() => {});
        newAlerts.push(errAlert);
      }
    };

    // Grupos de CONCURRENCIA archivos en paralelo; se corta por tiempo entre grupos.
    for (let i = 0; i < ventana.length; i += CONCURRENCIA) {
      if (i > 0 && Date.now() - inicioMs > PRESUPUESTO_MS) break;
      const grupo = ventana.slice(i, i + CONCURRENCIA);
      await Promise.all(grupo.map((f) => procesarArchivo(f)));
      revisados += grupo.length;
    }

    const nextOffset = desde + revisados;
    const remainingDrive = Math.max(0, toProcess.length - nextOffset);

    // 4. Cuando ya no quedan archivos de MOD/HM pendientes, procesar Indirectos (D18) + SIP en vivo + alertas globales
    if (remainingDrive === 0) {
      // Limpiar alertas globales anteriores (sin drive_file_id) ANTES de procesar Indirectos,
      // para que un error de Indirectos de esta corrida quede visible.
      await supaFetch('sigma_preliminar_alertas?drive_file_id=is.null', { method: 'DELETE' });

      // 4a. Cargar MOD pagada por mes para prorratear Indirectos (D18)
      const modAll = await supaFetchAll('sigma_preliminar_mod?anio=eq.2026&select=mes,clasificacion,cuenta_aux,total_usd&order=id.asc');
      const modByMonth = new Map();
      for (const m of modAll || []) {
        if (!modByMonth.has(m.mes)) modByMonth.set(m.mes, []);
        modByMonth.get(m.mes).push(m);
      }

      for (const f of indirectosQueue) {
        try {
        const { buf, etag, lastModified, wb } = await downloadDriveBuffer(f);
        const sha = createHash('sha256').update(buf).digest('hex').slice(0, 16);
        const sig = fileMetadata[f.id] ? String(fileMetadata[f.id]) : (etag || lastModified || sha);
        const rubros = parseIndirectosRubrosMatrix(wb, f);
        const { items: indItems, alerts: indAlerts } = buildIndirectosItemsFromMod(rubros, f, modByMonth);

        await supaFetch('sigma_preliminar_archivos?on_conflict=drive_file_id', {
          method: 'POST',
          headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
          body: JSON.stringify({
            drive_file_id: f.id,
            fuente: 'drive',
            categoria: 'Costos Indirectos',
            carpeta: f.carpeta,
            nombre: f.name,
            fecha_modificacion: sig,
            filas: indItems.length,
            estado: indAlerts.length > 0 ? 'con_alertas' : 'ok',
            alertas: indAlerts.map((a) => a.mensaje),
            ultima_carga_id: cargaId,
            actualizado_en: new Date().toISOString(),
          }),
        });
        await supaFetch(`sigma_preliminar_items?drive_file_id=eq.${encodeURIComponent(f.id)}`, { method: 'DELETE' });
        await supaFetch(`sigma_preliminar_alertas?drive_file_id=eq.${encodeURIComponent(f.id)}`, { method: 'DELETE' });
        if (indItems.length > 0) await insertInChunks('sigma_preliminar_items', indItems);
        if (indAlerts.length > 0) {
          await insertInChunks('sigma_preliminar_alertas', indAlerts.map((a) => ({ ...a, carga_id: cargaId, drive_file_id: f.id })));
          newAlerts.push(...indAlerts);
        }
        processedCount += 1;
        totalFilasCargadas += indItems.length;
        } catch (err) {
          const errAlert = {
            carga_id: cargaId,
            drive_file_id: null,
            categoria: 'Costos Indirectos',
            tipo_alerta: 'error_archivo',
            severidad: 'error',
            mensaje: `Error leyendo ${f.name}: ${err?.message || 'desconocido'}`,
            detalle: { file: f.name, drive_file_id: f.id },
          };
          await insertInChunks('sigma_preliminar_alertas', [errAlert]).catch(() => {});
          newAlerts.push(errAlert);
        }
      }

      // 4b. Materiales y Servicios desde SIP en vivo (costos_sip_live_batches)
      // Primero solo los datos generales de cada lote (son livianos); el contenido de cada mes se baja
      // después y solo si cambió, porque leer todos los lotes juntos supera el tiempo disponible.
      const liveMeta = await supaFetch('costos_sip_live_batches?ano=eq.2026&select=batch_key,mes,synced_at,stats&order=synced_at.desc', { signal: AbortSignal.timeout(20000) });
      const sipBatchesByMes = new Map();
      for (const b of liveMeta || []) {
        if (String(b.batch_key || '').startsWith('drive-')) continue;
        const mesName = String(b.mes || '').toLowerCase().trim();
        const mesNum = MESES_ES.indexOf(mesName);
        if (mesNum >= 7) {
          // Un mes grande puede venir en varios lotes (2026-septiembre y 2026-septiembre-p2): se suman.
          const prev = sipBatchesByMes.get(mesNum);
          const totalMaster = Number(b?.stats?.total_master || 0);
          if (!prev) {
            sipBatchesByMes.set(mesNum, { keys: [b.batch_key], totalMaster, _firma: String(b.synced_at || '') });
          } else {
            prev.keys.push(b.batch_key);
            prev.totalMaster += totalMaster;
            prev._firma = [prev._firma, String(b.synced_at || '')].sort().join('|');
          }
        }
      }
      const leerMasterItems = async (keys) => {
        const out = [];
        for (const k of keys) {
          const rows = await supaFetch(
            `costos_sip_live_batches?batch_key=eq.${encodeURIComponent(k)}&select=master_items&limit=1`,
            { signal: AbortSignal.timeout(30000) }
          );
          const arr = Array.isArray(rows) && rows[0] && Array.isArray(rows[0].master_items) ? rows[0].master_items : [];
          out.push(...arr);
        }
        return out;
      };

      const sipMesesPendientes = [];
      const globalAlerts = [];
      const limitMes = currentMaxYear > 2026 ? 12 : Math.min(currentMonth, 12);

      for (let mes = 7; mes <= Math.max(limitMes, 11); mes++) {
        const sipBatch = sipBatchesByMes.get(mes);
        if (!sipBatch || sipBatch.totalMaster === 0) {
          globalAlerts.push({
            carga_id: cargaId,
            anio: 2026,
            mes,
            categoria: 'Materiales Directos',
            tipo_alerta: 'sip_faltante',
            severidad: 'warning',
            mensaje: `Falta sincronización SIP en vivo para ${MESES_ES[mes]} 2026 (Materiales y Servicios Directos). Enciende el conector SIP y sincroniza el mes.`,
            detalle: { mes },
          });
        } else {
          const vId = `sip-live-2026-${String(mes).padStart(2, '0')}`;
          const prev = existingMap.get(vId);
          const sig = String(sipBatch._firma || sipBatch.synced_at || '');
          if ((force || !prev || prev.fecha_modificacion !== sig) && Date.now() - inicioMs > 30000) {
            // Sin tiempo en esta llamada: el mes queda para la siguiente (Apps Script cada 10 min o el botón).
            sipMesesPendientes.push(mes);
          } else if (force || !prev || prev.fecha_modificacion !== sig) {
            const masterItemsMes = await leerMasterItems(sipBatch.keys);
            const { items: sipItems, alerts: sipAlerts } = normalizeSipMasterItems(
              masterItemsMes,
              vId,
              `SIP en vivo (${MESES_ES[mes]} 2026)`,
              currentMaxYear
            );
            const filtered = sipItems.filter((it) => it.anio === 2026 && it.mes === mes);

            await supaFetch('sigma_preliminar_archivos?on_conflict=drive_file_id', {
              method: 'POST',
              headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
              body: JSON.stringify({
                drive_file_id: vId,
                fuente: 'sip_live',
                categoria: 'Materiales Directos',
                carpeta: 'SIP en vivo',
                nombre: `SIP en vivo · ${MESES_ES[mes]} 2026`,
                fecha_modificacion: sig,
                filas: filtered.length,
                estado: sipAlerts.length > 0 ? 'con_alertas' : 'ok',
                alertas: sipAlerts.map((a) => a.mensaje).slice(0, 20),
                ultima_carga_id: cargaId,
                actualizado_en: new Date().toISOString(),
              }),
            });
            await supaFetch(`sigma_preliminar_items?drive_file_id=eq.${encodeURIComponent(vId)}`, { method: 'DELETE' });
            await supaFetch(`sigma_preliminar_alertas?drive_file_id=eq.${encodeURIComponent(vId)}`, { method: 'DELETE' });
            if (filtered.length > 0) await insertInChunks('sigma_preliminar_items', filtered);
            if (sipAlerts.length > 0) {
              await insertInChunks('sigma_preliminar_alertas', sipAlerts.map((a) => ({ ...a, carga_id: cargaId, drive_file_id: vId })));
              newAlerts.push(...sipAlerts);
            }
            processedCount += 1;
            totalFilasCargadas += filtered.length;
          }
        }
      }

      // 4c. Alertas de meses o zonas faltantes en Drive (MOD, HM, Indirectos)
      const [hmAll, indAll] = await Promise.all([
        supaFetchAll('sigma_preliminar_items?anio=eq.2026&categoria=eq.Horas%20M%C3%A1quina&select=mes,zona&order=id.asc'),
        supaFetchAll('sigma_preliminar_items?anio=eq.2026&categoria=eq.Costos%20Indirectos&select=mes&order=id.asc'),
      ]);

      const indMeses = new Set((indAll || []).map((r) => r.mes));
      const hmZonasByMes = new Map();
      for (const r of hmAll || []) {
        if (!hmZonasByMes.has(r.mes)) hmZonasByMes.set(r.mes, new Set());
        if (r.zona) hmZonasByMes.get(r.mes).add(r.zona);
      }

      const expectedModCuentas = [
        { cuenta: 'TTE-C-0706', nombre: 'Pellas' },
        { cuenta: 'TTE-C-0680', nombre: 'Boca Grande' },
        { cuenta: 'TTE-C-0668', nombre: 'Briquetas' },
        { cuenta: 'TTE-C-0671', nombre: 'PMH' },
      ];
      // D25: HM de Briquetas, PMH y Macagua/Tocoma aún no se suministran; quedan en 0 sin alerta.
      // Cuando lleguen sus archivos, agregarlas de nuevo aquí.
      const expectedHmZonas = ['Pellas'];

      for (let mes = 7; mes <= Math.max(limitMes, 11); mes++) {
        if (!indMeses.has(mes)) {
          globalAlerts.push({
            carga_id: cargaId,
            anio: 2026,
            mes,
            categoria: 'Costos Indirectos',
            tipo_alerta: 'archivo_faltante',
            severidad: 'warning',
            mensaje: `Falta información de Costos Indirectos para ${MESES_ES[mes]} 2026 en Drive.`,
            detalle: { mes },
          });
        }

        const modMesCuentas = new Set((modByMonth.get(mes) || []).map((m) => m.cuenta_aux));
        for (const p of expectedModCuentas) {
          if (!modMesCuentas.has(p.cuenta)) {
            globalAlerts.push({
              carga_id: cargaId,
              anio: 2026,
              mes,
              categoria: 'Mano de Obra Directa',
              tipo_alerta: 'archivo_faltante',
              severidad: 'warning',
              mensaje: `Falta nómina MOD de ${p.nombre} (${p.cuenta}) para ${MESES_ES[mes]} 2026 en Drive.`,
              detalle: { mes, cuenta_aux: p.cuenta },
            });
          }
        }

        const zonasMes = hmZonasByMes.get(mes);
        if (!zonasMes || zonasMes.size === 0) {
          globalAlerts.push({
            carga_id: cargaId,
            anio: 2026,
            mes,
            categoria: 'Horas Máquina',
            tipo_alerta: 'archivo_faltante',
            severidad: 'warning',
            mensaje: `Faltan registros de Horas Máquina para ${MESES_ES[mes]} 2026 en Drive.`,
            detalle: { mes },
          });
        } else {
          for (const z of expectedHmZonas) {
            if (!zonasMes.has(z)) {
              globalAlerts.push({
                carga_id: cargaId,
                anio: 2026,
                mes,
                categoria: 'Horas Máquina',
                tipo_alerta: 'zona_faltante',
                severidad: 'info',
                mensaje: `No aparecen registros de Horas Máquina para la zona ${z} en ${MESES_ES[mes]} 2026.`,
                detalle: { mes, zona: z },
              });
            }
          }
        }
      }

      if (globalAlerts.length > 0) {
        await insertInChunks('sigma_preliminar_alertas', globalAlerts);
        newAlerts.push(...globalAlerts);
      }
    }

    // 5. Finalizar carga
    await supaFetch(`sigma_preliminar_cargas?id=eq.${encodeURIComponent(cargaId)}`, {
      method: 'PATCH',
      headers: { Prefer: 'return=minimal' },
      body: JSON.stringify({
        estado: remainingDrive > 0 ? 'parcial' : 'activa',
        archivos_procesados: processedCount,
        archivos_omitidos: skipped.length,
        filas_cargadas: totalFilasCargadas,
        alertas_count: newAlerts.length,
        finalizado_en: new Date().toISOString(),
      }),
    });

    return {
      ok: true,
      cargaId,
      hasMore: remainingDrive > 0,
      remaining: remainingDrive,
      nextOffset,
      totalArchivos: toProcess.length,
      processed: processedCount,
      skipped: skipped.length,
      filasCargadas: totalFilasCargadas,
      alertsCount: newAlerts.length,
    };
  } catch (err) {
    await supaFetch(`sigma_preliminar_cargas?id=eq.${encodeURIComponent(cargaId)}`, {
      method: 'PATCH',
      headers: { Prefer: 'return=minimal' },
      body: JSON.stringify({
        estado: 'fallida',
        notas: String(err?.message || 'Error inesperado').slice(0, 500),
        finalizado_en: new Date().toISOString(),
      }),
    }).catch(() => {});
    throw err;
  }
}

export async function getPreliminarStatus() {
  if (!getServiceKey()) {
    return {
      ok: false,
      configMissing: true,
      error: 'Falta SUPABASE_SERVICE_ROLE_KEY en Vercel.',
    };
  }
  const [cargas, archivos, alertas] = await Promise.all([
    supaFetch('sigma_preliminar_cargas?order=iniciado_en.desc&limit=5'),
    supaFetch('sigma_preliminar_archivos?order=categoria.asc,nombre.asc'),
    supaFetch('sigma_preliminar_alertas?resuelta=eq.false&order=anio.asc,mes.asc,severidad.desc&limit=100'),
  ]);
  return {
    ok: true,
    ultimaCarga: (cargas || [])[0] || null,
    cargas: cargas || [],
    archivos: archivos || [],
    alertas: alertas || [],
  };
}
