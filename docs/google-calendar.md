# Natura Bistro – Organizasyonlar

Tek yönlü aktarım varsayılan olarak kapalıdır. NaturApp ana kaynaktır. Node 24 ve mevcut google-auth-library kullanılır. Google E-Tablolar bağlantısı gerekmez.

1. İşletme hesabında Europe/Istanbul saat dilimiyle özel bir ikincil takvim oluşturun. Ana takvimi kullanmayın. Google Cloud projesinde Calendar API'yi açın. Ayrı bir hizmet hesabına sadece bu takvimde etkinlik düzenleme yetkisi verin. Takvimi herkese açmayın.
2. Hizmet hesabının JSON dosyasını dağıtım ortamının gizli dosya bölümünden yalnız uygulama kullanıcısının okuyabildiği şekilde bağlayın. Anahtarı Git'e, günlük kaydına veya sohbete koymayın.
3. Önce test kopyasında NATURA_CALENDAR_ID değerine takvim ayarlarındaki @group.calendar.google.com ile biten takvim kimliğini girin. Compose NATURA_CALENDAR_KEY_FILE için /app/data/.google-calendar.json kullanır. Dosyayı kalıcı natura_data alanının kökünde yalnız node kullanıcısının okuyacağı şekilde saklayın. Genel uploads dizinine koymayın. NATURA_CALENDAR_ENABLED=1 ile tek aktarım örneği çalıştırın. Üretimde de yalnız tek örnek etkin olmalıdır. Docker imajında google-auth-library modülünün yüklendiğini doğrulayın.
4. İlk deneme 15 saniye sonra, diğer denemeler her turdan 5 dakika sonra yapılır. Natura Calendar günlüklerinde created, updated, cancelled, failed sayılarını izleyin. Kimlik veya bağlantı hatasında POS açık kalır. Yetki ve kota hatalarında takip eden turda tekrar denenir.
5. Testte teklif görünmemeli. Kesinleştirme bir kayıt oluşturmalı. Saat ve kişi sayısı güncellemesi aynı kayda yansımalı. İptal sadece ilgili kayıt için takvimden kaldırma yapmalı. Bağımsız bir etkinliğin korunduğunu ve müşteri bilgilerinin görünmediğini doğrulayın. Test komutu node --test tests/calendar.test.mjs.
6. Hatırlatmalar kullanıcı bazlıdır. Kendi hesabınızda bu takvimin bildirimlerini ayrıca 7 gün, 3 gün, 1 gün ve 3 saat önce olarak ayarlayıp telefonda deneyin. Renkler kullanıcı ayarına göre değişebilir. Her bildirim aynı etkinliğe aittir.
7. Üretim öncesi aynı etkinliklerin elle girilmiş kopyalarını kontrol edin. Uygulama yalnız kendi etiketlediği kayıtları değiştirir. Geçmiş etkinlikler ilk aktarımda eklenmez. Tamamlananlar arşiv olarak kalır. Google tarafındaki elle silmeler desteklenmez. Düzeltmeleri NaturApp'ta yapın.
8. Geri dönüş için NATURA_CALENDAR_ENABLED=0 ile yeniden başlatın. Önceden aktarılan kayıtlar silinmez. Gerekirse takvim paylaşımını kaldırın ve önceki imaja dönün. Veritabanı şeması değişmez.

## Çalışma kontrolü
Organizasyonlar bölümünde yöneticiler en son deneme durumunu görebilir. Aktarım kapalıysa kurulum bekleniyor yazar. 11 dakikadan eski deneme uyarı verir. Yönetici, adisyon bağlanmamış bir teklif veya kesinleşmiş rezervasyonu onayla iptal edebilir. Ödemeli adisyonlar korunur.

## Ekip erişimi

Takvimin herkese ve alan adına açık olmadığını doğrulayın. Aktarılan etkinlikler takvimin mevcut paylaşım izinlerini izler. Ekip için yalnız etkinlik ayrıntılarını görme izni yeterlidir. Her kullanıcı davet bağlantısını doğru hesapla açıp takvimi görünür yapmalıdır. Aktarım takvim paylaşımı oluşturmaz ve konuk eklemez.
