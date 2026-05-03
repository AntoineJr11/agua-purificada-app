'use client'

type Props = {
  pedidoId: number
  className?: string
  label?: string
}

export default function EditPedidoButton({
  pedidoId,
  className = '',
  label = 'Editar pedido',
}: Props) {
  function editarPedido() {
    window.location.href = `/pedidos?editar=${pedidoId}`
  }

  return (
    <button
      type="button"
      onClick={editarPedido}
      className={
        className ||
        'rounded-lg bg-yellow-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-yellow-700'
      }
    >
      {label}
    </button>
  )
}