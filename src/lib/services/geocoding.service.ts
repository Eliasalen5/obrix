import { Prisma } from "@/generated/prisma/client";

export type DireccionComponentes = {
  calle: string;
  altura: string;
  localidad: string;
  provincia: string;
  codigoPostal: string;
  pais: string;
};

export type LugarGeocodificado = {
  placeId: string;
  direccionFormateada: string;
  componentes: DireccionComponentes;
  lat: number;
  lng: number;
  viewport?: {
    northeast: { lat: number; lng: number };
    southwest: { lat: number; lng: number };
  };
};

export type AutocompletePrediccion = {
  placeId: string;
  descripcion: string;
  descripcionPrincipal: string;
  descripcionSecundaria: string;
  tipos: string[];
};

const GOOGLE_PLACES_BASE = "https://maps.googleapis.com/maps/api/place";
const GEOCODING_BASE = "https://maps.googleapis.com/maps/api/geocode/json";

function getApiKey(): string {
  const key = process.env.GOOGLE_PLACES_API_KEY;
  if (!key) {
    throw new Error("GOOGLE_PLACES_API_KEY no configurada");
  }
  return key;
}

function getPublicApiKey(): string {
  const key = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
  if (!key) {
    throw new Error("NEXT_PUBLIC_GOOGLE_MAPS_API_KEY no configurada");
  }
  return key;
}

export async function autocompletePlaces(
  input: string,
  sessionToken?: string
): Promise<AutocompletePrediccion[]> {
  const params = new URLSearchParams({
    input,
    key: getApiKey(),
    language: "es",
    components: "country:ar",
    types: "geocode|establishment",
    strictbounds: "true",
  });
  if (sessionToken) {
    params.set("sessiontoken", sessionToken);
  }

  const response = await fetch(
    `${GOOGLE_PLACES_BASE}/autocomplete/json?${params.toString()}`,
    { next: { revalidate: 0 } }
  );

  if (!response.ok) {
    throw new Error(`Error en Places Autocomplete: ${response.status}`);
  }

  const data = await response.json();

  if (data.status === "REQUEST_DENIED") {
    throw new Error(`Places API denegada: ${data.error_message}`);
  }
  if (data.status === "OVER_QUERY_LIMIT") {
    throw new Error("Cuota de Places API excedida");
  }
  if (data.status !== "OK" && data.status !== "ZERO_RESULTS") {
    throw new Error(`Places API error: ${data.status}`);
  }

  return (data.predictions ?? []).map((p: any) => ({
    placeId: p.place_id,
    descripcion: p.description,
    descripcionPrincipal: p.structured_formatting?.main_text ?? p.description,
    descripcionSecundaria: p.structured_formatting?.secondary_text ?? "",
    tipos: p.types ?? [],
  }));
}

export async function getPlaceDetails(placeId: string, sessionToken?: string): Promise<LugarGeocodificado> {
  const params = new URLSearchParams({
    place_id: placeId,
    key: getApiKey(),
    language: "es",
    fields: "formatted_address,geometry,address_component,place_id,viewport",
  });
  if (sessionToken) {
    params.set("sessiontoken", sessionToken);
  }

  const response = await fetch(
    `${GOOGLE_PLACES_BASE}/details/json?${params.toString()}`,
    { next: { revalidate: 0 } }
  );

  if (!response.ok) {
    throw new Error(`Error en Place Details: ${response.status}`);
  }

  const data = await response.json();

  if (data.status === "REQUEST_DENIED") {
    throw new Error(`Places API denegada: ${data.error_message}`);
  }
  if (data.status !== "OK") {
    throw new Error(`Place Details error: ${data.status}`);
  }

  const result = data.result;
  const componentes = extraerComponentes(result.address_components ?? []);

  return {
    placeId: result.place_id,
    direccionFormateada: result.formatted_address,
    componentes,
    lat: result.geometry.location.lat,
    lng: result.geometry.location.lng,
    viewport: result.geometry.viewport,
  };
}

export async function geocodeAddress(direccion: string): Promise<LugarGeocodificado[]> {
  const params = new URLSearchParams({
    address: direccion,
    key: getApiKey(),
    language: "es",
    region: "ar",
  });

  const response = await fetch(`${GEOCODING_BASE}?${params.toString()}`, {
    next: { revalidate: 0 },
  });

  if (!response.ok) {
    throw new Error(`Error en Geocoding: ${response.status}`);
  }

  const data = await response.json();

  if (data.status === "REQUEST_DENIED") {
    throw new Error(`Geocoding API denegada: ${data.error_message}`);
  }
  if (data.status === "OVER_QUERY_LIMIT") {
    throw new Error("Cuota de Geocoding API excedida");
  }
  if (data.status !== "OK" && data.status !== "ZERO_RESULTS") {
    throw new Error(`Geocoding API error: ${data.status}`);
  }

  return (data.results ?? []).map((r: any) => {
    const componentes = extraerComponentes(r.address_components ?? []);
    return {
      placeId: r.place_id,
      direccionFormateada: r.formatted_address,
      componentes,
      lat: r.geometry.location.lat,
      lng: r.geometry.location.lng,
      viewport: r.geometry.viewport,
    };
  });
}

function extraerComponentes(addressComponents: any[]): DireccionComponentes {
  const componentes: DireccionComponentes = {
    calle: "",
    altura: "",
    localidad: "",
    provincia: "",
    codigoPostal: "",
    pais: "",
  };

  for (const comp of addressComponents) {
    const types = comp.types;
    const longName = comp.long_name;
    const shortName = comp.short_name;

    if (types.includes("route")) {
      componentes.calle = longName;
    }
    if (types.includes("street_number")) {
      componentes.altura = longName;
    }
    if (types.includes("locality") || types.includes("postal_town")) {
      componentes.localidad = longName;
    }
    if (types.includes("administrative_area_level_1")) {
      componentes.provincia = longName;
    }
    if (types.includes("postal_code")) {
      componentes.codigoPostal = longName;
    }
    if (types.includes("country")) {
      componentes.pais = shortName.toUpperCase();
    }
  }

  return componentes;
}

export function construirDireccionSimple(componentes: DireccionComponentes): string {
  const partes = [];
  if (componentes.calle) partes.push(componentes.calle);
  if (componentes.altura) partes.push(componentes.altura);
  if (componentes.localidad) partes.push(componentes.localidad);
  if (componentes.provincia) partes.push(componentes.provincia);
  if (componentes.codigoPostal) partes.push(componentes.codigoPostal);
  return partes.join(", ");
}

export function esUbicacionArgentina(lat: number, lng: number): boolean {
  return lat >= -55 && lat <= -21 && lng >= -74 && lng <= -53;
}

export function calcularDistanciaMetros(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const RADIO_TIERRA_M = 6371000;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return RADIO_TIERRA_M * c;
}

export type GeocodingError = {
  code: "API_KEY_MISSING" | "REQUEST_DENIED" | "OVER_QUERY_LIMIT" | "NETWORK_ERROR" | "INVALID_REQUEST" | "UNKNOWN";
  message: string;
  originalError?: Error;
};

export function handleGeocodingError(error: unknown): GeocodingError {
  if (error instanceof Error) {
    const msg = error.message.toLowerCase();
    if (msg.includes("no configurada")) {
      return { code: "API_KEY_MISSING", message: "Clave de API no configurada en el servidor", originalError: error };
    }
    if (msg.includes("denegada")) {
      return { code: "REQUEST_DENIED", message: "La API de Google Places rechazó la solicitud", originalError: error };
    }
    if (msg.includes("excedida") || msg.includes("over_query_limit")) {
      return { code: "OVER_QUERY_LIMIT", message: "Cuota de API excedida. Intente más tarde.", originalError: error };
    }
    if (msg.includes("network") || msg.includes("fetch")) {
      return { code: "NETWORK_ERROR", message: "Error de red al consultar el servicio de geocodificación", originalError: error };
    }
    return { code: "UNKNOWN", message: error.message, originalError: error };
  }
  return { code: "UNKNOWN", message: "Error desconocido en geocodificación" };
}

export function getPublicConfig() {
  return {
    apiKey: getPublicApiKey(),
    libraries: ["places"],
    region: "ar",
    language: "es",
  };
}