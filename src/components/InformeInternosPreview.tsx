import React, { useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  Save,
  Loader2,
} from 'lucide-react';
import { InformeInternosDataModel } from '../services/informeInternosDataService';
import { ComentarioLamimaMap } from '../services/informeExternosDataService';
import { formatLocaleVE, INFORMACION_NO_DISPONIBLE } from '../utils/formato';
import { useExploradorDetalle } from '../context/ExploradorDetalleContext';

interface Props {
  model: InformeInternosDataModel;
  comentarios: ComentarioLamimaMap;
  onChangeComentario: (clave: string, valor: string) => void;
  onGuardarComentario: (clave: string) => Promise<void>;
  savingCommentKey: string | null;
  soloLectura?: boolean;
}

const fmtVE = (v: number | null | undefined, dec = 0): string => {
  if (v === null || v === undefined || !Number.isFinite(v)) return INFORMACION_NO_DISPONIBLE;
  return formatLocaleVE(v, {
    minimumFractionDigits: dec,
    maximumFractionDigits: dec,
    respetarToggleDecimales: false,
  });
};

const fmtUsd = (v: number | null | undefined, dec = 0): string =>
  v === null || v === undefined || !Number.isFinite(v) ? INFORMACION_NO_DISPONIBLE : `$ ${fmtVE(v, dec)}`;

const fmtVar = (v: number | null | undefined): string => {
  if (v === null || v === undefined || !Number.isFinite(v)) return 'Sin base anterior';
  if (Math.abs(v) < 0.05) return '0,0 %';
  return `${v > 0 ? '▲' : '▼'} ${fmtVE(Math.abs(v), 1)} %`;
};

interface SlideMeta {
  numero: number;
  titulo: string;
  subtitulo: string;
  commentKeys: Array<{ key: string; label: string }>;
}

export const InformeInternosPreview: React.FC<Props> = ({
  model,
  comentarios,
  onChangeComentario,
  onGuardarComentario,
  savingCommentKey,
  soloLectura = false,
}) => {
  const [slideIdx, setSlideIdx] = useState(0);
  const { abrirExplorador } = useExploradorDetalle();

  const slides = useMemo<SlideMeta[]>(() => {
    const varCards = model.lamina4.tarjetas.map((t) => ({
      key: t.claveComentario,
      label: `Voces de gasto — ${t.nombreCorto}`,
    }));
    return [
      {
        numero: 1,
        titulo: 'Portada',
        subtitulo: `INFORME GESTIÓN DE COSTOS · PROYECTOS INTERNOS · ${model.etiquetaPeriodo.toUpperCase()}`,
        commentKeys: [],
      },
      {
        numero: 2,
        titulo: `Resumen Ejecutivo – ${model.mesNombre} ${model.anio}`,
        subtitulo: '5 KPIs (D24: CAPEX, Flota, Infra, Total OPEX, Total Mes), evolutivo y distribución',
        commentKeys: [],
      },
      {
        numero: 3,
        titulo: `Proyectos Internos – CAPEX ${model.mesNombre} ${model.anio}`,
        subtitulo: 'KPIs, evolutivo proyectos internos, tabla 2025 + año actual y nota al pie',
        commentKeys: [{ key: 'lamina-3-capex-nota', label: 'Nota al pie (variación más relevante)' }],
      },
      {
        numero: 4,
        titulo: `Variación Por Proyecto – ${model.mesAnteriorNombre || 'Anterior'} vs ${model.mesNombre} ${model.anio}`,
        subtitulo: 'Barras comparativas y 4 tarjetas de variación con voces de gasto',
        commentKeys: varCards,
      },
      {
        numero: 5,
        titulo: `Voces de Gasto – Top 80% | Proyectos Internos (CAPEX) ${model.mesNombre} ${model.anio}`,
        subtitulo: 'Matriz Materiales/Servicios × proyectos, Top voces y detalle editable',
        commentKeys: [{ key: 'lamina-5-detalle-voces', label: 'Detalle de las Principales Voces de Gasto (CAPEX)' }],
      },
      {
        numero: 6,
        titulo: `Mantto. Flota – OPEX ${model.mesNombre} ${model.anio}`,
        subtitulo: 'KPIs, evolutivos (total y Grúas vs Otros), tabla por tipo de equipo y Top 10 equipos',
        commentKeys: [],
      },
      {
        numero: 7,
        titulo: `Voces de Gasto – Top 80% | Mantto. Flota (OPEX) - ${model.mesNombre} ${model.anio}`,
        subtitulo: 'Matriz por 6 tipos de equipo (Materiales y Servicios), detalle y torta',
        commentKeys: [{ key: 'lamina-7-detalle-voces', label: 'Detalle de las Principales Voces de Gasto (Flota)' }],
      },
      {
        numero: 8,
        titulo: `Mantto. Equipos Móviles – OPEX: Mano de Obra Directa ${model.mesNombre} ${model.anio}`,
        subtitulo: 'MOD ECO por tipo de equipo, horas hombre, tarifa promedio y evolutivo semanal',
        commentKeys: [],
      },
      {
        numero: 9,
        titulo: `Mantto. Infraestructura – OPEX ${model.mesNombre} ${model.anio}`,
        subtitulo: 'KPIs, evolutivo, variación por cuenta auxiliar y tabla mensual',
        commentKeys: [],
      },
      {
        numero: 10,
        titulo: `Mantto. Grúas – OPEX ${model.mesNombre} ${model.anio}`,
        subtitulo: '4 KPIs, evolutivo, Top 5 grúas, detalle variaciones y resumen Subieron / Bajaron',
        commentKeys: [{ key: 'lamina-10-gruas-variacion', label: 'Texto Subieron / Bajaron' }],
      },
      {
        numero: 11,
        titulo: `Gastos de Administración – ${model.mesNombre} ${model.anio}`,
        subtitulo: 'KPIs, evolutivo mensual y tabla de cuentas de administración',
        commentKeys: [],
      },
    ];
  }, [model]);

  const active = slides[slideIdx] || slides[0];
  const mesCortos = ['', 'Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-2xs space-y-4">
      {/* Navegador de las 11 láminas */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSlideIdx((i) => Math.max(0, i - 1))}
            disabled={slideIdx === 0}
            className="p-2 rounded-lg border border-slate-200 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <div>
            <div className="text-xs font-bold text-[#002060]">
              Lámina {slideIdx + 1} de {slides.length} · {active.titulo}
            </div>
            <div className="text-[11px] text-slate-500">{active.subtitulo}</div>
          </div>
          <button
            type="button"
            onClick={() => setSlideIdx((i) => Math.min(slides.length - 1, i + 1))}
            disabled={slideIdx >= slides.length - 1}
            className="p-2 rounded-lg border border-slate-200 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <div className="flex flex-wrap gap-1">
          {slides.map((s, idx) => (
            <button
              key={s.numero}
              type="button"
              onClick={() => setSlideIdx(idx)}
              className={`px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                idx === slideIdx
                  ? 'bg-[#002060] text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
              title={s.titulo}
            >
              {s.numero}
            </button>
          ))}
        </div>
      </div>

      {/* Lienzo 16:9 */}
      <div className="border border-slate-300 rounded-xl bg-white p-5 space-y-4">
        <div className="flex items-center justify-between border-b border-slate-200 pb-2">
          <h3 className="text-base font-extrabold text-slate-900">{active.titulo}</h3>
          <span className="text-[11px] font-semibold text-slate-500">
            {model.etiquetaEstado} · {model.fechaCorteTexto}
          </span>
        </div>

        {/* Lámina 1 */}
        {active.numero === 1 && (
          <div className="py-10 text-center space-y-2">
            <div className="text-3xl font-black text-[#002060]">INFORME GESTIÓN DE COSTOS</div>
            <div className="text-xl font-bold text-[#156082]">PROYECTOS INTERNOS</div>
            <div className="text-lg text-slate-600">{model.etiquetaPeriodo.toUpperCase()}</div>
            <div className="text-xs text-slate-400 pt-2">{model.fechaCorteTexto}</div>
          </div>
        )}

        {/* Lámina 2 */}
        {active.numero === 2 && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 md:grid-cols-5 gap-2.5">
              {[
                { l: 'PROYECTOS INTERNOS (CAPEX)', v: fmtUsd(model.lamina2.capexMes), s: fmtVar(model.lamina2.capexVarPct) },
                { l: 'MANTTO. FLOTA (OPEX)', v: fmtUsd(model.lamina2.flotaMes), s: fmtVar(model.lamina2.flotaVarPct) },
                { l: 'MANTTO. INFRAESTRUCTURA (OPEX)', v: fmtUsd(model.lamina2.infraMes), s: fmtVar(model.lamina2.infraVarPct) },
                {
                  l: 'TOTAL OPEX',
                  v: fmtUsd(model.lamina2.totalOpex),
                  s:
                    model.lamina2.opexAnt !== null
                      ? `${fmtVar(model.lamina2.opexVarPct)} (${fmtVE(model.lamina2.opexAnt)})`
                      : fmtVar(model.lamina2.opexVarPct),
                },
                { l: `TOTAL ${model.mesNombre.toUpperCase()}`, v: fmtUsd(model.lamina2.totalMes), s: fmtVar(model.lamina2.totalVarPct) },
              ].map((k) => (
                <div key={k.l} className="border border-slate-800 border-t-4 border-t-[#002060] p-2.5 text-center">
                  <div className="text-[10px] font-bold text-[#002060]">{k.l}</div>
                  <div className="text-base font-black text-slate-900 my-1">{k.v}</div>
                  <div className="text-[10px] text-slate-500">{k.s}</div>
                </div>
              ))}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="bg-[#002060] text-white">
                    <th className="p-1.5 text-left">Descripción</th>
                    {model.mesesColumnas.map((m) => (
                      <th key={m} className="p-1.5 text-right">{mesCortos[m]}</th>
                    ))}
                    <th className="p-1.5 text-right">Acum. {model.anio} ($)</th>
                  </tr>
                </thead>
                <tbody>
                  {model.lamina2.tabla.map((r) => (
                    <tr key={r.id} className={r.id === 'total' ? 'bg-slate-200 font-bold' : 'border-b border-slate-100'}>
                      <td className="p-1.5">{r.label}</td>
                      {model.mesesColumnas.map((m) => (
                        <td key={m} className="p-1.5 text-right tabular-nums">{fmtVE(r.porMes[m] || 0)}</td>
                      ))}
                      <td className="p-1.5 text-right font-bold tabular-nums">{fmtVE(r.acumuladoUsd)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Lámina 3 */}
        {active.numero === 3 && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="border border-slate-800 border-t-4 border-t-[#002060] p-3 text-center">
                <div className="text-[10px] font-bold text-[#002060]">TOTAL {model.mesNombre.toUpperCase()}</div>
                <div className="text-lg font-black">{fmtUsd(model.lamina3.totalMesUsd)}</div>
                <div className="text-[11px] text-slate-500">{fmtVar(model.lamina3.variacionPct)}</div>
              </div>
              <div className="border border-slate-800 border-t-4 border-t-[#002060] p-3 text-center">
                <div className="text-[10px] font-bold text-[#002060]">TOTAL ACUMULADO {model.anio}</div>
                <div className="text-lg font-black">{fmtUsd(model.lamina3.acumuladoSinAjusteUsd)}</div>
                <div className="text-[11px] text-slate-500">No incluye ajuste</div>
              </div>
              <div className="border border-slate-800 border-t-4 border-t-[#002060] p-3 text-center">
                <div className="text-[10px] font-bold text-[#002060]">PROYECTO CON MAYOR GASTO</div>
                <div className="text-lg font-black">
                  {model.lamina3.mayorProyecto ? fmtUsd(model.lamina3.mayorProyecto.montoMes) : INFORMACION_NO_DISPONIBLE}
                </div>
                <div className="text-[11px] text-slate-500">
                  {model.lamina3.mayorProyecto
                    ? `${model.lamina3.mayorProyecto.cuentaAux} · ${model.lamina3.mayorProyecto.nombreCorto}`
                    : INFORMACION_NO_DISPONIBLE}
                </div>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="bg-[#002060] text-white">
                    <th className="p-1.5 text-left">Cta. Aux</th>
                    <th className="p-1.5 text-left">Proyecto</th>
                    <th className="p-1.5 text-right">2025</th>
                    <th className="p-1.5 text-right">Aj. 2025</th>
                    {model.mesesColumnas.map((m) => (
                      <th key={m} className="p-1.5 text-right">{mesCortos[m]}</th>
                    ))}
                    <th className="p-1.5 text-right">Total {model.anio}</th>
                  </tr>
                </thead>
                <tbody>
                  {model.lamina3.proyectos.slice(0, 10).map((p) => (
                    <tr
                      key={p.cuentaAux}
                      onDoubleClick={() =>
                        abrirExplorador({
                          categoria: 'Materiales Directos',
                          tituloOrigen: `CAPEX · ${p.cuentaAux} ${p.nombreCorto}`,
                          montoOrigenEsperado: p.montoMes,
                          filtroProyectoCuenta: p.cuentaAux,
                        })
                      }
                      title="Doble clic para ver detalle en Explorador"
                      className="border-b border-slate-100 hover:bg-blue-50/60 cursor-pointer"
                    >
                      <td className="p-1.5 font-mono text-[11px]">{p.cuentaAux}</td>
                      <td className="p-1.5">{p.nombreCorto}</td>
                      <td className="p-1.5 text-right tabular-nums">{fmtVE(p.monto2025)}</td>
                      <td className="p-1.5 text-right tabular-nums">{fmtVE(p.ajuste2025)}</td>
                      {model.mesesColumnas.map((m) => (
                        <td key={m} className="p-1.5 text-right tabular-nums">{fmtVE(p.porMes[m] || 0)}</td>
                      ))}
                      <td className="p-1.5 text-right font-bold tabular-nums">{fmtVE(p.totalAnioConAjuste)}</td>
                    </tr>
                  ))}
                  <tr className="bg-slate-200 font-bold">
                    <td className="p-1.5" colSpan={2}>Total</td>
                    <td className="p-1.5 text-right tabular-nums">{fmtVE(model.lamina3.total2025)}</td>
                    <td className="p-1.5 text-right tabular-nums">{fmtVE(model.lamina3.totalAjuste2025)}</td>
                    {model.mesesColumnas.map((m) => (
                      <td key={m} className="p-1.5 text-right tabular-nums">{fmtVE(model.lamina3.totalPorMes[m] || 0)}</td>
                    ))}
                    <td className="p-1.5 text-right tabular-nums">{fmtVE(model.lamina3.totalAnioConAjuste)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Lámina 4 */}
        {active.numero === 4 && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <div className="text-xs font-bold text-[#002060]">Comparativo por proyecto ({model.mesAnteriorNombre || 'Ant.'} vs {model.mesNombre})</div>
              {model.lamina4.barras.map((b) => (
                <div key={b.cuentaAux} className="border border-slate-200 rounded-lg p-2 text-xs flex justify-between items-center">
                  <span className="font-semibold">{b.nombreCorto}</span>
                  <span className="tabular-nums">
                    {fmtUsd(b.montoMesAnt)} → <strong>{fmtUsd(b.montoMes)}</strong> ({fmtVar(b.variacionPct)})
                  </span>
                </div>
              ))}
            </div>
            <div className="space-y-2">
              {model.lamina4.tarjetas.map((t) => (
                <div key={t.cuentaAux} className="border border-slate-300 rounded-lg p-3">
                  <div className="flex justify-between text-xs font-bold">
                    <span>{t.nombreCorto}</span>
                    <span className={t.variacionPct !== null && t.variacionPct > 0 ? 'text-emerald-600' : 'text-red-600'}>
                      {fmtVar(t.variacionPct)}
                    </span>
                  </div>
                  <div className="text-base font-black text-[#002060]">{fmtUsd(t.montoMesUsd)}</div>
                  <div className="text-[11px] italic text-slate-500 mt-1">
                    {comentarios[t.claveComentario] || t.vocesDefault}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Lámina 5 */}
        {active.numero === 5 && (
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-[#002060] text-white">
                  <th className="p-1.5 text-left">Voz de gasto</th>
                  {model.lamina5.proyectosColumnas.map((c) => (
                    <th key={c.cuentaAux} className="p-1.5 text-right">{c.nombreCorto}</th>
                  ))}
                  <th className="p-1.5 text-right">Otros</th>
                  <th className="p-1.5 text-right">Total {model.mesNombre}</th>
                </tr>
              </thead>
              <tbody>
                <tr className="bg-slate-100 font-bold text-[#002060]"><td className="p-1.5" colSpan={model.lamina5.proyectosColumnas.length + 3}>Materiales Directos</td></tr>
                {model.lamina5.filasMateriales.map((f) => (
                  <tr
                    key={`mat-${f.vozGasto}`}
                    onDoubleClick={() =>
                      abrirExplorador({
                        categoria: 'Materiales Directos',
                        tituloOrigen: `CAPEX · Materiales · ${f.vozGasto}`,
                        montoOrigenEsperado: f.totalUsd,
                      })
                    }
                    title="Doble clic para ver detalle en Explorador"
                    className="border-b border-slate-100 hover:bg-blue-50/60 cursor-pointer"
                  >
                    <td className="p-1.5">{f.vozGasto}</td>
                    {model.lamina5.proyectosColumnas.map((c) => (
                      <td key={c.cuentaAux} className="p-1.5 text-right tabular-nums">{fmtVE(f.porProyecto[c.cuentaAux] || 0)}</td>
                    ))}
                    <td className="p-1.5 text-right tabular-nums">{fmtVE(f.otrosUsd)}</td>
                    <td className="p-1.5 text-right font-bold tabular-nums">{fmtVE(f.totalUsd)}</td>
                  </tr>
                ))}
                <tr className="bg-slate-100 font-bold text-[#002060]"><td className="p-1.5" colSpan={model.lamina5.proyectosColumnas.length + 3}>Servicios Directos</td></tr>
                {model.lamina5.filasServicios.map((f) => (
                  <tr
                    key={`srv-${f.vozGasto}`}
                    onDoubleClick={() =>
                      abrirExplorador({
                        categoria: 'Servicios Directos',
                        tituloOrigen: `CAPEX · Servicios · ${f.vozGasto}`,
                        montoOrigenEsperado: f.totalUsd,
                      })
                    }
                    title="Doble clic para ver detalle en Explorador"
                    className="border-b border-slate-100 hover:bg-blue-50/60 cursor-pointer"
                  >
                    <td className="p-1.5">{f.vozGasto}</td>
                    {model.lamina5.proyectosColumnas.map((c) => (
                      <td key={c.cuentaAux} className="p-1.5 text-right tabular-nums">{fmtVE(f.porProyecto[c.cuentaAux] || 0)}</td>
                    ))}
                    <td className="p-1.5 text-right tabular-nums">{fmtVE(f.otrosUsd)}</td>
                    <td className="p-1.5 text-right font-bold tabular-nums">{fmtVE(f.totalUsd)}</td>
                  </tr>
                ))}
                <tr className="bg-[#002060] text-white font-bold">
                  <td className="p-1.5">Total General</td>
                  {model.lamina5.proyectosColumnas.map((c) => (
                    <td key={c.cuentaAux} className="p-1.5 text-right tabular-nums">{fmtVE(model.lamina5.totalGeneralPorProyecto[c.cuentaAux] || 0)}</td>
                  ))}
                  <td className="p-1.5 text-right tabular-nums">{fmtVE(model.lamina5.totalGeneralOtros)}</td>
                  <td className="p-1.5 text-right tabular-nums">{fmtVE(model.lamina5.totalGeneral)}</td>
                </tr>
              </tbody>
            </table>
          </div>
        )}

        {/* Lámina 6 */}
        {active.numero === 6 && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="border border-slate-800 border-t-4 border-t-[#002060] p-3 text-center">
                <div className="text-[10px] font-bold text-[#002060]">TOTAL {model.mesNombre.toUpperCase()}</div>
                <div className="text-lg font-black">{fmtUsd(model.lamina6.totalMesUsd)}</div>
                <div className="text-[11px] text-slate-500">{fmtVar(model.lamina6.variacionPct)}</div>
              </div>
              <div className="border border-slate-800 border-t-4 border-t-[#002060] p-3 text-center">
                <div className="text-[10px] font-bold text-[#002060]">TOTAL ACUMULADO {model.anio}</div>
                <div className="text-lg font-black">{fmtUsd(model.lamina6.acumuladoAnioUsd)}</div>
              </div>
              <div className="border border-slate-800 border-t-4 border-t-[#002060] p-3 text-center">
                <div className="text-[10px] font-bold text-[#002060]">EQUIPO CON MAYOR VARIACIÓN</div>
                <div className="text-lg font-black">
                  {model.lamina6.equipoMayorVar ? fmtUsd(model.lamina6.equipoMayorVar.montoMes) : INFORMACION_NO_DISPONIBLE}
                </div>
                <div className="text-[11px] text-slate-500">{model.lamina6.equipoMayorVar?.nombreCorto || ''}</div>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="bg-[#002060] text-white">
                    <th className="p-1.5 text-left">Tipo de equipo</th>
                    <th className="p-1.5 text-right">Aj. 2025</th>
                    {model.mesesColumnas.map((m) => (
                      <th key={m} className="p-1.5 text-right">{mesCortos[m]}</th>
                    ))}
                    <th className="p-1.5 text-right">Total {model.anio}</th>
                  </tr>
                </thead>
                <tbody>
                  {model.lamina6.porGrupo.map((g) => (
                    <tr key={g.grupo} className="border-b border-slate-100">
                      <td className="p-1.5">{g.grupo}</td>
                      <td className="p-1.5 text-right tabular-nums">{fmtVE(g.ajuste2025)}</td>
                      {model.mesesColumnas.map((m) => (
                        <td key={m} className="p-1.5 text-right tabular-nums">{fmtVE(g.porMes[m] || 0)}</td>
                      ))}
                      <td className="p-1.5 text-right font-bold tabular-nums">{fmtVE(g.totalAnio)}</td>
                    </tr>
                  ))}
                  <tr className="bg-slate-200 font-bold">
                    <td className="p-1.5">Total</td>
                    <td className="p-1.5 text-right tabular-nums">{fmtVE(model.lamina6.totalAjuste2025)}</td>
                    {model.mesesColumnas.map((m) => (
                      <td key={m} className="p-1.5 text-right tabular-nums">{fmtVE(model.lamina6.totalPorMes[m] || 0)}</td>
                    ))}
                    <td className="p-1.5 text-right tabular-nums">{fmtVE(model.lamina6.totalAnio)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Lámina 7 */}
        {active.numero === 7 && (
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-[#002060] text-white">
                  <th className="p-1.5 text-left">Voz de gasto</th>
                  {model.lamina7.grupos.map((g) => (
                    <th key={g} className="p-1.5 text-right">{g}</th>
                  ))}
                  <th className="p-1.5 text-right">Total {model.mesNombre}</th>
                </tr>
              </thead>
              <tbody>
                <tr className="bg-slate-200 font-bold">
                  <td className="p-1.5">Materiales Directos</td>
                  {model.lamina7.grupos.map((g) => (
                    <td key={g} className="p-1.5 text-right tabular-nums">{fmtVE(model.lamina7.subtotalMateriales[g] || 0)}</td>
                  ))}
                  <td className="p-1.5 text-right tabular-nums">{fmtVE(model.lamina7.totalMateriales)}</td>
                </tr>
                <tr className="bg-slate-200 font-bold">
                  <td className="p-1.5">Servicios Directos</td>
                  {model.lamina7.grupos.map((g) => (
                    <td key={g} className="p-1.5 text-right tabular-nums">{fmtVE(model.lamina7.subtotalServicios[g] || 0)}</td>
                  ))}
                  <td className="p-1.5 text-right tabular-nums">{fmtVE(model.lamina7.totalServicios)}</td>
                </tr>
                <tr className="bg-slate-200 font-bold">
                  <td className="p-1.5">Mano de Obra Directa</td>
                  {model.lamina7.grupos.map((g) => (
                    <td key={g} className="p-1.5 text-right tabular-nums">{fmtVE(model.lamina7.subtotalMod[g] || 0)}</td>
                  ))}
                  <td className="p-1.5 text-right tabular-nums">{fmtVE(model.lamina7.totalMod)}</td>
                </tr>
                <tr className="bg-[#002060] text-white font-bold">
                  <td className="p-1.5">Total costos directos</td>
                  {model.lamina7.grupos.map((g) => (
                    <td key={g} className="p-1.5 text-right tabular-nums">{fmtVE(model.lamina7.totalDirectosPorGrupo[g] || 0)}</td>
                  ))}
                  <td className="p-1.5 text-right tabular-nums">{fmtVE(model.lamina7.totalCostosDirectos)}</td>
                </tr>
              </tbody>
            </table>
          </div>
        )}

        {/* Lámina 8 */}
        {active.numero === 8 && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="border border-slate-800 border-t-4 border-t-[#002060] p-3 text-center">
                <div className="text-[10px] font-bold text-[#002060]">N° DE TRABAJADORES</div>
                <div className="text-lg font-black">
                  {model.lamina8.disponible ? fmtVE(model.lamina8.totalTrabajadores) : INFORMACION_NO_DISPONIBLE}
                </div>
              </div>
              <div className="border border-slate-800 border-t-4 border-t-[#002060] p-3 text-center">
                <div className="text-[10px] font-bold text-[#002060]">HORAS HOMBRE TOTALES</div>
                <div className="text-lg font-black">
                  {model.lamina8.disponible ? `${fmtVE(model.lamina8.totalHoras, 1)} HH` : INFORMACION_NO_DISPONIBLE}
                </div>
              </div>
              <div className="border border-slate-800 border-t-4 border-t-[#002060] p-3 text-center">
                <div className="text-[10px] font-bold text-[#002060]">COSTO TOTAL MOD</div>
                <div className="text-lg font-black">
                  {model.lamina8.disponible ? fmtUsd(model.lamina8.totalCostoUsd) : INFORMACION_NO_DISPONIBLE}
                </div>
              </div>
            </div>
            {model.lamina8.disponible ? (
              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="bg-[#002060] text-white">
                      <th className="p-1.5 text-left">Tipo de equipo</th>
                      <th className="p-1.5 text-right">Cant. trabajadores</th>
                      <th className="p-1.5 text-right">Total HH</th>
                      <th className="p-1.5 text-right">Tarifa promedio ($/HR)</th>
                      <th className="p-1.5 text-right">Costo total MOD ($)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {model.lamina8.porGrupo.map((g) => (
                      <tr key={g.grupo} className="border-b border-slate-100">
                        <td className="p-1.5">{g.grupo}</td>
                        <td className="p-1.5 text-right tabular-nums">{fmtVE(g.trabajadores)}</td>
                        <td className="p-1.5 text-right tabular-nums">{fmtVE(g.horas, 1)}</td>
                        <td className="p-1.5 text-right tabular-nums">{fmtUsd(g.tarifaPromedio, 2)}</td>
                        <td className="p-1.5 text-right font-bold tabular-nums">{fmtUsd(g.costoUsd)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="text-center text-xs italic text-slate-500 py-4">
                {model.lamina8.nota || INFORMACION_NO_DISPONIBLE}
              </div>
            )}
          </div>
        )}

        {/* Lámina 9 */}
        {active.numero === 9 && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="border border-slate-800 border-t-4 border-t-[#002060] p-3 text-center">
                <div className="text-[10px] font-bold text-[#002060]">TOTAL {model.mesNombre.toUpperCase()}</div>
                <div className="text-lg font-black">{fmtUsd(model.lamina9.totalMesUsd)}</div>
                <div className="text-[11px] text-slate-500">{fmtVar(model.lamina9.variacionPct)}</div>
              </div>
              <div className="border border-slate-800 border-t-4 border-t-[#002060] p-3 text-center">
                <div className="text-[10px] font-bold text-[#002060]">TOTAL ACUMULADO {model.anio}</div>
                <div className="text-lg font-black">{fmtUsd(model.lamina9.acumuladoAnioUsd)}</div>
              </div>
              <div className="border border-slate-800 border-t-4 border-t-[#002060] p-3 text-center">
                <div className="text-[10px] font-bold text-[#002060]">MAYOR INCREMENTO {model.mesNombre.toUpperCase()}</div>
                <div className="text-lg font-black">
                  {model.lamina9.mayorIncremento ? fmtUsd(model.lamina9.mayorIncremento.montoMes) : INFORMACION_NO_DISPONIBLE}
                </div>
                <div className="text-[11px] text-slate-500">{model.lamina9.mayorIncremento?.nombreCorto || ''}</div>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="bg-[#002060] text-white">
                    <th className="p-1.5 text-left">Cta. Aux</th>
                    <th className="p-1.5 text-left">Proyecto</th>
                    <th className="p-1.5 text-right">Aj. 2025</th>
                    {model.mesesColumnas.map((m) => (
                      <th key={m} className="p-1.5 text-right">{mesCortos[m]}</th>
                    ))}
                    <th className="p-1.5 text-right">Total {model.anio}</th>
                  </tr>
                </thead>
                <tbody>
                  {model.lamina9.cuentas.slice(0, 9).map((c) => (
                    <tr
                      key={c.cuentaAux}
                      onDoubleClick={() =>
                        abrirExplorador({
                          categoria: 'Materiales Directos',
                          tituloOrigen: `Infraestructura · ${c.cuentaAux} ${c.nombreCorto}`,
                          montoOrigenEsperado: c.montoMes,
                          filtroProyectoCuenta: c.cuentaAux,
                        })
                      }
                      title="Doble clic para ver detalle en Explorador"
                      className="border-b border-slate-100 hover:bg-blue-50/60 cursor-pointer"
                    >
                      <td className="p-1.5 font-mono text-[11px]">{c.cuentaAux}</td>
                      <td className="p-1.5">{c.nombreCorto}</td>
                      <td className="p-1.5 text-right tabular-nums">{fmtVE(c.ajuste2025)}</td>
                      {model.mesesColumnas.map((m) => (
                        <td key={m} className="p-1.5 text-right tabular-nums">{fmtVE(c.porMes[m] || 0)}</td>
                      ))}
                      <td className="p-1.5 text-right font-bold tabular-nums">{fmtVE(c.totalAnio)}</td>
                    </tr>
                  ))}
                  <tr className="bg-slate-200 font-bold">
                    <td className="p-1.5" colSpan={2}>Total</td>
                    <td className="p-1.5 text-right tabular-nums">{fmtVE(model.lamina9.totalAjuste2025)}</td>
                    {model.mesesColumnas.map((m) => (
                      <td key={m} className="p-1.5 text-right tabular-nums">{fmtVE(model.lamina9.totalPorMes[m] || 0)}</td>
                    ))}
                    <td className="p-1.5 text-right tabular-nums">{fmtVE(model.lamina9.totalAnio)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Lámina 10 */}
        {active.numero === 10 && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5">
              <div className="border border-slate-800 border-t-4 border-t-[#002060] p-2.5 text-center">
                <div className="text-[10px] font-bold text-[#002060]">TOTAL {model.mesNombre.toUpperCase()}</div>
                <div className="text-base font-black">{fmtUsd(model.lamina10.totalMesUsd)}</div>
                <div className="text-[10px] text-slate-500">{fmtVar(model.lamina10.variacionPct)}</div>
              </div>
              <div className="border border-slate-800 border-t-4 border-t-[#002060] p-2.5 text-center">
                <div className="text-[10px] font-bold text-[#002060]">TOTAL ACUMULADO {model.anio}</div>
                <div className="text-base font-black">{fmtUsd(model.lamina10.acumuladoAnioUsd)}</div>
              </div>
              <div className="border border-slate-800 border-t-4 border-t-[#002060] p-2.5 text-center">
                <div className="text-[10px] font-bold text-[#002060]">GRÚA DE MAYOR GASTO</div>
                <div className="text-base font-black">
                  {model.lamina10.gruaMayorGasto ? fmtUsd(model.lamina10.gruaMayorGasto.montoMes) : INFORMACION_NO_DISPONIBLE}
                </div>
                <div className="text-[10px] text-slate-500">{model.lamina10.gruaMayorGasto?.nombreCorto || ''}</div>
              </div>
              <div className="border border-slate-800 border-t-4 border-t-[#002060] p-2.5 text-center">
                <div className="text-[10px] font-bold text-[#002060]">GRÚAS ACTIVAS</div>
                <div className="text-base font-black">{fmtVE(model.lamina10.gruasActivas)}</div>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="bg-[#002060] text-white">
                    <th className="p-1.5 text-left">Cta. Aux</th>
                    <th className="p-1.5 text-left">Grúa</th>
                    {model.mesesColumnas.map((m) => (
                      <th key={m} className="p-1.5 text-right">{mesCortos[m]}</th>
                    ))}
                    <th className="p-1.5 text-right">Variación ▲▼ %</th>
                  </tr>
                </thead>
                <tbody>
                  {model.lamina10.detalleVariaciones.map((g) => (
                    <tr
                      key={g.cuentaAux}
                      onDoubleClick={() =>
                        abrirExplorador({
                          categoria: 'Materiales Directos',
                          tituloOrigen: `Grúas · ${g.cuentaAux} ${g.nombreCorto}`,
                          montoOrigenEsperado: g.montoMes,
                          filtroProyectoCuenta: g.cuentaAux,
                        })
                      }
                      title="Doble clic para ver detalle en Explorador"
                      className="border-b border-slate-100 hover:bg-blue-50/60 cursor-pointer"
                    >
                      <td className="p-1.5 font-mono text-[11px]">{g.cuentaAux}</td>
                      <td className="p-1.5">{g.nombreCorto}</td>
                      {model.mesesColumnas.map((m) => (
                        <td key={m} className="p-1.5 text-right tabular-nums">{fmtVE(g.porMes[m] || 0)}</td>
                      ))}
                      <td className="p-1.5 text-right font-bold tabular-nums">{fmtVar(g.variacionPct)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
        {/* Lámina 11: Gastos de Administración */}
        {active.numero === 11 && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="border border-slate-800 border-t-4 border-t-[#002060] p-3 text-center">
                <div className="text-[10px] font-bold text-[#002060]">TOTAL {model.mesNombre.toUpperCase()}</div>
                <div className="text-lg font-black">{fmtUsd(model.lamina11.totalMesUsd)}</div>
                <div className="text-[11px] text-slate-500">{fmtVar(model.lamina11.variacionPct)}</div>
              </div>
              <div className="border border-slate-800 border-t-4 border-t-[#002060] p-3 text-center">
                <div className="text-[10px] font-bold text-[#002060]">TOTAL ACUMULADO {model.anio}</div>
                <div className="text-lg font-black">{fmtUsd(model.lamina11.acumuladoAnioUsd)}</div>
                <div className="text-[11px] text-slate-500">
                  Mat: {fmtUsd(model.lamina11.materialesMesUsd)} | Serv: {fmtUsd(model.lamina11.serviciosMesUsd)}
                </div>
              </div>
              <div className="border border-slate-800 border-t-4 border-t-[#002060] p-3 text-center">
                <div className="text-[10px] font-bold text-[#002060]">CUENTA CON MAYOR GASTO</div>
                <div className="text-lg font-black">
                  {model.lamina11.cuentaMayorGasto
                    ? fmtUsd(model.lamina11.cuentaMayorGasto.montoMes)
                    : INFORMACION_NO_DISPONIBLE}
                </div>
                <div className="text-[11px] text-slate-500">
                  {model.lamina11.cuentaMayorGasto
                    ? `${model.lamina11.cuentaMayorGasto.cuentaAux} · ${model.lamina11.cuentaMayorGasto.nombreCorto}`
                    : ''}
                </div>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="bg-[#002060] text-white">
                    <th className="p-1.5 text-left">Cta. Aux</th>
                    <th className="p-1.5 text-left">Cuenta</th>
                    {model.mesesColumnas.map((m) => (
                      <th key={m} className="p-1.5 text-right">{mesCortos[m]}</th>
                    ))}
                    <th className="p-1.5 text-right">Total {model.anio}</th>
                    <th className="p-1.5 text-right">Var. %</th>
                  </tr>
                </thead>
                <tbody>
                  {model.lamina11.cuentas.slice(0, 9).map((c) => (
                    <tr
                      key={c.cuentaAux}
                      onDoubleClick={() =>
                        abrirExplorador({
                          categoria: 'Materiales Directos',
                          tituloOrigen: `Gastos de Administración · ${c.cuentaAux} ${c.nombreCorto}`,
                          montoOrigenEsperado: c.montoMes,
                          filtroProyectoCuenta: c.cuentaAux,
                        })
                      }
                      title="Doble clic para ver detalle en Explorador"
                      className="border-b border-slate-100 hover:bg-blue-50/60 cursor-pointer"
                    >
                      <td className="p-1.5 font-mono text-[11px]">{c.cuentaAux}</td>
                      <td className="p-1.5">{c.nombreCorto}</td>
                      {model.mesesColumnas.map((m) => (
                        <td key={m} className="p-1.5 text-right tabular-nums">{fmtVE(c.porMes[m] || 0)}</td>
                      ))}
                      <td className="p-1.5 text-right font-bold tabular-nums">{fmtVE(c.totalAnio)}</td>
                      <td className="p-1.5 text-right font-bold tabular-nums">{fmtVar(c.variacionPct)}</td>
                    </tr>
                  ))}
                  <tr className="bg-slate-200 font-bold">
                    <td className="p-1.5" colSpan={2}>Total</td>
                    {model.mesesColumnas.map((m) => (
                      <td key={m} className="p-1.5 text-right tabular-nums">{fmtVE(model.lamina11.totalPorMes[m] || 0)}</td>
                    ))}
                    <td className="p-1.5 text-right tabular-nums">{fmtVE(model.lamina11.totalAnio)}</td>
                    <td className="p-1.5 text-right tabular-nums"></td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* Comentarios editables (guardados en sigma_informes_comentarios con tipo_informe = 'internos') */}
      {active.commentKeys.length > 0 && (
        <div className="space-y-3 pt-2 border-t border-slate-100">
          {active.commentKeys.map((ck) => (
            <div key={ck.key} className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-bold text-slate-700">
                  {ck.label}{soloLectura ? ' (solo lectura)' : ''}
                </label>
                {!soloLectura && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onChangeComentario(ck.key, model.comentariosDefault[ck.key] || INFORMACION_NO_DISPONIBLE)}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-300 bg-white text-[11px] font-semibold text-slate-600 hover:bg-slate-100 cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      Restaurar
                    </button>
                    <button
                      type="button"
                      onClick={() => void onGuardarComentario(ck.key)}
                      disabled={savingCommentKey === ck.key}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#002060] text-white text-[11px] font-semibold hover:bg-[#001744] disabled:opacity-50 cursor-pointer"
                    >
                      {savingCommentKey === ck.key ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <Save className="w-3 h-3" />
                      )}
                      Guardar
                    </button>
                  </div>
                )}
              </div>
              <textarea
                rows={2}
                readOnly={soloLectura}
                value={comentarios[ck.key] ?? model.comentariosDefault[ck.key] ?? ''}
                onChange={(e) => {
                  if (soloLectura) return;
                  onChangeComentario(ck.key, e.target.value);
                }}
                className={`w-full rounded-lg border border-slate-300 px-3 py-2 text-xs ${
                  soloLectura
                    ? 'bg-slate-100/80 text-slate-700 cursor-default'
                    : 'bg-white text-slate-800'
                }`}
              />
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
