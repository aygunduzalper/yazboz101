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

    // Ayarlar > Oturma düzeni: iki kişi yer değişir, puan kişiyle gider, bu eli dağıtan aynı kişi kalır
    await run('oturma düzeni', async () => {
      const oku = () => [...document.querySelectorAll('.trow .ttw')].map(t => [t.querySelector('.t').textContent, t.querySelector('.v').textContent, !!t.querySelector('.dgt')].join(':'));
      const once = oku();
      const degis = async (a, b) => {
        await tap('[data-act=menu]');
        await tap(S + '[data-a=settings]');
        await tap(S + '[data-a=otur]');
        await tap(S + `.masa [data-i="${a}"]`);
        await tap(S + `.masa [data-i="${b}"]`);
        if (a === 0) await shot('19-oturma');
        await tap(S + '[data-a=ok]');
        await sleep(300);
      };
      await degis(0, 3);
      const ara = oku();
      if (ara[0] !== once[3] || ara[3] !== once[0] || ara[1] !== once[1]) throw new Error('yerler: ' + ara.join(' / '));
      await degis(3, 0);
      if (oku().join() !== once.join()) throw new Error('eski yerlerine dönmediler');
    });

    const bitir = async () => {
      await tap('[data-act=menu]');
      await tap(S + '[data-a=end]');
      await tap(S + '[data-a=yes]');
      await waitFor(() => vis($('#win')), 4000, 'kazanan ekranı');
    };
    await run('biten oyuna devam et', async () => {
      await bitir();
      if ($('#win [data-w=uzat]').textContent !== 'Oyuna devam et') throw new Error('erken biten oyunda "Oyuna devam et" yok');
      await tap('#win [data-w=kapat]');
      await sleep(400);
      if (vis($('#win'))) throw new Error('oyun sonu ekranı kapanmadı');
      if ($('.yz .addc')) throw new Error('biten oyunda el girilebiliyor');
      await tap('.extr [data-act=unend]');
      await waitFor(() => $('.yz .addc'), 3000, 'devam eden oyunda el girme');
      if (dagitan() !== 3) throw new Error('devam edince dağıtan değişti');
    });

    await run('kayıtlar', async () => {
      await tap('#top [data-act=edit]');
      await waitFor(() => $(S + '.rec'), 3000, 'kayıt listesi');
      closeAll();
      await sleep(200);
    });

    await run('oyunu erken bitir', async () => {
      await bitir();
      await sleep(900);
      await shot('11-kazanan');
      if (document.querySelectorAll('#win .fin-r').length !== 4) throw new Error('sıralamada dört oyuncu yok');
      await tap('#win [data-w=kapat]');
      await sleep(400);
      await shot('15-biten-oyun');
      if (!vis($('.bitti [data-act=nextg]'))) throw new Error('biten oyunda "Yeni oyun" düğmesi yok');
    });

    let resim = null;
    await run('sonuç resmi', async () => {
      if (!vis($('.bitti [data-act=sharer]'))) throw new Error('Paylaş düğmesi yok');
      resim = await window.ybSonucResmi();
      R.bilgi.sonucResmi = resim ? Math.round(resim.length / 1024) + ' KB' : 'yok';
      if (!resim || resim.length < 40000) throw new Error('resim çizilemedi');
    });

    await run('aynı oyuncularla yeni oyun', async () => {
      const once = window.ybDurum().kod;
      await tap('.bitti [data-act=nextg]');
      await waitFor(() => $('.yz .addc'), 4000, 'yeni oyun tablosu');
      await tap('#toast button'); // Geri al: biten oyuna dönülür
      await waitFor(() => $('.bitti') && !$('.yz .addc'), 3000, 'geri alınca biten oyun');
      await tap('.bitti [data-act=nextg]');
      await waitFor(() => $('.yz .addc'), 4000, 'yeniden yeni oyun tablosu');
      const d = window.ybDurum();
      if (d.kod !== once || d.gorunum !== 'game') throw new Error('masa kodu değişti ya da oyun açılmadı');
      if (dagitan() !== 3) throw new Error('yeni oyunda dağıtma sırası kaldığı yerden sürmedi');
      if (!d.ekranAcik) throw new Error('oyun ekranında ekranı açık tutma çalışmıyor');
      await sleep(300);
      closeAll();
    });

    // 2 galibiyetli eşli seri: ara oyunda küçük kutu, seri bitince özet ekranı
    await run('eşli seri', async () => {
      await tap('[data-act=home]');
      await tap('[data-act=newgame]');
      await tap('[data-act=mode][data-v=esli]');
      ['Ali', 'Ayşe', 'Mehmet', 'Zeynep'].forEach((n, i) => { const f = $('#nm-' + i); f.value = n; f.dispatchEvent(new Event('input', { bubbles: true })); });
      await tap('[data-act=seri][data-v="2"]');
      for (let i = 0; i < 12; i++) $('[data-act="base-"]').click(); // 1 + 1 el
      await tap('[data-act=start]');
      await tap(S + '.sec [data-i="0"]');
      const el = async () => {
        await tap('.yz .addc');
        await tap(S + '.kp [data-k=minus]');
        for (const ch of '101') await tap(S + `.kp [data-k="${ch}"]`);
        await tap(S + '.kp [data-k=go]');
        for (const ch of '202') await tap(S + `.kp [data-k="${ch}"]`);
        await tap(S + '.kp [data-k=go]');
        await tap(S + '[data-a=save]');
        await sleep(300);
      };
      await el(); await el();
      await waitFor(() => vis($('#win .wc')), 4000, 'ara oyun kutusu');
      await sleep(600);
      await shot('20-seri-ara');
      await tap('#win [data-w=kapat]');
      await tap('.extr [data-act=seribit]');
      await tap(S + '[data-a=no]');
      await tap('.bitti [data-act=nextg]');
      await waitFor(() => vis($('.sskor')) && /1 – 0/.test($('.sskor').textContent), 4000, 'seri skoru 1 – 0');
      await el(); await el();
      await waitFor(() => vis($('#win .fin-o.seri')) && /2 – 0/.test($('#win .fin-s').textContent), 4000, 'seri özeti 2 – 0');
      if (document.querySelectorAll('#win .fin-g i').length !== 2) throw new Error('özette iki oyun yok');
      const r = await window.ybSonucResmi();
      if (!r || r.length < 40000) throw new Error('seri resmi çizilemedi');
      await sleep(1200);
      await shot('21-seri-sonu');
      // sonraki denemeler için yarım bir tekli oyun
      await tap('#win [data-w=new]');
      await tap('[data-act=mode][data-v=tekli]');
      ['Ali', 'Ayşe', 'Mehmet', 'Zeynep'].forEach((n, i) => { const f = $('#nm-' + i); f.value = n; f.dispatchEvent(new Event('input', { bubbles: true })); });
      for (let i = 0; i < 9; i++) $('[data-act="base+"]').click();
      await tap('[data-act=start]');
      await tap(S + '.sec [data-i="0"]');
      await waitFor(() => $('.yz .addc'), 3000, 'yeni tekli oyun');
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

    // Fotoğrafla say: sarı ışıkta çekilmiş gibi çizilen bir ıstaka uygulamanın koduyla sayılır (gerçek fotoğraf
    // depoya konmaz). 0 = sahte okey (iç içe daireler). Sayının doğruluğu ve o cihazda kaç milisaniye sürdüğü yazılır.
    await run('fotoğrafla say', async () => {
      const kat = [[7, 5, 12, 3, 10], [8, 1, 13, 0]], c = document.createElement('canvas'); c.width = 1200; c.height = 1600;
      const x = c.getContext('2d'), tw = 150, th = 210; x.fillStyle = '#2c2a26'; x.fillRect(0, 0, 1200, 1600);
      x.save(); x.translate(600, 800); x.rotate(-0.04); x.translate(-600, -800);
      x.fillStyle = '#9a5f22'; x.fillRect(60, 520, 1080, 560); x.fillStyle = '#5d3510'; x.fillRect(60, 770, 1080, 8);
      kat.forEach((k, j) => k.forEach((n, i) => {
        const X = 150 + j * 120 + i * tw, Y = 545 + j * 245; x.fillStyle = '#6d5a34'; x.fillRect(X, Y, tw, th); x.fillStyle = '#e3cd92'; x.fillRect(X + 2, Y + 2, tw - 4, th - 4);
        x.fillStyle = ['#1c1712', '#8e1f16', '#1d3d63', '#a8650c'][(i + j) % 4]; x.textAlign = 'center'; x.textBaseline = 'alphabetic'; x.font = 'bold 112px Arial, Roboto, sans-serif'; if (n) x.fillText(String(n), X + tw / 2, Y + 112);
        else for (const [r, k] of [[46, 11], [22, 7], [3, 6]]) { x.strokeStyle = '#1d3d63'; x.lineWidth = k; x.beginPath(); x.arc(X + tw / 2, Y + 70, r, 0, 7); x.stroke(); }
        x.beginPath(); x.arc(X + tw / 2, Y + 158, 18, 0, 7); x.fill();
      }));
      x.restore();
      const t0 = performance.now(); window.isit(); const isitma = Math.round(performance.now() - t0); // uygulama da sayma penceresi açılınca bunu yapar
      const t = performance.now(), o = window.sayFoto(c), ms = Math.round(performance.now() - t), on = o.boxes.filter(b => b.on);
      const t2 = performance.now(); window.sayFoto(c); // ikinci sayım: kod ısındıktan sonra
      R.bilgi.sayim = { isitma, ms, ikinciMs: Math.round(performance.now() - t2), okunan: on.map(b => (b.sahte ? 'okey' : b.n) + (b.emin ? '' : '?')).join(' ') };
      const d = document.createElement('div'); d.style.cssText = 'position:fixed;inset:0;z-index:99;background:#123;display:flex;align-items:center';
      d.innerHTML = `<div style="position:relative;width:100%"><img style="width:100%;display:block" src="${o.canvas.toDataURL('image/jpeg', .85)}">${on.map(b => `<b style="position:absolute;left:${b.x / o.canvas.width * 100}%;top:${b.y / o.canvas.height * 100}%;width:${b.w / o.canvas.width * 100}%;height:${b.h / o.canvas.height * 100}%;outline:2px solid #3e8;color:#fff;font-size:15px">${b.sahte ? 'okey' : b.n}</b>`).join('')}</div>`;
      document.body.append(d); await sleep(300); await shot('22-fotografla-say'); d.remove();
      if (R.bilgi.sayim.okunan !== '7 5 12 3 10 8 1 13 okey') throw new Error('taşlar yanlış sayıldı: ' + R.bilgi.sayim.okunan);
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
