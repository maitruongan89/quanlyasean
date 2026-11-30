const fs = require("fs");

const CONFIG_FILE = "/tmp/asean_qlhv_gas_config_v1.json";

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
  return "";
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

    if (action === "set_config") {
      const gasUrl = String(body.gasUrl || "").trim();
      if (gasUrl.indexOf("https://script.google.com/macros/s/") === 0) {
        saveGasUrl(gasUrl);
        return res.status(200).json({ ok: true, gasUrl });
      }
      return res.status(400).json({ ok: false, error: "Invalid GAS Web App URL" });
    }

    const targetGasUrl = String(body.gasUrl || loadSavedGasUrl() || "").trim();
    if (!targetGasUrl) {
      return res.status(400).json({
        __rpc_ok: false,
        error: "Chưa cấu hình GAS_WEB_APP_URL."
      });
    }

    const upstreamResp = await fetch(targetGasUrl, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({
        action: "rpc",
        method: body.method || "",
        args: Array.isArray(body.args) ? body.args : []
      }),
      redirect: "follow"
    });

    const rawText = await upstreamResp.text();
    let parsed;
    try {
      parsed = JSON.parse(rawText);
    } catch (e) {
      return res.status(502).json({
        __rpc_ok: false,
        error: "Phản hồi từ Google Apps Script không phải JSON hợp lệ. Hãy kiểm tra đã cập nhật Code.gs và Deploy New Version chưa."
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
