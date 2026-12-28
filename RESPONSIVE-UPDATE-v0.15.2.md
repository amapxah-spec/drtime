# DrTime v0.15.2 — Responsive hardening

## Хэрэгжүүлсэн өөрчлөлт
- Public хуудас болон админ интерфэйсийн root/container өргөн, min-width тохиргоог дахин шалгаж, viewport-оос давсан хэвтээ overflow-ийг хязгаарлав.
- Бүх хуудсанд CSS viewport breakpoint-ээр desktop, laptop, tablet, mobile болон browser zoom-ийн дараах нарийссан viewport-д reflow хийх зохицуулалт нэмэв.
- Native browser pinch-zoom болон хэрэглэгчийн томруулах боломжийг хориглоогүй.
- Эмнэлгийн дэлгэрэнгүй modal нь агуулгын хэмжээгээрээ өндөртэй; viewport-оос урт мэдээлэлтэй үед зөвхөн доторх мэдээллийн хэсэг босоо scroll хийнэ.
- Гар утсан дээр бага мэдээлэлтэй modal дэлгэцийг шаардлагагүйгээр бүтэн дүүргэхгүй.
- Эмнэлгийн нүүр зургийг `object-fit: cover`-оор харьцааг нь хадгалж харуулна; зураг хурдан ачаалах `decoding` болон fetch priority тохиргоо нэмэв.
- Админ цэсний гар утасны хэвтээ гүйлгэлтийг баганат, автоматаар мөр шилждэг grid цэсээр сольсон.
- Хүснэгт шаардлагатай үедээ өөрийн wrapper дотор хэвтээ scroll-той үлдэнэ; бүх хуудасны өргөн хэтрэхгүй.
- Worker, D1, Queue, SMS/OTP/Turnstile тохиргоо болон өгөгдлийн схемд өөрчлөлт оруулаагүй. Шинэ D1 migration шаардахгүй.

## Шалгах команд
```powershell
npm.cmd install
npm.cmd run typecheck
npm.cmd run build
npx.cmd wrangler deploy --dry-run
```

## Deploy тэмдэглэл
Production руу автоматаар deploy хийгээгүй. Deploy хийхийн өмнө одоогийн `.dev.vars`, `.env.production`, Cloudflare Secrets болон `wrangler.jsonc` дахь бодит binding-үүдийг тусдаа хадгалж, дээрх typecheck/build/dry-run шалгалтуудыг амжилттай ажиллуулна.
