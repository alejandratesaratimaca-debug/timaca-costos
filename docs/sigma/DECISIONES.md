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
| D12 | La validación de junio 2026 se hace **contra el Master** (Externos: 2.582.563 USD), no contra la presentación ni contra el Tablero actual. Resuelve P6. | 2026-12-09 |

## Pendientes: preguntar antes de implementar
| ID | Pregunta | Respuesta |
|---|---|---|
| P1 | Base del prorrateo de Costos Indirectos: ¿se mantiene la actual o pasa a MOD pagada (D3)? | |
| P2 | ¿La sincronización de precios SIP recalcula meses cerrados? Por defecto, no. | |
| P3 | ¿Existe una fecha de cierre por mes? Si no existe, ¿dónde se registra? | |
| P4 | ¿Qué usuarios tendrán rol Gerencia? | |
| P5 | Proyectos que se detallan en el informe de Externos: automático (top 80 %, máx. 3) o elegidos cada mes. | |
| P6 | ~~¿Contra qué se valida junio?~~ | Resuelta por D12 |
| P7 | ~~Fuente oficial de los totales de Externos~~ | Resuelta por D11 |
| P8 | Filas de "Normalización" del Master: ¿se suman en el mes o se muestran como una línea **"Ajuste"** aparte, como en los informes (por ejemplo, "Total Ajuste" en la lámina 5 de Externos)? Propuesta: línea aparte y sumada al total. | |
| P9 | **De julio de 2026 en adelante**, ¿la cifra oficial será el Master de cada mes cuando la gerencia lo apruebe? Propuesta: un mes queda **Cerrado** cuando se carga su Master aprobado (conecta con P3); mientras tanto, SIGMA muestra ese mes como **Preliminar (uso interno)**. | |
| P10 | D3 (MOD = pagado) frente a D11 (manda el Master): hasta junio de 2026 la MOD oficial es la del Master. ¿D3 aplica solo de julio en adelante y en la vista del módulo MOD? Mientras se decide, **hasta junio se muestra la MOD del Master**. | |
