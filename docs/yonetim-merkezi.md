# Yönetim Merkezi • Günlük kafe kapanışı

Panel menüsü veya AI Manager → Yönetim Merkezi → /ai-manager/yonetim

## Kurulum
- İlk açılışta kapalıdır. Yalnız sahibin kullandığı bağımsız ana yönetici hesabının kullanıcı adını NATURA_OWNER_USERNAME olarak sunucuda tanımlayın. Ana oturumu personel de kullanıyorsa bu ayarı etkinleştirmeyin. Rolü admin olan diğer personel ve portal hesapları kabul edilmez.
- İstenirse yalnız bu amaçla ayrılmış ai_manager çalışan hesabının tam kimliğini NATURA_FINANCE_READER_ID olarak tanımlayın. Boş bırakılırsa raporu yalnız sahibi görür. Hesap ve yedek erişimi olan sunucu yöneticileri uygulama erişim kontrollerinin dışındadır. Hesabı paylaşmayın.
- Önce kopyada deneyin. Canlı geçişten önce natura.sqlite yedeğini doğrulayın. İlk kayıtta owner_closings tablosu oluşturulur. Her düzeltme aynı günün yeni bir sürümüdür. Ortam ayarlarını kaldırıp yeniden başlatmak ekranı kapatır, kayıtlar silinmez.
- Test için node --test tests/daily-close.test.ts çalıştırın. Tarayıcıda ana yönetici, farklı yönetici, kasiyer ve özel okuyucu oturumlarıyla doğrudan URL ve POST erişimini ayrı ayrı kontrol edin. Oturum açmadan ve farklı kaynaktan yazma engellenmelidir.

## Her akşam
1. İstanbul takvim günü için nakit ve banka kartı / kredi kartı net tahsilatlarını girin. Nakit için kasada kalan bakiyeyi kullanmayın. Açılış bozukluğu ve satış dışı girişleri çıkarıp kasadan yapılan masraf ve para çekimlerini geri ekleyin. Kart için aynı aralıkta tüm terminallerin iade sonrası ve banka komisyonu öncesi toplamını kullanın.
2. Nakit ve kartla tahsil edilen cari borçlar dahildir. Veresiye yazılan satış, yemek kartı ve platform hakedişi hariçtir. Site teslimatı POS’a giriliyorsa dahil edin. Ödemelerin tarihini esas alın. Gece yarısından sonra alınan ödeme ertesi güne girer.
3. Tutar yoksa 0 yazın. Eksik bilgiyi sıfırla doldurmayın. Örneğin 12.000,50 TL için 12000,50 yazın. Gün değiştirirken önce Aç düğmesine basın.
4. Pozitif fark bildirimin yüksek olduğunu gösterir. Önce ödeme yöntemi, iadeler, kapora, cari tahsilat ve saat aralığını inceleyin. Hiç hareket bulunmayan günde fark hesaplanmaz. Son yedi kayıt kaydetme anındaki farkı gösterir. Günü açınca sistem yeniden hesaplar.
5. Bildirilen tahsilat POS'a eklenmez, otomatik satış fişi açılmaz. Tahsilat farkı tek başına kayıtsız satış veya kâr değildir. Bu ekran iki Excel dosyasına ihtiyaç duymaz.

## Kapanışların gizliliği

NATURA_CLOSING_KEY zorunludur. 32 rastgele baytı 64 onaltılık karakter olarak güvenli bir ortamda üretin (ör. openssl rand -hex 32). Yalnız sunucunun gizli ayarlarında tutun. Anahtarın ayrı bir kopyasını sahibin parola kasasında saklayın. Anahtarı sohbete, depoya veya veritabanı yedeğine eklemeyin. Anahtar kaybı kayıtların okunamamasına yol açar. Anahtar değişimi veri taşıma gerektirir.

Gün ve sürüm açık kalır. Beyan tutarları, kayıt saati ve karşılaştırma anındaki POS değerleri AES-256-GCM ile şifrelenir. Mevcut POS kayıtları ve yetkileri değişmez. Çalışan sunucuya veya dağıtım sırlarına tam yetkili kişi anahtara erişebilir. Sadece sahibi tarafından yönetilen bir sunucu kullanın. Paylaşılan yönetici veya AI Manager hesabına yetki vermeyin. Özel okuyucu hesabının parolasını değiştirme yetkisini de sınırlandırın. Hesap doğrulanana kadar okuyucu kimliğini boş bırakın.
