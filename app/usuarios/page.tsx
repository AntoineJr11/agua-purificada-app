import { redirect } from 'next/navigation'
import { esAdminOSuperadmin } from '@/lib/auth'
import { requireNegocioOperativo } from '@/lib/tenant'
import { createAdminClient } from '@/lib/supabase-admin'
import PrivateLayout from '../dashboard/_components/private-layout'
import {
  cambiarRolUsuarioAction,
  crearUsuarioAction,
  actualizarUsuarioAction,
  cambiarEstadoUsuarioAction,
  restablecerPasswordUsuarioAction,
  eliminarUsuarioAction,
} from './actions'

type UsuarioItem = {
  id: string
  nombre: string | null
  email: string | null
  rol: string | null
  activo: boolean
  avatar_url: string | null
  created_at: string | null
  negocio_id: string | null
}

type UsuariosPageProps = {
  searchParams?: Promise<{
    ok?: string
    error?: string
  }>
}

function formatearMensaje(texto?: string) {
  if (!texto) return ''
  return decodeURIComponent(texto).replace(/_/g, ' ')
}

function iniciales(nombre?: string | null, email?: string | null) {
  const base = nombre?.trim() || email?.trim() || 'U'
  const partes = base.split(' ').filter(Boolean)

  if (partes.length >= 2) {
    return `${partes[0][0] ?? ''}${partes[1][0] ?? ''}`.toUpperCase()
  }

  return (base.slice(0, 2) || 'U').toUpperCase()
}

export default async function UsuariosPage({
  searchParams,
}: UsuariosPageProps) {
  const { perfil, user, negocioId, enModoNegocio, negocio } =
    await requireNegocioOperativo()

  if (!esAdminOSuperadmin(perfil.rol)) {
    redirect('/dashboard')
  }

  const params = searchParams ? await searchParams : undefined
  const ok = formatearMensaje(params?.ok)
  const errorMsg = formatearMensaje(params?.error)

  const supabase = createAdminClient()

  const { data: usuarios, error } = await supabase
    .from('perfiles')
    .select(
      'id, nombre, email, rol, activo, avatar_url, created_at, negocio_id'
    )
    .eq('negocio_id', negocioId)
    .order('created_at', { ascending: false })

  if (error) {
    console.error('Error cargando usuarios:', error.message)
  }

  const puedeEliminar = perfil.rol === 'superadmin'
  const puedeEditar = esAdminOSuperadmin(perfil.rol)

  return (
    <PrivateLayout
      title="Usuarios"
      subtitle={
        enModoNegocio && negocio?.nombre
          ? `Usuarios de ${negocio.nombre}`
          : 'Administra usuarios, roles y accesos del negocio'
      }
    >
      <div className="space-y-6">
        {enModoNegocio && (
          <div className="rounded-2xl border border-blue-200 bg-blue-50 p-4 text-sm text-blue-900">
            Viendo negocio:{' '}
            <span className="font-semibold">{negocio?.nombre || negocioId}</span>
          </div>
        )}

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-xl font-bold text-slate-900">Crear usuario</h2>
          <p className="mt-1 text-sm text-slate-500">
            Crea usuarios nuevos dentro del negocio actual.
          </p>

          <div className="mt-4 rounded-xl border border-blue-100 bg-blue-50 p-4 text-sm text-slate-700">
            <p className="font-semibold text-slate-800">Contraseña segura</p>
            <ul className="mt-2 space-y-1 text-slate-600">
              <li>• Mínimo 8 caracteres</li>
              <li>• Al menos una letra mayúscula</li>
              <li>• Al menos un número</li>
              <li>• Al menos un símbolo</li>
              <li>• Imagen opcional JPG, PNG o WEBP máximo 2MB</li>
            </ul>
          </div>

          {perfil.rol === 'superadmin' && (
            <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
              Modo superadmin activo dentro del negocio seleccionado.
            </div>
          )}

          {puedeEditar && (
            <form
              action={crearUsuarioAction}
              className="mt-6 grid gap-4 md:grid-cols-2"
            >
              <div className="md:col-span-2">
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  Nombre
                </label>
                <input
                  type="text"
                  name="nombre"
                  placeholder="Nombre del usuario"
                  className="w-full rounded-xl border border-slate-300 px-4 py-3 text-sm text-slate-800 outline-none transition focus:border-blue-500"
                  required
                  minLength={2}
                  maxLength={80}
                />
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  Email
                </label>
                <input
                  type="email"
                  name="email"
                  placeholder="correo@ejemplo.com"
                  className="w-full rounded-xl border border-slate-300 px-4 py-3 text-sm text-slate-800 outline-none transition focus:border-blue-500"
                  required
                />
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  Contraseña
                </label>
                <input
                  type="password"
                  name="password"
                  placeholder="Contraseña segura"
                  className="w-full rounded-xl border border-slate-300 px-4 py-3 text-sm text-slate-800 outline-none transition focus:border-blue-500"
                  required
                  minLength={8}
                />
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  Rol
                </label>
                <select
                  name="rol"
                  defaultValue="usuario"
                  className="w-full rounded-xl border border-slate-300 px-4 py-3 text-sm text-slate-800 outline-none transition focus:border-blue-500"
                >
                  <option value="usuario">Usuario</option>
                  <option value="admin">Admin</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  Foto del usuario
                </label>
                <input
                  type="file"
                  name="avatar"
                  accept="image/png,image/jpeg,image/webp"
                  className="w-full rounded-xl border border-slate-300 px-4 py-3 text-sm text-slate-800 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-900 file:px-3 file:py-2 file:text-sm file:font-medium file:text-white"
                />
                <p className="mt-1 text-xs text-slate-500">
                  Opcional. Si no eliges imagen, se crea sin avatar.
                </p>
              </div>

              <div className="flex items-end">
                <button
                  type="submit"
                  className="w-full rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-blue-700"
                >
                  Crear usuario
                </button>
              </div>
            </form>
          )}
        </div>

        <div
          id="tabla-usuarios"
          className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
        >
          <h2 className="text-xl font-bold text-slate-900">Usuarios</h2>
          <p className="mt-1 text-sm text-slate-500">
            Edita nombre, correo, foto, rol, estado y contraseña del negocio
            actual.
          </p>
        </div>

        {ok && (
          <div className="rounded-2xl border border-green-200 bg-green-50 px-4 py-3 text-sm font-medium text-green-700">
            {ok}
          </div>
        )}

        {errorMsg && (
          <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
            {errorMsg}
          </div>
        )}

        <div className="space-y-4">
          {usuarios && usuarios.length > 0 ? (
            (usuarios as UsuarioItem[]).map((usuarioItem) => {
              const esMiCuenta = usuarioItem.id === user.id
              const avatarTexto = iniciales(
                usuarioItem.nombre,
                usuarioItem.email
              )
              const esUsuarioSuperadmin = usuarioItem.rol === 'superadmin'
              const bloquearEdicionSuperadmin =
                esUsuarioSuperadmin && !esMiCuenta
              const bloquearCambioRol = esUsuarioSuperadmin
              const bloquearEstado = esMiCuenta || esUsuarioSuperadmin
              const bloquearReset =
                !usuarioItem.activo || esMiCuenta || esUsuarioSuperadmin

              return (
                <div
                  key={usuarioItem.id}
                  className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
                >
                  <div className="mb-5 flex flex-col gap-4 border-b border-slate-200 pb-5 md:flex-row md:items-center md:justify-between">
                    <div className="flex items-center gap-4">
                      {usuarioItem.avatar_url ? (
                        <img
                          src={usuarioItem.avatar_url}
                          alt={usuarioItem.nombre || 'Usuario'}
                          className="h-16 w-16 rounded-full object-cover"
                        />
                      ) : (
                        <div className="flex h-16 w-16 items-center justify-center rounded-full bg-slate-900 text-sm font-bold text-white">
                          {avatarTexto}
                        </div>
                      )}

                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-lg font-bold text-slate-900">
                            {usuarioItem.nombre || 'Sin nombre'}
                          </h3>
                          {esMiCuenta && (
                            <span className="rounded-full bg-slate-100 px-2 py-1 text-xs font-medium text-slate-600">
                              Tú
                            </span>
                          )}
                        </div>
                        <p className="text-sm text-slate-500">
                          {usuarioItem.email || 'Sin email'}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <span
                        className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${
                          usuarioItem.rol === 'superadmin'
                            ? 'bg-purple-100 text-purple-700'
                            : usuarioItem.rol === 'admin'
                              ? 'bg-blue-100 text-blue-700'
                              : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {usuarioItem.rol || 'Sin rol'}
                      </span>

                      <span
                        className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${
                          usuarioItem.activo
                            ? 'bg-green-100 text-green-700'
                            : 'bg-red-100 text-red-700'
                        }`}
                      >
                        {usuarioItem.activo ? 'Activo' : 'Inactivo'}
                      </span>
                    </div>
                  </div>

                  <div className="grid gap-4 xl:grid-cols-4">
                    <div className="rounded-xl border border-slate-200 p-4">
                      <h4 className="mb-3 text-sm font-semibold text-slate-900">
                        Editar datos
                      </h4>

                      <form
                        action={actualizarUsuarioAction}
                        className="space-y-2"
                      >
                        <input
                          type="hidden"
                          name="usuario_id"
                          value={usuarioItem.id}
                        />

                        <input
                          type="text"
                          name="nombre"
                          defaultValue={usuarioItem.nombre || ''}
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-800 outline-none transition focus:border-blue-500"
                          placeholder="Nombre"
                          minLength={2}
                          maxLength={80}
                          required
                          disabled={bloquearEdicionSuperadmin}
                        />

                        <input
                          type="email"
                          name="email"
                          defaultValue={usuarioItem.email || ''}
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-800 outline-none transition focus:border-blue-500"
                          placeholder="Correo"
                          required
                          disabled={bloquearEdicionSuperadmin}
                        />

                        <input
                          type="file"
                          name="avatar"
                          accept="image/png,image/jpeg,image/webp"
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-800 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-900 file:px-3 file:py-2 file:text-sm file:font-medium file:text-white"
                          disabled={bloquearEdicionSuperadmin}
                        />

                        <p className="text-xs text-slate-500">
                          Avatar opcional. Si no eliges uno nuevo, se conserva el actual.
                        </p>

                        <button
                          type="submit"
                          disabled={bloquearEdicionSuperadmin}
                          className={`w-full rounded-lg px-3 py-2 text-sm font-semibold text-white transition ${
                            bloquearEdicionSuperadmin
                              ? 'cursor-not-allowed bg-slate-300'
                              : 'bg-slate-900 hover:bg-slate-700'
                          }`}
                        >
                          Guardar datos
                        </button>
                      </form>
                    </div>

                    <div className="rounded-xl border border-slate-200 p-4">
                      <h4 className="mb-3 text-sm font-semibold text-slate-900">
                        Cambiar rol
                      </h4>

                      <form action={cambiarRolUsuarioAction} className="space-y-2">
                        <input
                          type="hidden"
                          name="usuario_id"
                          value={usuarioItem.id}
                        />

                        <select
                          name="rol"
                          defaultValue={
                            usuarioItem.rol === 'admin' ? 'admin' : 'usuario'
                          }
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-800 outline-none transition focus:border-blue-500"
                          disabled={bloquearCambioRol}
                        >
                          <option value="usuario">Usuario</option>
                          <option value="admin">Admin</option>
                        </select>

                        <button
                          type="submit"
                          disabled={bloquearCambioRol}
                          className={`w-full rounded-lg px-3 py-2 text-sm font-semibold text-white transition ${
                            bloquearCambioRol
                              ? 'cursor-not-allowed bg-slate-300'
                              : 'bg-blue-600 hover:bg-blue-700'
                          }`}
                        >
                          Guardar rol
                        </button>
                      </form>
                    </div>

                    <div className="rounded-xl border border-slate-200 p-4">
                      <h4 className="mb-3 text-sm font-semibold text-slate-900">
                        Restablecer contraseña
                      </h4>

                      <form
                        action={restablecerPasswordUsuarioAction}
                        className="space-y-2"
                      >
                        <input
                          type="hidden"
                          name="usuario_id"
                          value={usuarioItem.id}
                        />

                        <input
                          type="password"
                          name="nueva_password"
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-800 outline-none transition focus:border-blue-500"
                          placeholder="Nueva contraseña segura"
                          minLength={8}
                          required
                          disabled={bloquearReset}
                        />

                        <button
                          type="submit"
                          disabled={bloquearReset}
                          className={`w-full rounded-lg px-3 py-2 text-sm font-semibold text-white transition ${
                            bloquearReset
                              ? 'cursor-not-allowed bg-slate-300'
                              : 'bg-amber-500 hover:bg-amber-600'
                          }`}
                        >
                          Restablecer
                        </button>

                        <p className="text-xs text-slate-500">
                          8+ caracteres, una mayúscula, un número y un símbolo.
                        </p>
                      </form>
                    </div>

                    <div className="rounded-xl border border-slate-200 p-4">
                      <h4 className="mb-3 text-sm font-semibold text-slate-900">
                        Acciones
                      </h4>

                      <form
                        action={cambiarEstadoUsuarioAction}
                        className="space-y-2"
                      >
                        <input
                          type="hidden"
                          name="usuario_id"
                          value={usuarioItem.id}
                        />
                        <input
                          type="hidden"
                          name="activo"
                          value={(!usuarioItem.activo).toString()}
                        />

                        <button
                          type="submit"
                          disabled={bloquearEstado}
                          className={`w-full rounded-lg px-3 py-2 text-sm font-semibold text-white transition ${
                            bloquearEstado
                              ? 'cursor-not-allowed bg-slate-300'
                              : usuarioItem.activo
                                ? 'bg-red-500 hover:bg-red-600'
                                : 'bg-green-600 hover:bg-green-700'
                          }`}
                        >
                          {usuarioItem.activo ? 'Desactivar' : 'Activar'}
                        </button>
                      </form>

                      {puedeEliminar &&
                        !esUsuarioSuperadmin &&
                        !esMiCuenta && (
                          <form
                            action={eliminarUsuarioAction}
                            className="mt-4 space-y-2"
                          >
                            <input
                              type="hidden"
                              name="usuario_id"
                              value={usuarioItem.id}
                            />

                            <button
                              type="submit"
                              className="w-full rounded-lg bg-rose-700 px-3 py-2 text-sm font-semibold text-white transition hover:bg-rose-800"
                            >
                              Eliminar usuario
                            </button>
                          </form>
                        )}
                    </div>
                  </div>
                </div>
              )
            })
          ) : (
            <div className="rounded-2xl border border-slate-200 bg-white px-4 py-6 text-center text-slate-500 shadow-sm">
              No hay usuarios registrados.
            </div>
          )}
        </div>
      </div>
    </PrivateLayout>
  )
}