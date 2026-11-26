import { api } from '../services/api.js';
import { readTrainingPlan, trainingDays } from '../services/training-plan.js';
import { monthlyPaymentCents } from '../services/payment-dates.js';
import { bindForm, clientNameAttributes, clientNamePattern, clientPhoneAttributes, currency, dateLabel, encodePhoto, escape, input, memberIdentityAttributes, monthLabel, statusLine, textarea } from '../components/forms.js';
import { evaluationTables, paymentHistory, progressPhotos, trainingPhoto } from './portal.js';
import { showSupplementCatalogEditor, showSupplementOrders } from './supplement-orders.js';
import { supplements } from '../services/supplement-catalog.js';

const backButton = '<button type="button" class="secondary" data-return><span aria-hidden="true">←</span> Volver a mensualidades</button>';
const returnButton = '<button type="button" class="secondary" data-return>Volver</button>';
const urgency = ['frozen', 'grace', 'today', 'soon', 'current', 'unknown'];
const renewalDate = new Intl.DateTimeFormat('es-HN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

function shortRenewalDate(value, showYear = true) {
    const parts = Object.fromEntries(renewalDate.formatToParts(new Date(value)).map(({ type, value }) => [type, value]));
    return [parts.day, parts.month.replace(/\.$/, ''), ...(showYear ? [parts.year] : [])].join(' ');
}

function memberAvatar(row) {
    const initials = row.name.trim().split(/\s+/).slice(0, 2).map(word => word[0]).join('');
    return `<span class="billing-avatar" aria-hidden="true">${escape(initials.toUpperCase())}
        ${row.has_photo ? `<img src="/api/students/${row.id}/profile-photo" alt="" loading="lazy">` : ''}</span>`;
}

function billingState(row, compact = false) {
    const { key, due, days, graceUntil } = row.payment_state;
    const labels = {
        frozen: 'Vencido / Suspendido', grace: 'En período de gracia', today: 'Vence hoy',
        soon: `Vence en ${days} ${days === 1 ? 'día' : 'días'}`, current: 'Al día', unknown: 'Sin pago registrado'
    };
    const label = !row.last_payment && ['unknown', 'current'].includes(key) ? 'Sin pago registrado' : labels[key];
    if (compact) return `<strong class="pill billing-${key}">${label}</strong>
      <span>${due ? 'Vence ' + shortRenewalDate(due) : 'Sin fecha de cobro'}</span>`;
    return `<div><strong class="pill billing-${key}">${label}</strong>
      ${due ? `<small>${key === 'grace' ? 'Hasta ' + dateLabel(graceUntil) : dateLabel(due)}</small>` : ''}</div>`;
}

function billingDay(row) {
    return row.last_payment && row.payment_state.due ? Number(row.payment_state.due.slice(-2))
        : row.billing_day ?? Number(row.joined.slice(-2));
}

function selectField(label, name, options, current = '') {
    return `<label>${label}<select name="${name}">${options.map(option => {
        const [value, title] = Array.isArray(option) ? option : [option, option];
        return `<option value="${value}" ${value === current ? 'selected' : ''}>${title}</option>`;
    }).join('')}</select></label>`;
}

const states = ['Activo', 'Inactivo', 'Retirado'];
const attendanceOptions = ['Sin registro', 'Constante', 'Poca asistencia', 'Por retirar', 'Retirado'];

function measureFields(metrics, values) {
    return Object.entries(metrics).map(([group, fields]) => `<fieldset><legend>${group}</legend><div class="form-grid metrics">
        ${Object.entries(fields).map(([key, label]) => input(label, key, values?.[key], 'type="number" step="0.01" min="0"')).join('')}
    </div></fieldset>`).join('');
}

function bindCalculatedBmi(form, savedHeight) {
    const weight = form.elements.namedItem('weight');
    const height = form.elements.namedItem('height');
    const bmi = form.elements.namedItem('bmi');
    if (!weight || !bmi) return;

    const calculate = () => {
        const kg = Number(weight.value);
        const cm = Number(height?.value ?? savedHeight);
        if (kg <= 0 || cm <= 0) return '';
        const result = kg / (cm / 100) ** 2;
        return Number.isFinite(result) && result <= 1000 ? result.toFixed(2) : '';
    };
    const initial = calculate();
    let manual = bmi.value !== '' && (!initial || Math.abs(Number(bmi.value) - Number(initial)) > 0.005);
    const update = () => { if (!manual) bmi.value = calculate(); };
    bmi.addEventListener('input', () => {
        manual = bmi.value !== '';
        if (!manual) update();
    });
    weight.addEventListener('input', update);
    height?.addEventListener('input', update);
    update();
}

function evaluationData(metrics, fields) {
    const keys = Object.values(metrics).flatMap(Object.keys);
    const values = Object.fromEntries(keys.filter(key => fields[key] !== '').map(key => [key, Number(fields[key])]));
    return { measured_on: fields.measured_on, values };
}

function studentFields(fields) {
    return { ...fields, height: fields.height ? Number(fields.height) : null, age: fields.age ? Number(fields.age) : null,
        planDays: trainingDays.map((_, index) => fields['planDay' + index]),
        seasonal_student: Number(fields.seasonal_student) };
}

function trainingDayFields(plan) {
    return `<fieldset><legend>Rutina por día</legend><div class="form-grid">
        ${trainingDays.map((day, index) => textarea(day, 'planDay' + index, plan.days[index], 1000)).join('')}
    </div></fieldset>`;
}

function studentForm(profile, today, metrics) {
    const plan = readTrainingPlan(profile.plan);
    const validName = !profile.name || new RegExp('^(?:' + clientNamePattern + ')$', 'u').test(profile.name);
    const validPhone = !profile.phone || /^[0-9]+$/.test(profile.phone);
    return `<form id="student-form">
        <div class="form-grid">
            ${input('Nombre completo', 'name', profile.name, validName ? clientNameAttributes : 'required maxlength="120" autocomplete="name"')}
            ${input('Número de identidad (DNI)', 'identity', profile.identity, `type="text" spellcheck="false" ${memberIdentityAttributes}`)}
            ${input('Celular', 'phone', profile.phone, `${clientPhoneAttributes} maxlength="40" ${validPhone ? 'pattern="[0-9]+"' : ''}`)}
            ${input('Edad (años)', 'age', profile.age, 'type="number" min="1" max="120" step="1"')}
            ${input(profile.imported ? 'Fecha de registro' : 'Fecha de ingreso', 'joined', profile.joined || today, 'type="date" required')}
            ${input('Estatura (cm)', 'height', profile.height, 'type="number" min="1" max="300" step="0.1"')}
            ${selectField('Categoría', 'seasonal_student', [['0','Regular'], ['1','Universitario de temporada']], String(profile.seasonal_student ?? 0))}
        </div>
        ${metrics ? `<h3>Evaluación inicial</h3>
          ${input('Fecha de evaluación', 'measured_on', today, 'type="date" required')}
          ${measureFields(metrics)}` : ''}
        <div class="form-grid">
            ${textarea('Objetivo', 'objective', profile.objective, 500)}
            ${textarea('Base de entrenamiento', 'training', profile.training, 500)}
            ${textarea('Observaciones internas', 'notes', profile.notes, 3000)}
            ${textarea('Plan general', 'plan', plan.general, 3000)}
        </div>
        ${trainingDayFields(plan)}
        <div class="actions"><button>Guardar ficha</button>${returnButton}</div>${statusLine}
    </form>`;
}

export async function admin(main, config) {
    let selectedMonth = config.today.slice(0, 7);
    let activeView = 'payments';
    let searchText = '';
    let memberSearch = '';
    let includeExamples = false;
    let quickFilter = 'all';
    let billingSort = 'urgency';
    let advancedFilters = false;
    let renewalOrigin;
    let noticeTimer;
    let leaveSiteEditor;
    let filters = { status:'', member_state:'', attendance:'', evaluated:'', member_type:'', seasonal_student:'' };
    main.innerHTML = `<div class="frame workspace admin-workspace">
        <header class="section-head admin-heading">
          <button type="button" class="secondary admin-menu-toggle" aria-expanded="false" aria-controls="admin-sidebar"><span class="admin-menu-icon" aria-hidden="true"></span>Menú</button>
          <h1>Panel del gimnasio</h1>
        </header>
        <button type="button" class="admin-menu-backdrop" aria-label="Cerrar menú" tabindex="-1" inert></button>
        <div class="admin-layout">
        <nav class="admin-sidebar" id="admin-sidebar" aria-label="Panel del gimnasio" inert>
          <button type="button" data-view="payments">Mensualidades</button>
          <button type="button" data-view="training" class="secondary">Rutinas</button>
          <button type="button" data-view="orders" class="secondary">Encargos</button>
          <button type="button" data-view="catalog" class="secondary">Productos</button>
          <button type="button" data-view="new" class="secondary">Registrar miembro</button>
          <button type="button" data-view="settings" class="secondary">Editar sitio</button>
          <button type="button" data-view="password" class="secondary">Cambiar contraseña</button>
        </nav>
        <div class="admin-content"><section id="renewal-notice" class="panel renewal-notice" aria-label="Resultado de renovación" hidden></section><div id="admin-view"></div></div>
        </div>
        <dialog class="panel admin-dialog" id="admin-dialog" aria-labelledby="admin-dialog-title"></dialog>
    </div>`;

    const view = main.querySelector('#admin-view');
    const dialog = main.querySelector('#admin-dialog');
    const notice = main.querySelector('#renewal-notice');
    const workspace = main.querySelector('.admin-workspace');
    const menuToggle = workspace.querySelector('.admin-menu-toggle');
    const sidebar = workspace.querySelector('#admin-sidebar');
    const backdrop = workspace.querySelector('.admin-menu-backdrop');
    const sectionButtons = [...sidebar.querySelectorAll('[data-view]')];
    const desktop = matchMedia('(min-width: 1024px)');
    const menuPreference = 'beltrand-admin-menu-expanded';
    let desktopMenuOpen = true;
    let menuOpen = false;
    try {
        desktopMenuOpen = localStorage.getItem(menuPreference) !== 'false';
    } catch {}

    function keepMenuFocus(event) {
        if (!sidebar.contains(event.target)) (sidebar.querySelector('[aria-pressed="true"]') ?? sectionButtons[0]).focus();
    }

    function setMenu(open, moveFocus = false) {
        menuOpen = open;
        const overlayOpen = open && !desktop.matches;
        workspace.classList.toggle('menu-open', open);
        workspace.classList.toggle('menu-overlay-open', overlayOpen);
        sidebar.inert = !open;
        backdrop.inert = !overlayOpen;
        menuToggle.setAttribute('aria-expanded', String(open));
        if (overlayOpen) document.addEventListener('focusin', keepMenuFocus);
        else document.removeEventListener('focusin', keepMenuFocus);
        if (moveFocus) {
            if (overlayOpen) (sidebar.querySelector('[aria-pressed="true"]') ?? sectionButtons[0]).focus();
            else menuToggle.focus();
        }
    }

    setMenu(desktop.matches && desktopMenuOpen);
    desktop.addEventListener('change', () => setMenu(desktop.matches && desktopMenuOpen, sidebar.contains(document.activeElement)));
    menuToggle.addEventListener('click', () => {
        const next = !menuOpen;
        if (desktop.matches) {
            desktopMenuOpen = next;
            try {
                localStorage.setItem(menuPreference, String(next));
            } catch {}
        }
        setMenu(next, !desktop.matches);
    });
    backdrop.addEventListener('click', () => setMenu(false, true));
    sidebar.addEventListener('keydown', event => {
        if (desktop.matches || !menuOpen) return;
        if (event.key === 'Escape') {
            event.preventDefault();
            setMenu(false, true);
        } else if (event.key === 'Tab') {
            const first = sectionButtons[0];
            const last = sectionButtons.at(-1);
            if (event.shiftKey ? document.activeElement === first : document.activeElement === last) {
                event.preventDefault();
                (event.shiftKey ? last : first).focus();
            }
        }
    });
    view.addEventListener('click', event => {
        if (event.target.closest('[data-return]')) void open('payments');
    });
    dialog.addEventListener('click', event => {
        if (event.target.closest('[data-return]')) dialog.close();
    });
    dialog.addEventListener('close', () => {
        if (!dialog.open && renewalOrigin) {
            renewalOrigin.focus();
            renewalOrigin = undefined;
        }
    });

    async function openEditor(id, target = 'view') {
        showEditor('Cargando…', '', '<p role="status">Cargando los datos del miembro.</p>');
        const loading = dialog.querySelector('h2');
        try {
            const data = await api('/students/' + id);
            if (!dialog.open || dialog.querySelector('h2') !== loading) return;
            if (target === 'view') showOverview(data);
            else if (target === 'reset-password') {
                showOverview(data);
                dialog.querySelector('#reset-member-password')?.click();
            }
            else if (target === 'edit') showMemberEdit(data.profile);
            else {
                const hasInitial = data.evaluations.some(row => row.period === 'inicio');
                showAdvance(data, hasInitial ? selectedMonth : 'inicio');
            }
        } catch (error) {
            if (dialog.open && dialog.querySelector('h2') === loading) {
                showEditor('No se pudo abrir', '', `<p role="alert" class="error">${escape(error.message)}</p>`);
            }
        }
    }

    async function finishEdit(form) {
        if (!dialog.open || !dialog.contains(form)) return;
        dialog.close();
        await open(activeView === 'password' ? 'password' : 'payments');
    }

    async function open(name) {
        if (leaveSiteEditor && !leaveSiteEditor()) return;
        leaveSiteEditor = undefined;
        activeView = name;
        for (const button of main.querySelectorAll('[data-view]')) {
            const active = button.dataset.view === name;
            button.classList.toggle('secondary', !active);
            button.setAttribute('aria-pressed', String(active));
        }
        view.innerHTML = '<p role="status">Cargando…</p>';
        try {
            if (name === 'payments') {
                const period = selectedMonth;
                const [report, settings] = await Promise.all([
                    api('/monthly?month=' + encodeURIComponent(period) + (includeExamples ? '&examples=1' : '')),
                    api('/settings')
                ]);
                if (activeView === name && selectedMonth === period) showPayments(report, settings.paymentInstructions);
            }
            if (name === 'new') {
                const metrics = await api('/evaluation-fields');
                if (activeView === name) showNew(metrics);
            }
            if (name === 'orders') {
                const orders = await api('/supplement-orders');
                if (activeView === name) showSupplementOrders(view, orders);
            }
            if (name === 'catalog') {
                const catalog = config.supplements ?? supplements;
                showSupplementCatalogEditor(view, catalog, saved => { config.supplements = saved; });
            }
            if (name === 'password') {
                const members = await api('/member-directory');
                if (activeView === name) showMemberDirectory(members);
            }
            if (name === 'training') {
                const members = await api('/member-directory');
                if (activeView === name) showTraining(members);
            }
            if (name === 'settings') {
                const publicInfo = await api('/public');
                if (activeView === name) {
                    Object.assign(config, publicInfo);
                    showSettings();
                }
            }
        } catch (error) {
            if (activeView === name) view.innerHTML = `<p role="alert" class="error">${escape(error.message)}</p>`;
        }
    }

    function showTraining(members) {
        view.innerHTML = `<section class="panel"><h2>Rutinas</h2>
            <label>Miembro<select id="training-member">
                <option value="">Selecciona un miembro</option>
                ${members.map(({ id, name }) => `<option value="${id}">${escape(name)}</option>`).join('')}
            </select></label>
            <div id="training-editor"></div>
        </section>`;
        const picker = view.querySelector('#training-member');
        const editor = view.querySelector('#training-editor');
        picker.addEventListener('change', async () => {
            const id = picker.value;
            editor.innerHTML = '';
            if (!id) return;
            editor.innerHTML = '<p role="status">Cargando rutina…</p>';
            const loading = editor.firstElementChild;
            try {
                const { profile } = await api('/students/' + id);
                if (!view.contains(editor) || editor.firstElementChild !== loading) return;
                const plan = readTrainingPlan(profile.plan);
                editor.innerHTML = `<form>
                    <div class="form-grid">
                        ${textarea('Objetivo', 'objective', profile.objective, 500)}
                        ${textarea('Base de entrenamiento', 'training', profile.training, 500)}
                        ${textarea('Plan general', 'plan', plan.general, 3000)}
                    </div>
                    ${trainingDayFields(plan)}
                    <button>Guardar rutina</button>${statusLine}
                </form>`;
                bindForm(editor.querySelector('form'), async fields => {
                    const { objective, training, plan } = fields;
                    await api('/students/' + id + '/training', 'PUT', {
                        objective, training, plan, planDays: trainingDays.map((_, index) => fields['planDay' + index])
                    });
                });
            } catch (error) {
                if (view.contains(editor) && editor.firstElementChild === loading) {
                    loading.textContent = error.message;
                    loading.classList.add('error');
                }
            }
        });
    }

    function showMemberDirectory(members) {
        view.innerHTML = `<section class="panel"><h2>Cambiar contraseña de un miembro</h2>
          ${input('DNI o nombre', 'member-search', memberSearch, 'type="search" autocomplete="off"')}
          <p class="muted" role="status"></p>
          <div class="table-scroll" tabindex="0" aria-label="Directorio de miembros">
            <table><thead><tr><th scope="col">Nombre</th><th scope="col">DNI</th><th scope="col">Acciones</th></tr></thead>
            <tbody></tbody></table>
          </div></section>`;
        const field = view.querySelector('[name=member-search]');
        const status = view.querySelector('[role=status]');
        const rows = view.querySelector('tbody');
        const normalize = value => value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
        const render = () => {
            memberSearch = field.value;
            const query = normalize(memberSearch.trim()).replace(/\s+/g, ' ');
            const dni = query.replace(/[ -]/g, '');
            const found = members.filter(member => normalize(member.name).includes(query) ||
                (dni && member.identity?.includes(dni)));
            status.textContent = found.length ? `${found.length} ${found.length === 1 ? 'miembro' : 'miembros'}` : 'No se encontraron miembros.';
            rows.innerHTML = found.map(member => `<tr><th scope="row">${escape(member.name)}</th>
              <td>${escape(member.identity || '—')}</td>
              <td><button type="button" class="secondary" data-member="${member.id}" aria-label="Abrir acceso de ${escape(member.name)}">Abrir acceso</button></td></tr>`).join('');
        };
        rows.addEventListener('click', event => {
            const button = event.target.closest('[data-member]');
            if (button) void openEditor(Number(button.dataset.member), 'reset-password');
        });
        field.addEventListener('input', render);
        render();
    }

    function showPayments({ rows: students, withdrawn, fee, today }, paymentInstructions) {
        const total = students.reduce((sum, row) => sum + Number(row.cents ?? 0), 0);
        const counts = Object.fromEntries(['Pagado', 'Pendiente', 'Vencido'].map(status => [status, students.filter(row => row.status === status).length]));
        view.innerHTML = `<section class="panel billing-panel">
          <div class="section-line"><div><h2>Mensualidades</h2><p class="muted">${monthLabel(today.slice(0, 7))}</p></div>
          <div class="billing-heading-actions">
            ${input('Periodo', 'month', selectedMonth, 'type="month" required')}
            <button type="button" class="secondary" id="edit-payment-instructions">Datos para pagar
              <small class="site-unsaved" data-payment-unconfigured ${paymentInstructions ? 'hidden' : ''}>Sin configurar</small></button>
          </div></div>
          <div class="summaries">
            ${Object.entries(counts).map(([label, count]) => `<div><span>${label}</span><strong>${count}</strong></div>`).join('')}
            <div><span>Total cobrado</span><strong>${currency(total)}</strong></div>
          </div>
          <div class="billing-search">
            ${input('Buscar miembro', 'search', searchText, 'type="search" placeholder="Nombre"')}
            ${selectField('Ordenar por', 'billing-sort', [['urgency','Urgencia'], ['name','Nombre']], billingSort)}
          </div>
          <div class="billing-filters" aria-label="Filtros rápidos">
            ${[['all','Todos'], ['week','Vencen en 7 días'], ['grace','En gracia'], ['frozen','Vencidos']]
                .map(([key, label]) => `<button type="button" class="secondary" data-quick-filter="${key}" aria-pressed="${quickFilter === key}">${label}</button>`).join('')}
            <button type="button" class="secondary" id="more-billing-filters" aria-controls="billing-advanced" aria-expanded="${advancedFilters}">Más filtros</button>
          </div>
          <div id="billing-advanced" ${advancedFilters ? '' : 'hidden'}>
          <div class="form-grid monthly-filters">
            ${selectField('Pago', 'status', [['','Todos'], ...Object.keys(counts)], filters.status)}
            ${selectField('Estado del miembro', 'member_state', [['','Todos'], ...states], filters.member_state)}
            ${selectField('Asistencia', 'attendance', [['','Todas'], ...attendanceOptions], filters.attendance)}
            ${selectField('Evaluación', 'evaluated', [['','Todas'], ['true','Evaluado'], ['false','Sin evaluar']], filters.evaluated)}
            ${selectField('Tipo', 'member_type', [['','Todos'], 'Nuevo', 'Actual'], filters.member_type)}
            ${selectField('Categoría', 'seasonal_student', [['','Todas'], ['0','Regular'], ['1','Universitario de temporada']], filters.seasonal_student)}
          </div>
          <label class="example-toggle"><input type="checkbox" name="examples" ${includeExamples ? 'checked' : ''}> Incluir fichas de ejemplo</label>
          </div>
          <ul class="billing-list" id="monthly-members" aria-label="Miembros"></ul></section>
          <section class="panel"><h2>Indicadores del mes</h2>
            <form id="monthly-fee-form" class="monthly-fee-form">
              ${input('Cuota de referencia (L)', 'fee', fee === null ? '' : (fee / 100).toFixed(2), 'type="number" min="0.01" max="1000000" step="0.01" required')}
              <button type="submit" class="secondary">Guardar cuota</button>${statusLine}
            </form>
            <div class="table-scroll"><table><thead><tr><th>Indicador</th><th>Total</th><th>Valor estimado</th></tr></thead><tbody>
            ${[
                ['Nuevos', students.filter(row => row.member_type === 'Nuevo').length],
                ['Actuales', students.filter(row => row.member_type === 'Actual').length],
                ['Pagaron', counts.Pagado], ['Sin pago', counts.Pendiente + counts.Vencido],
                ['Al día', students.filter(row => row.standing === 'Al día').length],
                ['Mensualidad pendiente', students.filter(row => row.standing === 'Pendiente').length],
                ['Evaluados', students.filter(row => row.evaluated).length],
                ['Sin evaluar', students.filter(row => !row.evaluated).length],
                ...attendanceOptions.slice(1,4).map(label => [label, students.filter(row => row.attendance === label).length]),
                ['Activos', students.filter(row => row.member_state === 'Activo').length],
                ['Inactivos', students.filter(row => row.member_state === 'Inactivo').length],
                ['Retirados del mes', students.filter(row => row.member_state === 'Retirado' && row.tracking?.period === selectedMonth).length],
                ['Retirados anteriores', withdrawn.length],
                ['Total en el registro', students.length]
            ].map(([label, count]) => `<tr><th scope="row">${label}</th><td>${count}</td><td>${fee === null ? '—' : currency(count * fee)}</td></tr>`).join('')}
            </tbody></table></div>
          </section>
          <section class="panel"><h2>Retirados de meses anteriores</h2>
            ${withdrawn.length ? `<div class="table-scroll"><table><thead><tr><th>Miembro</th><th>Fecha de retiro</th><th>Acciones</th></tr></thead><tbody>
            ${withdrawn.map(row => `<tr><th scope="row">${escape(row.name)}</th><td>${row.withdrawn_on ?? '—'}</td><td>
                <button type="button" class="secondary small" data-reinstate="${row.id}">Actualizar estado</button></td></tr>`).join('')}
            </tbody></table></div>` : '<p class="muted">No hay retiros anteriores registrados.</p>'}
          </section>`;
        const editInstructions = view.querySelector('#edit-payment-instructions');
        editInstructions.addEventListener('click', () => {
            showPaymentInstructions(paymentInstructions, editInstructions, value => {
                paymentInstructions = value;
                editInstructions.querySelector('[data-payment-unconfigured]').hidden = Boolean(value);
            });
        });
        const search = view.querySelector('[name=search]');
        const selectors = [...view.querySelectorAll('.monthly-filters select')];
        const list = view.querySelector('#monthly-members');
        const filter = () => {
            searchText = search.value;
            filters = Object.fromEntries(selectors.map(select => [select.name, select.value]));
            const term = searchText.trim().toLocaleLowerCase('es-HN');
            const matches = students.filter(row => {
                const state = row.payment_state;
                const quick = quickFilter === 'all' || (quickFilter === 'week' ? state.dueInSevenDays : state.key === quickFilter);
                return quick && row.name.toLocaleLowerCase('es-HN').includes(term)
                    && Object.entries(filters).every(([key, value]) => !value || String(row[key]) === value);
            }).sort((a, b) => {
                const byName = a.name.localeCompare(b.name, 'es-HN');
                if (billingSort === 'name') return byName;
                return urgency.indexOf(a.payment_state.key) - urgency.indexOf(b.payment_state.key)
                    || (a.payment_state.due ?? '').localeCompare(b.payment_state.due ?? '') || byName;
            });
            list.innerHTML = matches.map(row => `<li class="billing-row" data-billing-member="${row.id}">
                <div class="billing-member">${memberAvatar(row)}<div><strong>${escape(row.name)}</strong>
                    <small>${escape(row.member_type)} · cobro día ${billingDay(row)}</small></div></div>
                <div class="billing-state">${billingState(row)}</div>
                <div class="billing-last"><small>Último pago</small>${row.last_payment
                    ? `<span>${dateLabel(row.last_payment.date)} · ${currency(row.last_payment.cents)}</span>${row.last_payment.estimated ? '<small>Estimada</small>' : ''}` : '—'}</div>
                <div class="billing-attendance"><small>Asistencia</small>${escape(row.attendance)}</div>
                <div class="billing-actions">
                    <button type="button" data-student="${row.id}" data-action="renew" aria-label="Renovar a ${escape(row.name)}">Renovar</button>
                    <button type="button" class="secondary" data-billing-menu aria-label="Más acciones" aria-expanded="false" aria-controls="billing-menu-${row.id}">···</button>
                    <div class="billing-menu" id="billing-menu-${row.id}" hidden>
                      ${[['advance','Actualizar avance'], ['view','Ver expediente'], ['edit','Editar ficha'],
                            ['tracking','Control mensual']].map(([action, label]) =>
                          `<button type="button" class="secondary" data-student="${row.id}" data-action="${action}">${label}</button>`).join('')}
                    </div>
                </div></li>`).join('') || '<li>No hay miembros para esta selección.</li>';
        };
        const advanced = view.querySelector('#billing-advanced');
        view.querySelector('#more-billing-filters').addEventListener('click', event => {
            advancedFilters = !advancedFilters;
            advanced.hidden = !advancedFilters;
            event.currentTarget.setAttribute('aria-expanded', String(advancedFilters));
        });
        const chips = view.querySelectorAll('[data-quick-filter]');
        chips.forEach(chip => chip.addEventListener('click', () => {
            quickFilter = chip.dataset.quickFilter;
            chips.forEach(option => option.setAttribute('aria-pressed', String(option === chip)));
            filter();
        }));
        view.querySelector('[name=billing-sort]').addEventListener('change', event => {
            billingSort = event.target.value;
            filter();
        });
        view.querySelector('[name=month]').addEventListener('change', event => {
            if (!event.target.value) return;
            selectedMonth = event.target.value;
            void open('payments');
        });
        view.querySelector('[name=examples]').addEventListener('change', event => {
            includeExamples = event.target.checked;
            void open('payments');
        });
        search.addEventListener('input', filter);
        selectors.forEach(select => select.addEventListener('change', filter));
        list.addEventListener('click', event => {
            const card = event.target.closest('[data-billing-member]');
            if (!card) return;
            const member = students.find(row => String(row.id) === card.dataset.billingMember);
            const menu = event.target.closest('[data-billing-menu]');
            if (menu) {
                const panel = document.getElementById(menu.getAttribute('aria-controls'));
                const shouldOpen = panel.hidden;
                for (const openMenu of list.querySelectorAll('[data-billing-menu][aria-expanded="true"]')) {
                    document.getElementById(openMenu.getAttribute('aria-controls')).hidden = true;
                    openMenu.setAttribute('aria-expanded', 'false');
                }
                panel.hidden = !shouldOpen;
                menu.setAttribute('aria-expanded', String(shouldOpen));
                return;
            }
            const button = event.target.closest('[data-student]');
            const action = button?.dataset.action ?? (matchMedia('(max-width: 699px)').matches ? 'renew' : '');
            if (action === 'renew') {
                renewalOrigin = card.querySelector('[data-action=renew]');
                showRenewal(member, today);
            } else if (action === 'tracking') {
                showTracking(member);
            } else if (action) {
                void openEditor(member.id, action);
            }
        });
        view.querySelectorAll('[data-reinstate]').forEach(button => button.addEventListener('click', () => {
            const row = withdrawn.find(member => String(member.id) === button.dataset.reinstate);
            showTracking({ ...row, member_state:'Activo', attendance:'Sin registro' });
        }));
        const feeForm = view.querySelector('#monthly-fee-form');
        const feePeriod = selectedMonth;
        bindForm(feeForm, async fields => {
            await api('/monthly/fee?month=' + encodeURIComponent(feePeriod), 'PUT', { cents: Math.round(Number(fields.fee) * 100) });
            if (view.contains(feeForm)) await open('payments');
        });
        filter();
    }

    function showTracking(row) {
        const period = selectedMonth;
        const record = row.tracking;
        const defaultDate = config.today.startsWith(period) ? config.today : period + '-01';
        showEditor('Control mensual', row.name + ' · ' + monthLabel(period), `<form><div class="form-grid">
            ${selectField('Tipo de miembro', 'member_type', ['Actual', 'Nuevo'], row.member_type ?? 'Actual')}
            ${selectField('Estado del miembro', 'member_state', states, row.member_state)}
            ${selectField('Asistencia', 'attendance', attendanceOptions, row.attendance)}
            ${selectField('Evaluado', 'evaluated', [['','Según el expediente'], ['1','Sí'], ['0','No']], record?.evaluated == null ? '' : String(record.evaluated))}
            ${selectField('Mensualidad', 'standing', [['','Según el pago'], 'Al día', 'Pendiente'], record?.standing ?? '')}
            ${input('Fecha de retiro', 'withdrawn_on', record?.withdrawn_on ?? defaultDate, 'type="date"')}
          </div><div class="actions"><button>Guardar control</button>${returnButton}</div>${statusLine}</form>`);
        const form = dialog.querySelector('form');
        const attendance = form.elements.attendance;
        let lastAttendance = attendance.value === 'Retirado' ? 'Sin registro' : attendance.value;
        attendance.addEventListener('change', () => { lastAttendance = attendance.value; });
        const updateDate = () => {
            const retired = form.elements.member_state.value === 'Retirado';
            form.elements.withdrawn_on.closest('label').hidden = !retired;
            form.elements.withdrawn_on.required = retired;
            form.elements.withdrawn_on.disabled = !retired;
            attendance.disabled = retired;
            attendance.value = retired ? 'Retirado' : lastAttendance;
        };
        form.elements.member_state.addEventListener('change', updateDate);
        updateDate();
        bindForm(form, async fields => {
            await api('/students/' + row.id + '/tracking/' + period, 'PUT', fields);
            await finishEdit(form);
        });
    }

    function showNew(metrics) {
        view.innerHTML = `<section class="panel"><div class="section-line"><h2>Registrar miembro</h2>${backButton}</div>${studentForm({}, config.today, metrics)}</section>`;
        const form = view.querySelector('form');
        bindCalculatedBmi(form);
        bindForm(form, async data => {
            const initialEvaluation = evaluationData(metrics, data);
            const fields = studentFields(data);
            if (Object.keys(initialEvaluation.values).length) fields.initialEvaluation = initialEvaluation;
            const row = await api('/students', 'POST', fields);
            await open('payments');
            await openEditor(row.id);
        });
    }

    function showSettings() {
        const owned = 'form="site-settings"';
        view.innerHTML = `<section class="site-editor">
          <header class="panel section-line"><h2>Editar sitio</h2>
            <a class="button secondary" href="/" target="_blank" rel="noopener">Ver página pública</a>
          </header>
          <div class="site-editor-layout">
            <div class="site-editor-cards">
              <section class="panel"><h3>Sobre el gimnasio</h3><p class="muted">Presenta el propósito del gimnasio en la página pública.</p>
                ${textarea('Objetivo del gimnasio', 'mission', config.mission, 1200, owned)}
              </section>
              <section class="panel"><h3>Logros</h3><p class="muted">Publicar o quitar una foto aplica el cambio de inmediato, sin usar «Guardar cambios».</p>
                ${textarea('Texto de logros', 'achievements', config.achievements, 2000, owned)}
                <h4>Fotos publicadas</h4>
                <div class="site-photo-gallery"></div><p class="message" data-gallery-status role="status"></p>
                <form id="site-photo-form">
                  <div class="site-photo-picker">
                    <label><span>+ Agregar foto</span><small>JPG o PNG, hasta 4 MB</small>
                      <input type="file" name="foto" accept="image/jpeg,image/png" required>
                    </label>
                  </div>
                  <div class="site-photo-selection" hidden><canvas width="120" height="90" aria-label="Vista previa de la foto"></canvas><span></span></div>
                  ${input('Descripción de la foto', 'descripcion', '', 'required maxlength="200"')}
                  <button>Publicar foto</button>${statusLine}
                </form>
              </section>
              <section class="panel"><h3>Horario y contacto</h3><p class="muted">Indica cuándo pueden visitarte y cómo comunicarse con el gimnasio.</p>
                ${textarea('Horarios', 'hours', config.hours, 1500, owned)}
                <div class="site-contact-fields">
                  ${input('Ubicación', 'address', config.address, `${owned} maxlength="300"`)}
                  ${input('WhatsApp', 'whatsapp', config.whatsapp, `${owned} type="tel" inputmode="numeric" maxlength="15" pattern="[1-9][0-9]{7,14}" placeholder="504…" aria-describedby="site-whatsapp-help"`)}
                </div>
                <div class="site-contact-help"><p class="muted" id="site-whatsapp-help">Incluye el código de país y escribe solo números.</p>
                  <button type="button" class="secondary" id="try-whatsapp">Probar enlace</button></div>
                <p class="message" role="status" id="whatsapp-status"></p>
              </section>
            </div>
            <aside class="site-editor-previews" aria-label="Vista previa">
              <div class="site-editor-preview">
                <h3>Página pública</h3>
                <section><h4>Objetivo</h4><p data-preview="mission"></p></section>
                <section><h4>Nuestros logros</h4><p data-preview="achievements"></p></section>
                <section><h4>Horarios</h4><p data-preview="hours"></p></section>
                <section><h4>Ubicación y contacto</h4><p data-preview="address"></p><p data-preview="whatsapp"></p></section>
              </div>
            </aside>
          </div>
          <form id="site-settings" class="site-save-bar">
            <div class="site-save-feedback"><p class="site-unsaved" hidden>Hay cambios sin guardar</p>
              <p class="message" id="site-save-status" role="status"></p></div>
            <div class="site-save-actions"><button type="button" class="secondary" id="site-discard" disabled>Descartar</button>
              <button type="submit" id="site-save" disabled>Guardar cambios</button></div>
          </form>
        </section>`;
        const editor = view.querySelector('.site-editor');
        const form = editor.querySelector('#site-settings');
        const save = form.querySelector('#site-save');
        const discard = form.querySelector('#site-discard');
        const status = form.querySelector('#site-save-status');
        const unsaved = form.querySelector('.site-unsaved');
        const fallback = {
            mission: 'Nuestro objetivo es ayudarte a alcanzar tus metas con una rutina personalizada y seguimiento mes a mes.',
            achievements: 'Sin texto adicional.',
            hours: 'Horario pendiente de publicación.',
            address: 'Dirección pendiente de publicación.'
        };
        const previews = [...editor.querySelectorAll('[data-preview]')];
        const values = () => Object.fromEntries(new FormData(form));
        let saved = values();
        let dirty = false;
        let saving = false;
        let savedTimer;
        function warnBeforeUnload(event) {
            event.preventDefault();
            event.returnValue = '';
        }
        function refresh() {
            const current = values();
            dirty = Object.keys(saved).some(key => current[key] !== saved[key]);
            unsaved.hidden = !dirty;
            save.disabled = !dirty || saving;
            discard.disabled = !dirty || saving;
            if (dirty) window.addEventListener('beforeunload', warnBeforeUnload);
            else window.removeEventListener('beforeunload', warnBeforeUnload);
            for (const preview of previews) {
                const key = preview.dataset.preview;
                const value = current[key].trim();
                preview.textContent = key === 'whatsapp' ? (value ? 'WhatsApp: +' + value : '') : value || fallback[key];
            }
        }
        leaveSiteEditor = () => {
            if (dirty && !window.confirm('Hay cambios sin guardar. ¿Salir de Editar sitio?')) return false;
            window.removeEventListener('beforeunload', warnBeforeUnload);
            clearTimeout(savedTimer);
            return true;
        };
        const whatsAppStatus = editor.querySelector('#whatsapp-status');
        editor.addEventListener('input', event => {
            if (event.target.form !== form) return;
            if (event.target.name === 'whatsapp') whatsAppStatus.textContent = '';
            if (!saving) status.textContent = '';
            refresh();
        });
        discard.addEventListener('click', () => {
            for (const [key, value] of Object.entries(saved)) form.elements[key].value = value;
            status.textContent = '';
            whatsAppStatus.textContent = '';
            refresh();
        });
        form.addEventListener('submit', async event => {
            event.preventDefault();
            if (!dirty || saving) return;
            const submitted = values();
            saving = true;
            clearTimeout(savedTimer);
            status.classList.remove('error');
            status.textContent = 'Guardando…';
            refresh();
            try {
                const result = await api('/settings', 'PUT', submitted);
                Object.assign(config, result);
                saved = Object.fromEntries(Object.keys(submitted).map(key => [key, result[key] ?? submitted[key].trim()]));
                if (!view.contains(editor)) return;
                for (const [key, value] of Object.entries(saved)) {
                    if (form.elements[key].value === submitted[key]) form.elements[key].value = value;
                }
                status.textContent = 'Guardado';
                savedTimer = setTimeout(() => { status.textContent = ''; }, 3000);
            } catch (error) {
                status.classList.add('error');
                status.textContent = error.message;
            } finally {
                saving = false;
                if (view.contains(editor)) refresh();
            }
        });
        editor.querySelector('#try-whatsapp').addEventListener('click', () => {
            const field = form.elements.whatsapp;
            if (!field.value || !field.validity.valid) {
                whatsAppStatus.textContent = 'Escribe un número de WhatsApp válido para probar el enlace.';
                field.focus();
                return;
            }
            whatsAppStatus.textContent = '';
            window.open('https://wa.me/' + field.value, '_blank', 'noopener,noreferrer');
        });
        refresh();

        const gallery = editor.querySelector('.site-photo-gallery');
        const galleryStatus = editor.querySelector('[data-gallery-status]');
        const photoForm = editor.querySelector('#site-photo-form');
        const photoInput = photoForm.elements.foto;
        const selection = photoForm.querySelector('.site-photo-selection');
        const canvas = selection.querySelector('canvas');
        const selectionName = selection.querySelector('span');
        const photoStatus = photoForm.querySelector('[role=status]');
        function renderGallery() {
            gallery.innerHTML = (config.achievementPhotos ?? []).map(photo => `<figure>
              <img src="/api/achievement-photos/${escape(photo.id)}" alt="${escape(photo.descripcion)}" loading="lazy">
              <button type="button" class="secondary" data-remove-photo="${escape(photo.id)}" aria-label="Quitar foto">✕</button>
              <figcaption>${escape(photo.descripcion)}</figcaption>
            </figure>`).join('') || '<p class="muted">Todavía no hay fotos publicadas.</p>';
        }
        renderGallery();
        photoInput.addEventListener('change', async () => {
            selection.hidden = true;
            photoStatus.textContent = '';
            const file = photoInput.files[0];
            if (!file) return;
            if (!file.size || file.size > 4 * 1024 * 1024 || !['image/jpeg', 'image/png'].includes(file.type)) {
                photoStatus.textContent = 'Selecciona una imagen JPG o PNG de hasta 4 MB.';
                return;
            }
            selection.hidden = false;
            selectionName.textContent = file.name;
            canvas.hidden = true;
            try {
                const bitmap = await createImageBitmap(file);
                if (photoInput.files[0] === file) {
                    const scale = Math.min(canvas.width / bitmap.width, canvas.height / bitmap.height);
                    const width = bitmap.width * scale;
                    const height = bitmap.height * scale;
                    const context = canvas.getContext('2d');
                    context.clearRect(0, 0, canvas.width, canvas.height);
                    context.drawImage(bitmap, (canvas.width - width) / 2, (canvas.height - height) / 2, width, height);
                    canvas.hidden = false;
                }
                bitmap.close();
            } catch {
                if (photoInput.files[0] === file) photoStatus.textContent = 'No se pudo mostrar una vista previa de la foto.';
            }
        });
        bindForm(photoForm, async data => {
            config.achievementPhotos = await api('/achievement-photos', 'POST', {
                descripcion: data.descripcion, image: await encodePhoto(data.foto)
            });
            photoForm.reset();
            selection.hidden = true;
            renderGallery();
        });
        gallery.addEventListener('click', async event => {
            const button = event.target.closest('[data-remove-photo]');
            if (!button || !window.confirm('¿Retirar esta foto de la página pública?')) return;
            button.disabled = true;
            try {
                config.achievementPhotos = await api('/achievement-photos/' + button.dataset.removePhoto, 'DELETE');
                renderGallery();
                galleryStatus.textContent = 'Foto retirada de Logros.';
            } catch (error) {
                galleryStatus.textContent = error.message;
            } finally {
                button.disabled = false;
            }
        });
    }

    function showOverview(data) {
        const { profile, payments } = data;
        const plan = readTrainingPlan(profile.plan);
        const latestWeight = data.evaluations.findLast(row => row.values.weight !== undefined)?.values.weight;
        const fields = [
            ['Edad registrada', profile.age == null ? '' : profile.age + ' años'],
            ['Categoría', profile.seasonal_student ? 'Universitario de temporada' : 'Regular'],
            ['Estatura', profile.height == null ? '' : profile.height + ' cm'],
            ['Último peso', latestWeight === undefined ? '' : latestWeight + ' kg'],
            ['Teléfono', profile.phone],
            [profile.imported ? 'Registro en el sistema' : 'Ingreso', profile.joined],
            ['Objetivo', profile.objective],
            ['Base de entrenamiento', profile.training],
            ['Plan general', plan.general],
            ...trainingDays.map((day, index) => [day, plan.days[index]]),
            ['Observaciones internas', profile.notes]
        ];
        showEditor('Ver expediente', profile.name, `<section>
            <dl class="profile-summary">${fields.filter(([, value]) => value).map(([label, value]) =>
                `<div><dt>${label}</dt><dd class="preline">${escape(value)}</dd></div>`).join('')}</dl>
            <div class="actions">
              <button type="button" data-overview="advance">Actualizar avance</button>
              <button type="button" class="secondary" data-overview="edit">Editar ficha</button>
            </div>
        </section>
        <section class="dossier-section"><h3>Acceso al expediente</h3>
          ${profile.identity ? `<p>Acceso ${profile.access_enabled ? 'habilitado' : 'deshabilitado'}.</p>
          <div class="actions">
            ${profile.access_enabled ? '<button type="button" class="secondary" id="reset-member-password" aria-expanded="false" aria-controls="member-password-form">Restablecer contraseña</button>' : ''}
            <button type="button" class="secondary" id="toggle-member-access">${profile.access_enabled ? 'Revocar acceso' : 'Habilitar con clave inicial 1234'}</button>
          </div>
          ${profile.access_enabled ? `<form id="member-password-form" hidden>
            ${input('Nueva contraseña del miembro', 'password', '', 'type="password" required minlength="8" maxlength="128" autocomplete="new-password"')}
            <button>Guardar nueva contraseña</button>${statusLine}
          </form>` : ''}
          <div id="access-status">${statusLine}</div>` : '<p>Guarda el DNI en la ficha para habilitar el acceso.</p>'}
        </section>
        <section class="dossier-section"><h3>Foto del entrenamiento</h3>
          <button type="button" class="secondary" data-photo-kind="training">${data.trainingPhoto ? 'Cambiar foto del entrenamiento' : 'Subir foto del entrenamiento'}</button>
          <form id="photo-form" hidden>
            <div class="form-grid">
              <label>Foto (JPG o PNG, máximo 4 MB)<input type="file" name="photo" accept="image/jpeg,image/png" required></label>
              <div id="photo-date">${input('Fecha de la foto', 'taken_on', config.today, 'type="date" required')}</div>
              ${input('Descripción opcional', 'caption', '', 'maxlength="200"')}
            </div>
            <div class="actions"><button>Guardar foto</button><button type="button" class="secondary" id="close-photo-form">Volver</button></div>${statusLine}
          </form>
          ${trainingPhoto(data.trainingPhoto)}
        </section>
        <section class="dossier-section"><h3>Historial de medidas</h3>${evaluationTables(data)}</section>
        <section class="dossier-section"><h3>Fotos de progreso</h3>
          <button type="button" class="secondary" data-photo-kind="progress">Subir foto de progreso</button>
          ${progressPhotos(data.photos)}
        </section>
        <section class="dossier-section"><h3>Historial de pagos</h3>${paymentHistory(payments, true)}<p role="status" id="ledger-status"></p></section>`, true, true);
        dialog.querySelectorAll('[data-overview]').forEach(button => {
            button.addEventListener('click', () => void openEditor(profile.id, button.dataset.overview));
        });
        const accessPath = '/students/' + profile.id + '/access';
        const resetButton = dialog.querySelector('#reset-member-password');
        const accessButton = dialog.querySelector('#toggle-member-access');
        const accessStatus = dialog.querySelector('#access-status [role=status]');
        if (resetButton) {
            const passwordForm = dialog.querySelector('#member-password-form');
            resetButton.addEventListener('click', () => {
                passwordForm.hidden = !passwordForm.hidden;
                resetButton.setAttribute('aria-expanded', String(!passwordForm.hidden));
                if (!passwordForm.hidden) passwordForm.elements.password.focus();
            });
            bindForm(passwordForm, async ({ password }) => {
                accessButton.disabled = true;
                try {
                    await api(accessPath + '/reset-password', 'POST', { password });
                    passwordForm.reset();
                    passwordForm.hidden = true;
                    resetButton.setAttribute('aria-expanded', 'false');
                    resetButton.focus();
                    accessStatus.textContent = 'Contraseña actualizada. Compártela con el miembro en privado.';
                } finally {
                    accessButton.disabled = false;
                }
            });
        }
        accessButton?.addEventListener('click', async event => {
            const enabled = !profile.access_enabled;
            if (!enabled && !window.confirm('¿Revocar el acceso del miembro y cerrar sus sesiones?')) return;
            const button = event.currentTarget;
            button.disabled = true;
            if (resetButton) resetButton.disabled = true;
            try {
                await api(accessPath, 'PUT', { enabled });
                await openEditor(profile.id);
            } catch (error) {
                button.disabled = false;
                if (resetButton) resetButton.disabled = false;
                accessStatus.textContent = error.message;
            }
        });
        dialog.querySelectorAll('[data-annul-payment], [data-confirm-coverage]').forEach(button => {
            button.addEventListener('click', async () => {
                const annul = button.dataset.annulPayment;
                const reason = annul ? window.prompt('Motivo de la anulación')?.trim() : null;
                if (annul && !reason) return;
                button.disabled = true;
                try {
                    const paymentId = annul ?? button.dataset.confirmCoverage;
                    await api('/students/' + profile.id + '/payments/' + paymentId,
                        annul ? 'DELETE' : 'PATCH', annul ? { reason } : undefined);
                    await openEditor(profile.id);
                } catch (error) {
                    dialog.querySelector('#ledger-status').textContent = error.message;
                    button.disabled = false;
                }
            });
        });
        const photoForm = dialog.querySelector('#photo-form');
        let photoButton;
        dialog.querySelectorAll('[data-photo-kind]').forEach(button => {
            button.addEventListener('click', () => {
                photoButton = button;
                photoForm.reset();
                const isTraining = button.dataset.photoKind === 'training';
                photoForm.querySelector('#photo-date').hidden = isTraining;
                photoForm.elements.taken_on.disabled = isTraining;
                photoForm.querySelector('[role=status]').textContent = '';
                button.after(photoForm);
                photoForm.hidden = false;
                photoForm.elements.photo.focus();
            });
        });
        photoForm.querySelector('#close-photo-form').addEventListener('click', () => {
            photoForm.hidden = true;
            photoButton.focus();
        });
        bindForm(photoForm, async ({ photo, taken_on, caption }) => {
            const kind = photoButton.dataset.photoKind;
            const image = await encodePhoto(photo);
            await api('/students/' + profile.id + '/photos', 'POST', { kind, taken_on, caption, image });
            if (dialog.open && dialog.contains(photoForm)) await openEditor(profile.id);
        });
    }

    function showEditor(title, subtitle, content, showBack = true, wide = false) {
        dialog.classList.toggle('admin-dialog-wide', wide);
        dialog.classList.toggle('renewal-sheet', title === 'Renovar');
        dialog.classList.toggle('payment-instructions-sheet', title === 'Datos para pagar');
        dialog.innerHTML = `<div class="section-line">
          <div><h2 id="admin-dialog-title" tabindex="-1">${title}</h2>${subtitle ? `<p class="muted">${escape(subtitle)}</p>` : ''}</div>
          ${showBack ? returnButton : ''}
        </div>${content}`;
        if (!dialog.open) dialog.showModal();
        dialog.querySelector('h2').focus();
    }

    function showPaymentInstructions(value, origin, onSave) {
        showEditor('Datos para pagar', '', `
            <p>Los miembros lo ven en su perfil cuando se acerca el cobro o el pago está vencido.</p>
            <form>
              ${textarea('Datos para pagar', 'paymentInstructions', value, 1500)}
              <section class="site-editor-preview member-status">
                <h3>Así lo verá el miembro</h3>
                <p><strong class="pill member-status-due-soon">Vence en 5 días</strong></p>
                <h4>Datos para pagar</h4><p data-instructions-preview></p>
              </section>
              ${statusLine}
              <div class="actions payment-instructions-footer">
                <button type="button" class="secondary" data-return>Cancelar</button>
                <button type="submit">Guardar</button>
              </div>
            </form>`, false);
        dialog.addEventListener('close', () => {
            if (!dialog.open) origin.focus();
        }, { once: true });
        const form = dialog.querySelector('form');
        const field = form.elements.paymentInstructions;
        const preview = form.querySelector('[data-instructions-preview]');
        const updatePreview = () => {
            preview.textContent = field.value.trim() || 'Sin datos para pagar registrados.';
        };
        field.addEventListener('input', updatePreview);
        updatePreview();
        bindForm(form, async data => {
            const result = await api('/settings', 'PATCH', data);
            onSave(result.paymentInstructions);
            if (dialog.open && dialog.contains(form)) dialog.close();
        });
    }

    function showMemberEdit(profile) {
        showEditor('Editar ficha', profile.name, studentForm(profile, config.today));
        const form = dialog.querySelector('form');
        bindForm(form, async fields => {
            await api('/students/' + profile.id, 'PUT', studentFields(fields));
            await finishEdit(form);
        });
    }

    function showRenewal(profile, today) {
        const path = '/students/' + profile.id + '/payments';
        showEditor('Renovar', '', `
            <form class="renewal-form">
              <div class="billing-renewal-member">${memberAvatar(profile)}
                <div><h3>${escape(profile.name)}</h3><div class="renewal-member-meta">
                  ${billingState(profile, true)}<span>cobro día ${billingDay(profile)}</span></div></div></div>
              <fieldset class="renewal-months"><legend>Meses</legend><div>
                ${[1, 2, 3, 4, 5].map(months => `<label><input type="radio" name="months" value="${months}" ${months === 1 ? 'checked' : ''}><span>${months}</span></label>`).join('')}
              </div></fieldset>
              <div class="renewal-fields">
                ${input('Fecha de pago', 'paid_on', today, `type="date" max="${today}" required`)}
                ${input('Monto por mes (L)', 'amount', (monthlyPaymentCents / 100).toFixed(2), 'readonly')}
              </div>
              <div class="renewal-summary" aria-live="polite">
                <dl>
                  <div><dt>Pago</dt><dd data-renewal-paid>hoy, ${shortRenewalDate(today)}</dd></div>
                  <div><dt>Cubre</dt><dd data-renewal-range>—</dd></div>
                  <div><dt>Próximo cobro</dt><dd><strong data-renewal-due>—</strong></dd></div>
                </dl>
                <p class="renewal-note" data-renewal-note>Calculando cobertura…</p>
              </div>
              ${statusLine}
              <div class="renewal-footer"><button type="submit">Renovar 1 mes · ${currency(monthlyPaymentCents)}</button></div>
            </form>`);
        const form = dialog.querySelector('form');
        const paid = form.querySelector('[data-renewal-paid]');
        const range = form.querySelector('[data-renewal-range]');
        const due = form.querySelector('[data-renewal-due]');
        const note = form.querySelector('[data-renewal-note]');
        const submit = form.querySelector('[type=submit]');
        const payload = () => ({
            paid_on: form.elements.paid_on.value,
            months: Number(form.elements.months.value)
        });
        let request = 0;
        async function updatePreview() {
            const current = ++request;
            const data = payload();
            const buttonText = `Renovar ${data.months} ${data.months === 1 ? 'mes' : 'meses'}`;
            paid.textContent = data.paid_on ? `${data.paid_on === today ? 'hoy, ' : ''}${shortRenewalDate(data.paid_on)}` : '—';
            submit.textContent = `${buttonText} · ${currency(monthlyPaymentCents * data.months)}`;
            const showError = message => {
                range.textContent = '—';
                due.textContent = '—';
                note.textContent = message;
                note.classList.add('renewal-note-warning');
            };
            if (!form.elements.paid_on.validity.valid) {
                showError('Revisa la fecha del pago.');
                return;
            }
            try {
                const result = await api(path + '/preview', 'POST', data);
                if (current !== request) return;
                submit.textContent = `${buttonText} · ${currency(result.totalCents)}`;
                range.textContent = `${shortRenewalDate(result.coverageFrom, result.coverageFrom.slice(0, 4) !== result.coverageTo.slice(0, 4))} al ${shortRenewalDate(result.coverageTo)}`;
                due.textContent = shortRenewalDate(result.nextDue);
                const messages = { kept: 'Conserva su fecha de cobro', reset: 'El nuevo cobro cuenta desde la fecha de pago',
                    first: 'Primer pago: el cobro cuenta desde la fecha de pago' };
                note.textContent = messages[result.coverageReason];
                note.classList.toggle('renewal-note-warning', result.coverageReason === 'reset');
            } catch (error) {
                if (current === request) showError(error.message);
            }
        }
        form.addEventListener('input', updatePreview);
        void updatePreview();
        bindForm(form, async () => {
            const data = payload();
            let result;
            try {
                result = await api(path, 'POST', data);
            } catch (error) {
                if (error.status !== 409 || !window.confirm(error.message + ' ¿Registrar otro pago?')) throw error;
                result = await api(path, 'POST', { ...data, confirmDuplicate: true });
            }
            if (dialog.open && dialog.contains(form)) dialog.close();
            if (activeView === 'payments') await open('payments');
            view.querySelector(`[data-student="${profile.id}"][data-action="renew"]`)?.focus();
            showRenewalNotice(profile, result);
        });
    }

    function showRenewalNotice(profile, result) {
        clearTimeout(noticeTimer);
        const digits = profile.phone?.replace(/\D/g, '') ?? '';
        const phone = digits.length === 8 ? '504' + digits : digits;
        const message = `Pago de ${profile.name} por ${currency(result.totalCents)}. Período cubierto: ${dateLabel(result.coverageFrom)} al ${dateLabel(result.coverageTo)}.`;
        notice.innerHTML = `<p role="status">Pago registrado para ${escape(profile.name)}.</p>
            <div class="actions"><button type="button" class="secondary" data-undo-payment>Deshacer</button>
            ${phone ? `<a class="button secondary" href="https://wa.me/${phone}?text=${encodeURIComponent(message)}" target="_blank" rel="noopener noreferrer">Enviar recibo por WhatsApp</a>` : ''}
            <button type="button" class="secondary" data-dismiss-notice>Cerrar</button></div>`;
        notice.hidden = false;
        const undo = notice.querySelector('[data-undo-payment]');
        notice.querySelector('[data-dismiss-notice]').addEventListener('click', () => { notice.hidden = true; });
        noticeTimer = setTimeout(() => { if (!undo.disabled) undo.remove(); }, 8000);
        undo.addEventListener('click', async () => {
            undo.disabled = true;
            try {
                await api('/students/' + profile.id + '/payments/' + result.paymentId, 'DELETE',
                    { reason: 'Deshecho desde el panel' });
                if (notice.contains(undo)) notice.innerHTML = '<p role="status">Pago anulado.</p>';
                if (activeView === 'payments') await open('payments');
            } catch (error) {
                if (notice.contains(undo)) {
                    notice.querySelector('[role=status]').textContent = error.message;
                    undo.disabled = false;
                }
            }
        });
    }

    function showAdvance(data, period) {
        const { profile, evaluations, metrics } = data;
        const initial = evaluations.find(row => row.period === 'inicio');
        const evaluation = evaluations.find(row => row.period === period);
        const month = config.today.slice(0, 7);
        showEditor(period === 'inicio' ? 'Evaluación inicial' : 'Actualizar avance', profile.name, `
            <form>
              <div class="form-grid">
                ${initial ? selectField('Tipo de evaluación', 'evaluation-type', [['inicio','Evaluación inicial'], ['mes','Seguimiento mensual']], period === 'inicio' ? 'inicio' : 'mes') : ''}
                ${period === 'inicio' ? '' : input('Mes del seguimiento', 'evaluation-period', period, 'type="month" required')}
                ${input('Fecha de evaluación', 'measured_on', evaluation?.measured_on ||
                    (period === 'inicio' || period === month ? config.today : period + '-01'), 'type="date" required')}
              </div>
              ${measureFields(metrics, evaluation?.values)}
              <div class="actions"><button>Guardar evaluación</button>${returnButton}</div>${statusLine}
            </form>`);
        const form = dialog.querySelector('form');
        bindCalculatedBmi(form, profile.height);
        form.elements.namedItem('evaluation-type')?.addEventListener('change', event => {
            showAdvance(data, event.target.value === 'inicio' ? 'inicio' : selectedMonth);
        });
        form.elements.namedItem('evaluation-period')?.addEventListener('change', event => {
            if (event.target.value) showAdvance(data, event.target.value);
        });
        bindForm(form, async fields => {
            await api('/students/' + profile.id + '/evaluations/' + period, 'PUT', evaluationData(metrics, fields));
            await finishEdit(form);
        });
    }

    sectionButtons.forEach(button => button.addEventListener('click', () => {
        if (!desktop.matches) setMenu(false, true);
        void open(button.dataset.view);
    }));
    await open(new URLSearchParams(location.search).get('vista') === 'rutinas' ? 'training' : 'payments');
}
