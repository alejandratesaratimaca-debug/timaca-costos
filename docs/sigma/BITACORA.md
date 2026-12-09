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
