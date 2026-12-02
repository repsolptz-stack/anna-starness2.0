# Руководство по деплою ANNA STARNESS на Cloudflare Pages

## 📁 Структура проекта после рефакторинга

```
anna-starness2.0/
├── index.html          # Чистая разметка (только HTML)
├── style.css           # Все стили вынесены сюда
├── app.js              # Вся логика вынесена сюда
├── _headers            # Заголовки кэша и безопасности (Cloudflare/Netlify)
├── CNAME               # Кастомный домен: annastarness.com
├── robots.txt
├── sitemap.xml
├── images/             # Оптимизированные изображения (WebP + JPG fallback)
│   ├── hero.webp / hero.jpg
│   ├── forest.webp / forest.jpg
│   ├── water.webp / water.jpg
│   └── couch.webp / couch.jpg
└── audio/              # Аудиофайлы
    ├── track1.mp3
    ├── track2.mp3
    └── track3.mp3
```

---

## 🚀 Деплой на Cloudflare Pages (рекомендуется)

### 1. Подготовка репозитория
```bash
cd anna-starness2.0
git init
git add .
git commit -m "feat: refactor — separate CSS/JS, fix audit issues, add Cloudflare headers"
git branch -M main
git remote add origin https://github.com/ВАШ_ЮЗЕР/anna-starness2.0.git
git push -u origin main
```

### 2. Создание проекта в Cloudflare Pages
1. Зайди в **Cloudflare Dashboard** → **Pages** → **Create a project**
2. **Connect to Git** → выбери свой GitHub-репозиторий
3. Настройки сборки:
   - **Project name**: `anna-starness` (или любое)
   - **Production branch**: `main`
   - **Build command**: *(пусто — это статический сайт)*
   - **Build output directory**: `/` (корень репозитория)
   - **Root directory**: `/` (если репозиторий — только этот проект)
4. Нажми **Save and Deploy**

### 3. Настройка кастомного домена `annastarness.com`
1. В проекте Pages → **Custom domains** → **Set up a custom domain**
2. Введи: `annastarness.com`
3. Cloudflare выдаст DNS-записи (CNAME для `www` и A/AAAA для apex):
   - Тип: `CNAME`, Имя: `www`, Целевое значение: `anna-starness.pages.dev` (или твой проект `.pages.dev`)
   - Тип: `A`, Имя: `@`, IPv4: `192.0.2.1` (заглушка для проксирования через Cloudflare)
   - Тип: `AAAA`, Имя: `@`, IPv6: `100::` (заглушка)
4. Добавь эти записи в **DNS твоего регистратора** (или в Cloudflare DNS, если домен там)
5. Включи **Proxy status** (оранжевое облако) для всех записей
6. Подожди выдачу SSL-сертификата (обычно 1–5 мин)

> Файл `CNAME` в репозитории уже содержит `annastarness.com` — Cloudflare Pages его подхватит автоматически.

### 4. Настройка почты для домена (рекомендую Cloudflare Email Routing)
1. В Cloudflare Dashboard → **Email** → **Email Routing** → **Enable Email Routing**
2. Создай правило:
   - **Custom address**: `hello@annastarness.ru` (или `hello@annastarness.com`)
   - **Action**: **Send to an email address** → твой личный ящик (например, Gmail)
3. В DNS добавь MX-записи, которые подскажет Cloudflare (обычно 2 записи с приоритетами 10 и 20)
4. Добавь SPF/DKIM/DMARC (Cloudflare даст готовые значения):
   - `TXT @ "v=spf1 include:_spf.mx.cloudflare.net ~all"`
   - DKIM — два CNAME-рекорда (Cloudflare выдаст)
   - `TXT _dmarc "v=DMARC1; p=quarantine; rua=mailto:hello@annastarness.ru"`

Теперь письма на `hello@annastarness.ru` будут приходить на твой личный ящик.

---

## 🔧 Альтернатива: Netlify

Если предпочитаешь Netlify — процесс похож:
1. **New site from Git** → выбери репозиторий
2. Build command: *пусто*, Publish directory: `.` (корень)
3. **Domain settings** → **Add custom domain** → `annastarness.com`
4. Netlify выдаст DNS-записи (Netlify Load Balancer IP или CNAME)
5. Файл `_headers` заработает автоматически (Netlify поддерживает тот же синтаксис)
6. Для почты: Netlify не даёт Email Routing — используй **ImprovMX**, **Forward Email** или **Zoho/Google Workspace**

---

## ✅ Чек-лист после деплоя

- [ ] Сайт открывается по `https://annastarness.com`
- [ ] `https://www.annastarness.com` редиректит на apex (или наоборот — настрой в Cloudflare Rules)
- [ ] SSL-сертификат валиден (замочек в браузере)
- [ ] Заголовки безопасности работают (проверь в DevTools → Network → Headers):
  - `X-Content-Type-Options: nosniff`
  - `X-Frame-Options: DENY`
  - `Referrer-Policy: strict-origin-when-cross-origin`
- [ ] Кэш статики: `Cache-Control: public, max-age=31536000, immutable`
- [ ] `index.html` не кэшируется: `Cache-Control: public, max-age=0, must-revalidate`
- [ ] Аудиоплеер работает, кроссфейд 800 мс
- [ ] Генератор сторис создаёт картинку без ошибки "Tainted Canvas"
- [ ] Переключение тем (Эфир/Огонь) сохраняет выбор
- [ ] Форма подписки ведёт на VK
- [ ] Почта `hello@annastarness.ru` доставляется

---

## 📝 Что именно было исправлено в рефакторинге

| Проблема (аудит) | Решение |
|------------------|---------|
| Всё в одном файле | Разделено на `index.html`, `style.css`, `app.js` |
| Дублирующийся `<!-- FOOTER -->` | Убран лишний комментарий |
| Инлайн-стили в `#music` (`margin-bottom`, `margin-top`) | Перенесены в CSS-классы `.eyebrow`, `.section-title` |
| Кроссфейд 2000 мс | Уменьшен до **800 мс** в `toggleTrack()` |
| Нет fallback для `color-mix()` | Добавлены `background-color: rgba(...)` перед `color-mix()` в `.play-btn.is-playing`, `.bandlink-btn`, `.vk-btn`, `.sticky-cta-link` |
| Риск "Tainted Canvas" при CDN | Добавлено `image.crossOrigin = "anonymous"` в генераторе сторис |
| Нет заголовков кэша/безопасности | Создан `_headers` с годовым кэшем для статики, `no-cache` для HTML, security headers |
| Нет CNAME для кастомного домена | Добавлен файл `CNAME` с `annastarness.com` |

---

## 🔄 Обновления в будущем

Просто пушь в `main` — Cloudflare Pages автоматически пересоберёт и задеплоит:
```bash
git add .
git commit -m "feat: новое описание трека"
git push
```

Изменения в `style.css` / `app.js` / `index.html` применятся сразу (HTML не кэшируется, статика — с версионированием через изменение содержимого).