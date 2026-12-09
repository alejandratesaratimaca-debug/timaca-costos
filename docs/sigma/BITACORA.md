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
