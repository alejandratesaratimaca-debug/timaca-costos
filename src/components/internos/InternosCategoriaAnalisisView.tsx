import React, { useEffect, useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  AlertTriangle,
  Clock,
  Download,
  Layers,
  Lock,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { useFiltrosGlobales } from '../../context/FiltrosGlobalesContext';
import { useExploradorDetalle } from '../../context/ExploradorDetalleContext';
import {
  CategoriaOficial,
  ClasificacionFiltro,
  ExploradorResultado,
  ResultadoCostosCentral,
  filtrosGlobalesAParametros,
  getCostos,
  getDetalleExplorador,
} from '../../services/costosCentralService';
import {
  ClasificacionInternosMod,
  ModFlotaResultado,
  getModEcoPorModulo,
} from '../../services/internosModFlotaService';
import {
  PENDIENTE_DE_CARGA,
  formatPorcentajeVE,
  formatUSDVE,
  formatVariacionVE,
} from '../../utils/formato';
import { calcVariacionPct } from './internosUtils';
import { InternosModPanel } from './InternosModPanel';

export type CategoriaInternosTab =
  | 'Materiales Directos'
  | 'Servicios Directos'
  | 'Mano de Obra Directa';

type AlcanceInternos =
  | 'todos-internos'
  | 'internos-capex'
  | 'opex-flota'
  | 'opex-infra'
  | 'admon';

const ALCANCES: Array<{
  id: AlcanceInternos;
  label: string;
  clasifEco?: ClasificacionInternosMod;
}> = [
  { id: 'todos-internos', label: 'Todos los Internos (CAPEX + OPEX + Admon)' },
  { id: 'internos-capex', label: 'CAPEX (incl. NIC 16)', clasifEco: 'Interno' },
  { id: 'opex-flota', label: 'Mantto. Flota neto (OPEX)', clasifEco: 'Mantto Flota (OPEX)' },
  { id: 'opex-infra', label: 'Mantto. Infraestructura (OPEX)', clasifEco: 'Mantto Infraestructura (OPEX)' },
  { id: 'admon', label: 'Gastos de Administración', clasifEco: 'Admon' },
];

interface InternosCategoriaAnalisisViewProps {
  initialCategoria?: CategoriaInternosTab;
}

export const InternosCategoriaAnalisisView: React.FC<
  InternosCategoriaAnalisisViewProps
> = ({ initialCategoria = 'Materiales Directos' }) => {
  const { filtros } = useFiltrosGlobales();
  const { abrirExplorador } = useExploradorDetalle();

  const [categoria, setCategoria] =
    useState<CategoriaInternosTab>(initialCategoria);
  useEffect(() => {
    setCategoria(initialCategoria);
  }, [initialCategoria]);

  const [alcance, setAlcance] = useState<AlcanceInternos>('todos-internos');
  const [vistaDetalle, setVistaDetalle] = useState<'proyectos' | 'voces'>(
    'proyectos'
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [resPorMod, setResPorMod] = useState<
    Record<
      'internos-capex' | 'opex-flota' | 'opex-infra' | 'admon',
      ResultadoCostosCentral | null
    >
  >({
    'internos-capex': null,
    'opex-flota': null,
    'opex-infra': null,
    admon: null,
  });

  const [detalleExp, setDetalleExp] = useState<ExploradorResultado | null>(
    null
  );
  const [modEco, setModEco] = useState<ModFlotaResultado | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);

    const mesesConsultados =
      filtros.tipoPeriodo === 'mes'
        ? [filtros.mes]
        : filtros.tipoPeriodo === 'acumulado'
        ? Array.from({ length: filtros.mes }, (_, i) => i + 1)
        : Array.from(
            { length: Math.max(1, filtros.mesHasta - filtros.mesDesde + 1) },
            (_, i) => filtros.mesDesde + i
          );

    const modKeys: Array<
      'internos-capex' | 'opex-flota' | 'opex-infra' | 'admon'
    > = ['internos-capex', 'opex-flota', 'opex-infra', 'admon'];

    const promesasCostos = Promise.all(
      modKeys.map((k) =>
        getCostos(filtrosGlobalesAParametros(filtros, { clasificacion: k }))
      )
    );

    const promesaDetalle =
      alcance !== 'todos-internos'
        ? getDetalleExplorador({
            filtros: filtrosGlobalesAParametros(filtros, {
              clasificacion: alcance as ClasificacionFiltro,
            }),
            categoria: categoria as CategoriaOficial,
            agruparPor: vistaDetalle === 'voces' ? 'voz_gasto' : 'proyecto',
            incluirAjustes: true,
          })
        : Promise.resolve(null);

    const alcanceMeta = ALCANCES.find((a) => a.id === alcance);
    const promesaMod =
      categoria === 'Mano de Obra Directa'
        ? alcanceMeta?.clasifEco
          ? getModEcoPorModulo(
              filtros.anio,
              mesesConsultados,
              alcanceMeta.clasifEco,
              {
                incluirReclasificadosNic16:
                  alcanceMeta.clasifEco === 'Interno',
              }
            )
          : Promise.all([
              getModEcoPorModulo(filtros.anio, mesesConsultados, 'Interno', {
                incluirReclasificadosNic16: true,
              }),
              getModEcoPorModulo(
                filtros.anio,
                mesesConsultados,
                'Mantto Flota (OPEX)',
                { incluirReclasificadosNic16: false }
              ),
              getModEcoPorModulo(
                filtros.anio,
                mesesConsultados,
                'Mantto Infraestructura (OPEX)'
              ),
              getModEcoPorModulo(filtros.anio, mesesConsultados, 'Admon'),
            ]).then((lista) => {
              const disp = lista.filter((x) => x.disponible);
              if (disp.length === 0) {
                return {
                  disponible: false,
                  pendienteCarga: lista.some((x) => x.pendienteCarga),
                  requiereSesion: false,
                  nota: 'Pendiente de carga: ECO no registra datos para el período.',
                  totalTrabajadores: 0,
                  totalHoras: 0,
                  totalCostoUsd: 0,
                  porGrupo: [],
                  porSemana: [],
                } as ModFlotaResultado;
              }
              const semMap = new Map<
                number,
                { horas: number; costoUsd: number; trabajadores: number }
              >();
              for (const m of disp) {
                for (const s of m.porSemana) {
                  const e = semMap.get(s.semana) || {
                    horas: 0,
                    costoUsd: 0,
                    trabajadores: 0,
                  };
                  e.horas += s.horas;
                  e.costoUsd += s.costoUsd;
                  e.trabajadores += s.trabajadores;
                  semMap.set(s.semana, e);
                }
              }
              return {
                disponible: true,
                pendienteCarga: false,
                requiereSesion: false,
                nota: null,
                totalTrabajadores: disp.reduce(
                  (s, x) => s + x.totalTrabajadores,
                  0
                ),
                totalHoras: disp.reduce((s, x) => s + x.totalHoras, 0),
                totalCostoUsd: disp.reduce((s, x) => s + x.totalCostoUsd, 0),
                porGrupo: [],
                porSemana: Array.from(semMap.entries())
                  .sort((a, b) => a[0] - b[0])
                  .map(([sem, v]) => ({
                    semana: sem,
                    etiqueta: `Semana ${sem}`,
                    ...v,
                  })),
              } as ModFlotaResultado;
            })
        : Promise.resolve(null);

    Promise.all([promesasCostos, promesaDetalle, promesaMod])
      .then(([[c, f, i, a], det, mRes]) => {
        if (!active) return;
        setResPorMod({
          'internos-capex': c,
          'opex-flota': f,
          'opex-infra': i,
          admon: a,
        });
        setDetalleExp(det);
        setModEco(mRes);
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error
            ? err.message
            : 'Error cargando Análisis por Categoría (Internos)'
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [filtros, categoria, alcance, vistaDetalle]);

  const showDecimals = Boolean(filtros.mostrarDecimales);

  const desgloseModulos = useMemo(() => {
    const defs: Array<{
      id: 'internos-capex' | 'opex-flota' | 'opex-infra' | 'admon';
      label: string;
    }> = [
      { id: 'internos-capex', label: 'CAPEX (incl. NIC 16)' },
      { id: 'opex-flota', label: 'Mantto. Flota neto (OPEX)' },
      { id: 'opex-infra', label: 'Mantto. Infraestructura (OPEX)' },
      { id: 'admon', label: 'Gastos de Administración' },
    ];

    return defs.map((d) => {
      const res = resPorMod[d.id];
      const catRow = res?.porCategoria.find((c) => c.categoria === categoria);
      return {
        id: d.id,
        label: d.label,
        totalMesUsd: catRow?.totalMesUsd || 0,
        ajusteUsd: catRow?.ajusteNormalizacionUsd || 0,
        totalConAjusteUsd: catRow?.totalConAjusteUsd || 0,
        totalAnteriorUsd: catRow?.totalAnteriorUsd ?? null,
        pendienteCarga: Boolean(catRow?.pendienteCarga),
      };
    });
  }, [resPorMod, categoria]);

  const totales = useMemo(() => {
    const r2 = (n: number) => Math.round(n * 100) / 100;
    const filas =
      alcance === 'todos-internos'
        ? desgloseModulos
        : desgloseModulos.filter((d) => d.id === alcance);

    const totalMes = r2(filas.reduce((s, f) => s + f.totalMesUsd, 0));
    const ajuste = r2(filas.reduce((s, f) => s + f.ajusteUsd, 0));
    const totalConAjuste = r2(
      filas.reduce((s, f) => s + f.totalConAjusteUsd, 0)
    );
    const hasAnt = filas.some((f) => f.totalAnteriorUsd !== null);
    const anterior = hasAnt
      ? r2(filas.reduce((s, f) => s + (f.totalAnteriorUsd || 0), 0))
      : null;

    const totalModuloGlobal =
      alcance === 'todos-internos'
        ? r2(
            (resPorMod['internos-capex']?.totalGeneralUsd || 0) +
              (resPorMod['opex-flota']?.totalGeneralUsd || 0) +
              (resPorMod['opex-infra']?.totalGeneralUsd || 0) +
              (resPorMod.admon?.totalGeneralUsd || 0)
          )
        : resPorMod[alcance]?.totalGeneralUsd || 0;

    return {
      totalMes,
      ajuste,
      totalConAjuste,
      anterior,
      varPct: calcVariacionPct(totalMes, anterior),
      participacionPct:
        totalModuloGlobal > 0 ? (totalConAjuste / totalModuloGlobal) * 100 : 0,
      pendiente:
        filas.length > 0 &&
        filas.every((f) => f.pendienteCarga) &&
        Math.abs(totalConAjuste) < 0.01,
    };
  }, [desgloseModulos, alcance, resPorMod]);

  const refPeriodo = resPorMod['internos-capex'];

  const handleExportExcel = () => {
    const rows =
      alcance === 'todos-internos'
        ? desgloseModulos.map((m) => ({
            Módulo: m.label,
            Categoría: categoria,
            'Total Mes (USD)': m.totalMesUsd,
            'Ajuste D13 (USD)': m.ajusteUsd,
            'Total con Ajuste (USD)': m.totalConAjusteUsd,
          }))
        : (detalleExp?.nodos || []).map((n) => ({
            Concepto: n.titulo,
            Categoría: categoria,
            'Total (USD)': n.totalUsd,
            'Participación (%)': Math.round(n.porcentaje * 10) / 10,
          }));

    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Internos_Categoria');
    XLSX.writeFile(
      wb,
      `Internos_${categoria.replace(/\s+/g, '_')}_${filtros.anio}.xlsx`
    );
  };

  return (
    <div className="space-y-5">
      {/* Encabezado y selectores */}
      <div className="bg-white border border-slate-200/90 rounded-2xl p-4 sm:p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#020C54]/10 text-[#020C54] flex items-center justify-center">
              <Layers className="w-5 h-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg sm:text-xl font-extrabold text-[#020C54]">
                  Análisis por Categoría · Proyectos Internos
                </h2>
                {refPeriodo && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                    {refPeriodo.estadoCierre === 'cerrado' ? (
                      <Lock className="w-3 h-3" />
                    ) : (
                      <AlertTriangle className="w-3 h-3" />
                    )}
                    <span>{refPeriodo.etiquetaEstado}</span>
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500">
                costos TIMACA · {refPeriodo?.periodoLabel || filtros.anio} · Fuente oficial D33/D34 (incluye NIC 16 y MOD ECO).
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-700 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Exportar Excel</span>
          </button>
        </div>

        {/* Pestañas de Categoría + Selector de Módulo */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-1.5 bg-slate-100 p-1 rounded-xl">
            {(
              [
                'Materiales Directos',
                'Servicios Directos',
                'Mano de Obra Directa',
              ] as CategoriaInternosTab[]
            ).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoria(cat)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  categoria === cat
                    ? 'bg-[#020C54] text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {cat === 'Mano de Obra Directa' ? 'Mano de Obra / HH (ECO)' : cat}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Módulo de Internos"
              value={alcance}
              onChange={(e) => setAlcance(e.target.value as AlcanceInternos)}
              className="h-9 px-3 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-800"
            >
              {ALCANCES.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.label}
                </option>
              ))}
            </select>

            {alcance !== 'todos-internos' && (
              <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setVistaDetalle('proyectos')}
                  className={`px-2.5 py-1 rounded-lg font-bold cursor-pointer ${
                    vistaDetalle === 'proyectos'
                      ? 'bg-white text-[#020C54] shadow-2xs'
                      : 'text-slate-600'
                  }`}
                >
                  Por Cuenta / Equipo
                </button>
                <button
                  type="button"
                  onClick={() => setVistaDetalle('voces')}
                  className={`px-2.5 py-1 rounded-lg font-bold cursor-pointer ${
                    vistaDetalle === 'voces'
                      ? 'bg-white text-[#020C54] shadow-2xs'
                      : 'text-slate-600'
                  }`}
                >
                  Por Voz de Gasto
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {error && (
        <div className="bg-rose-50 border border-rose-200 rounded-xl p-3.5 text-xs text-rose-800 font-semibold">
          {error}
        </div>
      )}

      {/* 4 KPIs de la Categoría */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div
          onDoubleClick={() =>
            alcance !== 'todos-internos' &&
            abrirExplorador({
              categoria: categoria as CategoriaOficial,
              clasificacionOverride: alcance as ClasificacionFiltro,
              tituloOrigen: `${categoria} · ${refPeriodo?.periodoLabel || ''}`,
              montoOrigenEsperado: totales.totalConAjuste,
              incluirAjustes: true,
            })
          }
          className={`bg-white rounded-2xl border border-slate-200 border-t-4 border-t-[#020C54] p-4 shadow-xs ${
            alcance !== 'todos-internos' ? 'cursor-pointer hover:bg-slate-50/70' : ''
          }`}
        >
          <div className="text-[11px] font-bold text-slate-400 uppercase">
            Total con Ajuste (D13)
          </div>
          <div className="font-mono text-2xl font-black text-slate-900 mt-1">
            {loading
              ? '...'
              : totales.pendiente
              ? PENDIENTE_DE_CARGA
              : formatUSDVE(totales.totalConAjuste, showDecimals)}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 border-t-4 border-t-[#155e75] p-4 shadow-xs">
          <div className="text-[11px] font-bold text-slate-400 uppercase">
            Total Mes (sin Normalización)
          </div>
          <div className="font-mono text-2xl font-black text-slate-900 mt-1">
            {loading
              ? '...'
              : totales.pendiente
              ? PENDIENTE_DE_CARGA
              : formatUSDVE(totales.totalMes, showDecimals)}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 border-t-4 border-t-amber-500 p-4 shadow-xs">
          <div className="text-[11px] font-bold text-slate-400 uppercase">
            Línea Ajuste (D13)
          </div>
          <div className="font-mono text-2xl font-black text-slate-900 mt-1">
            {loading ? '...' : formatUSDVE(totales.ajuste, showDecimals)}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 border-t-4 border-t-sky-500 p-4 shadow-xs">
          <div className="text-[11px] font-bold text-slate-400 uppercase">
            Participación / Var. Mes Ant.
          </div>
          <div className="font-mono text-2xl font-black text-slate-900 mt-1">
            {loading ? '...' : formatPorcentajeVE(totales.participacionPct, 1)}
          </div>
          <div className="text-[11px] mt-0.5">
            {totales.varPct === null ? (
              <span className="text-slate-400">Sin mes previo</span>
            ) : (
              (() => {
                const info = formatVariacionVE(totales.varPct, 1);
                return (
                  <span
                    className={`inline-flex items-center gap-0.5 font-mono font-bold ${
                      info.direccion === 'sube' ? 'text-rose-600' : 'text-emerald-600'
                    }`}
                  >
                    {info.direccion === 'sube' ? (
                      <TrendingUp className="w-3 h-3" />
                    ) : info.direccion === 'baja' ? (
                      <TrendingDown className="w-3 h-3" />
                    ) : null}
                    <span>{info.texto}</span>
                  </span>
                );
              })()
            )}
          </div>
        </div>
      </div>

      {/* Panel HH/MOD cuando la categoría seleccionada es Mano de Obra Directa */}
      {categoria === 'Mano de Obra Directa' && (
        <InternosModPanel
          titulo={`Horas Hombre y MOD (ECO) · ${ALCANCES.find((a) => a.id === alcance)?.label || ''}`}
          mod={modEco}
          loading={loading}
          showDecimals={showDecimals}
          esSoloCerrados={
            filtros.anio < 2026 ||
            (filtros.anio === 2026 &&
              (refPeriodo?.mesesConsultados || []).every((m) => m <= 6))
          }
          onDoubleClick={() =>
            alcance !== 'todos-internos' &&
            modEco?.disponible &&
            abrirExplorador({
              categoria: 'Mano de Obra Directa',
              clasificacionOverride: alcance as ClasificacionFiltro,
              tituloOrigen: `MOD · ${ALCANCES.find((a) => a.id === alcance)?.label || ''}`,
              montoOrigenEsperado: totales.totalConAjuste,
              incluirAjustes: true,
            })
          }
        />
      )}

      {/* Desglose por Módulo (siempre visible para cuadrar con Resumen CAPEX/OPEX) */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-100">
          <h3 className="text-sm font-bold text-slate-900">
            Desglose por Módulo de Internos · {categoria} (Doble clic abre Explorador)
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-[#0f2952] text-white text-[11px] uppercase">
              <tr>
                <th className="py-2.5 px-3">Módulo</th>
                <th className="py-2.5 px-3 text-right">Total Mes</th>
                <th className="py-2.5 px-3 text-right">Ajuste (D13)</th>
                <th className="py-2.5 px-3 text-right">Total con Ajuste</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {desgloseModulos.map((m) => (
                <tr
                  key={m.id}
                  onDoubleClick={() =>
                    !m.pendienteCarga &&
                    abrirExplorador({
                      categoria: categoria as CategoriaOficial,
                      clasificacionOverride: m.id,
                      tituloOrigen: `${m.label} · ${categoria}`,
                      montoOrigenEsperado: m.totalConAjusteUsd,
                      incluirAjustes: true,
                    })
                  }
                  className="hover:bg-blue-50/50 cursor-pointer"
                >
                  <td className="py-2.5 px-3 font-semibold text-slate-800">
                    {m.label}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                    {m.pendienteCarga && Math.abs(m.totalMesUsd) < 0.01 ? (
                      <span className="inline-flex items-center gap-1 text-amber-700 font-sans text-[11px]">
                        <Clock className="w-3 h-3" />
                        {PENDIENTE_DE_CARGA}
                      </span>
                    ) : (
                      formatUSDVE(m.totalMesUsd, showDecimals)
                    )}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-amber-800">
                    {formatUSDVE(m.ajusteUsd, showDecimals)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono font-bold tabular-nums text-slate-900">
                    {m.pendienteCarga && Math.abs(m.totalConAjusteUsd) < 0.01
                      ? PENDIENTE_DE_CARGA
                      : formatUSDVE(m.totalConAjusteUsd, showDecimals)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Tabla detallada por Cuenta/Equipo o Voz de Gasto cuando se elige un módulo */}
      {alcance !== 'todos-internos' && detalleExp && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="p-4 border-b border-slate-100 flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900">
              Detalle por {vistaDetalle === 'voces' ? 'Voz de Gasto' : 'Cuenta / Equipo'} ({detalleExp.nodos.length}) · Doble clic abre Explorador
            </h3>
            <span className="text-xs font-mono font-bold text-emerald-700">
              Suma: {formatUSDVE(detalleExp.sumaDetalleUsd, showDecimals)}
            </span>
          </div>
          <div className="overflow-x-auto max-h-[420px]">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="sticky top-0 bg-slate-100 text-slate-700 text-[11px] uppercase border-b border-slate-200">
                <tr>
                  <th className="py-2 px-3">
                    {vistaDetalle === 'voces' ? 'Voz de Gasto' : 'Cuenta / Equipo'}
                  </th>
                  <th className="py-2 px-3 text-right">Monto (USD)</th>
                  <th className="py-2 px-3 text-right">%</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {detalleExp.nodos.map((n) => (
                  <tr
                    key={n.id}
                    onDoubleClick={() =>
                      abrirExplorador({
                        categoria: categoria as CategoriaOficial,
                        clasificacionOverride: alcance as ClasificacionFiltro,
                        tituloOrigen: `${categoria} · ${n.titulo}`,
                        montoOrigenEsperado: n.totalUsd,
                        agruparPor: vistaDetalle === 'voces' ? 'voz_gasto' : 'proyecto',
                        filtroProyectoCuenta:
                          vistaDetalle === 'proyectos' ? n.clave : undefined,
                        incluirAjustes: true,
                      })
                    }
                    className="hover:bg-blue-50/50 cursor-pointer"
                  >
                    <td className="py-2 px-3 font-medium text-slate-800">
                      {n.titulo}
                    </td>
                    <td className="py-2 px-3 text-right font-mono font-bold tabular-nums">
                      {formatUSDVE(n.totalUsd, showDecimals)}
                    </td>
                    <td className="py-2 px-3 text-right font-mono text-slate-500">
                      {formatPorcentajeVE(n.porcentaje, 1)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
