# DrTime v0.16.0 — Doctor Control / SMS мэдэгдлийн шалгалт

## Нэмэлт өөрчлөлт
- Эмчийн PWA удирдлагад `Миний SMS тохиргоо` цэс нэмсэн.
- Шинэ захиалгын мэдэгдлийг эмчийн тохиргоогоор асаах/унтраах.
- Өвчтөн өөрөө захиалгаа цуцлах/шилжүүлэхэд эмчид тохиргооны дагуу SMS мэдэгдэл дараалалд оруулах.
- SendSMS.mn-ийн одоогийн `SMS_QUEUE` болон provider credential-ийг дахин ашиглах.
- Өөрийн утсанд туршилтын SMS илгээх endpoint нэмсэн; зөвхөн баталгаажсан эмч ажиллуулна.
- Өдрийн хураангуйн тохиргоо хадгална; автомат хуваарьт илгээлт энэ хувилбарт ороогүй.

## Шалгалт
| Шалгалт | Үр дүн |
|---|---|
| Migration 0001–0014 SQLite дарааллаар ажиллуулах | PASS |
| 0014 migration тусгаар шалгах | PASS |
| Worker TypeScript syntax transpile | PASS |
| AdminPortal TSX syntax transpile | PASS |
| `npm run typecheck` | BLOCKED — npm dependencies байхгүй; `npm install` 120 секундэд дуусаагүй |
| `npm run build` | NOT RUN — dependency суулгалт амжилтгүй/timeout |
| SendSMS бодит хүргэлт | NOT RUN — хэрэглэгчийн Cloudflare Secrets болон SMS дансаар турших шаардлагатай |
| Cloudflare production deploy | NOT RUN — production-д deploy хийгээгүй |

## Deploy-ийн өмнөх команд
```powershell
npm install
npx wrangler d1 migrations apply gobimed-db --remote
npm run typecheck
npm run build
npx wrangler deploy
```

`SENDSMS_API_KEY`, `SENDSMS_API_TOKEN`, D1 `gobimed-db`, Worker `gobimed-appointments`, Queue `gobimed-sms` / `gobimed-sms-dlq`-г өөрчлөхгүй.

## Хязгаарлалт
SendSMS.mn энэ хэрэгжилтэд зөвхөн outbound provider. Эмч SMS-р команд бичиж цаг удирдахгүй. Цагийн удирдлага PWA-ийн одоогийн хуваарь, захиалгын интерфейсээр хийгдэнэ. `daily_summary` тохиргоо хадгалагдах боловч автоматаар илгээх cron/Workers schedule энэ хувилбарт нэмэгдээгүй.
