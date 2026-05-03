'use client'

import React from 'react'
import EditPedidoButton from './edit-comprobante-button'

type PedidoItem = {
  id: number
  total: number | string | null
  created_at?: string | null
  estado: string
  nombreProducto: string
  cantidadTotal: number
  clientes?: {
    nombre?: string | null
  } | null
}

function normalizarTexto(valor: string) {
  return valor
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
}

function formatearFecha(valor?: string | null) {
  if (!valor) return '-'

  const fecha = new Date(valor)

  if (Number.isNaN(fecha.getTime())) {
    return '-'
  }

  return new Intl.DateTimeFormat('es-GT', {
    dateStyle: 'short',
  }).format(fecha)
}

function claseEstado(estado: string) {
  switch (estado) {
    case 'Pagado':
      return 'bg-emerald-100 text-emerald-700'
    case 'Abonado':
      return 'bg-amber-100 text-amber-700'
    case 'Devuelto':
      return 'bg-slate-200 text-slate-700'
    case 'Incompleto':
      return 'bg-red-100 text-red-700'
    case 'Pendiente':
    default:
      return 'bg-blue-100 text-blue-700'
  }
}

function construirPaginas(totalPaginas: number, paginaActual: number) {
  if (totalPaginas <= 7) {
    return Array.from({ length: totalPaginas }, (_, i) => i + 1)
  }

  if (paginaActual <= 4) {
    return [1, 2, 3, 4, 5, '...', totalPaginas]
  }

  if (paginaActual >= totalPaginas - 3) {
    return [
      1,
      '...',
      totalPaginas - 4,
      totalPaginas - 3,
      totalPaginas - 2,
      totalPaginas - 1,
      totalPaginas,
    ]
  }

  return [
    1,
    '...',
    paginaActual - 1,
    paginaActual,
    paginaActual + 1,
    '...',
    totalPaginas,
  ]
}

export default function PedidosClientView({
  pedidos,
  puedeEliminar,
  puedeEditar,
  eliminarPedidoAction,
}: {
  pedidos: PedidoItem[]
  puedeEliminar: boolean
  puedeEditar: boolean
  eliminarPedidoAction: (formData: FormData) => void
}) {
  const [busqueda, setBusqueda] = React.useState('')
  const [estadoFiltro, setEstadoFiltro] = React.useState('')
  const [fechaFiltro, setFechaFiltro] = React.useState('')
  const [paginaActual, setPaginaActual] = React.useState(1)

  const pedidosPorPagina = 10

  const pedidosFiltrados = React.useMemo(() => {
    return pedidos.filter((pedido) => {
      const pasaBusqueda = busqueda
        ? normalizarTexto(
            [
              pedido.id,
              pedido.clientes?.nombre ?? '',
              pedido.nombreProducto ?? '',
              pedido.total ?? '',
              pedido.cantidadTotal ?? '',
              pedido.estado ?? '',
            ]
              .join(' ')
              .trim()
          ).includes(normalizarTexto(busqueda))
        : true

      const pasaEstado = estadoFiltro ? pedido.estado === estadoFiltro : true

      const pasaFecha = fechaFiltro
        ? String(pedido.created_at ?? '').slice(0, 10) === fechaFiltro
        : true

      return pasaBusqueda && pasaEstado && pasaFecha
    })
  }, [pedidos, busqueda, estadoFiltro, fechaFiltro])

  const totalPaginas = Math.max(
    1,
    Math.ceil(pedidosFiltrados.length / pedidosPorPagina)
  )

  const paginaSegura = Math.min(Math.max(paginaActual, 1), totalPaginas)

  const pedidosPaginados = React.useMemo(() => {
    const inicio = (paginaSegura - 1) * pedidosPorPagina
    const fin = inicio + pedidosPorPagina
    return pedidosFiltrados.slice(inicio, fin)
  }, [pedidosFiltrados, paginaSegura])

  const paginasVisibles = React.useMemo(
    () => construirPaginas(totalPaginas, paginaSegura),
    [totalPaginas, paginaSegura]
  )

  function cambiarBusqueda(valor: string) {
    setBusqueda(valor)
    setPaginaActual(1)
  }

  function cambiarEstado(valor: string) {
    setEstadoFiltro(valor)
    setPaginaActual(1)
  }

  function cambiarFecha(valor: string) {
    setFechaFiltro(valor)
    setPaginaActual(1)
  }

  function limpiarFiltros() {
    setBusqueda('')
    setEstadoFiltro('')
    setFechaFiltro('')
    setPaginaActual(1)
  }

  function confirmarEliminar(id: number) {
    const confirmado = window.confirm(
      '¿Seguro que deseas eliminar este pedido?\n\nEsta acción devolverá stock solo si el backend lo permite y aplicará las validaciones del sistema.'
    )

    if (!confirmado) return

    const formData = new FormData()
    formData.append('id', String(id))
    eliminarPedidoAction(formData)
  }

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="flex flex-col gap-2 md:flex-row md:items-end md:justify-between">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Buscar pedidos</h2>
          <p className="mt-1 text-sm text-slate-500">
            Filtra por cliente, producto, ID, estado o fecha.
          </p>
        </div>

        <p className="text-sm text-slate-500">
          Mostrando {pedidosFiltrados.length} de {pedidos.length} pedidos
        </p>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-4">
        <div>
          <label className="mb-1 block text-sm font-medium text-slate-700">
            Buscar
          </label>
          <input
            type="text"
            value={busqueda}
            onChange={(e) => cambiarBusqueda(e.target.value)}
            placeholder="Cliente, producto o ID"
            className="w-full rounded-xl border border-slate-300 px-4 py-3 text-sm text-slate-800 outline-none transition focus:border-blue-500"
          />
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium text-slate-700">
            Estado
          </label>
          <select
            value={estadoFiltro}
            onChange={(e) => cambiarEstado(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-4 py-3 text-sm text-slate-800 outline-none transition focus:border-blue-500"
          >
            <option value="">Todos</option>
            <option value="Pendiente">Pendiente</option>
            <option value="Abonado">Abonado</option>
            <option value="Pagado">Pagado</option>
            <option value="Devuelto">Devuelto</option>
            <option value="Incompleto">Incompleto</option>
          </select>
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium text-slate-700">
            Fecha
          </label>
          <input
            type="date"
            value={fechaFiltro}
            onChange={(e) => cambiarFecha(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-4 py-3 text-sm text-slate-800 outline-none transition focus:border-blue-500"
          />
        </div>

        <div className="flex items-end">
          <button
            type="button"
            onClick={limpiarFiltros}
            className="w-full rounded-xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white transition hover:bg-slate-700"
          >
            Búsqueda automática
          </button>
        </div>
      </div>

      <div className="mt-6">
        <h3 className="text-xl font-bold text-slate-900">Listado de pedidos</h3>
        <p className="mt-1 text-sm text-slate-500">
          Consulta los pedidos del negocio y su estado de pago.
        </p>
      </div>

      <div className="mt-6 overflow-x-auto">
        <table className="min-w-[980px] w-full text-sm">
          <thead>
            <tr className="rounded-2xl bg-slate-100 text-left text-slate-700">
              <th className="rounded-l-2xl px-4 py-3 font-semibold">ID</th>
              <th className="px-4 py-3 font-semibold">Cliente</th>
              <th className="px-4 py-3 font-semibold">Productos</th>
              <th className="px-4 py-3 font-semibold">Cantidad</th>
              <th className="px-4 py-3 font-semibold">Total</th>
              <th className="px-4 py-3 font-semibold">Estado</th>
              <th className="rounded-r-2xl px-4 py-3 font-semibold">
                Acciones
              </th>
            </tr>
          </thead>

          <tbody>
            {pedidosPaginados.length > 0 ? (
              pedidosPaginados.map((pedido) => (
                <tr
                  key={pedido.id}
                  className="border-b border-slate-200 align-top last:border-b-0"
                >
                  <td className="px-4 py-4 text-slate-700">{pedido.id}</td>

                  <td className="px-4 py-4 text-slate-800">
                    <div className="font-medium">
                      {pedido.clientes?.nombre ?? 'Sin cliente'}
                    </div>
                    <div className="text-xs text-slate-500">
                      Fecha: {formatearFecha(pedido.created_at)}
                    </div>
                  </td>

                  <td className="px-4 py-4 text-slate-700">
                    {pedido.nombreProducto || '-'}
                  </td>

                  <td className="px-4 py-4 text-slate-700">
                    {Number(pedido.cantidadTotal ?? 0)}
                  </td>

                  <td className="px-4 py-4 font-medium text-slate-800">
                    Q {Number(pedido.total ?? 0).toFixed(2)}
                  </td>

                  <td className="px-4 py-4">
                    <span
                      className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${claseEstado(
                        pedido.estado
                      )}`}
                    >
                      {pedido.estado}
                    </span>
                  </td>

                  <td className="px-4 py-4">
                    <div className="flex flex-wrap items-center gap-2">
                      {puedeEditar && <EditPedidoButton pedidoId={pedido.id} />}

                      {puedeEliminar ? (
                        <button
                          type="button"
                          onClick={() => confirmarEliminar(pedido.id)}
                          className="rounded-lg bg-red-500 px-3 py-2 text-xs font-semibold text-white transition hover:bg-red-600"
                        >
                          Eliminar
                        </button>
                      ) : !puedeEditar ? (
                        <span className="text-xs text-slate-400">
                          Sin acciones disponibles
                        </span>
                      ) : null}
                    </div>
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td
                  colSpan={7}
                  className="px-4 py-8 text-center text-slate-500"
                >
                  No se encontraron pedidos con esos filtros.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {pedidosFiltrados.length > 0 && totalPaginas > 1 && (
        <div className="mt-6 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <p className="text-sm text-slate-500">
            Página {paginaSegura} de {totalPaginas}
          </p>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setPaginaActual(1)}
              disabled={paginaSegura === 1}
              className="rounded-lg bg-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-300 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Primero
            </button>

            <button
              type="button"
              onClick={() => setPaginaActual(paginaSegura - 1)}
              disabled={paginaSegura === 1}
              className="rounded-lg bg-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-300 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Anterior
            </button>

            {paginasVisibles.map((item, index) =>
              item === '...' ? (
                <span
                  key={`ellipsis-${index}`}
                  className="px-2 py-2 text-sm font-semibold text-slate-500"
                >
                  ...
                </span>
              ) : (
                <button
                  key={`pagina-${item}`}
                  type="button"
                  onClick={() => setPaginaActual(Number(item))}
                  className={`rounded-lg px-3 py-2 text-sm font-semibold transition ${
                    paginaSegura === item
                      ? 'bg-blue-600 text-white'
                      : 'bg-slate-200 text-slate-700 hover:bg-slate-300'
                  }`}
                >
                  {item}
                </button>
              )
            )}

            <button
              type="button"
              onClick={() => setPaginaActual(paginaSegura + 1)}
              disabled={paginaSegura === totalPaginas}
              className="rounded-lg bg-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-300 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Siguiente
            </button>

            <button
              type="button"
              onClick={() => setPaginaActual(totalPaginas)}
              disabled={paginaSegura === totalPaginas}
              className="rounded-lg bg-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-300 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Último
            </button>
          </div>
        </div>
      )}
    </div>
  )
}