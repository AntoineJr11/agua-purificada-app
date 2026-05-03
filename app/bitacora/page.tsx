import { redirect } from 'next/navigation'
import { esAdminOSuperadmin } from '@/lib/auth'
import { getNegocioOperativoContext } from '@/lib/tenant'
import { createAdminClient } from '@/lib/supabase-admin'
import PrivateLayout from '../dashboard/_components/private-layout'
import BitacoraClientView, {
  type BitacoraViewItem,
} from './bitacora-client-view'

type BitacoraItem = {
  id: number
  admin_id: string
  negocio_id: string | null
  accion: string
  descripcion: string
  usuario_objetivo_id: string | null
  usuario_objetivo_email: string | null
  created_at: string | null
}

type PerfilBitacora = {
  id: string
  nombre: string | null
  email: string | null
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

function obtenerTextoEjecutor(
  adminId: string,
  perfilesMap: Map<string, PerfilBitacora>
) {
  const perfil = perfilesMap.get(adminId)

  if (!perfil) {
    return {
      nombre: 'Usuario no encontrado',
      email: null as string | null,
    }
  }

  return {
    nombre: perfil.nombre?.trim() || 'Sin nombre',
    email: perfil.email?.trim() || null,
  }
}

function obtenerTextoAfectado(
  item: BitacoraItem,
  perfilesMap: Map<string, PerfilBitacora>
) {
  if (item.usuario_objetivo_id) {
    const perfil = perfilesMap.get(item.usuario_objetivo_id)

    if (perfil) {
      return {
        principal: perfil.nombre?.trim() || 'Sin nombre',
        secundario: perfil.email?.trim() || item.usuario_objetivo_id,
      }
    }

    return {
      principal: item.usuario_objetivo_email || 'Registro relacionado',
      secundario: item.usuario_objetivo_id,
    }
  }

  if (item.usuario_objetivo_email) {
    return {
      principal: item.usuario_objetivo_email,
      secundario: null as string | null,
    }
  }

  return {
    principal: 'N/A',
    secundario: null as string | null,
  }
}

export default async function BitacoraPage() {
  const contexto = await getNegocioOperativoContext()
  const { perfil, negocioId, enModoNegocio, negocio } = contexto

  if (!esAdminOSuperadmin(perfil.rol)) {
    redirect('/dashboard')
  }

  if (perfil.rol === 'admin' && !negocioId) {
    redirect('/dashboard')
  }

  const supabaseAdmin = createAdminClient()

  let query = supabaseAdmin
    .from('bitacora_admin')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(300)

  if (perfil.rol === 'admin' && negocioId) {
    query = query.eq('negocio_id', negocioId)
  }

  if (perfil.rol === 'superadmin' && enModoNegocio && negocioId) {
    query = query.eq('negocio_id', negocioId)
  }

  const { data: registros, error } = await query

  if (error) {
    console.error('Error cargando bitácora:', error.message)
  }

  const registrosTipados = (registros as BitacoraItem[] | null) ?? []

  const idsPerfiles = Array.from(
    new Set(
      registrosTipados.flatMap((item) =>
        [item.admin_id, item.usuario_objetivo_id].filter(
          (valor): valor is string => Boolean(valor)
        )
      )
    )
  )

  let perfilesMap = new Map<string, PerfilBitacora>()

  if (idsPerfiles.length > 0) {
    const { data: perfilesData, error: perfilesError } = await supabaseAdmin
      .from('perfiles')
      .select('id, nombre, email')
      .in('id', idsPerfiles)

    if (perfilesError) {
      console.error(
        'Error cargando perfiles de bitácora:',
        perfilesError.message
      )
    } else {
      perfilesMap = new Map(
        ((perfilesData as PerfilBitacora[] | null) ?? []).map((perfilItem) => [
          perfilItem.id,
          perfilItem,
        ])
      )
    }
  }

  const titulo =
    perfil.rol === 'superadmin' && !enModoNegocio
      ? 'Bitácora global'
      : 'Bitácora del negocio'

  const subtitulo =
    perfil.rol === 'superadmin' && !enModoNegocio
      ? 'Como superadmin puedes ver acciones de todos los negocios.'
      : `Historial administrativo y operativo de ${
          negocio?.nombre || 'tu negocio'
        }.`

  const registrosVista: BitacoraViewItem[] = registrosTipados.map((item) => {
    const ejecutor = obtenerTextoEjecutor(item.admin_id, perfilesMap)
    const afectado = obtenerTextoAfectado(item, perfilesMap)

    return {
      id: item.id,
      accion: item.accion,
      descripcion: item.descripcion,
      created_at: item.created_at,
      fecha_texto: formatearFecha(item.created_at),
      admin_id: item.admin_id,
      negocio_id: item.negocio_id,
      ejecutor_nombre: ejecutor.nombre,
      ejecutor_email: ejecutor.email,
      afectado_principal: afectado.principal,
      afectado_secundario: afectado.secundario,
    }
  })

  return (
    <PrivateLayout title="Bitácora" subtitle={subtitulo}>
      <div className="space-y-6">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-xl font-bold text-slate-900">{titulo}</h2>
          <p className="mt-1 text-sm text-slate-500">{subtitulo}</p>
        </div>

        {error && (
          <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            Error cargando la bitácora: {error.message}
          </div>
        )}

        <BitacoraClientView registros={registrosVista} />
      </div>
    </PrivateLayout>
  )
}