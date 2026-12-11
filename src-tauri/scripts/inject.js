(function () {
  "use strict";

  // Run only once in the top-level window (never inside sub-iframes or duplicate evals)
  if (window !== window.top || window.__IG_DM_INITIALIZED__) {
    return;
  }
  window.__IG_DM_INITIALIZED__ = true;

  // Paint the early document background with the system theme. The native window
  // background already matches, but the WebView canvas stays white until a
  // document background is set, which flashes in dark mode while Instagram's
  // stylesheets are still loading.
  (function applySystemThemeBackground() {
    const query = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = () => {
      const root = document.documentElement;
      if (!root) return;
      root.style.setProperty(
        "background-color",
        query.matches ? "#000000" : "#ffffff",
        "important"
      );
    };

    apply();
    if (query.addEventListener) {
      query.addEventListener("change", apply);
    } else if (query.addListener) {
      query.addListener(apply);
    }
    if (!document.documentElement) {
      document.addEventListener("readystatechange", apply, { once: true });
    }
  })();

  // If Instagram redirects to the home feed `/` after logging in, immediately
  // redirect back to `/direct/inbox/` so the app always stays on DM.
  if (window.location.pathname === "/") {
    window.location.replace("https://www.instagram.com/direct/inbox/");
    return;
  }

  const STYLE_ID = "ig-dm-desktop-custom-css";
  const LOGOUT_BTN_ID = "ig-dm-logout-btn";
  const LOGOUT_MODAL_ID = "ig-dm-logout-modal-backdrop";
  const BACK_BTN_ID = "ig-dm-back-btn";
  const ACCOUNT_LOCK_ATTR = "data-ig-dm-account-locked";
  const NOTES_TRAY_ATTR = "data-ig-dm-notes-tray";
  const REPLACED_BACK_ATTR = "data-ig-dm-replaced-back";
  const DOCUMENT_SCROLL_LOCK_ATTR = "data-ig-dm-scroll-locked";
  const STANDALONE_LOGO_ATTR = "data-ig-dm-standalone-logo";

  // Localized labels for the "Your note" bubble that sits at the start of the
  // Notes tray in the DM inbox. Instagram generates obfuscated class names on
  // every build, so the tray is located by its visible/accessible text first.
  const NOTES_TRAY_LABELS = new Set([
    "your note",
    "leave a note",
    "add note",
    "create note",
    "내 노트",
    "노트 남기기",
    "노트 추가",
    "노트 작성",
    "あなたのノート",
    "ノートを残す",
    "ノートを追加",
    "你的笔记",
    "留下笔记",
    "添加笔记",
    "你的便利貼",
    "留下便利貼",
    "新增便利貼",
    "tu nota",
    "dejar una nota",
    "añadir nota",
    "votre note",
    "laisser une note",
    "ajouter une note",
    "deine notiz",
    "hinterlasse eine notiz",
    "notiz hinzufügen",
    "sua nota",
    "deixar uma nota",
    "adicionar nota",
    "la tua nota",
    "lascia una nota",
    "aggiungi nota",
    "ваша заметка",
    "оставить заметку",
    "добавить заметку",
    "ghi chú của bạn",
    "để lại ghi chú",
    "thêm ghi chú",
    "โน้ตของคุณ",
    "ฝากโน้ต",
    "เพิ่มโน้ต",
    "catatan anda",
    "tinggalkan catatan",
    "tambah catatan",
    "notun",
    "not bırak",
    "not ekle",
  ]);

  // Block Instagram's incoming-call ringtone without affecting voice messages or
  // other media. The call modal uses an autoplaying, looping <audio> element.
  try {
    const originalMediaPlay = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () {
      if (this.tagName === "AUDIO" && this.autoplay && this.loop) {
        try {
          this.muted = true;
        } catch (_) {}
        return Promise.resolve();
      }
      return originalMediaPlay.apply(this, arguments);
    };
  } catch (_) {}

  // Cache mapping profile image `src` -> conversation partner display name
  const avatarNameCache = new Map();

  // Localized strings for the Logout button & confirmation modal based on Instagram/browser language
  const LOGOUT_I18N = {
    ko: {
      tooltip: "로그아웃",
      title: "로그아웃 하시겠습니까?",
      desc: "현재 인스타그램 계정에서 로그아웃합니다.",
      confirm: "로그아웃",
      loggingOut: "로그아웃 중...",
      cancel: "취소",
    },
    en: {
      tooltip: "Log out",
      title: "Log out of Instagram?",
      desc: "You will be logged out of your current Instagram account.",
      confirm: "Log out",
      loggingOut: "Logging out...",
      cancel: "Cancel",
    },
    ja: {
      tooltip: "ログアウト",
      title: "Instagramからログアウトしますか？",
      desc: "現在のInstagramアカウントからログアウトします。",
      confirm: "ログアウト",
      loggingOut: "ログアウト中...",
      cancel: "キャンセル",
    },
    zh: {
      tooltip: "退出登录",
      title: "要退出 Instagram 吗？",
      desc: "你将退出当前登录的 Instagram 账户。",
      confirm: "退出登录",
      loggingOut: "正在退出...",
      cancel: "取消",
    },
    "zh-tw": {
      tooltip: "登出",
      title: "要登出 Instagram 嗎？",
      desc: "你將會登出目前的 Instagram 帳號。",
      confirm: "登出",
      loggingOut: "正在登出...",
      cancel: "取消",
    },
    "zh-hk": {
      tooltip: "登出",
      title: "要登出 Instagram 嗎？",
      desc: "你將會登出目前的 Instagram 帳戶。",
      confirm: "登出",
      loggingOut: "正在登出...",
      cancel: "取消",
    },
    es: {
      tooltip: "Salir",
      title: "¿Salir de Instagram?",
      desc: "Se cerrará la sesión de tu cuenta actual de Instagram.",
      confirm: "Salir",
      loggingOut: "Saliendo...",
      cancel: "Cancelar",
    },
    fr: {
      tooltip: "Se déconnecter",
      title: "Se déconnecter d’Instagram ?",
      desc: "Vous serez déconnecté(e) de votre compte Instagram actuel.",
      confirm: "Se déconnecter",
      loggingOut: "Déconnexion...",
      cancel: "Annuler",
    },
    de: {
      tooltip: "Abmelden",
      title: "Bei Instagram abmelden?",
      desc: "Du wirst von deinem aktuellen Instagram-Konto abgemeldet.",
      confirm: "Abmelden",
      loggingOut: "Abmeldung läuft...",
      cancel: "Abbrechen",
    },
    pt: {
      tooltip: "Sair",
      title: "Sair do Instagram?",
      desc: "Você sairá da sua conta atual do Instagram.",
      confirm: "Sair",
      loggingOut: "Saindo...",
      cancel: "Cancelar",
    },
    it: {
      tooltip: "Esci",
      title: "Uscire da Instagram?",
      desc: "Uscirai dal tuo account Instagram attuale.",
      confirm: "Esci",
      loggingOut: "Uscita in corso...",
      cancel: "Annulla",
    },
    ru: {
      tooltip: "Выйти",
      title: "Выйти из Instagram?",
      desc: "Вы выйдете из своего текущего аккаунта Instagram.",
      confirm: "Выйти",
      loggingOut: "Выход...",
      cancel: "Отмена",
    },
    vi: {
      tooltip: "Đăng xuất",
      title: "Đăng xuất khỏi Instagram?",
      desc: "Bạn sẽ đăng xuất khỏi tài khoản Instagram hiện tại.",
      confirm: "Đăng xuất",
      loggingOut: "Đang đăng xuất...",
      cancel: "Hủy",
    },
    th: {
      tooltip: "ออกจากระบบ",
      title: "ออกจากระบบ Instagram ใช่ไหม?",
      desc: "คุณจะออกจากระบบบัญชี Instagram ปัจจุบันของคุณ",
      confirm: "ออกจากระบบ",
      loggingOut: "กำลังออกจากระบบ...",
      cancel: "ยกเลิก",
    },
    id: {
      tooltip: "Keluar",
      title: "Keluar dari Instagram?",
      desc: "Anda akan keluar dari akun Instagram saat ini.",
      confirm: "Keluar",
      loggingOut: "Keluar...",
      cancel: "Batal",
    },
    tr: {
      tooltip: "Çıkış Yap",
      title: "Instagram'dan çıkış yapılsın mı?",
      desc: "Mevcut Instagram hesabınızdan çıkış yapacaksınız.",
      confirm: "Çıkış Yap",
      loggingOut: "Çıkış yapılıyor...",
      cancel: "İptal",
    },
  };

  // Localized tooltip for the back button shown on the standalone Requests pages,
  // which have no global navigation in this app to return to the inbox.
  const BACK_I18N = {
    ko: "뒤로",
    en: "Back",
    ja: "戻る",
    zh: "返回",
    "zh-tw": "返回",
    "zh-hk": "返回",
    es: "Atrás",
    fr: "Retour",
    de: "Zurück",
    pt: "Voltar",
    it: "Indietro",
    ru: "Назад",
    vi: "Quay lại",
    th: "ย้อนกลับ",
    id: "Kembali",
    tr: "Geri",
  };

  const BACK_LABELS = new Set(
    Object.values(BACK_I18N).map((label) => label.toLowerCase())
  );
  BACK_LABELS.add("back");

  // Instagram uses region-specific tags that do not share a base language with
  // the translation bundles above (e.g. `zh-hant` is Traditional Chinese, not
  // Simplified `zh`). Resolve those aliases before the generic base-language
  // fallback.
  const LANGUAGE_ALIASES = {
    "zh-hant": "zh-tw",
    "zh-hant-tw": "zh-tw",
    "zh-hant-hk": "zh-hk",
    "zh-hans": "zh",
    "zh-hans-cn": "zh",
  };

  // Instagram ships the same SVG geometry for every locale, so a stable
  // fragment of `path[d]` identifies a control without depending on any
  // translated aria-label. These signatures come from Instagram's own icon
  // components:
  //   compose        IGDSComposePanoOutlineIcon
  //   audioCall      IGDSCallPanoOutline24Icon
  //   videoCall      IGDSVideoChatPanoOutlineIcon
  //   voiceClip      IGDSMicrophonePanoOutline24Icon
  //   back           IGDSArrowLeftOutline24Svg
  //   accountChevron IGDSChevronUpOutlineIcon
  // Keep each value limited to the distinctive opening coordinates so small
  // path tweaks elsewhere in the icon do not break detection.
  const ICON_PATH_SIGNATURES = {
    compose: "M12.202 3.203",
    audioCall: "M18.227 22.912",
    videoCall: "17.999 9.146",
    voiceClip: "M19.5 10.671",
    back: "M22 11H4.414",
    accountChevron: "M21 17.502",
  };

  /**
   * Returns a selector for the `<path>` nodes carrying the named icon. This
   * deliberately has no `:has()` so it also works in older WKWebView versions
   * (macOS 11/12) where `:has()` is unavailable in `querySelector`.
   */
  function iconPathMatch(name) {
    const signature = ICON_PATH_SIGNATURES[name];
    return signature ? `path[d*="${signature}"]` : "";
  }

  /**
   * Returns true when an SVG contains the named icon signature. Using
   * `path[d]` rather than aria-label keeps this independent of the UI language.
   */
  function svgHasIconPath(svg, name) {
    const signature = ICON_PATH_SIGNATURES[name];
    if (!signature || !svg || typeof svg.querySelectorAll !== "function") {
      return false;
    }
    const paths = svg.querySelectorAll("path[d]");
    for (let i = 0; i < paths.length; i++) {
      const d = paths[i].getAttribute("d");
      if (d && d.indexOf(signature) !== -1) return true;
    }
    return false;
  }

  /**
   * Returns the interactive element that owns an icon SVG.
   */
  function iconOwner(svg) {
    return (
      (svg.closest && svg.closest('button, [role="button"], a')) || svg
    );
  }

  // Visible "Message requests" / "Hidden requests" header titles. Instagram
  // generates obfuscated class names on every build, so the header is located
  // by visible text and layout structure instead of class names.
  const REQUESTS_TITLE_LABELS = new Set([
    "message requests",
    "message request",
    "hidden requests",
    "hidden request",
    "메시지 요청",
    "숨겨진 요청",
  ]);

  /**
   * Resolves the current UI language from Instagram's `<html lang="...">`
   * attribute (user's Instagram language setting) with fallback to `navigator.language`.
   */
  function getPageLanguage() {
    const rawLang = (
      (document.documentElement && document.documentElement.getAttribute("lang")) ||
      navigator.language ||
      "en"
    )
      .trim()
      .toLowerCase();

    if (LOGOUT_I18N[rawLang] || BACK_I18N[rawLang]) {
      return rawLang;
    }

    const alias = LANGUAGE_ALIASES[rawLang];
    if (alias && (LOGOUT_I18N[alias] || BACK_I18N[alias])) {
      return alias;
    }

    const baseLang = rawLang.split("-")[0];
    if (LOGOUT_I18N[baseLang] || BACK_I18N[baseLang]) {
      return baseLang;
    }

    return "en";
  }

  /**
   * Resolves the localized Logout string bundle matching the user's language setting.
   */
  function getLogoutStrings() {
    return LOGOUT_I18N[getPageLanguage()] || LOGOUT_I18N.en;
  }

  /**
   * Resolves the localized "Back" label matching the user's language setting.
   */
  function getBackLabel() {
    return BACK_I18N[getPageLanguage()] || BACK_I18N.en;
  }

  // Selectors that only exist in the global Instagram navigation bar / sidebar
  const GLOBAL_NAV_SELECTORS = [
    'a[href="/explore/"]',
    'a[href="/reels/"]',
    'svg[aria-label="Explore"]',
    'svg[aria-label="Reels"]',
    'svg[aria-label="Home"]',
    'svg[aria-label="Also from Meta"]',
    'svg[aria-label="Meta의 다른 앱"]',
    'svg[aria-label="탐색 탭"]',
    'svg[aria-label="릴스"]',
    'svg[aria-label="홈"]',
    'a[href*="threads.net"]',
    'a[href*="threads.com"]',
  ].join(", ");

  // Localized labels are only a fallback for when Instagram changes icon
  // geometry. Primary detection uses ICON_PATH_SIGNATURES above, which works
  // for every locale.
  const CALL_AND_VOICE_LABELS = new Set([
    // English
    "audio call",
    "voice call",
    "video call",
    "voice clip",
    "voice message",
    // Korean
    "음성 통화",
    "음성통화",
    "영상 통화",
    "영상통화",
    "음성 클립",
    "음성클립",
    "음성 메시지",
    "음성메시지",
    // Japanese
    "音声通話",
    "ビデオ通話",
    "ボイスクリップ",
    "音声クリップ",
    // Simplified Chinese
    "语音通话",
    "视频通话",
    "语音片段",
    "语音消息",
    // Traditional Chinese
    "語音通話",
    "視訊通話",
    "語音片段",
    "語音訊息",
    // Spanish
    "llamada de audio",
    "llamada de voz",
    "videollamada",
    "clip de voz",
    "mensaje de voz",
    // French
    "appel audio",
    "appel vocal",
    "appel vidéo",
    "clip vocal",
    "message vocal",
    // German
    "sprachanruf",
    "videoanruf",
    "sprachclip",
    "sprachnachricht",
    // Portuguese
    "ligação de áudio",
    "chamada de áudio",
    "ligação de vídeo",
    "chamada de vídeo",
    "clipe de voz",
    "mensagem de voz",
    // Italian
    "chiamata audio",
    "chiamata vocale",
    "videochiamata",
    "clip vocale",
    "messaggio vocale",
    // Russian
    "аудиозвонок",
    "голосовой звонок",
    "видеозвонок",
    "голосовой клип",
    "голосовое сообщение",
    // Vietnamese
    "gọi thoại",
    "gọi video",
    "đoạn clip thoại",
    "tin nhắn thoại",
    // Thai
    "โทรด้วยเสียง",
    "โทรวิดีโอ",
    "คลิปเสียง",
    "ข้อความเสียง",
    // Indonesian
    "panggilan audio",
    "panggilan suara",
    "panggilan video",
    "klip suara",
    "pesan suara",
    // Turkish
    "sesli arama",
    "görüntülü arama",
    "sesli klip",
    "sesli mesaj",
  ]);

  // Path-only selector used by the JS fallback. It has no `:has()` so it also
  // works in older WKWebView versions (macOS 11/12).
  const CALL_AND_VOICE_PATH_SELECTORS = [
    "audioCall",
    "videoCall",
    "voiceClip",
  ]
    .map(iconPathMatch)
    .join(", ");

  function normalizeAriaLabel(value) {
    return (value || "").replace(/\s+/g, " ").trim().toLowerCase();
  }

  /**
   * Builds direct button selectors (no nested `:has()`) for the CSS rule.
   * CSS `:has()` cannot be nested, so these target `path[d]` directly instead
   * of wrapping a second `:has()` around the SVG.
   */
  function iconControlSelector(iconSelector) {
    // Conversation rows may show a call icon in the message preview. Never
    // hide the row itself; only the standalone control that owns the icon.
    const notThreadRow =
      ':not(:has(abbr, time, a[href^="/direct/t/"]))';
    return [
      `button${notThreadRow}:has(${iconSelector})`,
      `[role="button"]${notThreadRow}:not(:has([role="button"])):has(${iconSelector})`,
      `a[role="button"]${notThreadRow}:has(${iconSelector})`,
    ].join(", ");
  }

  const CALL_AND_VOICE_BUTTON_SELECTORS = [
    "audioCall",
    "videoCall",
    "voiceClip",
  ]
    .map((name) => iconControlSelector(iconPathMatch(name)))
    .join(", ");

  // Localized labels for the DM inbox "New message" control. The compose icon
  // path remains the primary signal, so these only matter during icon changes.
  const COMPOSE_ARIA_LABELS = [
    'svg[aria-label="New message"]',
    'svg[aria-label="New Message"]',
    'svg[aria-label="새로운 메시지"]',
    'svg[aria-label="新規メッセージ"]',
    'svg[aria-label="新消息"]',
    'svg[aria-label="新訊息"]',
    'svg[aria-label="Nuevo mensaje"]',
    'svg[aria-label="Nouveau message"]',
    'svg[aria-label="Neue Nachricht"]',
    'svg[aria-label="Nova mensagem"]',
    'svg[aria-label="Nuovo messaggio"]',
    'svg[aria-label="Новое сообщение"]',
    'svg[aria-label="Tin nhắn mới"]',
    'svg[aria-label="ข้อความใหม่"]',
    'svg[aria-label="Pesan baru"]',
    'svg[aria-label="Yeni mesaj"]',
  ];

  const CUSTOM_CSS = `
    /* ==========================================================================
       1. Zero Out Global Sidebar/Bottom-Bar Variables & Hide Global Nav
       ========================================================================== */

    :root,
    html,
    body,
    * {
      --nav-narrow-width: 0px !important;
      --nav-medium-width: 0px !important;
      --nav-wide-width: 0px !important;
      --mobile-nav-height: 0px !important;
      scrollbar-width: none !important;
      -ms-overflow-style: none !important;
    }

    /* Older WebKit builds (macOS 11-14) ignore the scrollbar-width property,
       and macOS users who choose "Show scroll bars: Always" get
       layout-consuming scrollbars. Hide WebKit scrollbars as well so one
       appearing mid-scroll never changes the content width or shifts the DM
       layout. */
    ::-webkit-scrollbar {
      width: 0px !important;
      height: 0px !important;
      display: none !important;
    }

    [data-ig-dm-hidden-nav="true"],
    nav[role="navigation"]:not(main[role="main"] *),
    footer[role="contentinfo"],
    footer {
      display: none !important;
      width: 0px !important;
      min-width: 0px !important;
      max-width: 0px !important;
      height: 0px !important;
      min-height: 0px !important;
      max-height: 0px !important;
      flex: 0 0 0px !important;
      margin: 0px !important;
      padding: 0px !important;
      border: none !important;
      overflow: hidden !important;
      pointer-events: none !important;
    }

    /* Hide Audio Call, Video Call, and Voice Message buttons. The first rule
       is a fast path based on icon geometry; the second is the JS fallback and
       stays valid on WebKit versions without :has() support. */
    ${CALL_AND_VOICE_BUTTON_SELECTORS} {
      display: none !important;
      width: 0px !important;
      min-width: 0px !important;
      max-width: 0px !important;
      height: 0px !important;
      margin: 0px !important;
      padding: 0px !important;
      overflow: hidden !important;
      pointer-events: none !important;
    }

    [data-ig-dm-hidden-feature="true"] {
      display: none !important;
      width: 0px !important;
      min-width: 0px !important;
      max-width: 0px !important;
      height: 0px !important;
      margin: 0px !important;
      padding: 0px !important;
      overflow: hidden !important;
      pointer-events: none !important;
    }

    /* Hide mobile/web "Use the App" promotional banners outside main */
    div[role="banner"]:not(main[role="main"] *):has(
      a[href*="applink.instagram.com"],
      a[href*="play.google.com"],
      a[href*="itunes.apple.com"]
    ) {
      display: none !important;
    }

    /* ==========================================================================
       2. Expand Primary DM Layout to Full Window Width (Preserve Natural Heights)
       ========================================================================== */

    html,
    body {
      /* The 100vw unit includes the vertical scrollbar width, so it can itself
         introduce horizontal overflow. 100% is relative to the viewport minus
         any scrollbar and keeps the shell flush with the window. */
      width: 100% !important;
      max-width: 100% !important;
      height: 100vh !important;
      margin: 0px !important;
      padding: 0px !important;
      overflow-x: hidden !important;
    }

    /* The DM app is a single-screen shell with its own inner scrollers. Once
       the shell is mounted, lock the document scroller so momentum at the end
       of a thread list or message history cannot chain to <body>. Without
       this the whole UI can drift upward and a page scrollbar appears.
       Login and standalone post pages keep normal document scrolling. */
    html[${DOCUMENT_SCROLL_LOCK_ATTR}="true"] {
      height: 100vh !important;
      max-height: 100vh !important;
      overflow: hidden !important;
      /* Newer WebKit: clip makes the root a non-scroll container entirely, so
         even focus/scrollIntoView cannot offset the whole page. Older WebKit
         ignores this and keeps the hidden fallback above. */
      overflow: clip !important;
      overscroll-behavior: none !important;
    }

    /* Fixing <body> to the viewport removes its overflow from the document
       scroll range, which also defeats programmatic scrollIntoView offsets. */
    html[${DOCUMENT_SCROLL_LOCK_ATTR}="true"] body {
      position: fixed !important;
      top: 0px !important;
      right: 0px !important;
      bottom: 0px !important;
      left: 0px !important;
      width: 100% !important;
      height: 100vh !important;
      max-height: 100vh !important;
      margin: 0px !important;
      padding: 0px !important;
      overflow: hidden !important;
      overflow: clip !important;
      overscroll-behavior: none !important;
    }

    html[${DOCUMENT_SCROLL_LOCK_ATTR}="true"] * {
      overscroll-behavior: contain !important;
    }

    [data-ig-dm-main-ancestor="true"],
    div:has(main[role="main"]),
    section:has(main[role="main"]) {
      margin-left: 0px !important;
      margin-right: 0px !important;
      padding-left: 0px !important;
      padding-right: 0px !important;
      padding-bottom: 0px !important;
      left: 0px !important;
      inset-inline-start: 0px !important;
      width: 100% !important;
      max-width: 100% !important;
      box-sizing: border-box !important;
    }

    main[role="main"] {
      flex: 1 1 auto !important;
      width: 100% !important;
      min-width: 0px !important;
      max-width: 100% !important;
      height: 100vh !important;
      margin: 0px !important;
      padding: 0px !important;
    }

    /* ==========================================================================
       2b. Hidden Titlebar: Leave Room for the Traffic Lights on the Left Rail
       ========================================================================== */

    /* The main window uses an overlay titlebar with no title text, so the
       macOS window controls float above the DM rail. Push the rail's inner
       content down instead of the rail itself, so its divider still starts at
       the window edge; the empty strip is also the window drag handle. */
    main[role="main"] div[role="navigation"] > div:first-child {
      padding-top: 20px !important;
      box-sizing: border-box !important;
    }

    /* Standalone Instagram pages (story viewer, posts, reels) keep their own
       top-left wordmark. In this overlay-titlebar window it sits underneath
       the traffic lights, so move the marked logo link down a little. */
    [${STANDALONE_LOGO_ATTR}="true"] {
      position: relative !important;
      top: 20px !important;
    }

    /* ==========================================================================
       3. DM Conversation List: Disable Story Ring Click Hijack & Show Compact Name
       ========================================================================== */

    [data-ig-dm-thread-row="true"] {
      pointer-events: auto !important;
      cursor: pointer !important;
    }

    [data-ig-dm-thread-row="true"] *,
    main[role="main"] div[role="navigation"] [role="button"] [role="button"],
    main[role="main"] div[role="navigation"] [role="button"] canvas,
    main[role="main"] div[role="navigation"] [role="button"] img,
    main[role="main"] [role="button"] [role="button"]:has(img, canvas),
    main[role="main"] [role="button"] canvas {
      pointer-events: none !important;
    }

    /* The rules above also disabled the conversation row's "More options" (⋯)
       button, because it is nested inside the row. Keep icon/menu action
       buttons interactive so their dropdown can open, while the avatar/story
       ring (img/canvas) remains click-through to the row. */
    [data-ig-dm-thread-row="true"] :is([role="button"], button)[aria-haspopup],
    [data-ig-dm-thread-row="true"] :is([role="button"], button)[aria-haspopup] *,
    [data-ig-dm-thread-row="true"] :is([role="button"], button):has(svg):not(:has(img, canvas)),
    [data-ig-dm-thread-row="true"] :is([role="button"], button):has(svg):not(:has(img, canvas)) *,
    main[role="main"] div[role="navigation"] [role="button"] :is([role="button"], button)[aria-haspopup],
    main[role="main"] div[role="navigation"] [role="button"] :is([role="button"], button)[aria-haspopup] *,
    main[role="main"] div[role="navigation"] [role="button"] :is([role="button"], button):has(svg):not(:has(img, canvas)),
    main[role="main"] div[role="navigation"] [role="button"] :is([role="button"], button):has(svg):not(:has(img, canvas)) * {
      pointer-events: auto !important;
    }

    /* Stack avatar and partner name vertically when in narrow (< 900px) compact mode */
    [data-ig-dm-thread-row="true"][data-ig-dm-compact="true"] {
      display: flex !important;
      flex-direction: column !important;
      align-items: center !important;
      justify-content: center !important;
      padding-top: 6px !important;
      padding-bottom: 6px !important;
    }

    .ig-dm-compact-name {
      display: none;
      font-size: 11px;
      font-weight: 500;
      line-height: 1.25;
      color: rgb(var(--ig-primary-text, 245, 245, 245));
      text-align: center;
      max-width: 78px;
      margin: 4px auto 0 auto;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      pointer-events: none !important;
      user-select: none;
    }

    [data-ig-dm-compact="true"] .ig-dm-compact-name {
      display: block !important;
    }

    /* ==========================================================================
       4. In-App Logout Button & Confirmation Modal Styles
       ========================================================================== */

    #${LOGOUT_BTN_ID} {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 32px;
      height: 32px;
      margin-left: 6px;
      padding: 0;
      border: none;
      border-radius: 8px;
      background: transparent;
      color: rgb(var(--ig-primary-icon, 245, 245, 245));
      cursor: pointer;
      transform-origin: center;
      /* Keep the press dim instant, like Instagram's icon buttons. */
      transition: transform 0.15s ease-out;
      flex-shrink: 0;
    }

    /* Match Instagram's "New message" hover: no background, icon grows slightly. */
    #${LOGOUT_BTN_ID}:hover {
      background-color: transparent;
      opacity: 1;
      transform: scale(1.05);
    }

    #${LOGOUT_BTN_ID}:active {
      /* Match Instagram's IGDSIconButton press state (xcdnw81:active). */
      opacity: 0.5;
    }

    #${LOGOUT_MODAL_ID} {
      --ig-dm-logout-surface: 255, 255, 255;
      --ig-dm-logout-dim: 13, 16, 20;
      position: fixed;
      inset: 0;
      z-index: 999999;
      display: flex;
      align-items: center;
      justify-content: center;
      /* 70.3% of rgb(13,16,20) over white composites to rgb(85,87,90). */
      background-color: rgba(var(--ig-dm-logout-dim), 0.703);
      font-family: -apple-system, BlinkMacSystemFont, Helvetica, Arial, sans-serif;
    }

    @media (prefers-color-scheme: dark) {
      #${LOGOUT_MODAL_ID} {
        --ig-dm-logout-surface: 33, 35, 40;
      }
    }

    .ig-dm-logout-dialog {
      width: 280px;
      background-color: rgb(var(--ig-dm-logout-surface));
      color: rgb(var(--ig-primary-text, 245, 245, 245));
      border-radius: 12px;
      overflow: hidden;
      text-align: center;
      box-shadow: 0 12px 32px rgba(0, 0, 0, 0.45);
    }

    .ig-dm-logout-title {
      padding: 22px 20px 8px;
      font-size: 16px;
      font-weight: 600;
    }

    .ig-dm-logout-desc {
      padding: 0 20px 20px;
      font-size: 13px;
      color: rgb(var(--ig-secondary-text, 168, 168, 168));
    }

    .ig-dm-logout-action {
      display: block;
      width: 100%;
      padding: 13px 16px;
      border: none;
      border-top: 1px solid rgba(128, 128, 128, 0.22);
      background: transparent;
      font-size: 14px;
      cursor: pointer;
    }

    .ig-dm-logout-action:hover {
      background-color: rgba(128, 128, 128, 0.12);
    }

    .ig-dm-logout-confirm {
      color: #ed4956;
      font-weight: 700;
    }

    .ig-dm-logout-cancel {
      color: rgb(var(--ig-primary-text, 245, 245, 245));
      font-weight: 400;
    }

    /* ==========================================================================
       5. Single-Account Mode: Non-Clickable DM Header Username
       ========================================================================== */

    [data-ig-dm-account-locked="true"],
    [data-ig-dm-account-locked="true"]:hover,
    [data-ig-dm-account-locked="true"]:active,
    [data-ig-dm-account-locked="true"]:focus,
    [data-ig-dm-account-locked="true"]:focus-visible,
    [data-ig-dm-account-locked="true"] *,
    [data-ig-dm-account-locked="true"]:hover *,
    [data-ig-dm-account-locked="true"]:active *,
    [data-ig-dm-account-locked="true"]:focus *,
    [data-ig-dm-account-locked="true"]:focus-visible * {
      background-color: transparent !important;
      box-shadow: none !important;
      color: rgb(var(--ig-primary-text, 245, 245, 245)) !important;
      cursor: default !important;
      opacity: 1 !important;
      outline: none !important;
      text-decoration: none !important;
      -webkit-tap-highlight-color: transparent !important;
      -webkit-text-fill-color: rgb(var(--ig-primary-text, 245, 245, 245)) !important;
    }

    [data-ig-dm-account-locked="true"]::before,
    [data-ig-dm-account-locked="true"]::after,
    [data-ig-dm-account-locked="true"] *::before,
    [data-ig-dm-account-locked="true"] *::after {
      background-color: transparent !important;
      box-shadow: none !important;
      opacity: 1 !important;
    }

    [data-ig-dm-account-locked="true"] svg {
      display: none !important;
    }

    /* ==========================================================================
       6. Hide Incoming Audio/Video Call Modal
       ========================================================================== */

    /* The incoming call modal is the only dialog with an autoplaying/looping ringtone. */
    div[role="dialog"][aria-modal="true"]:has(audio[autoplay][loop]),
    [data-ig-dm-call-suppressed="true"] {
      display: none !important;
    }

    audio[autoplay][loop] {
      display: none !important;
    }

    /* ==========================================================================
       7. Hide the Instagram Notes Tray in the DM Inbox
       ========================================================================== */

    [${NOTES_TRAY_ATTR}="true"] {
      display: none !important;
      height: 0px !important;
      min-height: 0px !important;
      max-height: 0px !important;
      margin: 0px !important;
      padding: 0px !important;
      border: none !important;
      overflow: hidden !important;
      pointer-events: none !important;
    }

    /* ==========================================================================
       8. Back Button for the Standalone Requests Pages
       ========================================================================== */

    /* The Requests header already has a mobile-style back control that only
       moves inside Requests. Replace it with our inbox back button in the
       same flex slot so it never overlaps the "Message requests" title and
       stays vertically centered with it. */
    [${REPLACED_BACK_ATTR}="true"] {
      display: none !important;
    }

    #${BACK_BTN_ID} {
      position: static;
      flex: 0 0 auto;
      align-self: center;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 40px;
      height: 40px;
      margin: 0;
      margin-inline-end: 8px;
      padding: 0;
      border: none;
      border-radius: 50%;
      background: transparent;
      color: rgb(var(--ig-primary-icon, 0, 0, 0));
      cursor: pointer;
      transform-origin: center;
      transition: transform 0.15s ease-out, opacity 0.15s ease-out;
    }

    #${BACK_BTN_ID}:hover {
      transform: scale(1.05);
    }

    #${BACK_BTN_ID}:active {
      opacity: 0.7;
    }
  `;

  /**
   * Returns `true` if a URL is allowed to remain inside the DM app webview:
   * - `/direct/*` (DM inbox & threads)
   * - `/p/*`, `/reel/*`, `/reels/*`, `/stories/*`, `/tv/*` (shared Post/Reel/Story popups)
   * - Authentication & internal paths (`/accounts/*`, `/challenge/*`, `/common/*`, `.php`, etc.)
   */
  function isAllowedInAppUrl(urlObj) {
    if (!urlObj) return true;
    const host = (urlObj.hostname || "").toLowerCase();
    if (host !== "instagram.com" && !host.endsWith(".instagram.com")) {
      return false;
    }
    if (host === "l.instagram.com") {
      return false;
    }

    const p = (urlObj.pathname || "/").toLowerCase();
    if (
      p === "/__ig_dm_logout__" ||
      p.endsWith(".php") ||
      p.startsWith("/direct") ||
      p.startsWith("/p/") ||
      p.startsWith("/reel/") ||
      p.startsWith("/reels/") ||
      p.startsWith("/stories/") ||
      p.startsWith("/tv/") ||
      p.startsWith("/accounts") ||
      p.startsWith("/challenge") ||
      p.startsWith("/consent") ||
      p.startsWith("/two_factor") ||
      p.startsWith("/paid_ads") ||
      p.startsWith("/common/") ||
      p.startsWith("/qp/") ||
      p.startsWith("/web/") ||
      p.startsWith("/session/") ||
      p.startsWith("/fxcal") ||
      p.startsWith("/oauth")
    ) {
      return true;
    }

    // User profile URLs on Instagram have a single path segment (`/<username>/` or `/<username>`).
    // Any multi-segment internal path (2+ segments) that is not `/explore/` is allowed in-app.
    const segments = p.split("/").filter(Boolean);
    if (segments.length >= 2 && segments[0] !== "explore") {
      return true;
    }

    return false;
  }

  function openExternally(targetUrl) {
    try {
      window.open(targetUrl, "_blank", "noopener,noreferrer");
    } catch (_) {
      window.location.assign(targetUrl);
    }
  }

  function getCookie(name) {
    const match = document.cookie.match(
      new RegExp("(?:^|;\\s*)" + name + "=([^;]*)")
    );
    return match ? decodeURIComponent(match[1]) : "";
  }

  async function executeLogout() {
    try {
      const csrfToken = getCookie("csrftoken");
      await fetch("https://www.instagram.com/api/v1/web/accounts/logout/ajax/", {
        method: "POST",
        headers: {
          "X-CSRFToken": csrfToken,
          "X-IG-App-ID": "936619743392459",
          "X-Requested-With": "XMLHttpRequest",
          "Content-Type": "application/x-www-form-urlencoded",
        },
        credentials: "include",
      });
    } catch (_) {}

    try {
      window.localStorage.clear();
      window.sessionStorage.clear();
    } catch (_) {}

    window.location.replace("https://www.instagram.com/__ig_dm_logout__");
  }

  // Lets the native "OnlyDM > Log Out" menu item reuse this same
  // server-side logout + storage clear flow instead of only wiping local cookies.
  window.__IG_DM_LOGOUT__ = executeLogout;

  /**
   * Opens the localized in-app Logout confirmation dialog matching the user's language setting.
   */
  function showLogoutModal() {
    if (document.getElementById(LOGOUT_MODAL_ID)) return;

    const i18n = getLogoutStrings();
    const backdrop = document.createElement("div");
    backdrop.id = LOGOUT_MODAL_ID;
    backdrop.innerHTML = `
      <div class="ig-dm-logout-dialog" role="dialog" aria-modal="true">
        <div class="ig-dm-logout-title"></div>
        <div class="ig-dm-logout-desc"></div>
        <button type="button" class="ig-dm-logout-action ig-dm-logout-confirm"></button>
        <button type="button" class="ig-dm-logout-action ig-dm-logout-cancel"></button>
      </div>
    `;

    const titleEl = backdrop.querySelector(".ig-dm-logout-title");
    const descEl = backdrop.querySelector(".ig-dm-logout-desc");
    const confirmBtn = backdrop.querySelector(".ig-dm-logout-confirm");
    const cancelBtn = backdrop.querySelector(".ig-dm-logout-cancel");

    titleEl.textContent = i18n.title;
    descEl.textContent = i18n.desc;
    confirmBtn.textContent = i18n.confirm;
    cancelBtn.textContent = i18n.cancel;

    confirmBtn.addEventListener("click", () => {
      // Keep the button label unchanged; disabling it is enough to prevent
      // duplicate logout requests while the redirect is in progress.
      confirmBtn.disabled = true;
      executeLogout();
    });

    cancelBtn.addEventListener("click", () => {
      backdrop.remove();
    });

    backdrop.addEventListener("click", (e) => {
      if (e.target === backdrop) {
        backdrop.remove();
      }
    });

    document.body.appendChild(backdrop);
  }

  /**
   * Finds the "New message" compose button in the DM left panel header across all languages.
   */
  function findComposeButton() {
    // 1. Primary: the pencil-in-square compose icon. Its path is identical in
    // every Instagram locale, unlike the aria-label. Search the DM left rail
    // first so a compose icon from an unrelated dialog is never preferred.
    const mainEl = document.querySelector('main[role="main"]');
    const dmNav = mainEl
      ? mainEl.querySelector('div[role="navigation"]') || mainEl
      : null;
    const composePaths = iconPathMatch("compose");

    const findComposeSvg = (root, requireHeaderPosition) => {
      if (!root) return null;
      const paths = root.querySelectorAll(composePaths);
      for (let i = 0; i < paths.length; i++) {
        const svg = paths[i].closest("svg");
        if (!svg) continue;

        const rect = svg.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) continue;
        if (requireHeaderPosition && (rect.top < 0 || rect.top > 110)) continue;
        return svg;
      }
      return null;
    };

    const headerSvg = findComposeSvg(dmNav, true);
    if (headerSvg) return iconOwner(headerSvg);

    // 2. The rail structure may differ in narrow layouts; accept any visible
    // compose icon before falling back to translated labels.
    const anySvg = findComposeSvg(document, false);
    if (anySvg) return iconOwner(anySvg);

    // 3. Last resort: localized aria-labels.
    const byLabel = document.querySelector(COMPOSE_ARIA_LABELS.join(", "));
    return byLabel
      ? byLabel.closest('[role="button"], button, a')
      : null;
  }

  /**
   * Injects the Logout icon button into the DM left header (right next to the
   * "New message" icon button) when on `/direct/*`, and keeps its tooltip synced
   * with the user's active language.
   */
  function ensureLogoutButton() {
    if (!window.location.pathname.startsWith("/direct")) {
      const existing = document.getElementById(LOGOUT_BTN_ID);
      if (existing) existing.remove();
      return;
    }

    const i18n = getLogoutStrings();
    const existingBtn = document.getElementById(LOGOUT_BTN_ID);
    if (existingBtn) {
      if (existingBtn.title !== i18n.tooltip) {
        existingBtn.title = i18n.tooltip;
        existingBtn.setAttribute("aria-label", i18n.tooltip);
      }
      return;
    }

    const composeBtn = findComposeButton();
    if (!composeBtn || !composeBtn.parentElement) return;

    const headerActionContainer = composeBtn.parentElement;
    headerActionContainer.style.setProperty("display", "flex", "important");
    headerActionContainer.style.setProperty("align-items", "center", "important");
    // Instagram turns this wrapper full-width in its narrow layouts. Centering keeps
    // the New message + logout pair in the middle of the header instead of at its left edge.
    headerActionContainer.style.setProperty("justify-content", "center", "important");

    const logoutBtn = document.createElement("button");
    logoutBtn.id = LOGOUT_BTN_ID;
    logoutBtn.type = "button";
    logoutBtn.title = i18n.tooltip;
    logoutBtn.setAttribute("aria-label", i18n.tooltip);
    logoutBtn.innerHTML = `
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
        <polyline points="16 17 21 12 16 7" />
        <line x1="21" y1="12" x2="9" y2="12" />
      </svg>
    `;

    logoutBtn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      showLogoutModal();
    });

    headerActionContainer.appendChild(logoutBtn);
  }

  /**
   * Returns true on the standalone message-requests pages, where Instagram
   * hides the DM chat tabs and this app also hides the global navigation. That
   * combination otherwise leaves no visible way back to the inbox.
   */
  function isRequestsPage() {
    const path = window.location.pathname.toLowerCase();
    return path === "/direct/requests" || path.startsWith("/direct/requests/");
  }

  // Grace period before a floating back button may appear when the Requests
  // header has not rendered yet. Loading should not show the arrow.
  const REQUESTS_FALLBACK_GRACE_MS = 4000;
  let requestsFallbackStartedAt = 0;
  let requestsFallbackTimerId = null;

  /**
   * Picks the page a Requests back button should return to: the requests list
   * for hidden requests, and the DM inbox for the requests list itself.
   */
  function getRequestsBackTarget() {
    const path = window.location.pathname.toLowerCase();
    if (path.startsWith("/direct/requests/hidden")) {
      return "https://www.instagram.com/direct/requests/";
    }
    return "https://www.instagram.com/direct/inbox/";
  }

  /**
   * Returns true when a button carries Instagram's "Back" (arrow-left) icon.
   * The icon geometry is checked first so this works for every locale; the
   * localized label is only a fallback for icon changes.
   */
  function isNativeBackButton(el) {
    if (!el || el.id === BACK_BTN_ID || el.id === LOGOUT_BTN_ID) return false;
    if (el.querySelector("img, canvas")) return false;

    const svgs = el.querySelectorAll("svg");

    for (let i = 0; i < svgs.length; i++) {
      if (svgHasIconPath(svgs[i], "back")) return true;
    }

    const btnLabel = (
      el.getAttribute("aria-label") || el.getAttribute("title") || ""
    )
      .trim()
      .toLowerCase();
    if (BACK_LABELS.has(btnLabel)) return true;

    if (svgs.length === 0) return false;

    for (let i = 0; i < svgs.length; i++) {
      const svg = svgs[i];
      const titleEl = svg.querySelector("title");
      const labels = [
        svg.getAttribute("alt"),
        svg.getAttribute("aria-label"),
        svg.getAttribute("title"),
        titleEl ? titleEl.textContent : "",
      ]
        .filter(Boolean)
        .map((label) => label.trim().toLowerCase());

      for (let j = 0; j < labels.length; j++) {
        if (BACK_LABELS.has(labels[j])) return true;
      }
    }

    return false;
  }

  /**
   * Finds Instagram's built-in Requests back control (mobile navigation button)
   * near the top-left of the left rail. Returns null when it is not rendered.
   */
  function findNativeRequestsBackButton(mainEl) {
    const candidates = mainEl.querySelectorAll('button, [role="button"]');
    // Measure relative to <main>: before the global nav is hidden, the rail
    // is offset by the sidebar width, so absolute viewport coordinates would
    // miss the button on the first pass after a navigation.
    const mainRect = mainEl.getBoundingClientRect();

    for (let i = 0; i < candidates.length; i++) {
      const el = candidates[i];
      if (el.id === BACK_BTN_ID || el.id === LOGOUT_BTN_ID) continue;

      const rect = el.getBoundingClientRect();
      if (rect.width < 24 || rect.height < 24) continue;
      if (rect.top - mainRect.top > 170 || rect.left - mainRect.left > 200) continue;
      if (!isNativeBackButton(el)) continue;

      return el;
    }

    return null;
  }

  /**
   * Walks up from the Requests title (or its native back button) to the section
   * header row: a left-edge flex row with a title, 36-84px tall and at most
   * left-rail width (so the right-pane header is never mistaken for it).
   */
  function walkUpToRequestsHeader(startEl, mainEl) {
    let el = startEl;
    // Measure relative to <main> (see findNativeRequestsBackButton).
    const mainRect = mainEl.getBoundingClientRect();

    for (let depth = 0; el && el !== mainEl && el !== document.body && depth < 12; depth++) {
      const style = window.getComputedStyle(el);
      const rect = el.getBoundingClientRect();

      if (
        style.display === "flex" &&
        style.flexDirection === "row" &&
        rect.height >= 36 &&
        rect.height <= 84 &&
        rect.width >= 180 &&
        rect.width <= 600 &&
        rect.top - mainRect.top < 170 &&
        rect.left - mainRect.left <= 50
      ) {
        return el;
      }

      el = el.parentElement;
    }

    return null;
  }

  /**
   * Finds the Requests section header from the visible title text, falling back
   * to the bold headline at the top-left of the left rail so non-English
   * titles still resolve without knowing their translations.
   */
  function findRequestsHeaderByTitle(mainEl) {
    const texts = mainEl.querySelectorAll("span, div, h1, h2, h3");
    // Measure relative to <main> (see findNativeRequestsBackButton).
    const mainRect = mainEl.getBoundingClientRect();

    for (let i = 0; i < texts.length; i++) {
      const el = texts[i];
      if (el.querySelector("button, a[href], input, textarea")) continue;

      const text = (el.textContent || "").trim();
      if (!REQUESTS_TITLE_LABELS.has(text.toLowerCase())) continue;

      const rect = el.getBoundingClientRect();
      if (rect.width < 1 || rect.height < 1) continue;
      if (rect.top - mainRect.top > 170 || rect.left - mainRect.left > 200) continue;

      const header = walkUpToRequestsHeader(el, mainEl);
      if (header) return header;
    }

    for (let i = 0; i < texts.length; i++) {
      const el = texts[i];
      if (el.querySelector("button, a[href], input, textarea")) continue;

      const text = (el.textContent || "").trim();
      if (!text || text.length > 50) continue;

      const rect = el.getBoundingClientRect();
      if (rect.width < 1 || rect.height < 1) continue;
      if (rect.top - mainRect.top > 120 || rect.left - mainRect.left > 200) continue;

      const style = window.getComputedStyle(el);
      const fontWeight = parseInt(style.fontWeight, 10);
      const fontSize = parseFloat(style.fontSize);
      if (fontWeight >= 600 && fontSize >= 16) {
        const header = walkUpToRequestsHeader(el, mainEl);
        if (header) return header;
      }
    }

    return null;
  }

  /**
   * Injects the inbox back button inline in the Requests section header, in the
   * slot of Instagram's own Requests-only back control, and keeps its
   * localized tooltip in sync with the user's active language. Placing it in
   * the header flow (instead of fixed to the viewport) keeps it from covering
   * the "Message requests" title and vertically centered with it.
   */
  function ensureRequestsBackButton() {
    const existingBtn = document.getElementById(BACK_BTN_ID);

    if (!isRequestsPage()) {
      requestsFallbackStartedAt = 0;
      if (requestsFallbackTimerId !== null) {
        window.clearTimeout(requestsFallbackTimerId);
        requestsFallbackTimerId = null;
      }
      if (existingBtn) existingBtn.remove();
      return;
    }

    const label = getBackLabel();
    let backBtn = existingBtn;

    if (backBtn) {
      if (backBtn.title !== label) {
        backBtn.title = label;
        backBtn.setAttribute("aria-label", label);
      }
    } else {
      backBtn = document.createElement("button");
      backBtn.id = BACK_BTN_ID;
      backBtn.type = "button";
      backBtn.title = label;
      backBtn.setAttribute("aria-label", label);
      backBtn.innerHTML = `
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <line x1="19" y1="12" x2="5" y2="12" />
          <polyline points="12 19 5 12 12 5" />
        </svg>
      `;

      backBtn.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        window.location.assign(getRequestsBackTarget());
      });
    }

    const mainEl = document.querySelector('main[role="main"]');
    let header = null;

    if (
      backBtn.parentElement &&
      backBtn.parentElement !== document.body &&
      backBtn.parentElement !== document.documentElement &&
      mainEl
    ) {
      header =
        walkUpToRequestsHeader(backBtn.parentElement, mainEl) ||
        backBtn.parentElement;
    }

    if (!header && mainEl) {
      const nativeBtn = findNativeRequestsBackButton(mainEl);
      if (nativeBtn) {
        header = walkUpToRequestsHeader(nativeBtn, mainEl);
      }
      if (!header) {
        header = findRequestsHeaderByTitle(mainEl);
      }
      // Hide Instagram's Requests-only back control only when our button takes
      // its slot, so the header never shows two back arrows.
      if (header && nativeBtn) {
        nativeBtn.setAttribute(REPLACED_BACK_ATTR, "true");
      }
    }

    if (header) {
      requestsFallbackStartedAt = 0;
      if (requestsFallbackTimerId !== null) {
        window.clearTimeout(requestsFallbackTimerId);
        requestsFallbackTimerId = null;
      }
      backBtn.style.removeProperty("position");
      backBtn.style.removeProperty("top");
      backBtn.style.removeProperty("left");
      backBtn.style.removeProperty("z-index");

      if (
        backBtn.parentElement !== header ||
        header.firstElementChild !== backBtn
      ) {
        header.insertBefore(backBtn, header.firstChild);
      }
    } else {
      // Header not found yet (page still loading): keep the button hidden so
      // it does not cover the loading UI. Only float it if the header is
      // still missing after the grace period, as a last-resort way back.
      const now = Date.now();
      if (!requestsFallbackStartedAt) {
        requestsFallbackStartedAt = now;
      }
      if (now - requestsFallbackStartedAt < REQUESTS_FALLBACK_GRACE_MS) {
        if (backBtn.parentElement) backBtn.remove();
        // Re-check when the grace period expires even if no DOM mutation
        // happens before then (e.g. an empty page with no further changes).
        if (requestsFallbackTimerId === null) {
          const remaining =
            REQUESTS_FALLBACK_GRACE_MS - (now - requestsFallbackStartedAt);
          requestsFallbackTimerId = window.setTimeout(() => {
            requestsFallbackTimerId = null;
            ensureRequestsBackButton();
          }, remaining);
        }
        return;
      }
      // The explicit z-index keeps the floating button above Instagram's
      // stacked content instead of rendering behind it and looking missing.
      if (document.body && backBtn.parentElement !== document.body) {
        document.body.appendChild(backBtn);
      }
      backBtn.style.setProperty("position", "fixed", "important");
      backBtn.style.setProperty("top", "12px", "important");
      backBtn.style.setProperty("left", "12px", "important");
      backBtn.style.setProperty("z-index", "999998", "important");
    }
  }

  /**
   * Returns true when an SVG is Instagram's small "down chevron" icon used by
   * the DM account switcher. The path signature is language-independent; the
   * translated label check remains as a fallback.
   */
  function isDownChevronIcon(svg) {
    if (svgHasIconPath(svg, "accountChevron")) return true;

    const titleEl = svg.querySelector("title");
    const label = [
      svg.getAttribute("aria-label"),
      svg.getAttribute("title"),
      titleEl ? titleEl.textContent : "",
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();

    return /chevron|arrow|화살표|矢印|箭头|箭頭|flecha|flèche|pfeil|seta/.test(label);
  }

  /**
   * Single-account mode: disables the username/account switcher at the top of
   * the DM conversation list. The chevron is hidden via CSS and activation is
   * blocked in the capture phase so Instagram's React handler never runs.
   *
   * Back controls (DM search back, Requests back) are never the account
   * switcher, so they are excluded explicitly: their icon's accessible name
   * ("Back" in every locale, exposed as both `aria-label` and `<title>`) also
   * lands in the fallback, which would hide the chevron via the locked CSS
   * once the real switcher is already locked and skipped on later passes.
   */
  function lockDmAccountSwitcher() {
    if (!window.location.pathname.startsWith("/direct")) return;

    const mainEl = document.querySelector('main[role="main"]');
    if (!mainEl) return;
    const dmNav = mainEl.querySelector('div[role="navigation"]') || mainEl;

    const composeBtn = findComposeButton();
    const composeRect = composeBtn ? composeBtn.getBoundingClientRect() : null;
    const candidates = dmNav.querySelectorAll('[role="button"], button, a[href]');

    let target = null;
    let fallback = null;

    for (let i = 0; i < candidates.length; i++) {
      const el = candidates[i];
      if (el.id === LOGOUT_BTN_ID) continue;
      if (isNativeBackButton(el)) {
        // Clear any stale lock from earlier passes so the icon stays visible.
        if (el.getAttribute(ACCOUNT_LOCK_ATTR) === "true") {
          el.removeAttribute(ACCOUNT_LOCK_ATTR);
          el.removeAttribute("aria-disabled");
          el.removeAttribute("tabindex");
        }
        continue;
      }
      if (el.closest(`[${ACCOUNT_LOCK_ATTR}="true"]`)) continue;
      if (el.closest('[data-ig-dm-thread-row="true"]')) continue;
      if (el.querySelector("img, canvas")) continue;
      if (composeBtn && (el === composeBtn || el.contains(composeBtn) || composeBtn.contains(el))) {
        continue;
      }

      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) continue;
      if (rect.left > 460) continue;

      // Keep the search in the same header row as the "New message" button.
      if (composeRect) {
        if (rect.bottom < composeRect.top - 8 || rect.top > composeRect.bottom + 8) {
          continue;
        }
      } else if (rect.top > 110) {
        continue;
      }

      const text = (el.textContent || "").trim();
      if (!text || text.length > 40) continue;

      const svgs = el.querySelectorAll("svg");
      if (svgs.length === 0) continue;

      let hasChevron = false;
      for (let j = 0; j < svgs.length; j++) {
        if (isDownChevronIcon(svgs[j])) {
          hasChevron = true;
          break;
        }
      }

      if (hasChevron) {
        target = el;
        break;
      }
      if (!fallback) fallback = el;
    }

    const lockTarget = target || fallback;
    if (!lockTarget) return;

    lockTarget.setAttribute(ACCOUNT_LOCK_ATTR, "true");
    lockTarget.setAttribute("aria-disabled", "true");
    lockTarget.setAttribute("tabindex", "-1");
  }

  /**
   * Finds the full-screen backdrop mask that belongs to the incoming-call modal.
   * The mask is a fixed, viewport-sized sibling of the dialog inside the modal
   * layer, so hiding the dialog alone would leave the dark overlay (and its
   * click blocking) on screen.
   */
  function findCallBackdrop(dialog) {
    let node = dialog.parentElement;
    let depth = 0;

    while (node && node !== document.body && depth < 12) {
      const children = node.children;
      for (let i = 0; i < children.length; i++) {
        const child = children[i];
        if (child === dialog || child.contains(dialog)) continue;

        const style = window.getComputedStyle(child);
        if (style.position !== "fixed" || style.pointerEvents === "none") continue;

        const rect = child.getBoundingClientRect();
        if (
          rect.width >= window.innerWidth * 0.9 &&
          rect.height >= window.innerHeight * 0.9
        ) {
          return child;
        }
      }

      node = node.parentElement;
      depth++;
    }

    return null;
  }

  /**
   * Hides incoming audio/video call modals and silences their ringtone, without
   * sending any decline/ack action. The call therefore keeps ringing on the
   * account's other devices/browsers where it can be answered normally.
   */
  function suppressIncomingCalls() {
    const ringtones = document.querySelectorAll("audio[autoplay][loop]");
    for (let i = 0; i < ringtones.length; i++) {
      const ringtone = ringtones[i];

      // Silence the local ringtone only. Keep the autoplay/loop attributes
      // intact so the CSS `:has(audio[autoplay][loop])` rule keeps matching.
      try {
        ringtone.muted = true;
        ringtone.pause();
      } catch (_) {}

      const dialog = ringtone.closest('[role="dialog"], [aria-modal="true"]');
      if (!dialog) continue;

      dialog.setAttribute("data-ig-dm-call-suppressed", "true");

      const backdrop = findCallBackdrop(dialog);
      if (backdrop) {
        backdrop.setAttribute("data-ig-dm-call-suppressed", "true");
      }
    }
  }

  /**
   * Intercept `history.pushState` and `history.replaceState` so client-side React Router
   * navigations to user profiles (`/<username>/`) or non-DM pages open in the external
   * system browser, while allowing `/direct/*` and shared media popups (`/p/`, `/reel/`,
   * `/stories/`) to open inside the app.
   */
  (function lockSpaRouterToDmAndMediaPopups() {
    const origPushState = window.history.pushState.bind(window.history);
    const origReplaceState = window.history.replaceState.bind(window.history);

    window.history.pushState = function (state, title, url) {
      if (url) {
        try {
          const resolved = new URL(String(url), window.location.origin);
          if (!isAllowedInAppUrl(resolved)) {
            if (
              (resolved.hostname === "www.instagram.com" ||
                resolved.hostname === "instagram.com") &&
              resolved.pathname === "/"
            ) {
              return origPushState(state, title, "/direct/inbox/");
            }
            openExternally(resolved.toString());
            return;
          }
        } catch (_) {}
      }
      return origPushState(state, title, url);
    };

    window.history.replaceState = function (state, title, url) {
      if (url) {
        try {
          const resolved = new URL(String(url), window.location.origin);
          if (!isAllowedInAppUrl(resolved)) {
            if (
              (resolved.hostname === "www.instagram.com" ||
                resolved.hostname === "instagram.com") &&
              resolved.pathname === "/"
            ) {
              return origReplaceState(state, title, "/direct/inbox/");
            }
            openExternally(resolved.toString());
            return;
          }
        } catch (_) {}
      }
      return origReplaceState(state, title, url);
    };
  })();

  function injectStyles() {
    let style = document.getElementById(STYLE_ID);
    if (!style) {
      const target = document.head || document.documentElement;
      if (!target) return;
      style = document.createElement("style");
      style.id = STYLE_ID;
      style.type = "text/css";
      style.appendChild(document.createTextNode(CUSTOM_CSS));
      target.appendChild(style);
    }
  }

  /**
   * Hides Audio Call, Video Call, and Voice Clip / Voice Message buttons in DOM.
   */
  function hideCallAndVoiceButtons() {
    const hideSvg = (svg) => {
      if (!svg) return;
      const target = svg.closest('[role="button"], button, a') || svg;
      if (target.closest('[data-ig-dm-thread-row="true"]')) return;
      // Conversation rows can show a call icon in their message preview.
      // Their timestamp/link marks them before JS gets a chance to tag them.
      if (
        target.querySelector &&
        target.querySelector('abbr, time, a[href^="/direct/t/"]')
      ) {
        return;
      }
      target.setAttribute("data-ig-dm-hidden-feature", "true");
    };

    // Primary: icon geometry, identical in every locale.
    const paths = document.querySelectorAll(CALL_AND_VOICE_PATH_SELECTORS);
    for (let i = 0; i < paths.length; i++) {
      hideSvg(paths[i].closest("svg"));
    }

    // Fallback: localized labels, only needed if Instagram changes an icon.
    const labeledSvgs = document.querySelectorAll("svg[aria-label]");
    for (let i = 0; i < labeledSvgs.length; i++) {
      const svg = labeledSvgs[i];
      const label = normalizeAriaLabel(svg.getAttribute("aria-label"));
      if (CALL_AND_VOICE_LABELS.has(label)) hideSvg(svg);
    }
  }

  function normalizeNoteLabel(value) {
    return normalizeAriaLabel(value).replace(/[.…:]+$/, "");
  }

  /**
   * Returns true when an element can safely be treated as the Notes tray:
   * it sits in the left DM column, has the shape of a single-row strip, and
   * contains neither the search box nor conversation rows/header controls.
   */
  function isNotesTrayCandidate(el, dmNav, minTop) {
    if (
      !el ||
      el === dmNav ||
      el === document.body ||
      el === document.documentElement
    ) {
      return false;
    }
    if (el.closest(`[${NOTES_TRAY_ATTR}="true"]`)) {
      return false;
    }
    if (el.getAttribute("aria-label") === "Chats") {
      return false;
    }

    const rect = el.getBoundingClientRect();
    if (rect.width < 140 || rect.width > window.innerWidth) return false;
    if (rect.height < 36 || rect.height > 220) return false;
    if (rect.left > window.innerWidth * 0.6) return false;
    if (rect.top < minTop) return false;

    if (el.querySelector('input, textarea, [contenteditable="true"], [role="textbox"]')) {
      return false;
    }
    if (el.querySelector('abbr, time, a[href^="/direct/t/"], [aria-label="Chats"]')) {
      return false;
    }

    const composeIcon = el.querySelector(
      [
        iconPathMatch("compose"),
        ...COMPOSE_ARIA_LABELS,
        `#${LOGOUT_BTN_ID}`,
      ].join(", ")
    );
    if (composeIcon) return false;
    if (!el.querySelector("img")) return false;

    return true;
  }

  /**
   * Walks up from a candidate and returns the outermost ancestor that still
   * looks like the one-row Notes tray (stopping before the full DM sidebar).
   */
  function outermostNotesTrayCandidate(start, dmNav, minTop) {
    let node = start;
    let best = null;

    for (let depth = 0; depth < 10 && node && node !== dmNav; depth++) {
      if (isNotesTrayCandidate(node, dmNav, minTop)) {
        best = node;
      } else if (best) {
        break;
      }
      node = node.parentElement;
    }

    return best;
  }

  /**
   * Finds the Notes strip by the localized "Your note" / "Leave a note" label,
   * then walks up to the outermost wrapper that still looks like a one-row tray.
   */
  function findNotesTrayByLabel(dmNav, minTop) {
    const elements = dmNav.querySelectorAll("span, div");
    for (let i = 0; i < elements.length; i++) {
      const el = elements[i];
      if (el.closest(`[${NOTES_TRAY_ATTR}="true"]`)) continue;

      const labels = [el.getAttribute("aria-label"), el.textContent];
      let matches = false;
      for (let j = 0; j < labels.length; j++) {
        if (NOTES_TRAY_LABELS.has(normalizeNoteLabel(labels[j]))) {
          matches = true;
          break;
        }
      }
      if (!matches) continue;

      const tray = outermostNotesTrayCandidate(el, dmNav, minTop);
      if (tray) return tray;
    }
    return null;
  }

  /**
   * Fallback for when the viewer already posted a note (so "Your note" is gone):
   * the tray is the shallow horizontal scroller holding multiple note avatars.
   */
  function findNotesTrayByStructure(dmNav, minTop) {
    const nodes = dmNav.querySelectorAll("div");
    for (let i = 0; i < nodes.length; i++) {
      const el = nodes[i];
      if (el.closest(`[${NOTES_TRAY_ATTR}="true"]`)) continue;

      const style = window.getComputedStyle(el);
      if (style.overflowX !== "auto" && style.overflowX !== "scroll") continue;
      if (!isNotesTrayCandidate(el, dmNav, minTop)) continue;
      if (el.querySelectorAll("img").length < 2) continue;
      if (el.scrollHeight > el.clientHeight + 8) continue;

      return outermostNotesTrayCandidate(el, dmNav, minTop);
    }
    return null;
  }

  /**
   * Last-resort detection: group small avatar buttons that share the same top
   * edge. Conversation rows are stacked vertically, so they cannot form a row.
   */
  function findNotesTrayByCards(dmNav, minTop) {
    const cards = [];
    const buttons = dmNav.querySelectorAll('[role="button"], button');

    for (let i = 0; i < buttons.length; i++) {
      const el = buttons[i];
      if (el.closest(`[${NOTES_TRAY_ATTR}="true"]`)) continue;

      const rect = el.getBoundingClientRect();
      if (rect.width < 40 || rect.width > 190) continue;
      if (rect.height < 50 || rect.height > 170) continue;
      if (rect.left > window.innerWidth * 0.6) continue;
      if (!el.querySelector("img")) continue;
      if (el.querySelector('abbr, time, input, textarea, [role="textbox"]')) {
        continue;
      }

      cards.push({ el: el, rect: rect });
    }

    for (let i = 0; i < cards.length; i++) {
      const anchor = cards[i];
      const row = [anchor];

      for (let j = 0; j < cards.length; j++) {
        if (i === j) continue;
        const other = cards[j];
        if (Math.abs(other.rect.top - anchor.rect.top) > 10) continue;
        if (Math.abs(other.rect.left - anchor.rect.left) < 8) continue;
        row.push(other);
      }
      if (row.length < 2) continue;

      let parent = anchor.el.parentElement;
      while (
        parent &&
        parent !== dmNav &&
        !row.every((card) => parent.contains(card.el))
      ) {
        parent = parent.parentElement;
      }

      if (parent && parent !== dmNav && isNotesTrayCandidate(parent, dmNav, minTop)) {
        return parent;
      }
    }

    return null;
  }

  /**
   * Removes the "Your note" / friends' notes strip from the DM inbox.
   */
  function hideNotesTray() {
    if (!window.location.pathname.startsWith("/direct")) return;

    const mainEl = document.querySelector('main[role="main"]');
    if (!mainEl) return;
    const dmNav = mainEl.querySelector('div[role="navigation"]') || mainEl;

    const composeBtn = findComposeButton();
    const composeRect = composeBtn ? composeBtn.getBoundingClientRect() : null;
    const minTop =
      composeRect && composeRect.height > 0 ? composeRect.bottom - 4 : 0;

    const tray =
      findNotesTrayByLabel(dmNav, minTop) ||
      findNotesTrayByStructure(dmNav, minTop) ||
      findNotesTrayByCards(dmNav, minTop);

    if (tray) {
      tray.setAttribute(NOTES_TRAY_ATTR, "true");
    }
  }

  /**
   * Lightweight O(1) scrollbar clipper: walks up at most 8 parent nodes from a single
   * DM thread row to find the vertical scroll container and clips its right scrollbar
   * edge without scanning thousands of DOM nodes.
   */
  function clipDmListScrollbar(sampleRowBtn, mainEl) {
    if (!sampleRowBtn || !mainEl) return;

    let el = sampleRowBtn.parentElement;
    for (let depth = 0; el && el !== mainEl && depth < 10; depth++, el = el.parentElement) {
      if (el.getAttribute("data-ig-dm-scroll-clipped") === "true") {
        return;
      }

      const style = window.getComputedStyle(el);
      const overflowY = style.overflowY;
      if (
        (overflowY === "scroll" || overflowY === "auto") &&
        el.scrollHeight > el.clientHeight
      ) {
        const parent = el.parentElement;
        if (parent && parent !== mainEl) {
          el.setAttribute("data-ig-dm-scroll-clipped", "true");
          parent.style.setProperty("overflow-x", "hidden", "important");
          el.style.setProperty("scrollbar-width", "none", "important");
          el.style.setProperty("width", "calc(100% + 20px)", "important");
          el.style.setProperty("max-width", "calc(100% + 20px)", "important");
          el.style.setProperty("margin-right", "-20px", "important");
          el.style.setProperty("padding-right", "20px", "important");
          el.style.setProperty("box-sizing", "border-box", "important");
        }
        return;
      }
    }
  }

  /**
   * Geometrically closes any ~48px bottom gap inside `main[role="main"]` when the
   * window is narrowed (< 768px).
   */
  function closeBottomGapAroundElement(startEl, mainEl) {
    if (!startEl || !mainEl) return;

    const vh = window.innerHeight;
    let el = startEl;

    while (el && el !== document.body && el !== document.documentElement) {
      const r = el.getBoundingClientRect();

      if (r.height > 200 && r.bottom >= vh - 90 && r.bottom < vh - 1) {
        let hasVisibleFollowingSibling = false;
        let nextSib = el.nextElementSibling;
        while (nextSib) {
          if (nextSib.getAttribute("data-ig-dm-hidden-nav") !== "true") {
            const nsRect = nextSib.getBoundingClientRect();
            const hasInput = Boolean(
              nextSib.querySelector('[role="textbox"], textarea, input')
            );
            if (
              !hasInput &&
              nsRect.height > 0 &&
              nsRect.height <= 85 &&
              nsRect.bottom >= vh - 15 &&
              nsRect.width >= window.innerWidth * 0.5
            ) {
              nextSib.setAttribute("data-ig-dm-hidden-nav", "true");
            } else if (nsRect.height > 2 && nsRect.top >= r.bottom - 5) {
              hasVisibleFollowingSibling = true;
              break;
            }
          }
          nextSib = nextSib.nextElementSibling;
        }

        if (!hasVisibleFollowingSibling) {
          const topOffset = Math.max(0, Math.round(r.top));
          const exactHeight =
            topOffset <= 2 ? "100vh" : `calc(100vh - ${topOffset}px)`;
          el.style.setProperty("height", exactHeight, "important");
          el.style.setProperty("min-height", exactHeight, "important");
          el.style.setProperty("max-height", exactHeight, "important");
          el.style.setProperty("margin-bottom", "0px", "important");
          el.style.setProperty("padding-bottom", "0px", "important");
        }
      }

      if (el === mainEl) break;
      el = el.parentElement;
    }
  }

  /**
   * Eliminates the global navigation sidebar/bottom-bar and any left/bottom blank space.
   */
  function hideGlobalNavigationAndEliminateBlankSpace() {
    // This cleanup assumes the DM shell. Standalone routes (e.g. the story
    // viewer) can match the same "global nav" selectors inside their own
    // chrome, and hiding that branch would blank the whole page.
    if (!window.location.pathname.startsWith("/direct")) return;

    const mainEl = document.querySelector('main[role="main"]');
    if (!mainEl) return;

    // 1. Find global navigation candidates and hide their entire top-level branch
    const candidates = Array.from(document.querySelectorAll(GLOBAL_NAV_SELECTORS));

    const textElements = document.querySelectorAll("span, div, a");
    for (let i = 0; i < textElements.length; i++) {
      const el = textElements[i];
      if (el.childElementCount === 0 && el.textContent) {
        const text = el.textContent.trim();
        if (text === "Also from Meta" || text === "Meta의 다른 앱") {
          candidates.push(el);
        }
      }
    }

    for (const node of candidates) {
      if (mainEl.contains(node)) continue;

      let branch = node;
      while (
        branch.parentElement &&
        branch.parentElement !== document.body &&
        branch.parentElement !== document.documentElement &&
        !branch.parentElement.contains(mainEl)
      ) {
        branch = branch.parentElement;
      }

      if (branch && !branch.contains(mainEl)) {
        branch.setAttribute("data-ig-dm-hidden-nav", "true");
      }
    }

    // 2. Walk up starting from `dmNav` (inside `mainEl`) all the way to `<body>`.
    const dmNav = mainEl.querySelector('div[role="navigation"]');
    let curr = dmNav || mainEl;

    while (curr && curr !== document.body && curr !== document.documentElement) {
      const isInsideMain = mainEl.contains(curr) && curr !== mainEl;

      if (!isInsideMain) {
        curr.setAttribute("data-ig-dm-main-ancestor", "true");
        curr.style.setProperty("margin-left", "0px", "important");
        curr.style.setProperty("margin-right", "0px", "important");
        curr.style.setProperty("padding-left", "0px", "important");
        curr.style.setProperty("padding-right", "0px", "important");
        curr.style.setProperty("padding-bottom", "0px", "important");
        curr.style.setProperty("left", "0px", "important");
        curr.style.setProperty("inset-inline-start", "0px", "important");
        curr.style.setProperty("width", "100%", "important");
        curr.style.setProperty("max-width", "100%", "important");
      } else {
        curr.style.setProperty("margin-left", "0px", "important");
        curr.style.setProperty("padding-left", "0px", "important");
        curr.style.setProperty("left", "0px", "important");
        curr.style.setProperty("inset-inline-start", "0px", "important");
      }

      const parent = curr.parentElement;
      if (parent) {
        const currRect = curr.getBoundingClientRect();
        for (let i = 0; i < parent.children.length; i++) {
          const sib = parent.children[i];
          if (sib === curr || sib.contains(mainEl) || (dmNav && sib.contains(dmNav))) {
            continue;
          }

          const tag = sib.tagName;
          if (tag === "SCRIPT" || tag === "STYLE" || tag === "LINK" || tag === "NOSCRIPT") {
            continue;
          }

          // Never hide app-injected UI that intentionally lives at the page root.
          if (sib.id === BACK_BTN_ID) {
            continue;
          }

          const hasGlobalNav = Boolean(sib.querySelector(GLOBAL_NAV_SELECTORS));

          // Protect active modal dialogs (e.g. shared Post/Reel/Story popup, Logout modal)
          const isModalPortal =
            sib.id === LOGOUT_MODAL_ID ||
            (!hasGlobalNav &&
              (sib.getAttribute("role") === "dialog" ||
                Boolean(
                  sib.querySelector(
                    '[role="dialog"], [role="menu"], [role="listbox"], [aria-modal="true"]'
                  )
                )));

          if (isModalPortal) {
            if (sib.getAttribute("data-ig-dm-hidden-nav") === "true") {
              sib.removeAttribute("data-ig-dm-hidden-nav");
            }
            continue;
          }

          const precedesCurr = Boolean(
            sib.compareDocumentPosition(curr) & Node.DOCUMENT_POSITION_FOLLOWING
          );
          const sibRect = sib.getBoundingClientRect();

          const sitsToLeft =
            (!mainEl.contains(parent) || precedesCurr) &&
            sibRect.width > 0 &&
            sibRect.width <= 360 &&
            sibRect.left <= 10 &&
            (currRect.left >= sibRect.width - 5 || precedesCurr);

          const hasChatInput = Boolean(
            sib.querySelector('[role="textbox"], textarea, input')
          );
          const sitsAtBottom =
            !hasChatInput &&
            sibRect.height > 0 &&
            sibRect.height <= 85 &&
            sibRect.bottom >= window.innerHeight - 15 &&
            sibRect.width >= window.innerWidth * 0.5;

          if (sitsToLeft || sitsAtBottom || hasGlobalNav) {
            sib.setAttribute("data-ig-dm-hidden-nav", "true");
          }
        }
      }

      curr = parent;
    }

    // 3. Geometrically close any ~48px bottom gap inside `main[role="main"]`
    if (dmNav) {
      closeBottomGapAroundElement(dmNav, mainEl);
    }
    const chatTextbox = mainEl.querySelector('[role="textbox"]');
    if (chatTextbox) {
      closeBottomGapAroundElement(chatTextbox.parentElement, mainEl);
    }
  }

  function isGenericAltText(text) {
    if (!text) return true;
    const lower = text.trim().toLowerCase();
    return (
      lower.includes("user-profile") ||
      lower.includes("profile-picture") ||
      lower.includes("profile_picture") ||
      lower === "user avatar" ||
      lower === "유저 아바타" ||
      lower === "프로필 사진" ||
      lower === "profile picture" ||
      lower === "avatar"
    );
  }

  function extractNameFromReactFiber(rowBtn) {
    try {
      const keys = Object.keys(rowBtn);
      let fiberKey = null;
      for (let i = 0; i < keys.length; i++) {
        if (
          keys[i].startsWith("__reactFiber$") ||
          keys[i].startsWith("__reactInternalInstance$")
        ) {
          fiberKey = keys[i];
          break;
        }
      }
      if (!fiberKey) return "";

      let fiber = rowBtn[fiberKey];
      for (let depth = 0; fiber && depth < 15; depth++, fiber = fiber.return) {
        const props = fiber.memoizedProps;
        if (!props || typeof props !== "object") continue;

        const directCandidates = [
          props.threadTitle,
          props.thread_title,
          props.threadName,
          props.displayName,
          props.fullName,
          props.full_name,
          props.username,
          props.name,
          props.title,
        ];
        for (let i = 0; i < directCandidates.length; i++) {
          const val = directCandidates[i];
          if (typeof val === "string" && val.trim() && !isGenericAltText(val)) {
            return val.trim();
          }
        }

        const nestedObj = props.thread || props.user || props.otherUser || props.recipient;
        if (nestedObj && typeof nestedObj === "object") {
          const nestedName =
            nestedObj.thread_title ||
            nestedObj.threadTitle ||
            nestedObj.full_name ||
            nestedObj.fullName ||
            nestedObj.username ||
            nestedObj.name;
          if (typeof nestedName === "string" && nestedName.trim()) {
            return nestedName.trim();
          }
        }
      }
    } catch (_) {
      // Ignore React fiber traversal errors
    }
    return "";
  }

  function resolvePartnerName(rowBtn, isCompact) {
    const imgs = rowBtn.querySelectorAll("img");
    const primarySrc = imgs.length > 0 ? imgs[0].getAttribute("src") : "";

    if (!isCompact) {
      const spans = rowBtn.querySelectorAll('span[dir="auto"], span');
      for (let i = 0; i < spans.length; i++) {
        if (spans[i].classList.contains("ig-dm-compact-name")) continue;
        const text = (spans[i].textContent || "").trim();
        if (
          text &&
          text.length >= 1 &&
          text.length <= 40 &&
          !text.includes("·") &&
          !isGenericAltText(text)
        ) {
          if (primarySrc) avatarNameCache.set(primarySrc, text);
          rowBtn.setAttribute("data-ig-dm-partner-name", text);
          return text;
        }
      }
    }

    const cachedAttr = rowBtn.getAttribute("data-ig-dm-partner-name");
    if (cachedAttr && !isGenericAltText(cachedAttr)) {
      return cachedAttr;
    }
    if (primarySrc && avatarNameCache.has(primarySrc)) {
      const cachedMap = avatarNameCache.get(primarySrc);
      if (cachedMap && !isGenericAltText(cachedMap)) {
        rowBtn.setAttribute("data-ig-dm-partner-name", cachedMap);
        return cachedMap;
      }
    }

    const fiberName = extractNameFromReactFiber(rowBtn);
    if (fiberName) {
      if (primarySrc) avatarNameCache.set(primarySrc, fiberName);
      rowBtn.setAttribute("data-ig-dm-partner-name", fiberName);
      return fiberName;
    }

    const spans = rowBtn.querySelectorAll('span[dir="auto"], span');
    for (let i = 0; i < spans.length; i++) {
      if (spans[i].classList.contains("ig-dm-compact-name")) continue;
      const text = (spans[i].textContent || "").trim();
      if (text && text.length >= 1 && text.length <= 40 && !isGenericAltText(text)) {
        if (primarySrc) avatarNameCache.set(primarySrc, text);
        rowBtn.setAttribute("data-ig-dm-partner-name", text);
        return text;
      }
    }

    for (let i = 0; i < imgs.length; i++) {
      const rawAlt = (imgs[i].getAttribute("alt") || "").trim();
      if (!rawAlt || isGenericAltText(rawAlt)) continue;
      const cleaned = rawAlt
        .replace(/님의 프로필 사진$/, "")
        .replace(/의 프로필 사진$/, "")
        .replace(/'s profile picture$/i, "")
        .replace(/ profile picture$/i, "")
        .trim();
      if (cleaned && !isGenericAltText(cleaned)) {
        if (primarySrc) avatarNameCache.set(primarySrc, cleaned);
        rowBtn.setAttribute("data-ig-dm-partner-name", cleaned);
        return cleaned;
      }
    }

    return "";
  }

  function enhanceDmConversationList() {
    const mainEl = document.querySelector('main[role="main"]');
    if (!mainEl) return;

    const dmNav = mainEl.querySelector('div[role="navigation"]') || mainEl;
    const allButtons = dmNav.querySelectorAll('[role="button"]');
    let sampleRowBtn = null;

    for (let i = 0; i < allButtons.length; i++) {
      const btn = allButtons[i];

      if (btn.parentElement && btn.parentElement.closest('[role="button"]')) {
        continue;
      }

      const avatarImg = btn.querySelector("img");
      if (!avatarImg) continue;

      const rect = btn.getBoundingClientRect();
      if (rect.height < 44 || rect.height > 130 || rect.left > 420) {
        continue;
      }

      if (!sampleRowBtn) {
        sampleRowBtn = btn;
      }

      btn.setAttribute("data-ig-dm-thread-row", "true");

      const isCompact = rect.width > 0 && rect.width <= 150;
      const name = resolvePartnerName(btn, isCompact);

      if (isCompact) {
        btn.setAttribute("data-ig-dm-compact", "true");
        let badge = btn.querySelector(".ig-dm-compact-name");
        if (name) {
          if (!badge) {
            badge = document.createElement("div");
            badge.className = "ig-dm-compact-name";
            btn.appendChild(badge);
          }
          if (badge.textContent !== name) {
            badge.textContent = name;
          }
        } else if (badge) {
          badge.remove();
        }
      } else {
        btn.removeAttribute("data-ig-dm-compact");
      }
    }

    if (sampleRowBtn) {
      clipDmListScrollbar(sampleRowBtn, mainEl);
      closeBottomGapAroundElement(sampleRowBtn, mainEl);
    }
  }

  /**
   * Returns true when the current page is the single-screen DM shell. Login
   * and standalone post pages keep normal document scrolling, while the DM
   * inbox, thread, and requests UI must never scroll the document.
   */
  function isDmShellPage() {
    return (
      window.location.pathname.startsWith("/direct") &&
      Boolean(document.querySelector('main[role="main"]'))
    );
  }

  /**
   * Locks or unlocks the document scroller depending on the current page. The
   * lock itself lives in CSS; this only toggles the marker attribute and clears
   * any page-level offset picked up before the marker was applied.
   */
  function syncDocumentScrollLock() {
    const root = document.documentElement;
    if (!root) return;

    if (isDmShellPage()) {
      if (root.getAttribute(DOCUMENT_SCROLL_LOCK_ATTR) !== "true") {
        root.setAttribute(DOCUMENT_SCROLL_LOCK_ATTR, "true");
      }
      if (window.scrollX !== 0 || window.scrollY !== 0) {
        window.scrollTo(0, 0);
      }
    } else if (root.getAttribute(DOCUMENT_SCROLL_LOCK_ATTR) === "true") {
      root.removeAttribute(DOCUMENT_SCROLL_LOCK_ATTR);
    }
  }

  function isScrollableOverflow(value) {
    return value === "auto" || value === "scroll" || value === "overlay";
  }

  /**
   * True when `el` is a real scroll container that can still move in the
   * direction of this wheel gesture. Instagram uses such containers for the
   * thread list, message history, and media carousels; everything above them
   * is fixed-height chrome.
   */
  function canConsumeWheelDelta(el, deltaX, deltaY) {
    const style = window.getComputedStyle(el);

    if (
      deltaY !== 0 &&
      isScrollableOverflow(style.overflowY) &&
      el.scrollHeight > el.clientHeight + 1
    ) {
      const maxScrollTop = el.scrollHeight - el.clientHeight;
      if (
        (deltaY < 0 && el.scrollTop > 0) ||
        (deltaY > 0 && el.scrollTop < maxScrollTop - 1)
      ) {
        return true;
      }
    }

    if (
      deltaX !== 0 &&
      isScrollableOverflow(style.overflowX) &&
      el.scrollWidth > el.clientWidth + 1
    ) {
      const maxScrollLeft = el.scrollWidth - el.clientWidth;
      if (
        (deltaX < 0 && el.scrollLeft > 0) ||
        (deltaX > 0 && el.scrollLeft < maxScrollLeft - 1)
      ) {
        return true;
      }
    }

    return false;
  }

  /**
   * Stops wheel/trackpad momentum from reaching the document when the DM shell
   * is locked. This is the fallback for macOS WebKit versions that predate
   * `overscroll-behavior`; it also prevents the page-level rubber band that
   * makes the whole UI bounce.
   */
  function preventDocumentWheelScroll(event) {
    const root = document.documentElement;
    if (!root || root.getAttribute(DOCUMENT_SCROLL_LOCK_ATTR) !== "true") {
      return;
    }

    let node = event.target instanceof Element ? event.target : null;
    while (node && node !== document.body && node !== root) {
      if (canConsumeWheelDelta(node, event.deltaX, event.deltaY)) {
        return;
      }
      node = node.parentElement;
    }

    event.preventDefault();
  }

  /**
   * On standalone Instagram pages the top-left wordmark is part of the page
   * chrome. Mark that link so the CSS can nudge it clear of the overlay
   * titlebar's traffic lights. Only the logo near the viewport's top-left is
   * tagged, so wordmarks inside login cards or dialogs stay put.
   */
  function tagStandaloneLogo() {
    if (window.location.pathname.startsWith("/direct")) return;

    const links = document.querySelectorAll("a[href]");
    for (let i = 0; i < links.length; i++) {
      const link = links[i];
      const rect = link.getBoundingClientRect();
      if (rect.width < 60 || rect.height < 20) continue;
      if (rect.width > 320 || rect.height > 80) continue;
      if (rect.top > 120 || rect.left > 320) continue;
      if (!link.querySelector("svg, img")) continue;

      link.setAttribute(STANDALONE_LOGO_ATTR, "true");
    }
  }

  /**
   * Standalone routes (feed, posts, reels) render the global icon rail inside
   * the page, usually inside a narrow fixed/absolute overlay. Hide just that
   * rail; the DM branch cleanup below would climb into the page content and
   * blank the story viewer.
   */
  function hideStandaloneGlobalNavigation() {
    if (window.location.pathname.startsWith("/direct")) return;

    const mainEl = document.querySelector('main[role="main"]');
    const candidates = document.querySelectorAll(GLOBAL_NAV_SELECTORS);

    for (let i = 0; i < candidates.length; i++) {
      let node = candidates[i];
      while (node && node !== document.body && node !== document.documentElement) {
        if (node === mainEl) break;

        const style = window.getComputedStyle(node);
        const rect = node.getBoundingClientRect();
        if (
          (style.position === "fixed" || style.position === "absolute") &&
          rect.width > 0 &&
          rect.width <= 160 &&
          rect.height >= 200
        ) {
          node.setAttribute("data-ig-dm-hidden-nav", "true");
          break;
        }
        node = node.parentElement;
      }
    }
  }

  /**
   * Removes DM-only markers when the app leaves the DM shell. Instagram reuses
   * parts of the page wrapper across SPA routes, so a marker that hid the global
   * sidebar on `/direct/*` would otherwise blank the standalone story viewer.
   */
  function clearDmRouteMarkers() {
    const hiddenNav = document.querySelectorAll('[data-ig-dm-hidden-nav="true"]');
    for (let i = 0; i < hiddenNav.length; i++) {
      hiddenNav[i].removeAttribute("data-ig-dm-hidden-nav");
    }
    const hiddenFeatures = document.querySelectorAll('[data-ig-dm-hidden-feature="true"]');
    for (let i = 0; i < hiddenFeatures.length; i++) {
      hiddenFeatures[i].removeAttribute("data-ig-dm-hidden-feature");
    }
  }

  let routeWasDm = null;

  function applyOptimizations() {
    if (window.location.pathname === "/") {
      window.location.replace("https://www.instagram.com/direct/inbox/");
      return;
    }

    const isDmRoute = window.location.pathname.startsWith("/direct");

    // Clear markers left on shared wrappers only when the route family changes.
    // Clearing on every non-DM pass would immediately undo the standalone
    // global-navigation hide below.
    if (routeWasDm !== isDmRoute) {
      clearDmRouteMarkers();
      routeWasDm = isDmRoute;
    }

    syncDocumentScrollLock();
    injectStyles();

    // Shared media popups and the standalone story viewer are normal Instagram
    // pages. Leave their layout untouched; only hide the global icon rail.
    if (!isDmRoute) {
      tagStandaloneLogo();
      hideStandaloneGlobalNavigation();
      return;
    }

    hideCallAndVoiceButtons();
    hideNotesTray();
    // Hide the global nav before measuring positions, so the Requests header
    // is already at the left edge when the back button is placed.
    hideGlobalNavigationAndEliminateBlankSpace();
    ensureLogoutButton();
    ensureRequestsBackButton();
    lockDmAccountSwitcher();
    suppressIncomingCalls();
    enhanceDmConversationList();
  }

  // Run immediately, on DOMContentLoaded, and on window resize
  applyOptimizations();
  window.addEventListener("DOMContentLoaded", applyOptimizations, { once: true });
  window.addEventListener("resize", () => {
    applyOptimizations();
  });

  // Safety net for programmatic/document scrolling that bypasses the CSS lock.
  window.addEventListener(
    "scroll",
    () => {
      const root = document.documentElement;
      if (!root || root.getAttribute(DOCUMENT_SCROLL_LOCK_ATTR) !== "true") {
        return;
      }
      if (window.scrollX !== 0 || window.scrollY !== 0) {
        window.scrollTo(0, 0);
      }
    },
    { passive: true }
  );

  // Must stay non-passive so boundary gestures can be cancelled before WebKit
  // turns them into document scrolling or elastic overscroll. Modern WebKit
  // already handles this with `overscroll-behavior` plus the fixed body, so
  // only install the JS fallback where that CSS property is unavailable.
  const supportsOverscrollBehavior =
    typeof CSS !== "undefined" &&
    typeof CSS.supports === "function" &&
    CSS.supports("overscroll-behavior", "contain");
  if (!supportsOverscrollBehavior) {
    window.addEventListener("wheel", preventDocumentWheelScroll, { passive: false });
  }

  // Batch optimizations with requestAnimationFrame, with a timer fallback so
  // the Requests back button is still restored when frames are paused (e.g.
  // a background window): without the fallback, a header remounted by React
  // on Hidden -> Back would stay button-less until the next mutation.
  let optimizationsPending = false;
  function scheduleOptimizations() {
    if (optimizationsPending) return;
    optimizationsPending = true;

    const run = () => {
      if (!optimizationsPending) return;
      optimizationsPending = false;
      applyOptimizations();
    };

    requestAnimationFrame(run);
    setTimeout(run, 150);
  }

  // SPA back/forward (e.g. Hidden requests -> browser Back) already produces
  // DOM mutations, but re-run explicitly so the header button is restored
  // even if React renders without a further mutation afterwards.
  window.addEventListener("popstate", scheduleOptimizations);

  // Observe DOM mutations for SPA navigation & responsive breakpoint switches
  const observer = new MutationObserver(() => {
    if (!document.getElementById(STYLE_ID)) {
      injectStyles();
    }
    // Handle the call modal immediately (before the next paint) so the popup
    // never becomes visible and the ringtone is stopped as early as possible.
    suppressIncomingCalls();
    scheduleOptimizations();
  });

  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["autoplay", "loop"],
    childList: true,
    subtree: true,
  });

  // Intercept clicks on any `<a href>` that points to a user profile (`/<username>/`)
  // or external website and open it in the default system browser, while allowing
  // `/direct/*` and shared media popups (`/p/`, `/reel/`, `/stories/`) in-app.
  document.addEventListener(
    "click",
    (event) => {
      const anchor = event.target.closest && event.target.closest("a[href]");
      if (!anchor) return;

      const href = anchor.getAttribute("href");
      if (!href || href.startsWith("#") || href.startsWith("javascript:")) {
        return;
      }

      try {
        const resolved = new URL(href, window.location.origin);
        if (!isAllowedInAppUrl(resolved)) {
          event.preventDefault();
          event.stopPropagation();
          event.stopImmediatePropagation();
          openExternally(resolved.toString());
        }
      } catch (_) {
        // Ignore malformed URLs
      }
    },
    true
  );

  // Single-account mode: block any activation of the locked DM account switcher.
  function isLockedAccountActivation(event) {
    const target = event.target;
    return Boolean(
      target &&
        target.closest &&
        target.closest(`[${ACCOUNT_LOCK_ATTR}="true"]`)
    );
  }

  ["pointerdown", "mousedown", "pointerup", "mouseup", "click"].forEach((type) => {
    document.addEventListener(
      type,
      (event) => {
        if (!isLockedAccountActivation(event)) return;
        event.preventDefault();
        event.stopPropagation();
        event.stopImmediatePropagation();
      },
      true
    );
  });

  document.addEventListener(
    "keydown",
    (event) => {
      if (event.key !== "Enter" && event.key !== " " && event.key !== "Spacebar") {
        return;
      }
      if (!isLockedAccountActivation(event)) return;
      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();
    },
    true
  );
})();
