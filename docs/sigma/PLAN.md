# PLAN · Reestructuración SIGMA

Rama de integración: `reestructuracion-sigma` · Nada se fusiona en `main` sin aprobación de las tres.

Estados posibles: Pendiente · En curso – {nombre} · En revisión · Cerrada.

| Etapa | Tema | Depende de | Responsable | Estado | Rama | Archivos en uso |
|---|---|---|---|---|---|---|
| 0 | Preparación, coordinación y diagnóstico | — | Jessica (con Claude) | Cerrada | reestructuracion-sigma | docs/sigma/* |
| 1 | Estructura, navegación, filtros y formato | 0 | Daniela | Cerrada | reestructuracion-sigma | src/App.tsx, src/components/Sidebar.tsx, src/components/Header.tsx, src/context/FiltrosGlobalesContext.tsx, src/components/FiltrosGlobalesBar.tsx, src/utils/formato.ts, src/utils/numericHelpers.ts, supabase/migrations/20261209_sigma_cierres_y_nombres_cortos.sql y formato en vistas de costos (incl. pares daniela/ y sip/, sin MasterSipCore.tsx) |
| 1B | Carga del Master oficial (2024 → jun 2026) como dataset sin datos personales | 0 | Jessica | Cerrada | reestructuracion-sigma | scripts/oficial/* · supabase/migrations/20261209_sigma_oficial_master.sql · docs/sigma/PLAN.md · docs/sigma/BITACORA.md |
| 2 | Servicio central de costos y Explorador de Detalle | 1, 1B | Alejandra | Cerrada | reestructuracion-sigma | supabase/migrations/20261209_sigma_perfiles_columnas.sql · src/lib/auth.ts (solo línea 86) · src/services/costosCentralService.ts · src/context/ExploradorDetalleContext.tsx · src/components/ExploradorDetalle.tsx · src/components/MaterialesDirectosPiloto.tsx · src/components/CategoriaDetalleView.tsx · src/App.tsx · docs/sigma/PLAN.md · docs/sigma/BITACORA.md |
| 2B | Fuentes de Drive: información completa de julio a noviembre de 2026 en el servicio central (reemplaza D22) y sincronización automática desde Drive | 2 | Jessica | Cerrada | reestructuracion-sigma | supabase/migrations/20261209_sigma_preliminar_drive.sql · api/_driveCostosHelper.js · api/_preliminarSyncHelper.js · api/[...route].js · scripts/apps-script/sync_drive_sigma.gs · scripts/calibracion/* · src/services/costosCentralService.ts · src/context/FiltrosGlobalesContext.tsx · src/components/ImportacionesSincronizacionView.tsx · src/App.tsx · docs/sigma/DECISIONES.md · docs/sigma/PLAN.md · docs/sigma/BITACORA.md |
| 3 | Resumen TIMACA y Tablero Ejecutivo | 2 | Alejandra | Cerrada | reestructuracion-sigma | src/components/ResumenTimacaView.tsx · src/components/TableroEjecutivoExternosView.tsx · src/components/PanelAlertasSigma.tsx · src/App.tsx (solo bloque resumen-timaca/dashboard, sin tocar pestaña importar) · docs/sigma/PLAN.md · docs/sigma/BITACORA.md |
| 4 | Proyectos TIMACA (módulo y ficha) | 2 | Daniela | Cerrada | reestructuracion-sigma | src/components/MatrizProyectosCategoriasView.tsx, src/components/ProyectosView.tsx, src/components/proyectos/ProyectosKpiGrid.tsx, src/components/proyectos/ProyectosHeader.tsx, src/components/proyectos/ProyectosEvolutivoChart.tsx, src/components/proyectos/ProyectosCategoriasBreakdown.tsx, src/components/proyectos/proyectosTypes.ts, docs/sigma/PLAN.md, docs/sigma/BITACORA.md |
| 5A | Mano de Obra (MOD) | 2 | | Pendiente | | |
| 5B | Horas Máquina | 2 | Alejandra | En revisión | etapa-5b-horas-maquina | src/services/horasMaquinaService.ts · src/components/HorasMaquinaView.tsx · src/components/CategoriaDetalleView.tsx (pestaña HM + corrección §13 + prop legacy) · src/App.tsx (solo bloque horas-maquina-anterior) · src/components/Sidebar.tsx (solo ítem final en SIP · Uso interno) · docs/sigma/PLAN.md · docs/sigma/BITACORA.md |
| 5C | Costos Indirectos | 5A | | Pendiente | | |
| 6 | Proyectos Internos | 2 | Daniela | Cerrada | reestructuracion-sigma | src/components/internos/*, src/services/internosModFlotaService.ts, src/App.tsx (solo bloque Proyectos Internos y acceso en SIP · Uso interno a la suite anterior), src/components/Sidebar.tsx (solo acceso en SIP · Uso interno), docs/sigma/DECISIONES.md, docs/sigma/PLAN.md, docs/sigma/BITACORA.md |
| 7 | SIP · Uso interno: Precios SIP y Correcciones | 2 | Jessica | Cerrada | reestructuracion-sigma | supabase/migrations/20261209_sigma_precios_sip_bitacora.sql · src/services/preciosSipService.ts · src/components/CatalogoPreciosView.tsx · src/components/MasterUnificadoSipView.tsx · docs/sigma/PLAN.md · docs/sigma/BITACORA.md |
| 8 | Informe PPT Proyectos Externos | 3, 4, 5A, 5B, 5C | | Pendiente | | |
| 9 | Informe PPT Proyectos Internos y generación conjunta | 6, 8 | | Pendiente | | |
| 10 | Roles, validación final y documentación | todas | | Pendiente | | |

## Solicitudes
Cambios que una etapa necesita en componentes comunes o en archivos que otra etapa tiene en uso.

| Fecha | Quién | Etapa | Solicitud | Estado |
|---|---|---|---|---|
| 2026-12-09 | Daniela | 4 → 3 | **Coordinación apertura de Proyectos TIMACA desde Resumen TIMACA / Tablero Ejecutivo:** Para abrir el módulo manteniendo los filtros globales (`FiltrosGlobalesContext`, compartidos automáticamente), usar `setActiveTab('proyectos-timaca')` con `setProyectosSubTab('matriz')` para la vista general o `setProyectosSubTab('cuentas')` + `setSelectedProyectoParaDetalle(cuentaAux)` para abrir la ficha de un proyecto (también `?tab=proyectos-timaca`). En `App.tsx`, `onOpenProyectosMatriz` y `onSelectProyecto` apuntarán a `proyectos-timaca` sin tocar tus pantallas. | Abierta (informativa para Etapa 3; Etapa 4 ya fusionada) |
| 2026-12-09 | Daniela | 6 → 2 / 2B | **Datos faltantes en `costosCentralService.ts` para `INFORME_INTERNOS_SPEC.md`:** (1) `sigma_oficial_mod_hm` ya tiene `cant_trabajadores`, `horas` y `total_usd` por `tipo_equipo × semana` (2024–jun 2026), pero `costosCentralService.ts` aún no lo consulta (en Etapa 6 se lee con un archivo nuevo de solo lectura `internosModFlotaService.ts` sin tocar `costosCentralService.ts`; para jul+ depende de Etapa 2B). (2) `getCostos()`/`getDetalleExplorador()` aún no agrupan por `tipoEquipo` (`Grúas`, `Equipos especiales`, `Camiones`, `Vehículos livianos`, `Autobuses`, `Otros equipos`) requerido en Láminas 6 y 7. (3) Definición CAPEX/OPEX/Admon resuelta por **D24** en `DECISIONES.md`. | Parcial (D24 resuelta; 2B pendiente) |
