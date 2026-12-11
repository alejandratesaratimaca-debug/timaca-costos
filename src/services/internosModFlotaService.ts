import { supabase } from '../lib/supabaseClient';
import {
  cargarEcoModAnio,
  cargarReclasifNic16Anio,
} from './costosCentralService';
import {
  GRUPOS_EQUIPO_PLANTILLA,
  GrupoEquipoPlantilla,
  clasificarTipoEquipoPlantilla,
} from '../components/internos/internosUtils';

export interface ModFlotaRow {
  anio: number;
  mes: number;
  semana: number;
  tipo_equipo: string | null;
  horas: number | null;
  total_usd: number;
  trabajadores_distintos: number | null;
  registros: number;
}

export interface ModFlotaPorGrupo {
  grupo: GrupoEquipoPlantilla;
  trabajadores: number;
  horas: number;
  costoUsd: number;
  tarifaPromedio: number;
}

export interface ModFlotaSemana {
  semana: number;
  etiqueta: string;
  horas: number;
  costoUsd: number;
  trabajadores: number;
}

export interface ModFlotaResultado {
  disponible: boolean;
  pendienteCarga?: boolean;
  requiereSesion: boolean;
  nota: string | null;
  totalTrabajadores: number;
  totalHoras: number;
  totalCostoUsd: number;
  porGrupo: ModFlotaPorGrupo[];
  porSemana: ModFlotaSemana[];
}

export type ClasificacionInternosMod =
  | 'Interno'
  | 'Mantto Flota (OPEX)'
  | 'Mantto Infraestructura (OPEX)'
  | 'Admon';

/**
 * Consulta MOD y HH de ECO (julio 2026+) para cualquier módulo de Internos (D33).
 * Si ECO no tiene datos para el período/módulo solicitado, devuelve
 * `pendienteCarga: true` y `0` sin estimar.
 */
export async function getModEcoPorModulo(
  anio: number,
  meses: number[],
  clasificacion: ClasificacionInternosMod,
  opciones?: { incluirReclasificadosNic16?: boolean }
): Promise<ModFlotaResultado> {
  const mesesPrelim = meses.filter((m) => anio > 2026 || (anio === 2026 && m >= 7));
  if (mesesPrelim.length === 0) {
    return {
      disponible: false,
      pendienteCarga: false,
      requiereSesion: false,
      nota: 'Para meses cerrados (hasta junio 2026), la MOD oficial proviene de sigma_oficial_mod_hm (D15).',
      totalTrabajadores: 0,
      totalHoras: 0,
      totalCostoUsd: 0,
      porGrupo: [],
      porSemana: [],
    };
  }

  const [ecoRows, reclasifMap] = await Promise.all([
    cargarEcoModAnio(anio),
    clasificacion === 'Interno' || clasificacion === 'Mantto Flota (OPEX)'
      ? cargarReclasifNic16Anio(anio)
      : Promise.resolve(null),
  ]);

  const mesesSet = new Set(mesesPrelim);
  const incluirReclasif = opciones?.incluirReclasificadosNic16 ?? true;

  const filtrados = ecoRows.filter((r) => {
    if (!mesesSet.has(r.mes)) return false;
    const ctaUpper = String(r.cuenta_aux || '').trim().toUpperCase();
    const esReclasif = Boolean(reclasifMap?.get(r.mes)?.has(ctaUpper));

    if (clasificacion === 'Interno') {
      return r.clasificacion === 'Interno' || (incluirReclasif && r.clasificacion === 'Mantto Flota (OPEX)' && esReclasif);
    }
    if (clasificacion === 'Mantto Flota (OPEX)') {
      if (r.clasificacion !== 'Mantto Flota (OPEX)') return false;
      if (!incluirReclasif && esReclasif) return false;
      return true;
    }
    return r.clasificacion === clasificacion;
  });

  if (filtrados.length === 0) {
    return {
      disponible: false,
      pendienteCarga: true,
      requiereSesion: false,
      nota: 'Pendiente de carga: ECO no registra horas hombre ni nómina para este módulo en el período.',
      totalTrabajadores: 0,
      totalHoras: 0,
      totalCostoUsd: 0,
      porGrupo: [],
      porSemana: [],
    };
  }

  const grupoMap = new Map<
    GrupoEquipoPlantilla,
    { trabajadores: number; horas: number; costoUsd: number }
  >();
  GRUPOS_EQUIPO_PLANTILLA.forEach((g) =>
    grupoMap.set(g, { trabajadores: 0, horas: 0, costoUsd: 0 })
  );

  const semanaMap = new Map<
    number,
    { horas: number; costoUsd: number; trabajadores: number }
  >();

  for (const r of filtrados) {
    const grupo = clasificarTipoEquipoPlantilla(r.tipo_equipo, null, r.cuenta_aux);
    const gEntry = grupoMap.get(grupo)!;
    const hrs = Number(r.horas) || 0;
    const usd = Number(r.total_usd) || 0;
    const trab = Number(r.trabajadores_distintos) || 0;

    gEntry.horas += hrs;
    gEntry.costoUsd += usd;
    gEntry.trabajadores = Math.max(gEntry.trabajadores, trab);

    const sem = Number(r.semana) || 0;
    if (sem > 0) {
      const sEntry = semanaMap.get(sem) || { horas: 0, costoUsd: 0, trabajadores: 0 };
      sEntry.horas += hrs;
      sEntry.costoUsd += usd;
      sEntry.trabajadores = Math.max(sEntry.trabajadores, trab);
      semanaMap.set(sem, sEntry);
    }
  }

  const porGrupo: ModFlotaPorGrupo[] = GRUPOS_EQUIPO_PLANTILLA.map((g) => {
    const v = grupoMap.get(g)!;
    return {
      grupo: g,
      trabajadores: v.trabajadores,
      horas: v.horas,
      costoUsd: v.costoUsd,
      tarifaPromedio: v.horas > 0 ? v.costoUsd / v.horas : 0,
    };
  }).filter((x) => x.costoUsd > 0 || x.horas > 0 || x.trabajadores > 0);

  const porSemana: ModFlotaSemana[] = Array.from(semanaMap.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([sem, v]) => ({
      semana: sem,
      etiqueta: `Semana ${sem}`,
      horas: v.horas,
      costoUsd: v.costoUsd,
      trabajadores: v.trabajadores,
    }));

  const totalHoras = porGrupo.reduce((s, g) => s + g.horas, 0);
  const totalCostoUsd = porGrupo.reduce((s, g) => s + g.costoUsd, 0);
  const totalTrabajadores = porGrupo.reduce((s, g) => s + g.trabajadores, 0);

  return {
    disponible: true,
    pendienteCarga: false,
    requiereSesion: false,
    nota: null,
    totalTrabajadores,
    totalHoras,
    totalCostoUsd,
    porGrupo,
    porSemana,
  };
}

export async function getModFlotaOficial(
  anio: number,
  meses: number[]
): Promise<ModFlotaResultado> {
  const mesesCerrados = meses.filter(
    (m) => anio < 2026 || (anio === 2026 && m <= 6)
  );
  const mesesPrelim = meses.filter(
    (m) => anio > 2026 || (anio === 2026 && m >= 7)
  );

  if (mesesCerrados.length === 0 && mesesPrelim.length > 0) {
    return getModEcoPorModulo(anio, mesesPrelim, 'Mantto Flota (OPEX)', {
      incluirReclasificadosNic16: false,
    });
  }

  const { data: sess } = await supabase.auth.getSession();
  if (!sess?.session) {
    return {
      disponible: false,
      requiereSesion: true,
      nota: 'Inicia sesión con Supabase Auth para consultar sigma_oficial_mod_hm (2024 – junio 2026).',
      totalTrabajadores: 0,
      totalHoras: 0,
      totalCostoUsd: 0,
      porGrupo: [],
      porSemana: [],
    };
  }

  const { data: carga, error: errCarga } = await supabase
    .from('sigma_oficial_cargas')
    .select('id')
    .eq('estado', 'activa')
    .limit(1)
    .maybeSingle();

  if (errCarga || !carga?.id) {
    return {
      disponible: false,
      requiereSesion: false,
      nota: 'No se encontró carga oficial activa en sigma_oficial_cargas.',
      totalTrabajadores: 0,
      totalHoras: 0,
      totalCostoUsd: 0,
      porGrupo: [],
      porSemana: [],
    };
  }

  const { data: rows, error: errRows } = await supabase
    .from('sigma_oficial_mod_hm')
    .select('anio,mes,semana,tipo_equipo,horas,total_usd,trabajadores_distintos,registros')
    .eq('carga_id', carga.id)
    .eq('anio', anio)
    .in('mes', mesesCerrados)
    .eq('categoria', 'Mano de Obra Directa')
    .eq('nivel_agrupacion', 'tipo_equipo_semana')
    .eq('clasificacion', 'Mantto Flota (OPEX)');

  if (errRows || !rows) {
    return {
      disponible: false,
      requiereSesion: false,
      nota: errRows?.message || 'No se pudo consultar sigma_oficial_mod_hm.',
      totalTrabajadores: 0,
      totalHoras: 0,
      totalCostoUsd: 0,
      porGrupo: [],
      porSemana: [],
    };
  }

  const grupoMap = new Map<
    GrupoEquipoPlantilla,
    { trabajadores: number; horas: number; costoUsd: number }
  >();
  GRUPOS_EQUIPO_PLANTILLA.forEach((g) =>
    grupoMap.set(g, { trabajadores: 0, horas: 0, costoUsd: 0 })
  );

  const semanaMap = new Map<
    number,
    { horas: number; costoUsd: number; trabajadores: number }
  >();

  for (const r of rows as ModFlotaRow[]) {
    const grupo = clasificarTipoEquipoPlantilla(r.tipo_equipo);
    const gEntry = grupoMap.get(grupo)!;
    const hrs = Number(r.horas) || 0;
    const usd = Number(r.total_usd) || 0;
    const trab = Number(r.trabajadores_distintos) || 0;

    gEntry.horas += hrs;
    gEntry.costoUsd += usd;
    gEntry.trabajadores = Math.max(gEntry.trabajadores, trab);

    const sem = Number(r.semana) || 0;
    if (sem > 0) {
      const sEntry = semanaMap.get(sem) || {
        horas: 0,
        costoUsd: 0,
        trabajadores: 0,
      };
      sEntry.horas += hrs;
      sEntry.costoUsd += usd;
      sEntry.trabajadores = Math.max(sEntry.trabajadores, trab);
      semanaMap.set(sem, sEntry);
    }
  }

  const porGrupo: ModFlotaPorGrupo[] = GRUPOS_EQUIPO_PLANTILLA.map((g) => {
    const v = grupoMap.get(g)!;
    return {
      grupo: g,
      trabajadores: v.trabajadores,
      horas: v.horas,
      costoUsd: v.costoUsd,
      tarifaPromedio: v.horas > 0 ? v.costoUsd / v.horas : 0,
    };
  }).filter((x) => x.costoUsd > 0 || x.horas > 0 || x.trabajadores > 0);

  const porSemana: ModFlotaSemana[] = Array.from(semanaMap.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([sem, v]) => ({
      semana: sem,
      etiqueta: `Semana ${sem}`,
      horas: v.horas,
      costoUsd: v.costoUsd,
      trabajadores: v.trabajadores,
    }));

  const totalHoras = porGrupo.reduce((s, g) => s + g.horas, 0);
  const totalCostoUsd = porGrupo.reduce((s, g) => s + g.costoUsd, 0);
  const totalTrabajadores = porGrupo.reduce((s, g) => s + g.trabajadores, 0);

  return {
    disponible: true,
    requiereSesion: false,
    nota:
      mesesCerrados.length < meses.length
        ? 'Se muestran datos oficiales de sigma_oficial_mod_hm solo para los meses cerrados (hasta junio 2026).'
        : null,
    totalTrabajadores,
    totalHoras,
    totalCostoUsd,
    porGrupo,
    porSemana,
  };
}
