# NaturApp birleşik sürümünü güncelleme

[Birleşik panel rehberi](BIRLESIK-PANEL.md) alan adlarını, geçişi ve yedeklemeyi açıklar. Bu kontrol listesi mevcut işletmenin güncellemesi içindir.

1. Dağıtımdan önce iki kalıcı alanın geri yüklenebilir yedeğini ve önceki çalışan sürümü doğrulayın. Eski tek veritabanlı yedek tek başına yeterli değildir.
2. Mevcut Dokploy Compose hizmetini ve dokploy-network ağını koruyun. MENU_VOLUME_NAME ve ONLINE_VOLUME_NAME değerlerini gerçek dış volume adlarıyla karşılaştırın. Varsayılanlar natura-data ve mutfak-data. Bağlama yolları sırasıyla /app/data ve /app/online-data. Boş alan oluşturmayın. REQUIRE_EXISTING_DATA=1 korumasını sürdürün.
3. ADMIN_PASSWORD ve SESSION_SECRET değerlerini Dokploy üzerinden sağlayın. PANEL_URL yönetim adresiyle eşleşmeli. Varsa mevcut kapanış anahtarını ve online veri anahtarlarını koruyun. Tek uygulama örneği çalıştırın.
4. Müşteri menüsünü, panel girişini, kayıtlı ürünleri, açık adisyonları ve online geçmişi kontrol edin. Veri görünmüyorsa işlemleri durdurun ve önce bağlama yollarını doğrulayın.
5. [Organizasyonlar](organizations.md) ve [Google Takvim](google-calendar.md) için ilgili rehberleri izleyin. Takvim ayrı yetkilendirme gerektirir.

## Adisyon ve yazdırma

Masalar ve adisyon sekmesi mevcut SQLite dosyasını kullanır. Yeni servis veya ek sunucu ayarı gerekmez. Güncellemede yeni tablolar otomatik eklenir; menü ve şifre korunur. Yazdırma tarayıcı üzerinden yapılır; kasa bilgisayarında ek program kurulmaz. Yazdırma ekranında A4 veya Possify yazıcısını ve uygun kağıt boyutunu seçin. [Adisyon kullanım rehberi](ADISYON.md).

Sürüm, bellek, veritabanı boyutu ve boş disk bilgisi İşletme ayarları → Sistem durumu → Kontrol et alanından okunur. Bu alandaki kullanılmayan görsel temizliği elle ve onayla çalışır; zamanlanmış görev eklenmedi. `/api/health` uygulama sürümünü de döndürür.
