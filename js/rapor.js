'use strict';
// Excel (.xlsx) ve rapor görseli (JPEG) üretimi
window.Rapor = (() => {
  const { esc, tl, toast, indir } = T;
  const SARI = 'FFFFC300', KOYU = 'FF111111', ACIK = 'FFF4F4F4', CIZGI = 'FFD0D0D0';

  let exYuk = null;
  function excelYukle() {
    if (window.ExcelJS) return Promise.resolve();
    if (exYuk) return exYuk;
    exYuk = new Promise((ok, red) => { const s = document.createElement('script'); s.src = 'lib/exceljs.min.js'; s.onload = ok; s.onerror = () => { exYuk = null; red(new Error('Excel modülü yüklenemedi')); }; document.head.appendChild(s); });
    return exYuk;
  }
  const tarihHucre = v => { if (!v) return null; const d = typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? new Date(v + 'T12:00:00') : new Date(v); return isNaN(d) ? v : d; };

  // sayfalar: [{ ad, baslik, alt, kolonlar: [{ baslik, tur: 'tarih'|'para'|'sayi'|'metin', genislik }], satirlar: [[...]], toplam: bool,
  //             ekTablolar: [{ baslik, kolonlar, satirlar }] }]
  async function excel(dosya, sayfalar) {
    toast('Excel hazırlanıyor…');
    await excelYukle();
    const wb = new ExcelJS.Workbook();
    wb.creator = 'Taksi Rehberi · Powered by PORTAKAL'; wb.company = 'PORTAKAL'; wb.created = new Date();
    for (const s of sayfalar) {
      const ws = wb.addWorksheet(s.ad.slice(0, 31), { views: [{ state: 'frozen', ySplit: 4, showGridLines: false }], pageSetup: { paperSize: 9, orientation: 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 0 } });
      const n = s.kolonlar.length;
      ws.columns = s.kolonlar.map(k => ({ width: k.genislik || (k.tur === 'para' ? 16 : k.tur === 'tarih' ? 13 : 22) }));
      ws.mergeCells(1, 1, 1, Math.max(n, 2));
      Object.assign(ws.getCell(1, 1), { value: s.baslik });
      ws.getCell(1, 1).font = { bold: true, size: 16, color: { argb: KOYU } };
      ws.getCell(1, 1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: SARI } };
      ws.getRow(1).height = 30; ws.getCell(1, 1).alignment = { vertical: 'middle', indent: 1 };
      ws.mergeCells(2, 1, 2, Math.max(n, 2));
      ws.getCell(2, 1).value = s.alt || '';
      ws.getCell(2, 1).font = { size: 10, color: { argb: 'FF555555' } };
      ws.getCell(3, 1).value = { richText: [{ text: 'Powered by ', font: { size: 9, color: { argb: 'FF888888' } } }, { text: 'PORTAKAL', font: { size: 9, bold: true, color: { argb: 'FFF57C00' } } }] };
      ws.headerFooter.oddFooter = '&L&8Taksi Rehberi&R&8Powered by PORTAKAL';
      let r = tablo(ws, 4, s.kolonlar, s.satirlar, s.toplam, true);
      for (const e of s.ekTablolar || []) {
        r += 2;
        ws.getCell(r, 1).value = e.baslik; ws.getCell(r, 1).font = { bold: true, size: 12 };
        e.kolonlar.forEach((k, i) => { const col = ws.getColumn(i + 1); col.width = Math.max(col.width || 10, k.genislik || (k.tur === 'para' ? 16 : k.tur === 'sayi' ? 10 : 20)); });
        r = tablo(ws, r + 1, e.kolonlar, e.satirlar, e.toplam, false);
      }
    }
    const buf = await wb.xlsx.writeBuffer();
    indir(dosya + '.xlsx', new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
  }
  function tablo(ws, bas, kolonlar, satirlar, toplam, filtre) {
    const kenar = { top: { style: 'thin', color: { argb: CIZGI } }, bottom: { style: 'thin', color: { argb: CIZGI } }, left: { style: 'thin', color: { argb: CIZGI } }, right: { style: 'thin', color: { argb: CIZGI } } };
    const h = ws.getRow(bas);
    kolonlar.forEach((k, i) => {
      const c = h.getCell(i + 1); c.value = k.baslik;
      c.font = { bold: true, color: { argb: 'FFFFFFFF' } }; c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: KOYU } };
      c.alignment = { vertical: 'middle', horizontal: k.tur === 'para' || k.tur === 'sayi' ? 'right' : 'left', wrapText: true }; c.border = kenar;
    });
    h.height = 22;
    satirlar.forEach((sat, j) => {
      const row = ws.getRow(bas + 1 + j);
      kolonlar.forEach((k, i) => {
        const c = row.getCell(i + 1); let v = sat[i];
        if (k.tur === 'tarih') { v = tarihHucre(v); c.numFmt = 'dd.mm.yyyy'; c.alignment = { horizontal: 'left' }; }
        else if (k.tur === 'para') { v = v == null || v === '' ? null : +v; c.numFmt = '#,##0.00 "₺"'; }
        else if (k.tur === 'sayi') { v = v == null || v === '' ? null : +v; c.numFmt = '#,##0'; }
        c.value = v ?? ''; c.border = kenar;
        if (j % 2) c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: ACIK } };
      });
    });
    let son = bas + satirlar.length;
    if (toplam && satirlar.length) {
      son++;
      const row = ws.getRow(son);
      row.getCell(1).value = 'TOPLAM';
      kolonlar.forEach((k, i) => {
        const c = row.getCell(i + 1);
        if (k.tur === 'para' || (k.tur === 'sayi' && k.topla)) {
          const harf = ws.getColumn(i + 1).letter;
          c.value = { formula: `SUM(${harf}${bas + 1}:${harf}${bas + satirlar.length})` };
          c.numFmt = k.tur === 'para' ? '#,##0.00 "₺"' : '#,##0';
        }
        c.font = { bold: true }; c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFF3C4' } };
        c.border = { top: { style: 'medium', color: { argb: KOYU } }, bottom: { style: 'medium', color: { argb: KOYU } } };
      });
    }
    if (filtre && satirlar.length) ws.autoFilter = { from: { row: bas, column: 1 }, to: { row: bas + satirlar.length, column: kolonlar.length } };
    return son;
  }

  // ---------- Rapor görseli (JPEG) ----------
  // spec: { ust, baslik, alt, kutular: [{ etiket, deger, ton }], bolumler: [{ baslik, kolonlar: [{ baslik, hiza, oran }], satirlar: [[...]], cubuk: kolonIndex, toplam: [...] }], dipnot }
  async function gorsel(dosya, spec, secenek = {}) {
    toast('Rapor görseli hazırlanıyor…');
    try { await document.fonts.load('800 40px Archivo'); await document.fonts.load('500 24px Archivo'); } catch (e) {}
    const W = 1080, P = 64, F = 'Archivo, Arial, sans-serif';
    const satirY = 58;
    let H = 330 + (spec.kutular ? 210 : 0);
    for (const b of spec.bolumler) H += 110 + Math.max(1, b.satirlar.length) * satirY + (b.toplam ? satirY + 10 : 0) + 40;
    H += 150;
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const x = c.getContext('2d');
    x.fillStyle = '#ffffff'; x.fillRect(0, 0, W, H);
    // Başlık bandı
    x.fillStyle = '#111111'; x.fillRect(0, 0, W, 250);
    x.fillStyle = '#ffc300'; x.fillRect(0, 250, W, 14);
    for (let i = 0; i < W / 28; i++) { x.fillStyle = i % 2 ? '#111111' : '#ffc300'; x.fillRect(i * 28, 236, 28, 14); }
    x.fillStyle = '#ffc300'; x.font = `700 26px ${F}`; x.fillText((spec.ust || 'TAKSİ REHBERİ').toLocaleUpperCase('tr-TR'), P, 78);
    x.fillStyle = '#ffffff'; x.font = `800 60px ${F}`; x.fillText(kisalt(x, spec.baslik, W - 2 * P), P, 150);
    x.fillStyle = '#bdbdbd'; x.font = `500 28px ${F}`; x.fillText(kisalt(x, spec.alt || '', W - 2 * P), P, 200);
    let y = 300;
    // Kutular
    if (spec.kutular) {
      const n = spec.kutular.length, g = 20, kw = (W - 2 * P - g * (n - 1)) / n;
      spec.kutular.forEach((k, i) => {
        const kx = P + i * (kw + g);
        x.fillStyle = k.ton === 'vurgu' ? '#ffc300' : '#f3f3f3'; yuvarlak(x, kx, y, kw, 170, 22); x.fill();
        x.fillStyle = '#555555'; x.font = `600 24px ${F}`; x.fillText(k.etiket, kx + 26, y + 48);
        x.fillStyle = (k.ton === 'kotu' || String(k.deger).startsWith('-')) ? '#c62828' : k.ton === 'iyi' ? '#1b7f3b' : '#111111';
        let boy = 52; x.font = `800 ${boy}px ${F}`;
        while (x.measureText(k.deger).width > kw - 52 && boy > 26) { boy -= 2; x.font = `800 ${boy}px ${F}`; }
        x.fillText(k.deger, kx + 26, y + 120);
        if (k.alt) { x.fillStyle = '#666'; x.font = `500 20px ${F}`; x.fillText(kisalt(x, k.alt, kw - 52), kx + 26, y + 152); }
      });
      y += 210;
    }
    // Bölümler
    for (const b of spec.bolumler) {
      x.fillStyle = '#111111'; x.font = `800 34px ${F}`; x.fillText(b.baslik, P, y + 40);
      y += 70;
      const tw = W - 2 * P, oranTop = b.kolonlar.reduce((t, k) => t + (k.oran || 1), 0);
      const xs = []; let cx = P; for (const k of b.kolonlar) { xs.push(cx); cx += tw * (k.oran || 1) / oranTop; }
      const kolX = i => b.kolonlar[i].hiza === 'sag' ? (i + 1 < xs.length ? xs[i + 1] : P + tw) - 16 : xs[i] + 16;
      x.fillStyle = '#111111'; yuvarlak(x, P, y, tw, 50, 10); x.fill();
      x.font = `700 22px ${F}`; x.fillStyle = '#ffffff';
      b.kolonlar.forEach((k, i) => { x.textAlign = k.hiza === 'sag' ? 'right' : 'left'; x.fillText(k.baslik, kolX(i), y + 33); });
      y += 50;
      const maks = b.cubuk != null ? Math.max(1, ...b.satirlar.map(s => +s[b.cubuk].sayi || 0)) : 0;
      if (!b.satirlar.length) { x.textAlign = 'left'; x.fillStyle = '#888'; x.font = `500 24px ${F}`; x.fillText('Bu dönemde kayıt yok', P + 16, y + 38); y += satirY; }
      b.satirlar.forEach((s, j) => {
        if (j % 2) { x.fillStyle = '#f6f6f6'; x.fillRect(P, y, tw, satirY); }
        if (b.cubuk != null) {
          const v = +s[b.cubuk].sayi || 0, bx = xs[b.cubuk === 0 ? 1 : 0];
          x.fillStyle = '#ffe58a'; x.fillRect(P, y + satirY - 8, tw * v / maks, 6);
        }
        s.forEach((h, i) => {
          const k = b.kolonlar[i], metin = typeof h === 'object' && h !== null ? h.yazi : String(h ?? '');
          x.textAlign = k.hiza === 'sag' ? 'right' : 'left';
          x.fillStyle = h && h.renk ? h.renk : '#222222'; x.font = `${i === 0 ? 600 : 500} 25px ${F}`;
          const gen = (i + 1 < xs.length ? xs[i + 1] : P + tw) - xs[i] - 32;
          x.fillText(kisalt(x, metin, gen), kolX(i), y + 38);
        });
        x.strokeStyle = '#e2e2e2'; x.lineWidth = 1; x.beginPath(); x.moveTo(P, y + satirY); x.lineTo(P + tw, y + satirY); x.stroke();
        y += satirY;
      });
      if (b.toplam) {
        y += 10;
        x.fillStyle = '#fff3c4'; x.fillRect(P, y, tw, satirY);
        x.fillStyle = '#111'; x.fillRect(P, y, tw, 3);
        b.toplam.forEach((h, i) => { x.textAlign = b.kolonlar[i].hiza === 'sag' ? 'right' : 'left'; x.font = `800 25px ${F}`; x.fillStyle = '#111'; x.fillText(String(h ?? ''), kolX(i), y + 38); });
        y += satirY;
      }
      x.textAlign = 'left';
      y += 40;
    }
    // Dipnot
    x.fillStyle = '#e8e8e8'; x.fillRect(P, y, W - 2 * P, 2);
    x.fillStyle = '#777777'; x.font = `500 21px ${F}`;
    x.fillText(kisalt(x, spec.dipnot || 'Bu özet Taksi Rehberi uygulamasındaki kayıtlardan hazırlanmıştır.', W - 2 * P), P, y + 44);
    x.fillText('Oluşturma: ' + new Date().toLocaleString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' }), P, y + 78);
    x.textAlign = 'right'; x.font = `500 21px ${F}`; x.fillStyle = '#777777';
    const pw = 'PORTAKAL'; x.font = `800 22px ${F}`; const pg = x.measureText(pw).width;
    x.fillStyle = '#f57c00'; x.fillText(pw, W - P, y + 78);
    x.font = `500 21px ${F}`; x.fillStyle = '#777777'; x.fillText('Powered by ', W - P - pg, y + 78);
    x.textAlign = 'left';
    const son = document.createElement('canvas'); son.width = W; son.height = Math.min(H, y + 120);
    son.getContext('2d').drawImage(c, 0, 0);
    if (secenek.tuval) return son;
    const blob = await new Promise(ok => son.toBlob(ok, 'image/jpeg', 0.92));
    indir(dosya + '.jpg', blob);
  }

  // ---------- PDF (A4, görseli sayfalara bölerek) ----------
  async function pdf(dosya, tuval) {
    const W = tuval.width, sayfaH = Math.round(W * 841.89 / 595.28);
    const sayfalar = [];
    for (let y = 0; y < tuval.height; y += sayfaH) {
      const h = Math.min(sayfaH, tuval.height - y);
      const c = document.createElement('canvas'); c.width = W; c.height = sayfaH;
      const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, W, sayfaH); x.drawImage(tuval, 0, y, W, h, 0, 0, W, h);
      const blob = await new Promise(ok => c.toBlob(ok, 'image/jpeg', 0.9));
      sayfalar.push({ veri: new Uint8Array(await blob.arrayBuffer()), w: W, h: sayfaH });
    }
    indir(dosya + '.pdf', pdfYaz(sayfalar));
  }
  function pdfYaz(sayfalar) {
    const enc = new TextEncoder(), parcalar = [], ofs = [];
    let uz = 0;
    const ekle = p => { const b = typeof p === 'string' ? enc.encode(p) : p; parcalar.push(b); uz += b.length; };
    const nesne = (no, govde) => { ofs[no] = uz; ekle(`${no} 0 obj\n`); govde(); ekle('\nendobj\n'); };
    ekle('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
    const n = sayfalar.length, kids = sayfalar.map((_, i) => `${3 + i * 3} 0 R`).join(' ');
    nesne(1, () => ekle('<< /Type /Catalog /Pages 2 0 R >>'));
    nesne(2, () => ekle(`<< /Type /Pages /Kids [${kids}] /Count ${n} >>`));
    sayfalar.forEach((s, i) => {
      const p = 3 + i * 3, ic = p + 1, im = p + 2;
      const icerik = `q 595.28 0 0 841.89 0 0 cm /I${i} Do Q`;
      nesne(p, () => ekle(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /XObject << /I${i} ${im} 0 R >> >> /Contents ${ic} 0 R >>`));
      nesne(ic, () => { ekle(`<< /Length ${icerik.length} >>\nstream\n`); ekle(icerik); ekle('\nendstream'); });
      nesne(im, () => { ekle(`<< /Type /XObject /Subtype /Image /Width ${s.w} /Height ${s.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${s.veri.length} >>\nstream\n`); ekle(s.veri); ekle('\nendstream'); });
    });
    const toplam = 3 + n * 3, xref = uz;
    let x = `xref\n0 ${toplam}\n0000000000 65535 f \n`;
    for (let i = 1; i < toplam; i++) x += String(ofs[i]).padStart(10, '0') + ' 00000 n \n';
    ekle(x + `trailer\n<< /Size ${toplam} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`);
    return new Blob(parcalar, { type: 'application/pdf' });
  }
  function kisalt(x, t, w) { t = String(t ?? ''); if (x.measureText(t).width <= w) return t; while (t.length > 1 && x.measureText(t + '…').width > w) t = t.slice(0, -1); return t + '…'; }
  function yuvarlak(x, a, b, w, h, r) { x.beginPath(); x.moveTo(a + r, b); x.arcTo(a + w, b, a + w, b + h, r); x.arcTo(a + w, b + h, a, b + h, r); x.arcTo(a, b + h, a, b, r); x.arcTo(a, b, a + w, b, r); x.closePath(); }

  // İndirme seçim formu
  function secimFormu(baslik, aciklama, aylar) {
    return T.form({ baslik, aciklama, kaydet: 'İNDİR', alanlar: [
      { ad: 'ay', etiket: 'Ay', tur: 'secim', secenekler: aylar },
      { ad: 'ne', etiket: 'İndirilecekler', tur: 'cokluonay', deger: { excel: true, gorsel: true }, secenekler: [['excel', 'Excel tablosu (.xlsx)'], ['gorsel', 'Rapor görseli (JPEG, paylaşmak için)'], ['fis', 'Fiş fotoğrafları (ZIP)']] },
    ] });
  }
  async function fisZip(dosya, fisler) {
    if (!fisler.length) { toast('Bu dönemde fiş fotoğrafı yok'); return; }
    const zip = new JSZip(); let n = 0;
    for (const f of fisler) { try { zip.file(f.ad, await T.fotoBlob(f.yol)); n++; } catch (e) {} }
    toast(`${n} fiş paketleniyor…`);
    indir(dosya + '.zip', await zip.generateAsync({ type: 'blob' }));
  }
  const ayAdi = ay => new Date(ay + '-01T12:00').toLocaleDateString('tr-TR', { month: 'long', year: 'numeric' });

  // ---------- QR ----------
  const uygulamaAdresi = () => location.origin + location.pathname;
  function qrTuval(metin, kutu = 8, kenar = 4) {
    const q = qrcode(0, 'M'); q.addData(metin); q.make();
    const n = q.getModuleCount(), boy = (n + kenar * 2) * kutu;
    const c = document.createElement('canvas'); c.width = c.height = boy;
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, boy, boy); x.fillStyle = '#111';
    for (let r = 0; r < n; r++) for (let k = 0; k < n; k++) if (q.isDark(r, k)) x.fillRect((k + kenar) * kutu, (r + kenar) * kutu, kutu, kutu);
    return c;
  }
  // Tanıtım kartı (1080x1350 JPEG)
  async function tanitimKarti(metin, secenek = {}) {
    try { await document.fonts.load('800 40px Archivo'); await document.fonts.load('500 24px Archivo'); } catch (e) {}
    const W = 1080, H = 1350, P = 72, F = 'Archivo, Arial, sans-serif';
    const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
    x.fillStyle = '#111111'; x.fillRect(0, 0, W, H);
    // Üst
    x.fillStyle = '#ffc300'; x.font = `700 30px ${F}`; x.fillText(secenek.ust || 'ŞOFÖR VE ARAÇ SAHİBİ İÇİN', P, 110);
    x.fillStyle = '#ffffff'; x.font = `800 92px ${F}`; x.fillText(secenek.baslik || 'Taksi Rehberi', P, 210);
    x.fillStyle = '#bdbdbd'; x.font = `500 32px ${F}`;
    const altSatir = secenek.alt || ['Kira, devir, bakım, ceza ve kazanç', 'tek uygulamada.'];
    altSatir.forEach((t, i) => x.fillText(t, P, 270 + i * 44));
    // Damalı şerit
    for (let i = 0; i < W / 30; i++) { x.fillStyle = i % 2 ? '#111111' : '#ffc300'; x.fillRect(i * 30, 360, 30, 15); x.fillStyle = i % 2 ? '#ffc300' : '#111111'; x.fillRect(i * 30, 375, 30, 15); }
    // Maddeler
    const maddeler = secenek.maddeler || ['Fotoğraflı araç teslim alma / etme', 'Şoför başına kira ve borç takibi', 'Bakım, muayene, sigorta hatırlatma', 'Cezayı o saatteki şoföre otomatik yazar', 'Excel, PDF hesap özeti'];
    x.font = `600 30px ${F}`;
    maddeler.forEach((t, i) => { const y = 460 + i * 58; x.fillStyle = '#ffc300'; x.beginPath(); x.arc(P + 10, y - 10, 9, 0, 7); x.fill(); x.fillStyle = '#ffffff'; x.fillText(t, P + 38, y); });
    // QR kutusu
    const qr = qrTuval(metin, 10, 2), qb = 420, qx = W - P - qb, qy = 770;
    x.fillStyle = '#ffffff'; x.beginPath(); x.roundRect ? x.roundRect(qx - 24, qy - 24, qb + 48, qb + 48, 28) : x.rect(qx - 24, qy - 24, qb + 48, qb + 48); x.fill();
    x.imageSmoothingEnabled = false; x.drawImage(qr, qx, qy, qb, qb);
    // Sol alt metin
    x.fillStyle = '#ffffff'; x.font = `800 46px ${F}`;
    (secenek.cagri || ['Kameranla', 'okut,', 'hemen başla']).forEach((t, i) => x.fillText(t, P, 850 + i * 58));
    x.fillStyle = '#ffc300'; x.font = `800 36px ${F}`; x.fillText(secenek.vurgu || '60 gün ücretsiz', P, 1050);
    x.fillStyle = '#9a9a9a'; x.font = `500 22px ${F}`; x.fillText(metin.replace(/^https?:\/\//, '').replace(/\?.*$/, ''), P, 1110);
    // İmza
    x.textAlign = 'right'; x.font = `800 24px ${F}`; const pg = x.measureText('PORTAKAL').width;
    x.fillStyle = '#f57c00'; x.fillText('PORTAKAL', W - P, H - 60); x.font = `500 22px ${F}`; x.fillStyle = '#8a8a8a'; x.fillText('Powered by ', W - P - pg, H - 60);
    x.textAlign = 'left';
    return c;
  }
  async function qrGoster({ baslik, aciklama, metin, dosya, kart, paylasMetni }) {
    const qr = qrTuval(metin, 10, 3);
    const d = document.createElement('dialog'); d.className = 'formDlg qrDlg';
    d.innerHTML = `<h2>${esc(baslik)}</h2>${aciklama ? `<p class="ipucu">${esc(aciklama)}</p>` : ''}<div class="qrKutu"></div>
      <p class="qrAdres">${esc(metin)}</p>
      <div class="ikili"><button class="orta sari" data-q="indir">${kart ? 'TANITIM KARTI İNDİR' : 'QR İNDİR'}</button><a class="orta waBtn" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(paylasMetni || metin)}">WHATSAPP</a></div>
      <button class="orta cizgili" data-q="kopyala">BAĞLANTIYI KOPYALA</button>
      <form method="dialog"><button class="orta cizgili">KAPAT</button></form>`;
    qr.className = 'qrResim'; d.querySelector('.qrKutu').appendChild(qr);
    d.addEventListener('click', async e => {
      const b = e.target.closest('[data-q]'); if (!b) return;
      if (b.dataset.q === 'kopyala') { try { await navigator.clipboard.writeText(metin); toast('Bağlantı kopyalandı'); } catch (x) { toast(metin); } }
      if (b.dataset.q === 'indir') {
        const t = kart ? await tanitimKarti(metin, kart === true ? {} : kart) : qrTuval(metin, 16, 4);
        indir(dosya + '.jpg', await new Promise(ok => t.toBlob(ok, 'image/jpeg', 0.93)));
      }
    });
    d.addEventListener('close', () => d.remove());
    document.body.appendChild(d); d.showModal();
  }

  return { qrTuval, tanitimKarti, qrGoster, uygulamaAdresi, excel, gorsel, pdf, secimFormu, fisZip, ayAdi };
})();
