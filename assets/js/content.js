(() => {
    const PROMOTIONS_KEY = 'signal-promotions-v1';
    const NEWS_KEY = 'signal-news-v1';
    const FALLBACK_IMAGE = 'https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?auto=format&fit=crop&w=1200&q=85';
    const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (character) => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[character]);

    async function loadCollection(key, url) {
        const stored = localStorage.getItem(key);
        if (stored !== null) return JSON.parse(stored);
        const response = await fetch(url, { cache: 'no-store' });
        if (!response.ok) throw new Error(`Не вдалося завантажити ${url}.`);
        return response.json();
    }

    function imageUrl(value) {
        try {
            const url = new URL(value || '', window.location.href);
            return ['http:', 'https:'].includes(url.protocol) ? url.href : '';
        } catch {
            return '';
        }
    }

    function contentLink(value, fallback = 'menu.html') {
        const link = String(value || '').trim();
        if (/^(https?:\/\/|\/|[a-z0-9_-]+\.html(?:[?#].*)?$)/i.test(link)) return link;
        return fallback;
    }

    function isCurrent(promotion) {
        if (!promotion.published) return false;
        const today = new Date().toISOString().slice(0, 10);
        return (!promotion.startDate || promotion.startDate <= today)
            && (!promotion.endDate || promotion.endDate >= today);
    }

    const dateLabel = (date, fallback = 'АКЦІЯ SIGNAL') => {
        if (!date) return fallback;
        const parsed = new Date(`${date}T00:00:00`);
        return Number.isNaN(parsed.valueOf()) ? fallback : parsed.toLocaleDateString('uk-UA', { day: 'numeric', month: 'long' });
    };

    async function start() {
        const promoList = document.querySelector('[data-promotion-list]');
        const newsList = document.querySelector('[data-news-list]');
        const carousel = document.querySelector('[data-promo-carousel]');
        const articlePage = document.querySelector('[data-article-page]');
        if (!promoList && !newsList && !carousel && !articlePage) return;

        try {
            const [promotions, news] = await Promise.all([
                loadCollection(PROMOTIONS_KEY, 'data/promotions.json'),
                loadCollection(NEWS_KEY, 'data/news.json')
            ]);
            const currentPromotions = promotions.filter(isCurrent);
            const publishedNews = news.filter((article) => article.published);

            if (promoList) {
                promoList.innerHTML = currentPromotions.length ? currentPromotions.map((promotion) => `
                    <article class="editorial-card">
                        <img src="${escapeHtml(imageUrl(promotion.image) || FALLBACK_IMAGE)}" alt="${escapeHtml(promotion.title)}" loading="lazy">
                        <div class="editorial-copy">
                            <p class="eyebrow">${escapeHtml(dateLabel(promotion.startDate))}</p>
                            <h3>${escapeHtml(promotion.title)}</h3>
                            <p>${escapeHtml(promotion.summary)}</p>
                            <a class="text-link" href="${escapeHtml(contentLink(promotion.link))}">Дізнатися більше →</a>
                        </div>
                    </article>`).join('') : '<p class="catalog-empty">Наразі немає активних пропозицій.</p>';
            }

            if (newsList) {
                newsList.innerHTML = publishedNews.length ? publishedNews.map((article) => `
                    <article class="editorial-card">
                        <img src="${escapeHtml(imageUrl(article.image) || FALLBACK_IMAGE)}" alt="${escapeHtml(article.title)}" loading="lazy">
                        <div class="editorial-copy">
                            <p class="eyebrow">${escapeHtml(dateLabel(article.date, 'НОВИНИ SIGNAL'))}</p>
                            <h3>${escapeHtml(article.title)}</h3>
                            <p>${escapeHtml(article.summary)}</p>
                            <a class="text-link" href="article.html?id=${encodeURIComponent(article.id)}">Читати далі →</a>
                        </div>
                    </article>`).join('') : '<p class="catalog-empty">Нові історії скоро з’являться.</p>';
            }

            if (carousel) {
                const slidesContainer = carousel.querySelector('.promo-slides');
                const dotsContainer = carousel.querySelector('.promo-dots');
                const featured = currentPromotions.slice(0, 3);
                if (slidesContainer) slidesContainer.innerHTML = featured.map((promotion, index) => `
                    <article class="promo-slide" data-promo-slide${index ? ' hidden' : ''}>
                        <img src="${escapeHtml(imageUrl(promotion.image) || FALLBACK_IMAGE)}" alt="${escapeHtml(promotion.title)}">
                        <div class="promo-slide-copy">
                            <p class="eyebrow">${escapeHtml(dateLabel(promotion.startDate))}</p>
                            <h3>${escapeHtml(promotion.title)}</h3>
                            <p>${escapeHtml(promotion.summary)}</p>
                            <a class="button button-dark" href="${escapeHtml(contentLink(promotion.link))}">Дізнатися більше ↗</a>
                        </div>
                    </article>`).join('');
                if (dotsContainer) dotsContainer.innerHTML = featured.map((_, index) => `<button class="promo-dot${index ? '' : ' is-active'}" type="button" data-promo-dot data-promo-index="${index}" aria-label="Банер ${index + 1}" aria-pressed="${index === 0}"></button>`).join('');
                document.dispatchEvent(new CustomEvent('signal:promos-updated'));
            }

            if (articlePage) {
                const id = new URLSearchParams(window.location.search).get('id');
                const article = publishedNews.find((entry) => entry.id === id);
                if (article) {
                    const heading = articlePage.querySelector('.page-hero h1');
                    const lead = articlePage.querySelector('.page-hero .lead');
                    const image = articlePage.querySelector('.page-hero-image img');
                    const story = articlePage.querySelector('.story-copy');
                    if (heading) heading.textContent = article.title;
                    if (lead) lead.textContent = article.summary;
                    if (image) {
                        image.src = imageUrl(article.image) || image.src;
                        image.alt = article.title;
                    }
                    if (story) {
                        const label = story.querySelector('.eyebrow');
                        const title = story.querySelector('h2');
                        const paragraphs = story.querySelectorAll('.body-copy');
                        if (label) label.textContent = `НОВИНИ SIGNAL · ${dateLabel(article.date, '')}`;
                        if (title) title.textContent = article.title;
                        if (paragraphs.length) {
                            const chunks = String(article.content || article.summary).split(/\n\s*\n/).filter(Boolean);
                            paragraphs[0].textContent = chunks[0] || article.summary;
                            if (paragraphs[1]) {
                                if (chunks[1]) paragraphs[1].textContent = chunks.slice(1).join('\n\n');
                                else paragraphs[1].remove();
                            }
                        }
                    }
                    document.title = `${article.title} — SIGNAL cafe`;
                }
            }
        } catch {
            [promoList, newsList].filter(Boolean).forEach((container) => {
                container.innerHTML = '<p class="catalog-empty">Не вдалося завантажити матеріали. Відкрий сайт через Live Server.</p>';
            });
        }
    }

    start();
})();
