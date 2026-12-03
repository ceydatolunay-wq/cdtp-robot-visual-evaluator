const video = document.getElementById("kamera");
const canvas = document.getElementById("tuval");
const ctx = canvas.getContext("2d", { willReadFrequently: true });

const bilgi = document.getElementById("bilgi");
const mesafeBilgi = document.getElementById("mesafeBilgi");
const durumBilgi = document.getElementById("durumBilgi");
const baslatBtn = document.getElementById("baslatBtn");

const GERCEK_GENISLIK_CM = 8.5;

let testAktif = false;
let boyutAyarlandi = false;
let baslangicX = null, baslangicY = null;
let pikselPerCm = null;

let sonYonX = null;
let sonYonZamani = 0;

let anlikX = null, anlikY = null, anlikGenislikPx = null;

// 1. Kamerayı başlat (Event beklemeden doğrudan döngüye girer)
navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } })
  .then((stream) => {
    video.srcObject = stream;
    video.play();
    bilgi.innerText = "Mavi nesneyi gösterip 'Testi Başlat'a bas.";
    requestAnimationFrame(kareIsleme);
  })
  .catch((err) => {
    bilgi.innerText = "Kamera açılamadı: " + err.message;
  });

// Testi Başlat / Sıfırla butonu
baslatBtn.addEventListener("click", () => {
  if (anlikX === null || anlikGenislikPx < 10) {
    bilgi.innerText = "Önce kameraya mavi nesneyi göster!";
    return;
  }
  baslangicX = anlikX;
  baslangicY = anlikY;
  sonYonX = anlikX;
  sonYonZamani = Date.now();
  pikselPerCm = anlikGenislikPx / GERCEK_GENISLIK_CM;
  testAktif = true;
  bilgi.innerText = `Kalibre edildi (1 cm ≈ ${pikselPerCm.toFixed(1)} px)`;
});

function kareIsleme() {
  // Video henüz hazır değilse bir sonraki kareyi bekle
  if (video.readyState < 2) {
    requestAnimationFrame(kareIsleme);
    return;
  }

  // İlk görüntü geldiğinde canvas oranını bir kez düzelt (Basıklığı çözer)
  if (!boyutAyarlandi && video.videoWidth > 0) {
    const oran = video.videoHeight / video.videoWidth;
    canvas.width = 320;
    canvas.height = Math.round(320 * oran);
    boyutAyarlandi = true;
  }

  ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
  const frame = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const data = frame.data;

  let maviSayisi = 0;
  let minX = canvas.width, maxX = 0;
  let minY = canvas.height, maxY = 0;

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];

    if (b > 95 && b > r + 30 && b > g + 15) {
      const pikselIndeksi = i / 4;
      const x = pikselIndeksi % canvas.width;
      const y = Math.floor(pikselIndeksi / canvas.width);

      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
      maviSayisi++;
    }
  }

  if (maviSayisi > 60) {
    anlikX = Math.round((minX + maxX) / 2);
    anlikY = Math.round((minY + maxY) / 2);
    anlikGenislikPx = maxX - minX;

    // Sarı çerçeve
    ctx.strokeStyle = "yellow";
    ctx.lineWidth = 2;
    ctx.strokeRect(minX, minY, maxX - minX, maxY - minY);

    // Kırmızı merkez noktası
    ctx.beginPath();
    ctx.arc(anlikX, anlikY, 5, 0, 2 * Math.PI);
    ctx.fillStyle = "red";
    ctx.fill();

    if (testAktif) {
      ctx.beginPath();
      ctx.arc(baslangicX, baslangicY, 5, 0, 2 * Math.PI);
      ctx.fillStyle = "lime";
      ctx.fill();

      const dx = anlikX - baslangicX;
      const dy = anlikY - baslangicY;
      const mesafeCm = Math.sqrt(dx * dx + dy * dy) / pikselPerCm;

      mesafeBilgi.innerText = `Mesafe: ${mesafeCm.toFixed(1)} cm (${(mesafeCm / 100).toFixed(2)} m)`;
      mesafeBilgi.style.color = (mesafeCm >= 80 && mesafeCm <= 120) ? "#00e676" : "#ffeb3b";

      const simdi = Date.now();
      if (simdi - sonYonZamani >= 300) {
        const farkX = anlikX - sonYonX;
        if (farkX > 6) {
          durumBilgi.innerText = "Yön: Sağa / İleri hareket ediyor";
        } else if (farkX < -6) {
          durumBilgi.innerText = "Yön: Sola / Geri hareket ediyor";
        } else {
          durumBilgi.innerText = "Durum: Sabit duruyor";
        }
        sonYonX = anlikX;
        sonYonZamani = simdi;
      }
    }
  } else {
    anlikX = null;
    if (!testAktif) bilgi.innerText = "Mavi nesne aranıyor...";
  }

  requestAnimationFrame(kareIsleme);
}