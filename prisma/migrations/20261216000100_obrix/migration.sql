-- CreateExtension
CREATE EXTENSION IF NOT EXISTS "pg_trgm";

-- CreateEnum
CREATE TYPE "obrix_dimension" AS ENUM ('conteo', 'masa', 'volumen', 'longitud', 'superficie');

-- CreateEnum
CREATE TYPE "obrix_tipo_atributo" AS ENUM ('numero', 'texto', 'lista', 'booleano');

-- CreateEnum
CREATE TYPE "obrix_estado_producto" AS ENUM ('provisorio', 'aprobado');

-- CreateEnum
CREATE TYPE "obrix_estado_emparejamiento" AS ENUM ('pendiente', 'propuesto', 'revisado');

-- CreateEnum
CREATE TYPE "obrix_tipo_sinonimo" AS ENUM ('generico', 'marca_como_generico');

-- CreateEnum
CREATE TYPE "obrix_tipo_sugerencia" AS ENUM ('emparejamiento', 'producto_nuevo');

-- CreateEnum
CREATE TYPE "obrix_origen_sugerencia" AS ENUM ('gtin', 'texto', 'reglas', 'ia');

-- CreateEnum
CREATE TYPE "obrix_estado_sugerencia" AS ENUM ('pendiente', 'aceptada', 'editada', 'rechazada', 'reemplazada');

-- AlterTable
ALTER TABLE "Usuario" ADD COLUMN     "localId" INTEGER;

-- CreateTable
CREATE TABLE "obrix_unidades" (
    "codigo" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "simbolo" TEXT NOT NULL,
    "dimension" "obrix_dimension" NOT NULL,
    "factor_base" DECIMAL(20,10) NOT NULL,
    "es_base" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "obrix_unidades_pkey" PRIMARY KEY ("codigo")
);

-- CreateTable
CREATE TABLE "obrix_locales" (
    "id" SERIAL NOT NULL,
    "nombre" TEXT NOT NULL,
    "direccion" TEXT NOT NULL DEFAULT '',
    "localidad" TEXT NOT NULL DEFAULT '',
    "telefono" TEXT NOT NULL DEFAULT '',
    "mapeo_excel" JSONB,
    "lat" DOUBLE PRECISION,
    "lng" DOUBLE PRECISION,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "obrix_locales_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "obrix_marcas" (
    "id" SERIAL NOT NULL,
    "nombre" TEXT NOT NULL,
    "alias" TEXT[] DEFAULT ARRAY[]::TEXT[],

    CONSTRAINT "obrix_marcas_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "obrix_categorias" (
    "id" SERIAL NOT NULL,
    "nombre" TEXT NOT NULL,
    "padre_id" INTEGER,
    "nivel" SMALLINT NOT NULL,
    "etim_codigo" TEXT,
    "orden" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "obrix_categorias_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "obrix_atributos" (
    "id" SERIAL NOT NULL,
    "categoria_id" INTEGER NOT NULL,
    "clave" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "tipo" "obrix_tipo_atributo" NOT NULL,
    "unidad" TEXT,
    "valores" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "obligatorio" BOOLEAN NOT NULL DEFAULT false,
    "filtrable" BOOLEAN NOT NULL DEFAULT false,
    "clave_comparacion" BOOLEAN NOT NULL DEFAULT false,
    "orden" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "obrix_atributos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "obrix_tipos" (
    "id" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "rubro" TEXT NOT NULL,
    "familia" TEXT NOT NULL,
    "categoria_id" INTEGER,
    "unidad_base" TEXT NOT NULL,
    "atributos_fijos" JSONB NOT NULL DEFAULT '{}',
    "activo" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "obrix_tipos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "obrix_productos" (
    "id" SERIAL NOT NULL,
    "nombre" TEXT NOT NULL,
    "marca_id" INTEGER,
    "categoria_id" INTEGER NOT NULL,
    "modelo" TEXT,
    "gtin" TEXT,
    "tipo_id" TEXT,
    "atributos" JSONB NOT NULL DEFAULT '{}',
    "contenido" DECIMAL(14,4) NOT NULL,
    "unidad_codigo" TEXT NOT NULL,
    "estado" "obrix_estado_producto" NOT NULL DEFAULT 'provisorio',
    "textos_alternativos" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "texto_busqueda" TEXT NOT NULL DEFAULT '',
    "creado_por_local_id" INTEGER,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revisado_at" TIMESTAMPTZ(3),

    CONSTRAINT "obrix_productos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "obrix_importaciones" (
    "id" SERIAL NOT NULL,
    "local_id" INTEGER NOT NULL,
    "archivo_nombre" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "filas_totales" INTEGER NOT NULL DEFAULT 0,
    "filas_validas" INTEGER NOT NULL DEFAULT 0,
    "filas_advertencia" INTEGER NOT NULL DEFAULT 0,
    "filas_error" INTEGER NOT NULL DEFAULT 0,
    "ofertas_nuevas" INTEGER NOT NULL DEFAULT 0,
    "ofertas_actualizadas" INTEGER NOT NULL DEFAULT 0,
    "ofertas_no_incluidas" INTEGER NOT NULL DEFAULT 0,
    "mapeo" JSONB NOT NULL DEFAULT '{}',

    CONSTRAINT "obrix_importaciones_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "obrix_ofertas" (
    "id" SERIAL NOT NULL,
    "local_id" INTEGER NOT NULL,
    "producto_id" INTEGER,
    "codigo_local" TEXT NOT NULL,
    "nombre_original" TEXT NOT NULL,
    "marca_texto" TEXT,
    "gtin" TEXT,
    "presentacion" TEXT,
    "descripcion" TEXT,
    "categoria_texto" TEXT,
    "precio" DECIMAL(14,2) NOT NULL,
    "precio_anterior" DECIMAL(14,2),
    "cantidad" DECIMAL(14,4) NOT NULL,
    "unidad_codigo" TEXT NOT NULL,
    "precio_unidad_base" DECIMAL(18,6) NOT NULL,
    "stock" BOOLEAN,
    "avisos_aceptados" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "estado_emparejamiento" "obrix_estado_emparejamiento" NOT NULL DEFAULT 'pendiente',
    "en_ultima_lista" BOOLEAN NOT NULL DEFAULT true,
    "importacion_id" INTEGER,
    "actualizado_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "obrix_ofertas_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "obrix_filas_importacion" (
    "id" SERIAL NOT NULL,
    "importacion_id" INTEGER NOT NULL,
    "numero_fila" INTEGER NOT NULL,
    "datos" JSONB NOT NULL,
    "errores" JSONB NOT NULL DEFAULT '[]',
    "advertencias" JSONB NOT NULL DEFAULT '[]',
    "oferta_id" INTEGER,

    CONSTRAINT "obrix_filas_importacion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "obrix_sinonimos" (
    "id" SERIAL NOT NULL,
    "termino" TEXT NOT NULL,
    "equivale_a" TEXT NOT NULL,
    "tipo" "obrix_tipo_sinonimo" NOT NULL DEFAULT 'generico',

    CONSTRAINT "obrix_sinonimos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "obrix_sugerencias" (
    "id" SERIAL NOT NULL,
    "oferta_id" INTEGER NOT NULL,
    "tipo" "obrix_tipo_sugerencia" NOT NULL,
    "origen" "obrix_origen_sugerencia" NOT NULL,
    "propuesta" JSONB NOT NULL,
    "confianza" DOUBLE PRECISION NOT NULL,
    "motivo" TEXT NOT NULL DEFAULT '',
    "estado" "obrix_estado_sugerencia" NOT NULL DEFAULT 'pendiente',
    "revisado_por" TEXT,
    "revisado_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "obrix_sugerencias_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "obrix_marcas_nombre_key" ON "obrix_marcas"("nombre");

-- CreateIndex
CREATE UNIQUE INDEX "obrix_categorias_padre_id_nombre_key" ON "obrix_categorias"("padre_id", "nombre");

-- CreateIndex
CREATE UNIQUE INDEX "obrix_atributos_categoria_id_clave_key" ON "obrix_atributos"("categoria_id", "clave");

-- CreateIndex
CREATE INDEX "obrix_tipos_categoria_id_idx" ON "obrix_tipos"("categoria_id");

-- CreateIndex
CREATE UNIQUE INDEX "obrix_productos_gtin_key" ON "obrix_productos"("gtin");

-- CreateIndex
CREATE INDEX "obrix_productos_categoria_id_idx" ON "obrix_productos"("categoria_id");

-- CreateIndex
CREATE INDEX "obrix_productos_marca_id_idx" ON "obrix_productos"("marca_id");

-- CreateIndex
CREATE INDEX "obrix_productos_tipo_id_idx" ON "obrix_productos"("tipo_id");

-- CreateIndex
CREATE INDEX "obrix_productos_estado_idx" ON "obrix_productos"("estado");

-- CreateIndex
CREATE INDEX "obrix_productos_texto_trgm" ON "obrix_productos" USING GIN ("texto_busqueda" gin_trgm_ops);

-- CreateIndex
CREATE INDEX "obrix_productos_atributos_gin" ON "obrix_productos" USING GIN ("atributos" jsonb_path_ops);

-- CreateIndex
CREATE INDEX "obrix_importaciones_local_id_created_at_idx" ON "obrix_importaciones"("local_id", "created_at");

-- CreateIndex
CREATE INDEX "obrix_ofertas_producto_id_en_ultima_lista_idx" ON "obrix_ofertas"("producto_id", "en_ultima_lista");

-- CreateIndex
CREATE INDEX "obrix_ofertas_gtin_idx" ON "obrix_ofertas"("gtin");

-- CreateIndex
CREATE INDEX "obrix_ofertas_importacion_id_idx" ON "obrix_ofertas"("importacion_id");

-- CreateIndex
CREATE INDEX "obrix_ofertas_estado_emparejamiento_idx" ON "obrix_ofertas"("estado_emparejamiento");

-- CreateIndex
CREATE UNIQUE INDEX "obrix_ofertas_local_id_codigo_local_key" ON "obrix_ofertas"("local_id", "codigo_local");

-- CreateIndex
CREATE INDEX "obrix_filas_importacion_importacion_id_numero_fila_idx" ON "obrix_filas_importacion"("importacion_id", "numero_fila");

-- CreateIndex
CREATE INDEX "obrix_filas_importacion_oferta_id_idx" ON "obrix_filas_importacion"("oferta_id");

-- CreateIndex
CREATE UNIQUE INDEX "obrix_sinonimos_termino_key" ON "obrix_sinonimos"("termino");

-- CreateIndex
CREATE INDEX "obrix_sugerencias_estado_oferta_id_idx" ON "obrix_sugerencias"("estado", "oferta_id");

-- CreateIndex
CREATE INDEX "obrix_sugerencias_oferta_id_idx" ON "obrix_sugerencias"("oferta_id");

-- CreateIndex
CREATE INDEX "Usuario_localId_idx" ON "Usuario"("localId");

-- AddForeignKey
ALTER TABLE "Usuario" ADD CONSTRAINT "Usuario_localId_fkey" FOREIGN KEY ("localId") REFERENCES "obrix_locales"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "obrix_categorias" ADD CONSTRAINT "obrix_categorias_padre_id_fkey" FOREIGN KEY ("padre_id") REFERENCES "obrix_categorias"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "obrix_atributos" ADD CONSTRAINT "obrix_atributos_categoria_id_fkey" FOREIGN KEY ("categoria_id") REFERENCES "obrix_categorias"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "obrix_tipos" ADD CONSTRAINT "obrix_tipos_categoria_id_fkey" FOREIGN KEY ("categoria_id") REFERENCES "obrix_categorias"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "obrix_productos" ADD CONSTRAINT "obrix_productos_marca_id_fkey" FOREIGN KEY ("marca_id") REFERENCES "obrix_marcas"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "obrix_productos" ADD CONSTRAINT "obrix_productos_categoria_id_fkey" FOREIGN KEY ("categoria_id") REFERENCES "obrix_categorias"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "obrix_productos" ADD CONSTRAINT "obrix_productos_tipo_id_fkey" FOREIGN KEY ("tipo_id") REFERENCES "obrix_tipos"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "obrix_productos" ADD CONSTRAINT "obrix_productos_unidad_codigo_fkey" FOREIGN KEY ("unidad_codigo") REFERENCES "obrix_unidades"("codigo") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "obrix_productos" ADD CONSTRAINT "obrix_productos_creado_por_local_id_fkey" FOREIGN KEY ("creado_por_local_id") REFERENCES "obrix_locales"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "obrix_importaciones" ADD CONSTRAINT "obrix_importaciones_local_id_fkey" FOREIGN KEY ("local_id") REFERENCES "obrix_locales"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "obrix_ofertas" ADD CONSTRAINT "obrix_ofertas_local_id_fkey" FOREIGN KEY ("local_id") REFERENCES "obrix_locales"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "obrix_ofertas" ADD CONSTRAINT "obrix_ofertas_producto_id_fkey" FOREIGN KEY ("producto_id") REFERENCES "obrix_productos"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "obrix_ofertas" ADD CONSTRAINT "obrix_ofertas_unidad_codigo_fkey" FOREIGN KEY ("unidad_codigo") REFERENCES "obrix_unidades"("codigo") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "obrix_ofertas" ADD CONSTRAINT "obrix_ofertas_importacion_id_fkey" FOREIGN KEY ("importacion_id") REFERENCES "obrix_importaciones"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "obrix_filas_importacion" ADD CONSTRAINT "obrix_filas_importacion_importacion_id_fkey" FOREIGN KEY ("importacion_id") REFERENCES "obrix_importaciones"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "obrix_filas_importacion" ADD CONSTRAINT "obrix_filas_importacion_oferta_id_fkey" FOREIGN KEY ("oferta_id") REFERENCES "obrix_ofertas"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "obrix_sugerencias" ADD CONSTRAINT "obrix_sugerencias_oferta_id_fkey" FOREIGN KEY ("oferta_id") REFERENCES "obrix_ofertas"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Reglas que Prisma no escribe (de obrix-db): precios, cantidades, GTIN, niveles del árbol, etc.
ALTER TABLE "obrix_unidades" ADD CONSTRAINT "obrix_unidades_factor_base_check" CHECK ("factor_base" > 0);
ALTER TABLE "obrix_categorias" ADD CONSTRAINT "obrix_categorias_nivel_check" CHECK ("nivel" BETWEEN 1 AND 3);
ALTER TABLE "obrix_categorias" ADD CONSTRAINT "obrix_categorias_padre_check" CHECK (("nivel" = 1) = ("padre_id" IS NULL));
ALTER TABLE "obrix_atributos" ADD CONSTRAINT "obrix_atributos_clave_check" CHECK ("clave" ~ '^[a-z][a-z0-9_]*$');
ALTER TABLE "obrix_productos" ADD CONSTRAINT "obrix_productos_gtin_check" CHECK ("gtin" IS NULL OR "gtin" ~ '^([0-9]{8}|[0-9]{12,14})$');
ALTER TABLE "obrix_productos" ADD CONSTRAINT "obrix_productos_contenido_check" CHECK ("contenido" > 0);
ALTER TABLE "obrix_productos" ADD CONSTRAINT "obrix_productos_atributos_check" CHECK (jsonb_typeof("atributos") = 'object');
ALTER TABLE "obrix_ofertas" ADD CONSTRAINT "obrix_ofertas_precio_check" CHECK ("precio" > 0);
ALTER TABLE "obrix_ofertas" ADD CONSTRAINT "obrix_ofertas_precio_anterior_check" CHECK ("precio_anterior" IS NULL OR "precio_anterior" > 0);
ALTER TABLE "obrix_ofertas" ADD CONSTRAINT "obrix_ofertas_cantidad_check" CHECK ("cantidad" > 0);
ALTER TABLE "obrix_ofertas" ADD CONSTRAINT "obrix_ofertas_precio_unidad_base_check" CHECK ("precio_unidad_base" > 0);
ALTER TABLE "obrix_sugerencias" ADD CONSTRAINT "obrix_sugerencias_confianza_check" CHECK ("confianza" BETWEEN 0 AND 1);
