# IPS V2 · 14 Aralık 2026

Geliştirme dalı `v2/development`. Her fazın Git kaydı bir geri dönüş noktasıdır. `git log --oneline --first-parent` ile son noktayı bul. Üretim yazımı, dağıtım ve main birleştirmesi yapılmaz.

## 0 · Envanter
V1 yedeği `backup/v1-before-v2` (c8d6a7c). V2 tabanı, P0 profil ve önbellek düzeltmelerini de içeren a5069d7. Görsel referans ve test bilgisi QA_REPORT içinde. Sırada statik yapı ve bağlantılar var.

## 1 · Temel
Next.js statik export ve strict TypeScript kabuğu, tembel yüklenen ekranlar, hash uyumluluğu, /test/?id=…, dört dil ve yalnızca yerel bağlantı varsayılanı. npm run build, 12/12 ve dört genişlikte ilk açılış PASS. Devam adımı sınav ve hesap aktarımı.

## 2 · Migrate study flows and separate server graded assignments
Statik derleme, 16 test, yerel RLS ve 390/1440 gerçek kitapçıklarla öğretmen ve öğrenci denemesi geçti. Yerel GoTrue + PostgREST ile görev ve rol sınırları doğrulandı. Tarayıcı oturumu ve çevrimdışı replay kontrolü sürüyor. Sonraki adım görsel iyileştirme.

## 3 · Refine IPS identity and accessible motion
320, 390, 768, 1440 px × dört dil × dört ekran taşma kontrolü geçti. Menü odağı, Escape ve ana sayfada axe-core geçti. Gerçek yerel oturumla profil ve çevrimdışı sınav da doğrulandı. Sonraki adım Edge, güvenlik ve performans.

## 4 · Güvenlik ve doğrulama
19/19 test, statik çıktı ve 11 HTML dosyasındaki meta CSP doğrulandı. Gerçek yerel Supabase Auth, RLS, hesap aktarımı, Mailpit, öğrenci ve yönetici ayrımı, çevrimdışı cevap, süre ve PDF kontrolleri geçti. Canlı servislerde değişiklik yapılmadı. Gzip ile mobil Lighthouse 80/100. Sonraki adım mobil yük ve oturum kontrolleri ile teslim paketi.

## 5 · Yerel teslim
Kontrol noktaları 0 c6adabe, 1 498afa7, 2 5c0cfbd, 3 ae704ca, 4 fdfa397. Bu fazın kaydı git log -1 --oneline ile bulunabilir. Son oturum düzeltmesiyle geçersiz token yerel profili açamıyor. Ön yükleme ve ertelenmiş profil koduyla son mobil Lighthouse 96. Derleme, 19 test, hesap ve yerel e-posta akışı geçti. Yerel çıktı ve kaynak aynı ZIP’te. Canlıya çıkılmadı. Devam adımı QA_REPORT içindeki NOT RUN kontrolleri ve ARCHITECTURE içindeki yayın öncesi uyum kontrolüdür.
