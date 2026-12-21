# Mağazalarda yayında olan sürümlere bakar; site/public/surum.json'daki "son" daha eskiyse yükseltir.
# Böylece eski sürümü kullananlar, yeni sürüm mağazada gerçekten yayına girdikten sonra "Yeni sürüm var" kartını görür.
# "min" hiç değiştirilmez. Bir mağazaya ulaşılamazsa o mağaza atlanır (bir şey bozulmaz, sonraki kontrolde yeniden denenir).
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


def google_play():
    from google_play_scraper import app
    return app(PAKET, lang='tr', country='tr').get('version')


def main():
    veri = json.load(open(DOSYA, encoding='utf-8'))
    degisen = []
    for anahtar, oku in (('ios', app_store), ('android', google_play)):
        try:
            v = (oku() or '').strip()
        except Exception as e:  # mağaza yanıt vermedi ya da sayfa değişti
            print(f'{anahtar}: okunamadı ({e})')
            continue
        simdiki = veri[anahtar].get('son', '0')
        print(f'{anahtar}: mağazada {v or "?"}, surum.json {simdiki}')
        if gecerli(v) and sayi(v) > sayi(simdiki):
            veri[anahtar]['son'] = v
            degisen.append(f'{anahtar} {v}')
    if degisen:
        with open(DOSYA, 'w', encoding='utf-8') as f:
            json.dump(veri, f, ensure_ascii=False, indent=2)
            f.write('\n')
    with open(os.environ.get('GITHUB_OUTPUT', os.devnull), 'a') as f:
        f.write(f"degisen={', '.join(degisen)}\n")
    print('Güncellendi: ' + ', '.join(degisen) if degisen else 'Değişiklik yok')


if __name__ == '__main__':
    sys.exit(main())
