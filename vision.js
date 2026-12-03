const video = document.getElementById("kamera");
const canvas = document.getElementById("tuval");
const ctx = canvas.getContext("2d", { willReadFrequently: true });

const bilgi = document.getElementById("bilgi");
const mesafeBilgi = document.getElementById("mesafeBilgi");
const durumBilgi = document.getElementById("durumBilgi");
const kutuBilgi = document.getElementById("kutuBilgi");
const sarjBilgi = document.getElementById("sarjBilgi");
const baslatBtn = document.getElementById("baslatBtn");

const GERCEK_GENISLIK_CM = 8.5;
const GRID_BOYUTU = 10; // Ekranı 10x10 piksellik karelere bölerek paraziti eler

let testAktif = false;
let boyutAyarlandi = false;
let baslangicX = null, baslangicY = null;
let pikselPerCm = null;

let baslangicKutuFarkX = null;
let baslangicKutuFarkY = null;
let kutuDustu = false;

let sonYonX = null;
let sonYonZamani = 0;

// Yumuşatılmış (titremeyen) kutu koordinatları
let yumusakMavi = null;
let yumusakKirmizi = null;
let yumusakYesil = null;

let anlikRobot = null, anlikGenislikPx = null;
let anlikKutu = null;

navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } })
  .then((stream) => {
    video.srcObject = stream;
    video.play();
    bilgi.innerText = "Nesneleri gösterip 'Testi Başlat'a bas.";
    requestAnimationFrame(kareIsleme);
  })
  .catch((err) => {
    bilgi.innerText = "Kamera açılamadı: " + err.message;
  });

baslatBtn.addEventListener("click", () => {
  if (!anlikRobot || anlikGenislikPx < 10) {
    bilgi.innerText = "Önce kameraya mavi nesneyi (robotu) göster!";
    return;
  }
  baslangicX = anlikRobot.x;
  baslangicY = anlikRobot.y;
  sonYonX = anlikRobot.x;
  sonYonZamani = Date.now();
  pikselPerCm = anlikGenislikPx / GERCEK_GENISLIK_CM;

  kutuDustu = false;
  if (anlikKutu) {
    baslangicKutuFarkX = anlikKutu.x - anlikRobot.x;
    baslangicKutuFarkY = anlikKutu.y - anlikRobot.y;
  } else {
    baslangicKutuFarkX = null;
    baslangicKutuFarkY = null;
  }

  testAktif = true;
  bilgi.innerText = `Kalibre edildi (1 cm ≈ ${pikselPerCm.toFixed(1)} px)`;
});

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

// Grid içindeki yoğun hücrelerden temiz çerçeve çıkarır (tekil parazitleri atar)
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

  if (gecerliHucre < 2) return null; // En az 2 yoğun kare yoksa nesne yok say

  return {
    minX: minC * GRID_BOYUTU,
    maxX: (maxC + 1) * GRID_BOYUTU,
    minY: minR * GRID_BOYUTU,
    maxY: (maxR + 1) * GRID_BOYUTU
  };
}

// Çerçevenin titremesini engelleyen yumuşatma (EMA) fonksiyonu
function kutuYumusat(eski, yeni) {
  if (!yeni) return null;
  if (!eski) return yeni;
  const a = 0.35; // Küçük değer = daha sabit/yumuşak hareket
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
    // Karanlık gölgeleri ve soluk renkleri (beyaz/gri/ahşap/ten) direkt ele
    if (v < 0.25 || s < 0.40) continue;

    const idx = i / 4;
    const x = idx % canvas.width;
    const y = Math.floor(idx / canvas.width);
    const cellIdx = Math.floor(y / GRID_BOYUTU) * cols + Math.floor(x / GRID_BOYUTU);

    // 1. SAF MAVİ (205° - 250°) -> Yeşil/turkuaz ile araya geniş boşluk koyduk
    if (h >= 205 && h <= 250 && s > 0.45) {
      maviGrid[cellIdx]++;
    }
    // 2. SAF KIRMIZI (0° - 10° veya 345° - 360°) -> Turuncu ve ten rengini eler
    else if ((h <= 10 || h >= 345) && s > 0.55) {
      kirmiziGrid[cellIdx]++;
    }
    // 3. SAF YEŞİL (85° - 145°) -> Mavi ve sarıdan tamamen ayrıldı
    else if (h >= 85 && h <= 145 && s > 0.40) {
      yesilGrid[cellIdx]++;
    }
  }

  // Her 10x10 karede en az 18 piksel varsa geçerli say (parazit engelleme)
  yumusakMavi = kutuYumusat(yumusakMavi, gridKutuBul(maviGrid, cols, rows, 18));
  yumusakKirmizi = kutuYumusat(yumusakKirmizi, gridKutuBul(kirmiziGrid, cols, rows, 15));
  yumusakYesil = kutuYumusat(yumusakYesil, gridKutuBul(yesilGrid, cols, rows, 18));

  let istasyonMerkez = null;

  // --- 1. ROBOT (MAVİ) ---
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

  // --- 2. İLAÇ KUTUSU (KIRMIZI) ---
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

  // --- 3. ŞARJ İSTASYONU (YEŞİL) ---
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

  // --- TEST AKTİFSE HESAPLAMALAR ---
  if (testAktif && anlikRobot) {
    ctx.beginPath();
    ctx.arc(baslangicX, baslangicY, 5, 0, 2 * Math.PI);
    ctx.fillStyle = "yellow";
    ctx.fill();

    const mesafeCm = mesafeHesapla(anlikRobot.x, anlikRobot.y, baslangicX, baslangicY) / pikselPerCm;
    mesafeBilgi.innerText = `Mesafe: ${mesafeCm.toFixed(1)} cm (${(mesafeCm / 100).toFixed(2)} m)`;
    mesafeBilgi.style.color = (mesafeCm >= 80 && mesafeCm <= 120) ? "#00e676" : "#ffeb3b";

    const simdi = Date.now();
    if (simdi - sonYonZamani >= 300) {
      const farkX = anlikRobot.x - sonYonX;
      if (farkX > 6) durumBilgi.innerText = "Yön: Sağa / İleri hareket ediyor";
      else if (farkX < -6) durumBilgi.innerText = "Yön: Sola / Geri hareket ediyor";
      else durumBilgi.innerText = "Durum: Sabit duruyor";
      sonYonX = anlikRobot.x;
      sonYonZamani = simdi;
    }

    if (kutuDustu) {
      kutuBilgi.innerText = "İlaç Kutusu: DÜŞTÜ! (TEST KALDI)";
      kutuBilgi.style.color = "#ff5252";
    } else if (baslangicKutuFarkY === null) {
      kutuBilgi.innerText = "İlaç Kutusu: Başlangıçta kırmızı nesne yoktu";
      kutuBilgi.style.color = "#ffeb3b";
    } else if (anlikKutu) {
      const anlikFarkX = anlikKutu.x - anlikRobot.x;
      const anlikFarkY = anlikKutu.y - anlikRobot.y;
      const asagiKaymaCm = (anlikFarkY - baslangicKutuFarkY) / pikselPerCm;
      const yatayKaymaCm = Math.abs(anlikFarkX - baslangicKutuFarkX) / pikselPerCm;

      if (asagiKaymaCm > 4.0 || yatayKaymaCm > 10.0) {
        kutuDustu = true;
        kutuBilgi.innerText = "İlaç Kutusu: DÜŞTÜ! (TEST KALDI)";
        kutuBilgi.style.color = "#ff5252";
      } else {
        kutuBilgi.innerText = "İlaç Kutusu: Paralel & Güvende";
        kutuBilgi.style.color = "#00e676";
      }
    } else {
      kutuBilgi.innerText = "İlaç Kutusu: Anlık görünmüyor...";
      kutuBilgi.style.color = "#ffeb3b";
    }

    if (istasyonMerkez) {
      const istasyonUzaklikCm = mesafeHesapla(anlikRobot.x, anlikRobot.y, istasyonMerkez.x, istasyonMerkez.y) / pikselPerCm;
      if (istasyonUzaklikCm < 25) {
        sarjBilgi.innerText = `Şarj İstasyonu: BÖLGEDE (${istasyonUzaklikCm.toFixed(0)} cm)`;
        sarjBilgi.style.color = "#00e676";
      } else {
        sarjBilgi.innerText = `Şarj İstasyonu: Uzakta (${istasyonUzaklikCm.toFixed(0)} cm)`;
        sarjBilgi.style.color = "#aaa";
      }
    } else {
      sarjBilgi.innerText = "Şarj İstasyonu: Görünmüyor";
      sarjBilgi.style.color = "#aaa";
    }
  }

  requestAnimationFrame(kareIsleme);
}