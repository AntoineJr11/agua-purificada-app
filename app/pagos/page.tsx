import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { esAdminOSuperadmin } from '@/lib/auth'
import { requireNegocioOperativo } from '@/lib/tenant'
import { createAdminClient } from '@/lib/supabase-admin'
import PrivateLayout from '../dashboard/_components/private-layout'
import PagosClientView from './pagos-client-view'

type PedidoConCliente = {
  id: number
  total: number
  cliente_nombre: string
  cliente_telefono: string | null
  cliente_nit: string | null
  producto_nombre: string
  total_pagado: number
  saldo_pendiente: number
  created_at: string | null
  fecha_texto: string
}

type ProductoDetalleRelacion = {
  nombre: string
} | null

type DetallePedidoRow = {
  pedido_id: number
  producto_id: number
  cantidad: number
  precio_unitario: number
  subtotal: number
  productos: { nombre: string } | { nombre: string }[] | null
}

export type PedidoDevolucion = {
  pedido_id: number
  cliente_nombre: string
  cliente_telefono: string | null
  cliente_nit: string | null
  fecha_pedido: string | null
  fecha_pedido_texto: string
  total_pedido: number
  total_pagado: number
  saldo_pendiente: number
  productos_resumen: string
  items: {
    producto_id: number
    nombre: string
    cantidad_disponible: number
    precio_unitario: number
  }[]
}

export type PagoFila = {
  id: number
  pedido_id: number
  cliente_nombre: string
  cliente_telefono: string | null
  cliente_nit: string | null
  fecha_pedido: string | null
  fecha_pedido_texto: string
  producto_nombre: string
  total_pedido: number
  monto: number
  metodo_pago: string
  observaciones: string | null
  es_movimiento_automatico: boolean
  pedido_devolucion: PedidoDevolucion | null
}

function parsePositiveInt(value: FormDataEntryValue | string | number | null) {
  const numero = Number(value)
  return Number.isInteger(numero) && numero > 0 ? numero : null
}

function parsePositiveMoney(value: FormDataEntryValue | string | number | null) {
  const numero = Number(value)
  return Number.isFinite(numero) && numero > 0 ? numero : null
}

function obtenerNombreProductoRelacion(
  productos:
    | ProductoDetalleRelacion
    | ProductoDetalleRelacion[]
    | null
    | undefined
) {
  if (Array.isArray(productos)) {
    return productos[0]?.nombre ?? 'Varios productos'
  }

  return productos?.nombre ?? 'Varios productos'
}

function formatDateTime(value: string | null | undefined) {
  if (!value) return '-'

  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '-'

  return new Intl.DateTimeFormat('es-GT', {
    dateStyle: 'short',
    timeStyle: 'medium',
  }).format(date)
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

async function guardarPago(formData: FormData) {
  'use server'

  const supabase = createAdminClient()
  const { perfil, negocioId } = await requireNegocioOperativo()

  const pedido_id = parsePositiveInt(formData.get('pedido_id'))
  const monto = parsePositiveMoney(formData.get('monto'))
  const metodo_pago = String(formData.get('metodo_pago') || '').trim()
  const observaciones = String(formData.get('observaciones') || '').trim()
  const origen_pago = String(formData.get('origen_pago') || '').trim()

  if (!pedido_id || !monto || !metodo_pago) {
    redirect('/pagos?mensaje=error_campos')
  }

  const { data: pedido, error: pedidoError } = await supabase
    .from('pedidos')
    .select(
      `
      *,
      clientes(nombre, nit),
      productos(nombre)
    `
    )
    .eq('id', pedido_id)
    .eq('negocio_id', negocioId)
    .single()

  if (pedidoError || !pedido) {
    redirect('/pagos?mensaje=pedido_invalido')
  }

  const totalPedido = Number((pedido as any).total ?? 0)
  if (totalPedido <= 0) {
    redirect('/pagos?mensaje=sin_saldo')
  }

  const { data: pagos, error: pagosError } = await supabase
    .from('pagos')
    .select('monto')
    .eq('pedido_id', pedido_id)
    .eq('negocio_id', negocioId)
    .eq('eliminado', false)

  if (pagosError) {
    console.error('Error consultando pagos:', pagosError.message)
    redirect('/pagos?mensaje=error')
  }

  const totalPagado =
    pagos?.reduce((acc, p: any) => acc + Number(p.monto ?? 0), 0) ?? 0

  const saldoPendiente = totalPedido - totalPagado

  if (saldoPendiente <= 0) {
    redirect('/pagos?mensaje=sin_saldo')
  }

  if (monto > saldoPendiente) {
    redirect('/pagos?mensaje=excede_pago')
  }

  const { data: pagoCreado, error: insertError } = await supabase
    .from('pagos')
    .insert([
      {
        pedido_id,
        monto,
        metodo_pago,
        observaciones: observaciones || null,
        negocio_id: negocioId,
        eliminado: false,
      },
    ])
    .select('id')
    .single()

  if (insertError || !pagoCreado) {
    console.error('Error registrando pago:', insertError?.message)
    redirect('/pagos?mensaje=error')
  }

  await registrarBitacoraAdmin({
    adminId: perfil.id,
    negocioId,
    accion: 'crear_pago',
    descripcion: `Registró pago #${pagoCreado.id} de Q ${monto.toFixed(
      2
    )} para pedido #${pedido_id} del cliente "${
      (pedido as any).clientes?.nombre ?? '-'
    }" por método "${metodo_pago}"${
      observaciones ? ` con observación "${observaciones}"` : ''
    }${origen_pago ? ` usando el atajo "${origen_pago}"` : ''}.`,
  })

  revalidatePath('/pagos')
  revalidatePath('/dashboard')
  revalidatePath('/bitacora')
  redirect('/pagos?mensaje=creado')
}

async function actualizarPago(formData: FormData) {
  'use server'

  const supabase = createAdminClient()
  const { perfil, negocioId } = await requireNegocioOperativo()

  if (!esAdminOSuperadmin(perfil.rol)) {
    redirect('/pagos?mensaje=no_autorizado')
  }

  const id = parsePositiveInt(formData.get('id'))
  const monto = parsePositiveMoney(formData.get('monto'))
  const metodo_pago = String(formData.get('metodo_pago') || '').trim()
  const observaciones = String(formData.get('observaciones') || '').trim()

  if (!id || !monto || !metodo_pago) {
    redirect('/pagos?mensaje=error_campos')
  }

  const { data: pagoActual, error: pagoError } = await supabase
    .from('pagos')
    .select(
      `
      *,
      pedidos(
        id,
        total,
        clientes(nombre, nit)
      )
    `
    )
    .eq('id', id)
    .eq('negocio_id', negocioId)
    .eq('eliminado', false)
    .single()

  if (pagoError || !pagoActual) {
    console.error('Error obteniendo pago para editar:', pagoError?.message)
    redirect('/pagos?mensaje=error')
  }

  if (Number((pagoActual as any).monto ?? 0) < 0) {
    redirect('/pagos?mensaje=no_autorizado')
  }

  if (String((pagoActual as any).metodo_pago ?? '').trim() === 'Reembolso') {
    redirect('/pagos?mensaje=no_autorizado')
  }

  const pedidoId = Number((pagoActual as any).pedido_id)
  const totalPedido = Number((pagoActual as any).pedidos?.total ?? 0)

  const { data: otrosPagos, error: otrosPagosError } = await supabase
    .from('pagos')
    .select('monto')
    .eq('pedido_id', pedidoId)
    .eq('negocio_id', negocioId)
    .eq('eliminado', false)
    .neq('id', id)

  if (otrosPagosError) {
    console.error('Error consultando otros pagos:', otrosPagosError.message)
    redirect('/pagos?mensaje=error')
  }

  const totalOtrosPagos =
    otrosPagos?.reduce((acc, p: any) => acc + Number(p.monto ?? 0), 0) ?? 0

  const saldoDisponibleParaEstePago = totalPedido - totalOtrosPagos

  if (saldoDisponibleParaEstePago <= 0) {
    redirect('/pagos?mensaje=sin_saldo')
  }

  if (monto > saldoDisponibleParaEstePago) {
    redirect('/pagos?mensaje=excede_pago_edicion')
  }

  const montoAnterior = Number((pagoActual as any).monto ?? 0)
  const metodoAnterior = String((pagoActual as any).metodo_pago ?? '')
  const observacionAnterior = String((pagoActual as any).observaciones ?? '')

  const { error: updateError } = await supabase
    .from('pagos')
    .update({
      monto,
      metodo_pago,
      observaciones: observaciones || null,
    })
    .eq('id', id)
    .eq('negocio_id', negocioId)

  if (updateError) {
    console.error('Error actualizando pago:', updateError.message)
    redirect('/pagos?mensaje=error')
  }

  const cambios: string[] = []

  if (montoAnterior !== monto) {
    cambios.push(`monto: Q ${montoAnterior.toFixed(2)} → Q ${monto.toFixed(2)}`)
  }

  if (metodoAnterior !== metodo_pago) {
    cambios.push(`método: "${metodoAnterior}" → "${metodo_pago}"`)
  }

  if (observacionAnterior !== observaciones) {
    cambios.push(
      `observaciones: "${observacionAnterior || '-'}" → "${
        observaciones || '-'
      }"`
    )
  }

  await registrarBitacoraAdmin({
    adminId: perfil.id,
    negocioId,
    accion: 'actualizar_pago',
    descripcion:
      cambios.length > 0
        ? `Actualizó pago #${id} del pedido #${pedidoId}. Cambios: ${cambios.join(
            ' | '
          )}.`
        : `Guardó pago #${id} sin cambios visibles.`,
  })

  revalidatePath('/pagos')
  revalidatePath('/dashboard')
  revalidatePath('/bitacora')
  redirect('/pagos?mensaje=actualizado')
}

async function eliminarPago(formData: FormData) {
  'use server'

  const supabase = createAdminClient()
  const { perfil, negocioId } = await requireNegocioOperativo()

  if (!esAdminOSuperadmin(perfil.rol)) {
    redirect('/pagos?mensaje=no_autorizado')
  }

  const id = parsePositiveInt(formData.get('id'))
  const motivo = String(formData.get('motivo_eliminacion') || '').trim() || null
  const detalleMotivo =
    String(formData.get('detalle_motivo_eliminacion') || '').trim() || null

  if (!id) {
    redirect('/pagos?mensaje=error')
  }

  if (!motivo) {
    redirect('/pagos?mensaje=motivo_obligatorio')
  }

  const { data: pago, error: pagoError } = await supabase
    .from('pagos')
    .select(
      `
      *,
      pedidos(
        id,
        clientes(nombre, nit)
      )
    `
    )
    .eq('id', id)
    .eq('negocio_id', negocioId)
    .eq('eliminado', false)
    .single()

  if (pagoError || !pago) {
    console.error('Error obteniendo pago:', pagoError?.message)
    redirect('/pagos?mensaje=error')
  }

  if (Number((pago as any).monto ?? 0) < 0) {
    redirect('/pagos?mensaje=no_autorizado')
  }

  if (String((pago as any).metodo_pago ?? '').trim() === 'Reembolso') {
    redirect('/pagos?mensaje=no_autorizado')
  }

  const motivoFinal = detalleMotivo ? `${motivo}. ${detalleMotivo}` : motivo

  const { error } = await supabase
    .from('pagos')
    .update({
      eliminado: true,
      eliminado_at: new Date().toISOString(),
      eliminado_por: perfil.id,
      motivo_eliminacion: motivoFinal,
    })
    .eq('id', id)
    .eq('negocio_id', negocioId)

  if (error) {
    console.error('Error eliminando pago:', error.message)
    redirect('/pagos?mensaje=error')
  }

  await registrarBitacoraAdmin({
    adminId: perfil.id,
    negocioId,
    accion: 'eliminar_pago',
    descripcion: `Eliminó lógicamente pago #${id} del pedido #${
      (pago as any).pedido_id
    } por Q ${Number((pago as any).monto ?? 0).toFixed(2)} con método "${
      (pago as any).metodo_pago ?? '-'
    }"${motivoFinal ? `, motivo: ${motivoFinal}` : ''}.`,
  })

  revalidatePath('/pagos')
  revalidatePath('/dashboard')
  revalidatePath('/bitacora')
  redirect('/pagos?mensaje=eliminado')
}

async function registrarDevolucion(formData: FormData) {
  'use server'

  const supabase = createAdminClient()
  const { perfil, negocioId } = await requireNegocioOperativo()

  if (!esAdminOSuperadmin(perfil.rol)) {
    redirect('/pagos?mensaje=no_autorizado')
  }

  const pedido_id = parsePositiveInt(formData.get('pedido_id'))
  const producto_id = parsePositiveInt(formData.get('producto_id'))
  const cantidad = parsePositiveInt(formData.get('cantidad'))
  const motivo = String(formData.get('motivo') || '').trim()
  const observaciones = String(formData.get('observaciones') || '').trim()

  if (!pedido_id || !producto_id || !cantidad || !motivo) {
    redirect('/pagos?mensaje=devolucion_error_campos')
  }

  const { data: pedido, error: pedidoError } = await supabase
    .from('pedidos')
    .select(
      `
      id,
      total,
      cliente_id,
      clientes(nombre, telefono, nit)
    `
    )
    .eq('id', pedido_id)
    .eq('negocio_id', negocioId)
    .single()

  if (pedidoError || !pedido) {
    redirect('/pagos?mensaje=pedido_invalido')
  }

  const { data: detalle, error: detalleError } = await supabase
    .from('pedido_detalle')
    .select(
      `
      *,
      productos(nombre, stock)
    `
    )
    .eq('pedido_id', pedido_id)
    .eq('producto_id', producto_id)
    .eq('negocio_id', negocioId)
    .single()

  if (detalleError || !detalle) {
    redirect('/pagos?mensaje=devolucion_producto_invalido')
  }

  const cantidadDisponible = Number((detalle as any).cantidad ?? 0)
  if (cantidad > cantidadDisponible) {
    redirect('/pagos?mensaje=devolucion_cantidad_invalida')
  }

  const precioUnitario = Number((detalle as any).precio_unitario ?? 0)
  const montoDevolucion = precioUnitario * cantidad

  const totalPedidoActual = Number((pedido as any).total ?? 0)
  const nuevoTotalPedido = Math.max(totalPedidoActual - montoDevolucion, 0)
  const nuevoStock = Number((detalle as any).productos?.stock ?? 0) + cantidad
  const nuevaCantidadDetalle = cantidadDisponible - cantidad
  const nuevoSubtotalDetalle = nuevaCantidadDetalle * precioUnitario

  const { data: devolucionCreada, error: devolucionError } = await supabase
    .from('devoluciones')
    .insert([
      {
        negocio_id: negocioId,
        pedido_id,
        cliente_id: Number((pedido as any).cliente_id),
        admin_id: perfil.id,
        producto_id,
        cantidad,
        precio_unitario: precioUnitario,
        monto_total: montoDevolucion,
        motivo,
        tipo_ajuste_financiero: 'reembolso',
        observaciones: observaciones || null,
      },
    ])
    .select('id')
    .single()

  if (devolucionError || !devolucionCreada) {
    console.error('Error creando devolución:', devolucionError?.message)
    redirect('/pagos?mensaje=error')
  }

  const { error: detalleDevolucionError } = await supabase
    .from('devolucion_detalle')
    .insert([
      {
        devolucion_id: Number(devolucionCreada.id),
        negocio_id: negocioId,
        pedido_id,
        producto_id,
        cantidad,
        precio_unitario: precioUnitario,
        subtotal: montoDevolucion,
      },
    ])

  if (detalleDevolucionError) {
    console.error(
      'Error creando detalle devolución:',
      detalleDevolucionError.message
    )
    redirect('/pagos?mensaje=error')
  }

  const { error: stockError } = await supabase
    .from('productos')
    .update({ stock: nuevoStock })
    .eq('id', producto_id)
    .eq('negocio_id', negocioId)

  if (stockError) {
    console.error('Error ajustando stock por devolución:', stockError.message)
    redirect('/pagos?mensaje=error')
  }

  if (nuevaCantidadDetalle <= 0) {
    const { error: deleteDetalleError } = await supabase
      .from('pedido_detalle')
      .delete()
      .eq('pedido_id', pedido_id)
      .eq('producto_id', producto_id)
      .eq('negocio_id', negocioId)

    if (deleteDetalleError) {
      console.error(
        'Error eliminando detalle de pedido:',
        deleteDetalleError.message
      )
      redirect('/pagos?mensaje=error')
    }
  } else {
    const { error: updateDetalleError } = await supabase
      .from('pedido_detalle')
      .update({
        cantidad: nuevaCantidadDetalle,
        subtotal: nuevoSubtotalDetalle,
      })
      .eq('pedido_id', pedido_id)
      .eq('producto_id', producto_id)
      .eq('negocio_id', negocioId)

    if (updateDetalleError) {
      console.error(
        'Error actualizando detalle de pedido:',
        updateDetalleError.message
      )
      redirect('/pagos?mensaje=error')
    }
  }

  const { error: updatePedidoError } = await supabase
    .from('pedidos')
    .update({ total: nuevoTotalPedido })
    .eq('id', pedido_id)
    .eq('negocio_id', negocioId)

  if (updatePedidoError) {
    console.error(
      'Error actualizando total del pedido:',
      updatePedidoError.message
    )
    redirect('/pagos?mensaje=error')
  }

  const { error: pagoNegativoError } = await supabase.from('pagos').insert([
    {
      pedido_id,
      monto: -montoDevolucion,
      metodo_pago: 'Reembolso',
      observaciones: `Reembolso por devolución #${devolucionCreada.id}`,
      negocio_id: negocioId,
      eliminado: false,
    },
  ])

  if (pagoNegativoError) {
    console.error('Error creando reembolso:', pagoNegativoError.message)
    redirect('/pagos?mensaje=error')
  }

  await registrarBitacoraAdmin({
    adminId: perfil.id,
    negocioId,
    accion: 'registrar_devolucion',
    descripcion: `Registró devolución #${devolucionCreada.id} del pedido #${pedido_id} del producto "${
      (detalle as any).productos?.nombre ?? '-'
    }", cantidad ${cantidad}, monto Q ${montoDevolucion.toFixed(
      2
    )}, tratamiento financiero "reembolso" y motivo "${motivo}".`,
  })

  revalidatePath('/pagos')
  revalidatePath('/pedidos')
  revalidatePath('/dashboard')
  revalidatePath('/bitacora')
  redirect('/pagos?mensaje=devolucion_creada')
}

export default async function PagosPage({
  searchParams,
}: {
  searchParams?: Promise<{ mensaje?: string }>
}) {
  const supabase = createAdminClient()
  const { perfil, negocioId, enModoNegocio, negocio } =
    await requireNegocioOperativo()

  const params = await searchParams
  const mensaje = params?.mensaje

  const { data: pagos, error: pagosTablaError } = await supabase
    .from('pagos')
    .select(
      `
      *,
      pedidos(
        id,
        total,
        created_at,
        clientes(nombre, telefono, nit),
        productos(nombre)
      )
    `
    )
    .eq('negocio_id', negocioId)
    .eq('eliminado', false)
    .order('id', { ascending: false })

  const { data: pedidosRaw, error: pedidosError } = await supabase
    .from('pedidos')
    .select(
      `
      id,
      total,
      created_at,
      cliente_id,
      producto_id,
      clientes(nombre, telefono, nit),
      productos(nombre)
    `
    )
    .eq('negocio_id', negocioId)
    .order('id', { ascending: false })

  const { data: pagosRaw } = await supabase
    .from('pagos')
    .select('pedido_id, monto')
    .eq('negocio_id', negocioId)
    .eq('eliminado', false)

  const pedidoIds = (pedidosRaw ?? []).map((p: any) => Number(p.id))

  const { data: detallesRaw } =
    pedidoIds.length > 0
      ? await supabase
          .from('pedido_detalle')
          .select(
            `
            pedido_id,
            producto_id,
            cantidad,
            precio_unitario,
            subtotal,
            productos(nombre)
          `
          )
          .eq('negocio_id', negocioId)
          .in('pedido_id', pedidoIds)
      : { data: [] as DetallePedidoRow[] }

  const detallesPorPedido = new Map<number, DetallePedidoRow[]>()

  for (const detalle of (detallesRaw ?? []) as any[]) {
    const pedidoId = Number((detalle as any).pedido_id)
    const listaActual = detallesPorPedido.get(pedidoId) ?? []
    listaActual.push(detalle as DetallePedidoRow)
    detallesPorPedido.set(pedidoId, listaActual)
  }

  const pagosPorPedido = new Map<number, number>()

  for (const pago of pagosRaw ?? []) {
    const pedidoId = Number((pago as any).pedido_id)
    const actual = pagosPorPedido.get(pedidoId) ?? 0
    pagosPorPedido.set(pedidoId, actual + Number((pago as any).monto ?? 0))
  }

  const pedidosDisponibles: PedidoConCliente[] =
    pedidosRaw
      ?.map((p: any) => {
        const totalPedido = Number(p.total ?? 0)
        const totalPagado = pagosPorPedido.get(Number(p.id)) ?? 0
        const saldoPendiente = totalPedido - totalPagado

        const detallePedido = detallesPorPedido.get(Number(p.id)) ?? []

        const productoNombre =
          detallePedido.length > 0
            ? detallePedido
                .map((d) => obtenerNombreProductoRelacion((d as any).productos))
                .join(', ')
            : obtenerNombreProductoRelacion(p.productos)

        return {
          id: Number(p.id),
          total: totalPedido,
          created_at: p.created_at ?? null,
          fecha_texto: formatDateTime(p.created_at ?? null),
          cliente_nombre: p.clientes?.nombre ?? 'Sin cliente',
          cliente_telefono: p.clientes?.telefono ?? null,
          cliente_nit: p.clientes?.nit ?? null,
          producto_nombre: productoNombre,
          total_pagado: totalPagado,
          saldo_pendiente: saldoPendiente,
        }
      })
      .filter((p) => p.saldo_pendiente > 0) ?? []

  const pedidosDevolucionPorId = new Map<number, PedidoDevolucion>()

  for (const p of pedidosRaw ?? []) {
    const detallePedido = detallesPorPedido.get(Number((p as any).id)) ?? []
    if (detallePedido.length === 0) continue

    const totalPedido = Number((p as any).total ?? 0)
    const totalPagado = pagosPorPedido.get(Number((p as any).id)) ?? 0
    const saldoPendiente = Math.max(totalPedido - totalPagado, 0)

    pedidosDevolucionPorId.set(Number((p as any).id), {
      pedido_id: Number((p as any).id),
      cliente_nombre: (p as any).clientes?.nombre ?? 'Sin cliente',
      cliente_telefono: (p as any).clientes?.telefono ?? null,
      cliente_nit: (p as any).clientes?.nit ?? null,
      fecha_pedido: (p as any).created_at ?? null,
      fecha_pedido_texto: formatDateTime((p as any).created_at ?? null),
      total_pedido: totalPedido,
      total_pagado: totalPagado,
      saldo_pendiente: saldoPendiente,
      productos_resumen: detallePedido
        .map((d) => obtenerNombreProductoRelacion((d as any).productos))
        .join(', '),
      items: detallePedido
        .filter((d) => Number((d as any).cantidad ?? 0) > 0)
        .map((d) => ({
          producto_id: Number((d as any).producto_id),
          nombre: obtenerNombreProductoRelacion((d as any).productos),
          cantidad_disponible: Number((d as any).cantidad ?? 0),
          precio_unitario: Number((d as any).precio_unitario ?? 0),
        })),
    })
  }

  const pagosLista: PagoFila[] =
    pagos?.map((p: any) => {
      const detallePedido = detallesPorPedido.get(Number(p.pedido_id)) ?? []
      const productoNombre =
        detallePedido.length > 0
          ? detallePedido
              .map((d) => obtenerNombreProductoRelacion((d as any).productos))
              .join(', ')
          : obtenerNombreProductoRelacion(p.pedidos?.productos)

      return {
        id: Number(p.id),
        pedido_id: Number(p.pedido_id),
        cliente_nombre: p.pedidos?.clientes?.nombre ?? '-',
        cliente_telefono: p.pedidos?.clientes?.telefono ?? null,
        cliente_nit: p.pedidos?.clientes?.nit ?? null,
        fecha_pedido: p.pedidos?.created_at ?? null,
        fecha_pedido_texto: formatDateTime(p.pedidos?.created_at ?? null),
        producto_nombre: productoNombre,
        total_pedido: Number(p.pedidos?.total ?? 0),
        monto: Number(p.monto ?? 0),
        metodo_pago: p.metodo_pago ?? '',
        observaciones: p.observaciones ?? null,
        es_movimiento_automatico: Number(p.monto ?? 0) < 0,
        pedido_devolucion:
          pedidosDevolucionPorId.get(Number(p.pedido_id)) ?? null,
      }
    }) ?? []

  const puedeCrear = ['usuario', 'admin', 'superadmin'].includes(
    perfil.rol ?? ''
  )
  const puedeGestionar = esAdminOSuperadmin(perfil.rol)
  const puedeDevolver = esAdminOSuperadmin(perfil.rol)

  return (
    <PrivateLayout
      title="Pagos"
      subtitle={
        enModoNegocio && negocio?.nombre
          ? `Gestión de pagos de ${negocio.nombre}`
          : 'Registra pagos y controla saldos pendientes'
      }
    >
      <PagosClientView
        mensaje={mensaje}
        puedeCrear={puedeCrear}
        puedeGestionar={puedeGestionar}
        puedeDevolver={puedeDevolver}
        pedidosDisponibles={pedidosDisponibles}
        pagosLista={pagosLista}
        guardarPagoAction={guardarPago}
        actualizarPagoAction={actualizarPago}
        eliminarPagoAction={eliminarPago}
        registrarDevolucionAction={registrarDevolucion}
        pagosTablaError={pagosTablaError?.message ?? null}
        pedidosError={pedidosError?.message ?? null}
      />
    </PrivateLayout>
  )
}