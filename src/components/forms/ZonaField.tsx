"use client";

import { ZONAS } from "@/lib/zonas";

type ZonaFieldProps = {
  id: string;
  label?: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  hint?: string;
  required?: boolean;
  disabled?: boolean;
};

/** Selector de zona (lista fija de ZONAS), con el mismo aspecto que FormField. */
export default function ZonaField({ id, label = "Zona", value, onChange, error, hint, required = false, disabled = false }: ZonaFieldProps) {
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(" ") || undefined;
  return (
    <div>
      <label className="block text-sm font-medium" htmlFor={id}>
        {label}
        {required && (
          <span aria-hidden="true" className="ml-1 text-red-600">
            *
          </span>
        )}
      </label>
      <select
        id={id}
        name={id}
        required={required}
        disabled={disabled}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        className={`mt-1 w-full rounded border bg-white px-3 py-2 text-sm dark:bg-zinc-900 ${
          error ? "border-red-500 dark:border-red-500" : "border-zinc-300 dark:border-zinc-700"
        } ${disabled ? "cursor-not-allowed opacity-60" : ""}`}
      >
        <option value="">Elegí tu zona</option>
        {ZONAS.map((zona) => (
          <option key={zona} value={zona}>
            {zona}
          </option>
        ))}
      </select>
      {hint && (
        <p id={hintId} className="mt-1 text-xs text-zinc-500">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} role="alert" className="mt-1 text-sm text-red-600">
          {error}
        </p>
      )}
    </div>
  );
}
