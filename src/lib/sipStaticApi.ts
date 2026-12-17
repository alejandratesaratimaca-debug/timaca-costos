// Adaptador estático/híbrido para ejecutar MasterUnificadoSipView en Vercel
// con los mismos datos exactos y lógica de filtrado de sistema-costos-timaca.
import {
  getActiveCostosUsername,
  upsertCloudRecepcionesManuales,
  revertCloudRecepcionesManuales,
  fetchLiveSipBatches,
  mergeMasterWithLiveSipBatches,
  mergeComprasWithLiveSipBatches,
  mergeServiciosEjecutadosWithLiveSipBatches,
  clearLiveSipBatchesCache,
} from '../services/costosCloudSync';

export function clearSipLiveCache(): void {
  clearLiveSipBatchesCache();
}

const MESES_ORDER = [
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
];

const memoryCache: Record<string, any> = {};

async function loadStaticJson(filename: string): Promise<any> {
  if (memoryCache[filename]) return memoryCache[filename];
  const res = await fetch(`/data/sip/${filename}?v=${Date.now()}`, { cache: 'no-store' });
  if (!res.ok) throw new Error(`No se pudo cargar /data/sip/${filename} (${res.status})`);
  const data = await res.json();
  memoryCache[filename] = data;
  return data;
}

function jsonResponse(data: any, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
}

function splitCsvParams(values: string[], upper = false): string[] {
  const out: string[] = [];
  for (const val of values) {
    if (!val) continue;
    for (const part of val.split(',')) {
      const s = part.trim();
      if (s && !['todos', 'todas'].includes(s.toLowerCase())) {
        out.push(upper ? s.toUpperCase() : s);
      }
    }
  }
  return out;
}

function splitCsvParam(val: string | null, upper = false): string[] {
  return val ? splitCsvParams([val], upper) : [];
}

function sortRows(rows: any[], sortBy: string, order: string, defaultCol = 'fecha'): any[] {
  const dir = order.toUpperCase() === 'ASC' ? 1 : -1;
  const col = sortBy || defaultCol;
  return [...rows].sort((a, b) => {
    const va = a?.[col];
    const vb = b?.[col];
    if (va === vb) return (Number(b?.id) || 0) - (Number(a?.id) || 0);
    if (va === null || va === undefined || va === '') return 1;
    if (vb === null || vb === undefined || vb === '') return -1;
    if (typeof va === 'number' && typeof vb === 'number') return (va - vb) * dir;
    const na = Number(va);
    const nb = Number(vb);
    if (!Number.isNaN(na) && !Number.isNaN(nb) && String(va).trim() !== '' && String(vb).trim() !== '') {
      return (na - nb) * dir;
    }
    const sa = String(va);
    const sb = String(vb);
    return sa < sb ? -1 * dir : sa > sb ? 1 * dir : 0;
  });
}

function applyPagoOverrides(items: any[]): any[] {
  try {
    const raw = localStorage.getItem('timaca_compras_pago_overrides');
    if (!raw) return items;
    const map = JSON.parse(raw) as Record<string, { condicion?: string; anticipo_porcentaje?: number }>;
    return items.map((it) => {
      const ov = map[String(it.id)] || (it.oc ? map[`OC:${String(it.oc).toUpperCase()}`] : undefined);
      if (!ov) return it;
      return {
        ...it,
        ...(ov.condicion !== undefined ? { condicion: ov.condicion } : {}),
        ...(ov.anticipo_porcentaje !== undefined ? { anticipo_porcentaje: ov.anticipo_porcentaje } : {}),
      };
    });
  } catch {
    return items;
  }
}

function applyRecepcionOverrides(items: any[]): any[] {
  try {
    const raw = localStorage.getItem('timaca_compras_recepcion_overrides');
    if (!raw) return items;
    const map = JSON.parse(raw) as Record<
      string,
      { recepcion?: string; fecha_recepcion?: string; recepcion_manual?: number; limpiar?: boolean }
    >;
    return items.map((it) => {
      const ov = map[String(it.id)] || (it.oc ? map[`OC:${String(it.oc).toUpperCase()}`] : undefined);
      if (!ov) return it;
      if (ov.limpiar) {
        return {
          ...it,
          recepcion: '',
          fecha_recepcion: '',
          recepcion_manual: 0,
        };
      }
      const cantObj = Number(it.cantidad_recibida || 0);
      const cantFallback = Number(it.cantidad_oc || it.cantidad_solicitada || 0);
      let nextNombreMes = it.nombre_mes;
      let nextAno = it.ano;
      if (ov.fecha_recepcion) {
        const mMatch = String(ov.fecha_recepcion).trim().match(/^(\d{4})-(\d{2})-\d{2}/);
        if (mMatch) {
          const mIdx = Number(mMatch[2]) - 1;
          if (MESES_ORDER[mIdx]) nextNombreMes = MESES_ORDER[mIdx];
          nextAno = Number(mMatch[1]) || it.ano;
        }
      }
      return {
        ...it,
        ...(ov.recepcion !== undefined ? { recepcion: ov.recepcion } : {}),
        ...(ov.fecha_recepcion !== undefined ? { fecha_recepcion: ov.fecha_recepcion } : {}),
        nombre_mes: nextNombreMes,
        ano: nextAno,
        recepcion_manual: ov.recepcion_manual ?? 1,
        cantidad_recibida: cantObj <= 0 && ov.recepcion ? cantFallback : cantObj,
        cantidad_pendiente: cantObj <= 0 && ov.recepcion ? 0 : it.cantidad_pendiente,
      };
    });
  } catch {
    return items;
  }
}

const DRIVE_CLIENT_CACHE_TTL_MS = 5 * 60 * 1000;
const driveInFlightMap = new Map<string, Promise<any>>();

async function loadDriveCostosAll(monthsToLoad: string[]): Promise<any> {
  const isAllMonths = monthsToLoad.length >= MESES_ORDER.length || monthsToLoad.length === 0;
  const mesKey = isAllMonths ? 'all' : [...monthsToLoad].sort().join(',');
  const cacheKey = `__drive_costos_${mesKey}__`;

  const cachedAll = memoryCache['__drive_costos_all__'];
  if (cachedAll && Date.now() - cachedAll.ts < DRIVE_CLIENT_CACHE_TTL_MS) {
    return cachedAll.data;
  }

  const cached = memoryCache[cacheKey];
  if (cached && Date.now() - cached.ts < DRIVE_CLIENT_CACHE_TTL_MS) {
    return cached.data;
  }

  const existingPromise = driveInFlightMap.get(cacheKey);
  if (existingPromise) return existingPromise;

  const p = (async () => {
    const mesParam = isAllMonths ? '' : `&mes=${encodeURIComponent(mesKey)}`;
    const cats = ['indirectos', 'horas-maquina', 'mod'];
    const settled = await Promise.allSettled(
      cats.map(async (cat) => {
        const res = await fetch(`/api/drive-costos?categoria=${cat}&mode=sabana${mesParam}`, { cache: 'default' });
        if (!res.ok) return [];
        const json = await res.json();
        return Array.isArray(json?.sabanaRows) ? json.sabanaRows : [];
      })
    );
    const sabanaRows: any[] = [];
    for (const r of settled) {
      if (r.status === 'fulfilled' && Array.isArray(r.value)) {
        sabanaRows.push(...r.value);
      }
    }
    const data = { sabanaRows };
    if (sabanaRows.length > 0 || !isAllMonths) {
      memoryCache[cacheKey] = { data, ts: Date.now() };
    }
    return data;
  })().finally(() => {
    driveInFlightMap.delete(cacheKey);
  });

  driveInFlightMap.set(cacheKey, p);
  return p;
}

async function handleUnificada(params: URLSearchParams, isExport = false): Promise<Response> {
  const anoParam = (params.get('ano') || '').trim().toLowerCase();
  const mesList = splitCsvParam(params.get('mes')).map((m) => m.toLowerCase());
  const monthsToLoad = mesList.length > 0 ? mesList.filter((m) => MESES_ORDER.includes(m)) : MESES_ORDER;

  const load2026 = !anoParam || anoParam === 'todos' || anoParam === '2026';
  const load2025 = anoParam === '2025' || anoParam === 'todos';

  const [loaded2026, loaded2025, driveData, liveBatches] = await Promise.all([
    load2026
      ? Promise.all(monthsToLoad.map((m) => loadStaticJson(`unificada_${m}.json`).catch(() => ({ items: [] }))))
      : Promise.resolve([]),
    load2025
      ? Promise.all(monthsToLoad.map((m) => loadStaticJson(`unificada_2025_${m}.json`).catch(() => ({ items: [] }))))
      : Promise.resolve([]),
    load2026 ? loadDriveCostosAll(monthsToLoad) : Promise.resolve({ sabanaRows: [] }),
    load2026 ? fetchLiveSipBatches(mesList.length === 1 ? mesList[0] : 'todos', 2026).catch(() => []) : Promise.resolve([]),
  ]);

  const driveRowsRaw = Array.isArray(driveData?.sabanaRows) ? driveData.sabanaRows : [];
  const driveRowsFiltered = driveRowsRaw.filter((r: any) => {
    const mesName = String(r.nombre_mes || '').toLowerCase();
    if (monthsToLoad.length > 0 && mesName && !monthsToLoad.includes(mesName)) return false;
    if (anoParam && anoParam !== 'todos' && String(r.ano || '') !== anoParam) return false;
    return true;
  });

  const driveTypeMonthKeys = new Set(
    driveRowsFiltered.map((r: any) => `${String(r.tipo || '').trim()}|${String(r.nombre_mes || '').toLowerCase()}|${String(r.ano || '2026')}`)
  );

  let items: any[] = [];
  for (const d of [...loaded2026, ...loaded2025]) {
    if (Array.isArray(d?.items)) {
      for (const r of d.items) {
        const rAno = String(r.ano || '2026');
        if (anoParam && anoParam !== 'todos' && rAno !== anoParam) continue;
        const key = `${String(r.tipo || '').trim()}|${String(r.nombre_mes || '').toLowerCase()}|${rAno}`;
        if (!driveTypeMonthKeys.has(key)) items.push(r);
      }
    }
  }
  if (load2026 && liveBatches.length > 0) {
    items = mergeMasterWithLiveSipBatches(items, liveBatches).filter((r: any) => {
      const mesName = String(r.nombre_mes || '').toLowerCase();
      if (mesList.length > 0 && mesName && !monthsToLoad.includes(mesName)) return false;
      const rAno = String(r.ano || '2026');
      if (anoParam && anoParam !== 'todos' && rAno !== anoParam) return false;
      return true;
    });
  }
  items.push(...driveRowsFiltered);

  // Respaldo: en Servicios Ejecutados del SIP algunas OCs (p. ej. en EUR) llegan con costoUsd=0 aunque precioOC > 0.
  items = items.map((r) => {
    if (
      String(r.tipo || '').trim() === 'Servicios' &&
      Number(r.total_usd || 0) === 0 &&
      Number(r.cantidad ?? 1) > 0
    ) {
      const fallback = Number(r.precio_final || 0) || Number(r.precio_dolar || 0);
      if (fallback > 0) {
        return { ...r, total_usd: Math.round(fallback * 100) / 100 };
      }
    }
    return r;
  });

  const almacenList = splitCsvParam(params.get('almacen'), true);
  const tipoList = splitCsvParam(params.get('tipo'));
  const catList = splitCsvParam(params.get('categoria'));
  const clasifList = splitCsvParam(params.get('clasificacion') || params.get('tipo_costo'));
  const tipoEquipoList = splitCsvParam(params.get('tipo_equipo'));
  const proyectoFilter = (params.get('proyecto') || '').trim().toLowerCase();
  const ctaList = splitCsvParam(params.get('cta') || params.get('cuenta_aux'), true);
  const fechaDesde = (params.get('fecha_desde') || '').trim();
  const fechaHasta = (params.get('fecha_hasta') || '').trim();
  const search = (params.get('search') || '').trim().toLowerCase();

  if (almacenList.length > 0) {
    items = items.filter((r) => almacenList.includes(String(r.almacen || '').trim().toUpperCase()));
  }
  if (tipoList.length > 0) {
    items = items.filter((r) => {
      const t = String(r.tipo || '').trim();
      return tipoList.some((tl) => {
        if (tl === 'SOLO_SIP') return t === 'Consumos' || t === 'Consumos SIP' || t === 'Servicios';
        if (tl === 'Consumos') return t === 'Consumos' || t === 'Consumos SIP';
        return t === tl;
      });
    });
  }
  if (catList.length > 0) {
    items = items.filter((r) => catList.includes(String(r.categoria || '').trim()));
  }
  if (clasifList.length > 0) {
    items = items.filter((r) => {
      const dtc = String(r.datos_tipo_costo || '').trim();
      return clasifList.some((c) => c.toLowerCase() === dtc.toLowerCase());
    });
  }
  if (tipoEquipoList.length > 0) {
    items = items.filter((r) => {
      const dte = String(r.datos_tipo_equipo || r.tipo_equipo || '').trim().toLowerCase();
      return tipoEquipoList.some((te) => te.toLowerCase() === dte);
    });
  }
  if (proyectoFilter) {
    items = items.filter((r) => {
      const hay = `${r.datos_descripcion || ''} ${r.cuenta_aux || ''}`.toLowerCase();
      return hay.includes(proyectoFilter);
    });
  }
  if (ctaList.length > 0) {
    items = items.filter((r) => {
      const cta = String(r.cuenta_aux || '').trim().toUpperCase();
      const mot = String(r.motivo || '').toUpperCase();
      for (const c of ctaList) {
        if (c === 'STOCK_ALMACEN' && !cta && (mot.includes('REPOSIC') || mot.includes('STOCK'))) return true;
        if ((c === 'SIN_ASIGNAR' || c === 'SIN ASIGNAR') && !cta && !mot.includes('REPOSIC') && !mot.includes('STOCK')) return true;
        if (cta === c) return true;
      }
      return false;
    });
  }
  if (fechaDesde) items = items.filter((r) => String(r.fecha || '') >= fechaDesde);
  if (fechaHasta) items = items.filter((r) => String(r.fecha || '') <= fechaHasta);
  if (search) {
    items = items.filter((r) => {
      const hay = [
        r.numero, r.pedido, r.sc, r.oc, r.codigo, r.descripcion, r.motivo,
        r.solicitante, r.cuenta_aux, r.ceco, r.apellidos_nombres, r.datos_descripcion, r.equipo,
      ]
        .map((v) => String(v || '').toLowerCase())
        .join(' ');
      return hay.includes(search);
    });
  }

  let matTotal = 0;
  let servTotal = 0;
  let mdoTotal = 0;
  let modExtTotal = 0;
  let hmTotal = 0;
  let indTotal = 0;
  let extTotal = 0;
  let intTotal = 0;
  let opexTotal = 0;
  let admonTotal = 0;
  let horasTotal = 0;
  let granTotal = 0;
  const ctaAgg: Record<string, { cuenta_aux: string; total: number; rows: number; datos_descripcion: string; datos_tipo_costo: string }> = {};

  for (const r of items) {
    const usd = Number(r.total_usd || 0);
    granTotal += usd;
    const t = String(r.tipo || '');
    const dtc = String(r.datos_tipo_costo || '');
    if (t === 'Materiales Directos' || t === 'Consumos' || t === 'Consumos SIP') matTotal += usd;
    else if (t === 'Servicios') servTotal += usd;
    else if (t === 'Mano de Obra Directa ECO' || (t.includes('Mano de Obra') && t.includes('ECO'))) mdoTotal += usd;
    else if (t.includes('Mano de Obra')) modExtTotal += usd;
    else if (t === 'Horas Maquina') hmTotal += usd;
    if (t.includes('Indirecto')) indTotal += usd;

    if (dtc === 'Externo') extTotal += usd;
    else if (dtc === 'Interno') intTotal += usd;
    if (dtc.includes('OPEX')) opexTotal += usd;
    if (dtc === 'Admon') admonTotal += usd;

    const hrs = r.horas_intervencion !== null && r.horas_intervencion !== undefined
      ? Number(r.horas_intervencion || 0)
      : (t.includes('Mano de Obra') ? Number(r.cantidad || 0) : 0);
    horasTotal += hrs;

    const cta = String(r.cuenta_aux || '').trim().toUpperCase();
    if (cta) {
      if (!ctaAgg[cta]) {
        ctaAgg[cta] = {
          cuenta_aux: cta,
          total: 0,
          rows: 0,
          datos_descripcion: r.datos_descripcion || '',
          datos_tipo_costo: dtc,
        };
      }
      ctaAgg[cta].total += usd;
      ctaAgg[cta].rows += 1;
    }
  }

  const topCuentas = Object.values(ctaAgg)
    .sort((a, b) => b.total - a.total)
    .slice(0, 15)
    .map((x) => ({ ...x, total: Math.round(x.total * 100) / 100 }));

  const sortBy = params.get('sort_by') || 'fecha';
  const order = params.get('order') || 'DESC';
  const sorted = sortRows(items, sortBy, order, 'fecha');

  const page = Math.max(1, Number(params.get('page') || 1));
  const limit = Number(params.get('limit') || 50);
  const sliced = isExport || limit > 1000 ? sorted : sorted.slice((page - 1) * limit, page * limit);

  return jsonResponse({
    totales: {
      total_count: sorted.length,
      gran_total: Math.round(granTotal * 100) / 100,
      mat_total: Math.round(matTotal * 100) / 100,
      serv_total: Math.round(servTotal * 100) / 100,
      consumos_total: Math.round(matTotal * 100) / 100,
      servicios_total: Math.round(servTotal * 100) / 100,
      mdo_total: Math.round(mdoTotal * 100) / 100,
      mod_ext_total: Math.round(modExtTotal * 100) / 100,
      hm_total: Math.round(hmTotal * 100) / 100,
      ind_total: Math.round(indTotal * 100) / 100,
      ext_total: Math.round(extTotal * 100) / 100,
      int_total: Math.round(intTotal * 100) / 100,
      opex_total: Math.round(opexTotal * 100) / 100,
      admon_total: Math.round(admonTotal * 100) / 100,
      horas_total: Math.round(horasTotal * 100) / 100,
    },
    top_cuentas: topCuentas,
    page,
    limit,
    items: sliced,
    totalCount: sorted.length,
    totalMontoUSD: Math.round(granTotal * 100) / 100,
  });
}

function isComprasRec(r: any): boolean {
  const est = String(r.estatus_oc || '').toUpperCase();
  const rec = String(r.recepcion || '').trim().toUpperCase();
  const cantRec = Number(r.cantidad_recibida || 0);
  return est.includes('RECEP') || !['', '-', 'N/A', 'NULL', 'NONE'].includes(rec) || cantRec > 0;
}

function isComprasServ(r: any): boolean {
  const cod = String(r.codigo || '').trim().toUpperCase();
  const tip = String(r.tipo || '');
  const cat = String(r.categoria || '').toUpperCase();
  return cod.startsWith('SE') || tip === 'Servicios' || cat === 'SERVICIOS';
}

async function handleCompras(params: URLSearchParams): Promise<Response> {
  const mesList = splitCsvParams(params.getAll('mes')).map((m) => m.toLowerCase());
  const [raw, liveBatches] = await Promise.all([
    loadStaticJson('compras.json'),
    fetchLiveSipBatches(mesList.length === 1 ? mesList[0] : 'todos', 2026).catch(() => []),
  ]);
  const baseCompras = mergeComprasWithLiveSipBatches(Array.isArray(raw?.items) ? raw.items : [], liveBatches);
  let items: any[] = applyRecepcionOverrides(
    applyPagoOverrides(baseCompras)
  ).filter((r) => !String(r.comprador || '').toUpperCase().includes('PROCESO ANULADO'));

  const fechaDesde = (params.get('fecha_desde') || '').trim();
  const fechaHasta = (params.get('fecha_hasta') || '').trim();
  const clasifList = splitCsvParams(params.getAll('clasificacion')).map((c) => c.toLowerCase());
  const ctaList = splitCsvParams([...params.getAll('cta'), ...params.getAll('cuenta_aux')], true);
  const catList = splitCsvParams(params.getAll('categoria'));
  const tipoList = splitCsvParams(params.getAll('tipo'));
  const estOcList = splitCsvParams(params.getAll('estatus_oc'), true);
  const adminList = splitCsvParams(params.getAll('administracion'), true);
  const condList = splitCsvParams(params.getAll('condicion'), true);
  const kpiList = splitCsvParams(params.getAll('estado_kpi'), true);
  const search = (params.get('search') || '').trim().toLowerCase();

  // Clasificación breakdown over base year
  const clasifMap: Record<string, { clasificacion: string; count: number; total_usd: number }> = {};
  for (const r of items) {
    const cl = String(r.clasificacion || 'Sin Clasificar');
    if (!clasifMap[cl]) clasifMap[cl] = { clasificacion: cl, count: 0, total_usd: 0 };
    clasifMap[cl].count += 1;
    clasifMap[cl].total_usd += Number(r.total_usd || 0);
  }
  const clasificacionesProyecto = Object.values(clasifMap)
    .map((x) => ({ ...x, total_usd: Math.round(x.total_usd * 100) / 100 }))
    .sort((a, b) => b.total_usd - a.total_usd || b.count - a.count);

  if (mesList.length > 0) {
    items = items.filter((r) => mesList.includes(String(r.nombre_mes || '').trim().toLowerCase()));
  }
  if (fechaDesde) items = items.filter((r) => String(r.fecha || '') >= fechaDesde);
  if (fechaHasta) items = items.filter((r) => String(r.fecha || '') <= fechaHasta);
  if (clasifList.length > 0) {
    items = items.filter((r) => clasifList.includes(String(r.clasificacion || '').trim().toLowerCase()));
  }
  if (catList.length > 0) {
    items = items.filter((r) => catList.includes(String(r.categoria || '').trim()));
  }
  if (tipoList.length > 0) {
    items = items.filter((r) => tipoList.includes(String(r.tipo || '').trim()));
  }
  if (estOcList.length > 0) {
    items = items.filter((r) => {
      const est = String(r.estatus_oc || '').trim().toUpperCase();
      return estOcList.includes(est === 'NO RECEPCIONADO' ? 'APROBADO' : est);
    });
  }
  if (adminList.length > 0) {
    items = items.filter((r) => adminList.includes(String(r.administracion || '').trim().toUpperCase()));
  }
  if (condList.length > 0) {
    items = items.filter((r) => condList.includes(String(r.condicion || '').trim().toUpperCase()));
  }
  if (search) {
    items = items.filter((r) => {
      const hay = [
        r.almacen, r.sc, r.oc, r.recepcion, r.codigo, r.descripcion, r.motivo,
        r.proveedor, r.comprador, r.solicitante, r.cuenta_aux, r.estatus_oc, r.administracion, r.condicion,
      ]
        .map((v) => String(v || '').toLowerCase())
        .join(' ');
      return hay.includes(search);
    });
  }

  // Desglose por Cuenta Auxiliar (antes de filtrar por cuenta_aux para permitir cambiar fácil)
  const ctaMap: Record<string, any> = {};
  for (const r of items) {
    const rawCta = String(r.cuenta_aux || '').trim().toUpperCase();
    const motUp = String(r.motivo || '').toUpperCase();
    const ctaKey = rawCta || ((motUp.includes('REPOSIC') || motUp.includes('STOCK')) ? 'STOCK_ALMACEN' : 'SIN_ASIGNAR');
    if (!ctaMap[ctaKey]) {
      ctaMap[ctaKey] = {
        cuenta_aux: ctaKey,
        descripcion_cuenta:
          String(r.datos_descripcion || '').trim() ||
          (ctaKey === 'STOCK_ALMACEN'
            ? 'Reposición de Stock de Almacén (sin proyecto directo)'
            : ctaKey === 'SIN_ASIGNAR'
            ? 'Pendiente de Cuenta Auxiliar en SIP'
            : ''),
        tipo_costo:
          String(r.datos_tipo_costo || '').trim() ||
          (ctaKey === 'STOCK_ALMACEN' ? 'Stock Almacén' : 'Otros'),
        total_count: 0,
        total_usd: 0,
        recep_count: 0,
        recep_total: 0,
        sin_recep_count: 0,
        sin_recep_total: 0,
        serv_ejecutados_count: 0,
        serv_ejecutados_total: 0,
        serv_no_ejecutados_count: 0,
        serv_no_ejecutados_total: 0,
      };
    }
    const entry = ctaMap[ctaKey];
    if (!entry.descripcion_cuenta && String(r.datos_descripcion || '').trim()) {
      entry.descripcion_cuenta = String(r.datos_descripcion).trim();
    }
    if ((entry.tipo_costo === 'Otros' || !entry.tipo_costo) && String(r.datos_tipo_costo || '').trim()) {
      entry.tipo_costo = String(r.datos_tipo_costo).trim();
    }
    const usd = Number(r.total_usd || 0);
    const serv = isComprasServ(r);
    const rec = isComprasRec(r);
    entry.total_count += 1;
    entry.total_usd += usd;
    if (serv) {
      if (rec) {
        entry.serv_ejecutados_count += 1;
        entry.serv_ejecutados_total += usd;
      } else {
        entry.serv_no_ejecutados_count += 1;
        entry.serv_no_ejecutados_total += usd;
      }
    } else {
      if (rec) {
        entry.recep_count += 1;
        entry.recep_total += usd;
      } else {
        entry.sin_recep_count += 1;
        entry.sin_recep_total += usd;
      }
    }
  }
  const cuentasDesglose = Object.values(ctaMap)
    .map((e: any) => ({
      ...e,
      total_usd: Math.round(e.total_usd * 100) / 100,
      recep_total: Math.round(e.recep_total * 100) / 100,
      sin_recep_total: Math.round(e.sin_recep_total * 100) / 100,
      serv_ejecutados_total: Math.round(e.serv_ejecutados_total * 100) / 100,
      serv_no_ejecutados_total: Math.round(e.serv_no_ejecutados_total * 100) / 100,
    }))
    .sort((a: any, b: any) => b.total_usd - a.total_usd || b.total_count - a.total_count);

  if (ctaList.length > 0) {
    items = items.filter((r) => {
      const rawCta = String(r.cuenta_aux || '').trim().toUpperCase();
      const motUp = String(r.motivo || '').toUpperCase();
      const ctaKey = rawCta || ((motUp.includes('REPOSIC') || motUp.includes('STOCK')) ? 'STOCK_ALMACEN' : 'SIN_ASIGNAR');
      return ctaList.includes(ctaKey) || (rawCta && ctaList.includes(rawCta));
    });
  }

  // Totales before KPI filter
  let granTotal = 0;
  let servTotal = 0;
  let matTotal = 0;
  let recepCount = 0;
  let recepTotal = 0;
  let sinRecepCount = 0;
  let sinRecepTotal = 0;
  let sinRecepConOcCount = 0;
  let sinRecepSinOcCount = 0;
  let servEjCount = 0;
  let servEjTotal = 0;
  let servNoEjCount = 0;
  let servNoEjTotal = 0;

  for (const r of items) {
    const usd = Number(r.total_usd || 0);
    const serv = isComprasServ(r);
    const rec = isComprasRec(r);
    const conOc = !['', '-', 'NULL'].includes(String(r.oc || '').trim().toUpperCase());
    granTotal += usd;
    if (serv) {
      servTotal += usd;
      if (rec) {
        servEjCount += 1;
        servEjTotal += usd;
      } else {
        servNoEjCount += 1;
        servNoEjTotal += usd;
      }
    } else {
      matTotal += usd;
      if (rec) {
        recepCount += 1;
        recepTotal += usd;
      } else {
        sinRecepCount += 1;
        sinRecepTotal += usd;
        if (conOc) sinRecepConOcCount += 1;
        else sinRecepSinOcCount += 1;
      }
    }
  }

  let filteredItems = items;
  if (kpiList.length > 0) {
    filteredItems = items.filter((r) => {
      const serv = isComprasServ(r);
      const rec = isComprasRec(r);
      const conOc = !['', '-', 'NULL'].includes(String(r.oc || '').trim().toUpperCase());
      return kpiList.some((k) => {
        if (k === 'RECEPCIONADAS') return !serv && rec;
        if (k === 'SIN_RECEPCION') return !serv && !rec;
        if (k === 'SIN_RECEPCION_CON_OC') return !serv && !rec && conOc;
        if (k === 'SERVICIOS_EJECUTADOS') return serv && rec;
        if (k === 'SERVICIOS_NO_EJECUTADOS') return serv && !rec;
        return false;
      });
    });
  }

  const filteredTotal = filteredItems.reduce((acc, r) => acc + Number(r.total_usd || 0), 0);
  const sortBy = params.get('sort_by') || 'fecha';
  const order = params.get('order') || 'DESC';
  const sorted = sortRows(filteredItems, sortBy, order, 'fecha');

  const page = Math.max(1, Number(params.get('page') || 1));
  const limit = Number(params.get('limit') || 50);
  const sliced = limit > 1000 ? sorted : sorted.slice((page - 1) * limit, page * limit);
  const mapped = sliced.map((r: any) => ({
    ...r,
    id: r.id,
    almacen: r.almacen || '',
    solicitudCompra: r.sc || '',
    fechaSolicitud: r.fecha_solicitud || r.fecha || '',
    estatusSC: r.estatus_sc || '',
    fechaAprobacion: r.fecha_aprobacion || '',
    ordenCompra: r.oc || '',
    fechaOC: r.fecha_oc || '',
    estatusOC: r.estatus_oc || '',
    recepcion: r.recepcion && r.recepcion !== '-' && r.recepcion !== 'null' ? String(r.recepcion).trim() : '',
    fechaRecepcion: String(r.fecha_recepcion || r.fechaRecepcion || '').trim(),
    recepcionManual: Boolean(r.recepcion_manual),
    codigo: r.codigo || '',
    descripcion: r.descripcion || '',
    categoria: r.categoria || (r.tipo === 'Servicios' ? 'SERVICIOS' : 'Materiales Directos'),
    cantidadSolicitada: r.cantidad_solicitada ?? 0,
    cantidadOC: r.cantidad_oc ?? 0,
    cantidadRecepcionada: r.cantidad_recibida ?? 0,
    cantidadPendiente:
      r.cantidad_pendiente ?? Math.max(0, (r.cantidad_oc || r.cantidad_solicitada || 0) - (r.cantidad_recibida || 0)),
    unidad: r.unidad || 'UND',
    cuentaAuxiliar: r.cuenta_aux || '',
    solicitante: r.solicitante || '',
    comprador: r.comprador || '',
    proveedor: String(r.proveedor || '').trim(),
    precioBs: r.precio_bs ?? 0,
    precioUnitario: r.precio_unitario ?? 0,
    totalUSD: r.total_usd ?? 0,
    motivo: r.motivo || '',
    administracion: r.administracion || '',
    condicion: r.condicion || '',
    montoOrden: r.monto_orden ?? 0,
    monedaOrden: r.moneda_orden || '',
    pagosRealizados: r.pagos_realizados ?? 0,
    cantidadPagos: r.cantidad_pagos ?? 0,
    anticipoPorcentaje: r.anticipo_porcentaje ?? null,
    nombre_mes: r.nombre_mes || '',
    tipo: r.tipo || '',
    renglon: r.renglon || '',
    posicion: r.posicion || '',
    esReclasificado: !!(r.ajuste && String(r.ajuste).includes('CORREGIDO')),
  }));

  return jsonResponse({
    totales: {
      total_count: items.length,
      gran_total: Math.round(granTotal * 100) / 100,
      serv_total: Math.round(servTotal * 100) / 100,
      mat_total: Math.round(matTotal * 100) / 100,
      recep_count: recepCount,
      recep_total: Math.round(recepTotal * 100) / 100,
      sin_recep_count: sinRecepCount,
      sin_recep_total: Math.round(sinRecepTotal * 100) / 100,
      sin_recep_con_oc_count: sinRecepConOcCount,
      sin_recep_sin_oc_count: sinRecepSinOcCount,
      serv_ejecutados_count: servEjCount,
      serv_ejecutados_total: Math.round(servEjTotal * 100) / 100,
      serv_no_ejecutados_count: servNoEjCount,
      serv_no_ejecutados_total: Math.round(servNoEjTotal * 100) / 100,
      filtered_count: sorted.length,
      filtered_total: Math.round(filteredTotal * 100) / 100,
    },
    clasificacionesProyecto,
    clasificaciones_proyecto: clasificacionesProyecto,
    cuentasDesglose,
    cuentas_desglose: cuentasDesglose,
    top_cuentas: cuentasDesglose.slice(0, 15),
    page,
    limit,
    totalPages: Math.ceil(sorted.length / (limit || 50)),
    items: mapped,
    rows: mapped,
    totalCount: sorted.length,
    total: sorted.length,
    totalMontoUSD: Math.round(filteredTotal * 100) / 100,
  });
}

async function handleConsumos(params: URLSearchParams): Promise<Response> {
  const mesList = splitCsvParam(params.get('mes')).map((m) => m.toLowerCase());
  const monthsToLoad = mesList.length > 0 ? mesList.filter((m) => MESES_ORDER.includes(m)) : MESES_ORDER;

  const [loaded, liveBatches] = await Promise.all([
    Promise.all(monthsToLoad.map((m) => loadStaticJson(`unificada_${m}.json`).catch(() => ({ items: [] })))),
    fetchLiveSipBatches(mesList.length === 1 ? mesList[0] : 'todos', 2026).catch(() => []),
  ]);
  let items: any[] = [];
  for (const d of loaded) {
    if (Array.isArray(d?.items)) {
      for (const r of d.items) {
        const t = String(r.tipo || '');
        if (t === 'Materiales Directos' || t === 'Consumos' || t === 'Consumos SIP') {
          items.push(r);
        }
      }
    }
  }
  if (liveBatches.length > 0) {
    items = mergeMasterWithLiveSipBatches(items, liveBatches).filter((r: any) => {
      const t = String(r.tipo || '');
      const mesName = String(r.nombre_mes || '').toLowerCase();
      if (mesList.length > 0 && mesName && !monthsToLoad.includes(mesName)) return false;
      return t === 'Materiales Directos' || t === 'Consumos' || t === 'Consumos SIP';
    });
  }

  const catList = splitCsvParam(params.get('categoria'));
  const ctaList = splitCsvParam(params.get('cta') || params.get('cuenta_aux'), true);
  const fechaDesde = (params.get('fecha_desde') || '').trim();
  const fechaHasta = (params.get('fecha_hasta') || '').trim();
  const search = (params.get('search') || '').trim().toLowerCase();

  if (catList.length > 0) {
    items = items.filter((r) => catList.includes(String(r.categoria || '').trim()));
  }
  if (ctaList.length > 0) {
    items = items.filter((r) => {
      const cta = String(r.cuenta_aux || '').trim().toUpperCase();
      const mot = String(r.motivo || '').toUpperCase();
      for (const c of ctaList) {
        if (c === 'STOCK_ALMACEN' && !cta && (mot.includes('REPOSIC') || mot.includes('STOCK'))) return true;
        if ((c === 'SIN_ASIGNAR' || c === 'SIN ASIGNAR') && !cta && !mot.includes('REPOSIC') && !mot.includes('STOCK')) return true;
        if (cta === c) return true;
      }
      return false;
    });
  }
  if (fechaDesde) items = items.filter((r) => String(r.fecha || '') >= fechaDesde);
  if (fechaHasta) items = items.filter((r) => String(r.fecha || '') <= fechaHasta);
  if (search) {
    items = items.filter((r) =>
      [r.numero, r.pedido, r.codigo, r.descripcion, r.motivo, r.solicitante, r.cuenta_aux, r.almacen]
        .map((v) => String(v || '').toLowerCase())
        .join(' ')
        .includes(search)
    );
  }

  const totalMontoUSD = items.reduce((sum, r) => sum + Number(r.total_usd || 0), 0);
  const sorted = sortRows(items, params.get('sort_by') || 'fecha', params.get('order') || 'DESC', 'fecha');
  const page = Math.max(1, Number(params.get('page') || 1));
  const limit = Number(params.get('limit') || 100);
  const sliced = limit > 1000 ? sorted : sorted.slice((page - 1) * limit, page * limit);

  const mapped = sliced.map((r: any) => ({
    id: r.id,
    almacen: r.almacen || '',
    numero: r.numero || '',
    pedido: r.pedido || '',
    fecha: r.fecha || '',
    nombre_mes: r.nombre_mes || '',
    codigo: r.codigo || '',
    descripcion: r.descripcion || '',
    cantidad: r.cantidad ?? 0,
    unidad: r.unidad || 'UND',
    cuentaAuxiliar: r.cuenta_aux || '',
    solicitante: r.solicitante || '',
    motivo: r.motivo || '',
    categoria: r.categoria || 'Materiales Directos',
    costoUnitario: r.precio_final ?? 0,
    totalUSD: r.total_usd ?? 0,
    esReclasificado: !!(r.ajuste && String(r.ajuste).includes('CORREGIDO')),
  }));

  return jsonResponse({
    totalCount: sorted.length,
    totalMontoUSD: Math.round(totalMontoUSD * 100) / 100,
    page,
    limit,
    totalPages: Math.ceil(sorted.length / (limit || 100)),
    items: mapped,
  });
}

export async function sipApiFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const urlStr = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
  const u = new URL(urlStr, typeof window !== 'undefined' ? window.location.origin : 'http://localhost');
  const path = u.pathname;
  const params = u.searchParams;

  try {
    if (path === '/api/unificada') return await handleUnificada(params, false);
    if (path === '/api/unificada/export') return await handleUnificada(params, true);
    if (path === '/api/consumos') return await handleConsumos(params);
    if (path === '/api/compras') return await handleCompras(params);

    if (path === '/api/compras/editar-pago' && init?.method === 'POST') {
      const body = init.body ? JSON.parse(String(init.body)) : {};
      const raw = localStorage.getItem('timaca_compras_pago_overrides');
      const map = raw ? JSON.parse(raw) : {};
      const patch = {
        condicion: String(body.condicion || '').trim().toUpperCase(),
        anticipo_porcentaje: Number(body.anticipoPorcentaje || 0),
      };
      if (body.aplicarATodaLaOC && body.oc) {
        map[`OC:${String(body.oc).trim().toUpperCase()}`] = patch;
      } else if (body.id) {
        map[String(body.id)] = patch;
      }
      localStorage.setItem('timaca_compras_pago_overrides', JSON.stringify(map));
      return jsonResponse({ success: true, ...patch, updatedRows: 1 });
    }

    if (path === '/api/compras/editar-recepcion' && init?.method === 'POST') {
      const body = init.body ? JSON.parse(String(init.body)) : {};
      const limpiar = Boolean(body.limpiar);
      const recepcionVal = limpiar ? '' : String(body.recepcion || 'RECEPCIONADA').trim().toUpperCase() || 'RECEPCIONADA';
      const fechaVal = limpiar ? '' : String(body.fechaRecepcion || '').trim();
      const motivoVal = String(body.motivo || '').trim();
      const aplicarOC = Boolean(body.aplicarATodaOC);
      const ocVal = String(body.oc || '').trim().toUpperCase();
      const recordId = String(body.recordId || '').trim();

      if (recepcionVal && !fechaVal) {
        return jsonResponse({ success: false, error: 'Debe indicar la fecha de recepción' }, 400);
      }

      const rawOv = localStorage.getItem('timaca_compras_recepcion_overrides');
      const mapOv = rawOv ? JSON.parse(rawOv) : {};
      const patch = limpiar
        ? null
        : { recepcion: recepcionVal, fecha_recepcion: fechaVal, recepcion_manual: 1 };

      // Registrar en auditoría local para que aparezca en Correcciones / Recepciones Manuales y Excel
      const comprasRaw = await loadStaticJson('compras.json');
      const comprasItems: any[] = Array.isArray(comprasRaw?.items) ? comprasRaw.items : [];
      const matched = aplicarOC && ocVal
        ? comprasItems.filter((x) => String(x.oc || '').trim().toUpperCase() === ocVal)
        : comprasItems.filter((x) => String(x.id) === recordId);

      const rawAud = localStorage.getItem('timaca_correcciones_recepcion_manual');
      let audList: any[] = rawAud ? JSON.parse(rawAud) : [];
      if (!Array.isArray(audList)) audList = [];

      const nowIso = new Date().toISOString().slice(0, 19).replace('T', ' ');
      const targetRows = matched.length > 0 ? matched : [{ id: recordId, oc: ocVal, sc: '', ano: 2026, nombre_mes: '', fecha: fechaVal, codigo: '', descripcion: '', total_usd: 0, recepcion: '' }];

      // Limpiar cualquier clave heredada OC:<oc> y guardar/eliminar por recordId individual
      if (ocVal) delete mapOv[`OC:${ocVal}`];
      for (const r of targetRows) {
        const rOc = String(r.oc || '').trim().toUpperCase();
        if (rOc) delete mapOv[`OC:${rOc}`];
        const rid = String(r.id || '').trim();
        if (!rid) continue;
        if (limpiar || !patch) {
          delete mapOv[rid];
        } else {
          mapOv[rid] = patch;
        }
      }
      localStorage.setItem('timaca_compras_recepcion_overrides', JSON.stringify(mapOv));

      const mesFromDate = (f: string, fb: string) => {
        if (f && f.length >= 7 && f[4] === '-') {
          const idx = Number(f.slice(5, 7)) - 1;
          if (idx >= 0 && idx < MESES_ORDER.length) return MESES_ORDER[idx];
        }
        return (fb || '').toLowerCase();
      };

      // Remover entradas previas del mismo recordId (o de la misma OC si aplicarOC) para mantener el estado vigente sin duplicar
      const affectedIds = new Set(targetRows.map((r) => String(r.id)));
      audList = audList.filter((a) => !affectedIds.has(String(a.recordId)));

      const usuarioVal = String(body.usuario || getActiveCostosUsername()).trim() || getActiveCostosUsername();
      const newEntries: any[] = [];

      if (!limpiar) {
        for (const r of targetRows) {
          const doc = `${r.sc || ''} / ${r.oc || ocVal || ''}`.replace(/^[\s/]+|[\s/]+$/g, '') || '-';
          const mesRec = mesFromDate(fechaVal || r.fecha || '', r.nombre_mes || '');
          const anoRec = fechaVal && fechaVal.length >= 4 && /^\d{4}/.test(fechaVal) ? Number(fechaVal.slice(0, 4)) : Number(r.ano || 2026);
          const entry = {
            id: `RECMAN-${r.id}`,
            tipoCorreccion: 'recepcion_manual',
            modulo: 'Compras SIP (Recepción Manual)',
            recordId: String(r.id),
            ano: anoRec,
            nombreMes: mesRec,
            fechaMovimiento: fechaVal || r.fecha || '',
            fechaCorreccion: nowIso,
            documento: doc,
            codigo: r.codigo || '',
            descripcion: r.descripcion || '',
            cuentaAuxiliar: r.cuenta_aux || '',
            recepcion: recepcionVal,
            fechaRecepcion: fechaVal,
            valorAnterior: r.recepcion && r.recepcion !== '-' ? String(r.recepcion) : 'Sin recepción en SIP',
            valorNuevo: `${recepcionVal} | Fecha: ${fechaVal}`,
            montoUSD: Math.round(Number(r.total_usd || 0) * 100) / 100,
            motivo: motivoVal || `Recepción manual (${targetRows.length} fila(s)${aplicarOC && ocVal ? ' - toda la OC' : ''})`,
            usuario: usuarioVal,
          };
          audList.unshift(entry);
          newEntries.push(entry);
        }
      }
      localStorage.setItem('timaca_correcciones_recepcion_manual', JSON.stringify(audList));

      if (limpiar) {
        await revertCloudRecepcionesManuales(Array.from(affectedIds));
      } else if (newEntries.length > 0) {
        await upsertCloudRecepcionesManuales(newEntries);
      }

      return jsonResponse({
        success: true,
        updatedRows: targetRows.length,
        recepcion: recepcionVal,
        fechaRecepcion: fechaVal,
        oc: aplicarOC && ocVal ? ocVal : '',
      });
    }

    if (path === '/api/correcciones/revertir' && init?.method === 'POST') {
      const body = init.body ? JSON.parse(String(init.body)) : {};
      const itemId = String(body.id || '').trim();
      const tipo = String(body.tipoCorreccion || '').trim().toLowerCase();
      const recordId = String(body.recordId || '').trim();

      if (tipo === 'recepcion_manual') {
        const rawOv = localStorage.getItem('timaca_compras_recepcion_overrides');
        const mapOv = rawOv ? JSON.parse(rawOv) : {};
        if (recordId) delete mapOv[recordId];
        localStorage.setItem('timaca_compras_recepcion_overrides', JSON.stringify(mapOv));

        const rawAud = localStorage.getItem('timaca_correcciones_recepcion_manual');
        const audList: any[] = rawAud ? JSON.parse(rawAud) : [];
        const filtered = audList.filter((a) => String(a.id) !== itemId && (!recordId || String(a.recordId) !== recordId));
        localStorage.setItem('timaca_correcciones_recepcion_manual', JSON.stringify(filtered));
        await revertCloudRecepcionesManuales([recordId || itemId]);
        return jsonResponse({ success: true });
      }

      if (tipo === 'pago' && recordId) {
        const rawPago = localStorage.getItem('timaca_compras_pago_overrides');
        if (rawPago) {
          const mapPago = JSON.parse(rawPago);
          delete mapPago[recordId];
          localStorage.setItem('timaca_compras_pago_overrides', JSON.stringify(mapPago));
        }
        return jsonResponse({ success: true });
      }

      return jsonResponse({
        success: false,
        error: 'Este cambio histórico proviene de la base de datos del servidor local; reviértalo desde el backend local o edite el registro directamente.',
      }, 400);
    }

    if (path === '/api/servicios-ejecutados') {
      const mesList = splitCsvParam(params.get('mes')).map((m) => m.toLowerCase());
      const [raw, liveBatches] = await Promise.all([
        loadStaticJson('servicios_ejecutados.json'),
        fetchLiveSipBatches(mesList.length === 1 ? mesList[0] : 'todos', 2026).catch(() => []),
      ]);
      let items: any[] = mergeServiciosEjecutadosWithLiveSipBatches(Array.isArray(raw?.items) ? raw.items : [], liveBatches);
      let hastaMax = raw?.hasta || '07/12/2026';
      const maxIso = items.reduce((mx, r) => (r?.fecha && String(r.fecha) > mx ? String(r.fecha).slice(0, 10) : mx), '');
      if (maxIso && /^\d{4}-\d{2}-\d{2}$/.test(maxIso)) {
        const [yy, mm, dd] = maxIso.split('-');
        hastaMax = `${dd}/${mm}/${yy}`;
      }
      const clasifList = splitCsvParam(params.get('clasificacion')).map((c) => c.toLowerCase());
      const fechaDesde = (params.get('fecha_desde') || '').trim();
      const fechaHasta = (params.get('fecha_hasta') || '').trim();
      const search = (params.get('search') || '').trim().toLowerCase();

      const clasifMap: Record<string, { clasificacion: string; count: number; total_usd: number }> = {};
      for (const r of items) {
        const cl = String(r.clasificacion || 'Sin Clasificar');
        if (!clasifMap[cl]) clasifMap[cl] = { clasificacion: cl, count: 0, total_usd: 0 };
        clasifMap[cl].count += 1;
        clasifMap[cl].total_usd += Number(r.costoUsd || 0);
      }
      const clasificacionesProyecto = Object.values(clasifMap)
        .map((x) => ({ ...x, total_usd: Math.round(x.total_usd * 100) / 100 }))
        .sort((a, b) => b.total_usd - a.total_usd || b.count - a.count);

      if (mesList.length > 0) items = items.filter((r) => mesList.includes(String(r.nombre_mes || '').toLowerCase()));
      if (clasifList.length > 0) items = items.filter((r) => clasifList.includes(String(r.clasificacion || '').toLowerCase()));
      if (fechaDesde) items = items.filter((r) => String(r.fecha || '') >= fechaDesde);
      if (fechaHasta) items = items.filter((r) => String(r.fecha || '') <= fechaHasta);
      if (search) {
        items = items.filter((r) =>
          [r.almacen, r.nroSol, r.orden, r.cuenta, r.codigo, r.descripcion, r.proveedor, r.solicitado, r.motivo, r.odt]
            .map((v) => String(v || '').toLowerCase())
            .join(' ')
            .includes(search)
        );
      }

      const sortBy = params.get('sort_by') || 'fecha';
      const order = params.get('order') || 'DESC';
      const sorted = sortRows(items, sortBy, order, 'fecha');
      const page = Math.max(1, Number(params.get('page') || 1));
      const limit = Number(params.get('limit') || 50);
      const sliced = limit > 1000 ? sorted : sorted.slice((page - 1) * limit, page * limit);

      const totalUsd = sorted.reduce((s, r) => s + Number(r.costoUsd || 0), 0);
      const totalBs = sorted.reduce((s, r) => s + Number(r.costoBs || 0), 0);
      const ordenesUnicas = new Set(sorted.map((r) => r.orden).filter(Boolean)).size;
      const proveedoresUnicos = new Set(sorted.map((r) => r.proveedor).filter(Boolean)).size;

      return jsonResponse({
        success: true,
        desde: raw?.desde || '01/01/2026',
        hasta: hastaMax,
        totales: {
          total_count: sorted.length,
          total_usd: Math.round(totalUsd * 100) / 100,
          total_bs: Math.round(totalBs * 100) / 100,
          ordenes_unicas: ordenesUnicas,
          proveedores_unicos: proveedoresUnicos,
        },
        clasificacionesProyecto,
        page,
        limit,
        totalPages: Math.ceil(sorted.length / (limit || 50)),
        totalCount: sorted.length,
        items: sliced,
      });
    }

    if (path === '/api/filtros') {
      const anoF = (params.get('ano') || '2026').trim().toLowerCase();
      if (anoF === '2025') return jsonResponse(await loadStaticJson('filtros_2025.json'));
      const f26 = await loadStaticJson('filtros_2026.json');
      if (anoF === 'todos') {
        const f25 = await loadStaticJson('filtros_2025.json').catch(() => null);
        if (f25) {
          const ctaMap = new Map<string, any>();
          for (const c of [...(f26.cuentas || []), ...(f25.cuentas || [])]) {
            const k = String(c?.cuenta || '').toUpperCase();
            if (k && !ctaMap.has(k)) ctaMap.set(k, c);
          }
          return jsonResponse({
            ...f26,
            anos: [2026, 2025],
            tipos: Array.from(new Set([...(f26.tipos || []), ...(f25.tipos || [])])),
            clasificaciones: Array.from(new Set([...(f26.clasificaciones || []), ...(f25.clasificaciones || [])])),
            categorias: Array.from(new Set([...(f26.categorias || []), ...(f25.categorias || [])])),
            tipos_equipo: Array.from(new Set([...(f26.tipos_equipo || []), ...(f25.tipos_equipo || [])])),
            cuentas: Array.from(ctaMap.values()),
          });
        }
      }
      return jsonResponse({ ...f26, anos: [2026, 2025] });
    }
    if (path === '/api/status') {
      try {
        const liveRes = await fetch(urlStr, { cache: 'no-store', signal: AbortSignal.timeout(5000) });
        if (liveRes.ok) {
          const liveJson = await liveRes.json();
          if (liveJson && liveJson.lastSync) return jsonResponse(liveJson);
        }
      } catch {
        // Fallback a status.json + último lote vivo en Supabase
      }
      const [statusData, liveBatches] = await Promise.all([
        loadStaticJson('status.json'),
        fetchLiveSipBatches('todos', 2026).catch(() => []),
      ]);
      const latestSync = liveBatches.reduce((mx, b) => (b?.synced_at && b.synced_at > mx ? b.synced_at : mx), statusData?.lastSync || '');
      return jsonResponse({ ...statusData, lastSync: latestSync || statusData?.lastSync });
    }
    if (path === '/api/cuentas-auxiliares-definiciones') {
      try {
        const liveRes = await fetch(urlStr, { cache: 'no-store', signal: AbortSignal.timeout(8000) });
        if (liveRes.ok) {
          const liveData = await liveRes.json();
          if (liveData && (Array.isArray(liveData.items) || Array.isArray(liveData.cuentas) || liveData.totalActivas)) {
            return jsonResponse(liveData);
          }
        }
      } catch {
        // Fallback al snapshot local si el túnel SIP no responde
      }
      return jsonResponse(await loadStaticJson('cuentas_auxiliares.json'));
    }

    if (path === '/api/informe-correcciones') {
      const data = await loadStaticJson('informe_correcciones.json');
      const ano = (params.get('ano') || '2026').toLowerCase();
      const mes = (params.get('mes') || 'todos').toLowerCase();
      const tipo = (params.get('tipo') || 'todos').toLowerCase();
      let localRecs: any[] = [];
      try {
        const rawAud = localStorage.getItem('timaca_correcciones_recepcion_manual');
        if (rawAud) {
          const parsed = JSON.parse(rawAud);
          if (Array.isArray(parsed)) localRecs = parsed;
        }
      } catch {
        localRecs = [];
      }
      const baseItems: any[] = Array.isArray(data?.items) ? data.items : [];
      const localIds = new Set(localRecs.map((x) => String(x.id)));
      let items: any[] = [...localRecs, ...baseItems.filter((x) => !localIds.has(String(x.id)))];
      if (ano !== 'todos') items = items.filter((x) => String(x.ano || '2026') === ano);
      if (mes !== 'todos') items = items.filter((x) => String(x.nombreMes || '').toLowerCase() === mes);
      if (tipo !== 'todos') items = items.filter((x) => String(x.tipoCorreccion || '').toLowerCase() === tipo);
      const porTipo = { cuenta_aux: 0, pago: 0, horas_hombre: 0, capex_flota: 0, recepcion_manual: 0 } as Record<string, number>;
      let usdTotal = 0;
      for (const it of items) {
        porTipo[it.tipoCorreccion] = (porTipo[it.tipoCorreccion] || 0) + 1;
        usdTotal += Number(it.montoUSD || 0);
      }
      return jsonResponse({
        success: true,
        ano,
        mes,
        tipo,
        resumen: { total: items.length, porTipo, totalUsdImpactado: Math.round(usdTotal * 100) / 100 },
        items,
      });
    }

    const applyEcoOverrides = (entry: any, mesKey: string) => {
      if (!entry || !Array.isArray(entry.registrosDetalle)) return entry;
      try {
        const raw = localStorage.getItem('timaca_eco_cuenta_overrides');
        if (!raw) return entry;
        const map = JSON.parse(raw) as Record<string, any>;
        const patchedRegs = entry.registrosDetalle.map((row: any) => {
          const cod = String(row.codigo || '').trim().toUpperCase();
          const ov = map[`${mesKey}|ID:${row.id}`] || (cod ? map[`${mesKey}|COD:${cod}`] : undefined);
          if (!ov) return row;
          return {
            ...row,
            cuenta_aux: ov.cuentaAux || row.cuenta_aux,
            datos_descripcion: ov.datosDescripcion || row.datos_descripcion,
            datos_tipo_costo: ov.tipoCosto || row.datos_tipo_costo,
            tipo_equipo: ov.tipoEquipo || row.tipo_equipo,
          };
        });
        return { ...entry, registrosDetalle: patchedRegs };
      } catch {
        return entry;
      }
    };

    if (path === '/api/horas-hombre/asignar-cuenta' && init?.method === 'POST') {
      const body = init.body ? JSON.parse(String(init.body)) : {};
      const mesKey = String(body.mes || 'noviembre').toLowerCase().trim();
      const codigo = String(body.codigo || '').trim().toUpperCase();
      const nuevaCuenta = String(body.cuentaAux || '').trim().toUpperCase();
      const aplicarTodo = Boolean(body.aplicarATodoElEquipo);
      const ov = {
        cuentaAux: nuevaCuenta,
        datosDescripcion: String(body.datosDescripcion || '').trim(),
        tipoCosto: String(body.tipoCosto || '').trim(),
        tipoEquipo: String(body.tipoEquipo || '').trim(),
      };
      const raw = localStorage.getItem('timaca_eco_cuenta_overrides');
      const map = raw ? JSON.parse(raw) : {};
      if (aplicarTodo && codigo) {
        map[`${mesKey}|COD:${codigo}`] = ov;
      } else if (body.id) {
        map[`${mesKey}|ID:${body.id}`] = ov;
      }
      localStorage.setItem('timaca_eco_cuenta_overrides', JSON.stringify(map));

      const anoHh = String(body.ano || '2026').trim();
      const all = await loadStaticJson(anoHh === '2025' ? 'resumen_mensual_2025.json' : 'resumen_mensual.json');
      const baseEntry = all?.[mesKey]?.['horas-hombre'] || all?.['todos']?.['horas-hombre'] || {};
      const updatedHh = applyEcoOverrides(baseEntry, mesKey);
      const regs = Array.isArray(updatedHh?.registrosDetalle) ? updatedHh.registrosDetalle : [];
      const updatedCount = aplicarTodo && codigo
        ? regs.filter((r: any) => String(r.codigo || '').trim().toUpperCase() === codigo).length
        : (body.id ? 1 : 0);

      return jsonResponse({
        success: true,
        updatedCount,
        cuentaAux: nuevaCuenta,
        datosDescripcion: ov.datosDescripcion,
        tipoCosto: ov.tipoCosto,
        tipoEquipo: ov.tipoEquipo,
        horasHombre: updatedHh,
      });
    }

    const resumenRoutes = [
      'resumen-ejecutivo', 'capex', 'mantto-activos', 'mantto-gruas',
      'mantto-infra', 'admon', 'horas-hombre',
    ];
    for (const r of resumenRoutes) {
      if (path === `/api/${r}`) {
        const anoReq = (params.get('ano') || '2026').trim();
        const all = await loadStaticJson(anoReq === '2025' ? 'resumen_mensual_2025.json' : 'resumen_mensual.json');
        const mes = (params.get('mes') || 'noviembre').toLowerCase();
        let entry = all?.[mes]?.[r] || all?.['todos']?.[r] || {};
        if (r === 'horas-hombre') entry = applyEcoOverrides(entry, mes);
        return jsonResponse(entry);
      }
    }

    if (path === '/api/horas-hombre/cuentas-catalogo') {
      const f = await loadStaticJson('filtros_2026.json');
      return jsonResponse({
        cuentas: (f?.cuentas || []).map((c: any) => ({
          cuenta: String(c?.cuenta || ''),
          descripcion: String(c?.descripcion || c?.nombre || ''),
          tipo_equipo: String(c?.tipo_equipo || ''),
          tipo_costo: String(c?.tipoCosto || c?.tipo_costo || ''),
        })),
      });
    }

    if (path === '/api/reclasificaciones') {
      const inf = await loadStaticJson('informe_correcciones.json');
      return jsonResponse(Array.isArray(inf?.items) ? inf.items : []);
    }

    if (path === '/api/correcciones/buscar') {
      return jsonResponse({ items: [], total: 0 });
    }

    // Fallback al endpoint real si existe un backend en vivo
    return await fetch(input, init);
  } catch (err: any) {
    return jsonResponse({ success: false, error: err?.message || 'Error en adaptador SIP' }, 500);
  }
}
