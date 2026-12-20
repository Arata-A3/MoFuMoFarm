// 画面のアイコン（線の SVG、文字色に合わせる）と、素材・武器・敵・人の絵（色付きの SVG）
'use strict';

const ICON_PATHS = {
    sword: '<path d="M14.5 17.5L3 6V3h3l11.5 11.5"/><path d="M13 19l6-6M16 16l4 4M19 21l2-2"/>',
    raid: '<path d="M12 3c-5 0-8 3.5-8 8 0 2.6 1.2 4.4 3 5.5V20h10v-3.5c1.8-1.1 3-2.9 3-5.5 0-4.5-3-8-8-8z"/><circle cx="9" cy="11" r="1.6"/><circle cx="15" cy="11" r="1.6"/><path d="M10 20v-2M14 20v-2"/>',
    board: '<circle cx="12" cy="12" r="2.5"/><circle cx="5" cy="5" r="2"/><circle cx="19" cy="5" r="2"/><circle cx="5" cy="19" r="2"/><circle cx="19" cy="19" r="2"/><path d="M10.2 10.2L6.4 6.4M13.8 10.2l3.8-3.8M10.2 13.8l-3.8 3.8M13.8 13.8l3.8 3.8"/>',
    grid: '<rect x="3" y="3" width="8" height="8" rx="1.5"/><rect x="13" y="3" width="8" height="8" rx="1.5"/><rect x="3" y="13" width="8" height="8" rx="1.5"/><rect x="13" y="13" width="8" height="8" rx="1.5"/>',
    hammer: '<path d="M14 4l6 6-3 3-6-6z"/><path d="M11 7l-8 8 3 3 8-8"/>',
    bag: '<path d="M6 8h12l1 12H5z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>',
    flag: '<path d="M5 21V4"/><path d="M5 4h12l-2 4 2 4H5"/>',
    gear: '<path d="M18.7 10.1 L21.4 10.4 L21.4 13.6 L18.7 13.9 A7 7 0 0 1 18.1 15.5 L19.8 17.5 L17.5 19.8 L15.5 18.1 A7 7 0 0 1 13.9 18.7 L13.6 21.4 L10.4 21.4 L10.1 18.7 A7 7 0 0 1 8.5 18.1 L6.5 19.8 L4.2 17.5 L5.9 15.5 A7 7 0 0 1 5.3 13.9 L2.6 13.6 L2.6 10.4 L5.3 10.1 A7 7 0 0 1 5.9 8.5 L4.2 6.5 L6.5 4.2 L8.5 5.9 A7 7 0 0 1 10.1 5.3 L10.4 2.6 L13.6 2.6 L13.9 5.3 A7 7 0 0 1 15.5 5.9 L17.5 4.2 L19.8 6.5 L18.1 8.5 A7 7 0 0 1 18.7 10.1Z"/><circle cx="12" cy="12" r="3"/>',
    stop: '<rect x="6" y="6" width="12" height="12" rx="2"/>',
    play: '<path d="M7 4l13 8-13 8z"/>',
    repeat: '<path d="M17 2l3 3-3 3"/><path d="M4 11V9a4 4 0 0 1 4-4h12"/><path d="M7 22l-3-3 3-3"/><path d="M20 13v2a4 4 0 0 1-4 4H4"/>',
    auto: '<path d="M4 12a8 8 0 0 1 14-5.3M20 12a8 8 0 0 1-14 5.3"/><path d="M18 3v4h-4M6 21v-4h4"/>',
    potion: '<path d="M9 3h6M10 3v5l-4 7a4 4 0 0 0 3.5 6h5A4 4 0 0 0 18 15l-4-7V3"/><path d="M7.5 14h9"/>',
    shield: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/>',
    exit: '<path d="M14 4h5v16h-5"/><path d="M10 8l-4 4 4 4M6 12h10"/>',
    expand: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
    shrink: '<path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/>',
    check: '<path d="M4 12l5 5L20 6"/>',
    heart: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>',
    close: '<path d="M6 6l12 12M18 6L6 18"/>',
    back: '<path d="M15 5l-7 7 7 7"/>',
    chev: '<path d="M9 5l7 7-7 7"/>',
    cloud: '<path d="M7 18a4.5 4.5 0 0 1-.6-9A6 6 0 0 1 18 9.5a4.3 4.3 0 0 1-.5 8.5z"/>',
    cloudOff: '<path d="M7 18a4.5 4.5 0 0 1-.6-9A6 6 0 0 1 18 9.5a4.3 4.3 0 0 1-.5 8.5z"/><path d="M3 3l18 18"/>',
    refresh: '<path d="M20 11a8 8 0 0 0-14.5-4.5M4 4v4h4"/><path d="M4 13a8 8 0 0 0 14.5 4.5M20 20v-4h-4"/>',
    qr: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3M21 14v.01M14 21h7M17 17h4"/>',
    lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
    unlock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 7.5-2"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    star: '<path d="M12 3l2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 16.8l-5.4 2.9 1.1-6.1-4.5-4.2 6.1-.8z"/>',
    arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    up: '<path d="M12 19V5M6 11l6-6 6 6"/>',
    sparkle: '<path d="M12 3v5M12 16v5M3 12h5M16 12h5M6 6l2.5 2.5M15.5 15.5L18 18M6 18l2.5-2.5M15.5 8.5L18 6"/>',
    copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>',
    download: '<path d="M12 4v11M7 10l5 5 5-5"/><path d="M4 19h16"/>',
    upload: '<path d="M12 15V4M7 9l5-5 5 5"/><path d="M4 19h16"/>',
    trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M5 19l1.5-1.5M17.5 6.5L19 5"/>',
    moon: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>',
    monitor: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>',
    book: '<path d="M4 4h6a2 2 0 0 1 2 2v14a2 2 0 0 0-2-2H4z"/><path d="M20 4h-6a2 2 0 0 0-2 2v14a2 2 0 0 1 2-2h6z"/>',
    gift: '<rect x="3" y="8" width="18" height="5" rx="1"/><path d="M5 13v8h14v-8M12 8v13"/><path d="M12 8c-1.5-3-5-4-5-1.5S10 8 12 8zM12 8c1.5-3 5-4 5-1.5S14 8 12 8z"/>',
    door: '<path d="M6 21V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17"/><path d="M3 21h18"/><circle cx="14.5" cy="12" r="1"/>',
    map: '<path d="M9 4L3 6v14l6-2 6 2 6-2V4l-6 2z"/><path d="M9 4v14M15 6v14"/>',
    pin: '<path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
    send: '<path d="M21 3L10 14"/><path d="M21 3l-7 18-4-7-7-4z"/>',
    chat: '<path d="M4 5h16v11H9l-5 4z"/><path d="M8 9.5h8M8 12.5h5"/>',
    folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M3 10h18"/>',
    cart: '<path d="M3 4h2.5l2 11h10l2-8H7"/><circle cx="9" cy="19" r="1.5"/><circle cx="17" cy="19" r="1.5"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4.5 4.2-7 8-7s7 2.5 8 7"/>',
    pulse: '<path d="M3 12h4l2.5-6 5 12 2.5-6h4"/>',
    alert: '<path d="M12 3l9.5 17h-19z"/><path d="M12 10v4.5M12 17.5v.01"/>',
};

// 物のアイコンは塗りの形（細部は半透明か抜き）。ここに無いものは線で描く
const ICON_FILLED = {
    sword: "<path d=\"M3 3h3.5l11 11-3.5 3.5L3 6.5z\"/><path d=\"M11.3 18.8l7.5-7.5 1.4 1.4-7.5 7.5z\"/><path d=\"M16.2 16.2l3.6 3.6\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2.6\" opacity=\".5\"/><circle cx=\"20.6\" cy=\"20.6\" r=\"1.4\"/>",
    raid: "<path fill-rule=\"evenodd\" d=\"M12 3c-5 0-8 3.5-8 8 0 2.6 1.2 4.4 3 5.5V20a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1v-3.5c1.8-1.1 3-2.9 3-5.5 0-4.5-3-8-8-8zM9 9.1a1.9 1.9 0 1 0 0 3.8 1.9 1.9 0 1 0 0-3.8zM15 9.1a1.9 1.9 0 1 0 0 3.8 1.9 1.9 0 1 0 0-3.8zM12 13.6l-1.1 2h2.2zM10.1 18h1.1v3h-1.1zM12.8 18h1.1v3h-1.1z\"/>",
    board: "<path d=\"M10.2 10.2L6.4 6.4M13.8 10.2l3.8-3.8M10.2 13.8l-3.8 3.8M13.8 13.8l3.8 3.8\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" opacity=\".5\"/><circle cx=\"12\" cy=\"12\" r=\"3.2\"/><circle cx=\"5\" cy=\"5\" r=\"2.4\"/><circle cx=\"19\" cy=\"5\" r=\"2.4\"/><circle cx=\"5\" cy=\"19\" r=\"2.4\"/><circle cx=\"19\" cy=\"19\" r=\"2.4\"/>",
    grid: "<rect x=\"3\" y=\"3\" width=\"8\" height=\"8\" rx=\"2\"/><rect x=\"13\" y=\"3\" width=\"8\" height=\"8\" rx=\"2\" opacity=\".5\"/><rect x=\"3\" y=\"13\" width=\"8\" height=\"8\" rx=\"2\" opacity=\".5\"/><rect x=\"13\" y=\"13\" width=\"8\" height=\"8\" rx=\"2\"/>",
    hammer: "<path d=\"M14 3.5l6.5 6.5-3.5 3.5L10.5 7z\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linejoin=\"round\"/><path d=\"M11.2 9.6l3.2 3.2-8.4 8.4-3.2-3.2z\" opacity=\".5\"/>",
    bag: "<path d=\"M9 8V6a3 3 0 0 1 6 0v2\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M5.6 7.5h12.8a1 1 0 0 1 1 .9l1 11.5a1 1 0 0 1-1 1.1H4.6a1 1 0 0 1-1-1.1l1-11.5a1 1 0 0 1 1-.9z\"/>",
    flag: "<path d=\"M5 21V3.5\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2.2\"/><path d=\"M6 4h12.5l-2.6 4.5 2.6 4.5H6z\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linejoin=\"round\"/>",
    gear: "<path fill-rule=\"evenodd\" d=\"M18.7 10.1 L21.4 10.4 L21.4 13.6 L18.7 13.9 A7 7 0 0 1 18.1 15.5 L19.8 17.5 L17.5 19.8 L15.5 18.1 A7 7 0 0 1 13.9 18.7 L13.6 21.4 L10.4 21.4 L10.1 18.7 A7 7 0 0 1 8.5 18.1 L6.5 19.8 L4.2 17.5 L5.9 15.5 A7 7 0 0 1 5.3 13.9 L2.6 13.6 L2.6 10.4 L5.3 10.1 A7 7 0 0 1 5.9 8.5 L4.2 6.5 L6.5 4.2 L8.5 5.9 A7 7 0 0 1 10.1 5.3 L10.4 2.6 L13.6 2.6 L13.9 5.3 A7 7 0 0 1 15.5 5.9 L17.5 4.2 L19.8 6.5 L18.1 8.5 A7 7 0 0 1 18.7 10.1ZM12 9a3 3 0 1 0 0 6 3 3 0 1 0 0-6z\"/>",
    stop: "<rect x=\"6\" y=\"6\" width=\"12\" height=\"12\" rx=\"2\"/>",
    play: "<path d=\"M7 4.5l12.5 7.5L7 19.5z\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linejoin=\"round\"/>",
    potion: "<path d=\"M10 4h4v4.5l4.3 7a4 4 0 0 1-3.5 6H9.2a4 4 0 0 1-3.5-6l4.3-7z\" opacity=\".5\"/><path d=\"M7.3 13h9.4l1.6 2.5a4 4 0 0 1-3.5 6H9.2a4 4 0 0 1-3.5-6z\"/><rect x=\"8.5\" y=\"2\" width=\"7\" height=\"2.6\" rx=\"1.2\"/>",
    shield: "<path d=\"M12 2.5L4 5.6V12c0 5 3.5 8.2 8 9.3z\"/><path d=\"M12 2.5l8 3.1V12c0 5-3.5 8.2-8 9.3z\" opacity=\".5\"/>",
    heart: "<path d=\"M12 20.5s-8-4.7-8-10.6A4.4 4.4 0 0 1 12 7.3a4.4 4.4 0 0 1 8 2.6c0 5.9-8 10.6-8 10.6z\"/>",
    cloud: "<path d=\"M7 19a5 5 0 0 1-.8-9.9A6.5 6.5 0 0 1 18.5 9.6 4.7 4.7 0 0 1 17.6 19z\"/>",
    cloudOff: "<path d=\"M7 19a5 5 0 0 1-.8-9.9A6.5 6.5 0 0 1 18.5 9.6 4.7 4.7 0 0 1 17.6 19z\" opacity=\".5\"/><path d=\"M3 3l18 18\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2.2\"/>",
    lock: "<path d=\"M8 11V8a4 4 0 0 1 8 0v3\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2.2\"/><path fill-rule=\"evenodd\" d=\"M6.5 10.5h11a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-11a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2zM12 14a1.5 1.5 0 0 0-.8 2.8V18h1.6v-1.2A1.5 1.5 0 0 0 12 14z\"/>",
    unlock: "<path d=\"M8 10.5V8a4 4 0 0 1 7.6-1.8\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\" stroke-width=\"2.2\"/><path fill-rule=\"evenodd\" d=\"M6.5 10.5h11a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-11a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2zM12 14a1.5 1.5 0 0 0-.8 2.8V18h1.6v-1.2A1.5 1.5 0 0 0 12 14z\"/>",
    clock: "<path fill-rule=\"evenodd\" d=\"M12 2.5a9.5 9.5 0 1 0 0 19 9.5 9.5 0 1 0 0-19zM11 6.5h2v5l3.2 2.1-1.1 1.7L11 12.6z\"/>",
    star: "<path d=\"M12 3l2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 16.8l-5.4 2.9 1.1-6.1-4.5-4.2 6.1-.8z\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linejoin=\"round\"/>",
    sparkle: "<path d=\"M11 2.5l2 7 7 2-7 2-2 7-2-7-7-2 7-2z\"/><path d=\"M19 2.5l.9 2.1 2.1.9-2.1.9-.9 2.1-.9-2.1-2.1-.9 2.1-.9z\" opacity=\".5\"/>",
    copy: "<rect x=\"3.5\" y=\"3.5\" width=\"12\" height=\"12\" rx=\"2\" opacity=\".5\"/><rect x=\"8.5\" y=\"8.5\" width=\"12\" height=\"12\" rx=\"2\"/>",
    trash: "<path d=\"M4 6.5h16M9.5 6V3.8h5V6\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path fill-rule=\"evenodd\" d=\"M5.5 8h13l-1 12.2a1 1 0 0 1-1 .8h-9a1 1 0 0 1-1-.8zM9.2 10.5h1.4v7.5H9.2zM13.4 10.5h1.4v7.5h-1.4z\"/>",
    sun: "<circle cx=\"12\" cy=\"12\" r=\"4.6\"/><path d=\"M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M5 19l1.5-1.5M17.5 6.5L19 5\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>",
    moon: "<path d=\"M20.5 14.5A8.5 8.5 0 1 1 9.5 3.5a6.8 6.8 0 0 0 11 11z\"/>",
    monitor: "<rect x=\"2.5\" y=\"3.5\" width=\"19\" height=\"13\" rx=\"2\"/><path d=\"M8 20.5h8M12 16.5v4\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>",
    book: "<path d=\"M2.5 5c2.6-1 6-1 8.8.8V20.5c-2.8-1.7-6.2-1.7-8.8-.7z\"/><path d=\"M21.5 5c-2.6-1-6-1-8.8.8V20.5c2.8-1.7 6.2-1.7 8.8-.7z\" opacity=\".5\"/>",
    gift: "<path d=\"M12 8c-1.6-3.2-5.5-4.2-5.5-1.5S10 8 12 8zM12 8c1.6-3.2 5.5-4.2 5.5-1.5S14 8 12 8z\" opacity=\".5\"/><path d=\"M3 9a1 1 0 0 1 1-1h7v4.5H3zM13 8h7a1 1 0 0 1 1 1v3.5h-8zM4.5 14H11v7.5H5.5a1 1 0 0 1-1-1zM13 14h6.5v6.5a1 1 0 0 1-1 1H13z\"/>",
    door: "<path d=\"M3 21h18\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path fill-rule=\"evenodd\" d=\"M7 3h10a1 1 0 0 1 1 1v16.5H6V4a1 1 0 0 1 1-1zM14.5 10.7a1.3 1.3 0 1 0 0 2.6 1.3 1.3 0 1 0 0-2.6z\"/>",
    map: "<path d=\"M3 6.2l6-2.2v14l-6 2.2z\"/><path d=\"M9 4l6 2.2v14L9 18z\" opacity=\".5\"/><path d=\"M15 6.2L21 4v14l-6 2.2z\"/>",
    pin: "<path fill-rule=\"evenodd\" d=\"M12 21.5s-7.5-6.5-7.5-12a7.5 7.5 0 0 1 15 0c0 5.5-7.5 12-7.5 12zM12 6.8a2.7 2.7 0 1 0 0 5.4 2.7 2.7 0 1 0 0-5.4z\"/>",
    send: "<path d=\"M21.5 2.5L2.5 10.3l7.3 3.9z\"/><path d=\"M21.5 2.5l-11.7 11.7 3.9 7.3z\" opacity=\".5\"/>",
    chat: "<path fill-rule=\"evenodd\" d=\"M4 4h16a1.5 1.5 0 0 1 1.5 1.5v10A1.5 1.5 0 0 1 20 17h-10l-5.5 4v-4H4a1.5 1.5 0 0 1-1.5-1.5v-10A1.5 1.5 0 0 1 4 4zM8 9.1a1.4 1.4 0 1 0 0 2.8 1.4 1.4 0 1 0 0-2.8zM12 9.1a1.4 1.4 0 1 0 0 2.8 1.4 1.4 0 1 0 0-2.8zM16 9.1a1.4 1.4 0 1 0 0 2.8 1.4 1.4 0 1 0 0-2.8z\"/>",
    folder: "<path d=\"M3 6a2 2 0 0 1 2-2h4.2l2 2H19a2 2 0 0 1 2 2v2H3z\" opacity=\".5\"/><path d=\"M2.5 10.5A1.5 1.5 0 0 1 4 9h16a1.5 1.5 0 0 1 1.5 1.5L20.6 19a2 2 0 0 1-2 1.8H5.4a2 2 0 0 1-2-1.8z\"/>",
    cart: "<path d=\"M2.5 3.5h3l2.6 11.8h10.2\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/><path d=\"M6.4 7h14.1l-2 7.3H7.9z\"/><circle cx=\"9\" cy=\"19.5\" r=\"1.8\"/><circle cx=\"17\" cy=\"19.5\" r=\"1.8\"/>",
    user: "<circle cx=\"12\" cy=\"7.8\" r=\"4.3\"/><path d=\"M3.8 21c.8-4.7 4-7.5 8.2-7.5s7.4 2.8 8.2 7.5z\"/>",
    alert: "<path fill-rule=\"evenodd\" d=\"M10.7 3.8a1.5 1.5 0 0 1 2.6 0l8.4 15a1.5 1.5 0 0 1-1.3 2.2H3.6a1.5 1.5 0 0 1-1.3-2.2zM11 9.5h2v5.5h-2zM11 16.3h2v2h-2z\"/>",
};

function icon(name, cls = '') {
    if (name === 'yen') return yenSvg(cls);
    if (ICON_FILLED[name]) return `<svg class="ic ${cls}" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${ICON_FILLED[name]}</svg>`;
    return `<svg class="ic ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON_PATHS[name] || ''}</svg>`;
}

// アプリのアイコン（白く塗った記号。細部はアプリの色 --app）
const APP_GLYPHS = {
    map: '<path class="gw" d="M3 6.2l6-2.2v14l-6 2.2z"/><path class="gs" d="M9 4l6 2.2v14L9 18z"/><path class="gw" d="M15 6.2L21 4v14l-6 2.2z"/><path class="ga" d="M12 6.5a3 3 0 0 1 3 3c0 2.2-3 5-3 5s-3-2.8-3-5a3 3 0 0 1 3-3z" stroke="#fff" stroke-width="1.2"/><circle class="gw" cx="12" cy="9.5" r="1.1"/>',
    cart: '<path d="M2.5 3.5h3l.6 3H21l-2.3 8.6a1.5 1.5 0 0 1-1.4 1.1H8.4L5 5.2" fill="none" stroke="#fff" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/><path class="gw" d="M6.4 7.2h14l-2 7.3H7.9z"/><path class="gl" d="M10 9.5v3M13.5 9.5v3M17 9.5v3" stroke-width="1.5"/><circle class="gw" cx="9" cy="19.5" r="1.8"/><circle class="gw" cx="17" cy="19.5" r="1.8"/>',
    folder: '<path class="gs" d="M3 6a2 2 0 0 1 2-2h4.2l2 2H19a2 2 0 0 1 2 2v2H3z"/><rect class="gw" x="6" y="7" width="12" height="6" rx="1" opacity=".9"/><path class="gw" d="M2.5 10.5A1.5 1.5 0 0 1 4 9h16a1.5 1.5 0 0 1 1.5 1.5L20.6 19a2 2 0 0 1-2 1.8H5.4a2 2 0 0 1-2-1.8z"/><rect class="ga" x="9.5" y="12.5" width="5" height="1.8" rx=".9"/>',
    user: '<rect class="gw" x="2.5" y="5" width="19" height="14" rx="2.5"/><rect class="ga" x="5" y="8" width="6" height="7.5" rx="1"/><circle class="gw" cx="8" cy="10.6" r="1.5"/><path class="gw" d="M5.6 15.5c.4-1.6 1.3-2.4 2.4-2.4s2 .8 2.4 2.4z"/><path class="gl" d="M13 9.5h6M13 12h5M13 14.5h3.5" stroke-width="1.5"/>',
    pulse: '<path class="gw" d="M12 21s-8.5-5-8.5-11.2A4.6 4.6 0 0 1 12 7a4.6 4.6 0 0 1 8.5 2.8C20.5 16 12 21 12 21z"/><path class="gl" d="M4.5 12.5h3.6l1.6-3.4 2.8 6.4 1.8-3h5.2" stroke-width="1.8"/>',
    chat: '<path class="gw" d="M4 4.5h16a1.5 1.5 0 0 1 1.5 1.5v10a1.5 1.5 0 0 1-1.5 1.5H10l-5.5 4v-4H4A1.5 1.5 0 0 1 2.5 16V6A1.5 1.5 0 0 1 4 4.5z"/><circle class="ga" cx="8" cy="11" r="1.4"/><circle class="ga" cx="12" cy="11" r="1.4"/><circle class="ga" cx="16" cy="11" r="1.4"/>',
    alert: '<path class="gw" d="M3 9.5h3.5l9-5v15l-9-5H3z"/><path class="gs" d="M6.5 14.5l1.5 5.5h2.5l-1.2-5.2"/><path d="M18.5 9a4 4 0 0 1 0 6M20.5 6.5a7.5 7.5 0 0 1 0 11" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round"/>',
    book: '<path class="gw" d="M2.5 5.5C5 4.5 8.5 4.5 11.3 6.2V20c-2.8-1.6-6.3-1.6-8.8-.6z"/><path class="gs" d="M21.5 5.5C19 4.5 15.5 4.5 12.7 6.2V20c2.8-1.6 6.3-1.6 8.8-.6z"/><path class="gl" d="M5 9.5c1.5-.4 3-.3 4.3.3M5 12.5c1.5-.4 3-.3 4.3.3" stroke-width="1.3"/>',
    gear: '<path class="gw" d="M18.7 10.1 L21.4 10.4 L21.4 13.6 L18.7 13.9 A7 7 0 0 1 18.1 15.5 L19.8 17.5 L17.5 19.8 L15.5 18.1 A7 7 0 0 1 13.9 18.7 L13.6 21.4 L10.4 21.4 L10.1 18.7 A7 7 0 0 1 8.5 18.1 L6.5 19.8 L4.2 17.5 L5.9 15.5 A7 7 0 0 1 5.3 13.9 L2.6 13.6 L2.6 10.4 L5.3 10.1 A7 7 0 0 1 5.9 8.5 L4.2 6.5 L6.5 4.2 L8.5 5.9 A7 7 0 0 1 10.1 5.3 L10.4 2.6 L13.6 2.6 L13.9 5.3 A7 7 0 0 1 15.5 5.9 L17.5 4.2 L19.8 6.5 L18.1 8.5 A7 7 0 0 1 18.7 10.1Z"/><circle class="ga" cx="12" cy="12" r="3.4"/>',
    flag: '<path d="M5.5 21V3.5" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round"/><path class="gw" d="M6.5 4h13l-2.6 4.5L19.5 13h-13z"/><circle class="ga" cx="12" cy="8.5" r="1.8"/>',
};

function appGlyph(name) {
    if (!APP_GLYPHS[name]) return icon(name);
    return `<svg class="ic ag" viewBox="0 0 24 24" aria-hidden="true">${APP_GLYPHS[name]}</svg>`;
}

function yenSvg(cls = '') {
    return `<svg class="ic yen ${cls}" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9.5" fill="#e9c35a" stroke="#a8812a" stroke-width="1.6"/><path d="M8.5 7l3.5 5 3.5-5M12 12v5.5M9 12.5h6M9 15h6" stroke="#7a5a18" stroke-width="1.8" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
}

// 属性の印（色付きの丸に形）
const EL_MARK = {
    fire: '<path d="M12 4c2 3 5 5 5 9a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-3-1-5 1-8z"/>',
    water: '<path d="M12 4c3 4.5 5 7 5 10a5 5 0 0 1-10 0c0-3 2-5.5 5-10z"/>',
    earth: '<path d="M4 18l5-9 3 5 2-3 6 7z"/>',
    wind: '<path d="M4 9h10a2.5 2.5 0 1 0-2.5-2.5M4 13h14a2.5 2.5 0 1 1-2.5 2.5M4 17h7"/>',
    light: '<circle cx="12" cy="12" r="3.5"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2 2M16.4 16.4l2 2M5.6 18.4l2-2M16.4 7.6l2-2"/>',
    dark: '<path d="M16 5a7.5 7.5 0 1 0 3 12A6 6 0 0 1 16 5z"/>',
};
function elMark(el, cls = '') {
    if (!el) return '';
    const fill = el === 'wind' || el === 'light' ? 'none' : '#fff';
    return `<svg class="el-mark ${cls}" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11.5" fill="${EL_BY_ID[el].color}"/><g fill="${fill}" stroke="#fff" stroke-width="${fill === 'none' ? 2 : 1}" stroke-linecap="round" stroke-linejoin="round">${EL_MARK[el]}</g></svg>`;
}

// 色を明るく・暗くする
function shade(hex, amt) {
    const n = parseInt(hex.slice(1), 16);
    let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    const f = (c) => Math.max(0, Math.min(255, Math.round(amt < 0 ? c * (1 + amt) : c + (255 - c) * amt)));
    r = f(r); g = f(g); b = f(b);
    return '#' + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1);
}

const OUT = 'rgba(20,22,30,.55)'; // 輪郭
const ow = 'stroke="' + OUT + '" stroke-width="1.4" stroke-linejoin="round"';

// ---------- 素材の絵（48×48） ----------
const ITEM_ART = {
    ore: (c) => `<path d="M8 34l6-16 12-6 12 8 4 14-10 8H16z" fill="${shade(c, -0.1)}" ${ow}/><path d="M14 18l12-6 4 10-10 6z" fill="${shade(c, 0.25)}"/><path d="M20 28l10-6 8 12" stroke="${shade(c, -0.35)}" stroke-width="1.5" fill="none"/>`,
    shard: (c) => `<path d="M24 4l9 16-9 24-9-24z" fill="${c}" ${ow}/><path d="M24 4l-9 16h9z" fill="${shade(c, 0.4)}"/><path d="M24 4v40" stroke="${shade(c, -0.3)}" stroke-width="1"/>`,
    crystal: (c) => `<path d="M16 44l-6-16 6-18 4 10z" fill="${shade(c, -0.15)}" ${ow}/><path d="M32 44l6-14-4-16-4 12z" fill="${shade(c, -0.1)}" ${ow}/><path d="M18 44l-2-24 8-16 8 16-2 24z" fill="${c}" ${ow}/><path d="M24 4l-8 16 8 4z" fill="${shade(c, 0.45)}"/>`,
    relic: (c) => `<circle cx="24" cy="24" r="17" fill="${shade(c, 0.2)}" ${ow}/><circle cx="24" cy="24" r="11" fill="${c}" ${ow}/><path d="M24 13l3 8 8 3-8 3-3 8-3-8-8-3 8-3z" fill="#fff" opacity=".85"/>`,
    orb: (c) => `<circle cx="24" cy="24" r="17" fill="${c}" ${ow}/><circle cx="24" cy="24" r="10" fill="${shade(c, 0.35)}" opacity=".7"/><circle cx="18" cy="17" r="4" fill="#fff" opacity=".75"/>`,
    gem: (c) => `<path d="M8 18l8-10h16l8 10-16 24z" fill="${c}" ${ow}/><path d="M8 18h32M16 8l4 10 4-10 4 10 4-10M20 18l4 24 4-24" stroke="${shade(c, 0.4)}" stroke-width="1.2" fill="none"/>`,
    key: (c) => `<circle cx="15" cy="24" r="9" fill="${c}" ${ow}/><circle cx="15" cy="24" r="3.5" fill="${shade(c, -0.45)}"/><path d="M23 21h20v6h-4v6h-5v-6h-3v4h-5v-4h-3z" fill="${c}" ${ow}/><path d="M9 20a7 7 0 0 1 6-4" stroke="#fff" stroke-width="1.6" fill="none" opacity=".7"/>`,
    stone: (c) => `<path d="M6 30l6-12h24l6 12-6 8H12z" fill="${c}" ${ow}/><path d="M12 18h24l-3 6H15z" fill="${shade(c, 0.35)}"/><path d="M14 32h20" stroke="${shade(c, -0.3)}" stroke-width="1.4"/>`,
};
function itemArt(id, cls = '') {
    const it = ITEM_BY_ID[id];
    if (!it) return '';
    return `<svg class="art r${it.rarity} ${cls}" viewBox="0 0 48 48" aria-hidden="true">${ITEM_ART[it.shape](it.color)}</svg>`;
}

// ---------- 武器の絵（48×48） ----------
const METAL = '#b9c0c8';
const WEAPON_ART = {
    blunt: (c) => `<path d="M10 40l20-20" stroke="${shade(c, -0.3)}" stroke-width="5" stroke-linecap="round"/><path d="M26 12l10 10 6-6-10-10z" fill="${c}" ${ow}/><path d="M10 40l20-20" stroke="${OUT}" stroke-width="1" fill="none"/>`,
    sword: (c) => `<path d="M38 6l4 0 0 4-22 22-4-4z" fill="${METAL}" ${ow}/><path d="M38 6L18 26" stroke="#fff" stroke-width="1.2"/><path d="M12 24l12 12" stroke="${c}" stroke-width="4" stroke-linecap="round"/><path d="M16 32l-8 8" stroke="${shade(c, -0.35)}" stroke-width="4" stroke-linecap="round"/><circle cx="7" cy="41" r="2.5" fill="${c}" ${ow}/>`,
    katana: (c) => `<path d="M42 5C34 14 26 22 17 29l-2-2C24 19 33 11 42 5z" fill="${METAL}" ${ow}/><ellipse cx="16" cy="30" rx="4" ry="2" transform="rotate(-45 16 30)" fill="${c}" ${ow}/><path d="M14 32l-8 9" stroke="${shade(c, -0.35)}" stroke-width="4" stroke-linecap="round"/>`,
    spear: (c) => `<path d="M8 40L34 14" stroke="${shade(c, -0.35)}" stroke-width="3.5" stroke-linecap="round"/><path d="M33 15l3-10 7 0 0 7-10 3z" fill="${METAL}" ${ow}/><path d="M30 16l4 4" stroke="${c}" stroke-width="4" stroke-linecap="round"/>`,
    axe: (c) => `<path d="M12 42L34 12" stroke="${shade(c, -0.35)}" stroke-width="4" stroke-linecap="round"/><path d="M28 10c6-4 14-2 16 6l-10 6c-2-4-4-6-6-6z" fill="${METAL}" ${ow}/><path d="M28 10l6 12" stroke="${c}" stroke-width="3"/>`,
    staff: (c) => `<path d="M10 42L32 16" stroke="${shade(c, -0.4)}" stroke-width="3.5" stroke-linecap="round"/><circle cx="35" cy="12" r="7" fill="${c}" ${ow}/><circle cx="33" cy="10" r="2.5" fill="#fff" opacity=".8"/><path d="M28 14c2 4 6 4 10 2" stroke="${shade(c, -0.35)}" stroke-width="2" fill="none"/>`,
    gun: (c) => `<path d="M6 16h34v8H22l-2 4h-6l-2 12H6l2-14z" fill="${shade(c, -0.25)}" ${ow}/><path d="M6 16h34v4H6z" fill="${METAL}"/><path d="M16 24c0 4 2 5 5 5" stroke="${OUT}" stroke-width="1.5" fill="none"/><rect x="36" y="12" width="3" height="4" fill="${c}"/>`,
    bow: (c) => `<path d="M14 6c18 4 24 18 24 36" stroke="${c}" stroke-width="4" fill="none" stroke-linecap="round"/><path d="M14 6L38 42" stroke="#ddd" stroke-width="1.2"/><path d="M10 26l20-6" stroke="${shade(c, -0.4)}" stroke-width="2"/><path d="M30 20l-5-3 1 5z" fill="${METAL}"/>`,
    fist: (c) => `<rect x="10" y="14" width="26" height="22" rx="7" fill="${c}" ${ow}/><path d="M16 14v8M23 14v8M30 14v8" stroke="${shade(c, -0.35)}" stroke-width="1.6"/><rect x="10" y="12" width="26" height="6" rx="3" fill="${METAL}" ${ow}/>`,
    dagger: (c) => `<path d="M38 8l2 2-14 18-4-4z" fill="${METAL}" ${ow}/><path d="M18 22l8 8" stroke="${c}" stroke-width="4" stroke-linecap="round"/><path d="M20 30l-9 9" stroke="${shade(c, -0.35)}" stroke-width="4" stroke-linecap="round"/>`,
    scythe: (c) => `<path d="M14 44L32 8" stroke="${shade(c, -0.4)}" stroke-width="3.5" stroke-linecap="round"/><path d="M31 9C22 4 10 6 4 14c8-3 18-3 26 1z" fill="${METAL}" ${ow}/><circle cx="31" cy="10" r="3" fill="${c}" ${ow}/>`,
};
// ---------- 防具とお守りの絵（48×48） ----------
// 防具は上着、お守りは紐の付いた袋
function armorArt(id, cls = '') {
    const a = ARMOR_BY_ID[id];
    if (!a) return '';
    const c = EL_BY_ID[a.el].color;
    return `<svg class="art w ${cls}" viewBox="0 0 48 48" aria-hidden="true"><path d="M17 6l-9 5-4 13 6 2 2-6v22h24V20l2 6 6-2-4-13-9-5c-1 4-4 6-7 6s-6-2-7-6z" fill="${c}" ${ow}/><path d="M24 12v30" stroke="${shade(c, -0.35)}" stroke-width="1.6"/><path d="M17 6c1 4 4 6 7 6s6-2 7-6" fill="none" stroke="${shade(c, 0.4)}" stroke-width="1.6"/><rect x="13" y="30" width="7" height="5" rx="1" fill="${shade(c, -0.2)}"/><rect x="28" y="30" width="7" height="5" rx="1" fill="${shade(c, -0.2)}"/></svg>`;
}
function charmArt(id, cls = '') {
    const ch = CHARM_BY_ID[id];
    if (!ch) return '';
    const c = ch.color;
    return `<svg class="art w ${cls}" viewBox="0 0 48 48" aria-hidden="true"><path d="M20 10c-2-4 0-6 4-6s6 2 4 6" fill="none" stroke="${METAL}" stroke-width="2.2"/><path d="M14 16c0-4 4-6 10-6s10 2 10 6v24c0 3-2 4-4 4H18c-2 0-4-1-4-4z" fill="${c}" ${ow}/><path d="M14 18h20" stroke="${shade(c, -0.35)}" stroke-width="2"/><rect x="19" y="23" width="10" height="14" rx="2" fill="#fff" opacity=".85"/><path d="M22 27h4M22 30h4M22 33h4" stroke="${shade(c, -0.4)}" stroke-width="1.4"/></svg>`;
}
function weaponArt(id, cls = '') {
    const w = WEAPON_BY_ID[id];
    if (!w) return '';
    return `<svg class="art w ${cls}" viewBox="0 0 48 48" aria-hidden="true">${WEAPON_ART[w.type](EL_BY_ID[w.el].color)}</svg>`;
}

// ---------- 敵の絵（120×120） ----------
const eye2 = (x1, x2, y, r = 5, c = '#fff') => `<circle cx="${x1}" cy="${y}" r="${r}" fill="${c}"/><circle cx="${x2}" cy="${y}" r="${r}" fill="${c}"/><circle cx="${x1 + 1}" cy="${y + 1}" r="${r * 0.45}" fill="#111"/><circle cx="${x2 + 1}" cy="${y + 1}" r="${r * 0.45}" fill="#111"/>`;
const ENEMY_ART = {
    blob: (c, d) => `<path d="M14 96c-4-30 16-62 46-62s50 32 46 62z" fill="${c}" ${ow}/><path d="M30 50c6-8 16-11 24-10" stroke="${shade(c, 0.5)}" stroke-width="5" fill="none" stroke-linecap="round"/>${eye2(46, 74, 66, 7)}<path d="M50 82q10 6 20 0" stroke="${d}" stroke-width="3" fill="none" stroke-linecap="round"/>`,
    beast: (c, d) => `<path d="M18 98l6-28c-6-8-6-20 2-30l6 6c8-6 20-8 30-6l8-12 6 16c10 6 18 18 16 32l6 22z" fill="${c}" ${ow}/><path d="M20 98h12l-2-12M88 98h12l-4-12" fill="${d}" ${ow}/><path d="M40 70l6 6 4-6 6 6 4-6" stroke="#fff" stroke-width="2.5" fill="none"/>${eye2(42, 70, 54, 5, '#ffe25a')}`,
    golem: (c, d) => `<rect x="30" y="22" width="60" height="44" rx="6" fill="${c}" ${ow}/><rect x="14" y="40" width="20" height="44" rx="5" fill="${d}" ${ow}/><rect x="86" y="40" width="20" height="44" rx="5" fill="${d}" ${ow}/><rect x="34" y="66" width="20" height="32" rx="4" fill="${d}" ${ow}/><rect x="66" y="66" width="20" height="32" rx="4" fill="${d}" ${ow}/><rect x="42" y="36" width="36" height="8" rx="3" fill="#ffd35a"/><path d="M40 56l10-4 8 6 10-6" stroke="${shade(c, -0.4)}" stroke-width="2" fill="none"/>`,
    bird: (c, d) => `<path d="M60 40C40 20 18 28 6 42c16-2 28 4 36 14z" fill="${d}" ${ow}/><path d="M60 40c20-20 42-12 54 2-16-2-28 4-36 14z" fill="${d}" ${ow}/><ellipse cx="60" cy="64" rx="20" ry="26" fill="${c}" ${ow}/><path d="M56 50l8 0-4 8z" fill="#f2b33d" ${ow}/>${eye2(52, 68, 44, 4.5, '#fff')}<path d="M50 90l-4 12M70 90l4 12" stroke="${OUT}" stroke-width="3"/>`,
    ghost: (c, d) => `<path d="M24 104V54a36 36 0 0 1 72 0v50l-12-10-12 10-12-10-12 10-12-10z" fill="${c}" opacity=".9" ${ow}/><ellipse cx="44" cy="56" rx="6" ry="8" fill="#111"/><ellipse cx="76" cy="56" rx="6" ry="8" fill="#111"/><ellipse cx="60" cy="78" rx="7" ry="9" fill="#111" opacity=".75"/>`,
    dummy: () => `<path d="M56 100V20h8v80z" fill="#8a6440" ${ow}/><path d="M30 40h60v8H30z" fill="#8a6440" ${ow}/><path d="M42 52h36l4 34-4 6H42l-4-6z" fill="#c9a46b" ${ow}/><path d="M42 64h36M42 76h36" stroke="#8a6440" stroke-width="2.5"/><circle cx="60" cy="24" r="12" fill="#c9a46b" ${ow}/><path d="M54 22l4 4M58 22l-4 4M62 22l4 4M66 22l-4 4" stroke="#6b4a2a" stroke-width="1.8"/><path d="M40 100h40" stroke="#6b4a2a" stroke-width="6" stroke-linecap="round"/>`,
    knight: (c, d) => `<path d="M40 50h40l6 50H34z" fill="${d}" ${ow}/><path d="M42 18h36v34H42z" fill="${c}" ${ow}/><path d="M42 30h36" stroke="${OUT}" stroke-width="2"/><rect x="48" y="33" width="24" height="5" fill="#111"/><path d="M60 8v10" stroke="${c}" stroke-width="5"/><path d="M96 20l4 0 0 60-4 0z" fill="${METAL}" ${ow}/><path d="M90 78h16" stroke="${d}" stroke-width="5"/><path d="M14 54l20-4 4 30-20 8z" fill="${c}" ${ow}/>`,
    dragon: (c, d) => `<path d="M58 44C40 14 14 20 4 36c14 0 24 6 32 18zM62 44c18-30 44-24 54-8-14 0-24 6-32 18z" fill="${d}" ${ow}/><path d="M34 104c-6-26 4-50 26-54 22 4 32 28 26 54z" fill="${c}" ${ow}/><path d="M60 50c-12-8-14-24-6-34l6 4 6-4c8 10 6 26-6 34z" fill="${c}" ${ow}/><path d="M50 12l-4-8M70 12l4-8" stroke="${OUT}" stroke-width="3" stroke-linecap="round"/>${eye2(54, 66, 30, 3.5, '#ffe25a')}<path d="M48 70h24M46 80h28M48 90h24" stroke="${shade(c, 0.35)}" stroke-width="2.5"/>`,
    eye: (c, d) => `<path d="M60 20c20 0 40 18 48 40-8 22-28 40-48 40S20 82 12 60c8-22 28-40 48-40z" fill="${d}" ${ow}/><circle cx="60" cy="60" r="26" fill="#f3f0e8" ${ow}/><circle cx="60" cy="60" r="15" fill="${c}"/><circle cx="60" cy="60" r="7" fill="#111"/><circle cx="54" cy="54" r="4" fill="#fff"/>` + [0, 1, 2, 3, 4].map((i) => `<path d="M${30 + i * 15} ${i % 2 ? 98 : 102}l${i % 2 ? 2 : -2} 12" stroke="${d}" stroke-width="4" stroke-linecap="round"/>`).join(''),
    bug: (c, d) => `<ellipse cx="60" cy="70" rx="32" ry="24" fill="${c}" ${ow}/><circle cx="60" cy="40" r="14" fill="${d}" ${ow}/><path d="M60 46v48" stroke="${OUT}" stroke-width="2"/>` + [0, 1, 2].map((i) => `<path d="M30 ${60 + i * 12}l-18 ${-6 + i * 8}M90 ${60 + i * 12}l18 ${-6 + i * 8}" stroke="${OUT}" stroke-width="4" stroke-linecap="round"/>`).join('') + `<path d="M54 28l-10-14M66 28l10-14" stroke="${OUT}" stroke-width="3" stroke-linecap="round"/>${eye2(54, 66, 38, 3.5, '#ff5a5a')}`,
    serpent: (c, d) => `<path d="M20 100c0-20 30-18 30-36S24 40 40 24c12-12 34-8 38 6" stroke="${c}" stroke-width="20" fill="none" stroke-linecap="round"/><path d="M20 100c0-20 30-18 30-36S24 40 40 24" stroke="${shade(c, 0.4)}" stroke-width="5" fill="none" stroke-dasharray="4 8"/><path d="M68 20c14-6 32 0 34 12-6 8-22 10-34 4z" fill="${d}" ${ow}/>${eye2(80, 92, 24, 3.5, '#ffe25a')}<path d="M100 34l8 4-8 2" stroke="#e05" stroke-width="2" fill="none"/>`,
};
function enemyArt(shape, el, cls = '', boss = false) {
    const c = EL_BY_ID[el] ? EL_BY_ID[el].color : '#888';
    const body = (ENEMY_ART[shape] || ENEMY_ART.blob)(c, shade(c, -0.35));
    const aura = boss ? `<ellipse cx="60" cy="104" rx="50" ry="8" fill="${c}" opacity=".35"/>` : '<ellipse cx="60" cy="106" rx="40" ry="6" fill="#000" opacity=".15"/>';
    return `<svg class="enemy-art ${cls}" viewBox="0 0 120 120" aria-hidden="true">${aura}${body}</svg>`;
}

// ---------- 人の絵（64×64） ----------
// AI で描いた人物の絵。主人公は選んだ絵を出す
const portraitId = (who) => (who === 'me' ? (state && state.hero) || '' : who);
function personArt(who, cls = '') {
    const p = PEOPLE[who];
    if (!p) return '';
    const pid = portraitId(who);
    if (pid && (self.PORTRAITS || []).includes(pid)) return `<img class="face portrait ${cls}" src="img/people/${pid}.webp?v=${APP_VERSION}" alt="">`;
    if (p.unknown) {
        return `<svg class="face ${cls}" viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" rx="12" fill="#1b1d2a"/><circle cx="32" cy="32" r="16" fill="none" stroke="#8a7cff" stroke-width="2" opacity=".8"/><circle cx="32" cy="32" r="6" fill="#8a7cff"/><circle cx="32" cy="32" r="24" fill="none" stroke="#8a7cff" stroke-width="1" opacity=".4"/></svg>`;
    }
    // 絵がまだ無い人（写真を選ぶ前の主人公）は影だけを出す
    return `<svg class="face ${cls}" viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" rx="12" fill="#2a2d3a"/><circle cx="32" cy="27" r="12" fill="#4a4f63"/><path d="M10 64c2-14 10-21 22-21s20 7 22 21z" fill="#4a4f63"/></svg>`;
}
