# DrTime v0.16.1 — SendSMS OTP HTTP 400 засварын тайлан

## Илэрсэн асуудал

Өвчтөн `Миний цаг` хэсэгт утсаа оруулж бүртгэлээ шалгахад үүсдэг OTP мессеж эх кодонд 79 тэмдэгт байсан:

`DrTime бүртгэлтэй цаг шалгах код: 123456. 5 минут хүчинтэй. Бусдад бүү дамжуул.`

SendSMS.mn-ийн албан ёсны API зааварт кирилл мессежийн дээд хэмжээ 70 тэмдэгт гэж заасан. Энэ мессежийн урт нь заасан хэмжээнээс хэтэрч байсан тул `SENDSMS_REJECTED_HTTP_400`-ийн хамгийн магадлалтай шууд шалтгаан гэж тогтоов.

## Хэрэгжүүлсэн засвар

- Lookup OTP мессежийг 57 тэмдэгт болгосон:
  `DrTime код: 123456. 5 минут хүчинтэй. Бусдад бүү дамжуул.`
- SMS илгээхээс өмнө Unicode мессежийг 70, ASCII мессежийг 160 тэмдэгтээр шалгана.
- Provider-ийн response body-г D1-д хадгалахгүй. Нууц түлхүүр, OTP, message body, raw provider response-г логт гаргахгүй; зөвхөн safe error category хадгална.
- Provider-ийн буцаасан тайлбараас API key/token, данс/багц/үлдэгдэл, дугаар, мессежийн уртын ангиллыг оношилно.
- Байнгын 4xx болон local validation алдааг Queue-д давтаж илгээхгүй. HTTP 429 болон 5xx алдааг дахин оролдоно.
- Админ SMS тайланд алдааны кодын оронд тайлбар харуулна.
- PWA cache key-г `drtime-shell-v0.16.1` болгон шинэчилсэн.

## Шалгалт

| Шалгалт | Үр дүн |
|---|---|
| `src/worker/sms.ts` TypeScript syntax transpile | PASS |
| `src/worker/index.ts` TypeScript syntax transpile | PASS |
| `src/AdminPortal.tsx` TSX syntax transpile | PASS |
| Mock: 57 тэмдэгттэй OTP хүсэлт | PASS |
| Mock: 71 тэмдэгттэй Unicode мессеж provider руу гарахгүй | PASS |
| Mock: HTTP 400 permanent classification | PASS |
| Mock: HTTP 503 retryable classification | PASS |
| Full `tsc -b` | BLOCKED — `react`, `lucide-react`, `@cloudflare/workers-types` dependencies суулгаагүй |
| Бодит SendSMS хүргэлт | NOT RUN — production API credentials/дансны үлдэгдэлд хандах боломжгүй |
| Production deploy | NOT RUN |

## Дата ба Cloudflare нөөц

- D1 migration нэмээгүй.
- `gobimed-db`, Worker `drtime`, Queue `gobimed-sms` / `gobimed-sms-dlq` болон binding-үүд хэвээр.
- `SENDSMS_API_KEY`, `SENDSMS_API_TOKEN`, `OTP_HMAC_SECRET`, `TURNSTILE_SECRET`, `CLINICAL_DATA_KEY` Secret нэр өөрчлөгдөөгүй.
- Өмнөх failed OTP бүртгэлүүд автоматаар дахин илгээгдэхгүй. OTP текстийг аюулгүй байдлын үүднээс хадгалдаггүй тул шинэ хувилбарт шинэ код хүсэх хэрэгтэй.

## Суулгах

Төслийн хавтас дотор:

```powershell
npm install
npm run typecheck
npm run build
npx wrangler deploy --dry-run
```

Бүгд амжилттай болсны дараа:

```powershell
npx wrangler deploy
```

Deploy хийсний дараа `Миний цаг` хэсэгт шинэ OTP хүсэлт хийж туршина. Хэрэв дахиад 400 гарвал SMS мэдэгдлийн тайланд шинэчилсэн тайлбар харагдана. Тэр тохиолдолд SendSMS.mn аккаунтын API key/token зөв эсэх, багц идэвхтэй эсэх, SMS үлдэгдэл хүрэлцэж байгаа эсэхийг шалгана.

## Нийцлийн лавлагаа

SendSMS.mn-ийн албан ёсны API заавар: https://sendsms.mn/ — `POST https://api.sendsms.mn/api/user/send`, JSON талбарууд `apiKey`, `apiToken`, `phone`, `message`, `type`; кирилл мессеж 70 хүртэл тэмдэгт.
