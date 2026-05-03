"use client";

import { useEffect, useRef, useState } from "react";

type ChatMessage = {
  role: "user" | "assistant";
  content: string;
};

const MENSAJE_INICIAL =
  "Hola 👋 Soy tu asistente del negocio. Puedes preguntarme sobre ventas, deudas, stock, clientes, productos y pedidos.";

const SUGERENCIAS = [
  {
    categoria: "📊 Ventas",
    items: [
      "¿Cuánto vendí hoy?",
      "¿Cuánto vendí esta semana?",
      "¿Cuánto he cobrado?",
    ],
  },
  {
    categoria: "💰 Deudas",
    items: [
      "¿Quién me debe?",
      "¿Cuánto me deben?",
      "¿Cuántos pedidos pendientes tengo?",
    ],
  },
  {
    categoria: "📦 Productos",
    items: [
      "¿Cuál es el producto más vendido?",
      "¿Qué producto está bajo en stock?",
      "¿Cuántos productos tengo?",
      "¿Cuáles son mis productos top?",
    ],
  },
  {
    categoria: "👥 Clientes",
    items: [
      "¿Quién es mi mejor cliente?",
      "¿Cuáles son mis clientes top?",
      "¿Cuántos clientes tengo?",
    ],
  },
  {
    categoria: "📈 General",
    items: [
      "Dame un resumen",
      "¿Cómo va el negocio?",
      "Ticket promedio",
      "Pagos eliminados hoy",
    ],
  },
];

export default function DashboardChatWidget({
  filtro,
}: {
  filtro: "todo" | "hoy" | "semana" | "mes";
}) {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: "assistant",
      content: MENSAJE_INICIAL,
    },
  ]);

  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, open]);

  function borrarChat() {
    setMessages([
      {
        role: "assistant",
        content: MENSAJE_INICIAL,
      },
    ]);
    setInput("");
    setLoading(false);
  }

  async function enviarTexto(textoManual?: string) {
    const texto = (textoManual ?? input).trim();
    if (!texto || loading) return;

    setMessages((prev) => [...prev, { role: "user", content: texto }]);
    setInput("");
    setLoading(true);

    try {
      const res = await fetch("/api/dashboard-chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          question: texto,
          filtro,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data?.error || "No se pudo responder la pregunta");
      }

      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content:
            data?.answer ||
            "No pude responder eso en este momento. Intenta con otra pregunta.",
        },
      ]);
    } catch (error) {
      const mensaje =
        error instanceof Error ? error.message : "Error inesperado";

      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: `Hubo un problema: ${mensaje}`,
        },
      ]);
    } finally {
      setLoading(false);
    }
  }

  async function enviarPregunta(e?: React.FormEvent) {
    e?.preventDefault();
    await enviarTexto();
  }

  return (
    <>
      {open && (
        <div className="fixed bottom-24 right-4 z-50 flex h-[560px] w-[380px] max-w-[calc(100vw-1rem)] flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl">
          <div className="flex items-center justify-between gap-2 border-b border-slate-200 bg-[#25D366] px-4 py-4 text-white">
            <div className="min-w-0">
              <p className="text-sm font-semibold">Asistente del negocio</p>
              <p className="text-xs text-white/90">
                Responde con datos del negocio actual
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={borrarChat}
                className="rounded-full bg-white/15 px-3 py-1 text-xs font-medium transition hover:bg-white/25"
                type="button"
              >
                Borrar chat
              </button>

              <button
                onClick={() => setOpen(false)}
                className="rounded-full bg-white/15 px-3 py-1 text-sm font-medium transition hover:bg-white/25"
                type="button"
              >
                Cerrar
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto bg-[#efeae2] px-3 py-4">
            <div className="mb-4 space-y-4">
              {SUGERENCIAS.map((grupo) => (
                <div key={grupo.categoria} className="space-y-2">
                  <p className="text-xs font-semibold text-slate-500">
                    {grupo.categoria}
                  </p>

                  <div className="grid grid-cols-1 gap-2">
                    {grupo.items.map((item) => (
                      <button
                        key={item}
                        type="button"
                        onClick={() => enviarTexto(item)}
                        disabled={loading}
                        className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-left text-sm leading-5 text-slate-700 shadow-sm transition hover:bg-slate-50 disabled:opacity-60"
                      >
                        {item}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            <div className="space-y-3">
              {messages.map((msg, index) => {
                const esUsuario = msg.role === "user";

                return (
                  <div
                    key={`${msg.role}-${index}`}
                    className={`flex ${esUsuario ? "justify-end" : "justify-start"}`}
                  >
                    <div
                      className={`max-w-[88%] whitespace-pre-line rounded-2xl px-4 py-3 text-sm leading-7 shadow-sm ${
                        esUsuario
                          ? "bg-[#dcf8c6] text-slate-800"
                          : "bg-white text-slate-800"
                      }`}
                    >
                      {msg.content}
                    </div>
                  </div>
                );
              })}

              {loading && (
                <div className="flex justify-start">
                  <div className="rounded-2xl bg-white px-4 py-3 text-sm text-slate-500 shadow-sm">
                    Pensando...
                  </div>
                </div>
              )}

              <div ref={endRef} />
            </div>
          </div>

          <form
            onSubmit={enviarPregunta}
            className="border-t border-slate-200 bg-white p-3"
          >
            <div className="flex items-center gap-2">
              <input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                type="text"
                placeholder="Escribe tu pregunta..."
                className="flex-1 rounded-full border border-slate-300 px-4 py-3 text-sm text-slate-800 outline-none transition focus:border-[#25D366]"
              />

              <button
                type="submit"
                disabled={loading || !input.trim()}
                className="rounded-full bg-[#25D366] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#1ebe5d] disabled:cursor-not-allowed disabled:opacity-60"
              >
                Enviar
              </button>
            </div>
          </form>
        </div>
      )}

      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="fixed bottom-5 right-4 z-50 flex h-16 w-16 items-center justify-center rounded-full bg-[#25D366] text-white shadow-2xl transition hover:scale-105 hover:bg-[#1ebe5d]"
        aria-label="Abrir asistente"
        title="Abrir asistente"
      >
        <span className="text-2xl">💬</span>
      </button>
    </>
  );
}