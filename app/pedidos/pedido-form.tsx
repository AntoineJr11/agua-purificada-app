'use client'

import { useEffect, useMemo, useState } from 'react'

type Cliente = {
  id: number
  nombre: string
  nit: string | null
  nit_normalizado: string | null
  telefono: string | null
  direccion: string | null
}

type Producto = {
  id: number
  nombre: string
  precio: number
  stock: number
}

type ItemCarrito = {
  producto_id: number
  nombre: string
  precio: number
  stock: number
  cantidad: number
  subtotal: number
}

type InitialItem = {
  producto_id: number
  cantidad: number
}

function normalizarTexto(valor: string) {
  return valor
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
}

function normalizarNit(valor: string) {
  return valor.replace(/[^0-9kKcCfF]/g, '').toLowerCase().trim()
}

function aEnteroPositivo(valor: number) {
  return Number.isFinite(valor) && valor > 0 ? Math.floor(valor) : 0
}

export default function PedidoForm({
  clientes,
  productos,
  action,
  title = 'Crear pedido',
  subtitle = 'Primero identifica al cliente por NIT o usa Consumidor Final, luego agrega los productos del pedido.',
  submitLabel = 'Guardar pedido completo',
  initialNit = '',
  initialClienteId = '',
  initialItems = [],
}: {
  clientes: Cliente[]
  productos: Producto[]
  action: (formData: FormData) => void
  title?: string
  subtitle?: string
  submitLabel?: string
  initialNit?: string
  initialClienteId?: string
  initialItems?: InitialItem[]
}) {
  const [nit, setNit] = useState(initialNit)
  const [clienteId, setClienteId] = useState(initialClienteId)
  const [clienteEncontrado, setClienteEncontrado] = useState<Cliente | null>(null)
  const [modoCF, setModoCF] = useState(false)

  const [busqueda, setBusqueda] = useState('')
  const [productoIdSeleccionado, setProductoIdSeleccionado] = useState('')
  const [cantidad, setCantidad] = useState('1')

  const [items, setItems] = useState<ItemCarrito[]>(() => {
    return initialItems
      .map((item) => {
        const producto = productos.find((p) => p.id === item.producto_id)
        if (!producto) return null

        const cantidadInicial = aEnteroPositivo(Number(item.cantidad))
        if (cantidadInicial <= 0) return null

        return {
          producto_id: producto.id,
          nombre: producto.nombre,
          precio: Number(producto.precio),
          stock: Number(producto.stock),
          cantidad: cantidadInicial,
          subtotal: Number(producto.precio) * cantidadInicial,
        }
      })
      .filter((item): item is ItemCarrito => Boolean(item))
  })

  useEffect(() => {
    const nitNormalizado = normalizarNit(nit)

    if (!nitNormalizado) {
      setClienteId('')
      setClienteEncontrado(null)
      setModoCF(false)
      return
    }

    const encontrado =
      clientes.find((c) => (c.nit_normalizado ?? '') === nitNormalizado) ?? null

    if (encontrado) {
      setClienteId(String(encontrado.id))
      setClienteEncontrado(encontrado)
      setModoCF(encontrado.nit_normalizado === 'cf')
    } else {
      setClienteId('')
      setClienteEncontrado(null)
      setModoCF(false)
    }
  }, [nit, clientes])

  function usarConsumidorFinal() {
    const cf = clientes.find((c) => (c.nit_normalizado ?? '') === 'cf') ?? null

    if (!cf) {
      alert('No existe el cliente Consumidor Final para este negocio.')
      return
    }

    setNit('CF')
    setClienteId(String(cf.id))
    setClienteEncontrado(cf)
    setModoCF(true)
  }

  function limpiarCliente() {
    setModoCF(false)
    setNit('')
    setClienteId('')
    setClienteEncontrado(null)
  }

  const productosFiltrados = useMemo(() => {
    const texto = normalizarTexto(busqueda)

    return productos
      .filter((p) => (texto ? normalizarTexto(p.nombre).includes(texto) : true))
      .slice(0, 8)
  }, [productos, busqueda])

  const totalGeneral = useMemo(() => {
    return items.reduce((acc, item) => acc + item.subtotal, 0)
  }, [items])

  const productoSeleccionado = useMemo(() => {
    return productos.find((p) => String(p.id) === productoIdSeleccionado)
  }, [productos, productoIdSeleccionado])

  const itemExistenteEnCarrito = useMemo(() => {
    if (!productoSeleccionado) return null
    return items.find((item) => item.producto_id === productoSeleccionado.id) ?? null
  }, [items, productoSeleccionado])

  const cantidadNumero = aEnteroPositivo(Number(cantidad))
  const cantidadYaEnCarrito = itemExistenteEnCarrito?.cantidad ?? 0
  const stockActual = Number(productoSeleccionado?.stock ?? 0)
  const stockRestanteSiAgrega =
    stockActual - cantidadYaEnCarrito - Math.max(cantidadNumero, 0)

  function seleccionarProducto(id: number) {
    const producto = productos.find((p) => p.id === id)
    if (!producto) return

    setProductoIdSeleccionado(String(producto.id))
    setBusqueda(producto.nombre)
  }

  function agregarProducto() {
    const producto = productos.find((p) => String(p.id) === productoIdSeleccionado)
    const cantidadNumero = aEnteroPositivo(Number(cantidad))

    if (!clienteId) {
      alert('Primero debes identificar al cliente por NIT o usar CF.')
      return
    }

    if (!producto) {
      alert('Selecciona un producto válido.')
      return
    }

    if (!cantidadNumero || cantidadNumero <= 0) {
      alert('La cantidad debe ser mayor a 0.')
      return
    }

    const existente = items.find((item) => item.producto_id === producto.id)
    const cantidadActual = existente ? existente.cantidad : 0
    const cantidadFinal = cantidadActual + cantidadNumero

    if (cantidadFinal > Number(producto.stock)) {
      alert(`Stock insuficiente para ${producto.nombre}. Disponible: ${producto.stock}`)
      return
    }

    if (existente) {
      setItems((prev) =>
        prev.map((item) =>
          item.producto_id === producto.id
            ? {
                ...item,
                cantidad: cantidadFinal,
                subtotal: cantidadFinal * Number(producto.precio),
              }
            : item
        )
      )
    } else {
      setItems((prev) => [
        ...prev,
        {
          producto_id: producto.id,
          nombre: producto.nombre,
          precio: Number(producto.precio),
          stock: Number(producto.stock),
          cantidad: cantidadNumero,
          subtotal: cantidadNumero * Number(producto.precio),
        },
      ])
    }

    setProductoIdSeleccionado('')
    setBusqueda('')
    setCantidad('1')
  }

  function cambiarCantidad(productoId: number, nuevaCantidad: number) {
    const cantidadSegura = aEnteroPositivo(nuevaCantidad)

    setItems((prev) =>
      prev.map((item) => {
        if (item.producto_id !== productoId) return item
        if (cantidadSegura <= 0) return item
        if (cantidadSegura > item.stock) return item

        return {
          ...item,
          cantidad: cantidadSegura,
          subtotal: cantidadSegura * item.precio,
        }
      })
    )
  }

  function eliminarItem(productoId: number) {
    setItems((prev) => prev.filter((item) => item.producto_id !== productoId))
  }

  const detallesJson = JSON.stringify(
    items.map((item) => ({
      producto_id: item.producto_id,
      cantidad: item.cantidad,
    }))
  )

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <h2 className="text-xl font-bold text-slate-900">{title}</h2>
      <p className="mt-1 text-sm text-slate-500">{subtitle}</p>

      <div className="mt-6 rounded-2xl border border-slate-200 bg-slate-50 p-4">
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <label className="mb-1 block text-sm font-medium text-slate-700">
              NIT del cliente
            </label>
            <input
              type="text"
              value={nit}
              onChange={(e) => setNit(e.target.value)}
              placeholder="Ej: 10467632-9"
              className="w-full rounded-xl border border-slate-300 px-4 py-3 text-sm text-slate-800 outline-none transition focus:border-blue-500"
            />
          </div>

          <div className="lg:col-span-3 flex items-end">
            <button
              type="button"
              onClick={usarConsumidorFinal}
              className="w-full rounded-xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white transition hover:bg-slate-700"
            >
              Usar CF
            </button>
          </div>

          <div className="lg:col-span-2 flex items-end">
            <button
              type="button"
              onClick={limpiarCliente}
              className="w-full rounded-xl bg-slate-200 px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-300"
            >
              Limpiar
            </button>
          </div>
        </div>

        {clienteEncontrado ? (
          <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
            <div className="font-semibold">
              Cliente seleccionado: {clienteEncontrado.nombre}
            </div>
            <div className="mt-1 text-xs sm:text-sm">
              NIT: {clienteEncontrado.nit || '-'} · Teléfono:{' '}
              {clienteEncontrado.telefono || '-'} · Dirección:{' '}
              {clienteEncontrado.direccion || '-'}
            </div>
            {modoCF && (
              <div className="mt-2 text-xs font-semibold text-emerald-800">
                Venta registrada como Consumidor Final.
              </div>
            )}
          </div>
        ) : nit ? (
          <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-700">
            No se encontró un cliente con ese NIT. Debes crearlo primero en Clientes
            o usar Consumidor Final.
          </div>
        ) : (
          <div className="mt-4 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-600">
            Aún no has seleccionado cliente.
          </div>
        )}
      </div>

      <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="lg:col-span-4">
          <label className="mb-1 block text-sm font-medium text-slate-700">
            Buscar producto
          </label>

          <input
            type="text"
            value={busqueda}
            onChange={(e) => {
              setBusqueda(e.target.value)
              setProductoIdSeleccionado('')
            }}
            placeholder="Escribe nombre del producto"
            className="w-full rounded-xl border border-slate-300 px-4 py-3 text-sm text-slate-800 outline-none transition focus:border-blue-500"
            disabled={!clienteId}
          />

          {busqueda &&
            productosFiltrados.length > 0 &&
            !productoIdSeleccionado &&
            clienteId && (
              <div className="mt-2 max-h-56 overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-sm">
                {productosFiltrados.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => seleccionarProducto(p.id)}
                    className="flex w-full items-center justify-between border-b border-slate-100 px-4 py-3 text-left text-sm hover:bg-slate-50 last:border-b-0"
                  >
                    <span className="font-medium text-slate-800">{p.nombre}</span>
                    <span className="text-slate-500">
                      Q {Number(p.precio).toFixed(2)} · Stock: {p.stock}
                    </span>
                  </button>
                ))}
              </div>
            )}
        </div>

        <div className="lg:col-span-4">
          {productoSeleccionado ? (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-semibold text-slate-800">
                  {productoSeleccionado.nombre}
                </p>
                <p className="text-slate-500">
                  Q {Number(productoSeleccionado.precio).toFixed(2)}
                </p>
              </div>

              <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
                <div className="rounded-lg border border-slate-200 bg-white px-3 py-2">
                  <p className="text-xs text-slate-500">Stock actual</p>
                  <p className="font-bold text-slate-900">{stockActual}</p>
                </div>

                <div className="rounded-lg border border-slate-200 bg-white px-3 py-2">
                  <p className="text-xs text-slate-500">Ya en carrito</p>
                  <p className="font-bold text-slate-900">{cantidadYaEnCarrito}</p>
                </div>

                <div
                  className={`rounded-lg border px-3 py-2 ${
                    stockRestanteSiAgrega < 0
                      ? 'border-red-200 bg-red-50'
                      : 'border-emerald-200 bg-emerald-50'
                  }`}
                >
                  <p className="text-xs text-slate-500">Quedarían</p>
                  <p
                    className={`font-bold ${
                      stockRestanteSiAgrega < 0
                        ? 'text-red-700'
                        : 'text-emerald-700'
                    }`}
                  >
                    {stockRestanteSiAgrega}
                  </p>
                </div>
              </div>

              <p className="mt-3 text-xs text-slate-500">
                Si agregas <span className="font-semibold">{cantidadNumero}</span>{' '}
                unidad{cantidadNumero === 1 ? '' : 'es'}, el stock restante sería{' '}
                <span
                  className={`font-semibold ${
                    stockRestanteSiAgrega < 0
                      ? 'text-red-700'
                      : 'text-emerald-700'
                  }`}
                >
                  {stockRestanteSiAgrega}
                </span>
                .
              </p>
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-sm text-slate-500">
              Selecciona un producto para ver el detalle.
            </div>
          )}
        </div>

        <div className="lg:col-span-2">
          <label className="mb-1 block text-sm font-medium text-slate-700">
            Cantidad
          </label>
          <input
            type="number"
            min="1"
            step="1"
            value={cantidad}
            onChange={(e) => setCantidad(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-4 py-3 text-sm text-slate-800 outline-none transition focus:border-blue-500"
            disabled={!clienteId}
          />
        </div>

        <div className="lg:col-span-2 flex items-end">
          <button
            type="button"
            onClick={agregarProducto}
            className="w-full rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-slate-300"
            disabled={!clienteId}
          >
            Agregar
          </button>
        </div>
      </div>

      <div className="mt-6 rounded-2xl border border-slate-200">
        <div className="border-b border-slate-200 px-4 py-3">
          <h3 className="font-semibold text-slate-900">Detalle del pedido</h3>
          <p className="text-sm text-slate-500">
            Aquí se acumulan los productos del pedido actual.
          </p>
        </div>

        {items.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead className="bg-slate-50 text-slate-700">
                <tr>
                  <th className="px-4 py-3 text-left font-semibold">Producto</th>
                  <th className="px-4 py-3 text-left font-semibold">Precio</th>
                  <th className="px-4 py-3 text-left font-semibold">Cantidad</th>
                  <th className="px-4 py-3 text-left font-semibold">Subtotal</th>
                  <th className="px-4 py-3 text-left font-semibold">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item.producto_id} className="border-t border-slate-100">
                    <td className="px-4 py-4 text-slate-800">{item.nombre}</td>
                    <td className="px-4 py-4 text-slate-700">
                      Q {item.precio.toFixed(2)}
                    </td>
                    <td className="px-4 py-4">
                      <input
                        type="number"
                        min="1"
                        max={item.stock}
                        step="1"
                        value={item.cantidad}
                        onChange={(e) =>
                          cambiarCantidad(item.producto_id, Number(e.target.value))
                        }
                        className="w-24 rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />
                    </td>
                    <td className="px-4 py-4 font-medium text-slate-800">
                      Q {item.subtotal.toFixed(2)}
                    </td>
                    <td className="px-4 py-4">
                      <button
                        type="button"
                        onClick={() => eliminarItem(item.producto_id)}
                        className="rounded-lg bg-red-500 px-3 py-2 text-xs font-semibold text-white transition hover:bg-red-600"
                      >
                        Quitar
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-4 py-4">
              <span className="text-sm text-slate-600">
                Productos: {items.length}
              </span>
              <span className="text-lg font-bold text-slate-900">
                Total: Q {totalGeneral.toFixed(2)}
              </span>
            </div>
          </div>
        ) : (
          <div className="px-4 py-8 text-center text-sm text-slate-500">
            Aún no has agregado productos al pedido.
          </div>
        )}
      </div>

      <form
        action={action}
        className="mt-6"
        onSubmit={(e) => {
          if (!clienteId) {
            e.preventDefault()
            alert('Debes identificar al cliente por NIT o usar CF.')
            return
          }

          if (items.length === 0) {
            e.preventDefault()
            alert('Debes agregar al menos un producto.')
            return
          }

          const itemInvalido = items.some(
            (item) =>
              !Number.isFinite(item.cantidad) ||
              item.cantidad <= 0 ||
              item.cantidad > item.stock
          )

          if (itemInvalido) {
            e.preventDefault()
            alert('Hay productos con cantidades inválidas o sin stock suficiente.')
          }
        }}
      >
        <input type="hidden" name="cliente_id" value={clienteId} />
        <input type="hidden" name="detalles" value={detallesJson} />

        <button
          type="submit"
          className="w-full rounded-xl bg-emerald-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-emerald-700"
        >
          {submitLabel}
        </button>
      </form>
    </div>
  )
}