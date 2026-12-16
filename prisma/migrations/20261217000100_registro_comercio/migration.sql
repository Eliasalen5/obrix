-- Alta de comercios con aprobación del admin.
-- Los locales que ya existen pasan a "activo" (siguen funcionando igual); los nuevos nacen "pendiente".

-- AlterTable
ALTER TABLE "Usuario" ADD COLUMN "telefono" TEXT NOT NULL DEFAULT '';

-- AlterTable
ALTER TABLE "obrix_locales" ADD COLUMN "estado" TEXT NOT NULL DEFAULT 'activo';
ALTER TABLE "obrix_locales" ADD COLUMN "cuit" TEXT NOT NULL DEFAULT '';
ALTER TABLE "obrix_locales" ADD COLUMN "razon_social" TEXT NOT NULL DEFAULT '';
ALTER TABLE "obrix_locales" ALTER COLUMN "estado" SET DEFAULT 'pendiente';
