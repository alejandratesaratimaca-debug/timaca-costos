import React, { createContext, useContext, useState, useCallback } from 'react';
import {
  CategoriaOficial,
  ClasificacionFiltro,
  NivelAgrupacionExplorador,
} from '../services/costosCentralService';

export type CategoriaExplorador = CategoriaOficial | 'Todas';

export interface MigaExplorador {
  id: string;
  etiqueta: string;
  nivel: 'origen' | 'categoria' | 'nivel1' | 'nivel2' | 'fuente';
  proyectoCuenta?: string;
  vozGasto?: string;
  itemTitulo?: string;
}

export interface AbrirExploradorParams {
  categoria: CategoriaExplorador;
  tituloOrigen: string;
  montoOrigenEsperado?: number;
  agruparPor?: NivelAgrupacionExplorador;
  incluirAjustes?: boolean;
  filtroProyectoCuenta?: string;
  clasificacionOverride?: ClasificacionFiltro;
  rutaBase?: Array<{ id: string; etiqueta: string }>;
}

export interface ExploradorAbiertoState extends AbrirExploradorParams {
  agruparPor: NivelAgrupacionExplorador;
  incluirAjustes: boolean;
  migas: MigaExplorador[];
  vistaFuenteActiva: {
    titulo: string;
    nodoClave1?: string;
    nodoClave2?: string;
    itemClave?: string;
  } | null;
}

interface ExploradorDetalleContextValue {
  estado: ExploradorAbiertoState | null;
  abrirExplorador: (params: AbrirExploradorParams) => void;
  cerrarExplorador: () => void;
  actualizarOpciones: (
    patch: Partial<Pick<ExploradorAbiertoState, 'agruparPor' | 'incluirAjustes' | 'filtroProyectoCuenta'>>
  ) => void;
  entrarARegistrosFuente: (params: {
    titulo: string;
    nodoClave1?: string;
    nodoClave2?: string;
    itemClave?: string;
  }) => void;
  navegarAMiga: (migaId: string) => void;
}

const ExploradorDetalleContext = createContext<ExploradorDetalleContextValue | undefined>(undefined);

export const ExploradorDetalleProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [estado, setEstado] = useState<ExploradorAbiertoState | null>(null);

  const abrirExplorador = useCallback((params: AbrirExploradorParams) => {
    const baseMigas: MigaExplorador[] = [
      ...(params.rutaBase || []).map((r) => ({
        id: r.id,
        etiqueta: r.etiqueta,
        nivel: 'origen' as const,
      })),
      {
        id: 'cat-raiz',
        etiqueta: params.categoria,
        nivel: 'categoria' as const,
      },
    ];

    if (params.filtroProyectoCuenta) {
      baseMigas.push({
        id: `proy-${params.filtroProyectoCuenta}`,
        etiqueta: params.filtroProyectoCuenta,
        nivel: 'nivel1',
        proyectoCuenta: params.filtroProyectoCuenta,
      });
    }

    setEstado({
      ...params,
      agruparPor: params.agruparPor || 'proyecto',
      incluirAjustes: Boolean(params.incluirAjustes),
      migas: baseMigas,
      vistaFuenteActiva: null,
    });
  }, []);

  const cerrarExplorador = useCallback(() => {
    setEstado(null);
  }, []);

  const actualizarOpciones = useCallback(
    (
      patch: Partial<
        Pick<ExploradorAbiertoState, 'agruparPor' | 'incluirAjustes' | 'filtroProyectoCuenta'>
      >
    ) => {
      setEstado((prev) => {
        if (!prev) return prev;
        const next: ExploradorAbiertoState = {
          ...prev,
          ...patch,
          vistaFuenteActiva: null,
        };
        const base = next.migas.filter((m) => m.nivel === 'origen' || m.nivel === 'categoria');
        if (next.filtroProyectoCuenta) {
          base.push({
            id: `proy-${next.filtroProyectoCuenta}`,
            etiqueta: next.filtroProyectoCuenta,
            nivel: 'nivel1',
            proyectoCuenta: next.filtroProyectoCuenta,
          });
        }
        next.migas = base;
        return next;
      });
    },
    []
  );

  const entrarARegistrosFuente = useCallback(
    (params: {
      titulo: string;
      nodoClave1?: string;
      nodoClave2?: string;
      itemClave?: string;
    }) => {
      setEstado((prev) => {
        if (!prev) return prev;
        const base = prev.migas.filter((m) => m.nivel !== 'fuente');
        base.push({
          id: 'reg-fuente',
          etiqueta: `Registros fuente · ${params.titulo}`,
          nivel: 'fuente',
          itemTitulo: params.titulo,
        });
        return {
          ...prev,
          migas: base,
          vistaFuenteActiva: params,
        };
      });
    },
    []
  );

  const navegarAMiga = useCallback((migaId: string) => {
    setEstado((prev) => {
      if (!prev) return prev;
      const idx = prev.migas.findIndex((m) => m.id === migaId);
      if (idx < 0) return prev;
      const target = prev.migas[idx];
      if (target.nivel === 'fuente') return prev;
      const nuevasMigas = prev.migas.slice(0, idx + 1);
      return {
        ...prev,
        migas: nuevasMigas,
        filtroProyectoCuenta:
          target.nivel === 'categoria' || target.nivel === 'origen'
            ? undefined
            : target.proyectoCuenta ?? prev.filtroProyectoCuenta,
        vistaFuenteActiva: null,
      };
    });
  }, []);

  return (
    <ExploradorDetalleContext.Provider
      value={{
        estado,
        abrirExplorador,
        cerrarExplorador,
        actualizarOpciones,
        entrarARegistrosFuente,
        navegarAMiga,
      }}
    >
      {children}
    </ExploradorDetalleContext.Provider>
  );
};

export function useExploradorDetalle(): ExploradorDetalleContextValue {
  const ctx = useContext(ExploradorDetalleContext);
  if (!ctx) {
    throw new Error('useExploradorDetalle debe usarse dentro de ExploradorDetalleProvider');
  }
  return ctx;
}
