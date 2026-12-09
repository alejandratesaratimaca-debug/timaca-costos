/**
 * Inicio de sesión de SIGMA con Supabase Auth.
 * Cada persona entra con su correo y su contraseña; el rol y los permisos viven en public.sigma_perfiles
 * (ver supabase/migrations/20261008_sigma_acceso_y_dotacion.sql). Ninguna contraseña se guarda en el código.
 */
import { supabase } from './supabaseClient';
import { USUARIOS_INICIALES_TIMACA, type PermisosUsuario, type RolUsuario, type UsuarioSistema } from '../types/usuarios';

interface PerfilFila {
  id?: string;
  user_id: string;
  correo?: string | null;
  nombre: string | null;
  usuario?: string | null;
  cargo?: string | null;
  departamento?: string | null;
  rol: RolUsuario;
  estado?: 'Activo' | 'Inactivo' | null;
  permisos?: Partial<PermisosUsuario> | null;
  avatar_color?: string | null;
  cuentas_asignadas?: string[] | null;
  proyectos_nombres?: string[] | null;
  ultimo_acceso?: string | null;
}

const PERMISOS_VACIOS: PermisosUsuario = {
  canEditSalidas: false,
  canCreateSalidas: false,
  canDeleteSalidas: false,
  canImportFiles: false,
  canAuditManoObra: false,
  canExportExcel: false,
  canManageUsers: false,
};

const PERMISOS_ADMIN: PermisosUsuario = {
  canEditSalidas: true,
  canCreateSalidas: true,
  canDeleteSalidas: true,
  canImportFiles: true,
  canAuditManoObra: true,
  canExportExcel: true,
  canManageUsers: true,
  canValidarImputaciones: true,
  canEditInternos: true,
  canEditExternos: true,
  canEditHerramientas: true,
  canEditDotacion: true,
  canEditSIPPmh: true,
  canEditSeguridad: true,
  canEditCertificados: true,
  ambitoEdicion: 'todo',
};

function requerirSupabase() {
  if (!supabase) {
    throw new Error('SIGMA no está conectado a Supabase. Revisa VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY.');
  }
  return supabase;
}

function buscarPlantillaPerfil(p: PerfilFila, correo: string): UsuarioSistema | undefined {
  const normUser = (p.usuario || '').trim().toLowerCase();
  const normEmail = correo.trim().toLowerCase();
  return USUARIOS_INICIALES_TIMACA.find(
    u =>
      (Boolean(normUser) && u.usuario?.toLowerCase() === normUser) ||
      (Boolean(normEmail) && u.correo.toLowerCase() === normEmail)
  );
}

export function perfilAUsuario(p: PerfilFila, emailFallback?: string): UsuarioSistema {
  const correo = p.correo || emailFallback || '';
  const plantilla = buscarPlantillaPerfil(p, correo);
  const permisosBase =
    p.permisos && Object.keys(p.permisos).length > 0
      ? p.permisos
      : plantilla?.permisos || (p.rol === 'Administrador' ? PERMISOS_ADMIN : {});

  return {
    id: p.user_id,
    nombre: p.nombre || correo || plantilla?.nombre || 'Usuario SIGMA',
    correo: correo || plantilla?.correo || '',
    cargo: p.cargo || plantilla?.cargo || '',
    departamento: p.departamento || plantilla?.departamento || '',
    rol: p.rol,
    estado: p.estado === 'Inactivo' ? 'Inactivo' : 'Activo',
    permisos: { ...PERMISOS_VACIOS, ...permisosBase },
    ultimoAcceso: p.ultimo_acceso ? new Date(p.ultimo_acceso).toLocaleString('es-VE') : 'Sin registro',
    avatarColor: p.avatar_color || plantilla?.avatarColor || 'bg-blue-600',
    usuario: p.usuario || plantilla?.usuario || undefined,
    cuentasAsignadas: p.cuentas_asignadas || plantilla?.cuentasAsignadas || undefined,
    proyectosNombres: p.proyectos_nombres || plantilla?.proyectosNombres || undefined,
  };
}

function traducir(mensaje: string): string {
  if (/invalid login credentials/i.test(mensaje)) return 'Correo o contraseña incorrectos.';
  if (/email not confirmed/i.test(mensaje)) return 'Tu correo aún no está confirmado. Revisa la invitación que te llegó.';
  if (/rate limit|too many/i.test(mensaje)) return 'Demasiados intentos. Espera unos minutos e intenta de nuevo.';
  return mensaje;
}

export async function cargarPerfil(userId: string, emailFallback?: string): Promise<UsuarioSistema> {
  const sb = requerirSupabase();
  const { data, error } = await sb.from('sigma_perfiles').select('*').eq('user_id', userId).maybeSingle();
  if (error) throw new Error('No se pudo leer tu perfil de SIGMA: ' + error.message);
  if (!data) throw new Error('Tu usuario no tiene perfil en SIGMA. Pídele a la administradora que lo active.');
  return perfilAUsuario(data as PerfilFila, emailFallback);
}

export async function iniciarSesion(correo: string, clave: string): Promise<UsuarioSistema> {
  const norm = correo.trim().toLowerCase();
  const normalizedEmail = norm.includes('@') ? norm : `${norm}@timaca.com.ve`;

  const sb = requerirSupabase();
  const { data, error } = await sb.auth.signInWithPassword({ email: normalizedEmail, password: clave });
  if (error || !data.user) {
    throw new Error(traducir(error?.message || 'Correo o contraseña incorrectos.'));
  }

  const usuario = await cargarPerfil(data.user.id, data.user.email || normalizedEmail);
  if (usuario.estado === 'Inactivo') {
    try {
      await sb.auth.signOut();
    } catch {}
    throw new Error('Este usuario está inactivo. Contacta a la administradora.');
  }

  try {
    await sb.rpc('sigma_marcar_acceso');
  } catch {
    // RPC opcional: no bloquea el acceso si la función aún no existe en Supabase.
  }

  localStorage.setItem('TIMACA_AUTH_USER', JSON.stringify(usuario));
  localStorage.setItem('TIMACA_ACTIVE_USER_ID', usuario.id);
  return usuario;
}

export async function restaurarSesion(): Promise<UsuarioSistema | null> {
  if (!supabase) return null;
  try {
    const { data } = await supabase.auth.getSession();
    if (data?.session?.user) {
      const usuario = await cargarPerfil(data.session.user.id, data.session.user.email || undefined);
      if (usuario.estado === 'Activo') {
        localStorage.setItem('TIMACA_AUTH_USER', JSON.stringify(usuario));
        localStorage.setItem('TIMACA_ACTIVE_USER_ID', usuario.id);
        return usuario;
      }
    }
  } catch {}

  localStorage.removeItem('TIMACA_AUTH_USER');
  localStorage.removeItem('TIMACA_ACTIVE_USER_ID');
  return null;
}

export async function cerrarSesion(): Promise<void> {
  localStorage.removeItem('TIMACA_AUTH_USER');
  localStorage.removeItem('TIMACA_ACTIVE_USER_ID');
  try {
    await fetch('/dotacion/sso/salir', { credentials: 'same-origin' });
  } catch {}
  if (supabase) {
    try { await supabase.auth.signOut(); } catch {}
  }
}

export async function listarPerfiles(): Promise<UsuarioSistema[]> {
  const sb = requerirSupabase();
  const { data, error } = await sb.from('sigma_perfiles').select('*').order('nombre');
  if (error) throw new Error('No se pudieron leer los usuarios: ' + error.message);
  return ((data || []) as PerfilFila[]).map(p => perfilAUsuario(p));
}

export async function guardarPerfil(u: UsuarioSistema): Promise<void> {
  const sb = requerirSupabase();
  const { error } = await sb
    .from('sigma_perfiles')
    .update({
      nombre: u.nombre,
      cargo: u.cargo,
      departamento: u.departamento,
      rol: u.rol,
      estado: u.estado,
      permisos: u.permisos,
      avatar_color: u.avatarColor,
      usuario: u.usuario ?? null,
      cuentas_asignadas: u.cuentasAsignadas ?? null,
      proyectos_nombres: u.proyectosNombres ?? null,
    })
    .eq('user_id', u.id);
  if (error) throw new Error('No se pudo guardar el usuario: ' + error.message);
}
