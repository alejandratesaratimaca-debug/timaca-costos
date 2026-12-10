export interface ConciliacionModMes2026 {
  mesNum: number;
  mesNombre: string;
  diasCal: number;
  personas: number;
  semRRHH: number;
  devengoReal: number;
  dif: number;
  pellas: number;
  bg: number;
  briquetas: number;
  pmh: number;
  varios: number;
  dinamicaOperativa: string;
  nota: string;
}

// Datos de conciliación histórica calculados a partir de los 93 libros oficiales de 2026
export const DATOS_CONCILIACION_2026: ConciliacionModMes2026[] = [
  { mesNum: 1, mesNombre: 'Enero', diasCal: 31, personas: 445, semRRHH: 312530.00, devengoReal: 275035.98, dif: -37494.02, pellas: 176428.36, bg: 0.0, briquetas: 0.0, pmh: 0.0, varios: 98607.62, dinamicaOperativa: 'Pico operativo por arranque de año y parada en Pellas', nota: 'Semana 05 (29 Ene - 04 Feb): 4 días cayeron en Febrero' },
  { mesNum: 2, mesNombre: 'Febrero', diasCal: 28, personas: 400, semRRHH: 245352.42, devengoReal: 247280.79, dif: 1928.37, pellas: 117902.50, bg: 0.0, briquetas: 0.0, pmh: 0.0, varios: 129378.29, dinamicaOperativa: 'Mes corto de 28 días con guardias continuas', nota: 'Cierre exacto de 28 días con incorporación de Sem 05' },
  { mesNum: 3, mesNombre: 'Marzo', diasCal: 31, personas: 456, semRRHH: 255366.46, devengoReal: 281783.93, dif: 26417.47, pellas: 120962.42, bg: 0.0, briquetas: 0.0, pmh: 0.0, varios: 160821.51, dinamicaOperativa: 'Mes de mayor desembolso del primer trimestre', nota: 'Semana 13 aportó 6 días completos de devengo a Marzo' },
  { mesNum: 4, mesNombre: 'Abril', diasCal: 30, personas: 362, semRRHH: 214560.20, devengoReal: 223708.40, dif: 9148.20, pellas: 97971.61, bg: 32669.75, briquetas: 27244.15, pmh: 38890.10, varios: 26932.79, dinamicaOperativa: 'Arranque simultáneo en PMH, Boca Grande y Briquetas', nota: 'Inicio de Boca Grande, Briquetas y PMH con 30 días exactos' },
  { mesNum: 5, mesNombre: 'Mayo', diasCal: 31, personas: 389, semRRHH: 261563.60, devengoReal: 240461.40, dif: -21102.20, pellas: 107094.26, bg: 40994.40, briquetas: 33411.00, pmh: 58961.74, varios: 0.0, dinamicaOperativa: 'Intensificación de frentes en PMH y Pellas', nota: 'Semana 22 dividida entre Mayo (4 días) y Junio (3 días)' },
  { mesNum: 6, mesNombre: 'Junio', diasCal: 30, personas: 346, semRRHH: 202303.19, devengoReal: 213881.36, dif: 11578.17, pellas: 115901.14, bg: 38118.90, briquetas: 24200.50, pmh: 35660.82, varios: 0.0, dinamicaOperativa: 'Mes de menor devengo del año', nota: 'Semana 26 dividida entre Junio (6 días) y Julio (1 día)' },
  { mesNum: 7, mesNombre: 'Julio', diasCal: 31, personas: 385, semRRHH: 267473.88, devengoReal: 237850.61, dif: -29623.27, pellas: 140764.76, bg: 45290.30, briquetas: 22850.00, pmh: 28945.55, varios: 0.0, dinamicaOperativa: 'Reactivación de frentes en Boca Grande y Pellas', nota: 'Corte operativo tenía 5 semanas (35 días) vs 31 días reales' },
  { mesNum: 8, mesNombre: 'Agosto', diasCal: 31, personas: 398, semRRHH: 223130.13, devengoReal: 246110.70, dif: 22980.57, pellas: 147941.02, bg: 37940.20, briquetas: 26410.10, pmh: 33819.38, varios: 0.0, dinamicaOperativa: 'Base auditada oficial de RRHH (4 Master Unificado)', nota: 'Cierre completo de 31 días con guardias de fin de mes' },
  { mesNum: 9, mesNombre: 'Septiembre', diasCal: 30, personas: 394, semRRHH: 217004.59, devengoReal: 212832.38, dif: -4172.21, pellas: 137877.61, bg: 28551.40, briquetas: 27395.00, pmh: 38297.31, varios: 0.0, dinamicaOperativa: 'Cierre oficial auditado de nómina (Semanas 35 a 39)', nota: 'Semana 35 sumó 2 días al devengo mensual e integró Sem 39' },
  { mesNum: 10, mesNombre: 'Octubre', diasCal: 31, personas: 399, semRRHH: 237411.88, devengoReal: 262848.86, dif: 25436.98, pellas: 131190.16, bg: 13685.00, briquetas: 27170.00, pmh: 65366.72, varios: 0.0, dinamicaOperativa: '4 semanas cerradas de Octubre (Sem 40 a 43 = 28 días) + 3 días devengados de fin de mes', nota: 'Semanas 40 a 43 ($237.4K). Los 3 días restantes devengan +$25.4K para 31 días exactos.' },
];
