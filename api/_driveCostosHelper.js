import * as XLSXNamespace from 'xlsx';

const XLSX = XLSXNamespace.default || XLSXNamespace;

export const DRIVE_FOLDERS = {
  root: '1EPdboOZHUttDPGL3tDz-t2MLydfDOwtR',
  indirectos: '1gyqJelzanvUTKq4i-cWIz8fWHwv1vdO7',
  horasMaquina: '1W0gloKhzSUVvrllignw8PuFcRduJ2XOD',
  mod: '1CCrPLAcikcdvS-0mwbSJyJQBBdP0HH8l',
};

export const MESES_ES = [
  '',
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
];

export const SUBFOLDER_CUENTA_HINT = {
  pellas: 'TTE-C-0706',
  boca_grande: 'TTE-C-0680',
  'boca grande': 'TTE-C-0680',
  briquetas: 'TTE-C-0668',
  pmh: 'TTE-C-0671',
};

const DRIVE_CACHE_TTL_MS = 5 * 60 * 1000;
const SUPABASE_DRIVE_TTL_MS = 6 * 60 * 60 * 1000; // 6 horas de caché persistente en Supabase
const driveCache = new Map();

const SUPABASE_URL = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || 'https://apwohxxbenrizyuibmst.supabase.co').replace(/\/+$/, '');
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || 'sb_publishable_rYUYypBWwijf6TI_bkjf6g_xAbfvx_k';

function supabaseHeaders(extra = {}) {
  return {
    apikey: SUPABASE_KEY,
    Authorization: `Bearer ${SUPABASE_KEY}`,
    'Content-Type': 'application/json',
    ...extra,
  };
}

async function loadDriveBatchFromSupabase(cat, mode = 'full') {
  try {
    const cols = mode === 'sabana'
      ? 'batch_key,synced_at,master_items,compras_items,stats'
      : mode === 'ui' && cat === 'horas-maquina'
        ? 'batch_key,synced_at,consumos_items,compras_items,stats'
        : 'batch_key,synced_at,master_items,consumos_items,compras_items,stats';

    const url = `${SUPABASE_URL}/rest/v1/costos_sip_live_batches?batch_key=eq.${encodeURIComponent(`drive-${cat}`)}&select=${cols}&limit=1`;
    const res = await fetch(url, {
      headers: supabaseHeaders(),
      signal: AbortSignal.timeout(12000),
    });
    if (!res.ok) return null;
    const rows = await res.json();
    if (!Array.isArray(rows) || rows.length === 0) return null;
    const row = rows[0];
    const syncedAtMs = row.synced_at ? new Date(row.synced_at).getTime() : 0;
    if (!syncedAtMs || (Date.now() - syncedAtMs > SUPABASE_DRIVE_TTL_MS)) {
      return null;
    }

    const stats = row.stats || {};
    const masterItems = Array.isArray(row.master_items) ? row.master_items : [];
    const registrosMod = cat === 'mod' && mode !== 'sabana'
      ? (Array.isArray(row.consumos_items) && row.consumos_items.length > 0
          ? row.consumos_items
          : masterItems.map((r, i) => ({
              id: r.id || `DRV-MOD-${i}`,
              fecha: r.fecha,
              mes: r.mes_num || 10,
              diaSemana: 'Semanal',
              semana: 40,
              cedula: '',
              trabajador: r.apellidos_nombres || 'TRABAJADOR',
              cargo: String(r.descripcion || '').split(' - ')[0] || 'OPERADOR',
              cuentaAuxiliar: r.cuenta_aux || '',
              proyectoCorto: r.datos_descripcion || 'Proyecto Externo',
              horasNormales: Number(r.cantidad || 40),
              horasExtras: 0,
              totalHoras: Number(r.cantidad || 40),
              tarifaHoraUsd: Number(r.cantidad || 0) > 0 ? Number((Number(r.total_usd || 0) / Number(r.cantidad)).toFixed(2)) : 3.0,
              montoNormalUsd: Number(r.total_usd || 0),
              montoExtraUsd: 0,
              totalPagarUsd: Number(r.total_usd || 0),
              sourceFile: r.fuente || 'Google Drive',
            })))
      : undefined;

    return {
      ok: true,
      syncedAt: row.synced_at,
      fromSupabase: true,
      categoria: cat,
      files: Array.isArray(row.compras_items) ? row.compras_items : (stats.files || []),
      sabanaRows: masterItems,
      ...(cat === 'indirectos' ? { rubrosMensuales: Array.isArray(row.consumos_items) ? row.consumos_items : [] } : {}),
      ...(cat === 'horas-maquina' ? { hmEquipos: Array.isArray(row.consumos_items) ? row.consumos_items : [] } : {}),
      ...(cat === 'mod' && registrosMod ? { registrosMod } : {}),
      totalUsd: Number(stats.totalUsd || 0),
    };
  } catch {
    return null;
  }
}

async function saveDriveBatchToSupabase(cat, data) {
  try {
    const uiItems = cat === 'indirectos'
      ? (data.rubrosMensuales || [])
      : cat === 'horas-maquina'
        ? (data.hmEquipos || [])
        : [];

    const payload = {
      batch_key: `drive-${cat}`,
      ano: 2026,
      mes: `drive-${cat}`,
      desde: '2026-01-01',
      hasta: '2026-12-31',
      synced_at: data.syncedAt || new Date().toISOString(),
      synced_by: 'google-drive-sync',
      via_operator: 'Google Drive Costos Master',
      master_items: data.sabanaRows || [],
      consumos_items: uiItems,
      compras_items: data.files || [],
      stats: {
        filesCount: (data.files || []).length,
        sabanaCount: (data.sabanaRows || []).length,
        uiCount: uiItems.length,
        totalUsd: data.totalUsd || 0,
      },
    };

    const res = await fetch(`${SUPABASE_URL}/rest/v1/costos_sip_live_batches?on_conflict=batch_key`, {
      method: 'POST',
      headers: supabaseHeaders({ Prefer: 'resolution=merge-duplicates,return=minimal' }),
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(30000),
    });
    return res.ok;
  } catch {
    return false;
  }
}

function decodeHtmlEntities(str) {
  return String(str || '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

/**
 * Lists entries inside a public Google Drive folder via embeddedfolderview.
 */
export async function listDriveFolder(folderId) {
  const url = `https://drive.google.com/embeddedfolderview?id=${encodeURIComponent(folderId)}`;
  const res = await fetch(url, {
    headers: { 'User-Agent': 'Mozilla/5.0 (compatible; TIMACA-SIGMA/1.0)' },
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) {
    throw new Error(`Drive folder ${folderId} HTTP ${res.status}`);
  }
  const html = await res.text();
  if (html.includes('ServiceLogin')) {
    throw new Error(`La carpeta de Drive (${folderId}) requiere acceso público (Cualquier persona con el enlace - Lector).`);
  }

  const entries = [];
  const re = /id="entry-([^"]+)"[\s\S]*?<a href="([^"]+)"[\s\S]*?flip-entry-title">([^<]+)<\/div>/g;
  let m;
  while ((m = re.exec(html)) !== null) {
    const href = m[2] || '';
    const title = decodeHtmlEntities(m[3]).trim();
    const lowerTitle = title.toLowerCase();
    entries.push({
      id: m[1],
      name: title,
      isFolder: href.includes('/folders/'),
      isSheet: href.includes('/spreadsheets/') && !lowerTitle.endsWith('.xlsx') && !lowerTitle.endsWith('.xls'),
    });
  }
  return entries;
}

/**
 * Recursively collects all spreadsheet/Excel files inside a Drive folder.
 */
export async function collectDriveFiles(folderId, pathPrefix = '', depth = 0) {
  if (depth > 3) return [];
  const entries = await listDriveFolder(folderId);
  const subResults = await Promise.all(entries.map(async (entry) => {
    if (entry.isFolder) {
      return collectDriveFiles(entry.id, `${pathPrefix}${entry.name}/`, depth + 1);
    }
    const lower = entry.name.toLowerCase();
    if (lower.endsWith('.xlsx') || lower.endsWith('.xls') || lower.endsWith('.csv') || entry.isSheet) {
      return [{ ...entry, folderPath: pathPrefix }];
    }
    return [];
  }));
  return subResults.flat();
}

export async function downloadDriveBuffer(file) {
  const url = file.isSheet
    ? `https://docs.google.com/spreadsheets/d/${encodeURIComponent(file.id)}/export?format=xlsx`
    : `https://drive.google.com/uc?export=download&id=${encodeURIComponent(file.id)}`;
  const res = await fetch(url, {
    headers: { 'User-Agent': 'Mozilla/5.0 (compatible; TIMACA-SIGMA/1.0)' },
    signal: AbortSignal.timeout(25000),
  });
  if (!res.ok) {
    throw new Error(`No se pudo descargar ${file.name} (HTTP ${res.status})`);
  }
  const buf = Buffer.from(await res.arrayBuffer());
  const etag = res.headers.get('etag') || '';
  const lastModified = res.headers.get('last-modified') || '';
  return { buf, etag, lastModified, wb: XLSX.read(buf, { type: 'buffer' }) };
}

async function downloadDriveWorkbook(file) {
  const { wb } = await downloadDriveBuffer(file);
  return wb;
}

export function parseExcelDate(val) {
  if (val === null || val === undefined || val === '') return null;
  if (typeof val === 'number' && Number.isFinite(val) && val > 20000 && val < 80000) {
    const d = new Date(Date.UTC(1899, 11, 30) + Math.round(val) * 86400000);
    return {
      iso: d.toISOString().slice(0, 10),
      ano: d.getUTCFullYear(),
      mes_num: d.getUTCMonth() + 1,
    };
  }
  const s = String(val).trim();
  const isoMatch = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) {
    return {
      iso: `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`,
      ano: Number(isoMatch[1]),
      mes_num: Number(isoMatch[2]),
    };
  }
  const dmyMatch = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (dmyMatch) {
    const dd = dmyMatch[1].padStart(2, '0');
    const mm = dmyMatch[2].padStart(2, '0');
    const yyyy = Number(dmyMatch[3]);
    return {
      iso: `${yyyy}-${mm}-${dd}`,
      ano: yyyy,
      mes_num: Number(mm),
    };
  }
  return null;
}

export function toNum(v) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
  if (v === null || v === undefined || v === '') return 0;
  const cleaned = String(v).replace(/[^0-9.,-]/g, '').replace(',', '.');
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : 0;
}

export function inferCuentaFromFolder(folderPath) {
  const lower = String(folderPath || '').toLowerCase();
  for (const [key, cuenta] of Object.entries(SUBFOLDER_CUENTA_HINT)) {
    if (lower.includes(key)) return cuenta;
  }
  return '';
}

function parseIndirectosWorkbook(wb, file) {
  const sabanaRows = [];
  const rubrosMensuales = [];

  // 1) Hoja1 (o primera hoja con Tipo / Cuenta Auxiliar / Total USD)
  for (const sheetName of wb.SheetNames) {
    const rows = XLSX.utils.sheet_to_json(wb.Sheets[sheetName], { defval: '' });
    if (rows.length > 0) {
      const sampleKeys = Object.keys(rows[0]).map((k) => k.toLowerCase().trim());
      if (sampleKeys.some((k) => k.includes('total usd') || k.includes('cuenta auxiliar'))) {
        rows.forEach((r, idx) => {
          const keys = Object.keys(r);
          const getCol = (pred) => {
            const k = keys.find((key) => pred(key.toLowerCase().trim()));
            return k ? r[k] : '';
          };
          const totalUsd = toNum(getCol((k) => k.includes('total') && k.includes('usd')) || getCol((k) => k === 'total'));
          const cuenta = String(getCol((k) => k.includes('cuenta')) || '').trim().toUpperCase();
          if (!totalUsd && !cuenta) return;

          const parsedDate = parseExcelDate(getCol((k) => k.includes('fecha')));
          const fecha = parsedDate?.iso || '2026-10-31';
          const mesNum = parsedDate?.mes_num || 10;
          const ano = parsedDate?.ano >= 2024 ? parsedDate.ano : 2026;
          const desc = String(getCol((k) => k.includes('descrip')) || 'Costos Indirectos').trim();

          sabanaRows.push({
            id: `DRV-IND-${file.id}-${idx}`,
            tipo: 'Costos Indirectos',
            fecha,
            ano,
            mes_num: mesNum,
            nombre_mes: MESES_ES[mesNum] || 'octubre',
            cuenta_aux: cuenta,
            descripcion: desc || 'Costos Indirectos',
            datos_descripcion: desc || 'Costos Indirectos',
            datos_tipo_costo: 'Externo',
            total_usd: Math.round(totalUsd * 100) / 100,
            cantidad: 1,
            fuente: `Drive: ${file.name}`,
          });
        });
        break;
      }
    }
  }

  // 2) Hoja2 (o matriz de rubros mensuales "Costos Indirectos a Prorratear")
  for (const sheetName of wb.SheetNames) {
    const matrix = XLSX.utils.sheet_to_json(wb.Sheets[sheetName], { header: 1, defval: '' });
    const headerIdx = matrix.findIndex((row) =>
      row.some((cell) => String(cell || '').toLowerCase().includes('costos indirectos a prorratear'))
    );
    if (headerIdx !== -1) {
      const hdr = matrix[headerIdx].map((c) => String(c || '').trim().toLowerCase());
      const colRubro = hdr.findIndex((h) => h.includes('costos indirectos'));
      const monthCols = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sept', 'oct', 'nov', 'dic']
        .map((m) => hdr.findIndex((h) => h === m || h.startsWith(m)));

      for (let i = headerIdx + 1; i < matrix.length; i++) {
        const row = matrix[i];
        const rubro = String(row[colRubro] || '').trim();
        if (!rubro || rubro.toLowerCase() === 'total') break;
        const meses = monthCols.map((cIdx) => (cIdx >= 0 ? Math.round(toNum(row[cIdx]) * 100) / 100 : 0));
        const total = meses.reduce((acc, v) => acc + v, 0);
        if (total > 0 || meses.some((v) => v > 0)) {
          rubrosMensuales.push({
            rubro,
            meses,
            total: Math.round(total * 100) / 100,
            sourceFile: file.name,
          });
        }
      }
      break;
    }
  }

  return { sabanaRows, rubrosMensuales };
}

function parseModWorkbook(wb, file) {
  const registrosMod = [];
  const sabanaRows = [];
  const hintCuenta = inferCuentaFromFolder(file.folderPath);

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
    const idxDesde = headers.findIndex((h) => h.includes('desde') || h === 'fecha');
    const idxCedula = headers.findIndex((h) => h.includes('cedula') || h.includes('cédula'));
    const idxNombre = headers.findIndex((h) => h.includes('apellidos') || h.includes('trabajador') || h.includes('nombre'));
    const idxCargo = headers.findIndex((h) => h.includes('cargo') || h.includes('especialidad'));
    const idxCuenta = headers.findIndex((h) => h.includes('cuenta') || h.includes('auxiliar'));
    const idxHoras = headers.findIndex((h) => h.includes('horas trabajadas') || h.includes('total horas') || h === 'horas');
    const idxExtras = headers.findIndex((h) => h.includes('extra'));
    const idxTotal = headers.findIndex((h) => h.includes('total a pagar') || h.includes('total pagar') || h.includes('devengado') || h.includes('total usd'));

    const rowsToProcess = rawRows.slice(headerIdx + 1);
    rowsToProcess.forEach((r, rIdx) => {
      const nom = idxNombre !== -1 ? String(r[idxNombre] || '').trim() : '';
      const totUsd = idxTotal !== -1 ? toNum(r[idxTotal]) : 0;
      if (!nom || totUsd <= 0) return;

      const sem = idxSemana !== -1 ? Number(r[idxSemana]) || 40 : 40;
      const ced = idxCedula !== -1 ? String(r[idxCedula] || '').trim() : `V-${rIdx + 1000}`;
      const car = idxCargo !== -1 ? String(r[idxCargo] || 'OPERADOR').trim() : 'OPERADOR';
      const rawCta = idxCuenta !== -1 ? String(r[idxCuenta] || '').trim().toUpperCase() : '';
      const cta = rawCta || hintCuenta || 'TTE-C-0706';
      const hNorm = idxHoras !== -1 ? toNum(r[idxHoras]) || 40 : 40;
      const hExt = idxExtras !== -1 ? toNum(r[idxExtras]) : 0;
      const parsedDate = parseExcelDate(idxDesde !== -1 ? r[idxDesde] : '');
      const fecha = parsedDate?.iso || '2026-10-01';
      const mes = parsedDate?.mes_num || 10;
      const ano = parsedDate?.ano >= 2024 ? parsedDate.ano : 2026;

      registrosMod.push({
        id: `DRV-MOD-${file.id}-${rIdx}`,
        fecha,
        mes,
        diaSemana: 'Semanal',
        semana: sem,
        cedula: ced,
        trabajador: nom,
        cargo: car,
        cuentaAuxiliar: cta,
        proyectoCorto: file.folderPath ? file.folderPath.replace(/\/$/, '') : 'Proyecto Externo',
        horasNormales: hNorm,
        horasExtras: hExt,
        totalHoras: hNorm + hExt,
        tarifaHoraUsd: hNorm > 0 ? Number((totUsd / hNorm).toFixed(2)) : 3.0,
        montoNormalUsd: totUsd,
        montoExtraUsd: 0,
        totalPagarUsd: Math.round(totUsd * 100) / 100,
        sourceFile: `Drive: ${file.name}`,
      });

      sabanaRows.push({
        id: `DRV-MOD-SAB-${file.id}-${rIdx}`,
        tipo: 'Mano de Obra Directa',
        fecha,
        ano,
        mes_num: mes,
        nombre_mes: MESES_ES[mes] || 'octubre',
        cuenta_aux: cta,
        apellidos_nombres: nom,
        descripcion: `${car} - ${nom}`,
        datos_descripcion: file.folderPath ? file.folderPath.replace(/\/$/, '') : 'Mano de Obra Directa',
        datos_tipo_costo: 'Externo',
        cantidad: hNorm + hExt,
        horas_intervencion: hNorm + hExt,
        total_usd: Math.round(totUsd * 100) / 100,
        fuente: `Drive: ${file.name}`,
      });
    });
  }

  return { registrosMod, sabanaRows };
}

export const HM_TARIFAS_HORA = {
  CA04: 27.90,
  CA09: 36.20,
  CA14: 34.10,
  CH05: 11.02,
  CH08: 100.00,
  CH09: 100.00,
  GR10: 46.73,
  GR13: 78.50,
  'GR20-C': 190.00,
  'GR20-G': 190.21,
  GR20: 190.21,
  'GR21-G': 174.25,
  'GR24-G': 180.77,
  MC09: 44.10,
  MC11: 23.57,
  PA01: 80.00,
  PA02: 45.00,
  RE01: 61.99,
  TH01: 39.56,
};

function parseHorasMaquinaWorkbook(wb, file) {
  const sabanaRows = [];
  const hmEquipos = [];

  // Priorizar hoja BD_Horas_Maq si existe; sino recorrer todas las hojas excepto Resumen/Ref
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
    if (headerIdx === -1) headerIdx = 0;

    const headers = (rawRows[headerIdx] || []).map((h) => String(h || '').trim().toLowerCase());
    const findIdx = (pred) => headers.findIndex(pred);

    const idxFecha = findIdx((h) => h.includes('fecha'));
    const idxCuenta = findIdx((h) => h.includes('cuenta') || h.includes('auxiliar'));
    const idxCodEq = findIdx((h) => h === '# eq.' || h === 'eq.' || h.includes('codigo') || h.includes('código'));
    const idxEquipo = findIdx((h) => h === 'equipo' || (h.includes('equipo') && !h.includes('eq.')));
    const idxHorasOp = findIdx((h) => h.includes('horas de op') || h.includes('horas op') || h === 'horas' || h.includes('horometro'));
    const idxActividad = findIdx((h) => h.includes('actividad') || h.includes('descrip'));
    const idxOperador = findIdx((h) => h.includes('operador'));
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

      const rate = HM_TARIFAS_HORA[codEq] || 45;
      const totalUsd = explicitUsd > 0 ? explicitUsd : horas * rate;
      if (totalUsd <= 0 && horas <= 0) return;

      const parsedDate = parseExcelDate(idxFecha !== -1 ? r[idxFecha] : '');
      const fecha = parsedDate?.iso || '2026-10-31';
      const mesNum = parsedDate?.mes_num || 10;
      const ano = parsedDate?.ano >= 2024 ? parsedDate.ano : 2026;
      const equipoClean = equipoRaw.split(' - ')[0].trim() || codEq || 'Equipo / Maquinaria';
      const actividad = idxActividad !== -1 ? String(r[idxActividad] || '').trim() : '';
      const operador = idxOperador !== -1 ? String(r[idxOperador] || '').trim() : '';

      hmEquipos.push({
        id: `DRV-HM-${file.id}-${idx}`,
        codigoEq: codEq,
        equipo: equipoClean,
        cuenta_aux: cuenta,
        horas: Math.round(horas * 100) / 100,
        total_usd: Math.round(totalUsd * 100) / 100,
        fecha,
        mes_num: mesNum,
        sourceFile: file.name,
      });

      sabanaRows.push({
        id: `DRV-HM-SAB-${file.id}-${idx}`,
        tipo: 'Horas Maquina',
        fecha,
        ano,
        mes_num: mesNum,
        nombre_mes: MESES_ES[mesNum] || 'octubre',
        cuenta_aux: cuenta,
        equipo: equipoClean,
        apellidos_nombres: operador,
        descripcion: actividad ? `${equipoClean} · ${actividad}` : equipoClean,
        datos_descripcion: equipoClean,
        datos_tipo_costo: 'Externo',
        cantidad: Math.round(horas * 100) / 100 || 1,
        horas_intervencion: Math.round(horas * 100) / 100,
        total_usd: Math.round(totalUsd * 100) / 100,
        fuente: `Drive: ${file.name}`,
      });
    });
  }

  return { hmEquipos, sabanaRows };
}

async function mapInBatches(items, batchSize, fn) {
  const results = [];
  for (let i = 0; i < items.length; i += batchSize) {
    const chunk = items.slice(i, i + batchSize);
    const chunkResults = await Promise.all(chunk.map(fn));
    results.push(...chunkResults);
  }
  return results;
}

function aggregateHmEquipos(hmList) {
  const map = new Map();
  for (const hm of hmList) {
    const key = `${hm.equipo}|${hm.cuenta_aux || ''}|${hm.mes_num}`;
    const prev = map.get(key);
    if (!prev) {
      map.set(key, { ...hm });
    } else {
      prev.horas = Math.round((prev.horas + hm.horas) * 100) / 100;
      prev.total_usd = Math.round((prev.total_usd + hm.total_usd) * 100) / 100;
    }
  }
  return Array.from(map.values());
}

async function fetchCategoryData(category) {
  if (category === 'indirectos') {
    const files = await collectDriveFiles(DRIVE_FOLDERS.indirectos);
    const parsedList = await mapInBatches(files, 8, async (file) => {
      const wb = await downloadDriveWorkbook(file);
      return parseIndirectosWorkbook(wb, file);
    });
    const sabanaRows = parsedList.flatMap((p) => p.sabanaRows);
    const rubrosMensuales = parsedList.flatMap((p) => p.rubrosMensuales);
    return {
      files: files.map((f) => ({ id: f.id, name: f.name, folderPath: f.folderPath })),
      sabanaRows,
      rubrosMensuales,
      totalUsd: Math.round(sabanaRows.reduce((s, r) => s + Number(r.total_usd || 0), 0) * 100) / 100,
    };
  }

  if (category === 'mod') {
    const files = await collectDriveFiles(DRIVE_FOLDERS.mod);
    const parsedList = await mapInBatches(files, 12, async (file) => {
      const wb = await downloadDriveWorkbook(file);
      return parseModWorkbook(wb, file);
    });
    const registrosMod = parsedList.flatMap((p) => p.registrosMod);
    const sabanaRows = parsedList.flatMap((p) => p.sabanaRows);
    return {
      files: files.map((f) => ({ id: f.id, name: f.name, folderPath: f.folderPath })),
      registrosMod,
      sabanaRows,
      totalUsd: Math.round(sabanaRows.reduce((s, r) => s + Number(r.total_usd || 0), 0) * 100) / 100,
    };
  }

  if (category === 'horas-maquina') {
    const files = await collectDriveFiles(DRIVE_FOLDERS.horasMaquina);
    const parsedList = await mapInBatches(files, 12, async (file) => {
      const wb = await downloadDriveWorkbook(file);
      return parseHorasMaquinaWorkbook(wb, file);
    });
    const hmEquipos = aggregateHmEquipos(parsedList.flatMap((p) => p.hmEquipos));
    const sabanaRows = parsedList.flatMap((p) => p.sabanaRows);
    return {
      files: files.map((f) => ({ id: f.id, name: f.name, folderPath: f.folderPath })),
      hmEquipos,
      sabanaRows,
      totalUsd: Math.round(sabanaRows.reduce((s, r) => s + Number(r.total_usd || 0), 0) * 100) / 100,
    };
  }

  throw new Error(`Categoría Drive desconocida: ${category}`);
}

/**
 * Fetches cached or fresh Drive data for 'all', 'indirectos', 'mod', or 'horas-maquina'.
 */
export async function getDriveCostos(categoria = 'all', forceRefresh = false, mode = 'full', mesFilter = '') {
  const cat = String(categoria || 'all').toLowerCase();
  const cached = !forceRefresh ? driveCache.get(cat) : null;
  let data;

  if (cached && (Date.now() - cached.ts <= DRIVE_CACHE_TTL_MS)) {
    data = cached.data;
  } else if (!forceRefresh && cat !== 'all') {
    const supaData = await loadDriveBatchFromSupabase(cat, mode);
    if (supaData) {
      data = supaData;
      if (mode === 'full') {
        driveCache.set(cat, { data, ts: Date.now() });
      }
    }
  }

  if (!data) {
    if (cat === 'all') {
      const [indirectos, mod, horasMaquina] = await Promise.all([
        getDriveCostos('indirectos', forceRefresh, 'full'),
        getDriveCostos('mod', forceRefresh, 'full'),
        getDriveCostos('horas-maquina', forceRefresh, 'full'),
      ]);
      data = {
        ok: true,
        syncedAt: new Date().toISOString(),
        indirectos,
        mod,
        horasMaquina,
        sabanaRows: [
          ...indirectos.sabanaRows,
          ...mod.sabanaRows,
          ...horasMaquina.sabanaRows,
        ],
      };
    } else {
      const single = await fetchCategoryData(cat);
      data = {
        ok: true,
        syncedAt: new Date().toISOString(),
        categoria: cat,
        ...single,
      };
      // Guardar en Supabase para que el resto del equipo cargue al instante (<400ms)
      await saveDriveBatchToSupabase(cat, data);
    }
    driveCache.set(cat, { data, ts: Date.now() });
  }

  const mesList = String(mesFilter || '')
    .split(',')
    .map((m) => m.trim().toLowerCase())
    .filter((m) => m && m !== 'todos');

  if (mode === 'sabana') {
    const rawRows = data.sabanaRows || [];
    const filteredRows = mesList.length > 0
      ? rawRows.filter((r) => mesList.includes(String(r.nombre_mes || '').toLowerCase()))
      : rawRows;
    return {
      ok: true,
      syncedAt: data.syncedAt,
      categoria: cat,
      files: data.files || [],
      sabanaRows: filteredRows,
      totalUsd: Math.round(filteredRows.reduce((s, r) => s + Number(r.total_usd || 0), 0) * 100) / 100,
    };
  }

  if (mode === 'ui') {
    return {
      ok: true,
      syncedAt: data.syncedAt,
      categoria: cat,
      files: data.files || [],
      ...(data.rubrosMensuales ? { rubrosMensuales: data.rubrosMensuales } : {}),
      ...(data.hmEquipos ? { hmEquipos: data.hmEquipos } : {}),
      ...(data.registrosMod ? { registrosMod: data.registrosMod } : {}),
      ...(cat === 'indirectos' ? { sabanaRows: data.sabanaRows || [] } : {}),
      totalUsd: data.totalUsd || 0,
    };
  }

  return data;
}
