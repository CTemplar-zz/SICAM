-- 1. Permisos para la tabla de ediciones
ALTER TABLE catastro_ediciones ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Permitir inserciones publicas" ON catastro_ediciones;
CREATE POLICY "Permitir inserciones publicas" 
ON catastro_ediciones FOR INSERT 
TO anon, authenticated 
WITH CHECK (true);

DROP POLICY IF EXISTS "Permitir lectura publica" ON catastro_ediciones;
CREATE POLICY "Permitir lectura publica" 
ON catastro_ediciones FOR SELECT 
TO anon, authenticated 
USING (true);

DROP POLICY IF EXISTS "Permitir actualizaciones publicas" ON catastro_ediciones;
CREATE POLICY "Permitir actualizaciones publicas" 
ON catastro_ediciones FOR UPDATE 
TO anon, authenticated 
USING (true);

-- 2. Permisos para la tabla principal (catastro)
ALTER TABLE catastro ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Lectura publica catastro" ON catastro;
CREATE POLICY "Lectura publica catastro" 
ON catastro FOR SELECT 
TO anon, authenticated 
USING (true);

DROP POLICY IF EXISTS "Actualizacion publica catastro" ON catastro;
CREATE POLICY "Actualizacion publica catastro" 
ON catastro FOR UPDATE 
TO anon, authenticated 
USING (true);

-- 3. Asegurar que ID_12 soporte números grandes (timestamps)
ALTER TABLE catastro 
ALTER COLUMN "ID_12" TYPE BIGINT;

-- 4. Permisos para el Storage (Subida de fotos)
DROP POLICY IF EXISTS "Subida publica fotos" ON storage.objects;
CREATE POLICY "Subida publica fotos"
ON storage.objects FOR INSERT
TO anon, authenticated
WITH CHECK (bucket_id = 'fotos_catastro');

DROP POLICY IF EXISTS "Lectura publica fotos" ON storage.objects;
CREATE POLICY "Lectura publica fotos"
ON storage.objects FOR SELECT
TO anon, authenticated
USING (bucket_id = 'fotos_catastro');
