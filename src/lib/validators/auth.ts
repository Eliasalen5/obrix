import { z } from "zod";

const emailSchema = z.string().trim().toLowerCase().email("Email inválido");

export const registerSchema = z
  .object({
    email: emailSchema,
    password: z.string().min(8, "Mínimo 8 caracteres"),
    confirmPassword: z.string().min(8, "Mínimo 8 caracteres"),
    nombre: z.string().trim().min(2, "Nombre requerido (mínimo 2 caracteres)"),
    telefono: z
      .string()
      .trim()
      .min(6, "Teléfono requerido")
      .max(40, "Máximo 40 caracteres")
      .optional()
      .or(z.literal("")),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Las contraseñas no coinciden",
    path: ["confirmPassword"],
  });

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Contraseña requerida"),
});

function coordenada(min: number, max: number, mensaje: string) {
  return z.preprocess(
    (value) =>
      value == null || (typeof value === "string" && value.trim() === "")
        ? undefined
        : value,
    z.coerce.number().finite(mensaje).min(min).max(max),
  );
}

const latitudSchema = coordenada(-90, 90, "Latitud inválida");
const longitudSchema = coordenada(-180, 180, "Longitud inválida");

const latitudArgentinaSchema = coordenada(-55, -21, "Latitud fuera de Argentina");
const longitudArgentinaSchema = coordenada(-74, -53, "Longitud fuera de Argentina");

export const registroClienteSchema = z
  .object({
    email: emailSchema,
    password: z.string().min(8, "Mínimo 8 caracteres"),
    confirmPassword: z.string().min(8, "Mínimo 8 caracteres"),
    nombre: z.string().trim().min(2, "Nombre requerido (mínimo 2 caracteres)"),
    telefono: z
      .string()
      .trim()
      .min(6, "Teléfono inválido")
      .max(40, "Máximo 40 caracteres")
      .optional()
      .or(z.literal("")),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Las contraseñas no coinciden",
    path: ["confirmPassword"],
  });

export const direccionComercioSchema = z.object({
  direccion: z.string().trim().min(5, "Dirección requerida (mínimo 5 caracteres)").max(200),
  provincia: z.string().trim().min(2, "Provincia requerida").max(80),
  localidad: z.string().trim().min(2, "Localidad requerida").max(80),
  lat: latitudArgentinaSchema,
  lng: longitudArgentinaSchema,
  placeId: z.string().trim().optional(),
  direccionConfirmada: z.boolean().default(false),
});

export type DireccionComercioInput = z.infer<typeof direccionComercioSchema>;

export const categoriaComercioSchema = z.object({
  categoriaId: z.string().trim().min(1, "Categoría requerida"),
  subcategoriaId: z.string().trim().optional(),
});

export type CategoriaComercioInput = z.infer<typeof categoriaComercioSchema>;

const solicitudAltaComercioBase = z.object({
  // Datos del titular
  email: emailSchema,
  password: z.string().min(8, "Mínimo 8 caracteres"),
  confirmPassword: z.string().min(8, "Mínimo 8 caracteres"),
  nombreTitular: z
    .string()
    .trim()
    .min(2, "Nombre del titular requerido (mínimo 2 caracteres)"),
  telefonoTitular: z
    .string()
    .trim()
    .min(6, "Teléfono del titular requerido")
    .max(40, "Máximo 40 caracteres"),

  // Datos del comercio
  nombreFantasia: z
    .string()
    .trim()
    .min(2, "Nombre de fantasía requerido (mínimo 2 caracteres)")
    .max(120, "Máximo 120 caracteres"),
  razonSocial: z.string().trim().max(160, "Máximo 160 caracteres").optional().or(z.literal("")),
  cuit: z
    .string()
    .trim()
    .regex(/^(\d{2}-\d{8}-\d{1}|\d{11})$/, "CUIT inválido (formato 00-00000000-0 o 00000000000)")
    .optional()
    .or(z.literal("")),
  direccion: direccionComercioSchema,
  telefonoComercial: z
    .string()
    .trim()
    .min(6, "Teléfono comercial requerido")
    .max(40, "Máximo 40 caracteres"),
  telefonoComercialEsTitular: z.boolean().default(false),
  categorias: z.array(categoriaComercioSchema).min(1, "Seleccioná al menos una categoría").max(5),
});

export const solicitudAltaComercioSchema = solicitudAltaComercioBase.refine(
  (data) => data.password === data.confirmPassword,
  {
    message: "Las contraseñas no coinciden",
    path: ["confirmPassword"],
  },
);

export const solicitudAltaComercioPaso1Schema = solicitudAltaComercioBase
  .pick({
    email: true,
    password: true,
    confirmPassword: true,
    nombreTitular: true,
    telefonoTitular: true,
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Las contraseñas no coinciden",
    path: ["confirmPassword"],
  });

export const actualizacionSolicitudAltaComercioSchema =
  solicitudAltaComercioBase.omit({
    email: true,
    password: true,
    confirmPassword: true,
  });

export const actualizacionSolicitudAltaComercioPaso1Schema =
  actualizacionSolicitudAltaComercioSchema.pick({
    nombreTitular: true,
    telefonoTitular: true,
  });

export const rechazarSolicitudAltaSchema = z.object({
  motivo: z.string().trim().min(5, "Motivo requerido (mínimo 5 caracteres)").max(500),
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type RegistroClienteInput = z.infer<typeof registroClienteSchema>;
export type SolicitudAltaComercioInput = z.infer<typeof solicitudAltaComercioSchema>;
export type ActualizacionSolicitudAltaComercioInput = z.infer<
  typeof actualizacionSolicitudAltaComercioSchema
>;
export type RechazarSolicitudAltaInput = z.infer<typeof rechazarSolicitudAltaSchema>;

/** Alta de comercio: los datos del titular (usuario) y los del local, en un solo envío. */
export const registroComercioSchema = z
  .object({
    nombre: z.string().trim().min(2, "Nombre del titular requerido (mínimo 2 caracteres)").max(120),
    email: emailSchema,
    telefono: z.string().trim().min(6, "Teléfono requerido").max(40, "Máximo 40 caracteres"),
    password: z.string().min(8, "Mínimo 8 caracteres"),
    confirmPassword: z.string().min(8, "Mínimo 8 caracteres"),
    nombreLocal: z.string().trim().min(2, "Nombre del comercio requerido (mínimo 2 caracteres)").max(120, "Máximo 120 caracteres"),
    razonSocial: z.string().trim().max(160, "Máximo 160 caracteres").optional().or(z.literal("")),
    cuit: z
      .string()
      .trim()
      .regex(/^(\d{2}-\d{8}-\d{1}|\d{11})$/, "CUIT inválido (00-00000000-0 o 11 números)")
      .optional()
      .or(z.literal("")),
    direccion: z.string().trim().min(5, "Dirección requerida (mínimo 5 caracteres)").max(200),
    localidad: z.string().trim().min(2, "Localidad requerida").max(80),
    telefonoLocal: z.string().trim().max(40, "Máximo 40 caracteres").optional().or(z.literal("")),
  })
  .refine((d) => d.password === d.confirmPassword, {
    message: "Las contraseñas no coinciden",
    path: ["confirmPassword"],
  });

export type RegistroComercioInput = z.infer<typeof registroComercioSchema>;
