import { useCallback, useEffect, useMemo, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import {
  Activity, ArrowLeft, Bell, Building2, CalendarClock, CalendarDays, Check, CheckCircle2,
  ClipboardList, Clock3, FileText, HeartPulse, History, LayoutDashboard, LogOut,
  Printer, RefreshCw, Settings, ShieldCheck, Stethoscope, UserRound,
  Users, X, Eye, EyeOff, Save, AlertCircle, Phone, BriefcaseMedical, Palette, Tags, Upload, Link2,
  BookOpen, CircleUserRound, Send, Search,
} from 'lucide-react';
import './admin.css';

type Role = 'super_admin' | 'clinic_admin' | 'doctor' | 'nurse';
type ClinicCategory = { id: string; name: string; sort_order: number; is_active: number };
type AuthUser = { id: string; clinicId: string | null; clinicIds?: string[]; phone: string; phoneVerifiedAt: string | null; fullName: string; role: Role };
type Clinic = {
  id: string; slug: string; name: string; category: string; short_description: string;
  description: string; address: string; phone: string; logo_url?: string | null; cover_url?: string | null;
  theme_primary: string; theme_secondary?: string; google_maps_url?: string | null; facebook_url?: string | null; is_published: number;
};
type Staff = {
  id: string; clinic_id: string; clinic_name?: string; phone: string; full_name: string;
  role: Role; is_active: number; phone_verified_at?: string | null; doctor_id?: string | null; surname?: string; given_name?: string;
  specialty?: string; title?: string; experience_years?: number; bio?: string; photo_url?: string | null;
};
type Service = { id: string; clinic_id: string; clinic_name?: string; doctor_id: string | null; booking_resource_id?: string | null; name: string; description: string; duration_minutes: number; price_mnt: number; is_active: number; given_name?: string; surname?: string };
type Schedule = { weekday: number; start_time: string; end_time: string; break_start: string; break_end: string; slot_minutes: number; is_active: boolean };
type Booking = {
  id: string; clinic_id: string; clinic_name: string; doctor_id: string; patient_name: string; patient_phone: string;
  starts_at: string; ends_at: string; status: string; service_name: string; price_mnt: number; cancellation_reason?: string | null; cancelled_at?: string | null;
  doctor_surname: string; doctor_given_name: string;
};
type Overview = { clinics: number; doctors: number; staff: number; todayBookings: number; upcomingBookings: number; completedBookings: number; failedNotifications: number };
type Notification = { id: string; clinic_id: string; clinic_name: string; booking_id: string | null; recipient_phone: string; template: string; status: string; error_code: string | null; created_at: string; sent_at: string | null; retry_count: number };
type DoctorSmsPreferences = { booking_alerts: number; cancellation_alerts: number; reschedule_alerts: number; daily_summary: number };
type AuditEntry = { id: string; clinic_id: string | null; clinic_name: string | null; action: string; entity_type: string; entity_id: string | null; metadata_json: string; created_at: string; actor_name: string };
type NotePayload = Record<string, string>;
type ClinicalFormField = { id: string; label: string; type: 'text' | 'textarea' | 'number' | 'date' | 'select' | 'checkbox'; group: string; required: boolean; options: string[]; placeholder: string; helpText: string; maxLength: number };
type ClinicalFormTemplate = { id: string; clinic_id: string; title: string; specialty: string; description: string; fields: ClinicalFormField[]; is_default: number; is_active: number; updated_at: string };
type ClinicalFormDraft = { title: string; specialty: string; description: string; is_default: boolean; fields: ClinicalFormField[] };
type ProfileForm = { fullName: string; phone: string; surname: string; givenName: string; specialty: string; title: string; experienceYears: number; bio: string; photoUrl: string; currentPassword: string; newPassword: string; confirmPassword: string };
type RxMedicine = { medicineId: string; trade_name: string; inn: string; strength: string; dosage_form: string; package_description: string; manufacturer: string; instruction: string };
type RxDraft = { patientName: string; registerNo: string; age: string; sex: string; diagnosis: string; medicines: RxMedicine[] };
type RxPrescriber = { clinicName: string; clinicPhone: string; doctorName: string; doctorTitle: string; doctorPhone: string };
type RxListItem = { id: string; status: 'draft' | 'issued'; prescriptionDate: string; expiresOn: string; issuedAt: string | null; createdAt: string; patientName: string; medicinesCount: number };
type RxRecord = { id: string; status: 'draft' | 'issued'; prescriptionDate: string; expiresOn: string; issuedAt: string | null; patientName: string; registerNo: string; age: number; sex: string; diagnosis: string; medicines: RxMedicine[] };
type MedicineOption = { id: string; external_id: string | null; trade_name: string; inn: string; strength: string; dosage_form: string; package_description: string; manufacturer: string; country: string; registration_no: string };
const emptyRxDraft = (): RxDraft => ({ patientName: '', registerNo: '', age: '', sex: '', diagnosis: '', medicines: [] });
const emptyProfileForm = (): ProfileForm => ({ fullName: '', phone: '', surname: '', givenName: '', specialty: '', title: 'Их эмч', experienceYears: 0, bio: '', photoUrl: '', currentPassword: '', newPassword: '', confirmPassword: '' });
const newClinicalField = (): ClinicalFormField => ({ id: `field_${Math.random().toString(36).slice(2, 8)}`, label: 'Шинэ талбар', type: 'textarea', group: 'Нэмэлт мэдээлэл', required: false, options: [], placeholder: '', helpText: '', maxLength: 3000 });
const emptyClinicalForm = (): ClinicalFormDraft => ({ title: '', specialty: '', description: '', is_default: true, fields: [] });

const dayNames = ['Ням', 'Даваа', 'Мягмар', 'Лхагва', 'Пүрэв', 'Баасан', 'Бямба'];
const todayMongolia = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ulaanbaatar', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const currentScheduleMonth = () => todayMongolia().slice(0, 7);
const shiftScheduleMonth = (month: string, offset: number) => { const [year, monthNumber] = month.split('-').map(Number); return new Date(Date.UTC(year, monthNumber - 1 + offset, 1)).toISOString().slice(0, 7); };
const addIsoDays = (date: string, days: number) => { const value = new Date(`${date}T12:00:00Z`); value.setUTCDate(value.getUTCDate() + days); return value.toISOString().slice(0, 10); };

/**
 * D1 CURRENT_TIMESTAMP values are UTC but SQLite returns them without a Z suffix
 * (for example, "2026-11-30 04:48:00"). Date.parse treats that shape as local time
 * in browsers, which can make the admin report display UTC as if it were Mongolia time.
 * Treat zone-less database timestamps as UTC, then always render in Ulaanbaatar.
 */
const formatMongoliaDateTime = (value: string | null | undefined): string => {
  if (!value) return '—';
  const normalized = value.trim().replace(' ', 'T');
  const hasExplicitTimeZone = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(normalized);
  const date = new Date(hasExplicitTimeZone ? normalized : `${normalized}Z`);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat('mn-MN', {
    timeZone: 'Asia/Ulaanbaatar',
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  }).format(date);
};

const smsErrorLabel = (code: string) => {
  switch (code) {
    case 'SENDSMS_MESSAGE_TOO_LONG': return 'SMS хэт урт байна (кирилл 70, латин 160 тэмдэгтийн хязгаар).';
    case 'SENDSMS_AUTH_REJECTED': return 'SendSMS API key/token тохиргоог шалгана уу.';
    case 'SENDSMS_ACCOUNT_REJECTED': return 'SendSMS дансны багц, эрх болон үлдэгдлийг шалгана уу.';
    case 'SENDSMS_PHONE_REJECTED': return 'Хүлээн авагчийн утасны дугаарын форматыг шалгана уу.';
    case 'SENDSMS_MESSAGE_REJECTED': return 'SendSMS мессежийн агуулгыг хүлээн авахаас татгалзсан.';
    case 'SENDSMS_RATE_LIMITED': return 'SendSMS хүсэлтийн хязгаарт хүрсэн. Дараа дахин оролдоно уу.';
    case 'SENDSMS_CREDENTIALS_MISSING': return 'SendSMS API key/token Worker Secret тохируулаагүй байна.';
    default: return `Алдааны код: ${code}. SendSMS данс, түлхүүр, дугаар болон багцыг шалгана уу.`;
  }
};
const money = (n: number) => `${new Intl.NumberFormat('mn-MN').format(n || 0)}₮`;
const prettyTime = (value: string) => value?.slice(11, 16) ?? '';
const prettyDay = (value: string) => new Intl.DateTimeFormat('mn-MN', { timeZone: 'Asia/Ulaanbaatar', day: 'numeric', month: 'short', weekday: 'short' }).format(new Date(`${value.slice(0, 10)}T12:00:00+08:00`));
const blankClinic = (): Partial<Clinic> => ({ name: '', slug: '', category: 'Ерөнхий үзлэг', short_description: '', description: '', address: 'Өмнөговь аймаг, Даланзадгад сум', phone: '', theme_primary: '#1167d5', google_maps_url: '', facebook_url: '', logo_url: '', cover_url: '', is_published: 0 });
const blankNote = (): NotePayload => ({ complaint: '', examination: '', objective: '', diagnosis: '', diagnosisCode: '', tests: '', imaging: '', treatment: '', prescription: '', advice: '', followUp: '' });
const defaultSettings = () => ({ booking_horizon_days: 30, auto_confirm_bookings: true, clinic_notice: '', booking_notification_phone: '', clinic_logo_width: 400, clinic_logo_height: 400, clinic_cover_width: 1600, clinic_cover_height: 500, doctor_photo_width: 600, doctor_photo_height: 600 });
type TypographyKey = 'base' | 'brand' | 'nav' | 'heroTitle' | 'heroText' | 'sectionTitle' | 'sectionText' | 'cardTitle' | 'cardText' | 'control' | 'modal' | 'footer';
type TypographyItem = { fontFamily: string; desktopSize: number; mobileSize: number; fontWeight: 400 | 500 | 600 | 700 | 800 };
type TypographySettings = Record<TypographyKey, TypographyItem>;
type ThemeTokens = {
  primary: string; secondary: string; accent: string; background: string; surface: string; surface_alt: string;
  text: string; muted: string; border: string; hero_start: string; hero_end: string; header: string; footer: string;
  success: string; warning: string; danger: string; info: string;
};
const defaultThemeTokens = (): ThemeTokens => ({
  primary: '#1167d5', secondary: '#eaf5ff', accent: '#10a9e8', background: '#f3f8ff', surface: '#ffffff',
  surface_alt: '#edf5ff', text: '#112b59', muted: '#7184a4', border: '#d9e6f7', hero_start: '#0a2457',
  hero_end: '#1559ce', header: '#ffffff', footer: '#0b2455',
  success: '#15966b', warning: '#d58a16', danger: '#d94b58', info: '#0b9fd1',
});
const mergeThemeTokens = (value: unknown): ThemeTokens => {
  const defaults = defaultThemeTokens();
  const input = value && typeof value === 'object' ? value as Partial<ThemeTokens> : {};
  return Object.fromEntries(Object.entries(defaults).map(([key, fallback]) => {
    const candidate = input[key as keyof ThemeTokens];
    return [key, typeof candidate === 'string' && /^#[0-9a-fA-F]{6}$/.test(candidate) ? candidate : fallback];
  })) as ThemeTokens;
};
const themeColorFields: Array<{ key: keyof ThemeTokens; label: string; note: string }> = [
  { key: 'primary', label: 'Үндсэн товч, үйлдэл', note: 'Идэвхтэй товч, холбоос, сонголт' },
  { key: 'secondary', label: 'Хоёрдогч дэвсгэр', note: 'Хөнгөн цэнхэр талбар, мэдээллийн блок' },
  { key: 'accent', label: 'Тодруулах өнгө', note: 'Icon, жижиг тэмдэглэгээ, онцлох хэсэг' },
  { key: 'background', label: 'Вэбийн үндсэн дэвсгэр', note: 'Хуудасны гаднах суурь өнгө' },
  { key: 'surface', label: 'Карт, цонхны өнгө', note: 'Карт болон modal-ийн гадаргуу' },
  { key: 'surface_alt', label: 'Хоёрдогч гадаргуу', note: 'Input, дэд карт, жагсаалтын мөр' },
  { key: 'text', label: 'Үндсэн бичвэр', note: 'Гарчиг, үндсэн текст' },
  { key: 'muted', label: 'Туслах бичвэр', note: 'Тайлбар болон хоёрдогч текст' },
  { key: 'border', label: 'Хүрээ, зааг', note: 'Input, карт, divider хүрээ' },
  { key: 'hero_start', label: 'Hero градиент — эхлэл', note: 'Нүүр хуудасны эхний gradient өнгө' },
  { key: 'hero_end', label: 'Hero градиент — төгсгөл', note: 'Нүүр хуудасны хоёр дахь gradient өнгө' },
  { key: 'header', label: 'Толгой хэсгийн өнгө', note: 'Navigation/header гадаргуу' },
  { key: 'footer', label: 'Хөл хэсгийн өнгө', note: 'Footer болон доод мэдээллийн хэсэг' },
  { key: 'success', label: 'Амжилтын төлөв', note: 'Баталгаажсан, амжилттай үйлдэл' },
  { key: 'warning', label: 'Анхааруулгын төлөв', note: 'Сануулга болон анхааруулга' },
  { key: 'danger', label: 'Алдаа, цуцлалтын төлөв', note: 'Алдаа, устгах болон цуцлах үйлдэл' },
  { key: 'info', label: 'Мэдээллийн төлөв', note: 'Туслах мэдээлэл, тайлбар' },
];
const typographyGroups: Array<{ key: TypographyKey; label: string; description: string }> = [
  { key: 'base', label: 'Үндсэн бичвэр', description: 'Вебийн суурь бичвэр, ерөнхий агуулга' },
  { key: 'brand', label: 'DrTime лого, нэр', description: 'Толгой хэсгийн нэр болон tagline' },
  { key: 'nav', label: 'Цэс, навигаци', description: 'Дээд цэс, холбоос болон толгой товч' },
  { key: 'heroTitle', label: 'Нүүр хуудасны гол гарчиг', description: 'Нүүрний хамгийн том гарчиг' },
  { key: 'heroText', label: 'Нүүр хуудасны тайлбар', description: 'Жижиг гарчиг, тайлбар, хайлтын хэсэг' },
  { key: 'sectionTitle', label: 'Хэсгүүдийн гарчиг', description: 'Эмнэлгүүд, заавар, бидний тухай' },
  { key: 'sectionText', label: 'Хэсгүүдийн тайлбар', description: 'Тайлбар, алхам, статистикийн бичвэр' },
  { key: 'cardTitle', label: 'Эмнэлгийн картын нэр', description: 'Эмнэлгийн нэр болон картын гарчиг' },
  { key: 'cardText', label: 'Картын дэлгэрэнгүй', description: 'Ангилал, хаяг, тайлбар' },
  { key: 'control', label: 'Товч ба талбар', description: 'Товч, хайлт, сонголт болон input' },
  { key: 'modal', label: 'Popup цонх', description: 'Цаг захиалга, баталгаажуулалт, popup' },
  { key: 'footer', label: 'Хөл хэсэг', description: 'Footer мэдээлэл, холбоос' },
];
const fontFamilyOptions = [
  { value: 'system', label: 'Системийн үндсэн фонт' },
  { value: 'Noto Sans', label: 'Noto Sans' },
  { value: 'Arial', label: 'Arial' },
  { value: 'Roboto', label: 'Roboto' },
  { value: 'Inter', label: 'Inter' },
  { value: 'Bahnschrift', label: 'Bahnschrift' },
];
const fontWeightOptions = [
  { value: '400', label: 'Энгийн (Regular)' },
  { value: '500', label: 'Дунд (Medium)' },
  { value: '600', label: 'Тод (Semi-bold)' },
  { value: '700', label: 'Бүдүүн (Bold)' },
  { value: '800', label: 'Маш бүдүүн (Extra-bold)' },
];
const defaultTypography = (): TypographySettings => ({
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
const mergeTypography = (value: unknown): TypographySettings => {
  const base = defaultTypography();
  const input = value && typeof value === 'object' ? value as Partial<Record<TypographyKey, Partial<TypographyItem>>> : {};
  return Object.fromEntries(typographyGroups.map(({ key }) => [key, { ...base[key], ...(input[key] ?? {}) }])) as TypographySettings;
};
const defaultBranding = () => ({
  typography: defaultTypography(),
  brand_name: 'DrTime', tagline: 'Эрүүл мэнд · Цаг захиалга',
  hero_kicker: 'ӨМНӨГОВЬ АЙМГИЙН НЭГДСЭН ҮЙЛЧИЛГЭЭ', hero_title_first: 'Эрүүл мэндийн',
  hero_title_highlight: 'цаг захиалга', hero_lead: 'Өөрт ойр эмнэлгээ сонгож, эмчийн сул цагийг хараад хэдхэн алхмаар цагаа баталгаажуулаарай.',
  hero_background_url: '', logo_url: '', primary_color: '#1167d5', secondary_color: '#eaf5ff', accent_color: '#10a9e8', theme_tokens: defaultThemeTokens(),
  directory_kicker: 'ЭМНЭЛГИЙН НЭГДСЭН ЖАГСААЛТ', directory_title_first: 'Танд ойр', directory_title_highlight: 'эмнэлгүүд',
  directory_lead: 'Бүртгэлтэй эмнэлгүүдийг нэрийн цагаан толгойн дарааллаар харуулна.',
  how_kicker: 'ГУРАВХАН АЛХАМ', how_title_first: 'Цагаа захиалах', how_title_highlight: 'амархан.',
  how_lead: 'Бүртгэл үүсгэж цаг алдахгүй. Утасны дугаараа баталгаажуулаад захиалгаа хийгээрэй.',
  step_1_title: 'Эмнэлгээ сонго', step_1_text: 'Эмнэлэг, эмч, үйлчилгээний мэдээллийг харьцуулж сонгоно.',
  step_2_title: 'Сул цаг товло', step_2_text: 'Өөрт тохирох өдөр, цагийг сонгож холбоо барих мэдээллээ оруулна.',
  step_3_title: 'Кодоор баталгаажуул', step_3_text: 'Утсанд ирсэн 6 оронтой кодыг оруулж захиалгаа баталгаажуулна.',
  stat_1_title: 'Нэг дор', stat_1_text: 'Эмнэлгүүдийн нэгдсэн жагсаалт', stat_2_title: 'Бодит цаг', stat_2_text: 'Эмчийн сул цагийн мэдээлэл',
  stat_3_title: 'SMS код', stat_3_text: 'Утасны дугаар баталгаажуулалт', stat_4_title: 'Хялбар', stat_4_text: 'Гар утас, компьютерээс ашиглана',
  security_kicker: 'ТАНЫ МЭДЭЭЛЭЛ БИДЭНД ЧУХАЛ', security_title_first: 'Аюулгүй,', security_title_highlight: 'баталгаатай захиалга.',
  security_point_1: 'OTP хамгаалалт', security_point_2: 'Эрхийн түвшний хяналт', security_point_3: 'Шифрлэлт ба аудитын бүртгэл',
  about_text: 'DrTime нь эмнэлэг, эмч, үйлчлүүлэгчийг холбосон нэгдсэн цаг захиалгын платформ юм.',
  about_heading: 'Бидний тухай', partner_heading: 'Хамтран ажиллах байгууллагуудад',
  partner_text: 'Эмнэлэг, эрүүл мэндийн байгууллага болон эмч нар DrTime-д нэгдэж, цахим цаг захиалгын үйлчилгээг хамтран ашиглах боломжтой.',
  partner_modal_text: `DrTime.mn\n\nХэрэв та Эмнэлэг бүртгүүлэх бол:\n1. Эмнэлгийн нэр\n2. Эмнэлгийн үйл ажиллагааны төрөл\n3. Гар утасны дугаар\n4. Товч болон дэлгэрэнгүй танилцуулга\n5. Үндсэн хаяг\n6. Зураг\n\nХэрэв та Эмч бүртгүүлэх бол:\n1. Эмчийн Овог, Нэр /бүтэн/\n2. Ажилласан жил\n3. Эзэмшсэн мэргэжил\n4. Албан тушаал\n5. Эмчийн товч танилцуулга\n6. Зураг\n7. Гар утасны дугаар\n\nДээрх мэдээллээ AMAPXAH@gmail.com хаягаар илгээнэ үү.`,
  partner_email: 'AMAPXAH@gmail.com', partner_phone: '', partner_organizations: '', turnstile_site_key: '',
  footer_text: 'Өмнөговь аймгийн хувийн эмнэлгүүдийн нэгдсэн цаг захиалгын платформ.',
});
const defaultSchedules = (): Schedule[] => dayNames.map((_, weekday) => ({
  weekday, start_time: weekday === 0 ? '09:00' : '09:00', end_time: weekday === 6 ? '13:00' : '18:00',
  break_start: weekday === 0 || weekday === 6 ? '' : '13:00', break_end: weekday === 0 || weekday === 6 ? '' : '14:00',
  slot_minutes: 30, is_active: weekday >= 1 && weekday <= 6,
}));

async function optimizeUploadImage(file: File, targetWidth: number, targetHeight: number, fit: 'contain' | 'cover'): Promise<File> {
  if (!file.type.startsWith('image/')) throw new Error('Зөвхөн зураг файл сонгоно уу.');
  if (file.size > 15_000_000) throw new Error('Эх зураг 15 MB-аас бага байна уу.');
  const width = Math.max(80, Math.min(2000, Math.round(targetWidth)));
  const height = Math.max(80, Math.min(1200, Math.round(targetHeight)));
  const bitmap = await createImageBitmap(file);
  try {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Зургийг боловсруулах боломжгүй байна.');
    const scale = fit === 'cover' ? Math.max(width / bitmap.width, height / bitmap.height) : Math.min(width / bitmap.width, height / bitmap.height);
    const drawWidth = bitmap.width * scale;
    const drawHeight = bitmap.height * scale;
    const offsetX = (width - drawWidth) / 2;
    const offsetY = (height - drawHeight) / 2;
    context.drawImage(bitmap, offsetX, offsetY, drawWidth, drawHeight);
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((value) => value ? resolve(value) : reject(new Error('Зургийг WEBP болгон хувиргаж чадсангүй.')), 'image/webp', 0.82);
    });
    if (blob.size > 1_450_000) throw new Error('Боловсруулсан зураг 1.45 MB-аас их байна. Өргөн/өндрийн хэмжээг багасгаад дахин оролдоно уу.');
    const base = file.name.replace(/\.[^.]+$/, '') || 'image';
    return new File([blob], `${base}.webp`, { type: 'image/webp', lastModified: Date.now() });
  } finally {
    bitmap.close();
  }
}

async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(path, {
    ...init,
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json', ...(init.headers ?? {}) },
  });
  const data = await response.json().catch(() => ({})) as T & { error?: string };
  if (!response.ok) throw new Error(data.error || `Хүсэлт амжилтгүй (${response.status})`);
  return data;
}

function roleName(role: Role) {
  return ({ super_admin: 'Системийн супер админ', clinic_admin: 'Эмнэлгийн админ', doctor: 'Эмч', nurse: 'Туслах сувилагч' })[role];
}
function statusLabel(status: string) {
  return ({ pending: 'Хүлээгдэж буй', confirmed: 'Баталгаажсан', arrived: 'Ирсэн', completed: 'Үзлэг дууссан', cancelled: 'Цуцлагдсан', no_show: 'Ирээгүй' })[status] ?? status;
}

function auditActionLabel(action: string) {
  const labels: Record<string, string> = {
    'auth.login': 'Нэвтэрсэн', 'auth.profile_updated': 'Өөрийн мэдээлэл зассан', 'clinic.created': 'Эмнэлэг бүртгэсэн', 'clinic.updated': 'Эмнэлгийн мэдээлэл зассан',
    'clinic.archived': 'Эмнэлэг архивласан', 'staff.created': 'Ажилтан бүртгэсэн', 'staff.updated': 'Ажилтан зассан',
    'staff.deactivated': 'Ажилтны эрх хаасан', 'staff.phone_verified': 'Ажилтны утас баталгаажуулсан', 'service.created': 'Үйлчилгээ нэмсэн', 'service.updated': 'Үйлчилгээ зассан',
    'service.deactivated': 'Үйлчилгээ идэвхгүй болгосон', 'schedule.updated': 'Цагийн хуваарь өөрчилсөн', 'working_days.updated': 'Эмчийн ажиллах өдрүүд өөрчилсөн',
    'booking.created': 'Шинэ цаг захиалсан', 'booking.status_changed': 'Захиалгын төлөв өөрчилсөн',
    'clinical_note.viewed': 'Үзлэгийн тэмдэглэл нээсэн', 'clinical_note.saved': 'Үзлэгийн тэмдэглэл хадгалсан',
    'prescription.created': 'Эмийн жор бичсэн', 'prescription.updated': 'Эмийн жор засварласан',
    'notification.retried': 'SMS дахин илгээсэн', 'clinic.settings_updated': 'Эмнэлгийн тохиргоо өөрчилсөн', 'site_branding.updated': 'Вэбийн дизайн өөрчилсөн',
    'clinic_category.created': 'Эмнэлгийн төрөл нэмсэн', 'clinic_category.updated': 'Эмнэлгийн төрөл зассан', 'clinic_category.deactivated': 'Эмнэлгийн төрөл идэвхгүй болгосон', 'clinic_category.activated': 'Эмнэлгийн төрөл идэвхжүүлсэн', 'media.uploaded': 'Зураг байршуулсан',
  };
  return labels[action] ?? action;
}

export default function AdminPortal({ onClose }: { onClose: () => void }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loginError, setLoginError] = useState('');
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState('overview');
  const [overview, setOverview] = useState<Overview | null>(null);
  const [clinics, setClinics] = useState<Clinic[]>([]);
  const [clinicCategories, setClinicCategories] = useState<ClinicCategory[]>([]);
  const [categoryName, setCategoryName] = useState('');
  const [editingCategoryId, setEditingCategoryId] = useState('');
  const [brandingLogoFile, setBrandingLogoFile] = useState<File | null>(null);
  const [brandingHeroFile, setBrandingHeroFile] = useState<File | null>(null);
  const [staff, setStaff] = useState<Staff[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [doctorSmsPreferences, setDoctorSmsPreferences] = useState<DoctorSmsPreferences>({ booking_alerts: 1, cancellation_alerts: 1, reschedule_alerts: 1, daily_summary: 0 });
  const [doctorSmsPhoneVerified, setDoctorSmsPhoneVerified] = useState(false);
  const [doctorSmsBusy, setDoctorSmsBusy] = useState(false);
  const [auditEntries, setAuditEntries] = useState<AuditEntry[]>([]);
  const [selectedClinicId, setSelectedClinicId] = useState('');
  const [selectedDoctorId, setSelectedDoctorId] = useState('');
  const [bookingFromDate, setBookingFromDate] = useState(() => todayMongolia());
  const [bookingToDate, setBookingToDate] = useState(() => addIsoDays(todayMongolia(), 7));
  const [bookingsLoading, setBookingsLoading] = useState(false);
  const [patientEntryForm, setPatientEntryForm] = useState({ patient_name: '', patient_phone: '', service_id: '', date: todayMongolia(), time: '' });
  const [patientEntrySlots, setPatientEntrySlots] = useState<string[]>([]);
  const [patientEntrySlotsMessage, setPatientEntrySlotsMessage] = useState('');
  const [patientEntrySlotsLoading, setPatientEntrySlotsLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const [clinicForm, setClinicForm] = useState<Partial<Clinic>>(blankClinic());
  const [editingClinicId, setEditingClinicId] = useState('');
  const [editingStaffId, setEditingStaffId] = useState('');
  const [editingServiceId, setEditingServiceId] = useState('');
  const [staffForm, setStaffForm] = useState({ clinic_id: '', role: 'doctor' as 'doctor' | 'nurse' | 'clinic_admin', full_name: '', phone: '', password: '', surname: '', given_name: '', specialty: '', title: 'Их эмч', experience_years: 0, bio: '', photo_url: '' });
  const [serviceForm, setServiceForm] = useState({ clinic_id: '', booking_mode: 'any_doctor' as 'doctor' | 'any_doctor' | 'service', doctor_id: '', name: '', description: '', duration_minutes: 30, price_mnt: 0 });
  const [scheduleRows, setScheduleRows] = useState<Schedule[]>(defaultSchedules());
  const [scheduleLoading, setScheduleLoading] = useState(false);
  const [scheduleMonth, setScheduleMonth] = useState(currentScheduleMonth());
  const [workingDates, setWorkingDates] = useState<string[]>([]);
  const [workingDaysLoading, setWorkingDaysLoading] = useState(false);
  const [settings, setSettings] = useState(defaultSettings());
  const [selectedBooking, setSelectedBooking] = useState<Booking | null>(null);
  const [note, setNote] = useState<NotePayload>(blankNote());
  const [selectedClinicalTemplate, setSelectedClinicalTemplate] = useState<ClinicalFormTemplate | null>(null);
  const [noteStatus, setNoteStatus] = useState<'draft' | 'final'>('draft');
  const [noteBusy, setNoteBusy] = useState(false);
  const [printBooking, setPrintBooking] = useState<Booking | null>(null);
  const [printPayload, setPrintPayload] = useState<NotePayload>(blankNote());
  const [printTemplate, setPrintTemplate] = useState<ClinicalFormTemplate | null>(null);
  const [clinicalForms, setClinicalForms] = useState<ClinicalFormTemplate[]>([]);
  const [clinicalFormEditorOpen, setClinicalFormEditorOpen] = useState(false);
  const [editingClinicalFormId, setEditingClinicalFormId] = useState('');
  const [clinicalFormDraft, setClinicalFormDraft] = useState<ClinicalFormDraft>(emptyClinicalForm());
  const [staffPhoneChallengeId, setStaffPhoneChallengeId] = useState('');
  const [staffPhoneCode, setStaffPhoneCode] = useState('');
  const [staffPhoneBusy, setStaffPhoneBusy] = useState(false);
  const [cancelTarget, setCancelTarget] = useState<Booking | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [branding, setBranding] = useState(defaultBranding());
  const [helpOpen, setHelpOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileForm, setProfileForm] = useState<ProfileForm>(emptyProfileForm());
  const [rxRows, setRxRows] = useState<RxListItem[]>([]);
  const [rxPrescriber, setRxPrescriber] = useState<RxPrescriber | null>(null);
  const [rxLoading, setRxLoading] = useState(false);
  const [rxEditorOpen, setRxEditorOpen] = useState(false);
  const [rxDraft, setRxDraft] = useState<RxDraft>(emptyRxDraft());
  const [rxEditingId, setRxEditingId] = useState('');
  const [rxBusy, setRxBusy] = useState(false);
  const [rxSearchOpen, setRxSearchOpen] = useState(false);
  const [rxSearchQuery, setRxSearchQuery] = useState('');
  const [rxSearchResults, setRxSearchResults] = useState<MedicineOption[]>([]);
  const [rxSearchLoading, setRxSearchLoading] = useState(false);
  const [rxCatalogReady, setRxCatalogReady] = useState(false);
  const [rxCatalogCount, setRxCatalogCount] = useState(0);
  const [rxPrint, setRxPrint] = useState<{ prescription: RxRecord; prescriber: RxPrescriber } | null>(null);

  const isSuper = user?.role === 'super_admin';
  const isAdmin = user?.role === 'super_admin' || user?.role === 'clinic_admin';
  const doctors = useMemo(() => staff.filter((person) => person.role === 'doctor' && person.doctor_id && person.is_active === 1), [staff]);
  const activeClinicId = selectedClinicId || user?.clinicId || clinics[0]?.id || '';
  const activeClinic = clinics.find((clinic) => clinic.id === activeClinicId) ?? null;
  const doctorServices = useMemo(() => services.filter((service) => service.clinic_id === activeClinicId && (service.doctor_id === selectedDoctorId || (!service.doctor_id && !service.booking_resource_id))), [services, activeClinicId, selectedDoctorId]);
  const serviceScheduleResources = useMemo(() => services.filter((service) => service.clinic_id === activeClinicId && service.is_active !== 0 && service.doctor_id === null && Boolean(service.booking_resource_id)), [services, activeClinicId]);

  useEffect(() => {
    if (user?.role === 'doctor' && doctors[0]?.doctor_id && selectedDoctorId !== doctors[0].doctor_id) {
      setSelectedDoctorId(doctors[0].doctor_id);
    }
  }, [user?.id, user?.role, doctors, selectedDoctorId]);

  useEffect(() => {
    if (user?.role !== 'doctor' || !clinics.length) return;
    const permitted = clinics.some((clinic) => clinic.id === selectedClinicId);
    if (!permitted) setSelectedClinicId(user.clinicId && clinics.some((clinic) => clinic.id === user.clinicId) ? user.clinicId : clinics[0].id);
  }, [user?.id, user?.role, user?.clinicId, clinics, selectedClinicId]);

  useEffect(() => {
    api<{ user: AuthUser }>('/api/auth/me').then((result) => setUser(result.user)).catch(() => setUser(null)).finally(() => setAuthChecked(true));
  }, []);

  const loadData = useCallback(async () => {
    if (!user) return;
    setError('');
    try {
      if (user.role === 'doctor') {
        const smsResult = await api<{ preferences: DoctorSmsPreferences; phoneVerified: boolean }>('/api/manage/doctor-sms');
        setDoctorSmsPreferences(smsResult.preferences);
        setDoctorSmsPhoneVerified(smsResult.phoneVerified);
      }
      const result = await api<{ overview: Overview }>('/api/manage/overview');
      setOverview(result.overview);
      const clinicResult = await api<{ clinics: Clinic[] }>('/api/manage/clinics');
      setClinics(clinicResult.clinics);
      const categoryResult = user.role === 'super_admin'
        ? await api<{ categories: ClinicCategory[] }>('/api/manage/clinic-categories')
        : await api<{ categories: ClinicCategory[] }>('/api/public/clinic-categories');
      setClinicCategories(categoryResult.categories);
      if (user.role === 'super_admin') {
        const brandResult = await api<{ branding: ReturnType<typeof defaultBranding> }>('/api/manage/site-branding');
        setBranding({ ...defaultBranding(), ...brandResult.branding, theme_tokens: mergeThemeTokens(brandResult.branding.theme_tokens), typography: mergeTypography(brandResult.branding.typography), partner_email: brandResult.branding.partner_email?.trim() || defaultBranding().partner_email, partner_modal_text: brandResult.branding.partner_modal_text || defaultBranding().partner_modal_text });
      }
      if (user.role === 'clinic_admin' && clinicResult.clinics[0] && !editingClinicId) {
        setClinicForm({ ...clinicResult.clinics[0] });
        setEditingClinicId(clinicResult.clinics[0].id);
      }
      const params = (isSuper || user.role === 'doctor') && selectedClinicId ? `?clinicId=${encodeURIComponent(selectedClinicId)}` : '';
      const staffResult = await api<{ staff: Staff[] }>('/api/manage/staff');
      setStaff(staffResult.staff);
      const serviceResult = await api<{ services: Service[] }>(`/api/manage/services${params}`);
      setServices(serviceResult.services);
      if (user.role === 'super_admin' || user.role === 'clinic_admin') {
        const formClinicId = user.role === 'super_admin' ? (selectedClinicId || clinicResult.clinics[0]?.id || '') : (user.clinicId ?? '');
        if (formClinicId) {
          const formResult = await api<{ forms: ClinicalFormTemplate[] }>(`/api/manage/clinical-forms?clinicId=${encodeURIComponent(formClinicId)}`);
          setClinicalForms(formResult.forms);
        } else setClinicalForms([]);
      }
      if (user.role === 'super_admin' || user.role === 'clinic_admin') {
        const notificationResult = await api<{ notifications: Notification[] }>(`/api/manage/notifications${params}`);
        setNotifications(notificationResult.notifications);
        const auditResult = await api<{ audit: AuditEntry[] }>(`/api/manage/audit${params}`);
        setAuditEntries(auditResult.audit);
      }
    } catch (e) { setError(e instanceof Error ? e.message : 'Мэдээлэл ачааллахад алдаа гарлаа.'); }
  }, [user, selectedClinicId, isSuper, editingClinicId]);

  useEffect(() => { if (user) void loadData(); }, [user, loadData, reloadKey]);

  useEffect(() => {
    if (!user) return;
    let active = true;
    setBookingsLoading(true);
    const params = new URLSearchParams();
    if (bookingFromDate) params.set('fromDate', bookingFromDate);
    if (bookingToDate) params.set('toDate', bookingToDate);
    if ((isSuper || user.role === 'doctor') && selectedClinicId) params.set('clinicId', selectedClinicId);
    api<{ bookings: Booking[] }>(`/api/manage/bookings?${params.toString()}`)
      .then((result) => { if (active) setBookings(result.bookings ?? []); })
      .catch((e) => { if (active) setError(e instanceof Error ? e.message : 'Захиалгын бүртгэл ачаалж чадсангүй.'); })
      .finally(() => { if (active) setBookingsLoading(false); });
    return () => { active = false; };
  }, [user, bookingFromDate, bookingToDate, isSuper, selectedClinicId, reloadKey]);

  useEffect(() => {
    if (user?.role !== 'doctor') return;
    if (patientEntryForm.service_id && !doctorServices.some((service) => service.id === patientEntryForm.service_id)) {
      setPatientEntryForm((current) => ({ ...current, service_id: '', time: '' }));
    }
  }, [user?.role, patientEntryForm.service_id, doctorServices]);

  useEffect(() => {
    if (user?.role !== 'doctor' || tab !== 'bookings' || !activeClinic?.id || !selectedDoctorId || !patientEntryForm.service_id || !patientEntryForm.date) {
      setPatientEntrySlots([]);
      setPatientEntrySlotsMessage('');
      setPatientEntrySlotsLoading(false);
      return;
    }
    let active = true;
    setPatientEntrySlotsLoading(true);
    setPatientEntrySlots([]);
    setPatientEntrySlotsMessage('');
    setPatientEntryForm((current) => ({ ...current, time: '' }));
    const params = new URLSearchParams({
      clinicId: activeClinic.id,
      doctorId: selectedDoctorId,
      serviceId: patientEntryForm.service_id,
      date: patientEntryForm.date,
    });
    api<{ slots: string[]; message?: string }>(`/api/manage/patient-slots?${params.toString()}`)
      .then((result) => { if (active) { setPatientEntrySlots(result.slots ?? []); setPatientEntrySlotsMessage(result.message ?? ''); } })
      .catch((e) => { if (active) { const message = e instanceof Error ? e.message : 'Сул цаг ачаалж чадсангүй.'; setPatientEntrySlotsMessage(message); setError(message); } })
      .finally(() => { if (active) setPatientEntrySlotsLoading(false); });
    return () => { active = false; };
  }, [user?.role, tab, activeClinic?.id, selectedDoctorId, patientEntryForm.service_id, patientEntryForm.date, reloadKey]);

  useEffect(() => {
    if (!user || !['clinic_admin','super_admin'].includes(user.role)) return;
    const clinicId = isSuper ? selectedClinicId : activeClinicId;
    if (!clinicId) { setSettings(defaultSettings()); return; }
    setSettings(defaultSettings());
    api<{ settings: Record<string, unknown> }>(`/api/manage/settings${isSuper ? `?clinicId=${encodeURIComponent(clinicId)}` : ''}`)
      .then((result) => setSettings({ ...defaultSettings(), ...result.settings, booking_notification_phone: String(result.settings.booking_notification_phone || clinics.find((clinic) => clinic.id === clinicId)?.phone || '') } as ReturnType<typeof defaultSettings>))
      .catch(() => undefined);
  }, [user, activeClinicId, selectedClinicId, isSuper, clinics]);

  useEffect(() => {
    if (!user || tab !== 'schedule' || !selectedDoctorId) return;
    setScheduleLoading(true);
    api<{ schedules: Array<Record<string, unknown>> }>(`/api/manage/schedules?doctorId=${encodeURIComponent(selectedDoctorId)}&clinicId=${encodeURIComponent(activeClinicId)}`)
      .then((result) => {
        const byDay = new Map(result.schedules.map((row) => [Number(row.weekday), row]));
        setScheduleRows(defaultSchedules().map((row) => {
          const saved = byDay.get(row.weekday);
          return saved ? { ...row, start_time: String(saved.start_time), end_time: String(saved.end_time), break_start: String(saved.break_start ?? ''), break_end: String(saved.break_end ?? ''), slot_minutes: Number(saved.slot_minutes), is_active: Number(saved.is_active) === 1 } : { ...row, is_active: false };
        }));
      })
      .catch((e) => setError(e instanceof Error ? e.message : 'Цагийн хуваарь уншиж чадсангүй.'))
      .finally(() => setScheduleLoading(false));
  }, [user, tab, selectedDoctorId, activeClinicId]);

  useEffect(() => {
    if (!user || tab !== 'schedule' || !selectedDoctorId) return;
    let active = true;
    setWorkingDaysLoading(true);
    api<{ workDates: string[] }>(`/api/manage/working-days?doctorId=${encodeURIComponent(selectedDoctorId)}&clinicId=${encodeURIComponent(activeClinicId)}&month=${encodeURIComponent(scheduleMonth)}`)
      .then((result) => { if (active) setWorkingDates(result.workDates ?? []); })
      .catch((e) => { if (active) setError(e instanceof Error ? e.message : 'Ажиллах өдрүүдийг ачаалж чадсангүй.'); })
      .finally(() => { if (active) setWorkingDaysLoading(false); });
    return () => { active = false; };
  }, [user, tab, selectedDoctorId, activeClinicId, scheduleMonth]);

  const refresh = () => setReloadKey((value) => value + 1);
  const notify = (message: string) => { setSuccess(message); setTimeout(() => setSuccess(''), 3500); };
  const signIn = async (event: FormEvent) => {
    event.preventDefault(); setBusy(true); setLoginError('');
    try {
      const result = await api<{ user: AuthUser }>('/api/auth/login', { method: 'POST', body: JSON.stringify({ phone, password }) });
      setUser(result.user); setPassword(''); setTab('overview');
      const loginDate = todayMongolia();
      setBookingFromDate(loginDate);
      setBookingToDate(addIsoDays(loginDate, 7));
    } catch (e) { setLoginError(e instanceof Error ? e.message : 'Нэвтрэх боломжгүй байна.'); }
    finally { setBusy(false); }
  };
  const signOut = async () => { try { await api('/api/auth/logout', { method: 'POST', body: '{}' }); } finally { setUser(null); setTab('overview'); } };

  const requestStaffPhoneVerification = async () => {
    setStaffPhoneBusy(true); setError('');
    try {
      const result = await api<{ challengeId: string; expiresInSeconds: number }>('/api/auth/phone-verification/request', { method: 'POST', body: '{}' });
      setStaffPhoneChallengeId(result.challengeId); setStaffPhoneCode('');
      notify('Баталгаажуулах код таны бүртгэлтэй дугаар руу илгээгдлээ.');
    } catch (e) { setError(e instanceof Error ? e.message : 'Баталгаажуулах код илгээж чадсангүй.'); }
    finally { setStaffPhoneBusy(false); }
  };

  const verifyStaffPhone = async (event: FormEvent) => {
    event.preventDefault();
    if (!staffPhoneChallengeId || !/^\d{6}$/.test(staffPhoneCode)) { setError('6 оронтой баталгаажуулах кодоо оруулна уу.'); return; }
    setStaffPhoneBusy(true); setError('');
    try {
      const result = await api<{ ok: boolean; phoneVerifiedAt: string }>('/api/auth/phone-verification/verify', { method: 'POST', body: JSON.stringify({ challengeId: staffPhoneChallengeId, code: staffPhoneCode }) });
      setUser((current) => current ? { ...current, phoneVerifiedAt: result.phoneVerifiedAt } : current);
      setStaffPhoneChallengeId(''); setStaffPhoneCode(''); refresh();
      notify('Таны утасны дугаар баталгаажлаа. Шинэ захиалгын SMS мэдэгдэл хүлээн авна.');
    } catch (e) { setError(e instanceof Error ? e.message : 'Утасны дугаар баталгаажуулж чадсангүй.'); }
    finally { setStaffPhoneBusy(false); }
  };

  const openProfile = async () => {
    if (!user) return;
    setProfileLoading(true); setError(''); setProfileOpen(true);
    try {
      const result = await api<{ profile: Partial<ProfileForm> & { fullName: string; phone: string } }>('/api/auth/profile');
      setProfileForm({ ...emptyProfileForm(), ...result.profile, currentPassword: '', newPassword: '', confirmPassword: '' });
    } catch (e) {
      setProfileOpen(false);
      setError(e instanceof Error ? e.message : 'Өөрийн мэдээллийг ачаалж чадсангүй.');
    } finally { setProfileLoading(false); }
  };

  const saveProfile = async (event: FormEvent) => {
    event.preventDefault();
    if (profileForm.fullName.trim().length < 2) { setError('Овог нэрээ зөв оруулна уу.'); return; }
    if (profileForm.newPassword && profileForm.newPassword.length < 10) { setError('Шинэ нууц үг хамгийн багадаа 10 тэмдэгт байна.'); return; }
    if (profileForm.newPassword !== profileForm.confirmPassword) { setError('Шинэ нууц үгийн давталт таарахгүй байна.'); return; }
    if (profileForm.newPassword && !profileForm.currentPassword) { setError('Нууц үг солихын тулд одоогийн нууц үгээ оруулна уу.'); return; }
    setProfileSaving(true); setError('');
    try {
      const payload = { ...profileForm };
      delete (payload as Partial<ProfileForm>).confirmPassword;
      const result = await api<{ user: AuthUser }>('/api/auth/profile', { method: 'PUT', body: JSON.stringify(payload) });
      setUser(result.user);
      setProfileOpen(false);
      notify('Таны мэдээлэл амжилттай шинэчлэгдлээ.');
    } catch (e) { setError(e instanceof Error ? e.message : 'Өөрийн мэдээллийг хадгалж чадсангүй.'); }
    finally { setProfileSaving(false); }
  };

  const loadPrescriptions = async () => {
    if (user?.role !== 'doctor' || !activeClinicId) return;
    setRxLoading(true);
    try {
      const params = new URLSearchParams({ clinicId: activeClinicId });
      const result = await api<{ prescriptions: RxListItem[]; prescriber: RxPrescriber; catalogReady?: boolean; totalCatalogItems?: number }>(`/api/doctor/prescriptions?${params.toString()}`);
      setRxRows(result.prescriptions ?? []);
      setRxPrescriber(result.prescriber);
      setRxCatalogReady(Boolean(result.catalogReady));
      setRxCatalogCount(result.totalCatalogItems ?? 0);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Эмийн жорын жагсаалт ачаалж чадсангүй.');
    } finally { setRxLoading(false); }
  };

  useEffect(() => {
    if (tab === 'prescriptions' && user?.role === 'doctor' && activeClinicId) void loadPrescriptions();
  }, [tab, user?.id, activeClinicId]);

  useEffect(() => {
    document.body.classList.toggle('gm-print-rx', Boolean(rxPrint));
    return () => document.body.classList.remove('gm-print-rx');
  }, [rxPrint]);

  useEffect(() => {
    if (tab !== 'prescriptions' || !rxEditorOpen || !rxSearchOpen || rxSearchQuery.trim().length < 2 || !activeClinicId) {
      setRxSearchResults([]);
      setRxSearchLoading(false);
      return;
    }
    let active = true;
    const controller = new AbortController();
    setRxSearchLoading(true);
    const timer = window.setTimeout(() => {
      const params = new URLSearchParams({ clinicId: activeClinicId, q: rxSearchQuery.trim() });
      fetch(`/api/doctor/medicines/search?${params.toString()}`, { credentials: 'same-origin', signal: controller.signal })
        .then(async (response) => {
          const data = await response.json() as { medicines?: MedicineOption[]; catalogReady?: boolean; totalCatalogItems?: number; error?: string };
          if (!response.ok) throw new Error(data.error || 'Эмийн лавлах хайлт амжилтгүй.');
          if (active) {
            setRxSearchResults(data.medicines ?? []);
            setRxCatalogReady(Boolean(data.catalogReady));
            setRxCatalogCount(data.totalCatalogItems ?? 0);
          }
        })
        .catch((e) => { if (active && e?.name !== 'AbortError') setError(e instanceof Error ? e.message : 'Эмийн лавлах хайж чадсангүй.'); })
        .finally(() => { if (active) setRxSearchLoading(false); });
    }, 250);
    return () => { active = false; window.clearTimeout(timer); controller.abort(); };
  }, [tab, rxEditorOpen, rxSearchOpen, rxSearchQuery, activeClinicId]);

  const startNewPrescription = () => {
    setRxDraft(emptyRxDraft()); setRxEditingId(''); setRxSearchQuery(''); setRxSearchResults([]);
    setRxSearchOpen(false); setRxEditorOpen(true); setRxPrint(null); setError('');
  };

  const openPrescriptionForPrint = async (id: string) => {
    if (!activeClinicId) return;
    setRxBusy(true); setError('');
    try {
      const params = new URLSearchParams({ clinicId: activeClinicId });
      const result = await api<{ prescription: RxRecord; prescriber: RxPrescriber }>(`/api/doctor/prescriptions/${id}?${params.toString()}`);
      setRxPrint(result);
    } catch (e) { setError(e instanceof Error ? e.message : 'Жорыг нээж чадсангүй.'); }
    finally { setRxBusy(false); }
  };

  const editPrescription = async (id: string) => {
    if (!activeClinicId) return;
    setRxBusy(true); setError('');
    try {
      const params = new URLSearchParams({ clinicId: activeClinicId });
      const result = await api<{ prescription: RxRecord }>(`/api/doctor/prescriptions/${id}?${params.toString()}`);
      if (result.prescription.status !== 'draft') throw new Error('Эцэслэн бичсэн жорыг засварлах боломжгүй.');
      const p = result.prescription;
      setRxDraft({ patientName: p.patientName, registerNo: p.registerNo, age: String(p.age), sex: p.sex, diagnosis: p.diagnosis, medicines: p.medicines ?? [] });
      setRxEditingId(id); setRxEditorOpen(true); setRxPrint(null);
    } catch (e) { setError(e instanceof Error ? e.message : 'Ноорог жор нээж чадсангүй.'); }
    finally { setRxBusy(false); }
  };

  const addRxMedicine = (medicine: MedicineOption) => {
    if (rxDraft.medicines.length >= 3) return;
    setRxDraft((current) => ({ ...current, medicines: [...current.medicines, {
      medicineId: medicine.id, trade_name: medicine.trade_name, inn: medicine.inn,
      strength: medicine.strength, dosage_form: medicine.dosage_form,
      package_description: medicine.package_description, manufacturer: medicine.manufacturer, instruction: '',
    }] }));
    setRxSearchQuery(''); setRxSearchResults([]); setRxSearchOpen(false);
  };

  const savePrescription = async (status: 'draft' | 'issued') => {
    if (!activeClinicId) { setError('Эмнэлэг сонгогдоогүй байна.'); return; }
    if (rxDraft.patientName.trim().length < 2) { setError('Өвчтөний овог, нэрийг оруулна уу.'); return; }
    if (!/^[А-ЯЁӨҮ]{2}\d{8}$/u.test(rxDraft.registerNo.trim().toUpperCase())) { setError('Регистрийн дугаар 2 кирилл үсэг, 8 тооноос бүрдэнэ.'); return; }
    if (!rxDraft.age || !Number.isInteger(Number(rxDraft.age)) || Number(rxDraft.age) < 0 || Number(rxDraft.age) > 120) { setError('Өвчтөний насыг зөв оруулна уу.'); return; }
    if (!rxDraft.sex) { setError('Өвчтөний хүйсийг сонгоно уу.'); return; }
    if (!rxDraft.medicines.length || rxDraft.medicines.length > 3) { setError('1–3 төрлийн эм сонгоно уу.'); return; }
    if (status === 'issued' && (!rxDraft.diagnosis.trim() || rxDraft.medicines.some((item) => item.instruction.trim().length < 2))) { setError('Онош болон эм бүрийн S: хэрэглэх зааврыг бөглөнө үү.'); return; }
    setRxBusy(true); setError(''); setSuccess('');
    try {
      const payload = { clinicId: activeClinicId, status, ...rxDraft, registerNo: rxDraft.registerNo.trim().toUpperCase(), age: Number(rxDraft.age) };
      const path = rxEditingId ? `/api/doctor/prescriptions/${rxEditingId}?clinicId=${encodeURIComponent(activeClinicId)}` : `/api/doctor/prescriptions?clinicId=${encodeURIComponent(activeClinicId)}`;
      const result = await api<{ id: string; status: 'draft' | 'issued' }>(path, { method: rxEditingId ? 'PUT' : 'POST', body: JSON.stringify(payload) });
      setRxEditingId(result.id);
      await loadPrescriptions();
      if (status === 'issued') {
        const params = new URLSearchParams({ clinicId: activeClinicId });
        const saved = await api<{ prescription: RxRecord; prescriber: RxPrescriber }>(`/api/doctor/prescriptions/${result.id}?${params.toString()}`);
        setRxPrint(saved); setRxEditorOpen(false);
        setSuccess('Эмийн жор амжилттай эцэслэгдлээ. Хэвлэх үед урд болон ар тал хоёр хуудас гарна.');
      } else {
        setSuccess('Жорын ноорог хадгалагдлаа. Дараа үргэлжлүүлэн засварлаж болно.');
        setRxEditorOpen(false);
      }
    } catch (e) { setError(e instanceof Error ? e.message : 'Жорыг хадгалж чадсангүй.'); }
    finally { setRxBusy(false); }
  };

  const uploadMedia = async (scope: 'clinic_logo' | 'clinic_cover' | 'doctor_photo' | 'site_logo' | 'site_hero', file: File, clinicId?: string, doctorId?: string): Promise<string> => {
    const dimensions: [number, number, 'contain' | 'cover'] = scope === 'clinic_logo' ? [settings.clinic_logo_width, settings.clinic_logo_height, 'contain']
      : scope === 'clinic_cover' ? [settings.clinic_cover_width, settings.clinic_cover_height, 'cover']
      : scope === 'doctor_photo' ? [settings.doctor_photo_width, settings.doctor_photo_height, 'cover']
      : scope === 'site_logo' ? [700, 700, 'contain'] : [1600, 600, 'cover'];
    const optimized = await optimizeUploadImage(file, Number(dimensions[0]), Number(dimensions[1]), dimensions[2]);
    const form = new FormData();
    form.append('scope', scope);
    if (clinicId) form.append('clinicId', clinicId);
    if (doctorId) form.append('doctorId', doctorId);
    form.append('file', optimized);
    const response = await fetch('/api/manage/media', { method: 'POST', credentials: 'same-origin', body: form });
    const data = await response.json().catch(() => ({})) as { url?: string; error?: string };
    if (!response.ok || !data.url) throw new Error(data.error || 'Зураг байршуулахад алдаа гарлаа.');
    return data.url;
  };

  const saveClinic = async (event: FormEvent) => {
    event.preventDefault(); if (!clinicForm.name || !clinicForm.slug || !clinicForm.category) return;
    setBusy(true); setError('');
    try {
      const payload = { ...clinicForm, is_published: Number(clinicForm.is_published) };
      if (editingClinicId) {
        await api(`/api/manage/clinics/${editingClinicId}`, { method: 'PUT', body: JSON.stringify(payload) });
      } else {
        await api('/api/manage/clinics', { method: 'POST', body: JSON.stringify(payload) });
      }
      setClinicForm(blankClinic()); setEditingClinicId('');
      refresh(); notify(editingClinicId ? 'Эмнэлгийн мэдээлэл шинэчлэгдлээ.' : 'Шинэ эмнэлэг бүртгэгдлээ.');
    } catch (e) { setError(e instanceof Error ? e.message : 'Эмнэлэг хадгалах үед алдаа гарлаа.'); }
    finally { setBusy(false); }
  };

  const saveCategory = async (event: FormEvent) => {
    event.preventDefault();
    const name = categoryName.trim();
    if (name.length < 2) { setError('Эмнэлгийн төрлийн нэр оруулна уу.'); return; }
    setBusy(true); setError('');
    try {
      if (editingCategoryId) await api(`/api/manage/clinic-categories/${editingCategoryId}`, { method: 'PUT', body: JSON.stringify({ name }) });
      else await api('/api/manage/clinic-categories', { method: 'POST', body: JSON.stringify({ name }) });
      setCategoryName(''); setEditingCategoryId(''); refresh();
      notify(editingCategoryId ? 'Эмнэлгийн төрөл шинэчлэгдлээ.' : 'Шинэ эмнэлгийн төрөл нэмэгдлээ.');
    } catch (e) { setError(e instanceof Error ? e.message : 'Эмнэлгийн төрөл хадгалахад алдаа гарлаа.'); }
    finally { setBusy(false); }
  };

  const deactivateCategory = async (category: ClinicCategory) => {
    if (!window.confirm(`“${category.name}” төрлийг идэвхгүй болгох уу? Одоогийн эмнэлгүүдийн ангилал хэвээр үлдэнэ.`)) return;
    try {
      await api(`/api/manage/clinic-categories/${category.id}`, { method: 'DELETE' });
      refresh(); notify('Эмнэлгийн төрөл идэвхгүй боллоо.');
    } catch (e) { setError(e instanceof Error ? e.message : 'Эмнэлгийн төрлийг идэвхгүй болгож чадсангүй.'); }
  };

  const activateCategory = async (category: ClinicCategory) => {
    try {
      await api(`/api/manage/clinic-categories/${category.id}`, { method: 'POST', body: '{}' });
      refresh(); notify('Эмнэлгийн төрөл дахин идэвхжлээ.');
    } catch (e) { setError(e instanceof Error ? e.message : 'Эмнэлгийн төрлийг идэвхжүүлж чадсангүй.'); }
  };

  const saveStaff = async (event: FormEvent) => {
    event.preventDefault(); setBusy(true); setError('');
    try {
      const clinicId = isSuper ? staffForm.clinic_id || activeClinicId : (user?.clinicId ?? '');
      const editingPerson = editingStaffId ? staff.find((person) => person.id === editingStaffId) : null;
      const payload = { ...staffForm, surname: editingPerson?.surname ?? '', given_name: editingPerson?.given_name || staffForm.full_name.trim(), title: editingPerson?.title || 'Их эмч', clinic_id: clinicId, is_active: editingPerson ? editingPerson.is_active === 1 : true };
      let linkedExisting = false;
      if (editingStaffId) await api(`/api/manage/staff/${editingStaffId}`, { method: 'PUT', body: JSON.stringify(payload) });
      else { const created = await api<{ linkedExisting?: boolean }>('/api/manage/staff', { method: 'POST', body: JSON.stringify(payload) }); linkedExisting = Boolean(created.linkedExisting); }
      setEditingStaffId('');
      setStaffForm((current) => ({ ...current, full_name: '', phone: '', password: '', surname: '', given_name: '', specialty: '', bio: '', photo_url: '', experience_years: 0 }));
      refresh(); notify(editingStaffId ? 'Ажилтны мэдээлэл шинэчлэгдлээ.' : linkedExisting ? 'Өмнө бүртгэлтэй эмчийг энэ эмнэлэгт давхар холболоо. Эмч нэг утас, нэг нууц үгээр нэвтэрнэ.' : 'Шинэ ажилтан бүртгэгдлээ.');
    } catch (e) { setError(e instanceof Error ? e.message : 'Ажилтан бүртгэхэд алдаа гарлаа.'); }
    finally { setBusy(false); }
  };

  const editStaff = (person: Staff) => {
    setEditingStaffId(person.id);
    setStaffForm({ clinic_id: person.clinic_id, role: person.role === 'clinic_admin' ? 'clinic_admin' : person.role === 'nurse' ? 'nurse' : 'doctor', full_name: person.full_name, phone: person.phone, password: '', surname: person.surname ?? '', given_name: person.given_name ?? '', specialty: person.specialty ?? '', title: person.title ?? 'Их эмч', experience_years: person.experience_years ?? 0, bio: person.bio ?? '', photo_url: person.photo_url ?? '' });
  };

  const editService = (service: Service) => {
    setEditingServiceId(service.id);
    setServiceForm({ clinic_id: service.clinic_id, booking_mode: service.doctor_id ? 'doctor' : service.booking_resource_id ? 'service' : 'any_doctor', doctor_id: service.doctor_id ?? '', name: service.name, description: service.description ?? '', duration_minutes: service.duration_minutes, price_mnt: service.price_mnt });
  };

  const setStaffActive = async (person: Staff, active: boolean) => {
    setError('');
    try {
      const body = { full_name: person.full_name, phone: person.phone, is_active: active, surname: person.surname, given_name: person.given_name, specialty: person.specialty, title: person.title, experience_years: person.experience_years, bio: person.bio, photo_url: person.photo_url };
      await api(`/api/manage/staff/${person.id}`, { method: 'PUT', body: JSON.stringify(body) });
      refresh(); notify(active ? 'Ажилтны эрх идэвхжлээ.' : 'Ажилтны эрх хаагдлаа.');
    } catch (e) { setError(e instanceof Error ? e.message : 'Ажилтны мэдээлэл шинэчилж чадсангүй.'); }
  };

  const saveService = async (event: FormEvent) => {
    event.preventDefault(); setBusy(true); setError('');
    try {
      const payload = { ...serviceForm, clinic_id: isSuper ? serviceForm.clinic_id || activeClinicId : user?.clinicId, doctor_id: serviceForm.booking_mode === 'doctor' ? serviceForm.doctor_id || null : null, is_active: true };
      if (editingServiceId) await api(`/api/manage/services/${editingServiceId}`, { method: 'PUT', body: JSON.stringify(payload) });
      else await api('/api/manage/services', { method: 'POST', body: JSON.stringify(payload) });
      setEditingServiceId('');
      setServiceForm((current) => ({ ...current, booking_mode: 'any_doctor', doctor_id: '', name: '', description: '', price_mnt: 0 })); refresh(); notify(editingServiceId ? 'Үйлчилгээ шинэчлэгдлээ.' : 'Үйлчилгээ бүртгэгдлээ.');
    } catch (e) { setError(e instanceof Error ? e.message : 'Үйлчилгээ хадгалах үед алдаа гарлаа.'); }
    finally { setBusy(false); }
  };

  const deactivateService = async (service: Service) => {
    try { await api(`/api/manage/services/${service.id}`, { method: 'DELETE' }); refresh(); notify('Үйлчилгээ идэвхгүй боллоо.'); }
    catch (e) { setError(e instanceof Error ? e.message : 'Үйлчилгээ идэвхгүй болгож чадсангүй.'); }
  };

  const saveSchedule = async () => {
    if (!selectedDoctorId) return;
    setBusy(true); setError('');
    try {
      await api('/api/manage/schedules', { method: 'PUT', body: JSON.stringify({ doctorId: selectedDoctorId, clinicId: activeClinicId, schedules: scheduleRows }) });
      const savedDays = await api<{ count: number }>('/api/manage/working-days', {
        method: 'PUT', body: JSON.stringify({ doctorId: selectedDoctorId, clinicId: activeClinicId, month: scheduleMonth, workDates: workingDates }),
      });
      notify(`${scheduleMonth} сарын ${savedDays.count} ажиллах өдөр болон цагийн загвар хадгалагдлаа.`);
    } catch (e) { setError(e instanceof Error ? e.message : 'Ажлын хуваарь хадгалах үед алдаа гарлаа.'); }
    finally { setBusy(false); }
  };

  const submitPatientEntry = async (event: FormEvent) => {
    event.preventDefault();
    if (user?.role !== 'doctor' || !activeClinicId || !selectedDoctorId || !patientEntryForm.service_id || !patientEntryForm.date || !patientEntryForm.time) {
      setError('Өвчтөний үйлчилгээ, өдөр болон боломжтой цагийг сонгоно уу.');
      return;
    }
    setBusy(true); setError('');
    try {
      const result = await api<{ notificationQueued: boolean }>('/api/manage/bookings', {
        method: 'POST',
        body: JSON.stringify({
          clinicId: activeClinicId,
          patientName: patientEntryForm.patient_name,
          patientPhone: patientEntryForm.patient_phone,
          serviceId: patientEntryForm.service_id,
          startsAt: `${patientEntryForm.date}T${patientEntryForm.time}:00`,
        }),
      });
      setPatientEntryForm({ patient_name: '', patient_phone: '', service_id: '', date: todayMongolia(), time: '' });
      refresh();
      notify(result.notificationQueued
        ? 'Өвчтөн таны хуваарьт бүртгэгдэж, баталгаажсан утсанд SMS илгээхээр дараалалд орлоо.'
        : 'Өвчтөн таны хуваарьт бүртгэгдлээ. Таны утас баталгаажаагүй эсвэл SMS дараалалд ороогүй тул SMS тайланг шалгана уу.');
    } catch (e) { setError(e instanceof Error ? e.message : 'Өвчтөн бүртгэхэд алдаа гарлаа.'); }
    finally { setBusy(false); }
  };

  const updateBooking = async (booking: Booking, status: string, cancellationReason = ''): Promise<boolean> => {
    try {
      const result = await api<{ ok: boolean; notificationQueued?: boolean }>(`/api/manage/bookings/${booking.id}`, { method: 'PATCH', body: JSON.stringify({ status, cancellationReason }) });
      refresh();
      if (status === 'cancelled') notify(result.notificationQueued ? 'Захиалга цуцлагдаж, үйлчлүүлэгчид SMS илгээхээр дараалалд орлоо.' : 'Захиалга цуцлагдлаа. SMS илгээгдээгүй байж болзошгүй тул мэдэгдлийн тайланг шалгана уу.');
      else notify(`Захиалгын төлөв: ${statusLabel(status)}`);
      return true;
    } catch (e) { setError(e instanceof Error ? e.message : 'Захиалгын төлөв шинэчилж чадсангүй.'); return false; }
  };

  const submitDoctorCancellation = async (event: FormEvent) => {
    event.preventDefault();
    if (!cancelTarget || cancelReason.trim().length < 3) { setError('Үйлчлүүлэгчид өгөх тайлбарыг 3-аас дээш тэмдэгтээр бичнэ үү.'); return; }
    setBusy(true);
    const done = await updateBooking(cancelTarget, 'cancelled', cancelReason.trim());
    setBusy(false);
    if (done) { setCancelTarget(null); setCancelReason(''); }
  };

  const retryNotification = async (notification: Notification) => {
    try {
      await api(`/api/manage/notifications/${notification.id}/retry`, { method: 'POST', body: '{}' });
      refresh(); notify('SMS дахин илгээх дараалалд орлоо.');
    } catch (e) { setError(e instanceof Error ? e.message : 'SMS дахин илгээж чадсангүй.'); }
  };

  const saveSettings = async (event: FormEvent) => {
    event.preventDefault();
    if (isSuper && !selectedClinicId) { setError('Эмнэлгийн тохиргоо өөрчлөхийн өмнө дээд хэсгээс нэг эмнэлэг сонгоно уу.'); return; }
    setBusy(true);
    try { await api('/api/manage/settings', { method: 'PUT', body: JSON.stringify({ clinicId: isSuper ? selectedClinicId : activeClinicId, settings }) }); notify('Эмнэлгийн тохиргоо хадгалагдлаа.'); }
    catch (e) { setError(e instanceof Error ? e.message : 'Тохиргоо хадгалахад алдаа гарлаа.'); }
    finally { setBusy(false); }
  };

  const updateTypography = (key: TypographyKey, patch: Partial<TypographyItem>) => {
    setBranding((current) => ({ ...current, typography: { ...mergeTypography(current.typography), [key]: { ...mergeTypography(current.typography)[key], ...patch } } }));
  };

  const saveBranding = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true); setError('');
    try {
      const next = { ...branding };
      if (brandingLogoFile) next.logo_url = await uploadMedia('site_logo', brandingLogoFile);
      if (brandingHeroFile) next.hero_background_url = await uploadMedia('site_hero', brandingHeroFile);
      await api('/api/manage/site-branding', { method: 'PUT', body: JSON.stringify({ branding: next }) });
      setBranding(next); setBrandingLogoFile(null); setBrandingHeroFile(null);
      notify('DrTime вебийн өнгө төрх, текст болон зураг шинэчлэгдлээ. Нүүр хуудсыг дахин ачаална уу.');
    } catch (e) { setError(e instanceof Error ? e.message : 'Вэбийн дизайныг хадгалж чадсангүй.'); }
    finally { setBusy(false); }
  };

  const openClinicalNote = async (booking: Booking) => {
    setSelectedBooking(booking); setNote(blankNote()); setSelectedClinicalTemplate(null); setNoteStatus('draft'); setError('');
    try {
      const result = await api<{ note: { payload: NotePayload; status: 'draft' | 'final' } | null; template: ClinicalFormTemplate; initialPayload?: NotePayload }>(`/api/doctor/bookings/${booking.id}/clinical-note`);
      setSelectedClinicalTemplate(result.template);
      setNote({ ...(result.initialPayload ?? {}), ...(result.note?.payload ?? {}) });
      if (result.note?.status) setNoteStatus(result.note.status);
    } catch (e) { setError(e instanceof Error ? e.message : 'Үзлэгийн тэмдэглэл нээж чадсангүй.'); }
  };

  const saveNote = async (status: 'draft' | 'final') => {
    if (!selectedBooking || !selectedClinicalTemplate) return;
    setNoteBusy(true);
    try {
      await api(`/api/doctor/bookings/${selectedBooking.id}/clinical-note`, { method: 'PUT', body: JSON.stringify({ payload: note, status, templateId: selectedClinicalTemplate.id }) });
      setNoteStatus(status); notify(status === 'final' ? 'Үзлэгийн маягт эцэслэн хадгалагдлаа.' : 'Үзлэгийн маягтын мэдээлэл түр хадгалагдлаа.');
    } catch (e) { setError(e instanceof Error ? e.message : 'Тэмдэглэл хадгалах үед алдаа гарлаа.'); }
    finally { setNoteBusy(false); }
  };

  const openPrint = (booking: Booking, payload: NotePayload, template: ClinicalFormTemplate | null) => {
    setPrintBooking(booking); setPrintPayload(payload); setPrintTemplate(template);
  };

  const createClinicalForm = () => { setEditingClinicalFormId(''); setClinicalFormDraft(emptyClinicalForm()); setClinicalFormEditorOpen(true); setError(''); };
  const editClinicalForm = (form: ClinicalFormTemplate) => {
    setEditingClinicalFormId(form.id);
    setClinicalFormDraft({ title: form.title, specialty: form.specialty, description: form.description, is_default: form.is_default === 1, fields: form.fields.map((field) => ({ ...field, options: [...(field.options ?? [])] })) });
    setClinicalFormEditorOpen(true); setError('');
  };
  const cloneClinicalForm = (form: ClinicalFormTemplate) => {
    const specialty = window.prompt('Энэ хуулбар маягтыг аль эмчийн мэргэжилд ашиглах вэ? Staff бүртгэл дэх мэргэжлийн нэрийг яг ижил бичнэ үү.');
    if (!specialty?.trim()) return;
    setEditingClinicalFormId('');
    setClinicalFormDraft({ title: `${form.title} — ${specialty.trim()}`.slice(0, 140), specialty: specialty.trim(), description: form.description, is_default: false, fields: form.fields.map((field) => ({ ...field, options: [...(field.options ?? [])] })) });
    setClinicalFormEditorOpen(true); setError('');
  };
  const saveClinicalForm = async (event: FormEvent) => {
    event.preventDefault();
    if (!activeClinicId) { setError('Эмнэлгээ сонгоно уу.'); return; }
    setBusy(true); setError('');
    try {
      const payload = { ...clinicalFormDraft, clinicId: activeClinicId };
      if (editingClinicalFormId) await api(`/api/manage/clinical-forms/${editingClinicalFormId}`, { method: 'PUT', body: JSON.stringify(payload) });
      else await api('/api/manage/clinical-forms', { method: 'POST', body: JSON.stringify(payload) });
      notify('Үзлэгийн маягт хадгалагдлаа. Эмчийн дараагийн үзлэгт шинэ маягт ашиглагдана.');
      setEditingClinicalFormId(''); setClinicalFormDraft(emptyClinicalForm()); setClinicalFormEditorOpen(false); refresh();
    } catch (e) { setError(e instanceof Error ? e.message : 'Үзлэгийн маягтыг хадгалж чадсангүй.'); }
    finally { setBusy(false); }
  };
  const deactivateClinicalForm = async (form: ClinicalFormTemplate) => {
    if (!window.confirm(`“${form.title}” маягтыг идэвхгүй болгох уу? Өмнө хадгалсан үзлэгийн мэдээлэл устахгүй.`)) return;
    setBusy(true); setError('');
    try {
      await api(`/api/manage/clinical-forms/${form.id}?clinicId=${encodeURIComponent(activeClinicId)}`, { method: 'DELETE', body: JSON.stringify({ clinicId: activeClinicId }) });
      notify('Маягт идэвхгүй боллоо.'); refresh();
    } catch (e) { setError(e instanceof Error ? e.message : 'Маягт идэвхгүй болгож чадсангүй.'); }
    finally { setBusy(false); }
  };


  if (!authChecked) return <div className="gm-overlay"><div className="gm-loading"><HeartPulse size={34} /> Удирдлагын хэсэг ачаалж байна...</div></div>;

  if (!user) return <div className="gm-overlay">
    <section className="gm-login-card">
      <button className="gm-close" onClick={onClose} aria-label="Хаах"><X size={20} /></button>
      <div className="gm-login-mark"><img src="/drtime-192.png" alt="DrTime" /></div>
      <span className="gm-eyebrow">DRTIME MANAGEMENT</span>
      <h1>Ажилтны нэвтрэх хэсэг</h1>
      <p>Эмнэлгийн бүртгэл, цагийн хуваарь болон захиалгаа удирдана.</p>
      <form onSubmit={signIn}>
        <label>Бүртгэлтэй утасны дугаар<input autoComplete="username" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="99112233" inputMode="tel" required /></label>
        <label>Нууц үг<div className="gm-password-wrap"><input autoComplete="current-password" type={showPassword ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Нууц үгээ оруулна уу" required /><button type="button" onClick={() => setShowPassword((v) => !v)}>{showPassword ? <EyeOff size={16} /> : <Eye size={16} />}</button></div></label>
        {loginError && <div className="gm-alert error"><AlertCircle size={16} />{loginError}</div>}
        <button className="gm-primary full" disabled={busy}>{busy ? 'Нэвтэрч байна...' : 'Нэвтрэх'} <ArrowLeft className="gm-arrow-flip" size={16} /></button>
      </form>
      <div className="gm-login-foot"><ShieldCheck size={15} /> Зөвхөн эмнэлгээс эрх олгосон ажилтан нэвтэрнэ.</div>
    </section>
  </div>;

  const saveDoctorSmsPreferences = async () => {
    setDoctorSmsBusy(true); setError(''); setSuccess('');
    try {
      await api('/api/manage/doctor-sms', { method: 'PUT', body: JSON.stringify({
        booking_alerts: Boolean(doctorSmsPreferences.booking_alerts),
        cancellation_alerts: Boolean(doctorSmsPreferences.cancellation_alerts),
        reschedule_alerts: Boolean(doctorSmsPreferences.reschedule_alerts),
        daily_summary: Boolean(doctorSmsPreferences.daily_summary),
      }) });
      setSuccess('SMS мэдэгдлийн тохиргоо хадгалагдлаа.');
    } catch (e) { setError(e instanceof Error ? e.message : 'Тохиргоо хадгалахад алдаа гарлаа.'); }
    finally { setDoctorSmsBusy(false); }
  };
  const testDoctorSms = async () => {
    setDoctorSmsBusy(true); setError(''); setSuccess('');
    try { const result = await api<{ message: string }>('/api/manage/doctor-sms', { method: 'POST' }); setSuccess(result.message); }
    catch (e) { setError(e instanceof Error ? e.message : 'SMS илгээхэд алдаа гарлаа.'); }
    finally { setDoctorSmsBusy(false); }
  };

  const navItems = [
    { id: 'overview', label: 'Ерөнхий хяналт', icon: LayoutDashboard, roles: ['super_admin','clinic_admin','doctor','nurse'] },
    { id: 'clinics', label: 'Эмнэлгүүд', icon: Building2, roles: ['super_admin','clinic_admin'] },
    { id: 'categories', label: 'Эмнэлгийн төрөл', icon: Tags, roles: ['super_admin'] },
    { id: 'staff', label: 'Ажилтнууд', icon: Users, roles: ['super_admin','clinic_admin'] },
    { id: 'services', label: 'Үйлчилгээ', icon: BriefcaseMedical, roles: ['super_admin','clinic_admin'] },
    { id: 'schedule', label: 'Цагийн хуваарь', icon: CalendarClock, roles: ['super_admin','clinic_admin','doctor'] },
    { id: 'doctor-sms', label: 'Миний SMS тохиргоо', icon: Bell, roles: ['doctor'] },
    { id: 'prescriptions', label: 'ЭМИЙН ЖОР', icon: FileText, roles: ['doctor'] },
    { id: 'bookings', label: 'Цаг захиалгууд', icon: ClipboardList, roles: ['super_admin','clinic_admin','doctor','nurse'] },
    { id: 'notifications', label: 'SMS мэдэгдэл', icon: Bell, roles: ['super_admin','clinic_admin'] },
    { id: 'audit', label: 'Өөрчлөлтийн түүх', icon: History, roles: ['super_admin','clinic_admin'] },
    { id: 'clinical-forms', label: 'Үзлэгийн маягт', icon: FileText, roles: ['super_admin','clinic_admin'] },
    { id: 'settings', label: 'Эмнэлгийн тохиргоо', icon: Settings, roles: ['super_admin','clinic_admin'] },
    { id: 'branding', label: 'Вэбийн өнгө төрх', icon: Palette, roles: ['super_admin'] },
  ].filter((item) => item.roles.includes(user.role));

  return <div className="gm-overlay gm-dashboard-overlay">
    <div className="gm-dashboard">
      <aside className="gm-sidebar">
        <div className="gm-side-brand"><span className="gm-side-brand-mark"><img src="/drtime-192.png" alt="DrTime" /></span><div><b>DrTime</b><small>Эмнэлгийн цаг бүртгэл</small></div></div>
        <div className="gm-side-label">ҮНДСЭН ЦЭС</div>
        <nav className="gm-side-nav">
          {navItems.map((item) => <button key={item.id} className={tab === item.id ? 'active' : ''} onClick={() => { setTab(item.id); setSelectedBooking(null); }}><item.icon size={18} /><span>{item.label}</span>{tab === item.id && <i />}</button>)}
        </nav>
        <div className="gm-side-bottom"><div className="gm-user-chip"><div className="gm-user-avatar">{user.fullName.slice(0, 1)}</div><div><b>{user.fullName}</b><small>{roleName(user.role)}</small></div></div><button className="gm-logout" onClick={() => void signOut()}><LogOut size={16} /> Гарах</button></div>
      </aside>
      <main className="gm-main">
        <header className="gm-topbar">
          <div><span className="gm-eyebrow">ӨМНӨГОВЬ АЙМАГ · DRTIME</span><h1>{navItems.find((item) => item.id === tab)?.label ?? 'Удирдлага'}</h1></div>
          <div className="gm-top-actions">{(isSuper || (user.role === 'doctor' && clinics.length > 1)) && clinics.length > 0 && <label className="gm-clinic-switch"><Building2 size={15} /><select value={isSuper ? selectedClinicId : activeClinicId} onChange={(e) => setSelectedClinicId(e.target.value)}>{isSuper && <option value="">Бүх эмнэлэг</option>}{clinics.map((clinic) => <option key={clinic.id} value={clinic.id}>{clinic.name}</option>)}</select></label>}<button className="gm-secondary gm-top-tool-button" onClick={() => setHelpOpen(true)} title="Хэрэглэх заавар" aria-label="Заавар"><BookOpen size={15} /> Заавар</button><button className="gm-secondary gm-top-tool-button" onClick={() => void openProfile()} title="Өөрийн мэдээлэл" aria-label="Миний мэдээлэл"><CircleUserRound size={15} /> Миний мэдээлэл</button><button className="gm-icon-button" onClick={refresh} title="Шинэчлэх"><RefreshCw size={17} /></button><button className="gm-close-dashboard" onClick={onClose}><X size={18} /> Нүүр хуудас</button></div>
        </header>
        {error && <div className="gm-alert error gm-page-alert"><AlertCircle size={16} />{error}<button onClick={() => setError('')}><X size={14} /></button></div>}
        {success && <div className="gm-alert success gm-page-alert"><CheckCircle2 size={16} />{success}</div>}
        {(['doctor', 'nurse'] as Role[]).includes(user.role) && !user.phoneVerifiedAt && <section className="gm-phone-verify">
          <div className="gm-phone-verify-icon"><Phone size={19} /></div>
          <div className="gm-phone-verify-copy"><b>Бүртгэлтэй утасны дугаараа баталгаажуулна уу</b><span>{user.phone} дугаарт код илгээж баталгаажуулах хүртэл шинэ захиалгын SMS мэдэгдэл очихгүй.</span></div>
          {!staffPhoneChallengeId ? <button className="gm-primary" onClick={() => void requestStaffPhoneVerification()} disabled={staffPhoneBusy}>{staffPhoneBusy ? 'Илгээж байна...' : 'Код илгээх'}</button> : <form className="gm-phone-verify-form" onSubmit={verifyStaffPhone}><input aria-label="Баталгаажуулах код" inputMode="numeric" autoComplete="one-time-code" maxLength={6} pattern="[0-9]{6}" placeholder="6 оронтой код" value={staffPhoneCode} onChange={(e) => setStaffPhoneCode(e.target.value.replace(/\D/g, '').slice(0, 6))} required /><button className="gm-primary" disabled={staffPhoneBusy || staffPhoneCode.length !== 6}>{staffPhoneBusy ? 'Шалгаж байна...' : 'Баталгаажуулах'}</button><button type="button" className="gm-secondary" onClick={() => { setStaffPhoneChallengeId(''); setStaffPhoneCode(''); }}>Болих</button></form>}
          <small>Код 5 минут хүчинтэй. Нууц кодоо бусдад дамжуулахгүй.</small>
        </section>}

        {tab === 'overview' && <section className="gm-page-content">
          <div className="gm-welcome"><div><span className="gm-eyebrow">ТАВТАЙ МОРИЛ</span><h2>{user.fullName}</h2><p>{isSuper ? 'DrTime системийн бүх эмнэлгийн үйл ажиллагааг нэг дор удирдана.' : 'Өөрийн эмнэлгийн цаг захиалга, ажилтан, үйлчилгээний мэдээллээ удирдана.'}</p></div><div className="gm-welcome-art"><HeartPulse size={42} /></div></div>
          <div className="gm-stats-grid">
            <Metric icon={<Building2 />} label="Эмнэлэг" value={overview?.clinics ?? 0} tone="mint" />
            <Metric icon={<Stethoscope />} label="Эмч" value={overview?.doctors ?? 0} tone="blue" />
            <Metric icon={<CalendarDays />} label="Өнөөдрийн захиалга" value={overview?.todayBookings ?? 0} tone="purple" />
            <Metric icon={<Clock3 />} label="Ирээдүйн захиалга" value={overview?.upcomingBookings ?? 0} tone="orange" />
          </div>
          <div className="gm-overview-grid"><div className="gm-panel"><div className="gm-panel-heading"><div><h3>Өнөөдрийн ажлын тойм</h3><p>Системийн хамгийн чухал үзүүлэлтүүд</p></div><Activity size={19} /></div><div className="gm-summary-list"><div><span>Үзлэг дууссан</span><b>{overview?.completedBookings ?? 0}</b></div><div><span>Ирээдүйд товлосон</span><b>{overview?.upcomingBookings ?? 0}</b></div><div><span>SMS илгээлтийн алдаа</span><b className={(overview?.failedNotifications ?? 0) ? 'text-danger' : ''}>{overview?.failedNotifications ?? 0}</b></div></div></div><div className="gm-panel gm-security-card"><ShieldCheck size={27} /><h3>Мэдээллийн хамгаалалт</h3><p>Эмнэлгийн тэмдэглэл сервер талд шифрлэгдэж, эрхийн түвшин болон үйлдлийн аудитын бүртгэлээр хамгаалагдана.</p><span><CheckCircle2 size={15} /> Эрхийн шалгалт идэвхтэй</span><span><CheckCircle2 size={15} /> Session cookie хамгаалалттай</span></div></div>
        </section>}

        {tab === 'clinics' && <section className="gm-page-content gm-two-col">
          <div className="gm-panel"><PanelTitle title={editingClinicId ? 'Эмнэлгийн мэдээлэл засах' : 'Шинэ эмнэлэг бүртгэх'} subtitle="Эмнэлгийн олон нийтэд харагдах танилцуулга, өнгө төрх" />
            <form className="gm-form" onSubmit={saveClinic}>
              <div className="gm-form-grid"><Field label="Эмнэлгийн нэр"><input value={clinicForm.name ?? ''} onChange={(e) => setClinicForm({ ...clinicForm, name: e.target.value })} required /></Field><Field label="URL нэр (slug)"><input value={clinicForm.slug ?? ''} onChange={(e) => setClinicForm({ ...clinicForm, slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-') })} placeholder="gobi-dental" required /></Field><Field label="Эмнэлгийн төрөл"><select value={clinicForm.category ?? ''} onChange={(e) => setClinicForm({ ...clinicForm, category: e.target.value })} required><option value="">Төрөл сонгох</option>{clinicCategories.filter((category) => category.is_active === 1 || category.name === clinicForm.category).map((category) => <option key={category.id} value={category.name}>{category.name}</option>)}</select></Field><Field label="Утас"><input value={clinicForm.phone ?? ''} onChange={(e) => setClinicForm({ ...clinicForm, phone: e.target.value })} /></Field></div>
              <Field label="Товч танилцуулга"><input value={clinicForm.short_description ?? ''} onChange={(e) => setClinicForm({ ...clinicForm, short_description: e.target.value })} maxLength={240} /></Field>
              <Field label="Дэлгэрэнгүй танилцуулга"><textarea rows={3} value={clinicForm.description ?? ''} onChange={(e) => setClinicForm({ ...clinicForm, description: e.target.value })} /></Field>
              <Field label="Хаяг"><input value={clinicForm.address ?? ''} onChange={(e) => setClinicForm({ ...clinicForm, address: e.target.value })} /></Field>
              <div className="gm-form-grid"><Field label="Үндсэн өнгө"><input type="color" value={clinicForm.theme_primary ?? '#1167d5'} onChange={(e) => setClinicForm({ ...clinicForm, theme_primary: e.target.value })} /></Field><Field label="Google Maps байршлын холбоос"><input value={clinicForm.google_maps_url ?? ''} onChange={(e) => setClinicForm({ ...clinicForm, google_maps_url: e.target.value })} placeholder="https://maps.google.com/..." /></Field><Field label="Facebook Page холбоос"><input value={clinicForm.facebook_url ?? ''} onChange={(e) => setClinicForm({ ...clinicForm, facebook_url: e.target.value })} placeholder="https://facebook.com/..." /></Field></div>
              <div className="gm-form-grid"><Field label="Эмнэлгийн лого — зургийн холбоос"><input type="text" inputMode="url" autoComplete="url" value={clinicForm.logo_url ?? ''} onChange={(e) => setClinicForm({ ...clinicForm, logo_url: e.target.value.trim() })} placeholder="https://example.mn/images/logo.png" /></Field><Field label="Эмнэлгийн нүүр зураг — зургийн холбоос"><input type="text" inputMode="url" autoComplete="url" value={clinicForm.cover_url ?? ''} onChange={(e) => setClinicForm({ ...clinicForm, cover_url: e.target.value.trim() })} placeholder="https://example.mn/images/cover.jpg" /></Field></div>
              <div className="gm-upload-previews">{clinicForm.logo_url && <div><img src={clinicForm.logo_url} alt="Эмнэлгийн лого" /><small>Логоны урьдчилсан харагдац</small></div>}{clinicForm.cover_url && <div className="cover-preview"><img src={clinicForm.cover_url} alt="Эмнэлгийн нүүр зураг" /><small>Нүүр зургийн урьдчилсан харагдац</small></div>}</div>
              <div className="gm-form-hint"><Link2 size={15} /> Зургийн шууд холбоос оруулна. https:// холбоос ашиглах бөгөөд зураг байршуулсан сайт гаднаас нээлттэй байх шаардлагатай.</div>
              <label className="gm-check"><input type="checkbox" checked={Number(clinicForm.is_published) === 1} onChange={(e) => setClinicForm({ ...clinicForm, is_published: e.target.checked ? 1 : 0 })} /> Нүүр хуудсанд нийтлэх</label>
              <div className="gm-form-actions"><button type="submit" className="gm-primary" disabled={busy}><Save size={16} />{busy ? 'Хадгалж байна...' : 'Хадгалах'}</button>{editingClinicId && <button type="button" className="gm-secondary" onClick={() => { setClinicForm(blankClinic()); setEditingClinicId(''); }}>Болих</button>}</div>
            </form>
          </div>
          <div className="gm-panel"><PanelTitle title="Бүртгэлтэй эмнэлгүүд" subtitle={`${clinics.length} эмнэлэг`} />
            <div className="gm-list">{clinics.map((clinic) => <div className="gm-list-row" key={clinic.id}><div className="gm-list-avatar" style={{ background: 'var(--dt-secondary)', color: 'var(--dt-primary)' }}><Building2 size={19} /></div><div className="gm-list-main"><b>{clinic.name}</b><span>{clinic.category} · {clinic.slug}</span></div><StatusPill status={clinic.is_published ? 'published' : 'draft'} /><button className="gm-small-button" onClick={() => { setClinicForm({ ...clinic }); setEditingClinicId(clinic.id); }}>Засах</button></div>)}</div>
          </div>
        </section>}

        {tab === 'categories' && isSuper && <section className="gm-page-content gm-two-col">
          <div className="gm-panel"><PanelTitle title={editingCategoryId ? 'Эмнэлгийн төрөл засах' : 'Шинэ төрөл нэмэх'} subtitle="Эмнэлгүүдийн ангиллыг системийн админ удирдана." />
            <form className="gm-form" onSubmit={saveCategory}>
              <Field label="Эмнэлгийн төрлийн нэр"><input value={categoryName} onChange={(e) => setCategoryName(e.target.value)} placeholder="Жишээ: Арьс, харшлын эмнэлэг" maxLength={80} required /></Field>
              <div className="gm-form-actions"><button type="submit" className="gm-primary" disabled={busy}><Save size={16} />{editingCategoryId ? 'Өөрчлөлт хадгалах' : 'Төрөл нэмэх'}</button>{editingCategoryId && <button type="button" className="gm-secondary" onClick={() => { setEditingCategoryId(''); setCategoryName(''); }}>Болих</button>}</div>
            </form>
          </div>
          <div className="gm-panel"><PanelTitle title="Эмнэлгийн төрлүүд" subtitle={`${clinicCategories.filter((item) => item.is_active === 1).length} идэвхтэй төрөл`} />
            <div className="gm-list">{clinicCategories.map((category) => <div className="gm-list-row" key={category.id}><div className="gm-list-avatar"><Tags size={18} /></div><div className="gm-list-main"><b>{category.name}</b><span>{category.is_active ? 'Эмнэлэг бүртгэхэд сонгож болно' : 'Идэвхгүй'}</span></div><StatusPill status={category.is_active ? 'active' : 'inactive'} />{<button className="gm-small-button" onClick={() => { setEditingCategoryId(category.id); setCategoryName(category.name); }}>Засах</button>}{category.is_active === 1 ? <button className="gm-small-button danger" onClick={() => void deactivateCategory(category)}>Идэвхгүй болгох</button> : <button className="gm-small-button" onClick={() => void activateCategory(category)}>Идэвхжүүлэх</button>}</div>)}</div>
          </div>
        </section>}

        {tab === 'staff' && <section className="gm-page-content gm-two-col">
          <div className="gm-panel"><PanelTitle title={editingStaffId ? 'Ажилтны мэдээлэл засах' : 'Ажилтан бүртгэх'} subtitle="Эмч, сувилагч, эмнэлгийн админы эрх үүсгэх" />
            <form className="gm-form" onSubmit={saveStaff}>
              {isSuper && <Field label="Эмнэлэг"><select value={staffForm.clinic_id || activeClinicId} onChange={(e) => setStaffForm({ ...staffForm, clinic_id: e.target.value })} required><option value="">Эмнэлэг сонгоно уу</option>{clinics.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>}
              <div className="gm-form-grid"><Field label="Эрх"><select disabled={Boolean(editingStaffId)} value={staffForm.role} onChange={(e) => setStaffForm({ ...staffForm, role: e.target.value as typeof staffForm.role })}><option value="doctor">Эмч</option><option value="nurse">Туслах сувилагч</option>{isSuper && <option value="clinic_admin">Эмнэлгийн админ</option>}</select></Field><Field label="Бүтэн нэр"><input value={staffForm.full_name} onChange={(e) => setStaffForm({ ...staffForm, full_name: e.target.value })} required /></Field><Field label="Утасны дугаар"><input value={staffForm.phone} onChange={(e) => setStaffForm({ ...staffForm, phone: e.target.value })} placeholder="99112233" required /></Field><Field label={editingStaffId ? "Шинэ нууц үг (заавал биш)" : "Анхны нууц үг (шинэ эмчид)"}><input type="password" value={staffForm.password} onChange={(e) => setStaffForm({ ...staffForm, password: e.target.value })} minLength={editingStaffId || staffForm.role === 'doctor' ? 0 : 10} placeholder={editingStaffId ? "Хоосон үлдээвэл өөрчлөхгүй" : staffForm.role === 'doctor' ? "Өмнө бүртгэлтэй эмч бол хоосон үлдээнэ" : "10-аас дээш тэмдэгт"} /></Field></div>
              {staffForm.role === 'doctor' && <><div className="gm-form-grid"><Field label="Мэргэжил"><input value={staffForm.specialty} onChange={(e) => setStaffForm({ ...staffForm, specialty: e.target.value })} /></Field><Field label="Туршлага (жил)"><input type="number" min="0" max="60" value={staffForm.experience_years} onChange={(e) => setStaffForm({ ...staffForm, experience_years: Number(e.target.value) })} /></Field><Field label="Эмчийн зураг — зургийн холбоос"><input type="text" inputMode="url" autoComplete="url" value={staffForm.photo_url} onChange={(e) => setStaffForm({ ...staffForm, photo_url: e.target.value.trim() })} placeholder="https://example.mn/images/doctor.jpg" /></Field></div>{staffForm.photo_url && <div className="gm-upload-previews doctor-upload-preview"><div><img src={staffForm.photo_url} alt="Эмчийн зураг" /><small>Эмчийн зургийн урьдчилсан харагдац</small></div></div>}<Field label="Эмчийн танилцуулга"><textarea rows={2} value={staffForm.bio} onChange={(e) => setStaffForm({ ...staffForm, bio: e.target.value })} /></Field></>}
              <div className="gm-form-hint"><ShieldCheck size={15} /> {editingStaffId ? "Эрхийн төрлийг энэ хэсгээс өөрчлөхгүй. Шинэ нууц үг оруулахгүй бол одоогийн нууц үг хэвээр үлдэнэ." : "Түр нууц үгийг ажилтанд аюулгүй сувгаар дамжуулж, анх нэвтрэхэд солихыг зөвлөнө."}</div>
              {staffForm.role === 'doctor' && !editingStaffId && <div className="gm-form-hint"><Users size={15} /> Эмч DrTime-д өөр эмнэлэгт өмнө нь бүртгэлтэй бол яг ижил утасны дугаарыг оруулна. Нууц үгийг хоосон үлдээнэ. Шинэ эрх үүсэхгүй; эмч нэг нэвтрэх эрхээр эмнэлэг бүрийн ажлын өдөр, цагийн хуваариа тус тусад нь удирдана.</div>}<div className="gm-form-actions"><button className="gm-primary" disabled={busy}><Save size={16} /> {editingStaffId ? 'Өөрчлөлт хадгалах' : 'Ажилтан бүртгэх'}</button>{editingStaffId && <button type="button" className="gm-secondary" onClick={() => { setEditingStaffId(''); setStaffForm((v) => ({ ...v, full_name: '', phone: '', password: '', surname: '', given_name: '', specialty: '', bio: '', photo_url: '' })); }}>Болих</button>}</div>
            </form>
          </div>
          <div className="gm-panel"><PanelTitle title="Ажилтнуудын жагсаалт" subtitle={`${staff.length} бүртгэл · Өөрөө бүртгүүлсэн эмчийн хүсэлтийг шалгаад идэвхжүүлнэ`} /><div className="gm-list">{staff.map((person) => <div className="gm-list-row" key={person.id}><div className="gm-list-avatar"><UserRound size={18} /></div><div className="gm-list-main"><b>{person.full_name}</b><span>{roleName(person.role)}{person.specialty ? ` · ${person.specialty}` : ''} · <a className="gm-phone-link" href={`tel:${person.phone.replace(/[^+\d]/g, '')}`}>{person.phone}</a></span>{person.role === 'doctor' && !person.is_active && <span className="gm-phone-status unverified">Шинэ бүртгэл · Админы зөвшөөрөл хүлээж байна</span>}{['doctor','nurse'].includes(person.role) && <span className={person.phone_verified_at ? 'gm-phone-status verified' : 'gm-phone-status unverified'}>{person.phone_verified_at ? 'Утас баталгаажсан' : 'Утас баталгаажаагүй · SMS очихгүй'}</span>}</div><StatusPill status={person.is_active ? 'active' : 'inactive'} />{isAdmin && <button className="gm-small-button" onClick={() => editStaff(person)}>Засах</button>}{isAdmin && <button className="gm-small-button" onClick={() => void setStaffActive(person, !person.is_active)}>{person.is_active ? 'Идэвхгүй' : 'Идэвхжүүлэх'}</button>}</div>)}</div></div>
        </section>}

        {tab === 'services' && <section className="gm-page-content gm-two-col">
          <div className="gm-panel"><PanelTitle title={editingServiceId ? 'Үйлчилгээ засах' : 'Үйлчилгээ нэмэх'} subtitle="Үнэ, үргэлжлэх хугацааг эмнэлэг бүрээр тохируулна" />
            <form className="gm-form" onSubmit={saveService}>
              {isSuper && <Field label="Эмнэлэг"><select value={serviceForm.clinic_id || activeClinicId} onChange={(e) => setServiceForm({ ...serviceForm, clinic_id: e.target.value })}><option value="">Эмнэлэг сонгоно уу</option>{clinics.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>}
              <Field label="Үйлчилгээний нэр"><input value={serviceForm.name} onChange={(e) => setServiceForm({ ...serviceForm, name: e.target.value })} required /></Field>
              <Field label="Тайлбар"><textarea rows={2} value={serviceForm.description} onChange={(e) => setServiceForm({ ...serviceForm, description: e.target.value })} /></Field>
              <div className="gm-form-grid"><Field label="Үзлэгийн хугацаа (минут)"><select value={serviceForm.duration_minutes} onChange={(e) => setServiceForm({ ...serviceForm, duration_minutes: Number(e.target.value) })}>{[15,20,30,45,60,90,120].map((n) => <option key={n}>{n}</option>)}</select></Field><Field label="Үнэ (₮)"><input type="number" min="0" value={serviceForm.price_mnt} onChange={(e) => setServiceForm({ ...serviceForm, price_mnt: Number(e.target.value) })} /></Field></div>
              <Field label="Цаг захиалгын хэлбэр"><select value={serviceForm.booking_mode} onChange={(e) => setServiceForm({ ...serviceForm, booking_mode: e.target.value as typeof serviceForm.booking_mode, doctor_id: e.target.value === 'doctor' ? serviceForm.doctor_id : '' })}><option value="doctor">Тодорхой эмчээр цаг авах</option><option value="any_doctor">Бүх эмчид нээлттэй</option><option value="service">Үйлчилгээний нэрээр цаг авах</option></select></Field>
              {serviceForm.booking_mode === 'doctor' && <Field label="Хариуцах эмч"><select value={serviceForm.doctor_id} onChange={(e) => setServiceForm({ ...serviceForm, doctor_id: e.target.value })} required><option value="">Эмч сонгоно уу</option>{doctors.filter((d) => !isSuper || d.clinic_id === (serviceForm.clinic_id || activeClinicId)).map((d) => <option key={d.doctor_id} value={d.doctor_id!}>{d.full_name}</option>)}</select></Field>}
              {serviceForm.booking_mode === 'service' && <div className="gm-form-hint"><CalendarClock size={15} /> Үйлчилгээний өөрийн ажлын өдөр, цагийн хуваарь үүсгэнэ. Үйлчлүүлэгчид эмч сонголгүй үйлчилгээний нэрээр харагдана.</div>}
              <div className="gm-form-actions"><button className="gm-primary" disabled={busy}><Save size={16} /> {editingServiceId ? 'Өөрчлөлт хадгалах' : 'Үйлчилгээ нэмэх'}</button>{editingServiceId && <button type="button" className="gm-secondary" onClick={() => { setEditingServiceId(''); setServiceForm((v) => ({ ...v, name: '', description: '', price_mnt: 0 })); }}>Болих</button>}</div>
            </form>
          </div>
          <div className="gm-panel"><PanelTitle title="Үйлчилгээний жагсаалт" subtitle={`${services.filter((s) => s.is_active).length} идэвхтэй үйлчилгээ`} /><div className="gm-list">{services.map((service) => <div className="gm-list-row" key={service.id}><div className="gm-list-avatar"><BriefcaseMedical size={18} /></div><div className="gm-list-main"><b>{service.name}</b><span>{service.clinic_name ? `${service.clinic_name} · ` : ''}{service.duration_minutes} минут · {money(service.price_mnt)} · {service.doctor_id ? 'Тодорхой эмчээр' : service.booking_resource_id ? 'Үйлчилгээний нэрээр' : 'Бүх эмчид нээлттэй'}</span></div><StatusPill status={service.is_active ? 'active' : 'inactive'} />{service.is_active && <button className="gm-small-button" onClick={() => editService(service)}>Засах</button>}{service.is_active ? <button className="gm-small-button danger" onClick={() => void deactivateService(service)}>Хаах</button> : null}</div>)}</div></div>
        </section>}

        {tab === 'schedule' && <section className="gm-page-content"><div className="gm-panel"><PanelTitle title={user.role === 'doctor' ? 'Миний ажлын хуваарь' : 'Эмч, үйлчилгээний ажлын хуваарь'} subtitle="Эмч эсвэл бие даасан үйлчилгээ сонгоод сарын ажиллах өдрүүд, долоо хоногийн цагийн хуваарийг тусад нь тохируулна. Тэмдэглээгүй өдөр сул цаг үүсэхгүй." />
          <div className="gm-schedule-toolbar">{user.role === 'doctor' ? <div className="gm-my-schedule-owner"><CalendarClock size={17} /><div><b>{user.fullName}</b><small>Зөвхөн таны өөрийн эмчийн хуваарь</small></div></div> : <Field label="Эмч эсвэл үйлчилгээ сонгох"><select value={selectedDoctorId} onChange={(e) => setSelectedDoctorId(e.target.value)}><option value="">Сонгоно уу</option>{doctors.filter((d) => !isSuper || d.clinic_id === activeClinicId).map((d) => <option key={d.doctor_id} value={d.doctor_id!}>{d.full_name} {d.specialty ? `— ${d.specialty}` : ''}</option>)}{serviceScheduleResources.map((service) => <option key={`service-${service.id}`} value={service.booking_resource_id!}>Үйлчилгээ: {service.name}</option>)}</select></Field>}<button className="gm-secondary" onClick={() => setScheduleRows(defaultSchedules())}><RefreshCw size={15} /> Жишиг цаг</button></div>
          <div className="gm-workdays-panel">
            <div className="gm-workdays-toolbar">
              <div><b><CalendarDays size={17} /> Ажиллах өдрөө календарьт тэмдэглэх</b><small>Ногоон өнгөтэй өдөр захиалга авах өдөр болно. Саарал өдөрт цаг үүсэхгүй.</small></div>
              <div className="gm-workdays-month"><button type="button" aria-label="Өмнөх сар" disabled={scheduleMonth <= currentScheduleMonth()} onClick={() => setScheduleMonth((value) => shiftScheduleMonth(value, -1))}>‹</button><strong>{new Intl.DateTimeFormat('mn-MN', { month: 'long', year: 'numeric', timeZone: 'Asia/Ulaanbaatar' }).format(new Date(`${scheduleMonth}-15T12:00:00+08:00`))}</strong><button type="button" aria-label="Дараагийн сар" onClick={() => setScheduleMonth((value) => shiftScheduleMonth(value, 1))}>›</button></div>
            </div>
            {workingDaysLoading ? <div className="gm-workdays-loading"><RefreshCw className="gm-spin" size={16} /> Календарь ачаалж байна...</div> : <>
              <div className="gm-workday-grid gm-workday-weeknames">{['Ня','Да','Мя','Лх','Пү','Ба','Бя'].map((label) => <span key={label}>{label}</span>)}</div>
              <div className="gm-workday-grid">
                {Array.from({ length: new Date(Date.UTC(Number(scheduleMonth.slice(0, 4)), Number(scheduleMonth.slice(5, 7)) - 1, 1)).getUTCDay() }, (_, index) => <span className="gm-workday-empty" key={`empty-${index}`} />)}
                {Array.from({ length: new Date(Date.UTC(Number(scheduleMonth.slice(0, 4)), Number(scheduleMonth.slice(5, 7)), 0)).getUTCDate() }, (_, index) => {
                  const date = `${scheduleMonth}-${String(index + 1).padStart(2, '0')}`;
                  const selected = workingDates.includes(date);
                  const disabled = date < todayMongolia() || date > addIsoDays(todayMongolia(), 180);
                  return <button type="button" key={date} className={`gm-workday-cell ${selected ? 'selected' : ''}`} disabled={disabled || workingDaysLoading || scheduleLoading} aria-pressed={selected} onClick={() => {
                    setWorkingDates((values) => selected ? values.filter((value) => value !== date) : [...values, date].sort());
                    if (!selected) {
                      const weekday = new Date(`${date}T12:00:00Z`).getUTCDay();
                      setScheduleRows((rows) => rows.map((row) => row.weekday === weekday ? { ...row, is_active: true } : row));
                    }
                  }}><strong>{index + 1}</strong>{selected && <small>Ажиллана</small>}</button>;
                })}
              </div>
              <div className="gm-workdays-footer"><span><b>{workingDates.length}</b> өдөр сонгосон · Өнөөдрөөс хойш 180 хоног хүртэл</span><span>Өдрүүдийг доорх “Хуваарь хадгалах” товчоор хамт хадгална.</span></div>
            </>}
          </div>
          <div className="gm-schedule-template-note"><b>Цагийн загвар</b><span>Календарьт тэмдэглэсэн огнооны гарагт доорх “Ажиллах” сонголт асаалттай байж, эхлэх/дуусах цаг тохирсон үед л сул цаг үүснэ.</span></div>
          {scheduleLoading ? <div className="gm-empty"><RefreshCw className="gm-spin" /> Хуваарь ачаалж байна...</div> : <div className="gm-schedule-table"><div className="gm-schedule-head"><span>Өдөр</span><span>Ажиллах</span><span>Эхлэх</span><span>Дуусах</span><span>Завсарлага</span><span>Үзлэг</span></div>{scheduleRows.map((row) => <div className={`gm-schedule-row ${row.is_active ? '' : 'disabled'}`} key={row.weekday}><b>{dayNames[row.weekday]}</b><label className="gm-switch"><input type="checkbox" checked={row.is_active} onChange={(e) => setScheduleRows((rows) => rows.map((r) => r.weekday === row.weekday ? { ...r, is_active: e.target.checked } : r))} /><span /></label><input type="time" value={row.start_time} disabled={!row.is_active} onChange={(e) => setScheduleRows((rows) => rows.map((r) => r.weekday === row.weekday ? { ...r, start_time: e.target.value } : r))} /><input type="time" value={row.end_time} disabled={!row.is_active} onChange={(e) => setScheduleRows((rows) => rows.map((r) => r.weekday === row.weekday ? { ...r, end_time: e.target.value } : r))} /><div className="gm-break-fields gm-break-optional"><label className="gm-check gm-break-toggle"><input type="checkbox" checked={Boolean(row.break_start && row.break_end)} disabled={!row.is_active} onChange={(e) => setScheduleRows((rows) => rows.map((r) => r.weekday === row.weekday ? { ...r, break_start: e.target.checked ? '13:00' : '', break_end: e.target.checked ? '14:00' : '' } : r))} />Цайны завсарлага</label><input type="time" aria-label={`${dayNames[row.weekday]} цайны цаг эхлэх`} value={row.break_start} disabled={!row.is_active || !row.break_start || !row.break_end} onChange={(e) => setScheduleRows((rows) => rows.map((r) => r.weekday === row.weekday ? { ...r, break_start: e.target.value } : r))} /><span>–</span><input type="time" aria-label={`${dayNames[row.weekday]} цайны цаг дуусах`} value={row.break_end} disabled={!row.is_active || !row.break_start || !row.break_end} onChange={(e) => setScheduleRows((rows) => rows.map((r) => r.weekday === row.weekday ? { ...r, break_end: e.target.value } : r))} /></div><select value={row.slot_minutes} disabled={!row.is_active} onChange={(e) => setScheduleRows((rows) => rows.map((r) => r.weekday === row.weekday ? { ...r, slot_minutes: Number(e.target.value) } : r))}>{[10,15,20,30,45,60].map((n) => <option key={n} value={n}>{n} мин</option>)}</select></div>)}</div>}
          <div className="gm-panel-footer"><span>Сул цаг нь үйлчилгээний үргэлжлэх хугацаа болон бүртгэгдсэн захиалгыг харгалзана.</span><button className="gm-primary" onClick={() => void saveSchedule()} disabled={busy || workingDaysLoading || scheduleLoading || !selectedDoctorId}><Save size={16} /> Хуваарь хадгалах</button></div>
        </div></section>}

        {tab === 'bookings' && <section className="gm-page-content"><div className="gm-panel"><div className="gm-bookings-toolbar"><PanelTitle title="Цаг захиалгын бүртгэл" subtitle="Анх нэвтрэхэд өнөөдрөөс эхлэн 7 хоногийн хугацааг харуулна. Огноог өөрчилж болно." /><div className="gm-booking-filters"><label className="gm-date-filter"><span>Эхлэх өдөр</span><input aria-label="Эхлэх өдөр" type="date" value={bookingFromDate} max={bookingToDate || undefined} onChange={(e) => setBookingFromDate(e.target.value)} /></label><label className="gm-date-filter"><span>Дуусах өдөр</span><input aria-label="Дуусах өдөр" type="date" value={bookingToDate} min={bookingFromDate || undefined} onChange={(e) => setBookingToDate(e.target.value)} /></label><button type="button" className="gm-small-button" onClick={() => { setBookingFromDate(''); setBookingToDate(''); }}>Огноо арилгах</button></div></div>
          {user.role === 'doctor' && <div className="gm-patient-register"><div className="gm-patient-register-heading"><div><h3>Өвчтөн бүртгэж үзлэгийн цаг олгох</h3><p>{activeClinic?.name ?? 'Сонгосон эмнэлэг'} · Таны тэмдэглэсэн ажиллах өдөр, сул цаг дээр бүртгэнэ.</p></div><Stethoscope size={22} /></div><form className="gm-form" onSubmit={submitPatientEntry}><div className="gm-form-grid"><Field label="Өвчтөний овог, нэр"><input value={patientEntryForm.patient_name} onChange={(e) => setPatientEntryForm((current) => ({ ...current, patient_name: e.target.value }))} maxLength={100} placeholder="Жишээ: Бат Болд" required /></Field><Field label="Өвчтөний утас"><input value={patientEntryForm.patient_phone} onChange={(e) => setPatientEntryForm((current) => ({ ...current, patient_phone: e.target.value.replace(/\D/g, '').slice(0, 8) }))} inputMode="tel" maxLength={8} pattern="[5-9][0-9]{7}" placeholder="99112233" required /></Field><Field label="Үзлэгийн үйлчилгээ"><select value={patientEntryForm.service_id} onChange={(e) => setPatientEntryForm((current) => ({ ...current, service_id: e.target.value, time: '' }))} required><option value="">Үйлчилгээ сонгох</option>{doctorServices.map((service) => <option key={service.id} value={service.id}>{service.name} · {service.duration_minutes} мин</option>)}</select></Field><Field label="Үзлэгийн өдөр"><input type="date" min={todayMongolia()} value={patientEntryForm.date} onChange={(e) => setPatientEntryForm((current) => ({ ...current, date: e.target.value, time: '' }))} required /></Field><Field label="Боломжтой цаг"><select value={patientEntryForm.time} onChange={(e) => setPatientEntryForm((current) => ({ ...current, time: e.target.value }))} disabled={!patientEntryForm.service_id || patientEntrySlotsLoading || !patientEntrySlots.length} required><option value="">{patientEntrySlotsLoading ? 'Сул цаг ачаалж байна...' : patientEntrySlots.length ? 'Цаг сонгоно уу' : 'Сул цаг байхгүй'}</option>{patientEntrySlots.map((slot) => <option key={slot} value={slot}>{slot}</option>)}</select></Field></div>{patientEntrySlotsMessage && !patientEntrySlots.length && <div className="gm-patient-slot-message" role="status">{patientEntrySlotsMessage}</div>}<div className="gm-patient-register-footer"><span>Таны утасны дугаар баталгаажсан үед өвчтөний нэр, үзлэгийн огноо, цагтай SMS таны дугаарт илгээгдэхээр дараалалд орно.</span><button className="gm-primary" disabled={busy || patientEntrySlotsLoading || !doctorServices.length || !patientEntrySlots.length || !patientEntryForm.time}><Users size={16} /> {busy ? 'Бүртгэж байна...' : 'Өвчтөн бүртгэж цаг олгох'}</button></div></form></div>}
          {bookingsLoading ? <div className="gm-empty"><RefreshCw className="gm-spin" size={19} /> Захиалгууд ачаалж байна...</div> : bookings.length ? <div className="gm-bookings-list">{bookings.map((booking) => <article className="gm-booking-row" key={booking.id}><div className="gm-booking-date"><b>{prettyTime(booking.starts_at)}</b><span>{prettyDay(booking.starts_at)}</span></div><div className="gm-booking-info"><b>{booking.patient_name}</b><span><Phone size={13} /> <a className="gm-phone-link" href={`tel:${booking.patient_phone.replace(/[^+\d]/g, '')}`}>{booking.patient_phone}</a> · {booking.service_name}</span><small>{booking.clinic_name} · {booking.doctor_given_name ? `${booking.doctor_surname ? `${booking.doctor_surname[0]}. ` : ''}${booking.doctor_given_name} эмч` : 'Үйлчилгээний цаг'}</small>{booking.cancellation_reason && <small className="gm-cancel-reason">Цуцлах тайлбар: {booking.cancellation_reason}</small>}</div><div className="gm-booking-meta"><StatusPill status={booking.status} /><b>{money(booking.price_mnt)}</b></div><div className="gm-booking-actions">{booking.status === 'confirmed' && <button className="gm-small-button" onClick={() => void updateBooking(booking, 'arrived')}>Ирсэн</button>}{booking.status === 'arrived' && <button className="gm-small-button" onClick={() => void updateBooking(booking, 'completed')}>Дуусгах</button>}{booking.status !== 'cancelled' && booking.status !== 'completed' && booking.status !== 'no_show' && <button className="gm-small-button danger" onClick={() => user.role === 'doctor' ? (setCancelTarget(booking), setCancelReason('')) : void updateBooking(booking, 'cancelled')}>Цуцлах</button>}{user.role === 'doctor' && ['arrived','confirmed','completed'].includes(booking.status) && <button className="gm-small-button note" onClick={() => void openClinicalNote(booking)}><FileText size={14} /> {booking.status === 'completed' ? 'Тэмдэглэл / хэвлэх' : 'Үзлэг'}</button>}</div></article>)}</div> : <div className="gm-empty"><CalendarDays size={26} /><b>Сонгосон хугацаанд захиалга алга</b><span>Эхлэх болон дуусах өдрөө өөрчилж шалгана уу.</span></div>}
        </div></section>}

        {tab === 'doctor-sms' && user.role === 'doctor' && <section className="gm-page-content"><div className="gm-panel">
          <PanelTitle title="Миний SMS мэдэгдэл" subtitle="SendSMS.mn-ээр таны баталгаажуулсан дугаарт захиалгын мэдэгдэл илгээнэ. Энэ тохиргоо зөвхөн таны эмчийн эрхэд үйлчилнэ." />
          <div className="gm-list">
            <div className="gm-list-row"><div className="gm-list-avatar"><Phone size={17} /></div><div className="gm-list-main"><b>{user.phone}</b><span>{doctorSmsPhoneVerified ? 'Утас баталгаажсан · SMS хүлээн авах боломжтой' : 'Утас баталгаажаагүй · Эхлээд утсаа баталгаажуулна уу'}</span></div><StatusPill status={doctorSmsPhoneVerified ? 'active' : 'inactive'} /></div>
          </div>
          <div className="gm-form" style={{ marginTop: 20 }}>
            {([{ key: 'booking_alerts', label: 'Шинэ захиалгын мэдэгдэл', hint: 'Таны эмчийн хуваарьт шинэ захиалга баталгаажихад SMS авна.' }, { key: 'cancellation_alerts', label: 'Цуцлалтын мэдэгдэл', hint: 'Таны захиалгатай холбоотой цуцлалтын мэдэгдэл.' }, { key: 'reschedule_alerts', label: 'Цаг шилжүүлэлтийн мэдэгдэл', hint: 'Захиалгын цаг өөрчлөгдөхөд мэдэгдэл авна.' }, { key: 'daily_summary', label: 'Өдрийн товч хураангуй', hint: 'Өдрийн захиалгын нэгтгэл. Энэ сонголтын автомат илгээлтийг дараагийн шатанд идэвхжүүлнэ.' }] as const).map((item) => <label key={item.key} className="gm-list-row" style={{ cursor: 'pointer' }}><div className="gm-list-main"><b>{item.label}</b><span>{item.hint}</span></div><input type="checkbox" checked={Boolean(doctorSmsPreferences[item.key])} onChange={(e) => setDoctorSmsPreferences((current) => ({ ...current, [item.key]: e.target.checked ? 1 : 0 }))} /></label>)}
            <div className="gm-form-actions"><button className="gm-primary" onClick={() => void saveDoctorSmsPreferences()} disabled={doctorSmsBusy}><Save size={16} /> Тохиргоо хадгалах</button><button className="gm-secondary" onClick={() => void testDoctorSms()} disabled={doctorSmsBusy || !doctorSmsPhoneVerified}><Send size={16} /> Туршилтын SMS илгээх</button></div>
            <div className="gm-form-hint"><ShieldCheck size={15} /> Эмч зөвхөн өөрийн бүртгэлтэй, баталгаажсан дугаарт мэдэгдэл авна. SendSMS.mn нь энэ хувилбарт зөвхөн гарах SMS илгээнэ; SMS-ээр ирэх команд хүлээн авахгүй.</div>
          </div>
        </div></section>}

        {tab === 'prescriptions' && user.role === 'doctor' && <section className="gm-page-content">
          {!activeClinicId ? <div className="gm-panel"><div className="gm-empty"><Building2 size={26} /><b>Эмнэлэг сонгоно уу</b><span>Жор бичих эмнэлгээ сонгоно.</span></div></div> : <>
            {!rxEditorOpen && !rxPrint && <div className="gm-panel gm-rx-panel">
              <div className="gm-rx-heading"><PanelTitle title="Энгийн эмийн жор" subtitle={`${activeClinic?.name ?? 'Сонгосон эмнэлэг'} · AM-9A маягт · Нэг жорт 3 хүртэл эм`} /><button className="gm-primary" onClick={startNewPrescription}><FileText size={16} /> Шинэ жор бичих</button></div>
              <div className="gm-rx-source-note"><ShieldCheck size={16} /><span>Эмийн нэрийг эмийн улсын бүртгэлийн лавлахаас сонгоно. Хайлт кирилл болон латин бичвэрээр ажиллана.{rxCatalogReady ? ` Одоогоор ${rxCatalogCount.toLocaleString('mn-MN')} эмийн бүртгэл импортлогдсон.` : ' Эмийн лавлах D1 санд хараахан импортлогдоогүй байна.'}</span><a href="https://pmd.hdc.gov.mn/search" target="_blank" rel="noreferrer">Албан ёсны эмийн лавлах</a></div>
              {rxLoading ? <div className="gm-empty"><RefreshCw className="gm-spin" /> Жорын жагсаалт ачаалж байна...</div> : rxRows.length ? <div className="gm-rx-list">{rxRows.map((row) => <article className="gm-rx-list-row" key={row.id}><div className="gm-rx-list-icon"><FileText size={19} /></div><div className="gm-rx-list-main"><b>{row.patientName || 'Өвчтөн'}</b><span>{row.prescriptionDate} · {row.medicinesCount} эм · Хүчинтэй: {row.expiresOn}</span><small>Жор № {row.id.slice(0, 8).toUpperCase()}</small></div><StatusPill status={row.status === 'issued' ? 'final' : 'draft'} /><div className="gm-rx-actions">{row.status === 'draft' && <button className="gm-small-button" onClick={() => void editPrescription(row.id)} disabled={rxBusy}>Засварлах</button>}<button className="gm-small-button note" onClick={() => void openPrescriptionForPrint(row.id)} disabled={rxBusy}><Printer size={13} /> Харах / хэвлэх</button></div></article>)}</div> : <div className="gm-empty"><FileText size={28} /><b>Эмийн жор бүртгэгдээгүй байна</b><span>“Шинэ жор бичих” товчоор эхний жороо үүсгэнэ.</span></div>}
              <div className="gm-form-hint"><ShieldCheck size={15} /> Өвчтөний мэдээлэл болон жорын агуулгыг сервер талд шифрлэж хадгална. Эцэслэсэн жорыг дахин засварлахгүй.</div>
            </div>}

            {rxEditorOpen && <div className="gm-panel gm-rx-editor">
              <div className="gm-rx-heading"><PanelTitle title={rxEditingId ? 'Жорын ноорог засварлах' : 'Шинэ эмийн жор'} subtitle="AM-9A маягтын яг хэлбэрээр бөглөнө. Доорх цаасан загвар дээр шууд бичнэ." /><button className="gm-secondary" onClick={() => { setRxEditorOpen(false); setRxSearchOpen(false); setError(''); }}>Буцах</button></div>
              {!rxCatalogReady && <div className="gm-rx-import-notice"><AlertCircle size={16} /><div><b>Эмийн улсын бүртгэлийн лавлах импортлогдоогүй байна.</b><span>Эмийн сонголт идэвхжихийн тулд PMD-ийн албан ёсны жагсаалтыг CSV хэлбэрээр D1 лавлахад импортлоно.</span></div><a href="https://pmd.hdc.gov.mn/search" target="_blank" rel="noreferrer">PMD лавлах</a></div>}
              <div className="gm-rx-entry-stage">
                <article className="gm-rx-entry-paper">
                  <div className="rx-legal-head">Эрүүл мэндийн сайдын 2019 оны 12 дугаар сарын 30-ны өдрийн А/611 дүгээр тушаалын 11 дүгээр хавсралт<br/><b>Эрүүл мэндийн бүртгэлийн маягт AM-9A</b></div>
                  <h2>Энгийн эмийн жорын маягт</h2>
                  <div className="rx-entry-box">
                    <h1>Энгийн эмийн жор</h1>
                    <div className="rx-entry-date">{todayMongolia().slice(0,4)} оны {todayMongolia().slice(5,7)} сарын {todayMongolia().slice(8,10)} өдөр</div>
                    <label className="rx-entry-patient">Өвчтөний овог, нэр: <input value={rxDraft.patientName} maxLength={120} onChange={(e) => setRxDraft((current) => ({ ...current, patientName: e.target.value }))} placeholder="Овог, нэр" required /></label>
                    <div className="rx-entry-demographics">
                      <label>Нас: <input type="number" min="0" max="120" value={rxDraft.age} onChange={(e) => setRxDraft((current) => ({ ...current, age: e.target.value }))} required /></label>
                      <label>Хүйс: <select value={rxDraft.sex} onChange={(e) => setRxDraft((current) => ({ ...current, sex: e.target.value }))} required><option value="">Сонгох</option><option value="Эрэгтэй">Эрэгтэй</option><option value="Эмэгтэй">Эмэгтэй</option></select></label>
                      <label>Онош: <input value={rxDraft.diagnosis} maxLength={300} onChange={(e) => setRxDraft((current) => ({ ...current, diagnosis: e.target.value }))} placeholder="Онош" /></label>
                    </div>
                    <label className="rx-entry-register">Регистрийн № <input value={rxDraft.registerNo} maxLength={10} onChange={(e) => setRxDraft((current) => ({ ...current, registerNo: e.target.value.toUpperCase().replace(/[^А-ЯЁӨҮ0-9]/gu, '').slice(0, 10) }))} placeholder="АБ12345678" pattern="[А-ЯЁӨҮ]{2}[0-9]{8}" required /></label>
                    <div className="rx-entry-medicine-list">
                      {[0,1,2].map((index) => {
                        const medicine = rxDraft.medicines[index];
                        return <div className="rx-entry-medicine-row" key={index}>
                          <div className="rx-entry-rp-line"><b>Rp:</b>{medicine ? <div className="rx-entry-selected"><strong>{medicine.trade_name}</strong><span>{[medicine.inn, medicine.strength, medicine.dosage_form, medicine.package_description].filter(Boolean).join(' · ')}</span>{medicine.manufacturer && <small>{medicine.manufacturer}</small>}<button type="button" onClick={() => setRxDraft((current) => ({ ...current, medicines: current.medicines.filter((_, i) => i !== index) }))}>Эм хасах</button></div> : index === rxDraft.medicines.length ? <button className="rx-entry-choose" type="button" onClick={() => { setRxSearchOpen(true); setRxSearchQuery(''); setRxSearchResults([]); }}><Search size={13} /> Эм сонгох ({rxDraft.medicines.length}/3)</button> : <span className="rx-entry-empty">Дараагийн эмийг өмнөх мөрийн дараа сонгоно.</span>}</div>
                          <div className="rx-entry-s-line"><b>S:</b><textarea rows={2} maxLength={600} disabled={!medicine} value={medicine?.instruction ?? ''} onChange={(e) => setRxDraft((current) => ({ ...current, medicines: current.medicines.map((item, i) => i === index ? { ...item, instruction: e.target.value } : item) }))} placeholder="Хэрэглэх арга, тун, давтамж, хугацааг бичнэ үү." /></div>
                        </div>;
                      })}
                    </div>
                    <div className="rx-entry-doctor-info"><b>Жор бичсэн эмчийн нэр, утас, тэмдэг:</b><div>{rxPrescriber?.doctorTitle ?? 'Эмч'} {rxPrescriber?.doctorName ?? user.fullName}</div><div>Утас: {rxPrescriber?.doctorPhone ?? user.phone}</div><div className="rx-doctor-stamp"><b>{rxPrescriber?.doctorTitle ?? 'Эмч'}</b><strong>{rxPrescriber?.doctorName ?? user.fullName}</strong><span>Утас: {rxPrescriber?.doctorPhone ?? user.phone}</span><span>Гарын үсэг: __________________</span></div><div className="rx-entry-clinic">Эмнэлгийн нэр: <b>{rxPrescriber?.clinicName ?? activeClinic?.name ?? '—'}</b></div></div>
                  </div>
                  <div className="rx-entry-tear-line">--------------------------------------------------------------------------</div>
                  <div className="rx-entry-dispense-title">Эмийн сангаас олгосон бүртгэл</div>
                  <table className="rx-entry-dispense-table"><thead><tr><th>№</th><th>Эмийн нэр, тун, хэмжээ, хэлбэр</th><th>Хэрэглэх арга, хугацаа</th><th>Олгосон /гарын үсэг/</th></tr></thead><tbody>{[1,2,3].map((n) => <tr key={n}><td>{n}</td><td></td><td></td><td></td></tr>)}</tbody></table>
                  <div className="rx-entry-footer">Жор бичсэн өдрөөс хойш 7 хүртэлх хоногийн хугацаанд хүчинтэй.</div>
                </article>
              </div>
              {rxSearchOpen && <div className="gm-rx-search gm-rx-search-entry"><div className="gm-rx-search-heading"><b>Эмийн улсын бүртгэлээс сонгох</b><button type="button" className="gm-mini-action" onClick={() => { setRxSearchOpen(false); setRxSearchQuery(''); setRxSearchResults([]); }}>Хаах</button></div><Field label="Худалдааны нэр эсвэл олон улсын нэршил"><input value={rxSearchQuery} onChange={(e) => setRxSearchQuery(e.target.value)} placeholder="Кирилл эсвэл латин үсгээр хайна уу..." autoComplete="off" /></Field>{rxSearchQuery.trim().length < 2 ? <small>Хайхын тулд 2-оос дээш тэмдэгт оруулна уу.</small> : rxSearchLoading ? <small><RefreshCw size={13} className="gm-spin" /> Хайж байна...</small> : rxSearchResults.length ? <div className="gm-rx-search-results">{rxSearchResults.map((medicine) => <button type="button" key={medicine.id} onClick={() => addRxMedicine(medicine)}><b>{medicine.trade_name}</b><span>{[medicine.inn, medicine.strength, medicine.dosage_form, medicine.package_description].filter(Boolean).join(' · ')}</span><small>{medicine.manufacturer}{medicine.registration_no ? ` · Улсын бүртгэл: ${medicine.registration_no}` : ''}</small></button>)}</div> : <small>{rxCatalogReady ? 'Тохирох бүртгэл олдсонгүй.' : 'Эмийн лавлахын мэдээлэл импортлогдоогүй байна.'}</small>}</div>}
              <div className="gm-form-hint"><ShieldCheck size={15} /> Өвчтөний мэдээлэл болон жорын агуулгыг шифрлэж хадгална. Эцэслэсэн жорыг дахин засварлахгүй. Жор бичихдээ регистрийн дугаар 2 кирилл үсэг + 8 цифр байна.</div>
              <div className="gm-form-actions"><button type="button" className="gm-secondary" onClick={() => { setRxEditorOpen(false); setRxSearchOpen(false); }}>Болих</button><button type="button" className="gm-secondary" onClick={() => void savePrescription('draft')} disabled={rxBusy}><Save size={15} /> {rxBusy ? 'Хадгалж байна...' : 'Ноорог хадгалах'}</button><button type="button" className="gm-primary" onClick={() => void savePrescription('issued')} disabled={rxBusy}><CheckCircle2 size={15} /> {rxBusy ? 'Хадгалж байна...' : 'Жор эцэслэх'}</button></div>
            </div>}

            {rxPrint && <div className="gm-rx-print-view"><div className="gm-rx-print-toolbar"><button className="gm-secondary" onClick={() => setRxPrint(null)}><ArrowLeft size={15} /> Жорын жагсаалт</button><span>AM-9A · Урд / ар тал</span><button className="gm-primary" onClick={() => { document.body.classList.add('gm-print-rx'); window.print(); }}><Printer size={15} /> Хэвлэх (2 тал)</button></div><div className="gm-rx-print-pages">
              <article className="gm-rx-paper gm-rx-front"><div className="rx-legal-head">Эрүүл мэндийн сайдын 2019 оны 12 дугаар сарын 30-ны өдрийн А/611 дүгээр тушаалын 11 дүгээр хавсралт<br/><b>Эрүүл мэндийн бүртгэлийн маягт AM-9A</b></div><h2>Энгийн эмийн жорын маягт</h2><div className="rx-form-box"><h1>Энгийн эмийн жор</h1><div className="rx-date">{rxPrint.prescription.prescriptionDate.slice(0,4)} оны {rxPrint.prescription.prescriptionDate.slice(5,7)} сарын {rxPrint.prescription.prescriptionDate.slice(8,10)} өдөр</div><div className="rx-patient-line">Өвчтөний овог, нэр: <b>{rxPrint.prescription.patientName}</b></div><div className="rx-demographics">Нас: <b>{rxPrint.prescription.age}</b> &nbsp; Хүйс: <b>{rxPrint.prescription.sex}</b> &nbsp; Онош: <b>{rxPrint.prescription.diagnosis}</b></div><div className="rx-register">Регистрийн № <b>{rxPrint.prescription.registerNo}</b></div><div className="rx-rp-list">{[0,1,2].map((index) => { const item = rxPrint.prescription.medicines[index]; return <div className="rx-rp-item" key={index}><div><b>Rp:</b> {item ? <><strong>{item.trade_name}</strong>{[item.inn,item.strength,item.dosage_form,item.package_description].filter(Boolean).join(' · ') ? ` — ${[item.inn,item.strength,item.dosage_form,item.package_description].filter(Boolean).join(' · ')}` : ''}</> : ''} <span className="rx-rp-qty">{item ? `# ${index + 1}` : ''}</span></div><div><b>S:</b> {item?.instruction ?? ''}</div></div>; })}</div><div className="rx-doctor-info"><b>Жор бичсэн эмчийн нэр, утас, тэмдэг:</b><div>{rxPrint.prescriber.doctorTitle} {rxPrint.prescriber.doctorName}</div><div>Утас: {rxPrint.prescriber.doctorPhone}</div><div className="rx-doctor-stamp"><b>{rxPrint.prescriber.doctorTitle}</b><strong>{rxPrint.prescriber.doctorName}</strong><span>Утас: {rxPrint.prescriber.doctorPhone}</span></div><div className="rx-sign-line">Эмчийн гарын үсэг: __________________________</div><div className="rx-clinic-name">Эмнэлгийн нэр: <b>{rxPrint.prescriber.clinicName}</b></div></div><div className="rx-dispense-title">Эмийн сангаас олгосон бүртгэл</div><table className="rx-dispense-table"><thead><tr><th>№</th><th>Эмийн нэр, тун, хэмжээ, хэлбэр</th><th>Хэрэглэх арга, хугацаа</th><th>Олгосон /гарын үсэг/</th></tr></thead><tbody>{[1,2,3].map((n) => <tr key={n}><td>{n}</td><td></td><td></td><td></td></tr>)}</tbody></table><div className="rx-validity">Жор бичсэн өдрөөс хойш 7 хоног хүчинтэй. Хүчинтэй хугацаа: {rxPrint.prescription.expiresOn}</div></div></article>
              <article className="gm-rx-paper gm-rx-back"><div className="rx-back-instructions"><p>Энгийн эмийн жорын маягтад 3-аас илүүгүй эмийг бичих ба энэхүү жор нь бичигдсэн өдрөөс хойш 7 хүртэлх хоногийн хугацаанд хүчинтэй.</p><p>Жорыг стандартын дагуу бүрэн бичээгүй, эмийн нэр, тун хэмжээг засварласан, эмчийн тэмдэггүй тохиолдолд хүчингүйд тооцно.</p><p>Жорыг иргэдээс хүлээн авсан жорын бүртгэлд бүртгэнэ. Жор баригч доорх мэдээллийг бүрэн хөтөлж, эмийг олгоно.</p></div><div className="rx-back-sign">Гарын үсэг, огноо: __________________________________</div><table className="rx-back-table"><thead><tr><th>Жор хүлээн авсан</th><th>Бэлтгэсэн</th><th>Шалгасан</th><th>Олгосон</th><th>Огноо</th></tr></thead><tbody><tr><td></td><td></td><td></td><td></td><td></td></tr></tbody></table><div className="rx-back-dash">________________________________________________________________________________</div><div className="rx-back-footer"><p>Энэхүү хэсгийг жор баригч эмчийн бичсэн жорын дагуу олгох эмийг тэмдэглэж, тасархай зураасын дагуу таслан, эмийн хамт иргэнд олгоно.</p><p>Эмчилгээний явцад гаж нөлөө илэрвэл жор бичсэн эмчдээ яаралтай хандана уу.</p></div></article>
            </div></div>}
          </>}
        </section>}

        {tab === 'notifications' && <section className="gm-page-content"><div className="gm-panel"><PanelTitle title="SMS мэдэгдлийн тайлан" subtitle="Илгээсэн, дараалалд байгаа болон алдаатай мессежүүд" />{notifications.length ? <div className="gm-list">{notifications.map((item) => <div className="gm-list-row" key={item.id}><div className="gm-list-avatar"><Bell size={17} /></div><div className="gm-list-main"><b>{item.clinic_name} · {item.recipient_phone}</b><span>{item.template === 'otp' ? 'Утас баталгаажуулах код' : item.template === 'doctor_booking' ? 'Эмчийн захиалгын мэдэгдэл' : item.template === 'booking_cancelled' ? 'Үйлчлүүлэгчид цуцлалтын мэдэгдэл' : 'Системийн мэдэгдэл'} · {formatMongoliaDateTime(item.created_at)}</span><span>{item.error_code ? smsErrorLabel(item.error_code) : item.sent_at ? `Илгээсэн: ${formatMongoliaDateTime(item.sent_at)}` : `Дахин илгээсэн: ${item.retry_count} удаа`}</span></div><StatusPill status={item.status} />{item.status === 'failed' && item.template !== 'otp' && <button className="gm-small-button" onClick={() => void retryNotification(item)}><RefreshCw size={13} /> Дахин илгээх</button>}</div>)}</div> : <div className="gm-empty"><Bell size={26} /><b>SMS мэдэгдлийн бүртгэл алга</b><span>Захиалга болон OTP илгээгдсэний дараа энд харагдана.</span></div>}</div></section>}

        {tab === 'audit' && <section className="gm-page-content"><div className="gm-panel"><PanelTitle title="Өөрчлөлтийн түүх" subtitle="Хэн, хэзээ, ямар системийн үйлдэл хийснийг харуулна. Эмнэлгийн тэмдэглэлийн агуулгыг аудитад хадгалахгүй." />{auditEntries.length ? <div className="gm-list">{auditEntries.map((entry) => <div className="gm-list-row" key={entry.id}><div className="gm-list-avatar"><History size={17} /></div><div className="gm-list-main"><b>{entry.actor_name} · {auditActionLabel(entry.action)}</b><span>{entry.clinic_name ?? 'Нэгдсэн систем'} · {entry.entity_type}{entry.entity_id ? ` · ${entry.entity_id.slice(0, 8)}` : ''}</span><span>{formatMongoliaDateTime(entry.created_at)}</span></div></div>)}</div> : <div className="gm-empty"><History size={26} /><b>Аудитын бүртгэл алга</b><span>Админ болон ажилтны үйлдлүүд бүртгэгдмэгц энд харагдана.</span></div>}</div></section>}

        {tab === 'clinical-forms' && isAdmin && <section className="gm-page-content">
          {!activeClinicId ? <div className="gm-panel"><div className="gm-empty"><Building2 size={26} /><b>Эмнэлэг сонгоно уу</b><span>Дээд талын жагсаалтаас маягт удирдах эмнэлгээ сонгоно.</span></div></div> : <>
            <div className="gm-panel gm-clinical-forms-panel">
              <div className="gm-clinical-forms-heading"><PanelTitle title="Эмчийн үзлэгийн маягтууд" subtitle="АМ-1Б үндсэн загвар автоматаар үүссэн. Мэргэжил тус бүрээр тусдаа маягт нэмж, бүх талбарын нэр, төрөл, дараалал, сонголт болон заавал бөглөх эсэхийг өөрчилнө." /><button className="gm-primary" onClick={createClinicalForm}><FileText size={16} /> Шинэ маягт үүсгэх</button></div>
              <div className="gm-clinical-form-list">{clinicalForms.map((form) => <article className={`gm-clinical-form-card ${form.is_active ? '' : 'inactive'}`} key={form.id}>
                <div className="gm-clinical-form-card-main"><div><b>{form.title}</b><p>{form.specialty || 'Бүх мэргэжилд ашиглах үндсэн маягт'}{form.is_default ? ' · Үндсэн маягт' : ''}</p><small>{form.fields.length} талбар · {form.description || 'Тайлбар оруулаагүй'}</small></div><StatusPill status={form.is_active ? 'active' : 'inactive'} /></div>
                <div className="gm-clinical-form-card-actions"><button className="gm-small-button" onClick={() => editClinicalForm(form)}><Save size={13} /> Засах</button><button className="gm-small-button" onClick={() => cloneClinicalForm(form)}><ClipboardList size={13} /> Мэргэжилд хуулбарлах</button>{form.is_active === 1 && form.is_default !== 1 && <button className="gm-small-button danger" onClick={() => void deactivateClinicalForm(form)}>Идэвхгүй болгох</button>}</div>
              </article>)}</div>
              {!clinicalForms.length && <div className="gm-empty"><FileText size={26} /><b>Үзлэгийн маягт олдсонгүй</b><span>D1 migration 0012-г ажиллуулсны дараа АМ-1Б үндсэн маягт үүснэ.</span></div>}
            </div>
            {clinicalFormEditorOpen && <div className="gm-panel gm-clinical-form-editor">
              <div className="gm-clinical-form-editor-heading"><PanelTitle title={editingClinicalFormId ? 'Үзлэгийн маягт засварлах' : 'Шинэ үзлэгийн маягт'} subtitle="Мэргэжлийн нэрийг эмчийн бүртгэлтэй яг ижил бичнэ. Мэргэжил хоосон бол ерөнхий АМ-1Б үндсэн маягт гэж хадгалагдана." /><button className="gm-small-button" onClick={() => { setClinicalFormEditorOpen(false); setEditingClinicalFormId(''); }}>Хаах</button></div>
              <form className="gm-form" onSubmit={saveClinicalForm}>
                <div className="gm-form-grid"><Field label="Маягтын нэр"><input value={clinicalFormDraft.title} onChange={(e) => setClinicalFormDraft({ ...clinicalFormDraft, title: e.target.value })} placeholder="Жишээ: Шүдний эмчийн үзлэгийн маягт" required maxLength={140} /></Field><Field label="Хамаарах эмчийн мэргэжил"><input value={clinicalFormDraft.specialty} onChange={(e) => setClinicalFormDraft({ ...clinicalFormDraft, specialty: e.target.value, is_default: !e.target.value.trim() })} placeholder="Жишээ: Шүдний эмч" maxLength={120} /></Field></div>
                <Field label="Маягтын тайлбар"><textarea rows={2} value={clinicalFormDraft.description} onChange={(e) => setClinicalFormDraft({ ...clinicalFormDraft, description: e.target.value })} maxLength={500} placeholder="Энэ маягтыг ямар төрлийн үзлэгт ашиглах тухай" /></Field>
                <label className="gm-check"><input type="checkbox" checked={!clinicalFormDraft.specialty.trim() || clinicalFormDraft.is_default} disabled={!clinicalFormDraft.specialty.trim()} onChange={(e) => setClinicalFormDraft({ ...clinicalFormDraft, is_default: e.target.checked })} /> Ерөнхий үндсэн маягт (мэргэжил хоосон үед автоматаар үндсэн болно)</label>
                <div className="gm-clinical-fields-heading"><div><h3>Маягтын талбарууд</h3><p>Талбарын нэр, төрлийг засах, сонголтууд нэмэх, заавал бөглөх эсэх болон дарааллыг өөрчилнө. Өөр мэргэжилд тусгай маягт үүсгэхдээ жагсаалтын “Мэргэжилд хуулбарлах” үйлдлийг ашиглана.</p></div><button type="button" className="gm-secondary" onClick={() => setClinicalFormDraft((current) => ({ ...current, fields: [...current.fields, newClinicalField()] }))}>+ Талбар нэмэх</button></div>
                {clinicalFormDraft.fields.map((field, index) => <div className="gm-clinical-field-editor" key={`${field.id}-${index}`}>
                  <div className="gm-clinical-field-editor-top"><b>Талбар {index + 1}</b><div><button type="button" className="gm-mini-action" disabled={index === 0} onClick={() => setClinicalFormDraft((current) => { const fields = [...current.fields]; [fields[index - 1], fields[index]] = [fields[index], fields[index - 1]]; return { ...current, fields }; })}>Дээш</button><button type="button" className="gm-mini-action" disabled={index === clinicalFormDraft.fields.length - 1} onClick={() => setClinicalFormDraft((current) => { const fields = [...current.fields]; [fields[index + 1], fields[index]] = [fields[index], fields[index + 1]]; return { ...current, fields }; })}>Доош</button><button type="button" className="gm-mini-action remove" onClick={() => setClinicalFormDraft((current) => ({ ...current, fields: current.fields.filter((_, fieldIndex) => fieldIndex !== index) }))}>Устгах</button></div></div>
                  <div className="gm-form-grid"><Field label="Талбарын ID (латин үсэг)"><input value={field.id} onChange={(e) => setClinicalFormDraft((current) => ({ ...current, fields: current.fields.map((item, i) => i === index ? { ...item, id: e.target.value.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48) } : item) }))} required /></Field><Field label="Харагдах нэр"><input value={field.label} onChange={(e) => setClinicalFormDraft((current) => ({ ...current, fields: current.fields.map((item, i) => i === index ? { ...item, label: e.target.value } : item) }))} required maxLength={120} /></Field><Field label="Талбарын төрөл"><select value={field.type} onChange={(e) => setClinicalFormDraft((current) => ({ ...current, fields: current.fields.map((item, i) => i === index ? { ...item, type: e.target.value as ClinicalFormField['type'], options: e.target.value === 'select' && !item.options.length ? ['Тийм', 'Үгүй'] : item.options } : item) }))}><option value="text">Богино текст</option><option value="textarea">Урт текст</option><option value="number">Тоо</option><option value="date">Огноо</option><option value="select">Сонголтын жагсаалт</option><option value="checkbox">Чагтлах</option></select></Field><Field label="Бүлэг / хэсгийн нэр"><input value={field.group} onChange={(e) => setClinicalFormDraft((current) => ({ ...current, fields: current.fields.map((item, i) => i === index ? { ...item, group: e.target.value } : item) }))} maxLength={80} placeholder="Жишээ: Өвчтөний мэдээлэл" /></Field></div>
                  {(field.type === 'select') && <Field label="Сонголтууд (мөр бүрт нэг утга)"><textarea rows={3} value={field.options.join('\n')} onChange={(e) => setClinicalFormDraft((current) => ({ ...current, fields: current.fields.map((item, i) => i === index ? { ...item, options: e.target.value.split('\n').map((option) => option.trim()).filter(Boolean).slice(0, 30) } : item) }))} placeholder={'Тийм\nҮгүй'} /></Field>}
                  <div className="gm-form-grid"><Field label="Placeholder"><input value={field.placeholder} onChange={(e) => setClinicalFormDraft((current) => ({ ...current, fields: current.fields.map((item, i) => i === index ? { ...item, placeholder: e.target.value } : item) }))} maxLength={160} /></Field><Field label="Туслах тайлбар"><input value={field.helpText} onChange={(e) => setClinicalFormDraft((current) => ({ ...current, fields: current.fields.map((item, i) => i === index ? { ...item, helpText: e.target.value } : item) }))} maxLength={240} /></Field><Field label="Тэмдэгтийн дээд хэмжээ"><input type="number" min={50} max={10000} value={field.maxLength} onChange={(e) => setClinicalFormDraft((current) => ({ ...current, fields: current.fields.map((item, i) => i === index ? { ...item, maxLength: Number(e.target.value) } : item) }))} /></Field></div>
                  <label className="gm-check"><input type="checkbox" checked={field.required} onChange={(e) => setClinicalFormDraft((current) => ({ ...current, fields: current.fields.map((item, i) => i === index ? { ...item, required: e.target.checked } : item) }))} /> Эцэслэх үед заавал бөглөх</label>
                </div>)}
                <div className="gm-form-actions"><button type="button" className="gm-secondary" onClick={() => { setClinicalFormEditorOpen(false); setEditingClinicalFormId(''); }}>Болих</button><button className="gm-primary" disabled={busy || clinicalFormDraft.title.trim().length < 2 || clinicalFormDraft.fields.length < 1}><Save size={16} /> {busy ? 'Хадгалж байна...' : 'Маягт хадгалах'}</button></div>
              </form>
            </div>}
          </>}
        </section>}

        {tab === 'branding' && isSuper && <section className="gm-page-content"><div className="gm-panel gm-settings-panel"><PanelTitle title="DrTime вебийн өнгө төрх" subtitle="Нэгдсэн нүүр хуудасны нэр, өнгө, зураг, текст болон хөл хэсгийн мэдээллийг эндээс удирдана." /><form className="gm-form gm-settings-form" onSubmit={saveBranding}>
          <div className="gm-form-grid"><Field label="Вебийн нэр"><input value={branding.brand_name} onChange={(e) => setBranding({ ...branding, brand_name: e.target.value })} maxLength={40} required /></Field><Field label="Нэрийн доорх тайлбар"><input value={branding.tagline} onChange={(e) => setBranding({ ...branding, tagline: e.target.value })} maxLength={100} /></Field></div>
          <Field label="Нүүр хуудасны дээд жижиг текст"><input value={branding.hero_kicker} onChange={(e) => setBranding({ ...branding, hero_kicker: e.target.value })} maxLength={120} /></Field>
          <div className="gm-form-grid"><Field label="Гарчгийн эхний мөр"><input value={branding.hero_title_first} onChange={(e) => setBranding({ ...branding, hero_title_first: e.target.value })} maxLength={100} /></Field><Field label="Өнгөөр ялгарах гарчгийн мөр"><input value={branding.hero_title_highlight} onChange={(e) => setBranding({ ...branding, hero_title_highlight: e.target.value })} maxLength={100} /></Field></div>
          <Field label="Нүүр хуудасны тайлбар текст"><textarea rows={3} value={branding.hero_lead} onChange={(e) => setBranding({ ...branding, hero_lead: e.target.value })} maxLength={400} /></Field>
          <div className="gm-form-grid"><Field label="Эмнэлгийн жагсаалтын жижиг гарчиг"><input value={branding.directory_kicker} onChange={(e) => setBranding({ ...branding, directory_kicker: e.target.value })} maxLength={120} /></Field><Field label="Эмнэлгийн жагсаалтын тайлбар"><input value={branding.directory_lead} onChange={(e) => setBranding({ ...branding, directory_lead: e.target.value })} maxLength={300} /></Field></div>
          <div className="gm-form-grid"><Field label="Эмнэлгийн жагсаалтын гарчиг"><input value={branding.directory_title_first} onChange={(e) => setBranding({ ...branding, directory_title_first: e.target.value })} maxLength={80} /></Field><Field label="Гарчгийн тодруулах хэсэг"><input value={branding.directory_title_highlight} onChange={(e) => setBranding({ ...branding, directory_title_highlight: e.target.value })} maxLength={80} /></Field></div>
          <div className="gm-form-grid"><Field label="Захиалгын зааврын жижиг гарчиг"><input value={branding.how_kicker} onChange={(e) => setBranding({ ...branding, how_kicker: e.target.value })} maxLength={120} /></Field><Field label="Захиалгын зааврын тайлбар"><input value={branding.how_lead} onChange={(e) => setBranding({ ...branding, how_lead: e.target.value })} maxLength={300} /></Field></div>
          <div className="gm-form-grid"><Field label="Зааврын үндсэн гарчиг"><input value={branding.how_title_first} onChange={(e) => setBranding({ ...branding, how_title_first: e.target.value })} maxLength={80} /></Field><Field label="Зааврын тодруулах гарчиг"><input value={branding.how_title_highlight} onChange={(e) => setBranding({ ...branding, how_title_highlight: e.target.value })} maxLength={80} /></Field></div>
          <div className="gm-form-grid"><Field label="1-р алхмын гарчиг"><input value={branding.step_1_title} onChange={(e) => setBranding({ ...branding, step_1_title: e.target.value })} maxLength={80} /></Field><Field label="1-р алхмын тайлбар"><input value={branding.step_1_text} onChange={(e) => setBranding({ ...branding, step_1_text: e.target.value })} maxLength={240} /></Field><Field label="2-р алхмын гарчиг"><input value={branding.step_2_title} onChange={(e) => setBranding({ ...branding, step_2_title: e.target.value })} maxLength={80} /></Field><Field label="2-р алхмын тайлбар"><input value={branding.step_2_text} onChange={(e) => setBranding({ ...branding, step_2_text: e.target.value })} maxLength={240} /></Field><Field label="3-р алхмын гарчиг"><input value={branding.step_3_title} onChange={(e) => setBranding({ ...branding, step_3_title: e.target.value })} maxLength={80} /></Field><Field label="3-р алхмын тайлбар"><input value={branding.step_3_text} onChange={(e) => setBranding({ ...branding, step_3_text: e.target.value })} maxLength={240} /></Field></div>
          <PanelTitle title="Нүүр хуудасны мэдээллийн мөр" subtitle="Нүүрийн дөрвөн товч мэдээллийн гарчиг, тайлбарыг засна." />
          <div className="gm-form-grid"><Field label="1-р мэдээллийн гарчиг"><input value={branding.stat_1_title} onChange={(e) => setBranding({ ...branding, stat_1_title: e.target.value })} maxLength={60} /></Field><Field label="1-р мэдээллийн тайлбар"><input value={branding.stat_1_text} onChange={(e) => setBranding({ ...branding, stat_1_text: e.target.value })} maxLength={120} /></Field><Field label="2-р мэдээллийн гарчиг"><input value={branding.stat_2_title} onChange={(e) => setBranding({ ...branding, stat_2_title: e.target.value })} maxLength={60} /></Field><Field label="2-р мэдээллийн тайлбар"><input value={branding.stat_2_text} onChange={(e) => setBranding({ ...branding, stat_2_text: e.target.value })} maxLength={120} /></Field><Field label="3-р мэдээллийн гарчиг"><input value={branding.stat_3_title} onChange={(e) => setBranding({ ...branding, stat_3_title: e.target.value })} maxLength={60} /></Field><Field label="3-р мэдээллийн тайлбар"><input value={branding.stat_3_text} onChange={(e) => setBranding({ ...branding, stat_3_text: e.target.value })} maxLength={120} /></Field><Field label="4-р мэдээллийн гарчиг"><input value={branding.stat_4_title} onChange={(e) => setBranding({ ...branding, stat_4_title: e.target.value })} maxLength={60} /></Field><Field label="4-р мэдээллийн тайлбар"><input value={branding.stat_4_text} onChange={(e) => setBranding({ ...branding, stat_4_text: e.target.value })} maxLength={120} /></Field></div>
          <div className="gm-form-grid"><Field label="Мэдээллийн хэсгийн жижиг гарчиг"><input value={branding.security_kicker} onChange={(e) => setBranding({ ...branding, security_kicker: e.target.value })} maxLength={120} /></Field><Field label="Мэдээллийн хэсгийн эхний гарчиг"><input value={branding.security_title_first} onChange={(e) => setBranding({ ...branding, security_title_first: e.target.value })} maxLength={80} /></Field><Field label="Мэдээллийн хэсгийн тодруулах гарчиг"><input value={branding.security_title_highlight} onChange={(e) => setBranding({ ...branding, security_title_highlight: e.target.value })} maxLength={80} /></Field><Field label="Хамгаалалтын мэдээлэл 1"><input value={branding.security_point_1} onChange={(e) => setBranding({ ...branding, security_point_1: e.target.value })} maxLength={80} /></Field><Field label="Хамгаалалтын мэдээлэл 2"><input value={branding.security_point_2} onChange={(e) => setBranding({ ...branding, security_point_2: e.target.value })} maxLength={80} /></Field><Field label="Хамгаалалтын мэдээлэл 3"><input value={branding.security_point_3} onChange={(e) => setBranding({ ...branding, security_point_3: e.target.value })} maxLength={80} /></Field></div>
          <div className="gm-form-grid"><Field label="Вэбийн лого — файл сонгох"><input type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => setBrandingLogoFile(e.target.files?.[0] ?? null)} /></Field><Field label="Нүүр хуудасны арын зураг — файл сонгох"><input type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => setBrandingHeroFile(e.target.files?.[0] ?? null)} /></Field></div>
          <div className="gm-upload-previews"><div><img src={branding.logo_url || '/drtime-logo.png'} alt="DrTime вэбийн лого" /><small>{brandingLogoFile ? brandingLogoFile.name : (branding.logo_url ? 'Одоогийн лого' : 'Системийн үндсэн DrTime лого')}</small></div>{branding.hero_background_url && <div className="cover-preview"><img src={branding.hero_background_url} alt="Нүүр зураг" /><small>{brandingHeroFile ? brandingHeroFile.name : 'Одоогийн нүүр зураг'}</small></div>}</div>
          <div className="gm-form-hint"><Upload size={15} /> URL хуулж оруулах шаардлагагүй. Зураг сонгоход серверт WEBP хэлбэрээр байршуулна.</div>
          <section className="gm-theme-editor" aria-labelledby="gm-theme-editor-title">
            <div className="gm-panel-title"><div><h2 id="gm-theme-editor-title">Бүх вебийн өнгөний удирдлага</h2><p>Доорх палитр нь нийтийн веб болон админ самбарын үндсэн UI өнгөнүүдийг удирдана. Өөрчлөлт бүрийн өнгийг хадгалахаас өмнө шууд урьдчилан харж болно.</p></div><button type="button" className="gm-small-button" onClick={() => setBranding((current) => ({ ...current, theme_tokens: defaultThemeTokens(), primary_color: '#1167d5', secondary_color: '#eaf5ff', accent_color: '#10a9e8' }))}>Логоны өнгө сэргээх</button></div>
            <div className="gm-theme-swatches">{['#ef3340','#f28c18','#ffd21c','#55b947','#14b8e8','#1765df','#6b38d1','#12285f'].map((color) => <span key={color} style={{ background: color }} />)}</div>
            <div className="gm-theme-grid">{themeColorFields.map((field) => <label className="gm-theme-color-field" key={field.key}><span className="gm-theme-color-preview" style={{ background: branding.theme_tokens[field.key] }} /><span className="gm-theme-color-copy"><b>{field.label}</b><small>{field.note}</small><input type="text" aria-label={`${field.label} HEX`} value={branding.theme_tokens[field.key]} maxLength={7} onChange={(event) => { const value = event.target.value; if (/^#[0-9a-fA-F]{0,6}$/.test(value)) setBranding((current) => ({ ...current, theme_tokens: { ...mergeThemeTokens(current.theme_tokens), [field.key]: value } })); }} /></span><input className="gm-theme-native-color" type="color" aria-label={`${field.label} өнгө сонгох`} value={/^#[0-9a-fA-F]{6}$/.test(branding.theme_tokens[field.key]) ? branding.theme_tokens[field.key] : '#1167d5'} onChange={(event) => setBranding((current) => ({ ...current, theme_tokens: { ...mergeThemeTokens(current.theme_tokens), [field.key]: event.target.value } }))} /></label>)}</div>
            <div className="gm-theme-preview" style={{ background: branding.theme_tokens.background, color: branding.theme_tokens.text, borderColor: branding.theme_tokens.border }}><div className="gm-theme-preview-header" style={{ background: branding.theme_tokens.header, borderColor: branding.theme_tokens.border }}><b>DrTime</b><small>Шинэ өнгөний жишээ</small></div><div className="gm-theme-preview-card" style={{ background: branding.theme_tokens.surface, borderColor: branding.theme_tokens.border }}><strong>Эмнэлгийн цаг захиалга</strong><p style={{ color: branding.theme_tokens.muted }}>Өнгөний тохиргооны бодитой урьдчилсан харагдац</p><button type="button" style={{ background: `linear-gradient(110deg, ${branding.theme_tokens.primary}, ${branding.theme_tokens.hero_end})` }}>Цаг захиалах</button></div></div>
          </section>
          <section className="gm-typography-section" aria-labelledby="gm-typography-title">
            <div className="gm-panel-title"><div><h2 id="gm-typography-title">Бичвэр ба фонтын тохиргоо</h2><p>Вебийн хэсэг бүрийн фонт, үсгийн хэмжээ, зузааныг компьютер болон гар утсанд тусад нь тохируулна.</p></div><button type="button" className="gm-small-button" onClick={() => setBranding((current) => ({ ...current, typography: defaultTypography() }))}>Анхны тохиргоо</button></div>
            <div className="gm-typography-grid">
              {typographyGroups.map((group) => {
                const item = branding.typography[group.key];
                const family = item.fontFamily === 'system' ? 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif' : item.fontFamily === 'Bahnschrift' ? 'Bahnschrift, "Segoe UI", sans-serif' : `"${item.fontFamily}", Arial, sans-serif`;
                return <article className="gm-typography-card" key={group.key}>
                  <div className="gm-typography-card-heading"><div><b>{group.label}</b><span>{group.description}</span></div></div>
                  <div className="gm-typography-fields">
                    <Field label="Үсгийн фонт"><select value={item.fontFamily} onChange={(event) => updateTypography(group.key, { fontFamily: event.target.value })}>{fontFamilyOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select></Field>
                    <Field label="Компьютер (px)"><input type="number" min="10" max="72" value={item.desktopSize} onChange={(event) => updateTypography(group.key, { desktopSize: Math.max(10, Math.min(72, Number(event.target.value) || 10)) })} /></Field>
                    <Field label="Гар утас (px)"><input type="number" min="10" max="72" value={item.mobileSize} onChange={(event) => updateTypography(group.key, { mobileSize: Math.max(10, Math.min(72, Number(event.target.value) || 10)) })} /></Field>
                    <Field label="Үсгийн зузаан"><select value={String(item.fontWeight)} onChange={(event) => updateTypography(group.key, { fontWeight: Number(event.target.value) as TypographyItem['fontWeight'] })}>{fontWeightOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select></Field>
                  </div>
                  <div className="gm-typography-previews">
                    <div><small>Компьютерийн жишээ</small><div className="gm-typography-preview" style={{ fontFamily: family, fontSize: `${item.desktopSize}px`, fontWeight: item.fontWeight }}>DrTime · Цаг захиалга</div></div>
                    <div><small>Гар утасны жишээ</small><div className="gm-typography-preview" style={{ fontFamily: family, fontSize: `${item.mobileSize}px`, fontWeight: item.fontWeight }}>DrTime · Цаг захиалга</div></div>
                  </div>
                </article>;
              })}
            </div>
            <div className="gm-form-hint"><Palette size={15} /> Тохиргоо нь вебийн нийтэд харагдах хэсэгт үйлчилнэ. Хадгалсны дараа хэрэглэгчид шинэ фонт, хэмжээг харах бөгөөд админ дахин ачаалж шалгаж болно. Сонгосон фонт төхөөрөмжид байхгүй бол ижил төрлийн системийн fallback фонт ашиглана.</div>
          </section>
          <div className="gm-panel-title"><h2>Turnstile хамгаалалт</h2><p>Cloudflare Dashboard дахь widget-ийн Site Key-г энд тохируулна. Secret Key-г зөвхөн Worker Secret-д хадгална.</p></div>
          <Field label="Turnstile Site Key (нийтийн түлхүүр)"><input value={branding.turnstile_site_key} onChange={(e) => setBranding({ ...branding, turnstile_site_key: e.target.value.trim() })} placeholder="0x4AAAA..." maxLength={200} autoComplete="off" /></Field><div className={`gm-form-hint ${branding.turnstile_site_key.trim() ? "success" : "warning"}`}><ShieldCheck size={15} /> {branding.turnstile_site_key.trim() ? "Site Key оруулсан байна. Хадгалаад нүүр хуудсыг дахин ачаална уу." : "Site Key дутуу байна. Cloudflare Dashboard → Turnstile → тухайн widget-ийн Site Key-г энд хуулж оруулна уу."}</div>
          <div className="gm-form-hint"><ShieldCheck size={15} /> Site Key нь нийтэд харагдах түлхүүр. Хадгалсны дараа нүүр хуудсыг дахин ачаална. Үүнтэй хослох Secret Key-г зөвхөн төслийн хавтаснаас npx wrangler secret put TURNSTILE_SECRET командаар Worker Secret болгон тохируулна. Хамгаалалтыг унтраахгүй.</div>
          <div className="gm-panel-title"><h2>Бидний тухай ба хамтын ажиллагаа</h2><p>Нүүр хуудсанд иргэд болон хамтран ажиллах эмнэлгүүдэд харагдана.</p></div>
          <Field label="Бидний тухай — гарчиг"><input value={branding.about_heading} onChange={(e) => setBranding({ ...branding, about_heading: e.target.value })} maxLength={100} /></Field>
          <Field label="Бидний тухай — дэлгэрэнгүй мэдээлэл"><textarea rows={4} value={branding.about_text} onChange={(e) => setBranding({ ...branding, about_text: e.target.value })} maxLength={1200} /></Field>
          <Field label="Хамтран ажиллах хэсгийн гарчиг"><input value={branding.partner_heading} onChange={(e) => setBranding({ ...branding, partner_heading: e.target.value })} maxLength={120} /></Field>
          <Field label="Хамтын ажиллагааны хэсгийн товч тайлбар"><textarea rows={3} value={branding.partner_text} onChange={(e) => setBranding({ ...branding, partner_text: e.target.value })} maxLength={500} /></Field>
          <Field label="Pop-up цонхонд харагдах бүртгэлийн заавар"><textarea rows={12} value={branding.partner_modal_text} onChange={(e) => setBranding({ ...branding, partner_modal_text: e.target.value })} maxLength={4000} /></Field>
          <div className="gm-form-grid"><Field label="Хамтын ажиллагааны имэйл"><input type="email" value={branding.partner_email} onChange={(e) => setBranding({ ...branding, partner_email: e.target.value })} maxLength={160} /></Field><Field label="Холбоо барих утас"><input value={branding.partner_phone} onChange={(e) => setBranding({ ...branding, partner_phone: e.target.value })} maxLength={40} /></Field></div>
          <Field label="Хамтрагч байгууллагуудын нэр (мөр бүрт нэг) "><textarea rows={3} value={branding.partner_organizations} onChange={(e) => setBranding({ ...branding, partner_organizations: e.target.value })} maxLength={1200} placeholder="Өмнөговь БОЭТ
Түмэн Мэлмий эмнэлэг" /></Field>
          <Field label="Хөл хэсгийн танилцуулга"><textarea rows={2} value={branding.footer_text} onChange={(e) => setBranding({ ...branding, footer_text: e.target.value })} maxLength={300} /></Field>
          <div className="gm-form-hint"><Palette size={15} /> URL талбарт зөвхөн https:// хаяг хадгална. Нүүр хуудасны өөрчлөлт хадгалсны дараа дахин ачаалахад харагдана.</div>
          <button className="gm-primary" disabled={busy}><Save size={16} /> Вэбийн дизайныг хадгалах</button>
        </form></div></section>}

        {tab === 'settings' && <section className="gm-page-content"><div className="gm-panel gm-settings-panel"><PanelTitle title="Эмнэлгийн үйл ажиллагааны тохиргоо" subtitle="Захиалгын үндсэн дүрэм болон үйлчлүүлэгчид харагдах мэдээлэл" />{isSuper && !selectedClinicId ? <div className="gm-empty"><Building2 size={26} /><b>Эмнэлэг сонгоно уу</b><span>Дээд хэсгийн жагсаалтаас тохиргоо өөрчлөх эмнэлгээ сонгоно.</span></div> : <form className="gm-form gm-settings-form" onSubmit={saveSettings}><Field label="Хэдэн хоногийн өмнөөс цаг авах боломжтой"><input type="number" min="1" max="180" value={settings.booking_horizon_days} onChange={(e) => setSettings({ ...settings, booking_horizon_days: Number(e.target.value) })} /></Field><Field label="Цаг захиалгын мэдэгдэл хүлээн авах утас"><input type="tel" inputMode="numeric" maxLength={8} pattern="[5-9][0-9]{7}" placeholder="Эмнэлгийн үндсэн утас" value={settings.booking_notification_phone} onChange={(e) => setSettings({ ...settings, booking_notification_phone: e.target.value.replace(/\D/g, '').slice(0, 8) })} /><small>Хоосон үлдээвэл эмнэлгийн үндсэн дугаар руу илгээнэ. Нэг дугаарыг хэд хэдэн эмнэлэг ашиглаж болно.</small></Field><label className="gm-check"><input type="checkbox" checked={settings.auto_confirm_bookings} onChange={(e) => setSettings({ ...settings, auto_confirm_bookings: e.target.checked })} /> OTP баталгаажсаны дараа захиалгыг автоматаар баталгаажуулах</label><Field label="Үйлчлүүлэгчид харагдах эмнэлгийн санамж"><textarea rows={4} value={settings.clinic_notice} onChange={(e) => setSettings({ ...settings, clinic_notice: e.target.value })} placeholder="Үзлэгт ирэхээс өмнө анхаарах зүйл, бэлтгэл..." /></Field><div className="gm-image-dimensions"><b>Зураг боловсруулах хэмжээ (px)</b><p>Доорх утгаар зураг WEBP хэлбэрт хөрвүүлэгдэж, яг заасан өргөн × өндөртэйгээр хадгалагдана. Логоны эх зураг бүтнээрээ багтана, нүүр болон эмчийн зураг хүрээг дүүргэж тайрагдана.</p><div className="gm-form-grid"><Field label="Эмнэлгийн лого — өргөн"><input type="number" min="80" max="800" value={settings.clinic_logo_width} onChange={(e) => setSettings({ ...settings, clinic_logo_width: Number(e.target.value) })} /></Field><Field label="Эмнэлгийн лого — өндөр"><input type="number" min="80" max="800" value={settings.clinic_logo_height} onChange={(e) => setSettings({ ...settings, clinic_logo_height: Number(e.target.value) })} /></Field><Field label="Нүүр зураг — өргөн"><input type="number" min="320" max="2000" value={settings.clinic_cover_width} onChange={(e) => setSettings({ ...settings, clinic_cover_width: Number(e.target.value) })} /></Field><Field label="Нүүр зураг — өндөр"><input type="number" min="120" max="1200" value={settings.clinic_cover_height} onChange={(e) => setSettings({ ...settings, clinic_cover_height: Number(e.target.value) })} /></Field><Field label="Эмчийн зураг — өргөн"><input type="number" min="120" max="1000" value={settings.doctor_photo_width} onChange={(e) => setSettings({ ...settings, doctor_photo_width: Number(e.target.value) })} /></Field><Field label="Эмчийн зураг — өндөр"><input type="number" min="120" max="1000" value={settings.doctor_photo_height} onChange={(e) => setSettings({ ...settings, doctor_photo_height: Number(e.target.value) })} /></Field></div></div><div className="gm-form-hint"><Bell size={15} /> SMS API түлхүүрийг энэ хэсэгт оруулахгүй. Cloudflare Worker Secrets-д хадгална.</div><button className="gm-primary" disabled={busy}><Save size={16} /> Тохиргоо хадгалах</button></form>}</div></section>}
      </main>
    </div>

    {helpOpen && <div className="gm-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setHelpOpen(false); }}><section className="gm-help-modal" role="dialog" aria-modal="true" aria-labelledby="gm-help-title"><button className="gm-close" onClick={() => setHelpOpen(false)} aria-label="Хаах"><X size={19} /></button><div className="gm-note-head"><span className="gm-note-icon"><BookOpen size={22} /></span><div><span className="gm-eyebrow">DRTIME · ХЭРЭГЛЭХ ЗААВАР</span><h2 id="gm-help-title">Системийн бүх хэсгийн заавар</h2><p>Өөрийн эрхэд харагдах цэсүүдийг ашиглах товч заавар.</p></div></div><div className="gm-help-list">{[
      { title: 'Нэвтрэх ба өөрийн мэдээлэл', text: 'Бүртгэлтэй утасны дугаар, нууц үгээр нэвтэрнэ. “Миний мэдээлэл” хэсгээс нэр, эмчийн профайл болон нууц үгээ шинэчилнэ. Эмч, сувилагч бүртгэлтэй утсаа OTP кодоор баталгаажуулж SMS мэдэгдэл хүлээн авна.' },
      { title: 'Ерөнхий хяналт', text: 'Эмнэлэг, эмч, өнөөдрийн болон ирээдүйн захиалгын тоо, дууссан үзлэг болон SMS илгээлтийн алдааг нэг дор харна.' },
      { title: 'Эмнэлгүүд', text: 'Эмнэлгийн нэр, төрөл, товч болон дэлгэрэнгүй танилцуулга, хаяг, утас, газрын зураг, Facebook, лого, нүүр зургийг оруулж нийтлэх эсвэл засварлана.' },
      { title: 'Эмнэлгийн төрөл', text: 'Системийн супер админ эмнэлгийн ангилал нэмэх, нэр өөрчлөх, идэвхгүй болгох боломжтой.' },
      { title: 'Ажилтнууд', text: 'Эмч, сувилагч, эмнэлгийн админы эрх үүсгэж, бүтэн нэр, мэргэжил, зураг, танилцуулгыг бүртгэнэ. Өмнө бүртгэлтэй эмчийг ижил утасны дугаараар өөр эмнэлэгт холбож болно.' },
      { title: 'Үйлчилгээ', text: 'Үйлчилгээнд эмч оноовол эмчийн нэрээр, эмч оноохгүй бол лаборатори, рентген, бариа засал зэрэг үйлчилгээний нэрээр цаг авна. Үйлчилгээний бие даасан хуваарийг “Цагийн хуваарь” хэсэгт “Үйлчилгээ:” гэж сонгож тохируулна.' },
      { title: 'Цагийн хуваарь', text: 'Эмч эсвэл бие даасан үйлчилгээг сонгож сар бүр ажиллах огноог тэмдэглэнэ. Долоо хоногийн гараг тус бүрийн ажиллах эсэх, эхлэх/дуусах цаг, завсарлага, нэг цагийн алхмыг тусад нь тохируулж хадгална. Календарьт тэмдэглээгүй өдөр сул цаг үүсэхгүй.' },
      { title: 'Цаг захиалгууд', text: 'Захиалгын бүртгэлийг эхлэх болон дуусах өдрөөр шүүнэ. Эхлэх өдөр анх нэвтрэхэд өнөөдөр, дуусах өдөр 7 хоногийн дараах өдөр байна. Захиалгын төлөвийг “Ирсэн”, “Дуусгах”, “Цуцлах” үйлдлээр шинэчилнэ. Эмч өвчтөнийг өөрийн сул цагт бүртгэж болно.' },
      { title: 'SMS мэдэгдэл', text: 'Эмнэлгийн админ илгээгдсэн, дараалалд байгаа болон алдаатай SMS-үүдийг шалгана. “Дахин илгээх” боломжтой мэдэгдлийг дахин илгээнэ. Дараалалд орсон төлөв нь утсанд хүрсэн гэсэн баталгаа биш.' },
      { title: 'Өөрчлөлтийн түүх', text: 'Ажилтан хэн, хэзээ эмнэлэг, хуваарь, захиалга болон бусад мэдээллийг өөрчилснийг аудитын бүртгэлээс харна.' },
      { title: 'Эмийн жор', text: 'Эмч AM-9A энгийн эмийн жорыг 3 хүртэл эмээр бичнэ. Эмийн нэрийг кирилл эсвэл латин үсгээр хайж лавлахаас сонгон, S хэсэгт хэрэглэх зааврыг бичнэ. Регистрийн дугаар нь 2 кирилл үсэг, 8 цифртэй. Ноорог хадгалах, жор эцэслэх, урд болон ар талтайгаар хэвлэх боломжтой. Жорын эмийн лавлахыг супер админ албан ёсны жагсаалтаас импортолно.' },
      { title: 'Үзлэгийн маягт', text: 'Эмнэлгийн админ үндсэн АМ-1Б маягтыг засварлах, мэргэжлээр тусгай маягт үүсгэх, талбар нэмэх/устгах, нэр, төрөл, бүлэг, сонголт болон заавал бөглөх эсэхийг тохируулна.' },
      { title: 'Эмнэлгийн тохиргоо', text: 'Цаг авах хугацаа, автоматаар баталгаажуулалт, үйлчлүүлэгчид харагдах санамж, зургийн хэмжээг тохируулна. Цаг захиалгын мэдэгдэл хүлээн авах дугаар нь үндсэн эмнэлгийн дугаараар эхэлж, хэд хэдэн эмнэлэг нэг дугаарыг давхар ашиглаж болно.' },
      { title: 'Вэбийн өнгө төрх', text: 'Системийн супер админ нүүр хуудасны лого, өнгө, үндсэн гарчиг, танилцуулга, зааврын алхмууд, “Бидний тухай”, хамтын ажиллагааны pop-up заавар, имэйл болон холбоо барих мэдээллийг өөрчилнө.' },
    ].map((item) => <article className="gm-help-item" key={item.title}><h3>{item.title}</h3><p>{item.text}</p></article>)}</div><div className="gm-help-footer"><span>Асуудал гарвал системийн админтай холбогдоно уу.</span><button className="gm-primary" onClick={() => setHelpOpen(false)}>Ойлголоо</button></div></section></div>}

    {profileOpen && <div className="gm-modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setProfileOpen(false); }}><section className="gm-profile-modal" role="dialog" aria-modal="true" aria-labelledby="gm-profile-title"><button className="gm-close" onClick={() => setProfileOpen(false)} aria-label="Хаах"><X size={19} /></button><div className="gm-note-head"><span className="gm-note-icon"><CircleUserRound size={22} /></span><div><span className="gm-eyebrow">ХУВИЙН ТОХИРГОО</span><h2 id="gm-profile-title">Миний мэдээлэл</h2><p>Нэвтрэх эрхтэй холбоотой мэдээллээ шинэчилнэ.</p></div></div>{profileLoading ? <div className="gm-empty"><RefreshCw className="gm-spin" /> Мэдээлэл ачаалж байна...</div> : <form className="gm-form gm-profile-form" onSubmit={saveProfile}>{error && <div className="gm-alert error"><AlertCircle size={15} />{error}</div>}<Field label="Овог нэр"><input value={profileForm.fullName} onChange={(e) => setProfileForm((current) => ({ ...current, fullName: e.target.value }))} maxLength={100} required /></Field><Field label="Бүртгэлтэй утасны дугаар"><input value={profileForm.phone} readOnly disabled /></Field>{user.role === 'doctor' && <><div className="gm-form-grid"><Field label="Эмчийн овог"><input value={profileForm.surname} onChange={(e) => setProfileForm((current) => ({ ...current, surname: e.target.value }))} maxLength={80} /></Field><Field label="Эмчийн нэр"><input value={profileForm.givenName} onChange={(e) => setProfileForm((current) => ({ ...current, givenName: e.target.value }))} maxLength={80} required /></Field><Field label="Мэргэжил"><input value={profileForm.specialty} onChange={(e) => setProfileForm((current) => ({ ...current, specialty: e.target.value }))} maxLength={120} /></Field><Field label="Албан тушаал"><input value={profileForm.title} onChange={(e) => setProfileForm((current) => ({ ...current, title: e.target.value }))} maxLength={100} /></Field><Field label="Туршлага (жил)"><input type="number" min="0" max="60" value={profileForm.experienceYears} onChange={(e) => setProfileForm((current) => ({ ...current, experienceYears: Number(e.target.value) }))} /></Field><Field label="Эмчийн зургийн холбоос"><input inputMode="url" value={profileForm.photoUrl} onChange={(e) => setProfileForm((current) => ({ ...current, photoUrl: e.target.value.trim() }))} placeholder="https://..." /></Field></div><Field label="Эмчийн танилцуулга"><textarea rows={3} maxLength={2000} value={profileForm.bio} onChange={(e) => setProfileForm((current) => ({ ...current, bio: e.target.value }))} /></Field></>}<div className="gm-profile-password"><h3>Нууц үг солих (заавал биш)</h3><div className="gm-form-grid"><Field label="Одоогийн нууц үг"><input type="password" autoComplete="current-password" value={profileForm.currentPassword} onChange={(e) => setProfileForm((current) => ({ ...current, currentPassword: e.target.value }))} /></Field><Field label="Шинэ нууц үг"><input type="password" autoComplete="new-password" minLength={10} value={profileForm.newPassword} onChange={(e) => setProfileForm((current) => ({ ...current, newPassword: e.target.value }))} placeholder="10-аас дээш тэмдэгт" /></Field><Field label="Шинэ нууц үг давтах"><input type="password" autoComplete="new-password" value={profileForm.confirmPassword} onChange={(e) => setProfileForm((current) => ({ ...current, confirmPassword: e.target.value }))} /></Field></div></div><div className="gm-form-hint"><ShieldCheck size={15} /> Утасны дугаар өөрчлөх нь SMS баталгаажуулалтыг шаарддаг тул энэ цонхонд түгжээтэй байна. Эмнэлгийн админд хандана уу.</div><div className="gm-form-actions"><button type="button" className="gm-secondary" onClick={() => setProfileOpen(false)}>Болих</button><button className="gm-primary" disabled={profileSaving}><Save size={16} /> {profileSaving ? 'Хадгалж байна...' : 'Мэдээлэл хадгалах'}</button></div></form>}</section></div>}

    {cancelTarget && user.role === 'doctor' && <div className="gm-modal-backdrop"><section className="gm-cancel-modal"><button className="gm-close" onClick={() => { setCancelTarget(null); setCancelReason(''); }}><X size={19} /></button><div className="gm-note-head"><span className="gm-note-icon cancel"><CalendarDays size={22} /></span><div><span className="gm-eyebrow">ЗАХИАЛГА ЦУЦЛАХ</span><h2>{cancelTarget.patient_name}</h2><p>{prettyDay(cancelTarget.starts_at)} · {prettyTime(cancelTarget.starts_at)} · {cancelTarget.service_name}</p></div></div><p className="gm-cancel-notice">Цуцалсан тухай SMS үйлчлүүлэгчийн бүртгэлтэй дугаарт очно. Таны бүртгэлтэй эмчийн дугаар болон доорх тайлбар мессежид орно.</p><form onSubmit={submitDoctorCancellation} className="gm-form"><Field label="Үйлчлүүлэгчид илгээх товч тайлбар"><textarea rows={4} maxLength={240} value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} placeholder="Жишээ: Эмч яаралтай шалтгаанаар ажиллах боломжгүй болсон тул уучлаарай. Өөр өдөр дахин цаг авна уу." required /></Field><div className="gm-form-hint">Тайлбарын эхний хэсгийг SMS-ийн 70 тэмдэгтийн хязгаарт тааруулж илгээнэ. Эмчийн утсыг боломжтой бол хамт оруулна.</div><div className="gm-form-actions"><button type="button" className="gm-secondary" onClick={() => { setCancelTarget(null); setCancelReason(''); }}>Болих</button><button type="submit" className="gm-primary" disabled={busy || cancelReason.trim().length < 3}>{busy ? 'Цуцалж байна...' : 'Цуцлаад SMS илгээх'}</button></div></form></section></div>}

    {selectedBooking && <div className="gm-modal-backdrop"><section className="gm-note-modal"><button className="gm-close" onClick={() => { setSelectedBooking(null); setSelectedClinicalTemplate(null); }}><X size={19} /></button><div className="gm-note-head"><span className="gm-note-icon"><FileText size={22} /></span><div><span className="gm-eyebrow">{selectedClinicalTemplate?.title ?? 'ЦАХИМ ҮЗЛЭГИЙН МАЯГТ'}</span><h2>{selectedBooking.patient_name}</h2><p>{selectedBooking.service_name} · {prettyDay(selectedBooking.starts_at)} · {prettyTime(selectedBooking.starts_at)}</p>{selectedClinicalTemplate?.specialty && <small>{selectedClinicalTemplate.specialty}</small>}</div></div><div className="gm-note-status"><StatusPill status={noteStatus} />{noteStatus === 'final' && <span>Эцэслэсэн тэмдэглэлийг дахин засах боломжгүй.</span>}</div>
      {selectedClinicalTemplate ? <div className="gm-note-grid gm-dynamic-note-grid">{selectedClinicalTemplate.fields.map((field, index) => <div className="gm-dynamic-note-field-wrap" key={field.id}>{field.group && (index === 0 || selectedClinicalTemplate.fields[index - 1]?.group !== field.group) && <h3 className="gm-note-group-heading">{field.group}</h3>}<label className={`gm-note-field ${field.type === 'checkbox' ? 'checkbox-field' : ''}`}><span>{field.label}{field.required && <i> *</i>}</span>{field.type === 'textarea' ? <textarea rows={3} disabled={noteStatus === 'final'} value={note[field.id] ?? ''} placeholder={field.placeholder} maxLength={field.maxLength} onChange={(e) => setNote({ ...note, [field.id]: e.target.value })} /> : field.type === 'select' ? <select disabled={noteStatus === 'final'} value={note[field.id] ?? ''} onChange={(e) => setNote({ ...note, [field.id]: e.target.value })}><option value="">Сонгоно уу</option>{field.options.map((option) => <option key={option} value={option}>{option}</option>)}</select> : field.type === 'checkbox' ? <input type="checkbox" disabled={noteStatus === 'final'} checked={note[field.id] === '1'} onChange={(e) => setNote({ ...note, [field.id]: e.target.checked ? '1' : '' })} /> : <input type={field.type} disabled={noteStatus === 'final'} value={note[field.id] ?? ''} placeholder={field.placeholder} maxLength={field.type === 'number' ? undefined : field.maxLength} onChange={(e) => setNote({ ...note, [field.id]: e.target.value })} />}{field.helpText && <small>{field.helpText}</small>}</label></div>)}</div> : <div className="gm-empty"><FileText size={22} /> Маягт ачаалж байна эсвэл идэвхтэй маягт алга.</div>}
      <div className="gm-note-actions"><button className="gm-secondary" onClick={() => openPrint(selectedBooking, note, selectedClinicalTemplate)} disabled={!selectedClinicalTemplate}><Printer size={16} /> Хэвлэх загвар</button><span /><button className="gm-secondary" onClick={() => void saveNote('draft')} disabled={noteBusy || noteStatus === 'final' || !selectedClinicalTemplate}>Түр хадгалах</button><button className="gm-primary" onClick={() => void saveNote('final')} disabled={noteBusy || noteStatus === 'final' || !selectedClinicalTemplate}><Check size={16} /> Эцэслэх</button></div></section></div>}

    {printBooking && <div className="gm-print-overlay"><div className="gm-print-toolbar"><button className="gm-secondary" onClick={() => setPrintBooking(null)}><ArrowLeft size={16} /> Буцах</button><button className="gm-primary" onClick={() => window.print()}><Printer size={16} /> Хэвлэх</button></div><article className="gm-print-sheet gm-clinical-print"><header><div className="gm-print-mark"><HeartPulse size={28} /></div><div><h1>{clinics.find((c) => c.id === printBooking.clinic_id)?.name ?? printBooking.clinic_name}</h1><p>Өмнөговь аймаг, Даланзадгад сум</p></div></header><h2>{printTemplate?.title ?? 'ЭМЧИЙН ҮЗЛЭГИЙН БҮРТГЭЛ'}</h2><div className="gm-print-meta"><span><b>Үйлчлүүлэгч:</b> {printBooking.patient_name}</span><span><b>Утас:</b> {printBooking.patient_phone}</span><span><b>Огноо:</b> {printBooking.starts_at.replace('T',' ').slice(0,16)}</span><span><b>{printBooking.doctor_given_name ? 'Эмч:' : 'Захиалгын төрөл:'}</b> {printBooking.doctor_given_name ? `${printBooking.doctor_surname} ${printBooking.doctor_given_name}` : 'Үйлчилгээний цаг'}</span><span><b>Үйлчилгээ:</b> {printBooking.service_name}</span></div><table className="gm-clinical-print-table"><thead><tr><th>Хэсэг</th><th>Бүртгэлийн талбар</th><th>Бөглөсөн мэдээлэл</th></tr></thead><tbody>{(printTemplate?.fields ?? []).map((field) => ({ field, value: printPayload[field.id] ?? '' })).filter(({ value }) => value.trim() !== '').map(({ field, value }) => <tr key={field.id}><td>{field.group}</td><th>{field.label}</th><td>{field.type === 'checkbox' ? (value === '1' ? 'Тийм' : 'Үгүй') : value}</td></tr>)}</tbody></table><footer><span>Эмчийн нэр, гарын үсэг: ____________________</span><span>Эмнэлгийн тамга: __________</span></footer><small>DrTime цахим бүртгэлээс хэвлэв. Өвчтөний мэдээлэл нууцлалтай.</small></article></div>}
  </div>;
}

function Metric({ icon, label, value, tone }: { icon: ReactNode; label: string; value: number; tone: string }) {
  return <div className="gm-metric"><span className={`gm-metric-icon ${tone}`}>{icon}</span><div><b>{value.toLocaleString('mn-MN')}</b><small>{label}</small></div><i /></div>;
}
function PanelTitle({ title, subtitle }: { title: string; subtitle: string }) { return <div className="gm-panel-title"><div><h2>{title}</h2><p>{subtitle}</p></div></div>; }
function Field({ label, children }: { label: string; children: ReactNode }) { return <label className="gm-field"><span>{label}</span>{children}</label>; }
function StatusPill({ status }: { status: string }) {
  const positive = ['active','published','confirmed','arrived','completed','final'].includes(status);
  const neutral = ['draft','pending'].includes(status);
  return <span className={`gm-status ${positive ? 'positive' : neutral ? 'neutral' : 'negative'}`}>{statusLabel(status) === status ? ({ active: 'Идэвхтэй', inactive: 'Идэвхгүй', published: 'Нийтэлсэн', draft: 'Ноорог', final: 'Эцэслэсэн' }[status] ?? status) : statusLabel(status)}</span>;
}
