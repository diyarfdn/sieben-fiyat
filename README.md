# Sieben günlük fiyatlar

Bu klasör her sabah kendi kendine çalışır ve 21 ülkenin market fiyatlarını yeniden okur. Her ülkenin kendi dosyası var: `preise/de.json`, `preise/gb.json`, `preise/us.json` … Sieben uygulaması açılınca yalnızca kendi ülkesinin dosyasını indirir. App Store güncellemesi gerekmez, bilgisayarının açık olması da gerekmez.

## Kurulum (bir kez)

1. GitHub'da `sieben-fiyat` adında, **Public** bir depo aç: https://github.com/new
2. Bu klasördeki her şeyi depoya yükle (`.github` klasörü dahil).
3. Depoda **Actions** sekmesini aç, "Günlük fiyatlar" işini seç, **Run workflow** düğmesine bas. Bir çalışma yaklaşık 20 dakika sürer.
4. `bericht.txt` (Almanya) ve `laender.txt` (diğer ülkeler) dosyalarına bak: kaç fiyatın okunduğu orada yazar.

Kullanıcı adın ya da depo adın farklıysa uygulamadaki `src/state/live.ts` dosyasında `ACCOUNT` ve `REPO` satırlarını değiştir.

## Hangi fiyat nereden geliyor

| Ülke | Ana market | Eksikleri dolduran market |
|---|---|---|
| Almanya | ALDI SÜD | REWE, ALDI Nord, Knuspr (1 Ocak 2027'de okundu, resmi fiyat endeksiyle ayda bir uyarlanır) |
| Avusturya | HOFER | MPREIS |
| İsviçre | ALDI SUISSE | Piccantino, Mahler & Co., Reformhaus |
| İngiltere | ALDI | Planet Organic, Riverford |
| İrlanda | ALDI | Evergreen |
| Hollanda | ALDI | SPAR |
| Belçika | ALDI | Kazidomi |
| Lüksemburg | ALDI | Luxcaddy |
| Fransa | ALDI | Mon-marché |
| İspanya | ALDI | Dia |
| İtalya | ALDI | Cortilia |
| ABD | Food Lion, Lidl, Hannaford ve Giant Food (ortadaki fiyat) | |
| Kanada | Giant Tiger | |
| Avustralya | ALDI | Harris Farm |
| Singapur | Cold Storage | |
| Japonya | Tokyo'nun resmi ortalama fiyatları (ayda bir, `tokio.py`) | Seijo Ishii |
| İsveç / Danimarka / Finlandiya | Willys / REMA 1000 / S-kaupat | |
| Norveç | Oda | SPAR |
| Türkiye | marketfiyati.org.tr: A101, BİM, ŞOK, Tarım Kredi | Migros, CarrefourSA |

- Her ülkenin kendi ürünü, kendi paketi ve kendi para birimi var. Hiçbir fiyat başka ülkeden çevrilmiyor.
- Hiçbir markette bulunamayan ürünün fiyatı uygulamada "tahmini" yazar.
- İkinci markette normalden 3,5 kat pahalı olan ürün (ör. organik havuç) alınmaz, çünkü bütçeyi yanlış gösterir.
- Markette indirim varsa eski fiyat da yazılır.
- 21 gün boyunca bulunamayan ürünün fiyatı "tahmini" olur. Japonya'nın resmi ortalamaları ayda bir çıktığı için orada süre 75 gündür.

## Güvenlik kuralları

- Robot her çalışmada her marketin `robots.txt` dosyasını okur. İzin yoksa o sayfaları okumaz.
- Sayfalar arasında bekler (markete göre 0,5 ile 7 saniye) ve kendini açıkça tanıtır.
- Bir market robotu reddederse o gün o marketi bırakır, eski fiyatlar kalır.
- ALDI SÜD fiyatlarının %30'undan azı okunabilirse `fiyat.json` değişmez ve GitHub sana e-posta atar.
- Bir fiyat bir günde neredeyse iki katına çıkar ya da yarıya inerse, ancak ertesi gün de aynıysa kabul edilir.

## Dosyalar

- `preise/`: uygulamanın okuduğu dosyalar, ülke başına bir tane
- `pins.json`: hangi ülkede hangi malzeme için hangi ürün okunuyor
- `preise/us.json` ve `preise/tr.json` içinde `x`: her marketin kendi fiyatı (kullanıcı marketini seçince bunlar gösterilir)
- `gelesen.json`: her fiyatın en son okunduğu gün
- `fiyat.json`: Almanya için ara dosya
- `basis.json`: başlangıç fiyatları. Uygulamaya yeni malzeme eklenince: `node basis.mjs ../src/data/zutaten.json`
- `zuordnung.json`: hangi fiyatın hangi ALDI ürününden geldiği
- `bericht.txt`, `laender.txt`: son çalışmanın raporu
- `tokio.py`, `tokio.json`: Tokyo'nun resmi ortalama fiyatlarını ayda bir okur
- `test.mjs`: testler, her çalışmadan önce koşar

**ABD:** fiyat tek marketten değil, dört marketin (Food Lion, Lidl, Hannaford, Giant Food) ortasındaki fiyattır. `pins.json` içinde bir malzemenin yanında birkaç adres varsa robot hepsini okur ve ortadakini alır. O gün okunamayan market son bilinen fiyatıyla sayılır.

**Türkiye indirimleri:** marketfiyati.org.tr her üründe indirim olup olmadığını ve oranını bildirir, eski fiyat bu orandan hesaplanır. Ayrıca robot her zincirin fiyatını 28 gün saklar: servis bildirmese de aynı zincirde olağan fiyattan en az %8 ucuz olan ürün indirim sayılır (en az 5 günlük kayıt gerekir).
