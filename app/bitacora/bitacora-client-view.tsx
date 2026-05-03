'use client'

import { useMemo, useState } from 'react'

export type BitacoraViewItem = {
  id: number
  accion: string
  descripcion: string
  created_at: string | null
  fecha_texto: string
  admin_id: string
  negocio_id: string | null
  ejecutor_nombre: string
  ejecutor_email: string | null
  afectado_principal: string
  afectado_secundario: string | null
}

function etiquetaAccion(accion: string) {
  switch (accion) {
    case 'crear_cliente':
      return 'Cliente creado'
    case 'actualizar_cliente':
      return 'Cliente actualizado'
    case 'eliminar_cliente':
      return 'Cliente eliminado'

    case 'crear_producto':
      return 'Producto creado'
    case 'actualizar_producto':
      return 'Producto actualizado'
    case 'eliminar_producto':
      return 'Producto eliminado'

    case 'crear_pedido':
      return 'Pedido creado'
    case 'actualizar_pedido':
      return 'Pedido actualizado'
    case 'eliminar_pedido':
      return 'Pedido eliminado'

    case 'crear_pago':
      return 'Pago creado'
    case 'actualizar_pago':
      return 'Pago actualizado'
    case 'eliminar_pago':
      return 'Pago eliminado'

    case 'registrar_devolucion':
      return 'Devolución registrada'

    case 'CREAR_USUARIO':
      return 'Usuario creado'
    case 'ACTUALIZAR_USUARIO':
      return 'Usuario actualizado'
    case 'ELIMINAR_USUARIO':
      return 'Usuario eliminado'
    case 'CAMBIAR_ROL':
      return 'Rol actualizado'
    case 'ACTIVAR_USUARIO':
      return 'Usuario activado'
    case 'DESACTIVAR_USUARIO':
      return 'Usuario desactivado'
    case 'RESTABLECER_PASSWORD':
      return 'Contraseña restablecida'

    case 'CREAR_NEGOCIO':
      return 'Negocio creado'
    case 'ACTIVAR_NEGOCIO':
      return 'Negocio activado'
    case 'DESACTIVAR_NEGOCIO':
      return 'Negocio desactivado'
    case 'ELIMINAR_NEGOCIO':
      return 'Negocio eliminado'

    default:
      return accion.replaceAll('_', ' ')
  }
}

function claseAccion(accion: string) {
  const accionNormalizada = accion.toLowerCase()

  if (
    accionNormalizada.startsWith('crear_') ||
    accion === 'ACTIVAR_USUARIO' ||
    accion === 'ACTIVAR_NEGOCIO'
  ) {
    return 'bg-emerald-100 text-emerald-700'
  }

  if (
    accionNormalizada.startsWith('actualizar_') ||
    accion === 'CAMBIAR_ROL' ||
    accion === 'RESTABLECER_PASSWORD'
  ) {
    return 'bg-amber-100 text-amber-700'
  }

  if (
    accionNormalizada.startsWith('eliminar_') ||
    accion === 'DESACTIVAR_USUARIO' ||
    accion === 'DESACTIVAR_NEGOCIO'
  ) {
    return 'bg-red-100 text-red-700'
  }

  if (accion === 'registrar_devolucion') {
    return 'bg-orange-100 text-orange-700'
  }

  return 'bg-slate-100 text-slate-700'
}

function cortarTexto(valor?: string | null, largo = 18) {
  if (!valor) return '-'
  if (valor.length <= largo) return valor
  return `${valor.slice(0, largo)}...`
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

export default function BitacoraClientView({
  registros,
}: {
  registros: BitacoraViewItem[]
}) {
  const [busqueda, setBusqueda] = useState('')
  const [accionFiltro, setAccionFiltro] = useState('')
  const [fechaFiltro, setFechaFiltro] = useState('')
  const [paginaActual, setPaginaActual] = useState(1)

  const registrosPorPagina = 10

  const accionesDisponibles = useMemo(() => {
    return Array.from(
      new Set(registros.map((item) => item.accion).filter(Boolean))
    )
  }, [registros])

  const registrosFiltrados = useMemo(() => {
    return registros.filter((item) => {
      const pasaBusqueda = busqueda
        ? normalizarTexto(
            [
              item.id,
              item.accion,
              item.descripcion,
              item.ejecutor_nombre,
              item.ejecutor_email ?? '',
              item.afectado_principal,
              item.afectado_secundario ?? '',
              item.negocio_id ?? '',
              item.admin_id,
            ]
              .join(' ')
              .trim()
          ).includes(normalizarTexto(busqueda))
        : true

      const pasaAccion = accionFiltro ? item.accion === accionFiltro : true

      const pasaFecha = fechaFiltro
        ? String(item.created_at ?? '').slice(0, 10) === fechaFiltro
        : true

      return pasaBusqueda && pasaAccion && pasaFecha
    })
  }, [registros, busqueda, accionFiltro, fechaFiltro])

  const totalPaginas = Math.max(
    1,
    Math.ceil(registrosFiltrados.length / registrosPorPagina)
  )

  const paginaSegura = Math.min(Math.max(paginaActual, 1), totalPaginas)

  const registrosPaginados = useMemo(() => {
    const inicio = (paginaSegura - 1) * registrosPorPagina
    const fin = inicio + registrosPorPagina
    return registrosFiltrados.slice(inicio, fin)
  }, [registrosFiltrados, paginaSegura])

  const paginasVisibles = useMemo(
    () => construirPaginas(totalPaginas, paginaSegura),
    [totalPaginas, paginaSegura]
  )

  function cambiarBusqueda(valor: string) {
    setBusqueda(valor)
    setPaginaActual(1)
  }

  function cambiarAccion(valor: string) {
    setAccionFiltro(valor)
    setPaginaActual(1)
  }

  function cambiarFecha(valor: string) {
    setFechaFiltro(valor)
    setPaginaActual(1)
  }

  function limpiarFiltros() {
    setBusqueda('')
    setAccionFiltro('')
    setFechaFiltro('')
    setPaginaActual(1)
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="border-b border-slate-200 p-6">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <h3 className="text-lg font-bold text-slate-900">Buscar registros</h3>
            <p className="mt-1 text-sm text-slate-500">
              Filtra por acción, fecha, ejecutor, afectado o descripción.
            </p>
          </div>

          <div className="text-sm text-slate-500">
            Mostrando {registrosFiltrados.length} de {registros.length} registro
            {registros.length === 1 ? '' : 's'}
          </div>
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
              placeholder="Acción, ejecutor, afectado o descripción"
              className="w-full rounded-xl border border-slate-300 px-4 py-3 text-sm text-slate-800 outline-none transition focus:border-blue-500"
            />
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Acción
            </label>
            <select
              value={accionFiltro}
              onChange={(e) => cambiarAccion(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-4 py-3 text-sm text-slate-800 outline-none transition focus:border-blue-500"
            >
              <option value="">Todas</option>
              {accionesDisponibles.map((accion) => (
                <option key={accion} value={accion}>
                  {etiquetaAccion(accion)}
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
      </div>

      <div className="overflow-x-auto">
        <table className="min-w-[1300px] w-full text-sm">
          <thead className="bg-slate-100 text-slate-700">
            <tr>
              <th className="px-4 py-3 text-left font-semibold">Fecha</th>
              <th className="px-4 py-3 text-left font-semibold">Acción</th>
              <th className="px-4 py-3 text-left font-semibold">
                Realizado por
              </th>
              <th className="px-4 py-3 text-left font-semibold">
                Descripción
              </th>
              <th className="px-4 py-3 text-left font-semibold">
                Afectado / referencia
              </th>
              <th className="px-4 py-3 text-left font-semibold">Negocio</th>
              <th className="px-4 py-3 text-left font-semibold">Admin ID</th>
            </tr>
          </thead>
          <tbody>
            {registrosPaginados.length > 0 ? (
              registrosPaginados.map((item) => (
                <tr
                  key={item.id}
                  className="border-t border-slate-200 align-top"
                >
                  <td className="px-4 py-4 text-slate-600 whitespace-nowrap">
                    {item.fecha_texto}
                  </td>

                  <td className="px-4 py-4">
                    <span
                      className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${claseAccion(
                        item.accion
                      )}`}
                    >
                      {etiquetaAccion(item.accion)}
                    </span>
                  </td>

                  <td className="px-4 py-4 min-w-[220px]">
                    <div className="flex flex-col">
                      <span className="font-medium text-slate-800">
                        {item.ejecutor_nombre}
                      </span>
                      <span className="text-xs text-slate-500">
                        {item.ejecutor_email || cortarTexto(item.admin_id, 26)}
                      </span>
                    </div>
                  </td>

                  <td className="px-4 py-4 text-slate-800 min-w-[420px]">
                    {item.descripcion}
                  </td>

                  <td className="px-4 py-4 min-w-[240px]">
                    <div className="flex flex-col">
                      <span className="font-medium text-slate-800">
                        {item.afectado_principal}
                      </span>
                      {item.afectado_secundario && (
                        <span className="text-xs text-slate-500 break-all">
                          {item.afectado_secundario}
                        </span>
                      )}
                    </div>
                  </td>

                  <td
                    className="px-4 py-4 text-slate-500 font-mono text-xs"
                    title={item.negocio_id || ''}
                  >
                    {cortarTexto(item.negocio_id, 22)}
                  </td>

                  <td
                    className="px-4 py-4 text-slate-500 font-mono text-xs"
                    title={item.admin_id}
                  >
                    {cortarTexto(item.admin_id, 22)}
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td
                  colSpan={7}
                  className="px-4 py-6 text-center text-slate-500"
                >
                  No se encontraron registros con esos filtros.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {registrosFiltrados.length > 0 && totalPaginas > 1 && (
        <div className="border-t border-slate-200 p-6">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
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
        </div>
      )}
    </div>
  )
}