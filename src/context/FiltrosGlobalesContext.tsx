import React, { createContext, useContext, useState, useEffect, useMemo, useCallback } from 'react';
import { supabase } from '../lib/supabaseClient';
import { setMostrarDecimalesGlobal } from '../utils/formato';

export type TipoPeriodo = 'mes' | 'acumulado' | 'personalizado';
export type ClasificacionFiltro =
  | 'todas'
  | 'externos'
  | 'internos-capex'
  | 'opex-flota'
  | 'opex-infra'
  | 'admon';

export type EstadoCierreMes = 'cerrado' | 'preliminar';

export const MESES_SIGMA = [
  { num: 1, clave: 'enero', nombre: 'Enero', corto: 'Ene' },
  { num: 2, clave: 'febrero', nombre: 'Febrero', corto: 'Feb' },
  { num: 3, clave: 'marzo', nombre: 'Marzo', corto: 'Mar' },
  { num: 4, clave: 'abril', nombre: 'Abril', corto: 'Abr' },
  { num: 5, clave: 'mayo', nombre: 'Mayo', corto: 'May' },
  { num: 6, clave: 'junio', nombre: 'Junio', corto: 'Jun' },
  { num: 7, clave: 'julio', nombre: 'Julio', corto: 'Jul' },
  { num: 8, clave: 'agosto', nombre: 'Agosto', corto: 'Ago' },
  { num: 9, clave: 'septiembre', nombre: 'Septiembre', corto: 'Sep' },
  { num: 10, clave: 'octubre', nombre: 'Octubre', corto: 'Oct' },
  { num: 11, clave: 'noviembre', nombre: 'Noviembre', corto: 'Nov' },
  { num: 12, clave: 'diciembre', nombre: 'Diciembre', corto: 'Dic' },
] as const;

export const ANIOS_DISPONIBLES = [2024, 2025, 2026] as const;

export const CLASIFICACIONES_SIGMA: Array<{ id: ClasificacionFiltro; label: string }> = [
  { id: 'todas', label: 'Todas las clasificaciones' },
  { id: 'externos', label: 'Proyectos Externos' },
  { id: 'internos-capex', label: 'Internos · CAPEX' },
  { id: 'opex-flota', label: 'OPEX · Flota' },
  { id: 'opex-infra', label: 'OPEX · Infraestructura' },
  { id: 'admon', label: 'Gastos de Administración' },
];

export const CATEGORIAS_SIGMA = [
  'Materiales Directos',
  'Servicios Directos',
  'Mano de Obra Directa',
  'Horas Máquina',
  'Costos Indirectos',
] as const;

export const ZONAS_SIGMA = [
  'Pellas',
  'PMH',
  'Briquetas',
  'Boca Grande',
  'Macagua / Tocoma',
  'Planta / Galpones',
] as const;

export const NOMBRES_CORTOS_CUENTAS: Record<string, string> = {
  'TTE-C-0706': 'Línea 1 Pellas',
  'TTE-C-0671': 'Línea 2 PMH',
  'TTE-C-0694': 'Caldera – Briquetas',
  'TTE-C-0653': 'Rueda DRAVO PA-9020',
  'TTE-C-0668': 'Fase 2 Briquetas',
  'TTE-C-0656': 'Bandas Transportadoras PMH',
  'TTE-C-0678': 'Pila HA y HB PMH',
  'TTE-C-0680': 'Mantenimiento BG II',
  'TTE-C-0655': 'Interconexión Tolva PMH',
  'TTE-C-0640': 'Parrilla Móvil Pellas',
  'TTE-C-0670': 'Mantto. Briqueteras',
  'TTE-C-0669': 'Mantto. Dravo / Shiploader',
  'TTE-C-0676': 'Segunda Línea Pellas',
  'TTE-C-0697': 'Generador Briquetas',
  'TTE-C-0663': 'Etapa III Boca Grande 2',
  'TTE-C-0684': 'Gamelas FMO-PMH',
  'TTE-C-0642': 'Cargador de Barcos FMO',
  'TTE-C-0711': 'Retiro Módulos TH4 PMH',
  'TTE-C-0654': 'Proyecto 5B JD-9021',
  'TTE-C-0641': 'Briqueteadoras HIB',
  'TTE-C-0720': 'Oficinas IMPSA Macagua I',
};

/**
 * Nombre corto para tablas y títulos: usa el catálogo y, si la cuenta no está,
 * quita paréntesis y sufijos y corta en una palabra completa (máx. ~30 caracteres).
 */
export function acortarNombreProyecto(cuentaAux: string, nombreLargo?: string | null): string {
  if (NOMBRES_CORTOS_CUENTAS[cuentaAux]) return NOMBRES_CORTOS_CUENTAS[cuentaAux];
  let n = String(nombreLargo || '').trim();
  if (!n) return cuentaAux;
  n = n.replace(/\([^)]*\)/g, ' ').split(/[,;]/)[0].replace(/\s+/g, ' ').trim();
  if (n.length <= 30) return n;
  const palabras = n.split(' ');
  let corto = '';
  for (const p of palabras) {
    if ((corto + ' ' + p).trim().length > 28) break;
    corto = (corto + ' ' + p).trim();
  }
  return `${corto || n.slice(0, 28)}…`;
}

/**
 * Regla D11 / D14:
 * - 2024, 2025 y ene–jun 2026: 'cerrado' (Master oficial aprobado por gerencia).
 * - jul–dic 2026: 'preliminar' (uso interno hasta carga de Master aprobado).
 */
export function getEstadoCierreMes(anio: number, mes: number): EstadoCierreMes {
  if (anio < 2026) return 'cerrado';
  if (anio === 2026 && mes <= 6) return 'cerrado';
  return 'preliminar';
}

/**
 * Conjunto dinámico de meses (>= jul 2026) con datos preliminares cargados en Supabase.
 * Julio–octubre 2026 mantienen además D22 temporal en Materiales/Servicios mientras se calibra SIP en vivo.
 */
const mesesConDatosPreliminaresExternos = new Set<string>([
  '2026-07',
  '2026-08',
  '2026-09',
  '2026-10',
]);

export function registrarMesesPreliminaresExternos(keys: string[]): void {
  for (const k of keys) {
    if (/^\d{4}-\d{2}$/.test(k)) {
      mesesConDatosPreliminaresExternos.add(k);
    }
  }
}

/**
 * Regla §4.4 y D23:
 * - 2024 a junio 2026: siempre tienen datos oficiales en `sigma_oficial_*`.
 * - Julio 2026 en adelante: depende dinámicamente de si existen datos cargados en Supabase
 *   (`sigma_preliminar_*` o D22 temporal en jul–oct), sin lista fija de meses en código.
 */
export function esMesSinDatosExternos(anio: number, mes: number): boolean {
  if (anio < 2026) return false;
  if (anio === 2026 && mes <= 6) return false;
  const key = `${anio}-${String(mes).padStart(2, '0')}`;
  return !mesesConDatosPreliminaresExternos.has(key);
}

export interface FiltrosGlobalesState {
  anio: number;
  tipoPeriodo: TipoPeriodo;
  mes: number; // 1..12
  mesDesde: number; // 1..12
  mesHasta: number; // 1..12
  incluirAjustesPosteriores: boolean;
  clasificacion: ClasificacionFiltro;
  proyectos: string[];
  // Avanzados (panel colapsado por defecto)
  cuentaAuxiliar: string;
  categoria: string;
  tipoInsumo: string;
  tipoEquipo: string;
  zona: string;
  // Formato global (§4.3)
  mostrarDecimales: boolean;
}

export const DEFAULT_FILTROS_GLOBALES: FiltrosGlobalesState = {
  anio: 2026,
  tipoPeriodo: 'mes',
  mes: 10, // Octubre 2026 (último mes con datos oficiales en Externos)
  mesDesde: 1,
  mesHasta: 10,
  incluirAjustesPosteriores: false,
  clasificacion: 'todas',
  proyectos: [],
  cuentaAuxiliar: '',
  categoria: '',
  tipoInsumo: '',
  tipoEquipo: '',
  zona: '',
  mostrarDecimales: false,
};

const STORAGE_KEY = 'SIGMA_FILTROS_GLOBALES_V1';

function parseInitialState(): FiltrosGlobalesState {
  let base: FiltrosGlobalesState = { ...DEFAULT_FILTROS_GLOBALES };

  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      base = { ...base, ...parsed };
    }
  } catch {
    // ignore storage errors
  }

  // La URL tiene prioridad sobre localStorage (§4.2)
  try {
    const params = new URLSearchParams(window.location.search);
    const anio = Number(params.get('anio'));
    if (anio === 2024 || anio === 2025 || anio === 2026) base.anio = anio;

    const tipo = params.get('tipo');
    if (tipo === 'mes' || tipo === 'acumulado' || tipo === 'personalizado') {
      base.tipoPeriodo = tipo;
    }

    const mes = Number(params.get('mes'));
    if (mes >= 1 && mes <= 12) base.mes = mes;

    const desde = Number(params.get('desde'));
    if (desde >= 1 && desde <= 12) base.mesDesde = desde;

    const hasta = Number(params.get('hasta'));
    if (hasta >= 1 && hasta <= 12) base.mesHasta = hasta;

    const clasif = params.get('clasif') as ClasificacionFiltro | null;
    if (clasif && CLASIFICACIONES_SIGMA.some((c) => c.id === clasif)) {
      base.clasificacion = clasif;
    }

    const proy = params.get('proy');
    if (proy !== null) {
      base.proyectos = proy ? proy.split(',').map((s) => s.trim()).filter(Boolean) : [];
    }

    if (params.has('cuenta')) base.cuentaAuxiliar = params.get('cuenta') || '';
    if (params.has('cat')) base.categoria = params.get('cat') || '';
    if (params.has('insumo')) base.tipoInsumo = params.get('insumo') || '';
    if (params.has('equipo')) base.tipoEquipo = params.get('equipo') || '';
    if (params.has('zona')) base.zona = params.get('zona') || '';
    if (params.has('dec')) base.mostrarDecimales = params.get('dec') === '1';
    if (params.has('ajustes')) base.incluirAjustesPosteriores = params.get('ajustes') === '1';
  } catch {
    // ignore URL errors
  }

  setMostrarDecimalesGlobal(base.mostrarDecimales);
  return base;
}

export interface FiltroChip {
  key: string;
  label: string;
  onRemove: () => void;
}

interface FiltrosGlobalesContextValue {
  filtros: FiltrosGlobalesState;
  setFiltro: <K extends keyof FiltrosGlobalesState>(key: K, value: FiltrosGlobalesState[K]) => void;
  toggleProyecto: (codigo: string) => void;
  limpiarFiltros: () => void;
  chipsActivos: FiltroChip[];
  mesClaveActual: string; // ej. 'octubre'
  mesNombreActual: string; // ej. 'Octubre'
  estadoCierreActual: EstadoCierreMes;
  esPeriodoSinDatosExternos: boolean;
}

const FiltrosGlobalesContext = createContext<FiltrosGlobalesContextValue | undefined>(undefined);

export const FiltrosGlobalesProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [filtros, setFiltros] = useState<FiltrosGlobalesState>(parseInitialState);

  // Sincronizar modo decimales global, localStorage y URL (§4.2, §4.3)
  useEffect(() => {
    setMostrarDecimalesGlobal(filtros.mostrarDecimales);

    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(filtros));
    } catch {
      // ignore
    }

    try {
      const params = new URLSearchParams(window.location.search);
      params.set('anio', String(filtros.anio));
      params.set('tipo', filtros.tipoPeriodo);
      if (filtros.tipoPeriodo === 'mes') {
        params.set('mes', String(filtros.mes));
        params.delete('desde');
        params.delete('hasta');
      } else if (filtros.tipoPeriodo === 'personalizado') {
        params.set('desde', String(filtros.mesDesde));
        params.set('hasta', String(filtros.mesHasta));
        params.delete('mes');
      } else {
        params.delete('mes');
        params.delete('desde');
        params.delete('hasta');
      }

      if (filtros.clasificacion !== 'todas') params.set('clasif', filtros.clasificacion);
      else params.delete('clasif');

      if (filtros.proyectos.length > 0) params.set('proy', filtros.proyectos.join(','));
      else params.delete('proy');

      if (filtros.cuentaAuxiliar) params.set('cuenta', filtros.cuentaAuxiliar);
      else params.delete('cuenta');

      if (filtros.categoria) params.set('cat', filtros.categoria);
      else params.delete('cat');

      if (filtros.tipoInsumo) params.set('insumo', filtros.tipoInsumo);
      else params.delete('insumo');

      if (filtros.tipoEquipo) params.set('equipo', filtros.tipoEquipo);
      else params.delete('equipo');

      if (filtros.zona) params.set('zona', filtros.zona);
      else params.delete('zona');

      if (filtros.mostrarDecimales) params.set('dec', '1');
      else params.delete('dec');

      if (filtros.incluirAjustesPosteriores) params.set('ajustes', '1');
      else params.delete('ajustes');

      const qs = params.toString();
      const nextUrl = `${window.location.pathname}${qs ? `?${qs}` : ''}${window.location.hash}`;
      window.history.replaceState({}, '', nextUrl);
    } catch {
      // ignore
    }
  }, [filtros]);

  const setFiltro = useCallback(
    <K extends keyof FiltrosGlobalesState>(key: K, value: FiltrosGlobalesState[K]) => {
      setFiltros((prev) => {
        const next = { ...prev, [key]: value };
        // Garantizar coherencia de rango personalizado
        if (key === 'mesDesde' && typeof value === 'number' && value > next.mesHasta) {
          next.mesHasta = value;
        }
        if (key === 'mesHasta' && typeof value === 'number' && value < next.mesDesde) {
          next.mesDesde = value;
        }
        return next;
      });
    },
    []
  );

  const toggleProyecto = useCallback((codigo: string) => {
    setFiltros((prev) => {
      const exists = prev.proyectos.includes(codigo);
      return {
        ...prev,
        proyectos: exists
          ? prev.proyectos.filter((p) => p !== codigo)
          : [...prev.proyectos, codigo],
      };
    });
  }, []);

  const limpiarFiltros = useCallback(() => {
    setFiltros((prev) => ({
      ...DEFAULT_FILTROS_GLOBALES,
      mostrarDecimales: prev.mostrarDecimales,
    }));
  }, []);

  const [, setVersionMesesDisponibles] = useState(0);

  useEffect(() => {
    let active = true;
    async function cargarMesesDisponibles() {
      if (!supabase) return;
      try {
        const { data: sess } = await supabase.auth.getSession();
        if (!sess?.session?.access_token) return;
        const [modRes, itemsRes] = await Promise.all([
          supabase
            .from('sigma_preliminar_mod')
            .select('anio, mes')
            .eq('clasificacion', 'Externo')
            .gte('anio', 2026)
            .limit(500),
          supabase
            .from('sigma_preliminar_items')
            .select('anio, mes')
            .eq('clasificacion', 'Externo')
            .gte('anio', 2026)
            .limit(500),
        ]);
        const nuevos: string[] = [];
        for (const r of [...(modRes.data || []), ...(itemsRes.data || [])]) {
          if (r.anio && r.mes) {
            nuevos.push(`${r.anio}-${String(r.mes).padStart(2, '0')}`);
          }
        }
        if (active && nuevos.length > 0) {
          registrarMesesPreliminaresExternos(nuevos);
          setVersionMesesDisponibles((v) => v + 1);
        }
      } catch {
        // Silencioso: mantiene el estado actual si las tablas aún no existen
      }
    }
    void cargarMesesDisponibles();
    return () => {
      active = false;
    };
  }, []);

  const mesInfo = MESES_SIGMA.find((m) => m.num === filtros.mes) || MESES_SIGMA[9];
  const estadoCierreActual = getEstadoCierreMes(filtros.anio, filtros.mes);
  const esPeriodoSinDatosExternos =
    filtros.tipoPeriodo === 'mes' && esMesSinDatosExternos(filtros.anio, filtros.mes);

  const chipsActivos = useMemo<FiltroChip[]>(() => {
    const chips: FiltroChip[] = [];

    if (filtros.anio !== DEFAULT_FILTROS_GLOBALES.anio) {
      chips.push({
        key: 'anio',
        label: `Año: ${filtros.anio}`,
        onRemove: () => setFiltro('anio', DEFAULT_FILTROS_GLOBALES.anio),
      });
    }

    if (filtros.tipoPeriodo === 'acumulado') {
      chips.push({
        key: 'periodo',
        label: `Período: Acumulado ${filtros.anio}`,
        onRemove: () => setFiltro('tipoPeriodo', 'mes'),
      });
    } else if (filtros.tipoPeriodo === 'personalizado') {
      const d = MESES_SIGMA.find((m) => m.num === filtros.mesDesde)?.corto || '';
      const h = MESES_SIGMA.find((m) => m.num === filtros.mesHasta)?.corto || '';
      chips.push({
        key: 'periodo',
        label: `Período: ${d}–${h} ${filtros.anio}`,
        onRemove: () => setFiltro('tipoPeriodo', 'mes'),
      });
    } else if (filtros.mes !== DEFAULT_FILTROS_GLOBALES.mes) {
      chips.push({
        key: 'mes',
        label: `Mes: ${mesInfo.nombre}`,
        onRemove: () => setFiltro('mes', DEFAULT_FILTROS_GLOBALES.mes),
      });
    }

    if (filtros.incluirAjustesPosteriores) {
      chips.push({
        key: 'ajustes',
        label: 'Incluye ajustes posteriores al cierre',
        onRemove: () => setFiltro('incluirAjustesPosteriores', false),
      });
    }

    if (filtros.clasificacion !== 'todas') {
      const cl = CLASIFICACIONES_SIGMA.find((c) => c.id === filtros.clasificacion);
      chips.push({
        key: 'clasif',
        label: `Clasificación: ${cl?.label || filtros.clasificacion}`,
        onRemove: () => setFiltro('clasificacion', 'todas'),
      });
    }

    for (const cod of filtros.proyectos) {
      const corto = NOMBRES_CORTOS_CUENTAS[cod];
      chips.push({
        key: `proy-${cod}`,
        label: corto ? `Proyecto: ${cod} (${corto})` : `Proyecto: ${cod}`,
        onRemove: () => toggleProyecto(cod),
      });
    }

    if (filtros.cuentaAuxiliar) {
      chips.push({
        key: 'cuenta',
        label: `Cuenta: ${filtros.cuentaAuxiliar}`,
        onRemove: () => setFiltro('cuentaAuxiliar', ''),
      });
    }
    if (filtros.categoria) {
      chips.push({
        key: 'cat',
        label: `Categoría: ${filtros.categoria}`,
        onRemove: () => setFiltro('categoria', ''),
      });
    }
    if (filtros.tipoInsumo) {
      chips.push({
        key: 'insumo',
        label: `Insumo: ${filtros.tipoInsumo}`,
        onRemove: () => setFiltro('tipoInsumo', ''),
      });
    }
    if (filtros.tipoEquipo) {
      chips.push({
        key: 'equipo',
        label: `Equipo: ${filtros.tipoEquipo}`,
        onRemove: () => setFiltro('tipoEquipo', ''),
      });
    }
    if (filtros.zona) {
      chips.push({
        key: 'zona',
        label: `Zona: ${filtros.zona}`,
        onRemove: () => setFiltro('zona', ''),
      });
    }

    return chips;
  }, [filtros, mesInfo.nombre, setFiltro, toggleProyecto]);

  return (
    <FiltrosGlobalesContext.Provider
      value={{
        filtros,
        setFiltro,
        toggleProyecto,
        limpiarFiltros,
        chipsActivos,
        mesClaveActual: mesInfo.clave,
        mesNombreActual: mesInfo.nombre,
        estadoCierreActual,
        esPeriodoSinDatosExternos,
      }}
    >
      {children}
    </FiltrosGlobalesContext.Provider>
  );
};

export function useFiltrosGlobales(): FiltrosGlobalesContextValue {
  const ctx = useContext(FiltrosGlobalesContext);
  if (!ctx) {
    throw new Error('useFiltrosGlobales debe usarse dentro de FiltrosGlobalesProvider');
  }
  return ctx;
}
