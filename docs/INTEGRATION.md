# عقد التكامل مع التطبيقات الخارجية (مثل Dentalis Art) — الإصدار الثاني

في نموذج **DentalisFolio** الجديد: كل طبيب يملك **مستودع GitHub خاصاً به** (يُنشئه `github-link` تلقائياً عند الربط) يحتوي موقعه الثابت:
التطبيق + `data/site.json` (البروفايل + الحالات + إعداد عدّادات الأحداث) + الصور في `cases/`.
المنصة (Supabase + مستودع `NuclearMindSys/DentalisFolio`) هي «غرفة التحكم» فقط.

```
تطبيق خارجي (Dentalis Art) ──(جلسة الطبيب + invoke publish-case)──▶ Edge Function ──(GitHub API)──▶ مستودع الطبيب
                                                                                       └─▶ GitHub Pages يُحدَّث تلقائياً (~1–2 دقيقة)
```

---

## 1) عقد الروابط (Link Contract)

| الغرض | الرابط |
|---|---|
| موقع الطبيب | `https://<github-login>.github.io/` (إن أُنشئ `<login>.github.io`) أو `https://<github-login>.github.io/DentalisFolio/` |
| باركود حالة (المصدر مُتتبَّع) | `https://<موقع الطبيب>/?src=qr-case-<id>#/c/<id>` |
| باركود الصفحة الرئيسية | `https://<موقع الطبيب>/?src=qr-profile` |
| رابط مشاركة الحالة | `https://<موقع الطبيب>/#/c/<id>` |
| استوديو QR (داخل موقع الطبيب) | `https://<موقع الطبيب>/#/qr-studio?case=<id>&base=<URL-encoded>` — أو `?target=profile` |
| بوابة المنصة | `https://nuclearmindsys.github.io/DentalisFolio/` |

- `id`: `^[a-zA-Z0-9_-]{1,64}$`، مستقر لا يتغيّر بعد طباعة باركود، ومستقل تماماً عن معرّف المريض.
- لا تستخدم `localhost` أو روابط نسبية في باركود الطباعة.
- `?src=` يُقرأ تلقائياً ويسجّل حدث `qr_scan` منسوباً إلى `qr-case-<id>` أو `qr-profile`.
- **إسناد الحجز**: يمكن للطبيب وضع رابط حجز يحمل `?src=dentalisfolio` في حقل `bookingUrl` داخل ملفه الشخصي.

### مواصفات QR للبوسترات (أي مولّد خارجي)
- **ECC Level H**، هامش أبيض ≥ **4 وحدات**، عيون Finder داكنة، أنماط الوظائف (Finder/Timing/Alignment/Format) وحدات صلبة (التقريب لوحدات البيانات فقط).
- عرض الطباعة ≥ **2.5 سم** (المستحسن 3–4 سم)، واختبر المسح بعد التصدير (استوديو DentalisFolio يفحص تلقائياً بـ jsQR).

---

## 2) نشر حالة من تطبيق خارجي: Edge Function `publish-case`

**المتطلبات**: الطبيب مسجّل بجوجل على المنصة (جلسة Supabase Auth)، وربط حسابه على GitHub، ومعه رمز وصول الجلسة `access_token`.

```
POST https://<PROJECT_REF>.supabase.co/functions/v1/publish-case
Headers:
  apikey: <SUPABASE_ANON_KEY>
  Authorization: Bearer <DOCTOR_SUPABASE_ACCESS_TOKEN>
  Content-Type: application/json

Body:
{
  "case": { ...payload per docs/case.schema.json... },
  "images": [ { "slot": "before", "base64": "<JPEG base64>" } ],   // اختياري
  "siteKey": "dr-ahmed"                                            // اختياري (حارس مطابقة)
}
```

- `case.id` و`case.title` مطلوبان. النشر **Upsert**: نفس `id` يحدّث الحالة (بدون تغيير `sort_order`)، وحالة جديدة تُضاف (الحد 200 حالة/موقع).
- `images` (حتى 12): `slot` ∈ `before | after | stage-N` (N = 1..99)؛ JPEG فقط (`base64` بلا بادئة `data:` أو معها) وبحجم مفكوك ≤ ~1.5MB. **اضغط الصورة وأزل EXIF قبل الإرسال.**
- تخزين الصور: `cases/<id>-<slot>.jpg` في مستودع الطبيب. إن لم تحدد `case.beforeImage` / `afterImage` تُملأ تلقائياً بـ `./cases/<id>-before.jpg` و`./cases/<id>-after.jpg`، وصور `stage-N` تُضاف تلقائياً إلى `gallery` بوصف فارغ إن لم تكن مضافة.
- روابط الصور داخل `case` (beforeImage/afterImage/gallery[].image) يجب أن تكون `https://...` أو `./cases/...` — أي `data:image/...` تُحذف.
- لا ترسل أي بيانات تعريفية للمريض داخل `case` (الاسم/الهاتف/`patientId`…) — الحمولة عامة في مستودع الطبيب.

**الاستجابة (200):**

```json
{
  "ok": true,
  "caseId": "case-2026-001",
  "caseUrl": "https://dr-ahmed.github.io/DentalisFolio/?src=qr-case-case-2026-001#/c/case-2026-001",
  "pagesUrl": "https://dr-ahmed.github.io/DentalisFolio/",
  "version": "<commit sha>"
}
```

الأخطاء: `{ "error": "..." }` مع 400/401/403/404/409/413/502. بعد النجاح يظهر التحديث على الموقع خلال ~1–2 دقيقة (إعادة نشر GitHub Actions التلقائية).

**cURL:**

```bash
curl -X POST "https://<PROJECT_REF>.supabase.co/functions/v1/publish-case" \
  -H "apikey: <ANON_KEY>" \
  -H "Authorization: Bearer <DOCTOR_ACCESS_TOKEN>" \
  -H "Content-Type: application/json" \
  -d '{
    "case": {
      "id": "case-2026-001",
      "specialty": "restorative",
      "date": "2026-12",
      "toothRegion": "#11 - #21",
      "title": { "ar": "ترميم تجميلي مباشر", "en": "Direct Esthetic Composite" },
      "subtitle": { "ar": "...", "en": "..." },
      "diagnosis": { "ar": "...", "en": "..." },
      "procedure": { "ar": ["خطوة 1"], "en": ["Step 1"] }
    },
    "images": [ { "slot": "before", "base64": "/9j/4AAQ..." }, { "slot": "after", "base64": "/9j/4AAQ..." } ],
    "siteKey": "dr-ahmed"
  }'
```

**supabase-js (يصلح للويب أو React Native/Expo):**

```js
const { data: { session } } = await supabase.auth.getSession();
const { data, error } = await supabase.functions.invoke('publish-case', {
  body: { case: payload, images, siteKey: 'dr-ahmed' },
  headers: { Authorization: `Bearer ${session.access_token}` },
});
```

> في Flutter/Dart: استخدم REST مباشرة كما في cURL، أو `supabase_flutter` → `Supabase.instance.client.functions.invoke('publish-case', body: {...})`.

**بديل**: الطبيب نفسه يضيف الحالات من لوحة تحكم المنصة (نفس المسار عبر `sync-site`).

---

## 3) الملف الشخصي العام

- يُحرَّر من تبويب «الملف الشخصي» في لوحة المنصة (يُخزَّن في `sites.profile` بصيغة `docs/profile.schema.json`)، ثم يُدفع تلقائياً إلى `data/site.json`.
- للتطبيق الخارجي: اقرأ الملف العام مباشرة من موقع الطبيب (بلا مصادقة):
  `GET https://<pagesUrl>data/site.json` → يحتوي `profile` و`cases` و`events`.
- لا تكتب في `sites.profile` من التطبيق الخارجي — الحقول محمية بصلاحيات الأعمدة (المالك فقط عبر جلسته).

---

## 4) قراءة الإحصائيات من التطبيق الخارجي

موقع الطبيب (إعداد `events` داخل `data/site.json`) يرسل تلقائياً أحداثاً مجهولة الهوية إلى جدول `case_events` في مشروع المنصة:

| الحدث | `channel` | المعنى |
|---|---|---|
| `view` | `null` | فتح صفحة حالة |
| `qr_scan` | `qr-case-<id>` / `qr-profile` | وصول من باركود بوستر (`?src=`) |
| `contact` | `whatsapp` / `call` / `vcard` / `share` / `email` / `map` / `cv` / `booking` / `instagram`… | نقر زر تواصل |

بجلسة الطبيب (نفس `access_token`):

```bash
# صفوف مجمّعة
curl "https://<PROJECT_REF>.supabase.co/rest/v1/case_event_stats?select=case_id,event,channel,total,last_at&site_key=eq.<site_key>&order=total.desc" \
  -H "apikey: <ANON_KEY>" -H "Authorization: Bearer <DOCTOR_ACCESS_TOKEN>"

# صفوف خام (لتحليلات زمنية)
curl "https://<PROJECT_REF>.supabase.co/rest/v1/case_events?select=case_id,event,channel,created_at&site_key=eq.<site_key>&order=created_at.desc&limit=5000" \
  -H "apikey: <ANON_KEY>" -H "Authorization: Bearer <DOCTOR_ACCESS_TOKEN>"
```

- RLS يعيد فقط أحداث مواقع الطبيب نفسه (عبر `sites.owner_id = auth.uid()`).
- لا يمكن لأي زائر قراءة `case_events` أو `case_event_stats`؛ يستطيع الإدراج فقط.

---

## 5) الصلاحيات (RLS)

| الكائن | زائر (anon) | طبيب (authenticated) | Edge Functions (service role) |
|---|---|---|---|
| `sites` | لا شيء | قراءة/إنشاء صفّه؛ تعديل `profile` و`display_name` فقط | كل الأعمدة (github_*/pages_url/status) |
| `github_credentials` | لا شيء | لا شيء (بلا سياسات) | قراءة/كتابة التوكن المشفّر |
| `case_events` | إدراج فقط (بشروط تحقق) | قراءة أحداث مواقعه فقط | قراءة/كتابة |
| `case_event_stats` | لا شيء | قراءة (view بصلاحيات المستدعي) | — |
| `publish-case` / `sync-site` / `github-link` | ممنوع (JWT) | مسموح لجلسة الطبيب | — |

---

## 6) قائمة تحقق قبل الإطلاق

- [ ] `supabase/schema.sql` منفّذ، وGoogle مفعّل في Supabase Auth، والتسجيل بالإيميل مغلق.
- [ ] الدوال الثلاث منشورة وأسرارها مضبوطة (`GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `GITHUB_TOKEN_ENC_KEY`, `PLATFORM_URL`).
- [ ] المنصة منشورة على `NuclearMindSys/DentalisFolio` ومتغيرات البناء مضبوطة، و`template-manifest.json` متاح.
- [ ] تطبيق GitHub OAuth على NuclearMindSys مع callback `.../oauth-github.html`.
- [ ] الطبيب أنشأ موقعه وربط GitHub (`status = live`).
- [ ] الحمولات مطابقة لـ `docs/case.schema.json` و`docs/profile.schema.json` وخالية من بيانات المرضى.
- [ ] الصور JPEG مضغوطة بلا EXIF (استخدم `prepareClinicalImage` أو ما يماثلها في التطبيق الخارجي).
- [ ] باركود البوستر بالعقد `?src=qr-case-<id>#/c/<id>` وبمواصفات ECC H والهامش والمقاس أعلاه.
- [ ] اختبار مسح فعلي للبوستر يفتح الحالة الصحيحة ويُظهر `qr_scan` في `case_event_stats`.
