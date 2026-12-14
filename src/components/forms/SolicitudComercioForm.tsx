"use client";

import { useState, type FormEvent, useCallback, useEffect } from "react";
import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
import {
  solicitudAltaComercioSchema,
  solicitudAltaComercioPaso1Schema,
  actualizacionSolicitudAltaComercioSchema,
  actualizacionSolicitudAltaComercioPaso1Schema,
  type SolicitudAltaComercioInput,
  type ActualizacionSolicitudAltaComercioInput,
  type DireccionComercioInput,
  type CategoriaComercioInput,
} from "@/lib/validators/auth";
import { request } from "@/lib/api/httpClient";
import { agregarCallbackUrl } from "@/lib/auth/callback";
import FormField from "@/components/forms/FormField";
import { fieldErrors, focusFirstError } from "@/lib/forms/fieldErrors";
import DireccionConAutocompletado from "@/components/forms/DireccionConAutocompletado";
import MapaConfirmacion from "@/components/forms/MapaConfirmacion";
import CategoriaSelector from "@/components/forms/CategoriaSelector";
import type { LugarGeocodificado } from "@/lib/services/geocoding.service";

type Step = 1 | 2 | 3 | 4 | 5 | 6;

type Props = {
  reintento?: boolean;
  datosIniciales?: Partial<SolicitudAltaComercioInput>;
};

type FormState = {
  nombreTitular: string;
  email: string;
  telefonoTitular: string;
  password: string;
  confirmPassword: string;
  nombreFantasia: string;
  razonSocial: string;
  cuit: string;
  direccion: DireccionComercioInput;
  telefonoComercial: string;
  telefonoComercialEsTitular: boolean;
  categorias: CategoriaComercioInput[];
};

export default function SolicitudComercioForm({
  reintento = false,
  datosIniciales,
}: Props) {
  const router = useRouter();

  const [step, setStep] = useState<Step>(1);
  const [enviada, setEnviada] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [usandoUbicacionActual, setUsandoUbicacionActual] = useState(false);
  const [precisionUbicacion, setPrecisionUbicacion] = useState<number | null>(null);
  const [direccionConfirmada, setDireccionConfirmada] = useState(false);
  const [direccionSeleccionada, setDireccionSeleccionada] = useState(false);

  const initialDireccion: DireccionComercioInput = {
    direccion: "",
    provincia: "",
    localidad: "",
    lat: 0,
    lng: 0,
    placeId: undefined,
    direccionConfirmada: false,
  };

  const [form, setForm] = useState<FormState>({
    nombreTitular: datosIniciales?.nombreTitular ?? "",
    email: datosIniciales?.email ?? "",
    telefonoTitular: datosIniciales?.telefonoTitular ?? "",
    password: "",
    confirmPassword: "",
    nombreFantasia: datosIniciales?.nombreFantasia ?? "",
    razonSocial: datosIniciales?.razonSocial ?? "",
    cuit: datosIniciales?.cuit ?? "",
    direccion: initialDireccion,
    telefonoComercial: "",
    telefonoComercialEsTitular: false,
    categorias: [],
  });

  useEffect(() => {
    if (datosIniciales?.direccion && typeof datosIniciales.direccion === "object") {
      const dir = datosIniciales.direccion as DireccionComercioInput;
      setForm((prev) => ({
        ...prev,
        direccion: {
          ...dir,
          direccionConfirmada: dir.direccionConfirmada ?? true,
        },
      }));
      setDireccionConfirmada(dir.direccionConfirmada ?? true);
      setDireccionSeleccionada(!!dir.placeId);
    }
    if (datosIniciales?.categorias) {
      setForm((prev) => ({ ...prev, categorias: datosIniciales.categorias as CategoriaComercioInput[] }));
    }
    if (datosIniciales?.telefonoComercialEsTitular !== undefined) {
      setForm((prev) => ({ ...prev, telefonoComercialEsTitular: datosIniciales.telefonoComercialEsTitular ?? false }));
    }
  }, [datosIniciales]);

  const setField = useCallback(<K extends keyof FormState>(campo: K, value: FormState[K]) => {
    setForm((prev) => ({ ...prev, [campo]: value }));
    setErrores((prev) => {
      if (!prev[campo as string]) return prev;
      const next = { ...prev };
      delete next[campo as string];
      return next;
    });
  }, []);

  const setDireccionField = useCallback(<K extends keyof DireccionComercioInput>(campo: K, value: DireccionComercioInput[K]) => {
    setForm((prev) => ({
      ...prev,
      direccion: { ...prev.direccion, [campo]: value } as DireccionComercioInput,
    }));
    if (campo === "direccion" && typeof value === "string") {
      setDireccionConfirmada(false);
      setDireccionSeleccionada(false);
    }
    setErrores((prev) => {
      const key = `direccion.${campo}` as string;
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }, []);

  const validarPasoActual = useCallback((): boolean => {
    setError(null);
    let schema;
    let dataToValidate: any;

    switch (step) {
      case 1:
        schema = reintento ? actualizacionSolicitudAltaComercioPaso1Schema : solicitudAltaComercioPaso1Schema;
        dataToValidate = {
          nombreTitular: form.nombreTitular,
          telefonoTitular: form.telefonoTitular,
          ...(!reintento && { email: form.email, password: form.password, confirmPassword: form.confirmPassword }),
        };
        break;
      case 2:
        schema = reintento
          ? actualizacionSolicitudAltaComercioSchema.pick({ nombreFantasia: true, razonSocial: true, cuit: true })
          : solicitudAltaComercioSchema.pick({ nombreFantasia: true, razonSocial: true, cuit: true });
        dataToValidate = {
          nombreFantasia: form.nombreFantasia,
          razonSocial: form.razonSocial,
          cuit: form.cuit,
        };
        break;
      case 3:
        schema = reintento
          ? actualizacionSolicitudAltaComercioSchema.pick({ categorias: true })
          : solicitudAltaComercioSchema.pick({ categorias: true });
        dataToValidate = { categorias: form.categorias };
        break;
      case 4:
        schema = reintento
          ? actualizacionSolicitudAltaComercioSchema.pick({ direccion: true })
          : solicitudAltaComercioSchema.pick({ direccion: true });
        dataToValidate = { direccion: form.direccion };
        break;
      case 5:
        schema = reintento
          ? actualizacionSolicitudAltaComercioSchema.pick({ telefonoComercial: true, telefonoComercialEsTitular: true })
          : solicitudAltaComercioSchema.pick({ telefonoComercial: true, telefonoComercialEsTitular: true });
        dataToValidate = {
          telefonoComercial: form.telefonoComercial,
          telefonoComercialEsTitular: form.telefonoComercialEsTitular,
        };
        break;
      default:
        return true;
    }

    const parsed = schema.safeParse(dataToValidate);
    if (!parsed.success) {
      const nextErrors = fieldErrors(parsed.error);
      setErrores(nextErrors);
      focusFirstError(nextErrors);
      return false;
    }
    setErrores({});
    return true;
  }, [step, reintento, form]);

  const siguientePaso = useCallback(
    (e: FormEvent) => {
      e.preventDefault();
      if (validarPasoActual()) {
        setStep((s) => (s < 6 ? (s + 1) as Step : s));
      }
    },
    [validarPasoActual]
  );

  const pasoAnterior = useCallback(() => {
    setErrores({});
    setError(null);
    setStep((s) => (s > 1 ? (s - 1) as Step : s));
  }, []);

  const usarUbicacionActual = useCallback(() => {
    setError(null);
    setPrecisionUbicacion(null);

    if (!navigator.geolocation) {
      setError("Tu navegador no permite obtener la ubicación. Probá con un navegador actualizado.");
      return;
    }

    setUsandoUbicacionActual(true);
    navigator.geolocation.getCurrentPosition(
      (posicion) => {
        const lat = posicion.coords.latitude;
        const lng = posicion.coords.longitude;
        setPrecisionUbicacion(posicion.coords.accuracy);
        setForm((prev) => ({
          ...prev,
          direccion: {
            ...prev.direccion,
            lat,
            lng,
            direccionConfirmada: true,
          },
        }));
        setDireccionConfirmada(true);
        setDireccionSeleccionada(true);
        setUsandoUbicacionActual(false);
      },
      (err) => {
        setUsandoUbicacionActual(false);
        if (err.code === err.PERMISSION_DENIED) {
          setError(
            "No diste permiso para usar tu ubicación. Habilitalo desde el candado del navegador y volvé a intentar."
          );
        } else if (err.code === err.TIMEOUT) {
          setError("Tardamos demasiado en obtener tu ubicación. Probá de nuevo.");
        } else {
          setError("No pudimos obtener tu ubicación. Revisá que el GPS esté activo y volvé a intentar.");
        }
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  }, []);

  const handlePlaceSelect = useCallback((lugar: LugarGeocodificado) => {
    setForm((prev) => ({
      ...prev,
      direccion: {
        ...prev.direccion,
        direccion: lugar.direccionFormateada,
        provincia: lugar.componentes.provincia,
        localidad: lugar.componentes.localidad,
        lat: lugar.lat,
        lng: lugar.lng,
        placeId: lugar.placeId,
        direccionConfirmada: true,
      },
    }));
    setDireccionConfirmada(true);
    setDireccionSeleccionada(true);
  }, []);

  const handleMapPositionChange = useCallback((lat: number, lng: number) => {
    setForm((prev) => ({
      ...prev,
      direccion: {
        ...prev.direccion,
        lat,
        lng,
        direccionConfirmada: true,
      },
    }));
    setDireccionConfirmada(true);
  }, []);

  const handleTelefonoComercialEsTitularChange = useCallback((checked: boolean) => {
    setForm((prev) => ({
      ...prev,
      telefonoComercialEsTitular: checked,
      telefonoComercial: checked ? prev.telefonoTitular : "",
    }));
  }, []);

  useEffect(() => {
    if (form.telefonoComercialEsTitular) {
      setForm((prev) => ({ ...prev, telefonoComercial: prev.telefonoTitular }));
    }
  }, [form.telefonoComercialEsTitular, form.telefonoTitular]);

  const prepararDatosEnvio = useCallback((): SolicitudAltaComercioInput | ActualizacionSolicitudAltaComercioInput => {
    const base = {
      nombreTitular: form.nombreTitular!,
      telefonoTitular: form.telefonoTitular!,
      nombreFantasia: form.nombreFantasia!,
      razonSocial: form.razonSocial ?? "",
      cuit: form.cuit ?? "",
      direccion: form.direccion!,
      telefonoComercial: form.telefonoComercial!,
      telefonoComercialEsTitular: form.telefonoComercialEsTitular!,
      categorias: form.categorias!,
    };

    if (reintento) {
      return base as ActualizacionSolicitudAltaComercioInput;
    }
    return {
      ...base,
      email: form.email!,
      password: form.password!,
      confirmPassword: form.confirmPassword!,
    } as SolicitudAltaComercioInput;
  }, [form, reintento]);

  const validarFormularioCompleto = useCallback((): boolean => {
    const data = prepararDatosEnvio();
    const schema = reintento ? actualizacionSolicitudAltaComercioSchema : solicitudAltaComercioSchema;
    const parsed = schema.safeParse(data);
    if (!parsed.success) {
      const nextErrors = fieldErrors(parsed.error);
      setErrores(nextErrors);
      focusFirstError(nextErrors);
      return false;
    }
    return true;
  }, [prepararDatosEnvio, reintento]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (!validarFormularioCompleto()) return;

    setLoading(true);
    try {
      const data = prepararDatosEnvio();
      const endpoint = "/api/v1/auth/solicitud-comercio";
      const method = reintento ? "PUT" : "POST";

      const res = await request(endpoint, { method, body: JSON.stringify(data) });
      if (!res.ok) {
        setError(res.error);
        setLoading(false);
        return;
      }

      if (!reintento) {
        const login = await signIn("credentials", {
          email: form.email!,
          password: form.password!,
          redirect: false,
        }).catch(() => null);

        if (!login || login.error) {
          setEnviada(true);
          setLoading(false);
          return;
        }
      }

      router.push("/comercio/solicitud");
      router.refresh();
    } catch {
      setError("Error inesperado");
      setLoading(false);
    }
  }

  if (enviada) {
    return (
      <div className="mx-auto flex max-w-2xl flex-col gap-4 p-6">
        <h1 className="text-2xl font-semibold">Solicitud enviada</h1>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          Recibimos tu solicitud para sumar tu comercio. Quedó pendiente de
          revisión por un administrador.
        </p>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          Ingresá con <strong>{form.email}</strong> para ver el estado.
        </p>
        <a
          className="text-sm text-blue-600 hover:underline"
          href={agregarCallbackUrl("/ingresar", "/comercio/solicitud")}
        >
          Ver estado de mi solicitud
        </a>
      </div>
    );
  }

  const pasos = [
    { num: 1, titulo: "Titular" },
    { num: 2, titulo: "Comercio" },
    { num: 3, titulo: "Categoría" },
    { num: 4, titulo: "Dirección" },
    { num: 5, titulo: "Contacto" },
    { num: 6, titulo: "Revisión" },
  ];

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6 p-6">
      <div>
        <h1 className="text-2xl font-semibold">
          {reintento ? "Corregir solicitud de alta" : "Solicitar alta de comercio"}
        </h1>
        <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
          {reintento
            ? "Actualizá los datos y reenviá la solicitud para una nueva revisión."
            : "Tu solicitud será revisada por un administrador antes de habilitar el panel de comercio."}
        </p>
        <div className="mt-3 flex items-center gap-1 overflow-x-auto pb-2">
          {pasos.map((p, i) => (
            <span
              key={p.num}
              className={`flex items-center gap-1 whitespace-nowrap px-2 py-1 text-xs font-medium rounded-full ${
                p.num < step
                  ? "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400"
                  : p.num === step
                  ? "bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400"
                  : "bg-zinc-100 text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400"
              }`}
            >
              {p.num < step ? (
                <svg className="h-3 w-3" viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" /></svg>
              ) : (
                <span>{p.num}</span>
              )}
              {p.num <= 5 && <span className="hidden sm:inline">{p.titulo}</span>}
            </span>
          ))}
        </div>
      </div>

      {step === 1 && (
        <form onSubmit={siguientePaso} noValidate className="flex flex-col gap-4">
          <h2 className="text-lg font-medium">1. Datos del titular</h2>
          <FormField
            id="nombreTitular"
            label="Nombre y apellido del titular"
            autoComplete="name"
            value={form.nombreTitular ?? ""}
            onChange={(v) => setField("nombreTitular", v)}
            error={errores.nombreTitular}
            required
          />
          {!reintento ? (
            <FormField
              id="email"
              label="Email"
              type="email"
              autoComplete="email"
              autoCapitalize="none"
              spellCheck={false}
              value={form.email ?? ""}
              onChange={(v) => setField("email", v)}
              error={errores.email}
              required
            />
          ) : (
            <div>
              <p className="text-sm font-medium">Email</p>
              <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">{form.email}</p>
              <p className="mt-1 text-xs text-zinc-500">El email y la contraseña de tu cuenta no se modifican.</p>
            </div>
          )}
          <FormField
            id="telefonoTitular"
            label="Teléfono del titular"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            value={form.telefonoTitular ?? ""}
            onChange={(v) => setField("telefonoTitular", v)}
            error={errores.telefonoTitular}
            required
          />
          {!reintento && (
            <>
              <FormField
                id="password"
                label="Contraseña"
                type="password"
                autoComplete="new-password"
                hint="Mínimo 8 caracteres."
                value={form.password ?? ""}
                onChange={(v) => setField("password", v)}
                error={errores.password}
                required
              />
              <FormField
                id="confirmPassword"
                label="Confirmar contraseña"
                type="password"
                autoComplete="new-password"
                value={form.confirmPassword ?? ""}
                onChange={(v) => setField("confirmPassword", v)}
                error={errores.confirmPassword}
                required
              />
            </>
          )}
          {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
          <button type="submit" className="rounded bg-zinc-900 px-4 py-2 text-sm text-white dark:bg-zinc-100 dark:text-zinc-900">Siguiente</button>
        </form>
      )}

      {step === 2 && (
        <form onSubmit={siguientePaso} noValidate className="flex flex-col gap-4">
          <h2 className="text-lg font-medium">2. Datos del comercio</h2>
          <FormField
            id="nombreFantasia"
            label="Nombre del comercio"
            autoComplete="organization"
            value={form.nombreFantasia ?? ""}
            onChange={(v) => setField("nombreFantasia", v)}
            error={errores.nombreFantasia}
            required
          />
          <FormField
            id="razonSocial"
            label="Razón social"
            hint="Opcional."
            autoComplete="organization"
            value={form.razonSocial ?? ""}
            onChange={(v) => setField("razonSocial", v)}
            error={errores.razonSocial}
          />
          <FormField
            id="cuit"
            label="CUIT"
            hint="Opcional. Formato 00-00000000-0 o 00000000000."
            inputMode="numeric"
            autoComplete="off"
            value={form.cuit ?? ""}
            onChange={(v) => setField("cuit", v)}
            error={errores.cuit}
          />
          {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
          <div className="flex gap-2">
            <button type="button" onClick={pasoAnterior} className="rounded border border-zinc-300 px-4 py-2 text-sm dark:border-zinc-700">Volver</button>
            <button type="submit" className="rounded bg-zinc-900 px-4 py-2 text-sm text-white dark:bg-zinc-100 dark:text-zinc-900">Siguiente</button>
          </div>
        </form>
      )}

      {step === 3 && (
        <form onSubmit={siguientePaso} noValidate className="flex flex-col gap-4">
          <h2 className="text-lg font-medium">3. Categoría del comercio</h2>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            Seleccioná la categoría principal y, opcionalmente, una subcategoría. Podés agregar hasta 5 categorías.
          </p>
          <CategoriaSelector
            value={form.categorias ?? []}
            onChange={(v) => setField("categorias", v)}
            error={errores.categorias}
            disabled={loading}
          />
          {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
          <div className="flex gap-2">
            <button type="button" onClick={pasoAnterior} className="rounded border border-zinc-300 px-4 py-2 text-sm dark:border-zinc-700">Volver</button>
            <button type="submit" className="rounded bg-zinc-900 px-4 py-2 text-sm text-white dark:bg-zinc-100 dark:text-zinc-900">Siguiente</button>
          </div>
        </form>
      )}

      {step === 4 && (
        <form onSubmit={siguientePaso} noValidate className="flex flex-col gap-4">
          <h2 className="text-lg font-medium">4. Dirección del local</h2>
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            Escribí la dirección y seleccioná una sugerencia para obtener las coordenadas automáticamente.
          </p>

          <DireccionConAutocompletado
            value={form.direccion?.direccion ?? ""}
            onChange={(v) => setDireccionField("direccion", v)}
            onPlaceSelect={handlePlaceSelect}
            error={errores["direccion.direccion"]}
            placeholder="Ej: Av. Corrientes 1234, CABA"
            disabled={loading}
          />

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField
              id="provincia"
              label="Provincia"
              autoComplete="address-level1"
              value={form.direccion?.provincia ?? ""}
              onChange={(v) => setDireccionField("provincia", v)}
              error={errores["direccion.provincia"]}
              required
            />
            <FormField
              id="localidad"
              label="Localidad"
              autoComplete="address-level2"
              value={form.direccion?.localidad ?? ""}
              onChange={(v) => setDireccionField("localidad", v)}
              error={errores["direccion.localidad"]}
              required
            />
          </div>

          <div className="rounded-lg border border-zinc-200 p-3 text-sm dark:border-zinc-800">
            <div className="flex items-center justify-between">
              <p className="font-medium">Ubicación en el mapa</p>
              <div className="flex items-center gap-2">
                {form.direccion?.lat && form.direccion?.lng && (
                  <span className="text-xs text-zinc-500">
                    {form.direccion.lat.toFixed(6)}, {form.direccion.lng.toFixed(6)}
                  </span>
                )}
                <button
                  type="button"
                  onClick={usarUbicacionActual}
                  disabled={usandoUbicacionActual || loading}
                  className="rounded border border-zinc-300 px-3 py-1.5 text-sm hover:bg-zinc-100 disabled:opacity-60 dark:border-zinc-700 dark:hover:bg-zinc-800"
                >
                  {usandoUbicacionActual ? "Obteniendo…" : "Usar mi ubicación actual"}
                </button>
              </div>
            </div>
            {precisionUbicacion !== null && (
              <p className="mt-1 text-xs text-zinc-500">
                Precisión aproximada: ±{Math.round(precisionUbicacion)} m
              </p>
            )}
            {error && <p className="mt-1 text-xs text-red-600" role="alert">{error}</p>}
          </div>

          {form.direccion?.lat && form.direccion?.lng && (
            <MapaConfirmacion
              lat={form.direccion.lat}
              lng={form.direccion.lng}
              onPositionChange={handleMapPositionChange}
              confirmada={form.direccion.direccionConfirmada ?? false}
              altura={300}
            />
          )}

          <div className="flex gap-2">
            <button type="button" onClick={pasoAnterior} className="rounded border border-zinc-300 px-4 py-2 text-sm dark:border-zinc-700">Volver</button>
            <button type="submit" className="rounded bg-zinc-900 px-4 py-2 text-sm text-white dark:bg-zinc-100 dark:text-zinc-900">Siguiente</button>
          </div>
        </form>
      )}

      {step === 5 && (
        <form onSubmit={siguientePaso} noValidate className="flex flex-col gap-4">
          <h2 className="text-lg font-medium">5. Datos de contacto comercial</h2>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={form.telefonoComercialEsTitular ?? false}
              onChange={(e) => handleTelefonoComercialEsTitularChange(e.target.checked)}
              disabled={loading}
              className="h-4 w-4 rounded border-zinc-300 text-blue-600 focus:ring-blue-500"
            />
            <span className="text-sm text-zinc-700 dark:text-zinc-300">
              El teléfono comercial es el mismo que el del titular
            </span>
          </label>
          <FormField
            id="telefonoComercial"
            label="Teléfono comercial"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            value={form.telefonoComercial ?? ""}
            onChange={(v) => setField("telefonoComercial", v)}
            error={errores.telefonoComercial}
            required
            disabled={form.telefonoComercialEsTitular || loading}
          />
          {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
          <div className="flex gap-2">
            <button type="button" onClick={pasoAnterior} className="rounded border border-zinc-300 px-4 py-2 text-sm dark:border-zinc-700">Volver</button>
            <button type="submit" className="rounded bg-zinc-900 px-4 py-2 text-sm text-white dark:bg-zinc-100 dark:text-zinc-900">Siguiente</button>
          </div>
        </form>
      )}

      {step === 6 && (
        <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
          <h2 className="text-lg font-medium">6. Revisión y envío</h2>
          <div className="rounded-lg border border-zinc-200 p-4 dark:border-zinc-700 space-y-3">
            <div>
              <p className="text-xs text-zinc-500">Titular</p>
              <p className="font-medium">{form.nombreTitular}</p>
            </div>
            {!reintento && (
              <div>
                <p className="text-xs text-zinc-500">Email</p>
                <p className="font-medium">{form.email}</p>
              </div>
            )}
            <div>
              <p className="text-xs text-zinc-500">Teléfono titular</p>
              <p className="font-medium">{form.telefonoTitular}</p>
            </div>
            <div>
              <p className="text-xs text-zinc-500">Comercio</p>
              <p className="font-medium">{form.nombreFantasia}</p>
            </div>
            {form.razonSocial && (
              <div>
                <p className="text-xs text-zinc-500">Razón social</p>
                <p className="font-medium">{form.razonSocial}</p>
              </div>
            )}
            {form.cuit && (
              <div>
                <p className="text-xs text-zinc-500">CUIT</p>
                <p className="font-medium">{form.cuit}</p>
              </div>
            )}
            <div>
              <p className="text-xs text-zinc-500">Dirección</p>
              <p className="font-medium">{form.direccion?.direccion}</p>
              <p className="text-sm text-zinc-500">
                {form.direccion?.localidad}, {form.direccion?.provincia}
              </p>
              <p className="text-xs text-zinc-500">
                Coordenadas: {form.direccion?.lat.toFixed(6)}, {form.direccion?.lng.toFixed(6)}
                {form.direccion?.direccionConfirmada ? " ✓ Confirmada" : " ⚠ Pendiente"}
              </p>
            </div>
            <div>
              <p className="text-xs text-zinc-500">Categorías</p>
              <div className="flex flex-wrap gap-1">
                {form.categorias?.map((c, i) => (
                  <span key={i} className="text-sm bg-zinc-100 px-2 py-0.5 rounded dark:bg-zinc-800">
                    {c.categoriaId}{c.subcategoriaId && ` / ${c.subcategoriaId}`}
                  </span>
                ))}
              </div>
            </div>
            <div>
              <p className="text-xs text-zinc-500">Teléfono comercial</p>
              <p className="font-medium">
                {form.telefonoComercial}
                {form.telefonoComercialEsTitular && " (mismo que titular)"}
              </p>
            </div>
          </div>

          {error && <p role="alert" className="text-sm text-red-600">{error}</p>}

          <div className="flex gap-2">
            <button type="button" onClick={pasoAnterior} className="rounded border border-zinc-300 px-4 py-2 text-sm dark:border-zinc-700">Volver</button>
            <button
              type="submit"
              disabled={loading}
              className="rounded bg-zinc-900 px-4 py-2 text-sm text-white disabled:opacity-60 dark:bg-zinc-100 dark:text-zinc-900"
            >
              {loading ? (reintento ? "Reenviando..." : "Enviando...") : reintento ? "Reenviar solicitud" : "Enviar solicitud"}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}