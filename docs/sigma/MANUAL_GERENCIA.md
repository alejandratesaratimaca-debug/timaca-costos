# Manual de Uso para Gerencia · SIGMA (Costos TIMACA)

Guía rápida de consulta para el perfil **Gerencia** en **SIGMA** (*Sistema de Gestión y Auditoría de Costos TIMACA*).

---

## 1. Alcance del perfil Gerencia

El perfil **Gerencia** es de **solo lectura** y concentra únicamente las vistas ejecutivas y de seguimiento:

1. **Resumen TIMACA**
2. **Proyectos Externos**
3. **Proyectos Internos**
4. **Informes de Gestión (PPT)**

Las herramientas operativas y de carga de las analistas (**SIP · Uso interno**, importaciones y gestión de usuarios) permanecen ocultas para mantener una navegación limpia y sin riesgo de cambios accidentales.

> **Nota para usuarias con rol Administrador (o permiso «Ver como Gerencia»):** en la barra superior aparece el botón **Ver como Gerencia**, que permite previsualizar el sistema exactamente como lo ve la gerencia sin perder el rol de edición. Para regresar a la vista normal basta pulsar **Volver a mi rol** en la barra superior o en el aviso superior.

---

## 2. Acceso y barra de filtros globales

Al iniciar sesión con su correo corporativo y contraseña, SIGMA abre en la vista gerencial. En la parte superior de todas las pantallas de costos se encuentra la **barra de filtros globales**:

- **Año y Período:** permite consultar un **Mes** específico, el **Acumulado anual** (enero hasta el mes de corte) o un **Rango personalizado**.
- **Clasificación y Proyecto:** permite filtrar por tipo de proyecto o seleccionar uno o varios proyectos por código o nombre.
- **Persistencia:** los filtros se conservan automáticamente al cambiar entre módulos y quedan reflejados en la dirección del navegador (puede copiar el enlace para compartir exactamente la misma vista).
- **Limpiar filtros:** restablece la selección activa con un solo clic.
- **Formato de números y `.00 Decimales`:** todas las cifras usan formato venezolano (miles con punto y decimales con coma, ej. `1.234.567` y `65,4 %`). El botón **`.00 Decimales`** permite mostrar u ocultar los centavos en toda la pantalla.

---

## 3. Cómo interpretar los estados de la información

Cada pantalla muestra una etiqueta clara junto al período seleccionado:

| Etiqueta | Significado |
|---|---|
| **Cerrado · Master Oficial** | Mes cerrado con cifras aprobadas por la gerencia. Cuando existen normalizaciones, se muestran en una línea **Ajuste** aparte y sumada al total. |
| **Preliminar (uso interno)** | Mes en curso o previo al cierre oficial, alimentado desde las fuentes operativas vigentes (Drive y SIP). |
| **Pendiente de carga** | Mes todavía sin información cargada en el sistema (no se muestra como cero para evitar interpretaciones erróneas). |
| **Información no disponible** | Dato puntual no presente en la fuente para ese cruce específico. |

---

## 4. Recorrido por las cuatro secciones

### 4.1 Resumen TIMACA
Pantalla principal consolidada de toda la empresa:
- **5 indicadores clave (KPIs):** Costo Total TIMACA, Proyectos Externos, Proyectos Internos (CAPEX), Mantenimiento OPEX (Flota + Infraestructura) y Gastos de Administración, con participación porcentual y variación respecto al período anterior.
- **Evolución mensual** apilable por clasificación y **distribución por las 5 categorías** de costo.
- **Tabla resumen anual** por tipo de costo (incluyendo año anterior, ajustes y meses del año).
- **Panel de Alertas:** resalta variaciones relevantes, proyectos con consumo superior al `100 %` de su presupuesto histórico y avisos de control.

### 4.2 Proyectos Externos
- **Tablero Ejecutivo:** 6 KPIs (Materiales Directos, Servicios Directos, Mano de Obra Directa, Horas Máquina, Costos Indirectos y Total Consolidado), evolución mensual, ranking y **Top 80 %** de proyectos y voces de gasto. Al hacer doble clic en **Total Consolidado** se despliega la tabla dinámica `Proyecto × 5 categorías`.
- **Proyectos TIMACA:** listado general ordenado de mayor a menor con histórico, presupuesto, acumulado histórico, ejecutado del período y `% Consumo` (resaltado en rojo cuando supera el `100 %`; proyectos culminados en gris). Con doble clic sobre una fila se abre la **Ficha del Proyecto**.
- **Análisis por Categoría:**
  - **Materiales Directos y Servicios Directos:** desglose por voces de gasto e ítems ordenados de mayor a menor.
  - **Mano de Obra (MOD):** muestra el monto pagado del mes y acumulado del año por proyecto, la conciliación devengado vs. pagado y el desglose semanal con doble clic. *(Por resguardo de datos personales, el detalle individual por trabajador permanece únicamente en los archivos internos de nómina).*
  - **Horas Máquina:** consolidado por equipo, tipo de equipo, zona y proyecto, con validación de horas por tarifa.
  - **Costos Indirectos:** vista principal de **Total General TIMACA** con la tabla de prorrateo por cuenta auxiliar (suma `100 %`) y segunda vista por rubros contables.

### 4.3 Proyectos Internos
- **Resumen CAPEX / OPEX:** tarjetas ejecutivas y evolución de tres series (CAPEX, Mantenimiento de Flota y Mantenimiento de Infraestructura). **Total OPEX** agrupa Flota e Infraestructura; **Gastos de Administración** se consulta en su propia pantalla sin sumarse al Total OPEX.
- **CAPEX:** evolución, proyectos (incluidos Activos Productivos) y principales voces de gasto.
- **Mantenimiento de Flota (OPEX) y Control de Grúas:** seguimiento por grupo de equipos, Top 10 equipos por costo, materiales/servicios y MOD de equipos móviles.
- **Mantenimiento de Infraestructura y Gastos de Administración:** evolución mensual, cuentas auxiliares y conceptos principales.

### 4.4 Informes de Gestión (PPT)
Permite consultar y descargar las presentaciones ejecutivas en formato PowerPoint editable (`.pptx`):
1. Elija **Año**, **Período** (Mes, Acumulado o Personalizado) y tipo de informe (**Proyectos Externos**, **Proyectos Internos** o **Ambos**).
2. Recorra la **vista previa lámina por lámina**, incluyendo los comentarios guardados por el equipo de costos (visibles en modo solo lectura para Gerencia).
3. Pulse **Generar y descargar `.pptx`** (o **Descargar ambos `.pptx`**) para obtener los archivos con tablas y gráficos nativos editables.

---

## 5. Explorador de Detalle (doble clic) y exportación a Excel

En casi cualquier tarjeta KPI, fila o total del sistema puede hacer **doble clic** para abrir el **Explorador de Detalle**:
- Permite expandir niveles (`▸` / `▾`), cambiar la agrupación (**Proyecto**, **Voz de gasto** o **Ítem**), buscar conceptos y filtrar por proyecto.
- Muestra la **regla de cuadre** contra el total de la pantalla de origen.
- Incluye el botón **Exportar Excel** para descargar tanto el resumen como los registros fuente en formato `.xlsx`.
