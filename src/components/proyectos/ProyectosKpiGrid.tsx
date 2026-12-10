import React from 'react';
import { SipCuentaSummary } from '../../services/sipDataService';
import { CategoriaOficial } from '../../services/costosCentralService';
import { getPresupuestoPorCuenta } from '../../data/presupuestosOficiales';
import {
  PENDIENTE_DE_CARGA,
  formatPorcentajeVE,
  formatUSDVE,
} from '../../utils/formato';

interface ProyectosKpiGridProps {
  activeCuenta: SipCuentaSummary;
  totalCorporativoPeriodo: number;
  mesLabel?: string;
  acumuladoHistorico?: number;
  sinDatos?: boolean;
  ajustePeriodo?: number;
  onDoubleClickKpi?: (
    categoria: CategoriaOficial,
    titulo: string,
    monto: number
  ) => void;
}

export const ProyectosKpiGrid: React.FC<ProyectosKpiGridProps> = ({
  activeCuenta,
  totalCorporativoPeriodo,
  mesLabel,
  acumuladoHistorico,
  sinDatos = false,
  ajustePeriodo = 0,
  onDoubleClickKpi,
}) => {
  const totalMonto = activeCuenta.totalMonto || 0;
  const modMonto = activeCuenta.porCategoria?.['Mano de Obra Directa'] || 0;
  const matMonto = activeCuenta.porCategoria?.['Materiales Directos'] || 0;

  const pctMOD = totalMonto > 0 ? (modMonto / totalMonto) * 100 : 0;
  const pctMat = totalMonto > 0 ? (matMonto / totalMonto) * 100 : 0;
  const pctCorp =
    totalCorporativoPeriodo > 0
      ? (totalMonto / totalCorporativoPeriodo) * 100
      : activeCuenta.porcentaje || 0;

  const presupuestoObj = getPresupuestoPorCuenta(activeCuenta.codigo);
  const presupuestoTotal = presupuestoObj?.totalPresupuesto || 0;
  const tienePresupuesto = presupuestoTotal > 0;
  const acumParaConsumo =
    acumuladoHistorico !== undefined ? acumuladoHistorico : totalMonto;
  const pctConsumo = tienePresupuesto
    ? (acumParaConsumo / presupuestoTotal) * 100
    : null;
  const excedido = pctConsumo !== null && pctConsumo > 100;

  return (
    <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm overflow-hidden">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-100">
        {/* KPI 1: Costo Total Ejecutado */}
        <div
          onDoubleClick={() =>
            !sinDatos &&
            onDoubleClickKpi?.(
              'Materiales Directos',
              `${activeCuenta.codigo} · Costo Total Ejecutado (${mesLabel || ''})`,
              totalMonto
            )
          }
          className="p-5 sm:p-6 space-y-1 cursor-pointer hover:bg-slate-50/70 transition-colors"
          title="Doble clic para abrir el Explorador de Detalle"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
              Costo Total Ejecutado
            </span>
            <span className="w-2 h-2 rounded-full bg-blue-600" />
          </div>

          <div className="pt-1">
            <span className="font-mono text-2xl sm:text-3xl font-black text-slate-900 tracking-tight tabular-nums block">
              {sinDatos ? PENDIENTE_DE_CARGA : formatUSDVE(totalMonto, false)}
            </span>
          </div>

          <div className="pt-1 flex flex-wrap items-center gap-1.5 text-xs text-slate-500 font-medium">
            <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
              {sinDatos ? '—' : formatPorcentajeVE(pctCorp, 1)}
            </span>
            <span className="text-slate-400 text-[11px]">
              del total TIMACA ({mesLabel || 'Período'})
            </span>
            {!sinDatos && Math.abs(ajustePeriodo) > 0.01 && (
              <span className="text-[10px] font-mono bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded">
                Ajuste: {formatUSDVE(ajustePeriodo, false)}
              </span>
            )}
          </div>
        </div>

        {/* KPI 2: Mano de Obra (MOD) */}
        <div
          onDoubleClick={() =>
            !sinDatos &&
            onDoubleClickKpi?.(
              'Mano de Obra Directa',
              `${activeCuenta.codigo} · Mano de Obra (MOD) (${mesLabel || ''})`,
              modMonto
            )
          }
          className="p-5 sm:p-6 space-y-1 bg-slate-50/30 cursor-pointer hover:bg-slate-100/60 transition-colors"
          title="Doble clic para abrir MOD en el Explorador de Detalle"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
              Mano de Obra (MOD)
            </span>
            <span className="w-2 h-2 rounded-full bg-amber-500" />
          </div>

          <div className="pt-1">
            <span className="font-mono text-2xl sm:text-3xl font-black text-amber-600 tracking-tight tabular-nums block">
              {sinDatos ? PENDIENTE_DE_CARGA : formatUSDVE(modMonto, false)}
            </span>
          </div>

          <div className="pt-1 flex items-center gap-1.5 text-xs text-slate-500 font-medium">
            <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
              {sinDatos ? '—' : formatPorcentajeVE(pctMOD, 1)}
            </span>
            <span className="text-slate-400 text-[11px]">
              Fuerza laboral en frentes de obra
            </span>
          </div>
        </div>

        {/* KPI 3: Materiales Directos */}
        <div
          onDoubleClick={() =>
            !sinDatos &&
            onDoubleClickKpi?.(
              'Materiales Directos',
              `${activeCuenta.codigo} · Materiales Directos (${mesLabel || ''})`,
              matMonto
            )
          }
          className="p-5 sm:p-6 space-y-1 cursor-pointer hover:bg-slate-50/70 transition-colors"
          title="Doble clic para abrir Materiales Directos en el Explorador de Detalle"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
              Materiales Directos
            </span>
            <span className="w-2 h-2 rounded-full bg-blue-500" />
          </div>

          <div className="pt-1">
            <span className="font-mono text-2xl sm:text-3xl font-black text-blue-700 tracking-tight tabular-nums block">
              {sinDatos ? PENDIENTE_DE_CARGA : formatUSDVE(matMonto, false)}
            </span>
          </div>

          <div className="pt-1 flex items-center gap-1.5 text-xs text-slate-500 font-medium">
            <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
              {sinDatos ? '—' : formatPorcentajeVE(pctMat, 1)}
            </span>
            <span className="text-slate-400 text-[11px]">
              Consumos de almacén y compras
            </span>
          </div>
        </div>

        {/* KPI 4: Presupuesto Histórico (§7.2) */}
        <div className="p-5 sm:p-6 space-y-1 bg-slate-50/30">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
              Presupuesto Histórico
            </span>
            <span
              className={`w-2 h-2 rounded-full ${
                !tienePresupuesto
                  ? 'bg-slate-300'
                  : excedido
                  ? 'bg-rose-600'
                  : 'bg-emerald-500'
              }`}
            />
          </div>

          <div className="pt-1">
            {tienePresupuesto ? (
              <span
                className={`font-mono text-2xl sm:text-3xl font-black tracking-tight tabular-nums block ${
                  excedido ? 'text-rose-700' : 'text-slate-900'
                }`}
              >
                {formatUSDVE(presupuestoTotal, false)}
              </span>
            ) : (
              <span className="text-sm sm:text-base font-bold text-slate-400 italic block py-1">
                Sin presupuesto cargado
              </span>
            )}
          </div>

          <div className="pt-1 flex flex-wrap items-center gap-1.5 text-xs text-slate-500 font-medium">
            {pctConsumo !== null ? (
              <>
                <span
                  className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                    excedido
                      ? 'bg-rose-50 text-rose-700 border-rose-200'
                      : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  }`}
                >
                  {formatPorcentajeVE(pctConsumo, 1)} consumo
                </span>
                <span className="text-slate-400 text-[11px] font-mono">
                  Acum: {formatUSDVE(acumParaConsumo, false)}
                </span>
              </>
            ) : (
              <span className="text-slate-400 text-[11px] font-mono">
                Acum: {formatUSDVE(acumParaConsumo, false)}
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
