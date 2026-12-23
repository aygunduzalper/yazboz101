# App Store sayfasının görsellerini ve tanıtım videosunu magaza/gorseller/app-store ile eşitler (Yayınla › iPhone işi çalıştırır).
# Kullanım: python .github/apple_magaza.py
#   1) surum.txt'deki sürümü App Store Connect'te açar; önceki sürüm hâlâ incelemedeyse geri çeker (yerine bu gidecek).
#   2) Görseller değiştiyse yükler. Eski görsellerin sonuncusu ancak yeniler yüklenince silinir, sayfa hiç görselsiz kalmaz.
#   3) Video değiştiyse yükler ve Apple'ın işlemesini bekler. İşlenemezse videoyu kaldırır ki incelemeye göndermeyi durdurmasın.
# Gereken: APP_STORE_CONNECT_ISSUER_ID, APP_STORE_CONNECT_KEY_IDENTIFIER, APP_STORE_CONNECT_PRIVATE_KEY
import glob
import hashlib
import os
import sys
import time

import jwt
import requests

APP, TABAN, DIL = '6838446382', 'https://api.appstoreconnect.apple.com', 'tr'
KLASOR = 'magaza/gorseller/app-store'
EKRAN, VIDEO = 'APP_IPHONE_67', 'IPHONE_67'   # 6.9 inç de bu gruptadır; küçük telefonlara Apple kendisi küçültür
KAPAK = '00:00:03:15'                          # videonun durağan görüntüsü: sayılmış ıstaka
DUZENLENIR = ('PREPARE_FOR_SUBMISSION', 'DEVELOPER_REJECTED', 'REJECTED', 'METADATA_REJECTED', 'INVALID_BINARY')
_t = {'v': None, 'son': 0}


def anahtar():
    if time.time() > _t['son'] - 60:
        son = int(time.time()) + 900
        _t.update(son=son, v=jwt.encode({'iss': os.environ['APP_STORE_CONNECT_ISSUER_ID'], 'exp': son, 'aud': 'appstoreconnect-v1'},
                                        os.environ['APP_STORE_CONNECT_PRIVATE_KEY'], algorithm='ES256',
                                        headers={'kid': os.environ['APP_STORE_CONNECT_KEY_IDENTIFIER']}))
    return _t['v']


def istek(yontem, yol, veri=None, **par):
    for k in range(4):
        r = requests.request(yontem, TABAN + yol, params=par or None, json=veri, headers={'Authorization': 'Bearer ' + anahtar()}, timeout=60)
        if r.status_code < 500 and r.status_code != 429:
            break
        time.sleep(5 * (k + 1))
    if not r.ok:
        raise RuntimeError(f'{yontem} {yol} → {r.status_code}: ' + ' '.join(r.text.split())[:500])
    return r.json() if r.content else {}


def govde(tur, ozellik=None, iliski=None, kimlik=None):
    d = {'type': tur}
    if kimlik:
        d['id'] = kimlik
    if ozellik:
        d['attributes'] = ozellik
    if iliski:
        d['relationships'] = {k: {'data': {'type': t, 'id': i}} for k, (t, i) in iliski.items()}
    return {'data': d}


def durum(v):
    a = v['attributes']
    return a.get('appVersionState') or a.get('appStoreState')


def surumler():
    return istek('GET', f'/v1/apps/{APP}/appStoreVersions', **{'filter[platform]': 'IOS', 'limit': 10})['data']


def surumu_ac(no):
    def acik():
        return next((v for v in surumler() if durum(v) in DUZENLENIR), None)

    v = acik()
    if not v:
        bekleyen = istek('GET', '/v1/reviewSubmissions', **{'filter[app]': APP, 'filter[platform]': 'IOS',
                                                            'filter[state]': 'WAITING_FOR_REVIEW,IN_REVIEW,UNRESOLVED_ISSUES'})['data']
        for b in bekleyen:
            print('Önceki gönderim geri çekiliyor:', b['attributes'].get('state'))
            istek('PATCH', f"/v1/reviewSubmissions/{b['id']}", govde('reviewSubmissions', {'canceled': True}, kimlik=b['id']))
        for _ in range(40 if bekleyen else 0):
            time.sleep(5)
            v = acik()
            if v:
                break
    if v:
        if v['attributes']['versionString'] != no:
            istek('PATCH', f"/v1/appStoreVersions/{v['id']}", govde('appStoreVersions', {'versionString': no}, kimlik=v['id']))
        print(f"Sürüm {no} düzenlemeye açık ({durum(v)})")
        return v['id']
    v = istek('POST', '/v1/appStoreVersions', govde('appStoreVersions', {'platform': 'IOS', 'versionString': no, 'releaseType': 'AFTER_APPROVAL'},
                                                    {'app': ('apps', APP)}))['data']
    print(f'Sürüm {no} açıldı')
    time.sleep(10)  # önceki sürümün metin ve görselleri kopyalanıyor
    return v['id']


def yukle(tur, kume_tur, kume, dosya, ek=None):
    b = open(dosya, 'rb').read()
    r = istek('POST', f'/v1/{tur}', govde(tur, {'fileName': os.path.basename(dosya), 'fileSize': len(b), **(ek or {})},
                                          {kume_tur[:-1]: (kume_tur, kume)}))['data']
    for o in r['attributes']['uploadOperations']:
        p = requests.request(o['method'], o['url'], data=b[o['offset']:o['offset'] + o['length']],
                             headers={h['name']: h['value'] for h in o['requestHeaders']}, timeout=300)
        p.raise_for_status()
    istek('PATCH', f"/v1/{tur}/{r['id']}", govde(tur, {'uploaded': True, 'sourceFileChecksum': hashlib.md5(b).hexdigest()}, kimlik=r['id']))
    print('yüklendi:', os.path.basename(dosya))
    return r['id']


def bekle(tur, kimlik, dakika):
    son = time.time() + dakika * 60
    d = '?'
    while time.time() < son:
        a = istek('GET', f'/v1/{tur}/{kimlik}')['data']['attributes']
        d = (a.get('videoDeliveryState') or a.get('assetDeliveryState') or {}).get('state')
        if d in ('COMPLETE', 'FAILED'):
            break
        time.sleep(10)
    return d


def kumeler(dil, ad, tur_alani, ic):
    r = istek('GET', f'/v1/appStoreVersionLocalizations/{dil}/{ad}', limit=50)['data']
    return [(k['id'], k['attributes'][tur_alani], istek('GET', f"/v1/{ad}/{k['id']}/{ic}", limit=20)['data']) for k in r]


def ozet(dosya):
    return hashlib.md5(open(dosya, 'rb').read()).hexdigest()


def gorseller(dil):
    dosyalar = sorted(glob.glob(f'{KLASOR}/*.jpg'))
    if not 1 <= len(dosyalar) <= 10:
        print(f'Görsel sayısı {len(dosyalar)}; dokunulmadı')
        return
    hepsi = kumeler(dil, 'appScreenshotSets', 'screenshotDisplayType', 'appScreenshots')
    kume, eski = next(((k, e) for k, t, e in hepsi if t == EKRAN), (None, []))
    if [e['attributes'].get('sourceFileChecksum') for e in eski] == [ozet(d) for d in dosyalar]:
        print('Görseller zaten güncel')
    else:
        if not kume:
            kume = istek('POST', '/v1/appScreenshotSets', govde('appScreenshotSets', {'screenshotDisplayType': EKRAN},
                                                                {'appStoreVersionLocalization': ('appStoreVersionLocalizations', dil)}))['data']['id']
        while eski and len(eski) + len(dosyalar) > 10:
            istek('DELETE', f"/v1/appScreenshots/{eski.pop()['id']}")
        yeni = [yukle('appScreenshots', 'appScreenshotSets', kume, d) for d in dosyalar]
        for y, d in zip(yeni, dosyalar):
            if bekle('appScreenshots', y, 5) != 'COMPLETE':
                raise RuntimeError(f'Apple görseli kabul etmedi: {d}')
        for e in eski:
            istek('DELETE', f"/v1/appScreenshots/{e['id']}")
        istek('PATCH', f'/v1/appScreenshotSets/{kume}/relationships/appScreenshots', {'data': [{'type': 'appScreenshots', 'id': y} for y in yeni]})
        print(f'{len(yeni)} görsel yenilendi')
    for k, t, _ in hepsi:  # eski ekranlı başka iPhone boyları kalmasın
        if t.startswith('APP_IPHONE') and t != EKRAN:
            istek('DELETE', f'/v1/appScreenshotSets/{k}')
            print('eski boy kaldırıldı:', t)


def video(dil):
    dosya = f'{KLASOR}/video.mp4'
    if not os.path.exists(dosya):
        return
    hepsi = kumeler(dil, 'appPreviewSets', 'previewType', 'appPreviews')
    kume, eski = next(((k, e) for k, t, e in hepsi if t == VIDEO), (None, []))
    if len(eski) == 1 and eski[0]['attributes'].get('sourceFileChecksum') == ozet(dosya):
        print('Video zaten güncel')
        return
    if not kume:
        kume = istek('POST', '/v1/appPreviewSets', govde('appPreviewSets', {'previewType': VIDEO},
                                                         {'appStoreVersionLocalization': ('appStoreVersionLocalizations', dil)}))['data']['id']
    for e in eski:
        istek('DELETE', f"/v1/appPreviews/{e['id']}")
    y = None
    try:
        y = yukle('appPreviews', 'appPreviewSets', kume, dosya, {'mimeType': 'video/mp4', 'previewFrameTimeCode': KAPAK})
        d = bekle('appPreviews', y, 25)
        if d != 'COMPLETE':
            raise RuntimeError(f'Apple videoyu 25 dakikada hazırlamadı (durum: {d})')
        print('Video hazır')
    except Exception as h:
        if y:
            istek('DELETE', f'/v1/appPreviews/{y}')
        print(f'::warning::Tanıtım videosu bu sürüme eklenmedi: {h}')


def main():
    surum = surumu_ac(open('surum.txt', encoding='utf-8').read().strip())
    diller = istek('GET', f'/v1/appStoreVersions/{surum}/appStoreVersionLocalizations', limit=50)['data']
    if not diller:
        raise RuntimeError('Sürümün dili yok')
    for d in [x for x in diller if x['attributes']['locale'] == DIL] or diller[:1]:
        gorseller(d['id'])
        video(d['id'])


if __name__ == '__main__':
    sys.exit(main())
