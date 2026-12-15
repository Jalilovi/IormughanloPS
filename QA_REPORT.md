# IPS V2 doğrulama

## V1 karşılaştırma tabanı
- main c8d6a7c üzerinde Node 8/8, geliştirme tabanında 12/12 PASS.
- Ayrı Chrome profili, yerel dosya yanıtları, az, azaltılmış hareket, 900 px yükseklik. scripts/browser.cjs ile ../ips-evidence/v1-{genişlik}.png. Dış ağ kapalı, yayın listesi boş. Tek koşu, saha ölçümü değildir.

|Genişlik|LCP ms|CLS|Kaynak baytı (açılmış)|
|---|---:|---:|---:|
|320|384|0.1204|315545|
|390|132|0.1086|315545|
|768|120|0.0076|315545|
|1440|140|0.0003|315545|

## V1 kapsamı ve riskler
Kaynak incelemesinde programlar, konular, NAEC, alıştırma ve simülasyon, PDF ve cevap formu, öğretmen sınav arşivi, istatistik, profil, kayıtlar, Google ve e-posta, misafir ve içerik yönetimi mevcut. Öğretmenin özel test oluşturup sınıfa atadığı bir panel ya da yetkili puanlama bulunmadı. Öğretmen arşivi kişisel çalışmadır. Rusça gizli.

PDF yüklenmeden işlemeye başlayan saat, istemciye bağlı deneme sonuçları, misafir geçişi, sınırsız ilerleme JSON boyutu, CDN modülleri ve PDF imza kontrolü öncelikli. Yetkilendirme ve gerçek oturum testleri başlangıçta NOT RUN.

## V2 sonuçları · 15 Aralık 2026

Yerel doğrulama tamamlandı. Canlıya geçiş için onay verilmedi. V1 tablosundaki NOT RUN durumu ilk envantere aittir. Aşağıdaki PASS kayıtları yalnızca belirtilen kapsamı ifade eder.

|Kontrol|Durum|Kanıt ve sınır|
|---|---|---|
|Derleme ve statik yollar|PASS|Node 26.15.0, Next 16.5.1 ve strict TS. npm run build, scripts/check-export.mjs ile 11 HTML dosyasında CSP, betik özetleri ve dosya yolları. scripts/direct.cjs ile sekiz adres HTTP 200, yenileme ve matematik kısa/tam 10/57.|
|Birim ve veri|PASS|npm test 19/19. Durum makinesi, bölüm süresi ve erken geçiş, kayıt doğrulama, misafir birleştirme, geçici önbellek hatası, URL, PDF ve dört dilde 507 anahtar.|
|Yetki sınırları|PASS|node scripts/local-db.mjs --browser. Yerel GoTrue, PostgREST ve PostgreSQL ile gerçek RLS. Üç sentetik kullanıcı, misafir, başkasının kaydına erişim ve yazım engeli, kullanıcı metadata’sıyla yönetici olamama, taslak ayrımı, atama erişimi ve sunucu puanlaması. Öğretmen yetkisi ayrıca private.ips_teachers tablosundan verildi. Aynı test kullanıcısına yönetici yetkisi de tanımlandı. Eşzamanlı başlangıç, aynı işlem kimliği, çift teslim, geç cevap ve hatalı seçenekler denendi. Bu satırda mock kullanılmadı.|
|Hesap ve oturum|PASS|node scripts/account.cjs ile yerel Auth oturumu, misafir onayı, profil kaydından sonra odak ve bildirim, kayıtlı programı cihaz önbelleğini temizleyerek geri yükleme, öğrenciye kapalı yönetim, geçersiz token ile gizli profil, yönetici taslağı. node scripts/email-local.cjs ile Mailpit, PKCE dönüşü ve çıkış.|
|Kesinti|PASS|Atanan sınavda bağlantı tarayıcıda kesildi. IndexedDB kaydı, bağlantı dönünce gerçek RPC ile eşitleme, yenileme, 1/1 ve tamamlanan sınavın kilidi doğrulandı. Sunucu süresinin bitişi sentetik bir kaydın bitiş zamanı değiştirilerek test edildi.|
|PDF ve süre|PASS|node scripts/edge.mjs ile yerel işlev, gerçek NAEC asset-102, misafir ve oturum 200, geçersiz JWT 401, izin dışı Origin 403, alan dışı URL 400. scripts/direct.cjs müşteri tarafında gerçek matematik PDF’si, sayfa, yanıt ve saat ilerletilerek kilit. Gerçek ağ geçidi yanıtında Allow-Origin yıldız olarak geldi. İşlev ayrıca Origin kontrolünü yaptı.|
|Akış ve regresyon|PASS|node scripts/flows.cjs ile 390 ve 1440 px. GTU araması, konu, öğrenci istatistiği ve öğretmen yılı filtresi, öğretmen arşivi, genel beceriler denemesi, başlangıç engeli, yeniden deneme, iki süre modu, yenileme, bölüm kilidi, sonuç. Gerçek kitapçıklar önceden indirilip ağ yanıtı taklit edildi. IPS_PAPERS klasöründe naec-2026-asset-102.pdf ve teacher-2024-standard-32.pdf gerekir. PDF dosyaları ZIP’e eklenmedi.|
|Yerleşim|PASS|scripts/layout.cjs ile Playwright 1.62.1 ve Chrome. Dört dil × 320/390/768/1440 × ana ekran, ders, program ve hazırlık için 64 taşma kontrolü. Menü odağı, Escape ve masaüstünde %200 metin. axe-core 4.14.1 İngilizce ana sayfa otomatik taramasında 0 ihlal. Tam WCAG uygunluğu çıkarılamaz.|
|Canlı hizmetler|NOT RUN|Üretim yalıtımı nedeniyle Google OAuth, harici SMTP, üretim verisiyle migration, Pages dağıtımı ve üretim ağ geçidi denenmedi. Gerçek telefon, Safari ve saha INP verisi yok. Kapsamlı bağımsız güvenlik denetimi yapılmadı.|
|Öğretmen test yazma paneli|N/A|V1 arşivi korundu. Yeni bir test editörü kapsam dışı. Sunucu puanlı atamalar güvenilir veritabanı kaydı ve UUID bağlantısı gerektiriyor.|

## Performans ve görsel karşılaştırma

scripts/browser.cjs ile V2’de de aynı genişlikler ve azaltılmış hareket kullanıldı. V2 yayın sorgusu yerel test projesine gitti. V1 yayın listesi taklitti. Bu nedenle değerler mutlak saha kıyaslaması değildir.

|Genişlik|LCP ms|CLS|Kaynak baytı (açılmış)|
|---|---:|---:|---:|
|320|388|0|797522|
|390|140|0.000005|797522|
|768|144|0.000002|797522|
|1440|152|0.000036|839150|

Mobilde ilk açılış için profil modülü ayrıldı, İngilizce yedek sözlük ve Latin fontu önceden isteniyor. 390 px kaynak boyutu son iki derleme arasında 814201 bayttan 797522 bayta indi. Next ve React ile gelen toplam yük halen V1’den fazla. Düzen kayması azaldı. Laboratuvar koşullarındaki LCP her genişlikte V1’den daha iyi çıkmadı.

Lighthouse 13.8.0, Chrome, mobil varsayılanlar, gzip sunan scripts/static.cjs ve yerel ana sayfa. Son düzenleme öncesi ve sonrası birer ölçüm. Performans 80 → 96, erişilebilirlik 100 → 100, LCP 2894 → 2752 ms, CLS 0 → 0, TBT 597 → 88 ms. Sistem yükü sonuçları etkiler. TBT bir INP ölçümü değildir. Saha hızının iyileştiği kanıtlanmadı.

ZIP içindeki evidence/ dizininde v1 ve v2 ön ekli dört genişlikte ana sayfa ve ka-390.png ile ka-1440.png bulunur. Beyaz ve lacivert renk değişkenleri, okul logosu ve gezinme yapısı korundu. Kitap çizimi, klavye odağı, yükleme durumu ve azaltılabilir CSS geçişleri kullanıldı. Gotham için yerel referans bulunamadığından birebir entegrasyon iddiası yoktur.

## Kapsam ve sonraki kontrol

SDI kapsamı ips / targeted-polish. registry/VERSION_MANIFEST.json sürüm 3.1.0, tasarım tabanı 2.3.0. Paket SHA-256 F3BFDF0775DD4CCD9E177BFA8CF9F8F8FD55AAEC003F03FE9481A3F740F930BC. Yönlendirme için SKILL.md, index/ROUTES.md ve index/SKILLS.json içindeki ilgili kayıtlar kullanıldı. Kimlik için identity/BRAND_CORE.md ve products/ips.md, işlem sınırları için policy/OPERATION_GATE.md, policy/SECURITY_MODEL.md ve registry/TOOL_REGISTRY.md incelendi. Ekran ve hareket için modules/UI_AND_STATES.md, modules/ACCESSIBILITY.md ve modules/WEB_MOTION_AND_2D.md seçildi. Teslim ölçütleri quality/QUALITY_GATES.md dosyasından alındı. Ürün talimatları öncelikli tutuldu.

AMP önerisi, IPS’ye ait statik yol, oturum ve RLS testlerini ayrı yayın kontrolleri olarak kaydetmektir. AMP’de değişiklik yapılmadı. Canlı öncesinde sağlayıcı dönüşü, dış teslimat, eski kayıt uyumu ve gerçek cihaz testi açık. Meta CSP çerçeve atalarını denetlemez. Edge kota sınırı örnek başınadır. Özellikle ortak okul ağında ayrıca değerlendirin.
