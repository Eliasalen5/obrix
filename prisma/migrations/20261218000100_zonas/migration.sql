-- Zonas fijas en lugar de coordenadas: el cliente tiene una zona en su perfil y el local la suya.
-- La Consola recomienda solo locales de la zona del cliente (sin distancias).

-- Usuario: zona del perfil ("" mientras no elija)
ALTER TABLE "Usuario" ADD COLUMN "zona" TEXT NOT NULL DEFAULT '';

-- Local: la localidad (texto libre) pasa a ser la zona; se quitan las coordenadas
ALTER TABLE "obrix_locales" RENAME COLUMN "localidad" TO "zona";
ALTER TABLE "obrix_locales" DROP COLUMN "lat";
ALTER TABLE "obrix_locales" DROP COLUMN "lng";
