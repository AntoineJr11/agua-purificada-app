import Image from 'next/image'
import { requireSuperadmin } from '@/lib/auth'
import { createAdminClient } from '@/lib/supabase-admin'
import { getNegocioOperativoContext } from '@/lib/tenant'
import PrivateLayout from '../dashboard/_components/private-layout'
import {
  cambiarEstadoNegocioAction,
  crearNegocioConAdminAction,
  eliminarNegocioAction,
  entrarEnNegocioAction,
  salirModoNegocioAction,
} from './actions'
import ConfirmDeleteNegocioButton from './confirm-delete-negocio-button'

type NegocioItem = {
  id: string
  nombre: string | null
  created_at: string | null
  activo: boolean
  logo_url: string | null
}

type PerfilAdminItem = {
  id: string
  nombre: string | null
  email: string | null
  negocio_id: string | null
  activo: boolean
  rol: string | null
}

type ConteosPorNegocio = {
  negocio_id: string | null
}

type SuperadminPageProps = {
  searchParams?: Promise<{
    ok?: string
    error?: string
  }>
}

function formatearMensaje(texto?: string) {
  if (!texto) return ''
  return decodeURIComponent(texto).replace(/_/g, ' ')
}

function formatearFecha(fecha?: string | null) {
  if (!fecha) return 'Sin fecha'
  try {
    return new Date(fecha).toLocaleString('es-GT', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    })
  } catch {
    return fecha
  }
}

export default async function SuperadminPage({
  searchParams,
}: SuperadminPageProps) {
  await requireSuperadmin()
  const contexto = await getNegocioOperativoContext()

  const params = searchParams ? await searchParams : undefined
  const ok = formatearMensaje(params?.ok)
  const errorMsg = formatearMensaje(params?.error)

  const supabaseAdmin = createAdminClient()

  const { data: negocios, error: negociosError } = await supabaseAdmin
    .from('negocios')
    .select('id, nombre, created_at, activo, logo_url')
    .order('created_at', { ascending: false })

  if (negociosError) {
    console.error('Error cargando negocios:', negociosError.message)
  }

  const { data: admins, error: adminsError } = await supabaseAdmin
    .from('perfiles')
    .select('id, nombre, email, negocio_id, activo, rol')
    .eq('rol', 'admin')
    .order('created_at', { ascending: false })

  if (adminsError) {
    console.error('Error cargando admins:', adminsError.message)
  }

  const { data: usuarios, error: usuariosError } = await supabaseAdmin
    .from('perfiles')
    .select('negocio_id')

  if (usuariosError) {
    console.error('Error cargando conteo de usuarios:', usuariosError.message)
  }

  const { data: clientes, error: clientesError } = await supabaseAdmin
    .from('clientes')
    .select('negocio_id')

  if (clientesError) {
    console.error('Error cargando conteo de clientes:', clientesError.message)
  }

  const adminsPorNegocio = new Map<string, PerfilAdminItem[]>()

  ;((admins || []) as PerfilAdminItem[]).forEach((admin) => {
    const key = admin.negocio_id || 'sin-negocio'
    const actuales = adminsPorNegocio.get(key) || []
    actuales.push(admin)
    adminsPorNegocio.set(key, actuales)
  })

  const conteoUsuariosPorNegocio = new Map<string, number>()
  ;((usuarios || []) as ConteosPorNegocio[]).forEach((item) => {
    const key = item.negocio_id || 'sin-negocio'
    conteoUsuariosPorNegocio.set(
      key,
      (conteoUsuariosPorNegocio.get(key) || 0) + 1
    )
  })

  const conteoClientesPorNegocio = new Map<string, number>()
  ;((clientes || []) as ConteosPorNegocio[]).forEach((item) => {
    const key = item.negocio_id || 'sin-negocio'
    conteoClientesPorNegocio.set(
      key,
      (conteoClientesPorNegocio.get(key) || 0) + 1
    )
  })

  return (
    <PrivateLayout
      title="Superadmin"
      subtitle="Gestión global de negocios y administradores principales"
    >
      <div className="space-y-6">
        {contexto.enModoNegocio && contexto.negocio && (
          <div className="rounded-2xl border border-blue-200 bg-blue-50 p-5 shadow-sm">
            <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
              <div>
                <h2 className="text-lg font-bold text-blue-900">
                  Estás viendo el negocio:{' '}
                  {contexto.negocio.nombre || contexto.negocio.id}
                </h2>
                <p className="text-sm text-blue-700">
                  Dashboard, clientes, productos, pedidos, pagos, usuarios y
                  bitácora ahora se mostrarán para este negocio.
                </p>
              </div>

              <form action={salirModoNegocioAction}>
                <button
                  type="submit"
                  className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-700"
                >
                  Salir del modo negocio
                </button>
              </form>
            </div>
          </div>
        )}

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-xl font-bold text-slate-900">Crear negocio</h2>
          <p className="mt-1 text-sm text-slate-500">
            Crea un negocio nuevo, su logo y su administrador inicial en un solo
            paso.
          </p>

          <div className="mt-4 rounded-xl border border-blue-100 bg-blue-50 p-4 text-sm text-slate-700">
            <p className="font-semibold text-slate-800">Recomendaciones</p>
            <ul className="mt-2 space-y-1 text-slate-600">
              <li>• Usa un correo único para el admin inicial</li>
              <li>• La contraseña debe ser segura</li>
              <li>• Cada negocio se crea aislado por su propio negocio_id</li>
              <li>• El logo es opcional y se usará en el comprobante</li>
            </ul>
          </div>

          <form
            action={crearNegocioConAdminAction}
            className="mt-6 grid gap-4 md:grid-cols-2"
          >
            <div className="md:col-span-2">
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Nombre del negocio
              </label>
              <input
                type="text"
                name="nombre_negocio"
                placeholder="Ej. Agua Pura Central"
                className="w-full rounded-xl border border-slate-300 px-4 py-3 text-sm text-slate-800 outline-none transition focus:border-blue-500"
                required
                minLength={2}
                maxLength={120}
              />
            </div>

            <div className="md:col-span-2">
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Logo del negocio
              </label>
              <input
                type="file"
                name="logo_negocio"
                accept="image/png,image/jpeg,image/jpg,image/webp"
                className="w-full rounded-xl border border-slate-300 px-4 py-3 text-sm text-slate-800 outline-none transition file:mr-3 file:rounded-lg file:border-0 file:bg-blue-50 file:px-3 file:py-2 file:text-sm file:font-semibold file:text-blue-700 hover:file:bg-blue-100 focus:border-blue-500"
              />
              <p className="mt-1 text-xs text-slate-500">
                Opcional. Formatos recomendados: PNG, JPG o WEBP.
              </p>
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Nombre del admin inicial
              </label>
              <input
                type="text"
                name="nombre_admin"
                placeholder="Nombre completo"
                className="w-full rounded-xl border border-slate-300 px-4 py-3 text-sm text-slate-800 outline-none transition focus:border-blue-500"
                required
                minLength={2}
                maxLength={80}
              />
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Correo del admin inicial
              </label>
              <input
                type="email"
                name="email_admin"
                placeholder="correo@negocio.com"
                className="w-full rounded-xl border border-slate-300 px-4 py-3 text-sm text-slate-800 outline-none transition focus:border-blue-500"
                required
              />
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Contraseña temporal
              </label>
              <input
                type="password"
                name="password_admin"
                placeholder="Contraseña segura"
                className="w-full rounded-xl border border-slate-300 px-4 py-3 text-sm text-slate-800 outline-none transition focus:border-blue-500"
                required
                minLength={8}
              />
            </div>

            <div className="flex items-end">
              <button
                type="submit"
                className="w-full rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-blue-700"
              >
                Crear negocio y admin
              </button>
            </div>
          </form>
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

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-xl font-bold text-slate-900">
            Negocios registrados
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Desde aquí puedes entrar a un negocio específico, administrarlo o
            desactivarlo si deja de pagar.
          </p>
        </div>

        <div className="space-y-4">
          {negocios && negocios.length > 0 ? (
            (negocios as NegocioItem[]).map((negocio) => {
              const adminsNegocio = adminsPorNegocio.get(negocio.id) || []
              const totalUsuarios =
                conteoUsuariosPorNegocio.get(negocio.id) || 0
              const totalClientes =
                conteoClientesPorNegocio.get(negocio.id) || 0
              const esNegocioActivoSeleccionado =
                contexto.enModoNegocio && contexto.negocioId === negocio.id

              return (
                <div
                  key={negocio.id}
                  className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
                >
                  <div className="flex flex-col gap-4 border-b border-slate-200 pb-4 md:flex-row md:items-start md:justify-between">
                    <div className="flex gap-4">
                      <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-slate-200 bg-slate-50">
                        {negocio.logo_url ? (
                          <Image
                            src={negocio.logo_url}
                            alt={`Logo de ${negocio.nombre || 'negocio'}`}
                            width={64}
                            height={64}
                            className="h-full w-full object-cover"
                            unoptimized
                          />
                        ) : (
                          <span className="text-xs font-semibold text-slate-400">
                            Sin logo
                          </span>
                        )}
                      </div>

                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-lg font-bold text-slate-900">
                            {negocio.nombre || 'Sin nombre'}
                          </h3>

                          <span
                            className={`rounded-full px-3 py-1 text-xs font-semibold ${
                              negocio.activo
                                ? 'bg-green-100 text-green-700'
                                : 'bg-red-100 text-red-700'
                            }`}
                          >
                            {negocio.activo ? 'Activo' : 'Inactivo'}
                          </span>

                          {esNegocioActivoSeleccionado && (
                            <span className="rounded-full bg-blue-100 px-3 py-1 text-xs font-semibold text-blue-700">
                              Negocio seleccionado
                            </span>
                          )}
                        </div>

                        <p className="mt-1 break-all text-sm text-slate-500">
                          ID negocio: {negocio.id}
                        </p>
                        <p className="mt-1 text-sm text-slate-500">
                          Creado: {formatearFecha(negocio.created_at)}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">
                        {adminsNegocio.length} admin
                        {adminsNegocio.length === 1 ? '' : 's'}
                      </span>

                      <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">
                        {totalUsuarios} usuario
                        {totalUsuarios === 1 ? '' : 's'}
                      </span>

                      <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">
                        {totalClientes} cliente
                        {totalClientes === 1 ? '' : 's'}
                      </span>
                    </div>
                  </div>

                  <div className="mt-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                    <div>
                      <h4 className="text-sm font-semibold text-slate-900">
                        Administradores del negocio
                      </h4>
                      <p className="text-sm text-slate-500">
                        Puedes entrar al negocio, suspenderlo o eliminarlo si
                        aplica.
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <form action={entrarEnNegocioAction}>
                        <input
                          type="hidden"
                          name="negocio_id"
                          value={negocio.id}
                        />
                        <button
                          type="submit"
                          className="rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-700"
                        >
                          Entrar a este negocio
                        </button>
                      </form>

                      <form action={cambiarEstadoNegocioAction}>
                        <input
                          type="hidden"
                          name="negocio_id"
                          value={negocio.id}
                        />
                        <input
                          type="hidden"
                          name="activo"
                          value={(!negocio.activo).toString()}
                        />
                        <button
                          type="submit"
                          className={`rounded-xl px-4 py-2 text-sm font-semibold text-white transition ${
                            negocio.activo
                              ? 'bg-red-600 hover:bg-red-700'
                              : 'bg-green-600 hover:bg-green-700'
                          }`}
                        >
                          {negocio.activo
                            ? 'Desactivar negocio'
                            : 'Activar negocio'}
                        </button>
                      </form>

                      <form action={eliminarNegocioAction}>
                        <input
                          type="hidden"
                          name="negocio_id"
                          value={negocio.id}
                        />
                        <ConfirmDeleteNegocioButton />
                      </form>
                    </div>
                  </div>

                  <div className="mt-4">
                    {adminsNegocio.length > 0 ? (
                      <div className="space-y-2">
                        {adminsNegocio.map((admin) => (
                          <div
                            key={admin.id}
                            className="flex flex-col gap-2 rounded-xl border border-slate-200 p-4 md:flex-row md:items-center md:justify-between"
                          >
                            <div>
                              <p className="font-semibold text-slate-900">
                                {admin.nombre || 'Sin nombre'}
                              </p>
                              <p className="text-sm text-slate-500">
                                {admin.email || 'Sin correo'}
                              </p>
                            </div>

                            <div className="flex flex-wrap gap-2">
                              <span className="rounded-full bg-blue-100 px-3 py-1 text-xs font-semibold text-blue-700">
                                {admin.rol || 'Sin rol'}
                              </span>

                              <span
                                className={`rounded-full px-3 py-1 text-xs font-semibold ${
                                  admin.activo
                                    ? 'bg-green-100 text-green-700'
                                    : 'bg-red-100 text-red-700'
                                }`}
                              >
                                {admin.activo ? 'Activo' : 'Inactivo'}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="rounded-xl border border-dashed border-slate-300 p-4 text-sm text-slate-500">
                        Este negocio todavía no tiene admins registrados.
                      </div>
                    )}
                  </div>
                </div>
              )
            })
          ) : (
            <div className="rounded-2xl border border-slate-200 bg-white px-4 py-6 text-center text-slate-500 shadow-sm">
              No hay negocios registrados.
            </div>
          )}
        </div>
      </div>
    </PrivateLayout>
  )
}