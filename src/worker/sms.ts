import type { Env, SmsJob } from './types';

interface SendSmsResponse {
  success?: boolean;
  message?: string;
  id?: string;
  error?: string;
  status?: string;
  data?: { id?: string; status?: string; message?: string; error?: string };
}

/** A provider failure that can be safely classified for the notification report. */
export class SendSmsError extends Error {
  constructor(
    readonly code: string,
    readonly retryable: boolean,
  ) {
    super(code);
    this.name = 'SendSmsError';
  }
}

function providerDetail(payload: SendSmsResponse, rawText: string): string {
  // Read only provider error hints for classification. Never persist or log the body,
  // because provider responses are not guaranteed to be free of sensitive values.
  const fields = [payload.message, payload.error, payload.data?.message, payload.data?.error];
  const parsed = fields.filter((value): value is string => typeof value === 'string').join(' ');
  return (parsed || rawText).slice(0, 500).toLowerCase();
}

function providerErrorCode(status: number, detail: string): string {
  if (/api.?key|api.?token|credential|unauthori[sz]ed|authentication|түлхүүр|токен/.test(detail)) {
    return 'SENDSMS_AUTH_REJECTED';
  }
  if (/balance|credit|wallet|insufficient|package|subscription|expired|үлдэгдэл|цэнэг|багц/.test(detail)) {
    return 'SENDSMS_ACCOUNT_REJECTED';
  }
  if (/phone|number|recipient|invalid.?number|дугаар|хүлээн авагч/.test(detail)) {
    return 'SENDSMS_PHONE_REJECTED';
  }
  if (/message|length|character|content|тэмдэгт|мессеж/.test(detail)) {
    return 'SENDSMS_MESSAGE_REJECTED';
  }
  if (status === 429) return 'SENDSMS_RATE_LIMITED';
  if (status >= 500) return `SENDSMS_PROVIDER_HTTP_${status}`;
  return `SENDSMS_REJECTED_HTTP_${status}`;
}

export async function sendSms(phone: string, message: string, env: Env): Promise<string | null> {
  if (!env.SENDSMS_API_KEY || !env.SENDSMS_API_TOKEN) {
    throw new SendSmsError('SENDSMS_CREDENTIALS_MISSING', false);
  }

  // SendSMS.mn documents a maximum of 70 characters for Mongolian/Unicode
  // messages and 160 for Latin messages. Reject locally instead of repeatedly
  // sending a request that the provider will deterministically reject.
  const usesUnicode = /[^\x00-\x7F]/.test(message);
  const messageLimit = usesUnicode ? 70 : 160;
  if (Array.from(message).length > messageLimit) {
    throw new SendSmsError('SENDSMS_MESSAGE_TOO_LONG', false);
  }

  const response = await fetch('https://api.sendsms.mn/api/user/send', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      apiKey: env.SENDSMS_API_KEY,
      apiToken: env.SENDSMS_API_TOKEN,
      phone,
      message,
      type: 'standard',
    }),
  });
  const responseText = await response.text();
  let payload: SendSmsResponse = {};
  try { payload = responseText ? JSON.parse(responseText) as SendSmsResponse : {}; } catch { /* Provider may return plain text. */ }
  const providerStatus = String(payload.status ?? payload.data?.status ?? '').toLowerCase();
  if (!response.ok || payload.success === false || Boolean(payload.error) || ['failed', 'error', 'rejected'].includes(providerStatus)) {
    const detail = providerDetail(payload, responseText);
    const code = providerErrorCode(response.status, detail);
    // Retry only transient failures. Permanent 4xx rejections must not consume
    // all queue retries or create repeated identical provider requests.
    const retryable = response.status === 429 || response.status >= 500;
    throw new SendSmsError(code, retryable);
  }
  if (!responseText.trim()) throw new SendSmsError('SENDSMS_EMPTY_RESPONSE', false);
  return payload.id ?? payload.data?.id ?? null;
}

export async function processSmsJob(job: SmsJob, env: Env): Promise<void> {
  try {
    const providerId = await sendSms(job.phone, job.message, env);
    await env.DB.prepare(`
      UPDATE notification_logs
      SET status = 'sent', provider_message_id = ?, sent_at = ?
      WHERE id = ?
    `).bind(providerId, new Date().toISOString(), job.notificationId).run();
  } catch (error) {
    const safeError = error instanceof SendSmsError
      ? error.code
      : error instanceof Error ? error.name.slice(0, 80) : 'Unknown provider error';
    await env.DB.prepare(`
      UPDATE notification_logs SET status = 'failed', error_code = ? WHERE id = ?
    `).bind(safeError, job.notificationId).run();
    throw error;
  }
}
