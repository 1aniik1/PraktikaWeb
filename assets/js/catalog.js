(() => {
    const STORAGE_KEY = 'signal-menu-catalog-v1';
    const CATEGORY_KEY = 'signal-menu-categories-v1';
    const DATA_URL = 'data/menu.json';
    const CATEGORY_URL = 'data/categories.json';
    const FALLBACK_IMAGE = 'https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?auto=format&fit=crop&w=900&q=85';
    let categories = ['Кава', 'Сезонні напої', 'Випічка й десерти', 'Сніданки'];

    const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (character) => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[character]);

    function validImageUrl(value) {
        if (!value) return '';
        try {
            const url = new URL(value, window.location.href);
            return ['http:', 'https:'].includes(url.protocol) ? url.href : '';
        } catch {
            return '';
        }
    }

    function validateCatalog(value) {
        if (!Array.isArray(value)) throw new Error('JSON має містити список товарів.');
        const products = value.map((item, index) => {
            if (!item || typeof item !== 'object') throw new Error(`Некоректний запис №${index + 1}.`);
            const price = Number(item.price);
            if (!String(item.name ?? '').trim() || !Number.isFinite(price) || price < 0) {
                throw new Error(`Перевір назву та ціну у записі №${index + 1}.`);
            }
            return {
                id: String(item.id || `item-${Date.now()}-${index}`),
                name: String(item.name).trim(),
                category: categories.includes(item.category) ? item.category : categories[0],
                description: String(item.description ?? '').trim(),
                price,
                image: validImageUrl(String(item.image ?? '')) || FALLBACK_IMAGE,
                available: item.available !== false
            };
        });
        const names = products.map((product) => product.name.toLocaleLowerCase('uk'));
        if (new Set(names).size !== names.length) throw new Error('У каталозі є позиції з однаковими назвами.');
        return products;
    }

    function validateCategories(value) {
        if (!Array.isArray(value) || value.some((name) => typeof name !== 'string' || !name.trim())) {
            throw new Error('Файл категорій має містити список назв.');
        }
        const result = value.map((name) => name.trim());
        if (new Set(result.map((name) => name.toLocaleLowerCase('uk'))).size !== result.length) {
            throw new Error('Назви категорій мають бути унікальними.');
        }
        if (!result.length) throw new Error('У каталозі має бути хоча б одна категорія.');
        return result;
    }

    async function readCategorySeed() {
        const response = await fetch(CATEGORY_URL, { cache: 'no-store' });
        if (!response.ok) throw new Error('Не вдалося завантажити data/categories.json.');
        return validateCategories(await response.json());
    }

    async function readSeed() {
        const response = await fetch(DATA_URL, { cache: 'no-store' });
        if (!response.ok) throw new Error('Не вдалося завантажити data/menu.json.');
        return validateCatalog(await response.json());
    }

    async function start() {
        const isMenu = document.querySelector('[data-menu-catalog]');
        const isAdmin = document.querySelector('[data-admin-catalog]');
        const isPreview = document.querySelector('[data-menu-preview]');
        if (!isMenu && !isAdmin && !isPreview) return;

        const status = document.querySelector('[data-catalog-status]');
        let products;
        let activeCategory = 'Усі';
        let searchTerm = '';
        let editingId = null;

        const setStatus = (message, kind = '') => {
            if (!status) return;
            status.textContent = message;
            status.className = `catalog-status${kind ? ` is-${kind}` : ''}`;
        };

        const save = () => {
            try {
                localStorage.setItem(STORAGE_KEY, JSON.stringify(products));
                setStatus('Зміни збережено.', 'success');
                render();
                return true;
            } catch {
                setStatus('Браузер не дозволив зберегти зміни. Перевір вільне місце або налаштування сховища.', 'error');
                return false;
            }
        };

        const renderMenu = () => {
            const container = document.querySelector('[data-menu-catalog]');
            const select = document.querySelector('[data-menu-filter]');
            const search = document.querySelector('[data-menu-search]');
            if (!container) return;
            const query = searchTerm.toLocaleLowerCase('uk');
            const visible = products.filter((product) => product.available && (activeCategory === 'Усі' || product.category === activeCategory)
                && (!query || `${product.name} ${product.description}`.toLocaleLowerCase('uk').includes(query)));
            container.innerHTML = visible.length ? visible.map((product) => `
                <article class="menu-card catalog-card">
                    <img src="${escapeHtml(validImageUrl(product.image) || FALLBACK_IMAGE)}" alt="${escapeHtml(product.name)}" loading="lazy">
                    <div class="menu-card-copy">
                        <span class="card-index">${escapeHtml(product.category)}</span>
                        <h3>${escapeHtml(product.name)}</h3>
                        <p>${escapeHtml(product.description)}</p>
                        <strong class="catalog-price">${escapeHtml(product.price)} ₴</strong>
                    </div>
                </article>`).join('') : '<p class="catalog-empty">У цій категорії зараз немає доступних позицій.</p>';
            if (select) select.value = activeCategory;
            if (search) search.value = searchTerm;
        };

        const renderPreview = () => {
            const container = document.querySelector('[data-menu-preview]');
            if (!container) return;
            const featured = products.filter((product) => product.available).slice(0, 3);
            container.innerHTML = featured.length ? featured.map((product, index) => `
                <a class="menu-card" href="menu.html">
                    <img src="${escapeHtml(validImageUrl(product.image) || FALLBACK_IMAGE)}" alt="${escapeHtml(product.name)}" loading="lazy">
                    <div class="menu-card-copy">
                        <span class="card-index">${String(index + 1).padStart(2, '0')} · ${escapeHtml(product.category)}</span>
                        <h3>${escapeHtml(product.name)}</h3>
                        <p>${escapeHtml(product.description)}</p>
                    </div>
                    <span class="round-arrow" aria-hidden="true">↗</span>
                </a>`).join('') : '<p class="catalog-empty">Меню оновлюється — завітай трохи пізніше.</p>';
        };

        const renderAdmin = () => {
            const tbody = document.querySelector('[data-admin-list]');
            const productSelect = document.querySelector('[data-category-select]');
            const categoryFilter = document.querySelector('[data-menu-filter]');
            if (productSelect) productSelect.innerHTML = categories.map((category) => `<option value="${escapeHtml(category)}">${escapeHtml(category)}</option>`).join('');
            if (categoryFilter) {
                const current = activeCategory;
                categoryFilter.innerHTML = `<option value="Усі">Усі категорії</option>${categories.map((category) => `<option value="${escapeHtml(category)}">${escapeHtml(category)}</option>`).join('')}`;
                activeCategory = current === 'Усі' || categories.includes(current) ? current : 'Усі';
            }
            const total = document.querySelector('[data-stat-total]');
            const categoryCount = document.querySelector('[data-stat-categories]');
            const available = document.querySelector('[data-stat-available]');
            if (total) total.textContent = products.length;
            if (categoryCount) categoryCount.textContent = categories.length;
            if (available) available.textContent = products.filter((product) => product.available).length;
            if (!tbody) return;
            tbody.innerHTML = products.length ? products.map((product) => `
                <tr>
                    <td><strong>${escapeHtml(product.name)}</strong><small>${escapeHtml(product.description)}</small></td>
                    <td>${escapeHtml(product.category)}</td>
                    <td>${escapeHtml(product.price)} ₴</td>
                    <td><button class="availability ${product.available ? 'is-available' : 'is-unavailable'}" type="button" data-toggle-available="${escapeHtml(product.id)}" aria-pressed="${product.available}">${product.available ? 'Є в меню' : 'Немає'}</button></td>
                    <td class="admin-actions">
                        <button class="button button-outline" type="button" data-edit-product="${escapeHtml(product.id)}">Редагувати</button>
                        <button class="button button-outline" type="button" data-delete-product="${escapeHtml(product.id)}">Видалити</button>
                    </td>
                </tr>`).join('') : '<tr><td colspan="5">Каталог поки порожній. Додай першу позицію у формі.</td></tr>';
        };

        const renderCategories = () => {
            const container = document.querySelector('[data-category-list]');
            if (!container) return;
            container.innerHTML = categories.map((category, index) => `
                <div class="category-admin-row" data-category-index="${index}">
                    <input class="category-edit-name" aria-label="Назва категорії" value="${escapeHtml(category)}" maxlength="50">
                    <button class="button button-outline" type="button" data-save-category>Зберегти назву</button>
                    <button class="button button-outline" type="button" data-delete-category>Видалити</button>
                </div>`).join('');
        };

        function render() {
            renderCategories();
            renderAdmin();
            renderMenu();
            renderPreview();
        }

        try {
            const saved = localStorage.getItem(STORAGE_KEY);
            const savedCategories = localStorage.getItem(CATEGORY_KEY);
            categories = savedCategories === null ? await readCategorySeed() : validateCategories(JSON.parse(savedCategories));
            if (saved === null) {
                products = await readSeed();
            } else {
                try {
                    products = validateCatalog(JSON.parse(saved));
                } catch {
                    products = await readSeed();
                    setStatus('Збережена копія меню була пошкоджена. Завантажено початкові дані.', 'error');
                }
            }
            if (products.some((product) => !categories.includes(product.category))) {
                products = products.map((product) => ({ ...product, category: categories.includes(product.category) ? product.category : categories[0] }));
            }
        } catch (error) {
            setStatus(`${error.message} Запусти сайт через локальний вебсервер, наприклад Live Server у VS Code.`, 'error');
            document.querySelector('[data-admin-tools]')?.setAttribute('hidden', '');
            document.querySelector('.admin-layout')?.setAttribute('hidden', '');
            document.querySelector('[data-menu-catalog]')?.replaceChildren(Object.assign(document.createElement('p'), {
                className: 'catalog-empty', textContent: 'Щоб завантажити меню з JSON-файлу, відкрий сайт через Live Server у VS Code.'
            }));
            document.querySelector('[data-menu-preview]')?.replaceChildren(Object.assign(document.createElement('p'), {
                className: 'catalog-empty', textContent: 'Відкрий сайт через Live Server, щоб завантажити меню.'
            }));
            return;
        }
        render();
        setStatus('Меню завантажено.');

        const filter = document.querySelector('[data-menu-filter]');
        filter?.addEventListener('change', () => {
            activeCategory = filter.value;
            renderMenu();
        });
        document.querySelector('[data-menu-search]')?.addEventListener('input', (event) => {
            searchTerm = event.target.value.trim();
            renderMenu();
        });

        const form = document.querySelector('[data-product-form]');
        const cancel = document.querySelector('[data-cancel-edit]');
        const categoryStatus = document.querySelector('[data-category-status]');
        const setCategoryStatus = (message, kind = '') => {
            if (!categoryStatus) return;
            categoryStatus.textContent = message;
            categoryStatus.className = `catalog-status${kind ? ` is-${kind}` : ''}`;
        };

        const saveAll = () => {
            try {
                localStorage.setItem(CATEGORY_KEY, JSON.stringify(categories));
                localStorage.setItem(STORAGE_KEY, JSON.stringify(products));
                render();
                return true;
            } catch {
                setCategoryStatus('Не вдалося зберегти зміни.');
                return false;
            }
        };

        document.querySelector('[data-category-form]')?.addEventListener('submit', (event) => {
            event.preventDefault();
            if (!window.signalValidateForm?.(event.currentTarget)) return;
            const input = event.currentTarget.elements.categoryName;
            const name = input.value.trim();
            if (categories.some((category) => category.toLocaleLowerCase('uk') === name.toLocaleLowerCase('uk'))) {
                setCategoryStatus('Така категорія вже існує.', 'error');
                return;
            }
            categories.push(name);
            if (saveAll()) {
                event.currentTarget.reset();
                setCategoryStatus('Категорію додано.', 'success');
            }
        });

        document.querySelector('[data-category-list]')?.addEventListener('click', (event) => {
            const row = event.target.closest('[data-category-index]');
            if (!row) return;
            const index = Number(row.dataset.categoryIndex);
            const current = categories[index];
            if (!current) return;
            if (event.target.closest('[data-save-category]')) {
                const updated = row.querySelector('.category-edit-name').value.trim();
                if (updated.length < 2) {
                    setCategoryStatus('Назва категорії має містити щонайменше 2 символи.', 'error');
                    return;
                }
                if (categories.some((category, i) => i !== index && category.toLocaleLowerCase('uk') === updated.toLocaleLowerCase('uk'))) {
                    setCategoryStatus('Така категорія вже існує.', 'error');
                    return;
                }
                categories[index] = updated;
                products = products.map((product) => product.category === current ? { ...product, category: updated } : product);
                if (saveAll()) setCategoryStatus('Назву категорії оновлено.', 'success');
            }
            if (event.target.closest('[data-delete-category]')) {
                if (products.some((product) => product.category === current)) {
                    setCategoryStatus('Спершу перенеси товари з цієї категорії в іншу.', 'error');
                    return;
                }
                if (categories.length < 2) {
                    setCategoryStatus('Потрібно залишити хоча б одну категорію.', 'error');
                    return;
                }
                categories.splice(index, 1);
                if (saveAll()) setCategoryStatus('Категорію видалено.', 'success');
            }
        });
        const resetForm = () => {
            form?.reset();
            editingId = null;
            const submit = form?.querySelector('[type="submit"]');
            if (submit) submit.textContent = 'Додати позицію';
            if (cancel) cancel.hidden = true;
        };
        cancel?.addEventListener('click', resetForm);

        form?.addEventListener('submit', (event) => {
            event.preventDefault();
            if (!window.signalValidateForm?.(form)) return;
            const data = new FormData(form);
            const imageValue = String(data.get('image') ?? '').trim();
            if (imageValue && !validImageUrl(imageValue)) {
                setStatus('Для фото потрібне посилання з http:// або https://.', 'error');
                return;
            }
            const item = {
                id: editingId || (crypto.randomUUID?.() ?? `item-${Date.now()}`),
                name: String(data.get('name')).trim(),
                category: String(data.get('category')),
                description: String(data.get('description')).trim(),
                price: Number(data.get('price')),
                image: validImageUrl(imageValue) || FALLBACK_IMAGE,
                available: data.get('available') === 'on'
            };
            if (!item.name || !item.description || !categories.includes(item.category) || !Number.isFinite(item.price) || item.price < 0) {
                setStatus('Перевір поля форми та ціну.', 'error');
                return;
            }
            if (products.some((product) => product.id !== editingId && product.name.toLocaleLowerCase('uk') === item.name.toLocaleLowerCase('uk'))) {
                setStatus('Позиція з такою назвою вже є у каталозі.', 'error');
                return;
            }
            if (editingId) products = products.map((product) => product.id === editingId ? item : product);
            else products.unshift(item);
            if (save()) resetForm();
        });

        document.querySelector('[data-admin-list]')?.addEventListener('click', (event) => {
            const editButton = event.target.closest('[data-edit-product]');
            const deleteButton = event.target.closest('[data-delete-product]');
            const availabilityButton = event.target.closest('[data-toggle-available]');
            if (availabilityButton) {
                products = products.map((product) => product.id === availabilityButton.dataset.toggleAvailable
                    ? { ...product, available: !product.available } : product);
                save();
                return;
            }
            if (editButton) {
                const product = products.find((entry) => entry.id === editButton.dataset.editProduct);
                if (!product || !form) return;
                editingId = product.id;
                for (const key of ['name', 'category', 'description', 'price']) form.elements[key].value = product[key];
                form.elements.image.value = product.image === FALLBACK_IMAGE ? '' : product.image;
                form.elements.available.checked = product.available;
                form.querySelector('[type="submit"]').textContent = 'Зберегти зміни';
                if (cancel) cancel.hidden = false;
                form.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }
            if (deleteButton) {
                const product = products.find((entry) => entry.id === deleteButton.dataset.deleteProduct);
                if (!product || !window.confirm(`Видалити позицію «${product.name}» з цього браузера?`)) return;
                products = products.filter((entry) => entry.id !== product.id);
                save();
            }
        });

        window.addEventListener('storage', (event) => {
            if (![STORAGE_KEY, CATEGORY_KEY].includes(event.key) || event.newValue === null) return;
            try {
                if (event.key === CATEGORY_KEY) categories = validateCategories(JSON.parse(event.newValue));
                else products = validateCatalog(JSON.parse(event.newValue));
                render();
                setStatus('Меню оновлено.');
            } catch {
                // Ignore malformed external storage updates.
            }
        });
    }

    start();
})();
