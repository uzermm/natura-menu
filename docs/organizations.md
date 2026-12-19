# Organizasyonlar — ajanda, teklif ve adisyon

## Kullanım

- Yönetici ve kasiyer menüsünde Organizasyonlar bulunur. Masalar ana ekranı en yakın üç teklif / kesinleşmiş rezervasyonu özetler. Telefon ve mali ayrıntılar Masalar önizlemesine gönderilmez.
- Aylık takvim sağdadır; mobilde listenin üzerine gelir. Güne basınca o günün kayıtları listelenir. Bugün düğmesi içinde bulunulan güne döner.
- Müşteri adı, telefon, etkinlik türü, tarih/saat ve çocuk/yetişkin sayıları girilir. Başlık / organizasyon adı, müşterinin getirecekleri, fiyat şablonları, durum seçimi, ekstra tüketim ve indirim alanları formdan kaldırılmıştır. Yönetici kayıtları otomatik kesinleşir; kasiyer teklif oluşturur. Yönetici bir teklifi kaydederek kesinleştirir. Serbest bilgiler Organizasyon Notları alanına yazılabilir.
- Servis ücreti, menüden seçilen ürün/varyantlar veya özel paket/hizmet kalemleri teklifi oluşturur. Kişi sayısı ile paket adedi ayrı alanlardır.
- Sayısal alanlar, sıfır değer için boş başlar; silindiğinde sıfır geri yazılmaz. Metin halinde düzenlenir, hesaplama için sayıya çevrilir. Boş kişi/tutar sıfır sayılır; paket adedi boş bırakılamaz. Sunucuda tarih, kişi, adet, tutar ve indirim doğrulaması sürer.
- Kaydedilmiş tekliflerin fiyatları menü değişince değişmez. Ek tüketimler ve organizasyon notları ayrı tutulur. Teklif, gerçek satış veya tahsilat değildir.
- Kesinleşmiş / teklif verilmiş organizasyonlarla saat çakışmaları uyarılır. Kapasite kararı gerektirebileceğinden kayıt tamamen engellenmez.

## Adisyon

- Önce yönetici organizasyonu kesinleştirir. Yönetici veya kasiyer kayıt detayının altındaki Adisyon bölümünden ödeme almadan bağlı adisyon oluşturabilir.
- Tek bir adisyon oluşturulur; teklif kalemleri ve teklif indirimi bir kez aktarılır. Yeni kapora kaydı ve kapora arayüzü kaldırılmıştır. Ödemeler normal adisyon ekranından alınır.
- Kaydedilmiş ürün/varyant fiyatları aynen kullanılır. Ek tüketimler Adisyonu Aç düğmesiyle mevcut POS ekranından eklenir; ödeme ve yazdırma aynı ekrandadır.
- Adisyon bağlandıktan sonra teklif ve temel kalemler korunur. Ek tüketimlerin adedi normal POS yetkileriyle değiştirilebilir. Organizasyon hesabı başka masaya birleştirilemez; adı veya teklif indirimi değiştirilemez.
- Adisyon kapatılınca organizasyon Tamamlandı olur. Yönetici geçerli gün içinde yeniden açarsa Kesinleşti durumuna döner.
- Mevcut kapora kayıtları, ödeme düzeltmeleri ve adisyon bağlantıları silinmez. Eski bir istemci yalnız önceden tamamlanmış aynı işlem kimliğini tekrar okursa önceki sonuç döner; yeni kapora isteği HTTP 410 ile reddedilir. Geçmiş ödemeler mevcut POS kurallarıyla izlenir.
- Fiyat şablonları için eski kayıtlar korunur; şablon değiştirme API'si kapalıdır. Gün sonu eski kayıtları temizleyen eski API kullanılsa dahi organizasyona bağlı adisyon ve ödemeler korunur.

## Yetkiler ve depolama

- Yönetici kayıtları yönetir; durumlar otomatik ilerler. Yeni tekliflere indirim eklenmez, geçmiş kayıtların indirimleri korunur. Kasiyer taslak hazırlar ve teklif verir; kesinleştirme ve verilmiş teklifi değiştirme yöneticiye aittir.
- Garson, mutfak, AI Manager ve yalnız online roller organizasyonlara API erişimi dahil erişemez. Müşteri menüsünde gösterilmez.
- Oturum, aynı kaynak ve sürüm kontrolleri korunur. UUID ve sürüm kontrolü mükerrer işlemi / eski formla güncel kaydı ezmeyi engeller. Her kayıt sürümü, işlemi yapan kimlik ve zamanla tutulur.
- Mevcut natura.sqlite içindeki organizasyon tabloları ve isteğe bağlı adisyon bağlantısı kullanılır. Kaldırılan alanların geçmiş verileri için yıkıcı şema değişikliği yapılmaz. Yeni servis veya bağımlılık yoktur.
- İlk finans şeması kurulmadan önce dosya tabanlı SQLite'ın tutarlı yedeği backups klasörüne alınır; başarısızsa şema kurulumu durur. Bu sürüm mevcut şemayı veya finans kayıtlarını silmez.
- Liste seçilen ayla sınırlı ve 1.000 kayıt üst sınırına sahiptir. Yaklaşan liste indeksli sorguyla en fazla üç kayıt alır. Yeni zamanlayıcı / sürekli sorgulama yoktur. Üst yenile düğmesi görünür ajandayı yeniler.
- Organizasyon ekranı yalnız açıldığında yüklenir. Otomatik hatırlatma ve geçmişi geri alma arayüzü yoktur.

## Doğrulama

- tests/organizations.test.ts: hesaplama, tarih / tutar sınırları, korunmuş fiyatlar ve sürüm kontrolü.
- tests/organization-finance.test.ts: adisyon ve tarihsel ödeme tutarlılığı; yeni kaporanın reddi; mükerrer kaydın önlenmesi; migration yedeği.
- tests/e2e/organizations.spec.ts: kaldırılan alanların yokluğu, boşaltılabilir sayı alanları, kaydetme / yenileme, mobil taşma, adisyon ve rol sınırları. Geçici test veritabanı kullanılır.