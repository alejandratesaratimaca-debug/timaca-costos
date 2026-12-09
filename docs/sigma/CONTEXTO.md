# SIGMA · Contexto maestro de la reestructuración

> Fuente única para los tres agentes (Jessica, Daniela y Alejandra). Cada etapa lee **solo las secciones que su prompt indica**. Este archivo no se edita sin acuerdo de las tres; los cambios de criterio se registran en `docs/sigma/DECISIONES.md`.

---

## §0. Rol, sistema y objetivo

Actúa como arquitecto de software senior, especialista en UX/UI para sistemas ERP, analítica financiera, visualización de datos y automatización de informes.

**Sistema:** SIGMA – Sistema de Gestión y Auditoría de Costos de TIMACA (Taller Industrial Metalúrgico Antonio, C.A.). Está construido en **React + TypeScript + Supabase** y desplegado en **Vercel** (`timaca-costos.vercel.app`). Hoy carga la Sábana Master Unificado (~100.900 filas), 472 cuentas auxiliares, consumos y despachos del SIP, solicitudes y compras (OC), nóminas semanales (MOD), horas máquina y costos indirectos. Clasifica todo en 5 categorías: **Materiales Directos, Servicios Directos, Mano de Obra Directa (MOD), Horas Máquina (HM) y Costos Indirectos**.

**Problema:** hay demasiados botones, filtros simultáneos e indicadores repetidos, y los módulos operativos están mezclados con las herramientas de análisis.

**Objetivo:** que la gerencia entienda los números rápido. No se busca solo un rediseño visual: hay que mejorar la arquitectura de información, la navegación, la organización de módulos, la presentación de datos y la generación automática del informe mensual en PowerPoint.

**Secuencia de uso esperada:** Seleccionar período → Comprender resultados → Identificar variaciones → Analizar proyectos y categorías → Consultar movimientos originales → Generar informe PowerPoint.

**Referencias (solo locales, en `.gitignore`; el repositorio es público):**
- `docs/sigma/referencias/`: foto de la pizarra con la estructura acordada y capturas del estado actual.
- `templates/6 Informe Costos Jun 2026 - Proyectos Externo.pptx`
- `templates/6 Informe Costos Jun 2026 - Proyectos Internos.pptx`
- `datos_fuente/Master_Unificado_Junio_2026.xlsx`: fuente del histórico (ver `docs/sigma/FUENTE_MASTER.md`).

Los archivos de `templates/` no se modifican nunca y no se suben al repositorio.

**Fuente oficial (D11):** de 2024 a junio de 2026 manda el Master Unificado aprobado por la gerencia. El resto de datos de SIGMA es de uso interno.

**Dónde están los datos (según `DIAGNOSTICO.md`):** los costos no están en Supabase. Están en tablas escritas en código (`src/data/`), en JSON estáticos (`public/data/sip/`) y en Excel de Google Drive. Supabase solo guarda correcciones, precios manuales, asignaciones, perfiles y datos del túnel SIP. Las reglas de §1 sobre "no tocar datos" valen igual para esos archivos.

**Stack confirmado en `package.json`:** Vite 8 + React 19 + TypeScript + Tailwind 4, Supabase (`@supabase/supabase-js`), `xlsx` para Excel y **`pptxgenjs` ya instalado** (el sistema ya tiene un generador de PPT). Hay una API en `api/` y migraciones en `supabase/`.

---

## §1. Reglas fundamentales

**No se permite:**
1. Eliminar funcionalidades o módulos. Lo que sale de la vista gerencial se **mueve** a SIP · Uso interno.
2. Modificar fórmulas o criterios de cálculo, salvo lo aprobado en §2.
3. Alterar tablas o columnas existentes de Supabase. Los datos nuevos (nombre corto, bitácoras, comentarios del informe, presupuestos, fecha de cierre) se agregan con **tablas o columnas nuevas mediante migración aditiva**, con aprobación previa.
4. Modificar o borrar registros de producción. Las importaciones (por ejemplo, el histórico) se preparan como script, se prueban en seco y se ejecutan solo con aprobación explícita.
5. Cambiar la autenticación o las políticas de seguridad, salvo §9.3 en la etapa indicada y con aprobación.
6. Crear datos ficticios. Si no hay dato, se muestra "Pendiente de carga" o "Información no disponible".
7. Cambiar la clasificación contable o las relaciones entre consumos, compras, servicios, proyectos y cuentas auxiliares.
8. Desplegar a producción o fusionar en `main`. Se trabaja en ramas y en el Preview de Vercel.
9. Corregir en silencio una discrepancia entre módulos. Se identifica, se muestra una advertencia y se reporta.
10. Subir al repositorio (que es público) archivos con cifras, contraseñas o datos de personal. `LINEA_BASE.md` es la única excepción acordada: contiene solo totales mensuales por categoría.

**Se exige:**
- Conservar las integraciones existentes con Supabase y SIP.
- Comparar los totales antes y después de cada cambio contra `docs/sigma/LINEA_BASE.md`.
- Priorizar la claridad y la confiabilidad de los datos sobre la cantidad de elementos visuales.
- Toda la interfaz en español.

---

## §2. Decisiones

### Aprobadas
| ID | Decisión |
|---|---|
| D1 | El menú sigue la estructura de la pizarra (§3). Lo que hoy es SIP (Sábana Master, Cuentas Auxiliares, Consumos, Compras OC, Servicios, Correcciones) es solo para uso de las analistas. |
| D2 | "Matriz Proyectos & Categorías" pasa a llamarse **"Proyectos TIMACA"**. |
| D3 | **MOD = monto pagado en el mes** (según la fecha de pago de la nómina) en todo el sistema. El devengo 30/31 días se conserva en SIP · Uso interno. Se muestra la conciliación devengado vs. pagado. |
| D4 | En Costos Indirectos se ve primero el **Total General TIMACA** con los % y montos prorrateados; después, el detalle por categoría. |
| D5 | Precios SIP: un precio es "Actualizado" si difiere ≤ 1 % de la última OC (valor configurable). La "última OC" es la de fecha de emisión más reciente. |
| D6 | "Variación importante" en informes: \|variación\| ≥ 50 % y \|diferencia\| ≥ 2.000 USD (valores configurables). |
| D7 | Formato venezolano de números en todo el sistema y en los informes. |
| D8 | Los informes PPT replican las plantillas de junio 2026 (estructura y parámetros visuales). |
| D9 | El histórico se carga desde el **Master Unificado 2024–2025 hasta junio 2026**, junto con los **presupuestos** de cada proyecto. |

### Pendientes: preguntar antes de implementar
| ID | Pregunta |
|---|---|
| P1 | Base del prorrateo de Costos Indirectos: ¿se mantiene la actual o pasa a MOD pagada (D3)? |
| P2 | ¿La sincronización de precios SIP recalcula meses cerrados? Por defecto, **no**. |
| P3 | ¿Existe una fecha de cierre por mes? Si no existe, ¿dónde se registra? |
| P4 | ¿Qué usuarios tendrán rol Gerencia? |
| P5 | Proyectos que se detallan en el informe de Externos: automático (top 80 %, máx. 3) o elegidos cada mes. |

---

## §3. Arquitectura de navegación

```
SIGMA
├── RESUMEN TIMACA                         (pantalla principal, §6)
├── PROYECTOS EXTERNOS
│   ├── Tablero Ejecutivo                  (§7.1)
│   ├── Proyectos TIMACA                   (antes "Matriz Proyectos & Categorías", §7.2)
│   └── Análisis por Categoría             (pantalla actual con pestañas, §7.3)
│       ├── Materiales Directos
│       ├── Servicios Directos
│       ├── Mano de Obra (MOD)             (§7.4)
│       ├── Horas Máquina                  (§7.5)
│       └── Costos Indirectos              (§7.6)
├── PROYECTOS INTERNOS                     (§8)
│   ├── Resumen CAPEX / OPEX
│   ├── CAPEX
│   ├── Mantenimiento de Flota (OPEX)
│   ├── Mantenimiento de Infraestructura (OPEX)
│   └── Gastos de Administración
├── INFORMES DE GESTIÓN (PPT)              (§10)
└── SIP · USO INTERNO                      (§9; solo Administrador / Analista)
    ├── Fuentes y registros
    │   ├── Sábana Master Unificado
    │   ├── Cuentas Auxiliares
    │   ├── Monitor SIP: Consumos / Despachos
    │   ├── Compras OC · Solicitud contra Compras SIP
    │   ├── Servicios Ejecutados
    │   ├── Correcciones
    │   └── HH ECO
    └── Configuración y control
        ├── Catálogo de Precios SIP (auditoría vs. última OC)
        ├── Tarifas ECO
        ├── MDO y Horas Máquina (cargas, devengo 30/31, conciliación)
        ├── Definiciones de Cuentas Auxiliares (incluye "Nombre corto")
        ├── Importaciones y sincronización (Drive)
        └── Herramientas administrativas existentes
```

- En el menú lateral, "Mano de Obra", "Horas Máquina" y "Costos Indirectos" son accesos directos que abren la pestaña correspondiente de Análisis por Categoría.
- La barra superior de accesos actual (Sábana Master, Cuentas Auxiliares, Monitor SIP, Solicitud contra Compras…) pasa completa a SIP · Uso interno.
- Agrega a cada cuenta auxiliar el campo **Nombre corto** (columna o tabla nueva, §1.3). Ejemplos: TTE-C-0706 → "Línea 1 Pellas", TTE-C-0671 → "Línea 2 PMH", TTE-C-0694 → "Caldera – Briquetas". Se usa en tablas e informes.
- Todos los módulos actuales siguen funcionando.

---

## §4. Reglas globales

### §4.1 Período
- Siempre visibles: **Año, Mes / Período, Clasificación** (Externos, Internos CAPEX, OPEX Flota, OPEX Infraestructura, Administración) y **Proyecto** cuando aplique.
- Tipos de período: Mes individual · Acumulado del año · Personalizado (desde–hasta).
- Cada mes lleva la etiqueta **Cerrado** o **En curso**. Un mes cerrado excluye las imputaciones posteriores a su fecha de cierre, salvo que se active "Incluir ajustes posteriores" (P3).

### §4.2 Filtros unificados
- **Globales:** Año, Período, Clasificación, Proyecto (multiselección con buscador; código + nombre completo, sin texto cortado).
- **Avanzados** (panel colapsado): Cuenta auxiliar, Categoría / Voz de gasto, Tipo de insumo, Tipo de equipo, Zona (Briquetas, PMH, Macagua/Tocoma…).
- Comportamiento:
  1. Los filtros son acumulativos.
  2. Las opciones dependientes se actualizan solas.
  3. KPIs, gráficos y tablas responden a los mismos filtros.
  4. Los filtros activos se muestran como etiquetas compactas que se quitan una por una.
  5. Hay un botón "Limpiar filtros".
  6. Cada módulo oculta los filtros que no le aplican.
  7. No hay dos filtros con la misma función.
- Los filtros se conservan al navegar entre módulos y quedan en la URL.
- Antes de reemplazar un filtro existente, comprueba que el resultado sea idéntico.

### §4.3 Formato
- Formato venezolano: `1.234.567` y `65,4 %`. Hoy se mezclan `$475,060`, `$262.849 USD` y `2.090`.
- Montos en USD sin decimales en tarjetas y tablas; el botón ".00 Decimales" muestra 2 decimales con coma.
- Nunca "%%".
- Variaciones con ▲ / ▼; en pantalla, ▲ en rojo (el costo sube) y ▼ en verde.
- Ningún texto de tarjeta o selector se corta.

### §4.4 Meses sin datos
Un mes sin carga se muestra como **"Pendiente de carga"**, nunca como 0.

### §4.5 Una sola fuente de verdad
Todos los cálculos salen de un servicio central separado de la UI (por ejemplo, `getCostos({ anio, periodo, clasificacion, proyecto, categoria })`). Lo usan pantallas, exportaciones e informes PPT. El mismo número debe dar igual en todas partes. Si dos módulos difieren, se muestra una advertencia (§1.9).

### §4.6 Exportar
Cada vista tiene **Exportar Excel** con sus filtros y su agrupamiento.

### §4.7 Diseño visual
- Estilo empresarial y sobrio, con jerarquía clara.
- Menú lateral compacto, menos botones visibles, tarjetas de KPI moderadas y filtros avanzados colapsados.
- Gráficos legibles, tablas con encabezados claros, espaciado y tipografía consistentes.
- Colores solo para distinguir categorías y estados. Se conservan los colores de categoría que ya usa el sistema (Materiales azul, Servicios naranja, MOD verde, HM morado, Indirectos ámbar).
- Funciona en escritorio y tableta.

### §4.8 Alertas
- Variaciones importantes (D6).
- Proyectos culminados con imputaciones posteriores.
- Imputaciones posteriores al cierre.
- Presupuesto consumido > 100 %.
- Discrepancias entre módulos y descuadres del detalle (§5).

---

## §5. Explorador de Detalle y navegación jerárquica

Es **un componente único y reutilizable**: el "doble clic" de la tabla dinámica de Excel.

- **Doble clic** sobre cualquier KPI, barra, punto de gráfico, fila o celda abre el detalle de ese número con los filtros vigentes.
- Es una tabla dinámica con niveles expandibles (▸/▾). Cada nivel muestra descripción, monto, % del total y columnas por mes cuando el período es acumulado.
- **Ordenado de mayor a menor en cada nivel.** Un clic en el encabezado reordena.
- Tiene:
  - **"Agrupar por":** Proyecto / Voz de gasto / Ítem.
  - Buscador y filtro de proyecto dentro del panel.
  - Fila Total.
  - Migas de pan.
  - **Exportar Excel.**
- Doble clic en el último nivel muestra los **registros fuente**, con número de documento y fecha.
- **Regla de cuadre:** la suma del detalle es idéntica al número de origen. Si no lo es, se muestra la diferencia.
- Ejemplo de navegación: Resumen TIMACA → Proyectos Externos → Proyecto → Tipo de costo → Voz de gasto / Cuenta auxiliar → Movimiento SIP. Cada nivel conserva los filtros del anterior.

| Categoría | Nivel 1 | Nivel 2 | Nivel 3 (ítem) | Registro fuente |
|---|---|---|---|---|
| Materiales Directos | Proyecto | Voz de gasto | Código, descripción, unidad, cantidad, precio unitario, total | Vale de despacho SIP |
| Servicios Directos | Proyecto | Tipo de servicio | Proveedor, descripción, monto | OC / factura |
| MOD | Proyecto | Semana de pago | Cédula, nombre, cargo, monto pagado | Línea de nómina |
| Horas Máquina | Proyecto | Tipo de equipo | Código, equipo, tarifa, horas, total | Parte / horómetro |
| Costos Indirectos | Rubro (15) | Proyecto (prorrateo) | — | Registro contable |

---

## §6. Resumen TIMACA (pantalla principal)

- **KPIs:**
  - Costo total.
  - Proyectos Externos.
  - Proyectos Internos (CAPEX).
  - Mantenimiento OPEX (Flota + Infraestructura).
  - Gastos de Administración.

  Cada KPI muestra importe, % de participación y variación vs. el período anterior cuando haya datos comparables.
- **Evolución mensual:** comparación de meses, apilable por clasificación.
- **Distribución por tipo de costo** (5 categorías), con la composición por proyecto y clasificación.
- **Tabla** Tipo de costos × [2025, Ajuste 2025, Ene…Mes, Total año], igual a la lámina 2 del informe.
- **Panel de alertas** (§4.8).
- Todo abre el Explorador con doble clic.

---

## §7. Proyectos Externos

### §7.1 Tablero Ejecutivo
- **6 KPIs:** Materiales Directos · Servicios Directos · MOD · HM · Costos Indirectos · **TOTAL CONSOLIDADO**. Cada uno muestra monto del período, variación ▲▼ %, % del total y acumulado del año.
- **Doble clic en un KPI** abre el Explorador de esa categoría. Por ejemplo, Materiales muestra la lista de todos los ítems con su precio, agrupada por proyecto, de mayor a menor y filtrable por proyecto.
- **Doble clic en Total Consolidado** abre la tabla dinámica Proyecto × 5 categorías. Doble clic en una celda muestra sus ítems.
- Bloques del tablero:
  - Evolución mensual.
  - Distribución del mes.
  - **Ranking de proyectos y Top 80 % del mes**, calculado de forma dinámica con los filtros.
  - **Top 80 % de voces de gasto.**
  - Variaciones importantes.
- El botón "Matriz Proyectos" pasa a "Proyectos TIMACA" y abre ese módulo con los mismos filtros. Hay que revisar que funcione.

### §7.2 Proyectos TIMACA
- Renombrado en menú, títulos, botones y rutas; la ruta vieja redirige a la nueva.
- Filtros: Proyecto, Año, Período, Estado (En ejecución / Culminado), Cliente.
- **Histórico (D9):** columnas 2024, 2025 y Ajuste 2025 (como en el informe). El acumulado se cuenta desde el inicio de cada proyecto e incluye los iniciados en 2024.
- **4 KPIs:** Costo Total Ejecutado · MOD · Materiales Directos · **Presupuesto Histórico**. Este último muestra el % de consumo (acumulado / presupuesto) y se pone en rojo si pasa de 100 %. Reemplaza al KPI "Vales imputados SIP".
- **Vista general:** tabla con Cta. Auxiliar, Proyecto, Cliente, Estado, Presupuesto, Acumulado histórico, Ejecutado del período y % consumo. Va de mayor a menor; los culminados en gris y los > 100 % en rojo. Doble clic abre la ficha.
- **Ficha del proyecto:** KPIs, evolutivo mensual, distribución en 5 rubros y tabla Rubro × meses, con doble clic al Explorador. Se mantiene el selector "5 Rubros / Compras SIP".

### §7.3 Análisis por Categoría (pantalla actual con pestañas)
- Se conserva. Cada pestaña usa el servicio central y el Explorador.
- Las pestañas de Materiales y Servicios listan voces de gasto e ítems de mayor a menor, con filtro por proyecto.

### §7.4 Mano de Obra (MOD) (D3)
- Solo **2 KPIs:** **Pagado en el mes** y **Acumulado pagado del año**.
- Tabla: Proyecto · Pagado en el mes · Acumulado del año · % del total, de mayor a menor. Doble clic → semanas de pago → trabajadores.
- Devengo 30/31, Corte Semanal RRHH y Conciliación & Desfases salen de la vista y se mueven a SIP · Uso interno. Hoy el texto de prorrata se superpone a las pestañas.
- Se mantienen **Subir Nómina Semanal (.xlsx)** y la sincronización con **Drive** (el formato se crea, se guarda en Drive y el sistema lo toma de ahí).
  - Al cargar se valida que estén las columnas obligatorias: semana, fecha de pago, cédula, nombre, cargo, cuenta auxiliar y monto USD.
  - Las filas sin cuenta auxiliar se rechazan con un mensaje claro.
- Se conserva el conteo de trabajadores por semana y proyecto, que lo usa el informe.
- Se agrega la conciliación devengado vs. pagado por mes.

### §7.5 Horas Máquina
- Una sola tabla con los registros de **Briquetas, PMH y Macagua/Tocoma**, con campo Zona.
- **KPIs:** Gasto en HM (USD) y Horas máquina acumuladas (h).
- **Tabla "Horas acumuladas por equipo":** Código · Equipo · Tipo · Tarifa USD/h · Horas · Total USD, de mayor a menor.
- Filtros: Proyecto, Año, Período, Zona y Tipo de equipo.
- **Distribución mensual por tipo de equipo:** Camiones, Chutos, Equipos especiales, Grúas y Montacargas.
- Doble clic en un equipo → proyectos → registros.
- Se valida que Total = horas × tarifa y se marcan las diferencias.

### §7.6 Costos Indirectos (D4)
- **Vista por defecto, "Total General TIMACA":**
  - Total de indirectos del período.
  - Tabla de prorrateo: Cta. Auxiliar · Proyecto · Base · % prorrateo · Monto prorrateado. Suma 100 % y cuadra con el total.
  - Evolutivo.
- **Segunda vista, "Por categoría":** 15 rubros × meses. Doble clic → monto por proyecto.
- En los selectores, "Total General TIMACA" va antes que "Solo Proyectos Externos", y "Ver por Cuentas Auxiliares (% Prorrateo)" antes que "Ver por Categorías".
- La base del prorrateo queda **como está hoy** hasta que se resuelva P1.
- Noviembre y diciembre 2026 faltan: "Pendiente de carga".

---

## §8. Proyectos Internos

- **Resumen CAPEX / OPEX:** KPIs, evolución y distribución.
- **CAPEX:** evolución, proyectos, variaciones, voces de gasto y Top 80 %.
- **Mantenimiento de Flota:**
  - Evolución mensual.
  - Grúas.
  - Otros equipos.
  - Mano de obra.
  - Materiales y servicios.
  - Top 10 equipos por costo.
- **Mantenimiento de Infraestructura:** evolución, cuentas auxiliares, variaciones y principales conceptos.
- **Gastos de Administración:** evolución y conceptos.
- Se conservan los análisis específicos que ya existen. Se aplican §4 y §5.

---

## §9. SIP · Uso interno

### §9.1 Catálogo de Precios SIP: auditoría contra la última OC
Objetivo: revisar **todo** el catálogo y verificar que cada precio SIP esté sincerado con la última OC.
- **Columnas:**
  - Código · Descripción · Unidad · Precio SIP vigente.
  - Última OC (N°, fecha, proveedor) · Precio unitario última OC (USD).
  - Diferencia USD · Diferencia % · Estado.
  - Cantidad despachada en el período · **Impacto USD** (diferencia × cantidad despachada).
- **Última OC:** la de fecha de emisión más reciente que contiene el ítem; en empate, el N° de OC mayor. Si la OC está en bolívares, se convierte con la tasa BCV de su fecha (usa la tabla de tasas existente; si no hay, pídela).
- **Estado:** ✔ Actualizado (≤ tolerancia, D5) · ⚠ Desactualizado · ✖ Sin OC registrada.
- **KPIs:** ítems revisados, % actualizados, N° desactualizados, impacto total.
- Orden por impacto, de mayor a menor. Filtros: estado, voz de gasto, proveedor y fechas de OC.
- Exportar **"Lista de precios a corregir en el SIP"**.
- Botón **"Sincronizar con última OC"** (por ítem y masivo, con confirmación):
  - Actualiza el catálogo de SIGMA y deja bitácora: precio anterior, precio nuevo, OC, usuario y fecha.
  - No modifica el SIP.
  - No recalcula meses cerrados (P2).

### §9.2 Correcciones
- Si ya existe, se mueve aquí.
- Si no existe, se crea como bitácora de reclasificaciones: documento, cuenta auxiliar y categoría de origen → destino, monto, motivo, usuario y fecha. Se crea con tabla nueva (§1.3).

### §9.3 Roles
- Rol **Gerencia:** solo lectura; ve Resumen TIMACA, Proyectos Externos, Proyectos Internos e Informes de Gestión. No ve SIP · Uso interno.
- Solo se implementa en la etapa final, con aprobación (§1.5, P4).

---

## §10. Informes de Gestión (PowerPoint), prioritario

### §10.1 Flujo
1. Seleccionar Año, Mes o Período y el tipo de informe: Proyectos Externos, Proyectos Internos o **ambos** con el mismo período.
2. Elegir los proyectos a detallar (P5).
3. **Vista previa** lámina por lámina, con cuadros de comentario editables.
   - Los cuadros se prellenan solo con **reglas verificables**, por ejemplo: "Servicios Directos ▲ 1.320 %: ítem principal Importación de la caldera, TTE-C-0694, 1.339.345 USD".
   - **No se inventan explicaciones.** Si no hay información, el cuadro dice "Información no disponible".
   - Los comentarios se guardan por mes.
4. Generar y descargar `.pptx` **editable**: títulos, textos y tablas reales y gráficos nativos, sin láminas convertidas en imagen.
   - Nombres de archivo: `Informe_Costos_{Mes}_{Año}_Proyectos_Externos.pptx` / `_Proyectos_Internos.pptx`.
5. La lógica del generador va separada de las consultas: usa el servicio central (§4.5).
6. **Tecnología:** el proyecto ya usa `pptxgenjs` y tiene un generador de PPT. Primero evalúa reutilizarlo y llevarlo a los parámetros de §10.2. Compáralo con una opción que use la plantilla real (por ejemplo, `pptx-automizer`) y recomienda una. Prioriza conservar los elementos editables y que el archivo se descargue directamente desde SIGMA.

### §10.2 Parámetros visuales (tomados de la plantilla de Externos de junio)

| Elemento | Parámetro |
|---|---|
| Tamaño | 16:9, 13,333 × 7,5 in |
| Fondo | Blanco, sin bandas ni barras decorativas |
| Fuentes | Títulos: Aptos Display · Texto: Aptos · Tablas: Aptos Narrow (respaldo: Calibri / Arial Narrow) |
| Título de lámina | 24 pt negrita, negro, a la izquierda (x ≈ 0,3 in; y ≈ 0,25 in). Las láminas de proyecto van en MAYÚSCULAS |
| Subtítulo de bloque | 14–16 pt negrita (negrita cursiva en la lámina de variaciones) |
| Color principal | Azul marino `#002060` |
| Grises | `#F2F2F2` fondo de tarjetas y comentarios · `#AEAEAE` bordes · `#D9D9D9` filas sombreadas y mes anterior · `#595959` ejes y títulos de gráfico |
| Alerta presupuesto | % > 100 %: fondo `#FFC7CE`, texto `#9C0006` |
| Tarjeta KPI | Encabezado `#002060` con texto blanco negrita 12 pt ("Total Jun", "Variación Jun", "Nº Proyectos"); valor en caja `#F2F2F2`, 16–18 pt, centrado; 2–3 tarjetas en fila bajo el título |
| Gráfico de línea | 1 serie `#002060` de 2,25 pt, sin marcadores; etiquetas encima, 9 pt, `#.##0`; sin cuadrícula ni eje vertical; meses en minúscula (ene, feb…); título centrado, 14 pt, `#595959`. Excepción: Costos Indirectos, línea suavizada con marcadores |
| Barras comparativas | Horizontales: mes anterior en `#D9D9D9` (barra ancha, detrás) y mes actual en `#002060` (barra delgada, delante, superposición 100 %); etiqueta "▲ 58 %" + monto; leyenda "{mes anterior} / {mes actual}" |
| Tablas | Aptos Narrow 11–12 pt; encabezado de meses en `#002060` con texto blanco, o en negrita con borde inferior (según la lámina); números a la derecha; fila Total en negrita con borde superior |
| Celda destacada | Mayor valor de cada proyecto en la matriz de materiales: fondo `#0E2841`, texto blanco negrita |
| Mini evolutivo | Columnas por mes (sparkline), fondo negro, barras `#2F5597` y el mes de mayor valor en rojo `#C00000` |
| Cuadro de comentario | Rectángulo redondeado, fondo `#F2F2F2`, borde `#AEAEAE` 1 pt, 14 pt cursiva; el concepto en negrita |
| Notas al pie | 11–12 pt cursiva |
| Portada | Logo TIMACA arriba a la izquierda; "INFORME GESTIÓN DE COSTOS" 54 pt negrita centrado; "{MES} {AÑO}" 24 pt y, debajo, "Proyectos Externos" o "Proyectos Internos"; franja de 7 fotos industriales a todo lo ancho abajo (y ≈ 5,35 in, alto ≈ 1,4 in), tomadas de la plantilla sin deformarlas |

### §10.3 Informe de Proyectos Externos: estructura real de la plantilla
1. **Portada.**
2. **Distribución Total de Costos TIMACA.**
   - Tarjetas Total {Mes} y Variación {Mes}.
   - Línea "Evolución Mensual".
   - Barras "Distribución x Tipo de Costo": Proyectos Externos, Proyectos Internos (CAPEX), Mantto Flota (OPEX), Mantto Infraestructura (OPEX), Gastos de Administración.
   - Tabla Tipo de Costos × [2025, Ajuste 2025, Ene…Mes, Total año].
3. **Costos Proyectos Externos.**
   - Tarjetas Total {Mes}, Variación {Mes} y Nº Proyectos.
   - Línea "Evolutivo Proyectos Externos".
   - Barras "Distribución Proyectos Externos" (5 categorías, mes vs. mes anterior) con comentario en cursiva.
   - Tabla "Top 80 % Proyectos Externos del mes": Proyecto (nombre corto), Cta. Auxiliar, 2025, Ajuste 2025, Ene…Mes, Presupuesto, Total, %, con filas Otros y Total.
   - Va de mayor a menor hasta acumular ≥ 80 %, con opción de fijar proyectos.
4. **Proyectos Externos – variaciones.**
   - Tabla "Proyectos con variaciones importantes en {Mes}" (ene…mes, Variación ▲▼, mini evolutivo) + comentario.
   - Tabla "Voces de gasto con variaciones importantes en {Mes}", agrupada por categoría + comentario.
   - Criterio D6; las analistas pueden agregar o quitar filas.
5. **Total Proyectos Externos con Despachos {Mes} {Año}.**
   - Tabla Cta. Auxiliar · Proyecto · {Mes} · Acumulado · Presupuesto · % consumo, de mayor a menor.
   - Culminados en gris; > 100 % en rojo.
   - Filas Total mes, Total Ajuste y Total (fondo `#002060`, texto blanco).
   - Notas al pie: "Sombreados en gris aquellos proyectos que ya están culminados pero tuvieron imputación por normalización" y "Se considera el acumulado de proyectos que iniciaron en 2024".
   - Con más de 24 filas, continúa en otra lámina "(cont.)".
6. **Top Materiales Directos {Mes}.**
   - Matriz Voz de gasto × top 3 proyectos + Otros + Total, con el mayor valor de cada proyecto resaltado.
   - Bloque "Detalle" con los 2–3 ítems principales por voz, en k USD.
   - Tabla "Top voces de gasto acumuladas" (%, mini evolutivo; top 10 + otros + 100 %).
7. **Por cada proyecto detallado, un bloque de 3 láminas:**
   - **"PROYECTO {NOMBRE}: GENERAL".**
     - Tarjetas Total General, {Mes} y Variación.
     - Línea "Evolutivo".
     - Línea "Evolutivo Mano de Obra" (trabajadores por semana de pago, agrupados por mes).
     - Tabla Tipo × meses + Total con fila "Total Proyecto".
     - Comentario.
   - **"PROYECTO {NOMBRE}: SERVICIOS DIRECTOS".** Tabla tipo de servicio × meses + Total general, línea evolutiva y comentario.
   - **"PROYECTO {NOMBRE}: HORAS MAQUINA".** Tabla "Horas acumuladas" (Código, Equipo, Tarifa, Hrs de Op, Total USD), "Distribución Mensual – Tipo de Equipos", línea evolutiva y nota al pie.
8. **COSTOS INDIRECTOS.**
   - Tabla "Costos Indirectos a Prorratear" (15 rubros × meses + Total).
   - Tabla de prorrateo (Cta. Auxiliar, Base, %, Prorrateo + Total).
   - Línea suavizada evolutiva.

No se agregan láminas que no existan en la plantilla.

### §10.4 Informe de Proyectos Internos
**La estructura real (10 láminas) ya está documentada en `docs/sigma/INFORME_INTERNOS_SPEC.md` y reemplaza la lista de abajo.**

Referencia preliminar, **a verificar contra la plantilla**:
1. Portada.
2. Resumen CAPEX y OPEX.
3. Proyectos Internos CAPEX.
4. Variaciones por proyecto.
5. Voces de gasto Top 80 %.
6. Mantenimiento de Flota OPEX.
7. Mantenimiento de Equipos Móviles: MOD.
8. Mantenimiento de Infraestructura OPEX.
9. Mantenimiento de Grúas.

Se aplican los parámetros de §10.2 salvo donde la plantilla de Internos difiera; en ese caso, manda la plantilla.

### §10.5 Períodos
- Tipos de informe:
  - Mes seleccionado (con comparación vs. mes anterior).
  - Acumulado anual.
  - Interanual (cuando haya datos).
  - Período personalizado.
- Cada informe identifica el período y la **fecha de corte**.
- Un informe de mes cerrado no mezcla movimientos posteriores, salvo con la opción explícita "Incluir ajustes posteriores".

### §10.6 Errores de la plantilla de junio que no se repiten
- En la lámina 3, la segunda tarjeta dice "Total Jun" pero muestra la variación: debe decir "Variación {Mes}". La leyenda de barras "May / May" debe ser "{mes anterior} / {mes actual}".
- En la lámina 2, la línea marca 2.730.309 en junio y la tabla 2.720.461. Gráfico y tabla deben salir del mismo cálculo.
- Etiquetas de gráficos en `2,567,942` y tablas en `2.567.942`: todo va en formato venezolano.

### §10.7 Validación antes de entregar un informe
- Los importes coinciden con SIGMA.
- Los porcentajes suman correctamente.
- Los gráficos corresponden al período.
- No hay láminas vacías, textos cortados ni información duplicada.
- Las tablas son legibles y las imágenes mantienen su proporción.
- Se conserva el formato 16:9.
- Los totales de las láminas cuadran con el Resumen TIMACA.
- Una discrepancia se muestra como advertencia, no se corrige en silencio.

---

## §11. Requisitos técnicos
- Mantener React y TypeScript y reutilizar los componentes existentes cuando sea razonable.
- Separar presentación y lógica de negocio, sin duplicar lógica. Las definiciones de filtros van centralizadas.
- Evitar consultas innecesarias a Supabase, mantener la paginación y no cargar todos los registros en memoria si no hace falta.
- Mantener la compatibilidad con los datos actuales.
- Migraciones solo aditivas y aprobadas (§1.3). Las aplica una sola persona con acceso de administrador y quedan registradas en BITACORA.md.

---

## §12. Validación y pruebas
1. Todos los módulos actuales siguen disponibles.
2. Los filtros dan los mismos resultados que antes: comparar contra `LINEA_BASE.md`.
3. Totales antes y después: iguales, salvo los cambios aprobados (D3), que se documentan con su conciliación.
4. En cualquier KPI, el doble clic abre un detalle que cuadra exactamente.
5. No se pierden datos ni filtros al cambiar de sección. Las exportaciones funcionan.
6. **Prueba de junio 2026, Proyectos Externos.** Por D12 se valida contra el **Master**: Materiales 480.876 · Servicios 1.645.192 · MOD 202.303 · HM 69.063 · Indirectos 185.129 · **Total 2.582.563** (`LINEA_BASE.md` §9). Las cifras de abajo son las de la presentación, solo como referencia:
   - Materiales 469.382 · Servicios 1.637.468 · HM 55.854 · Indirectos 185.129.
   - MOD (220.109 en el informe) y Total (2.567.942) solo pueden variar por D3, con la conciliación a la vista.
7. Se genera un informe de prueba de cada tipo. Se compara visualmente con las plantillas de junio, debe abrir en PowerPoint sin reparaciones y los gráficos deben ser editables.
8. El rol Gerencia no ve SIP · Uso interno.
9. Se documentan los componentes modificados.
10. No se despliega a producción sin aprobación de las tres.

---

## §13. Hallazgos y datos pendientes
- **TTE-C-0706 (Línea 1 Pellas):** la ficha del proyecto muestra $71 de MOD en octubre porque suma solo vales SIP, y la MOD no pasa por vales. No es un error de mapeo: es una tercera fuente de datos (`DIAGNOSTICO.md` §1.4).
- El botón "Solo Proyectos Externos" de Horas Máquina muestra el total de Materiales (`LINEA_BASE.md` §8).
- Aparecen "%%" en las tarjetas de la ficha de proyecto y hay formatos de número mezclados.
- Hay textos cortados: "Acum 2026: $14,403,…" y "Planta de …".
- En MOD, el texto de prorrata se superpone a las pestañas.
- Costos Indirectos de noviembre y diciembre 2026 sin cargar.
- El botón "Matriz Proyectos" del Tablero está pendiente de revisión.
- Las inconsistencias de la plantilla de junio están detalladas en §10.6.
