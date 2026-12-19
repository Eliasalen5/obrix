"use client";

import { useState, type FormEvent, type InputHTMLAttributes, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { signIn, useSession } from "next-auth/react";
import type { ZodType } from "zod";
import { Alert, Button, Card } from "@/components/ui";
import { Input, Select } from "@/components/ui/Field";
import { cuentaApi } from "@/lib/api/cuentaClient";
import type { ApiResult } from "@/lib/api/httpClient";
import { fieldErrors, focusFirstError } from "@/lib/forms/fieldErrors";
import type { Perfil } from "@/lib/services/cuenta.service";
import { cambioEmailSchema, cambioPasswordSchema, perfilSchema } from "@/lib/validators/auth";
import { ZONAS } from "@/lib/zonas";
import { avisarZona, useZona } from "./useZona";

type Aviso = { tono: "success" | "error"; texto: string } | null;

/** Estado común de las tres secciones: validar, enviar y mostrar cómo salió. */
function useEnvio() {
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [aviso, setAviso] = useState<Aviso>(null);
  const [enviando, setEnviando] = useState(false);

  async function enviar<T, R>(schema: ZodType<T>, datos: unknown, guardar: (d: T) => Promise<ApiResult<R>>, alGuardar: (r: R, d: T) => Promise<string> | string) {
    setAviso(null);
    const parsed = schema.safeParse(datos);
    if (!parsed.success) {
      const e = fieldErrors(parsed.error);
      setErrores(e);
      focusFirstError(e);
      return;
    }
    setErrores({});
    setEnviando(true);
    try {
      const r = await guardar(parsed.data);
      if (r.ok) {
        setAviso({ tono: "success", texto: await alGuardar(r.data, parsed.data) });
      } else if (r.details?.length) {
        const e = Object.fromEntries(r.details.map((d) => [d.path, d.message]));
        setErrores(e);
        focusFirstError(e);
      } else {
        setAviso({ tono: "error", texto: r.error });
      }
    } catch {
      setAviso({ tono: "error", texto: "No pudimos guardar el cambio. Probá de nuevo." });
    } finally {
      setEnviando(false);
    }
  }
  return { errores, aviso, enviando, enviar };
}

function Campo({ id, etiqueta, error, ayuda, children }: { id: string; etiqueta: string; error?: string; ayuda?: string; children: ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-obrix-black">{etiqueta}</label>
      {children}
      {error ? (
        <p id={`${id}-nota`} role="alert" className="mt-1 text-sm text-red-700">{error}</p>
      ) : ayuda ? (
        <p id={`${id}-nota`} className="mt-1 text-sm text-neutral-600">{ayuda}</p>
      ) : null}
    </div>
  );
}

function CampoTexto({ id, etiqueta, error, ayuda, ...input }: { id: string; etiqueta: string; error?: string; ayuda?: string } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <Campo id={id} etiqueta={etiqueta} error={error} ayuda={ayuda}>
      <Input id={id} aria-invalid={error ? true : undefined} aria-describedby={error || ayuda ? `${id}-nota` : undefined} {...input} />
    </Campo>
  );
}

function Seccion({ titulo, texto, children }: { titulo: string; texto?: string; children: ReactNode }) {
  return (
    <Card className="p-5 sm:p-6">
      <h2 className="text-lg font-semibold text-obrix-black">{titulo}</h2>
      {texto && <p className="mt-1 text-sm text-neutral-600">{texto}</p>}
      <div className="mt-4">{children}</div>
    </Card>
  );
}

function Pie({ aviso, enviando, texto, disabled, alCancelar }: { aviso: Aviso; enviando: boolean; texto: string; disabled?: boolean; alCancelar?: () => void }) {
  return (
    <>
      {aviso && <Alert tone={aviso.tono}>{aviso.texto}</Alert>}
      <div className="flex gap-2">
        <Button type="submit" loading={enviando} disabled={disabled}>{texto}</Button>
        {alCancelar && <Button variant="outline" onClick={alCancelar}>Cancelar</Button>}
      </div>
    </>
  );
}

function DatosPersonales({ perfil, conZona, alGuardar }: { perfil: Perfil; conZona: boolean; alGuardar: (p: Perfil) => void }) {
  // zona null: no la tocó acá, así que se muestra la guardada (que también se cambia en la barra de arriba)
  const [form, setForm] = useState<{ nombre: string; telefono: string; zona: string | null }>({ nombre: perfil.nombre, telefono: perfil.telefono, zona: null });
  const { errores, aviso, enviando, enviar } = useEnvio();
  const { zona: zonaDeLaBarra } = useZona();

  const zonaGuardada = zonaDeLaBarra ?? perfil.zona ?? "";
  const zona = form.zona ?? zonaGuardada;
  const sinCambios = form.nombre === perfil.nombre && form.telefono === perfil.telefono && zona === zonaGuardada;

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    const datos = { nombre: form.nombre, telefono: form.telefono };
    void enviar(perfilSchema, conZona && zona ? { ...datos, zona } : datos, cuentaApi.guardarPerfil, (p) => {
      setForm({ nombre: p.nombre, telefono: p.telefono, zona: null });
      if (conZona && p.zona) avisarZona(p.zona);
      alGuardar(p);
      return "Guardamos tus datos.";
    });
  };

  return (
    <Seccion titulo="Datos personales">
      <form onSubmit={onSubmit} noValidate className="space-y-4">
        <CampoTexto id="nombre" etiqueta="Nombre completo" autoComplete="name" maxLength={120} value={form.nombre} onChange={(e) => setForm({ ...form, nombre: e.target.value })} error={errores.nombre} />
        <CampoTexto
          id="telefono"
          etiqueta="Teléfono"
          type="tel"
          autoComplete="tel"
          maxLength={40}
          value={form.telefono}
          onChange={(e) => setForm({ ...form, telefono: e.target.value })}
          error={errores.telefono}
          ayuda={conZona ? "Opcional. Lo ve el comercio cuando le hacés un pedido." : "Opcional."}
        />
        {conZona && (
          <Campo id="zona" etiqueta="Zona" error={errores.zona} ayuda="Te recomendamos comercios de tu zona.">
            <Select id="zona" aria-describedby="zona-nota" value={zona} onChange={(e) => setForm({ ...form, zona: e.target.value })}>
              {!zona && <option value="">Elegí tu zona</option>}
              {ZONAS.map((z) => <option key={z} value={z}>{z}</option>)}
            </Select>
          </Campo>
        )}
        <Pie aviso={sinCambios ? aviso : aviso?.tono === "error" ? aviso : null} enviando={enviando} texto="Guardar cambios" disabled={sinCambios} />
      </form>
    </Seccion>
  );
}

function CambiarEmail({ email, alGuardar }: { email: string; alGuardar: (p: Perfil) => void }) {
  const [abierto, setAbierto] = useState(false);
  const [form, setForm] = useState({ email: "", password: "" });
  const { errores, aviso, enviando, enviar } = useEnvio();
  const cerrar = () => {
    setAbierto(false);
    setForm({ email: "", password: "" });
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    void enviar(cambioEmailSchema, form, cuentaApi.cambiarEmail, (p) => {
      alGuardar(p);
      cerrar();
      return "Listo. La próxima vez ingresá con este email.";
    });
  };

  return (
    <Seccion titulo="Email" texto="Es con el que ingresás a tu cuenta.">
      {!abierto ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="min-w-0 break-all font-medium text-obrix-black">{email}</p>
            <Button variant="outline" onClick={() => setAbierto(true)}>Cambiar email</Button>
          </div>
          {aviso?.tono === "success" && <Alert tone="success">{aviso.texto}</Alert>}
        </div>
      ) : (
        <form onSubmit={onSubmit} noValidate className="space-y-4">
          <CampoTexto id="email" etiqueta="Email nuevo" type="email" autoComplete="email" autoCapitalize="none" spellCheck={false} autoFocus value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} error={errores.email} ayuda={`Ahora es ${email}`} />
          <CampoTexto id="password" etiqueta="Tu contraseña" type="password" autoComplete="current-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} error={errores.password} />
          <Pie aviso={aviso?.tono === "error" ? aviso : null} enviando={enviando} texto="Guardar email" alCancelar={cerrar} />
        </form>
      )}
    </Seccion>
  );
}

const PASSWORD_VACIO = { actual: "", nueva: "", confirmar: "" };

function CambiarPassword({ email }: { email: string }) {
  const router = useRouter();
  const [abierto, setAbierto] = useState(false);
  const [form, setForm] = useState(PASSWORD_VACIO);
  const { errores, aviso, enviando, enviar } = useEnvio();
  const cerrar = () => {
    setAbierto(false);
    setForm(PASSWORD_VACIO);
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    void enviar(cambioPasswordSchema, form, cuentaApi.cambiarPassword, async (_, d) => {
      // El cambio cierra todas las sesiones, también esta: vuelve a ingresar con la nueva
      const r = await signIn("credentials", { email, password: d.nueva, redirect: false });
      if (!r || r.error) router.push("/ingresar");
      cerrar();
      return "Cambiamos tu contraseña y cerramos tu sesión en los demás dispositivos.";
    });
  };

  const campo = (id: keyof typeof PASSWORD_VACIO, etiqueta: string, autoComplete: string, ayuda?: string) => (
    <CampoTexto id={id} etiqueta={etiqueta} type="password" autoComplete={autoComplete} value={form[id]} onChange={(e) => setForm({ ...form, [id]: e.target.value })} error={errores[id]} ayuda={ayuda} autoFocus={id === "actual"} />
  );

  return (
    <Seccion titulo="Contraseña" texto="Al cambiarla se cierra tu sesión en los demás dispositivos.">
      {!abierto ? (
        <div className="space-y-4">
          <Button variant="outline" onClick={() => setAbierto(true)}>Cambiar contraseña</Button>
          {aviso?.tono === "success" && <Alert tone="success">{aviso.texto}</Alert>}
        </div>
      ) : (
        <form onSubmit={onSubmit} noValidate className="space-y-4">
          <input type="text" name="username" className="hidden" autoComplete="username" value={email} readOnly />
          {campo("actual", "Contraseña actual", "current-password")}
          {campo("nueva", "Contraseña nueva", "new-password", "Mínimo 8 caracteres.")}
          {campo("confirmar", "Repetí la contraseña nueva", "new-password")}
          <Pie aviso={aviso?.tono === "error" ? aviso : null} enviando={enviando} texto="Guardar contraseña" alCancelar={cerrar} />
        </form>
      )}
    </Seccion>
  );
}

export default function PerfilForm({ inicial, conZona }: { inicial: Perfil; conZona: boolean }) {
  const [perfil, setPerfil] = useState(inicial);
  const { update } = useSession();
  const alGuardar = (p: Perfil) => {
    setPerfil(p);
    void update(); // el nombre y el email de la barra salen de la sesión
  };
  return (
    <>
      <DatosPersonales perfil={perfil} conZona={conZona} alGuardar={alGuardar} />
      <CambiarEmail email={perfil.email} alGuardar={alGuardar} />
      <CambiarPassword email={perfil.email} />
    </>
  );
}
