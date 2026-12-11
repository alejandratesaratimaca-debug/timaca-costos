import React from 'react';
import { Clock, HardHat } from 'lucide-react';
import { ModFlotaResultado } from '../../services/internosModFlotaService';
import {
  PENDIENTE_DE_CARGA,
  formatNumeroVE,
  formatUSDVE,
} from '../../utils/formato';

interface InternosModPanelProps {
  titulo?: string;
  mod: ModFlotaResultado | null;
  loading?: boolean;
  showDecimals?: boolean;
  esSoloCerrados?: boolean;
  onDoubleClick?: () => void;
}

export const InternosModPanel: React.FC<InternosModPanelProps> = ({
  titulo = 'Horas Hombre y Mano de Obra Directa (ECO)',
  mod,
  loading = false,
  showDecimals = false,
  esSoloCerrados = false,
  onDoubleClick,
}) => {
  const pendiente = Boolean(mod?.pendienteCarga) || (!esSoloCerrados && mod !== null && !mod.disponible);

  return (
    <div
      onDoubleClick={onDoubleClick}
      title={onDoubleClick ? 'Doble clic para abrir el Explorador de Detalle (MOD)' : undefined}
      className={`bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4 ${
        onDoubleClick ? 'cursor-pointer hover:border-slate-300 transition-colors' : ''
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2">
          <HardHat className="w-4 h-4 text-[#155e75]" />
          <div>
            <h3 className="text-sm font-extrabold text-slate-900 uppercase tracking-wide">
              {titulo}
            </h3>
            <p className="text-[11px] text-slate-500">
              {esSoloCerrados
                ? 'Master Oficial (ene–jun): sin MOD cargada para este módulo (0,00).'
                : pendiente
                ? `${PENDIENTE_DE_CARGA}: ECO no registra horas hombre ni nómina para este módulo en el período.`
                : 'Nómina y Horas Hombre de ECO (sin datos personales, D33).'}
            </p>
          </div>
        </div>
        {pendiente && !loading && (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
            <Clock className="w-3 h-3" />
            <span>{PENDIENTE_DE_CARGA}</span>
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
          <div className="text-[10px] font-bold text-slate-500 uppercase">
            Trabajadores (máx. sem.)
          </div>
          <div className="font-mono text-lg font-black text-slate-900 mt-0.5">
            {loading
              ? '...'
              : pendiente
              ? PENDIENTE_DE_CARGA
              : formatNumeroVE(mod?.totalTrabajadores || 0, 0)}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
          <div className="text-[10px] font-bold text-slate-500 uppercase">
            Horas Hombre (HH)
          </div>
          <div className="font-mono text-lg font-black text-slate-900 mt-0.5">
            {loading
              ? '...'
              : pendiente
              ? PENDIENTE_DE_CARGA
              : formatNumeroVE(mod?.totalHoras || 0, 1)}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
          <div className="text-[10px] font-bold text-slate-500 uppercase">
            Tarifa Promedio ($/h)
          </div>
          <div className="font-mono text-lg font-black text-slate-900 mt-0.5">
            {loading
              ? '...'
              : pendiente
              ? '—'
              : formatUSDVE(
                  mod && mod.totalHoras > 0
                    ? mod.totalCostoUsd / mod.totalHoras
                    : 0,
                  true
                )}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
          <div className="text-[10px] font-bold text-slate-500 uppercase">
            Costo Total MOD (USD)
          </div>
          <div className="font-mono text-lg font-black text-slate-900 mt-0.5">
            {loading
              ? '...'
              : pendiente
              ? PENDIENTE_DE_CARGA
              : formatUSDVE(mod?.totalCostoUsd || 0, showDecimals)}
          </div>
        </div>
      </div>

      {mod?.disponible && mod.porSemana.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2">
          {mod.porSemana.map((s) => (
            <div
              key={s.semana}
              className="p-2.5 rounded-xl border border-slate-200 bg-white text-xs"
            >
              <div className="font-bold text-slate-600">{s.etiqueta}</div>
              <div className="font-mono font-black text-slate-900 mt-0.5">
                {formatUSDVE(s.costoUsd, showDecimals)}
              </div>
              <div className="text-[10px] text-slate-500 font-mono">
                {formatNumeroVE(s.horas, 1)} HH · {formatNumeroVE(s.trabajadores, 0)} trab.
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
