export function escape(value = '') {
    return String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
}

export function input(label, name, value = '', attributes = '') {
    return `<label>${escape(label)}<input name="${name}" value="${escape(value)}" ${attributes}></label>`;
}

export const memberIdentityAttributes = 'inputmode="numeric" pattern="[0-9]{4,32}" maxlength="32" title="Usa de 4 a 32 dígitos, sin letras"';
export const clientNamePattern = ' *\\p{L}[\\p{L}\\p{M}]*(?: +\\p{L}[\\p{L}\\p{M}]*)* *';
export const clientNameAttributes = `required maxlength="120" autocomplete="name" pattern="${clientNamePattern}" title="Usa solo letras y espacios"`;
export const clientPhoneAttributes = 'type="tel" inputmode="numeric" autocomplete="tel" title="Usa solo números"';

export function textarea(label, name, value, max, attributes = '') {
    return `<label>${label}<textarea name="${name}" maxlength="${max}" rows="3" ${attributes}>${escape(value)}</textarea></label>`;
}

export function encodePhoto(photo) {
    if (!photo?.size || photo.size > 4 * 1024 * 1024 || !['image/jpeg', 'image/png'].includes(photo.type)) {
        throw new Error('Selecciona una imagen JPG o PNG de hasta 4 MB.');
    }
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result.split(',')[1]);
        reader.onerror = () => reject(new Error('No se pudo leer la foto.'));
        reader.readAsDataURL(photo);
    });
}

export function bindForm(form, handler) {
    for (const field of form.querySelectorAll('input[type="password"]')) {
        const label = field.closest('label');
        const row = document.createElement('div');
        row.className = 'password-field';
        label.before(row);
        const toggle = document.createElement('button');
        toggle.type = 'button';
        toggle.className = 'password-toggle';
        toggle.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75"
            stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6S2 12 2 12Z"/>
            <circle cx="12" cy="12" r="2.5"/>
            <path class="password-slash" d="m3 3 18 18"/>
        </svg>`;
        const description = label.textContent.trim().toLowerCase();
        const setVisible = visible => {
            field.type = visible ? 'text' : 'password';
            const action = visible ? 'Ocultar' : 'Mostrar';
            toggle.setAttribute('aria-label', `${action} ${description}`);
            toggle.title = action + ' contraseña';
            row.classList.toggle('password-visible', visible);
        };
        setVisible(false);
        toggle.addEventListener('click', () => setVisible(field.type === 'password'));
        form.addEventListener('reset', () => setVisible(false));
        row.append(label, toggle);
    }
    form.addEventListener('submit', async (event) => {
        event.preventDefault();
        const status = form.querySelector('[role=status]');
        const button = event.submitter;
        if (button) button.disabled = true;
        status.classList.remove('error');
        status.textContent = 'Guardando…';
        try {
            await handler(Object.fromEntries(new FormData(form)));
            status.textContent = 'Listo.';
        } catch (error) {
            status.classList.add('error');
            status.textContent = error.message;
        } finally {
            if (button) button.disabled = false;
        }
    });
}

export const statusLine = '<p class="message" role="status"></p>';
export const currency = (cents) => new Intl.NumberFormat('es-HN', { style:'currency', currency:'HNL' }).format(cents / 100);
export function monthLabel(value) {
    return new Intl.DateTimeFormat('es-HN', { month:'short', year:'numeric', timeZone:'UTC' }).format(new Date(value + '-01T00:00:00Z'));
}
export function dateLabel(value) {
    return new Intl.DateTimeFormat('es-HN', { dateStyle:'long', timeZone:'UTC' }).format(new Date(value));
}
