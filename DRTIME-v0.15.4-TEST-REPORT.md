# DrTime v0.15.4 — iPhone booking form fix / шалгалтын тайлан

## Хэрэгжүүлсэн өөрчлөлт
- Гар утасны viewport дээр text input/select/textarea талбаруудын фонтын хэмжээг 16px болгосон. Ингэснээр iOS Safari талбар дээр дарахад автоматаар томруулдаг үзэгдлээс сэргийлнэ. Browser-ийн pinch zoom-ийг түгжээгүй.
- Цагийн сонголтын grid-ийг 760px хүртэл 3 багана, 380px-ээс бага үед 2 багана болгон өөрчилсөн.
- Цаг сонгох товч бүрийг grid-ийн баганад 100% багтааж, `min-width: 0` / `max-width: 100%` хэрэглэсэн.
- Booking modal backdrop-ийн `z-index`-ийг 1300 болгож sticky header болон mobile tab bar-аас дээгүүр гаргасан.
- Захиалгын modal-д iOS safe-area top/bottom padding, дотоод босоо scroll болон overflow-x containment нэмсэн.
- Cloudflare Turnstile widget-ийн wrapper-ийг modal-ийн өргөнд хязгаарлаж, зөвхөн шаардлагатай үед wrapper дотор гүйлгэдэг болгосон.
- PWA service worker cache key-г `drtime-shell-v0.15.4` болгон шинэчилсэн.

## Автомат шалгалт
| Шалгалт | Үр дүн |
|---|---|
| `src/styles.css` PostCSS parse | PASS |
| `src/App.tsx` TypeScript JSX transpile / syntax | PASS |
| `public/sw.js` JavaScript syntax | PASS |
| Service worker cache key | PASS — v0.15.4 |
| ZIP integrity (`unzip -t`) | PASS |
| `.dev.vars`, `.env`, `.env.production`, private key файл орсон эсэх | PASS — багцад илрээгүй |
| Бүрэн `npm run typecheck` / `npm run build` | Энэ орчинд dependencies суулгаагүй тул баталгаажаагүй |
| Бодит iPhone Safari regression test | Хэрэглэгчийн төхөөрөмж дээр баталгаажуулах шаардлагатай |

## Өөрчлөгдөөгүй
- D1 schema, migration болон өгөгдөл
- Worker API, эмнэлэг/эмч/үйлчилгээний захиалгын логик
- SMS, OTP, Turnstile secret, Cloudflare bindings болон бусад secrets
- Production deployment хийгдээгүй

## Суулгахын өмнө
Одоогийн төслийн нөөц хуулбарыг авч, `.dev.vars`, `.env.production` болон Cloudflare Secrets-ийг хуучин төслөөсөө хадгална. Шинэ багц дээр `npm install`, `npm run typecheck`, `npm run build`, `npx wrangler deploy --dry-run` ажиллуулсны дараа л production deploy хийнэ.
