/**
 * SIGMA · Etapa 2B: Calibración por registro de junio 2026 (Materiales y Servicios)
 *
 * Cruza los registros de SIP en vivo (`costos_sip_live_batches`, lote `2026-junio`,
 * o `unificada_junio.json` si se pasa `--fallback-json`) contra `sigma_oficial_items`
 * (o `datos_fuente/salida_1b/items.jsonl`) por (vale / pedido / código / cuenta_aux).
 *
 * Regla D17: este script NO contiene cifras. Los resultados se escriben únicamente en
 * `datos_fuente/calibracion_junio_sip.md` (ignorado por Git).
 */

import fs from 'fs';
import path from 'path';

const ROOT = process.cwd();
const SUPABASE_URL = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || 'https://apwohxxbenrizyuibmst.supabase.co').replace(/\/+$/, '');
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || 'sb_publishable_rYUYypBWwijf6TI_bkjf6g_xAbfvx_k';

const useFallbackJson = process.argv.includes('--fallback-json');

function fmtVe(n) {
  const rounded = Math.round(Number(n) || 0);
  return rounded.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

function makeKey(vale, pedido, codigo, cuenta) {
  const doc = String(vale || pedido || '').trim().toUpperCase();
  const cod = String(codigo || '').trim().toUpperCase();
  const cta = String(cuenta || '').trim().toUpperCase();
  return `${doc}|${cod}|${cta}`;
}

async function fetchSipJuneLive() {
  const url = `${SUPABASE_URL}/rest/v1/costos_sip_live_batches?batch_key=eq.2026-junio&select=batch_key,synced_at,master_items,compras_items,consumos_items,stats&limit=1`;
  const res = await fetch(url, {
    headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` },
  });
  if (!res.ok) return null;
  const rows = await res.json();
  if (!Array.isArray(rows) || rows.length === 0) return null;
  return rows[0];
}

function loadMasterJuneItems() {
  const jsonlPath = path.join(ROOT, 'datos_fuente/salida_1b/items.jsonl');
  if (!fs.existsSync(jsonlPath)) {
    throw new Error('Falta datos_fuente/salida_1b/items.jsonl (generado por scripts/oficial/master_oficial.ts).');
  }
  const lines = fs.readFileSync(jsonlPath, 'utf-8').split(/\r?\n/).filter(Boolean);
  const items = [];
  for (const line of lines) {
    const r = JSON.parse(line);
    if (r.anio === 2026 && r.mes === 6 && (r.categoria === 'Materiales Directos' || r.categoria === 'Servicios Directos')) {
      items.push(r);
    }
  }
  return items;
}

async function main() {
  const liveBatch = await fetchSipJuneLive();
  let sipItems = [];
  let sipSourceLabel = '';

  if (liveBatch && Array.isArray(liveBatch.master_items) && liveBatch.master_items.length > 0) {
    sipItems = liveBatch.master_items;
    sipSourceLabel = `costos_sip_live_batches (2026-junio, synced_at=${liveBatch.synced_at})`;
  } else if (useFallbackJson) {
    const raw = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/data/sip/unificada_junio.json'), 'utf-8'));
    sipItems = Array.isArray(raw) ? raw : (raw.items || []);
    sipSourceLabel = 'public/data/sip/unificada_junio.json (respaldo local mientras se sincroniza 2026-junio en SIP en vivo)';
  } else {
    console.error('No existe el lote 2026-junio en costos_sip_live_batches. Sincroniza junio desde SIP en vivo o ejecuta con --fallback-json para diagnóstico.');
    process.exit(1);
  }

  const masterItems = loadMasterJuneItems();

  // Indexar Master por clave (vale/pedido | codigo | cuenta_aux)
  const masterMap = new Map();
  for (const m of masterItems) {
    const k = makeKey(m.vale, m.pedido, m.codigo, m.cuenta_aux);
    if (!masterMap.has(k)) masterMap.set(k, []);
    masterMap.get(k).push(m);
  }

  // Indexar SIP por clave (numero/pedido | codigo | cuenta_aux)
  const sipMatServ = sipItems.filter((r) => {
    const t = String(r.tipo || '').toLowerCase();
    return t.includes('material') || t.includes('servic');
  });
  const sipMap = new Map();
  for (const s of sipMatServ) {
    const k = makeKey(s.numero, s.pedido, s.codigo, s.cuenta_aux);
    if (!sipMap.has(k)) sipMap.set(k, []);
    sipMap.get(k).push(s);
  }

  let matchedCount = 0;
  let reclasificadosMatServ = 0;
  let reclasificadosUsd = 0;
  const movPorCategoria = new Map();
  const soloMaster = { count: 0, usd: 0, porCat: {} };
  const soloSip = { count: 0, usd: 0, porTipo: {} };

  for (const [k, mList] of masterMap.entries()) {
    const sList = sipMap.get(k);
    if (!sList) {
      for (const m of mList) {
        soloMaster.count += 1;
        soloMaster.usd += Number(m.total_usd || 0);
        soloMaster.porCat[m.categoria] = (soloMaster.porCat[m.categoria] || 0) + Number(m.total_usd || 0);
      }
      continue;
    }
    matchedCount += mList.length;
    const mCat = mList[0].categoria;
    const sTipo = String(sList[0].tipo || '');
    const movKey = `${sTipo} -> ${mCat}`;
    movPorCategoria.set(movKey, (movPorCategoria.get(movKey) || 0) + 1);

    const sIsServ = sTipo.toLowerCase().includes('servic');
    const mIsServ = mCat === 'Servicios Directos';
    if (sIsServ !== mIsServ) {
      reclasificadosMatServ += 1;
      reclasificadosUsd += mList.reduce((acc, x) => acc + Number(x.total_usd || 0), 0);
    }
  }

  for (const [k, sList] of sipMap.entries()) {
    if (!masterMap.has(k)) {
      for (const s of sList) {
        soloSip.count += 1;
        soloSip.usd += Number(s.total_usd || 0);
        const t = String(s.tipo || 'Sin tipo');
        soloSip.porTipo[t] = (soloSip.porTipo[t] || 0) + Number(s.total_usd || 0);
      }
    }
  }

  const lines = [
    '# Calibración por registro · Junio 2026 (Materiales y Servicios)',
    '',
    `- Fuente SIP: ${sipSourceLabel}`,
    `- Registros en Master junio (Mat/Serv): ${masterItems.length}`,
    `- Registros en SIP junio (Mat/Serv): ${sipMatServ.length}`,
    `- Claves coincidentes: ${matchedCount}`,
    `- Coincidencias con cambio de categoría (Materiales <-> Servicios): ${reclasificadosMatServ} (${fmtVe(reclasificadosUsd)} USD)`,
    '',
    '## Mapeo tipo SIP -> categoría Master en registros coincidentes',
    ...Array.from(movPorCategoria.entries()).map(([k, v]) => `- ${k}: ${v} claves`),
    '',
    `## Solo en Master (no encontrados en SIP por vale/OC+código+cuenta): ${soloMaster.count} registros · ${fmtVe(soloMaster.usd)} USD`,
    ...Object.entries(soloMaster.porCat).map(([k, v]) => `- ${k}: ${fmtVe(v)} USD`),
    '',
    `## Solo en SIP (no encontrados en Master por vale/OC+código+cuenta): ${soloSip.count} registros · ${fmtVe(soloSip.usd)} USD`,
    ...Object.entries(soloSip.porTipo).map(([k, v]) => `- ${k}: ${fmtVe(v)} USD`),
    '',
  ];

  const outPath = path.join(ROOT, 'datos_fuente/calibracion_junio_sip.md');
  fs.writeFileSync(outPath, lines.join('\n'), 'utf-8');
  console.log(`Calibración guardada en datos_fuente/calibracion_junio_sip.md (coincidentes=${matchedCount}, soloMaster=${soloMaster.count}, soloSip=${soloSip.count}, reclasificados=${reclasificadosMatServ})`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
