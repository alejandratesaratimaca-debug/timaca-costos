import {
  CATEGORIAS_OFICIALES,
  CategoriaOficial,
  ResumenMesSerie,
} from '../../services/costosCentralService';

export const GRUPOS_EQUIPO_PLANTILLA = [
  'Grúas',
  'Equipos especiales',
  'Camiones',
  'Vehículos livianos',
  'Autobuses',
  'Otros equipos',
] as const;

export type GrupoEquipoPlantilla = (typeof GRUPOS_EQUIPO_PLANTILLA)[number];

export function clasificarTipoEquipoPlantilla(
  rawTipo?: string | null,
  nombreCuenta?: string | null,
  cuentaAux?: string | null
): GrupoEquipoPlantilla {
  const txt = `${rawTipo || ''} ${nombreCuenta || ''} ${cuentaAux || ''}`.toLowerCase();

  if (
    txt.includes('grúa') ||
    txt.includes('grua') ||
    txt.includes('-gr') ||
    txt.includes('gantry') ||
    txt.includes('bandera')
  ) {
    return 'Grúas';
  }
  if (
    txt.includes('autobus') ||
    txt.includes('autobús') ||
    txt.includes('encava') ||
    txt.includes('yutong') ||
    txt.includes('-bs')
  ) {
    return 'Autobuses';
  }
  if (
    txt.includes('liviano') ||
    txt.includes('camioneta') ||
    txt.includes('pick up') ||
    txt.includes('pickup') ||
    txt.includes('hilux') ||
    txt.includes('silverado') ||
    txt.includes('toyota') ||
    txt.includes('-vl')
  ) {
    return 'Vehículos livianos';
  }
  if (
    txt.includes('camion') ||
    txt.includes('camión') ||
    txt.includes('chuto') ||
    txt.includes('furgon') ||
    txt.includes('furgón') ||
    txt.includes('plataforma') ||
    txt.includes('pickman') ||
    txt.includes('volteo') ||
    txt.includes('-ca') ||
    txt.includes('-ch')
  ) {
    return 'Camiones';
  }
  if (
    txt.includes('especial') ||
    txt.includes('manlift') ||
    txt.includes('telehandler') ||
    txt.includes('montacarga') ||
    txt.includes('retroexcavadora') ||
    txt.includes('payloader') ||
    txt.includes('minicargador') ||
    txt.includes('jumbo') ||
    txt.includes('compresor') ||
    txt.includes('soldar') ||
    txt.includes('generador') ||
    txt.includes('-ml') ||
    txt.includes('-th') ||
    txt.includes('-mc') ||
    txt.includes('-re') ||
    txt.includes('-pa') ||
    txt.includes('-ex') ||
    txt.includes('-co') ||
    txt.includes('-ms')
  ) {
    return 'Equipos especiales';
  }
  return 'Otros equipos';
}

export function esCuentaGrua(cuentaAux: string, nombre?: string | null): boolean {
  const txt = `${cuentaAux} ${nombre || ''}`.toLowerCase();
  return (
    txt.includes('-gr') ||
    txt.includes('grúa') ||
    txt.includes('grua')
  );
}

export function getCategoriaPrincipalSerie(
  serie?: ResumenMesSerie | null
): CategoriaOficial {
  if (!serie) return 'Materiales Directos';
  let best: CategoriaOficial = 'Materiales Directos';
  let bestVal = -Infinity;
  for (const cat of CATEGORIAS_OFICIALES) {
    const val = Math.abs(serie.porCategoria[cat] || 0);
    if (val > bestVal) {
      bestVal = val;
      best = cat;
    }
  }
  return best;
}

export function getCategoriaPrincipalMapa(
  porCat?: Record<CategoriaOficial, number>
): CategoriaOficial {
  if (!porCat) return 'Materiales Directos';
  let best: CategoriaOficial = 'Materiales Directos';
  let bestVal = -Infinity;
  for (const cat of CATEGORIAS_OFICIALES) {
    const val = Math.abs(porCat[cat] || 0);
    if (val > bestVal) {
      bestVal = val;
      best = cat;
    }
  }
  return best;
}

export function calcVariacionPct(
  actual: number,
  anterior: number | null | undefined
): number | null {
  if (anterior === null || anterior === undefined || Math.abs(anterior) < 0.01) {
    return null;
  }
  return ((actual - anterior) / Math.abs(anterior)) * 100;
}

export interface ResumenInternosD33 {
  capexInternosUsd: number;
  reclasificacionNic16Usd: number;
  capexTotalUsd: number;
  flotaBrutoUsd: number;
  flotaNetoUsd: number;
  infraestructuraUsd: number;
  totalOpexUsd: number;
  subtotalCapexOpexUsd: number;
  admonUsd: number;
  totalGeneralUsd: number;
}

/**
 * Calcula la estructura de totales de Proyectos Internos según D33:
 * - CAPEX total = Internos propios + Reclasificación NIC 16 (Flota -> CAPEX)
 * - Flota neto = Flota bruto - Reclasificación NIC 16
 * - Total OPEX = Flota neto + Infraestructura
 * - Subtotal CAPEX + OPEX = CAPEX total + Total OPEX (invariante frente a NIC 16)
 * - Total General = Subtotal CAPEX + OPEX + Gastos de Administración
 */
export function calcularTotalesInternosD33(params: {
  capexTotalUsd: number;
  flotaNetoUsd: number;
  infraestructuraUsd: number;
  admonUsd: number;
  reclasificacionNic16Usd: number;
}): ResumenInternosD33 {
  const r2 = (n: number) => Math.round(n * 100) / 100;
  const reclasif = r2(params.reclasificacionNic16Usd);
  const capexTotal = r2(params.capexTotalUsd);
  const capexInternos = r2(capexTotal - reclasif);
  const flotaNeto = r2(params.flotaNetoUsd);
  const flotaBruto = r2(flotaNeto + reclasif);
  const infra = r2(params.infraestructuraUsd);
  const totalOpex = r2(flotaNeto + infra);
  const subtotalCapexOpex = r2(capexTotal + totalOpex);
  const admon = r2(params.admonUsd);
  const totalGeneral = r2(subtotalCapexOpex + admon);

  return {
    capexInternosUsd: capexInternos,
    reclasificacionNic16Usd: reclasif,
    capexTotalUsd: capexTotal,
    flotaBrutoUsd: flotaBruto,
    flotaNetoUsd: flotaNeto,
    infraestructuraUsd: infra,
    totalOpexUsd: totalOpex,
    subtotalCapexOpexUsd: subtotalCapexOpex,
    admonUsd: admon,
    totalGeneralUsd: totalGeneral,
  };
}
