// PuriPop! Booth — Main Application Controller
import { sound } from './sound.js?v=113';
import { getAllCustomFrames, saveCustomFrame, deleteCustomFrame, getAllCustomStickers, saveCustomSticker, deleteCustomSticker } from './storage.js?v=113';
import { LAYOUTS, FILTERS, COLOR_SWATCHES, PATTERNS, BUILTIN_FRAMES, FRAME_CATEGORIES } from './frames.js?v=126';
import { SVG_STICKERS, STICKER_CATEGORIES } from './stickers.js?v=113';
import { renderPhotoboothCanvas, generateSamplePhotos, exportPhotoLiveVideo, exportStory916 } from './canvasRenderer.js?v=133';

const ADMIN_PIN = '1234';

// Application State
const state = {
  view: 'home', // home | booth | select | studio
  layoutId: '1x4',
  timerSec: 3,
  targetShots: 4,
  mirror: true,
  facingMode: 'user', // 'user' (front) | 'environment' (rear)
  filterId: 'photoism-orig',
  filterIntensity: 100,
  brightness: 105,
  skinSmooth: 100,
  skinWhiten: 45,
  beautyPreset: 'xingtu', // xingtu | iphone | lightroom
  cameraFx: 'sparkle', // none | sparkle | hearts | snow | prism
  roomBlurOn: false,
  challengeModeOn: false,
  isShooting: false,
  stream: null,

  capturedPhotos: [], // dataURLs
  liveBursts: [], // array of burst frames per captured photo for Photo Live Video
  selectedPhotoIndices: [], // indices into capturedPhotos

  // Studio State
  customFrames: [],
  customStickers: [],
  frameCategory: 'all',
  activeFrameId: 'photoism-black',
  bgColor: '#141416',
  pattern: 'none',
  slotShape: 'rounded',
  signature: 'TẤN PHOTOBOOTH',
  signatureDataUrl: null,
  duetImageObj: null,
  showDate: true,
  secretMessage: '',
  ringLightMode: 0, // 0: off, 1: white, 2: pink, 3: sunset, 4: cyber
  poseGuideOn: false,
  voiceShutterOn: false,
  stickers: [], // { id, imgSrc, xPct, yPct, size, rotation }
  stickerCategory: 'all',
  selectedStickerId: null,
  lastExportDataUrl: null,
  doodleActive: false,
  doodleBrush: 'neon',
  doodleColor: '#FF5C98',
  doodleSize: 8,
  doodleHistory: [],

  // Admin State
  adminUnlocked: false,
  adminDraftOverlay: null,
};

const samplePhotos = generateSamplePhotos(4);

// DOM Helpers
const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => Array.from(document.querySelectorAll(sel));

function escapeHtml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

let activeBurstTimer = null;
let activeCountdownTimer = null;
let activeCountdownResolve = null;

function cancelActiveCountdown() {
  if (activeBurstTimer) {
    clearInterval(activeBurstTimer);
    activeBurstTimer = null;
  }
  if (activeCountdownTimer) {
    clearTimeout(activeCountdownTimer);
    activeCountdownTimer = null;
  }
  const overlay = $('#countdown-overlay');
  if (overlay) overlay.classList.add('hidden');
  if (activeCountdownResolve) {
    const res = activeCountdownResolve;
    activeCountdownResolve = null;
    res(null);
  }
}

function showToast(message, type = 'info') {
  const container = $('#toast-container');
  const existing = Array.from(container.children).find((node) => node.textContent === message);
  if (existing) return;
  const el = document.createElement('div');
  const bg = type === 'error' ? 'bg-red-500 text-white' : type === 'success' ? 'bg-ink text-white' : 'bg-white text-ink';
  el.className = `pointer-events-auto px-4 py-2.5 rounded-full border-2 border-ink shadow-[3px_3px_0_#2D1E3E] font-display font-semibold text-sm flex items-center gap-2 ${bg}`;
  el.textContent = message;
  container.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transition = 'opacity 0.25s ease';
    setTimeout(() => el.remove(), 260);
  }, 2600);
}

function triggerFlash() {
  const flash = $('#flash-overlay');
  flash.classList.remove('flash-active');
  void flash.offsetWidth;
  flash.classList.add('flash-active');
}

// ==================== NAVIGATION ====================
function setView(viewName) {
  state.view = viewName;
  $$('.view-section').forEach((sec) => sec.classList.add('hidden'));
  $(`#view-${viewName}`).classList.remove('hidden');

  // Update top step pills
  $$('.step-pill').forEach((pill) => {
    const active = pill.dataset.nav === viewName;
    pill.className = `step-pill px-3.5 py-1 rounded-full text-xs font-display font-semibold transition-all cursor-pointer ${
      active ? 'bg-pinkpop text-white shadow-sm' : 'text-ink/65 hover:text-ink'
    }`;
  });

  if (viewName === 'booth') {
    startCamera();
    updateBoothUI();
  } else {
    stopCamera();
  }

  if (viewName === 'select') {
    renderSelectGrid();
  }

  if (viewName === 'studio') {
    renderFrameLibrary();
    renderStudioCanvas();
    renderStickerLayer();
  }

  window.scrollTo({ top: 0, behavior: 'smooth' });
}

// ==================== CAMERA BOOTH ====================
let isStartingCamera = false;
async function startCamera(forceRestart = false) {
  if (isStartingCamera) return;
  if (state.stream && !forceRestart) return;
  isStartingCamera = true;
  if (forceRestart) stopCamera();

  const video = $('#camera-video');
  const fallback = $('#camera-fallback');
  const errEl = $('#camera-error-msg');

  try {
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      fallback.classList.remove('hidden');
      if (errEl) {
        errEl.textContent = 'Trình duyệt yêu cầu kết nối HTTPS để mở Camera trên điện thoại. Hãy mở link https://tan-photobooth.onrender.com hoặc tải ảnh từ máy lên!';
      }
      return;
    }

    // On iOS Safari, use simple facingMode first to avoid hardware renegotiation errors
    const attempts = IS_IOS
      ? [
          { video: { facingMode: state.facingMode }, audio: false },
          { video: true, audio: false },
        ]
      : [
          { video: { facingMode: { ideal: state.facingMode }, width: { ideal: 1280 }, height: { ideal: 960 } }, audio: false },
          { video: { facingMode: state.facingMode }, audio: false },
          { video: true, audio: false },
        ];

    let stream = null;
    let lastErr = null;
    for (const constraints of attempts) {
      try {
        stream = await navigator.mediaDevices.getUserMedia(constraints);
        break;
      } catch (err) {
        lastErr = err;
        if (err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError' || err?.name === 'NotFoundError') {
          break;
        }
      }
    }

    if (!stream) {
      fallback.classList.remove('hidden');
      if (errEl) {
        if (lastErr?.name === 'NotAllowedError' || lastErr?.name === 'PermissionDeniedError') {
          errEl.textContent = 'Bạn đã chặn quyền Camera. Hãy vào Cài đặt trình duyệt (biểu tượng ổ khóa trên thanh địa chỉ) → Cho phép Camera rồi bấm Thử mở lại!';
        } else if (lastErr?.name === 'NotFoundError' || lastErr?.name === 'DevicesNotFoundError') {
          errEl.textContent = 'Không tìm thấy Camera trên thiết bị này. Bạn vẫn có thể tải ảnh từ thư viện máy lên để ghép khung cực xinh!';
        } else {
          errEl.textContent = 'Không thể khởi động Camera (có thể đang được ứng dụng khác sử dụng). Hãy đóng app khác và bấm Thử mở lại, hoặc tải ảnh từ máy!';
        }
      }
      return;
    }

    state.stream = stream;
    video.controls = false;
    video.playsInline = true;
    video.setAttribute('playsinline', 'true');
    video.setAttribute('webkit-playsinline', 'true');
    video.muted = true;
    video.autoplay = true;
    video.srcObject = stream;
    // Call play() immediately without extra await so iOS Safari keeps inline playback without fullscreen player
    const playPromise = video.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => {});
    }
    fallback.classList.add('hidden');
    applyCameraFilter();
  } finally {
    isStartingCamera = false;
  }
}

function stopCamera() {
  cancelActiveCountdown();
  if (state.stream) {
    state.stream.getTracks().forEach((t) => t.stop());
    state.stream = null;
  }
  const video = $('#camera-video');
  if (video) video.srcObject = null;
}

const IS_IOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

function getCurrentFilterCss() {
  const f = FILTERS.find((x) => x.id === state.filterId) || FILTERS[0];
  const smooth = Math.max(0, Math.min(100, state.skinSmooth || 0)) / 100;
  const whiten = Math.max(0, Math.min(100, state.skinWhiten || 0)) / 100;
  let presetCss = '';
  if (state.beautyPreset === 'iphone') {
    presetCss = ' brightness(1.10) contrast(0.86) saturate(1.04)';
  } else if (state.beautyPreset === 'lightroom') {
    presetCss = ' brightness(1.07) contrast(0.91) saturate(1.02)';
  } else {
    presetCss = ' brightness(1.08) contrast(0.94) saturate(1.08)';
  }
  const b = ((state.brightness / 100) + smooth * 0.05 + whiten * 0.14).toFixed(2);
  // IMPORTANT: Never apply CSS blur() directly on <video> on iOS Safari (causes black screen / freeze!)
  const blurPart = (!IS_IOS && smooth > 0) ? ` blur(${(smooth * 1.05).toFixed(2)}px)` : '';
  return f.css === 'none' ? `brightness(${b})${presetCss}${blurPart}` : `${f.css} brightness(${b})${presetCss}${blurPart}`;
}

function applyCameraFilter() {
  const video = $('#camera-video');
  const f = FILTERS.find((x) => x.id === state.filterId) || FILTERS[0];
  // On iOS Safari, avoid CSS filter on live <video> and lock transform-origin center to prevent offset
  video.style.filter = IS_IOS ? 'none' : getCurrentFilterCss();
  video.style.transformOrigin = 'center center';
  video.style.transform = state.mirror ? 'scaleX(-1)' : 'none';
  $('#active-filter-tag').textContent = f.name;
  // Sync thumbnails in captured tray with active filter
  $$('#captured-tray img').forEach((img) => { img.style.filter = getCurrentFilterCss(); });
}

function captureFrameFromVideo(lowRes = false) {
  const video = $('#camera-video');
  if (!video.videoWidth || !video.videoHeight) return null;

  // Center-crop to clean 4:3 aspect ratio so portrait mobile cameras never distort
  const vw = video.videoWidth;
  const vh = video.videoHeight;
  const targetRatio = 4 / 3;
  const videoRatio = vw / vh;
  let sx = 0, sy = 0, sw = vw, sh = vh;
  if (videoRatio > targetRatio) {
    sw = Math.round(vh * targetRatio);
    sx = Math.round((vw - sw) / 2);
  } else {
    sh = Math.round(vw / targetRatio);
    sy = Math.round((vh - sh) / 2);
  }

  const c = document.createElement('canvas');
  const maxW = lowRes ? 420 : (IS_IOS ? 960 : 1280);
  c.width = Math.min(maxW, sw);
  c.height = Math.round(c.width / targetRatio);
  const ctx = c.getContext('2d');

  if (state.mirror) {
    ctx.translate(c.width, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(video, sx, sy, sw, sh, 0, 0, c.width, c.height);

  // TikTok / iPhone Beauty: Skin-Tone Masked Surface Blur (skip heavy pixel loop on lowRes burst frames so iOS never freezes!)
  const smooth = Math.max(0, Math.min(100, state.skinSmooth || 0)) / 100;
  const whiten = Math.max(0, Math.min(100, state.skinWhiten || 0)) / 100;
  if (smooth > 0 && !lowRes) {
    try {
      const blurCanvas = document.createElement('canvas');
      blurCanvas.width = c.width;
      blurCanvas.height = c.height;
      const bctx = blurCanvas.getContext('2d');
      if (state.mirror) {
        bctx.translate(c.width, 0);
        bctx.scale(-1, 1);
      }
      const radius = lowRes ? (3 + smooth * 4) : (6 + smooth * 10);
      if (typeof bctx.filter === 'string' && !IS_IOS) {
        bctx.filter = `blur(${radius.toFixed(1)}px) brightness(${(1 + smooth * 0.07).toFixed(2)}) saturate(${(1 + smooth * 0.05).toFixed(2)})`;
        bctx.drawImage(video, sx, sy, sw, sh, 0, 0, c.width, c.height);
      } else {
        // iOS Safari fallback: fast downscale-upscale soft-focus blur (100% supported on every iPhone!)
        const small = document.createElement('canvas');
        const factor = lowRes ? 0.18 : 0.12;
        small.width = Math.max(24, Math.round(c.width * factor));
        small.height = Math.max(18, Math.round(c.height * factor));
        const sctx = small.getContext('2d');
        if (state.mirror) { sctx.translate(small.width, 0); sctx.scale(-1, 1); }
        sctx.drawImage(video, sx, sy, sw, sh, 0, 0, small.width, small.height);
        bctx.setTransform(1, 0, 0, 1, 0, 0);
        bctx.imageSmoothingEnabled = true;
        bctx.drawImage(small, 0, 0, c.width, c.height);
      }

      const origData = ctx.getImageData(0, 0, c.width, c.height);
      const blurData = bctx.getImageData(0, 0, c.width, c.height);
      const od = origData.data;
      const bd = blurData.data;
      const maxBlend = smooth * 0.90;
      const whitenBoost = whiten * 22;

      for (let i = 0; i < od.length; i += 4) {
        const r = od[i], g = od[i + 1], b = od[i + 2];
        const y = 0.299 * r + 0.587 * g + 0.114 * b;
        const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
        const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;

        if (y > 55 && cb >= 75 && cb <= 132 && cr >= 130 && cr <= 182) {
          const diff = Math.abs(r - bd[i]) + Math.abs(g - bd[i + 1]) + Math.abs(b - bd[i + 2]);
          const edgeProtect = diff > 95 ? 0.35 : 1.0;
          const alpha = maxBlend * edgeProtect;
          od[i] = Math.min(255, od[i] * (1 - alpha) + bd[i] * alpha + whitenBoost);
          od[i + 1] = Math.min(255, od[i + 1] * (1 - alpha) + bd[i + 1] * alpha + whitenBoost * 0.94);
          od[i + 2] = Math.min(255, od[i + 2] * (1 - alpha) + bd[i + 2] * alpha + whitenBoost * 0.98);
        }
      }
      ctx.putImageData(origData, 0, 0);
    } catch {
      // Safe fallback if canvas readback fails on restricted iOS context
    }
  }
  if (whiten > 0) {
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'screen';
    ctx.fillStyle = `rgba(255, 245, 250, ${(whiten * 0.22).toFixed(3)})`;
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.restore();
  }

  // Bake Portrait Room Blur edge softness if enabled
  if (state.roomBlurOn) {
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const radial = ctx.createRadialGradient(c.width / 2, c.height / 2, c.width * 0.25, c.width / 2, c.height / 2, c.width * 0.65);
    radial.addColorStop(0, 'rgba(255, 255, 255, 0)');
    radial.addColorStop(1, 'rgba(255, 245, 250, 0.22)');
    ctx.fillStyle = radial;
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.restore();
  }

  // Bake Live TikTok Camera Effect overlay into captured photo
  const fxCanvas = $('#camera-fx-canvas');
  if (fxCanvas && state.cameraFx && state.cameraFx !== 'none') {
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(fxCanvas, 0, 0, c.width, c.height);
    ctx.restore();
  }

  // Ghost Duet Split-Frame Composite (Left Half = Friend Photo, Right Half = Live Camera)
  if (state.duetImageObj) {
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const halfW = Math.round(c.width / 2);
    const dImg = state.duetImageObj;
    const dRatio = dImg.width / dImg.height;
    const slotRatio = halfW / c.height;
    let dsx = 0, dsy = 0, dsw = dImg.width, dsh = dImg.height;
    if (dRatio > slotRatio) {
      dsw = Math.round(dImg.height * slotRatio);
      dsx = Math.round((dImg.width - dsw) / 2);
    } else {
      dsh = Math.round(dImg.width / slotRatio);
      dsy = Math.round((dImg.height - dsh) / 2);
    }
    ctx.drawImage(dImg, dsx, dsy, dsw, dsh, 0, 0, halfW, c.height);
    ctx.restore();
  }
  return c.toDataURL('image/jpeg', lowRes ? 0.72 : 0.92);
}

function runCountdownWithLiveBurst(seconds) {
  return new Promise((resolve) => {
    const overlay = $('#countdown-overlay');
    const text = $('#countdown-text');
    overlay.classList.remove('hidden');
    activeCountdownResolve = resolve;

    const burst = [];
    // Disable live burst capture on iOS Safari so Auto-Shoot never stalls or glitches the camera
    if (!IS_IOS) {
      activeBurstTimer = setInterval(() => {
        if (state.view !== 'booth') {
          cancelActiveCountdown();
          return;
        }
        const f = captureFrameFromVideo(true);
        if (f) {
          burst.push(f);
          if (burst.length > 14) burst.shift(); // keep last ~1.8s of live motion
        }
      }, 130);
    }

    let remaining = seconds;
    const tick = () => {
      if (state.view !== 'booth') {
        cancelActiveCountdown();
        return;
      }
      if (remaining <= 0) {
        clearInterval(activeBurstTimer);
        activeBurstTimer = null;
        activeCountdownTimer = null;
        activeCountdownResolve = null;
        overlay.classList.add('hidden');
        resolve(burst);
        return;
      }
      text.textContent = remaining;
      text.classList.remove('countdown-number');
      void text.offsetWidth;
      text.classList.add('countdown-number');
      sound.playBeep(remaining === 1);
      remaining--;
      activeCountdownTimer = setTimeout(tick, 950);
    };
    tick();
  });
}

async function shootSingle() {
  if (state.isShooting) return;
  if (!state.stream) {
    showToast('Chưa có camera — hãy tải ảnh từ máy hoặc thử ảnh mẫu!', 'error');
    return;
  }
  state.isShooting = true;
  try {
    const burst = await runCountdownWithLiveBurst(state.timerSec);
    if (!burst || state.view !== 'booth') return;
    sound.playShutter();
    triggerFlash();
    const dataUrl = captureFrameFromVideo(false);
    if (dataUrl) {
      state.capturedPhotos.push(dataUrl);
      state.liveBursts.push(burst);
      updateBoothUI();
    }
  } finally {
    state.isShooting = false;
  }
}

async function shootAutoSequence() {
  if (state.isShooting) return;
  if (!state.stream) {
    showToast('Chưa có camera — hãy tải ảnh từ máy hoặc thử ảnh mẫu!', 'error');
    return;
  }
  state.isShooting = true;
  let completed = true;
  try {
    const layout = LAYOUTS[state.layoutId];
    const goal = layout.requiredPhotos === 1 ? 1 : state.targetShots;
    const remainingNeeded = Math.max(1, goal - state.capturedPhotos.length);

    for (let i = 0; i < remainingNeeded; i++) {
      if (state.view !== 'booth') { completed = false; break; }
      const burst = await runCountdownWithLiveBurst(state.timerSec);
      if (!burst || state.view !== 'booth') { completed = false; break; }
      sound.playShutter();
      triggerFlash();
      const dataUrl = captureFrameFromVideo(false);
      if (dataUrl) {
        state.capturedPhotos.push(dataUrl);
        state.liveBursts.push(burst);
        updateBoothUI();
      }
      if (i < remainingNeeded - 1) {
        await new Promise((r) => setTimeout(r, 650));
      }
    }
    if (completed) {
      showToast('Đã chụp xong kèm Photo Live. Chọn ảnh hoặc sang Studio.', 'success');
    }
  } finally {
    state.isShooting = false;
  }
}

function updateBoothUI() {
  const layout = LAYOUTS[state.layoutId];
  const goal = layout.requiredPhotos === 1 ? 1 : state.targetShots;
  $('#booth-layout-badge').textContent = layout.name;
  $('#booth-progress-badge').textContent = `${state.capturedPhotos.length} / ${goal} tấm`;
  $('#shot-count-wrap').style.display = layout.requiredPhotos === 1 ? 'none' : 'flex';

  const tray = $('#captured-tray');
  if (state.capturedPhotos.length === 0) {
    tray.innerHTML = `
      <div class="col-span-2 flex flex-col items-center justify-center py-10 text-center text-ink/45 border-2 border-dashed border-ink/15 rounded-2xl">
        <i data-lucide="camera" class="w-8 h-8 mb-2"></i>
        <p class="text-xs font-medium">Chưa có ảnh nào.<br/>Bấm <strong>Chụp Tự Động</strong> hoặc tải ảnh lên!</p>
      </div>`;
  } else {
    const filterCss = getCurrentFilterCss();
    tray.innerHTML = state.capturedPhotos
      .map(
        (src, idx) => `
        <div class="relative group rounded-xl overflow-hidden border-2 border-ink aspect-[4/3] bg-white">
          <img src="${src}" style="filter:${filterCss}" class="w-full h-full object-cover" />
          <span class="absolute top-1.5 left-1.5 w-5 h-5 rounded-full bg-ink text-white text-[10px] font-display font-bold flex items-center justify-center">${idx + 1}</span>
          <button data-remove-shot="${idx}" class="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-red-500 text-white opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity flex items-center justify-center cursor-pointer" title="Xóa tấm này">
            <i data-lucide="x" class="w-3.5 h-3.5"></i>
          </button>
        </div>`
      )
      .join('');
  }

  $('#btn-proceed-from-booth').disabled = state.capturedPhotos.length < layout.requiredPhotos;
  lucide.createIcons();
}

function handleFileUpload(files) {
  if (!files || !files.length) return;
  const validFiles = Array.from(files).filter((f) => f.type.startsWith('image/'));
  if (!validFiles.length) {
    showToast('Vui lòng chỉ chọn file hình ảnh hợp lệ!', 'error');
    return;
  }
  validFiles.forEach((file) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      state.capturedPhotos.push(e.target.result);
      state.liveBursts.push([]);
      updateBoothUI();
    };
    reader.readAsDataURL(file);
  });
  showToast(`Đã thêm ${validFiles.length} ảnh từ máy.`, 'success');
}

// ==================== PHOTO SELECT ====================
function renderSelectGrid() {
  const layout = LAYOUTS[state.layoutId];
  const req = layout.requiredPhotos;

  // Auto-select first N if none selected
  if (state.selectedPhotoIndices.length === 0 && state.capturedPhotos.length >= req) {
    state.selectedPhotoIndices = Array.from({ length: req }, (_, i) => i);
  }

  $('#select-subtitle').textContent = `Chọn đúng ${req} tấm cho bố cục ${layout.name} (Đã chọn ${state.selectedPhotoIndices.length}/${req}).`;
  $('#btn-go-studio').disabled = state.selectedPhotoIndices.length !== req;

  const grid = $('#select-grid');
  const filterCss = getCurrentFilterCss();
  grid.innerHTML = state.capturedPhotos
    .map((src, idx) => {
      const order = state.selectedPhotoIndices.indexOf(idx);
      const isSelected = order !== -1;
      return `
        <button data-select-idx="${idx}" class="relative rounded-2xl overflow-hidden border-[3px] aspect-[4/3] cursor-pointer transition-all ${
          isSelected ? 'border-pinkdeep ring-4 ring-pinkpop/35 scale-[0.98]' : 'border-ink/20 hover:border-ink'
        }">
          <img src="${src}" style="filter:${filterCss}" class="w-full h-full object-cover" />
          ${
            isSelected
              ? `<span class="absolute top-2 right-2 w-8 h-8 rounded-full bg-pinkdeep text-white border-2 border-ink font-display font-bold text-sm flex items-center justify-center shadow-[2px_2px_0_#2D1E3E]">${order + 1}</span>`
              : `<span class="absolute top-2 right-2 w-7 h-7 rounded-full bg-white/80 border-2 border-ink/30"></span>`
          }
        </button>`;
    })
    .join('');
}

// ==================== STUDIO (FRAMES, COLORS, FILTERS, STICKERS) ====================
function getActiveFrameObj() {
  const all = [
    ...state.customFrames.filter((f) => f.enabled !== false && f.layoutId === state.layoutId),
    ...BUILTIN_FRAMES,
  ];
  return all.find((f) => f.id === state.activeFrameId) || BUILTIN_FRAMES[0];
}

function getSelectedPhotosList() {
  const layout = LAYOUTS[state.layoutId];
  if (state.selectedPhotoIndices.length === layout.requiredPhotos) {
    return state.selectedPhotoIndices.map((i) => state.capturedPhotos[i]);
  }
  return state.capturedPhotos.slice(0, layout.requiredPhotos);
}

async function renderStudioCanvas() {
  const canvas = $('#studio-canvas');
  await renderPhotoboothCanvas(canvas, {
    layoutId: state.layoutId,
    photos: getSelectedPhotosList(),
    frame: getActiveFrameObj(),
    bgColor: state.bgColor,
    pattern: state.pattern,
    slotShape: state.slotShape,
    filterId: state.filterId,
    filterIntensity: state.filterIntensity,
    brightness: state.brightness,
    signature: state.signature,
    signatureDataUrl: state.signatureDataUrl,
    showDate: state.showDate,
    secretMessage: state.secretMessage,
    stickers: state.stickers,
    isPreview: true,
  });
}

function renderFrameCategories() {
  const bar = $('#frame-category-bar');
  if (!bar) return;
  bar.innerHTML = FRAME_CATEGORIES.map(
    (c) => `
    <button data-frame-cat="${c.id}" class="px-3 py-1 rounded-full border-2 text-xs font-display font-bold transition-all cursor-pointer ${
      c.id === state.frameCategory
        ? 'bg-pinkpop text-white border-ink shadow-[2px_2px_0_#2D1E3E]'
        : 'bg-white text-ink/75 border-ink/15 hover:border-ink'
    }">${c.name}</button>`
  ).join('');
}

function renderFrameLibrary() {
  renderFrameCategories();
  const grid = $('#frame-library-grid');
  const matchingCustom = state.customFrames.filter(
    (f) => f.enabled !== false && f.layoutId === state.layoutId
  );

  let cards = [
    ...matchingCustom.map((f) => ({
      ...f,
      category: 'admin',
      badge: f.tag || 'Admin',
      isCustom: true,
    })),
    ...BUILTIN_FRAMES.map((f) => ({
      ...f,
      badge: f.tag,
      isCustom: false,
    })),
  ];

  const titleEl = $('#frame-library-title');
  if (titleEl) {
    titleEl.textContent = `Kho khung ảnh (${cards.length})`;
  }

  if (state.frameCategory !== 'all') {
    cards = cards.filter((c) => c.category === state.frameCategory);
  }

  if (cards.length === 0) {
    grid.innerHTML = `<div class="col-span-full text-center py-8 text-xs text-ink/55">Chưa có khung nào trong danh mục này.</div>`;
    return;
  }

  grid.innerHTML = cards
    .map((f) => {
      const active = f.id === state.activeFrameId;
      const safeName = escapeHtml(f.name);
      const safeBadge = escapeHtml(f.badge);
      const safeSrc = escapeHtml(f.overlayDataUrl || '');
      return `
        <button data-frame-id="${escapeHtml(f.id)}" class="frame-card text-left p-2.5 rounded-2xl border-2 bg-white transition-all cursor-pointer hover:-translate-y-0.5 ${
          active ? 'ring-selected' : 'border-ink/15 hover:border-ink/50'
        }">
          <div class="h-20 rounded-xl border border-ink/15 mb-2 overflow-hidden flex items-center justify-center relative ${f.isCustom ? 'bg-checker-alpha' : ''}" style="${!f.isCustom ? `background:${escapeHtml(f.previewBg)}` : ''}">
            ${
              f.isCustom
                ? `<img src="${safeSrc}" class="max-h-full max-w-full object-contain" />`
                : `<span class="font-display font-bold text-xs px-2 py-1 rounded-full bg-white/85 border border-ink/20">${safeName}</span>`
            }
            <span class="absolute top-1.5 right-1.5 text-[10px] font-display font-bold px-2 py-0.5 rounded-full bg-white/95 border border-ink/20">${safeBadge}</span>
          </div>
          <div class="font-display font-bold text-xs truncate">${safeName}</div>
        </button>`;
    })
    .join('');
}

// ==================== STICKER INTERACTION ====================
function renderStickerLayer() {
  const layer = $('#sticker-layer');
  layer.innerHTML = '';

  state.stickers.forEach((stk) => {
    const el = document.createElement('div');
    el.className = `sticker-item ${stk.id === state.selectedStickerId ? 'selected' : ''}`;
    el.style.left = `${stk.xPct * 100}%`;
    el.style.top = `${stk.yPct * 100}%`;
    el.style.transform = `translate(-50%, -50%) rotate(${stk.rotation}deg)`;

    if (stk.imgSrc) {
      el.style.width = `${stk.size}%`;
      const img = document.createElement('img');
      img.src = stk.imgSrc;
      img.draggable = false;
      img.style.width = '100%';
      img.style.height = 'auto';
      img.style.filter = 'drop-shadow(0 0 2px #FFFFFF) drop-shadow(0 4px 8px rgba(45,30,62,0.24))';
      img.className = 'block pointer-events-none select-none';
      el.appendChild(img);
    }

    el.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      state.selectedStickerId = stk.id;
      updateStickerControls();
      renderStickerLayer();

      const rect = layer.getBoundingClientRect();
      const onMove = (ev) => {
        stk.xPct = Math.min(0.95, Math.max(0.05, (ev.clientX - rect.left) / rect.width));
        stk.yPct = Math.min(0.95, Math.max(0.05, (ev.clientY - rect.top) / rect.height));
        const activeEl = layer.querySelector('.sticker-item.selected');
        if (activeEl) {
          activeEl.style.left = `${stk.xPct * 100}%`;
          activeEl.style.top = `${stk.yPct * 100}%`;
        }
      };
      const onUp = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    });

    layer.appendChild(el);
  });

  updateStickerControls();
}

function updateStickerControls() {
  const bar = $('#sticker-controls');
  if (state.selectedStickerId) {
    bar.classList.remove('hidden');
  } else {
    bar.classList.add('hidden');
  }
}

// ==================== PRINT ANIMATION & HIGH-RES EXPORT ====================
async function handlePrintPhoto() {
  const btn = $('#btn-print-photo');
  if (btn.disabled) return;
  btn.disabled = true;
  try {
    sound.playPrint();
    const exportCanvas = document.createElement('canvas');
    await renderPhotoboothCanvas(exportCanvas, {
      layoutId: state.layoutId,
      photos: getSelectedPhotosList(),
      frame: getActiveFrameObj(),
      bgColor: state.bgColor,
      pattern: state.pattern,
      slotShape: state.slotShape,
      filterId: state.filterId,
      filterIntensity: state.filterIntensity,
      brightness: state.brightness,
      signature: state.signature,
      signatureDataUrl: state.signatureDataUrl,
      showDate: state.showDate,
      secretMessage: state.secretMessage,
      stickers: state.stickers,
      doodleDataUrl: getDoodleDataUrl(),
      isPreview: false, // 2x Retina + Stickers + Doodle + QR baked in!
    });

    state.lastExportDataUrl = exportCanvas.toDataURL('image/png');
    saveToLocalGallery(exportCanvas);
    const img = $('#printed-image-preview');
    const statusBadge = $('#print-status-badge');
    const modalTitle = $('#print-modal-title');
    if (statusBadge) {
      statusBadge.textContent = 'Đang xuất ảnh...';
      statusBadge.classList.remove('bg-mint');
      statusBadge.classList.add('bg-butter');
    }
    if (modalTitle) {
      modalTitle.textContent = 'Đang hoàn thiện ảnh';
    }
    img.src = state.lastExportDataUrl;
    img.classList.remove('print-slide-out');
    $('#print-modal').classList.remove('hidden');
    void img.offsetWidth;
    img.classList.add('print-slide-out');
    clearTimeout(window.__printStatusTimer);
    window.__printStatusTimer = setTimeout(() => {
      if (statusBadge) {
        statusBadge.textContent = 'Hoàn tất';
        statusBadge.classList.remove('bg-butter');
        statusBadge.classList.add('bg-mint');
      }
      if (modalTitle) {
        modalTitle.textContent = 'Ảnh của bạn đã sẵn sàng';
      }
      launchConfetti();
    }, 2200);
  } finally {
    btn.disabled = false;
  }
}

// ==================== ADMIN FRAME MANAGER ====================
async function loadCustomFramesFromDB() {
  try {
    state.customFrames = await getAllCustomFrames();
  } catch {
    state.customFrames = [];
  }
}

async function renderAdminPreview() {
  const canvas = $('#admin-preview-canvas');
  const layoutId = $('#admin-frame-layout').value;
  await renderPhotoboothCanvas(canvas, {
    layoutId,
    photos: samplePhotos,
    frame: state.adminDraftOverlay
      ? { isCustom: true, overlayDataUrl: state.adminDraftOverlay }
      : BUILTIN_FRAMES[0],
    bgColor: '#FFD6E8',
    pattern: 'dots',
    filterId: 'peach',
    brightness: 105,
    signature: $('#admin-frame-name').value || 'Preview Khung Admin',
    showDate: true,
    isPreview: true,
  });
}

function renderAdminFramesList() {
  const list = $('#admin-frames-list');
  $('#admin-frame-count').textContent = `${state.customFrames.length} khung tùy chỉnh`;

  if (state.customFrames.length === 0) {
    list.innerHTML = `<div class="col-span-full text-center py-6 text-sm text-ink/50 bg-white/60 rounded-2xl border border-dashed border-ink/20">Chưa có khung Admin nào. Hãy tải lên khung PNG đầu tiên ở trên!</div>`;
    return;
  }

  list.innerHTML = state.customFrames
    .map(
      (f) => `
      <div class="bg-white rounded-2xl border-2 border-ink/15 p-3 flex items-center gap-3">
        <div class="w-14 h-16 rounded-lg bg-checker-alpha border border-ink/15 flex items-center justify-center overflow-hidden shrink-0">
          <img src="${escapeHtml(f.overlayDataUrl)}" class="max-w-full max-h-full object-contain" />
        </div>
        <div class="min-w-0 flex-1">
          <div class="font-display font-bold text-sm truncate">${escapeHtml(f.name)}</div>
          <div class="text-[11px] text-ink/60">${escapeHtml(LAYOUTS[f.layoutId]?.name || f.layoutId)} • ${escapeHtml(f.tag || 'Custom')}</div>
          <div class="flex items-center gap-2 mt-1.5">
            <button data-admin-toggle="${escapeHtml(f.id)}" class="text-[11px] font-bold px-2 py-0.5 rounded-full border cursor-pointer ${
              f.enabled !== false ? 'bg-mint/60 border-ink text-ink' : 'bg-gray-100 border-gray-300 text-gray-500'
            }">${f.enabled !== false ? 'Đang bật' : 'Đang ẩn'}</button>
            <button data-admin-delete="${escapeHtml(f.id)}" class="text-[11px] font-bold text-red-500 hover:underline cursor-pointer">Xóa</button>
          </div>
        </div>
      </div>`
    )
    .join('');
}

// ==================== INITIALIZE UI & EVENTS ====================
function populateStaticControls() {
  // Booth Filter Strip
  const boothFilters = $('#booth-filter-list');
  boothFilters.innerHTML = FILTERS.map(
    (f) => `
    <button data-filter="${f.id}" class="filter-pill shrink-0 px-3.5 py-1.5 rounded-full border-2 text-xs font-display font-bold transition-all cursor-pointer ${
      f.id === state.filterId ? 'bg-pinkpop text-white border-ink shadow-[2px_2px_0_#2D1E3E]' : 'bg-white text-ink border-ink/20 hover:border-ink'
    }">${f.name}</button>`
  ).join('');

  // Studio Filter Grid
  const studioFilters = $('#studio-filter-grid');
  studioFilters.innerHTML = FILTERS.map(
    (f) => `
    <button data-studio-filter="${f.id}" class="studio-filter-btn p-3 rounded-2xl border-2 text-left transition-all cursor-pointer ${
      f.id === state.filterId ? 'ring-selected bg-pinkpop/10' : 'bg-white border-ink/15 hover:border-ink'
    }">
      <div class="font-display font-bold text-sm">${f.name}</div>
    </button>`
  ).join('');

  // Color Swatches
  const swatches = $('#frame-color-swatches');
  swatches.innerHTML =
    COLOR_SWATCHES.map(
      (s) => `
      <button data-swatch="${s.color}" title="${s.name}" class="w-9 h-9 rounded-full border-2 border-ink shadow-[2px_2px_0_#2D1E3E] hover:scale-110 transition-transform cursor-pointer" style="background:${s.color}"></button>`
    ).join('') +
    `<label title="Chọn màu bất kỳ" class="w-9 h-9 rounded-full border-2 border-ink bg-gradient-to-tr from-pink-400 via-yellow-300 to-sky-400 flex items-center justify-center cursor-pointer shadow-[2px_2px_0_#2D1E3E]">
      <input id="custom-color-picker" type="color" value="${state.bgColor}" class="opacity-0 w-0 h-0" />
      <i data-lucide="pipette" class="w-4 h-4 text-ink"></i>
    </label>`;

  // Patterns
  const patterns = $('#frame-pattern-list');
  patterns.innerHTML = PATTERNS.map(
    (p) => `
    <button data-pattern="${p.id}" class="pattern-btn py-2 px-2 rounded-xl border-2 text-xs font-display font-bold cursor-pointer ${
      p.id === state.pattern ? 'ring-selected bg-pinkpop/10' : 'bg-white border-ink/15'
    }">${p.name}</button>`
  ).join('');

  // Sticker Category Filter Bar + Grid
  renderStickerCategories();
  renderStickerPickerGrid();
}

function renderStickerCategories() {
  const bar = $('#sticker-category-bar');
  if (!bar) return;
  const cats = [{ id: 'custom', name: `Ảnh của bạn (${state.customStickers.length})` }, ...STICKER_CATEGORIES];
  bar.innerHTML = cats.map(
    (c) => `
    <button data-stk-cat="${c.id}" class="px-3 py-1 rounded-full border-2 text-xs font-display font-bold transition-all cursor-pointer ${
      c.id === state.stickerCategory
        ? 'bg-pinkpop text-white border-ink shadow-[2px_2px_0_#2D1E3E]'
        : 'bg-white text-ink/75 border-ink/15 hover:border-ink'
    }">${c.name}</button>`
  ).join('');
}

function renderStickerPickerGrid() {
  const stickerGrid = $('#sticker-picker-grid');
  const allCustom = state.customStickers.map((s) => ({ ...s, isCustom: true }));
  let list = [];
  if (state.stickerCategory === 'custom') {
    list = allCustom;
  } else if (state.stickerCategory === 'all') {
    list = [...allCustom, ...SVG_STICKERS];
  } else {
    list = SVG_STICKERS.filter((s) => s.category === state.stickerCategory);
  }

  if (list.length === 0) {
    stickerGrid.innerHTML = `<div class="col-span-full text-center py-8 text-xs text-ink/55">Chưa có ảnh sticker thật nào. Bấm nút <strong>Tải Sticker PNG Thật</strong> ở trên để thêm ảnh từ máy!</div>`;
    return;
  }

  stickerGrid.innerHTML = list
    .map((s) => {
      const safeName = escapeHtml(s.name);
      const safeId = escapeHtml(s.id);
      return `
    <div class="relative group">
      <button data-add-svg-sticker="${safeId}" title="${safeName}" class="w-full p-2 rounded-2xl bg-white border-2 border-ink/15 hover:border-pinkdeep hover:-translate-y-0.5 transition-all flex flex-col items-center justify-center gap-1 cursor-pointer">
        <img src="${escapeHtml(s.src)}" alt="${safeName}" class="h-12 max-w-full object-contain pointer-events-none" />
        <span class="text-[10px] font-display font-bold text-ink/75 truncate w-full text-center">${safeName}</span>
      </button>
      ${s.isCustom ? `<button data-del-custom-stk="${safeId}" title="Xóa sticker này" class="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-red-500 text-white text-[10px] font-bold opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity cursor-pointer">×</button>` : ''}
    </div>`;
    })
    .join('');
}

function bindEvents() {
  // Logo & Top Nav
  $('#btn-logo-home').addEventListener('click', () => setView('home'));
  $$('.step-pill').forEach((btn) =>
    btn.addEventListener('click', () => {
      const target = btn.dataset.nav;
      if ((target === 'select' || target === 'studio') && state.capturedPhotos.length === 0) {
        showToast('Hãy chụp hoặc tải ảnh lên trước.', 'info');
        return;
      }
      setView(target);
    })
  );

  // YouTube Music Player
  const playYouTubeId = (videoId) => {
    if (!videoId || !/^[a-zA-Z0-9_-]{11}$/.test(videoId)) {
      showToast('Link YouTube không hợp lệ!', 'error');
      return;
    }
    $('#yt-iframe-wrap').innerHTML = `<iframe class="w-full h-full" src="https://www.youtube.com/embed/${videoId}?autoplay=1&loop=1&playlist=${videoId}" title="YouTube Music" frameborder="0" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe>`;
  };

  const extractYouTubeId = (input) => {
    const m = input.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|shorts\/))([a-zA-Z0-9_-]{11})/);
    if (m) return m[1];
    return /^[a-zA-Z0-9_-]{11}$/.test(input) ? input : null;
  };

  $('#btn-toggle-music').addEventListener('click', () => {
    sound.playPop();
    $('#yt-music-panel').classList.toggle('hidden');
  });
  $('#btn-close-music').addEventListener('click', () => $('#yt-music-panel').classList.add('hidden'));
  $$('.yt-preset').forEach((btn) => {
    btn.addEventListener('click', () => {
      sound.playPop();
      playYouTubeId(btn.dataset.ytPreset);
    });
  });
  $('#btn-yt-play').addEventListener('click', () => {
    const id = extractYouTubeId($('#yt-url-input').value.trim());
    playYouTubeId(id);
  });

  // Sound toggle
  $('#btn-toggle-sound').addEventListener('click', () => {
    sound.enabled = !sound.enabled;
    $('#btn-toggle-sound').innerHTML = `<i data-lucide="${sound.enabled ? 'volume-2' : 'volume-x'}" class="w-4 h-4 text-ink"></i>`;
    lucide.createIcons();
    if (sound.enabled) sound.playPop();
  });

  // Home Layout Picker
  $$('.layout-choice').forEach((btn) => {
    btn.addEventListener('click', () => {
      sound.playPop();
      state.layoutId = btn.dataset.layout;
      $$('.layout-choice').forEach((b) => b.classList.remove('ring-selected'));
      btn.classList.add('ring-selected');
    });
  });

  $('#btn-start-booth').addEventListener('click', () => {
    sound.playPop();
    setView('booth');
  });

  $('#btn-try-demo').addEventListener('click', () => {
    sound.playPop();
    state.capturedPhotos = [...samplePhotos];
    state.liveBursts = samplePhotos.map(() => []);
    const req = LAYOUTS[state.layoutId].requiredPhotos;
    state.selectedPhotoIndices = Array.from({ length: req }, (_, i) => i);
    setView('studio');
    showToast('Đã nạp ảnh mẫu vào Studio.', 'success');
  });

  // Camera Booth Controls
  $$('.timer-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.timerSec = Number(btn.dataset.timer);
      $$('.timer-btn').forEach((b) => {
        b.className = 'timer-btn px-2.5 py-1 rounded-full text-ink/70 cursor-pointer';
      });
      btn.className = 'timer-btn px-2.5 py-1 rounded-full bg-pinkpop text-white cursor-pointer';
    });
  });

  $$('.shots-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.targetShots = Number(btn.dataset.shots);
      $$('.shots-btn').forEach((b) => {
        b.className = 'shots-btn px-2.5 py-1 rounded-full text-ink/70 cursor-pointer';
      });
      btn.className = 'shots-btn px-2.5 py-1 rounded-full bg-lavender text-white cursor-pointer';
      updateBoothUI();
    });
  });

  $('#btn-mirror').addEventListener('click', () => {
    state.mirror = !state.mirror;
    applyCameraFilter();
  });

  $('#btn-switch-camera')?.addEventListener('click', async () => {
    state.facingMode = state.facingMode === 'user' ? 'environment' : 'user';
    state.mirror = state.facingMode === 'user';
    sound.playPop();
    await startCamera(true);
    showToast(state.facingMode === 'user' ? 'Đã chuyển sang Camera trước' : 'Đã chuyển sang Camera sau', 'info');
  });

  // Mobile Tab Lifecycle: stop camera when hidden, resume when visible on booth
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      if (state.stream) stopCamera();
    } else if (state.view === 'booth') {
      startCamera(true);
    }
  });

  $('#brightness-slider').addEventListener('input', (e) => {
    state.brightness = Number(e.target.value);
    applyCameraFilter();
  });

  $('#skin-smooth-slider')?.addEventListener('input', (e) => {
    state.skinSmooth = Number(e.target.value) || 0;
    const valEl = $('#skin-smooth-val');
    if (valEl) valEl.textContent = `${state.skinSmooth}%`;
    applyCameraFilter();
  });

  $('#skin-whiten-slider')?.addEventListener('input', (e) => {
    state.skinWhiten = Number(e.target.value) || 0;
    const valEl = $('#skin-whiten-val');
    if (valEl) valEl.textContent = `${state.skinWhiten}%`;
    applyCameraFilter();
  });

  const syncFilterUI = () => {
    $$('.filter-pill').forEach((b) => {
      const act = b.dataset.filter === state.filterId;
      b.className = `filter-pill shrink-0 px-3.5 py-1.5 rounded-full border-2 text-xs font-display font-bold transition-all cursor-pointer ${
        act ? 'bg-pinkpop text-white border-ink shadow-[2px_2px_0_#2D1E3E]' : 'bg-white text-ink border-ink/20 hover:border-ink'
      }`;
    });
    $$('.studio-filter-btn').forEach((b) => {
      b.className = `studio-filter-btn p-3 rounded-2xl border-2 text-left transition-all cursor-pointer ${
        b.dataset.studioFilter === state.filterId ? 'ring-selected bg-pinkpop/10' : 'bg-white border-ink/15 hover:border-ink'
      }`;
    });
  };

  const syncPatternAndColorUI = () => {
    $$('.pattern-btn').forEach((b) => {
      b.className = `pattern-btn py-2 px-2 rounded-xl border-2 text-xs font-display font-bold cursor-pointer ${
        b.dataset.pattern === state.pattern ? 'ring-selected bg-pinkpop/10' : 'bg-white border-ink/15'
      }`;
    });
    const picker = $('#custom-color-picker');
    if (picker && /^#[0-9a-fA-F]{6}$/.test(state.bgColor)) {
      picker.value = state.bgColor;
    }
  };

  $('#booth-filter-list').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-filter]');
    if (!btn) return;
    state.filterId = btn.dataset.filter;
    syncFilterUI();
    applyCameraFilter();
  });

  $('#btn-shoot-single').addEventListener('click', shootSingle);
  $('#btn-shoot-auto').addEventListener('click', shootAutoSequence);
  $('#btn-retry-camera').addEventListener('click', startCamera);

  $('#input-upload-photos').addEventListener('change', (e) => {
    handleFileUpload(e.target.files);
    e.target.value = '';
  });
  $('#input-upload-photos-bar').addEventListener('change', (e) => {
    handleFileUpload(e.target.files);
    e.target.value = '';
  });

  $('#captured-tray').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-remove-shot]');
    if (!btn) return;
    const idx = Number(btn.dataset.removeShot);
    state.capturedPhotos.splice(idx, 1);
    state.liveBursts.splice(idx, 1);
    state.selectedPhotoIndices = [];
    updateBoothUI();
  });

  $('#btn-clear-shots').addEventListener('click', () => {
    state.capturedPhotos = [];
    state.liveBursts = [];
    state.selectedPhotoIndices = [];
    updateBoothUI();
  });

  $('#btn-proceed-from-booth').addEventListener('click', () => {
    const req = LAYOUTS[state.layoutId].requiredPhotos;
    if (state.capturedPhotos.length > req) {
      setView('select');
    } else {
      state.selectedPhotoIndices = Array.from({ length: req }, (_, i) => i);
      setView('studio');
    }
  });

  // Select View
  $('#select-grid').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-select-idx]');
    if (!btn) return;
    const idx = Number(btn.dataset.selectIdx);
    const req = LAYOUTS[state.layoutId].requiredPhotos;
    const pos = state.selectedPhotoIndices.indexOf(idx);
    if (pos !== -1) {
      state.selectedPhotoIndices.splice(pos, 1);
    } else if (state.selectedPhotoIndices.length < req) {
      state.selectedPhotoIndices.push(idx);
    } else {
      showToast(`Bạn đã chọn đủ ${req} tấm rồi!`, 'info');
    }
    sound.playPop();
    renderSelectGrid();
  });

  $('#btn-back-to-booth').addEventListener('click', () => setView('booth'));
  $('#btn-go-studio').addEventListener('click', () => setView('studio'));

  // Studio Tabs
  $$('.studio-tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      const target = tab.dataset.tab;
      $$('.studio-tab').forEach((t) => {
        t.className = 'studio-tab py-2.5 rounded-xl font-display font-bold text-xs sm:text-sm text-ink/70 hover:bg-pinkpop/10 cursor-pointer flex items-center justify-center gap-1.5';
      });
      tab.className = 'studio-tab py-2.5 rounded-xl font-display font-bold text-xs sm:text-sm bg-pinkpop text-white shadow-sm cursor-pointer flex items-center justify-center gap-1.5';
      $$('.studio-tab-panel').forEach((p) => p.classList.add('hidden'));
      $(`#tab-${target}`).classList.remove('hidden');
    });
  });

  $('#btn-studio-back').addEventListener('click', () => setView('select'));

  // Frame Category Switch
  $('#frame-category-bar').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-frame-cat]');
    if (!btn) return;
    sound.playPop();
    state.frameCategory = btn.dataset.frameCat;
    renderFrameLibrary();
  });

  // Frame selection
  $('#frame-library-grid').addEventListener('click', (e) => {
    const card = e.target.closest('[data-frame-id]');
    if (!card) return;
    sound.playPop();
    state.activeFrameId = card.dataset.frameId;
    const f = getActiveFrameObj();
    if (f && f.isBuiltin) {
      state.bgColor = f.defaultColor;
      state.pattern = f.defaultPattern;
      syncPatternAndColorUI();
    }
    renderFrameLibrary();
    renderStudioCanvas();
  });

  // Color swatches & custom color
  $('#frame-color-swatches').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-swatch]');
    if (!btn) return;
    state.bgColor = btn.dataset.swatch;
    renderStudioCanvas();
  });

  $('#custom-color-picker').addEventListener('input', (e) => {
    state.bgColor = e.target.value;
    renderStudioCanvas();
  });

  // Patterns
  $('#frame-pattern-list').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-pattern]');
    if (!btn) return;
    state.pattern = btn.dataset.pattern;
    $$('.pattern-btn').forEach((b) => {
      b.className = `pattern-btn py-2 px-2 rounded-xl border-2 text-xs font-display font-bold cursor-pointer ${
        b.dataset.pattern === state.pattern ? 'ring-selected bg-pinkpop/10' : 'bg-white border-ink/15'
      }`;
    });
    renderStudioCanvas();
  });

  // Signature & Date
  $('#input-signature').addEventListener('input', (e) => {
    state.signature = e.target.value;
    renderStudioCanvas();
  });

  $('#checkbox-show-date').addEventListener('change', (e) => {
    state.showDate = e.target.checked;
    renderStudioCanvas();
  });

  $('#input-secret-msg')?.addEventListener('input', (e) => {
    state.secretMessage = e.target.value;
    renderStudioCanvas();
  });

  $('#btn-lucky-random')?.addEventListener('click', () => {
    sound.playPop();
    const randomFrame = BUILTIN_FRAMES[Math.floor(Math.random() * BUILTIN_FRAMES.length)];
    const randomFilter = FILTERS[Math.floor(Math.random() * FILTERS.length)];
    state.activeFrameId = randomFrame.id;
    state.bgColor = randomFrame.defaultColor;
    state.pattern = randomFrame.defaultPattern;
    state.filterId = randomFilter.id;
    syncPatternAndColorUI();
    renderFrameLibrary();
    renderStudioCanvas();
    showToast(`Đã phối: ${randomFrame.name} + ${randomFilter.name}`, 'success');
  });

  // Filter Intensity Slider (0-100%)
  $('#filter-intensity-slider').addEventListener('input', (e) => {
    state.filterIntensity = Number(e.target.value);
    $('#filter-intensity-val').textContent = `${state.filterIntensity}%`;
    renderStudioCanvas();
  });

  // Studio Filters
  $('#studio-filter-grid').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-studio-filter]');
    if (!btn) return;
    state.filterId = btn.dataset.studioFilter;
    syncFilterUI();
    renderStudioCanvas();
  });

  // Sticker Category Switch
  $('#sticker-category-bar').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-stk-cat]');
    if (!btn) return;
    sound.playPop();
    state.stickerCategory = btn.dataset.stkCat;
    renderStickerCategories();
    renderStickerPickerGrid();
  });

  // Helper: Automatic Edge Flood-Fill Background Remover for Uploaded Stickers & Idol Duet
  const removeStickerBackground = (dataUrl, tolerance = 46) =>
    new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        const maxDim = 512;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        const ctx = c.getContext('2d');
        ctx.drawImage(img, 0, 0, w, h);

        const imgData = ctx.getImageData(0, 0, w, h);
        const d = imgData.data;

        // If corners are already transparent, keep original PNG as-is
        const cornerIdx = [0, (w - 1) * 4, ((h - 1) * w) * 4, (w * h - 1) * 4];
        const transparentCorners = cornerIdx.filter((i) => d[i + 3] < 20).length;
        if (transparentCorners >= 3) {
          resolve(dataUrl);
          return;
        }

        // Average corner RGB as background reference
        let bgR = 0, bgG = 0, bgB = 0;
        for (const i of cornerIdx) { bgR += d[i]; bgG += d[i + 1]; bgB += d[i + 2]; }
        bgR /= 4; bgG /= 4; bgB /= 4;

        const visited = new Uint8Array(w * h);
        const queue = new Int32Array(w * h);
        let head = 0, tail = 0;

        const colorDist = (p) => {
          const i = p * 4;
          const dr = d[i] - bgR, dg = d[i + 1] - bgG, db = d[i + 2] - bgB;
          return Math.sqrt(dr * dr + dg * dg + db * db);
        };

        const enqueue = (x, y) => {
          const p = y * w + x;
          if (visited[p]) return;
          if (colorDist(p) <= tolerance) {
            visited[p] = 1;
            queue[tail++] = p;
          }
        };

        for (let x = 0; x < w; x++) { enqueue(x, 0); enqueue(x, h - 1); }
        for (let y = 0; y < h; y++) { enqueue(0, y); enqueue(w - 1, y); }

        while (head < tail) {
          const p = queue[head++];
          const x = p % w, y = (p - x) / w;
          d[p * 4 + 3] = 0;
          if (x > 0) enqueue(x - 1, y);
          if (x < w - 1) enqueue(x + 1, y);
          if (y > 0) enqueue(x, y - 1);
          if (y < h - 1) enqueue(x, y + 1);
        }

        // Soft anti-alias feather on pixels bordering transparent background
        for (let y = 1; y < h - 1; y++) {
          for (let x = 1; x < w - 1; x++) {
            const p = y * w + x;
            if (!visited[p] && (visited[p - 1] || visited[p + 1] || visited[p - w] || visited[p + w])) {
              const dist = colorDist(p);
              if (dist < tolerance * 1.45) {
                d[p * 4 + 3] = Math.round(d[p * 4 + 3] * 0.45);
              }
            }
          }
        }
        ctx.putImageData(imgData, 0, 0);

        // Auto-crop transparent margins
        let minX = w, minY = h, maxX = 0, maxY = 0;
        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            if (d[(y * w + x) * 4 + 3] > 20) {
              if (x < minX) minX = x;
              if (x > maxX) maxX = x;
              if (y < minY) minY = y;
              if (y > maxY) maxY = y;
            }
          }
        }
        if (maxX <= minX || maxY <= minY) {
          resolve(c.toDataURL('image/png'));
          return;
        }
        const pad = 10;
        const cw = maxX - minX + 1 + pad * 2;
        const ch = maxY - minY + 1 + pad * 2;
        const out = document.createElement('canvas');
        out.width = cw;
        out.height = ch;
        out.getContext('2d').drawImage(c, minX, minY, maxX - minX + 1, maxY - minY + 1, pad, pad, maxX - minX + 1, maxY - minY + 1);
        resolve(out.toDataURL('image/png'));
      };
      img.onerror = () => resolve(dataUrl);
      img.src = dataUrl;
    });
  window.__removeStickerBg = removeStickerBackground;

  // Upload Real PNG Stickers (with optional automatic background removal, saved to IndexedDB)
  $('#input-upload-stickers').addEventListener('change', async (e) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    const shouldRemoveBg = $('#checkbox-sticker-removebg')?.checked !== false;
    for (const file of files) {
      let dataUrl = await new Promise((res) => {
        const r = new FileReader();
        r.onload = (ev) => res(ev.target.result);
        r.readAsDataURL(file);
      });
      if (shouldRemoveBg) {
        dataUrl = await removeStickerBackground(dataUrl);
      }
      await saveCustomSticker({
        id: `cstk_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        name: file.name.replace(/\.[^.]+$/, ''),
        src: dataUrl,
        createdAt: Date.now(),
      });
    }
    state.customStickers = await getAllCustomStickers();
    state.stickerCategory = 'custom';
    renderStickerCategories();
    renderStickerPickerGrid();
    showToast(`Đã lưu ${files.length} sticker${shouldRemoveBg ? ' (đã xóa phông)' : ''} vào kho!`, 'success');
    e.target.value = '';
  });

  // Stickers (Custom Real PNG + Built-in)
  $('#sticker-picker-grid').addEventListener('click', async (e) => {
    const delBtn = e.target.closest('[data-del-custom-stk]');
    if (delBtn) {
      await deleteCustomSticker(delBtn.dataset.delCustomStk);
      state.customStickers = await getAllCustomStickers();
      renderStickerCategories();
      renderStickerPickerGrid();
      return;
    }
    const btn = e.target.closest('[data-add-svg-sticker]');
    if (!btn) return;
    const allPool = [...state.customStickers, ...SVG_STICKERS];
    const found = allPool.find((s) => s.id === btn.dataset.addSvgSticker);
    if (!found) return;
    sound.playPop();
    const id = `stk_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    state.stickers.push({
      id,
      imgSrc: found.src,
      xPct: 0.38 + Math.random() * 0.24,
      yPct: 0.25 + Math.random() * 0.45,
      size: 32, // percentage of strip width (matches canvas export 1:1!)
      rotation: 0,
    });
    state.selectedStickerId = id;
    renderStickerLayer();
  });

  $('#studio-stage').addEventListener('pointerdown', () => {
    state.selectedStickerId = null;
    renderStickerLayer();
  });

  $('#stk-smaller').addEventListener('click', () => {
    const s = state.stickers.find((x) => x.id === state.selectedStickerId);
    if (s) { s.size = Math.max(8, s.size - 4); renderStickerLayer(); }
  });
  $('#stk-bigger').addEventListener('click', () => {
    const s = state.stickers.find((x) => x.id === state.selectedStickerId);
    if (s) { s.size = Math.min(88, s.size + 4); renderStickerLayer(); }
  });
  $('#stk-rot-l').addEventListener('click', () => {
    const s = state.stickers.find((x) => x.id === state.selectedStickerId);
    if (s) { s.rotation -= 15; renderStickerLayer(); }
  });
  $('#stk-rot-r').addEventListener('click', () => {
    const s = state.stickers.find((x) => x.id === state.selectedStickerId);
    if (s) { s.rotation += 15; renderStickerLayer(); }
  });
  $('#stk-delete').addEventListener('click', () => {
    state.stickers = state.stickers.filter((x) => x.id !== state.selectedStickerId);
    state.selectedStickerId = null;
    renderStickerLayer();
  });
  $('#btn-clear-stickers').addEventListener('click', () => {
    state.stickers = [];
    state.selectedStickerId = null;
    renderStickerLayer();
  });

  // Print & Download
  $('#btn-print-photo').addEventListener('click', handlePrintPhoto);
  $('#btn-close-print').addEventListener('click', () => $('#print-modal').classList.add('hidden'));
  $('#btn-download-png').addEventListener('click', () => {
    if (!state.lastExportDataUrl) return;
    const a = document.createElement('a');
    a.href = state.lastExportDataUrl;
    a.download = `TanPhotobooth-${state.layoutId}-${Date.now()}.png`;
    a.click();
    launchConfetti();
    showToast('Đã tải ảnh PNG về máy.', 'success');
  });

  $('#btn-download-story')?.addEventListener('click', async () => {
    if (!state.lastExportDataUrl) return;
    const btn = $('#btn-download-story');
    btn.disabled = true;
    try {
      const storyUrl = await exportStory916(state.lastExportDataUrl, state.signature || 'TẤN PHOTOBOOTH');
      const a = document.createElement('a');
      a.href = storyUrl;
      a.download = `TanPhotobooth-Story916-${Date.now()}.png`;
      a.click();
      launchConfetti();
      showToast('Đã xuất ảnh Story 9:16 cho TikTok / IG!', 'success');
    } catch {
      showToast('Không thể xuất Story 9:16!', 'error');
    } finally {
      btn.disabled = false;
    }
  });

  $('#btn-download-video').addEventListener('click', async () => {
    const btn = $('#btn-download-video');
    if (btn.disabled) return;
    btn.disabled = true;
    const origHtml = btn.innerHTML;
    try {
      const layout = LAYOUTS[state.layoutId];
      const indices =
        state.selectedPhotoIndices.length === layout.requiredPhotos
          ? state.selectedPhotoIndices
          : Array.from({ length: layout.requiredPhotos }, (_, i) => i);
      const selectedBursts = indices.map((i) => state.liveBursts[i] || []);

      const { url: videoUrl, blob: videoBlob, ext, mimeType } = await exportPhotoLiveVideo({
        layoutId: state.layoutId,
        photos: getSelectedPhotosList(),
        liveBursts: selectedBursts,
        frame: getActiveFrameObj(),
        bgColor: state.bgColor,
        pattern: state.pattern,
        filterId: state.filterId,
        filterIntensity: state.filterIntensity,
        brightness: state.brightness,
        signature: state.signature,
        showDate: state.showDate,
        stickers: state.stickers,
        onProgress: (pct) => {
          btn.textContent = `Đang xuất Video ${pct}%...`;
        },
      });

      const fileName = `TanPhotobooth-PhotoLive-${Date.now()}.${ext}`;
      let shared = false;
      if (IS_IOS && videoBlob && navigator.canShare) {
        try {
          const videoFile = new File([videoBlob], fileName, { type: mimeType || 'video/mp4' });
          if (navigator.canShare({ files: [videoFile] })) {
            await navigator.share({ title: 'Tấn Photobooth Photo Live', files: [videoFile] });
            shared = true;
          }
        } catch {
          // Fallback to direct download below
        }
      }
      if (!shared) {
        const a = document.createElement('a');
        a.href = videoUrl;
        a.download = fileName;
        a.click();
      }
      setTimeout(() => URL.revokeObjectURL(videoUrl), 8000);
      showToast(`Đã xuất Video Photo Live (.${ext})!`, 'success');
    } catch {
      showToast('Trình duyệt không hỗ trợ xuất video Photo Live!', 'error');
    } finally {
      btn.disabled = false;
      btn.innerHTML = origHtml;
      lucide.createIcons();
    }
  });
  $('#btn-new-session').addEventListener('click', () => {
    $('#print-modal').classList.add('hidden');
    state.capturedPhotos = [];
    state.liveBursts = [];
    state.selectedPhotoIndices = [];
    state.stickers = [];
    state.selectedStickerId = null;
    setView('home');
  });

  // ==================== ADMIN MODAL EVENTS ====================
  const openAdmin = () => {
    $('#admin-modal').classList.remove('hidden');
    if (state.adminUnlocked) {
      $('#admin-pin-gate').classList.add('hidden');
      $('#admin-dashboard').classList.remove('hidden');
      renderAdminFramesList();
      renderAdminPreview();
    } else {
      $('#admin-pin-gate').classList.remove('hidden');
      $('#admin-dashboard').classList.add('hidden');
      $('#admin-pin-input').value = '';
      $('#admin-pin-input').focus();
    }
  };

  $('#btn-open-admin').addEventListener('click', openAdmin);
  $('#btn-quick-admin-add').addEventListener('click', openAdmin);
  $('#btn-close-admin').addEventListener('click', () => $('#admin-modal').classList.add('hidden'));

  const tryUnlock = () => {
    if ($('#admin-pin-input').value.trim() === ADMIN_PIN) {
      state.adminUnlocked = true;
      sound.playPop();
      openAdmin();
    } else {
      showToast('Sai mã PIN quản trị!', 'error');
    }
  };
  $('#btn-unlock-admin').addEventListener('click', tryUnlock);
  $('#admin-pin-input').addEventListener('keydown', (e) => { if (e.key === 'Enter') tryUnlock(); });

  $('#admin-frame-layout').addEventListener('change', renderAdminPreview);
  $('#admin-frame-name').addEventListener('input', renderAdminPreview);

  $('#admin-frame-url').addEventListener('change', (e) => {
    const url = e.target.value.trim();
    if (url) {
      state.adminDraftOverlay = url;
      renderAdminPreview();
    }
  });

  $('#admin-frame-file').addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      state.adminDraftOverlay = ev.target.result;
      renderAdminPreview();
      showToast('Đã nạp ảnh khung xem trước.', 'info');
    };
    reader.readAsDataURL(file);
  });

  $('#btn-save-admin-frame').addEventListener('click', async () => {
    const saveBtn = $('#btn-save-admin-frame');
    if (saveBtn.disabled) return;
    const name = $('#admin-frame-name').value.trim();
    const layoutId = $('#admin-frame-layout').value;
    const tag = $('#admin-frame-tag').value.trim() || 'Admin VIP';

    if (!name) {
      showToast('Vui lòng nhập tên khung ảnh!', 'error');
      return;
    }
    if (!state.adminDraftOverlay) {
      showToast('Vui lòng tải file PNG hoặc dán URL khung!', 'error');
      return;
    }

    saveBtn.disabled = true;
    try {
      const newFrame = {
        id: `custom_${Date.now()}`,
        name,
        layoutId,
        tag,
        overlayDataUrl: state.adminDraftOverlay,
        enabled: true,
        isCustom: true,
        createdAt: Date.now(),
      };

      await saveCustomFrame(newFrame);
      await loadCustomFramesFromDB();
      renderAdminFramesList();
      if (state.view === 'studio') renderFrameLibrary();

      // Reset form
      $('#admin-frame-name').value = '';
      $('#admin-frame-url').value = '';
      $('#admin-frame-file').value = '';
      state.adminDraftOverlay = null;
      renderAdminPreview();
      sound.playPrint();
      showToast(`Đã lưu khung "${name}" vào kho.`, 'success');
    } finally {
      saveBtn.disabled = false;
    }
  });

  $('#admin-frames-list').addEventListener('click', async (e) => {
    const toggleBtn = e.target.closest('[data-admin-toggle]');
    if (toggleBtn) {
      const f = state.customFrames.find((x) => x.id === toggleBtn.dataset.adminToggle);
      if (f) {
        f.enabled = f.enabled === false ? true : false;
        await saveCustomFrame(f);
        await loadCustomFramesFromDB();
        renderAdminFramesList();
        if (state.view === 'studio') {
          renderFrameLibrary();
          renderStudioCanvas();
        }
      }
      return;
    }

    const delBtn = e.target.closest('[data-admin-delete]');
    if (delBtn) {
      await deleteCustomFrame(delBtn.dataset.adminDelete);
      await loadCustomFramesFromDB();
      renderAdminFramesList();
      if (state.view === 'studio') {
        renderFrameLibrary();
        renderStudioCanvas();
      }
      showToast('Đã xóa khung khỏi kho!', 'info');
    }
  });
}

// ==================== CONFETTI CELEBRATION ====================
function launchConfetti() {
  const canvas = $('#confetti-canvas');
  if (!canvas) return;
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
  const ctx = canvas.getContext('2d');
  const colors = ['#FF85B3', '#FF5C98', '#C7A6FF', '#8CE0FF', '#FFE58F', '#A8F0D8', '#FFFFFF'];
  const pieces = Array.from({ length: 85 }, () => ({
    x: Math.random() * canvas.width,
    y: -20 - Math.random() * canvas.height * 0.4,
    w: 7 + Math.random() * 7,
    h: 5 + Math.random() * 6,
    color: colors[Math.floor(Math.random() * colors.length)],
    vx: (Math.random() - 0.5) * 4,
    vy: 3 + Math.random() * 5,
    rot: Math.random() * Math.PI * 2,
    vrot: (Math.random() - 0.5) * 0.2,
  }));
  let frame = 0;
  function tick() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (const p of pieces) {
      p.x += p.vx;
      p.y += p.vy;
      p.rot += p.vrot;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      ctx.restore();
    }
    frame++;
    if (frame < 120) requestAnimationFrame(tick);
    else ctx.clearRect(0, 0, canvas.width, canvas.height);
  }
  requestAnimationFrame(tick);
}

// ==================== PURIKURA DOODLE PEN ====================
function getDoodleDataUrl() {
  const dc = $('#doodle-canvas');
  if (!dc || state.doodleHistory.length === 0) return null;
  return dc.toDataURL('image/png');
}

function setupDoodlePen() {
  const dc = $('#doodle-canvas');
  const toggleBtn = $('#btn-toggle-doodle');
  const toggleLabel = $('#doodle-toggle-label');
  if (!dc || !toggleBtn) return;

  const ensureCanvasSize = () => {
    const layout = LAYOUTS[state.layoutId] || LAYOUTS['1x4'];
    if (dc.width !== layout.width || dc.height !== layout.height) {
      dc.width = layout.width;
      dc.height = layout.height;
    }
  };

  const setDoodleActive = (active) => {
    state.doodleActive = active;
    dc.classList.toggle('pointer-events-none', !active);
    dc.classList.toggle('pointer-events-auto', active);
    dc.classList.toggle('cursor-crosshair', active);
    if (toggleLabel) {
      toggleLabel.textContent = active ? 'Đang BẬT — Vẽ lên ảnh!' : 'Đang TẮT — Nhấn để Vẽ';
    }
    toggleBtn.classList.toggle('btn-butter', active);
    toggleBtn.classList.toggle('btn-pink', !active);
  };

  toggleBtn.addEventListener('click', () => {
    ensureCanvasSize();
    setDoodleActive(!state.doodleActive);
    sound.playPop();
  });

  $$('.doodle-brush-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.doodleBrush = btn.dataset.brush;
      $$('.doodle-brush-btn').forEach((b) => b.classList.remove('ring-selected'));
      btn.classList.add('ring-selected');
      ensureCanvasSize();
      setDoodleActive(true);
      sound.playPop();
    });
  });

  $$('.doodle-color-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.doodleColor = btn.dataset.doodleColor;
      $$('.doodle-color-btn').forEach((b) => b.classList.remove('ring-2', 'ring-pinkdeep'));
      btn.classList.add('ring-2', 'ring-pinkdeep');
      sound.playPop();
    });
  });

  $('#doodle-size-slider')?.addEventListener('input', (e) => {
    state.doodleSize = Number(e.target.value) || 8;
  });

  $('#btn-doodle-undo')?.addEventListener('click', () => {
    const ctx = dc.getContext('2d');
    state.doodleHistory.pop();
    ctx.clearRect(0, 0, dc.width, dc.height);
    const prev = state.doodleHistory[state.doodleHistory.length - 1];
    if (prev) {
      const img = new Image();
      img.onload = () => ctx.drawImage(img, 0, 0);
      img.src = prev;
    }
  });

  $('#btn-doodle-clear')?.addEventListener('click', () => {
    const ctx = dc.getContext('2d');
    ctx.clearRect(0, 0, dc.width, dc.height);
    state.doodleHistory = [];
    showToast('Đã xóa nét vẽ!', 'info');
  });

  let drawing = false;
  let hue = 0;
  const getPos = (e) => {
    const rect = dc.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * dc.width,
      y: ((e.clientY - rect.top) / rect.height) * dc.height,
    };
  };

  dc.addEventListener('pointerdown', (e) => {
    if (!state.doodleActive) return;
    ensureCanvasSize();
    drawing = true;
    dc.setPointerCapture(e.pointerId);
    const ctx = dc.getContext('2d');
    const { x, y } = getPos(e);
    ctx.beginPath();
    ctx.moveTo(x, y);
  });

  dc.addEventListener('pointermove', (e) => {
    if (!drawing || !state.doodleActive) return;
    const ctx = dc.getContext('2d');
    const { x, y } = getPos(e);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = state.doodleSize * 1.4;

    if (state.doodleBrush === 'rainbow') {
      hue = (hue + 6) % 360;
      ctx.strokeStyle = `hsl(${hue}, 95%, 65%)`;
      ctx.shadowColor = ctx.strokeStyle;
      ctx.shadowBlur = 10;
      ctx.lineTo(x, y);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x, y);
    } else if (state.doodleBrush === 'glitter') {
      ctx.shadowBlur = 0;
      const sparkleColors = [state.doodleColor, '#FFFFFF', '#FFE58F', '#8CE0FF'];
      for (let i = 0; i < 3; i++) {
        const ox = (Math.random() - 0.5) * state.doodleSize * 3;
        const oy = (Math.random() - 0.5) * state.doodleSize * 3;
        ctx.fillStyle = sparkleColors[Math.floor(Math.random() * sparkleColors.length)];
        ctx.beginPath();
        ctx.arc(x + ox, y + oy, 1.5 + Math.random() * 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (state.doodleBrush === 'neon') {
      ctx.strokeStyle = '#FFFFFF';
      ctx.shadowColor = state.doodleColor;
      ctx.shadowBlur = 18;
      ctx.lineTo(x, y);
      ctx.stroke();
    } else {
      ctx.strokeStyle = state.doodleColor;
      ctx.shadowBlur = 0;
      ctx.lineTo(x, y);
      ctx.stroke();
    }
  });

  const endDraw = () => {
    if (!drawing) return;
    drawing = false;
    state.doodleHistory.push(dc.toDataURL('image/png'));
    if (state.doodleHistory.length > 20) state.doodleHistory.shift();
  };
  dc.addEventListener('pointerup', endDraw);
  dc.addEventListener('pointercancel', endDraw);
}

// ==================== BOOTSTRAP ====================
async function init() {
  const homeDateEl = $('#home-preview-date');
  if (homeDateEl) {
    const now = new Date();
    homeDateEl.textContent = `${now.getFullYear()}.${String(now.getMonth() + 1).padStart(2, '0')}.${String(now.getDate()).padStart(2, '0')}`;
  }
  await loadCustomFramesFromDB();
  try { state.customStickers = await getAllCustomStickers(); } catch { state.customStickers = []; }
  populateStaticControls();
  bindEvents();
  setupDoodlePen();
  setupViralFeatures();
  lucide.createIcons();
  setView('home');
}

// ==================== VIRAL FEATURES: RING-LIGHT, POSE GUIDE, VOICE SHUTTER, SECRET QR ====================
function setupViralFeatures() {
  // Hide Video Photo Live button on iPhone Safari (disabled for 100% smooth Auto-Shoot)
  if (IS_IOS) {
    $('#btn-download-video')?.classList.add('hidden');
  }

  // 1. Secret QR Message Reveal on URL ?msg=...
  const params = new URLSearchParams(window.location.search);
  const incomingMsg = params.get('msg');
  if (incomingMsg && incomingMsg.trim()) {
    const modal = $('#secret-msg-modal');
    const content = $('#secret-msg-content');
    if (modal && content) {
      content.textContent = incomingMsg.trim();
      modal.classList.remove('hidden');
      setTimeout(() => launchConfetti(), 350);
    }
  }
  $('#btn-close-secret-msg')?.addEventListener('click', () => {
    $('#secret-msg-modal')?.classList.add('hidden');
  });

  // 2. Virtual Studio Ring-Light
  const ringModes = [
    { name: 'Đèn', style: '' },
    { name: 'Trắng', style: 'box-shadow: inset 0 0 0 18px rgba(255,255,255,0.95), inset 0 0 70px 24px rgba(255,255,255,0.85);' },
    { name: 'Hồng', style: 'box-shadow: inset 0 0 0 18px rgba(255,182,217,0.95), inset 0 0 70px 24px rgba(255,133,179,0.75);' },
    { name: 'Nắng', style: 'box-shadow: inset 0 0 0 18px rgba(255,214,138,0.95), inset 0 0 70px 24px rgba(255,190,92,0.75);' },
    { name: 'Cyber', style: 'box-shadow: inset 0 0 0 18px rgba(199,166,255,0.95), inset 0 0 70px 24px rgba(140,224,255,0.75);' },
  ];
  $('#btn-ring-light')?.addEventListener('click', () => {
    state.ringLightMode = (state.ringLightMode + 1) % ringModes.length;
    const mode = ringModes[state.ringLightMode];
    const overlay = $('#ring-light-overlay');
    const label = $('#ring-light-label');
    if (label) label.textContent = mode.name;
    if (overlay) {
      if (state.ringLightMode === 0) {
        overlay.classList.add('hidden');
        overlay.removeAttribute('style');
      } else {
        overlay.classList.remove('hidden');
        overlay.setAttribute('style', mode.style);
      }
    }
    sound.playPop();
    showToast(state.ringLightMode === 0 ? 'Đã tắt Đèn Ring-Light' : `Đèn Ring-Light: ${mode.name}`, 'info');
  });

  // 3. Pose Guide Overlay (1->4 Cute Prompts)
  const poses = [
    'Tấm 1: Giơ chữ V cười thật tươi',
    'Tấm 2: Thả tim đôi hoặc tim má',
    'Tấm 3: Chống cằm hoặc che má dễ thương',
    'Tấm 4: Nháy mắt hoặc tạo dáng cool ngầu',
  ];
  const updatePoseText = () => {
    const el = $('#pose-guide-overlay');
    if (!el) return;
    if (!state.poseGuideOn) {
      el.classList.add('hidden');
      return;
    }
    el.classList.remove('hidden');
    el.textContent = poses[state.capturedPhotos.length % poses.length];
  };
  $('#btn-pose-guide')?.addEventListener('click', () => {
    state.poseGuideOn = !state.poseGuideOn;
    $('#btn-pose-guide').classList.toggle('bg-butter', state.poseGuideOn);
    updatePoseText();
    sound.playPop();
  });
  setInterval(updatePoseText, 900);

  // 4. Voice Shutter ("Chụp!" / "Cheese!")
  let recognition = null;
  $('#btn-voice-shutter')?.addEventListener('click', () => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) {
      showToast('Trình duyệt này chưa hỗ trợ chụp bằng giọng nói (hãy dùng Chrome/Safari mới nhất)!', 'error');
      return;
    }
    state.voiceShutterOn = !state.voiceShutterOn;
    $('#btn-voice-shutter').classList.toggle('bg-pinkpop', state.voiceShutterOn);
    $('#btn-voice-shutter').classList.toggle('text-white', state.voiceShutterOn);
    if (state.voiceShutterOn) {
      recognition = new SR();
      recognition.lang = 'vi-VN';
      recognition.continuous = true;
      recognition.interimResults = false;
      recognition.onresult = (event) => {
        const transcript = event.results[event.results.length - 1][0].transcript.toLowerCase();
        if (transcript.includes('chụp') || transcript.includes('cheese') || transcript.includes('cười') || transcript.includes('ok')) {
          if (state.view === 'booth' && !state.isShooting) {
            showToast('Đã nghe lệnh chụp!', 'success');
            shootSingle();
          }
        }
      };
      recognition.onend = () => {
        if (state.voiceShutterOn && state.view === 'booth') {
          try { recognition.start(); } catch {}
        }
      };
      try {
        recognition.start();
        showToast('Đã bật! Hô "Chụp" hoặc "Cheese" để chụp ảnh.', 'success');
      } catch {
        state.voiceShutterOn = false;
      }
    } else if (recognition) {
      try { recognition.stop(); } catch {}
      showToast('Đã tắt chụp bằng giọng nói.', 'info');
    }
  });

  // 5. Ghost Duet Mode (Remote Split-Frame Photo + VN & Korea Idol Picker)
  const vnIdols = ['Sơn Tùng M-TP', 'Jack - J97', 'HIEUTHUHAI', 'MONO', 'Quang Hùng MasterD', 'Rhyder', 'Dương Domic', 'tlinh', 'Phương Ly', 'Negav'];
  const krIdols = ['Jungkook (BTS)', 'V (BTS)', 'Jennie (BLACKPINK)', 'Lisa (BLACKPINK)', 'Jisoo (BLACKPINK)', 'Rosé (BLACKPINK)', 'Wonyoung (IVE)', 'Karina (aespa)', 'Cha Eun-woo', 'Faker (T1)'];

  const renderIdolList = (elId, list) => {
    const el = $(elId);
    if (!el) return;
    el.innerHTML = list.map((name) => `
      <button data-idol-name="${escapeHtml(name)}" class="px-3 py-1.5 rounded-full bg-white border-2 border-ink/20 hover:border-pinkdeep hover:bg-pinkpop/10 text-xs font-display font-bold cursor-pointer transition-all">${escapeHtml(name)}</button>
    `).join('');
  };
  renderIdolList('#idol-vn-list', vnIdols);
  renderIdolList('#idol-kr-list', krIdols);

  $('#btn-duet-label')?.addEventListener('click', () => {
    $('#duet-modal')?.classList.remove('hidden');
  });
  $('#btn-close-duet-modal')?.addEventListener('click', () => {
    $('#duet-modal')?.classList.add('hidden');
  });
  $('#btn-duet-pick-file')?.addEventListener('click', () => {
    $('#input-duet-photo')?.click();
  });

  // Helper: Generate an instant built-in Aesthetic Idol Photocard Standee (ready to shoot in 1 click!)
  const generateIdolStandeeDataUrl = (idolName, isKr) => {
    const c = document.createElement('canvas');
    c.width = 480;
    c.height = 640;
    const ctx = c.getContext('2d');
    const g = ctx.createLinearGradient(0, 0, 480, 640);
    if (isKr) {
      g.addColorStop(0, '#FFD6EC');
      g.addColorStop(0.5, '#E4D4FF');
      g.addColorStop(1, '#D4F1FF');
    } else {
      g.addColorStop(0, '#FFF0F6');
      g.addColorStop(0.5, '#FFE58F');
      g.addColorStop(1, '#FFD6E7');
    }
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 480, 640);

    // Subtle studio spotlight
    const spot = ctx.createRadialGradient(240, 260, 40, 240, 260, 260);
    spot.addColorStop(0, 'rgba(255,255,255,0.75)');
    spot.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = spot;
    ctx.fillRect(0, 0, 480, 640);

    // Stylized Idol Silhouette + Heart Pose Badge
    ctx.fillStyle = '#2D1E3E';
    ctx.globalAlpha = 0.85;
    ctx.beginPath(); ctx.arc(240, 215, 76, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(240, 445, 138, 155, 0, Math.PI, Math.PI * 2); ctx.fill();
    ctx.fillRect(102, 445, 276, 195);
    ctx.globalAlpha = 1;

    // VIP Photocard Label
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(36, 480, 408, 96);
    ctx.strokeStyle = '#2D1E3E';
    ctx.lineWidth = 4;
    ctx.strokeRect(36, 480, 408, 96);

    ctx.fillStyle = '#FF5C98';
    ctx.font = '700 18px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(isKr ? 'K-POP IDOL COLLAB' : 'V-POP IDOL COLLAB', 240, 512);

    ctx.fillStyle = '#2D1E3E';
    ctx.font = '700 30px "Fredoka", sans-serif';
    ctx.fillText(idolName.toUpperCase(), 240, 552);
    return c.toDataURL('image/png');
  };

  let pendingIdolKey = null;
  const applyDuetDataUrl = (dataUrl, label) => {
    const img = new Image();
    img.onload = () => {
      state.duetImageObj = img;
      const overlay = $('#duet-ghost-overlay');
      const clearBtn = $('#btn-clear-duet');
      if (overlay) {
        overlay.src = dataUrl;
        overlay.classList.remove('hidden');
      }
      if (clearBtn) clearBtn.classList.remove('hidden');
      $('#duet-modal')?.classList.add('hidden');
      $('#btn-duet-label')?.classList.add('bg-butter');
      showToast(`Đã bật Ghép đôi cùng ${label}! Đứng sang nửa phải để chụp ngay.`, 'success');
    };
    img.src = dataUrl;
  };

  const BUILTIN_IDOL_PHOTOS = {
    'Jack - J97': './assets/idols/jack-j97.jpg',
  };

  $('#duet-modal')?.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-idol-name]');
    if (!btn) return;
    const idol = btn.dataset.idolName;
    const isKr = krIdols.includes(idol);
    pendingIdolKey = `tan_pb_idol_${idol}`;
    state.signature = `WITH ${idol.toUpperCase()}`;
    const sigInput = $('#input-signature');
    if (sigInput) sigInput.value = state.signature;

    // Load saved fixed photo or built-in real Idol photo (with auto background removal), else standee
    let savedPhoto = null;
    try { savedPhoto = localStorage.getItem(pendingIdolKey); } catch {}
    if (savedPhoto) {
      applyDuetDataUrl(savedPhoto, idol);
    } else if (BUILTIN_IDOL_PHOTOS[idol]) {
      const cutoutUrl = window.__removeStickerBg
        ? await window.__removeStickerBg(BUILTIN_IDOL_PHOTOS[idol], 48)
        : BUILTIN_IDOL_PHOTOS[idol];
      applyDuetDataUrl(cutoutUrl, idol);
    } else {
      applyDuetDataUrl(generateIdolStandeeDataUrl(idol, isKr), idol);
    }
  });

  $('#input-duet-photo')?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const rawDataUrl = await new Promise((res) => {
      const r = new FileReader();
      r.onload = (ev) => res(ev.target.result);
      r.readAsDataURL(file);
    });
    // Automatically remove background so the Idol cutout blends right into your camera!
    const cutoutUrl = window.__removeStickerBg ? await window.__removeStickerBg(rawDataUrl, 54) : rawDataUrl;
    if (pendingIdolKey) {
      try { localStorage.setItem(pendingIdolKey, cutoutUrl); } catch {}
    }
    applyDuetDataUrl(cutoutUrl, 'Idol (đã tự tách nền)');
    e.target.value = '';
  });

  $('#btn-clear-duet')?.addEventListener('click', () => {
    state.duetImageObj = null;
    $('#duet-ghost-overlay')?.classList.add('hidden');
    $('#btn-clear-duet')?.classList.add('hidden');
    $('#btn-duet-label')?.classList.remove('bg-butter');
    showToast('Đã tắt chế độ Ghép đôi.', 'info');
  });

  // 6. Handwritten Signature Pad
  const sigCanvas = $('#signature-pad-canvas');
  if (sigCanvas) {
    const sctx = sigCanvas.getContext('2d');
    let sDrawing = false;
    const getSPos = (e) => {
      const r = sigCanvas.getBoundingClientRect();
      return {
        x: ((e.clientX - r.left) / r.width) * sigCanvas.width,
        y: ((e.clientY - r.top) / r.height) * sigCanvas.height,
      };
    };
    sigCanvas.addEventListener('pointerdown', (e) => {
      sDrawing = true;
      sigCanvas.setPointerCapture(e.pointerId);
      const { x, y } = getSPos(e);
      sctx.beginPath();
      sctx.moveTo(x, y);
    });
    sigCanvas.addEventListener('pointermove', (e) => {
      if (!sDrawing) return;
      const { x, y } = getSPos(e);
      sctx.strokeStyle = '#2D1E3E';
      sctx.lineWidth = 4.5;
      sctx.lineCap = 'round';
      sctx.lineJoin = 'round';
      sctx.lineTo(x, y);
      sctx.stroke();
    });
    const endSig = () => {
      if (!sDrawing) return;
      sDrawing = false;
      state.signatureDataUrl = sigCanvas.toDataURL('image/png');
      renderStudioCanvas();
    };
    sigCanvas.addEventListener('pointerup', endSig);
    sigCanvas.addEventListener('pointercancel', endSig);

    $('#btn-clear-sig-pad')?.addEventListener('click', () => {
      sctx.clearRect(0, 0, sigCanvas.width, sigCanvas.height);
      state.signatureDataUrl = null;
      renderStudioCanvas();
      showToast('Đã xóa chữ ký tay.', 'info');
    });
  }

  // 7. 3D Holographic K-Pop Photocard Tilt in Print Modal
  const holoCard = $('#holo-card-3d');
  const holoGlare = $('#holo-glare');
  if (holoCard && holoGlare) {
    const handleTilt = (clientX, clientY) => {
      const rect = holoCard.getBoundingClientRect();
      const px = (clientX - rect.left) / rect.width;
      const py = (clientY - rect.top) / rect.height;
      const rotY = (px - 0.5) * 24;
      const rotX = (0.5 - py) * 20;
      holoCard.style.transform = `rotateX(${rotX.toFixed(1)}deg) rotateY(${rotY.toFixed(1)}deg) scale(1.02)`;
      holoGlare.style.opacity = '0.75';
      holoGlare.style.background = `radial-gradient(circle at ${Math.round(px * 100)}% ${Math.round(py * 100)}%, rgba(255,255,255,0.85) 0%, rgba(255,133,179,0.45) 35%, rgba(140,224,255,0.45) 65%, transparent 100%)`;
    };
    holoCard.addEventListener('pointermove', (e) => handleTilt(e.clientX, e.clientY));
    holoCard.addEventListener('pointerleave', () => {
      holoCard.style.transform = 'rotateX(0deg) rotateY(0deg) scale(1)';
      holoGlare.style.opacity = '0';
    });
  }

  // 8. Artistic Slot Shape Switcher
  $('#slot-shape-list')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-slot-shape]');
    if (!btn) return;
    state.slotShape = btn.dataset.slotShape;
    $$('.slot-shape-btn').forEach((b) => {
      b.className = `slot-shape-btn py-2 px-2 rounded-xl border-2 text-xs font-display font-bold cursor-pointer ${
        b.dataset.slotShape === state.slotShape ? 'ring-selected bg-pinkpop/10' : 'bg-white border-ink/15'
      }`;
    });
    sound.playPop();
    renderStudioCanvas();
  });

  // 9. One-Tap Mobile Web Share API
  $('#btn-share-photo')?.addEventListener('click', async () => {
    if (!state.lastExportDataUrl) return;
    try {
      const res = await fetch(state.lastExportDataUrl);
      const blob = await res.blob();
      const file = new File([blob], `TanPhotobooth-${Date.now()}.png`, { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          title: 'Tấn Photobooth',
          text: 'Ảnh chụp lấy liền từ Tấn Photobooth!',
          files: [file],
        });
        showToast('Đã mở bảng chia sẻ!', 'success');
      } else {
        const a = document.createElement('a');
        a.href = state.lastExportDataUrl;
        a.download = `TanPhotobooth-${Date.now()}.png`;
        a.click();
        showToast('Thiết bị chưa hỗ trợ chia sẻ trực tiếp — đã tải ảnh về máy!', 'info');
      }
    } catch {
      // User cancelled share sheet
    }
  });

  // 10. My Memories Local Gallery Modal
  const renderGallery = () => {
    const grid = $('#gallery-grid');
    if (!grid) return;
    let items = [];
    try { items = JSON.parse(localStorage.getItem('tan_pb_gallery') || '[]'); } catch {}
    if (!items.length) {
      grid.innerHTML = `<div class="col-span-full text-center py-10 text-sm text-ink/55">Chưa có ảnh nào trong Album. Hãy chụp và xuất ảnh đầu tiên nhé!</div>`;
      return;
    }
    grid.innerHTML = items.map((item, idx) => `
      <div class="bg-white rounded-2xl border-2 border-ink/15 p-2 flex flex-col gap-2">
        <img src="${item.src}" class="w-full h-44 object-contain rounded-xl bg-cream" />
        <div class="flex items-center justify-between text-[11px] text-ink/60 px-1">
          <span>${item.date}</span>
          <div class="flex items-center gap-2">
            <a href="${item.src}" download="TanPhotobooth-${idx + 1}.jpg" class="font-bold text-pinkdeep hover:underline">Tải</a>
            <button data-del-gallery="${idx}" class="font-bold text-red-500 hover:underline cursor-pointer">Xóa</button>
          </div>
        </div>
      </div>
    `).join('');
  };

  $('#btn-open-gallery')?.addEventListener('click', () => {
    renderGallery();
    $('#gallery-modal')?.classList.remove('hidden');
  });
  $('#btn-close-gallery')?.addEventListener('click', () => {
    $('#gallery-modal')?.classList.add('hidden');
  });
  $('#gallery-grid')?.addEventListener('click', (e) => {
    const del = e.target.closest('[data-del-gallery]');
    if (!del) return;
    let items = [];
    try { items = JSON.parse(localStorage.getItem('tan_pb_gallery') || '[]'); } catch {}
    items.splice(Number(del.dataset.delGallery), 1);
    try { localStorage.setItem('tan_pb_gallery', JSON.stringify(items)); } catch {}
    renderGallery();
  });

  // 11. Beauty Recipe Presets (Xingtu / iPhone / Lightroom) & TikTok Live Camera Effects
  $$('.beauty-preset-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.beautyPreset = btn.dataset.beautyPreset;
      $$('.beauty-preset-btn').forEach((b) => {
        const active = b.dataset.beautyPreset === state.beautyPreset;
        b.className = `beauty-preset-btn shrink-0 px-3 py-1 rounded-full border-2 text-xs font-display font-bold cursor-pointer ${
          active ? 'border-ink bg-pinkpop text-white' : 'border-ink/20 bg-white text-ink'
        }`;
      });
      if (state.beautyPreset === 'iphone') {
        state.skinSmooth = 80;
        state.skinWhiten = 30;
        state.brightness = 110;
      } else if (state.beautyPreset === 'lightroom') {
        state.skinSmooth = 65;
        state.skinWhiten = 25;
        state.brightness = 107;
      } else {
        state.skinSmooth = 100;
        state.skinWhiten = 45;
        state.brightness = 105;
      }
      if ($('#skin-smooth-slider')) $('#skin-smooth-slider').value = state.skinSmooth;
      if ($('#skin-smooth-val')) $('#skin-smooth-val').textContent = `${state.skinSmooth}%`;
      if ($('#skin-whiten-slider')) $('#skin-whiten-slider').value = state.skinWhiten;
      if ($('#skin-whiten-val')) $('#skin-whiten-val').textContent = `${state.skinWhiten}%`;
      if ($('#brightness-slider')) $('#brightness-slider').value = state.brightness;
      applyCameraFilter();
      sound.playPop();
      showToast(`Đã áp dụng công thức da: ${btn.textContent}`, 'success');
    });
  });

  $$('.cam-fx-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.cameraFx = btn.dataset.camFx;
      $$('.cam-fx-btn').forEach((b) => {
        const active = b.dataset.camFx === state.cameraFx;
        b.className = `cam-fx-btn shrink-0 px-3 py-1 rounded-full border-2 text-xs font-display font-bold cursor-pointer ${
          active ? 'border-ink bg-pinkpop text-white' : 'border-ink/20 bg-white text-ink'
        }`;
      });
      sound.playPop();
    });
  });

  const fxCanvas = $('#camera-fx-canvas');
  if (fxCanvas) {
    fxCanvas.width = 640;
    fxCanvas.height = 480;
    const fctx = fxCanvas.getContext('2d');
    const particles = Array.from({ length: 26 }, () => ({
      x: Math.random() * 640,
      y: Math.random() * 480,
      r: 3 + Math.random() * 7,
      vy: 0.4 + Math.random() * 1.1,
      vx: (Math.random() - 0.5) * 0.6,
      phase: Math.random() * Math.PI * 2,
    }));

    const drawFxFrame = () => {
      fctx.clearRect(0, 0, 640, 480);
      if (state.view === 'booth' && state.cameraFx && state.cameraFx !== 'none') {
        if (state.cameraFx === 'prism') {
          const g = fctx.createLinearGradient(0, 0, 640, 480);
          g.addColorStop(0, 'rgba(255, 133, 179, 0.22)');
          g.addColorStop(0.35, 'rgba(255, 229, 143, 0.14)');
          g.addColorStop(0.7, 'rgba(140, 224, 255, 0.22)');
          g.addColorStop(1, 'rgba(199, 166, 255, 0.24)');
          fctx.fillStyle = g;
          fctx.fillRect(0, 0, 640, 480);
        } else {
          for (const p of particles) {
            p.phase += 0.05;
            if (state.cameraFx === 'hearts') {
              p.y -= p.vy;
              if (p.y < -20) { p.y = 500; p.x = Math.random() * 640; }
              fctx.save();
              fctx.translate(p.x + Math.sin(p.phase) * 8, p.y);
              fctx.fillStyle = 'rgba(255, 111, 168, 0.72)';
              const s = p.r * 1.3;
              fctx.beginPath();
              fctx.moveTo(0, s * 0.3);
              fctx.bezierCurveTo(-s, -s * 0.5, -s * 1.2, s * 0.6, 0, s * 1.2);
              fctx.bezierCurveTo(s * 1.2, s * 0.6, s, -s * 0.5, 0, s * 0.3);
              fctx.fill();
              fctx.restore();
            } else if (state.cameraFx === 'snow') {
              p.y += p.vy;
              p.x += Math.sin(p.phase) * 0.5;
              if (p.y > 500) { p.y = -10; p.x = Math.random() * 640; }
              fctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
              fctx.beginPath();
              fctx.arc(p.x, p.y, p.r * 0.65, 0, Math.PI * 2);
              fctx.fill();
            } else if (state.cameraFx === 'sparkle') {
              const alpha = 0.35 + 0.65 * Math.abs(Math.sin(p.phase));
              fctx.save();
              fctx.translate(p.x, p.y);
              fctx.fillStyle = `rgba(255, 255, 255, ${alpha.toFixed(2)})`;
              const s = p.r * 1.1;
              fctx.beginPath();
              fctx.moveTo(0, -s); fctx.quadraticCurveTo(0, 0, s, 0);
              fctx.quadraticCurveTo(0, 0, 0, s); fctx.quadraticCurveTo(0, 0, -s, 0);
              fctx.quadraticCurveTo(0, 0, 0, -s);
              fctx.fill();
              fctx.restore();
            }
          }
        }
      }
      requestAnimationFrame(drawFxFrame);
    };
    requestAnimationFrame(drawFxFrame);
  }

  // 12. Portrait Room Blur Toggle
  $('#btn-room-blur')?.addEventListener('click', () => {
    state.roomBlurOn = !state.roomBlurOn;
    $('#room-blur-overlay')?.classList.toggle('hidden', !state.roomBlurOn);
    $('#btn-room-blur')?.classList.toggle('bg-butter', state.roomBlurOn);
    sound.playPop();
    showToast(state.roomBlurOn ? 'Đã bật làm mờ phông nền phòng.' : 'Đã tắt làm mờ phông nền.', 'info');
  });

  // 13. Random Group/Couple Challenge Cards
  const challenges = [
    'Cả nhóm cùng tạo 1 trái tim lớn!',
    'Tất cả cùng làm mặt xấu trong 3 giây!',
    'Người bên trái dựa vai người bên phải!',
    'Nhìn sang người bên cạnh và cười thật tươi!',
    'Tạo dáng kiểu bìa tạp chí cực sang chảnh!',
    'Cùng giơ tay chữ V che 1 mắt!',
    'Giả vờ đang bất ngờ trước camera!',
    'Chống cằm dễ thương nhìn thẳng ống kính!',
  ];
  const pickNextChallenge = () => {
    const el = $('#challenge-card-text');
    if (el) {
      el.textContent = `Thử thách: ${challenges[Math.floor(Math.random() * challenges.length)]}`;
    }
  };
  $('#btn-challenge-mode')?.addEventListener('click', () => {
    state.challengeModeOn = !state.challengeModeOn;
    $('#challenge-card-overlay')?.classList.toggle('hidden', !state.challengeModeOn);
    $('#btn-challenge-mode')?.classList.toggle('bg-butter', state.challengeModeOn);
    if (state.challengeModeOn) pickNextChallenge();
    sound.playPop();
  });
  $('#btn-next-challenge')?.addEventListener('click', () => {
    pickNextChallenge();
    sound.playPop();
  });

  // 14. Y2K Text Bubble / Caption Sticker Creator
  $('#btn-add-text-bubble')?.addEventListener('click', () => {
    const input = $('#input-text-bubble');
    const style = $('#select-bubble-style')?.value || 'pink';
    const text = (input?.value || '').trim();
    if (!text) {
      showToast('Hãy nhập nội dung chữ trước khi thêm!', 'info');
      return;
    }
    const palette = {
      pink: { bg: '#FF85B3', text: '#FFFFFF', border: '#2D1E3E' },
      white: { bg: '#FFFFFF', text: '#2D1E3E', border: '#2D1E3E' },
      butter: { bg: '#FFE58F', text: '#2D1E3E', border: '#2D1E3E' },
      lavender: { bg: '#C7A6FF', text: '#FFFFFF', border: '#2D1E3E' },
    }[style] || { bg: '#FF85B3', text: '#FFFFFF', border: '#2D1E3E' };

    const tc = document.createElement('canvas');
    const tctx = tc.getContext('2d');
    tctx.font = '700 44px "Fredoka", sans-serif';
    const tw = Math.ceil(tctx.measureText(text).width);
    tc.width = tw + 76;
    tc.height = 104;
    tctx.font = '700 44px "Fredoka", sans-serif';
    tctx.textAlign = 'center';
    tctx.textBaseline = 'middle';

    // Pill shadow + fill + border
    const r = 42;
    const drawPill = (ox, oy) => {
      tctx.beginPath();
      tctx.roundRect(10 + ox, 10 + oy, tc.width - 24, tc.height - 24, r);
      tctx.closePath();
    };
    drawPill(5, 5);
    tctx.fillStyle = palette.border;
    tctx.fill();

    drawPill(0, 0);
    tctx.fillStyle = palette.bg;
    tctx.fill();
    tctx.lineWidth = 5;
    tctx.strokeStyle = palette.border;
    tctx.stroke();

    tctx.fillStyle = palette.text;
    tctx.fillText(text, (tc.width - 4) / 2, (tc.height - 4) / 2 + 2);

    const id = `txt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    state.stickers.push({
      id,
      imgSrc: tc.toDataURL('image/png'),
      xPct: 0.5,
      yPct: 0.35 + Math.random() * 0.25,
      size: 46,
      rotation: -4 + Math.random() * 8,
    });
    state.selectedStickerId = id;
    renderStickerLayer();
    if (input) input.value = '';
    sound.playPop();
    showToast('Đã thêm nhãn dán chữ lên ảnh!', 'success');
  });
}

function saveToLocalGallery(exportCanvas) {
  try {
    const thumb = document.createElement('canvas');
    const maxW = 540;
    const scale = Math.min(1, maxW / exportCanvas.width);
    thumb.width = Math.round(exportCanvas.width * scale);
    thumb.height = Math.round(exportCanvas.height * scale);
    thumb.getContext('2d').drawImage(exportCanvas, 0, 0, thumb.width, thumb.height);
    const src = thumb.toDataURL('image/jpeg', 0.82);
    let items = [];
    try { items = JSON.parse(localStorage.getItem('tan_pb_gallery') || '[]'); } catch {}
    const now = new Date();
    const date = `${String(now.getDate()).padStart(2, '0')}/${String(now.getMonth() + 1).padStart(2, '0')}/${now.getFullYear()}`;
    items.unshift({ src, date });
    if (items.length > 10) items = items.slice(0, 10);
    localStorage.setItem('tan_pb_gallery', JSON.stringify(items));
  } catch {
    // Ignore storage quota errors
  }
}

init();
