const video = document.getElementById("kamera");
const canvas = document.getElementById("tuval");
const ctx = canvas.getContext("2d", { willReadFrequently: true });

const gorevSec = document.getElementById("gorevSec");
const bilgi = document.getElementById("bilgi");
const sureBilgi = document.getElementById("sureBilgi");
const mesafeBilgi = document.getElementById("mesafeBilgi");
const durumBilgi = document.getElementById("durumBilgi");
const kutuBilgi = document.getElementById("kutuBilgi");
const sarjBilgi = document.getElementById("sarjBilgi");
const sonucKutusu = document.getElementById("sonucKutusu");
const baslatBtn = document.getElementById("baslatBtn");
const bitirBtn = document.getElementById("bitirBtn");

// --- AYARLANABİLİR EŞİK DEĞERLERİ (Gerçek robota göre buradan değiştirilir) ---
const GERCEK_GENISLIK_CM = 8.5; // Mavi işaretleyicinin gerçek eni (cm)
const DUSME_ASAGI_CM = 6.0;     // Kutu başlangıca göre kaç cm aşağı inerse düştü sayılsın
const DUSME_YATAY_CM = 12.0;    // Kutu robottan yatayda kaç cm ayrılırsa düştü sayılsın
const SARJ_BOLGE_CM = 25.0;     // Robot ile istasyon arası kaç cm altına inerse bölgede sayılsın
const GRID_BOYUTU = 10;

let testAktif = false;
let boyutAyarlandi = false;
let baslangicZamani = 0;
let baslangicX = null, baslangicY = null;
let pikselPerCm = null;

// Test istatistikleri
let anlikMesafeCm = 0;
let maxMesafeCm = 0;
let istasyonaUlasti = false;

let baslangicKutuFarkX = null;
let baslangicKutuFarkY = null;
let kutuDustu = false;

let sonYonX = null;
let sonYonZamani = 0;

let yumusakMavi = null;
let yumusakKirmizi = null;
let yumusakYesil = null;

let anlikRobot = null, anlikGenislikPx = null;
let anlikKutu = null;

// Kamerayı başlat
navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } })
  .then((stream) => {
    video.srcObject = stream;
    video.play();
    bilgi.innerText = "Görevi seçip 'Testi Başlat'a bas.";
    requestAnimationFrame(kareIsleme);
  })
  .catch((err) => {
    bilgi.innerText = "Kamera açılamadı: " + err.message;
  });

// --- TESTİ BAŞLAT ---
baslatBtn.addEventListener("click", () => {
  if (!anlikRobot || anlikGenislikPx < 10) {
    bilgi.innerText = "Önce kameraya mavi nesneyi (robotu) göster!";
    return;
  }

  baslangicX = anlikRobot.x;
  baslangicY = anlikRobot.y;
  sonYonX = anlikRobot.x;
  baslangicZamani = Date.now();
  sonYonZamani = baslangicZamani;
  pikselPerCm = anlikGenislikPx / GERCEK_GENISLIK_CM;

  anlikMesafeCm = 0;
  maxMesafeCm = 0;
  istasyonaUlasti = false;
  kutuDustu = false;

  if (anlikKutu) {
    baslangicKutuFarkX = anlikKutu.x - anlikRobot.x;
    baslangicKutuFarkY = anlikKutu.y - anlikRobot.y;
  } else {
    baslangicKutuFarkX = null;
    baslangicKutuFarkY = null;
  }

  sonucKutusu.style.display = "none";
  gorevSec.disabled = true;
  baslatBtn.disabled = true;
  bitirBtn.disabled = false;
  testAktif = true;

  bilgi.innerText = `Test başladı! (1 cm ≈ ${pikselPerCm.toFixed(1)} px)`;
});

// --- TESTİ BİTİR VE DEĞERLENDİR ---
bitirBtn.addEventListener("click", () => {
  testiSonlandir();
});

function testiSonlandir(otomatikSebep = null) {
  testAktif = false;
  gorevSec.disabled = false;
  baslatBtn.disabled = false;
  bitirBtn.disabled = true;

  const gecenSn = (Date.now() - baslangicZamani) / 1000;
  const gorev = gorevSec.value;
  let gecti = false;
  let mesaj = "";

  if (otomatikSebep) {
    gecti = false;
    mesaj = `KALDI (${otomatikSebep})`;
  } else if (gorev === "denge") {
    // 30 sn (±2 sn tolerans) dengede kalma, kutu düşmeyecek, yerinden çok oynamayacak
    if (gecenSn >= 28 && !kutuDustu && maxMesafeCm < 25) {
      gecti = true;
      mesaj = `GEÇTİ (${gecenSn.toFixed(1)} sn denge)`;
    } else {
      mesaj = `KALDI (Süre: ${gecenSn.toFixed(1)} sn, Kayma: ${maxMesafeCm.toFixed(0)} cm)`;
    }
  } else if (gorev === "yonlendirme") {
    // 80 - 120 cm arası hareket ve kutu düşmeyecek
    if (anlikMesafeCm >= 80 && anlikMesafeCm <= 120 && !kutuDustu) {
      gecti = true;
      mesaj = `GEÇTİ (${(anlikMesafeCm / 100).toFixed(2)} m)`;
    } else {
      mesaj = `KALDI (Mesafe: ${(anlikMesafeCm / 100).toFixed(2)} m, Hedef: 0.8-1.2 m)`;
    }
  } else if (gorev === "sarj") {
    // TODO: Bluetooth (1 Hz) bağlandığında buraya '&& telemetriSarj === 1' eklenecek
    if (istasyonaUlasti && !kutuDustu) {
      gecti = true;
      mesaj = "GEÇTİ (İstasyon Bölgesi Doğrulandı)";
    } else {
      mesaj = "KALDI (İstasyona ulaşılamadı)";
    }
  } else if (gorev === "tam") {
    // Kutu düşmeden ~1m hareket + şarj istasyonuna ulaşma
    if (!kutuDustu && maxMesafeCm >= 80 && istasyonaUlasti) {
      gecti = true;
      mesaj = `GEÇTİ (Tam Görev - ${gecenSn.toFixed(1)} sn)`;
    } else {
      mesaj = `KALDI (Max: ${maxMesafeCm.toFixed(0)} cm, İstasyon: ${istasyonaUlasti ? "Evet" : "Hayır"})`;
    }
  }

  sonucKutusu.innerText = mesaj;
  sonucKutusu.className = gecti ? "gecti" : "kaldi";
  sonucKutusu.style.display = "block";
  bilgi.innerText = "Test tamamlandı. Yeni test için 'Testi Başlat'a bas.";
}

function mesafeHesapla(x1, y1, x2, y2) {
  return Math.sqrt((x1 - x2) ** 2 + (y1 - y2) ** 2);
}

function rgbToHsv(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const d = max - min;
  let h = 0;
  const s = max === 0 ? 0 : d / max;
  const v = max;

  if (d !== 0) {
    if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) * 60;
    else if (max === g) h = ((b - r) / d + 2) * 60;
    else h = ((r - g) / d + 4) * 60;
  }
  return { h, s, v };
}

function gridKutuBul(grid, cols, rows, minHucrePikseli) {
  let minC = cols, maxC = -1, minR = rows, maxR = -1;
  let gecerliHucre = 0;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (grid[r * cols + c] >= minHucrePikseli) {
        if (c < minC) minC = c;
        if (c > maxC) maxC = c;
        if (r < minR) minR = r;
        if (r > maxR) maxR = r;
        gecerliHucre++;
      }
    }
  }
  if (gecerliHucre < 2) return null;

  return {
    minX: minC * GRID_BOYUTU,
    maxX: (maxC + 1) * GRID_BOYUTU,
    minY: minR * GRID_BOYUTU,
    maxY: (maxR + 1) * GRID_BOYUTU
  };
}

function kutuYumusat(eski, yeni) {
  if (!yeni) return null;
  if (!eski) return yeni;
  const a = 0.35;
  return {
    minX: eski.minX + a * (yeni.minX - eski.minX),
    maxX: eski.maxX + a * (yeni.maxX - eski.maxX),
    minY: eski.minY + a * (yeni.minY - eski.minY),
    maxY: eski.maxY + a * (yeni.maxY - eski.maxY)
  };
}

function kareIsleme() {
  if (video.readyState < 2) {
    requestAnimationFrame(kareIsleme);
    return;
  }

  if (!boyutAyarlandi && video.videoWidth > 0) {
    const oran = video.videoHeight / video.videoWidth;
    canvas.width = 320;
    canvas.height = Math.round(320 * oran);
    boyutAyarlandi = true;
  }

  ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
  const frame = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const data = frame.data;

  const cols = Math.ceil(canvas.width / GRID_BOYUTU);
  const rows = Math.ceil(canvas.height / GRID_BOYUTU);

  const maviGrid = new Uint16Array(cols * rows);
  const kirmiziGrid = new Uint16Array(cols * rows);
  const yesilGrid = new Uint16Array(cols * rows);

  for (let i = 0; i < data.length; i += 4) {
    const { h, s, v } = rgbToHsv(data[i], data[i + 1], data[i + 2]);
    if (v < 0.25 || s < 0.40) continue;

    const idx = i / 4;
    const x = idx % canvas.width;
    const y = Math.floor(idx / canvas.width);
    const cellIdx = Math.floor(y / GRID_BOYUTU) * cols + Math.floor(x / GRID_BOYUTU);

    if (h >= 205 && h <= 250 && s > 0.45) maviGrid[cellIdx]++;
    else if ((h <= 10 || h >= 345) && s > 0.55) kirmiziGrid[cellIdx]++;
    else if (h >= 85 && h <= 145 && s > 0.40) yesilGrid[cellIdx]++;
  }

  yumusakMavi = kutuYumusat(yumusakMavi, gridKutuBul(maviGrid, cols, rows, 18));
  yumusakKirmizi = kutuYumusat(yumusakKirmizi, gridKutuBul(kirmiziGrid, cols, rows, 15));
  yumusakYesil = kutuYumusat(yumusakYesil, gridKutuBul(yesilGrid, cols, rows, 18));

  let istasyonMerkez = null;

  if (yumusakMavi) {
    anlikRobot = {
      x: Math.round((yumusakMavi.minX + yumusakMavi.maxX) / 2),
      y: Math.round((yumusakMavi.minY + yumusakMavi.maxY) / 2)
    };
    anlikGenislikPx = yumusakMavi.maxX - yumusakMavi.minX;
    ctx.strokeStyle = "#2979ff";
    ctx.lineWidth = 3;
    ctx.strokeRect(yumusakMavi.minX, yumusakMavi.minY, anlikGenislikPx, yumusakMavi.maxY - yumusakMavi.minY);
  } else {
    anlikRobot = null;
  }

  if (yumusakKirmizi) {
    anlikKutu = {
      x: Math.round((yumusakKirmizi.minX + yumusakKirmizi.maxX) / 2),
      y: Math.round((yumusakKirmizi.minY + yumusakKirmizi.maxY) / 2)
    };
    ctx.strokeStyle = "#ff1744";
    ctx.lineWidth = 3;
    ctx.strokeRect(yumusakKirmizi.minX, yumusakKirmizi.minY, yumusakKirmizi.maxX - yumusakKirmizi.minX, yumusakKirmizi.maxY - yumusakKirmizi.minY);
    if (!testAktif) {
      kutuBilgi.innerText = "İlaç Kutusu (Kırmızı): Görüldü!";
      kutuBilgi.style.color = "#ff5252";
    }
  } else {
    anlikKutu = null;
    if (!testAktif) {
      kutuBilgi.innerText = "İlaç Kutusu (Kırmızı): Aranıyor...";
      kutuBilgi.style.color = "#aaa";
    }
  }

  if (yumusakYesil) {
    istasyonMerkez = {
      x: Math.round((yumusakYesil.minX + yumusakYesil.maxX) / 2),
      y: Math.round((yumusakYesil.minY + yumusakYesil.maxY) / 2)
    };
    ctx.strokeStyle = "#00e676";
    ctx.lineWidth = 3;
    ctx.strokeRect(yumusakYesil.minX, yumusakYesil.minY, yumusakYesil.maxX - yumusakYesil.minX, yumusakYesil.maxY - yumusakYesil.minY);
    if (!testAktif) {
      sarjBilgi.innerText = "Şarj İstasyonu (Yeşil): Görüldü!";
      sarjBilgi.style.color = "#00e676";
    }
  } else {
    if (!testAktif) {
      sarjBilgi.innerText = "Şarj İstasyonu (Yeşil): Aranıyor...";
      sarjBilgi.style.color = "#aaa";
    }
  }

  // --- TEST AKTİFSE CANLI ÖLÇÜM ---
  if (testAktif) {
    const gecenSn = (Date.now() - baslangicZamani) / 1000;
    sureBilgi.innerText = `Süre: ${gecenSn.toFixed(1)} sn`;

    // Statik Denge görevi 30 saniye dolunca otomatik değerlendirilir
    if (gorevSec.value === "denge" && gecenSn >= 30.0) {
      testiSonlandir();
      requestAnimationFrame(kareIsleme);
      return;
    }

    if (anlikRobot) {
      ctx.beginPath();
      ctx.arc(baslangicX, baslangicY, 5, 0, 2 * Math.PI);
      ctx.fillStyle = "yellow";
      ctx.fill();

      anlikMesafeCm = mesafeHesapla(anlikRobot.x, anlikRobot.y, baslangicX, baslangicY) / pikselPerCm;
      if (anlikMesafeCm > maxMesafeCm) maxMesafeCm = anlikMesafeCm;

      mesafeBilgi.innerText = `Mesafe: ${anlikMesafeCm.toFixed(1)} cm`;
      mesafeBilgi.style.color = (anlikMesafeCm >= 80 && anlikMesafeCm <= 120) ? "#00e676" : "#ffeb3b";

      const simdi = Date.now();
      if (simdi - sonYonZamani >= 300) {
        const farkX = anlikRobot.x - sonYonX;
        if (farkX > 6) durumBilgi.innerText = "Yön: Sağa / İleri hareket ediyor";
        else if (farkX < -6) durumBilgi.innerText = "Yön: Sola / Geri hareket ediyor";
        else durumBilgi.innerText = "Durum: Sabit duruyor";
        sonYonX = anlikRobot.x;
        sonYonZamani = simdi;
      }

      // Kutu düşme kontrolü
      if (baslangicKutuFarkY !== null && anlikKutu) {
        const asagiKaymaCm = ((anlikKutu.y - anlikRobot.y) - baslangicKutuFarkY) / pikselPerCm;
        const yatayKaymaCm = Math.abs((anlikKutu.x - anlikRobot.x) - baslangicKutuFarkX) / pikselPerCm;

        if (asagiKaymaCm > DUSME_ASAGI_CM || yatayKaymaCm > DUSME_YATAY_CM) {
          kutuDustu = true;
          kutuBilgi.innerText = "İlaç Kutusu: DÜŞTÜ!";
          kutuBilgi.style.color = "#ff5252";
          testiSonlandir("İlaç Kutusu Düştü"); // Anında testi KALDI olarak bitir
          requestAnimationFrame(kareIsleme);
          return;
        } else {
          kutuBilgi.innerText = "İlaç Kutusu: Paralel & Güvende";
          kutuBilgi.style.color = "#00e676";
        }
      }

      // Şarj istasyonu kontrolü
      if (istasyonMerkez) {
        const istasyonUzaklikCm = mesafeHesapla(anlikRobot.x, anlikRobot.y, istasyonMerkez.x, istasyonMerkez.y) / pikselPerCm;
        if (istasyonUzaklikCm < SARJ_BOLGE_CM) {
          istasyonaUlasti = true;
          sarjBilgi.innerText = `Şarj İstasyonu: BÖLGEDE (${istasyonUzaklikCm.toFixed(0)} cm)`;
          sarjBilgi.style.color = "#00e676";
        } else {
          sarjBilgi.innerText = `Şarj İstasyonu: Uzakta (${istasyonUzaklikCm.toFixed(0)} cm)`;
          sarjBilgi.style.color = "#aaa";
        }
      }
    }
  }

  requestAnimationFrame(kareIsleme);
}