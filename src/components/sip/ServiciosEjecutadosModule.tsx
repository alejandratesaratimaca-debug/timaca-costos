import { formatLocaleVE } from '../../utils/formato';
import React, { useEffect, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  Wrench,
  Search,
  Download,
  RefreshCw,
  Calendar,
  X,
  ChevronLeft,
  ChevronRight,
  ArrowUpDown,
  DollarSign,
  FileCheck,
  Building2,
} from 'lucide-react';
import { MultiSelectDropdown } from './MultiSelectDropdown';
import { sipApiFetch } from '../../lib/sipStaticApi';

const MESES_OPCIONES = [
  { value: 'enero', label: 'Enero' },
  { value: 'febrero', label: 'Febrero' },
  { value: 'marzo', label: 'Marzo' },
  { value: 'abril', label: 'Abril' },
  { value: 'mayo', label: 'Mayo' },
  { value: 'junio', label: 'Junio' },
  { value: 'julio', label: 'Julio' },
  { value: 'agosto', label: 'Agosto' },
  { value: 'septiembre', label: 'Septiembre' },
  { value: 'octubre', label: 'Octubre' },
  { value: 'noviembre', label: 'Noviembre' },
  { value: 'diciembre', label: 'Diciembre' },
];

const formatUSD = (val: number) =>
  formatLocaleVE(val || 0, { style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: 2 });

const formatBs = (val: number) =>
  formatLocaleVE(val || 0, { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function ServiciosEjecutadosModule() {
  const [items, setItems] = useState<any[]>([]);
  const [totales, setTotales] = useState<any>({});
  const [clasifOptions, setClasifOptions] = useState<{ value: string; label: string }[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [corteHasta, setCorteHasta] = useState('');

  const [filterMes, setFilterMes] = useState<string[]>([]);
  const [filterClasif, setFilterClasif] = useState<string[]>([]);
  const [fechaDesde, setFechaDesde] = useState('');
  const [fechaHasta, setFechaHasta] = useState('');
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState('fecha');
  const [sortOrder, setSortOrder] = useState<'ASC' | 'DESC'>('DESC');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);

  const fetchServicios = async () => {
    setIsLoading(true);
    try {
      const qs = new URLSearchParams({
        page: String(page),
        limit: '50',
        sort_by: sortBy,
        order: sortOrder,
      });
      if (filterMes.length > 0) qs.set('mes', filterMes.join(','));
      if (filterClasif.length > 0) qs.set('clasificacion', filterClasif.join(','));
      if (fechaDesde) qs.set('fecha_desde', fechaDesde);
      if (fechaHasta) qs.set('fecha_hasta', fechaHasta);
      if (search.trim()) qs.set('search', search.trim());

      const res = await sipApiFetch(`/api/servicios-ejecutados?${qs.toString()}`);
      const data = await res.json();
      setItems(data.items || []);
      setTotales(data.totales || {});
      setTotalCount(data.totalCount || 0);
      setTotalPages(Math.max(1, data.totalPages || 1));
      if (data.hasta) setCorteHasta(data.hasta);
      if (Array.isArray(data.clasificacionesProyecto)) {
        setClasifOptions(
          data.clasificacionesProyecto.map((c: any) => ({
            value: c.clasificacion,
            label: `${c.clasificacion} (${formatLocaleVE(c.count)})`,
          }))
        );
      }
    } catch (err) {
      console.error('Error cargando Servicios Ejecutados:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchServicios();
  }, [page, sortBy, sortOrder, filterMes, filterClasif, fechaDesde, fechaHasta, search]);

  const handleSort = (col: string) => {
    if (sortBy === col) {
      setSortOrder((prev) => (prev === 'DESC' ? 'ASC' : 'DESC'));
    } else {
      setSortBy(col);
      setSortOrder('DESC');
    }
    setPage(1);
  };

  const handleExportExcel = async () => {
    try {
      const qs = new URLSearchParams({ page: '1', limit: '50000', sort_by: sortBy, order: sortOrder });
      if (filterMes.length > 0) qs.set('mes', filterMes.join(','));
      if (filterClasif.length > 0) qs.set('clasificacion', filterClasif.join(','));
      if (fechaDesde) qs.set('fecha_desde', fechaDesde);
      if (fechaHasta) qs.set('fecha_hasta', fechaHasta);
      if (search.trim()) qs.set('search', search.trim());

      const res = await sipApiFetch(`/api/servicios-ejecutados?${qs.toString()}`);
      const data = await res.json();
      const rows = (data.items || []).map((r: any) => ({
        Almacén: r.almacen,
        Fecha: r.fecha_sip || r.fecha,
        Mes: r.nombre_mes,
        'Nro. Solicitud': r.nroSol,
        Orden: r.orden,
        'Cuenta Auxiliar': r.cuenta,
        Proyecto: r.datos_descripcion,
        'Clasificación': r.clasificacion,
        CECO: r.ceco,
        Código: r.codigo,
        Descripción: r.descripcion,
        'Cant. Ejecutada': r.cantEjecutada,
        Unidad: r.unidad,
        'Precio OC (USD)': r.precioOC,
        '% Ejec': r.porcEjec,
        '% Acum': r.porcAcum,
        'Costo USD': r.costoUsd,
        'Costo Bs': r.costoBs,
        Proveedor: r.proveedor,
        Solicitado: r.solicitado,
        Motivo: r.motivo,
        ODT: r.odt,
        Estatus: r.estatus,
      }));
      const ws = XLSX.utils.json_to_sheet(rows);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Servicios_Ejecutados');
      XLSX.writeFile(wb, `Servicios_Ejecutados_SIP_2026.xlsx`);
    } catch (err) {
      console.error('Error exportando Excel:', err);
    }
  };

  return (
    <div className="space-y-4 animate-fadeIn">
      {/* HEADER & FILTROS */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs space-y-3">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-3">
          <div>
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Wrench className="w-4 h-4 text-blue-600" />
              Consulta Servicios Ejecutados (SIP · Almacén ALMSE)
            </h2>
            <p className="text-xs text-slate-500">
              Módulo oficial de Servicios Ejecutados del SIP {corteHasta ? `· Corte al ${corteHasta}` : ''}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={fetchServicios}
              disabled={isLoading}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-xs transition-all cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
              Actualizar
            </button>
            <button
              onClick={handleExportExcel}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-xs transition-all cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Exportar Excel
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-slate-100">
          <MultiSelectDropdown
            label="Meses"
            allLabel="Todos los Meses"
            options={MESES_OPCIONES}
            selected={filterMes}
            onChange={(vals) => {
              setFilterMes(vals);
              setPage(1);
            }}
          />

          <MultiSelectDropdown
            label="Clasificación Proyecto"
            allLabel="Todas las Clasificaciones"
            options={clasifOptions}
            selected={filterClasif}
            onChange={(vals) => {
              setFilterClasif(vals);
              setPage(1);
            }}
          />

          <div className="flex items-center gap-1 bg-slate-50 border border-slate-200 rounded-lg px-2 py-1 text-xs">
            <Calendar className="w-3.5 h-3.5 text-blue-600 shrink-0" />
            <span className="text-[11px] font-semibold text-slate-500">Desde:</span>
            <input
              type="date"
              value={fechaDesde}
              onChange={(e) => {
                setFechaDesde(e.target.value);
                setPage(1);
              }}
              className="bg-transparent text-xs text-slate-900 font-semibold focus:outline-none cursor-pointer"
            />
            <span className="text-slate-400 font-bold px-0.5">—</span>
            <span className="text-[11px] font-semibold text-slate-500">Hasta:</span>
            <input
              type="date"
              value={fechaHasta}
              onChange={(e) => {
                setFechaHasta(e.target.value);
                setPage(1);
              }}
              className="bg-transparent text-xs text-slate-900 font-semibold focus:outline-none cursor-pointer"
            />
            {(fechaDesde || fechaHasta) && (
              <button
                onClick={() => {
                  setFechaDesde('');
                  setFechaHasta('');
                  setPage(1);
                }}
                className="text-slate-400 hover:text-red-600 p-0.5"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Buscar SC, OC, código, proveedor, cuenta, motivo, ODT..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className="w-full bg-slate-50 border border-slate-200 rounded-lg pl-8 pr-3 py-1.5 text-xs text-slate-800 focus:outline-none focus:border-blue-500"
            />
          </div>

          {(filterMes.length > 0 || filterClasif.length > 0 || fechaDesde || fechaHasta || search) && (
            <button
              onClick={() => {
                setFilterMes([]);
                setFilterClasif([]);
                setFechaDesde('');
                setFechaHasta('');
                setSearch('');
                setPage(1);
              }}
              className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold cursor-pointer"
            >
              Mostrar todos
            </button>
          )}
        </div>
      </div>

      {/* KPI CARDS */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500 uppercase">
            <span>Servicios Ejecutados</span>
            <FileCheck className="w-4 h-4 text-blue-600" />
          </div>
          <div className="text-2xl font-black text-[#0f2952] mt-1">{formatLocaleVE((totales.total_count || 0))}</div>
          <div className="text-[11px] text-slate-500 mt-0.5">Líneas ejecutadas en ALMSE</div>
        </div>

        <div className="bg-white border border-blue-200 bg-blue-50/30 rounded-xl p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-bold text-blue-700 uppercase">
            <span>Monto Total USD</span>
            <DollarSign className="w-4 h-4 text-blue-600" />
          </div>
          <div className="text-2xl font-black text-blue-900 mt-1 font-mono">{formatUSD(totales.total_usd || 0)}</div>
          <div className="text-[11px] text-blue-600 mt-0.5">Costo acumulado en divisas</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500 uppercase">
            <span>Órdenes Únicas (OC)</span>
            <Wrench className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-black text-slate-900 mt-1">{formatLocaleVE((totales.ordenes_unicas || 0))}</div>
          <div className="text-[11px] text-slate-500 mt-0.5">Órdenes de servicio ejecutadas</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500 uppercase">
            <span>Proveedores Únicos</span>
            <Building2 className="w-4 h-4 text-purple-600" />
          </div>
          <div className="text-2xl font-black text-slate-900 mt-1">{formatLocaleVE((totales.proveedores_unicos || 0))}</div>
          <div className="text-[11px] text-slate-500 mt-0.5">Bs. {formatBs(totales.total_bs || 0)}</div>
        </div>
      </div>

      {/* TABLA */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs whitespace-nowrap">
            <thead className="bg-slate-100 text-slate-700 uppercase font-bold border-b border-slate-200 text-[10px] tracking-wider">
              <tr>
                <th className="py-2.5 px-3 border-r border-slate-200">Almacén</th>
                <th className="py-2.5 px-3 border-r border-slate-200 cursor-pointer hover:bg-slate-200" onClick={() => handleSort('fecha')}>
                  <span className="inline-flex items-center gap-1">Fecha <ArrowUpDown className="w-3 h-3" /></span>
                </th>
                <th className="py-2.5 px-3 border-r border-slate-200">Nro. Sol.</th>
                <th className="py-2.5 px-3 border-r border-slate-200">Orden</th>
                <th className="py-2.5 px-3 border-r border-slate-200">Cuenta Aux.</th>
                <th className="py-2.5 px-3 border-r border-slate-200">Clasificación</th>
                <th className="py-2.5 px-3 border-r border-slate-200">Código</th>
                <th className="py-2.5 px-3 border-r border-slate-200 min-w-[220px]">Descripción</th>
                <th className="py-2.5 px-3 border-r border-slate-200 text-right">Cant. Ejec.</th>
                <th className="py-2.5 px-3 border-r border-slate-200 text-right">Precio OC</th>
                <th className="py-2.5 px-3 border-r border-slate-200 text-center">% Ejec / Acum</th>
                <th className="py-2.5 px-3 border-r border-slate-200 text-right cursor-pointer hover:bg-slate-200" onClick={() => handleSort('costoUsd')}>
                  <span className="inline-flex items-center gap-1">Costo USD <ArrowUpDown className="w-3 h-3" /></span>
                </th>
                <th className="py-2.5 px-3 border-r border-slate-200 min-w-[180px]">Proveedor</th>
                <th className="py-2.5 px-3 border-r border-slate-200">Solicitado</th>
                <th className="py-2.5 px-3 border-r border-slate-200 min-w-[220px]">Motivo</th>
                <th className="py-2.5 px-3 border-r border-slate-200">ODT</th>
                <th className="py-2.5 px-3">Estatus</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-[11px]">
              {isLoading && items.length === 0 ? (
                <tr>
                  <td colSpan={17} className="py-10 text-center text-slate-400">
                    Cargando servicios ejecutados desde SIP...
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={17} className="py-10 text-center text-slate-400 italic">
                    No se encontraron servicios ejecutados para los filtros seleccionados.
                  </td>
                </tr>
              ) : (
                items.map((r: any, idx: number) => (
                  <tr key={r.id || idx} className="hover:bg-blue-50/40">
                    <td className="py-2 px-3 border-r border-slate-100 font-semibold text-slate-700">{r.almacen}</td>
                    <td className="py-2 px-3 border-r border-slate-100 font-mono text-slate-700">{r.fecha_sip || r.fecha}</td>
                    <td className="py-2 px-3 border-r border-slate-100 font-mono font-semibold text-blue-700">{r.nroSol || '-'}</td>
                    <td className="py-2 px-3 border-r border-slate-100 font-mono font-semibold text-indigo-700">{r.orden || '-'}</td>
                    <td className="py-2 px-3 border-r border-slate-100 font-mono font-bold text-slate-800" title={r.datos_descripcion}>
                      {r.cuenta || '-'}
                    </td>
                    <td className="py-2 px-3 border-r border-slate-100">
                      <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-semibold">
                        {r.clasificacion || '-'}
                      </span>
                    </td>
                    <td className="py-2 px-3 border-r border-slate-100 font-mono text-slate-600">{r.codigo}</td>
                    <td className="py-2 px-3 border-r border-slate-100 text-slate-800 max-w-[260px] truncate" title={r.descripcion}>
                      {r.descripcion}
                    </td>
                    <td className="py-2 px-3 border-r border-slate-100 text-right font-mono">
                      {r.cantEjecutada} <span className="text-[10px] text-slate-400">{r.unidad}</span>
                    </td>
                    <td className="py-2 px-3 border-r border-slate-100 text-right font-mono">{formatUSD(r.precioOC)}</td>
                    <td className="py-2 px-3 border-r border-slate-100 text-center font-mono text-[10px]">
                      <span className="px-1.5 py-0.5 rounded bg-blue-50 text-blue-800 font-bold">
                        {r.porcEjec}% / {r.porcAcum}%
                      </span>
                    </td>
                    <td className="py-2 px-3 border-r border-slate-100 text-right font-mono font-bold text-emerald-700">
                      {formatUSD(r.costoUsd)}
                    </td>
                    <td className="py-2 px-3 border-r border-slate-100 text-slate-700 max-w-[200px] truncate" title={r.proveedor}>
                      {r.proveedor || ''}
                    </td>
                    <td className="py-2 px-3 border-r border-slate-100 text-slate-600">{r.solicitado || '-'}</td>
                    <td className="py-2 px-3 border-r border-slate-100 text-slate-600 max-w-[260px] truncate" title={r.motivo}>
                      {r.motivo || '-'}
                    </td>
                    <td className="py-2 px-3 border-r border-slate-100 font-mono text-slate-600">{r.odt || '-'}</td>
                    <td className="py-2 px-3">
                      <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                        {r.estatus || 'EJECUTADO'}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* PAGINACIÓN */}
        <div className="px-4 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600">
          <div>
            Mostrando página <strong>{page}</strong> de <strong>{totalPages}</strong> ({formatLocaleVE(totalCount)} registros)
          </div>
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page <= 1}
              className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page >= totalPages}
              className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
