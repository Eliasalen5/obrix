"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { getSession, signIn } from "next-auth/react";
import { ROLES, type Role } from "@/lib/auth/constants";
import { hayChatParaContinuar, VOLVER_A_CONSOLA } from "@/lib/obrix/cliente/chatGuardado";
import {
  agregarCallbackUrl,
  esDestinoPermitidoPorRol,
  mensajeContinuidad,
  resolverCallbackUrl,
} from "@/lib/auth/callback";

const PANEL_POR_ROL: Record<Role, string> = {
  [ROLES.CLIENTE]: "/cliente/proyecto",
  [ROLES.COMERCIO]: "/comercio",
  [ROLES.ADMIN]: "/dashboard",
};

export default function IngresarForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const callbackUrl = resolverCallbackUrl(
    searchParams.get("callbackUrl"),
    "",
  );
  const avisoContinuidad = mensajeContinuidad(callbackUrl);
  const callbackCliente = callbackUrl.startsWith("/cliente")
    ? callbackUrl
    : "";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setEnviando(true);

    const res = await signIn("credentials", {
      email,
      password,
      redirect: false,
    });

    if (!res || res.error) {
      setError("Credenciales inválidas. Revisá el email y la contraseña.");
      setEnviando(false);
      return;
    }

    const session = await getSession();
    const role = (session?.user as { role?: Role } | undefined)?.role;
    const panel = role ? PANEL_POR_ROL[role] : null;
    const callbackValido = Boolean(
      role && esDestinoPermitidoPorRol(role, callbackUrl),
    );
    // Sin un destino pedido, quien empezó un chat sin cuenta vuelve a ese chat
    const vuelveAlChat = !callbackValido && role === ROLES.CLIENTE && hayChatParaContinuar();
    const destino = callbackValido ? callbackUrl : vuelveAlChat ? VOLVER_A_CONSOLA : (panel ?? "/");
    router.push(destino);
    router.refresh();
  }

  return (
    <main className="mx-auto w-full max-w-md flex-1 px-4 py-12">
      <h1 className="text-2xl font-semibold">Ingresar a Obrix</h1>
      <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
        Entrá con tu cuenta para cotizar y comparar.
      </p>

      {avisoContinuidad && (
        <div
          role="status"
          className="mt-4 rounded-lg border border-blue-200 bg-blue-50 p-3 text-sm text-blue-800 dark:border-blue-900 dark:bg-blue-950 dark:text-blue-200"
        >
          {avisoContinuidad}
        </div>
      )}

      <form onSubmit={onSubmit} className="mt-6 space-y-4">
        <div>
          <label className="block text-sm font-medium" htmlFor="email">
            Email
          </label>
          <input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            autoCapitalize="none"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="mt-1 w-full rounded border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-900"
          />
        </div>
        <div>
          <label className="block text-sm font-medium" htmlFor="password">
            Contraseña
          </label>
          <input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="mt-1 w-full rounded border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-900"
          />
        </div>

        {error && (
          <p role="alert" aria-live="polite" className="text-sm text-red-600">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={enviando}
          className="w-full rounded bg-zinc-900 px-4 py-2 font-medium text-white disabled:opacity-60 dark:bg-zinc-100 dark:text-zinc-900"
        >
          {enviando ? "Ingresando…" : "Ingresar"}
        </button>
      </form>

      <div className="mt-6 flex flex-col gap-2 text-center text-sm text-zinc-600 dark:text-zinc-400">
        <p>
          ¿No tenés cuenta?{" "}
          <Link
            className="text-blue-600 hover:underline"
            href={agregarCallbackUrl("/registro/cliente", callbackCliente)}
          >
            Crear cuenta cliente
          </Link>
        </p>
        <p>
          ¿Sos comercio?{" "}
          <a className="text-blue-600 hover:underline" href="/registro/comercio">
            Registrá tu comercio
          </a>
        </p>
      </div>
    </main>
  );
}
