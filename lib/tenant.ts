import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { esSuperadmin, requireUserWithProfile } from '@/lib/auth'
import { createAdminClient } from '@/lib/supabase-admin'

export const SUPERADMIN_NEGOCIO_COOKIE = 'superadmin_negocio_activo'

type NegocioMini = {
  id: string
  nombre: string | null
  activo: boolean
}

export async function getNegocioOperativoContext() {
  const { user, perfil } = await requireUserWithProfile()
  const esRolSuperadmin = esSuperadmin(perfil.rol)

  if (!esRolSuperadmin) {
    return {
      user,
      perfil,
      negocioId: perfil.negocio_id ?? null,
      negocio: null as NegocioMini | null,
      enModoNegocio: false,
      esSuperadmin: false,
    }
  }

  const cookieStore = await cookies()
  const negocioSeleccionado =
    cookieStore.get(SUPERADMIN_NEGOCIO_COOKIE)?.value ?? null

  if (!negocioSeleccionado) {
    return {
      user,
      perfil,
      negocioId: null,
      negocio: null as NegocioMini | null,
      enModoNegocio: false,
      esSuperadmin: true,
    }
  }

  const supabaseAdmin = createAdminClient()

  const { data, error } = await supabaseAdmin
    .from('negocios')
    .select('id, nombre, activo')
    .eq('id', negocioSeleccionado)
    .maybeSingle()

  if (error || !data) {
    return {
      user,
      perfil,
      negocioId: null,
      negocio: null as NegocioMini | null,
      enModoNegocio: false,
      esSuperadmin: true,
    }
  }

  return {
    user,
    perfil,
    negocioId: data.id,
    negocio: data as NegocioMini,
    enModoNegocio: true,
    esSuperadmin: true,
  }
}

export async function requireNegocioOperativo() {
  const ctx = await getNegocioOperativoContext()

  if (!ctx.negocioId) {
    if (ctx.esSuperadmin) {
      redirect('/superadmin?error=selecciona_un_negocio')
    }

    redirect('/dashboard')
  }

  return ctx
}