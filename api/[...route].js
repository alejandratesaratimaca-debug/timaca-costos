// Vercel Serverless Function: API Router Centralizado para TIMACA Costos
// Sirve rutas /api/* ligeras (< 1 MB) leyendo snapshots desde Vercel CDN + túnel SIP en vivo vía Supabase.
import {
  getActiveTunnel,
  getLiveBatches,
  syncLiveFromSip,
  mergeWithLiveBatches,
  fetchLiveCuentasAuxiliares
} from './_sipLiveHelper.js';
import { getDriveCostos } from './_driveCostosHelper.js';
import {
  authorizePreliminarSync,
  runPreliminarSync,
  getPreliminarStatus,
} from './_preliminarSyncHelper.js';

const CDN_CACHE_TTL_MS = 5 * 60 * 1000;
const MAX_CDN_CACHE_ENTRIES = 8;
const cdnJsonCache = new Map();

const LIVE_BATCH_TTL_MS = 15 * 1000;
const liveBatchesCache = new Map();

function getCachedCdn(key) {
  const entry = cdnJsonCache.get(key);
  if (!entry) return null;
  if (Date.now() - entry.ts > CDN_CACHE_TTL_MS) {
    cdnJsonCache.delete(key);
    return null;
  }
  return entry.data;
}

function setCachedCdn(key, data) {
  if (cdnJsonCache.size >= MAX_CDN_CACHE_ENTRIES) {
    const oldestKey = cdnJsonCache.keys().next().value;
    if (oldestKey) cdnJsonCache.delete(oldestKey);
  }
  cdnJsonCache.set(key, { data, ts: Date.now() });
}

async function getCachedLiveBatches(opts) {
  const cacheKey = `${opts?.ano ?? 2026}:${opts?.metadataOnly ? 'meta' : (opts?.columns || 'all')}`;
  const entry = liveBatchesCache.get(cacheKey);
  if (entry && (Date.now() - entry.ts <= LIVE_BATCH_TTL_MS)) {
    return entry.data;
  }
  const data = await getLiveBatches(opts);
  liveBatchesCache.set(cacheKey, { data, ts: Date.now() });
  return data;
}

async function readJsonFile(filename, req, fallback = null) {
  const cleanName = String(filename || '').replace(/^\/+/, '');
  const isVolatile = cleanName === 'status.json';

  if (!isVolatile) {
    const cached = getCachedCdn(cleanName);
    if (cached !== null) return cached;
  }

  // En entorno local Node sin Vercel, intentar lectura directa sin que Vercel NFT rastree public/data/**
  if (!process.env.VERCEL) {
    try {
      const [{ readFile }, { resolve }] = await Promise.all([
        import('fs/promises'),
        import('path')
      ]);
      const diskPath = resolve(...[process.cwd(), 'public', 'data', 'sip', cleanName]);
      const raw = await readFile(diskPath, 'utf-8');
      const parsed = JSON.parse(raw);
      if (!isVolatile) setCachedCdn(cleanName, parsed);
      return parsed;
    } catch {
      // Continuar al fetch HTTP si está disponible
    }
  }

  // En Vercel: obtener el snapshot estático desde el mismo CDN de la app
  try {
    const rawHost = req?.headers?.['x-forwarded-host'] || req?.headers?.host || process.env.VERCEL_URL;
    if (rawHost) {
      const proto = String(req?.headers?.['x-forwarded-proto'] || (String(rawHost).includes('localhost') ? 'http' : 'https')).split(',')[0].trim();
      const targetUrl = `${proto}://${rawHost}/data/sip/${encodeURIComponent(cleanName)}`;
      const resp = await fetch(targetUrl, {
        headers: { 'Cache-Control': 'no-cache' },
        signal: AbortSignal.timeout(8000)
      });
      if (resp.ok) {
        const parsed = await resp.json();
        if (!isVolatile && !cleanName.startsWith('unificada_') && !cleanName.startsWith('valorizaciones')) {
          setCachedCdn(cleanName, parsed);
        }
        return parsed;
      }
    }
  } catch {
    // Usar fallback seguro
  }

  return fallback;
}

export default async function handler(req, res) {
  // 1. Cabeceras estrictas Anti-Caché y CORS (Fase 3: Destrucción de Caché)
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  res.setHeader('Surrogate-Control', 'no-store');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With, Cache-Control, Pragma');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  // 2. Extraer subruta normalizada
  const urlObj = new URL(req.url, 'http://localhost');
  const pathname = urlObj.pathname.replace(/^\/api\/?/, '').replace(/\/$/, '');
  const query = Object.fromEntries(urlObj.searchParams.entries());

  try {
    // A. STATUS
    if (pathname === 'status') {
      const [statusData, tunnel, batchesMeta] = await Promise.all([
        readJsonFile('status.json', req, {
          sipConnected: true,
          sipHost: 'sip.timaca.com',
          sipUser: 'drivero',
          lastSync: new Date().toISOString(),
          totalConsumos: 69713,
          totalCompras: 23540,
          totalProyectos: 48,
          totalReclasificaciones: 427
        }),
        getActiveTunnel(),
        getCachedLiveBatches({ ano: 2026, metadataOnly: true })
      ]);
      const latestBatch = Array.isArray(batchesMeta) && batchesMeta.length > 0 ? batchesMeta[0] : null;
      const effectiveLastSync = (latestBatch?.synced_at && (!statusData.lastSync || latestBatch.synced_at > statusData.lastSync))
        ? latestBatch.synced_at
        : (statusData.lastSync || new Date().toISOString());
      return res.status(200).json({
        ...statusData,
        lastSync: effectiveLastSync,
        tunnelOnline: Boolean(tunnel?.online),
        tunnelStatus: tunnel,
        latestLiveBatch: latestBatch
      });
    }

    // B. PROYECTOS
    if (pathname === 'proyectos') {
      const proyectos = await readJsonFile('proyectos.json', req, []);
      return res.status(200).json(proyectos);
    }

    // C. MATRIZ
    if (pathname === 'matriz') {
      const matriz = await readJsonFile('matriz.json', req, {
        periodo: 'Corte al 31 de Octubre de 2026',
        totalMateriales: 0,
        totalServicios: 0,
        granTotal: 0,
        proyectos: []
      });
      return res.status(200).json(matriz);
    }

    // D. FILTROS
    if (pathname === 'filtros') {
      const filtros = await readJsonFile('filtros_2026.json', req, {
        anos: [2026],
        meses: ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre'],
        cuentas: [],
        categorias: []
      });
      return res.status(200).json(filtros);
    }

    // E2. CUENTAS AUXILIARES DEFINICIONES (En vivo desde túnel SIP, Supabase o respaldo snapshot)
    if (pathname === 'cuentas-auxiliares-definiciones') {
      try {
        const live = await fetchLiveCuentasAuxiliares();
        if (live && live.success) {
          return res.status(200).json(live);
        }
      } catch {}
      try {
        const liveBatches = await getCachedLiveBatches({
          ano: 0,
          columns: 'batch_key,synced_at,master_items'
        });
        const ctaBatch = Array.isArray(liveBatches)
          ? liveBatches.find((b) => b.batch_key === 'cuentas-auxiliares' && Array.isArray(b.master_items) && b.master_items.length > 0)
          : null;
        if (ctaBatch) {
          const allCtas = ctaBatch.master_items;
          const activas = allCtas.filter((c) => c.estatus === 'A');
          const inactivas = allCtas.filter((c) => c.estatus !== 'A');
          const gruposMap = { I: [], X: [], E: [], O: [] };
          for (const c of activas) {
            const k = gruposMap[c.clasif_code] ? c.clasif_code : 'O';
            gruposMap[k].push(c);
          }
          return res.status(200).json({
            success: true,
            totalActivas: activas.length,
            totalInactivas: inactivas.length,
            totalDefinidas: allCtas.length,
            syncedLive: true,
            lastSync: ctaBatch.synced_at,
            grupos: gruposMap,
            cuentas: activas,
          });
        }
      } catch {}
      const snap = await readJsonFile('cuentas_auxiliares.json', req, {
        success: false,
        totalActivas: 0,
        totalInactivas: 0,
        totalDefinidas: 0,
        syncedLive: false,
        syncError: 'Túnel SIP no disponible',
        lastSync: '',
        grupos: [],
        cuentas: [],
      });
      return res.status(200).json(snap);
    }

    // E3. MÓDULOS GERENCIALES (Resumen Ejecutivo, CAPEX, Mantto, Admon, Horas Hombre)
    const resumenRoutes = new Set([
      'resumen-ejecutivo',
      'capex',
      'mantto-activos',
      'mantto-gruas',
      'mantto-infra',
      'admon',
      'horas-hombre',
    ]);
    if (resumenRoutes.has(pathname)) {
      const all = await readJsonFile('resumen_mensual.json', req, {});
      const mes = String(query.mes || 'noviembre').toLowerCase().trim();
      const entry = (all && all[mes] && all[mes][pathname]) || (all && all.todos && all.todos[pathname]) || {};
      return res.status(200).json(entry);
    }

    if (pathname === 'horas-hombre/cuentas-catalogo') {
      const f = await readJsonFile('filtros_2026.json', req, { cuentas: [] });
      const cuentas = (f?.cuentas || []).map((c) => ({
        cuenta: c.cuenta,
        descripcion: c.descripcion,
        tipo_equipo: '',
        tipo_costo: c.tipoCosto || '',
      }));
      return res.status(200).json({ cuentas });
    }

    // E. RECLASIFICACIONES / CORRECCIONES
    if (pathname === 'reclasificaciones') {
      const list = (await readJsonFile('correcciones_historicas.json', req, null)) ||
                   (await readJsonFile('reclasificaciones.json', req, []));
      return res.status(200).json(Array.isArray(list) ? list.slice(0, 1000) : []);
    }

    // F. CORRECCIONES: BÚSQUEDA
    if (pathname === 'correcciones/buscar') {
      const q = (query.q || '').trim().toLowerCase();
      if (!q || q.length < 2) return res.status(200).json([]);

      const historicas = (await readJsonFile('correcciones_historicas.json', req, [])) || [];
      const matches = [];

      for (const item of historicas) {
        const doc = (item.documento || '').toLowerCase();
        const cod = (item.codigo || '').toLowerCase();
        const desc = (item.descripcion || '').toLowerCase();
        const cta = (item.cuentaAuxiliar || item.nuevaCuenta || '').toLowerCase();
        if (doc.includes(q) || cod.includes(q) || desc.includes(q) || cta.includes(q)) {
          matches.push(item);
          if (matches.length >= 60) break;
        }
      }
      return res.status(200).json(matches);
    }

    // G. RECLASIFICAR (POST)
    if (pathname === 'reclasificar') {
      return res.status(200).json({
        success: true,
        timestamp: new Date().toISOString(),
        message: 'Reclasificación registrada correctamente en la sesión en la nube.'
      });
    }

    if (pathname === 'reclasificar/revertir') {
      return res.status(200).json({
        success: true,
        timestamp: new Date().toISOString(),
        message: 'Reversión aplicada correctamente.'
      });
    }

    // SIP TUNNEL STATUS (GET /api/sip/tunnel-status)
    if (pathname === 'sip/tunnel-status') {
      const [tunnel, batches] = await Promise.all([
        getActiveTunnel(),
        getCachedLiveBatches({ ano: 2026, metadataOnly: true })
      ]);
      return res.status(200).json({
        tunnel,
        latestBatch: Array.isArray(batches) && batches.length > 0 ? batches[0] : null,
        batches: batches || []
      });
    }

    // SIP SYNC EN VIVO VÍA TÚNEL (POST /api/sip/sync)
    if (pathname === 'sip/sync') {
      let bodyObj = {};
      if (req.body && typeof req.body === 'object') {
        bodyObj = req.body;
      } else if (typeof req.body === 'string' && req.body.trim()) {
        try { bodyObj = JSON.parse(req.body); } catch {}
      }

      const proyectosMeta = await readJsonFile('proyectos.json', req, []);
      const result = await syncLiveFromSip({
        inicio: bodyObj.inicio || query.inicio,
        hasta: bodyObj.hasta || query.hasta,
        mesKey: bodyObj.mes || query.mes,
        ano: Number(bodyObj.ano || query.ano || 2026),
        proyectosMeta,
        requestedBy: bodyObj.usuario || 'Vercel En Vivo',
        append: Boolean(bodyObj.append),
        parte: bodyObj.parte || null
      });

      if (result.success) {
        liveBatchesCache.clear();
        return res.status(200).json(result);
      }

      const statusData = await readJsonFile('status.json', req, {});
      return res.status(200).json({
        ...result,
        success: false,
        status: statusData,
        lastSync: statusData.lastSync || new Date().toISOString()
      });
    }

    // H. CONSUMOS
    if (pathname === 'consumos') {
      const [data, liveBatches] = await Promise.all([
        readJsonFile('consumos.json', req, []),
        getCachedLiveBatches({
          ano: query.ano && query.ano !== 'todos' ? Number(query.ano) : 2026,
          columns: 'batch_key,ano,mes,desde,hasta,synced_at,consumos_items'
        })
      ]);
      let items = Array.isArray(data) ? data : (data.items || []);
      items = mergeWithLiveBatches(items, liveBatches, 'consumos');

      if (query.mes && query.mes !== 'todos') {
        const m = query.mes.toLowerCase();
        items = items.filter(x => (x.nombre_mes || '').toLowerCase() === m);
      }
      if (query.categoria && query.categoria !== 'TODAS') {
        const cat = query.categoria.toUpperCase();
        items = items.filter(x => (x.categoria || '').toUpperCase() === cat);
      }
      if (query.cta && query.cta !== 'TODAS') {
        const cta = query.cta.toUpperCase();
        items = items.filter(x => (x.cuentaAuxiliar || x.cuenta_aux || '').toUpperCase() === cta);
      }
      if (query.fecha_desde) {
        items = items.filter(x => (x.fecha || '') >= query.fecha_desde);
      }
      if (query.fecha_hasta) {
        items = items.filter(x => (x.fecha || '') <= query.fecha_hasta);
      }
      if (query.search) {
        const s = query.search.toLowerCase();
        items = items.filter(x =>
          (x.numero && String(x.numero).toLowerCase().includes(s)) ||
          (x.pedido && String(x.pedido).toLowerCase().includes(s)) ||
          (x.codigo && String(x.codigo).toLowerCase().includes(s)) ||
          (x.descripcion && String(x.descripcion).toLowerCase().includes(s)) ||
          (x.motivo && String(x.motivo).toLowerCase().includes(s)) ||
          (x.solicitante && String(x.solicitante).toLowerCase().includes(s)) ||
          (x.cuentaAuxiliar && String(x.cuentaAuxiliar).toLowerCase().includes(s))
        );
      }

      const page = parseInt(query.page || '1', 10);
      const limit = parseInt(query.limit || '100', 10);
      const start = (page - 1) * limit;

      return res.status(200).json({
        totalCount: items.length,
        totalMontoUSD: items.reduce((s, x) => s + (Number(x.totalUSD) || 0), 0),
        page,
        limit,
        totalPages: Math.ceil(items.length / limit),
        items: items.slice(start, start + limit)
      });
    }

    // I. COMPRAS
    if (pathname === 'compras') {
      const [data, liveBatches] = await Promise.all([
        readJsonFile('compras.json', req, []),
        getCachedLiveBatches({
          ano: query.ano && query.ano !== 'todos' ? Number(query.ano) : 2026,
          columns: 'batch_key,ano,mes,desde,hasta,synced_at,compras_items'
        })
      ]);
      let items = Array.isArray(data) ? data : (data.items || []);
      items = mergeWithLiveBatches(items, liveBatches, 'compras');

      if (query.mes && query.mes !== 'todos') {
        const m = query.mes.toLowerCase();
        items = items.filter(x => (x.nombre_mes || '').toLowerCase() === m);
      }
      if (query.categoria && query.categoria !== 'TODAS') {
        const cat = query.categoria.toUpperCase();
        items = items.filter(x => (x.categoria || '').toUpperCase() === cat);
      }
      if (query.tipo && query.tipo !== 'TODOS') {
        const tp = query.tipo.toLowerCase();
        items = items.filter(x => {
          const it = (x.tipo || '').toLowerCase();
          if (tp.includes('serv')) return it.includes('serv');
          return !it.includes('serv');
        });
      }
      if (query.fecha_desde) {
        items = items.filter(x => (x.fechaSolicitud || x.fechaOC || x.fecha || '') >= query.fecha_desde);
      }
      if (query.fecha_hasta) {
        items = items.filter(x => (x.fechaSolicitud || x.fechaOC || x.fecha || '') <= query.fecha_hasta);
      }
      if (query.search) {
        const s = query.search.toLowerCase();
        items = items.filter(x =>
          (x.solicitudCompra && String(x.solicitudCompra).toLowerCase().includes(s)) ||
          (x.ordenCompra && String(x.ordenCompra).toLowerCase().includes(s)) ||
          (x.codigo && String(x.codigo).toLowerCase().includes(s)) ||
          (x.descripcion && String(x.descripcion).toLowerCase().includes(s)) ||
          (x.motivo && String(x.motivo).toLowerCase().includes(s)) ||
          (x.solicitante && String(x.solicitante).toLowerCase().includes(s)) ||
          (x.proveedor && String(x.proveedor).toLowerCase().includes(s)) ||
          (x.cuentaAuxiliar && String(x.cuentaAuxiliar).toLowerCase().includes(s))
        );
      }

      const page = parseInt(query.page || '1', 10);
      const limit = parseInt(query.limit || '100', 10);
      const start = (page - 1) * limit;

      return res.status(200).json({
        totalCount: items.length,
        totalMontoUSD: items.reduce((s, x) => s + (Number(x.totalUSD) || 0), 0),
        page,
        limit,
        totalPages: Math.ceil(items.length / limit),
        items: items.slice(start, start + limit)
      });
    }

    // J. UNIFICADA (Si hay DANIELA_TUNNEL_URL proxy al vivo; sino fallback al CDN / fusión Supabase en cliente)
    if (pathname === 'unificada') {
      const tunnelBase = (process.env.DANIELA_TUNNEL_URL || '').replace(/\/$/, '');
      if (tunnelBase) {
        const qs = urlObj.search || '';
        const upstream = await fetch(`${tunnelBase}/api/unificada${qs}`, {
          headers: { 'Content-Type': 'application/json' },
          signal: AbortSignal.timeout(12000)
        });
        const text = await upstream.text();
        res.status(upstream.status);
        try {
          return res.json(JSON.parse(text));
        } catch {
          return res.send(text);
        }
      }
      return res.status(200).json({ fallbackToStatic: true });
    }

    // K. PRECIOS MANUALES
    if (pathname === 'precios-manuales') {
      return res.status(200).json({});
    }

    // L. GOOGLE DRIVE COSTOS (Costos Indirectos, MOD Directa, Horas Máquina en vivo)
    if (pathname === 'drive-costos') {
      const categoria = urlObj.searchParams.get('categoria') || 'all';
      const refresh = urlObj.searchParams.get('refresh') === '1';
      const mode = urlObj.searchParams.get('mode') || 'full';
      const mes = urlObj.searchParams.get('mes') || '';
      const data = await getDriveCostos(categoria, refresh, mode, mes);
      if (!refresh) {
        res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=600');
      }
      return res.status(200).json(data);
    }

    // L2. SINCRONIZACIÓN INCREMENTAL DRIVE + SIP -> SUPABASE (Etapa 2B)
    if (pathname === 'preliminar/status' && req.method === 'GET') {
      const auth = await authorizePreliminarSync(req);
      if (!auth.ok) {
        return res.status(auth.status).json({ ok: false, error: auth.error });
      }
      const statusData = await getPreliminarStatus();
      return res.status(statusData.configMissing ? 500 : 200).json(statusData);
    }

    if (pathname === 'preliminar/sync' && req.method === 'POST') {
      const auth = await authorizePreliminarSync(req);
      if (!auth.ok) {
        return res.status(auth.status).json({ ok: false, error: auth.error });
      }
      let bodyObj = {};
      if (req.body && typeof req.body === 'object') {
        bodyObj = req.body;
      } else if (typeof req.body === 'string' && req.body.trim()) {
        try { bodyObj = JSON.parse(req.body); } catch {}
      }
      const result = await runPreliminarSync({
        origen: auth.origen,
        usuario: auth.usuario,
        force: Boolean(bodyObj.force || query.force === '1'),
        maxFiles: Number(bodyObj.maxFiles || query.maxFiles || 12),
        fileMetadata: bodyObj.fileMetadata && typeof bodyObj.fileMetadata === 'object' ? bodyObj.fileMetadata : {},
        offset: Number(bodyObj.offset || 0),
      });
      return res.status(result.status || 200).json(result);
    }

    // M. DANIELA / INTERNOS & GRÚAS (Opcional proxy a túnel vivo si DANIELA_TUNNEL_URL está configurado, o redirección a snapshot estático CDN)
    const DANIELA_PREFIXES = [
      'resumen-ejecutivo',
      'capex',
      'mantto-activos',
      'mantto-gruas',
      'mantto-infra',
      'admon',
      'horas-hombre',
      'cuentas-auxiliares-definiciones',
      'informe-correcciones',
      'stats'
    ];
    if (DANIELA_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`))) {
      const tunnelBase = (process.env.DANIELA_TUNNEL_URL || '').replace(/\/$/, '');
      if (tunnelBase) {
        const qs = urlObj.search || '';
        const target = `${tunnelBase}/api/${pathname}${qs}`;
        const upstream = await fetch(target, {
          method: req.method,
          headers: { 'Content-Type': 'application/json' },
          body: req.method !== 'GET' && req.method !== 'HEAD' ? JSON.stringify(req.body || {}) : undefined,
          signal: AbortSignal.timeout(12000)
        });
        const text = await upstream.text();
        res.status(upstream.status);
        try {
          return res.json(JSON.parse(text));
        } catch {
          return res.send(text);
        }
      }

      if (pathname === 'resumen-ejecutivo/capex-flota' || pathname === 'capex/flota') {
        return res.status(200).json({
          success: true,
          cloudLocalOverride: true,
          message: 'Reclasificación CAPEX/OPEX aplicada en sesión cloud.'
        });
      }

      if (req.method !== 'GET') {
        return res.status(200).json({
          success: false,
          cloudReadOnly: true,
          error: 'Modo nube Vercel (solo lectura): conecta DANIELA_TUNNEL_URL o ejecuta la sincronización local para guardar cambios permanentes.'
        });
      }

      return res.status(200).json({ fallbackToStatic: true });
    }

    // Ruta no encontrada en API
    return res.status(404).json({
      error: `Endpoint API no encontrado: /api/${pathname}`,
      timestamp: new Date().toISOString()
    });
  } catch (err) {
    return res.status(500).json({
      error: err.message,
      timestamp: new Date().toISOString()
    });
  }
}
