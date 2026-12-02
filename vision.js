const video = document.getElementById("kamera");
const canvas = document.getElementById("tuval");
const ctx = canvas.getContext("2d", { willReadFrequently: true });

const bilgi = document.getElementById("bilgi");
const mesafeBilgi = document.getElementById("mesafeBilgi");
const durumBilgi = document.getElementById("durumBilgi");
const baslatBtn = document.getElementById("baslatBtn");

// Mavi işaretleyicinin gerçek genişliği (cm cinsinden - test ettiğin objeye göre değiştir)
const GERCEK_GENISLIK_CM = 2.0;

let testAktif = false;
let baslangicX = null, baslangicY = null;
let oncekiX = null;
let pikselPerCm = null;

let anlikX = null, anlikY = null, anlikGenislikPx = null;

// Kamerayı başlat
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

// Testi Başlat / Sıfırla butonuna basıldığında
baslatBtn.addEventListener("click", () => {
  if (anlikX === null || anlikGenislikPx < 5) {
    bilgi.innerText = "Önce kameraya mavi nesneyi göster!";
    return;
  }
  baslangicX = anlikX;
  baslangicY = anlikY;
  oncekiX = anlikX;
  pikselPerCm = anlikGenislikPx / GERCEK_GENISLIK_CM;
  testAktif = true;
  bilgi.innerText = `Kalibre edildi (1 cm ≈ ${pikselPerCm.toFixed(1)} px)`;
});

function kareIsleme() {
  ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
  const frame = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const data = frame.data;

  let toplamX = 0, toplamY = 0, maviSayisi = 0;
  let minX = canvas.width, maxX = 0;

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];

    if (b > 130 && r < 90 && g < 110) {
      const pikselIndeksi = i / 4;
      const x = pikselIndeksi % canvas.width;
      const y = Math.floor(pikselIndeksi / canvas.width);

      toplamX += x;
      toplamY += y;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      maviSayisi++;
    }
  }

  if (maviSayisi > 50) {
    anlikX = Math.round(toplamX / maviSayisi);
    anlikY = Math.round(toplamY / maviSayisi);
    anlikGenislikPx = maxX - minX;

    // Kırmızı merkez noktası çiz
    ctx.beginPath();
    ctx.arc(anlikX, anlikY, 6, 0, 2 * Math.PI);
    ctx.fillStyle = "red";
    ctx.fill();

    if (testAktif) {
      // Başlangıç noktasını yeşil nokta ile işaretle
      ctx.beginPath();
      ctx.arc(baslangicX, baslangicY, 5, 0, 2 * Math.PI);
      ctx.fillStyle = "lime";
      ctx.fill();

      // Başlangıçtan itibaren katedilen mesafe (Öklid mesafesi)
      const dx = anlikX - baslangicX;
      const dy = anlikY - baslangicY;
      const mesafePx = Math.sqrt(dx * dx + dy * dy);
      const mesafeCm = mesafePx / pikselPerCm;

      mesafeBilgi.innerText = `Mesafe: ${mesafeCm.toFixed(1)} cm (${(mesafeCm / 100).toFixed(2)} m)`;

      // Şartname kabul aralığı kontrolü (80 cm - 120 cm)
      if (mesafeCm >= 80 && mesafeCm <= 120) {
        mesafeBilgi.style.color = "#00e676"; // Yeşil (GEÇTİ aralığı)
      } else {
        mesafeBilgi.style.color = "#ffeb3b"; // Sarı
      }

      // Basit yön tespiti
      const farkX = anlikX - oncekiX;
      if (farkX > 2) {
        durumBilgi.innerText = "Yön: Sağa / İleri hareket ediyor";
      } else if (farkX < -2) {
        durumBilgi.innerText = "Yön: Sola / Geri hareket ediyor";
      } else {
        durumBilgi.innerText = "Durum: Sabit duruyor";
      }
      oncekiX = anlikX;
    }
  } else {
    anlikX = null;
    if (!testAktif) bilgi.innerText = "Mavi nesne aranıyor...";
  }

  requestAnimationFrame(kareIsleme);
}