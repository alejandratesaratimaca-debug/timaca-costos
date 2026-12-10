import React, { useEffect, useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Briefcase,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  Filter,
  Lock,
  Search,
  TrendingUp,
} from 'lucide-react';
import { useFiltrosGlobales } from '../context/FiltrosGlobalesContext';
import { useExploradorDetalle } from '../context/ExploradorDetalleContext';
import {
  CATEGORIAS_OFICIALES,
  CategoriaOficial,
  ResultadoCostosCentral,
  ResumenProyectoPeriodo,
  filtrosGlobalesAParametros,
  getCostos,
} from '../services/costosCentralService';
import { getPresupuestoPorCuenta, PRESUPUESTOS_OFICIALES_TIMACA } from '../data/presupuestosOficiales';
import {
  PENDIENTE_DE_CARGA,
  formatPorcentajeVE,
  formatUSDVE,
} from '../utils/formato';

interface MatrizProyectosCategoriasViewProps {
  onVolver: () => void;
  onSelectProyecto?: (cuentaAuxiliar: string, categoria?: string) => void;
  onSelectCategoria?: (categoria: string) => void;
  initialPeriodo?: string;
  initialVista?: string;
}

type EstadoProyecto = 'En ejecución' | 'Culminado';
type SortColumn =
  | 'cuentaAux'
  | 'proyecto'
  | 'cliente'
  | 'estado'
  | 'monto2024'
  | 'monto2025'
  | 'ajuste2025'
  | 'presupuesto'
  | 'acumuladoHistorico'
  | 'ejecutadoPeriodo'
  | 'pctConsumo';

interface ProyectoJsonMeta {
  codigo: string;
  nombre?: string;
  cliente?: string;
  tipoCosto?: string;
}

interface FilaProyectoTimaca {
  cuentaAux: string;
  nombre: string;
  nombreCorto: string;
  cliente: string;
  estado: EstadoProyecto;
  monto2024: number;
  monto2025: number;
  ajuste2025: number;
  presupuesto: number;
  tienePresupuesto: boolean;
  acumuladoHistorico: number;
  ejecutadoPeriodo: number;
  ajustePeriodo: number;
  pctConsumo: number | null;
  excedido: boolean;
  categoriaPrincipal: CategoriaOficial;
  porCategoriaPeriodo: Record<CategoriaOficial, number>;
}

function extraerClienteDeNombre(nombre?: string | null): string {
  if (!nombre) return '';
  const matches = [...nombre.matchAll(/\(([^()]{2,40})\)/g)];
  if (matches.length === 0) return '';
  const ultimo = matches[matches.length - 1][1].trim();
  const siglas: Record<string, string> = {
    VP: 'VENPRECAR',
    CM: 'COMSIGUA',
    OI: 'ORINOCO IRON',
    FMP: 'FMO - PELLAS',
    VH: 'VHICOA',
    Cas: 'Casima',
    Cos: 'Cosala',
    Bau: 'Bauxilum',
  };
  return siglas[ultimo] || ultimo;
}

function getCategoriaPrincipal(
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

export const MatrizProyectosCategoriasView: React.FC<
  MatrizProyectosCategoriasViewProps
> = ({ onVolver, onSelectProyecto }) => {
  const { filtros } = useFiltrosGlobales();
  const { abrirExplorador } = useExploradorDetalle();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [resPeriodo, setResPeriodo] = useState<ResultadoCostosCentral | null>(null);
  const [res2024, setRes2024] = useState<ResultadoCostosCentral | null>(null);
  const [res2025, setRes2025] = useState<ResultadoCostosCentral | null>(null);
  const [resAnioAcum, setResAnioAcum] = useState<ResultadoCostosCentral | null>(null);
  const [proyectosMeta, setProyectosMeta] = useState<Record<string, ProyectoJsonMeta>>({});

  // Filtros locales de §7.2 (Estado y Cliente) + búsqueda
  const [searchTerm, setSearchTerm] = useState('');
  const [filtroEstado, setFiltroEstado] = useState<'todos' | EstadoProyecto>('todos');
  const [filtroCliente, setFiltroCliente] = useState<string>('todos');
  const [sortCol, setSortCol] = useState<SortColumn>('ejecutadoPeriodo');
  const [sortAsc, setSortAsc] = useState(false);

  // Cargar catálogo auxiliar de clientes desde public/data/sip/proyectos.json
  useEffect(() => {
    let active = true;
    fetch('/data/sip/proyectos.json')
      .then((r) => (r.ok ? r.json() : []))
      .then((arr: ProyectoJsonMeta[]) => {
        if (!active || !Array.isArray(arr)) return;
        const map: Record<string, ProyectoJsonMeta> = {};
        for (const item of arr) {
          if (item?.codigo) {
            map[item.codigo.trim()] = item;
          }
        }
        setProyectosMeta(map);
      })
      .catch(() => {
        // Silencioso: se usa respaldo de presupuestosOficiales y nombre del proyecto
      });
    return () => {
      active = false;
    };
  }, []);

  // Cargar datos desde el servicio central (sin cifras escritas en código)
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);

    const clasif =
      filtros.clasificacion === 'todas' ? 'externos' : filtros.clasificacion;

    const paramsPeriodo = filtrosGlobalesAParametros(filtros, {
      clasificacion: clasif,
    });

    const mesFin =
      filtros.tipoPeriodo === 'mes'
        ? filtros.mes
        : filtros.tipoPeriodo === 'acumulado'
        ? filtros.mes
        : filtros.mesHasta;

    const baseHist = {
      proyectos: filtros.proyectos,
      cuentaAuxiliar: filtros.cuentaAuxiliar || undefined,
      clasificacion: clasif,
      incluirNormalizaciones: true,
    };

    Promise.all([
      getCostos(paramsPeriodo),
      getCostos({
        ...baseHist,
        anio: 2024,
        tipoPeriodo: 'acumulado',
        mes: filtros.anio === 2024 ? mesFin : 12,
        mesDesde: 1,
        mesHasta: filtros.anio === 2024 ? mesFin : 12,
      }),
      getCostos({
        ...baseHist,
        anio: 2025,
        tipoPeriodo: 'acumulado',
        mes: filtros.anio === 2025 ? mesFin : 12,
        mesDesde: 1,
        mesHasta: filtros.anio === 2025 ? mesFin : 12,
      }),
      filtros.anio === 2026
        ? getCostos({
            ...baseHist,
            anio: 2026,
            tipoPeriodo: 'personalizado',
            mes: mesFin,
            mesDesde: 1,
            mesHasta: mesFin,
          })
        : Promise.resolve(null),
    ])
      .then(([rPer, r24, r25, r26]) => {
        if (!active) return;
        setResPeriodo(rPer);
        setRes2024(r24);
        setRes2025(r25);
        setResAnioAcum(r26);
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error
            ? err.message
            : 'Error cargando Proyectos TIMACA desde el servicio central'
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [filtros]);

  // Construir filas unificadas por proyecto
  const filasBase = useMemo<FilaProyectoTimaca[]>(() => {
    if (!resPeriodo && !res2024 && !res2025) return [];

    const map24 = new Map<string, ResumenProyectoPeriodo>();
    const map25 = new Map<string, ResumenProyectoPeriodo>();
    const map26 = new Map<string, ResumenProyectoPeriodo>();
    const mapPer = new Map<string, ResumenProyectoPeriodo>();

    res2024?.porProyecto.forEach((p) => map24.set(p.cuentaAux, p));
    res2025?.porProyecto.forEach((p) => map25.set(p.cuentaAux, p));
    resAnioAcum?.porProyecto.forEach((p) => map26.set(p.cuentaAux, p));
    resPeriodo?.porProyecto.forEach((p) => mapPer.set(p.cuentaAux, p));

    const todasCuentas = new Set<string>([
      ...map24.keys(),
      ...map25.keys(),
      ...map26.keys(),
      ...mapPer.keys(),
    ]);
    // Proyectos con presupuesto aunque todavía no tengan costos: se muestran (en 0) para que el
    // presupuesto total y el % de consumo sean los mismos en SIGMA, en el informe y en los cuadros de costos.
    const sinFiltroProyecto =
      (!filtros.proyectos || filtros.proyectos.length === 0) && !filtros.cuentaAuxiliar;
    const clasifVista = filtros.clasificacion === 'todas' ? 'externos' : filtros.clasificacion;
    if (sinFiltroProyecto && clasifVista === 'externos') {
      for (const pr of PRESUPUESTOS_OFICIALES_TIMACA) {
        if ((pr.totalPresupuesto || 0) > 0) todasCuentas.add(pr.cuentaAuxiliar);
      }
    }

    const rows: FilaProyectoTimaca[] = [];

    for (const cta of todasCuentas) {
      const p24 = map24.get(cta);
      const p25 = map25.get(cta);
      const p26 = map26.get(cta);
      const pPer = mapPer.get(cta);

      const pres = getPresupuestoPorCuenta(cta);
      const ref =
        pPer ||
        p26 ||
        p25 ||
        p24 ||
        (pres && pres.totalPresupuesto > 0
          ? ({
              cuentaAux: cta,
              nombre: pres.proyecto,
              nombreCorto: cta,
              clasificacion: 'Externo',
              totalMesUsd: 0,
              ajusteUsd: 0,
              totalConAjusteUsd: 0,
              porcentaje: 0,
              porMes: {},
              porCategoria: {
                'Materiales Directos': 0,
                'Servicios Directos': 0,
                'Mano de Obra Directa': 0,
                'Horas Máquina': 0,
                'Costos Indirectos': 0,
              },
            } as ResumenProyectoPeriodo)
          : undefined);
      if (!ref) continue;

      const meta = proyectosMeta[cta];

      const monto2024 = p24 ? p24.totalConAjusteUsd : 0;
      const monto2025 = p25 ? p25.totalMesUsd : 0;
      const ajuste2025 = p25 ? p25.ajusteUsd : 0;
      const monto2026HastaPeriodo = p26 ? p26.totalConAjusteUsd : 0;

      const ejecutadoPeriodo = pPer ? pPer.totalConAjusteUsd : 0;
      const ajustePeriodo = pPer ? pPer.ajusteUsd : 0;

      const acumuladoHistorico =
        filtros.anio === 2024
          ? monto2024
          : filtros.anio === 2025
          ? monto2024 + monto2025 + ajuste2025
          : monto2024 + monto2025 + ajuste2025 + monto2026HastaPeriodo;

      // Excluir proyectos completamente en 0 en todos los frentes
      if (
        Math.abs(acumuladoHistorico) < 0.01 &&
        Math.abs(ejecutadoPeriodo) < 0.01 &&
        Math.abs(monto2024) < 0.01 &&
        Math.abs(monto2025) < 0.01 &&
        !((pres?.totalPresupuesto || 0) > 0)
      ) {
        continue;
      }

      const presupuesto = pres?.totalPresupuesto || 0;
      const tienePresupuesto = presupuesto > 0;
      const pctConsumo = tienePresupuesto
        ? (acumuladoHistorico / presupuesto) * 100
        : null;
      const excedido = pctConsumo !== null && pctConsumo > 100;

      const actividadAnioActual =
        filtros.anio === 2026
          ? monto2026HastaPeriodo
          : filtros.anio === 2025
          ? monto2025 + ajuste2025
          : monto2024;
      const estado: EstadoProyecto =
        Math.abs(actividadAnioActual) > 0.01 ||
        Math.abs(ejecutadoPeriodo) > 0.01 ||
        (Math.abs(acumuladoHistorico) < 0.01 && presupuesto > 0)
          ? 'En ejecución'
          : 'Culminado';

      const cliente =
        (meta?.cliente && meta.cliente !== 'No tiene Cliente' ? meta.cliente : '') ||
        extraerClienteDeNombre(pres?.proyecto) ||
        extraerClienteDeNombre(ref.nombre) ||
        'TIMACA / Externo';

      const porCategoriaPeriodo: Record<CategoriaOficial, number> = {
        'Materiales Directos': pPer?.porCategoria['Materiales Directos'] || 0,
        'Servicios Directos': pPer?.porCategoria['Servicios Directos'] || 0,
        'Mano de Obra Directa': pPer?.porCategoria['Mano de Obra Directa'] || 0,
        'Horas Máquina': pPer?.porCategoria['Horas Máquina'] || 0,
        'Costos Indirectos': pPer?.porCategoria['Costos Indirectos'] || 0,
      };

      const categoriaPrincipal = pPer
        ? getCategoriaPrincipal(porCategoriaPeriodo)
        : getCategoriaPrincipal(ref.porCategoria);

      rows.push({
        cuentaAux: cta,
        nombre: pres?.proyecto || ref.nombre,
        nombreCorto: ref.nombreCorto || cta,
        cliente,
        estado,
        monto2024,
        monto2025,
        ajuste2025,
        presupuesto,
        tienePresupuesto,
        acumuladoHistorico,
        ejecutadoPeriodo,
        ajustePeriodo,
        pctConsumo,
        excedido,
        categoriaPrincipal,
        porCategoriaPeriodo,
      });
    }

    return rows;
  }, [resPeriodo, res2024, res2025, resAnioAcum, proyectosMeta, filtros.anio]);

  const clientesDisponibles = useMemo(() => {
    const set = new Set<string>();
    filasBase.forEach((r) => {
      if (r.cliente) set.add(r.cliente);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'es'));
  }, [filasBase]);

  const filasFiltradas = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const filtered = filasBase.filter((r) => {
      if (filtroEstado !== 'todos' && r.estado !== filtroEstado) return false;
      if (filtroCliente !== 'todos' && r.cliente !== filtroCliente) return false;
      if (q) {
        const hayMatch =
          r.cuentaAux.toLowerCase().includes(q) ||
          r.nombre.toLowerCase().includes(q) ||
          r.nombreCorto.toLowerCase().includes(q) ||
          r.cliente.toLowerCase().includes(q);
        if (!hayMatch) return false;
      }
      return true;
    });

    const dir = sortAsc ? 1 : -1;
    return [...filtered].sort((a, b) => {
      if (sortCol === 'cuentaAux' || sortCol === 'proyecto' || sortCol === 'cliente' || sortCol === 'estado') {
        const va =
          sortCol === 'cuentaAux'
            ? a.cuentaAux
            : sortCol === 'proyecto'
            ? a.nombre
            : sortCol === 'cliente'
            ? a.cliente
            : a.estado;
        const vb =
          sortCol === 'cuentaAux'
            ? b.cuentaAux
            : sortCol === 'proyecto'
            ? b.nombre
            : sortCol === 'cliente'
            ? b.cliente
            : b.estado;
        return va.localeCompare(vb, 'es') * dir;
      }
      const na =
        sortCol === 'pctConsumo'
          ? a.pctConsumo ?? -1
          : a[sortCol];
      const nb =
        sortCol === 'pctConsumo'
          ? b.pctConsumo ?? -1
          : b[sortCol];
      if (na !== nb) return (na - nb) * dir;
      return (b.acumuladoHistorico - a.acumuladoHistorico);
    });
  }, [filasBase, searchTerm, filtroEstado, filtroCliente, sortCol, sortAsc]);

  // Totales de las filas visibles
  const totales = useMemo(() => {
    // Sin decimales, el total es la suma de los montos tal como se ven (al dólar), para que la columna sume
    // exacto y coincida con el informe PPT y los cuadros de costos (mismo redondeo por proyecto).
    const v = (x: number) => (filtros.mostrarDecimales ? x : Math.round(x));
    return filasFiltradas.reduce(
      (acc, r) => {
        acc.monto2024 += v(r.monto2024);
        acc.monto2025 += v(r.monto2025);
        acc.ajuste2025 += v(r.ajuste2025);
        acc.presupuesto += v(r.presupuesto);
        if (r.tienePresupuesto) {
          acc.acumuladoConPresupuesto += v(r.acumuladoHistorico);
        }
        acc.acumuladoHistorico += v(r.acumuladoHistorico);
        acc.ejecutadoPeriodo += v(r.ejecutadoPeriodo);
        acc.ajustePeriodo += v(r.ajustePeriodo);
        acc.modPeriodo += v(r.porCategoriaPeriodo['Mano de Obra Directa'] || 0);
        acc.matPeriodo += v(r.porCategoriaPeriodo['Materiales Directos'] || 0);
        return acc;
      },
      {
        monto2024: 0,
        monto2025: 0,
        ajuste2025: 0,
        presupuesto: 0,
        acumuladoConPresupuesto: 0,
        acumuladoHistorico: 0,
        ejecutadoPeriodo: 0,
        ajustePeriodo: 0,
        modPeriodo: 0,
        matPeriodo: 0,
      }
    );
  }, [filasFiltradas, filtros.mostrarDecimales]);

  const pctConsumoGlobal =
    totales.presupuesto > 0
      ? (totales.acumuladoConPresupuesto / totales.presupuesto) * 100
      : null;
  const globalExcedido = pctConsumoGlobal !== null && pctConsumoGlobal > 100;

  const sinDatosPeriodo = Boolean(resPeriodo?.sinDatos);

  const handleSort = (col: SortColumn) => {
    if (sortCol === col) {
      setSortAsc((prev) => !prev);
    } else {
      setSortCol(col);
      setSortAsc(false); // Por defecto de mayor a menor (§7.2)
    }
  };

  const abrirEnExplorador = (opts: {
    categoria: CategoriaOficial;
    titulo: string;
    monto?: number;
    proyectoCuenta?: string;
    incluirAjustes?: boolean;
  }) => {
    abrirExplorador({
      categoria: opts.categoria,
      tituloOrigen: opts.titulo,
      montoOrigenEsperado: opts.monto,
      agruparPor: 'proyecto',
      incluirAjustes: opts.incluirAjustes ?? true,
      filtroProyectoCuenta: opts.proyectoCuenta,
      rutaBase: [{ id: 'proyectos-timaca', etiqueta: 'Proyectos TIMACA' }],
    });
  };

  const handleExportExcel = () => {
    const dataExcel = filasFiltradas.map((r) => ({
      'Cta. Auxiliar': r.cuentaAux,
      Proyecto: r.nombre,
      Cliente: r.cliente,
      Estado: r.estado,
      '2024 ($)': Math.round(r.monto2024 * 100) / 100,
      '2025 ($)': Math.round(r.monto2025 * 100) / 100,
      'Ajuste 2025 ($)': Math.round(r.ajuste2025 * 100) / 100,
      'Presupuesto ($)': r.tienePresupuesto
        ? Math.round(r.presupuesto * 100) / 100
        : 'Sin presupuesto cargado',
      'Acumulado Histórico ($)': Math.round(r.acumuladoHistorico * 100) / 100,
      'Ejecutado del Período ($)': sinDatosPeriodo
        ? PENDIENTE_DE_CARGA
        : Math.round(r.ejecutadoPeriodo * 100) / 100,
      '% Consumo':
        r.pctConsumo !== null
          ? formatPorcentajeVE(r.pctConsumo, 1)
          : 'Sin presupuesto cargado',
    }));

    const ws = XLSX.utils.json_to_sheet(dataExcel);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Proyectos TIMACA');
    XLSX.writeFile(
      wb,
      `Proyectos_TIMACA_${filtros.anio}_${resPeriodo?.periodoLabel?.replace(/\s+/g, '_') || 'Periodo'}.xlsx`
    );
  };

  const renderSortIcon = (col: SortColumn) => {
    if (sortCol !== col) return null;
    return sortAsc ? (
      <ArrowUp className="w-3 h-3 inline ml-1" />
    ) : (
      <ArrowDown className="w-3 h-3 inline ml-1" />
    );
  };

  return (
    <div className="space-y-4">
      {/* Encabezado del módulo */}
      <div className="bg-white border border-slate-200/90 rounded-2xl p-4 sm:p-5 shadow-xs flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            onClick={onVolver}
            className="p-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-colors cursor-pointer"
            title="Volver"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg sm:text-xl font-extrabold text-[#020C54] tracking-tight">
                Proyectos TIMACA
              </h2>
              {resPeriodo && (
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                    resPeriodo.sinDatos
                      ? 'bg-amber-50 text-amber-800 border-amber-200'
                      : resPeriodo.estadoCierre === 'cerrado'
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : 'bg-amber-50 text-amber-800 border-amber-200'
                  }`}
                >
                  {resPeriodo.sinDatos ? (
                    <Clock className="w-3 h-3" />
                  ) : resPeriodo.estadoCierre === 'cerrado' ? (
                    <Lock className="w-3 h-3" />
                  ) : (
                    <AlertTriangle className="w-3 h-3" />
                  )}
                  <span>{resPeriodo.etiquetaEstado}</span>
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Vista general de proyectos externos · Histórico oficial 2024–jun 2026 (Master) y período {resPeriodo?.periodoLabel || filtros.anio} · Doble clic en una fila para abrir ficha o en un total para abrir el Explorador.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={handleExportExcel}
            disabled={loading || filasFiltradas.length === 0}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Exportar Excel</span>
          </button>
        </div>
      </div>

      {/* Avisos de sesión o sin datos */}
      {resPeriodo?.requiereSesionSupabase && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-3.5 flex items-start gap-2.5 text-xs text-amber-900">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <p className="font-bold">Sesión de Supabase Auth requerida para el Master Oficial (2024 – junio 2026)</p>
            <p className="mt-0.5 text-amber-800">
              Inicia sesión con tu cuenta de Supabase Auth para consultar los totales históricos y cerrados desde <code>sigma_oficial_*</code>.
            </p>
          </div>
        </div>
      )}

      {sinDatosPeriodo && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-3.5 flex items-center gap-2.5 text-xs text-amber-900">
          <Clock className="w-4 h-4 text-amber-600 shrink-0" />
          <span>
            <strong>{PENDIENTE_DE_CARGA}:</strong> {resPeriodo?.periodoLabel} aún no cuenta con datos cargados para Proyectos Externos. Se conserva el histórico acumulado disponible.
          </span>
        </div>
      )}

      {error && (
        <div className="bg-rose-50 border border-rose-200 rounded-xl p-3.5 text-xs text-rose-800 font-semibold">
          {error}
        </div>
      )}

      {/* 4 KPIs (§7.2): Costo Total Ejecutado · MOD · Materiales Directos · Presupuesto Histórico */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-100">
          {/* KPI 1: Costo Total Ejecutado */}
          <div
            onDoubleClick={() =>
              !sinDatosPeriodo &&
              abrirEnExplorador({
                categoria: 'Materiales Directos',
                titulo: `Costo Total Ejecutado (${resPeriodo?.periodoLabel || ''})`,
                monto: totales.ejecutadoPeriodo,
              })
            }
            className="p-5 space-y-1 cursor-pointer hover:bg-slate-50/70 transition-colors"
            title="Doble clic para abrir el Explorador de Detalle"
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                Costo Total Ejecutado
              </span>
              <span className="w-2 h-2 rounded-full bg-blue-600" />
            </div>
            <div className="pt-1 font-mono text-2xl font-black text-slate-900 tabular-nums">
              {loading
                ? '...'
                : sinDatosPeriodo
                ? PENDIENTE_DE_CARGA
                : formatUSDVE(totales.ejecutadoPeriodo, false)}
            </div>
            <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-1.5">
              <span>{resPeriodo?.periodoLabel || ''}</span>
              {!sinDatosPeriodo && Math.abs(totales.ajustePeriodo) > 0.01 && (
                <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 font-mono text-[10px]">
                  Incluye Ajuste: {formatUSDVE(totales.ajustePeriodo, false)}
                </span>
              )}
            </div>
          </div>

          {/* KPI 2: Mano de Obra (MOD) */}
          <div
            onDoubleClick={() =>
              !sinDatosPeriodo &&
              abrirEnExplorador({
                categoria: 'Mano de Obra Directa',
                titulo: `Mano de Obra (MOD) (${resPeriodo?.periodoLabel || ''})`,
                monto: totales.modPeriodo,
              })
            }
            className="p-5 space-y-1 bg-slate-50/30 cursor-pointer hover:bg-slate-100/60 transition-colors"
            title="Doble clic para auditar MOD en el Explorador de Detalle"
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                Mano de Obra (MOD)
              </span>
              <span className="w-2 h-2 rounded-full bg-amber-500" />
            </div>
            <div className="pt-1 font-mono text-2xl font-black text-amber-600 tabular-nums">
              {loading
                ? '...'
                : sinDatosPeriodo
                ? PENDIENTE_DE_CARGA
                : formatUSDVE(totales.modPeriodo, false)}
            </div>
            <div className="text-[11px] text-slate-500">
              {!sinDatosPeriodo && totales.ejecutadoPeriodo > 0
                ? `${formatPorcentajeVE(
                    (totales.modPeriodo / totales.ejecutadoPeriodo) * 100,
                    1
                  )} del período`
                : 'Fuerza laboral directa'}
            </div>
          </div>

          {/* KPI 3: Materiales Directos */}
          <div
            onDoubleClick={() =>
              !sinDatosPeriodo &&
              abrirEnExplorador({
                categoria: 'Materiales Directos',
                titulo: `Materiales Directos (${resPeriodo?.periodoLabel || ''})`,
                monto: totales.matPeriodo,
              })
            }
            className="p-5 space-y-1 cursor-pointer hover:bg-slate-50/70 transition-colors"
            title="Doble clic para auditar Materiales Directos en el Explorador de Detalle"
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                Materiales Directos
              </span>
              <span className="w-2 h-2 rounded-full bg-blue-500" />
            </div>
            <div className="pt-1 font-mono text-2xl font-black text-blue-700 tabular-nums">
              {loading
                ? '...'
                : sinDatosPeriodo
                ? PENDIENTE_DE_CARGA
                : formatUSDVE(totales.matPeriodo, false)}
            </div>
            <div className="text-[11px] text-slate-500">
              {!sinDatosPeriodo && totales.ejecutadoPeriodo > 0
                ? `${formatPorcentajeVE(
                    (totales.matPeriodo / totales.ejecutadoPeriodo) * 100,
                    1
                  )} del período`
                : 'Consumos y compras directas'}
            </div>
          </div>

          {/* KPI 4: Presupuesto Histórico */}
          <div className="p-5 space-y-1 bg-slate-50/30">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                Presupuesto Histórico
              </span>
              <span
                className={`w-2 h-2 rounded-full ${
                  globalExcedido ? 'bg-rose-600' : 'bg-emerald-500'
                }`}
              />
            </div>
            <div className="pt-1 font-mono text-2xl font-black text-slate-900 tabular-nums">
              {loading
                ? '...'
                : totales.presupuesto > 0
                ? formatUSDVE(totales.presupuesto, false)
                : 'Sin presupuesto cargado'}
            </div>
            <div className="pt-0.5 flex flex-wrap items-center gap-1.5 text-[11px]">
              {pctConsumoGlobal !== null ? (
                <>
                  <span
                    className={`inline-flex items-center px-2 py-0.5 rounded-md font-mono font-bold border ${
                      globalExcedido
                        ? 'bg-rose-50 text-rose-700 border-rose-200'
                        : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    }`}
                  >
                    {formatPorcentajeVE(pctConsumoGlobal, 1)} consumo
                  </span>
                  <span className="text-slate-500">
                    Acum: {formatUSDVE(totales.acumuladoHistorico, false)}
                  </span>
                </>
              ) : (
                <span className="text-slate-500">Sin presupuesto cargado</span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Barra de filtros de la tabla (§7.2: Estado, Cliente, Buscador) */}
      <div className="bg-white border border-slate-200/90 rounded-2xl p-3.5 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <div className="relative min-w-[220px] flex-1 max-w-sm">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Buscar cuenta TTE-C, proyecto o cliente..."
              className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
            />
          </div>

          <div className="flex items-center gap-1.5">
            <Filter className="w-3.5 h-3.5 text-slate-400" />
            <select
              value={filtroEstado}
              onChange={(e) =>
                setFiltroEstado(e.target.value as 'todos' | EstadoProyecto)
              }
              className="text-xs border border-slate-200 rounded-xl px-2.5 py-1.5 bg-white text-slate-700 font-medium focus:outline-none focus:ring-2 focus:ring-blue-500/30"
            >
              <option value="todos">Estado: Todos</option>
              <option value="En ejecución">En ejecución</option>
              <option value="Culminado">Culminado</option>
            </select>
          </div>

          <select
            value={filtroCliente}
            onChange={(e) => setFiltroCliente(e.target.value)}
            className="text-xs border border-slate-200 rounded-xl px-2.5 py-1.5 bg-white text-slate-700 font-medium max-w-[220px] focus:outline-none focus:ring-2 focus:ring-blue-500/30"
          >
            <option value="todos">Cliente: Todos</option>
            {clientesDisponibles.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        <div className="text-[11px] text-slate-500 font-medium flex items-center gap-2">
          <Briefcase className="w-3.5 h-3.5 text-slate-400" />
          <span>{filasFiltradas.length} proyectos</span>
        </div>
      </div>

      {/* Tabla principal (§7.2 + D9) */}
      <div className="bg-white border border-slate-200/90 rounded-2xl shadow-xs overflow-hidden">
        <div className="overflow-x-auto max-h-[640px]">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="sticky top-0 z-20 bg-slate-100 border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-600 font-bold">
              <tr>
                <th
                  onClick={() => handleSort('cuentaAux')}
                  className="py-3 px-3 cursor-pointer hover:text-slate-900 whitespace-nowrap"
                >
                  Cta. Auxiliar {renderSortIcon('cuentaAux')}
                </th>
                <th
                  onClick={() => handleSort('proyecto')}
                  className="py-3 px-3 cursor-pointer hover:text-slate-900 min-w-[240px]"
                >
                  Proyecto {renderSortIcon('proyecto')}
                </th>
                <th
                  onClick={() => handleSort('cliente')}
                  className="py-3 px-3 cursor-pointer hover:text-slate-900 whitespace-nowrap"
                >
                  Cliente {renderSortIcon('cliente')}
                </th>
                <th
                  onClick={() => handleSort('estado')}
                  className="py-3 px-3 cursor-pointer hover:text-slate-900 whitespace-nowrap"
                >
                  Estado {renderSortIcon('estado')}
                </th>
                <th
                  onClick={() => handleSort('monto2024')}
                  className="py-3 px-3 text-right cursor-pointer hover:text-slate-900 whitespace-nowrap"
                >
                  2024 {renderSortIcon('monto2024')}
                </th>
                <th
                  onClick={() => handleSort('monto2025')}
                  className="py-3 px-3 text-right cursor-pointer hover:text-slate-900 whitespace-nowrap"
                >
                  2025 {renderSortIcon('monto2025')}
                </th>
                <th
                  onClick={() => handleSort('ajuste2025')}
                  className="py-3 px-3 text-right cursor-pointer hover:text-slate-900 whitespace-nowrap"
                >
                  Ajuste 2025 {renderSortIcon('ajuste2025')}
                </th>
                <th
                  onClick={() => handleSort('presupuesto')}
                  className="py-3 px-3 text-right cursor-pointer hover:text-slate-900 whitespace-nowrap"
                >
                  Presupuesto {renderSortIcon('presupuesto')}
                </th>
                <th
                  onClick={() => handleSort('acumuladoHistorico')}
                  className="py-3 px-3 text-right cursor-pointer hover:text-slate-900 whitespace-nowrap bg-slate-200/50"
                >
                  Acumulado histórico {renderSortIcon('acumuladoHistorico')}
                </th>
                <th
                  onClick={() => handleSort('ejecutadoPeriodo')}
                  className="py-3 px-3 text-right cursor-pointer hover:text-slate-900 whitespace-nowrap"
                >
                  Ejecutado período {renderSortIcon('ejecutadoPeriodo')}
                </th>
                <th
                  onClick={() => handleSort('pctConsumo')}
                  className="py-3 px-3 text-right cursor-pointer hover:text-slate-900 whitespace-nowrap"
                >
                  % Consumo {renderSortIcon('pctConsumo')}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={11} className="py-10 text-center text-slate-400">
                    Cargando proyectos desde el servicio central...
                  </td>
                </tr>
              ) : filasFiltradas.length === 0 ? (
                <tr>
                  <td colSpan={11} className="py-10 text-center text-slate-400">
                    No hay proyectos que coincidan con los filtros seleccionados.
                  </td>
                </tr>
              ) : (
                filasFiltradas.map((r) => {
                  const esCulminado = r.estado === 'Culminado';
                  return (
                    <tr
                      key={r.cuentaAux}
                      onDoubleClick={() => onSelectProyecto?.(r.cuentaAux)}
                      className={`transition-colors cursor-pointer ${
                        esCulminado
                          ? 'bg-slate-50/80 text-slate-500 hover:bg-slate-100/80'
                          : 'hover:bg-blue-50/40 text-slate-800'
                      }`}
                      title="Doble clic en la fila para abrir la ficha del proyecto"
                    >
                      <td className="py-2.5 px-3 font-mono font-bold whitespace-nowrap">
                        <span className="inline-flex items-center gap-1">
                          <span>{r.cuentaAux}</span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onSelectProyecto?.(r.cuentaAux);
                            }}
                            className="text-blue-600 hover:text-blue-800 p-0.5 rounded"
                            title="Abrir ficha del proyecto"
                          >
                            <ExternalLink className="w-3 h-3" />
                          </button>
                        </span>
                      </td>
                      <td className="py-2.5 px-3 max-w-[320px]">
                        <div className="font-semibold leading-snug">
                          {r.nombreCorto !== r.cuentaAux ? r.nombreCorto : r.nombre}
                        </div>
                        {r.nombreCorto !== r.cuentaAux && r.nombre !== r.nombreCorto && (
                          <div className="text-[10px] text-slate-400 line-clamp-1">
                            {r.nombre}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap text-[11px]">
                        {r.cliente}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                            esCulminado
                              ? 'bg-slate-100 text-slate-600 border-slate-200'
                              : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          }`}
                        >
                          {esCulminado ? (
                            <CheckCircle2 className="w-2.5 h-2.5" />
                          ) : (
                            <TrendingUp className="w-2.5 h-2.5" />
                          )}
                          <span>{r.estado}</span>
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                        {formatUSDVE(r.monto2024, false)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                        {formatUSDVE(r.monto2025, false)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                        {formatUSDVE(r.ajuste2025, false)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                        {r.tienePresupuesto ? (
                          formatUSDVE(r.presupuesto, false)
                        ) : (
                          <span className="text-[11px] font-sans text-slate-400 italic">
                            Sin presupuesto cargado
                          </span>
                        )}
                      </td>
                      <td
                        onDoubleClick={(e) => {
                          e.stopPropagation();
                          abrirEnExplorador({
                            categoria: r.categoriaPrincipal,
                            titulo: `${r.cuentaAux} · Acumulado histórico`,
                            monto: r.acumuladoHistorico,
                            proyectoCuenta: r.cuentaAux,
                          });
                        }}
                        className="py-2.5 px-3 text-right font-mono font-bold tabular-nums whitespace-nowrap bg-slate-50/70 hover:bg-blue-100/60"
                        title="Doble clic para abrir en el Explorador de Detalle"
                      >
                        {formatUSDVE(r.acumuladoHistorico, false)}
                      </td>
                      <td
                        onDoubleClick={(e) => {
                          e.stopPropagation();
                          if (sinDatosPeriodo) return;
                          abrirEnExplorador({
                            categoria: r.categoriaPrincipal,
                            titulo: `${r.cuentaAux} · ${resPeriodo?.periodoLabel || 'Período'}`,
                            monto: r.ejecutadoPeriodo,
                            proyectoCuenta: r.cuentaAux,
                          });
                        }}
                        className="py-2.5 px-3 text-right font-mono font-bold tabular-nums whitespace-nowrap hover:bg-blue-100/60"
                        title={
                          sinDatosPeriodo
                            ? PENDIENTE_DE_CARGA
                            : 'Doble clic para abrir en el Explorador de Detalle'
                        }
                      >
                        {sinDatosPeriodo ? (
                          <span className="text-[11px] font-sans text-amber-700 font-semibold">
                            {PENDIENTE_DE_CARGA}
                          </span>
                        ) : (
                          formatUSDVE(r.ejecutadoPeriodo, false)
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                        {r.pctConsumo !== null ? (
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-bold border ${
                              r.excedido
                                ? 'bg-rose-50 text-rose-700 border-rose-200'
                                : 'bg-slate-50 text-slate-700 border-slate-200'
                            }`}
                          >
                            {formatPorcentajeVE(r.pctConsumo, 1)}
                          </span>
                        ) : (
                          <span className="text-[11px] font-sans text-slate-400 italic">
                            Sin presupuesto cargado
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
            {filasFiltradas.length > 0 && (
              <tfoot className="sticky bottom-0 z-20 bg-slate-100 border-t-2 border-slate-300 text-slate-900 font-bold text-xs">
                <tr>
                  <td colSpan={4} className="py-3 px-3 uppercase tracking-wider">
                    TOTALES ({filasFiltradas.length} proyectos)
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                    {formatUSDVE(totales.monto2024, false)}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                    {formatUSDVE(totales.monto2025, false)}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                    {formatUSDVE(totales.ajuste2025, false)}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                    {totales.presupuesto > 0
                      ? formatUSDVE(totales.presupuesto, false)
                      : 'Sin presupuesto cargado'}
                  </td>
                  <td
                    onDoubleClick={() =>
                      abrirEnExplorador({
                        categoria: 'Materiales Directos',
                        titulo: 'Total Acumulado Histórico · Proyectos TIMACA',
                        monto: totales.acumuladoHistorico,
                      })
                    }
                    className="py-3 px-3 text-right font-mono font-black tabular-nums whitespace-nowrap bg-slate-200/70 cursor-pointer hover:bg-blue-100/70"
                    title="Doble clic para abrir en el Explorador de Detalle"
                  >
                    {formatUSDVE(totales.acumuladoHistorico, false)}
                  </td>
                  <td
                    onDoubleClick={() =>
                      !sinDatosPeriodo &&
                      abrirEnExplorador({
                        categoria: 'Materiales Directos',
                        titulo: `Total Ejecutado · ${resPeriodo?.periodoLabel || 'Período'}`,
                        monto: totales.ejecutadoPeriodo,
                      })
                    }
                    className="py-3 px-3 text-right font-mono font-black tabular-nums whitespace-nowrap cursor-pointer hover:bg-blue-100/70"
                    title="Doble clic para abrir en el Explorador de Detalle"
                  >
                    {sinDatosPeriodo
                      ? PENDIENTE_DE_CARGA
                      : formatUSDVE(totales.ejecutadoPeriodo, false)}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                    {pctConsumoGlobal !== null ? (
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-bold border ${
                          globalExcedido
                            ? 'bg-rose-50 text-rose-700 border-rose-200'
                            : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        }`}
                      >
                        {formatPorcentajeVE(pctConsumoGlobal, 1)}
                      </span>
                    ) : (
                      'Sin presupuesto cargado'
                    )}
                  </td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>
    </div>
  );
};
