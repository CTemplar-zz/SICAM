-- Crear tabla para revisiones de catastro
CREATE TABLE IF NOT EXISTS catastro_ediciones (
    id BIGSERIAL PRIMARY KEY,
    id_catastro BIGINT, -- ID del predio original
    datos_anteriores JSONB,
    datos_nuevos JSONB,
    estado TEXT DEFAULT 'pendiente' CHECK (estado IN ('pendiente', 'aprobado', 'rechazado')),
    fecha_creacion TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    fecha_revision TIMESTAMP WITH TIME ZONE,
    revisado_por TEXT,
    notas TEXT
);

-- Índice para búsquedas rápidas por predio
CREATE INDEX IF NOT EXISTS idx_catastro_ediciones_id_catastro ON catastro_ediciones(id_catastro);
CREATE INDEX IF NOT EXISTS idx_catastro_ediciones_estado ON catastro_ediciones(estado);

-- Comentario para la tabla
COMMENT ON TABLE catastro_ediciones IS 'Almacena las solicitudes de edición de predios para revisión administrativa.';
