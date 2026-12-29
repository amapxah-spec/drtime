import { useEffect, useMemo, useRef, useState } from 'react';
import AdminPortal from './AdminPortal';
import type { CSSProperties, ReactNode } from 'react';
import {
  ArrowLeft, ArrowRight, CalendarDays, CalendarSearch, Check, CheckCircle2, Clock3, HeartPulse, MapPin, Menu, Search, ShieldCheck, Sparkles,
  X, Phone, UserRound, Building2, BadgeCheck, LoaderCircle, Facebook, Handshake, Mail, Ban, RefreshCw, ListFilter, Sun, Moon,
  Activity, Baby, Bell, Microscope, ScanLine, Smile, Stethoscope, House, CalendarCheck,
} from 'lucide-react';
import { createBookingQrMatrix } from './qr';

// Reuse recently loaded availability while users move between dates or reopen booking.
const SLOT_CACHE = new Map<string, { slots: string[]; savedAt: number }>();
const SLOT_CACHE_TTL = 45_000;
const MONTH_SLOT_CACHE = new Map<string, { slotsByDate: Record<string, string[]>; savedAt: number }>();

type Doctor = {
  id: string; surname: string; given_name: string; specialty: string; title: string;
  experience_years: number; bio: string; photo_url?: string | null;
};
type Service = {
  id: string; doctor_id?: string | null; booking_resource_id?: string | null; name: string; description: string;
  duration_minutes: number; price_mnt: number;
};
type Clinic = {
  id: string; slug: string; name: string; category: string; short_description: string;
  doctor_search_text?: string; service_search_text?: string;
  description?: string; address: string; phone: string; logo_url?: string | null;
  cover_url?: string | null; theme_primary: string; google_maps_url?: string | null; facebook_url?: string | null; clinic_notice?: string; doctor_count?: number; service_count?: number;
  doctors?: Doctor[]; services?: Service[];
};
type BookingStep = 'details' | 'otp' | 'success';

type PublicTypographyKey = 'base' | 'brand' | 'nav' | 'heroTitle' | 'heroText' | 'sectionTitle' | 'sectionText' | 'cardTitle' | 'cardText' | 'control' | 'modal' | 'footer';
type PublicTypographyItem = { fontFamily: string; desktopSize: number; mobileSize: number; fontWeight: number };
type PublicTypography = Record<PublicTypographyKey, PublicTypographyItem>;
type ThemeTokens = {
  primary: string; secondary: string; accent: string; background: string; surface: string; surface_alt: string;
  text: string; muted: string; border: string; hero_start: string; hero_end: string; header: string; footer: string;
  success: string; warning: string; danger: string; info: string;
};
const defaultThemeTokens = (): ThemeTokens => ({
  primary: '#0f766e', secondary: '#e7f7f3', accent: '#2563eb', background: '#f8fafc', surface: '#ffffff',
  surface_alt: '#f1f5f9', text: '#0f172a', muted: '#64748b', border: '#e2e8f0', hero_start: '#0b3d44',
  hero_end: '#0f766e', header: '#ffffff', footer: '#102a32',
  success: '#059669', warning: '#d97706', danger: '#dc2626', info: '#2563eb',
});
const mergeThemeTokens = (value: unknown): ThemeTokens => {
  const defaults = defaultThemeTokens();
  const input = value && typeof value === 'object' ? value as Partial<ThemeTokens> : {};
  return Object.fromEntries(Object.entries(defaults).map(([key, fallback]) => {
    const candidate = input[key as keyof ThemeTokens];
    return [key, typeof candidate === 'string' && /^#[0-9a-fA-F]{6}$/.test(candidate) ? candidate : fallback];
  })) as ThemeTokens;
};
const defaultTypography = (): PublicTypography => ({
  base: { fontFamily: 'system', desktopSize: 14, mobileSize: 14, fontWeight: 400 },
  brand: { fontFamily: 'system', desktopSize: 19, mobileSize: 18, fontWeight: 800 },
  nav: { fontFamily: 'system', desktopSize: 12, mobileSize: 12, fontWeight: 700 },
  heroTitle: { fontFamily: 'system', desktopSize: 58, mobileSize: 40, fontWeight: 800 },
  heroText: { fontFamily: 'system', desktopSize: 14, mobileSize: 14, fontWeight: 500 },
  sectionTitle: { fontFamily: 'system', desktopSize: 34, mobileSize: 27, fontWeight: 800 },
  sectionText: { fontFamily: 'system', desktopSize: 12, mobileSize: 12, fontWeight: 500 },
  cardTitle: { fontFamily: 'system', desktopSize: 14, mobileSize: 15, fontWeight: 700 },
  cardText: { fontFamily: 'system', desktopSize: 10, mobileSize: 12, fontWeight: 500 },
  control: { fontFamily: 'system', desktopSize: 11, mobileSize: 13, fontWeight: 700 },
  modal: { fontFamily: 'system', desktopSize: 13, mobileSize: 14, fontWeight: 500 },
  footer: { fontFamily: 'system', desktopSize: 10, mobileSize: 11, fontWeight: 500 },
});
const mergePublicTypography = (value: unknown): PublicTypography => {
  const defaults = defaultTypography();
  const input = value && typeof value === 'object' ? value as Partial<Record<PublicTypographyKey, Partial<PublicTypographyItem>>> : {};
  return Object.fromEntries((Object.keys(defaults) as PublicTypographyKey[]).map((key) => [key, { ...defaults[key], ...(input[key] ?? {}) }])) as PublicTypography;
};
const publicFontFamily = (key: string) => ({
  system: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
  'Noto Sans': '"Noto Sans", Arial, sans-serif', Arial: 'Arial, Helvetica, sans-serif',
  Roboto: 'Roboto, Arial, sans-serif', Inter: 'Inter, Arial, sans-serif', Bahnschrift: 'Bahnschrift, "Segoe UI", sans-serif',
}[key] ?? 'system-ui, sans-serif');
type SiteBranding = {
  typography: PublicTypography;
  brand_name: string; tagline: string; hero_kicker: string; hero_title_first: string; hero_title_highlight: string; hero_lead: string;
  hero_background_url: string; logo_url: string; primary_color: string; secondary_color: string; accent_color: string; theme_tokens: ThemeTokens;
  directory_kicker: string; directory_title_first: string; directory_title_highlight: string; directory_lead: string;
  how_kicker: string; how_title_first: string; how_title_highlight: string; how_lead: string;
  step_1_title: string; step_1_text: string; step_2_title: string; step_2_text: string; step_3_title: string; step_3_text: string;
  stat_1_title: string; stat_1_text: string; stat_2_title: string; stat_2_text: string; stat_3_title: string; stat_3_text: string; stat_4_title: string; stat_4_text: string;
  security_kicker: string; security_title_first: string; security_title_highlight: string; security_point_1: string; security_point_2: string; security_point_3: string; about_text: string; about_heading: string; partner_heading: string; partner_text: string; partner_modal_text: string; partner_email: string; partner_phone: string; partner_organizations: string; turnstile_site_key: string; footer_text: string;
};
const defaultBranding: SiteBranding = {
  typography: defaultTypography(),
  brand_name: 'DrTime', tagline: 'Эрүүл мэнд · Цаг захиалга', hero_kicker: 'ӨМНӨГОВЬ АЙМГИЙН НЭГДСЭН ҮЙЛЧИЛГЭЭ',
  hero_title_first: 'Эрүүл мэндийн', hero_title_highlight: 'цаг захиалга', hero_lead: 'Танд ойр эмнэлэг, эмч, лаборатори болон оношилгооны үйлчилгээг нэг дороос олж, сул цагаа хялбархан захиалаарай.',
  hero_background_url: '', logo_url: '', primary_color: '#0f766e', secondary_color: '#e7f7f3', accent_color: '#2563eb', theme_tokens: defaultThemeTokens(),
  directory_kicker: 'ЭМНЭЛГИЙН НЭГДСЭН ЖАГСААЛТ', directory_title_first: 'Танд ойр', directory_title_highlight: 'эмнэлгүүд', directory_lead: 'Бүртгэлтэй эмнэлгүүдийг нэрийн цагаан толгойн дарааллаар харуулна.',
  how_kicker: 'ГУРАВХАН АЛХАМ', how_title_first: 'Цагаа захиалах', how_title_highlight: 'амархан.', how_lead: 'Бүртгэл үүсгэж цаг алдахгүй. Утасны дугаараа баталгаажуулаад захиалгаа хийгээрэй.',
  step_1_title: 'Эмнэлэг, үйлчилгээгээ сонго', step_1_text: 'Эмнэлэг, эмч эсвэл цаг авах үйлчилгээгээ сонгоно.',
  step_2_title: 'Сул цаг товло', step_2_text: 'Өөрт тохирох өдөр, цагийг сонгож холбоо барих мэдээллээ оруулна.',
  step_3_title: 'Кодоор баталгаажуул', step_3_text: 'Утсанд ирсэн 6 оронтой кодыг оруулж захиалгаа баталгаажуулна.',
  stat_1_title: 'Нэг дор', stat_1_text: 'Эмнэлгүүдийн нэгдсэн жагсаалт', stat_2_title: 'Бодит цаг', stat_2_text: 'Эмч болон үйлчилгээний сул цаг',
  stat_3_title: 'SMS код', stat_3_text: 'Утасны дугаар баталгаажуулалт', stat_4_title: 'Хялбар', stat_4_text: 'Гар утас, компьютерээс ашиглана',
  security_kicker: 'ТАНЫ МЭДЭЭЛЭЛ БИДЭНД ЧУХАЛ', security_title_first: 'Аюулгүй,', security_title_highlight: 'баталгаатай захиалга.',
  security_point_1: 'OTP хамгаалалт', security_point_2: 'Эрхийн түвшний хяналт', security_point_3: 'Шифрлэлт ба аудитын бүртгэл',
  about_text: 'DrTime нь эмнэлэг, эмч, үйлчлүүлэгчийг холбосон нэгдсэн цаг захиалгын платформ юм.',
  about_heading: 'Бидний тухай', partner_heading: 'Хамтран ажиллах байгууллагуудад',
  partner_text: 'Эмнэлэг, эрүүл мэндийн байгууллага болон эмч нар DrTime-д нэгдэж, цахим цаг захиалгын үйлчилгээг хамтран ашиглах боломжтой.',
  partner_modal_text: `DrTime.mn\n\nХэрэв та Эмнэлэг бүртгүүлэх бол:\n1. Эмнэлгийн нэр\n2. Эмнэлгийн үйл ажиллагааны төрөл\n3. Гар утасны дугаар\n4. Товч болон дэлгэрэнгүй танилцуулга\n5. Үндсэн хаяг\n6. Зураг\n\nХэрэв та Эмч бүртгүүлэх бол:\n1. Эмчийн Овог, Нэр /бүтэн/\n2. Ажилласан жил\n3. Эзэмшсэн мэргэжил\n4. Албан тушаал\n5. Эмчийн товч танилцуулга\n6. Зураг\n7. Гар утасны дугаар\n\nДээрх мэдээллээ AMAPXAH@gmail.com хаягаар илгээнэ үү.`,
  partner_email: 'AMAPXAH@gmail.com', partner_phone: '', partner_organizations: '', turnstile_site_key: '',
  footer_text: 'Өмнөговь аймгийн хувийн эмнэлгүүдийн нэгдсэн цаг захиалгын платформ.',
};

declare global {
  interface Window {
    turnstile?: {
      render: (container: HTMLElement, options: { sitekey: string; callback: (token: string) => void; 'expired-callback'?: () => void; 'error-callback'?: (errorCode?: string) => void; 'timeout-callback'?: () => void }) => string;
      remove?: (widgetId: string) => void;
    };
  }
}

const sampleClinics: Clinic[] = [
  { id: 'sample-1', slug: 'gobi-dental-demo', name: 'Говь Дентал', category: 'Шүдний эмнэлэг', short_description: 'Шүд, амны хөндийн цогц үзлэг, эмчилгээ.', address: 'Даланзадгад сум, төв хэсэг', phone: '7053-0000', theme_primary: '#1167d5', doctor_count: 1, service_count: 4 },
  { id: 'sample-2', slug: 'melmii-eye-demo', name: 'Мэлмий Нүдний Төв', category: 'Нүдний эмнэлэг', short_description: 'Нүдний хараа шалгах, оношилгоо, зөвлөгөө.', address: 'Даланзадгад сум', phone: '7053-0001', theme_primary: '#10a9e8', doctor_count: 1, service_count: 3 },
  { id: 'sample-3', slug: 'gobi-diagnostic-demo', name: 'Говь Оношилгоо', category: 'Оношилгоо', short_description: 'ЭХО болон урьдчилан сэргийлэх оношилгоо.', address: 'Даланзадгад сум', phone: '7053-0002', theme_primary: '#1559ce', doctor_count: 2, service_count: 5 },
  { id: 'sample-4', slug: 'family-care-demo', name: 'Гэр Бүл Клиник', category: 'Ерөнхий үзлэг', short_description: 'Насанд хүрэгчид болон хүүхдийн ерөнхий үзлэг.', address: 'Даланзадгад сум', phone: '7053-0003', theme_primary: '#0b88e9', doctor_count: 1, service_count: 3 },
];

const fmtPrice = (value: number) => value ? `${new Intl.NumberFormat('mn-MN').format(value)}₮` : 'Үнийн мэдээлэл авах';
const fullName = (doctor: Doctor) => `${doctor.surname ? `${doctor.surname[0]}. ` : ''}${doctor.given_name}`;
const localToday = () => {
  const now = new Date();
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ulaanbaatar', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
  return parts;
};
const prettyDate = (date: string) => new Intl.DateTimeFormat('mn-MN', { day: 'numeric', month: 'long', weekday: 'long', timeZone: 'Asia/Ulaanbaatar' }).format(new Date(`${date}T12:00:00+08:00`));
const addMonthsIso = (month: string, delta: number) => { const [year, monthNumber] = month.split('-').map(Number); return new Date(Date.UTC(year, monthNumber - 1 + delta, 1)).toISOString().slice(0, 7); };
const mongoliaMonth = (date: string) => new Intl.DateTimeFormat('mn-MN', { month: 'long', year: 'numeric', timeZone: 'Asia/Ulaanbaatar' }).format(new Date(`${date}T12:00:00+08:00`));

const CYRILLIC_SEARCH_LATIN: Record<string, string> = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'yo', ж: 'j', з: 'z', и: 'i', й: 'i',
  к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', ө: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u',
  ү: 'u', ф: 'f', х: 'h', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'shch', ъ: '', ы: 'y', ь: 'i',
  э: 'e', ю: 'yu', я: 'ya',
};

function searchKey(value: string): string {
  const transliterated = [...value.toLocaleLowerCase('mn-MN')].map((char) => CYRILLIC_SEARCH_LATIN[char] ?? char).join('');
  return transliterated.normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .replace(/oe/g, 'o').replace(/ue/g, 'u').replace(/kh/g, 'h').replace(/x/g, 'h')
    .replace(/[^a-z0-9]+/g, ' ').trim();
}

function searchForms(value: string): string[] {
  const base = searchKey(value);
  const forms = new Set([base, base.replace(/v/g, 'u'), base.replace(/u/g, 'v'), base.replace(/u/g, 'o'), base.replace(/o/g, 'u')]);
  return [...forms].filter(Boolean);
}

function matchesSearch(haystack: string, query: string): boolean {
  const content = searchKey(haystack);
  const tokens = query.trim().split(/\s+/).filter(Boolean);
  return tokens.every((token) => searchForms(token).some((form) => content.includes(form)));
}

function App() {
  const [clinics, setClinics] = useState<Clinic[]>([]);
  const [branding, setBranding] = useState<SiteBranding>(defaultBranding);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState('Бүгд');
  const [suggestionsOpen, setSuggestionsOpen] = useState(false);
  const [heroTilt, setHeroTilt] = useState({ x: 0, y: 0 });
  const [selectedClinic, setSelectedClinic] = useState<Clinic | null>(null);
  const [mobileMenu, setMobileMenu] = useState(false);
  const [activeMobileTab, setActiveMobileTab] = useState<'home' | 'clinics' | 'my-bookings' | 'staff'>('home');
  const [userTheme, setUserTheme] = useState<'light' | 'dark' | 'glass'>(() => { try { const saved = window.localStorage.getItem('drtime-ui-theme'); return saved === 'dark' || saved === 'glass' ? saved : 'light'; } catch { return 'light'; } });
  const [userFontScale] = useState(() => { try { const stored = window.localStorage.getItem('drtime-font-scale'); if (!stored) return 1; const value = Number(stored); return Number.isFinite(value) ? Math.max(0.9, Math.min(1.2, value)) : 1; } catch { return 1; } });
  const [adminOpen, setAdminOpen] = useState(false);
  const [partnerOpen, setPartnerOpen] = useState(false);
  const [bookingLookupOpen, setBookingLookupOpen] = useState(false);
  const [bookingClinic, setBookingClinic] = useState<Clinic | null>(null);
  const [bookingDoctor, setBookingDoctor] = useState<Doctor | null>(null);
  const [bookingService, setBookingService] = useState<Service | null>(null);

  useEffect(() => {
    fetch('/api/public/clinics')
      .then((response) => response.ok ? response.json() : Promise.reject(new Error('API unavailable')))
      .then((data: { clinics?: Clinic[] }) => setClinics(data.clinics ?? []))
      .catch(() => setClinics([]))
      .finally(() => setLoading(false));
    fetch('/api/public/site-config')
      .then((response) => response.ok ? response.json() : Promise.reject())
      .then((data: { branding?: Partial<SiteBranding> }) => setBranding({ ...defaultBranding, ...(data.branding ?? {}), theme_tokens: mergeThemeTokens(data.branding?.theme_tokens), typography: mergePublicTypography(data.branding?.typography), partner_email: data.branding?.partner_email?.trim() || defaultBranding.partner_email, partner_modal_text: data.branding?.partner_modal_text || defaultBranding.partner_modal_text }))
      .catch(() => setBranding(defaultBranding));
  }, []);

  useEffect(() => {
    if (!partnerOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => { if (event.key === 'Escape') setPartnerOpen(false); };
    document.addEventListener('keydown', handleKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', handleKeyDown); document.body.style.overflow = previousOverflow; };
  }, [partnerOpen]);

  useEffect(() => {
    document.documentElement.dataset.uiTheme = userTheme;
    try { window.localStorage.setItem('drtime-ui-theme', userTheme); } catch { /* Storage may be disabled. */ }
  }, [userTheme]);

  useEffect(() => {
    const root = document.documentElement;
    const theme = mergeThemeTokens(branding.theme_tokens);
    root.style.setProperty('--dr-user-font-scale', String(userFontScale));
    root.style.setProperty('--dt-primary', theme.primary);
    root.style.setProperty('--dt-secondary', theme.secondary);
    root.style.setProperty('--dt-accent', theme.accent);
    root.style.setProperty('--dt-bg', theme.background);
    root.style.setProperty('--dt-surface', theme.surface);
    root.style.setProperty('--dt-surface-alt', theme.surface_alt);
    root.style.setProperty('--dt-text', theme.text);
    root.style.setProperty('--dt-muted', theme.muted);
    root.style.setProperty('--dt-border', theme.border);
    root.style.setProperty('--dt-hero-start', theme.hero_start);
    root.style.setProperty('--dt-hero-end', theme.hero_end);
    root.style.setProperty('--dt-header', theme.header);
    root.style.setProperty('--dt-footer', theme.footer);
    root.style.setProperty('--dt-success', theme.success);
    root.style.setProperty('--dt-warning', theme.warning);
    root.style.setProperty('--dt-danger', theme.danger);
    root.style.setProperty('--dt-info', theme.info);
    root.style.setProperty('--dr-blue-1', theme.accent);
    root.style.setProperty('--dr-blue-2', theme.primary);
    root.style.setProperty('--dr-blue-3', theme.primary);
    root.style.setProperty('--dr-blue-4', theme.primary);
    root.style.setProperty('--dr-blue-5', theme.hero_end);
    root.style.setProperty('--dr-navy', theme.text);
    root.style.setProperty('--gm-blue-1', theme.accent);
    root.style.setProperty('--gm-blue-2', theme.primary);
    root.style.setProperty('--gm-blue-3', theme.primary);
    root.style.setProperty('--gm-blue-4', theme.primary);
    root.style.setProperty('--gm-blue-5', theme.hero_end);
    root.style.setProperty('--gm-ink', theme.text);
    root.style.setProperty('--gm-muted', theme.muted);
    root.style.setProperty('--gm-line', theme.border);
    root.style.setProperty('--teal', theme.primary);
    root.style.setProperty('--teal-dark', theme.hero_end);
    root.style.setProperty('--mint', theme.secondary);
    root.style.setProperty('--ink', theme.text);
    root.style.setProperty('--muted', theme.muted);
    root.style.setProperty('--line', theme.border);
    root.style.setProperty('--drtime-primary', theme.primary);
    root.style.setProperty('--drtime-secondary', theme.secondary);
    root.style.setProperty('--drtime-accent', theme.accent);
    const typography = mergePublicTypography(branding.typography);
    (Object.keys(typography) as PublicTypographyKey[]).forEach((key) => {
      const setting = typography[key];
      const cssKey = key.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);
      root.style.setProperty(`--drtype-${cssKey}-family`, publicFontFamily(setting.fontFamily));
      root.style.setProperty(`--drtype-${cssKey}-desktop-size`, `${setting.desktopSize * userFontScale}px`);
      root.style.setProperty(`--drtype-${cssKey}-mobile-size`, `${setting.mobileSize * userFontScale}px`);
      root.style.setProperty(`--drtype-${cssKey}-size`, `${setting.desktopSize * userFontScale}px`);
      root.style.setProperty(`--drtype-${cssKey}-weight`, String(setting.fontWeight));
    });
    document.title = `${branding.brand_name} — Эмнэлгийн цаг захиалга`;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme.primary);
    try { window.localStorage.setItem('drtime-font-scale', String(userFontScale)); } catch { /* Storage may be disabled. */ }
    return () => {
      root.style.removeProperty('--drtime-primary');
      root.style.removeProperty('--drtime-secondary');
      root.style.removeProperty('--drtime-accent');
      (Object.keys(defaultTypography()) as PublicTypographyKey[]).forEach((key) => {
        const cssKey = key.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);
        ['family', 'desktop-size', 'mobile-size', 'size', 'weight'].forEach((part) => root.style.removeProperty(`--drtype-${cssKey}-${part}`));
      });
    };
  }, [branding, userFontScale]);

  const visibleClinics = useMemo(() => {
    const source = clinics.length ? clinics : sampleClinics;
    const term = query.trim();
    const collator = new Intl.Collator('mn-MN', { sensitivity: 'base', numeric: true });
    return source
      .filter((clinic) => {
        const searchable = `${clinic.name} ${clinic.address} ${clinic.category} ${clinic.short_description} ${clinic.doctor_search_text ?? ''} ${clinic.service_search_text ?? ''}`;
        const matchesCategory = activeCategory === 'Бүгд' || clinic.category === activeCategory;
        return matchesCategory && (!term || matchesSearch(searchable, term));
      })
      .sort((a, b) => collator.compare(a.name.trim(), b.name.trim()));
  }, [clinics, query, activeCategory]);

  const clinicCategories = useMemo(() => {
    const source = clinics.length ? clinics : sampleClinics;
    const values = Array.from(new Set(source.map((clinic) => clinic.category.trim()).filter(Boolean)));
    return ['Бүгд', ...values.sort((a, b) => a.localeCompare(b, 'mn'))];
  }, [clinics]);

  const searchSuggestions = useMemo(() => {
    const source = clinics.length ? clinics : sampleClinics;
    const term = query.trim();
    return source.filter((clinic) => {
      const searchable = `${clinic.name} ${clinic.category} ${clinic.address} ${clinic.short_description} ${clinic.service_search_text ?? ''} ${clinic.doctor_search_text ?? ''}`;
      return !term || matchesSearch(searchable, term);
    }).slice(0, 5);
  }, [clinics, query]);

  const openClinic = async (clinic: Clinic) => {
    setSelectedClinic(clinic);
    if (clinic.id.startsWith('sample-')) return;
    try {
      const response = await fetch(`/api/public/clinics/${clinic.slug}`);
      if (!response.ok) return;
      const data = await response.json() as { clinic: Clinic; doctors: Doctor[]; services: Service[] };
      setSelectedClinic({ ...data.clinic, doctors: data.doctors, services: data.services });
    } catch { /* Keep the directory card's public data visible. */ }
  };

  const startBooking = (clinic: Clinic, doctor: Doctor | null, service: Service) => {
    if (clinic.id.startsWith('sample-')) return;
    setBookingClinic(clinic);
    setBookingDoctor(doctor);
    setBookingService(service);
    setSelectedClinic(null);
  };

  const closeBooking = () => {
    setBookingClinic(null);
    setBookingDoctor(null);
    setBookingService(null);
  };

  const activeTheme = mergeThemeTokens(branding.theme_tokens);
  const shellStyle = { '--brand-primary': activeTheme.primary, '--brand-secondary': activeTheme.secondary, '--brand-accent': activeTheme.accent } as CSSProperties;

  return (
    <div className="app-shell" data-user-theme={userTheme} style={shellStyle}>
      <header className="site-header dt-header-v2">
        <div className="header-inner dt-header-inner-v2">
          <button className="brand dt-brand-v2" onClick={() => { setSelectedClinic(null); closeBooking(); setActiveMobileTab('home'); window.scrollTo({ top: 0, behavior: 'smooth' }); }} aria-label="DrTime нүүр">
            <span className="brand-image-wrap"><img src={branding.logo_url || '/drtime-logo.png'} alt={`${branding.brand_name} лого`} /></span>
            <span className="brand-copy"><strong>{branding.brand_name}</strong><small>ЭРҮҮЛ МЭНДИЙН ЦАХИМ ҮЙЛЧИЛГЭЭ</small></span>
          </button>
          <nav className={`main-nav dt-main-nav-v2 ${mobileMenu ? 'is-open' : ''}`} id="public-main-navigation" aria-label="Үндсэн цэс">
            <a href="#clinics" onClick={() => { setMobileMenu(false); setActiveMobileTab('clinics'); }}>Эмнэлгүүд</a>
            <a href="#how" onClick={() => setMobileMenu(false)}>Хэрхэн ажиллах вэ?</a>
            <a href="#about" onClick={() => setMobileMenu(false)}>Бидний тухай</a>
          </nav>
          <div className="dt-header-actions-v2">
            <button type="button" className="dt-header-icon-button" onClick={() => setBookingLookupOpen(true)} aria-label="Миний цаг" title="Миний цаг"><Bell size={18} /><i /></button>
            <button type="button" className="appearance-theme-button dt-theme-button-v2" onClick={() => setUserTheme((current) => current === 'light' ? 'dark' : current === 'dark' ? 'glass' : 'light')} aria-label={userTheme === 'light' ? 'Шөнийн загвар сонгох' : userTheme === 'dark' ? 'Glass загвар сонгох' : 'Өдрийн загвар сонгох'} title={userTheme === 'light' ? 'Шөнийн загвар' : userTheme === 'dark' ? 'Glass загвар' : 'Өдрийн загвар'}>{userTheme === 'light' ? <Moon size={17} /> : userTheme === 'dark' ? <Sparkles size={17} /> : <Sun size={17} />}</button>
            <button className="admin-entry-button dt-staff-button-v2" onClick={() => { setActiveMobileTab('staff'); setAdminOpen(true); }}><ShieldCheck size={16} /> Ажилтны хэсэг</button>
          </div>
          <button className="mobile-menu-button dt-menu-button-v2" onClick={() => setMobileMenu((open) => !open)} aria-label={mobileMenu ? 'Цэс хаах' : 'Цэс нээх'} aria-expanded={mobileMenu} aria-controls="public-main-navigation">{mobileMenu ? <X size={20} /> : <Menu size={20} />}</button>
        </div>
      </header>

      <main className="dt-main-v2">
        <section className="hero-section dt-hero-v2" style={branding.hero_background_url ? { backgroundImage: `linear-gradient(100deg, rgba(248,250,252,.96), rgba(240,253,250,.86)), url("${branding.hero_background_url}")`, backgroundSize: 'cover', backgroundPosition: 'center' } : undefined}>
          <div className="dt-hero-glow dt-hero-glow-a" />
          <div className="dt-hero-glow dt-hero-glow-b" />
          <div className="dt-hero-grid section-wrap">
            <div className="dt-hero-copy">
              <div className="dt-eyebrow"><span className="dt-eyebrow-pulse" /> {branding.hero_kicker || 'ӨМНӨГОВЬ АЙМГИЙН НЭГДСЭН ҮЙЛЧИЛГЭЭ'}</div>
              <h1>{branding.hero_title_first}<br /><span>{branding.hero_title_highlight}</span><em> нэг дор.</em></h1>
              <p className="dt-hero-lead">{branding.hero_lead}</p>
              <div className="dt-hero-search-shell" onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setSuggestionsOpen(false); }}>
                <div className="dt-hero-search">
                  <Search size={21} />
                  <input value={query} onChange={(event) => { setQuery(event.target.value); setSuggestionsOpen(true); }} onFocus={() => setSuggestionsOpen(true)} onKeyDown={(event) => { if (event.key === 'Enter') { setSuggestionsOpen(false); document.getElementById('clinics')?.scrollIntoView({ behavior: 'smooth' }); } if (event.key === 'Escape') setSuggestionsOpen(false); }} placeholder="Эмнэлэг, эмч, үйлчилгээ хайх..." aria-label="Эмнэлэг, эмч, үйлчилгээ хайх" aria-expanded={suggestionsOpen} aria-controls="dt-search-suggestions" />
                  <button type="button" onClick={() => { setSuggestionsOpen(false); document.getElementById('clinics')?.scrollIntoView({ behavior: 'smooth' }); }}>Хайх <ArrowRight size={17} /></button>
                </div>
                {suggestionsOpen && searchSuggestions.length > 0 && <div className="dt-search-suggestions" id="dt-search-suggestions" role="listbox" aria-label="Хайлтын санал">
                  <div className="dt-suggestion-label">{query.trim() ? 'ТОХИРСОН ЭМНЭЛГҮҮД' : 'САНАЛ БОЛГОХ ЭМНЭЛГҮҮД'}</div>
                  {searchSuggestions.map((clinic) => <button type="button" role="option" aria-selected="false" key={clinic.id} onMouseDown={(event) => event.preventDefault()} onClick={() => { setSuggestionsOpen(false); setQuery(clinic.name); void openClinic(clinic); }}><span className="dt-suggestion-logo">{clinic.logo_url ? <img src={clinic.logo_url} alt="" /> : <Building2 size={17} />}</span><span><strong>{clinic.name}</strong><small>{clinic.category}</small></span><ArrowRight size={16} /></button>)}
                  {query.trim() && <button type="button" className="dt-all-results" onMouseDown={(event) => event.preventDefault()} onClick={() => { setSuggestionsOpen(false); document.getElementById('clinics')?.scrollIntoView({ behavior: 'smooth' }); }}>Бүх илэрцийг харах <ArrowRight size={15} /></button>}
                </div>}
              </div>
              <div className="dt-hero-quick-actions">
                <button type="button" className="dt-quick-primary" onClick={() => document.getElementById('clinics')?.scrollIntoView({ behavior: 'smooth' })}><CalendarDays size={17} /> Цаг захиалах</button>
                <button type="button" className="dt-quick-secondary" onClick={() => { setActiveMobileTab('my-bookings'); setBookingLookupOpen(true); }}><CalendarSearch size={17} /> Бүртгэлтэй цагаа харах</button>
              </div>
              <div className="dt-hero-trust-row">
                <span><ShieldCheck size={16} /> Утасны баталгаажуулалт</span>
                <span><BadgeCheck size={16} /> Эмнэлгийн мэдээлэл нэг дор</span>
                <span><Clock3 size={16} /> 24/7 захиалга</span>
              </div>
            </div>

            <div className="dt-hero-visual" aria-label="DrTime цагийн хуваарийн жишээ" onPointerMove={(event) => { if (event.pointerType !== 'mouse') return; const rect = event.currentTarget.getBoundingClientRect(); setHeroTilt({ x: -((event.clientY - rect.top) / rect.height - .5) * 5, y: ((event.clientX - rect.left) / rect.width - .5) * 7 }); }} onPointerLeave={() => setHeroTilt({ x: 0, y: 0 })}>
              <div className="dt-soft-dashboard-hero" style={{ transform: `perspective(1100px) rotateX(${heroTilt.x}deg) rotateY(${heroTilt.y}deg)` }}>
                <div className="dt-soft-dash-header">
                  <span className="dt-soft-dash-icon"><CalendarCheck size={19} /></span>
                  <span className="dt-soft-dash-title"><strong>Цагийн хуваарь</strong><small>Захиалгын жишээ харагдац</small></span>
                  <span className="dt-soft-live-badge"><i /> Идэвхтэй</span>
                </div>
                <div className="dt-soft-dash-overview">
                  <div className="dt-soft-availability-card">
                    <span className="dt-soft-card-label">СУЛ ЦАГ</span>
                    <div className="dt-soft-ring"><span>04</span></div>
                    <small>Сонгох боломжтой</small>
                  </div>
                  <div className="dt-soft-week-card">
                    <div className="dt-soft-week-title"><strong>Долоо хоног</strong><small>Жишээ</small></div>
                    <div className="dt-soft-bars" aria-hidden="true">
                      <span style={{ height: '44%' }} /><span style={{ height: '78%' }} /><span style={{ height: '61%' }} /><span style={{ height: '91%' }} /><span style={{ height: '52%' }} /><span style={{ height: '72%' }} /><span style={{ height: '38%' }} />
                    </div>
                    <div className="dt-soft-week-days"><span>Д</span><span>М</span><span>Л</span><span>П</span><span>Б</span><span>Б</span><span>Н</span></div>
                  </div>
                </div>
                <div className="dt-soft-calendar-card">
                  <div className="dt-soft-calendar-heading"><strong>Ойрын өдрүүд</strong><span><CalendarDays size={13} /> Өдөр сонгох</span></div>
                  <div className="dt-soft-days-row">
                    <div><small>ДАВ</small><b>28</b><i /></div><div className="selected"><small>МЯГ</small><b>29</b><i /></div><div><small>ЛХА</small><b>30</b><i /></div><div><small>ПҮР</small><b>31</b><i /></div><div><small>БАА</small><b>01</b><i /></div>
                  </div>
                  <div className="dt-soft-time-chips"><span>09:30</span><span className="selected">10:00</span><span>11:30</span><span>14:00</span></div>
                </div>
                <div className="dt-soft-dash-foot"><span><ShieldCheck size={14} /> Баталгаажсан захиалга</span><span>DrTime</span></div>
              </div>
              <div className="dt-soft-float dt-soft-float-top"><span><Check size={16} /></span><div><strong>Хялбар захиалга</strong><small>Хэдхэн алхам</small></div></div>
              <div className="dt-soft-float dt-soft-float-bottom"><span><Clock3 size={17} /></span><div><strong>Өөрт тохирох цаг</strong><small>Сул хуваариас сонгоно</small></div></div>
            </div>
          </div>
          <div className="dt-hero-bottom-line" />
        </section>

        <section className="dt-proof-strip section-wrap" aria-label="Үйлчилгээний боломжууд">
          <div className="dt-proof-item"><span className="dt-proof-icon"><Building2 size={18} /></span><span><strong>{clinics.length || '—'}</strong><small>Бүртгэлтэй эмнэлэг</small></span></div>
          <div className="dt-proof-item"><span className="dt-proof-icon"><Stethoscope size={18} /></span><span><strong>Эмч + үйлчилгээ</strong><small>Сонголтоо өөрөө хийнэ</small></span></div>
          <div className="dt-proof-item"><span className="dt-proof-icon"><CalendarCheck size={18} /></span><span><strong>Бодит сул цаг</strong><small>Захиалга давхардахгүй</small></span></div>
          <div className="dt-proof-item"><span className="dt-proof-icon"><ShieldCheck size={18} /></span><span><strong>Аюулгүй баталгаажуулалт</strong><small>SMS нэг удаагийн код</small></span></div>
        </section>

        <section className="directory-section section-wrap dt-directory-v2" id="clinics">
          <div className="dt-directory-heading">
            <div><div className="section-kicker">ЭМНЭЛЭГ, ҮЙЛЧИЛГЭЭНИЙ САН</div><h2>Танд тохирох <span>эмнэлгээ олоорой.</span></h2><p>Эмнэлэг, эмч эсвэл шаардлагатай үйлчилгээгээ сонгоод сул цаг захиална уу.</p></div>
            <div className="dt-clinic-count-card"><strong>{clinics.length || '—'}</strong><span>эмнэлэг DrTime-д нэгдсэн</span><i><span /></i></div>
          </div>
          <div className="dt-directory-toolbar">
            <div className="dt-specialty-chips" role="group" aria-label="Эмнэлгийн төрлөөр шүүх">
              {clinicCategories.map((category) => <button type="button" key={category} className={`dt-specialty-chip ${activeCategory === category ? 'active' : ''}`} onClick={() => setActiveCategory(category)}>{category === 'Бүгд' ? <Activity size={15} /> : specialtyIcon(category)}{category}</button>)}
            </div>
            <div className="dt-directory-result"><ListFilter size={15} /> {visibleClinics.length} илэрц</div>
          </div>
          {!clinics.length && !loading && <div className="demo-banner"><Sparkles size={16} /> Жишээ мэдээлэл. Бодит эмнэлгүүд админ самбараас бүртгэгдэнэ.</div>}
          {loading ? <div className="dt-clinic-bento-grid">{Array.from({ length: 6 }, (_, index) => <div className="dt-clinic-skeleton" key={index}><span /><i /><b /><em /></div>)}</div> : visibleClinics.length ? <div className="dt-clinic-bento-grid">{visibleClinics.map((clinic, index) => <article key={clinic.id} className={`dt-clinic-card ${index === 0 ? 'dt-clinic-card-featured' : ''}`}>
            <button type="button" className="dt-clinic-card-button" onClick={() => { setActiveMobileTab('clinics'); void openClinic(clinic); }} aria-label={`${clinic.name} дэлгэрэнгүй мэдээлэл нээх`}>
              <div className="dt-clinic-card-top"><span className="dt-clinic-logo">{clinic.logo_url ? <img src={clinic.logo_url} alt={`${clinic.name} лого`} loading="lazy" /> : <Building2 size={25} />}</span><span className="dt-clinic-card-type">{clinic.category}</span></div>
              <div className="dt-clinic-card-copy"><div className="dt-clinic-eyebrow">DRTIME · ЭМНЭЛГИЙН ПРОФАЙЛ</div><h3>{clinic.name}</h3><p>{clinic.short_description || clinic.description || 'Үйлчилгээ, эмчийн мэдээлэл болон сул цагийн хуваарьтай танилцаарай.'}</p></div>
              <div className="dt-clinic-card-meta"><span><Stethoscope size={14} /> {clinic.doctor_count ?? 0} эмч</span><span><CalendarDays size={14} /> {clinic.service_count ?? 0} үйлчилгээ</span></div>
              <div className="dt-clinic-card-bottom"><span className="dt-clinic-address"><MapPin size={14} /> {clinic.address || 'Байршлын мэдээлэл'}</span><span className="dt-clinic-open-link">Профайл <ArrowRight size={15} /></span></div>
            </button>
          </article>)}</div> : <div className="empty-state dt-empty-state"><Search size={30} /><strong>Эмнэлэг олдсонгүй</strong><span>Хайлтын үг эсвэл сонгосон төрлөө өөрчлөөд дахин оролдоно уу.</span><button className="text-button" onClick={() => { setQuery(''); setActiveCategory('Бүгд'); }}>Шүүлтүүр арилгах</button></div>}
          <div className="dt-directory-note"><span><ShieldCheck size={15} /> Эмнэлэг бүрийн үйлчилгээний мэдээллийг тухайн байгууллага хариуцан шинэчилнэ.</span><span>Мэдээлэл бодит цагт шинэчлэгдэнэ</span></div>
        </section>

        <section className="how-section dt-how-v2" id="how"><div className="section-wrap"><div className="center-heading"><div className="section-kicker">ГУРАВХАН АЛХАМ</div><h2>Цагаа захиалах <span>амархан.</span></h2><p>Эмнэлэг, эмч эсвэл үйлчилгээгээ сонгоод хэдхэн алхмаар захиалгаа баталгаажуулаарай.</p></div><div className="steps-grid dt-steps-grid"><Step number="01" icon={<Search />} title="Эмнэлэг, үйлчилгээгээ сонго" text="Өөрт тохирох эмнэлэг, эмч, лаборатори эсвэл оношилгооны үйлчилгээг сонгоно." /><Step number="02" icon={<CalendarDays />} title="Сул өдөр, цагаа товло" text="Ажиллах хуваариас тохирох өдөр болон боломжтой цагаа сонгоно." /><Step number="03" icon={<ShieldCheck />} title="Утсаа баталгаажуул" text="SMS-ээр ирсэн 6 оронтой кодоо оруулж захиалгаа баталгаажуулна." /></div></div></section>

        <section className="security-section section-wrap dt-security-v2" id="about"><div className="security-icon"><HeartPulse size={32} /></div><div className="security-copy"><div className="section-kicker">ТАНЫ МЭДЭЭЛЭЛ БИДЭНД ЧУХАЛ</div><h2>Аюулгүй, <span>найдвартай захиалга.</span></h2><p>{branding.about_text}</p></div><div className="security-points"><span><CheckCircle2 size={17} /> Утасны OTP хамгаалалт</span><span><CheckCircle2 size={17} /> Эрхийн түвшний хяналт</span><span><CheckCircle2 size={17} /> Шифрлэлт ба аудитын бүртгэл</span></div></section>
        <section className="partner-section section-wrap dt-partner-v2" aria-labelledby="partner-heading"><div className="partner-panel"><div className="partner-panel-icon"><Handshake size={29} strokeWidth={1.8} /></div><div className="partner-panel-copy"><div className="section-kicker">DRTIME · ХАМТЫН АЖИЛЛАГАА</div><h2 id="partner-heading">{branding.partner_heading}</h2><p>{branding.partner_text}</p></div><button type="button" className="partner-open-button" onClick={() => setPartnerOpen(true)}>Хамтран ажиллах <ArrowRight size={17} /></button></div></section>
      </main>

      <footer className="site-footer dt-footer-v2"><div className="footer-main"><div className="brand footer-brand"><span className="brand-image-wrap"><img src={branding.logo_url || '/drtime-logo.png'} alt={`${branding.brand_name} лого`} /></span><span className="brand-copy"><strong>{branding.brand_name}</strong><small>ЭРҮҮЛ МЭНДИЙН ЦАХИМ ҮЙЛЧИЛГЭЭ</small></span></div><p>{branding.footer_text}</p><div className="footer-links"><a href="#clinics">Эмнэлгүүд</a><a href="#how">Заавар</a><a href="#about">Бидний тухай</a></div></div><div className="footer-bottom"><span>© {new Date().getFullYear()} {branding.brand_name}. Бүх эрх хуулиар хамгаалагдсан.</span><span>Өмнөговь аймаг · Даланзадгад</span></div></footer>

      <nav className="mobile-tabbar dt-mobile-tabbar-v2" aria-label="Үндсэн цэс">
        <button type="button" className={`mobile-tabbar-item ${activeMobileTab === 'home' ? 'active' : ''}`} aria-current={activeMobileTab === 'home' ? 'page' : undefined} onClick={() => { setActiveMobileTab('home'); setSelectedClinic(null); closeBooking(); setBookingLookupOpen(false); setAdminOpen(false); window.scrollTo({ top: 0, behavior: 'smooth' }); }}><House size={19} /><span>Нүүр</span></button>
        <button type="button" className={`mobile-tabbar-item ${activeMobileTab === 'clinics' ? 'active' : ''}`} aria-current={activeMobileTab === 'clinics' ? 'page' : undefined} onClick={() => { setActiveMobileTab('clinics'); document.getElementById('clinics')?.scrollIntoView({ behavior: 'smooth' }); }}><Building2 size={19} /><span>Эмнэлэг</span></button>
        <button type="button" className={`mobile-tabbar-item ${activeMobileTab === 'my-bookings' ? 'active' : ''}`} aria-current={activeMobileTab === 'my-bookings' ? 'page' : undefined} onClick={() => { setActiveMobileTab('my-bookings'); setBookingLookupOpen(true); }}><CalendarSearch size={19} /><span>Миний цаг</span></button>
        <button type="button" className={`mobile-tabbar-item ${activeMobileTab === 'staff' ? 'active' : ''}`} aria-current={activeMobileTab === 'staff' ? 'page' : undefined} onClick={() => { setActiveMobileTab('staff'); setAdminOpen(true); }}><ShieldCheck size={19} /><span>Ажилтан</span></button>
      </nav>

      {partnerOpen && <div className="partner-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setPartnerOpen(false); }}>
        <section className="partner-modal" role="dialog" aria-modal="true" aria-labelledby="partner-modal-title">
          <button className="partner-modal-close" type="button" onClick={() => setPartnerOpen(false)} aria-label="Хаах"><X size={19} /></button>
          <div className="partner-modal-head">
            <span className="partner-modal-icon"><Handshake size={27} strokeWidth={1.8} /></span>
            <div><span className="section-kicker">DRTIME · ХАМТЫН АЖИЛЛАГАА</span><h2 id="partner-modal-title">{branding.partner_heading}</h2><p>Эмнэлэг болон эмчээр хамтран ажиллах хүсэлт илгээх мэдээлэл</p></div>
          </div>
          <div className="partner-modal-body">{(branding.partner_modal_text || defaultBranding.partner_modal_text).split('\n').map((line, index) => <p key={index} className={line.trim().startsWith('Хэрэв та') ? 'partner-modal-subheading' : /^\d+\./.test(line.trim()) ? 'partner-modal-list-line' : ''}>{line || '\u00a0'}</p>)}</div>
          {branding.partner_organizations.trim() && <div className="partner-modal-orgs"><strong>Хамтрагч байгууллагууд</strong><div>{branding.partner_organizations.split(/\r?\n/).map((name) => name.trim()).filter(Boolean).map((name, index) => <span key={`${name}-${index}`}>{name}</span>)}</div></div>}
          <div className="partner-modal-actions">
            <a className="partner-email-button" href={`mailto:${branding.partner_email || 'AMAPXAH@gmail.com'}?subject=${encodeURIComponent('DrTime хамтын ажиллагааны хүсэлт')}`}><Mail size={17} /> {branding.partner_email || 'AMAPXAH@gmail.com'} <ArrowRight size={16} /></a>
            <button className="partner-modal-secondary" type="button" onClick={() => setPartnerOpen(false)}>Хаах</button>
          </div>
        </section>
      </div>}
      {selectedClinic && <ClinicModal clinic={selectedClinic} demo={selectedClinic.id.startsWith('sample-')} themePrimary={activeTheme.primary} themeAccent={activeTheme.accent} onClose={() => setSelectedClinic(null)} onBook={startBooking} />}
      {bookingClinic && bookingService && <BookingModal clinic={bookingClinic} doctor={bookingDoctor} service={bookingService} siteKey={branding.turnstile_site_key} onClose={closeBooking} />}
      {bookingLookupOpen && <BookingLookupModal siteKey={branding.turnstile_site_key} onClose={() => setBookingLookupOpen(false)} />}
      {adminOpen && <AdminPortal onClose={() => setAdminOpen(false)} />}
    </div>
  );
}


function specialtyIcon(category: string): ReactNode {
  const name = category.toLowerCase();
  if (name.includes('шүд') || name.includes('dent')) return <Smile size={15} />;
  if (name.includes('хүүхэд') || name.includes('нярай')) return <Baby size={15} />;
  if (name.includes('лаборат') || name.includes('шинжил')) return <Microscope size={15} />;
  if (name.includes('рентген') || name.includes('дүрс')) return <ScanLine size={15} />;
  if (name.includes('эмч') || name.includes('эмнэл')) return <Stethoscope size={15} />;
  return <Activity size={15} />;
}

function Step({ number, icon, title, text }: { number: string; icon: ReactNode; title: string; text: string }) {
  return <div className="step-card"><div className="step-top"><span>{number}</span><div className="step-icon">{icon}</div></div><h3>{title}</h3><p>{text}</p></div>;
}

function ClinicModal({ clinic, demo, themePrimary, themeAccent, onClose, onBook }: { clinic: Clinic; demo: boolean; themePrimary: string; themeAccent: string; onClose: () => void; onBook: (clinic: Clinic, doctor: Doctor | null, service: Service) => void }) {
  const doctors = clinic.doctors ?? [];
  const services = clinic.services ?? [];
  return <div className="modal-backdrop clinic-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <section className="clinic-modal modal-panel" role="dialog" aria-modal="true" aria-labelledby="clinic-modal-title">
      <button className="modal-close" onClick={onClose} aria-label="Хаах"><X /></button>
      <div className="modal-cover" style={{ '--clinic-color': themePrimary, '--clinic-accent': themeAccent } as CSSProperties & { '--clinic-color': string; '--clinic-accent': string }}>
        {clinic.cover_url && <img className="modal-cover-image" src={clinic.cover_url} alt={`${clinic.name} эмнэлгийн орчин`} loading="eager" decoding="async" fetchPriority="high" />}
        <div className="modal-cover-overlay" aria-hidden="true" />
        <div className="modal-cover-content"><div className="modal-cover-icon">{clinic.logo_url ? <img src={clinic.logo_url} alt={`${clinic.name} лого`} decoding="async" /> : <Building2 size={37} />}</div><span>{clinic.category}</span></div>
      </div>
      <div className="clinic-modal-content"><div className="modal-heading"><div><div className="section-kicker">ЭМНЭЛГИЙН ТАНИЛЦУУЛГА</div><h2 id="clinic-modal-title">{clinic.name}</h2></div><span className="verified-label"><BadgeCheck size={15} /> Профайл</span></div>
        <p className="modal-description">{clinic.description || clinic.short_description}</p>
        {clinic.clinic_notice && <div className="clinic-notice"><b>Эмнэлгийн санамж</b><span>{clinic.clinic_notice}</span></div>}
        <div className="modal-info-row">{clinic.google_maps_url ? <a className="clinic-address-link" href={clinic.google_maps_url} target="_blank" rel="noopener noreferrer"><MapPin size={15} />{clinic.address || 'Google Maps дээр байршил харах'} <ArrowRight size={12} /></a> : <span><MapPin size={15} />{clinic.address}</span>}{clinic.phone && <span className="clinic-phone-text"><Phone size={15} />{clinic.phone}</span>}</div>
        <div className="clinic-external-links">{clinic.google_maps_url && <a href={clinic.google_maps_url} target="_blank" rel="noreferrer"><MapPin size={15} /> Google Maps дээр чиглүүлэх <ArrowRight size={13} /></a>}{clinic.facebook_url && <a href={clinic.facebook_url} target="_blank" rel="noreferrer"><Facebook size={15} /> Facebook хуудас <ArrowRight size={13} /></a>}</div>
        {demo ? <div className="demo-banner"><Sparkles size={16} /> Энэ эмнэлэг нь загварын жишээ бөгөөд бодит цаг захиалга нээлттэй болоогүй байна.</div> : <>
          <div className="modal-section-title"><h3>Манай эмч нар</h3><span>{doctors.length} эмч</span></div>
          <div className="doctor-list">{doctors.map((doctor) => <div className="doctor-row" key={doctor.id}><div className="doctor-photo">{doctor.photo_url ? <img src={doctor.photo_url} alt={fullName(doctor)} loading="lazy" /> : <UserRound size={25} />}</div><div className="doctor-info"><strong>{fullName(doctor)}</strong><span>{doctor.title} · {doctor.specialty}</span><small>{doctor.experience_years} жилийн туршлага</small></div><div className="doctor-services">{services.filter((service) => service.doctor_id === doctor.id || (!service.doctor_id && !service.booking_resource_id)).map((service) => <button key={service.id} onClick={() => onBook(clinic, doctor, service)}>{service.name} <ArrowRight size={13} /></button>)}</div></div>)}</div>
          {services.some((service) => !service.doctor_id && Boolean(service.booking_resource_id)) && <div className="clinic-service-section"><div className="modal-section-title"><h3>Бусад үйлчилгээ</h3><span>{services.filter((service) => !service.doctor_id && Boolean(service.booking_resource_id)).length} үйлчилгээ</span></div><p className="clinic-service-intro">Эдгээр үйлчилгээг эмч сонголгүй, үйлчилгээний нэрээр шууд захиална.</p><div className="clinic-independent-services">{services.filter((service) => !service.doctor_id && Boolean(service.booking_resource_id)).map((service) => <button type="button" className="clinic-independent-service" key={service.id} onClick={() => onBook(clinic, null, service)}><span><strong>{service.name}</strong><small><Clock3 size={13} /> {service.duration_minutes} минут</small></span><span className="clinic-service-action">Цаг авах <ArrowRight size={15} /></span></button>)}</div></div>}
        </>}
      </div>
    </section>
  </div>;
}

function BookingModal({ clinic, doctor, service, siteKey, onClose }: { clinic: Clinic; doctor: Doctor | null; service: Service; siteKey?: string; onClose: () => void }) {
  const bookingResourceId = doctor?.id ?? service.booking_resource_id ?? '';
  const hasBookingResource = Boolean(bookingResourceId);
  const [step, setStep] = useState<BookingStep>('details');
  const [patientName, setPatientName] = useState('');
  const [phone, setPhone] = useState('');
  const [date, setDate] = useState(localToday());
  const [month, setMonth] = useState(localToday().slice(0, 7));
  const [slotsByDate, setSlotsByDate] = useState<Record<string, string[]>>({});
  const [weekLoading, setWeekLoading] = useState(false);
  const slots = slotsByDate[date] ?? [];
  const monthDays = useMemo(() => {
    const [year, monthNumber] = month.split('-').map(Number);
    const firstDayOffset = (new Date(Date.UTC(year, monthNumber - 1, 1)).getUTCDay() + 6) % 7;
    const daysInMonth = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
    const cellCount = Math.ceil((firstDayOffset + daysInMonth) / 7) * 7;
    return Array.from({ length: cellCount }, (_, index) => {
      const day = index - firstDayOffset + 1;
      return day >= 1 && day <= daysInMonth ? `${month}-${String(day).padStart(2, '0')}` : null;
    });
  }, [month]);
  const [selectedTime, setSelectedTime] = useState('');
  const [challengeId, setChallengeId] = useState('');
  const [code, setCode] = useState('');
  const [bookingId, setBookingId] = useState('');
  const [bookingStatus, setBookingStatus] = useState('confirmed');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [turnstileToken, setTurnstileToken] = useState('');
  const [turnstileRefresh, setTurnstileRefresh] = useState(0);
  const environmentSiteKey = (import.meta.env.VITE_TURNSTILE_SITE_KEY as string | undefined)?.trim() ?? '';
  const configuredTurnstileKey = (siteKey || environmentSiteKey).trim();
  const turnstileSiteKey = configuredTurnstileKey && !configuredTurnstileKey.startsWith('PASTE_') ? configuredTurnstileKey : '';
  const turnstileMissingOnProduction = import.meta.env.PROD && !turnstileSiteKey;
  const bookingReference = bookingId.slice(0, 8).toUpperCase();
  const qrValue = `DT:${bookingReference}`;
  const qrMatrix = useMemo(() => bookingId ? createBookingQrMatrix(qrValue) : [], [bookingId, qrValue]);
  const clinicMapUrl = clinic.google_maps_url || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${clinic.name} ${clinic.address}`)}`;
  const addToCalendar = () => {
    if (!bookingId || !selectedTime) return;
    const start = new Date(`${date}T${selectedTime}:00+08:00`);
    const end = new Date(start.getTime() + service.duration_minutes * 60_000);
    const toIcsDate = (value: Date) => value.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
    const escapeIcs = (value: string) => value.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');
    const ics = [
      'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//DrTime//Appointment//MN', 'CALSCALE:GREGORIAN',
      'BEGIN:VEVENT', `UID:${bookingId}@drtime.mn`, `DTSTAMP:${toIcsDate(new Date())}`,
      `DTSTART:${toIcsDate(start)}`, `DTEND:${toIcsDate(end)}`,
      `SUMMARY:${escapeIcs(`${clinic.name} · ${service.name}`)}`,
      `DESCRIPTION:${escapeIcs(`Захиалгын дугаар: ${bookingReference}${doctor ? `\nЭмч: ${fullName(doctor)}` : ''}`)}`,
      `LOCATION:${escapeIcs(`${clinic.address} (${clinic.phone})`)}`, 'END:VEVENT', 'END:VCALENDAR',
    ].join('\r\n');
    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `DrTime-${bookingReference}.ics`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  };

  useEffect(() => {
    setSelectedTime('');
    let cancelled = false;
    setWeekLoading(true);
    const cacheKey = `${clinic.slug}|${bookingResourceId}|${service.id}|${month}`;
    const applyMonth = (map: Record<string, string[]>) => {
      if (cancelled) return;
      setSlotsByDate(map);
      const savedAt = Date.now();
      for (const [day, daySlots] of Object.entries(map)) SLOT_CACHE.set(`${clinic.slug}|${bookingResourceId}|${service.id}|${day}`, { slots: daySlots, savedAt });
      const firstAvailable = Object.keys(map).sort().find((day) => day >= localToday() && (map[day]?.length ?? 0) > 0);
      setDate((current) => current.startsWith(month) && (map[current]?.length ?? 0) > 0 ? current : firstAvailable ?? (current.startsWith(month) ? current : `${month}-01`));
    };
    const cached = MONTH_SLOT_CACHE.get(cacheKey);
    if (cached && Date.now() - cached.savedAt < SLOT_CACHE_TTL) {
      applyMonth(cached.slotsByDate);
      setWeekLoading(false);
      return () => { cancelled = true; };
    }
    const params = new URLSearchParams({ clinic: clinic.slug, doctor: bookingResourceId, service: service.id, month });
    fetch(`/api/public/month-slots?${params}`, { headers: { 'Accept': 'application/json' } })
      .then(async (response) => {
        const data = await response.json() as { slotsByDate?: Record<string, string[]>; error?: string };
        if (!response.ok) throw new Error(data.error || 'Сарын сул цагийн мэдээлэл авахад алдаа гарлаа.');
        const map = data.slotsByDate && typeof data.slotsByDate === 'object' ? data.slotsByDate : {};
        MONTH_SLOT_CACHE.set(cacheKey, { slotsByDate: map, savedAt: Date.now() });
        applyMonth(map);
      })
      .catch(() => { if (!cancelled) setSlotsByDate({}); })
      .finally(() => { if (!cancelled) setWeekLoading(false); });
    return () => { cancelled = true; };
  }, [clinic.slug, bookingResourceId, service.id, month]);

  const shiftMonth = (delta: number) => { setSelectedTime(''); setMonth((current) => addMonthsIso(current, delta)); };
  const requestCode = async () => {
    setError('');
    if (patientName.trim().length < 2) return setError('Овог, нэрээ оруулна уу.');
    if (!/^[5-9]\d{7}$/.test(phone.replace(/\D/g, '').replace(/^976/, ''))) return setError('8 оронтой зөв утасны дугаар оруулна уу.');
    if (!selectedTime) return setError('Үзлэгийн цагаа сонгоно уу.');
    if (turnstileMissingOnProduction) return setError('Аюулгүй байдлын шалгалтын Site Key тохируулаагүй байна. Системийн супер админ → Вэбийн өнгө төрх → Turnstile хамгаалалт хэсэгт Cloudflare-ийн Site Key оруулж хадгална уу.');
    if (turnstileSiteKey && !turnstileToken) return setError('Аюулгүй байдлын шалгалтаа гүйцэтгэнэ үү.');
    setBusy(true);
    try {
      const response = await fetch('/api/public/otp/request', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ clinicSlug: clinic.slug, doctorId: bookingResourceId, serviceId: service.id, patientName: patientName.trim(), phone, startsAt: `${date}T${selectedTime}:00`, turnstileToken }),
      });
      const data = await response.json() as { challengeId?: string; error?: string; code?: string };
      if (!response.ok || !data.challengeId) {
        if (data.code?.startsWith('TURNSTILE_') && data.code !== 'TURNSTILE_SECRET_MISSING' && data.code !== 'TURNSTILE_SECRET_INVALID' && data.code !== 'TURNSTILE_TOKEN_MISSING') {
          setTurnstileToken('');
          setTurnstileRefresh((value) => value + 1);
        }
        throw new Error(data.error || 'Код илгээхэд алдаа гарлаа.');
      }
      setChallengeId(data.challengeId);
      setStep('otp');
    } catch (err) { setError(err instanceof Error ? err.message : 'Сүлжээний алдаа гарлаа.'); }
    finally { setBusy(false); }
  };

  const verifyCode = async () => {
    setError('');
    if (!/^\d{6}$/.test(code)) return setError('6 оронтой кодоо оруулна уу.');
    setBusy(true);
    try {
      const response = await fetch('/api/public/otp/verify', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ challengeId, code }) });
      const data = await response.json() as { booking?: { id: string; status?: string }; error?: string };
      if (!response.ok || !data.booking) throw new Error(data.error || 'Код баталгаажсангүй.');
      setBookingId(data.booking.id);
      setBookingStatus(data.booking.status ?? 'confirmed');
      const bookedCacheKey = `${clinic.slug}|${bookingResourceId}|${service.id}|${date}`;
      const cachedDay = SLOT_CACHE.get(bookedCacheKey);
      const remainingSlots = (cachedDay?.slots ?? slots).filter((slot) => slot !== selectedTime);
      SLOT_CACHE.set(bookedCacheKey, { slots: remainingSlots, savedAt: Date.now() });
      setSlotsByDate((previous) => ({ ...previous, [date]: (previous[date] ?? []).filter((slot) => slot !== selectedTime) }));
      const monthCacheKey = `${clinic.slug}|${bookingResourceId}|${service.id}|${month}`;
      const monthCache = MONTH_SLOT_CACHE.get(monthCacheKey);
      if (monthCache) MONTH_SLOT_CACHE.set(monthCacheKey, { slotsByDate: { ...monthCache.slotsByDate, [date]: remainingSlots }, savedAt: Date.now() });
      setStep('success');
    } catch (err) { setError(err instanceof Error ? err.message : 'Сүлжээний алдаа гарлаа.'); }
    finally { setBusy(false); }
  };

  return <div className="modal-backdrop dt-booking-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}>
    <section className="booking-modal modal-panel dt-booking-modal-v2" role="dialog" aria-modal="true" aria-labelledby="dt-booking-title">
      <button className="modal-close" onClick={onClose} aria-label="Хаах"><X /></button>
      <BookingProgress step={step} />
      {step === 'details' && <>
        <div className="booking-modal-heading dt-booking-heading-v2"><div className="booking-modal-icon"><CalendarDays /></div><div><div className="section-kicker">ЦАГ ЗАХИАЛАХ</div><h2 id="dt-booking-title">Өдөр, цагаа сонгоно уу</h2><p>{clinic.name} · {doctor ? fullName(doctor) : 'Үйлчилгээний нэрээр цаг захиалах'}</p></div></div>
        <div className="booking-modal-workspace">
          <div className="booking-calendar-column">
            <div className="booking-surface-card">
              <div className="booking-month-header"><label className="field-label">Боломжтой өдрүүд <span>{mongoliaMonth(`${month}-01`)}</span></label><div className="booking-week-controls"><button type="button" aria-label="Өмнөх сар" disabled={month <= localToday().slice(0, 7)} onClick={() => shiftMonth(-1)}><ArrowLeft size={15} /></button><button type="button" aria-label="Дараагийн сар" onClick={() => shiftMonth(1)}><ArrowRight size={15} /></button></div></div>
              <div className="booking-month-grid booking-month-weekdays">{['ДАВ','МЯГ','ЛХА','ПҮР','БАА','БЯМ','НЯМ'].map((name) => <span key={name}>{name}</span>)}</div>
              <div className="booking-month-grid">{monthDays.map((day, index) => {
                if (!day) return <span className="booking-month-empty" key={`empty-${index}`} />;
                const available = slotsByDate[day] ?? [];
                const isPast = day < localToday();
                const isAvailable = available.length > 0 && !isPast;
                return <button type="button" key={day} className={`booking-month-day ${isAvailable ? 'available' : 'unavailable'} ${date === day ? 'active' : ''} ${isPast ? 'past' : ''}`} disabled={!isAvailable || weekLoading} aria-pressed={date === day} onClick={() => { setDate(day); setSelectedTime(''); }}><strong>{Number(day.slice(-2))}</strong><small>{weekLoading ? '…' : isAvailable ? `${available.length} сул` : '—'}</small></button>;
              })}</div>
              <div className="booking-month-legend"><span><i className="available-dot" /> Сул өдөр</span><span><i className="unavailable-dot" /> Сул цаггүй</span>{weekLoading && <span className="booking-month-loading">Шалгаж байна…</span>}</div>
            </div>
            <div className="booking-surface-card booking-times-card">
              <div className="dt-booking-time-heading"><div><span className="section-kicker">ЦАГИЙН СОНГОЛТ</span><h3>{prettyDate(date)}</h3></div><span className="dt-time-count">{slots.length} сул цаг</span></div>
              {slots.length ? <div className="time-grid">{slots.map((time) => <button type="button" key={time} className={selectedTime === time ? 'selected' : ''} aria-pressed={selectedTime === time} onClick={() => setSelectedTime(time)}>{time}</button>)}</div> : <div className="no-slots">{weekLoading ? 'Сул цагийг шалгаж байна...' : 'Энэ өдөр сул цаг алга. Ногооноор тэмдэглэсэн өдрөөс сонгоно уу.'}</div>}
            </div>
          </div>
          <aside className="booking-summary-column">
            <div className="booking-summary-card">
              <div className="dt-summary-heading"><span className="dt-summary-icon"><CalendarCheck size={18} /></span><div><strong>Таны захиалга</strong><small>Мэдээллээ шалгана уу</small></div></div>
              <div className="selected-service"><div><strong>{service.name}</strong><span><Clock3 size={13} /> {service.duration_minutes} минут</span></div><b>{fmtPrice(service.price_mnt)}</b></div>
              <div className="dt-summary-list"><div><span>Эмнэлэг</span><strong>{clinic.name}</strong></div>{doctor && <div><span>Эмч</span><strong>{fullName(doctor)}</strong></div>}<div><span>Огноо</span><strong>{prettyDate(date)}</strong></div><div><span>Сонгосон цаг</span><strong className={selectedTime ? 'dt-summary-time-selected' : ''}>{selectedTime || 'Цаг сонгоно уу'}</strong></div></div>
            </div>
            <div className="booking-patient-card">
              <div className="dt-patient-heading"><UserRound size={17} /><strong>Үйлчлүүлэгчийн мэдээлэл</strong></div>
              <div className="form-two-col dt-form-v2"><div><label className="field-label" htmlFor="dt-patient-name">Овог, нэр</label><input id="dt-patient-name" className="form-input" autoComplete="name" placeholder="Жишээ: Бат Болд" value={patientName} onChange={(event) => setPatientName(event.target.value)} /></div><div><label className="field-label" htmlFor="dt-patient-phone">Гар утас</label><input id="dt-patient-phone" className="form-input" inputMode="numeric" autoComplete="tel-national" maxLength={8} placeholder="99112233" value={phone} onChange={(event) => setPhone(event.target.value.replace(/\D/g, '').slice(0, 8))} /></div></div>
              <div className="privacy-hint"><ShieldCheck size={16} /> Таны дугаарт 6 оронтой нэг удаагийн код илгээнэ.</div>
              {turnstileMissingOnProduction ? <div className="error-message">Аюулгүй байдлын шалгалтын Site Key тохируулаагүй байна. Системийн супер админ → Вэбийн өнгө төрх → Turnstile хамгаалалт хэсэгт нийтийн Site Key оруулна уу.</div> : turnstileSiteKey ? <TurnstileWidget key={turnstileRefresh} siteKey={turnstileSiteKey} onToken={setTurnstileToken} onError={setError} /> : null}
              {error && <div className="error-message">{error}</div>}
              <button className="primary-button full dt-booking-submit" disabled={busy || !hasBookingResource || !selectedTime || turnstileMissingOnProduction || Boolean(turnstileSiteKey && !turnstileToken)} onClick={() => void requestCode()}>{busy ? <LoaderCircle className="spin" /> : 'Баталгаажуулах код авах'} <ArrowRight size={17} /></button>
              <p className="dt-booking-safe-note"><ShieldCheck size={13} /> Мэдээлэл тань хамгаалагдсан байдлаар дамжина.</p>
            </div>
          </aside>
        </div>
      </>}
      {step === 'otp' && <div className="dt-otp-step-v2">
        <button className="back-link" onClick={() => { setError(''); setStep('details'); }}><ArrowLeft size={15} /> Захиалга руу буцах</button>
        <div className="otp-illustration"><div><Phone size={29} /></div><span className="otp-check"><Check size={13} /></span></div>
        <div className="otp-title"><div className="section-kicker">УТАС БАТАЛГААЖУУЛАХ</div><h2 id="dt-booking-title">Кодоо оруулна уу</h2><p>{phone} дугаарт 6 оронтой баталгаажуулах код илгээлээ.</p></div>
        <div className="dt-otp-appointment-summary"><span>{clinic.name}</span><strong>{service.name}</strong><small>{date} · {selectedTime}</small></div>
        <input className="otp-input" inputMode="numeric" autoComplete="one-time-code" aria-label="6 оронтой баталгаажуулах код" maxLength={6} placeholder="— — — — — —" value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))} />
        <div className="otp-expiry"><Clock3 size={14} /> Код 5 минут хүчинтэй.</div>
        {error && <div className="error-message">{error}</div>}
        <button className="primary-button full" disabled={busy || code.length !== 6} onClick={() => void verifyCode()}>{busy ? <LoaderCircle className="spin" /> : 'Код баталгаажуулах'} <ArrowRight size={17} /></button>
        <p className="otp-small-note">Код ирээгүй юу? Утасны дугаараа шалгаад дахин оролдоно уу.</p>
      </div>}
      {step === 'success' && <div className="success-panel dt-success-panel-v2">
        <div className="success-icon"><Check size={34} /></div>
        <div className="section-kicker">DRTIME · DIGITAL APPOINTMENT PASS</div>
        <h2 id="dt-booking-title">{bookingStatus === 'pending' ? 'Таны хүсэлт бүртгэгдлээ!' : 'Таны цаг баталгаажлаа!'}</h2>
        <p>{bookingStatus === 'pending' ? 'Эмнэлэг захиалгыг шалгаж баталгаажуулна. Баталгаажсан тухай мэдээлэл таны утсанд очно.' : 'Үйлчилгээний нэр, огноо болон цагийн мэдээлэл амжилттай бүртгэгдлээ.'}</p>
        <div className="dt-appointment-pass">
          <div className="dt-pass-main"><div className="dt-pass-brand"><img src="/drtime-logo.png" alt="DrTime" /><span><b>DRTIME</b><small>ЦАГ ЗАХИАЛГЫН ТАЛОН</small></span></div><div className="dt-pass-code-label">ЗАХИАЛГЫН ДУГААР</div><strong className="dt-pass-code">{bookingReference}</strong><div className="dt-pass-info"><div><span>Эмнэлэг</span><b>{clinic.name}</b></div><div><span>Үйлчилгээ</span><b>{service.name}</b></div>{doctor && <div><span>Эмч</span><b>{fullName(doctor)}</b></div>}<div><span>Огноо, цаг</span><b>{date} · {selectedTime}</b></div><div><span>Хугацаа</span><b>{service.duration_minutes} минут</b></div></div></div>
          <div className="dt-pass-qr-wrap"><QrCode matrix={qrMatrix} /><span>Захиалгын лавлах код</span></div>
        </div>
        <div className="dt-pass-actions"><button type="button" className="primary-button" onClick={addToCalendar}><CalendarCheck size={16} /> Календарьт нэмэх</button><a className="dt-pass-map-link" href={clinicMapUrl} target="_blank" rel="noopener noreferrer"><MapPin size={16} /> Байршил харах</a></div>
        <button className="primary-button full dt-pass-close" onClick={onClose}>Дуусгах <Check size={17} /></button>
      </div>}
    </section>
  </div>;
}

function BookingProgress({ step }: { step: BookingStep }) {
  const active = step === 'details' ? 2 : step === 'otp' ? 3 : 4;
  const items = [{ number: '01', title: 'Эмнэлэг, үйлчилгээ' }, { number: '02', title: 'Өдөр, цаг' }, { number: '03', title: 'Баталгаажуулалт' }];
  return <div className="dt-booking-progress" aria-label="Захиалгын явц">
    {items.map((item, index) => {
      const state = active > index + 1 ? 'done' : active === index + 1 ? 'current' : '';
      return <div className={`dt-progress-item ${state}`} key={item.number}><span>{state === 'done' ? <Check size={13} /> : item.number}</span><b>{item.title}</b></div>;
    })}
  </div>;
}

function QrCode({ matrix }: { matrix: boolean[][] }) {
  if (!matrix.length) return null;
  const quietZone = 4;
  const dimension = matrix.length + quietZone * 2;
  return <svg className="dt-qr-code" viewBox={`0 0 ${dimension} ${dimension}`} role="img" aria-label="Захиалгын дугаарын QR код" shapeRendering="crispEdges">
    <rect width={dimension} height={dimension} fill="#ffffff" />
    {matrix.flatMap((row, y) => row.map((dark, x) => dark ? <rect key={`${x}-${y}`} x={x + quietZone} y={y + quietZone} width="1" height="1" fill="#0f172a" /> : null))}
  </svg>;
}



type CustomerBooking = {
  id: string; patientName: string; startsAt: string; endsAt: string; status: string;
  cancellationReason?: string | null; clinicName: string; clinicSlug: string; clinicAddress: string;
  doctorId: string; doctorSurname: string; doctorGivenName: string; serviceId: string;
  serviceName: string; durationMinutes: number;
};

type BookingLookupStep = 'phone' | 'otp' | 'bookings';

function formatVisitCountdown(value: string, now: number): string {
  const target = new Date(`${value}+08:00`).getTime();
  if (!Number.isFinite(target)) return 'Огноог шалгана уу';
  const remaining = Math.max(0, target - now);
  if (remaining < 60_000) return 'Удахгүй эхэлнэ';
  const days = Math.floor(remaining / 86_400_000);
  const hours = Math.floor((remaining % 86_400_000) / 3_600_000);
  const minutes = Math.floor((remaining % 3_600_000) / 60_000);
  if (days > 0) return `${days} өдөр ${hours} цаг үлдлээ`;
  if (hours > 0) return `${hours} цаг ${minutes} мин үлдлээ`;
  return `${minutes} минут үлдлээ`;
}

function formatBookingDate(value: string): string {
  const date = new Date(`${value}+08:00`);
  if (Number.isNaN(date.getTime())) return value.replace('T', ' ').slice(0, 16);
  return new Intl.DateTimeFormat('mn-MN', {
    year: 'numeric', month: 'long', day: 'numeric', weekday: 'long', hour: '2-digit', minute: '2-digit',
    timeZone: 'Asia/Ulaanbaatar',
  }).format(date);
}

function BookingLookupModal({ siteKey, onClose }: { siteKey?: string; onClose: () => void }) {
  const [step, setStep] = useState<BookingLookupStep>('phone');
  const [phone, setPhone] = useState('');
  const [maskedPhone, setMaskedPhone] = useState('');
  const [challengeId, setChallengeId] = useState('');
  const [code, setCode] = useState('');
  const [accessToken, setAccessToken] = useState('');
  const [bookings, setBookings] = useState<CustomerBooking[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [turnstileToken, setTurnstileToken] = useState('');
  const [turnstileRefresh, setTurnstileRefresh] = useState(0);
  const [rescheduleId, setRescheduleId] = useState('');
  const [rescheduleDate, setRescheduleDate] = useState(localToday());
  const [availableSlots, setAvailableSlots] = useState<string[]>([]);
  const [selectedSlot, setSelectedSlot] = useState('');
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [clockNow, setClockNow] = useState(Date.now());
  const environmentSiteKey = (import.meta.env.VITE_TURNSTILE_SITE_KEY as string | undefined)?.trim() ?? '';
  const configuredTurnstileKey = (siteKey || environmentSiteKey).trim();
  const turnstileSiteKey = configuredTurnstileKey && !configuredTurnstileKey.startsWith('PASTE_') ? configuredTurnstileKey : '';
  const turnstileMissingOnProduction = import.meta.env.PROD && !turnstileSiteKey;

  useEffect(() => {
    if (step !== 'bookings') return;
    const interval = window.setInterval(() => setClockNow(Date.now()), 30_000);
    return () => window.clearInterval(interval);
  }, [step]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => { if (event.key === 'Escape' && !busy) onClose(); };
    document.addEventListener('keydown', handleKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', handleKeyDown); document.body.style.overflow = previousOverflow; };
  }, [busy, onClose]);

  const requestCode = async () => {
    setBusy(true); setError('');
    try {
      const response = await fetch('/api/public/booking-lookup/request', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone, turnstileToken }),
      });
      const data = await response.json() as { challengeId?: string; maskedPhone?: string; error?: string };
      if (!response.ok || !data.challengeId) throw new Error(data.error || 'Баталгаажуулах код илгээж чадсангүй.');
      setChallengeId(data.challengeId); setMaskedPhone(data.maskedPhone ?? phone); setTurnstileToken(''); setCode(''); setStep('otp');
    } catch (err) { setError(err instanceof Error ? err.message : 'Сүлжээний алдаа гарлаа.'); setTurnstileRefresh((value) => value + 1); }
    finally { setBusy(false); }
  };

  const verifyCode = async () => {
    setBusy(true); setError('');
    try {
      const response = await fetch('/api/public/booking-lookup/verify', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ challengeId, code }),
      });
      const data = await response.json() as { token?: string; bookings?: CustomerBooking[]; error?: string };
      if (!response.ok || !data.token) throw new Error(data.error || 'Код баталгаажсангүй.');
      setAccessToken(data.token); setBookings(data.bookings ?? []); setStep('bookings'); setCode('');
    } catch (err) { setError(err instanceof Error ? err.message : 'Сүлжээний алдаа гарлаа.'); }
    finally { setBusy(false); }
  };

  const refreshBookings = async () => {
    if (!accessToken) return;
    setBusy(true); setError('');
    try {
      const response = await fetch('/api/public/booking-lookup/bookings', { headers: { Authorization: `Bearer ${accessToken}` } });
      const data = await response.json() as { bookings?: CustomerBooking[]; error?: string };
      if (!response.ok) throw new Error(data.error || 'Захиалгын мэдээлэл авахад алдаа гарлаа.');
      setBookings(data.bookings ?? []);
    } catch (err) { setError(err instanceof Error ? err.message : 'Сүлжээний алдаа гарлаа.'); }
    finally { setBusy(false); }
  };

  const cancelBooking = async (booking: CustomerBooking) => {
    if (!window.confirm(`${booking.clinicName} · ${booking.serviceName}\n${formatBookingDate(booking.startsAt)}\n\nЭнэ цагийг цуцлах уу?`)) return;
    setBusy(true); setError('');
    try {
      const response = await fetch(`/api/public/booking-lookup/bookings/${booking.id}/cancel`, {
        method: 'POST', headers: { Authorization: `Bearer ${accessToken}` },
      });
      const data = await response.json() as { bookings?: CustomerBooking[]; error?: string };
      if (!response.ok) throw new Error(data.error || 'Цаг цуцалж чадсангүй.');
      setBookings(data.bookings ?? []); setRescheduleId('');
    } catch (err) { setError(err instanceof Error ? err.message : 'Сүлжээний алдаа гарлаа.'); }
    finally { setBusy(false); }
  };

  const openReschedule = (booking: CustomerBooking) => {
    setRescheduleId(booking.id); setRescheduleDate(localToday()); setAvailableSlots([]); setSelectedSlot(''); setError('');
  };

  const loadRescheduleSlots = async (booking: CustomerBooking) => {
    setSlotsLoading(true); setError(''); setSelectedSlot('');
    try {
      const params = new URLSearchParams({ clinic: booking.clinicSlug, doctor: booking.doctorId, service: booking.serviceId, date: rescheduleDate });
      const response = await fetch(`/api/public/slots?${params.toString()}`);
      const data = await response.json() as { slots?: string[]; error?: string };
      if (!response.ok) throw new Error(data.error || 'Сул цаг шалгаж чадсангүй.');
      setAvailableSlots(data.slots ?? []);
    } catch (err) { setAvailableSlots([]); setError(err instanceof Error ? err.message : 'Сүлжээний алдаа гарлаа.'); }
    finally { setSlotsLoading(false); }
  };

  const rescheduleBooking = async (booking: CustomerBooking) => {
    if (!selectedSlot) return;
    setBusy(true); setError('');
    try {
      const startsAt = `${rescheduleDate}T${selectedSlot}:00`;
      const response = await fetch(`/api/public/booking-lookup/bookings/${booking.id}/reschedule`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
        body: JSON.stringify({ startsAt }),
      });
      const data = await response.json() as { bookings?: CustomerBooking[]; error?: string };
      if (!response.ok) throw new Error(data.error || 'Цаг шилжүүлж чадсангүй.');
      setBookings(data.bookings ?? []); setRescheduleId(''); setAvailableSlots([]); setSelectedSlot('');
    } catch (err) { setError(err instanceof Error ? err.message : 'Сүлжээний алдаа гарлаа.'); }
    finally { setBusy(false); }
  };

  const canManage = (booking: CustomerBooking) => ['pending', 'confirmed'].includes(booking.status) && new Date(`${booking.startsAt}+08:00`).getTime() > clockNow;
  const upcomingBooking = useMemo(() => bookings.filter((booking) => ['pending', 'confirmed'].includes(booking.status) && new Date(`${booking.startsAt}+08:00`).getTime() > clockNow).sort((a, b) => new Date(`${a.startsAt}+08:00`).getTime() - new Date(`${b.startsAt}+08:00`).getTime())[0] ?? null, [bookings, clockNow]);
  const statusLabel: Record<string, string> = { pending: 'Баталгаажих хүлээлттэй', confirmed: 'Баталгаажсан', arrived: 'Эмнэлэгт ирсэн', completed: 'Үзлэг дууссан', cancelled: 'Цуцлагдсан', no_show: 'Ирээгүй' };

  return <div className="booking-lookup-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}>
    <section className="booking-lookup-modal" role="dialog" aria-modal="true" aria-labelledby="booking-lookup-title">
      <button className="booking-lookup-close" type="button" onClick={onClose} disabled={busy} aria-label="Хаах"><X size={19} /></button>
      <div className="booking-lookup-header">
        <span className="booking-lookup-modal-icon"><CalendarSearch size={26} /></span>
        <div><span className="section-kicker">DRTIME · ЗАХИАЛГЫН УДИРДЛАГА</span><h2 id="booking-lookup-title">Бүртгэлтэй цаг хайх</h2><p>Өөрийн нэр дээр бүртгэлтэй цагийг харах, цуцлах эсвэл шилжүүлэх.</p></div>
      </div>

      {step === 'phone' && <div className="booking-lookup-body">
        <div className="booking-lookup-explainer"><ShieldCheck size={18} /><span>Захиалга хийхдээ ашигласан утасны дугаараа оруулна уу. Таны дугаарт нэг удаагийн баталгаажуулах код илгээнэ.</span></div>
        <label className="field-label" htmlFor="booking-lookup-phone">Гар утасны дугаар</label>
        <div className="booking-lookup-phone-input"><span>+976</span><input id="booking-lookup-phone" inputMode="numeric" autoComplete="tel-national" maxLength={8} placeholder="99112233" value={phone} onChange={(event) => setPhone(event.target.value.replace(/\D/g, '').slice(0, 8))} /></div>
        {turnstileMissingOnProduction ? <div className="error-message">Site Key тохируулаагүй байна. Системийн супер админ → Вэбийн өнгө төрх → Turnstile хамгаалалт хэсэгт Site Key оруулна уу.</div> : turnstileSiteKey ? <TurnstileWidget key={turnstileRefresh} siteKey={turnstileSiteKey} onToken={setTurnstileToken} onError={setError} /> : null}
        {error && <div className="error-message">{error}</div>}
        <button className="primary-button full" type="button" disabled={busy || phone.length !== 8 || turnstileMissingOnProduction || Boolean(turnstileSiteKey && !turnstileToken)} onClick={() => void requestCode()}>{busy ? <LoaderCircle className="spin" /> : <>Баталгаажуулах код авах <ArrowRight size={17} /></>}</button>
        <p className="booking-lookup-footnote">Таны захиалгын мэдээлэл зөвхөн утасны дугаар баталгаажсаны дараа харагдана.</p>
      </div>}

      {step === 'otp' && <div className="booking-lookup-body">
        <button className="back-link" type="button" onClick={() => { setStep('phone'); setError(''); setTurnstileToken(''); }}><ArrowLeft size={15} /> Дугаар солих</button>
        <div className="otp-illustration"><div><Phone size={29} /></div><span className="otp-check"><Check size={13} /></span></div>
        <div className="otp-title"><div className="section-kicker">УТАС БАТАЛГААЖУУЛАХ</div><h2>Кодоо оруулна уу</h2><p>{maskedPhone} дугаарт 6 оронтой баталгаажуулах код илгээлээ.</p></div>
        <input className="otp-input" inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="— — — — — —" value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))} />
        <div className="otp-expiry"><Clock3 size={14} /> Код 5 минут хүчинтэй.</div>
        {error && <div className="error-message">{error}</div>}
        <button className="primary-button full" type="button" disabled={busy || code.length !== 6} onClick={() => void verifyCode()}>{busy ? <LoaderCircle className="spin" /> : <>Код баталгаажуулах <ArrowRight size={17} /></>}</button>
        <p className="otp-small-note">Код ирээгүй бол буцаж утасны дугаараа шалгана уу.</p>
      </div>}

      {step === 'bookings' && <div className="booking-lookup-body booking-lookup-results">
        <div className="booking-lookup-results-head"><div><span className="section-kicker">ТАНЫ БҮРТГЭЛ</span><strong>{bookings.length} захиалга олдлоо</strong></div><button type="button" className="booking-lookup-refresh" onClick={() => void refreshBookings()} disabled={busy}><RefreshCw size={15} /> Шинэчлэх</button></div>
        {upcomingBooking && <section className="dt-next-visit-card" aria-label="Дараагийн захиалга"><div className="dt-next-visit-top"><span><CalendarCheck size={15} /> ДАРААГИЙН ҮЗЛЭГ</span><strong>{formatVisitCountdown(upcomingBooking.startsAt, clockNow)}</strong></div><h3>{upcomingBooking.clinicName}</h3><p>{upcomingBooking.serviceName}{upcomingBooking.doctorGivenName ? ` · ${upcomingBooking.doctorSurname ? `${upcomingBooking.doctorSurname[0]}. ` : ''}${upcomingBooking.doctorGivenName} эмч` : ''}</p><div className="dt-next-visit-meta"><span><CalendarDays size={14} /> {formatBookingDate(upcomingBooking.startsAt)}</span><span><MapPin size={14} /> {upcomingBooking.clinicAddress || 'Байршил эмнэлгийн профайлд'}</span></div></section>}
        {error && <div className="error-message">{error}</div>}
        {!bookings.length ? <div className="booking-lookup-empty"><CalendarDays size={30} /><strong>Бүртгэлтэй цаг олдсонгүй</strong><span>Энэ утасны дугаартай холбогдсон захиалга одоогоор алга байна.</span></div> : <><div className="dt-visit-history-heading"><Activity size={16} /> Захиалгын түүх</div><div className="booking-lookup-list">{bookings.map((booking) => {
          const actionable = canManage(booking);
          const isUpcoming = ['pending', 'confirmed'].includes(booking.status) && new Date(`${booking.startsAt}+08:00`).getTime() > clockNow;
          return <article className={`booking-lookup-card ${isUpcoming ? 'dt-upcoming-booking-card' : 'dt-history-booking-card'}`} key={booking.id}>
            <div className="booking-lookup-card-top"><span className={`booking-lookup-status status-${booking.status}`}>{statusLabel[booking.status] ?? booking.status}</span><small>№ {booking.id.slice(0, 8).toUpperCase()}</small></div>
            <h3>{booking.clinicName}</h3><p className="booking-lookup-doctor">{booking.doctorGivenName ? `${booking.doctorSurname ? `${booking.doctorSurname[0]}. ` : ''}${booking.doctorGivenName} эмч` : 'Үйлчилгээний цаг'} · {booking.serviceName}</p>
            <div className="booking-lookup-patient"><UserRound size={14} /><span>Захиалсан нэр: <strong>{booking.patientName}</strong></span></div>
            <div className="booking-lookup-date"><CalendarDays size={17} /><strong>{formatBookingDate(booking.startsAt)}</strong></div>
            {booking.clinicAddress && <div className="booking-lookup-address"><MapPin size={14} />{booking.clinicAddress}</div>}
            {actionable && <div className="booking-lookup-actions"><button type="button" className="booking-action-reschedule" disabled={busy} onClick={() => rescheduleId === booking.id ? setRescheduleId('') : openReschedule(booking)}><RefreshCw size={15} /> Цаг шилжүүлэх</button><button type="button" className="booking-action-cancel" disabled={busy} onClick={() => void cancelBooking(booking)}><Ban size={15} /> Цуцлах</button></div>}
            {rescheduleId === booking.id && <div className="booking-reschedule-panel">
              <strong>Шинэ өдөр, цаг сонгох</strong>
              <div className="booking-reschedule-date-row"><input type="date" min={localToday()} value={rescheduleDate} onChange={(event) => { setRescheduleDate(event.target.value); setAvailableSlots([]); setSelectedSlot(''); }} /><button type="button" onClick={() => void loadRescheduleSlots(booking)} disabled={slotsLoading || busy || !rescheduleDate}>{slotsLoading ? <LoaderCircle className="spin" size={15} /> : <Search size={15} />} Сул цаг шалгах</button></div>
              {availableSlots.length > 0 ? <div className="booking-reschedule-slots">{availableSlots.map((slot) => <button type="button" key={slot} className={selectedSlot === slot ? 'selected' : ''} onClick={() => setSelectedSlot(slot)}>{slot}</button>)}</div> : <p className="booking-reschedule-hint">{slotsLoading ? 'Сул цаг шалгаж байна…' : 'Өдөр сонгоод сул цагийг шалгана уу.'}</p>}
              <div className="booking-reschedule-footer"><button type="button" className="booking-reschedule-cancel" onClick={() => { setRescheduleId(''); setError(''); }}>Болих</button><button type="button" className="primary-button" disabled={busy || !selectedSlot} onClick={() => void rescheduleBooking(booking)}>{busy ? <LoaderCircle className="spin" /> : 'Шилжүүлэх'}</button></div>
            </div>}
          </article>;
        })}</div></>}
        <div className="booking-lookup-session-note"><ShieldCheck size={15} /> Баталгаажуулалт 20 минутын дараа дуусна. Цонхыг хаавал дахин код авах шаардлагатай.</div>
      </div>}
      <div className="booking-lookup-bottom"><button type="button" onClick={onClose} disabled={busy}>Хаах</button></div>
    </section>
  </div>;
}


function TurnstileWidget({ siteKey, onToken, onError }: { siteKey: string; onToken: (token: string) => void; onError: (message: string) => void }) {
  const containerRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!siteKey || !containerRef.current) return;
    let widgetId: string | undefined;
    let disposed = false;
    const renderWidget = () => {
      if (disposed || !containerRef.current || !window.turnstile || widgetId) return;
      widgetId = window.turnstile.render(containerRef.current, {
        sitekey: siteKey,
        callback: (token) => { onError(''); onToken(token); },
        'expired-callback': () => { onToken(''); onError('Аюулгүй байдлын шалгалтын хугацаа дууссан байна. Дахин баталгаажуулна уу.'); },
        'error-callback': (errorCode) => { onToken(''); onError(`Cloudflare-ийн аюулгүй байдлын widget алдаа өглөө${errorCode ? ` (${errorCode})` : ''}. Site Key болон зөвшөөрсөн домэйныг шалгана уу.`); },
        'timeout-callback': () => { onToken(''); onError('Cloudflare-ийн шалгалт хугацаандаа дууссангүй. Дахин оролдоно уу.'); },
      });
    };
    const existing = document.getElementById('gobimed-turnstile-script') as HTMLScriptElement | null;
    if (window.turnstile) renderWidget();
    else if (existing) {
      existing.addEventListener('load', renderWidget, { once: true });
      existing.addEventListener('error', () => onError('Cloudflare-ийн аюулгүй байдлын скрипт ачаалж чадсангүй. Интернэт эсвэл browser-ийн хамгаалалтын тохиргоог шалгана уу.'), { once: true });
    }
    else {
      const script = document.createElement('script');
      script.id = 'gobimed-turnstile-script';
      script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
      script.async = true;
      script.defer = true;
      script.addEventListener('load', renderWidget, { once: true });
      script.addEventListener('error', () => onError('Cloudflare-ийн аюулгүй байдлын скрипт ачаалж чадсангүй. Интернэт эсвэл browser-ийн хамгаалалтын тохиргоог шалгана уу.'), { once: true });
      document.head.appendChild(script);
    }
    return () => {
      disposed = true;
      if (widgetId && window.turnstile?.remove) window.turnstile.remove(widgetId);
    };
  }, [siteKey, onToken, onError]);
  return <div className="turnstile-wrapper"><div ref={containerRef} /></div>;
}

export default App;
