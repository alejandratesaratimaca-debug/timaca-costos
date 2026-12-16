// Helper compartido para sincronización en vivo con SIP vía Túnel Cloudflare + persistencia en Supabase.
// Usado exclusivamente en Vercel Serverless (nunca empaquetado en el cliente).

const SPANISH_MONTHS = {
  1: 'enero', 2: 'febrero', 3: 'marzo', 4: 'abril',
  5: 'mayo', 6: 'junio', 7: 'julio', 8: 'agosto',
  9: 'septiembre', 10: 'octubre', 11: 'noviembre', 12: 'diciembre'
};

const MONTH_NAME_TO_NUM = Object.fromEntries(
  Object.entries(SPANISH_MONTHS).map(([num, name]) => [name, Number(num)])
);

const INFRA_ACCOUNTS = new Set([
  'EE-G-C-016', 'EE-H-C-015', 'TT-A-C-207', 'TT-A-C-208',
  'TT-G-C-032', 'TT-H-C-031', 'SS-G-C-025', 'SS-H-C-024',
  'TT-G-C-034', 'TT-H-C-033', 'TT-I-C-033'
]);

const CUENTAS_OFICIALES = {
  'TTI-C-0113': 'Construcción Nuevos Galpones ECO',
  'TTI-C-0095': 'Obra civil Edificio Administrativo',
  'TTI-C-0097': 'Desarrollo de centro de visualización de información (Galpón 11)',
  'TTI-C-0098': 'Adquisición, instalación y puesta en marcha de gruas puente',
  'TTI-C-0099': 'Adquisición, instalación y puesta en marcha de pantografos',
  'TTI-C-0100': 'Adquisicion de proyectadoras y mezcladoras de refractario',
  'TTI-C-0101': 'Adquisición de maquinas vulcanizadoras en caliente',
  'TTI-C-0102': 'Renovación garita de acceso Timaca',
  'TTI-C-0103': 'Fabricación de banco de pruebas de válvulas de derivación',
  'TTI-C-0104': 'Reacondicionamiento Grúas Torres Liebherr (Pellas 2)',
  'TTI-C-0105': 'Adecuación patio externo Timaca',
  'TTI-C-0106': 'Adecuación área de lavado equipos móviles',
  'TTI-C-0107': 'Fabricación de zona de resguardo de equipos móviles (Patio almacén central)',
  'TTI-C-0108': 'Adecuación de banco de pruebas de motores eléctricos 440v',
  'TTI-C-0109': 'Adquisición de máquinas balanceadoras',
  'TTI-C-0111': 'Montaje y puesta en marcha de 2 bancos de prueba para motores, bombas y reductores.',
  'TSI-T-0108': 'Construcción Galpones TIMACA Cant. 04',
  'MOVILIZACIONES': 'MOVILIZACIONES DE CHOFERES',
  'EQUIPOS EXTERNOS': 'Mantto Equipos Externos'
};

const ACCOUNT_ALIASES = {
  'TSI-T-0103': ['TT-A-C-505', 'Departamento de Fabricación', 'Admon'],
  'EE-A-C-507': ['EE-A-C-510', 'Sección Mantenimiento Mecánico', 'Admon'],
  'EE-A-C-511': ['EE-A-C-510', 'Sección Mantenimiento Mecánico', 'Admon']
};

const MATERIAL_PREFIXES = ['RP', 'MA', 'CO', 'AC', 'HE', 'SI', 'EQ', 'TL'];
const SERVICIO_KEYWORDS = [
  'SERVICIO', 'ALQUILER', 'TRANSPORTE', 'FLETE',
  'IMPORTACION', 'HONORARIOS', 'MANTENIMIENTO', 'REPARACION'
];
const CANCELLED_STATUSES = new Set(['ANULADO', 'ANULADA', 'RECHAZADA']);
const APPROVED_OC_STATUSES = new Set([
  'APROBADO', 'APROBADA', 'CONFORMADA', 'RECEPCIONADA',
  'RECEPCION PARCIAL', 'FINALIZADO', 'FINALIZADA'
]);

const SUPABASE_URL = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || 'https://apwohxxbenrizyuibmst.supabase.co').replace(/\/+$/, '');
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || 'sb_publishable_rYUYypBWwijf6TI_bkjf6g_xAbfvx_k';
const SIP_USER = process.env.SIP_USER || '';
const SIP_PASSWORD = process.env.SIP_PASS || process.env.SIP_PASSWORD || '';

function supabaseHeaders(extra = {}) {
  return {
    apikey: SUPABASE_KEY,
    Authorization: `Bearer ${SUPABASE_KEY}`,
    'Content-Type': 'application/json',
    ...extra
  };
}

function toNumber(val) {
  if (val === null || val === undefined || val === '') return 0;
  if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
  let s = String(val).trim();
  if (!s) return 0;
  if (s.includes(',') && s.includes('.')) {
    s = s.replace(/\./g, '').replace(',', '.');
  } else if (s.includes(',')) {
    s = s.replace(',', '.');
  }
  const n = Number(s);
  return Number.isFinite(n) ? n : 0;
}

function round2(n) {
  return Math.round((Number(n) || 0) * 100) / 100;
}

function round4(n) {
  return Math.round((Number(n) || 0) * 10000) / 10000;
}

function isoWeekNumber(isoDate) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate || '');
  if (!m) return 1;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return Math.ceil((((d - yearStart) / 86400000) + 1) / 7);
}

function parseSipDate(raw, defaultToday = false) {
  const s = String(raw || '').trim();
  if (!s) {
    if (!defaultToday) return { iso: '', ano: 2026, mes: '', semana: 0 };
    const now = new Date();
    const y = now.getUTCFullYear();
    const m = now.getUTCMonth() + 1;
    const d = now.getUTCDate();
    const iso = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    return { iso, ano: y, mes: SPANISH_MONTHS[m] || 'diciembre', semana: isoWeekNumber(iso) };
  }
  let y, m, d;
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  const latMatch = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(s);
  if (isoMatch) {
    y = Number(isoMatch[1]);
    m = Number(isoMatch[2]);
    d = Number(isoMatch[3]);
  } else if (latMatch) {
    d = Number(latMatch[1]);
    m = Number(latMatch[2]);
    y = Number(latMatch[3]);
  } else {
    return defaultToday ? parseSipDate('', true) : { iso: '', ano: 2026, mes: '', semana: 0 };
  }
  const iso = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  return {
    iso,
    ano: y,
    mes: SPANISH_MONTHS[m] || 'diciembre',
    semana: isoWeekNumber(iso)
  };
}

function normalizeDateInput(val, fallbackIso) {
  const s = String(val || '').trim();
  if (!s) return fallbackIso;
  const p = parseSipDate(s, false);
  return p.iso || fallbackIso;
}

function inferTipoCosto(cuenta, desc = '') {
  if (!cuenta) return 'Otros-Otros';
  const c = cuenta.trim().toUpperCase();
  if (INFRA_ACCOUNTS.has(c)) return 'Mantto Infraestructura (OPEX)';
  if (
    c.startsWith('EEI') || c.startsWith('TT-F') || c.startsWith('EEA') ||
    c.startsWith('EEM') || c.startsWith('EEE-C') || c.startsWith('TF-I-C-G') ||
    ['-GR', '-GP', '-ML', '-CA', '-BS', '-CH', '-RM', '-MC', '-VH', '-PA',
     '-TR', '-MN', '-RE', '-EX', '-CO', '-MS', '-MB', '-GE', '-HL', '-TL', '-PC']
      .some((tok) => c.includes(tok))
  ) {
    return 'Mantto Flota (OPEX)';
  }
  if (['EE-G', 'EE-H', 'TT-G', 'TT-H', 'SS-G', 'SS-H', 'TT-I', 'TF-I'].some((p) => c.startsWith(p))) {
    return 'Mantto Infraestructura (OPEX)';
  }
  if (['TT-S', 'AE-S', 'EE-S'].some((p) => c.startsWith(p)) || c.includes('SOCIO')) {
    return 'Socio';
  }
  if (['TT-A', 'AE-A', 'EE-A', 'SS-A'].some((p) => c.startsWith(p)) || c.includes('ADMON') || c.includes('ADMIN')) {
    return 'Admon';
  }
  if (['TTI', 'ESI', 'TSI', 'STI'].some((p) => c.startsWith(p))) return 'Interno';
  if (['TTE', 'EEE', 'ESE', 'ETE', 'EES'].some((p) => c.startsWith(p))) return 'Externo';
  const d = String(desc || '').toUpperCase();
  if (d.includes('GALPON') || d.includes('INFRAESTRUCTURA')) return 'Mantto Infraestructura (OPEX)';
  return 'Interno';
}

function inferTipoEquipo(cuenta) {
  if (!cuenta) return '';
  const c = cuenta.trim().toUpperCase();
  if (c.includes('-GP') || c.includes('PUENTE')) return 'Gruas Puente';
  if (c.includes('TL0') || c.includes('TL-0') || c.includes('RADIAL')) return 'Taladro Radial';
  if (c.includes('BANDERA') || (c >= 'SS-H-C-016' && c <= 'SS-H-C-019')) return 'Gruas Bandera';
  if (c.includes('PC0') || c.includes('PANTOGRAFO') || c.includes('TT-F-PC')) return 'Pantógrafos';
  if (['-GR', 'LIEBHERR', 'GROVE', 'DEMAG'].some((x) => c.includes(x))) return 'Gruas';
  if (c.includes('-BS') || c.includes('BUS')) return 'Autobuses';
  if (c.includes('-CA') || c.includes('CARGO')) return 'Camiones';
  if (c.includes('-CH') || c.includes('CHUTO')) return 'Chutos';
  if (c.includes('-VH') || c.includes('MAZDA')) return 'Vehiculos livianos';
  if (['-MN', '-RE', '-TR', '-EX', '-PA', 'CASE', 'CAT'].some((x) => c.includes(x))) return 'Equipos especiales';
  if (c.includes('-RM') || c.includes('REMOLQUE')) return 'Semirremolques';
  return '';
}

function isServicioItem(codigoUp, catUp, descUp) {
  if (catUp.includes('SERVICIO') || codigoUp.startsWith('SE')) return true;
  if (MATERIAL_PREFIXES.some((p) => codigoUp.startsWith(p))) return false;
  return SERVICIO_KEYWORDS.some((kw) => descUp.includes(kw));
}

function extractSolicitante(item) {
  const creada = String(item.creadaPor || '').trim();
  const mot = String(item.motivo || '').trim();
  if (mot) {
    const m = /solicit(?:ad[oa]|ante)\s*(?:por)?[:\s]+([^\n\r,–-]+)/i.exec(mot);
    if (m && m[1] && m[1].trim()) return m[1].trim();
  }
  return creada || String(item.comprador || '').trim() || String(item.proveedor || '').trim();
}

export async function getActiveTunnel() {
  try {
    const url = `${SUPABASE_URL}/rest/v1/costos_sip_tunnel?select=*&is_active=eq.true&order=last_heartbeat.desc&limit=5`;
    const resp = await fetch(url, { headers: supabaseHeaders(), signal: AbortSignal.timeout(4500) });
    if (!resp.ok) {
      const txt = await resp.text();
      if (resp.status === 404 || txt.includes('PGRST205') || txt.includes('does not exist')) {
        return { online: false, tableMissing: true };
      }
      return { online: false, error: `Supabase HTTP ${resp.status}` };
    }
    const rows = await resp.json();
    const nowMs = Date.now();
    const fresh = (Array.isArray(rows) ? rows : []).filter((r) => {
      const hb = Date.parse(r.last_heartbeat || '');
      return r.tunnel_url && Number.isFinite(hb) && (nowMs - hb) <= 135000;
    });

    if (fresh.length === 0) {
      return { online: false, lastSeen: rows?.[0]?.last_heartbeat || null };
    }
    const primary = fresh[0];
    return {
      online: true,
      slotId: primary.id,
      tunnelUrl: String(primary.tunnel_url).replace(/\/+$/, ''),
      operatorName: primary.operator_name || primary.machine_name || 'Operador SIP',
      machineName: primary.machine_name || '',
      sipOrigin: primary.sip_origin || '',
      lastHeartbeat: primary.last_heartbeat,
      candidates: fresh
    };
  } catch (err) {
    return { online: false, error: err.message };
  }
}

export async function getLiveBatches({ ano = 2026, metadataOnly = false, columns = null } = {}) {
  try {
    const cols = columns
      ? columns
      : metadataOnly
        ? 'batch_key,ano,mes,desde,hasta,synced_at,synced_by,via_operator,stats'
        : '*';
    const filterAno = ano && ano !== 'todos' ? `&ano=eq.${Number(ano)}` : '';
    const url = `${SUPABASE_URL}/rest/v1/costos_sip_live_batches?select=${cols}${filterAno}&order=synced_at.desc`;
    const resp = await fetch(url, { headers: supabaseHeaders(), signal: AbortSignal.timeout(8000) });
    if (!resp.ok) return [];
    const rows = await resp.json();
    return Array.isArray(rows) ? rows : [];
  } catch {
    return [];
  }
}

function extractCookies(resp) {
  if (typeof resp.headers.getSetCookie === 'function') {
    const arr = resp.headers.getSetCookie();
    if (arr && arr.length) return arr.map((c) => c.split(';')[0]).join('; ');
  }
  const raw = resp.headers.get('set-cookie');
  if (!raw) return '';
  return raw
    .split(/,(?=\s*[a-zA-Z0-9_.-]+=)/)
    .map((c) => c.split(';')[0].trim())
    .filter(Boolean)
    .join('; ');
}

async function fetchWithRetry(url, init, attempts = 3) {
  let lastErr = null;
  for (let i = 0; i < attempts; i++) {
    try {
      const resp = await fetch(url, init);
      if ((resp.status === 502 || resp.status === 530) && i < attempts - 1) {
        await new Promise((r) => setTimeout(r, 1500));
        continue;
      }
      return resp;
    } catch (err) {
      lastErr = err;
      if (i < attempts - 1) {
        await new Promise((r) => setTimeout(r, 1500));
        continue;
      }
      const code = err?.cause?.code || err?.code || '';
      throw new Error(`${err?.message || 'fetch failed'}${code ? ` (${code})` : ''}`);
    }
  }
  throw lastErr || new Error('Error de red consultando túnel SIP');
}

export async function syncLiveFromSip({
  inicio,
  hasta,
  mesKey,
  ano = 2026,
  proyectosMeta = [],
  requestedBy = 'Vercel En Vivo',
  append = false,
  parte = null,
  directOrigin = ''
}) {
  const sipUser = String(process.env.SIP_USER || '').trim();
  const sipPass = String(process.env.SIP_PASS || '').replace(/^[\s\u00a0]+|[\s\u00a0]+$/g, '');
  if (!sipUser || !sipPass) {
    return {
      success: false,
      configMissing: true,
      error: 'Faltan variables SIP_USER / SIP_PASS en la configuración de Vercel.'
    };
  }

  const explicitOrigin = String(directOrigin || process.env.SIP_DIRECT_URL || '').trim().replace(/\/+$/, '');
  const tunnel = explicitOrigin
    ? {
        online: true,
        tunnelUrl: explicitOrigin,
        operatorName: requestedBy || 'SIP Directo',
        sipOrigin: explicitOrigin,
        candidates: [{ tunnel_url: explicitOrigin, operator_name: requestedBy || 'SIP Directo', sip_origin: explicitOrigin }]
      }
    : await getActiveTunnel();
  if (!tunnel.online) {
    return {
      success: false,
      tunnelOffline: true,
      tableMissing: Boolean(tunnel.tableMissing),
      error: tunnel.tableMissing
        ? 'Falta ejecutar el SQL de costos_sip_tunnel en Supabase.'
        : 'El conector de Jessica/Alejandra no está encendido en este momento.'
    };
  }

  const nowParsed = parseSipDate('', true);
  // Si no llega el nombre del mes (el botón de la Sábana solo envía las fechas), se toma del
  // mes de la fecha "inicio". Antes se asumía el mes actual y todo se guardaba como diciembre.
  const inicioParsed = inicio ? parseSipDate(String(inicio), false) : null;
  const mesDesdeInicio = inicioParsed && inicioParsed.iso ? inicioParsed.mes : '';
  const anoDesdeInicio = inicioParsed && inicioParsed.iso ? inicioParsed.ano : null;
  if (!mesKey && anoDesdeInicio) ano = anoDesdeInicio;
  const targetMes = (mesKey || mesDesdeInicio || nowParsed.mes || 'diciembre').toLowerCase();
  const targetNum = MONTH_NAME_TO_NUM[targetMes] || (nowParsed.ano === Number(ano) ? 12 : 12);
  const defaultDesde = `${ano}-${String(targetNum).padStart(2, '0')}-01`;
  const lastDayOfMonth = new Date(Date.UTC(Number(ano), targetNum, 0)).getUTCDate();
  const defaultHasta = `${ano}-${String(targetNum).padStart(2, '0')}-${String(lastDayOfMonth).padStart(2, '0')}`;

  const desdeIso = normalizeDateInput(inicio, defaultDesde);
  const hastaIso = normalizeDateInput(hasta, defaultHasta);

  // 1. Login en SIP a través del túnel activo (con failover automático entre candidatos activos)
  const tunnelCandidates = (Array.isArray(tunnel.candidates) && tunnel.candidates.length > 0)
    ? tunnel.candidates.map((c) => ({
        tunnelUrl: String(c.tunnel_url || '').replace(/\/+$/, ''),
        operatorName: c.operator_name || c.machine_name || tunnel.operatorName,
        sipOrigin: c.sip_origin || tunnel.sipOrigin
      })).filter((c) => Boolean(c.tunnelUrl))
    : [{ tunnelUrl: tunnel.tunnelUrl, operatorName: tunnel.operatorName, sipOrigin: tunnel.sipOrigin }];

  let activeCandidate = tunnelCandidates[0];
  let loginResp = null;
  let lastLoginErr = null;

  for (const candidate of tunnelCandidates) {
    try {
      const resp = await fetchWithRetry(`${candidate.tunnelUrl}/api/acceso/entrar`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ login: sipUser, clave: sipPass }),
        signal: AbortSignal.timeout(12000)
      }, 2);
      if (resp.ok || (resp.status !== 502 && resp.status !== 530)) {
        loginResp = resp;
        activeCandidate = candidate;
        break;
      }
      lastLoginErr = `HTTP ${resp.status}`;
    } catch (netErr) {
      lastLoginErr = netErr.message;
    }
  }

  if (!loginResp) {
    return {
      success: false,
      tunnelOffline: true,
      error: `No se pudo alcanzar ningún túnel SIP activo (${activeCandidate?.tunnelUrl || tunnel.tunnelUrl}): ${lastLoginErr || 'sin respuesta'}`
    };
  }

  const loginText = await loginResp.text();
  if (!loginResp.ok) {
    return {
      success: false,
      tunnelOffline: loginResp.status === 502 || loginResp.status === 530,
      error: `Error autenticando en SIP vía túnel (HTTP ${loginResp.status}) con el usuario "${sipUser}": ${loginText.slice(0, 120)}`
    };
  }

  let loginJson = {};
  try { loginJson = JSON.parse(loginText); } catch {}
  if (!loginJson.ok) {
    return {
      success: false,
      error: `SIP rechazó el acceso: ${loginJson.mensaje || 'Credenciales inválidas'}`
    };
  }

  const cookieHeader = extractCookies(loginResp);
  const sipHeaders = {
    Accept: 'application/json',
    ...(cookieHeader ? { Cookie: cookieHeader } : {})
  };

  // 2. Consultar en paralelo Salidas, Compras y Cuentas Auxiliares (rápido: ~1.5s - 3s total)
  const salidasUrl = `${activeCandidate.tunnelUrl}/api/movimientos/salidas?desde=${encodeURIComponent(desdeIso)}&hasta=${encodeURIComponent(hastaIso)}&almacen=%25`;
  const comprasUrl = `${activeCandidate.tunnelUrl}/api/solicitud-compras?desde=${encodeURIComponent(desdeIso)}&hasta=${encodeURIComponent(hastaIso)}&almacen=%25`;
  const cuentasUrl = `${activeCandidate.tunnelUrl}/api/definiciones/cuentas-auxiliares`;

  const [salRes, compRes, ctaRes] = await Promise.all([
    // Meses grandes por túnel tardan más de 25 s. La señal de corte es una sola para todos los intentos,
    // así que un reintento no sirve: un solo intento con 45 s (la función tiene 60 s en Vercel).
    fetchWithRetry(salidasUrl, { headers: sipHeaders, signal: AbortSignal.timeout(45000) }, 1),
    fetchWithRetry(comprasUrl, { headers: sipHeaders, signal: AbortSignal.timeout(45000) }, 1),
    fetchWithRetry(cuentasUrl, { headers: sipHeaders, signal: AbortSignal.timeout(15000) }, 1).catch(() => null)
  ]);

  if (!salRes.ok || !compRes.ok) {
    return {
      success: false,
      error: `Error consultando endpoints SIP (Salidas ${salRes.status}, Compras ${compRes.status})`
    };
  }

  const [salRaw, compRaw, ctaRaw] = await Promise.all([
    salRes.json(),
    compRes.json(),
    ctaRes && ctaRes.ok ? ctaRes.json().catch(() => []) : Promise.resolve([])
  ]);

  const salidasList = Array.isArray(salRaw) ? salRaw : (salRaw.datos || salRaw.items || salRaw.data || []);
  const comprasList = Array.isArray(compRaw) ? compRaw : (compRaw.datos || compRaw.items || compRaw.data || []);
  const cuentasList = Array.isArray(ctaRaw) ? ctaRaw : (ctaRaw.datos || []);

  // Construir diccionarios enriquecidos desde proyectos.json + cuentas-auxiliares SIP
  const metaDesc = new Map(Object.entries(CUENTAS_OFICIALES));
  const metaTipoCosto = new Map();
  const metaTipoEquipo = new Map();

  for (const p of (Array.isArray(proyectosMeta) ? proyectosMeta : [])) {
    const code = String(p.codigo || p.cuenta_aux || '').trim().toUpperCase();
    if (!code) continue;
    if (p.nombre && !metaDesc.has(code)) metaDesc.set(code, String(p.nombre).trim());
    if (p.tipoCosto && !['Por clasificar', 'Operativo', 'Directo'].includes(p.tipoCosto)) {
      metaTipoCosto.set(code, p.tipoCosto);
    }
    if (p.tipoEquipo) metaTipoEquipo.set(code, p.tipoEquipo);
  }

  const normalizedCuentasSip = [];
  for (const c of cuentasList) {
    const claves = c.claves || [];
    const valores = c.valores || [];
    if (claves.length >= 2 && valores.length >= 3) {
      const code = String(claves[1] || '').trim().toUpperCase();
      const clasifCode = String(valores[0] || '').trim().toUpperCase();
      const nombre = String(valores[2] || '').trim();
      const estatus = String(valores[3] || 'A').trim().toUpperCase();
      const nombreCorto = String(valores[4] || '').trim();
      const bestName = nombreCorto || nombre;
      if (code && bestName && !metaDesc.has(code)) metaDesc.set(code, bestName);
      if (code) {
        normalizedCuentasSip.push({
          empresa: Number(claves[0] || 1),
          cuenta_aux: code,
          clasif_code: clasifCode,
          clasificacion: CLASIF_LABELS[clasifCode] || 'Otros',
          cuenta_contable: String(valores[1] || '').trim(),
          nombre,
          estatus,
          nombre_corto: nombreCorto,
          updated_at: new Date().toISOString().slice(0, 19).replace('T', ' ')
        });
      }
    }
  }

  const consumosItems = [];
  const comprasItems = [];
  const masterItems = [];
  let servMasterCount = 0;

  // 3. Transformar Salidas -> Consumos + Master (Materiales Directos)
  salidasList.forEach((item, idx) => {
    const estatus = String(item.estatus || '').trim().toUpperCase();
    if (estatus === 'ANULADO') return;

    const rawCuenta = String(item.cuentaAuxiliar || '').trim().toUpperCase();
    const alias = ACCOUNT_ALIASES[rawCuenta];
    const cuenta = alias ? alias[0] : rawCuenta;
    const descProy = (alias ? alias[1] : '') || metaDesc.get(cuenta) || String(item.descripcionCuenta || '').trim() || (cuenta ? `Proyecto ${cuenta}` : '');
    const tipoCosto = (alias ? alias[2] : '') || metaTipoCosto.get(cuenta) || inferTipoCosto(cuenta, descProy);
    const tipoEquipo = metaTipoEquipo.get(cuenta) || inferTipoEquipo(cuenta);
    const ajuste = alias ? `CORREGIDO (SIP: ${rawCuenta})` : '';

    const alm = String(item.almacen || '').trim().toUpperCase();
    const numero = String(item.numero || '').trim().toUpperCase();
    const pedido = String(item.pedido || '').trim().toUpperCase();
    const ceco = String(item.centroCosto || '').trim().toUpperCase();
    const codigo = String(item.material || '').trim().toUpperCase();
    const desc = String(item.descripcion || '').trim();
    const cant = toNumber(item.cantidad);
    const unidad = String(item.cuentaGasto || '').trim() || 'UND';
    const solicitante = String(item.solicitante || '').trim();
    const motivo = String(item.motivo || '').trim();
    const precioUsd = toNumber(item.costoDolar);
    const totalUsd = round2(cant * precioUsd);
    const f = parseSipDate(item.fecha, true);
    const cat = 'Materiales Directos';
    const syntheticId = 900000000 + idx;

    consumosItems.push({
      id: syntheticId,
      almacen: alm,
      numero,
      pedido,
      fecha: f.iso,
      nombre_mes: f.mes,
      codigo,
      descripcion: desc,
      cantidad: cant,
      unidad,
      cuentaAuxiliar: cuenta,
      solicitante,
      motivo,
      categoria: cat,
      costoUnitario: round4(precioUsd),
      totalUSD: totalUsd,
      esReclasificado: Boolean(ajuste)
    });

    masterItems.push({
      id: syntheticId,
      tipo: 'Materiales Directos',
      almacen: alm,
      fecha: f.iso,
      numero,
      pedido,
      cuenta_aux: cuenta,
      ceco,
      codigo,
      descripcion: desc,
      cantidad: cant,
      unidad,
      solicitante,
      motivo,
      ajuste,
      categoria: cat,
      precio_final: round4(precioUsd),
      total_usd: totalUsd,
      precio_dolar: round4(precioUsd),
      semana: f.semana,
      fecha_hasta: null,
      apellidos_nombres: null,
      cargo: null,
      supervisor: null,
      area_ubicacion: null,
      tarifa: null,
      actividad: null,
      tiempo_total: null,
      equipo: null,
      posesion: null,
      tipo_equipo: null,
      linea_prod_desc: null,
      agrupador_linea: null,
      linea_produccion: null,
      datos_descripcion: descProy,
      datos_tipo_costo: tipoCosto,
      datos_tipo_equipo: tipoEquipo,
      datos_codigo_sysman: null,
      datos_zona: null,
      ano: f.ano,
      nombre_mes: f.mes,
      sc: '',
      oc: '',
      recepcion: '',
      estatus_sip: estatus || 'FINALIZADO'
    });
  });

  // Heredar cuenta por SC en compras si una línea viene vacía
  const scCuentaMap = new Map();
  for (const it of comprasList) {
    const sc = String(it.solicitud || '').trim().toUpperCase();
    const rawCta = String(it.cuenta || '').trim().toUpperCase();
    if (sc && rawCta && !scCuentaMap.has(sc)) scCuentaMap.set(sc, rawCta);
  }

  // 4. Transformar Compras -> Solicitud contra Compras + Master (Servicios recepcionados)
  comprasList.forEach((item, idx) => {
    const alm = String(item.almacen || '').trim().toUpperCase();
    const sc = String(item.solicitud || '').trim().toUpperCase();
    const oc = String(item.ordenCompra || '').trim().toUpperCase();
    const codigo = String(item.material || '').trim().toUpperCase();
    const desc = String(item.descripcion || '').trim();
    const motivo = String(item.motivo || '').trim();
    let rawCuenta = String(item.cuenta || '').trim().toUpperCase();
    if (!rawCuenta && sc && scCuentaMap.has(sc)) rawCuenta = scCuentaMap.get(sc);

    const alias = ACCOUNT_ALIASES[rawCuenta];
    const cuenta = alias ? alias[0] : rawCuenta;
    const descProy = (alias ? alias[1] : '') || metaDesc.get(cuenta) || String(item.descripcionCuenta || '').trim() || (cuenta ? `Proyecto ${cuenta}` : '');
    const tipoCosto = (alias ? alias[2] : '') || metaTipoCosto.get(cuenta) || inferTipoCosto(cuenta, descProy);
    const tipoEquipo = metaTipoEquipo.get(cuenta) || inferTipoEquipo(cuenta);
    const ajuste = alias ? `CORREGIDO (SIP: ${rawCuenta})` : '';

    const estSc = String(item.estatus || '').trim().toUpperCase();
    let estOc = String(item.estatusOC || '').trim().toUpperCase();
    if (!estOc && oc && estSc === 'APROBADO') estOc = 'APROBADO';
    let recepcion = String(item.recepcion || '').trim().toUpperCase();
    if (['-', 'NULL', 'NONE'].includes(recepcion)) recepcion = '';

    const catSip = String(item.categoria || '').trim().toUpperCase();
    const isServ = isServicioItem(codigo, catSip, desc.toUpperCase());
    const tipoCompra = isServ ? 'Servicios' : 'Compras / Materiales';
    const catVal = catSip || (isServ ? 'SERVICIOS' : 'OTROS MATERIALES DIRECTOS');

    const cantSc = toNumber(item.cantidad);
    const cantOc = toNumber(item.cantidadOC);
    const cantRec = toNumber(item.cantidadRecibida);
    const cantEff = cantOc > 0 ? cantOc : cantSc;

    const totalRaw = toNumber(item.totalDolar);
    let precioUsd = toNumber(item.precioDolar);
    if (precioUsd === 0 && totalRaw > 0 && cantEff > 0) precioUsd = round4(totalRaw / cantEff);
    const totalUsd = round2(totalRaw > 0 ? totalRaw : cantEff * precioUsd);
    const unidad = String(item.unidad || '').trim() || 'UND';

    const fSol = parseSipDate(item.fechaSolicitud, false);
    const fOc = parseSipDate(item.fechaOC, false);
    const fRec = parseSipDate(item.fechaRecepcion, false);
    const fMain = fOc.iso ? fOc : (fSol.iso ? fSol : parseSipDate('', true));
    const fMaster = fRec.iso ? fRec : fMain;
    const syntheticId = 950000000 + idx;

    comprasItems.push({
      id: syntheticId,
      almacen: alm,
      solicitudCompra: sc,
      ordenCompra: oc,
      fechaSolicitud: fSol.iso,
      fechaOC: fOc.iso,
      fecha: fMain.iso,
      nombre_mes: fMain.mes || targetMes,
      codigo,
      descripcion: desc,
      motivo,
      categoria: catVal,
      cantidadSolicitada: cantSc,
      cantidadOC: cantOc,
      cantidadRecepcionada: cantRec,
      unidad,
      cuentaAuxiliar: cuenta,
      comprador: String(item.comprador || '').trim() || 'Procura SIP',
      proveedor: String(item.proveedor || '').trim(),
      solicitante: extractSolicitante(item),
      precioUnitario: round4(precioUsd),
      totalUSD: totalUsd,
      estatusSC: estSc,
      estatusOC: estOc,
      tipo: tipoCompra,
      recepcion,
      esReclasificado: Boolean(ajuste)
    });

    const isCancelled = CANCELLED_STATUSES.has(estSc) || CANCELLED_STATUSES.has(estOc);
    const isValidMasterService = isServ && Boolean(oc) && Boolean(recepcion) && APPROVED_OC_STATUSES.has(estOc) && !isCancelled;

    if (isValidMasterService) {
      servMasterCount += 1;
      masterItems.push({
        id: syntheticId,
        tipo: 'Servicios',
        almacen: alm,
        fecha: fMaster.iso,
        numero: sc || oc,
        pedido: oc,
        cuenta_aux: cuenta,
        ceco: '',
        codigo,
        descripcion: desc,
        cantidad: cantEff,
        unidad,
        solicitante: extractSolicitante(item),
        motivo,
        ajuste,
        categoria: 'SERVICIOS',
        precio_final: round4(precioUsd),
        total_usd: totalUsd,
        precio_dolar: round4(precioUsd),
        semana: fMaster.semana,
        fecha_hasta: null,
        apellidos_nombres: null,
        cargo: null,
        supervisor: null,
        area_ubicacion: null,
        tarifa: null,
        actividad: null,
        tiempo_total: null,
        equipo: null,
        posesion: null,
        tipo_equipo: null,
        linea_prod_desc: null,
        agrupador_linea: null,
        linea_produccion: null,
        datos_descripcion: descProy,
        datos_tipo_costo: tipoCosto,
        datos_tipo_equipo: tipoEquipo,
        datos_codigo_sysman: null,
        datos_zona: null,
        ano: fMaster.ano,
        nombre_mes: fMaster.mes || targetMes,
        sc,
        oc,
        recepcion,
        estatus_sip: estOc
      });
    }
  });

  // Ordenar por fecha DESC, id DESC
  masterItems.sort((a, b) => (b.fecha || '').localeCompare(a.fecha || '') || (b.id || 0) - (a.id || 0));
  consumosItems.sort((a, b) => (b.fecha || '').localeCompare(a.fecha || '') || (b.id || 0) - (a.id || 0));
  comprasItems.sort((a, b) => (b.fecha || '').localeCompare(a.fecha || '') || (b.id || 0) - (a.id || 0));

  const statsObj = {
    consumos: consumosItems.length,
    compras: comprasItems.length,
    servicios_master: servMasterCount,
    total_master: masterItems.length,
    salidas_raw: salidasList.length,
    compras_raw: comprasList.length
  };
  salidasList.length = 0;
  comprasList.length = 0;

  const syncedAt = new Date().toISOString();
  // parte = 2, 3…: el mes se guarda en lotes separados (2026-septiembre-p2) porque un solo registro
  // muy grande supera el tiempo máximo de Supabase. Los lectores suman todos los lotes del mes.
  const parteNum = Number(parte) > 1 ? Math.floor(Number(parte)) : null;
  const batchKey = parteNum ? `${ano}-${targetMes}-p${parteNum}` : `${ano}-${targetMes}`;
  if (!parteNum && !append) {
    // Sincronización completa del mes: se borran las partes extra que hubiera de antes para no duplicar.
    try {
      await fetch(
        `${SUPABASE_URL}/rest/v1/costos_sip_live_batches?batch_key=like.${encodeURIComponent(`${ano}-${targetMes}-p`)}*`,
        { method: 'DELETE', headers: supabaseHeaders({ Prefer: 'return=minimal' }), signal: AbortSignal.timeout(10000) }
      );
    } catch {}
  }

  // Meses grandes se piden por partes (append = true): se suman al lote del mes ya guardado,
  // sin duplicar registros, para que siga habiendo un solo lote por mes.
  let desdeLote = desdeIso;
  let hastaLote = hastaIso;
  if (append) {
    try {
      const prevResp = await fetch(
        `${SUPABASE_URL}/rest/v1/costos_sip_live_batches?batch_key=eq.${encodeURIComponent(batchKey)}&select=desde,hasta,master_items,consumos_items,compras_items&limit=1`,
        { headers: supabaseHeaders(), signal: AbortSignal.timeout(25000) }
      );
      const prevRows = prevResp.ok ? await prevResp.json() : [];
      const prev = Array.isArray(prevRows) && prevRows[0] ? prevRows[0] : null;
      if (prev) {
        const unir = (anteriores, nuevos) => {
          const vistos = new Set();
          const out = [];
          for (const it of [...(Array.isArray(anteriores) ? anteriores : []), ...nuevos]) {
            const k = JSON.stringify(it);
            if (vistos.has(k)) continue;
            vistos.add(k);
            out.push(it);
          }
          return out;
        };
        const m = unir(prev.master_items, masterItems);
        const c = unir(prev.consumos_items, consumosItems);
        const co = unir(prev.compras_items, comprasItems);
        masterItems.length = 0; masterItems.push(...m);
        consumosItems.length = 0; consumosItems.push(...c);
        comprasItems.length = 0; comprasItems.push(...co);
        if (prev.desde && String(prev.desde) < desdeLote) desdeLote = String(prev.desde).slice(0, 10);
        if (prev.hasta && String(prev.hasta) > hastaLote) hastaLote = String(prev.hasta).slice(0, 10);
        statsObj.consumos = consumosItems.length;
        statsObj.compras = comprasItems.length;
        statsObj.total_master = masterItems.length;
      }
    } catch (e) {
      return { success: false, error: `No se pudo leer el lote previo del mes para sumar la parte: ${e.message}` };
    }
  }

  const batchPayload = {
    batch_key: batchKey,
    ano: Number(ano),
    mes: targetMes,
    desde: desdeLote,
    hasta: hastaLote,
    synced_at: syncedAt,
    synced_by: requestedBy,
    via_operator: activeCandidate.operatorName,
    master_items: masterItems,
    consumos_items: consumosItems,
    compras_items: comprasItems,
    stats: statsObj
  };

  // 5. Guardar lote sincronizado en Supabase para todo el equipo
  const saveResp = await fetch(`${SUPABASE_URL}/rest/v1/costos_sip_live_batches?on_conflict=batch_key`, {
    method: 'POST',
    headers: supabaseHeaders({ Prefer: 'resolution=merge-duplicates,return=minimal' }),
    body: JSON.stringify(batchPayload),
    signal: AbortSignal.timeout(append ? 45000 : 35000)
  });

  if (normalizedCuentasSip.length > 0) {
    fetch(`${SUPABASE_URL}/rest/v1/costos_sip_live_batches?on_conflict=batch_key`, {
      method: 'POST',
      headers: supabaseHeaders({ Prefer: 'resolution=merge-duplicates,return=minimal' }),
      body: JSON.stringify({
        batch_key: 'cuentas-auxiliares',
        ano: 0,
        mes: 'catalogo',
        desde: desdeIso,
        hasta: hastaIso,
        synced_at: syncedAt,
        synced_by: requestedBy,
        via_operator: activeCandidate.operatorName,
        master_items: normalizedCuentasSip,
        consumos_items: [],
        compras_items: [],
        stats: { total_cuentas: normalizedCuentasSip.length }
      }),
      signal: AbortSignal.timeout(10000)
    }).catch(() => {});
  }

  if (!saveResp.ok) {
    const errTxt = await saveResp.text();
    return {
      success: false,
      error: `SIP sincronizado pero falló guardado en Supabase (HTTP ${saveResp.status}): ${errTxt.slice(0, 150)}`
    };
  }

  return {
    success: true,
    liveSync: true,
    viaOperator: tunnel.operatorName,
    sipOrigin: tunnel.sipOrigin,
    desde: desdeIso,
    hasta: hastaIso,
    mes: targetMes,
    ano: Number(ano),
    syncedAt,
    consumos: { total: consumosItems.length },
    compras: { total: comprasItems.length },
    servicios: { total: servMasterCount },
    totalMovimientos: masterItems.length
  };
}

export function mergeWithLiveBatches(baseItems, batches, kind) {
  if (!Array.isArray(batches) || batches.length === 0) return baseItems;
  let merged = Array.isArray(baseItems) ? [...baseItems] : [];

  for (const b of batches) {
    const liveArr = kind === 'consumos' ? b.consumos_items : b.compras_items;
    if (!Array.isArray(liveArr) || liveArr.length === 0) continue;
    const m = String(b.mes || '').toLowerCase();
    const d = b.desde || '';
    const h = b.hasta || '';
    if (kind === 'compras') {
      const liveKeys = new Set(
        liveArr.map((x) => `${x.solicitudCompra || ''}|${x.ordenCompra || ''}|${x.codigo || ''}`)
      );
      merged = merged.filter((x) => {
        const k = `${x.solicitudCompra || ''}|${x.ordenCompra || ''}|${x.codigo || ''}`;
        if (liveKeys.has(k)) return false;
        const fSol = x.fechaSolicitud || '';
        if (fSol && (!d || fSol >= d) && (!h || fSol <= h)) return false;
        return true;
      });
    } else {
      merged = merged.filter((x) => {
        const xm = String(x.nombre_mes || '').toLowerCase();
        const xf = x.fecha || '';
        if (xm === m && (!d || xf >= d) && (!h || xf <= h)) return false;
        return true;
      });
    }
    merged = [...liveArr, ...merged];
  }
  return merged;
}

const CLASIF_LABELS = {
  I: 'Proyectos Internos',
  X: 'Proyectos Externos',
  E: 'Estructura',
  O: 'Operativo',
};

const CLASIF_SUBTITLES = {
  I: 'Inversión y proyectos propios de TIMACA',
  X: 'Obras y contratos con clientes externos',
  E: 'Gastos administrativos, dirección y estructura',
  O: 'Operación, mantenimiento de flota e infraestructura',
};

export async function fetchLiveCuentasAuxiliares() {
  const tunnel = await getActiveTunnel();
  if (!tunnel?.online || !tunnel?.tunnelUrl) {
    return { success: false, error: 'Túnel SIP fuera de línea' };
  }

  const loginUrl = `${tunnel.tunnelUrl}/api/acceso/entrar`;
  const loginResp = await fetchWithRetry(
    loginUrl,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ login: SIP_USER, clave: SIP_PASSWORD }),
      signal: AbortSignal.timeout(12000),
    },
    1
  );
  if (!loginResp.ok) {
    return { success: false, error: `Error autenticando en SIP (${loginResp.status})` };
  }
  const cookieHeader = extractCookies(loginResp);
  const sipHeaders = {
    Accept: 'application/json',
    ...(cookieHeader ? { Cookie: cookieHeader } : {}),
  };

  const url = `${tunnel.tunnelUrl}/api/definiciones/cuentas-auxiliares`;
  const res = await fetchWithRetry(url, { headers: sipHeaders, signal: AbortSignal.timeout(15000) }, 1);
  if (!res.ok) {
    return { success: false, error: `SIP respondió HTTP ${res.status} en cuentas-auxiliares` };
  }
  const raw = await res.json();
  const list = Array.isArray(raw) ? raw : (raw?.datos || []);
  const nowIso = new Date().toISOString();

  const cuentas = [];
  const gruposMap = { I: [], X: [], E: [], O: [] };
  let activas = 0;
  let inactivas = 0;

  for (const item of list) {
    const claves = item?.claves || [];
    const vals = item?.valores || [];
    if (claves.length < 2) continue;
    const empresa = Number(claves[0] || 1);
    const cuenta_aux = String(claves[1] || '').trim().toUpperCase();
    if (!cuenta_aux) continue;
    const clasif_code = String(vals[0] || '').trim().toUpperCase();
    const cuenta_contable = String(vals[1] || '').trim();
    const nombre = String(vals[2] || '').trim();
    const estatus = String(vals[3] || '').trim().toUpperCase();
    const nombre_corto = String(vals[4] || '').trim();
    const clasificacion = CLASIF_LABELS[clasif_code] || 'Sin Clasificar';

    const row = {
      empresa,
      cuenta_aux,
      clasif_code,
      clasificacion,
      cuenta_contable,
      nombre,
      estatus,
      nombre_corto,
      updated_at: nowIso,
    };
    cuentas.push(row);
    if (estatus === 'A') {
      activas += 1;
      if (gruposMap[clasif_code]) gruposMap[clasif_code].push(row);
    } else {
      inactivas += 1;
    }
  }

  const grupos = ['I', 'X', 'E', 'O'].map((k) => ({
    key: k,
    titulo: CLASIF_LABELS[k],
    subtitulo: CLASIF_SUBTITLES[k],
    count: gruposMap[k].length,
    cuentas: gruposMap[k],
  }));

  return {
    success: true,
    totalActivas: activas,
    totalInactivas: inactivas,
    totalDefinidas: cuentas.length,
    syncedLive: true,
    syncError: null,
    lastSync: nowIso,
    grupos,
    cuentas,
  };
}
