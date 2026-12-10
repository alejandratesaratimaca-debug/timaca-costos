import React, { useEffect, useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Layers,
  Lock,
} from 'lucide-react';
import {
  MesEvolutivoData,
  SipCuentaSummary,
  SipItem,
  SipPeriodoData,
  getMacroCategoriaSip,
  getSipEvolutivoMensual,
  getSipPeriodoData,
  invalidateSipCache,
} from '../services/sipDataService';
import {
  CATEGORIAS_OFICIALES,
  CategoriaOficial,
  ResultadoCostosCentral,
  filtrosGlobalesAParametros,
  getCostos,
  limpiarCacheCostosCentral,
  normalizarCategoriaOficial,
} from '../services/costosCentralService';
import {
  MESES_SIGMA,
  useFiltrosGlobales,
} from '../context/FiltrosGlobalesContext';
import { useExploradorDetalle } from '../context/ExploradorDetalleContext';
import {
  PENDIENTE_DE_CARGA,
  formatPorcentajeVE,
  formatUSDVE,
} from '../utils/formato';

// Subcomponents
import { ProyectosHeader } from './proyectos/ProyectosHeader';
import { ProyectosKpiGrid } from './proyectos/ProyectosKpiGrid';
import { ProyectosEvolutivoChart } from './proyectos/ProyectosEvolutivoChart';
import { ProyectosCategoriasBreakdown } from './proyectos/ProyectosCategoriasBreakdown';
import { ProyectosDataTable } from './proyectos/ProyectosDataTable';
import { ProyectosItemModal } from './proyectos/ProyectosItemModal';
import { ProyectosSkeleton } from './proyectos/ProyectosSkeleton';
import {
  EvolutivoSummary,
  MacroCategoryBreakdown,
} from './proyectos/proyectosTypes';

interface ProyectosViewProps {
  onVolver?: () => void;
  initialCuentaCodigo?: string;
  initialMesNum?: number;
  initialCategoria?: string;
}

export const ProyectosView: React.FC<ProyectosViewProps> = ({
  onVolver,
  initialCuentaCodigo,
  initialMesNum,
  initialCategoria,
}) => {
  const { filtros, setFiltro } = useFiltrosGlobales();
  // El contexto de filtros expone setFiltro; estos atajos evitan llamar funciones inexistentes.
  const setMes = (m: number) => setFiltro('mes', m);
  const setTipoPeriodo = (t: typeof filtros.tipoPeriodo) => setFiltro('tipoPeriodo', t);
  const { abrirExplorador } = useExploradorDetalle();

  // Selector "5 Rubros / Compras SIP" (§7.2)
  const [dataMode, setDataMode] = useState<'cinco_rubros' | 'sip_compras'>(
    'cinco_rubros'
  );

  // Período local solo para modo Compras SIP (en 5 Rubros manda FiltrosGlobalesContext)
  const [selectedMesNum, setSelectedMesNum] = useState<number>(
    initialMesNum !== undefined ? initialMesNum : filtros.mes || 10
  );

  // Cuenta seleccionada
  const [selectedCuentaCodigo, setSelectedCuentaCodigo] = useState<string>(
    initialCuentaCodigo || 'TTE-C-0706'
  );

  // Filtro por categoría dentro del proyecto
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState<string>(
    initialCategoria || 'todas'
  );

  // Modal de ítem individual (modo Compras SIP)
  const [selectedItemModal, setSelectedItemModal] = useState<SipItem | null>(
    null
  );

  // Estado modo Compras SIP
  const [sipData, setSipData] = useState<SipPeriodoData | null>(null);
  const [sipEvolutivoData, setSipEvolutivoData] =
    useState<EvolutivoSummary | null>(null);

  // Estado modo 5 Rubros (Servicio Central)
  const [centralPeriodo, setCentralPeriodo] =
    useState<ResultadoCostosCentral | null>(null);
  const [centralCuentaAnio, setCentralCuentaAnio] =
    useState<ResultadoCostosCentral | null>(null);
  const [acumuladoHistoricoCuenta, setAcumuladoHistoricoCuenta] = useState<
    number | undefined
  >(undefined);

  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [refreshSuccess, setRefreshSuccess] = useState<boolean>(false);
  const [downloadSuccess, setDownloadSuccess] = useState<boolean>(false);

  // Sincronizar cuenta inicial si cambia por navegación externa
  useEffect(() => {
    if (initialCuentaCodigo) {
      setSelectedCuentaCodigo(initialCuentaCodigo);
    }
  }, [initialCuentaCodigo]);

  // Carga en modo 5 Rubros desde el servicio central
  useEffect(() => {
    if (dataMode !== 'cinco_rubros') return;
    let active = true;
    setIsLoading(true);
    setErrorMsg(null);

    const clasif =
      filtros.clasificacion === 'todas' ? 'externos' : filtros.clasificacion;
    const paramsPeriodo = filtrosGlobalesAParametros(filtros, {
      clasificacion: clasif,
      proyectos: [],
      cuentaAuxiliar: undefined,
    });

    getCostos(paramsPeriodo)
      .then((res) => {
        if (!active) return;
        setCentralPeriodo(res);
      })
      .catch((err) => {
        if (!active) return;
        setErrorMsg(
          err instanceof Error
            ? err.message
            : 'Error cargando ficha desde el servicio central'
        );
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [dataMode, filtros]);

  // Carga de serie anual e histórico acumulado para la cuenta activa (modo 5 Rubros)
  useEffect(() => {
    if (dataMode !== 'cinco_rubros' || !selectedCuentaCodigo) return;
    let active = true;

    const clasif =
      filtros.clasificacion === 'todas' ? 'externos' : filtros.clasificacion;
    const mesFin =
      filtros.tipoPeriodo === 'mes'
        ? filtros.mes
        : filtros.tipoPeriodo === 'acumulado'
        ? filtros.mes
        : filtros.mesHasta;

    const baseCuenta = {
      clasificacion: clasif,
      proyectos: [],
      cuentaAuxiliar: selectedCuentaCodigo,
      incluirNormalizaciones: true,
    };

    Promise.all([
      getCostos({
        ...baseCuenta,
        anio: filtros.anio,
        tipoPeriodo: 'acumulado',
        mes: 12,
        mesDesde: 1,
        mesHasta: 12,
      }),
      getCostos({
        ...baseCuenta,
        anio: 2024,
        tipoPeriodo: 'acumulado',
        mes: filtros.anio === 2024 ? mesFin : 12,
        mesDesde: 1,
        mesHasta: filtros.anio === 2024 ? mesFin : 12,
      }),
      getCostos({
        ...baseCuenta,
        anio: 2025,
        tipoPeriodo: 'acumulado',
        mes: filtros.anio === 2025 ? mesFin : 12,
        mesDesde: 1,
        mesHasta: filtros.anio === 2025 ? mesFin : 12,
      }),
      filtros.anio === 2026
        ? getCostos({
            ...baseCuenta,
            anio: 2026,
            tipoPeriodo: 'personalizado',
            mes: mesFin,
            mesDesde: 1,
            mesHasta: mesFin,
          })
        : Promise.resolve(null),
    ])
      .then(([rAnio, r24, r25, r26]) => {
        if (!active) return;
        setCentralCuentaAnio(rAnio);
        const tot24 = r24?.totalGeneralUsd || 0;
        const tot25 = r25?.totalGeneralUsd || 0;
        const tot26 = r26?.totalGeneralUsd || 0;
        const acum =
          filtros.anio === 2024
            ? tot24
            : filtros.anio === 2025
            ? tot24 + tot25
            : tot24 + tot25 + tot26;
        setAcumuladoHistoricoCuenta(acum);
      })
      .catch(() => {
        if (!active) return;
        setCentralCuentaAnio(null);
      });

    return () => {
      active = false;
    };
  }, [dataMode, selectedCuentaCodigo, filtros]);

  // Carga en modo Compras SIP (conservado por §7.2)
  useEffect(() => {
    if (dataMode !== 'sip_compras') return;
    let active = true;
    setIsLoading(true);
    setErrorMsg(null);

    Promise.all([
      getSipPeriodoData(selectedMesNum),
      getSipEvolutivoMensual(selectedCuentaCodigo),
    ])
      .then(([pData, evData]) => {
        if (!active) return;
        setSipData(pData);
        setSipEvolutivoData(evData as EvolutivoSummary);
      })
      .catch((err) => {
        if (!active) return;
        setErrorMsg(
          err?.message || 'Error al conectar con la base de datos SIP'
        );
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [dataMode, selectedMesNum, selectedCuentaCodigo]);

  const handleForceRefresh = async () => {
    setIsRefreshing(true);
    setErrorMsg(null);
    try {
      if (dataMode === 'cinco_rubros') {
        limpiarCacheCostosCentral();
        const clasif =
          filtros.clasificacion === 'todas' ? 'externos' : filtros.clasificacion;
        const res = await getCostos(
          filtrosGlobalesAParametros(filtros, {
            clasificacion: clasif,
            proyectos: [],
            cuentaAuxiliar: undefined,
          })
        );
        setCentralPeriodo(res);
      } else {
        invalidateSipCache();
        const [data, evol] = await Promise.all([
          getSipPeriodoData(selectedMesNum, true),
          getSipEvolutivoMensual(selectedCuentaCodigo, true),
        ]);
        setSipData(data);
        setSipEvolutivoData(evol as EvolutivoSummary);
      }
      setRefreshSuccess(true);
      setTimeout(() => setRefreshSuccess(false), 3000);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Error al revalidar datos');
    } finally {
      setIsRefreshing(false);
    }
  };

  // Lista unificada de cuentas para el selector del header
  const cuentasRanking = useMemo<SipCuentaSummary[]>(() => {
    if (dataMode === 'sip_compras') {
      if (!sipData) return [];
      const list = sipData.cuentas || [];
      return sipData.consolidado ? [sipData.consolidado, ...list] : list;
    }

    if (!centralPeriodo) return [];
    const list: SipCuentaSummary[] = [...centralPeriodo.porProyecto]
      .sort((a, b) => b.totalConAjusteUsd - a.totalConAjusteUsd)
      .map((p) => ({
        codigo: p.cuentaAux,
        nombre: p.nombre,
        proyectoCorto: p.nombreCorto,
        cliente: p.clasificacion,
        salidasCount: 0,
        totalMonto: p.totalConAjusteUsd,
        porcentaje:
          centralPeriodo.totalGeneralUsd > 0
            ? Math.round(
                (p.totalConAjusteUsd / centralPeriodo.totalGeneralUsd) * 1000
              ) / 10
            : 0,
        porCategoria: {
          'Materiales Directos': p.porCategoria['Materiales Directos'] || 0,
          'Servicios Directos': p.porCategoria['Servicios Directos'] || 0,
          'Mano de Obra Directa': p.porCategoria['Mano de Obra Directa'] || 0,
          'Horas Máquina': p.porCategoria['Horas Máquina'] || 0,
          'Costos Indirectos': p.porCategoria['Costos Indirectos'] || 0,
        },
        items: [],
      }));

    if (
      selectedCuentaCodigo &&
      !list.some((c) => c.codigo === selectedCuentaCodigo)
    ) {
      list.unshift({
        codigo: selectedCuentaCodigo,
        nombre: selectedCuentaCodigo,
        proyectoCorto: selectedCuentaCodigo,
        cliente: 'Externo',
        salidasCount: 0,
        totalMonto: 0,
        porcentaje: 0,
        porCategoria: {
          'Materiales Directos': 0,
          'Servicios Directos': 0,
          'Mano de Obra Directa': 0,
          'Horas Máquina': 0,
          'Costos Indirectos': 0,
        },
        items: [],
      });
    }
    return list;
  }, [dataMode, sipData, centralPeriodo, selectedCuentaCodigo]);

  const activeCuenta = useMemo(() => {
    if (cuentasRanking.length === 0) return null;
    const found = cuentasRanking.find((c) => c?.codigo === selectedCuentaCodigo);
    return found || cuentasRanking[0] || null;
  }, [cuentasRanking, selectedCuentaCodigo]);

  const activeCentralProj = useMemo(() => {
    if (!centralPeriodo || !activeCuenta) return null;
    return (
      centralPeriodo.porProyecto.find(
        (p) => p.cuentaAux === activeCuenta.codigo
      ) || null
    );
  }, [centralPeriodo, activeCuenta]);

  // Evolutivo mensual adaptado para ProyectosEvolutivoChart
  const evolutivoParaChart = useMemo<EvolutivoSummary | null>(() => {
    if (dataMode === 'sip_compras') return sipEvolutivoData;
    if (!centralCuentaAnio) return null;

    const meses: MesEvolutivoData[] = centralCuentaAnio.serieMensual.map(
      (s) => ({
        mesNum: s.mes,
        mesNombre: s.mesNombre,
        mesLabel: `${s.mesNombre} ${s.anio}`,
        total: s.totalConAjusteUsd,
        movimientosCount: 0,
        porCategoria: {
          'Materiales Directos': s.porCategoria['Materiales Directos'] || 0,
          'Servicios Directos': s.porCategoria['Servicios Directos'] || 0,
          'Mano de Obra Directa': s.porCategoria['Mano de Obra Directa'] || 0,
          'Horas Máquina': s.porCategoria['Horas Máquina'] || 0,
          'Costos Indirectos': s.porCategoria['Costos Indirectos'] || 0,
        },
      })
    );

    const activos = meses.filter((m) => Math.abs(m.total) > 0.01);
    const totalAnual = meses.reduce((sum, m) => sum + m.total, 0);
    const promedioMensual =
      activos.length > 0 ? totalAnual / activos.length : 0;
    const mesPico = [...meses].sort((a, b) => b.total - a.total)[0] || meses[0];

    const catTotals = CATEGORIAS_OFICIALES.map((cat) => ({
      categoria: cat,
      total: meses.reduce((s, m) => s + (m.porCategoria[cat] || 0), 0),
    })).sort((a, b) => b.total - a.total);

    return {
      meses,
      totalAnual,
      promedioMensual,
      mesPico,
      mayorCategoria: catTotals[0] || {
        categoria: 'Materiales Directos',
        total: 0,
      },
    };
  }, [dataMode, sipEvolutivoData, centralCuentaAnio]);

  const mesesSinDatos = useMemo(() => {
    if (dataMode !== 'cinco_rubros' || !centralCuentaAnio) return [];
    return centralCuentaAnio.serieMensual
      .filter((s) => s.sinDatos)
      .map((s) => s.mes);
  }, [dataMode, centralCuentaAnio]);

  // Desglose por las 5 categorías oficiales
  const categoriasDesglose = useMemo<MacroCategoryBreakdown[]>(() => {
    if (!activeCuenta) return [];
    if (dataMode === 'sip_compras') {
      const totalCuenta =
        activeCuenta.totalMonto > 0 ? activeCuenta.totalMonto : 1;
      const cats = [
        'Materiales Directos',
        'Servicios',
        'Mano de Obra Directa',
        'Horas Maquina',
        'Costos Indirectos',
      ];
      const porCat = activeCuenta.porCategoria || {};
      const itemsList = activeCuenta.items || [];
      return cats
        .map((categoria) => {
          const tot = porCat[categoria] || 0;
          const salidasCat = itemsList.filter(
            (it) => getMacroCategoriaSip(it) === categoria
          );
          return {
            categoria,
            total: tot,
            count: salidasCat.length,
            porcentaje: Math.round((tot / totalCuenta) * 1000) / 10,
            items: salidasCat,
          };
        })
        .sort((a, b) => b.total - a.total);
    }

    const totalBase = activeCuenta.totalMonto || 0;
    return CATEGORIAS_OFICIALES.map((cat) => {
      const tot = activeCuenta.porCategoria?.[cat] || 0;
      return {
        categoria: cat,
        total: tot,
        count: 0,
        porcentaje:
          totalBase > 0 ? Math.round((tot / totalBase) * 1000) / 10 : 0,
        items: [],
      };
    }).sort((a, b) => b.total - a.total);
  }, [activeCuenta, dataMode]);

  const lineasProfundas = useMemo(() => {
    if (!activeCuenta || dataMode !== 'sip_compras') return [];
    let list = activeCuenta.items || [];
    if (selectedCategoryFilter !== 'todas') {
      list = list.filter(
        (it) => getMacroCategoriaSip(it) === selectedCategoryFilter
      );
    }
    return list;
  }, [activeCuenta, dataMode, selectedCategoryFilter]);

  const abrirEnExplorador = (
    categoriaRaw: string,
    titulo: string,
    monto?: number
  ) => {
    const cat: CategoriaOficial =
      categoriaRaw === 'todas'
        ? (categoriasDesglose[0]?.categoria
            ? normalizarCategoriaOficial(categoriasDesglose[0].categoria)
            : 'Materiales Directos')
        : normalizarCategoriaOficial(categoriaRaw);

    abrirExplorador({
      categoria: cat,
      tituloOrigen: titulo,
      montoOrigenEsperado: monto,
      agruparPor: 'proyecto',
      incluirAjustes: true,
      filtroProyectoCuenta: activeCuenta?.codigo,
      rutaBase: [
        { id: 'proyectos-timaca', etiqueta: 'Proyectos TIMACA' },
        ...(activeCuenta
          ? [{ id: 'ficha', etiqueta: activeCuenta.codigo }]
          : []),
      ],
    });
  };

  const handleExportProyectos = () => {
    if (!activeCuenta) return;
    const wb = XLSX.utils.book_new();

    const catData = categoriasDesglose.map((cd) => ({
      'Cuenta Auxiliar': activeCuenta.codigo,
      Proyecto: activeCuenta.proyectoCorto,
      Categoría: cd.categoria,
      'Total (USD)': Math.round(cd.total * 100) / 100,
      '% en Proyecto': formatPorcentajeVE(cd.porcentaje, 1),
    }));
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(catData),
      `Categorias_${activeCuenta.codigo.replace(/[^a-zA-Z0-9]/g, '_')}`
    );

    if (dataMode === 'cinco_rubros' && centralCuentaAnio) {
      const tablaMeses = CATEGORIAS_OFICIALES.map((cat) => {
        const row: Record<string, string | number> = { Categoría: cat };
        let totAnio = 0;
        centralCuentaAnio.serieMensual.forEach((s) => {
          const val = s.porCategoria[cat] || 0;
          totAnio += val;
          row[s.mesCorto] = s.sinDatos
            ? PENDIENTE_DE_CARGA
            : Math.round(val * 100) / 100;
        });
        row['Total Año'] = Math.round(totAnio * 100) / 100;
        return row;
      });
      XLSX.utils.book_append_sheet(
        wb,
        XLSX.utils.json_to_sheet(tablaMeses),
        'Rubro_x_Meses'
      );
    } else if (activeCuenta.items?.length) {
      const detData = activeCuenta.items.map((it, idx) => ({
        'N°': idx + 1,
        Comprobante: it.numero || `SIP-${it.id}`,
        Fecha: it.fecha || '-',
        Descripción: it.descripcion || '-',
        Categoría: getMacroCategoriaSip(it),
        'Total USD': it.total_usd,
      }));
      XLSX.utils.book_append_sheet(
        wb,
        XLSX.utils.json_to_sheet(detData),
        'Detalle_SIP'
      );
    }

    XLSX.writeFile(
      wb,
      `TIMACA_Ficha_${activeCuenta.codigo}_${
        dataMode === 'cinco_rubros' ? filtros.anio : sipData?.mesNombre || 2026
      }.xlsx`
    );
    setDownloadSuccess(true);
    setTimeout(() => setDownloadSuccess(false), 3000);
  };

  const sinDatosPeriodo =
    dataMode === 'cinco_rubros' && Boolean(centralPeriodo?.sinDatos);

  return (
    <div className="space-y-6 animate-fade-in font-sans">
      <ProyectosHeader
        onVolver={onVolver}
        dataMode={dataMode}
        setDataMode={setDataMode}
        selectedMesNum={
          dataMode === 'cinco_rubros' ? filtros.mes : selectedMesNum
        }
        setSelectedMesNum={(m) => {
          if (dataMode === 'cinco_rubros') {
            if (m === 0) {
              setTipoPeriodo('acumulado');
            } else {
              setTipoPeriodo('mes');
              setMes(m);
            }
          } else {
            setSelectedMesNum(m);
          }
        }}
        selectedCuentaCodigo={selectedCuentaCodigo}
        setSelectedCuentaCodigo={setSelectedCuentaCodigo}
        cuentasRanking={cuentasRanking}
        activeCuenta={activeCuenta}
        onRefresh={handleForceRefresh}
        isRefreshing={isRefreshing}
        onExportExcel={handleExportProyectos}
        mesLabel={
          dataMode === 'cinco_rubros'
            ? centralPeriodo?.periodoLabel
            : sipData?.mesLabel
        }
        etiquetaEstado={
          dataMode === 'cinco_rubros'
            ? centralPeriodo?.etiquetaEstado
            : 'Compras SIP (uso interno)'
        }
      />

      {dataMode === 'cinco_rubros' && centralPeriodo?.requiereSesionSupabase && (
        <div className="p-3.5 bg-amber-50 border border-amber-200 text-amber-900 text-xs rounded-2xl flex items-center gap-2.5">
          <Lock className="w-4 h-4 text-amber-600 shrink-0" />
          <span>
            Inicia sesión con Supabase Auth para consultar los datos cerrados del Master Oficial (2024 – junio 2026).
          </span>
        </div>
      )}

      {sinDatosPeriodo && (
        <div className="p-3.5 bg-amber-50 border border-amber-200 text-amber-900 text-xs rounded-2xl flex items-center gap-2.5">
          <Clock className="w-4 h-4 text-amber-600 shrink-0" />
          <span>
            <strong>{PENDIENTE_DE_CARGA}:</strong> {centralPeriodo?.periodoLabel}{' '}
            aún no cuenta con datos cargados para Proyectos Externos.
          </span>
        </div>
      )}

      {errorMsg && (
        <div className="p-4 bg-rose-50 border border-rose-200 text-rose-800 text-xs rounded-2xl flex items-center justify-between font-medium">
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{errorMsg}</span>
          </div>
          <button
            onClick={handleForceRefresh}
            className="px-3 py-1.5 bg-rose-600 text-white rounded-xl font-bold hover:bg-rose-700 transition-colors text-xs cursor-pointer"
          >
            Reintentar
          </button>
        </div>
      )}

      {refreshSuccess && (
        <div className="p-3.5 bg-blue-50 border border-blue-200 text-blue-800 text-xs rounded-2xl flex items-center gap-2 font-medium">
          <CheckCircle2 className="w-4 h-4 text-blue-600 shrink-0" />
          <span>
            <strong>¡Datos Sincronizados!</strong> Se revalidó el servicio central sin caché.
          </span>
        </div>
      )}

      {downloadSuccess && (
        <div className="p-3.5 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs rounded-2xl flex items-center gap-2 font-medium">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>
            <strong>¡Auditoría Descargada!</strong> Se generó el archivo Excel de{' '}
            <strong>{activeCuenta?.codigo}</strong>.
          </span>
        </div>
      )}

      {isLoading ? (
        <ProyectosSkeleton />
      ) : activeCuenta ? (
        <>
          <ProyectosKpiGrid
            activeCuenta={activeCuenta}
            totalCorporativoPeriodo={
              dataMode === 'cinco_rubros'
                ? centralPeriodo?.totalGeneralUsd || 0
                : sipData?.totalMonto || 0
            }
            mesLabel={
              dataMode === 'cinco_rubros'
                ? centralPeriodo?.periodoLabel
                : sipData?.mesLabel
            }
            acumuladoHistorico={
              dataMode === 'cinco_rubros' ? acumuladoHistoricoCuenta : undefined
            }
            sinDatos={sinDatosPeriodo}
            ajustePeriodo={activeCentralProj?.ajusteUsd || 0}
            onDoubleClickKpi={(cat, titulo, monto) =>
              abrirEnExplorador(cat, titulo, monto)
            }
          />

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <div className="lg:col-span-7">
              <ProyectosEvolutivoChart
                evolutivoData={evolutivoParaChart}
                selectedMesNum={
                  dataMode === 'cinco_rubros' ? filtros.mes : selectedMesNum
                }
                setSelectedMesNum={(m) => {
                  if (dataMode === 'cinco_rubros') {
                    setTipoPeriodo('mes');
                    setMes(m);
                  } else {
                    setSelectedMesNum(m);
                  }
                }}
                activeCuentaCodigo={activeCuenta.codigo}
                activeCuentaNombre={activeCuenta.proyectoCorto}
                anio={dataMode === 'cinco_rubros' ? filtros.anio : 2026}
                mesesSinDatos={mesesSinDatos}
                onDoubleClickMes={(_mesNum, mesLabel, total) =>
                  abrirEnExplorador(
                    'todas',
                    `${activeCuenta.codigo} · ${mesLabel}`,
                    total
                  )
                }
              />
            </div>

            <div className="lg:col-span-5">
              <ProyectosCategoriasBreakdown
                categorias={categoriasDesglose}
                selectedCategoryFilter={selectedCategoryFilter}
                onSelectCategory={setSelectedCategoryFilter}
                totalProyecto={activeCuenta.totalMonto}
                totalLineas={activeCuenta.salidasCount}
                proyectoCorto={activeCuenta.proyectoCorto}
                sinDatos={sinDatosPeriodo}
                onDoubleClickCategoria={(cat, tot) =>
                  abrirEnExplorador(
                    cat,
                    `${activeCuenta.codigo} · ${
                      cat === 'todas' ? 'Total Consolidado' : cat
                    }`,
                    tot
                  )
                }
              />
            </div>
          </div>

          {/* Tabla Rubro × meses (§7.2) en modo 5 Rubros */}
          {dataMode === 'cinco_rubros' && centralCuentaAnio && (
            <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
              <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center shrink-0">
                    <Layers className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-xs sm:text-sm font-bold text-slate-900">
                      Tabla Rubro × Meses ({filtros.anio}) · {activeCuenta.codigo}
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      5 categorías oficiales + línea Ajuste (D13) · Doble clic en cualquier celda o total para abrir el Explorador de Detalle
                    </p>
                  </div>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="bg-slate-100 border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-600 font-bold">
                    <tr>
                      <th className="py-2.5 px-3 whitespace-nowrap">
                        Rubro / Categoría
                      </th>
                      {MESES_SIGMA.map((m) => (
                        <th
                          key={m.num}
                          className="py-2.5 px-2.5 text-right whitespace-nowrap"
                        >
                          {m.corto}
                        </th>
                      ))}
                      <th className="py-2.5 px-3 text-right whitespace-nowrap bg-slate-200/60">
                        Total {filtros.anio}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {CATEGORIAS_OFICIALES.map((cat) => {
                      const totalCat = centralCuentaAnio.serieMensual.reduce(
                        (s, m) => s + (m.porCategoria[cat] || 0),
                        0
                      );
                      return (
                        <tr
                          key={cat}
                          className="hover:bg-slate-50/80 transition-colors"
                        >
                          <td className="py-2.5 px-3 font-bold text-slate-800 whitespace-nowrap">
                            {cat}
                          </td>
                          {centralCuentaAnio.serieMensual.map((s) => {
                            const val = s.porCategoria[cat] || 0;
                            return (
                              <td
                                key={s.mes}
                                onDoubleClick={() =>
                                  !s.sinDatos &&
                                  abrirEnExplorador(
                                    cat,
                                    `${activeCuenta.codigo} · ${cat} (${s.mesNombre} ${s.anio})`,
                                    val
                                  )
                                }
                                className={`py-2.5 px-2.5 text-right font-mono tabular-nums whitespace-nowrap ${
                                  s.sinDatos
                                    ? 'text-amber-700 font-sans text-[10px]'
                                    : 'cursor-pointer hover:bg-blue-50 text-slate-700'
                                }`}
                                title={
                                  s.sinDatos
                                    ? PENDIENTE_DE_CARGA
                                    : 'Doble clic para abrir en el Explorador'
                                }
                              >
                                {s.sinDatos
                                  ? PENDIENTE_DE_CARGA
                                  : formatUSDVE(val, false)}
                              </td>
                            );
                          })}
                          <td
                            onDoubleClick={() =>
                              abrirEnExplorador(
                                cat,
                                `${activeCuenta.codigo} · ${cat} (${filtros.anio})`,
                                totalCat
                              )
                            }
                            className="py-2.5 px-3 text-right font-mono font-bold tabular-nums whitespace-nowrap bg-slate-50/70 cursor-pointer hover:bg-blue-100/60 text-slate-900"
                          >
                            {formatUSDVE(totalCat, false)}
                          </td>
                        </tr>
                      );
                    })}

                    {/* Línea Ajuste (D13) si existe */}
                    {Math.abs(centralCuentaAnio.totalAjusteUsd) > 0.01 && (
                      <tr className="bg-amber-50/40 text-amber-900">
                        <td className="py-2.5 px-3 font-bold whitespace-nowrap">
                          Ajuste (Normalizaciones D13)
                        </td>
                        {centralCuentaAnio.serieMensual.map((s) => (
                          <td
                            key={s.mes}
                            className="py-2.5 px-2.5 text-right font-mono tabular-nums whitespace-nowrap"
                          >
                            {s.sinDatos
                              ? PENDIENTE_DE_CARGA
                              : formatUSDVE(s.ajusteUsd, false)}
                          </td>
                        ))}
                        <td className="py-2.5 px-3 text-right font-mono font-bold tabular-nums whitespace-nowrap bg-amber-100/50">
                          {formatUSDVE(centralCuentaAnio.totalAjusteUsd, false)}
                        </td>
                      </tr>
                    )}
                  </tbody>
                  <tfoot className="bg-slate-100 border-t-2 border-slate-300 text-slate-900 font-bold text-xs">
                    <tr>
                      <td className="py-3 px-3 uppercase tracking-wider">
                        TOTAL GENERAL
                      </td>
                      {centralCuentaAnio.serieMensual.map((s) => (
                        <td
                          key={s.mes}
                          onDoubleClick={() =>
                            !s.sinDatos &&
                            abrirEnExplorador(
                              'todas',
                              `${activeCuenta.codigo} · ${s.mesNombre} ${s.anio}`,
                              s.totalConAjusteUsd
                            )
                          }
                          className={`py-3 px-2.5 text-right font-mono tabular-nums whitespace-nowrap ${
                            s.sinDatos
                              ? 'text-amber-700 font-sans text-[10px]'
                              : 'cursor-pointer hover:bg-blue-100/70'
                          }`}
                        >
                          {s.sinDatos
                            ? PENDIENTE_DE_CARGA
                            : formatUSDVE(s.totalConAjusteUsd, false)}
                        </td>
                      ))}
                      <td
                        onDoubleClick={() =>
                          abrirEnExplorador(
                            'todas',
                            `${activeCuenta.codigo} · Total ${filtros.anio}`,
                            centralCuentaAnio.totalGeneralUsd
                          )
                        }
                        className="py-3 px-3 text-right font-mono font-black tabular-nums whitespace-nowrap bg-slate-200/70 cursor-pointer hover:bg-blue-100/70"
                      >
                        {formatUSDVE(centralCuentaAnio.totalGeneralUsd, false)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
          )}

          {/* Grid de vales SIP solo cuando está activo el modo Compras SIP */}
          {dataMode === 'sip_compras' && (
            <ProyectosDataTable
              items={lineasProfundas}
              selectedCategoryFilter={selectedCategoryFilter}
              onClearCategoryFilter={() => setSelectedCategoryFilter('todas')}
              onSelectItem={setSelectedItemModal}
              cuentaCodigo={activeCuenta.codigo}
              proyectoCorto={activeCuenta.proyectoCorto}
              onExportExcel={handleExportProyectos}
            />
          )}
        </>
      ) : (
        <div className="bg-white p-12 rounded-2xl border border-slate-200 text-center space-y-3">
          <p className="text-sm font-bold text-slate-800">
            No se encontraron datos para la cuenta seleccionada
          </p>
          <p className="text-xs text-slate-500">
            Selecciona otro proyecto o cambia el período de análisis.
          </p>
        </div>
      )}

      <ProyectosItemModal
        item={selectedItemModal}
        onClose={() => setSelectedItemModal(null)}
      />
    </div>
  );
};
