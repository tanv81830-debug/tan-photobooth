// 28 Authentic Photobooth Editorial, Handwritten Calligraphy, Film HUD & Stamp Stickers (ZERO Emojis!)
function svgUrl(svg) {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg.trim())}`;
}

const makeScript = (text, color = '#FFFFFF', stroke = '#1E1628') =>
  svgUrl(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 260 80">
    <text x="130" y="54" text-anchor="middle" font-family="Caveat, cursive" font-weight="700" font-size="44" fill="${color}" stroke="${stroke}" stroke-width="4" paint-order="stroke">${text}</text>
  </svg>`);

const makeFilmHud = (text, color = '#FFB703', bg = 'rgba(20,20,22,0.78)') =>
  svgUrl(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 58">
    <rect x="4" y="4" width="212" height="50" rx="6" fill="${bg}" stroke="${color}" stroke-width="2.5"/>
    <text x="110" y="36" text-anchor="middle" font-family="monospace" font-weight="700" font-size="21" letter-spacing="2" fill="${color}">${text}</text>
  </svg>`);

const makeRoundStamp = (top, mid, color = '#C1121F') =>
  svgUrl(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 150 150">
    <circle cx="75" cy="75" r="66" fill="none" stroke="${color}" stroke-width="4" stroke-dasharray="6 4"/>
    <circle cx="75" cy="75" r="56" fill="none" stroke="${color}" stroke-width="2"/>
    <text x="75" y="56" text-anchor="middle" font-family="Plus Jakarta Sans, sans-serif" font-weight="800" font-size="14" letter-spacing="2" fill="${color}">${top}</text>
    <line x1="28" y1="68" x2="122" y2="68" stroke="${color}" stroke-width="2"/>
    <text x="75" y="92" text-anchor="middle" font-family="monospace" font-weight="700" font-size="18" fill="${color}">${mid}</text>
  </svg>`);

const makeLabel = (text, bg, fg, border = fg) =>
  svgUrl(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 230 60">
    <rect x="4" y="4" width="222" height="52" rx="4" fill="${bg}" stroke="${border}" stroke-width="3"/>
    <text x="115" y="37" text-anchor="middle" font-family="Plus Jakarta Sans, sans-serif" font-weight="800" font-size="20" letter-spacing="2.5" fill="${fg}">${text}</text>
  </svg>`);

export const STICKER_CATEGORIES = [
  { id: 'all', name: 'Tất cả (40)' },
  { id: 'face', name: 'Dán Lên Mặt' },
  { id: 'script', name: 'Chữ Viết Tay' },
  { id: 'film', name: 'Tem Máy Phim' },
  { id: 'stamp', name: 'Con Dấu & Nhãn PTB' },
];

export const SVG_STICKERS = [
  // === STICKER DÁN LÊN MẶT TỰ NHIÊN (12) ===
  { id: 'fc-01', name: 'Má Hồng Tán Mịn', category: 'face', src: svgUrl(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 70"><defs><radialGradient id="b1"><stop offset="0%" stop-color="#FF7AA8" stop-opacity="0.62"/><stop offset="100%" stop-color="#FF7AA8" stop-opacity="0"/></radialGradient></defs><ellipse cx="48" cy="35" rx="44" ry="24" fill="url(#b1)"/><ellipse cx="192" cy="35" rx="44" ry="24" fill="url(#b1)"/></svg>`) },
  { id: 'fc-02', name: 'Má Cam Đào', category: 'face', src: svgUrl(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 70"><defs><radialGradient id="b2"><stop offset="0%" stop-color="#FF9671" stop-opacity="0.6"/><stop offset="100%" stop-color="#FF9671" stop-opacity="0"/></radialGradient></defs><ellipse cx="48" cy="35" rx="44" ry="24" fill="url(#b2)"/><ellipse cx="192" cy="35" rx="44" ry="24" fill="url(#b2)"/></svg>`) },
  { id: 'fc-03', name: 'Tàn Nhang Tự Nhiên', category: 'face', src: svgUrl(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 60"><g fill="#8D5B4C" opacity="0.72"><circle cx="32" cy="28" r="2.2"/><circle cx="46" cy="22" r="1.8"/><circle cx="58" cy="34" r="2.4"/><circle cx="72" cy="26" r="1.6"/><circle cx="108" cy="24" r="1.8"/><circle cx="122" cy="30" r="2"/><circle cx="134" cy="23" r="1.6"/><circle cx="168" cy="26" r="1.8"/><circle cx="182" cy="34" r="2.4"/><circle cx="196" cy="22" r="1.8"/><circle cx="208" cy="30" r="2.2"/></g></svg>`) },
  { id: 'fc-04', name: 'Đá Ngọc Trai Dưới Mắt', category: 'face', src: svgUrl(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 60"><g fill="#FFFDF9" stroke="#CBD5E1" stroke-width="1.5"><circle cx="28" cy="30" r="6"/><circle cx="46" cy="36" r="4"/><circle cx="62" cy="32" r="3"/><circle cx="212" cy="30" r="6"/><circle cx="194" cy="36" r="4"/><circle cx="178" cy="32" r="3"/></g></svg>`) },
  { id: 'fc-05', name: 'Đá Đính Mắt Lấp Lánh', category: 'face', src: svgUrl(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 60"><g fill="#FFFFFF" stroke="#93C5FD" stroke-width="1.2"><path d="M36 14 Q38 28 52 30 Q38 32 36 46 Q34 32 20 30 Q34 28 36 14 Z"/><path d="M204 14 Q206 28 220 30 Q206 32 204 46 Q202 32 188 30 Q202 28 204 14 Z"/><circle cx="62" cy="36" r="3"/><circle cx="178" cy="36" r="3"/></g></svg>`) },
  { id: 'fc-06', name: 'Tim Nhỏ Dưới Mắt', category: 'face', src: svgUrl(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 60"><path d="M40 42 C40 42 26 32 26 24 C26 19 31 16 36 19 C38 20 39 22 40 24 C41 22 42 20 44 19 C49 16 54 19 54 24 C54 32 40 42 40 42 Z" fill="#FF4D79"/><path d="M180 42 C180 42 166 32 166 24 C166 19 171 16 176 19 C178 20 179 22 180 24 C181 22 182 20 184 19 C189 16 194 19 194 24 C194 32 180 42 180 42 Z" fill="#FF4D79"/></svg>`) },
  { id: 'fc-07', name: 'Băng Cá Nhân Sống Mũi', category: 'face', src: svgUrl(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 56"><rect x="10" y="10" width="140" height="36" rx="18" fill="#F8E1D4" stroke="#C9A28E" stroke-width="2.5"/><rect x="54" y="11" width="52" height="34" fill="#FFF9F5" stroke="#DFC3B4" stroke-width="1.5"/><circle cx="30" cy="22" r="2" fill="#C9A28E"/><circle cx="38" cy="32" r="2" fill="#C9A28E"/><circle cx="130" cy="22" r="2" fill="#C9A28E"/><circle cx="122" cy="32" r="2" fill="#C9A28E"/></svg>`) },
  { id: 'fc-08', name: 'Râu Mèo Nét Mảnh', category: 'face', src: svgUrl(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 60"><path d="M18 18 L76 26 M14 34 L76 34 M22 50 L76 42 M222 18 L164 26 M226 34 L164 34 M218 50 L164 42" stroke="#1E1628" stroke-width="2.8" stroke-linecap="round"/></svg>`) },
  { id: 'fc-09', name: 'Kính Gọng Mảnh Hàn', category: 'face', src: svgUrl(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 90"><circle cx="64" cy="45" r="34" fill="rgba(255,255,255,0.12)" stroke="#27272A" stroke-width="3.2"/><circle cx="176" cy="45" r="34" fill="rgba(255,255,255,0.12)" stroke="#27272A" stroke-width="3.2"/><path d="M98 42 Q120 34 142 42" fill="none" stroke="#27272A" stroke-width="3.2"/></svg>`) },
  { id: 'fc-10', name: 'Kính Râm Y2K Đen', category: 'face', src: svgUrl(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 84"><rect x="14" y="18" width="92" height="44" rx="20" fill="#18181B" fill-opacity="0.9" stroke="#E4E4E7" stroke-width="3"/><rect x="134" y="18" width="92" height="44" rx="20" fill="#18181B" fill-opacity="0.9" stroke="#E4E4E7" stroke-width="3"/><path d="M106 36 Q120 28 134 36" fill="none" stroke="#E4E4E7" stroke-width="4"/></svg>`) },
  { id: 'fc-11', name: 'Nơ Ruy Băng Cài Tóc', category: 'face', src: svgUrl(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 180 120"><path d="M84 56 C52 18, 16 24, 22 56 C28 80, 62 74, 84 62 Z" fill="#FBCFE8" stroke="#9D174D" stroke-width="3"/><path d="M96 56 C128 18, 164 24, 158 56 C152 80, 118 74, 96 62 Z" fill="#FBCFE8" stroke="#9D174D" stroke-width="3"/><path d="M86 64 L56 110 M94 64 L124 110" stroke="#F472B6" stroke-width="10" stroke-linecap="round"/><circle cx="90" cy="58" r="10" fill="#F472B6" stroke="#9D174D" stroke-width="3"/></svg>`) },
  { id: 'fc-12', name: 'Kẹp Tóc Tối Giản', category: 'face', src: svgUrl(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 44"><rect x="8" y="10" width="144" height="24" rx="12" fill="#FFFDF8" stroke="#1E1628" stroke-width="2.5"/><circle cx="32" cy="22" r="5" fill="#F472B6"/><circle cx="128" cy="22" r="5" fill="#F472B6"/></svg>`) },
  // === CHỮ VIẾT TAY NGHỆ THUẬT (CALLIGRAPHY) ===
  { id: 'ed-01', name: 'forever young', category: 'script', src: makeScript('forever young', '#FFFFFF', '#18181B') },
  { id: 'ed-02', name: 'with you', category: 'script', src: makeScript('with you', '#FFE4EC', '#881337') },
  { id: 'ed-03', name: 'my favorite', category: 'script', src: makeScript('my favorite', '#FFFFFF', '#2B4C7E') },
  { id: 'ed-04', name: 'best day ever', category: 'script', src: makeScript('best day ever', '#FEF08A', '#18181B') },
  { id: 'ed-05', name: 'you & me', category: 'script', src: makeScript('you & me', '#FFFFFF', '#BE123C') },
  { id: 'ed-06', name: 'memories', category: 'script', src: makeScript('memories', '#FAF7F2', '#4A3423') },
  { id: 'ed-07', name: 'seoul 2026', category: 'script', src: makeScript('seoul 2026', '#E0F2FE', '#1E3A8A') },
  { id: 'ed-08', name: 'good vibes', category: 'script', src: makeScript('good vibes', '#D1FAE5', '#064E3B') },
  { id: 'ed-09', name: 'love more', category: 'script', src: makeScript('love more', '#FBCFE8', '#831843') },
  { id: 'ed-10', name: 'stay true', category: 'script', src: makeScript('stay true', '#FFFFFF', '#111111') },

  // === TEM MÁY ẢNH PHIM & CAMCORDER HUD ===
  { id: 'ed-11', name: '● REC 00:04', category: 'film', src: makeFilmHud('● REC 00:04', '#FF4D6D') },
  { id: 'ed-12', name: 'KODAK 400', category: 'film', src: makeFilmHud('KODAK 400', '#FFB703') },
  { id: 'ed-13', name: 'FUJI 400H', category: 'film', src: makeFilmHud('FUJI 400H', '#86EFAC') },
  { id: 'ed-14', name: '35MM FILM', category: 'film', src: makeFilmHud('35MM FILM', '#FFFFFF') },
  { id: 'ed-15', name: 'ISO 800T', category: 'film', src: makeFilmHud('ISO 800T', '#7DD3FC') },
  { id: 'ed-16', name: 'EXP 24A', category: 'film', src: makeFilmHud('EXP 24A', '#FDE047') },
  { id: 'ed-17', name: 'DATE 26.12.08', category: 'film', src: makeFilmHud('26.12.08', '#FB923C') },
  { id: 'ed-18', name: 'FOCUS [ + ]', category: 'film', src: makeFilmHud('FOCUS [ + ]', '#FFFFFF', 'rgba(0,0,0,0.45)') },

  // === CON DẤU & NHÃN TIỆM PHOTOBOOTH ===
  { id: 'ed-19', name: 'Con Dấu SEOUL', category: 'stamp', src: makeRoundStamp('SEOUL STUDIO', '2026', '#C1121F') },
  { id: 'ed-20', name: 'Con Dấu APPROVED', category: 'stamp', src: makeRoundStamp('TẤN BOOTH', 'VIP', '#1D4ED8') },
  { id: 'ed-21', name: 'Con Dấu LOVE', category: 'stamp', src: makeRoundStamp('WITH LOVE', '100%', '#BE185D') },
  { id: 'ed-22', name: 'Nhãn PHOTOISM', category: 'stamp', src: makeLabel('PHOTOISM', '#141416', '#FFFFFF') },
  { id: 'ed-23', name: 'Nhãn HARU FILM', category: 'stamp', src: makeLabel('HARU FILM', '#DCEEFF', '#23426B') },
  { id: 'ed-24', name: 'Nhãn LIFE4CUTS', category: 'stamp', src: makeLabel('인생네컷', '#FFFFFF', '#18181B') },
  { id: 'ed-25', name: "Nhãn DON'T LXXK UP", category: 'stamp', src: makeLabel("DON'T LXXK UP", '#E84A27', '#FFFFFF') },
  { id: 'ed-26', name: 'Nhãn VIP PASS', category: 'stamp', src: makeLabel('VIP PASS', '#18181B', '#FDE047') },
  { id: 'ed-27', name: 'Nhãn LIMITED', category: 'stamp', src: makeLabel('LIMITED ED.', '#FAF7F2', '#18181B') },
  { id: 'ed-28', name: 'Tem Mã Vạch', category: 'stamp', src: svgUrl(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 180 68"><rect x="3" y="3" width="174" height="62" rx="4" fill="#FFFFFF" stroke="#18181B" stroke-width="2.5"/><g fill="#18181B"><rect x="16" y="12" width="4" height="36"/><rect x="24" y="12" width="2" height="36"/><rect x="30" y="12" width="7" height="36"/><rect x="42" y="12" width="3" height="36"/><rect x="50" y="12" width="6" height="36"/><rect x="62" y="12" width="2" height="36"/><rect x="70" y="12" width="8" height="36"/><rect x="84" y="12" width="3" height="36"/><rect x="92" y="12" width="5" height="36"/><rect x="104" y="12" width="7" height="36"/><rect x="116" y="12" width="2" height="36"/><rect x="124" y="12" width="6" height="36"/><rect x="136" y="12" width="4" height="36"/><rect x="146" y="12" width="8" height="36"/></g></svg>`) },
];
