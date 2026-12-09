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
