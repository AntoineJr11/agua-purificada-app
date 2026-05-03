'use client'

import Link from 'next/link'
import { useMemo, useState } from 'react'

type ClienteItem = {
  id: number
  nombre: string | null
  nit: string | null
  nit_normalizado: string | null
  telefono: string | null
  direccion: string | null
  created_at?: string | null
}

function normalizarTexto(valor: string) {
  return valor
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
}

function formatearFecha(fecha?: string | null) {
  if (!fecha) return '-'

  try {
    return new Date(fecha).toLocaleDateString('es-GT', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    })
  } catch {
    return fecha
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

export default function ClientesClientView({
  clientes,
  perfilRol,
  puedeEliminar,
  editarId,
  basePath,
  eliminarClienteAction,
}: {
  clientes: ClienteItem[]
  perfilRol: string | null | undefined
  puedeEliminar: boolean
  editarId: number | null
  basePath: string
  eliminarClienteAction: (formData: FormData) => void
}) {
  const [busqueda, setBusqueda] = useState('')
  const [fechaFiltro, setFechaFiltro] = useState('')
  const [paginaActual, setPaginaActual] = useState(1)

  const clientesPorPagina = 10

  const clientesFiltrados = useMemo(() => {
    return clientes.filter((cliente) => {
      const pasaBusqueda = busqueda
        ? normalizarTexto(
            [
              cliente.id,
              cliente.nombre ?? '',
              cliente.nit ?? '',
              cliente.telefono ?? '',
              cliente.direccion ?? '',
            ]
              .join(' ')
              .trim()
          ).includes(normalizarTexto(busqueda))
        : true

      const pasaFecha = fechaFiltro
        ? String(cliente.created_at ?? '').slice(0, 10) === fechaFiltro
        : true

      return pasaBusqueda && pasaFecha
    })
  }, [clientes, busqueda, fechaFiltro])

  const totalPaginas = Math.max(
    1,
    Math.ceil(clientesFiltrados.length / clientesPorPagina)
  )

  const paginaSegura = Math.min(Math.max(paginaActual, 1), totalPaginas)

  const clientesPaginados = useMemo(() => {
    const inicio = (paginaSegura - 1) * clientesPorPagina
    const fin = inicio + clientesPorPagina
    return clientesFiltrados.slice(inicio, fin)
  }, [clientesFiltrados, paginaSegura])

  const paginasVisibles = useMemo(
    () => construirPaginas(totalPaginas, paginaSegura),
    [totalPaginas, paginaSegura]
  )

  const hayFiltros = Boolean(busqueda || fechaFiltro)

  function cambiarBusqueda(valor: string) {
    setBusqueda(valor)
    setPaginaActual(1)
  }

  function cambiarFecha(valor: string) {
    setFechaFiltro(valor)
    setPaginaActual(1)
  }

  function limpiarFiltros() {
    setBusqueda('')
    setFechaFiltro('')
    setPaginaActual(1)
  }

  function confirmarEliminar(id: number) {
    const confirmado = window.confirm(
      '¿Seguro que deseas eliminar este cliente?'
    )

    if (!confirmado) return

    const formData = new FormData()
    formData.append('id', String(id))
    eliminarClienteAction(formData)
  }

  return (
    <>
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <h2 className="text-xl font-bold text-slate-900">
              Buscar clientes
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Filtra por nombre, NIT, teléfono, dirección, ID o fecha de
              registro.
            </p>
          </div>

          <div className="text-sm text-slate-500">
            Mostrando {clientesFiltrados.length} de {clientes.length} cliente
            {clientes.length === 1 ? '' : 's'}
          </div>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-4">
          <div className="md:col-span-2">
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Buscar
            </label>
            <input
              type="text"
              value={busqueda}
              onChange={(e) => cambiarBusqueda(e.target.value)}
              placeholder="Nombre, NIT, teléfono, dirección o ID"
              className="w-full rounded-xl border border-slate-300 px-4 py-3 text-sm text-slate-800 outline-none transition focus:border-blue-500"
            />
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Fecha de registro
            </label>
            <input
              type="date"
              value={fechaFiltro}
              onChange={(e) => cambiarFecha(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-4 py-3 text-sm text-slate-800 outline-none transition focus:border-blue-500"
            />
          </div>

          <div className="flex items-end gap-3">
            <button
              type="button"
              className="flex-1 cursor-default rounded-xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white"
            >
              Búsqueda automática
            </button>

            {hayFiltros && (
              <button
                type="button"
                onClick={limpiarFiltros}
                className="rounded-xl bg-slate-200 px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-300"
              >
                Limpiar
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-xl font-bold text-slate-900">
          Listado de clientes
        </h2>
        <p className="mt-1 text-sm text-slate-500">
          Consulta los clientes registrados y sus datos principales.
        </p>

        <div className="mt-6 overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="bg-slate-100 text-slate-700">
              <tr>
                <th className="rounded-l-xl px-4 py-3 text-left font-semibold">
                  ID
                </th>
                <th className="px-4 py-3 text-left font-semibold">Nombre</th>
                <th className="px-4 py-3 text-left font-semibold">NIT</th>
                <th className="px-4 py-3 text-left font-semibold">Teléfono</th>
                <th className="px-4 py-3 text-left font-semibold">Dirección</th>
                <th className="px-4 py-3 text-left font-semibold">Fecha</th>
                <th className="rounded-r-xl px-4 py-3 text-left font-semibold">
                  Acciones
                </th>
              </tr>
            </thead>

            <tbody>
              {clientesPaginados.length > 0 ? (
                clientesPaginados.map((c) => {
                  const esCF = c.nit_normalizado === 'cf'
                  const puedeEditarEste =
                    !esCF &&
                    (perfilRol === 'usuario' ||
                      perfilRol === 'admin' ||
                      perfilRol === 'superadmin')
                  const puedeEliminarEste = puedeEliminar && !esCF

                  return (
                    <tr
                      key={c.id}
                      className="border-b border-slate-100 last:border-b-0 hover:bg-slate-50"
                    >
                      <td className="px-4 py-4 text-slate-700">{c.id}</td>
                      <td className="px-4 py-4 font-medium text-slate-800">
                        <div className="flex items-center gap-2">
                          <span>{c.nombre ?? '-'}</span>
                          {esCF && (
                            <span className="rounded-full bg-blue-100 px-2 py-1 text-[11px] font-semibold text-blue-700">
                              Protegido
                            </span>
                          )}
                          {editarId === c.id && (
                            <span className="rounded-full bg-amber-100 px-2 py-1 text-[11px] font-semibold text-amber-700">
                              Editando
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-4 text-slate-700">
                        {c.nit ?? '-'}
                      </td>
                      <td className="px-4 py-4 text-slate-700">
                        {c.telefono ?? '-'}
                      </td>
                      <td className="px-4 py-4 text-slate-700">
                        {c.direccion ?? '-'}
                      </td>
                      <td className="px-4 py-4 text-slate-700">
                        {formatearFecha(c.created_at)}
                      </td>
                      <td className="px-4 py-4">
                        <div className="flex flex-wrap items-center gap-2">
                          {puedeEditarEste ? (
                            <Link
                              href={`${basePath}?editar=${c.id}`}
                              className="rounded-lg bg-amber-500 px-3 py-2 text-xs font-semibold text-white transition hover:bg-amber-600"
                            >
                              Editar
                            </Link>
                          ) : (
                            <span className="text-slate-400">
                              {esCF ? 'Protegido' : 'Sin permisos'}
                            </span>
                          )}

                          {puedeEliminarEste ? (
                            <button
                              type="button"
                              onClick={() => confirmarEliminar(c.id)}
                              className="rounded-lg bg-red-500 px-3 py-2 text-xs font-semibold text-white transition hover:bg-red-600"
                            >
                              Eliminar
                            </button>
                          ) : (
                            <span className="text-slate-400">
                              {esCF ? 'Protegido' : ''}
                            </span>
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
                    {hayFiltros
                      ? 'No se encontraron clientes con esos filtros.'
                      : 'No hay clientes registrados.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {clientesFiltrados.length > 0 && totalPaginas > 1 && (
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
    </>
  )
}