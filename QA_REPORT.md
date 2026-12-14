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
