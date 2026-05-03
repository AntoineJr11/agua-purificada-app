import Image from 'next/image'
import { createClient } from '@/lib/supabase-server'
import { requireNegocioOperativo } from '@/lib/tenant'
import PrintButton from './print-button'
import CloseWindowButton from './close-window-button'

type ProductoDetalle = {
  nombre: string
} | null

type DetallePedido = {
  cantidad: number
  precio_unitario: number
  subtotal: number
  productos: ProductoDetalle | ProductoDetalle[]
}

type Pago = {
  monto: number | string | null
  metodo_pago?: string | null
  observaciones?: string | null
  created_at?: string | null
}

function obtenerNombreProducto(productos: ProductoDetalle | ProductoDetalle[]) {
  if (Array.isArray(productos)) {
    return productos[0]?.nombre ?? 'Producto'
  }

  return productos?.nombre ?? 'Producto'
}

function formatCurrency(value: number) {
  return `Q ${Number(value || 0).toFixed(2)}`
}

function formatDateTime(value: string | null | undefined) {
  if (!value) return '-'

  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '-'

  return new Intl.DateTimeFormat('es-GT', {
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(date)
}

export default async function ComprobantePage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  const pedidoId = Number(id)

  const supabase = await createClient()
  const { negocioId, negocio } = await requireNegocioOperativo()

  const negocioConLogo = negocio as (typeof negocio & {
    logo_url?: string | null
  }) | null

  if (!pedidoId || Number.isNaN(pedidoId)) {
    return <div className="p-4 text-red-600">ID inválido</div>
  }

  const { data: pedido, error: pedidoError } = await supabase
    .from('pedidos')
    .select('*')
    .eq('negocio_id', negocioId)
    .eq('id', pedidoId)
    .single()

  if (pedidoError || !pedido) {
    return <div className="p-4 text-red-600">Pedido no encontrado</div>
  }

  const { data: cliente } = await supabase
    .from('clientes')
    .select('*')
    .eq('id', pedido.cliente_id)
    .eq('negocio_id', negocioId)
    .single()

  const { data: detallesData } = await supabase
    .from('pedido_detalle')
    .select(
      `
      cantidad,
      precio_unitario,
      subtotal,
      productos(nombre)
    `
    )
    .eq('pedido_id', pedidoId)
    .eq('negocio_id', negocioId)

  const detalles = (detallesData ?? []) as unknown as DetallePedido[]

  const { data: pagosData } = await supabase
    .from('pagos')
    .select('monto, metodo_pago, observaciones, created_at')
    .eq('pedido_id', pedidoId)
    .eq('negocio_id', negocioId)
    .eq('eliminado', false)
    .order('id', { ascending: true })

  const pagos = (pagosData ?? []) as Pago[]

  const movimientos = pagos.map((p) => {
    const monto = Number(p.monto ?? 0)
    const esReembolso = monto < 0

    return {
      monto,
      metodo_pago: p.metodo_pago ?? (esReembolso ? 'Reembolso' : 'Pago'),
      observaciones: p.observaciones ?? null,
      created_at: p.created_at ?? null,
      esReembolso,
    }
  })

  const pagosPositivos = movimientos.filter((m) => m.monto > 0)
  const reembolsos = movimientos.filter((m) => m.monto < 0)

  const totalPagado = pagosPositivos.reduce((acc, m) => acc + m.monto, 0)
  const totalReembolsado = reembolsos.reduce(
    (acc, m) => acc + Math.abs(m.monto),
    0
  )

  const totalFinal = totalPagado - totalReembolsado
  const totalPedido = Number(pedido.total ?? 0)
  const saldoPendiente = Math.max(totalPedido - totalFinal, 0)

  const estado =
    totalPedido <= 0 && totalReembolsado > 0
      ? 'Devuelto'
      : totalFinal >= totalPedido && totalPedido > 0
        ? 'Pagado'
        : totalFinal > 0
          ? 'Abonado'
          : 'Pendiente'

  const estadoClasses =
    estado === 'Pagado'
      ? 'border-green-200 bg-green-50 text-green-700'
      : estado === 'Abonado'
        ? 'border-yellow-200 bg-yellow-50 text-yellow-700'
        : estado === 'Devuelto'
          ? 'border-slate-300 bg-slate-100 text-slate-700'
          : 'border-red-200 bg-red-50 text-red-700'

  const fechaFormateada = formatDateTime(pedido.created_at)

  return (
    <div className="print-root min-h-screen bg-slate-100 p-2 sm:p-4 print:bg-white print:p-0">
      <style>
        {`
          @page {
            size: auto;
            margin: 8mm;
          }

          @media print {
            html, body {
              background: #ffffff !important;
            }

            .print-root {
              min-height: auto !important;
              padding: 0 !important;
              background: #ffffff !important;
            }

            .print-sheet {
              max-width: 100% !important;
              margin: 0 !important;
            }

            .print-card {
              border-radius: 0 !important;
              box-shadow: none !important;
              border: 1px solid #cbd5e1 !important;
            }

            .print-hide {
              display: none !important;
            }

            .print-avoid-break {
              break-inside: avoid;
              page-break-inside: avoid;
            }

            .print-xs {
              font-size: 11px !important;
              line-height: 1.25 !important;
            }

            .print-sm {
              font-size: 12px !important;
              line-height: 1.3 !important;
            }

            .print-md {
              font-size: 14px !important;
              line-height: 1.3 !important;
            }

            .print-table {
              display: block !important;
            }

            .print-mobile {
              display: none !important;
            }
          }
        `}
      </style>

      <div className="print-sheet mx-auto max-w-4xl">
        <div
          className={`mb-2 rounded-xl border px-3 py-2 text-center ${estadoClasses} print:mb-2`}
        >
          <p className="text-xs font-bold sm:text-sm print-sm">
            Estado del pedido: {estado}
          </p>

          {totalReembolsado > 0 && (
            <p className="mt-0.5 text-[11px] font-semibold sm:text-xs print-xs">
              Ajustado con reembolso(s)
            </p>
          )}

          {saldoPendiente > 0 && (
            <p className="mt-0.5 text-[11px] sm:text-xs print-xs">
              Saldo pendiente: {formatCurrency(saldoPendiente)}
            </p>
          )}
        </div>

        <div className="print-card overflow-hidden rounded-xl border border-slate-300 bg-white shadow-sm">
          <div className="border-b border-slate-300 px-3 py-3 sm:px-5 sm:py-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 print-xs">
                  Comprobante del pedido
                </p>

                <div className="mt-1 flex items-center gap-3">
                  {negocioConLogo?.logo_url ? (
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-white sm:h-14 sm:w-14">
                      <Image
                        src={negocioConLogo.logo_url}
                        alt={`Logo de ${negocioConLogo?.nombre || 'negocio'}`}
                        width={56}
                        height={56}
                        className="h-full w-full object-cover"
                        unoptimized
                      />
                    </div>
                  ) : null}

                  <div className="min-w-0">
                    <h1 className="break-words text-lg font-bold text-slate-900 sm:text-2xl print-md">
                      {negocio?.nombre || 'Mi Negocio'}
                    </h1>
                    <p className="mt-1 text-xs text-slate-500 sm:text-sm print-xs">
                      Resumen de venta, pagos, reembolsos y saldo del pedido.
                    </p>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs sm:text-sm print-xs">
                <span className="text-slate-500">Pedido</span>
                <span className="text-right font-semibold text-slate-900">
                  #{pedido.id}
                </span>

                <span className="text-slate-500">Fecha</span>
                <span className="text-right text-slate-900">
                  {fechaFormateada}
                </span>

                <span className="text-slate-500">Estado</span>
                <span className="text-right font-medium text-slate-900">
                  {estado}
                </span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 border-b border-slate-300 px-3 py-3 sm:px-5 sm:py-4 lg:grid-cols-[1.2fr_.8fr]">
            <div className="print-avoid-break rounded-lg border border-slate-200 bg-slate-50 p-3">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 print-xs">
                Cliente
              </p>

              <div className="mt-2 space-y-1 text-xs sm:text-sm print-xs">
                <p className="text-base font-bold text-slate-900 sm:text-lg print-sm">
                  {cliente?.nombre || 'Consumidor Final'}
                </p>
                <p className="text-slate-700">Tel: {cliente?.telefono || '-'}</p>
                <p className="text-slate-700">NIT: {cliente?.nit || '-'}</p>
              </div>
            </div>

            <div className="print-avoid-break rounded-lg border border-slate-200 bg-slate-50 p-3">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 print-xs">
                Resumen financiero
              </p>

              <div className="mt-2 space-y-1.5 text-xs sm:text-sm print-xs">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-slate-600">Pagos</span>
                  <span className="font-semibold text-green-600">
                    + {formatCurrency(totalPagado)}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-3">
                  <span className="text-slate-600">Reembolsos</span>
                  <span className="font-semibold text-red-600">
                    - {formatCurrency(totalReembolsado)}
                  </span>
                </div>

                <div className="border-t border-slate-200 pt-2">
                  <div className="flex items-center justify-between gap-3 font-bold text-slate-900">
                    <span>Total final</span>
                    <span>{formatCurrency(totalFinal)}</span>
                  </div>
                </div>

                {saldoPendiente > 0 && (
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-slate-600">Saldo pendiente</span>
                    <span className="font-semibold text-amber-600">
                      {formatCurrency(saldoPendiente)}
                    </span>
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="border-b border-slate-300 px-3 py-3 sm:px-5 sm:py-4">
            <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 print-xs">
                Movimientos del pedido
              </p>

              <p className="text-[11px] text-slate-500 print-xs">
                Aquí se muestran pagos y reembolsos registrados.
              </p>
            </div>

            <div className="mt-2 space-y-2">
              {movimientos.length > 0 ? (
                movimientos.map((mov, i) => (
                  <div
                    key={i}
                    className="print-avoid-break rounded-lg border border-slate-200 bg-slate-50 p-3"
                  >
                    <div className="flex flex-col gap-1.5 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-900 sm:text-sm print-sm">
                          {mov.esReembolso ? 'Reembolso' : 'Pago'}
                        </p>
                        <p className="text-[11px] text-slate-500 print-xs">
                          Método: {mov.metodo_pago || '-'}
                        </p>
                        <p className="text-[11px] text-slate-500 print-xs">
                          Fecha: {formatDateTime(mov.created_at)}
                        </p>
                        {mov.observaciones && (
                          <p className="mt-0.5 break-words text-[11px] text-slate-600 print-xs">
                            {mov.observaciones}
                          </p>
                        )}
                      </div>

                      <div className="text-left sm:text-right">
                        <p
                          className={`text-sm font-bold sm:text-base print-sm ${
                            mov.esReembolso ? 'text-red-600' : 'text-green-600'
                          }`}
                        >
                          {mov.esReembolso ? '- ' : '+ '}
                          {formatCurrency(Math.abs(mov.monto))}
                        </p>
                      </div>
                    </div>
                  </div>
                ))
              ) : (
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-500 print-xs">
                  No hay movimientos registrados.
                </div>
              )}
            </div>
          </div>

          <div className="px-3 py-3 sm:px-5 sm:py-4">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 print-xs">
              Detalle del pedido
            </p>

            <div className="print-table mt-2 hidden md:block">
              <div className="overflow-x-auto rounded-lg border border-slate-200">
                <table className="min-w-full text-sm print-xs">
                  <thead className="bg-slate-50">
                    <tr className="text-left text-slate-500">
                      <th className="px-3 py-2.5 font-semibold">Producto</th>
                      <th className="px-3 py-2.5 font-semibold">Cantidad</th>
                      <th className="px-3 py-2.5 font-semibold">Precio</th>
                      <th className="px-3 py-2.5 text-right font-semibold">
                        Subtotal
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {detalles.length > 0 ? (
                      detalles.map((d, i) => (
                        <tr
                          key={i}
                          className="print-avoid-break border-t border-slate-100"
                        >
                          <td className="px-3 py-2.5 text-slate-900">
                            {obtenerNombreProducto(d.productos)}
                          </td>
                          <td className="px-3 py-2.5 text-slate-700">
                            {d.cantidad}
                          </td>
                          <td className="px-3 py-2.5 text-slate-700">
                            {formatCurrency(Number(d.precio_unitario))}
                          </td>
                          <td className="px-3 py-2.5 text-right font-semibold text-slate-900">
                            {formatCurrency(Number(d.subtotal))}
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td
                          colSpan={4}
                          className="px-3 py-3 text-center text-slate-500"
                        >
                          No hay detalle de productos.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="print-mobile mt-2 space-y-2 md:hidden">
              {detalles.length > 0 ? (
                detalles.map((d, i) => (
                  <div
                    key={i}
                    className="print-avoid-break rounded-lg border border-slate-200 bg-slate-50 p-3"
                  >
                    <p className="text-sm font-bold text-slate-900 print-sm">
                      {obtenerNombreProducto(d.productos)}
                    </p>

                    <div className="mt-2 grid grid-cols-2 gap-2 text-xs print-xs">
                      <div>
                        <p className="text-slate-500">Cantidad</p>
                        <p className="mt-0.5 font-semibold text-slate-900">
                          {d.cantidad}
                        </p>
                      </div>

                      <div>
                        <p className="text-slate-500">Precio</p>
                        <p className="mt-0.5 font-semibold text-slate-900">
                          {formatCurrency(Number(d.precio_unitario))}
                        </p>
                      </div>

                      <div className="col-span-2">
                        <p className="text-slate-500">Subtotal</p>
                        <p className="mt-0.5 font-bold text-slate-900">
                          {formatCurrency(Number(d.subtotal))}
                        </p>
                      </div>
                    </div>
                  </div>
                ))
              ) : (
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-500 print-xs">
                  No hay detalle de productos.
                </div>
              )}
            </div>
          </div>

          <div className="border-t border-slate-300 px-3 py-3 sm:px-5 sm:py-4">
            <div className="flex justify-end">
              <div className="print-avoid-break w-full max-w-xs rounded-lg border border-slate-200 bg-slate-50 p-3 text-right sm:max-w-sm">
                <div className="space-y-1.5 text-xs sm:text-sm print-xs">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-slate-500">Total del pedido</span>
                    <span className="font-semibold text-slate-900">
                      {formatCurrency(totalPedido)}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-3">
                    <span className="text-slate-500">Total pagado</span>
                    <span className="font-semibold text-green-600">
                      + {formatCurrency(totalPagado)}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-3">
                    <span className="text-slate-500">Total reembolsado</span>
                    <span className="font-semibold text-red-600">
                      - {formatCurrency(totalReembolsado)}
                    </span>
                  </div>

                  <div className="border-t border-slate-200 pt-2">
                    <div className="flex items-center justify-between gap-3">
                      <span className="font-bold text-slate-900 print-sm">
                        Total final
                      </span>
                      <span className="text-lg font-bold text-slate-900 sm:text-2xl print-md">
                        {formatCurrency(totalFinal)}
                      </span>
                    </div>
                  </div>

                  {saldoPendiente > 0 && (
                    <div className="flex items-center justify-between gap-3 border-t border-slate-200 pt-2">
                      <span className="font-medium text-amber-700">
                        Saldo pendiente
                      </span>
                      <span className="font-bold text-amber-700">
                        {formatCurrency(saldoPendiente)}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          <div className="print-hide border-t border-slate-300 px-3 py-3 sm:px-5 sm:py-4">
            <div className="flex flex-col gap-2 sm:flex-row">
              <PrintButton />
              <CloseWindowButton />
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}