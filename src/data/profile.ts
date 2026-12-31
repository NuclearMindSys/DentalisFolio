import type { DoctorProfile } from '../types';

/**
 * عدّل بياناتك الحقيقية هنا مرة واحدة، وستتحدث تلقائياً في:
 * الصفحة الرئيسية، بطاقة الاتصال vCard، أزرار التواصل، وإطار الباركود.
 */
export const doctorProfile: DoctorProfile = {
  name: {
    ar: 'د. محمد رمضان',
    en: 'Dr. Mohamed Ramadan',
  },
  shortInitials: 'MR',
  title: {
    ar: 'طبيب أسنان عام | معرض الحالات السريرية',
    en: 'General Dentist | Clinical Cases Portfolio',
  },
  tagline: {
    ar: 'توثيق سريري دقيق • طب الأسنان التجميلي والترميمي • تعليم طبي',
    en: 'Precision Clinical Documentation • Esthetic & Restorative Dentistry',
  },
  bio: {
    ar: 'طبيب أسنان مهتم بطب الأسنان التجميلي والترميمي وعلاج الجذور وتوثيق الحالات السريرية وفق أحدث البروتوكولات العلمية.',
    en: 'Dentist focused on esthetic and restorative dentistry, endodontics, and evidence-based clinical case documentation.',
  },
  phoneDisplay: '+20 100 000 0000',
  phoneRaw: '+201000000000',
  whatsappRaw: '201000000000',
  email: 'dr.mohamed.ramadan@example.com',
  clinicName: {
    ar: 'عيادة د. محمد رمضان لطب الأسنان',
    en: 'Dr. Mohamed Ramadan Dental Clinic',
  },
  clinicAddress: {
    ar: 'أضف عنوان العيادة هنا',
    en: 'Add Clinic Address Here',
  },
  clinicMapQuery: 'Dental Clinic',
  // اختياري: رابط خريطة/اتجاهات مخصص (إن تُرك فارغًا يُبنى رابط Google Maps من clinicMapQuery)
  clinicMapUrl: '',
  // اختياري: صورة شخصية (مثال: ضع الصورة في public/profile.jpg ثم اكتب './profile.jpg')
  photoUrl: '',
  // اختياري: رابط السيرة الذاتية (مثال: ضع الملف في public/cv.pdf ثم اكتب './cv.pdf')
  cvUrl: '',
  // اختياري: رابط حجز المواعيد (مثال: Calendly أو نموذج Google Forms)
  bookingUrl: '',
  // استبدل هذا الرابط برابط GitHub Pages أو نطاقك الخاص عند النشر (يُستخدم في باركود الصفحة الرئيسية وvCard)
  defaultBaseUrl: '',
  socials: [
    {
      id: 'instagram',
      label: { ar: 'إنستغرام', en: 'Instagram' },
      handle: '@dr.mohamed.ramadan',
      href: '#social-instagram',
    },
    {
      id: 'facebook',
      label: { ar: 'فيسبوك', en: 'Facebook' },
      handle: 'Dr. Mohamed Ramadan',
      href: '#social-facebook',
    },
    {
      id: 'linkedin',
      label: { ar: 'لينكدإن', en: 'LinkedIn' },
      handle: 'dr-mohamed-ramadan',
      href: '#social-linkedin',
    },
    {
      id: 'youtube',
      label: { ar: 'يوتيوب', en: 'YouTube' },
      handle: '@DentalisFolioCases',
      href: '#social-youtube',
    },
  ],
};
