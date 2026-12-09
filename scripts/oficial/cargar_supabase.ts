/**
 * SIGMA · Etapa 1B
 * Carga el dataset oficial generado por `master_oficial.ts` en las tablas
 * `sigma_oficial_*` de Supabase usando la `SUPABASE_SERVICE_ROLE_KEY`.
 *
 * Requisitos en `.env` (o variables de entorno locales, nunca en el repositorio):
 *   VITE_SUPABASE_URL="https://tu-proyecto.supabase.co"
 *   SUPABASE_SERVICE_ROLE_KEY="tu-service-role-key"
 *
 * Uso:
 *   npx tsx scripts/oficial/cargar_supabase.ts
 */

import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { createClient, SupabaseClient } from '@supabase/supabase-js';

const ROOT = process.cwd();
const OUT_DIR = path.join(ROOT, 'datos_fuente', 'salida_1b');
const BATCH_SIZE = 1000;

function cargarEnvLocal() {
  const envPath = path.join(ROOT, '.env');
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    let val = trimmed.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) process.env[key] = val;
  }
}

async function leerJsonl<T>(filePath: string): Promise<T[]> {
  const out: T[] = [];
  const rl = readline.createInterface({
    input: fs.createReadStream(filePath, { encoding: 'utf8' }),
    crlfDelay: Infinity,
  });
  for await (const line of rl) {
    if (line.trim()) out.push(JSON.parse(line) as T);
  }
  return out;
}

async function insertarEnLotes(
  supabase: SupabaseClient,
  tabla: string,
  filas: Record<string, unknown>[],
  cargaId: string
) {
  for (let i = 0; i < filas.length; i += BATCH_SIZE) {
    const lote = filas.slice(i, i + BATCH_SIZE).map((f) => ({ ...f, carga_id: cargaId }));
    const { error } = await supabase.from(tabla).insert(lote);
    if (error) {
      throw new Error(`Error insertando en ${tabla} (lote ${i}–${i + lote.length}): ${error.message}`);
    }
    if ((i + lote.length) % 10000 === 0 || i + lote.length === filas.length) {
      console.log(`  ${tabla}: ${i + lote.length}/${filas.length}`);
    }
  }
}

async function main() {
  cargarEnvLocal();
  const url = process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    throw new Error(
      'Faltan VITE_SUPABASE_URL (o SUPABASE_URL) y SUPABASE_SERVICE_ROLE_KEY en .env o en el entorno.'
    );
  }

  const metaPath = path.join(OUT_DIR, 'meta.json');
  if (!fs.existsSync(metaPath)) {
    throw new Error(`No existe ${metaPath}. Ejecuta primero: npx tsx scripts/oficial/master_oficial.ts`);
  }
  const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));

  const items = await leerJsonl<Record<string, unknown>>(path.join(OUT_DIR, 'items.jsonl'));
  const modHm = await leerJsonl<Record<string, unknown>>(path.join(OUT_DIR, 'mod_hm_agregado.jsonl'));
  const totMes = JSON.parse(fs.readFileSync(path.join(OUT_DIR, 'totales_mes.json'), 'utf8')) as Record<string, unknown>[];
  const totCta = JSON.parse(fs.readFileSync(path.join(OUT_DIR, 'totales_cuenta.json'), 'utf8')) as Record<string, unknown>[];

  const supabase = createClient(url, serviceKey, { auth: { persistSession: false } });

  const { data: carga, error: errCarga } = await supabase
    .from('sigma_oficial_cargas')
    .insert({
      archivo: meta.archivo,
      hoja: meta.hoja,
      hash_archivo: meta.hash_archivo,
      filas_leidas: meta.filas_leidas_excel,
      filas_cargadas: items.length,
      incluye_conciliacion: true,
      estado: 'en_proceso',
      cargado_por: process.env.SIGMA_CARGADO_POR ?? 'Alejandra',
    })
    .select('id')
    .single();

  if (errCarga || !carga) {
    throw new Error(`No se pudo crear registro en sigma_oficial_cargas: ${errCarga?.message}`);
  }

  const cargaId = carga.id as string;
  console.log(`Carga iniciada: ${cargaId}`);

  try {
    await insertarEnLotes(supabase, 'sigma_oficial_items', items, cargaId);
    await insertarEnLotes(supabase, 'sigma_oficial_mod_hm', modHm, cargaId);
    await insertarEnLotes(supabase, 'sigma_oficial_totales_mes', totMes, cargaId);
    await insertarEnLotes(supabase, 'sigma_oficial_totales_cuenta', totCta, cargaId);

    await supabase
      .from('sigma_oficial_cargas')
      .update({ estado: 'reemplazada' })
      .eq('estado', 'activa')
      .neq('id', cargaId);

    await supabase
      .from('sigma_oficial_cargas')
      .update({ estado: 'activa' })
      .eq('id', cargaId);

    console.log('Carga completada y activada.');
  } catch (err) {
    await supabase
      .from('sigma_oficial_cargas')
      .update({ estado: 'fallida', notas: String(err) })
      .eq('id', cargaId);
    throw err;
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
