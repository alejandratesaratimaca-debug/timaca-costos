import { supabase } from '../lib/supabaseClient';

export interface SemanaModProyecto {
  anio: number;
  mes: number;
  semana: number;
  cuentaAux: string;
  horas: number;
  totalUsd: number;
  trabajadores: number;
  registros: number;
  fuente: 'oficial' | 'preliminar';
}

const MESES_NOMBRES = [
  '', 'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
];

export function nombreMesCortoMod(mes: number): string {
  return MESES_NOMBRES[mes] || `Mes ${mes}`;
}

async function getCargaOficialActivaId(): Promise<string | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from('sigma_oficial_cargas')
    .select('id')
    .eq('estado', 'activa')
    .order('creada_en', { ascending: false })
    .limit(1);

  if (error || !data || data.length === 0) return null;
  return data[0].id as string;
}

/**
 * Consulta de solo lectura de semanas de pago de MOD por proyecto y meses:
 * - 2024 a junio 2026: `sigma_oficial_mod_hm` con `nivel_agrupacion = 'cuenta_semana'`
 * - Julio 2026 en adelante: `sigma_preliminar_mod`
 * No contiene datos personales (D17).
 */
export async function getSemanasModPorProyecto(params: {
  anio: number;
  meses: number[];
  cuentaAux: string;
}): Promise<{
  semanas: SemanaModProyecto[];
  requiereSesion: boolean;
  error: string | null;
}> {
  if (!supabase) {
    return { semanas: [], requiereSesion: true, error: 'Supabase no está configurado.' };
  }
  const sb = supabase;
  const { anio, meses, cuentaAux } = params;
  if (!cuentaAux || meses.length === 0) {
    return { semanas: [], requiereSesion: false, error: null };
  }

  const mesesOficiales = meses.filter((m) => anio < 2026 || (anio === 2026 && m <= 6));
  const mesesPreliminares = meses.filter((m) => anio > 2026 || (anio === 2026 && m >= 7));

  const semanas: SemanaModProyecto[] = [];

  try {
    if (mesesOficiales.length > 0) {
      const cargaId = await getCargaOficialActivaId();
      if (!cargaId) {
        return { semanas: [], requiereSesion: true, error: null };
      }

      const { data, error } = await sb
        .from('sigma_oficial_mod_hm')
        .select('anio, mes, semana, cuenta_aux, horas, total_usd, trabajadores_distintos, registros')
        .eq('carga_id', cargaId)
        .eq('categoria', 'Mano de Obra Directa')
        .eq('nivel_agrupacion', 'cuenta_semana')
        .eq('anio', anio)
        .in('mes', mesesOficiales)
        .eq('cuenta_aux', cuentaAux)
        .order('mes', { ascending: true })
        .order('semana', { ascending: true });

      if (error) {
        return { semanas: [], requiereSesion: false, error: error.message };
      }

      for (const r of data || []) {
        semanas.push({
          anio: Number(r.anio),
          mes: Number(r.mes),
          semana: Number(r.semana || 0),
          cuentaAux: String(r.cuenta_aux || cuentaAux),
          horas: Number(r.horas || 0),
          totalUsd: Number(r.total_usd || 0),
          trabajadores: Number(r.trabajadores_distintos || 0),
          registros: Number(r.registros || 0),
          fuente: 'oficial',
        });
      }
    }

    if (mesesPreliminares.length > 0) {
      const { data, error } = await sb
        .from('sigma_preliminar_mod')
        .select('anio, mes, semana, cuenta_aux, horas, total_usd, trabajadores_distintos, registros')
        .eq('anio', anio)
        .in('mes', mesesPreliminares)
        .eq('cuenta_aux', cuentaAux)
        .order('mes', { ascending: true })
        .order('semana', { ascending: true });

      if (error) {
        return { semanas: [], requiereSesion: false, error: error.message };
      }

      // Agrupar por mes + semana por si hay múltiples archivos preliminares en la misma semana
      const porMesSemana = new Map<string, SemanaModProyecto>();
      for (const r of data || []) {
        const key = `${r.anio}-${r.mes}-${r.semana}`;
        const prev = porMesSemana.get(key);
        if (prev) {
          prev.horas += Number(r.horas || 0);
          prev.totalUsd += Number(r.total_usd || 0);
          prev.trabajadores += Number(r.trabajadores_distintos || 0);
          prev.registros += Number(r.registros || 0);
        } else {
          porMesSemana.set(key, {
            anio: Number(r.anio),
            mes: Number(r.mes),
            semana: Number(r.semana || 0),
            cuentaAux: String(r.cuenta_aux || cuentaAux),
            horas: Number(r.horas || 0),
            totalUsd: Number(r.total_usd || 0),
            trabajadores: Number(r.trabajadores_distintos || 0),
            registros: Number(r.registros || 0),
            fuente: 'preliminar',
          });
        }
      }

      for (const item of porMesSemana.values()) {
        semanas.push(item);
      }
    }

    semanas.sort((a, b) => (a.mes !== b.mes ? a.mes - b.mes : a.semana - b.semana));
    return { semanas, requiereSesion: false, error: null };
  } catch (err) {
    return {
      semanas: [],
      requiereSesion: false,
      error: err instanceof Error ? err.message : 'Error consultando semanas de MOD',
    };
  }
}
