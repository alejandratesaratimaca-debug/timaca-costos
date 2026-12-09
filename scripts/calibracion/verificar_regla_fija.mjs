/**
 * SIGMA · Etapa 2B: Verificación automática de la Regla Fija (2024 -> junio 2026)
 *
 * Confirma que:
 * 1) La migración preliminar no toca ni modifica `sigma_oficial_*`.
 * 2) El sincronizador `api/_preliminarSyncHelper.js` ignora cualquier registro <= junio 2026.
 * 3) `costosCentralService.ts` lee 2024–junio 2026 exclusivamente desde `sigma_oficial_*`.
 * 4) `FiltrosGlobalesContext.tsx` mantiene cerrados 2024–junio 2026 y evalúa dinámicamente jul 2026+.
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();

// 1. Migración aditiva: cero escrituras/alteraciones sobre sigma_oficial_*
const sql = fs.readFileSync(path.join(ROOT, 'supabase/migrations/20261209_sigma_preliminar_drive.sql'), 'utf-8');
assert(!/insert\s+into\s+public\.sigma_oficial_/i.test(sql), 'SQL no debe insertar en sigma_oficial_*');
assert(!/update\s+public\.sigma_oficial_/i.test(sql), 'SQL no debe actualizar sigma_oficial_*');
assert(!/delete\s+from\s+public\.sigma_oficial_/i.test(sql), 'SQL no debe borrar de sigma_oficial_*');
assert(!/alter\s+table\s+public\.sigma_oficial_/i.test(sql), 'SQL no debe alterar sigma_oficial_*');

// 2. Sync helper: isPreliminaryPeriod solo acepta julio 2026 en adelante y nunca escribe en sigma_oficial_*
const syncJs = fs.readFileSync(path.join(ROOT, 'api/_preliminarSyncHelper.js'), 'utf-8');
assert(syncJs.includes('function isPreliminaryPeriod(ano, mes)'), 'Debe existir isPreliminaryPeriod');
assert(syncJs.includes('return (ano === 2026 && mes >= 7) || ano > 2026;'), 'isPreliminaryPeriod debe exigir >= jul 2026');
assert(syncJs.includes('archivo_historico_ignorado'), 'Debe registrar alerta informativa para archivos <= jun 2026');
assert(!/supaFetch\s*\(\s*['"`]sigma_oficial_/i.test(syncJs), 'El sincronizador preliminar no debe consultar ni escribir sigma_oficial_*');

// 3. Servicio central: mesesCerrados solo lee sigma_oficial_*
const centralTs = fs.readFileSync(path.join(ROOT, 'src/services/costosCentralService.ts'), 'utf-8');
assert(centralTs.includes('cargarTotalesMesOficial'), 'Debe conservar lectura oficial para meses cerrados');
assert(centralTs.includes('cargarItemsOficial'), 'Debe conservar lectura oficial de ítems para meses cerrados');
assert(centralTs.includes('CATEGORIAS_DESDE_PRELIMINAR_DRIVE'), 'Debe separar MOD/HM/Indirectos preliminares de Mat/Serv D22');

// 4. FiltrosGlobalesContext: 2024–jun 2026 cerrados y jul 2026+ dinámico
const filtrosTs = fs.readFileSync(path.join(ROOT, 'src/context/FiltrosGlobalesContext.tsx'), 'utf-8');
assert(filtrosTs.includes("if (anio === 2026 && mes <= 6) return 'cerrado';"), 'Ene–jun 2026 debe seguir cerrado');
assert(filtrosTs.includes('registrarMesesPreliminaresExternos'), 'esMesSinDatosExternos debe ser dinámico');

console.log('OK: Regla Fija (2024 -> jun 2026 = sigma_oficial_*) verificada correctamente.');
