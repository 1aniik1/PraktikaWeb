(() => {
    const KEYS = {
        products: 'signal-menu-catalog-v1',
        categories: 'signal-menu-categories-v1',
        promotions: 'signal-promotions-v1',
        news: 'signal-news-v1'
    };
    const SEEDS = {
        products: 'data/menu.json',
        categories: 'data/categories.json',
        promotions: 'data/promotions.json',
        news: 'data/news.json'
    };
    const FALLBACK_IMAGE = 'https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?auto=format&fit=crop&w=900&q=85';
    const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (character) => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[character]);

    const readSeed = async (path) => {
        const response = await fetch(path, { cache: 'no-store' });
        if (!response.ok) throw new Error(`Не вдалося відкрити ${path}.`);
        return response.json();
    };

    const isImageUrl = (value) => {
        if (!value) return true;
        try { return ['http:', 'https:'].includes(new URL(value).protocol); }
        catch { return false; }
    };

    const isSafeLink = (value) => !value || /^(https?:\/\/|\/|[a-z0-9_-]+\.html(?:[?#].*)?$)/i.test(value);

    function validateItems(items, type) {
        if (!Array.isArray(items)) throw new Error('Очікувався список матеріалів.');
        const normalized = items.map((item, index) => {
            const title = String(item?.title ?? '').trim();
            const summary = String(item?.summary ?? '').trim();
            if (title.length < 2 || !summary) throw new Error(`Заповни заголовок і опис у записі №${index + 1}.`);
            if (!isImageUrl(String(item.image ?? ''))) throw new Error(`Перевір посилання на фото у записі №${index + 1}.`);
            if (type === 'promotions' && !isSafeLink(String(item.link ?? ''))) throw new Error(`Перевір посилання акції №${index + 1}.`);
            if (type === 'news' && !String(item.content ?? '').trim()) throw new Error(`Додай текст новини №${index + 1}.`);
            return {
                ...item,
                id: String(item.id || `${type}-${Date.now()}-${index}`),
                title,
                summary,
                image: String(item.image ?? '').trim(),
                published: item.published === true
            };
        });
        const titles = normalized.map((item) => item.title.toLocaleLowerCase('uk'));
        if (new Set(titles).size !== titles.length) throw new Error('Знайдено матеріали з однаковими заголовками.');
        return normalized;
    }

    async function loadData(name) {
        const stored = localStorage.getItem(KEYS[name]);
        const value = stored === null ? await readSeed(SEEDS[name]) : JSON.parse(stored);
        if (name === 'categories') {
            if (!Array.isArray(value) || !value.length || value.some((category) => typeof category !== 'string' || !category.trim())) {
                throw new Error('Перевір список категорій.');
            }
            return value.map((category) => category.trim());
        }
        if (name === 'promotions' || name === 'news') return validateItems(value, name);
        return value;
    }

    async function start() {
        if (!document.querySelector('[data-admin-catalog]')) return;
        const status = document.querySelector('[data-catalog-status]');
        const data = {};
        const editing = { promotions: null, news: null };
        const setStatus = (message, error = false) => {
            if (!status) return;
            status.textContent = message;
            status.className = `catalog-status${error ? ' is-error' : ' is-success'}`;
        };

        const writeAll = () => {
            for (const [name, value] of Object.entries(data)) localStorage.setItem(KEYS[name], JSON.stringify(value));
        };

        const renderList = (type) => {
            const container = document.querySelector(`[data-content-list="${type}"]`);
            if (!container) return;
            container.innerHTML = data[type].length ? data[type].map((item) => `
                <article class="admin-content-row">
                    ${item.image && isImageUrl(item.image) ? `<img src="${escapeHtml(item.image)}" alt="" loading="lazy">` : ''}
                    <div class="admin-content-copy"><span class="availability ${item.published ? 'is-available' : 'is-unavailable'}">${item.published ? 'Опубліковано' : 'Чернетка'}</span><h3>${escapeHtml(item.title)}</h3><p>${escapeHtml(item.summary)}</p></div>
                    <div class="admin-actions"><button class="button button-outline" type="button" data-edit-content="${escapeHtml(item.id)}" data-type="${type}">Редагувати</button><button class="button button-outline" type="button" data-publish-content="${escapeHtml(item.id)}" data-type="${type}">${item.published ? 'Зняти з публікації' : 'Опублікувати'}</button><button class="button button-outline" type="button" data-delete-content="${escapeHtml(item.id)}" data-type="${type}">Видалити</button></div>
                </article>`).join('') : '<p class="catalog-empty">Матеріалів поки немає.</p>';
        };

        try {
            for (const name of Object.keys(KEYS)) data[name] = await loadData(name);
            writeAll();
        } catch (error) {
            setStatus(`${error.message} Запусти сайт через Live Server.`, true);
            document.querySelector('[data-admin-tools]')?.setAttribute('hidden', '');
            return;
        }
        renderList('promotions');
        renderList('news');

        for (const type of ['promotions', 'news']) {
            const form = document.querySelector(`[data-content-form="${type}"]`);
            const cancel = document.querySelector(`[data-content-cancel="${type}"]`);
            const formTitle = document.querySelector(`[data-content-form-title="${type}"]`);
            const resetForm = () => {
                form.reset();
                editing[type] = null;
                form.querySelector('[type="submit"]').textContent = type === 'promotions' ? 'Додати акцію' : 'Додати новину';
                formTitle.textContent = type === 'promotions' ? 'Додати акцію' : 'Додати новину';
                cancel.hidden = true;
            };
            cancel.addEventListener('click', resetForm);
            form.addEventListener('submit', (event) => {
                event.preventDefault();
                if (!window.signalValidateForm?.(form)) return;
                const values = Object.fromEntries(new FormData(form).entries());
                const title = String(values.title ?? '').trim();
                if (data[type].some((item) => item.id !== editing[type] && item.title.toLocaleLowerCase('uk') === title.toLocaleLowerCase('uk'))) {
                    setStatus('Матеріал із таким заголовком уже існує.', true);
                    return;
                }
                const image = String(values.image ?? '').trim();
                const link = String(values.link ?? '').trim();
                if (!isImageUrl(image) || (type === 'promotions' && !isSafeLink(link))) {
                    setStatus('Перевір посилання на фото або кнопку.', true);
                    return;
                }
                const item = {
                    id: editing[type] || (window.crypto?.randomUUID?.() ?? `${type}-${Date.now()}`),
                    title,
                    summary: String(values.summary ?? '').trim(),
                    image,
                    published: values.published === 'on'
                };
                if (type === 'promotions') Object.assign(item, { link: link || 'menu.html', startDate: values.startDate || '', endDate: values.endDate || '' });
                else Object.assign(item, { content: String(values.content ?? '').trim(), date: values.date || '' });
                if (type === 'promotions' && item.startDate && item.endDate && item.startDate > item.endDate) {
                    setStatus('Дата завершення має бути пізніше за дату початку.', true);
                    return;
                }
                data[type] = editing[type] ? data[type].map((entry) => entry.id === editing[type] ? item : entry) : [item, ...data[type]];
                try {
                    localStorage.setItem(KEYS[type], JSON.stringify(data[type]));
                    renderList(type);
                    resetForm();
                    setStatus(type === 'promotions' ? 'Акцію збережено.' : 'Новину збережено.');
                } catch {
                    setStatus('Не вдалося зберегти матеріал.', true);
                }
            });
        }

        document.querySelector('[data-admin-catalog]')?.addEventListener('click', (event) => {
            const type = event.target.dataset.type;
            if (!['promotions', 'news'].includes(type)) return;
            const id = event.target.dataset.editContent || event.target.dataset.publishContent || event.target.dataset.deleteContent;
            if (!id) return;
            const item = data[type].find((entry) => entry.id === id);
            if (!item) return;
            if (event.target.matches('[data-edit-content]')) {
                const form = document.querySelector(`[data-content-form="${type}"]`);
                editing[type] = id;
                for (const field of form.elements) if (field.name && field.name in item) field.type === 'checkbox' ? field.checked = item[field.name] : field.value = item[field.name];
                document.querySelector(`[data-content-form-title="${type}"]`).textContent = 'Редагувати матеріал';
                form.querySelector('[type="submit"]').textContent = 'Зберегти зміни';
                document.querySelector(`[data-content-cancel="${type}"]`).hidden = false;
                form.scrollIntoView({ behavior: 'smooth', block: 'center' });
            } else if (event.target.matches('[data-publish-content]')) {
                item.published = !item.published;
                localStorage.setItem(KEYS[type], JSON.stringify(data[type]));
                renderList(type);
                setStatus(item.published ? 'Матеріал опубліковано.' : 'Матеріал знято з публікації.');
            } else if (event.target.matches('[data-delete-content]') && window.confirm(`Видалити «${item.title}»?`)) {
                data[type] = data[type].filter((entry) => entry.id !== id);
                localStorage.setItem(KEYS[type], JSON.stringify(data[type]));
                renderList(type);
                setStatus('Матеріал видалено.');
            }
        });

        document.querySelector('[data-export-catalog]')?.addEventListener('click', () => {
            try {
                for (const name of Object.keys(KEYS)) {
                    const saved = localStorage.getItem(KEYS[name]);
                    if (saved !== null) data[name] = name === 'promotions' || name === 'news' ? validateItems(JSON.parse(saved), name) : JSON.parse(saved);
                }
                const bundle = { version: 1, ...data };
                const blob = new Blob([`${JSON.stringify(bundle, null, 2)}\n`], { type: 'application/json' });
                const url = URL.createObjectURL(blob);
                const link = document.createElement('a');
                link.href = url;
                link.download = 'signal-site-data.json';
                link.click();
                window.setTimeout(() => URL.revokeObjectURL(url), 1000);
                setStatus('Дані сайту експортовано у JSON.');
            } catch {
                setStatus('Не вдалося підготувати файл експорту.', true);
            }
        });

        document.querySelector('[data-import-catalog]')?.addEventListener('change', async (event) => {
            const file = event.currentTarget.files?.[0];
            if (!file) return;
            try {
                const imported = JSON.parse(await file.text());
                if (Array.isArray(imported)) {
                    data.products = imported;
                } else {
                    for (const name of Object.keys(KEYS)) if (imported[name] !== undefined) data[name] = imported[name];
                }
                if (!Array.isArray(data.categories) || !data.categories.length) throw new Error('Перевір список категорій.');
                data.categories = data.categories.map((name) => String(name).trim());
                if (data.categories.some((name) => !name) || new Set(data.categories.map((name) => name.toLocaleLowerCase('uk'))).size !== data.categories.length) {
                    throw new Error('Назви категорій мають бути заповнені й унікальні.');
                }
                data.promotions = validateItems(data.promotions, 'promotions');
                data.news = validateItems(data.news, 'news');
                if (!Array.isArray(data.products) || !data.products.every((item) => item.name && Number.isFinite(Number(item.price)) && Number(item.price) >= 0)) {
                    throw new Error('Перевір список позицій меню.');
                }
                data.products = data.products.map((item) => ({
                    ...item,
                    id: String(item.id || `product-${Date.now()}`),
                    name: String(item.name).trim(),
                    category: data.categories.includes(item.category) ? item.category : data.categories[0],
                    description: String(item.description ?? '').trim(),
                    price: Number(item.price),
                    image: String(item.image ?? ''),
                    available: item.available !== false
                }));
                if (new Set(data.products.map((item) => item.name.toLocaleLowerCase('uk'))).size !== data.products.length) {
                    throw new Error('У меню не може бути позицій з однаковою назвою.');
                }
                writeAll();
                setStatus('Дані сайту імпортовано. Оновлюю каталог…');
                window.location.reload();
            } catch (error) {
                setStatus(`Не вдалося імпортувати: ${error.message}`, true);
            } finally {
                event.currentTarget.value = '';
            }
        });

        document.querySelector('[data-reset-catalog]')?.addEventListener('click', async () => {
            if (!window.confirm('Відновити початкові дані меню, категорій, акцій і новин?')) return;
            try {
                for (const name of Object.keys(KEYS)) data[name] = await readSeed(SEEDS[name]);
                data.promotions = validateItems(data.promotions, 'promotions');
                data.news = validateItems(data.news, 'news');
                writeAll();
                window.location.reload();
            } catch (error) {
                setStatus(error.message, true);
            }
        });
    }

    start();
})();
