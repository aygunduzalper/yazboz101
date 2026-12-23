// Yazboz 101 otomatik deneme senaryosu.
// Uygulamanın içinde (Android WebView / iPhone WKWebView) çalışır; ilk açılıştan bir oyunun birkaç eline kadar
// gerçek kullanıcı gibi düğmelere basar, her adımda ekran görüntüsü ister ve sonucu JSON metni olarak döndürür.
// Sürücüler: test/android.mjs (emülatör) ve WebViewController.swift'teki DEBUG bölümü (simülatör).
(function () {
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const $ = q => document.querySelector(q);
  const vis = el => !!el && !el.hidden && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';
  const S = '#sheetRoot .ov:not([hidden]) ';

  async function waitFor(fn, ms, label) {
    const t = Date.now();
    while (Date.now() - t < ms) {
      try { const v = fn(); if (v) return v; } catch (e) { /* tekrar dene */ }
      await sleep(100);
    }
    throw new Error('bekleme süresi doldu: ' + label);
  }
  async function tap(q, label) {
    const el = await waitFor(() => { const e = $(q); return vis(e) && e; }, 6000, label || q);
    el.click();
    await sleep(200);
    return el;
  }

  window.__ybShotWait = {};
  window.__ybShotDone = n => { const r = window.__ybShotWait[n]; delete window.__ybShotWait[n]; if (r) r(); };

  window.__ybRun = async function (platform, shotFn) {
    const R = { platform, ok: true, adimlar: [], hatalar: [], bilgi: {} };
    const t0 = performance.now();
    const ce = console.error;
    console.error = function () { R.hatalar.push(Array.prototype.map.call(arguments, String).join(' ')); return ce.apply(console, arguments); };
    window.addEventListener('error', e => R.hatalar.push('hata: ' + e.message + ' @' + e.filename + ':' + e.lineno));

    const adim = (ad, ek) => R.adimlar.push(Object.assign({ ad, ms: Math.round(performance.now() - t0) }, ek || {}));
    const shot = name => new Promise(res => {
      window.__ybShotWait[name] = res;
      try { shotFn(name); } catch (e) { res(); }
      setTimeout(res, 8000);
    });
    const run = async (ad, fn) => {
      try { await fn(); adim(ad); }
      catch (e) { R.ok = false; adim(ad, { hata: String((e && e.message) || e) }); }
    };

    R.bilgi.tarayici = navigator.userAgent;
    R.bilgi.ekran = innerWidth + 'x' + innerHeight + ' @' + devicePixelRatio + 'x';

    await run('ilk ekran geldi', () => waitFor(() => vis($('#onb')) || $('[data-act=newgame]') || $('[data-act=resume]'), 15000, 'ilk ekran'));
    R.bilgi.ilkEkranMs = Math.round(performance.now()); // sayfanın yüklenmeye başlamasından beri
    await shot('01-acilis');

    if (vis($('#onb'))) {
      await run('tanıtım', async () => {
        for (let i = 0; i < 8 && vis($('#onb')); i++) {
          const nx = $('#onb [data-o=next]');
          if (!nx) break;
          nx.click();
          await sleep(350);
          if (i === 0) await shot('02-tanitim');
        }
      });
    }

    await run('ana sayfa', () => waitFor(() => $('[data-act=newgame]'), 6000, 'yeni oyun düğmesi'));
    await shot('03-ana-sayfa');

    // Eşli masa: karşılıklı oturanlar eş, takım adı iki isimden kendiliğinden çıkar
    await run('eşli kurulum', async () => {
      await tap('[data-act=newgame]');
      await tap('[data-act=mode][data-v=esli]');
      ['Ali', 'Ayşe', 'Mehmet', 'Zeynep'].forEach((n, i) => {
        const f = $('#nm-' + i);
        f.value = n; f.dispatchEvent(new Event('input', { bubbles: true }));
      });
      const ad = [0, 1].map(t => $('#tk-' + t).textContent).join(' / ');
      if (ad !== 'Ali – Mehmet / Ayşe – Zeynep') throw new Error('takım adları: ' + ad);
      await shot('17-esli-kurulum');
      await tap('[data-act=mode][data-v=tekli]');
      await tap('[data-act=home]');
    });
    await run('yeni oyun kurulumu', async () => {
      await tap('[data-act=newgame]');
      if ($('[data-act=mode].on').dataset.v !== 'tekli') await tap('[data-act=mode][data-v=tekli]');
      ['Ali', 'Ayşe', 'Mehmet', 'Zeynep'].forEach((n, i) => {
        const f = $('#nm-' + i);
        if (f) { f.value = n; f.dispatchEvent(new Event('input', { bubbles: true })); }
      });
    });
    const dagitan = () => [...document.querySelectorAll('.trow .tt')].findIndex(t => t.querySelector('.dgt'));
    await run('dolu masa', () => {
      if (document.querySelectorAll('.masa .seat input').length !== 4) throw new Error('masada dört oyuncu yok');
      if ($('.masa [data-act=addp]')) throw new Error('masa doluyken oyuncu ekle görünüyor');
    });
    await shot('04-kurulum');

    await run('oyunu başlat', async () => {
      await tap('[data-act=start]');
      await waitFor(() => vis($(S + '.sec .seat')), 4000, 'ilk kim dağıtıyor sorusu');
      await sleep(300);
      await shot('18-ilk-dagitan');
      await tap(S + '.sec [data-i="0"]');
    });
    await sleep(500);
    if (vis($('#coach'))) {
      await shot('05-ipucu');
      await run('ipucunu geç', () => tap('#coach [data-c=skip]'));
    }

    const eller = [[-101, 87, 202, 54], [63, 0, 41, 118], [-202, 72, 95, 38]];
    for (let h = 0; h < eller.length; h++) {
      await run((h + 1) + '. el girişi', async () => {
        await tap('[data-act=el]');
        for (const v of eller[h]) {
          if (v < 0) await tap(S + '.kp [data-k=minus]');
          for (const ch of String(Math.abs(v))) await tap(S + `.kp [data-k="${ch}"]`);
          await tap(S + '.kp [data-k=go]');
        }
        if (h === 0) await shot('06-el-gir');
        await tap(S + '[data-a=save]');
        await sleep(300);
      });
    }
    await shot('07-oyun');
    await run('dağıtan sırası', async () => { // ilk dağıtan Ali, 3 el yazıldı: 4. eli Zeynep dağıtır
      if (dagitan() !== 3) throw new Error('dağıtan 4. sırada olmalıydı, bulunan: ' + (dagitan() + 1));
    });
    await sleep(1500);
    try { R.bilgi.canli = window.ybDurum ? window.ybDurum() : { hata: 'ybDurum yok (eski sürüm)' }; }
    catch (e) { R.bilgi.canli = { hata: 'okunamadı: ' + e.message }; }

    await run('ceza penceresi', async () => {
      await tap('[data-act=ceza]');
      await sleep(300);
      await shot('08-ceza');
      closeAll();
      await sleep(300);
    });

    await run('paylaş penceresi', async () => {
      await tap('[data-act=share]');
      const t = Date.now();
      R.bilgi.canliPaylasim = await waitFor(() => $(S + '.qrbox svg') ? 'açık' : null, 10000, 'QR kodu').catch(() => 'yok');
      R.bilgi.canliPaylasimMs = Date.now() - t;
      await shot('09-paylas');
      closeAll();
      await sleep(300);
    });

    await run('ayarlar', async () => {
      await tap('[data-act=menu]');
      await tap(S + '[data-a=settings]');
      await sleep(300);
      await shot('10-ayarlar');
      closeAll();
    });

    const bitir = async () => {
      await tap('[data-act=menu]');
      await tap(S + '[data-a=end]');
      await tap(S + '[data-a=yes]');
      await waitFor(() => vis($('#win')), 4000, 'kazanan ekranı');
    };
    await run('biten oyuna devam et', async () => {
      await bitir();
      await tap('#win [data-w=ok]');
      await sleep(400);
      if ($(S + '[data-a=extra]')) throw new Error('erken biten oyunda uzatma düğmesi görünüyor');
      closeAll();
      await sleep(400);
      if ($('.yz .addc')) throw new Error('biten oyunda el girilebiliyor');
      await tap('.extr [data-act=unend]');
      await waitFor(() => $('.yz .addc'), 3000, 'devam eden oyunda el girme');
      if (dagitan() !== 3) throw new Error('devam edince dağıtan değişti');
    });

    await run('oyunu erken bitir', async () => {
      await bitir();
      await sleep(900);
      await shot('11-kazanan');
      await tap('#win [data-w=ok]');
      await sleep(400);
      await shot('15-sonuclar');
    });

    let resim = null;
    await run('sonuç resmi', async () => {
      if (!vis($(S + '[data-a=resim]'))) throw new Error('Paylaş düğmesi yok');
      resim = await window.ybSonucResmi();
      R.bilgi.sonucResmi = resim ? Math.round(resim.length / 1024) + ' KB' : 'yok';
      if (!resim || resim.length < 40000) throw new Error('resim çizilemedi');
    });

    await run('aynı oyuncularla yeni oyun', async () => {
      const once = window.ybDurum().kod;
      await tap(S + '[data-a=again]');
      await waitFor(() => $('.yz .addc') || $('[data-act=el]'), 4000, 'yeni oyun tablosu');
      const d = window.ybDurum();
      if (d.kod !== once || d.gorunum !== 'game') throw new Error('masa kodu değişti ya da oyun açılmadı');
      if (dagitan() !== 3) throw new Error('yeni oyunda dağıtma sırası kaldığı yerden sürmedi');
      if (!d.ekranAcik) throw new Error('oyun ekranında ekranı açık tutma çalışmıyor');
      await sleep(300);
      closeAll();
    });

    await run('oyun geçmişi', async () => {
      await tap('[data-act=home]');
      await tap('[data-act=hist]');
      await sleep(300);
      await shot('12-gecmis');
      await tap('[data-act=htab][data-v=stats]');
      await sleep(300);
      await shot('13-istatistik');
      await tap('[data-act=home]');
    });

    // Kodu elle yazarak masaya katılma (iPhone'da eskiden ana menüye atıyordu). Olmayan bir kod: izleyici ekranında kalmalı.
    await run('kodla masaya katılma', async () => {
      await sleep(300);
      if (!$('[data-act=join]')) { R.bilgi.kodlaKatilma = 'atlandı: canlı paylaşım ayarı yok'; return; }
      await tap('[data-act=join]');
      const inp = await waitFor(() => $(S + '#joincode'), 4000, 'kod kutusu');
      inp.value = 'ZQ9X'; inp.dispatchEvent(new Event('input', { bubbles: true }));
      await tap(S + '[data-a=go]');
      await sleep(2500);
      const d = window.ybDurum ? window.ybDurum() : {};
      R.bilgi.kodlaKatilma = { rol: d.rol, katilim: d.katilim, izleyici: d.izleyici };
      await shot('14-kodla-katil');
      if (d.rol !== 'viewer' || d.katilim !== 'ZQ9X') throw new Error('kod girilince izleyici ekranında kalmadı (rol: ' + d.rol + ')');
      await tap('[data-act=home]');
      await sleep(400);
    });

    // En son, telefonun kendi pencereleri (uygulamanın üstünde açılır, ekran görüntüsünde görünür):
    // Android'de puan penceresi (emülatörde Play olmadığı için açılmaz, uygulama kapanmamalı) ve paylaş menüsü;
    // iPhone'da puan penceresi (simülatörde her zaman açılır). iPhone paylaş menüsü 1.4.0'da denendi.
    if (resim && platform !== 'web') {
      await run('telefonun pencereleri', async () => {
        if (window.YazbozAndroid) {
          window.YazbozAndroid.review();
          await sleep(3000);
          window.YazbozAndroid.shareImage(resim);
        } else window.webkit.messageHandlers.yazboz.postMessage({ cmd: 'review' });
        await sleep(3500);
        await shot('16-paylas-menusu');
      });
    }

    R.bilgi.toplamMs = Math.round(performance.now() - t0);
    console.error = ce;
    return JSON.stringify(R);
  };
})();
