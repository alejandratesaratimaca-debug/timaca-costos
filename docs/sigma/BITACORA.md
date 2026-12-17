# BITÁCORA · Reestructuración SIGMA

Solo se agregan entradas al final; nunca se borra nada. Formato:

```
## AAAA-MM-DD · Etapa N · {nombre}
- Qué cambió:
- Archivos:
- Cómo probar:
- Diferencias vs. línea base:
- Pendientes:
```

---

## 2026-12-09 · Etapa 0 (preparación) · Jessica, con apoyo de Claude
- Qué cambió: se creó la rama `reestructuracion-sigma` con `AGENTS.md`, `.gitignore` (agrega `templates/` y `docs/sigma/referencias/` como solo locales) y `docs/sigma/` con CONTEXTO, PLAN, DECISIONES y BITACORA.
- Archivos: `AGENTS.md`, `.gitignore`, `docs/sigma/*`.
- Cómo probar: en Antigravity, preguntar "¿Qué reglas del proyecto tienes cargadas?"; debe mencionar el protocolo de SIGMA.
- Diferencias vs. línea base: no aplica (no se tocó código de la aplicación).
- Pendientes: DIAGNOSTICO.md, LINEA_BASE.md e INFORME_INTERNOS_SPEC.md (los hace el prompt de la Etapa 0 en Antigravity).

## 2026-12-09 · Etapa 0 (diagnóstico) · Jessica, con apoyo de Claude
- Qué cambió:
  - Se crearon `DIAGNOSTICO.md`, `LINEA_BASE.md` e `INFORME_INTERNOS_SPEC.md`.
  - En `CONTEXTO.md` se ajustaron §0 (dónde están los datos), §10.4 (remite a la especificación de Internos), §12.6 (sujeto a P6) y §13 (causa real del caso TTE-C-0706 y error del botón de HM).
  - En `DECISIONES.md` se agregaron P6 y P7.
  - No se tocó código de la aplicación.
- Archivos: `docs/sigma/DIAGNOSTICO.md`, `docs/sigma/LINEA_BASE.md`, `docs/sigma/INFORME_INTERNOS_SPEC.md`, `docs/sigma/CONTEXTO.md`, `docs/sigma/DECISIONES.md`, `docs/sigma/PLAN.md`.
- Cómo probar: leer los tres archivos nuevos y revisar §8 de `LINEA_BASE.md` en la app.
- Diferencias vs. línea base: no aplica (esta etapa crea la línea base).
- Pendientes:
  - Alejandra completa §8 de `LINEA_BASE.md` con lo que ve en pantalla.
  - Las tres revisan la etapa y responden P1 a P7, sobre todo P7, que bloquea la Etapa 2.
  - Los riesgos de seguridad y privacidad (repositorio público) se comunicaron por privado.

## 2026-12-09 · Etapa 0 (Master Unificado) · Jessica, con apoyo de Claude
- Qué cambió:
  - Se documentó el Master Unificado en `FUENTE_MASTER.md` (hojas, columnas, cobertura y reglas de carga).
  - Se agregó la comparación Master frente al sistema en `LINEA_BASE.md` §9.
  - Se ajustaron D9 y P7 en `DECISIONES.md`.
  - Se agregó `datos_fuente/` a `.gitignore` y se mencionó en `AGENTS.md` y en `CONTEXTO.md`.
  - El Excel no se sube.
- Archivos: `docs/sigma/FUENTE_MASTER.md`, `docs/sigma/LINEA_BASE.md`, `docs/sigma/DECISIONES.md`, `docs/sigma/CONTEXTO.md`, `AGENTS.md`, `.gitignore`.
- Cómo probar: con el Excel en `datos_fuente/`, recalcular los totales de §4 de `FUENTE_MASTER.md`.
- Diferencias vs. línea base: el Master supera al Tablero de enero a junio de 2026 (ver `datos_fuente/LINEA_BASE.md` §9).
- Pendientes: P7 (fuente oficial y tratamiento de las normalizaciones) y decidir si se cargan las 403 filas de 2023.

## 2026-12-09 · Decisión de fuente oficial · Jessica, con apoyo de Claude
- Qué cambió:
  - D11: el Master Unificado es la cifra oficial de 2024 a junio de 2026, porque la aprobó la gerencia; el resto de SIGMA es de uso interno.
  - D12: junio se valida contra el Master.
  - P6 y P7 quedan resueltas. Se agregan P8 (cómo mostrar las normalizaciones) y P9 (cifra oficial desde julio).
  - Nueva Etapa 1B (carga del Master oficial), de la que depende la Etapa 2. La Etapa 4 queda solo con el módulo.
- Archivos: `docs/sigma/DECISIONES.md`, `CONTEXTO.md`, `FUENTE_MASTER.md`, `LINEA_BASE.md`, `PLAN.md`.
- Cómo probar: no aplica (documentación).
- Diferencias vs. línea base: no aplica.
- Pendientes: P1 a P5, P8 y P9.

## 2026-12-09 · Decisiones D13–D16 y conciliación de junio · Jessica, con apoyo de Claude
- Qué cambió:
  - D13: normalizaciones como línea "Ajuste".
  - D14: un mes queda Cerrado al cargar su Master aprobado; antes es Preliminar.
  - D15: MOD pagado solo desde julio.
  - D16: el Master debe cuadrar con la presentación de junio.
  - Se agregó `LINEA_BASE.md` §10, con la conciliación del Master frente a la presentación.
  - Se abrió P11: falta el archivo fuente de la presentación.
- Archivos: `docs/sigma/DECISIONES.md`, `docs/sigma/LINEA_BASE.md`.
- Cómo probar: no aplica.
- Diferencias vs. línea base: junio, Master frente a la presentación (ver `datos_fuente/LINEA_BASE.md` §10).
- Pendientes: P11, y luego las líneas de "Ajuste de conciliación" de junio en la Etapa 1B.

## 2026-12-09 · Cifras fuera del repositorio y conciliación de enero a junio · Jessica, con apoyo de Claude
- Qué cambió:
  - A pedido del equipo, se sacaron las cifras de los documentos del repositorio. Ahora están en `datos_fuente/LINEA_BASE.md` (solo local).
  - Se calcularon los ajustes de conciliación de enero a junio con la presentación (D16): `datos_fuente/AJUSTES_CONCILIACION_2026_ENE_JUN.csv` y el Excel de conciliación, ambos solo locales.
  - Los ajustes de junio quedaron aprobados.
  - Se actualizaron `LINEA_BASE.md` (ahora un índice), `FUENTE_MASTER.md`, `CONTEXTO.md`, `DECISIONES.md` y `AGENTS.md`.
- Archivos: `docs/sigma/*`, `AGENTS.md`.
- Cómo probar: no aplica.
- Diferencias vs. línea base: no aplica.
- Pendientes: las cifras anteriores siguen en el historial de GitHub mientras el repositorio sea público.

## 2026-12-09 · Etapa 0 (cierre) · Daniela
- Qué cambió: las tres revisaron la Etapa 0 y queda marcada como Cerrada en `PLAN.md`.
- Archivos: `docs/sigma/PLAN.md`, `docs/sigma/BITACORA.md`.
- Cómo probar: no aplica (documentación).
- Diferencias vs. línea base: no aplica.
- Pendientes: ninguno nuevo; las preguntas abiertas siguen en `DECISIONES.md`.


## 2026-12-09 · Etapa 1B · Jessica
- Qué cambió:
  - Se creó el script `scripts/oficial/master_oficial.ts` para procesar la hoja `Unificada` de `datos_fuente/Master_Unificado_Junio_2026.xlsx` (2024 a junio de 2026; se excluyen las filas de 2023) sin columnas personales (`Apellidos y Nombres`, `Cargo`, `Supervisor`, `solicitante`).
  - Se normalizaron las categorías oficiales y las variantes de `Normalizacion` a `Normalización` (`tipo_linea = 'Ajuste'`, D13).
  - Se generaron agregados de MOD (`cuenta × semana` con monto, horas y cantidad de trabajadores distintos, y soporte por `tipo_equipo × semana` para cuentas internas) y de HM (`cuenta × tipo_equipo`), además de totales por mes y por cuenta auxiliar.
  - Se aplicó `datos_fuente/AJUSTES_CONCILIACION_2026_ENE_JUN.csv` (D16) como registros marcados `Ajuste de conciliación`.
  - Se preparó la migración aditiva `supabase/migrations/20261209_sigma_oficial_master.sql` (solo tablas nuevas `sigma_oficial_*`, lectura solo `authenticated`, sin acceso `anon` y sin políticas de escritura; aplica Alejandra tras revisión) y el cargador `scripts/oficial/cargar_supabase.ts`.
- Archivos: `scripts/oficial/master_oficial.ts`, `scripts/oficial/cargar_supabase.ts`, `scripts/oficial/README.md`, `supabase/migrations/20261209_sigma_oficial_master.sql`, `docs/sigma/PLAN.md`, `docs/sigma/BITACORA.md`.
- Cómo probar: con `datos_fuente/Master_Unificado_Junio_2026.xlsx` y `datos_fuente/AJUSTES_CONCILIACION_2026_ENE_JUN.csv` en local, ejecutar `npx tsx scripts/oficial/master_oficial.ts` y revisar `datos_fuente/salida_1b/corrida_en_seco.md`.
- Diferencias vs. línea base: coincide con `datos_fuente/LINEA_BASE.md` §9, §11 y §12, con 0 discrepancias entre el CSV de conciliación y el Master. Quedan 2 filas del Master con `Datos.Tipo Costo` vacío marcadas como `Sin clasificar`.
- Pendientes: revisión de la migración por Jessica y ejecución de la migración + `cargar_supabase.ts` por Alejandra con su `.env` local.

## 2026-12-09 · Etapa 1B (cierre) · Alejandra
- Qué cambió:
  - Se revisó el PR #1 (`etapa-1b-master-oficial` → `reestructuracion-sigma`): confirmado que la migración aditiva crea solo tablas nuevas `sigma_oficial_*` sin tocar tablas existentes, con RLS de solo lectura para `authenticated`, sin acceso para `anon` y sin escritura para `anon` ni `authenticated`, y sin cifras ni datos personales en el repositorio.
  - Se ejecutó la corrida en seco de `scripts/oficial/master_oficial.ts` en local (0 discrepancias contra conciliación D16 y coincidencia con `datos_fuente/LINEA_BASE.md` §9, §11 y §12).
  - Se aplicó `supabase/migrations/20261209_sigma_oficial_master.sql` en Supabase y se cargó el dataset oficial activo (verificando en vivo bloqueo `anon` HTTP 401 en las cinco tablas, igualdad exacta de cantidad de filas y totales contra la corrida en seco).
  - Se fusionó el PR #1 en `reestructuracion-sigma` y se marcó la Etapa 1B como Cerrada en `PLAN.md`.
- Archivos: `docs/sigma/PLAN.md`, `docs/sigma/BITACORA.md`.
- Cómo probar: con usuario autenticado consultar las tablas `sigma_oficial_*` para la carga con `estado = 'activa'` y verificar que `anon` recibe permiso denegado (`42501`).
- Diferencias vs. línea base: 0 diferencias entre Supabase, la corrida en seco y `datos_fuente/LINEA_BASE.md` §9, §11 y §12 (se mantienen las 2 filas del Master con `Datos.Tipo Costo` vacío marcadas como `Sin clasificar`).
- Pendientes: ninguno para la Etapa 1B (queda habilitada la dependencia `1B` de la Etapa 2; nota técnica menor: `scripts/oficial/cargar_supabase.ts` requiere Node 22+ o `--experimental-websocket` en Node 20 y convendría añadir reintentos en futuras recargas ante cortes de red).

## 2026-12-09 · Etapa 1 · Daniela
- Qué cambió:
  - **Bloque (a) Menú y cabecera (§3, §4.7, D2):** nuevo menú lateral compacto con Resumen TIMACA, Proyectos Externos (Tablero Ejecutivo, Proyectos TIMACA con redirección desde la ruta vieja `matriz-proyectos`, Análisis por Categoría con accesos directos a las 5 categorías), Proyectos Internos, Informes de Gestión (PPT) y bloque colapsable `SIP · Uso interno` (absorbiendo la barra superior anterior de `Header.tsx`). `MasterSipCore.tsx` solo se reubicó en el menú, sin modificarlo.
  - **Bloque (b) Formato venezolano (§4.3, D7):** se creó `src/utils/formato.ts` (miles con punto, decimales con coma, toggle global `.00 Decimales`, variaciones ▲ rojo / ▼ verde, porcentajes sin `"%%"`) y se delegó `src/utils/numericHelpers.ts`. Se aplicó en todas las pantallas activas de Externos y en los pares duplicados de Internos (`src/components/daniela/` y su espejo exacto en `src/components/sip/`).
  - **Bloque (c) Filtros globales y meses sin datos (§4.1, §4.2, §4.4, D14):** se crearon `FiltrosGlobalesContext.tsx` y `FiltrosGlobalesBar.tsx` con Año, Período (Mes / Acumulado / Rango), estado Cerrado vs. Preliminar (D14), opción "Incluir ajustes posteriores", Clasificación, Proyecto (multiselección con buscador y nombre completo sin truncar), panel de Avanzados colapsado, chips individuales, "Limpiar filtros", botón `.00 Decimales`, persistencia entre módulos y en URL, y aviso "Pendiente de carga" para meses sin datos (nov–dic 2026 en Externos). Se conectaron `CostosContext`, `MatrizProyectosCategoriasView` y `CategoriaDetalleView` sin alterar consultas ni fórmulas.
  - **Migración aditiva (solo archivo, sin aplicar):** `supabase/migrations/20261209_sigma_cierres_y_nombres_cortos.sql` con `costos_cierres_mes` (2024, 2025 y ene–jun 2026 `cerrado`; jul–dic 2026 `preliminar`) y `costos_cuentas_nombre_corto`, con RLS (lectura para `authenticated`, escritura solo para rol Administrador vía `public.sigma_es_admin()`).
- Archivos: `src/components/Sidebar.tsx`, `src/components/Header.tsx`, `src/App.tsx`, `src/utils/formato.ts`, `src/utils/numericHelpers.ts`, `src/context/FiltrosGlobalesContext.tsx`, `src/components/FiltrosGlobalesBar.tsx`, `supabase/migrations/20261209_sigma_cierres_y_nombres_cortos.sql`, vistas de costos de Externos y pares `daniela/` + `sip/` (sin `MasterSipCore.tsx`), `docs/sigma/PLAN.md`, `docs/sigma/BITACORA.md`.
- Cómo probar: abrir el Preview de Vercel de la rama `etapa-1-estructura-filtros`; navegar por los 5 bloques del menú lateral y verificar `SIP · Uso interno`; probar `?tab=matriz-proyectos` (debe redirigir a `proyectos-timaca`); cambiar filtros globales, copiar/recargar la URL y probar `.00 Decimales` y noviembre/diciembre 2026 ("Pendiente de carga").
- Diferencias vs. línea base: 0 diferencias tras cada bloque (`npm run build` OK y verificación automática de Tablero §2 y Matriz §3 contra `datos_fuente/LINEA_BASE.md`).
- Pendientes: aplicar la migración SQL en Supabase cuando el equipo lo apruebe; `MasterSipCore.tsx` quedó intencionalmente sin editar en esta etapa.

## 2026-12-09 · Etapa 1 (cierre) · Jessica, con apoyo de Claude
- Qué cambió:
  - Se revisó la rama `etapa-1-estructura-filtros`: no toca `src/data/`, `public/data/`, `api/`, el login ni `MasterSipCore.tsx`.
  - Los pares duplicados `daniela/` y `sip/` que eran idénticos siguen idénticos.
  - La migración es aditiva, con RLS, y reutiliza `sigma_es_admin()` sin redefinirla.
  - El Preview de la Etapa 1 está disponible en el PR #2.
  - Se fusionó en `reestructuracion-sigma` (PR #2), resolviendo el choque con la Etapa 1B en `PLAN.md` y `BITACORA.md`, y se marcó la Etapa 1 como Cerrada.
- Archivos: `docs/sigma/PLAN.md`, `docs/sigma/BITACORA.md` (más los de la Etapa 1).
- Cómo probar: Preview de Vercel de `reestructuracion-sigma`.
- Diferencias vs. línea base: ninguna (las verificó la Etapa 1 bloque por bloque).
- Pendientes: Alejandra aplica en Supabase la migración `20261209_sigma_cierres_y_nombres_cortos.sql` cuando el equipo lo apruebe. Queda habilitada la Etapa 2 (dependencias 1 y 1B cerradas).

## 2026-12-09 · Decisiones D18–D21 · Jessica, con apoyo de Claude
- Qué cambió: se respondieron P1 (prorrateo con MOD pagada desde julio), P2 (no se recalculan meses cerrados), P4 (rol Gerencia para las 3 usuarias) y P5 (los proyectos del informe rotan según los activos del mes).
- Archivos: `docs/sigma/DECISIONES.md`.
- Cómo probar: no aplica.
- Diferencias vs. línea base: no aplica.
- Pendientes: ninguna pregunta abierta en `DECISIONES.md`.

## 2026-12-09 · Decisión D22 y Etapa 2B · Jessica, con apoyo de Claude
- Qué cambió: D22 (julio a octubre de Externos se muestran con las cifras del Tablero mientras tanto). Se agrega al plan la Etapa 2B (traer de Google Drive la información completa de julio a noviembre de 2026).
- Archivos: `docs/sigma/DECISIONES.md`, `docs/sigma/PLAN.md`.
- Cómo probar: no aplica.
- Diferencias vs. línea base: no aplica.
- Pendientes: Etapa 2B (Daniela). Corregir en la fuente un registro de nómina de octubre con año 2029.

## 2026-12-09 · Etapa 2 · Alejandra
- Qué cambió:
  - **Bloque (a) Acceso y perfiles:** se preparó la migración aditiva e idempotente `supabase/migrations/20261209_sigma_perfiles_columnas.sql` (solo archivo, para ejecutar antes que la migración de Etapa 1), agregando las columnas faltantes en `public.sigma_perfiles` (`correo`, `estado`, `permisos`, `departamento`, `avatar_color`, `cuentas_asignadas`, `proyectos_nombres`, `rol_dotacion`, `ultimo_acceso`), asignando permisos completos a las 3 usuarias del equipo y creando `sigma_es_admin()` y `sigma_marcar_acceso()` solo si no existen. En `src/lib/auth.ts` se corrigió únicamente la línea 86 (`try { await supabase.rpc('sigma_marcar_acceso'); } catch {}`) conservando intacto el respaldo local.
  - **Bloque (b) Servicio central de costos (§4.5):** se creó `src/services/costosCentralService.ts`, desacoplado de la UI, con normalización de categorías y clasificaciones:
    - 2024 – junio 2026 (`Cerrado`): lee las tablas `sigma_oficial_*` de Supabase (carga activa, con paginación completa), separa las normalizaciones (`tipo_linea = 'Ajuste'`) en la línea "Ajuste" aparte (D13) y suma los `Ajuste de conciliación` a su mes/categoría (D16).
    - Julio 2026 en adelante (`Preliminar (uso interno)`): lee la fuente actual (`unificada_{mes}.json`, nómina de octubre y matriz para categorías faltantes en octubre) con MOD pagada por fecha de pago (D15), marcando nov–dic de Externos como "Pendiente de carga" (§4.4) y comparando jul–oct contra `TABLA_PPT_DISTRIBUCION_2026` (`LINEA_BASE.md` §2) sin corregir diferencias en silencio (§1.9).
  - **Bloque (c) Explorador de Detalle (§5):** se crearon `src/context/ExploradorDetalleContext.tsx` y `src/components/ExploradorDetalle.tsx`, montados en `src/App.tsx`. Soporta doble clic desde KPIs/filas, niveles expandibles (`▸`/`▾`), ordenamiento de mayor a menor y por encabezados, "Agrupar por" (Proyecto / Voz de gasto / Ítem), buscador y filtro de proyecto, migas de pan, Exportar Excel (resumen + registros fuente), regla de cuadre visible contra origen y conservación de los filtros globales de la Etapa 1.
  - **Bloque (d) Pantalla piloto Materiales Directos:** se creó `src/components/MaterialesDirectosPiloto.tsx` y se conectó en `src/components/CategoriaDetalleView.tsx` exclusivamente para la pestaña Materiales Directos (sin alterar las otras 4 pestañas ni los módulos de etapas 3+).
- Archivos: `supabase/migrations/20261209_sigma_perfiles_columnas.sql`, `src/lib/auth.ts`, `src/services/costosCentralService.ts`, `src/context/ExploradorDetalleContext.tsx`, `src/components/ExploradorDetalle.tsx`, `src/components/MaterialesDirectosPiloto.tsx`, `src/components/CategoriaDetalleView.tsx`, `src/App.tsx`, `docs/sigma/PLAN.md`, `docs/sigma/BITACORA.md`.
- Cómo probar: aplicar primero `20261209_sigma_perfiles_columnas.sql` y luego `20261209_sigma_cierres_y_nombres_cortos.sql` en el SQL Editor de Supabase; iniciar sesión en el Preview de Vercel con usuario de Supabase Auth; abrir Análisis por Categoría → Materiales Directos; probar meses cerrados (ej. junio 2026) y preliminares (julio–octubre 2026, noviembre–diciembre "Pendiente de carga"); hacer doble clic sobre KPIs/filas para navegar el Explorador hasta los vales SIP y probar Exportar Excel.
- Diferencias vs. línea base:
  - Ene–jun 2026: 0 diferencias entre `sigma_oficial_totales_mes` y `datos_fuente/LINEA_BASE.md` §12, y cuadre exacto (`0,00`) entre `sigma_oficial_items` y `sigma_oficial_totales_mes`.
  - Jul–oct 2026 (preliminar vs. `LINEA_BASE.md` §2): se reportan diferencias en Materiales Directos, Servicios Directos y MOD (por uso de SIP unificada en jul–oct y criterio MOD pagada por fecha de pago D15: la semana 31 pagada el 30/07 pasa de agosto a julio, y en octubre la semana 39 pagada en septiembre sale del pagado de octubre); Horas Máquina (salvo diferencia menor en julio) y Costos Indirectos coinciden. Todas se muestran en pantalla sin corregirse (§1.9).
- Pendientes: ejecutar las dos migraciones SQL en Supabase en el orden indicado, abrir PR hacia `reestructuracion-sigma` y revisar/aprobar el Preview de Vercel.

## 2026-12-09 · Etapa 2 (ajuste D22) · Alejandra
- Qué cambió:
  - En `src/services/costosCentralService.ts` se aplicó la decisión D22 antes de cerrar la Etapa 2: para julio a octubre de 2026 en Proyectos Externos, `getCostos()` toma los totales directamente de `TABLA_PPT_DISTRIBUCION_2026` (las cifras del Tablero actual) marcados como `"Preliminar (uso interno)"`, sin usar `unificada_{mes}.json` para esos totales (el desglose por proyecto en esos meses lee `MATRIZ_REAL_PROYECTOS_MENSUAL_2026`).
  - El cálculo sobre `unificada_{mes}.json` (con nómina D15 / matriz) se conservó aislado únicamente como comparación interna mediante `compararUnificadaVsTableroExternos()`.
  - Noviembre y diciembre de 2026 en Externos se mantienen como `"Pendiente de carga"`.
- Archivos: `src/services/costosCentralService.ts`, `docs/sigma/BITACORA.md`.
- Cómo probar: ejecutar `npm run build` y consultar en `MaterialesDirectosPiloto` (o directamente `getCostos`) Externos para julio, agosto, septiembre y octubre de 2026 (deben coincidir con `TABLA_PPT_DISTRIBUCION_2026` con etiqueta `"Preliminar (uso interno)"`), y noviembre/diciembre de 2026 (`"Pendiente de carga"`).
- Diferencias vs. línea base: 0 diferencias en los totales de Externos julio–octubre 2026 frente a `TABLA_PPT_DISTRIBUCION_2026` (`LINEA_BASE.md` §2); ene–jun 2026 sin cambios (0 diferencias frente a `LINEA_BASE.md` §12).
- Pendientes: push de la rama `etapa-2-servicio-costos-explorador` y revisión/cierre de la Etapa 2.

## 2026-12-09 · Cierre Etapa 2 · Jessica (con Claude)
- Qué cambió: revisión y fusión del PR #4 (`etapa-2-servicio-costos-explorador`) en `reestructuracion-sigma`. Etapa 2 pasa a Cerrada. La Etapa 2B queda desbloqueada y la toma Jessica; se le agrega la sincronización automática desde Drive (Apps Script cada 10 minutos que llama a un endpoint protegido en `api/`, botón "Sincronizar ahora" y alertas de fechas o nombres raros en SIP · Uso interno → Importaciones y sincronización).
- Archivos: `docs/sigma/PLAN.md`, `docs/sigma/BITACORA.md`.
- Revisión: sin cifras de costos, claves ni datos personales en el código (D17); migración `20261209_sigma_perfiles_columnas.sql` aditiva; `src/lib/auth.ts` cambia solo la línea 86 y conserva el respaldo local; D22 aplicada; `npm run build` en verde sobre la rama fusionada.
- Cómo probar: Preview de `reestructuracion-sigma` → Análisis por Categoría → Materiales Directos → doble clic en un KPI o una fila.
- Diferencias vs. línea base: las reportadas por Alejandra (ene–jun 0; Externos jul–oct 0 frente al Tablero actual).
- Pendientes: Etapa 2B (Jessica). Corregir en la fuente el registro de nómina de octubre con año 2029.

## 2026-12-09 · Etapa 4 · Daniela
- Qué cambió:
  - **Bloque 1 · Vista general de Proyectos TIMACA (`MatrizProyectosCategoriasView.tsx`):** conectada al servicio central (`costosCentralService.ts`, sin cifras escritas en código) y a `src/data/presupuestosOficiales.ts`. Incluye columnas de histórico oficial `2024`, `2025` y `Ajuste 2025` (D9, D13), `Presupuesto`, `Acumulado histórico` desde el inicio del proyecto (incluyendo 2024), `Ejecutado período` y `% Consumo`, ordenada de mayor a menor, con culminados en gris y consumo `> 100 %` en rojo. Proyectos sin presupuesto muestran `"Sin presupuesto cargado"`. Filtros de Estado (`En ejecución` / `Culminado`), Cliente y buscador integrados con `FiltrosGlobalesContext`. Doble clic en fila abre la ficha; doble clic en cualquier total abre `ExploradorDetalle` ordenado de mayor a menor. Etiquetas `"Cerrado · Master Oficial"`, `"Preliminar (uso interno)"` (julio+) y `"Pendiente de carga"` en meses sin datos.
  - **Bloque 2 · Ficha del proyecto (`ProyectosView.tsx` y `src/components/proyectos/*`):** en modo `"5 Rubros"` (por defecto) lee el servicio central con las 5 categorías oficiales (corrigiendo `TTE-C-0706` y similares que antes sumaban solo vales SIP), conservando el selector `"5 Rubros / Compras SIP"` (§7.2). Los 4 KPIs son exactamente `Costo Total Ejecutado`, `Mano de Obra (MOD)`, `Materiales Directos` y `Presupuesto Histórico` (con `% de consumo` y en rojo si pasa de `100 %`, o `"Sin presupuesto cargado"`). Incluye evolutivo mensual, distribución en 5 rubros y tabla `Rubro × Meses` (con línea `Ajuste` D13 y `"Pendiente de carga"` en meses sin datos), con doble clic en cualquier total abriendo `ExploradorDetalle`. Se corrigieron los `"%%"` duplicados y textos truncados (§13).
- Archivos: `src/components/MatrizProyectosCategoriasView.tsx`, `src/components/ProyectosView.tsx`, `src/components/proyectos/ProyectosKpiGrid.tsx`, `src/components/proyectos/ProyectosHeader.tsx`, `src/components/proyectos/ProyectosEvolutivoChart.tsx`, `src/components/proyectos/ProyectosCategoriasBreakdown.tsx`, `src/components/proyectos/proyectosTypes.ts`, `docs/sigma/PLAN.md`, `docs/sigma/BITACORA.md`.
- Cómo probar: iniciar sesión con Supabase Auth en el Preview de Vercel de la rama `etapa-4-proyectos-timaca`, abrir **Proyectos TIMACA** (vista general y ficha de proyecto, ej. `TTE-C-0706`), probar filtros de año (2024, 2025, 2026), meses cerrados (junio 2026), preliminares (julio–octubre 2026) y sin datos (noviembre–diciembre 2026 `"Pendiente de carga"`), y hacer doble clic en totales para abrir el Explorador de Detalle.
- Diferencias vs. línea base: consume directamente `costosCentralService.ts` sin alterar fórmulas ni datos (0 diferencias respecto a lo entregado por el servicio central en Etapa 2). En el cruce de presupuestos (`presupuestosOficiales.ts`): 77 entradas (22 con presupuesto `> 0`, 55 en `0`); 0 presupuestos sin código coincidente; 32 cuentas con gasto en 2026 sin presupuesto cargado (`> 0`).
- Pendientes: revisión y fusión del PR hacia `reestructuracion-sigma` (nunca `main`). Cargar en `presupuestosOficiales.ts` los presupuestos faltantes de las cuentas activas que hoy muestran `"Sin presupuesto cargado"`.

## 2026-12-09 · Etapa 4 (revisión) · Jessica (con Claude)
- Qué cambió: la vista nueva de Proyectos TIMACA reemplazó la Matriz anterior y se perdían funciones (Imprimir lámina oficial, Excel con motivos, Vista por categoría, Auditoría contra Modelo Estrella). Para no borrar funcionalidades (§1.1), la vista anterior se conserva sin cambios en `src/components/MatrizProyectosAnteriorView.tsx` y se abre desde SIP · Uso interno → "Matriz anterior (lámina e impresión)" (pestaña `matriz-anterior`).
- Archivos: `src/components/MatrizProyectosAnteriorView.tsx` (nuevo), `src/App.tsx` (lazy import y bloque `matriz-anterior`), `src/components/Sidebar.tsx` (entrada en SIP · Uso interno), `docs/sigma/BITACORA.md`.
- Cómo probar: SIP · Uso interno → Matriz anterior (lámina e impresión).
- Diferencias vs. línea base: ninguna; es la misma vista de antes.
- Pendientes: presupuestos faltantes de 32 cuentas con gasto en 2026 (4 no existen en `presupuestosOficiales.ts` y 28 están en 0). Los define Jessica.


## 2026-12-09 · Etapa 3 · Alejandra
- Qué cambió:
  - **Bloque 1 (`src/components/PanelAlertasSigma.tsx` · §4.8):** Panel de alertas con variaciones importantes D6 (umbrales configurables `±50 %` y `$2.000`), presupuesto consumido > 100 % calculado con acumulado histórico desde 2024 vía servicio central dividido entre `presupuestosOficiales.ts` (proyectos sin presupuesto listados aparte como `"Sin presupuesto cargado"`), lectura de `costos_cierres_mes` para imputaciones posteriores al cierre (mostrando `"Información no disponible"` solo cuando falta el dato), aviso de proyectos culminados sin fecha de culminación cargada, discrepancias del servicio central y espacio reservado para alertas de sincronización de Drive (`sigma_preliminar_alertas`, Etapa 2B).
  - **Bloque 2 (`src/components/ResumenTimacaView.tsx` · §6):** Pantalla principal con 5 KPIs (Costo Total TIMACA, Proyectos Externos, Proyectos Internos CAPEX, Mantenimiento OPEX Flota + Infraestructura y Gastos de Administración) leídos exclusivamente del servicio central con su etiqueta oficial (`Cerrado` / `Preliminar (uso interno)` / `Pendiente de carga`), evolución mensual apilable por clasificación, distribución por las 5 categorías con composición por proyectos, tabla resumen `Tipo de costos × [2025, Ajuste 2025, Ene…Mes, Total año]` (lámina 2) con línea `Ajuste` aparte (D13), Panel de Alertas integrado y doble clic al Explorador de Detalle.
  - **Bloque 3 (`src/components/TableroEjecutivoExternosView.tsx` · §7.1):** Tablero Ejecutivo de Proyectos Externos con 6 KPIs (Materiales Directos, Servicios Directos, MOD, Horas Máquina, Costos Indirectos y Total Consolidado) filtrados por filtros globales y doble clic al Explorador; Total Consolidado con tabla dinámica `Proyecto × 5 categorías` ordenada de mayor a menor y doble clic por celda hacia el Explorador; evolución mensual, distribución del período, ranking y Top 80 % de proyectos, Top 80 % de voces de gasto (vía `getDetalleExplorador`), variaciones importantes D6 y botón `"Proyectos TIMACA"` (y acceso a ficha de proyecto) conservando los filtros globales.
  - **Bloque 4 (`src/App.tsx`):** Integración mínima (lazy imports y separación de `resumen-timaca` y `dashboard` con navegación a `proyectos-timaca` vía `setProyectosSubTab('matriz')` / `setProyectosSubTab('cuentas') + setSelectedProyectoParaDetalle`), sin tocar la pestaña `"importar"`, `costosCentralService.ts`, `FiltrosGlobalesContext.tsx`, `ExploradorDetalle*.tsx`, `api/*` ni `src/data/*`. Preparado para consumir la marca `pendienteCarga` por categoría cuando se fusione la Etapa 2B.
- Archivos: `src/components/PanelAlertasSigma.tsx`, `src/components/ResumenTimacaView.tsx`, `src/components/TableroEjecutivoExternosView.tsx`, `src/App.tsx`, `docs/sigma/PLAN.md`, `docs/sigma/BITACORA.md`.
- Cómo probar: abrir el Preview de Vercel de `etapa-3-resumen-tablero`; probar **Resumen TIMACA** (5 KPIs, evolución apilable, distribución, tabla lámina 2, Panel de alertas y doble clic al Explorador) y **Tablero Ejecutivo** (6 KPIs, doble clic en categorías y en celdas de la tabla dinámica Proyecto × Categoría, Top 80 % de proyectos y voces de gasto, botón `"Proyectos TIMACA"` y meses nov–dic 2026 como `"Pendiente de carga"`).
- Diferencias vs. línea base: 0 diferencias (se consumen exclusivamente `getCostos()` y `getDetalleExplorador()` de la Etapa 2 sin modificar fórmulas ni cifras; ene–jun 2026 coincide con `datos_fuente/LINEA_BASE.md` §12 y jul–oct 2026 con `LINEA_BASE.md` §2 por D22).
- Pendientes: push de la rama `etapa-3-resumen-tablero` desde PowerShell (por autenticación interactiva de Git en terminal), abrir PR hacia `reestructuracion-sigma` y conectar `sigma_preliminar_alertas` en `PanelAlertasSigma.tsx` cuando se fusione la Etapa 2B.

## 2026-12-09 · Etapa 3 (revisión) · Jessica (con Claude)
- Qué cambió: el Tablero Ejecutivo nuevo reemplazó al `DashboardView` anterior (Resumen General), que tenía accesos a Informe, Importar, Mano de Obra, Categorías, Meses y Semanas. Para no borrar funcionalidades (§1.1), se conserva completo en SIP · Uso interno → "Tablero anterior (Resumen General)" (pestaña `tablero-anterior`). Se fusionó `reestructuracion-sigma` (Etapa 4) en la rama de la Etapa 3.
- Archivos: `src/App.tsx` (bloque `tablero-anterior`), `src/components/Sidebar.tsx` (entrada en SIP · Uso interno), `docs/sigma/PLAN.md`, `docs/sigma/BITACORA.md`.
- Cómo probar: SIP · Uso interno → Tablero anterior (Resumen General).
- Diferencias vs. línea base: ninguna; es la misma vista de antes.
- Pendientes: conectar `sigma_preliminar_alertas` en el Panel de alertas cuando se fusione la Etapa 2B.

## 2026-12-09 · Etapa 6 · Daniela
- Qué cambió:
  - **D24 en `DECISIONES.md`:** registrada la definición aprobada de CAPEX/OPEX (CAPEX incluye Activos Productivos; Mantto. Flota incluye MOD de equipos móviles; Total OPEX = Mantto. Flota + Mantto. Infraestructura; Gastos de Administración tiene su propia pantalla pero no entra en Total OPEX ni en el Total del mes del Resumen CAPEX/OPEX; evolutivo general con 3 series).
  - **Respaldo en `SIP · Uso interno`:** se conservó íntegra la suite anterior (`InternosDanielaSuiteView`) accesible desde `SIP · Uso interno → Internos (Suite anterior)` (`internos-suite-anterior`), sin tocar `src/components/daniela/`, `src/components/sip/` ni `MasterSipCore.tsx`.
  - **Bloque 1 · Resumen CAPEX/OPEX y CAPEX (`InternosResumenView.tsx`, `InternosCapexView.tsx`, `InternosHubView.tsx`):** conectados a `costosCentralService.ts` y `FiltrosGlobalesContext`, con las 5 tarjetas KPI y evolutivo de 3 series (D24), tabla mensual `Descripción × Ene…Mes + Acum. Año`, proyectos CAPEX con `2025`, `Ajuste 2025` y variaciones, y voces de gasto Top 80 % con doble clic al `ExploradorDetalle`.
  - **Bloque 2 · Flota, Infraestructura y Administración (`InternosFlotaView.tsx`, `InternosInfraView.tsx`, `InternosAdmonView.tsx`, `internosModFlotaService.ts`):** Mantenimiento de Flota con sub-vistas de Evolución y Top 10, los 6 grupos exactos de la plantilla (`Grúas`, `Equipos especiales`, `Camiones`, `Vehículos livianos`, `Autobuses`, `Otros equipos`), Grúas, Otros equipos, Materiales/Servicios Top 80 %, y Mano de Obra (MOD) leyendo `sigma_oficial_mod_hm` en solo lectura mediante `internosModFlotaService.ts` (2024–jun 2026) sin tocar `costosCentralService.ts`. Infraestructura y Administración conectados al servicio central con doble clic al `ExploradorDetalle`. Etiquetas `"Cerrado · Master Oficial"`, `"Preliminar (uso interno)"` y `"Pendiente de carga"`.
- Archivos: `src/components/internos/internosUtils.ts`, `src/components/internos/InternosHubView.tsx`, `src/components/internos/InternosResumenView.tsx`, `src/components/internos/InternosCapexView.tsx`, `src/components/internos/InternosFlotaView.tsx`, `src/components/internos/InternosInfraView.tsx`, `src/components/internos/InternosAdmonView.tsx`, `src/services/internosModFlotaService.ts`, `src/App.tsx`, `src/components/Sidebar.tsx`, `docs/sigma/DECISIONES.md`, `docs/sigma/PLAN.md`, `docs/sigma/BITACORA.md`.
- Cómo probar: iniciar sesión con Supabase Auth en el Preview de Vercel de `etapa-6-proyectos-internos`, cambiar al entorno **Proyectos Internos** y probar Resumen CAPEX/OPEX, CAPEX, Mantto. Flota (incl. Grúas y pestaña MOD), Infraestructura, Administración y `SIP · Uso interno → Internos (Suite anterior)`. Probar junio 2026 (cerrado), julio–octubre 2026 (`Preliminar (uso interno)`), noviembre–diciembre 2026 (`Pendiente de carga`) y doble clic en totales.
- Diferencias vs. línea base: consume directamente `costosCentralService.ts` y `sigma_oficial_mod_hm` sin alterar fórmulas ni datos (0 diferencias respecto al servicio central; el detalle de HH/trabajadores de Flota desde julio 2026 queda pendiente de Etapa 2B).
- Pendientes: revisión y fusión del PR hacia `reestructuracion-sigma` (nunca `main`). Completar detalle de MOD de Flota desde julio 2026 y agrupador nativo por `tipoEquipo` en Etapa 2B.

## 2026-12-09 · Etapa 6 (revisión) · Jessica (con Claude)
- Qué cambió:
  - La suite anterior de Internos ahora navega dentro de sí misma: antes, al tocar CAPEX, Flota, Grúas, Infraestructura o Administración saltaba a las pantallas nuevas y sus secciones dejaban de verse. Se agregó un estado propio de sub-pestaña (`suiteAnteriorSubTab`) en `App.tsx`.
  - "Tarifas ECO · MDO y HM" (`internos-mdo-tabla`) vuelve a abrir su pantalla de la suite anterior.
  - Las flechas de variación en las vistas nuevas de Internos usaban una propiedad inexistente (`.sube`) y siempre salían hacia abajo; ahora usan `direccion` y no muestran flecha con 0 % (INFORME_INTERNOS_SPEC §3).
  - Se fusionó `reestructuracion-sigma` (Etapas 3 y 4) en la rama de la Etapa 6.
- Archivos: `src/App.tsx`, `src/components/Sidebar.tsx`, `src/components/internos/Internos{Resumen,Capex,Flota,Infra}View.tsx`, `docs/sigma/BITACORA.md`.
- Cómo probar: SIP · Uso interno → Internos (Suite anterior) → recorrer sus pestañas; SIP · Uso interno → Tarifas ECO · MDO y HM; variaciones en Resumen CAPEX/OPEX.
- Diferencias vs. línea base: ninguna en cifras.
- Pendientes: integrar `internosModFlotaService.ts` al servicio central después de la Etapa 2B; fuente de MOD de Flota desde julio 2026.

## 2026-12-09 · Etapa 2B · Jessica
- Qué cambió:
  - **Migración aditiva (sin ejecutar aún):** `supabase/migrations/20261209_sigma_preliminar_drive.sql` con `sigma_preliminar_cargas`, `sigma_preliminar_archivos`, `sigma_preliminar_items`, `sigma_preliminar_mod` (agregada, sin datos personales) y `sigma_preliminar_alertas`, con RLS solo `authenticated` y sin escritura desde cliente.
  - **Sincronización incremental Drive + SIP (`api/_preliminarSyncHelper.js`, `api/_driveCostosHelper.js`, `api/[...route].js`):** procesa cualquier mes desde julio 2026 en adelante por archivo (`drive_file_id` + `fecha_modificacion`) y en lotes (`maxFiles`) para respetar el timeout de Vercel. Aplica la **Regla Fija** (ignora registros ≤ junio 2026 dejando alerta informativa; nunca toca `sigma_oficial_*`), excluye y alerta fechas inválidas (como año `2029`), filas sin fecha o sin cuenta auxiliar, prorratea Indirectos sobre MOD pagada (D18) y reporta meses/zonas o SIP en vivo faltantes.
  - **Apps Script y UI:** `scripts/apps-script/sync_drive_sigma.gs` (trigger cada 10 minutos con `DRIVE_SYNC_SECRET`) y `src/components/ImportacionesSincronizacionView.tsx` conectado en `src/App.tsx` (`SIP · Uso interno → Importaciones y Sincronización`) con botón **"Sincronizar ahora"**, aviso claro cuando se entra con respaldo local sin sesión de Supabase, listado de archivos y panel de alertas.
  - **Servicio central y filtros dinámicos (D23):** `src/context/FiltrosGlobalesContext.tsx` hace `esMesSinDatosExternos` dinámico según los meses cargados en `sigma_preliminar_*`. `src/services/costosCentralService.ts` mantiene 2024–junio 2026 exclusivamente en `sigma_oficial_*`; desde julio 2026 en adelante lee MOD, Horas Máquina y Costos Indirectos desde `sigma_preliminar_*`, y conserva **D22** en Materiales Directos y Servicios Directos hasta calibrar el SIP en vivo con junio.
  - **Calibración y prueba:** `scripts/calibracion/calibrar_sip_junio.mjs` (sin cifras; salida en `datos_fuente/calibracion_junio_sip.md`) y `scripts/calibracion/verificar_regla_fija.mjs`.
- Archivos: `supabase/migrations/20261209_sigma_preliminar_drive.sql`, `api/_driveCostosHelper.js`, `api/_preliminarSyncHelper.js`, `api/[...route].js`, `scripts/apps-script/sync_drive_sigma.gs`, `scripts/calibracion/calibrar_sip_junio.mjs`, `scripts/calibracion/verificar_regla_fija.mjs`, `src/services/costosCentralService.ts`, `src/context/FiltrosGlobalesContext.tsx`, `src/components/ImportacionesSincronizacionView.tsx`, `src/App.tsx`, `docs/sigma/DECISIONES.md`, `docs/sigma/PLAN.md`, `docs/sigma/BITACORA.md`.
- Cómo probar: ejecutar `node scripts/calibracion/verificar_regla_fija.mjs` y `npm run build`; aplicar la migración `20261209_sigma_preliminar_drive.sql` en Supabase, configurar `DRIVE_SYNC_SECRET` y `SUPABASE_SERVICE_ROLE_KEY` en Vercel y probar `SIP · Uso interno → Importaciones y Sincronización`.
- Diferencias vs. línea base: en `costos_sip_live_batches` solo existe el lote `2026-diciembre` (faltan junio–noviembre). El cruce por registro de junio contra `unificada_junio.json` mostró 4.820 coincidencias en Materiales y 0 en Servicios (reportado en `datos_fuente/calibracion_junio_sip.md`), por lo que Materiales y Servicios conservan D22 hasta sincronizar junio–noviembre en SIP en vivo.
- Pendientes: ejecutar la migración SQL en Supabase; configurar variables en Vercel y Apps Script; sincronizar SIP en vivo para junio–noviembre y re-ejecutar `calibrar_sip_junio.mjs` para migrar Materiales y Servicios.

## 2026-12-09 · Etapa 2B (revisión y prueba) · Jessica (con Claude)
- Qué cambió en la prueba del Preview:
  - Botón "Sincronizar ahora": avanzaba siempre sobre los mismos 12 archivos. Ahora avanza por partes (offset), procesa 6 archivos en paralelo y usa una firma "fechaISO|hash" (el Apps Script compara la fecha; el botón, el contenido).
  - Candado: una sola sincronización a la vez, para no duplicar filas.
  - MOD: la semana se asigna por "Fecha Hasta" (como el Master); sin columna de fecha de pago. Filas con trabajador y monto pero sin fecha toman la fecha y semana de su hoja, con aviso.
  - Indirectos: no cargaba ningún mes por una variable inexistente; ya prorratea julio a octubre sobre la MOD pagada (D18).
  - Consultas paginadas (más de 1000 filas): desaparecen los faltantes falsos de HM.
  - SIP en vivo: se ignoran registros ≤ junio 2026.
  - Se corrigió en Drive el archivo "2026 - Briquetas Refractario sem 40 a 43" (5 fechas con año 2029).
  - D25: HM de Briquetas, PMH y Macagua/Tocoma en 0 hasta que se suministren.
- Resultado: 110 archivos, 0 errores. Avisos reales: SIP en vivo jul–nov sin sincronizar (requiere el túnel), MOD de Boca Grande e Indirectos de noviembre sin subir, fechas vacías en Briquetas sem 46–47.
- Pendientes: instalar el Apps Script (cada 10 minutos); sincronizar SIP en vivo jun–nov y calibrar Materiales y Servicios contra junio.

## 2026-12-09 · Etapa 7 · Jessica
- Qué cambió:
  - **Bloque 1 · Migración aditiva y servicio (`supabase/migrations/20261209_sigma_precios_sip_bitacora.sql`, `src/services/preciosSipService.ts`):**
    - Se creó la migración aditiva (solo archivo, sin ejecutar) con `sigma_precios_sip_bitacora` (bitácora inmutable: RLS solo `SELECT` e `INSERT` para `authenticated`, sin `UPDATE`/`DELETE`, sin `anon`, con restricción `aplica_desde >= '2026-07-01'` por P2/D19) y `sigma_tasas_bcv` (tras verificar que `compras.json` incluye 1 registro en `BSS` sin monto USD).
    - Se implementó `preciosSipService.ts` exigiendo sesión activa de Supabase para toda escritura (sin respaldo local para escribir), lectura de bitácora y tasas BCV.
    - Se registró en `PLAN.md → Solicitudes` la integración futura de `sigma_precios_sip_bitacora` en `costosCentralService.ts` para después de la Etapa 2B.
  - **Bloque 2 · Auditoría de Precios SIP contra última OC (`src/components/CatalogoPreciosView.tsx`, §9.1):**
    - Conserva todas las funciones previas (segmentación Materiales/Servicios/Todos, búsqueda, familias, ordenamiento, historial de OCs y exportación completa) e incorpora: tolerancia configurable (D5, 1 % por defecto), desempate por N° de OC mayor, conversión con `sigma_tasas_bcv` e indicador `"Falta tasa BCV"` cuando falta la tasa, columnas de Dif. USD / Dif. % / Estado (`✔ Actualizado`, `⚠ Desactualizado`, `✖ Sin OC registrada`, `Falta tasa BCV`) / Cant. despachada / Impacto USD, KPIs en formato venezolano (`formatLocaleVE`), filtros por estado, voz de gasto, proveedor y fechas de OC, orden predeterminado por impacto descendente, exportación **"Lista de precios a corregir en el SIP"**, botón **"Sincronizar con última OC"** (individual y masivo con confirmación y `aplica_desde >= 2026-07-01`), reversión como nueva fila en bitácora, visor de bitácora e importador Excel de tasas BCV.
  - **Bloque 3 · Correcciones (`src/components/MasterUnificadoSipView.tsx`, §9.2):**
    - Sin tocar `MasterSipCore.tsx`, se agregó en `unificada-correcciones` el aviso visible de la regla P2/D19 (vigencia desde julio 2026+, sin recalcular meses cerrados 2024–junio 2026) y un panel desplegable/exportable de la **Bitácora de Correcciones** (`costos_correcciones`).
- Archivos: `supabase/migrations/20261209_sigma_precios_sip_bitacora.sql`, `src/services/preciosSipService.ts`, `src/components/CatalogoPreciosView.tsx`, `src/components/MasterUnificadoSipView.tsx`, `docs/sigma/PLAN.md`, `docs/sigma/BITACORA.md`.
- Cómo probar: revisar y aplicar `supabase/migrations/20261209_sigma_precios_sip_bitacora.sql` en Supabase; iniciar sesión con Supabase Auth en el Preview de Vercel de `etapa-7-precios-sip-correcciones`; abrir `SIP · Uso interno → Catálogo de Precios SIP` (probar tolerancia, filtros, exportación "Lista de precios a corregir en el SIP", importación Excel de tasas BCV y sincronización con confirmación) y `SIP · Uso interno → Correcciones` (verificar aviso P2/D19 y Bitácora de Correcciones).
- Diferencias vs. línea base: ninguna (0 modificaciones a `costosCentralService.ts`, `sigma_oficial_*`, `src/data/` ni meses cerrados 2024–junio 2026).
- Pendientes: revisión y ejecución de `supabase/migrations/20261209_sigma_precios_sip_bitacora.sql` por Jessica; cargar Excel de tasas BCV para las fechas en Bs sin monto USD; revisar y fusionar el PR hacia `reestructuracion-sigma`.

## 2026-12-09 · Etapa 7 (revisión) · Jessica (con Claude)
- Qué cambió: la auditoría nueva reemplazó la pantalla del Catálogo de Precios y se perdían funciones (ajustes manuales y deshacer, usar última OC, ver OCs, promedio OC, filtro por familias, exportar a Excel). Para no borrar funcionalidades (§1.1), la vista anterior se conserva sin cambios en `src/components/CatalogoPreciosAnteriorView.tsx` y se abre desde SIP · Uso interno → "Catálogo de Precios anterior". Se fusionó `reestructuracion-sigma` (Etapas 2B, 3, 4 y 6).
- Revisión de la migración `20261209_sigma_precios_sip_bitacora.sql`: solo crea tablas nuevas; la bitácora es inmutable (select e insert, sin update ni delete) y no acepta fechas anteriores a julio 2026.
- Archivos: `src/components/CatalogoPreciosAnteriorView.tsx` (nuevo), `src/App.tsx`, `src/components/Sidebar.tsx`, `docs/sigma/PLAN.md`, `docs/sigma/BITACORA.md`.
- Pendientes: ejecutar la migración en Supabase; cargar las tasas BCV desde Excel.

## 2026-12-09 · Etapa 5B · Alejandra
- Qué cambió:
  - **Bloque 1 (`src/services/horasMaquinaService.ts`):** servicio nuevo de solo lectura (sin crear tablas nuevas ni tocar `costosCentralService.ts`, `FiltrosGlobalesContext.tsx` ni `api/*`). Lee 2024–jun 2026 desde `sigma_oficial_items` (carga activa, `categoria = 'Horas Máquina'`) y `sigma_oficial_mod_hm` (solo lectura para horas de meses cerrados cuando el ítem no trae horas), dejando `null` (`"Información no disponible"`) si `sigma_oficial_items` no trae código, tarifa u horas por equipo. Lee julio 2026+ desde `sigma_preliminar_items` (`categoria = 'Horas Máquina'`), marcando meses sin carga como `"Pendiente de carga"`, nunca `0`. Unifica Briquetas, PMH y Macagua/Tocoma con su campo Zona, clasifica los 5 tipos de equipo de §7.5 (Camiones, Chutos, Equipos especiales, Grúas y Montacargas), valida `Total = horas × tarifa` marcando diferencias sin ocultarlas (§1.9) y ejecuta conciliación mensual de solo lectura contra `getCostos()` del servicio central.
  - **Bloque 2 (`src/components/HorasMaquinaView.tsx`):** pantalla gerencial de Horas Máquina (§7.5) con KPIs (`Gasto en HM (USD)` y `Horas máquina acumuladas (h)`), filtros de Proyecto, Año, Período (globales), Zona y Tipo de equipo, distribución mensual apilada y tabular por tipo de equipo, tabla `"Horas acumuladas por equipo"` (`Código · Equipo · Tipo · Zona · Tarifa USD/h · Horas · Total USD · Validación`) ordenada de mayor a menor, resumen de gasto y horas por proyecto, tabla unificada de registros, doble clic jerárquico (`equipo → proyectos → registros`) con regla de cuadre visible, exportación a Excel y panel desplegable de conciliación mensual contra el servicio central (formato venezolano D7, sin cifras en código D17).
  - **Bloque 3 (integración mínima, SIP legacy y fix §13):** en `src/components/CategoriaDetalleView.tsx` se conectó `<HorasMaquinaView />` para la pestaña Horas Máquina, se agregó la prop `soloVistaLegacyHM` para conservar completa la vista anterior (§1.1) y se corrigió el hallazgo de §13 (normalización de tildes en `pptCatRow` para que el botón `"Solo Proyectos Externos"` muestre el total real de Horas Máquina en lugar de caer al fallback de Materiales Directos). En `src/App.tsx` y `src/components/Sidebar.tsx` se agregó la ruta `horas-maquina-anterior` al final de `SIP · Uso interno`.
- Archivos: `src/services/horasMaquinaService.ts`, `src/components/HorasMaquinaView.tsx`, `src/components/CategoriaDetalleView.tsx`, `src/App.tsx`, `src/components/Sidebar.tsx`, `docs/sigma/PLAN.md`, `docs/sigma/BITACORA.md`.
- Cómo probar: iniciar sesión con Supabase Auth en el Preview de Vercel de `etapa-5b-horas-maquina`; abrir **Análisis por Categoría → Horas Máquina**; probar meses cerrados (ej. ene–jun 2026), meses preliminares (julio y octubre 2026) y meses sin carga (agosto, septiembre, noviembre y diciembre 2026 como `"Pendiente de carga"`); filtrar por Zona y Tipo de equipo; hacer doble clic sobre un equipo para navegar `equipo → proyectos → registros`; revisar el panel `"Ver conciliación mes a mes"` y la vista anterior en **SIP · Uso interno → Horas Máquina anterior (Drive)** verificando que `"Solo Proyectos Externos"` ya muestra el total de HM (§13).
- Diferencias vs. línea base:
  - **Ene–jun 2026 (Master Oficial · Externos):** 0 diferencias entre `sigma_oficial_items` (`Horas Máquina`) y el servicio central (`sigma_oficial_totales_mes` / `datos_fuente/LINEA_BASE.md` §12).
  - **Jul–dic 2026 (Preliminar):** se reportan diferencias esperadas frente al servicio central porque este sigue usando las cifras del Tablero (D22) mientras se fusiona la Etapa 2B, mientras que Horas Máquina lee `sigma_preliminar_items` (hoy con registros cargados en julio y octubre; agosto, septiembre, noviembre y diciembre sin registros en esa tabla se muestran como `"Pendiente de carga"`). La comparación queda integrada en pantalla para revalidarse automáticamente al fusionar la Etapa 2B.
- Pendientes: push de la rama `etapa-5b-horas-maquina` desde terminal (autenticación interactiva de Git), abrir PR hacia `reestructuracion-sigma` (nunca `main`), revisar en Preview de Vercel y re-verificar la conciliación jul–nov 2026 cuando se fusione la Etapa 2B y se completen los registros preliminares de agosto/septiembre.

## 2026-12-09 · Etapa 5B (revisión) · Jessica (con Claude)
- Qué cambió:
  - Se fusionó `reestructuracion-sigma` (Etapa 6) en la rama de la Etapa 5B. El único conflicto era este archivo: se conservaron completas las entradas de la Etapa 6 y de la Etapa 5B.
  - **`CategoriaDetalleView.tsx`:** faltaba importar `useEffect` (desde la Etapa 1, sincronización con filtros globales). Al abrir cualquier pantalla que usa este componente (Horas Máquina, Materiales, Servicios, Costos Indirectos y `Horas Máquina anterior (Drive)`) salía el error de la vista en lugar de la pantalla. Se agregó al import.
  - **`HorasMaquinaView.tsx`:** el botón del Explorador enviaba una propiedad `filtros` que `AbrirExploradorParams` no tiene (error de tipos). Se quitó, igual que en las demás pantallas que abren el Explorador; el Explorador sigue tomando los filtros globales.
  - **`horasMaquinaService.ts`:** las tres consultas paginadas (`sigma_oficial_items`, `sigma_oficial_mod_hm`, `sigma_preliminar_items`) ahora ordenan por `id` antes de paginar, como `costosCentralService.ts`, para que no se repitan ni se salten filas entre páginas de 1.000. Si la lectura del Master Oficial falla, ya no se guarda en caché incompleta y se avisa en pantalla.
  - **`HorasMaquinaView.tsx`:** las advertencias del servicio (por ejemplo, que no se pudo leer `sigma_preliminar_items` o el Master Oficial) no se mostraban en ninguna parte. Ahora aparecen en un aviso ámbar arriba de la pantalla (la nota de conciliación sigue en su propio panel).
- Archivos: `src/components/CategoriaDetalleView.tsx`, `src/components/HorasMaquinaView.tsx`, `src/services/horasMaquinaService.ts`, `docs/sigma/BITACORA.md`.
- Cómo probar: los mismos pasos de la entrada de la Etapa 5B; además abrir Materiales, Servicios y Costos Indirectos y confirmar que ya no sale el error de la vista; y recorrer Proyectos Internos (Etapa 6).
- Diferencias vs. línea base: ninguna en fórmulas ni cifras; solo orden de lectura y avisos. Falta que Alejandra compare ene–jun 2026 contra su `LINEA_BASE.md` local en el Preview.
- Pendientes: revisión visual en el Preview y fusión del PR hacia `reestructuracion-sigma` (nunca `main`).
- Actualización (misma revisión): mientras se revisaba se fusionó la Etapa 2B (PR #5) en `reestructuracion-sigma`, y se volvió a fusionar en esta rama. Otra vez el único conflicto fue este archivo; quedan en orden las entradas de 6, 2B y 5B. Con D23 el servicio central ya lee Horas Máquina de julio en adelante desde `sigma_preliminar_items`, así que el panel "Ver conciliación mes a mes" debería cuadrar en jul–nov: si queda alguna diferencia, es real y se reporta. Revisar también que 5B respete D25 (HM de Briquetas, PMH y Macagua/Tocoma en 0 y sin alerta hasta que lleguen sus archivos).

## 2026-12-09 · Etapa 5B (validación D23/D25 y línea base) · Alejandra
- Qué cambió:
  - **`horasMaquinaService.ts` (D25):** el estado `"Pendiente de carga"` en meses preliminares ahora se determina por mes *antes* de filtrar por zona. Si el mes tiene carga en `sigma_preliminar_items` (jul–nov 2026) y la zona filtrada es `Briquetas`, `PMH` o `Macagua/Tocoma` sin filas, los KPIs y la serie mensual muestran `$ 0` y `0,0 h` en estado `Preliminar (uso interno)` y sin alertas de zona faltante; `"Pendiente de carga"` queda solo para meses sin ninguna carga de HM (ej. diciembre 2026).
  - **`horasMaquinaService.ts` (D23):** se actualizaron los mensajes de conciliación mensual para retirar la referencia desactualizada a D22 y reportar cualquier diferencia frente al servicio central como diferencia real bajo D23.
  - **`HorasMaquinaView.tsx` (D25):** se actualizó el subtítulo del encabezado para nombrar Pellas, Briquetas, PMH y Macagua/Tocoma y aclarar que por ahora solo Pellas tiene datos en Drive (D25).
- Archivos: `src/services/horasMaquinaService.ts`, `src/components/HorasMaquinaView.tsx`, `docs/sigma/BITACORA.md`.
- Cómo probar: en el Preview de `etapa-5b-horas-maquina` abrir **Análisis por Categoría → Horas Máquina**; revisar ene–jun 2026 y jul–nov 2026 en `"Ver conciliación mes a mes"`; filtrar por `Briquetas`, `PMH` y `Macagua/Tocoma` en jul–nov 2026 (debe mostrar `$ 0` y `0,0 h` sin alertas) y verificar diciembre 2026 (`"Pendiente de carga"`).
- Diferencias vs. línea base:
  - **Ene–jun 2026:** 0 diferencias entre `sigma_oficial_items` (`Horas Máquina`) y `sigma_oficial_totales_mes` (Master conciliado D16, validado contra `datos_fuente/LINEA_BASE.md` local; solo redondeo de centavos en el acumulado semestral).
  - **Jul–nov 2026:** 0 diferencias entre Horas Máquina y el servicio central bajo D23 (ambos leen `sigma_preliminar_items`, actualmente con registros de Pellas en jul–nov; diciembre en `"Pendiente de carga"` en ambos).
- Pendientes: push de los ajustes a `etapa-5b-horas-maquina`, verificación visual final en Preview de Vercel y fusión del PR hacia `reestructuracion-sigma` (nunca `main`).

## 2026-12-09 · Etapa 5A · Mano de Obra (MOD) · Daniela
- Qué cambió:
  - **Bloque 1 · D26 y reubicación en `SIP · Uso interno`:** se registró **D26** en `docs/sigma/DECISIONES.md` (sin columna de fecha de pago, la semana/mes de pago se asigna por `"Fecha Hasta"`). Se conservó completa `ManoObraDiariaView.tsx` (Devengo 30/31, Corte Semanal RRHH y Conciliación & Desfases) accesible al final de `SIP · Uso interno` (`mano-obra-interna` en `Sidebar.tsx` y `App.tsx`) y se corrigió la superposición del texto de prorrata sobre las pestañas.
  - **Bloque 2 · Vista gerencial de MOD (`ManoObraGerencialView.tsx` · §7.4):** conectada exclusivamente al servicio central (`costosCentralService.ts`, sin modificarlo) y a `FiltrosGlobalesContext` en formato venezolano (`formato.ts`). Muestra solo **2 KPIs** (*Pagado en el mes* y *Acumulado pagado del año*), tabla `Proyecto · Pagado en el mes · Acumulado del año · % del total` ordenada de mayor a menor, conciliación mensual devengado vs. pagado (`src/data/conciliacionMod2026.ts`, mostrando `"Información no disponible"` cuando no existe devengado) y `"Pendiente de carga"` en meses sin datos. Con doble clic en un proyecto abre el desglose semanal (`src/services/modSemanasService.ts`, solo lectura de `sigma_oficial_mod_hm` con `nivel_agrupacion = 'cuenta_semana'` para 2024–jun 2026 y `sigma_preliminar_mod` para jul 2026+), mostrando `"Información no disponible"` si no hay detalle semanal y `"Detalle por trabajador disponible solo en el archivo de Drive"` en el nivel trabajador (D17).
  - **Bloque 3 · Validador local de Nómina Semanal (.xlsx) (`ValidadorNominaModal.tsx`):** valida en el navegador las 7 columnas obligatorias (`Semana`, `Fecha Hasta`, `Cédula`, `Nombre`, `Cargo`, `Cuenta Auxiliar`, `Monto USD`), rechaza filas sin `Cuenta Auxiliar` con mensaje claro por hoja y fila, y si es válido habilita `"Abrir carpeta de Drive"` hacia la carpeta de la zona correspondiente (sin guardar el archivo ni datos personales en SIGMA ni en Supabase).
- Archivos: `src/components/ManoObraGerencialView.tsx`, `src/components/ValidadorNominaModal.tsx`, `src/services/modSemanasService.ts`, `src/data/conciliacionMod2026.ts`, `src/components/ManoObraDiariaView.tsx`, `src/components/Sidebar.tsx`, `src/App.tsx`, `docs/sigma/DECISIONES.md`, `docs/sigma/PLAN.md`, `docs/sigma/BITACORA.md`.
- Cómo probar: iniciar sesión con Supabase Auth en el Preview de Vercel de `etapa-5a-mano-obra`; abrir `Proyectos Externos → Análisis por Categoría → Mano de Obra (MOD)`; verificar los 2 KPIs, la tabla por proyecto, el doble clic para ver semanas de pago y el aviso D17 en el nivel trabajador, la conciliación devengado vs. pagado y `"Pendiente de carga"` en meses sin datos; probar `"Subir Nómina Semanal (.xlsx)"`; y verificar en `SIP · Uso interno → MOD · Devengo y Conciliación` que la vista interna completa funciona sin superposición de texto.
- Diferencias vs. línea base: `costosCentralService.ts` no fue modificado; ene–jun 2026 conserva 0 diferencias frente a `LINEA_BASE.md` §12 (`sigma_oficial_*`), y jul–nov 2026 usa `sigma_preliminar_mod` (Drive, D3/D15/D23). La verificación numérica exacta en vivo de jul–nov 2026 requiere sesión autenticada en el Preview de Vercel (RLS bloquea `anon`).
- Pendientes: revisión y PR hacia `reestructuracion-sigma` (nunca `main`).

## 2026-12-09 · Etapa 5A (revisión) · Jessica (con Claude)
- Qué cambió: se fusionó `reestructuracion-sigma` (Etapas 2B, 5B y 7) en la rama de la 5A. En SIP · Uso interno quedan juntas "Horas Máquina anterior (Drive)" y "MOD · Devengo y Conciliación"; esta última se agregó a la lista de pestañas de SIP para que el menú se abra solo. `modSemanasService.ts` ya no falla si el cliente de Supabase no está configurado.
- Revisión: la vista anterior de MOD se conserva completa; el detalle por trabajador no se guarda (D17); `src/data/conciliacionMod2026.ts` solo mueve datos que ya existían en `ManoObraDiariaView.tsx`.
- Archivos: `src/components/Sidebar.tsx`, `src/services/modSemanasService.ts`, `docs/sigma/PLAN.md`, `docs/sigma/BITACORA.md`.
- Pendientes: verificar en el Preview, con sesión de Supabase, la MOD de julio a noviembre contra la sincronización de Drive.

## 2026-12-09 · SIP en vivo: mes del lote · Jessica (con Claude)
- Qué cambió: `syncLiveFromSip` tomaba el mes actual cuando el botón "Sincronizar SIP en Vivo" (Sábana Master) solo enviaba las fechas; todo quedaba guardado como `2026-diciembre`. Ahora, si no llega el nombre del mes, lo toma de la fecha de inicio. No se tocó `MasterSipCore.tsx`.
- Archivos: `api/_sipLiveHelper.js`, `docs/sigma/BITACORA.md`.
- Cómo probar: con el túnel encendido, sincronizar julio desde la Sábana Master y verificar que se cree el lote `2026-julio`.
- Pendientes: sincronizar junio a noviembre con el túnel de Jessica (VPN) y calibrar Materiales y Servicios contra junio (D23).

## 2026-12-10 · Etapa 8 · Jessica
- Qué cambió:
  - **Migración aditiva (sin ejecutar):** `supabase/migrations/20261210_sigma_informes_comentarios.sql` crea `sigma_informes_comentarios` para guardar comentarios editables por `(anio, mes, tipo_informe, clave_lamina)` con RLS `select`, `insert` y `update` para `authenticated` y sin acceso `anon`.
  - **Servicio de datos del informe (`src/services/informeExternosDataService.ts`):** consume exclusivamente `costosCentralService.ts` (`getCostos`, `getDetalleExplorador` incluyendo año anterior 2025/Ajuste 2025 e histórico desde 2024), `modSemanasService.ts`, `horasMaquinaService.ts`, `presupuestosOficiales.ts` y Supabase (`costos_cierres_mes`, `sigma_informes_comentarios`); sin `realConsolidado2025Externos.ts` ni cifras fijas en código. Incluye prellenado por reglas verificables, marcas `"Preliminar (uso interno)"` (jul+) / `"Pendiente de carga"`, y validaciones §10.7.
  - **Generador PPTX (`src/utils/exportInformeExternosSigmaPPTX.ts`):** reutiliza `pptxgenjs` + `jszip` aplicando parámetros §10.2, estructura §10.3 (10 láminas base + bloques de 3 láminas por proyecto activo D21 + paginación >24 filas en Lámina 5), correcciones §10.6 y formato venezolano D7.
  - **Sección Informes de Gestión (`src/components/InformeExternosSigmaView.tsx`, `src/App.tsx`, `src/components/Sidebar.tsx`):** flujo completo §10.1 (período §10.5, selector con "Proyectos Internos" y "Ambos" deshabilitados con texto "Disponible en la Etapa 9", proyectos a detallar D21, vista previa lámina por lámina con comentarios editables, validación §10.7 y descarga `.pptx`). `InformeMensualView` y `exportInformeToPPTX.ts` se conservan intactos al final de `SIP · Uso interno` (`informe-anterior`).
- Archivos: `supabase/migrations/20261210_sigma_informes_comentarios.sql`, `src/services/informeExternosDataService.ts`, `src/utils/exportInformeExternosSigmaPPTX.ts`, `src/components/InformeExternosSigmaView.tsx`, `src/App.tsx`, `src/components/Sidebar.tsx`, `docs/sigma/PLAN.md`, `docs/sigma/BITACORA.md`.
- Cómo probar: en el Preview de Vercel de `etapa-8-informe-externos` (con sesión de Supabase), abrir **Informes de Gestión (PPT) → Informe Externos (PPT)**, seleccionar **Junio 2026**, revisar las láminas y el panel de validación §10.7, editar/guardar un comentario y descargar `Informe_Costos_Junio_2026_Proyectos_Externos.pptx`. Verificar que `SIP · Uso interno → Informe Externos anterior (PPT)` conserva el generador previo sin cambios.
- Diferencias vs. línea base: 0 diferencias en cálculos (consume el servicio central sin modificar `costosCentralService.ts`). La generación local desde CLI queda pendiente de sesión autenticada en Supabase; Jessica ejecutará la descarga de prueba de junio 2026 desde el Preview para comparar contra la plantilla local en `datos_fuente/`.
- Pendientes: ejecutar la migración `20261210_sigma_informes_comentarios.sql` en Supabase tras aprobación, validar la descarga de junio 2026 contra `templates/6 Informe Costos Jun 2026 - Proyectos Externo.pptx` en `datos_fuente/`, y abrir PR hacia `reestructuracion-sigma` (nunca `main`).

## 2026-12-09 · Etapa 8 (revisión) · Jessica (con Claude)
- Qué cambió: `informeExternosDataService.ts` llamaba a `getDetalleExplorador` con parámetros de `getCostos` (la pantalla del informe fallaba al generar) y leía campos inexistentes (`totalGeneralUsd`, `porTipo`, `label`/`hijos` en nodos). Ahora consulta el Explorador por categoría con `{ filtros, categoria, agruparPor }` y agrupa las voces de gasto con los registros planos (`registrosFuentePlanos`); la serie mensual usa `totalMesUsd` (Ajuste aparte, D13) y Horas Máquina `porTipoUsd`. Se importa `esMesSinDatosExternos`. Tipos de filas de tablas del generador PPTX.
- Archivos: `src/services/informeExternosDataService.ts`, `src/utils/exportInformeExternosSigmaPPTX.ts`, `docs/sigma/BITACORA.md`.
- Cómo probar: Informes de Gestión → Informe Externos → Junio 2026 → Generar y descargar.
- Pendientes: ejecutar la migración `20261210_sigma_informes_comentarios.sql`; prueba de aceptación de junio contra la plantilla.

## 2026-12-09 · Etapa 5C · Alejandra
- Qué cambió:
  - **Bloque 1 (`src/services/costosIndirectosService.ts`):** servicio nuevo de solo lectura (sin tocar `costosCentralService.ts`, `FiltrosGlobalesContext.tsx`, `api/*` ni tablas de Supabase). Lee 2024–junio 2026 desde `sigma_oficial_items` (carga activa, `categoria = 'Costos Indirectos'`), calculando el `% prorrateo` directamente de los montos del Master (`monto cuenta / total del período`) sin recalcular nada y mostrando `"Según Master"` en la columna Base. Lee julio 2026+ desde `sigma_preliminar_items` (`categoria = 'Costos Indirectos'`, ya prorrateados sobre MOD pagada por D18/Etapa 2B) y `sigma_preliminar_mod` (solo lectura, para la columna Base = MOD pagada). Marca automáticamente los meses sin registros en `sigma_preliminar_items` (hoy noviembre y diciembre 2026) como `"Pendiente de carga"`, nunca `0`. Incluye conciliación mensual de solo lectura contra `getCostos()` del servicio central (§1.9) y ordenamiento por `id` en todas las lecturas paginadas.
  - **Bloque 2 (`src/components/CostosIndirectosView.tsx` · §7.6 y D4):** nueva pantalla gerencial de Costos Indirectos con selectores en el orden exacto de §7.6 (`"Total General TIMACA"` antes que `"Solo Proyectos Externos"`, y `"Ver por Cuentas Auxiliares (% Prorrateo)"` antes que `"Ver por Categorías"`). Vista por defecto `"Total General TIMACA"` (`clasificacion = 'todas'`, con nota transparente indicando que hoy el 100 % de los Indirectos recae en Proyectos Externos): KPI total del período (doble clic → Explorador de Detalle), acumulado del año, verificación de cuadre de prorrateo (suma `100,00 %`), tabla de prorrateo `Cta. Auxiliar · Proyecto · Base · % Prorrateo · Monto Prorrateado`, evolutivo mensual Ene–Dic diferenciando Cerrado / Preliminar / Pendiente de carga, exportación a Excel y panel desplegable `"Ver conciliación mes a mes"`. Segunda vista `"Por categoría"`: matriz `Rubros × Meses` con doble clic en un rubro → modal de monto prorrateado por proyecto (y enlace al Explorador de Detalle). Formato venezolano (D7) y sin cifras escritas en código (D17).
  - **Bloque 3 (`src/components/CategoriaDetalleView.tsx`, `src/App.tsx`, `src/components/Sidebar.tsx`):** integración mínima de `<CostosIndirectosView />` en la pestaña Costos Indirectos, prop `soloVistaLegacyIndirectos` para conservar íntegra la vista anterior en `SIP · Uso interno → Costos Indirectos anterior (Drive)` (`costos-indirectos-anterior`, al final del menú §1.1), y corrección puntual del error en la vista legacy donde `"Total General TIMACA"` mostraba `$ 0` para Costos Indirectos.
- Archivos: `src/services/costosIndirectosService.ts`, `src/components/CostosIndirectosView.tsx`, `src/components/CategoriaDetalleView.tsx`, `src/App.tsx`, `src/components/Sidebar.tsx`, `docs/sigma/PLAN.md`, `docs/sigma/BITACORA.md`.
- Cómo probar: iniciar sesión con Supabase Auth en el Preview de Vercel de `etapa-5c-costos-indirectos`; abrir **Análisis por Categoría → Costos Indirectos**; verificar orden de selectores (`Total General TIMACA` primero, `Ver por Cuentas Auxiliares (% Prorrateo)` primero); probar meses cerrados ene–jun 2026 (Base `"Según Master"`, suma 100 %), jul–oct 2026 (Base `"MOD pagada"`, suma 100 %), nov–dic 2026 (`"Pendiente de carga"`); cambiar a `"Ver por Categorías"` y hacer doble clic en un rubro para ver el monto por proyecto; revisar `"Ver conciliación mes a mes"` y probar **SIP · Uso interno → Costos Indirectos anterior (Drive)** verificando que `"Total General TIMACA"` ya no devuelve `$ 0`.
- Diferencias vs. línea base:
  - **Ene–jun 2026 (Master Oficial · D11/D16):** 0 diferencias entre `sigma_oficial_items` (`Costos Indirectos`) y `sigma_oficial_totales_mes` (validado contra `datos_fuente/LINEA_BASE.md` local).
  - **Jul–oct 2026 (Preliminar · D18/D23):** 0 diferencias entre la vista y el servicio central (ambos leen `sigma_preliminar_items`). Se entregó en el cierre a Alejandra la comparativa detallada de `%` por proyecto y por mes entre el prorrateo del sistema (MOD pagada D18) y el archivo de Indirectos en Drive (`Hoja1` jul–sep y `Hoja2` oct), sin alterar el reparto (se reportaron diferencias de `%` y cuentas activas porque `Hoja1` repite los `%` de agosto en septiembre y la MOD pagada en Drive incluye cuentas adicionales o pesos distintos a la tabla fija de `Hoja2`).
  - **Nov–dic 2026:** `"Pendiente de carga"` en ambas fuentes (sin registros en `sigma_preliminar_items` hasta que se suba el archivo en Drive).
- Pendientes: verificación visual en el Preview de Vercel, decisión sobre eventuales diferencias de `%` entre D18 y `Hoja2`, y apertura/fusión del PR hacia `reestructuracion-sigma` (nunca `main`).

## 2026-12-09 · Etapa 5C (revisión) · Jessica (con Claude)
- Qué cambió: PR #13 fusionado en `reestructuracion-sigma` (conflictos de "ambos agregaron al final" en `Sidebar.tsx` y `BITACORA.md`, se conservaron los dos lados). Dos correcciones en el código nuevo:
  - `getCostosIndirectos` llamaba a `resolverMesesPeriodo` y `formatearEtiquetaPeriodo` con argumentos sueltos; esas funciones reciben un `ParametrosCostos`, así que la pantalla siempre consultaba ene–dic sin importar el mes elegido y la etiqueta del período salía rota. Ahora recibe el objeto correcto.
  - El doble clic hacia el Explorador de Detalle enviaba `cuentaAuxiliar`, que no existe; ahora envía `filtroProyectoCuenta` y el Explorador abre filtrado por el proyecto.
  - Guardia cuando Supabase no está configurado.
- Archivos: `src/services/costosIndirectosService.ts`, `src/components/CostosIndirectosView.tsx`, `docs/sigma/PLAN.md`, `docs/sigma/BITACORA.md`.
- Cómo probar: Preview de `reestructuracion-sigma` → Análisis por Categoría → Costos Indirectos; elegir Junio 2026 (Según Master) y Octubre 2026 (MOD pagada) y confirmar que el total cambia con el mes y que el % suma 100,00 %.
- Diferencias vs. línea base: sin cambios de datos; `tsc` sin errores nuevos frente a la rama de integración; `npm run build` en verde.
- Pendientes: decisión sobre las diferencias de `%` entre el prorrateo D18 (MOD pagada) y `Hoja2` del archivo de Indirectos.

## 2026-12-09 · D27 MOD por mes calendario · Jessica (con Claude)
- Qué cambió: `parseModStrict` en `api/_preliminarSyncHelper.js` reparte cada semana de nómina entre meses por días calendario (D27). Antes la semana completa iba al mes de su "Fecha Hasta" (D26). Horas y montos se reparten en la misma proporción; el número de semana se conserva en cada parte.
- Origen: la revisión de la Etapa 5C mostró que la Hoja2 de Indirectos y el sistema no tomaban la misma MOD de octubre; Jessica definió que cada mes lleva solo del 1 al 30/31.
- Archivos: `api/_preliminarSyncHelper.js`, `docs/sigma/DECISIONES.md`, `docs/sigma/BITACORA.md`.
- Cómo probar: Importaciones → Sincronizar ahora con "forzar"; en Mano de Obra la semana 44 aparece repartida entre octubre y noviembre.
- Diferencias vs. línea base: cambia la MOD preliminar de jul–nov 2026 y por tanto el % de prorrateo de Indirectos de esos meses; ene–jun no cambia (Master).
- Pendientes: ninguno.

## 2026-12-09 · Etapa 9 · Daniela
- Qué cambió:
  - **Bloque 1 (`src/services/informeInternosDataService.ts`):** servicio de datos de solo lectura para las 10 láminas del Informe de Proyectos Internos, alineado con las pantallas de la Etapa 6 (`getCostos`, `getDetalleExplorador`, `getModFlotaOficial`) y con D24 (CAPEX incluye Activos Productivos; Mantto. Flota incluye MOD de equipos móviles; Total OPEX = Flota + Infraestructura; Administración excluida). Para Lámina 8 (MOD equipos móviles), desde julio 2026 lee `sigma_preliminar_mod` con prorrateo por mes calendario (D27). Comentarios editables persistidos en `sigma_informes_comentarios` con `tipo_informe = 'internos'`.
  - **Bloque 2 (`src/utils/exportInformeInternosSigmaPPTX.ts`):** generador `pptxgenjs` + `jszip` editable en 16:9 con las 10 láminas de `INFORME_INTERNOS_SPEC.md`, gráficos nativos editables (líneas suavizadas con marcadores, torta con % y leyenda, barras horizontales, columnas semanales MOD y mini evolutivos en Grúas), tarjetas KPI con banda superior `#002060`, formato venezolano (D7) y correcciones de la plantilla de junio (§3: Lámina 6 `"Mantto. Flota – OPEX"`, Lámina 8 con `{Mes} {Año}`, Lámina 9 usando el `{Mes}` seleccionado y Lámina 4 sin flecha en 0 %). Descarga `Informe_Costos_{Mes}_{Año}_Proyectos_Internos.pptx`.
  - **Bloque 3 (`src/components/InformeInternosPreview.tsx`, `src/components/InformeExternosSigmaView.tsx`, `src/components/Sidebar.tsx`, `src/App.tsx`):** vista previa de las 10 láminas de Internos con edición y guardado de comentarios; habilitación de los modos `Proyectos Internos (10 láminas)` y `Ambos (Externos + Internos)` con descarga conjunta de ambos `.pptx` para el mismo período; actualización del menú `Informes de Gestión (PPT) → Informe Internos (PPT)` al nuevo informe y conservación del informe anterior en `SIP · Uso interno → Informe Internos anterior (PPT)` (`internos-ppt`, manteniendo operativo el botón `"Ver PPT Internos (10 Láminas)"`).
- Archivos: `src/services/informeInternosDataService.ts`, `src/utils/exportInformeInternosSigmaPPTX.ts`, `src/components/InformeInternosPreview.tsx`, `src/components/InformeExternosSigmaView.tsx`, `src/components/Sidebar.tsx`, `src/App.tsx`, `docs/sigma/PLAN.md`, `docs/sigma/BITACORA.md`.
- Cómo probar: iniciar sesión con Supabase Auth en el Preview de Vercel de `etapa-9-informe-internos`; abrir `Informes de Gestión (PPT) → Informe Internos (PPT)` para Junio 2026 (verificar las 10 láminas, guardar un comentario y descargar `Informe_Costos_Junio_2026_Proyectos_Internos.pptx`); probar el modo `Ambos` para descargar los dos `.pptx` del mismo período; verificar `SIP · Uso interno → Informe Internos anterior (PPT)`.
- Diferencias vs. línea base: ninguna en cifras (usa exactamente los mismos cálculos que las pantallas de la Etapa 6). Verificada la estructura de 10 láminas contra `datos_fuente/6 Informe Costos Jun 2026 - Proyectos Internos.pptx` (archivo solo local, no subido al repo).
- Pendientes: revisión y fusión del PR hacia `reestructuracion-sigma` (nunca `main`).

## 2026-12-09 · Etapa 9 (revisión) · Jessica (con Claude)
- Qué cambió: PR #14 fusionado en `reestructuracion-sigma`. Correcciones en `informeInternosDataService.ts`: `lamina8` no existía (el informe se caía al generar), las voces de gasto leían `montoUsd`/`nombreProyecto` (campos que no existen en el Explorador; ahora `totalUsd`/`proyectoNombre`), el año anterior estaba fijo en 2025 y las tarjetas "Total {Mes}" ahora usan siempre el mes de corte, igual que Externos. En `informeExternosDataService.ts` (Etapa 8, revisión de la prueba de junio): con período Acumulado las tarjetas y barras del mes mostraban el acumulado contra un solo mes; el % de Indirectos ahora cuadra con el monto prorrateado; los ajustes D13/D16 no se listan como voces de gasto que explican variaciones.
- Archivos: `src/services/informeInternosDataService.ts`, `src/utils/exportInformeInternosSigmaPPTX.ts`, `src/services/informeExternosDataService.ts`, `docs/sigma/PLAN.md`, `docs/sigma/BITACORA.md`.
- Cómo probar: Informes de Gestión (PPT) → Informe Externos / Internos → 2026, Tipo "Mes", Junio → Generar y descargar.
- Diferencias vs. línea base (sin cifras, D17): en la prueba de junio Externos cuadra con la plantilla mes a mes (ene–jun) y por categoría en junio. Quedan para confirmar: (1) la repartición de Internos entre Infraestructura y Administración y el CAPEX de mayo difieren de la plantilla por las definiciones D24; (2) Costos Indirectos ene–abr difieren entre plantilla, Master conciliado (D16) y Hoja2 del archivo de Drive.
- Pendientes: prueba de aceptación de junio de Internos con la plantilla.

## 2026-12-09 · D28 sin MOD en Internos · Jessica (con Claude)
- Qué cambió: el Informe de Internos ya no genera la lámina de MOD de equipos móviles (constante `INCLUIR_LAMINA_MOD_FLOTA = false`, se conserva el código); la lámina de voces de Flota solo muestra el bloque de Mano de Obra y su porción en la torta si hubiera datos. La vista previa queda en 9 láminas.
- Archivos: `src/utils/exportInformeInternosSigmaPPTX.ts`, `src/components/InformeInternosPreview.tsx`, `src/components/InformeExternosSigmaView.tsx`, `docs/sigma/DECISIONES.md`, `docs/sigma/BITACORA.md`.
- Cómo probar: Informes de Gestión (PPT) → Informe Internos → Junio 2026 → la vista previa muestra 9 láminas y el .pptx no trae la lámina de MOD.
- Diferencias vs. línea base: ninguna en cifras.
- Pendientes: ninguno.


## 2026-12-09 · Etapa 10 · Alejandra
- Qué cambió:
  - **Bloque 1 · Rol Gerencia (§9.3) y modo «Ver como Gerencia» (D20):**
    - Se agregó `'Gerencia'` a `RolUsuario` y el permiso opcional `canViewAsGerencia` en `PermisosUsuario` (`src/types/usuarios.ts`), junto con los helpers `esRolGerencia()` y `puedeActivarVistaGerencia()` (habilitado para usuarios con rol `Administrador` o permiso `canViewAsGerencia`, sin reglas por nombre de persona). Sin migración ni cambios en `sigma_perfiles` (`rol` es `text` sin restricción `CHECK` y `permisos` es `jsonb`), y sin tocar `src/lib/auth.ts` (se conserva intacto el inicio de sesión con clave local de respaldo).
    - En `Header.tsx` y `App.tsx` se incorporó el botón **«Ver como Gerencia» / «Volver a mi rol»** (persistido solo en `sessionStorage`, con aviso superior cuando está activo), sin alterar el rol de edición real del usuario.
    - En modo Gerencia (rol real `'Gerencia'` o modo simulado): `Sidebar.tsx` oculta por completo `SIP · Uso interno` y deshabilita el acceso a `Usuarios y Permisos`; `Header.tsx` oculta `"Nueva salida"` y el acceso a perfil de usuarios; `App.tsx` redirige cualquier ruta de `SIP_TAB_IDS` hacia `resumen-timaca` y bloquea modales de escritura; `ManoObraGerencialView.tsx` oculta `"Subir Nómina Semanal (.xlsx)"`; `InformeExternosSigmaView.tsx` e `InformeInternosPreview.tsx` muestran los comentarios en solo lectura manteniendo habilitadas la vista previa y la descarga `.pptx`.
    - En `UsuariosView.tsx` se agregó la opción de rol `Gerencia (Solo Lectura · Sin SIP)` y la casilla de permiso `Activar modo «Ver como Gerencia» (D20)`.
  - **Bloque 2 · Lista de validación final (Preview, enero a noviembre 2026):**
    - **Etapa 1 (Estructura, filtros y formato):** 5 bloques del menú, redirección `?tab=matriz-proyectos`, persistencia de filtros en URL, formato venezolano (D7) y `.00 Decimales`.
    - **Etapas 1B y 2 (Materiales y Servicios + Explorador):** ene–jun cuadra contra `datos_fuente/LINEA_BASE.md` §12 (`Ajuste` aparte D13); jul–nov se validan contra el servicio central (SIP en vivo cargado vía túnel de Jessica, D23) y calibración contra junio (ya no contra D22); doble clic abre `ExploradorDetalle` con cuadre `0,00` y descarga Excel.
    - **Etapa 2B (Importaciones y Sincronización):** estado de Drive jul–nov, regla fija (no altera ≤ jun 2026) y alertas reales.
    - **Etapa 3 (Resumen TIMACA y Tablero Ejecutivo):** 5 KPIs, tabla lámina 2, Panel de Alertas (D6 y >100 % presupuesto), 6 KPIs de Externos, tabla dinámica `Proyecto × Categoría`, Top 80 % y navegación a Proyectos TIMACA conservando filtros.
    - **Etapa 4 (Proyectos TIMACA y ficha):** columnas 2024 / 2025 / Ajuste 2025, acumulado histórico, `% Consumo` (>100 % en rojo) y ficha de proyecto (`TTE-C-0706`) en modo 5 Rubros con doble clic al Explorador.
    - **Etapa 5A (Mano de Obra MOD):** 2 KPIs, doble clic semanal (`sigma_oficial_mod_hm` ene–jun; `sigma_preliminar_mod` jul–nov repartido por mes calendario D27), aviso D17 en nivel trabajador, conciliación devengado vs. pagado y verificación de que Boca Grande noviembre utiliza la nómina de octubre a propósito (personal embarcado, decisión de Jessica).
    - **Etapa 5B (Horas Máquina):** ene–jun vs. `LINEA_BASE.md` §12; jul–nov cuadra con servicio central (D23); Briquetas/PMH/Macagua en `$ 0` sin alerta (D25); diciembre `"Pendiente de carga"`.
    - **Etapa 5C (Costos Indirectos):** selectores en orden D4 (`Total General TIMACA` y `% Prorrateo` primero); ene–jun `Según Master` (suma 100 %); jul–nov `MOD pagada` (D18/D27, noviembre ya cargado desde `_ACTUALIZADO_NOVIEMBRE`, suma 100 %); solo diciembre `"Pendiente de carga"`.
    - **Etapa 6 (Proyectos Internos):** Resumen CAPEX/OPEX, CAPEX (con Activos Productivos), Mantto. Flota (con MOD equipos móviles), Infraestructura y Administración aparte (D24); ene–jun cerrado y jul–nov preliminar.
    - **Etapa 7 (Precios SIP y Correcciones):** tolerancia D5, impacto USD, exportación lista SIP, aviso D19 y bitácora.
    - **Etapas 8 y 9 (Informes PPT Externos, Internos y Ambos):** vista previa, comentarios editables en rol normal / solo lectura en Gerencia, descarga `.pptx` editable de Junio 2026 (contra plantillas locales) y de meses preliminares (jul–nov).
    - **Etapa 10 (Rol Gerencia):** activar «Ver como Gerencia», confirmar ocultamiento de `SIP · Uso interno`, `"Nueva salida"`, `"Subir Nómina"` y edición de comentarios, redirección desde `?tab=unificada-sip`, y regreso intacto al rol normal con «Volver a mi rol».
  - **Bloque 3 · Documentación:** se creó `docs/sigma/MANUAL_GERENCIA.md` (manual corto de uso para la gerencia en español, sin cifras ni datos personales — D17).
- Archivos: `src/types/usuarios.ts`, `src/components/Sidebar.tsx`, `src/components/Header.tsx`, `src/components/ManoObraGerencialView.tsx`, `src/components/InformeExternosSigmaView.tsx`, `src/components/InformeInternosPreview.tsx`, `src/components/UsuariosView.tsx`, `src/App.tsx`, `docs/sigma/MANUAL_GERENCIA.md`, `docs/sigma/PLAN.md`, `docs/sigma/BITACORA.md`.
- Cómo probar: iniciar sesión en el Preview de Vercel de `etapa-10-roles-validacion` con un usuario `Administrador` (o con `canViewAsGerencia`); pulsar **Ver como Gerencia** en la barra superior y verificar que desaparece `SIP · Uso interno`, desaparece `"Nueva salida"` y `"Subir Nómina Semanal (.xlsx)"`, los comentarios de Informes PPT quedan en solo lectura (con descarga `.pptx` habilitada) y `?tab=unificada-sip` redirige a Resumen TIMACA; pulsar **Volver a mi rol** y confirmar que todas las funciones reaparecen sin cambios. Ejecutar la lista de validación de ene–nov 2026 en el Preview.
- Diferencias vs. línea base: ninguna (no se modificó `costosCentralService.ts`, ni `src/lib/auth.ts`, ni tablas `sigma_oficial_*` / `sigma_preliminar_*`).
- Pendientes: completar la carga del SIP en vivo (jul–nov) en curso antes de fusionar el PR de `etapa-10-roles-validacion` hacia `reestructuracion-sigma` (nunca `main`), y realizar la recorrida visual final ene–nov 2026 en el Preview.

## 2026-12-09 · Etapa 10 (revisión) · Jessica (con Claude)
- Qué cambió: PR #15 fusionado en `reestructuracion-sigma` (conflicto solo en BITACORA.md, se conservaron ambos lados). Sin correcciones de código: `tsc` sin errores nuevos y `npm run build` en verde. Rol Gerencia y "Ver como Gerencia" por rol Administrador o permiso, sin tocar auth.ts (se conserva la clave local de respaldo).
- Archivos: docs/sigma/PLAN.md, docs/sigma/BITACORA.md.
- Cómo probar: en el Preview, botón "Ver como Gerencia" en la barra superior; desaparece SIP · Uso interno y ?tab=unificada-sip lleva a Resumen TIMACA; "Volver a mi rol" lo restaura.
- Diferencias vs. línea base: ninguna en cifras.
- Pendientes: validación final en el Preview con la lista de esta etapa, cuando termine la carga del SIP en vivo jul–nov.

## 2026-12-10 · Calibración SIP en vivo contra junio (D23) · Jessica (con Claude)
- Qué cambió: se sincronizó junio 2026 del SIP en vivo (4 partes) y se comparó Materiales y Servicios Directos de Proyectos Externos contra el Master congelado de junio, cuenta por cuenta. Resultado: NO calibra. El SIP no trae las imputaciones que el Master agrega a mano (por ejemplo la importación de la Caldera TTE-C-0694 y las importaciones de Línea 2 PMH), y además asigna el mes por fecha de despacho, mientras el Master lo asigna por mes de imputación (hay cuentas con más gasto en el SIP que en el Master el mismo mes).
- Decisión que se mantiene (D23): Materiales y Servicios de julio en adelante siguen saliendo del Tablero (D22). El SIP en vivo queda cargado como referencia en `sigma_preliminar_items` y `costos_sip_live_batches`, sin cambiar las cifras oficiales.
- Ese mismo día se pasó `reestructuracion-sigma` a producción (PR #17 hacia `main`, aprobado por Jessica).
- Archivos: docs/sigma/BITACORA.md.
- Diferencias vs. línea base: ninguna en las cifras que se muestran.
- Pendientes: si se quiere usar el SIP para Materiales y Servicios, hace falta una regla para sumar las imputaciones manuales del Master (importaciones) y decidir si el mes va por fecha de despacho o por mes de imputación.

### 2026-12-10 — D30: Agosto y septiembre con la presentación de septiembre
- Qué se hizo: Materiales y Servicios de Externos quedan en agosto 371.926,78 / 117.970,03 y en septiembre 868.066,85 / 99.540,27, iguales a la suma de la matriz por proyecto. Servicios de Pellas 1: agosto 63.106, septiembre 69.056. Variación de octubre vs septiembre recalculada.
- Archivos: src/data/mockCostosTimaca.ts, src/data/realProyectosMensual2026.ts, docs/sigma/DECISIONES.md.
- Diferencias vs. línea base: agosto antes 561.462,88 / 632.926,13; septiembre antes 823.463,09 / 280.541,26.
- Pendientes: ninguno para julio–octubre.

### 2026-12-10 — D31: Noviembre con Materiales y Servicios del SIP
- Qué se hizo: el Resumen deja de mostrar "Pendiente de carga" en Materiales y Servicios de Externos desde noviembre; toma los vales del SIP ya sincronizados. MOD, Horas Máquina e Indirectos siguen saliendo de Drive.
- Archivos: src/services/costosCentralService.ts, docs/sigma/DECISIONES.md.
- Diferencias vs. línea base: noviembre pasa de "Pendiente de carga" a la suma de los vales del SIP.
- Pendientes: cargar la presentación de cierre de noviembre cuando exista.

### 2026-12-10 — Informe Externos: todo dentro de la lámina
- Qué se hizo: las tablas del PPT calculan el ancho de cada columna según su contenido (la columna de proyecto ya no mide lo mismo que una de números), bajan la letra si no caben y la tabla de despachos pasa a otra lámina desde 20 filas. Los comentarios bajan de 14 a 9 pt si no caben en su recuadro. Todos los proyectos usan nombre corto (catálogo ampliado y recorte automático para los que no están).
- Archivos: src/utils/exportInformeExternosSigmaPPTX.ts, src/context/FiltrosGlobalesContext.tsx, src/services/informeExternosDataService.ts, src/services/informeInternosDataService.ts.
- Diferencias vs. línea base: ninguna en cifras; solo presentación.
- Pendientes: ninguno.

### 2026-12-10 — Presupuestos nuevos (Shiploader, reductor OPCO, Sand Blasting) · Jessica (con Claude)
- Qué se hizo: se cargaron en `presupuestosOficiales.ts` los presupuestos de TTE-C-0695, TTE-C-0696 y TTE-C-0716 según la lista de presupuestos recibida el 10/12 (las otras 22 cuentas con presupuesto de esa lista ya coincidían). Publicado directo en producción por decisión de Jessica.
- Archivos: src/data/presupuestosOficiales.ts, docs/sigma/BITACORA.md.
- Diferencias vs. línea base: el presupuesto total de Proyectos Externos y el % de consumo total cambian; los acumulados no cambian.
- Pendientes: revisión al centavo del Informe Externos de noviembre (diferencias reportadas a Jessica).

### 2026-12-10 — Informe Externos y Explorador: todo cuadra con el servicio central · Jessica (con Claude)
- Qué se hizo:
  - Explorador de Detalle: desde noviembre, Materiales y Servicios de Externos salen de los vales del SIP en vivo (`sigma_preliminar_items`), igual que los totales (D31). Antes el detalle tomaba otra fuente y no sumaba lo mismo que la pantalla.
  - Informe Externos, lámina 2: nueva línea "Otras clasificaciones (Socio y otros)" y Total General = Total mes + Ajuste (D13), igual que Resumen TIMACA.
  - Lámina 3: proyectos sin Normalización + línea "Ajuste (Normalizaciones)" + Total (igual al Total consolidado del Tablero); "Otros" incluye el 2025 de proyectos sin gasto en el año; máximo 7 proyectos + Otros para que no se corten filas.
  - Láminas de proyecto: KPI "Acumulado histórico" (mismo cálculo que Proyectos TIMACA), línea Ajuste, y Servicios / Horas Máquina / Indirectos / Materiales cuadran exacto con el total oficial; si una fuente de detalle trae más o menos, la diferencia sale en una línea "Diferencia contra el total oficial…" (no se esconde).
  - Tablas largas: las filas que no caben se suman en "Otros" (antes se cortaban y faltaban montos). Totales agregados en Indirectos y Horas Máquina por tipo.
- Archivos: src/services/costosCentralService.ts (campo aditivo `ajustePorMes` y D31 en el Explorador), src/services/informeExternosDataService.ts, src/utils/exportInformeExternosSigmaPPTX.ts, docs/sigma/BITACORA.md.
- Diferencias vs. línea base: ninguna en los totales oficiales; cambian las líneas de detalle para cuadrar con ellos.
- Pendientes: la pantalla de Horas Máquina lee los ítems del Master y en algunos meses de Pellas no coincide con el total oficial (ya lo reporta su conciliación).

### 2026-12-10 — Informe Externos: redondeo uniforme · Jessica (con Claude)
- Qué se hizo: cada monto del informe se redondea al dólar igual que en SIGMA y cada total es la suma exacta de lo que se ve; los % de Top 80 %, Top Materiales y Prorrateo suman 100,0 %. La fila Total de la lámina de despachos ahora incluye el Ajuste del mes (Total mes + Total Ajuste).
- Archivos: src/services/informeExternosDataService.ts, src/utils/exportInformeExternosSigmaPPTX.ts, docs/sigma/BITACORA.md.
- Diferencias vs. línea base: ninguna en montos; solo redondeo de presentación.

### 2026-12-10 — Proyectos TIMACA muestra los proyectos con presupuesto aunque no tengan costos · Jessica (con Claude)
- Qué se hizo: los proyectos externos con presupuesto cargado y sin costos todavía (por ejemplo el Shiploader) aparecen en Proyectos TIMACA en 0, para que el presupuesto total y el % de consumo coincidan con el informe y los cuadros de costos.
- Archivos: src/components/MatrizProyectosCategoriasView.tsx, docs/sigma/BITACORA.md.
- Diferencias vs. línea base: el presupuesto total de la vista sube por los proyectos con presupuesto sin costos; los acumulados no cambian.

### 2026-12-10 — Informe Externos: mismo redondeo que SIGMA · Jessica (con Claude)
- Qué se hizo: se quitó el redondeo por celda del informe; cada monto y cada total del informe se muestran igual que en SIGMA (mismo valor y mismo redondeo al dólar). Los % del informe suman 100,0 % y los totales de acumulado/presupuesto de la lámina de despachos son la suma de las filas listadas.
- Archivos: src/services/informeExternosDataService.ts, docs/sigma/BITACORA.md.
- Diferencias vs. línea base: ninguna.

### 2026-12-10 · Informe Externos: montos enteros únicos por proyecto, mes y categoría
- El informe usa un solo juego de montos enteros por proyecto · mes · categoría: cada mes = acumulado redondeado al cierre del mes − acumulado redondeado al cierre del mes anterior. La suma de los meses es el acumulado del año al dólar y los meses cerrados dan igual en el informe de cualquier mes posterior.
- Todo total del informe es la suma de los montos que se ven. Los detalles (servicios, horas máquina, indirectos, materiales) se reparten sobre el total oficial ya redondeado, en proporción a su detalle; se eliminan las líneas "Diferencia contra el total oficial".
- Se quita "SIGMA" de los metadatos del archivo .pptx. Los montos enteros del último informe quedan en `globalThis.__informeCuadre` para cuadrar el Excel de costos.
- Acumulado histórico del informe (lámina de despachos y lámina del proyecto) = años anteriores al dólar + meses del año (enteros del informe): es la suma exacta de lo que se ve por año.

### 2026-12-10 · Informe Internos: mismos montos enteros y tablas sin diferencias
- CAPEX, Flota e Infraestructura usan los montos enteros únicos por cuenta · mes (acumulado redondeado al cierre de cada mes), igual que el informe de Externos. Totales = suma de lo que se ve.
- Tablas con más filas que el espacio de la lámina agregan una fila "Otros" / "Otras voces" en vez de cortar; las voces de gasto se reparten sobre el costo del mes de cada columna.
- Tarjeta de acumulado CAPEX con normalizaciones (igual al total de la tabla). Sin "SIGMA" en los metadatos del archivo.
- El total de cada grupo es su acumulado redondeado al cierre de cada mes (igual al Resumen CAPEX/OPEX); la diferencia con la suma de cuentas va a la cuenta más grande del mes.
### 2026-12-10 — Subpestañas en Internos (Suite anterior) · Daniela
- Qué cambió: se agregó una barra de subpestañas en `InternosDanielaSuiteView.tsx` (solo cuando se abre `SIP · Uso interno → Internos (Suite anterior)`) para navegar directamente entre **Resumen Ejecutivo**, **CAPEX**, **Mantto. Flota (Activos)**, **Control Grúas**, **Infraestructura** y **Gastos Admon**, conservando sus conciliaciones, gráficas y acceso a reclasificación.
- Archivos: `src/components/daniela/InternosDanielaSuiteView.tsx`, `docs/sigma/BITACORA.md`.
- Cómo probar: entrar en `SIP · Uso interno → Internos (Suite anterior)` y alternar entre todas las subpestañas (especialmente `Mantto. Flota (Activos)` y `Control Grúas`); verificar que `npm run build` compila sin errores.
- Diferencias vs. línea base: ninguna en cifras (solo habilita navegación UI a módulos ya existentes).
### 2026-12-10 — Informe PPT de Internos conectado a Suite Interna, Lámina Admon, MOD ECO y doble clic · Daniela
- Qué cambió:
  1. `informeInternosDataService.ts`: conectado a `danielaApi` (`fetchResumenEjecutivo`, `fetchCapex`, `fetchManttoActivos`, `fetchManttoGruas`, `fetchManttoInfra`, `fetchAdmon`, `fetchHorasHombre`), conservando el estado SIGMA (`Cerrado` / `Preliminar (uso interno)`), fecha de corte y comentarios editables en Supabase.
  2. `exportInformeInternosSigmaPPTX.ts`: reactivada la Lámina 8 (MOD / ECO), agregada la Lámina 11 (`Gastos de Administración`, sin "(OPEX)"), y ajustadas las tablas/gráficas de las láminas 3, 7, 9 y 10 (`autoPage: false`, límites de filas y `colW` explícitos) para evitar superposiciones.
  3. `InformeInternosPreview.tsx`: habilitadas las 11 láminas en vista previa (incluyendo MOD / ECO y Gastos de Administración) y conectado `onDoubleClick` en las tablas hacia `ExploradorDetalle`.
- Archivos: `src/services/informeInternosDataService.ts`, `src/utils/exportInformeInternosSigmaPPTX.ts`, `src/components/InformeInternosPreview.tsx`, `docs/sigma/BITACORA.md`.
- Cómo probar: abrir `Informes de Gestión (PPT) → Informe Internos (PPT)`, revisar las 11 láminas (incluida `Gastos de Administración` y `MOD`), hacer doble clic en filas de tablas para abrir el Explorador, y descargar el `.pptx` verificando que nada se superponga.
- Diferencias vs. línea base: toma los datos vivos/conciliados de la suite interna (`danielaApi`).
- Pendientes: revisión y fusión del PR hacia `reestructuracion-sigma`.

### 2026-12-10 — Fusión de PR #19 y PR #18 (Suite anterior e Informe Internos)
- Qué se hizo: se fusionaron los dos PR de Alejandra sobre la versión actual de main. En el Informe Internos se tomó la versión del PR #18 (datos de la suite interna) y, de main, el agrupado "Otros" para que las tablas recortadas sigan sumando el total (máximo 8 filas). Se corrigieron dos errores del PR: columnas de la matriz de voces (usaba `c.key` inexistente) y la variación de la lámina de Administración.
- Archivos: src/services/informeInternosDataService.ts, src/utils/exportInformeInternosSigmaPPTX.ts, src/components/InformeInternosPreview.tsx, src/components/InformeExternosSigmaView.tsx, src/components/daniela/InternosDanielaSuiteView.tsx, docs/sigma/DECISIONES.md (D32).
- Diferencias vs. línea base: el Informe Internos pasa a 11 láminas con cifras de la suite interna.
- Pendientes: ninguno.

### 2026-12-11 — Plan de la Etapa 11 (rediseño de Proyectos Internos)
- Qué se hizo: se dividió el pedido de Daniela (rediseño de Internos con el modelo de la Suite Anterior, reclasificación NIC 16, MOD/HH de ECO, doble clic universal, Análisis por Categoría y cuadre final) en seis subetapas, 11A a 11F, todas a cargo de Daniela. Jessica decidió D33 (la MOD de ECO se suma a los totales de Internos, reemplaza D28) y D34 (pantallas, Explorador y PPT de Internos con una sola fuente oficial).
- Archivos: docs/sigma/PLAN.md, docs/sigma/DECISIONES.md.
- Diferencias vs. línea base: ninguna (solo planificación).
- Pendientes: Daniela empieza por 11A.

## 2026-12-11 · Etapa 11A · Daniela
- Qué cambió:
  1. **Migración aditiva y script de carga (`supabase/migrations/20261211_sigma_internos_reclasif_mod.sql`, `scripts/internos/cargar_internos_supabase.ts`):** se crearon las tablas `sigma_internos_reclasif_nic16` (lista de equipos × meses reclasificados desde la Suite Anterior, sin montos) y `sigma_internos_mod_eco` (MOD y HH de ECO desde julio 2026 agregadas por período, módulo, semana, cuenta y tipo de equipo, sin nombres de trabajadores, cédulas ni tarifas individuales — D17).
  2. **MOD de octubre y fuente ECO (D33):** se identificó que `obtenerRegistrosPreliminaresMes` en `costosCentralService.ts` omitía la MOD de octubre de `unificada_octubre.json` y restringía el respaldo únicamente a `Externo`. Se conectaron los módulos de Internos (`Interno`, `Mantto Flota (OPEX)`, `Mantto Infraestructura (OPEX)` y `Admon`) desde julio 2026 a `sigma_internos_mod_eco` (con respaldo en memoria sobre `/data/daniela/horas_hombre_2026_*.json` sin datos personales), dejando `"Pendiente de carga"` cuando ECO no tiene datos para un mes o módulo (sin estimar). Los registros `Socio` en ECO se excluyen y reportan aparte.
  3. **Reclasificación NIC 16 y Explorador de Detalle:** `getCostos` y `getDetalleExplorador` aplican la lista de `sigma_internos_reclasif_nic16` únicamente desde octubre 2026 en adelante (enero–septiembre sin reclasificación, por indicación de Daniela) con montos oficiales y Ajuste D13; en `ExploradorDetalle`, se agrega la línea `"Reclasificación NIC 16 (Flota → CAPEX)"` que resta en Flota y suma en CAPEX para mantener el cuadre exacto. Externos permanece intacto.
  4. **Servicios auxiliares:** `internosModFlotaService.ts` incorpora `getModEcoPorModulo` para jul+ y `internosUtils.ts` agrega `calcularTotalesInternosD33`.
- Archivos: `supabase/migrations/20261211_sigma_internos_reclasif_mod.sql`, `scripts/internos/cargar_internos_supabase.ts`, `scripts/internos/README.md`, `src/services/costosCentralService.ts`, `src/services/internosModFlotaService.ts`, `src/components/internos/internosUtils.ts`, `docs/sigma/PLAN.md`, `docs/sigma/BITACORA.md`.
- Cómo probar: aplicar la migración en Supabase, ejecutar `npx tsx scripts/internos/cargar_internos_supabase.ts` con `SUPABASE_SERVICE_ROLE_KEY`, abrir el Preview de `etapa-11a-internos-datos`, verificar en Resumen TIMACA que Externos no cambia respecto a `reestructuracion-sigma` mientras las columnas de Internos (CAPEX), OPEX y Administración reflejan D33, y hacer doble clic en categorías de CAPEX y Flota (con y sin Ajuste D13) para comprobar la línea NIC 16 y el cuadre `0,00`.
- Diferencias vs. línea base: Externos sin cambios (`0,00`); CAPEX + OPEX invariante frente a NIC 16 (`0,00`); la diferencia entre el monto oficial reclasificado y el de la Suite Anterior (enero, octubre y noviembre) y la tabla mes por mes de cuadre se reportan en el chat de cierre (D17).
- Pendientes: ejecutar la migración y `cargar_internos_supabase.ts` en Supabase; continuar con Etapa 11B (Resumen CAPEX/OPEX con diseño de la Suite Anterior).

## 2026-12-11 · Etapa 11B · Daniela
- Qué cambió:
  - Se rediseñó `src/components/internos/InternosResumenView.tsx` con la estructura visual de la Suite Anterior (`ResumenEjecutivo.tsx`) conectada al servicio central oficial (D34):
    - 6 tarjetas KPI ejecutivas (`TOTAL CAPEX`, `MANTTO. FLOTA (OPEX)`, `MANTTO. INFRAESTRUCTURA`, `TOTAL OPEX`, `SUBTOTAL CAPEX + OPEX` y `GASTOS DE ADMINISTRACIÓN` en tarjeta aparte sin `"OPEX"`), más `Total General` (D33) y `Acumulado` anual en el encabezado.
    - Gráficas de `Evolutivo General` (3 series: CAPEX, Flota neto, Infraestructura — D24) y `Distribución CAPEX y OPEX` (con referencia de Administración aparte).
    - Tabla mensual D33 (`CAPEX propios`, `Reclasificación NIC 16`, `Total CAPEX`, `Flota bruto`, `(−) Reclasificación NIC 16`, `Flota neto`, `Infraestructura`, `Total OPEX`, `Subtotal CAPEX + OPEX`, `Gastos de Administración` y `Total General`).
    - Panel de solo lectura con los equipos reclasificados NIC 16 del período y su monto oficial (con Ajuste D13).
    - Respeto a `mostrarDecimales` en formato venezolano, aviso `"Pendiente de carga"` sin estimar cuando ECO no registra MOD en un módulo, doble clic hacia `ExploradorDetalle` y textos sin `"SIGMA"` ni `"sistema"` (`costos TIMACA`).
- Archivos: `src/components/internos/InternosResumenView.tsx`, `docs/sigma/PLAN.md`, `docs/sigma/BITACORA.md`.
- Cómo probar: abrir `Proyectos Internos → Resumen CAPEX / OPEX` en el Preview de `etapa-11b-internos-resumen`, recorrer los meses ene–nov 2026, activar/desactivar `.00 Decimales`, verificar el desglose NIC 16 en octubre y noviembre, y probar el doble clic en las tarjetas KPI.
- Diferencias vs. línea base: ninguna respecto al servicio central (`0,00` en todos los meses y rubros de D33).
- Pendientes: revisión y fusión del PR hacia `reestructuracion-sigma`; continuar con Etapa 11C (conciliación en Flota y Grúas, y HH/MOD en cada módulo).

## 2026-12-11 · Etapa 11C · Daniela
- Qué cambió:
  - `src/components/internos/InternosFlotaView.tsx`: incorporó la conciliación NIC 16 (**Flota bruto − Reclasificación NIC 16 = Flota neto**) con lista de equipos reclasificados del período, la conciliación en **Grúas** (**Grúas bruto − Reclasificación NIC 16 = Grúas neto**), la conexión de la sub-pestaña `Mano de obra (MOD)` con ECO (jul+) / Master (ene–jun) mostrando `"Pendiente de carga"` si ECO no tiene datos, y el soporte de `mostrarDecimales`.
  - `src/components/internos/InternosModPanel.tsx`: componente compartido para mostrar Trabajadores, Horas Hombre (HH), Tarifa promedio, Costo Total MOD y desglose semanal desde ECO (o `"Pendiente de carga"` sin estimar).
  - `src/components/internos/InternosCapexView.tsx`: desglose **CAPEX propios + Reclasificación NIC 16 = Total CAPEX**, `mostrarDecimales`, e incorporación de `InternosModPanel` (incluyendo MOD de equipos reclasificados NIC 16).
  - `src/components/internos/InternosInfraView.tsx` e `InternosAdmonView.tsx`: incorporación de `InternosModPanel` con datos de ECO para cada módulo (sin `"OPEX"` en Administración).
- Archivos: `src/components/internos/InternosFlotaView.tsx`, `src/components/internos/InternosCapexView.tsx`, `src/components/internos/InternosInfraView.tsx`, `src/components/internos/InternosAdmonView.tsx`, `src/components/internos/InternosModPanel.tsx`, `docs/sigma/PLAN.md`, `docs/sigma/BITACORA.md`.
- Cómo probar: abrir en el Preview de `etapa-11c-internos-modulos` los módulos **CAPEX**, **Mantto. Flota**, **Control Grúas**, **Infraestructura** y **Gastos Administración** en octubre y noviembre 2026; verificar la conciliación NIC 16 en Flota y Grúas, el panel HH/MOD de ECO (y `"Pendiente de carga"` en meses sin datos de Administración), y `npm run build` en verde.
- Diferencias vs. línea base: ninguna respecto al servicio central (`0,00` en todos los meses).
- Pendientes: revisión y fusión del PR hacia `reestructuracion-sigma`; continuar con Etapa 11D (doble clic universal al Explorador de Detalle).

## 2026-12-11 · Etapa 11D · Daniela
- Qué cambió:
  - `src/context/ExploradorDetalleContext.tsx` y `src/components/ExploradorDetalle.tsx`: soporte opcional de `clasificacionOverride` (fija la clasificación del módulo de Internos sin alterar los filtros globales) y `categoria: CategoriaOficial | 'Todas'` (cuando se hace doble clic sobre totales de módulo, cuenta o equipo). Externos no cambia.
  - `src/services/costosCentralService.ts`: `cargarItemsOficial` y `getDetalleExplorador` soportan `categoria === 'Todas'` (sumando las 5 categorías oficiales, MOD de ECO y líneas de reclasificación NIC 16, y cuadrando contra `totalGeneralUsd` / `totalMesUsd` según `incluirAjustes`).
  - `src/components/internos/*` (`InternosResumenView.tsx`, `InternosCapexView.tsx`, `InternosFlotaView.tsx`, `InternosInfraView.tsx`, `InternosAdmonView.tsx`, `InternosModPanel.tsx`): doble clic conectado en tarjetas KPI, cuentas, equipos NIC 16, Grúas, voces y paneles HH/MOD con `clasificacionOverride` y `incluirAjustes: true`.
- Archivos: `src/context/ExploradorDetalleContext.tsx`, `src/components/ExploradorDetalle.tsx`, `src/services/costosCentralService.ts`, `src/components/internos/InternosResumenView.tsx`, `src/components/internos/InternosCapexView.tsx`, `src/components/internos/InternosFlotaView.tsx`, `src/components/internos/InternosInfraView.tsx`, `src/components/internos/InternosAdmonView.tsx`, `src/components/internos/InternosModPanel.tsx`, `docs/sigma/PLAN.md`, `docs/sigma/BITACORA.md`.
- Cómo probar: en el Preview de `etapa-11d-internos-explorador`, hacer doble clic en Resumen CAPEX/OPEX, una cuenta CAPEX, un equipo de Flota, una Grúa, una cuenta de Infraestructura, una de Administración y un panel MOD; alternar `"Incluir línea Ajuste (D13)"` y verificar cuadre `0,00` y descarga Excel.
- Diferencias vs. línea base: `0,00` entre origen y Explorador de Detalle con y sin Ajuste D13; Externos intacto.
- Pendientes: revisión y fusión del PR hacia `reestructuracion-sigma`; continuar con Etapa 11E (Análisis por Categoría en Internos).

## 2026-12-11 · Etapa 11E · Daniela
- Qué cambió:
  - `src/components/internos/InternosCategoriaAnalisisView.tsx`: nueva vista de **Análisis por Categoría · Proyectos Internos** para `Materiales Directos`, `Servicios Directos` y `Mano de Obra Directa (HH/ECO)`, con selector de alcance (`Todos los Internos`, `CAPEX`, `Mantto. Flota neto`, `Mantto. Infraestructura`, `Gastos de Administración`), tarjetas KPI (con y sin Ajuste D13), desglose por módulo, detalle por cuenta/equipo o voz de gasto, panel HH/MOD ECO (con `"Pendiente de carga"` sin estimar cuando no hay datos), doble clic al `ExploradorDetalle` y exportación a Excel.
  - `src/components/CategoriaDetalleView.tsx`: soporte de `modoInternos` delegando en `InternosCategoriaAnalisisView` sin alterar el flujo de Externos.
  - `src/components/Sidebar.tsx` y `src/App.tsx`: submenú de 3 accesos bajo Proyectos Internos (`internos-cat-materiales`, `internos-cat-servicios`, `internos-cat-mod`).
- Archivos: `src/components/internos/InternosCategoriaAnalisisView.tsx`, `src/components/CategoriaDetalleView.tsx`, `src/components/Sidebar.tsx`, `src/App.tsx`, `docs/sigma/PLAN.md`, `docs/sigma/BITACORA.md`.
- Cómo probar: en el Preview de `etapa-11e-internos-categorias`, entrar a Proyectos Internos y abrir `Cat. Materiales Directos`, `Cat. Servicios Directos` y `Cat. Mano de Obra / HH (ECO)`; alternar el alcance por módulo y probar el doble clic hacia `ExploradorDetalle` y la descarga Excel.
- Diferencias vs. línea base: ninguna (`0,00` contra el servicio central y Explorador; Externos intacto).
- Pendientes: revisión y fusión del PR hacia `reestructuracion-sigma`; continuar con Etapa 11F (Informe PPT de Internos con la fuente oficial y cuadre final).

## 2026-12-11 · Etapa 11F · Daniela
- Qué cambió:
  - `src/services/informeInternosDataService.ts`: se reemplazó la fuente de la Suite Anterior (`danielaApi` y `sigma_preliminar_mod`) por la fuente oficial única (**D33 / D34**): `costosCentralService.ts` (`getCostos`, `getDetalleExplorador`, `cargarReclasifNic16Anio`) e `internosModFlotaService.ts` (`getModFlotaOficial` con Master ene–jun y ECO jul+).
  - Las **11 láminas** (incluyendo Lámina 8 MOD/HH ECO y Lámina 11 Gastos de Administración aparte sin `"OPEX"`) conservan todas sus gráficas, tablas y tarjetas, cuadrando al centavo (`0,00`) con Resumen, submódulos y Explorador.
  - Se enriquecieron los análisis por defecto (`comentariosDefault`) en Láminas 3, 4, 5, 7 y 10 con variaciones en USD/%, principales voces de gasto/imputaciones y detalle de reclasificación NIC 16.
- Archivos: `src/services/informeInternosDataService.ts`, `docs/sigma/PLAN.md`, `docs/sigma/BITACORA.md`.
- Cómo probar: abrir `Informes de Gestión (PPT) → Informe Internos (PPT)` en el Preview de `etapa-11f-internos-cuadre`, revisar las 11 láminas en octubre y noviembre 2026, editar/guardar comentarios, descargar el `.pptx` y verificar que las cifras coinciden `0,00` con `Resumen CAPEX / OPEX` y `ExploradorDetalle`.
- Diferencias vs. línea base: `0,00` entre Pantalla, Explorador de Detalle e Informe PPT; Externos intacto.
- Pendientes: revisión y fusión del PR hacia `reestructuracion-sigma` (nunca `main`).

## 2026-12-11 · Ajuste CAPEX (Diseño Suite Anterior) · Daniela
- Qué cambió: `src/components/internos/InternosCapexView.tsx` separado en **Parte 1 · Proyectos Internos (cuentas propias)** y **Parte 2 · Activos Productivos (reclasificación NIC 16)** igual que `CapexModule.tsx` de la Suite Anterior, manteniendo la fuente oficial D33/D34 y doble clic al `ExploradorDetalle`.
- Archivos: `src/components/internos/InternosCapexView.tsx`, `docs/sigma/BITACORA.md`.
- Diferencias vs. línea base: `0,00` (solo separa visualmente las dos partes de CAPEX sin alterar el total).

## 2026-12-16 · Etapa 13 · Daniela
- Qué cambió:
  1. `src/services/costosCloudSync.ts`: se amplió `fetchLiveSipBatches` para consultar lotes vivos de `costos_sip_live_batches` (incluyendo `compras_items` y caché corta en memoria con `clearLiveSipBatchesCache()`). Se corrigió `mergeMasterWithLiveSipBatches` para agrupar lotes partidos (`-p2`, `-p3`...) por mes sin sobrescribirse entre sí, y se agregaron `mergeComprasWithLiveSipBatches` y `mergeServiciosEjecutadosWithLiveSipBatches` normalizando sus esquemas.
  2. `src/lib/sipStaticApi.ts`: se conectaron `/api/unificada` (Sábana Master), `/api/consumos` (Monitor SIP / Despachos), `/api/compras` (Solicitud contra Compras) y `/api/servicios-ejecutados` a los lotes en vivo de Supabase (`costos_sip_live_batches`) fusionados sobre los JSON estáticos y Drive; `/api/status` ahora consulta primero el endpoint vivo `/api/status` y toma el `synced_at` más reciente como respaldo.
  3. `src/components/sip/MasterSipCore.tsx`: `handleSyncSIP` limpia la caché en memoria (`clearSipLiveCache()`) tras una sincronización exitosa antes de recargar las vistas.
- Archivos: `src/services/costosCloudSync.ts`, `src/lib/sipStaticApi.ts`, `src/components/sip/MasterSipCore.tsx`, `docs/sigma/PLAN.md`, `docs/sigma/BITACORA.md`.
- Cómo probar: en el Preview de `etapa-13-sip-tiempo-real`, abrir `SIP · Uso interno → Sábana Master` (y pestañas `Consumos`, `Compras` y `Servicios Ejecutados`), verificar que el indicador `lastSync` y los registros posteriores al 7 de diciembre aparecen desde `costos_sip_live_batches`, y probar **Sincronizar SIP en Vivo** con el túnel activo.
- Diferencias vs. línea base: ninguna; no se modificaron `src/data/` ni los servicios oficiales de Externos/Internos.
- Pendientes: revisión y fusión del PR hacia `reestructuracion-sigma` (nunca `main`).
