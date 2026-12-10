import React, { useEffect, useState } from 'react';
import { supabase } from '../lib/supabaseClient';

/**
 * Cuando la persona abre el enlace del correo "Restablecer contraseña" de Supabase,
 * Supabase avisa con el evento PASSWORD_RECOVERY. Aquí se le pide la clave nueva.
 */
export const RecuperarClaveModal: React.FC = () => {
  const [abierto, setAbierto] = useState(false);
  const [clave, setClave] = useState('');
  const [clave2, setClave2] = useState('');
  const [mensaje, setMensaje] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    if (!supabase) return;
    try {
      if (typeof window !== 'undefined' && window.location.hash.includes('type=recovery')) setAbierto(true);
    } catch {
      // sin acceso a la URL: se espera el evento
    }
    const { data } = supabase.auth.onAuthStateChange((evento) => {
      if (evento === 'PASSWORD_RECOVERY') setAbierto(true);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  if (!abierto || !supabase) return null;

  const guardar = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (clave.length < 8) {
      setError('La clave debe tener al menos 8 caracteres.');
      return;
    }
    if (clave !== clave2) {
      setError('Las dos claves no coinciden.');
      return;
    }
    setGuardando(true);
    const { error: err } = await supabase!.auth.updateUser({ password: clave });
    setGuardando(false);
    if (err) {
      setError(`No se pudo guardar la clave: ${err.message}`);
      return;
    }
    setMensaje('Listo. Tu clave nueva quedó guardada. Ya puedes usar SIGMA.');
    try {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    } catch {
      // nada
    }
  };

  return (
    <div className="fixed inset-0 z-[200] bg-slate-900/60 flex items-center justify-center p-4">
      <div className="w-full max-w-sm bg-white rounded-2xl shadow-2xl p-6">
        <h2 className="text-lg font-bold text-slate-900">Crear clave nueva</h2>
        {mensaje ? (
          <>
            <p className="mt-3 text-sm text-emerald-700">{mensaje}</p>
            <button
              type="button"
              onClick={() => setAbierto(false)}
              className="mt-5 w-full py-2.5 rounded-xl bg-[#020C54] text-white text-sm font-bold"
            >
              Entrar
            </button>
          </>
        ) : (
          <form onSubmit={guardar} className="mt-3 space-y-3">
            <p className="text-xs text-slate-500">Escribe tu clave nueva dos veces.</p>
            <input
              type="password"
              value={clave}
              onChange={(e) => setClave(e.target.value)}
              placeholder="Clave nueva"
              autoComplete="new-password"
              className="w-full px-3 py-2.5 border border-slate-300 rounded-xl text-sm"
            />
            <input
              type="password"
              value={clave2}
              onChange={(e) => setClave2(e.target.value)}
              placeholder="Repite la clave nueva"
              autoComplete="new-password"
              className="w-full px-3 py-2.5 border border-slate-300 rounded-xl text-sm"
            />
            {error && <p className="text-xs text-red-600">{error}</p>}
            <button
              type="submit"
              disabled={guardando}
              className="w-full py-2.5 rounded-xl bg-[#020C54] text-white text-sm font-bold disabled:opacity-60"
            >
              {guardando ? 'Guardando…' : 'Guardar clave nueva'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
