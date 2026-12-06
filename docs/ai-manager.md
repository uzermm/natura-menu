# NaturApp AI Manager V1

AI Manager, mevcut kullanıcı sistemi içinde **salt okunur** bir roldür. Ayrı servis, Google hesabı, MCP, OpenAI API veya ücretli altyapı kullanmaz. Google E-Tablolar köprüsünü etkinleştirmek gerekmez.

## Yönetici: hesap oluşturma

1. Mevcut yönetici hesabıyla NaturApp'e giriş yapın.
2. **Ayarlar → Kullanıcılar → Kullanıcı ekle**.
3. Ad: örneğin **İşletme Analizi**. Kullanıcı adı: örneğin **ai.manager**.
4. Rol: **AI Manager**. Aktif kutusu açık kalsın.
5. En az 8 karakterli şifre gerekir; başka yerde kullanmadığınız en az 12 karakterli bir şifre tercih edin. Şifreyi sohbet mesajına yazmayın.
6. Kaydedin. Başka bir kullanıcıyı bu role dönüştürürken yeni şifre belirlemek zorunludur.

AI Manager normal yönetim paneline erişemez; giriş sonrası `/ai-manager` sayfasına yönlendirilir. Ana adres: https://mutfak.beyoglumutfagi.com/ai-manager . Yönetici aynı adresi önizleme için açabilir. Kasiyer, garson ve mutfak rolü bu rapora erişemez.

## ChatGPT Work ile güvenli kullanım

1. İşletmeyi yöneten sohbeti açın; tarayıcı erişimi o sohbet/hesapta etkin olmalı.
2. Yukarıdaki adresi tarayıcıda açmasını isteyin.
3. Giriş gerektiğinde tarayıcı kontrolünü siz alın. Oluşturduğunuz **AI Manager** hesabıyla giriş yapın; ana yönetici hesabını kullanmayın.
4. Kontrolü geri verin. İlk olarak **Menü**, ardından **Ürün Satışları** ekranını okutun.
5. Analizden önce **Veri Kapsamı** ekranını inceletin. Satış kaynağını ve tarih aralığını her raporda belirtin.
6. İnceleme bittiğinde **Çıkış yap**. Erişimi tamamen kapatmak için yönetici olarak hesabı pasifleştirin/silin veya şifresini değiştirin. Sonraki isteklerde eski oturum yetki alamaz.

Normal yönetici oturumundan ayrı bir tarayıcı profili/oturumu kullanın. Aynı profilde açık bir yönetici oturumu varsa önce çıkın. AI Manager bildirime abone olamaz; bu rolle açılan tarayıcıda önceki cihaz bildirimleri kapatılır. Operasyon bilgisayarının kullandığı tarayıcı profilini bu nedenle paylaşmayın.

Tarayıcı araçlarının kullanılabilirliği ChatGPT hesabına ve sohbet ortamına bağlıdır; bu panel kendi başına ChatGPT'ye sürekli arka plan erişimi veya 24 saat çalışma vermez. Oturum sona ererse güvenli tarayıcı girişini tekrar yapın.

## V1 ekranları

- **Menü:** Aktif/pasif tüm ürünler, kategori tablosu, açıklamalar, menü/servis notları, liste fiyatları, varyantlar ve ürün görselleri. Türkçe arama, kategori filtresi; 25/50/100 satırlık sayfalama. Ürünler için düzenle/sil kontrolleri yoktur.
- **Ürün Satışları:** Tarih aralığı, kafe/online/ikisi filtresi, brüt adet ve tutar, indirim, iade, net satış ve hesaplama notları. Aynı ürün/varyant/kanal gruplanır; online ürün kimliği bilinmediğinde kafe ürünüyle isimden eşleştirilmez. Ayrı online mağazalar birbirine karıştırılmaz.
- **Günlük Ciro / Saatlik Ciro:** Tarih ve kanal bazında tutarlar; seçili dönem özeti. Saatlik görünüm her günün saatlerini ayrı gösterir, farklı günlerin aynı saati birbirine eklenmez.
- **Veri Kapsamı:** Saklanan geçmişin ilk/son tarihleri ve adetleri, kafe son işlem zamanı, online son başarılı senkronizasyon ve bağlantı durumu, rapor okuma zamanı.

Filtreler URL üzerinde taşınır; tüm rapor tabloları sunucuda HTML olarak oluşturulur. Sayfayı okumak ve GET formlarıyla filtrelemek için JavaScript zorunlu değildir. JavaScript yalnız oturum yenileme ve çıkış gibi hesap işlemlerini sağlar. En fazla 366 günlük aralık seçilebilir; daha uzun geçmiş ayrı dönemlerle incelenir. Büyük aralıklar 50.000 adisyon / 100.000 ürün satırı sınırını aşarsa eksik toplam vermek yerine aralığı daraltma mesajı gösterilir.

## Hesaplama ve kapsam

- Para birimi TRY'dır. API sayısal tutarları **kuruş** olarak verir; ekranda TL'ye çevrilir. `null` ekranda **Bilinmiyor** olur; sıfıra çevrilmez.
- Kafe satışları kapanmış, başka adisyona birleştirilmemiş adisyonların iptal edilmemiş ürünleridir. Satış tarihi/saatinin temeli kapanış zamanıdır; İstanbul saat dilimi kullanılır.
- Ürün adı/fiyatı satış anındaki kayıttan alınır. Bugünkü fiyat geçmişe uygulanmaz. Menü ekranı liste fiyatını gösterir; kampanya sonrası etkin fiyat yerine geçmez.
- Çok ürünlü adisyon indirimi kuruşa kadar oransal dağıtılır ve açıkça belirtilir. Ürün iadesi dağıtılamıyorsa ürün neti bilinmiyor kalır; adisyon iade toplamı biliniyorsa günlük raporda kullanılabilir.
- Sonradan yapılan iadeler ilgili satışın netini günceller. Bu ekran iadenin yapıldığı günün nakit hareketleri raporu değildir. Adetler brüt satış adedidir; iade adedi tahmin edilmez.
- Online yalnız teslim edilmiş, test olmayan mevcut kayıtlar dahildir; tarih sipariş oluşum zamanıdır. Sipariş toplamı ve bildirilen indirimlerden indirim sonrası tutar hesaplanır; komisyon sonrası hakediş değildir. İade bilgisi bulunmuyorsa iade sonrası online net **Bilinmiyor** kalır.
- Eski normalize online kayıtlarda ürün ID ve kesin ürün bazlı net tutar yoktur. Ek ürün bedelleri ana ürün tutarıyla ayrıştırılamıyorsa ürün brütü de bilinmiyor kalabilir. Günlük sipariş toplamı ile ana ürün satır toplamı aynı kapsamda olmayabilir.
- Açık masalar, tahsilatlar, cari ödemeler ve tekrar tahsil edilen eski borçlar yeni satış gibi eklenmez.
- Saklanan ilk ve son tarih aradaki bütün verilerin eksiksiz olduğunu kanıtlamaz. Önceden silinen kayıtlar geri getirilemez. Online geçmiş mevcut saklama nedeniyle yaklaşık 30 günle sınırlı olabilir. Rapor yeni geçmiş arşivi oluşturmaz.
- Ürün maliyeti olmadığı için kâr ve reçete maliyeti hesaplanmaz. Menü mühendisliği V1'de satış/popülerlik üzerinden yapılır.

## Güvenlik ve mevcut sisteme etkisi

- Rol haritasında `ai_manager` tutulur; mevcut çalışan kimlikleri ve şifre özetleri korunur. AI Manager temel çalışan kaydında da `ai_manager` rolündedir; rol haritası eksilse bile kasiyere dönüşmez. Eski uygulama sürümleri bu temel rolü tanımadığı için bu hesabın girişini reddeder. Eski online hesapları bu role dönüştürmek yerine ayrı yerel kullanıcı oluşturulur. Kullanıcı tablosuna elle rol yazılmamalıdır.
- Üretim başlangıcında eski rol şeması varsa, genişletmeden önce mevcut birleşik yedek mekanizmasıyla doğrulanmış yedek alınır. Yedek alınamazsa yeni rol geçişi kapatılır; mevcut POS çalışmaya devam eder. Yeni AI hesabı oluşturma isteği bu durumda güvenli hata verir. Geçiş yalnız çalışan/rol tablolarının rol kısıtlarını genişletir; işlem içinde atomiktir ve mevcut kimlik/şifreler korunur.
- AI Manager yalnız `/ai-manager` ve `/api/ai-manager` üzerinden anonim rapor okur. Normal POS/admin, finans, yedek, entegrasyon, ham online API, SSE, fiş ve bildirim işlemlerine erişmez. Giriş/çıkış/oturum yenileme hesap işlemleri istisnadır; işletme verisi değiştirmez.
- Kaynak sorguları müşteri adı, adres, telefon, cari isimleri, personel aktörü, serbest sipariş notu, ödeme referansı veya şifre alanlarını seçmez. Yanıtlarda gizleyip tarayıcıda saklama yapılmaz; bu bilgiler sunucudan gönderilmez. Google aktarımı veya üçüncü taraf veri gönderimi yoktur.
- Raporlar ayrı Node worker içinde, SQLite `readOnly` ve `query_only` bağlantılarından hazırlanır. Okuma işlemleri dışında iş sorgusu çalışmaz. Menü dışı işlemlere açık bir AI rol engeli vardır.
- Aynı anda yalnız bir rapor worker'ı; en fazla 8 bekleyen iş; 20 saniyelik süre sınırı ve 12 girişli/15 saniyelik anonim önbellek kullanılır. Her istekte önbellekten önce oturum/yetki kontrol edilir. Zamanlanmış rapor taraması veya ek online API isteği yoktur.
- Rapor sorguları parametrelidir; serbest SQL çalıştırma yolu yoktur. Filtreler doğrulanır. Kaynak/hata yanıtları dosya yollarını, gizli anahtarları veya ham servis hatalarını içermez.

V2 finans/borç, personel/vardiya, reçete/maliyet, stok/fire, organizasyon, takvim, kampanya ve onaylı AI talimatları **bu sürümde geliştirilmemiştir**. Bunlar gelecekte ayrı yetki ve onay kontrolleriyle eklenebilir.
