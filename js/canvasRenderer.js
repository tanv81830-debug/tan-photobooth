// High-Resolution HTML5 Canvas Renderer for PuriPop! Booth (2x Retina + Film Grain + SVG Stickers)
import { LAYOUTS, FILTERS } from './frames.js?v=126';

const MAX_IMAGE_CACHE = 60;
const imageCache = new Map();

export function loadImage(src) {
  if (imageCache.has(src)) {
    const cached = imageCache.get(src);
    imageCache.delete(src);
    imageCache.set(src, cached);
    return Promise.resolve(cached);
  }
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (imageCache.size >= MAX_IMAGE_CACHE) {
        const oldestKey = imageCache.keys().next().value;
        imageCache.delete(oldestKey);
      }
      imageCache.set(src, img);
      resolve(img);
    };
    img.onerror = (err) => reject(err);
    img.src = src;
  });
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawSlotClipPath(ctx, x, y, w, h, radius = 14, shape = 'rounded') {
  if (shape === 'square') {
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.closePath();
  } else if (shape === 'circle') {
    ctx.beginPath();
    ctx.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
    ctx.closePath();
  } else if (shape === 'arch') {
    const r = w / 2;
    ctx.beginPath();
    ctx.moveTo(x, y + h);
    ctx.lineTo(x, y + r);
    ctx.arc(x + r, y + r, r, Math.PI, 0, false);
    ctx.lineTo(x + w, y + h);
    ctx.closePath();
  } else {
    drawRoundedRect(ctx, x, y, w, h, radius);
  }
}

function drawCoverImage(ctx, img, x, y, w, h, radius = 14, shape = 'rounded') {
  ctx.save();
  drawSlotClipPath(ctx, x, y, w, h, radius, shape);
  ctx.clip();

  const imgRatio = img.width / img.height;
  const slotRatio = w / h;
  let drawW, drawH, offsetX, offsetY;

  if (imgRatio > slotRatio) {
    drawH = h;
    drawW = h * imgRatio;
    offsetX = x - (drawW - w) / 2;
    offsetY = y;
  } else {
    drawW = w;
    drawH = w / imgRatio;
    offsetX = x;
    offsetY = y - (drawH - h) / 2;
  }

  ctx.drawImage(img, offsetX, offsetY, drawW, drawH);
  ctx.restore();
}

let grainPatternCanvas = null;
function getGrainCanvas() {
  if (grainPatternCanvas) return grainPatternCanvas;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const gctx = c.getContext('2d');
  for (let gy = 0; gy < 64; gy += 4) {
    for (let gx = 0; gx < 64; gx += 4) {
      const v = Math.random() > 0.5 ? 255 : 0;
      gctx.fillStyle = `rgb(${v},${v},${v})`;
      gctx.fillRect(gx, gy, 2, 2);
    }
  }
  grainPatternCanvas = c;
  return c;
}

// Procedural subtle analog film grain & vignette on each photo slot
function drawFilmEffects(ctx, x, y, w, h, grain = 0, vignette = 0, radius = 14) {
  if (!grain && !vignette) return;
  ctx.save();
  drawRoundedRect(ctx, x, y, w, h, radius);
  ctx.clip();

  if (vignette > 0) {
    const cx = x + w / 2;
    const cy = y + h / 2;
    const grad = ctx.createRadialGradient(cx, cy, Math.min(w, h) * 0.3, cx, cy, Math.max(w, h) * 0.72);
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(1, `rgba(18,12,24,${vignette})`);
    ctx.fillStyle = grad;
    ctx.fillRect(x, y, w, h);
  }

  if (grain > 0) {
    ctx.globalAlpha = grain * 0.45;
    const pat = ctx.createPattern(getGrainCanvas(), 'repeat');
    if (pat) {
      ctx.fillStyle = pat;
      ctx.fillRect(x, y, w, h);
    }
  }
  ctx.restore();
}

function drawBackgroundPattern(ctx, width, height, pattern, accentColor, isDark) {
  ctx.save();
  ctx.globalAlpha = isDark ? 0.14 : 0.16;

  if (pattern === 'dots') {
    ctx.fillStyle = accentColor;
    const step = 36;
    for (let y = 16; y < height; y += step) {
      for (let x = 16; x < width; x += step) {
        ctx.beginPath();
        ctx.arc(x + ((y / step) % 2 ? 18 : 0), y, 5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (pattern === 'checkered') {
    ctx.fillStyle = accentColor;
    const size = 44;
    for (let y = 0; y < height; y += size) {
      for (let x = 0; x < width; x += size) {
        if (((x / size) + (y / size)) % 2 === 0) {
          ctx.fillRect(x, y, size, size);
        }
      }
    }
  } else if (pattern === 'stripes') {
    ctx.fillStyle = accentColor;
    const stripeW = 28;
    for (let x = 0; x < width; x += stripeW * 2) {
      ctx.fillRect(x, 0, stripeW, height);
    }
  } else if (pattern === 'hearts') {
    ctx.font = '24px serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const step = 76;
    for (let y = 34; y < height; y += step) {
      for (let x = 34; x < width; x += step) {
        ctx.fillText('♥', x + ((y / step) % 2 ? 36 : 0), y);
      }
    }
  }
  ctx.restore();
}

function drawBarcode(ctx, x, y, w, h, color) {
  ctx.save();
  ctx.fillStyle = color;
  const bars = [2, 1, 3, 1, 1, 2, 3, 1, 2, 1, 1, 3, 2, 1, 2, 2, 1, 3, 1, 2];
  let cx = x;
  bars.forEach((bw, idx) => {
    const px = bw * (w / 34);
    if (idx % 2 === 0) ctx.fillRect(cx, y, px, h);
    cx += px;
  });
  ctx.restore();
}

function drawBuiltinDecor(ctx, layout, frame) {
  const { width, height, slots } = layout;
  const decor = frame.decor;
  ctx.save();

  // Slot borders
  slots.forEach((slot, idx) => {
    ctx.save();
    const r = decor === 'kodak35' ? 6 : 14;
    drawRoundedRect(ctx, slot.x, slot.y, slot.w, slot.h, r);
    ctx.lineWidth = decor === 'film' || decor === 'haru' ? 2.5 : 4;
    ctx.strokeStyle =
      decor === 'cyber-chrome' ? '#FF85B3' :
      decor === 'kodak35' ? '#3D342C' :
      decor === 'coquette' ? '#FFB3D1' :
      decor === 'haru' ? '#A3D2FF' :
      '#2D1E3E';
    ctx.stroke();

    // Kodak 35mm frame number next to slot
    if (decor === 'kodak35') {
      ctx.fillStyle = '#FFB703';
      ctx.font = '700 13px monospace';
      ctx.fillText(`${idx + 1}A`, slot.x + 8, slot.y - 7);
    }
    ctx.restore();
  });

  // Top Header & Specialty Borders
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  if (decor === 'bunny-gingham') {
    // Cute white bunny ears peeking at top + pink bows on corners
    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = '#8B2654';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(width / 2 - 42, 24, 10, 22, -0.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(width / 2 + 42, 24, 10, 22, 0.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#8B2654';
    ctx.font = '700 18px "Fredoka", sans-serif';
    ctx.fillText('LIFE4CUTS × BUNNY', width / 2, 24);
    ctx.font = '34px serif';
    ctx.fillText('🎀', 36, 36); ctx.fillText('🎀', width - 36, 36);
    ctx.fillText('🐰', 40, height - 38); ctx.fillText('💖', width - 40, height - 38);
  } else if (decor === 'haru-cloud') {
    // Fluffy pastel clouds along edges + rainbow arc
    ctx.fillStyle = 'rgba(255,255,255,0.88)';
    for (let y = 120; y < height - 100; y += 260) {
      ctx.beginPath(); ctx.arc(14, y, 22, 0, Math.PI * 2); ctx.arc(28, y + 12, 18, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(width - 14, y + 90, 22, 0, Math.PI * 2); ctx.arc(width - 28, y + 102, 18, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = '#2B4C7E';
    ctx.font = '700 19px "Fredoka", sans-serif';
    ctx.fillText('☁️  HARU FILM • CLOUD EDITION  ☁️', width / 2, 24);
    ctx.font = '32px serif';
    ctx.fillText('🌈', 44, height - 42); ctx.fillText('✨', width - 44, height - 42);
  } else if (decor === 'strawberry-picnic') {
    // Scalloped white picnic lace + strawberries around slots
    ctx.fillStyle = '#FFFFFF';
    for (let x = 12; x < width; x += 22) {
      ctx.beginPath(); ctx.arc(x, 6, 8, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(x, height - 6, 8, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = '#9E1B42';
    ctx.font = '700 19px "Fredoka", sans-serif';
    ctx.fillText('🍓  STRAWBERRY PICNIC CLUB  🍓', width / 2, 26);
    ctx.font = '28px serif';
    ctx.fillText('🍓', 30, height * 0.3); ctx.fillText('🌼', width - 30, height * 0.5);
    ctx.fillText('🍓', 36, height - 40); ctx.fillText('🍓', width - 36, height - 40);
  } else if (decor === 'kpop-holo') {
    // Holographic concert ticket notches + stars + barcode
    ctx.fillStyle = '#FFF9FB';
    ctx.beginPath(); ctx.arc(0, height - 140, 18, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(width, height - 140, 18, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(45,30,62,0.28)';
    ctx.setLineDash([8, 8]);
    ctx.beginPath(); ctx.moveTo(24, height - 140); ctx.lineTo(width - 24, height - 140); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#2D1E3E';
    ctx.font = '800 18px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('✦  K-POP VIP PHOTOCARD  •  2026  ✦', width / 2, 24);
    drawBarcode(ctx, width - 115, height - 58, 88, 30, '#2D1E3E');
  } else if (decor === 'pink-cow') {
    // Y2K Pink Cow Print spots around borders
    ctx.fillStyle = '#FFB3D1';
    const spots = [[22, 80, 24, 16], [width - 20, 180, 26, 18], [18, 380, 22, 18], [width - 22, 520, 24, 16], [24, 760, 26, 18], [width - 20, 960, 24, 16], [26, height - 90, 28, 18], [width - 30, height - 60, 26, 18]];
    spots.forEach(([sx, sy, rx, ry]) => {
      ctx.beginPath(); ctx.ellipse(sx, sy, rx, ry, 0.4, 0, Math.PI * 2); ctx.fill();
    });
    ctx.fillStyle = '#8B2654';
    ctx.font = '700 19px "Fredoka", sans-serif';
    ctx.fillText('🐮  PINK COW Y2K BOOTH  💖', width / 2, 24);
  } else if (decor === 'teddy-cafe') {
    ctx.fillStyle = '#5C3A21';
    ctx.font = '700 19px "Fredoka", sans-serif';
    ctx.fillText('🧸  SEOUL TEDDY BEAR CAFE  ☕', width / 2, 24);
    ctx.font = '32px serif';
    ctx.fillText('🧸', 38, height - 40); ctx.fillText('🥐', width - 38, height - 40);
  } else if (decor === 'starry-night') {
    ctx.fillStyle = '#FFE58F';
    ctx.font = '700 19px "Fredoka", sans-serif';
    ctx.fillText('🌙  STARRY MOON DREAM  ✨', width / 2, 24);
    ctx.font = '24px serif';
    for (let y = 110; y < height - 100; y += 190) {
      ctx.fillText('✦', 18, y); ctx.fillText('✧', width - 18, y + 70);
    }
    ctx.font = '34px serif';
    ctx.fillText('🌙', 42, height - 42); ctx.fillText('✨', width - 42, height - 42);
  } else if (decor === 'y2k-denim') {
    // Dashed denim stitch border + butterflies
    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.lineWidth = 3;
    ctx.setLineDash([10, 6]);
    drawRoundedRect(ctx, 12, 12, width - 24, height - 24, 16);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 19px "Fredoka", sans-serif';
    ctx.fillText('🦋  Y2K DENIM CLUB  🦋', width / 2, 26);
    ctx.font = '32px serif';
    ctx.fillText('🦋', 38, height - 42); ctx.fillText('✨', width - 38, height - 42);
  } else if (decor === 'cafe-receipt') {
    // Zigzag receipt top/bottom + barcode
    ctx.fillStyle = '#222222';
    ctx.font = '700 16px monospace';
    ctx.fillText('*** SEOUL PHOTO RECEIPT #0826 ***', width / 2, 24);
    drawBarcode(ctx, width / 2 - 60, height - 46, 120, 24, '#222222');
  } else if (decor === 'scrapbook-tape') {
    // Diagonal pastel washi tape on corners of each slot
    slots.forEach((s) => {
      ctx.save();
      ctx.translate(s.x + 14, s.y + 8);
      ctx.rotate(-0.35);
      ctx.fillStyle = 'rgba(255, 229, 143, 0.85)';
      ctx.fillRect(-26, -9, 52, 18);
      ctx.restore();
    });
    ctx.fillStyle = '#5C3A21';
    ctx.font = '700 19px "Fredoka", sans-serif';
    ctx.fillText('📒  SCRAPBOOK DIARY  ✨', width / 2, 24);
  } else if (decor === 'angel-cloud') {
    ctx.fillStyle = '#5B3E96';
    ctx.font = '700 19px "Fredoka", sans-serif';
    ctx.fillText('🪽  ANGEL WING DREAM  🪽', width / 2, 24);
    ctx.font = '32px serif';
    ctx.fillText('🪽', 42, height - 42); ctx.fillText('🪽', width - 42, height - 42);
  } else if (decor === 'disco-party') {
    ctx.fillStyle = '#FFE58F';
    ctx.font = '700 19px "Fredoka", sans-serif';
    ctx.fillText('🪩  DISCO GLITTER NIGHT  🪩', width / 2, 24);
    ctx.font = '30px serif';
    ctx.fillText('🪩', 38, height - 42); ctx.fillText('✨', width - 38, height - 42);
  } else if (decor === 'pastel-kitty') {
    ctx.fillStyle = '#8B2654';
    ctx.font = '700 19px "Fredoka", sans-serif';
    ctx.fillText('🐱  PASTEL KITTY RIBBON  🎀', width / 2, 24);
    ctx.font = '32px serif';
    ctx.fillText('🎀', 38, height - 42); ctx.fillText('🐱', width - 38, height - 42);
  } else if (decor === 'coquette') {
    // Scalloped pearl/lace border around outer edge
    ctx.fillStyle = '#FFFFFF';
    for (let x = 14; x < width; x += 24) {
      ctx.beginPath(); ctx.arc(x, 8, 8, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(x, height - 8, 8, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = '#8B2654';
    ctx.font = '700 19px "Fredoka", sans-serif';
    ctx.fillText('🎀  COQUETTE PEARL CLUB  🎀', width / 2, 26);
  } else if (decor === 'magazine') {
    ctx.fillStyle = '#1E1628';
    ctx.font = '800 22px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('TẤN PHOTOBOOTH  •  SPECIAL ISSUE', width / 2, 26);
    drawBarcode(ctx, width - 118, height - 62, 92, 34, '#1E1628');
    ctx.font = '700 11px monospace';
    ctx.textAlign = 'left';
    ctx.fillText('VOL. 08 / 2026', 28, height - 42);
  } else if (decor === 'cyber-chrome') {
    ctx.fillStyle = '#FF85B3';
    ctx.font = '700 20px "Fredoka", sans-serif';
    ctx.fillText('✦  CYBER CHROME Y2K  ✦', width / 2, 26);
    ctx.fillStyle = '#C7A6FF';
    ctx.font = '28px serif';
    ctx.fillText('✦', 32, height - 36);
    ctx.fillText('✦', width - 32, height - 36);
  } else if (decor === 'kodak35') {
    // Real 35mm film sprockets along both edges
    ctx.fillStyle = '#FFF9FB';
    ctx.globalAlpha = 0.85;
    for (let y = 30; y < height - 40; y += 46) {
      drawRoundedRect(ctx, 8, y, 16, 24, 4); ctx.fill();
      drawRoundedRect(ctx, width - 24, y, 16, 24, 4); ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#FFB703';
    ctx.font = '700 16px monospace';
    ctx.fillText('KODAK PORTRA 400  •  SAFETY FILM 5063', width / 2, 22);
  } else if (decor === 'haru') {
    ctx.fillStyle = '#2B4C7E';
    ctx.font = '700 19px "Fredoka", sans-serif';
    ctx.fillText('☁️  HARU FILM • SEOUL STUDIO  ☁️', width / 2, 26);
  } else if (decor === 'sakura') {
    ctx.fillStyle = '#8B2654';
    ctx.font = '700 19px "Fredoka", sans-serif';
    ctx.fillText('🌸  SAKURA TOKYO BOOTH  🌸', width / 2, 26);
    ctx.font = '28px serif';
    ctx.fillText('🌸', 34, height - 34);
    ctx.fillText('🌸', width - 34, height - 34);
  } else if (decor === 'ribbon') {
    ctx.fillStyle = frame.textColor;
    ctx.font = '700 20px "Fredoka", sans-serif';
    ctx.fillText('🎀  TẤN PHOTOBOOTH  🎀', width / 2, 24);
  } else if (decor === 'stars') {
    ctx.fillStyle = frame.textColor;
    ctx.font = '700 20px "Fredoka", sans-serif';
    ctx.fillText('✦  Y2K STARLIGHT BOOTH  ✦', width / 2, 26);
  } else if (decor === 'hearts') {
    ctx.fillStyle = frame.textColor;
    ctx.font = '700 20px "Fredoka", sans-serif';
    ctx.fillText('🍓  SWEET STRAWBERRY MEMORIES  🍓', width / 2, 26);
  } else if (decor === 'flowers') {
    ctx.fillStyle = frame.textColor;
    ctx.font = '700 20px "Fredoka", sans-serif';
    ctx.fillText('🌼  BUTTER DAISY STUDIO  🌼', width / 2, 26);
  } else if (decor === 'photoism') {
    ctx.fillStyle = frame.textColor || '#FFFFFF';
    ctx.font = '800 18px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('PHOTOISM  •  SELF STUDIO', width / 2, 24);
  } else if (decor === 'dontlxxkup') {
    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 20px "Plus Jakarta Sans", sans-serif';
    ctx.fillText("DON'T LXXK UP  •  HIGH ANGLE", width / 2, 25);
  } else if (decor === 'modern') {
    ctx.fillStyle = frame.textColor || '#1E293B';
    ctx.font = '700 16px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('MODERN STUDIO  •  PURE EDITION', width / 2, 24);
  } else if (decor === 'film') {
    ctx.fillStyle = '#2D1E3E';
    ctx.font = '700 16px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('LIFE4CUTS • ORIGINAL EDITION', width / 2, 24);
  } else if (decor && decor.startsWith('cartoon-')) {
    const map = {
      'cartoon-bear': { title: '🧸  BERRY BEAR CLUB  🍓', corners: ['🧸', '🍓', '💖', '✨'] },
      'cartoon-kitty': { title: '🐱  KAWAII KITTY CLOUD  ☁️', corners: ['🐱', '☁️', '🎀', '🐾'] },
      'cartoon-bunny': { title: '🐰  BUNNY POP STUDIO  🎀', corners: ['🐰', '🎀', '🌸', '💖'] },
      'cartoon-frog': { title: '🐸  MATCHA FROG CLUB  🍀', corners: ['🐸', '🍀', '🌼', '✨'] },
      'cartoon-puppy': { title: '🐶  BUTTER PUPPY CAFE  ☁️', corners: ['🐶', '☁️', '⭐', '💛'] },
      'cartoon-unicorn': { title: '🦄  UNICORN RAINBOW  🌈', corners: ['🦄', '🌈', '⭐', '✨'] },
      'cartoon-panda': { title: '🐼  PANDA BOBA TEA  🧋', corners: ['🐼', '🧋', '🤍', '✨'] },
    };
    const cfg = map[decor] || map['cartoon-bear'];
    // Cute scalloped / dashed inner border
    ctx.save();
    ctx.strokeStyle = frame.accentColor || '#FF5C98';
    ctx.lineWidth = 4;
    ctx.setLineDash([12, 10]);
    drawRoundedRect(ctx, 14, 14, width - 28, height - 28, 22);
    ctx.stroke();
    ctx.restore();

    // Cute header pill
    ctx.fillStyle = frame.textColor || '#2D1E3E';
    ctx.font = '700 20px "Fredoka", sans-serif';
    ctx.fillText(cfg.title, width / 2, 26);

    // Cute cartoon corner badges
    ctx.font = '32px serif';
    ctx.fillText(cfg.corners[0], 34, 34);
    ctx.fillText(cfg.corners[1], width - 34, 34);
    ctx.fillText(cfg.corners[2], 34, height - 34);
    ctx.fillText(cfg.corners[3], width - 34, height - 34);
  } else if (decor && decor.startsWith('ht-')) {
    // 2x Retina Crisp Vector Hot-Trend Frames
    const drawCheckerBar = (yPos, hBar, sq = 16) => {
      for (let x = 0; x < width; x += sq) {
        const isEven = Math.floor(x / sq) % 2 === 0;
        ctx.fillStyle = isEven ? '#FFFFFF' : '#111114';
        ctx.fillRect(x, yPos, sq, hBar / 2);
        ctx.fillStyle = isEven ? '#111114' : '#FFFFFF';
        ctx.fillRect(x, yPos + hBar / 2, sq, hBar / 2);
      }
    };
    const drawFourStar = (cx, cy, r, fill, stroke = null) => {
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(cx, cy - r);
      ctx.quadraticCurveTo(cx, cy, cx + r, cy);
      ctx.quadraticCurveTo(cx, cy, cx, cy + r);
      ctx.quadraticCurveTo(cx, cy, cx - r, cy);
      ctx.quadraticCurveTo(cx, cy, cx, cy - r);
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
      if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 2; ctx.stroke(); }
      ctx.restore();
    };
    const drawBow = (cx, cy, s, fill) => {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.fillStyle = fill;
      ctx.strokeStyle = '#2D1E3E';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(-s * 0.75, 0, s * 0.75, s * 0.48, -0.25, 0, Math.PI * 2);
      ctx.fill(); ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(s * 0.75, 0, s * 0.75, s * 0.48, 0.25, 0, Math.PI * 2);
      ctx.fill(); ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, s * 0.32, 0, Math.PI * 2);
      ctx.fill(); ctx.stroke();
      ctx.restore();
    };

    if (decor === 'ht-rockstar' || decor === 'ht-retro-ipod') {
      drawCheckerBar(0, 26, 18);
      drawCheckerBar(height - 26, 26, 18);
      drawFourStar(38, 56, 16, '#FFFFFF');
      drawFourStar(width - 38, height - 56, 18, frame.accentColor || '#E11D48');
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '800 18px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(decor === 'ht-rockstar' ? 'MUSIC ROCKSTAR  •  LIMITED' : 'RETRO FILM  •  Y2K EDITION', width / 2, 42);
    } else if (decor === 'ht-red-noir') {
      ctx.strokeStyle = '#FF3B5C';
      ctx.lineWidth = 3;
      drawRoundedRect(ctx, 14, 14, width - 28, height - 28, 16);
      ctx.stroke();
      ctx.fillStyle = '#FF3B5C';
      ctx.font = '700 20px "Caveat", cursive';
      ctx.fillText('xoxo  •  COLLAB EDITION  •  xoxo', width / 2, 30);
      drawFourStar(36, height - 42, 14, '#FF3B5C');
      drawFourStar(width - 36, height - 42, 14, '#FF3B5C');
    } else if (decor === 'ht-scallop-love') {
      // Crisp scalloped lace inner border
      ctx.strokeStyle = frame.accentColor || '#FDA4AF';
      ctx.lineWidth = 5;
      ctx.setLineDash([14, 8]);
      drawRoundedRect(ctx, 14, 14, width - 28, height - 28, 20);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = frame.textColor || '#FFF1F2';
      ctx.font = '700 26px "Caveat", cursive';
      ctx.fillText('Lovely  •  Sweet Memories', width / 2, 28);
    } else if (decor === 'ht-kitty-polka' || decor === 'ht-kitty-limited') {
      ctx.strokeStyle = '#E11D48';
      ctx.lineWidth = 5;
      drawRoundedRect(ctx, 10, 10, width - 20, height - 20, 16);
      ctx.stroke();
      drawBow(46, 30, 16, '#FF2E63');
      drawBow(width - 46, 30, 16, '#FF2E63');
      drawBow(46, height - 36, 16, '#FF2E63');
      drawBow(width - 46, height - 36, 16, '#FF2E63');
      ctx.fillStyle = frame.textColor || '#B81D4E';
      ctx.font = '800 18px "Fredoka", sans-serif';
      ctx.fillText('KAWAII KITTY  •  LIMITED', width / 2, 28);
    } else if (decor === 'ht-cloud-mint' || decor === 'ht-sky-grid' || decor === 'ht-march8-cloud') {
      // Crisp vector clouds at top & bottom corners
      const drawCloud = (cx, cy, s, col) => {
        ctx.save();
        ctx.fillStyle = col;
        ctx.strokeStyle = frame.textColor || '#1D4ED8';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(cx - s * 0.6, cy, s * 0.55, 0, Math.PI * 2);
        ctx.arc(cx, cy - s * 0.25, s * 0.7, 0, Math.PI * 2);
        ctx.arc(cx + s * 0.65, cy, s * 0.52, 0, Math.PI * 2);
        ctx.fill(); ctx.stroke();
        ctx.restore();
      };
      drawCloud(48, 32, 16, '#FFFFFF');
      drawCloud(width - 48, 32, 16, '#FFFFFF');
      drawCloud(52, height - 34, 18, '#FFFFFF');
      drawCloud(width - 52, height - 34, 18, '#FFFFFF');
      drawFourStar(width / 2 - 120, 28, 10, '#FFE58F', '#2D1E3E');
      drawFourStar(width / 2 + 120, 28, 10, '#FFE58F', '#2D1E3E');
      ctx.fillStyle = frame.textColor || '#1D4ED8';
      ctx.font = '700 18px "Fredoka", sans-serif';
      ctx.fillText(decor === 'ht-march8-cloud' ? 'SWEET CLOUD  •  PASTEL' : 'DREAMY SKY  •  CLOUD BOOTH', width / 2, 28);
    } else if (decor === 'ht-gaming-pink') {
      ctx.strokeStyle = '#18181B';
      ctx.lineWidth = 6;
      drawRoundedRect(ctx, 10, 10, width - 20, height - 20, 14);
      ctx.stroke();
      drawFourStar(38, 30, 15, '#FFFFFF', '#18181B');
      drawFourStar(width - 38, 30, 15, '#FFFFFF', '#18181B');
      drawFourStar(38, height - 34, 15, '#FFE58F', '#18181B');
      drawFourStar(width - 38, height - 34, 15, '#FFE58F', '#18181B');
      ctx.fillStyle = '#18181B';
      ctx.font = '800 18px "Plus Jakarta Sans", sans-serif';
      ctx.fillText('VICTORY COLLAB  •  VIP EDITION', width / 2, 28);
    } else if (decor === 'ht-first-love' || decor === 'ht-leopard-bow') {
      ctx.strokeStyle = frame.accentColor || '#F472B6';
      ctx.lineWidth = 4;
      drawRoundedRect(ctx, 12, 12, width - 24, height - 24, 18);
      ctx.stroke();
      drawBow(44, 30, 15, '#FF99C8');
      drawBow(width - 44, 30, 15, '#FF99C8');
      drawFourStar(42, height - 36, 16, '#FFFFFF', '#D9468F');
      drawFourStar(width - 42, height - 36, 16, '#FFFFFF', '#D9468F');
      ctx.fillStyle = frame.textColor || '#D9468F';
      ctx.font = '700 22px "Caveat", cursive';
      ctx.fillText(decor === 'ht-first-love' ? 'Photogenic  •  First Love' : 'Coquette  •  Satin Bow', width / 2, 28);
    }
  }

  ctx.restore();
}

export async function renderPhotoboothCanvas(canvas, options) {
  const {
    layoutId = '1x4',
    photos = [],
    frame = null,
    bgColor = '#141416',
    pattern = 'none',
    slotShape = 'rounded',
    filterId = 'photoism-orig',
    filterIntensity = 100,
    brightness = 103,
    signature = 'TẤN PHOTOBOOTH',
    signatureDataUrl = null,
    showDate = true,
    secretMessage = '',
    stickers = [],
    doodleDataUrl = null,
    isPreview = false,
    drawStickers = !isPreview,
  } = options;

  const layout = LAYOUTS[layoutId] || LAYOUTS['1x4'];
  const scale = isPreview ? 1 : 2;
  canvas.width = layout.width * scale;
  canvas.height = layout.height * scale;

  const ctx = canvas.getContext('2d');
  ctx.save();
  ctx.scale(scale, scale);

  // 1. Background Fill
  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, layout.width, layout.height);

  // 2. Background Pattern
  const isDark = ['#1E1628', '#1A1614', '#241B2F', '#121215', '#18181B', '#161320', '#1B244B', '#241634'].includes(bgColor);
  const accentColor = frame?.accentColor || '#FF5C98';
  drawBackgroundPattern(ctx, layout.width, layout.height, pattern, accentColor, isDark);

  // 3. Draw Photos into Slots with Blended Filter Intensity (0-100%) + Subtle Analog Grain
  const filterObj = FILTERS.find((f) => f.id === filterId) || FILTERS[0];
  const brightnessVal = (brightness / 100).toFixed(2);
  const intensity = Math.max(0, Math.min(100, filterIntensity)) / 100;
  const combinedFilter = filterObj.css === 'none'
    ? `brightness(${brightnessVal})`
    : `${filterObj.css} brightness(${brightnessVal})`;

  const slotRadius = frame?.decor === 'kodak35' ? 4 : 8;

  for (let i = 0; i < layout.slots.length; i++) {
    const slot = layout.slots[i];
    const photoSrc = photos[i];

    ctx.save();
    drawSlotClipPath(ctx, slot.x, slot.y, slot.w, slot.h, slotRadius, slotShape);
    ctx.fillStyle = '#F3F4F6';
    ctx.fill();
    ctx.restore();

    if (photoSrc) {
      try {
        const img = await loadImage(photoSrc);
        // Base natural image
        ctx.save();
        ctx.filter = `brightness(${brightnessVal})`;
        drawCoverImage(ctx, img, slot.x, slot.y, slot.w, slot.h, slotRadius, slotShape);
        ctx.restore();

        // Blended filtered pass at exact intensity (0-100%)
        if (intensity > 0 && filterObj.css !== 'none') {
          ctx.save();
          ctx.globalAlpha = intensity;
          ctx.filter = combinedFilter;
          drawCoverImage(ctx, img, slot.x, slot.y, slot.w, slot.h, slotRadius, slotShape);
          ctx.restore();
        }

        // Analog film grain & vignette scaled by intensity
        drawFilmEffects(ctx, slot.x, slot.y, slot.w, slot.h, (filterObj.grain || 0) * intensity, (filterObj.vignette || 0) * intensity, slotRadius);
      } catch {
        ctx.fillStyle = '#E5E7EB';
        ctx.fillRect(slot.x, slot.y, slot.w, slot.h);
      }
    }
  }

  // 4. Built-in Frame Decor OR Admin Custom PNG Overlay
  if (frame && frame.isCustom && frame.overlayDataUrl) {
    try {
      const overlayImg = await loadImage(frame.overlayDataUrl);
      ctx.drawImage(overlayImg, 0, 0, layout.width, layout.height);
    } catch {
      // Ignore broken overlay
    }
  } else if (frame) {
    drawBuiltinDecor(ctx, layout, frame);
  }

  // 5. Signature & Date Footer
  const footerCenterY = layout.height - layout.footerHeight / 2;
  const textColor = isDark ? (frame?.textColor || '#FFF9FB') : (frame?.textColor || '#2D1E3E');

  ctx.save();
  ctx.fillStyle = textColor;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  if (signatureDataUrl) {
    try {
      const sigImg = await loadImage(signatureDataUrl);
      const sigH = 64;
      const sigW = Math.min(layout.width * 0.55, (sigImg.width / sigImg.height) * sigH);
      ctx.drawImage(sigImg, (layout.width - sigW) / 2, footerCenterY - sigH / 2 - (showDate ? 14 : 0), sigW, sigH);
    } catch {
      // Fallback to text signature
    }
  } else if (signature && signature.trim()) {
    ctx.font = '700 40px "Caveat", cursive';
    ctx.fillText(signature.trim(), layout.width / 2, footerCenterY - (showDate ? 14 : 0));
  }

  if (showDate) {
    const now = new Date();
    const dateStr = `${now.getFullYear()}.${String(now.getMonth() + 1).padStart(2, '0')}.${String(now.getDate()).padStart(2, '0')}  •  TẤN PHOTOBOOTH`;
    ctx.font = '600 18px "Fredoka", sans-serif';
    ctx.globalAlpha = 0.72;
    ctx.fillText(dateStr, layout.width / 2, footerCenterY + 28);
  }
  ctx.restore();

  // 6. Placed Stickers
  if (drawStickers && stickers && stickers.length > 0) {
    for (const stk of stickers) {
      if (!stk.imgSrc) continue;
      ctx.save();
      const x = stk.xPct * layout.width;
      const y = stk.yPct * layout.height;
      ctx.translate(x, y);
      ctx.rotate((stk.rotation * Math.PI) / 180);

      try {
        const stkImg = await loadImage(stk.imgSrc);
        const drawW = (stk.size / 100) * layout.width;
        const drawH = (stkImg.height / stkImg.width) * drawW;
        // Crisp Die-Cut Decal White Border + Soft Drop Shadow
        ctx.shadowColor = 'rgba(45, 30, 62, 0.24)';
        ctx.shadowBlur = 10;
        ctx.shadowOffsetY = 5;
        ctx.drawImage(stkImg, -drawW / 2, -drawH / 2, drawW, drawH);
      } catch {
        // Ignore broken sticker
      }
      ctx.restore();
    }
  }

  // 7. Purikura Doodle Pen Overlay
  if (doodleDataUrl) {
    try {
      const doodleImg = await loadImage(doodleDataUrl);
      ctx.drawImage(doodleImg, 0, 0, layout.width, layout.height);
    } catch {
      // Ignore invalid doodle image
    }
  }

  // 8. Secret Message QR Code Badge (Bottom-Right Footer)
  if (secretMessage && secretMessage.trim()) {
    try {
      const targetUrl = `https://tan-photobooth.onrender.com/?msg=${encodeURIComponent(secretMessage.trim())}`;
      const qrSrc = `https://api.qrserver.com/v1/create-qr-code/?size=160x160&margin=6&data=${encodeURIComponent(targetUrl)}`;
      const qrImg = await loadImage(qrSrc);
      const qrSize = layout.width >= 800 ? 112 : 92;
      const qx = layout.width - qrSize - 24;
      const qy = layout.height - qrSize - 22;
      ctx.save();
      drawRoundedRect(ctx, qx - 6, qy - 6, qrSize + 12, qrSize + 12, 12);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#2D1E3E';
      ctx.stroke();
      ctx.drawImage(qrImg, qx, qy, qrSize, qrSize);
      ctx.restore();
    } catch {
      // Ignore offline QR load failure
    }
  }

  ctx.restore();
}

// Export 9:16 Story (1080x1920) for Instagram / TikTok with dreamy Y2K gradient & sparkles
export async function exportStory916(stripDataUrl, title = 'TẤN PHOTOBOOTH') {
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 1920;
  const ctx = canvas.getContext('2d');

  // 1. Dreamy Y2K Pastel Holographic Gradient
  const grad = ctx.createLinearGradient(0, 0, 1080, 1920);
  grad.addColorStop(0, '#FFD6EC');
  grad.addColorStop(0.35, '#E4D4FF');
  grad.addColorStop(0.7, '#D4F1FF');
  grad.addColorStop(1, '#FFF1C9');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1080, 1920);

  // Subtle Y2K grid
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.lineWidth = 2;
  for (let x = 0; x <= 1080; x += 60) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 1920); ctx.stroke();
  }
  for (let y = 0; y <= 1920; y += 60) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(1080, y); ctx.stroke();
  }
  ctx.restore();

  // Floating decorative sparkles
  ctx.save();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '56px serif';
  ctx.textAlign = 'center';
  const sparkles = [
    [130, 220, '✦'], [940, 280, '✨'], [110, 1650, '✨'], [950, 1580, '✦'],
    [180, 960, '💖'], [910, 920, '🎀'],
  ];
  for (const [sx, sy, ch] of sparkles) {
    ctx.fillText(ch, sx, sy);
  }
  ctx.restore();

  // Top Pill Badge
  ctx.save();
  drawRoundedRect(ctx, 290, 96, 500, 72, 36);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#2D1E3E';
  ctx.stroke();
  ctx.fillStyle = '#2D1E3E';
  ctx.font = '700 32px "Fredoka", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`✦  ${title.toUpperCase()}  ✦`, 540, 132);
  ctx.restore();

  // Centered Photobooth Strip with Soft Drop Shadow
  const stripImg = await loadImage(stripDataUrl);
  const maxW = 860;
  const maxH = 1480;
  const scale = Math.min(maxW / stripImg.width, maxH / stripImg.height);
  const drawW = stripImg.width * scale;
  const drawH = stripImg.height * scale;
  const drawX = (1080 - drawW) / 2;
  const drawY = (1920 - drawH) / 2 + 24;

  ctx.save();
  ctx.shadowColor = 'rgba(45, 30, 62, 0.28)';
  ctx.shadowBlur = 44;
  ctx.shadowOffsetY = 20;
  drawRoundedRect(ctx, drawX, drawY, drawW, drawH, 24);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.restore();

  ctx.save();
  drawRoundedRect(ctx, drawX, drawY, drawW, drawH, 24);
  ctx.clip();
  ctx.drawImage(stripImg, drawX, drawY, drawW, drawH);
  ctx.restore();

  // Bottom Aesthetic Footer
  ctx.save();
  ctx.fillStyle = '#2D1E3E';
  ctx.font = '600 26px "Fredoka", sans-serif';
  ctx.textAlign = 'center';
  ctx.globalAlpha = 0.78;
  ctx.fillText('tan-photobooth.onrender.com  •  Y2K ONLINE STUDIO', 540, 1850);
  ctx.restore();

  return canvas.toDataURL('image/png', 1.0);
}

// Generate cute pastel sample photos for "Demo Mode" & "Admin Live Preview"
export function generateSamplePhotos(count = 4) {
  const palettes = [
    ['#FFE4EE', '#F8BBD0', '01'],
    ['#EFE7FF', '#D1C4E9', '02'],
    ['#E4F4FF', '#B3E5FC', '03'],
    ['#FFF6D6', '#FFE082', '04'],
  ];
  const results = [];
  for (let i = 0; i < count; i++) {
    const [c1, c2, num] = palettes[i % palettes.length];
    const c = document.createElement('canvas');
    c.width = 640;
    c.height = 480;
    const ctx = c.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, 640, 480);
    grad.addColorStop(0, c1);
    grad.addColorStop(1, c2);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 640, 480);

    ctx.fillStyle = 'rgba(45, 30, 62, 0.14)';
    ctx.beginPath();
    ctx.arc(320, 220, 74, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#2D1E3E';
    ctx.font = '700 64px "Fredoka", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(num, 320, 224);

    ctx.font = '700 28px "Fredoka", sans-serif';
    ctx.fillStyle = 'rgba(45, 30, 62, 0.55)';
    ctx.fillText(`SAMPLE SHOT #${i + 1}`, 320, 390);
    results.push(c.toDataURL('image/png'));
  }
  return results;
}

// Export Photo Live Video (.webm) — plays live captured bursts in all slots simultaneously!
export async function exportPhotoLiveVideo(options) {
  const {
    layoutId = '1x4',
    photos = [],
    liveBursts = [], // array of arrays of dataURLs per slot
    frame = null,
    bgColor = '#141416',
    pattern = 'none',
    slotShape = 'rounded',
    filterId = 'photoism-orig',
    filterIntensity = 100,
    brightness = 103,
    signature = 'TẤN PHOTOBOOTH',
    signatureDataUrl = null,
    showDate = true,
    stickers = [],
    onProgress = () => {},
  } = options;

  if (typeof MediaRecorder === 'undefined') {
    throw new Error('MediaRecorder is not supported');
  }

  const canvas = document.createElement('canvas');
  if (typeof canvas.captureStream !== 'function') {
    throw new Error('canvas.captureStream is not supported');
  }

  const stream = canvas.captureStream(24);
  // Prioritize MP4 (H.264) for native iPhone Safari & Android Gallery compatibility
  const candidates = [
    'video/mp4;codecs=avc1.42E01E',
    'video/mp4',
    'video/webm;codecs=vp8',
    'video/webm;codecs=vp9',
    'video/webm',
  ];
  const mimeType = candidates.find((m) => MediaRecorder.isTypeSupported(m)) || '';
  const recorderOptions = mimeType ? { mimeType, videoBitsPerSecond: 3000000 } : { videoBitsPerSecond: 3000000 };
  const recorder = new MediaRecorder(stream, recorderOptions);
  const actualMime = mimeType || recorder.mimeType || 'video/mp4';
  const ext = actualMime.includes('mp4') ? 'mp4' : 'webm';
  const chunks = [];
  recorder.ondataavailable = (e) => { if (e.data && e.data.size > 0) chunks.push(e.data); };

  const donePromise = new Promise((resolve) => {
    recorder.onstop = () => {
      const blob = new Blob(chunks, { type: actualMime });
      resolve({ url: URL.createObjectURL(blob), blob, ext, mimeType: actualMime });
    };
  });

  // Pass timeslice (200ms) so iOS Safari flushes chunks reliably
  recorder.start(200);

  const totalTicks = 28; // ~3.5 seconds at ~8fps update (recorded smoothly at 24fps)
  for (let tick = 0; tick < totalTicks; tick++) {
    const tickPhotos = photos.map((fallbackSrc, slotIdx) => {
      const burst = liveBursts[slotIdx];
      if (burst && burst.length > 0) {
        return burst[tick % burst.length];
      }
      return fallbackSrc;
    });

    await renderPhotoboothCanvas(canvas, {
      layoutId,
      photos: tickPhotos,
      frame,
      bgColor,
      pattern,
      filterId,
      filterIntensity,
      brightness,
      signature,
      showDate,
      stickers,
      isPreview: true, // 1x resolution keeps video encoding fast & super smooth
      drawStickers: true,
    });

    onProgress(Math.round(((tick + 1) / totalTicks) * 100));
    await new Promise((r) => setTimeout(r, 115));
  }

  recorder.stop();
  return donePromise;
}
