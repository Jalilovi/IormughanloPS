# school-prep-hub (Faz 4.5)

## Yerelde çalıştırma
Proje klasöründe: `npx serve .` ve çıkan adresi aç. Dosyaya çift tıklayarak açma çalışmaz.

## Veri
- data/programs.json, universities.json: NAEC 2026 başvuru rehberi (ana kayıt). 760 program, 80'i Gürcüce hazırlık programı.
- data/program-names.json ve programs.json: alan adları ve hazırlık programları için editoryal çeviri taslakları. Tam ad çevirisi bulunmayan programların Gürcüce adı gösterilir.
- data/categories.json: alan etiketleri ve çok dilli arama anahtar kelimeleri.
- data/subjects.json, topics.json: ders, maksimum puan, süre ve 2026 sınav programı başlıkları (sadece Gürcüce).
- data/sources.json: kaynak takibi (yıl, yayıncı, ders, belge türü, dil, durum). Araştırma dosyasındaki resmî bağlantılar ilgili kayıtlara eklendi. PDF'ler pakette yer almaz.
- Program ve üniversite kayıtları ek araştırma verisiyle kimlik üzerinden karşılaştırıldı. Eğitim dili çelişen dört programda arşivdeki değer gösterilir ve rehberden kontrol edilmesi istenir.

## Üniversite araması
- universities.json içinde her üniversitenin `website` ve `aliases` alanı var. Kısaltmalar (gtu, tsu, tsmu...) rehberdeki resmî internet adreslerinden türetildi (durum: source-checked). İngilizce adlar taslaktır (draft), sadece TSU adı tsu.ge belgeleriyle doğrulandı.
- Kontrol edilmemiş alias kısa sorgularda kullanılmaz.

## Notlar
- İlerleme (konu işaretleri) sadece o tarayıcının localStorage'ında durur; veri silinirse sıfırlanır, cihazlar arası eşitleme yok.
- Rusça kodda hazır, menüde gizli (src/i18n/i18n.js içinde MENU_LANGS).
- Kontenjan, ücret ve eşikler her yıl değişir; her yıl yeni rehberle veriyi yenile.
- Henüz yok: soru bankası, quiz, geçmiş sınavlar, cevap anahtarları, burs şartları, yabancı dil ve genel beceriler sözel kısım konuları.
