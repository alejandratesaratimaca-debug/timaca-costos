import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Briefcase, Clock, Lock, Search } from 'lucide-react';
import { useFiltrosGlobales } from '../../context/FiltrosGlobalesContext';
import { useExploradorDetalle } from '../../context/ExploradorDetalleContext';
import {
  ExploradorResultado,
  ResultadoCostosCentral,
  filtrosGlobalesAParametros,
  getCostos,
  getDetalleExplorador,
} from '../../services/costosCentralService';
import {
  PENDIENTE_DE_CARGA,
  formatNumeroVE,
  formatUSDVE,
} from '../../utils/formato';
import { calcVariacionPct } from './internosUtils';
import {
  ModFlotaResultado,
  getModEcoPorModulo,
} from '../../services/internosModFlotaService';
import { InternosModPanel } from './InternosModPanel';
import {
  SuiteVariacionChart,
  SvgEvolutivoLineChart,
} from './InternosSuiteCharts';
import {
  MESES_CORTOS_SUITE,
  MESES_NOMBRES_SUITE,
  SuiteKpiCard,
  construirParetoVocesMatrix,
} from './InternosSuiteShared';
import TopVocesParetoTable, { ParetoSectionCutoffs } from '../daniela/TopVocesParetoTable';

export const InternosAdmonView: React.FC = () => {
  const { filtros } = useFiltrosGlobales();
  const { abrirExplorador } = useExploradorDetalle();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [resPer, setResPer] = useState<ResultadoCostosCentral | null>(null);
  const [resAnio, setResAnio] = useState<ResultadoCostosCentral | null>(null);
  const [detalleTodas, setDetalleTodas] = useState<ExploradorResultado | null>(null);
  const [modAdmon, setModAdmon] = useState<ModFlotaResultado | null>(null);
  const [busqueda, setBusqueda] = useState('');
  const [soloConGastoMes, setSoloConGastoMes] = useState(false);
  const [paretoCutoffs, setParetoCutoffs] = useState<ParetoSectionCutoffs>({
    materiales: 90,
    servicios: 90,
  });

  const mesFin =
    filtros.tipoPeriodo === 'mes'
      ? filtros.mes
      : filtros.tipoPeriodo === 'acumulado'
      ? filtros.mes
      : filtros.mesHasta;

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);

    const pPer = filtrosGlobalesAParametros(filtros, {
      clasificacion: 'admon',
    });

    const mesesConsultados =
      filtros.tipoPeriodo === 'mes'
        ? [filtros.mes]
        : filtros.tipoPeriodo === 'acumulado'
        ? Array.from({ length: filtros.mes }, (_, i) => i + 1)
        : Array.from(
            { length: Math.max(1, filtros.mesHasta - filtros.mesDesde + 1) },
            (_, i) => filtros.mesDesde + i
          );

    Promise.all([
      getCostos(pPer),
      getCostos({
        anio: filtros.anio,
        tipoPeriodo: 'personalizado',
        mes: mesFin,
        mesDesde: 1,
        mesHasta: mesFin,
        clasificacion: 'admon',
        proyectos: filtros.proyectos,
        cuentaAuxiliar: filtros.cuentaAuxiliar || undefined,
        incluirNormalizaciones: true,
      }),
      getDetalleExplorador({
        filtros: pPer,
        categoria: 'Todas',
        agruparPor: 'voz_gasto',
        incluirAjustes: true,
      }),
      getModEcoPorModulo(filtros.anio, mesesConsultados, 'Admon'),
    ])
      .then(([rP, rA, vDet, mA]) => {
        if (!active) return;
        setResPer(rP);
        setResAnio(rA);
        setDetalleTodas(vDet);
        setModAdmon(mA);
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error
            ? err.message
            : 'Error cargando Gastos de Administración'
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [filtros, mesFin]);

  const cuentas = useMemo(() => {
    if (!resAnio && !resPer) return [];
    const mapPer = new Map(resPer?.porProyecto.map((p) => [p.cuentaAux, p]) || []);
    const mapAnio = new Map(resAnio?.porProyecto.map((p) => [p.cuentaAux, p]) || []);
    const keys = new Set<string>([...mapPer.keys(), ...mapAnio.keys()]);
    const mesActual = filtros.tipoPeriodo === 'mes' ? filtros.mes : mesFin;
    const mesAnt = mesActual > 1 ? mesActual - 1 : null;

    return Array.from(keys)
      .map((cta) => {
        const pPer = mapPer.get(cta);
        const pAnio = mapAnio.get(cta);
        const ref = pPer || pAnio!;
        const montoMes = pPer ? pPer.totalConAjusteUsd : 0;
        const montoAnt = mesAnt && pAnio ? pAnio.porMes[mesAnt] || 0 : null;
        return {
          cuentaAux: cta,
          nombre: ref.nombreCorto !== cta ? ref.nombreCorto : ref.nombre,
          montoMes,
          montoAnt,
          diff: montoAnt !== null ? montoMes - montoAnt : 0,
          varPct: calcVariacionPct(montoMes, montoAnt),
          porMes: pAnio?.porMes || {},
          totalAnio: pAnio?.totalConAjusteUsd || 0,
        };
      })
      .sort((a, b) => b.montoMes - a.montoMes || b.totalAnio - a.totalAnio);
  }, [resPer, resAnio, filtros.tipoPeriodo, filtros.mes, mesFin]);

  const showDecimals = Boolean(filtros.mostrarDecimales);
  const sinDatosPeriodo =
    Math.abs(resPer?.totalGeneralUsd || 0) < 0.01 &&
    filtros.anio === 2026 &&
    filtros.tipoPeriodo === 'mes' &&
    filtros.mes >= 11;

  const serie = resAnio?.serieMensual || [];
  const mesActual = filtros.tipoPeriodo === 'mes' ? filtros.mes : mesFin;
  const mesAnt = mesActual > 1 ? mesActual - 1 : null;
  const currMesNombre = MESES_NOMBRES_SUITE[mesActual - 1] || `Mes ${mesActual}`;
  const prevMesNombre = mesAnt ? MESES_NOMBRES_SUITE[mesAnt - 1] : null;

  const totalPeriodo = resPer?.totalGeneralUsd || 0;
  const totalAnio = resAnio?.totalGeneralUsd || 0;

  const admonMesCorte = useMemo(() => {
    const s = serie.find((x) => x.mes === mesFin);
    return s ? Math.round(s.totalConAjusteUsd * 100) / 100 : totalPeriodo;
  }, [serie, mesFin, totalPeriodo]);

  const prevAdmonMes = useMemo(() => {
    if (!mesAnt) return null;
    const s = serie.find((x) => x.mes === mesAnt);
    return s ? Math.round(s.totalConAjusteUsd * 100) / 100 : null;
  }, [mesAnt, serie]);

  const admonPctVsPrev = calcVariacionPct(admonMesCorte, prevAdmonMes);

  const cuentasFiltradas = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return cuentas.filter((c) => {
      if (soloConGastoMes && Math.abs(c.montoMes) < 0.01) return false;
      if (!q) return true;
      return (
        c.cuentaAux.toLowerCase().includes(q) ||
        c.nombre.toLowerCase().includes(q)
      );
    });
  }, [cuentas, busqueda, soloConGastoMes]);

  const nombreCuentaMap = useMemo(() => {
    const m = new Map<string, string>();
    for (const c of cuentas) m.set(c.cuentaAux, c.nombre);
    return m;
  }, [cuentas]);

  const paretoAdmon = useMemo(() => {
    const regs = detalleTodas?.registrosFuentePlanos || [];
    return construirParetoVocesMatrix({
      registros: regs,
      titulo: 'TOP VOCES DE GASTO | GASTOS DE ADMINISTRACIÓN',
      subtitulo: `Top cuentas administrativas + Otros · Cuadre oficial D33/D34 (${resPer?.periodoLabel || ''})`,
      mesKey: String(mesActual),
      mesNombre: resPer?.periodoLabel || currMesNombre,
      ano: filtros.anio,
      columnResolver: (r) => ({
        key: r.cuentaAux,
        label: r.cuentaAux,
        sublabel: nombreCuentaMap.get(r.cuentaAux) || r.proyectoNombre,
        fullLabel: `${r.cuentaAux} · ${nombreCuentaMap.get(r.cuentaAux) || r.proyectoNombre}`,
      }),
    });
  }, [detalleTodas, resPer?.periodoLabel, mesActual, currMesNombre, filtros.anio, nombreCuentaMap]);

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200/90 rounded-2xl p-4 sm:p-5 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center">
            <Briefcase className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg sm:text-xl font-extrabold text-[#020C54]">
                Gastos de Administración
              </h2>
              {resPer && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                  {sinDatosPeriodo ? (
                    <Clock className="w-3 h-3" />
                  ) : resPer.estadoCierre === 'cerrado' ? (
                    <Lock className="w-3 h-3" />
                  ) : (
                    <AlertTriangle className="w-3 h-3" />
                  )}
                  <span>
                    {sinDatosPeriodo ? PENDIENTE_DE_CARGA : resPer.etiquetaEstado}
                  </span>
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500">
              Módulo propio de Administración (fuera de Total OPEX por D24) · Doble clic en totales abre el Explorador
            </p>
          </div>
        </div>
      </div>

      {(resPer?.requiereSesionSupabase || resAnio?.requiereSesionSupabase) && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-3.5 flex items-center gap-2.5 text-xs text-amber-900">
          <Lock className="w-4 h-4 text-amber-600 shrink-0" />
          <span>
            Inicia sesión con tu usuario (Supabase Auth) para consultar los datos cerrados del Master Oficial (2024 – junio 2026). Sin sesión activa, el acumulado anual solo refleja julio en adelante.
          </span>
        </div>
      )}

      {error && (
        <div className="bg-rose-50 border border-rose-200 rounded-xl p-3.5 text-xs text-rose-800 font-semibold">
          {error}
        </div>
      )}

      {/* 5 tarjetas KPI estilo Suite Anterior */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <SuiteKpiCard
          variant="indigo"
          title={`TOTAL ${currMesNombre.toUpperCase()} ${filtros.anio}`}
          mainValue={
            loading ? '...' : sinDatosPeriodo ? PENDIENTE_DE_CARGA : formatUSDVE(admonMesCorte, showDecimals)
          }
          pct={admonPctVsPrev}
          prevText={prevAdmonMes !== null && prevMesNombre ? `vs ${prevMesNombre} (${formatUSDVE(prevAdmonMes, false)})` : null}
          onDoubleClick={() =>
            !sinDatosPeriodo &&
            abrirExplorador({
              categoria: 'Todas',
              clasificacionOverride: 'admon',
              tituloOrigen: `Administración · ${resPer?.periodoLabel || ''}`,
              montoOrigenEsperado: totalPeriodo,
              incluirAjustes: true,
            })
          }
        />

        <SuiteKpiCard
          variant="indigo"
          title={`TOTAL ACUMULADO ${filtros.anio}`}
          mainValue={loading ? '...' : formatUSDVE(totalAnio, showDecimals)}
          subtitle={`Ene – ${MESES_NOMBRES_SUITE[mesFin - 1] || ''} ${filtros.anio}`}
        />

        <SuiteKpiCard
          variant="indigo"
          title="CUENTA CON MAYOR GASTO"
          mainValue={
            loading
              ? '...'
              : sinDatosPeriodo
              ? PENDIENTE_DE_CARGA
              : cuentas[0]?.cuentaAux || '—'
          }
          subtitle={
            cuentas[0]
              ? `${cuentas[0].nombre} (${formatUSDVE(cuentas[0].montoMes, false)})`
              : 'Sin movimientos'
          }
          onDoubleClick={() =>
            cuentas[0] &&
            !sinDatosPeriodo &&
            abrirExplorador({
              categoria: 'Todas',
              clasificacionOverride: 'admon',
              tituloOrigen: `${cuentas[0].cuentaAux} · ${cuentas[0].nombre}`,
              montoOrigenEsperado: cuentas[0].montoMes,
              filtroProyectoCuenta: cuentas[0].cuentaAux,
              incluirAjustes: true,
            })
          }
        />

        <SuiteKpiCard
          variant="indigo"
          title="HH ADMINISTRACIÓN"
          mainValue={
            loading
              ? '...'
              : modAdmon?.disponible
              ? `${formatNumeroVE(modAdmon.totalHoras, 0)} Hrs`
              : PENDIENTE_DE_CARGA
          }
          subtitle={
            modAdmon?.disponible
              ? `${formatNumeroVE(modAdmon.totalTrabajadores, 0)} trabajadores máx.`
              : 'Sin registros ECO'
          }
        />

        <SuiteKpiCard
          variant="indigo"
          title="COSTO TOTAL MOD"
          mainValue={
            loading
              ? '...'
              : modAdmon?.disponible
              ? formatUSDVE(modAdmon.totalCostoUsd, showDecimals)
              : PENDIENTE_DE_CARGA
          }
          subtitle={modAdmon?.disponible ? 'Mano de obra directa oficial' : 'Sin estimar'}
          onDoubleClick={() =>
            modAdmon?.disponible &&
            abrirExplorador({
              categoria: 'Mano de Obra Directa',
              clasificacionOverride: 'admon',
              tituloOrigen: `MOD Administración · ${resPer?.periodoLabel || ''}`,
              montoOrigenEsperado: modAdmon.totalCostoUsd,
              incluirAjustes: true,
            })
          }
        />
      </div>

      {/* 2 Gráficas: Evolutivo + Variación por Cuenta */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        <div className="lg:col-span-6 bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-800">
              EVOLUTIVO GASTOS DE ADMINISTRACIÓN ({filtros.anio})
            </h3>
            <span className="text-[11px] text-slate-400">
              Ene – {MESES_CORTOS_SUITE[mesFin - 1] || ''}
            </span>
          </div>
          <SvgEvolutivoLineChart
            labels={serie.map((s) => s.mesCorto)}
            showDecimals={showDecimals}
            height={195}
            showPointValues
            areaGradientColor="#4f46e5"
            activeIndex={mesFin - 1}
            series={[
              {
                key: 'admon',
                label: 'Gastos de Administración',
                color: '#4f46e5',
                values: serie.map((s) => s.totalConAjusteUsd),
              },
            ]}
          />
        </div>

        <div className="lg:col-span-6">
          <SuiteVariacionChart
            title={`Variación por Cuenta – ${prevMesNombre ? `${prevMesNombre} vs ${currMesNombre}` : currMesNombre}`}
            subtitle="Top departamentos / cuentas · Doble clic abre el Explorador"
            currMesLabel={currMesNombre}
            prevMesLabel={prevMesNombre}
            showDecimals={showDecimals}
            items={cuentas.map((c) => ({
              cuentaAux: c.cuentaAux,
              nombre: c.nombre,
              currUsd: c.montoMes,
              prevUsd: c.montoAnt || 0,
              pct: c.varPct,
            }))}
            onItemDoubleClick={(it) =>
              !sinDatosPeriodo &&
              abrirExplorador({
                categoria: 'Todas',
                clasificacionOverride: 'admon',
                tituloOrigen: `${it.cuentaAux} · ${it.nombre}`,
                montoOrigenEsperado: it.currUsd,
                filtroProyectoCuenta: it.cuentaAux,
                incluirAjustes: true,
              })
            }
          />
        </div>
      </div>

      {/* Matriz de Cuentas Administrativas (Ene..Mes + Total) */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Matriz de Cuentas Administrativas ({cuentasFiltradas.length} Cuentas)
            </h3>
            <p className="text-[11px] text-slate-500">
              Evolutivo mensual consolidado · Doble clic en cualquier cuenta abre el Explorador de Detalle
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                placeholder="Buscar cuenta o departamento..."
                className="pl-7 pr-3 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-indigo-700 w-52"
              />
            </div>
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => setSoloConGastoMes(true)}
                className={`px-2.5 py-1 rounded-md font-bold cursor-pointer ${
                  soloConGastoMes ? 'bg-[#0f2952] text-white' : 'text-slate-600'
                }`}
              >
                Solo con gasto en {currMesNombre}
              </button>
              <button
                type="button"
                onClick={() => setSoloConGastoMes(false)}
                className={`px-2.5 py-1 rounded-md font-bold cursor-pointer ${
                  !soloConGastoMes ? 'bg-[#0f2952] text-white' : 'text-slate-600'
                }`}
              >
                Ver {mesFin} meses
              </button>
            </div>
          </div>
        </div>
        <div className="overflow-x-auto max-h-[520px]">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="sticky top-0 z-10 bg-[#0f2952] text-white text-[11px] uppercase">
              <tr>
                <th className="py-2.5 px-3 whitespace-nowrap">CUENTA</th>
                <th className="py-2.5 px-3 min-w-[210px]">DEPARTAMENTO / ÁREA</th>
                {Array.from({ length: mesFin }, (_, i) => i + 1).map((m) => (
                  <th
                    key={m}
                    className={`py-2.5 px-2.5 text-right whitespace-nowrap ${
                      m === mesActual ? 'bg-indigo-700 text-white' : ''
                    }`}
                  >
                    {MESES_CORTOS_SUITE[m - 1].toUpperCase()}
                  </th>
                ))}
                <th className="py-2.5 px-3 text-right bg-[#091b38] whitespace-nowrap">
                  TOTAL
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {cuentasFiltradas.map((c) => (
                <tr
                  key={c.cuentaAux}
                  onDoubleClick={() =>
                    !sinDatosPeriodo &&
                    abrirExplorador({
                      categoria: 'Todas',
                      clasificacionOverride: 'admon',
                      tituloOrigen: `${c.cuentaAux} · ${c.nombre}`,
                      montoOrigenEsperado: c.montoMes,
                      filtroProyectoCuenta: c.cuentaAux,
                      incluirAjustes: true,
                    })
                  }
                  title="Doble clic abre el Explorador de Detalle"
                  className="hover:bg-indigo-50/40 cursor-pointer"
                >
                  <td className="py-2 px-3 font-mono font-bold text-slate-900 whitespace-nowrap">
                    {c.cuentaAux}
                  </td>
                  <td className="py-2 px-3 text-slate-700 truncate max-w-[250px]" title={c.nombre}>
                    {c.nombre}
                  </td>
                  {Array.from({ length: mesFin }, (_, i) => i + 1).map((m) => {
                    const val = c.porMes[m] || 0;
                    return (
                      <td
                        key={m}
                        className={`py-2 px-2.5 text-right font-mono tabular-nums whitespace-nowrap ${
                          m === mesActual ? 'bg-indigo-50/50 font-bold text-slate-900' : 'text-slate-600'
                        }`}
                      >
                        {Math.abs(val) >= 0.01 ? formatUSDVE(val, showDecimals) : '-'}
                      </td>
                    );
                  })}
                  <td className="py-2 px-3 text-right font-mono font-bold tabular-nums bg-slate-50 text-[#0f2952] whitespace-nowrap">
                    {formatUSDVE(c.totalAnio, showDecimals)}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot className="bg-[#0f2952] text-white font-bold text-xs">
              <tr>
                <td className="py-2.5 px-3 font-mono">TOTALES</td>
                <td className="py-2.5 px-3">
                  {cuentasFiltradas.length} Cuentas
                </td>
                {Array.from({ length: mesFin }, (_, i) => i + 1).map((m) => {
                  const totM = cuentasFiltradas.reduce((s, c) => s + (c.porMes[m] || 0), 0);
                  return (
                    <td
                      key={m}
                      className={`py-2.5 px-2.5 text-right font-mono tabular-nums whitespace-nowrap ${
                        m === mesActual ? 'bg-indigo-700' : ''
                      }`}
                    >
                      {formatUSDVE(totM, showDecimals)}
                    </td>
                  );
                })}
                <td className="py-2.5 px-3 text-right font-mono tabular-nums bg-[#091b38] whitespace-nowrap">
                  {formatUSDVE(
                    cuentasFiltradas.reduce((s, c) => s + c.totalAnio, 0),
                    showDecimals
                  )}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      {/* TOP VOCES DE GASTO | GASTOS DE ADMINISTRACIÓN */}
      {paretoAdmon && (
        <TopVocesParetoTable
          matrix={paretoAdmon}
          cutoffs={paretoCutoffs}
          onChangeCutoffs={setParetoCutoffs}
          onClickCuenta={(cuentaKey) => {
            if (sinDatosPeriodo || cuentaKey === '__OTROS__') return;
            const c = cuentas.find((x) => x.cuentaAux === cuentaKey);
            abrirExplorador({
              categoria: 'Todas',
              clasificacionOverride: 'admon',
              tituloOrigen: `${cuentaKey} · ${c?.nombre || 'Administración'}`,
              montoOrigenEsperado: c?.montoMes,
              filtroProyectoCuenta: cuentaKey,
              incluirAjustes: true,
            });
          }}
          onClickVoz={(voz, _secKey, totalUsd) =>
            !sinDatosPeriodo &&
            abrirExplorador({
              categoria: 'Todas',
              clasificacionOverride: 'admon',
              tituloOrigen: `Administración · Voz: ${voz}`,
              montoOrigenEsperado: totalUsd,
              agruparPor: 'voz_gasto',
              incluirAjustes: true,
            })
          }
        />
      )}

      {/* Horas Hombre y MOD (ECO) */}
      <InternosModPanel
        titulo="Horas Hombre y Mano de Obra Directa · Gastos de Administración (ECO)"
        mod={modAdmon}
        loading={loading}
        showDecimals={Boolean(filtros.mostrarDecimales)}
        esSoloCerrados={
          filtros.anio < 2026 ||
          (filtros.anio === 2026 && (resPer?.mesesConsultados || []).every((m) => m <= 6))
        }
        onDoubleClick={() =>
          modAdmon?.disponible &&
          abrirExplorador({
            categoria: 'Mano de Obra Directa',
            clasificacionOverride: 'admon',
            tituloOrigen: `MOD Administración · ${resPer?.periodoLabel || ''}`,
            montoOrigenEsperado: modAdmon.totalCostoUsd,
            incluirAjustes: true,
          })
        }
      />
    </div>
  );
};
