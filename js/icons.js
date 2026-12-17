// 画面のアイコン（線の SVG、文字色に合わせる）と、素材・品物の絵（色付きの SVG）
'use strict';

const ICON_PATHS = {
    coin: '', // 色付きで別に描く
    basket: '<path d="M4 10h16l-1.6 9a2 2 0 0 1-2 1.7H7.6a2 2 0 0 1-2-1.7z"/><path d="M8 10a4 4 0 0 1 8 0"/><path d="M9 14v3M12 14v3M15 14v3"/>',
    wheel: '<circle cx="12" cy="10" r="7"/><circle cx="12" cy="10" r="1.5"/><path d="M12 3v14M5 10h14M7 5l10 10M17 5L7 15"/><path d="M8 21l4-4 4 4"/>',
    pot: '<path d="M5 9h14l-1.5 9.5a2 2 0 0 1-2 1.5h-7a2 2 0 0 1-2-1.5z"/><path d="M3 9h18"/><path d="M12 2.5c1.6 2 2.3 3.2 2.3 4.2a2.3 2.3 0 0 1-4.6 0c0-1 .7-2.2 2.3-4.2z"/>',
    loom: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M7 3v18M10 3v18M13 3v18M16 3v18"/><path d="M3 12h18"/>',
    needles: '<circle cx="12" cy="15" r="5.5"/><path d="M8.5 12.5c2 1.5 5 1.5 7 0M7.5 16c2.5 1.6 6.5 1.6 9 0"/><path d="M4 3l10 10M20 3L10 13"/>',
    scissors: '<circle cx="6" cy="18" r="3"/><circle cx="18" cy="18" r="3"/><path d="M8 16L19 3M16 16L5 3"/>',
    bag: '<path d="M6 8h12l1 12H5z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>',
    scroll: '<path d="M7 3h11a2 2 0 0 1 2 2v1H9"/><path d="M9 6v13a2 2 0 0 1-4 0v-2h3"/><path d="M9 19h9a2 2 0 0 0 2-2V6"/><path d="M12 10h5M12 14h5"/>',
    hammer: '<path d="M14 4l6 6-3 3-6-6z"/><path d="M11 7l-8 8 3 3 8-8"/>',
    book: '<path d="M4 4h6a2 2 0 0 1 2 2v14a2 2 0 0 0-2-2H4z"/><path d="M20 4h-6a2 2 0 0 0-2 2v14a2 2 0 0 1 2-2h6z"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1"/>',
    stop: '<rect x="6" y="6" width="12" height="12" rx="2"/>',
    play: '<path d="M7 4l13 8-13 8z"/>',
    check: '<path d="M4 12l5 5L20 6"/>',
    close: '<path d="M6 6l12 12M18 6L6 18"/>',
    cloud: '<path d="M7 18a4.5 4.5 0 0 1-.6-9A6 6 0 0 1 18 9.5a4.3 4.3 0 0 1-.5 8.5z"/>',
    cloudOff: '<path d="M7 18a4.5 4.5 0 0 1-.6-9A6 6 0 0 1 18 9.5a4.3 4.3 0 0 1-.5 8.5z"/><path d="M3 3l18 18"/>',
    refresh: '<path d="M20 11a8 8 0 0 0-14.5-4.5M4 4v4h4"/><path d="M4 13a8 8 0 0 0 14.5 4.5M20 20v-4h-4"/>',
    qr: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3M21 14v.01M14 21h7M17 17h4"/>',
    lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    star: '<path d="M12 3l2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 16.8l-5.4 2.9 1.1-6.1-4.5-4.2 6.1-.8z"/>',
    arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    map: '<path d="M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3z"/><path d="M9 3v15M15 6v15"/>',
    sparkle: '<path d="M12 3v5M12 16v5M3 12h5M16 12h5M6 6l2.5 2.5M15.5 15.5L18 18M6 18l2.5-2.5M15.5 8.5L18 6"/>',
    copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>',
    download: '<path d="M12 4v11M7 10l5 5 5-5"/><path d="M4 19h16"/>',
    upload: '<path d="M12 15V4M7 9l5-5 5 5"/><path d="M4 19h16"/>',
    trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M5 19l1.5-1.5M17.5 6.5L19 5"/>',
    moon: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>',
    monitor: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>',
    house: '<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/><path d="M10 20v-6h4v6"/>',
    flag: '<path d="M5 21V4"/><path d="M5 4h12l-2 4 2 4H5"/>',
    calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/><path d="M8 15l2.5 2.5L16 13"/>',
    gift: '<rect x="3" y="8" width="18" height="5" rx="1"/><path d="M5 13v8h14v-8M12 8v13"/><path d="M12 8c-1.5-3-5-4-5-1.5S10 8 12 8zM12 8c1.5-3 5-4 5-1.5S14 8 12 8z"/>',
    lantern: '<path d="M12 2v3M9 5h6"/><path d="M8 8a4 4 0 0 1 8 0v8a4 4 0 0 1-8 0z"/><path d="M8 12h8M9 21h6"/>',
    hand: '<path d="M8 13V5.5a1.5 1.5 0 0 1 3 0V11M11 10V4.5a1.5 1.5 0 0 1 3 0V11M14 10.5V6a1.5 1.5 0 0 1 3 0v8a7 7 0 0 1-7 7h-.5a6 6 0 0 1-5-2.7L3 14.5a1.6 1.6 0 0 1 2.5-2L8 15"/>',
};

function icon(name, cls = '') {
    if (name === 'coin') return coinSvg(cls);
    return `<svg class="ic ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON_PATHS[name] || ''}</svg>`;
}

function coinSvg(cls = '') {
    return `<svg class="ic coin ${cls}" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9.5" fill="#f2c14e" stroke="#b9862a" stroke-width="1.6"/><circle cx="12" cy="12" r="6" fill="none" stroke="#d9a23a" stroke-width="1.4"/><path d="M9.5 10.5c0-1.4 1-2.2 2.5-2.2s2.5.8 2.5 2.2c0 2.2-5 1.8-5 4.2 0 .6.3 1 .9 1h4.1" fill="none" stroke="#9a6d1f" stroke-width="1.5" stroke-linecap="round"/></svg>`;
}

// ---------- 素材と品物の絵 ----------

// 色を明るく・暗くする
function shade(hex, amt) {
    const n = parseInt(hex.slice(1), 16);
    let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    const f = (c) => Math.max(0, Math.min(255, Math.round(amt < 0 ? c * (1 + amt) : c + (255 - c) * amt)));
    r = f(r); g = f(g); b = f(b);
    return '#' + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1);
}

const OUT = 'rgba(60,40,25,.45)'; // 輪郭
const ow = 'stroke="' + OUT + '" stroke-width="1.4" stroke-linejoin="round"';

// ふわふわの玉（円をいくつか重ねる）
function puff(cx, cy, r, c) {
    const d = shade(c, -0.12);
    const pts = [[-0.55, 0.15], [0.55, 0.15], [0, -0.45], [-0.3, 0.5], [0.3, 0.5]];
    const back = pts.map(([x, y]) => `<circle cx="${cx + x * r}" cy="${cy + y * r}" r="${r * 0.62}" fill="${c}" ${ow}/>`).join('');
    const front = pts.map(([x, y]) => `<circle cx="${cx + x * r}" cy="${cy + y * r}" r="${r * 0.62 - 0.8}" fill="${c}"/>`).join('');
    return back + front + `<circle cx="${cx - r * 0.25}" cy="${cy - r * 0.3}" r="${r * 0.22}" fill="#fff" opacity=".7"/><path d="M${cx - r * 0.5} ${cy + r * 0.55}q${r * 0.5} ${r * 0.3} ${r} 0" fill="none" stroke="${d}" stroke-width="1.2" opacity=".6"/>`;
}

const ART = {
    boll: (c) => `<path d="M24 44V32" stroke="#6d8b4e" stroke-width="2.4" stroke-linecap="round"/><path d="M14 30l10 6 10-6-4 7h-12z" fill="#8a6a45" ${ow}/>${puff(24, 22, 14, c)}`,
    berry: (c) => `<path d="M24 6c-4 4-10 5-14 4 3 3 9 4 14-1" fill="#6d9b52" ${ow}/><path d="M24 8v8" stroke="#5c7d45" stroke-width="2"/>`
        + [[17, 22], [31, 22], [24, 32], [15, 34], [33, 34]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="7" fill="${c}" ${ow}/><circle cx="${x - 2.5}" cy="${y - 2.5}" r="1.8" fill="#fff" opacity=".6"/>`).join(''),
    clock: (c) => `<path d="M24 44V24" stroke="#6d8b4e" stroke-width="2.2" stroke-linecap="round"/>`
        + Array.from({ length: 16 }, (_, i) => { const a = i / 16 * Math.PI * 2, x = 24 + Math.cos(a) * 15, y = 19 + Math.sin(a) * 15; return `<path d="M24 19L${x.toFixed(1)} ${y.toFixed(1)}" stroke="${shade(c, -0.25)}" stroke-width="1"/><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3.2" fill="${c}" stroke="${OUT}" stroke-width=".8"/>`; }).join('')
        + `<circle cx="24" cy="19" r="3.5" fill="#c9a86a" ${ow}/>`,
    flower: (c) => `<path d="M24 44V26" stroke="#6d8b4e" stroke-width="2.4" stroke-linecap="round"/><path d="M24 36c-6-1-9-5-9-8 4 0 8 3 9 8z" fill="#7aa35a" ${ow}/>`
        + Array.from({ length: 6 }, (_, i) => { const a = i / 6 * Math.PI * 2 - Math.PI / 2; return `<ellipse cx="${(24 + Math.cos(a) * 8).toFixed(1)}" cy="${(18 + Math.sin(a) * 8).toFixed(1)}" rx="6" ry="6" fill="${c}" ${ow}/>`; }).join('')
        + `<circle cx="24" cy="18" r="5" fill="${shade(c, -0.35)}" ${ow}/><circle cx="22.5" cy="16.5" r="1.5" fill="#fff" opacity=".5"/>`,
    cattail: (c) => `<path d="M24 46V8" stroke="#6d8b4e" stroke-width="2" stroke-linecap="round"/><path d="M16 46c2-10 4-16 8-20M32 46c-2-10-4-16-8-20" stroke="#7aa35a" stroke-width="2.2" fill="none" stroke-linecap="round"/><rect x="19" y="10" width="10" height="22" rx="5" fill="${c}" ${ow}/><path d="M22 14v14" stroke="${shade(c, 0.25)}" stroke-width="2" stroke-linecap="round"/>${puff(32, 12, 6, '#fbf6ea')}`,
    leaf: (c) => `<path d="M10 40C8 22 20 8 40 8c0 20-12 32-30 32z" fill="${c}" ${ow}/><path d="M10 40C18 30 26 20 36 12M18 30h7M23 24l1-7M27 21h7" stroke="${shade(c, 0.35)}" stroke-width="1.6" fill="none" stroke-linecap="round"/>`,
    mist: (c) => `${puff(24, 24, 15, c)}<path d="M6 30c6-3 10 3 16 0s10-3 16 0M10 38c6-3 10 3 16 0s8-3 12 0" stroke="${shade(c, -0.25)}" stroke-width="1.8" fill="none" stroke-linecap="round" opacity=".8"/>`,
    cloud: (c) => `<path d="M12 36a8 8 0 0 1-1-16 10 10 0 0 1 19-5 8 8 0 0 1 9 7 7 7 0 0 1-2 14z" fill="${c}" ${ow}/><path d="M14 22a7 7 0 0 1 7-5" stroke="#fff" stroke-width="2.4" fill="none" stroke-linecap="round" opacity=".8"/><path d="M14 33h22" stroke="${shade(c, -0.12)}" stroke-width="1.6" stroke-linecap="round"/>`,
    starfluff: (c) => `${puff(24, 26, 15, c)}<path d="M36 4l1.6 4.4L42 10l-4.4 1.6L36 16l-1.6-4.4L30 10l4.4-1.6z" fill="#f5c542" ${ow}/><path d="M10 6l1 2.6 2.6 1-2.6 1-1 2.6-1-2.6-2.6-1 2.6-1z" fill="#f5c542"/>`,
    drop: (c) => `<path d="M24 5c7 10 12 17 12 24a12 12 0 0 1-24 0c0-7 5-14 12-24z" fill="${c}" ${ow}/><path d="M18 30a6 6 0 0 0 5 6" stroke="#fff" stroke-width="2.4" fill="none" stroke-linecap="round" opacity=".8"/><path d="M38 8l1 2.6 2.6 1-2.6 1-1 2.6-1-2.6-2.6-1 2.6-1z" fill="#fff6c8"/>`,
    spool: (c) => `<rect x="10" y="6" width="28" height="6" rx="2" fill="#b98a58" ${ow}/><rect x="10" y="36" width="28" height="6" rx="2" fill="#b98a58" ${ow}/><rect x="13" y="12" width="22" height="24" fill="${c}" ${ow}/>`
        + [16, 20, 24, 28, 32].map((y) => `<path d="M13 ${y}h22" stroke="${shade(c, -0.18)}" stroke-width="1.2"/>`).join('')
        + `<path d="M35 26c5 2 6 8 2 12" stroke="${shade(c, -0.1)}" stroke-width="2" fill="none" stroke-linecap="round"/>`,
    puffpile: (c) => `<path d="M8 40h32l-3-10H11z" fill="#c9a77a" ${ow}/>${puff(18, 26, 9, c)}${puff(30, 24, 10, c)}${puff(24, 16, 8, c)}`,
    cloth: (c) => `<path d="M6 30l18-9 18 9-18 9z" fill="${shade(c, -0.15)}" ${ow}/><path d="M6 24l18-9 18 9-18 9z" fill="${shade(c, -0.05)}" ${ow}/><path d="M6 18l18-9 18 9-18 9z" fill="${c}" ${ow}/><path d="M14 18l10-5 10 5" stroke="${shade(c, -0.15)}" stroke-width="1.2" fill="none" stroke-dasharray="2 2"/><path d="M6 30v4l18 9 18-9v-4" fill="none" stroke="${OUT}" stroke-width="1.2"/>`,
    mitten: (c) => `<path d="M16 40V20a8 8 0 0 1 16 0v4l4-3a3 3 0 0 1 4 4l-8 9v6z" fill="${c}" ${ow}/><rect x="14" y="38" width="20" height="6" rx="2" fill="${shade(c, -0.15)}" ${ow}/><path d="M18 40v2M22 40v2M26 40v2M30 40v2" stroke="${OUT}" stroke-width="1"/><path d="M20 18a4 4 0 0 1 4-3" stroke="#fff" stroke-width="2" fill="none" stroke-linecap="round" opacity=".6"/>`,
    scarf: (c) => `<path d="M8 14c8-6 24-6 32 0l-3 6c-7-4-19-4-26 0z" fill="${c}" ${ow}/><path d="M28 18l4 22-8 2-3-22z" fill="${shade(c, -0.08)}" ${ow}/><path d="M24 42l1 4M27 41.5l1 4M30 41l1 4" stroke="${shade(c, -0.2)}" stroke-width="1.6" stroke-linecap="round"/><path d="M23 26l8-1.5M24 32l8-1.5" stroke="${shade(c, 0.35)}" stroke-width="2.2"/>`,
    hat: (c) => `${puff(24, 9, 5.5, shade(c, 0.4))}<path d="M10 34c0-12 6-20 14-20s14 8 14 20z" fill="${c}" ${ow}/><rect x="8" y="32" width="32" height="9" rx="4" fill="${shade(c, -0.12)}" ${ow}/><path d="M14 36h20" stroke="${shade(c, -0.25)}" stroke-width="1.2" stroke-dasharray="2 2"/>`,
    sweater: (c) => `<path d="M17 8h14l9 6 5 14-6 2-3-8v20H12V22l-3 8-6-2 5-14z" fill="${c}" ${ow}/><path d="M18 8c1 4 11 4 12 0" stroke="${shade(c, -0.2)}" stroke-width="2" fill="none"/><path d="M12 40h24" stroke="${shade(c, -0.2)}" stroke-width="2"/><path d="M18 22l3 3 3-3 3 3 3-3" stroke="${shade(c, 0.4)}" stroke-width="1.8" fill="none"/>`,
    socks: (c) => `<path d="M12 6h10v22l-2 10a5 5 0 0 1-10-2l2-8z" fill="${c}" ${ow}/><path d="M26 8h10v22l-2 10a5 5 0 0 1-10-2l2-8z" fill="${shade(c, -0.08)}" ${ow}/><path d="M12 11h10M26 13h10" stroke="${shade(c, 0.4)}" stroke-width="2.4"/>`,
    shawl: (c) => `<path d="M4 12h40L24 42z" fill="${c}" ${ow}/><path d="M10 12L24 34 38 12" stroke="${shade(c, 0.35)}" stroke-width="1.8" fill="none"/>`
        + [[8, 18], [12, 24], [16, 30], [20, 36], [40, 18], [36, 24], [32, 30], [28, 36]].map(([x, y]) => `<path d="M${x} ${y}l${x < 24 ? -2 : 2} 3" stroke="${shade(c, -0.25)}" stroke-width="1.4" stroke-linecap="round"/>`).join(''),
    pouch: (c) => `<path d="M14 18h20l4 18a6 6 0 0 1-6 6H16a6 6 0 0 1-6-6z" fill="${c}" ${ow}/><path d="M14 18c0-4 3-8 4-10h12c1 2 4 6 4 10" fill="${shade(c, -0.06)}" ${ow}/><path d="M13 19c6 3 16 3 22 0" stroke="#b5643a" stroke-width="2" fill="none"/><path d="M30 20c2 4 6 6 8 4" stroke="#b5643a" stroke-width="2" fill="none" stroke-linecap="round"/>`,
    pillow: (c) => `<path d="M6 14c6 2 30 2 36 0 2 6 2 14 0 20-6-2-30-2-36 0-2-6-2-14 0-20z" fill="${c}" ${ow}/><path d="M12 20c6 1 18 1 24 0" stroke="#fff" stroke-width="2.4" fill="none" stroke-linecap="round" opacity=".6"/><path d="M14 29c6 1 14 1 20 0" stroke="${shade(c, -0.15)}" stroke-width="1.4" fill="none"/>`,
    cushion: (c) => `<rect x="7" y="9" width="34" height="30" rx="10" fill="${c}" ${ow}/><circle cx="24" cy="24" r="2.5" fill="${shade(c, -0.3)}"/><path d="M14 16l7 6M34 16l-7 6M14 32l7-6M34 32l-7-6" stroke="${shade(c, -0.18)}" stroke-width="1.4"/><circle cx="8" cy="10" r="2.5" fill="${shade(c, -0.2)}"/><circle cx="40" cy="10" r="2.5" fill="${shade(c, -0.2)}"/><circle cx="8" cy="38" r="2.5" fill="${shade(c, -0.2)}"/><circle cx="40" cy="38" r="2.5" fill="${shade(c, -0.2)}"/>`,
    blanket: (c) => `<path d="M6 12h30a6 6 0 0 1 0 12H12a6 6 0 0 0 0 12h30v6H8a2 2 0 0 1-2-2z" fill="${c}" ${ow}/><path d="M6 30h36v12" fill="none"/><path d="M10 12v24M16 12v6M22 12v6M28 12v6" stroke="${shade(c, -0.15)}" stroke-width="1.2" stroke-dasharray="2 2"/><circle cx="36" cy="18" r="4" fill="${shade(c, -0.1)}" ${ow}/>`,
    cloak: (c) => `<path d="M18 6h12l2 6c4 2 8 14 10 30H6c2-16 6-28 10-30z" fill="${c}" ${ow}/><path d="M16 12c4 3 12 3 16 0" stroke="${shade(c, -0.25)}" stroke-width="2" fill="none"/><circle cx="24" cy="15" r="2.5" fill="#f2c14e" ${ow}/><path d="M24 18v24" stroke="${shade(c, -0.18)}" stroke-width="1.4"/><path d="M14 38l2-3 2 3M32 30l2-3 2 3" stroke="${shade(c, 0.45)}" stroke-width="1.4" fill="none"/>`,
    canopy: (c) => `<path d="M24 4L6 16h36z" fill="${shade(c, -0.1)}" ${ow}/><path d="M6 16c2 10 2 20 0 28h8c-3-8-3-18 0-28zM42 16c-2 10-2 20 0 28h-8c3-8 3-18 0-28z" fill="${c}" ${ow}/><path d="M14 16c3 3 7 4 10 4s7-1 10-4" stroke="${shade(c, -0.25)}" stroke-width="1.6" fill="none"/><path d="M12 40h24" stroke="#b98a58" stroke-width="3" stroke-linecap="round"/>`,
    futon: (c) => `<rect x="4" y="22" width="40" height="16" rx="5" fill="${shade(c, -0.1)}" ${ow}/><path d="M6 24c4-8 32-8 36 0v4c-4 4-32 4-36 0z" fill="${c}" ${ow}/>${puff(14, 18, 6, '#ffffff')}<path d="M10 32h28" stroke="${shade(c, -0.25)}" stroke-width="1.2" stroke-dasharray="2 2"/>`,
};

// 素材・品物の絵（色付き）
function itemArt(id, cls = '') {
    const it = ITEM_BY_ID[id];
    if (!it) return '';
    const [shape, color] = it.art;
    const body = (ART[shape] || ART.puffpile)(color);
    return `<svg class="art ${cls}" viewBox="0 0 48 48" aria-hidden="true">${body}</svg>`;
}

// 図鑑でまだ手に入れていない物: 形だけの影
function itemShadow(id, cls = '') {
    return itemArt(id, 'shadow ' + cls);
}
