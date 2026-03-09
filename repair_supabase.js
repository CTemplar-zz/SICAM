const { createClient } = require('@supabase/supabase-js');

const SUPABASE_URL = 'https://asqwevtvvdlqblpjxzxv.supabase.co';
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY; // Usar Service Key

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

function repairString(str) {
    if (!str) return str;
    try {
        // La corrupción común es UTF-8 interpretado como Windows-1252 o ISO-8859-1
        // Ejemplo: "Ã±" es "ñ"
        // Intentamos convertir de Buffer (asumiendo que los bytes originales son UTF8 mal interpretados)
        return Buffer.from(str, 'latin1').toString('utf8');
    } catch (e) {
        return str;
    }
}

// Mapa de corrección manual para casos que el decode automático no atrape
const manualFixes = [
    { from: 'Ã±', to: 'ñ' },
    { from: 'Ã¡', to: 'á' },
    { from: 'Ã©', to: 'é' },
    { from: 'Ã*', to: 'í' },
    { from: 'Ã³', to: 'ó' },
    { from: 'Ãº', to: 'ú' },
    { from: 'Ã‘', to: 'Ñ' },
    { from: 'Ã ', to: 'Á' },
    { from: 'Ã‰', to: 'É' },
    { from: 'Ã•', to: 'Í' },
    { from: 'Ã“', to: 'Ó' },
    { from: 'Ãš', to: 'Ú' },
    { from: 'ZeÃ±a', to: 'Zeña' },
    { from: 'SeÃ±a', to: 'Seña' }
];

function deepRepair(str) {
    if (!str || typeof str !== 'string') return str;

    let repaired = str;

    // Aplicar arreglos manuales comunes primero
    manualFixes.forEach(fix => {
        repaired = repaired.split(fix.from).join(fix.to);
    });

    return repaired;
}

async function repair() {
    console.log('--- INICIANDO REPARACIÓN DE DATOS EN SUPABASE ---');

    let from = 0;
    const limit = 500;
    let hasMore = true;

    while (hasMore) {
        console.log(`Buscando registros ${from} a ${from + limit}...`);
        const { data, error } = await supabase
            .from('catastro')
            .select('id, Nombre, Asociacion, Sindicacto, CENTRAL, FEDERACION')
            .range(from, from + limit - 1);

        if (error) {
            console.error('Error fetching data:', error);
            break;
        }

        if (!data || data.length === 0) {
            hasMore = false;
            break;
        }

        console.log(`Procesando ${data.length} registros...`);

        for (const row of data) {
            const updates = {};
            let modified = false;

            ['Nombre', 'Asociacion', 'Sindicacto', 'CENTRAL', 'FEDERACION'].forEach(col => {
                const original = row[col];
                if (original && original.includes('Ã')) { // Patrón común de corrupción UTF8
                    const corrected = deepRepair(original);
                    if (corrected !== original) {
                        updates[col] = corrected;
                        modified = true;
                    }
                }
            });

            if (modified) {
                const { error: updateError } = await supabase
                    .from('catastro')
                    .update(updates)
                    .eq('id', row.id);

                if (updateError) {
                    console.error(`Error actualizando ID ${row.id}:`, updateError);
                } else {
                    console.log(`[ID ${row.id}] Corregido:`, JSON.stringify(updates));
                }
            }
        }

        from += limit;
    }

    console.log('--- REPARACIÓN COMPLETADA ---');
}

repair();
