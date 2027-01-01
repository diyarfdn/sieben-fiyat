# Sieben günlük fiyatlar

Bu klasör her sabah kendi kendine çalışır ve `fiyat.json` dosyasını yeniler. Sieben uygulaması açılınca bu dosyayı indirir. App Store güncellemesi gerekmez, bilgisayarının açık olması da gerekmez.

## Kurulum (bir kez)

1. GitHub'da `sieben-fiyat` adında, **Public** bir depo aç: https://github.com/new
2. Bu klasördeki her şeyi depoya yükle (`.github` klasörü dahil).
3. Depoda **Actions** sekmesini aç, "Günlük fiyatlar" işini seç, **Run workflow** düğmesine bas. İlk çalıştırma yaklaşık 5 dakika sürer.
4. `bericht.txt` dosyasına bak: kaç fiyatın okunduğu orada yazar.

Kullanıcı adın ya da depo adın farklıysa uygulamadaki `src/state/live.ts` dosyasında `ACCOUNT` ve `REPO` satırlarını değiştir.

## Hangi fiyat nereden geliyor

| Market | Nasıl yenileniyor |
|---|---|
| ALDI SÜD (141 fiyat) | Her gün sanal marketin kategori sayfalarından okunur |
| REWE, ALDI Nord, Knuspr | 1 Ocak 2027'de okundu. Resmi gıda fiyat endeksiyle (Eurostat) ayda bir ayarlanır, uygulamada "uyarlandı" yazar |
| Hiçbir yerde bulunamayanlar | Aynı endeksle ayarlanır, uygulamada "tahmini" yazar |


## Güvenlik kuralları

- Robot her çalışmada ALDI SÜD'ün `robots.txt` dosyasını okur. İzin kalkarsa o sayfaları okumayı bırakır.
- Sayfalar arasında 1,5 saniye bekler ve kendini açıkça tanıtır.
- ALDI fiyatlarının %30'undan azı okunabilirse `fiyat.json` değişmez ve GitHub sana e-posta atar.
- Bir fiyat ilk değerin %40'ından düşük ya da %250'sinden yüksekse atlanır.

## Dosyalar

- `fiyat.json`: uygulamanın okuduğu dosya
- `basis.json`: başlangıç fiyatları. Uygulamaya yeni malzeme eklenince: `node basis.mjs ../src/data/zutaten.json`
- `zuordnung.json`: hangi fiyatın hangi ALDI ürününden geldiği
- `bericht.txt`: son çalışmanın raporu, bulunamayan ürünler
- `test.mjs`: testler, her çalışmadan önce koşar
