# IPS V2 · Çalışma ve geri dönüş

## Uygulama

Next.js 16.5.1 App Router, React 19.3.1 ve TypeScript 6.0.3 strict kullanılır. [Statik dışa aktarma](https://nextjs.org/docs/app/guides/static-exports) ile GitHub Pages için /IormughanloPS/ altında sonu eğik çizgili dizinler üretilir. Yalnızca out/ içeriği dağıtılır. scripts/static.cjs bir yerel kontrol aracıdır. SSR, middleware veya sunucu gerektiren Next API uçları yoktur.

Ana sayfa, kabuk ve atanan sınav ekranı React kullanır. Mevcut JavaScript ekranları src/views.js aracılığıyla gerektiğinde yüklenir. Bunlar strict TypeScript kapsamı dışında kalır. Önceki hash adresleri src/router.js ile açılır. /test/?id=practice-mathematics-timed alıştırmaya, öğretmen arşiv kimliği ilgili kitapçığa, UUID yetkili bir atamaya gider. Statik sayfanın açılması erişim hakkı vermez.

Üniversite ve NAEC JSON dosyaları korunur. Tarayıcı yayımlanmış sürümü sorgular, ağ sorunu olduğunda paket verisine döner ve sonraki denemede tekrar sorgular. Profil ekranı ilk yükleme paketinden ayrıldı. Dil ve kayıt anahtarları V1 ile uyumludur. Dört aktif dil, gizli Rusça, yerel fontlar ve azaltılmış hareket desteği korunur.

## Hesap ve sınav verisi

- Oturum Supabase Auth ve PKCE ile çalışır. Saklanan oturumdan hesap alanı açılmadan kullanıcı Auth ile doğrulanır. Kimlik değişimlerinde eski isteklerin sonucu geçersiz kılınır. Misafir aktarımı kullanıcı seçimiyle yapılır. Sunucudaki mevcut değerler ve silme işaretleri korunur. Birleşebilen listeler tekilleştirilir. Çakışmalar ve özgün misafir kayıtları cihazda kalır. Aynı tarayıcıda aktarım sahibi işaretlenir.
- study_state kişisel çalışmadır. [RLS](https://supabase.com/docs/guides/database/postgres/row-level-security) kullanıcının kendi kayıtlarını sınırlar. Yönetici doğrulanmış e-posta ve özel izin tablosuyla belirlenir. Kullanıcı tarafından düzenlenebilen profil rolleri belirlemez.
- Geçmiş sınav ve öğretmen arşivi kişisel denemedir. PDF gereken süreli akışlarda kitapçık ve ilk kullanılabilir sayfa hazır olunca başlatma açılır. Süre dolunca yanıt değişikliği kilitlenir. Cihaz saatine dayanan çalışmalar yetkili puan sayılmaz.
- Atanan sınavlar için private.ips_teachers ve private.ips_assignments yalnızca güvenilir veritabanı yönetiminden doldurulur. Her atama tek öğrenci ve öğretmene aittir. Sorular prompt ve options, cevap anahtarı sıfır tabanlı seçenek indisleri içerir. Öğretmen oluşturma ekranı eklenmedi. ips_exam RPC çağrısında auth.uid(), satır kilidi, sunucu saati, sürüm ve işlem kimliği kontrol edilir. Anahtar istemciye dönmez. Süre dolduğunda ilk sunucu çağrısı mevcut kayıtları puanlar. Arka planda çalışan bir kapatma işi yoktur.
- IndexedDB kuyruğu sahip ve oturum bazında en yeni yanıtı tutar. Eski istek onayı yeni değişikliği silemez. Bağlantı gelince yanıt tekrar denenir. Geç veya çakışan yanıt yerelde kalır, gönderilemediği belirtilir. Bağlantı kesilince süre uzamaz. Tarayıcı verisi temizlenirse henüz eşitlenmemiş kayıtlar kurtarılamaz.

## Güvenlik sınırları

scripts/policy.mjs derleme sonrasında her HTML belgesinin başına ayrı SHA-256 betik özetleriyle [meta CSP](https://www.w3.org/TR/CSP3/#meta-element) ekler. Dış betikler ve PDF worker aynı kökenden gelir. Bağlantılar seçili Supabase uç noktasına ve siteye sınırlıdır. Eski stiller için yalnız style-src satır içi stillere izin verir. frame-src ve object-src kapalıdır. frame-ancestors, HTTP başlıkları ve başka sitelerin IPS’yi çerçeveye almasını engelleme garantisi yoktur. HTML sonradan değiştirilirse özetleri yeniden üretin.

PDF.js 6.5.438 ve worker yereldir. Betik değerlendirme, XFA ve Wasm kapalıdır. naec-paper yalnızca naec.ge ve www.naec.ge altında HTTPS /uploads/postData/ PDF yollarını kabul eder. Yönlendirme, MIME, %PDF- imzası, 32 MiB sınırı ve 20 saniye zaman aşımı denetlenir. Kaynak IP başına dakika başına 60 istek sınırı işlev örneğiyle sınırlıdır. Ortak ağ ve çok örnekli dağıtım davranışı ayrıca ölçülmelidir.

Herkese açık PDF için Origin ve yayınlanabilir anahtar kontrol edilir. Bunlar kullanıcı kimliği kanıtı değildir. Authorization gönderilirse JWT Auth üzerinden doğrulanır. Üst kaynağa kimlik bilgisi aktarılmaz. İstemci RLS sorgularında service-role kullanmaz. Tarayıcı Supabase erişim belirteciyle çalışır. IPS için otomatik oturum çerezi kullanan bir sunucu yoktur.

## Yerel tekrar

1. Node 26 ile npm ci çalıştırın. Hazır ZIP’te out/ önizlemesi yalnızca Node ile açılabilir. Proje kökünde node scripts/static.cjs çalıştırıp http://127.0.0.1:4173/IormughanloPS/ adresine gidin.
2. Tam test için ayrı ../ips-v2-db klasöründe Supabase CLI 3.6.0 ve Docker ile ips-v2-db adlı yerel proje kullanıldı. API 56321, PostgreSQL 56322, Mailpit 56324. Site adresi http://127.0.0.1:4173 ve dönüş adresi /IormughanloPS/ olmalıdır. Sentetik testlerde e-posta onayı yerelde kapalıydı.
3. Boş test veritabanında sırayla supabase/study-state.sql, supabase/content-admin.sql ve supabase/migrations/202612150001_ips_exam.sql uygulayın. Mevcut kurulumda önceden uygulanmış şemaları tekrar çalıştırmayın. ips_value_limit eski satırları topluca değiştirmeden yeni yazımları denetler. Eski kayıtların uyumunu doğrulamadan kısıtı tüm tabloya uygulamayın.
4. .env.local için NEXT_PUBLIC_IPS_LOCAL_URL=http://127.0.0.1:56321 ve NEXT_PUBLIC_IPS_LOCAL_KEY değerine yerel yayınlanabilir anahtar gerekir. Yerel işlevin ortamına IPS_SITE_ORIGIN=http://127.0.0.1:4173 ve IPS_PUBLISHABLE_KEY verin. supabase/functions/naec-paper dizinini test projesine kopyalayın. supabase functions serve naec-paper --no-verify-jwt --env-file test.env ile çalıştırın. İşlev gerektiğinde kendi JWT doğrulamasını yapar. smtp, OAuth sırrı ve ayrıcalıklı anahtarlar istemciye girmez.
5. npm run build, npm test ve QA_REPORT içindeki ilgili testleri çalıştırın. Yerel anahtar değişirse yeniden derleyin. Yerel Supabase olmadan hesap ve uzak kitapçık hizmetleri çalışmaz.

## Yalnızca onaydan sonra yayın ve geri dönüş

1. Önce izole ortamda şema uyumunu, Google dönüşünü, e-posta teslimatını ve ağ geçidi başlıklarını doğrulayın. Önceki Pages dosyalarını, Edge sürümünü, ayarları ve veritabanını yedekleyin.
2. Onay sonrasında yalnızca eksik migration ve uyumlu işlev sürümünü uygulayın. Canlıda IPS_SITE_ORIGIN değeri https://jalilovi.github.io olmalıdır. Yetkili yayın derlemesinde NEXT_PUBLIC_IPS_RELEASE=yes ile npm run build çalıştırın. Bu değişken testte kullanılmaz. .nojekyll ve _next dahil out/ içeriğini Pages’e verin, kaynak dizinini veya yerel test ZIP’ini yayımlamayın.
3. Başlangıç, doğrudan bağlantı, hesap, kaynak, PDF ve teslim kontrolünde hata çıkarsa önceki statik çıktıya ve uyumlu Edge sürümüne dönün. V1 kaynak referansı backup/v1-before-v2 dalında c8d6a7c. Yeni atama yazımlarını durdurun ve kullanıcı verisini koruyun. Gerekirse yeni RPC iznini kısıtlayın. Şema geri alımını yedek ve yazım farklarını inceleyerek ayrı yürütün. Canlı tabloları silmeyin.
