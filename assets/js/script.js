/* Interactive features shared by the separate SIGNAL cafe pages. */
(() => {
    const readStorage = (key) => {
        try {
            return window.localStorage.getItem(key);
        } catch {
            return null;
        }
    };

    const writeStorage = (key, value) => {
        try {
            window.localStorage.setItem(key, value);
        } catch {
            // The site remains usable when storage is disabled by the browser.
        }
    };

    const removeStorage = (key) => {
        try {
            window.localStorage.removeItem(key);
        } catch {
            // The site remains usable when storage is disabled by the browser.
        }
    };

    function getFieldError(field) {
        const validity = field.validity;
        if (validity.valid) return '';
        if (validity.customError) return field.validationMessage;
        if (validity.valueMissing) return 'Заповни це поле.';
        if (validity.typeMismatch && field.type === 'email') return 'Вкажи email у форматі name@example.com.';
        if (validity.typeMismatch && field.type === 'url') return 'Вкажи повне посилання, що починається з https://.';
        if (validity.tooShort) return `Введи щонайменше ${field.minLength} символи.`;
        if (validity.tooLong) return `Скороти текст до ${field.maxLength} символів.`;
        if (validity.rangeUnderflow) return `Мінімальне значення — ${field.min}.`;
        if (validity.rangeOverflow) return `Максимальне значення — ${field.max}.`;
        if (validity.stepMismatch || validity.badInput) return 'Введи коректне значення.';
        return 'Перевір значення цього поля.';
    }

    function updateFieldError(field) {
        const error = document.getElementById(field.dataset.errorId || '');
        if (!error) return !field.validity.valid;
        const message = getFieldError(field);
        error.textContent = message;
        error.hidden = !message;
        if (message) field.setAttribute('aria-invalid', 'true');
        else field.removeAttribute('aria-invalid');
        return Boolean(message);
    }

    function validateFormFields(form) {
        const fields = [...form.querySelectorAll('input, select, textarea')].filter((field) => !field.disabled && field.type !== 'hidden');
        const invalid = fields.filter(updateFieldError);
        if (invalid.length) {
            invalid[0].focus();
            return false;
        }
        return true;
    }

    window.signalValidateForm = validateFormFields;

    function initInlineFormFeedback() {
        document.querySelectorAll('form').forEach((form, formIndex) => {
            form.noValidate = true;
            const formKey = form.id || form.dataset.contentForm || form.dataset.validationForm || `form-${formIndex}`;
            form.querySelectorAll('input, select, textarea').forEach((field, fieldIndex) => {
                if (field.type === 'hidden') return;
                const errorId = `${formKey}-${field.name || fieldIndex}-error`;
                let error = document.getElementById(errorId);
                if (!error) {
                    error = document.createElement('small');
                    error.className = 'field-error';
                    error.id = errorId;
                    error.hidden = true;
                    const label = field.closest('label');
                    if (label) label.append(error);
                    else field.insertAdjacentElement('afterend', error);
                }
                field.dataset.errorId = errorId;
                const describedBy = new Set((field.getAttribute('aria-describedby') || '').split(/\s+/).filter(Boolean));
                describedBy.add(errorId);
                field.setAttribute('aria-describedby', [...describedBy].join(' '));
                field.addEventListener('input', () => updateFieldError(field));
                field.addEventListener('blur', () => updateFieldError(field));
            });
        });
    }

    function initTheme() {
        const root = document.documentElement;
        const toggle = document.querySelector('[data-theme-toggle]');
        const storedTheme = readStorage('signal-theme');
        const systemPrefersDark = window.matchMedia?.('(prefers-color-scheme: dark)').matches;

        function applyTheme(theme, save = false) {
            root.dataset.theme = theme;
            if (toggle) {
                toggle.setAttribute('aria-pressed', String(theme === 'dark'));
                toggle.setAttribute('aria-label', theme === 'dark' ? 'Увімкнути світлу тему' : 'Увімкнути темну тему');
                toggle.title = theme === 'dark' ? 'Світла тема' : 'Темна тема';
                const icon = toggle.querySelector('[data-theme-icon]');
                if (icon) icon.textContent = theme === 'dark' ? '☀' : '☾';
            }
            document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#191716' : '#fbf6ef');
            if (save) writeStorage('signal-theme', theme);
        }

        applyTheme(storedTheme || (systemPrefersDark ? 'dark' : 'light'));
        toggle?.addEventListener('click', () => {
            applyTheme(root.dataset.theme === 'dark' ? 'light' : 'dark', true);
        });
    }

    function initAccountMenu() {
        const wrap = document.querySelector('[data-account-wrap]');
        const toggle = document.querySelector('[data-account-toggle]');
        const menu = document.querySelector('[data-account-menu]');
        if (!wrap || !toggle || !menu) return;

        const label = wrap.querySelector('[data-account-label]');
        const avatar = wrap.querySelector('[data-account-avatar]');
        const greeting = menu.querySelector('[data-account-greeting]');
        const signOut = menu.querySelector('[data-account-signout]');

        function updateProfile() {
            let profile;
            try {
                profile = JSON.parse(readStorage('signal-demo-user') || 'null');
            } catch {
                profile = null;
            }
            const name = (profile?.name || readStorage('signal-demo-name') || '').trim();
            const shortName = name ? name.split(/\s+/)[0] : 'Акаунт';
            if (label) label.textContent = shortName;
            if (avatar) avatar.textContent = name ? name.split(/\s+/).slice(0, 2).map(part => part[0]).join('').toLocaleUpperCase('uk') : 'S';
            if (greeting) greeting.textContent = name ? `Привіт, ${shortName}!` : 'Вітаємо у SIGNAL';
            if (signOut) signOut.hidden = !name;
        }

        function closeMenu() {
            menu.hidden = true;
            toggle.setAttribute('aria-expanded', 'false');
        }

        updateProfile();
        toggle.addEventListener('click', () => {
            const opening = menu.hidden;
            menu.hidden = !opening;
            toggle.setAttribute('aria-expanded', String(opening));
        });
        signOut?.addEventListener('click', () => {
            removeStorage('signal-demo-user');
            removeStorage('signal-demo-name');
            updateProfile();
            closeMenu();
        });
        document.addEventListener('click', (event) => {
            if (!wrap.contains(event.target)) closeMenu();
        });
        document.addEventListener('keydown', (event) => {
            if (event.key === 'Escape') closeMenu();
        });
    }

    function initInfoToggle() {
        const toggle = document.querySelector('[data-info-toggle]');
        const info = document.querySelector('[data-info-panel]');
        if (!toggle || !info) return;

        toggle.addEventListener('click', () => {
            const opening = info.hidden;
            info.hidden = !opening;
            toggle.setAttribute('aria-expanded', String(opening));
            toggle.textContent = opening ? 'Згорнути інформацію ↑' : 'Дізнатися більше ↓';
        });
    }

    function initPromoCarousel() {
        const carousel = document.querySelector('[data-promo-carousel]');
        if (!carousel) return;
        let activeIndex = 0;

        function showSlide(index) {
            const slides = [...carousel.querySelectorAll('[data-promo-slide]')];
            const dots = [...carousel.querySelectorAll('[data-promo-dot]')];
            if (!slides.length) return;
            activeIndex = (index + slides.length) % slides.length;
            slides.forEach((slide, i) => {
                slide.hidden = i !== activeIndex;
                slide.setAttribute('aria-hidden', String(i !== activeIndex));
            });
            dots.forEach((dot, i) => {
                dot.setAttribute('aria-pressed', String(i === activeIndex));
                dot.classList.toggle('is-active', i === activeIndex);
            });
        }

        carousel.querySelector('[data-promo-prev]')?.addEventListener('click', () => showSlide(activeIndex - 1));
        carousel.querySelector('[data-promo-next]')?.addEventListener('click', () => showSlide(activeIndex + 1));
        carousel.querySelector('.promo-dots')?.addEventListener('click', (event) => {
            const dot = event.target.closest('[data-promo-index]');
            if (dot) showSlide(Number(dot.dataset.promoIndex));
        });
        document.addEventListener('signal:promos-updated', () => showSlide(0));
        showSlide(activeIndex);
    }

    function initContactForm() {
        const form = document.querySelector('#contactForm');
        const status = document.querySelector('#contactFormStatus');
        if (!form || !status) return;

        form.addEventListener('submit', (event) => {
            event.preventDefault();
            if (!validateFormFields(form)) {
                status.textContent = 'Перевірте ім’я, email і повідомлення.';
                status.className = 'form-status is-error';
                return;
            }
            status.textContent = 'Дякуємо! Форма успішно заповнена.';
            status.className = 'form-status is-success';
            form.reset();
        });
        form.addEventListener('input', () => {
            status.textContent = '';
            status.className = 'form-status';
        });
    }

    function initAccountForm() {
        const form = document.querySelector('#accountForm');
        const status = document.querySelector('#accountFormStatus');
        if (!form || !status) return;

        const password = form.querySelector('[name="password"]');
        const confirmation = form.querySelector('[name="passwordConfirm"]');
        function checkPasswords() {
            if (!confirmation) return;
            confirmation.setCustomValidity(password.value === confirmation.value ? '' : 'Паролі мають збігатися.');
        }

        password?.addEventListener('input', checkPasswords);
        confirmation?.addEventListener('input', checkPasswords);
        form.addEventListener('submit', (event) => {
            event.preventDefault();
            checkPasswords();
            if (!validateFormFields(form)) {
                status.textContent = 'Перевірте правильність заповнення полів.';
                status.className = 'form-status is-error';
                return;
            }

            const name = form.querySelector('[name="fullName"]').value.trim();
            const email = form.querySelector('[name="email"]').value.trim();
            writeStorage('signal-demo-user', JSON.stringify({ name, email }));
            writeStorage('signal-demo-name', name);
            document.querySelectorAll('[data-account-wrap]').forEach((wrap) => {
                const label = wrap.querySelector('[data-account-label]');
                const avatar = wrap.querySelector('[data-account-avatar]');
                const greeting = wrap.querySelector('[data-account-greeting]');
                const signOut = wrap.querySelector('[data-account-signout]');
                const shortName = name.split(/\s+/)[0];
                if (label) label.textContent = shortName;
                if (avatar) avatar.textContent = name.split(/\s+/).slice(0, 2).map(part => part[0]).join('').toLocaleUpperCase('uk');
                if (greeting) greeting.textContent = `Привіт, ${shortName}!`;
                if (signOut) signOut.hidden = false;
            });
            status.textContent = 'Реєстрацію завершено. Вітаємо у SIGNAL!';
            status.className = 'form-status is-success';
            form.reset();
        });
        form.addEventListener('input', () => {
            status.textContent = '';
            status.className = 'form-status';
        });
    }

    initTheme();
    initAccountMenu();
    initInfoToggle();
    initPromoCarousel();
    initContactForm();
    initAccountForm();
    initInlineFormFeedback();
})();
