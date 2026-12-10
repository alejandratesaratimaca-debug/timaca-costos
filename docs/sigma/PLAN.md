# PLAN · Reestructuración SIGMA

Rama de integración: `reestructuracion-sigma` · Nada se fusiona en `main` sin aprobación de las tres.

Estados posibles: Pendiente · En curso – {nombre} · En revisión · Cerrada.

| Etapa | Tema | Depende de | Responsable | Estado | Rama | Archivos en uso |
|---|---|---|---|---|---|---|
| 0 | Preparación, coordinación y diagnóstico | — | Jessica (con Claude) | Cerrada | reestructuracion-sigma | docs/sigma/* |
| 1 | Estructura, navegación, filtros y formato | 0 | Daniela | Cerrada | reestructuracion-sigma | src/App.tsx, src/components/Sidebar.tsx, src/components/Header.tsx, src/context/FiltrosGlobalesContext.tsx, src/components/FiltrosGlobalesBar.tsx, src/utils/formato.ts, src/utils/numericHelpers.ts, supabase/migrations/20261209_sigma_cierres_y_nombres_cortos.sql y formato en vistas de costos (incl. pares daniela/ y sip/, sin MasterSipCore.tsx) |
| 1B | Carga del Master oficial (2024 → jun 2026) como dataset sin datos personales | 0 | Jessica | Cerrada | reestructuracion-sigma | scripts/oficial/* · supabase/migrations/20261209_sigma_oficial_master.sql · docs/sigma/PLAN.md · docs/sigma/BITACORA.md |
| 2 | Servicio central de costos y Explorador de Detalle | 1, 1B | Alejandra | Cerrada | reestructuracion-sigma | supabase/migrations/20261209_sigma_perfiles_columnas.sql · src/lib/auth.ts (solo línea 86) · src/services/costosCentralService.ts · src/context/ExploradorDetalleContext.tsx · src/components/ExploradorDetalle.tsx · src/components/MaterialesDirectosPiloto.tsx · src/components/CategoriaDetalleView.tsx · src/App.tsx · docs/sigma/PLAN.md · docs/sigma/BITACORA.md |
| 2B | Fuentes de Drive: información completa de julio a noviembre de 2026 en el servicio central (reemplaza D22) y sincronización automática desde Drive | 2 | Jessica | Pendiente | | |
| 3 | Resumen TIMACA y Tablero Ejecutivo | 2 | | Pendiente | | |
| 4 | Proyectos TIMACA (módulo y ficha) | 2 | Daniela | Cerrada | reestructuracion-sigma | src/components/MatrizProyectosCategoriasView.tsx, src/components/ProyectosView.tsx, src/components/proyectos/ProyectosKpiGrid.tsx, src/components/proyectos/ProyectosHeader.tsx, src/components/proyectos/ProyectosEvolutivoChart.tsx, src/components/proyectos/ProyectosCategoriasBreakdown.tsx, src/components/proyectos/proyectosTypes.ts, docs/sigma/PLAN.md, docs/sigma/BITACORA.md |
| 5A | Mano de Obra (MOD) | 2 | | Pendiente | | |
| 5B | Horas Máquina | 2 | | Pendiente | | |
| 5C | Costos Indirectos | 5A | | Pendiente | | |
| 6 | Proyectos Internos | 2 | | Pendiente | | |
| 7 | SIP · Uso interno: Precios SIP y Correcciones | 2 | Jessica | En curso – Jessica | etapa-7-precios-sip-correcciones | supabase/migrations/20261209_sigma_precios_sip_bitacora.sql · src/services/preciosSipService.ts · src/components/CatalogoPreciosView.tsx · src/components/MasterUnificadoSipView.tsx · api/_preciosSipHelper.js · api/[...route].js (solo rutas mínimas) · src/App.tsx (solo SIP · Uso interno) · docs/sigma/PLAN.md · docs/sigma/BITACORA.md |
| 8 | Informe PPT Proyectos Externos | 3, 4, 5A, 5B, 5C | | Pendiente | | |
| 9 | Informe PPT Proyectos Internos y generación conjunta | 6, 8 | | Pendiente | | |
| 10 | Roles, validación final y documentación | todas | | Pendiente | | |

## Solicitudes
Cambios que una etapa necesita en componentes comunes o en archivos que otra etapa tiene en uso.

| Fecha | Quién | Etapa | Solicitud | Estado |
|---|---|---|---|---|
| 2026-12-09 | Daniela | 4 → 3 | **Coordinación apertura de Proyectos TIMACA desde Resumen TIMACA / Tablero Ejecutivo:** Para abrir el módulo manteniendo los filtros globales (`FiltrosGlobalesContext`, compartidos automáticamente), usar `setActiveTab('proyectos-timaca')` con `setProyectosSubTab('matriz')` para la vista general o `setProyectosSubTab('cuentas')` + `setSelectedProyectoParaDetalle(cuentaAux)` para abrir la ficha de un proyecto (también `?tab=proyectos-timaca`). En `App.tsx`, `onOpenProyectosMatriz` y `onSelectProyecto` apuntarán a `proyectos-timaca` sin tocar tus pantallas. | Abierta (informativa para Etapa 3; Etapa 4 ya fusionada) |
| 2026-12-09 | Jessica | 7 → 2B/2 | **Aplicar precios corregidos de `sigma_precios_sip_bitacora` en el servicio central:** Una vez cerrada la Etapa 2B y calibrados Materiales/Servicios del SIP en vivo, integrar la lectura de `sigma_precios_sip_bitacora` (vigente desde `aplica_desde >= 2026-07-01`, nunca sobre meses cerrados 2024–jun 2026) en `src/services/costosCentralService.ts`. | Abierta (post-Etapa 2B) |
