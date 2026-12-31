import type { ClinicalCase, DentalSpecialty, LocalizedText } from '../types';

export const specialtyLabels: Record<DentalSpecialty, LocalizedText> = {
  restorative: { ar: 'الترميمي والتجميلي', en: 'Restorative' },
  endodontics: { ar: 'علاج الجذور', en: 'Endodontics' },
  implantology: { ar: 'زراعة الأسنان', en: 'Implantology' },
  oral_surgery: { ar: 'جراحة الفم', en: 'Oral Surgery' },
  prosthodontics: { ar: 'التعويضات السنية', en: 'Prosthodontics' },
};

export const sampleCases: ClinicalCase[] = [
  {
    id: '001',
    code: 'CASE 001',
    specialty: 'restorative',
    date: '2026-12',
    toothRegion: '#11 – #21',
    visits: { ar: 'جلسة واحدة (90 دقيقة)', en: 'Single Visit (90 min)' },
    title: {
      ar: 'ترميم تجميلي مباشر وإغلاق فراغ مركزي (Class IV & Diastema)',
      en: 'Direct Esthetic Composite Stratification & Midline Diastema Closure',
    },
    subtitle: {
      ar: 'استعادة الحافة القاطعة والتماثل التشريحي باستخدام الكومبوزيت النانوي متعدد الطبقات',
      en: 'Anatomical incisal restoration using multilayered nanohybrid composite',
    },
    chiefComplaint: {
      ar: 'انكسار في الحافة القاطعة للثنية العلوية اليمنى مع وجود فراغ وسطي يؤثر على تناسق الابتسامة.',
      en: 'Fractured incisal edge on the upper right central incisor with a midline diastema affecting smile harmony.',
    },
    examination: {
      ar: 'اختبار حيوية اللب إيجابي وطبيعي، عدم وجود ألم عند القرع، اللثة سليمة، والنسج الداعمة مستقرة.',
      en: 'Normal positive pulp vitality response, no percussion tenderness, healthy gingival margin, and stable periodontal support.',
    },
    diagnosis: {
      ar: 'كسر غير مختلط في الميناء والعاج (Class IV) على السن #11 مع فراغ مركزي بعرض 1.6 ملم.',
      en: 'Uncomplicated crown fracture (Class IV) on #11 with a 1.6 mm midline diastema.',
    },
    treatmentPlan: {
      ar: 'ترميم محافظ مباشر بالكومبوزيت النانوي باستخدام دليل سيليكوني حنكي (Palatal Index) وتقنية الطبقات الطبيعية دون تحضير جائر.',
      en: 'Conservative direct nanohybrid composite stratification using a silicone palatal index and anatomical layering with minimal preparation.',
    },
    procedure: {
      ar: [
        'عزل كامل بالحاجز المطاطي (Rubber Dam) وتحديد درجات اللون قبل جفاف السن.',
        'عمل شطف تجميلي غير منتظم (Starburst Bevel) على الميناء لدمج بصري سلس.',
        'التخريش الانتقائي للميناء وتطبيق النظام اللاصق الجيل الثامن.',
        'بناء الجدار الحنكي، ثم طبقة العاج (Dentin Shade) مع تشكيل الماميلونز، وأخيراً طبقة الميناء الشفافة.',
        'التشطيب الدقيق وإبراز القوام السطحي (Perikymata) والتلميع متعدد المراحل.',
      ],
      en: [
        'Full rubber dam isolation and shade mapping prior to tooth dehydration.',
        'Minimal starburst enamel bevel to ensure an invisible optical transition.',
        'Selective enamel etching followed by universal adhesive application.',
        'Palatal enamel shell via silicone index, opaque dentin mamelon layering, and final translucent enamel layer.',
        'Primary/secondary anatomy contouring, surface texturing, and multi-step high-gloss polishing.',
      ],
    },
    outcome: {
      ar: 'اندماج لوني وتشريحي طبيعي بالكامل مع استعادة الإرشاد الأمامي ورضا تام من المريض في نفس الجلسة.',
      en: 'Seamless optical integration, balanced anterior guidance, and complete esthetic harmony achieved in a single conservative visit.',
    },
    schematicType: 'anterior_composite',
  },
  {
    id: '002',
    code: 'CASE 002',
    specialty: 'endodontics',
    date: '2026-11',
    toothRegion: '#46',
    visits: { ar: 'جلستان سريريتان', en: 'Two Clinical Visits' },
    title: {
      ar: 'إعادة علاج جذور رحى سفلية أولى مع آفة ذروية مزمنة',
      en: 'Nonsurgical Endodontic Retreatment of Mandibular First Molar (#46)',
    },
    subtitle: {
      ar: 'إزالة الحشوة القديمة، كشف القناة الإنسية الوسطى، وتطهير ثلاثي الأبعاد',
      en: 'Gutta-percha retrieval, negotiated middle mesial anatomy, and 3D obturation',
    },
    chiefComplaint: {
      ar: 'ألم متقطع عند المضغ مع حساسية للقرع على الرحى السفلية اليمنى الأولى المعالجة سابقاً قبل 4 سنوات.',
      en: 'Intermittent biting discomfort and tenderness to percussion on a previously treated lower right first molar.',
    },
    examination: {
      ar: 'تاج مؤقت بحواف متسربة، ألم واضح عند القرع العمودي، والتصوير الشعاعي يظهر حشوة جذور ناقصة مع شفافية ذروية واضحة حول الجذر الإنسي.',
      en: 'Defective coronal seal, positive vertical percussion, and periapical radiograph showing underfilled canals with a mesial periapical radiolucency.',
    },
    diagnosis: {
      ar: 'سن معالج لبياً سابقاً مع التهاب نسج حول ذروية عرضي (Symptomatic Apical Periodontitis).',
      en: 'Previously treated tooth with symptomatic apical periodontitis.',
    },
    treatmentPlan: {
      ar: 'إعادة علاج جذور غير جراحي مع تنشيط الإرواء بالموجات فوق الصوتية، ثم ترميم تاجي محكم يمنع التسرب البكتيري.',
      en: 'Nonsurgical endodontic retreatment with passive ultrasonic irrigation, followed by definitive coronal build-up and full-coverage restoration.',
    },
    procedure: {
      ar: [
        'عزل كامل بالحاجز المطاطي وإزالة الحشوة التاجية المتسربة والتسوس الثانوي.',
        'إزالة مادة الكوتابيركا القديمة بملفات إعادة المعالجة الدوارة وتحديد الطول العامل إلكترونياً.',
        'تشكيل القنوات الجذرية بشكل محافظ مع تفعيل محلول هيبوكلوريت الصوديوم الدافئ وEDTA.',
        'وضع ضماد هيدروكسيد الكالسيوم بين الجلستين ثم الحشو ثلاثي الأبعاد بتقنية التكثيف الحراري.',
        'إغلاق تاجي فوري بالراتنج المركب المقوّى بالألياف لتحضير التاج النهائي.',
      ],
      en: [
        'Rubber dam isolation, defective restoration removal, and caries excavation.',
        'Rotary retreatment gutta-percha removal and electronic apex locator working length verification.',
        'Conservative rotary shaping paired with warmed NaOCl and EDTA ultrasonic activation.',
        'Inter-appointment calcium hydroxide dressing followed by warm vertical compaction obturation.',
        'Immediate fiber-reinforced composite core build-up to establish a coronal seal.',
      ],
    },
    outcome: {
      ar: 'زوال الأعراض السريرية تماماً خلال أسبوع، وشفاء شعاعي واضح للآفة الذروية في المتابعة الدورية.',
      en: 'Complete resolution of clinical symptoms within one week and progressive periapical bone healing on follow-up.',
    },
    schematicType: 'endo_retreatment',
  },
  {
    id: '003',
    code: 'CASE 003',
    specialty: 'implantology',
    date: '2026-10',
    toothRegion: '#14',
    visits: { ar: 'زراعة فورية + تعويض نهائي', en: 'Immediate Placement + Final Crown' },
    title: {
      ar: 'قلع لا رضّي وزراعة فورية للضاحك العلوي الأول',
      en: 'Atraumatic Extraction & Immediate Implant Placement (#14)',
    },
    subtitle: {
      ar: 'الحفاظ على الصفيحة العظمية الدهليزية وتشكيل البروفايل اللثوي',
      en: 'Buccal plate preservation, jumping-gap grafting, and emergence profile sculpting',
    },
    chiefComplaint: {
      ar: 'كسر عمودي غير قابل للترميم في جذر الضاحك العلوي الأول الأيمن مع رغبة المريض بتعويض ثابت وسريع.',
      en: 'Non-restorable vertical root fracture on the upper right first premolar with a request for a fixed replacement.',
    },
    examination: {
      ar: 'فحص CBCT أظهر صفيحة عظمية دهليزية سليمة بسمك 1.5 ملم ومسافة كافية ذروياً عن الجيب الفكي لتأمين ثبات أولي ممتاز.',
      en: 'CBCT confirmed an intact 1.5 mm buccal cortical plate and adequate apical bone below the sinus floor for primary stability.',
    },
    diagnosis: {
      ar: 'كسر جذري عمودي غير قابل للترميم على السن #14 ضمن سنخ عظمي سليم.',
      en: 'Non-restorable vertical root fracture of #14 within an intact alveolar socket.',
    },
    treatmentPlan: {
      ar: 'قلع لا رضّي باستخدام البيريوتوم، غرس زرعة فورية بوضع ثلاثي أبعاد مثالي، ملء الفراغ العظمي بطعم عظمي، ووضع مشكّل لثة مخصص.',
      en: 'Atraumatic periotome extraction, immediate 3D-guided implant placement, xenograft gap filling, and customized healing abutment.',
    },
    procedure: {
      ar: [
        'قلع لا رضّي دقيق دون رفع شريحة جراحية للحفاظ على التروية الدموية للعظم الدهليزي.',
        'تنظيف السنخ الجراحي والتحقق من سلامة الجدران العظمية الأربعة.',
        'تحضير السرير العظمي حنكياً وغرس الزرعة بعزم ثبات أولي 40 Ncm.',
        'ملء الفجوة الدهليزية بطعم عظمي حيوي وتثبيت مشكّل لثة مخصص لإغلاق النسج الرخوة.',
        'تركيب التاج النهائي الزيركوني المثبت بالبرغي بعد اكتمال الاندماج العظمي.',
      ],
      en: [
        'Flapless atraumatic extraction using micro-periotomes to preserve buccal vascularity.',
        'Thorough socket debridement and verification of intact four-wall socket integrity.',
        'Palatal osteotomy preparation and immediate implant insertion achieving 40 Ncm primary stability.',
        'Xenograft packing of the buccal jumping gap with a customized emergence healing abutment.',
        'Screw-retained monolithic zirconia crown delivery following osseointegration.',
      ],
    },
    outcome: {
      ar: 'حفاظ ممتاز على حجم اللثة والحليمات السنية مع نتيجة وظيفية وتجميلية طبيعية جداً.',
      en: 'Preserved gingival architecture and interdental papillae with natural esthetic and functional integration.',
    },
    schematicType: 'immediate_implant',
  },
];
