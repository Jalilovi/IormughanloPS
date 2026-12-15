# Iormughanlo Public School · IPS V2

## Yerelde çalıştırma
Node 26 ile `npm ci`, `npm run build` ve `node scripts/static.cjs` çalıştırıp [yerel önizlemeyi](http://127.0.0.1:4173/IormughanloPS/) açın. Teslim ZIP’inde hazır `out/` varsa yalnızca son komut yeterli. Bu çıktı yerel test içindir. Kataloglar misafir olarak kullanılabilir. Hesap ve uzak PDF için [yerel Supabase ayarları](ARCHITECTURE.md) gerekir. [Test raporu](QA_REPORT.md) ve [kontrol noktaları](IPS-V2-PROGRESS.md) depodadır.

## Veri
- data/programs.json, universities.json: NAEC 2026 başvuru rehberi (ana kayıt). 680 derece programı. Hazırlık kayıtları katalog dışında.
- data/program-names.json ve programs.json: program adları için editoryal çeviri taslakları. Tam ad çevirisi bulunmayan programların Gürcüce adı gösterilir.
- data/categories.json: alan etiketleri ve çok dilli arama anahtar kelimeleri.
- data/subjects.json, topics.json: ders, maksimum puan, süre ve 2026 sınav programı başlıkları.
- data/sources.json: kaynak takibi (yıl, yayıncı, ders, belge türü, dil, durum). Araştırma dosyasındaki resmî bağlantılar ilgili kayıtlara eklendi. PDF'ler pakette yer almaz.
- Program ve üniversite kayıtları ek araştırma verisiyle kimlik üzerinden karşılaştırıldı. Eğitim dili çelişen dört programda arşivdeki değer gösterilir ve rehberden kontrol edilmesi istenir.

## Hazırlık kataloğu

- NAEC verileri `data/naec/` altındaki beş dosyadan yüklenir. Yeni sınavlar arşiv dosyasına, belgeleri aynı dosyadaki `assets` dizisine eklenir. Sınav kimliği benzersiz olmalı, varsa kitapçık ve puanlama kimlikleri ilgili belgeye bağlanmalıdır.
- Her sınav kaydının tarayıcıda kaydedilen bir cevap kâğıdı vardır. Otomatik PDF puanlaması için soru referansları ve quiz tanımı da eklenir. PDF alıştırmaları yalnızca puanlaması kodlanmış soruları kapsar.
- Yeni bir hazırlık programı eklemek için `src/services/practiceData.js` içindeki katalog kayıtlarına programın kimliğini ve veri dosyalarını ekleyin.
- Ayrıntılı sınav programlarının konu kimlikleri NAEC veri paketine aittir. Mevcut Dersler sayfası kendi ilerleme kimliklerini kullanır. Quiz cevapları ve cevap kâğıtları bu tarayıcıda saklanır.
- `verified-exam-keys.json` dosyası, sonradan resmî belgeye göre kontrol edilen cevapları sınav kayıtlarına bağlar. `question-translations.json` özgün IPS sorularının çevirilerini soru kimliğiyle tutar. PDF okuyucu belge seçimini ve sayfalar arasında gezinmeyi destekler. Cihazdan seçilen PDF tarayıcıda işlenir. Resmî NAEC PDF’leri `supabase/functions/naec-paper/index.ts` işlevinden geçirilir. Bir başka dağıtımda sitenin kökenini işlevde, işlev adresini `src/auth-config.js` dosyasında güncelleyin.

## Üniversite araması
- universities.json içinde her üniversitenin `website` ve `aliases` alanı var. Kısaltmalar (gtu, tsu, tsmu...) rehberdeki resmî internet adreslerinden türetildi (durum: source-checked). İngilizce adlar taslaktır (draft), sadece TSU adı tsu.ge belgeleriyle doğrulandı.
- Kontrol edilmemiş alias kısa sorgularda kullanılmaz.

## Hesap girişi ve eşitleme

Aşağıdaki sağlayıcı notları üretim içindir. Yerel kurulumda canlı proje ayarlarını kullanmayın.

1. Supabase projesi açıp SQL Editor'da `supabase/study-state.sql` dosyasını bir kez çalıştırın. Tabloya erişim, oturum açan kullanıcının kendi kayıtlarıyla sınırlıdır.
2. Authentication ayarlarında Site URL ve izinli yönlendirme adresi olarak `https://jalilovi.github.io/IormughanloPS/` adresini kullanın. Geliştirme adresini gerekiyorsa ayrıca ekleyin.
3. [IPS Education Google Auth Platform](https://console.cloud.google.com/auth/overview/create?project=tactile-sentry-516710-a0) formunda **Iormughanlo Public School** için kullanıcılara gösterilecek destek adresini seçin. Hedef kitleyi **External** yapın. **Clients → Create client → Web application** ekranında origin olarak `https://jalilovi.github.io`, yönlendirme adresi olarak `https://eqhnsfyxolsdekshjaew.supabase.co/auth/v1/callback` ekleyin. Client ID ve Client Secret değerlerini [Supabase Google sağlayıcısı](https://supabase.com/dashboard/project/eqhnsfyxolsdekshjaew/auth/providers) ekranına girip kaydedin. Test aşamasında **Audience** altında test kullanıcılarını ekleyin. Herkese açmadan önce Google'ın **Audience** ve **Verification Center** ekranlarında proje için gösterilen adımları tamamlayın.
4. Supabase'de Email sağlayıcısını açın. `emailMode: 'link'` varsayılan giriş bağlantısı şablonuyla çalışır. Bu gönderim proje ekibiyle ve proje genelinde saatte iki e-postayla sınırlıdır. Herkese kod göndermek için [özel SMTP yapılandırın](https://supabase.com/dashboard/project/eqhnsfyxolsdekshjaew/auth/smtp). “Confirm sign up” ve “Magic link or OTP” şablonlarına `{{ .Token }}` ekleyin, kod uzunluğunu 6 olarak bırakın ve `emailMode` değerini `code` yapın. Kullanıcı kodu IPS ekranına yazabilir.
5. Proje URL ve **publishable** key değerlerini `src/auth-config.js` dosyasına yazın. `googleEnabled: 'auto'` ayarı, Google sağlayıcısı Supabase'de etkinleştiğinde düğmeyi bir sonraki sayfa yüklemesinde açar. Service role anahtarını, Google istemci sırrını veya SMTP bilgilerini depoya koymayın.
6. Yayından sonra Google girişini ve e-posta kodunu ayrı ayrı deneyin. Bir test tamamlayıp konu işaretleyin ve aynı hesabı ikinci bir tarayıcıda açarak iki kaydın da geldiğini kontrol edin.

Misafir kayıtları bu tarayıcıda kalır. Oturum açınca aktarımı kullanıcı başlatabilir. Giriş yaptıktan sonraki denemeler, test sonuçları ve konu işaretleri hesaba kaydedilir.

Kurulum kaynakları [Google giriş](https://supabase.com/docs/guides/auth/social-login/auth-google), [e-posta kodu](https://supabase.com/docs/guides/auth/auth-email-passwordless) ve [satır düzeyinde erişim](https://supabase.com/docs/guides/database/postgres/row-level-security).

## İçerik yönetimi

Yeni bir Supabase projesinde [yönetim şemasını](supabase/content-admin.sql) SQL Editor üzerinden kurun. Yönetici olarak seçilen kişi önce IPS’de Google ile giriş yapmalı. Ardından aşağıdaki sorguda yer tutucuyu onaylanan e-posta adresiyle değiştirin. Sorgu yalnızca Supabase’in e-posta adresini doğruladığı hesabı ekler. Atama sonucunda bir kullanıcı kaydı dönmelidir.

```sql
insert into private.ips_admin_users (user_id, verified_email)
select id, lower(email) from auth.users
where lower(email) = lower('<onaylanan e-posta>')
  and email_confirmed_at is not null
  and deleted_at is null
on conflict (user_id) do update set verified_email = excluded.verified_email
returning user_id;
```

Yöneticiler `#/admin` sayfasında içerik dosyalarını düzenleyebilir. Taslaklar yöneticiye görünür. Yayımlanan sürümler, ziyaretçinin bir sonraki sayfa yüklemesinde kullanılır. Sayfa, Supabase’e ulaşılamazsa GitHub Pages’teki içeriği kullanır.

## Notlar
- Misafir ilerlemesi yalnızca kullanılan tarayıcıda tutulur.
- Rusça kodda hazır, menüde gizli (src/i18n/i18n.js içinde MENU_LANGS).
- Kontenjan, ücret ve eşikler her yıl değişir; her yıl yeni rehberle veriyi yenile.
