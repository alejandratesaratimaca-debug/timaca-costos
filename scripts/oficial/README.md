# Scripts oficiales · Master Unificado (Etapa 1B)

Convierte la hoja `Unificada` de `datos_fuente/Master_Unificado_Junio_2026.xlsx` en el dataset oficial (2024 → junio 2026) **sin datos personales**, aplica los ajustes de conciliación D16 y prepara la carga a Supabase.

## Requisitos locales
1. Tener en `datos_fuente/` (carpeta solo local, excluida por `.gitignore`):
   - `Master_Unificado_Junio_2026.xlsx`
   - `AJUSTES_CONCILIACION_2026_ENE_JUN.csv`
   - `LINEA_BASE.md`
2. Dependencias instaladas (`npm ci`).

## 1. Corrida en seco y generación local
```bash
npx tsx scripts/oficial/master_oficial.ts
```
Genera los archivos en `datos_fuente/salida_1b/`:
- `items.jsonl`: ítems 2024–junio 2026 sin `Apellidos y Nombres`, `Cargo`, `Supervisor` ni `solicitante`, más los registros de `Ajuste de conciliación`.
- `mod_hm_agregado.jsonl`: MOD agrupada por `cuenta × semana` (monto, horas y cantidad de trabajadores distintos) y, para cuentas internas si existen, también por `tipo_equipo × semana`; HM agrupada por `cuenta × tipo_equipo`.
- `totales_mes.json`: totales por `año × mes × clasificación × categoría × tipo_linea`.
- `totales_cuenta.json`: totales por `año × mes × clasificación × cuenta_aux × categoría × tipo_linea`.
- `ajustes_conciliacion.json`: líneas aplicadas del CSV de conciliación.
- `corrida_en_seco.md`: comparación contra `datos_fuente/LINEA_BASE.md` §9, §11 y §12.

## 2. Migración y carga en Supabase (Alejandra, tras aprobación)
1. Aplicar en Supabase (SQL Editor) la migración aditiva:
   `supabase/migrations/20261209_sigma_oficial_master.sql`
2. Configurar en `.env` local (nunca subir al repositorio):
   ```env
   VITE_SUPABASE_URL="https://tu-proyecto.supabase.co"
   SUPABASE_SERVICE_ROLE_KEY="tu-service-role-key"
   ```
3. Ejecutar la carga:
   ```bash
   npx tsx scripts/oficial/cargar_supabase.ts
   ```
