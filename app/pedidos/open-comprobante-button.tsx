'use client'

type Props = {
  pedidoId: number
  className?: string
  label?: string
}

export default function OpenComprobanteButton({
  pedidoId,
  className = '',
  label = 'Ver comprobante del pedido',
}: Props) {
  function abrirComprobante() {
    const url = `/pedidos/${pedidoId}/comprobante`
    const nuevaPestana = window.open(url, '_blank')

    if (!nuevaPestana) {
      window.location.href = url
    }
  }

  return (
    <button
      type="button"
      onClick={abrirComprobante}
      className={
        className ||
        'rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-blue-700'
      }
    >
      {label}
    </button>
  )
}