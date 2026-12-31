# DentalisFolio — منصة المواقع المهنية لأطباء الأسنان (مجانية بالكامل)

منصة متعددة الأطباء: **كل طبيب يسجّل بجوجل → يربط حسابه على GitHub → تتفعّل صفحته المهنية تلقائياً** في مستودعه الخاص
(`https://<username>.github.io/` أو `https://<username>.github.io/DentalisFolio/`) مع لوحة تحكم كاملة، معرض حالات ثنائي اللغة،
باركود مُتحقَّق لكل حالة، وإحصائيات تفاعل — على GitHub Pages + Supabase Free فقط (بدون Cloudflare أو أي استضافة مدفوعة).

## البنية

```
NuclearMindSys/DentalisFolio (GitHub Pages)        ← بوابة المنصة: هبوط + دخول Google + تهيئة + لوحة الطبيب
        │  Supabase Free: Auth(Google) · sites · case_events · Edge Functions
        │  github-link · sync-site · publish-case  (توكن GitHub مشفّر AES-GCM)
        ▼
حساب GitHub الخاص بكل طبيب (OAuth: public_repo)
        └─ مستودع <login>.github.io أو DentalisFolio: التطبيق الثابت + data/site.json + cases/*.jpg + نشر Pages تلقائي
```

- **نفس البناء الثابت يخدم الوضعين**: إن وُجد `data/site.json` → يُعرض الموقع العام للطبيب (ثابت بالكامل، لا يعتمد على Supabase للعرض)؛
  وإلا → تُعرض بوابة المنصة. كود البوابة (`PlatformApp` + supabase-js) **لا يُنسخ إلى مستودعات الأطباء** ولا يُخزَّن في Service Worker الخاص بمواقعهم.
- **صور وحالات الطبيب** تُخزَّن في **مستودعه هو** (ضغط + إزالة EXIF قبل الدفع)، لا في حساب مشترك ولا Base64.
- **إحصائيات** (`view` / `qr_scan` / `contact`) تُرسل من موقع الطبيب إلى `case_events` بمفتاح موقعه، والطبيب وحده يقرأ أحداثه (RLS).

## المزايا

- **لطبيب الأسنان**: موقع شخصي + لوحة تحكم (ملف شخصي غني: صورة، نبذة، تواصل، خريطة، CV، حجز، حسابات تواصل)، إدارة حالات كاملة (قبل/بعد + معرض مراحل + وصف ثنائي اللغة)، استوديو QR بمعيار ECC Level H وفحص مسح تلقائي وقفل روابط localhost، وإحصائيات مشاهدات/مسحات/نقرات.
- **للزوار**: صفحة حالة غنية (سلايدر قبل/بعد، معرض مكبّر، بروتوكول علاجي) + أزرار تواصل/حجز + vCard + QR + دعم عربي/إنجليزي وثيم داكن.
- **للتكامل**: عقد واضح لتطبيقات خارجية (مثل Dentalis Art) عبر `publish-case` + `case_event_stats` + روابط QR موسومة بـ `?src=` — راجع `docs/INTEGRATION.md`.

## التشغيل المحلي

```bash
npm install
npm run dev        # مع .env → بوابة المنصة (لا يوجد data/site.json في المستودع)
npm test           # 88+ اختباراً: QR (فك ترميز فعلي)، المخططات، مساعدات Edge Functions، RLS المنطق
npm run build      # فحص الأنواع + بناء + scripts/gen-template-manifest.mjs (مانيفست القالب)
npm run preview
```

- **معاينة موقع طبيب محلياً**: ضع `dist/data/site.json` (انظر أدناه) ثم `npm run preview`.
- **معاينة بوابة المنصة محلياً**: `.env` بمتغيرات Supabase/GitHub ثم `npm run preview -- --port 4173` وافتح `/` (المنصة تُكتشف تلقائياً لغياب `data/site.json`).

### شكل `data/site.json` (ملف موقع الطبيب)

```json
{
  "schemaVersion": 3,
  "updatedAt": "2026-12-31T00:00:00.000Z",
  "siteKey": "dr-ahmed",
  "profile": { "name": { "ar": "د. أحمد", "en": "Dr. Ahmed" }, "title": { "ar": "…", "en": "…" }, "phoneRaw": "+20…", "whatsappRaw": "20…", "socials": [] },
  "cases": [ { "id": "001", "code": "CASE 001", "title": { "ar": "…", "en": "…" }, "beforeImage": "./cases/001-before.jpg", "gallery": [ { "image": "./cases/001-stage-1.jpg", "caption": { "ar": "…", "en": "…" } } ] } ],
  "events": { "supabaseUrl": "https://<project>.supabase.co", "supabaseAnonKey": "…", "siteKey": "dr-ahmed" }
}
```

يزرع `github-link` هذا الملف تلقائياً عند الربط، و`sync-site` يحدّثه مع كل حفظ. (يُقرأ ويتحقق منه في `src/utils/siteSchema.ts`.)

## النشر

الدليل الكامل خطوة بخطوة في **`docs/DEPLOYMENT.md`**: إعداد Supabase (تنفيذ `supabase/schema.sql`، مزوّد Google)، تطبيق GitHub OAuth على NuclearMindSys (callback `.../oauth-github.html`)، نشر الدوال الثلاث وأسرارها، ثم متغيرات البناء على مستودع `NuclearMindSys/DentalisFolio`.

متغيرات البناء (`.env.example`): `VITE_SUPABASE_URL`، `VITE_SUPABASE_ANON_KEY`، `VITE_GITHUB_CLIENT_ID` (+ متغيرات تحليلات اختيارية).

## بنية المشروع

```
src/
  App.tsx                 تحديد الوضع (موقع طبيب data/site.json  أو  بوابة المنصة)
  site/SiteApp.tsx        الموقع العام الثابت للطبيب (+ QrStudioModal كسول)
  platform/
    PlatformApp.tsx       البوابة: هبوط، دخول Google (Supabase PKCE)، معالجة عودة GitHub، التهيئة
    Onboarding.tsx        إنشاء صف الموقع (site_key + البروفايل)
    Dashboard.tsx         لوحة الطبيب: البداية/ربط GitHub، الإحصائيات، استوديو QR
    ProfilePanel.tsx      تحرير الملف الشخصي (+ رفع الصورة profile.jpg)
    CasesPanel.tsx        إدارة الحالات + صور قبل/بعد + معرض المراحل
    supabaseClient.ts     عميل Supabase للمنصة
    platformUtils.ts      مساعدات نقية (روابط Pages، GitHub OAuth، أخطاء الدوال…)
  components/             CaseSpotlight, BeforeAfterSlider, QrStudioModal, ErrorBoundary
  utils/                  qrSvg, qrScanCheck, caseSchema, siteSchema, profileSchema, events, caseStats, routing, vcard, storage…
public/                   favicon, icons, og-image, site.webmanifest, robots.txt, oauth-github.html
supabase/
  schema.sql              مخطط المنصة: sites, github_credentials, case_events, case_event_stats + RLS
  functions/
    github-link/          ربط GitHub OAuth + إنشاء المستودع + تفعيل Pages + دفع القالب
    sync-site/            save-profile | save-cases | upload-image → commit في مستودع الطبيب
    publish-case/         نقطة نشر التطبيقات الخارجية (حالة + صور في commit واحد)
    _shared/              crypto (AES-GCM)، github (Git Data API)، siteJson (تحقق البناء) — مغطاة باختبارات Vitest
docs/                     DEPLOYMENT.md, INTEGRATION.md, case.schema.json, profile.schema.json
scripts/gen-template-manifest.mjs   يُنتج dist/template-manifest.json بعد البناء (يستهلكه github-link)
```

## الخصوصية

- لا تُخزَّن بيانات المرضى التعريفية في أي مكان عام؛ لا تُنشر إلا حالات مُخفّاة الهوية بموافقة الطبيب.
- الصور تُعاد رسمها على Canvas (ضغط + إزالة EXIF/GPS) قبل رفعها إلى مستودع الطبيب، وروابط `data:` مرفوضة في `site.json`.
- توكن GitHub يُشفَّر AES-GCM ويُحفظ في `github_credentials` الذي لا يقرؤه أي عميل (Edge Functions فقط).
- الصلاحيات: كل طبيب يرى/يعدّل صفّه فقط (`owner_id = auth.uid()`)، ولا يستطيع تعديل حقول GitHub/الحالة، ولا قراءة أحداث غيره.

## حدود مجانية يجب تذكّرها

- **Supabase Free**: 500MB قاعدة (مستخدمة هنا بأقل من 1MB)، 50,000 مستخدم شهرياً، 500k استدعاء دالة/شهر، مشروعان نشطان، توقف بعد 7 أيام خمول (نشاط المنصة اليومي يمنعه).
- **GitHub Pages لكل طبيب**: موقع ≤ 1GB (يكفي آلاف الصور المضغوطة)، ~100GB/شهر حد نطاق مرن، Actions مجانية للمستودعات العامة، والمستودع عام (شرط Pages المجاني).
- **Google/GitHub OAuth**: مجانيان (يتطلبان إعداد تطبيقي OAuth مرة واحدة).
- Google Drive: غير مستخدم (لا يصلح CDN للصور العامة)؛ يبقى خيار أرشيف لاحقاً إن رغبت.
