'use client'

import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'

type Props = {
  puedeGestionar: boolean
  actualizarPagoAction: (formData: FormData) => Promise<void>
  eliminarPagoAction: (formData: FormData) => Promise<void>
  registrarDevolucionAction?: (formData: FormData) => Promise<void>
  pago: {
    id: number
    pedido_id: number
    cliente_nombre: string
    monto: number
    metodo_pago: string
    observaciones: string | null
    total_pedido: number
    fecha_pedido: string | null
    producto_nombre: string
  }
}

function formatCurrency(value: number) {
  return new Intl.NumberFormat('es-GT', {
    style: 'currency',
    currency: 'GTQ',
    minimumFractionDigits: 2,
  }).format(value || 0)
}

function formatDate(value: string | null) {
  if (!value) return 'Sin fecha'

  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value

  return date.toLocaleDateString('es-GT', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  })
}

export default function ManagePagoModal({
  puedeGestionar,
  actualizarPagoAction,
  eliminarPagoAction,
  pago,
}: Props) {
  const [open, setOpen] = useState(false)
  const [mounted, setMounted] = useState(false)

  const esMovimientoAutomatico = pago.monto < 0 || pago.metodo_pago === 'Reembolso'
  const puedeEliminar = puedeGestionar && pago.monto > 0 && !esMovimientoAutomatico
  const puedeEditar = puedeGestionar && !esMovimientoAutomatico

  useEffect(() => {
    setMounted(true)
  }, [])

  useEffect(() => {
    if (!open) return

    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false)
      }
    }

    window.addEventListener('keydown', handleKeyDown)

    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [open])

  const modalContent =
    open && mounted
      ? createPortal(
          <div className="fixed inset-0 z-[9999]">
            <button
              type="button"
              aria-label="Cerrar modal"
              onClick={() => setOpen(false)}
              className="absolute inset-0 bg-black/55"
            />

            <div className="absolute inset-0 flex items-end justify-center sm:items-center">
              <div className="relative flex h-auto max-h-[90dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:mx-4 sm:max-h-[88vh] sm:rounded-2xl">
                <div className="flex items-center justify-center border-b border-slate-100 px-4 py-3 sm:hidden">
                  <div className="h-1.5 w-14 rounded-full bg-slate-300" />
                </div>

                <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-4 py-4 sm:px-5">
                  <div className="min-w-0">
                    <h2 className="truncate text-lg font-bold text-slate-900">
                      Gestionar pago #{pago.id}
                    </h2>
                    <p className="mt-1 text-sm text-slate-500">
                      Pedido #{pago.pedido_id} · {pago.cliente_nombre}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    className="shrink-0 rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-100"
                  >
                    Cerrar
                  </button>
                </div>

                <div className="overflow-y-auto px-4 py-4 sm:px-5 sm:py-5">
                  <div className="rounded-xl border border-slate-200 bg-white p-4">
                    <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
                      Resumen
                    </p>

                    <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-3">
                        <p className="text-xs text-slate-500">Cliente</p>
                        <p className="mt-1 break-words text-sm font-semibold text-slate-900">
                          {pago.cliente_nombre}
                        </p>
                      </div>

                      <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-3">
                        <p className="text-xs text-slate-500">Producto</p>
                        <p className="mt-1 break-words text-sm font-semibold text-slate-900">
                          {pago.producto_nombre || 'Producto no identificado'}
                        </p>
                      </div>

                      <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-3">
                        <p className="text-xs text-slate-500">Monto del pago</p>
                        <p className="mt-1 text-sm font-semibold text-slate-900">
                          {formatCurrency(pago.monto)}
                        </p>
                      </div>

                      <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-3">
                        <p className="text-xs text-slate-500">Total del pedido</p>
                        <p className="mt-1 text-sm font-semibold text-slate-900">
                          {formatCurrency(pago.total_pedido)}
                        </p>
                      </div>

                      <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-3">
                        <p className="text-xs text-slate-500">Método de pago</p>
                        <p className="mt-1 text-sm font-semibold text-slate-900">
                          {pago.metodo_pago}
                        </p>
                      </div>

                      <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-3">
                        <p className="text-xs text-slate-500">Fecha del pedido</p>
                        <p className="mt-1 text-sm font-semibold text-slate-900">
                          {formatDate(pago.fecha_pedido)}
                        </p>
                      </div>
                    </div>

                    {pago.observaciones && (
                      <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 px-3 py-3">
                        <p className="text-xs text-slate-500">Observaciones actuales</p>
                        <p className="mt-1 break-words text-sm text-slate-800">
                          {pago.observaciones}
                        </p>
                      </div>
                    )}
                  </div>

                  {!puedeGestionar && (
                    <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4">
                      <p className="text-sm font-medium text-amber-800">
                        No tienes permisos para editar o eliminar este pago.
                      </p>
                    </div>
                  )}

                  {esMovimientoAutomatico && (
                    <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
                      <p className="text-sm font-medium text-slate-700">
                        Este pago es un movimiento automático y no puede editarse ni eliminarse desde esta ventana.
                      </p>
                    </div>
                  )}

                  <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
                    <h3 className="text-lg font-bold text-emerald-900">
                      Editar pago
                    </h3>
                    <p className="mt-1 text-sm text-emerald-800">
                      Usa esta sección solo para corregir monto, método de pago u observaciones.
                    </p>

                    <form action={actualizarPagoAction} className="mt-4 space-y-4">
                      <input type="hidden" name="id" value={pago.id} />

                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div>
                          <label className="mb-1 block text-sm font-medium text-slate-800">
                            Monto
                          </label>
                          <input
                            name="monto"
                            type="number"
                            step="0.01"
                            min="0.01"
                            defaultValue={pago.monto}
                            className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
                            required
                            disabled={!puedeEditar}
                          />
                        </div>

                        <div>
                          <label className="mb-1 block text-sm font-medium text-slate-800">
                            Método de pago
                          </label>
                          <select
                            name="metodo_pago"
                            defaultValue={pago.metodo_pago}
                            className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
                            required
                            disabled={!puedeEditar}
                          >
                            <option value="Efectivo">Efectivo</option>
                            <option value="Transferencia">Transferencia</option>
                            <option value="Depósito">Depósito</option>
                            <option value="Tarjeta">Tarjeta</option>
                          </select>
                        </div>
                      </div>

                      <div>
                        <label className="mb-1 block text-sm font-medium text-slate-800">
                          Observaciones
                        </label>
                        <input
                          name="observaciones"
                          defaultValue={pago.observaciones || ''}
                          placeholder="Ejemplo: pago corregido por error de captura"
                          className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
                          disabled={!puedeEditar}
                        />
                      </div>

                      <button
                        type="submit"
                        disabled={!puedeEditar}
                        className="h-11 w-full rounded-lg bg-emerald-600 px-4 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        Guardar cambios
                      </button>
                    </form>
                  </div>

                  {puedeEliminar && (
                    <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-4">
                      <h3 className="text-lg font-bold text-red-900">
                        Eliminar pago
                      </h3>
                      <p className="mt-1 text-sm text-red-800">
                        Usa esto solo si el pago fue ingresado por error. Eliminar pago no devuelve producto.
                      </p>

                      <form action={eliminarPagoAction} className="mt-4 space-y-4">
                        <input type="hidden" name="id" value={pago.id} />

                        <div>
                          <label className="mb-1 block text-sm font-medium text-slate-800">
                            Motivo de eliminación
                          </label>
                          <select
                            name="motivo_eliminacion"
                            className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm outline-none transition focus:border-red-500 focus:ring-2 focus:ring-red-100"
                            required
                            defaultValue=""
                          >
                            <option value="" disabled>
                              Selecciona motivo
                            </option>
                            <option value="Pago duplicado">Pago duplicado</option>
                            <option value="Error de monto">Error de monto</option>
                            <option value="Pedido incorrecto">Pedido incorrecto</option>
                          </select>
                        </div>

                        <div>
                          <label className="mb-1 block text-sm font-medium text-slate-800">
                            Detalle adicional
                          </label>
                          <input
                            name="detalle_motivo_eliminacion"
                            placeholder="Opcional"
                            className="h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm outline-none transition focus:border-red-500 focus:ring-2 focus:ring-red-100"
                          />
                        </div>

                        <button
                          type="submit"
                          className="h-11 w-full rounded-lg bg-red-600 px-4 text-sm font-semibold text-white transition hover:bg-red-700"
                        >
                          Eliminar pago
                        </button>
                      </form>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>,
          document.body
        )
      : null

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white transition hover:bg-slate-700"
      >
        Gestionar pago
      </button>

      {modalContent}
    </>
  )
}