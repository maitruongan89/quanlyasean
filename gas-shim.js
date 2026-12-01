/**
 * ============================================================================
 * TRƯỜNG TCN TH ASEAN - GOOGLE APPS SCRIPT BRIDGE (gas-shim.js)
 * ============================================================================
 * Cầu nối giúp toàn bộ giao diện Index.html & StudentProfile.html chạy trực tiếp
 * trên GitHub Pages / Vercel mà vẫn đọc/ghi dữ liệu thật trên Google Sheets & Drive.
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

  // ==========================================================================
  // CẤU HÌNH URL GOOGLE APPS SCRIPT WEB APP (/exec)
  // Có thể dán cố định link /exec vào DEFAULT_GAS_WEB_APP_URL bên dưới,
  // hoặc nhập trực tiếp trên giao diện Web (hệ thống sẽ tự động đồng bộ toàn hệ thống).
  // ==========================================================================
  var DEFAULT_GAS_WEB_APP_URL = "https://script.google.com/macros/s/AKfycbxXPCoZhgGIJUdlLJXJQ1pqSMy47vezSzehJOPEqXe-4bgY0NyWsU5IDf6ZObMJ09E39g/exec";
  var STORAGE_KEY_GAS_URL = "ASEAN_QLHV_GAS_EXEC_URL_V1";
  var CLOUD_CONFIG_TOPIC = "asean_tcn_qlhv_gas_endpoint_2026_v1";
  var CLOUD_CONFIG_URL = "https://ntfy.sh/" + CLOUD_CONFIG_TOPIC;

  var resolvedGasUrl = "";
  var configDiscoveryPromise = null;
  var pendingModalCallbacks = [];
  var isModalOpen = false;

  function cleanGasUrl(raw) {
    if (!raw || typeof raw !== "string") return "";
    var u = raw.trim();
    if (!u) return "";
    // Chỉ chấp nhận URL hợp lệ của Google Apps Script
    if (u.indexOf("https://script.google.com/macros/s/") === 0) {
      // Nếu người dùng dán link /dev hoặc thiếu /exec thì chuẩn hóa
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
      // 1. Lưu lên Vercel Serverless /api/rpc (nếu chạy trên Vercel)
      fetch("/api/rpc", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "set_config", gasUrl: clean })
      }).catch(function () {});

      // 2. Lưu lên kênh Cloud Config để mọi máy tính / điện thoại khác tự nhận
      fetch(CLOUD_CONFIG_URL, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({ type: "ASEAN_GAS_CONFIG", gasUrl: clean, ts: Date.now() })
      }).catch(function () {});
    }
    return clean;
  }

  // Tự động tìm URL đã cấu hình từ Vercel /api/rpc hoặc Cloud Config
  function discoverGasUrlAsync() {
    var existing = getLocalGasUrl();
    if (existing) return Promise.resolve(existing);
    if (configDiscoveryPromise) return configDiscoveryPromise;

    configDiscoveryPromise = new Promise(function (resolve) {
      // Bước 1: Thử hỏi /api/rpc?action=config (trên Vercel)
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
          // Bước 2: Thử lấy bản ghi cấu hình gần nhất từ Cloud Config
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
  // GIAO DIỆN CẤU HÌNH KẾT NỐI GOOGLE APPS SCRIPT (HIỆN KHI CHƯA CÓ URL)
  // ==========================================================================
  function promptForGasUrlModal(forceOpen) {
    return new Promise(function (resolve) {
      var current = getLocalGasUrl();
      if (current && !forceOpen) {
        resolve(current);
        return;
      }

      pendingModalCallbacks.push(resolve);
      if (isModalOpen) return;
      isModalOpen = true;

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
          '      Để ứng dụng trên <b>GitHub / Vercel</b> đồng bộ dữ liệu trực tiếp với Google Sheets và Google Drive của trường, vui lòng dán đường dẫn <b>Web App URL (<code>/exec</code>)</b> từ Google Apps Script vào ô bên dưới:',
          '    </div>',
          '    <label style="display:block;font-size:11px;font-weight:700;color:#0f172a;text-transform:uppercase;margin-bottom:6px;">Google Apps Script Web App URL (/exec):</label>',
          '    <input id="asean-gas-url-input" type="url" placeholder="https://script.google.com/macros/s/AKfycb.../exec" value="' + (currentVal || "") + '" style="width:100%;box-sizing:border-box;padding:11px 13px;border:1.5px solid #cbd5e1;border-radius:10px;font-size:13px;color:#0f172a;outline:none;margin-bottom:10px;" />',
          '    <div id="asean-gas-status-msg" style="font-size:12px;min-height:18px;margin-bottom:12px;color:#64748b;">',
          '      💡 <i>Chỉ cần dán 1 lần duy nhất — hệ thống sẽ tự động lưu và đồng bộ cho các thiết bị khác.</i>',
          '    </div>',
          '    <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:10px 12px;font-size:11.5px;color:#475569;margin-bottom:16px;line-height:1.5;">',
          '      <b>Cách lấy link trên Google Apps Script:</b><br/>',
          '      1. Cập nhật file <code>Code.gs</code> mới nhất lên Google Apps Script.<br/>',
          '      2. Bấm <b>Triển khai (Deploy)</b> &rarr; <b>Triển khai mới (New deployment)</b> (hoặc <i>Quản lý các bản triển khai &rarr; Phiên bản mới</i>).<br/>',
          '      3. Chọn <b>Ứng dụng web (Web app)</b>, quyền truy cập: <b>Bất kỳ ai (Anyone)</b> &rarr; Copy đường dẫn <code>https://script.google.com/macros/s/.../exec</code>.',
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
          isModalOpen = false;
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
            statusEl.innerHTML = "❌ Đường dẫn không hợp lệ! Đường dẫn phải bắt đầu bằng <code>https://script.google.com/macros/s/...</code>";
            return;
          }

          saveBtn.disabled = true;
          saveBtn.innerText = "⏳ ĐANG KIỂM TRA KẾT NỐI...";
          statusEl.style.color = "#2563eb";
          statusEl.innerText = "Đang kiểm tra kết nối tới Google Apps Script...";

          // Thử ping tới GAS Web App
          fetch(candidate, {
            method: "POST",
            headers: { "Content-Type": "text/plain;charset=utf-8" },
            body: JSON.stringify({ action: "ping" })
          })
            .then(function (r) { return r.json(); })
            .then(function (res) {
              var saved = saveGasUrlEverywhere(candidate, true);
              statusEl.style.color = "#16a34a";
              statusEl.innerText = "✅ Kết nối thành công! Đang tải dữ liệu...";
              setTimeout(function () {
                finishModal(saved);
                if (forceOpen && typeof window.refreshData === "function") {
                  window.refreshData();
                }
              }, 350);
            })
            .catch(function () {
              // Ngay cả khi bản GAS cũ chưa có action ping hoặc mạng chậm, vẫn lưu và cho phép thử gọi hàm
              var saved = saveGasUrlEverywhere(candidate, true);
              finishModal(saved);
              if (forceOpen && typeof window.refreshData === "function") {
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

  // Nút nhỏ góc dưới bên trái: TỰ ĐỘNG ẨN khi đã kết nối và tải dữ liệu thành công.
  // Chỉ hiển thị lại khi gặp lỗi kết nối API. Admin vẫn có thể nhấn Alt + Shift + G bất kỳ lúc nào.
  var hasLoadedDataSuccessfully = false;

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
    // Không hiện nút cấu hình trên trang StudentProfile công khai của học viên nếu đã có kết nối
    var isStudentView = /student(\.html)?$/i.test(window.location.pathname || "") ||
      (window.location.search || "").indexOf("view=student") !== -1;
    if (isStudentView && getLocalGasUrl()) return;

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

  // ==========================================================================
  // HÀM GỌI RPC TỚI GOOGLE APPS SCRIPT (TRỰC TIẾP HOẶC QUA VERCEL PROXY)
  // ==========================================================================
  function invokeRemoteGasMethod(method, args, successHandler, failureHandler, userObject) {
    // Hàm getWebAppUrl trả về ngay địa chỉ web online để mã QR trỏ thẳng về trang web
    if (method === "getWebAppUrl") {
      setTimeout(function () {
        if (typeof successHandler === "function") {
          successHandler(window.getAppBaseUrl(), userObject);
        }
      }, 0);
      return;
    }

    ensureGasUrl()
      .then(function (gasUrl) {
        if (!gasUrl) {
          throw new Error("Chưa cấu hình đường dẫn Google Apps Script Web App (/exec).");
        }

        var payloadStr = JSON.stringify({
          action: "rpc",
          method: method,
          args: args || []
        });

        // Ưu tiên gọi trực tiếp từ trình duyệt tới Google Apps Script bằng text/plain
        // (Không bị giới hạn 4.5MB payload của Vercel khi Import XML hoặc tải ZIP ảnh,
        // và không bị lỗi CORS Preflight OPTIONS)
        return fetch(gasUrl, {
          method: "POST",
          headers: {
            "Content-Type": "text/plain;charset=utf-8"
          },
          body: payloadStr,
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
              // Nếu người dùng chưa cập nhật Code.gs có hàm doPost(e), GAS có thể trả về trang HTML
              throw new Error(
                "Máy chủ Google Apps Script chưa phản hồi định dạng JSON. " +
                "Vui lòng đảm bảo bạn đã copy bản Code.gs mới nhất lên Google Apps Script và bấm Triển khai (Deploy) -> Phiên bản mới (New version)."
              );
            }
            return data;
          })
          .catch(function (directErr) {
            // Fallback: Thử gọi qua Vercel Serverless Proxy /api/rpc nếu có
            return fetch("/api/rpc", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                action: "rpc",
                gasUrl: gasUrl,
                method: method,
                args: args || []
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
          });
      })
      .then(function (data) {
        if (data && data.__rpc_ok === false) {
          throw new Error(data.error || "Lỗi thực thi hàm trên Google Apps Script.");
        }
        var result = (data && data.__rpc_ok === true) ? data.result : data;
        // ✅ Tải dữ liệu thành công -> ẩn hẳn nút API góc dưới bên trái
        hasLoadedDataSuccessfully = true;
        setFloatingBadgeVisible(false, true);
        if (typeof successHandler === "function") {
          successHandler(result, userObject);
        }
      })
      .catch(function (err) {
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
})();
