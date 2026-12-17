import React, { useEffect, useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Clock,
  HardHat,
  Layers,
  Lock,
  Search,
  TrendingDown,
  TrendingUp,
  Truck,
  Wrench,
  AlertTriangle,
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
import {
  SuiteTopHorizontalChart,
  SvgEvolutivoLineChart,
} from './InternosSuiteCharts';
import {
  MESES_CORTOS_SUITE,
  MESES_NOMBRES_SUITE,
  SuiteKpiCard,
  construirParetoVocesMatrix,
} from './InternosSuiteShared';
import TopVocesParetoTable, { ParetoSectionCutoffs } from '../daniela/TopVocesParetoTable';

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
  const [detalleTodas, setDetalleTodas] = useState<ExploradorResultado | null>(null);
  const [modFlota, setModFlota] = useState<ModFlotaResultado | null>(null);
  const [capexPer, setCapexPer] = useState<ResultadoCostosCentral | null>(null);
  const [reclasifMap, setReclasifMap] = useState<
    Map<number, Map<string, ReclasifNic16Item>>
  >(new Map());
  const [matrizBusqueda, setMatrizBusqueda] = useState('');
  const [matrizSoloMes, setMatrizSoloMes] = useState(false);
  const [expandedGrupos, setExpandedGrupos] = useState<Set<string>>(new Set());
  const [gruasModo, setGruasModo] = useState<'top7var' | 'todas'>('top7var');
  const [gruasBusqueda, setGruasBusqueda] = useState('');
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
      getDetalleExplorador({
        filtros: pPer,
        categoria: 'Todas',
        agruparPor: 'voz_gasto',
        incluirAjustes: true,
      }),
      getModFlotaOficial(filtros.anio, mesesConsultados),
      getCostos(filtrosGlobalesAParametros(filtros, { clasificacion: 'internos-capex' })),
      cargarReclasifNic16Anio(filtros.anio),
    ])
      .then(([rP, rA, r25, vM, vS, dT, mF, cP, rMap]) => {
        if (!active) return;
        setResPer(rP);
        setResAnio(rA);
        setRes2025(r25);
        setVocesMat(vM);
        setVocesServ(vS);
        setDetalleTodas(dT);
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
  const mesActual = filtros.tipoPeriodo === 'mes' ? filtros.mes : mesFin;
  const mesAnt = mesActual > 1 ? mesActual - 1 : null;
  const currMesNombre = MESES_NOMBRES_SUITE[mesActual - 1] || `Mes ${mesActual}`;
  const prevMesNombre = mesAnt ? MESES_NOMBRES_SUITE[mesAnt - 1] : null;

  const flotaMesCorte = useMemo(() => {
    const s = serie.find((x) => x.mes === mesFin);
    return s ? Math.round(s.totalConAjusteUsd * 100) / 100 : flotaNeto;
  }, [serie, mesFin, flotaNeto]);

  const prevFlotaMes = useMemo(() => {
    if (!mesAnt) return null;
    const s = serie.find((x) => x.mes === mesAnt);
    return s ? Math.round(s.totalConAjusteUsd * 100) / 100 : null;
  }, [mesAnt, serie]);

  const flotaPctVsPrev = calcVariacionPct(flotaMesCorte, prevFlotaMes);

  const flotaAnioNeto = Math.round((resAnio?.totalGeneralUsd || 0) * 100) / 100;
  const reclasifAnioUsd = Math.round((resAnio?.reclasificacionNic16Usd || 0) * 100) / 100;
  const flotaAnioBruto = Math.round((flotaAnioNeto + reclasifAnioUsd) * 100) / 100;

  // Serie Grúas vs Otros Equipos mes a mes
  const serieGruasVsOtros = useMemo(() => {
    const map = new Map<number, { gruas: number; otros: number }>();
    for (let m = 1; m <= mesFin; m++) map.set(m, { gruas: 0, otros: 0 });
    for (const eq of equipos) {
      for (let m = 1; m <= mesFin; m++) {
        const val = eq.porMes[m] || 0;
        const entry = map.get(m)!;
        if (eq.esGrua) entry.gruas += val;
        else entry.otros += val;
      }
    }
    return Array.from({ length: mesFin }, (_, i) => {
      const m = i + 1;
      const e = map.get(m)!;
      return {
        mes: m,
        mesCorto: MESES_CORTOS_SUITE[i] || `M${m}`,
        gruas: Math.round(e.gruas * 100) / 100,
        otros: Math.round(e.otros * 100) / 100,
      };
    });
  }, [equipos, mesFin]);

  // Matriz mensual por los 6 grupos plantilla + equipos hijos + reclasificación NIC 16
  const porGrupoMensual = useMemo(() => {
    const map = new Map<
      GrupoEquipoPlantilla,
      {
        grupo: GrupoEquipoPlantilla;
        equipos: typeof equipos;
        porMes: Record<number, number>;
        montoMes: number;
        montoAnt: number;
        totalAnio: number;
        reclasifPeriodoUsd: number;
      }
    >();
    GRUPOS_EQUIPO_PLANTILLA.forEach((g) =>
      map.set(g, {
        grupo: g,
        equipos: [],
        porMes: {},
        montoMes: 0,
        montoAnt: 0,
        totalAnio: 0,
        reclasifPeriodoUsd: 0,
      })
    );
    for (const eq of equipos) {
      const entry = map.get(eq.grupo)!;
      entry.equipos.push(eq);
      entry.montoMes += eq.montoMes;
      entry.montoAnt += eq.montoAnt || 0;
      entry.totalAnio += eq.totalAnio;
      for (let m = 1; m <= mesFin; m++) {
        entry.porMes[m] = (entry.porMes[m] || 0) + (eq.porMes[m] || 0);
      }
    }
    for (const rec of equiposReclasifPeriodo) {
      const g = clasificarTipoEquipoPlantilla(null, rec.nombre, rec.cuentaAux);
      const entry = map.get(g);
      if (entry) entry.reclasifPeriodoUsd += rec.montoUsd;
    }
    return GRUPOS_EQUIPO_PLANTILLA.map((g) => map.get(g)!).sort(
      (a, b) => b.montoMes - a.montoMes || b.totalAnio - a.totalAnio
    );
  }, [equipos, mesFin, equiposReclasifPeriodo]);

  const grupoMayorVar = useMemo(() => {
    return [...porGrupoMensual]
      .filter((g) => g.montoMes > 0 || g.montoAnt > 0)
      .sort((a, b) => Math.abs(b.montoMes - b.montoAnt) - Math.abs(a.montoMes - a.montoAnt))[0] || null;
  }, [porGrupoMensual]);

  const reclasifTotalPorMes = useMemo(() => {
    const out: Record<number, number> = {};
    for (const s of serie) {
      out[s.mes] = s.reclasificacionNic16Usd || 0;
    }
    return out;
  }, [serie]);

  const reclasifGruasPeriodo = useMemo(
    () => equiposReclasifPeriodo.filter((e) => e.esGrua),
    [equiposReclasifPeriodo]
  );

  const gruasMod = useMemo(
    () =>
      modFlota?.porGrupo.find(
        (g) =>
          g.grupo.toLowerCase().includes('grúa') ||
          g.grupo.toLowerCase().includes('grua')
      ) || null,
    [modFlota]
  );

  const gruasMesCorte = useMemo(() => {
    const s = serieGruasVsOtros.find((x) => x.mes === mesFin);
    return s ? s.gruas : totalGruasMes;
  }, [serieGruasVsOtros, mesFin, totalGruasMes]);

  const gruasPrevMes = useMemo(() => {
    if (!mesAnt) return null;
    const s = serieGruasVsOtros.find((x) => x.mes === mesAnt);
    return s ? s.gruas : null;
  }, [mesAnt, serieGruasVsOtros]);

  const gruasPctVsPrev = calcVariacionPct(gruasMesCorte, gruasPrevMes);

  const gruasListaTabla = useMemo(() => {
    const q = gruasBusqueda.trim().toLowerCase();
    const filtradas = q
      ? gruas.filter(
          (g) =>
            g.cuentaAux.toLowerCase().includes(q) ||
            g.nombre.toLowerCase().includes(q)
        )
      : gruas;
    if (gruasModo === 'top7var') {
      return [...filtradas]
        .sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff))
        .slice(0, 7);
    }
    return [...filtradas].sort(
      (a, b) => b.montoMes - a.montoMes || b.totalAnio - a.totalAnio
    );
  }, [gruas, gruasBusqueda, gruasModo]);

  // Matriz Pareto Top Voces de Gasto por los 6 grupos de equipo
  const paretoFlota = useMemo(() => {
    const regs = detalleTodas?.registrosFuentePlanos || [];
    return construirParetoVocesMatrix({
      registros: regs,
      titulo: 'TOP VOCES DE GASTO | MANTTO. ACTIVOS PRODUCTIVOS (OPEX)',
      subtitulo: `Top categorías de equipo + Otros · Cuadre oficial D33/D34 (${resPer?.periodoLabel || ''})`,
      mesKey: String(mesActual),
      mesNombre: resPer?.periodoLabel || currMesNombre,
      ano: filtros.anio,
      maxCols: 6,
      columnResolver: (r) => {
        const g = clasificarTipoEquipoPlantilla(r.tipoEquipo, r.proyectoNombre, r.cuentaAux);
        return {
          key: g,
          label: g.toUpperCase(),
          fullLabel: g,
        };
      },
    });
  }, [detalleTodas, resPer?.periodoLabel, mesActual, currMesNombre, filtros.anio]);

  return (
    <div className="space-y-5">
      {/* Encabezado estilo Suite Anterior */}
      <div className="bg-white border border-slate-200/90 rounded-2xl p-4 sm:p-5 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-[#0f2952] text-white flex items-center justify-center">
            <Truck className="w-5 h-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base sm:text-lg font-black uppercase tracking-tight text-[#020C54]">
                MANTTO ACTIVOS PRODUCTIVOS (OPEX) · {resPer?.periodoLabel || filtros.anio}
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
              {reclasifNic16 > 0 && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-cyan-50 text-cyan-800 border border-cyan-200 font-mono">
                  −{formatUSDVE(reclasifNic16, false)} CAPEX ({equiposReclasifPeriodo.length} eq.)
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500">
              Desglose por categoría de flota · Descuento automático NIC 16 + MOD ECO · Doble clic abre Explorador
            </p>
          </div>
        </div>

        {/* Sub-pestañas */}
        <div className="flex flex-wrap items-center gap-1 bg-slate-100 p-1 rounded-xl">
          {[
            { id: 'general' as const, label: 'General' },
            { id: 'gruas' as const, label: `Control Grúas (${gruas.length})` },
            { id: 'otros' as const, label: 'Otros equipos' },
            { id: 'mod' as const, label: 'MOD' },
            { id: 'mat_serv' as const, label: 'Mat. y Serv.' },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setSubTab(t.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                subTab === t.id
                  ? 'bg-[#0f2952] text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t.label}
            </button>
          ))}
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

      {subTab !== 'gruas' && (
        <>
          {/* 5 KPIs estilo Suite Anterior */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <SuiteKpiCard
          variant="navy"
          title={`TOTAL ${currMesNombre.toUpperCase()} ${filtros.anio}`}
          mainValue={
            loading ? '...' : sinDatosPeriodo ? PENDIENTE_DE_CARGA : formatUSDVE(flotaMesCorte, showDecimals)
          }
          pct={flotaPctVsPrev}
          prevText={prevFlotaMes !== null && prevMesNombre ? `vs ${prevMesNombre} (${formatUSDVE(prevFlotaMes, false)})` : null}
          onDoubleClick={() =>
            !sinDatosPeriodo &&
            abrirExplorador({
              categoria: 'Todas',
              clasificacionOverride: 'opex-flota',
              tituloOrigen: `Mantto. Flota · ${resPer?.periodoLabel || ''}`,
              montoOrigenEsperado: flotaNeto,
              incluirAjustes: true,
            })
          }
        />

        <SuiteKpiCard
          variant="navy"
          title={`TOTAL ACUMULADO ${filtros.anio}`}
          mainValue={loading ? '...' : formatUSDVE(flotaAnioNeto, showDecimals)}
          subtitle={`Ene – ${MESES_NOMBRES_SUITE[mesFin - 1] || ''} ${filtros.anio}`}
        />

        <SuiteKpiCard
          variant="navy"
          title={`MAYOR VARIACIÓN ${currMesNombre.toUpperCase()}`}
          mainValue={loading ? '...' : sinDatosPeriodo ? PENDIENTE_DE_CARGA : grupoMayorVar?.grupo || '—'}
          pct={
            grupoMayorVar
              ? calcVariacionPct(grupoMayorVar.montoMes, grupoMayorVar.montoAnt)
              : null
          }
          prevText={
            grupoMayorVar && prevMesNombre
              ? `${formatUSDVE(grupoMayorVar.montoMes, false)} vs ${prevMesNombre}`
              : null
          }
        />

        <SuiteKpiCard
          variant="navy"
          title="HH MANTTO ACTIVOS (OPEX)"
          mainValue={
            loading
              ? '...'
              : modFlota?.disponible
              ? `${formatNumeroVE(modFlota.totalHoras, 0)} Hrs`
              : PENDIENTE_DE_CARGA
          }
          subtitle={
            modFlota?.disponible
              ? `${formatNumeroVE(modFlota.totalTrabajadores, 0)} trabajadores máx.`
              : 'Sin registros ECO'
          }
        />

        <SuiteKpiCard
          variant="navy"
          title="COSTO TOTAL MOD"
          mainValue={
            loading
              ? '...'
              : modFlota?.disponible
              ? formatUSDVE(modFlota.totalCostoUsd, showDecimals)
              : PENDIENTE_DE_CARGA
          }
          subtitle={modFlota?.disponible ? 'Mano de obra directa oficial' : 'Sin estimar'}
          onDoubleClick={() =>
            modFlota?.disponible &&
            abrirExplorador({
              categoria: 'Mano de Obra Directa',
              clasificacionOverride: 'opex-flota',
              tituloOrigen: `MOD Flota · ${resPer?.periodoLabel || ''}`,
              montoOrigenEsperado: modFlota.totalCostoUsd,
              incluirAjustes: true,
            })
          }
        />
      </div>

      {/* Strip de Conciliación NIC 16 estilo Suite Anterior */}
      {!loading && (
        <div className="bg-white border border-slate-200 rounded-2xl p-3.5 shadow-xs space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-xs font-extrabold uppercase tracking-wide text-slate-800">
                CONCILIACIÓN {resPer?.periodoLabel?.toUpperCase() || filtros.anio}: SIN RECLASIFICACIÓN VS. CON RECLASIFICACIÓN CAPEX
              </div>
              <div className="text-[11px] text-slate-500">
                Gasto real total de flota antes de mover equipos mayores a CAPEX (NIC 16)
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <div className="px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200">
                <div className="text-[10px] font-bold text-slate-400 uppercase">REAL (SIN RECLASIF.)</div>
                <div className="font-mono font-black text-slate-900">
                  {formatUSDVE(flotaBruto, showDecimals)}{' '}
                  <span className="text-[10px] font-normal text-slate-400">
                    Acum: {formatUSDVE(flotaAnioBruto, false)}
                  </span>
                </div>
              </div>
              <div className="px-3 py-1.5 rounded-xl bg-cyan-50 border border-cyan-200">
                <div className="text-[10px] font-bold text-cyan-800 uppercase">
                  (−) RECLASIF. A CAPEX ({equiposReclasifPeriodo.length} eq.)
                </div>
                <div className="font-mono font-black text-cyan-900">
                  −{formatUSDVE(reclasifNic16, showDecimals)}{' '}
                  <span className="text-[10px] font-normal text-cyan-700">
                    Acum: {formatUSDVE(reclasifAnioUsd, false)}
                  </span>
                </div>
              </div>
              <div className="px-3 py-1.5 rounded-xl bg-slate-100 border border-slate-300">
                <div className="text-[10px] font-bold text-slate-600 uppercase">(=) OPEX NETO (CON RECLASIF.)</div>
                <div className="font-mono font-black text-[#0f2952]">
                  {formatUSDVE(flotaNeto, showDecimals)}{' '}
                  <span className="text-[10px] font-normal text-slate-500">
                    Acum: {formatUSDVE(flotaAnioNeto, false)}
                  </span>
                </div>
              </div>
            </div>
          </div>
          {equiposReclasifPeriodo.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-1 border-t border-slate-100">
              {equiposReclasifPeriodo.map((eq) => (
                <span
                  key={`${eq.mes}-${eq.cuentaAux}`}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-cyan-50/70 border border-cyan-200 text-[11px] font-mono text-slate-700"
                  title={eq.nombre}
                >
                  <span className="font-bold text-cyan-900">{eq.cuentaAux}</span>
                  <span>({formatUSDVE(eq.montoUsd, showDecimals)})</span>
                </span>
              ))}
            </div>
          )}
        </div>
      )}
        </>
      )}

      {/* SUB-VISTA 1: 3 Gráficas + Matriz Mensual + Top Voces Pareto */}
      {subTab === 'general' && (
        <div className="space-y-5">
          {/* 3 columnas: Evolutivo Móviles | Grúas vs Otros | Top 10 Equipos */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
            <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex flex-col justify-between">
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-800">
                  EVOLUTIVO EQUIPOS MÓVILES
                </h3>
                <span className="text-[11px] text-slate-400">OPEX Mensual (USD)</span>
              </div>
              <SvgEvolutivoLineChart
                labels={serie.map((s) => s.mesCorto)}
                showDecimals={showDecimals}
                height={185}
                showPointValues
                areaGradientColor="#156082"
                activeIndex={mesFin - 1}
                series={[
                  {
                    key: 'flotaNeto',
                    label: 'Mantto. Flota neto (OPEX)',
                    color: '#156082',
                    values: serie.map((s) => s.totalConAjusteUsd),
                  },
                ]}
              />
            </div>

            <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex flex-col justify-between">
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-800">
                  EVOLUTIVO: GRÚAS VS OTROS EQUIPOS
                </h3>
              </div>
              <SvgEvolutivoLineChart
                labels={serieGruasVsOtros.map((s) => s.mesCorto)}
                showDecimals={showDecimals}
                height={185}
                activeIndex={mesFin - 1}
                series={[
                  {
                    key: 'gruas',
                    label: 'GRÚAS',
                    color: '#0f2952',
                    values: serieGruasVsOtros.map((s) => s.gruas),
                  },
                  {
                    key: 'otros',
                    label: 'OTROS EQUIPOS',
                    color: '#dc2626',
                    values: serieGruasVsOtros.map((s) => s.otros),
                  },
                ]}
              />
            </div>

            <div className="lg:col-span-4">
              <SuiteTopHorizontalChart
                items={equipos.map((e) => ({
                  cuentaAux: e.cuentaAux,
                  nombre: e.nombre,
                  currUsd: e.montoMes,
                  diff: e.diff,
                  pct: e.varPct,
                }))}
                titleGasto="TOP 10 EQUIPOS MAYOR GASTO"
                titleVariacion="TOP 10 MAYOR VARIACIÓN"
                allowToggle
                limit={10}
                barStyle="compact"
                showDecimals={showDecimals}
                onItemDoubleClick={(it) =>
                  !sinDatosPeriodo &&
                  abrirExplorador({
                    categoria: 'Todas',
                    clasificacionOverride: 'opex-flota',
                    tituloOrigen: `${it.cuentaAux} · ${it.nombre}`,
                    montoOrigenEsperado: it.currUsd,
                    filtroProyectoCuenta: it.cuentaAux,
                    incluirAjustes: true,
                  })
                }
              />
            </div>
          </div>

          {/* Matriz Mensual de Mantto. Activos Productivos (OPEX) */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Matriz Mensual de Mantto. Activos Productivos (OPEX)
                </h3>
                <p className="text-[11px] text-slate-500">
                  Haz clic en cualquier categoría para expandir sus equipos · Doble clic en un equipo abre el Explorador
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={matrizBusqueda}
                    onChange={(e) => setMatrizBusqueda(e.target.value)}
                    placeholder="Buscar categoría o equipo..."
                    className="pl-7 pr-3 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-[#0f2952] w-48"
                  />
                </div>
                <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setMatrizSoloMes(false)}
                    className={`px-2.5 py-1 rounded-md font-bold cursor-pointer ${
                      !matrizSoloMes ? 'bg-[#0f2952] text-white' : 'text-slate-600'
                    }`}
                  >
                    Todas del año
                  </button>
                  <button
                    type="button"
                    onClick={() => setMatrizSoloMes(true)}
                    className={`px-2.5 py-1 rounded-md font-bold cursor-pointer ${
                      matrizSoloMes ? 'bg-[#0f2952] text-white' : 'text-slate-600'
                    }`}
                  >
                    Solo con gasto en {currMesNombre}
                  </button>
                </div>
              </div>
            </div>

            <div className="overflow-x-auto max-h-[520px]">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="sticky top-0 z-10 bg-[#0f2952] text-white text-[11px] uppercase">
                  <tr>
                    <th className="py-2.5 px-3 min-w-[240px]">DESCRIPCIÓN (CATEGORÍA)</th>
                    {Array.from({ length: mesFin }, (_, i) => i + 1).map((m) => (
                      <th
                        key={m}
                        className={`py-2.5 px-2.5 text-right whitespace-nowrap ${
                          m === mesActual ? 'bg-cyan-700 text-white' : ''
                        }`}
                      >
                        {MESES_CORTOS_SUITE[m - 1]}
                      </th>
                    ))}
                    <th className="py-2.5 px-3 text-right bg-[#091b38] whitespace-nowrap">
                      TOTAL {filtros.anio}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {porGrupoMensual
                    .filter((g) => {
                      const q = matrizBusqueda.trim().toLowerCase();
                      const matchGrupo =
                        !q ||
                        g.grupo.toLowerCase().includes(q) ||
                        g.equipos.some(
                          (e) =>
                            e.cuentaAux.toLowerCase().includes(q) ||
                            e.nombre.toLowerCase().includes(q)
                        );
                      if (!matchGrupo) return false;
                      if (matrizSoloMes && Math.abs(g.montoMes) < 0.01) return false;
                      return true;
                    })
                    .map((g) => {
                      const isExpanded =
                        expandedGrupos.has(g.grupo) ||
                        matrizBusqueda.trim().length >= 2;
                      const toggleGrupo = () => {
                        setExpandedGrupos((prev) => {
                          const next = new Set(prev);
                          if (next.has(g.grupo)) next.delete(g.grupo);
                          else next.add(g.grupo);
                          return next;
                        });
                      };
                      const q = matrizBusqueda.trim().toLowerCase();
                      const hijos = g.equipos.filter((e) => {
                        if (matrizSoloMes && Math.abs(e.montoMes) < 0.01) return false;
                        if (!q || g.grupo.toLowerCase().includes(q)) return true;
                        return (
                          e.cuentaAux.toLowerCase().includes(q) ||
                          e.nombre.toLowerCase().includes(q)
                        );
                      });
                      return (
                        <React.Fragment key={g.grupo}>
                          <tr
                            onClick={toggleGrupo}
                            className="hover:bg-slate-50/90 cursor-pointer font-semibold"
                          >
                            <td className="py-2.5 px-3 text-slate-900">
                              <div className="flex items-center justify-between gap-2">
                                <span className="inline-flex items-center gap-1.5">
                                  {isExpanded ? (
                                    <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                  ) : (
                                    <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                  )}
                                  <span>{g.grupo}</span>
                                  <span className="text-[10px] font-normal text-slate-400">
                                    ({g.equipos.length})
                                  </span>
                                </span>
                                {g.reclasifPeriodoUsd > 0 && (
                                  <span className="px-1.5 py-0.5 rounded bg-cyan-50 border border-cyan-200 text-cyan-800 font-mono text-[10px] font-bold shrink-0">
                                    −CAPEX {formatUSDVE(g.reclasifPeriodoUsd, false)}
                                  </span>
                                )}
                              </div>
                            </td>
                            {Array.from({ length: mesFin }, (_, i) => i + 1).map((m) => {
                              const val = g.porMes[m] || 0;
                              return (
                                <td
                                  key={m}
                                  className={`py-2.5 px-2.5 text-right font-mono tabular-nums whitespace-nowrap ${
                                    m === mesActual ? 'bg-cyan-50/40 font-bold text-slate-900' : 'text-slate-700'
                                  }`}
                                >
                                  {Math.abs(val) >= 0.01
                                    ? formatUSDVE(val, showDecimals)
                                    : ''}
                                </td>
                              );
                            })}
                            <td className="py-2.5 px-3 text-right font-mono font-bold tabular-nums bg-slate-50 text-[#0f2952] whitespace-nowrap">
                              {formatUSDVE(g.totalAnio, showDecimals)}
                            </td>
                          </tr>
                          {isExpanded &&
                            hijos.map((eq) => (
                              <tr
                                key={eq.cuentaAux}
                                onDoubleClick={(ev) => {
                                  ev.stopPropagation();
                                  if (sinDatosPeriodo) return;
                                  abrirExplorador({
                                    categoria: 'Todas',
                                    clasificacionOverride: 'opex-flota',
                                    tituloOrigen: `${eq.cuentaAux} · ${eq.nombre}`,
                                    montoOrigenEsperado: eq.montoMes,
                                    filtroProyectoCuenta: eq.cuentaAux,
                                    incluirAjustes: true,
                                  });
                                }}
                                title="Doble clic abre Explorador de Detalle"
                                className="bg-slate-50/50 hover:bg-blue-50/50 cursor-pointer text-[11px]"
                              >
                                <td className="py-1.5 pl-8 pr-3 text-slate-700">
                                  <span className="font-mono font-bold text-blue-800 mr-1.5">
                                    {eq.cuentaAux}
                                  </span>
                                  <span>{eq.nombre}</span>
                                </td>
                                {Array.from({ length: mesFin }, (_, i) => i + 1).map((m) => {
                                  const val = eq.porMes[m] || 0;
                                  return (
                                    <td
                                      key={m}
                                      className={`py-1.5 px-2.5 text-right font-mono tabular-nums whitespace-nowrap ${
                                        m === mesActual ? 'bg-cyan-50/30 font-semibold text-slate-900' : 'text-slate-500'
                                      }`}
                                    >
                                      {Math.abs(val) >= 0.01
                                        ? formatUSDVE(val, showDecimals)
                                        : ''}
                                    </td>
                                  );
                                })}
                                <td className="py-1.5 px-3 text-right font-mono font-semibold tabular-nums text-slate-800 whitespace-nowrap">
                                  {formatUSDVE(eq.totalAnio, showDecimals)}
                                </td>
                              </tr>
                            ))}
                        </React.Fragment>
                      );
                    })}
                </tbody>
                <tfoot className="bg-[#0f2952] text-white font-bold text-xs">
                  <tr>
                    <td className="py-2.5 px-3">TOTAL MANTTO ACTIVOS PRODUCTIVOS (OPEX)</td>
                    {Array.from({ length: mesFin }, (_, i) => i + 1).map((m) => {
                      const totM = porGrupoMensual.reduce((s, g) => s + (g.porMes[m] || 0), 0);
                      return (
                        <td
                          key={m}
                          className={`py-2.5 px-2.5 text-right font-mono tabular-nums whitespace-nowrap ${
                            m === mesActual ? 'bg-cyan-700' : ''
                          }`}
                        >
                          {formatUSDVE(totM, showDecimals)}
                        </td>
                      );
                    })}
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums bg-[#091b38] whitespace-nowrap">
                      {formatUSDVE(flotaAnioNeto, showDecimals)}
                    </td>
                  </tr>
                  {reclasifAnioUsd > 0 && (
                    <tr className="bg-slate-100 text-cyan-900 text-[11px] font-semibold">
                      <td className="py-2 px-3">(−) Equipos reclasificados a CAPEX (descontados)</td>
                      {Array.from({ length: mesFin }, (_, i) => i + 1).map((m) => {
                        const rVal = reclasifTotalPorMes[m] || 0;
                        return (
                          <td key={m} className="py-2 px-2.5 text-right font-mono tabular-nums whitespace-nowrap">
                            {rVal > 0 ? `−${formatUSDVE(rVal, false)}` : '—'}
                          </td>
                        );
                      })}
                      <td className="py-2 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                        −{formatUSDVE(reclasifAnioUsd, false)}
                      </td>
                    </tr>
                  )}
                </tfoot>
              </table>
            </div>
          </div>

          {/* TOP VOCES DE GASTO | MANTTO. ACTIVOS PRODUCTIVOS (OPEX) */}
          {paretoFlota && (
            <TopVocesParetoTable
              matrix={paretoFlota}
              cutoffs={paretoCutoffs}
              onChangeCutoffs={setParetoCutoffs}
              onClickCuenta={(cuentaKey) => {
                if (sinDatosPeriodo || cuentaKey === '__OTROS__') return;
                const grp = porGrupoMensual.find((g) => g.grupo === cuentaKey);
                abrirExplorador({
                  categoria: 'Todas',
                  clasificacionOverride: 'opex-flota',
                  tituloOrigen: `Flota · ${cuentaKey}`,
                  montoOrigenEsperado: grp?.montoMes,
                  incluirAjustes: true,
                });
              }}
              onClickVoz={(voz, _secKey, totalUsd) =>
                !sinDatosPeriodo &&
                abrirExplorador({
                  categoria: 'Todas',
                  clasificacionOverride: 'opex-flota',
                  tituloOrigen: `Flota · Voz: ${voz}`,
                  montoOrigenEsperado: totalUsd,
                  agruparPor: 'voz_gasto',
                  incluirAjustes: true,
                })
              }
            />
          )}
        </div>
      )}

      {/* SUB-VISTA 2: Control Grúas (Diseño Suite Anterior · Lámina 10) */}
      {subTab === 'gruas' && (
        <div className="space-y-5">
          {/* 6 KPIs Control Grúas */}
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
            <SuiteKpiCard
              variant="gruas"
              title={`TOTAL ${currMesNombre.toUpperCase()} ${filtros.anio}`}
              mainValue={
                loading
                  ? '...'
                  : sinDatosPeriodo
                  ? PENDIENTE_DE_CARGA
                  : formatUSDVE(gruasMesCorte, showDecimals)
              }
              pct={gruasPctVsPrev}
              prevText={
                gruasPrevMes !== null && prevMesNombre
                  ? `vs ${prevMesNombre}`
                  : null
              }
              onDoubleClick={() =>
                !sinDatosPeriodo &&
                abrirExplorador({
                  categoria: 'Todas',
                  clasificacionOverride: 'opex-flota',
                  tituloOrigen: `Control Grúas · ${resPer?.periodoLabel || ''}`,
                  montoOrigenEsperado: totalGruasMes,
                  incluirAjustes: true,
                })
              }
            />

            <SuiteKpiCard
              variant="gruas"
              title={`TOTAL ACUMULADO ${filtros.anio}`}
              mainValue={loading ? '...' : formatUSDVE(totalGruasAnio, showDecimals)}
              subtitle={`Ene – ${MESES_NOMBRES_SUITE[mesFin - 1] || ''} ${filtros.anio}`}
            />

            <SuiteKpiCard
              variant="gruas"
              title="GRÚA MAYOR GASTO"
              mainValue={
                loading
                  ? '...'
                  : sinDatosPeriodo
                  ? PENDIENTE_DE_CARGA
                  : gruas[0]?.cuentaAux || '—'
              }
              subtitle={
                gruas[0]
                  ? `${gruas[0].nombre} (${formatUSDVE(gruas[0].montoMes, false)})`
                  : 'Sin movimientos'
              }
              onDoubleClick={() =>
                gruas[0] &&
                !sinDatosPeriodo &&
                abrirExplorador({
                  categoria: 'Todas',
                  clasificacionOverride: 'opex-flota',
                  tituloOrigen: `${gruas[0].cuentaAux} · ${gruas[0].nombre}`,
                  montoOrigenEsperado: gruas[0].montoMes,
                  filtroProyectoCuenta: gruas[0].cuentaAux,
                  incluirAjustes: true,
                })
              }
            />

            <SuiteKpiCard
              variant="gruas"
              title="GRÚAS ACTIVAS"
              mainValue={`${gruasActivas} / ${gruas.length}`}
              subtitle={`Con movimiento en ${currMesNombre}`}
            />

            <SuiteKpiCard
              variant="gruas"
              title="HORAS TRABAJADAS (HH)"
              mainValue={
                loading
                  ? '...'
                  : gruasMod
                  ? `${formatNumeroVE(gruasMod.horas, 0)} Hrs`
                  : modFlota?.disponible
                  ? '0 Hrs'
                  : PENDIENTE_DE_CARGA
              }
              subtitle="Horas hombre en Grúas"
            />

            <SuiteKpiCard
              variant="gruas"
              title="COSTO TOTAL MOD GRÚAS"
              mainValue={
                loading
                  ? '...'
                  : gruasMod
                  ? formatUSDVE(gruasMod.costoUsd, showDecimals)
                  : modFlota?.disponible
                  ? formatUSDVE(0, showDecimals)
                  : PENDIENTE_DE_CARGA
              }
              subtitle="Nómina oficial Grúas"
            />
          </div>

          {/* Conciliación Grúas NIC 16 */}
          {gruasReclasifUsd > 0 && !loading && (
            <div className="bg-white border border-slate-200 rounded-2xl p-3.5 shadow-xs space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-extrabold uppercase tracking-wide text-slate-800">
                    CONCILIACIÓN GRÚAS {resPer?.periodoLabel?.toUpperCase() || filtros.anio}: REAL VS. OPEX NETO
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Grúas reclasificadas a CAPEX por extensión de vida útil (NIC 16)
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
                  <span className="px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200 font-bold text-slate-800">
                    Real: {formatUSDVE(gruasBrutoMes, showDecimals)}
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-cyan-50 border border-cyan-200 font-bold text-cyan-900">
                    − NIC 16: {formatUSDVE(gruasReclasifUsd, showDecimals)}
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-300 font-black text-[#0f2952]">
                    = OPEX Neto: {formatUSDVE(totalGruasMes, showDecimals)}
                  </span>
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {reclasifGruasPeriodo.map((eq) => (
                  <span
                    key={`${eq.mes}-${eq.cuentaAux}`}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-cyan-50/70 border border-cyan-200 text-[11px] font-mono text-slate-700"
                    title={eq.nombre}
                  >
                    <span className="font-bold text-cyan-900">{eq.cuentaAux}</span>
                    <span>({formatUSDVE(eq.montoUsd, showDecimals)})</span>
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* 2 Gráficas: Evolutivo Mantto Grúas + Top 5 Grúas */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
            <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex flex-col justify-between">
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-800">
                  EVOLUTIVO MANTTO. GRÚAS ({filtros.anio})
                </h3>
                <span className="text-[11px] text-slate-400">
                  Ene – {MESES_CORTOS_SUITE[mesFin - 1] || ''}
                </span>
              </div>
              <SvgEvolutivoLineChart
                labels={serieGruasVsOtros.map((s) => s.mesCorto)}
                showDecimals={showDecimals}
                height={190}
                showPointValues
                areaGradientColor="#0f2952"
                activeIndex={mesFin - 1}
                series={[
                  {
                    key: 'gruas',
                    label: 'Mantto. Grúas (OPEX Neto)',
                    color: '#0f2952',
                    values: serieGruasVsOtros.map((s) => s.gruas),
                  },
                ]}
              />
            </div>

            <div className="lg:col-span-5">
              <SuiteTopHorizontalChart
                items={gruas.map((g) => ({
                  cuentaAux: g.cuentaAux,
                  nombre: g.nombre,
                  currUsd: g.montoMes,
                  diff: g.diff,
                  pct: g.varPct,
                }))}
                titleGasto={`TOP 5 GRÚAS CON MAYOR GASTO · ${currMesNombre.toUpperCase()}`}
                limit={5}
                barStyle="gruas"
                showDecimals={showDecimals}
                onItemDoubleClick={(it) =>
                  !sinDatosPeriodo &&
                  abrirExplorador({
                    categoria: 'Todas',
                    clasificacionOverride: 'opex-flota',
                    tituloOrigen: `${it.cuentaAux} · ${it.nombre}`,
                    montoOrigenEsperado: it.currUsd,
                    filtroProyectoCuenta: it.cuentaAux,
                    incluirAjustes: true,
                  })
                }
              />
            </div>
          </div>

          {/* Tabla Detalle Grúas con Mayor Variación (Ene..Mes + Variación + Tendencia + Total) */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Detalle Grúas con Mayor Variación ({gruasListaTabla.length} de {gruas.length})
                </h3>
                <p className="text-[11px] text-slate-500">
                  Doble clic en cualquier grúa abre el Explorador de Detalle
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={gruasBusqueda}
                    onChange={(e) => setGruasBusqueda(e.target.value)}
                    placeholder="Buscar grúa o cuenta..."
                    className="pl-7 pr-3 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-[#0f2952] w-44"
                  />
                </div>
                <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setGruasModo('top7var')}
                    className={`px-2.5 py-1 rounded-md font-bold cursor-pointer ${
                      gruasModo === 'top7var' ? 'bg-[#0f2952] text-white' : 'text-slate-600'
                    }`}
                  >
                    Mayor Variación (Top 7)
                  </button>
                  <button
                    type="button"
                    onClick={() => setGruasModo('todas')}
                    className={`px-2.5 py-1 rounded-md font-bold cursor-pointer ${
                      gruasModo === 'todas' ? 'bg-[#0f2952] text-white' : 'text-slate-600'
                    }`}
                  >
                    Todas las Grúas ({gruas.length})
                  </button>
                </div>
              </div>
            </div>
            <div className="overflow-x-auto max-h-[480px]">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="sticky top-0 z-10 bg-[#0f2952] text-white text-[11px] uppercase">
                  <tr>
                    <th className="py-2.5 px-3 whitespace-nowrap">Cta. Auxiliar</th>
                    <th className="py-2.5 px-3 min-w-[200px]">Proyecto / Equipo</th>
                    {Array.from({ length: mesFin }, (_, i) => i + 1).map((m) => (
                      <th
                        key={m}
                        className={`py-2.5 px-2 text-right whitespace-nowrap ${
                          m === mesActual ? 'bg-blue-700 text-white' : ''
                        }`}
                      >
                        {MESES_CORTOS_SUITE[m - 1]}
                      </th>
                    ))}
                    <th className="py-2.5 px-3 text-right whitespace-nowrap">Variación</th>
                    <th className="py-2.5 px-3 text-center whitespace-nowrap">Tendencia</th>
                    <th className="py-2.5 px-3 text-right bg-[#091b38] whitespace-nowrap">
                      Total {filtros.anio}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {gruasListaTabla.map((g) => {
                    const vInfo =
                      g.varPct !== null && Math.abs(g.varPct) >= 0.05
                        ? formatVariacionVE(g.varPct, 0)
                        : null;
                    const maxSpark = Math.max(
                      ...Array.from({ length: mesFin }, (_, i) => g.porMes[i + 1] || 0),
                      1
                    );
                    const ctaUpper = g.cuentaAux.trim().toUpperCase();
                    return (
                      <tr
                        key={g.cuentaAux}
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
                        title="Doble clic abre Explorador de Detalle"
                        className="hover:bg-blue-50/40 cursor-pointer"
                      >
                        <td className="py-2 px-3 font-mono font-bold text-slate-900 whitespace-nowrap">
                          {g.cuentaAux}
                        </td>
                        <td className="py-2 px-3 text-slate-700 truncate max-w-[220px]" title={g.nombre}>
                          {g.nombre}
                        </td>
                        {Array.from({ length: mesFin }, (_, i) => i + 1).map((m) => {
                          const val = g.porMes[m] || 0;
                          const esCapexMes = Boolean(reclasifMap.get(m)?.has(ctaUpper));
                          return (
                            <td
                              key={m}
                              className={`py-2 px-2 text-right font-mono tabular-nums whitespace-nowrap ${
                                m === mesActual ? 'bg-blue-50/40 font-bold text-slate-900' : 'text-slate-600'
                              }`}
                            >
                              {esCapexMes ? (
                                <span className="inline-block px-1.5 py-0.5 rounded bg-cyan-50 border border-cyan-200 text-cyan-800 text-[10px] font-bold">
                                  CAPEX
                                </span>
                              ) : Math.abs(val) >= 0.01 ? (
                                formatNumeroVE(val, showDecimals ? 2 : 0)
                              ) : (
                                ''
                              )}
                            </td>
                          );
                        })}
                        <td className="py-2 px-3 text-right font-mono whitespace-nowrap">
                          {vInfo ? (
                            <span
                              className={`inline-flex items-center gap-0.5 font-bold ${
                                vInfo.direccion === 'sube' ? 'text-rose-600' : 'text-emerald-600'
                              }`}
                            >
                              {vInfo.direccion === 'sube' ? (
                                <TrendingUp className="w-3 h-3" />
                              ) : (
                                <TrendingDown className="w-3 h-3" />
                              )}
                              <span>{vInfo.texto}</span>
                            </span>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                        <td className="py-2 px-3">
                          <div className="flex items-end justify-center gap-0.5 h-5">
                            {Array.from({ length: mesFin }, (_, i) => i + 1).map((m) => {
                              const v = g.porMes[m] || 0;
                              const hPct = v > 0 ? Math.max(15, Math.round((v / maxSpark) * 100)) : 8;
                              return (
                                <span
                                  key={m}
                                  className={`w-1.5 rounded-t ${
                                    m === mesActual ? 'bg-blue-600' : v > 0 ? 'bg-slate-400' : 'bg-slate-200'
                                  }`}
                                  style={{ height: `${hPct}%` }}
                                />
                              );
                            })}
                          </div>
                        </td>
                        <td className="py-2 px-3 text-right font-mono font-bold tabular-nums bg-slate-50 text-[#0f2952] whitespace-nowrap">
                          {formatNumeroVE(g.totalAnio, showDecimals ? 2 : 0)}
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
