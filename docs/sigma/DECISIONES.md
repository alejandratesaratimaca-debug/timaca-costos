# DECISIONES · Reestructuración SIGMA

Copia viva de §2 de `CONTEXTO.md`. Las decisiones aprobadas no se cambian sin acuerdo de las tres. Cuando una pendiente se resuelva, pásala a "Aprobadas" con fecha y quién la decidió.

## Aprobadas
| ID | Decisión | Fecha |
|---|---|---|
| D1 | El menú sigue la estructura de la pizarra (CONTEXTO §3). Lo que hoy es SIP (Sábana Master, Cuentas Auxiliares, Consumos, Compras OC, Servicios, Correcciones) es solo para uso de las analistas. | 2026-12-09 |
| D2 | "Matriz Proyectos & Categorías" pasa a llamarse **"Proyectos TIMACA"**. | 2026-12-09 |
| D3 | **MOD = monto pagado en el mes** (según la fecha de pago de la nómina) en todo el sistema. El devengo 30/31 se conserva en SIP · Uso interno. Se muestra la conciliación devengado vs. pagado. | 2026-12-09 |
| D4 | En Costos Indirectos se ve primero el **Total General TIMACA** con los % y montos prorrateados; después, el detalle por categoría. | 2026-12-09 |
| D5 | Precios SIP: un precio es "Actualizado" si difiere ≤ 1 % de la última OC (configurable). La "última OC" es la de fecha de emisión más reciente. | 2026-12-09 |
| D6 | "Variación importante": \|variación\| ≥ 50 % y \|diferencia\| ≥ 2.000 USD (configurables). | 2026-12-09 |
| D7 | Formato venezolano de números en todo el sistema y en los informes. | 2026-12-09 |
| D8 | Los informes PPT replican las plantillas de junio 2026. | 2026-12-09 |
| D9 | El histórico (2024, 2025 y enero a junio de 2026) se carga desde `datos_fuente/Master_Unificado_Junio_2026.xlsx`, hoja `Unificada`, junto con los presupuestos de cada proyecto. El archivo es solo local y no se sube (ver `FUENTE_MASTER.md`). | 2026-12-09 |
| D10 | El repositorio es público: las plantillas PPT y las capturas quedan solo en local (`.gitignore`). | 2026-12-09 |
| D11 | **Fuente oficial:** de 2024 a junio de 2026, la cifra oficial es la del **Master Unificado** (`datos_fuente/Master_Unificado_Junio_2026.xlsx`), porque es la versión que aprobó la gerencia. Los demás datos de SIGMA (tablas del Tablero y de la Matriz, ficha por vales SIP, sábana, consumos y compras) son **de uso interno de las analistas**. Resuelve P7. Decidido por Jessica. | 2026-12-09 |
| D12 | La validación de junio 2026 se hace contra el Master **ya conciliado con la presentación de junio** (ver D16). Resuelve P6. | 2026-12-09 |
| D13 | **Normalizaciones:** se muestran como una línea **"Ajuste"** aparte, sumada al total, como en los informes ("Total mes" + "Total Ajuste" = "Total"). Resuelve P8. | 2026-12-09 |
| D14 | **De julio de 2026 en adelante:** un mes pasa a **Cerrado** cuando se carga su Master aprobado por la gerencia. Mientras tanto, SIGMA lo muestra como **Preliminar (uso interno)**. Resuelve P9 y define P3: la fecha de cierre es la de carga del Master aprobado. | 2026-12-09 |
| D15 | **MOD = pagado (D3) solo de julio de 2026 en adelante.** Hasta junio manda la MOD del Master. Resuelve P10. | 2026-12-09 |
| D16 | El Master debe **cuadrar con la presentación de junio** (enero a junio de 2026). Se usan solo la presentación y el Master. Los ajustes por mes, cuenta y categoría están en `datos_fuente/AJUSTES_CONCILIACION_2026_ENE_JUN.csv` (solo local). Junio: reparto aprobado por el equipo. Enero a mayo: mismo método, aprobado. | 2026-12-09 |
| D17 | **Las cifras no se suben al repositorio** (es público). Viven en `datos_fuente/` de cada PC: `LINEA_BASE.md`, los Excel de conciliación y el CSV de ajustes. | 2026-12-09 |
| D18 | **Prorrateo de Costos Indirectos:** desde julio de 2026, la base es la **MOD pagada** del mes (el archivo de nómina pagada está en Drive). Hasta junio se mantiene lo del Master (D11). Resuelve P1. | 2026-12-09 |
| D19 | Sincronizar un precio SIP con la última OC **no recalcula meses cerrados**. Resuelve P2. | 2026-12-09 |
| D20 | **Rol Gerencia:** lo tienen las 3 usuarias (Alejandra, Daniela y Jessica) para ver el sistema como la gerencia, sin perder su rol actual de edición. Resuelve P4. | 2026-12-09 |
| D21 | **Proyectos detallados en el informe de Externos:** rotan cada mes. Se detallan los proyectos **activos (con imputación) en el mes** del informe. Resuelve P5. | 2026-12-09 |
| D22 | **Julio a octubre de 2026 (preliminares), Externos:** mientras no se cargue la información completa de Drive, el sistema muestra las cifras del Tablero actual (`TABLA_PPT_DISTRIBUCION_2026`), marcadas "Preliminar (uso interno)". La información completa de julio a noviembre está en Google Drive y se incorpora en la Etapa 2B. | 2026-12-09 |
| D23 | **Regla fija (2024–junio 2026) y transición de Drive/SIP (julio 2026+):** (1) De 2024 a junio de 2026 rige exclusivamente el Master congelado (`sigma_oficial_*`); ningún proceso de Drive/SIP escribe ni modifica esas tablas e ignora registros ≤ junio 2026 (solo deja alerta informativa). (2) Desde julio de 2026 en adelante, **MOD (pagada D15), Horas Máquina y Costos Indirectos (prorrateo sobre MOD pagada D18)** salen de `sigma_preliminar_*` (Drive) para cualquier mes cargado, reemplazando D22 en esas 3 categorías. (3) **Materiales Directos y Servicios Directos** conservan D22 (Tablero jul–oct; nov+ "Pendiente de carga") hasta completar la calibración por registro del SIP en vivo (`costos_sip_live_batches`) contra junio. | 2026-12-09 |
| D24 | **Definiciones CAPEX / OPEX (Proyectos Internos, plantilla de junio):** CAPEX incluye Activos Productivos; Mantto. Flota incluye la MOD de equipos móviles; Total OPEX = Mantto. Flota + Mantto. Infraestructura; Gastos de Administración tiene su propia pantalla, pero no entra en Total OPEX ni en el Total del mes del Resumen CAPEX/OPEX; el evolutivo general lleva las 3 series (CAPEX, Flota, Infraestructura). Decidido por Jessica y aprobado por el equipo. | 2026-12-09 |
| D25 | **Horas Máquina de Briquetas, PMH y Macagua/Tocoma:** todavía no se suministran. Se muestran en 0 hasta que lleguen sus archivos y no generan alerta de zona faltante. Hoy solo Pellas tiene HM en Drive. Decidido por Jessica. | 2026-12-09 |
| D26 | **Asignación de semana en MOD sin columna de fecha de pago:** los archivos de nómina semanal no traen columna de fecha de pago; la semana y el mes de pago se asignan por la columna `"Fecha Hasta"`. | 2026-12-09 |
| D27 | **MOD por mes calendario (reemplaza a D26 desde julio 2026):** cada mes lleva solo lo trabajado del día 1 al 30 o 31. Cada semana de nómina se reparte entre los meses que toca según sus días (Fecha Desde → Fecha Hasta); ej. la semana del 29-oct al 4-nov va 3/7 a octubre y 4/7 a noviembre. Si una fila no trae Fecha Desde se usa la de su hoja, y si tampoco hay, la semana va completa al mes de la Fecha Hasta (D26). La parte de una semana que cae en junio o antes no se carga (Master congelado, D23). Costos Indirectos sigue D18 usando esta MOD como base. | 2026-12-09 |
| D28 | **Proyectos Internos no lleva Mano de Obra:** no existe MOD de Internos (tampoco de equipos móviles de Flota), así que no se carga ni se estima. Mantto. Flota (OPEX) = Materiales + Servicios Directos. Se quita del Informe de Internos la lámina "Mantto. Equipos Móviles – OPEX: Mano de Obra Directa" (queda de 9 láminas). Reemplaza la parte de D24 que decía que Flota incluye la MOD de equipos móviles. | 2026-12-09 |
| D29 | **Octubre 2026, Materiales y Servicios de Externos:** el total oficial de cada categoría es la suma de la matriz por proyecto de la presentación de cierre (lámina 2), no el cuadro por categoría de la lámina 1 (que tenía una partida movida entre Materiales y Servicios sin identificar). El total del mes no cambia. En el Explorador, cada proyecto muestra el monto de la presentación; la diferencia con los vales del SIP va dentro del proyecto como "Corrección de imputación (cierre)". | 2026-12-10 |
| D30 | **Agosto y septiembre 2026, Materiales y Servicios de Externos:** el oficial es la presentación de septiembre (Lámina 1), que coincide con la matriz por proyecto. Agosto: Materiales 371.927, Servicios 117.970. Septiembre: Materiales 868.067, Servicios 99.540. Único ajuste a la matriz: Servicios de Pellas 1 (TTE-C-0706) = 63.106 en agosto y 69.056 en septiembre, como en la Lámina 6. Se descartó el PDF de agosto (506.924 / 81.585) porque no cuadra por proyecto con lo presentado después. Las categorías cuadran exacto, sin línea adicional en el Explorador. Decisión de Jessica. | 2026-12-10 |
| D31 | **Noviembre 2026 en adelante, Materiales y Servicios de Externos:** mientras no llegue la presentación de cierre del mes, salen del SIP en vivo (vales sincronizados en `sigma_preliminar_items`) y se muestran como Preliminar. Cuando llegue el cierre, se cargan los montos de la presentación por proyecto, igual que D29/D30. Pedido de Jessica. | 2026-12-10 |
| D32 | **Informe Internos:** se reactiva la lámina de MOD con los datos de ECO (horas hombre) y se agrega la lámina de Gastos de Administración, sin la palabra OPEX. El informe queda en 11 láminas y toma sus cifras de la suite interna (Resumen, CAPEX, Flota, Grúas, Infraestructura, Admon). Reemplaza la parte de D28 que quitaba la lámina 8. Pedido de Jessica (PR #18). | 2026-12-10 |

## Pendientes: preguntar antes de implementar
| ID | Pregunta | Respuesta |
|---|---|---|
| P1 | ~~Base del prorrateo de Costos Indirectos~~ | Resuelta por D18 |
| P2 | ~~¿La sincronización de precios SIP recalcula meses cerrados?~~ | Resuelta por D19 |
| P3 | ~~Fecha de cierre por mes~~ | Definida por D14 |
| P4 | ~~Usuarios con rol Gerencia~~ | Resuelta por D20 |
| P5 | ~~Proyectos que se detallan en el informe de Externos~~ | Resuelta por D21 |
| P6 | ~~¿Contra qué se valida junio?~~ | Resuelta por D12 |
| P7 | ~~Fuente oficial de los totales de Externos~~ | Resuelta por D11 |
| P8 | ~~Normalizaciones~~ | Resuelta por D13 |
| P9 | ~~Cifra oficial desde julio~~ | Resuelta por D14 |
| P10 | ~~Alcance de D3 frente a D11~~ | Resuelta por D15 |
| P11 | ~~Aprobar la conciliación y extenderla a enero–mayo~~ | Resuelta por D16 |
