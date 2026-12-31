(function () {
  'use strict';

  const trigger = document.querySelector('.icon-trigger');
  const author = trigger.classList.contains('profile-icon');
  const icon = trigger.querySelector('img');
  const dialog = document.createElement('dialog');
  const close = document.createElement('button');
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!dialog.showModal || !ctx) return;

  dialog.className = 'icon-animation';
  dialog.setAttribute('aria-label', author ? 'Kuinのコードを入力し、実行するとTattが現れます' : '上からシルエットを描いて一礼します');
  close.type = 'button';
  close.setAttribute('aria-label', 'アニメーションを閉じる');
  canvas.setAttribute('aria-hidden', 'true');
  close.append(canvas);
  dialog.append(close);
  document.body.append(dialog);

  // images/header-icon.svg の余白を除いた120×120の座標で輪郭をたどる。
  const lower = new Path2D(
    'M39 64 Q34 80 30 90 L37 102 L37 106 L9 109 Q4 110 6 114 Q7 116 14 114 ' +
      'L35 112 Q36 121 54 119 L88 116 Q98 115 97 110 Q98 104 65 104 L65 98 Q79 94 66 64 Z ' +
      'M48 106 L48 102 L54 102 L54 106 Z',
  );
  const upper = new Path2D(
    'M39 65 L43 55 Q26 53 27 36 Q30 11 51 10 C51 -3 75 -1 75 10 Q58 3 60 11 Q73 15 75 34 L80 42 Q85 49 76 55 L66 61 L66 65 Z',
  );
  const scythe = new Path2D('M6 109 L86 40 C84 32 98 18 106 24 C119 34 119 76 96 97 Q104 53 92 46 L12 115 Q2 117 6 109 Z');
  const enable = () => {
    trigger.disabled = !icon.naturalWidth;
  };
  if (icon.complete) enable();
  else icon.addEventListener('load', enable, { once: true });
  trigger.addEventListener('click', play);

  const mix = (a, b, v) => a + (b - a) * v;
  function ease(t) {
    const u = Math.max(0, Math.min(1, t));
    return u * u * (3 - 2 * u);
  }

  function play(event) {
    if (dialog.open) return;
    const from = icon.getBoundingClientRect();
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    const { scrollX, scrollY } = window;
    const controller = new AbortController();
    const { signal } = controller;
    dialog.classList.toggle('from-pointer', event.detail > 0);
    dialog.showModal();
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    const density = Math.min(devicePixelRatio, 2, 2880 / Math.max(w, h));
    canvas.width = Math.round(w * density);
    canvas.height = Math.round(h * density);
    icon.style.visibility = 'hidden';
    dialog.addEventListener('click', stop, { signal });
    dialog.addEventListener('cancel', stop, { signal });
    // 実行中のプログラムへ閉じるための Esc を渡さない。
    window.addEventListener(
      'keydown',
      (e) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          stop();
        } else if (e.key === 'Tab') stop();
      },
      { capture: true, signal },
    );
    window.addEventListener(
      'scroll',
      () => {
        if (window.scrollX !== scrollX || window.scrollY !== scrollY) stop();
      },
      { signal },
    );
    for (const type of ['resize', 'orientationchange', 'pagehide']) window.addEventListener(type, stop, { signal });
    motion.addEventListener('change', stop, { signal });
    document.addEventListener('visibilitychange', stop, { signal });

    const fadeDuration = 0.36;
    const start = performance.now();
    let frame;
    let timer;
    let still;
    tick(start);

    function tick(now) {
      const duration = author ? 4.2 : 3.4;
      const t = motion.matches ? 3 : Math.max(0, (now - start) / 1000);
      if (t >= duration) return stop();
      const fade = ease(Math.min(t, duration - t) / fadeDuration);
      dialog.style.backgroundColor = 'rgb(255 255 255 / ' + fade + ')';
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.save();
      ctx.scale(density, density);
      const x = mix(from.left + from.width / 2, w / 2, fade);
      const y = mix(from.top + from.height / 2, h / 2, fade);
      ctx.translate(x, y);
      if (author) {
        const scale = Math.min(w / 640, h / 500, 1);
        runExample(t, fade, scale, from.width);
      } else {
        const maxSide = Math.min(w * 0.66, h * 0.66, 300);
        const side = mix(from.width, maxSide, fade);
        if (t > duration - fadeDuration && still === undefined) still = createSilhouette(Math.ceil(maxSide * density));
        ctx.scale(side / 120, side / 120);
        ctx.translate(-60, -60);
        scan(t, fade, still);
      }
      ctx.restore();
      if (motion.matches) timer = setTimeout(stop, 1600);
      else frame = requestAnimationFrame(tick);
    }

    function stop() {
      controller.abort();
      cancelAnimationFrame(frame);
      clearTimeout(timer);
      dialog.close();
      icon.style.removeProperty('visibility');
      canvas.width = 0;
      if (still) still.width = 0;
    }
  }

  // about.html 内だけで、エディタの入力と実行結果を描く。
  function runExample(t, fade, scale, original) {
    const run = ease((t - 2.06) / 0.16) - ease((t - 2.32) / 0.18);
    const result = ease((t - 2.38) / 0.32);
    const ink = '#302844';
    const violet = '#694497';
    const mono = '30px ui-monospace, monospace';
    ctx.save();
    ctx.scale(scale, scale);
    ctx.globalAlpha = fade;
    ctx.translate(-300, -220);
    ctx.beginPath();
    ctx.roundRect(1, 1, 598, 438, 18);
    ctx.fillStyle = 'white';
    ctx.fill();
    ctx.strokeStyle = '#8962b9';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.clip();
    ctx.fillStyle = '#f1ebfb';
    ctx.fillRect(0, 0, 600, 67);
    ctx.fillStyle = violet;
    ctx.font = 'bold 30px sans-serif';
    ctx.fillText('kuin-web', 24, 44);

    ctx.save();
    ctx.translate(474, 10 + 3 * run);
    ctx.fillStyle = run > 0.5 ? '#13703f' : '#aaffaa';
    ctx.strokeStyle = '#197c46';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(0, 0, 106, 46, 12);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = run > 0.5 ? 'white' : '#155331';
    ctx.beginPath();
    ctx.moveTo(14, 12);
    ctx.lineTo(31, 23);
    ctx.lineTo(14, 34);
    ctx.fill();
    ctx.font = 'bold 24px sans-serif';
    ctx.fillText('実行', 42, 32);
    ctx.restore();

    ctx.font = mono;
    ctx.fillStyle = '#807296';
    for (let i = 1; i <= 3; i++) ctx.fillText(i, 22, 66 + 47 * i);
    ctx.fillStyle = violet;
    ctx.fillText('func', 72, 113);
    ctx.fillText('end func', 72, 207);
    ctx.fillStyle = ink;
    ctx.fillText(' main()', 72 + ctx.measureText('func').width, 113);
    const code = 'do cui@print("Tatt")';
    const count = Math.max(0, Math.floor((t - 0.47) * 15));
    let x = 106;
    for (let i = 0; i < Math.min(count, code.length); i++) {
      ctx.fillStyle = i < 2 ? violet : i >= 13 && i <= 18 ? '#bf305c' : ink;
      ctx.fillText(code[i], x, 160);
      x += ctx.measureText(code[i]).width;
    }
    if (t < 2.09) {
      ctx.fillStyle = violet;
      ctx.fillRect(x + 2, 132, 3, 34);
    }
    ctx.fillStyle = '#c6dc82';
    ctx.fillRect(0, 236, 600, 2);
    if (result > 0) {
      ctx.globalAlpha *= result;
      ctx.fillStyle = ink;
      ctx.font = 'bold 74px ui-monospace, monospace';
      ctx.fillText('Tatt', 304, 361);
    }
    ctx.restore();

    if (result > 0) {
      const hop = 0.12 * Math.sin(Math.PI * ease((t - 2.45) / 0.44));
      const size = mix(original, scale * 142 * (result + hop), fade);
      ctx.globalAlpha = result;
      ctx.drawImage(icon, -101 * scale * fade - size / 2, mix(original / 2, 189 * scale, fade) - size, size, size);
    } else if (fade < 1) {
      ctx.globalAlpha = 1 - fade;
      ctx.drawImage(icon, -original / 2, -original / 2, original, original);
    }
  }

  // フェード中に腰や鎌の重なりだけが濃くならないよう、直立姿勢を再生ごとに一度だけ不透明で描く。
  function createSilhouette(size) {
    const layer = document.createElement('canvas');
    layer.width = layer.height = size;
    const brush = layer.getContext('2d');
    if (!brush) return null;
    brush.scale(size / 120, size / 120);
    drawSilhouette(brush, 0);
    return layer;
  }

  function drawSilhouette(ctx, bow) {
    ctx.fillStyle = '#db5671';
    ctx.fill(lower, 'evenodd');
    // 足元を動かさず、上体を傾ける。
    ctx.save();
    ctx.translate(52.5, 64);
    ctx.beginPath();
    ctx.arc(0, 0, 13.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.rotate(-0.51 * bow);
    ctx.translate(-52.5, -64);
    ctx.fill(upper);
    ctx.restore();

    // 柄の左端を地面に置いたまま、柄と刃を一体で傾ける。
    ctx.translate(9, 112);
    ctx.rotate(-0.2 * bow);
    ctx.translate(-9, -112);
    ctx.fill(scythe);
  }

  function scan(t, fade, still) {
    if (fade < 1) {
      ctx.globalAlpha = 1 - fade;
      ctx.drawImage(icon, 0, 0, 120, 120);
    }
    ctx.globalAlpha = fade;
    ctx.fillStyle = '#f4fff7';
    ctx.fillRect(-16, -16, 152, 152);
    ctx.lineWidth = 0.35;
    ctx.strokeStyle = '#cee9df';
    ctx.beginPath();
    for (let j = -12; j <= 132; j += 12) {
      ctx.moveTo(-16, j);
      ctx.lineTo(136, j);
      ctx.moveTo(j, -16);
      ctx.lineTo(j, 136);
    }
    ctx.stroke();
    ctx.lineWidth = 1.65;
    ctx.strokeStyle = '#8962b9';
    for (const x of [-16, 136])
      for (const y of [-16, 136]) {
        ctx.beginPath();
        ctx.moveTo(x + (x < 0 ? 13 : -13), y);
        ctx.lineTo(x, y);
        ctx.lineTo(x, y + (y < 0 ? 13 : -13));
        ctx.stroke();
      }
    const line = -10 + 140 * ease((t - 0.35) / 1.32);
    const bow = ease((t - 1.82) / 0.42) - ease((t - 2.41) / 0.46);
    ctx.save();
    ctx.beginPath();
    ctx.rect(-16, -16, 152, line + 16);
    ctx.clip();
    if (still) ctx.drawImage(still, 0, 0, 120, 120);
    else drawSilhouette(ctx, bow);
    ctx.restore();
    if (t < 1.76) {
      ctx.globalAlpha *= 1 - ease((t - 1.6) / 0.16);
      const glow = ctx.createLinearGradient(0, line - 14, 0, line);
      glow.addColorStop(0, 'rgb(48 211 133 / 0)');
      glow.addColorStop(1, 'rgb(48 211 133 / 0.52)');
      ctx.fillStyle = glow;
      ctx.fillRect(-11, Math.max(-16, line - 14), 142, Math.min(14, line + 16));
      ctx.fillStyle = '#008956';
      ctx.fillRect(-12, line - 0.65, 144, 1.3);
      for (const x of [-12, 132]) {
        ctx.beginPath();
        ctx.arc(x, line, 2.3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
})();
