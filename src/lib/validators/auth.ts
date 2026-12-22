import { z } from "zod";
import { zonaSchema } from "@/lib/zonas";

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
    /** La Consola recomienda locales de esta zona. */
    zona: zonaSchema,
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Las contraseñas no coinciden",
    path: ["confirmPassword"],
  });

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type RegistroClienteInput = z.infer<typeof registroClienteSchema>;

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
    zona: zonaSchema,
    telefonoLocal: z.string().trim().max(40, "Máximo 40 caracteres").optional().or(z.literal("")),
  })
  .refine((d) => d.password === d.confirmPassword, {
    message: "Las contraseñas no coinciden",
    path: ["confirmPassword"],
  });

export type RegistroComercioInput = z.infer<typeof registroComercioSchema>;

/** Datos del perfil que se cambian sin volver a pedir la contraseña. La zona es opcional: solo la usan los clientes. */
export const perfilSchema = z.object({
  nombre: z.string().trim().min(2, "Nombre requerido (mínimo 2 caracteres)").max(120, "Máximo 120 caracteres"),
  telefono: z.string().trim().min(6, "Teléfono inválido").max(40, "Máximo 40 caracteres").or(z.literal("")),
  zona: zonaSchema.optional(),
});

/** El email es con lo que se ingresa: cambiarlo pide la contraseña. */
export const cambioEmailSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Contraseña requerida"),
});

export const cambioPasswordSchema = z
  .object({
    actual: z.string().min(1, "Contraseña requerida"),
    nueva: z.string().min(8, "Mínimo 8 caracteres"),
    confirmar: z.string(),
  })
  .refine((d) => d.nueva === d.confirmar, { message: "Las contraseñas no coinciden", path: ["confirmar"] })
  .refine((d) => d.nueva !== d.actual, { message: "Elegí una distinta de la actual", path: ["nueva"] });

export type PerfilInput = z.infer<typeof perfilSchema>;
export type CambioEmailInput = z.infer<typeof cambioEmailSchema>;
export type CambioPasswordInput = z.infer<typeof cambioPasswordSchema>;

/** Cambio de zona del perfil (cualquier usuario con sesión). */
export const zonaUsuarioSchema = z.object({ zona: zonaSchema });
