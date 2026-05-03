'use client'

export default function CloseWindowButton() {
  function volverAlSistema() {
    window.location.href = '/pagos'
  }

  function handleClose() {
    const fueAbiertoDesdeOtraVentana =
      typeof window.opener !== 'undefined' &&
      window.opener !== null &&
      !window.opener.closed

    if (fueAbiertoDesdeOtraVentana) {
      try {
        window.close()

        window.setTimeout(() => {
          if (!window.closed) {
            volverAlSistema()
          }
        }, 150)

        return
      } catch {
        volverAlSistema()
        return
      }
    }

    if (window.history.length > 1) {
      window.history.back()
      return
    }

    volverAlSistema()
  }

  return (
    <button
      type="button"
      onClick={handleClose}
      className="inline-flex h-11 w-full items-center justify-center rounded-xl bg-slate-200 px-4 text-sm font-semibold text-slate-700 transition hover:bg-slate-300 sm:h-auto sm:w-auto sm:py-3"
    >
      Volver al sistema
    </button>
  )
}