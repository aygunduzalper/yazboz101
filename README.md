# Yazboz 101

101 Okey skor uygulaması: https://yazboz101.com

## Depoda ne nerede

| Dosya / klasör | Ne işe yarar |
|---|---|
| `uygulama/index.html` | Uygulamanın kendisi. Site, Android ve iPhone aynı dosyayı kullanır (tek kopya). |
| `surum.txt` | Sürüm numarası (ör. `1.3.1`). Android ve iPhone paketleri bu numarayı alır. |
| `yenilikler.txt` | Mağazadaki "Yenilikler" metni (en fazla 500 karakter). |
| `site/` | yazboz101.com'un geri kalanı: destek, gizlilik sayfaları, simgeler, `surum.json`. |
| `android/`, `ios/` | Telefon uygulamalarının kabukları (kamera, yazı tanıma, bildirim çubuğu vb.). |
| `test/` | Otomatik deneme (Android emülatörü ve iPhone simülatörü). |

## Yeni güncelleme nasıl çıkar

1. Claude değişiklikleri yapar, `surum.txt` ve `yenilikler.txt`'yi günceller ve GitHub'a gönderir.
   **Uygulama denemesi** kendiliğinden çalışır (sonuçlar `test-sonuclari` dalında).
2. Sen: **Actions › Yayınla › Run workflow** › `hepsi` › **Run workflow**. Yaklaşık 15 dakikada:
   - Android paketi Google Play'e yüklenir (taslak). Play Console › Üretim › **İncelemeye gönder**.
   - iPhone paketi App Store Connect'e yüklenir. App Store Connect'te **+ sürüm** (surum.txt'deki numara) ›
     derlemeyi seç › Yenilikler'e `yenilikler.txt`'yi yapıştır › **İncelemeye gönder**.
   - yazboz101.com güncellenir.
3. Mağazalar onaylayınca Claude `site/public/surum.json`'u günceller; sen **Yayınla › `sadece site`** çalıştırırsın.
   Böylece eski sürümü kullananlar "Yeni sürüm var" kartını görür.

Yalnızca sitede bir değişiklik (ör. destek sayfası) varsa: **Yayınla › `sadece site`**.

## Gizli anahtarlar

İmza dosyası, şifreler ve API anahtarları bu depoya konmaz; yalnızca
Settings › Secrets and variables › Actions bölümüne eklenir. Bir kerelik kurulum: [KURULUM.md](KURULUM.md).
