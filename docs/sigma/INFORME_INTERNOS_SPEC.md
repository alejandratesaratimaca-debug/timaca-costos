# ESPECIFICACIÓN · Informe de Proyectos Internos (plantilla de junio 2026)

> Estructura real de `templates/6 Informe Costos Jun 2026 - Proyectos Internos.pptx`, documentada en la Etapa 0. **Reemplaza la lista preliminar de §10.4 de `CONTEXTO.md`.** Aquí no van cifras: los montos salen del sistema para el período elegido. Donde dice {Mes}, {Mes anterior} y {Año}, va el período seleccionado.

## 1. Parámetros visuales propios de esta plantilla
Comparte con la de Externos el tamaño (16:9, 13,333 × 7,5 in), el fondo blanco, las fuentes (Aptos Display / Aptos), el título de lámina (negrita, negro, arriba a la izquierda) y el formato venezolano de números. Las diferencias son:

| Elemento | Parámetro |
|---|---|
| Tarjeta KPI | Recuadro blanco con borde negro fino y banda superior azul marino `#002060`. Etiqueta en MAYÚSCULAS centrada (11–12 pt), valor en `$` grande y negrita (~24 pt) y, debajo, la variación en gris pequeño: "▲ 6% vs Mayo" o "▼ 58% vs Mayo (77.901)" |
| Líneas evolutivas | Suavizadas y con marcadores. Serie principal en azul petróleo `#156082` (accent1 del tema); las demás en azul claro y gris. Etiquetas de datos encima en las evolutivas de una sola serie |
| Torta | Azul petróleo, azul claro y gris, con % dentro y leyenda a la derecha |
| Barras horizontales | Azul marino `#002060` (o `#0D1B3E`) para el mes actual y gris para el anterior. Monto y "▲▼ %" al lado |
| Tablas | Encabezado `#002060` con texto blanco; fila **Total** en negrita con fondo gris claro; columna de acumulado o total en negrita |
| Tarjeta de variación | Recuadro con borde; flecha verde `#16A34A` (sube) o roja `#C00000` (baja); nombre del proyecto en negrita; monto grande; % en verde o rojo; debajo, las voces de gasto principales en gris cursiva `#94A3B8` |
| Textos de detalle | MAYÚSCULAS, 10–11 pt, con el concepto en negrita ("SERVICIOS DE IMPORTACIÓN:") |
| Mini evolutivo | Columnas pequeñas por mes sobre fondo negro, igual que en Externos |

## 2. Estructura lámina por lámina (10 láminas)

### 1. Portada
Logo TIMACA arriba a la izquierda. En el centro: "INFORME GESTIÓN DE COSTOS", "PROYECTOS INTERNOS" y "{MES} {AÑO}". Franja de fotos industriales abajo (la misma de Externos).

### 2. Resumen Ejecutivo – {Mes} {Año}
- **5 tarjetas KPI:**
  - Proyectos Internos (CAPEX)
  - Mantto. Flota (OPEX)
  - Mantto. Infraestructura (OPEX)
  - Total OPEX (con el monto del mes anterior entre paréntesis)
  - Total {Mes}

  Cada una con su variación contra el mes anterior.
- **Línea "EVOLUTIVO GENERAL":** 3 series (CAPEX, Flota, Infraestructura), de enero a {Mes}.
- **Torta "DISTRIBUCIÓN CAPEX Y OPEX - {MES}".**
- **Tabla:** Descripción × Ene…{Mes} + "Acum. {Año} ($)", con fila Total.

### 3. Proyectos Internos – CAPEX {Mes} {Año}
- **3 tarjetas:**
  - Total {Mes}, con variación y monto del mes anterior.
  - Total acumulado {Año}, de enero a {Mes}, con la nota "no incluye ajuste".
  - Proyecto con mayor gasto {Mes}: cuenta auxiliar, monto y variación.
- **Línea "Evolutivo proyectos internos"** con etiquetas de datos.
- **Tabla:** Cuenta Auxiliar · Proyecto · 2025 · Ajuste 2025 · Ene…{Mes} · Total {Año}, con fila Total.
- **Nota al pie en cursiva**, editable: explica la cuenta con la variación más relevante.

### 4. Variación Por Proyecto – {Mes anterior} vs {Mes} {Año}
- **Barras horizontales:** principales proyectos CAPEX, mes actual frente al anterior, con monto y "▲▼ %".
- **Columna derecha con 4 tarjetas de variación**, una por proyecto: nombre, monto del mes, % y las voces de gasto que lo explican (texto editable).

### 5. Voces de Gasto – Top 80% | Proyectos Internos (CAPEX) {Mes} {Año}
- **Matriz:** Voz de gasto × proyectos principales + "Otros" + "Total {Mes}", agrupada en Materiales Directos (con subtotal) y Servicios Directos (con subtotal), y una fila Total General.
- **Bloque "Detalle de las Principales Voces de Gasto":** por cada voz principal, el proyecto, el monto en k USD y la descripción de los ítems (editable).
- **Barras horizontales "TOP VOCES DE GASTOS".**

### 6. Mantto. Flota – OPEX {Mes} {Año}
- **3 tarjetas:** Total {Mes} · Total acumulado {Año} · Equipo con mayor variación {Mes}.
- **Línea "EVOLUTIVO EQUIPOS MÓVILES"** con etiquetas de datos.
- **Línea "EVOLUTIVO":** 2 series, Grúas y Otros equipos.
- **Tabla por tipo de equipo:** Ajuste 2025 · Ene…{Mes} · Total {Año}.
- **Barras "TOP 10 EQUIPOS CON MAYOR GASTO".**

### 7. Voces de Gasto – Top 80% | Mantto. Flota (OPEX) - {Mes} {Año}
- **Tabla:** Voz de gasto × tipo de equipo (Grúas, Equipos especiales, Camiones, Vehículos livianos, Autobuses, Otros equipos) + "Total {Mes}". Agrupada en Materiales Directos, Servicios Directos y Mano de Obra Directa, cada grupo con su total, más un Total costos directos.
- **Bloque "Detalle de las Principales Voces de Gasto"** (editable).
- **Torta "DISTRIBUCIÓN":** Materiales, Servicios y MOD.

### 8. Mantto. Equipos Móviles – OPEX: Mano de Obra Directa {Mes} {Año}
- **3 tarjetas:** Nº de trabajadores · Horas hombre totales · Costo total MOD.
- **Tabla:** Tipo de equipo · Cant. trabajadores · Total HH · Tarifa promedio ($/HR) · Costo total MOD ($), con fila Total.
- **Columnas "EVOLUTIVO MANO DE OBRA DIRECTA"** por semana del mes ("01 AL 06", "08 AL 13"…).

### 9. Mantto. Infraestructura – OPEX {Mes} {Año}
- **3 tarjetas:** Total {Mes} · Total acumulado {Año} · Proyecto con mayor incremento {Mes}.
- **Línea "EVOLUTIVO"**, de enero a {Mes}.
- **Barras "VARIACIÓN POR CTA AUXILIAR":** mes actual frente al anterior, con "▲▼ %".
- **Tabla:** Cuenta Auxiliar · Proyecto · Ajuste 2025 · Ene…{Mes} · Total {Año}.

### 10. Mantto. Grúas – OPEX {Mes} {Año}
- **4 tarjetas:** Total {Mes} · Total acumulado {Año} · Grúa de mayor gasto {Mes} · Grúas activas (cantidad).
- **Línea "EVOLUTIVO MANTTO GRÚAS".**
- **Barras "TOP 5 GRÚAS CON MAYOR GASTO"** + "Otras grúas".
- **Tabla "Detalle Grúas con mayor variación – {Mes} {Año}":** Cta Auxiliar · Grúa · Ene…{Mes} · Variación ▲▼ % + mini evolutivo.
- **Texto "Subieron: … / Bajaron: …"** (editable).

## 3. Errores de la plantilla de junio que el generador no debe repetir
- **Lámina 9:** un informe de junio muestra datos de julio en el título de la tarjeta, en el total y en las columnas. Toda la lámina debe usar el {Mes} seleccionado.
- **Lámina 4:** la tarjeta de "Edificio Administrativo" muestra un monto con dígitos invertidos respecto a la barra, y una flecha roja de baja para una variación de 0 %. Tarjeta y barra deben salir del mismo cálculo; con 0 % no va flecha.
- **Lámina 8:** al título le falta "{Mes} {Año}".
- **Lámina 6:** "Mantto. Flota– OPEX" no lleva espacio antes del guion; debe ser "Mantto. Flota – OPEX".

## 4. Correspondencia con lo que ya existe en el código
- Ya existe un generador de Internos en `src/components/daniela/PresentacionModule.tsx` (copiado en `sip/`), alimentado por `public/data/sip/resumen_mensual.json`. La Etapa 9 debe partir de ahí y llevarlo a esta especificación, sin crear un tercer generador.
- **Diferencias de definición:**
  - `resumen_mensual.json` incluye "Activos Productivos (CAPEX)" dentro de CAPEX y "Gastos de Administración (OPEX)" como bloque propio.
  - La plantilla no muestra Administración y su "Mantto. Flota" incluye la MOD de equipos móviles.

  La Etapa 6 debe conciliar estas definiciones y registrar la decisión en `DECISIONES.md`.
