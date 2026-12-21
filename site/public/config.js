/* Yazboz 101 site ayarları. Tırnakları ve virgülleri silme.
   apiKey depoya yazılmaz: GitHub site yayınlanırken FIREBASE_API_KEY gizli değişkeniyle doldurur. */
window.YAZBOZ_CONFIG = {
  "siteUrl": "https://yazboz101.com",
  "firebase": {
    "apiKey": "__FIREBASE_API_KEY__",
    "databaseURL": "https://yazboz101-359a3-default-rtdb.europe-west1.firebasedatabase.app"
  },
  "android": { "store": "https://play.google.com/store/apps/details?id=com.aygunduz.yazboz101", "apk": "https://github.com/aygunduzalper/yazboz101/raw/main/Yazboz101_1.apk", "package": "com.yazboz101.app", "scheme": "yazboz101" },
  "ios": { "url": "https://apps.apple.com/app/id6838446382" }
};
