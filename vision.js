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

let testAktif = false;
let boyutAyarlandi = false;
let baslangicX = null, baslangicY = null;
let pikselPerCm = null;

let baslangicKutuFarkX = null;
let baslangicKutuFarkY = null;
let kutuDustu = false;

let sonYonX = null;
let sonYonZamani = 0;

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

  let mavi = { sayi: 0, minX: canvas.width, maxX: 0, minY: canvas.height, maxY: 0 };
  let kirmizi = { sayi: 0, minX: canvas.width, maxX: 0, minY: canvas.height, maxY: 0 };
  let yesil = { sayi: 0, minX: canvas.width, maxX: 0, minY: canvas.height, maxY: 0 };

  for (let i = 0; i < data.length; i += 4) {
    const { h, s, v } = rgbToHsv(data[i], data[i + 1], data[i + 2]);
    if (v < 0.20 || s < 0.25) continue;

    const idx = i / 4;
    const x = idx % canvas.width;
    const y = Math.floor(idx / canvas.width);

    // 1. MAVİ (190° - 255°)
    if (h >= 190 && h <= 255 && s > 0.30) {
      mavi.sayi++;
      if (x < mavi.minX) mavi.minX = x;
      if (x > mavi.maxX) mavi.maxX = x;
      if (y < mavi.minY) mavi.minY = y;
      if (y > mavi.maxY) mavi.maxY = y;
    }
    // 2. KIRMIZI (0° - 20° veya 340° - 360°)
    else if ((h <= 20 || h >= 340) && s > 0.45) {
      kirmizi.sayi++;
      if (x < kirmizi.minX) kirmizi.minX = x;
      if (x > kirmizi.maxX) kirmizi.maxX = x;
      if (y < kirmizi.minY) kirmizi.minY = y;
      if (y > kirmizi.maxY) kirmizi.maxY = y;
    }
    // 3. YEŞİL (75° - 165°)
    else if (h >= 75 && h <= 165) {
      yesil.sayi++;
      if (x < yesil.minX) yesil.minX = x;
      if (x > yesil.maxX) yesil.maxX = x;
      if (y < yesil.minY) yesil.minY = y;
      if (y > yesil.maxY) yesil.maxY = y;
    }
  }

  let istasyonMerkez = null;

  // --- 1. ROBOT (MAVİ ÇERÇEVE) ---
  if (mavi.sayi > 40) {
    anlikRobot = {
      x: Math.round((mavi.minX + mavi.maxX) / 2),
      y: Math.round((mavi.minY + mavi.maxY) / 2)
    };
    anlikGenislikPx = mavi.maxX - mavi.minX;

    ctx.strokeStyle = "#2979ff"; // Mavi çerçeve
    ctx.lineWidth = 3;
    ctx.strokeRect(mavi.minX, mavi.minY, mavi.maxX - mavi.minX, mavi.maxY - mavi.minY);
  } else {
    anlikRobot = null;
  }

  // --- 2. İLAÇ KUTUSU (KIRMIZI ÇERÇEVE) ---
  if (kirmizi.sayi > 30) {
    anlikKutu = {
      x: Math.round((kirmizi.minX + kirmizi.maxX) / 2),
      y: Math.round((kirmizi.minY + kirmizi.maxY) / 2)
    };

    ctx.strokeStyle = "#ff1744"; // Kırmızı çerçeve
    ctx.lineWidth = 3;
    ctx.strokeRect(kirmizi.minX, kirmizi.minY, kirmizi.maxX - kirmizi.minX, kirmizi.maxY - kirmizi.minY);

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

  // --- 3. ŞARJ İSTASYONU (YEŞİL ÇERÇEVE) ---
  if (yesil.sayi > 30) {
    istasyonMerkez = {
      x: Math.round((yesil.minX + yesil.maxX) / 2),
      y: Math.round((yesil.minY + yesil.maxY) / 2)
    };

    ctx.strokeStyle = "#00e676"; // Yeşil çerçeve
    ctx.lineWidth = 3;
    ctx.strokeRect(yesil.minX, yesil.minY, yesil.maxX - yesil.minX, yesil.maxY - yesil.minY);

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