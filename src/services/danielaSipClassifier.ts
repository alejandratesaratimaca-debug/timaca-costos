/**
 * Reglas oficiales de clasificación SIP de Daniela Riveros (portadas de sipSyncService.py)
 * Garantiza paridad 1:1 entre la extracción SIP de planta y SIGMA en Vercel.
 */

export const INFRA_ACCOUNTS = new Set<string>([
  'EE-G-C-016',
  'EE-H-C-015',
  'TT-A-C-207',
  'TT-A-C-208',
  'TT-G-C-032',
  'TT-H-C-031',
  'SS-G-C-025',
  'SS-H-C-024',
  'TT-G-C-034',
  'TT-H-C-033',
  'TT-I-C-033',
]);

export const CUENTAS_OFICIALES_DANIELA: Record<string, string> = {
  'TTI-C-0113': 'Construcción Nuevos Galpones ECO',
  'TTI-C-0095': 'Obra civil Edificio Administrativo',
  'TTI-C-0097': 'Desarrollo de centro de visualización de información (Galpón 11)',
  'TTI-C-0098': 'Adquisición, instalación y puesta en marcha de grúas puente',
  'TTI-C-0099': 'Adquisición, instalación y puesta en marcha de pantógrafos',
  'TTI-C-0100': 'Adquisición de proyectadoras y mezcladoras de refractario',
  'TTI-C-0101': 'Adquisición de máquinas vulcanizadoras en caliente',
  'TTI-C-0102': 'Renovación garita de acceso Timaca',
  'TTI-C-0103': 'Fabricación de banco de pruebas de válvulas de derivación',
  'TTI-C-0104': 'Reacondicionamiento Grúas Torres Liebherr (Pellas 2)',
  'TTI-C-0105': 'Adecuación patio externo Timaca',
  'TTI-C-0106': 'Adecuación área de lavado equipos móviles',
  'TTI-C-0107': 'Fabricación de zona de resguardo de equipos móviles (Patio almacén central)',
  'TTI-C-0108': 'Adecuación de banco de pruebas de motores eléctricos 440v',
  'TTI-C-0109': 'Adquisición de máquinas balanceadoras',
  'TTI-C-0111': 'Montaje y puesta en marcha de 2 bancos de prueba para motores, bombas y reductores',
  'TSI-T-0108': 'Construcción Galpones TIMACA Cant. 04',
  'MOVILIZACIONES': 'MOVILIZACIONES DE CHOFERES',
  'EQUIPOS EXTERNOS': 'Mantto Equipos Externos',
};

export const ACCOUNT_ALIASES_DANIELA: Record<string, { cuenta: string; desc: string; tipoCosto: string }> = {
  'TSI-T-0103': { cuenta: 'TT-A-C-505', desc: 'Departamento de Fabricación', tipoCosto: 'Admon' },
  'EE-A-C-507': { cuenta: 'EE-A-C-510', desc: 'Sección Mantenimiento Mecánico', tipoCosto: 'Admon' },
  'EE-A-C-511': { cuenta: 'EE-A-C-510', desc: 'Sección Mantenimiento Mecánico', tipoCosto: 'Admon' },
};

export const MATERIAL_PREFIXES = ['RP', 'MA', 'CO', 'AC', 'HE', 'SI', 'EQ', 'TL'] as const;
export const SERVICIO_KEYWORDS = [
  'SERVICIO',
  'ALQUILER',
  'TRANSPORTE',
  'FLETE',
  'IMPORTACION',
  'HONORARIOS',
  'MANTENIMIENTO',
  'REPARACION',
] as const;

export const CANCELLED_STATUSES = new Set(['ANULADO', 'ANULADA', 'RECHAZADA']);
export const APPROVED_OC_STATUSES = new Set([
  'APROBADO',
  'APROBADA',
  'CONFORMADA',
  'RECEPCIONADA',
  'RECEPCION PARCIAL',
  'FINALIZADO',
  'FINALIZADA',
]);

export function resolveAccountAlias(rawCuenta?: string): string {
  const c = (rawCuenta || '').trim().toUpperCase();
  return ACCOUNT_ALIASES_DANIELA[c]?.cuenta || c;
}

export function inferTipoCostoDaniela(cuentaAux?: string, desc = ''): string {
  if (!cuentaAux) return 'Otros-Otros';
  const c = resolveAccountAlias(cuentaAux);
  if (ACCOUNT_ALIASES_DANIELA[c]) return ACCOUNT_ALIASES_DANIELA[c].tipoCosto;
  if (INFRA_ACCOUNTS.has(c)) return 'Mantto Infraestructura (OPEX)';
  if (
    c.startsWith('EEI') ||
    c.startsWith('TT-F') ||
    c.startsWith('EEA') ||
    c.startsWith('EEM') ||
    c.startsWith('EEE-C') ||
    c.startsWith('TF-I-C-G') ||
    [
      '-GR', '-GP', '-ML', '-CA', '-BS', '-CH', '-RM', '-MC', '-VH', '-PA',
      '-TR', '-MN', '-RE', '-EX', '-CO', '-MS', '-MB', '-GE', '-HL', '-TL', '-PC',
    ].some((suf) => c.includes(suf))
  ) {
    return 'Mantto Flota (OPEX)';
  }
  if (
    c.startsWith('EE-G') || c.startsWith('EE-H') ||
    c.startsWith('TT-G') || c.startsWith('TT-H') ||
    c.startsWith('SS-G') || c.startsWith('SS-H') ||
    c.startsWith('TT-I') || c.startsWith('TF-I')
  ) {
    return 'Mantto Infraestructura (OPEX)';
  }
  if (c.startsWith('TT-S') || c.startsWith('AE-S') || c.startsWith('EE-S') || c.includes('SOCIO')) {
    return 'Socio';
  }
  if (
    c.startsWith('TT-A') || c.startsWith('AE-A') || c.startsWith('EE-A') || c.startsWith('SS-A') ||
    c.includes('ADMON') || c.includes('ADMIN')
  ) {
    return 'Admon';
  }
  if (c.startsWith('TTI') || c.startsWith('ESI') || c.startsWith('TSI') || c.startsWith('STI')) {
    return 'Interno';
  }
  if (c.startsWith('TTE') || c.startsWith('EEE') || c.startsWith('ESE') || c.startsWith('ETE') || c.startsWith('EES')) {
    return 'Externo';
  }
  const d = desc.toUpperCase();
  if (d.includes('GALPON') || d.includes('INFRAESTRUCTURA')) {
    return 'Mantto Infraestructura (OPEX)';
  }
  return 'Interno';
}

export function inferTipoEquipoDaniela(cuentaAux?: string): string {
  if (!cuentaAux) return '';
  const c = resolveAccountAlias(cuentaAux);
  if (c.includes('-GP') || c.includes('PUENTE')) return 'Gruas Puente';
  if (c.includes('TL0') || c.includes('TL-0') || c.includes('RADIAL')) return 'Taladro Radial';
  if (c.includes('BANDERA') || (c >= 'SS-H-C-016' && c <= 'SS-H-C-019')) return 'Gruas Bandera';
  if (c.includes('PC0') || c.includes('PANTOGRAFO') || c.includes('TT-F-PC')) return 'Pantógrafos';
  if (['-GR', 'LIEBHERR', 'GROVE', 'DEMAG'].some((x) => c.includes(x))) return 'Gruas';
  if (c.includes('-BS') || c.includes('BUS')) return 'Autobuses';
  if (c.includes('-CA') || c.includes('CARGO')) return 'Camiones';
  if (c.includes('-CH') || c.includes('CHUTO')) return 'Chutos';
  if (c.includes('-VH') || c.includes('MAZDA')) return 'Vehiculos livianos';
  if (['-MN', '-RE', '-TR', '-EX', '-PA', 'CASE', 'CAT'].some((x) => c.includes(x))) return 'Equipos especiales';
  if (c.includes('-RM') || c.includes('REMOLQUE')) return 'Semirremolques';
  return '';
}

export function mapDanielaTipoCostoToSigmaPilar(
  datosTipoCosto?: string,
  cuentaAux?: string,
  isStock = false
): 'Externo' | 'CAPEX' | 'OPEX' | 'General' {
  if (isStock) return 'CAPEX';
  const tc = (datosTipoCosto || inferTipoCostoDaniela(cuentaAux)).toLowerCase();
  if (tc.includes('externo')) return 'Externo';
  if (tc === 'interno' || tc.includes('capex')) return 'CAPEX';
  if (tc.includes('opex') || tc.includes('flota') || tc.includes('infra') || tc.includes('admon') || tc.includes('socio')) {
    return 'OPEX';
  }
  return 'General';
}

export function isServicioDaniela(codigo?: string, categoria?: string, descripcion?: string): boolean {
  const cod = (codigo || '').trim().toUpperCase();
  const cat = (categoria || '').trim().toUpperCase();
  const desc = (descripcion || '').trim().toUpperCase();

  if (cod.startsWith('SE') || cat.includes('SERVICIO')) return true;
  if (MATERIAL_PREFIXES.some((p) => cod.startsWith(p))) return false;
  return SERVICIO_KEYWORDS.some((kw) => desc.includes(kw));
}
