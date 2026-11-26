import { escape } from '../components/forms.js';
import { bindSupplementCatalog, supplementCatalog } from './supplement-catalog.js';

export function home(main, config) {
    const mission = config.mission || 'Nuestro objetivo es ayudarte a alcanzar tus metas con una rutina personalizada y seguimiento mes a mes.';
    const info = [
        ['horarios', 'Horarios', config.hours, 'Horario pendiente de publicación.'],
        ['contacto', 'Ubicación y contacto', config.address, 'Dirección pendiente de publicación.']
    ];
    const whatsapp = config.whatsapp ? `<a class="button" href="https://wa.me/${escape(config.whatsapp)}" target="_blank" rel="noopener noreferrer">Escribir por WhatsApp</a>` : '';
    main.innerHTML = `
      <section class="hero">
        <img class="hero-photo" src="/src/assets/seguimiento.jpg" alt="" width="1536" height="1024" fetchpriority="high">
        <div class="frame hero-content">
          <h1>Entrena a tu <span>ritmo.</span></h1>
          <p>Tu entrenador prepara una rutina según tu objetivo y revisa tus avances contigo cada mes.</p>
          <div class="actions"><a class="button" href="#entrenamiento">Conoce el entrenamiento</a><a class="button secondary" href="#visita">Horarios y contacto</a></div>
        </div>
      </section>
      <section class="method-band" id="entrenamiento" aria-labelledby="method-title">
        <div class="frame">
          <h2 id="method-title">Cómo empezar</h2>
          <ol class="training-steps">
            <li><strong>Cuéntanos tu objetivo</strong><p>Platícanos qué quieres lograr y cómo has entrenado hasta ahora.</p></li>
            <li><strong>Haz tu evaluación inicial</strong><p>El entrenador registra tus medidas y prepara tu rutina.</p></li>
            <li><strong>Revisa tu avance</strong><p>Consulta tu plan y compara tus medidas cada mes en <a href="/acceso">Mi perfil</a>.</p></li>
          </ol>
        </div>
      </section>
      <section class="frame mission" id="nosotros" aria-labelledby="mission-title">
        <h2 id="mission-title">Objetivo</h2>
        <p class="preline">${escape(mission)}</p>
      </section>
      <div class="frame public-info" id="visita">${info.map(([id, title, value, fallback]) => `
        <section class="public-section" id="${id}"><h2>${title}</h2><p class="preline">${escape(value || fallback)}</p>${id === 'contacto' ? whatsapp : ''}</section>`).join('')}
        <section class="public-section supplements-section" id="suplementos">
          ${supplementCatalog(config.supplements)}
          ${config.whatsapp ? `<a class="button" href="https://wa.me/${escape(config.whatsapp)}?text=${encodeURIComponent('Hola, quisiera consultar por un suplemento por encargo.')}" target="_blank" rel="noopener noreferrer">Consultar por WhatsApp</a>`
            : '<p>Haz tu consulta en la recepción del gimnasio.</p>'}
        </section>
      </div>
      <section class="achievements" id="logros" aria-labelledby="achievements-title"><div class="frame">
        <h2 id="achievements-title">Nuestros logros</h2>
        ${config.achievements ? `<p class="preline">${escape(config.achievements)}</p>` : ''}
        ${config.achievementPhotos?.length ? `<div class="achievement-gallery">${config.achievementPhotos.map(photo => `
          <figure><img src="/api/achievement-photos/${escape(photo.id)}" alt="${escape(photo.descripcion)}" loading="lazy">
            <figcaption>${escape(photo.descripcion)}</figcaption>
          </figure>`).join('')}</div>` : ''}
        <div class="achievement-gallery" aria-label="Pasarela de logros">
          <div class="achievement-slides" aria-live="polite">
          <figure>
            <img src="/src/assets/trofeos.jpg" alt="Trofeos y medallas sobre una superficie oscura" width="1536" height="1024" loading="lazy">
          </figure>
          <figure class="slide-preview" aria-hidden="true">
            <img src="/src/assets/poses.jpg" alt="Atletas adultos haciendo poses de fisicoculturismo sobre un escenario" width="1536" height="1024" loading="lazy">
          </figure>
          </div>
          <button type="button" class="achievement-arrow previous" data-step="-1" aria-label="Imagen anterior"><span aria-hidden="true">‹</span></button>
          <button type="button" class="achievement-arrow next" data-step="1" aria-label="Imagen siguiente"><span aria-hidden="true">›</span></button>
          <p class="achievement-count" aria-hidden="true"></p>
        </div>
        <p class="gallery-note">Imágenes ilustrativas.</p>
      </div></section>`;

    const gallery = main.querySelector('.achievement-gallery');
    const slides = [...gallery.querySelectorAll('figure')];
    const count = gallery.querySelector('.achievement-count');
    let current = 0;
    const show = (index) => {
        current = (index + slides.length) % slides.length;
        const preview = (current + 1) % slides.length;
        slides.forEach((slide, position) => {
            const isCurrent = position === current;
            slide.classList.toggle('slide-preview', !isCurrent);
            slide.hidden = !isCurrent && position !== preview;
            slide.setAttribute('aria-hidden', String(!isCurrent));
        });
        count.textContent = `${current + 1} de ${slides.length}`;
    };
    gallery.querySelectorAll('[data-step]').forEach(button => {
        button.addEventListener('click', () => show(current + Number(button.dataset.step)));
    });
    show(0);
    const supplementsSection = main.querySelector('#suplementos');
    bindSupplementCatalog(supplementsSection, config.supplements);
    if (location.hash === '#suplementos') supplementsSection.scrollIntoView();
}
