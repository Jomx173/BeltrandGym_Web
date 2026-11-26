import { bindForm, currency, encodePhoto, escape, input, statusLine, textarea } from '../components/forms.js';
import { api } from '../services/api.js';

const states = {
    recibido: ['Recibido', 'en_preparacion', 'Confirmar encargo'],
    en_preparacion: ['En preparación', 'listo', 'Marcar listo para recoger'],
    listo: ['Listo para recoger', 'entregado', 'Marcar entregado'],
    entregado: ['Entregado']
};

export function showSupplementCatalogEditor(view, catalog, onSave) {
    function list(message = '') {
        view.innerHTML = `<section class="panel">
          <div class="section-line"><h2>Productos</h2><button type="button" data-new-product>Nuevo producto</button></div>
          ${input('Buscar por nombre o categoría', 'search', '', 'type="search"')}
          <p class="message" role="status">${escape(message)}</p>
          <ul class="supplement-cart-list" aria-label="Productos del catálogo"></ul>
        </section>`;
        const search = view.querySelector('[name=search]');
        const rows = view.querySelector('ul');
        function renderRows() {
            const query = search.value.trim().toLocaleLowerCase('es');
            const matches = catalog.filter(product => [product.name, product.category ?? '']
                .some(value => value.toLocaleLowerCase('es').includes(query)));
            rows.innerHTML = matches.map(product => `<li>
              <img src="${escape(product.image)}" alt="" width="72" height="72">
              <div class="supplement-cart-product"><strong>${escape(product.name)}</strong>
                <span>${product.category ? escape(product.category) + ' · ' : ''}${product.priceCents == null ? 'Precio por confirmar' : currency(product.priceCents)}</span>
                <span>${product.available === false ? 'No disponible' : 'Disponible por encargo'}</span>
              </div>
              <button type="button" class="secondary" data-edit-product="${escape(product.id)}" aria-label="Editar ${escape(product.name)}">Editar</button>
            </li>`).join('') || '<li>No se encontraron productos.</li>';
        }
        renderRows();
        search.addEventListener('input', renderRows);
        view.querySelector('[data-new-product]').addEventListener('click', () => edit());
        rows.addEventListener('click', event => {
            const button = event.target.closest('[data-edit-product]');
            if (button) edit(catalog.find(product => product.id === button.dataset.editProduct));
        });
    }

    function edit(product) {
        view.innerHTML = `<section class="panel"><div class="section-line">
          <h2>${product ? 'Editar producto' : 'Nuevo producto'}</h2>
          <button class="secondary" type="button" data-product-back>Volver a productos</button>
        </div><form>
          ${input('Nombre', 'name', product?.name, 'required maxlength="70"')}
          ${input('Categoría', 'category', product?.category, 'maxlength="60"')}
          ${input('Precio unitario (L)', 'price', product?.priceCents == null ? '' : (product.priceCents / 100).toFixed(2),
            'type="number" min="0.01" max="1000000" step="0.01"' + (product?.priceCents == null && product ? '' : ' required'))}
          ${textarea('Descripción', 'description', product?.description, 500)}
          ${product?.image ? `<img class="product-editor-photo" src="${escape(product.image)}" alt="Foto actual del producto">` : ''}
          <label>${product ? 'Reemplazar foto' : 'Foto del producto'} (JPG o PNG, hasta 4 MB)
            <input type="file" name="photo" accept="image/jpeg,image/png" ${product ? '' : 'required'}>
          </label>
          <label class="example-toggle"><input type="checkbox" name="available" ${product?.available !== false ? 'checked' : ''}> Disponible por encargo</label>
          <button>Guardar producto</button>${statusLine}
        </form></section>`;
        view.querySelector('[data-product-back]').addEventListener('click', () => list());
        const form = view.querySelector('form');
        form.elements.description.required = true;
        bindForm(form, async ({ name, description, category, price, photo, available }) => {
            const data = { name, description, category, priceCents: price === '' ? null : Math.round(Number(price) * 100),
                available: available === 'on' };
            if (photo.size) data.image = await encodePhoto(photo);
            const path = product ? '/supplement-catalog/' + product.id : '/supplement-catalog';
            catalog = await api(path, product ? 'PUT' : 'POST', data);
            onSave(catalog);
            if (view.contains(form)) list('Producto guardado.');
        });
    }
    list();
}

export function showSupplementOrders(view, orders) {
    const render = (openedId, message = '') => {
        view.innerHTML = `<section class="panel"><h2>Encargos de suplementos</h2>
            <p class="muted">Pedidos de la página · Retiro en el gimnasio</p>
            <p class="message" role="status">${escape(message)}</p>
            ${orders.length ? orders.map(order => {
                const [label, next, action] = states[order.estado];
                const items = order.articulos ?? [order];
                const quoted = items.every(item => Number.isInteger(item.precio_centavos))
                    ? items.reduce((sum, item) => sum + item.precio_centavos * item.cantidad, 0) : null;
                return `<details class="monthly-result"${order.id === openedId ? ' open' : ''}>
                  <summary><strong>#${order.id} · ${escape(order.cliente)}</strong> · ${label}</summary>
                  <ul>${items.map(item => `<li>${escape(item.producto)} · ${item.cantidad} ${item.cantidad === 1 ? 'unidad' : 'unidades'}
                    ${Number.isInteger(item.precio_centavos) ? ` · ${currency(item.precio_centavos)} por unidad` : ''}</li>`).join('')}</ul>
                  <p>Teléfono: <a href="tel:${escape(order.telefono)}">${escape(order.telefono)}</a></p>
                  <p>Total: ${order.total_centavos === null ? 'Pendiente de cotizar' : currency(order.total_centavos)}</p>
                  <p>Pago: ${order.pagado_en_efectivo ? 'Efectivo registrado' : 'Pendiente'}</p>
                  ${next ? `<form data-order="${order.id}">
                    ${order.estado === 'recibido' ? input('Total cotizado (L)', 'total', quoted === null ? '' : (quoted / 100).toFixed(2),
                        'type="number" required min="0.01" max="1000000" step="0.01"') : ''}
                    ${order.estado === 'listo' ? '<label class="example-toggle"><input type="checkbox" name="cash"> Recibí el pago en efectivo</label>' : ''}
                    <button>${action}</button>${statusLine}
                  </form>` : ''}
                </details>`;
            }).join('') : '<p>Todavía no hay encargos registrados.</p>'}
        </section>`;
        for (const form of view.querySelectorAll('form[data-order]')) {
            const order = orders.find(row => String(row.id) === form.dataset.order);
            bindForm(form, async fields => {
                const [, estado] = states[order.estado];
                const total_centavos = order.estado === 'recibido' ? Math.round(Number(fields.total) * 100) : order.total_centavos;
                const pagado_en_efectivo = fields.cash === 'on';
                await api('/supplement-orders/' + order.id, 'PUT', { estado, total_centavos, pagado_en_efectivo });
                Object.assign(order, { estado, total_centavos, pagado_en_efectivo });
                if (view.contains(form)) render(order.id, `Encargo #${order.id} · ${states[estado][0]}`);
            });
        }
    };
    render(orders[0]?.id);
}
