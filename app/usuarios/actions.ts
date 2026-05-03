'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { esAdminOSuperadmin, type Perfil } from '@/lib/auth'
import { requireNegocioOperativo } from '@/lib/tenant'
import { createAdminClient } from '@/lib/supabase-admin'

type UsuarioObjetivo = {
  id: string
  nombre: string | null
  email: string | null
  rol: string | null
  activo: boolean
  negocio_id: string | null
  avatar_url: string | null
}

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

function redirectTablaOk(mensaje: string): never {
  redirect(`/usuarios?ok=${limpiarMensaje(mensaje)}#tabla-usuarios`)
}

function redirectTablaError(mensaje: string): never {
  redirect(`/usuarios?error=${limpiarMensaje(mensaje)}#tabla-usuarios`)
}

function obtenerArchivoImagen(valor: FormDataEntryValue | null) {
  if (!valor || typeof valor === 'string') return null
  if (!valor.name || valor.size === 0) return null
  return valor
}

function validarImagen(file: File | null) {
  if (!file) return null

  const tiposPermitidos = ['image/jpeg', 'image/png', 'image/webp']
  const maxBytes = 2 * 1024 * 1024

  if (!tiposPermitidos.includes(file.type)) {
    return 'La imagen debe ser JPG, PNG o WEBP'
  }

  if (file.size > maxBytes) {
    return 'La imagen no puede superar 2MB'
  }

  return null
}

async function subirAvatar(file: File, usuarioId: string) {
  const supabaseAdmin = createAdminClient()
  const extension = file.name.split('.').pop()?.toLowerCase() || 'jpg'
  const ruta = `${usuarioId}/${Date.now()}.${extension}`

  const arrayBuffer = await file.arrayBuffer()
  const bytes = new Uint8Array(arrayBuffer)

  const { error: uploadError } = await supabaseAdmin.storage
    .from('avatars')
    .upload(ruta, bytes, {
      contentType: file.type,
      upsert: true,
    })

  if (uploadError) {
    throw new Error(uploadError.message)
  }

  const {
    data: { publicUrl },
  } = supabaseAdmin.storage.from('avatars').getPublicUrl(ruta)

  return publicUrl
}

async function obtenerUsuarioObjetivoSegunNegocio(
  usuarioId: string,
  negocioId: string
) {
  const supabaseAdmin = createAdminClient()

  const { data, error } = await supabaseAdmin
    .from('perfiles')
    .select('id, nombre, email, rol, activo, negocio_id, avatar_url')
    .eq('id', usuarioId)
    .eq('negocio_id', negocioId)
    .maybeSingle()

  return { data: data as UsuarioObjetivo | null, error }
}

async function contarAdminsActivos(negocioId: string) {
  const supabaseAdmin = createAdminClient()

  const { count, error } = await supabaseAdmin
    .from('perfiles')
    .select('*', { count: 'exact', head: true })
    .eq('negocio_id', negocioId)
    .eq('rol', 'admin')
    .eq('activo', true)

  return { count, error }
}

async function existeEmailEnOtroUsuario(email: string, usuarioId?: string) {
  const supabaseAdmin = createAdminClient()

  let query = supabaseAdmin
    .from('perfiles')
    .select('id')
    .eq('email', email)
    .limit(1)

  if (usuarioId) {
    query = query.neq('id', usuarioId)
  }

  const { data, error } = await query.maybeSingle()

  return { existe: Boolean(data), error }
}

async function registrarBitacora(params: {
  adminId: string
  negocioId: string
  accion: string
  descripcion: string
  usuarioObjetivoId?: string | null
  usuarioObjetivoEmail?: string | null
}) {
  try {
    const supabaseAdmin = createAdminClient()

    const { error } = await supabaseAdmin.from('bitacora_admin').insert({
      admin_id: params.adminId,
      negocio_id: params.negocioId,
      accion: params.accion,
      descripcion: params.descripcion,
      usuario_objetivo_id: params.usuarioObjetivoId ?? null,
      usuario_objetivo_email: params.usuarioObjetivoEmail ?? null,
    })

    if (error) {
      console.error('Error registrando bitácora:', error.message)
    }
  } catch (error) {
    console.error('Error inesperado registrando bitácora:', error)
  }
}

function validarAccesoGestionUsuarios(perfil: Perfil) {
  if (!esAdminOSuperadmin(perfil.rol)) {
    redirect('/dashboard')
  }
}

export async function crearUsuarioAction(formData: FormData) {
  const { user, perfil, negocioId } = await requireNegocioOperativo()

  validarAccesoGestionUsuarios(perfil)

  const nombre = limpiarTexto(formData.get('nombre'))
  const email = limpiarTexto(formData.get('email')).toLowerCase()
  const password = limpiarTexto(formData.get('password'))
  const rol = limpiarTexto(formData.get('rol'))
  const imagen = obtenerArchivoImagen(formData.get('avatar'))

  if (!nombre || !email || !password || !rol) {
    redirect('/usuarios?error=Todos_los_campos_son_obligatorios')
  }

  if (nombre.length < 2) {
    redirect('/usuarios?error=El_nombre_debe_tener_al_menos_2_caracteres')
  }

  if (nombre.length > 80) {
    redirect('/usuarios?error=El_nombre_no_puede_superar_80_caracteres')
  }

  if (!emailValido(email)) {
    redirect('/usuarios?error=Correo_electronico_no_valido')
  }

  if (!['admin', 'usuario'].includes(rol)) {
    redirect('/usuarios?error=Rol_no_valido')
  }

  if (!passwordSegura(password)) {
    redirect(
      '/usuarios?error=La_contrasena_debe_tener_8_caracteres_una_mayuscula_un_numero_y_un_simbolo'
    )
  }

  const errorImagen = validarImagen(imagen)
  if (errorImagen) {
    redirect(`/usuarios?error=${limpiarMensaje(errorImagen)}`)
  }

  const supabaseAdmin = createAdminClient()

  const { existe: emailDuplicado, error: emailDuplicadoError } =
    await existeEmailEnOtroUsuario(email)

  if (emailDuplicadoError) {
    redirect(`/usuarios?error=${limpiarMensaje('No se pudo validar el correo')}`)
  }

  if (emailDuplicado) {
    redirect(`/usuarios?error=${limpiarMensaje('Ya existe un usuario con ese correo')}`)
  }

  const { data: usuarioCreado, error: authError } =
    await supabaseAdmin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: {
        nombre,
      },
    })

  if (authError || !usuarioCreado.user) {
    const mensaje = authError?.message || 'No se pudo crear el usuario'
    redirect(`/usuarios?error=${limpiarMensaje(mensaje)}`)
  }

  const userId = usuarioCreado.user.id
  let avatarUrl: string | null = null

  if (imagen) {
    try {
      avatarUrl = await subirAvatar(imagen, userId)
    } catch (error) {
      await supabaseAdmin.auth.admin.deleteUser(userId)
      const mensaje =
        error instanceof Error ? error.message : 'No se pudo subir la imagen'
      redirect(`/usuarios?error=${limpiarMensaje(mensaje)}`)
    }
  }

  const { error: perfilError } = await supabaseAdmin.from('perfiles').upsert(
    {
      id: userId,
      nombre,
      email,
      rol,
      negocio_id: negocioId,
      activo: true,
      avatar_url: avatarUrl,
    },
    {
      onConflict: 'id',
    }
  )

  if (perfilError) {
    await supabaseAdmin.auth.admin.deleteUser(userId)
    const mensaje =
      perfilError.message || 'No se pudo crear o actualizar el perfil'
    redirect(`/usuarios?error=${limpiarMensaje(mensaje)}`)
  }

  const descripcion = avatarUrl
    ? `Creó al usuario ${nombre} (${email}) con rol ${rol} y cargó avatar.`
    : `Creó al usuario ${nombre} (${email}) con rol ${rol}.`

  await registrarBitacora({
    adminId: user.id,
    negocioId,
    accion: 'CREAR_USUARIO',
    descripcion,
    usuarioObjetivoId: userId,
    usuarioObjetivoEmail: email,
  })

  revalidatePath('/usuarios')
  revalidatePath('/dashboard')
  revalidatePath('/bitacora')
  redirect('/usuarios?ok=Usuario_creado_correctamente')
}

export async function actualizarUsuarioAction(formData: FormData) {
  const { user, perfil, negocioId } = await requireNegocioOperativo()

  validarAccesoGestionUsuarios(perfil)

  const usuarioId = limpiarTexto(formData.get('usuario_id'))
  const nombre = limpiarTexto(formData.get('nombre'))
  const email = limpiarTexto(formData.get('email')).toLowerCase()
  const imagen = obtenerArchivoImagen(formData.get('avatar'))

  if (!usuarioId || !nombre || !email) {
    redirectTablaError('Datos incompletos para actualizar usuario')
  }

  if (nombre.length < 2) {
    redirectTablaError('El nombre debe tener al menos 2 caracteres')
  }

  if (nombre.length > 80) {
    redirectTablaError('El nombre no puede superar 80 caracteres')
  }

  if (!emailValido(email)) {
    redirectTablaError('Correo electronico no valido')
  }

  const errorImagen = validarImagen(imagen)
  if (errorImagen) {
    redirectTablaError(errorImagen)
  }

  const { data: usuarioObjetivo, error: usuarioError } =
    await obtenerUsuarioObjetivoSegunNegocio(usuarioId, negocioId)

  if (usuarioError || !usuarioObjetivo) {
    redirectTablaError('Usuario no encontrado o fuera del negocio seleccionado')
  }

  if (usuarioObjetivo.rol === 'superadmin' && usuarioObjetivo.id !== user.id) {
    redirectTablaError('Las cuentas superadmin no se gestionan desde este flujo')
  }

  const { existe: emailDuplicado, error: emailDuplicadoError } =
    await existeEmailEnOtroUsuario(email, usuarioId)

  if (emailDuplicadoError) {
    redirectTablaError('No se pudo validar el correo')
  }

  if (emailDuplicado) {
    redirectTablaError('Ya existe otro usuario con ese correo')
  }

  const nombreAnterior = usuarioObjetivo.nombre || ''
  const emailAnterior = usuarioObjetivo.email || ''
  const avatarAnterior = usuarioObjetivo.avatar_url || null

  const supabaseAdmin = createAdminClient()
  let avatarUrl = avatarAnterior

  if (imagen) {
    try {
      avatarUrl = await subirAvatar(imagen, usuarioId)
    } catch (error) {
      const mensaje =
        error instanceof Error ? error.message : 'No se pudo subir la imagen'
      redirectTablaError(mensaje)
    }
  }

  const { error: updatePerfilError } = await supabaseAdmin
    .from('perfiles')
    .update({
      nombre,
      email,
      avatar_url: avatarUrl,
    })
    .eq('id', usuarioId)
    .eq('negocio_id', negocioId)

  if (updatePerfilError) {
    const mensaje =
      updatePerfilError.message || 'No se pudo actualizar el usuario'
    redirectTablaError(mensaje)
  }

  const { error: updateAuthError } =
    await supabaseAdmin.auth.admin.updateUserById(usuarioId, {
      email,
      user_metadata: {
        nombre,
      },
    })

  if (updateAuthError) {
    const mensaje =
      updateAuthError.message ||
      'Se actualizo el perfil pero no el correo en auth'
    redirectTablaError(mensaje)
  }

  const cambios: string[] = []

  if (nombreAnterior !== nombre) {
    cambios.push(`nombre: "${nombreAnterior || 'vacío'}" → "${nombre}"`)
  }

  if (emailAnterior !== email) {
    cambios.push(`correo: "${emailAnterior || 'vacío'}" → "${email}"`)
  }

  if (imagen && avatarUrl !== avatarAnterior) {
    cambios.push('avatar actualizado')
  }

  const descripcion =
    cambios.length > 0
      ? `Actualizó ${cambios.join(', ')} del usuario ${email}.`
      : `Guardó cambios sin modificación visible en el usuario ${email}.`

  await registrarBitacora({
    adminId: user.id,
    negocioId,
    accion: 'ACTUALIZAR_USUARIO',
    descripcion,
    usuarioObjetivoId: usuarioId,
    usuarioObjetivoEmail: email,
  })

  revalidatePath('/usuarios')
  revalidatePath('/dashboard')
  revalidatePath('/bitacora')
  redirectTablaOk('Usuario actualizado correctamente')
}

export async function cambiarRolUsuarioAction(formData: FormData) {
  const { user, perfil, negocioId } = await requireNegocioOperativo()

  validarAccesoGestionUsuarios(perfil)

  const usuarioId = limpiarTexto(formData.get('usuario_id'))
  const nuevoRol = limpiarTexto(formData.get('rol'))

  if (!usuarioId || !nuevoRol) {
    redirectTablaError('Datos incompletos para cambiar rol')
  }

  if (!['admin', 'usuario'].includes(nuevoRol)) {
    redirectTablaError('Rol no valido')
  }

  const { data: usuarioObjetivo, error: usuarioError } =
    await obtenerUsuarioObjetivoSegunNegocio(usuarioId, negocioId)

  if (usuarioError || !usuarioObjetivo) {
    redirectTablaError('Usuario no encontrado o fuera del negocio seleccionado')
  }

  if (usuarioObjetivo.rol === 'superadmin') {
    redirectTablaError('El rol superadmin no se cambia desde este módulo')
  }

  if (usuarioObjetivo.rol === nuevoRol) {
    redirectTablaOk('El usuario ya tenia ese rol')
  }

  const rolAnterior = usuarioObjetivo.rol ?? 'sin rol'
  const seEstaQuitandoAdmin =
    usuarioObjetivo.rol === 'admin' && nuevoRol === 'usuario'

  if (seEstaQuitandoAdmin) {
    const { count: totalAdmins, error: countError } =
      await contarAdminsActivos(negocioId)

    if (countError) {
      redirectTablaError('No se pudo validar la cantidad de admins')
    }

    if ((totalAdmins ?? 0) <= 1) {
      redirectTablaError(
        'No puedes dejar el negocio sin al menos un admin activo'
      )
    }

    if (usuarioId === user.id && (totalAdmins ?? 0) <= 1) {
      redirectTablaError(
        'No puedes quitarte tu propio rol si eres el ultimo admin'
      )
    }
  }

  const supabaseAdmin = createAdminClient()

  const { error: updateError } = await supabaseAdmin
    .from('perfiles')
    .update({ rol: nuevoRol })
    .eq('id', usuarioId)
    .eq('negocio_id', negocioId)

  if (updateError) {
    const mensaje = updateError.message || 'No se pudo actualizar el rol'
    redirectTablaError(mensaje)
  }

  await registrarBitacora({
    adminId: user.id,
    negocioId,
    accion: 'CAMBIAR_ROL',
    descripcion: `Cambió el rol del usuario ${
      usuarioObjetivo.email ?? 'usuario'
    } de ${rolAnterior} a ${nuevoRol}.`,
    usuarioObjetivoId: usuarioId,
    usuarioObjetivoEmail: usuarioObjetivo.email,
  })

  revalidatePath('/usuarios')
  revalidatePath('/dashboard')
  revalidatePath('/bitacora')
  redirectTablaOk('Rol actualizado correctamente')
}

export async function cambiarEstadoUsuarioAction(formData: FormData) {
  const { user, perfil, negocioId } = await requireNegocioOperativo()

  validarAccesoGestionUsuarios(perfil)

  const usuarioId = limpiarTexto(formData.get('usuario_id'))
  const nuevoEstado = limpiarTexto(formData.get('activo'))

  if (!usuarioId || !['true', 'false'].includes(nuevoEstado)) {
    redirectTablaError('Datos invalidos para cambiar estado')
  }

  const activo = nuevoEstado === 'true'

  const { data: usuarioObjetivo, error: usuarioError } =
    await obtenerUsuarioObjetivoSegunNegocio(usuarioId, negocioId)

  if (usuarioError || !usuarioObjetivo) {
    redirectTablaError('Usuario no encontrado o fuera del negocio seleccionado')
  }

  if (usuarioObjetivo.rol === 'superadmin') {
    redirectTablaError('Las cuentas superadmin no se desactivan desde aquí')
  }

  if (usuarioId === user.id && !activo) {
    redirectTablaError('No puedes desactivarte a ti mismo')
  }

  const seDesactivaAdmin = usuarioObjetivo.rol === 'admin' && !activo

  if (seDesactivaAdmin) {
    const { count: totalAdminsActivos, error: countError } =
      await contarAdminsActivos(negocioId)

    if (countError) {
      redirectTablaError('No se pudo validar la cantidad de admins activos')
    }

    if ((totalAdminsActivos ?? 0) <= 1) {
      redirectTablaError(
        'No puedes dejar el negocio sin al menos un admin activo'
      )
    }
  }

  const supabaseAdmin = createAdminClient()

  const { error: updateError } = await supabaseAdmin
    .from('perfiles')
    .update({ activo })
    .eq('id', usuarioId)
    .eq('negocio_id', negocioId)

  if (updateError) {
    const mensaje =
      updateError.message || 'No se pudo cambiar el estado del usuario'
    redirectTablaError(mensaje)
  }

  await registrarBitacora({
    adminId: user.id,
    negocioId,
    accion: activo ? 'ACTIVAR_USUARIO' : 'DESACTIVAR_USUARIO',
    descripcion: `${activo ? 'Activó' : 'Desactivó'} al usuario ${
      usuarioObjetivo.email ?? 'sin email'
    }.`,
    usuarioObjetivoId: usuarioId,
    usuarioObjetivoEmail: usuarioObjetivo.email,
  })

  revalidatePath('/usuarios')
  revalidatePath('/dashboard')
  revalidatePath('/bitacora')
  redirectTablaOk(
    activo
      ? 'Usuario activado correctamente'
      : 'Usuario desactivado correctamente'
  )
}

export async function restablecerPasswordUsuarioAction(formData: FormData) {
  const { user, perfil, negocioId } = await requireNegocioOperativo()

  validarAccesoGestionUsuarios(perfil)

  const usuarioId = limpiarTexto(formData.get('usuario_id'))
  const nuevaPassword = limpiarTexto(formData.get('nueva_password'))

  if (!usuarioId || !nuevaPassword) {
    redirectTablaError('Datos incompletos para restablecer contrasena')
  }

  if (!passwordSegura(nuevaPassword)) {
    redirectTablaError(
      'La nueva contrasena debe tener 8 caracteres una mayuscula un numero y un simbolo'
    )
  }

  const { data: usuarioObjetivo, error: usuarioError } =
    await obtenerUsuarioObjetivoSegunNegocio(usuarioId, negocioId)

  if (usuarioError || !usuarioObjetivo) {
    redirectTablaError('Usuario no encontrado o fuera del negocio seleccionado')
  }

  if (usuarioObjetivo.rol === 'superadmin') {
    redirectTablaError(
      'Las cuentas superadmin no se gestionan desde este módulo'
    )
  }

  if (!usuarioObjetivo.activo) {
    redirectTablaError(
      'No puedes restablecer contrasena a un usuario inactivo'
    )
  }

  if (usuarioId === user.id) {
    redirectTablaError(
      'Usa tu flujo personal para cambiar tu propia contrasena'
    )
  }

  const supabaseAdmin = createAdminClient()

  const { error: passwordError } =
    await supabaseAdmin.auth.admin.updateUserById(usuarioId, {
      password: nuevaPassword,
    })

  if (passwordError) {
    const mensaje =
      passwordError.message || 'No se pudo restablecer la contrasena'
    redirectTablaError(mensaje)
  }

  await registrarBitacora({
    adminId: user.id,
    negocioId,
    accion: 'RESTABLECER_PASSWORD',
    descripcion: `Restableció la contraseña del usuario ${
      usuarioObjetivo.email ?? 'sin email'
    }.`,
    usuarioObjetivoId: usuarioId,
    usuarioObjetivoEmail: usuarioObjetivo.email,
  })

  revalidatePath('/usuarios')
  revalidatePath('/dashboard')
  revalidatePath('/bitacora')
  redirectTablaOk('Contrasena restablecida correctamente')
}

export async function eliminarUsuarioAction(formData: FormData) {
  const { user, perfil, negocioId } = await requireNegocioOperativo()

  if (perfil.rol !== 'superadmin') {
    redirect('/dashboard')
  }

  const usuarioId = limpiarTexto(formData.get('usuario_id'))

  if (!usuarioId) {
    redirectTablaError('Usuario invalido para eliminar')
  }

  if (usuarioId === user.id) {
    redirectTablaError('No puedes eliminarte a ti mismo')
  }

  const { data: usuarioObjetivo, error: usuarioError } =
    await obtenerUsuarioObjetivoSegunNegocio(usuarioId, negocioId)

  if (usuarioError || !usuarioObjetivo) {
    redirectTablaError('Usuario no encontrado en el negocio seleccionado')
  }

  if (usuarioObjetivo.rol === 'superadmin') {
    redirectTablaError('No puedes eliminar otra cuenta superadmin desde aqui')
  }

  if (usuarioObjetivo.rol === 'admin' && usuarioObjetivo.activo) {
    const { count: totalAdminsActivos, error: countError } =
      await contarAdminsActivos(negocioId)

    if (countError) {
      redirectTablaError('No se pudo validar la cantidad de admins activos')
    }

    if ((totalAdminsActivos ?? 0) <= 1) {
      redirectTablaError(
        'No puedes eliminar al ultimo admin activo de ese negocio'
      )
    }
  }

  const supabaseAdmin = createAdminClient()
  const emailObjetivo = usuarioObjetivo.email

  const { error: deletePerfilError } = await supabaseAdmin
    .from('perfiles')
    .delete()
    .eq('id', usuarioId)
    .eq('negocio_id', negocioId)

  if (deletePerfilError) {
    redirectTablaError(
      deletePerfilError.message || 'No se pudo limpiar el perfil del usuario'
    )
  }

  const { error: deleteAuthError } =
    await supabaseAdmin.auth.admin.deleteUser(usuarioId)

  if (deleteAuthError) {
    redirectTablaError(deleteAuthError.message || 'No se pudo eliminar en auth')
  }

  await registrarBitacora({
    adminId: user.id,
    negocioId,
    accion: 'ELIMINAR_USUARIO',
    descripcion: `Eliminó permanentemente al usuario ${
      emailObjetivo ?? 'sin email'
    }.`,
    usuarioObjetivoId: usuarioId,
    usuarioObjetivoEmail: emailObjetivo,
  })

  revalidatePath('/usuarios')
  revalidatePath('/dashboard')
  revalidatePath('/bitacora')
  redirectTablaOk('Usuario eliminado correctamente')
}