import { NextResponse } from 'next/server'
import { getNegocioOperativoContext } from '@/lib/tenant'
import { getDashboardData } from '@/lib/dashboard'
import { createClient } from '@/lib/supabase-server'

type Filtro = 'todo' | 'hoy' | 'semana' | 'mes'

function validarFiltro(valor: unknown): Filtro {
  if (
    valor === 'hoy' ||
    valor === 'semana' ||
    valor === 'mes' ||
    valor === 'todo'
  ) {
    return valor
  }

  return 'todo'
}

function normalizarTexto(valor: string) {
  return valor
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
}

function incluyeUno(texto: string, opciones: string[]) {
  return opciones.some((op) => texto.includes(op))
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

export async function POST(req: Request) {
  try {
    const body = await req.json()
    const question = String(body?.question || '').trim()
    const filtro = validarFiltro(body?.filtro)

    if (!question) {
      return NextResponse.json(
        { error: 'La pregunta está vacía.' },
        { status: 400 }
      )
    }

    const contexto = await getNegocioOperativoContext()

    if (!contexto.negocioId) {
      return NextResponse.json(
        {
          error:
            'No hay un negocio seleccionado. Entra primero a un negocio para usar el asistente.',
        },
        { status: 400 }
      )
    }

    const supabase = await createClient()
    const data = await getDashboardData(filtro, contexto.negocioId)
    const pregunta = normalizarTexto(question)
    const fechaInicio = getFechaInicio(filtro)

    let answer = ''

    if (
      incluyeUno(pregunta, [
        'cuanto vendi hoy',
        'ventas de hoy',
        'que vendi hoy',
        'cuanto cobre hoy',
      ])
    ) {
      answer = `Hoy llevas Q ${data.ventasCobradas.toFixed(
        2
      )} cobrados en el filtro actual. También tienes ${
        data.pedidosPendientes
      } pedido(s) pendientes y un saldo pendiente de Q ${data.saldoPendienteTotal.toFixed(
        2
      )}.`
    } else if (
      incluyeUno(pregunta, [
        'cuanto vendi',
        'ventas',
        'cuanto he cobrado',
        'cuanto se ha cobrado',
        'cuanto llevo vendido',
      ])
    ) {
      answer = `En el periodo seleccionado llevas Q ${data.ventasCobradas.toFixed(
        2
      )} cobrados. Tienes ${data.totalPedidos} pedido(s), ${
        data.pedidosPagados
      } pagado(s) y ${data.pedidosPendientes} pendiente(s).`
    } else if (
      incluyeUno(pregunta, [
        'pedidos pendientes',
        'cuantos pedidos pendientes',
        'pendientes tengo',
        'cuantos pedidos debo cobrar',
      ])
    ) {
      answer =
        data.pedidosPendientes > 0
          ? `Tienes ${data.pedidosPendientes} pedido(s) pendientes por un total de Q ${data.saldoPendienteTotal.toFixed(
              2
            )}.`
          : 'No tienes pedidos pendientes en el periodo seleccionado.'
    } else if (
      incluyeUno(pregunta, [
        'saldo pendiente',
        'cuanto me deben',
        'cuanto debo cobrar',
        'deuda',
        'total pendiente',
      ])
    ) {
      answer =
        data.saldoPendienteTotal > 0
          ? `El saldo pendiente total es de Q ${data.saldoPendienteTotal.toFixed(
              2
            )}.`
          : 'No tienes saldo pendiente en el periodo seleccionado.'
    } else if (
      incluyeUno(pregunta, [
        'quien me debe',
        'quienes me deben',
        'que clientes me deben',
        'quien debe',
      ])
    ) {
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
        .eq('negocio_id', contexto.negocioId)

      if (fechaInicio) {
        pedidosQuery = pedidosQuery.gte('created_at', fechaInicio)
      }

      const { data: pedidos } = await pedidosQuery

      const pedidoIds = (pedidos ?? []).map((p: any) => Number(p.id))

      const { data: pagos } =
        pedidoIds.length > 0
          ? await supabase
              .from('pagos')
              .select('pedido_id, monto')
              .eq('negocio_id', contexto.negocioId)
              .eq('eliminado', false)
              .in('pedido_id', pedidoIds)
          : { data: [] as any[] }

      const pagosPorPedido = new Map<number, number>()

      for (const pago of pagos ?? []) {
        const pedidoId = Number((pago as any).pedido_id)
        const actual = pagosPorPedido.get(pedidoId) ?? 0
        pagosPorPedido.set(pedidoId, actual + Number((pago as any).monto ?? 0))
      }

      const deudaPorCliente = new Map<
        number,
        { nombre: string; saldo: number; pedidos: number }
      >()

      for (const pedido of pedidos ?? []) {
        const pedidoId = Number((pedido as any).id)
        const clienteId = Number((pedido as any).cliente_id ?? 0)
        const nombre = (pedido as any).clientes?.nombre ?? 'Sin cliente'
        const total = Number((pedido as any).total ?? 0)
        const pagado = pagosPorPedido.get(pedidoId) ?? 0
        const saldo = Math.max(total - pagado, 0)

        if (clienteId && saldo > 0) {
          const actual = deudaPorCliente.get(clienteId) ?? {
            nombre,
            saldo: 0,
            pedidos: 0,
          }

          actual.saldo += saldo
          actual.pedidos += 1

          deudaPorCliente.set(clienteId, actual)
        }
      }

      const deudores = Array.from(deudaPorCliente.values()).sort(
        (a, b) => b.saldo - a.saldo
      )

      if (deudores.length === 0) {
        answer =
          'No tienes clientes con saldo pendiente en el periodo seleccionado.'
      } else {
        const top = deudores.slice(0, 3)
        const texto = top
          .map(
            (d, i) =>
              `${i + 1}. ${d.nombre} — debe Q ${d.saldo.toFixed(2)} en ${
                d.pedidos
              } pedido(s)`
          )
          .join('\n')

        answer = `Estos son los clientes que te deben en el periodo seleccionado:\n${texto}`
      }
    } else if (
      incluyeUno(pregunta, [
        'producto mas vendido',
        'producto top',
        'que producto va mejor',
        'que se vende mas',
        'top producto',
        'producto estrella',
      ])
    ) {
      if (data.topProductos.length === 0) {
        answer = 'Aún no hay productos vendidos en el periodo seleccionado.'
      } else {
        const p = data.topProductos[0]
        answer = `Tu producto más vendido es "${
          p.nombre
        }". Lleva ${p.cantidadVendida} unidad(es) vendidas, Q ${p.montoVendido.toFixed(
          2
        )} generados y stock actual de ${p.stockActual}.`
      }
    } else if (
      incluyeUno(pregunta, [
        'que producto esta bajo en stock',
        'que producto tiene bajo stock',
        'stock bajo',
        'productos con poco stock',
        'poco stock',
        'inventario bajo',
        'que me hace falta',
      ])
    ) {
      const { data: bajos } = await supabase
        .from('productos')
        .select('id, nombre, stock')
        .eq('negocio_id', contexto.negocioId)
        .eq('eliminado', false)
        .lte('stock', 5)
        .order('stock', { ascending: true })
        .limit(5)

      if (!bajos || bajos.length === 0) {
        answer = 'No tienes productos con stock bajo en este momento.'
      } else {
        const texto = bajos
          .map(
            (p: any, i: number) =>
              `${i + 1}. ${p.nombre} — stock actual: ${Number(p.stock ?? 0)}`
          )
          .join('\n')

        answer = `Estos son los productos con stock bajo:\n${texto}`
      }
    } else if (
      incluyeUno(pregunta, [
        'cliente mas fuerte',
        'cliente top',
        'mejor cliente',
        'quien compra mas',
        'top cliente',
        'cliente que mas compra',
      ])
    ) {
      if (data.topClientes.length === 0) {
        answer = 'Aún no hay clientes destacados en el periodo seleccionado.'
      } else {
        const c = data.topClientes[0]
        answer = `Tu cliente más fuerte es "${
          c.nombre
        }" con ${c.totalPedidos} pedido(s) y un total comprado de Q ${c.totalComprado.toFixed(
          2
        )}.`
      }
    } else if (
      incluyeUno(pregunta, [
        'clientes top',
        'mejores clientes',
        'clientes mas fuertes',
      ])
    ) {
      if (data.topClientes.length === 0) {
        answer = 'Aún no hay clientes destacados en el periodo seleccionado.'
      } else {
        const listado = data.topClientes
          .slice(0, 3)
          .map(
            (c, i) =>
              `${i + 1}. ${c.nombre} — ${c.totalPedidos} pedido(s), Q ${c.totalComprado.toFixed(
                2
              )}`
          )
          .join('\n')

        answer = `Tus clientes más fuertes son:\n${listado}`
      }
    } else if (
      incluyeUno(pregunta, [
        'productos top',
        'productos mas vendidos',
        'top productos',
      ])
    ) {
      if (data.topProductos.length === 0) {
        answer = 'Aún no hay productos vendidos en el periodo seleccionado.'
      } else {
        const listado = data.topProductos
          .slice(0, 3)
          .map(
            (p, i) =>
              `${i + 1}. ${p.nombre} — ${p.cantidadVendida} vendidos, Q ${p.montoVendido.toFixed(
                2
              )}`
          )
          .join('\n')

        answer = `Tus productos más vendidos son:\n${listado}`
      }
    } else if (
      incluyeUno(pregunta, [
        'pagos eliminados',
        'pagos borrados',
        'se han eliminado pagos',
      ])
    ) {
      answer =
        data.pagosEliminadosHoy > 0
          ? `Hoy se han eliminado ${data.pagosEliminadosHoy} pago(s). Conviene revisar la bitácora.`
          : 'Hoy no se han eliminado pagos.'
    } else if (
      incluyeUno(pregunta, [
        'ticket promedio',
        'ticket medio',
        'promedio por pedido',
      ])
    ) {
      answer = `El ticket promedio del periodo es de Q ${data.ticketPromedio.toFixed(
        2
      )}.`
    } else if (
      incluyeUno(pregunta, [
        'cuantos clientes tengo',
        'total de clientes',
        'clientes registrados',
      ])
    ) {
      answer = `Actualmente tienes ${data.totalClientes} cliente(s) registrados en el negocio.`
    } else if (
      incluyeUno(pregunta, [
        'cuantos productos tengo',
        'total de productos',
        'productos registrados',
      ])
    ) {
      answer = `Actualmente tienes ${data.totalProductos} producto(s) registrados en el negocio.`
    } else if (
      incluyeUno(pregunta, [
        'cuantos pedidos pagados tengo',
        'pedidos pagados',
        'pagados tengo',
      ])
    ) {
      answer = `Tienes ${data.pedidosPagados} pedido(s) totalmente pagados en el periodo seleccionado.`
    } else if (
      incluyeUno(pregunta, [
        'resumen',
        'como va el negocio',
        'como vamos',
        'estado general',
        'dame un resumen',
      ])
    ) {
      const topCliente =
        data.topClientes.length > 0 ? data.topClientes[0].nombre : null
      const topProducto =
        data.topProductos.length > 0 ? data.topProductos[0].nombre : null

      answer =
        `Resumen del negocio en el filtro "${filtro}": ` +
        `tienes ${data.totalPedidos} pedido(s), Q ${data.ventasCobradas.toFixed(
          2
        )} cobrados, ${data.pedidosPendientes} pendiente(s) y Q ${data.saldoPendienteTotal.toFixed(
          2
        )} por cobrar. ` +
        `${topCliente ? `Tu cliente más fuerte es ${topCliente}. ` : ''}` +
        `${topProducto ? `Tu producto más vendido es ${topProducto}. ` : ''}` +
        `${
          data.productosBajoStock > 0
            ? `Además, hay ${data.productosBajoStock} producto(s) con stock bajo.`
            : 'No hay alerta de stock bajo por ahora.'
        }`
    } else {
      answer =
        'Puedo ayudarte con preguntas como: cuánto vendiste, quién te debe, saldo pendiente, producto más vendido, productos con stock bajo, cliente más fuerte, pagos eliminados o un resumen del negocio.'
    }

    return NextResponse.json({ answer })
  } catch (error) {
    console.error('Error en dashboard-chat:', error)

    return NextResponse.json(
      { error: 'Ocurrió un error al consultar el asistente.' },
      { status: 500 }
    )
  }
}