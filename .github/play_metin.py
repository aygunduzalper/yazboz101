# Google Play sayfasını magaza/ klasörüyle eşitler: açıklamalar (play-kisa.txt, play-aciklama.txt), telefon görselleri
# (gorseller/google-play/*.jpg) ve doluysa tanıtım videosunun YouTube adresi (play-video.txt).
# Kullanım: python .github/play_metin.py [gonder]
#   gonder yazılmazsa yalnızca dener: izin var mı, metin farklı mı diye bakar, hiçbir şeyi değiştirmez.
# İzin: Play Console > Kullanıcılar ve izinler > github-action-... > "Mağaza varlığını yönetme" (KURULUM.md)
import glob
import hashlib
import json
import os
import sys

from google.auth.transport.requests import AuthorizedSession
from google.oauth2 import service_account

PAKET, DIL = 'com.aygunduz.yazboz101', 'tr-TR'
TABAN = f'https://androidpublisher.googleapis.com/androidpublisher/v3/applications/{PAKET}/edits'


def oku(yol, sinir):
    m = open(yol, encoding='utf-8').read().strip()
    if len(m) > sinir:
        sys.exit(f'::error::{yol} {len(m)} karakter; en fazla {sinir} olabilir')
    return m


def gorsel_farki(s, ed):
    """Mağazadaki telefon görselleri klasördekilerden farklıysa yüklenecek dosyalar, değilse boş liste"""
    dosyalar = sorted(glob.glob('magaza/gorseller/google-play/*.jpg'))
    if not 2 <= len(dosyalar) <= 8:
        return []
    r = s.get(f'{ed}/listings/{DIL}/phoneScreenshots', timeout=30)
    r.raise_for_status()
    eski = [g.get('sha256') for g in r.json().get('images', [])]
    return [] if eski == [hashlib.sha256(open(d, 'rb').read()).hexdigest() for d in dosyalar] else dosyalar


def gorselleri_yukle(s, ed, dosyalar):
    s.delete(f'{ed}/listings/{DIL}/phoneScreenshots', timeout=30).raise_for_status()
    for d in dosyalar:
        r = s.post(f"{ed.replace('.com/', '.com/upload/', 1)}/listings/{DIL}/phoneScreenshots?uploadType=media",
                   data=open(d, 'rb').read(), headers={'Content-Type': 'image/jpeg'}, timeout=120)
        r.raise_for_status()


def main():
    gonder = 'gonder' in sys.argv[1:]
    yeni = {'shortDescription': oku('magaza/play-kisa.txt', 80), 'fullDescription': oku('magaza/play-aciklama.txt', 4000)}
    v = 'magaza/play-video.txt'
    if os.path.exists(v) and open(v, encoding='utf-8').read().strip():
        yeni['video'] = open(v, encoding='utf-8').read().strip()
    sa = os.environ.get('PLAY_SA')
    if not sa:
        print('::warning::Google Play anahtarı yok; açıklama elle yapıştırılmalı')
        return
    s = AuthorizedSession(service_account.Credentials.from_service_account_info(
        json.loads(sa), scopes=['https://www.googleapis.com/auth/androidpublisher']))
    e = s.post(TABAN, timeout=30)
    e.raise_for_status()
    ed = f"{TABAN}/{e.json()['id']}"
    bitti = False
    try:
        r = s.get(f'{ed}/listings/{DIL}', timeout=30)
        r.raise_for_status()
        eski = r.json()
        if all((eski.get(k) or '').strip().replace('\r\n', '\n') == v for k, v in yeni.items()):
            metin = False
        else:
            metin = True
        resim = gorsel_farki(s, ed)
        if not metin and not resim:
            print('Google Play sayfası zaten güncel')
            return
        p = s.patch(f'{ed}/listings/{DIL}', json=yeni, timeout=30)
        if p.status_code in (401, 403):
            print('::warning::Google Play açıklamasını değiştirme izni yok ("Mağaza varlığını yönetme"). Metin: magaza/play-aciklama.txt')
            return
        p.raise_for_status()
        if not gonder:
            print(f"Google Play: {'metin farklı, ' if metin else ''}{len(resim)} görsel yüklenecek. Yayınla çalışınca güncellenecek (şimdi değişmedi; kaydetme izni ancak gönderirken belli olur)")
            return
        if resim:
            gorselleri_yukle(s, ed, resim)
            print(f'{len(resim)} görsel yüklendi')
        c = s.post(f'{ed}:commit', timeout=60)
        if not c.ok:
            sys.exit(f'::error::Google Play açıklaması kaydedilemedi ({c.status_code}): ' + ' '.join(c.text.split())[:600])
        bitti = True
        print('Google Play sayfası güncellendi, incelemeye gönderildi')
    finally:
        if not bitti:
            s.delete(ed, timeout=30)  # taslak kaydedilmeden silinir


if __name__ == '__main__':
    main()
