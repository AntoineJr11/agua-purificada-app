import { getDashboardData } from '@/lib/dashboard'
import PrivateLayout from './_components/private-layout'
import VentasChart from './VentasChart'
import { getNegocioOperativoContext } from '@/lib/tenant'
import DashboardChatWidget from './DashboardChatWidget'

type SearchParams = Promise<{ filtro?: string }>

function validarFiltro(valor?: string) {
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

export default async function DashboardPage({
  searchParams,
}: {
  searchParams?: SearchParams
}) {
  const contexto = await getNegocioOperativoContext()

  const params = await searchParams
  const filtro = validarFiltro(params?.filtro)

  if (!contexto.negocioId) {
    return (
      <PrivateLayout title="Dashboard" subtitle="Resumen general del negocio">
        <div className="rounded-2xl border border-blue-200 bg-blue-50 p-6 text-blue-900">
          <h2 className="text-lg font-bold">Selecciona un negocio</h2>
          <p className="mt-1 text-sm">
            Como superadmin, primero entra a un negocio desde el módulo
            Superadmin para ver su dashboard.
          </p>
          <a
            href="/superadmin"
            className="mt-4 inline-block rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white"
          >
            Ir a Superadmin
          </a>
        </div>
      </PrivateLayout>
    )
  }

  const data = await getDashboardData(filtro, contexto.negocioId)

  const resumenGerencial = (() => {
    if (data.totalPedidos === 0) {
      return 'No hay movimiento en el periodo seleccionado. Cambia el filtro o empieza a registrar ventas para ver tendencias.'
    }

    const partes = [
      `Llevas ${data.totalPedidos} pedido(s) en el periodo.`,
      `Has cobrado Q ${data.ventasCobradas.toFixed(2)}.`,
      data.pedidosPendientes > 0
        ? `Hay ${data.pedidosPendientes} pedido(s) pendientes por Q ${data.saldoPendienteTotal.toFixed(
            2
          )}.`
        : 'Todos los pedidos del periodo están al día.',
    ]

    if (data.topClientes.length > 0) {
      partes.push(`Tu cliente más fuerte es ${data.topClientes[0].nombre}.`)
    }

    if (data.topProductos.length > 0) {
      partes.push(
        `Tu producto más vendido es ${data.topProductos[0].nombre}.`
      )
    }

    return partes.join(' ')
  })()

  return (
    <PrivateLayout
      title="Dashboard"
      subtitle={
        contexto.enModoNegocio && contexto.negocio?.nombre
          ? `Resumen inteligente de ${contexto.negocio.nombre}`
          : 'Resumen general del negocio'
      }
    >
      <div className="space-y-8">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex flex-col gap-4 xl:flex-row xl:items-start xl:justify-between">
            <div className="max-w-3xl">
              <p className="text-sm font-semibold uppercase tracking-wide text-blue-600">
                Resumen gerencial
              </p>
              <h2 className="mt-2 text-2xl font-bold text-slate-900">
                Así va tu negocio
              </h2>
              <p className="mt-3 text-sm leading-6 text-slate-600">
                {resumenGerencial}
              </p>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 xl:min-w-[420px]">
              <MiniResumen
                title="Ticket promedio"
                value={`Q ${data.ticketPromedio.toFixed(2)}`}
              />
              <MiniResumen
                title="Saldo pendiente"
                value={`Q ${data.saldoPendienteTotal.toFixed(2)}`}
                warning={data.saldoPendienteTotal > 0}
              />
              <MiniResumen
                title="Pagos eliminados hoy"
                value={data.pagosEliminadosHoy}
                danger={data.pagosEliminadosHoy > 0}
              />
            </div>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {[
            { key: 'todo', label: 'Todo' },
            { key: 'hoy', label: 'Hoy' },
            { key: 'semana', label: 'Esta semana' },
            { key: 'mes', label: 'Este mes' },
          ].map((item) => {
            const active = filtro === item.key

            return (
              <a
                key={item.key}
                href={`/dashboard?filtro=${item.key}`}
                className={`rounded-xl px-4 py-2 text-sm font-medium transition ${
                  active
                    ? 'bg-[#2d8cf0] text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {item.label}
              </a>
            )
          })}
        </div>

        {data.alertas.length > 0 && (
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            {data.alertas.map((alerta, index) => (
              <AlertaCard
                key={`${alerta.titulo}-${index}`}
                tipo={alerta.tipo}
                titulo={alerta.titulo}
                descripcion={alerta.descripcion}
              />
            ))}
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
          <DashboardCard title="Clientes" value={data.totalClientes} />
          <DashboardCard title="Productos" value={data.totalProductos} />
          <DashboardCard title="Pedidos" value={data.totalPedidos} />
          <DashboardCard
            title="Ventas cobradas"
            value={`Q ${data.ventasCobradas.toFixed(2)}`}
            highlight
          />
          <DashboardCard title="Pedidos pagados" value={data.pedidosPagados} />
          <DashboardCard
            title="Pedidos pendientes"
            value={data.pedidosPendientes}
            highlight={data.pedidosPendientes > 0}
          />
          <DashboardCard
            title="Productos bajo stock"
            value={data.productosBajoStock}
            highlight={data.productosBajoStock > 0}
          />
          <DashboardCard
            title="Pagos eliminados hoy"
            value={data.pagosEliminadosHoy}
            highlight={data.pagosEliminadosHoy > 0}
          />
        </div>

        <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
          <div className="rounded-2xl border border-slate-200 bg-white">
            <div className="border-b border-slate-200 px-6 py-4">
              <h3 className="text-xl font-semibold text-slate-800">
                Resumen del periodo
              </h3>
            </div>

            <div className="space-y-4 p-6">
              <FilaResumen
                label="Clientes registrados"
                value={data.totalClientes}
              />
              <FilaResumen
                label="Productos registrados"
                value={data.totalProductos}
              />
              <FilaResumen
                label="Pedidos del periodo"
                value={data.totalPedidos}
              />
              <FilaResumen
                label="Ventas cobradas"
                value={`Q ${data.ventasCobradas.toFixed(2)}`}
              />
              <FilaResumen
                label="Ticket promedio"
                value={`Q ${data.ticketPromedio.toFixed(2)}`}
              />
              <FilaResumen
                label="Saldo pendiente"
                value={`Q ${data.saldoPendienteTotal.toFixed(2)}`}
                warning={data.saldoPendienteTotal > 0}
              />
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white">
            <div className="border-b border-slate-200 px-6 py-4">
              <h3 className="text-xl font-semibold text-slate-800">
                Estado del negocio
              </h3>
            </div>

            <div className="space-y-4 p-6">
              <EstadoCard
                label="Pedidos pagados"
                value={data.pedidosPagados}
                tone="success"
              />
              <EstadoCard
                label="Pedidos pendientes"
                value={data.pedidosPendientes}
                tone="warning"
              />
              <EstadoCard
                label="Productos bajo stock"
                value={data.productosBajoStock}
                tone="danger"
              />
              <EstadoCard
                label="Pagos eliminados hoy"
                value={data.pagosEliminadosHoy}
                tone="danger"
              />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
          <div className="rounded-2xl border border-slate-200 bg-white">
            <div className="border-b border-slate-200 px-6 py-4">
              <h3 className="text-xl font-semibold text-slate-800">
                Clientes más fuertes
              </h3>
              <p className="mt-1 text-sm text-slate-500">
                Los clientes con más compras en el periodo seleccionado.
              </p>
            </div>

            <div className="p-6">
              {data.topClientes.length > 0 ? (
                <div className="space-y-3">
                  {data.topClientes.map((cliente, index) => (
                    <div
                      key={cliente.id}
                      className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-4 py-4"
                    >
                      <div>
                        <p className="font-semibold text-slate-800">
                          #{index + 1} · {cliente.nombre}
                        </p>
                        <p className="mt-1 text-sm text-slate-500">
                          Pedidos: {cliente.totalPedidos}
                        </p>
                      </div>

                      <div className="text-right">
                        <p className="text-sm text-slate-500">Comprado</p>
                        <p className="text-lg font-bold text-slate-800">
                          Q {cliente.totalComprado.toFixed(2)}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-slate-500">Aún no hay clientes destacados.</p>
              )}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white">
            <div className="border-b border-slate-200 px-6 py-4">
              <h3 className="text-xl font-semibold text-slate-800">
                Productos más vendidos
              </h3>
              <p className="mt-1 text-sm text-slate-500">
                Lo que más se está moviendo en el negocio.
              </p>
            </div>

            <div className="p-6">
              {data.topProductos.length > 0 ? (
                <div className="space-y-3">
                  {data.topProductos.map((producto, index) => (
                    <div
                      key={producto.id}
                      className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-4 py-4"
                    >
                      <div>
                        <p className="font-semibold text-slate-800">
                          #{index + 1} · {producto.nombre}
                        </p>
                        <p className="mt-1 text-sm text-slate-500">
                          Vendidas: {producto.cantidadVendida} · Stock actual:{' '}
                          {producto.stockActual}
                        </p>
                      </div>

                      <div className="text-right">
                        <p className="text-sm text-slate-500">Ingreso</p>
                        <p className="text-lg font-bold text-slate-800">
                          Q {producto.montoVendido.toFixed(2)}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-slate-500">
                  Aún no hay productos vendidos en este periodo.
                </p>
              )}
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white">
          <div className="border-b border-slate-200 px-6 py-4">
            <h3 className="text-xl font-semibold text-slate-800">
              Ventas por día
            </h3>
          </div>

          <div className="p-6">
            {data.ventasPorDia.length > 0 ? (
              <VentasChart data={data.ventasPorDia} />
            ) : (
              <p className="text-slate-500">No hay datos para graficar.</p>
            )}
          </div>
        </div>
      </div>

      <DashboardChatWidget filtro={filtro} />
    </PrivateLayout>
  )
}

function DashboardCard({
  title,
  value,
  highlight = false,
}: {
  title: string
  value: string | number
  highlight?: boolean
}) {
  return (
    <div
      className={`rounded-2xl border p-6 ${
        highlight
          ? 'border-blue-200 bg-blue-50'
          : 'border-slate-200 bg-white'
      }`}
    >
      <p className="text-sm text-slate-500">{title}</p>
      <p className="mt-3 text-3xl font-bold text-slate-800">{value}</p>
    </div>
  )
}

function MiniResumen({
  title,
  value,
  warning = false,
  danger = false,
}: {
  title: string
  value: string | number
  warning?: boolean
  danger?: boolean
}) {
  const clase = danger
    ? 'border-red-200 bg-red-50'
    : warning
      ? 'border-amber-200 bg-amber-50'
      : 'border-slate-200 bg-slate-50'

  return (
    <div className={`rounded-xl border px-4 py-4 ${clase}`}>
      <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
        {title}
      </p>
      <p className="mt-2 text-xl font-bold text-slate-800">{value}</p>
    </div>
  )
}

function FilaResumen({
  label,
  value,
  warning = false,
}: {
  label: string
  value: string | number
  warning?: boolean
}) {
  return (
    <div
      className={`flex items-center justify-between rounded-xl px-4 py-4 ${
        warning ? 'bg-amber-50' : 'bg-slate-50'
      }`}
    >
      <span className={warning ? 'text-amber-700' : 'text-slate-600'}>
        {label}
      </span>
      <span className="text-lg font-bold text-slate-800">{value}</span>
    </div>
  )
}

function EstadoCard({
  label,
  value,
  tone,
}: {
  label: string
  value: string | number
  tone: 'success' | 'warning' | 'danger'
}) {
  const clases =
    tone === 'success'
      ? 'bg-green-50 text-green-800'
      : tone === 'warning'
        ? 'bg-yellow-50 text-yellow-800'
        : 'bg-red-50 text-red-800'

  const texto =
    tone === 'success'
      ? 'text-green-700'
      : tone === 'warning'
        ? 'text-yellow-700'
        : 'text-red-700'

  return (
    <div className={`flex items-center justify-between rounded-xl px-4 py-4 ${clases}`}>
      <span className={texto}>{label}</span>
      <span className="text-lg font-bold">{value}</span>
    </div>
  )
}

function AlertaCard({
  tipo,
  titulo,
  descripcion,
}: {
  tipo: 'info' | 'warning' | 'danger' | 'success'
  titulo: string
  descripcion: string
}) {
  const clases =
    tipo === 'success'
      ? 'border-green-200 bg-green-50'
      : tipo === 'warning'
        ? 'border-yellow-200 bg-yellow-50'
        : tipo === 'danger'
          ? 'border-red-200 bg-red-50'
          : 'border-blue-200 bg-blue-50'

  const tituloClase =
    tipo === 'success'
      ? 'text-green-800'
      : tipo === 'warning'
        ? 'text-yellow-800'
        : tipo === 'danger'
          ? 'text-red-800'
          : 'text-blue-800'

  const descripcionClase =
    tipo === 'success'
      ? 'text-green-700'
      : tipo === 'warning'
        ? 'text-yellow-700'
        : tipo === 'danger'
          ? 'text-red-700'
          : 'text-blue-700'

  return (
    <div className={`rounded-2xl border p-5 ${clases}`}>
      <h3 className={`text-base font-bold ${tituloClase}`}>{titulo}</h3>
      <p className={`mt-2 text-sm leading-6 ${descripcionClase}`}>
        {descripcion}
      </p>
    </div>
  )
}