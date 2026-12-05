/**
 * ============================================================================
 * TRƯỜNG TCN TH ASEAN - GOOGLE APPS SCRIPT BRIDGE & SECURITY GATE (gas-shim.js)
 * ============================================================================
 * 1. Cầu nối giả lập google.script.run giúp toàn bộ giao diện Index.html &
 *    StudentProfile.html chạy trực tiếp trên GitHub Pages / Vercel.
 * 2. Cổng bảo mật bắt buộc đăng nhập (Username + Password từ Sheet USERS,
 *    giữ phiên 24 giờ, xác thực bằng Session Token phía Backend Code.gs).
 * 3. Tự động ẩn nút API khi tải dữ liệu thành công (vẫn mở được bằng Alt+Shift+G).
 * 4. Trang quét mã QR Hồ sơ học viên (student.html / ?view=student&id=...)
 *    vẫn hoạt động công khai không bị chặn bởi cổng bảo mật.
 */
(function () {
  // Nếu đang chạy bên trong iframe gốc của Google Apps Script thì giữ nguyên runtime gốc
  if (window.google && window.google.script && window.google.script.run) {
    return;
  }

  // 1. Tự động điều hướng sang trang Hồ sơ học viên nếu quét mã QR (?view=student&id=...)
  try {
    var searchParams = new URLSearchParams(window.location.search);
    var viewParam = searchParams.get("view");
    var idParam = searchParams.get("id");
    var pathName = window.location.pathname || "";
    if (viewParam === "student" && idParam && !/student(\.html)?$/i.test(pathName)) {
      var basePath = pathName.replace(/\/index\.html$/i, "").replace(/\/$/, "");
      window.location.replace(basePath + "/student.html?view=student&id=" + encodeURIComponent(idParam));
      return;
    }
  } catch (eRedirect) {}

  function isStudentPublicPage() {
    var p = window.location.pathname || "";
    var q = window.location.search || "";
    return /student(\.html)?$/i.test(p) || q.indexOf("view=student") !== -1;
  }

  var IS_PUBLIC_STUDENT_VIEW = isStudentPublicPage();

  // ==========================================================================
  // CẤU HÌNH URL GOOGLE APPS SCRIPT WEB APP (/exec)
  // ==========================================================================
  var DEFAULT_GAS_WEB_APP_URL = "https://script.google.com/macros/s/AKfycbxXPCoZhgGIJUdlLJXJQ1pqSMy47vezSzehJOPEqXe-4bgY0NyWsU5IDf6ZObMJ09E39g/exec";
  var STORAGE_KEY_GAS_URL = "ASEAN_QLHV_GAS_EXEC_URL_V1";
  var STORAGE_KEY_ONLINE_AUTH = "ASEAN_ONLINE_AUTH_V1";
  var CLOUD_CONFIG_TOPIC = "asean_tcn_qlhv_gas_endpoint_2026_v1";
  var CLOUD_CONFIG_URL = "https://ntfy.sh/" + CLOUD_CONFIG_TOPIC;

  var PUBLIC_METHODS = {
    verifyOnlineAccess: true,
    validateOnlineSession: true,
    logoutOnlineSession: true,
    changeUserPassword: true,
    getStudentProfile: true,
    lookupStudentProfileByCccdDob: true,
    getWebAppUrl: true
  };

  var resolvedGasUrl = "";
  var configDiscoveryPromise = null;
  var pendingModalCallbacks = [];
  var isConfigModalOpen = false;
  var hasLoadedDataSuccessfully = false;

  // Trạng thái cổng bảo mật Online (24h)
  var isSecurityGateOpen = false;
  var authWaitQueue = [];

  function cleanGasUrl(raw) {
    if (!raw || typeof raw !== "string") return "";
    var u = raw.trim();
    if (!u) return "";
    if (u.indexOf("https://script.google.com/macros/s/") === 0) {
      u = u.split("?")[0].split("#")[0];
      return u;
    }
    return "";
  }

  // Kiểm tra query ?gasUrl=...
  try {
    var sp = new URLSearchParams(window.location.search);
    var fromQuery = cleanGasUrl(sp.get("gasUrl") || "");
    if (fromQuery) {
      localStorage.setItem(STORAGE_KEY_GAS_URL, fromQuery);
    }
  } catch (eQ) {}

  function getLocalGasUrl() {
    if (resolvedGasUrl) return resolvedGasUrl;
    var winOverride = cleanGasUrl(window.ASEAN_GAS_WEB_APP_URL || "");
    if (winOverride) {
      resolvedGasUrl = winOverride;
      return resolvedGasUrl;
    }
    try {
      var saved = cleanGasUrl(localStorage.getItem(STORAGE_KEY_GAS_URL) || "");
      if (saved) {
        resolvedGasUrl = saved;
        return resolvedGasUrl;
      }
    } catch (eS) {}
    var def = cleanGasUrl(DEFAULT_GAS_WEB_APP_URL);
    if (def) {
      resolvedGasUrl = def;
      return resolvedGasUrl;
    }
    return "";
  }

  function saveGasUrlEverywhere(url, broadcastCloud) {
    var clean = cleanGasUrl(url);
    if (!clean) return "";
    resolvedGasUrl = clean;
    try {
      localStorage.setItem(STORAGE_KEY_GAS_URL, clean);
    } catch (e) {}

    updateFloatingBadgeStatus(true);

    if (broadcastCloud) {
      fetch("/api/rpc", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "set_config", gasUrl: clean })
      }).catch(function () {});

      fetch(CLOUD_CONFIG_URL, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({ type: "ASEAN_GAS_CONFIG", gasUrl: clean, ts: Date.now() })
      }).catch(function () {});
    }
    return clean;
  }

  function discoverGasUrlAsync() {
    var existing = getLocalGasUrl();
    if (existing) return Promise.resolve(existing);
    if (configDiscoveryPromise) return configDiscoveryPromise;

    configDiscoveryPromise = new Promise(function (resolve) {
      fetch("/api/rpc?action=config", { method: "GET", cache: "no-store" })
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (data) {
          if (data && data.gasUrl && cleanGasUrl(data.gasUrl)) {
            resolve(saveGasUrlEverywhere(data.gasUrl, false));
            return true;
          }
          return false;
        })
        .catch(function () { return false; })
        .then(function (foundOnVercel) {
          if (foundOnVercel) return;
          return fetch(CLOUD_CONFIG_URL + "/json?poll=1&since=all", { method: "GET", cache: "no-store" })
            .then(function (r) { return r.ok ? r.text() : ""; })
            .then(function (text) {
              if (!text) return "";
              var lines = text.trim().split("\n");
              var latestUrl = "";
              for (var i = lines.length - 1; i >= 0; i--) {
                try {
                  var msg = JSON.parse(lines[i]);
                  if (msg && msg.message) {
                    var payload = JSON.parse(msg.message);
                    if (payload && payload.type === "ASEAN_GAS_CONFIG" && cleanGasUrl(payload.gasUrl)) {
                      latestUrl = cleanGasUrl(payload.gasUrl);
                      break;
                    }
                  }
                } catch (eLine) {}
              }
              if (latestUrl) {
                return saveGasUrlEverywhere(latestUrl, false);
              }
              return "";
            })
            .catch(function () { return ""; })
            .then(function (cloudUrl) {
              resolve(cloudUrl || "");
            });
        });
    }).finally(function () {
      configDiscoveryPromise = null;
    });

    return configDiscoveryPromise;
  }

  // ==========================================================================
  // QUẢN LÝ PHIÊN ĐĂNG NHẬP ONLINE 24 GIỜ
  // ==========================================================================
  function getSavedOnlineSession() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY_ONLINE_AUTH);
      if (!raw) return null;
      var sess = JSON.parse(raw);
      if (sess && sess.token && sess.expiresAt && Date.now() < Number(sess.expiresAt)) {
        return sess;
      }
      localStorage.removeItem(STORAGE_KEY_ONLINE_AUTH);
    } catch (e) {}
    return null;
  }

  var VIEW_ONLY_USERS = {
    khanhbang: true,
    vinhhien: true
  };

  function isSessionViewOnly(sess) {
    if (!sess) return false;
    var uname = String(sess.username || "").toLowerCase().trim();
    var role = String(sess.role || "").toUpperCase().trim();
    return Boolean(sess.viewOnly || VIEW_ONLY_USERS[uname] || role === "VIEWER" || role === "READONLY");
  }

  function saveOnlineSession(sess) {
    if (!sess || !sess.token) return;
    var isViewer = isSessionViewOnly(sess);
    try {
      localStorage.setItem(STORAGE_KEY_ONLINE_AUTH, JSON.stringify({
        token: sess.token,
        expiresAt: sess.expiresAt,
        user: sess.user,
        username: sess.username,
        role: isViewer ? "VIEWER" : sess.role,
        viewOnly: isViewer
      }));
    } catch (e) {}
    syncSessionToAppNavbar(sess);
  }

  function clearOnlineSession() {
    try {
      localStorage.removeItem(STORAGE_KEY_ONLINE_AUTH);
    } catch (e) {}
    try {
      if (typeof window.clearClientDataCache === "function") {
        window.clearClientDataCache();
      }
    } catch (e2) {}
  }

  function syncSessionToAppNavbar(sess) {
    if (!sess || !sess.username) return;
    var isViewer = isSessionViewOnly(sess);
    if (document.body) {
      document.body.classList.toggle("view-only-mode", isViewer);
    }
    var remainingMs = Math.max(60000, (Number(sess.expiresAt) || (Date.now() + 86400000)) - Date.now());
    var userObj = {
      success: true,
      user: sess.user || sess.username,
      username: sess.username,
      role: isViewer ? "VIEWER" : (sess.role || "USER"),
      viewOnly: isViewer
    };
    if (typeof window.saveAuthCookie === "function") {
      try {
        window.saveAuthCookie(userObj, remainingMs);
        if (typeof window.updateNavbarUserStatus === "function") {
          window.updateNavbarUserStatus();
        }
        if (typeof window.applyStudentModalPermissions === "function") {
          window.applyStudentModalPermissions();
        }
      } catch (e) {}
    }
  }

  // Che kín giao diện nền ngay trong <head> nếu chưa đăng nhập (chống lộ giao diện khi tải trang)
  function applyPageCloak() {
    if (IS_PUBLIC_STUDENT_VIEW) return;
    if (document.getElementById("asean-gate-cloak")) return;
    var style = document.createElement("style");
    style.id = "asean-gate-cloak";
    style.textContent = [
      "html, body { overflow: hidden !important; background: #0b1324 !important; }",
      "body > *:not(#asean-security-gate):not(#asean-gas-config-overlay) { visibility: hidden !important; opacity: 0 !important; pointer-events: none !important; }"
    ].join("\n");
    (document.head || document.documentElement).appendChild(style);
  }

  function removePageCloak() {
    var cloak = document.getElementById("asean-gate-cloak");
    if (cloak && cloak.parentNode) {
      cloak.parentNode.removeChild(cloak);
    }
  }

  if (!IS_PUBLIC_STUDENT_VIEW && !getSavedOnlineSession()) {
    applyPageCloak();
  }

  // ==========================================================================
  // BẢNG BẢO MẬT ĐĂNG NHẬP (USERNAME + PASSWORD TỪ SHEET USERS)
  // ==========================================================================
  function showSecurityGateModal(initialErrorMsg) {
    if (IS_PUBLIC_STUDENT_VIEW) return;
    applyPageCloak();

    if (isSecurityGateOpen) {
      var errBox = document.getElementById("asean-gate-err");
      if (errBox && initialErrorMsg) {
        errBox.style.display = "block";
        errBox.textContent = initialErrorMsg;
      }
      return;
    }
    isSecurityGateOpen = true;

    function mountGate() {
      var old = document.getElementById("asean-security-gate");
      if (old) old.remove();

      var gate = document.createElement("div");
      gate.id = "asean-security-gate";
      gate.style.cssText = [
        "position:fixed",
        "inset:0",
        "z-index:2147483645",
        "display:flex",
        "align-items:center",
        "justify-content:center",
        "padding:18px",
        "overflow-y:auto",
        "background:radial-gradient(circle at 20% 20%, rgba(37,99,235,0.22) 0%, rgba(15,23,42,0.97) 55%, #070d1a 100%)",
        "font-family:'Be Vietnam Pro',system-ui,-apple-system,sans-serif",
        "opacity:1",
        "transition:opacity 0.28s ease"
      ].join(";");

      gate.innerHTML = [
        '<style>',
        '  @keyframes aseanGateShake { 0%,100%{transform:translateX(0)} 20%,60%{transform:translateX(-7px)} 40%,80%{transform:translateX(7px)} }',
        '  .asean-gate-shake { animation: aseanGateShake 0.36s ease; }',
        '  .asean-gate-input:focus { border-color:#c5a059 !important; box-shadow:0 0 0 3px rgba(197,160,89,0.2) !important; background:#fff !important; }',
        '  .asean-gate-btn:hover:not(:disabled) { transform:translateY(-1px); box-shadow:0 10px 24px rgba(197,160,89,0.35) !important; }',
        '  .asean-gate-btn:active:not(:disabled) { transform:translateY(0); }',
        '  .asean-gate-link { background:transparent; border:none; padding:2px 0; font-size:12px; font-weight:700; cursor:pointer; transition:opacity 0.15s; }',
        '  .asean-gate-link:hover { opacity:0.8; text-decoration:underline; }',
        '</style>',
        '<div id="asean-gate-card" style="width:100%;max-width:430px;margin:auto;background:#ffffff;border-radius:22px;overflow:hidden;box-shadow:0 30px 80px rgba(0,0,0,0.6), 0 0 0 1px rgba(197,160,89,0.35);">',
        '  <div style="background:linear-gradient(135deg,#0f172a 0%,#1e293b 65%,#0f172a 100%);padding:24px 24px 20px;text-align:center;border-bottom:3px solid #c5a059;position:relative;">',
        '    <div style="width:82px;height:82px;margin:0 auto 12px;border-radius:20px;background:#ffffff;border:2.5px solid #c5a059;padding:7px;box-sizing:border-box;display:flex;align-items:center;justify-content:center;box-shadow:0 12px 28px rgba(197,160,89,0.38);overflow:hidden;"><img src="./logo.png" alt="Logo ASEAN" referrerpolicy="no-referrer" onerror="this.onerror=null;this.src=\'https://lh3.googleusercontent.com/d/1hkulXtFxbkhH2DWWqr_gTYirqpeWWPQm=w512\'" style="width:100%;height:100%;object-fit:contain;display:block;" /></div>',
        '    <div style="color:#f8fafc;font-weight:800;font-size:15.5px;letter-spacing:0.6px;text-transform:uppercase;line-height:1.35;">TRƯỜNG TRUNG CẤP NGHỀ TỔNG HỢP ASEAN</div>',
        '    <div id="asean-gate-subtitle" style="color:#e2c686;font-size:11.5px;font-weight:600;letter-spacing:1.2px;text-transform:uppercase;margin-top:5px;">CỔNG XÁC THỰC TRUY CẬP HỆ THỐNG</div>',
        '  </div>',

        '  <!-- VIEW 1: ĐĂNG NHẬP -->',
        '  <form id="asean-gate-form" autocomplete="on" style="padding:24px 24px 20px;">',
        '    <div style="font-size:12.5px;color:#475569;text-align:center;margin-bottom:16px;line-height:1.5;">',
        '      Vui lòng đăng nhập bằng tài khoản nội bộ được cấp trên hệ thống để tiếp tục làm việc.',
        '    </div>',
        '    <div id="asean-gate-ok" style="display:none;background:#f0fdf4;border:1px solid #bbf7d0;color:#15803d;border-radius:10px;padding:10px 12px;font-size:12.5px;font-weight:600;margin-bottom:14px;line-height:1.45;"></div>',
        '    <div style="margin-bottom:13px;">',
        '      <label for="asean-gate-user" style="display:block;font-size:11px;font-weight:800;color:#334155;text-transform:uppercase;letter-spacing:0.6px;margin-bottom:6px;">Tên đăng nhập (Username)</label>',
        '      <input id="asean-gate-user" class="asean-gate-input" type="text" name="username" autocomplete="username" placeholder="Nhập tên đăng nhập..." required style="width:100%;box-sizing:border-box;padding:11px 14px;border:1.5px solid #cbd5e1;border-radius:12px;font-size:14px;font-weight:600;color:#0f172a;background:#f8fafc;outline:none;transition:all 0.2s;" />',
        '    </div>',
        '    <div style="margin-bottom:10px;">',
        '      <label for="asean-gate-pass" style="display:block;font-size:11px;font-weight:800;color:#334155;text-transform:uppercase;letter-spacing:0.6px;margin-bottom:6px;">Mật khẩu</label>',
        '      <div style="position:relative;">',
        '        <input id="asean-gate-pass" class="asean-gate-input" type="password" name="password" autocomplete="current-password" placeholder="••••••••" required style="width:100%;box-sizing:border-box;padding:11px 44px 11px 14px;border:1.5px solid #cbd5e1;border-radius:12px;font-size:14px;font-weight:600;color:#0f172a;background:#f8fafc;outline:none;transition:all 0.2s;" />',
        '        <button id="asean-gate-toggle-pass" type="button" title="Hiện / ẩn mật khẩu" style="position:absolute;right:10px;top:50%;transform:translateY(-50%);background:transparent;border:none;color:#64748b;cursor:pointer;font-size:16px;padding:4px 6px;">👁️</button>',
        '      </div>',
        '    </div>',
        '    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;">',
        '      <button type="button" id="asean-gate-open-change" class="asean-gate-link" style="color:#b08938;">🔑 Đổi mật khẩu</button>',
        '      <button type="button" id="asean-gate-open-forgot" class="asean-gate-link" style="color:#64748b;">Quên mật khẩu?</button>',
        '    </div>',
        '    <div id="asean-gate-err" style="display:' + (initialErrorMsg ? 'block' : 'none') + ';background:#fef2f2;border:1px solid #fecaca;color:#b91c1c;border-radius:10px;padding:10px 12px;font-size:12.5px;font-weight:600;margin-bottom:14px;line-height:1.45;">' + (initialErrorMsg || '') + '</div>',
        '    <button id="asean-gate-submit" class="asean-gate-btn" type="submit" style="width:100%;padding:13px 18px;border:none;border-radius:12px;background:linear-gradient(135deg,#0f172a 0%,#1e293b 100%);border-bottom:2px solid #c5a059;color:#fff;font-size:13.5px;font-weight:800;letter-spacing:0.6px;text-transform:uppercase;cursor:pointer;box-shadow:0 8px 20px rgba(15,23,42,0.28);transition:all 0.2s;">🔐 ĐĂNG NHẬP HỆ THỐNG</button>',
        '    <div style="margin-top:16px;padding-top:12px;border-top:1px solid #f1f5f9;display:flex;justify-content:space-between;align-items:center;font-size:11px;color:#94a3b8;">',
        '      <span>🕒 Lưu phiên 24 giờ</span>',
        '      <span>📞 Hỗ trợ: <b style="color:#64748b;">0905 01 21 31</b></span>',
        '    </div>',
        '  </form>',

        '  <!-- VIEW 2: ĐỔI MẬT KHẨU -->',
        '  <form id="asean-gate-change-form" style="display:none;padding:22px 24px 20px;">',
        '    <div style="font-size:13px;font-weight:800;color:#0f172a;text-align:center;margin-bottom:14px;text-transform:uppercase;letter-spacing:0.4px;">🔑 Thay đổi mật khẩu tài khoản</div>',
        '    <div style="margin-bottom:11px;">',
        '      <label for="asean-cpw-user" style="display:block;font-size:11px;font-weight:800;color:#334155;text-transform:uppercase;letter-spacing:0.5px;margin-bottom:5px;">Tên đăng nhập</label>',
        '      <input id="asean-cpw-user" class="asean-gate-input" type="text" placeholder="Nhập tên đăng nhập..." required style="width:100%;box-sizing:border-box;padding:10px 13px;border:1.5px solid #cbd5e1;border-radius:11px;font-size:13.5px;font-weight:600;color:#0f172a;background:#f8fafc;outline:none;" />',
        '    </div>',
        '    <div style="margin-bottom:11px;">',
        '      <label for="asean-cpw-old" style="display:block;font-size:11px;font-weight:800;color:#334155;text-transform:uppercase;letter-spacing:0.5px;margin-bottom:5px;">Mật khẩu cũ</label>',
        '      <div style="position:relative;">',
        '        <input id="asean-cpw-old" class="asean-gate-input" type="password" placeholder="Nhập mật khẩu hiện tại..." required style="width:100%;box-sizing:border-box;padding:10px 42px 10px 13px;border:1.5px solid #cbd5e1;border-radius:11px;font-size:13.5px;font-weight:600;color:#0f172a;background:#f8fafc;outline:none;" />',
        '        <button type="button" class="asean-cpw-eye" data-target="asean-cpw-old" style="position:absolute;right:9px;top:50%;transform:translateY(-50%);background:transparent;border:none;color:#64748b;cursor:pointer;font-size:15px;">👁️</button>',
        '      </div>',
        '    </div>',
        '    <div style="margin-bottom:11px;">',
        '      <label for="asean-cpw-new" style="display:block;font-size:11px;font-weight:800;color:#334155;text-transform:uppercase;letter-spacing:0.5px;margin-bottom:5px;">Mật khẩu mới (tối thiểu 6 ký tự)</label>',
        '      <div style="position:relative;">',
        '        <input id="asean-cpw-new" class="asean-gate-input" type="password" placeholder="Nhập mật khẩu mới..." required minlength="6" style="width:100%;box-sizing:border-box;padding:10px 42px 10px 13px;border:1.5px solid #cbd5e1;border-radius:11px;font-size:13.5px;font-weight:600;color:#0f172a;background:#f8fafc;outline:none;" />',
        '        <button type="button" class="asean-cpw-eye" data-target="asean-cpw-new" style="position:absolute;right:9px;top:50%;transform:translateY(-50%);background:transparent;border:none;color:#64748b;cursor:pointer;font-size:15px;">👁️</button>',
        '      </div>',
        '    </div>',
        '    <div style="margin-bottom:13px;">',
        '      <label for="asean-cpw-confirm" style="display:block;font-size:11px;font-weight:800;color:#334155;text-transform:uppercase;letter-spacing:0.5px;margin-bottom:5px;">Nhập lại mật khẩu mới</label>',
        '      <div style="position:relative;">',
        '        <input id="asean-cpw-confirm" class="asean-gate-input" type="password" placeholder="Nhập lại mật khẩu mới..." required minlength="6" style="width:100%;box-sizing:border-box;padding:10px 42px 10px 13px;border:1.5px solid #cbd5e1;border-radius:11px;font-size:13.5px;font-weight:600;color:#0f172a;background:#f8fafc;outline:none;" />',
        '        <button type="button" class="asean-cpw-eye" data-target="asean-cpw-confirm" style="position:absolute;right:9px;top:50%;transform:translateY(-50%);background:transparent;border:none;color:#64748b;cursor:pointer;font-size:15px;">👁️</button>',
        '      </div>',
        '    </div>',
        '    <div id="asean-cpw-err" style="display:none;background:#fef2f2;border:1px solid #fecaca;color:#b91c1c;border-radius:10px;padding:9px 12px;font-size:12px;font-weight:600;margin-bottom:12px;line-height:1.45;"></div>',
        '    <button id="asean-cpw-submit" class="asean-gate-btn" type="submit" style="width:100%;padding:12px 16px;border:none;border-radius:12px;background:linear-gradient(135deg,#c5a059 0%,#9a742f 100%);color:#fff;font-size:13px;font-weight:800;letter-spacing:0.5px;text-transform:uppercase;cursor:pointer;box-shadow:0 8px 18px rgba(197,160,89,0.32);transition:all 0.2s;">💾 CẬP NHẬT MẬT KHẨU</button>',
        '    <div style="text-align:center;margin-top:13px;">',
        '      <button type="button" id="asean-cpw-back" class="asean-gate-link" style="color:#475569;">← Quay lại đăng nhập</button>',
        '    </div>',
        '  </form>',

        '  <!-- VIEW 3: QUÊN MẬT KHẨU -->',
        '  <div id="asean-gate-forgot-view" style="display:none;padding:24px 24px 22px;text-align:center;">',
        '    <div style="width:52px;height:52px;margin:0 auto 12px;border-radius:50%;background:#eff6ff;color:#2563eb;display:flex;align-items:center;justify-content:center;font-size:24px;">🛟</div>',
        '    <div style="font-size:15px;font-weight:800;color:#0f172a;margin-bottom:8px;">Quên mật khẩu đăng nhập?</div>',
        '    <div style="font-size:13px;color:#475569;line-height:1.55;margin-bottom:16px;">',
        '      Để đảm bảo bảo mật dữ liệu nhà trường, vui lòng liên hệ quản trị viên để được cấp lại mật khẩu:',
        '    </div>',
        '    <div style="background:#f8fafc;border:1.5px solid #e2e8f0;border-radius:14px;padding:14px;margin-bottom:16px;">',
        '      <div style="font-size:11px;font-weight:700;color:#64748b;text-transform:uppercase;letter-spacing:0.6px;">Quản trị viên hệ thống</div>',
        '      <div style="font-size:22px;font-weight:900;color:#1d4ed8;letter-spacing:1px;margin:4px 0 12px;">0905 01 21 31</div>',
        '      <div style="display:flex;gap:8px;justify-content:center;">',
        '        <a href="tel:0905012131" style="flex:1;text-decoration:none;padding:9px 12px;border-radius:10px;background:#16a34a;color:#fff;font-size:12.5px;font-weight:700;">📞 Gọi điện</a>',
        '        <a href="https://zalo.me/0905012131" target="_blank" rel="noopener" style="flex:1;text-decoration:none;padding:9px 12px;border-radius:10px;background:#0068ff;color:#fff;font-size:12.5px;font-weight:700;">💬 Nhắn Zalo</a>',
        '      </div>',
        '    </div>',
        '    <button type="button" id="asean-forgot-back" class="asean-gate-btn" style="width:100%;padding:12px 16px;border:none;border-radius:12px;background:#0f172a;color:#fff;font-size:13px;font-weight:800;cursor:pointer;">← QUAY LẠI ĐĂNG NHẬP</button>',
        '  </div>',
        '</div>'
      ].join("");

      document.body.appendChild(gate);

      var cardEl = document.getElementById("asean-gate-card");
      var subtitleEl = document.getElementById("asean-gate-subtitle");
      var formEl = document.getElementById("asean-gate-form");
      var changeFormEl = document.getElementById("asean-gate-change-form");
      var forgotViewEl = document.getElementById("asean-gate-forgot-view");

      var userInput = document.getElementById("asean-gate-user");
      var passInput = document.getElementById("asean-gate-pass");
      var toggleBtn = document.getElementById("asean-gate-toggle-pass");
      var errEl = document.getElementById("asean-gate-err");
      var okEl = document.getElementById("asean-gate-ok");
      var submitBtn = document.getElementById("asean-gate-submit");

      var cpwUser = document.getElementById("asean-cpw-user");
      var cpwOld = document.getElementById("asean-cpw-old");
      var cpwNew = document.getElementById("asean-cpw-new");
      var cpwConfirm = document.getElementById("asean-cpw-confirm");
      var cpwErr = document.getElementById("asean-cpw-err");
      var cpwSubmit = document.getElementById("asean-cpw-submit");

      function switchGateView(mode) {
        formEl.style.display = (mode === "login") ? "block" : "none";
        changeFormEl.style.display = (mode === "change") ? "block" : "none";
        forgotViewEl.style.display = (mode === "forgot") ? "block" : "none";

        if (mode === "login") {
          subtitleEl.textContent = "CỔNG XÁC THỰC TRUY CẬP HỆ THỐNG";
          setTimeout(function () { (userInput.value ? passInput : userInput).focus(); }, 50);
        } else if (mode === "change") {
          subtitleEl.textContent = "ĐỔI MẬT KHẨU TÀI KHOẢN";
          cpwErr.style.display = "none";
          if (!cpwUser.value && userInput.value) cpwUser.value = userInput.value.trim();
          cpwOld.value = "";
          cpwNew.value = "";
          cpwConfirm.value = "";
          setTimeout(function () { (cpwUser.value ? cpwOld : cpwUser).focus(); }, 50);
        } else if (mode === "forgot") {
          subtitleEl.textContent = "HỖ TRỢ KHÔI PHỤC MẬT KHẨU";
        }
      }

      document.getElementById("asean-gate-open-change").onclick = function () { switchGateView("change"); };
      document.getElementById("asean-gate-open-forgot").onclick = function () { switchGateView("forgot"); };
      document.getElementById("asean-cpw-back").onclick = function () { switchGateView("login"); };
      document.getElementById("asean-forgot-back").onclick = function () { switchGateView("login"); };

      gate.querySelectorAll(".asean-cpw-eye").forEach(function (btn) {
        btn.onclick = function () {
          var targetEl = document.getElementById(btn.getAttribute("data-target"));
          if (!targetEl) return;
          if (targetEl.type === "password") {
            targetEl.type = "text";
            btn.textContent = "🙈";
          } else {
            targetEl.type = "password";
            btn.textContent = "👁️";
          }
          targetEl.focus();
        };
      });

      setTimeout(function () {
        if (userInput) userInput.focus();
      }, 60);

      toggleBtn.onclick = function () {
        if (passInput.type === "password") {
          passInput.type = "text";
          toggleBtn.textContent = "🙈";
        } else {
          passInput.type = "password";
          toggleBtn.textContent = "👁️";
        }
        passInput.focus();
      };

      function shakeCard() {
        cardEl.classList.remove("asean-gate-shake");
        void cardEl.offsetWidth;
        cardEl.classList.add("asean-gate-shake");
      }

      function showGateError(msg) {
        okEl.style.display = "none";
        errEl.style.display = "block";
        errEl.textContent = msg;
        shakeCard();
      }

      function showCpwError(msg) {
        cpwErr.style.display = "block";
        cpwErr.textContent = msg;
        shakeCard();
      }

      changeFormEl.onsubmit = function (ev) {
        ev.preventDefault();
        var u = (cpwUser.value || "").trim();
        var op = cpwOld.value || "";
        var np = cpwNew.value || "";
        var cf = cpwConfirm.value || "";

        if (!u || !op || !np || !cf) {
          showCpwError("Vui lòng nhập đầy đủ tất cả các ô thông tin.");
          return;
        }
        if (np.length < 6) {
          showCpwError("Mật khẩu mới phải có từ 6 ký tự trở lên.");
          return;
        }
        if (np === op) {
          showCpwError("Mật khẩu mới phải khác mật khẩu cũ.");
          return;
        }
        if (np !== cf) {
          showCpwError("Xác nhận mật khẩu mới không khớp.");
          return;
        }

        cpwErr.style.display = "none";
        cpwSubmit.disabled = true;
        cpwSubmit.innerText = "⏳ ĐANG CẬP NHẬT...";

        executeRpcRequest("changeUserPassword", [u, op, np], false)
          .then(function (res) {
            cpwSubmit.disabled = false;
            cpwSubmit.innerText = "💾 CẬP NHẬT MẬT KHẨU";
            if (res && res.success) {
              userInput.value = u;
              passInput.value = "";
              errEl.style.display = "none";
              okEl.style.display = "block";
              okEl.textContent = "✅ Đổi mật khẩu thành công! Vui lòng đăng nhập bằng mật khẩu mới.";
              switchGateView("login");
            } else {
              showCpwError((res && res.message) || "Không thể đổi mật khẩu. Kiểm tra lại tên đăng nhập và mật khẩu cũ.");
            }
          })
          .catch(function (err) {
            cpwSubmit.disabled = false;
            cpwSubmit.innerText = "💾 CẬP NHẬT MẬT KHẨU";
            var msg = (err && err.message) ? err.message : String(err);
            if (err && err.__auth_required) {
              msg = "Máy chủ Google Apps Script chưa mở quyền đổi mật khẩu ngoài màn hình đăng nhập. Vui lòng cập nhật file Code.gs mới nhất và bấm Triển khai -> Phiên bản mới.";
            }
            showCpwError(msg);
          });
      };

      formEl.onsubmit = function (ev) {
        ev.preventDefault();
        var u = (userInput.value || "").trim();
        var p = passInput.value || "";

        if (!u || !p) {
          showGateError("Vui lòng nhập đầy đủ Tên đăng nhập và Mật khẩu.");
          return;
        }

        errEl.style.display = "none";
        okEl.style.display = "none";
        submitBtn.disabled = true;
        submitBtn.innerText = "⏳ ĐANG XÁC THỰC...";

        executeRpcRequest("verifyOnlineAccess", [u, p], false)
          .then(function (res) {
            if (res && res.success && res.token) {
              saveOnlineSession(res);
              submitBtn.innerText = "✅ ĐĂNG NHẬP THÀNH CÔNG!";
              submitBtn.style.background = "linear-gradient(135deg,#15803d 0%,#16a34a 100%)";

              setTimeout(function () {
                isSecurityGateOpen = false;
                removePageCloak();
                gate.style.opacity = "0";
                setTimeout(function () {
                  if (gate && gate.parentNode) gate.parentNode.removeChild(gate);
                }, 260);
                flushAuthWaitQueue();
              }, 220);
            } else {
              submitBtn.disabled = false;
              submitBtn.innerText = "🔐 ĐĂNG NHẬP HỆ THỐNG";
              showGateError((res && res.message) || "Sai tên đăng nhập hoặc mật khẩu.");
              passInput.select();
            }
          })
          .catch(function (err) {
            submitBtn.disabled = false;
            submitBtn.innerText = "🔐 ĐĂNG NHẬP HỆ THỐNG";
            var msg = (err && err.message) ? err.message : String(err);
            if (msg.indexOf("verifyOnlineAccess") !== -1) {
              msg = "Máy chủ Google Apps Script chưa cập nhật Code.gs mới nhất (thiếu hàm verifyOnlineAccess). Vui lòng copy Code.gs lên Google Apps Script và bấm Triển khai -> Phiên bản mới.";
            }
            showGateError(msg);
          });
      };
    }

    if (document.body) {
      mountGate();
    } else {
      window.addEventListener("DOMContentLoaded", mountGate, { once: true });
    }
  }

  function flushAuthWaitQueue() {
    var pending = authWaitQueue.slice();
    authWaitQueue = [];
    if (pending.length === 0) {
      if (typeof window.refreshData === "function") {
        window.refreshData();
      }
      return;
    }
    pending.forEach(function (job) {
      invokeRemoteGasMethod(job.method, job.args, job.successHandler, job.failureHandler, job.userObject);
    });
  }

  function performOnlineLogout() {
    var sess = getSavedOnlineSession();
    var tok = sess && sess.token ? sess.token : "";
    clearOnlineSession();
    if (typeof window.clearAuthCookie === "function") {
      try { window.clearAuthCookie(); } catch (e) {}
    }
    var finalize = function () {
      window.location.reload();
    };
    if (tok) {
      executeRpcRequest("logoutOnlineSession", [tok], false)
        .then(finalize)
        .catch(finalize);
    } else {
      finalize();
    }
  }

  // Bọc nút Đăng nhập/Đăng xuất trên Navbar để khi đăng xuất sẽ khóa luôn cổng bảo mật Online
  function hookNavbarAuthIntegration() {
    if (IS_PUBLIC_STUDENT_VIEW) return;

    var sess = getSavedOnlineSession();
    if (sess) {
      syncSessionToAppNavbar(sess);
    }

    if (typeof window.handleNavbarLogin === "function" && !window.__aseanNavbarHooked) {
      window.__aseanNavbarHooked = true;
      window.handleNavbarLogin = function () {
        var curSess = getSavedOnlineSession();
        var displayName = (curSess && curSess.user) ? curSess.user : "Tài khoản hiện tại";
        var curUsername = (curSess && curSess.username) ? curSess.username : "";
        if (typeof Swal !== "undefined") {
          Swal.fire({
            title: "Đang đăng nhập: " + displayName,
            text: "Bạn muốn đổi mật khẩu hay đăng xuất và khóa màn hình truy cập?",
            icon: "info",
            showDenyButton: true,
            showCancelButton: true,
            confirmButtonText: "Đăng xuất & Khóa",
            denyButtonText: "🔑 Đổi mật khẩu",
            cancelButtonText: "Đóng",
            confirmButtonColor: "#dc3545",
            denyButtonColor: "#c5a059"
          }).then(function (result) {
            if (result.isConfirmed) {
              performOnlineLogout();
            } else if (result.isDenied && typeof window.promptChangePassword === "function") {
              window.promptChangePassword();
              setTimeout(function () {
                var uEl = document.getElementById("change-user");
                if (uEl && curUsername) uEl.value = curUsername;
              }, 80);
            }
          });
        } else {
          if (confirm("Đăng xuất khỏi tài khoản " + displayName + " và khóa màn hình?")) {
            performOnlineLogout();
          }
        }
      };
    }
  }

  // ==========================================================================
  // GIAO DIỆN CẤU HÌNH KẾT NỐI GOOGLE APPS SCRIPT (Alt + Shift + G)
  // ==========================================================================
  function promptForGasUrlModal(forceOpen) {
    return new Promise(function (resolve) {
      var current = getLocalGasUrl();
      if (current && !forceOpen) {
        resolve(current);
        return;
      }

      pendingModalCallbacks.push(resolve);
      if (isConfigModalOpen) return;
      isConfigModalOpen = true;

      function mountModal() {
        var old = document.getElementById("asean-gas-config-overlay");
        if (old) old.remove();

        var overlay = document.createElement("div");
        overlay.id = "asean-gas-config-overlay";
        overlay.style.cssText = [
          "position:fixed",
          "inset:0",
          "background:rgba(15,23,42,0.82)",
          "backdrop-filter:blur(8px)",
          "z-index:2147483646",
          "display:flex",
          "align-items:center",
          "justify-content:center",
          "padding:16px",
          "font-family:'Be Vietnam Pro',system-ui,-apple-system,sans-serif"
        ].join(";");

        var currentVal = getLocalGasUrl();

        overlay.innerHTML = [
          '<div style="background:#ffffff;width:100%;max-width:560px;border-radius:18px;box-shadow:0 25px 60px rgba(0,0,0,0.45);overflow:hidden;border:1px solid rgba(197,160,89,0.4);">',
          '  <div style="background:linear-gradient(135deg,#0f172a 0%,#1e293b 100%);color:#fff;padding:18px 22px;border-bottom:2px solid #c5a059;display:flex;align-items:center;justify-content:space-between;">',
          '    <div style="display:flex;align-items:center;gap:10px;">',
          '      <span style="font-size:20px;">🔗</span>',
          '      <div>',
          '        <div style="font-weight:800;font-size:15px;letter-spacing:0.4px;text-transform:uppercase;">Kết nối Máy chủ Google Sheets & Drive</div>',
          '        <div style="font-size:11px;color:#cbd5e1;">Trường Trung Cấp Nghề Tổng Hợp ASEAN</div>',
          '      </div>',
          '    </div>',
          currentVal ? '<button id="asean-gas-close-btn" style="background:transparent;border:none;color:#cbd5e1;font-size:20px;cursor:pointer;line-height:1;">&times;</button>' : '',
          '  </div>',
          '  <div style="padding:22px;">',
          '    <div style="font-size:13px;color:#334155;line-height:1.55;margin-bottom:14px;">',
          '      Dán đường dẫn <b>Web App URL (<code>/exec</code>)</b> từ Google Apps Script vào ô bên dưới:',
          '    </div>',
          '    <label style="display:block;font-size:11px;font-weight:700;color:#0f172a;text-transform:uppercase;margin-bottom:6px;">Google Apps Script Web App URL (/exec):</label>',
          '    <input id="asean-gas-url-input" type="url" placeholder="https://script.google.com/macros/s/AKfycb.../exec" value="' + (currentVal || "") + '" style="width:100%;box-sizing:border-box;padding:11px 13px;border:1.5px solid #cbd5e1;border-radius:10px;font-size:13px;color:#0f172a;outline:none;margin-bottom:10px;" />',
          '    <div id="asean-gas-status-msg" style="font-size:12px;min-height:18px;margin-bottom:12px;color:#64748b;">',
          '      💡 <i>Chỉ cần dán 1 lần duy nhất — hệ thống sẽ tự động lưu và đồng bộ cho các thiết bị khác.</i>',
          '    </div>',
          '    <div style="display:flex;justify-content:flex-end;gap:10px;">',
          currentVal ? '<button id="asean-gas-cancel-btn" type="button" style="padding:10px 16px;border-radius:10px;border:1px solid #cbd5e1;background:#fff;color:#475569;font-size:12.5px;font-weight:700;cursor:pointer;">Đóng</button>' : '',
          '      <button id="asean-gas-save-btn" type="button" style="padding:10px 20px;border-radius:10px;border:none;background:linear-gradient(135deg,#2563eb 0%,#1d4ed8 100%);color:#fff;font-size:12.5px;font-weight:800;cursor:pointer;box-shadow:0 4px 14px rgba(37,99,235,0.35);">💾 LƯU & KẾT NỐI NGAY</button>',
          '    </div>',
          '  </div>',
          '</div>'
        ].join("");

        document.body.appendChild(overlay);

        var inputEl = document.getElementById("asean-gas-url-input");
        var statusEl = document.getElementById("asean-gas-status-msg");
        var saveBtn = document.getElementById("asean-gas-save-btn");
        var closeBtn = document.getElementById("asean-gas-close-btn");
        var cancelBtn = document.getElementById("asean-gas-cancel-btn");

        function finishModal(finalUrl) {
          isConfigModalOpen = false;
          if (overlay && overlay.parentNode) overlay.parentNode.removeChild(overlay);
          var cbs = pendingModalCallbacks.slice();
          pendingModalCallbacks = [];
          cbs.forEach(function (cb) {
            try { cb(finalUrl); } catch (e) {}
          });
        }

        if (closeBtn) closeBtn.onclick = function () { finishModal(currentVal); };
        if (cancelBtn) cancelBtn.onclick = function () { finishModal(currentVal); };

        saveBtn.onclick = function () {
          var candidate = cleanGasUrl(inputEl.value);
          if (!candidate) {
            statusEl.style.color = "#dc2626";
            statusEl.innerHTML = "❌ Đường dẫn không hợp lệ! Phải bắt đầu bằng <code>https://script.google.com/macros/s/...</code>";
            return;
          }

          saveBtn.disabled = true;
          saveBtn.innerText = "⏳ ĐANG KIỂM TRA...";
          statusEl.style.color = "#2563eb";
          statusEl.innerText = "Đang kiểm tra kết nối tới Google Apps Script...";

          fetch(candidate, {
            method: "POST",
            headers: { "Content-Type": "text/plain;charset=utf-8" },
            body: JSON.stringify({ action: "ping" })
          })
            .then(function (r) { return r.json(); })
            .then(function () {
              var saved = saveGasUrlEverywhere(candidate, true);
              statusEl.style.color = "#16a34a";
              statusEl.innerText = "✅ Kết nối thành công!";
              setTimeout(function () {
                finishModal(saved);
                if (forceOpen && !isSecurityGateOpen && typeof window.refreshData === "function") {
                  window.refreshData();
                }
              }, 300);
            })
            .catch(function () {
              var saved = saveGasUrlEverywhere(candidate, true);
              finishModal(saved);
              if (forceOpen && !isSecurityGateOpen && typeof window.refreshData === "function") {
                window.refreshData();
              }
            });
        };
      }

      if (document.body) {
        mountModal();
      } else {
        window.addEventListener("DOMContentLoaded", mountModal, { once: true });
      }
    });
  }

  function ensureGasUrl() {
    var local = getLocalGasUrl();
    if (local) return Promise.resolve(local);
    return discoverGasUrlAsync().then(function (discovered) {
      if (discovered) return discovered;
      return promptForGasUrlModal(false);
    });
  }

  // Nút nhỏ góc dưới bên trái: TỰ ĐỘNG ẨN khi đã tải dữ liệu thành công.
  function setFloatingBadgeVisible(visible, isConnected) {
    var badge = document.getElementById("asean-api-cfg-btn");
    if (!badge) {
      if (!visible) return;
      injectConfigButton();
      badge = document.getElementById("asean-api-cfg-btn");
      if (!badge) return;
    }
    badge.style.display = visible ? "flex" : "none";
    var dot = badge.querySelector(".api-dot");
    if (dot && typeof isConnected === "boolean") {
      dot.style.background = isConnected ? "#22c55e" : "#ef4444";
    }
  }

  function updateFloatingBadgeStatus(isConnected) {
    if (hasLoadedDataSuccessfully && isConnected) {
      setFloatingBadgeVisible(false, true);
      return;
    }
    var badge = document.getElementById("asean-api-cfg-btn");
    if (!badge) return;
    var dot = badge.querySelector(".api-dot");
    if (dot) {
      dot.style.background = isConnected ? "#22c55e" : "#f59e0b";
    }
  }

  function injectConfigButton() {
    if (document.getElementById("asean-api-cfg-btn")) return;
    if (IS_PUBLIC_STUDENT_VIEW && getLocalGasUrl()) return;

    var btn = document.createElement("button");
    btn.id = "asean-api-cfg-btn";
    btn.type = "button";
    btn.title = "Cấu hình kết nối Google Apps Script (Alt + Shift + G)";
    btn.style.cssText = [
      "position:fixed",
      "left:12px",
      "bottom:12px",
      "z-index:9999",
      "background:rgba(15,23,42,0.88)",
      "color:#e2e8f0",
      "border:1px solid rgba(197,160,89,0.45)",
      "border-radius:999px",
      "padding:5px 11px",
      "font-size:11px",
      "font-weight:700",
      "display:" + (hasLoadedDataSuccessfully ? "none" : "flex"),
      "align-items:center",
      "gap:6px",
      "cursor:pointer",
      "box-shadow:0 4px 12px rgba(0,0,0,0.25)",
      "backdrop-filter:blur(6px)",
      "opacity:0.65",
      "transition:opacity 0.2s,transform 0.2s"
    ].join(";");
    var hasUrl = !!getLocalGasUrl();
    btn.innerHTML = '<span class="api-dot" style="width:7px;height:7px;border-radius:50%;background:' + (hasUrl ? '#22c55e' : '#f59e0b') + ';display:inline-block;"></span><span>API</span>';
    btn.onmouseenter = function () { btn.style.opacity = "1"; btn.style.transform = "translateY(-1px)"; };
    btn.onmouseleave = function () { btn.style.opacity = "0.65"; btn.style.transform = "none"; };
    btn.onclick = function () { promptForGasUrlModal(true); };
    document.body.appendChild(btn);
  }

  window.addEventListener("DOMContentLoaded", function () {
    injectConfigButton();
    discoverGasUrlAsync();

    if (!IS_PUBLIC_STUDENT_VIEW && !getSavedOnlineSession()) {
      showSecurityGateModal("");
    }
    // Chờ script inline của Index.html khai báo xong rồi đồng bộ nút Đăng nhập/Đăng xuất
    setTimeout(hookNavbarAuthIntegration, 0);
  });

  window.addEventListener("load", function () {
    hookNavbarAuthIntegration();
  });

  window.addEventListener("keydown", function (e) {
    if (e.altKey && e.shiftKey && (e.key === "G" || e.key === "g")) {
      e.preventDefault();
      promptForGasUrlModal(true);
    }
  });

  // Helper lấy Base URL hiện tại của ứng dụng Web (phục vụ tạo QR Code hồ sơ học viên)
  window.getAppBaseUrl = function () {
    var origin = window.location.origin || "";
    var path = (window.location.pathname || "/").replace(/\/(index|student)\.html$/i, "").replace(/\/$/, "");
    return origin + path;
  };

  window.openAseanApiConfig = function () {
    return promptForGasUrlModal(true);
  };

  window.logoutAseanOnline = performOnlineLogout;

  // ==========================================================================
  // HÀM GỌI RPC TỚI GOOGLE APPS SCRIPT (TRỰC TIẾP HOẶC QUA VERCEL PROXY)
  // ==========================================================================
  function executeRpcRequest(method, args, includeToken) {
    return ensureGasUrl().then(function (gasUrl) {
      if (!gasUrl) {
        throw new Error("Chưa cấu hình đường dẫn Google Apps Script Web App (/exec).");
      }

      var sess = includeToken ? getSavedOnlineSession() : null;
      var sessionToken = (sess && sess.token) ? sess.token : "";

      var payloadObj = {
        action: "rpc",
        method: method,
        args: args || [],
        sessionToken: sessionToken
      };

      return fetch(gasUrl, {
        method: "POST",
        headers: {
          "Content-Type": "text/plain;charset=utf-8"
        },
        body: JSON.stringify(payloadObj),
        redirect: "follow"
      })
        .then(function (resp) {
          if (!resp.ok) {
            throw new Error("HTTP " + resp.status);
          }
          return resp.text();
        })
        .then(function (rawText) {
          var data;
          try {
            data = JSON.parse(rawText);
          } catch (eJson) {
            throw new Error(
              "Máy chủ Google Apps Script chưa phản hồi định dạng JSON. " +
              "Vui lòng đảm bảo bạn đã copy bản Code.gs mới nhất lên Google Apps Script và bấm Triển khai (Deploy) -> Phiên bản mới (New version)."
            );
          }
          return data;
        })
        .catch(function (directErr) {
          return fetch("/api/rpc", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              action: "rpc",
              gasUrl: gasUrl,
              method: method,
              args: args || [],
              sessionToken: sessionToken
            })
          })
            .then(function (proxyResp) {
              return proxyResp.json().then(function (jsonData) {
                if (!proxyResp.ok) {
                  throw new Error((jsonData && jsonData.error) || ("HTTP " + proxyResp.status));
                }
                return jsonData;
              });
            })
            .catch(function (proxyErr) {
              if (proxyErr && proxyErr.message && proxyErr.message !== "Failed to fetch") {
                throw proxyErr;
              }
              throw directErr;
            });
        })
        .then(function (data) {
          if (data && data.__auth_required === true) {
            var authErr = new Error(data.error || "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.");
            authErr.__auth_required = true;
            throw authErr;
          }
          if (data && data.__rpc_ok === false) {
            throw new Error(data.error || "Lỗi thực thi hàm trên Google Apps Script.");
          }
          return (data && data.__rpc_ok === true) ? data.result : data;
        });
    });
  }

  function invokeRemoteGasMethod(method, args, successHandler, failureHandler, userObject) {
    if (method === "getWebAppUrl") {
      setTimeout(function () {
        if (typeof successHandler === "function") {
          successHandler(window.getAppBaseUrl(), userObject);
        }
      }, 0);
      return;
    }

    var isPublic = !!PUBLIC_METHODS[method];

    // Nếu không phải trang QR công khai và chưa có phiên 24h -> chặn lại vào hàng đợi & mở Bảng Bảo Mật
    if (!IS_PUBLIC_STUDENT_VIEW && !isPublic) {
      var curSess = getSavedOnlineSession();
      if (!curSess || !curSess.token) {
        authWaitQueue.push({
          method: method,
          args: args,
          successHandler: successHandler,
          failureHandler: failureHandler,
          userObject: userObject
        });
        showSecurityGateModal("");
        return;
      }
    }

    executeRpcRequest(method, args, !isPublic)
      .then(function (result) {
        hasLoadedDataSuccessfully = true;
        setFloatingBadgeVisible(false, true);
        if (typeof window.clearClientDataCache === "function" && /^(save|update|batch|delete|processXml|fixExisting|resync|clearDvhc)/i.test(method)) {
          window.clearClientDataCache();
        }
        if (typeof successHandler === "function") {
          successHandler(result, userObject);
        }
      })
      .catch(function (err) {
        // Nếu Backend từ chối do phiên hết hạn / chưa hợp lệ -> xóa token cũ, mở lại Bảng Bảo Mật và giữ lệnh chờ
        if (err && err.__auth_required && !IS_PUBLIC_STUDENT_VIEW) {
          clearOnlineSession();
          if (typeof window.clearAuthCookie === "function") {
            try { window.clearAuthCookie(); } catch (eC) {}
          }
          authWaitQueue.push({
            method: method,
            args: args,
            successHandler: successHandler,
            failureHandler: failureHandler,
            userObject: userObject
          });
          showSecurityGateModal("Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại để tiếp tục.");
          return;
        }

        console.error("[GAS-SHIM] Lỗi khi gọi " + method + ":", err);
        if (!hasLoadedDataSuccessfully) {
          setFloatingBadgeVisible(true, false);
        }
        if (typeof failureHandler === "function") {
          failureHandler(err, userObject);
        }
      });
  }

  // Tạo Runner hỗ trợ đầy đủ chuỗi .withSuccessHandler().withFailureHandler().withUserObject()
  function createRunner(state) {
    var currentState = state || {
      onSuccess: null,
      onFailure: null,
      userObject: undefined
    };

    var baseTarget = {
      withSuccessHandler: function (fn) {
        return createRunner({
          onSuccess: fn,
          onFailure: currentState.onFailure,
          userObject: currentState.userObject
        });
      },
      withFailureHandler: function (fn) {
        return createRunner({
          onSuccess: currentState.onSuccess,
          onFailure: fn,
          userObject: currentState.userObject
        });
      },
      withUserObject: function (obj) {
        return createRunner({
          onSuccess: currentState.onSuccess,
          onFailure: currentState.onFailure,
          userObject: obj
        });
      }
    };

    return new Proxy(baseTarget, {
      get: function (target, prop) {
        if (prop in target) {
          return target[prop];
        }
        if (typeof prop === "symbol" || prop === "then" || prop === "toJSON") {
          return undefined;
        }
        return function () {
          var callArgs = Array.prototype.slice.call(arguments);
          invokeRemoteGasMethod(
            String(prop),
            callArgs,
            currentState.onSuccess,
            currentState.onFailure,
            currentState.userObject
          );
        };
      }
    });
  }

  window.google = window.google || {};
  window.google.script = window.google.script || {};
  window.google.script.run = createRunner();

  // ==========================================================================
  // TỰ ĐỘNG KIỂM TRA & CẬP NHẬT PHIÊN BẢN MỚI CHO APP LƯU RA MÀN HÌNH CHÍNH (PWA)
  // ==========================================================================
  (function initAutoAppUpdater() {
    var VERSION_CHECK_THROTTLE_MS = 15000;
    var VERSION_POLL_INTERVAL_MS = 5 * 60 * 1000;
    var LOOP_GUARD_KEY = "ASEAN_AUTO_UPDATED_VER";
    var lastCheckTs = 0;
    var isUpdatingNow = false;
    var pendingNewVersion = "";

    function getCurrentHtmlVersion() {
      var meta = document.querySelector('meta[name="app-version"]');
      return meta ? String(meta.getAttribute("content") || "").trim() : "";
    }

    function isUserActivelyEditing() {
      try {
        if (document.querySelector(".modal.show")) return true;
        var act = document.activeElement;
        if (act && /^(INPUT|TEXTAREA|SELECT)$/i.test(act.tagName)) {
          // Nếu đang gõ tài khoản ở cổng đăng nhập và đã gõ dở ký tự -> không cắt ngang
          if (act.value && String(act.value).trim().length > 0) return true;
        }
      } catch (e) {}
      return false;
    }

    function performAutoReload(targetVersion) {
      if (isUpdatingNow) return;
      isUpdatingNow = true;
      try {
        sessionStorage.setItem(LOOP_GUARD_KEY, targetVersion);
        sessionStorage.setItem("ASEAN_FORCE_SYNC_ONCE", "1");
      } catch (e) {}
      try {
        if (typeof window.clearClientDataCache === "function") {
          window.clearClientDataCache();
        }
      } catch (e2) {}

      // Hiện thông báo gọn nhẹ trước khi nạp bản mới (giữ nguyên phiên đăng nhập)
      try {
        if (document.body) {
          var existing = document.getElementById("asean-auto-update-pill");
          if (existing) existing.remove();
          var pill = document.createElement("div");
          pill.id = "asean-auto-update-pill";
          pill.style.cssText = [
            "position:fixed", "top:14px", "left:50%", "transform:translateX(-50%)",
            "z-index:2147483647", "background:#0f172a", "color:#f8fafc",
            "border:1.5px solid #c5a059", "border-radius:999px",
            "padding:9px 18px", "font-size:12.5px", "font-weight:700",
            "font-family:'Be Vietnam Pro',system-ui,sans-serif",
            "box-shadow:0 12px 30px rgba(0,0,0,0.35)", "white-space:nowrap"
          ].join(";");
          pill.textContent = "✨ Đang tự động cập nhật phiên bản mới...";
          document.body.appendChild(pill);
        }
      } catch (eUi) {}

      var doReplace = function () {
        try {
          var u = new URL(window.location.href);
          u.searchParams.set("_v", targetVersion + "-" + Date.now());
          window.location.replace(u.toString());
        } catch (eU) {
          window.location.reload();
        }
      };

      if (window.caches && typeof window.caches.keys === "function") {
        window.caches.keys()
          .then(function (keys) { return Promise.all(keys.map(function (k) { return window.caches.delete(k); })); })
          .catch(function () {})
          .finally(function () { setTimeout(doReplace, 450); });
      } else {
        setTimeout(doReplace, 450);
      }
    }

    function showDeferredUpdateBanner(targetVersion) {
      pendingNewVersion = targetVersion;
      if (!document.body || document.getElementById("asean-update-ready-pill")) return;
      var btn = document.createElement("button");
      btn.id = "asean-update-ready-pill";
      btn.type = "button";
      btn.style.cssText = [
        "position:fixed", "right:14px", "bottom:16px", "z-index:2147483646",
        "background:linear-gradient(135deg,#0f172a,#1d4ed8)", "color:#ffffff",
        "border:1.5px solid #c5a059", "border-radius:999px",
        "padding:10px 16px", "font-size:12.5px", "font-weight:800",
        "font-family:'Be Vietnam Pro',system-ui,sans-serif",
        "cursor:pointer", "box-shadow:0 10px 26px rgba(15,23,42,0.35)"
      ].join(";");
      btn.textContent = "✨ Có phiên bản mới • Chạm để cập nhật";
      btn.onclick = function () {
        btn.remove();
        performAutoReload(targetVersion);
      };
      document.body.appendChild(btn);
    }

    function checkForAppUpdate(forceCheck) {
      if (isUpdatingNow) return;
      var now = Date.now();
      if (!forceCheck && (now - lastCheckTs) < VERSION_CHECK_THROTTLE_MS) return;
      lastCheckTs = now;

      fetch("./version.json?_t=" + now, { method: "GET", cache: "no-store" })
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (info) {
          var remoteVer = info && info.version ? String(info.version).trim() : "";
          if (!remoteVer) return;
          var currentVer = getCurrentHtmlVersion();
          if (remoteVer === currentVer) {
            try { sessionStorage.removeItem(LOOP_GUARD_KEY); } catch (e) {}
            return;
          }
          // Chống lặp vô hạn nếu mạng/proxy vẫn trả bản HTML cũ sau khi vừa thử reload
          try {
            if (sessionStorage.getItem(LOOP_GUARD_KEY) === remoteVer) return;
          } catch (eGuard) {}

          if (isUserActivelyEditing()) {
            showDeferredUpdateBanner(remoteVer);
          } else {
            performAutoReload(remoteVer);
          }
        })
        .catch(function () {});
    }

    window.checkAseanAppUpdate = checkForAppUpdate;

    // 1. Kiểm tra ngay khi mở app (kể cả máy cũ đang mở từ icon Màn hình chính)
    setTimeout(function () { checkForAppUpdate(true); }, 700);

    // 2. Tự động kiểm tra lại mỗi khi mở lại app từ Màn hình chính (iOS PWA / Android)
    document.addEventListener("visibilitychange", function () {
      if (document.visibilityState === "visible") {
        if (pendingNewVersion && !isUserActivelyEditing()) {
          performAutoReload(pendingNewVersion);
        } else {
          checkForAppUpdate(false);
        }
      }
    });

    window.addEventListener("pageshow", function (e) {
      if (e && e.persisted) {
        checkForAppUpdate(true);
      }
    });

    window.addEventListener("focus", function () {
      checkForAppUpdate(false);
    });

    // 3. Kiểm tra định kỳ nền mỗi 5 phút khi đang mở ứng dụng
    setInterval(function () {
      if (document.visibilityState === "visible") {
        checkForAppUpdate(false);
      }
    }, VERSION_POLL_INTERVAL_MS);
  })();
})();
