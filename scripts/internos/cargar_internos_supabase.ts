/**
 * SIGMA · Etapa 11A
 * Pobla `sigma_internos_reclasif_nic16` y `sigma_internos_mod_eco` en Supabase
 * usando la `SUPABASE_SERVICE_ROLE_KEY`.
 *
 * Sin datos personales (D17): no guarda nombres de trabajadores, cédulas ni
 * tarifas por persona; solo totales agrupados por (anio, mes, semana,
 * clasificacion, cuenta_aux, tipo_equipo).
 *
 * Requisitos en `.env` (nunca en el repositorio):
 *   VITE_SUPABASE_URL="https://tu-proyecto.supabase.co"
 *   SUPABASE_SERVICE_ROLE_KEY="tu-service-role-key"
 *
 * Uso:
 *   npx tsx scripts/internos/cargar_internos_supabase.ts
 */

import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';

const ROOT = process.cwd();
const DANIELA_DIR = path.join(ROOT, 'public', 'data', 'daniela');
const ANIO = 2026;
const MESES_NOMBRES = [
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
];

const CLASIFS_INTERNOS_VALIDAS = new Set([
  'Interno',
  'Mantto Flota (OPEX)',
  'Mantto Infraestructura (OPEX)',
  'Admon',
]);

function cargarEnvLocal() {
  for (const file of ['.env', '.env.local']) {
    const envPath = path.join(ROOT, file);
    if (!fs.existsSync(envPath)) continue;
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
}

function clasificarEco(tipoCostoRaw?: string | null): string | null {
  const tc = String(tipoCostoRaw || '').trim();
  if (CLASIFS_INTERNOS_VALIDAS.has(tc)) return tc;
  return null;
}

async function main() {
  cargarEnvLocal();
  const url = process.env.VITE_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    console.error('Faltan VITE_SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY en .env');
    process.exit(1);
  }

  const supabase = createClient(url, serviceKey, { auth: { persistSession: false } });

  // 1. Reclasificación NIC 16: lista de (anio, mes, cuenta_aux) desde capex_2026_*.json (sin montos)
  const reclasifRows: Array<{
    anio: number;
    mes: number;
    cuenta_aux: string;
    descripcion: string | null;
    tipo_equipo: string | null;
    motivo: string | null;
    origen: string;
    activo: boolean;
  }> = [];

  // 1. Reclasificación NIC 16: lista de (anio, mes, cuenta_aux) desde capex_2026_*.json (solo desde octubre 2026 en adelante, sin montos)
  for (let i = 9; i < MESES_NOMBRES.length; i++) {
    const mesNum = i + 1;
    const file = path.join(DANIELA_DIR, `capex_${ANIO}_${MESES_NOMBRES[i]}.json`);
    if (!fs.existsSync(file)) continue;
    const json = JSON.parse(fs.readFileSync(file, 'utf8'));
    const lista = json?.activosProductivos?.activosCapexMes || [];
    for (const eq of lista) {
      const cta = String(eq.cuenta_aux || '').trim();
      if (!cta) continue;
      reclasifRows.push({
        anio: ANIO,
        mes: mesNum,
        cuenta_aux: cta,
        descripcion: eq.descripcion ? String(eq.descripcion).trim() : null,
        tipo_equipo: eq.tipo_equipo ? String(eq.tipo_equipo).trim() : null,
        motivo: eq.motivoCapex ? String(eq.motivoCapex).trim() : 'Reclasificación NIC 16 (Suite Anterior)',
        origen: 'suite_anterior',
        activo: true,
      });
    }
  }

  // Limpiar y recargar año 2026 para que coincida exactamente con la lista oficial
  const { error: errDelRec } = await supabase
    .from('sigma_internos_reclasif_nic16')
    .delete()
    .eq('anio', ANIO)
    .eq('origen', 'suite_anterior');
  if (errDelRec) throw errDelRec;

  if (reclasifRows.length > 0) {
    const { error: errInsRec } = await supabase
      .from('sigma_internos_reclasif_nic16')
      .upsert(reclasifRows, { onConflict: 'anio,mes,cuenta_aux' });
    if (errInsRec) throw errInsRec;
  }
  console.log(`sigma_internos_reclasif_nic16: ${reclasifRows.length} equipo-meses cargados.`);

  // 2. MOD/HH de ECO (julio 2026 en adelante), agregada sin datos personales
  const modRows: Array<{
    anio: number;
    mes: number;
    semana: number;
    clasificacion: string;
    cuenta_aux: string;
    tipo_equipo: string | null;
    horas: number;
    total_usd: number;
    trabajadores_distintos: number;
    registros: number;
    fuente: string;
  }> = [];

  const noEncajan: Record<string, number> = {};

  for (let mesNum = 7; mesNum <= 12; mesNum++) {
    const mesNombre = MESES_NOMBRES[mesNum - 1];
    const file = path.join(DANIELA_DIR, `horas_hombre_${ANIO}_${mesNombre}.json`);
    if (!fs.existsSync(file)) continue;
    const json = JSON.parse(fs.readFileSync(file, 'utf8'));
    const regs = Array.isArray(json?.registrosDetalle) ? json.registrosDetalle : [];

    const agg = new Map<
      string,
      {
        anio: number;
        mes: number;
        semana: number;
        clasificacion: string;
        cuenta_aux: string;
        tipo_equipo: string | null;
        horas: number;
        total_usd: number;
        trabajadores: Set<string>;
        registros: number;
      }
    >();

    for (const r of regs) {
      const rawTc = String(r.tipo_costo || 'SIN_TIPO_COSTO').trim();
      const clasif = clasificarEco(rawTc);
      if (!clasif) {
        if (rawTc !== 'Externo') {
          noEncajan[`${mesNombre}:${rawTc}`] = (noEncajan[`${mesNombre}:${rawTc}`] || 0) + 1;
        }
        continue;
      }

      const semana = Number(r.semana) || 0;
      const cta = String(r.cuenta_aux || 'Sin cuenta').trim() || 'Sin cuenta';
      const tipoEq = r.tipo_equipo ? String(r.tipo_equipo).trim() : null;
      const key = `${semana}|${clasif}|${cta}|${tipoEq || ''}`;

      let entry = agg.get(key);
      if (!entry) {
        entry = {
          anio: ANIO,
          mes: mesNum,
          semana,
          clasificacion: clasif,
          cuenta_aux: cta,
          tipo_equipo: tipoEq,
          horas: 0,
          total_usd: 0,
          trabajadores: new Set<string>(),
          registros: 0,
        };
        agg.set(key, entry);
      }

      entry.horas += Number(r.hh) || 0;
      entry.total_usd += Number(r.total_usd) || 0;
      entry.registros += 1;
      const trabKey = String(r.trabajador || '').trim();
      if (trabKey) entry.trabajadores.add(trabKey);
    }

    for (const e of agg.values()) {
      modRows.push({
        anio: e.anio,
        mes: e.mes,
        semana: e.semana,
        clasificacion: e.clasificacion,
        cuenta_aux: e.cuenta_aux,
        tipo_equipo: e.tipo_equipo,
        horas: Math.round(e.horas * 100) / 100,
        total_usd: Math.round(e.total_usd * 10000) / 10000,
        trabajadores_distintos: e.trabajadores.size,
        registros: e.registros,
        fuente: 'eco_horas_hombre',
      });
    }
  }

  const { error: errDelMod } = await supabase
    .from('sigma_internos_mod_eco')
    .delete()
    .eq('anio', ANIO)
    .gte('mes', 7);
  if (errDelMod) throw errDelMod;

  for (let i = 0; i < modRows.length; i += 500) {
    const batch = modRows.slice(i, i + 500);
    const { error: errInsMod } = await supabase
      .from('sigma_internos_mod_eco')
      .insert(batch);
    if (errInsMod) throw errInsMod;
  }

  console.log(`sigma_internos_mod_eco: ${modRows.length} filas agregadas cargadas (jul–dic ${ANIO}).`);
  if (Object.keys(noEncajan).length > 0) {
    console.warn('Registros ECO excluidos por no pertenecer a CAPEX/Flota/Infra/Admon ni Externo:', noEncajan);
  }
}

main().catch((err) => {
  console.error('Error en carga Internos:', err);
  process.exit(1);
});
