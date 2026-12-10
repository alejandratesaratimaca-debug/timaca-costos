import { formatLocaleVE } from '../../utils/formato';
import React, { useEffect, useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  AlertCircle,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Clock,
  Download,
  Edit2,
  Filter,
  HardHat,
  Layers,
  List,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Table,
  Upload,
  User,
  WrapText,
  X,
  Zap,
} from 'lucide-react';
import EcoImportPanel from './EcoImportPanel';
import { fetchCuentasCatalogo } from '../../services/danielaApi';
import { saveCloudMdoAsignacion } from '../../services/costosCloudSync';
import { sipApiFetch } from '../../lib/sipStaticApi';
import {
  HorasHombreData,
  HorasHombreFechaGroup,
  HorasHombreIntervencion,
  HorasHombreSemanaDetalle,
} from './HorasHombreModule';

interface Props {
  data: HorasHombreData | null;
  loading: boolean;
  selectedAno: string;
  selectedMes: string;
  onChangeAno: (ano: string) => void;
  onChangeMes: (mes: string) => void;
  onRefresh: () => void;
  onEcoImported?: (result: { ano: number; mes: string; horasHombre?: HorasHombreData }) => void;
}

interface ColumnDef {
  key: string;
  label: string;
  defaultWidth: number;
  align: 'left' | 'center' | 'right';
}

const COLUMNS: ColumnDef[] = [
  { key: 'fecha', label: 'Fecha', defaultWidth: 95, align: 'left' },
  { key: 'semana', label: 'Semana', defaultWidth: 65, align: 'center' },
  { key: 'diaSemana', label: 'Día', defaultWidth: 80, align: 'center' },
  { key: 'codigo', label: 'Código', defaultWidth: 85, align: 'left' },
  { key: 'cuenta_aux', label: 'Cuenta Auxiliar', defaultWidth: 165, align: 'left' },
  { key: 'datos_descripcion', label: 'Datos.Descripcion', defaultWidth: 230, align: 'left' },
  { key: 'tipo_equipo', label: 'Tipo de Equipo', defaultWidth: 140, align: 'left' },
  { key: 'area', label: 'ÁREA', defaultWidth: 65, align: 'center' },
  { key: 'componentes', label: 'Componentes Intervenidos', defaultWidth: 210, align: 'left' },
  { key: 'motivo', label: 'Motivo', defaultWidth: 240, align: 'left' },
  { key: 'tipo_costo', label: 'Tipo de Costo', defaultWidth: 145, align: 'left' },
  { key: 'trabajador', label: 'Trabajador (unificado)', defaultWidth: 185, align: 'left' },
  { key: 'hh', label: 'Horas Trabajadas', defaultWidth: 75, align: 'right' },
  { key: 'paquete_semanal', label: 'Paquete Semanal', defaultWidth: 95, align: 'right' },
  { key: 'tarifa', label: 'Costo Hora Hombre', defaultWidth: 85, align: 'right' },
  { key: 'total_usd', label: 'Total a Pagar ($)', defaultWidth: 115, align: 'right' },
];

const fmtUsd = (v: number | undefined | null, dec = 2) =>
  `$${formatLocaleVE(Number(v || 0), { minimumFractionDigits: dec, maximumFractionDigits: dec })}`;

const fmtHrs = (v: number | undefined | null) =>
  `${formatLocaleVE(Math.round(Number(v || 0)))} Hrs`;

const isSinCuenta = (c?: string | null) => !c || c.trim() === '' || c.trim() === '—';

export default function MdoTablaModule({
  data,
  loading,
  selectedAno,
  selectedMes,
  onChangeAno,
  onChangeMes,
  onRefresh,
  onEcoImported,
}: Props) {
  const [viewMode, setViewMode] = useState<'dinamica' | 'categorias' | 'sabana'>('dinamica');
  const [expandedWeeks, setExpandedWeeks] = useState<Record<string, boolean>>({});
  const [expandedFechas, setExpandedFechas] = useState<Record<string, boolean>>({});
  const [selectedSemanaFilter, setSelectedSemanaFilter] = useState<string>('TODAS');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [showSyncPanel, setShowSyncPanel] = useState<boolean>(false);
  const [onlySinCuenta, setOnlySinCuenta] = useState<boolean>(false);

  // Anchos de columnas configurables y arrastrables
  const initialWidths = useMemo(() => {
    const map: Record<string, number> = {};
    COLUMNS.forEach((c) => {
      map[c.key] = c.defaultWidth;
    });
    return map;
  }, []);

  const [colWidths, setColWidths] = useState<Record<string, number>>(initialWidths);
  const [textWrap, setTextWrap] = useState<boolean>(false);

  const handleResetColWidths = () => {
    setColWidths(initialWidths);
  };

  // Drag para alargar / acortar columnas
  const startResizing = (colKey: string, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const startX = e.clientX;
    const startWidth = colWidths[colKey] || 100;

    const handleMouseMove = (moveEvent: MouseEvent) => {
      const delta = moveEvent.clientX - startX;
      const newWidth = Math.max(45, startWidth + delta);
      setColWidths((prev) => ({ ...prev, [colKey]: newWidth }));
    };

    const handleMouseUp = () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
      document.body.style.cursor = 'default';
      document.body.style.userSelect = 'auto';
    };

    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
  };

  // Estado del Modal de Asignar Cuenta Auxiliar
  interface ModalTarget {
    id?: number;
    codigo: string;
    cuenta_aux?: string;
    descripcion?: string;
    datos_descripcion?: string;
    trabajador?: string;
    fecha?: string;
    semana?: number;
  }
  const [modalTarget, setModalTarget] = useState<ModalTarget | null>(null);
  const [modalCuentaInput, setModalCuentaInput] = useState<string>('');
  const [modalDescripcionInput, setModalDescripcionInput] = useState<string>('');
  const [modalTipoCostoInput, setModalTipoCostoInput] = useState<string>('Mantto Flota (OPEX)');
  const [modalTipoEquipoInput, setModalTipoEquipoInput] = useState<string>('');
  const [modalApplyAll, setModalApplyAll] = useState<boolean>(true);
  const [isSavingCuenta, setIsSavingCuenta] = useState<boolean>(false);
  const [assignFeedback, setAssignFeedback] = useState<{ type: 'success' | 'error'; msg: string } | null>(null);
  const [cuentasCatalogo, setCuentasCatalogo] = useState<
    Array<{ cuenta: string; descripcion: string; tipo_equipo: string; tipo_costo?: string }>
  >([]);
  const [loadingCatalogo, setLoadingCatalogo] = useState<boolean>(false);
  const [showCatalogDropdown, setShowCatalogDropdown] = useState<boolean>(false);

  // Detección automática de Tipo de Costo según prefijos o palabras clave
  const detectTipoCosto = (cta: string, desc: string, fallback?: string): string => {
    const upCta = cta.toUpperCase().trim();
    const upDesc = desc.toUpperCase();
    if (
      upCta.startsWith('SS-H') ||
      upCta.startsWith('TT-H') ||
      upCta.startsWith('EE-H') ||
      upCta.startsWith('TT-G') ||
      upCta.startsWith('SS-G') ||
      upCta.startsWith('EE-G') ||
      upCta.startsWith('TT-A-C-208') ||
      upDesc.includes('HERRAMIENTAS') ||
      upDesc.includes('GALPON') ||
      upDesc.includes('INFRAESTRUCTURA') ||
      upDesc.includes('ACCESORIOS')
    ) {
      return 'Mantto Infraestructura (OPEX)';
    }
    if (upCta.startsWith('TTI') || upCta.startsWith('ESI')) return 'Interno';
    if (upCta.startsWith('TTE') || upCta.startsWith('EEE-C-0') || upCta.startsWith('ESE')) return 'Externo';
    if (upCta.startsWith('TT-A') || upCta.startsWith('EE-A')) return 'Admon';
    if (upCta.startsWith('TT-S') || upCta.startsWith('EE-S')) return 'Socio';
    return fallback || 'Mantto Flota (OPEX)';
  };

  // Cargar catálogo de cuentas auxiliares existentes
  useEffect(() => {
    if (modalTarget && cuentasCatalogo.length === 0 && !loadingCatalogo) {
      setLoadingCatalogo(true);
      fetchCuentasCatalogo()
        .then((res) => {
          if (res?.cuentas) setCuentasCatalogo(res.cuentas);
        })
        .catch((err) => console.error('Error cargando catalogo:', err))
        .finally(() => setLoadingCatalogo(false));
    }
  }, [modalTarget, cuentasCatalogo.length, loadingCatalogo]);

  const selectCatalogItem = (cat: { cuenta: string; descripcion: string; tipo_equipo: string; tipo_costo?: string }) => {
    setModalCuentaInput(cat.cuenta);
    if (cat.descripcion) setModalDescripcionInput(cat.descripcion);
    const tc = cat.tipo_costo || detectTipoCosto(cat.cuenta, cat.descripcion || '');
    setModalTipoCostoInput(tc);
    if (cat.cuenta.trim().toUpperCase() === 'TT-A-C-700') {
      setModalTipoEquipoInput('Centro de Recreación');
    } else if (cat.tipo_equipo && !((tc === 'Admon' || tc === 'Socio') && cat.tipo_equipo === 'Mantenimiento y Adecuaciones')) {
      setModalTipoEquipoInput(cat.tipo_equipo);
    } else if (tc === 'Socio') {
      setModalTipoEquipoInput('Cuenta socio');
    } else if (tc === 'Admon') {
      setModalTipoEquipoInput('Admon');
    } else if (tc === 'Mantto Infraestructura (OPEX)') {
      setModalTipoEquipoInput('Mantenimiento y Adecuaciones');
    }
    setShowCatalogDropdown(false);
  };

  const openAssignModal = (r: {
    id?: number;
    codigo?: string;
    cuenta_aux?: string;
    descripcion?: string;
    datos_descripcion?: string;
    tipo_costo?: string;
    tipo_equipo?: string;
    trabajador?: string;
    fecha?: string;
    semana?: number;
  }) => {
    const code = r.codigo || '';
    const initialCta = isSinCuenta(r.cuenta_aux) ? '' : r.cuenta_aux || '';
    const initialDesc = r.datos_descripcion || r.descripcion || '';
    const initialTc = detectTipoCosto(initialCta, initialDesc, r.tipo_costo);
    setModalTarget({
      id: r.id,
      codigo: code,
      cuenta_aux: initialCta,
      descripcion: r.descripcion,
      datos_descripcion: r.datos_descripcion,
      trabajador: r.trabajador,
      fecha: r.fecha,
      semana: r.semana,
    });
    setModalCuentaInput(initialCta);
    setModalDescripcionInput(initialDesc);
    setModalTipoCostoInput(initialTc);
    setModalTipoEquipoInput(r.tipo_equipo || '');
    setModalApplyAll(code.trim().toUpperCase() !== 'LIMPIEZA');
    setAssignFeedback(null);
    setShowCatalogDropdown(false);
  };

  const handleSaveCuenta = async () => {
    if (!modalTarget) return;
    const cTrim = modalCuentaInput.trim();
    if (!cTrim) {
      setAssignFeedback({ type: 'error', msg: 'Por favor ingresa o selecciona una cuenta auxiliar.' });
      return;
    }

    setIsSavingCuenta(true);
    setAssignFeedback(null);
    try {
      const cloudRes = await saveCloudMdoAsignacion({
        id: modalTarget.id,
        codigo: modalTarget.codigo,
        cuentaAux: cTrim,
        datosDescripcion: modalDescripcionInput.trim(),
        tipoCosto: modalTipoCostoInput,
        tipoEquipo: modalTipoEquipoInput.trim(),
        aplicarATodoElEquipo: modalApplyAll,
        ano: Number(selectedAno),
        mes: selectedMes,
      });

      let tunnelData: any = null;
      try {
        const resp = await sipApiFetch('/api/horas-hombre/asignar-cuenta', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            id: modalTarget.id,
            codigo: modalTarget.codigo,
            cuentaAux: cTrim,
            datosDescripcion: modalDescripcionInput.trim(),
            tipoCosto: modalTipoCostoInput,
            tipoEquipo: modalTipoEquipoInput.trim(),
            aplicarATodoElEquipo: modalApplyAll,
            ano: Number(selectedAno),
            mes: selectedMes,
          }),
        });
        tunnelData = await resp.json();
      } catch {
        // Ignorar fallo de túnel si ya persistió en Supabase / local
      }

      if (tunnelData && tunnelData.success && tunnelData.horasHombre && onEcoImported) {
        setAssignFeedback({
          type: 'success',
          msg: tunnelData.message || `Cuenta ${cTrim} guardada (${modalTipoCostoInput}).`,
        });
        onEcoImported({
          ano: Number(selectedAno),
          mes: selectedMes,
          horasHombre: tunnelData.horasHombre,
        });
      } else {
        setAssignFeedback({
          type: 'success',
          msg: cloudRes.cloudSaved
            ? `✓ Cuenta ${cTrim} guardada en Supabase Cloud (${modalTipoCostoInput}).`
            : cloudRes.schemaMissing
              ? `Cuenta ${cTrim} guardada en tu navegador. Falta correr el SQL de sincronización en Supabase.`
              : `Cuenta ${cTrim} guardada en sesión local (${modalTipoCostoInput}).`,
        });
        onRefresh();
      }

      setTimeout(() => {
        setModalTarget(null);
        setAssignFeedback(null);
      }, 1100);
    } catch (err: any) {
      setAssignFeedback({ type: 'error', msg: err.message || 'Error guardando cuenta' });
    } finally {
      setIsSavingCuenta(false);
    }
  };

  // Conteo de registros sin cuenta auxiliar en el mes
  const sinCuentaCount = useMemo(() => {
    return (data?.registrosDetalle || []).filter((r) => isSinCuenta(r.cuenta_aux)).length;
  }, [data]);

  // Semanas detalle
  const semanasDetalle = useMemo(() => {
    return data?.fechasDetalle || [];
  }, [data]);

  const toggleWeek = (semKey: string | number) => {
    const k = String(semKey);
    setExpandedWeeks((prev) => ({ ...prev, [k]: !prev[k] }));
  };

  const toggleFecha = (fechaKey: string) => {
    setExpandedFechas((prev) => ({ ...prev, [fechaKey]: !prev[fechaKey] }));
  };

  const expandAll = () => {
    const nextWeeks: Record<string, boolean> = {};
    const nextFechas: Record<string, boolean> = {};
    for (const sem of semanasDetalle) {
      nextWeeks[String(sem.semana)] = true;
      for (const f of sem.fechas) {
        nextFechas[f.fecha] = true;
      }
    }
    setExpandedWeeks(nextWeeks);
    setExpandedFechas(nextFechas);
  };

  const collapseAll = () => {
    setExpandedWeeks({});
    setExpandedFechas({});
  };

  // Filtrado de la vista dinámica
  const filteredSemanas = useMemo(() => {
    if (!semanasDetalle.length) return [];
    const q = (searchTerm || '').toLowerCase().trim();

    return semanasDetalle
      .filter((sem) => {
        if (selectedSemanaFilter !== 'TODAS' && String(sem.semana) !== selectedSemanaFilter) {
          return false;
        }
        return true;
      })
      .map((sem) => {
        const filteredFechas = (sem.fechas || [])
          .map((f) => {
            const matchesInter = (f.intervenciones || []).filter((it) => {
              if (onlySinCuenta && !isSinCuenta(it.cuenta_aux)) return false;
              if (!q) return true;
              return (
                (it.trabajador || '').toLowerCase().includes(q) ||
                (it.cuenta_aux || '').toLowerCase().includes(q) ||
                (it.codigo || '').toLowerCase().includes(q) ||
                (it.descripcion || '').toLowerCase().includes(q) ||
                (it.tipo_equipo || '').toLowerCase().includes(q)
              );
            });
            if (matchesInter.length > 0 || (!onlySinCuenta && !q && ((f.fecha || '').includes(q) || (f.diaSemana || '').toLowerCase().includes(q)))) {
              return {
                ...f,
                intervenciones: matchesInter,
                totalHh: matchesInter.reduce((sum, x) => sum + x.hh, 0),
                totalUsd: matchesInter.reduce((sum, x) => sum + x.total_usd, 0),
                trabajadoresCount: new Set(matchesInter.map((x) => x.trabajador)).size,
              };
            }
            return null;
          })
          .filter(Boolean) as HorasHombreFechaGroup[];

        return {
          ...sem,
          fechas: filteredFechas.filter((f) => f.intervenciones.length > 0),
          totalHh: filteredFechas.reduce((sum, x) => sum + x.totalHh, 0),
          totalUsd: filteredFechas.reduce((sum, x) => sum + x.totalUsd, 0),
        };
      })
      .filter((sem) => sem.fechas.length > 0);
  }, [semanasDetalle, selectedSemanaFilter, searchTerm, onlySinCuenta]);

  // Registros planos filtrados para sábana
  const filteredRegistros = useMemo(() => {
    const list = data?.registrosDetalle || [];
    const q = (searchTerm || '').toLowerCase().trim();
    return list.filter((r) => {
      if (selectedSemanaFilter !== 'TODAS' && String(r.semana) !== selectedSemanaFilter) {
        return false;
      }
      if (onlySinCuenta && !isSinCuenta(r.cuenta_aux)) {
        return false;
      }
      if (!q) return true;
      return (
        (r.trabajador || '').toLowerCase().includes(q) ||
        (r.cuenta_aux || '').toLowerCase().includes(q) ||
        (r.codigo || '').toLowerCase().includes(q) ||
        (r.descripcion || '').toLowerCase().includes(q) ||
        (r.tipo_equipo || '').toLowerCase().includes(q) ||
        (r.fecha || '').includes(q)
      );
    });
  }, [data, selectedSemanaFilter, searchTerm, onlySinCuenta]);

  // Paginación para vista Sábana
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(100);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, selectedSemanaFilter, selectedMes, selectedAno, pageSize, onlySinCuenta]);

  const totalFilteredCount = filteredRegistros.length;
  const totalPages = pageSize === 0 ? 1 : Math.max(1, Math.ceil(totalFilteredCount / (pageSize || 1)));
  const safeCurrentPage = Math.min(Math.max(1, currentPage), totalPages);

  const paginatedRegistros = useMemo(() => {
    if (pageSize === 0) return filteredRegistros;
    const start = (safeCurrentPage - 1) * pageSize;
    return filteredRegistros.slice(start, start + pageSize);
  }, [filteredRegistros, safeCurrentPage, pageSize]);

  // Exportar Excel
  const handleExportExcel = () => {
    if (!data || !data.hasData) return;
    const wb = XLSX.utils.book_new();

    // Hoja 1: Resumen por Semana
    const resumenSemanas = (data.semanas || []).map((s) => ({
      Semana: `Semana ${s.semana}`,
      Periodo: s.label,
      Desde: s.fechaDesde,
      Hasta: s.fechaHasta,
      'Cant. Trabajadores': s.trabajadoresCount,
      'Horas Hombre (HH)': s.hh,
      'Costo Total MOD ($)': s.costoUsd,
      'Tarifa Promedio ($/hr)': s.tarifaPromedio,
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(resumenSemanas), 'Resumen Semanal');

    // Hoja 2: Sábana Detallada con los 16 membretes exactos solicitados
    const detalleRows = (data.registrosDetalle || []).map((r) => ({
      Fecha: r.fecha,
      Semana: r.semana,
      Día: r.diaSemana,
      Código: r.codigo || '',
      'Cuenta Auxiliar': r.cuenta_aux || '',
      'Datos.Descripcion': r.datos_descripcion || r.descripcion || '',
      'Tipo de Equipo': r.tipo_equipo || '',
      ÁREA: r.area || 'ECO',
      'Componentes Intervenidos': r.componentes || '',
      Motivo: r.motivo || r.descripcion || '',
      'Tipo de Costo': r.tipo_costo || 'Mantto Flota (OPEX)',
      'Trabajador (unificado)': r.trabajador || '',
      'Horas Trabajadas': r.hh,
      'Paquete Semanal': r.paquete_semanal || 130,
      'Costo Hora Hombre': r.tarifa,
      'Total a Pagar ($)': r.total_usd,
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(detalleRows), 'Horas Hombre');

    const fileName = `MDO_Horas_Hombre_${selectedMes}_${selectedAno}.xlsx`;
    XLSX.writeFile(wb, fileName);
  };

  // Filtrado de catálogo para autocompletar en el modal
  const filteredCatalogo = useMemo(() => {
    if (!cuentasCatalogo.length) return [];
    const q = (modalCuentaInput || '').toLowerCase().trim();
    if (!q) return cuentasCatalogo.slice(0, 15);
    return cuentasCatalogo
      .filter((c) => (c.cuenta || '').toLowerCase().includes(q) || (c.descripcion || '').toLowerCase().includes(q))
      .slice(0, 20);
  }, [cuentasCatalogo, modalCuentaInput]);

  return (
    <div className="space-y-5 animate-fadeIn">
      {/* 1. BARRA DE CONTROL PRINCIPAL: AÑO, MES, FILTROS Y BOTÓN GOOGLE SHEETS */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0f2952] text-white shadow-xs shrink-0">
            <HardHat className="h-5 w-5" />
          </div>
          <div>
            <div className="text-base font-extrabold text-slate-900 flex items-center gap-2">
              Mano de Obra Directa (MDO)
              <span className="text-xs px-2 py-0.5 rounded-full font-bold bg-blue-100 text-[#0f2952] border border-blue-200">
                {data?.selectedMesNombre || selectedMes} {selectedAno}
              </span>
            </div>
            <p className="text-xs text-slate-500">
              Control analítico semana por semana, fecha por fecha y desglose de intervenciones ECO.
            </p>
          </div>
        </div>

        {/* SELECTORES DE FECHA Y ACCIONES */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Selector de Año */}
          <div className="flex items-center gap-1.5 border border-slate-200 rounded-lg bg-slate-50 px-2.5 py-1 text-xs">
            <Calendar className="w-3.5 h-3.5 text-slate-500" />
            <select
              value={selectedAno}
              onChange={(e) => onChangeAno(e.target.value)}
              className="bg-transparent font-bold text-slate-800 outline-none cursor-pointer"
            >
              <option value="2026">2026</option>
              <option value="2025">2025</option>
              <option value="2024">2024</option>
            </select>
          </div>

          {/* Selector de Mes */}
          <div className="flex items-center gap-1.5 border border-slate-200 rounded-lg bg-slate-50 px-2.5 py-1 text-xs">
            <select
              value={selectedMes}
              onChange={(e) => onChangeMes(e.target.value)}
              className="bg-transparent font-bold text-slate-800 capitalize outline-none cursor-pointer"
            >
              {data?.mesesDisponibles && data.mesesDisponibles.length > 0 ? (
                data.mesesDisponibles.map((m) => (
                  <option key={m.key} value={m.key}>
                    {m.label} {m.hh > 0 ? `(${Math.round(m.hh)} HH)` : '(Sin HH)'}
                  </option>
                ))
              ) : (
                <>
                  <option value="enero">Enero</option>
                  <option value="febrero">Febrero</option>
                  <option value="marzo">Marzo</option>
                  <option value="abril">Abril</option>
                  <option value="mayo">Mayo</option>
                  <option value="junio">Junio</option>
                  <option value="julio">Julio</option>
                  <option value="agosto">Agosto</option>
                  <option value="septiembre">Septiembre</option>
                  <option value="octubre">Octubre</option>
                  <option value="noviembre">Noviembre</option>
                  <option value="diciembre">Diciembre</option>
                </>
              )}
            </select>
          </div>

          {/* Botón Actualizar */}
          <button
            type="button"
            onClick={onRefresh}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Actualizar
          </button>

          {/* Botón Sincronizar Google Sheets en vivo */}
          <button
            type="button"
            onClick={() => setShowSyncPanel((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs cursor-pointer transition-all hover:shadow"
            title="Conectar a Google Sheets y absorber respuestas del formulario en tiempo real"
          >
            <Zap className="w-3.5 h-3.5 fill-current" />
            {showSyncPanel ? 'Cerrar Conector' : 'Sincronizar Google Sheets'}
          </button>

          {/* Exportar Excel */}
          <button
            type="button"
            onClick={handleExportExcel}
            disabled={!data || !data.hasData}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0f2952] hover:bg-[#163a72] disabled:opacity-40 text-white text-xs font-bold cursor-pointer transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            Exportar Excel
          </button>
        </div>
      </div>

      {/* PANEL DE SINCRONIZACIÓN GOOGLE SHEETS / SUBIDA MANUAL */}
      {showSyncPanel && (
        <div className="bg-white border-2 border-emerald-300 rounded-xl p-5 shadow-sm space-y-3">
          <div className="flex items-center justify-between pb-2 border-b border-emerald-100">
            <div className="font-bold text-sm text-slate-900 flex items-center gap-2">
              <Zap className="w-4 h-4 text-emerald-600 fill-current" />
              Conector Directo Google Sheets (Respuestas de Formulario)
            </div>
            <button
              type="button"
              onClick={() => setShowSyncPanel(false)}
              className="text-xs font-bold text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              ✕ Cerrar
            </button>
          </div>
          <EcoImportPanel
            compact
            autoSyncSheets
            onSuccess={(res) => {
              setShowSyncPanel(false);
              if (onEcoImported) onEcoImported(res);
              else onRefresh();
            }}
          />
        </div>
      )}

      {/* 2. KPIS DEL MES SELECCIONADO */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-3.5 shadow-xs">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
            Horas Hombre Totales
          </div>
          <div className="text-2xl font-black text-[#0f2952] mt-1 tabular-nums">
            {fmtHrs(data?.kpis.hhTotal)}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            {data?.semanas.length || 0} semanas registradas
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-3.5 shadow-xs">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
            Costo Total MOD
          </div>
          <div className="text-2xl font-black text-emerald-700 mt-1 tabular-nums">
            {fmtUsd(data?.kpis.costoTotalMod, 2)}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            Tarifa prom: ${Number(data?.kpis.tarifaPromedio || 0).toFixed(2)}/hr
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-3.5 shadow-xs">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
            N° de Trabajadores
          </div>
          <div className="text-2xl font-black text-slate-900 mt-1 tabular-nums">
            {data?.kpis.trabajadoresTotal || 0}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            Personal propio activo en el mes
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-3.5 shadow-xs">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
            Total Partes / Filas
          </div>
          <div className="text-2xl font-black text-slate-900 mt-1 tabular-nums">
            {formatLocaleVE((data?.registrosDetalle?.length || 0))}
          </div>
          <div className="text-[11px] flex items-center justify-between mt-0.5">
            <span className="text-slate-500">Intervenciones ECO</span>
            {sinCuentaCount > 0 && (
              <span className="font-bold text-amber-600 bg-amber-50 px-1.5 py-0.2 rounded border border-amber-200">
                {sinCuentaCount} sin cuenta
              </span>
            )}
          </div>
        </div>
      </div>

      {/* 3. BARRA DE HERRAMIENTAS DE TABLA: BUSCADOR, FILTRO POR SEMANA Y MODO DE VISTA */}
      <div className="bg-white border border-slate-200 rounded-xl p-3 shadow-xs flex flex-wrap items-center justify-between gap-3">
        {/* Switch de modo de vista */}
        <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg text-xs font-semibold">
          <button
            type="button"
            onClick={() => setViewMode('dinamica')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md transition-all cursor-pointer ${
              viewMode === 'dinamica'
                ? 'bg-white text-[#0f2952] font-bold shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            Semanas y Fechas (Dinámica)
          </button>
          <button
            type="button"
            onClick={() => setViewMode('categorias')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md transition-all cursor-pointer ${
              viewMode === 'categorias'
                ? 'bg-white text-[#0f2952] font-bold shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Table className="w-3.5 h-3.5" />
            Por Categorías de Flota
          </button>
          <button
            type="button"
            onClick={() => setViewMode('sabana')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md transition-all cursor-pointer ${
              viewMode === 'sabana'
                ? 'bg-white text-[#0f2952] font-bold shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <List className="w-3.5 h-3.5" />
            Sábana Detallada ({filteredRegistros.length})
          </button>
        </div>

        {/* Filtros dinámicos */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {/* Botón Filtro Rápido "Sin Cuenta Auxiliar" */}
          <button
            type="button"
            onClick={() => setOnlySinCuenta((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border font-bold text-xs transition-colors cursor-pointer ${
              onlySinCuenta
                ? 'bg-amber-500 text-white border-amber-600 shadow-xs'
                : sinCuentaCount > 0
                ? 'bg-amber-50 hover:bg-amber-100 text-amber-900 border-amber-300'
                : 'bg-slate-50 text-slate-500 border-slate-200'
            }`}
            title="Ver exclusivamente los partes que no tienen cuenta auxiliar asignada"
          >
            <AlertCircle className="w-3.5 h-3.5" />
            Sin Cuenta ({sinCuentaCount})
          </button>

          {/* Filtro de Semana */}
          <div className="flex items-center gap-1 border border-slate-200 rounded-lg px-2.5 py-1.5 bg-slate-50">
            <Filter className="w-3.5 h-3.5 text-slate-500" />
            <select
              value={selectedSemanaFilter}
              onChange={(e) => setSelectedSemanaFilter(e.target.value)}
              className="bg-transparent font-medium text-slate-800 outline-none cursor-pointer"
            >
              <option value="TODAS">Todas las semanas</option>
              {data?.semanas.map((s) => (
                <option key={s.semana} value={String(s.semana)}>
                  Semana {s.semana} ({s.label})
                </option>
              ))}
            </select>
          </div>

          {/* Buscador */}
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Buscar trabajador, equipo, cuenta…"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-8 pr-3 py-1.5 border border-slate-200 rounded-lg text-xs w-44 sm:w-56 outline-none focus:border-blue-500 bg-white"
            />
          </div>

          {/* Botones de ajuste de columnas en vista Sábana */}
          {viewMode === 'sabana' && (
            <div className="flex items-center gap-1.5">
              {/* Toggle de texto multilínea vs una línea */}
              <button
                type="button"
                onClick={() => setTextWrap((v) => !v)}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
                  textWrap
                    ? 'bg-blue-50 text-blue-800 border-blue-300'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
                title={textWrap ? 'Cambiar a texto en una sola línea (compacto)' : 'Ajustar texto en varias líneas para leer descripciones largas completas'}
              >
                <WrapText className="w-3.5 h-3.5 text-slate-600" />
                {textWrap ? 'Una sola línea' : 'Ajustar texto (Wrap)'}
              </button>

              {/* Botón para restablecer anchos de columnas */}
              <button
                type="button"
                onClick={handleResetColWidths}
                className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 hover:text-slate-900 text-xs font-medium cursor-pointer"
                title="Restablecer los anchos originales de las columnas"
              >
                <RotateCcw className="w-3 h-3" />
                Anchos iniciales
              </button>
            </div>
          )}

          {/* Botones Expandir / Colapsar Todo */}
          {viewMode === 'dinamica' && (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={expandAll}
                className="px-2 py-1 rounded border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[11px] font-semibold text-slate-700 cursor-pointer"
              >
                Expandir Todo
              </button>
              <button
                type="button"
                onClick={collapseAll}
                className="px-2 py-1 rounded border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[11px] font-semibold text-slate-700 cursor-pointer"
              >
                Colapsar
              </button>
            </div>
          )}
        </div>
      </div>

      {/* 4. CONTENIDO PRINCIPAL SEGÚN EL MODO DE VISTA */}
      {!data || !data.hasData ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center shadow-xs">
          <Clock className="w-12 h-12 text-slate-300 mx-auto mb-3" />
          <div className="text-base font-bold text-slate-800">
            Sin registros de Mano de Obra (ECO) para {data?.selectedMesNombre || selectedMes} {selectedAno}
          </div>
          <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
            Puedes sincronizar las respuestas del formulario en vivo de Google Sheets con un solo clic.
          </p>
          <div className="mt-4">
            <button
              type="button"
              onClick={() => setShowSyncPanel(true)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm cursor-pointer transition-all hover:shadow"
            >
              <Zap className="w-4 h-4 fill-current" />
              Sincronizar Google Sheets en vivo
            </button>
          </div>
        </div>
      ) : viewMode === 'dinamica' ? (
        /* VISTA DINÁMICA: SEMANA -> FECHA -> TRABAJADOR (TAL CUAL LA TABLA DINÁMICA DE EXCEL) */
        <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-[#0f2952] text-white text-[11px] font-bold border-b border-slate-200">
                  <th className="py-2.5 px-3 text-left">Etiqueta de Fila (Semana / Fecha / Trabajador)</th>
                  <th className="py-2.5 px-3 text-left">Cuenta Auxiliar / Cód</th>
                  <th className="py-2.5 px-3 text-left">Descripción del Equipo / Intervención</th>
                  <th className="py-2.5 px-3 text-left">Categoría Flota</th>
                  <th className="py-2.5 px-3 text-right">Horas Trabajadas (HH)</th>
                  <th className="py-2.5 px-3 text-right">Tarifa ($/hr)</th>
                  <th className="py-2.5 px-3 text-right">Costo MOD ($)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredSemanas.map((sem) => {
                  const isWeekOpen = expandedWeeks[String(sem.semana)] !== false;
                  return (
                    <React.Fragment key={sem.semana}>
                      {/* FILA DE SEMANA (NIVEL 1) */}
                      <tr
                        onClick={() => toggleWeek(sem.semana)}
                        className="bg-slate-100/90 hover:bg-blue-50/70 font-bold text-slate-900 cursor-pointer select-none transition-colors border-t-2 border-slate-300"
                      >
                        <td className="py-2 px-3 flex items-center gap-2">
                          {isWeekOpen ? (
                            <ChevronDown className="w-4 h-4 text-blue-700 shrink-0" />
                          ) : (
                            <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                          )}
                          <span className="font-extrabold text-[#0f2952]">Semana {sem.semana}</span>
                          <span className="text-slate-600 font-semibold">({sem.label})</span>
                          <span className="text-[10px] font-normal px-2 py-0.5 rounded-full bg-slate-200 text-slate-700">
                            {sem.fechas.length} {sem.fechas.length === 1 ? 'día' : 'días'}
                          </span>
                        </td>
                        <td className="py-2 px-3 text-slate-500 font-mono text-[11px]">
                          {sem.trabajadoresCount} trabajadores
                        </td>
                        <td className="py-2 px-3 text-slate-500 text-[11px]">Subtotal Semana {sem.semana}</td>
                        <td className="py-2 px-3 text-slate-500">—</td>
                        <td className="py-2 px-3 text-right font-mono font-extrabold text-[#0f2952]">
                          {fmtHrs(sem.totalHh)}
                        </td>
                        <td className="py-2 px-3 text-right font-mono text-slate-600">
                          {sem.totalHh > 0 ? (sem.totalUsd / sem.totalHh).toFixed(2) : '—'}
                        </td>
                        <td className="py-2 px-3 text-right font-mono font-black text-emerald-800">
                          {fmtUsd(sem.totalUsd)}
                        </td>
                      </tr>

                      {/* SI LA SEMANA ESTÁ EXPANDIDA, MOSTRAMOS SUS FECHAS (NIVEL 2) */}
                      {isWeekOpen &&
                        sem.fechas.map((f) => {
                          const isFechaOpen = expandedFechas[f.fecha] !== false;
                          return (
                            <React.Fragment key={f.fecha}>
                              {/* FILA DE FECHA (NIVEL 2) */}
                              <tr
                                onClick={() => toggleFecha(f.fecha)}
                                className="bg-slate-50/80 hover:bg-slate-100/90 font-semibold text-slate-800 cursor-pointer select-none transition-colors border-t border-slate-200"
                              >
                                <td className="py-1.5 px-3 pl-8 flex items-center gap-2">
                                  {isFechaOpen ? (
                                    <ChevronDown className="w-3.5 h-3.5 text-slate-600 shrink-0" />
                                  ) : (
                                    <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                  )}
                                  <span className="font-mono font-bold text-slate-900">{f.fecha}</span>
                                  {f.diaSemana && (
                                    <span className="text-[11px] font-medium text-slate-500 capitalize">
                                      ({f.diaSemana})
                                    </span>
                                  )}
                                  <span className="text-[10px] text-slate-400 font-normal">
                                    · {f.intervenciones.length} registros
                                  </span>
                                </td>
                                <td className="py-1.5 px-3 text-[11px] text-slate-500">
                                  {f.trabajadoresCount} trab.
                                </td>
                                <td className="py-1.5 px-3 text-[11px] text-slate-400 italic">Subtotal del día</td>
                                <td className="py-1.5 px-3 text-slate-400">—</td>
                                <td className="py-1.5 px-3 text-right font-mono font-bold text-slate-800">
                                  {fmtHrs(f.totalHh)}
                                </td>
                                <td className="py-1.5 px-3 text-right font-mono text-slate-500">
                                  {f.totalHh > 0 ? (f.totalUsd / f.totalHh).toFixed(2) : '—'}
                                </td>
                                <td className="py-1.5 px-3 text-right font-mono font-bold text-emerald-700">
                                  {fmtUsd(f.totalUsd)}
                                </td>
                              </tr>

                              {/* SI LA FECHA ESTÁ EXPANDIDA, MOSTRAMOS LOS TRABAJADORES (NIVEL 3) */}
                              {isFechaOpen &&
                                f.intervenciones.map((it, idx) => (
                                  <tr key={`${f.fecha}-${idx}`} className="hover:bg-blue-50/40 text-[11px]">
                                    <td className="py-1.5 px-3 pl-14 flex items-center gap-2 text-slate-900">
                                      <User className="w-3 h-3 text-slate-400 shrink-0" />
                                      <span className="font-semibold">{it.trabajador}</span>
                                      {it.cargo && (
                                        <span className="text-[10px] text-slate-400">({it.cargo})</span>
                                      )}
                                    </td>
                                    <td className="py-1.5 px-3 font-mono text-slate-700">
                                      {isSinCuenta(it.cuenta_aux) ? (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            openAssignModal({
                                              id: it.id,
                                              codigo: it.codigo,
                                              cuenta_aux: it.cuenta_aux,
                                              descripcion: it.descripcion,
                                              trabajador: it.trabajador,
                                              fecha: f.fecha,
                                              semana: sem.semana,
                                            })
                                          }
                                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-100 hover:bg-amber-200 text-amber-900 border border-amber-300 font-bold text-[10px] cursor-pointer shadow-xs transition-colors"
                                          title="Asignar cuenta auxiliar a este parte"
                                        >
                                          <Plus className="w-2.5 h-2.5" />
                                          + Asignar Cuenta
                                        </button>
                                      ) : (
                                        <div className="flex items-center gap-1.5 group">
                                          <span className="font-semibold">{it.cuenta_aux}</span>
                                          {it.codigo && it.codigo !== it.cuenta_aux && (
                                            <span className="text-[10px] text-slate-400">({it.codigo})</span>
                                          )}
                                          <button
                                            type="button"
                                            onClick={() =>
                                              openAssignModal({
                                                id: it.id,
                                                codigo: it.codigo,
                                                cuenta_aux: it.cuenta_aux,
                                                descripcion: it.descripcion,
                                                trabajador: it.trabajador,
                                                fecha: f.fecha,
                                                semana: sem.semana,
                                              })
                                            }
                                            className="opacity-0 group-hover:opacity-100 text-slate-400 hover:text-blue-600 transition-opacity p-0.5 cursor-pointer"
                                            title="Modificar cuenta auxiliar"
                                          >
                                            <Edit2 className="w-2.5 h-2.5" />
                                          </button>
                                        </div>
                                      )}
                                    </td>
                                    <td
                                      className="py-1.5 px-3 text-slate-700 max-w-[280px] truncate"
                                      title={it.descripcion}
                                    >
                                      {it.descripcion || '—'}
                                    </td>
                                    <td className="py-1.5 px-3 text-slate-600 whitespace-nowrap">
                                      <span className="inline-block px-1.5 py-0.5 rounded text-[10px] bg-slate-100 text-slate-700 font-medium">
                                        {it.tipo_equipo}
                                      </span>
                                    </td>
                                    <td className="py-1.5 px-3 text-right font-mono font-semibold text-slate-900">
                                      {it.hh}
                                    </td>
                                    <td className="py-1.5 px-3 text-right font-mono text-slate-600">
                                      {it.tarifa.toFixed(4)}
                                    </td>
                                    <td className="py-1.5 px-3 text-right font-mono font-bold text-slate-900">
                                      {fmtUsd(it.total_usd)}
                                    </td>
                                  </tr>
                                ))}
                            </React.Fragment>
                          );
                        })}
                    </React.Fragment>
                  );
                })}

                {/* FILA DE TOTAL GENERAL */}
                <tr className="bg-slate-900 text-white font-extrabold text-xs border-t-2 border-slate-900">
                  <td className="py-3 px-3 uppercase tracking-wider">TOTAL GENERAL ({selectedMes.toUpperCase()} {selectedAno})</td>
                  <td className="py-3 px-3 font-mono">{data.kpis.trabajadoresTotal} Trabajadores</td>
                  <td className="py-3 px-3">—</td>
                  <td className="py-3 px-3">—</td>
                  <td className="py-3 px-3 text-right font-mono text-sm text-blue-200">
                    {fmtHrs(data.kpis.hhTotal)}
                  </td>
                  <td className="py-3 px-3 text-right font-mono text-slate-300">
                    ${Number(data.kpis.tarifaPromedio || 0).toFixed(2)}
                  </td>
                  <td className="py-3 px-3 text-right font-mono text-sm text-emerald-300">
                    {fmtUsd(data.kpis.costoTotalMod)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      ) : viewMode === 'categorias' ? (
        /* VISTA POR CATEGORÍAS (IDÉNTICA A LA TABLA DE TIPOS DE EQUIPO DE OCTUBRE) */
        <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-[#0f2952] text-white text-[11px] uppercase tracking-wide">
                  <th className="py-2.5 px-3 text-left font-extrabold">TIPO DE EQUIPO / CATEGORÍA</th>
                  <th className="py-2.5 px-2.5 text-center font-extrabold">CANT. TRABAJADORES</th>
                  <th className="py-2.5 px-3 text-right font-extrabold">TOTAL HH</th>
                  <th className="py-2.5 px-2.5 text-right font-extrabold">TARIFA PROMEDIO ($/HR)</th>
                  <th className="py-2.5 px-3 text-right font-extrabold">COSTO TOTAL MOD ($)</th>
                </tr>
              </thead>
              <tbody>
                {data.secciones.map((sec) => (
                  <React.Fragment key={sec.key}>
                    <tr className="bg-slate-100 text-slate-700 font-extrabold text-[10px] tracking-wider uppercase border-t border-b border-slate-200">
                      <td colSpan={5} className="py-1 px-3">
                        {sec.label}
                      </td>
                    </tr>
                    {sec.categorias.map((cat) => (
                      <tr key={cat.categoria} className="hover:bg-slate-50 border-b border-slate-100">
                        <td className="py-2 px-3 font-semibold text-slate-900">{cat.categoria}</td>
                        <td className="py-2 px-2.5 text-center font-mono text-slate-700">
                          {cat.trabajadoresCount}
                        </td>
                        <td className="py-2 px-3 text-right font-mono font-bold text-slate-900">
                          {fmtHrs(cat.hh)}
                        </td>
                        <td className="py-2 px-2.5 text-right font-mono text-slate-600">
                          {cat.tarifaPromedio.toFixed(2)}
                        </td>
                        <td className="py-2 px-3 text-right font-mono font-extrabold text-slate-900">
                          {fmtUsd(cat.costoUsd, 2)}
                        </td>
                      </tr>
                    ))}
                  </React.Fragment>
                ))}
                <tr className="bg-slate-900 text-white font-extrabold text-xs">
                  <td className="py-3 px-3 uppercase">TOTAL GENERAL</td>
                  <td className="py-3 px-2.5 text-center font-mono">{data.kpis.trabajadoresTotal}</td>
                  <td className="py-3 px-3 text-right font-mono text-blue-200">{fmtHrs(data.kpis.hhTotal)}</td>
                  <td className="py-3 px-2.5 text-right font-mono text-slate-300">
                    ${Number(data.kpis.tarifaPromedio || 0).toFixed(2)}
                  </td>
                  <td className="py-3 px-3 text-right font-mono text-emerald-300">
                    {fmtUsd(data.kpis.costoTotalMod, 2)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        /* VISTA SÁBANA DETALLADA (16 COLUMNAS CON REDIMENSIÓN ARRASTRABLE Y ASIGNACIÓN DE CUENTAS) */
        <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
          {/* BARRA SUPERIOR DE PAGINACIÓN Y CONTROL */}
          <div className="p-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-slate-700">
                Mostrando {totalFilteredCount === 0 ? 0 : (safeCurrentPage - 1) * (pageSize || totalFilteredCount) + 1} -{' '}
                {pageSize === 0 ? totalFilteredCount : Math.min(safeCurrentPage * pageSize, totalFilteredCount)} de{' '}
                <strong className="text-slate-900">{formatLocaleVE(totalFilteredCount)}</strong> registros
              </span>
              <span className="text-slate-300">|</span>
              <div className="flex items-center gap-1.5">
                <span className="text-slate-500">Filas por pág:</span>
                <select
                  value={pageSize}
                  onChange={(e) => setPageSize(Number(e.target.value))}
                  className="bg-white border border-slate-200 rounded px-2 py-1 text-xs font-semibold text-slate-800 outline-none cursor-pointer"
                >
                  <option value={50}>50</option>
                  <option value={100}>100</option>
                  <option value={250}>250</option>
                  <option value={500}>500</option>
                  <option value={0}>Todos ({totalFilteredCount})</option>
                </select>
              </div>
            </div>

            {/* CONTROLES DE PÁGINA (ESTILO UNIFICADO) */}
            <div className="flex items-center gap-1 font-mono text-xs">
              <button
                type="button"
                onClick={() => setCurrentPage(1)}
                disabled={safeCurrentPage <= 1}
                className="px-2.5 py-1 rounded bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed transition-colors font-sans font-medium"
              >
                Inicio
              </button>
              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={safeCurrentPage <= 1}
                className="px-2.5 py-1 rounded bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed transition-colors font-sans font-medium"
              >
                Ant
              </button>
              <span className="px-2 text-slate-800 font-bold font-mono">
                {safeCurrentPage} / {totalPages}
              </span>
              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                disabled={safeCurrentPage >= totalPages}
                className="px-2.5 py-1 rounded bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed transition-colors font-sans font-medium"
              >
                Sig
              </button>
              <button
                type="button"
                onClick={() => setCurrentPage(totalPages)}
                disabled={safeCurrentPage >= totalPages}
                className="px-2.5 py-1 rounded bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed transition-colors font-sans font-medium"
              >
                Fin
              </button>
            </div>
          </div>

          {/* TABLA CON LOS 16 MEMBRETES EXACTOS Y COLUMNAS CON REDIMENSIONABLE ARRASTRABLE */}
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-[#0f2952] text-white text-[10.5px] uppercase font-bold whitespace-nowrap select-none">
                  {COLUMNS.map((col) => {
                    const width = colWidths[col.key] || col.defaultWidth;
                    return (
                      <th
                        key={col.key}
                        style={{ width, minWidth: width }}
                        className={`relative py-2.5 px-2.5 border-r border-blue-900/40 group ${
                          col.align === 'center'
                            ? 'text-center'
                            : col.align === 'right'
                            ? 'text-right'
                            : 'text-left'
                        }`}
                      >
                        <span className="truncate block pr-1.5">{col.label}</span>
                        {/* Control de arrastre para alargar o acortar columna */}
                        <div
                          onMouseDown={(e) => startResizing(col.key, e)}
                          className="absolute top-0 right-0 bottom-0 w-2 hover:w-3 cursor-col-resize hover:bg-amber-400 active:bg-amber-500 transition-colors z-20 group-hover:bg-blue-400/30"
                          title="Arrastra para alargar o acortar esta columna"
                        />
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-[11px]">
                {paginatedRegistros.map((r, idx) => {
                  const noCuenta = isSinCuenta(r.cuenta_aux);
                  return (
                    <tr
                      key={r.id || idx}
                      className={`hover:bg-blue-50/50 transition-colors ${
                        noCuenta ? 'bg-amber-50/30' : ''
                      }`}
                    >
                      {/* 1. Fecha */}
                      <td
                        style={{ width: colWidths.fecha, minWidth: colWidths.fecha }}
                        className="py-1.5 px-2.5 font-mono text-slate-800 font-semibold whitespace-nowrap"
                      >
                        {r.fecha}
                      </td>

                      {/* 2. Semana */}
                      <td
                        style={{ width: colWidths.semana, minWidth: colWidths.semana }}
                        className="py-1.5 px-2 text-center font-mono text-slate-700 whitespace-nowrap"
                      >
                        {r.semana}
                      </td>

                      {/* 3. Día */}
                      <td
                        style={{ width: colWidths.diaSemana, minWidth: colWidths.diaSemana }}
                        className="py-1.5 px-2 text-center text-slate-600 capitalize whitespace-nowrap"
                      >
                        {r.diaSemana}
                      </td>

                      {/* 4. Código */}
                      <td
                        style={{ width: colWidths.codigo, minWidth: colWidths.codigo }}
                        className="py-1.5 px-2 font-mono font-bold text-slate-900 whitespace-nowrap"
                      >
                        {r.codigo || '—'}
                      </td>

                      {/* 5. Cuenta Auxiliar (Con botón Asignar / Editar) */}
                      <td
                        style={{ width: colWidths.cuenta_aux, minWidth: colWidths.cuenta_aux }}
                        className="py-1.5 px-2.5 font-mono"
                      >
                        {noCuenta ? (
                          <button
                            type="button"
                            onClick={() => openAssignModal(r)}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-100 hover:bg-amber-200 text-amber-900 border border-amber-300 font-bold text-[10px] shadow-xs cursor-pointer transition-colors"
                            title="Haz clic para asignar cuenta auxiliar a este parte"
                          >
                            <Plus className="w-3 h-3 text-amber-800" />
                            + Asignar Cuenta
                          </button>
                        ) : (
                          <div className="flex items-center gap-1.5 group justify-between">
                            <span className="font-semibold text-slate-800 truncate" title={r.cuenta_aux}>
                              {r.cuenta_aux}
                            </span>
                            <button
                              type="button"
                              onClick={() => openAssignModal(r)}
                              className="opacity-0 group-hover:opacity-100 p-0.5 text-slate-400 hover:text-blue-600 cursor-pointer transition-opacity"
                              title="Modificar cuenta auxiliar"
                            >
                              <Edit2 className="w-2.5 h-2.5" />
                            </button>
                          </div>
                        )}
                      </td>

                      {/* 6. Datos.Descripcion */}
                      <td
                        style={{
                          width: colWidths.datos_descripcion,
                          minWidth: colWidths.datos_descripcion,
                          maxWidth: textWrap ? undefined : colWidths.datos_descripcion,
                        }}
                        className={`py-1.5 px-3 text-slate-800 ${
                          textWrap ? 'whitespace-normal break-words' : 'truncate whitespace-nowrap'
                        }`}
                        title={r.datos_descripcion || r.descripcion}
                      >
                        {r.datos_descripcion || r.descripcion || '—'}
                      </td>

                      {/* 7. Tipo de Equipo */}
                      <td
                        style={{
                          width: colWidths.tipo_equipo,
                          minWidth: colWidths.tipo_equipo,
                          maxWidth: textWrap ? undefined : colWidths.tipo_equipo,
                        }}
                        className={`py-1.5 px-2.5 ${
                          textWrap ? 'whitespace-normal break-words' : 'truncate whitespace-nowrap'
                        }`}
                        title={r.tipo_equipo}
                      >
                        {!r.tipo_equipo || r.tipo_equipo === '—' || r.tipo_equipo.trim() === '' ? (
                          <button
                            type="button"
                            onClick={() => openAssignModal(r)}
                            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 font-bold cursor-pointer transition-colors shadow-xs"
                            title="Haz clic para asignarle el tipo de equipo o categoría"
                          >
                            <Plus className="w-2.5 h-2.5" />
                            + Asignar tipo
                          </button>
                        ) : (
                          <div className="flex items-center justify-between group">
                            <span className="text-slate-700 font-medium">{r.tipo_equipo}</span>
                            <button
                              type="button"
                              onClick={() => openAssignModal(r)}
                              className="opacity-0 group-hover:opacity-100 p-0.5 text-slate-400 hover:text-blue-600 cursor-pointer transition-opacity"
                              title="Modificar tipo de equipo"
                            >
                              <Edit2 className="w-2.5 h-2.5" />
                            </button>
                          </div>
                        )}
                      </td>

                      {/* 8. ÁREA */}
                      <td
                        style={{ width: colWidths.area, minWidth: colWidths.area }}
                        className="py-1.5 px-2 text-center font-bold text-slate-700 whitespace-nowrap"
                      >
                        {r.area || 'ECO'}
                      </td>

                      {/* 9. Componentes Intervenidos */}
                      <td
                        style={{
                          width: colWidths.componentes,
                          minWidth: colWidths.componentes,
                          maxWidth: textWrap ? undefined : colWidths.componentes,
                        }}
                        className={`py-1.5 px-3 text-slate-600 ${
                          textWrap ? 'whitespace-normal break-words' : 'truncate whitespace-nowrap'
                        }`}
                        title={r.componentes || ''}
                      >
                        {r.componentes || '—'}
                      </td>

                      {/* 10. Motivo */}
                      <td
                        style={{
                          width: colWidths.motivo,
                          minWidth: colWidths.motivo,
                          maxWidth: textWrap ? undefined : colWidths.motivo,
                        }}
                        className={`py-1.5 px-3 text-slate-600 ${
                          textWrap ? 'whitespace-normal break-words' : 'truncate whitespace-nowrap'
                        }`}
                        title={r.motivo || r.descripcion}
                      >
                        {r.motivo || r.descripcion || '—'}
                      </td>

                      {/* 11. Tipo de Costo */}
                      <td
                        style={{
                          width: colWidths.tipo_costo,
                          minWidth: colWidths.tipo_costo,
                          maxWidth: textWrap ? undefined : colWidths.tipo_costo,
                        }}
                        className={`py-1.5 px-2.5 ${
                          textWrap ? 'whitespace-normal break-words' : 'truncate whitespace-nowrap'
                        }`}
                        title={r.tipo_costo || 'Mantto Flota (OPEX)'}
                      >
                        <div className="flex items-center justify-between group">
                          {r.tipo_costo?.includes('Infraestructura') ? (
                            <span className="font-bold text-indigo-900 bg-indigo-50 px-1.5 py-0.5 rounded border border-indigo-200 inline-block text-[10px]">
                              Mantto Infraestructura (OPEX)
                            </span>
                          ) : (
                            <span className="text-slate-700">{r.tipo_costo || 'Mantto Flota (OPEX)'}</span>
                          )}
                          <button
                            type="button"
                            onClick={() => openAssignModal(r)}
                            className="opacity-0 group-hover:opacity-100 p-0.5 text-slate-400 hover:text-blue-600 cursor-pointer transition-opacity"
                            title="Modificar tipo de costo"
                          >
                            <Edit2 className="w-2.5 h-2.5" />
                          </button>
                        </div>
                      </td>

                      {/* 12. Trabajador */}
                      <td
                        style={{
                          width: colWidths.trabajador,
                          minWidth: colWidths.trabajador,
                          maxWidth: textWrap ? undefined : colWidths.trabajador,
                        }}
                        className={`py-1.5 px-3 font-semibold text-slate-900 ${
                          textWrap ? 'whitespace-normal break-words' : 'truncate whitespace-nowrap'
                        }`}
                        title={r.trabajador}
                      >
                        {r.trabajador}
                      </td>

                      {/* 13. Horas Trabajadas */}
                      <td
                        style={{ width: colWidths.hh, minWidth: colWidths.hh }}
                        className="py-1.5 px-2.5 text-right font-mono font-bold text-slate-900 whitespace-nowrap"
                      >
                        {r.hh}
                      </td>

                      {/* 14. Paquete Semanal */}
                      <td
                        style={{ width: colWidths.paquete_semanal, minWidth: colWidths.paquete_semanal }}
                        className="py-1.5 px-2 text-right font-mono text-slate-600 whitespace-nowrap"
                      >
                        ${Number(r.paquete_semanal || 130).toFixed(0)}
                      </td>

                      {/* 15. Tarifa */}
                      <td
                        style={{ width: colWidths.tarifa, minWidth: colWidths.tarifa }}
                        className="py-1.5 px-2.5 text-right font-mono text-slate-700 whitespace-nowrap"
                      >
                        {r.tarifa.toFixed(4)}
                      </td>

                      {/* 16. Total a Pagar ($) */}
                      <td
                        style={{ width: colWidths.total_usd, minWidth: colWidths.total_usd }}
                        className="py-1.5 px-3 text-right font-mono font-black text-emerald-800 whitespace-nowrap"
                      >
                        {fmtUsd(r.total_usd)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* BARRA INFERIOR DE PAGINACIÓN (ESTILO UNIFICADO) */}
          <div className="p-3 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs">
            <span className="text-slate-600">
              Mostrando <strong className="text-slate-900">{totalFilteredCount === 0 ? 0 : (safeCurrentPage - 1) * (pageSize || totalFilteredCount) + 1}</strong> -{' '}
              <strong className="text-slate-900">{pageSize === 0 ? totalFilteredCount : Math.min(safeCurrentPage * pageSize, totalFilteredCount)}</strong> de{' '}
              <strong className="text-slate-900">{formatLocaleVE(totalFilteredCount)}</strong> filas coincidentes
            </span>
            <div className="flex items-center gap-1 font-mono text-xs">
              <button
                type="button"
                onClick={() => setCurrentPage(1)}
                disabled={safeCurrentPage <= 1}
                className="px-2.5 py-1 rounded bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed transition-colors font-sans font-medium"
              >
                Inicio
              </button>
              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={safeCurrentPage <= 1}
                className="px-2.5 py-1 rounded bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed transition-colors font-sans font-medium"
              >
                Ant
              </button>
              <span className="px-2 text-slate-800 font-bold font-mono">
                {safeCurrentPage} / {totalPages}
              </span>
              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                disabled={safeCurrentPage >= totalPages}
                className="px-2.5 py-1 rounded bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed transition-colors font-sans font-medium"
              >
                Sig
              </button>
              <button
                type="button"
                onClick={() => setCurrentPage(totalPages)}
                disabled={safeCurrentPage >= totalPages}
                className="px-2.5 py-1 rounded bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed transition-colors font-sans font-medium"
              >
                Fin
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 5. MODAL PARA ASIGNAR / EDITAR CUENTA AUXILIAR */}
      {modalTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 animate-fadeIn">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-lg overflow-hidden flex flex-col">
            {/* Cabecera del modal */}
            <div className="bg-[#0f2952] text-white p-4 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-blue-800/80 flex items-center justify-center text-amber-300 font-black">
                  <Pencil className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold leading-tight">Asignar Cuenta Auxiliar</h3>
                  <p className="text-[11px] text-blue-200">
                    Mano de Obra (ECO) · {selectedMes} {selectedAno}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setModalTarget(null)}
                className="text-white/70 hover:text-white p-1 rounded-lg hover:bg-white/10 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Contenido del modal */}
            <div className="p-5 space-y-4 text-xs">
              {/* Tarjeta con los datos de la intervención seleccionada */}
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 font-medium">Equipo / Código:</span>
                  <span className="font-mono font-black text-slate-900 text-sm px-2 py-0.5 rounded bg-blue-100 text-[#0f2952] border border-blue-200">
                    {modalTarget.codigo || '(Sin código)'}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500 font-medium">Trabajador:</span>
                  <span className="font-semibold text-slate-800">{modalTarget.trabajador || '—'}</span>
                </div>
                {modalTarget.fecha && (
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500 font-medium">Fecha / Semana:</span>
                    <span className="font-mono text-slate-700">
                      {modalTarget.fecha} {modalTarget.semana ? `(Semana ${modalTarget.semana})` : ''}
                    </span>
                  </div>
                )}
                {(modalTarget.datos_descripcion || modalTarget.descripcion) && (
                  <div className="pt-1 border-t border-slate-200/80">
                    <span className="text-[10px] text-slate-400 uppercase tracking-wider font-semibold block">
                      Descripción Actual:
                    </span>
                    <span className="text-slate-700 line-clamp-2 mt-0.5">
                      {modalTarget.datos_descripcion || modalTarget.descripcion}
                    </span>
                  </div>
                )}
              </div>

              {/* Botones de sugerencia rápida según el código del equipo */}
              {modalTarget.codigo && (
                <div className="space-y-1.5">
                  <span className="text-[11px] font-bold text-slate-600 block">
                    Sugerencias rápidas para {modalTarget.codigo}:
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {[`EEE-C-${modalTarget.codigo}`, `TLL-C-${modalTarget.codigo}`, `EEE-E-${modalTarget.codigo}`].map(
                      (sug) => (
                        <button
                          key={sug}
                          type="button"
                          onClick={() => {
                            setModalCuentaInput(sug);
                            setShowCatalogDropdown(false);
                          }}
                          className="px-2.5 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-900 border border-blue-200 font-mono font-bold text-[11px] cursor-pointer transition-colors"
                        >
                          + {sug}
                        </button>
                      )
                    )}
                  </div>
                </div>
              )}

              {/* Input para ingresar o buscar la cuenta auxiliar */}
              <div className="space-y-1.5 relative">
                <label className="text-[11px] font-bold text-slate-700 block">
                  Cuenta Auxiliar:
                </label>
                <div className="relative">
                  <input
                    type="text"
                    value={modalCuentaInput}
                    onChange={(e) => {
                      setModalCuentaInput(e.target.value.toUpperCase());
                      setShowCatalogDropdown(true);
                    }}
                    onFocus={() => setShowCatalogDropdown(true)}
                    placeholder="Ej. EEE-C-VH19 o escribe para buscar..."
                    className="w-full px-3 py-2 border-2 border-slate-300 focus:border-blue-500 rounded-lg font-mono font-bold text-slate-900 text-xs outline-none bg-white uppercase"
                  />
                  {modalCuentaInput && (
                    <button
                      type="button"
                      onClick={() => setModalCuentaInput('')}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-xs"
                    >
                      ✕
                    </button>
                  )}
                </div>

                {/* Dropdown de autocompletado con el catálogo existente */}
                {showCatalogDropdown && filteredCatalogo.length > 0 && (
                  <div className="absolute left-0 right-0 top-full mt-1 bg-white border border-slate-200 rounded-xl shadow-lg z-30 max-h-48 overflow-y-auto divide-y divide-slate-100">
                    <div className="p-1.5 bg-slate-50 text-[10px] text-slate-400 font-semibold uppercase tracking-wider flex justify-between items-center">
                      <span>Cuentas sugeridas del catálogo ({filteredCatalogo.length})</span>
                      <button
                        type="button"
                        onClick={() => setShowCatalogDropdown(false)}
                        className="text-slate-500 hover:text-slate-800 text-[10px]"
                      >
                        Cerrar
                      </button>
                    </div>
                    {filteredCatalogo.map((cat) => (
                      <button
                        key={cat.cuenta}
                        type="button"
                        onClick={() => selectCatalogItem(cat)}
                        className="w-full text-left px-3 py-2 hover:bg-blue-50 flex flex-col gap-0.5 cursor-pointer transition-colors"
                      >
                        <div className="flex items-center justify-between font-mono font-bold text-slate-900 text-[11px]">
                          <span>{cat.cuenta}</span>
                          {cat.tipo_equipo && (
                            <span className="text-[10px] font-sans font-normal text-slate-500 bg-slate-100 px-1.5 py-0.2 rounded">
                              {cat.tipo_equipo}
                            </span>
                          )}
                        </div>
                        {cat.descripcion && (
                          <div className="text-[10px] text-slate-600 truncate">{cat.descripcion}</div>
                        )}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Selector de Tipo de Costo (Clasificación Contable) */}
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-700 flex items-center justify-between">
                  <span>Tipo de Costo (Clasificación Contable):</span>
                  <span
                    className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                      modalTipoCostoInput.includes('Infraestructura')
                        ? 'bg-indigo-100 text-indigo-900 border border-indigo-200'
                        : modalTipoCostoInput.includes('Flota')
                        ? 'bg-blue-100 text-[#0f2952] border border-blue-200'
                        : 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    {modalTipoCostoInput}
                  </span>
                </label>
                <select
                  value={modalTipoCostoInput}
                  onChange={(e) => setModalTipoCostoInput(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 focus:border-blue-500 rounded-lg text-xs font-bold text-slate-800 bg-white cursor-pointer outline-none"
                >
                  <option value="Mantto Infraestructura (OPEX)">
                    Mantto Infraestructura (OPEX) — Galpones, Taller, SMB, Herramientas
                  </option>
                  <option value="Mantto Flota (OPEX)">
                    Mantto Flota (OPEX) — Vehículos, Camiones, Grúas, Maquinaria
                  </option>
                  <option value="Interno">Interno (Proyectos Capex)</option>
                  <option value="Externo">Externo (Clientes / Producción)</option>
                  <option value="Admon">Admon (Administración)</option>
                  <option value="Socio">Socio</option>
                  <option value="Activo Productivo (CAPEX)">Activo Productivo (CAPEX)</option>
                </select>
              </div>

              {/* Input y Selector de Tipo de Equipo / Categoría de Flota */}
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-700 block">
                  Tipo de Equipo / Categoría:
                </label>
                <div className="relative">
                  <input
                    list="lista-tipos-equipo"
                    type="text"
                    value={modalTipoEquipoInput}
                    onChange={(e) => setModalTipoEquipoInput(e.target.value)}
                    placeholder="Selecciona o escribe el tipo de equipo…"
                    className="w-full px-3 py-2 border border-slate-300 focus:border-blue-500 rounded-lg text-xs font-semibold text-slate-800 bg-white outline-none"
                  />
                  <datalist id="lista-tipos-equipo">
                    <option value="Centro de Recreación" />
                    <option value="Cuenta socio" />
                    <option value="Admon" />
                    <option value="Mantenimiento y Adecuaciones" />
                    <option value="Vehiculos livianos" />
                    <option value="Camiones" />
                    <option value="Autobuses" />
                    <option value="Chutos" />
                    <option value="Gruas" />
                    <option value="Gruas Puente" />
                    <option value="Montacargas" />
                    <option value="Semirremolques" />
                    <option value="Equipos especiales" />
                    <option value="Compresores" />
                    <option value="Maquinas de soldar" />
                    <option value="Generadores" />
                    <option value="Equipos de mecanizado" />
                    <option value="Herramientas Menores" />
                    <option value="GALPON" />
                    <option value="ZONA PUBLICA" />
                    <option value="Otros" />
                  </datalist>
                </div>
              </div>

              {/* Input para Descripción Oficial del Proyecto / Cuenta */}
              <div className="space-y-1">
                <label className="text-[11px] font-bold text-slate-700 block">
                  Descripción Oficial del Proyecto / Cuenta:
                </label>
                <input
                  type="text"
                  value={modalDescripcionInput}
                  onChange={(e) => setModalDescripcionInput(e.target.value)}
                  placeholder="Ej. Mantto herramientas y accesorios - SMB"
                  className="w-full px-3 py-2 border border-slate-300 focus:border-blue-500 rounded-lg text-xs font-medium text-slate-800 bg-white outline-none"
                />
              </div>

              {/* Opción de aplicar a todos los partes del mismo equipo en el mes */}
              {modalTarget.codigo && (
                <label className="flex items-start gap-2.5 p-3 rounded-xl bg-blue-50/70 border border-blue-200 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={modalApplyAll}
                    onChange={(e) => setModalApplyAll(e.target.checked)}
                    className="mt-0.5 w-4 h-4 rounded text-blue-600 focus:ring-blue-500 cursor-pointer"
                  />
                  <div className="flex-1">
                    <span className="font-bold text-slate-900 block leading-tight">
                      Aplicar a todos los partes de {modalTarget.codigo} en este mes ({selectedMes} {selectedAno})
                    </span>
                    <span className="text-[11px] text-slate-500 block mt-0.5">
                      Actualiza automáticamente todas las filas de este equipo para no tener que cargarlas una a una.
                    </span>
                  </div>
                </label>
              )}

              {/* Mensajes de retroalimentación */}
              {assignFeedback && (
                <div
                  className={`p-3 rounded-xl flex items-center gap-2 font-medium ${
                    assignFeedback.type === 'success'
                      ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                      : 'bg-rose-50 text-rose-800 border border-rose-200'
                  }`}
                >
                  {assignFeedback.type === 'success' ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  ) : (
                    <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                  )}
                  <span>{assignFeedback.msg}</span>
                </div>
              )}
            </div>

            {/* Pie del modal con acciones */}
            <div className="bg-slate-50 border-t border-slate-200 p-3.5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setModalTarget(null)}
                disabled={isSavingCuenta}
                className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-100 font-semibold text-xs cursor-pointer disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleSaveCuenta}
                disabled={isSavingCuenta || !modalCuentaInput.trim()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0f2952] hover:bg-[#163a72] disabled:opacity-50 text-white font-bold text-xs cursor-pointer transition-colors shadow-xs"
              >
                {isSavingCuenta ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    Guardando…
                  </>
                ) : (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    Guardar Cuenta
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
