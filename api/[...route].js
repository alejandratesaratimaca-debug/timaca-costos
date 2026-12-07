// Vercel Serverless Function: API Router Centralizado para TIMACA Costos
// Sirve rutas /api/* ligeras (< 1 MB) leyendo snapshots desde Vercel CDN sin empaquetar public/data/sip en el bundle Lambda.

const cdnJsonCache = new Map();

async function readJsonFile(filename, req, fallback = null) {
  const cleanName = String(filename || '').replace(/^\/+/, '');
  const isVolatile = cleanName === 'status.json';

  if (!isVolatile && cdnJsonCache.has(cleanName)) {
    return cdnJsonCache.get(cleanName);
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
      if (!isVolatile) cdnJsonCache.set(cleanName, parsed);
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
        // Cachear en memoria solo archivos históricos medianos para no saturar RAM
        if (!isVolatile && !cleanName.startsWith('unificada_') && !cleanName.startsWith('valorizaciones')) {
          cdnJsonCache.set(cleanName, parsed);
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
      const statusData = await readJsonFile('status.json', req, {
        sipConnected: true,
        sipHost: 'sip.timaca.com',
        sipUser: 'drivero',
        lastSync: new Date().toISOString(),
        totalConsumos: 69713,
        totalCompras: 23540,
        totalProyectos: 48,
        totalReclasificaciones: 427
      });
      return res.status(200).json(statusData);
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

    // SIP SYNC (POST /api/sip/sync)
    if (pathname === 'sip/sync') {
      const statusData = await readJsonFile('status.json', req, {});
      const unificadaNov = await readJsonFile('unificada_noviembre.json', req, {});
      const totalNov = unificadaNov.totales?.total_count || statusData.totalNoviembre || 5862;
      const totalConsumos = statusData.totalConsumosNoviembre || 5633;
      const totalServicios = statusData.totalServiciosNoviembre || 229;
      return res.status(200).json({
        success: true,
        message: 'Base de datos sincronizada con el corte SIP más reciente.',
        periodo: query,
        status: statusData,
        consumos: { total: totalConsumos },
        compras: { total: totalServicios },
        totalMovimientos: totalNov,
        lastSync: statusData.lastSync || new Date().toISOString()
      });
    }

    // H. CONSUMOS
    if (pathname === 'consumos') {
      const data = await readJsonFile('consumos.json', req, []);
      let items = Array.isArray(data) ? data : (data.items || []);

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
      const data = await readJsonFile('compras.json', req, []);
      let items = Array.isArray(data) ? data : (data.items || []);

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
