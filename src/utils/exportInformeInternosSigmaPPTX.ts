/**
 * SIGMA · Generador PPTX para Informe de Proyectos Internos (Etapa 9)
 *
 * Reutiliza `pptxgenjs` + `jszip` siguiendo:
 * - `docs/sigma/INFORME_INTERNOS_SPEC.md` (10 láminas, parámetros visuales propios)
 * - `docs/sigma/CONTEXTO.md §10.2` (16:9 13,333 × 7,5 in, fondo blanco, Aptos Display / Aptos / Aptos Narrow)
 * - D7 Formato venezolano de números
 * - D17 Cero cifras escritas en código; si falta un dato, "Información no disponible"
 * - D24 CAPEX incluye Activos Productivos; Total OPEX = Flota + Infra
 * - D28 Proyectos Internos no lleva Mano de Obra: sin lámina de MOD de equipos móviles (9 láminas)
 */

import pptxgen from 'pptxgenjs';
import JSZip from 'jszip';
import { InformeInternosDataModel } from '../services/informeInternosDataService';
import { ComentarioLamimaMap } from '../services/informeExternosDataService';
import { formatLocaleVE, INFORMACION_NO_DISPONIBLE } from './formato';

/** D28: Proyectos Internos no lleva Mano de Obra; la lámina de MOD de equipos móviles no se genera. */
const INCLUIR_LAMINA_MOD_FLOTA = true;

const COLOR_NAVY = '002060';
const COLOR_PETROL = '156082';
const COLOR_LIGHT_BLUE = '6CB4D8';
const COLOR_SLATE_GRAY = '94A3B8';
const COLOR_CARD_BG = 'F2F2F2';
const COLOR_BORDER = 'AEAEAE';
const COLOR_TOTAL_BG = 'E2E8F0';
const COLOR_AXIS = '595959';
const COLOR_GREEN = '16A34A';
const COLOR_RED = 'C00000';
const COLOR_SPARK_BAR = '2F5597';
const COLOR_SPARK_MAX = 'C00000';
const COLOR_BLACK = '000000';
const COLOR_WHITE = 'FFFFFF';

const FONT_TITLE = 'Aptos Display';
const FONT_BODY = 'Aptos';
const FONT_TABLE = 'Aptos Narrow';

export interface ExportInformeInternosResult {
  blob: Blob;
  filename: string;
  totalLaminas: number;
}

function fmtVE(val: number | null | undefined, dec = 0): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return INFORMACION_NO_DISPONIBLE;
  return formatLocaleVE(val, {
    minimumFractionDigits: dec,
    maximumFractionDigits: dec,
    respetarToggleDecimales: false,
  });
}

function fmtUsd(val: number | null | undefined, dec = 0): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return INFORMACION_NO_DISPONIBLE;
  return `$ ${fmtVE(val, dec)}`;
}

function fmtVarText(val: number | null | undefined, refText?: string): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return 'Sin base anterior';
  if (Math.abs(val) < 0.05) return `0,0 %${refText ? ` ${refText}` : ''}`;
  const arrow = val > 0 ? '▲' : '▼';
  return `${arrow} ${fmtVE(Math.abs(val), 1)} %${refText ? ` ${refText}` : ''}`;
}

async function fetchImageAsDataUri(url: string): Promise<string | null> {
  if (typeof window === 'undefined' || typeof fetch === 'undefined') return null;
  try {
    const resp = await fetch(url);
    if (!resp.ok) return null;
    const blob = await resp.blob();
    return await new Promise<string | null>((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(typeof reader.result === 'string' ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

function addSlideHeader(slide: any, title: string, model: InformeInternosDataModel) {
  slide.addText(title, {
    x: 0.3,
    y: 0.22,
    w: 9.7,
    h: 0.44,
    fontFace: FONT_TITLE,
    fontSize: 22,
    bold: true,
    color: COLOR_BLACK,
    margin: 0,
  });

  if (model.esPreliminar || model.sinDatos) {
    const badgeText = model.sinDatos ? 'PENDIENTE DE CARGA' : 'PRELIMINAR (USO INTERNO)';
    slide.addShape('roundRect', {
      x: 10.1,
      y: 0.24,
      w: 2.93,
      h: 0.3,
      fill: { color: model.sinDatos ? 'FEF3C7' : 'FFF7ED' },
      line: { color: model.sinDatos ? 'D97706' : 'EA580C', pt: 0.75 },
      rectRadius: 0.08,
    });
    slide.addText(badgeText, {
      x: 10.1,
      y: 0.24,
      w: 2.93,
      h: 0.3,
      fontFace: FONT_BODY,
      fontSize: 9,
      bold: true,
      color: model.sinDatos ? '92400E' : '9A3412',
      align: 'center',
      valign: 'middle',
    });
  }
}

/**
 * Tarjeta KPI según INFORME_INTERNOS_SPEC.md §1:
 * Recuadro blanco con borde fino, banda superior #002060, etiqueta MAYÚSCULAS centrada,
 * valor en $ grande negrita y variación en gris pequeño debajo.
 */
function addInternosKpiCard(
  slide: any,
  x: number,
  y: number,
  w: number,
  h: number,
  label: string,
  value: string,
  subtext?: string
) {
  slide.addShape('rect', {
    x,
    y,
    w,
    h,
    fill: { color: COLOR_WHITE },
    line: { color: COLOR_BLACK, pt: 0.75 },
  });
  slide.addShape('rect', {
    x,
    y,
    w,
    h: 0.08,
    fill: { color: COLOR_NAVY },
    line: { color: COLOR_NAVY, pt: 0.25 },
  });
  slide.addText(label.toUpperCase(), {
    x: x + 0.06,
    y: y + 0.12,
    w: w - 0.12,
    h: 0.24,
    fontFace: FONT_BODY,
    fontSize: 10,
    bold: true,
    color: COLOR_NAVY,
    align: 'center',
    valign: 'middle',
    margin: 0,
  });
  slide.addText(value, {
    x: x + 0.06,
    y: y + 0.36,
    w: w - 0.12,
    h: 0.36,
    fontFace: FONT_BODY,
    fontSize: 19,
    bold: true,
    color: COLOR_BLACK,
    align: 'center',
    valign: 'middle',
    margin: 0,
  });
  if (subtext) {
    slide.addText(subtext, {
      x: x + 0.06,
      y: y + h - 0.26,
      w: w - 0.12,
      h: 0.22,
      fontFace: FONT_BODY,
      fontSize: 8.5,
      color: COLOR_AXIS,
      align: 'center',
      valign: 'middle',
      margin: 0,
    });
  }
}

function addLineChartInternos(
  slide: any,
  pptx: any,
  opts: {
    x: number;
    y: number;
    w: number;
    h: number;
    title: string;
    series: Array<{ name: string; labels: string[]; values: number[] }>;
    showDataLabels?: boolean;
  }
) {
  slide.addText(opts.title, {
    x: opts.x,
    y: opts.y,
    w: opts.w,
    h: 0.24,
    fontFace: FONT_BODY,
    fontSize: 11,
    bold: true,
    color: COLOR_NAVY,
    align: 'center',
    margin: 0,
  });
  const colors = [COLOR_PETROL, COLOR_LIGHT_BLUE, COLOR_SLATE_GRAY];
  slide.addChart(pptx.ChartType.line, opts.series, {
    x: opts.x,
    y: opts.y + 0.24,
    w: opts.w,
    h: opts.h - 0.24,
    showTitle: false,
    showLegend: opts.series.length > 1,
    legendPos: 'b',
    legendFontSize: 8.5,
    lineSize: 2.25,
    lineSmooth: true,
    chartColors: colors.slice(0, opts.series.length),
    showMarker: true,
    lineDataSymbol: 'circle',
    lineDataSymbolSize: 5,
    showValue: Boolean(opts.showDataLabels),
    dataLabelPosition: 't',
    dataLabelFontFace: FONT_BODY,
    dataLabelFontSize: 8.5,
    dataLabelColor: COLOR_BLACK,
    dataLabelFormatCode: '#,##0',
    catAxisLabelColor: COLOR_AXIS,
    catAxisLabelFontFace: FONT_BODY,
    catAxisLabelFontSize: 8.5,
    valAxisHidden: true,
    valGridLine: { style: 'none' },
    catGridLine: { style: 'none' },
  });
}

function addMiniSparkline(
  slide: any,
  pptx: any,
  x: number,
  y: number,
  w: number,
  h: number,
  serie: number[]
) {
  const vals = serie.length > 0 ? serie : [0];
  const maxVal = Math.max(...vals);
  const bgColors = vals.map((v) => (v === maxVal && maxVal > 0 ? COLOR_SPARK_MAX : COLOR_SPARK_BAR));
  slide.addShape('rect', {
    x,
    y,
    w,
    h,
    fill: { color: COLOR_BLACK },
    line: { color: COLOR_BLACK, pt: 0.25 },
  });
  slide.addChart(
    pptx.ChartType.bar,
    [{ name: 'Serie', labels: vals.map((_, i) => String(i + 1)), values: vals }],
    {
      x: x + 0.02,
      y: y + 0.02,
      w: w - 0.04,
      h: h - 0.04,
      barDir: 'col',
      barGapWidthPct: 25,
      chartColors: bgColors,
      showTitle: false,
      showLegend: false,
      showValue: false,
      catAxisHidden: true,
      valAxisHidden: true,
      valGridLine: { style: 'none' },
      catGridLine: { style: 'none' },
      plotArea: { fill: { color: COLOR_BLACK } },
    }
  );
}

function hdrCell(text: string, align: 'left' | 'right' | 'center' = 'left') {
  return {
    text,
    options: {
      bold: true,
      color: COLOR_WHITE,
      fill: { color: COLOR_NAVY },
      align,
      valign: 'middle' as const,
    },
  };
}

export async function generateInformeInternosPPTX(
  model: InformeInternosDataModel,
  comentariosEditados?: ComentarioLamimaMap
): Promise<ExportInformeInternosResult> {
  const PptxConstructor: any = (pptxgen as any).default || pptxgen;
  const pptx = new PptxConstructor();
  pptx.defineLayout({ name: 'TIMACA_16_9', width: 13.333, height: 7.5 });
  pptx.layout = 'TIMACA_16_9';
  pptx.author = 'TIMACA';
  pptx.company = 'TALLER INDUSTRIAL METALÚRGICO ANTONIO C.A. (TIMACA)';
  pptx.title = `Informe Gestión de Costos - ${model.mesNombre} ${model.anio} - Proyectos Internos`;

  const comentarios: ComentarioLamimaMap = {
    ...model.comentariosDefault,
    ...model.comentariosGuardados,
    ...(comentariosEditados || {}),
  };

  const getComentario = (clave: string): string =>
    comentarios[clave]?.trim() || model.comentariosDefault[clave] || INFORMACION_NO_DISPONIBLE;

  const [logoUri, bannerUri] = await Promise.all([
    fetchImageAsDataUri('/ppt-assets/image8.png').then((u) => u || fetchImageAsDataUri('/timaca-logo.png')),
    fetchImageAsDataUri('/ppt-assets/portada-banner-industrial.png'),
  ]);

  const refMesAnt = model.mesAnteriorNombre ? `vs ${model.mesAnteriorNombre}` : '';
  const mesesCols = model.mesesColumnas;
  const mesCortoNombre = (m: number) => {
    const nombres = ['', 'Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
    return nombres[m] || `M${m}`;
  };

  // ==================== LÁMINA 1: PORTADA ====================
  {
    const slide = pptx.addSlide();
    slide.background = { color: COLOR_WHITE };
    if (logoUri) {
      slide.addImage({ data: logoUri, x: 0.45, y: 0.35, w: 2.35, h: 0.8 });
    } else {
      slide.addText('TIMACA', {
        x: 0.45,
        y: 0.35,
        w: 2.5,
        h: 0.6,
        fontFace: FONT_TITLE,
        fontSize: 28,
        bold: true,
        color: COLOR_NAVY,
      });
    }

    slide.addText('INFORME GESTIÓN DE COSTOS', {
      x: 0.6,
      y: 1.75,
      w: 12.133,
      h: 1.0,
      fontFace: FONT_TITLE,
      fontSize: 48,
      bold: true,
      color: COLOR_NAVY,
      align: 'center',
      valign: 'middle',
    });

    slide.addText('PROYECTOS INTERNOS', {
      x: 0.6,
      y: 2.85,
      w: 12.133,
      h: 0.55,
      fontFace: FONT_TITLE,
      fontSize: 26,
      bold: true,
      color: COLOR_PETROL,
      align: 'center',
      valign: 'middle',
    });

    slide.addText(`${model.etiquetaPeriodo.toUpperCase()}`, {
      x: 0.6,
      y: 3.45,
      w: 12.133,
      h: 0.45,
      fontFace: FONT_BODY,
      fontSize: 22,
      color: COLOR_AXIS,
      align: 'center',
      valign: 'middle',
    });

    slide.addText(`${model.fechaCorteTexto} · ${model.etiquetaEstado}`, {
      x: 0.6,
      y: 4.05,
      w: 12.133,
      h: 0.32,
      fontFace: FONT_BODY,
      fontSize: 11,
      italic: true,
      color: COLOR_AXIS,
      align: 'center',
    });

    if (bannerUri) {
      slide.addImage({ data: bannerUri, x: 0, y: 5.35, w: 13.333, h: 1.45 });
    } else {
      slide.addShape('rect', {
        x: 0,
        y: 5.35,
        w: 13.333,
        h: 1.45,
        fill: { color: COLOR_NAVY },
      });
    }
  }

  // ==================== LÁMINA 2: RESUMEN EJECUTIVO ====================
  {
    const slide = pptx.addSlide();
    slide.background = { color: COLOR_WHITE };
    addSlideHeader(slide, `Resumen Ejecutivo – ${model.mesNombre} ${model.anio}`, model);

    const cards = [
      {
        label: 'PROYECTOS INTERNOS (CAPEX)',
        val: fmtUsd(model.lamina2.capexMes),
        sub: fmtVarText(model.lamina2.capexVarPct, refMesAnt),
      },
      {
        label: 'MANTTO. FLOTA (OPEX)',
        val: fmtUsd(model.lamina2.flotaMes),
        sub: fmtVarText(model.lamina2.flotaVarPct, refMesAnt),
      },
      {
        label: 'MANTTO. INFRAESTRUCTURA (OPEX)',
        val: fmtUsd(model.lamina2.infraMes),
        sub: fmtVarText(model.lamina2.infraVarPct, refMesAnt),
      },
      {
        label: 'TOTAL OPEX',
        val: fmtUsd(model.lamina2.totalOpex),
        sub:
          model.lamina2.opexAnt !== null
            ? `${fmtVarText(model.lamina2.opexVarPct, refMesAnt)} (${fmtVE(model.lamina2.opexAnt)})`
            : fmtVarText(model.lamina2.opexVarPct, refMesAnt),
      },
      {
        label: `TOTAL ${model.mesNombre.toUpperCase()}`,
        val: fmtUsd(model.lamina2.totalMes),
        sub: fmtVarText(model.lamina2.totalVarPct, refMesAnt),
      },
    ];

    const cw = 2.42;
    const gap = 0.15;
    cards.forEach((c, idx) => {
      addInternosKpiCard(slide, 0.3 + idx * (cw + gap), 0.78, cw, 1.04, c.label, c.val, c.sub);
    });

    // Línea EVOLUTIVO GENERAL (3 series)
    const labelsEvo = model.lamina2.serieEvolutivo.map((s) => s.mesCorto);
    addLineChartInternos(slide, pptx, {
      x: 0.3,
      y: 1.95,
      w: 7.45,
      h: 2.55,
      title: 'EVOLUTIVO GENERAL',
      series: [
        { name: 'CAPEX', labels: labelsEvo, values: model.lamina2.serieEvolutivo.map((s) => Math.round(s.capex)) },
        { name: 'Flota', labels: labelsEvo, values: model.lamina2.serieEvolutivo.map((s) => Math.round(s.flota)) },
        { name: 'Infraestructura', labels: labelsEvo, values: model.lamina2.serieEvolutivo.map((s) => Math.round(s.infra)) },
      ],
      showDataLabels: false,
    });

    // Torta DISTRIBUCIÓN CAPEX Y OPEX
    slide.addText(`DISTRIBUCIÓN CAPEX Y OPEX - ${model.mesNombre.toUpperCase()}`, {
      x: 7.95,
      y: 1.95,
      w: 5.08,
      h: 0.24,
      fontFace: FONT_BODY,
      fontSize: 11,
      bold: true,
      color: COLOR_NAVY,
      align: 'center',
    });
    slide.addChart(
      pptx.ChartType.pie,
      [
        {
          name: 'Distribución',
          labels: model.lamina2.distribucionTorta.map((d) => d.label),
          values: model.lamina2.distribucionTorta.map((d) => Math.max(0, Math.round(d.montoUsd))),
        },
      ],
      {
        x: 7.95,
        y: 2.2,
        w: 5.08,
        h: 2.3,
        showTitle: false,
        showLegend: true,
        legendPos: 'r',
        legendFontSize: 8.5,
        chartColors: [COLOR_PETROL, COLOR_LIGHT_BLUE, COLOR_SLATE_GRAY],
        showPercent: true,
        showValue: false,
        dataLabelColor: COLOR_WHITE,
        dataLabelFontSize: 9,
      }
    );

    // Tabla Descripción × Ene..Mes + Acum. Año ($)
    const headerRow = [
      hdrCell('Descripción', 'left'),
      ...mesesCols.map((m) => hdrCell(mesCortoNombre(m), 'right')),
      hdrCell(`Acum. ${model.anio} ($)`, 'right'),
    ];
    const bodyRows = model.lamina2.tabla.map((row) => {
      const isTotal = row.id === 'total';
      const fill = isTotal ? { color: COLOR_TOTAL_BG } : undefined;
      return [
        { text: row.label, options: { bold: isTotal, fill, align: 'left' } },
        ...mesesCols.map((m) => ({
          text: fmtVE(row.porMes[m] || 0),
          options: { bold: isTotal, fill, align: 'right' },
        })),
        { text: fmtVE(row.acumuladoUsd), options: { bold: true, fill, align: 'right' } },
      ];
    });
    slide.addTable([headerRow, ...bodyRows], {
      x: 0.3,
      y: 4.65,
      w: 12.73,
      fontFace: FONT_TABLE,
      fontSize: 10,
      border: { type: 'solid', pt: 0.5, color: COLOR_BORDER },
      rowH: 0.32,
    });
  }

  // ==================== LÁMINA 3: PROYECTOS INTERNOS – CAPEX ====================
  {
    const slide = pptx.addSlide();
    slide.background = { color: COLOR_WHITE };
    addSlideHeader(slide, `Proyectos Internos – CAPEX ${model.mesNombre} ${model.anio}`, model);

    const cw = 4.08;
    addInternosKpiCard(
      slide,
      0.3,
      0.78,
      cw,
      1.02,
      `TOTAL ${model.mesNombre.toUpperCase()}`,
      fmtUsd(model.lamina3.totalMesUsd),
      model.lamina3.totalMesAntUsd !== null
        ? `${fmtVarText(model.lamina3.variacionPct, refMesAnt)} (${fmtVE(model.lamina3.totalMesAntUsd)})`
        : fmtVarText(model.lamina3.variacionPct, refMesAnt)
    );
    addInternosKpiCard(
      slide,
      0.3 + cw + 0.24,
      0.78,
      cw,
      1.02,
      `TOTAL ACUMULADO ${model.anio}`,
      fmtUsd(model.lamina3.totalAnioConAjuste),
      `Ene–${mesCortoNombre(model.mesCorte)} ${model.anio}`
    );
    const mp = model.lamina3.mayorProyecto;
    addInternosKpiCard(
      slide,
      0.3 + (cw + 0.24) * 2,
      0.78,
      cw,
      1.02,
      `PROYECTO CON MAYOR GASTO ${model.mesNombre.toUpperCase()}`,
      mp ? fmtUsd(mp.montoMes) : INFORMACION_NO_DISPONIBLE,
      mp ? `${mp.cuentaAux} · ${mp.nombreCorto} (${fmtVarText(mp.variacionPct)})` : INFORMACION_NO_DISPONIBLE
    );

    addLineChartInternos(slide, pptx, {
      x: 0.3,
      y: 1.92,
      w: 12.73,
      h: 1.9,
      title: 'Evolutivo proyectos internos',
      series: [
        {
          name: 'CAPEX',
          labels: model.lamina3.serieEvolutivo.map((s) => s.mesCorto),
          values: model.lamina3.serieEvolutivo.map((s) => Math.round(s.montoUsd)),
        },
      ],
      showDataLabels: true,
    });

    const proyTodos = model.lamina3.proyectos;
    const proySlice =
      proyTodos.length <= 8
        ? proyTodos
        : (() => {
            const resto = proyTodos.slice(7);
            const porMes: Record<number, number> = {};
            for (const m of mesesCols) porMes[m] = resto.reduce((a, p) => a + (p.porMes[m] || 0), 0);
            return [
              ...proyTodos.slice(0, 7),
              {
                ...resto[0],
                cuentaAux: 'Otros',
                nombreCorto: `${resto.length} cuentas más`,
                monto2025: resto.reduce((a, p) => a + p.monto2025, 0),
                ajuste2025: resto.reduce((a, p) => a + p.ajuste2025, 0),
                porMes,
                totalAnioConAjuste: resto.reduce((a, p) => a + p.totalAnioConAjuste, 0),
              },
            ];
          })();
    const hdr = [
      hdrCell('Cta. Auxiliar', 'left'),
      hdrCell('Proyecto', 'left'),
      hdrCell('2025', 'right'),
      hdrCell('Aj. 2025', 'right'),
      ...mesesCols.map((m) => hdrCell(mesCortoNombre(m), 'right')),
      hdrCell(`Total ${model.anio}`, 'right'),
    ];
    const rows = proySlice.map((p) => [
      { text: p.cuentaAux, options: { align: 'left' } },
      { text: p.nombreCorto, options: { align: 'left' } },
      { text: fmtVE(p.monto2025), options: { align: 'right' } },
      { text: fmtVE(p.ajuste2025), options: { align: 'right' } },
      ...mesesCols.map((m) => ({ text: fmtVE(p.porMes[m] || 0), options: { align: 'right' } })),
      { text: fmtVE(p.totalAnioConAjuste), options: { bold: true, align: 'right' } },
    ]);
    rows.push([
      { text: 'Total', options: { bold: true, fill: { color: COLOR_TOTAL_BG }, align: 'left' } },
      { text: '', options: { bold: true, fill: { color: COLOR_TOTAL_BG }, align: 'left' } },
      { text: fmtVE(model.lamina3.total2025), options: { bold: true, fill: { color: COLOR_TOTAL_BG }, align: 'right' } },
      { text: fmtVE(model.lamina3.totalAjuste2025), options: { bold: true, fill: { color: COLOR_TOTAL_BG }, align: 'right' } },
      ...mesesCols.map((m) => ({
        text: fmtVE(model.lamina3.totalPorMes[m] || 0),
        options: { bold: true, fill: { color: COLOR_TOTAL_BG }, align: 'right' },
      })),
      { text: fmtVE(model.lamina3.totalAnioConAjuste), options: { bold: true, fill: { color: COLOR_TOTAL_BG }, align: 'right' } },
    ]);

    slide.addTable([hdr, ...rows], {
      x: 0.3,
      y: 3.92,
      w: 12.73,
      fontFace: FONT_TABLE,
      fontSize: 8,
      border: { type: 'solid', pt: 0.5, color: COLOR_BORDER },
      rowH: 0.24,
      autoPage: false,
    });

    slide.addText(getComentario('lamina-3-capex-nota'), {
      x: 0.3,
      y: 7.05,
      w: 12.73,
      h: 0.32,
      fontFace: FONT_BODY,
      fontSize: 10,
      italic: true,
      color: COLOR_AXIS,
    });
  }

  // ==================== LÁMINA 4: VARIACIÓN POR PROYECTO ====================
  {
    const slide = pptx.addSlide();
    slide.background = { color: COLOR_WHITE };
    addSlideHeader(
      slide,
      `Variación Por Proyecto – ${model.mesAnteriorNombre || 'Anterior'} vs ${model.mesNombre} ${model.anio}`,
      model
    );

    const barras = [...model.lamina4.barras].reverse();
    if (barras.length > 0) {
      slide.addChart(
        pptx.ChartType.bar,
        [
          {
            name: model.mesAnteriorNombre || 'Mes anterior',
            labels: barras.map((b) => b.nombreCorto),
            values: barras.map((b) => Math.round(b.montoMesAnt || 0)),
          },
          {
            name: model.mesNombre,
            labels: barras.map((b) => b.nombreCorto),
            values: barras.map((b) => Math.round(b.montoMes)),
          },
        ],
        {
          x: 0.3,
          y: 0.85,
          w: 7.3,
          h: 6.25,
          barDir: 'bar',
          barGrouping: 'clustered',
          chartColors: [COLOR_SLATE_GRAY, COLOR_NAVY],
          showTitle: false,
          showLegend: true,
          legendPos: 't',
          legendFontSize: 9.5,
          showValue: true,
          dataLabelFormatCode: '#,##0',
          dataLabelFontSize: 8.5,
          catAxisLabelFontSize: 9,
          valAxisHidden: true,
          valGridLine: { style: 'none' },
          catGridLine: { style: 'none' },
        }
      );
    } else {
      slide.addText(INFORMACION_NO_DISPONIBLE, {
        x: 0.3,
        y: 3.5,
        w: 7.3,
        h: 0.5,
        fontFace: FONT_BODY,
        fontSize: 14,
        color: COLOR_AXIS,
        align: 'center',
      });
    }

    // Columna derecha con 4 tarjetas de variación (sin flecha si 0 %)
    model.lamina4.tarjetas.slice(0, 4).forEach((t, idx) => {
      const y = 0.88 + idx * 1.56;
      slide.addShape('rect', {
        x: 7.85,
        y,
        w: 5.18,
        h: 1.42,
        fill: { color: COLOR_WHITE },
        line: { color: COLOR_BORDER, pt: 0.75 },
      });

      const pct = t.variacionPct;
      const isZero = pct === null || Math.abs(pct) < 0.05;
      const isUp = pct !== null && pct >= 0.05;
      const arrow = isZero ? '' : isUp ? '▲ ' : '▼ ';
      const colorPct = isZero ? COLOR_AXIS : isUp ? COLOR_GREEN : COLOR_RED;
      const pctTxt =
        pct === null ? 'Sin base' : `${arrow}${fmtVE(Math.abs(pct), 1)} %`;

      slide.addText(t.nombreCorto, {
        x: 8.0,
        y: y + 0.08,
        w: 3.4,
        h: 0.28,
        fontFace: FONT_BODY,
        fontSize: 11,
        bold: true,
        color: COLOR_BLACK,
      });
      slide.addText(pctTxt, {
        x: 11.4,
        y: y + 0.08,
        w: 1.5,
        h: 0.28,
        fontFace: FONT_BODY,
        fontSize: 11,
        bold: true,
        color: colorPct,
        align: 'right',
      });
      slide.addText(fmtUsd(t.montoMesUsd), {
        x: 8.0,
        y: y + 0.38,
        w: 4.88,
        h: 0.34,
        fontFace: FONT_BODY,
        fontSize: 18,
        bold: true,
        color: COLOR_NAVY,
      });
      slide.addText(getComentario(t.claveComentario), {
        x: 8.0,
        y: y + 0.76,
        w: 4.88,
        h: 0.58,
        fontFace: FONT_BODY,
        fontSize: 9,
        italic: true,
        color: COLOR_SLATE_GRAY,
        valign: 'top',
      });
    });
  }

  // ==================== LÁMINA 5: VOCES DE GASTO CAPEX ====================
  {
    const slide = pptx.addSlide();
    slide.background = { color: COLOR_WHITE };
    addSlideHeader(slide, `Voces de Gasto – Top 80% | Proyectos Internos (CAPEX) ${model.mesNombre} ${model.anio}`, model);

    const cols = model.lamina5.proyectosColumnas;
    const hdr = [
      hdrCell('Voz de gasto', 'left'),
      ...cols.map((c) => hdrCell(c.nombreCorto, 'right')),
      hdrCell('Otros', 'right'),
      hdrCell(`Total ${model.mesNombre}`, 'right'),
    ];
    const rows: any[] = [];
    const pushGrupo = (
      titulo: string,
      filas: typeof model.lamina5.filasMateriales,
      subProy: Record<string, number>,
      subOtros: number,
      subTotal: number
    ) => {
      rows.push([
        { text: titulo, options: { bold: true, fill: { color: COLOR_CARD_BG }, color: COLOR_NAVY, align: 'left' } },
        ...cols.map(() => ({ text: '', options: { fill: { color: COLOR_CARD_BG } } })),
        { text: '', options: { fill: { color: COLOR_CARD_BG } } },
        { text: '', options: { fill: { color: COLOR_CARD_BG } } },
      ]);
      const visibles =
        filas.length <= 5
          ? filas
          : [
              ...filas.slice(0, 4),
              (() => {
                const resto = filas.slice(4);
                const porProyecto: Record<string, number> = {};
                for (const c of cols) porProyecto[c.cuentaAux] = resto.reduce((a, f) => a + (f.porProyecto[c.cuentaAux] || 0), 0);
                return {
                  ...resto[0],
                  vozGasto: 'Otras voces',
                  porProyecto,
                  otrosUsd: resto.reduce((a, f) => a + f.otrosUsd, 0),
                  totalUsd: resto.reduce((a, f) => a + f.totalUsd, 0),
                };
              })(),
            ];
      for (const f of visibles) {
        rows.push([
          { text: f.vozGasto, options: { align: 'left' } },
          ...cols.map((c) => ({ text: fmtVE(f.porProyecto[c.cuentaAux] || 0), options: { align: 'right' } })),
          { text: fmtVE(f.otrosUsd), options: { align: 'right' } },
          { text: fmtVE(f.totalUsd), options: { bold: true, align: 'right' } },
        ]);
      }
      rows.push([
        { text: `Subtotal ${titulo}`, options: { bold: true, fill: { color: COLOR_TOTAL_BG }, align: 'left' } },
        ...cols.map((c) => ({ text: fmtVE(subProy[c.cuentaAux] || 0), options: { bold: true, fill: { color: COLOR_TOTAL_BG }, align: 'right' } })),
        { text: fmtVE(subOtros), options: { bold: true, fill: { color: COLOR_TOTAL_BG }, align: 'right' } },
        { text: fmtVE(subTotal), options: { bold: true, fill: { color: COLOR_TOTAL_BG }, align: 'right' } },
      ]);
    };

    pushGrupo(
      'Materiales Directos',
      model.lamina5.filasMateriales,
      model.lamina5.subtotalMaterialesPorProyecto,
      model.lamina5.subtotalMaterialesOtros,
      model.lamina5.subtotalMaterialesTotal
    );
    pushGrupo(
      'Servicios Directos',
      model.lamina5.filasServicios,
      model.lamina5.subtotalServiciosPorProyecto,
      model.lamina5.subtotalServiciosOtros,
      model.lamina5.subtotalServiciosTotal
    );
    rows.push([
      { text: 'Total General', options: { bold: true, color: COLOR_WHITE, fill: { color: COLOR_NAVY }, align: 'left' } },
      ...cols.map((c) => ({
        text: fmtVE(model.lamina5.totalGeneralPorProyecto[c.cuentaAux] || 0),
        options: { bold: true, color: COLOR_WHITE, fill: { color: COLOR_NAVY }, align: 'right' },
      })),
      { text: fmtVE(model.lamina5.totalGeneralOtros), options: { bold: true, color: COLOR_WHITE, fill: { color: COLOR_NAVY }, align: 'right' } },
      { text: fmtVE(model.lamina5.totalGeneral), options: { bold: true, color: COLOR_WHITE, fill: { color: COLOR_NAVY }, align: 'right' } },
    ]);

    slide.addTable([hdr, ...rows], {
      x: 0.3,
      y: 0.8,
      w: 7.75,
      fontFace: FONT_TABLE,
      fontSize: 8.5,
      border: { type: 'solid', pt: 0.5, color: COLOR_BORDER },
      rowH: 0.24,
    });

    // Derecha arriba: Detalle de las Principales Voces de Gasto
    slide.addText('Detalle de las Principales Voces de Gasto', {
      x: 8.25,
      y: 0.8,
      w: 4.78,
      h: 0.26,
      fontFace: FONT_BODY,
      fontSize: 11,
      bold: true,
      color: COLOR_NAVY,
    });
    slide.addShape('roundRect', {
      x: 8.25,
      y: 1.08,
      w: 4.78,
      h: 2.35,
      fill: { color: COLOR_CARD_BG },
      line: { color: COLOR_BORDER, pt: 0.75 },
      rectRadius: 0.06,
    });
    slide.addText(getComentario('lamina-5-detalle-voces').toUpperCase(), {
      x: 8.38,
      y: 1.16,
      w: 4.52,
      h: 2.2,
      fontFace: FONT_BODY,
      fontSize: 9.5,
      color: COLOR_BLACK,
      valign: 'top',
    });

    // Derecha abajo: TOP VOCES DE GASTOS
    slide.addText('TOP VOCES DE GASTOS', {
      x: 8.25,
      y: 3.55,
      w: 4.78,
      h: 0.24,
      fontFace: FONT_BODY,
      fontSize: 11,
      bold: true,
      color: COLOR_NAVY,
      align: 'center',
    });
    const topVoces = [...model.lamina5.topVocesBarras].reverse();
    if (topVoces.length > 0) {
      slide.addChart(
        pptx.ChartType.bar,
        [
          {
            name: 'USD',
            labels: topVoces.map((v) => v.vozGasto),
            values: topVoces.map((v) => Math.round(v.totalUsd)),
          },
        ],
        {
          x: 8.25,
          y: 3.8,
          w: 4.78,
          h: 3.35,
          barDir: 'bar',
          chartColors: [COLOR_NAVY],
          showTitle: false,
          showLegend: false,
          showValue: true,
          dataLabelFormatCode: '#,##0',
          dataLabelFontSize: 8.5,
          catAxisLabelFontSize: 8.5,
          valAxisHidden: true,
          valGridLine: { style: 'none' },
          catGridLine: { style: 'none' },
        }
      );
    }
  }

  // ==================== LÁMINA 6: MANTTO. FLOTA – OPEX ====================
  {
    const slide = pptx.addSlide();
    slide.background = { color: COLOR_WHITE };
    addSlideHeader(slide, `Mantto. Flota – OPEX ${model.mesNombre} ${model.anio}`, model);

    const cw = 4.08;
    addInternosKpiCard(
      slide,
      0.3,
      0.76,
      cw,
      0.98,
      `TOTAL ${model.mesNombre.toUpperCase()}`,
      fmtUsd(model.lamina6.totalMesUsd),
      fmtVarText(model.lamina6.variacionPct, refMesAnt)
    );
    addInternosKpiCard(
      slide,
      0.3 + cw + 0.24,
      0.76,
      cw,
      0.98,
      `TOTAL ACUMULADO ${model.anio}`,
      fmtUsd(model.lamina6.acumuladoAnioUsd),
      `Ene–${mesCortoNombre(model.mesCorte)} ${model.anio}`
    );
    const eqMax = model.lamina6.equipoMayorVar;
    addInternosKpiCard(
      slide,
      0.3 + (cw + 0.24) * 2,
      0.76,
      cw,
      0.98,
      `EQUIPO CON MAYOR VARIACIÓN ${model.mesNombre.toUpperCase()}`,
      eqMax ? fmtUsd(eqMax.montoMes) : INFORMACION_NO_DISPONIBLE,
      eqMax ? `${eqMax.nombreCorto} (${fmtVarText(eqMax.variacionPct)})` : INFORMACION_NO_DISPONIBLE
    );

    addLineChartInternos(slide, pptx, {
      x: 0.3,
      y: 1.84,
      w: 6.25,
      h: 2.05,
      title: 'EVOLUTIVO EQUIPOS MÓVILES',
      series: [
        {
          name: 'Flota',
          labels: model.lamina6.serieEvolutivoTotal.map((s) => s.mesCorto),
          values: model.lamina6.serieEvolutivoTotal.map((s) => Math.round(s.montoUsd)),
        },
      ],
      showDataLabels: true,
    });

    addLineChartInternos(slide, pptx, {
      x: 6.78,
      y: 1.84,
      w: 6.25,
      h: 2.05,
      title: 'EVOLUTIVO',
      series: [
        {
          name: 'Grúas',
          labels: model.lamina6.serieGruasVsOtros.map((s) => s.mesCorto),
          values: model.lamina6.serieGruasVsOtros.map((s) => Math.round(s.gruasUsd)),
        },
        {
          name: 'Otros equipos',
          labels: model.lamina6.serieGruasVsOtros.map((s) => s.mesCorto),
          values: model.lamina6.serieGruasVsOtros.map((s) => Math.round(s.otrosUsd)),
        },
      ],
      showDataLabels: false,
    });

    // Tabla por tipo de equipo
    const hdr = [
      hdrCell('Tipo de equipo', 'left'),
      hdrCell('Aj. 2025', 'right'),
      ...mesesCols.map((m) => hdrCell(mesCortoNombre(m), 'right')),
      hdrCell(`Total ${model.anio}`, 'right'),
    ];
    const rows = model.lamina6.porGrupo.map((g) => [
      { text: g.grupo, options: { align: 'left' } },
      { text: fmtVE(g.ajuste2025), options: { align: 'right' } },
      ...mesesCols.map((m) => ({ text: fmtVE(g.porMes[m] || 0), options: { align: 'right' } })),
      { text: fmtVE(g.totalAnio), options: { bold: true, align: 'right' } },
    ]);
    rows.push([
      { text: 'Total', options: { bold: true, fill: { color: COLOR_TOTAL_BG }, align: 'left' } },
      { text: fmtVE(model.lamina6.totalAjuste2025), options: { bold: true, fill: { color: COLOR_TOTAL_BG }, align: 'right' } },
      ...mesesCols.map((m) => ({
        text: fmtVE(model.lamina6.totalPorMes[m] || 0),
        options: { bold: true, fill: { color: COLOR_TOTAL_BG }, align: 'right' },
      })),
      { text: fmtVE(model.lamina6.totalAnio), options: { bold: true, fill: { color: COLOR_TOTAL_BG }, align: 'right' } },
    ]);
    slide.addTable([hdr, ...rows], {
      x: 0.3,
      y: 4.02,
      w: 7.4,
      fontFace: FONT_TABLE,
      fontSize: 8.5,
      border: { type: 'solid', pt: 0.5, color: COLOR_BORDER },
      rowH: 0.27,
    });

    // Barras TOP 10 EQUIPOS CON MAYOR GASTO
    slide.addText('TOP 10 EQUIPOS CON MAYOR GASTO', {
      x: 7.9,
      y: 4.02,
      w: 5.13,
      h: 0.24,
      fontFace: FONT_BODY,
      fontSize: 10.5,
      bold: true,
      color: COLOR_NAVY,
      align: 'center',
    });
    const top10 = [...model.lamina6.top10Equipos].reverse();
    if (top10.length > 0) {
      slide.addChart(
        pptx.ChartType.bar,
        [
          {
            name: model.mesNombre,
            labels: top10.map((e) => e.nombreCorto),
            values: top10.map((e) => Math.round(e.montoMes)),
          },
        ],
        {
          x: 7.9,
          y: 4.26,
          w: 5.13,
          h: 2.95,
          barDir: 'bar',
          chartColors: [COLOR_NAVY],
          showTitle: false,
          showLegend: false,
          showValue: true,
          dataLabelFormatCode: '#,##0',
          dataLabelFontSize: 8,
          catAxisLabelFontSize: 8,
          valAxisHidden: true,
          valGridLine: { style: 'none' },
          catGridLine: { style: 'none' },
        }
      );
    }
  }

  // ==================== LÁMINA 7: VOCES DE GASTO FLOTA ====================
  {
    const slide = pptx.addSlide();
    slide.background = { color: COLOR_WHITE };
    addSlideHeader(slide, `Voces de Gasto – Top 80% | Mantto. Flota (OPEX) - ${model.mesNombre} ${model.anio}`, model);

    const grupos = model.lamina7.grupos;
    const hdr = [
      hdrCell('Voz de gasto', 'left'),
      ...grupos.map((g) => hdrCell(g, 'right')),
      hdrCell(`Total ${model.mesNombre}`, 'right'),
    ];
    const rows: any[] = [];
    const pushFlotaGrupo = (
      titulo: string,
      filas: typeof model.lamina7.filasMateriales,
      subtotal: Record<string, number>,
      total: number
    ) => {
      rows.push([
        { text: titulo, options: { bold: true, fill: { color: COLOR_CARD_BG }, color: COLOR_NAVY, align: 'left' } },
        ...grupos.map(() => ({ text: '', options: { fill: { color: COLOR_CARD_BG } } })),
        { text: '', options: { fill: { color: COLOR_CARD_BG } } },
      ]);
      const visibles =
        filas.length <= 3
          ? filas
          : [
              ...filas.slice(0, 2),
              (() => {
                const resto = filas.slice(2);
                const porGrupo = {} as Record<string, number>;
                for (const g of grupos) porGrupo[g] = resto.reduce((a, f) => a + ((f.porGrupo as Record<string, number>)[g] || 0), 0);
                return { ...resto[0], vozGasto: 'Otras voces', porGrupo, totalUsd: resto.reduce((a, f) => a + f.totalUsd, 0) };
              })(),
            ];
      for (const f of visibles) {
        rows.push([
          { text: f.vozGasto, options: { align: 'left' } },
          ...grupos.map((g) => ({ text: fmtVE(f.porGrupo[g] || 0), options: { align: 'right' } })),
          { text: fmtVE(f.totalUsd), options: { bold: true, align: 'right' } },
        ]);
      }
      rows.push([
        { text: `Total ${titulo}`, options: { bold: true, fill: { color: COLOR_TOTAL_BG }, align: 'left' } },
        ...grupos.map((g) => ({ text: fmtVE(subtotal[g] || 0), options: { bold: true, fill: { color: COLOR_TOTAL_BG }, align: 'right' } })),
        { text: fmtVE(total), options: { bold: true, fill: { color: COLOR_TOTAL_BG }, align: 'right' } },
      ]);
    };

    pushFlotaGrupo('Materiales Directos', model.lamina7.filasMateriales, model.lamina7.subtotalMateriales, model.lamina7.totalMateriales);
    pushFlotaGrupo('Servicios Directos', model.lamina7.filasServicios, model.lamina7.subtotalServicios, model.lamina7.totalServicios);
    // D28: Internos no lleva Mano de Obra; el bloque solo aparece si algún día hubiera datos.
    if (Math.abs(model.lamina7.totalMod) > 0.01) {
      pushFlotaGrupo('Mano de Obra Directa', model.lamina7.filasMod, model.lamina7.subtotalMod, model.lamina7.totalMod);
    }

    rows.push([
      { text: 'Total costos directos', options: { bold: true, color: COLOR_WHITE, fill: { color: COLOR_NAVY }, align: 'left' } },
      ...grupos.map((g) => ({
        text: fmtVE(model.lamina7.totalDirectosPorGrupo[g] || 0),
        options: { bold: true, color: COLOR_WHITE, fill: { color: COLOR_NAVY }, align: 'right' },
      })),
      { text: fmtVE(model.lamina7.totalCostosDirectos), options: { bold: true, color: COLOR_WHITE, fill: { color: COLOR_NAVY }, align: 'right' } },
    ]);

    slide.addTable([hdr, ...rows], {
      x: 0.3,
      y: 0.78,
      w: 8.3,
      fontFace: FONT_TABLE,
      fontSize: 7.5,
      border: { type: 'solid', pt: 0.5, color: COLOR_BORDER },
      rowH: 0.21,
      autoPage: false,
    });

    slide.addText('Detalle de las Principales Voces de Gasto', {
      x: 8.8,
      y: 0.78,
      w: 4.23,
      h: 0.26,
      fontFace: FONT_BODY,
      fontSize: 11,
      bold: true,
      color: COLOR_NAVY,
    });
    slide.addShape('roundRect', {
      x: 8.8,
      y: 1.06,
      w: 4.23,
      h: 2.75,
      fill: { color: COLOR_CARD_BG },
      line: { color: COLOR_BORDER, pt: 0.75 },
      rectRadius: 0.06,
    });
    slide.addText(getComentario('lamina-7-detalle-voces').toUpperCase(), {
      x: 8.92,
      y: 1.14,
      w: 4.0,
      h: 2.6,
      fontFace: FONT_BODY,
      fontSize: 9,
      color: COLOR_BLACK,
      valign: 'top',
    });

    slide.addText('DISTRIBUCIÓN', {
      x: 8.8,
      y: 3.92,
      w: 4.23,
      h: 0.24,
      fontFace: FONT_BODY,
      fontSize: 11,
      bold: true,
      color: COLOR_NAVY,
      align: 'center',
    });
    slide.addChart(
      pptx.ChartType.pie,
      [
        {
          name: 'Distribución',
          labels: model.lamina7.distribucionTorta.filter((d) => Math.abs(d.montoUsd) > 0.01).map((d) => d.label),
          values: model.lamina7.distribucionTorta.filter((d) => Math.abs(d.montoUsd) > 0.01).map((d) => Math.max(0, Math.round(d.montoUsd))),
        },
      ],
      {
        x: 8.8,
        y: 4.18,
        w: 4.23,
        h: 2.95,
        showTitle: false,
        showLegend: true,
        legendPos: 'r',
        legendFontSize: 8.5,
        chartColors: [COLOR_PETROL, COLOR_LIGHT_BLUE, COLOR_SLATE_GRAY],
        showPercent: true,
        showValue: false,
        dataLabelColor: COLOR_WHITE,
        dataLabelFontSize: 9,
      }
    );
  }

  // ==================== LÁMINA 8: MOD EQUIPOS MÓVILES ====================
  // D28: se quita del informe (Proyectos Internos no lleva Mano de Obra). Se conserva el código.
  if (INCLUIR_LAMINA_MOD_FLOTA) {
    const slide = pptx.addSlide();
    slide.background = { color: COLOR_WHITE };
    addSlideHeader(
      slide,
      `Mantto. Equipos Móviles – OPEX: Mano de Obra Directa ${model.mesNombre} ${model.anio}`,
      model
    );

    const mod = model.lamina8;
    const cw = 4.08;
    addInternosKpiCard(
      slide,
      0.3,
      0.8,
      cw,
      1.02,
      'N° DE TRABAJADORES',
      mod.disponible ? fmtVE(mod.totalTrabajadores) : INFORMACION_NO_DISPONIBLE,
      mod.nota || undefined
    );
    addInternosKpiCard(
      slide,
      0.3 + cw + 0.24,
      0.8,
      cw,
      1.02,
      'HORAS HOMBRE TOTALES',
      mod.disponible ? `${fmtVE(mod.totalHoras, 1)} HH` : INFORMACION_NO_DISPONIBLE
    );
    addInternosKpiCard(
      slide,
      0.3 + (cw + 0.24) * 2,
      0.8,
      cw,
      1.02,
      'COSTO TOTAL MOD',
      mod.disponible ? fmtUsd(mod.totalCostoUsd) : INFORMACION_NO_DISPONIBLE
    );

    if (mod.disponible && mod.porGrupo.length > 0) {
      const hdr = [
        hdrCell('Tipo de equipo', 'left'),
        hdrCell('Cant. trabajadores', 'right'),
        hdrCell('Total HH', 'right'),
        hdrCell('Tarifa promedio ($/HR)', 'right'),
        hdrCell('Costo total MOD ($)', 'right'),
      ];
      const rows: pptxgen.TableRow[] = mod.porGrupo.map((g) => [
        { text: g.grupo, options: { align: 'left' } },
        { text: fmtVE(g.trabajadores), options: { align: 'right' } },
        { text: fmtVE(g.horas, 1), options: { align: 'right' } },
        { text: fmtUsd(g.tarifaPromedio, 2), options: { align: 'right' } },
        { text: fmtUsd(g.costoUsd), options: { bold: true, align: 'right' } },
      ]);
      const tarifaGlobal = mod.totalHoras > 0 ? mod.totalCostoUsd / mod.totalHoras : 0;
      rows.push([
        { text: 'Total', options: { bold: true, fill: { color: COLOR_TOTAL_BG }, align: 'left' } },
        { text: fmtVE(mod.totalTrabajadores), options: { bold: true, fill: { color: COLOR_TOTAL_BG }, align: 'right' } },
        { text: fmtVE(mod.totalHoras, 1), options: { bold: true, fill: { color: COLOR_TOTAL_BG }, align: 'right' } },
        { text: fmtUsd(tarifaGlobal, 2), options: { bold: true, fill: { color: COLOR_TOTAL_BG }, align: 'right' } },
        { text: fmtUsd(mod.totalCostoUsd), options: { bold: true, fill: { color: COLOR_TOTAL_BG }, align: 'right' } },
      ]);
      slide.addTable([hdr, ...rows], {
        x: 0.3,
        y: 2.05,
        w: 6.8,
        fontFace: FONT_TABLE,
        fontSize: 9.5,
        border: { type: 'solid', pt: 0.5, color: COLOR_BORDER },
        rowH: 0.34,
      });

      slide.addText('EVOLUTIVO MANO DE OBRA DIRECTA', {
        x: 7.35,
        y: 2.05,
        w: 5.68,
        h: 0.24,
        fontFace: FONT_BODY,
        fontSize: 11,
        bold: true,
        color: COLOR_NAVY,
        align: 'center',
      });
      if (mod.porSemana.length > 0) {
        slide.addChart(
          pptx.ChartType.bar,
          [
            {
              name: 'Costo MOD ($)',
              labels: mod.porSemana.map((s) => s.etiqueta),
              values: mod.porSemana.map((s) => Math.round(s.costoUsd)),
            },
          ],
          {
            x: 7.35,
            y: 2.35,
            w: 5.68,
            h: 4.5,
            barDir: 'col',
            chartColors: [COLOR_PETROL],
            showTitle: false,
            showLegend: false,
            showValue: true,
            dataLabelFormatCode: '#,##0',
            dataLabelFontSize: 9,
            catAxisLabelFontSize: 9,
            valAxisHidden: true,
            valGridLine: { style: 'none' },
            catGridLine: { style: 'none' },
          }
        );
      }
    } else {
      slide.addText(mod.nota || INFORMACION_NO_DISPONIBLE, {
        x: 0.3,
        y: 3.2,
        w: 12.73,
        h: 0.6,
        fontFace: FONT_BODY,
        fontSize: 14,
        italic: true,
        color: COLOR_AXIS,
        align: 'center',
      });
    }
  }

  // ==================== LÁMINA 9: MANTTO. INFRAESTRUCTURA ====================
  {
    const slide = pptx.addSlide();
    slide.background = { color: COLOR_WHITE };
    addSlideHeader(slide, `Mantto. Infraestructura – OPEX ${model.mesNombre} ${model.anio}`, model);

    const cw = 4.08;
    addInternosKpiCard(
      slide,
      0.3,
      0.78,
      cw,
      1.0,
      `TOTAL ${model.mesNombre.toUpperCase()}`,
      fmtUsd(model.lamina9.totalMesUsd),
      fmtVarText(model.lamina9.variacionPct, refMesAnt)
    );
    addInternosKpiCard(
      slide,
      0.3 + cw + 0.24,
      0.78,
      cw,
      1.0,
      `TOTAL ACUMULADO ${model.anio}`,
      fmtUsd(model.lamina9.acumuladoAnioUsd),
      `Ene–${mesCortoNombre(model.mesCorte)} ${model.anio}`
    );
    const mi = model.lamina9.mayorIncremento;
    addInternosKpiCard(
      slide,
      0.3 + (cw + 0.24) * 2,
      0.78,
      cw,
      1.0,
      `PROYECTO CON MAYOR INCREMENTO ${model.mesNombre.toUpperCase()}`,
      mi ? fmtUsd(mi.montoMes) : INFORMACION_NO_DISPONIBLE,
      mi ? `${mi.cuentaAux} · ${mi.nombreCorto} (${fmtVarText(mi.variacionPct)})` : INFORMACION_NO_DISPONIBLE
    );

    addLineChartInternos(slide, pptx, {
      x: 0.3,
      y: 1.9,
      w: 6.25,
      h: 2.15,
      title: 'EVOLUTIVO',
      series: [
        {
          name: 'Infraestructura',
          labels: model.lamina9.serieEvolutivo.map((s) => s.mesCorto),
          values: model.lamina9.serieEvolutivo.map((s) => Math.round(s.montoUsd)),
        },
      ],
      showDataLabels: true,
    });

    slide.addText('VARIACIÓN POR CTA AUXILIAR', {
      x: 6.78,
      y: 1.9,
      w: 6.25,
      h: 0.24,
      fontFace: FONT_BODY,
      fontSize: 11,
      bold: true,
      color: COLOR_NAVY,
      align: 'center',
    });
    const barrasInf = [...model.lamina9.barrasVariacion].reverse();
    if (barrasInf.length > 0) {
      slide.addChart(
        pptx.ChartType.bar,
        [
          {
            name: model.mesAnteriorNombre || 'Mes anterior',
            labels: barrasInf.map((b) => b.nombreCorto),
            values: barrasInf.map((b) => Math.round(b.montoMesAnt || 0)),
          },
          {
            name: model.mesNombre,
            labels: barrasInf.map((b) => b.nombreCorto),
            values: barrasInf.map((b) => Math.round(b.montoMes)),
          },
        ],
        {
          x: 6.78,
          y: 2.15,
          w: 6.25,
          h: 1.9,
          barDir: 'bar',
          barGrouping: 'clustered',
          chartColors: [COLOR_SLATE_GRAY, COLOR_NAVY],
          showTitle: false,
          showLegend: true,
          legendPos: 't',
          legendFontSize: 8.5,
          showValue: true,
          dataLabelFormatCode: '#,##0',
          dataLabelFontSize: 8,
          catAxisLabelFontSize: 8,
          valAxisHidden: true,
          valGridLine: { style: 'none' },
          catGridLine: { style: 'none' },
        }
      );
    }

    const hdr = [
      hdrCell('Cta. Auxiliar', 'left'),
      hdrCell('Proyecto', 'left'),
      hdrCell('Aj. 2025', 'right'),
      ...mesesCols.map((m) => hdrCell(mesCortoNombre(m), 'right')),
      hdrCell(`Total ${model.anio}`, 'right'),
    ];
    const ctasTodas = model.lamina9.cuentas;
    const ctasSlice =
      ctasTodas.length <= 8
        ? ctasTodas
        : (() => {
            const resto = ctasTodas.slice(7);
            const porMes: Record<number, number> = {};
            for (const m of mesesCols) porMes[m] = resto.reduce((a, c) => a + (c.porMes[m] || 0), 0);
            return [
              ...ctasTodas.slice(0, 7),
              {
                ...resto[0],
                cuentaAux: 'Otros',
                nombreCorto: `${resto.length} cuentas más`,
                ajuste2025: resto.reduce((a, c) => a + c.ajuste2025, 0),
                porMes,
                totalAnio: resto.reduce((a, c) => a + c.totalAnio, 0),
              },
            ];
          })();
    const rows = ctasSlice.map((c) => [
      { text: c.cuentaAux, options: { align: 'left' } },
      { text: c.nombreCorto, options: { align: 'left' } },
      { text: fmtVE(c.ajuste2025), options: { align: 'right' } },
      ...mesesCols.map((m) => ({ text: fmtVE(c.porMes[m] || 0), options: { align: 'right' } })),
      { text: fmtVE(c.totalAnio), options: { bold: true, align: 'right' } },
    ]);
    rows.push([
      { text: 'Total', options: { bold: true, fill: { color: COLOR_TOTAL_BG }, align: 'left' } },
      { text: '', options: { bold: true, fill: { color: COLOR_TOTAL_BG }, align: 'left' } },
      { text: fmtVE(model.lamina9.totalAjuste2025), options: { bold: true, fill: { color: COLOR_TOTAL_BG }, align: 'right' } },
      ...mesesCols.map((m) => ({
        text: fmtVE(model.lamina9.totalPorMes[m] || 0),
        options: { bold: true, fill: { color: COLOR_TOTAL_BG }, align: 'right' },
      })),
      { text: fmtVE(model.lamina9.totalAnio), options: { bold: true, fill: { color: COLOR_TOTAL_BG }, align: 'right' } },
    ]);

    slide.addTable([hdr, ...rows], {
      x: 0.3,
      y: 4.18,
      w: 12.73,
      fontFace: FONT_TABLE,
      fontSize: 8,
      border: { type: 'solid', pt: 0.5, color: COLOR_BORDER },
      rowH: 0.25,
      autoPage: false,
    });
  }

  // ==================== LÁMINA 10: MANTTO. GRÚAS ====================
  {
    const slide = pptx.addSlide();
    slide.background = { color: COLOR_WHITE };
    addSlideHeader(slide, `Mantto. Grúas – OPEX ${model.mesNombre} ${model.anio}`, model);

    const cw = 3.04;
    const gap = 0.19;
    addInternosKpiCard(
      slide,
      0.3,
      0.76,
      cw,
      0.98,
      `TOTAL ${model.mesNombre.toUpperCase()}`,
      fmtUsd(model.lamina10.totalMesUsd),
      fmtVarText(model.lamina10.variacionPct, refMesAnt)
    );
    addInternosKpiCard(
      slide,
      0.3 + cw + gap,
      0.76,
      cw,
      0.98,
      `TOTAL ACUMULADO ${model.anio}`,
      fmtUsd(model.lamina10.acumuladoAnioUsd),
      `Ene–${mesCortoNombre(model.mesCorte)} ${model.anio}`
    );
    const gm = model.lamina10.gruaMayorGasto;
    addInternosKpiCard(
      slide,
      0.3 + (cw + gap) * 2,
      0.76,
      cw,
      0.98,
      `GRÚA DE MAYOR GASTO ${model.mesNombre.toUpperCase()}`,
      gm ? fmtUsd(gm.montoMes) : INFORMACION_NO_DISPONIBLE,
      gm ? gm.nombreCorto : undefined
    );
    addInternosKpiCard(
      slide,
      0.3 + (cw + gap) * 3,
      0.76,
      cw,
      0.98,
      'GRÚAS ACTIVAS',
      fmtVE(model.lamina10.gruasActivas),
      'Con imputación en el período'
    );

    addLineChartInternos(slide, pptx, {
      x: 0.3,
      y: 1.84,
      w: 6.25,
      h: 2.05,
      title: 'EVOLUTIVO MANTTO GRÚAS',
      series: [
        {
          name: 'Grúas',
          labels: model.lamina10.serieEvolutivo.map((s) => s.mesCorto),
          values: model.lamina10.serieEvolutivo.map((s) => Math.round(s.montoUsd)),
        },
      ],
      showDataLabels: true,
    });

    slide.addText('TOP 5 GRÚAS CON MAYOR GASTO', {
      x: 6.78,
      y: 1.84,
      w: 6.25,
      h: 0.24,
      fontFace: FONT_BODY,
      fontSize: 11,
      bold: true,
      color: COLOR_NAVY,
      align: 'center',
    });
    const top5G = [...model.lamina10.top5Gruas].reverse();
    if (top5G.length > 0) {
      slide.addChart(
        pptx.ChartType.bar,
        [
          {
            name: model.mesNombre,
            labels: top5G.map((g) => g.label),
            values: top5G.map((g) => Math.round(g.montoUsd)),
          },
        ],
        {
          x: 6.78,
          y: 2.08,
          w: 6.25,
          h: 1.81,
          barDir: 'bar',
          chartColors: [COLOR_NAVY],
          showTitle: false,
          showLegend: false,
          showValue: true,
          dataLabelFormatCode: '#,##0',
          dataLabelFontSize: 8.5,
          catAxisLabelFontSize: 8.5,
          valAxisHidden: true,
          valGridLine: { style: 'none' },
          catGridLine: { style: 'none' },
        }
      );
    }

    slide.addText(`Detalle Grúas con mayor variación – ${model.mesNombre} ${model.anio}`, {
      x: 0.3,
      y: 4.0,
      w: 12.73,
      h: 0.24,
      fontFace: FONT_BODY,
      fontSize: 11,
      bold: true,
      color: COLOR_NAVY,
    });

    const gruasDet = model.lamina10.detalleVariaciones.slice(0, 6);
    const hdr = [
      hdrCell('Cta. Auxiliar', 'left'),
      hdrCell('Grúa', 'left'),
      ...mesesCols.map((m) => hdrCell(mesCortoNombre(m), 'right')),
      hdrCell('Variación ▲▼ %', 'right'),
      hdrCell('Evolutivo', 'center'),
    ];
    const rows = gruasDet.map((g) => [
      { text: g.cuentaAux, options: { align: 'left' } },
      { text: g.nombreCorto, options: { align: 'left' } },
      ...mesesCols.map((m) => ({ text: fmtVE(g.porMes[m] || 0), options: { align: 'right' } })),
      {
        text: fmtVarText(g.variacionPct),
        options: {
          bold: true,
          color:
            g.variacionPct === null || Math.abs(g.variacionPct) < 0.05
              ? COLOR_AXIS
              : g.variacionPct > 0
              ? COLOR_GREEN
              : COLOR_RED,
          align: 'right',
        },
      },
      { text: '', options: { align: 'center' } },
    ]);

    const tableY = 4.26;
    const rowH = 0.28;
    const mesColW = mesesCols.length > 0 ? Math.max(0.55, (12.73 - 1.15 - 2.15 - 1.15 - 1.0) / mesesCols.length) : 0.7;
    const gruasColW = [1.15, 2.15, ...mesesCols.map(() => mesColW), 1.15, 1.0];
    slide.addTable([hdr, ...rows], {
      x: 0.3,
      y: tableY,
      w: 12.73,
      colW: gruasColW,
      fontFace: FONT_TABLE,
      fontSize: 8,
      border: { type: 'solid', pt: 0.5, color: COLOR_BORDER },
      rowH,
      autoPage: false,
    });

    // Mini evolutivos en la última columna
    gruasDet.forEach((g, idx) => {
      addMiniSparkline(slide, pptx, 12.08, tableY + (idx + 1) * rowH + 0.03, 0.9, rowH - 0.06, g.miniSerie);
    });

    slide.addText(getComentario('lamina-10-gruas-variacion'), {
      x: 0.3,
      y: 6.98,
      w: 12.73,
      h: 0.36,
      fontFace: FONT_BODY,
      fontSize: 10,
      italic: true,
      color: COLOR_BLACK,
    });
  }

  // ==================== LÁMINA 11: GASTOS DE ADMINISTRACIÓN ====================
  {
    const slide = pptx.addSlide();
    slide.background = { color: COLOR_WHITE };
    addSlideHeader(slide, `Gastos de Administración – ${model.mesNombre} ${model.anio}`, model);

    const cw = 4.08;
    const adm = model.lamina11;
    addInternosKpiCard(
      slide,
      0.3,
      0.78,
      cw,
      1.02,
      `TOTAL ${model.mesNombre.toUpperCase()}`,
      fmtUsd(adm.totalMesUsd),
      fmtVarText(adm.variacionPct, model.mesAnteriorNombre ? `vs ${model.mesAnteriorNombre}` : "")
    );
    addInternosKpiCard(
      slide,
      0.3 + cw + 0.24,
      0.78,
      cw,
      1.02,
      `TOTAL ACUMULADO ${model.anio}`,
      fmtUsd(adm.acumuladoAnioUsd),
      `Mat: ${fmtUsd(adm.materialesMesUsd)} | Serv: ${fmtUsd(adm.serviciosMesUsd)}`
    );
    const mg = adm.cuentaMayorGasto;
    addInternosKpiCard(
      slide,
      0.3 + (cw + 0.24) * 2,
      0.78,
      cw,
      1.02,
      'CUENTA CON MAYOR GASTO',
      mg ? fmtUsd(mg.montoMes) : INFORMACION_NO_DISPONIBLE,
      mg ? `${mg.cuentaAux} · ${mg.nombreCorto}` : INFORMACION_NO_DISPONIBLE
    );

    addLineChartInternos(slide, pptx, {
      x: 0.3,
      y: 1.92,
      w: 12.73,
      h: 1.95,
      title: 'EVOLUTIVO GASTOS DE ADMINISTRACIÓN',
      series: [
        {
          name: 'Gastos de Administración',
          labels: adm.serieEvolutivo.map((s) => s.mesCorto),
          values: adm.serieEvolutivo.map((s) => Math.round(s.montoUsd)),
        },
      ],
      showDataLabels: true,
    });

    const hdr = [
      hdrCell('Cta. Auxiliar', 'left'),
      hdrCell('Cuenta', 'left'),
      ...mesesCols.map((m) => hdrCell(mesCortoNombre(m), 'right')),
      hdrCell(`Total ${model.anio}`, 'right'),
      hdrCell('Var. %', 'right'),
    ];
    const rows = adm.cuentas.slice(0, 8).map((c) => [
      { text: c.cuentaAux, options: { align: 'left' } },
      { text: c.nombreCorto, options: { align: 'left' } },
      ...mesesCols.map((m) => ({ text: fmtVE(c.porMes[m] || 0), options: { align: 'right' } })),
      { text: fmtVE(c.totalAnio), options: { bold: true, align: 'right' } },
      {
        text: fmtVarText(c.variacionPct),
        options: {
          bold: true,
          color:
            c.variacionPct === null || Math.abs(c.variacionPct) < 0.05
              ? COLOR_AXIS
              : c.variacionPct > 0
              ? COLOR_GREEN
              : COLOR_RED,
          align: 'right',
        },
      },
    ]);
    rows.push([
      { text: 'Total', options: { bold: true, fill: { color: COLOR_TOTAL_BG }, align: 'left' } },
      { text: '', options: { bold: true, fill: { color: COLOR_TOTAL_BG }, align: 'left' } },
      ...mesesCols.map((m) => ({
        text: fmtVE(adm.totalPorMes[m] || 0),
        options: { bold: true, fill: { color: COLOR_TOTAL_BG }, align: 'right' },
      })),
      { text: fmtVE(adm.totalAnio), options: { bold: true, fill: { color: COLOR_TOTAL_BG }, align: 'right' } },
      { text: '', options: { bold: true, fill: { color: COLOR_TOTAL_BG }, align: 'right' } },
    ]);

    slide.addTable([hdr, ...rows], {
      x: 0.3,
      y: 4.0,
      w: 12.73,
      fontFace: FONT_TABLE,
      fontSize: 8,
      border: { type: 'solid', pt: 0.5, color: COLOR_BORDER },
      rowH: 0.25,
      autoPage: false,
    });
  }

  // Post-procesar con JSZip para idioma español-VE en gráficos y textos
  const rawBlob: Blob = await pptx.write({ outputType: 'blob' });
  const zip = await JSZip.loadAsync(rawBlob);
  for (const [relPath, entry] of Object.entries(zip.files)) {
    if (entry.dir) continue;
    if (relPath.endsWith('.xml') && (relPath.startsWith('ppt/charts/') || relPath.startsWith('ppt/slides/'))) {
      const xml = await entry.async('string');
      const patched = xml.replace(/lang="en-US"/g, 'lang="es-VE"');
      zip.file(relPath, patched);
    }
  }

  const finalBlob = await zip.generateAsync({ type: 'blob' });
  const mesSlug = model.mesNombre.charAt(0).toUpperCase() + model.mesNombre.slice(1).toLowerCase();
  const filename = `Informe_Costos_${mesSlug}_${model.anio}_Proyectos_Internos.pptx`;

  return {
    blob: finalBlob,
    filename,
    totalLaminas: 11,
  };
}
