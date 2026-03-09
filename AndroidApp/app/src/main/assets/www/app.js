const CONFIG = {
    supabase: {
        url: 'https://asqwevtvvdlqblpjxzxv.supabase.co',
        key: 'sb_publishable_vQvwl_1bhUoeQDIv78REbA_vynS7D48'
    },
    shpPaths: {
        caminos: "./Shapefiles/Caminos.zip",
        estanques: "./Shapefiles/Estanques_Shinahota.zip",
        sindicatos: "./Shapefiles/Sindicatos.zip",
    },
    photosFolder: "./FotosCatastro",
    homeView: { center: [-16.98, -65.40], zoom: 12 },
    LABEL_MIN_ZOOM: 13
};

function setLayersControlVisible(visible) {
    layersControlVisible = visible;
    const ctl = document.querySelector(".leaflet-control-layers");
    if (ctl) ctl.style.display = visible ? "block" : "none";
}

// Supabase client
var supabaseClient = null;

// GLOBAL STATE / LAYERS
var catastroGJ_ALL = null;
var layerCatastroTotal = null;
var layerCatastroDatos = null;
var caminosGJ_ALL = null;
var estanquesGJ_ALL = null;
var sindicatosGJ_ALL = null;
var layerCaminos = null;
var layerEstanquesFiltered = null;
var layerSindicatos = null;
var layerSindicatosLabels = null;
var labelsLayer = null;
var map = null;

var baseMaps = {};
var overlayMaps = {};
var layersControl = null;
var layersControlVisible = false;

// DOM ELEMENTS (Initialized in init)
var legendEl = null;
window.legendContentEl = null;
var btnToggleLegend = null;
var btnLegendClose = null;

var runsaChart = null;
var chartMode = "runsa"; // "runsa" | "species"
var labelsWanted = true;
var currentFilteredCatastroFeatures = [];
var highlightedLayer = null;
var userLocationMarker = null;

// =======================================================
// HELPERS
// =======================================================
function setLoading(isLoading) {
    document.getElementById("loader").classList.toggle("hidden", !isLoading);
}

function showToast(message, type = 'info') {
    const container = document.getElementById('toast-container');
    if (!container) return;

    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;

    let icon = 'fa-circle-info';
    if (type === 'success') icon = 'fa-circle-check';
    if (type === 'error') icon = 'fa-circle-exclamation';

    toast.innerHTML = `
        <i class="fa-solid ${icon}"></i>
        <div class="toast-message">${message}</div>
    `;

    container.appendChild(toast);

    setTimeout(() => {
        toast.classList.add('removing');
        setTimeout(() => toast.remove(), 300);
    }, 5000);
}

function safeVal(v) {
    if (v === null || v === undefined) return "";
    return String(v).trim();
}
function toNumber(v) {
    const s = safeVal(v).replace(",", ".");
    const n = parseFloat(s);
    return Number.isFinite(n) ? n : 0;
}
function parseSpeciesList(value) {
    if (!value) return [];
    return String(value)
        .split(",")
        .map(s => s.trim())
        .filter(Boolean);
}

function normalizeSpeciesName(v) {
    // tolerante a tildes / mayúsculas / espacios
    let s = safeVal(v).toLowerCase();
    s = s.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    s = s.replace(/\s+/g, " ").trim();
    return s;
}

function hasSpecies(speciesArr, key) {
    // key: "Tambaqui","Pacú","Surubí","Tilapia","Pangacio"
    const set = new Set(speciesArr.map(normalizeSpeciesName));
    return set.has(normalizeSpeciesName(key));
}
function fmtInt(n) {
    try { return new Intl.NumberFormat("es-BO").format(n); }
    catch { return String(n); }
}
function normalizeSiNo(v) {
    let s = safeVal(v).toLowerCase();
    s = s.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    s = s.replace(/\s+/g, " ").trim();
    if (!s) return "";
    if (s.startsWith("s")) return "si";
    if (s.startsWith("n")) return "no";
    return "";
}
function normalizeEstado(v) {
    let s = safeVal(v).toLowerCase();
    s = s.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    s = s.replace(/\s+/g, " ").trim();
    if (!s) return "";
    if (s === "completo") return "completo";
    if (s === "parcial") return "parcial";
    if (s === "sin datos" || s === "sindatos") return "sin datos";
    if (s.includes("parcial")) return "parcial";
    if (s.includes("sin") && s.includes("dato")) return "sin datos";
    if (s.includes("completo")) return "completo";
    return s;
}

// Campos tolerantes
function getEstadoRaw(p) { return safeVal(p["Estado"] ?? p["ESTADO"] ?? p["estado"] ?? ""); }
function getCatastroSindicato(p) {
    return safeVal(p["Sindicato"] ?? p["Sindicacto"] ?? p["SINDICACTO"] ?? p["SINDICATO"] ?? "");
}
function getCatastroCentral(p) { return safeVal(p["CENTRAL"] ?? p["Central"] ?? ""); }
function getSindicatosNombre(p) {
    return safeVal(p["Sindicato"] ?? p["Sindicacto"] ?? p["SINDICACTO"] ?? p["SINDICATO"] ?? "");
}
function getSindicatosCentral(p) { return safeVal(p["CENTRAL"] ?? p["Central"] ?? ""); }

function uniqueSorted(arr) {
    return Array.from(new Set(arr.filter(Boolean))).sort((a, b) => a.localeCompare(b));
}

function getOverlayState() {
    return {
        sindicatos: layerSindicatos ? map.hasLayer(layerSindicatos) : true,
        labels: layerSindicatosLabels ? map.hasLayer(layerSindicatosLabels) : labelsWanted,
        catastroDatos: layerCatastroDatos ? map.hasLayer(layerCatastroDatos) : true,
        catastroTotal: layerCatastroTotal ? map.hasLayer(layerCatastroTotal) : false,
        estanques: layerEstanquesFiltered ? map.hasLayer(layerEstanquesFiltered) : true,
        caminos: layerCaminos ? map.hasLayer(layerCaminos) : false,
    };
}

function applyOverlayState(state) {
    if (!state) return;
    if (state.sindicatos && layerSindicatos) map.addLayer(layerSindicatos);
    else if (layerSindicatos) map.removeLayer(layerSindicatos);

    if (state.catastroDatos && layerCatastroDatos) map.addLayer(layerCatastroDatos);
    else if (layerCatastroDatos) map.removeLayer(layerCatastroDatos);

    if (state.catastroTotal && layerCatastroTotal) map.addLayer(layerCatastroTotal);
    else if (layerCatastroTotal) map.removeLayer(layerCatastroTotal);

    if (state.estanques && layerEstanquesFiltered) map.addLayer(layerEstanquesFiltered);
    else if (layerEstanquesFiltered) map.removeLayer(layerEstanquesFiltered);

    if (state.caminos && layerCaminos) map.addLayer(layerCaminos);
    else if (layerCaminos) map.removeLayer(layerCaminos);

    labelsWanted = !!state.labels;
    updateLabelsVisibility();
}

// =======================================================
// STATE (filters)
// =======================================================
let currentFilters = {
    central: "",
    sindicato: "",
    // dashboard interaction filters
    estado: "",    // "completo" | "parcial" | "sin datos" | ""
    runsa: "",     // "si" | "no" | ""
    species: ""    // normalized species name, e.g. "pacu" | "tambaqui" | ""
};

function passesFiltersCatastro(p) {
    const c = currentFilters.central;
    const s = currentFilters.sindicato;
    if (c && getCatastroCentral(p) !== c) return false;
    if (s && getCatastroSindicato(p) !== s) return false;

    // dashboard state filters
    const e = currentFilters.estado;
    if (e) {
        const estado = normalizeEstado(getEstadoRaw(p));
        if (estado !== e) return false;
    }
    const r = currentFilters.runsa;
    if (r) {
        const sn = normalizeSiNo(p["Tiene_RUNS"]);
        if (sn !== r) return false;
    }

    // filtro por especie (desde gráfico)
    const spFilter = currentFilters.species;
    if (spFilter) {
        const raw = safeVal(p["Que_especi"] ?? p["QUE_ESPECI"] ?? "");
        const arr = parseSpeciesList(raw).map(normalizeSpeciesName);
        if (!arr.includes(spFilter)) return false;
    }

    return true;
}

function passesFiltersSindicatos(p) {
    // solo central/sindicato (no depende de estado/runsa)
    const c = currentFilters.central;
    const s = currentFilters.sindicato;
    if (c && getSindicatosCentral(p) !== c) return false;
    if (s && getSindicatosNombre(p) !== s) return false;
    return true;
}

function resetAllFilters() {
    currentFilters = {
        central: "",
        sindicato: "",
        estado: "",
        runsa: "",
        species: ""
    };

    const selCentral = document.getElementById("filter-central");
    const selSind = document.getElementById("filter-sindicato");
    if (selCentral) selCentral.value = "";
    if (selSind) {
        selSind.innerHTML = '<option value="">Todos</option>';
        selSind.value = "";
    }

    rebuildFilteredLayers();

    if (layerCatastroDatos || layerCatastroTotal) {
        const bounds = (layerCatastroDatos && layerCatastroDatos.getLayers().length > 0)
            ? layerCatastroDatos.getBounds()
            : layerCatastroTotal.getBounds();
        if (bounds && bounds.isValid()) {
            map.fitBounds(bounds.pad(0.1));
        }
    }
}


// (Globals moved to top)

function highlightFeature(layer) {
    // Quitar resaltado anterior
    if (highlightedLayer) {
        layerCatastroDatos.resetStyle(highlightedLayer);
    }

    // Aplicar nuevo resaltado amarillo vibrante
    highlightedLayer = layer;
    layer.setStyle({
        color: "#ffff00",
        weight: 4,
        opacity: 1,
        fillOpacity: 0.5
    });

    if (!L.Browser.ie && !L.Browser.opera && !L.Browser.edge) {
        layer.bringToFront();
    }
}

// =======================================================
// STYLES
// =======================================================
function styleCaminos(feature) {
    const ref = (feature.properties?.ref || "").toString().trim().toLowerCase();
    let color = "#04868b";
    let weight = 2.6;
    let dashArray = null;

    if (ref.includes("asfalto")) { color = "#efffff"; weight = 3.6; }
    else if (ref.includes("tierra")) { color = "#aa700b"; weight = 1.6; dashArray = "6,6"; }
    else if (ref.includes("comunal")) { color = "#f9f906"; weight = 1.3; dashArray = "2,6"; }
    else if (ref.includes("secund")) { color = "#00868d"; weight = 1.4; }
    else { color = "#037663"; weight = 2.0; dashArray = "4,8"; }

    const s = { color, weight, opacity: 0.95 };
    if (dashArray) s.dashArray = dashArray;
    return s;
}
function styleEstanques() {
    return { color: "#fefefe", weight: 1.4, opacity: 0.85, fillOpacity: 0.0 };
}
function styleSindicatos() {
    return { color: "#efffff", weight: 1.1, opacity: 0.85, fillOpacity: 0.0 };
}
function styleCatastro(feature) {
    const p = feature.properties || {};
    const estado = normalizeEstado(getEstadoRaw(p));
    let fillColor = "#037663";
    let fillOpacity = 0.35;

    if (estado === "sin datos") { fillColor = "#8b0d04"; fillOpacity = 0.22; }
    else if (estado === "parcial") { fillColor = "#c56817"; fillOpacity = 0.38; }
    else if (estado === "completo") { fillColor = "#56ff9d"; fillOpacity = 0.38; }

    return {
        color: "#021a1d",
        weight: 1.1,
        opacity: 0.75,
        fillColor,
        fillOpacity
    };
}
function styleCatastroTotal() {
    return { color: "rgba(239,255,255,.45)", weight: 0.8, opacity: 0.65, fillOpacity: 0.0 };
}

// =======================================================
// POPUP (solo catastro con datos)
// =======================================================
const CAT_FIELDS = [
    ["Estado", "Estado del catastro"],
    ["Nombre", "Nombre del propietario"],
    ["Celular", "Celular"],
    ["Asociacion", "Asociacion"],
    ["Estanques", "Estanques registrados"],
    ["Est_Obser", "Estanques identificados"],
    ["Nro_Bombas", "Nro Bombas hidraulicas"],
    ["Tiene_RUNS", "Tiene RUNSA?"],
    ["RUNSA", "RUNSA"],
    ["Que_especi", "Que especies cultiva?"],
    ["Que_tipo_d", "Que tipo de procesamiento realiza a su pescado?"],
    ["Sindicacto", "Sindicato"],
    ["CENTRAL", "Central"],
    ["FEDERACION", "Federacion"],
    ["ID_12", "Foto de estanques"]
];

function buildCatastroPopup(feature) {
    const p = feature.properties || {};

    // Lista de especies reportadas en el predio
    const speciesVal = safeVal(p["Que_especi"] ?? p["QUE_ESPECI"] ?? "");
    const speciesArr = parseSpeciesList(speciesVal);

    // Preguntas de cantidad por especie (solo mostrar si la especie estÃ¡ en Que_especi)
    const SPEC_Q_FIELDS = [
        { species: "Tambaqui", field: "Cuanto_Tam", label: "Cuanto tambaqui produjo?" },
        { species: "Pacú", field: "Cuanto_Pac", label: "Cuanto Pacú produjo?" },
        { species: "Surubí", field: "Cuanto_Sur", label: "Cuanto Surubí produjo?" },
        { species: "Tilapia", field: "Cuanto_Til", label: "Cuanta Tilapia produjo?" },
        { species: "Pangacio", field: "Cuanto_Pan", label: "Cuanto Pangacio produjo?" },
    ];

    const qtyRows = SPEC_Q_FIELDS
        .filter(x => hasSpecies(speciesArr, x.species))
        .map(x => {
            const val = safeVal(p[x.field] ?? p[x.field.toUpperCase()] ?? "");
            return `
        <tr>
          <td class="popup-k">${x.label}</td>
          <td class="popup-v">${val || "-"}</td>
        </tr>
      `;
        })
        .join("");

    const rows = CAT_FIELDS
        .filter(([k]) => k !== "ID_12")
        .map(([k, label]) => {
            const val = safeVal(p[k] ?? p[String(k).toUpperCase()] ?? "");
            const baseRow = `
        <tr>
          <td class="popup-k">${label}</td>
          <td class="popup-v">${val || "-"}</td>
        </tr>
      `;

            // Insertar dinÃ¡micamente las preguntas de cantidad justo despuÃ©s de "Que_especi"
            if (String(k) === "Que_especi") return baseRow + qtyRows;
            return baseRow;
        })
        .join("");

    const id = parseInt(safeVal(p["ID_12"] || "0"), 10);

    let photoBlock = `
    <div class="popup-photo">
      <div class="no-photo">Sin foto de estanques (ID_12 = 0)</div>
    </div>
  `;

    if (!Number.isNaN(id) && id > 0) {
        // Si el ID es muy grande, probablemente sea un timestamp de Supabase Storage
        let src;
        if (id > 1000000000) {
            src = `https://asqwevtvvdlqblpjxzxv.supabase.co/storage/v1/object/public/fotos_catastro/${id}.jpg`;
        } else {
            src = `${CONFIG.photosFolder}/${id}.jpg`;
        }

        photoBlock = `
      <div class="popup-photo">
        <img src="${src}" alt="Foto estanques ${id}"
             onerror="this.onerror=null; this.src='${CONFIG.photosFolder}/${id}.png';" />
      </div>
    `;
    }

    return `
    <div class="popup-wrap">
      <div class="popup-scroll">
        <table class="popup-table">${rows}</table>
      </div>
      ${photoBlock}
    </div>
  `;
}

// Global reference for the currently displayed predio
let currentSelectedFeature = null;

function onEachCatastro(feature, layer) {
    layer.on('click', (e) => {
        currentSelectedFeature = feature;
        highlightFeature(layer);
        openDetailsModal(feature);
    });
}

function openDetailsModal(feature) {
    currentSelectedFeature = feature;
    const content = buildCatastroPopup(feature);
    document.getElementById('details-content').innerHTML = content;
    const nombre = feature.properties?.Nombre || "Detalles del Predio";
    document.getElementById('details-title').textContent = nombre;
    toggleModal('modal-details');
}

// =======================================================
// DYNAMIC FORM (EDIT)
// =======================================================
function generateDynamicForm(feature) {
    const props = feature.properties || {};
    const container = document.getElementById('form-fields-container');
    container.innerHTML = '';

    // Usamos CAT_FIELDS para generar los inputs
    CAT_FIELDS.forEach(([key, label]) => {

        const div = document.createElement('div');
        div.className = 'form-field';

        const lbl = document.createElement('label');
        lbl.textContent = label;
        div.appendChild(lbl);

        const val = props[key] ?? "";

        // Si es "Estado", usamos un select
        if (key === 'Estado' || key === 'ESTADO') {
            const select = document.createElement('select');
            select.name = key;
            ['', 'Completo', 'Parcial', 'Sin datos'].forEach(opt => {
                const o = document.createElement('option');
                o.value = opt;
                o.textContent = opt || '--- Seleccione ---';
                if (normalizeEstado(opt) === normalizeEstado(val)) o.selected = true;
                select.appendChild(o);
            });
            div.appendChild(select);
        }
        // Foto field
        else if (key === 'ID_12') {
            div.className = 'form-field photo-input-container';
            const input = document.createElement('input');
            input.type = 'file';
            input.name = 'photo_file';
            input.accept = 'image/*';
            input.style.display = 'none';
            input.id = 'photo_file_input';

            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'btn-secondary';
            btn.innerHTML = '<i class="fa-solid fa-camera"></i> Tomar o subir foto';
            btn.onclick = () => input.click();

            const preview = document.createElement('img');
            preview.id = 'photo_preview';
            preview.className = 'photo-preview-img hidden';

            input.onchange = (ev) => {
                const file = ev.target.files[0];
                if (file) {
                    const reader = new FileReader();
                    reader.onload = (e) => {
                        preview.src = e.target.result;
                        preview.classList.remove('hidden');
                    };
                    reader.readAsDataURL(file);
                }
            };

            div.appendChild(input);
            div.appendChild(btn);
            div.appendChild(preview);
        }
        // Si es "Tiene_RUNS", usamos select Si/No
        else if (key === 'Tiene_RUNS') {
            const select = document.createElement('select');
            select.name = key;
            ['', 'Si', 'No'].forEach(opt => {
                const o = document.createElement('option');
                o.value = opt;
                o.textContent = opt || '---';
                if (opt.toLowerCase() === val.toLowerCase()) o.selected = true;
                select.appendChild(o);
            });
            div.appendChild(select);
        }
        // Para el resto, input text
        else {
            const input = document.createElement('input');
            input.type = 'text';
            input.name = key;
            input.value = val;
            div.appendChild(input);
        }

        container.appendChild(div);
    });
}

async function handleFormSubmit(e) {
    e.preventDefault();
    if (!currentSelectedFeature) return;

    setLoading(true);
    const formData = new FormData(e.target);
    const updateData = {};
    formData.forEach((value, key) => {
        if (key === 'photo_file') return;
        // Si el valor parece un número, lo guardamos como tal
        const num = parseFloat(value);
        updateData[key] = isNaN(num) || value === "" ? value : num;
    });

    const idCatastro = currentSelectedFeature.properties.id || currentSelectedFeature.id;

    try {
        // Subida de imagen si existe
        const photoFile = formData.get('photo_file');
        if (photoFile && photoFile.size > 0) {
            // Nota: Si ID_12 es de tipo integer (32 bits), Date.now() causará overflow.
            // Se recomienda cambiar la columna a BIGINT o usar una columna de texto.
            const newId = Date.now();
            const fileName = `${newId}.jpg`;

            const { error: uploadError } = await supabaseClient.storage
                .from('fotos_catastro')
                .upload(fileName, photoFile);

            if (uploadError) {
                if (uploadError.message === 'Bucket not found') {
                    throw new Error('El contenedor de fotos "fotos_catastro" no existe en Supabase. Por favor, créalo o contacta al administrador.');
                }
                throw uploadError;
            }
            updateData['ID_12'] = newId;
        }

        // Enviamos la edición a la tabla de revisión
        const { error } = await supabaseClient
            .from('catastro_ediciones')
            .insert([{
                id_catastro: idCatastro,
                datos_anteriores: currentSelectedFeature.properties,
                datos_nuevos: updateData,
                estado: 'pendiente'
            }]);

        if (error) throw error;

        showToast('Éxito: Los cambios han sido enviados a revisión correctamente.', 'success');
        toggleModal('modal-form');

    } catch (err) {
        console.error('Error al enviar:', err);
        showToast('Error al enviar los cambios: ' + (err.message || err), 'error');
    } finally {
        setLoading(false);
    }
}

document.getElementById('btn-edit-predio').addEventListener('click', () => {
    if (currentSelectedFeature) {
        toggleModal('modal-details'); // Cerramos detalles
        generateDynamicForm(currentSelectedFeature);
        toggleModal('modal-form');    // Abrimos formulario
    }
});

document.getElementById('dynamic-form').addEventListener('submit', handleFormSubmit);

// =======================================================
// LABELS (zoom-based, filtered by central/sindicato)
// =======================================================
function buildSindicatosLabelsLayer() {
    const markers = [];
    (sindicatosGJ_ALL.features || []).forEach(f => {
        const p = f.properties || {};
        if (!passesFiltersSindicatos(p)) return;

        const name = getSindicatosNombre(p);
        if (!name) return;

        const tmp = L.geoJSON(f);
        const b = tmp.getBounds();
        if (!b || !b.isValid()) return;

        const center = b.getCenter();
        markers.push(
            L.marker(center, {
                interactive: false,
                icon: L.divIcon({ className: "sindicato-label", html: name })
            })
        );
    });

    return L.layerGroup(markers);
}

function updateLabelsVisibility() {
    if (!labelsWanted) {
        if (layerSindicatosLabels && map.hasLayer(layerSindicatosLabels)) map.removeLayer(layerSindicatosLabels);
        return;
    }
    const z = map.getZoom();
    if (z >= CONFIG.LABEL_MIN_ZOOM) {
        if (layerSindicatosLabels && !map.hasLayer(layerSindicatosLabels)) map.addLayer(layerSindicatosLabels);
    } else {
        if (layerSindicatosLabels && map.hasLayer(layerSindicatosLabels)) map.removeLayer(layerSindicatosLabels);
    }
}

// =======================================================
// OVERLAY STATE PRESERVATION (when filtering)
// =======================================================
function getOverlayState() {
    return {
        sindicatos: layerSindicatos ? map.hasLayer(layerSindicatos) : true,
        labels: layerSindicatosLabels ? map.hasLayer(layerSindicatosLabels) : labelsWanted,
        catastroDatos: layerCatastroDatos ? map.hasLayer(layerCatastroDatos) : true,
        catastroTotal: layerCatastroTotal ? map.hasLayer(layerCatastroTotal) : false,
        estanques: layerEstanquesFiltered ? map.hasLayer(layerEstanquesFiltered) : true,
        caminos: layerCaminos ? map.hasLayer(layerCaminos) : false, // âœ… caminos apagado por defecto
    };
}

function applyOverlayState(state) {
    // Nota: labels se controlan por zoom
    if (state.sindicatos) map.addLayer(layerSindicatos); else map.removeLayer(layerSindicatos);
    if (state.catastroDatos) map.addLayer(layerCatastroDatos); else map.removeLayer(layerCatastroDatos);
    if (state.catastroTotal) map.addLayer(layerCatastroTotal); else map.removeLayer(layerCatastroTotal);
    if (state.estanques) map.addLayer(layerEstanquesFiltered); else map.removeLayer(layerEstanquesFiltered);
    if (state.caminos) map.addLayer(layerCaminos); else map.removeLayer(layerCaminos);

    labelsWanted = !!state.labels;
    updateLabelsVisibility();
}

// =======================================================
// DASHBOARD + TABLE
// =======================================================
function setActiveKpiButtons() {
    document.getElementById("kpi-btn-completo").classList.toggle("active", currentFilters.estado === "completo");
    document.getElementById("kpi-btn-parcial").classList.toggle("active", currentFilters.estado === "parcial");
    document.getElementById("kpi-btn-sindatos").classList.toggle("active", currentFilters.estado === "sin datos");
}

function computeSpeciesProducers(features) {
    // Devuelve {labels: [], values: []} contando NÂº de productores que reportan cada especie
    const counts = new Map();
    for (const f of features) {
        const p = f.properties || {};
        const raw = safeVal(p["Que_especi"] ?? p["QUE_ESPECI"] ?? "");
        const arr = parseSpeciesList(raw);
        const uniq = new Set(arr.map(normalizeSpeciesName));
        for (const sp of uniq) {
            if (!sp) continue;
            counts.set(sp, (counts.get(sp) || 0) + 1);
        }
    }

    // Etiquetas bonitas (si coincide con nuestras especies principales, poner tildes)
    const pretty = (norm) => {
        const m = {
            "tambaqui": "Tambaqui",
            "pacu": "Pacú",
            "surubi": "Surubí",
            "tilapia": "Tilapia",
            "pangacio": "Pangacio",
        };
        if (m[norm]) return m[norm];
        // Title case simple
        return norm.split(" ").map(w => w ? (w[0].toUpperCase() + w.slice(1)) : "").join(" ");
    };

    const pairs = Array.from(counts.entries())
        .map(([k, v]) => ({ k, label: pretty(k), v }))
        .sort((a, b) => b.v - a.v);

    return {
        labels: pairs.map(x => x.label),
        values: pairs.map(x => x.v),
        norms: pairs.map(x => x.k) // nombre normalizado (sin tildes)
    };
}

function setChartTabsUI() {
    const btnR = document.getElementById("tab-chart-runsa");
    const btnS = document.getElementById("tab-chart-species");
    if (!btnR || !btnS) return;

    const isR = chartMode === "runsa";
    btnR.classList.toggle("active", isR);
    btnS.classList.toggle("active", !isR);
    btnR.setAttribute("aria-selected", isR ? "true" : "false");
    btnS.setAttribute("aria-selected", !isR ? "true" : "false");
}

function renderActiveChart(features, runsaSi, runsaNo) {
    const titleEl = document.getElementById("chart-title");
    const footEl = document.getElementById("chart-footnote");
    const ctx = document.getElementById("chart-runsa");
    if (!ctx) return;

    setChartTabsUI();

    if (runsaChart) runsaChart.destroy();

    if (chartMode === "species") {
        const { labels, values, norms } = computeSpeciesProducers(features);
        if (titleEl) titleEl.textContent = "Especies producidas (Nro productores)";
        if (footEl) {
            const active = currentFilters.species ? ` (Filtro activo: ${labels[norms.indexOf(currentFilters.species)] || ""})` : "";
            footEl.textContent = `Click en una especie para filtrar${active}`;
        }

        const palette = ["#07b14d", "#04868b", "#01907a", "#00868d", "#037663", "#efffff"]; // usa paleta existente

        runsaChart = new Chart(ctx, {
            type: "doughnut",
            data: {
                labels: labels.length ? labels : ["Sin datos"],
                datasets: [{
                    data: values.length ? values : [1],
                    backgroundColor: (values.length ? labels : ["Sin datos"]).map((_, i) => palette[i % palette.length]),
                    borderColor: "rgba(239,255,255,.18)",
                    borderWidth: 1.2
                }]
            },
            options: {
                responsive: true,
                plugins: {
                    legend: { position: "bottom", labels: { color: "#efffff" } },
                    tooltip: { callbacks: { label: (item) => `${item.label}: ${item.raw} ` } }
                },
                cutout: "62%",
                onClick: (evt, elements) => {
                    if (!elements || !elements.length) return;
                    // Evitar clicks en placeholder
                    if (!values.length) return;

                    const idx = elements[0].index;
                    const norm = norms[idx];
                    if (!norm) return;

                    // toggle especie
                    currentFilters.species = (currentFilters.species === norm) ? "" : norm;
                    rebuildFilteredLayers();
                }
            }
        });

    } else {
        // Modo RUNSA (por defecto)
        if (titleEl) titleEl.textContent = "Tiene RUNSA?";
        if (footEl) footEl.textContent = 'Click en "Sí" o "No" para filtrar';

        runsaChart = new Chart(ctx, {
            type: "doughnut",
            data: {
                labels: ["Si", "No"],
                datasets: [{
                    data: [runsaSi, runsaNo],
                    backgroundColor: ["#07b14d", "#04868b"],
                    borderColor: "rgba(239,255,255,.18)",
                    borderWidth: 1.2
                }]
            },
            options: {
                responsive: true,
                plugins: {
                    legend: { position: "bottom", labels: { color: "#efffff" } },
                    tooltip: { callbacks: { label: (item) => `${item.label}: ${item.raw} ` } }
                },
                cutout: "62%",
                onClick: (evt, elements) => {
                    if (!elements || !elements.length) return;
                    const idx = elements[0].index;
                    const label = runsaChart.data.labels[idx];
                    // toggle RUNSA filter
                    const wanted = (String(label).toLowerCase() === "si") ? "si" : "no";
                    currentFilters.runsa = (currentFilters.runsa === wanted) ? "" : wanted;
                    rebuildFilteredLayers(); // refresca mapa + dashboard + tabla
                }
            }
        });
    }

    // == SHARED RESET BUTTON VISIBILITY ==
    const anyDashboardFilter = currentFilters.estado || currentFilters.runsa || currentFilters.species;
    const resetBtn = document.getElementById("btn-reset-chart");
    if (resetBtn) {
        resetBtn.classList.toggle("hidden", !anyDashboardFilter);
    }
}

function buildFilteredCatastroFeatures() {
    if (!catastroGJ_ALL || !catastroGJ_ALL.features) return [];

    // catastro con datos (Estado no vacio) + filtros globales + filtros dashboard
    const feats = catastroGJ_ALL.features.filter(f => {
        const p = f.properties || {};
        if (getEstadoRaw(p) === "") return false;
        return passesFiltersCatastro(p);
    });
    return feats;
}

function renderDashboardAndTable() {
    const feats = buildFilteredCatastroFeatures();
    currentFilteredCatastroFeatures = feats;

    // KPIs
    let predios = feats.length;
    let completos = 0, parciales = 0, sinDatos = 0;
    let sumEstObser = 0;
    let runsaSi = 0, runsaNo = 0;

    for (const f of feats) {
        const p = f.properties || {};
        const estado = normalizeEstado(getEstadoRaw(p));
        if (estado === "completo") completos++;
        else if (estado === "parcial") parciales++;
        else if (estado === "sin datos") sinDatos++;

        sumEstObser += toNumber(p["Est_Obser"]);

        const sn = normalizeSiNo(p["Tiene_RUNS"]);
        if (sn === "si") runsaSi++;
        else if (sn === "no") runsaNo++;
    }

    document.getElementById("kpi-predios").textContent = fmtInt(predios);
    document.getElementById("kpi-completos").textContent = fmtInt(completos);
    document.getElementById("kpi-parciales").textContent = fmtInt(parciales);
    document.getElementById("kpi-sindatos").textContent = fmtInt(sinDatos);
    document.getElementById("kpi-est-obser").textContent = fmtInt(Math.round(sumEstObser));

    setActiveKpiButtons();

    // Chart (tabs: RUNSA | Especies)
    renderActiveChart(feats, runsaSi, runsaNo);

    // ordenar por mayor a menor estanques registrados
    feats.sort((a, b) => {
        const ea = toNumber((a.properties || {})["Estanques"]);
        const eb = toNumber((b.properties || {})["Estanques"]);
        return eb - ea; // mayor a menor
    });

    // TABLE
    renderTable(feats);
}

function renderTable(features) {
    const tbody = document.getElementById("table-body");
    const countEl = document.getElementById("drawer-count");
    countEl.textContent = `${features.length} predios`;

    const rows = features.map((f, idx) => {
        const p = f.properties || {};
        const nombre = safeVal(p["Nombre"]);
        const estado = safeVal(p["Estado"]);
        const celular = safeVal(p["Celular"]);
        const estanques = safeVal(p["Estanques"]);
        const estObser = safeVal(p["Est_Obser"]);
        const bombas = safeVal(p["Nro_Bombas"]);
        const sindicato = safeVal(p["Sindicato"]);
        const central = safeVal(p["CENTRAL"]);
        const fed = safeVal(p["FEDERACION"]);

        // usamos idx como data-index para poder ubicar el feature
        return `
      <tr data-index="${idx}">
        <td>${nombre || "-"}</td>
        <td>${estado || "-"}</td>
        <td>${celular || "-"}</td>
        <td>${estanques || "-"}</td>
        <td>${central || "-"}</td>
        <td>${sindicato || "-"}</td>
        <td>${fed || "-"}</td>
      </tr>
    `;
    }).join("");

    tbody.innerHTML = rows;

    // Click en fila => zoom al predio
    tbody.querySelectorAll("tr").forEach(tr => {
        tr.addEventListener("click", () => {
            const i = parseInt(tr.getAttribute("data-index"), 10);
            const f = currentFilteredCatastroFeatures[i];
            if (!f) return;
            flyToFeature(f);
        });
    });
}

// =======================================================
// LEGEND
// =======================================================
function renderLegend() {
    if (!window.legendContentEl) return;
    const active = [];

    const addIfActive = (name, layer, html) => {
        if (layer && map.hasLayer(layer)) active.push({ name, html });
    };

    addIfActive("Predios con catastro", layerCatastroDatos, `
    <div class="legend-row"><span class="legend-swatch" style="background:#f52020"></span>Sin Datos</div>
    <div class="legend-row"><span class="legend-swatch" style="background:#e8a933"></span>Parcial</div>
    <div class="legend-row"><span class="legend-swatch" style="background:#8be874"></span>Completo</div>
  `);

    addIfActive("Predios totales", layerCatastroTotal, `
    <div class="legend-row">
      <span class="legend-swatch" style="background:transparent; border:2px solid rgba(239,255,255,.45)"></span>
      Borde gris claro (sin relleno)
    </div>
    `);

    addIfActive("Sindicatos", layerSindicatos, `
    <div class="legend-row"><span class="legend-swatch" style="background:transparent; border:2px solid #a9a9a9"></span>Sindicatos</div>
  `);

    addIfActive("Etiquetas Sindicatos", layerSindicatosLabels, `
    <div class="legend-row">Etiquetas visible desde zoom <b>${CONFIG.LABEL_MIN_ZOOM}</b></div>
  `);

    addIfActive("Estanques", layerEstanquesFiltered, `
    <div class="legend-row"><span class="legend-swatch" style="background:transparent; border:2px solid #edf2f3"></span>Estanques acuícolas</div>
  `);

    addIfActive("Caminos (ref)", layerCaminos, `
    <div class="legend-row"><span class="legend-swatch" style="background:#efffff"></span>Asfalto</div>
    <div class="legend-row"><span class="legend-swatch" style="background:#01907a"></span>Camino de tierra</div>
    <div class="legend-row"><span class="legend-swatch" style="background:#07b14d"></span>Comunal</div>
    <div class="legend-row"><span class="legend-swatch" style="background:#00868d"></span>Vías secundarias</div>
  `);

    if (active.length === 0) {
        window.legendContentEl.innerHTML = '<div class="legend-item"><div class="legend-row">No hay capas activas.</div></div>';
        return;
    }

    window.legendContentEl.innerHTML = active.map(a => `
    <div class="legend-item">
      <div class="legend-item__name">${a.name}</div>
      ${a.html}
    </div>
    `).join("");
}

// =======================================================
// FILTER UI (Central => Sindicato dependiente)
// =======================================================
function populateFilterCentral() {
    const feats = catastroGJ_ALL?.features || [];
    const centrales = uniqueSorted(feats.map(f => getCatastroCentral(f.properties || {})));

    const selCentral = document.getElementById("filter-central");
    selCentral.innerHTML = '<option value="">Todos</option>' + centrales.map(v => `<option value="${v}">${v}</option>`).join("");
    selCentral.value = currentFilters.central || "";
}

function populateFilterSindicatoDependent() {
    const feats = catastroGJ_ALL?.features || [];

    const sindicatos = uniqueSorted(
        feats
            .filter(f => {
                const p = f.properties || {};
                if (!currentFilters.central) return true;
                return getCatastroCentral(p) === currentFilters.central;
            })
            .map(f => getCatastroSindicato(f.properties || {}))
    );

    const selSind = document.getElementById("filter-sindicato");
    selSind.innerHTML = '<option value="">Todos</option>' + sindicatos.map(v => `<option value="${v}">${v}</option>`).join("");

    if (currentFilters.sindicato && !sindicatos.includes(currentFilters.sindicato)) {
        currentFilters.sindicato = "";
    }
    selSind.value = currentFilters.sindicato || "";
}

function wireFilterEvents() {
    const selCentral = document.getElementById("filter-central");
    const selSind = document.getElementById("filter-sindicato");

    selCentral.addEventListener("change", () => {
        currentFilters.central = selCentral.value;
        currentFilters.sindicato = "";
        // no tocamos filtros de dashboard
        populateFilterSindicatoDependent();
        rebuildFilteredLayers();

        // Auto-zoom to the selected central
        if (currentFilters.central && layerCatastroDatos) {
            const bounds = layerCatastroDatos.getBounds();
            if (bounds && bounds.isValid()) {
                map.fitBounds(bounds.pad(0.1));
            }
        }
    });

    selSind.addEventListener("change", () => {
        currentFilters.sindicato = selSind.value;
        rebuildFilteredLayers();

        // Auto-zoom to the selected sindicato
        if (currentFilters.sindicato && layerCatastroDatos) {
            const bounds = layerCatastroDatos.getBounds();
            if (bounds && bounds.isValid()) {
                map.fitBounds(bounds.pad(0.1));
            }
        }
    });

    const btnReset = document.getElementById("btn-reset-filters");
    if (btnReset) {
        btnReset.addEventListener("click", () => {
            resetAllFilters();
            // Optionally close modal
            if (typeof toggleModal === 'function') toggleModal('modal-filters');
        });
    }
}

// =======================================================
// DASHBOARD INTERACTIONS
// =======================================================
function wireDashboardEvents() {
    const btnC = document.getElementById("kpi-btn-completo");
    const btnP = document.getElementById("kpi-btn-parcial");
    const btnS = document.getElementById("kpi-btn-sindatos");
    const btnClear = document.getElementById("btn-clear-dashboard-filters");

    btnC.addEventListener("click", () => {
        currentFilters.estado = (currentFilters.estado === "completo") ? "" : "completo";
        rebuildFilteredLayers();
    });
    btnP.addEventListener("click", () => {
        currentFilters.estado = (currentFilters.estado === "parcial") ? "" : "parcial";
        rebuildFilteredLayers();
    });
    btnS.addEventListener("click", () => {
        currentFilters.estado = (currentFilters.estado === "sin datos") ? "" : "sin datos";
        rebuildFilteredLayers();
    });

    btnClear.addEventListener("click", () => {
        currentFilters.estado = "";
        currentFilters.runsa = "";
        currentFilters.species = "";
        rebuildFilteredLayers();
    });
}

function wireChartTabs() {
    const btnR = document.getElementById("tab-chart-runsa");
    const btnS = document.getElementById("tab-chart-species");
    if (!btnR || !btnS) return;

    btnR.addEventListener("click", () => {
        chartMode = "runsa";
        // solo refresca dashboard/tabla (sin recargar capas)
        renderDashboardAndTable();
    });

    btnS.addEventListener("click", () => {
        chartMode = "species";
        renderDashboardAndTable();
    });

    const btnResetChart = document.getElementById("btn-reset-chart");
    if (btnResetChart) {
        btnResetChart.addEventListener("click", () => {
            // Clear only dashboard filters as requested by "Restablecer valores" in chart?
            // Actually, usually "Restablecer valores" in a chart refers to the dashboard state.
            // But the user might want a full reset. Let's stick to dashboard filters for the chart button
            // and keep the modal reset for everything.
            currentFilters.estado = "";
            currentFilters.runsa = "";
            currentFilters.species = "";
            rebuildFilteredLayers();
        });
    }
}

// =======================================================
// DRAWER TABLE
// =======================================================
function wireDrawer() {
    const drawer = document.getElementById("table-drawer");
    const toggle = document.getElementById("drawer-toggle");
    toggle.addEventListener("click", () => {
        drawer.classList.toggle("collapsed");
    });
}

// =======================================================
// SEARCH
// =======================================================
function wireSearch() {
    const input = document.getElementById("search-input");
    const results = document.getElementById("search-results");
    const clearBtn = document.getElementById("search-clear");

    function hideResults() { results.classList.add("hidden"); results.innerHTML = ""; }
    function showResults(html) { results.innerHTML = html; results.classList.remove("hidden"); }

    clearBtn.addEventListener("click", () => {
        input.value = "";
        hideResults();
    });

    document.addEventListener("click", (e) => {
        if (!results.contains(e.target) && e.target !== input) hideResults();
    });

    input.addEventListener("input", () => {
        const q = safeVal(input.value).toLowerCase();
        if (q.length < 2) { hideResults(); return; }

        // Buscar sobre catastro con datos (Estado no vacÃ­o) - sin aplicar filtros de dashboard,
        // pero sÃ­ respetando filtros Central/Sindicato para coherencia del usuario.
        const base = (catastroGJ_ALL.features || []).filter(f => {
            const p = f.properties || {};
            if (getEstadoRaw(p) === "") return false;
            // solo central/sindicato:
            const c = currentFilters.central;
            const s = currentFilters.sindicato;
            if (c && getCatastroCentral(p) !== c) return false;
            if (s && getCatastroSindicato(p) !== s) return false;
            return true;
        });

        const matches = [];
        for (const f of base) {
            const p = f.properties || {};
            const nombre = safeVal(p["Nombre"]);
            if (!nombre) continue;
            if (nombre.toLowerCase().includes(q)) {
                matches.push(f);
                if (matches.length >= 25) break;
            }
        }

        if (!matches.length) {
            showResults('<div class="search__item"><small>Sin resultados</small></div>');
            return;
        }

        const html = matches.map((f, idx) => {
            const p = f.properties || {};
            const nombre = safeVal(p["Nombre"]);
            const central = safeVal(p["CENTRAL"]);
            const sind = safeVal(p["Sindicato"]);
            const estado = safeVal(p["Estado"]);
            return `
        <div class="search__item" data-idx="${idx}">
          <strong>${nombre}</strong>
          <small>${estado || "-"} Â· ${central || "-"} Â· ${sind || "-"}</small>
        </div>
      `;
        }).join("");

        showResults(html);

        results.querySelectorAll(".search__item").forEach((el) => {
            el.addEventListener("click", () => {
                const idx = parseInt(el.getAttribute("data-idx"), 10);
                const f = matches[idx];
                if (!f) return;

                // Al seleccionar: sincroniza central/sindicato con el predio para asegurar que se vea
                const p = f.properties || {};
                currentFilters.central = getCatastroCentral(p);
                currentFilters.sindicato = getCatastroSindicato(p);

                // limpia filtros dashboard para no esconderlo por accidente
                currentFilters.estado = "";
                currentFilters.runsa = "";

                // actualiza selects y reconstruye
                const selCentral = document.getElementById("filter-central");
                selCentral.value = currentFilters.central || "";
                populateFilterSindicatoDependent();
                const selSind = document.getElementById("filter-sindicato");
                selSind.value = currentFilters.sindicato || "";

                hideResults();
                rebuildFilteredLayers();

                // despuÃ©s del rebuild, volamos al feature original
                setTimeout(() => {
                    flyToFeature(f, true);
                }, 0);
            });
        });
    });
}

// =======================================================
// FLY TO FEATURE + open popup
// =======================================================
function flyToFeature(feature, openPopup = true) {
    const temp = L.geoJSON(feature);
    const b = temp.getBounds();
    if (b && b.isValid()) {
        map.fitBounds(b.pad(0.25), { animate: true });
    }

    if (!openPopup || !layerCatastroDatos) return;

    // Intentar encontrar la capa correspondiente para abrir popup
    const targetNombre = safeVal(feature.properties?.Nombre);
    const targetCentral = safeVal(feature.properties?.CENTRAL);
    const targetSind = safeVal(feature.properties?.Sindicato);

    let found = null;
    layerCatastroDatos.eachLayer(l => {
        const p = l.feature?.properties || {};
        if (safeVal(p.Nombre) === targetNombre &&
            safeVal(p.CENTRAL) === targetCentral &&
            safeVal(p.Sindicato) === targetSind) {
            found = l;
        }
    });

    if (found) {
        highlightFeature(found);
        openDetailsModal(found.feature);
    }
}

// =======================================================
// REBUILD LAYERS (apply filters, keep active overlays)
// =======================================================
function rebuildFilteredLayers() {
    if (!catastroGJ_ALL || !sindicatosGJ_ALL || !caminosGJ_ALL || !estanquesGJ_ALL) return;

    const prevState = getOverlayState();

    // remover actuales si estaban en mapa
    [layerCatastroDatos, layerCatastroTotal, layerSindicatos, layerSindicatosLabels, layerEstanquesFiltered].forEach(l => {
        if (l && map.hasLayer(l)) map.removeLayer(l);
    });

    // sindicatos
    layerSindicatos = L.geoJSON(sindicatosGJ_ALL, {
        style: styleSindicatos,
        filter: (f) => passesFiltersSindicatos(f.properties || {})
    });

    // etiquetas (rebuild por filtros central/sindicato)
    layerSindicatosLabels = buildSindicatosLabelsLayer();

    // catastro total gris (solo central/sindicato)
    layerCatastroTotal = L.geoJSON(catastroGJ_ALL, {
        style: styleCatastroTotal,
        interactive: false,     // âœ… CLAVE: no captura clicks/hover
        bubblingMouseEvents: false,
        filter: (f) => {
            const p = f.properties || {};
            const c = currentFilters.central;
            const s = currentFilters.sindicato;
            if (c && getCatastroCentral(p) !== c) return false;
            if (s && getCatastroSindicato(p) !== s) return false;
            return true;
        }
    });

    // catastro con datos (Estado no vacÃ­o + filtros completos)
    layerCatastroDatos = L.geoJSON(catastroGJ_ALL, {
        style: styleCatastro,
        filter: (f) => {
            const p = f.properties || {};
            // SOLO mostrar si tiene estado explÃ­cito (Completo|Parcial|Sin datos)
            // "Sin datos" aquÃ­ se refiere al valor explÃ­cito del campo, no a vacÃ­o
            const estado = normalizeEstado(getEstadoRaw(p));
            if (!["completo", "parcial", "sin datos"].includes(estado)) return false;

            return passesFiltersCatastro(p);
        },
        onEachFeature: onEachCatastro
    });

    // estanques filtrados (mismos campos que catastro) -> aplica filtros completos
    layerEstanquesFiltered = L.geoJSON(estanquesGJ_ALL, {
        style: styleEstanques,
        filter: (f) => passesFiltersCatastro(f.properties || {})
    });

    // overlays
    overlayMaps["Sindicatos"] = layerSindicatos;
    overlayMaps["Etiquetas Sindicatos"] = layerSindicatosLabels;
    overlayMaps["Predios con Catastro"] = layerCatastroDatos;
    overlayMaps["Predios totales"] = layerCatastroTotal;
    overlayMaps["Estanques"] = layerEstanquesFiltered;
    overlayMaps["Caminos"] = layerCaminos;

    // recrear control
    if (layersControl) layersControl.remove();
    layersControl = L.control.layers(baseMaps, overlayMaps, { collapsed: false }).addTo(map);
    setLayersControlVisible(layersControlVisible);

    // overlay events (labels toggling)
    map.off("overlayadd");
    map.off("overlayremove");
    map.on("overlayadd", (e) => {
        if (e.layer === layerSindicatosLabels) labelsWanted = true;
        renderLegend();
        updateLabelsVisibility();
    });
    map.on("overlayremove", (e) => {
        if (e.layer === layerSindicatosLabels) labelsWanted = false;
        renderLegend();
    });

    // restaurar capas activas como estaban
    applyOverlayState(prevState);

    // dashboard y tabla
    renderDashboardAndTable();

    // leyenda
    renderLegend();

    // etiquetas por zoom
    updateLabelsVisibility();

    // == GEOLOCATION ==
    const btnLocate = document.getElementById("btn-locate");
    if (btnLocate && !btnLocate.dataset.wired) {
        btnLocate.dataset.wired = "true";
        btnLocate.addEventListener("click", () => {
            setLoading(true);
            map.locate({
                setView: true,
                maxZoom: 16,
                timeout: 30000,
                enableHighAccuracy: true,
                maximumAge: 5000
            });
        });
    }
}

// =======================================================
// LOAD SHP ZIP
// =======================================================
async function loadZipAsGeoJson(url) {
    console.log("Cargando capa desde:", url);
    return new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open("GET", url, true);
        xhr.responseType = "arraybuffer";
        xhr.onload = function () {
            // En Android WebView con file://, el status puede ser 0
            if (xhr.status === 200 || (xhr.status === 0 && xhr.response && xhr.response.byteLength > 0)) {
                shp(xhr.response).then(resolve).catch(reject);
            } else {
                reject(new Error(`Error ${xhr.status} al cargar ${url} `));
            }
        };
        xhr.onerror = () => reject(new Error(`Error de red al cargar ${url} `));
        xhr.send();
    });
}

function normalizeGeojson(gj) {
    if (!gj) return null;
    if (gj.type === "FeatureCollection") return gj;
    const keys = Object.keys(gj);
    if (keys.length > 0 && gj[keys[0]]?.type === "FeatureCollection") return gj[keys[0]];
    return null;
}

// =======================================================
// INIT
// =======================================================
async function init() {
    setLoading(true);

    try {
        console.log("--- [SICAM] INICIANDO INICIALIZACIÓN ---");

        // Supabase
        if (typeof supabase !== 'undefined') {
            supabaseClient = supabase.createClient(CONFIG.supabase.url, CONFIG.supabase.key);
        } else {
            throw new Error("Supabase library not loaded.");
        }

        // Map Init
        map = L.map("map", { center: CONFIG.homeView.center, zoom: CONFIG.homeView.zoom, preferCanvas: true });

        const osm = L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 20 });
        const esriImagery = L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", { maxZoom: 20 });
        const cartoDark = L.tileLayer("https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png", { maxZoom: 20 });

        esriImagery.addTo(map);

        baseMaps = {
            "Satélite (ESRI)": esriImagery,
            "OpenStreetMap": osm,
            "Carto Dark": cartoDark
        };
        overlayMaps = {}; // To be filled in rebuildFilteredLayers

        layersControl = L.control.layers(baseMaps, overlayMaps, { collapsed: false }).addTo(map);

        const ctl = document.querySelector(".leaflet-control-layers");
        if (ctl) ctl.style.display = "none";

        labelsLayer = L.layerGroup();

        // UI Wired
        const btnToggleLayers = document.getElementById("btn-toggle-layers");
        if (btnToggleLayers) {
            btnToggleLayers.addEventListener("click", () => {
                setLayersControlVisible(!layersControlVisible);
            });
        }

        const btnHome = document.getElementById("btn-home");
        if (btnHome) {
            btnHome.addEventListener("click", () => {
                map.setView(CONFIG.homeView.center, CONFIG.homeView.zoom, { animate: true });
            });
        }

        // Legend toggling
        legendEl = document.getElementById("legend");
        window.legendContentEl = document.getElementById("legend-content");
        btnToggleLegend = document.getElementById("btn-toggle-legend");
        if (btnToggleLegend) {
            btnToggleLegend.onclick = () => { if (legendEl) legendEl.classList.toggle("hidden"); };
        }
        btnLegendClose = document.getElementById("legend-close");
        if (btnLegendClose) {
            btnLegendClose.onclick = () => { if (legendEl) legendEl.classList.add("hidden"); };
        }

        const [caminosRaw, estanquesRaw, sindicatosRaw] = await Promise.all([
            loadZipAsGeoJson(CONFIG.shpPaths.caminos),
            loadZipAsGeoJson(CONFIG.shpPaths.estanques),
            loadZipAsGeoJson(CONFIG.shpPaths.sindicatos),
        ]);

        caminosGJ_ALL = normalizeGeojson(caminosRaw);
        estanquesGJ_ALL = normalizeGeojson(estanquesRaw);
        sindicatosGJ_ALL = normalizeGeojson(sindicatosRaw);

        layerCaminos = L.geoJSON(caminosGJ_ALL, { style: styleCaminos });

        wireDashboardEvents();
        wireChartTabs();
        wireDrawer();
        wireSearch();

        await reloadCatastroData();

        populateFilterCentral();
        populateFilterSindicatoDependent();
        wireFilterEvents();

        map.on("zoomend", updateLabelsVisibility);

        // GEOLOCATION EVENTS
        map.on("locationfound", (e) => {
            setLoading(false);
            if (userLocationMarker) map.removeLayer(userLocationMarker);
            userLocationMarker = L.circleMarker(e.latlng, {
                radius: 8,
                fillColor: "#3388ff",
                color: "#fff",
                weight: 2,
                opacity: 1,
                fillOpacity: 0.8
            }).addTo(map);
            userLocationMarker.bindPopup("Tu ubicación aproximada").openPopup();
        });

        map.on("locationerror", (e) => {
            setLoading(false);
            showToast("Error de ubicación: " + e.message, 'error');
        });

    } catch (err) {
        console.error(err);
        showToast("Error en init: " + err.message, 'error');
    } finally {
        setLoading(false);
    }
}


async function reloadCatastroData() {
    console.log("--- [SICAM] INICIANDO CARGA CATASTRO DESDE SUPABASE ---");
    setLoading(true);

    try {
        const allFeatures = [];
        const BATCH_SIZE = 1000;
        let from = 0;
        let more = true;

        while (more) {
            console.log(`[SICAM] Descargando rango: ${from}...`);
            const { data, error } = await supabaseClient
                .from('catastro')
                .select('*')
                .range(from, from + BATCH_SIZE - 1);

            if (error) {
                console.error("[SICAM] Supabase Error:", error);
                throw error;
            }

            if (data && data.length > 0) {
                const features = data.map(row => {
                    const { geom, ...props } = row;
                    return {
                        type: "Feature",
                        id: row.id,
                        properties: { ...props, id: row.id },
                        geometry: geom
                    };
                });
                allFeatures.push(...features);
                from += BATCH_SIZE;
                if (data.length < BATCH_SIZE) more = false;
            } else {
                more = false;
            }
        }

        if (allFeatures.length === 0) {
            throw new Error("No se encontraron datos en la tabla 'catastro'.");
        }

        catastroGJ_ALL = {
            type: "FeatureCollection",
            features: allFeatures
        };

        console.log(`[SICAM] Carga completada: ${allFeatures.length} features.`);
        rebuildFilteredLayers();
        console.log("--- [SICAM] CARGA EXITOSA ---");

    } catch (err) {
        console.error("[SICAM] !!! ERROR FATAL !!!", err);
        showToast("Error Fatal en Carga: " + err.message, 'error');
    } finally {
        setLoading(false);
    }
}

init();

// =======================================================
// PANTALLA DE BIENVENIDA (MODAL)
// =======================================================
// PANTALLA DE BIENVENIDA
(function () {
    const overlay = document.getElementById("welcome-overlay");
    const closeBtn = document.getElementById("welcome-close");
    if (!overlay) return;

    const urlParams = new URLSearchParams(window.location.search);
    const skip = urlParams.get('skipWelcome') === 'true' || urlParams.get('id');

    if (skip) overlay.classList.add("hidden");
    else overlay.classList.remove("hidden");

    if (closeBtn) {
        closeBtn.onclick = () => overlay.classList.add("hidden");
    }
})();

// =======================================================
// TOUR / TUTORIAL (PASO A PASO CON SPOTLIGHT)
// =======================================================
(function () {
    const overlay = document.getElementById("tour-overlay");
    const spotlight = document.getElementById("tour-spotlight");
    const panel = document.getElementById("tour-panel");
    const titleEl = document.getElementById("tour-title");
    const textEl = document.getElementById("tour-text");
    const nextBtn = document.getElementById("tour-next");
    const closeBtn = document.getElementById("tour-close");

    const welcomeOverlay = document.getElementById("welcome-overlay");
    const howtoBtn = document.getElementById("welcome-howto");

    // Si aÃºn no existe el HTML del tour en index.html, salimos sin romper nada.
    if (!overlay || !spotlight || !panel || !titleEl || !textEl || !nextBtn || !closeBtn) {
        return;
    }

    let stepIndex = 0;

    // PASOS DEL TOUR (selector + contenido)
    const steps = [
        {
            selector: "#tour-kpis",
            title: "Indicadores principales (KPIs)",
            html: `
        <b>Predios con estanques</b>: indica el nÃºmero total de predios o propiedades que tienen producciÃ³n acuÃ­cola en el municipio.<br><br>
        <b>Completos / Parciales / Sin datos</b>: muestran el estado del catastro por predio.
        <b>Al hacer click</b> en cada uno se aplica el filtro correspondiente en el mapa y en la tabla.<br><br>
        <b>Estanques identificados</b>: suma total de estanques identificados/observados en los predios filtrados.
      `
        },
        {
            selector: "#tour-chart",
            title: "GrÃ¡fico: Tiene RUNSA?",
            html: `
        Este grÃ¡fico muestra cuÃ¡ntos predios <b>sÃ­</b> o <b>no</b> cuentan con RUNSA.<br><br>
          <b>Tip:</b> si haces click en â€œSÃ­â€ o â€œNoâ€ se aplica un filtro para ver Ãºnicamente esos predios en el mapa y la tabla.
          `
        },
        {
            selector: "#tour-filters",
            title: "Filtros y buscador",
            html: `
          <b>Central</b> y <b>Sindicato</b> filtran el catastro por organizaciÃ³n territorial.<br>
            El selector de <b>Sindicato</b> depende de la <b>Central</b> elegida.<br><br>
              El <b>Buscador</b> permite encontrar predios por nombre del propietario y hacer zoom automÃ¡ticamente.
              `
        },
        {
            selector: "#tour-map-tools",
            title: "Herramientas del mapa",
            html: `
              <b>Vista inicial</b>: vuelve al encuadre principal del municipio.<br>
                <b>Capas</b>: muestra/oculta capas (catastro, estanques, sindicatos, caminos).<br>
                  <b>Leyenda</b>: muestra la leyenda segÃºn las capas activas.
                  `
        },
        {
            selector: "#drawer-toggle",
            title: "Tabla de predios",
            html: `
                  La tabla resume la informaciÃ³n principal por predio (estado, estanques, bombas, sindicato, etc.).<br><br>
                    <b>Tip:</b> al hacer click en una fila, el mapa hace zoom al predio y abre su popup (si aplica).
                    `
        }
    ];

    function showOverlay() {
        overlay.classList.remove("hidden");
        overlay.setAttribute("aria-hidden", "false");
    }
    function hideOverlay() {
        overlay.classList.add("hidden");
        overlay.setAttribute("aria-hidden", "true");
    }

    function getRect(el) {
        const r = el.getBoundingClientRect();
        return {
            x: r.left + window.scrollX,
            y: r.top + window.scrollY,
            w: r.width,
            h: r.height
        };
    }

    function positionPanel(targetRect) {
        const pad = 14;
        const panelW = panel.offsetWidth || 420;
        const panelH = panel.offsetHeight || 220;

        // preferir a la derecha del target
        let left = targetRect.x + targetRect.w + pad;
        let top = targetRect.y;

        // si no hay espacio a la derecha, poner abajo
        const viewportRight = window.scrollX + window.innerWidth;
        if (left + panelW > viewportRight - 10) {
            left = targetRect.x;
            top = targetRect.y + targetRect.h + pad;
        }

        // ajustar para que no se salga por abajo
        const viewportBottom = window.scrollY + window.innerHeight;
        if (top + panelH > viewportBottom - 10) {
            top = Math.max(window.scrollY + 10, viewportBottom - panelH - 10);
        }

        // ajustar si se sale por la izquierda
        left = Math.max(window.scrollX + 10, Math.min(left, viewportRight - panelW - 10));

        panel.style.left = `${left}px`;
        panel.style.top = `${top}px`;
    }

    function renderStep(i) {
        const step = steps[i];
        if (!step) return;

        const el = document.querySelector(step.selector);
        if (!el) return;

        const r = getRect(el);
        const pad = 10;

        spotlight.style.left = `${r.x - pad}px`;
        spotlight.style.top = `${r.y - pad}px`;
        spotlight.style.width = `${r.w + pad * 2}px`;
        spotlight.style.height = `${r.h + pad * 2}px`;

        titleEl.textContent = step.title;
        textEl.innerHTML = step.html;

        // posicionar panel
        positionPanel(r);

        // Ãºltimo paso -> botÃ³n final
        nextBtn.textContent = (i === steps.length - 1) ? "Finalizar" : "Siguiente";
    }

    function onReflow() {
        renderStep(stepIndex);
    }

    function startTour() {
        stepIndex = 0;

        // cierra la bienvenida si estÃ¡ abierta
        if (welcomeOverlay && !welcomeOverlay.classList.contains("hidden")) {
            welcomeOverlay.classList.add("hidden");
        }

        showOverlay();
        renderStep(stepIndex);

        // recalcular en resize/scroll
        window.addEventListener("resize", onReflow, { passive: true });
        window.addEventListener("scroll", onReflow, { passive: true });
    }

    function endTour() {
        hideOverlay();
        window.removeEventListener("resize", onReflow);
        window.removeEventListener("scroll", onReflow);
    }

    // Eventos UI
    if (howtoBtn) {
        howtoBtn.addEventListener("click", startTour);
    }

    nextBtn.addEventListener("click", () => {
        if (stepIndex >= steps.length - 1) {
            endTour();
            return;
        }
        stepIndex += 1;
        renderStep(stepIndex);
    });

    closeBtn.addEventListener("click", endTour);

})();

// =======================================================
// ADMINISTRACIÓN (SPA Logic)
// =======================================================

function showConfirm(message) {
    return new Promise((resolve) => {
        const modal = document.getElementById('modal-confirm');
        const msgEl = document.getElementById('confirm-message');
        const btnYes = document.getElementById('btn-confirm-yes');
        const btnNo = document.getElementById('btn-confirm-no');

        if (!modal) {
            resolve(confirm(message));
            return;
        }

        msgEl.textContent = message;
        modal.classList.remove('hidden');

        const cleanup = (result) => {
            modal.classList.add('hidden');
            btnYes.onclick = null;
            btnNo.onclick = null;
            resolve(result);
        };

        btnYes.onclick = () => cleanup(true);
        btnNo.onclick = () => cleanup(false);
    });
}

window.refreshAdminData = async function () {
    const loader = document.getElementById('admin-loader');
    if (loader) loader.classList.remove('hidden');

    try {
        await Promise.all([
            fetchAdminStats(),
            fetchAdminEditions()
        ]);
    } catch (err) {
        showToast("Error actualizando datos de admin: " + err.message, 'error');
    } finally {
        if (loader) loader.classList.add('hidden');
    }
};

async function fetchAdminStats() {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const [pending, approved] = await Promise.all([
        supabaseClient.from('catastro_ediciones').select('*', { count: 'exact', head: true }).eq('estado', 'pendiente'),
        supabaseClient.from('catastro_ediciones').select('*', { count: 'exact', head: true }).eq('estado', 'aprobado').gte('fecha_revision', today.toISOString())
    ]);

    document.getElementById('admin-stat-pending').textContent = pending.count || 0;
    document.getElementById('admin-stat-approved').textContent = approved.count || 0;
}

async function fetchAdminEditions() {
    const list = document.getElementById('admin-editions-list');
    if (!list) return;

    const { data, error } = await supabaseClient
        .from('catastro_ediciones')
        .select('*')
        .eq('estado', 'pendiente')
        .order('fecha_creacion', { ascending: false });

    if (error) throw error;

    if (!data || data.length === 0) {
        list.innerHTML = '<div class="empty-state">No hay cambios pendientes.</div>';
        return;
    }

    list.innerHTML = '';
    data.forEach(edition => {
        const item = document.createElement('div');
        item.className = 'edition-item';

        const fecha = new Date(edition.fecha_creacion).toLocaleString();
        const predioName = edition.datos_anteriores?.Nombre || `ID: ${edition.id_catastro}`;

        const keys = Object.keys(edition.datos_nuevos);
        let rows = '';

        keys.forEach(k => {
            const valAnt = edition.datos_anteriores[k] ?? '-';
            const valNuevo = edition.datos_nuevos[k];
            const isChanged = String(valAnt) !== String(valNuevo);

            let valNuevoDisplay = valNuevo;
            if (isChanged && k === 'ID_12' && valNuevo > 1000000000) {
                const src = `${CONFIG.supabase.url}/storage/v1/object/public/fotos_catastro/${valNuevo}.jpg`;
                valNuevoDisplay = `<img src="${src}" style="max-width: 100px; display: block; margin: 5px 0; border-radius: 4px;" />`;
            }

            rows += `
                <tr>
                    <td class="key">${k}</td>
                    <td class="${isChanged ? 'changed' : ''}">${valNuevoDisplay}</td>
                </tr>
            `;
        });

        item.innerHTML = `
            <div class="edition-header">
                <div>
                    <strong style="display:block;">${predioName}</strong>
                    <small style="opacity:0.7;">${fecha}</small>
                </div>
                <div class="actions">
                    <button class="btn btn-approve btn-small" onclick="adminApprove(${edition.id}, ${edition.id_catastro}, ${JSON.stringify(edition.datos_nuevos).replace(/"/g, '&quot;')})">
                        <i class="fa-solid fa-check"></i>
                    </button>
                    <button class="btn btn-reject btn-small" onclick="adminReject(${edition.id})">
                        <i class="fa-solid fa-xmark"></i>
                    </button>
                    <button class="btn btn-small" style="background: var(--secondary); color: white;" onclick="adminJumpTo(${edition.id_catastro})">
                        <i class="fa-solid fa-map-location-dot"></i>
                    </button>
                </div>
            </div>
            <div style="padding: 10px;">
                <table class="diff-table">
                    ${rows}
                </table>
            </div>
        `;
        list.appendChild(item);
    });
}

window.adminJumpTo = function (id) {
    toggleAdmin(false); // Cierra admin modal
    const feat = catastroGJ_ALL.features.find(f => String(f.id) === String(id));
    if (feat) {
        flyToFeature(feat, true);
        showToast(`Ubicando predio ID: ${id}`, 'info');
    } else {
        showToast(`Predio ID ${id} no encontrado en memoria`, 'error');
    }
};

window.adminApprove = async function (id, idCatastro, nuevosDatos) {
    const ok = await showConfirm('¿Aprobar estos cambios?');
    if (!ok) return;

    try {
        setLoading(true);
        const { error: errorMain } = await supabaseClient.from('catastro').update(nuevosDatos).eq('id', idCatastro);
        if (errorMain) throw errorMain;

        const { error: errorDraft } = await supabaseClient.from('catastro_ediciones').update({
            estado: 'aprobado',
            fecha_revision: new Date().toISOString(),
            revisado_por: 'Administrador'
        }).eq('id', id);
        if (errorDraft) throw errorDraft;

        showToast('¡Cambio aprobado!', 'success');
        refreshAdminData();
        reloadCatastroData(); // Actualiza el mapa en vivo sin recargar
    } catch (err) {
        showToast('Error: ' + err.message, 'error');
    } finally {
        setLoading(false);
    }
};

window.adminReject = async function (id) {
    const ok = await showConfirm('¿Rechazar este cambio?');
    if (!ok) return;

    try {
        setLoading(true);
        const { error } = await supabaseClient.from('catastro_ediciones').update({
            estado: 'rechazado',
            fecha_revision: new Date().toISOString(),
            revisado_por: 'Administrador'
        }).eq('id', id);
        if (error) throw error;

        showToast('Cambio rechazado', 'info');
        refreshAdminData();
    } catch (err) {
        showToast('Error: ' + err.message, 'error');
    } finally {
        setLoading(false);
    }
};
