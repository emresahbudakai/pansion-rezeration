# Pansiyon Rezervasyon Uygulaması

Küçük pansiyonlar için telefonla alınan rezervasyonları yöneten mobil uygulama. Bu depoda şu an backend (Spring Boot 4, Java 25, PostgreSQL 18) var.

## Gereksinimler

- Java 25
- Docker (yerel veritabanı ve testler için)

## Yerelde çalıştırma

```bash
# 1. Veritabanını başlat (postgres:18-alpine, port 5432)
docker compose up -d

# 2. Uygulamayı dev profiliyle başlat
cd backend
./mvnw spring-boot:run -Dspring-boot.run.profiles=dev
```

Windows (cmd/PowerShell) için: `mvnw.cmd spring-boot:run "-Dspring-boot.run.profiles=dev"`

Uygulama `http://localhost:8080` adresinde açılır. Swagger arayüzü: <http://localhost:8080/swagger-ui.html>

## Test girişi (yalnızca dev profili)

`dev` profilinde gerçek Google girişi olmadan token alabilirsin. Bu uç nokta (`/api/auth/dev`) başka profillerde yoktur ve bu yüzden `backend/openapi.json` içinde de görünmez. Mobil uygulama bunu yalnızca geliştirmede çağırır.

```bash
curl -s -X POST http://localhost:8080/api/auth/dev \
  -H "Content-Type: application/json" \
  -d '{"email":"baba@example.com","name":"Baba"}'
```

Dönen `accessToken` ile korumalı bir uç noktayı çağır:

```bash
curl -s http://localhost:8080/api/me \
  -H "Authorization: Bearer <accessToken>"
```

## Testler

```bash
cd backend
./mvnw verify
```

Docker çalışıyor olmalı: testler Testcontainers ile geçici bir PostgreSQL 18 başlatır.

## OpenAPI sözleşmesi

`backend/openapi.json` test paketi tarafından üretilir (`OpenApiContractTest`). API değiştiğinde `./mvnw verify` çalıştırıp dosyayı commit'le; değişiklikler diff'te görünür. Mobil istemci bu dosyadan üretilecek.

## Canlı (prod) ortam değişkenleri

| Değişken | Açıklama |
|---|---|
| `JWT_SECRET` | Token imzalama anahtarı, en az 32 bayt |
| `GOOGLE_CLIENT_IDS` | Kabul edilen Google client ID'leri, virgülle ayrılmış |
