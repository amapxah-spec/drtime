# DrTime v0.17.2 — AM-9A, эмийн лавлах, жорын API засварын тайлан

## Хэрэгжүүлсэн өөрчлөлт
- Жор бичих интерфэйсийг AM-9A урд талын цаасан загварт ойртуулсан: өвчтөний мэдээлэл, регистр, гурван Rp/S мөр, эмчийн мэдээлэл/гарын үсгийн хэсэг, таслах шугам, эмийн сангийн олголтын хүснэгт.
- Жорын API нь `0015_prescriptions.sql` migration дутсан үед `PRESCRIPTION_MIGRATION_REQUIRED` кодтой 503 буцаадаг. `CLINICAL_DATA_KEY` дутуу эсвэл буруу бол тусдаа алдааны код/тайлбар харуулна.
- Эмийн лавлахын хайлт нь encryption key-ээс хамаарахгүй; кирилл/латин хувилбаруудыг хайна.
- CSV импортлогч таслал, цэгтэй таслал, TAB тусгаарлагчийг танина; Монгол/Англи толгойн нийтлэг нэршлийг холбож, давхардлыг upsert хийнэ.
- PowerShell импортын helper нь төслийн root дээр ажиллаж, remote D1 рүү CSV мөрүүдийг импортлоно.
- Migration, build, deploy-ийн дарааллыг зөв болгох `npm run deploy:with-migrations` команд нэмэв.

## Шалгалт
- `src/AdminPortal.tsx`, `src/worker/index.ts` TypeScript/TSX syntax transpile: PASS.
- `src/admin.css` PostCSS parse: PASS.
- `package.json` JSON parse: PASS.
- `0015_prescriptions.sql` SQLite дээр ажилласан: PASS.
- Комма болон semicolon delimiter CSV importer, давтан импортын upsert: PASS (зөвхөн зохиомол нэг мөртэй тестийн файл; бодит эмийн жагсаалт биш).

## Одоогоор баталгаажаагүй зүйлс
- `npm run check`, `npm run build` бүрэн project typecheck/build болон Cloudflare production deploy-ийг энэ орчинд ажиллуулаагүй. Тиймээс production-д бэлэн build гэж батлахгүй.
- PMD-ийн албан ёсны сайт нээлттэй эмийн улсын бүртгэлтэй; харагдах мэдээллийн төрлүүд нь худалдааны нэр, найрлага, эмийн хэлбэр, үйлдвэрлэгч гэж танилцуулсан. Гэвч энэ орчинд `/search` хуудасны өгөгдлийн жагсаалт/экспорт/API-г татаж авч чадсангүй. Бодит PMD эмийн мөрүүдийг зохиож нэмээгүй.
- Эмийн сонголтын бодит ажиллагааг баталгаажуулахын тулд PMD-ээс эрх бүхий байдлаар экспортолсон CSV/Excel файлыг D1-д импортлох шаардлагатай.

## Production алхам
1. `npm run check`
2. `npm run build`
3. `npm run db:migrate:remote` (эсвэл `npm run deploy:with-migrations`)
4. `CLINICAL_DATA_KEY` Worker Secret-ийг өмнөх эмнэлзүйн тэмдэглэлд ашиглаж байсан утгаар нь хэвээр байгааг шалгах.
5. PMD export CSV татаж авмагц `powershell -ExecutionPolicy Bypass -File .\scripts\import-pmd-medicine-catalog.ps1 -CsvPath .\pmd-medicines.csv` ажиллуулах.
6. Дараа нь `npm run deploy` болон AM-9A хэвлэлтийн бодит принтерийн duplex шалгалт хийх.

**Чухал:** `CLINICAL_DATA_KEY`-г шинээр үүсгэж өмнөх утгын оронд тавьж болохгүй. Хуучин шифрлэсэн эмнэлзүйн мэдээлэл тайлагдахгүй болно.
