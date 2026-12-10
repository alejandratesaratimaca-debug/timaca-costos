/**
 * SIGMA · Etapa 1B
 * Convierte la hoja `Unificada` de `datos_fuente/Master_Unificado_Junio_2026.xlsx`
 * en el dataset oficial (2024 → junio 2026) sin datos personales, aplica la
 * conciliación D16 y genera la corrida en seco contra `datos_fuente/LINEA_BASE.md`.
 *
 * Uso:
 *   npx tsx scripts/oficial/master_oficial.ts
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import * as XLSX from 'xlsx';

const ROOT = process.cwd();
const EXCEL_PATH = path.join(ROOT, 'datos_fuente', 'Master_Unificado_Junio_2026.xlsx');
const CSV_CONCILIACION_PATH = path.join(ROOT, 'datos_fuente', 'AJUSTES_CONCILIACION_2026_ENE_JUN.csv');
const OUT_DIR = path.join(ROOT, 'datos_fuente', 'salida_1b');
const HOJA_OBJETIVO = 'Unificada';
const ANIO_MIN = 2024;
const ANIO_MAX = 2026;

const MESES_MAP: Record<string, number> = {
  enero: 1,
  febrero: 2,
  marzo: 3,
  abril: 4,
  mayo: 5,
  junio: 6,
  julio: 7,
  agosto: 8,
  septiembre: 9,
  setiembre: 9,
  octubre: 10,
  noviembre: 11,
  diciembre: 12,
};

const MESES_NOMBRE: Record<number, string> = {
  1: 'enero',
  2: 'febrero',
  3: 'marzo',
  4: 'abril',
  5: 'mayo',
  6: 'junio',
  7: 'julio',
  8: 'agosto',
  9: 'septiembre',
  10: 'octubre',
  11: 'noviembre',
  12: 'diciembre',
};

const CATEGORIAS_MAP: Record<string, string> = {
  'materiales directos': 'Materiales Directos',
  'servicios': 'Servicios Directos',
  'servicios directos': 'Servicios Directos',
  'mano de obra directa': 'Mano de Obra Directa',
  'horas maquina': 'Horas Máquina',
  'horas máquina': 'Horas Máquina',
  'costos indirectos': 'Costos Indirectos',
};

const CATEGORIAS_ORDEN = [
  'Materiales Directos',
  'Servicios Directos',
  'Mano de Obra Directa',
  'Horas Máquina',
  'Costos Indirectos',
];

type TipoLinea = 'Normal' | 'Ajuste' | 'Ajuste de conciliación';

interface ItemOficial {
  anio: number;
  mes: number;
  clasificacion: string;
  categoria: string;
  voz_gasto: string | null;
  cuenta_aux: string | null;
  ceco: string | null;
  almacen: string | null;
  fecha: string | null;
  vale: string | null;
  pedido: string | null;
  codigo: string | null;
  descripcion: string | null;
  cantidad: number | null;
  unidad: string | null;
  precio_final: number | null;
  precio_usd: number | null;
  total_usd: number;
  ajuste: string | null;
  es_ajuste: boolean;
  tipo_linea: TipoLinea;
  origen: 'Master' | 'Ajuste de conciliación';
  motivo: string | null;
  semana: number | null;
  fecha_hasta: string | null;
  area: string | null;
  actividad: string | null;
  tiempo_total: string | null;
  equipo: string | null;
  posesion: string | null;
  tarifa: number | null;
  tipo_equipo: string | null;
  cuenta_descripcion: string | null;
  cuenta_tipo_equipo: string | null;
  cuenta_sysman: string | null;
  cuenta_zona: string | null;
  linea_produccion: string | null;
  agrupador_linea_prod: string | null;
  fila_origen: number | null;
}

interface ModHmAgregado {
  anio: number;
  mes: number;
  semana: number;
  clasificacion: string;
  categoria: 'Mano de Obra Directa' | 'Horas Máquina';
  nivel_agrupacion: 'cuenta_semana' | 'tipo_equipo_semana';
  cuenta_aux: string | null;
  tipo_equipo: string | null;
  horas: number | null;
  total_usd: number;
  trabajadores_distintos: number | null;
  registros: number;
}

interface TotalMesRow {
  anio: number;
  mes: number;
  clasificacion: string;
  categoria: string;
  tipo_linea: TipoLinea;
  total_usd: number;
  filas: number;
}

interface TotalCuentaRow {
  anio: number;
  mes: number;
  clasificacion: string;
  cuenta_aux: string;
  categoria: string;
  tipo_linea: TipoLinea;
  total_usd: number;
  filas: number;
}

interface AjusteCsvRow {
  tipo: string;
  mesNombre: string;
  mes: number;
  cuenta_auxiliar: string;
  categoria: string;
  master_usd: number;
  ajuste_usd: number;
  final_usd: number;
  metodo: string;
}

function cleanStr(v: unknown): string | null {
  if (v === null || v === undefined) return null;
  const s = String(v).trim();
  return s === '' ? null : s;
}

function toNum(v: unknown): number | null {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function round4(n: number): number {
  return Math.round((n + Number.EPSILON) * 10000) / 10000;
}

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function toIsoDate(v: unknown): string | null {
  if (v === null || v === undefined || v === '') return null;
  if (v instanceof Date && !Number.isNaN(v.getTime())) {
    return v.toISOString().slice(0, 10);
  }
  const s = String(v).trim();
  const m = s.match(/^(\d{4}-\d{2}-\d{2})/);
  return m ? m[1] : null;
}

function normalizarCategoria(raw: unknown, fila: number): string {
  const s = cleanStr(raw);
  if (!s) throw new Error(`Fila ${fila}: columna Tipo vacía.`);
  const key = s.toLowerCase();
  const oficial = CATEGORIAS_MAP[key];
  if (!oficial) {
    throw new Error(`Fila ${fila}: valor de Tipo no reconocido: "${s}"`);
  }
  return oficial;
}

function normalizarMes(raw: unknown, fila: number): number {
  const s = cleanStr(raw);
  if (!s) throw new Error(`Fila ${fila}: Nombre del mes vacío.`);
  const m = MESES_MAP[s.toLowerCase()];
  if (!m) throw new Error(`Fila ${fila}: Nombre del mes no reconocido: "${s}"`);
  return m;
}

function normalizarAjuste(raw: unknown): {
  ajuste: string | null;
  es_ajuste: boolean;
  tipo_linea: TipoLinea;
} {
  const s = cleanStr(raw);
  if (!s) return { ajuste: null, es_ajuste: false, tipo_linea: 'Normal' };
  const lower = s.toLowerCase();
  if (lower === 'normalizacion' || lower === 'normalización') {
    return { ajuste: 'Normalización', es_ajuste: true, tipo_linea: 'Ajuste' };
  }
  return { ajuste: s, es_ajuste: false, tipo_linea: 'Normal' };
}

function parseCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      out.push(cur);
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur);
  return out;
}

function leerAjustesCsv(csvPath: string): AjusteCsvRow[] {
  const raw = fs.readFileSync(csvPath, 'utf8').replace(/^\uFEFF/, '');
  const lines = raw.split(/\r?\n/).filter((l) => l.trim() !== '');
  if (lines.length < 2) return [];
  const header = parseCsvLine(lines[0]).map((h) => h.trim());
  const idx = (col: string) => {
    const i = header.indexOf(col);
    if (i < 0) throw new Error(`Falta columna "${col}" en ${csvPath}`);
    return i;
  };
  const out: AjusteCsvRow[] = [];
  for (let r = 1; r < lines.length; r++) {
    const cols = parseCsvLine(lines[r]);
    const mesNombre = cols[idx('mes')].trim().toLowerCase();
    const mes = MESES_MAP[mesNombre];
    if (!mes) throw new Error(`Mes no reconocido en CSV línea ${r + 1}: ${mesNombre}`);
    out.push({
      tipo: cols[idx('tipo')].trim(),
      mesNombre,
      mes,
      cuenta_auxiliar: cols[idx('cuenta_auxiliar')].trim(),
      categoria: cols[idx('categoria')].trim(),
      master_usd: Number(cols[idx('master_usd')]),
      ajuste_usd: Number(cols[idx('ajuste_usd')]),
      final_usd: Number(cols[idx('final_usd')]),
      metodo: cols[idx('metodo')].trim(),
    });
  }
  return out;
}

function fmtUsd(n: number): string {
  const neg = n < 0 ? '−' : '';
  const abs = Math.abs(n);
  const [ent, dec] = abs.toFixed(2).split('.');
  const entMiles = ent.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${neg}${entMiles},${dec}`;
}

function fmtUsdInt(n: number): string {
  const neg = n < 0 ? '−' : '';
  const ent = Math.round(Math.abs(n)).toString();
  return `${neg}${ent.replace(/\B(?=(\d{3})+(?!\d))/g, '.')}`;
}

function main() {
  if (!fs.existsSync(EXCEL_PATH)) {
    throw new Error(`No existe ${EXCEL_PATH}`);
  }
  if (!fs.existsSync(CSV_CONCILIACION_PATH)) {
    throw new Error(`No existe ${CSV_CONCILIACION_PATH}`);
  }

  console.log('Leyendo archivo Excel...');
  const fileBuf = fs.readFileSync(EXCEL_PATH);
  const hashArchivo = crypto.createHash('sha256').update(fileBuf).digest('hex');

  const wb = XLSX.read(fileBuf, { sheets: [HOJA_OBJETIVO], cellDates: true });
  const ws = wb.Sheets[HOJA_OBJETIVO];
  if (!ws) throw new Error(`No se encontró la hoja "${HOJA_OBJETIVO}"`);

  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, {
    defval: null,
    raw: true,
  });

  const items: ItemOficial[] = [];
  let filas2023Excluidas = 0;
  let filasFueraRango = 0;

  // Acumuladores en memoria para MOD y HM (sin guardar nombres en ningún archivo)
  interface ModAcc {
    anio: number;
    mes: number;
    semana: number;
    clasificacion: string;
    nivel_agrupacion: 'cuenta_semana' | 'tipo_equipo_semana';
    cuenta_aux: string | null;
    tipo_equipo: string | null;
    total_usd: number;
    personas: Set<string>;
    registros: number;
  }
  interface HmAcc {
    anio: number;
    mes: number;
    semana: number;
    clasificacion: string;
    cuenta_aux: string | null;
    tipo_equipo: string | null;
    horas: number;
    total_usd: number;
    registros: number;
  }

  const modAccMap = new Map<string, ModAcc>();
  const hmAccMap = new Map<string, HmAcc>();

  for (let i = 0; i < rawRows.length; i++) {
    const r = rawRows[i];
    const filaExcel = i + 2;
    const anio = toNum(r['Año']);
    if (anio === 2023) {
      filas2023Excluidas++;
      continue;
    }
    if (anio === null || anio < ANIO_MIN || anio > ANIO_MAX) {
      filasFueraRango++;
      continue;
    }

    const mes = normalizarMes(r['Nombre del mes'], filaExcel);
    const categoria = normalizarCategoria(r['Tipo'], filaExcel);
    const clasificacion = cleanStr(r['Datos.Tipo Costo']) ?? 'Sin clasificar';
    const { ajuste, es_ajuste, tipo_linea } = normalizarAjuste(r['Ajuste']);
    const totalUsd = toNum(r['Total USD']) ?? 0;
    const cuentaAux = cleanStr(r['Cuenta-Aux']);
    const semana = toNum(r['Semana']) ?? 0;
    const cantidad = toNum(r['Cantidad']);
    const tipoEquipo = cleanStr(r['Tipo de Equipo']) ?? cleanStr(r['Datos.Tipo de Equipo']);

    // Extraer nombre solo en memoria para contar trabajadores distintos en MOD
    const nombrePersona = cleanStr(r['Apellidos y Nombres '] ?? r['Apellidos y Nombres']);

    const item: ItemOficial = {
      anio,
      mes,
      clasificacion,
      categoria,
      voz_gasto: cleanStr(r['Categoria']),
      cuenta_aux: cuentaAux,
      ceco: cleanStr(r['Ceco']),
      almacen: cleanStr(r['Almacen']),
      fecha: toIsoDate(r['Fecha']),
      vale: cleanStr(r['Numero']),
      pedido: cleanStr(r['Pedido']),
      codigo: cleanStr(r['Codigo']),
      descripcion: cleanStr(r['Descripcion']),
      cantidad,
      unidad: cleanStr(r['Unidad']),
      precio_final: toNum(r['Precio Final']),
      precio_usd: toNum(r['Precio$']),
      total_usd: round4(totalUsd),
      ajuste,
      es_ajuste,
      tipo_linea,
      origen: 'Master',
      motivo: cleanStr(r['motivo']),
      semana: semana > 0 ? semana : null,
      fecha_hasta: toIsoDate(r['Fecha Hasta '] ?? r['Fecha Hasta']),
      area: cleanStr(r['Area / Ubicación']),
      actividad: cleanStr(r['Actividad']),
      tiempo_total: cleanStr(r['TIEMPO TOTAL']),
      equipo: cleanStr(r['EQUIPO']),
      posesion: cleanStr(r['POSESIÓN']),
      tarifa: toNum(r['Tarifa']),
      tipo_equipo: tipoEquipo,
      cuenta_descripcion: cleanStr(r['Datos.Descripción']),
      cuenta_tipo_equipo: cleanStr(r['Datos.Tipo de Equipo']),
      cuenta_sysman: cleanStr(r['Datos.Codigo Sysman']),
      cuenta_zona: cleanStr(r['Datos.Zona']),
      linea_produccion: cleanStr(r['Linea de Produccion'] ?? r['Linea de Producción.Descripción']),
      agrupador_linea_prod: cleanStr(r['Agrupador Linea prod.LINEA AGRUPADOR PARA DIAPOSITIVA']),
      fila_origen: filaExcel,
    };
    items.push(item);

    if (categoria === 'Mano de Obra Directa') {
      const keyCta = `${anio}|${mes}|${semana}|${clasificacion}|${cuentaAux ?? ''}`;
      let acc = modAccMap.get(keyCta);
      if (!acc) {
        acc = {
          anio,
          mes,
          semana,
          clasificacion,
          nivel_agrupacion: 'cuenta_semana',
          cuenta_aux: cuentaAux,
          tipo_equipo: null,
          total_usd: 0,
          personas: new Set(),
          registros: 0,
        };
        modAccMap.set(keyCta, acc);
      }
      acc.total_usd += totalUsd;
      acc.registros++;
      if (nombrePersona) acc.personas.add(nombrePersona.toUpperCase());

      if (clasificacion !== 'Externo') {
        const te = tipoEquipo ?? 'Sin tipo de equipo';
        const keyEq = `${anio}|${mes}|${semana}|${clasificacion}|${te}`;
        let accEq = modAccMap.get(keyEq);
        if (!accEq) {
          accEq = {
            anio,
            mes,
            semana,
            clasificacion,
            nivel_agrupacion: 'tipo_equipo_semana',
            cuenta_aux: null,
            tipo_equipo: te,
            total_usd: 0,
            personas: new Set(),
            registros: 0,
          };
          modAccMap.set(keyEq, accEq);
        }
        accEq.total_usd += totalUsd;
        accEq.registros++;
        if (nombrePersona) accEq.personas.add(nombrePersona.toUpperCase());
      }
    } else if (categoria === 'Horas Máquina') {
      const te = tipoEquipo ?? 'Sin tipo de equipo';
      const keyHm = `${anio}|${mes}|${semana}|${clasificacion}|${cuentaAux ?? ''}|${te}`;
      let acc = hmAccMap.get(keyHm);
      if (!acc) {
        acc = {
          anio,
          mes,
          semana,
          clasificacion,
          cuenta_aux: cuentaAux,
          tipo_equipo: te,
          horas: 0,
          total_usd: 0,
          registros: 0,
        };
        hmAccMap.set(keyHm, acc);
      }
      acc.horas += cantidad ?? 0;
      acc.total_usd += totalUsd;
      acc.registros++;
    }
  }

  // Verificar conciliación CSV contra Master calculado (solo Externos ene-jun 2026)
  const ajustesCsv = leerAjustesCsv(CSV_CONCILIACION_PATH);
  const masterPorCuentaCat = new Map<string, number>();
  for (const it of items) {
    if (it.anio !== 2026 || it.mes > 6 || it.clasificacion !== 'Externo') continue;
    const tipoCsv = it.es_ajuste ? 'ajuste_normalizacion' : 'categoria';
    const catKey = it.es_ajuste ? 'Ajuste (Normalización)' : it.categoria;
    const k = `${tipoCsv}|${it.mes}|${it.cuenta_aux ?? ''}|${catKey}`;
    masterPorCuentaCat.set(k, (masterPorCuentaCat.get(k) ?? 0) + it.total_usd);
  }

  const discrepanciasCsv: string[] = [];
  const ajustesAplicados: ItemOficial[] = [];
  for (const aj of ajustesCsv) {
    const k = `${aj.tipo}|${aj.mes}|${aj.cuenta_auxiliar}|${aj.categoria}`;
    const calcMaster = round2(masterPorCuentaCat.get(k) ?? 0);
    const diff = round2(calcMaster - aj.master_usd);
    if (Math.abs(diff) > 0.02) {
      discrepanciasCsv.push(
        `${aj.tipo} · ${aj.mesNombre} · ${aj.cuenta_auxiliar} · ${aj.categoria}: CSV=${aj.master_usd.toFixed(2)}, Master=${calcMaster.toFixed(2)} (dif=${diff.toFixed(2)})`
      );
    }
    if (Math.abs(aj.ajuste_usd) >= 0.005) {
      ajustesAplicados.push({
        anio: 2026,
        mes: aj.mes,
        clasificacion: 'Externo',
        categoria: aj.categoria,
        voz_gasto: null,
        cuenta_aux: aj.cuenta_auxiliar,
        ceco: null,
        almacen: null,
        fecha: `2026-${String(aj.mes).padStart(2, '0')}-28`,
        vale: null,
        pedido: null,
        codigo: null,
        descripcion: `Ajuste de conciliación (${aj.tipo === 'ajuste_normalizacion' ? 'Normalización' : aj.categoria})`,
        cantidad: null,
        unidad: null,
        precio_final: null,
        precio_usd: null,
        total_usd: round2(aj.ajuste_usd),
        ajuste: 'Ajuste de conciliación',
        es_ajuste: false,
        tipo_linea: 'Ajuste de conciliación',
        origen: 'Ajuste de conciliación',
        motivo: aj.metodo,
        semana: null,
        fecha_hasta: null,
        area: null,
        actividad: null,
        tiempo_total: null,
        equipo: null,
        posesion: null,
        tarifa: null,
        tipo_equipo: null,
        cuenta_descripcion: null,
        cuenta_tipo_equipo: null,
        cuenta_sysman: null,
        cuenta_zona: null,
        linea_produccion: null,
        agrupador_linea_prod: null,
        fila_origen: null,
      });
    }
  }

  if (discrepanciasCsv.length > 0) {
    console.warn(`ADVERTENCIA: ${discrepanciasCsv.length} diferencias entre master_usd del CSV y el Excel.`);
  }

  const todosLosItems = [...items, ...ajustesAplicados];

  // Construir agregados MOD/HM
  const modHmRows: ModHmAgregado[] = [
    ...[...modAccMap.values()].map((a) => ({
      anio: a.anio,
      mes: a.mes,
      semana: a.semana,
      clasificacion: a.clasificacion,
      categoria: 'Mano de Obra Directa' as const,
      nivel_agrupacion: a.nivel_agrupacion,
      cuenta_aux: a.cuenta_aux,
      tipo_equipo: a.tipo_equipo,
      horas: null,
      total_usd: round2(a.total_usd),
      trabajadores_distintos: a.personas.size,
      registros: a.registros,
    })),
    ...[...hmAccMap.values()].map((a) => ({
      anio: a.anio,
      mes: a.mes,
      semana: a.semana,
      clasificacion: a.clasificacion,
      categoria: 'Horas Máquina' as const,
      nivel_agrupacion: 'cuenta_semana' as const,
      cuenta_aux: a.cuenta_aux,
      tipo_equipo: a.tipo_equipo,
      horas: round2(a.horas),
      total_usd: round2(a.total_usd),
      trabajadores_distintos: null,
      registros: a.registros,
    })),
  ];

  // Totales por año × mes × clasificación × categoría × tipo_linea
  const totMesMap = new Map<string, TotalMesRow>();
  const totCtaMap = new Map<string, TotalCuentaRow>();

  for (const it of todosLosItems) {
    const kMes = `${it.anio}|${it.mes}|${it.clasificacion}|${it.categoria}|${it.tipo_linea}`;
    let tm = totMesMap.get(kMes);
    if (!tm) {
      tm = {
        anio: it.anio,
        mes: it.mes,
        clasificacion: it.clasificacion,
        categoria: it.categoria,
        tipo_linea: it.tipo_linea,
        total_usd: 0,
        filas: 0,
      };
      totMesMap.set(kMes, tm);
    }
    tm.total_usd += it.total_usd;
    tm.filas++;

    const cta = it.cuenta_aux ?? 'Sin cuenta';
    const kCta = `${it.anio}|${it.mes}|${it.clasificacion}|${cta}|${it.categoria}|${it.tipo_linea}`;
    let tc = totCtaMap.get(kCta);
    if (!tc) {
      tc = {
        anio: it.anio,
        mes: it.mes,
        clasificacion: it.clasificacion,
        cuenta_aux: cta,
        categoria: it.categoria,
        tipo_linea: it.tipo_linea,
        total_usd: 0,
        filas: 0,
      };
      totCtaMap.set(kCta, tc);
    }
    tc.total_usd += it.total_usd;
    tc.filas++;
  }

  const totalesMes = [...totMesMap.values()].map((r) => ({ ...r, total_usd: round2(r.total_usd) }));
  const totalesCuenta = [...totCtaMap.values()].map((r) => ({ ...r, total_usd: round2(r.total_usd) }));

  // Escribir salidas locales
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const writeJsonl = (name: string, arr: unknown[]) => {
    const p = path.join(OUT_DIR, name);
    const wsOut = fs.createWriteStream(p, { encoding: 'utf8' });
    for (const row of arr) wsOut.write(JSON.stringify(row) + '\n');
    wsOut.end();
  };

  writeJsonl('items.jsonl', todosLosItems);
  writeJsonl('mod_hm_agregado.jsonl', modHmRows);
  fs.writeFileSync(path.join(OUT_DIR, 'totales_mes.json'), JSON.stringify(totalesMes, null, 2), 'utf8');
  fs.writeFileSync(path.join(OUT_DIR, 'totales_cuenta.json'), JSON.stringify(totalesCuenta, null, 2), 'utf8');
  fs.writeFileSync(path.join(OUT_DIR, 'ajustes_conciliacion.json'), JSON.stringify(ajustesAplicados, null, 2), 'utf8');
  fs.writeFileSync(
    path.join(OUT_DIR, 'meta.json'),
    JSON.stringify(
      {
        archivo: 'Master_Unificado_Junio_2026.xlsx',
        hoja: HOJA_OBJETIVO,
        hash_archivo: hashArchivo,
        filas_leidas_excel: rawRows.length,
        filas_2023_excluidas: filas2023Excluidas,
        filas_fuera_rango: filasFueraRango,
        filas_master_2024_2026: items.length,
        filas_ajuste_conciliacion: ajustesAplicados.length,
        filas_totales: todosLosItems.length,
        filas_mod_hm: modHmRows.length,
        generado_en: new Date().toISOString(),
      },
      null,
      2
    ),
    'utf8'
  );

  // Generar informe de corrida en seco (solo en datos_fuente/salida_1b/)
  const reporte: string[] = [];
  reporte.push('# Corrida en seco · Etapa 1B (SOLO LOCAL)');
  reporte.push('');
  reporte.push(`- Filas leídas en \`Unificada\`: **${rawRows.length}**`);
  reporte.push(`- Filas de 2023 excluidas: **${filas2023Excluidas}**`);
  reporte.push(`- Filas 2024–2026 cargadas desde Master: **${items.length}**`);
  reporte.push(`- Líneas de Ajuste de conciliación (D16): **${ajustesAplicados.length}**`);
  reporte.push(`- Filas agregadas MOD/HM: **${modHmRows.length}** (MOD internas: ${modHmRows.filter((m) => m.categoria === 'Mano de Obra Directa' && m.clasificacion !== 'Externo').length})`);
  reporte.push('');

  // Sección 1: Todas las clasificaciones por año (vs LINEA_BASE §11)
  reporte.push('## 1. Cobertura por año y clasificación (Master sin conciliación vs. LINEA_BASE §11)');
  const clasifs = ['Externo', 'Interno', 'Mantto Flota (OPEX)', 'Mantto Infraestructura (OPEX)', 'Admon', 'Socio', 'Otros-Otros', 'Sin clasificar'];
  reporte.push('| Año | Filas | ' + clasifs.join(' | ') + ' | Total |');
  reporte.push('|---|---:|' + clasifs.map(() => '---:').join('|') + '|---:|');
  for (const anio of [2024, 2025, 2026]) {
    const sub = items.filter((i) => i.anio === anio);
    const cols = clasifs.map((c) => fmtUsdInt(sub.filter((i) => i.clasificacion === c).reduce((s, i) => s + i.total_usd, 0)));
    const tot = fmtUsdInt(sub.reduce((s, i) => s + i.total_usd, 0));
    reporte.push(`| ${anio} | ${sub.length} | ${cols.join(' | ')} | ${tot} |`);
  }
  reporte.push('');

  // Sección 2: Externos por año y categoría (vs LINEA_BASE §11)
  reporte.push('## 2. Proyectos Externos por año y categoría (Master sin conciliación vs. LINEA_BASE §11)');
  reporte.push('| Año | ' + CATEGORIAS_ORDEN.join(' | ') + ' | Total Externos |');
  reporte.push('|---|' + CATEGORIAS_ORDEN.map(() => '---:').join('|') + '|---:|');
  for (const anio of [2024, 2025, 2026]) {
    const sub = items.filter((i) => i.anio === anio && i.clasificacion === 'Externo');
    const cols = CATEGORIAS_ORDEN.map((c) => fmtUsd(sub.filter((i) => i.categoria === c).reduce((s, i) => s + i.total_usd, 0)));
    const tot = fmtUsd(sub.reduce((s, i) => s + i.total_usd, 0));
    reporte.push(`| ${anio} | ${cols.join(' | ')} | ${tot} |`);
  }
  reporte.push('');

  // Sección 3: Externos ene–jun 2026 por mes y categoría (vs LINEA_BASE §9)
  reporte.push('## 3. Externos enero–junio 2026 (Master con Normalización vs. LINEA_BASE §9)');
  reporte.push('| Categoría | Ene | Feb | Mar | Abr | May | Jun | Total ene–jun |');
  reporte.push('|---|---:|---:|---:|---:|---:|---:|---:|');
  for (const cat of CATEGORIAS_ORDEN) {
    const mesesCols = [1, 2, 3, 4, 5, 6].map((m) =>
      fmtUsd(items.filter((i) => i.anio === 2026 && i.mes === m && i.clasificacion === 'Externo' && i.categoria === cat).reduce((s, i) => s + i.total_usd, 0))
    );
    const tot = fmtUsd(items.filter((i) => i.anio === 2026 && i.mes <= 6 && i.clasificacion === 'Externo' && i.categoria === cat).reduce((s, i) => s + i.total_usd, 0));
    reporte.push(`| ${cat} | ${mesesCols.join(' | ')} | ${tot} |`);
  }
  const totMesExt = [1, 2, 3, 4, 5, 6].map((m) =>
    fmtUsd(items.filter((i) => i.anio === 2026 && i.mes === m && i.clasificacion === 'Externo').reduce((s, i) => s + i.total_usd, 0))
  );
  const totSemExt = fmtUsd(items.filter((i) => i.anio === 2026 && i.mes <= 6 && i.clasificacion === 'Externo').reduce((s, i) => s + i.total_usd, 0));
  reporte.push(`| **Total Master** | **${totMesExt.join('** | **')}** | **${totSemExt}** |`);
  const normMesExt = [1, 2, 3, 4, 5, 6].map((m) =>
    fmtUsd(items.filter((i) => i.anio === 2026 && i.mes === m && i.clasificacion === 'Externo' && i.es_ajuste).reduce((s, i) => s + i.total_usd, 0))
  );
  const normSemExt = fmtUsd(items.filter((i) => i.anio === 2026 && i.mes <= 6 && i.clasificacion === 'Externo' && i.es_ajuste).reduce((s, i) => s + i.total_usd, 0));
  reporte.push(`| Filas Normalización | ${normMesExt.join(' | ')} | ${normSemExt} |`);
  reporte.push('');

  // Sección 4: Conciliación D16 (vs LINEA_BASE §12)
  reporte.push('## 4. Conciliación enero–junio 2026 (D16 vs. LINEA_BASE §12)');
  reporte.push('| Mes | Master sin Norm. | Ajuste conciliación (cat.) | Total conciliado (= Pres.) | Línea Ajuste (Norm.) | Ajuste Norm. CSV |');
  reporte.push('|---|---:|---:|---:|---:|---:|');
  let sumSinNorm = 0;
  let sumAjCat = 0;
  let sumNorm = 0;
  let sumAjNorm = 0;
  for (const m of [1, 2, 3, 4, 5, 6]) {
    const sinNorm = items.filter((i) => i.anio === 2026 && i.mes === m && i.clasificacion === 'Externo' && !i.es_ajuste).reduce((s, i) => s + i.total_usd, 0);
    const ajCat = ajustesAplicados.filter((i) => i.mes === m && !i.descripcion?.includes('Normalización')).reduce((s, i) => s + i.total_usd, 0);
    const norm = items.filter((i) => i.anio === 2026 && i.mes === m && i.clasificacion === 'Externo' && i.es_ajuste).reduce((s, i) => s + i.total_usd, 0);
    const ajNorm = ajustesAplicados.filter((i) => i.mes === m && i.descripcion?.includes('Normalización')).reduce((s, i) => s + i.total_usd, 0);
    sumSinNorm += sinNorm;
    sumAjCat += ajCat;
    sumNorm += norm;
    sumAjNorm += ajNorm;
    reporte.push(`| ${MESES_NOMBRE[m]} | ${fmtUsd(sinNorm)} | ${fmtUsd(ajCat)} | ${fmtUsd(sinNorm + ajCat)} | ${fmtUsd(norm)} | ${fmtUsd(ajNorm)} |`);
  }
  reporte.push(`| **Total** | **${fmtUsd(sumSinNorm)}** | **${fmtUsd(sumAjCat)}** | **${fmtUsd(sumSinNorm + sumAjCat)}** | **${fmtUsd(sumNorm)}** | **${fmtUsd(sumAjNorm)}** |`);
  reporte.push('');

  if (discrepanciasCsv.length > 0) {
    reporte.push('## 5. Discrepancias detectadas en verificación de CSV');
    for (const d of discrepanciasCsv.slice(0, 30)) reporte.push(`- ${d}`);
    if (discrepanciasCsv.length > 30) reporte.push(`- ... y ${discrepanciasCsv.length - 30} más.`);
  } else {
    reporte.push('## 5. Verificación de CSV: 0 discrepancias contra el Master.');
  }

  const reportPath = path.join(OUT_DIR, 'corrida_en_seco.md');
  fs.writeFileSync(reportPath, reporte.join('\n'), 'utf8');
  console.log(`Listo. Salida en ${OUT_DIR}`);
  console.log(`Informe: ${reportPath}`);
  console.log(`Discrepancias CSV vs Master: ${discrepanciasCsv.length}`);
}

main();
