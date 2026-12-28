# DrTime v0.16.2 — Монголын цагийн бүсийн засвар

## Илэрсэн шалтгаан

D1-ийн `CURRENT_TIMESTAMP` утга UTC бөгөөд SQLite үүнийг `YYYY-MM-DD HH:mm:ss` хэлбэрээр бүсийн тэмдэглэгээгүй буцаадаг. Админ хэсэг энэ утгыг `new Date(value).toLocaleString('mn-MN')` гэж хөрвүүлэхдээ UTC гэдгийг заагаагүй тул browser-ийн системийн timezone-оос хамаарч буруу цаг харуулах эрсдэлтэй байв.

## Хийсэн өөрчлөлт

- `src/AdminPortal.tsx` дээр `formatMongoliaDateTime()` helper нэмсэн.
- Бүсийн тэмдэглэгээгүй D1 timestamp-ийг UTC гэж үзэж `Z` нэмнэ.
- ISO timestamp-ийн `Z` болон `+/-HH:mm` offset-ийг хэвээр ашиглана.
- Бүх timestamp-ийг `Intl.DateTimeFormat`-ийн `timeZone: 'Asia/Ulaanbaatar'` тохиргоогоор харуулна.
- SMS мэдэгдлийн `created_at`, `sent_at` болон аудитын `created_at` харуулалтыг шинэ helper рүү шилжүүлэв.
- `package.json` хувилбарыг 0.16.2 болгож, PWA cache key-г `drtime-shell-v0.16.2` болгож шинэчилсэн.
- Захиалгын `starts_at`/`ends_at` орон нутгийн цагийн логик, D1 schema, migrations, Worker bindings, Queue болон Secrets-д өөрчлөлт оруулаагүй.

## Орон нутгийн шалгалт

- D1 `2026-11-30 04:48:00` -> `2026.11.30 12:48:00` — PASS
- ISO `2026-11-30T04:48:00.000Z` -> ижил — PASS
- Offset ISO `2026-11-30T04:48:00+00:00` -> ижил — PASS
- `Asia/Ulaanbaatar` заалттай formatter-ийг Node орчны timezone-оос үл хамааран шалгав — PASS
- `src/AdminPortal.tsx`, `src/App.tsx`, Worker TS файлуудын TypeScript transpile/syntax — PASS
- `public/sw.js` Node syntax check — PASS

## Үлдсэн баталгаажуулалт

`node_modules` байхгүй тул бүрэн `npm run typecheck` болон `npm run build` энэ орчинд ажиллуулаагүй. Production deploy болон live SMS/browser цагийн бодит шалгалт хийгдээгүй.
