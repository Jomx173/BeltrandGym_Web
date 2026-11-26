import { bindForm, clientNameAttributes, clientPhoneAttributes, currency, escape, input, statusLine } from '../components/forms.js';
import { api } from '../services/api.js';
import { supplements } from '../services/supplement-catalog.js';

const cartKey = 'jbgym.supplement-cart';
const totalQuantity = cart => [...cart.values()].reduce((sum, value) => sum + value, 0);

function readCart(catalog) {
    const cart = new Map();
    try {
        const saved = JSON.parse(sessionStorage.getItem(cartKey)) ?? {};
        for (const { id } of catalog) {
            const value = saved[id];
            if (Number.isInteger(value) && value > 0 && totalQuantity(cart) + value <= 99) cart.set(id, value);
        }
    } catch {
        // Ignore invalid values left by the browser.
    }
    return cart;
}

function saveCart(cart) {
    sessionStorage.setItem(cartKey, JSON.stringify(Object.fromEntries(cart)));
}

const priceLabel = product => product.priceCents == null ? 'Precio por confirmar' : currency(product.priceCents);

export function supplementCatalog(catalog = supplements) {
    return `<h2>Suplementos por encargo</h2>
        <a href="/carrito" class="button supplement-cart-link" aria-label="Abrir carrito">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M2 3h3l2.3 12h12.4L22 7H6"/><circle cx="9" cy="20" r="1"/><circle cx="18" cy="20" r="1"/>
          </svg>
          <span class="supplement-cart-badge" data-cart-count aria-hidden="true" hidden>0</span>
        </a>
      <p>Venta local por encargo. Recoge tu pedido en Beltrand Gym.</p>
      <div class="supplement-grid">${catalog.map(product => `
        <article class="panel supplement-card">
          <img src="${escape(product.image)}" alt="${escape(product.name)}" width="1024" height="1024" loading="lazy">
          <div><h3>${escape(product.name)}</h3><p>${escape(product.description)}</p>
            <p class="supplement-price"><strong>${priceLabel(product)}</strong></p>
            <button type="button" data-add-supplement="${product.id}" aria-label="${product.available === false ? 'No disponible' : 'Pedir'} ${escape(product.name.toLowerCase())}" ${product.available === false ? 'disabled' : ''}>${product.available === false ? 'No disponible' : 'Pedir'}</button>
          </div>
        </article>`).join('')}</div>
      <p class="message" data-cart-status role="status"></p>`;
}

export function bindSupplementCatalog(section, catalog = supplements) {
    const count = section.querySelector('[data-cart-count]');
    const status = section.querySelector('[data-cart-status]');
    const link = section.querySelector('.supplement-cart-link');
    const updateCount = () => {
        const total = totalQuantity(readCart(catalog));
        count.textContent = total;
        count.hidden = total === 0;
        link.setAttribute('aria-label', `Abrir carrito (${total} ${total === 1 ? 'unidad' : 'unidades'})`);
    };
    window.addEventListener('pageshow', updateCount);
    updateCount();
    for (const button of section.querySelectorAll('[data-add-supplement]')) {
        button.addEventListener('click', () => {
            const cart = readCart(catalog);
            if (totalQuantity(cart) >= 99) {
                status.textContent = 'Tu carrito admite hasta 99 unidades.';
                return;
            }
            const id = button.dataset.addSupplement;
            cart.set(id, (cart.get(id) ?? 0) + 1);
            saveCart(cart);
            updateCount();
            status.textContent = catalog.find(product => product.id === id).name + ' se agregó al carrito.';
        });
    }
}

export function showSupplementCart(main, catalog = supplements) {
    main.innerHTML = `<div class="frame workspace supplement-checkout">
      <header class="section-line"><h1>Tu carrito</h1>
        <a href="/#suplementos" class="button secondary" data-back-catalog>Seguir eligiendo</a>
      </header>
      <div class="supplement-checkout-layout">
        <section class="panel"><h2>Productos elegidos</h2>
          <p data-empty-cart>Tu carrito está vacío.</p>
          <ul class="supplement-cart-list" aria-label="Suplementos en el carrito"></ul>
          <p data-cart-total></p>
          <p id="supplement-receipt" class="message" aria-live="polite"></p>
        </section>
        <form id="supplement-order" class="panel" hidden>
          <h2>Datos para el retiro</h2>
          ${input('Nombre', 'cliente', '', clientNameAttributes)}
          ${input('Número de celular', 'telefono', '', `${clientPhoneAttributes} required minlength="7" maxlength="15" pattern="[0-9]{7,15}"`)}
          <label class="example-toggle"><input type="checkbox" name="pickup" required> Recogeré mi encargo en Beltrand Gym.</label>
          <p class="muted">El gimnasio confirmará el precio y la disponibilidad.</p>
          <button>Enviar encargo</button>${statusLine}
        </form>
      </div>
    </div>`;
    const form = main.querySelector('#supplement-order');
    const list = main.querySelector('.supplement-cart-list');
    const receipt = main.querySelector('#supplement-receipt');
    const back = main.querySelector('[data-back-catalog]');
    const totalLabel = main.querySelector('[data-cart-total]');
    let cart = readCart(catalog);
    let sending = false;

    function render() {
        const total = totalQuantity(cart);
        main.querySelector('[data-empty-cart]').hidden = total > 0 || Boolean(receipt.textContent);
        form.hidden = total === 0;
        const products = catalog.filter(product => cart.has(product.id));
        const available = products.every(product => product.available !== false);
        const priced = products.every(product => product.priceCents != null);
        totalLabel.textContent = !total ? '' : priced
            ? 'Total estimado: ' + currency(products.reduce((sum, product) => sum + product.priceCents * cart.get(product.id), 0))
            : 'Total por confirmar por el gimnasio.';
        form.querySelector('button[type=submit], button:not([type])').disabled = !available;
        list.innerHTML = products.map(product => `
          <li>
            <img src="${escape(product.image)}" alt="" width="72" height="72">
            <div class="supplement-cart-product"><strong>${escape(product.name)}</strong>
              <span>${product.available === false ? 'No disponible. Quita este producto para enviar tu encargo.' : priceLabel(product)}</span>
            </div>
            <div class="supplement-quantity">
              <button type="button" class="secondary" data-cart-item="${product.id}" data-change="-1" aria-label="Quitar una unidad de ${escape(product.name)}">−</button>
              <span>${cart.get(product.id)}</span>
              <button type="button" class="secondary" data-cart-item="${product.id}" data-change="1" aria-label="Agregar una unidad de ${escape(product.name)}" ${total >= 99 || product.available === false ? 'disabled' : ''}>+</button>
            </div>
          </li>`).join('');
    }

    window.addEventListener('pageshow', () => {
        cart = readCart(catalog);
        render();
    });
    list.addEventListener('click', event => {
        const button = event.target.closest('[data-cart-item]');
        if (!button || sending) return;
        const { cartItem, change: delta } = button.dataset;
        const updated = cart.get(cartItem) + Number(delta);
        if (updated > 0) cart.set(cartItem, updated);
        else cart.delete(cartItem);
        saveCart(cart);
        render();
        const replacement = [...list.querySelectorAll('[data-cart-item]')]
            .find(control => control.dataset.cartItem === cartItem && control.dataset.change === delta && !control.disabled);
        (replacement ?? back).focus();
    });
    bindForm(form, async ({ cliente, telefono, pickup }) => {
        if (!cart.size || sending) return;
        sending = true;
        receipt.textContent = '';
        try {
            const articulos = [...cart].map(([id, cantidad]) => ({ id, cantidad }));
            const { id } = await api('/supplement-orders', 'POST', { cliente, telefono, articulos, recoge_en_gimnasio: pickup === 'on' });
            cart.clear();
            saveCart(cart);
            form.reset();
            receipt.textContent = `Encargo #${id} recibido. El gimnasio te contactará para confirmar disponibilidad y precio.`;
            render();
            back.focus();
        } finally {
            sending = false;
        }
    });
    render();
}
