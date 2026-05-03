'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { cookies } from 'next/headers'
import { requireSuperadmin } from '@/lib/auth'
import { createAdminClient } from '@/lib/supabase-admin'
import { SUPERADMIN_NEGOCIO_COOKIE } from '@/lib/tenant'

const NEGOCIOS_LOGOS_BUCKET = 'negocios-logos'

function limpiarTexto(valor: FormDataEntryValue | null) {
  return String(valor ?? '').trim()
}

function limpiarMensaje(texto: string) {
  return encodeURIComponent(texto.replace(/\s+/g, '_'))
}

function passwordSegura(password: string) {
  const minimo8 = password.length >= 8
  const mayuscula = /[A-Z]/.test(password)
  const numero = /\d/.test(password)
  const simbolo = /[^A-Za-z0-9]/.test(password)

  return minimo8 && mayuscula && numero && simbolo
}

function emailValido(email: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
}

function redirectSuperadminOk(mensaje: string): never {
  redirect(`/superadmin?ok=${limpiarMensaje(mensaje)}`)
}

function redirectSuperadminError(mensaje: string): never {
  redirect(`/superadmin?error=${limpiarMensaje(mensaje)}`)
}

function extensionDesdeMime(type: string) {
  if (type === 'image/png') return 'png'
  if (type === 'image/webp') return 'webp'
  if (type === 'image/jpeg' || type === 'image/jpg') return 'jpg'
  return 'bin'
}

async function asegurarBucketLogos() {
  const supabaseAdmin = createAdminClient()

  const { data: buckets, error: bucketsError } =
    await supabaseAdmin.storage.listBuckets()

  if (bucketsError) {
    throw new Error('No se pudieron consultar los buckets de storage')
  }

  const existe = buckets.some((bucket) => bucket.name === NEGOCIOS_LOGOS_BUCKET)

  if (!existe) {
    const { error: createBucketError } = await supabaseAdmin.storage.createBucket(
      NEGOCIOS_LOGOS_BUCKET,
      {
        public: true,
        fileSizeLimit: 2 * 1024 * 1024,
      }
    )

    if (createBucketError) {
      throw new Error(
        createBucketError.message || 'No se pudo crear el bucket de logos'
      )
    }
  }
}

async function subirLogoNegocio(logoFile: File, negocioId: string) {
  if (!logoFile || logoFile.size === 0) return null

  const tiposPermitidos = [
    'image/png',
    'image/jpeg',
    'image/jpg',
    'image/webp',
  ]

  if (!tiposPermitidos.includes(logoFile.type)) {
    throw new Error('El logo debe ser PNG, JPG o WEBP')
  }

  if (logoFile.size > 2 * 1024 * 1024) {
    throw new Error('El logo no debe pesar más de 2 MB')
  }

  await asegurarBucketLogos()

  const supabaseAdmin = createAdminClient()
  const extension = extensionDesdeMime(logoFile.type)
  const filePath = `${negocioId}/logo.${extension}`

  const { error: uploadError } = await supabaseAdmin.storage
    .from(NEGOCIOS_LOGOS_BUCKET)
    .upload(filePath, logoFile, {
      upsert: true,
      contentType: logoFile.type,
    })

  if (uploadError) {
    throw new Error(uploadError.message || 'No se pudo subir el logo')
  }

  const { data: publicUrlData } = supabaseAdmin.storage
    .from(NEGOCIOS_LOGOS_BUCKET)
    .getPublicUrl(filePath)

  return publicUrlData.publicUrl
}

function extraerPathDesdePublicUrl(publicUrl: string | null) {
  if (!publicUrl) return null

  const marker = `/storage/v1/object/public/${NEGOCIOS_LOGOS_BUCKET}/`
  const index = publicUrl.indexOf(marker)

  if (index === -1) return null

  return publicUrl.slice(index + marker.length)
}

export async function crearNegocioConAdminAction(formData: FormData) {
  const { user } = await requireSuperadmin()

  const nombreNegocio = limpiarTexto(formData.get('nombre_negocio'))
  const nombreAdmin = limpiarTexto(formData.get('nombre_admin'))
  const emailAdmin = limpiarTexto(formData.get('email_admin')).toLowerCase()
  const passwordAdmin = limpiarTexto(formData.get('password_admin'))
  const logoFile = formData.get('logo_negocio') as File | null

  if (!nombreNegocio || !nombreAdmin || !emailAdmin || !passwordAdmin) {
    redirectSuperadminError('Todos los campos obligatorios deben completarse')
  }

  if (nombreNegocio.length < 2) {
    redirectSuperadminError(
      'El nombre del negocio debe tener al menos 2 caracteres'
    )
  }

  if (nombreAdmin.length < 2) {
    redirectSuperadminError(
      'El nombre del admin debe tener al menos 2 caracteres'
    )
  }

  if (!emailValido(emailAdmin)) {
    redirectSuperadminError('Correo del admin no válido')
  }

  if (!passwordSegura(passwordAdmin)) {
    redirectSuperadminError(
      'La contraseña debe tener 8 caracteres, una mayúscula, un número y un símbolo'
    )
  }

  const supabaseAdmin = createAdminClient()

  const { data: negocioDuplicado } = await supabaseAdmin
    .from('negocios')
    .select('id')
    .ilike('nombre', nombreNegocio)
    .limit(1)
    .maybeSingle()

  if (negocioDuplicado) {
    redirectSuperadminError('Ya existe un negocio con ese nombre')
  }

  const { data: perfilDuplicado } = await supabaseAdmin
    .from('perfiles')
    .select('id')
    .eq('email', emailAdmin)
    .limit(1)
    .maybeSingle()

  if (perfilDuplicado) {
    redirectSuperadminError('Ya existe un usuario con ese correo')
  }

  const { data: negocioCreado, error: negocioError } = await supabaseAdmin
    .from('negocios')
    .insert({
      nombre: nombreNegocio,
      activo: true,
      logo_url: null,
    })
    .select('id, nombre, created_at, activo, logo_url')
    .single()

  if (negocioError || !negocioCreado) {
    redirectSuperadminError(
      negocioError?.message || 'No se pudo crear el negocio'
    )
  }

  let logoUrl: string | null = null
  let logoPath: string | null = null

  try {
    if (logoFile && typeof logoFile.size === 'number' && logoFile.size > 0) {
      logoUrl = await subirLogoNegocio(logoFile, negocioCreado.id)
      logoPath = extraerPathDesdePublicUrl(logoUrl)

      const { error: updateLogoError } = await supabaseAdmin
        .from('negocios')
        .update({ logo_url: logoUrl })
        .eq('id', negocioCreado.id)

      if (updateLogoError) {
        throw new Error(
          updateLogoError.message || 'No se pudo guardar el logo del negocio'
        )
      }
    }
  } catch (error) {
    if (logoPath) {
      await supabaseAdmin.storage.from(NEGOCIOS_LOGOS_BUCKET).remove([logoPath])
    }

    await supabaseAdmin.from('negocios').delete().eq('id', negocioCreado.id)

    const mensaje =
      error instanceof Error
        ? error.message
        : 'No se pudo subir o guardar el logo del negocio'

    redirectSuperadminError(mensaje)
  }

  const { data: usuarioCreado, error: authError } =
    await supabaseAdmin.auth.admin.createUser({
      email: emailAdmin,
      password: passwordAdmin,
      email_confirm: true,
      user_metadata: {
        nombre: nombreAdmin,
      },
    })

  if (authError || !usuarioCreado.user) {
    if (logoPath) {
      await supabaseAdmin.storage.from(NEGOCIOS_LOGOS_BUCKET).remove([logoPath])
    }

    await supabaseAdmin.from('negocios').delete().eq('id', negocioCreado.id)
    redirectSuperadminError(
      authError?.message || 'No se pudo crear el admin del negocio'
    )
  }

  const userId = usuarioCreado.user.id

  const { error: perfilError } = await supabaseAdmin.from('perfiles').upsert(
    {
      id: userId,
      nombre: nombreAdmin,
      email: emailAdmin,
      rol: 'admin',
      activo: true,
      negocio_id: negocioCreado.id,
      avatar_url: null,
    },
    {
      onConflict: 'id',
    }
  )

  if (perfilError) {
    await supabaseAdmin.auth.admin.deleteUser(userId)

    if (logoPath) {
      await supabaseAdmin.storage.from(NEGOCIOS_LOGOS_BUCKET).remove([logoPath])
    }

    await supabaseAdmin.from('negocios').delete().eq('id', negocioCreado.id)
    redirectSuperadminError(
      perfilError.message || 'No se pudo crear el perfil del admin'
    )
  }

  const { error: bitacoraError } = await supabaseAdmin.from(
    'bitacora_admin'
  ).insert({
    admin_id: user.id,
    negocio_id: negocioCreado.id,
    accion: 'CREAR_NEGOCIO',
    descripcion: `Creó el negocio ${nombreNegocio}${
      logoUrl ? ' con logo' : ''
    } y asignó como admin inicial a ${emailAdmin}.`,
    usuario_objetivo_id: userId,
    usuario_objetivo_email: emailAdmin,
  })

  if (bitacoraError) {
    console.error(
      'Error registrando bitácora superadmin:',
      bitacoraError.message
    )
  }

  revalidatePath('/superadmin')
  revalidatePath('/usuarios')
  revalidatePath('/dashboard')
  revalidatePath('/bitacora')
  redirectSuperadminOk('Negocio y admin creados correctamente')
}

export async function cambiarEstadoNegocioAction(formData: FormData) {
  const { user } = await requireSuperadmin()

  const negocioId = limpiarTexto(formData.get('negocio_id'))
  const nuevoEstado = limpiarTexto(formData.get('activo'))

  if (!negocioId || !['true', 'false'].includes(nuevoEstado)) {
    redirectSuperadminError('Datos inválidos para cambiar estado del negocio')
  }

  const activo = nuevoEstado === 'true'
  const supabaseAdmin = createAdminClient()

  const { data: negocioActual, error: negocioError } = await supabaseAdmin
    .from('negocios')
    .select('id, nombre, activo')
    .eq('id', negocioId)
    .maybeSingle()

  if (negocioError || !negocioActual) {
    redirectSuperadminError('Negocio no encontrado')
  }

  const { error: updateError } = await supabaseAdmin
    .from('negocios')
    .update({ activo })
    .eq('id', negocioId)

  if (updateError) {
    redirectSuperadminError(
      updateError.message || 'No se pudo actualizar el negocio'
    )
  }

  const cookieStore = await cookies()
  const negocioSeleccionado = cookieStore.get(SUPERADMIN_NEGOCIO_COOKIE)?.value

  if (!activo && negocioSeleccionado === negocioId) {
    cookieStore.delete(SUPERADMIN_NEGOCIO_COOKIE)
  }

  const { error: bitacoraError } = await supabaseAdmin.from(
    'bitacora_admin'
  ).insert({
    admin_id: user.id,
    negocio_id: negocioId,
    accion: activo ? 'ACTIVAR_NEGOCIO' : 'DESACTIVAR_NEGOCIO',
    descripcion: `${activo ? 'Activó' : 'Desactivó'} el negocio ${
      negocioActual.nombre ?? negocioId
    }.`,
    usuario_objetivo_id: null,
    usuario_objetivo_email: null,
  })

  if (bitacoraError) {
    console.error(
      'Error registrando bitácora de negocio:',
      bitacoraError.message
    )
  }

  revalidatePath('/superadmin')
  revalidatePath('/dashboard')
  revalidatePath('/bitacora')
  redirectSuperadminOk(
    activo
      ? 'Negocio activado correctamente'
      : 'Negocio desactivado correctamente'
  )
}

export async function eliminarNegocioAction(formData: FormData) {
  const { user } = await requireSuperadmin()

  const negocioId = limpiarTexto(formData.get('negocio_id'))

  if (!negocioId) {
    redirectSuperadminError('Negocio inválido')
  }

  const supabaseAdmin = createAdminClient()

  const { data: negocio, error: negocioError } = await supabaseAdmin
    .from('negocios')
    .select('id, nombre, logo_url')
    .eq('id', negocioId)
    .maybeSingle()

  if (negocioError || !negocio) {
    redirectSuperadminError('Negocio no encontrado')
  }

  const [clientesResult, productosResult, pedidosResult, pagosResult] =
    await Promise.all([
      supabaseAdmin
        .from('clientes')
        .select('id', { count: 'exact', head: true })
        .eq('negocio_id', negocioId),
      supabaseAdmin
        .from('productos')
        .select('id', { count: 'exact', head: true })
        .eq('negocio_id', negocioId),
      supabaseAdmin
        .from('pedidos')
        .select('id', { count: 'exact', head: true })
        .eq('negocio_id', negocioId),
      supabaseAdmin
        .from('pagos')
        .select('id', { count: 'exact', head: true })
        .eq('negocio_id', negocioId),
    ])

  const totalRelacionados =
    Number(clientesResult.count || 0) +
    Number(productosResult.count || 0) +
    Number(pedidosResult.count || 0) +
    Number(pagosResult.count || 0)

  if (totalRelacionados > 0) {
    redirectSuperadminError(
      'No se puede eliminar este negocio porque ya tiene información relacionada. Usa mejor Desactivar negocio.'
    )
  }

  const { data: adminsNegocio, error: adminsError } = await supabaseAdmin
    .from('perfiles')
    .select('id, email, rol')
    .eq('negocio_id', negocioId)
    .eq('rol', 'admin')

  if (adminsError) {
    redirectSuperadminError('No se pudieron consultar los admins del negocio')
  }

  const logoPath = extraerPathDesdePublicUrl(negocio.logo_url)

  if (logoPath) {
    const { error: removeLogoError } = await supabaseAdmin.storage
      .from(NEGOCIOS_LOGOS_BUCKET)
      .remove([logoPath])

    if (removeLogoError) {
      console.error(
        'Error eliminando logo del negocio:',
        removeLogoError.message
      )
    }
  }

  if (adminsNegocio && adminsNegocio.length > 0) {
    const adminIds = adminsNegocio.map((admin) => admin.id)

    const { error: deletePerfilesError } = await supabaseAdmin
      .from('perfiles')
      .delete()
      .in('id', adminIds)

    if (deletePerfilesError) {
      redirectSuperadminError(
        deletePerfilesError.message ||
          'No se pudieron eliminar los perfiles admin del negocio'
      )
    }

    for (const admin of adminsNegocio) {
      const { error: deleteAuthUserError } =
        await supabaseAdmin.auth.admin.deleteUser(admin.id)

      if (deleteAuthUserError) {
        console.error(
          `Error eliminando usuario auth ${admin.email ?? admin.id}:`,
          deleteAuthUserError.message
        )
      }
    }
  }

  const { error: deleteError } = await supabaseAdmin
    .from('negocios')
    .delete()
    .eq('id', negocioId)

  if (deleteError) {
    redirectSuperadminError(
      deleteError.message || 'No se pudo eliminar el negocio'
    )
  }

  const cookieStore = await cookies()
  const negocioSeleccionado = cookieStore.get(SUPERADMIN_NEGOCIO_COOKIE)?.value

  if (negocioSeleccionado === negocioId) {
    cookieStore.delete(SUPERADMIN_NEGOCIO_COOKIE)
  }

  const { error: bitacoraError } = await supabaseAdmin.from(
    'bitacora_admin'
  ).insert({
    admin_id: user.id,
    negocio_id: negocioId,
    accion: 'ELIMINAR_NEGOCIO',
    descripcion: `Eliminó el negocio ${negocio.nombre ?? negocioId}.`,
    usuario_objetivo_id: null,
    usuario_objetivo_email: null,
  })

  if (bitacoraError) {
    console.error(
      'Error registrando bitácora de eliminación de negocio:',
      bitacoraError.message
    )
  }

  revalidatePath('/superadmin')
  revalidatePath('/dashboard')
  revalidatePath('/bitacora')
  redirectSuperadminOk('Negocio eliminado correctamente')
}

export async function entrarEnNegocioAction(formData: FormData) {
  await requireSuperadmin()

  const negocioId = limpiarTexto(formData.get('negocio_id'))

  if (!negocioId) {
    redirectSuperadminError('Negocio inválido')
  }

  const supabaseAdmin = createAdminClient()

  const { data: negocio, error } = await supabaseAdmin
    .from('negocios')
    .select('id, activo')
    .eq('id', negocioId)
    .maybeSingle()

  if (error || !negocio) {
    redirectSuperadminError('Negocio no encontrado')
  }

  if (!negocio.activo) {
    redirectSuperadminError('No puedes entrar a un negocio inactivo')
  }

  const cookieStore = await cookies()
  cookieStore.set(SUPERADMIN_NEGOCIO_COOKIE, negocioId, {
    path: '/',
    httpOnly: true,
    sameSite: 'lax',
  })

  redirect('/dashboard')
}

export async function salirModoNegocioAction() {
  await requireSuperadmin()

  const cookieStore = await cookies()
  cookieStore.delete(SUPERADMIN_NEGOCIO_COOKIE)

  redirect('/superadmin?ok=Saliste_del_modo_negocio')
}