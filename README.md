# school-prep-hub

## Yerelde çalıştırma
Proje klasöründe: `npx serve .` ve çıkan adresi aç. Dosyaya çift tıklayarak açma çalışmaz.

## Veri
- data/programs.json, universities.json: NAEC 2026 başvuru rehberi (ana kayıt). 760 program, 80'i Gürcüce hazırlık programı.
- data/program-names.json ve programs.json: alan adları ve hazırlık programları için editoryal çeviri taslakları. Tam ad çevirisi bulunmayan programların Gürcüce adı gösterilir.
- data/categories.json: alan etiketleri ve çok dilli arama anahtar kelimeleri.
- data/subjects.json, topics.json: ders, maksimum puan, süre ve 2026 sınav programı başlıkları (sadece Gürcüce).
- data/sources.json: kaynak takibi (yıl, yayıncı, ders, belge türü, dil, durum). Araştırma dosyasındaki resmî bağlantılar ilgili kayıtlara eklendi. PDF'ler pakette yer almaz.
- Program ve üniversite kayıtları ek araştırma verisiyle kimlik üzerinden karşılaştırıldı. Eğitim dili çelişen dört programda arşivdeki değer gösterilir ve rehberden kontrol edilmesi istenir.

## Hazırlık kataloğu

- NAEC verileri `data/naec/` altındaki beş dosyadan yüklenir. Yeni sınavlar arşiv dosyasına, belgeleri aynı dosyadaki `assets` dizisine eklenir. Sınav kimliği benzersiz olmalı, varsa kitapçık ve puanlama kimlikleri ilgili belgeye bağlanmalıdır.
- Her sınav kaydının tarayıcıda kaydedilen bir cevap kâğıdı vardır. Otomatik PDF puanlaması için soru referansları ve quiz tanımı da eklenir. PDF alıştırmaları yalnızca puanlaması kodlanmış soruları kapsar.
- Yeni bir hazırlık programı eklemek için `src/services/practiceData.js` içindeki katalog kayıtlarına programın kimliğini ve veri dosyalarını ekleyin.
- Ayrıntılı sınav programlarının konu kimlikleri NAEC veri paketine aittir. Mevcut Dersler sayfası kendi ilerleme kimliklerini kullanır. Quiz cevapları ve cevap kâğıtları bu tarayıcıda saklanır.
- `verified-exam-keys.json` dosyası, sonradan resmî belgeye göre kontrol edilen cevapları sınav kayıtlarına bağlar. `question-translations.json` özgün IPS sorularının çevirilerini soru kimliğiyle tutar. Kitapçık görüntüleyicisi resmî PDF’yi kullanır ve cihazdan yerel bir PDF seçilmesine izin verir.

## Üniversite araması
- universities.json içinde her üniversitenin `website` ve `aliases` alanı var. Kısaltmalar (gtu, tsu, tsmu...) rehberdeki resmî internet adreslerinden türetildi (durum: source-checked). İngilizce adlar taslaktır (draft), sadece TSU adı tsu.ge belgeleriyle doğrulandı.
- Kontrol edilmemiş alias kısa sorgularda kullanılmaz.

## Notlar
- İlerleme (konu işaretleri) sadece o tarayıcının localStorage'ında durur; veri silinirse sıfırlanır, cihazlar arası eşitleme yok.
- Rusça kodda hazır, menüde gizli (src/i18n/i18n.js içinde MENU_LANGS).
- Kontenjan, ücret ve eşikler her yıl değişir; her yıl yeni rehberle veriyi yenile.
