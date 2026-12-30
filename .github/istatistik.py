# İndirme sayılarını, puanları ve yorumları mağazalardan toplar; yazboz101.com/panel sayfası bunları gösterir.
# Yalnızca okur, mağazalarda hiçbir şeyi değiştirmez. Uygulamadan ya da kullanıcıdan veri toplamaz.
# Bu depo herkese açık: sonuç şifrelenip "panel" dalına yazılır, günlüğe (log) hiçbir sayı basılmaz.
# Şifreyi yazboz sahibi belirler; yalnızca GitHub Secrets'ta durur. Gizli değişkenler:
#   PANEL_SIFRE    sayfayı açan şifre (eklenmemişse hiçbir şey yapılmaz)
#   PLAY_RAPOR     Play Console > Raporları indir > Cloud Storage URI (yoksa Android indirmeleri "bağlı değil")
#   APPLE_SATICI   App Store Connect satıcı (vendor) numarası (yoksa iPhone indirmeleri "bağlı değil")
# Kullanım: python .github/istatistik.py veri.json     (dosya varsa eski günler korunur, üstüne eklenir)
import base64
import csv
import datetime as dt
import gzip
import io
import json
import os
import re
import sys
import time

import jwt
import requests
from cryptography.exceptions import InvalidTag
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.kdf.pbkdf2 import PBKDF2HMAC

APP, PAKET = '6838446382', 'com.aygunduz.yazboz101'
ILK_AY, ILK_GUN = (2026, 12), dt.date(2026, 12, 15)


class Hata(Exception):
    pass


def anahtar(tuz):
    return PBKDF2HMAC(hashes.SHA256(), 32, tuz, 600000).derive(os.environ['PANEL_SIFRE'].strip().encode())


def oku(dosya):
    """Önceki kaydı açar: (veri, tuz). Şifre değiştiyse baştan başlanır; sayılar mağazalardan yeniden okunur."""
    try:
        k = json.load(open(dosya))
        tuz, b = base64.b64decode(k['tuz']), base64.b64decode(k['d'])
        return json.loads(gzip.decompress(AESGCM(anahtar(tuz)).decrypt(b[:12], b[12:], None))), tuz
    except (FileNotFoundError, KeyError, InvalidTag):
        return {'android': {'gun': {}}, 'ios': {'gun': {}}, 'yorum': {}}, os.urandom(16)


def yaz(dosya, veri, tuz):
    n = os.urandom(12)
    ham = gzip.compress(json.dumps(veri, ensure_ascii=False, separators=(',', ':')).encode())
    json.dump({'tuz': base64.b64encode(tuz).decode(), 'd': base64.b64encode(n + AESGCM(anahtar(tuz)).encrypt(n, ham, None)).decode()}, open(dosya, 'w'))


def google(kapsam):
    from google.auth.transport.requests import AuthorizedSession
    from google.oauth2 import service_account
    return AuthorizedSession(service_account.Credentials.from_service_account_info(
        json.loads(os.environ['SA']), scopes=['https://www.googleapis.com/auth/' + kapsam]))


def apple(yol, **par):
    son = int(time.time()) + 600
    t = jwt.encode({'iss': os.environ['ASC_ISSUER_ID'], 'exp': son, 'aud': 'appstoreconnect-v1'}, os.environ['ASC_PRIVATE_KEY'],
                   algorithm='ES256', headers={'kid': os.environ['ASC_KEY_ID']})
    return requests.get('https://api.appstoreconnect.apple.com' + yol, params=par or None, headers={'Authorization': 'Bearer ' + t}, timeout=60)


def tamam(r):
    if not r.ok:
        raise Hata(f'yanıt {r.status_code}')
    return r


def sayi(s):
    try:
        return int(float(s))
    except (TypeError, ValueError):
        return None


# ---------- Google Play ----------
def play_dosya(s, kova, yol):
    r = s.get(f'https://storage.googleapis.com/storage/v1/b/{kova}/o/{requests.utils.quote(yol, safe="")}', params={'alt': 'media'}, timeout=60)
    if r.status_code == 404:
        return []
    ham = tamam(r).content
    metin = ham.decode('utf-16' if ham[:2] in (b'\xff\xfe', b'\xfe\xff') else 'utf-8-sig')
    return list(csv.DictReader(io.StringIO(metin)))


def play_sayilar(d, kova):
    """Aylık rapor dosyaları; Google günleri 3-7 gün gecikmeyle ekler."""
    s, a = google('devstorage.read_only'), d['android']
    bugun, (y, m) = dt.date.today(), ILK_AY
    aylar = []
    while (y, m) <= (bugun.year, bugun.month):
        aylar.append(f'{y}{m:02d}')
        y, m = (y + 1, 1) if m == 12 else (y, m + 1)
    for ay in aylar[-2:] if a['gun'] else aylar:
        for r in play_dosya(s, kova, f'stats/installs/installs_{PAKET}_{ay}_overview.csv'):
            al = lambda *adlar: next((sayi(r[k]) for k in adlar if r.get(k) not in (None, '')), None)
            a['gun'][r['Date']] = {'yeni': al('Daily User Installs') or 0, 'silen': al('Daily User Uninstalls') or 0,
                                   'toplam': al('Total User Installs'), 'yuklu': al('Active Device Installs', 'Installs on active devices')}
        for r in play_dosya(s, kova, f'stats/ratings/ratings_{PAKET}_{ay}_overview.csv'):
            try:
                a['puan'] = round(float(r['Total Average Rating']), 2) or a.get('puan')
            except (KeyError, ValueError):
                pass
    a['bagli'] = True


def play_yorumlar(d):
    """Google bu yoldan yalnızca son bir haftanın yorumlarını verir; eskileri burada birikir."""
    r = tamam(google('androidpublisher').get(
        f'https://androidpublisher.googleapis.com/androidpublisher/v3/applications/{PAKET}/reviews', params={'maxResults': 100}, timeout=60))
    for y in r.json().get('reviews', []):
        k = next((c['userComment'] for c in y.get('comments', []) if 'userComment' in c), None)
        if k:
            d['yorum']['a' + y['reviewId']] = {'p': 'android', 'puan': k.get('starRating'), 'ad': y.get('authorName', ''), 'metin': k.get('text', '').strip(),
                                               'tarih': dt.datetime.fromtimestamp(int(k['lastModified']['seconds']), dt.timezone.utc).date().isoformat()}


# ---------- App Store ----------
def apple_sayilar(d, satici):
    """Günlük satış raporu; ücretsiz indirmeler de 'Units' sütununda. Apple bir gün gecikmeyle verir."""
    i, bugun = d['ios'], dt.date.today()
    gun = ILK_GUN
    while gun < bugun:
        t = gun.isoformat()
        if t not in i['gun'] or gun >= bugun - dt.timedelta(days=4):
            r = apple('/v1/salesReports', **{'filter[frequency]': 'DAILY', 'filter[reportSubType]': 'SUMMARY', 'filter[reportType]': 'SALES',
                                             'filter[vendorNumber]': satici, 'filter[reportDate]': t})
            if r.status_code == 404:                       # o gün hiç indirme yok ya da rapor henüz hazır değil
                if gun < bugun - dt.timedelta(days=2):
                    i['gun'].setdefault(t, {'yeni': 0})
            else:
                satir = csv.DictReader(io.StringIO(gzip.decompress(tamam(r).content).decode('utf-8')), delimiter='\t')
                # 1 ile başlayan ürün türü ilk indirme; 3 yeniden indirme, 7 güncelleme (bunlar sayılmaz)
                i['gun'][t] = {'yeni': sum(sayi(x.get('Units')) or 0 for x in satir
                                           if x.get('Apple Identifier') == APP and x.get('Product Type Identifier', '').startswith('1'))}
        gun += dt.timedelta(days=1)
    i['bagli'] = True


def apple_yorumlar(d):
    for y in tamam(apple(f'/v1/apps/{APP}/customerReviews', limit=100, sort='-createdDate')).json()['data']:
        o = y['attributes']
        d['yorum']['i' + y['id']] = {'p': 'ios', 'puan': o['rating'], 'ad': o.get('reviewerNickname') or '', 'baslik': o.get('title') or '',
                                     'metin': o.get('body') or '', 'tarih': o['createdDate'][:10]}


def apple_puan(d):
    r = tamam(requests.get('https://itunes.apple.com/lookup', params={'id': APP, 'country': 'tr', 't': int(time.time())}, timeout=30)).json()['results'][0]
    d['ios'].update(puan=round(r.get('averageUserRating') or 0, 2) or None, oy=r.get('userRatingCount') or 0)


def main(dosya):
    d, tuz = oku(dosya)
    kova = re.search(r'pubsite_prod\w*', os.environ.get('PLAY_RAPOR', ''))
    satici = os.environ.get('APPLE_SATICI', '').strip()
    isler = [('App Store puanı', lambda: apple_puan(d)), ('App Store yorumları', lambda: apple_yorumlar(d)), ('Google Play yorumları', lambda: play_yorumlar(d))]
    if kova:
        isler.append(('Google Play indirmeleri', lambda: play_sayilar(d, kova.group(0))))
    if satici:
        isler.append(('App Store indirmeleri', lambda: apple_sayilar(d, satici)))
    d['hata'] = []
    for ad, f in isler:
        try:
            f()
            print(ad + ': tamam')
        except Exception as e:                             # biri okunamazsa diğerleri yine güncellenir
            d['hata'].append(ad)
            print(f"::warning::{ad} okunamadı ({e if isinstance(e, Hata) else type(e).__name__})")
    d['an'] = dt.datetime.now(dt.timezone.utc).isoformat(timespec='seconds')
    yaz(dosya, d, tuz)


if __name__ == '__main__':
    main(sys.argv[1])
