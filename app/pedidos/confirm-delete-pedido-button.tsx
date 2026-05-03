'use client'

export default function ConfirmDeletePedidoButton() {
  return (
    <button
      type="submit"
      onClick={(e) => {
        if (
          !confirm(
            '¿Seguro que deseas eliminar este pedido?\n\nEsta acción sí devuelve stock.\nSolo úsala si toda la venta fue un error.'
          )
        ) {
          e.preventDefault()
        }
      }}
      className="rounded-lg bg-red-500 px-3 py-2 text-xs font-semibold text-white transition hover:bg-red-600"
    >
      Eliminar pedido
    </button>
  )
}