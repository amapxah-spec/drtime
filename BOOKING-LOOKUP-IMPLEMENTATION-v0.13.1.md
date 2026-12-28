# DrTime v0.13.1 — Бүртгэлтэй цагаа хайх

## Нэмсэн боломж
- Нүүр хуудасны үндсэн хайлтын доор `Бүртгэлтэй цаг хайх` товч, тайлбар нэмэв.
- Popup нь утасны дугаар → SMS OTP → захиалгын жагсаалт гэсэн дараалалтай.
- Баталгаажсан утасны дугаарт хамаарах захиалгуудыг л харуулна.
- Ирээдүйн `pending` болон `confirmed` захиалгыг цуцлах эсвэл ижил эмч, үйлчилгээний сул цаг руу шилжүүлж болно.
- Захиалгын жагсаалт дээр үйлчлүүлэгчийн нэр, эмнэлэг, эмч, үйлчилгээ, огноо/цаг, төлөв, хаяг харагдана.

## Хамгаалалт
- Нэг удаагийн код 6 оронтой, 5 минут хүчинтэй, 5 буруу оролдлогын хязгаартай.
- OTP авахад Turnstile болон IP/утасны дугаарын rate-limit ажиллана.
- OTP кодын raw утгыг D1-д хадгалахгүй; HMAC хэлбэрээр хадгална.
- Баталгаажуулсны дараа random bearer token үүсгэж, зөвхөн SHA-256 hash-ийг D1-д хадгална.
- Түр lookup session 20 минут хүчинтэй; frontend токеныг localStorage/sessionStorage-д хадгалахгүй.
- Booking ID-г мэдэх нь хангалтгүй; session-ийн баталгаажсан утас `patient_phone`-той таарах ёстой.
- Зөвхөн ирээдүйн `pending`/`confirmed` захиалгыг цуцлах/шилжүүлэхийг зөвшөөрнө.
- Цаг шилжүүлэхэд сул цагийг сервер дахин шалгаж, D1 batch transaction болон slot-lock unique constraint ашиглана.

## Өөрчлөгдсөн файлууд
- `src/App.tsx`
- `src/styles.css`
- `src/worker/index.ts`
- `public/sw.js`
- `package.json`
- `README.md`
- `migrations/0013_public_booking_lookup.sql`

## Deploy
1. Одоогийн төслөө болон D1-ээ backup хийнэ.
2. `.dev.vars`, Cloudflare secrets, `wrangler.jsonc` дахь одоогийн D1 UUID/Queue нэрсийг хадгална.
3. `npm install`
4. `npx wrangler d1 migrations apply gobimed-db --remote`
5. `npm run typecheck`
6. `npm run build`
7. `npx wrangler deploy`

Production дээр Turnstile Site Key болон ижил хос Secret Key, `OTP_HMAC_SECRET`, SMS Queue болон SendSMS нууц тохиргоо бүрэн ажиллаж байгааг шалгана.

## Туршилтын тэмдэглэл
- TypeScript transpile/syntax: `src/App.tsx` болон `src/worker/index.ts` — синтаксийн алдаагүй.
- SQLite: бүх 13 migration дарааллаар амжилттай хэрэглэгдсэн.
- Утасны дугаараар booking query, reschedule slot-lock transaction, cancel trigger-ийн локал SQLite туршилт амжилттай.
- Бүрэн `npm run typecheck` болон Vite production build хийгдээгүй: npm registry холболт тасарснаас package dependencies суулгах боломжгүй байсан. Иймээс production deploy болон SMS provider-ийн бодит хүргэлт баталгаажаагүй.


## Worker / Queue deployment note (v0.13.2)

Production account-д `gobimed-sms` queue-ийн идэвхтэй consumer нь `drtime` Worker тул `wrangler.jsonc` дахь `name` нь `drtime` байх ёстой. Нэг Queue-д нэг идэвхтэй Worker consumer л зөвшөөрөгдөнө. Одоо байгаа consumer-ийг устгаж/дахин нэмэхгүй; одоо байгаа Worker дээр кодыг deploy хийнэ.
