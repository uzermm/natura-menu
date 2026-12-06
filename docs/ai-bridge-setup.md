# NaturApp AI Bridge — ilk bağlantı

Bu sürüm yalnız SQLite verilerinden Google E-Tablolar’a aktarır. `MANAGEMENT_COMMANDS` okunmaz; Google hücresi değişikliği POS, fiyat veya sipariş aksiyonu oluşturmaz. Yeni servis, yeni volume veya ücretli API gerekmez. Varsayılan olarak kapalıdır.

## 1. Google Cloud

1. https://console.cloud.google.com/ adresinde kendi Google hesabınızla giriş yapın.
2. Üstte proje seçimi → Yeni proje → **NaturApp AI Bridge** oluşturun. Kuruluş hesabı gerekmiyor. Bu kurulum için faturalandırma hesabı bağlamayın veya ücretli hizmet açmayın.
3. **API'ler ve Hizmetler → Kitaplık** içinde **Google Sheets API** arayın ve **Etkinleştir** düğmesine basın. Drive API bu sunucu aktarımı için gerekli değil.
4. **IAM ve Yönetici → Hizmet hesapları → Hizmet hesabı oluştur**. İsim: `naturapp-ai-bridge`. Proje rolü/yönetici rolü vermeden tamamlayın; alan genelinde yetki vermeyin.
5. Oluşan hizmet hesabının e-posta adresini kopyalayın.
6. https://docs.google.com/spreadsheets/d/16XrcLHNvdFwTIrAvMneqhyLXBxwUMM1kwrbIFqeXSBw/edit → **Paylaş** → bu e-postayı ekleyin → **Düzenleyici**. Genel erişim **Kısıtlı** kalmalı.
7. Google Cloud'da hizmet hesabını açın → **Anahtarlar → Anahtar ekle → Yeni anahtar oluştur → JSON**. Dosya bilgisayarınıza iner. **Dosyayı sohbete göndermeyin, Google tablosuna veya GitHub'a koymayın.**

## 2. Dokploy bağlantısı

Mevcut **natura** uygulamasının Environment alanına aşağıdakileri ekleyin; mevcut değişkenleri silmeyin. İlk doğrulama için `AI_BRIDGE_ENABLED=0` kalabilir.

```ini
AI_BRIDGE_ENABLED=0
AI_BRIDGE_SPREADSHEET_ID=16XrcLHNvdFwTIrAvMneqhyLXBxwUMM1kwrbIFqeXSBw
AI_BRIDGE_GOOGLE_CREDENTIALS_BASE64=BURAYA_YERELDE_HAZIRLANAN_DEGER
```

JSON dosyasını güvenli, tek satırlık ayara dönüştürmek için kendi Windows bilgisayarınızda PowerShell açın. Aşağıda `DOSYA_YOLU` yerine indirilen JSON'un tam yolunu yazın. Komut anahtarı ekrana basmadan panoya kopyalar:

```powershell
[Convert]::ToBase64String([IO.File]::ReadAllBytes('DOSYA_YOLU')) | Set-Clipboard
```

Panodaki değeri yalnız **Dokploy Environment** içindeki ilgili değişkene yapıştırın. Base64 şifreleme değildir; anahtarın kendisi kadar gizlidir. İşlem sonunda panoyu temizleyin:

```powershell
Set-Clipboard -Value ''
```

Dokploy ortam değişkenleri için yönetim erişimini sınırlandırın. Bu değişkeni ekran görüntüsüne veya loga koymayın. Tercih edilen alternatif: JSON'u Docker secret/read-only dosya olarak `/run/secrets/naturapp-google.json` yoluna bağlayıp `AI_BRIDGE_GOOGLE_CREDENTIALS_FILE=/run/secrets/naturapp-google.json` kullanın; bu durumda BASE64 değişkenini eklemeyin. Konteynerin `node` kullanıcısı dosyayı okuyabilmeli. Anahtar uygulama yedeklerine dahil edilmez; ayrı güvenli saklayın.

## 3. Test ve açılış

1. Testleri geçen sürümü mevcut GitHub deposundan dağıtın. Anahtar/etkinlik ayarı olmadan aktarım başlamaz.
2. Google paylaşımını ve anahtarı girdikten sonra `AI_BRIDGE_ENABLED=1` yapın, kaydedin ve mevcut **natura** uygulamasını yeniden dağıtın. İlk otomatik deneme yaklaşık 15 saniye sonra yapılır.
3. NaturApp yönetici hesabı → **Ayarlar → Sistem → NaturApp AI Bridge**. **Şimdi senkronize et** düğmesiyle de deneyebilirsiniz. İşlem sürüyorsa bitmesini bekleyin; üst yenileme düğmesi durum bilgisini günceller.
4. `DATA_STATUS` içinde dört veri sekmesinin `READY` veya gerçek kayıt yoksa `NO_RECORDS` olduğunu, aynı `export_batch_id` taşıdığını kontrol edin. `last_success_at` başarılı verinin üretildiği zamandır; canlı satış tarihi değildir.
5. `MENU` ürün adet/fiyatlarını panelle, `PRODUCT_SALES` içindeki bilinen bir kapalı adisyon gününü kayıtlarla karşılaştırın. Her fiyat TRY'dır; kuruşlar 100'e bölünür. Tarihler İstanbul günüdür.
6. Yönetim sohbetine dosyayı tekrar açtırın; `DATA_STATUS` ve `MENU` başlıklarını okutun. Sonra analizlere başlayabilirsiniz.

Google 403: API etkinliği ve hizmet hesabıyla Düzenleyici paylaşımını kontrol edin. 404: dosya kimliği ve aynı paylaşımı kontrol edin. Özel hatalar yönetim panelinde güvenli metinle görünür. Ağ kesilirse son başarılı görünür veri korunur, 5 dakika sonra tekrar denenir. `DATA_STATUS` zamanını kontrol etmeden eski veriye göre karar vermeyin.

Kapatma: `AI_BRIDGE_ENABLED=0` → yeniden dağıt. POS ve online siparişler çalışmaya devam eder. Eski Sheets dosyasını/volume'u silmeyin.

## Veri anlamları ve sınırlar

- İlk kaynak okumasında **veritabanında mevcut tüm geçmiş**, tarih filtresi olmadan taranır. Daha önce silinmiş veya hiç alınmamış kayıtlar geri getirilemez.
- Kafe: yalnız kapanmış, başka adisyona birleştirilmemiş adisyonların iptal edilmemiş ürünleri. Tarih adisyonun kapanış günüdür. Kanal `CAFE_TABLE`, `CAFE_COUNTER`, `CAFE_TAKEAWAY`.
- Online: yalnız teslim edilmiş, test olmayan mevcut siparişler. Tarih sipariş oluşum günüdür. Kanal `ONLINE:<hesap kimliği>:<mağaza kimliği>`. Bunlar müşteri kimlikleri değildir. Sipariş kimliği ve kişisel notlar tabloya aktarılmaz.
- Kafe ürün fiyatı, satış anındaki satır fiyatıdır; güncel menü fiyatıyla geçmiş hesaplanmaz.
- Çok ürünlü adisyon indirimi kuruşa kadar oransal dağıtılır; `DISCOUNT_PROPORTIONAL` olarak belirtilir. Doğrudan ürün bazlı indirim uygulandığı iddia edilmez.
- İade dağılımı kesin biliniyorsa ürün bazında yazılır; dağıtılmamış iade varsa `refund_try` ve `net_sales_try` **boş** kalır. `quantity` satıştaki brüt adettir; iade edilmiş adet tahmin edilmez.
- Online normalize geçmişte ürün ID'si ve kesin ürün bazlı indirim/iade/net tutar bulunmuyor. Bu alanlar boş ve `ONLINE_PRODUCT_ID_AND_NET_UNAVAILABLE` işaretlidir. Ek ürün bedeli varsa temel ürün brüt tutarı da eksiksiz tutarmış gibi gösterilmez. İsim benzerliğinden kafe ürün kimliği uydurulmaz.
- Sıfır kesin sıfırdır; boş hücre bilinmeyendir. Bilinmeyen içeren grup toplamı da bilinmeyen kalır. Satış ve tahsilat birbirine karıştırılmaz; cari tahsilatlar ürün satışına tekrar eklenmez.
- `record_key` tarih, ürün, kanal, varyant ve kalite durumuna göre belirlenir. Aynı kayıt tekrar senkronize edilince miktar artırılmaz. Kaynak sipariş/adisyon bazlı anlık ürün gerçekleri `DATA_DIR/ai-bridge.sqlite` içinde tutulur; kaynakta yaş nedeniyle temizlenen geçmiş sonraki aktarımlarda kaybolmaz. Mevcut adisyon yeniden açılırsa arşivdeki eski kapalı satış geri çekilir.
- Arşiv birleşik yedeğe dahil edilir. Veri kaynağında artık bulunmayan eski kayıtların sonradan değişip değişmediğini arşiv tek başına bilemez.
- Varyant ID'si ürün ID + varyant adından türetilir; varyant yeniden adlandırılınca türetilmiş ID değişir.
- Menü fotoğrafları yüklenmez; mevcut herkese açık ürün görsel bağlantısı kullanılır. Müşteri adı, adres, telefon, cari isimleri ve personel bilgisi aktarılmaz.
- Gizli `_AI_STAGE_*` sekmeleri aktarım tamponudur. Asıl sekmeler ve başarı bilgisi tüm yükleme tamamlandıktan sonra tek atomik Google isteğiyle değiştirilir. Bu sekmeler güvenlik sınırı değildir; aynı anonim veri içerir.
- `MANAGEMENT_COMMANDS` ve `COMMAND_RESULTS` bu sürümde yalnız hazırlık başlıklarıdır; hiç okunmaz/uygulanmaz.
- Ürün maliyetleri mevcut değilse menü analizleri kârlılık değil satış/popülerlik analizidir.

## Teknik işletim

Native worker thread her senkronizasyonda kısa süreli çalışır; kaynak SQLite dosyaları read-only açılır ve ağ çağrılarından önce kapanır. İşlem durumu ve 10 dakikalık yenilenen lease ayrı bridge veritabanındadır. Manuel ve otomatik tekrarlar ortak kilidi paylaşır. Varsayılan 5 dakika; hata durumunda döngü durmaz. Aynı cihazdaki tarayıcı/sekme sayısı aktarım sayısını artırmaz.

Google kimlik doğrulaması resmi `google-auth-library` ile yapılır. Kaynak bağlantı şifreleri çözülmez, Google'a gönderilmez. Worker ve kütüphane standalone Docker çıktısıyla birlikte paketlenir. Sheets hücrelerine yalnız açıkça türlenmiş değerler yazılır; metin formül olarak değerlendirilmez. Geriye veri yazma API'si yoktur.

Google Sheets API ek ücret istemez: https://developers.google.com/workspace/sheets/api/limits . Toplu istekler ve sınırlı yeniden denemeler kullanılır. Bu sürüm OpenAI API, MCP, Apps Script veya ücretli Google hizmeti kullanmaz.
