'use client'

import Link from 'next/link'
import { useMemo, useState } from 'react'

type ProductoItem = {
  id: number
  nombre: string | null
  precio: number | string | null
  stock: number | string | null
  activo?: boolean | null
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

export default function ProductosClientView({
  productos,
  puedeCrear,
  puedeEliminar,
  editarId,
  basePath,
  eliminarProductoAction,
}: {
  productos: ProductoItem[]
  puedeCrear: boolean
  puedeEliminar: boolean
  editarId: number | null
  basePath: string
  eliminarProductoAction: (formData: FormData) => void
}) {
  const [busqueda, setBusqueda] = useState('')
  const [fechaFiltro, setFechaFiltro] = useState('')
  const [paginaActual, setPaginaActual] = useState(1)

  const productosPorPagina = 10

  const productosFiltrados = useMemo(() => {
    return productos.filter((producto) => {
      const pasaBusqueda = busqueda
        ? normalizarTexto(
            [
              producto.id,
              producto.nombre ?? '',
              producto.precio ?? '',
              producto.stock ?? '',
            ]
              .join(' ')
              .trim()
          ).includes(normalizarTexto(busqueda))
        : true

      const pasaFecha = fechaFiltro
        ? String(producto.created_at ?? '').slice(0, 10) === fechaFiltro
        : true

      return pasaBusqueda && pasaFecha
    })
  }, [productos, busqueda, fechaFiltro])

  const totalPaginas = Math.max(
    1,
    Math.ceil(productosFiltrados.length / productosPorPagina)
  )

  const paginaSegura = Math.min(Math.max(paginaActual, 1), totalPaginas)

  const productosPaginados = useMemo(() => {
    const inicio = (paginaSegura - 1) * productosPorPagina
    const fin = inicio + productosPorPagina
    return productosFiltrados.slice(inicio, fin)
  }, [productosFiltrados, paginaSegura])

  const hayFiltros = Boolean(busqueda || fechaFiltro)

  const paginasVisibles = useMemo(
    () => construirPaginas(totalPaginas, paginaSegura),
    [totalPaginas, paginaSegura]
  )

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

  function submitEliminar(id: number) {
    const confirmado = window.confirm(
      '¿Seguro que deseas eliminar este producto?'
    )

    if (!confirmado) return

    const formData = new FormData()
    formData.append('id', String(id))
    eliminarProductoAction(formData)
  }

  return (
    <>
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <h2 className="text-xl font-bold text-slate-900">
              Buscar productos
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Filtra por nombre, precio, stock, ID o fecha de registro.
            </p>
          </div>

          <div className="text-sm text-slate-500">
            Mostrando {productosFiltrados.length} de {productos.length} producto
            {productos.length === 1 ? '' : 's'}
          </div>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-3">
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Buscar
            </label>
            <input
              type="text"
              value={busqueda}
              onChange={(e) => cambiarBusqueda(e.target.value)}
              placeholder="Nombre, precio, stock o ID"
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
          Listado de productos
        </h2>
        <p className="mt-1 text-sm text-slate-500">
          Consulta los productos registrados y sus datos principales.
        </p>

        <div className="mt-6 overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="bg-slate-100 text-slate-700">
              <tr>
                <th className="rounded-l-xl px-4 py-3 text-left font-semibold">
                  ID
                </th>
                <th className="px-4 py-3 text-left font-semibold">Nombre</th>
                <th className="px-4 py-3 text-left font-semibold">Precio</th>
                <th className="px-4 py-3 text-left font-semibold">Stock</th>
                <th className="px-4 py-3 text-left font-semibold">Fecha</th>
                <th className="rounded-r-xl px-4 py-3 text-left font-semibold">
                  Acciones
                </th>
              </tr>
            </thead>

            <tbody>
              {productosPaginados.length > 0 ? (
                productosPaginados.map((producto) => (
                  <tr
                    key={producto.id}
                    className="border-b border-slate-100 last:border-b-0 hover:bg-slate-50"
                  >
                    <td className="px-4 py-4 text-slate-700">{producto.id}</td>

                    <td className="px-4 py-4 font-medium text-slate-800">
                      <div className="flex flex-col gap-1">
                        <div className="flex items-center gap-2">
                          <span>{producto.nombre}</span>

                          {editarId === producto.id && (
                            <span className="rounded-full bg-amber-100 px-2 py-1 text-[11px] font-semibold text-amber-700">
                              Editando
                            </span>
                          )}
                        </div>

                        {producto.activo === false && (
                          <span className="inline-flex w-fit rounded-full bg-amber-100 px-2 py-1 text-[11px] font-semibold text-amber-700">
                            Inactivo
                          </span>
                        )}
                      </div>
                    </td>

                    <td className="px-4 py-4 text-slate-700">
                      Q {Number(producto.precio ?? 0).toFixed(2)}
                    </td>

                    <td className="px-4 py-4">
                      <span
                        className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${
                          Number(producto.stock ?? 0) <= 5
                            ? 'bg-red-100 text-red-700'
                            : 'bg-green-100 text-green-700'
                        }`}
                      >
                        {producto.stock}
                      </span>
                    </td>

                    <td className="px-4 py-4 text-slate-700">
                      {formatearFecha(producto.created_at)}
                    </td>

                    <td className="px-4 py-4">
                      <div className="flex flex-wrap gap-2">
                        {puedeEliminar && (
                          <button
                            type="button"
                            onClick={() => submitEliminar(producto.id)}
                            className="rounded-lg bg-red-500 px-3 py-2 text-xs font-semibold text-white transition hover:bg-red-600"
                          >
                            Eliminar
                          </button>
                        )}

                        {puedeCrear ? (
                          <Link
                            href={`${basePath}?editar=${producto.id}`}
                            className="rounded-lg bg-amber-500 px-3 py-2 text-xs font-semibold text-white transition hover:bg-amber-600"
                          >
                            Editar
                          </Link>
                        ) : (
                          <span className="text-slate-400">Sin permisos</span>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td
                    colSpan={6}
                    className="px-4 py-8 text-center text-slate-500"
                  >
                    {hayFiltros
                      ? 'No se encontraron productos con esos filtros.'
                      : 'No hay productos registrados.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {productosFiltrados.length > 0 && totalPaginas > 1 && (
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