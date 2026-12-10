# FUENTE · Master Unificado (histórico 2024 → junio 2026)

> Documentado en la Etapa 0 el 9 de diciembre de 2026. **Es la fuente oficial (D11)**, aprobada por la gerencia, para 2024, 2025 y enero a junio de 2026. Desde julio de 2026 los datos siguen llegando por el flujo actual (SIP, Drive y JSON).

## 1. Dónde está
- Archivo: `datos_fuente/Master_Unificado_Junio_2026.xlsx` (unos 10 MB).
- **Solo local, nunca se sube al repositorio.** Trae nombres de trabajadores, cargos y solicitantes. La carpeta `datos_fuente/` está en `.gitignore`.
- Cada persona que lo necesite (sobre todo para la Etapa 4) lo guarda en esa carpeta de su PC. Si no lo tiene, se lo pide al equipo por un medio privado.

## 2. Hojas
| Hoja | Uso |
|---|---|
| `Unificada` | **La única fuente de datos.** 116.076 filas × 41 columnas |
| `Resumen General`, `Proyectos Externos`, `Top Materiales Directos`, `Detalle Pellas 1`, `Costos Indirectos` | Son resúmenes con fórmulas SUMIFS **sin valores guardados**: leídas por código, devuelven 0. No se usan; los totales se calculan desde `Unificada` |

## 3. Columnas de `Unificada`
| Grupo | Columnas |
|---|---|
| Clasificación | `Tipo` (= categoría: Materiales Directos, Servicios, Mano de Obra Directa, Horas Maquina, Costos Indirectos) · `Categoria` (voz de gasto) · `Datos.Tipo Costo` (Externo, Interno, Mantto Flota (OPEX), Mantto Infraestructura (OPEX), Admon, Socio, Otros-Otros) |
| Documento | `Almacen` · `Fecha` · `Numero` (vale) · `Pedido` · `Cuenta-Aux` · `Ceco` |
| Ítem | `Codigo` · `Descripcion` · `Cantidad` · `Unidad` · `Precio Final` · `Precio$` · **`Total USD` (monto)** |
| Ajustes | `Ajuste`: vacío, "Normalización" (escrita de 3 formas distintas) o "MANUAL" · `motivo` |
| Mano de obra | `Semana` · `Fecha Hasta` · `Apellidos y Nombres` · `Cargo` · `Supervisor` · `Area / Ubicación` · `Actividad` |
| Horas máquina | `TIEMPO TOTAL` · `EQUIPO` · `POSESIÓN` · `Tarifa` · `Tipo de Equipo` |
| Cuenta | `Datos.Descripción` · `Datos.Tipo de Equipo` · `Datos.Codigo Sysman` · `Datos.Zona` · líneas de producción |
| Período | `Año` · `Nombre del mes` |
| Datos personales (**no publicar**) | `Apellidos y Nombres` · `Cargo` · `Supervisor` · `solicitante` |

## 4. Cobertura
- Años: 2023 (403 filas sueltas), 2024, 2025 y enero a junio de 2026. Las filas y los montos por año y clasificación están en `datos_fuente/LINEA_BASE.md` §11 (solo local).
- **2024 está incompleto para Externos:** no tiene Horas Máquina ni Costos Indirectos, y la MOD es casi nula.
- Hay que decidir si se cargan las filas de 2023.
- Todas las cuentas de Externos son `TTE-C-`.
- 2.535 filas son "Normalización" (con tres formas de escritura) y 11 son "MANUAL". Hay que unificar el texto al cargar.
- El total 2025 de Externos del Master no coincide con el que tiene hoy el sistema (`realConsolidado2025Externos.ts`). La diferencia está en `datos_fuente/LINEA_BASE.md` §11.

## 5. Reglas de carga (para la Etapa 4)
1. Leer solo la hoja `Unificada`. Mapear `Tipo` a las 5 categorías oficiales ("Servicios" → Servicios Directos y "Horas Maquina" → Horas Máquina) y `Datos.Tipo Costo` a la clasificación.
2. Las filas de "Normalización" se conservan y quedan marcadas; cómo se presentan (sumadas o como línea "Ajuste") se decide con P8. Hoy el sistema las excluye (`isNormalizacion`) y el Master las suma.
3. **Sin datos personales en archivos públicos:** las columnas de personas no van a `public/data/` ni a `src/data/`. Para MOD se cargan agregados por cuenta, mes y semana. El detalle por trabajador queda fuera mientras el repositorio y la web sean públicos.
4. Antes de cargar, se hace una corrida en seco: totales por año, mes y categoría comparados con `datos_fuente/LINEA_BASE.md` §9 y §11. Se carga solo con aprobación.
5. **Conciliación (D16):** después de cargar el Master, se aplican las líneas de `datos_fuente/AJUSTES_CONCILIACION_2026_ENE_JUN.csv` (solo local) como registros marcados "Ajuste de conciliación". Con ellas, enero a junio de 2026 coincide con la presentación de junio.
6. Por D11, para los meses hasta junio de 2026 el Master **reemplaza como fuente oficial** a las tablas actuales (`TABLA_PPT_DISTRIBUCION_2026`, `MATRIZ_REAL_PROYECTOS_MENSUAL_2026`). Esas tablas no se borran: quedan como referencia interna. Los totales oficiales, con los ajustes de conciliación, deben coincidir con `datos_fuente/LINEA_BASE.md` §12.
