# دليل نشر منصة DentalisFolio (مجاني بالكامل)

المكوّنات الثلاثة:

| المكوّن | الوظيفة | المكان |
|---|---|---|
| **مستودع المنصة** `NuclearMindSys/DentalisFolio` | البوابة: الهبوط + دخول Google + التهيئة + لوحة الطبيب + استوديو QR | GitHub Pages |
| **مشروع Supabase واحد (Free)** | التحقق من الهوية + جدول `sites` + عدّادات `case_events` + Edge Functions + توكن GitHub مشفّر | Supabase |
| **مستودع كل طبيب** (يُنشأ تلقائياً في حسابه) | موقعه الثابت: `index.html` + `assets` + `data/site.json` + `cases/*.jpg` + workflow نشر Pages | GitHub Pages الخاص بالطبيب |

> المنصة لا تخزّن حالات الأطباء ولا صورهم؛ كل ذلك يُدفع إلى مستودع الطبيب نفسه.

---

## 1) إعداد Supabase

1. أنشئ مشروعاً مجانياً على supabase.com.
2. من **SQL Editor** نفّذ كل محتوى `supabase/schema.sql` (آمن لإعادة التنفيذ).
3. **Authentication → Providers → Google**: فعّل Google والصق Client ID وClient Secret (من الخطوة 2 أدناه).
4. **Authentication → URL Configuration**:
   - Site URL: `https://nuclearmindsys.github.io/DentalisFolio/`
   - Redirect URLs: أضف نفس الرابط + `http://localhost:5173/` للتطوير المحلي.
5. **Authentication → Sign In / Providers**: أوقف التسجيل بالإيميل/كلمة السر (Google فقط).

## 2) إعداد Google OAuth (تسجيل الدخول)

1. Google Cloud Console → أنشئ مشروعاً (مجاني) → **OAuth consent screen** (External) واملأ اسم التطبيق والبريد.
2. **Credentials → Create Credentials → OAuth client ID → Web application**.
3. Authorized redirect URI:
   `https://<PROJECT_REF>.supabase.co/auth/v1/callback`
   (تجده أيضاً داخل صفحة مزوّد Google في Supabase).
4. انسخ Client ID وClient Secret إلى مزوّد Google في Supabase.

## 3) إعداد تطبيق GitHub OAuth (ربط حساب الطبيب)

على حساب/منظمة **NuclearMindSys**:
1. GitHub → Settings → Developer settings → **OAuth Apps → New OAuth App**.
2. Homepage URL: `https://nuclearmindsys.github.io/DentalisFolio/`
3. **Authorization callback URL**: `https://nuclearmindsys.github.io/DentalisFolio/oauth-github.html`
   (الصفحة الثابتة `public/oauth-github.html` تعيد توجيه `code/state` إلى المنصة بأسماء `gh_code/gh_state` حتى لا تتعارض مع PKCE الخاص بـ Supabase).
4. احتفظ بـ **Client ID** (يُستخدم في متغيرات البناء `VITE_GITHUB_CLIENT_ID`) و**Client Secret** (سرّ للدوال فقط).
5. الصلاحيات المطلوبة وقت الموافقة: `public_repo` (إنشاء/كتابة مستودعات عامة في حساب الطبيب) + `workflow` (لازم لدفع ملف `.github/workflows/deploy.yml` الذي ينشر موقع الطبيب على GitHub Pages تلقائياً).
6. **حسابات تطوير المنصة محظورة من إنشاء موقع طبيب عام**: البريد `mohammad.ah.ra@gmail.com` وحساب GitHub `NuclearMindSys` — عند الدخول بهما تظهر شاشة «هذا حساب تطوير المنصة» ولا يمكن الربط/الإنشاء (الحماية مطبّقة في الواجهة وفي دالة `github-link`). لتغيير ذلك: عدّل `PLATFORM_OWNER_EMAILS` في `src/platform/platformUtils.ts` وأعد نشر المنصة، وعدّل سرّي `PLATFORM_OWNER_LOGINS` / `PLATFORM_OWNER_EMAILS` في الدوال (`supabase secrets set ...`).

> إن أعاد GitHub خطأ 403 عند تفعيل Pages على مستودع الطبيب، غيّر الصلاحية إلى `repo` في `githubAuthorizeUrl` (`src/platform/platformUtils.ts`) وأعد البناء — راجع «استكشاف الأخطاء».

## 4) نشر Edge Functions وأسرارها

يتطلب ذلك [Supabase CLI](https://supabase.com/docs/guides/cli) (مجاني):

```bash
supabase login
supabase link --project-ref <PROJECT_REF>

# الأسرار (مرة واحدة)
supabase secrets set \
  GITHUB_CLIENT_ID=<client id> \
  GITHUB_CLIENT_SECRET=<client secret> \
  GITHUB_TOKEN_ENC_KEY="$(openssl rand -base64 32)" \
  PLATFORM_URL=https://nuclearmindsys.github.io/DentalisFolio

# نشر الدوال الثلاث
supabase functions deploy github-link
supabase functions deploy sync-site
supabase functions deploy publish-case
```

- `SUPABASE_URL` و`SUPABASE_ANON_KEY` و`SUPABASE_SERVICE_ROLE_KEY` متاحة للدوال تلقائياً.
- التحقق من JWT مفعّل افتراضياً في بوابة Supabase، والدوال تعيد التحقق أيضاً عبر `auth.getUser`.
- **`GITHUB_TOKEN_ENC_KEY`**: مفتاح AES-GCM لتشفير توكن GitHub في جدول `github_credentials` (لا تفقده؛ لتغييره يعيد الأطباء الربط).

وظائف الدوال:

| الدالة | الوظيفة |
|---|---|
| `github-link` | تبادل كود GitHub OAuth → توكن؛ اختيار المستودع (`<login>.github.io` إن كان حراً وإلا `DentalisFolio`)؛ إنشاؤه في حساب الطبيب؛ تفعيل Pages؛ دفع قالب الموقع + `data/site.json`؛ حفظ التوكن مشفّراً وتحديث `sites` |
| `sync-site` | `save-profile` (يعيد بناء `data/site.json` من `sites.profile` + الحالات الحالية)، `save-cases` (تحقق ثم حفظ الحالات)، `upload-image` (رفع JPEG إلى `profile.jpg` أو `cases/<id>-<slot>.jpg`) |
| `publish-case` | نقطة تكامل التطبيقات الخارجية (مثل Dentalis Art): نشر/تحديث حالة + صور في مستودع الطبيب بنداء واحد |

**القالب**: الدالة `github-link` تجلب `template-manifest.json` من `PLATFORM_URL` ثم كل الملفات المذكورة فيه (هي مخرجات `npm run build` ما عدا ملفات المنصة و`data/`). لهذا يجب نشر المنصة أولاً (أو رفع نسخة `dist/` جديدة عبر `deploy.yml`) قبل أول ربط لطبيب. السكربت `scripts/gen-template-manifest.mjs` يُنتج المانيفست تلقائياً بعد كل بناء.

## 5) نشر المنصة على GitHub Pages

1. أنشئ مستودعاً عاماً `NuclearMindSys/DentalisFolio` وارفع هذا الكود (فرع `main`).
2. Settings → Pages → Source: **GitHub Actions**.
3. Settings → Secrets and variables → Actions → **Variables** (أو Secrets):
   - `VITE_SUPABASE_URL` = `https://<project>.supabase.co`
   - `VITE_SUPABASE_ANON_KEY` = anon key
   - `VITE_GITHUB_CLIENT_ID` = Client ID الخاص بتطبيق GitHub OAuth
4. كل دفع إلى `main` يشغّل `.github/workflows/deploy.yml` (اختبارات → بناء بالمتغيرات → نشر Pages).
5. أول نشر يُنشئ `template-manifest.json` المتاح لـ `github-link`.

## 6) التشغيل المحلي

```bash
npm install
npm run dev        # مع .env → يفتح بوابة المنصة (لا يوجد data/site.json في المستودع)
npm test           # اختبارات الوحدات + فك ترميز QR + مساعدات Edge Functions
npm run build      # فحص الأنواع + بناء + template-manifest.json
npm run preview
```

- **معاينة موقع طبيب محلياً**: أنشئ `dist/data/site.json` (بروفايل + حالات + `events` اختياري) وشغّل `npm run preview` — سيكتشف التطبيق الملف ويعرض الموقع العام.
- **بوابة المنصة محلياً**: `http://localhost:4173/` مع متغيرات `.env` (تُكتشف المنصة تلقائياً لغياب `data/site.json`).

## 7) كيف تُفعَّل صفحة الطبيب؟

1. الطبيب يسجّل بجوجل على المنصة → يملأ التهيئة (معرّف `site_key` + بياناته) → يُنشأ صف في `sites` (RLS: يرى/يعدّل صفّه فقط).
2. يضغط «ربط GitHub» → OAuth (`public_repo workflow`) → يعود إلى `oauth-github.html` → المنصة تستدعي `github-link`:
   - تنشئ المستودع في **حساب الطبيب** وتفعّل Pages، وتدفع القالب + `data/site.json`.
   - GitHub Actions في مستودع الطبيب تنشر الموقع خلال ~1–2 دقيقة: `https://<login>.github.io/` أو `https://<login>.github.io/DentalisFolio/`.
3. كل حفظ من لوحة التحكم (ملف شخصي/حالات/صور) → `sync-site` تدفع commit إلى مستودع الطبيب → إعادة نشر تلقائية.
4. رابط الحالة: `https://<pages_url>/?src=qr-case-<id>#/c/<id>` — استوديو QR يستخدمه تلقائياً.

## 8) استكشاف الأخطاء

| العَرَض | السبب المحتمل / الحل |
|---|---|
| «Server secrets for GitHub OAuth are missing» | لم تُضبط أسرار الدوال (`supabase secrets set ...`) |
| `Template manifest not reachable (404)` | المنصة لم تُنشر بعد على `PLATFORM_URL` أو `PLATFORM_URL` غير صحيح |
| `Could not enable GitHub Pages (403)` أو رسالة نقص صلاحية `workflow` | تأكد أن `githubAuthorizeUrl` يطلب `public_repo workflow` ثم أعد الربط ووافق على الصلاحيتين |
| «No free repository name» | الطبيب يملك مسبقاً مستودعات `<login>.github.io` و`DentalisFolio` و`DentalisFolio-Site`؛ أعد تسمية أحدها أو احذفه |
| GitHub Pages لا يُحدَّث بعد الحفظ | انتظر 1–2 دقيقة؛ افتح تبويب Actions في مستودع الطبيب للتأكد؛ راجع أن الدالة دفعت commit بنجاح |
| صفحة الطبيب تُظهر «تعذّر تحميل بيانات الموقع» | أول نشر لم يكتمل بعد (أو workflow النشر فشل) — راجع Actions ثم أعد المحاولة |
| «تعذّر تحميل الحالات» في لوحة التحكم | `data/site.json` غير متاح بعد على رابط Pages (نفس السبب أعلاه) |
| Google يعرض «redirect_uri_mismatch» | لم تُضف `https://<project-ref>.supabase.co/auth/v1/callback` في Google Cloud وفي Redirect URLs في Supabase |
| فشل دخول Google برسالة PKCE | تأكد أن Site URL في Supabase هو نفسه رابط المنصة بالضبط |

## 9) حدود الخطة المجانية

- **Supabase Free**: 500MB قاعدة (مستخدمون قليلون جداً هنا)، 50,000 مستخدم شهرياً، 500,000 استدعاء Edge Function/شهر، مشروعان نشطان، توقف بعد 7 أيام خمول (نشاط المنصة اليومي يمنعه).
- **GitHub Pages (مستودع الطبيب)**: 1GB للموقع، ~100GB/شهر حد نطاق مرن، Actions مجانية للمستودعات العامة.
- **صور الطبيب**: مضغوطة (~150–300KB) ومخزّنة في مستودعه — 1GB يكفي آلاف الصور.
- لا حاجة إلى Cloudflare أو أي استضافة مدفوعة.
