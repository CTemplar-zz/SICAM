const CONFIG = {
    supabase: {
        url: 'https://asqwevtvvdlqblpjxzxv.supabase.co',
        key: 'sb_publishable_vQvwl_1bhUoeQDIv78REbA_vynS7D48'
    }
};

const supabaseClient = supabase.createClient(CONFIG.supabase.url, CONFIG.supabase.key);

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

function showConfirm(message) {
    return new Promise((resolve) => {
        const modal = document.getElementById('modal-confirm');
        const msgEl = document.getElementById('confirm-message');
        const btnYes = document.getElementById('btn-confirm-yes');
        const btnNo = document.getElementById('btn-confirm-no');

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

async function init() {
    await fetchStats();
    await fetchPendingEditions();
}

async function fetchStats() {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const [pending, approved] = await Promise.all([
        supabaseClient.from('catastro_ediciones').select('*', { count: 'exact', head: true }).eq('estado', 'pendiente'),
        supabaseClient.from('catastro_ediciones').select('*', { count: 'exact', head: true }).eq('estado', 'aprobado').gte('fecha_revision', today.toISOString())
    ]);

    document.getElementById('stat-pending').textContent = pending.count || 0;
    document.getElementById('stat-approved').textContent = approved.count || 0;
}

async function fetchPendingEditions() {
    const loader = document.getElementById('loader');
    const list = document.getElementById('editions-list');

    loader.classList.remove('hidden');
    list.innerHTML = '';

    const { data, error } = await supabaseClient
        .from('catastro_ediciones')
        .select('*')
        .eq('estado', 'pendiente')
        .order('fecha_creacion', { ascending: false });

    loader.classList.add('hidden');

    if (error) {
        showToast('Error cargando ediciones: ' + error.message, 'error');
        return;
    }

    if (!data || data.length === 0) {
        list.innerHTML = '<div class="empty-state">No hay cambios pendientes para revisar.</div>';
        return;
    }

    data.forEach(edition => {
        const item = document.createElement('div');
        item.className = 'edition-item';

        const fecha = new Date(edition.fecha_creacion).toLocaleString();
        const predioName = edition.datos_anteriores?.Nombre || `ID: ${edition.id_catastro}`;

        // Construir tabla de comparación
        const keys = Object.keys(edition.datos_nuevos);
        let rows = '';

        keys.forEach(k => {
            const valAnt = edition.datos_anteriores[k] ?? '-';
            const valNuevo = edition.datos_nuevos[k];
            const isChanged = String(valAnt) !== String(valNuevo);

            let valNuevoDisplay = valNuevo;
            if (isChanged && k === 'ID_12' && valNuevo > 1000000000) {
                const src = `${CONFIG.supabase.url}/storage/v1/object/public/fotos_catastro/${valNuevo}.jpg`;
                valNuevoDisplay = `<img src="${src}" style="max-width: 120px; display: block; margin: 5px 0; border-radius: 4px; border: 1px solid #444;" /> <small>(Nueva Foto)</small>`;
            }

            rows += `
                <tr>
                    <td class="key">${k}</td>
                    <td>${valAnt}</td>
                    <td class="${isChanged ? 'changed' : ''}">${valNuevoDisplay} ${isChanged ? '<i class="fa-solid fa-arrow-right"></i>' : ''}</td>
                </tr>
            `;
        });

        item.innerHTML = `
            <div class="edition-header">
                <div>
                    <strong>Propietario: ${predioName}</strong>
                    <div style="font-size: 0.8rem; opacity: 0.7;">Enviado el: ${fecha} (ID Predio: ${edition.id_catastro})</div>
                </div>
                <div class="actions">
                    <button class="btn btn-approve" onclick="approveEdition(${edition.id}, ${edition.id_catastro}, ${JSON.stringify(edition.datos_nuevos).replace(/"/g, '&quot;')})">
                        <i class="fa-solid fa-check"></i> Aprobar
                    </button>
                    <button class="btn btn-reject" onclick="rejectEdition(${edition.id})">
                        <i class="fa-solid fa-xmark"></i> Rechazar
                    </button>
                    <a href="./index.html?id=${edition.id_catastro}" class="btn" style="background: var(--secondary); color: white; text-decoration: none;">
                        <i class="fa-solid fa-map-location-dot"></i> Ver en mapa
                    </a>
                </div>
            </div>
            <div class="edition-body">
                <table class="diff-table">
                    <thead>
                        <tr>
                            <th align="left">Campo</th>
                            <th align="left">Valor Anterior</th>
                            <th align="left">Nuevo Valor</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${rows}
                    </tbody>
                </table>
            </div>
        `;
        list.appendChild(item);
    });
}

async function approveEdition(id, idCatastro, nuevosDatos) {
    const ok = await showConfirm('¿Estás seguro de aprobar este cambio? Se actualizará la tabla principal.');
    if (!ok) return;

    try {
        // 1. Actualizar tabla principal
        const { error: errorMain } = await supabaseClient
            .from('catastro')
            .update(nuevosDatos)
            .eq('id', idCatastro);

        if (errorMain) throw errorMain;

        // 2. Marcar edición como aprobada
        const { error: errorDraft } = await supabaseClient
            .from('catastro_ediciones')
            .update({
                estado: 'aprobado',
                fecha_revision: new Date().toISOString(),
                revisado_por: 'Administrador'
            })
            .eq('id', id);

        if (errorDraft) throw errorDraft;

        showToast('Cambio aprobado y aplicado correctamente.', 'success');
        init();
    } catch (err) {
        showToast('Error al aprobar: ' + err.message, 'error');
    }
}

async function rejectEdition(id) {
    const ok = await showConfirm('¿Estás seguro de rechazar este cambio?');
    if (!ok) return;

    try {
        const { error } = await supabaseClient
            .from('catastro_ediciones')
            .update({
                estado: 'rechazado',
                fecha_revision: new Date().toISOString(),
                revisado_por: 'Administrador'
            })
            .eq('id', id);

        if (error) throw error;

        showToast('Cambio rechazado.', 'info');
        init();
    } catch (err) {
        showToast('Error: ' + err.message, 'error');
    }
}

init();
