const video = document.getElementById("kamera");
const canvas = document.getElementById("tuval");
const ctx = canvas.getContext("2d", { willReadFrequently: true });
const bilgi = document.getElementById("bilgi");

// 1. Kamerayı başlat (Telefonda arka kamerayı, laptopta webcam'i açar)
navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } })
  .then((stream) => {
    video.srcObject = stream;
    video.play();
    bilgi.innerText = "Kamera açık! Mavi bir nesne göster.";
    requestAnimationFrame(kareIsleme);
  })
  .catch((err) => {
    bilgi.innerText = "Kamera açılamadı: " + err.message;
  });

// 2. Her saniye ~30 kez çalışan görüntü işleme döngüsü
function kareIsleme() {
  // Videodaki anlık kareyi tuvale (canvas) çiz
  ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

  // Tuvaldeki tüm piksellerin renk (R, G, B) verisini al
  const frame = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const data = frame.data;

  let toplamX = 0, toplamY = 0, maviSayisi = 0;

  // Pikselleri tara (her piksel 4 değerdir: R, G, B, Alpha)
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];

    // Parlak mavi renk filtresi (Mavi baskın, Kırmızı ve Yeşil düşükse)
    if (b > 130 && r < 90 && g < 110) {
      const pikselIndeksi = i / 4;
      const x = pikselIndeksi % canvas.width;
      const y = Math.floor(pikselIndeksi / canvas.width);

      toplamX += x;
      toplamY += y;
      maviSayisi++;
    }
  }

  // Yeterince mavi piksel bulunduysa (gürültüyü elemek için en az 50 piksel)
  if (maviSayisi > 50) {
    const merkezX = Math.round(toplamX / maviSayisi);
    const merkezY = Math.round(toplamY / maviSayisi);

    // Bulunan mavi nesnenin tam ortasına kırmızı bir hedef noktası çiz
    ctx.beginPath();
    ctx.arc(merkezX, merkezY, 8, 0, 2 * Math.PI);
    ctx.fillStyle = "red";
    ctx.fill();

    bilgi.innerText = `Mavi Nesne Konumu -> X: ${merkezX}, Y: ${merkezY}`;
  } else {
    bilgi.innerText = "Mavi nesne aranıyor...";
  }

  // Bir sonraki kare için döngüyü tekrarla
  requestAnimationFrame(kareIsleme);
}