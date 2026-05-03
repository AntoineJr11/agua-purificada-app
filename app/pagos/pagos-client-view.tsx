'use client'

import { useMemo, useState } from 'react'
import SetPagoButton from './set-pago-button'
import ManagePagoModal from './manage-pago-modal'
import ManageDevolucionModal from './manage-devolucion-modal'
import type { PagoFila } from './page'
import type { PedidoDevolucion } from './page'
import OpenComprobanteButton from '../pedidos/open-comprobante-button'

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

function normalizarTexto(valor: string) {
  return valor
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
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

type Props = {
  mensaje?: string
  puedeCrear: boolean
  puedeGestionar: boolean
  puedeDevolver: boolean
  pedidosDisponibles: PedidoConCliente[]
  pagosLista: PagoFila[]
  guardarPagoAction: (formData: FormData) => Promise<void>
  actualizarPagoAction: (formData: FormData) => Promise<void>
  eliminarPagoAction: (formData: FormData) => Promise<void>
  registrarDevolucionAction: (formData: FormData) => Promise<void>
  pagosTablaError: string | null
  pedidosError: string | null
}

export default function PagosClientView({
  mensaje,
  puedeCrear,
  puedeGestionar,
  puedeDevolver,
  pedidosDisponibles,
  pagosLista,
  guardarPagoAction,
  actualizarPagoAction,
  eliminarPagoAction,
  registrarDevolucionAction,
  pagosTablaError,
  pedidosError,
}: Props) {
  const [busqueda, setBusqueda] = useState('')
  const [metodoFiltro, setMetodoFiltro] = useState('')
  const [fechaFiltro, setFechaFiltro] = useState('')
  const [paginaActual, setPaginaActual] = useState(1)

  const pagosPorPagina = 10

  const metodosDisponibles = useMemo(() => {
    return Array.from(
      new Set(
        pagosLista.map((p) => String(p.metodo_pago || '').trim()).filter(Boolean)
      )
    )
  }, [pagosLista])

  const pagosFiltrados = useMemo(() => {
    return pagosLista.filter((p) => {
      const pasaBusqueda = busqueda
        ? normalizarTexto(
            [
              p.id,
              p.pedido_id,
              p.cliente_nombre,
              p.cliente_telefono ?? '',
              p.cliente_nit ?? '',
              p.producto_nombre,
              p.metodo_pago ?? '',
              p.observaciones ?? '',
              p.monto,
              p.total_pedido,
            ]
              .join(' ')
              .trim()
          ).includes(normalizarTexto(busqueda))
        : true

      const pasaMetodo = metodoFiltro ? p.metodo_pago === metodoFiltro : true

      const pasaFecha = fechaFiltro
        ? String(p.fecha_pedido ?? '').slice(0, 10) === fechaFiltro
        : true

      return pasaBusqueda && pasaMetodo && pasaFecha
    })
  }, [pagosLista, busqueda, metodoFiltro, fechaFiltro])

  const totalPaginas = Math.max(
    1,
    Math.ceil(pagosFiltrados.length / pagosPorPagina)
  )

  const paginaSegura = Math.min(Math.max(paginaActual, 1), totalPaginas)

  const pagosPaginados = useMemo(() => {
    const inicio = (paginaSegura - 1) * pagosPorPagina
    const fin = inicio + pagosPorPagina
    return pagosFiltrados.slice(inicio, fin)
  }, [pagosFiltrados, paginaSegura])

  const paginasVisibles = useMemo(
    () => construirPaginas(totalPaginas, paginaSegura),
    [totalPaginas, paginaSegura]
  )

  const esError =
    mensaje?.startsWith('error') ||
    mensaje === 'pedido_invalido' ||
    mensaje === 'excede_pago' ||
    mensaje === 'excede_pago_edicion' ||
    mensaje === 'sin_saldo' ||
    mensaje === 'no_autorizado' ||
    mensaje === 'motivo_obligatorio' ||
    mensaje === 'devolucion_error_campos' ||
    mensaje === 'devolucion_producto_invalido' ||
    mensaje === 'devolucion_cantidad_invalida'

  const irASeccion = (id: string) => {
    const section = document.getElementById(id)
    if (!section) return
    section.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  function cambiarBusqueda(valor: string) {
    setBusqueda(valor)
    setPaginaActual(1)
  }

  function cambiarMetodo(valor: string) {
    setMetodoFiltro(valor)
    setPaginaActual(1)
  }

  function cambiarFecha(valor: string) {
    setFechaFiltro(valor)
    setPaginaActual(1)
  }

  function limpiarFiltros() {
    setBusqueda('')
    setMetodoFiltro('')
    setFechaFiltro('')
    setPaginaActual(1)
  }

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <p className="text-sm font-semibold text-slate-900">Accesos rápidos</p>

        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => irASeccion('seccion-pedidos-saldo')}
            className="rounded-xl bg-cyan-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-cyan-700"
          >
            Ir a pedidos con saldo pendiente
          </button>

          <button
            type="button"
            onClick={() => irASeccion('seccion-tabla-pagos')}
            className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-700"
          >
            Ir a lista de pagos
          </button>
        </div>
      </div>

      <div className="rounded-2xl border border-blue-200 bg-blue-50 p-4 text-sm text-blue-900">
        <p className="font-semibold">Cómo usar correctamente esta pantalla</p>
        <div className="mt-2 space-y-1">
          <p>
            <strong>Pedidos con saldo pendiente:</strong> desde aquí ubicas
            rápido los pedidos que aún deben dinero y les registras pago.
          </p>
          <p>
            <strong>Gestionar pago:</strong> abre una ventana para editar o
            eliminar un pago ya registrado.
          </p>
          <p>
            <strong>Devolución:</strong> devuelve stock y genera reembolso solo
            sobre el producto elegido del pedido.
          </p>
          <p>
            <strong>Comprobante del pedido:</strong> se consulta desde la lista
            de pagos, donde ya existe movimiento financiero registrado.
          </p>
        </div>
      </div>

      <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
        <p className="font-semibold">Roles recomendados</p>
        <div className="mt-2 space-y-1">
          <p>
            <strong>Usuario:</strong> puede registrar pagos.
          </p>
          <p>
            <strong>Admin / Superadmin:</strong> pueden editar, eliminar pagos y
            registrar devoluciones.
          </p>
        </div>
      </div>

      <div
        id="seccion-form-pago"
        className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
      >
        <h2 className="text-xl font-bold text-slate-900">Registrar pago</h2>
        <p className="mt-1 text-sm text-slate-500">
          Selecciona un pedido con saldo pendiente y registra el pago.
        </p>

        {(mensaje === 'creado' ||
          mensaje === 'error_campos' ||
          mensaje === 'pedido_invalido' ||
          mensaje === 'excede_pago' ||
          mensaje === 'sin_saldo') && (
          <div
            className={`mt-4 rounded-2xl border px-4 py-3 text-sm font-medium ${
              esError
                ? 'border-red-200 bg-red-50 text-red-700'
                : 'border-green-200 bg-green-50 text-green-700'
            }`}
          >
            {mensaje === 'creado' && 'Pago registrado correctamente'}
            {mensaje === 'error_campos' &&
              'Completa correctamente los campos requeridos'}
            {mensaje === 'pedido_invalido' && 'Pedido inválido'}
            {mensaje === 'excede_pago' &&
              'El pago excede el saldo pendiente del pedido'}
            {mensaje === 'sin_saldo' &&
              'Ese pedido ya no tiene saldo pendiente'}
          </div>
        )}

        {puedeCrear && (
          <form
            action={guardarPagoAction}
            className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-5"
          >
            <input type="hidden" name="origen_pago" defaultValue="" />

            <div className="md:col-span-2">
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Pedido
              </label>
              <select
                name="pedido_id"
                className="w-full rounded-xl border border-slate-300 px-4 py-3 text-sm text-slate-800 outline-none transition focus:border-blue-500"
                required
                defaultValue=""
              >
                <option value="" disabled>
                  Selecciona un pedido
                </option>
                {pedidosDisponibles.map((p) => (
                  <option key={p.id} value={p.id}>
                    #{p.id} - {p.cliente_nombre} - {p.producto_nombre} | Total:
                    Q {p.total.toFixed(2)} | Abonado: Q{' '}
                    {p.total_pagado.toFixed(2)} | Saldo: Q{' '}
                    {p.saldo_pendiente.toFixed(2)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Monto
              </label>
              <input
                type="number"
                name="monto"
                step="0.01"
                min="0.01"
                placeholder="Monto"
                className="w-full rounded-xl border border-slate-300 px-4 py-3 text-sm text-slate-800 outline-none transition focus:border-blue-500"
                required
              />
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Método de pago
              </label>
              <select
                name="metodo_pago"
                className="w-full rounded-xl border border-slate-300 px-4 py-3 text-sm text-slate-800 outline-none transition focus:border-blue-500"
                required
                defaultValue=""
              >
                <option value="" disabled>
                  Método
                </option>
                <option value="Efectivo">Efectivo</option>
                <option value="Transferencia">Transferencia</option>
                <option value="Depósito">Depósito</option>
                <option value="Tarjeta">Tarjeta</option>
              </select>
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Observaciones
              </label>
              <input
                type="text"
                name="observaciones"
                placeholder="Opcional"
                className="w-full rounded-xl border border-slate-300 px-4 py-3 text-sm text-slate-800 outline-none transition focus:border-blue-500"
              />
            </div>

            <div className="md:col-span-5">
              <button
                type="submit"
                className="w-full rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-blue-700"
              >
                Registrar pago
              </button>
            </div>
          </form>
        )}
      </div>

      {pedidosDisponibles.length > 0 && (
        <div
          id="seccion-pedidos-saldo"
          className="rounded-2xl border border-blue-200 bg-blue-50 p-4 text-sm text-blue-900"
        >
          <p className="font-semibold">Pedidos con saldo pendiente</p>
          <div className="mt-3 space-y-3">
            {pedidosDisponibles.map((p) => (
              <div
                key={p.id}
                className="rounded-xl border border-blue-200 bg-white px-4 py-3"
              >
                <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-800">
                      Pedido #{p.id} · {p.cliente_nombre}
                    </p>
                    <p className="text-xs text-slate-500">
                      Fecha: {p.fecha_texto}
                    </p>
                    <p className="mt-1 text-sm text-slate-700">
                      Productos: {p.producto_nombre}
                    </p>
                    <p className="mt-1 text-sm text-slate-700">
                      Total: Q {p.total.toFixed(2)} · Abonado: Q{' '}
                      {p.total_pagado.toFixed(2)} · Saldo pendiente: Q{' '}
                      {p.saldo_pendiente.toFixed(2)}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <SetPagoButton pedidoId={p.id} saldo={p.saldo_pendiente} />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {pagosTablaError && (
        <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          Error: {pagosTablaError}
        </div>
      )}

      {pedidosError && (
        <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          Error cargando pedidos.
        </div>
      )}

      <div
        id="seccion-tabla-pagos"
        className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
      >
        <h2 className="text-xl font-bold text-slate-900">Listado de pagos</h2>
        <p className="mt-1 text-sm text-slate-500">
          Consulta los pagos registrados del negocio actual y procesa
          devoluciones desde aquí.
        </p>

        {(mensaje === 'actualizado' ||
          mensaje === 'eliminado' ||
          mensaje === 'no_autorizado' ||
          mensaje === 'motivo_obligatorio' ||
          mensaje === 'excede_pago_edicion' ||
          mensaje === 'error' ||
          mensaje === 'devolucion_creada' ||
          mensaje === 'devolucion_error_campos' ||
          mensaje === 'devolucion_producto_invalido' ||
          mensaje === 'devolucion_cantidad_invalida') && (
          <div
            className={`mt-4 rounded-2xl border px-4 py-3 text-sm font-medium ${
              esError
                ? 'border-red-200 bg-red-50 text-red-700'
                : 'border-green-200 bg-green-50 text-green-700'
            }`}
          >
            {mensaje === 'actualizado' && 'Pago actualizado correctamente'}
            {mensaje === 'eliminado' && 'Pago eliminado correctamente'}
            {mensaje === 'devolucion_creada' &&
              'Devolución registrada correctamente'}
            {mensaje === 'no_autorizado' &&
              'No tienes permisos para gestionar pagos o devoluciones'}
            {mensaje === 'motivo_obligatorio' &&
              'Debes indicar un motivo para eliminar el pago'}
            {mensaje === 'excede_pago_edicion' &&
              'El monto editado excede lo permitido para ese pedido'}
            {mensaje === 'devolucion_error_campos' &&
              'Completa correctamente los campos de la devolución'}
            {mensaje === 'devolucion_producto_invalido' &&
              'El producto seleccionado ya no existe en el detalle del pedido'}
            {mensaje === 'devolucion_cantidad_invalida' &&
              'La cantidad a devolver excede la cantidad disponible en el pedido'}
            {mensaje === 'error' && 'Ocurrió un error al procesar la acción'}
          </div>
        )}

        <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-4">
          <div className="lg:col-span-1">
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Buscar
            </label>
            <input
              type="text"
              value={busqueda}
              onChange={(e) => cambiarBusqueda(e.target.value)}
              placeholder="Cliente, teléfono, NIT, pedido o producto"
              className="w-full rounded-xl border border-slate-300 px-4 py-3 text-sm text-slate-800 outline-none transition focus:border-blue-500"
            />
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Método
            </label>
            <select
              value={metodoFiltro}
              onChange={(e) => cambiarMetodo(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-4 py-3 text-sm text-slate-800 outline-none transition focus:border-blue-500"
            >
              <option value="">Todos</option>
              {metodosDisponibles.map((metodo) => (
                <option key={metodo} value={metodo}>
                  {metodo}
                </option>
              ))}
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
              className="w-full rounded-xl bg-slate-200 px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-300"
            >
              Limpiar filtros
            </button>
          </div>
        </div>

        <div className="mt-6 overflow-x-auto">
          <table className="min-w-[1100px] w-full text-sm">
            <thead>
              <tr className="rounded-2xl bg-slate-100 text-left text-slate-700">
                <th className="rounded-l-2xl px-4 py-3 font-semibold">ID</th>
                <th className="px-4 py-3 font-semibold">Cliente</th>
                <th className="px-4 py-3 font-semibold">Pedido</th>
                <th className="px-4 py-3 font-semibold">Monto</th>
                <th className="px-4 py-3 font-semibold">Método</th>
                <th className="px-4 py-3 font-semibold">Observaciones</th>
                <th className="rounded-r-2xl px-4 py-3 font-semibold">
                  Acciones
                </th>
              </tr>
            </thead>

            <tbody>
              {pagosPaginados.length > 0 ? (
                pagosPaginados.map((p) => {
                  const mostrarBotonDevolucion =
                    puedeDevolver &&
                    !p.es_movimiento_automatico &&
                    !!p.pedido_devolucion &&
                    p.pedido_devolucion.items.length > 0

                  return (
                    <tr
                      key={p.id}
                      className="border-b border-slate-200 align-top last:border-b-0"
                    >
                      <td className="px-4 py-4 text-slate-700">{p.id}</td>

                      <td className="px-4 py-4 text-slate-800">
                        <div className="font-medium">{p.cliente_nombre}</div>
                        <div className="text-xs text-slate-500">
                          {p.cliente_telefono ?? p.cliente_nit ?? '-'}
                        </div>
                      </td>

                      <td className="px-4 py-4 text-slate-800">
                        <div className="font-medium">Pedido #{p.pedido_id}</div>
                        <div className="text-xs text-slate-500">
                          Fecha: {p.fecha_pedido_texto}
                        </div>
                        <div className="text-xs text-slate-500">
                          Producto: {p.producto_nombre}
                        </div>
                        <div className="text-xs text-slate-500">
                          Total pedido: Q {Number(p.total_pedido ?? 0).toFixed(2)}
                        </div>
                      </td>

                      <td className="px-4 py-4 font-medium text-slate-800">
                        {Number(p.monto) > 0 ? (
                          <span className="font-semibold text-green-600">
                            + Q {Number(p.monto).toFixed(2)}
                          </span>
                        ) : (
                          <span className="font-semibold text-red-600">
                            - Q {Math.abs(Number(p.monto)).toFixed(2)}
                          </span>
                        )}
                      </td>

                      <td className="px-4 py-4 text-slate-700">
                        {p.metodo_pago || '-'}
                      </td>

                      <td className="px-4 py-4 text-slate-700">
                        {p.observaciones || '-'}
                      </td>

                      <td className="px-4 py-4 align-middle">
                        <div className="flex flex-wrap items-center gap-2">
                          <OpenComprobanteButton pedidoId={p.pedido_id} />

                          {p.es_movimiento_automatico ? (
                            <span className="text-xs font-medium text-slate-400">
                              Movimiento automático
                            </span>
                          ) : (
                            <>
                              <ManagePagoModal
                                puedeGestionar={puedeGestionar}
                                actualizarPagoAction={actualizarPagoAction}
                                eliminarPagoAction={eliminarPagoAction}
                                pago={{
                                  id: p.id,
                                  pedido_id: p.pedido_id,
                                  cliente_nombre: p.cliente_nombre,
                                  monto: p.monto,
                                  metodo_pago: p.metodo_pago,
                                  observaciones: p.observaciones,
                                  total_pedido: p.total_pedido,
                                  fecha_pedido: p.fecha_pedido,
                                  producto_nombre: p.producto_nombre,
                                }}
                              />

                              {mostrarBotonDevolucion &&
                                p.pedido_devolucion && (
                                  <ManageDevolucionModal
                                    pedido={
                                      p.pedido_devolucion as PedidoDevolucion
                                    }
                                    puedeDevolver={puedeDevolver}
                                    registrarDevolucionAction={
                                      registrarDevolucionAction
                                    }
                                  />
                                )}
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })
              ) : (
                <tr>
                  <td
                    colSpan={7}
                    className="px-4 py-8 text-center text-slate-500"
                  >
                    No se encontraron pagos con esos filtros.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {pagosFiltrados.length > 0 && totalPaginas > 1 && (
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
    </div>
  )
}