"use client";

import { useEffect, useState, useCallback } from "react";
import { request } from "@/lib/api/httpClient";
import type { CategoriaComercioInput } from "@/lib/validators/auth";

type CategoriaConSubs = {
  id: string;
  nombre: string;
  orden: number;
  subcategorias: { id: string; nombre: string; orden: number }[];
};

type Props = {
  value: CategoriaComercioInput[];
  onChange: (value: CategoriaComercioInput[]) => void;
  error?: string;
  disabled?: boolean;
  maxSeleccion?: number;
};

export default function CategoriaSelector({
  value,
  onChange,
  error,
  disabled = false,
  maxSeleccion = 5,
}: Props) {
  const [categorias, setCategorias] = useState<CategoriaConSubs[]>([]);
  const [cargando, setCargando] = useState(true);
  const [categoriaAbierta, setCategoriaAbierta] = useState<string | null>(null);
  const [errorCarga, setErrorCarga] = useState<string | null>(null);

  useEffect(() => {
    async function cargarCategorias() {
      try {
        const res = await request<CategoriaConSubs[]>("/api/v1/public/categorias");
        if (!res.ok) throw new Error(res.error ?? "Error cargando categorías");
        setCategorias(res.data ?? []);
      } catch (err) {
        setErrorCarga("No se pudieron cargar las categorías");
        console.error(err);
      } finally {
        setCargando(false);
      }
    }
    cargarCategorias();
  }, []);

  const handleToggleCategoria = useCallback((categoriaId: string) => {
    setCategoriaAbierta((prev) => (prev === categoriaId ? null : categoriaId));
  }, []);

  const handleSelectSubcategoria = useCallback(
    (categoriaId: string, subcategoriaId?: string) => {
      const nuevaSeleccion = [...value];
      const indiceExistente = nuevaSeleccion.findIndex((c) => c.categoriaId === categoriaId);

      if (indiceExistente >= 0) {
        if (subcategoriaId === nuevaSeleccion[indiceExistente].subcategoriaId) {
          nuevaSeleccion.splice(indiceExistente, 1);
        } else {
          nuevaSeleccion[indiceExistente] = { categoriaId, subcategoriaId };
        }
      } else {
        if (nuevaSeleccion.length >= maxSeleccion) {
          alert(`Máximo ${maxSeleccion} categorías permitidas`);
          return;
        }
        nuevaSeleccion.push({ categoriaId, subcategoriaId });
      }

      onChange(nuevaSeleccion);
      setCategoriaAbierta(null);
    },
    [value, onChange, maxSeleccion]
  );

  const estaSeleccionada = useCallback(
    (categoriaId: string, subcategoriaId?: string) => {
      const sel = value.find((c) => c.categoriaId === categoriaId);
      return sel !== undefined && sel.subcategoriaId === subcategoriaId;
    },
    [value]
  );

  const puedeAgregarMas = value.length < maxSeleccion;

  if (cargando) {
    return (
      <div className="space-y-2">
        <div className="h-10 rounded border border-zinc-300 dark:border-zinc-700 animate-pulse bg-zinc-100 dark:bg-zinc-800" />
        <div className="h-10 rounded border border-zinc-300 dark:border-zinc-700 animate-pulse bg-zinc-100 dark:bg-zinc-800" />
      </div>
    );
  }

  if (errorCarga) {
    return (
      <div className="text-sm text-red-600 dark:text-red-400">
        {errorCarga}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {value.map((cat, idx) => {
          const catData = categorias.find((c) => c.id === cat.categoriaId);
          const subData = cat.subcategoriaId
            ? catData?.subcategorias.find((s) => s.id === cat.subcategoriaId)
            : null;
          return (
            <span
              key={`${cat.categoriaId}-${cat.subcategoriaId ?? "none"}-${idx}`}
              className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-800 dark:bg-blue-900/30 dark:text-blue-300"
            >
              <span>{catData?.nombre ?? "Categoría"}</span>
              {subData && (
                <>
                  <span className="text-blue-600 dark:text-blue-400">/</span>
                  <span>{subData.nombre}</span>
                </>
              )}
              <button
                type="button"
                onClick={() => handleSelectSubcategoria(cat.categoriaId)}
                className="ml-1 rounded hover:bg-blue-100 dark:hover:bg-blue-800 p-0.5"
                aria-label="Quitar categoría"
              >
                <svg className="h-3 w-3" viewBox="0 0 20 20" fill="currentColor">
                  <path d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" />
                </svg>
              </button>
            </span>
          );
        })}
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {categorias.map((cat) => (
          <div
            key={cat.id}
            className={`rounded-lg border p-3 transition-colors ${
              categoriaAbierta === cat.id
                ? "border-blue-500 bg-blue-50 dark:bg-blue-900/20"
                : "border-zinc-200 dark:border-zinc-700 hover:border-zinc-300 dark:hover:border-zinc-600"
            }`}
          >
            <button
              type="button"
              onClick={() => handleToggleCategoria(cat.id)}
              disabled={disabled}
              className="w-full flex items-center justify-between font-medium text-sm text-zinc-900 dark:text-zinc-100"
            >
              <span>{cat.nombre}</span>
              <svg
                className={`h-4 w-4 text-zinc-500 transition-transform ${categoriaAbierta === cat.id ? "rotate-180" : ""}`}
                viewBox="0 0 20 20"
                fill="currentColor"
              >
                <path d="M5.293 7.293a1 1 0 011.414 0L10 10.586l3.293-3.293a1 1 0 111.414 1.414l-4 4a1 1 0 01-1.414 0l-4-4a1 1 0 010-1.414z" />
              </svg>
            </button>

            {categoriaAbierta === cat.id && (
              <div className="mt-2 space-y-1.5">
                <button
                  type="button"
                  onClick={() => handleSelectSubcategoria(cat.id, undefined)}
                  disabled={disabled || (!puedeAgregarMas && !estaSeleccionada(cat.id, undefined))}
                  className={`w-full text-left px-2 py-1.5 text-sm rounded transition-colors ${
                    estaSeleccionada(cat.id, undefined)
                      ? "bg-blue-100 text-blue-900 dark:bg-blue-900/30 dark:text-blue-300"
                      : "text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                  } ${!puedeAgregarMas && !estaSeleccionada(cat.id, undefined) ? "opacity-50 cursor-not-allowed" : ""}`}
                >
                  Solo "{cat.nombre}" (sin subcategoría)
                </button>
                {cat.subcategorias.map((sub) => (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => handleSelectSubcategoria(cat.id, sub.id)}
                    disabled={disabled || (!puedeAgregarMas && !estaSeleccionada(cat.id, sub.id))}
                    className={`w-full text-left px-2 py-1.5 text-sm rounded transition-colors pl-6 ${
                      estaSeleccionada(cat.id, sub.id)
                        ? "bg-blue-100 text-blue-900 dark:bg-blue-900/30 dark:text-blue-300"
                        : "text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                    } ${!puedeAgregarMas && !estaSeleccionada(cat.id, sub.id) ? "opacity-50 cursor-not-allowed" : ""}`}
                  >
                    {sub.nombre}
                  </button>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>

      {value.length === 0 && !disabled && (
        <p className="text-xs text-zinc-500 dark:text-zinc-400">
          Seleccioná al menos una categoría para tu comercio
        </p>
      )}

      {error && (
        <p className="text-sm text-red-600 dark:text-red-400" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}