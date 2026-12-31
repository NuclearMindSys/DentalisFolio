export type Lang = 'ar' | 'en';

export interface LocalizedText {
  ar: string;
  en: string;
}

export type DentalSpecialty =
  | 'restorative'
  | 'endodontics'
  | 'implantology'
  | 'oral_surgery'
  | 'prosthodontics';

export interface SocialLink {
  id: 'instagram' | 'facebook' | 'linkedin' | 'youtube' | 'tiktok';
  label: LocalizedText;
  handle: string;
  href: string;
}

export interface DoctorProfile {
  name: LocalizedText;
  shortInitials: string;
  title: LocalizedText;
  tagline: LocalizedText;
  bio: LocalizedText;
  phoneDisplay: string;
  phoneRaw: string;
  whatsappRaw: string;
  email: string;
  clinicName: LocalizedText;
  clinicAddress: LocalizedText;
  /** Used to build the Google Maps link when clinicMapUrl is not set. */
  clinicMapQuery: string;
  /** Optional explicit Google Maps / directions URL (overrides clinicMapQuery). */
  clinicMapUrl?: string;
  /** Optional profile photo URL (e.g. "./profile.jpg" inside public/). Falls back to initials. */
  photoUrl?: string;
  /** Optional CV / resume link (PDF in public/ or external URL). */
  cvUrl?: string;
  /** Optional appointment booking link. */
  bookingUrl?: string;
  /** Public site base URL used in QR codes and vCard (set before printing posters). */
  defaultBaseUrl: string;
  socials: SocialLink[];
}

/** Extra treatment-stage photo shown in the case gallery (e.g. "./cases/001-stage-1.jpg" or a Storage URL). */
export interface CaseGalleryImage {
  image: string;
  caption: LocalizedText;
}

export interface ClinicalCase {
  id: string;
  code: string;
  specialty: DentalSpecialty;
  date: string;
  toothRegion: string;
  visits: LocalizedText;
  title: LocalizedText;
  subtitle: LocalizedText;
  chiefComplaint: LocalizedText;
  examination: LocalizedText;
  diagnosis: LocalizedText;
  treatmentPlan: LocalizedText;
  procedure: {
    ar: string[];
    en: string[];
  };
  outcome: LocalizedText;
  /** Optional real image URLs (relative to /public/cases/...); falls back to clinical vector schematics when empty */
  beforeImage?: string;
  afterImage?: string;
  /** Optional multi-step treatment stages gallery (images + bilingual captions). */
  gallery?: CaseGalleryImage[];
  schematicType: 'anterior_composite' | 'endo_retreatment' | 'immediate_implant';
}
