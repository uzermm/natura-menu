# Organizasyonlar — teklif, kapora ve adisyon

## Kullanım

- Yönetici ve kasiyer menüsünde **Organizasyonlar** bulunur. Masalar ana ekranı en yakın üç teklif / kesinleşmiş rezervasyonu özetler.
- Aylık takvim sağdadır; mobilde listenin üzerine gelir. Güne basınca o günün kayıtları listelenir. Bugün düğmesi içinde bulunulan güne döner.
- Müşteri adı, telefon, etkinlik türü, tarih/saat ve çocuk/yetişkin sayıları girilir. Aynı gün içinde biten etkinlikler desteklenir; gece yarısını aşan etkinlik bu sürümde desteklenmez.
- Servis ücreti, menüden seçilen ürün/varyantlar veya özel paket/hizmet kalemleri teklifi oluşturur. Kişi sayısı ile paket adedi ayrı alanlardır; örneğin 10 çocuk menüsü için miktar 10 girilir.
- Yönetici Fiyat Şablonları ekranında kişi aralıkları ve servis bedelini tanımlar. Aralıklar toplam katılımcı, çocuk veya yetişkin sayısına dayanabilir. Eksik aralık sıfır tutar sayılmaz. Şablon seçildikten sonra Ücreti Uygula düğmesi bedeli kopyalar. Kişi sayısı değişince yeniden uygulanmalıdır.
- Menü ve fiyat şablonlarındaki değişiklikler kaydedilmiş teklifleri değiştirmez.
- Ek tüketimler, müşterinin getirecekleri ve organizasyon notları ayrı tutulur. Teklif, gerçek satış veya tahsilat değildir.
- Kesinleşmiş / teklif verilmiş organizasyonlarla saat çakışmaları uyarılır. Çakışma kapasite kararı gerektirebileceğinden kaydı tamamen engellemez.

## Yetkiler ve güvenlik

- Yönetici kayıtları, indirimleri, durumları ve fiyat şablonlarını yönetir.
- Kasiyer taslak hazırlar ve teklif verildi durumuna geçirir. İndirim, rezervasyonu kesinleştirme ve verilmiş teklifleri değiştirme yalnız yöneticidedir. Kasiyer bu kayıtları okuyabilir.
- Garson, mutfak, AI Manager ve yalnız online roller API erişimi dahil organizasyonlara erişemez. Müşteri menüsüne eklenmez.
- Değiştirme isteklerinde mevcut oturum ve aynı kaynak doğrulaması kullanılır. Yanıtlar no-store'dur. Form değerleri sunucuda doğrulanır; tutarlar kuruştur.
- UUID + sürüm kontrolü mükerrer gönderimi ve eski formla güncel kaydın ezilmesini engeller. Her sürüm, işlemi yapan kullanıcı kimliği ve zamanla aynı veritabanında kaydedilir. Bu sürümde geçmiş görüntüleme / geri alma arayüzü yoktur.

## Depolama ve dağıtım

- Mevcut `natura.sqlite` içinde yalnız ek tablolar: `organizations`, `organization_history`, `organization_pricing`. Mevcut ürünler değiştirilmez; adisyonlara yalnız opsiyonel organization_id bağlantısı eklenir. Finans bağlantısı organization_quote_lines, organization_deposits ve organization_financial_requests tablolarını kullanır. Yeni bağımlılık veya servis yoktur.
- İlk başlatmada, yeni finans şeması kurulmadan önce dosya tabanlı SQLite veritabanının VACUUM INTO ile tutarlı yedeği mevcut veri alanındaki backups klasörüne alınır. Yedek başarısızsa şema kurulumu durur. Ardından tekrar çalıştırılabilir tablo kurulumu yapılır. Yeni tablolar mevcut volume yedeğine dahildir; ayrı müşteri veri kopyası tutulmaz.
- Listeleme seçilen ayla sınırlı ve 1.000 kayıt üst sınırına sahiptir. Yaklaşan kısa liste indeksli tarih sorgusuyla en fazla üç kayıt alır. Yeni sürekli sorgulama veya zamanlayıcı yoktur. Üstteki yenile düğmesi görünür ajandayı günceller.
- Organizasyon ekranı ayrı istemci paketi olarak gerektiğinde yüklenir.

## Kapora ve adisyon

- Önce yönetici organizasyonu kesinleştirir. Yönetici veya kasiyer, kayıt detayının altındaki Kapora ve Adisyon bölümünden nakit/kart kapora alabilir veya ödeme almadan adisyon oluşturabilir.
- İlk kapora aynı işlem içinde tek adisyon, kabul edilmiş teklifin fiyat kalemleri ve gerçek POS ödemesini oluşturur. Teklif indirimi adisyona bir kez uygulanır. Kapora indirim değildir.
- Kapora alındığı gün tahsilat/kasaya yansır. Satış raporu yalnız adisyon kapandığında satışı sayar. Etkinlik günü kapora yeniden tahsil edilmez veya kopyalanmaz.
- Kaydedilmiş menü fiyatları aynen kullanılır. Ek tüketimler Adisyonu Aç düğmesiyle mevcut POS ekranından eklenir; kalan ödeme ve yazdırma aynı ekrandadır.
- Adisyon bağlandıktan sonra teklif ve temel kalemler korunur. Ek tüketimlerin adedi normal POS yetkileriyle değiştirilebilir. Organizasyon hesabı başka masaya birleştirilemez; adı veya teklif indirimi değiştirilemez.
- Ağ sonucu belirsiz kapora tarayıcıda kullanıcı ve organizasyona özel işlem kimliğiyle korunur. Yeni tahsilat yerine aynı işlem tekrar sorgulanır/tamamlanır. Sunucu mükerrer anahtarı ikinci kez uygulamaz. Farklı içerikle aynı anahtar reddedilir.
- Kapora türü düzeltmeleri aynı avans zincirinde izlenir. Açık adisyonda kapora iadesi tahsilatı geri alır, gelecekteki satış fiyatını indirmez. Kapanmış satışta iade mevcut satış iadesi kurallarına tabidir.
- Adisyon kapatılınca organizasyon Tamamlandı olur. Yönetici geçerli gün içinde yeniden açarsa organizasyon Kesinleşti durumuna döner.
- Gün sonu eski kayıtları temizleyen eski API kullanılsa dahi organizasyonla bağlı adisyon ve ödemeler korunur.
- Adisyon bağlanmış organizasyonun tarihi/fiyatı veya iptali formdan değiştirilemez; önce finansal durum çözülmelidir. Otomatik hatırlatma bu sürümde yoktur.

## Doğrulama

`tests/organizations.test.ts`: hesaplama, tarih / tutar sınırları, kişi baremleri, kalıcı teklif fiyatı, çakışma, sürüm kontrolü, kasiyer sınırları.

`tests/e2e/organizations.spec.ts`: gerçek API ve tarayıcıda teklif kaydı, yenileme, mobil / masaüstü taşma ve rol sınırları. Tarayıcı test sunucusu geçici veritabanı kullanır.
