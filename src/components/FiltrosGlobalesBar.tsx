import React, { useState, useMemo, useRef, useEffect } from 'react';
import {
  useFiltrosGlobales,
  MESES_SIGMA,
  ANIOS_DISPONIBLES,
  CLASIFICACIONES_SIGMA,
  CATEGORIAS_SIGMA,
  ZONAS_SIGMA,
  NOMBRES_CORTOS_CUENTAS,
  getEstadoCierreMes,
  esMesSinDatosExternos,
  TipoPeriodo,
  ClasificacionFiltro,
} from '../context/FiltrosGlobalesContext';
import { MATRIZ_REAL_PROYECTOS_MENSUAL_2026 } from '../data/realProyectosMensual2026';
import { PENDIENTE_DE_CARGA } from '../utils/formato';
import {
  SlidersHorizontal,
  X,
  RotateCcw,
  Search,
  Check,
  ChevronDown,
  Lock,
  Clock,
  AlertCircle,
} from 'lucide-react';

interface FiltrosGlobalesBarProps {
  activeTab: string;
  entornoActivo: 'externos' | 'internos';
}

const TABS_SIN_BARRA = new Set([
  'usuarios',
  'importar',
  'unificada-sip',
  'unificada-consumos',
  'unificada-compras',
  'unificada-servicios',
  'unificada-correcciones',
]);

export const FiltrosGlobalesBar: React.FC<FiltrosGlobalesBarProps> = ({
  activeTab,
  entornoActivo,
}) => {
  const {
    filtros,
    setFiltro,
    toggleProyecto,
    limpiarFiltros,
    chipsActivos,
    estadoCierreActual,
    esPeriodoSinDatosExternos,
    mesNombreActual,
  } = useFiltrosGlobales();

  const [avanzadosOpen, setAvanzadosOpen] = useState(false);
  const [proyDropdownOpen, setProyDropdownOpen] = useState(false);
  const [proyQuery, setProyQuery] = useState('');
  const proyRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (proyRef.current && !proyRef.current.contains(e.target as Node)) {
        setProyDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const proyectosCatalogo = useMemo(() => {
    return Object.values(MATRIZ_REAL_PROYECTOS_MENSUAL_2026)
      .map((p) => ({
        codigo: p.cuentaAuxiliar,
        nombreCorto: NOMBRES_CORTOS_CUENTAS[p.cuentaAuxiliar] || '',
        descripcion: p.descripcion || p.cuentaAuxiliar,
      }))
      .sort((a, b) => a.codigo.localeCompare(b.codigo));
  }, []);

  const proyectosFiltrados = useMemo(() => {
    const q = proyQuery.trim().toLowerCase();
    if (!q) return proyectosCatalogo;
    return proyectosCatalogo.filter(
      (p) =>
        p.codigo.toLowerCase().includes(q) ||
        p.descripcion.toLowerCase().includes(q) ||
        p.nombreCorto.toLowerCase().includes(q)
    );
  }, [proyectosCatalogo, proyQuery]);

  if (TABS_SIN_BARRA.has(activeTab)) {
    return null;
  }

  // Cada módulo oculta los filtros que no le aplican (§4.2 #6)
  const esExternos = entornoActivo === 'externos' && !activeTab.startsWith('internos-');
  const mostrarClasificacion =
    activeTab === 'resumen-timaca' || activeTab === 'dashboard' || activeTab === 'internos-dashboard';
  const mostrarProyecto = esExternos;

  const tieneAvanzadosActivos = Boolean(
    filtros.cuentaAuxiliar ||
      filtros.categoria ||
      filtros.tipoInsumo ||
      filtros.tipoEquipo ||
      filtros.zona
  );

  return (
    <section
      aria-label="Filtros globales de SIGMA"
      className="bg-white border-b border-slate-200 shadow-2xs"
    >
      <div className="max-w-[1920px] mx-auto px-4 sm:px-6 lg:px-8 py-2.5 space-y-2">
        {/* Fila principal de filtros (§4.1 y §4.2) */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Año */}
          <div className="flex items-center gap-1.5">
            <label htmlFor="sigma-filtro-anio" className="text-xs font-semibold text-slate-600">
              Año
            </label>
            <select
              id="sigma-filtro-anio"
              value={filtros.anio}
              onChange={(e) => setFiltro('anio', Number(e.target.value))}
              className="h-8 px-2.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#020C54]/20"
            >
              {ANIOS_DISPONIBLES.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          </div>

          {/* Tipo de período */}
          <div className="inline-flex rounded-lg border border-slate-300 bg-slate-50 p-0.5 text-xs">
            {(
              [
                { id: 'mes', label: 'Mes' },
                { id: 'acumulado', label: 'Acumulado' },
                { id: 'personalizado', label: 'Rango' },
              ] as Array<{ id: TipoPeriodo; label: string }>
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setFiltro('tipoPeriodo', opt.id)}
                className={`px-2.5 py-1 rounded-md font-semibold transition-colors cursor-pointer ${
                  filtros.tipoPeriodo === opt.id
                    ? 'bg-[#020C54] text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Selector de mes o rango personalizado */}
          {filtros.tipoPeriodo === 'mes' && (
            <div className="flex items-center gap-1.5">
              <select
                aria-label="Mes"
                value={filtros.mes}
                onChange={(e) => setFiltro('mes', Number(e.target.value))}
                className="h-8 px-2.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#020C54]/20"
              >
                {MESES_SIGMA.map((m) => {
                  const est = getEstadoCierreMes(filtros.anio, m.num);
                  const sinDatos = esExternos && esMesSinDatosExternos(filtros.anio, m.num);
                  const sufijo = sinDatos
                    ? ` · ${PENDIENTE_DE_CARGA}`
                    : est === 'cerrado'
                    ? ' · Cerrado'
                    : ' · Preliminar';
                  return (
                    <option key={m.num} value={m.num}>
                      {m.nombre}
                      {sufijo}
                    </option>
                  );
                })}
              </select>

              {/* Insignia de estado D14 / §4.4 */}
              {esExternos && esPeriodoSinDatosExternos ? (
                <span className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold bg-slate-100 text-slate-700 border border-slate-300">
                  <AlertCircle className="w-3 h-3 text-slate-500" />
                  {PENDIENTE_DE_CARGA}
                </span>
              ) : estadoCierreActual === 'cerrado' ? (
                <span
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200"
                  title="Mes cerrado con Master Unificado aprobado por gerencia (D14)"
                >
                  <Lock className="w-3 h-3" />
                  Cerrado
                </span>
              ) : (
                <span
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200"
                  title="Preliminar (uso interno) hasta carga de Master aprobado (D14)"
                >
                  <Clock className="w-3 h-3" />
                  Preliminar
                </span>
              )}
            </div>
          )}

          {filtros.tipoPeriodo === 'personalizado' && (
            <div className="flex items-center gap-1.5 text-xs">
              <span className="text-slate-500 font-medium">Desde</span>
              <select
                aria-label="Mes desde"
                value={filtros.mesDesde}
                onChange={(e) => setFiltro('mesDesde', Number(e.target.value))}
                className="h-8 px-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800"
              >
                {MESES_SIGMA.map((m) => (
                  <option key={m.num} value={m.num}>
                    {m.nombre}
                  </option>
                ))}
              </select>
              <span className="text-slate-500 font-medium">hasta</span>
              <select
                aria-label="Mes hasta"
                value={filtros.mesHasta}
                onChange={(e) => setFiltro('mesHasta', Number(e.target.value))}
                className="h-8 px-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800"
              >
                {MESES_SIGMA.map((m) => (
                  <option key={m.num} value={m.num}>
                    {m.nombre}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Clasificación (§4.1) */}
          {mostrarClasificacion && (
            <select
              aria-label="Clasificación"
              value={filtros.clasificacion}
              onChange={(e) =>
                setFiltro('clasificacion', e.target.value as ClasificacionFiltro)
              }
              className="h-8 px-2.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#020C54]/20"
            >
              {CLASIFICACIONES_SIGMA.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          )}

          {/* Proyecto (multiselección con buscador, código + nombre completo sin cortar §4.2) */}
          {mostrarProyecto && (
            <div ref={proyRef} className="relative">
              <button
                type="button"
                onClick={() => setProyDropdownOpen((v) => !v)}
                className={`h-8 px-2.5 rounded-lg border text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
                  filtros.proyectos.length > 0
                    ? 'border-[#020C54] bg-blue-50 text-[#020C54]'
                    : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <span>
                  {filtros.proyectos.length === 0
                    ? 'Todos los proyectos'
                    : filtros.proyectos.length === 1
                    ? `${filtros.proyectos[0]}${
                        NOMBRES_CORTOS_CUENTAS[filtros.proyectos[0]]
                          ? ` · ${NOMBRES_CORTOS_CUENTAS[filtros.proyectos[0]]}`
                          : ''
                      }`
                    : `${filtros.proyectos.length} proyectos seleccionados`}
                </span>
                <ChevronDown className="w-3.5 h-3.5 shrink-0" />
              </button>

              {proyDropdownOpen && (
                <div className="absolute left-0 mt-1.5 z-50 w-[min(92vw,460px)] bg-white border border-slate-200 rounded-xl shadow-lg p-2.5 space-y-2">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={proyQuery}
                      onChange={(e) => setProyQuery(e.target.value)}
                      placeholder="Buscar por código TTE-C o nombre completo..."
                      className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-[#020C54]/20"
                    />
                  </div>
                  <div className="max-h-64 overflow-y-auto divide-y divide-slate-100">
                    {proyectosFiltrados.map((p) => {
                      const selected = filtros.proyectos.includes(p.codigo);
                      return (
                        <button
                          key={p.codigo}
                          type="button"
                          onClick={() => toggleProyecto(p.codigo)}
                          className={`w-full flex items-start gap-2.5 px-2 py-2 text-left rounded-lg transition-colors cursor-pointer ${
                            selected ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                          }`}
                        >
                          <span
                            className={`mt-0.5 w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                              selected
                                ? 'bg-[#020C54] border-[#020C54] text-white'
                                : 'border-slate-300 bg-white'
                            }`}
                          >
                            {selected && <Check className="w-3 h-3" />}
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-bold text-slate-900">
                              {p.codigo}
                              {p.nombreCorto ? ` · ${p.nombreCorto}` : ''}
                            </div>
                            <div className="text-[11px] text-slate-600 leading-snug break-words">
                              {p.descripcion}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                    {proyectosFiltrados.length === 0 && (
                      <div className="py-4 text-center text-xs text-slate-500">
                        Sin proyectos coincidentes
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Incluir ajustes posteriores (meses cerrados §4.1) */}
          {filtros.tipoPeriodo === 'mes' && estadoCierreActual === 'cerrado' && (
            <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer select-none px-1.5">
              <input
                type="checkbox"
                checked={filtros.incluirAjustesPosteriores}
                onChange={(e) => setFiltro('incluirAjustesPosteriores', e.target.checked)}
                className="rounded border-slate-300 text-[#020C54] focus:ring-[#020C54]"
              />
              <span>Incluir ajustes posteriores</span>
            </label>
          )}

          {/* Controles derechos: Avanzados + .00 Decimales + Limpiar */}
          <div className="flex items-center gap-1.5 ml-auto">
            <button
              type="button"
              onClick={() => setAvanzadosOpen((v) => !v)}
              className={`h-8 px-2.5 rounded-lg border text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
                avanzadosOpen || tieneAvanzadosActivos
                  ? 'border-[#020C54] bg-blue-50 text-[#020C54]'
                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Avanzados</span>
            </button>

            {/* Botón .00 Decimales (§4.3) */}
            <button
              type="button"
              onClick={() => setFiltro('mostrarDecimales', !filtros.mostrarDecimales)}
              title="Mostrar montos en USD con 2 decimales y coma venezolana"
              className={`h-8 px-2.5 rounded-lg border text-xs font-mono font-bold cursor-pointer transition-colors ${
                filtros.mostrarDecimales
                  ? 'border-[#020C54] bg-[#020C54] text-white'
                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              .00 Decimales
            </button>

            {chipsActivos.length > 0 && (
              <button
                type="button"
                onClick={limpiarFiltros}
                className="h-8 px-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700 flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Limpiar filtros</span>
              </button>
            )}
          </div>
        </div>

        {/* Panel de filtros avanzados (colapsado por defecto, §4.2) */}
        {avanzadosOpen && (
          <div className="pt-2 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                Cuenta auxiliar
              </label>
              <input
                type="text"
                value={filtros.cuentaAuxiliar}
                onChange={(e) => setFiltro('cuentaAuxiliar', e.target.value)}
                placeholder="Ej. TTE-C-0706"
                className="w-full h-8 px-2.5 rounded-lg border border-slate-300 text-xs text-slate-800"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                Categoría / Voz de gasto
              </label>
              <select
                value={filtros.categoria}
                onChange={(e) => setFiltro('categoria', e.target.value)}
                className="w-full h-8 px-2.5 rounded-lg border border-slate-300 bg-white text-xs text-slate-800"
              >
                <option value="">Todas las categorías</option>
                {CATEGORIAS_SIGMA.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                Tipo de insumo
              </label>
              <input
                type="text"
                value={filtros.tipoInsumo}
                onChange={(e) => setFiltro('tipoInsumo', e.target.value)}
                placeholder="Ej. Acero, Consumibles..."
                className="w-full h-8 px-2.5 rounded-lg border border-slate-300 text-xs text-slate-800"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                Tipo de equipo
              </label>
              <input
                type="text"
                value={filtros.tipoEquipo}
                onChange={(e) => setFiltro('tipoEquipo', e.target.value)}
                placeholder="Ej. Grúa, Montacargas..."
                className="w-full h-8 px-2.5 rounded-lg border border-slate-300 text-xs text-slate-800"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                Zona
              </label>
              <select
                value={filtros.zona}
                onChange={(e) => setFiltro('zona', e.target.value)}
                className="w-full h-8 px-2.5 rounded-lg border border-slate-300 bg-white text-xs text-slate-800"
              >
                <option value="">Todas las zonas</option>
                {ZONAS_SIGMA.map((z) => (
                  <option key={z} value={z}>
                    {z}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}

        {/* Etiquetas compactas de filtros activos (§4.2 #4) */}
        {chipsActivos.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            {chipsActivos.map((chip) => (
              <span
                key={chip.key}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100 border border-slate-200 text-[11px] font-medium text-slate-700"
              >
                <span>{chip.label}</span>
                <button
                  type="button"
                  onClick={chip.onRemove}
                  aria-label={`Quitar filtro ${chip.label}`}
                  className="text-slate-400 hover:text-slate-800 cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            ))}
          </div>
        )}

        {/* Banner §4.4 para meses sin carga en Externos */}
        {esExternos && esPeriodoSinDatosExternos && (
          <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700">
            <AlertCircle className="w-4 h-4 text-slate-500 shrink-0" />
            <span>
              <strong>{mesNombreActual} {filtros.anio}: {PENDIENTE_DE_CARGA}.</strong>{' '}
              Este mes aún no cuenta con cierre ni carga consolidada en Proyectos Externos; los valores no se muestran como 0.
            </span>
          </div>
        )}
      </div>
    </section>
  );
};
