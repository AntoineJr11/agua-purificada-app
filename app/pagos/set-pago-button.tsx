'use client'

type Props = {
  pedidoId: number
  saldo: number
}

export default function SetPagoButton({ pedidoId, saldo }: Props) {
  const handleClick = () => {
    const select = document.querySelector(
      'select[name="pedido_id"]'
    ) as HTMLSelectElement | null

    const monto = document.querySelector(
      'input[name="monto"]'
    ) as HTMLInputElement | null

    const origen = document.querySelector(
      'input[name="origen_pago"]'
    ) as HTMLInputElement | null

    if (select) select.value = String(pedidoId)
    if (monto) monto.value = String(Number(saldo).toFixed(2))
    if (origen) {
      origen.value = `Atajo de saldo pendiente del pedido #${pedidoId}`
    }

    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      title="Usa este botón para cargar automáticamente el saldo pendiente del pedido en el formulario de pago."
      className="rounded-lg bg-green-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-green-700"
    >
      Usar este pago
    </button>
  )
}
