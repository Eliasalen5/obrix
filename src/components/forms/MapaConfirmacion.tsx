"use client";

import { useEffect, useRef, useState } from "react";

type Props = {
  lat: number;
  lng: number;
  onPositionChange: (lat: number, lng: number) => void;
  confirmada?: boolean;
  className?: string;
  altura?: number;
};

const OSM_TILE_URL = "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png";
const OSM_ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

export default function MapaConfirmacion({
  lat,
  lng,
  onPositionChange,
  confirmada = false,
  className = "",
  altura = 300,
}: Props) {
  const mapRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<any>(null);
  const markerRef = useRef<any>(null);
  const [mapaListo, setMapaListo] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cargando, setCargando] = useState(true);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (mapaListo) return;

    const initMap = async () => {
      try {
        const L = await import("leaflet");
        const { default: markerIcon } = await import("leaflet/dist/images/marker-icon.png");
        const { default: markerShadow } = await import("leaflet/dist/images/marker-shadow.png");
        const { default: markerIcon2x } = await import("leaflet/dist/images/marker-icon-2x.png");

        delete (L.Icon.Default.prototype as any)._getIconUrl;
        L.Icon.Default.mergeOptions({
          iconRetinaUrl: markerIcon2x,
          iconUrl: markerIcon,
          shadowUrl: markerShadow,
        });

        if (!mapRef.current) return;

        const map = L.map(mapRef.current, {
          center: [lat, lng],
          zoom: 17,
          zoomControl: true,
          scrollWheelZoom: false,
          touchZoom: true,
        });

        L.tileLayer(OSM_TILE_URL, {
          attribution: OSM_ATTRIBUTION,
          maxZoom: 19,
        }).addTo(map);

        const marker = L.marker([lat, lng], {
          draggable: true,
          title: "Ubicación del comercio - Arrastrá para ajustar",
        }).addTo(map);

        marker.on("dragend", (e: any) => {
          const pos = e.target.getLatLng();
          onPositionChange(pos.lat, pos.lng);
        });

        map.on("click", (e: any) => {
          marker.setLatLng(e.latlng);
          onPositionChange(e.latlng.lat, e.latlng.lng);
        });

        mapInstanceRef.current = map;
        markerRef.current = marker;
        setMapaListo(true);
        setCargando(false);
      } catch (err) {
        setError("No se pudo cargar el mapa");
        setCargando(false);
        console.error(err);
      }
    };

    initMap();

    return () => {
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }
    };
  }, [lat, lng, onPositionChange, mapaListo]);

  useEffect(() => {
    if (mapaListo && markerRef.current && mapInstanceRef.current) {
      markerRef.current.setLatLng([lat, lng]);
      mapInstanceRef.current.setView([lat, lng], 17, { animate: true });
    }
  }, [lat, lng, mapaListo]);

  if (cargando) {
    return (
      <div
        className={`relative rounded-lg border border-zinc-200 dark:border-zinc-700 overflow-hidden ${className}`}
        style={{ height: altura }}
      >
        <div className="absolute inset-0 flex items-center justify-center bg-zinc-100 dark:bg-zinc-800">
          <div className="flex flex-col items-center gap-2 text-sm text-zinc-600 dark:text-zinc-400">
            <svg className="animate-spin h-6 w-6" viewBox="0 0 24 24">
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
            <span>Cargando mapa...</span>
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div
        className={`relative rounded-lg border border-zinc-200 dark:border-zinc-700 overflow-hidden ${className}`}
        style={{ height: altura }}
      >
        <div className="absolute inset-0 flex items-center justify-center bg-zinc-100 dark:bg-zinc-800 p-4 text-center">
          <p className="text-sm text-red-600 dark:text-red-400">{error}</p>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`relative rounded-lg border border-zinc-200 dark:border-zinc-700 overflow-hidden ${className}`}
      style={{ height: altura }}
    >
      <div ref={mapRef} className="w-full h-full" />
      {confirmada && (
        <div className="absolute top-2 right-2 z-10">
          <span className="inline-flex items-center gap-1 rounded-full bg-green-100 px-2.5 py-0.5 text-xs font-medium text-green-800 dark:bg-green-900/30 dark:text-green-400">
            <svg className="h-3 w-3" viewBox="0 0 20 20" fill="currentColor">
              <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
            </svg>
            Ubicación confirmada
          </span>
        </div>
      )}
      <div className="absolute bottom-2 left-2 right-2 z-10 px-2">
        <p className="text-xs text-zinc-600 dark:text-zinc-400 text-center bg-white/90 dark:bg-zinc-900/90 rounded px-2 py-1">
          Hacé clic en el mapa o arrastrá el marcador para ajustar la ubicación exacta de la entrada del comercio
        </p>
      </div>
    </div>
  );
}