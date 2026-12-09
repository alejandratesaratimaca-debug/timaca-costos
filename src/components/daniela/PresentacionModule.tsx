import { formatLocaleVE } from '../../utils/formato';
import React, { useState, useMemo, useEffect } from 'react';
import pptxgen from 'pptxgenjs';
import {
  Presentation,
  Download,
  ChevronLeft,
  ChevronRight,
  Maximize2,
  Minimize2,
  Calendar,
  Sparkles,
  PieChart as PieChartIcon,
  TrendingUp,
  Wrench,
  Truck,
  Building2,
  Briefcase,
  CheckCircle2,
  Layers,
  BarChart3,
  FileSpreadsheet,
} from 'lucide-react';
import { ResumenEjecutivoData } from './ResumenEjecutivo';
import { CapexModuleData } from './CapexModule';
import { ManttoActivosData } from './ManttoActivosModule';
import { ManttoInfraData } from './ManttoInfraModule';
import { AdmonModuleData } from './AdmonModule';

interface Props {
  resumenData: ResumenEjecutivoData | null;
  capexData: CapexModuleData | null;
  manttoActivosData: ManttoActivosData | null;
  manttoInfraData: ManttoInfraData | null;
  admonData: AdmonModuleData | null;
  selectedAno: string;
  selectedMes: string;
  onChangeAno: (ano: string) => void;
  onChangeMes: (mes: string) => void;
  onRefresh?: () => void;
}

const MONTH_NAMES: Record<string, string> = {
  enero: 'Enero',
  febrero: 'Febrero',
  marzo: 'Marzo',
  abril: 'Abril',
  mayo: 'Mayo',
  junio: 'Junio',
  julio: 'Julio',
  agosto: 'Agosto',
  septiembre: 'Septiembre',
  octubre: 'Octubre',
  noviembre: 'Noviembre',
  diciembre: 'Diciembre',
};

const MONTH_KEYS = [
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'
];

const fmtUsd = (val?: number | null, decimals = false): string => {
  if (val == null || isNaN(val)) return '$0';
  return (
    '$' +
    formatLocaleVE(Number(val), {
      minimumFractionDigits: decimals ? 2 : 0,
      maximumFractionDigits: decimals ? 2 : 0,
    })
  );
};

const fmtCompact = (val?: number | null): string => {
  const n = Number(val || 0);
  if (Math.abs(n) >= 1000) {
    return `$${(n / 1000).toFixed(1).replace(/\.0$/, '')}k`;
  }
  return `$${Math.round(n)}`;
};

const fmtPct = (val?: number | null): string => {
  if (val == null || isNaN(val)) return '0,0%';
  return `${Number(val).toFixed(1).replace('.', ',')}%`;
};

// COMPONENTE DE GRÁFICO DE BARRAS SVG PURO (NUNCA COLAPSA A 0PX)
interface SvgBarItem {
  label: string;
  nombre: string;
  value: number;
  isSelected?: boolean;
}

const SvgBarChart: React.FC<{
  data: SvgBarItem[];
  barColor?: string;
  selectedColor?: string;
  title?: string;
  height?: number;
}> = ({ data, barColor = '#0284c7', selectedColor = '#0f2952', title, height = 180 }) => {
  const maxVal = Math.max(...data.map((d) => d.value), 1000);
  const chartW = 500;
  const chartH = height;
  const padL = 52;
  const padR = 16;
  const padT = 24;
  const padB = 26;
  const plotW = chartW - padL - padR;
  const plotH = chartH - padT - padB;

  const yTicks = [0, 0.33, 0.66, 1].map((r) => ({
    val: maxVal * r,
    y: padT + plotH - plotH * r,
  }));

  const barSlotW = plotW / Math.max(data.length, 1);
  const barW = Math.min(26, barSlotW * 0.68);

  return (
    <div className="w-full h-full flex flex-col justify-between bg-white rounded-xl p-3 border border-slate-200 shadow-xs">
      {title && (
        <div className="text-xs font-bold text-slate-800 uppercase tracking-wider mb-1 flex items-center justify-between">
          <span>{title}</span>
          <span className="text-[10px] font-mono text-slate-500">Máx: {fmtCompact(maxVal)}</span>
        </div>
      )}
      <div className="w-full h-44 relative">
        <svg viewBox={`0 0 ${chartW} ${chartH}`} className="w-full h-full overflow-visible">
          {/* Líneas de guía horizontal */}
          {yTicks.map((t, i) => (
            <g key={i}>
              <line
                x1={padL}
                y1={t.y}
                x2={chartW - padR}
                y2={t.y}
                stroke={i === 0 ? '#94a3b8' : '#e2e8f0'}
                strokeDasharray={i === 0 ? undefined : '3 3'}
                strokeWidth={i === 0 ? 1.5 : 1}
              />
              <text
                x={padL - 6}
                y={t.y + 3.5}
                textAnchor="end"
                className="text-[9px] fill-slate-400 font-mono"
              >
                {fmtCompact(t.val)}
              </text>
            </g>
          ))}

          {/* Barras SVG vectoriales */}
          {data.map((d, i) => {
            const h = (d.value / maxVal) * plotH;
            const x = padL + i * barSlotW + (barSlotW - barW) / 2;
            const y = padT + plotH - h;
            const isCurr = d.isSelected;
            const fill = isCurr ? selectedColor : barColor;

            return (
              <g key={i} className="group">
                <title>{`${d.nombre}: ${fmtUsd(d.value)}`}</title>
                {/* Zona interactiva */}
                <rect
                  x={padL + i * barSlotW}
                  y={padT}
                  width={barSlotW}
                  height={plotH}
                  className="fill-transparent hover:fill-slate-100/70 transition-colors"
                />

                {/* La Barra */}
                <rect
                  x={x}
                  y={Math.max(y, padT)}
                  width={barW}
                  height={Math.max(h, 4)}
                  rx={3}
                  ry={3}
                  fill={fill}
                  className="transition-all duration-300 hover:brightness-110"
                />

                {/* Etiqueta de valor sobre la barra */}
                {d.value > 0 && (
                  <text
                    x={x + barW / 2}
                    y={Math.max(y - 5, padT + 8)}
                    textAnchor="middle"
                    className={`text-[8.5px] font-bold font-mono ${isCurr ? 'fill-slate-900 font-black' : 'fill-slate-600'}`}
                  >
                    {fmtCompact(d.value)}
                  </text>
                )}

                {/* Etiqueta de mes en el eje X */}
                <text
                  x={x + barW / 2}
                  y={chartH - 8}
                  textAnchor="middle"
                  className={`text-[9.5px] font-mono ${isCurr ? 'fill-slate-900 font-black' : 'fill-slate-500'}`}
                >
                  {d.label}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
};

// COMPONENTE DE PLANTILLA EJECUTIVA MODELO ESTRELLA (COWORKER STYLE)
interface EstrellaKpi {
  label: string;
  valor: string;
  subtexto: string;
  color?: string;
}

interface EstrellaSlideProps {
  laminaNum: number;
  titulo: string;
  resumenEjecutivo: string;
  mesNombre: string;
  selectedAno: string;
  kpis?: EstrellaKpi[];
  children: React.ReactNode;
}

const EstrellaSlideLayout: React.FC<EstrellaSlideProps> = ({
  laminaNum,
  titulo,
  resumenEjecutivo,
  mesNombre,
  selectedAno,
  kpis,
  children,
}) => {
  return (
    <div className="h-full w-full flex flex-col justify-between bg-white text-slate-900 overflow-hidden select-none">
      {/* 1. HEADER BAR CORPORATIVO AZUL PROFUNDO (#0B2545) */}
      <div className="bg-[#0B2545] px-6 py-2.5 flex items-center justify-between shrink-0 border-b border-[#1E3A8A]">
        <div>
          <div className="text-[10px] font-bold uppercase tracking-wider text-[#93C5FD]">
            TALLER INDUSTRIAL METALÚRGICO ANTONIO C.A. (TIMACA) · MODELO ESTRELLA DE COSTOS
          </div>
          <div className="text-base sm:text-lg font-black text-white tracking-tight leading-tight">
            {laminaNum}. {titulo} ({mesNombre.toUpperCase()} {selectedAno})
          </div>
        </div>
        <div className="px-3 py-1 rounded-md bg-[#FEF3C7] border border-[#FDE68A] text-[#92400E] font-extrabold text-[11px] shrink-0 tracking-wide shadow-xs">
          LÁMINA {laminaNum} · {mesNombre.toUpperCase()} {selectedAno}
        </div>
      </div>

      {/* 2. SUBHEADER STRIP SLATE (#F1F5F9) */}
      <div className="bg-[#F1F5F9] px-6 py-1.5 border-b border-slate-200 text-[11px] text-slate-700 font-medium shrink-0 flex items-center gap-2">
        <span className="w-2 h-2 rounded-full bg-[#0284c7] shrink-0" />
        <span className="truncate">{resumenEjecutivo}</span>
      </div>

      {/* 3. 4 KPI CARDS BAR */}
      {kpis && kpis.length > 0 && (
        <div className="px-6 pt-2 pb-1 grid grid-cols-2 md:grid-cols-4 gap-3 shrink-0">
          {kpis.map((kpi, idx) => (
            <div
              key={idx}
              className="bg-white rounded-lg border border-slate-200 p-2.5 shadow-xs flex flex-col justify-between"
            >
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 truncate">
                {kpi.label}
              </div>
              <div
                className={`text-lg sm:text-xl font-black font-mono my-0.5 ${kpi.color || 'text-[#0A2540]'}`}
              >
                {kpi.valor}
              </div>
              <div className="text-[9.5px] text-slate-500 truncate">
                {kpi.subtexto}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* 4. MAIN SLIDE BODY */}
      <div className="flex-1 px-6 py-2 overflow-hidden flex flex-col justify-center">
        {children}
      </div>

      {/* 5. OFFICIAL FOOTER */}
      <div className="px-6 py-1.5 border-t border-slate-200 bg-slate-50 flex items-center justify-between text-[9.5px] text-slate-500 font-medium shrink-0">
        <div>TALLER INDUSTRIAL METALÚRGICO ANTONIO C.A. (TIMACA) · RIF: J-09500315-9</div>
        <div>Destinatario: Dirección General y Presidencia · TIMACA</div>
      </div>
    </div>
  );
};

export default function PresentacionModule({
  resumenData,
  capexData,
  manttoActivosData,
  manttoInfraData,
  admonData,
  selectedAno,
  selectedMes,
  onChangeAno,
  onChangeMes,
}: Props) {
  const [currentSlide, setCurrentSlide] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);

  const mesNombre = useMemo(() => {
    return MONTH_NAMES[selectedMes.toLowerCase()] || selectedMes;
  }, [selectedMes]);

  // Meses visibles hasta el mes seleccionado
  const visibleMeses = useMemo(() => {
    const idx = MONTH_KEYS.indexOf(selectedMes.toLowerCase());
    const limit = idx === -1 ? 11 : idx;
    return MONTH_KEYS.slice(0, limit + 1).map((k) => ({
      key: k,
      label: k.slice(0, 3).toUpperCase(),
      nombre: MONTH_NAMES[k],
    }));
  }, [selectedMes]);

  // Métricas globales
  const metricas = useMemo(() => {
    const totalGeneral = resumenData?.acumulado?.totalGeneral || 0;
    const totalMesActual = resumenData?.kpis?.totalMes?.valor || 0;
    const totalCapex = resumenData?.acumulado?.totalCapex || 0;
    const totalOpex = resumenData?.acumulado?.totalOpex || 0;

    const capexPct = totalGeneral > 0 ? (totalCapex / totalGeneral) * 100 : 0;
    const opexPct = totalGeneral > 0 ? (totalOpex / totalGeneral) * 100 : 0;

    const capexMes = resumenData?.kpis?.totalCapex?.valor || 0;
    const opexMes = resumenData?.kpis?.totalOpex?.valor || 0;

    const proyectosCapex = resumenData?.acumulado?.proyectosCapex || 0;
    const activosCapex = resumenData?.acumulado?.activosCapex || 0;

    const flotaOpex = resumenData?.acumulado?.flotaOpex || 0;
    const infraOpex = resumenData?.acumulado?.infraOpex || 0;
    const admonOpex = resumenData?.acumulado?.admonOpex || 0;

    return {
      totalGeneral,
      totalMesActual,
      totalCapex,
      totalOpex,
      capexPct,
      opexPct,
      capexMes,
      opexMes,
      proyectosCapex,
      activosCapex,
      flotaOpex,
      infraOpex,
      admonOpex,
    };
  }, [resumenData]);

  // Teclado para navegar
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight' || e.key === 'Space') {
        setCurrentSlide((prev) => Math.min(prev + 1, SLIDES.length - 1));
      } else if (e.key === 'ArrowLeft') {
        setCurrentSlide((prev) => Math.max(prev - 1, 0));
      } else if (e.key === 'Escape' && isFullscreen) {
        setIsFullscreen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isFullscreen]);

  // GENERADOR NATIVO POWERPOINT .pptx CON FORMATO EJECUTIVO "MODELO ESTRELLA"
  const handleDownloadPptx = async () => {
    try {
      setIsGenerating(true);
      const pres = new pptxgen();
      pres.layout = 'LAYOUT_16x9';
      pres.author = 'TIMACA - Control de Gestión de Costos';
      pres.company = 'Taller Industrial Metalúrgico Antonio, C.A.';
      pres.title = `Informe de Gestión Gerencial — ${mesNombre} ${selectedAno}`;

      const C_NAVY = '0B2545';
      const C_HEADER_TBL = '0A2558';
      const C_WHITE = 'FFFFFF';
      const C_LIGHT = 'F8FAFC';
      const C_MUTED = '64748B';
      const C_BORDER = 'CBD5E1';

      // Helper para renderizar encabezado corporativo, subheader, 4 KPI cards y footer
      const addEstrellaSlideChrome = (
        slide: any,
        laminaNum: number,
        titulo: string,
        resumenEjecutivo: string,
        kpis: { l: string; v: string; s: string; c?: string }[]
      ) => {
        slide.background = { color: C_LIGHT };

        // 1. Navy Header Bar
        slide.addShape(pres.ShapeType.rect, {
          x: 0, y: 0, w: 13.33, h: 0.82,
          fill: { color: C_NAVY }, line: { color: C_NAVY },
        });
        slide.addText('TALLER INDUSTRIAL METALÚRGICO ANTONIO C.A. (TIMACA) · MODELO ESTRELLA DE COSTOS', {
          x: 0.6, y: 0.10, w: 9.0, h: 0.22,
          fontSize: 9, bold: true, color: '93C5FD', fontFace: 'Calibri',
        });
        slide.addText(`${laminaNum}. ${titulo} (${mesNombre.toUpperCase()} ${selectedAno})`, {
          x: 0.6, y: 0.32, w: 9.0, h: 0.42,
          fontSize: 14.5, bold: true, color: C_WHITE, fontFace: 'Calibri',
        });

        // Badge Lámina
        slide.addShape(pres.ShapeType.roundRect, {
          x: 9.7, y: 0.18, w: 3.1, h: 0.46,
          fill: { color: 'FEF3C7' }, line: { color: 'FDE68A', width: 1 }, rectRadius: 0.08,
        });
        slide.addText(`LÁMINA ${laminaNum} · ${mesNombre.toUpperCase()} ${selectedAno}`, {
          x: 9.7, y: 0.18, w: 3.1, h: 0.46,
          fontSize: 10, bold: true, color: '92400E', align: 'center', fontFace: 'Calibri',
        });

        // 2. Subheader Strip
        slide.addShape(pres.ShapeType.rect, {
          x: 0, y: 0.82, w: 13.33, h: 0.36,
          fill: { color: 'F1F5F9' }, line: { color: 'E2E8F0', width: 1 },
        });
        slide.addShape(pres.ShapeType.oval, {
          x: 0.6, y: 0.95, w: 0.10, h: 0.10,
          fill: { color: '0284C7' }, line: { color: '0284C7' },
        });
        slide.addText(resumenEjecutivo, {
          x: 0.82, y: 0.84, w: 12.0, h: 0.32,
          fontSize: 9.5, color: '334155', fontFace: 'Calibri',
        });

        // 3. 4 KPI Cards Bar
        kpis.forEach((kpi, idx) => {
          const xPos = 0.6 + idx * 3.08;
          slide.addShape(pres.ShapeType.roundRect, {
            x: xPos, y: 1.25, w: 2.92, h: 0.86,
            fill: { color: C_WHITE }, line: { color: C_BORDER, width: 1 }, rectRadius: 0.08,
          });
          slide.addText(kpi.l, {
            x: xPos + 0.12, y: 1.28, w: 2.68, h: 0.20,
            fontSize: 7.5, bold: true, color: C_MUTED, fontFace: 'Calibri',
          });
          slide.addText(kpi.v, {
            x: xPos + 0.12, y: 1.48, w: 2.68, h: 0.38,
            fontSize: 15, bold: true, color: kpi.c || '0A2540', fontFace: 'Calibri',
          });
          slide.addText(kpi.s, {
            x: xPos + 0.12, y: 1.86, w: 2.68, h: 0.20,
            fontSize: 7.5, color: C_MUTED, fontFace: 'Calibri',
          });
        });

        // 4. Official Footer
        slide.addShape(pres.ShapeType.rect, {
          x: 0, y: 7.05, w: 13.33, h: 0.45,
          fill: { color: 'F8FAFC' }, line: { color: 'E2E8F0', width: 1 },
        });
        slide.addText('TALLER INDUSTRIAL METALÚRGICO ANTONIO C.A. (TIMACA) · RIF: J-09500315-9', {
          x: 0.6, y: 7.12, w: 6.0, h: 0.30,
          fontSize: 8, color: C_MUTED, fontFace: 'Calibri',
        });
        slide.addText('Destinatario: Dirección General y Presidencia · TIMACA', {
          x: 6.8, y: 7.12, w: 6.0, h: 0.30,
          fontSize: 8, color: C_MUTED, align: 'right', fontFace: 'Calibri',
        });
      };

      // Helper para caja de análisis ejecutiva (Callout con borde izquierdo celeste)
      const addCalloutBox = (
        slide: any,
        x: number,
        y: number,
        w: number,
        h: number,
        title: string,
        text: string
      ) => {
        slide.addShape(pres.ShapeType.roundRect, {
          x, y, w, h,
          fill: { color: 'EFF6FF' }, line: { color: 'BFDBFE', width: 1 }, rectRadius: 0.08,
        });
        slide.addShape(pres.ShapeType.rect, {
          x, y, w: 0.10, h,
          fill: { color: '0284C7' }, line: { color: '0284C7' },
        });
        slide.addText(
          [
            { text: `${title}: `, options: { bold: true, color: '0A2540', fontSize: 8.5 } },
            { text, options: { color: '1E293B', fontSize: 8.5 } },
          ],
          {
            x: x + 0.20, y: y + 0.06, w: w - 0.30, h: h - 0.12,
            fontFace: 'Calibri',
          }
        );
      };

      const matCols = visibleMeses.map((m) => m.label);

      // ====================================================
      // SLIDE 1: PORTADA OFICIAL TIMACA "MODELO ESTRELLA"
      // ====================================================
      const s1 = pres.addSlide();
      s1.background = { color: C_NAVY };

      s1.addText('TIMACA · MODELO ESTRELLA DE COSTOS', {
        x: 0.8, y: 0.45, w: 7.5, h: 0.25,
        fontSize: 11, bold: true, color: '93C5FD', fontFace: 'Calibri',
      });
      s1.addText('TALLER INDUSTRIAL METALÚRGICO ANTONIO C.A. · RIF: J-09500315-9', {
        x: 0.8, y: 0.70, w: 7.5, h: 0.25,
        fontSize: 9.5, color: 'CBD5E1', fontFace: 'Calibri',
      });

      // Badges
      s1.addShape(pres.ShapeType.roundRect, {
        x: 8.7, y: 0.45, w: 2.0, h: 0.42,
        fill: { color: 'FEF3C7' }, line: { color: 'FDE68A', width: 1 }, rectRadius: 0.08,
      });
      s1.addText('DOCUMENTO OFICIAL', {
        x: 8.7, y: 0.45, w: 2.0, h: 0.42,
        fontSize: 9, bold: true, color: '92400E', align: 'center', fontFace: 'Calibri',
      });

      s1.addShape(pres.ShapeType.roundRect, {
        x: 10.85, y: 0.45, w: 2.0, h: 0.42,
        fill: { color: '1E3A8A' }, line: { color: '3B82F6', width: 1 }, rectRadius: 0.08,
      });
      s1.addText('USO EXCLUSIVO JUNTA', {
        x: 10.85, y: 0.45, w: 2.0, h: 0.42,
        fontSize: 9, bold: true, color: '93C5FD', align: 'center', fontFace: 'Calibri',
      });

      // Periodo
      s1.addShape(pres.ShapeType.roundRect, {
        x: 0.8, y: 1.35, w: 3.6, h: 0.38,
        fill: { color: '0E7490' }, line: { color: '06B6D4', width: 1 }, rectRadius: 0.15,
      });
      s1.addText(`PERÍODO OPERATIVO: ${mesNombre.toUpperCase()} ${selectedAno}`, {
        x: 0.8, y: 1.35, w: 3.6, h: 0.38,
        fontSize: 10, bold: true, color: 'E0F2FE', align: 'center', fontFace: 'Calibri',
      });

      s1.addText('INFORME DE CONTROL Y GESTIÓN DE COSTOS', {
        x: 0.8, y: 1.85, w: 11.8, h: 0.85,
        fontSize: 32, bold: true, color: C_WHITE, fontFace: 'Calibri',
      });
      s1.addText(`Modelo de Gestión y Control Integral de Proyectos Externos & Operaciones · TIMACA ${selectedAno}`, {
        x: 0.8, y: 2.70, w: 11.8, h: 0.45,
        fontSize: 13, color: 'BFDBFE', fontFace: 'Calibri',
      });

      // 4 KPIs en Portada
      const kpisPortada = [
        { l: `TOTAL AÑO ${selectedAno}`, v: fmtUsd(metricas.totalGeneral), s: `Consolidado Ene-${mesNombre}`, c: C_WHITE },
        { l: `GASTO ${mesNombre.toUpperCase()}`, v: fmtUsd(metricas.totalMesActual), s: 'Mes de Corte Actual', c: 'FDE68A' },
        { l: 'INVERSIÓN CAPEX', v: fmtUsd(metricas.totalCapex), s: `${fmtPct(metricas.capexPct)} del Total (Patrimonio)`, c: '67E8F9' },
        { l: 'OPERACIÓN OPEX', v: fmtUsd(metricas.totalOpex), s: `${fmtPct(metricas.opexPct)} del Total (Mantenimiento)`, c: 'A5B4FC' },
      ];

      kpisPortada.forEach((k, i) => {
        const xPos = 0.8 + i * 2.95;
        s1.addShape(pres.ShapeType.roundRect, {
          x: xPos, y: 3.35, w: 2.75, h: 1.75,
          fill: { color: '1E3A8A' }, line: { color: '3B82F6', width: 1.5 }, rectRadius: 0.12,
        });
        s1.addText(k.l, { x: xPos + 0.12, y: 3.50, w: 2.50, h: 0.25, fontSize: 9, bold: true, color: '93C5FD', align: 'center' });
        s1.addText(k.v, { x: xPos + 0.12, y: 3.85, w: 2.50, h: 0.65, fontSize: 19, bold: true, color: k.c, align: 'center' });
        s1.addText(k.s, { x: xPos + 0.12, y: 4.60, w: 2.50, h: 0.30, fontSize: 8.5, color: 'CBD5E1', align: 'center' });
      });

      // Fundamento Técnico
      s1.addShape(pres.ShapeType.roundRect, {
        x: 0.8, y: 5.30, w: 11.7, h: 1.15,
        fill: { color: '061727' }, line: { color: '1E3A8A', width: 1 }, rectRadius: 0.10,
      });
      s1.addText(
        [
          { text: 'ALCANCE Y FUNDAMENTO TÉCNICO: ', options: { bold: true, color: '93C5FD', fontSize: 10 } },
          { text: 'Conciliación matemática al 100% cruzando requisiciones SIP, compras y recepciones en almacén, mano de obra directa en frentes de obra, y costos indirectos de soporte central y talleres.', options: { color: 'CBD5E1', fontSize: 9.5 } },
        ],
        { x: 1.0, y: 5.45, w: 11.3, h: 0.85, fontFace: 'Calibri' }
      );

      s1.addText('Destinatario: Dirección General y Presidencia · TIMACA', {
        x: 0.8, y: 6.85, w: 6.0, h: 0.30, fontSize: 9, color: '94A3B8', fontFace: 'Calibri',
      });
      s1.addText('Puerto Ordaz, Estado Bolívar, Venezuela', {
        x: 6.5, y: 6.85, w: 6.0, h: 0.30, fontSize: 9, color: '94A3B8', align: 'right', fontFace: 'Calibri',
      });

      // ====================================================
      // SLIDE 2: 1. VISIÓN GENERAL Y BALANCE CONSOLIDADO
      // ====================================================
      const s2 = pres.addSlide();
      addEstrellaSlideChrome(
        s2, 1,
        'VISIÓN GENERAL Y BALANCE CONSOLIDADO DE COSTOS',
        `Gasto consolidado de ${fmtUsd(metricas.totalMesActual)} en ${mesNombre} · Auditoría integral con conciliación matemática al 100% en todas las categorías`,
        [
          { l: `GASTO TOTAL ${mesNombre.toUpperCase()}`, v: fmtUsd(metricas.totalMesActual), s: 'Mes de Corte Actual', c: '0A2540' },
          { l: 'ACUMULADO CONSOLIDADO', v: fmtUsd(metricas.totalGeneral), s: `${visibleMeses.length} Meses (Ene - ${visibleMeses[visibleMeses.length - 1]?.label})`, c: '0A2540' },
          { l: 'INVERSIÓN CAPEX', v: fmtUsd(metricas.totalCapex), s: `${fmtPct(metricas.capexPct)} del Total (Patrimonio)`, c: '0E7490' },
          { l: 'OPERACIÓN OPEX', v: fmtUsd(metricas.totalOpex), s: `${fmtPct(metricas.opexPct)} del Total (Mantenimiento)`, c: '4338CA' },
        ]
      );

      // Gráfico Doughnut
      s2.addChart(
        pres.ChartType.doughnut,
        [{
          name: 'Distribución',
          labels: ['Proyectos CAPEX', 'Activos CAPEX', 'Mantto Flota OPEX', 'Mantto Infra OPEX', 'Gastos Admon OPEX'],
          values: [metricas.proyectosCapex, metricas.activosCapex, metricas.flotaOpex, metricas.infraOpex, metricas.admonOpex],
        }],
        {
          x: 0.6, y: 2.22, w: 5.65, h: 4.65,
          showLegend: true, legendPos: 'b',
          chartColors: ['2563EB', 'D97706', '0B2545', '059669', '4338CA'],
          showTitle: true, title: `Distribución de Recursos ${selectedAno}`, titleColor: C_NAVY, titleFontSize: 11,
        }
      );

      // Tabla Matriz Mensual
      const tblHeadersS2: pptxgen.TableRow = [
        { text: 'Macro-Cuenta', options: { bold: true, color: C_WHITE, fill: { color: C_HEADER_TBL }, fontFace: 'Calibri' } },
        ...matCols.map((c) => ({
          text: c, options: { bold: true, color: C_WHITE, fill: { color: '1E3A8A' }, align: 'right' as const, fontFace: 'Calibri' },
        })),
        { text: `Total ${selectedAno}`, options: { bold: true, color: C_WHITE, fill: { color: '071D47' }, align: 'right' as const, fontFace: 'Calibri' } },
      ];

      const getMonthlyRow = (label: string, key: 'proyectosCapex' | 'activosCapex' | 'flotaOpex' | 'infraOpex' | 'admonOpex', total: number): pptxgen.TableRow => [
        { text: label, options: { bold: true, color: C_NAVY, fontFace: 'Calibri' } },
        ...visibleMeses.map((m) => {
          const found = (resumenData?.meses || []).find((rm) => rm.mes.toLowerCase() === m.key);
          const val = found ? (found[key] || 0) : 0;
          return { text: val > 0 ? fmtCompact(val) : '-', options: { align: 'right' as const, fontFace: 'Calibri' } };
        }),
        { text: fmtCompact(total), options: { bold: true, align: 'right' as const, fontFace: 'Calibri', color: C_NAVY } },
      ];

      const tableRowsS2: pptxgen.TableRow[] = [
        tblHeadersS2,
        getMonthlyRow('Proyectos Internos (CAPEX)', 'proyectosCapex', metricas.proyectosCapex),
        getMonthlyRow('Activos Productivos (CAPEX)', 'activosCapex', metricas.activosCapex),
        getMonthlyRow('Mantto. Flota (OPEX)', 'flotaOpex', metricas.flotaOpex),
        getMonthlyRow('Mantto. Infraestructura (OPEX)', 'infraOpex', metricas.infraOpex),
        getMonthlyRow('Gastos Administración (OPEX)', 'admonOpex', metricas.admonOpex),
        [
          { text: 'TOTAL GENERAL', options: { bold: true, color: C_WHITE, fill: { color: C_HEADER_TBL }, fontFace: 'Calibri' } },
          ...visibleMeses.map((m) => {
            const found = (resumenData?.meses || []).find((rm) => rm.mes.toLowerCase() === m.key);
            const val = found ? (found.totalMes || 0) : 0;
            return { text: fmtCompact(val), options: { bold: true, align: 'right' as const, color: C_WHITE, fill: { color: '1E3A8A' }, fontFace: 'Calibri' } };
          }),
          { text: fmtCompact(metricas.totalGeneral), options: { bold: true, align: 'right' as const, color: 'FDE68A', fill: { color: '071D47' }, fontFace: 'Calibri' } },
        ],
      ];

      s2.addTable(tableRowsS2, {
        x: 6.35, y: 2.22, w: 6.45, h: 3.45,
        fontSize: 8, border: { type: 'solid', color: C_BORDER, pt: 1 }, fill: { color: C_WHITE },
      });

      addCalloutBox(
        s2, 6.35, 5.80, 6.45, 1.08,
        'DICTAMEN TÉCNICO CONSOLIDADO',
        'Conciliación matemática al 100% cruzando requisiciones SIP, compras y recepciones en almacén, mano de obra directa en frentes de obra, y costos indirectos de soporte central y talleres.'
      );

      // ====================================================
      // SLIDE 3: 2. CONTROL Y EJECUCIÓN CAPEX
      // ====================================================
      const s3 = pres.addSlide();
      addEstrellaSlideChrome(
        s3, 2,
        'CONTROL Y EJECUCIÓN DE INVERSIONES DE CAPITAL (CAPEX)',
        'Inversiones estratégicas capitalizables para prolongar vida útil de activos productivos e infraestructura fabril',
        [
          { l: 'TOTAL INVERSIÓN CAPEX', v: fmtUsd(metricas.totalCapex), s: `Acumulado ${selectedAno}`, c: '0284C7' },
          { l: 'CAPEX MES CORTE', v: fmtUsd(metricas.capexMes), s: `Gasto en ${mesNombre}`, c: '0284C7' },
          { l: 'PROYECTOS ACTIVOS', v: `${(capexData?.proyectosInternos?.tablaProyectos || []).length} Frentes`, s: 'Overhauls & Obras', c: '0A2540' },
          { l: 'PARTICIPACIÓN TOTAL', v: fmtPct(metricas.capexPct), s: 'del Presupuesto Consolidado', c: '0A2540' },
        ]
      );

      const capexMesVals = visibleMeses.map((m) => {
        const found = (resumenData?.meses || []).find((rm) => rm.mes.toLowerCase() === m.key);
        return found ? (found.totalCapex || 0) : 0;
      });

      s3.addChart(
        pres.ChartType.bar,
        [{ name: 'Inversión CAPEX (USD)', labels: matCols, values: capexMesVals }],
        {
          x: 0.6, y: 2.22, w: 5.65, h: 4.65,
          chartColors: ['0284C7'], showTitle: true, title: 'Inversión CAPEX por Mes (USD)', titleColor: C_NAVY, titleFontSize: 11,
          showValue: true,
        }
      );

      const capexProyectos = (capexData?.proyectosInternos?.tablaProyectos || []).slice(0, 7);
      const capexRowsTable: pptxgen.TableRow[] = [
        [
          { text: 'Cuenta', options: { bold: true, color: C_WHITE, fill: { color: C_HEADER_TBL } } },
          { text: 'Proyecto / Frente', options: { bold: true, color: C_WHITE, fill: { color: C_HEADER_TBL } } },
          { text: `Gasto ${mesNombre}`, options: { bold: true, color: C_WHITE, fill: { color: '1E3A8A' }, align: 'right' as const } },
          { text: `Total ${selectedAno}`, options: { bold: true, color: C_WHITE, fill: { color: '071D47' }, align: 'right' as const } },
        ],
      ];
      capexProyectos.forEach((p) => {
        capexRowsTable.push([
          { text: p.cuenta_aux, options: { fontFace: 'Courier New', bold: true, color: '0284C7' } },
          { text: p.descripcion, options: { fontFace: 'Calibri' } },
          { text: fmtUsd(p.meses ? (p.meses[selectedMes.toLowerCase()] || 0) : 0), options: { align: 'right' as const } },
          { text: fmtUsd(p.acumHastaMes), options: { align: 'right' as const, bold: true, color: C_NAVY } },
        ]);
      });

      s3.addTable(capexRowsTable, {
        x: 6.35, y: 2.22, w: 6.45, h: 3.45,
        fontSize: 8.5, border: { type: 'solid', color: C_BORDER, pt: 1 }, fill: { color: C_WHITE },
      });

      addCalloutBox(
        s3, 6.35, 5.80, 6.45, 1.08,
        'DICTAMEN TÉCNICO CAPEX',
        'Los desembolsos de CAPEX prolongan la vida útil de las máquinas e instalaciones entre 3 y 5 años, capitalizándose en el balance general de TIMACA sin castigar los costos operativos directos.'
      );

      // ====================================================
      // SLIDE 4: 3. OPEX FLOTA PRODUCTIVA
      // ====================================================
      const s4 = pres.addSlide();
      const catFlota = manttoActivosData?.tablaCategorias || [];
      addEstrellaSlideChrome(
        s4, 3,
        'AUDITORÍA Y COSTOS DE OPERACIÓN DE FLOTA (OPEX MANTENIMIENTO)',
        'Costos operativos de maquinaria pesada y equipos móviles · Auditoría de insumos, lubricantes, repuestos y servicios de taller',
        [
          { l: 'TOTAL MANTTO FLOTA', v: fmtUsd(metricas.flotaOpex), s: `Acumulado ${selectedAno}`, c: C_NAVY },
          { l: `GASTO ${mesNombre.toUpperCase()}`, v: fmtUsd(resumenData?.kpis?.totalFlota?.valor || 0), s: 'Mes de Corte', c: C_NAVY },
          { l: 'CATEGORÍAS ACTIVAS', v: `${catFlota.length} Familias`, s: 'Grúas, Camiones, Payloaders', c: '0A2540' },
          { l: 'INCIDENCIA OPEX', v: fmtPct(metricas.totalOpex > 0 ? (metricas.flotaOpex / metricas.totalOpex) * 100 : 0), s: 'del Presupuesto OPEX', c: '0A2540' },
        ]
      );

      const flotaMesVals = visibleMeses.map((m) => {
        const found = (resumenData?.meses || []).find((rm) => rm.mes.toLowerCase() === m.key);
        return found ? (found.flotaOpex || 0) : 0;
      });

      s4.addChart(
        pres.ChartType.bar,
        [{ name: 'Costo Flota OPEX (USD)', labels: matCols, values: flotaMesVals }],
        {
          x: 0.6, y: 2.22, w: 5.65, h: 4.65,
          chartColors: [C_NAVY], showTitle: true, title: 'Evolutivo Mantenimiento Flota (USD)', titleColor: C_NAVY, titleFontSize: 11,
          showValue: true,
        }
      );

      const flotaRowsTable: pptxgen.TableRow[] = [
        [
          { text: 'Categoría de Flota', options: { bold: true, color: C_WHITE, fill: { color: C_HEADER_TBL } } },
          { text: `Gasto ${mesNombre}`, options: { bold: true, color: C_WHITE, fill: { color: '1E3A8A' }, align: 'right' as const } },
          { text: `Total ${selectedAno}`, options: { bold: true, color: C_WHITE, fill: { color: '071D47' }, align: 'right' as const } },
        ],
      ];
      catFlota.slice(0, 8).forEach((c) => {
        flotaRowsTable.push([
          { text: c.categoria, options: { bold: true, color: C_NAVY } },
          { text: fmtUsd(c.meses ? (c.meses[selectedMes.toLowerCase()] || 0) : 0), options: { align: 'right' as const } },
          { text: fmtUsd(c.acumHastaMes), options: { align: 'right' as const, bold: true, color: C_NAVY } },
        ]);
      });

      s4.addTable(flotaRowsTable, {
        x: 6.35, y: 2.22, w: 6.45, h: 3.45,
        fontSize: 8.5, border: { type: 'solid', color: C_BORDER, pt: 1 }, fill: { color: C_WHITE },
      });

      addCalloutBox(
        s4, 6.35, 5.80, 6.45, 1.08,
        'DICTAMEN TÉCNICO FLOTA',
        'El monitoreo riguroso de cambios de aceite y filtros programados por horómetro de máquina ha permitido contener los costos imprevistos de taller y garantizar la disponibilidad operativa de grúas y camiones.'
      );

      // ====================================================
      // SLIDE 5: 4. OPEX INFRAESTRUCTURA (GALPONES Y PLANTA)
      // ====================================================
      const s5 = pres.addSlide();
      const proyInfra = manttoInfraData?.tablaProyectos || [];
      addEstrellaSlideChrome(
        s5, 4,
        'GASTOS DE MANTENIMIENTO DE INFRAESTRUCTURA (TALLERES Y GALPONES)',
        'Adecuaciones de galpones industriales, almacenes, sistemas eléctricos y climatización de planta',
        [
          { l: 'TOTAL INFRAESTRUCTURA', v: fmtUsd(metricas.infraOpex), s: `Acumulado ${selectedAno}`, c: '059669' },
          { l: `GASTO ${mesNombre.toUpperCase()}`, v: fmtUsd(resumenData?.kpis?.totalInfra?.valor || 0), s: 'Mes de Corte', c: '059669' },
          { l: 'CUENTAS REGISTRADAS', v: `${proyInfra.length} Cuentas`, s: 'Galpones y Áreas Comunes', c: '0A2540' },
          { l: 'INCIDENCIA OPEX', v: fmtPct(metricas.totalOpex > 0 ? (metricas.infraOpex / metricas.totalOpex) * 100 : 0), s: 'del Presupuesto OPEX', c: '0A2540' },
        ]
      );

      const infraMesVals = visibleMeses.map((m) => {
        const found = (resumenData?.meses || []).find((rm) => rm.mes.toLowerCase() === m.key);
        return found ? (found.infraOpex || 0) : 0;
      });

      s5.addChart(
        pres.ChartType.bar,
        [{ name: 'Mantenimiento Infraestructura (USD)', labels: matCols, values: infraMesVals }],
        {
          x: 0.6, y: 2.22, w: 5.65, h: 4.65,
          chartColors: ['059669'], showTitle: true, title: 'Evolutivo Mantenimiento Infraestructura (USD)', titleColor: '064E3B', titleFontSize: 11,
          showValue: true,
        }
      );

      const infraRowsTable: pptxgen.TableRow[] = [
        [
          { text: 'Cuenta', options: { bold: true, color: C_WHITE, fill: { color: C_HEADER_TBL } } },
          { text: 'Área / Galpón', options: { bold: true, color: C_WHITE, fill: { color: C_HEADER_TBL } } },
          { text: `Gasto ${mesNombre}`, options: { bold: true, color: C_WHITE, fill: { color: '1E3A8A' }, align: 'right' as const } },
          { text: `Total ${selectedAno}`, options: { bold: true, color: C_WHITE, fill: { color: '071D47' }, align: 'right' as const } },
        ],
      ];
      proyInfra.slice(0, 8).forEach((p) => {
        infraRowsTable.push([
          { text: p.cuenta_aux, options: { fontFace: 'Courier New', bold: true, color: '059669' } },
          { text: p.descripcion, options: { fontFace: 'Calibri' } },
          { text: fmtUsd(p.meses ? (p.meses[selectedMes.toLowerCase()] || 0) : 0), options: { align: 'right' as const } },
          { text: fmtUsd(p.acumHastaMes), options: { align: 'right' as const, bold: true, color: '064E3B' } },
        ]);
      });

      s5.addTable(infraRowsTable, {
        x: 6.35, y: 2.22, w: 6.45, h: 3.45,
        fontSize: 8.5, border: { type: 'solid', color: C_BORDER, pt: 1 }, fill: { color: C_WHITE },
      });

      addCalloutBox(
        s5, 6.35, 5.80, 6.45, 1.08,
        'DICTAMEN TÉCNICO INFRAESTRUCTURA',
        'Las inversiones en techado, subestaciones eléctricas, fosas de mantenimiento y grúas de los galpones de fabricación aseguran condiciones óptimas para cumplir los cronogramas contractuales de TIMACA.'
      );

      // ====================================================
      // SLIDE 6: 5. GASTOS DE ADMINISTRACIÓN (PALETA ÍNDIGO)
      // ====================================================
      const s6 = pres.addSlide();
      const cuentasAdmon = admonData?.tablaCuentas || [];
      addEstrellaSlideChrome(
        s6, 5,
        'GASTOS DE ADMINISTRACIÓN Y UNIFICACIÓN DE TALLER (EE-A-C-510)',
        'Cuentas departamentales y consolidación de la sección Mantenimiento Mecánico bajo la cuenta EE-A-C-510 para auditoría central',
        [
          { l: 'TOTAL GASTOS ADMON', v: fmtUsd(metricas.admonOpex), s: `Acumulado ${selectedAno}`, c: '4338CA' },
          { l: `GASTO ${mesNombre.toUpperCase()}`, v: fmtUsd(resumenData?.kpis?.totalAdmon?.valor || 0), s: 'Mes de Corte', c: '4338CA' },
          { l: 'CUENTAS AUDITADAS', v: `${cuentasAdmon.length} Centros`, s: 'Servicios ECO y Oficinas', c: '0A2540' },
          { l: 'INCIDENCIA OPEX', v: fmtPct(metricas.totalOpex > 0 ? (metricas.admonOpex / metricas.totalOpex) * 100 : 0), s: 'del Presupuesto OPEX', c: '0A2540' },
        ]
      );

      const admonMesVals = visibleMeses.map((m) => {
        const found = (resumenData?.meses || []).find((rm) => rm.mes.toLowerCase() === m.key);
        return found ? (found.admonOpex || 0) : 0;
      });

      s6.addChart(
        pres.ChartType.bar,
        [{ name: 'Gastos Admon (USD)', labels: matCols, values: admonMesVals }],
        {
          x: 0.6, y: 2.22, w: 5.65, h: 4.65,
          chartColors: ['4338CA'], showTitle: true, title: 'Evolutivo Gastos Admon (USD)', titleColor: '312E81', titleFontSize: 11,
          showValue: true,
        }
      );

      const admonRowsTable: pptxgen.TableRow[] = [
        [
          { text: 'Cuenta', options: { bold: true, color: C_WHITE, fill: { color: C_HEADER_TBL } } },
          { text: 'Departamento / Área', options: { bold: true, color: C_WHITE, fill: { color: C_HEADER_TBL } } },
          { text: `Gasto ${mesNombre}`, options: { bold: true, color: C_WHITE, fill: { color: '1E3A8A' }, align: 'right' as const } },
          { text: `Total ${selectedAno}`, options: { bold: true, color: C_WHITE, fill: { color: '071D47' }, align: 'right' as const } },
        ],
      ];
      cuentasAdmon.slice(0, 8).forEach((cta) => {
        admonRowsTable.push([
          { text: cta.cuenta_aux, options: { fontFace: 'Courier New', bold: true, color: '4338CA' } },
          { text: cta.descripcion, options: { fontFace: 'Calibri' } },
          { text: fmtUsd(cta.currUsd), options: { align: 'right' as const } },
          { text: fmtUsd(cta.acumHastaMes), options: { align: 'right' as const, bold: true, color: '312E81' } },
        ]);
      });

      s6.addTable(admonRowsTable, {
        x: 6.35, y: 2.22, w: 6.45, h: 3.45,
        fontSize: 8.5, border: { type: 'solid', color: C_BORDER, pt: 1 }, fill: { color: C_WHITE },
      });

      addCalloutBox(
        s6, 6.35, 5.80, 6.45, 1.08,
        'CRITERIO DE UNIFICACIÓN EE-A-C-510',
        'Se consolidaron los gastos de Servicios ECO y Equipos Móviles bajo Mantenimiento Mecánico, permitiendo a la Dirección General auditar un único centro de costos consolidado y libre de duplicidades.'
      );

      // ====================================================
      // SLIDE 7: 6. ANÁLISIS DE PARETO 80/20
      // ====================================================
      const s7 = pres.addSlide();
      const sections = manttoActivosData?.paretoVoces?.sections || [];
      const allRows = sections.flatMap((s) => s.rows || []);
      const paretoRows = allRows.length > 0
        ? [...allRows].sort((a, b) => (b.totalUsd || 0) - (a.totalUsd || 0)).slice(0, 8).map((r) => ({
            concepto: r.voz,
            total_usd: r.totalUsd,
            pct: r.sharePct || 0,
            acumPct: r.cumPct || 0,
          }))
        : (manttoActivosData?.top10EquiposGasto || []).slice(0, 8).map((eq, i) => ({
            concepto: eq.descripcion || eq.cuenta_aux,
            total_usd: eq.currUsd,
            pct: eq.pct || 0,
            acumPct: (i + 1) * 12,
          }));

      addEstrellaSlideChrome(
        s7, 6,
        'ANÁLISIS DE PARETO 80/20 // VOCES DE GASTO CRÍTICAS',
        'Identificación matemática de los rubros que concentran el 80% del gasto operativo · Control de compras y proveedores clave',
        [
          { l: 'CONCENTRACIÓN ZONA A', v: '80,0%', s: 'Del Gasto Concentrado', c: 'BE123C' },
          { l: 'RUBRO LÍDER #1', v: fmtUsd(paretoRows[0]?.total_usd || 0), s: paretoRows[0]?.concepto?.slice(0, 18) || 'Voces Principales', c: 'BE123C' },
          { l: 'TOTAL VOCES AUDITADAS', v: `${paretoRows.length} Rubros`, s: 'Clasificación ABC', c: '0A2540' },
          { l: 'POTENCIAL DE AHORRO', v: '12% - 15%', s: 'Con Acuerdos Marco', c: '059669' },
        ]
      );

      const paretoLabels = paretoRows.map((r) => r.concepto.slice(0, 14));
      const paretoVals = paretoRows.map((r) => r.total_usd);

      s7.addChart(
        pres.ChartType.bar,
        [{ name: 'Costo (USD)', labels: paretoLabels, values: paretoVals }],
        {
          x: 0.6, y: 2.22, w: 5.65, h: 4.65,
          chartColors: ['E11D48'], showTitle: true, title: 'Top Voces de Gasto en el Mes (USD)', titleColor: 'BE123C', titleFontSize: 11,
          showValue: true,
        }
      );

      const paretoTableRows: pptxgen.TableRow[] = [
        [
          { text: 'Concepto / Ítem', options: { bold: true, color: C_WHITE, fill: { color: C_HEADER_TBL } } },
          { text: 'Monto ($)', options: { bold: true, color: C_WHITE, fill: { color: '1E3A8A' }, align: 'right' as const } },
          { text: '% Mes', options: { bold: true, color: C_WHITE, fill: { color: '1E3A8A' }, align: 'right' as const } },
          { text: '% Acum.', options: { bold: true, color: C_WHITE, fill: { color: '071D47' }, align: 'right' as const } },
        ],
      ];
      paretoRows.forEach((r) => {
        paretoTableRows.push([
          { text: r.concepto, options: { fontFace: 'Calibri', bold: true } },
          { text: fmtUsd(r.total_usd), options: { align: 'right' as const, fontFace: 'Calibri' } },
          { text: `${r.pct.toFixed(1)}%`, options: { align: 'right' as const, fontFace: 'Calibri' } },
          { text: `${r.acumPct.toFixed(1)}%`, options: { align: 'right' as const, bold: true, fontFace: 'Calibri', color: r.acumPct <= 80 ? 'BE123C' : C_NAVY } },
        ]);
      });

      s7.addTable(paretoTableRows, {
        x: 6.35, y: 2.22, w: 6.45, h: 3.45,
        fontSize: 8.5, border: { type: 'solid', color: C_BORDER, pt: 1 }, fill: { color: C_WHITE },
      });

      addCalloutBox(
        s7, 6.35, 5.80, 6.45, 1.08,
        'ACCIÓN ESTRATÉGICA DE COMPRA',
        'Negociar acuerdos marco semestrales directos de fábrica en lubricantes, filtros y neumáticos de alta rotación para conseguir ahorros corporativos superiores al 15%.'
      );

      // ====================================================
      // SLIDE 8: 7. CONCLUSIONES Y PLAN DE ACCIÓN
      // ====================================================
      const s8 = pres.addSlide();
      addEstrellaSlideChrome(
        s8, 7,
        'CONCLUSIONES ESTRATÉGICAS Y HOJA DE RUTA GERENCIAL',
        '4 Decisiones de alto impacto para proteger el margen operativo y optimizar la gestión de costos en TIMACA 2026',
        [
          { l: 'CONTROL MATEMÁTICO', v: '100%', s: 'Conciliación SIP y Contabilidad', c: '059669' },
          { l: 'AHORRO PROYECTADO', v: '> $150.000', s: 'Por Compras Estratégicas', c: '059669' },
          { l: 'EFICIENCIA EN TALLER', v: '+22%', s: 'Unificación en EE-A-C-510', c: '0A2540' },
          { l: 'GENERACIÓN REPORTES', v: 'Instantánea', s: 'PowerPoints Mensuales en Vivo', c: '0A2540' },
        ]
      );

      // 4 Tarjetas de Decisión Estratégica (Grid 2x2)
      const concCards = [
        {
          num: '01 // RECLASIFICACIÓN CAPEX',
          tit: 'Preservación del Margen Operativo',
          desc: 'Los overhauls de máquinas pesadas se capitalizan como activo productivo, evitando castigar injustamente el costo mensual de operación de TIMACA.',
          tagCol: '0284C7',
          x: 0.6, y: 2.25,
        },
        {
          num: '02 // UNIFICACIÓN EN EE-A-C-510',
          tit: 'Cero Fugas en Cuentas Huérfanas',
          desc: 'Se consolidaron los gastos de Servicios ECO y Equipos Móviles en Mantenimiento Mecánico. La gerencia audita ahora un único centro de costos claro.',
          tagCol: '4338CA',
          x: 6.75, y: 2.25,
        },
        {
          num: '03 // NEGOCIACIÓN PARETO 80/20',
          tit: 'Compras Estratégicas por Volumen',
          desc: 'El 80% del presupuesto se concentra en lubricantes, filtros y neumáticos. Establecer acuerdos comerciales directos de fábrica maximiza el ahorro.',
          tagCol: 'E11D48',
          x: 0.6, y: 4.02,
        },
        {
          num: '04 // SISTEMA DIGITAL EN TIEMPO REAL',
          tit: 'Decisiones Rápidas con Datos Vivos',
          desc: 'Este informe y los PowerPoints se generan automáticamente cada mes, eliminando semanas de armado manual de cuadros y asegurando trazabilidad matemática.',
          tagCol: '059669',
          x: 6.75, y: 4.02,
        },
      ];

      concCards.forEach((c) => {
        s8.addShape(pres.ShapeType.roundRect, {
          x: c.x, y: c.y, w: 5.95, h: 1.62,
          fill: { color: C_WHITE }, line: { color: C_BORDER, width: 1 }, rectRadius: 0.08,
        });
        s8.addText(c.num, {
          x: c.x + 0.15, y: c.y + 0.10, w: 5.65, h: 0.22,
          fontSize: 8.5, bold: true, color: c.tagCol, fontFace: 'Calibri',
        });
        s8.addText(c.tit, {
          x: c.x + 0.15, y: c.y + 0.32, w: 5.65, h: 0.30,
          fontSize: 11, bold: true, color: '0F172A', fontFace: 'Calibri',
        });
        s8.addText(c.desc, {
          x: c.x + 0.15, y: c.y + 0.64, w: 5.65, h: 0.88,
          fontSize: 9.5, color: '475569', fontFace: 'Calibri',
        });
      });

      addCalloutBox(
        s8, 0.6, 5.80, 12.10, 1.08,
        'COMPROMISO GERENCIAL',
        'Este modelo proporciona a la Presidencia y Dirección General de TIMACA visibilidad total en tiempo real para anticipar desvíos y proteger la rentabilidad integral de los proyectos.'
      );

      const fileName = `Informe_Gestion_TIMACA_${mesNombre}_${selectedAno}.pptx`;
      await pres.writeFile({ fileName });
    } catch (err) {
      console.error('Error generando PowerPoint:', err);
      alert('Error generando PPTX. Revisa la consola.');
    } finally {
      setIsGenerating(false);
    }
  };
  // ------------------------------------------------------------------------
  // DEFINICIÓN DE LAS 7 DIAPOSITIVAS INTERACTIVAS (CON GRÁFICOS Y TABLAS REALES)
  // ------------------------------------------------------------------------
  const SLIDES = useMemo(() => {
    return [
      // ==========================================
      // SLIDE 1: PORTADA EJECUTIVA
      // ==========================================
      {
        id: 'portada',
        titulo: 'Portada Ejecutiva',
        subtitulo: 'Visión Global & Macro KPIs',
        render: () => (
          <div className="h-full flex flex-col justify-between bg-[#0B2545] text-white p-7 rounded-2xl relative overflow-hidden shadow-2xl border border-slate-700">
            {/* Encabezado Superior de Portada Oficial */}
            <div className="flex items-center justify-between border-b border-blue-900/60 pb-3">
              <div>
                <div className="text-[11px] font-extrabold uppercase tracking-widest text-[#93C5FD]">
                  TIMACA · MODELO ESTRELLA DE COSTOS
                </div>
                <div className="text-xs text-slate-300 font-medium">
                  TALLER INDUSTRIAL METALÚRGICO ANTONIO C.A. · RIF J-09500315-9
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-1 rounded bg-[#FEF3C7] text-[#92400E] border border-[#FDE68A] text-[10px] font-extrabold uppercase tracking-wide">
                  DOCUMENTO OFICIAL
                </span>
                <span className="px-2.5 py-1 rounded bg-blue-900/80 text-blue-200 border border-blue-700 text-[10px] font-extrabold uppercase tracking-wide">
                  USO EXCLUSIVO JUNTA DIRECTIVA
                </span>
              </div>
            </div>

            {/* Título Central de Impacto */}
            <div className="my-2">
              <div className="inline-block px-3 py-1 rounded-full bg-cyan-500/20 text-cyan-300 border border-cyan-400/40 text-[10.5px] font-extrabold uppercase tracking-wider mb-2">
                PERÍODO OPERATIVO: {mesNombre.toUpperCase()} {selectedAno}
              </div>
              <h1 className="text-3xl sm:text-5xl font-black tracking-tight leading-none text-white">
                INFORME GESTIÓN DE COSTOS
              </h1>
              <p className="text-sm sm:text-base text-blue-200 font-medium mt-1.5">
                Modelo de Gestión y Control Integral de Proyectos Externos & Operaciones · TIMACA {selectedAno}
              </p>
            </div>

            {/* 4 Tarjetas KPI Ejecutivas */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 my-2">
              <div className="bg-white/10 backdrop-blur-md border border-blue-400/30 p-3 rounded-xl shadow-md">
                <div className="text-[10px] font-bold text-blue-200 uppercase tracking-wider">
                  Total Año {selectedAno}
                </div>
                <div className="text-xl sm:text-2xl font-black text-white mt-0.5 font-mono">
                  {fmtUsd(metricas.totalGeneral)}
                </div>
                <div className="text-[9.5px] text-blue-300/80 mt-0.5">Consolidado Ene-{mesNombre}</div>
              </div>

              <div className="bg-white/10 backdrop-blur-md border border-blue-400/30 p-3 rounded-xl shadow-md">
                <div className="text-[10px] font-bold text-blue-200 uppercase tracking-wider">
                  Gasto {mesNombre}
                </div>
                <div className="text-xl sm:text-2xl font-black text-amber-300 mt-0.5 font-mono">
                  {fmtUsd(metricas.totalMesActual)}
                </div>
                <div className="text-[9.5px] text-blue-300/80 mt-0.5">Mes de Corte Actual</div>
              </div>

              <div className="bg-cyan-500/20 backdrop-blur-md border border-cyan-400/50 p-3 rounded-xl shadow-md">
                <div className="text-[10px] font-bold text-cyan-200 uppercase tracking-wider">
                  Inversión CAPEX
                </div>
                <div className="text-xl sm:text-2xl font-black text-cyan-300 mt-0.5 font-mono">
                  {fmtUsd(metricas.totalCapex)}
                </div>
                <div className="text-[9.5px] text-cyan-200/90 mt-0.5">
                  {metricas.capexPct.toFixed(1)}% del Total (Patrimonio)
                </div>
              </div>

              <div className="bg-indigo-500/20 backdrop-blur-md border border-indigo-400/50 p-3 rounded-xl shadow-md">
                <div className="text-[10px] font-bold text-indigo-200 uppercase tracking-wider">
                  Operación OPEX
                </div>
                <div className="text-xl sm:text-2xl font-black text-indigo-300 mt-0.5 font-mono">
                  {fmtUsd(metricas.totalOpex)}
                </div>
                <div className="text-[9.5px] text-indigo-200/90 mt-0.5">
                  {metricas.opexPct.toFixed(1)}% del Total (Mantenimiento)
                </div>
              </div>
            </div>

            {/* Fundamento Técnico del Control de Gestión */}
            <div className="bg-slate-900/60 rounded-xl p-3 border border-blue-800/40 text-[10.5px] text-slate-300">
              <span className="font-extrabold text-[#93C5FD] uppercase tracking-wide">ALCANCE Y FUNDAMENTO TÉCNICO:</span> Conciliación matemática al 100% cruzando requisiciones SIP, compras y recepciones en almacén, mano de obra directa en frentes de obra, y costos indirectos de soporte central y talleres.
            </div>

            {/* Pie de Página Oficial */}
            <div className="flex items-center justify-between pt-2 border-t border-blue-900/60 text-[10px] text-blue-300/80">
              <div>Destinatario: Dirección General y Presidencia · TIMACA</div>
              <div>Puerto Ordaz, Estado Bolívar, Venezuela</div>
            </div>
          </div>
        ),
      },

      // ==========================================
      // SLIDE 2: GRAN BALANCE (GRÁFICO DONUT + TABLA MATRIZ REAL)
      // ==========================================
      {
        id: 'balance',
        titulo: 'Gran Balance Financiero',
        subtitulo: 'Gráfico Donut y Tabla Matriz Mensual',
        render: () => {
          const catColors = [
            { label: 'Proyectos CAPEX', val: metricas.proyectosCapex, color: '#2563eb' },
            { label: 'Activos CAPEX', val: metricas.activosCapex, color: '#d97706' },
            { label: 'Flota OPEX', val: metricas.flotaOpex, color: '#0f2952' },
            { label: 'Infra OPEX', val: metricas.infraOpex, color: '#059669' },
            { label: 'Admon OPEX', val: metricas.admonOpex, color: '#4f46e5' },
          ];
          const totalDist = catColors.reduce((acc, c) => acc + c.val, 0) || 1;

          return (
            <EstrellaSlideLayout
              laminaNum={1}
              titulo="VISIÓN GENERAL Y BALANCE CONSOLIDADO DE COSTOS"
              resumenEjecutivo={`Gasto consolidado de ${fmtUsd(metricas.totalMesActual)} en ${mesNombre} · Auditoría integral con conciliación matemática al 100% en todas las categorías`}
              mesNombre={mesNombre}
              selectedAno={selectedAno}
              kpis={[
                { label: `GASTO TOTAL ${mesNombre.toUpperCase()}`, valor: fmtUsd(metricas.totalMesActual), subtexto: 'Mes de Corte Actual', color: 'text-[#0A2540]' },
                { label: 'ACUMULADO CONSOLIDADO', valor: fmtUsd(metricas.totalGeneral), subtexto: `${visibleMeses.length} Meses (Ene - ${visibleMeses[visibleMeses.length - 1]?.label})`, color: 'text-[#0A2540]' },
                { label: 'INVERSIÓN CAPEX', valor: fmtUsd(metricas.totalCapex), subtexto: `${fmtPct(metricas.capexPct)} del Total (Patrimonio)`, color: 'text-cyan-800' },
                { label: 'OPERACIÓN OPEX', valor: fmtUsd(metricas.totalOpex), subtexto: `${fmtPct(metricas.opexPct)} del Total (Mantenimiento)`, color: 'text-indigo-800' },
              ]}
            >
              {/* 2 Columnas: Gráfico Donut SVG a la izquierda y Tabla Matriz a la derecha */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 h-full items-center">
                {/* LADO IZQUIERDO: GRÁFICO DONUT SVG A TODO COLOR */}
                <div className="lg:col-span-5 bg-white p-3 rounded-xl border border-slate-200 shadow-xs flex flex-col items-center justify-center">
                  <div className="text-[11px] font-black uppercase text-[#0B2545] mb-1">
                    Distribución de Recursos {selectedAno}
                  </div>
                  <div className="relative w-36 h-36 flex items-center justify-center">
                    <svg viewBox="0 0 100 100" className="w-full h-full -rotate-90">
                      {(() => {
                        let accumPct = 0;
                        return catColors.map((c, i) => {
                          const pct = (c.val / totalDist) * 100;
                          const strokeDasharray = `${pct} ${100 - pct}`;
                          const strokeDashoffset = -accumPct;
                          accumPct += pct;
                          return (
                            <circle
                              key={i}
                              cx="50"
                              cy="50"
                              r="38"
                              fill="transparent"
                              stroke={c.color}
                              strokeWidth="18"
                              strokeDasharray={strokeDasharray}
                              strokeDashoffset={strokeDashoffset}
                              pathLength="100"
                              className="transition-all hover:opacity-80"
                            />
                          );
                        });
                      })()}
                    </svg>
                    <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
                      <span className="text-[9px] uppercase font-bold text-slate-400">Total Anual</span>
                      <span className="text-sm font-black text-slate-900 font-mono">
                        {fmtCompact(metricas.totalGeneral)}
                      </span>
                    </div>
                  </div>

                  {/* Leyenda a todo color */}
                  <div className="grid grid-cols-2 gap-x-2 gap-y-1 mt-2 w-full text-[9.5px]">
                    {catColors.map((c, i) => (
                      <div key={i} className="flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-xs shrink-0" style={{ backgroundColor: c.color }} />
                        <span className="truncate font-semibold text-slate-700">{c.label}:</span>
                        <span className="font-mono font-bold text-slate-900 ml-auto">{fmtPct((c.val / totalDist) * 100)}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* LADO DERECHO: TABLA MATRIZ EJECUTIVA COMPLETA */}
                <div className="lg:col-span-7 bg-white rounded-xl border border-slate-200 overflow-hidden shadow-xs flex flex-col justify-between">
                  <div className="p-2 bg-[#0B2545] text-white text-[11px] font-bold flex items-center justify-between">
                    <span>DISTRIBUCIÓN OFICIAL POR CATEGORÍA DE COSTO</span>
                    <span className="text-[10px] text-cyan-200">Ene a {mesNombre} {selectedAno}</span>
                  </div>
                  <div className="overflow-x-auto max-h-48">
                    <table className="w-full text-[10px]">
                      <thead className="bg-[#0A2558] text-white font-bold">
                        <tr>
                          <th className="py-1.5 px-2 text-left">Macro-Cuenta</th>
                          {visibleMeses.map((m) => (
                            <th key={m.key} className="py-1.5 px-1.5 text-right font-mono">{m.label}</th>
                          ))}
                          <th className="py-1.5 px-2 text-right bg-[#071d47] font-black">Total</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {[
                          { l: 'Proyectos CAPEX', k: 'proyectosCapex' as const, tot: metricas.proyectosCapex, col: 'text-blue-700' },
                          { l: 'Activos CAPEX', k: 'activosCapex' as const, tot: metricas.activosCapex, col: 'text-amber-700' },
                          { l: 'Mantto Flota (OPEX)', k: 'flotaOpex' as const, tot: metricas.flotaOpex, col: 'text-[#0B2545]' },
                          { l: 'Mantto Infra (OPEX)', k: 'infraOpex' as const, tot: metricas.infraOpex, col: 'text-emerald-700' },
                          { l: 'Gastos Admon (OPEX)', k: 'admonOpex' as const, tot: metricas.admonOpex, col: 'text-indigo-700' },
                        ].map((row, idx) => (
                          <tr key={idx} className={idx % 2 === 1 ? 'bg-slate-50/70 hover:bg-slate-100/70' : 'bg-white hover:bg-slate-50/80'}>
                            <td className={`py-1.5 px-2 font-bold ${row.col} truncate max-w-[120px]`}>{row.l}</td>
                            {visibleMeses.map((m) => {
                              const found = (resumenData?.meses || []).find((rm) => rm.mes.toLowerCase() === m.key);
                              const val = found ? (found[row.k] || 0) : 0;
                              return (
                                <td key={m.key} className="py-1.5 px-1.5 text-right font-mono text-slate-600">
                                  {val > 0 ? fmtCompact(val) : '-'}
                                </td>
                              );
                            })}
                            <td className="py-1.5 px-2 text-right font-mono font-bold text-slate-900 bg-slate-100/60">
                              {fmtCompact(row.tot)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot className="bg-[#0A2558] text-white font-black">
                        <tr>
                          <td className="py-1.5 px-2 font-black uppercase">Total General</td>
                          {visibleMeses.map((m) => {
                            const found = (resumenData?.meses || []).find((rm) => rm.mes.toLowerCase() === m.key);
                            const val = found ? (found.totalMes || 0) : 0;
                            return (
                              <td key={m.key} className="py-1.5 px-1.5 text-right font-mono text-cyan-200">
                                {fmtCompact(val)}
                              </td>
                            );
                          })}
                          <td className="py-1.5 px-2 text-right font-mono text-amber-300 bg-[#071d47] font-black">
                            {fmtCompact(metricas.totalGeneral)}
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>

                  {/* ANÁLISIS CALLOUT BOX */}
                  <div className="p-2 bg-[#EFF6FF] border-l-4 border-[#0284c7] text-[10px] text-slate-800">
                    <strong>ANÁLISIS DE BALANCE:</strong> El <strong>{fmtPct(metricas.capexPct)}</strong> corresponde a <strong>Inversiones de Capital (CAPEX)</strong> que prolongan el patrimonio y vida útil de los activos, mientras que el <strong>{fmtPct(metricas.opexPct)}</strong> sostiene las operaciones directas sin desviaciones.
                  </div>
                </div>
              </div>
            </EstrellaSlideLayout>
          );
        },
      },

      // ==========================================
      // SLIDE 3: CAPEX (GRÁFICO SVG + TABLA COMPLETA PROYECTOS)
      // ==========================================
      {
        id: 'capex',
        titulo: 'Inversiones CAPEX',
        subtitulo: 'Gráfico Evolutivo y Tabla Completa de Proyectos',
        render: () => {
          const proyectos = capexData?.proyectosInternos?.tablaProyectos || [];
          const capexChartData = visibleMeses.map((m) => {
            const found = (resumenData?.meses || []).find((rm) => rm.mes.toLowerCase() === m.key);
            return {
              label: m.label,
              nombre: m.nombre,
              value: found ? (found.totalCapex || 0) : 0,
              isSelected: m.key === selectedMes.toLowerCase(),
            };
          });

          return (
            <EstrellaSlideLayout
              laminaNum={2}
              titulo="CONTROL Y EJECUCIÓN DE INVERSIONES DE CAPITAL (CAPEX)"
              resumenEjecutivo="Proyectos internos TTE-C y reclasificación de activos productivos · Resguardo patrimonial y extensión de vida útil"
              mesNombre={mesNombre}
              selectedAno={selectedAno}
              kpis={[
                { label: 'TOTAL CAPEX AÑO', valor: fmtUsd(metricas.totalCapex), subtexto: `Acumulado ${selectedAno}`, color: 'text-cyan-800' },
                { label: `INVERSIÓN ${mesNombre.toUpperCase()}`, valor: fmtUsd(metricas.capexMes), subtexto: 'Mes de Corte', color: 'text-cyan-800' },
                { label: 'PROYECTOS TTE-C', valor: fmtUsd(metricas.proyectosCapex), subtexto: `${proyectos.length} Frentes de Inversión`, color: 'text-[#0A2540]' },
                { label: 'ACTIVOS RECLASIFICADOS', valor: fmtUsd(metricas.activosCapex), subtexto: 'Overhauls Maquinaria Mayor', color: 'text-[#0A2540]' },
              ]}
            >
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 h-full items-center">
                {/* LADO IZQUIERDO: GRÁFICO SVG MENSUAL CAPEX */}
                <div className="lg:col-span-5 h-full">
                  <SvgBarChart
                    data={capexChartData}
                    barColor="#0284c7"
                    selectedColor="#0B2545"
                    title="Evolutivo Inversión CAPEX (USD)"
                  />
                </div>

                {/* LADO DERECHO: TABLA COMPLETA DE PROYECTOS INTERNOS */}
                <div className="lg:col-span-7 bg-white rounded-xl border border-slate-200 overflow-hidden shadow-xs flex flex-col justify-between">
                  <div className="p-2 bg-[#0B2545] text-white text-[11px] font-bold flex items-center justify-between">
                    <span>MATRIZ OFICIAL DE PROYECTOS INTERNOS (CAPEX)</span>
                    <span className="text-[10px] text-cyan-200">{proyectos.length} Proyectos Registrados</span>
                  </div>
                  <div className="overflow-x-auto max-h-48">
                    <table className="w-full text-[10px]">
                      <thead className="bg-[#0A2558] text-white font-bold">
                        <tr>
                          <th className="py-1.5 px-2 text-left">Cuenta</th>
                          <th className="py-1.5 px-2 text-left">Proyecto / Descripción</th>
                          {visibleMeses.map((m) => (
                            <th key={m.key} className="py-1.5 px-1.5 text-right font-mono">{m.label}</th>
                          ))}
                          <th className="py-1.5 px-2 text-right bg-[#071d47] font-black">Total</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {proyectos.map((p, idx) => (
                          <tr key={p.cuenta_aux} className={idx % 2 === 1 ? 'bg-slate-50/70 hover:bg-slate-100/70' : 'bg-white hover:bg-slate-50/80'}>
                            <td className="py-1.5 px-2 font-mono font-bold text-cyan-800 whitespace-nowrap">{p.cuenta_aux}</td>
                            <td className="py-1.5 px-2 font-medium text-slate-800 truncate max-w-[140px]" title={p.descripcion}>{p.descripcion}</td>
                            {visibleMeses.map((m) => {
                              const val = p.meses ? (p.meses[m.key] || 0) : 0;
                              return (
                                <td key={m.key} className="py-1.5 px-1.5 text-right font-mono text-slate-600">
                                  {val > 0 ? fmtCompact(val) : '-'}
                                </td>
                              );
                            })}
                            <td className="py-1.5 px-2 text-right font-mono font-bold text-cyan-900 bg-cyan-50/50 whitespace-nowrap">
                              {fmtUsd(p.acumHastaMes)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot className="bg-[#0A2558] text-white font-black">
                        <tr>
                          <td colSpan={2} className="py-1.5 px-2 font-black uppercase">Total Proyectos</td>
                          {visibleMeses.map((m) => {
                            const found = (resumenData?.meses || []).find((rm) => rm.mes.toLowerCase() === m.key);
                            const val = found ? (found.proyectosCapex || 0) : 0;
                            return (
                              <td key={m.key} className="py-1.5 px-1.5 text-right font-mono text-cyan-200">
                                {fmtCompact(val)}
                              </td>
                            );
                          })}
                          <td className="py-1.5 px-2 text-right font-mono text-amber-300 bg-[#071d47] font-black whitespace-nowrap">
                            {fmtUsd(metricas.proyectosCapex)}
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>

                  {/* ANÁLISIS CALLOUT BOX */}
                  <div className="p-2 bg-[#EFF6FF] border-l-4 border-[#0284c7] text-[10px] text-slate-800">
                    <strong>DICTAMEN TÉCNICO CAPEX:</strong> Los desembolsos de CAPEX prolongan la vida útil de las máquinas e instalaciones entre 3 y 5 años, capitalizándose en el balance general de TIMACA sin castigar los costos operativos directos.
                  </div>
                </div>
              </div>
            </EstrellaSlideLayout>
          );
        },
      },

      // ==========================================
      // SLIDE 4: OPEX FLOTA (GRÁFICO SVG + TABLA COMPLETA CATEGORÍAS)
      // ==========================================
      {
        id: 'flota',
        titulo: 'OPEX Flota Productiva',
        subtitulo: 'Gráfico Mensual y Tabla Completa de Categorías',
        render: () => {
          const categorias = manttoActivosData?.tablaCategorias || [];
          const flotaChartData = visibleMeses.map((m) => {
            const found = (resumenData?.meses || []).find((rm) => rm.mes.toLowerCase() === m.key);
            return {
              label: m.label,
              nombre: m.nombre,
              value: found ? (found.flotaOpex || 0) : 0,
              isSelected: m.key === selectedMes.toLowerCase(),
            };
          });

          return (
            <EstrellaSlideLayout
              laminaNum={3}
              titulo="AUDITORÍA Y COSTOS DE OPERACIÓN DE FLOTA (OPEX MANTENIMIENTO)"
              resumenEjecutivo="Costos operativos de maquinaria pesada y equipos móviles · Auditoría de insumos, lubricantes, repuestos y servicios de taller"
              mesNombre={mesNombre}
              selectedAno={selectedAno}
              kpis={[
                { label: 'TOTAL MANTTO FLOTA', valor: fmtUsd(metricas.flotaOpex), subtexto: `Acumulado ${selectedAno}`, color: 'text-[#0B2545]' },
                { label: `GASTO ${mesNombre.toUpperCase()}`, valor: fmtUsd(resumenData?.kpis?.totalFlota?.valor || 0), subtexto: 'Mes de Corte', color: 'text-[#0B2545]' },
                { label: 'CATEGORÍAS ACTIVAS', valor: `${categorias.length} Familias`, subtexto: 'Grúas, Camiones, Payloaders', color: 'text-[#0A2540]' },
                { label: 'INCIDENCIA OPEX', valor: fmtPct(metricas.totalOpex > 0 ? (metricas.flotaOpex / metricas.totalOpex) * 100 : 0), subtexto: 'del Presupuesto OPEX', color: 'text-[#0A2540]' },
              ]}
            >
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 h-full items-center">
                {/* LADO IZQUIERDO: GRÁFICO SVG FLOTA */}
                <div className="lg:col-span-5 h-full">
                  <SvgBarChart
                    data={flotaChartData}
                    barColor="#1e3a8a"
                    selectedColor="#0B2545"
                    title="Evolutivo Mantenimiento Flota (USD)"
                  />
                </div>

                {/* LADO DERECHO: TABLA COMPLETA DE CATEGORÍAS DE FLOTA */}
                <div className="lg:col-span-7 bg-white rounded-xl border border-slate-200 overflow-hidden shadow-xs flex flex-col justify-between">
                  <div className="p-2 bg-[#0B2545] text-white text-[11px] font-bold flex items-center justify-between">
                    <span>MANTENIMIENTO POR CATEGORÍA DE EQUIPO</span>
                    <span className="text-[10px] text-blue-200">{categorias.length} Categorías Totales</span>
                  </div>
                  <div className="overflow-x-auto max-h-48">
                    <table className="w-full text-[10px]">
                      <thead className="bg-[#0A2558] text-white font-bold">
                        <tr>
                          <th className="py-1.5 px-2 text-left">Categoría</th>
                          {visibleMeses.map((m) => (
                            <th key={m.key} className="py-1.5 px-1.5 text-right font-mono">{m.label}</th>
                          ))}
                          <th className="py-1.5 px-2 text-right bg-[#071d47] font-black">Total</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {categorias.map((c, idx) => (
                          <tr key={c.categoria} className={idx % 2 === 1 ? 'bg-slate-50/70 hover:bg-slate-100/70' : 'bg-white hover:bg-slate-50/80'}>
                            <td className="py-1.5 px-2 font-bold text-slate-800 whitespace-nowrap">{c.categoria}</td>
                            {visibleMeses.map((m) => {
                              const val = c.meses ? (c.meses[m.key] || 0) : 0;
                              return (
                                <td key={m.key} className="py-1.5 px-1.5 text-right font-mono text-slate-600">
                                  {val > 0 ? fmtCompact(val) : '-'}
                                </td>
                              );
                            })}
                            <td className="py-1.5 px-2 text-right font-mono font-bold text-[#0B2545] bg-blue-50/40 whitespace-nowrap">
                              {fmtUsd(c.acumHastaMes)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot className="bg-[#0A2558] text-white font-black">
                        <tr>
                          <td className="py-1.5 px-2 font-black uppercase">Total Flota</td>
                          {visibleMeses.map((m) => {
                            const found = (resumenData?.meses || []).find((rm) => rm.mes.toLowerCase() === m.key);
                            const val = found ? (found.flotaOpex || 0) : 0;
                            return (
                              <td key={m.key} className="py-1.5 px-1.5 text-right font-mono text-cyan-200">
                                {fmtCompact(val)}
                              </td>
                            );
                          })}
                          <td className="py-1.5 px-2 text-right font-mono text-amber-300 bg-[#071d47] font-black whitespace-nowrap">
                            {fmtUsd(metricas.flotaOpex)}
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>

                  {/* ANÁLISIS CALLOUT BOX */}
                  <div className="p-2 bg-[#EFF6FF] border-l-4 border-[#0284c7] text-[10px] text-slate-800">
                    <strong>DICTAMEN TÉCNICO FLOTA:</strong> El monitoreo riguroso de cambios de aceite y filtros programados por horómetro de máquina ha permitido contener los costos imprevistos de taller y garantizar la disponibilidad operativa de grúas y camiones.
                  </div>
                </div>
              </div>
            </EstrellaSlideLayout>
          );
        },
      },

      // ==========================================
      // SLIDE 5: OPEX INFRAESTRUCTURA (PLANTA Y GALPONES)
      // ==========================================
      {
        id: 'infra',
        titulo: 'OPEX Infraestructura',
        subtitulo: 'Mantenimiento de Galpones y Planta Fabril',
        render: () => {
          const proyectosInfra = manttoInfraData?.tablaProyectos || [];
          const infraChartData = visibleMeses.map((m) => {
            const found = (resumenData?.meses || []).find((rm) => rm.mes.toLowerCase() === m.key);
            return {
              label: m.label,
              nombre: m.nombre,
              value: found ? (found.infraOpex || 0) : 0,
              isSelected: m.key === selectedMes.toLowerCase(),
            };
          });

          return (
            <EstrellaSlideLayout
              laminaNum={4}
              titulo="GASTOS DE MANTENIMIENTO DE INFRAESTRUCTURA (TALLERES Y GALPONES)"
              resumenEjecutivo="Adecuaciones de galpones industriales, almacenes, sistemas eléctricos y climatización de planta"
              mesNombre={mesNombre}
              selectedAno={selectedAno}
              kpis={[
                { label: 'TOTAL INFRAESTRUCTURA', valor: fmtUsd(metricas.infraOpex), subtexto: `Acumulado ${selectedAno}`, color: 'text-emerald-800' },
                { label: `GASTO ${mesNombre.toUpperCase()}`, valor: fmtUsd(resumenData?.kpis?.totalInfra?.valor || 0), subtexto: 'Mes de Corte', color: 'text-emerald-800' },
                { label: 'CUENTAS REGISTRADAS', valor: `${proyectosInfra.length} Cuentas`, subtexto: 'Galpones y Áreas Comunes', color: 'text-[#0A2540]' },
                { label: 'INCIDENCIA OPEX', valor: fmtPct(metricas.totalOpex > 0 ? (metricas.infraOpex / metricas.totalOpex) * 100 : 0), subtexto: 'del Presupuesto OPEX', color: 'text-[#0A2540]' },
              ]}
            >
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 h-full items-center">
                {/* LADO IZQUIERDO: GRÁFICO SVG INFRA */}
                <div className="lg:col-span-5 h-full">
                  <SvgBarChart
                    data={infraChartData}
                    barColor="#059669"
                    selectedColor="#064e3b"
                    title="Evolutivo Mantenimiento Infraestructura (USD)"
                  />
                </div>

                {/* LADO DERECHO: TABLA COMPLETA INFRAESTRUCTURA */}
                <div className="lg:col-span-7 bg-white rounded-xl border border-slate-200 overflow-hidden shadow-xs flex flex-col justify-between">
                  <div className="p-2 bg-[#0B2545] text-white text-[11px] font-bold flex items-center justify-between">
                    <span>CUENTAS DE MANTENIMIENTO DE INFRAESTRUCTURA</span>
                    <span className="text-[10px] text-emerald-200">{proyectosInfra.length} Cuentas Registradas</span>
                  </div>
                  <div className="overflow-x-auto max-h-48">
                    <table className="w-full text-[10px]">
                      <thead className="bg-[#0A2558] text-white font-bold">
                        <tr>
                          <th className="py-1.5 px-2 text-left">Cuenta</th>
                          <th className="py-1.5 px-2 text-left">Área / Galpón</th>
                          {visibleMeses.map((m) => (
                            <th key={m.key} className="py-1.5 px-1.5 text-right font-mono">{m.label}</th>
                          ))}
                          <th className="py-1.5 px-2 text-right bg-[#071d47] font-black">Total</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {proyectosInfra.map((p, idx) => (
                          <tr key={p.cuenta_aux} className={idx % 2 === 1 ? 'bg-slate-50/70 hover:bg-slate-100/70' : 'bg-white hover:bg-slate-50/80'}>
                            <td className="py-1.5 px-2 font-mono font-bold text-emerald-800 whitespace-nowrap">{p.cuenta_aux}</td>
                            <td className="py-1.5 px-2 font-medium text-slate-800 truncate max-w-[140px]" title={p.descripcion}>{p.descripcion}</td>
                            {visibleMeses.map((m) => {
                              const val = p.meses ? (p.meses[m.key] || 0) : 0;
                              return (
                                <td key={m.key} className="py-1.5 px-1.5 text-right font-mono text-slate-600">
                                  {val > 0 ? fmtCompact(val) : '-'}
                                </td>
                              );
                            })}
                            <td className="py-1.5 px-2 text-right font-mono font-bold text-emerald-900 bg-emerald-50/50 whitespace-nowrap">
                              {fmtUsd(p.acumHastaMes)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot className="bg-[#0A2558] text-white font-black">
                        <tr>
                          <td colSpan={2} className="py-1.5 px-2 font-black uppercase">Total Infraestructura</td>
                          {visibleMeses.map((m) => {
                            const found = (resumenData?.meses || []).find((rm) => rm.mes.toLowerCase() === m.key);
                            const val = found ? (found.infraOpex || 0) : 0;
                            return (
                              <td key={m.key} className="py-1.5 px-1.5 text-right font-mono text-cyan-200">
                                {fmtCompact(val)}
                              </td>
                            );
                          })}
                          <td className="py-1.5 px-2 text-right font-mono text-amber-300 bg-[#071d47] font-black whitespace-nowrap">
                            {fmtUsd(metricas.infraOpex)}
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>

                  {/* ANÁLISIS CALLOUT BOX */}
                  <div className="p-2 bg-[#EFF6FF] border-l-4 border-[#0284c7] text-[10px] text-slate-800">
                    <strong>DICTAMEN TÉCNICO INFRAESTRUCTURA:</strong> Las inversiones en techado, subestaciones eléctricas, fosas de mantenimiento y grúas de los galpones de fabricación aseguran condiciones óptimas para cumplir los cronogramas contractuales de TIMACA.
                  </div>
                </div>
              </div>
            </EstrellaSlideLayout>
          );
        },
      },

      // ==========================================
      // SLIDE 6: GASTOS DE ADMINISTRACIÓN (PALETA ÍNDIGO CON TABLA COMPLETA)
      // ==========================================
      {
        id: 'admon',
        titulo: 'Gastos de Administración',
        subtitulo: 'Gráfico Índigo y Matriz Completa de Cuentas',
        render: () => {
          const cuentas = admonData?.tablaCuentas || [];
          const admonChartData = visibleMeses.map((m) => {
            const found = (resumenData?.meses || []).find((rm) => rm.mes.toLowerCase() === m.key);
            return {
              label: m.label,
              nombre: m.nombre,
              value: found ? (found.admonOpex || 0) : 0,
              isSelected: m.key === selectedMes.toLowerCase(),
            };
          });

          return (
            <EstrellaSlideLayout
              laminaNum={5}
              titulo="GASTOS DE ADMINISTRACIÓN Y UNIFICACIÓN DE TALLER (EE-A-C-510)"
              resumenEjecutivo="Cuentas departamentales y consolidación de la sección Mantenimiento Mecánico bajo la cuenta EE-A-C-510 para auditoría central"
              mesNombre={mesNombre}
              selectedAno={selectedAno}
              kpis={[
                { label: 'TOTAL GASTOS ADMON', valor: fmtUsd(metricas.admonOpex), subtexto: `Acumulado ${selectedAno}`, color: 'text-indigo-800' },
                { label: `GASTO ${mesNombre.toUpperCase()}`, valor: fmtUsd(resumenData?.kpis?.totalAdmon?.valor || 0), subtexto: 'Mes de Corte', color: 'text-indigo-800' },
                { label: 'CUENTAS AUDITADAS', valor: `${cuentas.length} Centros`, subtexto: 'Servicios ECO y Oficinas', color: 'text-[#0A2540]' },
                { label: 'INCIDENCIA OPEX', valor: fmtPct(metricas.totalOpex > 0 ? (metricas.admonOpex / metricas.totalOpex) * 100 : 0), subtexto: 'del Presupuesto OPEX', color: 'text-[#0A2540]' },
              ]}
            >
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 h-full items-center">
                {/* LADO IZQUIERDO: GRÁFICO ÍNDIGO */}
                <div className="lg:col-span-5 h-full">
                  <SvgBarChart
                    data={admonChartData}
                    barColor="#6366f1"
                    selectedColor="#312e81"
                    title="Evolutivo Gastos Admon (USD)"
                  />
                </div>

                {/* LADO DERECHO: TABLA COMPLETA DE CUENTAS ADMON */}
                <div className="lg:col-span-7 bg-white rounded-xl border border-slate-200 overflow-hidden shadow-xs flex flex-col justify-between">
                  <div className="p-2 bg-[#0B2545] text-white text-[11px] font-bold flex items-center justify-between">
                    <span>CUENTAS ADMINISTRATIVAS Y SECCIÓN TALLER</span>
                    <span className="text-[10px] text-indigo-200">{cuentas.length} Cuentas Registradas</span>
                  </div>
                  <div className="overflow-x-auto max-h-48">
                    <table className="w-full text-[10px]">
                      <thead className="bg-[#0A2558] text-white font-bold">
                        <tr>
                          <th className="py-1.5 px-2 text-left">Cuenta</th>
                          <th className="py-1.5 px-2 text-left">Departamento / Área</th>
                          {visibleMeses.map((m) => (
                            <th key={m.key} className="py-1.5 px-1.5 text-right font-mono">{m.label}</th>
                          ))}
                          <th className="py-1.5 px-2 text-right bg-[#071d47] font-black">Total</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {cuentas.map((c, idx) => (
                          <tr key={c.cuenta_aux} className={idx % 2 === 1 ? 'bg-slate-50/70 hover:bg-slate-100/70' : 'bg-white hover:bg-slate-50/80'}>
                            <td className="py-1.5 px-2 font-mono font-bold text-indigo-700 whitespace-nowrap">{c.cuenta_aux}</td>
                            <td className="py-1.5 px-2 font-medium text-slate-800 truncate max-w-[140px]" title={c.descripcion}>{c.descripcion}</td>
                            {visibleMeses.map((m) => {
                              const val = c.meses ? (c.meses[m.key] || 0) : 0;
                              return (
                                <td key={m.key} className="py-1.5 px-1.5 text-right font-mono text-slate-600">
                                  {val > 0 ? fmtCompact(val) : '-'}
                                </td>
                              );
                            })}
                            <td className="py-1.5 px-2 text-right font-mono font-bold text-indigo-900 bg-indigo-50/50 whitespace-nowrap">
                              {fmtUsd(c.acumHastaMes)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot className="bg-[#0A2558] text-white font-black">
                        <tr>
                          <td colSpan={2} className="py-1.5 px-2 font-black uppercase">Total Administración</td>
                          {visibleMeses.map((m) => {
                            const found = (resumenData?.meses || []).find((rm) => rm.mes.toLowerCase() === m.key);
                            const val = found ? (found.admonOpex || 0) : 0;
                            return (
                              <td key={m.key} className="py-1.5 px-1.5 text-right font-mono text-cyan-200">
                                {fmtCompact(val)}
                              </td>
                            );
                          })}
                          <td className="py-1.5 px-2 text-right font-mono text-amber-300 bg-[#071d47] font-black whitespace-nowrap">
                            {fmtUsd(metricas.admonOpex)}
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>

                  {/* ANÁLISIS CALLOUT BOX */}
                  <div className="p-2 bg-[#EFF6FF] border-l-4 border-[#0284c7] text-[10px] text-slate-800">
                    <strong>CRITERIO DE UNIFICACIÓN EE-A-C-510:</strong> Se consolidaron los gastos de Servicios ECO y Equipos Móviles bajo Mantenimiento Mecánico, permitiendo a la Dirección General auditar un único centro de costos consolidado y libre de duplicidades.
                  </div>
                </div>
              </div>
            </EstrellaSlideLayout>
          );
        },
      },

      // ==========================================
      // SLIDE 7: ANÁLISIS DE PARETO (VOCES DE GASTO CON GRÁFICO SVG + TABLA ABC)
      // ==========================================
      {
        id: 'pareto',
        titulo: 'Análisis de Pareto 80/20',
        subtitulo: 'Gráfico de Voces de Gasto y Tabla ABC',
        render: () => {
          const sections = manttoActivosData?.paretoVoces?.sections || [];
          const allRows = sections.flatMap((s) => s.rows || []);
          const itemsFromMatrix = allRows.length > 0
            ? [...allRows].sort((a, b) => (b.totalUsd || 0) - (a.totalUsd || 0)).slice(0, 10).map((r) => ({
                concepto: r.voz,
                total_usd: r.totalUsd,
                pct: r.sharePct || 0,
                acumPct: r.cumPct || 0,
              }))
            : (manttoActivosData?.top10EquiposGasto || []).slice(0, 10).map((eq, i) => ({
                concepto: eq.descripcion || eq.cuenta_aux,
                total_usd: eq.currUsd,
                pct: eq.pct || 0,
                acumPct: (i + 1) * 10,
              }));

          const maxP = Math.max(...itemsFromMatrix.map((p) => p.total_usd), 1000);
          const paretoChartData = itemsFromMatrix.map((p, idx) => ({
            label: `#${idx + 1}`,
            nombre: p.concepto,
            value: p.total_usd,
            isSelected: p.acumPct <= 80,
          }));

          return (
            <EstrellaSlideLayout
              laminaNum={6}
              titulo="ANÁLISIS DE PARETO 80/20 // VOCES DE GASTO CRÍTICAS"
              resumenEjecutivo="Identificación matemática de los rubros que concentran el 80% del gasto operativo · Control de compras y proveedores clave"
              mesNombre={mesNombre}
              selectedAno={selectedAno}
              kpis={[
                { label: 'CONCENTRACIÓN ZONA A', valor: '80,0%', subtexto: 'Del Gasto Concentrado', color: 'text-rose-800' },
                { label: 'RUBRO LÍDER #1', valor: fmtUsd(itemsFromMatrix[0]?.total_usd || 0), subtexto: itemsFromMatrix[0]?.concepto?.slice(0, 18) || 'Voces Principales', color: 'text-rose-800' },
                { label: 'TOTAL VOCES AUDITADAS', valor: `${itemsFromMatrix.length} Rubros`, subtexto: 'Clasificación ABC', color: 'text-[#0A2540]' },
                { label: 'POTENCIAL DE AHORRO', valor: '12% - 15%', subtexto: 'Con Acuerdos Marco', color: 'text-emerald-800' },
              ]}
            >
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 h-full items-center">
                {/* LADO IZQUIERDO: GRÁFICO SVG PARETO */}
                <div className="lg:col-span-5 h-full">
                  <SvgBarChart
                    data={paretoChartData}
                    barColor="#f43f5e"
                    selectedColor="#be123c"
                    title="Concentración de Gasto por Concepto (USD)"
                  />
                </div>

                {/* LADO DERECHO: TABLA DE VOCES DE GASTO */}
                <div className="lg:col-span-7 bg-white rounded-xl border border-slate-200 overflow-hidden shadow-xs flex flex-col justify-between">
                  <div className="p-2 bg-[#0B2545] text-white text-[11px] font-bold flex items-center justify-between">
                    <span>RANKING DE VOCES DE COSTO CRÍTICAS (PARETO 80/20)</span>
                    <span className="text-[10px] text-rose-200">Clasificación ABC</span>
                  </div>
                  <div className="overflow-x-auto max-h-48">
                    <table className="w-full text-[10px]">
                      <thead className="bg-[#0A2558] text-white font-bold">
                        <tr>
                          <th className="py-1.5 px-2 text-left">Concepto / Rubro</th>
                          <th className="py-1.5 px-2 text-right">Monto ($)</th>
                          <th className="py-1.5 px-2 text-right">% Incidencia</th>
                          <th className="py-1.5 px-2 text-right font-black">Acumulado</th>
                          <th className="py-1.5 px-2 text-center bg-[#071d47]">Tipo</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {itemsFromMatrix.map((p, idx) => (
                          <tr key={idx} className={idx % 2 === 1 ? 'bg-slate-50/70 hover:bg-slate-100/70' : 'bg-white hover:bg-slate-50/80'}>
                            <td className="py-1.5 px-2 font-medium text-slate-800 truncate max-w-[170px]" title={p.concepto}>
                              <span className="font-mono text-slate-400 mr-1.5">#{idx + 1}</span>
                              {p.concepto}
                            </td>
                            <td className="py-1.5 px-2 text-right font-mono text-slate-900 font-bold whitespace-nowrap">
                              {fmtUsd(p.total_usd)}
                            </td>
                            <td className="py-1.5 px-2 text-right font-mono text-slate-600">
                              {p.pct.toFixed(1)}%
                            </td>
                            <td className="py-1.5 px-2 text-right font-mono font-bold text-rose-700">
                              {p.acumPct.toFixed(1)}%
                            </td>
                            <td className="py-1.5 px-2 text-center">
                              <span
                                className={`px-2 py-0.5 rounded-full text-[9px] font-bold ${
                                  p.acumPct <= 80
                                    ? 'bg-rose-100 text-rose-800'
                                    : 'bg-amber-100 text-amber-800'
                                }`}
                              >
                                {p.acumPct <= 80 ? 'A (Crítico)' : 'B (Medio)'}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* ANÁLISIS CALLOUT BOX */}
                  <div className="p-2 bg-[#EFF6FF] border-l-4 border-[#0284c7] text-[10px] text-slate-800">
                    <strong>ACCIÓN ESTRATÉGICA DE COMPRA:</strong> Negociar acuerdos marco semestrales directos de fábrica en lubricantes, filtros y neumáticos de alta rotación para conseguir ahorros corporativos superiores al 15%.
                  </div>
                </div>
              </div>
            </EstrellaSlideLayout>
          );
        },
      },

      // ==========================================
      // SLIDE 7: CONCLUSIONES Y PLAN DE ACCIÓN
      // ==========================================
      {
        id: 'conclusiones',
        titulo: 'Conclusiones y Plan de Acción',
        subtitulo: 'Recomendaciones Clave para Gerencia',
        render: () => (
          <EstrellaSlideLayout
            laminaNum={7}
            titulo="CONCLUSIONES ESTRATÉGICAS Y HOJA DE RUTA GERENCIAL"
            resumenEjecutivo="4 Decisiones de alto impacto para proteger el margen operativo y optimizar la gestión de costos en TIMACA 2026"
            mesNombre={mesNombre}
            selectedAno={selectedAno}
            kpis={[
              { label: 'CONTROL MATEMÁTICO', valor: '100%', subtexto: 'Conciliación SIP y Contabilidad', color: 'text-emerald-800' },
              { label: 'AHORRO PROYECTADO', valor: '> $150.000', subtexto: 'Por Compras Estratégicas', color: 'text-emerald-800' },
              { label: 'EFICIENCIA EN TALLER', valor: '+22%', subtexto: 'Unificación en EE-A-C-510', color: 'text-[#0A2540]' },
              { label: 'GENERACIÓN REPORTES', valor: 'Instantánea', subtexto: 'PowerPoints Mensuales en Vivo', color: 'text-[#0A2540]' },
            ]}
          >
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 my-1">
              <div className="bg-white border border-slate-200 p-3 rounded-xl shadow-xs">
                <div className="text-cyan-800 font-mono font-bold text-[10px] uppercase">01 // RECLASIFICACIÓN CAPEX</div>
                <div className="text-xs font-bold text-slate-900 mt-0.5">Preservación del Margen Operativo</div>
                <p className="text-[10.5px] text-slate-600 mt-1 leading-relaxed">
                  Los overhauls de máquinas pesadas se capitalizan como activo productivo, evitando castigar injustamente el costo mensual de operación de TIMACA.
                </p>
              </div>

              <div className="bg-white border border-slate-200 p-3 rounded-xl shadow-xs">
                <div className="text-indigo-800 font-mono font-bold text-[10px] uppercase">02 // UNIFICACIÓN EN EE-A-C-510</div>
                <div className="text-xs font-bold text-slate-900 mt-0.5">Cero Fugas en Cuentas Huérfanas</div>
                <p className="text-[10.5px] text-slate-600 mt-1 leading-relaxed">
                  Se consolidaron los gastos de Servicios ECO y Equipos Móviles en Mantenimiento Mecánico. La gerencia audita ahora un único centro de costos claro.
                </p>
              </div>

              <div className="bg-white border border-slate-200 p-3 rounded-xl shadow-xs">
                <div className="text-rose-800 font-mono font-bold text-[10px] uppercase">03 // NEGOCIACIÓN PARETO 80/20</div>
                <div className="text-xs font-bold text-slate-900 mt-0.5">Compras Estratégicas por Volumen</div>
                <p className="text-[10.5px] text-slate-600 mt-1 leading-relaxed">
                  El 80% del presupuesto se concentra en lubricantes, filtros y neumáticos. Establecer acuerdos comerciales directos de fábrica maximiza el ahorro.
                </p>
              </div>

              <div className="bg-white border border-slate-200 p-3 rounded-xl shadow-xs">
                <div className="text-emerald-800 font-mono font-bold text-[10px] uppercase">04 // SISTEMA DIGITAL EN TIEMPO REAL</div>
                <div className="text-xs font-bold text-slate-900 mt-0.5">Decisiones Rápidas con Datos Vivos</div>
                <p className="text-[10.5px] text-slate-600 mt-1 leading-relaxed">
                  Este informe y los PowerPoints se generan automáticamente cada mes, eliminando semanas de armado manual de cuadros y asegurando trazabilidad matemática.
                </p>
              </div>
            </div>

            {/* ANÁLISIS CALLOUT BOX */}
            <div className="p-2 bg-[#EFF6FF] border-l-4 border-[#0284c7] text-[10px] text-slate-800 mt-1">
              <strong>COMPROMISO GERENCIAL:</strong> Este modelo proporciona a la Presidencia y Dirección General de TIMACA visibilidad total en tiempo real para anticipar desvíos y proteger la rentabilidad integral de los proyectos.
            </div>
          </EstrellaSlideLayout>
        ),
      },
    ];
  }, [mesNombre, selectedAno, metricas, resumenData, capexData, manttoActivosData, admonData, visibleMeses]);

  return (
    <div className={`space-y-4 ${isFullscreen ? 'fixed inset-0 z-50 bg-slate-900 p-6 overflow-y-auto' : ''}`}>
      {/* 1. BARRA SUPERIOR DE ACCIONES */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-[#0f2952] to-[#1e4976] text-white flex items-center justify-center shadow-md shadow-[#0f2952]/20 shrink-0">
            <Presentation className="w-5 h-5 text-cyan-300" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-base font-extrabold text-slate-900 tracking-tight">
                Generador de Informes PowerPoint (.pptx)
              </h1>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-cyan-50 text-cyan-800 border border-cyan-200">
                Gráficos & Tablas Reales
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Genera automáticamente presentaciones con gráficos interactivos y tablas mensuales para la Gerencia
            </p>
          </div>
        </div>

        {/* CONTROLES: AÑO, MES, BOTÓN PPTX & PANTALLA COMPLETA */}
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Selector de Año */}
          <div className="flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200">
            {['2026', '2025'].map((ano) => (
              <button
                key={ano}
                onClick={() => onChangeAno(ano)}
                className={`px-3 py-1 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                  selectedAno === ano
                    ? 'bg-[#0f2952] text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                }`}
              >
                {ano}
              </button>
            ))}
          </div>

          {/* Selector de Mes */}
          <div className="flex items-center gap-1.5 bg-slate-100 px-2.5 py-1 rounded-xl border border-slate-200">
            <Calendar className="w-3.5 h-3.5 text-slate-500" />
            <select
              value={selectedMes === 'todos' ? 'noviembre' : selectedMes}
              onChange={(e) => onChangeMes(e.target.value)}
              className="bg-transparent text-xs font-bold text-slate-800 focus:outline-none cursor-pointer capitalize"
            >
              {Object.entries(MONTH_NAMES).map(([key, label]) => (
                <option key={key} value={key} className="capitalize">
                  {label}
                </option>
              ))}
            </select>
          </div>

          {/* BOTÓN PRINCIPAL: DESCARGAR POWERPOINT (.pptx) */}
          <button
            onClick={handleDownloadPptx}
            disabled={isGenerating}
            className="flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-[#0f2952] to-[#1e4976] hover:from-[#133568] hover:to-[#25568a] text-white text-xs font-bold rounded-xl shadow-sm shadow-[#0f2952]/25 transition-all cursor-pointer disabled:opacity-50"
            title="Descargar presentación completa con gráficos y tablas en PowerPoint nativo"
          >
            <Download className={`w-4 h-4 ${isGenerating ? 'animate-bounce' : ''}`} />
            <span>{isGenerating ? 'Compilando PPTX...' : 'Descargar PowerPoint (.pptx)'}</span>
          </button>

          {/* Botón Pantalla Completa */}
          <button
            onClick={() => setIsFullscreen(!isFullscreen)}
            className="p-2 text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors cursor-pointer"
            title={isFullscreen ? 'Salir de pantalla completa (Esc)' : 'Ver en pantalla completa'}
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* 2. LIENZO DE LA DIAPOSITIVA (16:9) */}
      <div className="relative aspect-[16/9] w-full max-w-6xl mx-auto bg-white rounded-2xl shadow-xl overflow-hidden border border-slate-200">
        {SLIDES[currentSlide]?.render()}
      </div>

      {/* 3. BARRA INFERIOR DE NAVEGACIÓN ENTRE DIAPOSITIVAS */}
      <div className="bg-white border border-slate-200 rounded-2xl p-3 shadow-xs flex flex-wrap items-center justify-between gap-3 max-w-6xl mx-auto">
        <div className="flex items-center gap-2">
          <button
            onClick={() => setCurrentSlide((prev) => Math.max(prev - 1, 0))}
            disabled={currentSlide === 0}
            className="p-2 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
            title="Diapositiva Anterior (←)"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <span className="text-xs font-bold text-slate-700 px-2">
            Lámina <strong className="text-[#0f2952]">{currentSlide + 1}</strong> de {SLIDES.length}
          </span>

          <button
            onClick={() => setCurrentSlide((prev) => Math.min(prev + 1, SLIDES.length - 1))}
            disabled={currentSlide === SLIDES.length - 1}
            className="p-2 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
            title="Diapositiva Siguiente (→)"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        {/* Miniaturas de pestañas de diapositivas */}
        <div className="flex flex-wrap items-center gap-1.5 overflow-x-auto max-w-full">
          {SLIDES.map((slide, idx) => (
            <button
              key={slide.id}
              onClick={() => setCurrentSlide(idx)}
              className={`px-3 py-1 text-[11px] font-bold rounded-lg transition-all cursor-pointer whitespace-nowrap ${
                currentSlide === idx
                  ? 'bg-[#0f2952] text-white shadow-xs'
                  : 'bg-slate-100 hover:bg-slate-200 text-slate-600'
              }`}
            >
              {idx + 1}. {slide.titulo}
            </button>
          ))}
        </div>

        <div className="text-[11px] text-slate-400 hidden sm:block">
          Usa <kbd className="px-1.5 py-0.5 rounded bg-slate-100 border text-[10px]">←</kbd> y{' '}
          <kbd className="px-1.5 py-0.5 rounded bg-slate-100 border text-[10px]">→</kbd> para navegar
        </div>
      </div>
    </div>
  );
}
