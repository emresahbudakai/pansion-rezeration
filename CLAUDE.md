# Pansiyon Rezervasyon Uygulaması

Küçük pansiyonlar için telefonla alınan rezervasyonları yöneten mobil uygulama.
İlk kullanıcı: kullanıcının babasının 21 odalı köy pansiyonu.

## Kural 1: İlerleme dosyası (her zaman)

`ILERLEME.md` projenin hafızasıdır. Yeni bir sohbette ilk iş bu dosyayı okumaktır.

- `ILERLEME.md` dosyasına kendiliğinden yazma. Bir iş bittiğinde, bir karar netleştiğinde ya da bir bilgi öğrenildiğinde (hesaplar, servisler, sürümler, maliyetler) kullanıcıya "Bunu ILERLEME.md'ye kaydedeyim mi?" diye sor ve neyi yazacağını kısaca söyle. Sadece kullanıcı onaylarsa ya da kendisi "kaydet" derse yaz.
- "Sıradaki adımlar" bölümünü her zaman güncel tut. Bir adım bitince oradan sil, kısa özetini "Yapılanlar" bölümüne taşı, yeni adımları ekle.
- Dosya kısa ve güncel kalsın. Geçersiz kalan bilgiyi düzelt ya da sil, üstüne ekleme yapma.
- Şifre, API anahtarı ya da token asla bu dosyaya yazılmaz. Sadece hangi hesabın/servisin kullanıldığı yazılır.

Kullanıcı yeni sohbette "md dosyasını oku ve başlayalım" dediğinde: `CLAUDE.md` ve `ILERLEME.md` dosyalarını oku, kaldığımız yeri ve sıradaki adımı tek paragrafta söyle, sonra devam et.

## Kural 2: Güncel dokümantasyon

Expo, React Native, Spring Boot, PostgreSQL veya başka bir kütüphaneyle kod yazmadan önce Context7 ile güncel dokümantasyona bak. Eğitim verisindeki eski bilgiye güvenme.

## Kural 3: Dil

Kullanıcıyla Türkçe konuş. Kullanıcı 2 yıllık Java backend geliştiricisi, mobil tarafta yeni. Mobil kavramları kısaca açıkla.
