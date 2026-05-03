"use client";

import { useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { supabaseBrowser } from "@/lib/supabase-browser";

function LoginHamsterOverlay() {
  return (
    <div className="ac-hamster-overlay">
      <div className="ac-wheel-and-hamster" role="img" aria-label="Ingresando">
        <div className="ac-wheel" />

        <div className="ac-hamster">
          <div className="ac-hamster__body">
            <div className="ac-hamster__head">
              <div className="ac-hamster__ear" />
              <div className="ac-hamster__eye" />
              <div className="ac-hamster__nose" />
            </div>

            <div className="ac-hamster__limb ac-hamster__limb--fr" />
            <div className="ac-hamster__limb ac-hamster__limb--fl" />
            <div className="ac-hamster__limb ac-hamster__limb--br" />
            <div className="ac-hamster__limb ac-hamster__limb--bl" />
            <div className="ac-hamster__tail" />
          </div>
        </div>

        <div className="ac-spoke" />
      </div>
    </div>
  );
}

export default function LoginPage() {
  const router = useRouter();
  const supabase = supabaseBrowser;
  const searchParams = useSearchParams();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const mensajeDesdeUrl = useMemo(() => {
    const errorUrl = searchParams.get("error");
    if (errorUrl === "usuario_inactivo") {
      return "Tu cuenta está deshabilitada. Contacta al administrador.";
    }
    return "";
  }, [searchParams]);

  async function handleLogin(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (loading) return;

    setLoading(true);
    setError("");

    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error) {
      setError("Correo o contraseña incorrectos.");
      setPassword("");
      setShowPassword(false);
      setLoading(false);
      return;
    }

    router.push("/dashboard");
    router.refresh();
  }

  return (
    <>
      {loading && <LoginHamsterOverlay />}

      <main className="login-animated-bg relative min-h-screen overflow-hidden">
        <div className="login-grid absolute inset-0" />

        <div className="login-blob login-blob-1" />
        <div className="login-blob login-blob-2" />
        <div className="login-blob login-blob-3" />
        <div className="login-blob login-blob-4" />
        <div className="login-center-glow" />

        <div className="login-particles">
          <span />
          <span />
          <span />
          <span />
          <span />
          <span />
        </div>

        <div className="relative z-10 flex min-h-screen items-center justify-center px-4 py-10">
          <div className="grid w-full max-w-6xl grid-cols-1 gap-8 lg:grid-cols-[1.05fr_0.95fr] lg:items-center">
            <div className="hidden lg:block">
              <div className="max-w-xl animate-[pageFadeSlide_0.7s_ease-out]">
                <div className="inline-flex items-center rounded-full border border-cyan-300/20 bg-white/6 px-4 py-2 text-xs font-semibold uppercase tracking-[0.2em] text-cyan-200 backdrop-blur-xl">
                  Aqua Control
                </div>

                <h1 className="mt-6 text-5xl font-bold leading-tight tracking-tight text-white xl:text-6xl">
                  Controla tu negocio con una experiencia visual más pro
                </h1>

                <p className="mt-5 max-w-lg text-base leading-7 text-slate-300">
                  Gestiona clientes, productos, pedidos, pagos y usuarios desde
                  un solo sistema con acceso rápido, seguro y moderno.
                </p>

                <div className="mt-10 grid max-w-lg grid-cols-2 gap-4">
                  <div className="rounded-3xl border border-white/10 bg-white/8 p-4 backdrop-blur-xl">
                    <p className="text-sm font-medium text-slate-300">
                      Multi-negocio
                    </p>
                    <p className="mt-2 text-2xl font-bold text-white">Activo</p>
                  </div>

                  <div className="rounded-3xl border border-white/10 bg-white/8 p-4 backdrop-blur-xl">
                    <p className="text-sm font-medium text-slate-300">
                      Seguridad
                    </p>
                    <p className="mt-2 text-2xl font-bold text-white">Alta</p>
                  </div>
                </div>
              </div>
            </div>

            <div className="mx-auto w-full max-w-md animate-[pageFadeSlide_0.55s_ease-out]">
              <div className="login-card-glow relative overflow-hidden rounded-[30px] border border-white/10 bg-white/10 p-6 shadow-[0_25px_90px_rgba(2,8,23,0.42)] backdrop-blur-2xl sm:p-8">
                <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-cyan-300/70 to-transparent" />
                <div className="pointer-events-none absolute -right-16 -top-16 h-40 w-40 rounded-full bg-cyan-400/10 blur-3xl" />
                <div className="pointer-events-none absolute -bottom-20 -left-10 h-40 w-40 rounded-full bg-blue-500/10 blur-3xl" />

                <div className="mb-6 flex flex-col items-center lg:hidden">
                  <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl border border-white/10 bg-white/10 text-2xl font-bold text-white shadow-[0_10px_40px_rgba(45,140,240,0.20)] backdrop-blur-xl">
                    A
                  </div>

                  <h1 className="text-3xl font-semibold tracking-tight text-white">
                    Aqua Control
                  </h1>
                  <p className="mt-2 text-sm text-slate-300">
                    Inicia sesión para ingresar al sistema
                  </p>
                </div>

                <div className="mb-6 hidden lg:block">
                  <p className="text-sm font-medium text-cyan-200">
                    Bienvenido de nuevo
                  </p>
                  <h2 className="mt-2 text-3xl font-bold tracking-tight text-white">
                    Iniciar sesión
                  </h2>
                  <p className="mt-2 text-sm text-slate-300">
                    Ingresa tus credenciales para continuar.
                  </p>
                </div>

                {mensajeDesdeUrl && (
                  <div className="mb-4 rounded-2xl border border-amber-300/20 bg-amber-400/10 px-4 py-3 text-sm font-medium text-amber-100 backdrop-blur-sm">
                    {mensajeDesdeUrl}
                  </div>
                )}

                {error && (
                  <div className="mb-4 rounded-2xl border border-red-300/20 bg-red-400/10 px-4 py-3 text-sm font-medium text-red-100 backdrop-blur-sm">
                    {error}
                  </div>
                )}

                <form onSubmit={handleLogin} className="space-y-5">
                  <div>
                    <label className="mb-2 block text-sm font-medium text-slate-200">
                      Correo electrónico
                    </label>
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full rounded-2xl border border-white/10 bg-white/10 px-4 py-3.5 text-sm text-white outline-none transition placeholder:text-slate-400 focus:border-cyan-300/50 focus:bg-white/12 focus:ring-4 focus:ring-cyan-400/10"
                      placeholder="correo@empresa.com"
                      required
                      autoComplete="email"
                      disabled={loading}
                    />
                  </div>

                  <div>
                    <label className="mb-2 block text-sm font-medium text-slate-200">
                      Contraseña
                    </label>

                    <div className="relative">
                      <input
                        type={showPassword ? "text" : "password"}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className="w-full rounded-2xl border border-white/10 bg-white/10 px-4 py-3.5 pr-14 text-sm text-white outline-none transition placeholder:text-slate-400 focus:border-cyan-300/50 focus:bg-white/12 focus:ring-4 focus:ring-cyan-400/10"
                        placeholder="Ingresa tu contraseña"
                        required
                        autoComplete="current-password"
                        disabled={loading}
                      />

                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        disabled={loading}
                        className="absolute right-2 top-1/2 inline-flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-xl border border-white/10 bg-white/10 text-xs font-semibold text-slate-200 transition hover:bg-white/15 hover:text-white disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        {showPassword ? "Oc" : "Ver"}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="group relative inline-flex w-full items-center justify-center overflow-hidden rounded-2xl bg-gradient-to-r from-cyan-400 via-sky-400 to-blue-500 px-4 py-3.5 text-sm font-semibold text-slate-950 shadow-[0_10px_30px_rgba(45,140,240,0.30)] transition duration-200 hover:-translate-y-0.5 hover:shadow-[0_14px_35px_rgba(45,140,240,0.38)] disabled:cursor-not-allowed disabled:opacity-70"
                  >
                    <span className="absolute inset-0 translate-y-full bg-white/20 transition duration-300 group-hover:translate-y-0" />
                    <span className="relative flex items-center gap-2">
                      {loading ? "Ingresando..." : "Iniciar sesión"}
                    </span>
                  </button>
                </form>

                <div className="mt-6 border-t border-white/10 pt-5">
                  <p className="text-center text-xs leading-6 text-slate-400">
                    Accede a tu panel de control para gestionar el negocio de
                    forma segura.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>
    </>
  );
}