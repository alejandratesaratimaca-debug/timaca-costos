# Carga de Proyectos Internos (Etapa 11A)

Pobla en Supabase las dos tablas aditivas de Proyectos Internos sin datos personales (D17):

1. `sigma_internos_reclasif_nic16`: lista de equipos × meses reclasificados de Mantto. Flota (OPEX) a CAPEX (Activos Productivos) tomada de `public/data/daniela/capex_2026_*.json` (`activosProductivos.activosCapexMes`), **sin guardar montos de la Suite**.
2. `sigma_internos_mod_eco`: horas hombre y costo de nómina de ECO desde julio 2026 (`public/data/daniela/horas_hombre_2026_*.json`, `registrosDetalle`), **agregados por `(anio, mes, semana, clasificacion, cuenta_aux, tipo_equipo)`** con conteo `trabajadores_distintos` (sin nombres, cédulas ni tarifas individuales).

## Ejecución (Daniela o Alejandra)
1. Aplicar en Supabase SQL Editor la migración `supabase/migrations/20261211_sigma_internos_reclasif_mod.sql`.
2. Tener en `.env` local `VITE_SUPABASE_URL` y `SUPABASE_SERVICE_ROLE_KEY`.
3. Ejecutar:
   ```bash
   npx tsx scripts/internos/cargar_internos_supabase.ts
   ```
