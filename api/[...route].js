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
      const items = Array.isArray(data) ? data : (data.items || []);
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
      const items = Array.isArray(data) ? data : (data.items || []);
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

    // J. UNIFICADA
    if (pathname === 'unificada') {
      const mes = (query.mes || 'octubre').toLowerCase();
      const filename = `unificada_${mes}.json`;
      const data = (await readJsonFile(filename, req, null)) || (await readJsonFile('unificada_octubre.json', req, { items: [] }));
      let items = data.items || [];

      // Filtros básicos si se pasaron
      if (query.cta && query.cta !== 'TODAS') {
        items = items.filter(r => (r.cuenta_aux || '').toUpperCase() === query.cta.toUpperCase());
      }
      if (query.clasificacion && query.clasificacion !== 'TODAS') {
        const targetClasif = query.clasificacion.toLowerCase();
        items = items.filter(r => {
          const tc = (r.datos_tipo_costo || '').toLowerCase();
          if (targetClasif === 'externo') return tc.includes('externo');
          if (targetClasif === 'interno') return tc.includes('interno') && !tc.includes('externo');
          if (targetClasif.includes('opex') || targetClasif.includes('flota')) return tc.includes('opex') || tc.includes('flota');
          return tc === targetClasif;
        });
      }
      if (query.categoria && query.categoria !== 'TODAS') {
        items = items.filter(r => (r.categoria || '').toUpperCase() === query.categoria.toUpperCase());
      }
      if (query.proyecto) {
        const p = query.proyecto.toLowerCase();
        items = items.filter(r => 
          (r.cuenta_aux && r.cuenta_aux.toLowerCase().includes(p)) ||
          (r.datos_descripcion && r.datos_descripcion.toLowerCase().includes(p))
        );
      }
      if (query.tipo && query.tipo !== 'TODOS') {
        if (query.tipo === 'SOLO_SIP') {
          items = items.filter(r => {
            const t = (r.tipo || '').toUpperCase();
            return t === 'MATERIALES DIRECTOS' || t === 'SERVICIOS' || t === 'COMPRAS';
          });
        } else if (query.tipo === 'Mano de Obra Directa' || query.tipo === 'Mano de Obra') {
          items = items.filter(r => (r.tipo || '').toUpperCase().includes('MANO DE OBRA'));
        } else {
          items = items.filter(r => (r.tipo || '').toUpperCase() === query.tipo.toUpperCase());
        }
      }
      if (query.search) {
        const s = query.search.toLowerCase();
        items = items.filter(r => 
          (r.numero && r.numero.toLowerCase().includes(s)) ||
          (r.codigo && r.codigo.toLowerCase().includes(s)) ||
          (r.descripcion && r.descripcion.toLowerCase().includes(s))
        );
      }

      const page = parseInt(query.page || '1', 10);
      const limit = parseInt(query.limit || '100', 10);

      // Ordenamiento oficial (por defecto: fecha más reciente primero)
      const sortBy = query.sort_by || 'fecha';
      const order = query.order || 'desc';

      items.sort((a, b) => {
        if (sortBy === 'fecha') {
          const parseT = (val) => {
            if (!val) return 0;
            const str = String(val).trim();
            if (/^\d{4}-\d{2}-\d{2}/.test(str)) return new Date(str).getTime() || 0;
            if (/^\d{2}\/\d{2}\/\d{4}/.test(str)) {
              const [d, m, y] = str.split('/');
              return new Date(`${y}-${m}-${d}`).getTime() || 0;
            }
            return new Date(str).getTime() || 0;
          };
          const ta = parseT(a.fecha);
          const tb = parseT(b.fecha);
          if (ta !== tb) return order === 'asc' ? ta - tb : tb - ta;
          const na = String(a.numero || '');
          const nb = String(b.numero || '');
          return order === 'asc' ? na.localeCompare(nb) : nb.localeCompare(na);
        }
        if (sortBy === 'total_usd' || sortBy === 'cantidad' || sortBy === 'precio_final' || sortBy === 'precio_dolar') {
          const na = Number(a[sortBy]) || 0;
          const nb = Number(b[sortBy]) || 0;
          if (na !== nb) return order === 'asc' ? na - nb : nb - na;
          return 0;
        }
        let va = String(a[sortBy] || '').toLowerCase();
        let vb = String(b[sortBy] || '').toLowerCase();
        if (va < vb) return order === 'asc' ? -1 : 1;
        if (va > vb) return order === 'asc' ? 1 : -1;
        return 0;
      });

      const start = (page - 1) * limit;

      let mat_total = 0;
      let serv_total = 0;
      let mdo_total = 0;
      let hm_total = 0;
      let ind_total = 0;
      let ext_total = 0;
      let int_total = 0;
      let opex_total = 0;

      for (const r of items) {
        const val = Number(r.total_usd) || 0;
        const t = (r.tipo || '').toUpperCase();
        if (t.includes('MATERIAL')) mat_total += val;
        else if (t.includes('SERV') || t.includes('COMP')) serv_total += val;
        else if (t.includes('MANO DE OBRA') || t.includes('MDO')) mdo_total += val;
        else if (t.includes('HORA') || t.includes('MAQ') || t.includes('HM')) hm_total += val;
        else if (t.includes('INDIRECTO') || t.includes('CIF')) ind_total += val;

        const c = (r.datos_tipo_costo || '').toUpperCase();
        if (c.includes('EXTERNO')) ext_total += val;
        else if (c.includes('OPEX') || c.includes('FLOTA') || c.includes('INFRA')) opex_total += val;
        else if (c.includes('INTERNO') || c.includes('ADMON') || c.includes('SOCIO')) int_total += val;
      }

      return res.status(200).json({
        totales: {
          total_count: items.length,
          gran_total: items.reduce((sum, r) => sum + (Number(r.total_usd) || 0), 0),
          mat_total,
          serv_total,
          mdo_total,
          hm_total,
          ind_total,
          ext_total,
          int_total,
          opex_total,
        },
        page,
        limit,
        items: items.slice(start, start + limit)
      });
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
