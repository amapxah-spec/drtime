export interface Env {
  DB: D1Database;
  SMS_QUEUE: Queue<SmsJob>;
  SENDSMS_API_KEY?: string;
  SENDSMS_API_TOKEN?: string;
  OTP_HMAC_SECRET?: string;
  CLINICAL_DATA_KEY?: string;
  TURNSTILE_SECRET?: string;
  TURNSTILE_SITE_KEY?: string;
  APP_ORIGIN?: string;
  APP_ENV?: 'development' | 'production';
  SESSION_TTL_HOURS?: string;
}

export interface SmsJob {
  notificationId: string;
  clinicId: string;
  phone: string;
  message: string;
  template: 'otp' | 'doctor_booking' | 'booking_cancelled' | 'system';
  bookingId?: string;
}

export interface AuthUser {
  id: string;
  clinic_id: string | null;
  phone: string;
  full_name: string;
  role: 'super_admin' | 'clinic_admin' | 'doctor' | 'nurse';
  phone_verified_at: string | null;
  clinic_ids?: string[];
}
