import React, { useEffect, useState } from 'react';
import * as XLSX from 'xlsx';
import { BookOpen, Download, ShieldCheck, ChevronDown, ChevronUp } from 'lucide-react';
import { MasterSipCore } from './sip/MasterSipCore';
import { pullCloudCorrecciones } from '../services/costosCloudSync';
import { formatLocaleVE } from '../utils/formato';

interface CorreccionBitacoraItem {
  recordId: string;
  documento: string;
  tipoItem: string;
  cuentaOrigen: string;
  cuentaDestino: string;
  categoriaOrigen: string;
  categoriaDestino: string;
  montoUSD: number;
  motivo: string;
  usuario: string;
  fecha: string;
}

export function MasterUnificadoSipView({
  currentUser,
  initialSubTab,
}: {
  currentUser?: any;
  initialSubTab?: 'unificada' | 'consumos' | 'compras' | 'servicios' | 'correcciones';
}) {
  const [mostrarBitacora, setMostrarBitacora] = useState(false);
  const [registros, setRegistros] = useState<CorreccionBitacoraItem[]>([]);

  useEffect(() => {
    if (initialSubTab !== 'correcciones') return;
    let active = true;
    void pullCloudCorrecciones(false).then((list) => {
      if (!active || !Array.isArray(list)) return;
      const parsed: CorreccionBitacoraItem[] = list.map((r: any, idx: number) => ({
        recordId: String(r.recordId || r.id || idx),
        documento: String(r.documento || r.numero || r.ordenCompra || r.codigo || '-'),
        tipoItem: String(r.tipoCorreccion || r.tipo_item || r.tipo || 'reclasificacion'),
        cuentaOrigen: String(r.cuentaOriginal || r.cuentaOrigen || r.cuenta_aux_orig || '-'),
        cuentaDestino: String(r.nuevaCuenta || r.cuentaAuxiliar || r.nuevoProyecto || '-'),
        categoriaOrigen: String(r.categoriaOriginal || r.categoriaOrigen || '-'),
        categoriaDestino: String(r.nuevaCategoria || r.categoria || '-'),
        montoUSD: Number(r.totalUSD ?? r.monto ?? 0) || 0,
        motivo: String(r.motivo || '-'),
        usuario: String(r.usuario || '-'),
        fecha: String(r.updated_at || r.fecha || '-').slice(0, 16).replace('T', ' '),
      }));
      setRegistros(parsed);
    }).catch(() => {});
    return () => {
      active = false;
    };
  }, [initialSubTab]);

  const exportarBitacoraExcel = () => {
    const rows = registros.map((r, i) => ({
      'N°': i + 1,
      'Documento': r.documento,
      'Tipo': r.tipoItem,
      'Cuenta Aux. Origen': r.cuentaOrigen,
      'Cuenta Aux. Destino': r.cuentaDestino,
      'Categoría Origen': r.categoriaOrigen,
      'Categoría Destino': r.categoriaDestino,
      'Monto (USD)': r.montoUSD,
      'Motivo': r.motivo,
      'Usuario': r.usuario,
      'Fecha': r.fecha,
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Bitacora Correcciones');
    XLSX.writeFile(wb, `TIMACA_Bitacora_Correcciones_${new Date().toISOString().split('T')[0]}.xlsx`);
  };

  return (
    <div className="w-full min-h-screen bg-white">
      {initialSubTab === 'correcciones' && (
        <div className="bg-slate-50 border-b border-slate-200 px-6 py-3">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 text-xs text-amber-950 bg-amber-50 border border-amber-200 rounded-xl px-3.5 py-2">
              <ShieldCheck className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <span>
                <strong>Regla P2 / D19 · Correcciones (SIP · Uso interno):</strong>{' '}
                Las reclasificaciones y correcciones solo aplican de <strong>julio 2026 en adelante</strong>.
                Los meses cerrados (2024 a junio 2026) se rigen por el Master congelado y no se recalculan.
              </span>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                onClick={() => setMostrarBitacora((v) => !v)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 shadow-2xs cursor-pointer"
              >
                <BookOpen className="w-3.5 h-3.5 text-cyan-700" />
                <span>Bitácora de Correcciones ({formatLocaleVE(registros.length)})</span>
                {mostrarBitacora ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              </button>

              {registros.length > 0 && (
                <button
                  onClick={exportarBitacoraExcel}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 shadow-2xs cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Exportar Excel</span>
                </button>
              )}
            </div>
          </div>

          {mostrarBitacora && (
            <div className="mt-3 bg-white border border-slate-200 rounded-xl overflow-x-auto max-h-72">
              {registros.length === 0 ? (
                <div className="p-4 text-center text-xs text-slate-500">
                  No hay reclasificaciones registradas en la bitácora compartida.
                </div>
              ) : (
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-slate-100 text-slate-700 text-[11px] font-bold uppercase border-b border-slate-200">
                      <th className="py-2 px-3">Documento</th>
                      <th className="py-2 px-3">Cuenta Origen → Destino</th>
                      <th className="py-2 px-3">Categoría Origen → Destino</th>
                      <th className="py-2 px-3 text-right">Monto USD</th>
                      <th className="py-2 px-3">Motivo</th>
                      <th className="py-2 px-3">Usuario</th>
                      <th className="py-2 px-3">Fecha</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {registros.map((r) => (
                      <tr key={r.recordId} className="hover:bg-slate-50">
                        <td className="py-1.5 px-3 font-mono font-bold text-blue-700">{r.documento}</td>
                        <td className="py-1.5 px-3 font-mono">
                          {r.cuentaOrigen} → <span className="font-bold text-slate-900">{r.cuentaDestino}</span>
                        </td>
                        <td className="py-1.5 px-3">
                          {r.categoriaOrigen} → <span className="font-semibold">{r.categoriaDestino}</span>
                        </td>
                        <td className="py-1.5 px-3 text-right font-mono">${formatLocaleVE(r.montoUSD, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                        <td className="py-1.5 px-3 max-w-xs truncate" title={r.motivo}>{r.motivo}</td>
                        <td className="py-1.5 px-3">{r.usuario}</td>
                        <td className="py-1.5 px-3 font-mono text-slate-500">{r.fecha}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}
        </div>
      )}

      <MasterSipCore embeddedInSigma={true} initialSubTab={initialSubTab} currentUser={currentUser} />
    </div>
  );
}

export default MasterUnificadoSipView;
