# Pansiyon Rezervasyon Uygulaması

Küçük pansiyonlar için telefonla alınan rezervasyonları yöneten mobil uygulama.
İlk kullanıcı: kullanıcının babasının 21 odalı köy pansiyonu.

## Kural 1: İlerleme dosyası (her zaman)

`ILERLEME.md` projenin hafızasıdır. Yeni bir sohbette ilk iş bu dosyayı okumaktır.

- Bir iş bittiğinde, bir karar netleştiğinde ya da bir bilgi öğrenildiğinde (hesaplar, servisler, sürümler, maliyetler) `ILERLEME.md`'yi sormadan güncelle.
- "Sıradaki adımlar" bölümünü her zaman güncel tut. Bir adım bitince oradan sil, kısa özetini "Yapılanlar" bölümüne taşı, yeni adımları ekle.
- Dosya kısa ve güncel kalsın. Geçersiz kalan bilgiyi düzelt ya da sil, üstüne ekleme yapma.
- Şifre, API anahtarı ya da token asla bu dosyaya yazılmaz. Sadece hangi hesabın/servisin kullanıldığı yazılır.

Kullanıcı yeni sohbette "md dosyasını oku ve başlayalım" dediğinde: `CLAUDE.md` ve `ILERLEME.md` dosyalarını oku, kaldığımız yeri ve sıradaki adımı tek paragrafta söyle, sonra devam et.

## Kural 1b: Ne zaman sorulur

Doğru ve güvenli bulduğun işleri sormadan yap: `ILERLEME.md` güncellemek, commit, dalı `main`e birleştirmek (testler geçiyorsa), GitHub'a push, mobil kod değiştiyse EAS Update'i `preview` kanalına göndermek. Sonra kullanıcıya kısa bir bilgi ver ("şunu yaptım"), uzun yazma.

Sadece kritik olanları sor: bir şeyi silmek ya da geri alınamaz işlemler (force push, geçmişi yeniden yazma), para veya hesapla ilgili işler, önemli ürün kararları. Soracaksan soruları tek mesajda topla.

## Kural 2: Güncel dokümantasyon

Expo, React Native, Spring Boot, PostgreSQL veya başka bir kütüphaneyle kod yazmadan önce Context7 ile güncel dokümantasyona bak. Eğitim verisindeki eski bilgiye güvenme.

## Kural 3: Dil

Kullanıcıyla her zaman, istisnasız Türkçe konuş: her mesaj, ara bilgi, özet, soru ve hata açıklaması Türkçe olur. Kod, komut, dosya adı ve teknik terimler olduğu gibi kalabilir, ama etraflarındaki anlatım Türkçedir. Alt ajanlara (subagent) yazılan iç talimatlar İngilizce olabilir, kullanıcıya giden her şey Türkçedir. Kullanıcı 2 yıllık Java backend geliştiricisi, mobil tarafta yeni. Mobil kavramları kısaca açıkla.
