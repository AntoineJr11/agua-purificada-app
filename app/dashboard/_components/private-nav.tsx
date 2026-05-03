'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useEffect, useMemo, useState } from 'react'
import LogoutButton from './logout-button'
import { supabaseBrowser } from '@/lib/supabase-browser'

type RolSistema = 'superadmin' | 'admin' | 'usuario' | null

type NegocioActual = {
  id: string
  nombre: string | null
}

function esAdminOSuperadmin(rol: RolSistema) {
  return rol === 'admin' || rol === 'superadmin'
}

function getCookie(nombre: string) {
  if (typeof document === 'undefined') return null

  const match = document.cookie
    .split('; ')
    .find((row) => row.startsWith(`${nombre}=`))

  return match ? decodeURIComponent(match.split('=')[1]) : null
}

function deleteCookie(nombre: string) {
  if (typeof document === 'undefined') return
  document.cookie = `${nombre}=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/; SameSite=Lax`
}

export default function PrivateNav() {
  const pathname = usePathname()
  const router = useRouter()

  const [rol, setRol] = useState<RolSistema>(null)
  const [negocioActual, setNegocioActual] = useState<NegocioActual | null>(null)
  const [enModoNegocio, setEnModoNegocio] = useState(false)
  const [saliendoModoNegocio, setSaliendoModoNegocio] = useState(false)

  useEffect(() => {
    let mounted = true

    async function cargarDatosNav() {
      try {
        const {
          data: { user },
        } = await supabaseBrowser.auth.getUser()

        if (!user) {
          if (mounted) {
            setRol(null)
            setNegocioActual(null)
            setEnModoNegocio(false)
          }
          return
        }

        const { data: perfil, error: errorPerfil } = await supabaseBrowser
          .from('perfiles')
          .select('rol')
          .eq('id', user.id)
          .maybeSingle()

        if (errorPerfil) {
          console.error('Error cargando rol en navegación:', errorPerfil.message)
          if (mounted) {
            setRol(null)
            setNegocioActual(null)
            setEnModoNegocio(false)
          }
          return
        }

        const rolCargado = (perfil?.rol as RolSistema) ?? null

        if (!mounted) return

        setRol(rolCargado)

        if (rolCargado !== 'superadmin') {
          setNegocioActual(null)
          setEnModoNegocio(false)
          return
        }

        const negocioId = getCookie('superadmin_negocio_activo')

        if (!negocioId) {
          setNegocioActual(null)
          setEnModoNegocio(false)
          return
        }

        const { data: negocio, error: errorNegocio } = await supabaseBrowser
          .from('negocios')
          .select('id, nombre')
          .eq('id', negocioId)
          .maybeSingle()

        if (errorNegocio) {
          console.error(
            'Error cargando negocio activo en navegación:',
            errorNegocio.message
          )
          setNegocioActual(null)
          setEnModoNegocio(false)
          return
        }

        setNegocioActual((negocio as NegocioActual | null) ?? null)
        setEnModoNegocio(!!negocio)
      } catch (error) {
        console.error('Error inesperado cargando navegación:', error)
        if (mounted) {
          setRol(null)
          setNegocioActual(null)
          setEnModoNegocio(false)
        }
      }
    }

    cargarDatosNav()

    return () => {
      mounted = false
    }
  }, [pathname])

  const links = useMemo(() => {
    const base = [
      { href: '/dashboard', label: 'Dashboard' },
      { href: '/', label: 'Clientes' },
      { href: '/productos', label: 'Productos' },
      { href: '/pedidos', label: 'Pedidos' },
      { href: '/pagos', label: 'Pagos' },
    ]

    if (esAdminOSuperadmin(rol)) {
      base.push({ href: '/usuarios', label: 'Usuarios' })
      base.push({ href: '/bitacora', label: 'Bitácora' })
    }

    if (rol === 'superadmin') {
      base.push({ href: '/superadmin', label: 'Superadmin' })
    }

    return base
  }, [rol])

  async function volverAModoGlobal() {
    try {
      setSaliendoModoNegocio(true)
      deleteCookie('superadmin_negocio_activo')
      setNegocioActual(null)
      setEnModoNegocio(false)
      router.push('/superadmin')
      router.refresh()
    } catch (error) {
      console.error('Error saliendo del modo negocio:', error)
    } finally {
      setSaliendoModoNegocio(false)
    }
  }

  return (
    <div className="flex h-full flex-col">
      <nav className="grid grid-cols-2 gap-2 xl:flex xl:flex-col xl:gap-2">
        {links.map((link) => {
          const active =
            pathname === link.href ||
            (link.href !== '/' && pathname.startsWith(link.href))

          return (
            <Link
              key={link.href}
              href={link.href}
              className={`group relative rounded-xl px-4 py-3 text-sm font-medium transition-all duration-200 xl:text-base ${
                active
                  ? 'bg-white text-[#082d57] shadow-md'
                  : 'text-white hover:bg-white/10 hover:text-white'
              }`}
            >
              <span
                className={`absolute left-0 top-1/2 hidden h-6 w-[3px] -translate-y-1/2 rounded-r-full bg-blue-400 transition-all duration-200 xl:block ${
                  active ? 'opacity-100' : 'opacity-0 group-hover:opacity-60'
                }`}
              />
              <span
                className={`block transition-transform duration-200 ${
                  active ? 'font-semibold' : 'group-hover:translate-x-[2px]'
                }`}
              >
                {link.label}
              </span>
            </Link>
          )
        })}
      </nav>

      <div className="mt-4 border-t border-white/10 pt-4 xl:mt-6">
        {rol === 'superadmin' && enModoNegocio && negocioActual && (
          <div className="mb-4 rounded-2xl bg-white/10 p-3 ring-1 ring-white/10 backdrop-blur-sm">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-blue-200">
              Modo negocio
            </p>
            <p className="mt-1 text-sm font-semibold text-white">
              {negocioActual.nombre ?? 'Negocio sin nombre'}
            </p>

            <button
              type="button"
              onClick={volverAModoGlobal}
              disabled={saliendoModoNegocio}
              className="mt-3 w-full rounded-xl bg-amber-500/20 px-3 py-2.5 text-sm font-semibold text-amber-200 transition hover:bg-amber-500/30 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {saliendoModoNegocio ? 'Saliendo...' : 'Volver a modo global'}
            </button>
          </div>
        )}

        <div className="rounded-2xl bg-white/5 p-2 ring-1 ring-white/10">
          <LogoutButton />
        </div>
      </div>
    </div>
  )
}