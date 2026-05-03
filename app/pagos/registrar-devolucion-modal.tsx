"use client";

import { useEffect, useState } from "react";

type Props = {
  puedeGestionar: boolean;
  registrarDevolucionAction: (formData: FormData) => Promise<void>;
  pago: {
    id: number;
    pedido_id: number;
    cliente_nombre: string;
    producto_nombre: string;
    monto: number;
  };
};

export default function RegistrarDevolucionModal({
  puedeGestionar,
  registrarDevolucionAction,
  pago,
}: Props) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;

    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
      }
    };

    window.addEventListener("keydown", onKeyDown);

    return () => {
      document.body.style.overflow = originalOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  if (!puedeGestionar || pago.monto <= 0) {
    return null;
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="rounded-lg bg-orange-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-orange-700"
      >
        Devolución
      </button>

      {open && (
        <div className="fixed inset-0 z-[100]">
          <button
            type="button"
            aria-label="Cerrar modal"
            onClick={() => setOpen(false)}
            className="absolute inset-0 bg-black/50"
          />

          <div className="absolute inset-x-0 bottom-0 top-0 flex items-center justify-center p-3 sm:p-4">
            <div className="relative flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
              <div className="border-b border-slate-200 px-4 py-4 sm:px-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="truncate text-base font-bold text-slate-900 sm:text-lg">
                      Registrar devolución
                    </h2>
                    <p className="mt-1 text-xs text-slate-500 sm:text-sm">
                      Pedido #{pago.pedido_id} · {pago.cliente_nombre}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    className="shrink-0 rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 sm:text-sm"
                  >
                    Cerrar
                  </button>
                </div>
              </div>

              <div className="overflow-y-auto px-4 py-4 sm:px-5 sm:py-5">
                <div className="rounded-2xl border border-orange-200 bg-orange-50 p-4">
                  <p className="text-sm text-orange-800">
                    Usa esta sección cuando regresan producto y también hay que ajustar dinero.
                    Esto no es lo mismo que eliminar pago.
                  </p>

                  <div className="mt-3 rounded-xl bg-white p-3">
                    <p className="text-xs text-slate-500">Producto del pedido</p>
                    <p className="mt-1 text-sm font-semibold text-slate-900 break-words">
                      {pago.producto_nombre || "Producto no identificado"}
                    </p>
                  </div>

                  <form action={registrarDevolucionAction} className="mt-4 space-y-4">
                    <input type="hidden" name="pedido_id" value={pago.pedido_id} />

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-sm font-medium text-slate-800">
                          ID del producto
                        </label>
                        <input
                          name="producto_id"
                          placeholder="Ejemplo: 1"
                          className="h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm outline-none transition focus:border-orange-500 focus:ring-2 focus:ring-orange-100"
                          required
                        />
                      </div>

                      <div>
                        <label className="mb-1 block text-sm font-medium text-slate-800">
                          Cantidad a devolver
                        </label>
                        <input
                          name="cantidad"
                          type="number"
                          min="1"
                          step="1"
                          placeholder="Ejemplo: 1"
                          className="h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm outline-none transition focus:border-orange-500 focus:ring-2 focus:ring-orange-100"
                          required
                        />
                      </div>
                    </div>

                    <div>
                      <label className="mb-1 block text-sm font-medium text-slate-800">
                        Tipo de ajuste financiero
                      </label>
                      <select
                        name="tipo_ajuste_financiero"
                        className="h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm outline-none transition focus:border-orange-500 focus:ring-2 focus:ring-orange-100"
                        required
                      >
                        <option value="reembolso">Reembolso</option>
                        <option value="saldo_favor">Saldo a favor</option>
                        <option value="ajuste_deuda">Ajuste de deuda</option>
                      </select>
                    </div>

                    <div>
                      <label className="mb-1 block text-sm font-medium text-slate-800">
                        Motivo
                      </label>
                      <input
                        name="motivo"
                        placeholder="Ejemplo: producto dañado, error en entrega, devolución parcial"
                        className="h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm outline-none transition focus:border-orange-500 focus:ring-2 focus:ring-orange-100"
                        required
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-sm font-medium text-slate-800">
                        Observaciones
                      </label>
                      <input
                        name="observaciones"
                        placeholder="Opcional"
                        className="h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm outline-none transition focus:border-orange-500 focus:ring-2 focus:ring-orange-100"
                      />
                    </div>

                    <div className="rounded-xl border border-orange-200 bg-white p-3">
                      <p className="text-xs font-semibold uppercase tracking-wide text-orange-700">
                        Importante
                      </p>
                      <p className="mt-1 text-sm text-orange-900">
                        Por ahora sigue manual el <strong>producto_id</strong> para no romper tu lógica actual.
                        Después lo cambiamos por selector real.
                      </p>
                    </div>

                    <button
                      type="submit"
                      className="h-11 w-full rounded-xl bg-orange-600 px-4 text-sm font-semibold text-white transition hover:bg-orange-700"
                    >
                      Registrar devolución
                    </button>
                  </form>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}