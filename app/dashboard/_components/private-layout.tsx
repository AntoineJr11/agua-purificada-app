import { ReactNode } from 'react'
import { getNegocioOperativoContext } from '@/lib/tenant'
import { createClient } from '@/lib/supabase-server'
import PrivateNav from './private-nav'

function getIniciales(nombre?: string | null, email?: string | null) {
  const texto = (nombre || email || 'U').trim()
  const partes = texto.split(' ').filter(Boolean)

  if (partes.length >= 2) {
    return `${partes[0][0] ?? ''}${partes[1][0] ?? ''}`.toUpperCase()
  }

  return texto.slice(0, 2).toUpperCase()
}

function getRolLabel(rol?: string | null) {
  if (rol === 'superadmin') return 'Superadmin'
  if (rol === 'admin') return 'Administrador'
  if (rol === 'usuario') return 'Usuario'
  return 'Usuario'
}

export default async function PrivateLayout({
  children,
  title = 'Panel',
  subtitle,
}: {
  children: ReactNode
  title?: string
  subtitle?: string
}) {
  const contexto = await getNegocioOperativoContext()
  const supabase = await createClient()

  const { data: perfilCompleto } = await supabase
    .from('perfiles')
    .select('nombre, email, rol, avatar_url')
    .eq('id', contexto.user.id)
    .maybeSingle()

  const esSuperadmin = contexto.esSuperadmin
  const enModoNegocio = contexto.enModoNegocio
  const negocioNombre = contexto.negocio?.nombre ?? 'Negocio sin nombre'

  const nombreUsuario =
    perfilCompleto?.nombre?.trim() ||
    perfilCompleto?.email?.trim() ||
    'Usuario'

  const rolUsuario = getRolLabel(perfilCompleto?.rol)
  const avatarUrl = perfilCompleto?.avatar_url
  const iniciales = getIniciales(
    perfilCompleto?.nombre,
    perfilCompleto?.email
  )

  return (
    <div className="min-h-screen bg-slate-100">
      <div className="flex min-h-screen bg-[radial-gradient(circle_at_top_right,_rgba(59,130,246,0.08),_transparent_28%),radial-gradient(circle_at_bottom_left,_rgba(8,45,87,0.10),_transparent_26%)]">
        <aside className="hidden w-[265px] shrink-0 border-r border-white/10 bg-[#082d57] text-white shadow-2xl xl:flex xl:flex-col">
          <div className="border-b border-white/10 px-6 py-7">
            <div className="transition duration-300 hover:translate-x-0.5">
              <h1 className="text-3xl font-bold leading-none tracking-tight">
                Aqua
              </h1>
              <p className="mt-2 text-lg text-slate-300">Control</p>
            </div>
          </div>

          <div className="flex-1 px-4 py-5">
            <div className="h-full rounded-2xl bg-white/5 p-2 ring-1 ring-white/10 backdrop-blur-sm">
              <PrivateNav />
            </div>
          </div>
        </aside>

        <div className="flex min-h-screen min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/85 px-4 py-4 backdrop-blur-xl supports-[backdrop-filter]:bg-white/75 sm:px-6 sm:py-5">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
              <div className="min-w-0">
                <h1 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
                  {title}
                </h1>

                {subtitle ? (
                  <p className="mt-2 max-w-3xl text-sm text-slate-500 sm:text-base">
                    {subtitle}
                  </p>
                ) : null}
              </div>

              <div className="flex flex-col gap-3 lg:items-end">
                <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-end">
                  {esSuperadmin && (
                    <div className="rounded-2xl bg-gradient-to-br from-blue-50 to-blue-100/70 px-4 py-3 shadow-sm ring-1 ring-blue-100 transition duration-300 hover:-translate-y-0.5 hover:shadow-md">
                      {enModoNegocio ? (
                        <div className="flex flex-col gap-1">
                          <span className="text-xs font-semibold uppercase tracking-wide text-blue-600">
                            Modo negocio activo
                          </span>
                          <span className="text-sm font-bold text-blue-900">
                            {negocioNombre}
                          </span>
                          <span className="text-xs text-blue-800">
                            Operando dentro del negocio seleccionado.
                          </span>
                        </div>
                      ) : (
                        <div className="flex flex-col gap-1">
                          <span className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                            Modo global
                          </span>
                          <span className="text-sm text-slate-800">
                            Superadmin sin negocio seleccionado
                          </span>
                        </div>
                      )}
                    </div>
                  )}

                  <div className="group flex items-center gap-3 rounded-2xl bg-white/90 px-4 py-2.5 shadow-md ring-1 ring-slate-200/80 backdrop-blur-sm transition duration-300 hover:-translate-y-0.5 hover:shadow-lg">
                    {avatarUrl ? (
                      <img
                        src={avatarUrl}
                        alt="avatar"
                        className="h-12 w-12 rounded-full object-cover ring-2 ring-white shadow transition duration-300 group-hover:scale-[1.03]"
                      />
                    ) : (
                      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-slate-200 text-sm font-bold text-slate-700 shadow-inner transition duration-300 group-hover:scale-[1.03] group-hover:bg-slate-300">
                        {iniciales}
                      </div>
                    )}

                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-slate-900">
                        {nombreUsuario}
                      </p>
                      <p className="text-xs text-slate-500">{rolUsuario}</p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </header>

          <div className="border-b border-slate-200/70 bg-[#082d57] px-3 py-3 shadow-sm xl:hidden">
            <div className="rounded-2xl bg-white/5 p-2 ring-1 ring-white/10 backdrop-blur-sm">
              <PrivateNav />
            </div>
          </div>

          <main className="flex-1 px-4 py-5 sm:px-6 sm:py-6">
            <div className="mx-auto w-full max-w-[1600px]">{children}</div>
          </main>
        </div>
      </div>
    </div>
  )
}