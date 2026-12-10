/**
 * SIGMA · Servicio de Datos para Informe PPT de Proyectos Internos (Etapa 9)
 *
 * Fuente única (solo lectura, idéntica a Etapa 6):
 * - Totales, series, cuentas y variaciones: `costosCentralService.ts` (`getCostos`, `getDetalleExplorador`)
 * - Mano de Obra Directa Flota (2024–jun 2026): `internosModFlotaService.ts` (`getModFlotaOficial`)
 * - Mano de Obra Directa Flota (jul 2026+, D27 mes calendario): `sigma_preliminar_mod`
 * - Fecha de corte y comentarios por lámina: Supabase (`costos_cierres_mes`, `sigma_informes_comentarios` con `tipo_informe = 'internos'`)
 *
 * Reglas (§1, D7, D11–D27, INFORME_INTERNOS_SPEC.md):
 * - Cero datos ficticios o cifras escritas en código (D17).
 * - D24: CAPEX incluye Activos Productivos; Mantto. Flota incluye MOD de equipos móviles;
 *   Total OPEX = Flota + Infraestructura; Administración NO entra en Total OPEX ni en Total del mes.
 * - Si un dato no existe, se devuelve null / vacío para mostrar "Información no disponible".
 */

import { supabase } from '../lib/supabaseClient';
import {
  DEFAULT_FILTROS_GLOBALES,
  EstadoCierreMes,
  MESES_SIGMA,
  NOMBRES_CORTOS_CUENTAS,
  acortarNombreProyecto,
  esMesSinDatosExternos,
  getEstadoCierreMes,
} from '../context/FiltrosGlobalesContext';
import {
  CategoriaOficial,
  ExploradorRegistroFuente,
  ParametrosCostos,
  ResultadoCostosCentral,
  getCostos,
  getDetalleExplorador,
} from './costosCentralService';
import {
  ModFlotaPorGrupo,
  ModFlotaResultado,
  ModFlotaSemana,
  getModFlotaOficial,
} from './internosModFlotaService';
import {
  GRUPOS_EQUIPO_PLANTILLA,
  GrupoEquipoPlantilla,
  calcVariacionPct,
  clasificarTipoEquipoPlantilla,
  esCuentaGrua,
} from '../components/internos/internosUtils';
import {
  CanonMapa,
  ComentarioLamimaMap,
  TipoInformePeriodo,
  construirCanonEnteros,
  redondearUsd,
  repartirEntero,
} from './informeExternosDataService';
import { formatLocaleVE, INFORMACION_NO_DISPONIBLE } from '../utils/formato';

const STORAGE_KEY_COMENTARIOS = 'sigma_informes_comentarios_fallback_v1';

export interface InformeInternosParams {
  anio: number;
  tipoPeriodo: TipoInformePeriodo;
  mes: number;
  mesDesde: number;
  mesHasta: number;
  incluirNormalizaciones?: boolean;
}

export interface FilaResumenMensualInternos {
  id: 'capex' | 'flota' | 'infra' | 'total';
  label: string;
  porMes: Record<number, number>;
  acumuladoUsd: number;
}

export interface FilaCapexProyecto {
  cuentaAux: string;
  nombre: string;
  nombreCorto: string;
  monto2025: number;
  ajuste2025: number;
  porMes: Record<number, number>;
  totalAnioSinAjuste: number;
  totalAnioConAjuste: number;
  montoMes: number;
  montoMesAnt: number | null;
  diferenciaUsd: number;
  variacionPct: number | null;
}

export interface TarjetaVariacionCapex {
  cuentaAux: string;
  nombreCorto: string;
  montoMesUsd: number;
  variacionPct: number | null;
  claveComentario: string;
  vocesDefault: string;
}

export interface MatrizVozProyectoRow {
  categoria: CategoriaOficial;
  vozGasto: string;
  porProyecto: Record<string, number>;
  otrosUsd: number;
  totalUsd: number;
  itemsDetalle: Array<{
    descripcion: string;
    cuentaAux: string;
    nombreCorto: string;
    totalUsd: number;
  }>;
}

export interface FilaEquipoFlota {
  cuentaAux: string;
  nombre: string;
  nombreCorto: string;
  grupo: GrupoEquipoPlantilla;
  esGrua: boolean;
  ajuste2025: number;
  porMes: Record<number, number>;
  totalAnio: number;
  montoMes: number;
  montoMesAnt: number | null;
  diferenciaUsd: number;
  variacionPct: number | null;
  miniSerie: number[];
}

export interface FilaGrupoFlota {
  grupo: GrupoEquipoPlantilla;
  ajuste2025: number;
  porMes: Record<number, number>;
  totalAnio: number;
  montoMes: number;
}

export interface MatrizVozGrupoFlotaRow {
  categoria: 'Materiales Directos' | 'Servicios Directos' | 'Mano de Obra Directa';
  vozGasto: string;
  porGrupo: Record<GrupoEquipoPlantilla, number>;
  totalUsd: number;
  itemsDetalle: Array<{
    descripcion: string;
    cuentaAux: string;
    nombreCorto: string;
    totalUsd: number;
  }>;
}

export interface FilaCuentaInfra {
  cuentaAux: string;
  nombre: string;
  nombreCorto: string;
  ajuste2025: number;
  porMes: Record<number, number>;
  totalAnio: number;
  montoMes: number;
  montoMesAnt: number | null;
  diferenciaUsd: number;
  variacionPct: number | null;
}

export interface InformeInternosDataModel {
  anio: number;
  tipoPeriodo: TipoInformePeriodo;
  mesCorte: number;
  mesDesde: number;
  mesHasta: number;
  mesNombre: string;
  mesAnteriorNombre: string | null;
  etiquetaPeriodo: string;
  estadoCierre: EstadoCierreMes | 'mixto';
  etiquetaEstado: string;
  esPreliminar: boolean;
  sinDatos: boolean;
  fechaCorteTexto: string;
  requiereSesionSupabase: boolean;
  mesesColumnas: number[];

  // Lámina 2: Resumen Ejecutivo
  lamina2: {
    capexMes: number;
    capexAnt: number | null;
    capexVarPct: number | null;
    flotaMes: number;
    flotaAnt: number | null;
    flotaVarPct: number | null;
    infraMes: number;
    infraAnt: number | null;
    infraVarPct: number | null;
    totalOpex: number;
    opexAnt: number | null;
    opexVarPct: number | null;
    totalMes: number;
    totalMesAnt: number | null;
    totalVarPct: number | null;
    serieEvolutivo: Array<{
      mes: number;
      mesCorto: string;
      capex: number;
      flota: number;
      infra: number;
    }>;
    distribucionTorta: Array<{
      label: string;
      montoUsd: number;
      porcentaje: number;
    }>;
    tabla: FilaResumenMensualInternos[];
  };

  // Lámina 3: Proyectos Internos - CAPEX
  lamina3: {
    totalMesUsd: number;
    totalMesAntUsd: number | null;
    variacionPct: number | null;
    acumuladoSinAjusteUsd: number;
    mayorProyecto: FilaCapexProyecto | null;
    serieEvolutivo: Array<{ mes: number; mesCorto: string; montoUsd: number }>;
    proyectos: FilaCapexProyecto[];
    total2025: number;
    totalAjuste2025: number;
    totalPorMes: Record<number, number>;
    totalAnioConAjuste: number;
  };

  // Lámina 4: Variación Por Proyecto (CAPEX)
  lamina4: {
    barras: FilaCapexProyecto[];
    tarjetas: TarjetaVariacionCapex[];
  };

  // Lámina 5: Voces de Gasto - Top 80% | CAPEX
  lamina5: {
    proyectosColumnas: Array<{ cuentaAux: string; nombreCorto: string }>;
    filasMateriales: MatrizVozProyectoRow[];
    subtotalMaterialesPorProyecto: Record<string, number>;
    subtotalMaterialesOtros: number;
    subtotalMaterialesTotal: number;
    filasServicios: MatrizVozProyectoRow[];
    subtotalServiciosPorProyecto: Record<string, number>;
    subtotalServiciosOtros: number;
    subtotalServiciosTotal: number;
    totalGeneralPorProyecto: Record<string, number>;
    totalGeneralOtros: number;
    totalGeneral: number;
    topVocesBarras: Array<{ vozGasto: string; totalUsd: number }>;
    detalleVocesDefault: string;
  };

  // Lámina 6: Mantto. Flota - OPEX
  lamina6: {
    totalMesUsd: number;
    totalMesAntUsd: number | null;
    variacionPct: number | null;
    acumuladoAnioUsd: number;
    equipoMayorVar: FilaEquipoFlota | null;
    serieEvolutivoTotal: Array<{ mes: number; mesCorto: string; montoUsd: number }>;
    serieGruasVsOtros: Array<{
      mes: number;
      mesCorto: string;
      gruasUsd: number;
      otrosUsd: number;
    }>;
    porGrupo: FilaGrupoFlota[];
    totalAjuste2025: number;
    totalPorMes: Record<number, number>;
    totalAnio: number;
    top10Equipos: FilaEquipoFlota[];
  };

  // Lámina 7: Voces de Gasto - Top 80% | Mantto. Flota (OPEX)
  lamina7: {
    grupos: readonly GrupoEquipoPlantilla[];
    filasMateriales: MatrizVozGrupoFlotaRow[];
    subtotalMateriales: Record<GrupoEquipoPlantilla, number>;
    totalMateriales: number;
    filasServicios: MatrizVozGrupoFlotaRow[];
    subtotalServicios: Record<GrupoEquipoPlantilla, number>;
    totalServicios: number;
    filasMod: MatrizVozGrupoFlotaRow[];
    subtotalMod: Record<GrupoEquipoPlantilla, number>;
    totalMod: number;
    totalDirectosPorGrupo: Record<GrupoEquipoPlantilla, number>;
    totalCostosDirectos: number;
    distribucionTorta: Array<{ label: string; montoUsd: number; porcentaje: number }>;
    detalleVocesDefault: string;
  };

  // Lámina 8: Mantto. Equipos Móviles - OPEX: MOD
  lamina8: ModFlotaResultado;

  // Lámina 9: Mantto. Infraestructura - OPEX
  lamina9: {
    totalMesUsd: number;
    totalMesAntUsd: number | null;
    variacionPct: number | null;
    acumuladoAnioUsd: number;
    mayorIncremento: FilaCuentaInfra | null;
    serieEvolutivo: Array<{ mes: number; mesCorto: string; montoUsd: number }>;
    barrasVariacion: FilaCuentaInfra[];
    cuentas: FilaCuentaInfra[];
    totalAjuste2025: number;
    totalPorMes: Record<number, number>;
    totalAnio: number;
  };

  // Lámina 10: Mantto. Grúas - OPEX
  lamina10: {
    totalMesUsd: number;
    totalMesAntUsd: number | null;
    variacionPct: number | null;
    acumuladoAnioUsd: number;
    gruaMayorGasto: FilaEquipoFlota | null;
    gruasActivas: number;
    serieEvolutivo: Array<{ mes: number; mesCorto: string; montoUsd: number }>;
    top5Gruas: Array<{ label: string; montoUsd: number }>;
    detalleVariaciones: FilaEquipoFlota[];
    textoSubieronBajaronDefault: string;
  };

  comentariosDefault: ComentarioLamimaMap;
  comentariosGuardados: ComentarioLamimaMap;
}

function getMesInfo(mesNum: number) {
  return MESES_SIGMA.find((m) => m.num === mesNum) || MESES_SIGMA[0];
}

function nombreCortoCuenta(cuentaAux: string, nombreLargo?: string): string {
  return acortarNombreProyecto(cuentaAux, nombreLargo);
}

function fmtVE(v: number, dec = 0): string {
  return formatLocaleVE(v, {
    minimumFractionDigits: dec,
    maximumFractionDigits: dec,
    respetarToggleDecimales: false,
  });
}

async function cargarComentariosInternos(anio: number, mes: number): Promise<ComentarioLamimaMap> {
  const out: ComentarioLamimaMap = {};
  try {
    const raw = localStorage.getItem(`${STORAGE_KEY_COMENTARIOS}:${anio}:${mes}:internos`);
    if (raw) Object.assign(out, JSON.parse(raw));
  } catch {
    // ignore storage errors
  }

  if (!supabase) return out;
  try {
    const { data, error } = await supabase
      .from('sigma_informes_comentarios')
      .select('clave_lamina, comentario')
      .eq('anio', anio)
      .eq('mes', mes)
      .eq('tipo_informe', 'internos');
    if (!error && Array.isArray(data)) {
      for (const row of data) {
        if (row.clave_lamina) {
          out[String(row.clave_lamina)] = String(row.comentario ?? '');
        }
      }
    }
  } catch {
    // fallback localStorage
  }
  return out;
}

async function obtenerFechaCorteTexto(anio: number, mesCorte: number): Promise<string> {
  const mesInfo = getMesInfo(mesCorte);
  const estado = getEstadoCierreMes(anio, mesCorte);
  const fallback =
    estado === 'cerrado'
      ? `Corte cerrado (${mesInfo.nombre} ${anio} · Master Oficial)`
      : `Corte preliminar al cierre de ${mesInfo.nombre} ${anio}`;

  if (!supabase) return fallback;
  try {
    const { data, error } = await supabase
      .from('costos_cierres_mes')
      .select('fecha_cierre, estado')
      .eq('anio', anio)
      .eq('mes', mesCorte)
      .limit(1);
    if (!error && data && data.length > 0 && data[0].fecha_cierre) {
      return `Corte al ${String(data[0].fecha_cierre)} (${String(data[0].estado || estado)})`;
    }
  } catch {
    // ignore
  }
  return fallback;
}

async function explorarRegistrosInternos(
  filtros: ParametrosCostos,
  categorias: CategoriaOficial[],
  incluirAjustes: boolean
): Promise<ExploradorRegistroFuente[]> {
  const resultados = await Promise.all(
    categorias.map((categoria) =>
      getDetalleExplorador({ filtros, categoria, agruparPor: 'voz_gasto', incluirAjustes })
    )
  );
  return resultados.flatMap((r) => r.registrosFuentePlanos || []);
}

/**
 * Consulta MOD Flota para cualquier rango de meses:
 * - <= jun 2026: `getModFlotaOficial` (`sigma_oficial_mod_hm`)
 * - >= jul 2026: `sigma_preliminar_mod` (`clasificacion = 'Mantto Flota (OPEX)'`),
 *   ya prorrateado por mes calendario según D27.
 */
async function getModFlotaCompleto(
  anio: number,
  meses: number[]
): Promise<ModFlotaResultado> {
  const mesesOficiales = meses.filter((m) => anio < 2026 || (anio === 2026 && m <= 6));
  const mesesPreliminares = meses.filter((m) => anio > 2026 || (anio === 2026 && m >= 7));

  if (mesesPreliminares.length === 0) {
    return getModFlotaOficial(anio, mesesOficiales);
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

  let tieneDatos = false;
  let requiereSesion = false;

  if (mesesOficiales.length > 0) {
    const oficial = await getModFlotaOficial(anio, mesesOficiales);
    if (oficial.requiereSesion) requiereSesion = true;
    if (oficial.disponible) {
      tieneDatos = true;
      for (const g of oficial.porGrupo) {
        const entry = grupoMap.get(g.grupo)!;
        entry.horas += g.horas;
        entry.costoUsd += g.costoUsd;
        entry.trabajadores = Math.max(entry.trabajadores, g.trabajadores);
      }
      for (const s of oficial.porSemana) {
        const entry = semanaMap.get(s.semana) || { horas: 0, costoUsd: 0, trabajadores: 0 };
        entry.horas += s.horas;
        entry.costoUsd += s.costoUsd;
        entry.trabajadores = Math.max(entry.trabajadores, s.trabajadores);
        semanaMap.set(s.semana, entry);
      }
    }
  }

  if (mesesPreliminares.length > 0 && supabase) {
    const { data: sess } = await supabase.auth.getSession();
    if (!sess?.session) {
      requiereSesion = true;
    } else {
      const { data: rows, error } = await supabase
        .from('sigma_preliminar_mod')
        .select('anio, mes, semana, cuenta_aux, horas, total_usd, trabajadores_distintos')
        .eq('anio', anio)
        .in('mes', mesesPreliminares)
        .eq('clasificacion', 'Mantto Flota (OPEX)');

      if (!error && Array.isArray(rows) && rows.length > 0) {
        tieneDatos = true;
        for (const r of rows) {
          const grupo = clasificarTipoEquipoPlantilla(null, null, String(r.cuenta_aux || ''));
          const entry = grupoMap.get(grupo)!;
          const hrs = Number(r.horas) || 0;
          const usd = Number(r.total_usd) || 0;
          const trab = Number(r.trabajadores_distintos) || 0;

          entry.horas += hrs;
          entry.costoUsd += usd;
          entry.trabajadores += trab;

          const sem = Number(r.semana) || 0;
          if (sem > 0) {
            const sEntry = semanaMap.get(sem) || { horas: 0, costoUsd: 0, trabajadores: 0 };
            sEntry.horas += hrs;
            sEntry.costoUsd += usd;
            sEntry.trabajadores += trab;
            semanaMap.set(sem, sEntry);
          }
        }
      }
    }
  }

  if (!tieneDatos) {
    return {
      disponible: false,
      requiereSesion,
      nota: requiereSesion
        ? 'Inicia sesión con Supabase Auth para consultar la MOD de equipos móviles.'
        : 'Información no disponible para el período seleccionado (MOD calendario D27).',
      totalTrabajadores: 0,
      totalHoras: 0,
      totalCostoUsd: 0,
      porGrupo: [],
      porSemana: [],
    };
  }

  const porGrupo: ModFlotaPorGrupo[] = GRUPOS_EQUIPO_PLANTILLA.map((grupo) => {
    const g = grupoMap.get(grupo)!;
    return {
      grupo,
      trabajadores: g.trabajadores,
      horas: g.horas,
      costoUsd: g.costoUsd,
      tarifaPromedio: g.horas > 0 ? g.costoUsd / g.horas : 0,
    };
  }).filter((g) => g.horas > 0 || g.costoUsd > 0);

  const porSemana: ModFlotaSemana[] = Array.from(semanaMap.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([semana, s]) => ({
      semana,
      etiqueta: `Sem ${semana}`,
      horas: s.horas,
      costoUsd: s.costoUsd,
      trabajadores: s.trabajadores,
    }));

  return {
    disponible: true,
    requiereSesion: false,
    nota: mesesPreliminares.length > 0 ? 'Preliminar (D27 · mes calendario)' : null,
    totalTrabajadores: porGrupo.reduce((s, g) => s + g.trabajadores, 0),
    totalHoras: porGrupo.reduce((s, g) => s + g.horas, 0),
    totalCostoUsd: porGrupo.reduce((s, g) => s + g.costoUsd, 0),
    porGrupo,
    porSemana,
  };
}

export async function buildInformeInternosData(
  params: InformeInternosParams
): Promise<InformeInternosDataModel> {
  const anio = params.anio || DEFAULT_FILTROS_GLOBALES.anio;
  const tipoPeriodo = params.tipoPeriodo || 'mes';
  const mesCorte =
    tipoPeriodo === 'personalizado'
      ? Math.max(params.mesDesde, params.mesHasta)
      : params.mes;
  const mesDesde = tipoPeriodo === 'personalizado' ? Math.min(params.mesDesde, params.mesHasta) : 1;
  const mesHasta = mesCorte;
  const incluirNormalizaciones = params.incluirNormalizaciones ?? true;

  const mesInfo = getMesInfo(mesCorte);
  const mesAntInfo = mesCorte > 1 ? getMesInfo(mesCorte - 1) : null;
  const etiquetaPeriodo =
    tipoPeriodo === 'mes'
      ? `${mesInfo.nombre} ${anio}`
      : tipoPeriodo === 'acumulado'
      ? `Acumulado Ene–${mesInfo.corto} ${anio}`
      : `${getMesInfo(mesDesde).corto}–${mesInfo.corto} ${anio}`;

  const mesesColumnas = Array.from({ length: mesCorte }, (_, i) => i + 1);
  const mesesConsultados =
    tipoPeriodo === 'mes'
      ? [mesCorte]
      : Array.from({ length: Math.max(1, mesHasta - mesDesde + 1) }, (_, i) => mesDesde + i);

  // Tarjetas "Total {Mes}" y comparaciones contra el mes anterior: siempre el mes de corte
  // (el acumulado va en las tablas "Total {Año}"), igual que el informe de Externos.
  const basePeriodo = (clasificacion: 'internos-capex' | 'opex-flota' | 'opex-infra'): ParametrosCostos => ({
    anio,
    tipoPeriodo: 'mes',
    mes: mesCorte,
    mesDesde: mesCorte,
    mesHasta: mesCorte,
    clasificacion,
    proyectos: [],
    incluirNormalizaciones,
  });

  const baseAnio = (clasificacion: 'internos-capex' | 'opex-flota' | 'opex-infra'): ParametrosCostos => ({
    anio,
    tipoPeriodo: 'personalizado',
    mes: mesCorte,
    mesDesde: 1,
    mesHasta: mesCorte,
    clasificacion,
    proyectos: [],
    incluirNormalizaciones: true,
  });

  const base2025 = (clasificacion: 'internos-capex' | 'opex-flota' | 'opex-infra'): ParametrosCostos => ({
    anio: anio - 1,
    tipoPeriodo: 'acumulado',
    mes: 12,
    mesDesde: 1,
    mesHasta: 12,
    clasificacion,
    proyectos: [],
    incluirNormalizaciones: true,
  });

  // Consultas en paralelo (idénticas a Etapa 6)
  const [
    capexPer,
    flotaPer,
    infraPer,
    capexAnio,
    flotaAnio,
    infraAnio,
    capex2025,
    flota2025,
    infra2025,
    regCapexPer,
    regFlotaPer,
    modFlota,
    fechaCorteTexto,
    comentariosGuardados,
  ] = await Promise.all([
    getCostos(basePeriodo('internos-capex')),
    getCostos(basePeriodo('opex-flota')),
    getCostos(basePeriodo('opex-infra')),
    getCostos(baseAnio('internos-capex')),
    getCostos(baseAnio('opex-flota')),
    getCostos(baseAnio('opex-infra')),
    getCostos(base2025('internos-capex')),
    getCostos(base2025('opex-flota')),
    getCostos(base2025('opex-infra')),
    explorarRegistrosInternos(
      basePeriodo('internos-capex'),
      ['Materiales Directos', 'Servicios Directos'],
      false
    ),
    explorarRegistrosInternos(
      basePeriodo('opex-flota'),
      ['Materiales Directos', 'Servicios Directos', 'Mano de Obra Directa'],
      false
    ),
    getModFlotaCompleto(anio, mesesConsultados),
    obtenerFechaCorteTexto(anio, mesCorte),
    cargarComentariosInternos(anio, mesCorte),
  ]);

  const requiereSesionSupabase =
    capexPer.requiereSesionSupabase ||
    flotaPer.requiereSesionSupabase ||
    infraPer.requiereSesionSupabase ||
    modFlota.requiereSesion;

  // Montos enteros únicos por cuenta · mes (los mismos del Excel de costos y de cualquier informe posterior):
  // mes = acumulado redondeado al cierre del mes − acumulado redondeado al cierre del mes anterior.
  // El total del grupo (CAPEX, Flota, Infraestructura) también es su acumulado redondeado al cierre de cada mes; la
  // diferencia de redondeo entre el grupo y la suma de sus cuentas (1 a 3 USD) va a la cuenta más grande de ese mes.
  const canonGrupo = (res: ResultadoCostosCentral): CanonMapa => {
    const c = construirCanonEnteros(res.porProyecto, mesesColumnas);
    let cum = 0;
    let prev = 0;
    for (const m of mesesColumnas) {
      cum += res.porProyecto.reduce((a, p) => a + (p.porMes[m] || 0), 0);
      const T = redondearUsd(cum);
      const V = T - prev;
      prev = T;
      const filas = Array.from(c.values()).map((pm) => pm[m]).filter(Boolean);
      const d = V - filas.reduce((a, f) => a + f.total, 0);
      if (d !== 0 && filas.length > 0) {
        const f = filas.reduce((a, x) => (Math.abs(x.total) > Math.abs(a.total) ? x : a), filas[0]);
        f.total += d;
        const cats = Object.keys(f.porCat) as CategoriaOficial[];
        let kMax: CategoriaOficial | 'Ajuste' = cats[0];
        for (const k of cats) if (Math.abs(f.porCat[k]) > Math.abs(kMax === 'Ajuste' ? f.ajuste : f.porCat[kMax])) kMax = k;
        if (Math.abs(f.ajuste) > Math.abs(kMax === 'Ajuste' ? f.ajuste : f.porCat[kMax])) kMax = 'Ajuste';
        if (kMax === 'Ajuste') f.ajuste += d;
        else f.porCat[kMax] += d;
      }
    }
    return c;
  };
  const canonCapex = canonGrupo(capexAnio);
  const canonFlota = canonGrupo(flotaAnio);
  const canonInfra = canonGrupo(infraAnio);
  const r0 = redondearUsd;
  const cTot = (c: CanonMapa, cta: string, m: number) => c.get(cta)?.[m]?.total || 0;
  const cAj = (c: CanonMapa, cta: string, m: number) => c.get(cta)?.[m]?.ajuste || 0;
  const cPorMes = (c: CanonMapa, cta: string): Record<number, number> => {
    const o: Record<number, number> = {};
    for (const m of mesesColumnas) o[m] = cTot(c, cta, m);
    return o;
  };
  const cAnio = (c: CanonMapa, cta: string) => mesesColumnas.reduce((a, m) => a + cTot(c, cta, m), 0);
  const cAnioSinAj = (c: CanonMapa, cta: string) =>
    mesesColumnas.reduce((a, m) => a + cTot(c, cta, m) - cAj(c, cta, m), 0);
  try {
    (globalThis as unknown as { __informeCuadreInternos?: unknown }).__informeCuadreInternos = {
      anio,
      mesCorte,
      capex: Object.fromEntries(canonCapex.entries()),
      flota: Object.fromEntries(canonFlota.entries()),
      infra: Object.fromEntries(canonInfra.entries()),
    };
  } catch {
    /* sin efecto */
  }

  const estadoCierre = capexPer.estadoCierre;
  const sinDatos =
    esMesSinDatosExternos(anio, mesCorte) &&
    Math.abs(capexPer.totalGeneralUsd + flotaPer.totalGeneralUsd + infraPer.totalGeneralUsd) < 0.01;
  const esPreliminar = estadoCierre !== 'cerrado';
  const etiquetaEstado = sinDatos ? 'Pendiente de carga' : capexPer.etiquetaEstado;

  // ==================== LÁMINA 2: RESUMEN EJECUTIVO (D24) ====================
  const mkPorMesC = (c: CanonMapa): Record<number, number> => {
    const out: Record<number, number> = {};
    for (const m of mesesColumnas) {
      let t = 0;
      for (const pm of c.values()) t += pm[m]?.total || 0;
      out[m] = t;
    }
    return out;
  };
  const capexPorMesMap = mkPorMesC(canonCapex);
  const flotaPorMesMap = mkPorMesC(canonFlota);
  const infraPorMesMap = mkPorMesC(canonInfra);
  const capexMes = capexPorMesMap[mesCorte] || 0;
  const flotaMes = flotaPorMesMap[mesCorte] || 0;
  const infraMes = infraPorMesMap[mesCorte] || 0;
  const totalOpex = flotaMes + infraMes;
  const totalMes = capexMes + totalOpex;

  const antDe = (map: Record<number, number>, res: ResultadoCostosCentral) =>
    mesCorte > 1 ? map[mesCorte - 1] || 0 : res.totalAnteriorUsd !== null && res.totalAnteriorUsd !== undefined ? r0(res.totalAnteriorUsd) : null;
  const capexAnt = antDe(capexPorMesMap, capexPer);
  const flotaAnt = antDe(flotaPorMesMap, flotaPer);
  const infraAnt = antDe(infraPorMesMap, infraPer);
  const opexAnt =
    flotaAnt !== null || infraAnt !== null ? (flotaAnt || 0) + (infraAnt || 0) : null;
  const totalMesAnt =
    capexAnt !== null || opexAnt !== null ? (capexAnt || 0) + (opexAnt || 0) : null;

  const serieEvolutivo = mesesColumnas.map((m) => {
    const c = capexPorMesMap[m] || 0;
    const f = flotaPorMesMap[m] || 0;
    const i = infraPorMesMap[m] || 0;
    return {
      mes: m,
      mesCorto: getMesInfo(m).corto.toLowerCase(),
      capex: c,
      flota: f,
      infra: i,
    };
  });

  const totalPorMesResumen: Record<number, number> = {};
  for (const m of mesesColumnas) {
    totalPorMesResumen[m] = (capexPorMesMap[m] || 0) + (flotaPorMesMap[m] || 0) + (infraPorMesMap[m] || 0);
  }

  const sumMeses = (map: Record<number, number>) =>
    mesesColumnas.reduce((s, m) => s + (map[m] || 0), 0);

  const lamina2 = {
    capexMes,
    capexAnt,
    capexVarPct: calcVariacionPct(capexMes, capexAnt),
    flotaMes,
    flotaAnt,
    flotaVarPct: calcVariacionPct(flotaMes, flotaAnt),
    infraMes,
    infraAnt,
    infraVarPct: calcVariacionPct(infraMes, infraAnt),
    totalOpex,
    opexAnt,
    opexVarPct: calcVariacionPct(totalOpex, opexAnt),
    totalMes,
    totalMesAnt,
    totalVarPct: calcVariacionPct(totalMes, totalMesAnt),
    serieEvolutivo,
    distribucionTorta: [
      {
        label: 'Proyectos Internos (CAPEX)',
        montoUsd: capexMes,
        porcentaje: totalMes > 0 ? (capexMes / totalMes) * 100 : 0,
      },
      {
        label: 'Mantto. Flota (OPEX)',
        montoUsd: flotaMes,
        porcentaje: totalMes > 0 ? (flotaMes / totalMes) * 100 : 0,
      },
      {
        label: 'Mantto. Infraestructura (OPEX)',
        montoUsd: infraMes,
        porcentaje: totalMes > 0 ? (infraMes / totalMes) * 100 : 0,
      },
    ],
    tabla: [
      {
        id: 'capex' as const,
        label: 'Proyectos Internos (CAPEX)',
        porMes: capexPorMesMap,
        acumuladoUsd: sumMeses(capexPorMesMap),
      },
      {
        id: 'flota' as const,
        label: 'Mantto. Flota (OPEX)',
        porMes: flotaPorMesMap,
        acumuladoUsd: sumMeses(flotaPorMesMap),
      },
      {
        id: 'infra' as const,
        label: 'Mantto. Infraestructura (OPEX)',
        porMes: infraPorMesMap,
        acumuladoUsd: sumMeses(infraPorMesMap),
      },
      {
        id: 'total' as const,
        label: 'Total',
        porMes: totalPorMesResumen,
        acumuladoUsd: sumMeses(totalPorMesResumen),
      },
    ],
  };

  // ==================== LÁMINA 3 y 4: CAPEX ====================
  const mesAntNum = mesCorte > 1 ? mesCorte - 1 : null;
  const mapCapexPer = new Map(capexPer.porProyecto.map((p) => [p.cuentaAux, p]));
  const mapCapexAnio = new Map(capexAnio.porProyecto.map((p) => [p.cuentaAux, p]));
  const mapCapex25 = new Map(capex2025.porProyecto.map((p) => [p.cuentaAux, p]));
  const cuentasCapex = new Set<string>([...mapCapexPer.keys(), ...mapCapexAnio.keys()]);

  const proyectosCapex: FilaCapexProyecto[] = Array.from(cuentasCapex)
    .map((cta) => {
      const pPer = mapCapexPer.get(cta);
      const pAnio = mapCapexAnio.get(cta);
      const p25 = mapCapex25.get(cta);
      const ref = pPer || pAnio!;
      const montoMes = cTot(canonCapex, cta, mesCorte);
      const montoMesAnt = mesAntNum ? cTot(canonCapex, cta, mesAntNum) : null;
      const diferenciaUsd = montoMesAnt !== null ? montoMes - montoMesAnt : 0;
      return {
        cuentaAux: cta,
        nombre: ref.nombre,
        nombreCorto: nombreCortoCuenta(cta, ref.nombre),
        monto2025: r0(p25?.totalMesUsd),
        ajuste2025: r0(p25?.ajusteUsd),
        porMes: cPorMes(canonCapex, cta),
        totalAnioSinAjuste: cAnioSinAj(canonCapex, cta),
        totalAnioConAjuste: cAnio(canonCapex, cta),
        montoMes,
        montoMesAnt,
        diferenciaUsd,
        variacionPct: calcVariacionPct(montoMes, montoMesAnt),
      };
    })
    .sort((a, b) => b.montoMes - a.montoMes || b.totalAnioConAjuste - a.totalAnioConAjuste);

  const lamina3 = {
    totalMesUsd: capexMes,
    totalMesAntUsd: capexAnt,
    variacionPct: calcVariacionPct(capexMes, capexAnt),
    acumuladoSinAjusteUsd: proyectosCapex.reduce((s, p) => s + p.totalAnioSinAjuste, 0),
    mayorProyecto: proyectosCapex[0] || null,
    serieEvolutivo: mesesColumnas.map((m) => ({
      mes: m,
      mesCorto: getMesInfo(m).corto.toLowerCase(),
      montoUsd: capexPorMesMap[m] || 0,
    })),
    proyectos: proyectosCapex,
    total2025: proyectosCapex.reduce((s, p) => s + p.monto2025, 0),
    totalAjuste2025: proyectosCapex.reduce((s, p) => s + p.ajuste2025, 0),
    totalPorMes: capexPorMesMap,
    totalAnioConAjuste: proyectosCapex.reduce((s, p) => s + p.totalAnioConAjuste, 0),
  };

  // Voces de gasto CAPEX por cuenta para prellenar tarjetas de Lámina 4
  const vocesCapexPorCuenta = new Map<string, Map<string, number>>();
  for (const r of regCapexPer) {
    if (!vocesCapexPorCuenta.has(r.cuentaAux)) {
      vocesCapexPorCuenta.set(r.cuentaAux, new Map());
    }
    const m = vocesCapexPorCuenta.get(r.cuentaAux)!;
    const voz = r.vozGasto || 'Sin voz de gasto';
    m.set(voz, (m.get(voz) || 0) + (Number(r.totalUsd) || 0));
  }

  const proyectosPorVariacion = [...proyectosCapex]
    .filter((p) => Math.abs(p.montoMes) > 0.01 || Math.abs(p.montoMesAnt || 0) > 0.01)
    .sort((a, b) => Math.abs(b.diferenciaUsd) - Math.abs(a.diferenciaUsd));

  const tarjetasCapex: TarjetaVariacionCapex[] = proyectosPorVariacion.slice(0, 4).map((p) => {
    const mapVoces = vocesCapexPorCuenta.get(p.cuentaAux);
    let vocesDefault = INFORMACION_NO_DISPONIBLE;
    if (mapVoces && mapVoces.size > 0) {
      const top = Array.from(mapVoces.entries())
        .sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))
        .slice(0, 3)
        .map(([v, usd]) => `${v} ($ ${fmtVE(usd)})`);
      vocesDefault = top.join(' · ');
    }
    return {
      cuentaAux: p.cuentaAux,
      nombreCorto: p.nombreCorto,
      montoMesUsd: p.montoMes,
      variacionPct: p.variacionPct,
      claveComentario: `lamina-4-var-${p.cuentaAux}`,
      vocesDefault,
    };
  });

  const lamina4 = {
    barras: proyectosPorVariacion.slice(0, 8),
    tarjetas: tarjetasCapex,
  };

  // ==================== LÁMINA 5: VOCES DE GASTO CAPEX ====================
  const topProyectosCapexCols = proyectosCapex
    .filter((p) => p.montoMes > 0)
    .slice(0, 4)
    .map((p) => ({ cuentaAux: p.cuentaAux, nombreCorto: p.nombreCorto }));
  const topColKeys = new Set(topProyectosCapexCols.map((c) => c.cuentaAux));

  const buildCapexMatriz = (categoria: CategoriaOficial): MatrizVozProyectoRow[] => {
    const mapa = new Map<string, MatrizVozProyectoRow>();
    for (const r of regCapexPer) {
      if (r.categoria !== categoria) continue;
      const voz = r.vozGasto || 'Sin voz de gasto';
      if (!mapa.has(voz)) {
        const porProyecto: Record<string, number> = {};
        topProyectosCapexCols.forEach((c) => {
          porProyecto[c.cuentaAux] = 0;
        });
        mapa.set(voz, {
          categoria,
          vozGasto: voz,
          porProyecto,
          otrosUsd: 0,
          totalUsd: 0,
          itemsDetalle: [],
        });
      }
      const entry = mapa.get(voz)!;
      const monto = Number(r.totalUsd) || 0;
      if (topColKeys.has(r.cuentaAux)) {
        entry.porProyecto[r.cuentaAux] = (entry.porProyecto[r.cuentaAux] || 0) + monto;
      } else {
        entry.otrosUsd += monto;
      }
      entry.totalUsd += monto;
      entry.itemsDetalle.push({
        descripcion: r.descripcion || voz,
        cuentaAux: r.cuentaAux,
        nombreCorto: nombreCortoCuenta(r.cuentaAux, r.proyectoNombre),
        totalUsd: monto,
      });
    }
    return Array.from(mapa.values())
      .map((row) => ({
        ...row,
        itemsDetalle: row.itemsDetalle.sort((a, b) => Math.abs(b.totalUsd) - Math.abs(a.totalUsd)).slice(0, 3),
      }))
      .sort((a, b) => b.totalUsd - a.totalUsd)
      .slice(0, 8);
  };

  const filasMatCapex = buildCapexMatriz('Materiales Directos');
  const filasServCapex = buildCapexMatriz('Servicios Directos');

  const sumColsCapex = (filas: MatrizVozProyectoRow[]) => {
    const porProy: Record<string, number> = {};
    topProyectosCapexCols.forEach((c) => {
      porProy[c.cuentaAux] = filas.reduce((s, f) => s + (f.porProyecto[c.cuentaAux] || 0), 0);
    });
    const otros = filas.reduce((s, f) => s + f.otrosUsd, 0);
    const total = filas.reduce((s, f) => s + f.totalUsd, 0);
    return { porProy, otros, total };
  };

  const subMatCapex = sumColsCapex(filasMatCapex);
  const subServCapex = sumColsCapex(filasServCapex);
  const totalGenPorProyCapex: Record<string, number> = {};
  topProyectosCapexCols.forEach((c) => {
    totalGenPorProyCapex[c.cuentaAux] =
      (subMatCapex.porProy[c.cuentaAux] || 0) + (subServCapex.porProy[c.cuentaAux] || 0);
  });

  const todasVocesCapex = [...filasMatCapex, ...filasServCapex].sort((a, b) => b.totalUsd - a.totalUsd);
  const detalleVocesCapexDefault =
    todasVocesCapex.length > 0
      ? todasVocesCapex
          .slice(0, 4)
          .map((v) => {
            const topItem = v.itemsDetalle[0];
            const kUsd = fmtVE(v.totalUsd / 1000, 1);
            return topItem
              ? `${v.vozGasto.toUpperCase()}: ${topItem.nombreCorto} ($ ${kUsd}k) – ${topItem.descripcion}.`
              : `${v.vozGasto.toUpperCase()}: $ ${kUsd}k.`;
          })
          .join('\n')
      : INFORMACION_NO_DISPONIBLE;

  const lamina5 = {
    proyectosColumnas: topProyectosCapexCols,
    filasMateriales: filasMatCapex,
    subtotalMaterialesPorProyecto: subMatCapex.porProy,
    subtotalMaterialesOtros: subMatCapex.otros,
    subtotalMaterialesTotal: subMatCapex.total,
    filasServicios: filasServCapex,
    subtotalServiciosPorProyecto: subServCapex.porProy,
    subtotalServiciosOtros: subServCapex.otros,
    subtotalServiciosTotal: subServCapex.total,
    totalGeneralPorProyecto: totalGenPorProyCapex,
    totalGeneralOtros: subMatCapex.otros + subServCapex.otros,
    totalGeneral: subMatCapex.total + subServCapex.total,
    topVocesBarras: todasVocesCapex.slice(0, 8).map((v) => ({
      vozGasto: v.vozGasto,
      totalUsd: v.totalUsd,
    })),
    detalleVocesDefault: detalleVocesCapexDefault,
  };

  // ==================== LÁMINA 6 y 10: FLOTA y GRÚAS ====================
  const mapFlotaPer = new Map(flotaPer.porProyecto.map((p) => [p.cuentaAux, p]));
  const mapFlotaAnio = new Map(flotaAnio.porProyecto.map((p) => [p.cuentaAux, p]));
  const mapFlota25 = new Map(flota2025.porProyecto.map((p) => [p.cuentaAux, p]));
  const cuentasFlota = new Set<string>([...mapFlotaPer.keys(), ...mapFlotaAnio.keys()]);

  const equiposFlota: FilaEquipoFlota[] = Array.from(cuentasFlota)
    .map((cta) => {
      const pPer = mapFlotaPer.get(cta);
      const pAnio = mapFlotaAnio.get(cta);
      const p25 = mapFlota25.get(cta);
      const ref = pPer || pAnio!;
      const montoMes = cTot(canonFlota, cta, mesCorte);
      const montoMesAnt = mesAntNum ? cTot(canonFlota, cta, mesAntNum) : null;
      const porMes = cPorMes(canonFlota, cta);
      return {
        cuentaAux: cta,
        nombre: ref.nombre,
        nombreCorto: nombreCortoCuenta(cta, ref.nombre),
        grupo: clasificarTipoEquipoPlantilla(null, ref.nombre, cta),
        esGrua: esCuentaGrua(cta, ref.nombre),
        ajuste2025: r0(p25?.ajusteUsd),
        porMes,
        totalAnio: cAnio(canonFlota, cta),
        montoMes,
        montoMesAnt,
        diferenciaUsd: montoMesAnt !== null ? montoMes - montoMesAnt : 0,
        variacionPct: calcVariacionPct(montoMes, montoMesAnt),
        miniSerie: mesesColumnas.map((m) => porMes[m] || 0),
      };
    })
    .sort((a, b) => b.montoMes - a.montoMes || b.totalAnio - a.totalAnio);

  const porGrupoFlota: FilaGrupoFlota[] = GRUPOS_EQUIPO_PLANTILLA.map((grupo) => {
    const items = equiposFlota.filter((e) => e.grupo === grupo);
    const porMes: Record<number, number> = {};
    for (const m of mesesColumnas) {
      porMes[m] = items.reduce((s, it) => s + (it.porMes[m] || 0), 0);
    }
    return {
      grupo,
      ajuste2025: items.reduce((s, it) => s + it.ajuste2025, 0),
      porMes,
      totalAnio: items.reduce((s, it) => s + it.totalAnio, 0),
      montoMes: items.reduce((s, it) => s + it.montoMes, 0),
    };
  });

  const gruas = equiposFlota.filter((e) => e.esGrua);
  const otrosEquipos = equiposFlota.filter((e) => !e.esGrua);

  const serieGruasVsOtros = mesesColumnas.map((m) => ({
    mes: m,
    mesCorto: getMesInfo(m).corto.toLowerCase(),
    gruasUsd: gruas.reduce((s, g) => s + (g.porMes[m] || 0), 0),
    otrosUsd: otrosEquipos.reduce((s, o) => s + (o.porMes[m] || 0), 0),
  }));

  const equipoMayorVar =
    [...equiposFlota].sort((a, b) => Math.abs(b.diferenciaUsd) - Math.abs(a.diferenciaUsd))[0] || null;

  const lamina6 = {
    totalMesUsd: flotaMes,
    totalMesAntUsd: flotaAnt,
    variacionPct: calcVariacionPct(flotaMes, flotaAnt),
    acumuladoAnioUsd: porGrupoFlota.reduce((s, g) => s + g.totalAnio, 0),
    equipoMayorVar,
    serieEvolutivoTotal: mesesColumnas.map((m) => ({
      mes: m,
      mesCorto: getMesInfo(m).corto.toLowerCase(),
      montoUsd: flotaPorMesMap[m] || 0,
    })),
    serieGruasVsOtros,
    porGrupo: porGrupoFlota,
    totalAjuste2025: porGrupoFlota.reduce((s, g) => s + g.ajuste2025, 0),
    totalPorMes: flotaPorMesMap,
    totalAnio: porGrupoFlota.reduce((s, g) => s + g.totalAnio, 0),
    top10Equipos: equiposFlota.filter((e) => Math.abs(e.montoMes) > 0.01).slice(0, 10),
  };

  // ==================== LÁMINA 7: VOCES DE GASTO FLOTA ====================
  const grupoPorCuenta = new Map(equiposFlota.map((e) => [e.cuentaAux, e.grupo] as const));
  const buildFlotaMatriz = (
    categoria: 'Materiales Directos' | 'Servicios Directos' | 'Mano de Obra Directa'
  ): {
    filas: MatrizVozGrupoFlotaRow[];
    subtotal: Record<GrupoEquipoPlantilla, number>;
    total: number;
  } => {
    const mapa = new Map<string, MatrizVozGrupoFlotaRow>();
    const subtotal = {} as Record<GrupoEquipoPlantilla, number>;
    GRUPOS_EQUIPO_PLANTILLA.forEach((g) => {
      subtotal[g] = 0;
    });
    let total = 0;

    for (const r of regFlotaPer) {
      if (r.categoria !== categoria) continue;
      const grupo = grupoPorCuenta.get(r.cuentaAux) ?? clasificarTipoEquipoPlantilla(null, r.proyectoNombre, r.cuentaAux);
      const monto = Number(r.totalUsd) || 0;
      subtotal[grupo] += monto;
      total += monto;

      const voz = r.vozGasto || 'Sin voz de gasto';
      if (!mapa.has(voz)) {
        const porGrupo = {} as Record<GrupoEquipoPlantilla, number>;
        GRUPOS_EQUIPO_PLANTILLA.forEach((g) => {
          porGrupo[g] = 0;
        });
        mapa.set(voz, {
          categoria,
          vozGasto: voz,
          porGrupo,
          totalUsd: 0,
          itemsDetalle: [],
        });
      }
      const entry = mapa.get(voz)!;
      entry.porGrupo[grupo] += monto;
      entry.totalUsd += monto;
      entry.itemsDetalle.push({
        descripcion: r.descripcion || voz,
        cuentaAux: r.cuentaAux,
        nombreCorto: nombreCortoCuenta(r.cuentaAux, r.proyectoNombre),
        totalUsd: monto,
      });
    }

    const filas = Array.from(mapa.values())
      .map((row) => ({
        ...row,
        itemsDetalle: row.itemsDetalle.sort((a, b) => Math.abs(b.totalUsd) - Math.abs(a.totalUsd)).slice(0, 2),
      }))
      .sort((a, b) => b.totalUsd - a.totalUsd)
      .slice(0, 6);

    return { filas, subtotal, total };
  };

  const matFlota = buildFlotaMatriz('Materiales Directos');
  const servFlota = buildFlotaMatriz('Servicios Directos');
  const modMatrizFlota = buildFlotaMatriz('Mano de Obra Directa');

  const totalDirectosPorGrupo = {} as Record<GrupoEquipoPlantilla, number>;
  GRUPOS_EQUIPO_PLANTILLA.forEach((g) => {
    totalDirectosPorGrupo[g] =
      (matFlota.subtotal[g] || 0) + (servFlota.subtotal[g] || 0) + (modMatrizFlota.subtotal[g] || 0);
  });
  const totalCostosDirectosFlota = matFlota.total + servFlota.total + modMatrizFlota.total;

  const todasVocesFlota = [...matFlota.filas, ...servFlota.filas].sort((a, b) => b.totalUsd - a.totalUsd);
  const detalleVocesFlotaDefault =
    todasVocesFlota.length > 0
      ? todasVocesFlota
          .slice(0, 4)
          .map((v) => {
            const topItem = v.itemsDetalle[0];
            const kUsd = fmtVE(v.totalUsd / 1000, 1);
            return topItem
              ? `${v.vozGasto.toUpperCase()}: ${topItem.nombreCorto} ($ ${kUsd}k) – ${topItem.descripcion}.`
              : `${v.vozGasto.toUpperCase()}: $ ${kUsd}k.`;
          })
          .join('\n')
      : INFORMACION_NO_DISPONIBLE;

  const lamina7 = {
    grupos: GRUPOS_EQUIPO_PLANTILLA,
    filasMateriales: matFlota.filas,
    subtotalMateriales: matFlota.subtotal,
    totalMateriales: matFlota.total,
    filasServicios: servFlota.filas,
    subtotalServicios: servFlota.subtotal,
    totalServicios: servFlota.total,
    filasMod: modMatrizFlota.filas,
    subtotalMod: modMatrizFlota.subtotal,
    totalMod: modMatrizFlota.total,
    totalDirectosPorGrupo,
    totalCostosDirectos: totalCostosDirectosFlota,
    distribucionTorta: [
      {
        label: 'Materiales Directos',
        montoUsd: matFlota.total,
        porcentaje: totalCostosDirectosFlota > 0 ? (matFlota.total / totalCostosDirectosFlota) * 100 : 0,
      },
      {
        label: 'Servicios Directos',
        montoUsd: servFlota.total,
        porcentaje: totalCostosDirectosFlota > 0 ? (servFlota.total / totalCostosDirectosFlota) * 100 : 0,
      },
      {
        label: 'Mano de Obra Directa',
        montoUsd: modMatrizFlota.total,
        porcentaje: totalCostosDirectosFlota > 0 ? (modMatrizFlota.total / totalCostosDirectosFlota) * 100 : 0,
      },
    ],
    detalleVocesDefault: detalleVocesFlotaDefault,
  };

  // ==================== LÁMINA 9: INFRAESTRUCTURA ====================
  const mapInfraPer = new Map(infraPer.porProyecto.map((p) => [p.cuentaAux, p]));
  const mapInfraAnio = new Map(infraAnio.porProyecto.map((p) => [p.cuentaAux, p]));
  const mapInfra25 = new Map(infra2025.porProyecto.map((p) => [p.cuentaAux, p]));
  const cuentasInfraKeys = new Set<string>([...mapInfraPer.keys(), ...mapInfraAnio.keys()]);

  const cuentasInfra: FilaCuentaInfra[] = Array.from(cuentasInfraKeys)
    .map((cta) => {
      const pPer = mapInfraPer.get(cta);
      const pAnio = mapInfraAnio.get(cta);
      const p25 = mapInfra25.get(cta);
      const ref = pPer || pAnio!;
      const montoMes = cTot(canonInfra, cta, mesCorte);
      const montoMesAnt = mesAntNum ? cTot(canonInfra, cta, mesAntNum) : null;
      return {
        cuentaAux: cta,
        nombre: ref.nombre,
        nombreCorto: nombreCortoCuenta(cta, ref.nombre),
        ajuste2025: r0(p25?.ajusteUsd),
        porMes: cPorMes(canonInfra, cta),
        totalAnio: cAnio(canonInfra, cta),
        montoMes,
        montoMesAnt,
        diferenciaUsd: montoMesAnt !== null ? montoMes - montoMesAnt : 0,
        variacionPct: calcVariacionPct(montoMes, montoMesAnt),
      };
    })
    .sort((a, b) => b.montoMes - a.montoMes || b.totalAnio - a.totalAnio);

  const mayorIncrementoInfra =
    [...cuentasInfra].sort((a, b) => b.diferenciaUsd - a.diferenciaUsd)[0] || null;

  const lamina9 = {
    totalMesUsd: infraMes,
    totalMesAntUsd: infraAnt,
    variacionPct: calcVariacionPct(infraMes, infraAnt),
    acumuladoAnioUsd: cuentasInfra.reduce((s, c) => s + c.totalAnio, 0),
    mayorIncremento: mayorIncrementoInfra,
    serieEvolutivo: mesesColumnas.map((m) => ({
      mes: m,
      mesCorto: getMesInfo(m).corto.toLowerCase(),
      montoUsd: infraPorMesMap[m] || 0,
    })),
    barrasVariacion: [...cuentasInfra]
      .filter((c) => Math.abs(c.montoMes) > 0.01 || Math.abs(c.montoMesAnt || 0) > 0.01)
      .slice(0, 8),
    cuentas: cuentasInfra,
    totalAjuste2025: cuentasInfra.reduce((s, c) => s + c.ajuste2025, 0),
    totalPorMes: infraPorMesMap,
    totalAnio: cuentasInfra.reduce((s, c) => s + c.totalAnio, 0),
  };

  // ==================== LÁMINA 10: MANTTO. GRÚAS ====================
  const totalGruasMes = gruas.reduce((s, g) => s + g.montoMes, 0);
  const totalGruasAnt =
    mesAntNum !== null ? gruas.reduce((s, g) => s + (g.porMes[mesAntNum] || 0), 0) : null;
  const totalGruasAnio = gruas.reduce((s, g) => s + g.totalAnio, 0);
  const gruasActivas = gruas.filter((g) => Math.abs(g.montoMes) > 0.01).length;

  const gruasOrdenadas = [...gruas].sort((a, b) => b.montoMes - a.montoMes);
  const top5GruasList = gruasOrdenadas.slice(0, 5).map((g) => ({
    label: g.nombreCorto,
    montoUsd: g.montoMes,
  }));
  const otrasGruasSum = gruasOrdenadas.slice(5).reduce((s, g) => s + g.montoMes, 0);
  if (otrasGruasSum > 0.01) {
    top5GruasList.push({ label: 'Otras grúas', montoUsd: otrasGruasSum });
  }

  const gruasVariacion = [...gruas]
    .filter((g) => Math.abs(g.montoMes) > 0.01 || Math.abs(g.montoMesAnt || 0) > 0.01)
    .sort((a, b) => Math.abs(b.diferenciaUsd) - Math.abs(a.diferenciaUsd))
    .slice(0, 8);

  const subieron = gruasVariacion
    .filter((g) => g.diferenciaUsd > 0)
    .slice(0, 3)
    .map((g) => `${g.nombreCorto} (+$ ${fmtVE(g.diferenciaUsd)})`);
  const bajaron = gruasVariacion
    .filter((g) => g.diferenciaUsd < 0)
    .slice(0, 3)
    .map((g) => `${g.nombreCorto} (-$ ${fmtVE(Math.abs(g.diferenciaUsd))})`);

  const textoSubieronBajaronDefault =
    subieron.length > 0 || bajaron.length > 0
      ? `Subieron: ${subieron.length > 0 ? subieron.join(', ') : 'ninguna'}. / Bajaron: ${
          bajaron.length > 0 ? bajaron.join(', ') : 'ninguna'
        }.`
      : INFORMACION_NO_DISPONIBLE;

  const lamina10 = {
    totalMesUsd: totalGruasMes,
    totalMesAntUsd: totalGruasAnt,
    variacionPct: calcVariacionPct(totalGruasMes, totalGruasAnt),
    acumuladoAnioUsd: totalGruasAnio,
    gruaMayorGasto: gruasOrdenadas[0] || null,
    gruasActivas,
    serieEvolutivo: serieGruasVsOtros.map((s) => ({
      mes: s.mes,
      mesCorto: s.mesCorto,
      montoUsd: s.gruasUsd,
    })),
    top5Gruas: top5GruasList,
    detalleVariaciones: gruasVariacion,
    textoSubieronBajaronDefault,
  };

  // ==================== CUADRE DE VOCES (sin diferencias) ====================
  // Cada columna (proyecto / tipo de equipo) suma exactamente su costo del mes por categoría; lo que no entra en el
  // top de voces va en "Otras voces".
  const catMes = (c: CanonMapa, ctas: string[], cat: CategoriaOficial) =>
    ctas.reduce((a, cta) => a + (c.get(cta)?.[mesCorte]?.porCat[cat] || 0), 0);
  {
    const cols = lamina5.proyectosColumnas.map((c) => c.cuentaAux);
    const otrasCtas = Array.from(canonCapex.keys()).filter((k) => !cols.includes(k));
    const ajustar = (cat: CategoriaOficial, filas: MatrizVozProyectoRow[]) => {
      const exactoCol = (cta: string | null) =>
        regCapexPer
          .filter((r) => r.categoria === cat && (cta === null ? !cols.includes(r.cuentaAux) : r.cuentaAux === cta))
          .reduce((a, r) => a + (Number(r.totalUsd) || 0), 0);
      const otras: MatrizVozProyectoRow = { categoria: cat, vozGasto: 'Otras voces', porProyecto: {}, otrosUsd: 0, totalUsd: 0, itemsDetalle: [] };
      const todas = [...filas, otras];
      for (const cta of cols) {
        otras.porProyecto[cta] = exactoCol(cta) - filas.reduce((a, f) => a + (f.porProyecto[cta] || 0), 0);
        const { valores, sinRepartir } = repartirEntero(catMes(canonCapex, [cta], cat), todas.map((f) => f.porProyecto[cta] || 0));
        todas.forEach((f, i) => (f.porProyecto[cta] = valores[i]));
        otras.porProyecto[cta] += sinRepartir;
      }
      otras.otrosUsd = exactoCol(null) - filas.reduce((a, f) => a + f.otrosUsd, 0);
      const ro = repartirEntero(catMes(canonCapex, otrasCtas, cat), todas.map((f) => f.otrosUsd));
      todas.forEach((f, i) => (f.otrosUsd = ro.valores[i]));
      otras.otrosUsd += ro.sinRepartir;
      for (const f of todas) f.totalUsd = cols.reduce((a, c) => a + (f.porProyecto[c] || 0), 0) + f.otrosUsd;
      return todas.filter((f) => f !== otras || Math.abs(f.totalUsd) > 0 || cols.some((c) => f.porProyecto[c]));
    };
    lamina5.filasMateriales = ajustar('Materiales Directos', lamina5.filasMateriales);
    lamina5.filasServicios = ajustar('Servicios Directos', lamina5.filasServicios);
    const sub = (filas: MatrizVozProyectoRow[]) => {
      const porProy: Record<string, number> = {};
      cols.forEach((c) => (porProy[c] = filas.reduce((a, f) => a + (f.porProyecto[c] || 0), 0)));
      return { porProy, otros: filas.reduce((a, f) => a + f.otrosUsd, 0), total: filas.reduce((a, f) => a + f.totalUsd, 0) };
    };
    const sm = sub(lamina5.filasMateriales);
    const ss = sub(lamina5.filasServicios);
    lamina5.subtotalMaterialesPorProyecto = sm.porProy;
    lamina5.subtotalMaterialesOtros = sm.otros;
    lamina5.subtotalMaterialesTotal = sm.total;
    lamina5.subtotalServiciosPorProyecto = ss.porProy;
    lamina5.subtotalServiciosOtros = ss.otros;
    lamina5.subtotalServiciosTotal = ss.total;
    cols.forEach((c) => (lamina5.totalGeneralPorProyecto[c] = (sm.porProy[c] || 0) + (ss.porProy[c] || 0)));
    lamina5.totalGeneralOtros = sm.otros + ss.otros;
    lamina5.totalGeneral = sm.total + ss.total;
    lamina5.topVocesBarras = [...lamina5.filasMateriales, ...lamina5.filasServicios]
      .filter((v) => v.vozGasto !== 'Otras voces')
      .sort((a, b) => b.totalUsd - a.totalUsd)
      .slice(0, 8)
      .map((v) => ({ vozGasto: v.vozGasto, totalUsd: v.totalUsd }));
  }
  {
    const ctasGrupo = (g: GrupoEquipoPlantilla) => equiposFlota.filter((e) => e.grupo === g).map((e) => e.cuentaAux);
    const ajustarF = (
      cat: 'Materiales Directos' | 'Servicios Directos' | 'Mano de Obra Directa',
      filas: MatrizVozGrupoFlotaRow[]
    ) => {
      const otras: MatrizVozGrupoFlotaRow = { categoria: cat, vozGasto: 'Otras voces', porGrupo: {} as Record<GrupoEquipoPlantilla, number>, totalUsd: 0, itemsDetalle: [] };
      const todas = [...filas, otras];
      for (const g of GRUPOS_EQUIPO_PLANTILLA) {
        const exacto = regFlotaPer
          .filter((r) => r.categoria === cat && (grupoPorCuenta.get(r.cuentaAux) ?? clasificarTipoEquipoPlantilla(null, r.proyectoNombre, r.cuentaAux)) === g)
          .reduce((a, r) => a + (Number(r.totalUsd) || 0), 0);
        otras.porGrupo[g] = exacto - filas.reduce((a, f) => a + (f.porGrupo[g] || 0), 0);
        const { valores, sinRepartir } = repartirEntero(catMes(canonFlota, ctasGrupo(g), cat), todas.map((f) => f.porGrupo[g] || 0));
        todas.forEach((f, i) => (f.porGrupo[g] = valores[i]));
        otras.porGrupo[g] += sinRepartir;
      }
      for (const f of todas) f.totalUsd = GRUPOS_EQUIPO_PLANTILLA.reduce((a, g) => a + (f.porGrupo[g] || 0), 0);
      const out = todas.filter((f) => f !== otras || GRUPOS_EQUIPO_PLANTILLA.some((g) => f.porGrupo[g]));
      const subtotal = {} as Record<GrupoEquipoPlantilla, number>;
      GRUPOS_EQUIPO_PLANTILLA.forEach((g) => (subtotal[g] = out.reduce((a, f) => a + (f.porGrupo[g] || 0), 0)));
      return { filas: out, subtotal, total: out.reduce((a, f) => a + f.totalUsd, 0) };
    };
    const fm = ajustarF('Materiales Directos', lamina7.filasMateriales);
    const fs = ajustarF('Servicios Directos', lamina7.filasServicios);
    const fd = ajustarF('Mano de Obra Directa', lamina7.filasMod);
    lamina7.filasMateriales = fm.filas;
    lamina7.subtotalMateriales = fm.subtotal;
    lamina7.totalMateriales = fm.total;
    lamina7.filasServicios = fs.filas;
    lamina7.subtotalServicios = fs.subtotal;
    lamina7.totalServicios = fs.total;
    lamina7.filasMod = fd.filas;
    lamina7.subtotalMod = fd.subtotal;
    lamina7.totalMod = fd.total;
    GRUPOS_EQUIPO_PLANTILLA.forEach((g) => (lamina7.totalDirectosPorGrupo[g] = fm.subtotal[g] + fs.subtotal[g] + fd.subtotal[g]));
    lamina7.totalCostosDirectos = fm.total + fs.total + fd.total;
    const tcd = lamina7.totalCostosDirectos;
    lamina7.distribucionTorta = [
      { label: 'Materiales Directos', montoUsd: fm.total, porcentaje: tcd > 0 ? (fm.total / tcd) * 100 : 0 },
      { label: 'Servicios Directos', montoUsd: fs.total, porcentaje: tcd > 0 ? (fs.total / tcd) * 100 : 0 },
      { label: 'Mano de Obra Directa', montoUsd: fd.total, porcentaje: tcd > 0 ? (fd.total / tcd) * 100 : 0 },
    ];
  }

  // ==================== COMENTARIOS DEFAULT VERIFICABLES ====================
  const mayorVarCapex = proyectosPorVariacion[0];
  const notaLamina3Default = mayorVarCapex
    ? `${mayorVarCapex.nombreCorto} (${mayorVarCapex.cuentaAux}): $ ${fmtVE(
        mayorVarCapex.montoMes
      )} (${
        mayorVarCapex.variacionPct !== null
          ? `${mayorVarCapex.variacionPct >= 0 ? '▲' : '▼'} ${fmtVE(
              Math.abs(mayorVarCapex.variacionPct),
              1
            )} % vs ${mesAntInfo?.nombre || 'mes anterior'}`
          : 'sin base anterior'
      }).`
    : INFORMACION_NO_DISPONIBLE;

  const comentariosDefault: ComentarioLamimaMap = {
    'lamina-3-capex-nota': notaLamina3Default,
    'lamina-5-detalle-voces': detalleVocesCapexDefault,
    'lamina-7-detalle-voces': detalleVocesFlotaDefault,
    'lamina-10-gruas-variacion': textoSubieronBajaronDefault,
  };
  for (const t of tarjetasCapex) {
    comentariosDefault[t.claveComentario] = t.vocesDefault;
  }

  return {
    anio,
    tipoPeriodo,
    mesCorte,
    mesDesde,
    mesHasta,
    mesNombre: mesInfo.nombre,
    mesAnteriorNombre: mesAntInfo ? mesAntInfo.nombre : null,
    etiquetaPeriodo,
    estadoCierre,
    etiquetaEstado,
    esPreliminar,
    sinDatos,
    fechaCorteTexto,
    requiereSesionSupabase,
    mesesColumnas,
    lamina2,
    lamina3,
    lamina4,
    lamina5,
    lamina6,
    lamina7,
    lamina8: modFlota,
    lamina9,
    lamina10,
    comentariosDefault,
    comentariosGuardados,
  };
}
