'use client'

export default function ConfirmDeletePagoButton() {
  return (
    <button
      type="submit"
      onClick={(e) => {
        const form = e.currentTarget.closest('form')
        const motivo = form?.querySelector(
          'select[name="motivo_eliminacion"]'
        ) as HTMLSelectElement | null

        if (!motivo || !motivo.value) {
          e.preventDefault()
          alert('Debes seleccionar un motivo para eliminar el pago.')
          return
        }

        if (
          !confirm(
            '¿Seguro que deseas eliminar este pago?\n\nEsto solo corrige el dinero y NO devuelve stock.\nUsa esta acción únicamente si el cobro fue incorrecto o no debía existir.'
          )
        ) {
          e.preventDefault()
        }
      }}
      className="rounded-lg bg-red-500 px-3 py-2 text-xs font-semibold text-white transition hover:bg-red-600"
    >
      Eliminar pago
    </button>
  )
}
