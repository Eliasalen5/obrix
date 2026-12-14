"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import { getPublicConfig } from "@/lib/services/geocoding.service";
import type { LugarGeocodificado, DireccionComponentes } from "@/lib/services/geocoding.service";

type Props = {
  value: string;
  onChange: (value: string) => void;
  onPlaceSelect?: (lugar: LugarGeocodificado) => void;
  error?: string;
  disabled?: boolean;
  placeholder?: string;
};

const GOOGLE_MAPS_URL = "https://maps.googleapis.com/maps/api/js";

interface GoogleMapsWindow extends Window {
  google: GoogleMapsNamespace;
}

interface GoogleMapsNamespace {
  maps: {
    places: {
      Autocomplete: new (inputField: HTMLInputElement, opts?: AutocompleteOptions) => Autocomplete;
    };
    event: {
      clearInstanceListeners: (instance: any) => void;
    };
  };
}

interface AutocompleteOptions {
  types?: string[];
  componentRestrictions?: { country: string | string[] };
  fields?: string[];
}

interface Autocomplete {
  addListener(eventName: string, handler: () => void): void;
  getPlace(): PlaceResult;
}

interface PlaceResult {
  place_id?: string;
  formatted_address?: string;
  geometry?: {
    location: LatLng;
    viewport?: LatLngBounds;
  };
  address_components?: AddressComponent[];
}

interface AddressComponent {
  long_name: string;
  short_name: string;
  types: string[];
}

interface LatLng {
  lat(): number;
  lng(): number;
}

interface LatLngBounds {
  getNorthEast(): LatLng;
  getSouthWest(): LatLng;
}

export default function DireccionConAutocompletado({
  value,
  onChange,
  onPlaceSelect,
  error,
  disabled = false,
  placeholder = "Escribí la dirección del local...",
}: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const autocompleteRef = useRef<Autocomplete | null>(null);
  const [scriptCargado, setScriptCargado] = useState(false);
  const [errorScript, setErrorScript] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const win = window as unknown as GoogleMapsWindow;
    if (win.google?.maps?.places) {
      setScriptCargado(true);
      return;
    }

    const existingScript = document.querySelector<HTMLScriptElement>(
      'script[src^="https://maps.googleapis.com/maps/api/js"]'
    );
    if (existingScript) {
      existingScript.addEventListener("load", () => setScriptCargado(true));
      existingScript.addEventListener("error", () =>
        setErrorScript("No se pudo cargar Google Maps")
      );
      return;
    }

    const config = getPublicConfig();
    const params = new URLSearchParams({
      key: config.apiKey,
      libraries: config.libraries.join(","),
      region: config.region,
      language: config.language,
    });

    const script = document.createElement("script");
    script.src = `${GOOGLE_MAPS_URL}?${params.toString()}`;
    script.async = true;
    script.defer = true;
    script.onload = () => setScriptCargado(true);
    script.onerror = () => setErrorScript("Error cargando Google Maps");
    document.head.appendChild(script);

    return () => {
      if (script.parentNode) {
        script.parentNode.removeChild(script);
      }
    };
  }, []);

  useEffect(() => {
    if (!scriptCargado || !inputRef.current || autocompleteRef.current) return;

    const win = window as unknown as GoogleMapsWindow;
    const autocomplete = new win.google.maps.places.Autocomplete(inputRef.current, {
      types: ["geocode", "establishment"],
      componentRestrictions: { country: "ar" },
      fields: [
        "place_id",
        "formatted_address",
        "geometry",
        "address_components",
        "viewport",
      ],
    });

    autocomplete.addListener("place_changed", () => {
      const place = autocomplete.getPlace();
      if (!place.geometry || !place.place_id) return;

      const componentes: DireccionComponentes = {
        calle: "",
        altura: "",
        localidad: "",
        provincia: "",
        codigoPostal: "",
        pais: "",
      };

      for (const comp of place.address_components ?? []) {
        const types = comp.types;
        const longName = comp.long_name;
        const shortName = comp.short_name;

        if (types.includes("route")) componentes.calle = longName;
        if (types.includes("street_number")) componentes.altura = longName;
        if (types.includes("locality") || types.includes("postal_town"))
          componentes.localidad = longName;
        if (types.includes("administrative_area_level_1"))
          componentes.provincia = longName;
        if (types.includes("postal_code")) componentes.codigoPostal = longName;
        if (types.includes("country")) componentes.pais = shortName.toUpperCase();
      }

      const lugar: LugarGeocodificado = {
        placeId: place.place_id,
        direccionFormateada: place.formatted_address ?? "",
        componentes,
        lat: place.geometry.location.lat(),
        lng: place.geometry.location.lng(),
        viewport: place.geometry.viewport
          ? {
              northeast: {
                lat: place.geometry.viewport.getNorthEast().lat(),
                lng: place.geometry.viewport.getNorthEast().lng(),
              },
              southwest: {
                lat: place.geometry.viewport.getSouthWest().lat(),
                lng: place.geometry.viewport.getSouthWest().lng(),
              },
            }
          : undefined,
      };

      onPlaceSelect?.(lugar);
    });

    autocompleteRef.current = autocomplete;

    return () => {
      if (autocompleteRef.current) {
        win.google.maps.event.clearInstanceListeners(autocompleteRef.current);
        autocompleteRef.current = null;
      }
    };
  }, [scriptCargado, onPlaceSelect]);

  const handleChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      onChange(e.target.value);
    },
    [onChange]
  );

  if (errorScript) {
    return (
      <div>
        <input
          ref={inputRef}
          type="text"
          value={value}
          onChange={handleChange}
          disabled={disabled}
          placeholder={placeholder}
          className="w-full rounded border bg-white px-3 py-2 text-sm dark:bg-zinc-900"
          aria-invalid={error ? "true" : "false"}
        />
        <p className="mt-1 text-xs text-red-600">{errorScript}</p>
        {error && <p className="mt-1 text-xs text-red-600">{error}</p>}
      </div>
    );
  }

  return (
    <div className="relative">
      <input
        ref={inputRef}
        type="text"
        value={value}
        onChange={handleChange}
        disabled={disabled || !scriptCargado}
        placeholder={scriptCargado ? placeholder : "Cargando sugerencias..."}
        autoComplete="street-address"
        className={`w-full rounded border bg-white px-3 py-2 text-sm dark:bg-zinc-900 ${
          error
            ? "border-red-500 dark:border-red-500"
            : "border-zinc-300 dark:border-zinc-700"
        } ${disabled ? "opacity-60 cursor-not-allowed" : ""}`}
        aria-invalid={error ? "true" : "false"}
        aria-describedby={error ? "direccion-error" : undefined}
      />
      {!scriptCargado && !errorScript && (
        <div className="absolute inset-0 flex items-center justify-center bg-white/50 dark:bg-zinc-900/50 rounded">
          <div className="flex items-center gap-2 text-sm text-zinc-600 dark:text-zinc-400">
            <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24">
              <circle
                className="opacity-25"
                cx="12"
                cy="12"
                r="10"
                stroke="currentColor"
                strokeWidth="4"
                fill="none"
              />
              <path
                className="opacity-75"
                fill="currentColor"
                d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
              />
            </svg>
            <span>Cargando autocompletado...</span>
          </div>
        </div>
      )}
      {error && (
        <p id="direccion-error" className="mt-1 text-sm text-red-600" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}