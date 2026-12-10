# AGENTS.md · SIGMA (timaca-costos)

Este repositorio lo trabajan **tres personas, cada una con su propio Antigravity: Jessica, Daniela y Alejandra**. Los agentes no se ven entre sí. **Se coordinan solo a través de este repositorio**, con los archivos de `docs/sigma/`. Sigue este protocolo en cada sesión.

## Proyecto
SIGMA – Sistema de Gestión y Auditoría de Costos TIMACA. React + TypeScript + Supabase, desplegado en Vercel.
- Especificación: `docs/sigma/CONTEXTO.md`. Lee **solo las secciones que indique el prompt de la etapa**.
- Mapa del código: `docs/sigma/DIAGNOSTICO.md`. Úsalo en vez de explorar todo el repositorio.

## Archivos locales (no se suben al repositorio)
El repositorio es **público**. Las plantillas PPT y las capturas con cifras viven **solo en la PC de cada una**: `templates/` (las 2 presentaciones de junio), `docs/sigma/referencias/` (pizarra y capturas) y `datos_fuente/` (Master Unificado, `LINEA_BASE.md` con todas las cifras, Excel de conciliación y `AJUSTES_CONCILIACION_2026_ENE_JUN.csv`). Las tres carpetas están en `.gitignore`. **Nunca subas cifras de costos, contraseñas ni datos de personal**: ni en archivos, ni en mensajes de commit, ni en pull requests (D17). Si una etapa necesita una plantilla que no está en tu PC, pídela al usuario.

## Documentos previos del repositorio
`PROMPT_CONTINUACION_ANTIGRAVITY_TIMACA.md`, `RESUMEN_SISTEMA_WEB_TIMACA_DANIELA.md` e `INTEGRACION_DOTACION.md` contienen reglas de negocio vigentes. Respétalas. Si contradicen a `CONTEXTO.md`, pregunta antes de decidir. La raíz del repositorio tiene cientos de scripts sueltos (`check_*`, `audit_*`, `patch_*`…): no los recorras salvo que la etapa lo requiera; `DIAGNOSTICO.md` indica cuáles importan.

## Archivos de coordinación (`docs/sigma/`)
| Archivo | Uso |
|---|---|
| `CONTEXTO.md` | Especificación. No se edita sin acuerdo de las tres. |
| `DECISIONES.md` | Decisiones aprobadas (D) y pendientes (P). No las cambies; si una pendiente te bloquea, pregunta. |
| `PLAN.md` | Etapas, dependencias, responsable, estado, rama, archivos en uso y solicitudes. |
| `BITACORA.md` | Registro de cambios. Solo se agregan entradas al final; nunca se borra nada. |
| `LINEA_BASE.md` | Índice. Las cifras están en `datos_fuente/LINEA_BASE.md` (solo local). |
| `DIAGNOSTICO.md` | Mapa de la arquitectura actual. |

## Protocolo de cada etapa

**Al iniciar**
1. Registra quién te habla (Jessica, Daniela o Alejandra). Si no lo dijo, pregúntalo.
2. `git pull` de la rama `reestructuracion-sigma`.
3. Lee `PLAN.md`, `DECISIONES.md` y las últimas 10 entradas de `BITACORA.md`.
4. Si la etapa depende de otra que no está **Cerrada**, detente y avisa.
5. Si otra etapa **En curso** tiene en uso un archivo que necesitas, no lo toques. Anota tu necesidad en `PLAN.md → Solicitudes` y avisa.
6. Crea la rama `etapa-N-tema` desde `reestructuracion-sigma`. Marca la etapa como "En curso – {nombre}" y lista los archivos que vas a tocar. Haz commit y push de `PLAN.md` de inmediato: eso reserva la etapa para las demás.
7. Presenta el plan de la etapa (qué harás y qué archivos tocarás) y **espera aprobación** antes de modificar código.

**Durante**
- Trabaja solo dentro del alcance de la etapa.
- Los componentes comunes son: filtros globales, servicio central de costos, Explorador de Detalle y formato de números. Los crean las etapas 1 y 2; las demás los usan sin modificarlos. Si necesitas cambiarlos, anótalo en Solicitudes.
- Haz commits pequeños con el prefijo `[Etapa N]`.
- **Nunca uses `git add .`, `git add -A` ni `git commit -a`.** Agrega solo, por nombre, los archivos de la etapa. En la raíz hay muchos archivos sin seguimiento (scripts sueltos, respaldos JSON) que no deben subirse.
- Si la conversación se alarga, guarda el avance en `BITACORA.md` y `PLAN.md` para poder seguir en una conversación nueva.

**Al cerrar**
1. Compara contra `LINEA_BASE.md` los totales que toca la etapa y reporta cualquier diferencia.
2. Agrega una entrada en `BITACORA.md` con este formato:
   `## AAAA-MM-DD · Etapa N · {nombre}` → Qué cambió · Archivos · Cómo probar · Diferencias vs. línea base · Pendientes.
3. Marca la etapa como "En revisión" en `PLAN.md`, haz push y abre un Pull Request hacia `reestructuracion-sigma` (**nunca hacia `main`**). La etapa pasa a "Cerrada" cuando otra de las tres la revisa y se fusiona.
4. Entrega al usuario un resumen corto y el enlace del Preview de Vercel.

## Reglas que no se rompen (detalle en CONTEXTO.md §1)
- Nada a producción ni a `main`: solo ramas y Preview.
- No borrar funcionalidades ni datos. Lo que sale de la vista gerencial se mueve a "SIP · Uso interno".
- No alterar tablas ni columnas existentes de Supabase, ni registros de producción. Lo nuevo va por migración aditiva aprobada.
- No cambiar fórmulas ni la clasificación contable fuera de `DECISIONES.md`.
- No inventar datos ni explicaciones: se usa "Pendiente de carga" o "Información no disponible".
- Las discrepancias se reportan, no se corrigen en silencio.
- Todo en español y con números en formato venezolano (`1.234.567`, `65,4 %`).
- Ahorra tokens: lee secciones, no archivos completos; edita lo puntual en vez de reescribir archivos enteros; no repitas el diagnóstico.
