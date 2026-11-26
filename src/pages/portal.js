import { escape, currency, monthLabel, dateLabel, bindForm, encodePhoto, statusLine } from '../components/forms.js';
import { api } from '../services/api.js';
import { readTrainingPlan, trainingDays } from '../services/training-plan.js';
import { enableHelpChat } from '../components/help-chat.js';
import { enableInstall } from '../components/install.js';

export function evaluationTables({ evaluations, metrics }) {
    const initial = evaluations.find(({ period }) => period === 'inicio');
    const months = evaluations.filter(({ period }) => period !== 'inicio');
    if (!evaluations.length) return '<p class="muted">Todavía no hay evaluaciones registradas.</p>';
    return Object.entries(metrics).map(([group, rows]) => `
        <h3>${group}</h3>
        <div class="table-scroll" tabindex="0" aria-label="${group}">
        <table><thead><tr><th scope="col">Indicador</th><th scope="col">Inicio${initial ? `<small>${initial.measured_on}</small>` : ''}</th>
        ${months.map(row => `<th scope="col">${monthLabel(row.period)}<small>${row.measured_on}</small></th><th scope="col">DIF inicio</th>`).join('')}
        </tr></thead><tbody>
        ${Object.entries(rows).map(([key, title]) => {
            const baseline = initial?.values[key];
            return `<tr><th scope="row">${title}</th><td>${baseline ?? '—'}</td>
            ${months.map(({ values }) => {
                const value = values[key];
                const diff = value === undefined || baseline === undefined ? null : Number((value - baseline).toFixed(2));
                return `<td>${value ?? '—'}</td><td>${diff === null ? '—' : (diff > 0 ? '+' : '') + diff}</td>`;
            }).join('')}</tr>`;
        }).join('')}</tbody></table></div>`).join('');
}

export function monthlyResults({ evaluations, metrics }) {
    const initial = evaluations.find(row => row.period === 'inicio');
    const months = evaluations.filter(row => row.period !== 'inicio')
        .sort((a, b) => b.period.localeCompare(a.period));
    const result = (evaluation, title, open = false) => {
        const compare = evaluation !== initial && Boolean(initial);
        const groups = Object.entries(metrics).map(([group, fields]) => {
            const rows = Object.entries(fields).filter(([key]) => Number.isFinite(evaluation.values[key]));
            if (!rows.length) return '';
            return `<h3>${escape(group)}</h3>
              <div class="table-scroll" tabindex="0" aria-label="${escape(group)}">
                <table><thead><tr><th scope="col">Indicador</th><th scope="col">Resultado</th>
                ${compare ? '<th scope="col">Cambio desde el inicio</th>' : ''}</tr></thead>
                <tbody>${rows.map(([key, label]) => {
                    const value = evaluation.values[key];
                    const baseline = initial?.values[key];
                    const difference = Number.isFinite(baseline) ? Number((value - baseline).toFixed(2)) : null;
                    return `<tr><th scope="row">${escape(label)}</th><td>${value}</td>
                      ${compare ? `<td>${difference === null ? '—' : (difference > 0 ? '+' : '') + difference}</td>` : ''}</tr>`;
                }).join('')}</tbody></table>
              </div>`;
        }).join('');
        return `<details class="monthly-result"${open ? ' open' : ''}>
          <summary><strong>${escape(title)}</strong><time datetime="${escape(evaluation.measured_on)}">${dateLabel(evaluation.measured_on)}</time></summary>
          ${groups}
        </details>`;
    };
    return `${months.length ? months.map((month, index) => result(month, monthLabel(month.period), index === 0)).join('')
        : '<p class="muted">Todavía no hay resultados mensuales registrados.</p>'}
        ${initial ? result(initial, 'Evaluación inicial', !months.length) : ''}`;
}

export function paymentHistory(payments, admin = false) {
    if (!payments.length) return '<p class="muted">Todavía no hay pagos registrados.</p>';
    return `<div class="table-scroll" tabindex="0" aria-label="Historial de pagos"><table><thead><tr><th>Fecha de pago</th><th>Cobertura</th><th>Monto</th><th>Estado</th>${admin ? '<th>Registro</th><th>Acciones</th>' : ''}</tr></thead>
    <tbody>${payments.map(row => `<tr><td>${dateLabel(row.paid_on)}</td>
    <td>${row.coverage_from && row.coverage_to ? `${dateLabel(row.coverage_from)} al ${dateLabel(row.coverage_to)}` : '—'}${row.cobertura_estimada ? ' · Estimada' : ''}</td>
    <td>${currency(row.cents)}</td><td>${row.anulado_en ? 'Anulado' : 'Registrado'}</td>
    ${admin ? `<td>${row.registrado_por == null ? 'Sin registro (histórico)' : 'Administrador #' + escape(row.registrado_por)}</td>
      <td>${row.anulado_en ? '' : `<button type="button" class="secondary" data-annul-payment="${row.id}">Anular pago</button>
      ${row.cobertura_estimada && row.coverage_from ? `<button type="button" class="secondary" data-confirm-coverage="${row.id}">Confirmar cobertura</button>` : ''}`}</td>` : ''}</tr>`).join('')}</tbody></table></div>`;
}

export function trainingPhoto(photo) {
    if (!photo) return '';
    const url = '/api/progress-photos/' + photo.id;
    return `<figure class="training-photo"><a href="${url}" target="_blank" rel="noopener"><img src="${url}" alt="${escape(photo.caption || 'Foto del entrenamiento')}"></a>
        ${photo.caption ? `<figcaption>${escape(photo.caption)}</figcaption>` : ''}</figure>`;
}

export function progressPhotos(photos = []) {
    if (!photos.length) return '<p class="muted">Todavía no hay fotos de progreso registradas.</p>';
    return `<div class="progress-photos">${photos.map(({ id, taken_on, caption }) => `
        <figure>
          <a href="/api/progress-photos/${id}" target="_blank" rel="noopener"><img src="/api/progress-photos/${id}" loading="lazy" alt="${escape(caption || 'Foto de progreso del ' + taken_on)}"></a>
          <figcaption><time datetime="${taken_on}">${taken_on}</time>${caption ? `<div>${escape(caption)}</div>` : ''}</figcaption>
        </figure>`).join('')}</div>`;
}

function notificationSettings(main) {
    const button = main.querySelector('#enable-payment-notifications');
    const status = main.querySelector('#notification-status');
    if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
        button.hidden = true;
        status.textContent = 'Si tu navegador lo permite, instala la app para activar los recordatorios en este dispositivo.';
        return;
    }
    button.addEventListener('click', async () => {
        button.disabled = true;
        try {
            if (await Notification.requestPermission() !== 'granted') {
                throw new Error('Permite las notificaciones en los ajustes de este dispositivo.');
            }
            const registration = await navigator.serviceWorker.register('/sw.js');
            const ready = registration.active ? registration : await navigator.serviceWorker.ready;
            const { publicKey } = await api('/me/notifications');
            const key = Uint8Array.from(atob(publicKey.replace(/-/g, '+').replace(/_/g, '/')), char => char.charCodeAt(0));
            let subscription = await ready.pushManager.getSubscription();
            if (!subscription) subscription = await ready.pushManager.subscribe({ userVisibleOnly:true, applicationServerKey:key });
            await api('/me/notifications', 'POST', subscription.toJSON());
            status.textContent = 'Recordatorios activados en este dispositivo.';
        } catch (error) {
            status.textContent = error.message || 'No se pudieron activar los recordatorios.';
        } finally {
            button.disabled = false;
        }
    });
}

const notificationsPanel = `<section class="panel"><h2>Recordatorios de pago</h2>
    <p>Activa las notificaciones si quieres recibir avisos cuando falten 6 días, 3 días y 1 día para que venza tu mensualidad.</p>
    <button type="button" class="secondary" id="enable-payment-notifications">Activar notificaciones</button>
    <p role="status" id="notification-status" class="message"></p>
</section>`;

const photoUrl = '/api/me/profile-photo';

function profilePhoto({ hasProfilePhoto }, collapsible = false) {
    const form = `<form id="member-photo-form">
        <label>Elige una foto (JPG o PNG, hasta 4 MB)<input type="file" name="photo" accept="image/jpeg,image/png" required></label>
        <button>Guardar foto</button>${statusLine}
    </form>`;
    return `<div class="member-photo-settings">
        <div class="member-photo-preview">
          <img alt="Mi foto de perfil" ${hasProfilePhoto ? `src="${photoUrl}"` : 'hidden'}>
          <span ${hasProfilePhoto ? 'hidden' : ''}>Sin foto</span>
        </div>
        ${collapsible ? `<details class="member-photo-upload"><summary>${hasProfilePhoto ? 'Cambiar foto de perfil' : 'Subir foto de perfil'}</summary>${form}</details>` : form}
    </div>`;
}

function bindProfilePhoto(main) {
    const form = main.querySelector('#member-photo-form');
    if (!form) return;
    bindForm(form, async ({ photo }) => {
        const image = await encodePhoto(photo);
        await api('/me/profile-photo', 'PUT', { image });
        const preview = main.querySelector('.member-photo-preview');
        const picture = preview.querySelector('img');
        picture.src = photoUrl + '?actualizada=' + Date.now();
        picture.hidden = false;
        preview.querySelector('span').hidden = true;
        const toggle = main.querySelector('.member-photo-upload summary');
        if (toggle) toggle.textContent = 'Cambiar foto de perfil';
        form.reset();
    });
}

export function memberSettings(main, data) {
    const hasProfileAccess = data.access === 'open';
    main.innerHTML = `<div class="frame workspace member-settings">
        <header class="section-head"><h1>Mis ajustes</h1></header>
        ${hasProfileAccess ? `<section class="panel"><h2>Foto de perfil</h2>
          ${profilePhoto(data)}
        </section>
        ${notificationsPanel}
        <section class="panel" id="install-panel" hidden>
          <h2>Aplicación</h2>
          <button type="button" class="secondary" id="install-app">Instalar app</button>
        </section>` : ''}
        <section class="panel"><h2>Sesión</h2>
          <button type="button" class="secondary" data-logout>Cerrar sesión</button>
        </section>
    </div>`;
    if (!hasProfileAccess) return;
    bindProfilePhoto(main);
    notificationSettings(main);
    enableInstall(main.querySelector('#install-panel'));
}

function watchReactivation(main) {
    const notice = main.querySelector('#frozen-notice');
    let checking = false;
    const stop = () => {
        window.clearInterval(timer);
        document.removeEventListener('visibilitychange', check);
        window.removeEventListener('focus', check);
    };
    async function check() {
        if (!main.contains(notice)) {
            stop();
            return;
        }
        if (checking || document.hidden) return;
        checking = true;
        try {
            const updated = await api('/me');
            if (updated.access !== 'frozen' && main.contains(notice)) {
                stop();
                location.reload();
            }
        } catch {
            // Retry when the app returns to the foreground or on the next interval.
        } finally {
            checking = false;
        }
    }
    const timer = window.setInterval(check, 15_000);
    document.addEventListener('visibilitychange', check);
    window.addEventListener('focus', check);
}

function paymentSummary({ key, due, days = null } = {}) {
    const frozen = key === 'frozen';
    const inGrace = key === 'grace';
    const dueSoon = key === 'today' || key === 'soon';
    const status = frozen ? 'Vencido / Suspendido' : inGrace ? 'En período de gracia'
        : dueSoon ? days === 0 ? 'Vence hoy' : `Vence en ${days} ${days === 1 ? 'día' : 'días'}`
        : due ? 'Al día' : 'Sin fecha de cobro';
    const color = frozen ? 'overdue' : dueSoon || inGrace ? 'due-soon' : due ? 'current' : 'unknown';
    return `<p><strong class="pill member-status-${color}">${status}</strong></p>
        ${due ? `<p>${frozen || inGrace ? 'Venció el' : 'Próximo cobro'} <strong>${dateLabel(due)}</strong>${!frozen && !inGrace && days !== null ? ` · ${days} ${days === 1 ? 'día restante' : 'días restantes'}` : ''}</p>` : ''}`;
}

export function memberStatus(data) {
    const { key, graceUntil } = data.paymentStatus ?? {};
    const inGrace = key === 'grace';
    return `<section class="panel member-status" aria-labelledby="member-status-title">
        <h2 id="member-status-title">Mi estado</h2>
        ${paymentSummary(data.paymentStatus)}
        ${inGrace ? `<p>Paga hasta el <strong>${dateLabel(graceUntil)}</strong> para conservar tu fecha de cobro.</p>` : ''}
        ${['frozen', 'today', 'soon', 'grace'].includes(key) && data.paymentInstructions ? `<h3>Datos para pagar</h3><p class="preline">${escape(data.paymentInstructions)}</p>` : ''}
    </section>`;
}

export function portal(main, data, hours) {
    if (data.access === 'terms') {
        const labels = ['2', '3'].includes(data.terms.version)
            ? ['Horario del gimnasio', 'Mensualidad', 'Acceso suspendido', 'Privacidad del expediente', 'Recordatorios de pago']
            : [];
        main.innerHTML = `<div class="frame auth terms"><section class="panel terms-panel"><h1>${escape(data.terms.title)}</h1>
            <ul class="terms-list">${data.terms.points.map((point, index) => `<li>
                ${labels[index] ? `<strong>${labels[index]}</strong>` : ''}<p>${index === 0 && labels.length
                    ? escape(point).replace('. Abrimos', '.<br>Abrimos')
                        .replace(/\d{1,2}:\d{2} [ap]\. m\./g, time => time.replaceAll(' ', '&nbsp;'))
                    : escape(point).replace('. Se restablece', '.<br>Se restablece')}</p>
            </li>`).join('')}</ul>
            <form><button>Aceptar y continuar</button>${statusLine}</form>
        </section></div>`;
        bindForm(main.querySelector('form'), async () => {
            await api('/me/terms', 'POST', { version: data.terms.version });
            location.reload();
        });
        return;
    }
    if (data.access === 'frozen') {
        main.innerHTML = `<div class="frame workspace">${memberStatus(data)}<section class="panel" id="frozen-notice"><h1>Perfil suspendido</h1>
            <p>Tu pago venció el ${dateLabel(data.due)}. El acceso se restablece cuando el gimnasio registra el pago.</p>
            <p class="muted">Esta pantalla se actualizará automáticamente.</p>
            <a class="button" href="/#contacto">Contactar al gimnasio</a>
        </section></div>`;
        watchReactivation(main);
        return;
    }
    const { profile, payments, reminders = [], photos, trainingPhoto: planPhoto } = data;
    const registeredName = profile.name.trim();
    const names = registeredName.split(/\s+/);
    const displayName = !registeredName || /^miembro\s+\d+$/iu.test(registeredName)
        ? 'Perfil'
        : [names[0], names[names.length >= 4 ? 2 : 1]].filter(Boolean).join(' ');
    const plan = readTrainingPlan(profile.plan);
    main.innerHTML = `<div class="frame workspace"><header class="section-head member-profile-head">
        <h1>${escape(displayName)}</h1>${profilePhoto(data, true)}</header>
        ${memberStatus(data)}
        <section class="panel" id="mi-entrenamiento"><h2>Mi entrenamiento</h2><div class="${planPhoto ? 'training-layout' : ''}"><div>
        ${[['Objetivo', profile.objective], ['Base de entrenamiento', profile.training], ['Plan general', plan.general]]
            .filter(([, value]) => value).map(([label, value]) => `<h3>${label}</h3><p class="preline">${escape(value)}</p>`).join('')}
        <div class="training-days">${trainingDays.map((day, index) => `<details class="training-day">
            <summary>${day}</summary>
            ${plan.days[index] ? `<p class="preline">${escape(plan.days[index])}</p>` : '<p class="muted">Sin rutina asignada.</p>'}
        </details>`).join('')}</div></div>
        ${trainingPhoto(planPhoto)}</div></section>
        <section class="panel" id="mi-avance"><h2>Resultados de cada mes</h2>${monthlyResults(data)}</section>
        <section class="panel"><h2>Mis fotos de progreso</h2>${progressPhotos(photos)}</section>
        <section class="panel member-status"><h2>Mis pagos</h2>
        ${reminders.map(({days, due}) => `<p class="payment-reminder">Tu pago vence en ${days} ${days === 1 ? 'día' : 'días'} (${dateLabel(due)}).</p>`).join('')}
        ${paymentSummary(data.paymentStatus)}
        ${paymentHistory(payments)}</section>
    </div>`;
    bindProfilePhoto(main);
    enableHelpChat('student', hours);
    if (location.hash === '#mi-entrenamiento') main.querySelector('#mi-entrenamiento').scrollIntoView();
}
