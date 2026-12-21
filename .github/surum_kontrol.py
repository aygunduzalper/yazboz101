# App Store'da yayında olan sürüme bakar; site/public/surum.json'daki "son" daha eskiyse yükseltir.
# Böylece eski sürümü kullananlar, yeni sürüm mağazada gerçekten yayına girdikten sonra "Yeni sürüm var" kartını görür.
# Android: Google Play sürüm numarasını açıkça göstermiyor. Google incelemesi Apple'dan hızlı bittiği için kural şu:
#   iPhone'da X yayına girince, Google Play üretim kanalında X adlı bir sürüm de varsa Android'in "son"u da X olur.
#   (Yayınla, Play'deki sürüme surum.txt'deki numarayı ad olarak verir.) Yalnızca iPhone'a çıkan bir sürümde Android değişmez.
# "min" hiç değiştirilmez. Bir yere ulaşılamazsa o adım atlanır (bir şey bozulmaz, sonraki kontrolde yeniden denenir).
import json
import os
import re
import sys
import time
import urllib.request

DOSYA = 'site/public/surum.json'
APPLE_ID = '6838446382'
PAKET = 'com.aygunduz.yazboz101'


def sayi(v):
    return [int(x) for x in v.split('.')]


def gecerli(v):
    return isinstance(v, str) and re.fullmatch(r'\d+(\.\d+){1,3}', v.strip() or '') is not None


def app_store():
    u = f'https://itunes.apple.com/lookup?id={APPLE_ID}&country=tr&t={int(time.time())}'
    with urllib.request.urlopen(u, timeout=20) as r:
        d = json.load(r)
    return (d.get('results') or [{}])[0].get('version')


def play_uretimde_mi(v):
    """Google Play üretim kanalında adı v olan, gönderilmiş (taslak olmayan) bir sürüm var mı? Hiçbir şeyi değiştirmez."""
    sa = os.environ.get('PLAY_SA')
    if not sa:
        raise RuntimeError('Google Play anahtarı yok')
    from google.oauth2 import service_account
    from google.auth.transport.requests import AuthorizedSession
    cr = service_account.Credentials.from_service_account_info(
        json.loads(sa), scopes=['https://www.googleapis.com/auth/androidpublisher'])
    s = AuthorizedSession(cr)
    taban = f'https://androidpublisher.googleapis.com/androidpublisher/v3/applications/{PAKET}/edits'
    e = s.post(taban, timeout=30)
    e.raise_for_status()
    eid = e.json()['id']
    try:
        t = s.get(f'{taban}/{eid}/tracks/production', timeout=30)
        t.raise_for_status()
        surumler = t.json().get('releases', [])
        print('android: Play üretim kanalı: ' + ', '.join(f"{r.get('name')} ({r.get('status')})" for r in surumler))
        return any(r.get('name') == v and r.get('status') in ('completed', 'inProgress') for r in surumler)
    finally:
        s.delete(f'{taban}/{eid}', timeout=30)  # açılan düzenleme taslağı kaydedilmeden silinir


def main():
    veri = json.load(open(DOSYA, encoding='utf-8'))
    degisen = []
    try:
        v = (app_store() or '').strip()
        print(f'ios: App Store\'da {v or "?"}, surum.json {veri["ios"]["son"]}')
        if gecerli(v) and sayi(v) > sayi(veri['ios']['son']):
            veri['ios']['son'] = v
            degisen.append(f'ios {v}')
    except Exception as e:  # App Store yanıt vermedi
        print(f'ios: okunamadı ({e})')

    ios_son, and_son = veri['ios']['son'], veri['android']['son']
    print(f'android: surum.json {and_son}')
    if sayi(ios_son) > sayi(and_son):
        try:
            if play_uretimde_mi(ios_son):
                veri['android']['son'] = ios_son
                degisen.append(f'android {ios_son}')
            else:
                print(f'android: Play üretim kanalında {ios_son} yok; Android değişmedi')
        except Exception as e:
            print(f'android: Google Play\'e bakılamadı ({e})')
    elif os.environ.get('GITHUB_EVENT_NAME') in ('push', 'workflow_dispatch'):
        # Elle ya da değişiklikle çalışınca Google Play bağlantısını da dene (yalnızca okur)
        try:
            print('android: Play bağlantısı ' + ('çalışıyor' if play_uretimde_mi(and_son) is not None else '?'))
        except Exception as e:
            print(f'android: Google Play\'e bakılamadı ({e})')
    if degisen:
        with open(DOSYA, 'w', encoding='utf-8') as f:
            json.dump(veri, f, ensure_ascii=False, indent=2)
            f.write('\n')
    with open(os.environ.get('GITHUB_OUTPUT', os.devnull), 'a') as f:
        f.write(f"degisen={', '.join(degisen)}\n")
    print('Güncellendi: ' + ', '.join(degisen) if degisen else 'Değişiklik yok')


if __name__ == '__main__':
    sys.exit(main())
