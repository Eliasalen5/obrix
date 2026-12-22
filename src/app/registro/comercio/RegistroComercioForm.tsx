"use client";

import { useState, type FormEvent } from "react";
import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
import { registroComercioSchema } from "@/lib/validators/auth";
import { request } from "@/lib/api/httpClient";
import FormField from "@/components/forms/FormField";
import ZonaField from "@/components/forms/ZonaField";
import { fieldErrors, focusFirstError } from "@/lib/forms/fieldErrors";

type Campo =
  | "nombre" | "email" | "telefono" | "password" | "confirmPassword"
  | "nombreLocal" | "razonSocial" | "cuit" | "direccion" | "zona" | "telefonoLocal";

const CAMPOS_PASO_1: Campo[] = ["nombre", "email", "telefono", "password", "confirmPassword"];

const VACIO: Record<Campo, string> = {
  nombre: "", email: "", telefono: "", password: "", confirmPassword: "",
  nombreLocal: "", razonSocial: "", cuit: "", direccion: "", zona: "", telefonoLocal: "",
};

export default function RegistroComercioForm() {
  const router = useRouter();
  const [paso, setPaso] = useState<1 | 2>(1);
  const [form, setForm] = useState(VACIO);
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  function setField(campo: Campo, value: string) {
    setForm((prev) => ({ ...prev, [campo]: value }));
    setErrores((prev) => {
      if (!prev[campo]) return prev;
      const next = { ...prev };
      delete next[campo];
      return next;
    });
  }

  function validar() {
    const parsed = registroComercioSchema.safeParse(form);
    return parsed;
  }

  function siguiente(e: FormEvent) {
    e.preventDefault();
    const parsed = validar();
    const todos = parsed.success ? {} : fieldErrors(parsed.error);
    const delPaso = Object.fromEntries(Object.entries(todos).filter(([k]) => CAMPOS_PASO_1.includes(k as Campo)));
    setErrores(delPaso);
    if (Object.keys(delPaso).length) return focusFirstError(delPaso);
    setPaso(2);
  }

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const parsed = validar();
    if (!parsed.success) {
      const todos = fieldErrors(parsed.error);
      setErrores(todos);
      if (Object.keys(todos).some((k) => CAMPOS_PASO_1.includes(k as Campo))) setPaso(1);
      focusFirstError(todos);
      return;
    }
    setErrores({});
    setLoading(true);
    try {
      const res = await request("/api/v1/auth/registro-comercio", { method: "POST", body: JSON.stringify(parsed.data) });
      if (!res.ok) {
        setError(res.error);
        setLoading(false);
        return;
      }
      const login = await signIn("credentials", { email: parsed.data.email, password: parsed.data.password, redirect: false });
      if (login?.error) {
        setError("Comercio registrado, pero no se pudo iniciar sesión. Probá desde ingresar.");
        setLoading(false);
        return;
      }
      router.push("/comercio");
      router.refresh();
    } catch {
      setError("Error inesperado");
      setLoading(false);
    }
  }

  const campo = (id: Campo, label: string, extra: Partial<Parameters<typeof FormField>[0]> = {}) => (
    <FormField id={id} label={label} value={form[id]} onChange={(v) => setField(id, v)} error={errores[id]} {...extra} />
  );

  return (
    <div className="mx-auto flex max-w-md flex-col gap-6 p-6">
      <div>
        <h1 className="text-2xl font-semibold">Registrá tu comercio</h1>
        <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
          Paso {paso} de 2: {paso === 1 ? "tus datos" : "los datos del comercio"}. Después de registrarte, revisamos tu comercio y lo activamos para que cargues tus productos.
        </p>
      </div>

      {paso === 1 ? (
        <form onSubmit={siguiente} noValidate className="flex flex-col gap-4">
          {campo("nombre", "Nombre y apellido", { autoComplete: "name", required: true })}
          {campo("email", "Email", { type: "email", autoComplete: "email", autoCapitalize: "none", spellCheck: false, required: true })}
          {campo("telefono", "Teléfono", { type: "tel", inputMode: "tel", autoComplete: "tel", required: true })}
          {campo("password", "Contraseña", { type: "password", autoComplete: "new-password", hint: "Mínimo 8 caracteres.", required: true })}
          {campo("confirmPassword", "Confirmar contraseña", { type: "password", autoComplete: "new-password", required: true })}
          <button type="submit" className="rounded bg-zinc-900 px-4 py-2 text-sm text-white dark:bg-zinc-100 dark:text-zinc-900">Siguiente</button>
        </form>
      ) : (
        <form onSubmit={enviar} noValidate className="flex flex-col gap-4">
          {campo("nombreLocal", "Nombre del comercio", { required: true })}
          {campo("razonSocial", "Razón social", { hint: "Opcional." })}
          {campo("cuit", "CUIT", { inputMode: "numeric", hint: "Opcional. Con o sin guiones." })}
          {campo("direccion", "Dirección", { autoComplete: "street-address", required: true })}
          <ZonaField id="zona" hint="Te mostramos a los clientes de esta zona." value={form.zona} onChange={(v) => setField("zona", v)} error={errores.zona} required />
          {campo("telefonoLocal", "Teléfono del comercio", { type: "tel", inputMode: "tel", hint: "Opcional. Si lo dejás vacío usamos el tuyo." })}
          {error && <p role="alert" aria-live="polite" className="text-sm text-red-600">{error}</p>}
          <div className="flex gap-2">
            <button type="button" onClick={() => setPaso(1)} className="rounded border border-zinc-300 px-4 py-2 text-sm dark:border-zinc-600">Volver</button>
            <button type="submit" disabled={loading} className="flex-1 rounded bg-zinc-900 px-4 py-2 text-sm text-white disabled:opacity-60 dark:bg-zinc-100 dark:text-zinc-900">
              {loading ? "Registrando..." : "Registrar comercio"}
            </button>
          </div>
        </form>
      )}
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        ¿Ya tenés cuenta? <a className="text-blue-600 hover:underline" href="/ingresar">Ingresar</a>
      </p>
    </div>
  );
}
