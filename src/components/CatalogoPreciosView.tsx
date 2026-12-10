import { formatLocaleVE } from '../utils/formato';
import React, { useState, useEffect, useMemo, useRef } from 'react';
import * as XLSX from 'xlsx';
import {
  Search,
  DollarSign,
  AlertTriangle,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Download,
  Edit3,
  RotateCcw,
  ShoppingBag,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Filter,
  Layers,
  ArrowUpDown,
  History,
  X,
  Sparkles,
  ShieldCheck,
  Check,
  FileText,
  Eye,
  Upload,
  Calendar,
  Lock,
  BookOpen
} from 'lucide-react';
import { UsuarioSistema } from '../types/usuarios';
import { pullCloudPreciosManuales } from '../services/costosCloudSync';
import {
  BitacoraPrecioSipRow,
  FECHA_MINIMA_VIGENCIA_PRECIO,
  importarTasasBcv,
  listarBitacoraPreciosSip,
  listarTasasBcv,
  mapearPrecioVigenteBitacora,
  NuevaEntradaBitacoraPrecio,
  registrarEnBitacoraPreciosSip,
  verificarSesionSupabase,
} from '../services/preciosSipService';

export interface CompraItem {
  id?: string | number;
  almacen?: string;
  solicitudCompra?: string;
  ordenCompra?: string;
  fechaSolicitud?: string;
  fechaOC?: string;
  nombre_mes?: string;
  codigo: string;
  descripcion: string;
  motivo?: string;
  categoria?: string;
  cantidadSolicitada?: number;
  cantidadOC?: number;
  cantidadRecepcionada?: number;
  unidad?: string;
  cuentaAuxiliar?: string;
  proveedor?: string;
  comprador?: string;
  solicitante?: string;
  precioUnitario: number;
  totalUSD: number;
  precioBs?: number;
  monedaOrden?: string;
  tipo?: string;
}

export interface ConsumoItem {
  id?: string | number;
  almacen?: string;
  numero?: string;
  pedido?: string;
  fecha?: string;
  nombre_mes?: string;
  codigo: string;
  descripcion: string;
  cantidad: number;
  unidad?: string;
  cuentaAuxiliar?: string;
  solicitante?: string;
  motivo?: string;
  categoria?: string;
  costoUnitario: number;
  totalUSD: number;
}

export type EstadoAuditoriaPrecio = 'actualizado' | 'desactualizado' | 'sin_oc' | 'falta_tasa';

export interface ArticuloPrecioAuditoria {
  codigo: string;
  descripcion: string;
  unidad: string;
  categoria: string;
  esServicio: boolean;
  precioGlobalContrato?: boolean;
  totalConsumos: number;
  cantidadConsumida: number;
  totalMontoConsumosUSD: number;
  costoPromedioDespacho: number;
  precioSipVigente: number;
  tieneBitacora: boolean;
  bitacoraVigente?: BitacoraPrecioSipRow;
  ultimaCompra?: CompraItem;
  precioUltimaCompra: number;
  fechaUltimaCompra: string;
  ordenUltimaCompra: string;
  proveedorUltimaCompra: string;
  cuentaAuxiliarUltima?: string;
  motivoUltima?: string;
  solicitanteUltima?: string;
  compradorUltima?: string;
  faltaTasaBcv: boolean;
  fechaFaltaTasaBcv?: string;
  convertidaConTasaBcv?: number;
  precioPromedioCompras: number;
  totalComprasRegistradas: number;
  comprasHistorial: CompraItem[];
  ultimoRegistroCompras?: CompraItem;
  precioManual?: number;
  motivoAjuste?: string;
  fechaAjuste?: string;
  precioOficial: number;
  fuentePrecio: 'Sistema' | 'Ultima Compra' | 'Precio Promedio' | 'Manual' | 'Bitacora' | 'Critico';
  diferenciaUSD: number;
  variacionPorcentaje: number;
  impactoUSD: number;
  estado: EstadoAuditoriaPrecio;
}

const normalizeCompraRaw = (raw: any): CompraItem => ({
  id: raw.id,
  almacen: raw.almacen,
  solicitudCompra: raw.solicitudCompra || raw.sc || '',
  ordenCompra: raw.ordenCompra || raw.oc || '',
  fechaSolicitud: raw.fechaSolicitud || raw.fecha_solicitud || '',
  fechaOC: raw.fechaOC || raw.fecha_oc || raw.fecha || '',
  nombre_mes: raw.nombre_mes || '',
  codigo: String(raw.codigo || '').trim(),
  descripcion: String(raw.descripcion || '').trim(),
  motivo: raw.motivo || '',
  categoria: raw.categoria || '',
  cantidadSolicitada: Number(raw.cantidadSolicitada ?? raw.cantidad_solicitada ?? 0) || 0,
  cantidadOC: Number(raw.cantidadOC ?? raw.cantidad_oc ?? 0) || 0,
  cantidadRecepcionada: Number(raw.cantidadRecepcionada ?? raw.cantidad_recibida ?? 0) || 0,
  unidad: raw.unidad || 'UND',
  cuentaAuxiliar: raw.cuentaAuxiliar || raw.cuenta_aux || '',
  proveedor: raw.proveedor || '',
  comprador: raw.comprador || '',
  solicitante: raw.solicitante || '',
  precioUnitario: Number(raw.precioUnitario ?? raw.precio_unitario ?? 0) || 0,
  totalUSD: Number(raw.totalUSD ?? raw.total_usd ?? 0) || 0,
  precioBs: Number(raw.precioBs ?? raw.precio_bs ?? 0) || 0,
  monedaOrden: String(raw.monedaOrden ?? raw.moneda_orden ?? '').toUpperCase().trim(),
  tipo: raw.tipo || '',
});

const normalizeConsumoRaw = (raw: any): ConsumoItem => ({
  id: raw.id,
  almacen: raw.almacen,
  numero: raw.numero,
  pedido: raw.pedido,
  fecha: raw.fecha || '',
  nombre_mes: raw.nombre_mes || '',
  codigo: String(raw.codigo || '').trim(),
  descripcion: String(raw.descripcion || '').trim(),
  cantidad: Number(raw.cantidad ?? 0) || 0,
  unidad: raw.unidad || 'UND',
  cuentaAuxiliar: raw.cuentaAuxiliar || raw.cuenta_aux || '',
  solicitante: raw.solicitante || '',
  motivo: raw.motivo || '',
  categoria: raw.categoria || '',
  costoUnitario: Number(raw.costoUnitario ?? raw.costo_unitario ?? 0) || 0,
  totalUSD: Number(raw.totalUSD ?? raw.total_usd ?? 0) || 0,
});

export const getPrecioCompraUnitario = (
  c: CompraItem,
  tasasBcv: Record<string, number> = {}
): { precio: number; esGlobal: boolean; faltaTasaBcv: boolean; tasaUsada?: number } => {
  if (typeof c.precioUnitario === 'number' && c.precioUnitario > 0) {
    return { precio: c.precioUnitario, esGlobal: false, faltaTasaBcv: false };
  }
  const cant = c.cantidadOC || c.cantidadRecepcionada || c.cantidadSolicitada || 1;
  if (typeof c.totalUSD === 'number' && c.totalUSD > 0 && cant > 0) {
    return { precio: c.totalUSD / cant, esGlobal: true, faltaTasaBcv: false };
  }
  const esBs =
    Boolean(c.monedaOrden) &&
    !c.monedaOrden!.includes('USD') &&
    !c.monedaOrden!.includes('DOLAR') &&
    !c.monedaOrden!.includes('EUR') &&
    !c.monedaOrden!.includes('$');
  const precioBs = Number(c.precioBs || 0);
  if (esBs && precioBs > 0) {
    const fechaClave = String(c.fechaOC || c.fechaSolicitud || '').slice(0, 10);
    const tasa = fechaClave ? tasasBcv[fechaClave] : 0;
    if (tasa && tasa > 0) {
      return { precio: precioBs / tasa, esGlobal: false, faltaTasaBcv: false, tasaUsada: tasa };
    }
    return { precio: 0, esGlobal: false, faltaTasaBcv: true };
  }
  return { precio: 0, esGlobal: false, faltaTasaBcv: false };
};

export const getCostoConsumoUnitario = (c: ConsumoItem): number => {
  if (typeof c.costoUnitario === 'number' && c.costoUnitario > 0) {
    return c.costoUnitario;
  }
  const cant = c.cantidad || 1;
  if (typeof c.totalUSD === 'number' && c.totalUSD > 0 && cant > 0) {
    return c.totalUSD / cant;
  }
  return 0;
};

export const esServicioConcepto = (codigo: string, unidad?: string, categoria?: string): boolean => {
  const cod = (codigo || '').toUpperCase().trim();
  const uni = (unidad || '').toUpperCase().trim();

  if (
    cod.startsWith('RP') ||
    cod.startsWith('AC') ||
    cod.startsWith('MA') ||
    cod.startsWith('CO') ||
    cod.startsWith('HE') ||
    cod.startsWith('EQ') ||
    cod.startsWith('SI') ||
    cod.startsWith('TM')
  ) {
    return false;
  }

  if (cod.startsWith('SE') || uni === 'USE') {
    return true;
  }

  const cat = (categoria || '').toUpperCase().trim();
  const esUnidadFisica = ['JG', 'KG', 'MTR', 'LTS', 'PZA', 'M2', 'M3', 'TON', 'PL', 'ROLLO', 'CAJA', 'SACO', 'PAR'].includes(uni);
  return !esUnidadFisica && (cat.includes('SERVICIO') || cat.includes('FLETE'));
};

export const normalizarCategoria = (codigo: string, categoriaOriginal?: string): string => {
  const cod = (codigo || '').toUpperCase().trim();
  const cat = (categoriaOriginal || '').trim();

  if (cod.startsWith('RP') && cat.toUpperCase().includes('SERVICIO')) {
    return 'Repuestos Mecánicos';
  }
  if (!cat || cat === 'Compras Directas' || cat === 'Materiales Directos') {
    if (cod.startsWith('RP')) return 'Repuestos Mecánicos';
    if (cod.startsWith('AC')) return 'Materiales Acero Al Carbono';
    if (cod.startsWith('CO')) return 'Consumibles';
    if (cod.startsWith('HE')) return 'Herramientas';
    if (cod.startsWith('EQ')) return 'Equipos';
    if (cod.startsWith('SI')) return 'Seguridad Industrial';
    if (cod.startsWith('SE')) return 'SERVICIOS';
  }
  return cat || 'Materiales Directos';
};

function parseExcelDateCell(val: any): string {
  if (val == null || val === '') return '';
  if (typeof val === 'number' && val > 20000 && val < 90000) {
    const utcDays = Math.floor(val - 25569);
    const d = new Date(utcDays * 86400 * 1000);
    return d.toISOString().slice(0, 10);
  }
  const s = String(val).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const m = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (m) {
    return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  }
  return '';
}

interface CatalogoPreciosViewProps {
  currentUser?: UsuarioSistema;
  onVolver?: () => void;
}

export const CatalogoPreciosView: React.FC<CatalogoPreciosViewProps> = ({
  currentUser,
  onVolver
}) => {
  const [loading, setLoading] = useState<boolean>(true);
  const [compras, setCompras] = useState<CompraItem[]>([]);
  const [consumos, setConsumos] = useState<ConsumoItem[]>([]);
  const [preciosManuales, setPreciosManuales] = useState<Record<string, { precio: number; motivo: string; fecha: string }>>({});

  const [bitacora, setBitacora] = useState<BitacoraPrecioSipRow[]>([]);
  const [bitacoraMissingTable, setBitacoraMissingTable] = useState<boolean>(false);
  const [tasasBcv, setTasasBcv] = useState<Record<string, number>>({});
  const [sesionSupabase, setSesionSupabase] = useState<{ autenticado: boolean; email?: string; mensaje?: string }>({
    autenticado: false,
  });

  const [toleranciaPct, setToleranciaPct] = useState<number>(1);
  const [tipoInsumo, setTipoInsumo] = useState<'materiales' | 'servicios' | 'todos'>('materiales');

  const [searchTerm, setSearchTerm] = useState<string>('');
  const [filtroEstado, setFiltroEstado] = useState<'todos' | EstadoAuditoriaPrecio | 'bitacora'>('todos');
  const [filtroCategoria, setFiltroCategoria] = useState<string>('TODAS');
  const [filtroProveedor, setFiltroProveedor] = useState<string>('TODOS');
  const [fechaOcDesde, setFechaOcDesde] = useState<string>('');
  const [fechaOcHasta, setFechaOcHasta] = useState<string>('');
  const [sortBy, setSortBy] = useState<'impacto' | 'desfase' | 'consumo' | 'codigo' | 'reciente' | 'precio'>('impacto');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');

  const handleSort = (col: 'impacto' | 'desfase' | 'consumo' | 'codigo' | 'reciente' | 'precio') => {
    if (sortBy === col) {
      setSortOrder(prev => prev === 'asc' ? 'desc' : 'asc');
    } else {
      setSortBy(col);
      setSortOrder(col === 'codigo' ? 'asc' : 'desc');
    }
    setCurrentPage(1);
  };

  const [currentPage, setCurrentPage] = useState<number>(1);
  const itemsPerPage = 40;

  const [editandoCodigo, setEditandoCodigo] = useState<string | null>(null);
  const [valorEdicion, setValorEdicion] = useState<string>('');
  const [motivoEdicion, setMotivoEdicion] = useState<string>('');
  const [guardandoAjuste, setGuardandoAjuste] = useState<boolean>(false);

  const [articuloSeleccionado, setArticuloSeleccionado] = useState<ArticuloPrecioAuditoria | null>(null);
  const [mostrarBitacora, setMostrarBitacora] = useState<boolean>(false);
  const [confirmSyncModal, setConfirmSyncModal] = useState<{
    items: ArticuloPrecioAuditoria[];
    aplicaDesde: string;
    motivo: string;
  } | null>(null);
  const [sincronizando, setSincronizando] = useState<boolean>(false);

  const fileInputBcvRef = useRef<HTMLInputElement | null>(null);
  const [notificacion, setNotificacion] = useState<{ tipo: 'success' | 'info' | 'warning'; texto: string } | null>(null);

  const showFlash = (texto: string, tipo: 'success' | 'info' | 'warning' = 'success') => {
    setNotificacion({ tipo, texto });
    setTimeout(() => setNotificacion(null), 4500);
  };

  const nombreUsuarioActivo =
    sesionSupabase.email || currentUser?.nombre || currentUser?.correo || 'Usuario SIGMA';

  const recargarBitacoraYTasas = async () => {
    const [ses, bitRes, tasasRes] = await Promise.all([
      verificarSesionSupabase(),
      listarBitacoraPreciosSip(),
      listarTasasBcv(),
    ]);
    setSesionSupabase(ses);
    setBitacora(bitRes.items);
    setBitacoraMissingTable(bitRes.missingTable);
    setTasasBcv(tasasRes.tasas);
  };

  useEffect(() => {
    void recargarBitacoraYTasas();
    try {
      const saved = localStorage.getItem('timaca_precios_manuales_v1');
      if (saved) setPreciosManuales(JSON.parse(saved));
    } catch {}
    void pullCloudPreciosManuales().then((cloudMap) => {
      if (cloudMap && Object.keys(cloudMap).length > 0) {
        setPreciosManuales(cloudMap);
      }
    });
  }, []);

  const fetchData = async () => {
    setLoading(true);
    try {
      let rawCompras: CompraItem[] = [];
      let rawConsumos: ConsumoItem[] = [];

      const fetchHeaders = {
        'Cache-Control': 'no-cache, no-store, must-revalidate, proxy-revalidate, max-age=0',
        'Pragma': 'no-cache',
        'Expires': '0'
      };
      const queryBuster = `_t=${Date.now()}`;

      try {
        const resComp = await fetch(`/api/compras?limit=25000&${queryBuster}`, {
          cache: 'no-store',
          headers: fetchHeaders,
          signal: AbortSignal.timeout(4000)
        });
        if (resComp.ok) {
          const data = await resComp.json();
          const arr = Array.isArray(data) ? data : (data.items || []);
          rawCompras = arr.map(normalizeCompraRaw);
        }
      } catch {
        try {
          const resStatic = await fetch(`/data/sip/compras.json?${queryBuster}`, {
            cache: 'no-store',
            headers: fetchHeaders
          });
          if (resStatic.ok) {
            const data = await resStatic.json();
            const arr = Array.isArray(data) ? data : (data.items || []);
            rawCompras = arr.map(normalizeCompraRaw);
          }
        } catch {}
      }

      try {
        const resCons = await fetch(`/api/consumos?limit=50000&${queryBuster}`, {
          cache: 'no-store',
          headers: fetchHeaders,
          signal: AbortSignal.timeout(4000)
        });
        if (resCons.ok) {
          const data = await resCons.json();
          const arr = Array.isArray(data) ? data : (data.items || []);
          rawConsumos = arr.map(normalizeConsumoRaw);
        }
      } catch {
        try {
          const resStatic = await fetch(`/data/sip/consumos.json?${queryBuster}`, {
            cache: 'no-store',
            headers: fetchHeaders
          });
          if (resStatic.ok) {
            const data = await resStatic.json();
            const arr = Array.isArray(data) ? data : (data.items || []);
            rawConsumos = arr.map(normalizeConsumoRaw);
          }
        } catch {}
      }

      setCompras(rawCompras);
      setConsumos(rawConsumos);
      showFlash(`Cargados ${formatLocaleVE(rawConsumos.length)} consumos y ${formatLocaleVE(rawCompras.length)} compras del SIP.`, 'info');
    } catch (error) {
      console.error('Error al obtener datos de compras/consumos:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const bitacoraPorCodigo = useMemo(() => mapearPrecioVigenteBitacora(bitacora), [bitacora]);

  const catalogoArticulos = useMemo(() => {
    const mapaArticulos = new Map<string, {
      codigo: string;
      descripcion: string;
      unidad: string;
      categoria: string;
      totalConsumos: number;
      cantidadConsumida: number;
      totalMontoConsumosUSD: number;
      costoSum: number;
      costoCount: number;
      compras: CompraItem[];
    }>();

    for (const c of consumos) {
      const cod = (c.codigo || '').trim().toUpperCase();
      if (!cod) continue;

      if (!mapaArticulos.has(cod)) {
        mapaArticulos.set(cod, {
          codigo: cod,
          descripcion: (c.descripcion || '').trim(),
          unidad: (c.unidad || 'UND').trim(),
          categoria: normalizarCategoria(cod, c.categoria),
          totalConsumos: 0,
          cantidadConsumida: 0,
          totalMontoConsumosUSD: 0,
          costoSum: 0,
          costoCount: 0,
          compras: []
        });
      }

      const art = mapaArticulos.get(cod)!;
      art.totalConsumos += 1;
      art.cantidadConsumida += (c.cantidad || 0);
      art.totalMontoConsumosUSD += (c.totalUSD || 0);

      const costoUnit = getCostoConsumoUnitario(c);
      if (costoUnit > 0) {
        art.costoSum += costoUnit;
        art.costoCount += 1;
      }
    }

    for (const comp of compras) {
      const cod = (comp.codigo || '').trim().toUpperCase();
      if (!cod) continue;

      if (!mapaArticulos.has(cod)) {
        mapaArticulos.set(cod, {
          codigo: cod,
          descripcion: (comp.descripcion || '').trim(),
          unidad: (comp.unidad || 'UND').trim(),
          categoria: normalizarCategoria(cod, comp.categoria),
          totalConsumos: 0,
          cantidadConsumida: 0,
          totalMontoConsumosUSD: 0,
          costoSum: 0,
          costoCount: 0,
          compras: []
        });
      }

      mapaArticulos.get(cod)!.compras.push(comp);
    }

    const tol = Number.isFinite(toleranciaPct) && toleranciaPct >= 0 ? toleranciaPct : 1;
    const resultado: ArticuloPrecioAuditoria[] = [];

    mapaArticulos.forEach((art, cod) => {
      const historial = [...art.compras].sort((a, b) => {
        const fa = String(a.fechaOC || a.fechaSolicitud || '').slice(0, 10);
        const fb = String(b.fechaOC || b.fechaSolicitud || '').slice(0, 10);
        const cmpFecha = fb.localeCompare(fa);
        if (cmpFecha !== 0) return cmpFecha;
        const ocA = String(a.ordenCompra || a.solicitudCompra || '');
        const ocB = String(b.ordenCompra || b.solicitudCompra || '');
        return ocB.localeCompare(ocA, undefined, { numeric: true, sensitivity: 'base' });
      });

      let faltaTasaBcv = false;
      let fechaFaltaTasaBcv: string | undefined;
      for (const c of historial) {
        const info = getPrecioCompraUnitario(c, tasasBcv);
        if (info.faltaTasaBcv) {
          faltaTasaBcv = true;
          fechaFaltaTasaBcv = String(c.fechaOC || c.fechaSolicitud || '').slice(0, 10);
          break;
        }
        if (info.precio > 0) break;
      }

      const ultimaValida = historial.find(c => getPrecioCompraUnitario(c, tasasBcv).precio > 0);
      const infoUltima = ultimaValida
        ? getPrecioCompraUnitario(ultimaValida, tasasBcv)
        : { precio: 0, esGlobal: false, faltaTasaBcv: false };
      const precioUltima = infoUltima.precio;
      const fechaUltima = ultimaValida ? (ultimaValida.fechaOC || ultimaValida.fechaSolicitud || '-') : '-';
      const ordenUltima = ultimaValida ? (ultimaValida.ordenCompra || ultimaValida.solicitudCompra || '-') : '-';
      const provUltima = ultimaValida ? (ultimaValida.proveedor || '-') : '-';
      const ctaAuxUltima = ultimaValida ? (ultimaValida.cuentaAuxiliar || '') : (historial[0]?.cuentaAuxiliar || '');
      const motivoUltima = ultimaValida ? (ultimaValida.motivo || '') : (historial[0]?.motivo || '');
      const solicitanteUltima = ultimaValida ? (ultimaValida.solicitante || '') : (historial[0]?.solicitante || '');
      const compradorUltima = ultimaValida ? (ultimaValida.comprador || '') : (historial[0]?.comprador || '');

      let sumProd = 0;
      let sumCant = 0;
      for (const c of historial) {
        const { precio: pu } = getPrecioCompraUnitario(c, tasasBcv);
        if (pu > 0) {
          const cant = c.cantidadOC || c.cantidadRecepcionada || 1;
          sumProd += pu * cant;
          sumCant += cant;
        }
      }
      const precioPromedio = sumCant > 0 ? (sumProd / sumCant) : 0;
      const costoDespachoProm = art.costoCount > 0 ? (art.costoSum / art.costoCount) : 0;
      const esServicio = esServicioConcepto(cod, art.unidad, art.categoria);

      const registroBitacora = bitacoraPorCodigo[cod];
      const ajusteManual = preciosManuales[cod];
      const tieneManual = !!(ajusteManual && typeof ajusteManual.precio === 'number');

      const precioSipVigente = registroBitacora
        ? registroBitacora.precio_nuevo
        : (tieneManual ? ajusteManual.precio : costoDespachoProm);

      let fuente: ArticuloPrecioAuditoria['fuentePrecio'] = 'Sistema';
      if (registroBitacora) fuente = 'Bitacora';
      else if (tieneManual) fuente = 'Manual';
      else if (costoDespachoProm === 0 && precioUltima > 0) fuente = 'Ultima Compra';
      else if (costoDespachoProm === 0 && precioPromedio > 0) fuente = 'Precio Promedio';
      else if (costoDespachoProm === 0 && precioUltima === 0) fuente = 'Critico';

      const precioOficial = registroBitacora
        ? registroBitacora.precio_nuevo
        : (tieneManual ? ajusteManual.precio : (costoDespachoProm > 0 ? costoDespachoProm : precioUltima));

      let diferenciaUSD = 0;
      let varPorc = 0;
      let impactoUSD = 0;
      let estado: EstadoAuditoriaPrecio = 'actualizado';

      if (faltaTasaBcv) {
        estado = 'falta_tasa';
      } else if (precioUltima === 0) {
        estado = 'sin_oc';
      } else if (esServicio) {
        diferenciaUSD = precioSipVigente > 0 ? (precioSipVigente - precioUltima) : 0;
        varPorc = precioSipVigente > 0
          ? Math.round(((precioSipVigente - precioUltima) / precioUltima) * 1000) / 10
          : 0;
        impactoUSD = Math.abs(diferenciaUSD) * art.cantidadConsumida;
        estado = precioSipVigente > 0 && Math.abs(varPorc) > tol ? 'desactualizado' : 'actualizado';
      } else {
        diferenciaUSD = precioSipVigente - precioUltima;
        varPorc = Math.round(((precioSipVigente - precioUltima) / precioUltima) * 1000) / 10;
        impactoUSD = Math.abs(diferenciaUSD) * art.cantidadConsumida;
        if (precioSipVigente === 0 && art.totalConsumos > 0) {
          estado = 'desactualizado';
        } else if (Math.abs(varPorc) > tol) {
          estado = 'desactualizado';
        } else {
          estado = 'actualizado';
        }
      }

      resultado.push({
        codigo: cod,
        descripcion: art.descripcion,
        unidad: art.unidad,
        categoria: art.categoria,
        esServicio,
        precioGlobalContrato: infoUltima.esGlobal,
        totalConsumos: art.totalConsumos,
        cantidadConsumida: Math.round(art.cantidadConsumida * 100) / 100,
        totalMontoConsumosUSD: Math.round(art.totalMontoConsumosUSD * 100) / 100,
        costoPromedioDespacho: Math.round(costoDespachoProm * 100) / 100,
        precioSipVigente: Math.round(precioSipVigente * 100) / 100,
        tieneBitacora: Boolean(registroBitacora),
        bitacoraVigente: registroBitacora,
        ultimaCompra: ultimaValida,
        precioUltimaCompra: Math.round(precioUltima * 100) / 100,
        fechaUltimaCompra: fechaUltima,
        ordenUltimaCompra: ordenUltima,
        proveedorUltimaCompra: provUltima,
        cuentaAuxiliarUltima: ctaAuxUltima,
        motivoUltima: motivoUltima,
        solicitanteUltima: solicitanteUltima,
        compradorUltima: compradorUltima,
        faltaTasaBcv,
        fechaFaltaTasaBcv,
        convertidaConTasaBcv: infoUltima.tasaUsada,
        precioPromedioCompras: Math.round(precioPromedio * 100) / 100,
        totalComprasRegistradas: historial.length,
        comprasHistorial: historial,
        ultimoRegistroCompras: historial.length > 0 ? historial[0] : undefined,
        precioManual: tieneManual ? ajusteManual.precio : undefined,
        motivoAjuste: registroBitacora?.motivo || ajusteManual?.motivo,
        fechaAjuste: registroBitacora?.aplica_desde || ajusteManual?.fecha,
        precioOficial: Math.round(precioOficial * 100) / 100,
        fuentePrecio: fuente,
        diferenciaUSD: Math.round(diferenciaUSD * 100) / 100,
        variacionPorcentaje: varPorc,
        impactoUSD: Math.round(impactoUSD * 100) / 100,
        estado
      });
    });

    return resultado;
  }, [compras, consumos, preciosManuales, bitacoraPorCodigo, tasasBcv, toleranciaPct]);

  const conteoMateriales = useMemo(() => catalogoArticulos.filter(a => !a.esServicio).length, [catalogoArticulos]);
  const conteoServicios = useMemo(() => catalogoArticulos.filter(a => a.esServicio).length, [catalogoArticulos]);

  const articulosActivosPorTipo = useMemo(() => {
    if (tipoInsumo === 'materiales') return catalogoArticulos.filter(a => !a.esServicio);
    if (tipoInsumo === 'servicios') return catalogoArticulos.filter(a => a.esServicio);
    return catalogoArticulos;
  }, [catalogoArticulos, tipoInsumo]);

  const metricas = useMemo(() => {
    let actualizados = 0;
    let desactualizados = 0;
    let sinOc = 0;
    let faltaTasa = 0;
    let impactoTotalUSD = 0;
    let enBitacora = 0;

    for (const a of articulosActivosPorTipo) {
      if (a.tieneBitacora) enBitacora++;
      if (a.estado === 'actualizado') actualizados++;
      else if (a.estado === 'desactualizado') {
        desactualizados++;
        impactoTotalUSD += a.impactoUSD;
      } else if (a.estado === 'falta_tasa') faltaTasa++;
      else sinOc++;
    }

    const total = articulosActivosPorTipo.length;
    const pctActualizados = total > 0 ? Math.round((actualizados / total) * 1000) / 10 : 0;

    return {
      totalArticulos: total,
      actualizados,
      pctActualizados,
      desactualizados,
      sinOc,
      faltaTasa,
      enBitacora,
      impactoTotalUSD: Math.round(impactoTotalUSD * 100) / 100
    };
  }, [articulosActivosPorTipo]);

  const categoriasDisponibles = useMemo(() => {
    const s = new Set<string>();
    articulosActivosPorTipo.forEach(a => {
      if (a.categoria) s.add(a.categoria);
    });
    return Array.from(s).sort();
  }, [articulosActivosPorTipo]);

  const proveedoresDisponibles = useMemo(() => {
    const s = new Set<string>();
    articulosActivosPorTipo.forEach(a => {
      if (a.proveedorUltimaCompra && a.proveedorUltimaCompra !== '-') {
        s.add(a.proveedorUltimaCompra);
      }
    });
    return Array.from(s).sort();
  }, [articulosActivosPorTipo]);

  const articulosFiltrados = useMemo(() => {
    let list = [...articulosActivosPorTipo];

    if (searchTerm.trim()) {
      const q = searchTerm.toLowerCase().trim();
      list = list.filter(a =>
        a.codigo.toLowerCase().includes(q) ||
        a.descripcion.toLowerCase().includes(q) ||
        a.proveedorUltimaCompra.toLowerCase().includes(q) ||
        a.ordenUltimaCompra.toLowerCase().includes(q) ||
        (a.cuentaAuxiliarUltima && a.cuentaAuxiliarUltima.toLowerCase().includes(q)) ||
        (a.motivoUltima && a.motivoUltima.toLowerCase().includes(q))
      );
    }

    if (filtroEstado === 'bitacora') {
      list = list.filter(a => a.tieneBitacora);
    } else if (filtroEstado !== 'todos') {
      list = list.filter(a => a.estado === filtroEstado);
    }

    if (filtroCategoria !== 'TODAS') {
      list = list.filter(a => a.categoria === filtroCategoria);
    }

    if (filtroProveedor !== 'TODOS') {
      list = list.filter(a => a.proveedorUltimaCompra === filtroProveedor);
    }

    if (fechaOcDesde) {
      list = list.filter(a => {
        const f = String(a.fechaUltimaCompra || '').slice(0, 10);
        return f && f !== '-' && f >= fechaOcDesde;
      });
    }

    if (fechaOcHasta) {
      list = list.filter(a => {
        const f = String(a.fechaUltimaCompra || '').slice(0, 10);
        return f && f !== '-' && f <= fechaOcHasta;
      });
    }

    list.sort((a, b) => {
      let valA = 0;
      let valB = 0;

      switch (sortBy) {
        case 'impacto':
          valA = a.impactoUSD;
          valB = b.impactoUSD;
          break;
        case 'desfase':
          valA = Math.abs(a.variacionPorcentaje);
          valB = Math.abs(b.variacionPorcentaje);
          break;
        case 'consumo':
          valA = a.totalMontoConsumosUSD;
          valB = b.totalMontoConsumosUSD;
          break;
        case 'precio':
          valA = a.precioSipVigente;
          valB = b.precioSipVigente;
          break;
        case 'reciente': {
          const fa = a.fechaUltimaCompra && a.fechaUltimaCompra !== '-' ? a.fechaUltimaCompra : '0000-00-00';
          const fb = b.fechaUltimaCompra && b.fechaUltimaCompra !== '-' ? b.fechaUltimaCompra : '0000-00-00';
          return sortOrder === 'asc' ? fa.localeCompare(fb) : fb.localeCompare(fa);
        }
        case 'codigo':
        default:
          return sortOrder === 'asc'
            ? a.codigo.localeCompare(b.codigo)
            : b.codigo.localeCompare(a.codigo);
      }

      return sortOrder === 'asc' ? valA - valB : valB - valA;
    });

    return list;
  }, [
    articulosActivosPorTipo,
    searchTerm,
    filtroEstado,
    filtroCategoria,
    filtroProveedor,
    fechaOcDesde,
    fechaOcHasta,
    sortBy,
    sortOrder
  ]);

  const totalPages = Math.ceil(articulosFiltrados.length / itemsPerPage) || 1;
  const articulosPaginados = useMemo(() => {
    const start = (currentPage - 1) * itemsPerPage;
    return articulosFiltrados.slice(start, start + itemsPerPage);
  }, [articulosFiltrados, currentPage]);

  const ejecutarRegistroBitacora = async (entradas: NuevaEntradaBitacoraPrecio[], mensajeExito: string) => {
    if (!sesionSupabase.autenticado) {
      showFlash(
        sesionSupabase.mensaje ||
          'Debes iniciar sesión con tu cuenta de Supabase para registrar cambios en la bitácora.',
        'warning'
      );
      return false;
    }

    setGuardandoAjuste(true);
    const res = await registrarEnBitacoraPreciosSip(entradas);
    setGuardandoAjuste(false);

    if (!res.ok) {
      showFlash(res.error || 'No se pudo registrar en la bitácora.', 'warning');
      return false;
    }

    await recargarBitacoraYTasas();
    showFlash(mensajeExito, 'success');
    return true;
  };

  const guardarPrecioManual = async (codigo: string, precio: number, motivo: string = 'Ajuste manual en auditoría') => {
    const item = catalogoArticulos.find(a => a.codigo === codigo);
    const ok = await ejecutarRegistroBitacora(
      [
        {
          codigo,
          descripcion: item?.descripcion,
          precio_anterior: item?.precioSipVigente ?? 0,
          precio_nuevo: Math.round(precio * 10000) / 10000,
          orden_compra: item?.ordenUltimaCompra !== '-' ? item?.ordenUltimaCompra : undefined,
          fecha_oc: item?.fechaUltimaCompra !== '-' ? item?.fechaUltimaCompra : undefined,
          proveedor: item?.proveedorUltimaCompra !== '-' ? item?.proveedorUltimaCompra : undefined,
          aplica_desde: FECHA_MINIMA_VIGENCIA_PRECIO,
          tipo_evento: 'ajuste_manual',
          motivo,
          usuario: nombreUsuarioActivo,
        },
      ],
      `Precio registrado en bitácora para ${codigo}: $${formatLocaleVE(precio, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USD (vigente desde ${FECHA_MINIMA_VIGENCIA_PRECIO}).`
    );

    if (ok) {
      setEditandoCodigo(null);
      setValorEdicion('');
      setMotivoEdicion('');
    }
  };

  const revertirPrecioBitacora = async (item: ArticuloPrecioAuditoria) => {
    if (!item.bitacoraVigente) return;
    await ejecutarRegistroBitacora(
      [
        {
          codigo: item.codigo,
          descripcion: item.descripcion,
          precio_anterior: item.precioSipVigente,
          precio_nuevo: item.costoPromedioDespacho,
          orden_compra: item.ordenUltimaCompra !== '-' ? item.ordenUltimaCompra : undefined,
          fecha_oc: item.fechaUltimaCompra !== '-' ? item.fechaUltimaCompra : undefined,
          proveedor: item.proveedorUltimaCompra !== '-' ? item.proveedorUltimaCompra : undefined,
          aplica_desde: FECHA_MINIMA_VIGENCIA_PRECIO,
          tipo_evento: 'reversion',
          motivo: `Reversión al costo original SIP ($${formatLocaleVE(item.costoPromedioDespacho, { minimumFractionDigits: 2, maximumFractionDigits: 2 })})`,
          usuario: nombreUsuarioActivo,
        },
      ],
      `Reversión registrada como nueva fila en la bitácora para ${item.codigo}.`
    );
  };

  const abrirConfirmacionSync = (items: ArticuloPrecioAuditoria[]) => {
    const sincronizables = items.filter(a => a.precioUltimaCompra > 0 && !a.faltaTasaBcv);
    if (sincronizables.length === 0) {
      showFlash('No hay ítems con precio de última OC válido para sincronizar.', 'info');
      return;
    }
    setConfirmSyncModal({
      items: sincronizables,
      aplicaDesde: FECHA_MINIMA_VIGENCIA_PRECIO,
      motivo:
        sincronizables.length === 1
          ? `Sincronización con última OC (${sincronizables[0].ordenUltimaCompra})`
          : `Sincronización masiva con última OC (${sincronizables.length} ítems)`,
    });
  };

  const confirmarSincronizacionBitacora = async () => {
    if (!confirmSyncModal) return;
    setSincronizando(true);
    const entradas: NuevaEntradaBitacoraPrecio[] = confirmSyncModal.items.map(a => ({
      codigo: a.codigo,
      descripcion: a.descripcion,
      precio_anterior: a.precioSipVigente,
      precio_nuevo: a.precioUltimaCompra,
      orden_compra: a.ordenUltimaCompra !== '-' ? a.ordenUltimaCompra : undefined,
      fecha_oc: a.fechaUltimaCompra !== '-' ? a.fechaUltimaCompra : undefined,
      proveedor: a.proveedorUltimaCompra !== '-' ? a.proveedorUltimaCompra : undefined,
      aplica_desde:
        confirmSyncModal.aplicaDesde >= FECHA_MINIMA_VIGENCIA_PRECIO
          ? confirmSyncModal.aplicaDesde
          : FECHA_MINIMA_VIGENCIA_PRECIO,
      tipo_evento: 'sincronizacion',
      motivo: confirmSyncModal.motivo,
      usuario: nombreUsuarioActivo,
    }));

    const ok = await ejecutarRegistroBitacora(
      entradas,
      `Sincronizados ${formatLocaleVE(entradas.length)} ítem(s) en sigma_precios_sip_bitacora (vigente desde ${confirmSyncModal.aplicaDesde}).`
    );
    setSincronizando(false);
    if (ok) {
      setConfirmSyncModal(null);
    }
  };

  const manejarImportarExcelBcv = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!sesionSupabase.autenticado) {
      showFlash(
        sesionSupabase.mensaje ||
          'Debes iniciar sesión con tu cuenta de Supabase para importar tasas BCV.',
        'warning'
      );
      return;
    }

    try {
      const buffer = await file.arrayBuffer();
      const wb = XLSX.read(buffer, { type: 'array' });
      const sheet = wb.Sheets[wb.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json<Record<string, any>>(sheet);

      const parsed: Array<{ fecha: string; tasa_bcv: number }> = [];
      for (const r of rows) {
        const keys = Object.keys(r);
        const kFecha = keys.find(k => k.toLowerCase().includes('fecha'));
        const kTasa = keys.find(k => k.toLowerCase().includes('tasa') || k.toLowerCase().includes('bcv'));
        if (!kFecha || !kTasa) continue;
        const fecha = parseExcelDateCell(r[kFecha]);
        const rawTasa = String(r[kTasa] ?? '').replace(',', '.').trim();
        const tasa = Number(rawTasa);
        if (fecha && Number.isFinite(tasa) && tasa > 0) {
          parsed.push({ fecha, tasa_bcv: tasa });
        }
      }

      if (parsed.length === 0) {
        showFlash('El Excel debe contener columnas "fecha" y "tasa" con valores válidos.', 'warning');
        return;
      }

      const res = await importarTasasBcv(parsed, nombreUsuarioActivo);
      if (!res.ok) {
        showFlash(res.error || 'Error importando tasas BCV.', 'warning');
        return;
      }
      await recargarBitacoraYTasas();
      showFlash(`Importadas ${formatLocaleVE(res.totalImportadas)} tasas BCV en Supabase.`, 'success');
    } catch {
      showFlash('No se pudo leer el archivo Excel de tasas BCV.', 'warning');
    }
  };

  const exportarListaACorregir = () => {
    const porCorregir = articulosFiltrados
      .filter(a => a.estado === 'desactualizado' || a.estado === 'falta_tasa')
      .sort((a, b) => b.impactoUSD - a.impactoUSD);

    if (porCorregir.length === 0) {
      showFlash('No hay precios desactualizados o pendientes en la vista filtrada.', 'info');
      return;
    }

    const rows = porCorregir.map((a, idx) => ({
      'N°': idx + 1,
      'Código': a.codigo,
      'Descripción': a.descripcion,
      'Unidad': a.unidad,
      'Voz de Gasto / Categoría': a.categoria,
      'Precio SIP Vigente (USD)': a.precioSipVigente,
      'Última OC N°': a.ordenUltimaCompra,
      'Fecha Última OC': a.fechaUltimaCompra,
      'Proveedor': a.proveedorUltimaCompra,
      'Precio Unitario Última OC (USD)': a.faltaTasaBcv ? 'Falta tasa BCV' : a.precioUltimaCompra,
      'Diferencia (USD)': a.faltaTasaBcv ? '' : a.diferenciaUSD,
      'Diferencia (%)': a.faltaTasaBcv ? '' : `${a.variacionPorcentaje > 0 ? '+' : ''}${a.variacionPorcentaje}%`,
      'Cantidad Despachada': a.cantidadConsumida,
      'Impacto (USD)': a.faltaTasaBcv ? '' : a.impactoUSD,
      'Estado': a.estado === 'falta_tasa' ? 'Falta tasa BCV' : 'Desactualizado',
    }));

    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Precios a Corregir SIP');
    XLSX.writeFile(wb, `TIMACA_Lista_Precios_Corregir_SIP_${new Date().toISOString().split('T')[0]}.xlsx`);
    showFlash(`Exportada "Lista de precios a corregir en el SIP" (${formatLocaleVE(rows.length)} ítems).`);
  };

  const exportarExcel = () => {
    const exportRows = articulosFiltrados.map((a, idx) => ({
      'N°': idx + 1,
      'Código': a.codigo,
      'Tipo de Concepto': a.esServicio ? 'Servicio / Flete' : 'Material de Almacén',
      'Descripción': a.descripcion,
      'Categoría': a.categoria,
      'Unidad': a.unidad,
      'Cantidad Despachada': a.cantidadConsumida,
      'Precio SIP Vigente (USD)': a.precioSipVigente,
      'Última OC N°': a.ordenUltimaCompra,
      'Fecha Última OC': a.fechaUltimaCompra,
      'Proveedor': a.proveedorUltimaCompra,
      'Precio Unitario Última OC (USD)': a.faltaTasaBcv ? 'Falta tasa BCV' : a.precioUltimaCompra,
      'Diferencia (USD)': a.faltaTasaBcv ? '' : a.diferenciaUSD,
      'Diferencia (%)': a.faltaTasaBcv ? '' : `${a.variacionPorcentaje > 0 ? '+' : ''}${a.variacionPorcentaje}%`,
      'Impacto (USD)': a.faltaTasaBcv ? '' : a.impactoUSD,
      'Estado Auditoría':
        a.estado === 'actualizado'
          ? 'Actualizado'
          : a.estado === 'desactualizado'
            ? 'Desactualizado'
            : a.estado === 'falta_tasa'
              ? 'Falta tasa BCV'
              : 'Sin OC registrada',
      'Vigente en Bitácora Desde': a.bitacoraVigente?.aplica_desde || '-',
    }));

    const ws = XLSX.utils.json_to_sheet(exportRows);
    const wb = XLSX.utils.book_new();
    const tituloSheet = tipoInsumo === 'materiales' ? 'Materiales Almacén' : tipoInsumo === 'servicios' ? 'Servicios Obra' : 'Catálogo Completo';
    XLSX.utils.book_append_sheet(wb, ws, tituloSheet);
    XLSX.writeFile(wb, `TIMACA_Catalogo_${tipoInsumo}_${new Date().toISOString().split('T')[0]}.xlsx`);
    showFlash(`Catálogo de ${tipoInsumo} exportado exitosamente a Excel.`);
  };

  return (
    <div className="flex-1 flex flex-col min-h-screen bg-slate-50 text-slate-900 font-sans">
      <input
        ref={fileInputBcvRef}
        type="file"
        accept=".xlsx,.xls,.csv"
        onChange={manejarImportarExcelBcv}
        className="hidden"
      />

      {notificacion && (
        <div className={`fixed bottom-5 right-5 z-50 flex items-center gap-2 px-4 py-3 rounded-xl shadow-xl border text-xs font-semibold transition-all duration-300 ${
          notificacion.tipo === 'success'
            ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
            : notificacion.tipo === 'warning'
              ? 'bg-amber-50 border-amber-300 text-amber-950'
              : 'bg-blue-50 border-blue-300 text-blue-900'
        }`}>
          <CheckCircle2 className={`w-4 h-4 shrink-0 ${
            notificacion.tipo === 'success'
              ? 'text-emerald-600'
              : notificacion.tipo === 'warning'
                ? 'text-amber-600'
                : 'text-blue-600'
          }`} />
          <span>{notificacion.texto}</span>
        </div>
      )}

      {/* HEADER SUPERIOR */}
      <div className="bg-white border-b border-slate-200 px-6 py-4 shadow-2xs sticky top-0 z-30">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-700 shadow-2xs">
              <DollarSign className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-xl font-bold text-slate-900 tracking-tight">Catálogo de Precios SIP · Auditoría contra última OC</h1>
                <span className="px-2 py-0.5 rounded-md text-[10px] font-mono font-bold bg-amber-100 text-amber-800 border border-amber-300 uppercase">
                  SIP · Uso interno
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Sinceración de precios vigentes contra última OC (vigencia desde julio 2026+, sin recalcular meses cerrados 2024–junio 2026).
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={() => abrirConfirmacionSync(articulosActivosPorTipo.filter(a => a.estado === 'desactualizado'))}
              disabled={sincronizando}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-amber-600 hover:bg-amber-700 text-white transition-all shadow-xs active:scale-95 cursor-pointer disabled:opacity-50"
              title="Sincroniza todos los ítems desactualizados con su última OC en la bitácora (julio 2026+)"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Sincronizar con última OC</span>
            </button>

            <button
              onClick={exportarListaACorregir}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-300 shadow-2xs transition-all active:scale-95 cursor-pointer"
              title="Exportar lista de precios desactualizados a corregir en el SIP"
            >
              <Download className="w-3.5 h-3.5 text-rose-600" />
              <span>Lista de precios a corregir en el SIP</span>
            </button>

            <button
              onClick={exportarExcel}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 shadow-2xs transition-all active:scale-95 cursor-pointer"
              title="Exportar catálogo completo a Excel (.xlsx)"
            >
              <Download className="w-3.5 h-3.5 text-emerald-600" />
              <span>Exportar Excel</span>
            </button>

            <button
              onClick={() => fileInputBcvRef.current?.click()}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 shadow-2xs transition-all cursor-pointer"
              title="Importar tasas BCV desde Excel (columnas: fecha, tasa)"
            >
              <Upload className="w-3.5 h-3.5 text-indigo-600" />
              <span>Tasas BCV ({formatLocaleVE(Object.keys(tasasBcv).length)})</span>
            </button>

            <button
              onClick={() => setMostrarBitacora(true)}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 shadow-2xs transition-all cursor-pointer"
              title="Ver bitácora inmutable de sincronizaciones"
            >
              <BookOpen className="w-3.5 h-3.5 text-cyan-700" />
              <span>Bitácora ({formatLocaleVE(bitacora.length)})</span>
            </button>

            <button
              onClick={fetchData}
              disabled={loading}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 shadow-2xs transition-all active:scale-95 disabled:opacity-50 cursor-pointer"
              title="Recargar datos del SIP"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-cyan-600 ${loading ? 'animate-spin' : ''}`} />
              <span>{loading ? 'Cargando...' : 'Refrescar SIP'}</span>
            </button>

            {onVolver && (
              <button
                onClick={onVolver}
                className="px-3 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-100 border border-slate-300 transition-all cursor-pointer"
              >
                Volver
              </button>
            )}
          </div>
        </div>

        {!sesionSupabase.autenticado && (
          <div className="mt-3 px-4 py-2.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 text-xs flex items-center gap-2.5">
            <Lock className="w-4 h-4 text-amber-700 shrink-0" />
            <span>
              <strong>Modo solo lectura (acceso de respaldo):</strong>{' '}
              {sesionSupabase.mensaje ||
                'Para sincronizar precios en la bitácora o importar tasas BCV debes iniciar sesión con tu cuenta de Supabase.'}
            </span>
          </div>
        )}

        {bitacoraMissingTable && (
          <div className="mt-2 px-4 py-2 rounded-xl bg-blue-50 border border-blue-200 text-blue-900 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-blue-600 shrink-0" />
            <span>
              Migración pendiente: aplica <code className="font-mono font-bold">supabase/migrations/20261209_sigma_precios_sip_bitacora.sql</code> en Supabase para habilitar la bitácora inmutable y las tasas BCV.
            </span>
          </div>
        )}

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mt-3 pt-3 border-t border-slate-200">
          <div className="inline-flex p-1 bg-slate-100 rounded-xl border border-slate-200 shadow-2xs">
            <button
              onClick={() => { setTipoInsumo('materiales'); setCurrentPage(1); }}
              className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                tipoInsumo === 'materiales'
                  ? 'bg-white text-slate-900 shadow-xs border border-slate-200/80'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <span>Materiales de Almacén</span>
              <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono ${
                tipoInsumo === 'materiales' ? 'bg-blue-100 text-blue-800 font-bold' : 'bg-slate-200 text-slate-600'
              }`}>
                {formatLocaleVE(conteoMateriales)}
              </span>
            </button>

            <button
              onClick={() => { setTipoInsumo('servicios'); setCurrentPage(1); }}
              className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                tipoInsumo === 'servicios'
                  ? 'bg-white text-slate-900 shadow-xs border border-slate-200/80'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <span>Servicios de Obra &amp; Fletes (USE)</span>
              <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono ${
                tipoInsumo === 'servicios' ? 'bg-amber-100 text-amber-800 font-bold' : 'bg-slate-200 text-slate-600'
              }`}>
                {formatLocaleVE(conteoServicios)}
              </span>
            </button>

            <button
              onClick={() => { setTipoInsumo('todos'); setCurrentPage(1); }}
              className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                tipoInsumo === 'todos'
                  ? 'bg-white text-slate-900 shadow-xs border border-slate-200/80'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <span>Todos</span>
              <span className="px-1.5 py-0.2 rounded-full text-[10px] font-mono bg-slate-200 text-slate-600">
                {formatLocaleVE(catalogoArticulos.length)}
              </span>
            </button>
          </div>

          <div className="flex items-center gap-3 flex-wrap">
            <label className="flex items-center gap-2 bg-slate-50 border border-slate-300 rounded-xl px-3 py-1.5 text-xs">
              <span className="text-slate-600 font-semibold">Tolerancia Actualizado (D5):</span>
              <input
                type="number"
                min={0}
                max={100}
                step={0.5}
                value={toleranciaPct}
                onChange={(e) => {
                  const v = parseFloat(e.target.value);
                  setToleranciaPct(Number.isFinite(v) && v >= 0 ? v : 1);
                }}
                className="w-14 bg-white border border-slate-300 rounded-md px-1.5 py-0.5 text-center font-mono font-bold text-slate-900"
              />
              <span className="text-slate-500 font-mono">%</span>
            </label>
          </div>
        </div>

        {/* KPIs §9.1 */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 mt-3 pt-3 border-t border-slate-100">
          <div
            onClick={() => setFiltroEstado('todos')}
            className={`p-3.5 rounded-xl border transition-all cursor-pointer ${
              filtroEstado === 'todos'
                ? 'bg-blue-50/60 border-blue-500 shadow-xs ring-2 ring-blue-500/20'
                : 'bg-white border-slate-200 hover:border-slate-300 shadow-2xs'
            }`}
          >
            <div className="flex items-center justify-between text-slate-500 text-[11px] font-semibold uppercase">
              <span>Ítems Revisados</span>
              <Layers className="w-4 h-4 text-blue-600" />
            </div>
            <div className="text-2xl font-bold font-mono text-slate-900 mt-1">
              {formatLocaleVE(metricas.totalArticulos)}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              {formatLocaleVE(metricas.enBitacora)} con registro en bitácora
            </div>
          </div>

          <div
            onClick={() => setFiltroEstado('actualizado')}
            className={`p-3.5 rounded-xl border transition-all cursor-pointer ${
              filtroEstado === 'actualizado'
                ? 'bg-emerald-50/80 border-emerald-500 shadow-xs ring-2 ring-emerald-500/20'
                : 'bg-white border-slate-200 hover:border-emerald-300 shadow-2xs'
            }`}
          >
            <div className="flex items-center justify-between text-emerald-800 text-[11px] font-semibold uppercase">
              <span>% Actualizados</span>
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            </div>
            <div className="text-2xl font-bold font-mono text-emerald-700 mt-1">
              {formatLocaleVE(metricas.pctActualizados, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} %
            </div>
            <div className="text-[11px] text-emerald-700/80 mt-0.5">
              {formatLocaleVE(metricas.actualizados)} ítems ≤ {formatLocaleVE(toleranciaPct, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} %
            </div>
          </div>

          <div
            onClick={() => setFiltroEstado('desactualizado')}
            className={`p-3.5 rounded-xl border transition-all cursor-pointer ${
              filtroEstado === 'desactualizado'
                ? 'bg-amber-50/80 border-amber-500 shadow-xs ring-2 ring-amber-500/20'
                : 'bg-white border-slate-200 hover:border-amber-300 shadow-2xs'
            }`}
          >
            <div className="flex items-center justify-between text-amber-800 text-[11px] font-semibold uppercase">
              <span>N° Desactualizados</span>
              <AlertTriangle className="w-4 h-4 text-amber-600" />
            </div>
            <div className="text-2xl font-bold font-mono text-amber-700 mt-1">
              {formatLocaleVE(metricas.desactualizados)}
            </div>
            <div className="text-[11px] text-amber-700/80 mt-0.5">
              Difiere &gt; {formatLocaleVE(toleranciaPct, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} % de última OC
            </div>
          </div>

          <div
            onClick={() => setFiltroEstado('desactualizado')}
            className="p-3.5 rounded-xl border bg-white border-slate-200 hover:border-rose-300 shadow-2xs cursor-pointer"
          >
            <div className="flex items-center justify-between text-rose-800 text-[11px] font-semibold uppercase">
              <span>Impacto Total USD</span>
              <DollarSign className="w-4 h-4 text-rose-600" />
            </div>
            <div className="text-2xl font-bold font-mono text-rose-700 mt-1">
              ${formatLocaleVE(metricas.impactoTotalUSD, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
            <div className="text-[11px] text-rose-700/80 mt-0.5">
              Diferencia × cant. despachada
            </div>
          </div>

          <div
            onClick={() => setFiltroEstado(metricas.faltaTasa > 0 ? 'falta_tasa' : 'sin_oc')}
            className={`p-3.5 rounded-xl border transition-all cursor-pointer ${
              filtroEstado === 'sin_oc' || filtroEstado === 'falta_tasa'
                ? 'bg-slate-100 border-slate-500 shadow-xs ring-2 ring-slate-400/30'
                : 'bg-white border-slate-200 hover:border-slate-300 shadow-2xs'
            }`}
          >
            <div className="flex items-center justify-between text-slate-700 text-[11px] font-semibold uppercase">
              <span>Sin OC / Falta Tasa</span>
              <AlertCircle className="w-4 h-4 text-slate-500" />
            </div>
            <div className="text-2xl font-bold font-mono text-slate-800 mt-1">
              {formatLocaleVE(metricas.sinOc)}
              {metricas.faltaTasa > 0 && (
                <span className="text-sm text-rose-700 ml-1.5">
                  (+{formatLocaleVE(metricas.faltaTasa)} BCV)
                </span>
              )}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              Sin OC registrada o falta tasa BCV
            </div>
          </div>
        </div>
      </div>

      {/* BARRA DE BÚSQUEDA Y FILTROS */}
      <div className="px-6 py-3.5 bg-white border-b border-slate-200 flex flex-col gap-2.5">
        <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Buscar código, descripción, proveedor, OC, cuenta o motivo..."
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full bg-slate-50 border border-slate-300 rounded-xl pl-9 pr-8 py-2 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:bg-white focus:border-amber-600 focus:ring-1 focus:ring-amber-500 transition-all font-mono shadow-2xs"
            />
            {searchTerm && (
              <button
                onClick={() => setSearchTerm('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-800 text-xs font-bold cursor-pointer"
              >
                ×
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-300 rounded-xl px-2.5 py-1.5 text-xs">
              <Filter className="w-3.5 h-3.5 text-slate-500" />
              <select
                value={filtroEstado}
                onChange={(e) => {
                  setFiltroEstado(e.target.value as any);
                  setCurrentPage(1);
                }}
                className="bg-transparent text-slate-700 font-medium focus:outline-none cursor-pointer"
              >
                <option value="todos">Todos los estados</option>
                <option value="desactualizado">⚠ Desactualizado</option>
                <option value="actualizado">✔ Actualizado</option>
                <option value="sin_oc">✖ Sin OC registrada</option>
                <option value="falta_tasa">Falta tasa BCV</option>
                <option value="bitacora">En bitácora SIGMA</option>
              </select>
            </div>

            <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-300 rounded-xl px-2.5 py-1.5 text-xs">
              <select
                value={filtroCategoria}
                onChange={(e) => {
                  setFiltroCategoria(e.target.value);
                  setCurrentPage(1);
                }}
                className="bg-transparent text-slate-700 font-medium focus:outline-none cursor-pointer max-w-[170px] truncate"
              >
                <option value="TODAS">Todas las voces / familias</option>
                {categoriasDisponibles.map(c => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-300 rounded-xl px-2.5 py-1.5 text-xs">
              <select
                value={filtroProveedor}
                onChange={(e) => {
                  setFiltroProveedor(e.target.value);
                  setCurrentPage(1);
                }}
                className="bg-transparent text-slate-700 font-medium focus:outline-none cursor-pointer max-w-[180px] truncate"
              >
                <option value="TODOS">Todos los proveedores</option>
                {proveedoresDisponibles.map(p => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-300 rounded-xl px-2.5 py-1 text-xs">
              <Calendar className="w-3.5 h-3.5 text-slate-500" />
              <input
                type="date"
                value={fechaOcDesde}
                onChange={(e) => { setFechaOcDesde(e.target.value); setCurrentPage(1); }}
                className="bg-transparent text-slate-700 text-[11px] font-mono focus:outline-none"
                title="Fecha OC desde"
              />
              <span className="text-slate-400">→</span>
              <input
                type="date"
                value={fechaOcHasta}
                onChange={(e) => { setFechaOcHasta(e.target.value); setCurrentPage(1); }}
                className="bg-transparent text-slate-700 text-[11px] font-mono focus:outline-none"
                title="Fecha OC hasta"
              />
            </div>

            <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-300 rounded-xl px-2.5 py-1.5 text-xs">
              <ArrowUpDown className="w-3.5 h-3.5 text-slate-500" />
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as any)}
                className="bg-transparent text-slate-700 font-medium focus:outline-none cursor-pointer"
              >
                <option value="impacto">Impacto USD (mayor a menor)</option>
                <option value="desfase">% Diferencia</option>
                <option value="reciente">Fecha Última OC</option>
                <option value="consumo">Monto Consumido</option>
                <option value="precio">Precio SIP Vigente</option>
                <option value="codigo">Código (A - Z)</option>
              </select>
              <button
                onClick={() => setSortOrder(prev => prev === 'asc' ? 'desc' : 'asc')}
                className="ml-1 text-slate-500 hover:text-slate-900 font-mono font-bold cursor-pointer"
                title="Cambiar orden ascendente/descendente"
              >
                {sortOrder === 'asc' ? '↑' : '↓'}
              </button>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between text-xs text-slate-500 font-mono">
          <span>
            Mostrando <span className="text-slate-900 font-bold">{formatLocaleVE(articulosFiltrados.length)}</span> de {formatLocaleVE(articulosActivosPorTipo.length)} ítems
          </span>
          {(searchTerm || filtroEstado !== 'todos' || filtroCategoria !== 'TODAS' || filtroProveedor !== 'TODOS' || fechaOcDesde || fechaOcHasta) && (
            <button
              onClick={() => {
                setSearchTerm('');
                setFiltroEstado('todos');
                setFiltroCategoria('TODAS');
                setFiltroProveedor('TODOS');
                setFechaOcDesde('');
                setFechaOcHasta('');
                setCurrentPage(1);
              }}
              className="text-blue-700 hover:underline font-sans font-semibold cursor-pointer"
            >
              Limpiar filtros
            </button>
          )}
        </div>
      </div>

      {/* TABLA PRINCIPAL */}
      <div className="flex-1 overflow-x-auto px-6 py-4">
        <div className="bg-white border border-slate-200 rounded-2xl overflow-x-auto shadow-xs">
          <table className="w-full min-w-[1380px] text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-100/90 text-slate-700 border-b border-slate-200 font-bold uppercase text-[11px] tracking-wider select-none">
                <th className="py-3 px-2.5 w-10 text-center">#</th>
                <th
                  onClick={() => handleSort('codigo')}
                  className="py-3 px-3 w-28 cursor-pointer hover:bg-slate-200/80"
                >
                  Código {sortBy === 'codigo' && (sortOrder === 'asc' ? '↑' : '↓')}
                </th>
                <th className="py-3 px-3">Descripción / Unidad / Voz</th>
                <th
                  onClick={() => handleSort('precio')}
                  className="py-3 px-3 text-right w-36 cursor-pointer hover:bg-slate-200/80"
                >
                  Precio SIP Vigente {sortBy === 'precio' && (sortOrder === 'asc' ? '↑' : '↓')}
                </th>
                <th
                  onClick={() => handleSort('reciente')}
                  className="py-3 px-3 w-52 cursor-pointer hover:bg-slate-200/80"
                >
                  Última OC (N°, Fecha, Proveedor) {sortBy === 'reciente' && (sortOrder === 'asc' ? '↑' : '↓')}
                </th>
                <th className="py-3 px-3 text-right w-32">Precio Última OC (USD)</th>
                <th className="py-3 px-3 text-right w-28">Dif. USD</th>
                <th
                  onClick={() => handleSort('desfase')}
                  className="py-3 px-3 text-center w-24 cursor-pointer hover:bg-slate-200/80"
                >
                  Dif. % {sortBy === 'desfase' && (sortOrder === 'asc' ? '↑' : '↓')}
                </th>
                <th className="py-3 px-3 text-center w-36">Estado</th>
                <th className="py-3 px-3 text-right w-28">Cant. Despachada</th>
                <th
                  onClick={() => handleSort('impacto')}
                  className="py-3 px-3 text-right w-32 cursor-pointer hover:bg-slate-200/80"
                >
                  Impacto USD {sortBy === 'impacto' && (sortOrder === 'asc' ? '↑' : '↓')}
                </th>
                <th className="py-3 px-3 text-center w-48">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-800">
              {loading ? (
                <tr>
                  <td colSpan={12} className="py-16 text-center text-slate-500 font-mono">
                    <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-cyan-600" />
                    Cargando y auditando catálogo contra última OC...
                  </td>
                </tr>
              ) : articulosPaginados.length === 0 ? (
                <tr>
                  <td colSpan={12} className="py-16 text-center text-slate-500">
                    No se encontraron artículos con los filtros aplicados.
                  </td>
                </tr>
              ) : (
                articulosPaginados.map((item, idx) => {
                  const globalIdx = (currentPage - 1) * itemsPerPage + idx + 1;
                  const isEditing = editandoCodigo === item.codigo;

                  return (
                    <tr
                      key={item.codigo}
                      className={`hover:bg-slate-50 transition-colors ${
                        item.estado === 'falta_tasa'
                          ? 'bg-rose-50/40'
                          : item.estado === 'desactualizado'
                            ? 'bg-amber-50/40'
                            : item.tieneBitacora
                              ? 'bg-cyan-50/25'
                              : ''
                      }`}
                    >
                      <td className="py-2.5 px-2.5 text-center text-slate-400 font-mono text-[11px]">
                        {globalIdx}
                      </td>

                      <td className="py-2.5 px-3 font-mono font-bold whitespace-nowrap">
                        <button
                          onClick={() => setArticuloSeleccionado(item)}
                          className="flex items-center gap-1.5 text-blue-600 hover:text-blue-800 hover:underline group cursor-pointer"
                          title="Ver historial de órdenes de compra"
                        >
                          <span>{item.codigo}</span>
                          <History className="w-3.5 h-3.5 opacity-0 group-hover:opacity-100 transition-opacity text-slate-400" />
                        </button>
                      </td>

                      <td className="py-2.5 px-3 max-w-sm">
                        <div className="font-semibold text-slate-900 truncate" title={item.descripcion}>
                          {item.descripcion || 'Sin descripción'}
                        </div>
                        <div className="flex items-center gap-2 mt-0.5 text-[10px] text-slate-500">
                          <span className="px-1.5 py-0.2 rounded bg-slate-100 text-slate-700 font-mono font-bold border border-slate-200">
                            {item.unidad}
                          </span>
                          <span className="truncate max-w-[200px]" title={item.categoria}>
                            {item.categoria}
                          </span>
                          {item.esServicio && (
                            <span className="px-1.5 py-0.2 rounded bg-amber-100 text-amber-800 font-bold border border-amber-300 text-[9px] uppercase">
                              Servicio
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="py-2.5 px-3 text-right font-mono whitespace-nowrap">
                        {isEditing ? (
                          <div className="flex items-center justify-end gap-1">
                            <span className="text-slate-500 font-bold">$</span>
                            <input
                              type="number"
                              step="0.01"
                              autoFocus
                              value={valorEdicion}
                              onChange={(e) => setValorEdicion(e.target.value)}
                              className="w-20 bg-white border border-amber-500 rounded px-1.5 py-0.5 text-xs font-mono font-bold text-right"
                            />
                            <button
                              disabled={guardandoAjuste}
                              onClick={() => {
                                const p = parseFloat(valorEdicion);
                                if (!isNaN(p) && p >= 0) {
                                  void guardarPrecioManual(item.codigo, p, motivoEdicion || 'Ajuste manual en auditoría');
                                }
                              }}
                              className="p-1 rounded bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer"
                              title="Registrar en bitácora"
                            >
                              <Check className="w-3 h-3" />
                            </button>
                            <button
                              onClick={() => { setEditandoCodigo(null); setValorEdicion(''); }}
                              className="p-1 rounded bg-slate-200 hover:bg-slate-300 text-slate-700 cursor-pointer"
                              title="Cancelar"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center justify-end gap-1.5">
                            <div>
                              <div className="font-bold text-slate-900">
                                ${formatLocaleVE(item.precioSipVigente, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                              </div>
                              {item.tieneBitacora && (
                                <div className="text-[9px] text-cyan-800 font-sans font-bold">
                                  Bitácora ({item.bitacoraVigente?.aplica_desde})
                                </div>
                              )}
                            </div>
                            <button
                              onClick={() => {
                                setEditandoCodigo(item.codigo);
                                setValorEdicion(item.precioSipVigente.toString());
                                setMotivoEdicion(item.motivoAjuste || '');
                              }}
                              className="p-1 rounded text-slate-400 hover:text-slate-800 hover:bg-slate-100 cursor-pointer"
                              title="Registrar ajuste manual en bitácora"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </td>

                      <td className="py-2.5 px-3 whitespace-nowrap">
                        {item.ordenUltimaCompra !== '-' || item.faltaTasaBcv ? (
                          <div>
                            <div className="text-xs font-mono font-bold text-blue-700">
                              {item.ordenUltimaCompra !== '-' ? item.ordenUltimaCompra : 'OC en Bs'}
                              <span className="text-[10px] text-slate-500 font-normal ml-1.5">
                                ({item.fechaUltimaCompra !== '-' ? item.fechaUltimaCompra : item.fechaFaltaTasaBcv || '-'})
                              </span>
                            </div>
                            <div className="text-[10px] text-slate-600 truncate max-w-[210px]" title={item.proveedorUltimaCompra}>
                              {item.proveedorUltimaCompra}
                            </div>
                          </div>
                        ) : (
                          <span className="text-slate-400 italic text-[11px]">Sin OC registrada</span>
                        )}
                      </td>

                      <td className="py-2.5 px-3 text-right font-mono whitespace-nowrap">
                        {item.faltaTasaBcv ? (
                          <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-800 border border-rose-300 text-[10px] font-sans font-bold">
                            Falta tasa BCV
                          </span>
                        ) : item.precioUltimaCompra > 0 ? (
                          <div>
                            <span className="font-bold text-emerald-700">
                              ${formatLocaleVE(item.precioUltimaCompra, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </span>
                            {item.convertidaConTasaBcv && (
                              <div className="text-[9px] text-indigo-700 font-sans">
                                BCV: {formatLocaleVE(item.convertidaConTasaBcv, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                              </div>
                            )}
                          </div>
                        ) : (
                          <span className="text-slate-400">-</span>
                        )}
                      </td>

                      <td className="py-2.5 px-3 text-right font-mono whitespace-nowrap">
                        {item.faltaTasaBcv || item.precioUltimaCompra === 0 ? (
                          <span className="text-slate-400">-</span>
                        ) : (
                          <span className={`font-semibold ${
                            item.diferenciaUSD > 0
                              ? 'text-rose-700'
                              : item.diferenciaUSD < 0
                                ? 'text-amber-700'
                                : 'text-slate-600'
                          }`}>
                            {item.diferenciaUSD > 0 ? '+' : ''}${formatLocaleVE(item.diferenciaUSD, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                          </span>
                        )}
                      </td>

                      <td className="py-2.5 px-3 text-center font-mono whitespace-nowrap">
                        {item.faltaTasaBcv || item.precioUltimaCompra === 0 ? (
                          <span className="text-slate-400">-</span>
                        ) : (
                          <span className="font-bold text-slate-700">
                            {item.variacionPorcentaje > 0 ? '+' : ''}{formatLocaleVE(item.variacionPorcentaje, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} %
                          </span>
                        )}
                      </td>

                      <td className="py-2.5 px-3 text-center whitespace-nowrap">
                        {item.estado === 'actualizado' && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
                            ✔ Actualizado
                          </span>
                        )}
                        {item.estado === 'desactualizado' && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold bg-amber-100 text-amber-900 border border-amber-300">
                            ⚠ Desactualizado
                          </span>
                        )}
                        {item.estado === 'sin_oc' && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold bg-slate-100 text-slate-700 border border-slate-300">
                            ✖ Sin OC registrada
                          </span>
                        )}
                        {item.estado === 'falta_tasa' && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold bg-rose-100 text-rose-800 border border-rose-300">
                            Falta tasa BCV
                          </span>
                        )}
                      </td>

                      <td className="py-2.5 px-3 text-right font-mono whitespace-nowrap">
                        <div className="font-semibold text-slate-900">
                          {formatLocaleVE(item.cantidadConsumida, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </div>
                        <div className="text-[10px] text-slate-400">{item.unidad}</div>
                      </td>

                      <td className="py-2.5 px-3 text-right font-mono whitespace-nowrap">
                        {item.faltaTasaBcv || item.precioUltimaCompra === 0 ? (
                          <span className="text-slate-400">-</span>
                        ) : (
                          <span className={`font-bold ${
                            item.estado === 'desactualizado' && item.impactoUSD > 0
                              ? 'text-rose-700'
                              : 'text-slate-700'
                          }`}>
                            ${formatLocaleVE(item.impactoUSD, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                          </span>
                        )}
                      </td>

                      <td className="py-2.5 px-3 text-center whitespace-nowrap">
                        <div className="flex items-center justify-center gap-1.5">
                          {item.precioUltimaCompra > 0 && !item.faltaTasaBcv && item.precioSipVigente !== item.precioUltimaCompra && (
                            <button
                              onClick={() => abrirConfirmacionSync([item])}
                              className="px-2 py-1 rounded-lg text-[11px] font-bold bg-amber-500 hover:bg-amber-600 text-white transition-all shadow-2xs flex items-center gap-1 cursor-pointer"
                              title="Sincronizar este ítem con su última OC (registra en bitácora)"
                            >
                              <Sparkles className="w-3 h-3" />
                              <span>Sincronizar</span>
                            </button>
                          )}

                          {item.tieneBitacora && item.bitacoraVigente?.tipo_evento !== 'reversion' && (
                            <button
                              onClick={() => void revertirPrecioBitacora(item)}
                              className="px-2 py-1 rounded-lg text-[11px] font-semibold bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-300 flex items-center gap-1 cursor-pointer"
                              title="Registrar reversión en bitácora (nueva fila inmutable)"
                            >
                              <RotateCcw className="w-3 h-3" />
                              <span>Revertir</span>
                            </button>
                          )}

                          <button
                            onClick={() => setArticuloSeleccionado(item)}
                            className="px-2 py-1 rounded-lg text-slate-600 hover:text-blue-700 hover:bg-blue-50 border border-slate-200 hover:border-blue-300 cursor-pointer flex items-center gap-1 text-[11px] font-medium"
                            title="Ver historial de órdenes de compra"
                          >
                            <Eye className="w-3.5 h-3.5 text-blue-600" />
                            <span>OCs</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {totalPages > 1 && (
          <div className="flex items-center justify-between gap-4 mt-4 text-xs text-slate-600 px-2 select-none">
            <div>
              Página <span className="text-slate-900 font-bold">{currentPage}</span> de <span className="text-slate-900 font-bold">{totalPages}</span>
            </div>
            <div className="flex items-center gap-1">
              <button
                onClick={() => setCurrentPage(1)}
                disabled={currentPage === 1}
                className="p-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
              >
                <ChevronsLeft className="w-4 h-4" />
              </button>
              <button
                onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                disabled={currentPage === 1}
                className="p-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="px-3 font-mono font-bold text-slate-900">{currentPage}</span>
              <button
                onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
                disabled={currentPage === totalPages}
                className="p-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
              <button
                onClick={() => setCurrentPage(totalPages)}
                disabled={currentPage === totalPages}
                className="p-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
              >
                <ChevronsRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* MODAL CONFIRMACIÓN SINCRONIZACIÓN */}
      {confirmSyncModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden">
            <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-amber-400" />
                <h2 className="text-sm font-bold">Confirmar sincronización con última OC</h2>
              </div>
              <button
                onClick={() => setConfirmSyncModal(null)}
                className="p-1 rounded-lg text-slate-300 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-4 text-xs text-slate-700">
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-950 leading-relaxed">
                <strong>Regla P2 / D19:</strong> Esta acción registra el precio nuevo en la bitácora inmutable{' '}
                <code className="font-mono font-bold">sigma_precios_sip_bitacora</code> de SIGMA.{' '}
                <strong>No modifica el SIP ni recalcula meses cerrados (2024 a junio 2026).</strong>
              </div>

              <div>
                <div className="font-bold text-slate-800 mb-1">
                  Ítems a sincronizar: {formatLocaleVE(confirmSyncModal.items.length)}
                </div>
                {confirmSyncModal.items.length === 1 && (
                  <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 font-mono">
                    {confirmSyncModal.items[0].codigo}: ${formatLocaleVE(confirmSyncModal.items[0].precioSipVigente, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} →{' '}
                    <span className="text-emerald-700 font-bold">
                      ${formatLocaleVE(confirmSyncModal.items[0].precioUltimaCompra, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </span>{' '}
                    ({confirmSyncModal.items[0].ordenUltimaCompra})
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block">
                  <span className="font-bold text-slate-700 block mb-1">Aplica desde (mín. 2026-07-01):</span>
                  <input
                    type="date"
                    min={FECHA_MINIMA_VIGENCIA_PRECIO}
                    value={confirmSyncModal.aplicaDesde}
                    onChange={(e) =>
                      setConfirmSyncModal({
                        ...confirmSyncModal,
                        aplicaDesde: e.target.value >= FECHA_MINIMA_VIGENCIA_PRECIO ? e.target.value : FECHA_MINIMA_VIGENCIA_PRECIO,
                      })
                    }
                    className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 font-mono text-xs"
                  />
                </label>

                <label className="block">
                  <span className="font-bold text-slate-700 block mb-1">Usuario:</span>
                  <input
                    type="text"
                    readOnly
                    value={nombreUsuarioActivo}
                    className="w-full border border-slate-200 bg-slate-100 rounded-lg px-2.5 py-1.5 text-xs text-slate-600"
                  />
                </label>
              </div>

              <label className="block">
                <span className="font-bold text-slate-700 block mb-1">Motivo / observación:</span>
                <input
                  type="text"
                  value={confirmSyncModal.motivo}
                  onChange={(e) => setConfirmSyncModal({ ...confirmSyncModal, motivo: e.target.value })}
                  className="w-full border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs"
                />
              </label>
            </div>

            <div className="px-6 py-3 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
              <button
                onClick={() => setConfirmSyncModal(null)}
                className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-white border border-slate-300 text-slate-700 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                disabled={sincronizando}
                onClick={() => void confirmarSincronizacionBitacora()}
                className="px-4 py-1.5 rounded-lg text-xs font-bold bg-amber-600 hover:bg-amber-700 text-white cursor-pointer disabled:opacity-50"
              >
                {sincronizando ? 'Registrando...' : 'Confirmar y registrar en bitácora'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL BITÁCORA INMUTABLE */}
      {mostrarBitacora && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-5xl max-h-[85vh] flex flex-col shadow-2xl overflow-hidden">
            <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <BookOpen className="w-5 h-5 text-cyan-300" />
                <div>
                  <h2 className="text-sm font-bold">Bitácora inmutable de Precios SIP (sigma_precios_sip_bitacora)</h2>
                  <p className="text-[11px] text-slate-300">
                    Solo lectura e inserción · Aplica desde julio 2026+ · No modifica meses cerrados
                  </p>
                </div>
              </div>
              <button
                onClick={() => setMostrarBitacora(false)}
                className="p-1.5 rounded-lg text-slate-300 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 bg-slate-50">
              {bitacora.length === 0 ? (
                <div className="py-12 text-center text-xs text-slate-500 bg-white rounded-xl border border-slate-200">
                  Aún no hay registros en la bitácora de precios SIP.
                </div>
              ) : (
                <div className="border border-slate-200 rounded-xl overflow-hidden bg-white">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="bg-slate-100 text-slate-700 text-[11px] font-bold uppercase border-b border-slate-200">
                        <th className="py-2.5 px-3">Fecha registro</th>
                        <th className="py-2.5 px-3">Código</th>
                        <th className="py-2.5 px-3">Evento</th>
                        <th className="py-2.5 px-3 text-right">Precio anterior</th>
                        <th className="py-2.5 px-3 text-right">Precio nuevo</th>
                        <th className="py-2.5 px-3">OC</th>
                        <th className="py-2.5 px-3">Aplica desde</th>
                        <th className="py-2.5 px-3">Usuario</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-mono">
                      {bitacora.map((row) => (
                        <tr key={row.id} className="hover:bg-slate-50">
                          <td className="py-2 px-3 text-slate-600">{row.created_at.slice(0, 16).replace('T', ' ')}</td>
                          <td className="py-2 px-3 font-bold text-blue-700">{row.codigo}</td>
                          <td className="py-2 px-3 font-sans">
                            <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              row.tipo_evento === 'reversion'
                                ? 'bg-rose-100 text-rose-800'
                                : row.tipo_evento === 'ajuste_manual'
                                  ? 'bg-cyan-100 text-cyan-800'
                                  : 'bg-amber-100 text-amber-800'
                            }`}>
                              {row.tipo_evento}
                            </span>
                          </td>
                          <td className="py-2 px-3 text-right text-slate-600">${formatLocaleVE(row.precio_anterior, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                          <td className="py-2 px-3 text-right font-bold text-emerald-700">${formatLocaleVE(row.precio_nuevo, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                          <td className="py-2 px-3 text-slate-700">{row.orden_compra || '-'}</td>
                          <td className="py-2 px-3 text-slate-700">{row.aplica_desde}</td>
                          <td className="py-2 px-3 font-sans text-slate-700">{row.usuario}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL HISTORIAL DE ÓRDENES DE COMPRA */}
      {articuloSeleccionado && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-4xl max-h-[85vh] flex flex-col shadow-2xl overflow-hidden">
            <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-lg bg-white/10 text-cyan-300">
                  <ShoppingBag className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-base text-cyan-300">{articuloSeleccionado.codigo}</span>
                    <span className="text-xs text-slate-300">· {articuloSeleccionado.unidad}</span>
                  </div>
                  <div className="text-xs text-slate-200 font-medium truncate max-w-lg">
                    {articuloSeleccionado.descripcion}
                  </div>
                </div>
              </div>

              <button
                onClick={() => setArticuloSeleccionado(null)}
                className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="px-6 py-3 bg-slate-50 border-b border-slate-200 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div>
                <span className="text-slate-500 block text-[10px] uppercase font-bold">Precio SIP Vigente:</span>
                <span className="font-mono font-bold text-slate-900 text-sm">
                  ${formatLocaleVE(articuloSeleccionado.precioSipVigente, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </span>
              </div>
              <div>
                <span className="text-slate-500 block text-[10px] uppercase font-bold">Última OC (USD):</span>
                <span className="font-mono font-bold text-emerald-700 text-sm">
                  {articuloSeleccionado.faltaTasaBcv
                    ? 'Falta tasa BCV'
                    : `$${formatLocaleVE(articuloSeleccionado.precioUltimaCompra, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
                </span>
              </div>
              <div>
                <span className="text-slate-500 block text-[10px] uppercase font-bold">Diferencia / Impacto:</span>
                <span className="font-mono font-bold text-rose-700 text-sm">
                  ${formatLocaleVE(articuloSeleccionado.impactoUSD, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </span>
              </div>
              <div>
                <span className="text-slate-500 block text-[10px] uppercase font-bold">Proyecto / Imputación:</span>
                <span className="font-mono font-bold text-amber-800 text-sm">
                  {articuloSeleccionado.cuentaAuxiliarUltima || 'S/N'}
                </span>
              </div>
            </div>

            {articuloSeleccionado.motivoUltima && (
              <div className="px-6 py-2.5 bg-amber-50/70 border-b border-amber-200 text-xs text-amber-950 flex items-start gap-2.5">
                <FileText className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <div className="flex-1">
                  <div className="font-bold text-[11px] text-amber-900 uppercase tracking-wider">
                    Motivo / Requerimiento en SIP ({articuloSeleccionado.ordenUltimaCompra}):
                  </div>
                  <div className="text-slate-800 text-xs mt-0.5">{articuloSeleccionado.motivoUltima}</div>
                </div>
              </div>
            )}

            <div className="flex-1 overflow-y-auto p-6 bg-slate-50">
              <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-3 flex items-center justify-between">
                <span>Historial de Órdenes de Compra ({formatLocaleVE(articuloSeleccionado.comprasHistorial.length)})</span>
                {articuloSeleccionado.precioUltimaCompra > 0 && !articuloSeleccionado.faltaTasaBcv && (
                  <button
                    onClick={() => {
                      const target = articuloSeleccionado;
                      setArticuloSeleccionado(null);
                      abrirConfirmacionSync([target]);
                    }}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs cursor-pointer shadow-xs"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Sincronizar con última OC (${formatLocaleVE(articuloSeleccionado.precioUltimaCompra, { minimumFractionDigits: 2, maximumFractionDigits: 2 })})</span>
                  </button>
                )}
              </h3>

              {articuloSeleccionado.comprasHistorial.length === 0 ? (
                <div className="py-12 text-center text-slate-500 text-xs italic bg-white rounded-xl border border-slate-200">
                  No se encontraron órdenes de compra registradas en el SIP para este código.
                </div>
              ) : (
                <div className="border border-slate-200 rounded-xl overflow-hidden bg-white shadow-2xs">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="bg-slate-100 text-slate-700 text-[11px] font-bold uppercase border-b border-slate-200">
                        <th className="py-2.5 px-3">Fecha</th>
                        <th className="py-2.5 px-3">Nro. OC</th>
                        <th className="py-2.5 px-3">Proveedor</th>
                        <th className="py-2.5 px-3 text-right">Cantidad</th>
                        <th className="py-2.5 px-3 text-right">Precio Unit. ($)</th>
                        <th className="py-2.5 px-3 text-right">Total USD</th>
                        <th className="py-2.5 px-4">Motivo / Imputación</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-mono text-slate-800">
                      {articuloSeleccionado.comprasHistorial.map((c, i) => {
                        const { precio: pu, esGlobal, faltaTasaBcv } = getPrecioCompraUnitario(c, tasasBcv);
                        return (
                          <tr key={i} className="hover:bg-slate-50">
                            <td className="py-2 px-3 text-slate-600">{c.fechaOC || c.fechaSolicitud || '-'}</td>
                            <td className="py-2 px-3 whitespace-nowrap">
                              {c.ordenCompra ? (
                                <span className="font-bold text-blue-700">{c.ordenCompra}</span>
                              ) : (
                                <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-300">
                                  {c.solicitudCompra || 'SC'} (Sin OC)
                                </span>
                              )}
                            </td>
                            <td className="py-2 px-3 text-slate-800 font-sans truncate max-w-xs" title={c.proveedor}>
                              {c.proveedor || '-'}
                            </td>
                            <td className="py-2 px-3 text-right text-slate-700">
                              {formatLocaleVE((c.cantidadOC || c.cantidadRecepcionada || 1), { minimumFractionDigits: 2, maximumFractionDigits: 2 })} {c.unidad || articuloSeleccionado.unidad}
                            </td>
                            <td className="py-2 px-3 text-right font-bold text-emerald-700">
                              {faltaTasaBcv ? (
                                <span className="text-rose-700 font-sans text-[10px]">Falta tasa BCV</span>
                              ) : (
                                <>
                                  ${formatLocaleVE(pu, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                  {esGlobal && (
                                    <span className="block text-[9px] text-blue-600 font-sans font-normal">
                                      (Contrato SIP)
                                    </span>
                                  )}
                                </>
                              )}
                            </td>
                            <td className="py-2 px-3 text-right text-slate-900 font-semibold">
                              ${formatLocaleVE((c.totalUSD || 0), { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                            </td>
                            <td className="py-2.5 px-4 text-xs font-sans max-w-sm">
                              {c.cuentaAuxiliar && (
                                <span className="inline-block bg-amber-100 text-amber-900 border border-amber-300 font-mono font-bold text-[10px] px-1.5 py-0.5 rounded mr-1.5 mb-1">
                                  {c.cuentaAuxiliar}
                                </span>
                              )}
                              <span className="text-slate-700">{c.motivo || '-'}</span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="px-6 py-3 bg-white border-t border-slate-200 flex justify-end">
              <button
                onClick={() => setArticuloSeleccionado(null)}
                className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300 cursor-pointer"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
