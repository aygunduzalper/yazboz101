# Yazboz 101

101 Okey skor uygulaması: https://yazboz101.com

## Depoda ne nerede

| Dosya / klasör | Ne işe yarar |
|---|---|
| `uygulama/index.html` | Uygulamanın kendisi. Site, Android ve iPhone aynı dosyayı kullanır (tek kopya). |
| `surum.txt` | Sürüm numarası (ör. `1.3.1`). Android ve iPhone paketleri bu numarayı alır. |
| `yenilikler.txt` | Mağazadaki "Yenilikler" metni (en fazla 500 karakter). |
| `magaza/` | Mağaza açıklamaları, görselleri ve tanıtım videosu. Değişen varsa **Yayınla** iki mağazaya da gönderir. |
| `site/` | yazboz101.com'un geri kalanı: destek, gizlilik sayfaları, simgeler, `surum.json`. |
| `android/`, `ios/` | Telefon uygulamalarının kabukları (kamera, paylaşma, puan penceresi). |
| `test/` | Otomatik deneme (Android emülatörü ve iPhone simülatörü). |

## Yeni güncelleme nasıl çıkar

1. Claude değişiklikleri yapar, `surum.txt` ve `yenilikler.txt`'yi günceller ve GitHub'a gönderir.
   **Uygulama denemesi** kendiliğinden çalışır (sonuçlar `test-sonuclari` dalında).
2. Sen: **Actions › Yayınla › Run workflow** › `hepsi` › **Run workflow** (telefondan da olur).
   - Denemenin bitmesini beklemen gerekmez: Yayınla önce denemenin geçmesini bekler, hata varsa hiçbir şey göndermez.
   - Android paketi Google Play'e yüklenir ve incelemeye gönderilir.
   - iPhone paketi App Store Connect'e yüklenir; sürüm açılır, Yenilikler yazılır, incelemeye gönderilir
     ve onaylanınca kendiliğinden yayına girer. (Apple paketi işlerken bekler; bu iş 30-60 dk sürebilir.)
   - yazboz101.com güncellenir.
3. Bir şey yapmana gerek yok. **Mağaza sürüm kontrolü** üç saatte bir App Store'a bakar. Yeni sürüm iPhone'da yayına
   girince `site/public/surum.json`'u günceller ve siteyi yayınlar; eski sürümü kullananlar "Yeni sürüm var" kartını görür.
   Google'ın incelemesi Apple'dan hızlı bittiği için Android de aynı anda güncellenir (o sürüm Google Play üretim
   kanalında varsa). Android'i daha önce duyurmak istersen Claude'a "Android'de yayında" demen yeter.

"İncelemeye gönder" kutusunu boş bırakırsan paketler yalnızca yüklenir (Play'de taslak, Apple'da TestFlight).
`site/` klasöründe bir şey değişince site kendiliğinden güncellenir; uygulamanın yayındaki hâli korunur.
Önceki sürüm App Store'da hâlâ incelemedeyse geri çekilir, yerine yenisi gönderilir.

## Telefon uygulamaları hakkında

- **Android** (`android/`, paket `com.aygunduz.yazboz101`): kamera ekranı `CameraActivity`
  (hep arka kamera, yalnızca çerçevenin içi okunur). Paket R8 ile küçültülür.
- **iPhone** (`ios/`): kamera ekranı `CameraViewController` (açılamazsa telefonun kamerası).
- Fotoğraftaki taşları iki telefonda da, sitede de `uygulama/index.html` içindeki aynı kod sayar (küçük bir rakam
  tanıyıcı dahil); internet ve telefonun yazı okuyucusu gerekmez.
- İkisi de `uygulama/index.html`'i GitHub'da derlenirken içine alır. Bilgisayarda elle derlenecekse önce bu dosya
  `android/app/src/main/assets/` ya da `ios/Yazboz101/Web/` içine kopyalanır.
- QR bağlantıları (`https://yazboz101.com/m/KOD`) uygulama yüklüyse doğrudan uygulamada açılır
  (`site/public/.well-known/` içindeki iki dosya bunun için).

## Gizli anahtarlar

İmza dosyası, şifreler ve API anahtarları bu depoya konmaz; yalnızca
Settings › Secrets and variables › Actions bölümüne eklenir. Bir kerelik kurulum: [KURULUM.md](KURULUM.md).

## İstatistik sayfası

[yazboz101.com/panel](https://yazboz101.com/panel) indirme sayılarını, puanları ve yorumları gösterir. **İstatistik** işi üç saatte bir mağazalardan okur, şifreleyip `panel` dalına yazar. Gizli değişkenler: `PANEL_SIFRE` (sayfanın şifresi), `PLAY_RAPOR`, `APPLE_SATICI` (açıklamaları `.github/istatistik.py` başında).
