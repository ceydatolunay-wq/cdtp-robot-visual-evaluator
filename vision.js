const video = document.getElementById("kamera");
const canvas = document.getElementById("tuval");
const ctx = canvas.getContext("2d", { willReadFrequently: true });

const wsUrlInput = document.getElementById("wsUrl");
const wsBaglanBtn = document.getElementById("wsBaglanBtn");
const telemetriBilgi = document.getElementById("telemetriBilgi");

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
const raporBtn = document.getElementById("raporBtn");

// --- AYARLANABİLİR EŞİK DEĞERLERİ ---
const GERCEK_GENISLIK_CM = 14.5; // Robottaki KIRMIZI kağıdın yatay uzunluğu (cm)
const DUSME_ASAGI_CM = 6.0;      // Başlangıca göre aşağı kayma eşiği
const DUSME_YATAY_CM = 12.0;     // Başlangıca göre yatay ayrılma eşiği
const KUTU_MAX_MESAFE_CM = 10.0; // Robot ve kutu merkezleri arası maks mesafe (cm)
const SARJ_YANASMA_CM = 15.0;    // Şarj olabilir eşiği (< 15 cm)
const SARJ_BOLGE_CM = 20.0;      // Yaklaşma bölgesi eşiği (< 20 cm)
const GRID_BOYUTU = 10;

let testAktif = false;
let boyutAyarlandi = false;
let baslangicZamani = 0;
let baslangicX = null, baslangicY = null;
let pikselPerCm = null;

// Test istatistikleri
let anlikMesafeCm = 0;
let maxMesafeCm = 0;
let maxEgim = 0;
let istasyonaUlasti = false;
let sarjDogrulandi = false;
let sonRaporMetni = "";

let baslangicKutuFarkX = null;
let baslangicKutuFarkY = null;
let kutuDustu = false;

let sonYonX = null;
let sonYonZamani = 0;

let yumusakKirmizi = null; // Robot
let yumusakMavi = null;    // İlaç Kutusu
let yumusakYesil = null;   // Şarj İstasyonu

let anlikRobot = null, anlikGenislikPx = null;
let anlikKutu = null;

// --- WEBSOCKET (1 Hz TELEMETRİ) ---
let ws = null;
let wsBagli = false;
let sonTelemetri = { seq: 0, tilt: 0, chg: 0, bat: 0, cmd: "-" };

wsBaglanBtn.addEventListener("click", () => {
  if (ws) ws.close();
  const url = wsUrlInput.value.trim();
  telemetriBilgi.innerText = "Bağlanılıyor: " + url;

  try {
    ws = new WebSocket(url);
    ws.onopen = () => {
      wsBagli = true;
      telemetriBilgi.innerText = "Telemetri: Bağlandı (Veri bekleniyor...)";
      telemetriBilgi.style.borderLeftColor = "#00e676";
    };
    ws.onmessage = (event) => {
      try {
        const veri = JSON.parse(event.data);
        sonTelemetri = veri;
        const sarjYazi = veri.chg === 1 ? "ŞARJ OLUYOR" : "Hayır";
        telemetriBilgi.innerText = `Eğim: ${veri.tilt}° | Şarj: ${sarjYazi} | Pil: %${veri.bat} | Komut: ${veri.cmd} (#${veri.seq})`;

        if (testAktif) {
          if (Math.abs(veri.tilt) > maxEgim) maxEgim = Math.abs(veri.tilt);
          if (veri.chg === 1) sarjDogrulandi = true;
        }
      } catch (e) {
        telemetriBilgi.innerText = "Hatalı JSON: " + event.data;
      }
    };
    ws.onerror = () => {
      wsBagli = false;
      telemetriBilgi.innerText = "Bağlantı hatası (HTTPS -> ws:// engeli veya yanlış IP/Port)";
      telemetriBilgi.style.borderLeftColor = "#ff5252";
    };
    ws.onclose = () => {
      wsBagli = false;
      telemetriBilgi.style.borderLeftColor = "#ff9100";
    };
  } catch (err) {
    telemetriBilgi.innerText = "WebSocket engellendi: " + err.message;
  }
});

// --- VİDEO KAYIT (MediaRecorder) ---
let mediaRecorder = null;
let videoParcalari = [];

function videoKaydiBaslat() {
  videoParcalari = [];
  try {
    const stream = canvas.captureStream(15);
    mediaRecorder = new MediaRecorder(stream, { mimeType: "video/webm" });
    mediaRecorder.ondataavailable = (e) => {
      if (e.data.size > 0) videoParcalari.push(e.data);
    };
    mediaRecorder.onstop = () => {
      const blob = new Blob(videoParcalari, { type: "video/webm" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `robot_test_${gorevSec.value}_${Date.now()}.webm`;
      a.click();
    };
    mediaRecorder.start();
  } catch (e) {
    console.log("Video kaydı desteklenmiyor:", e);
  }
}

function videoKaydiDurdur() {
  if (mediaRecorder && mediaRecorder.state !== "inactive") {
    mediaRecorder.stop();
  }
}

// --- SHA-256 ÖZET HESAPLAMA ---
async function sha256Hesapla(metin) {
  const veri = new TextEncoder().encode(metin);
  const hashBuffer = await crypto.subtle.digest("SHA-256", veri);
  return Array.from(new Uint8Array(hashBuffer))
    .map(b => b.toString(16).padStart(2, "0"))
    .join("");
}

raporBtn.addEventListener("click", () => {
  const blob = new Blob([sonRaporMetni], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `robot_rapor_${gorevSec.value}_${Date.now()}.txt`;
  a.click();
});

// --- KAMERAYI BAŞLAT ---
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
    bilgi.innerText = "Önce kameraya KIRMIZI robotu göster!";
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
  maxEgim = Math.abs(sonTelemetri.tilt || 0);
  istasyonaUlasti = false;
  sarjDogrulandi = (sonTelemetri.chg === 1);
  kutuDustu = false;

  if (anlikKutu) {
    baslangicKutuFarkX = anlikKutu.x - anlikRobot.x;
    baslangicKutuFarkY = anlikKutu.y - anlikRobot.y;
  } else {
    baslangicKutuFarkX = null;
    baslangicKutuFarkY = null;
  }

  sonucKutusu.style.display = "none";
  raporBtn.style.display = "none";
  gorevSec.disabled = true;
  baslatBtn.disabled = true;
  bitirBtn.disabled = false;
  testAktif = true;

  videoKaydiBaslat();
  bilgi.innerText = `Kayıt & Test aktif! (14.5 cm -> 1 cm ≈ ${pikselPerCm.toFixed(1)} px)`;
});

bitirBtn.addEventListener("click", () => testiSonlandir());

async function testiSonlandir(otomatikSebep = null) {
  testAktif = false;
  videoKaydiDurdur();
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
    if (gecenSn >= 28 && !kutuDustu && maxMesafeCm < 25) {
      gecti = true;
      mesaj = `GEÇTİ (${gecenSn.toFixed(1)} sn denge)`;
    } else {
      mesaj = `KALDI (Süre: ${gecenSn.toFixed(1)} sn, Kayma: ${maxMesafeCm.toFixed(0)} cm)`;
    }
  } else if (gorev === "yonlendirme") {
    if (anlikMesafeCm >= 80 && anlikMesafeCm <= 120 && !kutuDustu) {
      gecti = true;
      mesaj = `GEÇTİ (${(anlikMesafeCm / 100).toFixed(2)} m)`;
    } else {
      mesaj = `KALDI (Mesafe: ${(anlikMesafeCm / 100).toFixed(2)} m, Hedef: 0.8-1.2 m)`;
    }
  } else if (gorev === "sarj") {
    const sarjOk = wsBagli ? sarjDogrulandi : true;
    if (istasyonaUlasti && sarjOk && !kutuDustu) {
      gecti = true;
      mesaj = wsBagli ? "GEÇTİ (Bölge + chg=1 Doğrulandı)" : "GEÇTİ (İstasyon Bölgesi - Çevrimdışı)";
    } else {
      mesaj = `KALDI (Bölge: ${istasyonaUlasti ? "OK" : "Yok"}, Şarj: ${sarjDogrulandi ? "OK" : "Yok"})`;
    }
  } else if (gorev === "tam") {
    const sarjOk = wsBagli ? sarjDogrulandi : true;
    if (!kutuDustu && maxMesafeCm >= 80 && istasyonaUlasti && sarjOk) {
      gecti = true;
      mesaj = `GEÇTİ (Tam Görev - ${gecenSn.toFixed(1)} sn)`;
    } else {
      mesaj = `KALDI (Max: ${maxMesafeCm.toFixed(0)} cm, İstasyon: ${istasyonaUlasti ? "OK" : "Yok"})`;
    }
  }

  sonucKutusu.innerText = mesaj;
  sonucKutusu.className = gecti ? "gecti" : "kaldi";
  sonucKutusu.style.display = "block";
  bilgi.innerText = "Test bitti. Video indirildi, raporu aşağıdan indirebilirsin.";

  const raporGovde = [
    "=== YTU CDTP MODUL D - TEST RAPORU ===",
    `Tarih/Saat      : ${new Date().toLocaleString("tr-TR")}`,
    `Gorev           : ${gorev.toUpperCase()}`,
    `Sonuc           : ${mesaj}`,
    `Sure            : ${gecenSn.toFixed(2)} sn`,
    `Anlik Mesafe    : ${anlikMesafeCm.toFixed(1)} cm`,
    `Maks Mesafe     : ${maxMesafeCm.toFixed(1)} cm`,
    `Ilac Kutusu     : ${kutuDustu ? "DUSTU" : "GUVENDE"}`,
    `Sarj Bolgesi    : ${istasyonaUlasti ? "ULASTI" : "ULASMADI"}`,
    `Telemetri Bagli : ${wsBagli ? "EVET" : "HAYIR (Cevrimdisi)"}`,
    `Maks Egim       : ${maxEgim.toFixed(2)} derece`,
    `Sarj Verisi(chg): ${sarjDogrulandi ? "1 (Sarj Oldu)" : "0"}`,
    `Son Pil (bat)   : %${sonTelemetri.bat}`
  ].join("\n");

  const imza = await sha256Hesapla(raporGovde);
  sonRaporMetni = `${raporGovde}\n\nSHA-256 IMZA:\n${imza}\n`;
  raporBtn.style.display = "block";
}

function mesafeHesapla(x1, y1, x2, y2) {
  return Math.sqrt((x1 - x2) ** 2 + (y1 - y2) ** 2);
}

function gridKutuBul(grid, cols, rows, minHucrePikseli) {
  let minC = cols, maxC = -1, minR = rows, maxR = -1, gecerliHucre = 0;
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

  const kirmiziGrid = new Uint16Array(cols * rows);
  const maviGrid = new Uint16Array(cols * rows);
  const yesilGrid = new Uint16Array(cols * rows);

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];

    const idx = i / 4;
    const x = idx % canvas.width;
    const y = Math.floor(idx / canvas.width);
    const cellIdx = Math.floor(y / GRID_BOYUTU) * cols + Math.floor(x / GRID_BOYUTU);

    // SAF RGB BASKINLIK FİLTRELERİ (Canlı ana renk kartonlar için)
    // 1. KIRMIZI (Robot): R diğer iki kanalın en az 1.6 katı ve yeterince parlak
    if (r > 110 && r > g * 1.6 && r > b * 1.6) {
      kirmiziGrid[cellIdx]++;
    }
    // 2. MAVİ (İlaç Kutusu): B diğer iki kanaldan belirgin yüksek
    else if (b > 95 && b > r * 1.5 && b > g * 1.3) {
      maviGrid[cellIdx]++;
    }
    // 3. YEŞİL (Şarj İstasyonu): G diğer iki kanaldan belirgin yüksek
    else if (g > 90 && g > r * 1.35 && g > b * 1.35) {
      yesilGrid[cellIdx]++;
    }
  }

  yumusakKirmizi = kutuYumusat(yumusakKirmizi, gridKutuBul(kirmiziGrid, cols, rows, 18));
  yumusakMavi = kutuYumusat(yumusakMavi, gridKutuBul(maviGrid, cols, rows, 15));
  yumusakYesil = kutuYumusat(yumusakYesil, gridKutuBul(yesilGrid, cols, rows, 18));

  let istasyonMerkez = null;

  // --- 1. ROBOT (KIRMIZI) ---
  if (yumusakKirmizi) {
    anlikRobot = {
      x: Math.round((yumusakKirmizi.minX + yumusakKirmizi.maxX) / 2),
      y: Math.round((yumusakKirmizi.minY + yumusakKirmizi.maxY) / 2)
    };
    anlikGenislikPx = yumusakKirmizi.maxX - yumusakKirmizi.minX;
    ctx.strokeStyle = "#ff1744";
    ctx.lineWidth = 3;
    ctx.strokeRect(yumusakKirmizi.minX, yumusakKirmizi.minY, anlikGenislikPx, yumusakKirmizi.maxY - yumusakKirmizi.minY);
  } else {
    anlikRobot = null;
  }

  // --- 2. İLAÇ KUTUSU (MAVİ) ---
  if (yumusakMavi) {
    anlikKutu = {
      x: Math.round((yumusakMavi.minX + yumusakMavi.maxX) / 2),
      y: Math.round((yumusakMavi.minY + yumusakMavi.maxY) / 2)
    };
    ctx.strokeStyle = "#2979ff";
    ctx.lineWidth = 3;
    ctx.strokeRect(yumusakMavi.minX, yumusakMavi.minY, yumusakMavi.maxX - yumusakMavi.minX, yumusakMavi.maxY - yumusakMavi.minY);
    if (!testAktif) {
      kutuBilgi.innerText = "İlaç Kutusu (Mavi): Görüldü!";
      kutuBilgi.style.color = "#2979ff";
    }
  } else {
    anlikKutu = null;
    if (!testAktif) {
      kutuBilgi.innerText = "İlaç Kutusu (Mavi): Aranıyor...";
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

  // --- TEST AKTİFSE CANLI ÖLÇÜM ---
  if (testAktif) {
    const gecenSn = (Date.now() - baslangicZamani) / 1000;
    sureBilgi.innerText = `Süre: ${gecenSn.toFixed(1)} sn`;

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

      if (baslangicKutuFarkY !== null && anlikKutu) {
        const asagiKaymaCm = ((anlikKutu.y - anlikRobot.y) - baslangicKutuFarkY) / pikselPerCm;
        const yatayKaymaCm = Math.abs((anlikKutu.x - anlikRobot.x) - baslangicKutuFarkX) / pikselPerCm;
        const kutuMesafeCm = mesafeHesapla(anlikRobot.x, anlikRobot.y, anlikKutu.x, anlikKutu.y) / pikselPerCm;

        if (asagiKaymaCm > DUSME_ASAGI_CM || yatayKaymaCm > DUSME_YATAY_CM || kutuMesafeCm > KUTU_MAX_MESAFE_CM) {
          kutuDustu = true;
          kutuBilgi.innerText = `İlaç Kutusu: DÜŞTÜ! (Mesafe: ${kutuMesafeCm.toFixed(1)} cm)`;
          kutuBilgi.style.color = "#ff5252";
          testiSonlandir("İlaç Kutusu Düştü");
          requestAnimationFrame(kareIsleme);
          return;
        } else {
          kutuBilgi.innerText = `İlaç Kutusu: Paralel & Güvende (${kutuMesafeCm.toFixed(1)} cm)`;
          kutuBilgi.style.color = "#00e676";
        }
      }

      if (istasyonMerkez) {
        const istasyonUzaklikCm = mesafeHesapla(anlikRobot.x, anlikRobot.y, istasyonMerkez.x, istasyonMerkez.y) / pikselPerCm;
        if (istasyonUzaklikCm < SARJ_YANASMA_CM) {
          istasyonaUlasti = true;
          sarjBilgi.innerText = `Şarj İstasyonu: YANAŞTI - Şarj Olabilir (${istasyonUzaklikCm.toFixed(1)} cm)`;
          sarjBilgi.style.color = "#00e676";
        } else if (istasyonUzaklikCm < SARJ_BOLGE_CM) {
          sarjBilgi.innerText = `Şarj İstasyonu: Yaklaşıyor (${istasyonUzaklikCm.toFixed(1)} cm)`;
          sarjBilgi.style.color = "#ffeb3b";
        } else {
          sarjBilgi.innerText = `Şarj İstasyonu: Uzakta (${istasyonUzaklikCm.toFixed(0)} cm)`;
          sarjBilgi.style.color = "#aaa";
        }
      }
    }
  }

  requestAnimationFrame(kareIsleme);
}