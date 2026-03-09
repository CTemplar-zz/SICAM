const { createClient } = require('@supabase/supabase-js');
const shapefile = require('shapefile');
const AdmZip = require('adm-zip');
const fs = require('fs');
const path = require('path');
const os = require('os');

// =======================================================
// CONFIGURACIÓN
// =======================================================
const SUPABASE_URL = 'https://asqwevtvvdlqblpjxzxv.supabase.co';
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY; // Usar Service Key para saltar RLS en backend
// =======================================================

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

async function migrate() {
    const zipPath = path.join(__dirname, 'Shapefiles', 'Catastro.zip');
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'shp-'));

    try {
        console.log('Extrayendo Shapefile del ZIP...');
        const zip = new AdmZip(zipPath);
        zip.extractAllTo(tempDir, true);

        const files = fs.readdirSync(tempDir);
        const shpFile = files.find(f => f.toLowerCase().endsWith('.shp'));

        if (!shpFile) {
            throw new Error('No se encontró archivo .shp dentro del ZIP');
        }

        const fullShpPath = path.join(tempDir, shpFile);
        console.log(`Leyendo features de: ${shpFile}`);

        // Limpiar tabla antes de insertar
        console.log("Limpiando tabla 'catastro'...");
        const { error: deleteError } = await supabase
            .from('catastro')
            .delete()
            .neq('id', 0); // Hack para borrar todo (assumes id != 0)

        if (deleteError) {
            console.error("Error limpiando tabla:", deleteError);
            // Opcional: throw deleteError; si queremos abortar
        }

        const source = await shapefile.open(fullShpPath);
        let count = 0;

        while (true) {
            const result = await source.read();
            if (result.done) break;

            const f = result.value;
            const props = f.properties;

            if (count % 50 === 0) console.log(`Procesando registro ${count}...`);

            // Asegurar que la geometría sea MultiPolygon (Supabase/PostGIS es estricto)
            let geometry = f.geometry;
            if (geometry.type === 'Polygon') {
                geometry = {
                    type: 'MultiPolygon',
                    coordinates: [geometry.coordinates]
                };
            }

            const { error } = await supabase
                .from('catastro')
                .insert({
                    geom: geometry,
                    "Estado": props.Estado || props.ESTADO || "",
                    "Nombre": props.Nombre || props.NOMBRE || "",
                    "Celular": props.Celular || props.CELULAR || "",
                    "Asociacion": props.Asociacion || props.ASOCIACION || "",
                    "Estanques": parseFloat(props.Estanques || props.ESTANQUES || 0),
                    "Est_Obser": parseFloat(props.Est_Obser || props.EST_OBSER || 0),
                    "Nro_Bombas": parseFloat(props.Nro_Bombas || props.NRO_BOMBAS || 0),
                    "Tiene_RUNS": props.Tiene_RUNS || props.TIENE_RUNS || "",
                    "RUNSA": props.RUNSA || props.runsa || "",
                    "Que_especi": props.Que_especi || props.QUE_ESPECI || "",
                    "Que_tipo_d": props.Que_tipo_d || props.QUE_TIPO_D || "",
                    "Sindicacto": props.Sindicacto || props.SINDICACTO || "",
                    "CENTRAL": props.CENTRAL || props.Central || "",
                    "FEDERACION": props.FEDERACION || props.Federacion || "",
                    "ID_12": parseInt(props.ID_12 || 0),
                    "Cuanto_Tam": props.Cuanto_Tam || "",
                    "Cuanto_Pac": props.Cuanto_Pac || "",
                    "Cuanto_Sur": props.Cuanto_Sur || "",
                    "Cuanto_Til": props.Cuanto_Til || "",
                    "Cuanto_Pan": props.Cuanto_Pan || ""
                });

            if (error) {
                console.error(`Error en registro ${count} (${props.Nombre}):`, error.message);
            }
            count++;
        }

        console.log(`¡Migración completada! Se procesaron ${count} registros.`);

    } finally {
        // Limpiar temporales
        fs.rmSync(tempDir, { recursive: true, force: true });
    }
}

migrate().catch(err => {
    console.error('Error fatal:', err);
});
