/**
 * SIGMA · Generador PPTX para Informe de Proyectos Externos (Etapa 8)
 *
 * Reutiliza `pptxgenjs` + `jszip` siguiendo:
 * - §10.2 Parámetros visuales (16:9 13,333 × 7,5 in, fondo blanco, Aptos Display / Aptos / Aptos Narrow, #002060)
 * - §10.3 Estructura real de la plantilla de junio 2026
 * - §10.6 Correcciones de la plantilla de junio (Variación {Mes}, {mes ant} / {mes act}, cuadre L2, formato VE)
 * - D7 Formato venezolano de números en tablas, tarjetas, textos y etiquetas
 * - D14 / D22 Marca "Preliminar (uso interno)" de julio 2026+ y "Pendiente de carga" en meses sin datos
 */

import pptxgen from 'pptxgenjs';
import JSZip from 'jszip';
import {
  ComentarioLamimaMap,
  InformeExternosDataModel,
} from '../services/informeExternosDataService';
import { formatLocaleVE, INFORMACION_NO_DISPONIBLE, PENDIENTE_DE_CARGA } from './formato';

/**
 * Limita una tabla a `max` filas sin perder montos: las filas que no caben se suman en una fila "Otros".
 * Las filas cuya etiqueta empieza por "Diferencia" se conservan siempre al final.
 */
function plegarFilas<T extends { porMes: Record<number, number>; totalUsd: number }>(
  filas: T[],
  max: number,
  meses: number[],
  etiqueta: (f: T) => string,
  crearOtros: (porMes: Record<number, number>, totalUsd: number, n: number) => T
): T[] {
  const dif = filas.filter((f) => etiqueta(f).startsWith('Diferencia'));
  const normales = filas.filter((f) => !etiqueta(f).startsWith('Diferencia'));
  const cupo = Math.max(1, max - dif.length);
  if (normales.length <= cupo) return [...normales, ...dif];
  const visibles = normales.slice(0, cupo - 1);
  const resto = normales.slice(cupo - 1);
  const porMes: Record<number, number> = {};
  for (const m of meses) porMes[m] = resto.reduce((a, f) => a + (f.porMes[m] || 0), 0);
  const total = resto.reduce((a, f) => a + f.totalUsd, 0);
  return [...visibles, crearOtros(porMes, total, resto.length), ...dif];
}

const COLOR_NAVY = '002060';
const COLOR_DARK_CELL = '0E2841';
const COLOR_CARD_BG = 'F2F2F2';
const COLOR_BORDER = 'AEAEAE';
const COLOR_GRAY_ROW = 'D9D9D9';
const COLOR_AXIS = '595959';
const COLOR_ALERT_BG = 'FFC7CE';
const COLOR_ALERT_TXT = '9C0006';
const COLOR_SPARK_BAR = '2F5597';
const COLOR_SPARK_MAX = 'C00000';
const COLOR_BLACK = '000000';
const COLOR_WHITE = 'FFFFFF';

const FONT_TITLE = 'Aptos Display';
const FONT_BODY = 'Aptos';
const FONT_TABLE = 'Aptos Narrow';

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

function fmtPct(val: number | null | undefined, dec = 1): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return '—';
  return `${fmtVE(val, dec)} %`;
}

function fmtVarText(val: number | null | undefined): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return '—';
  const arrow = val >= 0 ? '▲' : '▼';
  return `${arrow} ${fmtVE(Math.abs(val), 1)} %`;
}

function fmtKUsd(val: number): string {
  const k = val / 1000;
  return `${fmtVE(k, k >= 10 ? 0 : 1)}k USD`;
}

// ----------------------------------------------------------------------------
// Ajuste al tamaño de la lámina: anchos de columna según contenido, letra que baja
// si hace falta y estimación de alto para que nada se salga de la lámina.
// ----------------------------------------------------------------------------
const MARGEN_CELDA: [number, number, number, number] = [0.03, 0.05, 0.03, 0.05];
const LIMITE_INFERIOR_LAMINA = 7.25;

/** Ancho aproximado (pulgadas) de un texto en una letra angosta tipo Aptos Narrow. */
function anchoTextoPulg(texto: string, fontSize: number, bold = false, factorFuente = 1): number {
  let em = 0;
  for (const c of texto) {
    if (/[MWmw%]/.test(c)) em += 0.78;
    else if (/[A-ZÁÉÍÓÚÑ]/.test(c)) em += 0.58;
    else if (/[0-9$]/.test(c)) em += 0.5;
    else if (/[.,:;'|!il\s()]/.test(c)) em += 0.27;
    else em += 0.47;
  }
  return ((em * fontSize) / 72) * (bold ? 1.07 : 1) * factorFuente;
}

/** Líneas que ocupa un texto en un ancho dado (corta por palabras, como PowerPoint). */
function lineasTexto(texto: string, anchoDisponible: number, fontSize: number, bold = false, factorFuente = 1): number {
  let total = 0;
  for (const parrafo of String(texto || '').split('\n')) {
    let lineas = 1;
    let actual = 0;
    const espacio = anchoTextoPulg(' ', fontSize, bold, factorFuente);
    for (const palabra of parrafo.split(/\s+/).filter(Boolean)) {
      const wPal = anchoTextoPulg(palabra, fontSize, bold, factorFuente);
      if (actual > 0 && actual + espacio + wPal > anchoDisponible) {
        lineas++;
        actual = wPal;
      } else {
        actual += (actual > 0 ? espacio : 0) + wPal;
      }
      if (wPal > anchoDisponible) lineas += Math.floor(wPal / Math.max(anchoDisponible, 0.05));
    }
    total += lineas;
  }
  return Math.max(1, total);
}

interface OpcionesTablaAjustada {
  /** Anchos fijos por índice de columna (por ejemplo, la columna del mini evolutivo). */
  fijas?: Record<number, number>;
  /** Borde inferior máximo (pulgadas) que puede ocupar la tabla. */
  maxY?: number;
  /** Letra mínima permitida. */
  fontMin?: number;
}

function celdasDeFila(fila: any[]): Array<{ texto: string; bold: boolean; align: string; colspan: number }> {
  return fila.map((c: any) => {
    const op = (c && c.options) || {};
    return {
      texto: typeof c === 'string' ? c : String(c?.text ?? ''),
      bold: Boolean(op.bold),
      align: op.align || 'left',
      colspan: Number(op.colspan) || 1,
    };
  });
}

function calcularDisenoTabla(filas: any[][], w: number, fontSize: number, rowH: number, fijas: Record<number, number>) {
  const nCols = Math.max(...filas.map((f) => celdasDeFila(f).reduce((a, c) => a + c.colspan, 0)));
  const necesidad = new Array(nCols).fill(0.3);
  const esTexto = new Array(nCols).fill(false);
  for (const fila of filas) {
    let ci = 0;
    for (const c of celdasDeFila(fila)) {
      if (c.colspan === 1) {
        const ancho = anchoTextoPulg(c.texto, fontSize, c.bold) + MARGEN_CELDA[1] + MARGEN_CELDA[3] + 0.04;
        necesidad[ci] = Math.max(necesidad[ci], ancho);
        if (c.align === 'left' && c.texto.length > 12) esTexto[ci] = true;
      }
      ci += c.colspan;
    }
  }
  for (const [k, v] of Object.entries(fijas)) necesidad[Number(k)] = v;
  const libres = necesidad.map((_, i) => fijas[i] === undefined);
  let anchos = necesidad.slice();
  const suma = anchos.reduce((a, b) => a + b, 0);
  if (suma <= w) {
    // Sobra espacio: se reparte entre las columnas no fijas, más a las de texto.
    const extra = w - suma;
    const pesos = anchos.map((a, i) => (libres[i] ? (esTexto[i] ? a * 2 : a) : 0));
    const sumaPesos = pesos.reduce((a, b) => a + b, 0) || 1;
    anchos = anchos.map((a, i) => a + (extra * pesos[i]) / sumaPesos);
  } else {
    // Falta espacio: se angostan las columnas de texto (pasan a 2 líneas) hasta un mínimo.
    let deficit = suma - w;
    const MIN_TEXTO = 1.1;
    const recortables = anchos.map((a, i) => (libres[i] && esTexto[i] ? Math.max(0, a - MIN_TEXTO) : 0));
    const totalRecortable = recortables.reduce((a, b) => a + b, 0);
    if (totalRecortable > 0) {
      const factor = Math.min(1, deficit / totalRecortable);
      anchos = anchos.map((a, i) => a - recortables[i] * factor);
      deficit -= totalRecortable * factor;
    }
    if (deficit > 0.001) return null; // ni así cabe: hay que bajar la letra
  }
  // Alto estimado
  let alto = 0;
  for (const fila of filas) {
    let ci = 0;
    let lineasMax = 1;
    for (const c of celdasDeFila(fila)) {
      const anchoCelda = anchos.slice(ci, ci + c.colspan).reduce((a, b) => a + b, 0);
      const disponible = Math.max(0.1, anchoCelda - MARGEN_CELDA[1] - MARGEN_CELDA[3]);
      lineasMax = Math.max(lineasMax, lineasTexto(c.texto, disponible, fontSize, c.bold));
      ci += c.colspan;
    }
    alto += Math.max(rowH, (lineasMax * fontSize * 1.2) / 72 + MARGEN_CELDA[0] + MARGEN_CELDA[2]);
  }
  return { anchos, alto };
}

/**
 * Agrega una tabla que respeta el tamaño de la lámina: calcula el ancho de cada columna
 * según su contenido y, si no cabe a lo ancho o a lo alto, baja la letra hasta `fontMin`.
 * Devuelve el alto estimado y si cupo completa.
 */
function addTablaAjustada(slide: any, filas: any[][], opts: any, extra: OpcionesTablaAjustada = {}) {
  const fijas = extra.fijas || {};
  const maxY = extra.maxY ?? LIMITE_INFERIOR_LAMINA;
  const fontMin = extra.fontMin ?? 7.5;
  const rowH = Number(opts.rowH) || 0.25;
  let fontSize = Number(opts.fontSize) || 10;
  let diseno = calcularDisenoTabla(filas, opts.w, fontSize, rowH, fijas);
  while ((diseno === null || opts.y + diseno.alto > maxY) && fontSize - 0.5 >= fontMin) {
    fontSize -= 0.5;
    diseno = calcularDisenoTabla(filas, opts.w, fontSize, rowH, fijas);
  }
  if (diseno === null) {
    const n = Math.max(...filas.map((f) => celdasDeFila(f).reduce((a, c) => a + c.colspan, 0)));
    diseno = { anchos: new Array(n).fill(opts.w / n), alto: filas.length * rowH };
  }
  slide.addTable(filas, { ...opts, fontSize, colW: diseno.anchos, margin: MARGEN_CELDA });
  return { alto: diseno.alto, cabe: opts.y + diseno.alto <= maxY, anchos: diseno.anchos, fontSize };
}

/** Cuántas filas (contando encabezado y pies) caben desde `y` hasta `maxY`. */
function filasQueCaben(y: number, maxY: number, rowH: number): number {
  return Math.max(1, Math.floor((maxY - y) / rowH));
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

function addSlideTitle(
  slide: any,
  title: string,
  model: InformeExternosDataModel,
  options?: { uppercase?: boolean }
) {
  const texto = options?.uppercase ? title.toUpperCase() : title;
  slide.addText(texto, {
    x: 0.3,
    y: 0.25,
    w: 9.6,
    h: 0.45,
    fontFace: FONT_TITLE,
    fontSize: 24,
    bold: true,
    color: COLOR_BLACK,
    margin: 0,
  });

  if (model.esPreliminar || model.sinDatos) {
    const badgeText = model.sinDatos ? 'PENDIENTE DE CARGA' : 'PRELIMINAR (USO INTERNO)';
    slide.addShape('roundRect', {
      x: 10.1,
      y: 0.26,
      w: 2.93,
      h: 0.32,
      fill: { color: model.sinDatos ? 'FEF3C7' : 'FFF7ED' },
      line: { color: model.sinDatos ? 'D97706' : 'EA580C', pt: 0.75 },
      rectRadius: 0.08,
    });
    slide.addText(badgeText, {
      x: 10.1,
      y: 0.26,
      w: 2.93,
      h: 0.32,
      fontFace: FONT_BODY,
      fontSize: 9,
      bold: true,
      color: model.sinDatos ? '92400E' : '9A3412',
      align: 'center',
      valign: 'middle',
    });
  }
}

function addKpiCard(
  slide: any,
  x: number,
  y: number,
  w: number,
  header: string,
  value: string,
  valueColor = COLOR_BLACK
) {
  slide.addShape('rect', {
    x,
    y,
    w,
    h: 0.32,
    fill: { color: COLOR_NAVY },
    line: { color: COLOR_NAVY, pt: 0.5 },
  });
  slide.addText(header, {
    x,
    y,
    w,
    h: 0.32,
    fontFace: FONT_BODY,
    fontSize: 12,
    bold: true,
    color: COLOR_WHITE,
    align: 'center',
    valign: 'middle',
  });
  slide.addShape('rect', {
    x,
    y: y + 0.32,
    w,
    h: 0.46,
    fill: { color: COLOR_CARD_BG },
    line: { color: COLOR_BORDER, pt: 0.5 },
  });
  slide.addText(value, {
    x,
    y: y + 0.32,
    w,
    h: 0.46,
    fontFace: FONT_BODY,
    fontSize: 16,
    bold: true,
    color: valueColor,
    align: 'center',
    valign: 'middle',
  });
}

function addCommentBox(
  slide: any,
  x: number,
  y: number,
  w: number,
  h: number,
  concepto: string,
  texto: string
) {
  slide.addShape('roundRect', {
    x,
    y,
    w,
    h,
    fill: { color: COLOR_CARD_BG },
    line: { color: COLOR_BORDER, pt: 1 },
    rectRadius: 0.08,
  });
  const contenido = texto?.trim() ? texto.trim() : INFORMACION_NO_DISPONIBLE;
  // La letra baja de 14 hasta 9 pt para que el comentario quepa en su recuadro.
  const textoCompleto = concepto ? `${concepto}: ${contenido}` : contenido;
  let fs = 14;
  while (fs > 9 && (lineasTexto(textoCompleto, w - 0.44, fs, false, 1.12) * fs * 1.2) / 72 > h - 0.22) fs -= 0.5;
  const runs = concepto
    ? [
        { text: `${concepto}: `, options: { bold: true, italic: true, fontFace: FONT_BODY, fontSize: fs, color: COLOR_BLACK } },
        { text: contenido, options: { bold: false, italic: true, fontFace: FONT_BODY, fontSize: fs, color: COLOR_BLACK } },
      ]
    : [{ text: contenido, options: { bold: false, italic: true, fontFace: FONT_BODY, fontSize: fs, color: COLOR_BLACK } }];
  slide.addText(runs, {
    x: x + 0.12,
    y: y + 0.06,
    w: w - 0.24,
    h: h - 0.12,
    valign: 'middle',
    wrap: true,
  });
}

function addLineChart(
  slide: any,
  pptx: any,
  opts: {
    x: number;
    y: number;
    w: number;
    h: number;
    title: string;
    labels: string[];
    values: number[];
    smooth?: boolean;
    showMarkers?: boolean;
  }
) {
  slide.addText(opts.title, {
    x: opts.x,
    y: opts.y,
    w: opts.w,
    h: 0.3,
    fontFace: FONT_BODY,
    fontSize: 14,
    bold: true,
    color: COLOR_AXIS,
    align: 'center',
    margin: 0,
  });

  const safeLabels = opts.labels.length > 0 ? opts.labels : ['—'];
  const safeValues = opts.values.length > 0 ? opts.values : [0];

  slide.addChart(
    pptx.ChartType.line,
    [{ name: opts.title, labels: safeLabels, values: safeValues }],
    {
      x: opts.x,
      y: opts.y + 0.28,
      w: opts.w,
      h: opts.h - 0.28,
      showTitle: false,
      showLegend: false,
      lineSize: 2.25,
      lineSmooth: Boolean(opts.smooth),
      chartColors: [COLOR_NAVY],
      showMarker: Boolean(opts.showMarkers),
      lineDataSymbol: opts.showMarkers ? 'circle' : 'none',
      lineDataSymbolSize: opts.showMarkers ? 6 : 0,
      showValue: true,
      dataLabelPosition: 't',
      dataLabelFontFace: FONT_BODY,
      dataLabelFontSize: 9,
      dataLabelColor: COLOR_BLACK,
      dataLabelFormatCode: '#,##0',
      catAxisLabelColor: COLOR_AXIS,
      catAxisLabelFontFace: FONT_BODY,
      catAxisLabelFontSize: 9,
      valAxisHidden: true,
      valGridLine: { style: 'none' },
      catGridLine: { style: 'none' },
    }
  );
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

export interface ExportInformeExternosResult {
  blob: Blob;
  filename: string;
  totalLaminas: number;
}

export async function generateInformeExternosPPTX(
  model: InformeExternosDataModel,
  comentariosEditados?: ComentarioLamimaMap
): Promise<ExportInformeExternosResult> {
  const PptxConstructor: any = (pptxgen as any).default || pptxgen;
  const pptx = new PptxConstructor();
  pptx.defineLayout({ name: 'SIGMA_16_9', width: 13.333, height: 7.5 });
  pptx.layout = 'SIGMA_16_9';
  pptx.author = 'SIGMA · TIMACA';
  pptx.company = 'TALLER INDUSTRIAL METALÚRGICO ANTONIO C.A. (TIMACA)';
  pptx.title = `Informe Gestión de Costos - ${model.mesNombre} ${model.anio} - Proyectos Externos`;

  const comentarios: ComentarioLamimaMap = {
    ...model.comentariosDefault,
    ...model.comentariosGuardados,
    ...(comentariosEditados || {}),
  };

  const getComentario = (clave: string): string =>
    comentarios[clave] ?? model.comentariosDefault[clave] ?? INFORMACION_NO_DISPONIBLE;

  const [logoUri, bannerUri] = await Promise.all([
    fetchImageAsDataUri('/ppt-assets/image8.png').then((u) => u || fetchImageAsDataUri('/timaca-logo.png')),
    fetchImageAsDataUri('/ppt-assets/portada-banner-industrial.png'),
  ]);

  let totalLaminas = 0;

  // ============================================================================
  // LÁMINA 1 · PORTADA (§10.2)
  // ============================================================================
  {
    const slide = pptx.addSlide();
    slide.background = { color: COLOR_WHITE };
    totalLaminas++;

    if (logoUri) {
      slide.addImage({
        data: logoUri,
        x: 0.4,
        y: 0.35,
        w: 2.2,
        h: 0.85,
        sizing: { type: 'contain', w: 2.2, h: 0.85 },
      });
    } else {
      slide.addText('TIMACA', {
        x: 0.4,
        y: 0.35,
        w: 2.2,
        h: 0.6,
        fontFace: FONT_TITLE,
        fontSize: 22,
        bold: true,
        color: COLOR_NAVY,
      });
    }

    slide.addText('INFORME GESTIÓN DE COSTOS', {
      x: 0.5,
      y: 1.9,
      w: 12.333,
      h: 1.1,
      fontFace: FONT_TITLE,
      fontSize: 54,
      bold: true,
      color: COLOR_BLACK,
      align: 'center',
      valign: 'middle',
    });

    slide.addText(`${model.mesNombre.toUpperCase()} ${model.anio}`, {
      x: 0.5,
      y: 3.15,
      w: 12.333,
      h: 0.55,
      fontFace: FONT_TITLE,
      fontSize: 24,
      bold: true,
      color: COLOR_NAVY,
      align: 'center',
    });

    slide.addText('Proyectos Externos', {
      x: 0.5,
      y: 3.72,
      w: 12.333,
      h: 0.45,
      fontFace: FONT_BODY,
      fontSize: 20,
      color: COLOR_AXIS,
      align: 'center',
    });

    if (model.esPreliminar || model.sinDatos) {
      slide.addText(
        model.sinDatos ? 'PENDIENTE DE CARGA' : 'PRELIMINAR (USO INTERNO)',
        {
          x: 4.16,
          y: 4.3,
          w: 5.0,
          h: 0.36,
          fontFace: FONT_BODY,
          fontSize: 12,
          bold: true,
          color: model.sinDatos ? '92400E' : '9A3412',
          align: 'center',
        }
      );
    }

    slide.addText(model.fechaCorteTexto, {
      x: 0.5,
      y: 4.82,
      w: 12.333,
      h: 0.3,
      fontFace: FONT_BODY,
      fontSize: 11,
      italic: true,
      color: COLOR_AXIS,
      align: 'center',
    });

    if (bannerUri) {
      slide.addImage({
        data: bannerUri,
        x: 0,
        y: 5.35,
        w: 13.333,
        h: 1.4,
        sizing: { type: 'contain', w: 13.333, h: 1.4 },
      });
    }
  }

  // ============================================================================
  // LÁMINA 2 · DISTRIBUCIÓN TOTAL DE COSTOS TIMACA (§10.3 & §10.6)
  // ============================================================================
  {
    const slide = pptx.addSlide();
    slide.background = { color: COLOR_WHITE };
    totalLaminas++;

    addSlideTitle(slide, 'Distribución Total de Costos TIMACA', model);

    const mesCortoTit = model.mesNombre.slice(0, 3);
    addKpiCard(
      slide,
      0.3,
      0.85,
      2.3,
      `Total ${mesCortoTit}`,
      model.sinDatos ? PENDIENTE_DE_CARGA : fmtUsd(model.lamina2.totalMesUsd)
    );
    addKpiCard(
      slide,
      2.75,
      0.85,
      2.3,
      `Variación ${mesCortoTit}`,
      model.sinDatos ? '—' : fmtVarText(model.lamina2.variacionPct),
      model.lamina2.variacionPct !== null && model.lamina2.variacionPct > 0 ? COLOR_ALERT_TXT : '166534'
    );

    // Línea Evolución Mensual (mismo cálculo que la tabla · §10.6)
    addLineChart(slide, pptx, {
      x: 0.3,
      y: 1.75,
      w: 6.1,
      h: 2.35,
      title: 'Evolución Mensual',
      labels: model.lamina2.serieMensual.map((s) => s.mesCorto),
      values: model.lamina2.serieMensual.map((s) => Math.round(s.totalUsd)),
    });

    // Barras horizontales Distribución x Tipo de Costo
    slide.addText('Distribución x Tipo de Costo', {
      x: 6.65,
      y: 1.75,
      w: 6.38,
      h: 0.3,
      fontFace: FONT_BODY,
      fontSize: 14,
      bold: true,
      color: COLOR_AXIS,
      align: 'center',
    });

    const tiposRev = model.lamina2.distribucionTipos.slice().reverse();
    slide.addChart(
      pptx.ChartType.bar,
      [
        {
          name: model.mesNombre,
          labels: tiposRev.map((t) => t.label),
          values: tiposRev.map((t) => Math.round(t.totalMesActualUsd)),
        },
      ],
      {
        x: 6.65,
        y: 2.05,
        w: 6.38,
        h: 2.05,
        barDir: 'bar',
        chartColors: [COLOR_NAVY],
        showTitle: false,
        showLegend: false,
        showValue: true,
        dataLabelPosition: 'outEnd',
        dataLabelFontFace: FONT_BODY,
        dataLabelFontSize: 9,
        dataLabelColor: COLOR_BLACK,
        dataLabelFormatCode: '#,##0',
        catAxisLabelColor: COLOR_AXIS,
        catAxisLabelFontFace: FONT_BODY,
        catAxisLabelFontSize: 9,
        valAxisHidden: true,
        valGridLine: { style: 'none' },
        catGridLine: { style: 'none' },
      }
    );

    // Tabla Tipo de costos × [2025, Ajuste 2025, Ene…Mes, Total año]
    const mesesHeaders = model.mesesTabla.map((m) =>
      new Date(2026, m - 1, 1).toLocaleString('es-VE', { month: 'short' }).replace('.', '')
    );
    const headerRow = [
      { text: 'Tipo de Costos', options: { bold: true, color: COLOR_WHITE, fill: { color: COLOR_NAVY }, align: 'left' } },
      { text: String(model.anio - 1), options: { bold: true, color: COLOR_WHITE, fill: { color: COLOR_NAVY }, align: 'right' } },
      { text: `Ajuste ${model.anio - 1}`, options: { bold: true, color: COLOR_WHITE, fill: { color: COLOR_NAVY }, align: 'right' } },
      ...mesesHeaders.map((mh) => ({
        text: mh.charAt(0).toUpperCase() + mh.slice(1),
        options: { bold: true, color: COLOR_WHITE, fill: { color: COLOR_NAVY }, align: 'right' },
      })),
      { text: `Total ${model.anio}`, options: { bold: true, color: COLOR_WHITE, fill: { color: COLOR_NAVY }, align: 'right' } },
    ];

    const bodyRows = model.lamina2.distribucionTipos.map((f, idx) => {
      const bg = idx % 2 === 1 ? COLOR_CARD_BG : COLOR_WHITE;
      return [
        { text: f.label, options: { fill: { color: bg }, align: 'left' } },
        { text: fmtVE(f.total2025Usd), options: { fill: { color: bg }, align: 'right' } },
        { text: fmtVE(f.ajuste2025Usd), options: { fill: { color: bg }, align: 'right' } },
        ...model.mesesTabla.map((m) => ({
          text: fmtVE(f.porMes[m] || 0),
          options: { fill: { color: bg }, align: 'right' },
        })),
        { text: fmtVE(f.totalAnioUsd), options: { bold: true, fill: { color: bg }, align: 'right' } },
      ];
    });

    const rowAjuste = [
      { text: 'Ajuste (Normalizaciones)', options: { italic: true, fill: { color: COLOR_GRAY_ROW }, align: 'left' } },
      { text: '—', options: { fill: { color: COLOR_GRAY_ROW }, align: 'right' } },
      // El ajuste 2025 ya va en la columna "Ajuste 2025" de cada tipo de costo (no se repite aquí)
      { text: '—', options: { fill: { color: COLOR_GRAY_ROW }, align: 'right' } },
      ...model.mesesTabla.map((m) => ({
        text: fmtVE(model.lamina2.ajustePorMes[m] || 0),
        options: { fill: { color: COLOR_GRAY_ROW }, align: 'right' },
      })),
      { text: fmtVE(model.lamina2.ajusteTotalAnioUsd), options: { bold: true, fill: { color: COLOR_GRAY_ROW }, align: 'right' } },
    ];

    const rowTotal = [
      { text: 'Total General', options: { bold: true, color: COLOR_WHITE, fill: { color: COLOR_NAVY }, align: 'left' } },
      { text: fmtVE(model.lamina2.total2025Usd), options: { bold: true, color: COLOR_WHITE, fill: { color: COLOR_NAVY }, align: 'right' } },
      { text: fmtVE(model.lamina2.ajuste2025Usd), options: { bold: true, color: COLOR_WHITE, fill: { color: COLOR_NAVY }, align: 'right' } },
      ...model.lamina2.serieMensual.map((s) => ({
        text: s.sinDatos ? PENDIENTE_DE_CARGA : fmtVE(s.totalUsd),
        options: { bold: true, color: COLOR_WHITE, fill: { color: COLOR_NAVY }, align: 'right' },
      })),
      { text: fmtVE(model.lamina2.totalGeneralAnioUsd), options: { bold: true, color: COLOR_WHITE, fill: { color: COLOR_NAVY }, align: 'right' } },
    ];

    addTablaAjustada(slide, [headerRow, ...bodyRows, rowAjuste, rowTotal], {
      x: 0.3,
      y: 4.25,
      w: 12.733,
      fontFace: FONT_TABLE,
      fontSize: 10,
      border: { type: 'solid', pt: 0.5, color: COLOR_BORDER },
      rowH: 0.3,
    }, { maxY: 7.25 });
  }

  // ============================================================================
  // LÁMINA 3 · COSTOS PROYECTOS EXTERNOS (§10.3 & §10.6)
  // ============================================================================
  {
    const slide = pptx.addSlide();
    slide.background = { color: COLOR_WHITE };
    totalLaminas++;

    addSlideTitle(slide, 'Costos Proyectos Externos', model);

    const mesCortoTit = model.mesNombre.slice(0, 3);
    addKpiCard(
      slide,
      0.3,
      0.85,
      2.15,
      `Total ${mesCortoTit}`,
      model.sinDatos ? PENDIENTE_DE_CARGA : fmtUsd(model.lamina3.totalMesUsd)
    );
    // Corrección §10.6: segunda tarjeta dice "Variación {Mes}" (no "Total Jun")
    addKpiCard(
      slide,
      2.6,
      0.85,
      2.15,
      `Variación ${mesCortoTit}`,
      model.sinDatos ? '—' : fmtVarText(model.lamina3.variacionPct),
      model.lamina3.variacionPct !== null && model.lamina3.variacionPct > 0 ? COLOR_ALERT_TXT : '166534'
    );
    addKpiCard(
      slide,
      4.9,
      0.85,
      1.7,
      'Nº Proyectos',
      String(model.lamina3.numProyectosActivos)
    );

    addLineChart(slide, pptx, {
      x: 0.3,
      y: 1.72,
      w: 6.3,
      h: 2.15,
      title: 'Evolutivo Proyectos Externos',
      labels: model.lamina3.serieMensual.map((s) => s.mesCorto),
      values: model.lamina3.serieMensual.map((s) => Math.round(s.totalUsd)),
    });

    // Barras comparativas Distribución Proyectos Externos (§10.2 & §10.6)
    const antLabel = model.mesAnteriorNombre || 'Mes ant.';
    const actLabel = model.mesNombre;
    slide.addText(`Distribución Proyectos Externos (${antLabel} / ${actLabel})`, {
      x: 6.8,
      y: 0.85,
      w: 6.23,
      h: 0.3,
      fontFace: FONT_BODY,
      fontSize: 13,
      bold: true,
      color: COLOR_AXIS,
      align: 'center',
    });

    const catsRev = model.lamina3.categoriasComparativas.slice().reverse();
    slide.addChart(
      pptx.ChartType.bar,
      [
        {
          name: antLabel,
          labels: catsRev.map((c) => c.categoria),
          values: catsRev.map((c) => Math.round(c.mesAnteriorUsd)),
        },
        {
          name: actLabel,
          labels: catsRev.map((c) => c.categoria),
          values: catsRev.map((c) => Math.round(c.mesActualUsd)),
        },
      ],
      {
        x: 6.8,
        y: 1.18,
        w: 6.23,
        h: 2.05,
        barDir: 'bar',
        barGrouping: 'clustered',
        barOverlapPct: 100,
        chartColors: [COLOR_GRAY_ROW, COLOR_NAVY],
        showTitle: false,
        showLegend: true,
        legendPos: 't',
        legendFontFace: FONT_BODY,
        legendFontSize: 9,
        showValue: true,
        dataLabelPosition: 'outEnd',
        dataLabelFontFace: FONT_BODY,
        dataLabelFontSize: 8,
        dataLabelColor: COLOR_BLACK,
        dataLabelFormatCode: '#,##0',
        catAxisLabelColor: COLOR_AXIS,
        catAxisLabelFontFace: FONT_BODY,
        catAxisLabelFontSize: 9,
        valAxisHidden: true,
        valGridLine: { style: 'none' },
        catGridLine: { style: 'none' },
      }
    );

    addCommentBox(
      slide,
      6.8,
      3.3,
      6.23,
      0.62,
      'Observación',
      getComentario('lamina-3-externos')
    );

    // Tabla Top 80 % Proyectos Externos del mes
    slide.addText('Top 80 % Proyectos Externos del mes', {
      x: 0.3,
      y: 3.98,
      w: 12.733,
      h: 0.28,
      fontFace: FONT_BODY,
      fontSize: 14,
      bold: true,
      color: COLOR_BLACK,
    });

    const topHeader = [
      { text: 'Proyecto', options: { bold: true, color: COLOR_WHITE, fill: { color: COLOR_NAVY }, align: 'left' } },
      { text: 'Cta. Auxiliar', options: { bold: true, color: COLOR_WHITE, fill: { color: COLOR_NAVY }, align: 'center' } },
      { text: String(model.anio - 1), options: { bold: true, color: COLOR_WHITE, fill: { color: COLOR_NAVY }, align: 'right' } },
      { text: `Ajuste ${model.anio - 1}`, options: { bold: true, color: COLOR_WHITE, fill: { color: COLOR_NAVY }, align: 'right' } },
      ...model.mesesTabla.map((m) => ({
        text: new Date(2026, m - 1, 1).toLocaleString('es-VE', { month: 'short' }).replace('.', ''),
        options: { bold: true, color: COLOR_WHITE, fill: { color: COLOR_NAVY }, align: 'right' },
      })),
      { text: 'Presupuesto', options: { bold: true, color: COLOR_WHITE, fill: { color: COLOR_NAVY }, align: 'right' } },
      { text: 'Total', options: { bold: true, color: COLOR_WHITE, fill: { color: COLOR_NAVY }, align: 'right' } },
      { text: '%', options: { bold: true, color: COLOR_WHITE, fill: { color: COLOR_NAVY }, align: 'right' } },
    ];

    const topRows = model.lamina3.top80Proyectos.slice(0, 8).map((p, idx) => {
      const bg = p.esOtros ? COLOR_GRAY_ROW : idx % 2 === 1 ? COLOR_CARD_BG : COLOR_WHITE;
      return [
        { text: p.nombreCorto, options: { bold: Boolean(p.esOtros), fill: { color: bg }, align: 'left' } },
        { text: p.esOtros ? '—' : p.cuentaAux, options: { fill: { color: bg }, align: 'center' } },
        { text: fmtVE(p.total2025Usd), options: { fill: { color: bg }, align: 'right' } },
        { text: fmtVE(p.ajuste2025Usd), options: { fill: { color: bg }, align: 'right' } },
        ...model.mesesTabla.map((m) => ({
          text: fmtVE(p.porMes[m] || 0),
          options: { fill: { color: bg }, align: 'right' },
        })),
        { text: p.presupuestoUsd !== null ? fmtVE(p.presupuestoUsd) : '—', options: { fill: { color: bg }, align: 'right' } },
        { text: fmtVE(p.totalAnioUsd), options: { bold: true, fill: { color: bg }, align: 'right' } },
        { text: fmtPct(p.porcentajeMes, 1), options: { fill: { color: bg }, align: 'right' } },
      ];
    });

    const topTotalRow = [
      { text: 'Total Proyectos Externos', options: { bold: true, color: COLOR_WHITE, fill: { color: COLOR_NAVY }, align: 'left' } },
      { text: '', options: { fill: { color: COLOR_NAVY } } },
      { text: fmtVE(model.lamina3.total2025ExternosUsd), options: { bold: true, color: COLOR_WHITE, fill: { color: COLOR_NAVY }, align: 'right' } },
      { text: fmtVE(model.lamina3.ajuste2025ExternosUsd), options: { bold: true, color: COLOR_WHITE, fill: { color: COLOR_NAVY }, align: 'right' } },
      ...model.lamina3.serieMensual.map((s) => ({
        text: fmtVE(s.totalUsd),
        options: { bold: true, color: COLOR_WHITE, fill: { color: COLOR_NAVY }, align: 'right' },
      })),
      { text: '—', options: { bold: true, color: COLOR_WHITE, fill: { color: COLOR_NAVY }, align: 'right' } },
      { text: fmtVE(model.lamina3.totalAnioExternosUsd), options: { bold: true, color: COLOR_WHITE, fill: { color: COLOR_NAVY }, align: 'right' } },
      { text: '100,0 %', options: { bold: true, color: COLOR_WHITE, fill: { color: COLOR_NAVY }, align: 'right' } },
    ];

    // Línea Ajuste (Normalizaciones · D13): Total = proyectos + Ajuste
    const hayAjusteL3 =
      Math.abs(model.lamina3.ajusteTotalAnioUsd || 0) >= 0.5 ||
      model.mesesTabla.some((m) => Math.abs(model.lamina3.ajustePorMes?.[m] || 0) >= 0.5);
    const topAjusteRow = [
      { text: 'Ajuste (Normalizaciones)', options: { italic: true, fill: { color: COLOR_GRAY_ROW }, align: 'left' } },
      { text: '—', options: { fill: { color: COLOR_GRAY_ROW }, align: 'center' } },
      { text: '—', options: { fill: { color: COLOR_GRAY_ROW }, align: 'right' } },
      { text: '—', options: { fill: { color: COLOR_GRAY_ROW }, align: 'right' } },
      ...model.mesesTabla.map((m) => ({
        text: fmtVE(model.lamina3.ajustePorMes?.[m] || 0),
        options: { fill: { color: COLOR_GRAY_ROW }, align: 'right' },
      })),
      { text: '—', options: { fill: { color: COLOR_GRAY_ROW }, align: 'right' } },
      { text: fmtVE(model.lamina3.ajusteTotalAnioUsd || 0), options: { bold: true, fill: { color: COLOR_GRAY_ROW }, align: 'right' } },
      { text: '—', options: { fill: { color: COLOR_GRAY_ROW }, align: 'right' } },
    ];

    addTablaAjustada(slide, [topHeader, ...topRows, ...(hayAjusteL3 ? [topAjusteRow] : []), topTotalRow], {
      x: 0.3,
      y: 4.3,
      w: 12.733,
      fontFace: FONT_TABLE,
      fontSize: 9.5,
      border: { type: 'solid', pt: 0.5, color: COLOR_BORDER },
      rowH: 0.27,
    }, { maxY: 7.25 });
  }

  // ============================================================================
  // LÁMINA 4 · PROYECTOS EXTERNOS – VARIACIONES (D6 · §10.3)
  // ============================================================================
  {
    const slide = pptx.addSlide();
    slide.background = { color: COLOR_WHITE };
    totalLaminas++;

    addSlideTitle(slide, 'Proyectos Externos – variaciones', model);

    slide.addText(`Proyectos con variaciones importantes en ${model.mesNombre}`, {
      x: 0.3,
      y: 0.85,
      w: 12.733,
      h: 0.3,
      fontFace: FONT_BODY,
      fontSize: 14,
      bold: true,
      italic: true,
      color: COLOR_BLACK,
    });

    const proyVarHeader = [
      { text: 'Proyecto', options: { bold: true, color: COLOR_WHITE, fill: { color: COLOR_NAVY }, align: 'left' } },
      ...model.mesesTabla.map((m) => ({
        text: new Date(2026, m - 1, 1).toLocaleString('es-VE', { month: 'short' }).replace('.', ''),
        options: { bold: true, color: COLOR_WHITE, fill: { color: COLOR_NAVY }, align: 'right' },
      })),
      { text: 'Diferencia', options: { bold: true, color: COLOR_WHITE, fill: { color: COLOR_NAVY }, align: 'right' } },
      { text: 'Variación', options: { bold: true, color: COLOR_WHITE, fill: { color: COLOR_NAVY }, align: 'right' } },
      { text: 'Evolutivo', options: { bold: true, color: COLOR_WHITE, fill: { color: COLOR_NAVY }, align: 'center' } },
    ];

    const proysVar = model.lamina4.proyectosVariacion.slice(0, 5);
    const proyVarRows =
      proysVar.length > 0
        ? proysVar.map((p, idx) => {
            const bg = idx % 2 === 1 ? COLOR_CARD_BG : COLOR_WHITE;
            return [
              { text: `${p.nombreCorto} (${p.cuentaAux})`, options: { fill: { color: bg }, align: 'left' } },
              ...model.mesesTabla.map((m) => ({
                text: fmtVE(p.porMes[m] || 0),
                options: { fill: { color: bg }, align: 'right' },
              })),
              { text: fmtUsd(p.diferenciaUsd), options: { fill: { color: bg }, align: 'right' } },
              {
                text: fmtVarText(p.variacionPct),
                options: {
                  bold: true,
                  color: p.variacionPct >= 0 ? COLOR_ALERT_TXT : '166534',
                  fill: { color: bg },
                  align: 'right',
                },
              },
              { text: '', options: { fill: { color: bg } } },
            ];
          })
        : [
            [
              {
                text: 'Sin proyectos que superen el umbral de variación importante (D6: ±50 % y ±$2.000).',
                options: { colspan: model.mesesTabla.length + 4, italic: true, color: COLOR_AXIS, align: 'center' },
              },
            ],
          ];

    addTablaAjustada(slide, [proyVarHeader, ...proyVarRows], {
      x: 0.3,
      y: 1.18,
      w: 12.733,
      fontFace: FONT_TABLE,
      fontSize: 10,
      border: { type: 'solid', pt: 0.5, color: COLOR_BORDER },
      rowH: 0.32,
    }, { maxY: 3.1, fijas: { [proyVarHeader.length - 1]: 1.083 } });

    // Mini evolutivos en la última columna de proyectos
    proysVar.forEach((p, idx) => {
      addMiniSparkline(slide, pptx, 0.3 + 12.733 - 1.083 + 0.04, 1.18 + 0.32 * (idx + 1) + 0.03, 1.0, 0.26, p.miniSerie);
    });

    addCommentBox(
      slide,
      0.3,
      3.15,
      12.733,
      0.58,
      'Proyectos',
      getComentario('lamina-4-variaciones-proyectos')
    );

    slide.addText(`Voces de gasto con variaciones importantes en ${model.mesNombre}`, {
      x: 0.3,
      y: 3.88,
      w: 12.733,
      h: 0.3,
      fontFace: FONT_BODY,
      fontSize: 14,
      bold: true,
      italic: true,
      color: COLOR_BLACK,
    });

    const vozHeader = [
      { text: 'Categoría', options: { bold: true, color: COLOR_WHITE, fill: { color: COLOR_NAVY }, align: 'left' } },
      { text: 'Voz de Gasto', options: { bold: true, color: COLOR_WHITE, fill: { color: COLOR_NAVY }, align: 'left' } },
      { text: model.mesAnteriorNombre || 'Mes Ant.', options: { bold: true, color: COLOR_WHITE, fill: { color: COLOR_NAVY }, align: 'right' } },
      { text: model.mesNombre, options: { bold: true, color: COLOR_WHITE, fill: { color: COLOR_NAVY }, align: 'right' } },
      { text: 'Diferencia', options: { bold: true, color: COLOR_WHITE, fill: { color: COLOR_NAVY }, align: 'right' } },
      { text: 'Variación', options: { bold: true, color: COLOR_WHITE, fill: { color: COLOR_NAVY }, align: 'right' } },
    ];

    const vocesVar = model.lamina4.vocesVariacion.slice(0, 7);
    const vozRows =
      vocesVar.length > 0
        ? vocesVar.map((v, idx) => {
            const bg = idx % 2 === 1 ? COLOR_CARD_BG : COLOR_WHITE;
            return [
              { text: v.categoria, options: { fill: { color: bg }, align: 'left' } },
              { text: v.vozGasto, options: { fill: { color: bg }, align: 'left' } },
              { text: fmtVE(v.mesAnteriorUsd), options: { fill: { color: bg }, align: 'right' } },
              { text: fmtVE(v.mesActualUsd), options: { fill: { color: bg }, align: 'right' } },
              { text: fmtUsd(v.diferenciaUsd), options: { fill: { color: bg }, align: 'right' } },
              {
                text: fmtVarText(v.variacionPct),
                options: {
                  bold: true,
                  color: v.variacionPct >= 0 ? COLOR_ALERT_TXT : '166534',
                  fill: { color: bg },
                  align: 'right',
                },
              },
            ];
          })
        : [
            [
              {
                text: 'Sin voces de gasto que superen el umbral de variación importante (D6).',
                options: { colspan: 6, italic: true, color: COLOR_AXIS, align: 'center' },
              },
            ],
          ];

    addTablaAjustada(slide, [vozHeader, ...vozRows], {
      x: 0.3,
      y: 4.2,
      w: 12.733,
      fontFace: FONT_TABLE,
      fontSize: 10,
      border: { type: 'solid', pt: 0.5, color: COLOR_BORDER },
      rowH: 0.28,
    }, { maxY: 6.53 });

    addCommentBox(
      slide,
      0.3,
      6.58,
      12.733,
      0.58,
      'Voces de gasto',
      getComentario('lamina-4-variaciones-voces')
    );
  }

  // ============================================================================
  // LÁMINA 5 · TOTAL PROYECTOS EXTERNOS CON DESPACHOS (PAGINACIÓN > 24 FILAS)
  // ============================================================================
  {
    const filas = model.lamina5.filas;
    const MAX_FILAS_POR_SLIDE = 20;
    const chunks: typeof filas[] = [];
    for (let i = 0; i < Math.max(1, filas.length); i += MAX_FILAS_POR_SLIDE) {
      chunks.push(filas.slice(i, i + MAX_FILAS_POR_SLIDE));
    }

    chunks.forEach((chunk, chunkIdx) => {
      const slide = pptx.addSlide();
      slide.background = { color: COLOR_WHITE };
      totalLaminas++;

      const cont = chunkIdx > 0 ? ' (cont.)' : '';
      addSlideTitle(
        slide,
        `Total Proyectos Externos con Despachos ${model.mesNombre} ${model.anio}${cont}`,
        model
      );

      const header = [
        { text: 'Cta. Auxiliar', options: { bold: true, color: COLOR_WHITE, fill: { color: COLOR_NAVY }, align: 'center' } },
        { text: 'Proyecto', options: { bold: true, color: COLOR_WHITE, fill: { color: COLOR_NAVY }, align: 'left' } },
        { text: `${model.mesNombre} (USD)`, options: { bold: true, color: COLOR_WHITE, fill: { color: COLOR_NAVY }, align: 'right' } },
        { text: 'Acumulado (USD)', options: { bold: true, color: COLOR_WHITE, fill: { color: COLOR_NAVY }, align: 'right' } },
        { text: 'Presupuesto (USD)', options: { bold: true, color: COLOR_WHITE, fill: { color: COLOR_NAVY }, align: 'right' } },
        { text: '% consumo', options: { bold: true, color: COLOR_WHITE, fill: { color: COLOR_NAVY }, align: 'right' } },
      ];

      const rows = chunk.map((f, idx) => {
        const bg = f.esSoloNormalizacion ? COLOR_GRAY_ROW : idx % 2 === 1 ? COLOR_CARD_BG : COLOR_WHITE;
        return [
          { text: f.cuentaAux, options: { fill: { color: bg }, align: 'center' } },
          { text: f.nombreCorto, options: { fill: { color: bg }, align: 'left' } },
          { text: fmtVE(f.totalMesUsd + f.ajusteMesUsd), options: { fill: { color: bg }, align: 'right' } },
          { text: fmtVE(f.acumuladoDesde2024Usd), options: { fill: { color: bg }, align: 'right' } },
          { text: f.presupuestoUsd !== null ? fmtVE(f.presupuestoUsd) : 'Sin presupuesto', options: { fill: { color: bg }, align: 'right' } },
          {
            text: f.porcentajeConsumo !== null ? fmtPct(f.porcentajeConsumo, 1) : '—',
            options: {
              bold: f.excedePresupuesto,
              color: f.excedePresupuesto ? COLOR_ALERT_TXT : COLOR_BLACK,
              fill: { color: f.excedePresupuesto ? COLOR_ALERT_BG : bg },
              align: 'right',
            },
          },
        ];
      });

      const esUltimo = chunkIdx === chunks.length - 1;
      const footerRows = esUltimo
        ? [
            [
              { text: '', options: { fill: { color: COLOR_CARD_BG } } },
              { text: 'Total mes', options: { bold: true, fill: { color: COLOR_CARD_BG }, align: 'left' } },
              { text: fmtVE(model.lamina5.totalMesNormalUsd), options: { bold: true, fill: { color: COLOR_CARD_BG }, align: 'right' } },
              { text: '', options: { fill: { color: COLOR_CARD_BG } } },
              { text: '', options: { fill: { color: COLOR_CARD_BG } } },
              { text: '', options: { fill: { color: COLOR_CARD_BG } } },
            ],
            [
              { text: '', options: { fill: { color: COLOR_CARD_BG } } },
              { text: 'Total Ajuste', options: { bold: true, fill: { color: COLOR_CARD_BG }, align: 'left' } },
              { text: fmtVE(model.lamina5.totalMesAjusteUsd), options: { bold: true, fill: { color: COLOR_CARD_BG }, align: 'right' } },
              { text: '', options: { fill: { color: COLOR_CARD_BG } } },
              { text: '', options: { fill: { color: COLOR_CARD_BG } } },
              { text: '', options: { fill: { color: COLOR_CARD_BG } } },
            ],
            [
              { text: '', options: { fill: { color: COLOR_NAVY } } },
              { text: 'Total', options: { bold: true, color: COLOR_WHITE, fill: { color: COLOR_NAVY }, align: 'left' } },
              { text: fmtVE(model.lamina5.totalMesConsolidadoUsd), options: { bold: true, color: COLOR_WHITE, fill: { color: COLOR_NAVY }, align: 'right' } },
              { text: fmtVE(model.lamina5.totalAcumuladoDesde2024Usd), options: { bold: true, color: COLOR_WHITE, fill: { color: COLOR_NAVY }, align: 'right' } },
              { text: fmtVE(model.lamina5.totalPresupuestoUsd), options: { bold: true, color: COLOR_WHITE, fill: { color: COLOR_NAVY }, align: 'right' } },
              { text: '', options: { fill: { color: COLOR_NAVY } } },
            ],
          ]
        : [];

      addTablaAjustada(slide, [header, ...rows, ...footerRows], {
        x: 0.3,
        y: 0.85,
        w: 12.733,
        fontFace: FONT_TABLE,
        fontSize: 9.5,
        border: { type: 'solid', pt: 0.5, color: COLOR_BORDER },
        rowH: 0.21,
      }, { maxY: 7.0 });

      slide.addText(
        'Sombreados en gris aquellos proyectos que ya están culminados pero tuvieron imputación por normalización · Se considera el acumulado de proyectos que iniciaron en 2024.',
        {
          x: 0.3,
          y: 7.05,
          w: 12.733,
          h: 0.3,
          fontFace: FONT_BODY,
          fontSize: 11,
          italic: true,
          color: COLOR_AXIS,
        }
      );
    });
  }

  // ============================================================================
  // LÁMINA 6 · TOP MATERIALES DIRECTOS (§10.3)
  // ============================================================================
  {
    const slide = pptx.addSlide();
    slide.background = { color: COLOR_WHITE };
    totalLaminas++;

    addSlideTitle(slide, `Top Materiales Directos ${model.mesNombre}`, model);

    const top3 = model.lamina6.top3Proyectos;
    // Calcular máximo por proyecto para resaltar celda (#0E2841)
    const maxPorProyecto: Record<string, number> = {};
    for (const tp of top3) {
      maxPorProyecto[tp.cuentaAux] = Math.max(
        0,
        ...model.lamina6.matrizVoces.map((v) => v.porProyecto[tp.cuentaAux] || 0)
      );
    }

    const matHeader = [
      { text: 'Voz de Gasto', options: { bold: true, color: COLOR_WHITE, fill: { color: COLOR_NAVY }, align: 'left' } },
      ...top3.map((tp) => ({
        text: tp.nombreCorto,
        options: { bold: true, color: COLOR_WHITE, fill: { color: COLOR_NAVY }, align: 'right' },
      })),
      { text: 'Otros', options: { bold: true, color: COLOR_WHITE, fill: { color: COLOR_NAVY }, align: 'right' } },
      { text: 'Total', options: { bold: true, color: COLOR_WHITE, fill: { color: COLOR_NAVY }, align: 'right' } },
    ];

    const matRows = model.lamina6.matrizVoces.slice(0, 8).map((v, idx) => {
      const bg = idx % 2 === 1 ? COLOR_CARD_BG : COLOR_WHITE;
      return [
        { text: v.vozGasto, options: { fill: { color: bg }, align: 'left' } },
        ...top3.map((tp) => {
          const val = v.porProyecto[tp.cuentaAux] || 0;
          const isMax = val > 0 && val === maxPorProyecto[tp.cuentaAux];
          return {
            text: fmtVE(val),
            options: {
              bold: isMax,
              color: isMax ? COLOR_WHITE : COLOR_BLACK,
              fill: { color: isMax ? COLOR_DARK_CELL : bg },
              align: 'right',
            },
          };
        }),
        { text: fmtVE(v.otrosUsd), options: { fill: { color: bg }, align: 'right' } },
        { text: fmtVE(v.totalUsd), options: { bold: true, fill: { color: bg }, align: 'right' } },
      ];
    });

    addTablaAjustada(slide, [matHeader, ...matRows], {
      x: 0.3,
      y: 0.85,
      w: 7.45,
      fontFace: FONT_TABLE,
      fontSize: 9.5,
      border: { type: 'solid', pt: 0.5, color: COLOR_BORDER },
      rowH: 0.27,
    }, { maxY: 3.4 });

    // Bloque Detalle (ítems principales por voz en k USD)
    slide.addText('Detalle (principales ítems en k USD)', {
      x: 0.3,
      y: 3.45,
      w: 7.45,
      h: 0.28,
      fontFace: FONT_BODY,
      fontSize: 14,
      bold: true,
      color: COLOR_BLACK,
    });

    const detalleLineas = model.lamina6.matrizVoces
      .slice(0, 5)
      .map((v) => {
        const itemsTxt = v.itemsDetalle
          .slice(0, 3)
          .map((it) => `${it.descripcion} (${it.nombreCorto} = ${fmtKUsd(it.totalUsd)})`)
          .join(' · ');
        return `• ${v.vozGasto}: ${itemsTxt || INFORMACION_NO_DISPONIBLE}`;
      })
      .join('\n');

    slide.addShape('roundRect', {
      x: 0.3,
      y: 3.78,
      w: 7.45,
      h: 3.3,
      fill: { color: COLOR_CARD_BG },
      line: { color: COLOR_BORDER, pt: 1 },
      rectRadius: 0.08,
    });
    slide.addText(detalleLineas || INFORMACION_NO_DISPONIBLE, {
      x: 0.42,
      y: 3.88,
      w: 7.21,
      h: 3.1,
      fontFace: FONT_BODY,
      fontSize: 10.5,
      color: COLOR_BLACK,
      valign: 'top',
      wrap: true,
    });

    // Tabla Top voces de gasto acumuladas (top 10 + otros + 100 %)
    slide.addText('Top voces de gasto acumuladas', {
      x: 7.95,
      y: 0.85,
      w: 5.08,
      h: 0.28,
      fontFace: FONT_BODY,
      fontSize: 14,
      bold: true,
      color: COLOR_BLACK,
    });

    const acumHeader = [
      { text: 'Voz de Gasto', options: { bold: true, color: COLOR_WHITE, fill: { color: COLOR_NAVY }, align: 'left' } },
      { text: 'USD', options: { bold: true, color: COLOR_WHITE, fill: { color: COLOR_NAVY }, align: 'right' } },
      { text: '%', options: { bold: true, color: COLOR_WHITE, fill: { color: COLOR_NAVY }, align: 'right' } },
      { text: 'Evol.', options: { bold: true, color: COLOR_WHITE, fill: { color: COLOR_NAVY }, align: 'center' } },
    ];

    const acumRows: pptxgen.TableRow[] = model.lamina6.top10VocesAcumuladas.map((v, idx) => {
      const bg = idx % 2 === 1 ? COLOR_CARD_BG : COLOR_WHITE;
      return [
        { text: v.vozGasto, options: { fill: { color: bg }, align: 'left' } },
        { text: fmtVE(v.totalUsd), options: { fill: { color: bg }, align: 'right' } },
        { text: fmtPct(v.porcentajeAcumulado, 1), options: { fill: { color: bg }, align: 'right' } },
        { text: '', options: { fill: { color: bg } } },
      ];
    });

    const pctOtros =
      (model.lamina6 as { porcentajeOtrasVoces?: number }).porcentajeOtrasVoces ??
      (model.lamina6.totalGeneralMaterialesUsd > 0
        ? (model.lamina6.otrasVocesAcumuladasUsd / model.lamina6.totalGeneralMaterialesUsd) * 100
        : 0);
    acumRows.push([
      { text: 'Otros', options: { fill: { color: COLOR_GRAY_ROW }, align: 'left' } },
      { text: fmtVE(model.lamina6.otrasVocesAcumuladasUsd), options: { fill: { color: COLOR_GRAY_ROW }, align: 'right' } },
      { text: fmtPct(pctOtros, 1), options: { fill: { color: COLOR_GRAY_ROW }, align: 'right' } },
      { text: '', options: { fill: { color: COLOR_GRAY_ROW } } },
    ]);
    acumRows.push([
      { text: 'Total', options: { bold: true, color: COLOR_WHITE, fill: { color: COLOR_NAVY }, align: 'left' } },
      { text: fmtVE(model.lamina6.totalGeneralMaterialesUsd), options: { bold: true, color: COLOR_WHITE, fill: { color: COLOR_NAVY }, align: 'right' } },
      { text: '100,0 %', options: { bold: true, color: COLOR_WHITE, fill: { color: COLOR_NAVY }, align: 'right' } },
      { text: '', options: { fill: { color: COLOR_NAVY } } },
    ]);

    addTablaAjustada(slide, [acumHeader, ...acumRows], {
      x: 7.95,
      y: 1.18,
      w: 5.08,
      fontFace: FONT_TABLE,
      fontSize: 9,
      border: { type: 'solid', pt: 0.5, color: COLOR_BORDER },
      rowH: 0.28,
    }, { maxY: 7.25, fijas: { 3: 0.9 } });

    model.lamina6.top10VocesAcumuladas.forEach((v, idx) => {
      addMiniSparkline(slide, pptx, 7.95 + 5.08 - 0.9 + 0.05, 1.18 + 0.28 * (idx + 1) + 0.03, 0.8, 0.22, v.miniSerie);
    });
  }

  // ============================================================================
  // LÁMINAS 7+ · BLOQUE DE 3 LÁMINAS POR CADA PROYECTO DETALLADO (D21)
  // ============================================================================
  for (const pd of model.proyectosDetallados) {
    // 7A. PROYECTO {NOMBRE}: GENERAL
    {
      const slide = pptx.addSlide();
      slide.background = { color: COLOR_WHITE };
      totalLaminas++;

      addSlideTitle(slide, `PROYECTO ${pd.nombreCorto}: GENERAL`, model, { uppercase: true });

      const mesCortoTit = model.mesNombre.slice(0, 3);
      addKpiCard(slide, 0.3, 0.85, 2.1, 'Acumulado histórico', fmtUsd(pd.acumuladoHistoricoUsd));
      addKpiCard(slide, 2.55, 0.85, 2.1, mesCortoTit, fmtUsd(pd.totalMesUsd));
      addKpiCard(
        slide,
        4.8,
        0.85,
        2.1,
        'Variación',
        fmtVarText(pd.variacionPct),
        pd.variacionPct !== null && pd.variacionPct > 0 ? COLOR_ALERT_TXT : '166534'
      );

      addLineChart(slide, pptx, {
        x: 0.3,
        y: 1.72,
        w: 6.2,
        h: 2.15,
        title: 'Evolutivo',
        labels: pd.serieMensual.map((s) => s.mesCorto),
        values: pd.serieMensual.map((s) => Math.round(s.totalUsd)),
      });

      addLineChart(slide, pptx, {
        x: 6.75,
        y: 0.85,
        w: 6.28,
        h: 3.02,
        title: 'Evolutivo Mano de Obra (trabajadores promedio/mes)',
        labels: pd.modTrabajadoresPorMes.map((m) => m.mesCorto),
        values: pd.modTrabajadoresPorMes.map((m) => m.trabajadoresPromedio),
      });

      // Tabla Tipo × meses + Total Proyecto
      const header = [
        { text: 'Tipo de Costo', options: { bold: true, color: COLOR_WHITE, fill: { color: COLOR_NAVY }, align: 'left' } },
        ...model.mesesTabla.map((m) => ({
          text: new Date(2026, m - 1, 1).toLocaleString('es-VE', { month: 'short' }).replace('.', ''),
          options: { bold: true, color: COLOR_WHITE, fill: { color: COLOR_NAVY }, align: 'right' },
        })),
        { text: `Total ${model.anio}`, options: { bold: true, color: COLOR_WHITE, fill: { color: COLOR_NAVY }, align: 'right' } },
      ];

      const rows = pd.tablaCategorias.map((cat, idx) => {
        const bg = idx % 2 === 1 ? COLOR_CARD_BG : COLOR_WHITE;
        return [
          { text: cat.categoria, options: { fill: { color: bg }, align: 'left' } },
          ...model.mesesTabla.map((m) => ({
            text: fmtVE(cat.porMes[m] || 0),
            options: { fill: { color: bg }, align: 'right' },
          })),
          { text: fmtVE(cat.totalUsd), options: { bold: true, fill: { color: bg }, align: 'right' } },
        ];
      });

      const totRow = [
        { text: 'Total Proyecto', options: { bold: true, color: COLOR_WHITE, fill: { color: COLOR_NAVY }, align: 'left' } },
        ...pd.serieMensual.map((s) => ({
          text: fmtVE(s.totalUsd),
          options: { bold: true, color: COLOR_WHITE, fill: { color: COLOR_NAVY }, align: 'right' },
        })),
        { text: fmtVE(pd.totalGeneralAnioUsd), options: { bold: true, color: COLOR_WHITE, fill: { color: COLOR_NAVY }, align: 'right' } },
      ];

      const hayAjusteProy = model.mesesTabla.some((m) => Math.abs(pd.ajustePorMes?.[m] || 0) >= 0.5);
      const ajusteRowProy = [
        { text: 'Ajuste (Normalizaciones)', options: { italic: true, fill: { color: COLOR_GRAY_ROW }, align: 'left' } },
        ...model.mesesTabla.map((m) => ({
          text: fmtVE(pd.ajustePorMes?.[m] || 0),
          options: { fill: { color: COLOR_GRAY_ROW }, align: 'right' },
        })),
        { text: fmtVE(pd.ajusteTotalUsd || 0), options: { bold: true, fill: { color: COLOR_GRAY_ROW }, align: 'right' } },
      ];

      addTablaAjustada(slide, [header, ...rows, ...(hayAjusteProy ? [ajusteRowProy] : []), totRow], {
        x: 0.3,
        y: 4.02,
        w: 12.733,
        fontFace: FONT_TABLE,
        fontSize: 9.5,
        border: { type: 'solid', pt: 0.5, color: COLOR_BORDER },
        rowH: 0.28,
      }, { maxY: 6.4 });

      addCommentBox(
        slide,
        0.3,
        6.45,
        12.733,
        0.72,
        pd.nombreCorto,
        getComentario(`proyecto-${pd.cuentaAux}-general`)
      );
    }

    // 7B. PROYECTO {NOMBRE}: SERVICIOS DIRECTOS
    {
      const slide = pptx.addSlide();
      slide.background = { color: COLOR_WHITE };
      totalLaminas++;

      addSlideTitle(slide, `PROYECTO ${pd.nombreCorto}: SERVICIOS DIRECTOS`, model, { uppercase: true });

      const header = [
        { text: 'Tipo de Servicio', options: { bold: true, color: COLOR_WHITE, fill: { color: COLOR_NAVY }, align: 'left' } },
        ...model.mesesTabla.map((m) => ({
          text: new Date(2026, m - 1, 1).toLocaleString('es-VE', { month: 'short' }).replace('.', ''),
          options: { bold: true, color: COLOR_WHITE, fill: { color: COLOR_NAVY }, align: 'right' },
        })),
        { text: 'Total general', options: { bold: true, color: COLOR_WHITE, fill: { color: COLOR_NAVY }, align: 'right' } },
      ];

      const filasServ = plegarFilas(pd.serviciosDirectos.filas, 10, model.mesesTabla, (f) => f.vozGasto, (porMes, totalUsd, n) => ({
        vozGasto: `Otros servicios (${n})`,
        porMes,
        totalUsd,
      }));
      const rows =
        filasServ.length > 0
          ? filasServ.map((f, idx) => {
              const bg = idx % 2 === 1 ? COLOR_CARD_BG : COLOR_WHITE;
              return [
                { text: f.vozGasto, options: { fill: { color: bg }, align: 'left' } },
                ...model.mesesTabla.map((m) => ({
                  text: fmtVE(f.porMes[m] || 0),
                  options: { fill: { color: bg }, align: 'right' },
                })),
                { text: fmtVE(f.totalUsd), options: { bold: true, fill: { color: bg }, align: 'right' } },
              ];
            })
          : [
              [
                {
                  text: 'Sin servicios directos registrados en el período.',
                  options: { colspan: model.mesesTabla.length + 2, italic: true, color: COLOR_AXIS, align: 'center' },
                },
              ],
            ];

      const totRow = [
        { text: 'Total general', options: { bold: true, color: COLOR_WHITE, fill: { color: COLOR_NAVY }, align: 'left' } },
        ...pd.serviciosDirectos.serieMensual.map((s) => ({
          text: fmtVE(s.totalUsd),
          options: { bold: true, color: COLOR_WHITE, fill: { color: COLOR_NAVY }, align: 'right' },
        })),
        { text: fmtVE(pd.serviciosDirectos.totalGeneralUsd), options: { bold: true, color: COLOR_WHITE, fill: { color: COLOR_NAVY }, align: 'right' } },
      ];

      addTablaAjustada(slide, [header, ...rows, totRow], {
        x: 0.3,
        y: 0.85,
        w: 12.733,
        fontFace: FONT_TABLE,
        fontSize: 9.5,
        border: { type: 'solid', pt: 0.5, color: COLOR_BORDER },
        rowH: 0.27,
      }, { maxY: 4.25 });

      addLineChart(slide, pptx, {
        x: 0.3,
        y: 4.3,
        w: 7.4,
        h: 2.75,
        title: 'Evolutivo Servicios Directos',
        labels: pd.serviciosDirectos.serieMensual.map((s) => s.mesCorto),
        values: pd.serviciosDirectos.serieMensual.map((s) => Math.round(s.totalUsd)),
      });

      addCommentBox(
        slide,
        7.9,
        4.55,
        5.13,
        2.35,
        'Servicios Directos',
        getComentario(`proyecto-${pd.cuentaAux}-servicios`)
      );
    }

    // 7C. PROYECTO {NOMBRE}: HORAS MAQUINA
    {
      const slide = pptx.addSlide();
      slide.background = { color: COLOR_WHITE };
      totalLaminas++;

      addSlideTitle(slide, `PROYECTO ${pd.nombreCorto}: HORAS MAQUINA`, model, { uppercase: true });

      slide.addText('Horas acumuladas', {
        x: 0.3,
        y: 0.85,
        w: 6.4,
        h: 0.28,
        fontFace: FONT_BODY,
        fontSize: 14,
        bold: true,
        color: COLOR_BLACK,
      });

      const hmHeader = [
        { text: 'Código', options: { bold: true, color: COLOR_WHITE, fill: { color: COLOR_NAVY }, align: 'center' } },
        { text: 'Equipo', options: { bold: true, color: COLOR_WHITE, fill: { color: COLOR_NAVY }, align: 'left' } },
        { text: 'Tarifa', options: { bold: true, color: COLOR_WHITE, fill: { color: COLOR_NAVY }, align: 'right' } },
        { text: 'Hrs de Op', options: { bold: true, color: COLOR_WHITE, fill: { color: COLOR_NAVY }, align: 'right' } },
        { text: 'Total USD', options: { bold: true, color: COLOR_WHITE, fill: { color: COLOR_NAVY }, align: 'right' } },
      ];

      const eqRows =
        pd.horasMaquina.equipos.length > 0
          ? pd.horasMaquina.equipos.slice(0, 10).map((e, idx) => {
              const bg = idx % 2 === 1 ? COLOR_CARD_BG : COLOR_WHITE;
              return [
                { text: e.codigoEquipo || '—', options: { fill: { color: bg }, align: 'center' } },
                { text: e.equipo, options: { fill: { color: bg }, align: 'left' } },
                { text: e.tarifaUsd !== null ? fmtVE(e.tarifaUsd, 2) : 'N/D', options: { fill: { color: bg }, align: 'right' } },
                { text: e.horas !== null ? fmtVE(e.horas, 1) : 'N/D', options: { fill: { color: bg }, align: 'right' } },
                { text: fmtVE(e.totalUsd), options: { bold: true, fill: { color: bg }, align: 'right' } },
              ];
            })
          : [
              [
                {
                  text: 'Sin registros de Horas Máquina en el período.',
                  options: { colspan: 5, italic: true, color: COLOR_AXIS, align: 'center' },
                },
              ],
            ];

      addTablaAjustada(slide, [hmHeader, ...eqRows], {
        x: 0.3,
        y: 1.18,
        w: 6.4,
        fontFace: FONT_TABLE,
        fontSize: 9,
        border: { type: 'solid', pt: 0.5, color: COLOR_BORDER },
        rowH: 0.25,
      }, { maxY: 5.77 });

      // Distribución Mensual – Tipo de Equipos
      slide.addText('Distribución Mensual – Tipo de Equipos', {
        x: 6.9,
        y: 0.85,
        w: 6.13,
        h: 0.28,
        fontFace: FONT_BODY,
        fontSize: 14,
        bold: true,
        color: COLOR_BLACK,
      });

      const tipoHeader = [
        { text: 'Tipo de Equipo', options: { bold: true, color: COLOR_WHITE, fill: { color: COLOR_NAVY }, align: 'left' } },
        ...model.mesesTabla.map((m) => ({
          text: new Date(2026, m - 1, 1).toLocaleString('es-VE', { month: 'short' }).replace('.', ''),
          options: { bold: true, color: COLOR_WHITE, fill: { color: COLOR_NAVY }, align: 'right' },
        })),
        { text: 'Total', options: { bold: true, color: COLOR_WHITE, fill: { color: COLOR_NAVY }, align: 'right' } },
      ];

      const tipoRows =
        pd.horasMaquina.distribucionMensualPorTipo.length > 0
          ? pd.horasMaquina.distribucionMensualPorTipo.map((t, idx) => {
              const bg = idx % 2 === 1 ? COLOR_CARD_BG : COLOR_WHITE;
              return [
                { text: t.tipoEquipo, options: { fill: { color: bg }, align: 'left' } },
                ...model.mesesTabla.map((m) => ({
                  text: fmtVE(t.porMes[m] || 0),
                  options: { fill: { color: bg }, align: 'right' },
                })),
                { text: fmtVE(t.totalUsd), options: { bold: true, fill: { color: bg }, align: 'right' } },
              ];
            })
          : [
              [
                {
                  text: INFORMACION_NO_DISPONIBLE,
                  options: { colspan: model.mesesTabla.length + 2, italic: true, color: COLOR_AXIS, align: 'center' },
                },
              ],
            ];

      const tipoTotalRow = [
        { text: 'Total', options: { bold: true, color: COLOR_WHITE, fill: { color: COLOR_NAVY }, align: 'left' } },
        ...model.mesesTabla.map((m) => ({
          text: fmtVE(pd.horasMaquina.distribucionMensualPorTipo.reduce((a, t) => a + (t.porMes[m] || 0), 0)),
          options: { bold: true, color: COLOR_WHITE, fill: { color: COLOR_NAVY }, align: 'right' },
        })),
        {
          text: fmtVE(pd.horasMaquina.distribucionMensualPorTipo.reduce((a, t) => a + t.totalUsd, 0)),
          options: { bold: true, color: COLOR_WHITE, fill: { color: COLOR_NAVY }, align: 'right' },
        },
      ];

      addTablaAjustada(slide, [tipoHeader, ...tipoRows, ...(pd.horasMaquina.distribucionMensualPorTipo.length > 0 ? [tipoTotalRow] : [])], {
        x: 6.9,
        y: 1.18,
        w: 6.13,
        fontFace: FONT_TABLE,
        fontSize: 9,
        border: { type: 'solid', pt: 0.5, color: COLOR_BORDER },
        rowH: 0.25,
      }, { maxY: 3.35 });

      addLineChart(slide, pptx, {
        x: 6.9,
        y: 3.4,
        w: 6.13,
        h: 2.3,
        title: 'Evolutivo Horas Máquina',
        labels: pd.horasMaquina.serieMensual.map((s) => s.mesCorto),
        values: pd.horasMaquina.serieMensual.map((s) => Math.round(s.totalUsd)),
      });

      addCommentBox(
        slide,
        0.3,
        5.82,
        12.733,
        0.95,
        'Horas Máquina',
        getComentario(`proyecto-${pd.cuentaAux}-hm`)
      );

      if (pd.horasMaquina.notaSinDatosOficiales) {
        slide.addText(pd.horasMaquina.notaSinDatosOficiales, {
          x: 0.3,
          y: 6.95,
          w: 12.733,
          h: 0.3,
          fontFace: FONT_BODY,
          fontSize: 11,
          italic: true,
          color: COLOR_AXIS,
        });
      }
    }
  }

  // ============================================================================
  // LÁMINA FINAL · COSTOS INDIRECTOS (§10.2 & §10.3)
  // ============================================================================
  {
    const slide = pptx.addSlide();
    slide.background = { color: COLOR_WHITE };
    totalLaminas++;

    addSlideTitle(slide, 'COSTOS INDIRECTOS', model, { uppercase: true });

    slide.addText('Costos Indirectos a Prorratear', {
      x: 0.3,
      y: 0.85,
      w: 12.733,
      h: 0.28,
      fontFace: FONT_BODY,
      fontSize: 14,
      bold: true,
      color: COLOR_BLACK,
    });

    const rubHeader = [
      { text: 'Rubro', options: { bold: true, color: COLOR_WHITE, fill: { color: COLOR_NAVY }, align: 'left' } },
      ...model.mesesTabla.map((m) => ({
        text: new Date(2026, m - 1, 1).toLocaleString('es-VE', { month: 'short' }).replace('.', ''),
        options: { bold: true, color: COLOR_WHITE, fill: { color: COLOR_NAVY }, align: 'right' },
      })),
      { text: 'Total', options: { bold: true, color: COLOR_WHITE, fill: { color: COLOR_NAVY }, align: 'right' } },
    ];

    const rubFilas = plegarFilas(model.laminaIndirectos.rubros, 14, model.mesesTabla, (r) => r.rubro, (porMes, totalUsd, n) => ({
      rubro: `Otros rubros (${n})`,
      porMes,
      totalUsd,
    }));
    const rubRows =
      rubFilas.length > 0
        ? rubFilas.map((r, idx) => {
            const bg = idx % 2 === 1 ? COLOR_CARD_BG : COLOR_WHITE;
            return [
              { text: r.rubro, options: { fill: { color: bg }, align: 'left' } },
              ...model.mesesTabla.map((m) => ({
                text: fmtVE(r.porMes[m] || 0),
                options: { fill: { color: bg }, align: 'right' },
              })),
              { text: fmtVE(r.totalUsd), options: { bold: true, fill: { color: bg }, align: 'right' } },
            ];
          })
        : [
            [
              {
                text: 'Sin rubros de Costos Indirectos registrados en el período.',
                options: { colspan: model.mesesTabla.length + 2, italic: true, color: COLOR_AXIS, align: 'center' },
              },
            ],
          ];

    const rubTotalRow = [
      { text: 'Total Costos Indirectos', options: { bold: true, color: COLOR_WHITE, fill: { color: COLOR_NAVY }, align: 'left' } },
      ...model.mesesTabla.map((m) => ({
        text: fmtVE(model.laminaIndirectos.rubros.reduce((a, r) => a + (r.porMes[m] || 0), 0)),
        options: { bold: true, color: COLOR_WHITE, fill: { color: COLOR_NAVY }, align: 'right' },
      })),
      {
        text: fmtVE(model.laminaIndirectos.rubros.reduce((a, r) => a + r.totalUsd, 0)),
        options: { bold: true, color: COLOR_WHITE, fill: { color: COLOR_NAVY }, align: 'right' },
      },
    ];

    addTablaAjustada(slide, [rubHeader, ...rubRows, ...(rubFilas.length > 0 ? [rubTotalRow] : [])], {
      x: 0.3,
      y: 1.15,
      w: 12.733,
      fontFace: FONT_TABLE,
      fontSize: 8.5,
      border: { type: 'solid', pt: 0.5, color: COLOR_BORDER },
      rowH: 0.21,
    }, { maxY: 4.73 });

    // Tabla de prorrateo
    slide.addText('Prorrateo por Proyecto (base MOD)', {
      x: 0.3,
      y: 4.78,
      w: 6.2,
      h: 0.28,
      fontFace: FONT_BODY,
      fontSize: 13,
      bold: true,
      color: COLOR_BLACK,
    });

    const proHeader = [
      { text: 'Cta. Auxiliar', options: { bold: true, color: COLOR_WHITE, fill: { color: COLOR_NAVY }, align: 'left' } },
      { text: 'Base MOD', options: { bold: true, color: COLOR_WHITE, fill: { color: COLOR_NAVY }, align: 'right' } },
      { text: '%', options: { bold: true, color: COLOR_WHITE, fill: { color: COLOR_NAVY }, align: 'right' } },
      { text: 'Prorrateo', options: { bold: true, color: COLOR_WHITE, fill: { color: COLOR_NAVY }, align: 'right' } },
    ];

    const proTodas = model.laminaIndirectos.prorrateo;
    const proVis =
      proTodas.length <= 7
        ? proTodas
        : [
            ...proTodas.slice(0, 6),
            {
              cuentaAux: `Otros (${proTodas.length - 6})`,
              nombreCorto: 'proyectos',
              baseModUsd: proTodas.slice(6).reduce((a, p) => a + p.baseModUsd, 0),
              porcentaje: proTodas.slice(6).reduce((a, p) => a + p.porcentaje, 0),
              prorrateoUsd: proTodas.slice(6).reduce((a, p) => a + p.prorrateoUsd, 0),
            },
          ];
    const proRows: pptxgen.TableRow[] = proVis.map((p, idx) => {
      const bg = idx % 2 === 1 ? COLOR_CARD_BG : COLOR_WHITE;
      return [
        { text: `${p.cuentaAux} (${p.nombreCorto})`, options: { fill: { color: bg }, align: 'left' } },
        { text: fmtVE(p.baseModUsd), options: { fill: { color: bg }, align: 'right' } },
        { text: fmtPct(p.porcentaje, 1), options: { fill: { color: bg }, align: 'right' } },
        { text: fmtVE(p.prorrateoUsd), options: { bold: true, fill: { color: bg }, align: 'right' } },
      ];
    });

    proRows.push([
      { text: 'Total', options: { bold: true, color: COLOR_WHITE, fill: { color: COLOR_NAVY }, align: 'left' } },
      { text: fmtVE(model.laminaIndirectos.totalBaseModUsd), options: { bold: true, color: COLOR_WHITE, fill: { color: COLOR_NAVY }, align: 'right' } },
      { text: '100,0 %', options: { bold: true, color: COLOR_WHITE, fill: { color: COLOR_NAVY }, align: 'right' } },
      { text: fmtVE(model.laminaIndirectos.totalProrrateoUsd), options: { bold: true, color: COLOR_WHITE, fill: { color: COLOR_NAVY }, align: 'right' } },
    ]);

    addTablaAjustada(slide, [proHeader, ...proRows], {
      x: 0.3,
      y: 5.08,
      w: 6.2,
      fontFace: FONT_TABLE,
      fontSize: 9,
      border: { type: 'solid', pt: 0.5, color: COLOR_BORDER },
      rowH: 0.24,
    }, { maxY: 7.25 });

    // Excepción §10.2: Costos Indirectos, línea suavizada con marcadores
    addLineChart(slide, pptx, {
      x: 6.75,
      y: 4.78,
      w: 6.28,
      h: 2.38,
      title: 'Evolutivo Costos Indirectos',
      labels: model.laminaIndirectos.serieMensual.map((s) => s.mesCorto),
      values: model.laminaIndirectos.serieMensual.map((s) => Math.round(s.totalUsd)),
      smooth: true,
      showMarkers: true,
    });
  }

  // Post-procesar con JSZip para asegurar idioma español-VE en gráficos y textos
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
  const filename = `Informe_Costos_${mesSlug}_${model.anio}_Proyectos_Externos.pptx`;

  return {
    blob: finalBlob,
    filename,
    totalLaminas,
  };
}
