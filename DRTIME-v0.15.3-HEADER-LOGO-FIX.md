# DrTime v0.15.3 — Header, logo, clinic dialog fix

## Өөрчлөлт
- Өгсөн шинэ DrTime PNG логог public logo болон PWA/favicon дүрсүүдэд шинэчлэв.
- Header navigation-ийг компакт glass/pill загвартай болгож, tablet болон Chrome zoom-оор viewport нарийсахад dropdown цэс рүү шилждэг болгов.
- Эмнэлгийн профайлын modal давхаргыг sticky header-ээс дээгүүр гаргав. Өмнө нь header z-index 60, modal backdrop z-index 30 байсан тул модалын дээд хэсэг header-ийн доор үлдэж байв.
- Desktop болон mobile header-ийн өндөр, logo хэмжээ, controls-ийн байрлалыг тус тусад нь зохицуулав.
- PWA service-worker cache version-ийг v0.15.3 болгож шинэчлэв.

## Хадгалсан зүйл
- Worker / D1 / migrations / queues / OTP / SMS / Cloudflare bindings болон secrets-д өөрчлөлт хийгээгүй.
- Эмнэлгүүдийн database logo_url болон cover_url өгөгдөлд өөрчлөлт оруулаагүй.

## Шалгалтын тэмдэглэл
- TypeScript build хийхээс өмнө dependency байгаа эсэхийг шалгана. Production deploy хийгдээгүй.
