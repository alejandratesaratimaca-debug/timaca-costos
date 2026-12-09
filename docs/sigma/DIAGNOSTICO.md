# DIAGNÓSTICO · Mapa de la arquitectura actual de SIGMA

> Hecho en la Etapa 0 sobre el commit `04e718b` de `main` (9 de diciembre de 2026). Úsalo como mapa en lugar de recorrer el repositorio. Si un archivo cambia de responsabilidad, actualiza la fila correspondiente.

## 1. Resumen en 10 puntos

1. **Stack:** Vite 8 + React 19 + TypeScript + Tailwind 4, con API serverless en Vercel (`api/[...route].js`). Supabase se usa solo para tablas auxiliares (§3.6).
2. **Los datos de costos no están en Supabase.** Viven en el repositorio: tablas "oficiales" escritas en código (`src/data/*.ts`), JSON estáticos en `public/data/sip/` y Excel leídos desde carpetas de Google Drive (§3).
3. **No hay router.** La navegación depende de `moduloActivo`, `entornoActivo` y `activeTab` en `src/App.tsx` (guardados en `localStorage`), y los ids del menú están en `src/components/Sidebar.tsx`.
4. **Tres fuentes distintas para los mismos totales:**
   - El Tablero Ejecutivo lee `TABLA_PPT_DISTRIBUCION_2026`.
   - La Matriz lee `MATRIZ_REAL_PROYECTOS_MENSUAL_2026`.
   - La ficha de cada proyecto (`ProyectosView` → `sipDataService`) suma solo vales SIP, así que casi no muestra MOD ni Indirectos.

   El Tablero y la Matriz coinciden de enero a junio y difieren de julio a septiembre (ver `LINEA_BASE.md` §4 y §8). Es el problema central que debe resolver la Etapa 2.
5. **Meses fijos en el código:** las tablas oficiales cubren solo de enero a octubre de 2026. Noviembre y diciembre no aparecen en el Tablero ni en la Matriz sin editar el código, aunque sus JSON ya existen.
6. **No existe un filtro global:** cada pantalla tiene su propio selector de mes (unos 12 componentes).
7. **Módulos de Internos duplicados:** `src/components/daniela/*` y `src/components/sip/*` son copias (9 archivos idénticos y 4 que ya divergieron) y **las dos están en uso**.
8. **Cuatro generadores de PPT distintos** (§7). El de Externos que usa la app es `src/utils/exportInformeToPPTX.ts` (pptxgenjs).
9. **No existe fecha de cierre por mes** (P3).
10. **Hay datos sensibles y credenciales expuestos en el repositorio público.** El detalle se comunicó por privado y no se documenta aquí (§12).

## 2. Pantallas: menú → componente → fuente de datos

Navegación: `src/App.tsx` (líneas ~540–900) decide qué componente mostrar según `activeTab`. Los ids salen de `src/components/Sidebar.tsx`.

| Id en el menú (Sidebar) | Etiqueta actual | Componente | Fuente de datos principal |
|---|---|---|---|
| `unificada-sip`, `unificada-consumos`, `unificada-compras`, `unificada-servicios`, `unificada-correcciones` | Sábana Master · Monitor SIP · Solicitud contra Compras · Servicios Ejecutados · Correcciones | `MasterUnificadoSipView` → `sip/MasterSipCore.tsx` | `/api/unificada`, `/api/consumos`, `/api/compras`, `reclasificaciones.json`, túnel SIP |
| `cuentas-auxiliares`, `internos-mdo-tabla` | Cuentas Auxiliares · MDO & Horas Máquina (Al Cierre) | `daniela/InternosDanielaSuiteView` | `/api/cuentas-auxiliares-definiciones`, servicios de Daniela vía túnel |
| `catalogo-precios` | Catálogo de Precios SIP | `CatalogoPreciosView` | `/api/compras`, `/api/consumos`, `/api/precios-manuales` (Supabase `costos_precios_manuales`) |
| `dashboard` (subpestañas resumen / meses / semanas) | Tablero Ejecutivo | `DashboardView`, `MesMesView`, `SemanaSemanaView` | `TABLA_PPT_DISTRIBUCION_2026` y `TOTALES_MESES_PPT` (`data/mockCostosTimaca.ts`) + `CostosContext` |
| `informe` | Presentación Gerencial (PPT) | `InformeMensualView` → `utils/exportInformeToPPTX.ts` | `data/informeMesResolver.ts` + tablas `mock*` + `presupuestosOficiales.ts` + `realConsolidado2025Externos.ts` |
| `proyectos` (subpestañas cuentas / matriz / categorías / desglose) | Matriz Proyectos & Categorías | `ProyectosView` (+ `proyectos/*`), `MatrizProyectosCategoriasView`, `CategoriaDetalleView`, `DesglosePartidaView` | `services/sipDataService.ts` (`/api/proyectos`, `/api/matriz`, `unificada_{mes}.json`), `MATRIZ_REAL_PROYECTOS_MENSUAL_2026`, `presupuestosOficiales.ts` |
| `mano-obra` | Mano de Obra (MOD) | `ManoObraDiariaView` | `/api/drive-costos?categoria=mod` (Drive) + `data/mockManoObraDiaria.ts` |
| `horas-maquina` | Horas Máquina | `CategoriaDetalleView` (pestaña HM) | `/api/drive-costos?categoria=horas-maquina` + `mockHorasMaquinaPellas.ts` |
| `costos-indirectos` | Costos Indirectos | `CategoriaDetalleView` (pestaña Indirectos) | `/api/drive-costos?categoria=indirectos` + `mockCostosIndirectosOficial.ts` |
| `internos-dashboard` | Resumen Ejecutivo (Internos) | `daniela/ResumenEjecutivo` (vía `InternosDanielaSuiteView`) | `resumen_mensual.json` (ruta `/api/resumen-ejecutivo`) |
| `internos-ppt` | Informes PPT (Internos) | `daniela/PresentacionModule` | `resumen_mensual.json` |
| `internos-capex`, `internos-activos`, `internos-gruas`, `internos-infra`, `internos-mod`, `internos-admon` | CAPEX · Mantto Activos · Control Grúas · Mantto Infraestructura · Horas Hombre · Gastos Admon | `daniela/*Module.tsx` | `resumen_mensual.json` por ruta (`capex`, `mantto-activos`, `mantto-gruas`, `mantto-infra`, `horas-hombre`, `admon`) |
| `usuarios` | Usuarios | `UsuariosView` | Supabase `sigma_perfiles` |

Pantallas que existen pero no figuran en el menú anterior: `DashboardInternosView`, `CapexOpexResumenEjecutivo`, `InformeInternosPPTView` (usan `data/proyectosInternosData.ts`, con valores fijos), `ProyectosExternosResumenEjecutivo`, `HojaAuditoriaMotivosView`, `ValidacionGerenteView`, `BandejaAlertasSipView` y `SigmaSipView`. Antes de reubicarlas, hay que confirmar si siguen en uso.

Fuera del alcance de costos (no tocar en esta reestructuración): `herramientas/`, `certificados/`, `seguridad/`, `rrhh/`, `dotacion/`, `sip-pmh/`.

## 3. Fuentes de datos

### 3.1 Tablas oficiales escritas en código (`src/data/`)
| Archivo | Contenido | Lo usan |
|---|---|---|
| `mockCostosTimaca.ts` | `TABLA_PPT_DISTRIBUCION_2026` (5 categorías × ene–oct), `TOTALES_MESES_PPT`, cuentas exactas por mes (ago, sep, oct), nómina oficial por mes, `generateInitialMockCostos()` | Tablero, KPIHeader, MesMes, detalle, PPT |
| `realProyectosMensual2026.ts` | `MATRIZ_REAL_PROYECTOS_MENSUAL_2026`: 52 cuentas TTE-C × ene–oct × 5 categorías. El comentario de la cabecera trae un total desactualizado | Matriz, KPIHeader, MesMes, CostosContext, PPT |
| `presupuestosOficiales.ts` | Presupuestos por cuenta (77 cuentas TTE-C) y por rubro | Matriz, PPT |
| `realConsolidado2025Externos.ts` | Resumen 2025 de Externos por categoría | PPT (columnas 2025) |
| `informeMesResolver.ts` | Modelos del informe por mes y por proyecto (Pellas, PMH, Dravo, HM, servicios), con meses hasta octubre | `InformeMensualView`, `exportInformeToPPTX` |
| `mockDesgloseCategorias.ts`, `mockDesglosePartidasDetalle.ts`, `mockHorasMaquinaPellas.ts`, `mockServiciosDirectosPellas.ts`, `mockCostosIndirectosOficial.ts`, `mockManoObraDiaria.ts`, `mockProyectosCategoriasPPT.ts`, `pellasMaterialesDetalleEstrella.ts` | Detalle por categoría y por proyecto, cargado a mano | `CategoriaDetalleView`, `DesglosePartidaView`, PPT |
| `realSalidas*.ts`, `realManoObra*2026.ts`, `realUnificadaAugust2026.ts`, `alertas*.ts` | Registros completos (cientos de miles de líneas) | Detalle, alertas |
| `proyectosInternosData.ts`, `desgloseDetalleInternos.ts`, `horasHombreSeptiembreData.ts` | Internos, con valores fijos | `DashboardInternosView`, `CapexOpexResumenEjecutivo`, `InformeInternosPPTView` |

### 3.2 JSON estáticos (`public/data/sip/`, se sirven públicamente desde la web)
- `unificada_{mes}.json` (2026) y `unificada_2025_{mes}.json`: la sábana unificada por mes. **El histórico 2025 ya está cargado.**
- `resumen_mensual.json` y `resumen_mensual_2025.json`: los KPIs de Internos por mes y por módulo.
- `matriz.json`, `proyectos.json`, `cuentas_auxiliares.json`, `filtros_2026.json` (meses hasta octubre).
- `compras.json`, `consumos.json`, `precios_acordados_compras.json`, `compras_materiales_octubre.json`.
- `reclasificaciones.json`, `correcciones_historicas.json`, `ajustes_historicos_2026.json`, `informe_correcciones.json`.
- `sigma_{mes}_clean.json` (octubre a diciembre), `servicios_ejecutados.json`, `status.json`, `archivos_cargas.json`.
- `public/data/daniela/` (88 archivos) y `public/data/rrhh/`.

### 3.3 API serverless (`api/[...route].js`)
`status` · `proyectos` · `matriz` · `filtros` · `cuentas-auxiliares-definiciones` · rutas de resumen de Internos (`resumen-ejecutivo`, `capex`, `mantto-activos`, `mantto-gruas`, `mantto-infra`, `admon`, `horas-hombre`) · `horas-hombre/cuentas-catalogo` · `reclasificaciones` · `correcciones/buscar` · `reclasificar` y `reclasificar/revertir` · `sip/tunnel-status` · `sip/sync` · `consumos` · `compras` · `unificada` · `precios-manuales` · `drive-costos` · prefijos de Daniela reenviados al túnel (`DANIELA_TUNNEL_URL`).

### 3.4 Google Drive (`api/_driveCostosHelper.js`)
- Lee carpetas de Drive **públicas por enlace** (`indirectos`, `horasMaquina`, `mod`) y procesa los Excel con `xlsx`.
- Asigna la cuenta según el nombre de la carpeta (pellas → TTE-C-0706, briquetas → TTE-C-0668, pmh → TTE-C-0671, boca grande → TTE-C-0680).
- Guarda caché de 6 h en Supabase (`costos_sip_live_batches`).
- Alimenta MOD, HM e Indirectos.

### 3.5 SIP en vivo
`api/_sipLiveHelper.js`, `api/sip-proxy.js`, `sipClient.cjs` y el túnel cloudflared (`scripts/tunel-sip/`, con un `.bat` por persona). Usa las tablas `costos_sip_tunnel` y `costos_sip_live_batches`.

### 3.6 Supabase (solo estas tablas)
- Costos: `costos_correcciones`, `costos_capex_flota`, `costos_mdo_asignaciones` y `costos_precios_manuales`, accedidas desde `src/services/costosCloudSync.ts`. Además, `costos_sip_tunnel` y `costos_sip_live_batches`.
- Acceso: `sigma_perfiles` y la RPC `sigma_marcar_acceso` (`src/lib/auth.ts`).
- Otros módulos: `herramientas_*` y `hse_*`.
- Migraciones: `supabase/migrations/` (incluye 3 de 2026). Hay un esquema completo en `supabase_schema_timaca.sql`.

**Consecuencia:** la línea base se calcula con los archivos del repositorio, sin acceso a Supabase. La regla "no tocar tablas de Supabase" protege poco: el riesgo real es editar los archivos de `src/data/` y `public/data/`.

## 4. Dónde se calcula cada categoría

| Categoría | Tablero | Matriz / Proyectos | Detalle por categoría | Informe PPT |
|---|---|---|---|---|
| Materiales Directos | `TABLA_PPT_DISTRIBUCION_2026` | `byCategoriaMes['Materiales Directos']` | `CategoriaDetalleView` + `mockDesgloseCategorias` + salidas de `CostosContext` | `informeMesResolver` |
| Servicios Directos | ídem | `byCategoriaMes['Servicios']` | ídem + `mockServiciosDirectosPellas` | ídem |
| Mano de Obra Directa | ídem (criterio devengo) | `byCategoriaMes['Mano de Obra Directa']` | `ManoObraDiariaView`: Drive + devengo 30/31 en el propio componente | ídem |
| Horas Máquina | ídem | `byCategoriaMes['Horas Maquina']` | `CategoriaDetalleView` + Drive + `mockHorasMaquinaPellas` | ídem |
| Costos Indirectos | ídem | `byCategoriaMes['Costos Indirectos']` | `CategoriaDetalleView` + Drive + `mockCostosIndirectosOficial` (prorrateo) | ídem |
| Total | suma de las 5 | `meses[]` de cada cuenta | — | — |

- Los nombres no coinciden entre fuentes: "Servicios" y "Horas Maquina" (sin tilde) en la Matriz, frente a "Servicios Directos" y "Horas Máquina" en el Tablero. Hay que normalizarlos en la Etapa 2.
- En la Matriz hay 4 combinaciones cuenta-mes donde `meses[k]` no es igual a la suma de sus categorías.
- `src/context/CostosContext.tsx` carga `unificada_{mes}.json` y `reclasificaciones.json`, aplica `isNormalizacion` y expone las salidas a varias pantallas.

## 5. Filtros
- No hay estado global de filtros. Cada vista guarda su propio mes: `CostosContext`, `ProyectosExternosResumenEjecutivo`, `MatrizProyectosCategoriasView`, `ManoObraDiariaView`, `InformeMensualView`, `InformeInternosPPTView`, `HojaAuditoriaMotivosView`, `ValidacionGerenteView`, `SigmaSipView`, `ProyectosView`, `sip/MasterSipCore` y `daniela/InternosDanielaSuiteView`.
- Las listas de meses están fijas hasta octubre (`filtros_2026.json` y `MESES_CORTOS` en `informeMesResolver.ts`).
- El año 2026 está escrito en el código casi en todas partes. 2025 vive en archivos aparte (`*_2025*`).
- Los selectores "Solo Proyectos Externos / Total General TIMACA" y "Ver por Categorías / Ver por Cuentas Auxiliares" están dentro de `CategoriaDetalleView`.

## 6. Información duplicada
- **KPIs de Externos** en cuatro lugares: `DashboardView`, `KPIHeader`, `ProyectosExternosResumenEjecutivo` y `MesMesView`.
- **Totales por categoría** en tres fuentes que no cuadran (punto 4 del resumen).
- **Módulos de Internos** en `components/daniela/` y en `components/sip/`. Los idénticos son Admon, Capex, CuentasAuxiliares, ManttoActivos, ManttoGruas, ManttoInfra, MultiSelectDropdown, PresentacionModule y TopVocesParetoTable; los que ya divergieron son EcoImportPanel, HorasHombreModule, MdoTablaModule y ResumenEjecutivo. A esto se suman `App_Daniela.tsx` y `server_Daniela.cjs` en la raíz.
- **Resumen de Internos** con dos fuentes: `proyectosInternosData.ts` (valores fijos) y `resumen_mensual.json`.

## 7. Exportaciones e informes
- **Excel:** `src/utils/excelHandler.ts` (`xlsx`), usado por `Header`, `CategoriaDetalleView`, `InformeMensualView` e `ImportModal`.
- **PPT de Externos (el que usa la app):** `InformeMensualView` → `src/utils/exportInformeToPPTX.ts` (pptxgenjs, unas 3.800 líneas). Los datos salen de `informeMesResolver.ts` y las imágenes de `public/ppt-assets/`. **Es el punto de partida recomendado para la Etapa 8.**
- **PPT de Internos:** `daniela/PresentacionModule.tsx` (en uso, y copiado en `sip/`) e `InformeInternosPPTView.tsx`, que usa valores fijos.
- **Generadores fuera de la app:** `scripts/generate_official_pptx.ts`, `scripts/pptx_slides/*.py` (python-pptx, una parte por lámina), `scripts/sync_export_pptx.cjs` y `update_pptx*.ps1` en la raíz.

## 8. Lógica de negocio frente a componentes solo visuales
- **Con lógica de negocio mezclada con la interfaz (vistas grandes):** `MasterSipCore.tsx` (6.800 líneas), `InformeMensualView.tsx` (4.900), `DashboardInternosView.tsx` (3.300), `CategoriaDetalleView.tsx` (2.600), `PresentacionModule.tsx` (2.100), `CatalogoPreciosView.tsx` (1.800), `MdoTablaModule.tsx` (1.800).
- **Solo lógica:** `context/CostosContext.tsx`, `data/informeMesResolver.ts`, `services/*` (`sipDataService`, `costosCloudSync`, `danielaApi`, `danielaSipClassifier`, `apiClient`), `utils/*` (`dateHelpers`, `normalizacionFilter`, `numericHelpers`, `excelHandler`, `exportInformeToPPTX`), `lib/*` y `api/*`.
- **Mayormente visuales:** `Header`, `Sidebar`, `GraficaMensualEvolucion`, `TimacaLogo`, `LoginPortadaView`, `VersionUpdateNotifier` y `proyectos/*` (reciben los datos de `sipDataService`). `KPIHeader` también calcula.

## 9. Scripts y archivos sueltos en la raíz
- **Usado por el build:** solo `scripts/generate-version.cjs`.
- **Operativos de ejecución manual** (clasificados por su nombre; Alejandra debe confirmarlo): `scripts/sync_octubre_live.cjs`, `scripts/sync_noviembre_live.cjs`, `scripts/build_sip_view.cjs`, `scripts/sync_daniela_to_vercel.py`, `scripts/tunel-sip/*`, `sipClient.cjs`, `server_Daniela.cjs`, `db.cjs`, `sync_mod_and_prorrateo.cjs`, `sync_correcciones_lote.cjs`, `update_consolidado_excel.cjs` y `refresh_*.ps1`.
- **De un solo uso** (diagnósticos o parches ya aplicados): `check_*`, `audit_*`, `inspect_*`, `patch_*`, `scratch_*`, `test_*`, `verify_*`, `find_*`, `compare_*` y `apply_*` en la raíz, además de la mayoría de `scripts/inspect_*`, `scripts/check_*` y `scripts/test_*`.
- **Archivos sueltos:** exportaciones de Power Query (`*-Section1.m`, `*-mashup.zip`, `*-connections.xml`), Excel, Word, HTML y un respaldo JSON.
- Propuesta: moverlos a `archivo/` en una etapa aparte, nunca mezclado con cambios funcionales.

## 10. Fecha de cierre (P3)
No existe en el código ni en Supabase. Solo hay textos sueltos como "Corte al 31 de Octubre de 2026" en `matriz.json`. Propuesta para la Etapa 1: una tabla nueva `costos_cierres_mes` (año, mes, fecha de cierre, quién cerró), creada con una migración aditiva y aprobación.

## 11. Contradicciones con `CONTEXTO.md` y con los documentos previos
- `CONTEXTO.md` asume que los datos de costos están en Supabase, pero están en archivos del repositorio (§3). Las reglas de §1 deben leerse así: **no editar los archivos de datos sin aprobación**, igual que si fueran tablas.
- `PROMPT_CONTINUACION_ANTIGRAVITY_TIMACA.md` y `RESUMEN_SISTEMA_WEB_TIMACA_DANIELA.md` traen "cifras oficiales" de agosto que ya no coinciden con ninguna de las dos fuentes actuales. Sus **reglas** (5 categorías, 15 rubros de indirectos prorrateados) siguen vigentes, pero sus **cifras están desactualizadas** y no deben usarse para validar.
- La MOD que se muestra hoy está en criterio devengo. D3 la cambia a "pagado"; eso afecta al Tablero, a la Matriz, al prorrateo y al PPT.
- §12.6 de `CONTEXTO.md` pide reproducir las cifras del informe de junio, pero el sistema ya tiene cifras de junio distintas (ver `LINEA_BASE.md` §5). Queda como pendiente P6 en `DECISIONES.md`.

## 12. Riesgos
1. **Tres fuentes de verdad** para los mismos totales (Tablero, Matriz y ficha de proyecto), que hoy no cuadran. Además, el botón "Solo Proyectos Externos" de Horas Máquina muestra el total de Materiales (`LINEA_BASE.md` §8).
2. **Totales mensuales fijos en el código:** cada mes nuevo exige editar `src/data/`. Es la causa de que noviembre y diciembre no aparezcan.
3. **Módulos duplicados** (`daniela/` y `sip/`): un cambio hecho en una copia no llega a la otra.
4. **Componentes gigantes** que mezclan cálculo e interfaz: son difíciles de cambiar sin romper algo.
5. **Formato de números inconsistente:** `toLocaleString('en-US')` aparece 77 veces, `toLocaleString()` 62, `'es-ES'` 31 y `'es-VE'` solo 3.
6. **Seguridad y privacidad:**
   - El repositorio es público.
   - `public/data/` se sirve sin autenticación.
   - Las carpetas de Drive son públicas por enlace.
   - Hay registros con datos de personas en `src/data/`.
   - Hay credenciales en documentos y en código. El detalle se entregó por privado al equipo.
7. **Peso del bundle:** hay archivos de datos de más de 300.000 líneas importados por componentes.
