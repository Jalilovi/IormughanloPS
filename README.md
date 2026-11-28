# school-prep-hub (Faz 2 - gerçek NAEC verisi)

## Yerelde çalıştırma
Proje klasöründe terminalde:

    npx serve .

Tarayıcıda yazılan adresi aç. Dosyaya çift tıklayarak açma çalışmaz.

## Veri kaynakları (hepsi resmî NAEC belgeleri)
- data/programs.json, universities.json: NAEC 2026 rehberi (ikincil kayıt), sadece lisans programları.
  Kontenjan, ücret ve eşikler her yıl değişir. Her yıl yeni rehberle güncellenmeli.
- data/topics.json: 2026 sınav programları (tarih, matematik, yurttaşlık, Gürcü dili ve edebiyatı).
- Sanat programı ve diğer dersler (fizik, kimya, biyoloji, coğrafya, edebiyat) için konu listesi henüz eklenmedi.

## Notlar
- Konu başlıkları sadece Gürcüce (resmî metin). Çeviriler ana dili konuşan biri tarafından kontrol edilmeden eklenmemeli.
- Rusça kodda hazır, menüde gizli (src/i18n/i18n.js içindeki MENU_LANGS).
- Yaratıcı tur isteyen 21 programın sınav satırları ayrıştırılmadı, kartta "rehbere bak" notu çıkıyor.
