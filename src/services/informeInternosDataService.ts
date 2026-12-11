/**
 * Servicio de Datos para Informe PPT de Proyectos Internos (Etapa 11F · D33 / D34)
 *
 * Fuente única oficial (idéntica a pantallas y Explorador de Detalle):
 * - Totales, series, cuentas y variaciones: `costosCentralService.ts` (`getCostos`, `getDetalleExplorador`, `cargarReclasifNic16Anio`)
 * - Mano de Obra Directa y HH (Master ene–jun / ECO jul+): `internosModFlotaService.ts` (`getModFlotaOficial`)
 * - Fecha de corte y comentarios por lámina: Supabase (`costos_cierres_mes`, `sigma_informes_comentarios` con `tipo_informe = 'internos'`)
 *
 * Reglas (D7, D13, D15, D24, D33, D34):
 * - Cero datos ficticios o cifras escritas en código (D17).
 * - D24/D33: CAPEX incluye propios + reclasificados NIC 16 (oct+); Flota muestra neto (bruto − NIC 16);
 *   Total OPEX = Flota neto + Infraestructura; Administración va en Lámina 11 aparte (sin "OPEX").
 * - Si un dato no existe, se devuelve null / vacío para mostrar "Pendiente de carga" o "Información no disponible".
 */

import { supabase } from '../lib/supabaseClient';
import {
  DEFAULT_FILTROS_GLOBALES,
  EstadoCierreMes,
  MESES_SIGMA,
  NOMBRES_CORTOS_CUENTAS,
  acortarNombreProyecto,
  getEstadoCierreMes,
} from '../context/FiltrosGlobalesContext';
import {
  CategoriaOficial,
  ExploradorRegistroFuente,
  ParametrosCostos,
  ReclasifNic16Item,
  ResultadoCostosCentral,
  cargarReclasifNic16Anio,
  getCostos,
  getDetalleExplorador,
} from './costosCentralService';
import {
  ModFlotaResultado,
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
  ComentarioLamimaMap,
  TipoInformePeriodo,
} from './informeExternosDataService';
import {
  INFORMACION_NO_DISPONIBLE,
  PENDIENTE_DE_CARGA,
  formatLocaleVE,
} from '../utils/formato';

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

export interface FilaCuentaAdmon {
  cuentaAux: string;
  nombre: string;
  nombreCorto: string;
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

  lamina4: {
    barras: FilaCapexProyecto[];
    tarjetas: TarjetaVariacionCapex[];
  };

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

  lamina8: ModFlotaResultado;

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

  lamina11: {
    totalMesUsd: number;
    totalMesAntUsd: number | null;
    variacionPct: number | null;
    acumuladoAnioUsd: number;
    materialesMesUsd: number;
    serviciosMesUsd: number;
    cuentaMayorGasto: FilaCuentaAdmon | null;
    cuentaMayorVariacion: FilaCuentaAdmon | null;
    serieEvolutivo: Array<{
      mes: number;
      mesCorto: string;
      montoUsd: number;
      materialesUsd: number;
      serviciosUsd: number;
    }>;
    cuentas: FilaCuentaAdmon[];
    totalPorMes: Record<number, number>;
    totalAnio: number;
  };

  comentariosDefault: ComentarioLamimaMap;
  comentariosGuardados: ComentarioLamimaMap;
}

function getMesInfo(mesNum: number) {
  return MESES_SIGMA.find((m) => m.num === mesNum) || MESES_SIGMA[0];
}

function nombreCortoCuenta(cuentaAux: string, nombreLargo?: string): string {
  const corto = NOMBRES_CORTOS_CUENTAS[cuentaAux];
  if (corto) return corto;
  return acortarNombreProyecto(nombreLargo || cuentaAux);
}

function fmtVE(v: number, dec = 0): string {
  return formatLocaleVE(v, {
    minimumFractionDigits: dec,
    maximumFractionDigits: dec,
  });
}

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

async function cargarComentariosInternos(anio: number, mes: number): Promise<ComentarioLamimaMap> {
  const mapa: ComentarioLamimaMap = {};
  try {
    const raw = localStorage.getItem(STORAGE_KEY_COMENTARIOS);
    if (raw) {
      const parsed = JSON.parse(raw) as Record<string, string>;
      const prefix = `internos:${anio}:${mes}:`;
      for (const [k, v] of Object.entries(parsed)) {
        if (k.startsWith(prefix)) {
          mapa[k.slice(prefix.length)] = v;
        }
      }
    }
  } catch {
    // ignorar error de localStorage
  }

  if (!supabase) return mapa;
  try {
    const { data, error } = await supabase
      .from('sigma_informes_comentarios')
      .select('clave,texto')
      .eq('anio', anio)
      .eq('mes', mes)
      .eq('tipo_informe', 'internos');
    if (!error && data) {
      for (const r of data as Array<{ clave: string; texto: string }>) {
        if (r.clave) mapa[r.clave] = r.texto;
      }
    }
  } catch {
    // tabla opcional hasta aplicar migración
  }
  return mapa;
}

async function obtenerFechaCorteTexto(anio: number, mesCorte: number): Promise<string> {
  const info = getMesInfo(mesCorte);
  const ultimoDia = new Date(Date.UTC(anio, mesCorte, 0)).getUTCDate();
  const fallback = `${String(ultimoDia).padStart(2, '0')} de ${info.nombre.toLowerCase()} de ${anio}`;

  if (!supabase) return fallback;
  try {
    const { data, error } = await supabase
      .from('sigma_cierres_mes')
      .select('fecha_corte,fecha_cierre')
      .eq('anio', anio)
      .eq('mes', mesCorte)
      .maybeSingle();
    if (!error && data) {
      const raw = (data as any).fecha_corte || (data as any).fecha_cierre;
      if (raw && /^\d{4}-\d{2}-\d{2}/.test(String(raw))) {
        const [y, m, d] = String(raw).slice(0, 10).split('-').map(Number);
        const mInfo = getMesInfo(m);
        return `${String(d).padStart(2, '0')} de ${mInfo.nombre.toLowerCase()} de ${y}`;
      }
    }
  } catch {
    // fallback estándar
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

function topVocesTexto(
  registros: ExploradorRegistroFuente[],
  maxVoces = 3
): string {
  const map = new Map<string, number>();
  for (const r of registros) {
    const v = (r.vozGasto || r.categoria || 'Otros').trim();
    map.set(v, (map.get(v) || 0) + r.totalUsd);
  }
  const top = Array.from(map.entries())
    .sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))
    .slice(0, maxVoces);
  if (top.length === 0) return 'sin registros de detalle';
  return top.map(([v, usd]) => `${v} ($ ${fmtVE(usd)})`).join(', ');
}

function construirMatrizVocesCapex(
  regs: ExploradorRegistroFuente[],
  proyectosOrdenados: FilaCapexProyecto[]
) {
  const topProjs = proyectosOrdenados.slice(0, 6).map((p) => ({
    cuentaAux: p.cuentaAux,
    nombreCorto: p.nombreCorto,
  }));
  const topSet = new Set(topProjs.map((p) => p.cuentaAux));

  const buildCat = (cat: 'Materiales Directos' | 'Servicios Directos') => {
    const filtrados = regs.filter((r) => r.categoria === cat);
    const vozMap = new Map<
      string,
      {
        porProyecto: Record<string, number>;
        otrosUsd: number;
        totalUsd: number;
        items: Map<string, { descripcion: string; cuentaAux: string; nombreCorto: string; totalUsd: number }>;
      }
    >();

    for (const r of filtrados) {
      const voz = (r.vozGasto || cat).trim();
      let entry = vozMap.get(voz);
      if (!entry) {
        entry = { porProyecto: {}, otrosUsd: 0, totalUsd: 0, items: new Map() };
        vozMap.set(voz, entry);
      }
      if (topSet.has(r.cuentaAux)) {
        entry.porProyecto[r.cuentaAux] = (entry.porProyecto[r.cuentaAux] || 0) + r.totalUsd;
      } else {
        entry.otrosUsd += r.totalUsd;
      }
      entry.totalUsd += r.totalUsd;

      const ik = `${r.cuentaAux}|${r.descripcion}`;
      const it = entry.items.get(ik) || {
        descripcion: r.descripcion,
        cuentaAux: r.cuentaAux,
        nombreCorto: nombreCortoCuenta(r.cuentaAux, r.proyectoNombre),
        totalUsd: 0,
      };
      it.totalUsd += r.totalUsd;
      entry.items.set(ik, it);
    }

    const filas: MatrizVozProyectoRow[] = Array.from(vozMap.entries())
      .map(([vozGasto, v]) => ({
        categoria: cat,
        vozGasto,
        porProyecto: v.porProyecto,
        otrosUsd: round2(v.otrosUsd),
        totalUsd: round2(v.totalUsd),
        itemsDetalle: Array.from(v.items.values())
          .sort((a, b) => b.totalUsd - a.totalUsd)
          .slice(0, 4),
      }))
      .sort((a, b) => b.totalUsd - a.totalUsd);

    const subtotalPorProyecto: Record<string, number> = {};
    for (const p of topProjs) {
      subtotalPorProyecto[p.cuentaAux] = round2(
        filas.reduce((s, f) => s + (f.porProyecto[p.cuentaAux] || 0), 0)
      );
    }
    const subtotalOtros = round2(filas.reduce((s, f) => s + f.otrosUsd, 0));
    const subtotalTotal = round2(filas.reduce((s, f) => s + f.totalUsd, 0));

    return { filas, subtotalPorProyecto, subtotalOtros, subtotalTotal };
  };

  const mat = buildCat('Materiales Directos');
  const serv = buildCat('Servicios Directos');

  const totalGeneralPorProyecto: Record<string, number> = {};
  for (const p of topProjs) {
    totalGeneralPorProyecto[p.cuentaAux] = round2(
      (mat.subtotalPorProyecto[p.cuentaAux] || 0) +
        (serv.subtotalPorProyecto[p.cuentaAux] || 0)
    );
  }
  const totalGeneralOtros = round2(mat.subtotalOtros + serv.subtotalOtros);
  const totalGeneral = round2(mat.subtotalTotal + serv.subtotalTotal);

  const topVocesBarras = [...mat.filas, ...serv.filas]
    .sort((a, b) => b.totalUsd - a.totalUsd)
    .slice(0, 6)
    .map((f) => ({ vozGasto: f.vozGasto, totalUsd: f.totalUsd }));

  return {
    proyectosColumnas: topProjs,
    filasMateriales: mat.filas,
    subtotalMaterialesPorProyecto: mat.subtotalPorProyecto,
    subtotalMaterialesOtros: mat.subtotalOtros,
    subtotalMaterialesTotal: mat.subtotalTotal,
    filasServicios: serv.filas,
    subtotalServiciosPorProyecto: serv.subtotalPorProyecto,
    subtotalServiciosOtros: serv.subtotalOtros,
    subtotalServiciosTotal: serv.subtotalTotal,
    totalGeneralPorProyecto,
    totalGeneralOtros,
    totalGeneral,
    topVocesBarras,
  };
}

function construirMatrizVocesFlota(regs: ExploradorRegistroFuente[]) {
  const emptyGrupos = (): Record<GrupoEquipoPlantilla, number> => ({
    Grúas: 0,
    'Equipos especiales': 0,
    Camiones: 0,
    'Vehículos livianos': 0,
    Autobuses: 0,
    'Otros equipos': 0,
  });

  const buildCat = (
    cat: 'Materiales Directos' | 'Servicios Directos' | 'Mano de Obra Directa'
  ) => {
    const filtrados = regs.filter((r) => r.categoria === cat);
    const vozMap = new Map<
      string,
      {
        porGrupo: Record<GrupoEquipoPlantilla, number>;
        totalUsd: number;
        items: Map<string, { descripcion: string; cuentaAux: string; nombreCorto: string; totalUsd: number }>;
      }
    >();

    for (const r of filtrados) {
      const voz = (r.vozGasto || cat).trim();
      const grupo = clasificarTipoEquipoPlantilla(
        r.tipoEquipo,
        r.proyectoNombre,
        r.cuentaAux
      );
      let entry = vozMap.get(voz);
      if (!entry) {
        entry = { porGrupo: emptyGrupos(), totalUsd: 0, items: new Map() };
        vozMap.set(voz, entry);
      }
      entry.porGrupo[grupo] += r.totalUsd;
      entry.totalUsd += r.totalUsd;

      const ik = `${r.cuentaAux}|${r.descripcion}`;
      const it = entry.items.get(ik) || {
        descripcion: r.descripcion,
        cuentaAux: r.cuentaAux,
        nombreCorto: nombreCortoCuenta(r.cuentaAux, r.proyectoNombre),
        totalUsd: 0,
      };
      it.totalUsd += r.totalUsd;
      entry.items.set(ik, it);
    }

    const filas: MatrizVozGrupoFlotaRow[] = Array.from(vozMap.entries())
      .map(([vozGasto, v]) => ({
        categoria: cat,
        vozGasto,
        porGrupo: v.porGrupo,
        totalUsd: round2(v.totalUsd),
        itemsDetalle: Array.from(v.items.values())
          .sort((a, b) => b.totalUsd - a.totalUsd)
          .slice(0, 4),
      }))
      .sort((a, b) => b.totalUsd - a.totalUsd);

    const subtotal = emptyGrupos();
    for (const g of GRUPOS_EQUIPO_PLANTILLA) {
      subtotal[g] = round2(filas.reduce((s, f) => s + (f.porGrupo[g] || 0), 0));
    }
    const total = round2(filas.reduce((s, f) => s + f.totalUsd, 0));

    return { filas, subtotal, total };
  };

  const mat = buildCat('Materiales Directos');
  const serv = buildCat('Servicios Directos');
  const mod = buildCat('Mano de Obra Directa');

  const totalDirectosPorGrupo = emptyGrupos();
  for (const g of GRUPOS_EQUIPO_PLANTILLA) {
    totalDirectosPorGrupo[g] = round2(
      mat.subtotal[g] + serv.subtotal[g] + mod.subtotal[g]
    );
  }
  const totalCostosDirectos = round2(mat.total + serv.total + mod.total);

  const distribucionTorta = GRUPOS_EQUIPO_PLANTILLA.map((g) => ({
    label: g,
    montoUsd: totalDirectosPorGrupo[g],
    porcentaje:
      totalCostosDirectos > 0
        ? (totalDirectosPorGrupo[g] / totalCostosDirectos) * 100
        : 0,
  })).filter((d) => Math.abs(d.montoUsd) > 0.01);

  return {
    grupos: GRUPOS_EQUIPO_PLANTILLA,
    filasMateriales: mat.filas,
    subtotalMateriales: mat.subtotal,
    totalMateriales: mat.total,
    filasServicios: serv.filas,
    subtotalServicios: serv.subtotal,
    totalServicios: serv.total,
    filasMod: mod.filas,
    subtotalMod: mod.subtotal,
    totalMod: mod.total,
    totalDirectosPorGrupo,
    totalCostosDirectos,
    distribucionTorta,
  };
}

export async function buildInformeInternosData(
  params: InformeInternosParams
): Promise<InformeInternosDataModel> {
  const anio = params.anio || DEFAULT_FILTROS_GLOBALES.anio;
  const tipoPeriodo = params.tipoPeriodo || 'mes';
  const incluirAjustes = params.incluirNormalizaciones ?? true;
  const mesCorte =
    tipoPeriodo === 'personalizado'
      ? Math.max(params.mesDesde, params.mesHasta)
      : params.mes;
  const mesDesde =
    tipoPeriodo === 'personalizado'
      ? Math.min(params.mesDesde, params.mesHasta)
      : 1;
  const mesHasta = mesCorte;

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
      : tipoPeriodo === 'acumulado'
      ? mesesColumnas
      : Array.from(
          { length: Math.max(1, mesHasta - mesDesde + 1) },
          (_, i) => mesDesde + i
        );

  const mkParams = (
    clasificacion: ParametrosCostos['clasificacion'],
    overrideAnio = anio,
    overrideTipo = tipoPeriodo
  ): ParametrosCostos => ({
    anio: overrideAnio,
    tipoPeriodo: overrideTipo,
    mes: overrideAnio === anio ? mesCorte : 12,
    mesDesde: overrideAnio === anio ? mesDesde : 1,
    mesHasta: overrideAnio === anio ? mesHasta : 12,
    clasificacion,
    proyectos: [],
    incluirNormalizaciones: incluirAjustes,
  });

  const [
    capexPer,
    flotaPer,
    infraPer,
    admonPer,
    capexAnio,
    flotaAnio,
    infraAnio,
    admonAnio,
    capex2025,
    flota2025,
    infra2025,
    regsCapex,
    regsFlota,
    modFlota,
    reclasifMap,
    fechaCorteTexto,
    comentariosGuardados,
  ] = await Promise.all([
    getCostos(mkParams('internos-capex')),
    getCostos(mkParams('opex-flota')),
    getCostos(mkParams('opex-infra')),
    getCostos(mkParams('admon')),
    getCostos({ ...mkParams('internos-capex'), tipoPeriodo: 'personalizado', mesDesde: 1, mesHasta: mesCorte }),
    getCostos({ ...mkParams('opex-flota'), tipoPeriodo: 'personalizado', mesDesde: 1, mesHasta: mesCorte }),
    getCostos({ ...mkParams('opex-infra'), tipoPeriodo: 'personalizado', mesDesde: 1, mesHasta: mesCorte }),
    getCostos({ ...mkParams('admon'), tipoPeriodo: 'personalizado', mesDesde: 1, mesHasta: mesCorte }),
    getCostos(mkParams('internos-capex', 2025, 'acumulado')),
    getCostos(mkParams('opex-flota', 2025, 'acumulado')),
    getCostos(mkParams('opex-infra', 2025, 'acumulado')),
    explorarRegistrosInternos(mkParams('internos-capex'), ['Materiales Directos', 'Servicios Directos'], incluirAjustes),
    explorarRegistrosInternos(mkParams('opex-flota'), ['Materiales Directos', 'Servicios Directos', 'Mano de Obra Directa'], incluirAjustes),
    getModFlotaOficial(anio, mesesConsultados),
    cargarReclasifNic16Anio(anio),
    obtenerFechaCorteTexto(anio, mesCorte),
    cargarComentariosInternos(anio, mesCorte),
  ]);

  const requiereSesionSupabase = Boolean(
    capexPer.requiereSesionSupabase ||
      flotaPer.requiereSesionSupabase ||
      infraPer.requiereSesionSupabase ||
      admonPer.requiereSesionSupabase
  );

  const estadoCierre = capexPer.estadoCierre;
  const etiquetaEstado = capexPer.etiquetaEstado;
  const esPreliminar = estadoCierre !== 'cerrado';

  const valPeriodo = (r: ResultadoCostosCentral) =>
    incluirAjustes ? r.totalGeneralUsd : r.totalMesUsd;

  // ==================== LÁMINA 2: RESUMEN EJECUTIVO ====================
  const capexMes = valPeriodo(capexPer);
  const capexAnt = capexPer.totalAnteriorUsd;
  const flotaMes = valPeriodo(flotaPer);
  const flotaAnt = flotaPer.totalAnteriorUsd;
  const infraMes = valPeriodo(infraPer);
  const infraAnt = infraPer.totalAnteriorUsd;

  const totalOpex = round2(flotaMes + infraMes);
  const opexAnt =
    flotaAnt !== null || infraAnt !== null
      ? round2((flotaAnt || 0) + (infraAnt || 0))
      : null;

  const totalMes = round2(capexMes + totalOpex);
  const totalMesAnt =
    capexAnt !== null || opexAnt !== null
      ? round2((capexAnt || 0) + (opexAnt || 0))
      : null;

  const sinDatos =
    Math.abs(totalMes) < 0.01 &&
    Math.abs(valPeriodo(admonPer)) < 0.01 &&
    anio === 2026 &&
    mesCorte >= 11;

  const capexPorMes: Record<number, number> = {};
  const flotaPorMes: Record<number, number> = {};
  const infraPorMes: Record<number, number> = {};
  const totalPorMesResumen: Record<number, number> = {};

  const serieEvolutivoL2 = mesesColumnas.map((m) => {
    const cS = capexAnio.serieMensual.find((s) => s.mes === m);
    const fS = flotaAnio.serieMensual.find((s) => s.mes === m);
    const iS = infraAnio.serieMensual.find((s) => s.mes === m);
    const c = incluirAjustes ? cS?.totalConAjusteUsd || 0 : cS?.totalMesUsd || 0;
    const f = incluirAjustes ? fS?.totalConAjusteUsd || 0 : fS?.totalMesUsd || 0;
    const i = incluirAjustes ? iS?.totalConAjusteUsd || 0 : iS?.totalMesUsd || 0;
    capexPorMes[m] = round2(c);
    flotaPorMes[m] = round2(f);
    infraPorMes[m] = round2(i);
    totalPorMesResumen[m] = round2(c + f + i);
    return {
      mes: m,
      mesCorto: getMesInfo(m).corto.toLowerCase(),
      capex: round2(c),
      flota: round2(f),
      infra: round2(i),
    };
  });

  const sumRec = (r: Record<number, number>) =>
    round2(mesesColumnas.reduce((s, m) => s + (r[m] || 0), 0));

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
    serieEvolutivo: serieEvolutivoL2,
    distribucionTorta: [
      {
        label: 'Proyectos Internos (CAPEX)',
        montoUsd: capexMes,
        porcentaje: totalMes > 0 ? (capexMes / totalMes) * 100 : 0,
      },
      {
        label: 'Mantto. Flota neto (OPEX)',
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
      { id: 'capex' as const, label: 'Proyectos Internos (CAPEX)', porMes: capexPorMes, acumuladoUsd: sumRec(capexPorMes) },
      { id: 'flota' as const, label: 'Mantto. Flota neto (OPEX)', porMes: flotaPorMes, acumuladoUsd: sumRec(flotaPorMes) },
      { id: 'infra' as const, label: 'Mantto. Infraestructura (OPEX)', porMes: infraPorMes, acumuladoUsd: sumRec(infraPorMes) },
      { id: 'total' as const, label: 'Subtotal CAPEX + OPEX', porMes: totalPorMesResumen, acumuladoUsd: sumRec(totalPorMesResumen) },
    ],
  };

  // ==================== LÁMINA 3 y 4: CAPEX ====================
  const mapCapexPer = new Map(capexPer.porProyecto.map((p) => [p.cuentaAux, p]));
  const mapCapex25 = new Map(capex2025.porProyecto.map((p) => [p.cuentaAux, p]));
  const proyectosCapex: FilaCapexProyecto[] = capexAnio.porProyecto
    .map((pAnio) => {
      const pPer = mapCapexPer.get(pAnio.cuentaAux);
      const p25 = mapCapex25.get(pAnio.cuentaAux);
      const montoMes = pPer ? (incluirAjustes ? pPer.totalConAjusteUsd : pPer.totalMesUsd) : 0;
      const montoMesAnt = mesCorte > 1 ? round2(pAnio.porMes[mesCorte - 1] || 0) : null;
      const diff = montoMesAnt !== null ? round2(montoMes - montoMesAnt) : 0;
      return {
        cuentaAux: pAnio.cuentaAux,
        nombre: pAnio.nombre,
        nombreCorto: nombreCortoCuenta(pAnio.cuentaAux, pAnio.nombre),
        monto2025: p25?.totalMesUsd || 0,
        ajuste2025: p25?.ajusteUsd || 0,
        porMes: pAnio.porMes,
        totalAnioSinAjuste: pAnio.totalMesUsd,
        totalAnioConAjuste: pAnio.totalConAjusteUsd,
        montoMes: round2(montoMes),
        montoMesAnt,
        diferenciaUsd: diff,
        variacionPct: calcVariacionPct(montoMes, montoMesAnt),
      };
    })
    .sort((a, b) => b.totalAnioConAjuste - a.totalAnioConAjuste);

  const proyectosPorVarCapex = [...proyectosCapex].sort(
    (a, b) => Math.abs(b.diferenciaUsd) - Math.abs(a.diferenciaUsd)
  );

  const tarjetasCapex: TarjetaVariacionCapex[] = proyectosPorVarCapex
    .slice(0, 4)
    .map((p, idx) => {
      const regsProj = regsCapex.filter((r) => r.cuentaAux === p.cuentaAux);
      const vocesTxt = topVocesTexto(regsProj, 2);
      const dirTxt =
        p.montoMesAnt !== null
          ? `${p.diferenciaUsd >= 0 ? 'Incremento' : 'Reducción'} de $ ${fmtVE(Math.abs(p.diferenciaUsd))} (${
              p.variacionPct !== null
                ? `${p.variacionPct >= 0 ? '+' : '−'}${fmtVE(Math.abs(p.variacionPct), 1)} %`
                : 'sin base previa'
            }) vs. ${mesAntInfo?.nombre.toLowerCase() || 'mes anterior'}`
          : `Monto del período $ ${fmtVE(p.montoMes)}`;
      const recMes = reclasifMap.get(mesCorte)?.get(p.cuentaAux.trim().toUpperCase());
      const notaNic = recMes ? ' (reclasificado desde Flota por NIC 16)' : '';
      return {
        cuentaAux: p.cuentaAux,
        nombreCorto: p.nombreCorto,
        montoMesUsd: p.montoMes,
        variacionPct: p.variacionPct,
        claveComentario: `lamina-4-capex-card-${idx + 1}-${p.cuentaAux}`,
        vocesDefault: `${dirTxt}${notaNic}. Principales imputaciones: ${vocesTxt}.`,
      };
    });

  const lamina3 = {
    totalMesUsd: capexMes,
    totalMesAntUsd: capexAnt,
    variacionPct: calcVariacionPct(capexMes, capexAnt),
    acumuladoSinAjusteUsd: capexAnio.totalMesUsd,
    mayorProyecto: [...proyectosCapex].sort((a, b) => b.montoMes - a.montoMes)[0] || null,
    serieEvolutivo: serieEvolutivoL2.map((s) => ({
      mes: s.mes,
      mesCorto: s.mesCorto,
      montoUsd: s.capex,
    })),
    proyectos: proyectosCapex,
    total2025: capex2025.totalMesUsd,
    totalAjuste2025: capex2025.ajusteUsd,
    totalPorMes: capexPorMes,
    totalAnioConAjuste: incluirAjustes ? capexAnio.totalConAjusteUsd : capexAnio.totalMesUsd,
  };

  const lamina4 = {
    barras: proyectosPorVarCapex.slice(0, 8),
    tarjetas: tarjetasCapex,
  };

  // ==================== LÁMINA 5: VOCES CAPEX ====================
  const matrizCapex = construirMatrizVocesCapex(regsCapex, proyectosCapex);
  const top3VocesCapex = matrizCapex.topVocesBarras
    .slice(0, 3)
    .map((v) => `${v.vozGasto} ($ ${fmtVE(v.totalUsd)})`)
    .join(', ');
  const detalleVocesCapexDefault =
    matrizCapex.totalGeneral > 0
      ? `Materiales Directos representa $ ${fmtVE(matrizCapex.subtotalMaterialesTotal)} (${fmtVE(
          (matrizCapex.subtotalMaterialesTotal / matrizCapex.totalGeneral) * 100,
          1
        )} %) y Servicios Directos $ ${fmtVE(matrizCapex.subtotalServiciosTotal)} (${fmtVE(
          (matrizCapex.subtotalServiciosTotal / matrizCapex.totalGeneral) * 100,
          1
        )} %). Principales voces: ${top3VocesCapex || INFORMACION_NO_DISPONIBLE}.`
      : INFORMACION_NO_DISPONIBLE;

  const lamina5 = {
    ...matrizCapex,
    detalleVocesDefault: detalleVocesCapexDefault,
  };

  // ==================== LÁMINA 6 y 10: FLOTA Y GRÚAS ====================
  const mapFlotaPer = new Map(flotaPer.porProyecto.map((p) => [p.cuentaAux, p]));
  const mapFlota25 = new Map(flota2025.porProyecto.map((p) => [p.cuentaAux, p]));
  const equiposFlota: FilaEquipoFlota[] = flotaAnio.porProyecto
    .map((pAnio) => {
      const pPer = mapFlotaPer.get(pAnio.cuentaAux);
      const p25 = mapFlota25.get(pAnio.cuentaAux);
      const montoMes = pPer ? (incluirAjustes ? pPer.totalConAjusteUsd : pPer.totalMesUsd) : 0;
      const montoMesAnt = mesCorte > 1 ? round2(pAnio.porMes[mesCorte - 1] || 0) : null;
      const diff = montoMesAnt !== null ? round2(montoMes - montoMesAnt) : 0;
      const grupo = clasificarTipoEquipoPlantilla(null, pAnio.nombre, pAnio.cuentaAux);
      return {
        cuentaAux: pAnio.cuentaAux,
        nombre: pAnio.nombre,
        nombreCorto: nombreCortoCuenta(pAnio.cuentaAux, pAnio.nombre),
        grupo,
        esGrua: esCuentaGrua(pAnio.cuentaAux, pAnio.nombre),
        ajuste2025: p25?.ajusteUsd || 0,
        porMes: pAnio.porMes,
        totalAnio: incluirAjustes ? pAnio.totalConAjusteUsd : pAnio.totalMesUsd,
        montoMes: round2(montoMes),
        montoMesAnt,
        diferenciaUsd: diff,
        variacionPct: calcVariacionPct(montoMes, montoMesAnt),
        miniSerie: mesesColumnas.map((m) => round2(pAnio.porMes[m] || 0)),
      };
    })
    .sort((a, b) => b.montoMes - a.montoMes || b.totalAnio - a.totalAnio);

  const porGrupoFlota: FilaGrupoFlota[] = GRUPOS_EQUIPO_PLANTILLA.map((g) => {
    const eqs = equiposFlota.filter((e) => e.grupo === g);
    const porMes: Record<number, number> = {};
    for (const m of mesesColumnas) {
      porMes[m] = round2(eqs.reduce((s, e) => s + (e.porMes[m] || 0), 0));
    }
    return {
      grupo: g,
      ajuste2025: round2(eqs.reduce((s, e) => s + e.ajuste2025, 0)),
      porMes,
      totalAnio: round2(eqs.reduce((s, e) => s + e.totalAnio, 0)),
      montoMes: round2(eqs.reduce((s, e) => s + e.montoMes, 0)),
    };
  });

  const gruasList = equiposFlota.filter((e) => e.esGrua);
  const otrosList = equiposFlota.filter((e) => !e.esGrua);

  const lamina6 = {
    totalMesUsd: flotaMes,
    totalMesAntUsd: flotaAnt,
    variacionPct: calcVariacionPct(flotaMes, flotaAnt),
    acumuladoAnioUsd: incluirAjustes ? flotaAnio.totalConAjusteUsd : flotaAnio.totalMesUsd,
    equipoMayorVar: [...equiposFlota].sort((a, b) => Math.abs(b.diferenciaUsd) - Math.abs(a.diferenciaUsd))[0] || null,
    serieEvolutivoTotal: serieEvolutivoL2.map((s) => ({
      mes: s.mes,
      mesCorto: s.mesCorto,
      montoUsd: s.flota,
    })),
    serieGruasVsOtros: mesesColumnas.map((m) => ({
      mes: m,
      mesCorto: getMesInfo(m).corto.toLowerCase(),
      gruasUsd: round2(gruasList.reduce((s, e) => s + (e.porMes[m] || 0), 0)),
      otrosUsd: round2(otrosList.reduce((s, e) => s + (e.porMes[m] || 0), 0)),
    })),
    porGrupo: porGrupoFlota,
    totalAjuste2025: flota2025.ajusteUsd,
    totalPorMes: flotaPorMes,
    totalAnio: incluirAjustes ? flotaAnio.totalConAjusteUsd : flotaAnio.totalMesUsd,
    top10Equipos: equiposFlota.slice(0, 10),
  };

  // ==================== LÁMINA 7: VOCES FLOTA ====================
  const matrizFlota = construirMatrizVocesFlota(regsFlota);
  const reclasifMesUsd = flotaPer.reclasificacionNic16Usd || 0;
  const reclasifCount = reclasifMap.get(mesCorte)?.size || 0;
  const topFlotaGrupo = [...matrizFlota.distribucionTorta].sort((a, b) => b.montoUsd - a.montoUsd)[0];
  const detalleVocesFlotaDefault =
    matrizFlota.totalCostosDirectos > 0
      ? `Flota neta suma $ ${fmtVE(matrizFlota.totalCostosDirectos)} (Materiales $ ${fmtVE(
          matrizFlota.totalMateriales
        )}, Servicios $ ${fmtVE(matrizFlota.totalServicios)} y MOD ECO $ ${fmtVE(
          matrizFlota.totalMod
        )}). Mayor peso en ${topFlotaGrupo?.label || 'equipos'} (${fmtVE(
          topFlotaGrupo?.porcentaje || 0,
          1
        )} %).${
          reclasifMesUsd > 0
            ? ` Incluye deducción NIC 16 de $ ${fmtVE(reclasifMesUsd)} (${reclasifCount} equipo-meses trasladados a CAPEX).`
            : ''
        }`
      : INFORMACION_NO_DISPONIBLE;

  const lamina7 = {
    ...matrizFlota,
    detalleVocesDefault: detalleVocesFlotaDefault,
  };

  // ==================== LÁMINA 8: MOD FLOTA ====================
  const lamina8: ModFlotaResultado = modFlota.pendienteCarga
    ? { ...modFlota, nota: `${PENDIENTE_DE_CARGA}: ECO no registra HH ni nómina de Flota en el período.` }
    : modFlota;

  // ==================== LÁMINA 9: INFRAESTRUCTURA ====================
  const mapInfraPer = new Map(infraPer.porProyecto.map((p) => [p.cuentaAux, p]));
  const mapInfra25 = new Map(infra2025.porProyecto.map((p) => [p.cuentaAux, p]));
  const cuentasInfra: FilaCuentaInfra[] = infraAnio.porProyecto
    .map((pAnio) => {
      const pPer = mapInfraPer.get(pAnio.cuentaAux);
      const p25 = mapInfra25.get(pAnio.cuentaAux);
      const montoMes = pPer ? (incluirAjustes ? pPer.totalConAjusteUsd : pPer.totalMesUsd) : 0;
      const montoMesAnt = mesCorte > 1 ? round2(pAnio.porMes[mesCorte - 1] || 0) : null;
      const diff = montoMesAnt !== null ? round2(montoMes - montoMesAnt) : 0;
      return {
        cuentaAux: pAnio.cuentaAux,
        nombre: pAnio.nombre,
        nombreCorto: nombreCortoCuenta(pAnio.cuentaAux, pAnio.nombre),
        ajuste2025: p25?.ajusteUsd || 0,
        porMes: pAnio.porMes,
        totalAnio: incluirAjustes ? pAnio.totalConAjusteUsd : pAnio.totalMesUsd,
        montoMes: round2(montoMes),
        montoMesAnt,
        diferenciaUsd: diff,
        variacionPct: calcVariacionPct(montoMes, montoMesAnt),
      };
    })
    .sort((a, b) => b.montoMes - a.montoMes || b.totalAnio - a.totalAnio);

  const lamina9 = {
    totalMesUsd: infraMes,
    totalMesAntUsd: infraAnt,
    variacionPct: calcVariacionPct(infraMes, infraAnt),
    acumuladoAnioUsd: incluirAjustes ? infraAnio.totalConAjusteUsd : infraAnio.totalMesUsd,
    mayorIncremento: [...cuentasInfra].sort((a, b) => b.diferenciaUsd - a.diferenciaUsd)[0] || null,
    serieEvolutivo: serieEvolutivoL2.map((s) => ({
      mes: s.mes,
      mesCorto: s.mesCorto,
      montoUsd: s.infra,
    })),
    barrasVariacion: [...cuentasInfra].sort((a, b) => Math.abs(b.diferenciaUsd) - Math.abs(a.diferenciaUsd)).slice(0, 6),
    cuentas: cuentasInfra,
    totalAjuste2025: infra2025.ajusteUsd,
    totalPorMes: infraPorMes,
    totalAnio: incluirAjustes ? infraAnio.totalConAjusteUsd : infraAnio.totalMesUsd,
  };

  // ==================== LÁMINA 10: GRÚAS ====================
  const totalGruasMes = round2(gruasList.reduce((s, g) => s + g.montoMes, 0));
  const totalGruasAnt =
    mesCorte > 1
      ? round2(gruasList.reduce((s, g) => s + (g.montoMesAnt || 0), 0))
      : null;
  const gruasVar = [...gruasList].sort(
    (a, b) => Math.abs(b.diferenciaUsd) - Math.abs(a.diferenciaUsd)
  );
  const gruasSubieron = gruasList.filter((g) => g.diferenciaUsd > 0.01).sort((a, b) => b.diferenciaUsd - a.diferenciaUsd).slice(0, 3);
  const gruasBajaron = gruasList.filter((g) => g.diferenciaUsd < -0.01).sort((a, b) => a.diferenciaUsd - b.diferenciaUsd).slice(0, 3);
  const gruasRecNames = Array.from(reclasifMap.get(mesCorte)?.values() || [])
    .filter((item: ReclasifNic16Item) => esCuentaGrua(item.cuenta_aux, item.descripcion))
    .map((item) => item.cuenta_aux);

  const textoSubieronBajaronDefault = [
    gruasSubieron.length > 0
      ? `Subieron: ${gruasSubieron.map((g) => `${g.cuentaAux} (+$ ${fmtVE(g.diferenciaUsd)})`).join(', ')}.`
      : null,
    gruasBajaron.length > 0
      ? `Bajaron: ${gruasBajaron.map((g) => `${g.cuentaAux} (−$ ${fmtVE(Math.abs(g.diferenciaUsd))})`).join(', ')}.`
      : null,
    gruasRecNames.length > 0
      ? `Reclasificadas a CAPEX por NIC 16: ${gruasRecNames.join(', ')}.`
      : null,
  ]
    .filter(Boolean)
    .join(' ') || INFORMACION_NO_DISPONIBLE;

  const lamina10 = {
    totalMesUsd: totalGruasMes,
    totalMesAntUsd: totalGruasAnt,
    variacionPct: calcVariacionPct(totalGruasMes, totalGruasAnt),
    acumuladoAnioUsd: round2(gruasList.reduce((s, g) => s + g.totalAnio, 0)),
    gruaMayorGasto: gruasList[0] || null,
    gruasActivas: gruasList.filter((g) => Math.abs(g.montoMes) > 0.01).length,
    serieEvolutivo: lamina6.serieGruasVsOtros.map((s) => ({
      mes: s.mes,
      mesCorto: s.mesCorto,
      montoUsd: s.gruasUsd,
    })),
    top5Gruas: gruasList.slice(0, 5).map((g) => ({
      label: `${g.cuentaAux} · ${g.nombreCorto}`,
      montoUsd: g.montoMes,
    })),
    detalleVariaciones: gruasVar,
    textoSubieronBajaronDefault,
  };

  // ==================== LÁMINA 11: GASTOS DE ADMINISTRACIÓN ====================
  const mapAdmonPer = new Map(admonPer.porProyecto.map((p) => [p.cuentaAux, p]));
  const cuentasAdmon: FilaCuentaAdmon[] = admonAnio.porProyecto
    .map((pAnio) => {
      const pPer = mapAdmonPer.get(pAnio.cuentaAux);
      const montoMes = pPer ? (incluirAjustes ? pPer.totalConAjusteUsd : pPer.totalMesUsd) : 0;
      const montoMesAnt = mesCorte > 1 ? round2(pAnio.porMes[mesCorte - 1] || 0) : null;
      const diff = montoMesAnt !== null ? round2(montoMes - montoMesAnt) : 0;
      return {
        cuentaAux: pAnio.cuentaAux,
        nombre: pAnio.nombre,
        nombreCorto: nombreCortoCuenta(pAnio.cuentaAux, pAnio.nombre),
        porMes: pAnio.porMes,
        totalAnio: incluirAjustes ? pAnio.totalConAjusteUsd : pAnio.totalMesUsd,
        montoMes: round2(montoMes),
        montoMesAnt,
        diferenciaUsd: diff,
        variacionPct: calcVariacionPct(montoMes, montoMesAnt),
      };
    })
    .sort((a, b) => b.montoMes - a.montoMes || b.totalAnio - a.totalAnio);

  const admonPorMes: Record<number, number> = {};
  const serieAdmon = mesesColumnas.map((m) => {
    const s = admonAnio.serieMensual.find((x) => x.mes === m);
    const montoUsd = incluirAjustes ? s?.totalConAjusteUsd || 0 : s?.totalMesUsd || 0;
    admonPorMes[m] = round2(montoUsd);
    return {
      mes: m,
      mesCorto: getMesInfo(m).corto.toLowerCase(),
      montoUsd: round2(montoUsd),
      materialesUsd: round2(s?.porCategoria['Materiales Directos'] || 0),
      serviciosUsd: round2(s?.porCategoria['Servicios Directos'] || 0),
    };
  });

  const admonMes = valPeriodo(admonPer);
  const admonAnt = admonPer.totalAnteriorUsd;
  const matAdmon = admonPer.porCategoria.find((c) => c.categoria === 'Materiales Directos')?.totalConAjusteUsd || 0;
  const servAdmon = admonPer.porCategoria.find((c) => c.categoria === 'Servicios Directos')?.totalConAjusteUsd || 0;

  const lamina11 = {
    totalMesUsd: admonMes,
    totalMesAntUsd: admonAnt,
    variacionPct: calcVariacionPct(admonMes, admonAnt),
    acumuladoAnioUsd: incluirAjustes ? admonAnio.totalConAjusteUsd : admonAnio.totalMesUsd,
    materialesMesUsd: round2(matAdmon),
    serviciosMesUsd: round2(servAdmon),
    cuentaMayorGasto: cuentasAdmon[0] || null,
    cuentaMayorVariacion: [...cuentasAdmon].sort((a, b) => Math.abs(b.diferenciaUsd) - Math.abs(a.diferenciaUsd))[0] || null,
    serieEvolutivo: serieAdmon,
    cuentas: cuentasAdmon,
    totalPorMes: admonPorMes,
    totalAnio: incluirAjustes ? admonAnio.totalConAjusteUsd : admonAnio.totalMesUsd,
  };

  // ==================== COMENTARIOS / ANÁLISIS DEFAULT ====================
  const mayorVarCapex = proyectosPorVarCapex[0];
  const capexRecUsd = capexPer.reclasificacionNic16Usd || 0;
  const notaLamina3Default = mayorVarCapex
    ? `CAPEX total del período: $ ${fmtVE(capexMes)}${
        capexRecUsd > 0 ? ` (incluye $ ${fmtVE(capexRecUsd)} por reclasificación NIC 16 de ${reclasifCount} equipo-meses desde Flota)` : ''
      }. Principal variación en ${mayorVarCapex.nombreCorto} (${mayorVarCapex.cuentaAux}): $ ${fmtVE(
        mayorVarCapex.montoMes
      )} (${
        mayorVarCapex.variacionPct !== null
          ? `${mayorVarCapex.variacionPct >= 0 ? '▲' : '▼'} ${fmtVE(Math.abs(mayorVarCapex.variacionPct), 1)} % vs. ${
              mesAntInfo?.nombre.toLowerCase() || 'mes anterior'
            }`
          : 'sin base anterior'
      }), explicada por ${topVocesTexto(regsCapex.filter((r) => r.cuentaAux === mayorVarCapex.cuentaAux), 2)}.`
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
    lamina8,
    lamina9,
    lamina10,
    lamina11,
    comentariosDefault,
    comentariosGuardados,
  };
}
