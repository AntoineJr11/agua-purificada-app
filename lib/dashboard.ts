import { createAdminClient } from '@/lib/supabase-admin'

export type VentaPorDia = {
  fecha: string
  total: number
}

export type TopCliente = {
  id: number
  nombre: string
  totalPedidos: number
  totalComprado: number
}

export type TopProducto = {
  id: number
  nombre: string
  cantidadVendida: number
  montoVendido: number
  stockActual: number
}

export type AlertaDashboard = {
  tipo: 'info' | 'warning' | 'danger' | 'success'
  titulo: string
  descripcion: string
}

export type DashboardData = {
  totalClientes: number
  totalProductos: number
  totalPedidos: number
  ventasCobradas: number
  pedidosPagados: number
  pedidosPendientes: number
  productosBajoStock: number
  ventasPorDia: VentaPorDia[]
  ticketPromedio: number
  saldoPendienteTotal: number
  pagosEliminadosHoy: number
  topClientes: TopCliente[]
  topProductos: TopProducto[]
  alertas: AlertaDashboard[]
}

type Filtro = 'todo' | 'hoy' | 'semana' | 'mes'

function validarFiltro(filtro: string): Filtro {
  if (
    filtro === 'hoy' ||
    filtro === 'semana' ||
    filtro === 'mes' ||
    filtro === 'todo'
  ) {
    return filtro
  }

  return 'todo'
}

function getFechaInicio(filtro: Filtro) {
  const ahora = new Date()

  if (filtro === 'hoy') {
    const d = new Date(ahora)
    d.setHours(0, 0, 0, 0)
    return d.toISOString()
  }

  if (filtro === 'semana') {
    const d = new Date(ahora)
    const day = d.getDay()
    const diff = day === 0 ? 6 : day - 1
    d.setDate(d.getDate() - diff)
    d.setHours(0, 0, 0, 0)
    return d.toISOString()
  }

  if (filtro === 'mes') {
    const d = new Date(ahora.getFullYear(), ahora.getMonth(), 1)
    d.setHours(0, 0, 0, 0)
    return d.toISOString()
  }

  return null
}

function getInicioHoy() {
  const ahora = new Date()
  ahora.setHours(0, 0, 0, 0)
  return ahora.toISOString()
}

function agruparVentasPorDia(
  pagos: {
    created_at?: string | null
    fecha_pago?: string | null
    monto?: number | string | null
  }[]
): VentaPorDia[] {
  const mapa = new Map<string, number>()

  for (const pago of pagos) {
    const fechaBase = pago.fecha_pago || pago.created_at
    if (!fechaBase) continue

    const fecha = new Date(fechaBase).toISOString().slice(0, 10)
    const actual = mapa.get(fecha) ?? 0
    mapa.set(fecha, actual + Number(pago.monto ?? 0))
  }

  return Array.from(mapa.entries())
    .map(([fecha, total]) => ({ fecha, total }))
    .sort((a, b) => a.fecha.localeCompare(b.fecha))
}

export async function getDashboardData(
  filtro: Filtro,
  negocioId: string
): Promise<DashboardData> {
  const supabase = createAdminClient()
  const filtroSeguro = validarFiltro(filtro)
  const fechaInicio = getFechaInicio(filtroSeguro)
  const inicioHoy = getInicioHoy()

  const { count: totalClientes, error: totalClientesError } = await supabase
    .from('clientes')
    .select('id', { count: 'exact', head: true })
    .eq('negocio_id', negocioId)

  if (totalClientesError) {
    console.error('Error consultando totalClientes:', totalClientesError.message)
  }

  const { count: totalProductos, error: totalProductosError } = await supabase
    .from('productos')
    .select('id', { count: 'exact', head: true })
    .eq('negocio_id', negocioId)
    .eq('eliminado', false)

  if (totalProductosError) {
    console.error('Error consultando totalProductos:', totalProductosError.message)
  }

  const { data: productosBajoStockData, error: productosBajoStockError } =
    await supabase
      .from('productos')
      .select('id, nombre, stock')
      .eq('negocio_id', negocioId)
      .eq('eliminado', false)
      .lte('stock', 5)
      .order('stock', { ascending: true })

  if (productosBajoStockError) {
    console.error(
      'Error consultando productosBajoStock:',
      productosBajoStockError.message
    )
  }

  let pedidosQuery = supabase
    .from('pedidos')
    .select(
      `
      id,
      total,
      cliente_id,
      created_at,
      clientes(nombre)
    `
    )
    .eq('negocio_id', negocioId)

  if (fechaInicio) {
    pedidosQuery = pedidosQuery.gte('created_at', fechaInicio)
  }

  const { data: pedidos, error: pedidosError } = await pedidosQuery

  if (pedidosError) {
    console.error('Error consultando pedidos:', pedidosError.message)
  }

  let pagosQuery = supabase
    .from('pagos')
    .select('id, pedido_id, monto, created_at, fecha_pago, eliminado, metodo_pago')
    .eq('negocio_id', negocioId)
    .eq('eliminado', false)

  if (fechaInicio) {
    pagosQuery = pagosQuery.gte('created_at', fechaInicio)
  }

  const { data: pagos, error: pagosError } = await pagosQuery

  if (pagosError) {
    console.error('Error consultando pagos:', pagosError.message)
  }

  const { count: pagosEliminadosHoy, error: pagosEliminadosHoyError } =
    await supabase
      .from('pagos')
      .select('id', { count: 'exact', head: true })
      .eq('negocio_id', negocioId)
      .eq('eliminado', true)
      .gte('eliminado_at', inicioHoy)

  if (pagosEliminadosHoyError) {
    console.error(
      'Error consultando pagosEliminadosHoy:',
      pagosEliminadosHoyError.message
    )
  }

  const pedidoIds = (pedidos ?? []).map((p: any) => Number(p.id))

  const { data: detalles, error: detallesError } =
    pedidoIds.length > 0
      ? await supabase
          .from('pedido_detalle')
          .select(
            `
            pedido_id,
            producto_id,
            cantidad,
            subtotal,
            productos(nombre, stock, eliminado)
          `
          )
          .eq('negocio_id', negocioId)
          .in('pedido_id', pedidoIds)
      : { data: [], error: null as any }

  if (detallesError) {
    console.error('Error consultando pedido_detalle:', detallesError.message)
  }

  const totalPedidos = pedidos?.length ?? 0

  const pagosValidos = (pagos ?? []).filter(
    (p: any) => p && Number.isFinite(Number(p.monto ?? 0))
  )

  const ventasCobradas =
    pagosValidos.reduce((acc: number, p: any) => acc + Number(p.monto ?? 0), 0)

  const pagosPorPedido = new Map<number, number>()

  for (const p of pagosValidos) {
    const pedidoId = Number((p as any).pedido_id)
    const actual = pagosPorPedido.get(pedidoId) ?? 0
    pagosPorPedido.set(pedidoId, actual + Number((p as any).monto ?? 0))
  }

  let pedidosPagados = 0
  let pedidosPendientes = 0
  let saldoPendienteTotal = 0

  const clientesMap = new Map<
    number,
    { id: number; nombre: string; totalPedidos: number; totalComprado: number }
  >()

  for (const pedido of pedidos ?? []) {
    const pedidoId = Number((pedido as any).id)
    const total = Number((pedido as any).total ?? 0)
    const pagado = pagosPorPedido.get(pedidoId) ?? 0
    const saldo = Math.max(total - pagado, 0)

    if (pagado >= total && total > 0) {
      pedidosPagados++
    } else {
      pedidosPendientes++
      saldoPendienteTotal += saldo
    }

    const clienteId = Number((pedido as any).cliente_id ?? 0)
    const clienteNombre = (pedido as any).clientes?.nombre ?? 'Sin cliente'

    if (clienteId) {
      const actual = clientesMap.get(clienteId) ?? {
        id: clienteId,
        nombre: clienteNombre,
        totalPedidos: 0,
        totalComprado: 0,
      }

      actual.totalPedidos += 1
      actual.totalComprado += total

      clientesMap.set(clienteId, actual)
    }
  }

  const topClientes = Array.from(clientesMap.values())
    .sort((a, b) => {
      if (b.totalComprado !== a.totalComprado) {
        return b.totalComprado - a.totalComprado
      }

      return b.totalPedidos - a.totalPedidos
    })
    .slice(0, 5)

  const productosMap = new Map<
    number,
    {
      id: number
      nombre: string
      cantidadVendida: number
      montoVendido: number
      stockActual: number
    }
  >()

  for (const detalle of detalles ?? []) {
    const productoId = Number((detalle as any).producto_id ?? 0)
    if (!productoId) continue

    if ((detalle as any).productos?.eliminado === true) {
      continue
    }

    const nombre = (detalle as any).productos?.nombre ?? 'Producto'
    const stockActual = Number((detalle as any).productos?.stock ?? 0)
    const cantidad = Number((detalle as any).cantidad ?? 0)
    const subtotal = Number((detalle as any).subtotal ?? 0)

    const actual = productosMap.get(productoId) ?? {
      id: productoId,
      nombre,
      cantidadVendida: 0,
      montoVendido: 0,
      stockActual,
    }

    actual.cantidadVendida += cantidad
    actual.montoVendido += subtotal
    actual.stockActual = stockActual

    productosMap.set(productoId, actual)
  }

  const topProductos = Array.from(productosMap.values())
    .sort((a, b) => {
      if (b.cantidadVendida !== a.cantidadVendida) {
        return b.cantidadVendida - a.cantidadVendida
      }

      return b.montoVendido - a.montoVendido
    })
    .slice(0, 5)

  const ventasPorDia = agruparVentasPorDia(pagosValidos as any[])

  const ticketPromedio = totalPedidos > 0 ? ventasCobradas / totalPedidos : 0

  const alertas: AlertaDashboard[] = []

  if (pedidosPendientes > 0) {
    alertas.push({
      tipo: 'warning',
      titulo: 'Pedidos pendientes de cobro',
      descripcion: `Tienes ${pedidosPendientes} pedido(s) con saldo pendiente por un total de Q ${saldoPendienteTotal.toFixed(
        2
      )}.`,
    })
  }

  if ((productosBajoStockData?.length ?? 0) > 0) {
    const primero = productosBajoStockData?.[0]

    alertas.push({
      tipo: 'danger',
      titulo: 'Productos con stock bajo',
      descripcion: `Hay ${
        productosBajoStockData?.length ?? 0
      } producto(s) con stock bajo. El más crítico es "${
        (primero as any)?.nombre ?? 'Producto'
      }" con ${Number((primero as any)?.stock ?? 0)} unidad(es).`,
    })
  }

  if ((pagosEliminadosHoy ?? 0) > 0) {
    alertas.push({
      tipo: 'danger',
      titulo: 'Pagos eliminados hoy',
      descripcion: `Hoy se eliminaron ${
        pagosEliminadosHoy ?? 0
      } pago(s). Revisa la bitácora para validar los movimientos.`,
    })
  }

  if (totalPedidos > 0 && ventasCobradas <= 0) {
    alertas.push({
      tipo: 'warning',
      titulo: 'Hay pedidos sin cobro neto en el periodo',
      descripcion:
        'Se registraron pedidos, pero el cobro neto del rango seleccionado es cero o negativo.',
    })
  }

  if (totalPedidos === 0) {
    alertas.push({
      tipo: 'info',
      titulo: 'Sin movimiento en el periodo',
      descripcion:
        'No hay pedidos registrados en el rango actual. Puedes cambiar el filtro para comparar actividad.',
    })
  }

  if (pedidosPagados > 0 && pedidosPendientes === 0 && totalPedidos > 0) {
    alertas.push({
      tipo: 'success',
      titulo: 'Cobros al día',
      descripcion:
        'Todos los pedidos del periodo seleccionado están completamente pagados.',
    })
  }

  return {
    totalClientes: totalClientes ?? 0,
    totalProductos: totalProductos ?? 0,
    totalPedidos,
    ventasCobradas,
    pedidosPagados,
    pedidosPendientes,
    productosBajoStock: productosBajoStockData?.length ?? 0,
    ventasPorDia,
    ticketPromedio,
    saldoPendienteTotal,
    pagosEliminadosHoy: pagosEliminadosHoy ?? 0,
    topClientes,
    topProductos,
    alertas,
  }
}