import json
import os
import shutil
import sqlite3
import sys
import tempfile
import time
from datetime import datetime, timezone, timedelta

DANIELA_BACKEND = r"Y:\Costos Master\sistema-costos-timaca\backend"
DANIELA_DATA = os.path.join(DANIELA_BACKEND, "data")
WORKSPACE_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_DANIELA_DIR = os.path.join(WORKSPACE_ROOT, "public", "data", "daniela")
OUT_SIP_DIR = os.path.join(WORKSPACE_ROOT, "public", "data", "sip")

MONTHS_2026 = [
    "enero", "febrero", "marzo", "abril", "mayo", "junio",
    "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
]


def write_json(path, data):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, separators=(",", ":"))
    return os.path.getsize(path)


def copy_snapshot(src_dir, dst_dir):
    os.makedirs(dst_dir, exist_ok=True)
    for name in os.listdir(src_dir):
        if name == "unificada.db" or name.startswith("unificada.db-") or name in ("store.json", "google_sheets_eco_cache.json", "catalogo.json"):
            src = os.path.join(src_dir, name)
            if os.path.isfile(src):
                shutil.copy2(src, os.path.join(dst_dir, name))


def format_ddmmyyyy(iso_str):
    if not iso_str:
        return ""
    s = str(iso_str).strip()
    if len(s) >= 10 and s[4] == "-" and s[7] == "-":
        return f"{s[8:10]}/{s[5:7]}/{s[0:4]}"
    return s


def export_sigma_clean_month(conn, mes):
    cur = conn.cursor()
    cur.execute(
        """
        SELECT id, almacen, numero, pedido, fecha, codigo, descripcion, cantidad, unidad,
               cuenta_aux, ceco, precio_dolar, precio_final, total_usd, solicitante, motivo,
               estatus_sip, datos_descripcion, datos_tipo_costo, datos_tipo_equipo, ajuste
        FROM master_unificado
        WHERE ano = 2026 AND LOWER(TRIM(nombre_mes)) = ?
          AND (numero LIKE 'DP%' OR (COALESCE(sc, '') = '' AND COALESCE(oc, '') = '' AND tipo = 'Materiales Directos'))
        ORDER BY fecha DESC, id DESC
        """,
        (mes,),
    )
    consumos = []
    for r in cur.fetchall():
        cant = float(r[7] or 0)
        tot = float(r[13] or 0)
        unit = float(r[12] or r[11] or (tot / cant if cant else 0))
        ajuste = r[20] or ""
        consumos.append({
            "id": r[0],
            "almacen": r[1] or "ALMCE",
            "numero": r[2] or "",
            "fecha": format_ddmmyyyy(r[4]),
            "codigo": r[5] or "",
            "material": r[5] or "",
            "descripcion": r[6] or "",
            "cantidad": cant,
            "unidad": r[8] or "UND",
            "ctaauxi": r[9] or "",
            "cuentaAuxiliar": r[9] or "",
            "ceco": r[10] or "",
            "centroCosto": r[10] or "",
            "costoDolar": unit,
            "totalUSD": tot,
            "costoprom": unit,
            "solicitante": r[14] or "",
            "motivo": r[15] or "",
            "pedido": r[3] or "",
            "estatus": r[16] or "FINALIZADO",
            "descripcionCuenta": r[17] or "",
            "datosTipoCosto": r[18] or "",
            "datosTipoEquipo": r[19] or "",
            "estrella": "CORREGIDO" in ajuste.upper() or "RECLASIFICADO" in ajuste.upper(),
            "detalleEdicion": ajuste,
        })

    cur.execute(
        """
        SELECT sc, oc, fecha, fecha_oc, fecha_solicitud, posicion, renglon, codigo, descripcion,
               cantidad_solicitada, cantidad_oc, cantidad_recibida, unidad, precio_unitario, precio_bs,
               total_usd, proveedor, comprador, solicitante, condicion, estatus_oc, estatus_sc,
               recepcion, cuenta_aux, datos_descripcion, datos_tipo_costo, tipo, motivo, ajuste
        FROM sip_compras
        WHERE ano = 2026 AND LOWER(TRIM(nombre_mes)) = ?
          AND UPPER(TRIM(COALESCE(estatus_oc, ''))) NOT IN ('ANULADO', 'ANULADA', 'RECHAZADA')
          AND UPPER(TRIM(COALESCE(estatus_sc, ''))) NOT IN ('ANULADO', 'ANULADA', 'RECHAZADA')
        ORDER BY fecha DESC, id DESC
        """,
        (mes,),
    )
    compras = []
    for r in cur.fetchall():
        cant_oc = float(r[10] or r[9] or 0)
        cant_rec = float(r[11] or 0)
        tot = float(r[15] or 0)
        precio = float(r[13] or (tot / cant_oc if cant_oc else 0))
        estatus_oc = (r[20] or r[21] or "").strip().upper()
        recep = (r[22] or "").strip()
        if recep and not estatus_oc:
            estatus_oc = "RECEPCIONADA"
        ajuste = r[28] or ""
        compras.append({
            "SC": r[0] or "",
            "solicitud": r[0] or "",
            "OC": r[1] or "",
            "numero": r[1] or r[0] or "",
            "fecha": format_ddmmyyyy(r[2] or r[3] or r[4]),
            "posicion": r[5] or "",
            "renglon": r[6] or "",
            "codigo": r[7] or "",
            "material": r[7] or "",
            "descripcion": r[8] or "",
            "cantidad": cant_oc,
            "cantOC": cant_oc,
            "cantidadRecibida": cant_rec,
            "unidad": r[12] or "UND",
            "precioBs": float(r[14] or precio),
            "precio": precio,
            "TotalD": tot,
            "total": tot,
            "proveedor": r[16] or "",
            "comprador": r[17] or "Procura SIP",
            "solicitante": r[18] or r[17] or "",
            "condicion": r[19] or "",
            "estatus": estatus_oc,
            "estatusOC": estatus_oc,
            "siglas": estatus_oc,
            "recepcion": recep,
            "cuenta": r[23] or "",
            "descripcionCuenta": r[24] or "",
            "datosTipoCosto": r[25] or "",
            "tipo": r[26] or "",
            "motivo": r[27] or "",
            "estrella": "CORREGIDO" in ajuste.upper() or "RECLASIFICADO" in ajuste.upper(),
            "detalleEdicion": ajuste,
        })

    return {
        "generadoEl": datetime.now(timezone(timedelta(hours=-4))).isoformat(),
        "fuente": "Daniela unificada.db (SIP Real + Clasificación Oficial)",
        "mes": mes,
        "consumos": consumos,
        "compras": compras,
    }


def export_unificada_month(conn, mes):
    conn.row_factory = sqlite3.Row
    cur = conn.cursor()
    cur.execute(
        """
        SELECT id, tipo, almacen, fecha, numero, pedido, cuenta_aux, ceco, codigo, descripcion,
               cantidad, unidad, solicitante, motivo, ajuste, categoria, precio_final, total_usd,
               precio_dolar, semana, fecha_hasta, apellidos_nombres, cargo, supervisor,
               area_ubicacion, tarifa, actividad, tiempo_total, equipo, posesion, tipo_equipo,
               linea_prod_desc, agrupador_linea, linea_produccion, datos_descripcion,
               datos_tipo_costo, datos_tipo_equipo, datos_codigo_sysman, datos_zona,
               ano, nombre_mes, sc, oc, recepcion, estatus_sip
        FROM master_unificado
        WHERE ano = 2026 AND LOWER(TRIM(nombre_mes)) = ?
        ORDER BY fecha DESC, id DESC
        """,
        (mes,),
    )
    items = [dict(row) for row in cur.fetchall()]
    mat_total = serv_total = mdo_total = hm_total = ind_total = 0.0
    ext_total = int_total = opex_total = admon_total = 0.0
    gran_total = 0.0
    for r in items:
        val = float(r.get("total_usd") or 0)
        gran_total += val
        t = (r.get("tipo") or "").upper()
        if "MATERIAL" in t:
            mat_total += val
        elif "SERV" in t or "COMP" in t:
            serv_total += val
        elif "MANO DE OBRA" in t or "MDO" in t:
            mdo_total += val
        elif "HORA" in t or "MAQ" in t or "HM" in t:
            hm_total += val
        elif "INDIRECTO" in t or "CIF" in t:
            ind_total += val

        c = (r.get("datos_tipo_costo") or "").upper()
        if "EXTERNO" in c:
            ext_total += val
        elif "OPEX" in c or "FLOTA" in c or "INFRA" in c:
            opex_total += val
        elif "ADMON" in c or "SOCIO" in c:
            admon_total += val
        elif "INTERNO" in c:
            int_total += val

    return {
        "totales": {
            "total_count": len(items),
            "gran_total": round(gran_total, 2),
            "mat_total": round(mat_total, 2),
            "serv_total": round(serv_total, 2),
            "mdo_total": round(mdo_total, 2),
            "hm_total": round(hm_total, 2),
            "ind_total": round(ind_total, 2),
            "ext_total": round(ext_total, 2),
            "int_total": round(int_total, 2),
            "opex_total": round(opex_total, 2),
            "admon_total": round(admon_total, 2),
        },
        "page": 1,
        "limit": len(items),
        "items": items,
    }


def main():
    t_start = time.time()
    tmp_dir = tempfile.mkdtemp(prefix="daniela_snap_")
    try:
        print(f"[Sync] Copiando snapshot desde {DANIELA_DATA} a {tmp_dir}...")
        copy_snapshot(DANIELA_DATA, tmp_dir)

        sys.path.insert(0, DANIELA_BACKEND)
        import sipSyncService as sss
        import unificadaService as us

        db_path = os.path.join(tmp_dir, "unificada.db")
        store_path = os.path.join(tmp_dir, "store.json")
        sss.DB_PATH = us.DB_PATH = db_path
        sss.STORE_PATH = us.STORE_PATH = store_path
        us.DATA_DIR = tmp_dir
        us._CUENTAS_DEF_LAST_SYNC_TS = time.time() + 9999999

        handler = us.ApiHandler.__new__(us.ApiHandler)
        total_bytes = 0

        # 1. Cuentas Auxiliares Definiciones + Catalogo + Correcciones + Sheets Config
        cuentas_def = handler._query_cuentas_auxiliares_definiciones(force_refresh=False)
        total_bytes += write_json(os.path.join(OUT_DANIELA_DIR, "cuentas_auxiliares_definiciones.json"), cuentas_def)

        conn = sqlite3.connect(db_path)
        cur = conn.cursor()
        cur.execute(
            """
            SELECT DISTINCT
                TRIM(cuenta_aux) as cuenta,
                TRIM(COALESCE(datos_descripcion, descripcion, '')) as descripcion,
                TRIM(COALESCE(datos_tipo_equipo, tipo_equipo, '')) as tipo_equipo,
                TRIM(COALESCE(datos_tipo_costo, '')) as tipo_costo
            FROM master_unificado
            WHERE cuenta_aux IS NOT NULL AND TRIM(cuenta_aux) != ''
            GROUP BY TRIM(cuenta_aux)
            ORDER BY COUNT(*) DESC
            LIMIT 500
            """
        )
        cuentas_cat = [
            {"cuenta": r[0], "descripcion": r[1], "tipo_equipo": r[2], "tipo_costo": r[3]}
            for r in cur.fetchall()
        ]
        total_bytes += write_json(os.path.join(OUT_DANIELA_DIR, "cuentas_catalogo.json"), {"cuentas": cuentas_cat})

        corr_data = handler._query_informe_correcciones("2026", "todos", "todos")
        total_bytes += write_json(os.path.join(OUT_DANIELA_DIR, "informe_correcciones_2026.json"), corr_data)

        # 2. Exportar módulos gerenciales de Daniela por mes (2026)
        for mes in MONTHS_2026:
            print(f"[Sync] Exportando módulos 2026/{mes}...")
            total_bytes += write_json(os.path.join(OUT_DANIELA_DIR, f"resumen_ejecutivo_2026_{mes}.json"), handler._query_resumen_ejecutivo("2026", mes))
            total_bytes += write_json(os.path.join(OUT_DANIELA_DIR, f"capex_2026_{mes}.json"), handler._query_capex("2026", mes))
            total_bytes += write_json(os.path.join(OUT_DANIELA_DIR, f"mantto_activos_2026_{mes}.json"), handler._query_mantto_activos("2026", mes))
            total_bytes += write_json(os.path.join(OUT_DANIELA_DIR, f"mantto_gruas_2026_{mes}.json"), handler._query_mantto_gruas("2026", mes))
            total_bytes += write_json(os.path.join(OUT_DANIELA_DIR, f"mantto_infra_2026_{mes}.json"), handler._query_mantto_infra("2026", mes))
            total_bytes += write_json(os.path.join(OUT_DANIELA_DIR, f"admon_2026_{mes}.json"), handler._query_admon("2026", mes))
            total_bytes += write_json(os.path.join(OUT_DANIELA_DIR, f"horas_hombre_2026_{mes}.json"), handler._query_horas_hombre("2026", mes))

        # 3. Actualizar sigma_*_clean y unificada_* recientes en public/data/sip/
        for mes in ("octubre", "noviembre", "diciembre"):
            print(f"[Sync] Actualizando SIGMA SIP clean y Unificada para {mes}...")
            sigma_clean = export_sigma_clean_month(conn, mes)
            write_json(os.path.join(OUT_SIP_DIR, f"sigma_{mes}_clean.json"), sigma_clean)
            unif = export_unificada_month(conn, mes)
            write_json(os.path.join(OUT_SIP_DIR, f"unificada_{mes}.json"), unif)

        # 3B. Actualizar consumos.json (últimos 15k 2026 al día), compras.json (2026 al día), reclasificaciones.json (427), filtros_2026.json
        print("[Sync] Exportando consumos.json, compras.json, reclasificaciones.json y filtros_2026.json al corte actual...")
        cur.execute(
            """
            SELECT id, almacen, numero, pedido, fecha, nombre_mes, codigo, descripcion,
                   cantidad, unidad, cuenta_aux, solicitante, motivo, categoria,
                   precio_final, total_usd, ajuste
            FROM master_unificado
            WHERE ano = 2026 AND (numero LIKE 'DP%' OR (COALESCE(sc,'') = '' AND COALESCE(oc,'') = '' AND tipo = 'Materiales Directos'))
            ORDER BY fecha DESC, id DESC
            LIMIT 15000
            """
        )
        consumos_recent = [
            {
                "id": r[0],
                "almacen": r[1] or "ALMCE",
                "numero": r[2] or "",
                "pedido": r[3] or "",
                "fecha": r[4] or "",
                "nombre_mes": r[5] or "",
                "codigo": r[6] or "",
                "descripcion": r[7] or "",
                "cantidad": float(r[8] or 0),
                "unidad": r[9] or "UND",
                "cuentaAuxiliar": r[10] or "",
                "solicitante": r[11] or "S/D",
                "motivo": r[12] or "",
                "categoria": r[13] or "Materiales Directos",
                "costoUnitario": float(r[14] or 0),
                "totalUSD": float(r[15] or 0),
                "esReclasificado": "CORREGIDO" in (r[16] or "").upper(),
            }
            for r in cur.fetchall()
        ]
        write_json(os.path.join(OUT_SIP_DIR, "consumos.json"), consumos_recent)

        cur.execute(
            """
            SELECT id, almacen, sc, oc, fecha_solicitud, fecha_oc, fecha, nombre_mes,
                   codigo, descripcion, motivo, categoria, cantidad_solicitada, cantidad_oc,
                   cantidad_recibida, unidad, cuenta_aux, comprador, proveedor, solicitante,
                   precio_unitario, total_usd, estatus_sc, estatus_oc, tipo, recepcion, ajuste
            FROM sip_compras
            WHERE ano = 2026
            ORDER BY COALESCE(fecha, fecha_oc, fecha_solicitud) DESC, id DESC
            LIMIT 15000
            """
        )
        compras_recent = [
            {
                "id": r[0],
                "almacen": r[1] or "ALMSE",
                "solicitudCompra": r[2] or "",
                "ordenCompra": r[3] or "",
                "fechaSolicitud": r[4] or "",
                "fechaOC": r[5] or "",
                "fecha": r[6] or r[5] or r[4] or "",
                "nombre_mes": r[7] or "",
                "codigo": r[8] or "",
                "descripcion": r[9] or "",
                "motivo": r[10] or "",
                "categoria": r[11] or "SERVICIOS",
                "cantidadSolicitada": float(r[12] or 0),
                "cantidadOC": float(r[13] or 0),
                "cantidadRecepcionada": float(r[14] or 0),
                "unidad": r[15] or "UND",
                "cuentaAuxiliar": r[16] or "",
                "comprador": r[17] or "Procura SIP",
                "proveedor": r[18] or "",
                "solicitante": r[19] or "",
                "precioUnitario": float(r[20] or 0),
                "totalUSD": float(r[21] or 0),
                "estatusSC": r[22] or "",
                "estatusOC": r[23] or "",
                "tipo": r[24] or "",
                "recepcion": r[25] or "",
                "esReclasificado": "CORREGIDO" in (r[26] or "").upper(),
            }
            for r in cur.fetchall()
        ]
        write_json(os.path.join(OUT_SIP_DIR, "compras.json"), compras_recent)

        # Catálogo filtros 2026 actualizado directo desde SQLite
        cur.execute("SELECT DISTINCT ano FROM master_unificado WHERE ano IS NOT NULL ORDER BY ano DESC")
        f_anos = [r[0] for r in cur.fetchall()]
        cur.execute("SELECT LOWER(TRIM(nombre_mes)), COUNT(*), COALESCE(SUM(total_usd),0) FROM master_unificado WHERE ano=2026 AND nombre_mes IS NOT NULL GROUP BY LOWER(TRIM(nombre_mes))")
        f_meses = [{"nombre_mes": r[0], "count": r[1], "total": round(float(r[2] or 0), 2)} for r in cur.fetchall() if r[0]]
        cur.execute("SELECT DISTINCT tipo FROM master_unificado WHERE ano=2026 AND tipo IS NOT NULL AND TRIM(tipo)!=''")
        f_tipos = [r[0] for r in cur.fetchall()]
        cur.execute("SELECT DISTINCT datos_tipo_costo FROM master_unificado WHERE ano=2026 AND datos_tipo_costo IS NOT NULL AND TRIM(datos_tipo_costo)!=''")
        f_clasif = [r[0] for r in cur.fetchall()]
        cur.execute("SELECT DISTINCT TRIM(COALESCE(datos_tipo_equipo, tipo_equipo, '')) FROM master_unificado WHERE ano=2026")
        f_tipos_eq = sorted([r[0] for r in cur.fetchall() if r[0] and r[0] != '-'])
        cur.execute("SELECT UPPER(TRIM(cuenta_aux)), MAX(COALESCE(datos_descripcion,'')), MAX(COALESCE(datos_tipo_costo,'')), COUNT(*), COALESCE(SUM(total_usd),0) FROM master_unificado WHERE ano=2026 AND COALESCE(cuenta_aux,'')!='' GROUP BY UPPER(TRIM(cuenta_aux)) ORDER BY 5 DESC")
        f_cuentas = [{"cuenta_aux": r[0], "datos_descripcion": r[1], "datos_tipo_costo": r[2], "count": r[3], "total": round(float(r[4] or 0), 2)} for r in cur.fetchall()]
        cur.execute("SELECT COALESCE(categoria,'Sin Categoría'), COUNT(*), COALESCE(SUM(total_usd),0) FROM master_unificado WHERE ano=2026 GROUP BY COALESCE(categoria,'Sin Categoría') ORDER BY 2 DESC")
        f_cats = [{"categoria": r[0], "count": r[1], "total": round(float(r[2] or 0), 2)} for r in cur.fetchall()]
        cur.execute("SELECT DISTINCT categoria FROM master_unificado WHERE ano=2026 AND COALESCE(categoria,'')!='' AND (numero LIKE 'DP%' OR (COALESCE(sc,'')='' AND COALESCE(oc,'')='' AND tipo='Materiales Directos'))")
        f_cats_cons = sorted([r[0] for r in cur.fetchall()])
        cur.execute("SELECT DISTINCT categoria FROM sip_compras WHERE ano=2026 AND COALESCE(categoria,'')!=''")
        f_cats_comp = sorted([r[0] for r in cur.fetchall()])
        write_json(os.path.join(OUT_SIP_DIR, "filtros_2026.json"), {
            "anos": f_anos,
            "meses": f_meses,
            "tipos": f_tipos,
            "clasificaciones": f_clasif,
            "tipos_equipo": f_tipos_eq,
            "cuentas": f_cuentas,
            "categorias": f_cats,
            "categorias_consumos": f_cats_cons,
            "categorias_compras": f_cats_comp,
        })

        # 4. Actualizar status.json y metadata con los mismos conteos 2026 que server.cjs
        cur.execute(
            """
            SELECT COUNT(*) FROM master_unificado
            WHERE ano = 2026 AND (numero LIKE 'DP%' OR (COALESCE(sc,'') = '' AND COALESCE(oc,'') = '' AND tipo = 'Materiales Directos'))
            """
        )
        consumos_2026 = cur.fetchone()[0]
        cur.execute("SELECT COUNT(*) FROM sip_compras WHERE ano = 2026")
        compras_2026 = cur.fetchone()[0]
        with open(store_path, "r", encoding="utf-8") as sf:
            store_obj = json.load(sf)
        reclasif_dict = store_obj.get("reclasificaciones", {})
        reclasif_count = len(reclasif_dict)
        reclasif_list = sorted(
            list(reclasif_dict.values()),
            key=lambda x: str(x.get("fecha") or ""),
            reverse=True,
        )
        write_json(os.path.join(OUT_SIP_DIR, "reclasificaciones.json"), reclasif_list)

        cur.execute(
            """
            SELECT
                SUM(CASE WHEN tipo = 'Materiales Directos' THEN 1 ELSE 0 END),
                SUM(CASE WHEN tipo = 'Servicios' THEN 1 ELSE 0 END),
                ROUND(COALESCE(SUM(total_usd), 0), 2)
            FROM master_unificado
            WHERE ano = 2026 AND LOWER(TRIM(nombre_mes)) = 'noviembre'
            """
        )
        nov_mat, nov_srv, nov_usd = cur.fetchone()
        cur.execute(
            """
            SELECT COUNT(*), ROUND(COALESCE(SUM(total_usd), 0), 2)
            FROM master_unificado
            WHERE ano = 2026 AND LOWER(TRIM(nombre_mes)) = 'diciembre'
            """
        )
        dic_cnt, dic_usd = cur.fetchone()
        conn.close()

        status_obj = {
            "sipConnected": True,
            "sipHost": "sip.timaca.com (Sincronizado desde Daniela unificada.db)",
            "sipUser": "drivero",
            "lastSync": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.000Z"),
            "totalConsumos": int(consumos_2026 or 0),
            "totalCompras": int(compras_2026 or 0),
            "totalReclasificaciones": int(reclasif_count or 0),
            "totalConsumosNoviembre": int(nov_mat or 0),
            "totalServiciosNoviembre": int(nov_srv or 0),
            "totalNoviembre": int((nov_mat or 0) + (nov_srv or 0)),
            "totalNoviembreUSD": float(nov_usd or 0),
            "totalDiciembre": int(dic_cnt or 0),
            "totalDiciembreUSD": float(dic_usd or 0),
        }
        write_json(os.path.join(OUT_SIP_DIR, "status.json"), status_obj)
        write_json(os.path.join(OUT_DANIELA_DIR, "status.json"), status_obj)

        print(f"[Sync] Completado en {time.time() - t_start:.1f}s. Total public/data/daniela: {total_bytes / (1024*1024):.2f} MB")
    finally:
        shutil.rmtree(tmp_dir, ignore_errors=True)


if __name__ == "__main__":
    main()
