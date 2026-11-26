import { api } from './services/api.js';
import { bindForm, input, memberIdentityAttributes, statusLine, escape } from './components/forms.js';
import { home } from './pages/home.js';
import { showSupplementCart } from './pages/supplement-catalog.js';
import { admin } from './pages/admin.js';
import { memberSettings, portal } from './pages/portal.js';
import { registerServiceWorker } from './components/install.js';

const main = document.querySelector('main');
const nav = document.querySelector('#navigation');
const path = location.pathname;
const destination = role => role === 'admin' ? '/panel' : '/mi-expediente';

function access(needsSetup) {
    const setup = path === '/configurar';
    const adminAccess = new URLSearchParams(location.search).get('area') === 'administracion';
    const title = setup ? 'Configurar administrador' : adminAccess ? 'Acceso de administrador' : 'Iniciar sesión';
    main.innerHTML = `<div class="frame auth"><section class="panel"><h1>${title}</h1>
        <form>
          ${setup ? input('Código de configuración', 'token', '', 'required autocomplete="off"') : ''}
          ${input('Número de identidad (DNI)', 'identity', '', `required type="text" autocomplete="username" spellcheck="false" ${setup || adminAccess ? `maxlength="${adminAccess ? 254 : 64}"` : memberIdentityAttributes}`)}
          ${input('Contraseña', 'password', '', `required type="password" maxlength="128" ${setup ? 'minlength="12" autocomplete="new-password"' : 'autocomplete="current-password"'}`)}
          ${!setup && !adminAccess ? '<p class="muted">Usa el DNI de tu ficha y la contraseña que te entregó el gimnasio.</p>' : ''}
          <button>${setup ? 'Crear administrador' : 'Entrar'}</button>${statusLine}
        </form>
        ${adminAccess && needsSetup ? '<p><a href="/configurar">Configurar la primera cuenta de administrador</a></p>' : ''}
    </section></div>`;
    const form = main.querySelector('form');
    bindForm(form, async data => {
        const result = await api(setup ? '/setup' : adminAccess ? '/login' : '/member-login', 'POST', data);
        location.replace(destination(result.role));
    });
}

async function start() {
    const [{ role, needsSetup }, config] = await Promise.all([api('/session'), api('/public')]);
    const inMemberProfile = role === 'student' && path === '/mi-expediente';
    nav.classList.toggle('member-navigation', inMemberProfile);
    nav.innerHTML = `${inMemberProfile ? '' : '<a href="/#entrenamiento">Entrenamiento</a><a href="/#logros">Logros</a><a href="/#suplementos">Suplementos</a><a href="/#contacto">Contacto</a>'}
        ${role ? `<a class="nav-access" href="${destination(role)}">${role === 'admin' ? 'Panel' : 'Mi perfil'}</a>` : '<a class="nav-access" href="/acceso">Mi cuenta</a>'}
        ${role === 'admin' ? '<button type="button" class="text-button" data-logout>Salir</button>' : ''}`;
    registerServiceWorker();
    document.addEventListener('click', async event => {
        const button = event.target.closest('button[data-logout]');
        if (!button) return;
        button.disabled = true;
        try {
            await api('/logout', 'POST', {});
            location.assign('/');
        } catch (error) {
            button.disabled = false;
            window.alert(error.message);
        }
    });
    if (path === '/') return home(main, config);
    if (path === '/carrito') return showSupplementCart(main, config.supplements);
    if (path === '/acceso' && role) return location.replace(destination(role));
    if (path === '/configurar' && !needsSetup) return location.replace('/panel');
    if (path === '/activar') return location.replace('/acceso');
    if (['/acceso', '/configurar'].includes(path)) return access(needsSetup);
    if (!role) return location.replace(path === '/panel' ? '/acceso?area=administracion' : '/acceso');
    if (path !== destination(role)) return location.replace(destination(role));
    if (role === 'admin') return admin(main, config);
    const isSettings = new URLSearchParams(location.search).get('vista') === 'ajustes';
    const settings = document.createElement('a');
    settings.href = '/mi-expediente?vista=ajustes';
    settings.textContent = 'Mis ajustes';
    if (isSettings) settings.setAttribute('aria-current', 'page');
    nav.append(settings);
    const dossier = await api('/me');
    if (isSettings) return memberSettings(main, dossier);
    if (dossier.access === 'change-password') {
        main.innerHTML = `<div class="frame auth"><section class="panel"><h1>Cambia tu contraseña inicial</h1>
          <p>Crea una contraseña de al menos 8 caracteres para abrir tu perfil.</p>
          <form>
            ${input('Nueva contraseña', 'password', '', 'required type="password" minlength="8" maxlength="128" autocomplete="new-password"')}
            ${input('Confirmación de contraseña', 'confirmation', '', 'required type="password" minlength="8" maxlength="128" autocomplete="new-password" aria-describedby="password-match"')}
            <p class="message password-match" id="password-match" aria-live="polite"></p>
            <button>Guardar y continuar</button>${statusLine}
          </form>
        </section></div>`;
        const form = main.querySelector('form');
        const match = form.querySelector('#password-match');
        form.addEventListener('input', () => {
            const { password, confirmation } = form.elements;
            const matches = password.value === confirmation.value;
            const message = !confirmation.value ? '' : matches ? 'Las contraseñas coinciden.' : 'Las contraseñas aún no coinciden.';
            if (match.textContent !== message) match.textContent = message;
            match.classList.toggle('error', Boolean(confirmation.value) && !matches);
        });
        bindForm(form, async ({ password, confirmation }) => {
            if (password !== confirmation) throw new Error('Las contraseñas deben coincidir.');
            await api('/me/password', 'PUT', { password });
            location.reload();
        });
        return;
    }
    portal(main, dossier, config.hours);
}

start().catch(error => {
    main.innerHTML = `<div class="frame workspace"><p role="alert" class="error">${escape(error.message)}</p></div>`;
});
