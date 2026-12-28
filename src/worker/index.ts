import { clearSessionCookie, constantTimeEqual, decryptClinicalPayload, encryptClinicalPayload, getAuthUser, hashPassword, hmac, randomDigits, randomId, sha256, sessionCookie, verifyPassword } from './security';
import { processSmsJob, SendSmsError } from './sms';
import type { AuthUser, Env, SmsJob } from './types';

interface ClinicRow {
  id: string; slug: string; name: string; category: string; short_description: string;
  description: string; address: string; phone: string; logo_url: string | null;
  cover_url: string | null; theme_primary: string; theme_secondary: string; google_maps_url?: string | null; facebook_url?: string | null;
}
interface DoctorRow {
  id: string; clinic_id: string; surname: string; given_name: string; specialty: string;
  title: string; experience_years: number; bio: string; photo_url: string | null;
  is_service_resource?: number;
}
interface ServiceRow {
  id: string; clinic_id: string; doctor_id: string | null; booking_resource_id?: string | null; name: string;
  description: string; duration_minutes: number; price_mnt: number;
}
interface SlotContext {
  clinic: ClinicRow; doctor: DoctorRow; service: ServiceRow;
}


const DEFAULT_SITE_TYPOGRAPHY = {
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
} as const;

const SITE_FONT_FAMILIES = new Set(['system', 'Arial', 'Roboto', 'Inter', 'Noto Sans', 'Bahnschrift']);
const SITE_FONT_WEIGHTS = new Set([400, 500, 600, 700, 800]);

function sanitizeSiteTypography(value: unknown) {
  const input = value && typeof value === 'object' ? value as Record<string, unknown> : {};
  const result: Record<string, { fontFamily: string; desktopSize: number; mobileSize: number; fontWeight: number }> = {};
  for (const [key, defaults] of Object.entries(DEFAULT_SITE_TYPOGRAPHY)) {
    const raw = input[key] && typeof input[key] === 'object' ? input[key] as Record<string, unknown> : {};
    const numberInRange = (candidate: unknown, fallback: number) => {
      const parsed = typeof candidate === 'number' ? candidate : Number(candidate);
      return Number.isFinite(parsed) ? Math.max(10, Math.min(72, Math.round(parsed))) : fallback;
    };
    const weight = Number(raw.fontWeight);
    result[key] = {
      fontFamily: typeof raw.fontFamily === 'string' && SITE_FONT_FAMILIES.has(raw.fontFamily) ? raw.fontFamily : defaults.fontFamily,
      desktopSize: numberInRange(raw.desktopSize, defaults.desktopSize),
      mobileSize: numberInRange(raw.mobileSize, defaults.mobileSize),
      fontWeight: SITE_FONT_WEIGHTS.has(weight) ? weight : defaults.fontWeight,
    };
  }
  return result;
}

const DEFAULT_SITE_THEME = {
  primary: '#1167d5', secondary: '#eaf5ff', accent: '#10a9e8', background: '#f3f8ff', surface: '#ffffff',
  surface_alt: '#edf5ff', text: '#112b59', muted: '#7184a4', border: '#d9e6f7', hero_start: '#0a2457',
  hero_end: '#1559ce', header: '#ffffff', footer: '#0b2455',
  success: '#15966b', warning: '#d58a16', danger: '#d94b58', info: '#0b9fd1',
} as const;

function sanitizeSiteTheme(value: unknown) {
  const input = value && typeof value === 'object' ? value as Record<string, unknown> : {};
  const result: Record<string, string> = {};
  for (const [key, fallback] of Object.entries(DEFAULT_SITE_THEME)) {
    const candidate = safeString(input[key], 7);
    result[key] = /^#[0-9a-fA-F]{6}$/.test(candidate) ? candidate : fallback;
  }
  return result;
}

const DEFAULT_SITE_BRANDING = {
  typography: DEFAULT_SITE_TYPOGRAPHY,
  theme_tokens: DEFAULT_SITE_THEME,
  brand_name: 'DrTime',
  tagline: 'Эрүүл мэнд · Цаг захиалга',
  hero_kicker: 'ӨМНӨГОВЬ АЙМГИЙН НЭГДСЭН ҮЙЛЧИЛГЭЭ',
  hero_title_first: 'Эрүүл мэндийн',
  hero_title_highlight: 'цаг захиалга',
  hero_lead: 'Өөрт ойр эмнэлгээ сонгож, эмчийн сул цагийг хараад хэдхэн алхмаар цагаа баталгаажуулаарай.',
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
  hero_background_url: '',
  logo_url: '',
  primary_color: '#1167d5',
  secondary_color: '#eaf5ff',
  accent_color: '#10a9e8',
  about_text: 'DrTime нь эмнэлэг, эмч, үйлчлүүлэгчийг холбосон нэгдсэн цаг захиалгын платформ юм.',
  about_heading: 'Бидний тухай',
  partner_heading: 'Хамтран ажиллах байгууллагуудад',
  partner_text: 'Эмнэлэг, эрүүл мэндийн байгууллага болон эмч нар DrTime-д нэгдэж, цахим цаг захиалгын үйлчилгээг хамтран ашиглах боломжтой.',
  partner_modal_text: `DrTime.mn\n\nХэрэв та Эмнэлэг бүртгүүлэх бол:\n1. Эмнэлгийн нэр\n2. Эмнэлгийн үйл ажиллагааны төрөл\n3. Гар утасны дугаар\n4. Товч болон дэлгэрэнгүй танилцуулга\n5. Үндсэн хаяг\n6. Зураг\n\nХэрэв та Эмч бүртгүүлэх бол:\n1. Эмчийн Овог, Нэр /бүтэн/\n2. Ажилласан жил\n3. Эзэмшсэн мэргэжил\n4. Албан тушаал\n5. Эмчийн товч танилцуулга\n6. Зураг\n7. Гар утасны дугаар\n\nДээрх мэдээллээ AMAPXAH@gmail.com хаягаар илгээнэ үү.`,
  partner_email: 'AMAPXAH@gmail.com',
  partner_phone: '',
  partner_organizations: '',
  turnstile_site_key: '',
  footer_text: 'Өмнөговь аймгийн хувийн эмнэлгүүдийн нэгдсэн цаг захиалгын платформ.',
};

function safeHttpsUrl(value: unknown, max = 500): string | null {
  const raw = safeString(value, max);
  if (!raw) return null;
  try {
    const url = new URL(raw);
    return url.protocol === 'https:' ? url.toString() : null;
  } catch { return null; }
}

function safeImageUrl(value: unknown): string | null {
  const raw = safeString(value, 500);
  if (!raw) return null;
  if (/^\/api\/public\/media\/[a-f0-9-]{36}$/i.test(raw)) return raw;
  return safeHttpsUrl(raw);
}

const jsonHeaders = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' };

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), { status, headers: jsonHeaders });
}

function normalizePhone(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const digits = value.replace(/\D/g, '').replace(/^976/, '');
  return /^[5-9]\d{7}$/.test(digits) ? digits : null;
}

function safeString(value: unknown, max = 160): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

function medicineLatinize(value: string): string {
  const map: Record<string, string> = { а:'a', б:'b', в:'v', г:'g', д:'d', е:'e', ё:'yo', ж:'j', з:'z', и:'i', й:'i', к:'k', л:'l', м:'m', н:'n', о:'o', ө:'oe', п:'p', р:'r', с:'s', т:'t', у:'u', ү:'ue', ф:'f', х:'kh', ц:'ts', ч:'ch', ш:'sh', щ:'shch', ы:'y', э:'e', ю:'yu', я:'ya', ъ:'', ь:'' };
  return [...value.toLowerCase()].map((char) => map[char] ?? char).join('');
}

function medicineCyrillize(value: string): string {
  const replacements: Array<[RegExp, string]> = [
    [/shch/g, 'щ'], [/yo/g, 'ё'], [/yu/g, 'ю'], [/ya/g, 'я'], [/oe/g, 'ө'], [/ue/g, 'ү'],
    [/sh/g, 'ш'], [/ch/g, 'ч'], [/kh/g, 'х'], [/zh/g, 'ж'], [/ts/g, 'ц'],
  ];
  let result = value.toLowerCase();
  for (const [pattern, replacement] of replacements) result = result.replace(pattern, replacement);
  const letters: Record<string, string> = { a:'а', b:'б', v:'в', w:'в', g:'г', d:'д', e:'э', j:'ж', z:'з', i:'и', y:'ы', k:'к', l:'л', m:'м', n:'н', o:'о', p:'п', r:'р', s:'с', t:'т', u:'у', f:'ф', h:'х', c:'к' };
  return [...result].map((char) => letters[char] ?? char).join('');
}

function medicineSearchVariants(value: string): string[] {
  return [...new Set([value.trim().toLowerCase(), medicineLatinize(value), medicineCyrillize(value)])].filter((item) => item.length >= 2);
}

function isDateString(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T12:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function dateWeekday(date: string): number {
  return new Date(`${date}T12:00:00Z`).getUTCDay();
}

function addMinutes(date: string, minutes: number): string {
  const [day, clock] = date.split('T');
  const [hour, minute] = clock.split(':').map(Number);
  const total = hour * 60 + minute + minutes;
  const nextHour = Math.floor(total / 60).toString().padStart(2, '0');
  const nextMinute = (total % 60).toString().padStart(2, '0');
  return `${day}T${nextHour}:${nextMinute}:00`;
}

function toMongoliaDate(date: string): Date {
  return new Date(`${date}+08:00`);
}

type TurnstileVerification =
  | { ok: true }
  | { ok: false; code: 'TURNSTILE_SECRET_MISSING' | 'TURNSTILE_TOKEN_MISSING' | 'TURNSTILE_SECRET_INVALID' | 'TURNSTILE_TOKEN_EXPIRED' | 'TURNSTILE_REJECTED' | 'TURNSTILE_SERVICE_UNAVAILABLE'; providerCodes?: string[] };

async function verifyTurnstile(request: Request, token: string | undefined, env: Env): Promise<TurnstileVerification> {
  // Local development can run without Turnstile. Production always fails closed.
  if (!env.TURNSTILE_SECRET) {
    return env.APP_ENV !== 'production' ? { ok: true } : { ok: false, code: 'TURNSTILE_SECRET_MISSING' };
  }
  if (!token) return { ok: false, code: 'TURNSTILE_TOKEN_MISSING' };
  const form = new URLSearchParams({ secret: env.TURNSTILE_SECRET, response: token });
  const ip = request.headers.get('CF-Connecting-IP');
  if (ip) form.set('remoteip', ip);
  try {
    const response = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: form,
    });
    if (!response.ok) return { ok: false, code: 'TURNSTILE_SERVICE_UNAVAILABLE' };
    const result = await response.json() as { success?: boolean; 'error-codes'?: unknown };
    if (result.success === true) return { ok: true };
    const providerCodes = Array.isArray(result['error-codes'])
      ? result['error-codes'].filter((value): value is string => typeof value === 'string').slice(0, 5)
      : [];
    if (providerCodes.includes('invalid-input-secret') || providerCodes.includes('missing-input-secret')) {
      return { ok: false, code: 'TURNSTILE_SECRET_INVALID', providerCodes };
    }
    if (providerCodes.includes('timeout-or-duplicate') || providerCodes.includes('invalid-input-response') || providerCodes.includes('missing-input-response')) {
      return { ok: false, code: 'TURNSTILE_TOKEN_EXPIRED', providerCodes };
    }
    return { ok: false, code: 'TURNSTILE_REJECTED', providerCodes };
  } catch {
    return { ok: false, code: 'TURNSTILE_SERVICE_UNAVAILABLE' };
  }
}

function turnstileErrorMessage(result: Extract<TurnstileVerification, { ok: false }>): string {
  switch (result.code) {
    case 'TURNSTILE_SECRET_MISSING': return 'Серверийн Turnstile Secret Key тохируулагдаагүй байна. Төслийн хавтсанд npx wrangler secret put TURNSTILE_SECRET командыг ажиллуулж тухайн Site Key-тай хослох Secret Key-г оруулна уу.';
    case 'TURNSTILE_TOKEN_MISSING': return 'Баталгаажуулах widget-ийн Site Key ачаалагдаагүй байна. Системийн админ → Вэбийн өнгө төрх → Turnstile Site Key тохиргоог шалгана уу.';
    case 'TURNSTILE_SECRET_INVALID': return 'Turnstile Secret Key буруу эсвэл энэ Site Key-тай хослоогүй байна. Ижил widget-ийн Secret Key-г Worker-д тохируулна уу.';
    case 'TURNSTILE_TOKEN_EXPIRED': return 'Turnstile баталгаажуулах кодын хугацаа дууссан эсвэл дахин ашиглагдсан байна. Шалгалтыг дахин хийгээд дарна уу.';
    case 'TURNSTILE_SERVICE_UNAVAILABLE': return 'Cloudflare Turnstile баталгаажуулах сервертэй холбогдож чадсангүй. Интернэтээ шалгаад дахин оролдоно уу.';
    default: return `Turnstile шалгалт амжилтгүй боллоо${result.providerCodes?.length ? ` (${result.providerCodes.join(', ')})` : ''}. Site Key, Secret Key болон widget-ийн зөвшөөрсөн домэйныг шалгана уу.`;
  }
}

async function enqueueSms(env: Env, job: SmsJob): Promise<void> {
  // Never persist OTP message bodies. Other notification text is encrypted at rest for retry support.
  const protectedMessage = job.template === 'otp' || !env.CLINICAL_DATA_KEY
    ? null
    : await encryptClinicalPayload({ message: job.message }, env).catch(() => null);
  await env.DB.prepare(`
    INSERT INTO notification_logs (id, clinic_id, booking_id, recipient_phone, template, status, message_body)
    VALUES (?, ?, ?, ?, ?, 'queued', ?)
  `).bind(job.notificationId, job.clinicId, job.bookingId ?? null, job.phone, job.template, protectedMessage).run();
  try {
    await env.SMS_QUEUE.send(job);
  } catch (error) {
    await env.DB.prepare(`UPDATE notification_logs SET status = 'failed', error_code = 'QUEUE_SEND_FAILED' WHERE id = ?`)
      .bind(job.notificationId).run();
    throw error;
  }
}

async function enqueueDoctorBookingNotices(
  env: Env,
  clinicId: string,
  doctorId: string,
  serviceName: string,
  startsAt: string,
  patientName: string,
  patientPhone: string,
  bookingId: string,
): Promise<{ doctorQueued: boolean; nurseQueued: number; clinicQueued: boolean }> {
  // A standalone service has an internal scheduling resource but no clinician account.
  // Doctor alerts therefore remain empty for it, while the clinic contact always receives
  // a service-labelled booking notice.
  const doctorRecipients = await env.DB.prepare(`
    SELECT DISTINCT u.phone
    FROM users u
    JOIN doctors d ON d.user_id = u.id
    JOIN doctor_clinic_assignments a ON a.doctor_id = d.id
    LEFT JOIN doctor_sms_preferences p ON p.user_id = u.id
    WHERE a.clinic_id = ? AND a.doctor_id = ? AND a.is_active = 1
      AND d.is_active = 1 AND COALESCE(d.is_service_resource, 0) = 0
      AND u.role = 'doctor' AND u.is_active = 1
      AND u.phone_verified_at IS NOT NULL AND COALESCE(p.booking_alerts, 1) = 1
  `).bind(clinicId, doctorId).all<{ phone: string }>();
  const nurseRecipients = await env.DB.prepare(`
    SELECT DISTINCT phone FROM users
    WHERE clinic_id = ? AND role = 'nurse' AND is_active = 1 AND phone_verified_at IS NOT NULL
  `).bind(clinicId).all<{ phone: string }>();
  const clinic = await env.DB.prepare(`SELECT phone FROM clinics WHERE id = ? LIMIT 1`).bind(clinicId).first<{ phone: string | null }>();
  const configuredPhone = await readClinicSetting(env, clinicId, 'booking_notification_phone', '');
  const clinicPhone = normalizePhone(configuredPhone) ?? normalizePhone(clinic?.phone);

  const when = `${startsAt.slice(5, 10)} ${startsAt.slice(11, 16)}`;
  const prefix = `DrTime ${when}: `;
  const suffix = ` ${patientPhone} №${bookingId.slice(0, 6)}`;
  const availableNameChars = Math.max(10, 70 - Array.from(prefix).length - Array.from(suffix).length - 2);
  const patientChars = Math.min(8, Array.from(patientName).length, Math.max(4, Math.floor(availableNameChars * 0.28)));
  const compactName = Array.from(patientName).slice(0, patientChars).join('');
  const compactService = Array.from(serviceName).slice(0, Math.max(8, availableNameChars - Array.from(compactName).length)).join('');
  const message = `${prefix}${compactService}: ${compactName}${suffix}`;
  let doctorQueued = false;
  let nurseQueued = 0;
  let clinicQueued = false;
  if (clinicPhone) {
    try {
      await enqueueSms(env, { notificationId: randomId(), clinicId, bookingId, phone: clinicPhone, message, template: 'doctor_booking' });
      clinicQueued = true;
    } catch { /* Keep the booking; the failed message remains visible in the clinic SMS report. */ }
  }
  for (const recipient of doctorRecipients.results) {
    const phone = normalizePhone(recipient.phone);
    if (!phone) continue;
    try {
      await enqueueSms(env, { notificationId: randomId(), clinicId, bookingId, phone, message, template: 'doctor_booking' });
      doctorQueued = true;
    } catch { /* Booking is retained. */ }
  }
  for (const recipient of nurseRecipients.results) {
    const phone = normalizePhone(recipient.phone);
    if (!phone) continue;
    try {
      await enqueueSms(env, { notificationId: randomId(), clinicId, bookingId, phone, message, template: 'doctor_booking' });
      nurseQueued += 1;
    } catch { /* Keep the booking and expose notification failures in the SMS report. */ }
  }
  return { doctorQueued, nurseQueued, clinicQueued };
}

async function enqueueDoctorEventNotice(
  env: Env, clinicId: string, doctorId: string, bookingId: string,
  preference: 'cancellation_alerts' | 'reschedule_alerts', message: string,
): Promise<void> {
  const recipients = await env.DB.prepare(`
    SELECT DISTINCT u.phone
    FROM users u JOIN doctors d ON d.user_id = u.id
    JOIN doctor_clinic_assignments a ON a.doctor_id = d.id
    LEFT JOIN doctor_sms_preferences p ON p.user_id = u.id
    WHERE a.clinic_id = ? AND a.doctor_id = ? AND a.is_active = 1
      AND d.is_active = 1 AND u.role = 'doctor' AND u.is_active = 1
      AND u.phone_verified_at IS NOT NULL
      AND COALESCE(p.${preference}, 1) = 1
  `).bind(clinicId, doctorId).all<{ phone: string }>();
  for (const recipient of recipients.results) {
    const phone = normalizePhone(recipient.phone);
    if (!phone) continue;
    try {
      await enqueueSms(env, { notificationId: randomId(), clinicId, bookingId, phone, message, template: 'system' });
    } catch { /* Appointment state remains authoritative if an SMS cannot be queued. */ }
  }
}

async function getSlotContext(env: Env, clinicSlug: string, doctorId: string, serviceId: string): Promise<SlotContext | null> {
  const clinic = await env.DB.prepare(`SELECT * FROM clinics WHERE slug = ? AND is_published = 1`).bind(clinicSlug).first<ClinicRow>();
  if (!clinic) return null;
  const service = await env.DB.prepare(`SELECT * FROM services WHERE id = ? AND clinic_id = ? AND is_active = 1`)
    .bind(serviceId, clinic.id).first<ServiceRow>();
  if (!service) return null;
  const serviceOnly = !service.doctor_id && Boolean(service.booking_resource_id);
  const expectedResourceId = service.doctor_id ?? service.booking_resource_id ?? null;
  if (expectedResourceId && expectedResourceId !== doctorId) return null;
  const doctor = await env.DB.prepare(`
    SELECT d.* FROM doctors d
    JOIN doctor_clinic_assignments a ON a.doctor_id = d.id AND a.clinic_id = ? AND a.is_active = 1
    WHERE d.id = ? AND d.is_active = 1
      AND ((? = 1 AND COALESCE(d.is_service_resource, 0) = 1)
        OR (? = 0 AND COALESCE(d.is_service_resource, 0) = 0))
    LIMIT 1
  `).bind(clinic.id, doctorId, serviceOnly ? 1 : 0, serviceOnly ? 0 : 1).first<DoctorRow>();
  if (!doctor) return null;
  return { clinic, doctor, service };
}

async function isSlotAvailable(env: Env, context: SlotContext, startsAt: string): Promise<boolean> {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:00$/.test(startsAt)) return false;
  const date = startsAt.slice(0, 10);
  const time = startsAt.slice(11, 16);
  if (!isDateString(date)) return false;
  if (toMongoliaDate(startsAt).getTime() <= Date.now()) return false;
  const markedWorkday = await env.DB.prepare(`SELECT 1 FROM clinic_working_days WHERE doctor_id = ? AND clinic_id = ? AND work_date = ? LIMIT 1`)
    .bind(context.doctor.id, context.clinic.id, date).first();
  if (!markedWorkday) return false;
  const weekday = dateWeekday(date);
  const schedules = await env.DB.prepare(`
    SELECT * FROM clinic_schedules WHERE doctor_id = ? AND clinic_id = ? AND weekday = ? AND is_active = 1
    ORDER BY start_time
  `).bind(context.doctor.id, context.clinic.id, weekday).all<Record<string, unknown>>();
  if (!schedules.results.length) return false;

  const exception = await env.DB.prepare(`
    SELECT * FROM clinic_schedule_exceptions WHERE doctor_id = ? AND clinic_id = ? AND exception_date = ? LIMIT 1
  `).bind(context.doctor.id, context.clinic.id, date).first<{ is_day_off: number; start_time: string | null; end_time: string | null }>();
  if (exception?.is_day_off) return false;

  let insideSchedule = false;
  for (const schedule of schedules.results) {
    const start = String(exception?.start_time ?? schedule.start_time);
    const end = String(exception?.end_time ?? schedule.end_time);
    const breakStart = exception ? null : schedule.break_start as string | null;
    const breakEnd = exception ? null : schedule.break_end as string | null;
    const slotEnd = addMinutes(startsAt, context.service.duration_minutes).slice(11, 16);
    const slotStart = time;
    const toMinutes = (clock: string) => Number(clock.slice(0, 2)) * 60 + Number(clock.slice(3, 5));
    const interval = Math.max(5, Number(schedule.slot_minutes) || 30);
    const aligned = (toMinutes(slotStart) - toMinutes(start) + 1440) % interval === 0;
    if (aligned && slotStart >= start && slotEnd <= end) {
      const overlapsBreak = Boolean(breakStart && breakEnd && slotStart < breakEnd && slotEnd > breakStart);
      if (!overlapsBreak) insideSchedule = true;
    }
  }
  if (!insideSchedule) return false;
  const endsAt = addMinutes(startsAt, context.service.duration_minutes);
  const conflict = await env.DB.prepare(`
    SELECT id FROM bookings
    WHERE doctor_id = ? AND status <> 'cancelled'
      AND starts_at < ? AND ends_at > ?
    LIMIT 1
  `).bind(context.doctor.id, endsAt, startsAt).first<{ id: string }>();
  if (conflict) return false;
  const lockStarts: string[] = [];
  for (let offset = 0; offset < context.service.duration_minutes; offset += 5) lockStarts.push(addMinutes(startsAt, offset));
  const placeholders = lockStarts.map(() => '?').join(',');
  const lockConflict = await env.DB.prepare(`SELECT 1 FROM booking_slot_locks WHERE doctor_id = ? AND slot_start IN (${placeholders}) LIMIT 1`)
    .bind(context.doctor.id, ...lockStarts).first();
  return !lockConflict;
}

async function getAvailableSlotsWithStatus(
  env: Env,
  context: SlotContext,
  date: string,
): Promise<{ slots: string[]; reason: 'invalid_date' | 'workday_not_marked' | 'weekday_not_configured' | 'day_off' | 'no_free_slots' | 'available' }> {
  if (!isDateString(date)) return { slots: [], reason: 'invalid_date' };
  const dateStart = `${date}T00:00:00`;
  const nextDate = new Date(Date.parse(`${date}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
  const dateEnd = `${nextDate}T00:00:00`;
  const weekday = dateWeekday(date);
  const [markedWorkday, schedules, exception, bookingRows, lockRows] = await Promise.all([
    env.DB.prepare(`SELECT 1 FROM clinic_working_days WHERE doctor_id = ? AND clinic_id = ? AND work_date = ? LIMIT 1`)
      .bind(context.doctor.id, context.clinic.id, date).first(),
    env.DB.prepare(`SELECT * FROM clinic_schedules WHERE doctor_id = ? AND clinic_id = ? AND weekday = ? AND is_active = 1 ORDER BY start_time`)
      .bind(context.doctor.id, context.clinic.id, weekday).all<Record<string, unknown>>(),
    env.DB.prepare(`SELECT is_day_off, start_time, end_time FROM clinic_schedule_exceptions WHERE doctor_id = ? AND clinic_id = ? AND exception_date = ? LIMIT 1`)
      .bind(context.doctor.id, context.clinic.id, date).first<{ is_day_off: number; start_time: string | null; end_time: string | null }>(),
    env.DB.prepare(`SELECT starts_at, ends_at FROM bookings WHERE doctor_id = ? AND status <> 'cancelled' AND starts_at < ? AND ends_at > ?`)
      .bind(context.doctor.id, dateEnd, dateStart).all<{ starts_at: string; ends_at: string }>(),
    env.DB.prepare(`SELECT slot_start FROM booking_slot_locks WHERE doctor_id = ? AND slot_start >= ? AND slot_start < ?`)
      .bind(context.doctor.id, dateStart, dateEnd).all<{ slot_start: string }>(),
  ]);

  if (!markedWorkday) return { slots: [], reason: 'workday_not_marked' };
  if (!schedules.results.length) return { slots: [], reason: 'weekday_not_configured' };
  if (exception?.is_day_off) return { slots: [], reason: 'day_off' };

  const lockedStarts = new Set(lockRows.results.map((row) => row.slot_start));
  const now = Date.now();
  const slots: string[] = [];
  const toMinutes = (clock: string) => Number(clock.slice(0, 2)) * 60 + Number(clock.slice(3, 5));

  for (const schedule of schedules.results) {
    const startText = String(exception?.start_time ?? schedule.start_time ?? '');
    const endText = String(exception?.end_time ?? schedule.end_time ?? '');
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(startText) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(endText) || startText >= endText) continue;
    const slotStep = Math.max(5, Number(schedule.slot_minutes) || 30);
    const breakStart = exception ? null : (schedule.break_start as string | null);
    const breakEnd = exception ? null : (schedule.break_end as string | null);
    let cursor = startText;
    while (cursor < endText) {
      const startsAt = `${date}T${cursor}:00`;
      const endsAt = addMinutes(startsAt, context.service.duration_minutes);
      if (endsAt.slice(11, 16) > endText) break;
      const overlapsBreak = Boolean(breakStart && breakEnd && cursor < breakEnd && endsAt.slice(11, 16) > breakStart);
      const inPast = toMongoliaDate(startsAt).getTime() <= now;
      let hasLock = false;
      for (let offset = 0; offset < context.service.duration_minutes; offset += 5) {
        if (lockedStarts.has(addMinutes(startsAt, offset))) { hasLock = true; break; }
      }
      const overlapsBooking = bookingRows.results.some((booking) => booking.starts_at < endsAt && booking.ends_at > startsAt);
      const aligned = (toMinutes(cursor) - toMinutes(startText)) % slotStep === 0;
      if (aligned && !overlapsBreak && !inPast && !hasLock && !overlapsBooking) slots.push(cursor);
      const next = toMinutes(cursor) + slotStep;
      cursor = `${Math.floor(next / 60).toString().padStart(2, '0')}:${(next % 60).toString().padStart(2, '0')}`;
    }
  }
  const uniqueSlots = [...new Set(slots)].sort();
  return { slots: uniqueSlots, reason: uniqueSlots.length ? 'available' : 'no_free_slots' };
}

async function getAvailableSlots(env: Env, context: SlotContext, date: string): Promise<string[]> {
  return (await getAvailableSlotsWithStatus(env, context, date)).slots;
}

// Build a whole month's availability with a small, fixed number of D1 queries.
// This avoids one request and repeated per-slot database lookups for every calendar day.
async function getAvailableMonthSlots(env: Env, context: SlotContext, month: string, horizonDays: number): Promise<Record<string, string[]>> {
  const [year, monthNumber] = month.split('-').map(Number);
  const monthStart = `${month}-01`;
  const nextMonthStart = new Date(Date.UTC(year, monthNumber, 1)).toISOString().slice(0, 10);
  const daysInMonth = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  const [scheduleRows, exceptionRows, bookingRows, lockRows, workdayRows] = await Promise.all([
    env.DB.prepare(`SELECT * FROM clinic_schedules WHERE doctor_id = ? AND clinic_id = ? AND is_active = 1 ORDER BY weekday, start_time`)
      .bind(context.doctor.id, context.clinic.id).all<Record<string, unknown>>(),
    env.DB.prepare(`SELECT exception_date, is_day_off, start_time, end_time FROM clinic_schedule_exceptions WHERE doctor_id = ? AND clinic_id = ? AND exception_date >= ? AND exception_date < ?`)
      .bind(context.doctor.id, context.clinic.id, monthStart, nextMonthStart).all<{ exception_date: string; is_day_off: number; start_time: string | null; end_time: string | null }>(),
    env.DB.prepare(`SELECT starts_at, ends_at FROM bookings WHERE doctor_id = ? AND status <> 'cancelled' AND starts_at < ? AND ends_at > ?`)
      .bind(context.doctor.id, `${nextMonthStart}T00:00:00`, `${monthStart}T00:00:00`).all<{ starts_at: string; ends_at: string }>(),
    env.DB.prepare(`SELECT slot_start FROM booking_slot_locks WHERE doctor_id = ? AND slot_start >= ? AND slot_start < ?`)
      .bind(context.doctor.id, `${monthStart}T00:00:00`, `${nextMonthStart}T00:00:00`).all<{ slot_start: string }>(),
    env.DB.prepare(`SELECT work_date FROM clinic_working_days WHERE doctor_id = ? AND clinic_id = ? AND work_date >= ? AND work_date < ?`)
      .bind(context.doctor.id, context.clinic.id, monthStart, nextMonthStart).all<{ work_date: string }>(),
  ]);
  const schedulesByWeekday = new Map<number, Record<string, unknown>[]>();
  for (const row of scheduleRows.results) {
    const weekday = Number(row.weekday);
    schedulesByWeekday.set(weekday, [...(schedulesByWeekday.get(weekday) ?? []), row]);
  }
  const exceptionsByDate = new Map(exceptionRows.results.map((row) => [row.exception_date, row]));
  const markedWorkdays = new Set(workdayRows.results.map((row) => row.work_date));
  const lockedStarts = new Set(lockRows.results.map((row) => row.slot_start));
  const now = Date.now();
  const result: Record<string, string[]> = {};

  for (let dayNumber = 1; dayNumber <= daysInMonth; dayNumber += 1) {
    const date = `${month}-${String(dayNumber).padStart(2, '0')}`;
    const daySlots: string[] = [];
    result[date] = daySlots;
    if (!isWithinBookingHorizon(date, horizonDays) || !markedWorkdays.has(date)) continue;
    const schedules = schedulesByWeekday.get(dateWeekday(date)) ?? [];
    const exception = exceptionsByDate.get(date);
    if (!schedules.length || exception?.is_day_off) continue;

    for (const schedule of schedules) {
      const startText = String(exception?.start_time ?? schedule.start_time ?? '');
      const endText = String(exception?.end_time ?? schedule.end_time ?? '');
      if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(startText) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(endText) || startText >= endText) continue;
      const slotStep = Math.max(5, Number(schedule.slot_minutes) || 30);
      const breakStart = exception ? null : (schedule.break_start as string | null);
      const breakEnd = exception ? null : (schedule.break_end as string | null);
      let cursor = startText;
      while (cursor < endText) {
        const startAt = `${date}T${cursor}:00`;
        const endAt = addMinutes(startAt, context.service.duration_minutes);
        if (endAt.slice(11, 16) > endText) break;
        const overlapsBreak = Boolean(breakStart && breakEnd && cursor < breakEnd && endAt.slice(11, 16) > breakStart);
        let hasLock = false;
        for (let offset = 0; offset < context.service.duration_minutes; offset += 5) {
          if (lockedStarts.has(addMinutes(startAt, offset))) { hasLock = true; break; }
        }
        const overlapsBooking = bookingRows.results.some((booking) => booking.starts_at < endAt && booking.ends_at > startAt);
        if (!overlapsBreak && !hasLock && !overlapsBooking && toMongoliaDate(startAt).getTime() > now) daySlots.push(cursor);
        const [hours, minutes] = cursor.split(':').map(Number);
        const next = hours * 60 + minutes + slotStep;
        cursor = `${Math.floor(next / 60).toString().padStart(2, '0')}:${(next % 60).toString().padStart(2, '0')}`;
      }
    }
    result[date] = [...new Set(daySlots)].sort();
  }
  return result;
}

async function audit(env: Env, request: Request, userId: string | null, clinicId: string | null, action: string, entityType: string, entityId: string | null, metadata: Record<string, unknown> = {}): Promise<void> {
  const ip = request.headers.get('CF-Connecting-IP') ?? 'unknown';
  await env.DB.prepare(`
    INSERT INTO audit_logs (id, clinic_id, actor_user_id, action, entity_type, entity_id, ip_hash, metadata_json)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).bind(randomId(), clinicId, userId, action, entityType, entityId, env.OTP_HMAC_SECRET ? await hmac(ip, env.OTP_HMAC_SECRET) : await sha256(ip), JSON.stringify(metadata)).run();
}

async function consumeRateLimit(env: Env, subject: string, action: string, limit: number, windowSeconds: number): Promise<boolean> {
  const subjectHash = env.OTP_HMAC_SECRET ? await hmac(`${action}:${subject}`, env.OTP_HMAC_SECRET) : await sha256(`${action}:${subject}`);
  const windowMs = windowSeconds * 1000;
  const windowStartedAt = new Date(Math.floor(Date.now() / windowMs) * windowMs).toISOString();
  await env.DB.prepare(`
    INSERT INTO rate_limits (id, subject_hash, action, window_started_at, count, updated_at)
    VALUES (?, ?, ?, ?, 1, ?)
    ON CONFLICT(subject_hash, action, window_started_at)
    DO UPDATE SET count = rate_limits.count + 1, updated_at = excluded.updated_at
  `).bind(randomId(), subjectHash, action, windowStartedAt, new Date().toISOString()).run();
  const row = await env.DB.prepare(`SELECT count FROM rate_limits WHERE subject_hash = ? AND action = ? AND window_started_at = ?`)
    .bind(subjectHash, action, windowStartedAt).first<{ count: number }>();
  return (row?.count ?? limit + 1) <= limit;
}

type ClinicalFormField = {
  id: string; label: string; type: 'text' | 'textarea' | 'number' | 'date' | 'select' | 'checkbox';
  group: string; required: boolean; options: string[]; placeholder: string; helpText: string; maxLength: number;
};

function normalizeClinicalFormFields(value: unknown): ClinicalFormField[] | null {
  if (!Array.isArray(value) || value.length < 1 || value.length > 80) return null;
  const types = new Set(['text', 'textarea', 'number', 'date', 'select', 'checkbox']);
  const ids = new Set<string>();
  const fields: ClinicalFormField[] = [];
  for (const item of value) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return null;
    const row = item as Record<string, unknown>;
    const id = safeString(row.id, 48);
    const label = safeString(row.label, 120);
    const type = safeString(row.type, 16);
    if (!/^[a-zA-Z][a-zA-Z0-9_-]{1,47}$/.test(id) || ids.has(id) || label.length < 1 || !types.has(type)) return null;
    ids.add(id);
    const options = Array.isArray(row.options)
      ? row.options.filter((option): option is string => typeof option === 'string').slice(0, 30).map((option) => safeString(option, 100)).filter(Boolean)
      : [];
    if (type === 'select' && options.length < 1) return null;
    fields.push({
      id, label, type: type as ClinicalFormField['type'], group: safeString(row.group, 80),
      required: row.required === true, options, placeholder: safeString(row.placeholder, 160),
      helpText: safeString(row.helpText, 240),
      maxLength: Math.max(50, Math.min(10000, Number.isInteger(Number(row.maxLength)) ? Number(row.maxLength) : type === 'textarea' ? 6000 : 1000)),
    });
  }
  return fields;
}

function sanitizeClinicalPayload(value: unknown, fields: ClinicalFormField[]): Record<string, string> {
  const source = value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
  const result: Record<string, string> = {};
  for (const field of fields) {
    const raw = source[field.id];
    if (field.type === 'checkbox') result[field.id] = raw === true || raw === '1' || raw === 'true' ? '1' : '';
    else if (typeof raw === 'number' && Number.isFinite(raw)) result[field.id] = String(raw).slice(0, field.maxLength);
    else result[field.id] = safeString(raw, field.maxLength);
  }
  return result;
}

async function readClinicSetting<T>(env: Env, clinicId: string, key: string, fallback: T): Promise<T> {
  const row = await env.DB.prepare(`SELECT value_json FROM clinic_settings WHERE clinic_id = ? AND setting_key = ? LIMIT 1`)
    .bind(clinicId, key).first<{ value_json: string }>();
  if (!row) return fallback;
  try { return JSON.parse(row.value_json) as T; } catch { return fallback; }
}

function todayMongoliaIso(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ulaanbaatar', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}

function isWithinBookingHorizon(date: string, days: number): boolean {
  if (!isDateString(date)) return false;
  const now = new Date();
  const localToday = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ulaanbaatar', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
  const selected = Date.parse(`${date}T00:00:00+08:00`);
  const today = Date.parse(`${localToday}T00:00:00+08:00`);
  return selected >= today && selected <= today + Math.max(1, Math.min(180, days)) * 86_400_000;
}

async function getPublicBookingLookupSession(request: Request, env: Env): Promise<{ phone: string } | null> {
  const authorization = request.headers.get('Authorization') ?? '';
  const token = authorization.startsWith('Bearer ') ? authorization.slice(7).trim() : '';
  if (!token || token.length > 128) return null;
  const tokenHash = await sha256(token);
  const row = await env.DB.prepare(`
    SELECT phone FROM public_booking_lookup_sessions WHERE token_hash = ? AND expires_at > ? LIMIT 1
  `).bind(tokenHash, new Date().toISOString()).first<{ phone: string }>();
  return row ?? null;
}

async function listPublicPhoneBookings(env: Env, phone: string) {
  const rows = await env.DB.prepare(`
    SELECT b.id, b.patient_name AS patientName, b.starts_at AS startsAt, b.ends_at AS endsAt,
      b.status, b.cancellation_reason AS cancellationReason,
      c.name AS clinicName, c.slug AS clinicSlug, c.address AS clinicAddress,
      d.id AS doctorId,
      CASE WHEN COALESCE(d.is_service_resource, 0) = 1 THEN '' ELSE d.surname END AS doctorSurname,
      CASE WHEN COALESCE(d.is_service_resource, 0) = 1 THEN '' ELSE d.given_name END AS doctorGivenName,
      s.id AS serviceId, s.name AS serviceName, s.duration_minutes AS durationMinutes
    FROM bookings b
    JOIN clinics c ON c.id = b.clinic_id
    JOIN doctors d ON d.id = b.doctor_id
    JOIN services s ON s.id = b.service_id
    WHERE b.patient_phone = ?
      AND (date(b.starts_at) >= date('now','-365 day') OR b.status IN ('pending','confirmed'))
    ORDER BY CASE WHEN b.status IN ('pending','confirmed') THEN 0 ELSE 1 END,
      CASE WHEN b.status IN ('pending','confirmed') THEN b.starts_at END ASC,
      CASE WHEN b.status NOT IN ('pending','confirmed') THEN b.starts_at END DESC
    LIMIT 50
  `).bind(phone).all();
  return rows.results;
}

async function handlePublicApi(request: Request, env: Env, url: URL): Promise<Response | null> {
  if (request.method === 'POST' && url.pathname === '/api/public/booking-lookup/request') {
    const body = await request.json().catch(() => null) as Record<string, unknown> | null;
    const phone = normalizePhone(body?.phone);
    if (!phone) return json({ error: '8 оронтой утасны дугаараа зөв оруулна уу.' }, 400);
    if (!env.OTP_HMAC_SECRET) return json({ error: 'Системийн OTP тохиргоо хийгдээгүй байна.' }, 503);
    const turnstile = await verifyTurnstile(request, safeString(body?.turnstileToken, 2048) || undefined, env);
    if (!turnstile.ok) return json({ error: turnstileErrorMessage(turnstile), code: turnstile.code }, 403);
    const ip = request.headers.get('CF-Connecting-IP') ?? 'unknown';
    if (!await consumeRateLimit(env, ip, 'booking_lookup_ip', 20, 3600)) return json({ error: 'Хүсэлтийн хязгаарт хүрсэн байна. Дараа дахин оролдоно уу.' }, 429);
    if (!await consumeRateLimit(env, phone, 'booking_lookup_phone_hour', 5, 3600)) return json({ error: 'Энэ дугаарт нэг цагийн дотор код авах хязгаарт хүрсэн байна.' }, 429);
    const recent = await env.DB.prepare(`
      SELECT 1 AS found FROM public_booking_lookup_challenges
      WHERE phone = ? AND julianday(created_at) >= julianday('now','-60 seconds') LIMIT 1
    `).bind(phone).first<{ found: number }>();
    if (recent) return json({ error: 'Дахин код авахын өмнө 60 секунд хүлээнэ үү.' }, 429);
    const clinic = await env.DB.prepare(`SELECT id FROM clinics WHERE is_published = 1 ORDER BY name LIMIT 1`).first<{ id: string }>();
    if (!clinic) return json({ error: 'Одоогоор SMS илгээх байгууллагын тохиргоо олдсонгүй.' }, 503);

    const challengeId = randomId();
    const code = randomDigits(6);
    const now = new Date();
    const expiresAt = new Date(now.getTime() + 5 * 60_000).toISOString();
    const resendAfter = new Date(now.getTime() + 60_000).toISOString();
    const codeHmac = await hmac(`${challengeId}:${phone}:${code}`, env.OTP_HMAC_SECRET);
    await env.DB.prepare(`
      INSERT INTO public_booking_lookup_challenges (id, phone, code_hmac, expires_at, resend_after, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `).bind(challengeId, phone, codeHmac, expiresAt, resendAfter, now.toISOString()).run();
    try {
      await enqueueSms(env, {
        notificationId: randomId(), clinicId: clinic.id, phone,
        message: `DrTime код: ${code}. 5 минут хүчинтэй. Бусдад бүү дамжуул.`,
        template: 'otp',
      });
    } catch {
      await env.DB.prepare(`DELETE FROM public_booking_lookup_challenges WHERE id = ?`).bind(challengeId).run();
      return json({ error: 'Баталгаажуулах SMS илгээх боломжгүй байна. Түр хүлээгээд дахин оролдоно уу.' }, 502);
    }
    return json({ challengeId, maskedPhone: `${phone.slice(0, 2)}****${phone.slice(-2)}`, expiresInSeconds: 300 });
  }

  if (request.method === 'POST' && url.pathname === '/api/public/booking-lookup/verify') {
    const body = await request.json().catch(() => null) as Record<string, unknown> | null;
    if (!body || !env.OTP_HMAC_SECRET) return json({ error: 'Хүсэлтийн мэдээлэл буруу байна.' }, 400);
    const challengeId = safeString(body.challengeId, 64);
    const code = safeString(body.code, 6);
    if (!challengeId || !/^\d{6}$/.test(code)) return json({ error: '6 оронтой кодоо оруулна уу.' }, 400);
    const ip = request.headers.get('CF-Connecting-IP') ?? 'unknown';
    if (!await consumeRateLimit(env, ip, 'booking_lookup_verify_ip', 30, 3600)) return json({ error: 'Код шалгах хүсэлтийн хязгаарт хүрсэн байна.' }, 429);
    const challenge = await env.DB.prepare(`SELECT id, phone, code_hmac, expires_at, attempts, consumed_at FROM public_booking_lookup_challenges WHERE id = ? LIMIT 1`)
      .bind(challengeId).first<{ id: string; phone: string; code_hmac: string; expires_at: string; attempts: number; consumed_at: string | null }>();
    if (!challenge || challenge.consumed_at || challenge.expires_at <= new Date().toISOString() || challenge.attempts >= 5) {
      return json({ error: 'Кодын хугацаа дууссан эсвэл хүчингүй болсон байна. Дахин код авна уу.' }, 400);
    }
    const submittedHmac = await hmac(`${challenge.id}:${challenge.phone}:${code}`, env.OTP_HMAC_SECRET);
    if (!constantTimeEqual(submittedHmac, challenge.code_hmac)) {
      await env.DB.prepare(`UPDATE public_booking_lookup_challenges SET attempts = attempts + 1 WHERE id = ? AND consumed_at IS NULL AND attempts < 5`).bind(challengeId).run();
      return json({ error: 'Баталгаажуулах код буруу байна.' }, 400);
    }
    const now = new Date().toISOString();
    const token = randomId();
    const tokenHash = await sha256(token);
    const expiresAt = new Date(Date.now() + 20 * 60_000).toISOString();
    const results = await env.DB.batch([
      env.DB.prepare(`UPDATE public_booking_lookup_challenges SET consumed_at = ? WHERE id = ? AND consumed_at IS NULL AND expires_at > ? AND attempts < 5`)
        .bind(now, challengeId, now),
      env.DB.prepare(`INSERT INTO public_booking_lookup_sessions (token_hash, phone, expires_at, created_at)
        SELECT ?, phone, ?, ? FROM public_booking_lookup_challenges WHERE id = ? AND consumed_at = ?`)
        .bind(tokenHash, expiresAt, now, challengeId, now),
    ]);
    if ((results[0].meta.changes ?? 0) !== 1 || (results[1].meta.changes ?? 0) !== 1) return json({ error: 'Баталгаажуулах хүсэлт хүчингүй болсон байна. Дахин оролдоно уу.' }, 409);
    const bookings = await listPublicPhoneBookings(env, challenge.phone);
    return json({ token, expiresInSeconds: 1200, bookings });
  }

  if (request.method === 'GET' && url.pathname === '/api/public/booking-lookup/bookings') {
    const session = await getPublicBookingLookupSession(request, env);
    if (!session) return json({ error: 'Баталгаажуулалт дууссан байна. Утасны дугаараа дахин баталгаажуулна уу.' }, 401);
    return json({ bookings: await listPublicPhoneBookings(env, session.phone) });
  }

  const selfServiceBookingMatch = url.pathname.match(/^\/api\/public\/booking-lookup\/bookings\/([a-f0-9-]{36})\/(cancel|reschedule)$/i);
  if (selfServiceBookingMatch && request.method === 'POST') {
    const session = await getPublicBookingLookupSession(request, env);
    if (!session) return json({ error: 'Баталгаажуулалтын хугацаа дууссан байна. Дахин баталгаажуулна уу.' }, 401);
    const bookingId = selfServiceBookingMatch[1];
    const action = selfServiceBookingMatch[2];
    const booking = await env.DB.prepare(`
      SELECT b.id, b.clinic_id, b.doctor_id, b.service_id, b.patient_phone, b.starts_at, b.ends_at, b.status,
        c.slug AS clinic_slug, c.name AS clinic_name,
        CASE WHEN COALESCE(d.is_service_resource, 0) = 1 THEN '' ELSE d.given_name END AS doctor_name,
        s.name AS service_name, s.duration_minutes
      FROM bookings b JOIN clinics c ON c.id = b.clinic_id
      JOIN doctors d ON d.id = b.doctor_id JOIN services s ON s.id = b.service_id
      WHERE b.id = ? AND b.patient_phone = ? LIMIT 1
    `).bind(bookingId, session.phone).first<{ id: string; clinic_id: string; doctor_id: string; service_id: string; patient_phone: string; starts_at: string; ends_at: string; status: string; clinic_slug: string; clinic_name: string; doctor_name: string; service_name: string; duration_minutes: number }>();
    if (!booking) return json({ error: 'Таны дугаартай холбогдсон захиалга олдсонгүй.' }, 404);
    if (!['pending', 'confirmed'].includes(booking.status) || toMongoliaDate(booking.starts_at).getTime() <= Date.now()) {
      return json({ error: 'Энэ захиалгыг цуцлах эсвэл шилжүүлэх боломжгүй төлөвтэй байна.' }, 409);
    }

    if (action === 'cancel') {
      const now = new Date().toISOString();
      const changed = await env.DB.prepare(`
        UPDATE bookings SET status = 'cancelled', cancellation_reason = 'Үйлчлүүлэгч өөрөө цуцалсан.', cancelled_at = ?, updated_at = ?
        WHERE id = ? AND patient_phone = ? AND status IN ('pending','confirmed') AND starts_at = ?
      `).bind(now, now, bookingId, session.phone, booking.starts_at).run();
      if ((changed.meta.changes ?? 0) !== 1) return json({ error: 'Захиалга өөрчлөгдсөн байна. Жагсаалтаа шинэчлээд дахин оролдоно уу.' }, 409);
      await audit(env, request, null, booking.clinic_id, 'booking.customer_cancelled', 'booking', bookingId, { source: 'phone_otp_self_service' });
      try {
        const when = `${booking.starts_at.slice(5, 10)} ${booking.starts_at.slice(11, 16)}`;
        await enqueueSms(env, { notificationId: randomId(), clinicId: booking.clinic_id, bookingId, phone: session.phone, message: `DrTime: ${when} цагийн захиалгыг таны хүсэлтээр цуцаллаа.`, template: 'system' });
        if (booking.doctor_name) await enqueueDoctorEventNotice(env, booking.clinic_id, booking.doctor_id, bookingId, 'cancellation_alerts', `DrTime: ${when} цагийн ${booking.doctor_name} эмчийн захиалгыг үйлчлүүлэгч цуцаллаа.`);
      } catch { /* Cancellation remains saved even if a notification cannot be queued. */ }
      return json({ ok: true, bookings: await listPublicPhoneBookings(env, session.phone) });
    }

    const body = await request.json().catch(() => null) as Record<string, unknown> | null;
    const startsAt = safeString(body?.startsAt, 25);
    if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:00$/.test(startsAt) || !isDateString(startsAt.slice(0, 10))) return json({ error: 'Шинэ өдөр, цагийн формат буруу байна.' }, 400);
    if (startsAt.slice(0, 16) === booking.starts_at.slice(0, 16)) return json({ error: 'Одоогийн захиалгын цагтай ижил байна.' }, 400);
    const context = await getSlotContext(env, booking.clinic_slug, booking.doctor_id, booking.service_id);
    if (!context) return json({ error: 'Эмнэлэг, эмч эсвэл үйлчилгээ одоогоор захиалга авах боломжгүй байна.' }, 409);
    const horizon = await readClinicSetting(env, booking.clinic_id, 'booking_horizon_days', 30);
    if (!isWithinBookingHorizon(startsAt.slice(0, 10), Number(horizon) || 30) || !await isSlotAvailable(env, context, startsAt)) {
      return json({ error: 'Сонгосон цаг боломжгүй байна. Өөр өдөр, цаг сонгоно уу.' }, 409);
    }
    const endsAt = addMinutes(startsAt, booking.duration_minutes);
    const now = new Date().toISOString();
    const statements: D1PreparedStatement[] = [
      env.DB.prepare(`UPDATE bookings SET starts_at = ?, ends_at = ?, updated_at = ?
        WHERE id = ? AND patient_phone = ? AND status IN ('pending','confirmed') AND starts_at = ?`)
        .bind(startsAt, endsAt, now, bookingId, session.phone, booking.starts_at),
      env.DB.prepare(`DELETE FROM booking_slot_locks WHERE booking_id = ? AND EXISTS
        (SELECT 1 FROM bookings WHERE id = ? AND starts_at = ?)`)
        .bind(bookingId, bookingId, startsAt),
    ];
    for (let offset = 0; offset < booking.duration_minutes; offset += 5) {
      statements.push(env.DB.prepare(`INSERT INTO booking_slot_locks (clinic_id, doctor_id, slot_start, booking_id)
        SELECT ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM bookings WHERE id = ? AND starts_at = ?)`)
        .bind(booking.clinic_id, booking.doctor_id, addMinutes(startsAt, offset), bookingId, bookingId, startsAt));
    }
    try {
      const result = await env.DB.batch(statements);
      if ((result[0].meta.changes ?? 0) !== 1) return json({ error: 'Захиалга өөрчлөгдсөн байна. Жагсаалтаа шинэчлээд дахин оролдоно уу.' }, 409);
    } catch {
      return json({ error: 'Сонгосон цагийг өөр хүн түрүүлж авсан байна. Өөр цаг сонгоно уу.' }, 409);
    }
    await audit(env, request, null, booking.clinic_id, 'booking.customer_rescheduled', 'booking', bookingId, { source: 'phone_otp_self_service' });
    try {
      const when = `${startsAt.slice(5, 10)} ${startsAt.slice(11, 16)}`;
      const bookingLabel = booking.doctor_name ? `${booking.doctor_name} эмчийн` : `${booking.service_name} үйлчилгээний`;
      await enqueueSms(env, { notificationId: randomId(), clinicId: booking.clinic_id, bookingId, phone: session.phone, message: `DrTime: Таны ${booking.clinic_name} · ${bookingLabel} цаг ${when} болж шилжлээ.`, template: 'system' });
      if (booking.doctor_name) await enqueueDoctorEventNotice(env, booking.clinic_id, booking.doctor_id, bookingId, 'reschedule_alerts', `DrTime: ${booking.doctor_name} эмчийн захиалга ${when} болж шилжлээ.`);
    } catch { /* Keep the booking change even if SMS delivery is unavailable. */ }
    return json({ ok: true, bookings: await listPublicPhoneBookings(env, session.phone) });
  }

  const mediaMatch = url.pathname.match(/^\/api\/public\/media\/([a-f0-9-]{36})$/i);
  if (request.method === 'GET' && mediaMatch) {
    const media = await env.DB.prepare(`SELECT mime_type, data FROM uploaded_media WHERE id = ? LIMIT 1`)
      .bind(mediaMatch[1]).first<{ mime_type: string; data: ArrayBuffer }>();
    if (!media) return json({ error: 'Зураг олдсонгүй.' }, 404);
    return new Response(media.data, { headers: {
      'Content-Type': media.mime_type,
      'Cache-Control': 'public, max-age=86400, immutable',
      'X-Content-Type-Options': 'nosniff',
      'Cross-Origin-Resource-Policy': 'same-origin',
    } });
  }

  if (request.method === 'GET' && url.pathname === '/api/public/clinic-categories') {
    const result = await env.DB.prepare(`SELECT id, name, sort_order, is_active FROM clinic_categories WHERE is_active = 1 ORDER BY sort_order, name`).all();
    return json({ categories: result.results });
  }

  if (request.method === 'GET' && url.pathname === '/api/public/site-config') {
    const row = await env.DB.prepare(`SELECT value_json FROM app_settings WHERE key = 'site_branding' LIMIT 1`).first<{ value_json: string }>();
    let branding: Record<string, unknown> = DEFAULT_SITE_BRANDING;
    if (row?.value_json) { try { branding = { ...DEFAULT_SITE_BRANDING, ...JSON.parse(row.value_json) as Record<string, unknown> }; } catch { /* fallback to defaults */ } }
    branding.typography = sanitizeSiteTypography(branding.typography);
    branding.theme_tokens = sanitizeSiteTheme(branding.theme_tokens);
    // Site Key is public and may be supplied through admin branding, Worker vars, or Vite build env.
    if (!safeString(branding.turnstile_site_key, 200)) branding.turnstile_site_key = safeString(env.TURNSTILE_SITE_KEY, 200);
    return json({ branding });
  }


  if (request.method === 'GET' && url.pathname === '/api/public/clinics') {
    const result = await env.DB.prepare(`
      SELECT c.id, c.slug, c.name, c.category, c.short_description, c.address, c.phone, c.logo_url, c.cover_url, c.theme_primary, c.google_maps_url, c.facebook_url,
        (SELECT COUNT(*) FROM doctor_clinic_assignments a JOIN doctors d ON d.id = a.doctor_id WHERE a.clinic_id = c.id AND a.is_active = 1 AND d.is_active = 1 AND COALESCE(d.is_service_resource, 0) = 0) AS doctor_count,
        (SELECT COUNT(*) FROM services s WHERE s.clinic_id = c.id AND s.is_active = 1) AS service_count,
        COALESCE((SELECT group_concat(trim(COALESCE(d.surname, '') || ' ' || d.given_name || ' ' || d.specialty), ' ') FROM doctor_clinic_assignments a JOIN doctors d ON d.id = a.doctor_id WHERE a.clinic_id = c.id AND a.is_active = 1 AND d.is_active = 1 AND COALESCE(d.is_service_resource, 0) = 0), '') AS doctor_search_text,
        COALESCE((SELECT group_concat(trim(s.name || ' ' || s.description), ' ') FROM services s WHERE s.clinic_id = c.id AND s.is_active = 1), '') AS service_search_text
      FROM clinics c WHERE c.is_published = 1 ORDER BY c.name
    `).all();
    return json({ clinics: result.results });
  }

  const detailMatch = url.pathname.match(/^\/api\/public\/clinics\/([a-z0-9-]+)$/);
  if (request.method === 'GET' && detailMatch) {
    const clinic = await env.DB.prepare(`SELECT * FROM clinics WHERE slug = ? AND is_published = 1`).bind(detailMatch[1]).first<ClinicRow>();
    if (!clinic) return json({ error: 'Эмнэлэг олдсонгүй.' }, 404);
    const [doctors, services, clinicNotice] = await Promise.all([
      env.DB.prepare(`SELECT d.id, d.surname, d.given_name, d.specialty, d.title, d.experience_years, d.bio, d.photo_url FROM doctor_clinic_assignments a JOIN doctors d ON d.id = a.doctor_id WHERE a.clinic_id = ? AND a.is_active = 1 AND d.is_active = 1 AND COALESCE(d.is_service_resource, 0) = 0 ORDER BY d.given_name`).bind(clinic.id).all(),
      env.DB.prepare(`SELECT id, doctor_id, booking_resource_id, name, description, duration_minutes, price_mnt FROM services WHERE clinic_id = ? AND is_active = 1 ORDER BY name`).bind(clinic.id).all(),
      readClinicSetting(env, clinic.id, 'clinic_notice', ''),
    ]);
    return json({ clinic: { ...clinic, clinic_notice: clinicNotice }, doctors: doctors.results, services: services.results });
  }

  if (request.method === 'GET' && url.pathname === '/api/public/slots') {
    const clinicSlug = safeString(url.searchParams.get('clinic'), 80);
    const doctorId = safeString(url.searchParams.get('doctor'), 64);
    const serviceId = safeString(url.searchParams.get('service'), 64);
    const date = safeString(url.searchParams.get('date'), 10);
    const context = await getSlotContext(env, clinicSlug, doctorId, serviceId);
    if (!context || !isDateString(date)) return json({ error: 'Хүсэлтийн мэдээлэл буруу байна.' }, 400);
    const horizon = await readClinicSetting(env, context.clinic.id, 'booking_horizon_days', 30);
    if (!isWithinBookingHorizon(date, Number(horizon) || 30)) return json({ date, slots: [] });
    return json({ date, slots: await getAvailableSlots(env, context, date) });
  }

  if (request.method === 'GET' && url.pathname === '/api/public/month-slots') {
    const clinicSlug = safeString(url.searchParams.get('clinic'), 80);
    const doctorId = safeString(url.searchParams.get('doctor'), 64);
    const serviceId = safeString(url.searchParams.get('service'), 64);
    const month = safeString(url.searchParams.get('month'), 7);
    const context = await getSlotContext(env, clinicSlug, doctorId, serviceId);
    if (!context || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return json({ error: 'Сарын календарийн хүсэлт буруу байна.' }, 400);
    const horizon = await readClinicSetting(env, context.clinic.id, 'booking_horizon_days', 30);
    const slotsByDate = await getAvailableMonthSlots(env, context, month, Number(horizon) || 30);
    return json({ month, slotsByDate });
  }

  if (request.method === 'POST' && url.pathname === '/api/public/otp/request') {
    const body = await request.json().catch(() => null) as Record<string, unknown> | null;
    if (!body) return json({ error: 'Хүсэлтийн мэдээлэл буруу байна.' }, 400);
    const phone = normalizePhone(body.phone);
    const patientName = safeString(body.patientName, 100);
    const clinicSlug = safeString(body.clinicSlug, 80);
    const doctorId = safeString(body.doctorId, 64);
    const serviceId = safeString(body.serviceId, 64);
    const startsAt = safeString(body.startsAt, 25);
    if (!phone || patientName.length < 2 || !clinicSlug || !doctorId || !serviceId || !startsAt) {
      return json({ error: 'Нэр, утасны дугаар болон захиалгын мэдээллээ зөв оруулна уу.' }, 400);
    }
    const turnstile = await verifyTurnstile(request, safeString(body.turnstileToken, 2048) || undefined, env);
    if (!turnstile.ok) {
      return json({ error: turnstileErrorMessage(turnstile), code: turnstile.code, providerCodes: turnstile.providerCodes ?? [] }, 403);
    }
    const requestIp = request.headers.get('CF-Connecting-IP') ?? 'unknown';
    if (!await consumeRateLimit(env, requestIp, 'otp_request_ip', 60, 3600)) return json({ error: 'Энэ сүлжээнээс код хүсэх хязгаарт хүрсэн байна. Дараа дахин оролдоно уу.' }, 429);
    if (!env.OTP_HMAC_SECRET) return json({ error: 'Системийн OTP тохиргоо хийгдээгүй байна.' }, 503);
    const context = await getSlotContext(env, clinicSlug, doctorId, serviceId);
    const horizon = context ? await readClinicSetting(env, context.clinic.id, 'booking_horizon_days', 30) : 30;
    if (!context || !isWithinBookingHorizon(startsAt.slice(0, 10), Number(horizon) || 30) || !await isSlotAvailable(env, context, startsAt)) {
      return json({ error: 'Сонгосон цаг боломжгүй эсвэл захиалгын хугацааны хязгаараас гадуур байна. Өөр цаг сонгоно уу.' }, 409);
    }
    const rate = await env.DB.prepare(`
      SELECT COUNT(*) AS count FROM otp_challenges WHERE phone = ? AND julianday(created_at) >= julianday('now', '-60 seconds')
    `).bind(phone).first<{ count: number }>();
    const hourly = await env.DB.prepare(`
      SELECT COUNT(*) AS count FROM otp_challenges WHERE phone = ? AND julianday(created_at) >= julianday('now', '-1 hour')
    `).bind(phone).first<{ count: number }>();
    if ((rate?.count ?? 0) >= 1) return json({ error: 'Дахин код авахын өмнө 60 секунд хүлээнэ үү.' }, 429);
    if ((hourly?.count ?? 0) >= 5) return json({ error: 'Энэ дугаарт цагийн дотор код авах хязгаарт хүрсэн байна.' }, 429);

    const challengeId = randomId();
    const code = randomDigits(6);
    const now = Date.now();
    const expiresAt = new Date(now + 5 * 60_000).toISOString();
    const resendAfter = new Date(now + 60_000).toISOString();
    const codeHmac = await hmac(`${challengeId}:${phone}:${code}`, env.OTP_HMAC_SECRET);
    await env.DB.prepare(`
      INSERT INTO otp_challenges (id, clinic_id, doctor_id, service_id, patient_name, phone, starts_at, code_hmac, expires_at, resend_after, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).bind(challengeId, context.clinic.id, doctorId, serviceId, patientName, phone, startsAt, codeHmac, expiresAt, resendAfter, new Date().toISOString()).run();

    try {
      await enqueueSms(env, {
        notificationId: randomId(), clinicId: context.clinic.id, phone,
        message: `DrTime код: ${code}. 5 мин хүчинтэй. Бусдад бүү дамжуул.`,
        template: 'otp',
      });
    } catch {
      await env.DB.prepare(`DELETE FROM otp_challenges WHERE id = ?`).bind(challengeId).run();
      return json({ error: 'Баталгаажуулах SMS илгээх боломжгүй байна. Түр хүлээгээд дахин оролдоно уу.' }, 502);
    }
    return json({ challengeId, maskedPhone: `${phone.slice(0, 2)}****${phone.slice(-2)}`, expiresInSeconds: 300 });
  }

  if (request.method === 'POST' && url.pathname === '/api/public/otp/verify') {
    const body = await request.json().catch(() => null) as Record<string, unknown> | null;
    if (!body || !env.OTP_HMAC_SECRET) return json({ error: 'Хүсэлтийн мэдээлэл буруу байна.' }, 400);
    const challengeId = safeString(body.challengeId, 64);
    const code = safeString(body.code, 6);
    if (!challengeId || !/^\d{6}$/.test(code)) return json({ error: '6 оронтой кодоо оруулна уу.' }, 400);
    const verifyIp = request.headers.get('CF-Connecting-IP') ?? 'unknown';
    if (!await consumeRateLimit(env, verifyIp, 'otp_verify_ip', 120, 3600)) return json({ error: 'Код шалгах хүсэлтийн хязгаарт хүрсэн байна.' }, 429);
    const challenge = await env.DB.prepare(`SELECT * FROM otp_challenges WHERE id = ?`).bind(challengeId).first<{
      id: string; clinic_id: string; doctor_id: string; service_id: string; patient_name: string;
      phone: string; starts_at: string; code_hmac: string; expires_at: string; attempts: number; consumed_at: string | null;
    }>();
    if (!challenge || challenge.consumed_at || challenge.expires_at <= new Date().toISOString() || challenge.attempts >= 5) {
      return json({ error: 'Кодын хугацаа дууссан эсвэл хүчингүй болсон байна. Дахин код авна уу.' }, 400);
    }
    const submittedHmac = await hmac(`${challenge.id}:${challenge.phone}:${code}`, env.OTP_HMAC_SECRET);
    if (!constantTimeEqual(submittedHmac, challenge.code_hmac)) {
      await env.DB.prepare(`UPDATE otp_challenges SET attempts = attempts + 1 WHERE id = ? AND consumed_at IS NULL AND attempts < 5`)
        .bind(challengeId).run();
      return json({ error: 'Баталгаажуулах код буруу байна.' }, 400);
    }
    const context = await env.DB.prepare(`
      SELECT c.*, d.id AS doctor_id, s.id AS service_id, s.duration_minutes
      FROM clinics c
      JOIN doctors d ON d.clinic_id = c.id
      JOIN services s ON s.clinic_id = c.id
      WHERE c.id = ? AND d.id = ? AND s.id = ?
        AND ((s.doctor_id IS NULL AND s.booking_resource_id IS NOT NULL AND s.booking_resource_id = d.id AND d.is_service_resource = 1)
          OR ((s.doctor_id = d.id OR (s.doctor_id IS NULL AND s.booking_resource_id IS NULL)) AND COALESCE(d.is_service_resource, 0) = 0))
        AND c.is_published = 1 AND d.is_active = 1 AND s.is_active = 1
    `).bind(challenge.clinic_id, challenge.doctor_id, challenge.service_id).first<ClinicRow & { doctor_id: string; service_id: string; duration_minutes: number }>();
    if (!context) return json({ error: 'Эмнэлгийн мэдээлэл олдсонгүй.' }, 404);
    const doctor = await env.DB.prepare(`SELECT * FROM doctors WHERE id = ?`).bind(challenge.doctor_id).first<DoctorRow>();
    const service = await env.DB.prepare(`SELECT * FROM services WHERE id = ?`).bind(challenge.service_id).first<ServiceRow>();
    if (!doctor || !service || !await isSlotAvailable(env, { clinic: context, doctor, service }, challenge.starts_at)) {
      return json({ error: 'Энэ цаг аль хэдийн захиалагдсан байна. Өөр цаг сонгоно уу.' }, 409);
    }
    const bookingId = randomId();
    const endsAt = addMinutes(challenge.starts_at, service.duration_minutes);
    const autoConfirm = await readClinicSetting(env, challenge.clinic_id, 'auto_confirm_bookings', true);
    const bookingStatus = autoConfirm === false ? 'pending' : 'confirmed';
    const verifiedAt = new Date().toISOString();
    try {
      const lockStatements: D1PreparedStatement[] = [];
      for (let offset = 0; offset < service.duration_minutes; offset += 5) {
        const slotStart = addMinutes(challenge.starts_at, offset);
        lockStatements.push(env.DB.prepare(`
          INSERT INTO booking_slot_locks (clinic_id, doctor_id, slot_start, booking_id)
          SELECT clinic_id, doctor_id, ?, id FROM bookings WHERE id = ?
        `).bind(slotStart, bookingId));
      }
      const results = await env.DB.batch([
        env.DB.prepare(`UPDATE otp_challenges SET consumed_at = ? WHERE id = ? AND consumed_at IS NULL AND expires_at > ? AND attempts < 5`)
          .bind(verifiedAt, challengeId, verifiedAt),
        env.DB.prepare(`
          INSERT INTO bookings (id, clinic_id, doctor_id, service_id, patient_name, patient_phone, starts_at, ends_at, status, source, created_at, updated_at)
          SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, 'web', ?, ?
          WHERE EXISTS (SELECT 1 FROM otp_challenges WHERE id = ? AND consumed_at = ?)
        `).bind(bookingId, challenge.clinic_id, challenge.doctor_id, challenge.service_id, challenge.patient_name, challenge.phone,
          challenge.starts_at, endsAt, bookingStatus, verifiedAt, verifiedAt, challengeId, verifiedAt),
        ...lockStatements,
      ]);
      if ((results[0].meta.changes ?? 0) !== 1 || (results[1].meta.changes ?? 0) !== 1) {
        return json({ error: 'Баталгаажуулах хүсэлт хүчингүй болсон байна. Дахин оролдоно уу.' }, 409);
      }
    } catch {
      return json({ error: 'Энэ цаг саяхан өөр хүнээр захиалагдсан байна. Өөр цаг сонгоно уу.' }, 409);
    }

    const notificationResult = await enqueueDoctorBookingNotices(
      env, challenge.clinic_id, challenge.doctor_id, service.name, challenge.starts_at, challenge.patient_name, challenge.phone, bookingId,
    );
    await audit(env, request, null, challenge.clinic_id, 'booking.created', 'booking', bookingId, { source: 'public_web', doctorSmsQueued: notificationResult.doctorQueued, clinicSmsQueued: notificationResult.clinicQueued, nurseSmsQueued: notificationResult.nurseQueued, serviceId: service.id });
    return json({ booking: { id: bookingId, startsAt: challenge.starts_at, endsAt, status: bookingStatus }, notificationQueued: notificationResult.doctorQueued || notificationResult.clinicQueued }, 201);
  }
  return null;
}

async function handleAuth(request: Request, env: Env, url: URL): Promise<Response | null> {
  if (request.method === 'POST' && url.pathname === '/api/auth/login') {
    const body = await request.json().catch(() => null) as Record<string, unknown> | null;
    const phone = body ? normalizePhone(body.phone) : null;
    const password = body ? safeString(body.password, 200) : '';
    if (!phone || password.length < 8) return json({ error: 'Утас эсвэл нууц үг буруу байна.' }, 400);
    const loginIp = request.headers.get('CF-Connecting-IP') ?? 'unknown';
    const [phoneAllowed, ipAllowed] = await Promise.all([
      consumeRateLimit(env, phone, 'login_phone', 8, 900),
      consumeRateLimit(env, loginIp, 'login_ip', 40, 900),
    ]);
    if (!phoneAllowed || !ipAllowed) return json({ error: 'Нэвтрэх оролдлого хэт олон байна. 15 минутын дараа дахин оролдоно уу.' }, 429);
    const user = await env.DB.prepare(`SELECT * FROM users WHERE phone = ? LIMIT 1`).bind(phone).first<{
      id: string; clinic_id: string | null; phone: string; full_name: string; role: AuthUser['role']; password_hash: string; phone_verified_at: string | null; is_active: number;
    }>();
    if (!user || !await verifyPassword(password, user.password_hash)) return json({ error: 'Утас эсвэл нууц үг буруу байна.' }, 401);
    if (user.is_active !== 1) return json({ error: 'Таны нэвтрэх эрх одоогоор идэвхгүй байна. Эмнэлгийн админтай холбогдоно уу.' }, 403);
    const tokenBytes = crypto.getRandomValues(new Uint8Array(32));
    let tokenBinary = '';
    for (const byte of tokenBytes) tokenBinary += String.fromCharCode(byte);
    const token = btoa(tokenBinary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
    const tokenHash = await sha256(token);
    const ttlHours = Math.min(24, Math.max(1, Number(env.SESSION_TTL_HOURS ?? 8)));
    const expiresAt = new Date(Date.now() + ttlHours * 60 * 60_000).toISOString();
    await env.DB.prepare(`INSERT INTO sessions (id, user_id, token_hash, expires_at) VALUES (?, ?, ?, ?)`)
      .bind(randomId(), user.id, tokenHash, expiresAt).run();
    await audit(env, request, user.id, user.clinic_id, 'auth.login', 'user', user.id);
    const loginClinicIds = user.role === 'doctor'
      ? (await env.DB.prepare(`SELECT clinic_id FROM doctor_clinic_assignments WHERE doctor_id IN (SELECT id FROM doctors WHERE user_id = ?) AND is_active = 1`).bind(user.id).all<{ clinic_id: string }>()).results.map((row) => row.clinic_id)
      : user.clinic_id ? [user.clinic_id] : [];
    const response = json({ user: { id: user.id, clinicId: user.clinic_id, clinicIds: loginClinicIds, phone: user.phone, phoneVerifiedAt: user.phone_verified_at, fullName: user.full_name, role: user.role } });
    response.headers.set('Set-Cookie', sessionCookie(token, ttlHours * 60 * 60));
    return response;
  }
  if (request.method === 'POST' && url.pathname === '/api/auth/logout') {
    const token = request.headers.get('Cookie')?.split(';').map((part) => part.trim()).find((part) => part.startsWith('gobimed_session='))?.split('=').slice(1).join('=');
    if (token) await env.DB.prepare(`DELETE FROM sessions WHERE token_hash = ?`).bind(await sha256(decodeURIComponent(token))).run();
    const response = json({ ok: true });
    response.headers.set('Set-Cookie', clearSessionCookie());
    return response;
  }
  if (request.method === 'GET' && url.pathname === '/api/auth/me') {
    const user = await getAuthUser(request, env);
    return user ? json({ user: { id: user.id, clinicId: user.clinic_id, clinicIds: user.clinic_ids ?? [], phone: user.phone, phoneVerifiedAt: user.phone_verified_at, fullName: user.full_name, role: user.role } }) : json({ user: null }, 401);
  }
  if (url.pathname === '/api/auth/profile' && request.method === 'GET') {
    const user = await getAuthUser(request, env);
    if (!user) return json({ error: 'Нэвтрэх шаардлагатай.' }, 401);
    const doctor = user.role === 'doctor'
      ? await env.DB.prepare(`SELECT surname, given_name, specialty, title, experience_years, bio, photo_url FROM doctors WHERE user_id = ? AND is_active = 1 ORDER BY created_at LIMIT 1`)
        .bind(user.id).first<{ surname: string; given_name: string; specialty: string; title: string; experience_years: number; bio: string; photo_url: string | null }>()
      : null;
    return json({ profile: {
      fullName: user.full_name, phone: user.phone,
      surname: doctor?.surname ?? '', givenName: doctor?.given_name ?? '', specialty: doctor?.specialty ?? '',
      title: doctor?.title ?? 'Их эмч', experienceYears: doctor?.experience_years ?? 0, bio: doctor?.bio ?? '', photoUrl: doctor?.photo_url ?? '',
    } });
  }
  if (url.pathname === '/api/auth/profile' && request.method === 'PUT') {
    const user = await getAuthUser(request, env);
    if (!user) return json({ error: 'Нэвтрэх шаардлагатай.' }, 401);
    const body = await request.json().catch(() => null) as Record<string, unknown> | null;
    if (!body) return json({ error: 'Мэдээллийн формат буруу байна.' }, 400);
    const fullName = safeString(body.fullName, 100);
    if (fullName.length < 2) return json({ error: 'Овог нэрээ 2-100 тэмдэгтээр оруулна уу.' }, 400);
    const currentPassword = typeof body.currentPassword === 'string' ? body.currentPassword : '';
    const newPassword = typeof body.newPassword === 'string' ? body.newPassword : '';
    let passwordHash: string | null = null;
    if (newPassword) {
      if (newPassword.length < 10 || newPassword.length > 200) return json({ error: 'Шинэ нууц үг 10-200 тэмдэгт байх шаардлагатай.' }, 400);
      const stored = await env.DB.prepare(`SELECT password_hash FROM users WHERE id = ? AND is_active = 1`).bind(user.id).first<{ password_hash: string }>();
      if (!stored || !currentPassword || !await verifyPassword(currentPassword, stored.password_hash)) return json({ error: 'Одоогийн нууц үг буруу байна.' }, 401);
      passwordHash = await hashPassword(newPassword);
    }
    const statements = [passwordHash
      ? env.DB.prepare(`UPDATE users SET full_name = ?, password_hash = ?, updated_at = ? WHERE id = ? AND is_active = 1`).bind(fullName, passwordHash, new Date().toISOString(), user.id)
      : env.DB.prepare(`UPDATE users SET full_name = ?, updated_at = ? WHERE id = ? AND is_active = 1`).bind(fullName, new Date().toISOString(), user.id)];
    if (user.role === 'doctor') {
      const doctor = await env.DB.prepare(`SELECT id FROM doctors WHERE user_id = ? AND is_active = 1 ORDER BY created_at LIMIT 1`).bind(user.id).first<{ id: string }>();
      if (doctor) {
        const surname = safeString(body.surname, 80);
        const givenName = safeString(body.givenName, 80);
        if (givenName.length < 1) return json({ error: 'Эмчийн нэрээ оруулна уу.' }, 400);
        const experienceYears = Math.min(60, Math.max(0, Math.floor(Number(body.experienceYears) || 0)));
        const rawPhotoUrl = safeString(body.photoUrl, 500);
        const photoUrl = rawPhotoUrl ? safeImageUrl(rawPhotoUrl) : null;
        if (rawPhotoUrl && !photoUrl) return json({ error: 'Эмчийн зургийн холбоос HTTPS байх эсвэл DrTime-ийн дотоод зургийн холбоос байх шаардлагатай.' }, 400);
        const specialty = safeString(body.specialty, 120);
        const title = safeString(body.title, 100) || 'Их эмч';
        const bio = safeString(body.bio, 2000);
        statements.push(env.DB.prepare(`UPDATE doctors SET surname = ?, given_name = ?, specialty = ?, title = ?, experience_years = ?, bio = ?, photo_url = ? WHERE id = ? AND user_id = ?`)
          .bind(surname, givenName, specialty, title, experienceYears, bio, photoUrl, doctor.id, user.id));
      }
    }
    const results = await env.DB.batch(statements);
    if ((results[0].meta.changes ?? 0) !== 1) return json({ error: 'Таны мэдээллийг шинэчилж чадсангүй.' }, 409);
    await audit(env, request, user.id, user.clinic_id, 'auth.profile_updated', 'user', user.id, { passwordChanged: Boolean(passwordHash) });
    return json({ user: { id: user.id, clinicId: user.clinic_id, clinicIds: user.clinic_ids ?? [], phone: user.phone, phoneVerifiedAt: user.phone_verified_at, fullName, role: user.role } });
  }
  if (request.method === 'POST' && url.pathname === '/api/auth/phone-verification/request') {
    const user = await getAuthUser(request, env);
    if (!user) return json({ error: 'Нэвтрэх шаардлагатай.' }, 401);
    if (!['doctor','nurse'].includes(user.role) || !user.clinic_id) return json({ error: 'Энэ эрхэд утасны баталгаажуулалт шаардлагагүй.' }, 403);
    if (user.phone_verified_at) return json({ error: 'Утасны дугаар аль хэдийн баталгаажсан байна.' }, 409);
    if (!env.OTP_HMAC_SECRET) return json({ error: 'OTP тохиргоо хийгдээгүй байна.' }, 503);
    const ip = request.headers.get('CF-Connecting-IP') ?? 'unknown';
    const [phoneAllowed, ipAllowed] = await Promise.all([
      consumeRateLimit(env, user.phone, 'staff_phone_otp_phone', 3, 3600),
      consumeRateLimit(env, ip, 'staff_phone_otp_ip', 30, 3600),
    ]);
    if (!phoneAllowed || !ipAllowed) return json({ error: 'Баталгаажуулах кодын хүсэлтийн хязгаарт хүрсэн байна.' }, 429);
    const challengeId = randomId();
    const code = randomDigits(6);
    const now = new Date();
    const expiresAt = new Date(now.getTime() + 5 * 60_000).toISOString();
    const codeHmac = await hmac(`${challengeId}:${user.id}:${user.phone}:${code}`, env.OTP_HMAC_SECRET);
    await env.DB.batch([
      env.DB.prepare(`UPDATE staff_phone_challenges SET consumed_at = ? WHERE user_id = ? AND consumed_at IS NULL`).bind(now.toISOString(), user.id),
      env.DB.prepare(`INSERT INTO staff_phone_challenges (id, user_id, phone, code_hmac, expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?)`)
        .bind(challengeId, user.id, user.phone, codeHmac, expiresAt, now.toISOString()),
    ]);
    try {
      await enqueueSms(env, { notificationId: randomId(), clinicId: user.clinic_id, phone: user.phone, message: `DrTime ажилтны код: ${code}. 5 мин хүчинтэй.`, template: 'otp' });
    } catch {
      await env.DB.prepare(`DELETE FROM staff_phone_challenges WHERE id = ?`).bind(challengeId).run();
      return json({ error: 'Баталгаажуулах SMS илгээж чадсангүй. Дараа дахин оролдоно уу.' }, 502);
    }
    return json({ challengeId, expiresInSeconds: 300 });
  }
  if (request.method === 'POST' && url.pathname === '/api/auth/phone-verification/verify') {
    const user = await getAuthUser(request, env);
    if (!user) return json({ error: 'Нэвтрэх шаардлагатай.' }, 401);
    if (!['doctor','nurse'].includes(user.role) || !user.clinic_id) return json({ error: 'Энэ эрхэд утасны баталгаажуулалт шаардлагагүй.' }, 403);
    if (!env.OTP_HMAC_SECRET) return json({ error: 'OTP тохиргоо хийгдээгүй байна.' }, 503);
    const body = await request.json().catch(() => null) as Record<string, unknown> | null;
    const challengeId = safeString(body?.challengeId, 64);
    const code = safeString(body?.code, 6);
    if (!challengeId || !/^\d{6}$/.test(code)) return json({ error: '6 оронтой кодоо зөв оруулна уу.' }, 400);
    const verifyIp = request.headers.get('CF-Connecting-IP') ?? 'unknown';
    const [phoneVerifyAllowed, ipVerifyAllowed] = await Promise.all([
      consumeRateLimit(env, user.phone, 'staff_phone_verify_phone', 15, 900),
      consumeRateLimit(env, verifyIp, 'staff_phone_verify_ip', 60, 900),
    ]);
    if (!phoneVerifyAllowed || !ipVerifyAllowed) return json({ error: 'Код шалгах хүсэлтийн хязгаарт хүрсэн байна. Дараа дахин оролдоно уу.' }, 429);
    const challenge = await env.DB.prepare(`SELECT id, user_id, phone, code_hmac, expires_at, attempts, consumed_at FROM staff_phone_challenges WHERE id = ? AND user_id = ?`)
      .bind(challengeId, user.id).first<{ id: string; user_id: string; phone: string; code_hmac: string; expires_at: string; attempts: number; consumed_at: string | null }>();
    if (!challenge || challenge.consumed_at || challenge.expires_at <= new Date().toISOString() || challenge.attempts >= 5 || challenge.phone !== user.phone) {
      return json({ error: 'Баталгаажуулах кодын хугацаа дууссан эсвэл хүчингүй болсон байна.' }, 400);
    }
    const submittedHmac = await hmac(`${challenge.id}:${user.id}:${challenge.phone}:${code}`, env.OTP_HMAC_SECRET);
    if (!constantTimeEqual(submittedHmac, challenge.code_hmac)) {
      await env.DB.prepare(`UPDATE staff_phone_challenges SET attempts = attempts + 1 WHERE id = ? AND user_id = ? AND consumed_at IS NULL AND attempts < 5`).bind(challengeId, user.id).run();
      return json({ error: 'Баталгаажуулах код буруу байна.' }, 400);
    }
    const verifiedAt = new Date().toISOString();
    const results = await env.DB.batch([
      env.DB.prepare(`UPDATE staff_phone_challenges SET consumed_at = ? WHERE id = ? AND user_id = ? AND consumed_at IS NULL AND expires_at > ? AND attempts < 5`)
        .bind(verifiedAt, challengeId, user.id, verifiedAt),
      env.DB.prepare(`UPDATE users SET phone_verified_at = ?, updated_at = ? WHERE id = ? AND phone = ? AND is_active = 1 AND EXISTS (SELECT 1 FROM staff_phone_challenges WHERE id = ? AND consumed_at = ?)`)
        .bind(verifiedAt, verifiedAt, user.id, user.phone, challengeId, verifiedAt),
    ]);
    if ((results[0].meta.changes ?? 0) !== 1 || (results[1].meta.changes ?? 0) !== 1) return json({ error: 'Утасны баталгаажуулалт дууссан эсвэл өөрчлөгдсөн байна.' }, 409);
    await audit(env, request, user.id, user.clinic_id, 'staff.phone_verified', 'user', user.id);
    return json({ ok: true, phoneVerifiedAt: verifiedAt });
  }
  return null;
}

async function handleClinicalNotes(request: Request, env: Env, url: URL): Promise<Response | null> {
  const match = url.pathname.match(/^\/api\/doctor\/bookings\/([a-f0-9-]+)\/clinical-note$/i);
  if (!match || !['GET', 'PUT'].includes(request.method)) return null;
  const user = await getAuthUser(request, env);
  if (!user || !['doctor', 'clinic_admin'].includes(user.role)) return json({ error: 'Эмнэлгийн тэмдэглэлд нэвтрэх эрх шаардлагатай.' }, 401);
  const booking = await env.DB.prepare(`SELECT * FROM bookings WHERE id = ?`).bind(match[1]).first<{
    id: string; clinic_id: string; doctor_id: string; patient_name: string; patient_phone: string; status: string; starts_at: string;
  }>();
  if (!booking) return json({ error: 'Захиалга олдсонгүй.' }, 404);
  if (!['confirmed','arrived','completed'].includes(booking.status)) return json({ error: 'Энэ захиалгын төлөвт үзлэгийн тэмдэглэл нээх боломжгүй.' }, 409);
  if (!canAccessClinic(user, booking.clinic_id)) return json({ error: 'Энэ мэдээллийг үзэх эрхгүй.' }, 403);
  if (user.role === 'doctor') {
    const doctor = await env.DB.prepare(`SELECT d.id FROM doctors d JOIN doctor_clinic_assignments a ON a.doctor_id = d.id AND a.clinic_id = ? AND a.is_active = 1 WHERE d.user_id = ? AND d.is_active = 1 LIMIT 1`).bind(booking.clinic_id, user.id).first<{ id: string }>();
    if (!doctor || doctor.id !== booking.doctor_id) return json({ error: 'Энэ үзлэг танд хуваарилагдаагүй байна.' }, 403);
  } else {
    const permission = request.method === 'GET' ? 'clinical_notes.read' : 'clinical_notes.write';
    const allowed = await env.DB.prepare(`SELECT 1 FROM user_permissions WHERE user_id = ? AND permission_key = ? LIMIT 1`)
      .bind(user.id, permission).first();
    if (!allowed) return json({ error: 'Эмнэлгийн тэмдэглэлд хандах тусгай зөвшөөрөл шаардлагатай.' }, 403);
  }

  const doctorInfo = await env.DB.prepare(`SELECT d.specialty FROM doctors d JOIN doctor_clinic_assignments a ON a.doctor_id = d.id AND a.clinic_id = ? AND a.is_active = 1 WHERE d.id = ? AND d.is_active = 1 LIMIT 1`)
    .bind(booking.clinic_id, booking.doctor_id).first<{ specialty: string }>();
  const existingNote = await env.DB.prepare(`SELECT id, encrypted_payload, status, finalized_at, form_template_id, form_snapshot_json FROM clinical_notes WHERE booking_id = ?`)
    .bind(booking.id).first<{ id: string; encrypted_payload: string; status: string; finalized_at: string | null; form_template_id: string | null; form_snapshot_json: string | null }>();

  type ClinicalTemplateRow = { id: string; title: string; specialty: string; description: string; fields_json: string; is_default: number };
  const loadTemplate = async (preferredId?: string | null) => {
    let row: ClinicalTemplateRow | null = null;
    if (preferredId) {
      row = await env.DB.prepare(`SELECT id, title, specialty, description, fields_json, is_default FROM clinical_form_templates WHERE id = ? AND clinic_id = ?`)
        .bind(preferredId, booking.clinic_id).first<ClinicalTemplateRow>();
    }
    if (!row && doctorInfo?.specialty?.trim()) {
      row = await env.DB.prepare(`SELECT id, title, specialty, description, fields_json, is_default FROM clinical_form_templates WHERE clinic_id = ? AND specialty = ? AND is_active = 1 ORDER BY updated_at DESC LIMIT 1`)
        .bind(booking.clinic_id, doctorInfo.specialty.trim()).first<ClinicalTemplateRow>();
    }
    if (!row) {
      row = await env.DB.prepare(`SELECT id, title, specialty, description, fields_json, is_default FROM clinical_form_templates WHERE clinic_id = ? AND specialty = '' AND is_default = 1 AND is_active = 1 ORDER BY created_at LIMIT 1`)
        .bind(booking.clinic_id).first<ClinicalTemplateRow>();
    }
    if (!row) return null;
    let parsed: unknown;
    try { parsed = JSON.parse(row.fields_json); } catch { return null; }
    const fields = normalizeClinicalFormFields(parsed);
    if (!fields) return null;
    return { id: row.id, title: row.title, specialty: row.specialty, description: row.description, fields, is_default: row.is_default };
  };

  if (request.method === 'GET') {
    let template = await loadTemplate(existingNote?.form_template_id ?? null);
    if (template && existingNote?.form_snapshot_json) {
      try {
        const snapshotFields = normalizeClinicalFormFields(JSON.parse(existingNote.form_snapshot_json));
        if (snapshotFields) template = { ...template, fields: snapshotFields };
      } catch { /* Fall back to the stored form template if its snapshot is malformed. */ }
    }
    if (!template) return json({ error: 'Энэ эмнэлэгт идэвхтэй үзлэгийн маягт олдсонгүй. Админ АМ-1Б үндсэн маягтыг идэвхжүүлнэ үү.' }, 503);
    if (!existingNote) {
      await audit(env, request, user.id, booking.clinic_id, 'clinical_note.form_opened', 'booking', booking.id, { templateId: template.id });
      const initialPayload: Record<string, string> = {};
      for (const field of template.fields) {
        if (field.id === 'patient_full_name') initialPayload[field.id] = booking.patient_name;
        if (field.id === 'patient_phone') initialPayload[field.id] = booking.patient_phone;
        if (field.id === 'visit_date') initialPayload[field.id] = booking.starts_at.slice(0, 10);
      }
      return json({ note: null, template, initialPayload });
    }
    try {
      const payload = await decryptClinicalPayload(existingNote.encrypted_payload, env);
      await audit(env, request, user.id, booking.clinic_id, 'clinical_note.viewed', 'booking', booking.id);
      return json({ note: { id: existingNote.id, payload, status: existingNote.status, finalizedAt: existingNote.finalized_at }, template });
    } catch {
      return json({ error: 'Эмнэлгийн тэмдэглэлийг тайлах боломжгүй байна.' }, 503);
    }
  }

  const contentLength = Number(request.headers.get('Content-Length') ?? 0);
  if (contentLength > 100_000) return json({ error: 'Үзлэгийн тэмдэглэлийн хэмжээ хэтэрсэн байна.' }, 413);
  const body = await request.json().catch(() => null) as Record<string, unknown> | null;
  if (!body || !body.payload || typeof body.payload !== 'object' || Array.isArray(body.payload)) return json({ error: 'Үзлэгийн мэдээлэл дутуу байна.' }, 400);
  const status = body.status === 'final' ? 'final' : 'draft';
  if (existingNote?.status === 'final') return json({ error: 'Эцэслэн баталгаажсан тэмдэглэл засварлах боломжгүй. Нэмэлт тайлбарын горим дараагийн хувилбарт орно.' }, 409);
  const requestedTemplateId = safeString(body.templateId, 64) || existingNote?.form_template_id || null;
  let template = await loadTemplate(requestedTemplateId);
  if (template && existingNote?.form_snapshot_json) {
    try {
      const snapshotFields = normalizeClinicalFormFields(JSON.parse(existingNote.form_snapshot_json));
      if (snapshotFields) template = { ...template, fields: snapshotFields };
    } catch { /* Fall back to the stored form template if its snapshot is malformed. */ }
  }
  if (!template) return json({ error: 'Үзлэгийн маягт олдсонгүй эсвэл идэвхгүй байна. Админтай холбогдоно уу.' }, 409);
  const cleanPayload = sanitizeClinicalPayload(body.payload, template.fields);
  if (status === 'final') {
    const missing = template.fields.filter((field) => field.required && !cleanPayload[field.id]?.trim()).map((field) => field.label);
    if (missing.length) return json({ error: `Заавал бөглөх талбар дутуу байна: ${missing.slice(0, 5).join(', ')}` }, 400);
  }
  let encrypted: string;
  try { encrypted = await encryptClinicalPayload(cleanPayload, env); }
  catch { return json({ error: 'Эмнэлгийн мэдээллийн шифрлэлтийн тохиргоо алдаатай байна.' }, 503); }
  const noteId = existingNote?.id ?? booking.id;
  const now = new Date().toISOString();
  const revision = await env.DB.prepare(`SELECT COALESCE(MAX(revision_no), 0) + 1 AS next FROM clinical_note_revisions WHERE note_id = ?`)
    .bind(noteId).first<{ next: number }>();
  const revisionId = randomId();
  await env.DB.batch([
    env.DB.prepare(`
      INSERT INTO clinical_notes (id, clinic_id, booking_id, doctor_id, encrypted_payload, status, finalized_at, created_at, updated_at, form_template_id, form_snapshot_json)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(booking_id) DO UPDATE SET encrypted_payload = excluded.encrypted_payload, status = excluded.status,
        finalized_at = excluded.finalized_at, updated_at = excluded.updated_at, form_template_id = excluded.form_template_id,
        form_snapshot_json = excluded.form_snapshot_json
    `).bind(noteId, booking.clinic_id, booking.id, booking.doctor_id, encrypted, status, status === 'final' ? now : null, now, now, template.id, JSON.stringify(template.fields)),
    env.DB.prepare(`INSERT INTO clinical_note_revisions (id, note_id, revision_no, updated_by, encrypted_payload, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`)
      .bind(revisionId, noteId, revision?.next ?? 1, user.id, encrypted, status, now),
  ]);
  await audit(env, request, user.id, booking.clinic_id, 'clinical_note.saved', 'booking', booking.id, { status, revision: revision?.next ?? 1, templateId: template.id });
  return json({ ok: true, status, revision: revision?.next ?? 1 });
}

async function handlePrescriptions(request: Request, env: Env, url: URL): Promise<Response | null> {
  const path = url.pathname;
  if (!path.startsWith('/api/doctor/prescriptions') && !path.startsWith('/api/doctor/medicines/search')) return null;
  const user = await getAuthUser(request, env);
  if (!user) return json({ error: 'Нэвтрэх шаардлагатай.' }, 401);
  if (user.role !== 'doctor') return json({ error: 'Эмийн жор бичих эрх зөвхөн эмчийн бүртгэлд байна.' }, 403);

  const schema = await env.DB.prepare(`SELECT name FROM sqlite_master WHERE type = 'table' AND name IN ('prescriptions', 'medicine_catalog')`).all<{ name: string }>();
  const availableTables = new Set((schema.results ?? []).map((item) => item.name));
  const missingTables = ['prescriptions', 'medicine_catalog'].filter((name) => !availableTables.has(name));
  if (missingTables.length) {
    return json({ code: 'PRESCRIPTION_MIGRATION_REQUIRED', error: `Эмийн жорын D1 бүтэц суулгагдаагүй байна. ${missingTables.join(', ')} хүснэгт байхгүй. PowerShell дээр npm run db:migrate:remote командыг ажиллуулаад хуудсаа дахин нээнэ үү.` }, 503);
  }
  const clinicId = safeString(url.searchParams.get('clinicId'), 64) || '';
  const selectedClinicId = clinicId || user.clinic_id || user.clinic_ids?.[0] || '';
  if (!selectedClinicId || !canAccessClinic(user, selectedClinicId)) return json({ error: 'Эмнэлгийн сонголт буруу эсвэл эрх хүрэхгүй байна.' }, 403);

  const context = await env.DB.prepare(`
    SELECT d.id AS doctor_id, d.surname, d.given_name, d.title,
      COALESCE(NULLIF(d.public_phone, ''), u.phone) AS doctor_phone,
      c.id AS clinic_id, c.name AS clinic_name, c.phone AS clinic_phone
    FROM doctors d
    JOIN users u ON u.id = d.user_id
    JOIN doctor_clinic_assignments a ON a.doctor_id = d.id AND a.clinic_id = ? AND a.is_active = 1
    JOIN clinics c ON c.id = a.clinic_id
    WHERE d.user_id = ? AND d.is_active = 1 AND u.is_active = 1
    LIMIT 1
  `).bind(selectedClinicId, user.id).first<{
    doctor_id: string; surname: string; given_name: string; title: string;
    doctor_phone: string; clinic_id: string; clinic_name: string; clinic_phone: string;
  }>();
  if (!context) return json({ error: 'Сонгосон эмнэлэгт таны идэвхтэй эмчийн бүртгэл олдсонгүй.' }, 403);

  const method = request.method;
  if (path === '/api/doctor/medicines/search' && method === 'GET') {
    const query = safeString(url.searchParams.get('q'), 100);
    if (query.length < 2) return json({ medicines: [], source: 'local_catalog', catalogReady: false });
    const variants = medicineSearchVariants(query).slice(0, 3);
    const patterns = variants.map((term) => `%${term.replace(/[!%_]/g, (match) => `!${match}`)}%`);
    const where = variants.map(() => `(trade_name LIKE ? ESCAPE '!' OR inn LIKE ? ESCAPE '!' OR strength LIKE ? ESCAPE '!' OR dosage_form LIKE ? ESCAPE '!' OR manufacturer LIKE ? ESCAPE '!' OR aliases LIKE ? ESCAPE '!')`).join(' OR ');
    const bindings = patterns.flatMap((pattern) => [pattern, pattern, pattern, pattern, pattern, pattern]);
    const primaryPrefix = `${variants[0].replace(/[!%_]/g, (match) => `!${match}`)}%`;
    const rows = await env.DB.prepare(`
      SELECT id, external_id, trade_name, inn, strength, dosage_form,
        package_description, manufacturer, country, registration_no
      FROM medicine_catalog
      WHERE is_active = 1 AND (${where})
      ORDER BY CASE WHEN trade_name LIKE ? ESCAPE '!' THEN 0 WHEN inn LIKE ? ESCAPE '!' THEN 1 ELSE 2 END,
        trade_name COLLATE NOCASE LIMIT 40
    `).bind(...bindings, primaryPrefix, primaryPrefix).all();
    const count = await env.DB.prepare(`SELECT COUNT(*) AS count FROM medicine_catalog WHERE is_active = 1`).first<{ count: number }>();
    return json({ medicines: rows.results, source: 'local_catalog', catalogReady: (count?.count ?? 0) > 0, totalCatalogItems: count?.count ?? 0 });
  }

  if (!env.CLINICAL_DATA_KEY) return json({ code: 'CLINICAL_DATA_KEY_MISSING', error: 'Эмнэлзүйн мэдээллийн CLINICAL_DATA_KEY нууц тохиргоо дутуу байна. Cloudflare Worker Secret-ийг шалгана уу.' }, 503);

  if (path === '/api/doctor/prescriptions' && method === 'GET') {
    const rows = await env.DB.prepare(`
      SELECT id, encrypted_payload, status, prescription_date, expires_on, issued_at, created_at, updated_at
      FROM prescriptions WHERE clinic_id = ? AND doctor_id = ? AND status <> 'void'
      ORDER BY prescription_date DESC, created_at DESC LIMIT 100
    `).bind(selectedClinicId, context.doctor_id).all<{
      id: string; encrypted_payload: string; status: 'draft' | 'issued'; prescription_date: string;
      expires_on: string; issued_at: string | null; created_at: string; updated_at: string;
    }>();
    const prescriptions = [];
    for (const row of rows.results) {
      try {
        const payload = await decryptClinicalPayload(row.encrypted_payload, env) as Record<string, unknown>;
        prescriptions.push({
          id: row.id, status: row.status, prescriptionDate: row.prescription_date,
          expiresOn: row.expires_on, issuedAt: row.issued_at, createdAt: row.created_at,
          patientName: safeString(payload.patientName, 120),
          medicinesCount: Array.isArray(payload.medicines) ? payload.medicines.length : 0,
        });
      } catch {
        return json({ code: 'CLINICAL_DATA_KEY_INVALID', error: 'Жорын шифрлэсэн мэдээллийг тайлж чадсангүй. CLINICAL_DATA_KEY буруу эсвэл өөрчлөгдсөн байж болзошгүй. Өмнөх нууц түлхүүрээ сэргээж шалгана уу.' }, 503);
      }
    }
    const catalogCount = await env.DB.prepare(`SELECT COUNT(*) AS count FROM medicine_catalog WHERE is_active = 1`).first<{ count: number }>();
    return json({ prescriptions, prescriber: {
      clinicName: context.clinic_name, clinicPhone: context.clinic_phone,
      doctorName: `${context.surname} ${context.given_name}`.trim(),
      doctorTitle: context.title, doctorPhone: context.doctor_phone,
    }, catalogReady: (catalogCount?.count ?? 0) > 0, totalCatalogItems: catalogCount?.count ?? 0 });
  }

  const itemMatch = path.match(/^\/api\/doctor\/prescriptions\/([a-f0-9-]+)$/i);
  if (itemMatch && method === 'GET') {
    const row = await env.DB.prepare(`SELECT * FROM prescriptions WHERE id = ? AND clinic_id = ? AND doctor_id = ? AND status <> 'void'`)
      .bind(itemMatch[1], selectedClinicId, context.doctor_id).first<{
        id: string; encrypted_payload: string; status: 'draft' | 'issued'; prescription_date: string;
        expires_on: string; issued_at: string | null; created_at: string;
      }>();
    if (!row) return json({ error: 'Жор олдсонгүй.' }, 404);
    let payload: Record<string, unknown>;
    try { payload = await decryptClinicalPayload(row.encrypted_payload, env) as Record<string, unknown>; }
    catch { return json({ code: 'CLINICAL_DATA_KEY_INVALID', error: 'Жорын шифрлэсэн мэдээллийг тайлж чадсангүй. CLINICAL_DATA_KEY буруу эсвэл өөрчлөгдсөн байж болзошгүй. Өмнөх нууц түлхүүрээ сэргээж шалгана уу.' }, 503); }
    return json({ prescription: {
      id: row.id, status: row.status, prescriptionDate: row.prescription_date,
      expiresOn: row.expires_on, issuedAt: row.issued_at, ...payload,
    }, prescriber: {
      clinicName: context.clinic_name, clinicPhone: context.clinic_phone,
      doctorName: `${context.surname} ${context.given_name}`.trim(),
      doctorTitle: context.title, doctorPhone: context.doctor_phone,
    } });
  }

  if ((path === '/api/doctor/prescriptions' && method === 'POST') || (itemMatch && method === 'PUT')) {
    const body = await request.json().catch(() => null) as Record<string, unknown> | null;
    if (!body) return json({ error: 'Жорын мэдээллийн формат буруу байна.' }, 400);
    const patientName = safeString(body.patientName, 120);
    const registerNo = safeString(body.registerNo, 10).toUpperCase();
    const age = body.age === '' || body.age === null || body.age === undefined ? Number.NaN : Number(body.age);
    const sex = safeString(body.sex, 20);
    const diagnosis = safeString(body.diagnosis, 300);
    const status = body.status === 'issued' ? 'issued' : 'draft';
    if (patientName.length < 2) return json({ error: 'Өвчтөний овог, нэрийг бүрэн оруулна уу.' }, 400);
    if (!/^[А-ЯЁӨҮ]{2}\d{8}$/u.test(registerNo)) return json({ error: 'Регистрийн дугаар 2 кирилл үсэг, 8 тооноос бүрдэнэ. Жишээ: АБ12345678.' }, 400);
    if (!Number.isInteger(age) || age < 0 || age > 120) return json({ error: 'Өвчтөний насыг 0–120 хооронд бүхэл тоогоор оруулна уу.' }, 400);
    if (!['Эрэгтэй', 'Эмэгтэй'].includes(sex)) return json({ error: 'Өвчтөний хүйсийг сонгоно уу.' }, 400);
    const rawMedicines = Array.isArray(body.medicines) ? body.medicines as Record<string, unknown>[] : [];
    if (rawMedicines.length < 1 || rawMedicines.length > 3) return json({ error: 'Нэг жорт 1–3 төрлийн эм сонгоно уу.' }, 400);
    const inputMedicines = rawMedicines;
    if (status === 'issued' && !diagnosis.trim()) return json({ error: 'Оношоо оруулна уу.' }, 400);

    const medicines = [];
    for (const item of inputMedicines) {
      const medicineId = safeString(item.medicineId, 64);
      const instruction = safeString(item.instruction, 600);
      if (!medicineId || (status === 'issued' && instruction.length < 2)) return json({ error: 'Эм бүрийн нэр болон хэрэглэх зааврыг бөглөнө үү.' }, 400);
      const medicine = await env.DB.prepare(`
        SELECT id, trade_name, inn, strength, dosage_form, package_description, manufacturer, registration_no
        FROM medicine_catalog WHERE id = ? AND is_active = 1
      `).bind(medicineId).first<Record<string, string>>();
      if (!medicine) return json({ error: 'Сонгосон эмийн лавлахын бүртгэл олдсонгүй. Дахин хайж сонгоно уу.' }, 409);
      medicines.push({ ...medicine, medicineId: medicine.id, instruction });
    }

    const today = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Ulaanbaatar', year: 'numeric', month: '2-digit', day: '2-digit',
    }).format(new Date());
    const expiresDate = new Date(`${today}T12:00:00Z`);
    expiresDate.setUTCDate(expiresDate.getUTCDate() + 7);
    const expiresOn = expiresDate.toISOString().slice(0, 10);
    const now = new Date().toISOString();
    let encrypted: string;
    try { encrypted = await encryptClinicalPayload({ patientName, registerNo, age, sex, diagnosis, medicines }, env); }
    catch { return json({ code: 'CLINICAL_DATA_KEY_INVALID', error: 'Жорын мэдээллийг шифрлэж чадсангүй. CLINICAL_DATA_KEY нь Base64 хэлбэртэй, яг 32 byte түлхүүр эсэхийг шалгана уу.' }, 503); }

    if (itemMatch) {
      const existing = await env.DB.prepare(`SELECT status FROM prescriptions WHERE id = ? AND clinic_id = ? AND doctor_id = ?`)
        .bind(itemMatch[1], selectedClinicId, context.doctor_id).first<{ status: string }>();
      if (!existing) return json({ error: 'Жор олдсонгүй.' }, 404);
      if (existing.status !== 'draft') return json({ error: 'Эцэслэн бичсэн жорыг засварлах боломжгүй.' }, 409);
      await env.DB.prepare(`UPDATE prescriptions SET encrypted_payload = ?, status = ?, prescription_date = ?, expires_on = ?, issued_at = ?, updated_at = ? WHERE id = ? AND clinic_id = ? AND doctor_id = ? AND status = 'draft'`)
        .bind(encrypted, status, today, expiresOn, status === 'issued' ? now : null, now, itemMatch[1], selectedClinicId, context.doctor_id).run();
      await audit(env, request, user.id, selectedClinicId, 'prescription.updated', 'prescription', itemMatch[1], { status, medicineCount: medicines.length });
      return json({ id: itemMatch[1], status, prescriptionDate: today, expiresOn });
    }

    const id = randomId();
    await env.DB.prepare(`INSERT INTO prescriptions (id, clinic_id, doctor_id, encrypted_payload, status, prescription_date, expires_on, issued_at, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .bind(id, selectedClinicId, context.doctor_id, encrypted, status, today, expiresOn, status === 'issued' ? now : null, now, now).run();
    await audit(env, request, user.id, selectedClinicId, 'prescription.created', 'prescription', id, { status, medicineCount: medicines.length });
    return json({ id, status, prescriptionDate: today, expiresOn }, 201);
  }
  return json({ error: 'Жорын хүсэлтийн зам эсвэл арга буруу байна.' }, 405);
}

function canAccessClinic(user: AuthUser, clinicId: string): boolean {
  return user.role === 'super_admin' || user.clinic_id === clinicId || Boolean(user.clinic_ids?.includes(clinicId));
}

function isAdmin(user: AuthUser): boolean {
  return user.role === 'super_admin' || user.role === 'clinic_admin';
}

function validTime(value: unknown): value is string {
  return typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

async function doctorForUser(env: Env, user: AuthUser): Promise<string | null> {
  if (user.role !== 'doctor') return null;
  const row = await env.DB.prepare(`SELECT id FROM doctors WHERE user_id = ? AND is_active = 1 LIMIT 1`)
    .bind(user.id).first<{ id: string }>();
  return row?.id ?? null;
}


async function handleManagement(request: Request, env: Env, url: URL): Promise<Response | null> {
  if (!url.pathname.startsWith('/api/manage/')) return null;
  const user = await getAuthUser(request, env);
  if (!user) return json({ error: 'Нэвтрэх шаардлагатай.' }, 401);
  const path = url.pathname;
  const method = request.method;

  if (path === '/api/manage/doctor-sms') {
    if (user.role !== 'doctor') return json({ error: 'Энэ тохиргоог зөвхөн эмч өөрөө удирдана.' }, 403);
    if (method === 'GET') {
      const row = await env.DB.prepare(`SELECT booking_alerts, cancellation_alerts, reschedule_alerts, daily_summary, updated_at FROM doctor_sms_preferences WHERE user_id = ?`)
        .bind(user.id).first<{ booking_alerts: number; cancellation_alerts: number; reschedule_alerts: number; daily_summary: number; updated_at: string }>();
      return json({ preferences: row ?? { booking_alerts: 1, cancellation_alerts: 1, reschedule_alerts: 1, daily_summary: 0, updated_at: null }, phone: user.phone, phoneVerified: Boolean(user.phone_verified_at), provider: 'SendSMS.mn' });
    }
    if (method === 'PUT') {
      const body = await request.json().catch(() => null) as Record<string, unknown> | null;
      if (!body || ['booking_alerts','cancellation_alerts','reschedule_alerts','daily_summary'].some((key) => typeof body[key] !== 'boolean')) {
        return json({ error: 'Мэдэгдлийн тохиргоог бүрэн сонгоно уу.' }, 400);
      }
      const now = new Date().toISOString();
      await env.DB.prepare(`INSERT INTO doctor_sms_preferences (user_id, booking_alerts, cancellation_alerts, reschedule_alerts, daily_summary, updated_at)
        VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET booking_alerts=excluded.booking_alerts, cancellation_alerts=excluded.cancellation_alerts, reschedule_alerts=excluded.reschedule_alerts, daily_summary=excluded.daily_summary, updated_at=excluded.updated_at`)
        .bind(user.id, Number(body.booking_alerts), Number(body.cancellation_alerts), Number(body.reschedule_alerts), Number(body.daily_summary), now).run();
      return json({ ok: true, updatedAt: now });
    }
    if (method === 'POST') {
      if (!user.phone_verified_at) return json({ error: 'SMS туршихын өмнө бүртгэлтэй утсаа баталгаажуулна уу.' }, 403);
      const phone = normalizePhone(user.phone);
      if (!phone) return json({ error: 'Бүртгэлтэй утасны дугаар буруу байна.' }, 400);
      const doctorId = await doctorForUser(env, user);
      const doctor = doctorId ? await env.DB.prepare(`SELECT clinic_id FROM doctors WHERE id = ? LIMIT 1`).bind(doctorId).first<{ clinic_id: string }>() : null;
      if (!doctor) return json({ error: 'Эмчийн бүртгэл олдсонгүй.' }, 404);
      await enqueueSms(env, { notificationId: randomId(), clinicId: doctor.clinic_id, phone, message: `DrTime: SMS мэдэгдлийн туршилт амжилттай. ${new Date().toLocaleString('mn-MN', { timeZone: 'Asia/Ulaanbaatar' })}`, template: 'system' });
      return json({ ok: true, message: 'Туршилтын SMS илгээх дараалалд орлоо.' }, 202);
    }
  }

  if (path === '/api/manage/overview' && method === 'GET') {
    const clinicId = user.role === 'super_admin' ? null : user.clinic_id;
    if (!clinicId && user.role !== 'super_admin') return json({ error: 'Эмнэлгийн эрх холбогдоогүй байна.' }, 403);
    const clinicWhere = clinicId ? ' WHERE clinic_id = ?' : '';
    const clinicBind = clinicId ? [clinicId] : [];
    const bookingWhere = clinicId ? ' WHERE clinic_id = ?' : '';
    const bookingBinds = clinicId ? [clinicId] : [];
    const [clinics, doctors, staff, today, upcoming, completed, notices] = await Promise.all([
      env.DB.prepare(`SELECT COUNT(*) AS total FROM clinics${clinicId ? ' WHERE id = ?' : ''}`).bind(...(clinicId ? [clinicId] : [])).first<{ total: number }>(),
      env.DB.prepare(`SELECT COUNT(*) AS total FROM doctors WHERE COALESCE(is_service_resource, 0) = 0${clinicId ? ' AND clinic_id = ?' : ''}`).bind(...clinicBind).first<{ total: number }>(),
      env.DB.prepare(`SELECT COUNT(*) AS total FROM users WHERE role IN ('clinic_admin','doctor','nurse') AND is_active = 1${clinicId ? ' AND clinic_id = ?' : ''}`).bind(...(clinicId ? [clinicId] : [])).first<{ total: number }>(),
      env.DB.prepare(`SELECT COUNT(*) AS total FROM bookings${bookingWhere}${clinicId ? ' AND' : ' WHERE'} date(starts_at) = date('now','+8 hours') AND status <> 'cancelled'`).bind(...bookingBinds).first<{ total: number }>(),
      env.DB.prepare(`SELECT COUNT(*) AS total FROM bookings${bookingWhere}${clinicId ? ' AND' : ' WHERE'} replace(starts_at, 'T', ' ') >= datetime('now','+8 hours') AND status IN ('pending','confirmed')`).bind(...bookingBinds).first<{ total: number }>(),
      env.DB.prepare(`SELECT COUNT(*) AS total FROM bookings${bookingWhere}${clinicId ? ' AND' : ' WHERE'} status = 'completed'`).bind(...bookingBinds).first<{ total: number }>(),
      env.DB.prepare(`SELECT COUNT(*) AS total FROM notification_logs WHERE status = 'failed'${clinicId ? ' AND clinic_id = ?' : ''}`).bind(...(clinicId ? [clinicId] : [])).first<{ total: number }>(),
    ]);
    return json({ overview: {
      clinics: clinics?.total ?? 0, doctors: doctors?.total ?? 0, staff: staff?.total ?? 0,
      todayBookings: today?.total ?? 0, upcomingBookings: upcoming?.total ?? 0,
      completedBookings: completed?.total ?? 0, failedNotifications: notices?.total ?? 0,
    } });
  }

  if (path === '/api/manage/clinical-forms') {
    if (!isAdmin(user)) return json({ error: 'Үзлэгийн маягт удирдах эрх зөвхөн эмнэлгийн админд байна.' }, 403);
    if (method === 'GET') {
      const clinicId = user.role === 'super_admin' ? safeString(url.searchParams.get('clinicId'), 64) : (user.clinic_id ?? '');
      if (!clinicId || !canAccessClinic(user, clinicId)) return json({ error: 'Эмнэлгээ сонгож, хандах эрхээ шалгана уу.' }, 403);
      const rows = await env.DB.prepare(`SELECT id, clinic_id, title, specialty, description, fields_json, is_default, is_active, updated_at FROM clinical_form_templates WHERE clinic_id = ? ORDER BY is_active DESC, is_default DESC, specialty, title`)
        .bind(clinicId).all<{ id: string; clinic_id: string; title: string; specialty: string; description: string; fields_json: string; is_default: number; is_active: number; updated_at: string }>();
      const forms = rows.results.map((row) => {
        let fields: ClinicalFormField[] = [];
        try { fields = normalizeClinicalFormFields(JSON.parse(row.fields_json)) ?? []; } catch { fields = []; }
        return { id: row.id, clinic_id: row.clinic_id, title: row.title, specialty: row.specialty, description: row.description, fields, is_default: row.is_default, is_active: row.is_active, updated_at: row.updated_at };
      });
      return json({ clinicId, forms });
    }
    if (method === 'POST') {
      const body = await request.json().catch(() => null) as Record<string, unknown> | null;
      const clinicId = user.role === 'super_admin' ? safeString(body?.clinicId, 64) : (user.clinic_id ?? '');
      const title = safeString(body?.title, 140);
      const specialty = safeString(body?.specialty, 120);
      const description = safeString(body?.description, 500);
      const fields = normalizeClinicalFormFields(body?.fields);
      const isDefault = body?.is_default === true;
      if (!body || !clinicId || !canAccessClinic(user, clinicId)) return json({ error: 'Эмнэлгийн мэдээлэл буруу эсвэл хандах эрхгүй байна.' }, 403);
      if (title.length < 2 || !fields) return json({ error: 'Маягтын нэр болон 1–80 зөв талбар оруулна уу. Сонголттой талбарт сонголтын утга шаардлагатай.' }, 400);
      if (isDefault && specialty) return json({ error: 'Ерөнхий үндсэн маягтад мэргэжлийн нэр оноохгүй. Мэргэжлийн маягтад эмчийн мэргэжлийн нэрийг яг тааруулна уу.' }, 400);
      if (!specialty && !isDefault) return json({ error: 'Мэргэжил хоосон бол ерөнхий үндсэн маягт гэж тэмдэглэнэ үү. Тусгай маягтад эмчийн мэргэжлийн нэрийг оруулна уу.' }, 400);
      const now = new Date().toISOString();
      const formId = randomId();
      const clearDefault = isDefault
        ? env.DB.prepare(`UPDATE clinical_form_templates SET is_default = 0, updated_at = ? WHERE clinic_id = ? AND id <> ?`).bind(now, clinicId, formId)
        : null;
      const disableDuplicate = env.DB.prepare(`UPDATE clinical_form_templates SET is_active = 0, updated_at = ? WHERE clinic_id = ? AND specialty = ? AND id <> ? AND is_active = 1`)
        .bind(now, clinicId, specialty, formId);
      const save = env.DB.prepare(`INSERT INTO clinical_form_templates (id, clinic_id, title, specialty, description, fields_json, is_default, is_active, created_by, updated_by, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?)`).bind(formId, clinicId, title, specialty, description, JSON.stringify(fields), isDefault ? 1 : 0, user.id, user.id, now, now);
      await env.DB.batch([...(clearDefault ? [clearDefault] : []), disableDuplicate, save]);
      await audit(env, request, user.id, clinicId, method === 'POST' ? 'clinical_form.created' : 'clinical_form.updated', 'clinical_form_template', formId, { specialty, fieldCount: fields.length });
      return json({ ok: true, id: formId }, method === 'POST' ? 201 : 200);
    }
  }

  const clinicalFormMatch = path.match(/^\/api\/manage\/clinical-forms\/([A-Za-z0-9_-]{1,100})$/);
  if (clinicalFormMatch && method === 'PUT') {
    if (!isAdmin(user)) return json({ error: 'Үзлэгийн маягт засварлах эрхгүй.' }, 403);
    const body = await request.json().catch(() => null) as Record<string, unknown> | null;
    const clinicId = user.role === 'super_admin' ? safeString(body?.clinicId, 64) : (user.clinic_id ?? '');
    const title = safeString(body?.title, 140);
    const specialty = safeString(body?.specialty, 120);
    const description = safeString(body?.description, 500);
    const fields = normalizeClinicalFormFields(body?.fields);
    const isDefault = body?.is_default === true;
    if (!body || !clinicId || !canAccessClinic(user, clinicId)) return json({ error: 'Эмнэлгийн мэдээлэл буруу эсвэл хандах эрхгүй байна.' }, 403);
    if (title.length < 2 || !fields) return json({ error: 'Маягтын нэр болон 1–80 зөв талбар оруулна уу.' }, 400);
    if (isDefault && specialty) return json({ error: 'Ерөнхий үндсэн маягтад мэргэжлийн нэр оноохгүй.' }, 400);
    if (!specialty && !isDefault) return json({ error: 'Мэргэжил хоосон бол ерөнхий үндсэн маягт гэж тэмдэглэнэ үү. Тусгай маягтад эмчийн мэргэжлийн нэрийг оруулна уу.' }, 400);
    const formId = clinicalFormMatch[1];
    const exists = await env.DB.prepare(`SELECT id FROM clinical_form_templates WHERE id = ? AND clinic_id = ?`).bind(formId, clinicId).first();
    if (!exists) return json({ error: 'Засварлах маягт олдсонгүй.' }, 404);
    const now = new Date().toISOString();
    const statements = [];
    if (isDefault) statements.push(env.DB.prepare(`UPDATE clinical_form_templates SET is_default = 0, updated_at = ? WHERE clinic_id = ? AND id <> ?`).bind(now, clinicId, formId));
    statements.push(env.DB.prepare(`UPDATE clinical_form_templates SET is_active = 0, updated_at = ? WHERE clinic_id = ? AND specialty = ? AND id <> ? AND is_active = 1`).bind(now, clinicId, specialty, formId));
    statements.push(env.DB.prepare(`UPDATE clinical_form_templates SET title = ?, specialty = ?, description = ?, fields_json = ?, is_default = ?, is_active = 1, updated_by = ?, updated_at = ? WHERE id = ? AND clinic_id = ?`).bind(title, specialty, description, JSON.stringify(fields), isDefault ? 1 : 0, user.id, now, formId, clinicId));
    await env.DB.batch(statements);
    await audit(env, request, user.id, clinicId, 'clinical_form.updated', 'clinical_form_template', formId, { specialty, fieldCount: fields.length });
    return json({ ok: true, id: formId });
  }
  if (clinicalFormMatch && method === 'DELETE') {
    if (!isAdmin(user)) return json({ error: 'Үзлэгийн маягт өөрчлөх эрхгүй.' }, 403);
    const body = await request.json().catch(() => ({})) as Record<string, unknown>;
    const requestedClinicId = safeString(body.clinicId ?? url.searchParams.get('clinicId'), 64);
    const clinicId = user.role === 'super_admin' ? requestedClinicId : (user.clinic_id ?? '');
    if (!clinicId || !canAccessClinic(user, clinicId)) return json({ error: 'Эмнэлэг сонгогдоогүй эсвэл эрхгүй байна.' }, 403);
    const form = await env.DB.prepare(`SELECT id, is_default FROM clinical_form_templates WHERE id = ? AND clinic_id = ?`).bind(clinicalFormMatch[1], clinicId).first<{ id: string; is_default: number }>();
    if (!form) return json({ error: 'Маягт олдсонгүй.' }, 404);
    if (form.is_default) return json({ error: 'Үндсэн АМ-1Б маягтыг устгахгүй. Талбаруудыг засварлах эсвэл өөрийн мэргэжлийн маягт үүсгэнэ үү.' }, 409);
    await env.DB.prepare(`UPDATE clinical_form_templates SET is_active = 0, updated_by = ?, updated_at = ? WHERE id = ? AND clinic_id = ?`)
      .bind(user.id, new Date().toISOString(), form.id, clinicId).run();
    await audit(env, request, user.id, clinicId, 'clinical_form.deactivated', 'clinical_form_template', form.id);
    return json({ ok: true });
  }

  if (path === '/api/manage/clinic-categories') {
    if (user.role !== 'super_admin') return json({ error: 'Эмнэлгийн төрлийг зөвхөн системийн супер админ удирдана.' }, 403);
    if (method === 'GET') {
      const rows = await env.DB.prepare(`SELECT id, name, sort_order, is_active, created_at, updated_at FROM clinic_categories ORDER BY sort_order, name`).all();
      return json({ categories: rows.results });
    }
    if (method === 'POST') {
      const body = await request.json().catch(() => null) as Record<string, unknown> | null;
      const name = safeString(body?.name, 80);
      if (name.length < 2) return json({ error: 'Эмнэлгийн төрлийн нэр 2-оос дээш тэмдэгт байна.' }, 400);
      const id = randomId();
      const order = Number.isInteger(Number(body?.sort_order)) ? Math.max(0, Math.min(999, Number(body?.sort_order))) : 100;
      try {
        await env.DB.prepare(`INSERT INTO clinic_categories (id, name, sort_order, is_active, created_at, updated_at) VALUES (?, ?, ?, 1, ?, ?)`)
          .bind(id, name, order, new Date().toISOString(), new Date().toISOString()).run();
      } catch { return json({ error: 'Ийм нэртэй эмнэлгийн төрөл бүртгэлтэй байна.' }, 409); }
      await audit(env, request, user.id, null, 'clinic_category.created', 'clinic_category', id);
      return json({ id }, 201);
    }
  }

  const categoryMatch = path.match(/^\/api\/manage\/clinic-categories\/([a-z0-9-]{1,64})$/i);
  if (categoryMatch) {
    if (user.role !== 'super_admin') return json({ error: 'Эмнэлгийн төрлийг зөвхөн системийн супер админ удирдана.' }, 403);
    const categoryId = categoryMatch[1];
    if (method === 'PUT') {
      const body = await request.json().catch(() => null) as Record<string, unknown> | null;
      const name = safeString(body?.name, 80);
      if (name.length < 2) return json({ error: 'Эмнэлгийн төрлийн нэр 2-оос дээш тэмдэгт байна.' }, 400);
      const current = await env.DB.prepare(`SELECT name FROM clinic_categories WHERE id = ?`).bind(categoryId).first<{ name: string }>();
      if (!current) return json({ error: 'Эмнэлгийн төрөл олдсонгүй.' }, 404);
      const order = Number.isInteger(Number(body?.sort_order)) ? Math.max(0, Math.min(999, Number(body?.sort_order))) : 100;
      try {
        await env.DB.batch([
          env.DB.prepare(`UPDATE clinic_categories SET name = ?, sort_order = ?, updated_at = ? WHERE id = ?`).bind(name, order, new Date().toISOString(), categoryId),
          env.DB.prepare(`UPDATE clinics SET category = ?, updated_at = ? WHERE category = ?`).bind(name, new Date().toISOString(), current.name),
        ]);
      } catch { return json({ error: 'Ийм нэртэй эмнэлгийн төрөл өмнө нь бүртгэгдсэн байна.' }, 409); }
      await audit(env, request, user.id, null, 'clinic_category.updated', 'clinic_category', categoryId);
      return json({ ok: true });
    }
    if (method === 'DELETE') {
      const current = await env.DB.prepare(`SELECT id FROM clinic_categories WHERE id = ?`).bind(categoryId).first();
      if (!current) return json({ error: 'Эмнэлгийн төрөл олдсонгүй.' }, 404);
      await env.DB.prepare(`UPDATE clinic_categories SET is_active = 0, updated_at = ? WHERE id = ?`).bind(new Date().toISOString(), categoryId).run();
      await audit(env, request, user.id, null, 'clinic_category.deactivated', 'clinic_category', categoryId);
      return json({ ok: true });
    }
    if (method === 'POST') {
      const current = await env.DB.prepare(`SELECT id FROM clinic_categories WHERE id = ?`).bind(categoryId).first();
      if (!current) return json({ error: 'Эмнэлгийн төрөл олдсонгүй.' }, 404);
      await env.DB.prepare(`UPDATE clinic_categories SET is_active = 1, updated_at = ? WHERE id = ?`).bind(new Date().toISOString(), categoryId).run();
      await audit(env, request, user.id, null, 'clinic_category.activated', 'clinic_category', categoryId);
      return json({ ok: true });
    }
  }

  if (path === '/api/manage/media' && method === 'POST') {
    if (!isAdmin(user)) return json({ error: 'Зураг байршуулах эрхгүй.' }, 403);
    const contentLength = Number(request.headers.get('Content-Length') ?? 0);
    if (contentLength > 1_600_000) return json({ error: 'Upload хүсэлтийн хэмжээ 1.6 MB-аас бага байна.' }, 413);
    const form = await request.formData().catch(() => null);
    if (!form) return json({ error: 'Файлын мэдээлэл буруу байна.' }, 400);
    const file = form.get('file');
    const scope = safeString(form.get('scope'), 30);
    const clinicId = safeString(form.get('clinicId'), 64) || null;
    const doctorId = safeString(form.get('doctorId'), 64) || null;
    const allowedScopes = ['clinic_logo', 'clinic_cover', 'doctor_photo', 'site_logo', 'site_hero'];
    if (!file || typeof file === 'string' || !allowedScopes.includes(scope)) return json({ error: 'Зураг болон зориулалтыг сонгоно уу.' }, 400);
    if (!['image/webp', 'image/jpeg', 'image/png'].includes(file.type)) return json({ error: 'Зөвхөн WEBP, JPG эсвэл PNG зураг оруулна уу.' }, 415);
    if (file.size < 1 || file.size > 1_500_000) return json({ error: 'Зургийн хэмжээ 1.5 MB-аас бага байх ёстой.' }, 413);
    if (scope.startsWith('site_')) {
      if (user.role !== 'super_admin' || clinicId) return json({ error: 'Ерөнхий вебийн зургийг зөвхөн супер админ удирдана.' }, 403);
    } else {
      if (!clinicId || !canAccessClinic(user, clinicId)) return json({ error: 'Энэ эмнэлэгт зураг байршуулах эрхгүй.' }, 403);
      if (user.role !== 'super_admin' && user.clinic_id !== clinicId) return json({ error: 'Өөр эмнэлэгт зураг байршуулах боломжгүй.' }, 403);
      const clinic = await env.DB.prepare(`SELECT id FROM clinics WHERE id = ?`).bind(clinicId).first();
      if (!clinic) return json({ error: 'Эмнэлэг олдсонгүй.' }, 404);
      if (scope === 'doctor_photo') {
        if (!doctorId) return json({ error: 'Эмчийн бүртгэлийг сонгоно уу.' }, 400);
        const doctor = await env.DB.prepare(`SELECT id FROM doctors WHERE id = ? AND clinic_id = ?`).bind(clinicId, doctorId).first();
        if (!doctor) return json({ error: 'Эмчийн бүртгэл олдсонгүй.' }, 404);
      }
    }
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (bytes.byteLength !== file.size || bytes.byteLength > 1_500_000) return json({ error: 'Зургийн хэмжээ буруу байна.' }, 400);
    const imageBuffer = new ArrayBuffer(bytes.byteLength);
    new Uint8Array(imageBuffer).set(bytes);
    const isPng = bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
    const isJpeg = bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
    const isWebp = bytes.length >= 12 && String.fromCharCode(...bytes.slice(0, 4)) === 'RIFF' && String.fromCharCode(...bytes.slice(8, 12)) === 'WEBP';
    if ((file.type === 'image/png' && !isPng) || (file.type === 'image/jpeg' && !isJpeg) || (file.type === 'image/webp' && !isWebp)) return json({ error: 'Файлын төрөл болон зургийн бодит формат тохирохгүй байна.' }, 415);
    const id = randomId();
    const publicUrl = `/api/public/media/${id}`;
    const now = new Date().toISOString();
    const oldUrlRow = scope.startsWith('site_')
      ? await env.DB.prepare(`SELECT value_json FROM app_settings WHERE key = 'site_branding'`).first<{ value_json: string }>()
      : null;
    let oldUrl: string | null = null;
    if (scope.startsWith('site_')) {
      let branding: Record<string, unknown> = { ...DEFAULT_SITE_BRANDING };
      try { if (oldUrlRow?.value_json) branding = { ...branding, ...JSON.parse(oldUrlRow.value_json) as Record<string, unknown> }; } catch { /* keep defaults */ }
      const field = scope === 'site_logo' ? 'logo_url' : 'hero_background_url';
      oldUrl = typeof branding[field] === 'string' ? branding[field] as string : null;
      branding[field] = publicUrl;
      await env.DB.batch([
        env.DB.prepare(`INSERT INTO uploaded_media (id, clinic_id, scope, mime_type, data, byte_size, created_by, created_at) VALUES (?, NULL, ?, ?, ?, ?, ?, ?)`)
          .bind(id, scope, file.type, imageBuffer, bytes.byteLength, user.id, now),
        env.DB.prepare(`INSERT INTO app_settings (key, value_json, updated_at) VALUES ('site_branding', ?, ?) ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`)
          .bind(JSON.stringify(branding), now),
      ]);
    } else if (scope === 'doctor_photo') {
      const old = await env.DB.prepare(`SELECT photo_url AS old_url FROM doctors WHERE id = ? AND clinic_id = ?`).bind(doctorId, clinicId).first<{ old_url: string | null }>();
      oldUrl = old?.old_url ?? null;
      await env.DB.batch([
        env.DB.prepare(`INSERT INTO uploaded_media (id, clinic_id, scope, mime_type, data, byte_size, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
          .bind(id, clinicId, scope, file.type, imageBuffer, bytes.byteLength, user.id, now),
        env.DB.prepare(`UPDATE doctors SET photo_url = ? WHERE id = ? AND clinic_id = ?`).bind(publicUrl, doctorId, clinicId),
      ]);
    } else {
      const field = scope === 'clinic_logo' ? 'logo_url' : 'cover_url';
      const old = await env.DB.prepare(`SELECT ${field} AS old_url FROM clinics WHERE id = ?`).bind(clinicId).first<{ old_url: string | null }>();
      oldUrl = old?.old_url ?? null;
      await env.DB.batch([
        env.DB.prepare(`INSERT INTO uploaded_media (id, clinic_id, scope, mime_type, data, byte_size, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
          .bind(id, clinicId, scope, file.type, imageBuffer, bytes.byteLength, user.id, now),
        env.DB.prepare(`UPDATE clinics SET ${field} = ?, updated_at = ? WHERE id = ?`).bind(publicUrl, now, clinicId),
      ]);
    }
    const oldMatch = oldUrl?.match(/^\/api\/public\/media\/([a-f0-9-]{36})$/i);
    if (oldMatch && oldMatch[1] !== id) await env.DB.prepare(`DELETE FROM uploaded_media WHERE id = ?`).bind(oldMatch[1]).run();
    await audit(env, request, user.id, clinicId, 'media.uploaded', 'media', id, { scope, byteSize: bytes.byteLength, mimeType: file.type });
    return json({ ok: true, id, url: publicUrl, byteSize: bytes.byteLength }, 201);
  }

  if (path === '/api/manage/clinics') {
    if (method === 'GET') {
      const rows = user.role === 'super_admin'
        ? await env.DB.prepare(`SELECT * FROM clinics ORDER BY created_at DESC`).all()
        : user.role === 'doctor'
          ? await env.DB.prepare(`SELECT c.* FROM clinics c JOIN doctor_clinic_assignments a ON a.clinic_id = c.id JOIN doctors d ON d.id = a.doctor_id WHERE d.user_id = ? AND a.is_active = 1 ORDER BY c.name`).bind(user.id).all()
          : user.clinic_id
            ? await env.DB.prepare(`SELECT * FROM clinics WHERE id = ?`).bind(user.clinic_id).all()
            : { results: [] };
      return json({ clinics: rows.results });
    }
    if (method === 'POST') {
      if (user.role !== 'super_admin') return json({ error: 'Зөвхөн системийн админ эмнэлэг бүртгэнэ.' }, 403);
      const body = await request.json().catch(() => null) as Record<string, unknown> | null;
      if (!body) return json({ error: 'Мэдээлэл буруу байна.' }, 400);
      const name = safeString(body.name, 120);
      const slug = safeString(body.slug, 80).toLowerCase();
      const category = safeString(body.category, 80);
      if (name.length < 2 || !/^[a-z0-9-]{3,80}$/.test(slug) || !category) return json({ error: 'Эмнэлгийн нэр, төрөл, URL нэрээ зөв оруулна уу.' }, 400);
      const clinicLogoUrl = safeImageUrl(body.logo_url);
      const clinicCoverUrl = safeImageUrl(body.cover_url);
      if ((safeString(body.logo_url, 500) && !clinicLogoUrl) || (safeString(body.cover_url, 500) && !clinicCoverUrl)) return json({ error: 'Эмнэлгийн лого болон нүүр зургийн холбоос https:// хаяг байх ёстой.' }, 400);
      const categoryExists = await env.DB.prepare(`SELECT id FROM clinic_categories WHERE name = ? AND is_active = 1`).bind(category).first();
      if (!categoryExists) return json({ error: 'Админд бүртгэлтэй, идэвхтэй эмнэлгийн төрлөөс сонгоно уу.' }, 400);
      const id = randomId(); const now = new Date().toISOString();
      try {
        await env.DB.prepare(`INSERT INTO clinics (id, slug, name, category, short_description, description, address, phone, logo_url, cover_url, theme_primary, theme_secondary, google_maps_url, facebook_url, is_published, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
          .bind(id, slug, name, category, safeString(body.short_description, 240), safeString(body.description, 4000), safeString(body.address, 200), normalizePhone(body.phone) ?? safeString(body.phone, 30), clinicLogoUrl, clinicCoverUrl, /^#[0-9a-fA-F]{6}$/.test(safeString(body.theme_primary, 7)) ? body.theme_primary : '#1167d5', '#eaf5ff', safeHttpsUrl(body.google_maps_url), safeHttpsUrl(body.facebook_url), body.is_published ? 1 : 0, now, now).run();
      } catch { return json({ error: 'Энэ URL нэр өмнө нь ашиглагдсан байна.' }, 409); }
      await audit(env, request, user.id, null, 'clinic.created', 'clinic', id);
      return json({ id }, 201);
    }
  }
  const clinicMatch = path.match(/^\/api\/manage\/clinics\/([a-f0-9-]+)$/i);
  if (clinicMatch) {
    const clinicId = clinicMatch[1];
    if (!canAccessClinic(user, clinicId)) return json({ error: 'Энэ эмнэлгийг удирдах эрхгүй.' }, 403);
    if (method === 'PUT' || method === 'PATCH') {
      if (!isAdmin(user)) return json({ error: 'Эмнэлгийн тохиргоо өөрчлөх эрхгүй.' }, 403);
      const body = await request.json().catch(() => null) as Record<string, unknown> | null;
      if (!body) return json({ error: 'Мэдээлэл буруу байна.' }, 400);
      const existing = await env.DB.prepare(`SELECT id FROM clinics WHERE id = ?`).bind(clinicId).first();
      if (!existing) return json({ error: 'Эмнэлэг олдсонгүй.' }, 404);
      const name = safeString(body.name, 120);
      const category = safeString(body.category, 80);
      if (name.length < 2 || !category) return json({ error: 'Эмнэлгийн нэр болон төрлийг оруулна уу.' }, 400);
      const categoryExists = await env.DB.prepare(`SELECT id FROM clinic_categories WHERE name = ? AND is_active = 1`).bind(category).first();
      const currentClinic = await env.DB.prepare(`SELECT category FROM clinics WHERE id = ?`).bind(clinicId).first<{ category: string }>();
      if (!categoryExists && currentClinic?.category !== category) return json({ error: 'Админд бүртгэлтэй, идэвхтэй эмнэлгийн төрлөөс сонгоно уу.' }, 400);
      const slug = safeString(body.slug, 80).toLowerCase();
      if (!/^[a-z0-9-]{3,80}$/.test(slug)) return json({ error: 'URL нэр 3-аас дээш латин жижиг үсэг, тоо, зураас ашиглана.' }, 400);
      const clinicLogoUrl = safeImageUrl(body.logo_url);
      const clinicCoverUrl = safeImageUrl(body.cover_url);
      if ((safeString(body.logo_url, 500) && !clinicLogoUrl) || (safeString(body.cover_url, 500) && !clinicCoverUrl)) return json({ error: 'Эмнэлгийн лого болон нүүр зургийн холбоос https:// хаяг байх ёстой.' }, 400);
      try {
        await env.DB.prepare(`UPDATE clinics SET slug = ?, name = ?, category = ?, short_description = ?, description = ?, address = ?, phone = ?, logo_url = ?, cover_url = ?, theme_primary = ?, google_maps_url = ?, facebook_url = ?, is_published = ?, updated_at = ? WHERE id = ?`)
          .bind(slug, name, category, safeString(body.short_description, 240), safeString(body.description, 4000), safeString(body.address, 200), safeString(body.phone, 30), clinicLogoUrl, clinicCoverUrl, /^#[0-9a-fA-F]{6}$/.test(safeString(body.theme_primary, 7)) ? body.theme_primary : '#1167d5', safeHttpsUrl(body.google_maps_url), safeHttpsUrl(body.facebook_url), body.is_published ? 1 : 0, new Date().toISOString(), clinicId).run();
      } catch { return json({ error: 'URL нэр давхардсан байна.' }, 409); }
      await audit(env, request, user.id, clinicId, 'clinic.updated', 'clinic', clinicId);
      return json({ ok: true });
    }
    if (method === 'DELETE') {
      if (user.role !== 'super_admin') return json({ error: 'Зөвхөн системийн админ эмнэлгийг архивлана.' }, 403);
      await env.DB.prepare(`UPDATE clinics SET is_published = 0, updated_at = ? WHERE id = ?`).bind(new Date().toISOString(), clinicId).run();
      await audit(env, request, user.id, clinicId, 'clinic.archived', 'clinic', clinicId);
      return json({ ok: true });
    }
  }

  if (path === '/api/manage/staff' && method === 'GET') {
    if (!['super_admin','clinic_admin','doctor','nurse'].includes(user.role)) return json({ error: 'Эрх хүрэлцэхгүй.' }, 403);
    const columns = `u.id, COALESCE(a.clinic_id, u.clinic_id) AS clinic_id, u.phone, u.phone_verified_at, u.full_name, u.role, u.is_active, u.created_at, c.name AS clinic_name, d.id AS doctor_id, d.surname, d.given_name, d.specialty, d.title, d.experience_years, d.bio, d.photo_url, d.public_phone`;
    if (user.role === 'super_admin') {
      const rows = await env.DB.prepare(`SELECT ${columns} FROM users u LEFT JOIN doctors d ON d.user_id = u.id LEFT JOIN doctor_clinic_assignments a ON a.doctor_id = d.id LEFT JOIN clinics c ON c.id = COALESCE(a.clinic_id, u.clinic_id) WHERE u.role <> 'super_admin' ORDER BY c.name, u.full_name`).all();
      return json({ staff: rows.results });
    }
    if (user.role === 'doctor') {
      const rows = await env.DB.prepare(`SELECT ${columns} FROM users u JOIN doctors d ON d.user_id = u.id JOIN doctor_clinic_assignments a ON a.doctor_id = d.id AND a.is_active = 1 JOIN clinics c ON c.id = a.clinic_id WHERE u.id = ? ORDER BY c.name`).bind(user.id).all();
      return json({ staff: rows.results });
    }
    if (user.role === 'nurse') {
      const rows = await env.DB.prepare(`SELECT u.id, u.clinic_id, u.phone, u.phone_verified_at, u.full_name, u.role, u.is_active, u.created_at, c.name AS clinic_name, NULL AS doctor_id, NULL AS surname, NULL AS given_name, NULL AS specialty, NULL AS title, NULL AS experience_years, NULL AS bio, NULL AS photo_url, NULL AS public_phone FROM users u LEFT JOIN clinics c ON c.id = u.clinic_id WHERE u.id = ?`).bind(user.id).all();
      return json({ staff: rows.results });
    }
    const clinicId = user.clinic_id ?? '';
    const rows = await env.DB.prepare(`SELECT ${columns} FROM users u LEFT JOIN doctors d ON d.user_id = u.id LEFT JOIN doctor_clinic_assignments a ON a.doctor_id = d.id AND a.clinic_id = ? AND a.is_active = 1 LEFT JOIN clinics c ON c.id = COALESCE(a.clinic_id, u.clinic_id) WHERE (u.role = 'doctor' AND a.clinic_id IS NOT NULL) OR (u.role <> 'doctor' AND u.clinic_id = ?) ORDER BY u.role, u.full_name`).bind(clinicId, clinicId).all();
    return json({ staff: rows.results });
  }

  if (path === '/api/manage/staff' && method === 'POST') {
    if (!isAdmin(user)) return json({ error: 'Ажилтан бүртгэх эрхгүй.' }, 403);
    const body = await request.json().catch(() => null) as Record<string, unknown> | null;
    if (!body) return json({ error: 'Мэдээлэл буруу байна.' }, 400);
    const clinicId = user.role === 'super_admin' ? safeString(body.clinic_id, 64) : (user.clinic_id ?? '');
    const role = safeString(body.role, 20);
    const phone = normalizePhone(body.phone);
    const name = safeString(body.full_name, 120);
    const password = safeString(body.password, 200);
    if (!clinicId || !['doctor','nurse', ...(user.role === 'super_admin' ? ['clinic_admin'] : [])].includes(role) || !phone || name.length < 2) return json({ error: 'Эмнэлэг, нэр, утас болон эрхээ зөв оруулна уу.' }, 400);
    if (user.role !== 'super_admin' && clinicId !== user.clinic_id) return json({ error: 'Өөр эмнэлэгт ажилтан бүртгэх эрхгүй.' }, 403);
    const clinic = await env.DB.prepare(`SELECT id FROM clinics WHERE id = ?`).bind(clinicId).first();
    if (!clinic) return json({ error: 'Эмнэлэг олдсонгүй.' }, 404);

    const existingUser = await env.DB.prepare(`SELECT id, role, is_active FROM users WHERE phone = ? LIMIT 1`).bind(phone).first<{ id: string; role: string; is_active: number }>();
    if (role === 'doctor' && existingUser?.role === 'doctor' && existingUser.is_active === 1) {
      const existingDoctor = await env.DB.prepare(`SELECT id FROM doctors WHERE user_id = ? AND is_active = 1 LIMIT 1`).bind(existingUser.id).first<{ id: string }>();
      if (!existingDoctor) return json({ error: 'Энэ хэрэглэгчийн эмчийн профайл олдсонгүй. Системийн админтай холбогдоно уу.' }, 409);
      const assigned = await env.DB.prepare(`SELECT is_active FROM doctor_clinic_assignments WHERE doctor_id = ? AND clinic_id = ?`).bind(existingDoctor.id, clinicId).first<{ is_active: number }>();
      if (assigned?.is_active === 1) return json({ error: 'Энэ эмч тухайн эмнэлэгт аль хэдийн бүртгэлтэй байна.' }, 409);
      await env.DB.prepare(`INSERT INTO doctor_clinic_assignments (doctor_id, clinic_id, is_active, created_at) VALUES (?, ?, 1, ?) ON CONFLICT(doctor_id, clinic_id) DO UPDATE SET is_active = 1`)
        .bind(existingDoctor.id, clinicId, new Date().toISOString()).run();
      await audit(env, request, user.id, clinicId, 'doctor.assigned_to_clinic', 'doctor', existingDoctor.id, { linkedUserId: existingUser.id });
      return json({ id: existingUser.id, doctorId: existingDoctor.id, linkedExisting: true }, 201);
    }
    if (existingUser) return json({ error: 'Энэ утасны дугаар өөр хэрэглэгчид бүртгэлтэй байна. Давхар эмнэлэгт ажиллуулах бол өмнөх хэрэглэгч Эмч эрхтэй байх шаардлагатай.' }, 409);
    if (password.length < 10) return json({ error: 'Шинэ ажилтан бүртгэхэд 10-аас дээш тэмдэгттэй анхны нууц үг шаардлагатай.' }, 400);

    const id = randomId(); const now = new Date().toISOString();
    const passwordHash = await hashPassword(password);
    const doctorId = role === 'doctor' ? randomId() : null;
    try {
      if (role === 'doctor') {
        const surname = safeString(body.surname, 80);
        const givenName = safeString(body.given_name, 80) || name;
        const doctorPhotoUrl = safeImageUrl(body.photo_url);
        if (safeString(body.photo_url, 500) && !doctorPhotoUrl) return json({ error: 'Эмчийн зургийн холбоос https:// хаяг байх ёстой.' }, 400);
        if (!doctorId) return json({ error: 'Эмчийн бүртгэл үүсгэх боломжгүй.' }, 400);
        await env.DB.batch([
          env.DB.prepare(`INSERT INTO users (id, clinic_id, phone, full_name, role, password_hash, is_active, created_at, updated_at) VALUES (?, ?, ?, ?, 'doctor', ?, 1, ?, ?)`)
            .bind(id, clinicId, phone, name, passwordHash, now, now),
          env.DB.prepare(`INSERT INTO doctors (id, clinic_id, user_id, surname, given_name, specialty, title, experience_years, bio, photo_url, public_phone, is_active, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`)
            .bind(doctorId, clinicId, id, surname, givenName, safeString(body.specialty, 120), safeString(body.title, 80) || 'Их эмч', Math.max(0, Math.min(60, Number(body.experience_years) || 0)), safeString(body.bio, 2000), doctorPhotoUrl, phone, now),
          env.DB.prepare(`INSERT INTO doctor_clinic_assignments (doctor_id, clinic_id, is_active, created_at) VALUES (?, ?, 1, ?)`)
            .bind(doctorId, clinicId, now),
        ]);
      } else {
        await env.DB.prepare(`INSERT INTO users (id, clinic_id, phone, full_name, role, password_hash, is_active, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)`)
          .bind(id, clinicId, phone, name, role, passwordHash, now, now).run();
      }
    } catch { return json({ error: 'Энэ утасны дугаар эсвэл эмчийн бүртгэл давхардсан байна.' }, 409); }
    await audit(env, request, user.id, clinicId, 'staff.created', 'user', id, { role });
    return json({ id, doctorId, linkedExisting: false }, 201);
  }

  const staffMatch = path.match(/^\/api\/manage\/staff\/([a-f0-9-]+)$/i);
  if (staffMatch && ['PUT','PATCH','DELETE'].includes(method)) {
    if (!isAdmin(user)) return json({ error: 'Ажилтан удирдах эрхгүй.' }, 403);
    const targetId = staffMatch[1];
    const target = await env.DB.prepare(`SELECT * FROM users WHERE id = ? AND role <> 'super_admin'`).bind(targetId).first<{ id: string; clinic_id: string | null; role: string; phone: string; full_name: string }>();
    if (!target || !target.clinic_id) return json({ error: 'Ажилтан олдсонгүй.' }, 404);
    const linkedDoctor = target.role === 'doctor' ? await env.DB.prepare(`SELECT id, clinic_id FROM doctors WHERE user_id = ? AND is_active = 1 LIMIT 1`).bind(targetId).first<{ id: string; clinic_id: string }>() : null;
    const hasCurrentClinicAssignment = Boolean(linkedDoctor && user.clinic_id && await env.DB.prepare(`SELECT 1 FROM doctor_clinic_assignments WHERE doctor_id = ? AND clinic_id = ? AND is_active = 1`).bind(linkedDoctor.id, user.clinic_id).first());
    const secondaryClinicAssignment = Boolean(target.role === 'doctor' && user.role === 'clinic_admin' && hasCurrentClinicAssignment && target.clinic_id !== user.clinic_id);
    if (!canAccessClinic(user, target.clinic_id) && !hasCurrentClinicAssignment) return json({ error: 'Энэ ажилтныг удирдах эрхгүй.' }, 403);
    if (user.role === 'clinic_admin' && target.role === 'clinic_admin') return json({ error: 'Эмнэлгийн админ бусад админы эрхийг өөрчлөх боломжгүй.' }, 403);
    if (method === 'DELETE') {
      if (secondaryClinicAssignment && linkedDoctor && user.clinic_id) {
        await env.DB.prepare(`UPDATE doctor_clinic_assignments SET is_active = 0 WHERE doctor_id = ? AND clinic_id = ?`).bind(linkedDoctor.id, user.clinic_id).run();
      } else {
        await env.DB.batch([
          env.DB.prepare(`UPDATE users SET is_active = 0, updated_at = ? WHERE id = ?`).bind(new Date().toISOString(), targetId),
          env.DB.prepare(`DELETE FROM sessions WHERE user_id = ?`).bind(targetId),
          env.DB.prepare(`UPDATE doctors SET is_active = 0 WHERE user_id = ?`).bind(targetId),
          env.DB.prepare(`UPDATE doctor_clinic_assignments SET is_active = 0 WHERE doctor_id IN (SELECT id FROM doctors WHERE user_id = ?)`).bind(targetId),
        ]);
      }
      await audit(env, request, user.id, secondaryClinicAssignment ? user.clinic_id : target.clinic_id, 'staff.deactivated', 'user', targetId);
      return json({ ok: true });
    }
    const body = await request.json().catch(() => null) as Record<string, unknown> | null;
    if (!body) return json({ error: 'Мэдээлэл буруу байна.' }, 400);
    const name = safeString(body.full_name, 120) || target.full_name;
    const phone = body.phone === undefined ? target.phone : normalizePhone(body.phone);
    if (!phone) return json({ error: 'Утасны дугаар буруу байна.' }, 400);
    const nextActive = body.is_active === undefined ? 1 : (body.is_active === false ? 0 : 1);
    const doctorPhotoUrl = target.role === 'doctor' ? safeImageUrl(body.photo_url) : null;
    if (target.role === 'doctor' && safeString(body.photo_url, 500) && !doctorPhotoUrl) return json({ error: 'Эмчийн зургийн холбоос https:// хаяг байх ёстой.' }, 400);
    const statements = secondaryClinicAssignment && linkedDoctor && user.clinic_id
      ? [env.DB.prepare(`UPDATE doctor_clinic_assignments SET is_active = ? WHERE doctor_id = ? AND clinic_id = ?`).bind(nextActive, linkedDoctor.id, user.clinic_id)]
      : [env.DB.prepare(`UPDATE users SET full_name = ?, phone = ?, phone_verified_at = CASE WHEN phone <> ? THEN NULL ELSE phone_verified_at END, is_active = ?, updated_at = ? WHERE id = ?`)
        .bind(name, phone, phone, nextActive, new Date().toISOString(), targetId)];
    if (typeof body.password === 'string' && body.password.length) {
      if (body.password.length < 10) return json({ error: 'Нууц үг хамгийн багадаа 10 тэмдэгт байна.' }, 400);
      statements.push(env.DB.prepare(`UPDATE users SET password_hash = ? WHERE id = ?`).bind(await hashPassword(body.password), targetId));
    }
    if (target.role === 'doctor') {
      statements.push(env.DB.prepare(`UPDATE doctors SET surname = ?, given_name = ?, specialty = ?, title = ?, experience_years = ?, bio = ?, photo_url = ?, public_phone = ?, is_active = ? WHERE user_id = ?`)
        .bind(safeString(body.surname, 80), safeString(body.given_name, 80), safeString(body.specialty, 120), safeString(body.title, 80) || 'Их эмч', Math.max(0, Math.min(60, Number(body.experience_years) || 0)), safeString(body.bio, 2000), doctorPhotoUrl, phone, body.is_active === false ? 0 : 1, targetId));
    }
    try { await env.DB.batch(statements); } catch { return json({ error: 'Ажилтны мэдээллийг хадгалах боломжгүй. Утас давхардсан байж болно.' }, 409); }
    await audit(env, request, user.id, secondaryClinicAssignment ? user.clinic_id : target.clinic_id, 'staff.updated', 'user', targetId);
    return json({ ok: true });
  }

  if (path === '/api/manage/services' && method === 'GET') {
    const requestedClinicId = safeString(url.searchParams.get('clinicId'), 64);
    const clinicId = user.role === 'super_admin' ? requestedClinicId : user.role === 'doctor' ? (requestedClinicId || user.clinic_id) : user.clinic_id;
    if (clinicId && !canAccessClinic(user, clinicId)) return json({ error: 'Энэ эмнэлгийн үйлчилгээ харах эрхгүй.' }, 403);
    const doctorId = user.role === 'doctor' ? await doctorForUser(env, user) : null;
    if (!clinicId && user.role !== 'super_admin') return json({ services: [] });
    const rows = clinicId
      ? await env.DB.prepare(`SELECT s.*, d.given_name, d.surname FROM services s LEFT JOIN doctors d ON d.id = s.doctor_id WHERE s.clinic_id = ? ORDER BY s.name`).bind(clinicId).all()
      : await env.DB.prepare(`SELECT s.*, d.given_name, d.surname, c.name AS clinic_name FROM services s LEFT JOIN doctors d ON d.id = s.doctor_id LEFT JOIN clinics c ON c.id = s.clinic_id ORDER BY c.name, s.name`).all();
    const result = user.role === 'doctor' ? rows.results.filter((row: Record<string, unknown>) => row.doctor_id === doctorId || (row.doctor_id === null && !row.booking_resource_id)) : rows.results;
    return json({ services: result });
  }

  if (path === '/api/manage/services' && method === 'POST') {
    if (!isAdmin(user)) return json({ error: 'Үйлчилгээ бүртгэх эрхгүй.' }, 403);
    const body = await request.json().catch(() => null) as Record<string, unknown> | null;
    if (!body) return json({ error: 'Мэдээлэл буруу байна.' }, 400);
    const clinicId = user.role === 'super_admin' ? safeString(body.clinic_id, 64) : (user.clinic_id ?? '');
    const name = safeString(body.name, 120); const duration = Number(body.duration_minutes); const price = Number(body.price_mnt);
    if (!clinicId || name.length < 2 || !Number.isInteger(duration) || duration < 5 || duration > 240 || !Number.isFinite(price) || price < 0 || price > 100_000_000) return json({ error: 'Үйлчилгээний мэдээллийг зөв оруулна уу.' }, 400);
    if (user.role !== 'super_admin' && clinicId !== user.clinic_id) return json({ error: 'Өөр эмнэлэгт үйлчилгээ үүсгэх эрхгүй.' }, 403);
    const requestedMode = safeString(body.booking_mode, 24);
    const bookingMode = requestedMode || (safeString(body.doctor_id, 64) ? 'doctor' : 'any_doctor');
    if (!['doctor', 'any_doctor', 'service'].includes(bookingMode)) return json({ error: 'Цаг захиалгын хэлбэр буруу байна.' }, 400);
    const doctorId = bookingMode === 'doctor' ? (safeString(body.doctor_id, 64) || null) : null;
    if (bookingMode === 'doctor' && !doctorId) return json({ error: 'Хариуцах эмчийг сонгоно уу.' }, 400);
    if (doctorId) {
      const d = await env.DB.prepare(`SELECT id FROM doctors WHERE id = ? AND clinic_id = ? AND is_active = 1 AND COALESCE(is_service_resource, 0) = 0`).bind(clinicId, doctorId).first();
      if (!d) return json({ error: 'Эмч олдсонгүй.' }, 404);
    }
    const id = randomId();
    const now = new Date().toISOString();
    const bookingResourceId = bookingMode === 'service' ? id : null;
    const statements: D1PreparedStatement[] = [env.DB.prepare(`INSERT INTO services (id, clinic_id, doctor_id, name, description, duration_minutes, price_mnt, is_active, booking_resource_id) VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)`).bind(id, clinicId, doctorId, name, safeString(body.description, 500), duration, Math.round(price), bookingResourceId)];
    if (bookingMode === 'service') {
      statements.push(env.DB.prepare(`INSERT INTO doctors (id, clinic_id, user_id, surname, given_name, specialty, title, experience_years, bio, photo_url, public_phone, is_active, created_at, is_service_resource) VALUES (?, ?, NULL, '', ?, 'Үйлчилгээ', 'Үйлчилгээний цагийн нөөц', 0, '', NULL, NULL, 1, ?, 1)`)
        .bind(id, clinicId, name, now));
      statements.push(env.DB.prepare(`INSERT INTO doctor_clinic_assignments (doctor_id, clinic_id, is_active, created_at) VALUES (?, ?, 1, ?)`)
        .bind(id, clinicId, now));
    }
    await env.DB.batch(statements);
    await audit(env, request, user.id, clinicId, 'service.created', 'service', id);
    return json({ id }, 201);
  }

  const serviceMatch = path.match(/^\/api\/manage\/services\/([a-f0-9-]+)$/i);
  if (serviceMatch && ['PUT','PATCH','DELETE'].includes(method)) {
    if (!isAdmin(user)) return json({ error: 'Үйлчилгээ удирдах эрхгүй.' }, 403);
    const id = serviceMatch[1];
    const existing = await env.DB.prepare(`SELECT * FROM services WHERE id = ?`).bind(id).first<{ id: string; clinic_id: string; doctor_id: string | null; booking_resource_id: string | null }>();
    if (!existing || !canAccessClinic(user, existing.clinic_id)) return json({ error: 'Үйлчилгээ олдсонгүй.' }, 404);
    if (method === 'DELETE') {
      await env.DB.prepare(`UPDATE services SET is_active = 0 WHERE id = ?`).bind(id).run();
      await audit(env, request, user.id, existing.clinic_id, 'service.deactivated', 'service', id);
      return json({ ok: true });
    }
    const body = await request.json().catch(() => null) as Record<string, unknown> | null;
    if (!body) return json({ error: 'Мэдээлэл буруу байна.' }, 400);
    const duration = Number(body.duration_minutes); const price = Number(body.price_mnt);
    if (safeString(body.name, 120).length < 2 || !Number.isInteger(duration) || duration < 5 || duration > 240 || !Number.isFinite(price) || price < 0) return json({ error: 'Үйлчилгээний талбар буруу байна.' }, 400);
    const requestedMode = safeString(body.booking_mode, 24);
    const legacyMode = safeString(body.doctor_id, 64) ? 'doctor' : existing.booking_resource_id ? 'service' : 'any_doctor';
    const bookingMode = requestedMode || legacyMode;
    if (!['doctor', 'any_doctor', 'service'].includes(bookingMode)) return json({ error: 'Цаг захиалгын хэлбэр буруу байна.' }, 400);
    const doctorId = bookingMode === 'doctor' ? (safeString(body.doctor_id, 64) || null) : null;
    if (bookingMode === 'doctor' && !doctorId) return json({ error: 'Хариуцах эмчийг сонгоно уу.' }, 400);
    if (doctorId) {
      const doctor = await env.DB.prepare(`SELECT d.id FROM doctors d JOIN doctor_clinic_assignments a ON a.doctor_id = d.id AND a.clinic_id = ? AND a.is_active = 1 WHERE d.id = ? AND d.is_active = 1 AND COALESCE(d.is_service_resource, 0) = 0`).bind(existing.clinic_id, doctorId).first();
      if (!doctor) return json({ error: 'Сонгосон эмч тухайн эмнэлэгт бүртгэлгүй байна.' }, 400);
    }
    const serviceName = safeString(body.name, 120);
    const resourceId = bookingMode === 'service' ? (existing.booking_resource_id || existing.id) : null;
    if ((existing.doctor_id ?? null) !== doctorId || (existing.booking_resource_id ?? null) !== resourceId) {
      const activeBookings = await env.DB.prepare(`SELECT id FROM bookings WHERE service_id = ? AND status IN ('pending','confirmed','arrived') LIMIT 1`)
        .bind(id).first<{ id: string }>();
      if (activeBookings) return json({ error: 'Энэ үйлчилгээнд идэвхтэй захиалга байгаа тул цаг олгох хэлбэрийг өөрчлөх боломжгүй. Эхлээд захиалгуудыг дуусгах эсвэл цуцална уу.' }, 409);
    }
    const now = new Date().toISOString();
    const statements: D1PreparedStatement[] = [env.DB.prepare(`UPDATE services SET doctor_id = ?, booking_resource_id = ?, name = ?, description = ?, duration_minutes = ?, price_mnt = ?, is_active = ? WHERE id = ?`)
      .bind(doctorId, resourceId, serviceName, safeString(body.description, 500), duration, Math.round(price), body.is_active === false ? 0 : 1, id)];
    if (bookingMode === 'service') {
      statements.push(env.DB.prepare(`INSERT OR IGNORE INTO doctors (id, clinic_id, user_id, surname, given_name, specialty, title, experience_years, bio, photo_url, public_phone, is_active, created_at, is_service_resource) VALUES (?, ?, NULL, '', ?, 'Үйлчилгээ', 'Үйлчилгээний цагийн нөөц', 0, '', NULL, NULL, 1, ?, 1)`)
        .bind(resourceId, existing.clinic_id, serviceName, now));
      statements.push(env.DB.prepare(`INSERT OR IGNORE INTO doctor_clinic_assignments (doctor_id, clinic_id, is_active, created_at) VALUES (?, ?, 1, ?)`)
        .bind(resourceId, existing.clinic_id, now));
      statements.push(env.DB.prepare(`UPDATE doctors SET given_name = ?, is_active = ? WHERE id = ? AND is_service_resource = 1`)
        .bind(serviceName, body.is_active === false ? 0 : 1, resourceId));
    }
    await env.DB.batch(statements);
    await audit(env, request, user.id, existing.clinic_id, 'service.updated', 'service', id);
    return json({ ok: true });
  }

  if (path === '/api/manage/working-days' && method === 'GET') {
    if (!['super_admin','clinic_admin','doctor'].includes(user.role)) return json({ error: 'Ажиллах өдрүүд харах эрхгүй.' }, 403);
    const doctorId = safeString(url.searchParams.get('doctorId'), 64);
    const clinicId = safeString(url.searchParams.get('clinicId'), 64);
    const month = safeString(url.searchParams.get('month'), 7);
    if (!doctorId || !clinicId || !/^(\d{4})-(0[1-9]|1[0-2])$/.test(month)) return json({ error: 'Эмч, эмнэлэг болон сарын мэдээлэл буруу байна.' }, 400);
    if (!canAccessClinic(user, clinicId)) return json({ error: 'Энэ эмнэлгийн хуваарьт хандах эрхгүй.' }, 403);
    const doctor = await env.DB.prepare(`SELECT d.id, d.user_id FROM doctors d JOIN doctor_clinic_assignments a ON a.doctor_id = d.id AND a.clinic_id = ? AND a.is_active = 1 WHERE d.id = ? AND d.is_active = 1`).bind(clinicId, doctorId).first<{ id: string; user_id: string | null }>();
    if (!doctor || (user.role === 'doctor' && doctor.user_id !== user.id)) return json({ error: 'Энэ эмчийн ажиллах өдрийг харах эрхгүй.' }, 403);
    const monthNumber = Number(month.slice(5, 7));
    const nextMonth = new Date(Date.UTC(Number(month.slice(0, 4)), monthNumber, 1)).toISOString().slice(0, 10);
    const rows = await env.DB.prepare(`SELECT work_date FROM clinic_working_days WHERE doctor_id = ? AND clinic_id = ? AND work_date >= ? AND work_date < ? ORDER BY work_date`)
      .bind(doctorId, clinicId, `${month}-01`, nextMonth).all<{ work_date: string }>();
    return json({ month, workDates: rows.results.map((row) => row.work_date) });
  }

  if (path === '/api/manage/working-days' && method === 'PUT') {
    if (!['super_admin','clinic_admin','doctor'].includes(user.role)) return json({ error: 'Ажиллах өдөр тохируулах эрхгүй.' }, 403);
    const body = await request.json().catch(() => null) as { doctorId?: string; clinicId?: string; month?: string; workDates?: string[] } | null;
    const doctorId = safeString(body?.doctorId, 64);
    const clinicId = safeString(body?.clinicId, 64);
    const month = safeString(body?.month, 7);
    if (!doctorId || !clinicId || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month) || !Array.isArray(body?.workDates) || body.workDates.length > 31) return json({ error: 'Ажиллах өдрийн мэдээлэл буруу байна.' }, 400);
    if (!canAccessClinic(user, clinicId)) return json({ error: 'Энэ эмнэлгийн хуваарийг өөрчлөх эрхгүй.' }, 403);
    const doctor = await env.DB.prepare(`SELECT d.id, d.user_id FROM doctors d JOIN doctor_clinic_assignments a ON a.doctor_id = d.id AND a.clinic_id = ? AND a.is_active = 1 WHERE d.id = ? AND d.is_active = 1`).bind(clinicId, doctorId).first<{ id: string; user_id: string | null }>();
    if (!doctor || (user.role === 'doctor' && doctor.user_id !== user.id)) return json({ error: 'Энэ эмчийн ажиллах өдрийг өөрчлөх эрхгүй.' }, 403);
    const monthNumber = Number(month.slice(5, 7));
    const nextMonth = new Date(Date.UTC(Number(month.slice(0, 4)), monthNumber, 1)).toISOString().slice(0, 10);
    const uniqueDates = [...new Set(body.workDates.map((value) => safeString(value, 10)))];
    if (uniqueDates.some((date) => !isDateString(date) || !date.startsWith(`${month}-`) || date < todayMongoliaIso() || !isWithinBookingHorizon(date, 180))) {
      return json({ error: 'Зөвхөн өнөөдрөөс эхэлсэн, 180 хоногийн доторх тухайн сарын огноог сонгоно уу.' }, 400);
    }
    const statements = [env.DB.prepare(`DELETE FROM clinic_working_days WHERE doctor_id = ? AND clinic_id = ? AND work_date >= ? AND work_date < ?`).bind(doctorId, clinicId, `${month}-01`, nextMonth)];
    for (const workDate of uniqueDates) {
      statements.push(env.DB.prepare(`INSERT INTO clinic_working_days (id, clinic_id, doctor_id, work_date) VALUES (?, ?, ?, ?)`)
        .bind(randomId(), clinicId, doctorId, workDate));
    }
    await env.DB.batch(statements);
    await audit(env, request, user.id, clinicId, 'working_days.updated', 'doctor', doctorId, { month, count: uniqueDates.length });
    return json({ ok: true, month, count: uniqueDates.length });
  }

  if (path === '/api/manage/schedules' && method === 'GET') {
    if (!['super_admin','clinic_admin','doctor'].includes(user.role)) return json({ error: 'Эмчийн хуваарь харах эрхгүй.' }, 403);
    const doctorId = safeString(url.searchParams.get('doctorId'), 64);
    const clinicId = safeString(url.searchParams.get('clinicId'), 64);
    if (!doctorId || !clinicId) return json({ error: 'Эмч болон эмнэлэг сонгоно уу.' }, 400);
    if (!canAccessClinic(user, clinicId)) return json({ error: 'Эмчийн хуваарьт хандах эрхгүй.' }, 403);
    const doctor = await env.DB.prepare(`SELECT d.id, d.user_id, d.given_name, d.surname FROM doctors d JOIN doctor_clinic_assignments a ON a.doctor_id = d.id AND a.clinic_id = ? AND a.is_active = 1 WHERE d.id = ? AND d.is_active = 1`).bind(clinicId, doctorId).first<{ id: string; user_id: string | null; given_name: string; surname: string }>();
    if (!doctor || (user.role === 'doctor' && doctor.user_id !== user.id)) return json({ error: 'Энэ эмчийн хуваарьт хандах эрхгүй.' }, 403);
    const rows = await env.DB.prepare(`SELECT * FROM clinic_schedules WHERE doctor_id = ? AND clinic_id = ? ORDER BY weekday, start_time`).bind(doctorId, clinicId).all();
    return json({ doctor, schedules: rows.results });
  }

  if (path === '/api/manage/schedules' && method === 'PUT') {
    if (!['super_admin','clinic_admin','doctor'].includes(user.role)) return json({ error: 'Цагийн хуваарь өөрчлөх эрхгүй.' }, 403);
    const body = await request.json().catch(() => null) as { doctorId?: string; clinicId?: string; schedules?: Array<Record<string, unknown>> } | null;
    const doctorId = safeString(body?.doctorId, 64);
    const clinicId = safeString(body?.clinicId, 64);
    if (!doctorId || !clinicId || !Array.isArray(body?.schedules) || body.schedules.length > 14) return json({ error: 'Хуваарийн мэдээлэл буруу байна.' }, 400);
    if (!canAccessClinic(user, clinicId)) return json({ error: 'Энэ эмнэлгийн хуваарийг өөрчлөх эрхгүй.' }, 403);
    const doctor = await env.DB.prepare(`SELECT d.id, d.user_id FROM doctors d JOIN doctor_clinic_assignments a ON a.doctor_id = d.id AND a.clinic_id = ? AND a.is_active = 1 WHERE d.id = ? AND d.is_active = 1`).bind(clinicId, doctorId).first<{ id: string; user_id: string | null }>();
    if (!doctor || (user.role === 'doctor' && doctor.user_id !== user.id)) return json({ error: 'Энэ эмчийн хуваарийг өөрчлөх эрхгүй.' }, 403);
    const seen = new Set<number>();
    const rows: Array<{ weekday: number; start: string; end: string; breakStart: string | null; breakEnd: string | null; slot: number; active: number }> = [];
    for (const item of body.schedules) {
      const weekday = Number(item.weekday); const start = item.start_time; const end = item.end_time;
      if (!Number.isInteger(weekday) || weekday < 0 || weekday > 6 || seen.has(weekday)) return json({ error: 'Гарагийн утга давхардсан эсвэл буруу байна.' }, 400);
      seen.add(weekday);
      const active = item.is_active === false ? 0 : 1;
      if (active && (!validTime(start) || !validTime(end) || start >= end)) return json({ error: 'Ажиллах цагийн эхлэл, төгсгөл буруу байна.' }, 400);
      const breakStart = item.break_start ? item.break_start : null; const breakEnd = item.break_end ? item.break_end : null;
      if ((breakStart || breakEnd) && (!validTime(breakStart) || !validTime(breakEnd) || breakStart >= breakEnd || (active && (breakStart < String(start) || breakEnd > String(end))))) return json({ error: 'Завсарлага ажиллах цагийн дотор байх ёстой.' }, 400);
      const slot = Number(item.slot_minutes);
      if (!Number.isInteger(slot) || slot < 5 || slot > 240) return json({ error: 'Цагийн алхам 5–240 минут байна.' }, 400);
      rows.push({ weekday, start: validTime(start) ? start : '09:00', end: validTime(end) ? end : '18:00', breakStart: validTime(breakStart) ? breakStart : null, breakEnd: validTime(breakEnd) ? breakEnd : null, slot, active });
    }
    const statements = [env.DB.prepare(`DELETE FROM clinic_schedules WHERE doctor_id = ? AND clinic_id = ?`).bind(doctorId, clinicId)];
    for (const row of rows) statements.push(env.DB.prepare(`INSERT INTO clinic_schedules (id, clinic_id, doctor_id, weekday, start_time, end_time, break_start, break_end, slot_minutes, is_active) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .bind(randomId(), clinicId, doctorId, row.weekday, row.start, row.end, row.breakStart, row.breakEnd, row.slot, row.active));
    await env.DB.batch(statements);
    await audit(env, request, user.id, clinicId, 'schedule.updated', 'doctor', doctorId);
    return json({ ok: true, count: rows.length });
  }

  if (path === '/api/manage/patient-slots' && method === 'GET') {
    if (user.role !== 'doctor') return json({ error: 'Энэ сул цагийн мэдээллийг зөвхөн эмч харах эрхтэй.' }, 403);
    const clinicId = safeString(url.searchParams.get('clinicId'), 64);
    const doctorId = safeString(url.searchParams.get('doctorId'), 64);
    const serviceId = safeString(url.searchParams.get('serviceId'), 64);
    const date = safeString(url.searchParams.get('date'), 10);
    if (!clinicId || !doctorId || !serviceId || !isDateString(date)) return json({ error: 'Эмнэлэг, эмч, үйлчилгээ болон өдрөө зөв сонгоно уу.' }, 400);
    if (!canAccessClinic(user, clinicId)) return json({ error: 'Энэ эмнэлгийн хуваарьт хандах эрхгүй.' }, 403);
    try {
      const assignedDoctor = await env.DB.prepare(`
        SELECT d.* FROM doctors d
        JOIN doctor_clinic_assignments a ON a.doctor_id = d.id AND a.clinic_id = ? AND a.is_active = 1
        WHERE d.id = ? AND d.user_id = ? AND d.is_active = 1 LIMIT 1
      `).bind(clinicId, doctorId, user.id).first<DoctorRow>();
      const clinic = await env.DB.prepare(`SELECT * FROM clinics WHERE id = ? LIMIT 1`).bind(clinicId).first<ClinicRow>();
      const service = await env.DB.prepare(`SELECT * FROM services WHERE id = ? AND clinic_id = ? AND is_active = 1 AND (doctor_id = ? OR (doctor_id IS NULL AND booking_resource_id IS NULL)) LIMIT 1`)
        .bind(serviceId, clinicId, doctorId).first<ServiceRow>();
      if (!assignedDoctor || !clinic || !service) return json({ error: 'Эмнэлэг, эмчийн эрх эсвэл үйлчилгээний холбоос олдсонгүй.' }, 404);
      // Internal doctor-entered appointments may use the full 180-day working calendar;
      // the shorter public booking horizon must not hide an otherwise valid clinic workday.
      if (!isWithinBookingHorizon(date, 180)) return json({ slots: [], reason: 'outside_horizon', message: 'Эмчийн дотоод бүртгэлийг өнөөдрөөс хойш 180 хоногийн дотор хийх боломжтой.' });
      const availability = await getAvailableSlotsWithStatus(env, { clinic, doctor: assignedDoctor, service }, date);
      const messages: Record<string, string> = {
        invalid_date: 'Огноо буруу байна.',
        workday_not_marked: 'Энэ өдрийг “Цагийн хуваарь” календарь дээр ажиллах өдрөөр тэмдэглээгүй байна. Хуваариа хадгална уу.',
        weekday_not_configured: 'Энэ өдрийн гарагт ажиллах цагийн загвар тохируулаагүй эсвэл идэвхгүй байна.',
        day_off: 'Энэ өдөр амралтын өдөр гэж тохируулагдсан байна.',
        no_free_slots: 'Ажиллах өдөр зөв боловч бүх цаг захиалагдсан, өнгөрсөн эсвэл завсарлагатай давхцаж байна.',
        available: 'Сул цаг байна.',
      };
      return json({ slots: availability.slots, reason: availability.reason, message: messages[availability.reason] });
    } catch (error) {
      console.error('Doctor patient-slot lookup failed', error instanceof Error ? error.name : 'UnknownError');
      return json({ error: 'Эмчийн хуваарийн мэдээллийг унших боломжгүй байна. D1 migration-ууд бүрэн хийгдсэн эсэхийг шалгана уу.', code: 'PATIENT_SLOT_LOOKUP_FAILED' }, 503);
    }
  }

  if (path === '/api/manage/bookings' && method === 'POST') {
    if (user.role !== 'doctor') return json({ error: 'Өвчтөн өөрийн хуваарьт бүртгэх эрх зөвхөн эмчид байна.' }, 403);
    try {
    const body = await request.json().catch(() => null) as Record<string, unknown> | null;
    if (!body) return json({ error: 'Өвчтөний бүртгэлийн мэдээлэл буруу байна.' }, 400);
    const clinicId = safeString(body.clinicId, 64);
    const patientName = safeString(body.patientName, 100);
    const patientPhone = normalizePhone(body.patientPhone);
    const serviceId = safeString(body.serviceId, 64);
    const startsAt = safeString(body.startsAt, 25);
    if (!clinicId || !patientName || patientName.length < 2 || !patientPhone || !serviceId || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:00$/.test(startsAt)) {
      return json({ error: 'Өвчтөний овог нэр, зөв утас, үйлчилгээ, өдөр болон цагийг бүрэн оруулна уу.' }, 400);
    }
    if (!canAccessClinic(user, clinicId)) return json({ error: 'Энэ эмнэлэгт өвчтөн бүртгэх эрхгүй.' }, 403);
    const doctorId = await doctorForUser(env, user);
    if (!doctorId) return json({ error: 'Эмчийн бүртгэл олдсонгүй.' }, 403);
    const clinic = await env.DB.prepare(`SELECT * FROM clinics WHERE id = ? LIMIT 1`).bind(clinicId).first<ClinicRow>();
    const doctor = await env.DB.prepare(`
      SELECT d.* FROM doctors d
      JOIN doctor_clinic_assignments a ON a.doctor_id = d.id AND a.clinic_id = ? AND a.is_active = 1
      WHERE d.id = ? AND d.user_id = ? AND d.is_active = 1
      LIMIT 1
    `).bind(clinicId, doctorId, user.id).first<DoctorRow>();
    const service = await env.DB.prepare(`
      SELECT * FROM services WHERE id = ? AND clinic_id = ? AND is_active = 1
        AND (doctor_id = ? OR (doctor_id IS NULL AND booking_resource_id IS NULL)) LIMIT 1
    `).bind(serviceId, clinicId, doctorId).first<ServiceRow>();
    if (!clinic || !doctor || !service) return json({ error: 'Эмнэлэг, эмч эсвэл үйлчилгээний мэдээлэл олдсонгүй.' }, 404);
    const context: SlotContext = { clinic, doctor, service };
    if (!await isSlotAvailable(env, context, startsAt)) {
      return json({ error: 'Сонгосон өдөр эсвэл цаг таны баталгаажуулсан ажлын хуваарьт байхгүй, эсвэл өөр захиалгатай байна.' }, 409);
    }

    const bookingId = randomId();
    const endsAt = addMinutes(startsAt, service.duration_minutes);
    const now = new Date().toISOString();
    const statements: D1PreparedStatement[] = [env.DB.prepare(`
      INSERT INTO bookings (id, clinic_id, doctor_id, service_id, patient_name, patient_phone, starts_at, ends_at, status, source, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'confirmed', 'doctor_entry', ?, ?)
    `).bind(bookingId, clinicId, doctorId, serviceId, patientName, patientPhone, startsAt, endsAt, now, now)];
    for (let offset = 0; offset < service.duration_minutes; offset += 5) {
      statements.push(env.DB.prepare(`INSERT INTO booking_slot_locks (clinic_id, doctor_id, slot_start, booking_id) VALUES (?, ?, ?, ?)`)
        .bind(clinicId, doctorId, addMinutes(startsAt, offset), bookingId));
    }
    try {
      await env.DB.batch(statements);
    } catch (error) {
      const details = error instanceof Error ? error.message : '';
      if (/constraint|unique|primary key|foreign key/i.test(details)) {
        return json({ error: 'Энэ цагийг өөр хүн зэрэг захиалсан байна. Сул цагийг дахин шинэчилж сонгоно уу.' }, 409);
      }
      console.error('Doctor booking database write failed', error instanceof Error ? error.name : 'UnknownError');
      return json({ error: 'Өвчтөний бүртгэлийг хадгалах өгөгдлийн сан түр ажиллахгүй байна. Дахин оролдоно уу.', code: 'PATIENT_BOOKING_DATABASE_UNAVAILABLE' }, 503);
    }
    let notificationQueued = false;
    let nurseSmsQueued = 0;
    try {
      const notificationResult = await enqueueDoctorBookingNotices(env, clinicId, doctorId, service.name, startsAt, patientName, patientPhone, bookingId);
      notificationQueued = notificationResult.doctorQueued || notificationResult.clinicQueued;
      nurseSmsQueued = notificationResult.nurseQueued;
    } catch (error) {
      console.error('Doctor booking notification enqueue failed', error instanceof Error ? error.name : 'UnknownError');
    }
    try {
      await audit(env, request, user.id, clinicId, 'booking.created', 'booking', bookingId, { source: 'doctor_entry', doctorSmsQueued: notificationQueued, nurseSmsQueued });
    } catch (error) {
      console.error('Doctor booking audit write failed', error instanceof Error ? error.name : 'UnknownError');
    }
    return json({ booking: { id: bookingId, startsAt, endsAt, status: 'confirmed' }, notificationQueued, notificationWarning: notificationQueued ? null : 'SMS дараалалд ороогүй байж болзошгүй. Мэдэгдлийн тайланг шалгана уу.' }, 201);
    } catch (error) {
      console.error('Doctor patient booking request failed', error instanceof Error ? error.name : 'UnknownError');
      return json({ error: 'Өвчтөний бүртгэлийг боловсруулах үед сервер эсвэл өгөгдлийн сан түр ажиллахгүй байна. D1 migration болон Worker-ийн ажиллагааг шалгаад дахин оролдоно уу.', code: 'PATIENT_BOOKING_UNAVAILABLE' }, 503);
    }
  }

  if (path === '/api/manage/bookings' && method === 'GET') {
    if (!['super_admin','clinic_admin','doctor','nurse'].includes(user.role)) return json({ error: 'Захиалга харах эрхгүй.' }, 403);
    const fromDate = safeString(url.searchParams.get('fromDate'), 10);
    const toDate = safeString(url.searchParams.get('toDate'), 10);
    const status = safeString(url.searchParams.get('status'), 20);
    if ((fromDate && !isDateString(fromDate)) || (toDate && !isDateString(toDate))) return json({ error: 'Эхлэх болон дуусах өдрийн форматыг зөв оруулна уу.' }, 400);
    if (fromDate && toDate && fromDate > toDate) return json({ error: 'Эхлэх өдөр дуусах өдрөөс өмнө байх ёстой.' }, 400);
    const where: string[] = []; const binds: (string | number)[] = [];
    const requestedClinicId = safeString(url.searchParams.get('clinicId'), 64);
    if (user.role === 'super_admin') {
      if (requestedClinicId) { where.push('b.clinic_id = ?'); binds.push(requestedClinicId); }
    } else if (user.role === 'doctor') {
      const clinicId = requestedClinicId || user.clinic_id || '';
      if (!clinicId || !canAccessClinic(user, clinicId)) return json({ error: 'Энэ эмнэлгийн захиалга харах эрхгүй.' }, 403);
      where.push('b.clinic_id = ?'); binds.push(clinicId);
    } else {
      if (!user.clinic_id) return json({ bookings: [] });
      where.push('b.clinic_id = ?'); binds.push(user.clinic_id);
    }
    if (user.role === 'doctor') { const doctorId = await doctorForUser(env, user); if (!doctorId) return json({ bookings: [] }); where.push('b.doctor_id = ?'); binds.push(doctorId); }
    if (fromDate) { where.push("date(b.starts_at) >= date(?)"); binds.push(fromDate); }
    if (toDate) { where.push("date(b.starts_at) <= date(?)"); binds.push(toDate); }
    if (status && ['pending','confirmed','arrived','completed','cancelled','no_show'].includes(status)) { where.push('b.status = ?'); binds.push(status); }
    const query = `SELECT b.id, b.clinic_id, b.doctor_id, b.service_id, b.patient_name, b.patient_phone, b.starts_at, b.ends_at, b.status, b.cancellation_reason, b.cancelled_at, b.created_at, c.name AS clinic_name, CASE WHEN COALESCE(d.is_service_resource, 0) = 1 THEN '' ELSE d.surname END AS doctor_surname, CASE WHEN COALESCE(d.is_service_resource, 0) = 1 THEN '' ELSE d.given_name END AS doctor_given_name, s.name AS service_name, s.price_mnt FROM bookings b JOIN clinics c ON c.id = b.clinic_id JOIN doctors d ON d.id = b.doctor_id JOIN services s ON s.id = b.service_id ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY b.starts_at DESC LIMIT 500`;
    const rows = await env.DB.prepare(query).bind(...binds).all();
    return json({ bookings: rows.results });
  }

  const bookingMatch = path.match(/^\/api\/manage\/bookings\/([a-f0-9-]+)$/i);
  if (bookingMatch && method === 'PATCH') {
    if (!['super_admin','clinic_admin','doctor','nurse'].includes(user.role)) return json({ error: 'Захиалга удирдах эрхгүй.' }, 403);
    const bookingId = bookingMatch[1];
    const booking = await env.DB.prepare(`
      SELECT b.id, b.clinic_id, b.doctor_id, b.status, b.patient_phone, b.starts_at,
        c.name AS clinic_name, c.phone AS clinic_phone,
        d.public_phone AS doctor_public_phone, d.given_name AS doctor_given_name,
        u.phone AS doctor_user_phone
      FROM bookings b
      JOIN clinics c ON c.id = b.clinic_id
      JOIN doctors d ON d.id = b.doctor_id
      LEFT JOIN users u ON u.id = d.user_id
      WHERE b.id = ?
    `).bind(bookingId).first<{ id: string; clinic_id: string; doctor_id: string; status: string; patient_phone: string; starts_at: string; clinic_name: string; clinic_phone: string; doctor_public_phone: string | null; doctor_given_name: string; doctor_user_phone: string | null }>();
    if (!booking || !canAccessClinic(user, booking.clinic_id)) return json({ error: 'Захиалга олдсонгүй.' }, 404);
    if (user.role === 'doctor') { const doctorId = await doctorForUser(env, user); if (doctorId !== booking.doctor_id) return json({ error: 'Энэ захиалгад хандах эрхгүй.' }, 403); }
    const body = await request.json().catch(() => null) as Record<string, unknown> | null;
    const status = safeString(body?.status, 20);
    const allowed = user.role === 'nurse' ? ['arrived','cancelled'] : ['confirmed','arrived','completed','cancelled','no_show'];
    if (!allowed.includes(status)) return json({ error: 'Захиалгын төлөв буруу байна.' }, 400);
    if (booking.status === 'cancelled' || booking.status === 'completed' || booking.status === 'no_show') return json({ error: 'Энэ захиалгын төлөвийг дахин өөрчлөх боломжгүй.' }, 409);

    let cancellationReason = safeString(body?.cancellationReason, 240);
    let contactPhone: string | null = null;
    if (status === 'cancelled') {
      if (user.role === 'doctor' && cancellationReason.length < 3) return json({ error: 'Үйлчлүүлэгчид илгээх цуцалсан шалтгааныг 3-аас дээш тэмдэгтээр бичнэ үү.' }, 400);
      cancellationReason = cancellationReason || 'Эмнэлгийн ажилтны хүсэлтээр.';
      contactPhone = normalizePhone(booking.doctor_public_phone) ?? normalizePhone(booking.doctor_user_phone) ?? normalizePhone(booking.clinic_phone);
    }
    if (status === 'cancelled' && cancellationReason.length > 240) cancellationReason = cancellationReason.slice(0, 240);

    const now = new Date().toISOString();
    const changed = await env.DB.prepare(`
      UPDATE bookings SET status = ?, cancellation_reason = ?, cancelled_by = ?, cancelled_at = ?, updated_at = ?
      WHERE id = ? AND status NOT IN ('cancelled','completed','no_show')
    `).bind(status, status === 'cancelled' ? (cancellationReason || null) : null, status === 'cancelled' ? user.id : null, status === 'cancelled' ? now : null, now, bookingId).run();
    if ((changed.meta.changes ?? 0) !== 1) return json({ error: 'Захиалгын төлөв өөр хэрэглэгчээр шинэчлэгдсэн байна.' }, 409);

    await audit(env, request, user.id, booking.clinic_id, 'booking.status_changed', 'booking', bookingId, { from: booking.status, to: status, cancellation_reason_length: status === 'cancelled' ? cancellationReason.length : 0 });
    let notificationQueued = false;
    if (status === 'cancelled') {
      const patientPhone = normalizePhone(booking.patient_phone);
      if (patientPhone) {
        const when = `${booking.starts_at.slice(5, 7)}/${booking.starts_at.slice(8, 10)} ${booking.starts_at.slice(11, 16)}`;
        const contactText = contactPhone ? ` Эмч: ${contactPhone}.` : '';
        const prefix = `Таны ${when} цаг цуцлагдлаа.${contactText}`;
        const reasonPrefix = ' Шалтгаан: ';
        const remaining = Math.max(0, 70 - Array.from(prefix + reasonPrefix).length);
        const shortReason = Array.from(cancellationReason).slice(0, remaining).join('');
        const message = `${prefix}${shortReason ? `${reasonPrefix}${shortReason}` : ''}`;
        try {
          await enqueueSms(env, { notificationId: randomId(), clinicId: booking.clinic_id, bookingId, phone: patientPhone, message, template: 'booking_cancelled' });
          notificationQueued = true;
        } catch { /* Cancellation is retained; notification failure is visible in the SMS report. */ }
      }
    }
    return json({ ok: true, notificationQueued });
  }

  if (path === '/api/manage/audit' && method === 'GET') {
    if (!isAdmin(user)) return json({ error: 'Аудитын түүх харах эрхгүй.' }, 403);
    const requestedClinicId = safeString(url.searchParams.get('clinicId'), 64);
    const clinicId = user.role === 'super_admin' ? requestedClinicId : (user.clinic_id ?? '');
    if (requestedClinicId && !canAccessClinic(user, requestedClinicId)) return json({ error: 'Энэ эмнэлгийн аудит харах эрхгүй.' }, 403);
    const conditions: string[] = [];
    const binds: string[] = [];
    if (clinicId) { conditions.push('a.clinic_id = ?'); binds.push(clinicId); }
    const rows = await env.DB.prepare(`
      SELECT a.id, a.clinic_id, a.action, a.entity_type, a.entity_id, a.metadata_json, a.created_at,
        COALESCE(u.full_name, CASE WHEN a.actor_user_id IS NULL THEN 'Иргэний захиалга' ELSE 'Идэвхгүй хэрэглэгч' END) AS actor_name,
        c.name AS clinic_name
      FROM audit_logs a
      LEFT JOIN users u ON u.id = a.actor_user_id
      LEFT JOIN clinics c ON c.id = a.clinic_id
      ${conditions.length ? `WHERE ${conditions.join(' AND ')}` : ''}
      ORDER BY a.created_at DESC LIMIT 300
    `).bind(...binds).all();
    return json({ audit: rows.results });
  }

  if (path === '/api/manage/notifications' && method === 'GET') {
    if (!isAdmin(user)) return json({ error: 'Мэдэгдлийн тайлан харах эрхгүй.' }, 403);
    const requestedClinicId = user.role === 'super_admin' ? safeString(url.searchParams.get('clinicId'), 64) : (user.clinic_id ?? '');
    if (requestedClinicId && !canAccessClinic(user, requestedClinicId)) return json({ error: 'Энэ эмнэлгийн мэдэгдэл харах эрхгүй.' }, 403);
    const rows = requestedClinicId
      ? await env.DB.prepare(`SELECT n.id, n.clinic_id, n.booking_id, n.recipient_phone, n.template, n.status, n.error_code, n.created_at, n.sent_at, n.retry_count, c.name AS clinic_name FROM notification_logs n JOIN clinics c ON c.id = n.clinic_id WHERE n.clinic_id = ? ORDER BY n.created_at DESC LIMIT 300`).bind(requestedClinicId).all()
      : await env.DB.prepare(`SELECT n.id, n.clinic_id, n.booking_id, n.recipient_phone, n.template, n.status, n.error_code, n.created_at, n.sent_at, n.retry_count, c.name AS clinic_name FROM notification_logs n JOIN clinics c ON c.id = n.clinic_id ORDER BY n.created_at DESC LIMIT 300`).all();
    return json({ notifications: rows.results });
  }

  const retryMatch = path.match(/^\/api\/manage\/notifications\/([a-f0-9-]+)\/retry$/i);
  if (retryMatch && method === 'POST') {
    if (!isAdmin(user)) return json({ error: 'SMS дахин илгээх эрхгүй.' }, 403);
    const row = await env.DB.prepare(`SELECT id, clinic_id, booking_id, recipient_phone, template, status, message_body, retry_count FROM notification_logs WHERE id = ?`).bind(retryMatch[1]).first<{ id: string; clinic_id: string; booking_id: string | null; recipient_phone: string; template: SmsJob['template']; status: string; message_body: string | null; retry_count: number }>();
    if (!row || !canAccessClinic(user, row.clinic_id)) return json({ error: 'Мэдэгдэл олдсонгүй.' }, 404);
    if (row.status !== 'failed' || !row.message_body || row.template === 'otp') return json({ error: 'Зөвхөн аюулгүйгээр хадгалсан алдаатай мэдэгдлийг дахин илгээнэ. OTP кодыг дахин илгээх боломжгүй.' }, 409);
    let retryMessage = '';
    try {
      const decrypted = await decryptClinicalPayload(row.message_body, env) as { message?: unknown };
      retryMessage = typeof decrypted?.message === 'string' ? decrypted.message : '';
    } catch { return json({ error: 'Мэдэгдлийн хадгалсан агуулгыг тайлах боломжгүй байна.' }, 503); }
    if (!retryMessage) return json({ error: 'Дахин илгээх мэдэгдлийн агуулга олдсонгүй.' }, 409);
    try {
      await env.DB.prepare(`UPDATE notification_logs SET status = 'queued', error_code = NULL, retry_count = retry_count + 1 WHERE id = ?`).bind(row.id).run();
      await env.SMS_QUEUE.send({ notificationId: row.id, clinicId: row.clinic_id, bookingId: row.booking_id ?? undefined, phone: row.recipient_phone, message: retryMessage, template: row.template });
    } catch {
      await env.DB.prepare(`UPDATE notification_logs SET status = 'failed', error_code = 'RETRY_QUEUE_FAILED' WHERE id = ?`).bind(row.id).run();
      return json({ error: 'SMS дараалалд дахин оруулах боломжгүй байна.' }, 502);
    }
    await audit(env, request, user.id, row.clinic_id, 'notification.retried', 'notification', row.id);
    return json({ ok: true });
  }

  if (path === '/api/manage/site-branding' && method === 'GET') {
    if (user.role !== 'super_admin') return json({ error: 'Вэбийн ерөнхий дизайныг зөвхөн супер админ удирдана.' }, 403);
    const row = await env.DB.prepare(`SELECT value_json FROM app_settings WHERE key = 'site_branding' LIMIT 1`).first<{ value_json: string }>();
    let branding: Record<string, unknown> = DEFAULT_SITE_BRANDING;
    if (row?.value_json) { try { branding = { ...DEFAULT_SITE_BRANDING, ...JSON.parse(row.value_json) as Record<string, unknown> }; } catch { /* keep defaults */ } }
    branding.typography = sanitizeSiteTypography(branding.typography);
    branding.theme_tokens = sanitizeSiteTheme(branding.theme_tokens);
    if (!safeString(branding.turnstile_site_key, 200)) branding.turnstile_site_key = safeString(env.TURNSTILE_SITE_KEY, 200);
    return json({ branding });
  }

  if (path === '/api/manage/site-branding' && method === 'PUT') {
    if (user.role !== 'super_admin') return json({ error: 'Вэбийн ерөнхий дизайныг зөвхөн супер админ өөрчилнө.' }, 403);
    const body = await request.json().catch(() => null) as Record<string, unknown> | null;
    const source = body?.branding && typeof body.branding === 'object' ? body.branding as Record<string, unknown> : null;
    if (!source) return json({ error: 'Вэбийн дизайны мэдээлэл буруу байна.' }, 400);
    const branding = {
      typography: sanitizeSiteTypography(source.typography),
      theme_tokens: sanitizeSiteTheme(source.theme_tokens),
      brand_name: safeString(source.brand_name, 40) || DEFAULT_SITE_BRANDING.brand_name,
      tagline: safeString(source.tagline, 100),
      hero_kicker: safeString(source.hero_kicker, 120),
      hero_title_first: safeString(source.hero_title_first, 100),
      hero_title_highlight: safeString(source.hero_title_highlight, 100),
      hero_lead: safeString(source.hero_lead, 400),
      directory_kicker: safeString(source.directory_kicker, 120),
      directory_title_first: safeString(source.directory_title_first, 80),
      directory_title_highlight: safeString(source.directory_title_highlight, 80),
      directory_lead: safeString(source.directory_lead, 300),
      how_kicker: safeString(source.how_kicker, 120),
      how_title_first: safeString(source.how_title_first, 80),
      how_title_highlight: safeString(source.how_title_highlight, 80),
      how_lead: safeString(source.how_lead, 300),
      step_1_title: safeString(source.step_1_title, 80), step_1_text: safeString(source.step_1_text, 240),
      step_2_title: safeString(source.step_2_title, 80), step_2_text: safeString(source.step_2_text, 240),
      step_3_title: safeString(source.step_3_title, 80), step_3_text: safeString(source.step_3_text, 240),
      stat_1_title: safeString(source.stat_1_title, 60), stat_1_text: safeString(source.stat_1_text, 120),
      stat_2_title: safeString(source.stat_2_title, 60), stat_2_text: safeString(source.stat_2_text, 120),
      stat_3_title: safeString(source.stat_3_title, 60), stat_3_text: safeString(source.stat_3_text, 120),
      stat_4_title: safeString(source.stat_4_title, 60), stat_4_text: safeString(source.stat_4_text, 120),
      security_kicker: safeString(source.security_kicker, 120),
      security_title_first: safeString(source.security_title_first, 80),
      security_title_highlight: safeString(source.security_title_highlight, 80),
      security_point_1: safeString(source.security_point_1, 80),
      security_point_2: safeString(source.security_point_2, 80),
      security_point_3: safeString(source.security_point_3, 80),
      hero_background_url: safeImageUrl(source.hero_background_url) ?? '',
      logo_url: safeImageUrl(source.logo_url) ?? '',
      primary_color: /^#[0-9a-fA-F]{6}$/.test(safeString(source.primary_color, 7)) ? source.primary_color : DEFAULT_SITE_BRANDING.primary_color,
      secondary_color: /^#[0-9a-fA-F]{6}$/.test(safeString(source.secondary_color, 7)) ? source.secondary_color : DEFAULT_SITE_BRANDING.secondary_color,
      accent_color: /^#[0-9a-fA-F]{6}$/.test(safeString(source.accent_color, 7)) ? source.accent_color : DEFAULT_SITE_BRANDING.accent_color,
      about_text: safeString(source.about_text, 1200),
      about_heading: safeString(source.about_heading, 100) || 'Бидний тухай',
      partner_heading: safeString(source.partner_heading, 120) || 'Хамтран ажиллах байгууллагуудад',
      partner_text: safeString(source.partner_text, 1600),
      partner_modal_text: safeString(source.partner_modal_text, 4000) || DEFAULT_SITE_BRANDING.partner_modal_text,
      partner_email: safeString(source.partner_email, 160) || 'AMAPXAH@gmail.com',
      partner_phone: safeString(source.partner_phone, 40),
      partner_organizations: safeString(source.partner_organizations, 1200),
      turnstile_site_key: safeString(source.turnstile_site_key, 200) || safeString(env.TURNSTILE_SITE_KEY, 200),
      footer_text: safeString(source.footer_text, 300),
    };
    await env.DB.prepare(`INSERT INTO app_settings (key, value_json, updated_at) VALUES ('site_branding', ?, ?) ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at`)
      .bind(JSON.stringify(branding), new Date().toISOString()).run();
    await audit(env, request, user.id, null, 'site_branding.updated', 'app_settings', 'site_branding', { fields: Object.keys(branding) });
    return json({ ok: true, branding });
  }

  if (path === '/api/manage/settings' && method === 'GET') {
    if (!isAdmin(user)) return json({ error: 'Эмнэлгийн тохиргоо харах эрхгүй.' }, 403);
    const clinicId = user.role === 'super_admin' ? safeString(url.searchParams.get('clinicId'), 64) : (user.clinic_id ?? '');
    if (!clinicId || !canAccessClinic(user, clinicId)) return json({ error: 'Эмнэлгийн тохиргоонд хандах эрхгүй.' }, 403);
    const [rows, clinic] = await Promise.all([
      env.DB.prepare(`SELECT setting_key, value_json, updated_at FROM clinic_settings WHERE clinic_id = ?`).bind(clinicId).all<{ setting_key: string; value_json: string; updated_at: string }>(),
      env.DB.prepare(`SELECT phone FROM clinics WHERE id = ? LIMIT 1`).bind(clinicId).first<{ phone: string | null }>(),
    ]);
    const settings: Record<string, unknown> = {};
    for (const row of rows.results) { try { settings[row.setting_key] = JSON.parse(row.value_json); } catch { settings[row.setting_key] = null; } }
    if (settings.booking_notification_phone === undefined) settings.booking_notification_phone = clinic?.phone ?? '';
    return json({ clinicId, settings });
  }

  if (path === '/api/manage/settings' && method === 'PUT') {
    if (!isAdmin(user)) return json({ error: 'Тохиргоо өөрчлөх эрхгүй.' }, 403);
    const body = await request.json().catch(() => null) as Record<string, unknown> | null;
    const clinicId = user.role === 'super_admin' ? safeString(body?.clinicId, 64) : (user.clinic_id ?? '');
    if (!body || !clinicId || !canAccessClinic(user, clinicId)) return json({ error: 'Эмнэлгийн тохиргооны мэдээлэл буруу байна.' }, 400);
    const settings = body.settings && typeof body.settings === 'object' ? body.settings as Record<string, unknown> : {};
    if (settings.booking_notification_phone !== undefined && settings.booking_notification_phone !== '' && !normalizePhone(settings.booking_notification_phone)) return json({ error: 'Мэдэгдэл хүлээн авах утас 8 оронтой Монгол дугаар байна.' }, 400);
    if (settings.booking_horizon_days !== undefined && (!Number.isInteger(Number(settings.booking_horizon_days)) || Number(settings.booking_horizon_days) < 1 || Number(settings.booking_horizon_days) > 180)) return json({ error: 'Цаг захиалах хугацаа 1–180 хоног байна.' }, 400);
    const imageDimensionRanges: Record<string, [number, number]> = {
      clinic_logo_width: [80, 800], clinic_logo_height: [80, 800],
      clinic_cover_width: [320, 2000], clinic_cover_height: [120, 1200],
      doctor_photo_width: [120, 1000], doctor_photo_height: [120, 1000],
    };
    for (const [key, [min, max]] of Object.entries(imageDimensionRanges)) {
      if (settings[key] !== undefined && (!Number.isInteger(Number(settings[key])) || Number(settings[key]) < min || Number(settings[key]) > max)) {
        return json({ error: `${key} зургийн хэмжээ ${min}–${max} px хооронд бүхэл тоо байна.` }, 400);
      }
    }
    const allowedKeys = ['booking_horizon_days','auto_confirm_bookings','clinic_notice','booking_notification_phone', ...Object.keys(imageDimensionRanges)];
    const entries = Object.entries(settings).filter(([key]) => allowedKeys.includes(key)).map(([key, value]) => [key, key === 'booking_notification_phone' ? (value === '' ? '' : normalizePhone(value)) : value] as [string, unknown]);
    const statements = entries.map(([key, value]) => env.DB.prepare(`INSERT INTO clinic_settings (clinic_id, setting_key, value_json, updated_by, updated_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT(clinic_id, setting_key) DO UPDATE SET value_json = excluded.value_json, updated_by = excluded.updated_by, updated_at = excluded.updated_at`)
      .bind(clinicId, key, JSON.stringify(value), user.id, new Date().toISOString()));
    if (statements.length) await env.DB.batch(statements);
    await audit(env, request, user.id, clinicId, 'clinic.settings_updated', 'clinic', clinicId, { keys: entries.map(([key]) => key) });
    return json({ ok: true });
  }

  return json({ error: 'Удирдлагын API endpoint олдсонгүй.' }, 404);
}


async function route(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  if (url.pathname === '/api/health') return json({ ok: true, app: 'DrTime', version: '0.20.0' });
  if (!url.pathname.startsWith('/api/')) return json({ error: 'Not found' }, 404);
  const publicResponse = await handlePublicApi(request, env, url);
  if (publicResponse) return publicResponse;
  const authResponse = await handleAuth(request, env, url);
  if (authResponse) return authResponse;
  const manageResponse = await handleManagement(request, env, url);
  if (manageResponse) return manageResponse;
  const clinicalResponse = await handleClinicalNotes(request, env, url);
  if (clinicalResponse) return clinicalResponse;
  const prescriptionResponse = await handlePrescriptions(request, env, url);
  if (prescriptionResponse) return prescriptionResponse;
  return json({ error: 'API endpoint олдсонгүй.' }, 404);
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    try {
      return await route(request, env);
    } catch (error) {
      // Do not log request bodies or clinical data. Keep logs to generic error metadata.
      console.error('DrTime request failed', error instanceof Error ? error.name : 'UnknownError');
      return json({ error: 'Системийн алдаа гарлаа. Дахин оролдоно уу.' }, 500);
    }
  },
  async queue(batch: MessageBatch<SmsJob>, env: Env): Promise<void> {
    for (const message of batch.messages) {
      try {
        await processSmsJob(message.body, env);
        message.ack();
      } catch (error) {
        if (error instanceof SendSmsError && !error.retryable) {
          // Permanent 4xx/configuration/message-length failures are recorded in
          // notification_logs and acknowledged instead of being retried 5 times.
          message.ack();
        } else {
          message.retry();
        }
      }
    }
  },
};
