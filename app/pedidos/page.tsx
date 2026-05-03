import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { esAdminOSuperadmin } from '@/lib/auth'
import { requireNegocioOperativo } from '@/lib/tenant'
import { createAdminClient } from '@/lib/supabase-admin'
import PrivateLayout from '../dashboard/_components/private-layout'
import PedidoForm from './pedido-form'
import PedidosClientView from './pedidos-client-view'

type DetalleInput = {
  producto_id: number
  cantidad: number
}

function parsePositiveInt(value: unknown) {
  const numero = Number(value)
  return Number.isInteger(numero) && numero > 0 ? numero : null
}

function normalizarDetalles(raw: string): DetalleInput[] | null {
  try {
    const parsed = JSON.parse(raw)

    if (!Array.isArray(parsed) || parsed.length === 0) {
      return null
    }

    const acumulado = new Map<number, number>()

    for (const item of parsed) {
      const productoId = parsePositiveInt(item?.producto_id)
      const cantidad = parsePositiveInt(item?.cantidad)

      if (!productoId || !cantidad) {
        return null
      }

      acumulado.set(productoId, (acumulado.get(productoId) ?? 0) + cantidad)
    }

    return Array.from(acumulado.entries()).map(([producto_id, cantidad]) => ({
      producto_id,
      cantidad,
    }))
  } catch {
    return null
  }
}

async function registrarBitacoraAdmin({
  adminId,
  negocioId,
  accion,
  descripcion,
  usuarioObjetivoId = null,
  usuarioObjetivoEmail = null,
}: {
  adminId: string
  negocioId: string
  accion: string
  descripcion: string
  usuarioObjetivoId?: string | null
  usuarioObjetivoEmail?: string | null
}) {
  try {
    const supabaseAdmin = createAdminClient()

    await supabaseAdmin.from('bitacora_admin').insert([
      {
        admin_id: adminId,
        negocio_id: negocioId,
        accion,
        descripcion,
        usuario_objetivo_id: usuarioObjetivoId,
        usuario_objetivo_email: usuarioObjetivoEmail,
      },
    ])
  } catch (error) {
    console.error('Error registrando bitácora admin:', error)
  }
}

async function asegurarClienteCF() {
  const supabaseAdmin = createAdminClient()
  const { negocioId } = await requireNegocioOperativo()

  const { data: cfExistente, error: cfError } = await supabaseAdmin
    .from('clientes')
    .select('id')
    .eq('negocio_id', negocioId)
    .eq('nit_normalizado', 'cf')
    .maybeSingle()

  if (cfError) {
    console.error('Error validando cliente CF en pedidos:', cfError.message)
    return
  }

  if (!cfExistente) {
    const { error: insertError } = await supabaseAdmin.from('clientes').insert([
      {
        nombre: 'Consumidor Final',
        nit: 'CF',
        nit_normalizado: 'cf',
        telefono: null,
        direccion: null,
        negocio_id: negocioId,
      },
    ])

    if (insertError) {
      console.error(
        'Error creando cliente CF automático en pedidos:',
        insertError.message
      )
    }
  }
}

async function guardarPedido(formData: FormData) {
  'use server'

  const supabase = createAdminClient()
  const { perfil, negocioId } = await requireNegocioOperativo()

  await asegurarClienteCF()

  const cliente_id = parsePositiveInt(formData.get('cliente_id'))
  const detallesRaw = String(formData.get('detalles') || '[]')
  const detalles = normalizarDetalles(detallesRaw)

  if (!cliente_id || !detalles || detalles.length === 0) {
    redirect('/pedidos?mensaje=error')
  }

  const { data: clienteValido, error: clienteError } = await supabase
    .from('clientes')
    .select('id, nombre, nit')
    .eq('id', cliente_id)
    .eq('negocio_id', negocioId)
    .maybeSingle()

  if (clienteError || !clienteValido) {
    redirect('/pedidos?mensaje=cliente_invalido')
  }

  const productoIds = detalles.map((d) => d.producto_id)

  const { data: productos, error: productosError } = await supabase
    .from('productos')
    .select('id, nombre, precio, stock, activo, eliminado')
    .eq('negocio_id', negocioId)
    .in('id', productoIds)

  if (productosError || !productos || productos.length !== productoIds.length) {
    redirect('/pedidos?mensaje=error_producto')
  }

  const productosMap = new Map(productos.map((p: any) => [Number(p.id), p]))

  let totalGeneral = 0

  const detallesValidados = detalles.map((item) => {
    const producto = productosMap.get(item.producto_id)

    if (!producto) {
      redirect('/pedidos?mensaje=error_producto')
    }

    if (producto.eliminado || producto.activo === false) {
      redirect('/pedidos?mensaje=error_producto')
    }

    if (Number(producto.stock ?? 0) < item.cantidad) {
      redirect('/pedidos?mensaje=stock_insuficiente')
    }

    const precio_unitario = Number(producto.precio ?? 0)
    const subtotal = precio_unitario * item.cantidad
    totalGeneral += subtotal

    return {
      producto_id: Number(producto.id),
      cantidad: item.cantidad,
      precio_unitario,
      subtotal,
    }
  })

  const { data: pedidoCreado, error: errorPedido } = await supabase
    .from('pedidos')
    .insert([
      {
        cliente_id,
        total: totalGeneral,
        negocio_id: negocioId,
      },
    ])
    .select('id')
    .single()

  if (errorPedido || !pedidoCreado) {
    console.error('Error creando pedido:', errorPedido)
    redirect('/pedidos?mensaje=error')
  }

  const pedidoId = Number((pedidoCreado as any).id)

  const detalleInsert = detallesValidados.map((item) => ({
    pedido_id: pedidoId,
    producto_id: item.producto_id,
    cantidad: item.cantidad,
    precio_unitario: item.precio_unitario,
    subtotal: item.subtotal,
    negocio_id: negocioId,
  }))

  const { error: detalleError } = await supabase
    .from('pedido_detalle')
    .insert(detalleInsert)

  if (detalleError) {
    await supabase
      .from('pedidos')
      .delete()
      .eq('id', pedidoId)
      .eq('negocio_id', negocioId)

    console.error('Error creando detalle:', detalleError)
    redirect('/pedidos?mensaje=error_detalle')
  }

  for (const item of detallesValidados) {
    const producto = productosMap.get(item.producto_id)
    if (!producto) continue

    const nuevoStock = Number(producto.stock ?? 0) - Number(item.cantidad)

    const { error: stockError } = await supabase
      .from('productos')
      .update({ stock: nuevoStock })
      .eq('id', item.producto_id)
      .eq('negocio_id', negocioId)

    if (stockError) {
      console.error('Error actualizando stock:', stockError)

      await supabase
        .from('pedido_detalle')
        .delete()
        .eq('pedido_id', pedidoId)
        .eq('negocio_id', negocioId)

      await supabase
        .from('pedidos')
        .delete()
        .eq('id', pedidoId)
        .eq('negocio_id', negocioId)

      redirect('/pedidos?mensaje=error_stock')
    }
  }

  await registrarBitacoraAdmin({
    adminId: perfil.id,
    negocioId,
    accion: 'crear_pedido',
    descripcion: `Creó pedido #${pedidoId} para cliente "${(clienteValido as any).nombre}" por Q ${totalGeneral.toFixed(
      2
    )} con ${detallesValidados.length} producto(s).`,
  })

  revalidatePath('/pedidos')
  revalidatePath('/pagos')
  revalidatePath('/dashboard')
  revalidatePath('/bitacora')
  redirect('/pedidos?mensaje=creado')
}

async function actualizarPedido(pedidoId: number, formData: FormData) {
  'use server'

  const supabase = createAdminClient()
  const { perfil, negocioId } = await requireNegocioOperativo()

  if (!esAdminOSuperadmin(perfil.rol)) {
    redirect('/pedidos?mensaje=no_autorizado_edicion')
  }

  const pedidoIdSeguro = parsePositiveInt(pedidoId)
  const cliente_id = parsePositiveInt(formData.get('cliente_id'))
  const detallesRaw = String(formData.get('detalles') || '[]')
  const detallesNuevos = normalizarDetalles(detallesRaw)

  if (!pedidoIdSeguro || !cliente_id || !detallesNuevos || detallesNuevos.length === 0) {
    redirect(`/pedidos?editar=${pedidoId}&mensaje=error_detalle_edicion`)
  }

  const { data: pedidoActual, error: pedidoError } = await supabase
    .from('pedidos')
    .select('id, total, cliente_id')
    .eq('id', pedidoIdSeguro)
    .eq('negocio_id', negocioId)
    .maybeSingle()

  if (pedidoError || !pedidoActual) {
    redirect('/pedidos?mensaje=pedido_no_encontrado')
  }

  const { data: pagosAsociados, error: pagosError } = await supabase
    .from('pagos')
    .select('id')
    .eq('pedido_id', pedidoIdSeguro)
    .eq('negocio_id', negocioId)
    .eq('eliminado', false)
    .limit(1)

  if (pagosError) {
    console.error('Error validando pagos del pedido:', pagosError.message)
    redirect('/pedidos?mensaje=error_actualizar')
  }

  if (pagosAsociados && pagosAsociados.length > 0) {
    redirect('/pedidos?mensaje=pedido_con_pagos_edicion')
  }

  const { data: clienteValido, error: clienteError } = await supabase
    .from('clientes')
    .select('id, nombre')
    .eq('id', cliente_id)
    .eq('negocio_id', negocioId)
    .maybeSingle()

  if (clienteError || !clienteValido) {
    redirect(`/pedidos?editar=${pedidoIdSeguro}&mensaje=cliente_invalido_edicion`)
  }

  const { data: detallesActuales, error: detallesActualesError } = await supabase
    .from('pedido_detalle')
    .select('producto_id, cantidad')
    .eq('pedido_id', pedidoIdSeguro)
    .eq('negocio_id', negocioId)

  if (detallesActualesError) {
    console.error(
      'Error consultando detalle actual del pedido:',
      detallesActualesError.message
    )
    redirect('/pedidos?mensaje=error_actualizar')
  }

  const cantidadesAnteriores = new Map<number, number>()
  for (const item of detallesActuales ?? []) {
    cantidadesAnteriores.set(
      Number((item as any).producto_id),
      Number((item as any).cantidad ?? 0)
    )
  }

  const cantidadesNuevas = new Map<number, number>()
  for (const item of detallesNuevos) {
    cantidadesNuevas.set(item.producto_id, item.cantidad)
  }

  const todosLosProductoIds = Array.from(
    new Set([
      ...Array.from(cantidadesAnteriores.keys()),
      ...Array.from(cantidadesNuevas.keys()),
    ])
  )

  const { data: productos, error: productosError } = await supabase
    .from('productos')
    .select('id, nombre, precio, stock, activo, eliminado')
    .eq('negocio_id', negocioId)
    .in('id', todosLosProductoIds)

  if (productosError || !productos || productos.length !== todosLosProductoIds.length) {
    redirect(`/pedidos?editar=${pedidoIdSeguro}&mensaje=error_producto_edicion`)
  }

  const productosMap = new Map(productos.map((p: any) => [Number(p.id), p]))

  let totalNuevo = 0

  const detalleInsert = Array.from(cantidadesNuevas.entries()).map(
    ([productoId, cantidad]) => {
      const producto = productosMap.get(productoId)

      if (!producto || producto.eliminado || producto.activo === false) {
        redirect(`/pedidos?editar=${pedidoIdSeguro}&mensaje=error_producto_edicion`)
      }

      const stockActual = Number(producto.stock ?? 0)
      const cantidadAnterior = cantidadesAnteriores.get(productoId) ?? 0
      const disponibleReal = stockActual + cantidadAnterior

      if (cantidad > disponibleReal) {
        redirect(`/pedidos?editar=${pedidoIdSeguro}&mensaje=stock_insuficiente_edicion`)
      }

      const precioUnitario = Number(producto.precio ?? 0)
      const subtotal = precioUnitario * cantidad
      totalNuevo += subtotal

      return {
        pedido_id: pedidoIdSeguro,
        producto_id: productoId,
        cantidad,
        precio_unitario: precioUnitario,
        subtotal,
        negocio_id: negocioId,
      }
    }
  )

  for (const productoId of todosLosProductoIds) {
    const producto = productosMap.get(productoId)
    if (!producto) continue

    const stockActual = Number(producto.stock ?? 0)
    const cantidadAnterior = cantidadesAnteriores.get(productoId) ?? 0
    const cantidadNueva = cantidadesNuevas.get(productoId) ?? 0
    const nuevoStock = stockActual + cantidadAnterior - cantidadNueva

    if (nuevoStock < 0) {
      redirect(`/pedidos?editar=${pedidoIdSeguro}&mensaje=stock_insuficiente_edicion`)
    }

    const { error: stockError } = await supabase
      .from('productos')
      .update({ stock: nuevoStock })
      .eq('id', productoId)
      .eq('negocio_id', negocioId)

    if (stockError) {
      console.error(
        'Error actualizando stock al editar pedido:',
        stockError.message
      )
      redirect('/pedidos?mensaje=error_stock_edicion')
    }
  }

  const { error: deleteDetalleError } = await supabase
    .from('pedido_detalle')
    .delete()
    .eq('pedido_id', pedidoIdSeguro)
    .eq('negocio_id', negocioId)

  if (deleteDetalleError) {
    console.error(
      'Error eliminando detalle anterior:',
      deleteDetalleError.message
    )
    redirect('/pedidos?mensaje=error_actualizar')
  }

  const { error: insertDetalleError } = await supabase
    .from('pedido_detalle')
    .insert(detalleInsert)

  if (insertDetalleError) {
    console.error(
      'Error insertando detalle nuevo:',
      insertDetalleError.message
    )
    redirect('/pedidos?mensaje=error_actualizar')
  }

  const { error: updatePedidoError } = await supabase
    .from('pedidos')
    .update({
      cliente_id,
      total: totalNuevo,
    })
    .eq('id', pedidoIdSeguro)
    .eq('negocio_id', negocioId)

  if (updatePedidoError) {
    console.error(
      'Error actualizando encabezado del pedido:',
      updatePedidoError.message
    )
    redirect('/pedidos?mensaje=error_actualizar')
  }

  await registrarBitacoraAdmin({
    adminId: perfil.id,
    negocioId,
    accion: 'actualizar_pedido',
    descripcion: `Actualizó pedido #${pedidoIdSeguro}. Nuevo cliente: "${
      (clienteValido as any).nombre
    }". Nuevo total: Q ${totalNuevo.toFixed(2)}. Productos: ${
      detalleInsert.length
    }.`,
  })

  revalidatePath('/pedidos')
  revalidatePath('/pagos')
  revalidatePath('/dashboard')
  revalidatePath('/bitacora')
  redirect('/pedidos?mensaje=pedido_actualizado')
}

async function eliminarPedido(formData: FormData) {
  'use server'

  const supabase = createAdminClient()
  const { perfil, negocioId } = await requireNegocioOperativo()

  if (!esAdminOSuperadmin(perfil.rol)) {
    redirect('/pedidos?mensaje=no_autorizado')
  }

  const id = parsePositiveInt(formData.get('id'))
  if (!id) {
    redirect('/pedidos?mensaje=error')
  }

  const { data: pedido, error: pedidoError } = await supabase
    .from('pedidos')
    .select(
      `
      *,
      clientes(nombre, nit)
    `
    )
    .eq('id', id)
    .eq('negocio_id', negocioId)
    .single()

  if (pedidoError || !pedido) {
    redirect('/pedidos?mensaje=error')
  }

  const { data: pagosAsociados, error: pagosError } = await supabase
    .from('pagos')
    .select('id')
    .eq('pedido_id', id)
    .eq('negocio_id', negocioId)
    .eq('eliminado', false)
    .limit(1)

  if (pagosError) {
    console.error('Error consultando pagos asociados:', pagosError.message)
    redirect('/pedidos?mensaje=error')
  }

  if (pagosAsociados && pagosAsociados.length > 0) {
    redirect('/pedidos?mensaje=pedido_con_pagos')
  }

  const { data: detalles, error: detallesError } = await supabase
    .from('pedido_detalle')
    .select('producto_id, cantidad')
    .eq('pedido_id', id)
    .eq('negocio_id', negocioId)

  if (detallesError) {
    console.error('Error consultando detalles del pedido:', detallesError.message)
    redirect('/pedidos?mensaje=error')
  }

  if (detalles && detalles.length > 0) {
    const productoIds = detalles.map((d: any) => Number(d.producto_id))

    const { data: productosRelacionados, error: productosError } = await supabase
      .from('productos')
      .select('id, stock')
      .eq('negocio_id', negocioId)
      .in('id', productoIds)

    if (productosError) {
      console.error(
        'Error consultando productos relacionados:',
        productosError.message
      )
      redirect('/pedidos?mensaje=error')
    }

    const productosMap = new Map(
      ((productosRelacionados ?? []) as any[]).map((p) => [Number(p.id), p])
    )

    for (const detalle of detalles as any[]) {
      const producto = productosMap.get(Number(detalle.producto_id))
      if (!producto) continue

      const { error: stockError } = await supabase
        .from('productos')
        .update({
          stock: Number(producto.stock ?? 0) + Number(detalle.cantidad ?? 0),
        })
        .eq('id', Number(detalle.producto_id))
        .eq('negocio_id', negocioId)

      if (stockError) {
        console.error(
          'Error devolviendo stock al eliminar pedido:',
          stockError.message
        )
        redirect('/pedidos?mensaje=error')
      }
    }

    const { error: deleteDetalleError } = await supabase
      .from('pedido_detalle')
      .delete()
      .eq('pedido_id', id)
      .eq('negocio_id', negocioId)

    if (deleteDetalleError) {
      console.error(
        'Error eliminando detalle del pedido:',
        deleteDetalleError.message
      )
      redirect('/pedidos?mensaje=error')
    }
  } else if ((pedido as any).producto_id) {
    const { data: producto, error: productoError } = await supabase
      .from('productos')
      .select('id, stock')
      .eq('id', (pedido as any).producto_id)
      .eq('negocio_id', negocioId)
      .single()

    if (!productoError && producto) {
      await supabase
        .from('productos')
        .update({
          stock: Number((producto as any).stock ?? 0) + Number((pedido as any).cantidad ?? 0),
        })
        .eq('id', (producto as any).id)
        .eq('negocio_id', negocioId)
    }
  }

  const { error: deleteError } = await supabase
    .from('pedidos')
    .delete()
    .eq('id', id)
    .eq('negocio_id', negocioId)

  if (deleteError) {
    console.error('Error eliminando pedido:', deleteError)
    redirect('/pedidos?mensaje=error')
  }

  await registrarBitacoraAdmin({
    adminId: perfil.id,
    negocioId,
    accion: 'eliminar_pedido',
    descripcion: `Eliminó pedido #${id} del cliente "${(pedido as any).clientes?.nombre ?? '-'}" por Q ${Number(
      (pedido as any).total ?? 0
    ).toFixed(2)}.`,
  })

  revalidatePath('/pedidos')
  revalidatePath('/pagos')
  revalidatePath('/dashboard')
  revalidatePath('/bitacora')
  redirect('/pedidos?mensaje=eliminado')
}

export default async function PedidosPage({
  searchParams,
}: {
  searchParams?: Promise<{ mensaje?: string; editar?: string }>
}) {
  await asegurarClienteCF()

  const supabase = createAdminClient()
  const { perfil, negocioId, enModoNegocio, negocio } =
    await requireNegocioOperativo()

  const params = await searchParams
  const mensaje = params?.mensaje
  const editarIdRaw = Number(params?.editar ?? 0)
  const editarId =
    Number.isInteger(editarIdRaw) && editarIdRaw > 0 ? editarIdRaw : null

  const { data: pedidos, error: pedidosError } = await supabase
    .from('pedidos')
    .select(
      `
      *,
      clientes(nombre),
      productos(nombre, precio)
    `
    )
    .eq('negocio_id', negocioId)
    .order('id', { ascending: false })

  const pedidoIds = (pedidos ?? []).map((p: any) => Number(p.id))

  const { data: detalles } =
    pedidoIds.length > 0
      ? await supabase
          .from('pedido_detalle')
          .select(
            `
            pedido_id,
            producto_id,
            cantidad,
            subtotal,
            productos(nombre)
          `
          )
          .eq('negocio_id', negocioId)
          .in('pedido_id', pedidoIds)
      : { data: [] as any[] }

  const { data: pagos } = await supabase
    .from('pagos')
    .select('pedido_id, monto')
    .eq('negocio_id', negocioId)
    .eq('eliminado', false)

  const { data: clientes } = await supabase
    .from('clientes')
    .select('id, nombre, nit, nit_normalizado, telefono, direccion')
    .eq('negocio_id', negocioId)
    .order('nombre', { ascending: true })

  const { data: productos } = await supabase
    .from('productos')
    .select('*')
    .eq('negocio_id', negocioId)
    .eq('eliminado', false)
    .order('nombre', { ascending: true })

  const pagosPorPedido = new Map<number, number>()

  for (const pago of pagos ?? []) {
    const pedidoId = Number((pago as any).pedido_id)
    const acumulado = pagosPorPedido.get(pedidoId) ?? 0
    pagosPorPedido.set(pedidoId, acumulado + Number((pago as any).monto ?? 0))
  }

  const detallesPorPedido = new Map<number, any[]>()

  for (const detalle of detalles ?? []) {
    const pedidoId = Number((detalle as any).pedido_id)
    const listaActual = detallesPorPedido.get(pedidoId) ?? []
    listaActual.push(detalle)
    detallesPorPedido.set(pedidoId, listaActual)
  }

  const pedidosConEstado =
    pedidos?.map((p: any) => {
      const total = Number(p.total ?? 0)
      const pagado = pagosPorPedido.get(Number(p.id)) ?? 0
      const detallePedido = detallesPorPedido.get(Number(p.id)) ?? []

      const tieneDetalle = detallePedido.length > 0
      const esLegacy = !tieneDetalle && Boolean(p.producto_id)
      const estaVacio = !tieneDetalle && !esLegacy

      let estado = 'Pendiente'

      if (total <= 0 && estaVacio) {
        estado = 'Devuelto'
      } else if (estaVacio && total > 0) {
        estado = 'Incompleto'
      } else if (pagado > 0 && pagado < total) {
        estado = 'Abonado'
      } else if (pagado >= total && total > 0) {
        estado = 'Pagado'
      }

      const nombreProducto = tieneDetalle
        ? detallePedido
            .map((d: any) =>
              Array.isArray(d.productos)
                ? d.productos[0]?.nombre ?? 'Producto'
                : d.productos?.nombre ?? 'Producto'
            )
            .join(', ')
        : total <= 0 && estaVacio
          ? 'Devuelto'
          : Array.isArray(p.productos)
            ? p.productos[0]?.nombre ?? 'Sin detalle'
            : p.productos?.nombre ?? 'Sin detalle'

      const cantidadTotal = tieneDetalle
        ? detallePedido.reduce(
            (acc: number, d: any) => acc + Number(d.cantidad ?? 0),
            0
          )
        : total <= 0 && estaVacio
          ? 0
          : Number(p.cantidad ?? 0)

      return {
        ...p,
        estado,
        nombreProducto,
        cantidadTotal,
      }
    }) ?? []

  const puedeCrear = ['usuario', 'admin', 'superadmin'].includes(perfil.rol ?? '')
  const puedeEliminar = esAdminOSuperadmin(perfil.rol)
  const puedeEditar = esAdminOSuperadmin(perfil.rol)

  let pedidoEditando: any = null
  let detallesEditando: { producto_id: number; cantidad: number }[] = []

  if (puedeEditar && editarId) {
    pedidoEditando = pedidos?.find((p: any) => Number(p.id) === editarId) ?? null

    if (!pedidoEditando) {
      redirect('/pedidos?mensaje=pedido_no_encontrado')
    }

    const pagosDelPedido = pagosPorPedido.get(editarId) ?? 0
    if (pagosDelPedido > 0) {
      redirect('/pedidos?mensaje=pedido_con_pagos_edicion')
    }

    detallesEditando = (detallesPorPedido.get(editarId) ?? []).map((d: any) => ({
      producto_id: Number(d.producto_id),
      cantidad: Number(d.cantidad ?? 0),
    }))
  }

  const formAction =
    pedidoEditando && puedeEditar
      ? actualizarPedido.bind(null, Number(pedidoEditando.id))
      : guardarPedido

  const esError =
    mensaje?.startsWith('error') ||
    mensaje === 'stock_insuficiente' ||
    mensaje === 'stock_insuficiente_edicion' ||
    mensaje === 'no_autorizado' ||
    mensaje === 'no_autorizado_edicion' ||
    mensaje === 'pedido_con_pagos' ||
    mensaje === 'pedido_con_pagos_edicion' ||
    mensaje === 'cliente_invalido' ||
    mensaje === 'cliente_invalido_edicion' ||
    mensaje === 'pedido_no_encontrado'

  return (
    <PrivateLayout
      title="Pedidos"
      subtitle={
        enModoNegocio && negocio?.nombre
          ? `Gestión de pedidos de ${negocio.nombre}`
          : 'Crea pedidos y controla su estado'
      }
    >
      <div className="space-y-6">
        {mensaje && (
          <div
            className={`rounded-2xl border px-4 py-3 text-sm font-medium ${
              esError
                ? 'border-red-200 bg-red-50 text-red-700'
                : 'border-green-200 bg-green-50 text-green-700'
            }`}
          >
            {mensaje === 'creado' && 'Pedido creado correctamente'}
            {mensaje === 'eliminado' && 'Pedido eliminado correctamente'}
            {mensaje === 'pedido_actualizado' && 'Pedido actualizado correctamente'}
            {mensaje === 'error' && 'Ocurrió un error en la operación'}
            {mensaje === 'error_producto' && 'Producto inválido'}
            {mensaje === 'error_producto_edicion' &&
              'Uno o más productos del pedido editado no son válidos'}
            {mensaje === 'error_detalle' && 'Error en el detalle del pedido'}
            {mensaje === 'error_detalle_edicion' &&
              'Error en el detalle del pedido editado'}
            {mensaje === 'error_stock' &&
              'Hubo un problema actualizando el stock'}
            {mensaje === 'error_stock_edicion' &&
              'Hubo un problema actualizando el stock del pedido editado'}
            {mensaje === 'error_actualizar' &&
              'Ocurrió un error actualizando el pedido'}
            {mensaje === 'stock_insuficiente' && 'Stock insuficiente'}
            {mensaje === 'stock_insuficiente_edicion' &&
              'No hay stock suficiente para guardar la edición del pedido'}
            {mensaje === 'cliente_invalido' &&
              'Debes seleccionar un cliente válido del negocio actual'}
            {mensaje === 'cliente_invalido_edicion' &&
              'El cliente seleccionado para la edición no es válido'}
            {mensaje === 'no_autorizado' &&
              'No tienes permisos para eliminar pedidos'}
            {mensaje === 'no_autorizado_edicion' &&
              'No tienes permisos para editar pedidos'}
            {mensaje === 'pedido_con_pagos' &&
              'No puedes eliminar este pedido porque ya tiene pagos registrados'}
            {mensaje === 'pedido_con_pagos_edicion' &&
              'No puedes editar este pedido porque ya tiene pagos registrados'}
            {mensaje === 'pedido_no_encontrado' &&
              'El pedido que intentas editar no existe o no pertenece al negocio actual'}
          </div>
        )}

        {puedeCrear && (
          <PedidoForm
            clientes={(clientes ?? []).map((c: any) => ({
              id: Number(c.id),
              nombre: c.nombre ?? '',
              nit: c.nit ?? null,
              nit_normalizado: c.nit_normalizado ?? null,
              telefono: c.telefono ?? null,
              direccion: c.direccion ?? null,
            }))}
            productos={(productos ?? []).map((p: any) => ({
              id: Number(p.id),
              nombre: p.nombre,
              precio: Number(p.precio ?? 0),
              stock: Number(p.stock ?? 0),
            }))}
            action={formAction}
            title={
              pedidoEditando
                ? `Editar pedido #${Number(pedidoEditando.id)}`
                : 'Crear pedido'
            }
            subtitle={
              pedidoEditando
                ? 'Estás editando un pedido. Reescribe cliente, productos o cantidades y luego guarda los cambios.'
                : 'Primero identifica al cliente por NIT o usa Consumidor Final, luego agrega los productos del pedido.'
            }
            submitLabel={
              pedidoEditando ? 'Guardar cambios del pedido' : 'Guardar pedido completo'
            }
            initialNit={
              pedidoEditando
                ? String(
                    (clientes ?? []).find(
                      (c: any) =>
                        Number(c.id) === Number(pedidoEditando.cliente_id)
                    )?.nit ?? ''
                  )
                : ''
            }
            initialClienteId={
              pedidoEditando ? String(Number(pedidoEditando.cliente_id)) : ''
            }
            initialItems={pedidoEditando ? detallesEditando : []}
          />
        )}

        {pedidoEditando && (
          <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
            Estás editando el pedido #{Number(pedidoEditando.id)}. Si no quieres
            continuar, recarga la página o entra otra vez a Pedidos sin el modo
            edición.
          </div>
        )}

        {pedidosError && (
          <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            Error: {(pedidosError as any).message}
          </div>
        )}

        <PedidosClientView
          pedidos={pedidosConEstado}
          puedeEliminar={puedeEliminar}
          puedeEditar={puedeEditar}
          eliminarPedidoAction={eliminarPedido}
        />
      </div>
    </PrivateLayout>
  )
}