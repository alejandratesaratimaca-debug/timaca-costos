import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Clock,
  HardHat,
  Layers,
  Lock,
  TrendingDown,
  TrendingUp,
  Truck,
  Wrench,
} from 'lucide-react';
import { useFiltrosGlobales } from '../../context/FiltrosGlobalesContext';
import { useExploradorDetalle } from '../../context/ExploradorDetalleContext';
import {
  ExploradorResultado,
  ReclasifNic16Item,
  ResultadoCostosCentral,
  cargarReclasifNic16Anio,
  filtrosGlobalesAParametros,
  getCostos,
  getDetalleExplorador,
} from '../../services/costosCentralService';
import {
  ModFlotaResultado,
  getModFlotaOficial,
} from '../../services/internosModFlotaService';
import {
  PENDIENTE_DE_CARGA,
  formatNumeroVE,
  formatPorcentajeVE,
  formatUSDVE,
  formatVariacionVE,
} from '../../utils/formato';
import {
  GRUPOS_EQUIPO_PLANTILLA,
  GrupoEquipoPlantilla,
  calcVariacionPct,
  clasificarTipoEquipoPlantilla,
  esCuentaGrua,
  getCategoriaPrincipalMapa,
} from './internosUtils';

type FlotaSubTab = 'general' | 'gruas' | 'otros' | 'mod' | 'mat_serv';

interface InternosFlotaViewProps {
  initialSection?: FlotaSubTab;
}

export const InternosFlotaView: React.FC<InternosFlotaViewProps> = ({
  initialSection = 'general',
}) => {
  const { filtros } = useFiltrosGlobales();
  const { abrirExplorador } = useExploradorDetalle();

  const [subTab, setSubTab] = useState<FlotaSubTab>(initialSection);
  useEffect(() => {
    setSubTab(initialSection);
  }, [initialSection]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [resPer, setResPer] = useState<ResultadoCostosCentral | null>(null);
  const [resAnio, setResAnio] = useState<ResultadoCostosCentral | null>(null);
  const [res2025, setRes2025] = useState<ResultadoCostosCentral | null>(null);
  const [vocesMat, setVocesMat] = useState<ExploradorResultado | null>(null);
  const [vocesServ, setVocesServ] = useState<ExploradorResultado | null>(null);
  const [modFlota, setModFlota] = useState<ModFlotaResultado | null>(null);
  const [capexPer, setCapexPer] = useState<ResultadoCostosCentral | null>(null);
  const [reclasifMap, setReclasifMap] = useState<
    Map<number, Map<string, ReclasifNic16Item>>
  >(new Map());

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
      clasificacion: 'opex-flota',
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
        clasificacion: 'opex-flota',
        proyectos: filtros.proyectos,
        cuentaAuxiliar: filtros.cuentaAuxiliar || undefined,
        incluirNormalizaciones: true,
      }),
      getCostos({
        anio: 2025,
        tipoPeriodo: 'acumulado',
        mes: 12,
        mesDesde: 1,
        mesHasta: 12,
        clasificacion: 'opex-flota',
        proyectos: filtros.proyectos,
        cuentaAuxiliar: filtros.cuentaAuxiliar || undefined,
        incluirNormalizaciones: true,
      }),
      getDetalleExplorador({
        filtros: pPer,
        categoria: 'Materiales Directos',
        agruparPor: 'voz_gasto',
        incluirAjustes: false,
      }),
      getDetalleExplorador({
        filtros: pPer,
        categoria: 'Servicios Directos',
        agruparPor: 'voz_gasto',
        incluirAjustes: false,
      }),
      getModFlotaOficial(filtros.anio, mesesConsultados),
      getCostos(filtrosGlobalesAParametros(filtros, { clasificacion: 'internos-capex' })),
      cargarReclasifNic16Anio(filtros.anio),
    ])
      .then(([rP, rA, r25, vM, vS, mF, cP, rMap]) => {
        if (!active) return;
        setResPer(rP);
        setResAnio(rA);
        setRes2025(r25);
        setVocesMat(vM);
        setVocesServ(vS);
        setModFlota(mF);
        setCapexPer(cP);
        setReclasifMap(rMap);
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error
            ? err.message
            : 'Error cargando Mantenimiento de Flota'
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [filtros, mesFin]);

  const equipos = useMemo(() => {
    if (!resAnio && !resPer) return [];
    const mapPer = new Map(resPer?.porProyecto.map((p) => [p.cuentaAux, p]) || []);
    const map25 = new Map(res2025?.porProyecto.map((p) => [p.cuentaAux, p]) || []);
    const mapAnio = new Map(resAnio?.porProyecto.map((p) => [p.cuentaAux, p]) || []);

    const keys = new Set<string>([...mapPer.keys(), ...mapAnio.keys()]);
    const mesActual = filtros.tipoPeriodo === 'mes' ? filtros.mes : mesFin;
    const mesAnt = mesActual > 1 ? mesActual - 1 : null;

    return Array.from(keys)
      .map((cta) => {
        const pPer = mapPer.get(cta);
        const pAnio = mapAnio.get(cta);
        const p25 = map25.get(cta);
        const ref = pPer || pAnio!;
        const nombre = ref.nombreCorto !== cta ? ref.nombreCorto : ref.nombre;
        const grupo = clasificarTipoEquipoPlantilla(null, ref.nombre, cta);
        const montoMes = pPer ? pPer.totalConAjusteUsd : 0;
        const montoAnt = mesAnt && pAnio ? pAnio.porMes[mesAnt] || 0 : null;
        return {
          cuentaAux: cta,
          nombre,
          grupo,
          esGrua: esCuentaGrua(cta, ref.nombre),
          ajuste2025: p25?.ajusteUsd || 0,
          montoMes,
          montoAnt,
          diff: montoAnt !== null ? montoMes - montoAnt : 0,
          varPct: calcVariacionPct(montoMes, montoAnt),
          totalAnio: pAnio?.totalConAjusteUsd || 0,
          porMes: pAnio?.porMes || {},
          catPrincipal: getCategoriaPrincipalMapa(
            pPer?.porCategoria || pAnio?.porCategoria
          ),
        };
      })
      .sort((a, b) => b.montoMes - a.montoMes || b.totalAnio - a.totalAnio);
  }, [resPer, resAnio, res2025, filtros.tipoPeriodo, filtros.mes, mesFin]);

  // Agrupación exacta según los 6 grupos de la plantilla
  const porGrupoPlantilla = useMemo(() => {
    const map = new Map<
      GrupoEquipoPlantilla,
      { grupo: GrupoEquipoPlantilla; ajuste2025: number; montoMes: number; totalAnio: number; cantidad: number }
    >();
    GRUPOS_EQUIPO_PLANTILLA.forEach((g) =>
      map.set(g, { grupo: g, ajuste2025: 0, montoMes: 0, totalAnio: 0, cantidad: 0 })
    );
    equipos.forEach((eq) => {
      const entry = map.get(eq.grupo)!;
      entry.ajuste2025 += eq.ajuste2025;
      entry.montoMes += eq.montoMes;
      entry.totalAnio += eq.totalAnio;
      if (Math.abs(eq.montoMes) > 0.01) entry.cantidad += 1;
    });
    return GRUPOS_EQUIPO_PLANTILLA.map((g) => map.get(g)!);
  }, [equipos]);

  const gruas = useMemo(() => equipos.filter((e) => e.esGrua), [equipos]);
  const otrosEquipos = useMemo(() => equipos.filter((e) => !e.esGrua), [equipos]);

  const totalGruasMes = gruas.reduce((s, g) => s + g.montoMes, 0);
  const totalGruasAnio = gruas.reduce((s, g) => s + g.totalAnio, 0);
  const gruasActivas = gruas.filter((g) => Math.abs(g.montoMes) > 0.01).length;

  const showDecimals = Boolean(filtros.mostrarDecimales);
  const flotaNeto = resPer?.totalGeneralUsd || 0;
  const reclasifNic16 = resPer?.reclasificacionNic16Usd || 0;
  const flotaBruto = Math.round((flotaNeto + reclasifNic16) * 100) / 100;

  const equiposReclasifPeriodo = useMemo(() => {
    const meses = resPer?.mesesConsultados || [];
    const out: Array<{
      mes: number;
      cuentaAux: string;
      nombre: string;
      esGrua: boolean;
      montoUsd: number;
    }> = [];
    for (const m of meses) {
      const mMap = reclasifMap.get(m);
      if (!mMap) continue;
      for (const [ctaUpper, item] of mMap.entries()) {
        const proj = capexPer?.porProyecto.find(
          (p) => p.cuentaAux.trim().toUpperCase() === ctaUpper
        );
        const montoMes = Math.round((proj?.porMes?.[m] || 0) * 100) / 100;
        const nombre = item.descripcion || proj?.nombre || item.cuenta_aux;
        out.push({
          mes: m,
          cuentaAux: item.cuenta_aux,
          nombre,
          esGrua: esCuentaGrua(item.cuenta_aux, nombre),
          montoUsd: montoMes,
        });
      }
    }
    return out.sort((a, b) => b.montoUsd - a.montoUsd);
  }, [resPer, capexPer, reclasifMap]);

  const gruasReclasifUsd = useMemo(
    () =>
      Math.round(
        equiposReclasifPeriodo
          .filter((e) => e.esGrua)
          .reduce((s, e) => s + e.montoUsd, 0) * 100
      ) / 100,
    [equiposReclasifPeriodo]
  );

  const gruasBrutoMes = Math.round((totalGruasMes + gruasReclasifUsd) * 100) / 100;

  const equipoMayorVar = useMemo(() => {
    return [...equipos].sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff))[0] || null;
  }, [equipos]);

  const sinDatosPeriodo =
    Math.abs(resPer?.totalGeneralUsd || 0) < 0.01 &&
    filtros.anio === 2026 &&
    filtros.tipoPeriodo === 'mes' &&
    filtros.mes >= 11;

  const serie = resAnio?.serieMensual || [];
  const maxMes = Math.max(...serie.map((s) => s.totalConAjusteUsd), 1);

  return (
    <div className="space-y-5">
      {/* Encabezado */}
      <div className="bg-white border border-slate-200/90 rounded-2xl p-4 sm:p-5 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-sky-50 text-sky-700 flex items-center justify-center">
            <Truck className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg sm:text-xl font-extrabold text-[#020C54]">
                Mantenimiento de Flota · OPEX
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
              Incluye MOD de equipos móviles (D24) · Doble clic en cualquier total abre el Explorador de Detalle
            </p>
          </div>
        </div>

        {/* Sub-pestañas §8 */}
        <div className="flex flex-wrap items-center gap-1 bg-slate-100 p-1 rounded-xl">
          {[
            { id: 'general' as const, label: 'Evolución y Top 10' },
            { id: 'gruas' as const, label: 'Grúas' },
            { id: 'otros' as const, label: 'Otros equipos' },
            { id: 'mod' as const, label: 'Mano de obra (MOD)' },
            { id: 'mat_serv' as const, label: 'Materiales y servicios' },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setSubTab(t.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                subTab === t.id
                  ? 'bg-[#020C54] text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="bg-rose-50 border border-rose-200 rounded-xl p-3.5 text-xs text-rose-800 font-semibold">
          {error}
        </div>
      )}

      {/* 3 tarjetas resumen */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div
          onDoubleClick={() =>
            !sinDatosPeriodo &&
            abrirExplorador({
              categoria: 'Todas',
              clasificacionOverride: 'opex-flota',
              tituloOrigen: `Mantto. Flota · ${resPer?.periodoLabel || ''}`,
              montoOrigenEsperado: resPer?.totalGeneralUsd || 0,
              incluirAjustes: true,
            })
          }
          className="bg-white rounded-2xl border border-slate-200 border-t-4 border-t-[#002060] p-5 shadow-xs cursor-pointer hover:bg-slate-50/70"
        >
          <span className="text-[11px] font-bold text-slate-400 uppercase">
            Total Flota Neto ({resPer?.periodoLabel || 'Período'})
          </span>
          <div className="font-mono text-2xl font-black text-slate-900 mt-1">
            {loading
              ? '...'
              : sinDatosPeriodo
              ? PENDIENTE_DE_CARGA
              : formatUSDVE(flotaNeto, showDecimals)}
          </div>
          {reclasifNic16 > 0 && !loading && (
            <div className="text-[11px] text-slate-500 mt-1 font-mono">
              Bruto {formatUSDVE(flotaBruto, showDecimals)} − NIC 16 {formatUSDVE(reclasifNic16, showDecimals)}
            </div>
          )}
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 border-t-4 border-t-[#156082] p-5 shadow-xs">
          <span className="text-[11px] font-bold text-slate-400 uppercase">
            Total Acumulado {filtros.anio}
          </span>
          <div className="font-mono text-2xl font-black text-slate-900 mt-1">
            {loading ? '...' : formatUSDVE(resAnio?.totalGeneralUsd || 0, showDecimals)}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 border-t-4 border-t-sky-500 p-5 shadow-xs">
          <span className="text-[11px] font-bold text-slate-400 uppercase">
            Equipo con Mayor Variación
          </span>
          <div className="font-mono text-2xl font-black text-slate-900 mt-1">
            {loading
              ? '...'
              : sinDatosPeriodo
              ? PENDIENTE_DE_CARGA
              : formatUSDVE(equipoMayorVar?.montoMes || 0, showDecimals)}
          </div>
          <div className="text-[11px] text-slate-600 font-semibold mt-1 truncate">
            {equipoMayorVar
              ? `${equipoMayorVar.cuentaAux} · ${equipoMayorVar.nombre}`
              : 'Sin datos'}
          </div>
        </div>
      </div>

      {/* Conciliación NIC 16 en Flota (Flota bruto - Reclasificación = Flota neto) */}
      {reclasifNic16 > 0 && !loading && (
        <div className="bg-cyan-50/50 border border-cyan-200 rounded-2xl p-4 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-extrabold text-cyan-950 uppercase tracking-wide">
              Conciliación NIC 16 · Flota → CAPEX ({equiposReclasifPeriodo.length} equipo-meses)
            </span>
            <div className="flex flex-wrap items-center gap-3 font-mono font-bold text-slate-800">
              <span>Flota bruto: {formatUSDVE(flotaBruto, showDecimals)}</span>
              <span className="text-amber-800">− NIC 16: {formatUSDVE(reclasifNic16, showDecimals)}</span>
              <span className="text-[#002060]">= Flota neto: {formatUSDVE(flotaNeto, showDecimals)}</span>
            </div>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {equiposReclasifPeriodo.map((eq) => (
              <span
                key={`${eq.mes}-${eq.cuentaAux}`}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white border border-cyan-200 text-[11px] font-mono text-slate-700"
                title={eq.nombre}
              >
                <span className="font-bold text-cyan-900">{eq.cuentaAux}</span>
                <span>({formatUSDVE(eq.montoUsd, showDecimals)})</span>
              </span>
            ))}
          </div>
        </div>
      )}

      {/* SUB-VISTA 1: Evolución, 6 Grupos Plantilla y Top 10 */}
      {subTab === 'general' && (
        <div className="space-y-5">
          {/* Evolutivo mensual */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3">
            <h3 className="text-sm font-bold text-slate-900">
              Evolutivo Mensual Equipos Móviles ({filtros.anio})
            </h3>
            <div className="h-40 flex items-end gap-2 border-b border-slate-200 pb-2 px-1">
              {serie.map((s) => {
                const sd =
                  Math.abs(s.totalConAjusteUsd) < 0.01 &&
                  filtros.anio === 2026 &&
                  s.mes >= 11;
                const h = sd
                  ? 4
                  : Math.max(
                      4,
                      Math.round((s.totalConAjusteUsd / maxMes) * 100)
                    );
                return (
                  <div
                    key={s.mes}
                    className="flex-1 flex flex-col items-center h-full justify-end gap-1"
                    title={
                      sd
                        ? `${s.mesNombre}: ${PENDIENTE_DE_CARGA}`
                        : `${s.mesNombre}: ${formatUSDVE(s.totalConAjusteUsd, false)}`
                    }
                  >
                    <div
                      className={`w-full rounded-t ${
                        sd ? 'bg-slate-200' : 'bg-[#156082]'
                      }`}
                      style={{ height: `${h}%` }}
                    />
                    <span className="text-[10px] font-bold text-slate-600">
                      {s.mesCorto}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Tabla por los 6 grupos exactos de la plantilla */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
              <div className="p-4 border-b border-slate-100">
                <h3 className="text-sm font-bold text-slate-900">
                  Resumen por Tipo de Equipo (Grupos de Plantilla)
                </h3>
              </div>
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-[#002060] text-white text-[11px] uppercase">
                  <tr>
                    <th className="py-2.5 px-3">Tipo de Equipo</th>
                    <th className="py-2.5 px-3 text-right">Ajuste 2025</th>
                    <th className="py-2.5 px-3 text-right">Período</th>
                    <th className="py-2.5 px-3 text-right">Total {filtros.anio}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {porGrupoPlantilla.map((g) => (
                    <tr key={g.grupo} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-3 font-semibold text-slate-800">
                        {g.grupo}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                        {formatUSDVE(g.ajuste2025, false)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-bold tabular-nums">
                        {sinDatosPeriodo
                          ? PENDIENTE_DE_CARGA
                          : formatUSDVE(g.montoMes, false)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-bold tabular-nums bg-slate-50">
                        {formatUSDVE(g.totalAnio, false)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Top 10 equipos por costo */}
            <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-2.5">
              <h3 className="text-sm font-bold text-slate-900">
                Top 10 Equipos con Mayor Gasto
              </h3>
              {equipos.slice(0, 10).map((e, idx) => (
                <div
                  key={e.cuentaAux}
                  onDoubleClick={() =>
                    !sinDatosPeriodo &&
                    abrirExplorador({
                      categoria: 'Todas',
                      clasificacionOverride: 'opex-flota',
                      tituloOrigen: `${e.cuentaAux} · ${e.nombre}`,
                      montoOrigenEsperado: e.montoMes,
                      filtroProyectoCuenta: e.cuentaAux,
                      incluirAjustes: true,
                    })
                  }
                  className="flex items-center justify-between gap-2 p-2 rounded-xl border border-slate-100 hover:bg-blue-50/40 cursor-pointer text-xs"
                >
                  <div className="min-w-0">
                    <span className="font-mono text-[10px] text-slate-400 mr-1.5">
                      #{idx + 1}
                    </span>
                    <span className="font-mono font-bold text-blue-700 mr-1.5">
                      {e.cuentaAux}
                    </span>
                    <span className="font-semibold text-slate-800">
                      {e.nombre}
                    </span>
                  </div>
                  <span className="font-mono font-bold text-slate-900 shrink-0">
                    {sinDatosPeriodo
                      ? PENDIENTE_DE_CARGA
                      : formatUSDVE(e.montoMes, false)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* SUB-VISTA 2: Grúas (Lámina 10) */}
      {subTab === 'gruas' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-white rounded-2xl border border-slate-200 p-4">
              <span className="text-[11px] font-bold text-slate-400 uppercase">
                Total Grúas Neto (Período)
              </span>
              <div className="font-mono text-xl font-black text-slate-900 mt-1">
                {sinDatosPeriodo
                  ? PENDIENTE_DE_CARGA
                  : formatUSDVE(totalGruasMes, showDecimals)}
              </div>
              {gruasReclasifUsd > 0 && (
                <div className="text-[10px] text-slate-500 font-mono mt-0.5">
                  Bruto {formatUSDVE(gruasBrutoMes, showDecimals)} − NIC 16 {formatUSDVE(gruasReclasifUsd, showDecimals)}
                </div>
              )}
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-4">
              <span className="text-[11px] font-bold text-slate-400 uppercase">
                Acumulado {filtros.anio}
              </span>
              <div className="font-mono text-xl font-black text-slate-900 mt-1">
                {formatUSDVE(totalGruasAnio, false)}
              </div>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-4">
              <span className="text-[11px] font-bold text-slate-400 uppercase">
                Grúa Mayor Gasto
              </span>
              <div className="font-mono text-xl font-black text-slate-900 mt-1">
                {sinDatosPeriodo
                  ? PENDIENTE_DE_CARGA
                  : formatUSDVE(gruas[0]?.montoMes || 0, false)}
              </div>
              <div className="text-[11px] text-slate-500 truncate">
                {gruas[0]?.nombre || '—'}
              </div>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-4">
              <span className="text-[11px] font-bold text-slate-400 uppercase">
                Grúas Activas
              </span>
              <div className="font-mono text-xl font-black text-slate-900 mt-1">
                {gruasActivas} / {gruas.length}
              </div>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="p-4 border-b border-slate-100">
              <h3 className="text-sm font-bold text-slate-900">
                Detalle de Grúas ({gruas.length}) · Doble clic en monto abre Explorador
              </h3>
            </div>
            <div className="overflow-x-auto max-h-[460px]">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="sticky top-0 bg-[#002060] text-white text-[11px] uppercase">
                  <tr>
                    <th className="py-2.5 px-3">Cta. Auxiliar</th>
                    <th className="py-2.5 px-3">Grúa</th>
                    <th className="py-2.5 px-3 text-right">Período</th>
                    <th className="py-2.5 px-3 text-right">Var. vs Mes Ant.</th>
                    <th className="py-2.5 px-3 text-right bg-[#001747]">
                      Total {filtros.anio}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {gruas.map((g) => {
                    const vInfo =
                      g.varPct !== null && Math.abs(g.varPct) >= 0.05
                        ? formatVariacionVE(g.varPct, 1)
                        : null;
                    return (
                      <tr key={g.cuentaAux} className="hover:bg-slate-50/70">
                        <td className="py-2.5 px-3 font-mono font-bold">
                          {g.cuentaAux}
                        </td>
                        <td className="py-2.5 px-3">{g.nombre}</td>
                        <td
                          onDoubleClick={() =>
                            !sinDatosPeriodo &&
                            abrirExplorador({
                              categoria: 'Todas',
                              clasificacionOverride: 'opex-flota',
                              tituloOrigen: `${g.cuentaAux} · ${g.nombre}`,
                              montoOrigenEsperado: g.montoMes,
                              filtroProyectoCuenta: g.cuentaAux,
                              incluirAjustes: true,
                            })
                          }
                          className="py-2.5 px-3 text-right font-mono font-bold cursor-pointer hover:bg-blue-50"
                        >
                          {sinDatosPeriodo
                            ? PENDIENTE_DE_CARGA
                            : formatUSDVE(g.montoMes, false)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono">
                          {vInfo ? (
                            <span
                              className={`inline-flex items-center gap-0.5 font-bold ${
                                vInfo.direccion === 'sube' ? 'text-emerald-600' : 'text-rose-600'
                              }`}
                            >
                              {vInfo.direccion === 'sube' ? <TrendingUp className="w-3 h-3" /> : vInfo.direccion === 'baja' ? <TrendingDown className="w-3 h-3" /> : null}
                              <span>{vInfo.texto}</span>
                            </span>
                          ) : (
                            <span className="text-slate-400">0,0 %</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono font-bold bg-slate-50">
                          {formatUSDVE(g.totalAnio, false)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* SUB-VISTA 3: Otros equipos */}
      {subTab === 'otros' && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="p-4 border-b border-slate-100">
            <h3 className="text-sm font-bold text-slate-900">
              Otros Equipos Móviles ({otrosEquipos.length})
            </h3>
          </div>
          <div className="overflow-x-auto max-h-[500px]">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="sticky top-0 bg-[#002060] text-white text-[11px] uppercase">
                <tr>
                  <th className="py-2.5 px-3">Cta. Auxiliar</th>
                  <th className="py-2.5 px-3">Equipo</th>
                  <th className="py-2.5 px-3">Grupo Plantilla</th>
                  <th className="py-2.5 px-3 text-right">Período</th>
                  <th className="py-2.5 px-3 text-right bg-[#001747]">
                    Total {filtros.anio}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {otrosEquipos.map((e) => (
                  <tr key={e.cuentaAux} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-3 font-mono font-bold">
                      {e.cuentaAux}
                    </td>
                    <td className="py-2.5 px-3">{e.nombre}</td>
                    <td className="py-2.5 px-3 text-[11px] text-slate-600">
                      {e.grupo}
                    </td>
                    <td
                      onDoubleClick={() =>
                        !sinDatosPeriodo &&
                        abrirExplorador({
                          categoria: 'Todas',
                          clasificacionOverride: 'opex-flota',
                          tituloOrigen: `${e.cuentaAux} · ${e.nombre}`,
                          montoOrigenEsperado: e.montoMes,
                          filtroProyectoCuenta: e.cuentaAux,
                          incluirAjustes: true,
                        })
                      }
                      className="py-2.5 px-3 text-right font-mono font-bold cursor-pointer hover:bg-blue-50"
                    >
                      {sinDatosPeriodo
                        ? PENDIENTE_DE_CARGA
                        : formatUSDVE(e.montoMes, false)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-bold bg-slate-50">
                      {formatUSDVE(e.totalAnio, false)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SUB-VISTA 4: Mano de Obra Directa (MOD) - Master ene–jun / ECO jul+ */}
      {subTab === 'mod' && (
        <div className="space-y-4">
          {modFlota?.nota && (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-3.5 text-xs text-amber-900 flex items-center gap-2">
              <HardHat className="w-4 h-4 text-amber-600 shrink-0" />
              <span>{modFlota.nota}</span>
            </div>
          )}

          {modFlota?.pendienteCarga && (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 text-xs text-amber-900 flex items-center justify-between gap-2">
              <span className="font-semibold">
                {PENDIENTE_DE_CARGA}: ECO no registra horas hombre ni nómina de Flota en el período seleccionado (se muestra 0,00 sin estimar).
              </span>
            </div>
          )}

          {modFlota?.disponible && (
            <>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="bg-white rounded-2xl border border-slate-200 p-4">
                  <span className="text-[11px] font-bold text-slate-400 uppercase">
                    Nº de Trabajadores
                  </span>
                  <div className="font-mono text-2xl font-black text-slate-900 mt-1">
                    {formatNumeroVE(modFlota.totalTrabajadores, 0)}
                  </div>
                </div>
                <div className="bg-white rounded-2xl border border-slate-200 p-4">
                  <span className="text-[11px] font-bold text-slate-400 uppercase">
                    Horas Hombre Totales (HH)
                  </span>
                  <div className="font-mono text-2xl font-black text-slate-900 mt-1">
                    {formatNumeroVE(modFlota.totalHoras, 1)}
                  </div>
                </div>
                <div className="bg-white rounded-2xl border border-slate-200 p-4">
                  <span className="text-[11px] font-bold text-slate-400 uppercase">
                    Costo Total MOD
                  </span>
                  <div className="font-mono text-2xl font-black text-slate-900 mt-1">
                    {formatUSDVE(modFlota.totalCostoUsd, false)}
                  </div>
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
                <div className="p-4 border-b border-slate-100">
                  <h3 className="text-sm font-bold text-slate-900">
                    MOD por Tipo de Equipo ({filtros.anio <= 2026 && mesFin <= 6 && filtros.tipoPeriodo === 'mes' ? 'Master Oficial' : 'ECO · Horas Hombre'})
                  </h3>
                </div>
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="bg-[#002060] text-white text-[11px] uppercase">
                    <tr>
                      <th className="py-2.5 px-3">Tipo de Equipo</th>
                      <th className="py-2.5 px-3 text-right">Cant. Trabajadores</th>
                      <th className="py-2.5 px-3 text-right">Total HH</th>
                      <th className="py-2.5 px-3 text-right">Tarifa Prom. ($/HR)</th>
                      <th className="py-2.5 px-3 text-right">Costo Total MOD ($)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {modFlota.porGrupo.map((g) => (
                      <tr key={g.grupo} className="hover:bg-slate-50/70">
                        <td className="py-2.5 px-3 font-semibold text-slate-800">
                          {g.grupo}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono">
                          {formatNumeroVE(g.trabajadores, 0)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono">
                          {formatNumeroVE(g.horas, 1)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono">
                          {formatUSDVE(g.tarifaPromedio, true)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono font-bold">
                          {formatUSDVE(g.costoUsd, false)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {modFlota.porSemana.length > 0 && (
                <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-2">
                  <h3 className="text-sm font-bold text-slate-900">
                    Evolutivo MOD por Semana
                  </h3>
                  <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2">
                    {modFlota.porSemana.map((s) => (
                      <div
                        key={s.semana}
                        className="p-2.5 rounded-xl border border-slate-200 bg-slate-50 text-xs"
                      >
                        <div className="font-bold text-slate-600">{s.etiqueta}</div>
                        <div className="font-mono font-black text-slate-900 mt-0.5">
                          {formatUSDVE(s.costoUsd, false)}
                        </div>
                        <div className="text-[10px] text-slate-500 font-mono">
                          {formatNumeroVE(s.horas, 0)} HH
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* SUB-VISTA 5: Materiales y Servicios (Lámina 7) */}
      {subTab === 'mat_serv' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {[
            {
              titulo: 'Materiales Directos · Top Voces de Gasto',
              cat: 'Materiales Directos' as const,
              data: vocesMat,
              icon: Layers,
            },
            {
              titulo: 'Servicios Directos · Top Voces de Gasto',
              cat: 'Servicios Directos' as const,
              data: vocesServ,
              icon: Wrench,
            },
          ].map((blk) => (
            <div
              key={blk.cat}
              className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-2.5"
            >
              <h3 className="text-sm font-bold text-slate-900">{blk.titulo}</h3>
              {(blk.data?.nodos || []).slice(0, 12).map((n) => (
                <div
                  key={n.id}
                  onDoubleClick={() =>
                    abrirExplorador({
                      categoria: blk.cat,
                      clasificacionOverride: 'opex-flota',
                      tituloOrigen: `Flota · ${n.titulo}`,
                      montoOrigenEsperado: n.totalUsd,
                      agruparPor: 'voz_gasto',
                    })
                  }
                  className="flex items-center justify-between p-2.5 rounded-xl border border-slate-100 hover:bg-blue-50/40 cursor-pointer text-xs"
                >
                  <span className="font-semibold text-slate-800 truncate">
                    {n.titulo}
                  </span>
                  <span className="font-mono font-bold text-slate-900 shrink-0">
                    {formatUSDVE(n.totalUsd, false)} ({formatPorcentajeVE(n.porcentaje, 1)})
                  </span>
                </div>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
