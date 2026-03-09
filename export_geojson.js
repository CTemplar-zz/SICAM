const { createClient } = require('@supabase/supabase-js');
const fs = require('fs');
const path = require('path');

// Usar Service Role Key para asegurar acceso total
const SUPABASE_URL = 'https://asqwevtvvdlqblpjxzxv.supabase.co';
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

// =========================================================
// GEOMETRY SIMPLIFICATION (Douglas-Peucker)
// =========================================================

// Distancia cuadrada entre punto p y segmento p1-p2
function getSqSegDist(p, p1, p2) {
    let x = p1[0], y = p1[1],
        dx = p2[0] - x, dy = p2[1] - y;
    if (dx !== 0 || dy !== 0) {
        const t = ((p[0] - x) * dx + (p[1] - y) * dy) / (dx * dx + dy * dy);
        if (t > 1) {
            x = p2[0]; y = p2[1];
        } else if (t > 0) {
            x += dx * t; y += dy * t;
        }
    }
    dx = p[0] - x; dy = p[1] - y;
    return dx * dx + dy * dy;
}

function simplifyDPStep(points, first, last, sqTolerance, simplified) {
    let maxSqDist = sqTolerance, index;
    for (let i = first + 1; i < last; i++) {
        const sqDist = getSqSegDist(points[i], points[first], points[last]);
        if (sqDist > maxSqDist) {
            index = i;
            maxSqDist = sqDist;
        }
    }
    if (maxSqDist > sqTolerance) {
        if (index - first > 1) simplifyDPStep(points, first, index, sqTolerance, simplified);
        simplified.push(points[index]);
        if (last - index > 1) simplifyDPStep(points, index, last, sqTolerance, simplified);
    }
}

function simplifyDouglasPeucker(points, tolerance) {
    if (points.length <= 2) return points;
    const sqTolerance = tolerance * tolerance;
    const last = points.length - 1;
    const simplified = [points[0]];
    simplifyDPStep(points, 0, last, sqTolerance, simplified);
    simplified.push(points[last]);
    return simplified;
}

// Redondear coordenadas a 6 decimales (~10cm precisión) para ahorrar bytes
function roundCoords(coords) {
    return [
        Math.round(coords[0] * 1000000) / 1000000,
        Math.round(coords[1] * 1000000) / 1000000
    ];
}

function processGeometry(geom, tolerance) {
    if (!geom) return null;

    if (geom.type === 'Polygon') {
        const simplifiedRings = geom.coordinates.map(ring => {
            const rounded = ring.map(roundCoords);
            return simplifyDouglasPeucker(rounded, tolerance);
        });
        return { type: 'Polygon', coordinates: simplifiedRings };
    }
    else if (geom.type === 'MultiPolygon') {
        const simplifiedPolys = geom.coordinates.map(poly => {
            return poly.map(ring => {
                const rounded = ring.map(roundCoords);
                return simplifyDouglasPeucker(rounded, tolerance);
            });
        });
        return { type: 'MultiPolygon', coordinates: simplifiedPolys };
    }
    return geom; // Otros tipos se devuelven tal cual (o se redondean si se quisiera impl)
}

// =========================================================
// EXPORT LOGIC
// =========================================================

async function exportData() {
    console.log("Iniciando exportación optimizada de catastro...");

    // Tolerancia en grados. 0.00002 ~ 2 metros
    const TOLERANCE = 0.00002;

    const allFeatures = [];
    const BATCH_SIZE = 1000;
    let from = 0;
    let more = true;

    try {
        while (more) {
            console.log(`Descargando y procesando rango ${from} - ${from + BATCH_SIZE - 1}...`);

            const { data, error } = await supabase
                .from('catastro')
                .select('*')
                .range(from, from + BATCH_SIZE - 1);

            if (error) throw error;

            if (data && data.length > 0) {
                const features = data.map(row => {
                    const { geom, ...props } = row;

                    // Simplificar geometría
                    const simplifiedGeom = processGeometry(geom, TOLERANCE);

                    return {
                        type: "Feature",
                        id: row.id,
                        properties: { id: row.id }, // Solo mantenemos ID en properties para linkear luego
                        geometry: simplifiedGeom
                    };
                });

                allFeatures.push(...features);
                from += BATCH_SIZE;
                if (data.length < BATCH_SIZE) more = false;
            } else {
                more = false;
            }
        }

        const geojson = {
            type: "FeatureCollection",
            features: allFeatures
        };

        const outputPath = path.join(__dirname, 'AndroidApp', 'app', 'src', 'main', 'assets', 'www', 'catastro.json');

        console.log(`Escribiendo ${allFeatures.length} features en: ${outputPath}`);
        const jsonStr = JSON.stringify(geojson);
        fs.writeFileSync(outputPath, jsonStr);

        const sizeMb = fs.statSync(outputPath).size / (1024 * 1024);
        console.log(`¡Exportación completada! Tamaño final: ${sizeMb.toFixed(2)} MB`);

    } catch (err) {
        console.error("Error fatal:", err);
    }
}

exportData();
