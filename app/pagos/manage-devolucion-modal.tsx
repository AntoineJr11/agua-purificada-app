'use client'

import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'

type ItemDevolucion = {
  producto_id: number
  nombre: string
  cantidad_disponible: number
  precio_unitario: number
}

type PedidoDevolucion = {
  pedido_id: number
  cliente_nombre: string
  cliente_telefono: string | null
  cliente_nit: string | null
  fecha_pedido: string | null
  total_pedido: number
  total_pagado: number
  saldo_pendiente: number
  productos_resumen: string
  items: ItemDevolucion[]
}

type Props = {
  pedido: PedidoDevolucion
  puedeDevolver: boolean
  registrarDevolucionAction: (formData: FormData) => void
}

function formatCurrency(value: number) {
  return `Q ${Number(value || 0).toFixed(2)}`
}

export default function ManageDevolucionModal({
  pedido,
  puedeDevolver,
  registrarDevolucionAction,
}: Props) {
  const [abierto, setAbierto] = useState(false)
  const [mounted, setMounted] = useState(false)
  const [productoId, setProductoId] = useState(
    pedido.items[0] ? String(pedido.items[0].producto_id) : ''
  )
  const [cantidad, setCantidad] = useState('1')

  useEffect(() => {
    setMounted(true)
  }, [])

  useEffect(() => {
    if (!abierto) return

    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setAbierto(false)
      }
    }

    window.addEventListener('keydown', handleKeyDown)

    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [abierto])

  const productoSeleccionado = useMemo(() => {
    return (
      pedido.items.find((item) => String(item.producto_id) === productoId) ?? null
    )
  }, [pedido.items, productoId])

  const cantidadNumerica = useMemo(() => {
    const valor = Number(cantidad)
    if (!Number.isFinite(valor) || valor <= 0) return 0
    return Math.floor(valor)
  }, [cantidad])

  const cantidadMaxima = Number(productoSeleccionado?.cantidad_disponible ?? 0)

  const montoEstimado = useMemo(() => {
    const precio = Number(productoSeleccionado?.precio_unitario ?? 0)
    return cantidadNumerica * precio
  }, [cantidadNumerica, productoSeleccionado])

  if (!puedeDevolver) {
    return <span className="text-xs text-slate-400">Sin permisos</span>
  }

  if (!pedido.items || pedido.items.length === 0) {
    return (
      <span className="text-xs text-slate-400">
        Sin productos disponibles para devolución
      </span>
    )
  }

  const modal = abierto ? (
    <div className="fixed inset-0 z-[9999]">
      <button
        type="button"
        aria-label="Cerrar modal"
        onClick={() => setAbierto(false)}
        className="absolute inset-0 bg-black/55"
      />

      <div className="absolute inset-x-0 bottom-0 top-auto flex max-h-[92dvh] flex-col rounded-t-3xl bg-white shadow-2xl sm:inset-0 sm:m-auto sm:max-h-[90vh] sm:max-w-3xl sm:rounded-2xl">
        <div className="sticky top-0 z-10 flex items-center justify-center border-b border-slate-100 bg-white px-4 py-3 sm:hidden">
          <div className="h-1.5 w-14 rounded-full bg-slate-300" />
        </div>

        <div className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-slate-200 bg-white px-4 py-4 sm:px-6">
          <div className="min-w-0">
            <h3 className="truncate text-lg font-bold text-slate-900">
              Registrar devolución · Pedido #{pedido.pedido_id}
            </h3>
            <p className="mt-1 text-sm text-slate-500">
              {pedido.cliente_nombre}
            </p>
          </div>

          <button
            type="button"
            onClick={() => setAbierto(false)}
            className="shrink-0 rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-100"
          >
            Cerrar
          </button>
        </div>

        <div className="overflow-y-auto px-4 py-4 sm:px-6 sm:py-6">
          <div className="space-y-4">
            <div className="rounded-2xl border border-blue-200 bg-blue-50 p-4 text-sm text-blue-900">
              <p className="font-semibold">Resumen del pedido</p>

              <div className="mt-2 space-y-1">
                <p>
                  <strong>Cliente:</strong> {pedido.cliente_nombre}
                </p>
                <p>
                  <strong>Teléfono:</strong> {pedido.cliente_telefono || '-'}
                </p>
                <p>
                  <strong>NIT:</strong> {pedido.cliente_nit || '-'}
                </p>
                <p>
                  <strong>Fecha:</strong>{' '}
                  {pedido.fecha_pedido
                    ? new Date(pedido.fecha_pedido).toLocaleString()
                    : '-'}
                </p>
                <p>
                  <strong>Total pedido:</strong> {formatCurrency(pedido.total_pedido)}
                </p>
                <p>
                  <strong>Total pagado:</strong> {formatCurrency(pedido.total_pagado)}
                </p>
                <p>
                  <strong>Saldo pendiente:</strong> {formatCurrency(pedido.saldo_pendiente)}
                </p>
                <p>
                  <strong>Productos:</strong> {pedido.productos_resumen}
                </p>
              </div>
            </div>

            <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
              <p className="font-semibold">Qué hará esta devolución</p>
              <div className="mt-2 space-y-1">
                <p>
                  • El producto seleccionado <strong>regresará al stock</strong>.
                </p>
                <p>
                  • Se generará un <strong>reembolso</strong> por el monto calculado.
                </p>
                <p>
                  • El pedido se ajustará solo sobre el <strong>producto que elijas</strong>.
                </p>
              </div>
            </div>

            <form
              action={registrarDevolucionAction}
              className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4"
            >
              <input type="hidden" name="pedido_id" value={pedido.pedido_id} />
              <input
                type="hidden"
                name="tipo_ajuste_financiero"
                value="reembolso"
              />

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-700">
                    Producto a devolver
                  </label>
                  <select
                    name="producto_id"
                    value={productoId}
                    onChange={(e) => {
                      setProductoId(e.target.value)
                      setCantidad('1')
                    }}
                    className="w-full rounded-xl border border-slate-300 px-4 py-3 text-sm text-slate-800 outline-none transition focus:border-blue-500"
                    required
                  >
                    {pedido.items.map((item) => (
                      <option key={item.producto_id} value={item.producto_id}>
                        {item.nombre} · Disponible: {item.cantidad_disponible}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-700">
                    Cantidad a devolver
                  </label>
                  <input
                    name="cantidad"
                    type="number"
                    min="1"
                    max={cantidadMaxima || 1}
                    step="1"
                    value={cantidad}
                    onChange={(e) => setCantidad(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-4 py-3 text-sm text-slate-800 outline-none transition focus:border-blue-500"
                    required
                  />
                  <p className="mt-1 text-xs text-slate-500">
                    Máximo disponible para este producto: {cantidadMaxima}
                  </p>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700">
                <div className="space-y-1">
                  <p>
                    <strong>Producto seleccionado:</strong>{' '}
                    {productoSeleccionado?.nombre || '-'}
                  </p>
                  <p>
                    <strong>Precio unitario:</strong>{' '}
                    {formatCurrency(
                      Number(productoSeleccionado?.precio_unitario ?? 0)
                    )}
                  </p>
                  <p>
                    <strong>Cantidad que regresará al stock:</strong>{' '}
                    {cantidadNumerica}
                  </p>
                  <p>
                    <strong>Monto estimado a reembolsar:</strong>{' '}
                    {formatCurrency(montoEstimado)}
                  </p>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  Motivo
                </label>
                <select
                  name="motivo"
                  defaultValue=""
                  className="w-full rounded-xl border border-slate-300 px-4 py-3 text-sm text-slate-800 outline-none transition focus:border-blue-500"
                  required
                >
                  <option value="" disabled>
                    Selecciona un motivo
                  </option>
                  <option value="Producto en mal estado">
                    Producto en mal estado
                  </option>
                  <option value="Error de entrega">Error de entrega</option>
                  <option value="Cliente se arrepintió">
                    Cliente se arrepintió
                  </option>
                  <option value="Producto incorrecto">Producto incorrecto</option>
                  <option value="Otro">Otro</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  Observaciones
                </label>
                <textarea
                  name="observaciones"
                  rows={3}
                  placeholder="Opcional"
                  className="w-full rounded-xl border border-slate-300 px-4 py-3 text-sm text-slate-800 outline-none transition focus:border-blue-500"
                />
              </div>

              <div className="rounded-xl border border-orange-200 bg-orange-50 p-4 text-sm text-orange-900">
                <p className="font-semibold">Confirmación visual</p>
                <div className="mt-2 space-y-1">
                  <p>
                    <strong>Stock:</strong> aumentará en {cantidadNumerica} unidad(es).
                  </p>
                  <p>
                    <strong>Dinero:</strong> se registrará un reembolso por{' '}
                    {formatCurrency(montoEstimado)}.
                  </p>
                </div>
              </div>

              <button
                type="submit"
                className="w-full rounded-xl bg-orange-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-orange-700"
              >
                Confirmar devolución
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  ) : null

  return (
    <>
      <button
        type="button"
        onClick={() => setAbierto(true)}
        className="rounded-lg bg-orange-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-orange-700"
      >
        Devolución
      </button>

      {mounted && modal ? createPortal(modal, document.body) : null}
    </>
  )
}