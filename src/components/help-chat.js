import { api } from '../services/api.js';
import { dateLabel } from './forms.js';

const questions = [
    '¿Cuál es el horario?',
    '¿Cuándo me toca pagar?',
    '¿Ya quedó registrado mi pago?',
    '¿Dónde veo mi rutina?'
];

export async function answerHelpQuestion(question, role, hours, history = []) {
    const text = question.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
    const schedule = /horario|abre|abren|cierra|cierran|apertura|cierre/.test(text);
    const training = /(?:donde|ver|consult|encuentr|muestra).*(?:rutina|plan|entrenamiento)/.test(text);
    const payment = /pag[oaue]|mensualidad|cuota|cobr|venc/.test(text);
    const supplements = /suplement|proteina|creatina|preentreno/.test(text);
    if (supplements && /vend|venta|compr|ped|encarg|recog|retir|envi|precio|cuesta|disponib/.test(text)) {
        return { text: 'Los suplementos se venden por encargo. La venta es local, recoges tu pedido en Beltrand Gym y no hacemos envíos. Consulta disponibilidad y precio antes de hacer el pedido.',
            link: '/#suplementos', label: 'Ver suplementos' };
    }
    if (schedule) {
        return { text: hours?.trim() || 'Abrimos a las 5:10 a. m. y cerramos a las 9:00 p. m. en punto.' };
    }
    if (role !== 'student') return { text: 'Inicia sesión para consultar tu perfil.', link: '/acceso', label: 'Mi cuenta' };
    if (!training && !payment) {
        return { ...await api('/me/help-chat', 'POST', { question, history }), conversation: true };
    }
    const data = await api('/me');
    const dossierLink = { link: '/mi-expediente', label: 'Mi perfil' };
    if (data.access === 'change-password' || data.access === 'terms') {
        const step = data.access === 'terms' ? 'acepta los términos de acceso' : 'cambia tu contraseña inicial';
        return { text: 'Para continuar, ' + step + ' en tu perfil.', ...dossierLink };
    }
    if (data.access === 'frozen') {
        return { text: `Tu perfil está suspendido. La mensualidad venció el ${dateLabel(data.due)}.`, ...dossierLink };
    }
    if (training) return { text: 'Puedes consultar tu rutina en Mi entrenamiento.', link: '/mi-expediente#mi-entrenamiento', label: 'Ver mi rutina' };
    const latest = data.payments.reduce((last, row) => !last || row.paid_on > last.paid_on ? row : last, null);
    const current = data.currentPayment;
    if (/cuando|fecha|proxim|vence|toca|vencimiento/.test(text)) {
        return { text: current ? `La fecha de cobro que aparece en tu perfil es el ${dateLabel(current.due)}.`
            : 'Todavía no tienes una fecha de cobro registrada.', ...dossierLink };
    }
    const status = current ? `Estado de la mensualidad: ${current.status.toLowerCase()}.` : 'Todavía no tienes una mensualidad registrada.';
    const paymentHistory = latest ? ` Último pago registrado el ${dateLabel(latest.paid_on)}.` : ' Aún no hay pagos registrados.';
    return { text: status + paymentHistory, ...dossierLink };
}

export function enableHelpChat(role, hours) {
    const history = [];
    const launch = document.createElement('button');
    launch.className = 'help-chat-launch';
    launch.textContent = 'Chat de ayuda';
    const dialog = document.createElement('dialog');
    dialog.className = 'panel help-chat';
    dialog.setAttribute('aria-labelledby', 'help-chat-title');
    dialog.innerHTML = `<div class="section-line"><h2 id="help-chat-title">Ayuda de Beltrand Gym</h2>
          <button type="button" class="secondary" data-chat-close>Cerrar</button></div>
        <div role="log" aria-label="Conversación" class="help-chat-log">
          <p>Hola. Puedes preguntarme sobre el gimnasio o elegir una pregunta rápida.</p>
        </div>
        <div class="help-chat-questions">${questions.map(question => `<button type="button" class="secondary">${question}</button>`).join('')}</div>
        <form class="help-chat-form">
          <label>Tu pregunta<input name="question" required maxlength="500" autocomplete="off"></label>
          <button>Enviar</button>
        </form>`;
    document.body.append(launch, dialog);
    const form = dialog.querySelector('form');
    const log = dialog.querySelector('[role=log]');
    const questionButtons = dialog.querySelectorAll('.help-chat-questions button');
    const send = form.querySelector('button');
    const append = (text, isQuestion = false) => {
        const message = document.createElement('p');
        message.classList.toggle('help-chat-question', isQuestion);
        message.textContent = text;
        log.append(message);
        log.scrollTop = log.scrollHeight;
        return message;
    };
    async function ask(question) {
        if (!question || send.disabled) return;
        send.disabled = true;
        for (const button of questionButtons) button.disabled = true;
        append(question, true);
        const pending = append('Buscando una respuesta…');
        try {
            const answer = await answerHelpQuestion(question, role, hours, history);
            if (answer.conversation) {
                history.push({ question, answer: answer.text });
                if (history.length > 4) history.shift();
            }
            const message = append(answer.text);
            if (answer.link) {
                const link = document.createElement('a');
                link.href = answer.link;
                link.textContent = answer.label;
                link.addEventListener('click', () => dialog.close());
                message.append(' ', link);
                log.scrollTop = log.scrollHeight;
            }
        } catch (error) {
            append(error.message || 'En este momento no pude responder. Inténtalo de nuevo.');
        } finally {
            pending.remove();
            send.disabled = false;
            for (const button of questionButtons) button.disabled = false;
        }
    }
    launch.addEventListener('click', () => dialog.showModal());
    dialog.querySelector('[data-chat-close]').addEventListener('click', () => dialog.close());
    for (const button of questionButtons) button.addEventListener('click', () => void ask(button.textContent));
    form.addEventListener('submit', event => {
        event.preventDefault();
        const field = form.elements.question;
        const question = field.value.trim();
        field.value = '';
        void ask(question);
    });
}
