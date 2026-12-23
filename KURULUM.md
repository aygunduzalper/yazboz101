# Bir kerelik kurulum

**Yayınla** düğmesinin siteyi güncelleyebilmesi ve Android paketini Google Play'e yükleyebilmesi için GitHub'a bir
Google anahtarı gerekir. Aynı anahtar ikisinde de kullanılır. Aşağıdaki adımlar bir kez yapılır.
(Android imza anahtarı ve App Store anahtarları zaten ekli, onlara dokunma.)

## 1. Firebase anahtarını GitHub'a ekle (site için)

1. Bilgisayarda `Yazboz101-site\yazboz-site` klasörünü aç, adres çubuğuna `cmd` yazıp Enter'a bas.
2. Şunu yaz ve Enter'a bas:
   ```
   firebase init hosting:github
   ```
3. Sorular:
   - Devam etmek istiyor musun → `Y`
   - Proje sorarsa → `yazboz101-359a3`
   - Tarayıcı açılıp GitHub'a giriş isterse giriş yap, izin ver.
   - *For which GitHub repository…* → `aygunduzalper/yazboz101`
   - *Set up the workflow to run a build script…* → `N`
   - *Set up automatic deployment… when a PR is merged?* → `N`
4. En sonda `FIREBASE_SERVICE_ACCOUNT_YAZBOZ101_359A3` adlı gizli değişkeni oluşturduğunu yazar.
   Başka bir ad yazarsa Claude'a söyle.

Klasörde oluşan `.github` alt klasörünü önemseme; depoya gitmiyor.

## 2. Aynı anahtara Google Play izni ver (Android için)

1. Google Play API'sini aç: https://console.cloud.google.com/apis/library/androidpublisher.googleapis.com?project=yazboz101-359a3
   › **Etkinleştir**.
2. Anahtarın e-posta adresini kopyala: https://console.cloud.google.com/iam-admin/serviceaccounts?project=yazboz101-359a3
   › `github-action-…@yazboz101-359a3.iam.gserviceaccount.com` ile başlayan satırdaki adres.
3. Play Console › **Kullanıcılar ve izinler** › **Yeni kullanıcıları davet et**:
   - E-posta: 2. adımdaki adres.
   - **Uygulama izinleri** › **Uygulama ekle** › Yazboz 101 › şu izinleri işaretle:
     - Uygulama bilgilerini görüntüle (salt okunur)
     - Uygulamaları test kanallarına yayınla
     - Üretim kanalına yayınla, cihazları hariç tut ve Play Uygulama İmzalama'yı kullan
     - Mağaza varlığını yönetme (açıklama metinlerinin de kendiliğinden güncellenmesi için)
   - **Kullanıcıyı davet et**.

Google'da bu iznin çalışmaya başlaması birkaç saat sürebilir. O zamana kadar **Yayınla** Android paketini yine derler;
çalıştırmanın **Artifacts** bölümünden indirip Play Console'a elle yükleyebilirsin.

## 3. Bilgisayardaki klasörler

Kurulumdan ve ilk başarılı **Yayınla**'dan sonra bilgisayarda yalnızca şunlar gerekir:

- `GIZLI-anahtarlar`: Android imza anahtarı. **Asla silme**, yedeğini de sakla.
- Logo ve mağaza görselleri (`Yazbız101-logo`, `Yazboz101-guncelleme-1.3.0\magaza-gorselleri`).
- `feedback.txt`

`Yazboz101-site`, `Yazboz101-guncelleme-1.3.0` (görseller dışında) ve `Yazboz101-simge-duzeltme` klasörlerindeki her şey
artık GitHub'da. Bu klasörleri istersen silebilirsin. Site artık `yayinla.bat` ile değil, GitHub'dan güncellenir.

## İsteğe bağlı

- `FIREBASE_API_KEY`: Sitenin `config.js` dosyasındaki `apiKey` değeri. Eklenmezse **Yayınla** bu değeri yayındaki
  yazboz101.com'dan alır. Bu anahtar herkese açıktır ama depoya yazılmaz.
- `PLAY_SERVICE_ACCOUNT_JSON`: Google Play için ayrı bir anahtar kullanmak istersen. Yoksa Firebase anahtarı kullanılır.
