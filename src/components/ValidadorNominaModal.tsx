import React, { useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  FileSpreadsheet,
  FolderOpen,
  Upload,
  X,
} from 'lucide-react';
import { formatNumeroVE, formatUSDVE } from '../utils/formato';

interface ValidadorNominaModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const DRIVE_MOD_ROOT_URL = 'https://drive.google.com/drive/folders/1CCrPLAcikcdvS-0mwbSJyJQBBdP0HH8l';

const ZONAS_DRIVE = [
  { id: 'general', label: 'Carpeta general MOD (Drive)', cuenta: 'Todas', url: DRIVE_MOD_ROOT_URL },
  { id: 'pellas', label: 'Pellas (TTE-C-0706)', cuenta: 'TTE-C-0706', url: DRIVE_MOD_ROOT_URL },
  { id: 'briquetas', label: 'Briquetas (TTE-C-0668)', cuenta: 'TTE-C-0668', url: DRIVE_MOD_ROOT_URL },
  { id: 'pmh', label: 'PMH (TTE-C-0671)', cuenta: 'TTE-C-0671', url: DRIVE_MOD_ROOT_URL },
  { id: 'boca_grande', label: 'Boca Grande (TTE-C-0680)', cuenta: 'TTE-C-0680', url: DRIVE_MOD_ROOT_URL },
];

interface ResultadoValidacion {
  nombreArchivo: string;
  esValido: boolean;
  hojasAnalizadas: number;
  totalFilas: number;
  totalMontoUsd: number;
  columnasFaltantes: string[];
  filasSinCuenta: { hoja: string; fila: number }[];
  filasSinFechaHasta: { hoja: string; fila: number }[];
  zonaDetectada: string;
  erroresGenerales: string[];
}

function normalizarHeader(raw: unknown): string {
  return String(raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

const COLUMNAS_REQUERIDAS: { key: string; label: string; aliases: string[] }[] = [
  { key: 'semana', label: 'Semana', aliases: ['semana', 'sem', 'nro semana', 'no semana', 'semana pago'] },
  { key: 'fecha_hasta', label: 'Fecha Hasta (fecha de pago, D26)', aliases: ['fecha hasta', 'fecha_hasta', 'hasta', 'fecha fin', 'fecha'] },
  { key: 'cedula', label: 'Cédula', aliases: ['cedula', 'ci', 'c i', 'documento', 'nro cedula'] },
  { key: 'nombre', label: 'Nombre', aliases: ['nombre', 'nombres', 'apellidos y nombres', 'trabajador', 'empleado', 'nombre completo'] },
  { key: 'cargo', label: 'Cargo', aliases: ['cargo', 'puesto', 'ocupacion', 'especialidad'] },
  { key: 'cuenta_aux', label: 'Cuenta Auxiliar', aliases: ['cuenta auxiliar', 'cuenta aux', 'cta auxiliar', 'cta aux', 'cuenta', 'codigo cuenta', 'proyecto'] },
  { key: 'monto_usd', label: 'Monto USD', aliases: ['monto usd', 'total usd', 'monto', 'total a pagar', 'neto a pagar', 'pago usd', 'total pagado', 'usd'] },
];

function detectarIndiceColumna(headersNorm: string[], aliases: string[]): number {
  for (const alias of aliases) {
    const exact = headersNorm.findIndex((h) => h === alias);
    if (exact !== -1) return exact;
  }
  for (const alias of aliases) {
    const partial = headersNorm.findIndex((h) => h.includes(alias));
    if (partial !== -1) return partial;
  }
  return -1;
}

function detectarZonaPorContenido(nombreArchivo: string, cuentas: Set<string>): string {
  const lower = nombreArchivo.toLowerCase();
  if (cuentas.has('TTE-C-0706') || lower.includes('pellas')) return 'pellas';
  if (cuentas.has('TTE-C-0668') || lower.includes('briquetas')) return 'briquetas';
  if (cuentas.has('TTE-C-0671') || lower.includes('pmh')) return 'pmh';
  if (cuentas.has('TTE-C-0680') || lower.includes('boca grande') || lower.includes('boca_grande')) return 'boca_grande';
  return 'general';
}

export const ValidadorNominaModal: React.FC<ValidadorNominaModalProps> = ({ isOpen, onClose }) => {
  const [zonaSeleccionada, setZonaSeleccionada] = useState('general');
  const [validando, setValidando] = useState(false);
  const [resultado, setResultado] = useState<ResultadoValidacion | null>(null);

  const zonaInfo = useMemo(
    () => ZONAS_DRIVE.find((z) => z.id === zonaSeleccionada) || ZONAS_DRIVE[0],
    [zonaSeleccionada]
  );

  if (!isOpen) return null;

  const handleArchivo = async (file: File | undefined) => {
    if (!file) return;
    setValidando(true);
    setResultado(null);

    try {
      const buffer = await file.arrayBuffer();
      const workbook = XLSX.read(buffer, { type: 'array' });

      if (!workbook.SheetNames.length) {
        setResultado({
          nombreArchivo: file.name,
          esValido: false,
          hojasAnalizadas: 0,
          totalFilas: 0,
          totalMontoUsd: 0,
          columnasFaltantes: COLUMNAS_REQUERIDAS.map((c) => c.label),
          filasSinCuenta: [],
          filasSinFechaHasta: [],
          zonaDetectada: 'general',
          erroresGenerales: ['El archivo Excel no contiene hojas.'],
        });
        return;
      }

      let totalFilas = 0;
      let totalMontoUsd = 0;
      let hojasAnalizadas = 0;
      const faltantesGlobal = new Set<string>();
      const filasSinCuenta: { hoja: string; fila: number }[] = [];
      const filasSinFechaHasta: { hoja: string; fila: number }[] = [];
      const cuentasEncontradas = new Set<string>();
      const erroresGenerales: string[] = [];

      for (const sheetName of workbook.SheetNames) {
        const sheet = workbook.Sheets[sheetName];
        const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: '' });
        if (!matrix || matrix.length === 0) continue;

        // Buscar la fila de encabezados dentro de las primeras 15 filas
        let headerRowIdx = -1;
        let bestMatches = 0;
        for (let r = 0; r < Math.min(matrix.length, 15); r++) {
          const rowNorm = (matrix[r] || []).map(normalizarHeader);
          const matches = COLUMNAS_REQUERIDAS.filter(
            (col) => detectarIndiceColumna(rowNorm, col.aliases) !== -1
          ).length;
          if (matches > bestMatches) {
            bestMatches = matches;
            headerRowIdx = r;
          }
        }

        if (headerRowIdx === -1 || bestMatches < 3) {
          continue;
        }

        hojasAnalizadas += 1;
        const headersNorm = (matrix[headerRowIdx] || []).map(normalizarHeader);
        const indices: Record<string, number> = {};
        for (const col of COLUMNAS_REQUERIDAS) {
          const idx = detectarIndiceColumna(headersNorm, col.aliases);
          indices[col.key] = idx;
          if (idx === -1) {
            faltantesGlobal.add(col.label);
          }
        }

        for (let r = headerRowIdx + 1; r < matrix.length; r++) {
          const row = matrix[r] || [];
          const hasAnyValue = row.some((cell) => String(cell ?? '').trim() !== '');
          if (!hasAnyValue) continue;

          // Ignorar filas de totales
          const firstText = normalizarHeader(row[0]);
          if (firstText === 'total' || firstText.startsWith('total ')) continue;

          const nombreVal = indices.nombre !== -1 ? String(row[indices.nombre] ?? '').trim() : '';
          const cedulaVal = indices.cedula !== -1 ? String(row[indices.cedula] ?? '').trim() : '';
          const montoRaw = indices.monto_usd !== -1 ? row[indices.monto_usd] : 0;
          const montoNum =
            typeof montoRaw === 'number'
              ? montoRaw
              : Number(String(montoRaw ?? '').replace(/[^0-9.,-]/g, '').replace(',', '.')) || 0;

          // Si no hay datos de fila de trabajador/monto, saltar filas decorativas
          if (!nombreVal && !cedulaVal && montoNum === 0) continue;

          totalFilas += 1;
          totalMontoUsd += montoNum;

          if (indices.cuenta_aux !== -1) {
            const cta = String(row[indices.cuenta_aux] ?? '').trim().toUpperCase();
            if (!cta) {
              filasSinCuenta.push({ hoja: sheetName, fila: r + 1 });
            } else {
              cuentasEncontradas.add(cta);
            }
          }

          if (indices.fecha_hasta !== -1) {
            const fh = String(row[indices.fecha_hasta] ?? '').trim();
            if (!fh) {
              filasSinFechaHasta.push({ hoja: sheetName, fila: r + 1 });
            }
          }
        }
      }

      if (hojasAnalizadas === 0) {
        erroresGenerales.push(
          'No se encontró una tabla con encabezados de nómina válidos en el archivo.'
        );
      } else if (totalFilas === 0) {
        erroresGenerales.push('El archivo no contiene filas de nómina con datos.');
      }

      const columnasFaltantes = Array.from(faltantesGlobal);
      const zonaDetectada = detectarZonaPorContenido(file.name, cuentasEncontradas);
      setZonaSeleccionada(zonaDetectada);

      const esValido =
        erroresGenerales.length === 0 &&
        columnasFaltantes.length === 0 &&
        filasSinCuenta.length === 0 &&
        totalFilas > 0;

      setResultado({
        nombreArchivo: file.name,
        esValido,
        hojasAnalizadas,
        totalFilas,
        totalMontoUsd,
        columnasFaltantes,
        filasSinCuenta,
        filasSinFechaHasta,
        zonaDetectada,
        erroresGenerales,
      });
    } catch (err) {
      setResultado({
        nombreArchivo: file.name,
        esValido: false,
        hojasAnalizadas: 0,
        totalFilas: 0,
        totalMontoUsd: 0,
        columnasFaltantes: [],
        filasSinCuenta: [],
        filasSinFechaHasta: [],
        zonaDetectada: 'general',
        erroresGenerales: [
          err instanceof Error ? err.message : 'No se pudo leer el archivo .xlsx en el navegador.',
        ],
      });
    } finally {
      setValidando(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl border border-neutral-200 shadow-2xl w-full max-w-2xl max-h-[88vh] flex flex-col overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-neutral-200 flex items-start justify-between gap-3">
          <div>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-emerald-700">
              <FileSpreadsheet className="w-3.5 h-3.5" />
              Validación local en navegador (D17 / D26)
            </span>
            <h3 className="text-lg font-black text-neutral-900 mt-0.5">
              Subir Nómina Semanal (.xlsx)
            </h3>
            <p className="text-xs text-neutral-500 mt-0.5">
              El archivo se valida únicamente en tu navegador y no se guarda en SIGMA ni en Supabase.
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-neutral-500 hover:text-neutral-900 hover:bg-neutral-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 sm:p-5 overflow-y-auto space-y-4 text-xs">
          <div className="bg-neutral-50 border border-neutral-200 rounded-xl p-3.5 space-y-1.5">
            <p className="font-bold text-neutral-800">Columnas obligatorias:</p>
            <p className="text-neutral-600">
              <span className="font-semibold">Semana</span>,{' '}
              <span className="font-semibold">Fecha Hasta</span> (asigna semana/mes de pago, D26),{' '}
              <span className="font-semibold">Cédula</span>,{' '}
              <span className="font-semibold">Nombre</span>,{' '}
              <span className="font-semibold">Cargo</span>,{' '}
              <span className="font-semibold">Cuenta Auxiliar</span> y{' '}
              <span className="font-semibold">Monto USD</span>.
            </p>
          </div>

          <label className="flex flex-col items-center justify-center border-2 border-dashed border-emerald-300 hover:border-emerald-500 bg-emerald-50/40 rounded-2xl p-6 cursor-pointer transition-colors">
            <Upload className="w-7 h-7 text-emerald-600 mb-2" />
            <span className="font-bold text-neutral-900">
              {validando ? 'Validando archivo…' : 'Selecciona un archivo .xlsx de nómina semanal'}
            </span>
            <span className="text-[11px] text-neutral-500 mt-1">
              Validación instantánea sin subir datos personales al servidor
            </span>
            <input
              type="file"
              accept=".xlsx,.xls"
              className="hidden"
              onChange={(e) => {
                handleArchivo(e.target.files?.[0]);
                e.currentTarget.value = '';
              }}
            />
          </label>

          {resultado && (
            <div className="space-y-3">
              {resultado.esValido ? (
                <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 space-y-3">
                  <div className="flex items-start gap-2.5">
                    <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-black text-emerald-900 text-sm">
                        Archivo válido y listo para guardar en Google Drive
                      </p>
                      <p className="text-emerald-800 mt-0.5">
                        <span className="font-semibold">{resultado.nombreArchivo}</span> ·{' '}
                        {formatNumeroVE(resultado.totalFilas, 0)} filas · Total:{' '}
                        <span className="font-bold">{formatUSDVE(resultado.totalMontoUsd)}</span>
                      </p>
                    </div>
                  </div>

                  {resultado.filasSinFechaHasta.length > 0 && (
                    <div className="bg-amber-50 border border-amber-200 rounded-lg p-2.5 text-amber-900">
                      Aviso: {resultado.filasSinFechaHasta.length} fila(s) sin &quot;Fecha Hasta&quot; tomarán la fecha de la hoja al sincronizarse.
                    </div>
                  )}

                  <div className="bg-white border border-emerald-200 rounded-xl p-3 space-y-2.5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <label className="font-bold text-neutral-700">
                        Zona / carpeta destino:
                      </label>
                      <select
                        value={zonaSeleccionada}
                        onChange={(e) => setZonaSeleccionada(e.target.value)}
                        className="border border-neutral-200 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-neutral-800"
                      >
                        {ZONAS_DRIVE.map((z) => (
                          <option key={z.id} value={z.id}>
                            {z.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1">
                      <p className="text-[11px] text-neutral-600">
                        Guarda el archivo en la carpeta de la zona correspondiente. La sincronización automática lo cargará en máximo 10 minutos.
                      </p>
                      <a
                        href={zonaInfo.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold shrink-0 transition-colors"
                      >
                        <FolderOpen className="w-4 h-4" />
                        Abrir carpeta de Drive
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="bg-red-50 border border-red-200 rounded-xl p-4 space-y-2.5 text-red-900">
                  <div className="flex items-start gap-2.5">
                    <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-black text-sm">
                        Archivo rechazado: corrige los errores antes de subirlo a Drive
                      </p>
                      <p className="text-red-800 mt-0.5">{resultado.nombreArchivo}</p>
                    </div>
                  </div>

                  {resultado.erroresGenerales.length > 0 && (
                    <ul className="list-disc pl-5 space-y-1">
                      {resultado.erroresGenerales.map((e, i) => (
                        <li key={i}>{e}</li>
                      ))}
                    </ul>
                  )}

                  {resultado.columnasFaltantes.length > 0 && (
                    <div>
                      <p className="font-bold">Columnas obligatorias faltantes:</p>
                      <p className="mt-0.5">{resultado.columnasFaltantes.join(', ')}</p>
                    </div>
                  )}

                  {resultado.filasSinCuenta.length > 0 && (
                    <div>
                      <p className="font-bold">
                        Filas rechazadas por falta de Cuenta Auxiliar ({resultado.filasSinCuenta.length}):
                      </p>
                      <p className="mt-0.5">
                        {resultado.filasSinCuenta
                          .slice(0, 15)
                          .map((f) => `${f.hoja} (fila ${f.fila})`)
                          .join(', ')}
                        {resultado.filasSinCuenta.length > 15
                          ? ` y ${resultado.filasSinCuenta.length - 15} más.`
                          : '.'}
                      </p>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
