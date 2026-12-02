# Pansiyon Rezervasyon Uygulaması: Tasarım Dokümanı

Tarih: 2026-12-03
Durum: Taslak, kullanıcı onayı bekliyor

Bu doküman, soru-cevapla netleşen ürünü bir geliştiricinin plan çıkarabileceği ayrıntıda anlatır. "(Claude'un kararı)" diye işaretli maddeler kullanıcının değil, tasarımcının aldığı kararlardır. Kullanıcı bunlara itiraz edebilir.

---

## 1. Amaç ve neden

Kullanıcının babasının bir köyde 21 odalı bir pansiyonu var. Rezervasyonlar sadece telefonla geliyor ve hâlâ kâğıt deftere yazılıyor. Baba telefonda müşteriyle konuşurken defteri karıştırıp hangi odanın ne zaman boş olduğuna bakıyor, telefonu kapatınca da kaydı elle yazıyor. Değişiklikleri üstünü karalayarak yapıyor.

Amaç bu defterin yerini alacak bir mobil uygulama yapmak. Uygulama genel bir ürün olacak: başka küçük pansiyonlar da kendi işletmelerini kurup kullanabilecek, ileride App Store ve Google Play'e çıkılabilecek. İlk ve en önemli kullanıcı baba.

**Başarı:** Baba defteri bırakıp sadece uygulamayı kullanıyor.

**Başarısızlık (anti-hedef):** Uygulama teknik olarak kusursuz çalışsa bile defterden daha yavaş ya da zahmetliyse proje başarısızdır. Her ekran kararında bu ölçüt esas alınır.

## 2. Kullanıcılar

- **Pansiyon sahibi** (baba): Günlük telefon ve WhatsApp kullanıcısı, teknoloji uzmanı değil. Android telefon kullanıyor.
- **Çalışanlar** (örn. anne, yardımcı): Sahibin davetiyle katılır. İki yetki seviyesi var: düzenleyebilir ya da sadece görüntüler.
- **Geliştirici** (kullanıcı): 2 yıllık Java backend geliştiricisi, mobil tarafta yeni. iPhone kullanıyor. Windows bilgisayarda çalışıyor.

## 3. Kapsam

### İlk sürüme girenler

1. Google ve Apple ile giriş
2. Soru soran ilk kurulum (pansiyon, gruplar, odalar, yatak sayıları)
3. Doluluk ekranı: tablo görünümü ve arama görünümü
4. Rezervasyon oluşturma (tek ya da birden fazla oda), opsiyonlu rezervasyon
5. Rezervasyon detayı: Uzat, Düzenle, İptal et, Geldi, Ödeme alındı
6. Telefonla tanınan misafirler, misafir geçmişi, hızlı misafir arama
7. Bugün ekranı (bugün gelecekler, yarın çıkacaklar)
8. Zamanlanmış bildirimler: sabah, akşam, ücret alınmadı, opsiyon süresi doldu
9. Ekip: davet kodu, yetkiler, kişisel bildirim ayarı
10. Ayarlar: pansiyon bilgileri, gruplar, odalar, bildirim saatleri, kapora ayarı, konum linki
11. Paylaş: hazır onay mesajı. Telefona dokununca arama ya da WhatsApp
12. Değişiklik kaydı (kim, neyi, ne zaman)
13. Hesap silme, gizlilik politikası, KVKK uyumu
14. Minimum sürüm kontrolü, günlük veritabanı yedeği

### İlk sürüme girmeyenler (sonra eklenebilir)

- Oda fiyatları, gece ücreti, toplam tutar hesabı
- Gelir ve doluluk raporları
- Booking vb. sitelerle bağlantı, müşterinin online rezervasyonu
- İnternetsiz çalışma
- Türkçe dışında bir dil (yapı hazır olacak)
- E-posta ya da SMS ile giriş
- Bilgisayardan kullanılan web paneli
- Misafire otomatik SMS ya da WhatsApp mesajı
- Paylaş mesajı kalıbını düzenleme
- Davet linki (ilk sürümde sadece kod var)
- Kalışı ortasından bölmek (bir misafirin ilk 2 gece bir odada, sonra başka odada kalması)

### Teslim sırası (Claude'un kararı)

İş iki aşamada teslim edilir. Böylece baba, mağaza işleri bitmeden uygulamayı kullanmaya başlar ve erken geri bildirim gelir.

- **Aşama 1, babanın elinde:** Google girişi, kurulum, doluluk (iki görünüm), rezervasyon (tek ve çok oda, opsiyon), detay işlemleri, misafirler ve arama, Bugün ekranı, bütün bildirimler, ekip ve davet kodu, ayarlar, Paylaş, değişiklik kaydı, canlı sunucu ve günlük yedek. Android APK ile babanın telefonuna kurulur.
- **Aşama 2, mağazaya hazırlık:** Apple girişi, hesap silme ve geri yükleme, misafir silme, gizlilik politikası ve KVKK metinleri, minimum sürüm kontrolü, mağaza sayfaları, TestFlight ve kapalı test.

Kesin bir hedef tarih yok. Aşama 1 olabildiğince erken babaya verilir.

Veri modeli en baştan iki aşamanın tamamını karşılayacak şekilde kurulur (silinme zamanı alanları, Apple kimliği vb.).

## 4. Temel ilkeler ve kısıtlar

- **Hız:** Telefon açıkken "hangi oda ne zaman boş" sorusunun cevabı birkaç saniyede görülmeli. Yeni rezervasyon birkaç dokunuşla girilmeli.
- **Sadece çevrimiçi (kullanıcının kararı):** İnternet yoksa uygulama çalışmaz. Çevrimdışı veri önbelleği, "eski veri" görünümü ya da sonradan senkronizasyon yapılmaz. Bağlantı yoksa açık bir "İnternet bağlantısı yok" mesajı gösterilir. Hiçbir işlem yarım kalmış gibi görünmemeli.
- **Maliyet:** Mümkün olan her şey ücretsiz. Kaçınılmaz ücretler sadece mağazaya çıkarken ödenir: Apple Developer yıllık 99 $, Google Play tek seferlik 25 $.
- **Hiçbir şey silinmez:** Rezervasyon iptal edilir, oda arşivlenir. Geçmiş kaybolmaz.
- **Her şey sonradan düzenlenebilir:** Pansiyon, gruplar, odalar, misafirler, rezervasyonlar ve ekip.
- **Renk tek başına anlam taşımaz:** Her durumun bir işareti de olur (renk körlüğü).
- **Erişilebilirlik:** Uygulama telefonun yazı boyutu ayarına ve karanlık/aydınlık temasına uyar.
- **Dil:** Arayüz Türkçe. Bütün metinler çeviri dosyasından gelir, metin koda gömülmez.

## 5. Ürün davranışı

### 5.1 Giriş ve hesap

- Giriş yöntemi olarak sadece Google ile giriş ve Apple ile giriş var. Apple, iOS'ta Google girişi sunan uygulamalardan Apple girişini de zorunlu tutuyor.
- İlk girişte kullanıcının hiçbir pansiyona üyeliği yoksa iki seçenek gösterilir: "Pansiyonumu oluştur" ve "Davet kodum var".
- Bir kullanıcı birden fazla pansiyonda üye olabilir: birinde sahip, diğerinde çalışan gibi. Birden fazla üyeliği olan kullanıcı hangi pansiyonda çalışacağını seçer, seçim hatırlanır.
- **Hesap silme** (mağaza zorunluluğu) ayarlardan yapılır. (Claude'un kararı) Pansiyon sahibi hesabını silerse sahibi olduğu pansiyonlar da silinir, ama hemen değil: uygulama önce açıkça uyarır ve pansiyon adının yazılmasını ister. Hesap ve pansiyonlar 30 gün boyunca "silinmek üzere" bekletilir (üyeler erişemez). Sahip bu süre içinde aynı hesapla yeniden girerse "Hesabımı geri yükle" seçeneğiyle her şey geri gelir. 30 gün sonunda veriler kalıcı olarak silinir. Çalışan hesabını silerse yalnızca üyelikleri kalkar. Değişiklik kayıtlarında kullanıcının adı "Silinmiş kullanıcı" olarak görünür.
- **Sadece geliştirme ortamında** bir "test girişi" bulunur (Expo Go'da Apple girişi çalışmadığı için). (Claude'un kararı) Canlı derlemede bu giriş kodu ve backend uç noktası hiç bulunmaz.

### 5.2 İlk kurulum (soru soran akış)

1. **Pansiyon bilgisi:** Pansiyonun adı ve konum (ülke). Konum saat dilimini belirler, Türkiye için Europe/Istanbul.
2. **Grup ekleme:** Grubun adı serbest metindir ("1. Kat", "A Blok", "Bahçe"). Kullanıcı numara aralığı girer (101 → 110). Odalar yazarken aynı ekranda kutucuklar halinde canlı belirir.
3. **Yatak sayısı soruları:**
   - "Bu odalar çoğunlukla kaç yataklı?" (1, 2, 3, 4+; 4+ seçilince sayı seçici açılır)
   - "Hepsi X yataklı mı?" → Evet / Hayır, farklı olanlar var
   - Hayır denirse: "Kaç yataklı?" → "Hangileri Y yataklı? Dokunarak seç"
   - "Başka yatak sayısı olan oda var mı?" → döngü, "Hayır" denene kadar
4. **Diğer grup ya da tek oda:** "Başka grup ekle" ya da "Tek oda ekle" (adı serbest: "Bahçe evi", "A3").
5. **Kurulumu bitir:** Doluluk ekranı açılır.

Grup kullanmak zorunlu değil. Tek katlı küçük bir pansiyon odalarını tek bir liste olarak girebilir. (Claude'un kararı) Teknik olarak bu durumda odalar varsayılan bir gruba konur, arayüzde grup başlığı gösterilmez.

Babanın pansiyonu örnek olarak şöyle kurulur: 1. kat 101–110, 2. kat 201–211 (toplam 21 oda). 211 resepsiyonun üstünde ve 5 yataklı. Diğer odaların yatak sayılarını kurulumda baba girecek.

**Aralık girişi kuralları (Claude'un kararı):** Aralık sadece sayılardan oluşur (101 → 110), en fazla 100 oda. Aynı pansiyonda aynı oda adı ikinci kez kullanılamaz, çakışan oda varsa uyarı gösterilir. Sayı dışı adlar "Tek oda ekle" ile girilir.

### 5.3 Doluluk ekranı

Ana ekrandır. Sağ üstteki tek bir düğmeyle iki görünüm arasında geçilir, en son kullanılan görünüm hatırlanır.

**Görünüm A: Tablo** ("Ne zaman boş yeriniz var?")
- Satırlarda odalar, sütunlarda günler bulunur. Odalar grup başlıklarıyla ayrılır ve aşağıya doğru kaydırılır.
- (Claude'un kararı) Bir seferde 7 gün görünür. Oklarla ya da yana kaydırarak hafta değiştirilir, "Bugün" düğmesi bugüne döner. Bugünün sütunu vurgulanır.
- Her rezervasyon, kaldığı geceler boyunca uzanan bir çubuk olarak gösterilir. Çubukta misafirin kısa adı yazar.
- Boş bir hücreye dokunulunca o oda ve o tarih seçili olarak yeni rezervasyon formu açılır.
- Bir çubuğa dokunulunca rezervasyon detayı açılır.
- Sürükle-bırak yoktur. Küçük ekranda yanlışlıkla rezervasyon taşımak çok kolay olur.

**Görünüm B: Arama** ("15–18 Temmuz, 3 kişiye yer var mı?")
- Geliş tarihi, çıkış tarihi ve kişi sayısı girilir, gece sayısı gösterilir.
- Sonuç listesinde bütün tarih aralığı boyunca boş olan ve yatak sayısı kişi sayısına yeten odalar çıkar. (Claude'un kararı) En uygun yatak sayısı önce gelir, yani 3 kişi için 3 yataklılar 5 yataklıdan önce listelenir. Eşitlikte oda sırası kullanılır.
- "Seç" düğmesi o oda ve tarihlerle yeni rezervasyon formunu açar. Birden fazla oda seçilebilir (bkz. 5.5).
- Uygun oda yoksa "Bu tarihlerde uygun oda yok" mesajı gösterilir.

**Durumların görünümü:**

| Durum | Görünüm | İşaret |
|---|---|---|
| Opsiyonlu | Çizgili desen | Saat işareti |
| Bekleniyor (onaylı, henüz gelmedi) | Gri | — |
| Geldi | Yeşil | ✓ |
| Çıktı | Soluk, kesikli kenar | — |
| Geliş günü geçti, "Geldi" işaretlenmedi | Turuncu | ⚠ |
| Ödeme alınmadı (durumdan bağımsız) | Çubukta küçük kırmızı ₺ | ₺ |

İptal edilen rezervasyonlar tabloda gösterilmez.

### 5.4 Rezervasyon durumları ve kurallar

Durumlar: `OPSIYONLU`, `BEKLENIYOR`, `GELDI`, `CIKTI`, `IPTAL`.

- **Yeni rezervasyon:** Varsayılan olarak `BEKLENIYOR` olarak kaydedilir. "Opsiyonlu kaydet" seçilirse `OPSIYONLU` olur ve bir bitiş zamanı sorulur. Varsayılan bitiş zamanı pansiyonun saat dilimine göre yarın 18:00'dir.
- **Kesinleştir:** `OPSIYONLU` → `BEKLENIYOR`.
- **Geldi:** "Geldi" düğmesiyle `BEKLENIYOR` → `GELDI`.
- **Çıktı:** (Claude'un kararı) Çıkış günü geldiğinde `GELDI` durumundaki rezervasyon kendiliğinden `CIKTI` olur. Babanın ayrıca bir düğmeye basması gerekmez. Erken çıkış, Düzenle ile çıkış tarihinin öne alınmasıyla yapılır.
- **Turuncu uyarı:** Geliş günü geçmiş ama hâlâ `BEKLENIYOR` durumunda olan rezervasyon turuncu görünür. Ayrı bir durum değildir, ekranda hesaplanır. Dokununca "Geldi" ya da "Gelmedi / iptal" seçenekleri çıkar.
- **İptal:** Her durumdan `IPTAL` durumuna geçilebilir. (Claude'un kararı) İptal nedeni kaydedilir: `IPTAL_EDILDI`, `GELMEDI`, `OPSIYON_BOSALTILDI` ya da `OPSIYON_EZILDI` (opsiyonlu odaya başka kayıt girildiği için). İptal edilen rezervasyon tablodan kalkar, oda boşa çıkar, misafirin geçmişinde "iptal" olarak kalır.
- **Geri al:** İptalden sonra birkaç saniye boyunca "Geri al" düğmesi görünür. Geri alma, oda o arada başkasına verilmediyse çalışır.

**Çift rezervasyon engeli:** Aynı odada, tarih aralıkları çakışan ve durumu `IPTAL` olmayan iki rezervasyon olamaz. Bu kural veritabanında bir Postgres exclusion constraint ile uygulanır. Tarih aralığı yarı açık bir aralıktır (geliş dahil, çıkış hariç). Böylece bir misafirin çıktığı gün aynı odaya bir başkası girebilir. Süresi dolmuş opsiyonlar da kontrole dahildir.

**Çakışma mesajı:** Kayıt reddedildiğinde uygulama engel olan rezervasyonu ve o tarihlerde boş olan odaları gösterir: "Oda 105, 6 Aralık'ta Fatma Y. için dolu. Boş odalar: 103, 106."

**Opsiyonlu odaya kayıt:** Opsiyonlu bir odaya (süresi dolmuş olsun ya da olmasın) yeni kayıt girilmek istenirse uyarı gösterilir: "Bu oda Mustafa Uçar için yarın 18:00'e kadar opsiyonlu. Yine de kaydedersen opsiyon iptal olur." Kullanıcı onaylarsa opsiyon `IPTAL` (`OPSIYON_EZILDI`) olur ve yeni kayıt aynı işlemde (transaction) girilir.

**Opsiyon süresinin dolması:** Opsiyon kendiliğinden boşa çıkmaz. Süre dolunca bildirim gönderilir (bkz. 5.9). Süresi dolmuş opsiyon tabloda turuncu çerçeveli çizgili desenle görünmeye devam eder. Baba **Kesinleştir**, **Süreyi uzat** ya da **Boşalt** seçeneklerinden birini seçer.

### 5.5 Yeni rezervasyon formu

Alan sırası (telefon önce gelir):
1. **Telefon** (zorunlu). Numara kayıtlıysa ad ve not kendiliğinden dolar, misafirin önceki konaklama sayısı gösterilir ("2 kez geldi").
2. **Misafir adı** (zorunlu)
3. **Not** (isteğe bağlı, örn. "Konyalı")
4. **Oda(lar)**
5. **Geliş ve çıkış tarihi.** Gece sayısı gösterilir. Seçilen tarihlerde oda boş mu, form anında söyler.
6. **Kişi sayısı** (oda başına). Kişi sayısı odanın yatak sayısını aşarsa uyarı gösterilir. (Claude'un kararı) Bu bir engel değil, uyarıdır. Ek yatak gibi durumlar olabilir.
7. **Kapora** (sadece ayarda açıksa): "Kapora alındı mı?" ve tutar.
8. **Kaydet** ya da **Opsiyonlu kaydet**

**Birden fazla oda:**
- Formda "Oda ekle" ile ikinci, üçüncü oda eklenebilir. Arama görünümünde de birden fazla oda seçilebilir.
- İrtibat kişisi tektir (arayan kişi). Tarihler varsayılan olarak bütün odalarda ortaktır, kişi sayısı ise oda başına girilir.
- Kayıtlar birbirine bağlı tutulur, ama kayıttan sonra her oda ayrı düzenlenebilir: tarih, kişi sayısı, oda, durum, ödeme. (Claude'un kararı) Kaydederken herhangi bir oda çakışırsa hiçbiri kaydedilmez, hangi odanın çakıştığı gösterilir.
- İptalde "Sadece bu oda mı, bütün grup mu?" diye sorulur.

**Geçmiş tarihli kayıt (defterden aktarım):** (Claude'un kararı) Baba başlarken defterdeki gelecek ve devam eden rezervasyonları elle girecek, ayrı bir toplu aktarım ekranı yapılmaz. Form geçmiş tarihleri kabul eder:
- Geliş günü geçmiş, çıkış günü gelmemişse form "Misafir şu an pansiyonda mı?" diye sorar. Evet → `GELDI`, Hayır → `BEKLENIYOR` (turuncu uyarıyla görünür).
- Çıkış günü de geçmişse kayıt doğrudan `CIKTI` olarak girilir. Geçmiş defter kayıtlarını girmek isteğe bağlıdır.

**Telefon numarası:** Numaralar tek bir biçime çevrilerek (E.164) saklanır. Pansiyonun ülkesi varsayılan bölge olarak kullanılır, böylece "0532…" ve "+90 532…" aynı numara sayılır. Misafir, pansiyon içinde telefon numarasıyla benzersizdir.

### 5.6 Rezervasyon detayı

- Misafir adı, telefon, not, oda, tarihler, gece, kişi sayısı, durum, ödeme, kapora (ayar açıksa). Bağlı rezervasyonlar varsa grup içindeki diğer odalar da listelenir.
- **Telefon numarasına dokunma:** "Ara" ya da "WhatsApp" seçenekleri çıkar.
- **Düğmeler:** Duruma uygun olanlar gösterilir.
  - Geldi
  - Ödeme alındı / alınmadı (aç-kapa)
  - Uzat ("+1 gece" ya da yeni çıkış tarihi seçimi)
  - Düzenle (tarih, oda, kişi sayısı, telefon, ad, not, kapora)
  - Opsiyonlu rezervasyonlar için: Kesinleştir, Süreyi uzat, Boşalt
  - İptal et (onay sorulur, ardından birkaç saniye "Geri al" görünür)
  - Paylaş
- Her değişiklikte boşluk kontrolü yapılır, çakışmada 5.4'teki mesaj gösterilir.
- **Oda değiştirme:** (Claude'un kararı) Oda değişikliği bütün rezervasyonu yeni odaya taşır, kalış bölünmez.
- **Değişiklik bilgisi:** Altta "Son değişiklik: Ahmet, 3 Ara 14:20" yazar.
- **Görüntüleme yetkisi:** Sadece görüntüleme yetkisi olan kullanıcılar düzenleme düğmelerini hiç görmez. Telefona dokunma ve Paylaş onlarda da çalışır.

### 5.7 Paylaş (onay mesajı)

"Paylaş" düğmesi telefonun paylaşım menüsünü hazır bir metinle açar. Baba mesajı WhatsApp ya da SMS ile kendi eliyle gönderir. Metin örneği:

> Çamlık Pansiyon: 5–8 Aralık (3 gece), Oda 103, 3 kişi. Konum: https://maps.app.goo.gl/… İyi yolculuklar.

- Birden fazla oda varsa odalar tek mesajda listelenir.
- Konum linki ayarlarda girilmediyse konum satırı mesaja eklenmez.
- İlk sürümde metin kalıbı sabittir, çeviri dosyasından gelir.

### 5.8 Bugün ekranı

- **Bugün gelecekler:** Geliş günü bugün olan `BEKLENIYOR` ve `OPSIYONLU` rezervasyonlar. Her satırda oda, misafir, kişi sayısı, gece sayısı ve "Geldi" düğmesi bulunur.
- **Yarın çıkacaklar:** Çıkış günü yarın olan `GELDI` ve `BEKLENIYOR` rezervasyonlar. Ödemesi alınmamışlar üstte ₺ işaretiyle durur ve "Ödeme alındı" düğmesi taşır.
- (Claude'un kararı) Bunlara ek olarak varsa turuncu uyarılı rezervasyonlar ("Geliş günü geçti, işaretlenmedi") ve süresi dolmuş opsiyonlar ayrı bir "Dikkat" bölümünde en üstte listelenir.
- Bildirimler bu ekranın ilgili bölümünü açar.

### 5.9 Bildirimler

Bütün saatler pansiyonun saat diliminde hesaplanır.

| Bildirim | Ne zaman | İçerik | Dokununca |
|---|---|---|---|
| Sabah | Sahibin seçtiği saat (varsayılan 08:00) | Bugün gelecekler: "103 Mustafa Uçar, 3 kişi; 105 …" | Bugün → Bugün gelecekler |
| Akşam | Sahibin seçtiği saat (varsayılan 21:00) | Yarın çıkacak odalar: "101, 105" | Bugün → Yarın çıkacaklar |
| Ücret alınmadı | Akşam bildiriminin hemen ardından | "Yarın çıkacak 102 ve 105 numaralı odalardan ödeme alınmadı." | Bugün → Yarın çıkacaklar |
| Opsiyon doldu | Opsiyonun bitiş zamanında | "103 opsiyonu doldu: Mustafa Uçar. Son durum ne?" | Rezervasyon detayı |

- (Claude'un kararı) Gönderilecek bir şey yoksa (bugün gelen yoksa ya da ödemesi alınmamış oda yoksa) o bildirim hiç gönderilmez. Uzun listeler bildirimde kısaltılır ("ve 3 oda daha").
- Ücret alınmadı bildirimi tektir, kaç oda varsa hepsini listeler.
- **Kimlere gider:** Kişisel "Bana bildirim gönder" ayarı açık olan pansiyon üyelerine. Varsayılan ayar sahip ve düzenleyenlerde açık, görüntüleyenlerde kapalıdır.
- **Saatler:** Bildirim saatleri pansiyon genelidir, sahip belirler.
- **Gönderim:** Backend her dakika çalışan bir zamanlayıcıyla saati gelen bildirimleri bulur ve Expo push servisiyle gönderir. (Claude'un kararı) Her gönderim kaydedilir (pansiyon, tür, tarih). Böylece sunucu yeniden başlasa da aynı bildirim iki kez gitmez. Sunucu bir süre kapalı kaldıysa açıldığında o günün kaçırılmış bildirimleri bir kez gönderilir.
- Bir kullanıcının birden fazla cihazı olabilir. Push token'ları cihaz bazında tutulur, geçersiz token'lar temizlenir.

### 5.10 Misafirler

- Misafir, pansiyon içinde telefon numarasıyla benzersiz bir kayıttır: ad, telefon, not.
- **Hızlı arama:** Ad ya da telefon yazıldıkça eşleşen misafirler listelenir. Bir misafire dokunulunca bütün rezervasyonları (gelecek, geçmiş, iptal) görünür.
- **Düzenleme:** Ad, telefon ve not düzenlenebilir. Yeni telefon numarası başka bir misafirde kayıtlıysa uygulama "Bu numara Mustafa Uçar'da kayıtlı, iki kaydı birleştirelim mi?" diye sorar. Birleştirmede bütün rezervasyonlar tek misafirde toplanır.

### 5.11 Ekip

- **Roller:** `SAHIP`, `DUZENLEYEN`, `GORUNTULEYEN`. (Claude'un kararı) İlk sürümde her pansiyonun tek sahibi vardır. Sahiplik devri ilk sürümde yoktur.
- **Davet:** Sahip ekip ekranında rolü seçip 6 haneli bir davet kodu üretir ve kodu WhatsApp gibi bir yolla paylaşır. Çalışan giriş yaptıktan sonra "Davet kodum var" seçeneğine kodu yazar ve katılır. (Claude'un kararı) Kod 48 saat geçerlidir ve tek kullanımlıktır. Karışmaması için büyük harf ve rakamlardan oluşur, O/0 ve I/1 gibi birbirine benzeyen karakterler kullanılmaz. Çok sayıda yanlış deneme sınırlandırılır.
- **Yönetim:** Sahip, üyelerin yetkisini değiştirebilir ve üyeleri çıkarabilir. Bir üye kendisi de ayrılabilir. Sahip ayrılamaz.

**Yetki tablosu:**

| İşlem | Sahip | Düzenleyen | Görüntüleyen |
|---|---|---|---|
| Doluluk, rezervasyon, misafir görüntüleme | ✓ | ✓ | ✓ |
| Arama, WhatsApp, Paylaş | ✓ | ✓ | ✓ |
| Rezervasyon oluşturma, düzenleme, iptal, Geldi, Ödeme | ✓ | ✓ | — |
| Misafir düzenleme ve birleştirme | ✓ | ✓ | — |
| Pansiyon ayarları, gruplar, odalar, bildirim saatleri | ✓ | — | — |
| Ekip yönetimi, davet kodu | ✓ | — | — |
| Kendi bildirim ayarı | ✓ | ✓ | ✓ |

Yetki kontrolü her zaman backend'de yapılır. Mobil tarafta düğmeleri gizlemek sadece görüntü içindir.

### 5.12 Ayarlar

- **Pansiyon (sahip):** Ad, konum/ülke (saat dilimi), konum linki (Google Maps paylaşım linki yapıştırılır, uygulamada harita yoktur), sabah ve akşam bildirim saatleri, "Kapora takibi" açma/kapama.
- **Gruplar (sahip):** Ad değiştirme, sıralama, yeni grup ekleme. Yeni grup, örneğin bir 3. kat, kurulumdaki akışla eklenir.
- **Odalar (sahip):** Oda ekleme, ad ya da numara değiştirme, yatak sayısı, grup değiştirme, sıralama, arşivleme.
  - Yatak sayısı, gelecekteki bir rezervasyondaki kişi sayısının altına düşürülürse uyarı gösterilir.
  - Gelecekte rezervasyonu olan oda arşivlenemez. Önce rezervasyonların taşınması istenir.
  - Arşivlenen oda doluluk tablosunda ve aramada görünmez. Geçmiş rezervasyonlarda adıyla görünmeye devam eder.
- **Ekip (sahip):** Bkz. 5.11.
- **Kişisel:** Bildirim aç/kapa, çalışılan pansiyonu değiştirme, çıkış yapma, hesap silme, gizlilik politikası.
- **"Ödeme alındı"** işareti her zaman açıktır, ayara bağlı değildir. "Kapora takibi" ayarı açıksa kapora alanları da görünür.

### 5.13 Bağlantı ve sürüm

- İnternet yoksa uygulama üstte kalıcı bir "İnternet bağlantısı yok" bandı gösterir. Kaydetme işlemleri hata mesajıyla reddedilir, form içeriği kaybolmaz.
- **Minimum sürüm:** Uygulama açılışta backend'den minimum desteklenen sürümü sorar. Eskiyse "Uygulamanın yeni sürümünü yükleyin" ekranı gösterilir ve uygulama kullanılamaz.

## 6. Teknik mimari

### 6.1 Bileşenler

```
[Mobil uygulama (Expo, iOS + Android)]
        │  HTTPS + JSON (OpenAPI ile tanımlı)
        ▼
[Backend (Spring Boot)] ── zamanlayıcı ──► [Expo push servisi] ──► telefonlar
        │
        ▼
[PostgreSQL]  ── günlük yedek ──► [ücretsiz nesne depolama]
```

### 6.2 Mobil

- **React Native + Expo** (TypeScript, en güncel kararlı Expo SDK). Neden: iOS ve Android için tek kod. Geliştirici Windows kullandığı için iOS derlemesi EAS ile bulutta yapılıyor.
- Ekran geçişleri için Expo Router, sunucu verisi ve önbellek için TanStack Query, çeviri için i18next (sadece `tr`).
- Backend'in OpenAPI tanımından TypeScript API istemcisi otomatik üretilir.
- Bildirimler için expo-notifications. Bildirime dokununca ilgili ekran açılır (deep link).
- Telefonun yazı boyutuna (dynamic type) ve karanlık/aydınlık temasına uyulur.

### 6.3 Backend

- **Java 25, Spring Boot 4, Maven.**
- Spring Web, Spring Security, Spring Data JPA, Flyway (veritabanı değişiklikleri), springdoc-openapi.
- **Kimlik doğrulama:** Mobil uygulama Google ya da Apple'dan aldığı kimlik belgesini (ID token) backend'e gönderir. Backend bu belgeyi sağlayıcının yayımladığı anahtarlarla (JWKS) doğrular, kullanıcıyı sağlayıcı ve sağlayıcı-kullanıcı kimliği ikilisiyle bulur ya da oluşturur, kendi kısa ömürlü erişim JWT'sini ve yenileme token'ını üretir. Araya ücretli bir kimlik servisi girmez.
- **Çok işletmeli yapı:** Pansiyona ait her tabloda `pension_id` bulunur. Her istekte kullanıcının o pansiyondaki üyeliği ve rolü kontrol edilir.
- **Zamanlayıcı:** Her dakika çalışan bir iş bildirimleri (5.9), opsiyon sürelerini ve `GELDI` → `CIKTI` geçişlerini işler.
- **Değişiklik kaydı:** Rezervasyon, misafir, oda ve üyelik değişiklikleri bir denetim tablosuna yazılır: kim, ne zaman, hangi kayıt, hangi alanlar değişti. (Claude'un kararı) İlk sürümde bu kaydın göz atılabilen bir ekranı yoktur. Arayüzde sadece rezervasyon detayındaki "Son değişiklik: kim, ne zaman" satırı görünür. Kayıt, kişisel veri değerlerini (misafir adı, telefon) içermez, sadece kayıt kimliklerini ve değişen alanların adlarını tutar.
- **Testler:** JUnit 5 ve Testcontainers ile gerçek Postgres üzerinde entegrasyon testleri. Çakışma engeli, yetkiler, opsiyon akışı ve bildirim zamanlaması mutlaka test edilir.
- **PostgreSQL** (en güncel kararlı sürüm). Şema ve sorgu işlerinde `supabase-postgres-best-practices` skill'indeki kurallar uygulanır.

### 6.4 Veri modeli (taslak)

Tablo ve alan adları İngilizce ve küçük harfle yazılır. Ayrıntılar builder'a bırakılmıştır.

- `app_user`: id, ad, e-posta, oluşturulma zamanı, silinme zamanı
- `auth_identity`: user_id, provider (`GOOGLE` / `APPLE`), provider_subject. (provider, provider_subject) benzersizdir.
- `pension`: id, ad, ülke kodu, saat dilimi, konum linki, sabah bildirim saati, akşam bildirim saati, kapora takibi (boolean)
- `membership`: user_id, pension_id, rol, bildirim açık (boolean). (user_id, pension_id) benzersizdir.
- `invite_code`: pension_id, kod, rol, bitiş zamanı, kullanılma zamanı, kullanan
- `room_group`: id, pension_id, ad, sıra, varsayılan (boolean)
- `room`: id, pension_id, group_id, ad (metin: "101", "Bahçe evi"), yatak sayısı, sıra, arşivlenme zamanı. (pension_id, ad) benzersizdir.
- `guest`: id, pension_id, ad, telefon (E.164), not. (pension_id, telefon) benzersizdir.
- `booking`: id, pension_id, irtibat misafiri (guest_id), oluşturan, oluşturulma zamanı. Birden fazla odalı rezervasyonları bir araya bağlar.
- `stay`: id, pension_id, booking_id, room_id, geliş günü, çıkış günü, kişi sayısı, durum, iptal nedeni, opsiyon bitiş zamanı, ödeme alındı (boolean), kapora alındı (boolean), kapora tutarı (kuruş, tam sayı), para birimi, güncelleme zamanı, güncelleyen.
  - Exclusion constraint: `room_id` eşitliği ve `daterange(geliş, çıkış, '[)')` çakışması, `durum <> 'IPTAL'` koşuluyla. Bunun için `btree_gist` eklentisi gerekir.
  - Kontrol: çıkış > geliş, kişi sayısı ≥ 1.
- `audit_log`: id, pension_id, user_id, entity türü, entity id, işlem, değişiklik (JSON), zaman
- `device_token`: user_id, expo push token, platform, son görülme
- `notification_log`: pension_id, tür, ilgili gün ya da kayıt, gönderim zamanı. Tekrarlı gönderimi engelleyen benzersizlik kuralı bulunur.

Tarihler gün (`date`) olarak tutulur. Zamanlar (`timestamptz`) UTC'dir ve pansiyonun saat dilimiyle gösterilir. Para kuruş cinsinden tam sayı ve para birimi kodu olarak tutulur.

### 6.5 Ortamlar ve dağıtım

- **Geliştirme:** Windows bilgisayarda Postgres Docker ile çalışır, backend yerelde çalışır. Mobil uygulama Expo Go'da ya da Android'de development build ile açılır.
- **Test cihazları:**
  - Babanın Android telefonu: EAS ile APK üretilip doğrudan kurulur. Google Play hesabı gerekmez, ücretsizdir. JavaScript güncellemeleri EAS Update ile gönderilir.
  - Geliştiricinin iPhone'u: Önce Expo Go kullanılır (Apple girişi ve gerçek bildirim yok, "test girişi" kullanılır). Gerektiğinde arkadaşın Apple geliştirici ekibine üye olunarak TestFlight'a geçilir.
- **Canlı sunucu (kullanıcının kararı: deneme aşaması ücretsiz, baba severse ücretliye geçilir):** Sırayla denenir:
  1. Oracle Cloud Always Free ARM makine (backend + Postgres). Kayıtta kredi kartı doğrulaması gerekir, ARM makineler bazen dolu olabilir.
  2. ARM bulunamazsa Oracle'ın her zaman ücretsiz küçük AMD makinesi (1 GB bellek) üzerinde backend, veritabanı ise Neon'un ücretsiz Postgres'i.
  3. O da olmazsa Google Cloud'un her zaman ücretsiz e2-micro makinesi.
  Baba uygulamayı benimserse yaklaşık aylık 5 $'lık ücretli bir sunucuya geçilir. Deneme hesaplarını art arda yeni hesaplarla açmak kullanılmaz (servis kurallarına aykırı, her seferinde veri taşıma ve adres değişikliği gerektirir). Render gibi kullanılmayınca uyuyan servisler kullanılmaz, çünkü zamanlanmış bildirimleri gönderemezler. HTTPS zorunludur. HTTPS'in nasıl sağlanacağı (ücretsiz alan adı + Let's Encrypt, Cloudflare Tunnel vb.) builder'a bırakılmıştır, tek koşul ücretsiz olması.
- **Yedek:** Veritabanı her gün otomatik olarak ücretsiz bir nesne depolamaya yedeklenir (Oracle Object Storage ücretsiz katmanı gibi). Geri yükleme en az bir kez denenir. Babanın verisinin kaybolması projenin başarısız sayılması için tek başına yeterlidir.
- **Kod deposu:** Tek bir git deposu: `mobile/`, `backend/`, `docs/`. GitHub ve GitHub Actions kullanılır, her değişiklikte backend testleri ve mobil tip kontrolü çalışır.
- **Mağazalar:** Mağazaya çıkış geliştiricinin kendi hesaplarıyla yapılır: Apple Developer 99 $/yıl, Google Play tek seferlik 25 $. Arkadaşın hesapları yalnızca test içindir. Sebep: satıcı adı, kontrol ve "Apple ile giriş" kimliklerinin Apple ekibine bağlı olması. Google Play'de yeni kişisel hesaplar herkese açılmadan önce en az 12 test kullanıcısıyla 14 günlük kapalı test yapmak zorundadır.

### 6.6 Gizlilik ve KVKK

- Misafir adı ve telefonu kişisel veridir. Veri sadece o pansiyonun üyelerince görülebilir.
- (Claude'un kararı) Misafir verisinin sorumlusu (veri sorumlusu) pansiyondur. Uygulama işletmecisi veriyi pansiyon adına işler. Gizlilik politikası bunu söyler. Bu bir hukuki görüş değildir, mağazaya çıkmadan önce metin bir uzmana gösterilmelidir.
- (Claude'un kararı) **Misafiri sil:** Sahip ya da düzenleyen bir misafiri silebilir (misafir talep ederse). Silme, misafirin adını ve telefonunu kalıcı olarak "Silinmiş misafir" ile değiştirir (anonimleştirme). Rezervasyonlar tarih ve oda bilgisiyle kalır, doluluk geçmişi bozulmaz. Gelecekte rezervasyonu olan misafir silinemez.
- Yedeklerde silinmiş veri en fazla yedek saklama süresi kadar kalır. (Claude'un kararı) Yedekler 30 gün saklanır.
- Uygulama içinden ve mağaza sayfasından erişilebilen bir gizlilik politikası olur (Türkçe).
- Hesap silme uygulama içinden yapılır (bkz. 5.1).
- Telefon numaraları ve misafir adları loglara yazılmaz.

## 7. Builder'a bırakılanlar

- Kütüphanelerin kesin sürümleri (kod yazılırken Context7 ile güncel dokümantasyona bakılarak seçilir)
- API uç noktalarının tasarımı, hata kodları, sayfalama
- Görsel tasarım ayrıntıları: renk tonları, yazı tipleri, boşluklar, simgeler. Durum renkleri ve işaretleri 5.3'teki tabloya uymalıdır.
- Paket ve modül yapısı
- Mobil durum yönetimi ayrıntıları
- HTTPS ve sunucu kurulumunun ayrıntıları (ücretsiz olma koşuluyla)
- Uygulama adı ve simgesi (sonra belirlenecek)

## 8. Karar özeti

Kullanıcının kararları: Bölüm 3, 4 ve 5'teki ürün davranışlarının büyük kısmı, teknoloji seçimi (Expo + Spring Boot + Postgres), Java 25, Spring Boot 4, Maven, sadece çevrimiçi çalışma, Google ve Apple girişi, test cihazı stratejisi, mağazalara kendi hesaplarıyla çıkmak.

Claude'un kararları (metinde işaretli): 7 günlük tablo görünümü, aramada sıralama, `CIKTI` geçişinin otomatik olması, iptal nedenleri, kişi sayısı aşımının engel değil uyarı olması, çok odalı kayıtta tümünün birlikte kaydedilmesi ya da hiçbirinin kaydedilmemesi, oda değişikliğinin bütün kalışı taşıması, boş bildirimlerin gönderilmemesi, bildirim tekrar engeli, "Dikkat" bölümü, tek sahip, davet kodu kuralları, sahibin hesap silmesinin pansiyonu 30 günlük geri yükleme süresiyle silmesi, iki aşamalı teslim, defterden aktarım için geçmiş tarihli kayıt kuralları, değişiklik kaydının ekranı olmaması ve kişisel veri içermemesi, misafir silmenin anonimleştirme olması, veri sorumlusunun pansiyon olması, 30 günlük yedek saklama, varsayılan grup, aralık girişi kuralları, geliştirme ortamına özel test girişi.
