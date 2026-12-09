# LÍNEA BASE · Totales actuales del sistema (antes de la reestructuración)

> Generada en la Etapa 0 a partir del commit `04e718b` de `main` (9 de diciembre de 2026), leyendo los mismos archivos de datos que usa la aplicación. Montos en USD, sin decimales. Solo totales mensuales, sin ítems ni personas.
>
> **Para qué sirve:** cada etapa compara sus totales contra esta tabla. Si una pantalla muestra algo distinto, se reporta y no se corrige en silencio.

## 1. Fuentes
| Pantalla | Archivo del que sale el número |
|---|---|
| Tablero Ejecutivo (KPIs, total del mes, acumulado) | `src/data/mockCostosTimaca.ts` → `TABLA_PPT_DISTRIBUCION_2026` |
| Matriz Proyectos & Categorías (Proyectos TIMACA) | `src/data/realProyectosMensual2026.ts` → `MATRIZ_REAL_PROYECTOS_MENSUAL_2026` (52 cuentas TTE-C) |
| Proyectos Internos (Resumen Ejecutivo) | `public/data/sip/resumen_mensual.json` → `resumen-ejecutivo.kpis` |

## 2. Proyectos Externos · Tablero Ejecutivo
| Categoría | Ene | Feb | Mar | Abr | May | Jun | Jul | Ago | Sep | Oct | Total |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Materiales Directos | 268.645 | 531.944 | 565.344 | 465.011 | 183.689 | 473.348 | 239.441 | 561.463 | 823.463 | 475.060 | 4.587.408 |
| Servicios Directos | 128.145 | 162.086 | 230.866 | 91.405 | 75.734 | 1.639.332 | 359.067 | 632.926 | 280.541 | 569.304 | 4.169.406 |
| Mano de Obra Directa | 312.530 | 269.666 | 255.366 | 229.531 | 261.564 | 202.303 | 212.668 | 290.728 | 208.501 | 257.751 | 2.500.608 |
| Horas Máquina | 145.113 | 113.686 | 149.030 | 55.110 | 129.625 | 69.063 | 75.933 | 87.975 | 53.398 | 58.500 | 937.434 |
| Costos Indirectos | 173.397 | 173.476 | 199.287 | 168.410 | 223.636 | 206.755 | 201.145 | 207.508 | 341.375 | 313.192 | 2.208.181 |
| **Total** | **1.027.830** | **1.250.858** | **1.399.893** | **1.009.467** | **874.248** | **2.590.801** | **1.088.254** | **1.780.601** | **1.707.278** | **1.673.807** | **14.403.036** |

## 3. Proyectos Externos · Matriz (Proyectos TIMACA)
| Categoría | Ene | Feb | Mar | Abr | May | Jun | Jul | Ago | Sep | Oct | Total |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Materiales Directos | 268.645 | 531.944 | 565.344 | 465.011 | 183.689 | 473.348 | 239.441 | 371.927 | 868.067 | 517.060 | 4.484.475 |
| Servicios Directos | 128.145 | 162.086 | 230.866 | 91.405 | 75.734 | 1.639.332 | 359.067 | 122.170 | 95.340 | 527.304 | 3.431.449 |
| Mano de Obra Directa | 312.530 | 269.666 | 255.366 | 234.749 | 261.564 | 202.303 | 205.839 | 277.936 | 198.276 | 257.750 | 2.475.980 |
| Horas Máquina | 145.113 | 113.686 | 149.030 | 55.110 | 129.625 | 69.063 | 75.933 | 89.789 | 55.578 | 58.500 | 941.428 |
| Costos Indirectos | 173.397 | 173.476 | 199.287 | 168.410 | 223.636 | 206.755 | 201.145 | 339.978 | 393.375 | 313.192 | 2.392.650 |
| **Total** | **1.027.830** | **1.250.857** | **1.399.894** | **1.014.685** | **874.248** | **2.590.800** | **1.081.425** | **1.201.801** | **1.610.636** | **1.673.806** | **13.725.982** |

## 4. Diferencias: Tablero − Matriz
Las fuentes coinciden de enero a junio, salvo pequeñas diferencias de MOD en abril y julio. **De agosto a septiembre difieren mucho.** La Etapa 2 debe decidir, con aprobación, cuál es la fuente oficial; no debe promediarlas ni corregirlas en silencio.

| Categoría | Ene | Feb | Mar | Abr | May | Jun | Jul | Ago | Sep | Oct |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Materiales Directos | 0 | 0 | 0 | 0 | 0 | 0 | 0 | +189.536 | -44.604 | -42.000 |
| Servicios Directos | 0 | 0 | 0 | 0 | 0 | 0 | 0 | +510.756 | +185.201 | +42.000 |
| Mano de Obra Directa | 0 | 0 | 0 | -5.218 | 0 | 0 | +6.829 | +12.792 | +10.225 | 0 |
| Horas Máquina | 0 | 0 | 0 | 0 | 0 | 0 | 0 | -1.814 | -2.180 | 0 |
| Costos Indirectos | 0 | 0 | 0 | 0 | 0 | 0 | 0 | -132.470 | -52.000 | 0 |
| **Total** | 0 | 0 | 0 | -5.218 | 0 | 0 | +6.829 | +578.800 | +96.642 | 0 |

Además, en la Matriz hay 4 combinaciones cuenta-mes donde el total del mes no es igual a la suma de sus 5 categorías.

## 5. Junio 2026: informe de junio frente al sistema de hoy
El sistema ya no reproduce el informe de junio: las cifras se corrigieron después de presentarlo. Por eso la prueba de §12.6 de `CONTEXTO.md` queda como decisión pendiente (P6 en `DECISIONES.md`).

| Categoría | Informe de junio | Tablero (sistema hoy) | Diferencia | Proyectos TIMACA (sistema hoy) | Diferencia |
|---|---:|---:|---:|---:|---:|
| Materiales Directos | 469.382 | 473.348 | +3.966 | 473.348 | +3.966 |
| Servicios Directos | 1.637.468 | 1.639.332 | +1.864 | 1.639.332 | +1.864 |
| Mano de Obra Directa | 220.109 | 202.303 | -17.806 | 202.303 | -17.806 |
| Horas Máquina | 55.854 | 69.063 | +13.209 | 69.063 | +13.209 |
| Costos Indirectos | 185.129 | 206.755 | +21.626 | 206.755 | +21.626 |
| **Total** | **2.567.942** | **2.590.801** | **+22.859** | **2.590.800** | **+22.858** |

## 6. Proyectos Internos · Resumen Ejecutivo
Así lo calcula hoy `resumen_mensual.json`. Diciembre está en curso. Este archivo agrupa distinto que el informe de Internos de junio (por ejemplo, CAPEX incluye Activos Productivos); la Etapa 6 debe conciliar esas definiciones.

| Mes | CAPEX (proyectos + activos) | Mantto. Flota / Activos (OPEX) | Mantto. Infraestructura (OPEX) | Gastos de Administración (OPEX) | Total del mes |
|---|---:|---:|---:|---:|---:|
| Enero | 181.507 | 26.701 | 154.004 | 88.979 | 451.191 |
| Febrero | 275.445 | 59.502 | 43.583 | 86.887 | 465.417 |
| Marzo | 145.370 | 167.826 | 76.735 | 171.492 | 561.423 |
| Abril | 134.201 | 41.688 | 39.720 | 28.926 | 244.535 |
| Mayo | 99.423 | 54.584 | 19.469 | 204.867 | 378.343 |
| Junio | 33.565 | 53.908 | 15.054 | 36.832 | 139.359 |
| Julio | 59.480 | 66.484 | 46.282 | 36.436 | 208.681 |
| Agosto | 45.198 | 88.689 | 38.895 | 51.384 | 224.165 |
| Septiembre | 61.819 | 70.274 | 58.859 | 46.069 | 237.020 |
| Octubre | 84.702 | 53.301 | 22.613 | 57.789 | 218.405 |
| Noviembre | 61.927 | 111.208 | 39.455 | 148.874 | 361.464 |
| Diciembre | 36.320 | 7.927 | 984 | 16.663 | 61.895 |

## 7. Meses sin datos
- **Externos:** noviembre y diciembre de 2026 no están en ninguna de las dos tablas oficiales, aunque existen `unificada_noviembre.json` y `unificada_diciembre.json`. En pantalla deben verse como "Pendiente de carga".
- **Costos Indirectos:** noviembre y diciembre siguen pendientes de carga en Drive.

## 8. Pantallas que calculan en el momento
Estas pantallas calculan sus números en el momento, con datos de Drive o de JSON. Los valores de abajo se tomaron de las capturas del 9 de diciembre de 2026 (octubre de 2026). Alejandra completa o corrige lo que falte viendo la app.

| Pantalla | Valor en pantalla (oct 2026) | Comparación | Observación |
|---|---|---|---|
| Mano de Obra (MOD) · Total devengado | 262.849 | Tablero y Matriz: 257.751 | Diferencia de 5.098. Criterio devengo en el componente frente a la tabla oficial |
| Horas Máquina · botón "Solo Proyectos Externos" | 475.060 | Tablero HM oct: 58.500 | **El botón muestra el total de Materiales**, no el de HM. Probable error de la pantalla |
| Costos Indirectos · "Solo Proyectos Externos" | 313.192 | Tablero: 313.192 | Coincide |
| Costos Indirectos · "Total General TIMACA" | | | Por completar |
| Ficha del proyecto TTE-C-0706 · Costo total ejecutado | 250.255 | Matriz oct: 792.850 | **Tercera fuente:** la ficha (`ProyectosView` → `sipDataService`) suma solo vales SIP |
| Ficha del proyecto TTE-C-0706 · MOD | 71 | Matriz oct: 131.190 | La MOD no pasa por vales SIP; por eso la ficha casi no la muestra. No es un error de mapeo de nómina |

## 9. Master Unificado (CIFRA OFICIAL, D11) frente al sistema (Externos, enero a junio de 2026)
Fuente: `datos_fuente/Master_Unificado_Junio_2026.xlsx`, hoja `Unificada` (ver `FUENTE_MASTER.md`).

| Categoría | Ene | Feb | Mar | Abr | May | Jun | Total ene–jun |
|---|---:|---:|---:|---:|---:|---:|---:|
| Materiales Directos | 1.204.740 | 888.379 | 846.359 | 480.039 | 301.568 | 480.876 | 4.201.962 |
| Servicios Directos | 144.566 | 178.897 | 296.831 | 108.933 | 115.232 | 1.645.192 | 2.489.651 |
| Mano de Obra Directa | 312.530 | 269.666 | 255.366 | 229.531 | 261.564 | 202.303 | 1.530.960 |
| Horas Máquina | 145.113 | 113.686 | 149.030 | 55.110 | 129.625 | 69.063 | 661.628 |
| Costos Indirectos | 171.125 | 171.125 | 171.125 | 173.433 | 180.590 | 185.129 | 1.052.527 |
| **Total Master** | **1.978.074** | **1.621.753** | **1.718.712** | **1.047.047** | **988.579** | **2.582.563** | **9.936.728** |
| Total Tablero (sistema) | 1.027.830 | 1.250.858 | 1.399.893 | 1.009.467 | 874.248 | 2.590.801 | 8.153.097 |
| Diferencia Master − Tablero | +950.244 | +370.895 | +318.819 | +37.580 | +114.331 | −8.238 | +1.783.631 |
| De la diferencia: filas "Normalización" | 588.207 | 200.701 | 193.871 | 106.992 | 1.874 | 250 | 1.091.895 |

Diferencia por categoría (Master − Tablero):

| Categoría | Ene | Feb | Mar | Abr | May | Jun |
|---|---:|---:|---:|---:|---:|---:|
| Materiales Directos | +936.095 | +356.435 | +281.015 | +15.028 | +117.879 | +7.528 |
| Servicios Directos | +16.421 | +16.811 | +65.965 | +17.528 | +39.498 | +5.860 |
| Mano de Obra Directa | 0 | 0 | 0 | 0 | 0 | 0 |
| Horas Máquina | 0 | 0 | 0 | 0 | 0 | 0 |
| Costos Indirectos | −2.272 | −2.351 | −28.162 | +5.023 | −43.046 | −21.626 |

**Lectura:**
- La MOD y las Horas Máquina coinciden exactamente con el sistema.
- La diferencia está en Materiales (sobre todo de enero a marzo), en Servicios y en Costos Indirectos.
- Casi dos tercios de la diferencia (1.091.895 USD) son filas de "Normalización", que el sistema excluye y el Master suma.
- El resto todavía no tiene explicación. **Por D11 manda el Master**; la diferencia queda documentada como ajuste de las tablas internas.
- En junio, el Master da 2.582.563 USD, el informe 2.567.942 USD y el Tablero 2.590.801 USD.
