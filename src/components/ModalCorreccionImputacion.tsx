import React, { useState, useEffect, useMemo } from 'react';
import {
  Edit3,
  X,
  CheckCircle2,
  AlertCircle,
  ArrowRight,
  Calendar,
  DollarSign,
  Percent,
  Check,
  Building2,
  Clock,
  Info,
  Sparkles,
  Inbox
} from 'lucide-react';
import { safeNumber, safeFormatUSD, safeFormatQuantity } from '../utils/numericHelpers';
import { CUENTAS_CORTAS_OFICIALES } from '../services/sipDataService';

export interface DatosCorreccionImputacion {
  recordId: string | number;
  documento: string;
  solicitud?: string;
  codigo: string;
  descripcion: string;
  cuentaAnterior: string;
  proyectoAnterior: string;
  nuevaCuenta: string;
  nuevoProyecto: string;
  nuevaFecha: string;
  nuevoMes: string;
  montoOriginalUSD: number;
  nuevoMontoUSD: number;
  esAbonoParcial: boolean;
  porcentajeAbono: number;
  saldoRestanteUSD: number;
  motivo: string;
  tipoCosto: 'Externo' | 'CAPEX' | 'OPEX' | 'General';
  solicitante?: string;
  comprador?: string;
  // Estado formal de recepción / ejecución (Suma al Monto Final)
  fueRecepcionado: boolean;
  numeroRC?: string;
  fechaRecepcion?: string;
  cantidadRecepcionada?: number;
}

interface ModalCorreccionImputacionProps {
  isOpen: boolean;
  onClose: () => void;
  // Puede recibir un SigmaRecord o un registro del Master Unificado
  item: any;
  onAplicar: (datos: DatosCorreccionImputacion) => Promise<void> | void;
  cuentasDisponibles?: { codigo: string; nombre: string }[];
}

export const ModalCorreccionImputacion: React.FC<ModalCorreccionImputacionProps> = ({
  isOpen,
  onClose,
  item,
  onAplicar,
  cuentasDisponibles
}) => {
  if (!isOpen || !item) return null;

  // Normalizar datos del registro recibido (SigmaRecord o MasterUnificado)
  const docRef = item.ordenCompra || item.oc || item.dp || item.sc || item.numero || item.documento || String(item.id || 'S/D');
  const scRef = item.solicitud || item.sc || item.pedido || item.pa || '';
  const codRef = item.codigo || item.material || 'S/C';
  const descRef = item.descripcion || 'Sin descripción';
  const catRef = item.categoria || 'Materiales Directos';
  const cantRef = safeNumber(item.cantidadPedida ?? item.cantidad ?? item.cantidadOC, 1);
  const unidRef = item.unidad || 'UND';
  const precioUnitRef = safeNumber(item.precioUnitario ?? item.costoUnitario ?? item.precio, 0);
  const montoOriginal = safeNumber(item.totalUSD ?? item.TotalD ?? item.total, cantRef * precioUnitRef);
  const cuentaActual = item.cuentaAuxiliar || item.cuenta || item.cuenta_aux || 'SIN ASIGNAR';
  const proyectoActual = item.proyectoNombre || item.datos_descripcion || CUENTAS_CORTAS_OFICIALES[cuentaActual] || cuentaActual;
  const solicitanteRef = item.solicitante || item.solicitado_por || item.creadaPor || 'Procura SIP';
  const compradorRef = item.comprador || 'Procura SIP';
  const motivoSIP = item.motivo || item.justificacion || 'Sin motivo adicional';

  // Fecha original normalizada
  const fechaOriginal = item.fecha || item.fechaMovimiento || '';

  // Formatear fecha para el input type="date" (YYYY-MM-DD)
  const parseFechaToISO = (fStr: string): string => {
    if (!fStr) return new Date().toISOString().split('T')[0];
    if (fStr.includes('-') && fStr.length === 10) return fStr;
    if (fStr.includes('/')) {
      const parts = fStr.split('/');
      if (parts.length === 3) {
        // DD/MM/YYYY -> YYYY-MM-DD
        const d = parts[0].padStart(2, '0');
        const m = parts[1].padStart(2, '0');
        const y = parts[2];
        return `${y}-${m}-${d}`;
      }
    }
    return new Date().toISOString().split('T')[0];
  };

  // Convertir fecha ISO a DD/MM/YYYY
  const formatISOToDDMMYYYY = (iso: string): string => {
    if (!iso) return '';
    const parts = iso.split('-');
    if (parts.length === 3) return `${parts[2]}/${parts[1]}/${parts[0]}`;
    return iso;
  };

  // ESTADOS DEL FORMULARIO DE CORRECCIÓN / ABONO
  const [nuevaCuenta, setNuevaCuenta] = useState<string>(cuentaActual === 'PROCURA' || cuentaActual === 'SIN ASIGNAR' ? 'STOCK-INTERNO' : cuentaActual);
  const [nuevoProyecto, setNuevoProyecto] = useState<string>(proyectoActual);
  const [nuevaFechaISO, setNuevaFechaISO] = useState<string>(parseFechaToISO(fechaOriginal));
  const [nuevoMes, setNuevoMes] = useState<string>(() => {
    if (item.mes) return item.mes.charAt(0).toUpperCase() + item.mes.slice(1).toLowerCase();
    if (item.nombre_mes) return item.nombre_mes.charAt(0).toUpperCase() + item.nombre_mes.slice(1).toLowerCase();
    return 'Octubre';
  });
  const [nuevoMonto, setNuevoMonto] = useState<number>(montoOriginal);
  const [porcentajeSeleccionado, setPorcentajeSeleccionado] = useState<number>(100);
  const [motivoCorreccion, setMotivoCorreccion] = useState<string>(
    item.detalleEdicion || `Imputación y asignación contable a proyecto ${cuentaActual}`
  );

  // Detección de si el registro es Servicio o Material
  const isServicio = 
    item.pilar === 'SERVICIO_EJECUTADO' || 
    item.pilar === 'SERVICIO_SIN_FINIQUITO' || 
    item.categoria === 'SERVICIOS' || 
    (item.tipo && String(item.tipo).toUpperCase().includes('SERV')) ||
    String(codRef).startsWith('SE-');

  // Inicializar estado formal de recepción
  const initialFueRecepcionado = Boolean(
    item.tieneRC || 
    item.recepcion || 
    item.rc || 
    item.pilar === 'MATERIAL_DESPACHADO' || 
    item.pilar === 'SERVICIO_EJECUTADO' || 
    item.pilar === 'MATERIAL_RECEPCIONADO' ||
    (item.recepcionRC && !item.recepcionRC.toLowerCase().includes('sin') && !item.recepcionRC.toLowerCase().includes('tránsito'))
  );

  const [fueRecepcionado, setFueRecepcionado] = useState<boolean>(initialFueRecepcionado);
  const [numeroRC, setNumeroRC] = useState<string>(
    item.recepcionRC || item.recepcion || item.rc || (initialFueRecepcionado ? (isServicio ? 'FINIQUITO-SIP' : `RC-${docRef}`) : '')
  );
  const [fechaRecepcionISO, setFechaRecepcionISO] = useState<string>(parseFechaToISO(item.fechaRecepcion || fechaOriginal));
  const [cantRecepcionada, setCantRecepcionada] = useState<number>(safeNumber(item.cantidadRecepcionada, cantRef));

  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [mensajeError, setMensajeError] = useState<string | null>(null);

  // Lista combinada de cuentas
  const listaCuentas = useMemo(() => {
    if (cuentasDisponibles && cuentasDisponibles.length > 0) return cuentasDisponibles;
    const itemsList: { codigo: string; nombre: string }[] = [];
    Object.entries(CUENTAS_CORTAS_OFICIALES).forEach(([codigo, nombre]) => {
      itemsList.push({ codigo, nombre });
    });
    return itemsList;
  }, [cuentasDisponibles]);

  // Al cambiar la cuenta auxiliar, autocompletar proyecto
  const handleCuentaChange = (cta: string) => {
    const clean = cta.trim().toUpperCase();
    setNuevaCuenta(clean);
    if (CUENTAS_CORTAS_OFICIALES[clean]) {
      setNuevoProyecto(CUENTAS_CORTAS_OFICIALES[clean]);
    } else {
      const match = listaCuentas.find(c => c.codigo.toUpperCase() === clean);
      if (match) setNuevoProyecto(match.nombre);
    }
  };

  // Cálculo en vivo del porcentaje y saldo
  const esAbonoParcial = nuevoMonto < montoOriginal - 0.009;
  const porcentajeCalculado = montoOriginal > 0 ? (nuevoMonto / montoOriginal) * 100 : 100;
  const saldoRestante = Math.max(0, montoOriginal - nuevoMonto);

  // Manejador de botones rápidos de porcentaje
  const handleSeleccionarPorcentaje = (pct: number) => {
    setPorcentajeSeleccionado(pct);
    const calculated = (montoOriginal * pct) / 100;
    setNuevoMonto(Number(calculated.toFixed(2)));
    if (pct < 100) {
      setMotivoCorreccion(`Abono parcial del ${pct}% de la orden (${safeFormatUSD(calculated)} de ${safeFormatUSD(montoOriginal)})`);
    } else {
      setMotivoCorreccion(`Imputación al 100% de la orden a ${nuevaCuenta}`);
    }
  };

  // Manejador de cambio manual del monto
  const handleMontoChange = (valStr: string) => {
    const val = safeNumber(valStr, 0);
    setNuevoMonto(val);
    if (montoOriginal > 0) {
      const pct = (val / montoOriginal) * 100;
      setPorcentajeSeleccionado(Math.round(pct));
    }
  };

  // Determinar Tipo de Costo de Destino
  const tipoCostoDestino = useMemo<'Externo' | 'CAPEX' | 'OPEX' | 'General'>(() => {
    const c = nuevaCuenta.toUpperCase().trim();
    if (
      c.startsWith('TT-I') || c.startsWith('TTI') || c.startsWith('TT-A') ||
      c.includes('INTERNO') || c.includes('CAPEX') || c.includes('INVERSION') ||
      c.includes('OBRA') || c.includes('STOCK')
    ) {
      return 'CAPEX';
    } else if (
      c.startsWith('EE') || c.startsWith('AE') || c.startsWith('SS-') ||
      c.includes('EQUIPO') || c.includes('MOVIL') || c.includes('MÓVIL') ||
      c.includes('FLOTA') || c.includes('TALLER') || c.includes('ADMIN') ||
      c.includes('RECURSOS') || c.includes('SOCIO')
    ) {
      return 'OPEX';
    } else if (c.startsWith('TTE') || c.startsWith('TSE')) {
      return 'Externo';
    }
    return 'CAPEX';
  }, [nuevaCuenta]);

  // Aplicar corrección
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nuevaCuenta.trim()) {
      setMensajeError('Por favor selecciona o ingresa una cuenta auxiliar válida.');
      return;
    }
    if (nuevoMonto <= 0) {
      setMensajeError('El monto a imputar debe ser mayor a cero.');
      return;
    }

    setIsSaving(true);
    setMensajeError(null);

    try {
      const datos: DatosCorreccionImputacion = {
        recordId: item.id || docRef,
        documento: docRef,
        solicitud: scRef,
        codigo: codRef,
        descripcion: descRef,
        cuentaAnterior: cuentaActual,
        proyectoAnterior: proyectoActual,
        nuevaCuenta: nuevaCuenta.trim().toUpperCase(),
        nuevoProyecto: nuevoProyecto.trim(),
        nuevaFecha: formatISOToDDMMYYYY(nuevaFechaISO),
        nuevoMes,
        montoOriginalUSD: montoOriginal,
        nuevoMontoUSD: nuevoMonto,
        esAbonoParcial,
        porcentajeAbono: Number(porcentajeCalculado.toFixed(1)),
        saldoRestanteUSD: Number(saldoRestante.toFixed(2)),
        motivo: motivoCorreccion.trim() || `Imputación ajustada a ${nuevaCuenta}`,
        tipoCosto: tipoCostoDestino,
        solicitante: solicitanteRef,
        comprador: compradorRef,
        fueRecepcionado,
        numeroRC: numeroRC.trim() || (fueRecepcionado ? (isServicio ? 'FINIQUITO-SIP' : `RC-${docRef}`) : ''),
        fechaRecepcion: formatISOToDDMMYYYY(fechaRecepcionISO),
        cantidadRecepcionada: cantRecepcionada
      };

      await onAplicar(datos);
      onClose();
    } catch (err: any) {
      setMensajeError(err.message || 'Error al guardar la corrección.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/70 backdrop-blur-xs overflow-y-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isSaving) onClose();
      }}
    >
      <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150 my-auto">
        
        {/* ================= HEADER DEL MODAL ================= */}
        <div className="p-4 sm:p-5 bg-gradient-to-r from-indigo-700 via-purple-700 to-indigo-900 text-white flex items-center justify-between shadow-md shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-white/10 border border-white/20 flex items-center justify-center shadow-xs">
              <Edit3 className="w-5 h-5 text-white" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm sm:text-base font-extrabold tracking-tight">
                  Corrección e Imputación Directa de Cuenta
                </h3>
                <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-emerald-400/20 text-emerald-200 border border-emerald-400/30">
                  {docRef}
                </span>
              </div>
              <p className="text-[11px] text-indigo-100/90 font-medium">
                Modifica cuenta auxiliar, fecha contable y monto (abono parcial o 100%) sin perder filtros
              </p>
            </div>
          </div>
          <button
            onClick={() => !isSaving && onClose()}
            className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center text-white transition-colors cursor-pointer"
            title="Cerrar ventana"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* ================= CUERPO DEL MODAL ================= */}
        <div className="p-4 sm:p-6 overflow-y-auto space-y-4 text-xs">
          
          {mensajeError && (
            <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span className="font-semibold text-xs">{mensajeError}</span>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-11 gap-4 items-stretch">
            
            {/* ----------------- PANEL IZQUIERDO: ORIGEN ACTUAL EN SIP ----------------- */}
            <div className="lg:col-span-5 bg-rose-50/50 border border-rose-200/80 rounded-2xl p-4 space-y-3 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-2.5">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-rose-800 flex items-center gap-1.5">
                    <AlertCircle className="w-3.5 h-3.5 text-rose-600" />
                    Imputación Actual en SIP
                  </span>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 border border-rose-200">
                    Origen
                  </span>
                </div>

                <div className="space-y-2 text-xs">
                  {/* Cuenta Actual */}
                  <div className="p-2.5 bg-white rounded-xl border border-slate-200 shadow-2xs">
                    <span className="text-[10px] uppercase font-bold text-slate-500 block mb-0.5">Cuenta Auxiliar Imputada:</span>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold text-rose-700 bg-rose-50 px-2.5 py-0.5 rounded-lg border border-rose-200 inline-block">
                        {cuentaActual}
                      </span>
                      <span className="text-[11px] font-semibold text-slate-700 truncate" title={proyectoActual}>
                        {proyectoActual}
                      </span>
                    </div>
                  </div>

                  {/* Solicitante Real vs Comprador */}
                  <div className="p-2.5 bg-white rounded-xl border border-slate-200 shadow-2xs">
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <span className="text-[10px] uppercase font-bold text-slate-500 block mb-0.5">Solicitante Real (SIP):</span>
                        <span className="font-bold text-slate-900 block truncate" title={solicitanteRef}>
                          {solicitanteRef}
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] uppercase font-bold text-slate-500 block mb-0.5">Comprador Procura:</span>
                        <span className="font-semibold text-slate-700 block truncate" title={compradorRef}>
                          {compradorRef}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Documento Oficial y Fecha Original */}
                  <div className="p-2.5 bg-white rounded-xl border border-slate-200 shadow-2xs">
                    <span className="text-[10px] uppercase font-bold text-slate-500 block mb-0.5">Documento Oficial SIP:</span>
                    <div className="font-mono text-xs font-bold text-slate-800 flex items-center justify-between">
                      <span>{docRef} {scRef ? `• SC: ${scRef}` : ''}</span>
                      <span className="text-slate-400 font-normal text-[11px]">({fechaOriginal || 'S/F'})</span>
                    </div>
                    {item.recepcionRC && (
                      <div className="mt-1 pt-1 border-t border-slate-100 flex items-center justify-between text-[10px]">
                        <span className="text-slate-400 uppercase font-semibold">Estado SIP Actual:</span>
                        <span className={`px-2 py-0.5 rounded-full font-bold text-[9px] border ${
                          initialFueRecepcionado
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            : 'bg-amber-50 text-amber-800 border-amber-200'
                        }`}>
                          {item.recepcionRC}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Ítem / Servicio Imputado */}
                  <div className="p-2.5 bg-white rounded-xl border border-rose-200/80 shadow-2xs space-y-1">
                    <span className="text-[10px] uppercase font-bold text-slate-500 block">Ítem / Servicio Imputado:</span>
                    <div className="text-xs font-semibold text-slate-900 leading-snug">
                      <span className="font-mono font-bold text-indigo-600 mr-1.5">[{codRef}]</span>
                      {descRef}
                    </div>
                    <div className="text-[10px] text-slate-500 font-mono flex items-center justify-between pt-0.5">
                      <span>Cat: {catRef}</span>
                      <span className="font-bold text-slate-700">{safeFormatQuantity(cantRef)} {unidRef}</span>
                    </div>
                  </div>

                  {/* Motivo registrado en SIP */}
                  <div className="p-2.5 bg-amber-50 rounded-xl border border-amber-200 shadow-2xs">
                    <span className="text-[10px] uppercase font-bold text-amber-900 block mb-0.5">Motivo registrado en SIP:</span>
                    <div className="text-xs italic text-amber-950 leading-relaxed font-medium">
                      "{motivoSIP}"
                    </div>
                  </div>
                </div>
              </div>

              {/* Monto Total Original USD */}
              <div className="pt-2.5 mt-2 border-t border-rose-200 flex items-center justify-between">
                <span className="text-slate-700 font-bold text-xs uppercase tracking-wide">Monto Total Original SIP:</span>
                <span className="font-mono text-base font-black text-rose-950">
                  {safeFormatUSD(montoOriginal)}
                </span>
              </div>
            </div>

            {/* ----------------- FLECHA CENTRAL ----------------- */}
            <div className="lg:col-span-1 flex items-center justify-center py-2 lg:py-0">
              <div className="w-10 h-10 rounded-2xl bg-indigo-50 border border-indigo-200 flex items-center justify-center text-indigo-700 shadow-xs">
                <ArrowRight className="w-5 h-5" />
              </div>
            </div>

            {/* ----------------- PANEL DERECHO: DESTINO Y EDICIÓN MEJORADA ----------------- */}
            <div className="lg:col-span-5 bg-emerald-50/50 border border-emerald-200 rounded-2xl p-4 space-y-3.5 flex flex-col justify-between">
              <div className="space-y-3">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-800 flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                    Destino Contable y Reclasificación
                  </span>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200">
                    {tipoCostoDestino}
                  </span>
                </div>

                {/* 1. Selector de Nueva Cuenta Auxiliar */}
                <div>
                  <label className="block text-[11px] font-bold uppercase text-slate-700 mb-1">
                    Nueva Cuenta Auxiliar SIP: <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="text"
                    list="cuentas-modal-autocomplete"
                    placeholder="Escribe o selecciona la cuenta (ej: STOCK-INTERNO, TTE-C-0706)..."
                    value={nuevaCuenta}
                    onChange={(e) => handleCuentaChange(e.target.value)}
                    className="w-full bg-white border border-slate-300 rounded-xl p-2.5 text-xs text-slate-900 font-mono font-bold focus:outline-none focus:border-emerald-500 shadow-2xs"
                  />
                  <datalist id="cuentas-modal-autocomplete">
                    {listaCuentas.map((c) => (
                      <option key={c.codigo} value={c.codigo}>
                        {c.codigo} - {c.nombre}
                      </option>
                    ))}
                  </datalist>

                  {/* Botones rápidos de cuentas frecuentes */}
                  <div className="flex flex-wrap gap-1.5 mt-1.5">
                    <button
                      type="button"
                      onClick={() => handleCuentaChange('STOCK-INTERNO')}
                      className={`px-2 py-0.5 rounded-lg text-[10px] font-bold transition cursor-pointer ${
                        nuevaCuenta === 'STOCK-INTERNO' 
                          ? 'bg-amber-600 text-white' 
                          : 'bg-amber-100 hover:bg-amber-200 text-amber-900 border border-amber-300'
                      }`}
                    >
                      📦 STOCK-INTERNO
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCuentaChange('TTE-C-0706')}
                      className="px-2 py-0.5 rounded-lg text-[10px] font-bold bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 cursor-pointer"
                    >
                      Planta Pellas
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCuentaChange('TTE-C-0671')}
                      className="px-2 py-0.5 rounded-lg text-[10px] font-bold bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 cursor-pointer"
                    >
                      PMH 2da Línea
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCuentaChange('TTI-C-0095')}
                      className="px-2 py-0.5 rounded-lg text-[10px] font-bold bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 cursor-pointer"
                    >
                      Obra Civil (CAPEX)
                    </button>
                  </div>
                </div>

                {/* 2. Nombre / Descripción del Proyecto */}
                <div>
                  <label className="block text-[11px] font-bold uppercase text-slate-700 mb-1">
                    Proyecto Oficial Asociado:
                  </label>
                  <input
                    type="text"
                    placeholder="Nombre del proyecto..."
                    value={nuevoProyecto}
                    onChange={(e) => setNuevoProyecto(e.target.value)}
                    className="w-full bg-white border border-slate-300 rounded-xl p-2 text-xs text-slate-900 font-semibold focus:outline-none focus:border-emerald-500 shadow-2xs"
                  />
                </div>

                {/* 3. Edición de Fecha y Período Contable */}
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-bold uppercase text-slate-700 mb-1 flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5 text-indigo-600" />
                      Fecha de Imputación:
                    </label>
                    <input
                      type="date"
                      value={nuevaFechaISO}
                      onChange={(e) => setNuevaFechaISO(e.target.value)}
                      className="w-full bg-white border border-slate-300 rounded-xl p-2 text-xs text-slate-900 font-mono font-bold focus:outline-none focus:border-emerald-500 shadow-2xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold uppercase text-slate-700 mb-1 flex items-center justify-between">
                      <span>Mes / Período:</span>
                      <span className="text-[10px] text-indigo-700 font-semibold lowercase">corte</span>
                    </label>
                    <select
                      value={nuevoMes}
                      onChange={(e) => setNuevoMes(e.target.value)}
                      className="w-full bg-white border border-slate-300 rounded-xl p-2 text-xs text-slate-900 font-bold focus:outline-none focus:border-emerald-500 shadow-2xs cursor-pointer"
                    >
                      <option value="Octubre">📅 Octubre 2026</option>
                      <option value="Noviembre">📅 Noviembre 2026</option>
                      <option value="Diciembre">📅 Diciembre 2026</option>
                      <option value="Septiembre">📅 Septiembre 2026</option>
                      <option value="Agosto">📅 Agosto 2026</option>
                      <option value="Julio">📅 Julio 2026</option>
                    </select>
                  </div>
                </div>

                {/* 4. EDICIÓN DE MONTO Y GESTIÓN DE ABONOS PARCIALES */}
                <div className="p-3 bg-white rounded-2xl border border-emerald-200/90 shadow-2xs space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-[11px] font-bold uppercase text-slate-800 flex items-center gap-1">
                      <DollarSign className="w-3.5 h-3.5 text-emerald-600" />
                      Monto a Imputar (Abono / Pago Parcial):
                    </label>
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                      esAbonoParcial
                        ? 'bg-amber-100 text-amber-800 border border-amber-300'
                        : 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                    }`}>
                      {esAbonoParcial ? `Abono Parcial (${porcentajeCalculado.toFixed(1)}%)` : '100% Total'}
                    </span>
                  </div>

                  {/* Chips de selección rápida de porcentaje */}
                  <div className="flex items-center gap-1.5">
                    <span className="text-[10px] font-bold text-slate-400 uppercase">Abonar:</span>
                    {[100, 75, 50, 30].map((pct) => (
                      <button
                        key={pct}
                        type="button"
                        onClick={() => handleSeleccionarPorcentaje(pct)}
                        className={`px-2.5 py-1 rounded-lg text-[10px] font-bold transition cursor-pointer ${
                          porcentajeSeleccionado === pct
                            ? 'bg-emerald-600 text-white shadow-xs'
                            : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200'
                        }`}
                      >
                        {pct}%
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => setPorcentajeSeleccionado(0)}
                      className="px-2 py-1 rounded-lg text-[10px] font-semibold text-slate-500 hover:text-slate-800 cursor-pointer"
                    >
                      Monto Libre
                    </button>
                  </div>

                  {/* Input de monto numérico */}
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400 font-bold">
                      $
                    </div>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={nuevoMonto || ''}
                      onChange={(e) => handleMontoChange(e.target.value)}
                      className="w-full bg-slate-50 border border-slate-300 rounded-xl py-2 pl-7 pr-3 text-sm font-mono font-black text-slate-900 focus:outline-none focus:border-emerald-500 focus:bg-white"
                      placeholder="0.00"
                    />
                  </div>

                  {/* Calculadora en vivo de Abono vs Saldo */}
                  {esAbonoParcial ? (
                    <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200/80 text-[11px] space-y-1">
                      <div className="flex justify-between items-center text-amber-950 font-semibold">
                        <span>Abono Registrado:</span>
                        <span className="font-mono font-bold text-emerald-700">{safeFormatUSD(nuevoMonto)}</span>
                      </div>
                      <div className="flex justify-between items-center text-amber-900">
                        <span>Saldo Pendiente Restante:</span>
                        <span className="font-mono font-black text-rose-700">{safeFormatUSD(saldoRestante)}</span>
                      </div>
                      <p className="text-[10px] text-amber-800/90 pt-0.5 leading-tight">
                        💡 Este movimiento se registrará como un <strong>abono parcial</strong>. El saldo de {safeFormatUSD(saldoRestante)} quedará pendiente para imputaciones futuras.
                      </p>
                    </div>
                  ) : (
                    <div className="p-2 rounded-xl bg-emerald-50 border border-emerald-200 text-[10px] text-emerald-800 font-medium flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      <span>Imputación completa por el 100% del monto total ({safeFormatUSD(montoOriginal)}).</span>
                    </div>
                  )}
                </div>

                {/* 5. ESTADO DE RECEPCIÓN / SERVICIO EJECUTADO (SUMA AL MONTO FINAL) */}
                <div className="p-3 bg-white rounded-2xl border border-indigo-200/90 shadow-2xs space-y-2.5">
                  <div className="flex items-center justify-between">
                    <label className="text-[11px] font-bold uppercase text-slate-800 flex items-center gap-1.5">
                      <Inbox className="w-3.5 h-3.5 text-indigo-600" />
                      {isServicio ? 'Ejecución del Servicio / Finiquito:' : 'Recepción Física en Almacén:'}
                    </label>
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full flex items-center gap-1 ${
                      fueRecepcionado
                        ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                        : 'bg-amber-100 text-amber-800 border border-amber-300'
                    }`}>
                      {fueRecepcionado ? (
                        <>
                          <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                          <span>Suma al Monto Final Ejecutado</span>
                        </>
                      ) : (
                        <>
                          <Clock className="w-3 h-3 text-amber-600" />
                          <span>Pendiente en Tránsito</span>
                        </>
                      )}
                    </span>
                  </div>

                  {/* Selector con dos opciones interactivas */}
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setFueRecepcionado(true);
                        if (!numeroRC) {
                          setNumeroRC(isServicio ? 'FINIQUITO-SIP' : `RC-${docRef}`);
                        }
                      }}
                      className={`p-2.5 rounded-xl border text-left transition cursor-pointer flex flex-col justify-between ${
                        fueRecepcionado
                          ? 'bg-emerald-50/80 border-emerald-400 text-emerald-950 ring-2 ring-emerald-500/20 shadow-xs'
                          : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-emerald-900 flex items-center gap-1">
                          {isServicio ? '✓ Servicio Ejecutado' : '✓ Material Recepcionado'}
                        </span>
                        {fueRecepcionado && <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />}
                      </div>
                      <span className="text-[10px] text-slate-500 mt-1 leading-tight">
                        {isServicio
                          ? 'Finiquitado con recepción formal. Suma al costo final ejecutado.'
                          : 'Ingresó formalmente al almacén. Suma al monto final ejecutado.'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setFueRecepcionado(false)}
                      className={`p-2.5 rounded-xl border text-left transition cursor-pointer flex flex-col justify-between ${
                        !fueRecepcionado
                          ? 'bg-amber-50/80 border-amber-400 text-amber-950 ring-2 ring-amber-500/20 shadow-xs'
                          : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-amber-900 flex items-center gap-1">
                          {isServicio ? '⏳ Sin Finiquito (En Curso)' : '⏳ Sin Recepción (Tránsito)'}
                        </span>
                        {!fueRecepcionado && <span className="w-2 h-2 rounded-full bg-amber-500" />}
                      </div>
                      <span className="text-[10px] text-slate-500 mt-1 leading-tight">
                        {isServicio
                          ? 'Servicio emitido aún sin acta de finiquito. Compromiso en curso.'
                          : 'Material en tránsito o en procura. Queda como orden pendiente.'}
                      </span>
                    </button>
                  </div>

                  {/* Detalle si fue recepcionado */}
                  {fueRecepcionado ? (
                    <div className="p-2.5 rounded-xl bg-emerald-50/60 border border-emerald-200 space-y-2 animate-in fade-in">
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[10px] font-bold uppercase text-slate-600 mb-0.5">
                            {isServicio ? 'Nº Acta / Finiquito RC:' : 'Nº Recepción Almacén (RC):'}
                          </label>
                          <input
                            type="text"
                            placeholder={isServicio ? 'Ej: RC-FINIQUITO' : 'Ej: RC-2026-001'}
                            value={numeroRC}
                            onChange={(e) => setNumeroRC(e.target.value)}
                            className="w-full bg-white border border-slate-300 rounded-lg p-1.5 text-xs text-slate-900 font-mono font-bold focus:outline-none focus:border-emerald-500"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold uppercase text-slate-600 mb-0.5">
                            Fecha de Recepción:
                          </label>
                          <input
                            type="date"
                            value={fechaRecepcionISO}
                            onChange={(e) => setFechaRecepcionISO(e.target.value)}
                            className="w-full bg-white border border-slate-300 rounded-lg p-1.5 text-xs text-slate-900 font-bold focus:outline-none focus:border-emerald-500"
                          />
                        </div>
                      </div>

                      <div className="flex items-center justify-between text-[11px] pt-1 border-t border-emerald-200/60 text-emerald-900 font-semibold">
                        <span className="flex items-center gap-1">
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                          Monto que suma al Costo Final Ejecutado:
                        </span>
                        <span className="font-mono text-xs font-black text-emerald-700 bg-white px-2 py-0.5 rounded border border-emerald-300">
                          +{safeFormatUSD(nuevoMonto)}
                        </span>
                      </div>
                    </div>
                  ) : (
                    <div className="p-2 rounded-xl bg-amber-50/60 border border-amber-200 text-[10px] text-amber-900 flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                      <span>Permanecerá en <strong>Compromisos en Tránsito</strong> sin sumarse al monto final ejecutado hasta confirmar recepción o finiquito.</span>
                    </div>
                  )}
                </div>

                {/* 6. Motivo de la Corrección */}
                <div>
                  <label className="block text-[11px] font-bold uppercase text-slate-700 mb-1">
                    Motivo / Justificación de la Corrección:
                  </label>
                  <input
                    type="text"
                    placeholder="Justificación del ajuste o abono..."
                    value={motivoCorreccion}
                    onChange={(e) => setMotivoCorreccion(e.target.value)}
                    className="w-full bg-white border border-slate-300 rounded-xl p-2 text-xs text-slate-900 focus:outline-none focus:border-emerald-500 shadow-2xs font-medium"
                  />
                  <div className="flex flex-wrap gap-1 mt-1">
                    <button
                      type="button"
                      onClick={() => setMotivoCorreccion('Reposición de stock para revisión y recepción de Daniela')}
                      className="text-[10px] text-indigo-600 hover:text-indigo-800 hover:underline cursor-pointer"
                    >
                      + Reposición Daniela
                    </button>
                    <span className="text-slate-300">•</span>
                    <button
                      type="button"
                      onClick={() => setMotivoCorreccion('Abono parcial de material en tránsito')}
                      className="text-[10px] text-indigo-600 hover:text-indigo-800 hover:underline cursor-pointer"
                    >
                      + Abono material
                    </button>
                  </div>
                </div>

              </div>

              {/* Impacto Inmediato */}
              <div className="p-2.5 rounded-xl bg-white border border-slate-200 text-[10px] text-slate-500 leading-snug">
                <span className="font-bold text-slate-700 block mb-0.5">⚡ Impacto Inmediato:</span>
                Al confirmar, se actualizará este costo a la nueva cuenta y fecha en SIGMA y el Master Unificado en 0ms, recalculando los KPIs sin recargar la página.
              </div>
            </div>

          </div>
        </div>

        {/* ================= FOOTER DEL MODAL ================= */}
        <div className="p-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between shrink-0">
          <span className="text-[11px] text-slate-500">
            Registro Oficial: <strong className="font-mono text-slate-800 font-bold">{docRef}</strong>
          </span>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => !isSaving && onClose()}
              disabled={isSaving}
              className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:text-slate-900 hover:bg-slate-200 transition-colors cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={handleSubmit}
              disabled={isSaving || !nuevaCuenta.trim() || nuevoMonto <= 0}
              className="flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-md shadow-emerald-600/20 disabled:opacity-50 transition-all cursor-pointer"
            >
              <Check className="w-4 h-4" />
              {isSaving ? 'Aplicando e Imputando...' : 'Aplicar Corrección e Imputar'}
            </button>
          </div>
        </div>

      </div>
    </div>
  );
};
