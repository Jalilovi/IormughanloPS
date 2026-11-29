# Iormughanlo Public School — Üniversite Hazırlık Platformu (Faz 4)

Iormughanlo Public School öğrencileri için ücretsiz üniversite programı arama ve sınav hazırlık platformu. Uygulama HTML, CSS ve JavaScript ile hazırlanmıştır; sunucu veya derleme adımı gerektirmez.

## Özellikler

- Üniversite programları: 2026 NAEC başvuru rehberinden 760 program ve 56 üniversite kaydı.
- Program arama ve filtreleme: Program adına, üniversite adına ve doğrulanmış üniversite kısaltmalarına göre arama; çalışma alanı ve sınav dersine göre filtreleme.
- Program ayrıntıları: Gerekli sınavlar, katsayılar, asgari koşullar, kontenjan ve ücret bilgileri.
- Sınav dersleri ve konular: Derslerin puan ve süre bilgileriyle birlikte konu listeleri.
- Konu ilerlemesi: Çalışılan konular tarayıcıda işaretlenebilir. İlerleme yalnızca o tarayıcının localStorage alanında saklanır.
- Çoklu dil: İngilizce, Azerbaycanca, Gürcüce ve Türkçe arayüz.

## Yerelde çalıştırma

Proje klasöründe bir terminal açıp çalıştır:

npx serve .

Terminalde gösterilen yerel adresi tarayıcıda aç. index.html dosyasına çift tıklayarak açmak, verilerin yüklenmesi için yeterli olmayabilir.

## Proje yapısı

.
├── assets/       # Görseller, ikonlar veya proje varlıkları
├── css/          # Stil dosyaları
├── data/         # Üniversite, program, ders ve kaynak verileri
├── locales/      # Dil çevirileri
├── src/          # Uygulama, arama, yönlendirme ve arayüz kodu
├── index.html
└── README.md

## Veri ve kaynak durumu

- data/programs.json ve data/universities.json: 2026 NAEC başvuru rehberi kayıtları.
- data/program-names.json: Program adlarının çeviri verileri. Çevirilerin tamamı ana dili konuşan biri tarafından kontrol edilmiş değildir.
- data/categories.json: Alan adları ve arama anahtar kelimeleri.
- data/subjects.json ve data/topics.json: Sınav dersleri ve konu başlıkları.
- data/sources.json: Sınav belgeleri ve diğer kaynakların yıl, dil, tür ve işlenme durumunu takip eder.

data/sources.json içinde bazı geçmiş sınavlar ve cevap anahtarları işlenmeye hazır olarak kayıtlıdır. Ancak sitede henüz çalışan bir quiz veya soru bankası yoktur. Bazı belgelerin cevap anahtarı eksik, bazıları kısmi veya inceleme bekliyor durumundadır. Eksik cevaplar tahmin edilmemelidir.

PDF dosyaları şu anda siteye gömülü değildir. Kaynakların resmî bağlantıları ve yeniden yayımlama izinleri kontrol edilmeden sınav PDF'leri siteye eklenmemelidir.

## Henüz tamamlanmayanlar

- Soru bankası ve etkileşimli quiz
- Geçmiş sınavların site içinde çözülebilmesi
- Tüm dersler için doğrulanmış cevap anahtarları ve soru verileri
- Genel becerilerin sözel bölümü
- Burs ve finansman koşullarının güncel, resmî kaynaklarla sunulması
- Üniversite ve konu adlarının tüm dillerde ana dili konuşanlarca gözden geçirilmesi

## Önemli notlar

- Üniversite adları ve kısaltmaları için kullanılan kaynak veya doğrulama durumu üniversite verilerinde belirtilir. Taslak çeviriler resmî ad olarak değerlendirilmemelidir.
- Kontenjanlar, ücretler, sınav koşulları ve burs bilgileri yıldan yıla değişebilir. Güncel kararlar için ilgili resmî kaynak kontrol edilmelidir.
- İlerleme cihazlar arasında eşitlenmez; tarayıcı verileri silinirse kaybolabilir.
- Rusça çeviri dosyası projede bulunsa da dil seçicisinde sunulmayabilir.

## GitHub Pages

Uygulama statik dosyalardan oluşur. GitHub Pages kullanırken index.html dosyasının yayınlanan dalın kök dizininde bulunması gerekir. Depo görünürlüğü veya Pages ayarı değişirse yayın geçici olarak kapanabilir.
