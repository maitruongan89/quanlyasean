const fs = require("fs");

const CONFIG_FILE = "/tmp/asean_qlhv_gas_config_v1.json";
const DEFAULT_GAS_URL = "https://script.google.com/macros/s/AKfycbxXPCoZhgGIJUdlLJXJQ1pqSMy47vezSzehJOPEqXe-4bgY0NyWsU5IDf6ZObMJ09E39g/exec";

function loadSavedGasUrl() {
  if (process.env.GAS_WEB_APP_URL && process.env.GAS_WEB_APP_URL.trim()) {
    return process.env.GAS_WEB_APP_URL.trim();
  }
  try {
    if (fs.existsSync(CONFIG_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(CONFIG_FILE, "utf8"));
      if (parsed && parsed.gasUrl) return String(parsed.gasUrl).trim();
    }
  } catch (e) {}
  return DEFAULT_GAS_URL;
}

function saveGasUrl(url) {
  try {
    fs.writeFileSync(CONFIG_FILE, JSON.stringify({ gasUrl: url, updatedAt: Date.now() }), "utf8");
  } catch (e) {}
}

module.exports = async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");

  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }

  try {
    if (req.method === "GET") {
      const action = (req.query && req.query.action) || "config";
      if (action === "config") {
        return res.status(200).json({
          ok: true,
          gasUrl: loadSavedGasUrl()
        });
      }
    }

    const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
    const action = body.action || "rpc";

    const GAS_URL_REGEX = /^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/;

    if (action === "set_config") {
      const gasUrl = String(body.gasUrl || "").trim();
      if (GAS_URL_REGEX.test(gasUrl)) {
        saveGasUrl(gasUrl);
        return res.status(200).json({ ok: true, gasUrl });
      }
      return res.status(400).json({ ok: false, error: "Invalid GAS Web App URL" });
    }

    const targetGasUrl = String(body.gasUrl || loadSavedGasUrl() || "").trim();
    if (!targetGasUrl || !GAS_URL_REGEX.test(targetGasUrl)) {
      return res.status(400).json({
        __rpc_ok: false,
        error: "URL Google Apps Script không hợp lệ hoặc chưa cấu hình."
      });
    }

    const upstreamResp = await fetch(targetGasUrl, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({
        action: "rpc",
        method: body.method || "",
        args: Array.isArray(body.args) ? body.args : [],
        sessionToken: body.sessionToken || ""
      }),
      redirect: "follow"
    });

    const rawText = await upstreamResp.text();
    let parsed;
    try {
      parsed = JSON.parse(rawText);
    } catch (e) {
      let hint = "Phản hồi từ Google Apps Script không phải JSON hợp lệ.";
      if (rawText.indexOf("doPost") !== -1) {
        hint = "Google Apps Script chưa có hàm doPost (vẫn đang chạy bản Code.gs cũ). Hãy copy file Code.gs mới nhất dán vào Google Apps Script, bấm Lưu -> Triển khai -> Quản lý các bản triển khai -> Chọn 'Phiên bản mới (New version)' -> Triển khai.";
      } else if (rawText.indexOf("accounts.google.com") !== -1 || rawText.indexOf("ServiceLogin") !== -1) {
        hint = "Web App Google Apps Script chưa mở quyền công khai. Hãy chỉnh mục 'Ai có quyền truy cập' thành 'Bất kỳ ai (Anyone)' khi Triển khai.";
      }
      return res.status(502).json({
        __rpc_ok: false,
        error: hint
      });
    }

    return res.status(200).json(parsed);
  } catch (err) {
    return res.status(500).json({
      __rpc_ok: false,
      error: (err && err.message) ? err.message : String(err)
    });
  }
};
