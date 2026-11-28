-- Renombra la categoría "Vidrierías" a "Aberturas y vidrierías" sin duplicarla.
-- El seed hace upsert por nombre, por lo que sin este UPDATE crearía una fila nueva
-- y dejaría la anterior huérfana.
UPDATE "Categoria"
SET "nombre" = 'Aberturas y vidrierías'
WHERE "nombre" = 'Vidrierías'
  AND NOT EXISTS (
    SELECT 1 FROM "Categoria" WHERE "nombre" = 'Aberturas y vidrierías'
  );
