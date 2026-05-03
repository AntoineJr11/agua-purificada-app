'use client'

export default function ConfirmDeleteNegocioButton() {
  return (
    <button
      type="submit"
      onClick={(e) => {
        if (
          !confirm(
            '¿Estás seguro de eliminar este negocio?\n\nSolo se eliminará si no tiene información relacionada. Si ya tiene admins, clientes, productos, pedidos o pagos, el sistema lo bloqueará.'
          )
        ) {
          e.preventDefault()
        }
      }}
      className="rounded-xl bg-red-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-red-700"
    >
      Eliminar negocio
    </button>
  )
}