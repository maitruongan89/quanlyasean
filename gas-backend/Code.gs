/**
 * XML SYSTEM BC1 - VIP PRO+++ (FINAL)
 * Fix:
 *  - Date parse mạnh + ghi dạng text (@) chống Sheets tự convert
 *  - Sort theo timestamp thật (Ngày Import)
 *  - DVHC: cache theo từng mã + FIX "Xã Xã/Phường Phường"
 *
 * UI:
 *  - All courses: phân trang theo từng khóa (khóa mới nhất hiển thị trước)
 *  - All courses: Dashboard chỉ hiện 2 ô (Sở GTVT + Đơn vị đào tạo)
 *  - Thêm cột NOI_CT_MA_DVHC cuối bảng (không lệch index cũ)
 *
 * NOTE:
 *  - ĐÃ BỎ: Upload ảnh hàng loạt (theo yêu cầu)
 */

var CONFIG = {
  // Nếu script STANDALONE (không container-bound), điền ID sheet:
  SPREADSHEET_ID: "",

  SHEET_NAME: "DATA_BC1",
  DVHC_SHEET_NAME: "DVHC",
  EXTRA_INFO_SHEET_NAME: "SDT_DM",
  COURSE_GRAD_SHEET_NAME: "COURSE_GRAD",
  ACCOUNTING_SHEET_NAME: "KE_TOAN", // MỚI
  SAT_HACH_SHEET_NAME: "DATA_BC2", // MỚI
  COURSE_NAMES_SHEET_NAME: "DM_KHOA_HOC", // MỚI

  ROOT_FOLDER_ID: "1cSF2HmwKkfNC902QEhgjU6i9LtUSwihX",
  IMAGE_FOLDER_ID: "1cSF2HmwKkfNC902QEhgjU6i9LtUSwihX",
  HARDCODED_UNIT: "Trường TCN TH ASEAN",

  // ✅ BẬT FORCE_PUBLIC_FILE ĐỂ ẢNH HIỂN THỊ TRONG PRINT DIALOG
  // Tối ưu quota Drive:
  // - Folder mới tạo sẽ setSharing public 1 lần
  // - File ảnh CẦN setSharing để load được trong iframe/print
  FORCE_PUBLIC_FILE: true,
};

var TZ = Session.getScriptTimeZone() || "Asia/Bangkok";

/**
 * 0-based index mapping (khớp UI)
 * NOI_CT_MA_DVHC thêm CUỐI để không lệch index cũ
 */
var COL = {
  STT: 0,
  MA_HV: 1,
  HO_TEN: 2,
  NGAY_SINH: 3,
  SO_CMT: 4,
  GIOI_TINH: 5,
  NGAY_CAP_CMT: 6,

  SO_GPLX: 7,
  HANG_GPLX: 8,
  DV_CAP: 9,
  NOI_CAP: 10,
  NGAY_CAP: 11,
  NGAY_HH: 12,
  NGAY_TT: 13,

  SO_GTVT: 14,
  CSDT: 15,
  MA_KHOA: 16,
  MA_HANG: 17,
  SO_BCI: 18,
  NGAY_BCI: 19,
  SO_QD_KG: 20,
  SI_SO: 21,
  KHAI_GIANG: 22,
  BE_GIANG: 23,
  NGAY_QD_KG: 24,
  THOI_GIAN_DT: 25,

  MA_GD: 26,
  NGUOI_GUI: 27,
  NGAY_GUI: 28,
  NGAY_IMPORT: 29,

  DRIVE_IMAGE_ID: 30,

  // NEW
  NOI_CT_MA_DVHC: 31,
  SO_HO_SO: 32,
};

var HEADERS = [
  "STT",
  "Mã HV",
  "Họ Tên",
  "Ngày Sinh",
  "Số CMT",
  "Giới Tính",
  "Ngày Cấp CMT",
  "SỐ GPLX ĐÃ CÓ",
  "HẠNG GPLX ĐÀ CÓ",
  "ĐƠN VỊ CẤP",
  "NƠI CẤP",
  "NGÀY CẤP",
  "NGÀY HẾT HẠN",
  "NGÀY TRÚNG TUYỂN",
  "Sở Xây dựng",
  "CSĐT",
  "Mã Khóa",
  "Mã Hạng",
  "Số BCI",
  "Ngày BCI",
  "Số QĐ KG",
  "Sĩ Số",
  "Khai Giảng",
  "Bế Giảng",
  "Ngày QĐ KG",
  "Thời Gian ĐT",
  "Mã GD",
  "Người Gửi",
  "Ngày Gửi",
  "Ngày Import",
  "Drive Image ID",
  // NEW
  "NOI_CT_MA_DVHC",
  "Số Hồ Sơ",
];

var SH_COL = {
  STT: 0,
  HO_TEN: 1,
  NGAY_SINH: 2,
  CCCD: 3,
  NOI_CU_TRU: 4,
  GKSK: 5,
  BANG_LAI: 6,
  SO_XAC_NHAN: 7,
  MON_THI: 8,
  MA_KHOA: 9,
  LOAI_GPLX: 10,
  NGAY_SAT_HACH: 11,
  NGAY_IMPORT: 12,
  KET_QUA: 13,
  GHI_CHU: 14
};

var SH_HEADERS = [
  "STT",
  "Họ Tên",
  "Ngày Sinh",
  "CCCD",
  "Nơi Cư Trú",
  "GKSK",
  "Bằng Lái",
  "Số Xác Nhận",
  "Môn Thi",
  "Mã Khóa",
  "Loại GPLX",
  "Ngày Sát Hạch",
  "Ngày Import",
  "Kết Quả",
  "Ghi Chú"
];

var ONLINE_SESSION_TTL_MS = 24 * 60 * 60 * 1000; // 24 giờ
var ONLINE_SESSION_PREFIX = "ONLINE_SESS_";

var PUBLIC_RPC_METHODS_ = {
  verifyOnlineAccess: true,
  validateOnlineSession: true,
  logoutOnlineSession: true,
  changeUserPassword: true,
  getStudentProfile: true,
  lookupStudentProfileByCccdDob: true,
  getWebAppUrl: true
};

// Danh sách tài khoản CHỈ ĐƯỢC XEM (không được sửa, xóa, nhập, xuất, kế toán, in ấn...)
var VIEW_ONLY_USERS_ = {
  khanhbang: true,
  vinhhien: true
};

var VIEW_ONLY_ALLOWED_RPC_METHODS_ = {
  verifyOnlineAccess: true,
  validateOnlineSession: true,
  logoutOnlineSession: true,
  changeUserPassword: true,
  getBootstrapData: true,
  getTableData: true,
  getExtraInfo: true,
  getTuitionConfig: true,
  getBankConfig: true,
  getMessageTemplates: true,
  getStatisticsData: true,
  getExaminationData: true,
  getStudentProfile: true,
  lookupStudentProfileByCccdDob: true,
  getWebAppUrl: true,
  getCourseImagesBase64Map: true,
  getCourseImagesZip: true,
  getDriveImagesBase64Map: true,
  getStudentPhotoBase64: true
};

var MUTATING_RPC_METHODS_ = {
  processXmlData: true,
  fixExistingDatesInSheet: true,
  saveExaminationData: true,
  clearDvhcCache: true,
  resyncDriveIds: true,
  saveStudentExtraInfo: true,
  saveStudentAllInfo: true,
  saveStudentPhotoOnly: true,
  saveBatchExtraInfo: true,
  saveCourseGradFull: true,
  saveAccountingInfo: true,
  saveTuitionConfig: true,
  saveBankConfig: true,
  saveMessageTemplates: true,
  batchFixDataHealth: true,
  updateShResultInSheet: true,
  updateShNoteInSheet: true,
  batchUpdateShResultsAndNotes: true,
  batchMarkStudentsPassedSatHach: true,
  deleteCourse: true
};

function isViewOnlyUser_(authUser) {
  if (!authUser) return false;
  var uname = (typeof authUser === "string" ? authUser : (authUser.username || "")).toLowerCase().trim();
  var role = (typeof authUser === "object" && authUser.role) ? String(authUser.role).toUpperCase().trim() : "";
  return Boolean(VIEW_ONLY_USERS_[uname] || role === "VIEWER" || role === "READONLY");
}

function createJsonOutput_(payload) {
  return ContentService
    .createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}

function executeRpcMethod_(method, args) {
  var safeArgs = Array.isArray(args) ? args : [];
  var handlers = {
    verifyOnlineAccess: verifyOnlineAccess,
    validateOnlineSession: validateOnlineSession,
    logoutOnlineSession: logoutOnlineSession,
    checkUserAuth: checkUserAuth,
    changeUserPassword: changeUserPassword,
    addActivityLog: addActivityLog,
    processXmlData: processXmlData,
    fixExistingDatesInSheet: fixExistingDatesInSheet,
    getBootstrapData: getBootstrapData,
    getTableData: getTableData,
    getExtraInfo: getExtraInfo,
    getStatisticsData: getStatisticsData,
    saveExaminationData: saveExaminationData,
    getExaminationData: getExaminationData,
    clearDvhcCache: clearDvhcCache,
    batchShareAllImages: batchShareAllImages,
    testImageLoad: testImageLoad,
    getCourseImagesBase64Map: getCourseImagesBase64Map,
    getCourseImagesZip: getCourseImagesZip,
    resyncDriveIds: resyncDriveIds,
    debugFileNames: debugFileNames,
    triggerAuth: triggerAuth,
    saveStudentExtraInfo: saveStudentExtraInfo,
    saveStudentAllInfo: saveStudentAllInfo,
    saveStudentPhotoOnly: saveStudentPhotoOnly,
    saveBatchExtraInfo: saveBatchExtraInfo,
    saveCourseGradFull: saveCourseGradFull,
    saveAccountingInfo: saveAccountingInfo,
    getTuitionConfig: getTuitionConfig,
    saveTuitionConfig: saveTuitionConfig,
    getBankConfig: getBankConfig,
    saveBankConfig: saveBankConfig,
    getMessageTemplates: getMessageTemplates,
    saveMessageTemplates: saveMessageTemplates,
    batchFixDataHealth: batchFixDataHealth,
    getDigestConfig: getDigestConfig,
    saveDigestConfig: saveDigestConfig,
    sendExecutiveDigestNow: sendExecutiveDigestNow,
    getAdminUsersList: getAdminUsersList,
    saveAdminUser: saveAdminUser,
    deleteAdminUser: deleteAdminUser,
    hashAllPlaintextPasswords: hashAllPlaintextPasswords,
    getActivityLogs: getActivityLogs,
    backupSpreadsheetNow: backupSpreadsheetNow,
    getBackupStatus: getBackupStatus,
    toggleWeeklyBackupTrigger: toggleWeeklyBackupTrigger,
    getStudentProfile: getStudentProfile,
    lookupStudentProfileByCccdDob: lookupStudentProfileByCccdDob,
    getWebAppUrl: getWebAppUrl,
    updateShResultInSheet: updateShResultInSheet,
    updateShNoteInSheet: updateShNoteInSheet,
    batchUpdateShResultsAndNotes: batchUpdateShResultsAndNotes,
    batchMarkStudentsPassedSatHach: batchMarkStudentsPassedSatHach,
    deleteCourse: deleteCourse,
    getDriveImagesBase64Map: getDriveImagesBase64Map,
    getStudentPhotoBase64: getStudentPhotoBase64
  };

  var fn = handlers[method];
  if (typeof fn !== "function") {
    throw new Error("Không tìm thấy hàm RPC: " + method);
  }
  var res = fn.apply(null, safeArgs);
  if (MUTATING_RPC_METHODS_[method]) {
    invalidateAppDataCache_(safeArgs.length > 0 && typeof safeArgs[0] === "string" ? safeArgs[0] : "");
  }
  return res;
}

function doPost(e) {
  try {
    var raw = (e && e.postData && e.postData.contents) ? e.postData.contents : "{}";
    var body = JSON.parse(raw);
    var action = body.action || "rpc";

    if (action === "ping") {
      return createJsonOutput_({
        __rpc_ok: true,
        status: "online",
        unit: CONFIG.HARDCODED_UNIT,
        webAppUrl: ScriptApp.getService().getUrl(),
        authRequired: true
      });
    }

    var method = body.method || (e && e.parameter && e.parameter.method) || "";
    var args = Array.isArray(body.args) ? body.args : [];

    // ✅ Bảo vệ tầng Backend: Mọi hàm dữ liệu online bắt buộc phải có sessionToken hợp lệ (24h)
    if (!PUBLIC_RPC_METHODS_[method]) {
      var sessionToken = body.sessionToken || (e && e.parameter && e.parameter.sessionToken) || "";
      var sessCheck = validateOnlineSession(sessionToken);
      if (!sessCheck || !sessCheck.valid) {
        return createJsonOutput_({
          __rpc_ok: false,
          __auth_required: true,
          error: "Phiên truy cập chưa được xác thực hoặc đã hết hạn. Vui lòng đăng nhập lại."
        });
      }
      // ✅ Chặn mọi thao tác ngoài xem dữ liệu đối với tài khoản chỉ xem (khanhbang, vinhhien)
      if (isViewOnlyUser_(sessCheck) && !VIEW_ONLY_ALLOWED_RPC_METHODS_[method]) {
        return createJsonOutput_({
          __rpc_ok: false,
          error: "Tài khoản của bạn chỉ có quyền XEM dữ liệu, không có quyền thực hiện chức năng này."
        });
      }
    }

    var result = executeRpcMethod_(method, args);

    return createJsonOutput_({
      __rpc_ok: true,
      result: result
    });
  } catch (err) {
    return createJsonOutput_({
      __rpc_ok: false,
      error: (err && err.message) ? err.message : String(err)
    });
  }
}

function doGet(e) {
  // Dummy call to force script.external_request scope
  try { UrlFetchApp.getRequest("https://google.com"); } catch(e) {}

  var params = (e && e.parameter) ? e.parameter : {};

  // ✅ Hỗ trợ gọi API JSON từ GitHub Pages / Vercel qua GET (ping hoặc rpc)
  if (params.action === "ping") {
    return createJsonOutput_({
      __rpc_ok: true,
      status: "online",
      unit: CONFIG.HARDCODED_UNIT,
      webAppUrl: ScriptApp.getService().getUrl(),
      authRequired: true
    });
  }

  if (params.action === "rpc" && params.method) {
    try {
      if (!PUBLIC_RPC_METHODS_[params.method]) {
        var getSessCheck = validateOnlineSession(params.sessionToken || "");
        if (!getSessCheck || !getSessCheck.valid) {
          return createJsonOutput_({
            __rpc_ok: false,
            __auth_required: true,
            error: "Phiên truy cập chưa được xác thực hoặc đã hết hạn."
          });
        }
        if (isViewOnlyUser_(getSessCheck) && !VIEW_ONLY_ALLOWED_RPC_METHODS_[params.method]) {
          return createJsonOutput_({
            __rpc_ok: false,
            error: "Tài khoản của bạn chỉ có quyền XEM dữ liệu, không có quyền thực hiện chức năng này."
          });
        }
      }
      var parsedArgs = params.args ? JSON.parse(params.args) : [];
      var rpcResult = executeRpcMethod_(params.method, parsedArgs);
      return createJsonOutput_({
        __rpc_ok: true,
        result: rpcResult
      });
    } catch (rpcErr) {
      return createJsonOutput_({
        __rpc_ok: false,
        error: (rpcErr && rpcErr.message) ? rpcErr.message : String(rpcErr)
      });
    }
  }
  
  var view = params.view;
  var maHV = params.id;
  
  if (view === "student" && maHV) {
    var template = HtmlService.createTemplateFromFile("StudentProfile");
    template.maHV = maHV;
    template.webAppUrl = ScriptApp.getService().getUrl();
    return template.evaluate()
      .setTitle("Hồ Sơ Học Viên - " + maHV)
      .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL)
      .addMetaTag("viewport", "width=device-width,initial-scale=1");
  }
  
  var template = HtmlService.createTemplateFromFile("Index");
  template.webAppUrl = ScriptApp.getService().getUrl();
  return template.evaluate()
    .setTitle("Hệ Thống Quản Lý Trường TCN TH Asean")
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL)
    .addMetaTag("viewport", "width=device-width,initial-scale=1");
}

/** ✅ MỞ ĐÚNG SPREADSHEET (container-bound ưu tiên trước, memoize theo mỗi request) */
var _memoSS_ = null;
function getSS_() {
  if (_memoSS_) return _memoSS_;
  try {
    var active = SpreadsheetApp.getActiveSpreadsheet();
    if (active) {
      _memoSS_ = active;
      return _memoSS_;
    }
  } catch (e1) {}

  var id = safeTrim_(CONFIG.SPREADSHEET_ID);
  if (id) {
    try {
      _memoSS_ = SpreadsheetApp.openById(id);
      return _memoSS_;
    } catch (e2) {
      throw new Error(
        "Không mở được Spreadsheet theo ID. " +
          "Kiểm tra CONFIG.SPREADSHEET_ID và quyền truy cập.\n" +
          "Chi tiết: " + e2
      );
    }
  }

  throw new Error(
    "Không tìm thấy Spreadsheet.\n" +
      "- Nếu STANDALONE: điền CONFIG.SPREADSHEET_ID.\n" +
      "- Nếu container-bound: mở từ Sheet (Extensions > Apps Script) rồi Deploy."
  );
}

/**
 * ✅ SERVER-SIDE CACHE PHÂN MẢNH + NÉN GZIP (CacheService)
 * Giúp đọc bảng dữ liệu nhanh hơn 5-10 lần, tự động hủy ngay khi có thao tác ghi/sửa/xóa.
 */
var APP_CACHE_TTL_SEC_ = 300; // 5 phút
var APP_CACHE_CHUNK_SIZE_ = 85000; // An toàn dưới giới hạn 100KB/key của GAS CacheService
var APP_CACHE_MAX_CHUNKS_ = 28; // ~2.3MB sau nén (~15-20MB JSON gốc)

function getAppCacheJson_(name) {
  try {
    var cache = CacheService.getScriptCache();
    var metaRaw = cache.get("ACACHE_META_" + name);
    if (!metaRaw) return null;
    var meta = JSON.parse(metaRaw);
    if (!meta || !meta.v || !meta.n || meta.n < 1) return null;
    var keys = [];
    for (var i = 0; i < meta.n; i++) {
      keys.push("ACACHE_" + name + "_" + meta.v + "_" + i);
    }
    var chunks = cache.getAll(keys) || {};
    var parts = [];
    for (var j = 0; j < keys.length; j++) {
      var val = chunks[keys[j]];
      if (val === undefined || val === null) return null;
      parts.push(val);
    }
    var joined = parts.join("");
    var jsonStr = joined;
    if (meta.gz) {
      var bytes = Utilities.base64Decode(joined);
      var unzipped = Utilities.ungzip(Utilities.newBlob(bytes, "application/x-gzip"));
      jsonStr = unzipped.getDataAsString("UTF-8");
    }
    return JSON.parse(jsonStr);
  } catch (e) {
    return null;
  }
}

function putAppCacheJson_(name, obj, ttlSec) {
  try {
    var ttl = ttlSec || APP_CACHE_TTL_SEC_;
    var jsonStr = JSON.stringify(obj);
    var payload = jsonStr;
    var isGz = false;
    try {
      var gzBlob = Utilities.gzip(Utilities.newBlob(jsonStr, "application/json", "c.json"));
      payload = Utilities.base64Encode(gzBlob.getBytes());
      isGz = true;
    } catch (eGz) {
      payload = jsonStr;
      isGz = false;
    }
    var numChunks = Math.ceil(payload.length / APP_CACHE_CHUNK_SIZE_);
    if (numChunks < 1 || numChunks > APP_CACHE_MAX_CHUNKS_) return false;

    var cache = CacheService.getScriptCache();
    var ver = Date.now().toString(36) + "_" + Math.floor(Math.random() * 10000);
    // Ghi các chunk theo lô 4 key để tránh vượt giới hạn batch, sau đó mới ghi META (atomic)
    var batch = {};
    var batchCount = 0;
    for (var i = 0; i < numChunks; i++) {
      batch["ACACHE_" + name + "_" + ver + "_" + i] = payload.substring(
        i * APP_CACHE_CHUNK_SIZE_,
        (i + 1) * APP_CACHE_CHUNK_SIZE_
      );
      batchCount++;
      if (batchCount >= 4 || i === numChunks - 1) {
        cache.putAll(batch, ttl);
        batch = {};
        batchCount = 0;
      }
    }
    cache.put("ACACHE_META_" + name, JSON.stringify({ v: ver, n: numChunks, gz: isGz }), ttl);
    return true;
  } catch (e) {
    return false;
  }
}

function invalidateAppDataCache_(maHV) {
  try {
    var keys = [
      "ACACHE_META_table",
      "ACACHE_META_extra",
      "ACACHE_META_sh",
      "ACACHE_META_bootstrap"
    ];
    if (maHV) keys.push("PROF_" + safeTrim_(String(maHV)));
    CacheService.getScriptCache().removeAll(keys);
  } catch (e) {}
}

/** ✅ Đảm bảo sheet tồn tại + đủ cột + header đúng */
function ensureDataSheet_(ss) {
  var sh = ss.getSheetByName(CONFIG.SHEET_NAME);
  if (!sh) sh = ss.insertSheet(CONFIG.SHEET_NAME);

  var maxC = sh.getMaxColumns();
  if (maxC < HEADERS.length) {
    sh.insertColumnsAfter(maxC, HEADERS.length - maxC);
  } else if (maxC > HEADERS.length) {
    sh.deleteColumns(HEADERS.length + 1, maxC - HEADERS.length);
  }

  sh.getRange(1, 1, 1, HEADERS.length)
    .setValues([HEADERS])
    .setBackground("#0d6efd")
    .setFontColor("#ffffff")
    .setFontWeight("bold");
  sh.setFrozenRows(1);

  return sh;
}

/**
 * IMPORT XML -> Append rows
 * Nếu Mã HV đã tồn tại -> KHÔNG append, nhưng backfill NOI_CT_MA_DVHC nếu đang trống
 */
var SH_LOGS = "LOGS";
var SH_USERS = "USERS";

function isMaiTruongAn_(authUser) {
  return Boolean(authUser && String(authUser.username || "").toLowerCase().trim() === "maitruongan");
}

function getUserFullName_(authUser) {
  if (!authUser) return "Người dùng";
  var full = safeTrim_(authUser.user);
  var uname = safeTrim_(authUser.username).toLowerCase();
  var defaultNames = {
    "maitruongan": "Mai Trường An",
    "thaonguyen": "Thảo Nguyên",
    "thuyduong": "Thùy Dương",
    "hathanh": "Hà Thanh",
    "thutrang": "Thu Trang"
  };
  if (full && full.toLowerCase() !== uname) return full;
  if (defaultNames[uname]) return defaultNames[uname];
  return full || uname || "Người dùng";
}

/** ✅ BĂM MẬT KHẨU AN TOÀN (SHA-256 + SALT) & TỰ ĐỘNG NÂNG CẤP TỪ PLAINTEXT */
function hashPassword_(plain, salt) {
  var useSalt = salt || Utilities.getUuid().replace(/-/g, "").slice(0, 16);
  var bytes = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    useSalt + ":" + String(plain),
    Utilities.Charset.UTF_8
  );
  var hex = bytes.map(function (b) {
    var v = (b < 0 ? b + 256 : b).toString(16);
    return v.length === 1 ? "0" + v : v;
  }).join("");
  return "sha256$" + useSalt + "$" + hex;
}

function isPasswordHashed_(storedValue) {
  return String(storedValue || "").indexOf("sha256$") === 0;
}

function verifyPassword_(inputPlain, storedValue) {
  var inp = String(inputPlain === null || inputPlain === undefined ? "" : inputPlain);
  var stored = String(storedValue === null || storedValue === undefined ? "" : storedValue);
  if (!stored) return { ok: false, needsUpgrade: false };
  if (stored.indexOf("sha256$") === 0) {
    var parts = stored.split("$");
    if (parts.length !== 3) return { ok: false, needsUpgrade: false };
    var computed = hashPassword_(inp, parts[1]);
    return { ok: computed === stored, needsUpgrade: false };
  }
  return { ok: stored === inp, needsUpgrade: stored === inp };
}

function ensureUsersSheet_(ss) {
  var sh = ss.getSheetByName(SH_USERS);
  if (!sh) {
    sh = ss.insertSheet(SH_USERS);
    sh.appendRow(["Username", "Password", "FullName", "Role", "Status"]);
    sh.appendRow(["thaonguyen", hashPassword_("123456"), "Thảo Nguyên", "EDITOR", "ACTIVE"]);
    sh.appendRow(["thuyduong", hashPassword_("123456"), "Thùy Dương", "EDITOR", "ACTIVE"]);
    sh.appendRow(["maitruongan", hashPassword_("123456"), "Mai Trường An", "ADMIN", "ACTIVE"]);
    sh.appendRow(["hathanh", hashPassword_("123456"), "Hà Thanh", "ACCOUNTANT", "ACTIVE"]);
    sh.getRange("A1:E1").setFontWeight("bold").setBackground("#e2e8f0");
  } else if (sh.getLastColumn() < 5 && sh.getLastRow() >= 1) {
    sh.getRange(1, 5).setValue("Status").setFontWeight("bold").setBackground("#e2e8f0");
  }
  return sh;
}

function generateOnlineToken_(username) {
  var seed = Utilities.getUuid() + "|" + String(username || "") + "|" + Date.now() + "|" + Math.random();
  var bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, seed, Utilities.Charset.UTF_8);
  return bytes.map(function (b) {
    var v = (b < 0 ? b + 256 : b).toString(16);
    return v.length === 1 ? "0" + v : v;
  }).join("");
}

function cleanupExpiredOnlineSessions_(props) {
  try {
    var all = props.getProperties();
    var now = Date.now();
    Object.keys(all).forEach(function (k) {
      if (k.indexOf(ONLINE_SESSION_PREFIX) === 0) {
        try {
          var parsed = JSON.parse(all[k]);
          if (!parsed || !parsed.expiresAt || now >= parsed.expiresAt) {
            props.deleteProperty(k);
          }
        } catch (eParse) {
          props.deleteProperty(k);
        }
      }
    });
  } catch (eClean) {}
}

function validateOnlineSession(token) {
  try {
    var cleanToken = safeTrim_(token);
    if (!cleanToken || cleanToken.length < 16) return { valid: false };
    var cache = CacheService.getScriptCache();
    var cacheKey = "OSESS_" + cleanToken;
    var cachedRaw = cache.get(cacheKey);
    if (cachedRaw) {
      try {
        var cSess = JSON.parse(cachedRaw);
        if (cSess && cSess.expiresAt && Date.now() < cSess.expiresAt) {
          return {
            valid: true,
            username: cSess.username,
            user: cSess.user,
            role: cSess.role,
            expiresAt: cSess.expiresAt
          };
        }
        cache.remove(cacheKey);
      } catch (eC) {
        cache.remove(cacheKey);
      }
    }

    var props = PropertiesService.getScriptProperties();
    var raw = props.getProperty(ONLINE_SESSION_PREFIX + cleanToken);
    if (!raw) return { valid: false };
    var sess = JSON.parse(raw);
    if (!sess || !sess.expiresAt || Date.now() >= sess.expiresAt) {
      props.deleteProperty(ONLINE_SESSION_PREFIX + cleanToken);
      return { valid: false };
    }
    try {
      var remSec = Math.min(3600, Math.max(60, Math.floor((sess.expiresAt - Date.now()) / 1000)));
      cache.put(cacheKey, raw, remSec);
    } catch (ePut) {}
    return {
      valid: true,
      username: sess.username,
      user: sess.user,
      role: sess.role,
      expiresAt: sess.expiresAt
    };
  } catch (e) {
    return { valid: false };
  }
}

function logoutOnlineSession(token) {
  try {
    var cleanToken = safeTrim_(token);
    if (cleanToken) {
      try { CacheService.getScriptCache().remove("OSESS_" + cleanToken); } catch (eCr) {}
      var props = PropertiesService.getScriptProperties();
      var key = ONLINE_SESSION_PREFIX + cleanToken;
      var raw = props.getProperty(key);
      if (raw) {
        try {
          var sess = JSON.parse(raw);
          if (sess && sess.username) {
            addActivityLog((sess.user || sess.username) + " (" + sess.username + ")", "ONLINE_LOGOUT", "Đăng xuất & khóa truy cập web online");
          }
        } catch (eL) {}
      }
      props.deleteProperty(key);
    }
    return { success: true };
  } catch (e) {
    return { success: false, message: e.toString() };
  }
}

function verifyOnlineAccess(username, password) {
  try {
    var userIn = safeTrim_(username).toLowerCase();
    var passIn = String(password === null || password === undefined ? "" : password);

    if (!userIn || !passIn) {
      return { success: false, message: "Vui lòng nhập đầy đủ Tên đăng nhập và Mật khẩu." };
    }

    // Chống dò mật khẩu: tối đa 8 lần sai / 10 phút cho mỗi tài khoản
    var cache = CacheService.getScriptCache();
    var rlKey = "ONLINE_RL_" + userIn.replace(/[^a-z0-9_.-]/g, "_");
    var failCount = parseInt(cache.get(rlKey) || "0", 10) || 0;
    if (failCount >= 8) {
      return {
        success: false,
        message: "Nhập sai quá nhiều lần. Vui lòng thử lại sau 10 phút."
      };
    }

    var ss = getSS_();
    var sh = ensureUsersSheet_(ss);
    var lastRow = sh.getLastRow();
    var lastCol = Math.max(5, sh.getLastColumn());
    var data = lastRow >= 2 ? sh.getRange(2, 1, lastRow - 1, lastCol).getDisplayValues() : [];

    var matched = null;
    for (var i = 0; i < data.length; i++) {
      var rowUser = safeTrim_(data[i][0]).toLowerCase();
      if (!rowUser) continue;
      if (rowUser !== userIn) continue;

      var rowPass = String(data[i][1] || "");
      var rowName = safeTrim_(data[i][2]) || getUserFullName_({ username: rowUser });
      var rowRole = safeTrim_(data[i][3]) || "USER";
      var rowStatus = safeTrim_(data[i][4]).toUpperCase();

      if (rowStatus === "LOCKED" || rowStatus === "DISABLED") {
        addActivityLog(userIn, "ONLINE_LOGIN_LOCKED", "Tài khoản đang bị khóa thử đăng nhập");
        return { success: false, message: "Tài khoản của bạn đang bị khóa. Vui lòng liên hệ Quản trị viên (0905 01 21 31)." };
      }

      var check = verifyPassword_(passIn, rowPass);
      if (check.ok) {
        if (check.needsUpgrade) {
          try { sh.getRange(i + 2, 2).setNumberFormat("@").setValue(hashPassword_(passIn)); } catch (eUp) {}
        }
        matched = {
          username: rowUser,
          user: rowName,
          role: rowRole
        };
        break;
      }
    }

    if (!matched) {
      cache.put(rlKey, String(failCount + 1), 600);
      addActivityLog(userIn, "ONLINE_LOGIN_FAIL", "Đăng nhập cổng web online thất bại");
      return {
        success: false,
        message: "Sai tên đăng nhập hoặc mật khẩu."
      };
    }

    cache.remove(rlKey);

    var token = generateOnlineToken_(matched.username);
    var expiresAt = Date.now() + ONLINE_SESSION_TTL_MS;
    var props = PropertiesService.getScriptProperties();
    cleanupExpiredOnlineSessions_(props);
    var sessPayload = JSON.stringify({
      username: matched.username,
      user: matched.user,
      role: matched.role,
      createdAt: Date.now(),
      expiresAt: expiresAt
    });
    props.setProperty(ONLINE_SESSION_PREFIX + token, sessPayload);
    try { cache.put("OSESS_" + token, sessPayload, 3600); } catch (eSc) {}

    addActivityLog(
      matched.user + " (" + matched.username + ")",
      "ONLINE_LOGIN",
      "Đăng nhập mở khóa cổng web online (phiên 24h)"
    );

    var isViewerAcc = isViewOnlyUser_(matched);
    return {
      success: true,
      token: token,
      expiresAt: expiresAt,
      user: matched.user,
      username: matched.username,
      role: isViewerAcc ? "VIEWER" : matched.role,
      viewOnly: isViewerAcc
    };
  } catch (err) {
    return { success: false, message: "Lỗi xác thực máy chủ: " + err.toString() };
  }
}

function checkUserAuth(u, p, actionType) {
  var ss = getSS_();
  var sh = ensureUsersSheet_(ss);
  var targetUser = String(u || "").toLowerCase().trim();
  
  var data = sh.getDataRange().getDisplayValues();
  for (var i = 1; i < data.length; i++) {
    var user = String(data[i][0]).toLowerCase().trim();
    if (user !== targetUser) continue;
    var pass = String(data[i][1] || "");
    var role = String(data[i][3] || "");
    var status = safeTrim_(data[i][4]).toUpperCase();

    if (status === "LOCKED" || status === "DISABLED") {
      return { success: false, message: "Tài khoản '" + user + "' đang bị khóa. Vui lòng liên hệ Quản trị viên." };
    }

    var pwCheck = verifyPassword_(p, pass);
    if (pwCheck.ok) {
      if (pwCheck.needsUpgrade) {
        try { sh.getRange(i + 1, 2).setNumberFormat("@").setValue(hashPassword_(String(p))); } catch (eUp) {}
      }
      var isViewer = isViewOnlyUser_({ username: user, role: role });
      if (isViewer && actionType && actionType !== "GENERAL" && actionType !== "VIEW") {
        return { success: false, message: "Tài khoản '" + user + "' chỉ có quyền XEM dữ liệu, không có quyền thực hiện chức năng này." };
      }

      // user = maitruongan có quyền truy cập full mọi chức năng của các user khác
      if (user !== "maitruongan") {
        if (actionType === "IMPORT") {
          return { success: false, message: "Chỉ tài khoản 'maitruongan' mới có quyền nhập Báo cáo 1 (XML)." };
        } else if (actionType === "ACCOUNTING") {
          if (user !== "hathanh" && role.toUpperCase() !== "ACCOUNTANT") return { success: false, message: "Chỉ tài khoản Kế toán ('hathanh') hoặc 'maitruongan' mới có quyền Kế toán." };
        } else if (actionType === "DELETE_COURSE") {
          return { success: false, message: "Chỉ tài khoản 'maitruongan' mới có quyền xóa khóa học." };
        } else if (actionType === "UPDATE_PHOTOS") {
          return { success: false, message: "Chỉ tài khoản 'maitruongan' mới có quyền cập nhật ảnh học viên." };
        } else if (actionType === "ADMIN") {
          return { success: false, message: "Chỉ tài khoản Quản trị viên ('maitruongan') mới có quyền truy cập Trung tâm Quản trị." };
        }
      }
      
      var fullName = safeTrim_(data[i][2]) || getUserFullName_({ username: user });
      addActivityLog(fullName + " (" + user + ")", "LOGIN", "Đăng nhập hệ thống thao tác: " + actionType);
      return { success: true, user: fullName, username: user, role: isViewer ? "VIEWER" : role, viewOnly: isViewer };
    }
  }
  return { success: false, message: "Sai tên đăng nhập hoặc mật khẩu." };
}

function revokeOnlineSessionsForUser_(username) {
  try {
    var target = safeTrim_(username).toLowerCase();
    if (!target) return;
    var props = PropertiesService.getScriptProperties();
    var all = props.getProperties();
    var cacheKeysToRemove = [];
    Object.keys(all).forEach(function (k) {
      if (k.indexOf(ONLINE_SESSION_PREFIX) === 0) {
        try {
          var parsed = JSON.parse(all[k]);
          if (parsed && String(parsed.username || "").toLowerCase().trim() === target) {
            props.deleteProperty(k);
            cacheKeysToRemove.push("OSESS_" + k.substring(ONLINE_SESSION_PREFIX.length));
          }
        } catch (eP) {}
      }
    });
    if (cacheKeysToRemove.length > 0) {
      try { CacheService.getScriptCache().removeAll(cacheKeysToRemove); } catch (eRm) {}
    }
  } catch (eRev) {}
}

function changeUserPassword(u, oldP, newP) {
  try {
    var uClean = safeTrim_(u).toLowerCase();
    var oldStr = String(oldP === null || oldP === undefined ? "" : oldP);
    var newStr = String(newP === null || newP === undefined ? "" : newP);

    if (!uClean || !oldStr || !newStr) {
      return { success: false, message: "Vui lòng nhập đầy đủ Tên đăng nhập, Mật khẩu cũ và Mật khẩu mới." };
    }
    if (newStr.length < 6) {
      return { success: false, message: "Mật khẩu mới phải có ít nhất 6 ký tự." };
    }
    if (newStr === oldStr) {
      return { success: false, message: "Mật khẩu mới phải khác mật khẩu cũ." };
    }

    var cache = CacheService.getScriptCache();
    var rlKey = "ONLINE_CPW_" + uClean.replace(/[^a-z0-9_.-]/g, "_");
    var failCount = parseInt(cache.get(rlKey) || "0", 10) || 0;
    if (failCount >= 8) {
      return { success: false, message: "Nhập sai mật khẩu cũ quá nhiều lần. Vui lòng thử lại sau 10 phút." };
    }

    var ss = getSS_();
    var sh = ensureUsersSheet_(ss);
    var data = sh.getDataRange().getDisplayValues();
    for (var i = 1; i < data.length; i++) {
      var user = safeTrim_(data[i][0]).toLowerCase();
      if (user !== uClean) continue;
      var pass = String(data[i][1] || "");
      var oldCheck = verifyPassword_(oldStr, pass);
      if (oldCheck.ok) {
        sh.getRange(i + 1, 2).setNumberFormat("@").setValue(hashPassword_(newStr));
        cache.remove(rlKey);
        revokeOnlineSessionsForUser_(user);
        addActivityLog(user, "CHANGE_PASSWORD", "Đổi mật khẩu thành công (đã mã hóa SHA-256)");
        return { success: true };
      }
    }
    cache.put(rlKey, String(failCount + 1), 600);
    return { success: false, message: "Tên đăng nhập hoặc mật khẩu cũ không chính xác." };
  } catch (err) {
    return { success: false, message: "Lỗi đổi mật khẩu: " + err.toString() };
  }
}

function addActivityLog(u, action, details) {
  try {
    var ss = getSS_();
    var sh = ss.getSheetByName(SH_LOGS);
    if (!sh) {
      sh = ss.insertSheet(SH_LOGS);
      sh.appendRow(["Thời gian", "Người dùng", "Hành động", "Chi tiết"]);
      sh.getRange("A1:D1").setFontWeight("bold").setBackground("#f8fafc");
    }
    sh.appendRow([new Date(), u, action, details]);
  } catch (e) {
    console.error("Lỗi ghi Log: " + e.toString());
  }
}

function processXmlData(xmlString, authUser) {
  if (!authUser) return { success: false, message: "Yêu cầu xác thực tài khoản." };
  if (!isMaiTruongAn_(authUser)) {
    return { success: false, message: "Chỉ tài khoản 'maitruongan' mới có quyền nhập Báo cáo 1 (XML)." };
  }
  var lock = LockService.getScriptLock();
  try {
    addActivityLog(authUser.username, "XML_IMPORT", "Bắt đầu bóc tách dữ liệu XML");
    lock.waitLock(200000);

    var ss = getSS_();
    var sh = ensureDataSheet_(ss);

    var doc = XmlService.parse(xmlString);
    var root = doc.getRootElement();

    var headerNode = root.getChild("HEADER");
    var hD = {
      maGd: safeTrim_(getXmlText_(headerNode, "MA_GIAO_DICH")),
      nguoiGui: safeTrim_(getXmlText_(headerNode, "NGUOI_GUI")),
      ngayGui: formatDateDMY_(getXmlText_(headerNode, "NGAY_GUI")),
    };

    var dataNode = root.getChild("DATA");
    var khoaNode = dataNode ? dataNode.getChild("KHOA_HOC") : null;

    var kD = {
      tenSoGtvt: safeTrim_(getXmlText_(khoaNode, "TEN_SO_GTVT") || getXmlText_(khoaNode, "TEN_SO_XAY_DUNG")),
      tenCsdt: CONFIG.HARDCODED_UNIT,
      maKhoaHoc: safeTrim_(getXmlText_(khoaNode, "MA_KHOA_HOC")),
      maHangDaoTao: safeTrim_(getXmlText_(khoaNode, "MA_HANG_DAO_TAO")),
      soBci: safeTrim_(getXmlText_(khoaNode, "SO_BCI")) || safeTrim_(getXmlText_(khoaNode, "MA_DANG_KY_KHOA_HOC")),
      ngayBci: formatDateDMY_(getXmlText_(khoaNode, "NGAY_BCI")),
      soQdKg: safeTrim_(getXmlText_(khoaNode, "SO_QD_KG")),
      soHocSinh: safeTrim_(getXmlText_(khoaNode, "SO_HOC_SINH")),
      ngayKhaiGiang: formatDateDMY_(getXmlText_(khoaNode, "NGAY_KHAI_GIANG")),
      ngayBeGiang: formatDateDMY_(getXmlText_(khoaNode, "NGAY_BE_GIANG")),
      ngayQdKg: formatDateDMY_(getXmlText_(khoaNode, "NGAY_QD_KG")),
      thoiGianDt: safeTrim_(getXmlText_(khoaNode, "THOI_GIAN_DT")),
    };

    var tenKhoaHoc = safeTrim_(getXmlText_(khoaNode, "TEN_KHOA_HOC") || getXmlText_(khoaNode, "TEN_KHOA") || "");
    if (kD.maKhoaHoc && tenKhoaHoc) {
      saveCourseName_(ss, kD.maKhoaHoc, tenKhoaHoc);
    }

    var folderName =
      normalizeFolderName_(kD.maKhoaHoc) ||
      ("KHOA_KHONG_RO_" + Utilities.formatDate(new Date(), TZ, "yyyyMMdd_HHmmss"));

    var folder = getOrCreateFolder_(CONFIG.ROOT_FOLDER_ID, folderName);

    var listNode = dataNode ? dataNode.getChild("NGUOI_LXS") : null;
    if (!listNode) throw new Error("No students node NGUOI_LXS!");

    var students = listNode.getChildren("NGUOI_LX");

    var lastRow = sh.getLastRow();
    var currentSTT = 0;
    var existingIds = new Set();
    var rowById = {};
    var allExistingData = [];
    var updatedCount = 0;

    if (lastRow > 1) {
      allExistingData = sh.getRange(2, 1, lastRow - 1, HEADERS.length).getDisplayValues();
      currentSTT = Number(allExistingData[allExistingData.length - 1][COL.STT]) || 0;

      for (var i = 0; i < allExistingData.length; i++) {
        var id = String(allExistingData[i][COL.MA_HV] || "").trim();
        if (!id) continue;
        existingIds.add(id);
        rowById[id] = i;
      }
    }

    var importAt = formatDateTimeDMY_(new Date());
    var rowsToAppend = [];
    var isExistingDataModified = false;

    for (var j = 0; j < students.length; j++) {
      var p = students[j];

      var maHV = safeTrim_(p.getChildText("MA_DANG_KY") || p.getChildText("MA_DK") || "");
      if (!maHV) continue;

      var hoTen = safeTrim_(p.getChildText("HO_VA_TEN") || "");
      var ngaySinh = formatDateDMY_(p.getChildText("NGAY_SINH"));

      var soCmt = safeTrim_(p.getChildText("SO_CMT") || "");
      var gioiTinhRaw = safeTrim_(p.getChildText("GIOI_TINH") || "");
      var gioiTinh = normalizeGender_(gioiTinhRaw);

      var hoSo = p.getChild("HO_SO");

      var soHoSo = safeTrim_(
        (hoSo ? getXmlText_(hoSo, "SO_HO_SO") : "") ||
          getXmlText_(p, "SO_HO_SO") ||
          (findTagTextRecursive_(p, "SO_HO_SO") || "") ||
          ""
      );

      var noiCtMaDvhc = safeTrim_(
        getXmlText_(p, "NOI_CT_MA_DVHC") ||
          (hoSo ? getXmlText_(hoSo, "NOI_CT_MA_DVHC") : "") ||
          (findTagTextRecursive_(p, "NOI_CT_MA_DVHC") || "") ||
          ""
      );

      var ngayCapCmt = formatDateDMY_(
        getXmlText_(p, "NGAY_CAP_CMT") || (hoSo ? getXmlText_(hoSo, "NGAY_CAP_CMT") : "")
      );

      // Ảnh base64
      var b64 = hoSo
        ? (hoSo.getChildText("ANH_CHAN_DUNG") || hoSo.getChildText("AnhChanDung"))
        : "";
      if (!b64) b64 = findTagTextRecursive_(p, "ANH_CHAN_DUNG") || findTagTextRecursive_(p, "AnhChanDung");

      var soGplxDaCo = safeTrim_(getXmlText_(hoSo, "SO_GPLX_DA_CO"));
      var hangGplxDaCo = safeTrim_(getXmlText_(hoSo, "HANG_GPLX_DA_CO"));
      var dvCapGplxDaCo = safeTrim_(getXmlText_(hoSo, "DV_CAP_GPLX_DACO"));
      var noiCapGplxDaCo = safeTrim_(getXmlText_(hoSo, "NOI_CAP_GPLX_DACO"));
      var ngayCapGplxDaCo = formatDateDMY_(getXmlText_(hoSo, "NGAY_CAP_GPLX_DACO"));
      var ngayHhGplxDaCo = formatDateDMY_(getXmlText_(hoSo, "NGAY_HH_GPLX_DACO"));
      var ngayTtGplxDaCo = formatDateDMY_(getXmlText_(hoSo, "NGAY_TT_GPLX_DACO"));

      // Nếu học viên ĐÃ TỒN TẠI -> cập nhật các trường thay đổi trong XML
      if (existingIds.has(maHV)) {
        var idx = rowById[maHV];
        if (idx !== undefined && idx !== null && idx >= 0 && idx < allExistingData.length) {
          var targetRow = allExistingData[idx];

          // Cập nhật ảnh nếu XML có ảnh mới
          var currentDriveId = String(targetRow[COL.DRIVE_IMAGE_ID] || "");
          var newDriveId = currentDriveId;
          if (b64 && folder) {
            newDriveId = saveBase64ImageToDriveOptimized_(folder, hoTen, b64);
            if (currentDriveId && currentDriveId !== newDriveId && currentDriveId.length > 5) {
              try { DriveApp.getFileById(currentDriveId).setTrashed(true); } catch (eImg) {}
            }
          }

          var finalNoiCt = noiCtMaDvhc || String(targetRow[COL.NOI_CT_MA_DVHC] || "");

          targetRow[COL.HO_TEN] = hoTen || String(targetRow[COL.HO_TEN] || "");
          targetRow[COL.NGAY_SINH] = ngaySinh || String(targetRow[COL.NGAY_SINH] || "");
          targetRow[COL.SO_CMT] = soCmt || String(targetRow[COL.SO_CMT] || "");
          targetRow[COL.GIOI_TINH] = gioiTinh || String(targetRow[COL.GIOI_TINH] || "");
          targetRow[COL.NGAY_CAP_CMT] = ngayCapCmt || String(targetRow[COL.NGAY_CAP_CMT] || "");

          targetRow[COL.SO_GPLX] = soGplxDaCo;
          targetRow[COL.HANG_GPLX] = hangGplxDaCo;
          targetRow[COL.DV_CAP] = dvCapGplxDaCo;
          targetRow[COL.NOI_CAP] = noiCapGplxDaCo;
          targetRow[COL.NGAY_CAP] = ngayCapGplxDaCo;
          targetRow[COL.NGAY_HH] = ngayHhGplxDaCo;
          targetRow[COL.NGAY_TT] = ngayTtGplxDaCo;

          targetRow[COL.SO_GTVT] = kD.tenSoGtvt || String(targetRow[COL.SO_GTVT] || "");
          targetRow[COL.CSDT] = kD.tenCsdt || String(targetRow[COL.CSDT] || "");
          targetRow[COL.MA_KHOA] = kD.maKhoaHoc || String(targetRow[COL.MA_KHOA] || "");
          targetRow[COL.MA_HANG] = kD.maHangDaoTao || String(targetRow[COL.MA_HANG] || "");
          targetRow[COL.SO_BCI] = kD.soBci || String(targetRow[COL.SO_BCI] || "");
          targetRow[COL.NGAY_BCI] = kD.ngayBci || String(targetRow[COL.NGAY_BCI] || "");
          targetRow[COL.SO_QD_KG] = kD.soQdKg || String(targetRow[COL.SO_QD_KG] || "");
          targetRow[COL.SI_SO] = kD.soHocSinh || String(targetRow[COL.SI_SO] || "");
          targetRow[COL.KHAI_GIANG] = kD.ngayKhaiGiang || String(targetRow[COL.KHAI_GIANG] || "");
          targetRow[COL.BE_GIANG] = kD.ngayBeGiang || String(targetRow[COL.BE_GIANG] || "");
          targetRow[COL.NGAY_QD_KG] = kD.ngayQdKg || String(targetRow[COL.NGAY_QD_KG] || "");
          targetRow[COL.THOI_GIAN_DT] = kD.thoiGianDt || String(targetRow[COL.THOI_GIAN_DT] || "");

          targetRow[COL.MA_GD] = hD.maGd || String(targetRow[COL.MA_GD] || "");
          targetRow[COL.NGUOI_GUI] = hD.nguoiGui || String(targetRow[COL.NGUOI_GUI] || "");
          targetRow[COL.NGAY_GUI] = hD.ngayGui || String(targetRow[COL.NGAY_GUI] || "");
          targetRow[COL.NGAY_IMPORT] = importAt;
          targetRow[COL.DRIVE_IMAGE_ID] = newDriveId;
          targetRow[COL.NOI_CT_MA_DVHC] = finalNoiCt;
          targetRow[COL.SO_HO_SO] = soHoSo || String(targetRow[COL.SO_HO_SO] || "");

          updatedCount++;
          isExistingDataModified = true;
        }
        continue;
      }

      // Học viên MỚI
      var driveId = "";
      if (b64 && folder) {
        driveId = saveBase64ImageToDriveOptimized_(folder, hoTen, b64);
      }

      currentSTT++;

      rowsToAppend.push([
        String(currentSTT),
        maHV,
        hoTen,
        ngaySinh,
        soCmt,
        gioiTinh,
        ngayCapCmt,

        soGplxDaCo,
        hangGplxDaCo,
        dvCapGplxDaCo,
        noiCapGplxDaCo,
        ngayCapGplxDaCo,
        ngayHhGplxDaCo,
        ngayTtGplxDaCo,

        kD.tenSoGtvt,
        kD.tenCsdt,
        kD.maKhoaHoc,
        kD.maHangDaoTao,
        kD.soBci,
        kD.ngayBci,
        kD.soQdKg,
        kD.soHocSinh,
        kD.ngayKhaiGiang,
        kD.ngayBeGiang,
        kD.ngayQdKg,
        kD.thoiGianDt,

        hD.maGd,
        hD.nguoiGui,
        hD.ngayGui,
        importAt,
        driveId,

        noiCtMaDvhc,
        soHoSo,
      ]);
    }

    if (isExistingDataModified && allExistingData.length > 0) {
      var updateRange = sh.getRange(2, 1, allExistingData.length, HEADERS.length);
      updateRange.setNumberFormat("@");
      updateRange.setValues(allExistingData);
    }

    if (rowsToAppend.length > 0) {
      var writeRange = sh.getRange(sh.getLastRow() + 1, 1, slicer_(rowsToAppend.length), HEADERS.length);
      writeRange.setNumberFormat("@");
      writeRange.setValues(rowsToAppend);
    }

    invalidateAppDataCache_();
    addActivityLog(authUser.username, "XML_IMPORT_SUCCESS", "Đã lưu " + rowsToAppend.length + " học viên mới, cập nhật " + updatedCount + " học viên.");
    return { success: true, count: rowsToAppend.length, updated: updatedCount };
  } catch (e) {
    addActivityLog(authUser.username, "XML_IMPORT_ERROR", e.toString());
    Logger.log(e && e.stack ? e.stack : e);
    return { success: false, message: String(e) };
  } finally {
    try { lock.releaseLock(); } catch (e2) {}
  }
}

// guard nhỏ chống lỗi hiếm khi rowsToAppend.length = 0
function slicer_(n){ return Math.max(1, Number(n||0)); }

/** Fix dữ liệu ngày cũ */
function fixExistingDatesInSheet() {
  var ss = getSS_();
  var sh = ensureDataSheet_(ss);

  if (sh.getLastRow() < 2) return "No data";

  var lR = sh.getLastRow();
  var lC = HEADERS.length;

  var rg = sh.getRange(2, 1, lR - 1, lC);
  var values = rg.getValues();
  var display = rg.getDisplayValues();

  var dateCols = [
    COL.NGAY_SINH,
    COL.NGAY_CAP_CMT,
    COL.NGAY_CAP,
    COL.NGAY_HH,
    COL.NGAY_TT,
    COL.NGAY_BCI,
    COL.KHAI_GIANG,
    COL.BE_GIANG,
    COL.NGAY_QD_KG,
    COL.NGAY_GUI,
  ];

  var dateTimeCols = [COL.NGAY_IMPORT];

  for (var r = 0; r < display.length; r++) {
    for (var i = 0; i < dateCols.length; i++) {
      var c = dateCols[i];
      var v = values[r][c];
      display[r][c] = formatDateDMY_(v instanceof Date ? v : display[r][c]);
    }
    for (var k = 0; k < dateTimeCols.length; k++) {
      var cc = dateTimeCols[k];
      var vv = values[r][cc];
      display[r][cc] = formatDateTimeDMY_(vv instanceof Date ? vv : display[r][cc]);
    }
  }

  rg.clearFormat();
  rg.setNumberFormat("@");
  rg.setValues(display);
  invalidateAppDataCache_();

  return "Nuclear Fix Done";
}

/**
 * UI API
 * - Sort theo timestamp Ngày Import
 * - Convert NOI_CT_MA_DVHC -> tên từ DVHC sheet
 * - Courses trả về theo thứ tự "mới nhất trước" (theo import)
 */
function getTableData(forceRefresh, preloadedCourseNames) {
  var t0 = new Date().getTime();
  try {
    if (!forceRefresh && !preloadedCourseNames) {
      var cachedTable = getAppCacheJson_("table");
      if (cachedTable && cachedTable.data) {
        cachedTable.cached = true;
        cachedTable.ms = new Date().getTime() - t0;
        return cachedTable;
      }
    }

    var ss = getSS_();
    // ✅ OPTIMIZE: Dùng getSheetByName() thay cho ensureDataSheet_() để tránh write ops khi chỉ đọc
    var sh = ss.getSheetByName(CONFIG.SHEET_NAME);
    if (!sh || sh.getLastRow() < 2) return { data: [], courses: [], courseNames: preloadedCourseNames || {}, ms: 0 };

    var numRows = sh.getLastRow() - 1;
    var maxC = sh.getMaxColumns();
    if (maxC < HEADERS.length) {
      sh.insertColumnsAfter(maxC, HEADERS.length - maxC);
      sh.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]);
    }
    var d = sh.getRange(2, 1, numRows, HEADERS.length).getDisplayValues();

    // FIX: Đọc cột NOI_CT_MA_DVHC bằng getValues() để lấy giá trị thô,
    // tránh Google Sheets format sai mã DVHC (vd: 07942 hiển thị thành 0/342)
    var dvhcColIdx = COL.NOI_CT_MA_DVHC;
    var rawDvhc = sh.getRange(2, dvhcColIdx + 1, numRows, 1).getValues();
    for (var i = 0; i < numRows; i++) {
      var rawVal = rawDvhc[i][0];
      if (rawVal !== null && rawVal !== undefined && rawVal !== "") {
        d[i][dvhcColIdx] = String(rawVal);
      }
    }

    convertNoiCtDvhcForUi_(d);

    // Thu thập ngày khai giảng và bế giảng cho từng khóa để sắp xếp chuẩn xác
    var courseKgMap = {};
    for (var i = 0; i < d.length; i++) {
      var mk = d[i][COL.MA_KHOA];
      if (mk) {
        var kgMs = parseDateTimeToMs_(d[i][COL.KHAI_GIANG]);
        var bgMs = parseDateTimeToMs_(d[i][COL.BE_GIANG]);
        if (!courseKgMap[mk]) {
          courseKgMap[mk] = { kg: kgMs, bg: bgMs };
        } else {
          if (kgMs > courseKgMap[mk].kg) courseKgMap[mk].kg = kgMs;
          if (bgMs > courseKgMap[mk].bg) courseKgMap[mk].bg = bgMs;
        }
      }
    }

    // ✅ OPTIMIZE: Precompute sort keys 1 lần (Schwartzian transform) tránh parseDateTimeToMs_ bên trong O(N log N)
    var decorated = new Array(d.length);
    for (var s = 0; s < d.length; s++) {
      var row = d[s];
      var rMk = row[COL.MA_KHOA] || "";
      var cInfo = courseKgMap[rMk];
      decorated[s] = {
        row: row,
        mk: String(rMk),
        kg: cInfo ? cInfo.kg : 0,
        bg: cInfo ? cInfo.bg : 0,
        stt: parseInt(row[COL.STT] || 0, 10) || 0,
        imp: parseDateTimeToMs_(row[COL.NGAY_IMPORT])
      };
    }

    decorated.sort(function (a, b) {
      if (a.kg !== b.kg) return b.kg - a.kg;
      if (a.mk !== b.mk) {
        if (a.bg !== b.bg) return b.bg - a.bg;
        return b.mk.localeCompare(a.mk);
      }
      if (a.stt && b.stt && a.stt !== b.stt) return a.stt - b.stt;
      return b.imp - a.imp;
    });

    // courses theo thứ tự xuất hiện sau sort => khóa khai giảng mới nhất trước
    var courses = [];
    var seen = {};
    for (var i = 0; i < decorated.length; i++) {
      var sortedRow = decorated[i].row;
      d[i] = sortedRow;
      var v = decorated[i].mk;
      if (v && !seen[v]) {
        seen[v] = true;
        courses.push(v);
      }
    }

    var courseNamesMap = preloadedCourseNames || getCourseNamesMap_(ss);
    var out = {
      data: d,
      courses: courses,
      courseNames: courseNamesMap,
      ms: new Date().getTime() - t0
    };
    putAppCacheJson_("table", out);
    return out;
  } catch (e) {
    Logger.log(e && e.stack ? e.stack : e);
    return { data: [], courses: [], error: String(e) };
  }
}

/**
 * ✅ TÁCH RIÊNG: Extra info (SDT_DM, COURSE_GRAD, KE_TOAN, SAT_HACH summary)
 */
function getExtraInfo(forceRefresh) {
  try {
    if (!forceRefresh) {
      var cachedExtra = getAppCacheJson_("extra");
      if (cachedExtra && cachedExtra.sdtDm) {
        return cachedExtra;
      }
    }
    var ss = getSS_();
    var out = getExtraInfoInternal_(ss);
    putAppCacheJson_("extra", out);
    return out;
  } catch (e) {
    Logger.log("getExtraInfo error: " + e);
    return { sdtDm: {}, courseGrad: {}, accounting: {} };
  }
}

/**
 * ✅ GỘP KHỞI ĐỘNG 1 RPC DUY NHẤT: trả về đồng bộ { table, extra, sh }
 * - Mở Spreadsheet 1 lần, đọc mỗi Sheet đúng 1 lần (không đọc trùng DATA_BC2 & DM_KHOA_HOC).
 * - Có server-side CacheService phân mảnh nén gzip (5 phút, tự hủy ngay khi lưu/sửa/xóa).
 */
function getBootstrapData(forceRefresh) {
  var t0 = new Date().getTime();
  try {
    if (!forceRefresh) {
      var cachedBoot = getAppCacheJson_("bootstrap");
      if (cachedBoot && cachedBoot.table && cachedBoot.extra) {
        cachedBoot.cached = true;
        cachedBoot.ms = new Date().getTime() - t0;
        return cachedBoot;
      }
    }

    var ss = getSS_();
    var courseNamesMap = getCourseNamesMap_(ss);
    var tableRes = getTableData(true, courseNamesMap);
    var shRes = getExaminationData(true, {
      courseNamesMap: courseNamesMap,
      tableDataRows: (tableRes && tableRes.data) ? tableRes.data : null
    });
    var extraRes = getExtraInfoInternal_(ss, (shRes && shRes.success && shRes.data) ? shRes.data : null);
    putAppCacheJson_("extra", extraRes);

    var bundle = {
      table: tableRes,
      extra: extraRes,
      sh: shRes,
      cached: false,
      ms: new Date().getTime() - t0
    };
    putAppCacheJson_("bootstrap", bundle);
    return bundle;
  } catch (e) {
    Logger.log("getBootstrapData error: " + e);
    return { error: String(e) };
  }
}

/**
 * THỐNG KÊ:
 * 1. Số khoá học theo hạng (B, B.01, C1)
 * 2. Số khoá học theo tháng (dựa trên Khai Giảng)
 * 3. Tổng số học viên
 * 4. Số khoá học theo ngày khai giảng
 */
function getStatisticsData() {
  try {
    var ss = getSS_();
    var sh = ensureDataSheet_(ss);
    if (sh.getLastRow() < 2) return { success: false, message: "Không có dữ liệu" };

    var data = sh.getRange(2, 1, sh.getLastRow() - 1, HEADERS.length).getDisplayValues();
    
    var stats = {
      totalStudents: data.length,
      byGrade: {}, // { "B": { count: 6, courses: [...] }, ... }
      byMonth: {}, // { "03/2026": { count: 2, courses: [...] }, ... }
      byDate: {},  // { "01/03/2026": { count: 1, courses: [...] }, ... }
      totalCourses: 0
    };

    var seenCourses = {};
    
    for (var i = 0; i < data.length; i++) {
      var r = data[i];
      var maKhoa = r[COL.MA_KHOA];
      var maHang = r[COL.MA_HANG];
      var khaiGiang = r[COL.KHAI_GIANG]; // dd/MM/yyyy
      var siSo = parseInt(r[COL.SI_SO] || 0);

      if (!maKhoa) continue;

      if (!seenCourses[maKhoa]) {
        seenCourses[maKhoa] = true;
        stats.totalCourses++;

        var courseObj = {
          maKhoa: maKhoa,
          maHang: maHang,
          khaiGiang: khaiGiang,
          siSo: siSo
        };

        // Theo hạng
        if (maHang) {
          if (!stats.byGrade[maHang]) stats.byGrade[maHang] = { count: 0, studentCount: 0, courses: [] };
          stats.byGrade[maHang].count++;
          stats.byGrade[maHang].studentCount += siSo;
          stats.byGrade[maHang].courses.push(courseObj);
        }

        // Theo ngày & tháng
        if (khaiGiang) {
          if (!stats.byDate[khaiGiang]) stats.byDate[khaiGiang] = { count: 0, studentCount: 0, courses: [] };
          stats.byDate[khaiGiang].count++;
          stats.byDate[khaiGiang].studentCount += siSo;
          stats.byDate[khaiGiang].courses.push(courseObj);
          
          var parts = khaiGiang.split("/");
          if (parts.length === 3) {
            var mmYyyy = parts[1] + "/" + parts[2];
            if (!stats.byMonth[mmYyyy]) {
              stats.byMonth[mmYyyy] = { 
                count: 0, 
                studentCount: 0, 
                byGrade: {}, // { "B": studentCount, ... }
                courses: [] 
              };
            }
            stats.byMonth[mmYyyy].count++;
            stats.byMonth[mmYyyy].studentCount += siSo;
            stats.byMonth[mmYyyy].courses.push(courseObj);

            if (maHang) {
              if (!stats.byMonth[mmYyyy].byGrade[maHang]) stats.byMonth[mmYyyy].byGrade[maHang] = 0;
              stats.byMonth[mmYyyy].byGrade[maHang] += siSo;
            }
          }
        }
      }
    }

    return { success: true, stats: stats };
  } catch (e) {
    return { success: false, message: String(e) };
  }
}

/**
 * QUẢN LÝ SÁT HẠCH - BACKEND
 */
function ensureExaminationSheet_(ss) {
  var sh = ss.getSheetByName(CONFIG.SAT_HACH_SHEET_NAME);
  if (!sh) sh = ss.insertSheet(CONFIG.SAT_HACH_SHEET_NAME);

  var maxC = sh.getMaxColumns();
  if (maxC < SH_HEADERS.length) {
    sh.insertColumnsAfter(maxC, SH_HEADERS.length - maxC);
  } else if (maxC > SH_HEADERS.length) {
    sh.deleteColumns(SH_HEADERS.length + 1, maxC - SH_HEADERS.length);
  }

  sh.getRange(1, 1, 1, SH_HEADERS.length)
    .setValues([SH_HEADERS])
    .setBackground("#198754") // Màu xanh lục sang trọng
    .setFontColor("#ffffff")
    .setFontWeight("bold");
  sh.setFrozenRows(1);

  return sh;
}

function saveExaminationData(rows, examDate, authUser) {
  if (!authUser) return { success: false, message: "Yêu cầu xác thực tài khoản." };
  if (isViewOnlyUser_(authUser)) return { success: false, message: "Tài khoản chỉ có quyền XEM, không có quyền chỉnh sửa dữ liệu." };

  
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(30000);
    var ss = getSS_();
    var sh = ensureExaminationSheet_(ss);
    
    var lastRow = sh.getLastRow();
    var startSTT = 0;
    if (lastRow > 1) {
      startSTT = Number(sh.getRange(lastRow, 1).getValue()) || 0;
    }
    
    var importAt = formatDateTimeDMY_(new Date());

    // Auto-heal maKhoa từ sheet DATA nếu bị rỗng hoặc là số STT thuần túy
    var studentCourseMapByCccd = {};
    var studentCourseMapByNameDob = {};
    var dataSh = ss.getSheetByName(CONFIG.SHEET_NAME);
    if (dataSh && dataSh.getLastRow() > 1) {
      var dVals = dataSh.getRange(2, 1, dataSh.getLastRow() - 1, Math.max(COL.MA_KHOA + 1, COL.SO_CMT + 1)).getValues();
      for (var k = 0; k < dVals.length; k++) {
        var sRow = dVals[k];
        var sCccd = String(sRow[COL.SO_CMT] || "").trim().replace(/\D/g, "");
        if (sCccd.length < 12 && sCccd.length > 0) sCccd = ("000000000000" + sCccd).slice(-12);
        var sMk = String(sRow[COL.MA_KHOA] || "").trim();
        if (sMk) {
          if (sCccd) studentCourseMapByCccd[sCccd] = sMk;
          var sName = normalizeTextForSearch_(String(sRow[COL.HO_TEN] || ""));
          var sDob = formatDateDMY_(sRow[COL.NGAY_SINH]);
          if (sName) studentCourseMapByNameDob[sName + "|" + sDob] = sMk;
        }
      }
    }

    var finalRows = rows.map(function(r, i) {
      var mk = String(r.maKhoa || "").trim();
      var rawCccd = String(r.cccd || "").trim().replace(/\D/g, "");
      if (rawCccd.length < 12 && rawCccd.length > 0) rawCccd = ("000000000000" + rawCccd).slice(-12);
      if (!mk || mk === "---" || /^\d{1,4}$/.test(mk)) {
        var sName = normalizeTextForSearch_(String(r.hoTen || ""));
        var sDob = String(r.ngaySinh || "").trim();
        var foundMk = studentCourseMapByCccd[rawCccd] || studentCourseMapByNameDob[sName + "|" + sDob];
        if (foundMk) mk = foundMk;
        else if (/^\d{1,4}$/.test(mk)) mk = "";
      }

      return [
        String(startSTT + i + 1),
        String(r.hoTen || ""),
        String(r.ngaySinh || ""),
        String(r.cccd || ""),
        String(r.noiCuTru || ""),
        String(r.gksk || ""),
        String(r.bangLai || ""),
        String(r.soXacNhan || ""),
        String(r.monThi || ""),
        mk,
        String(r.loaiGplx || ""),
        String(examDate || ""),
        importAt,
        String(r.ketQua || ""),
        formatNoteWithUserHeader_(String(r.ghiChu || ""), authUser)
      ];
    });
    
    if (finalRows.length > 0) {
      var oldDataRows = sh.getDataRange().getValues();
      var currentData = oldDataRows.slice(1);
      
      // Map CCCD -> Row Object
      var dataMap = {};
      currentData.forEach(function(r) {
        while(r.length < SH_HEADERS.length) r.push("");
        var rawCccd = String(r[SH_COL.CCCD] || "").trim();
        if (/^\d+$/.test(rawCccd) && rawCccd.length < 12) {
          rawCccd = ("000000000000" + rawCccd).slice(-12);
        }
        var key = rawCccd + "|" + String(r[SH_COL.NGAY_SAT_HACH] || "").trim();
        if (key.length > 1) dataMap[key] = r;
      });

      finalRows.forEach(function(newRow) {
        while(newRow.length < SH_HEADERS.length) newRow.push("");
        var rawCccd = String(newRow[SH_COL.CCCD] || "").trim();
        if (/^\d+$/.test(rawCccd) && rawCccd.length < 12) {
          rawCccd = ("000000000000" + rawCccd).slice(-12);
        }
        var key = rawCccd + "|" + String(newRow[SH_COL.NGAY_SAT_HACH] || "").trim();
        
        // Preserve existing values for BANG_LAI and LOAI_GPLX if new ones are empty
        if (dataMap[key]) {
          var oldRow = dataMap[key];
          if (!newRow[SH_COL.BANG_LAI] && oldRow[SH_COL.BANG_LAI]) {
            newRow[SH_COL.BANG_LAI] = oldRow[SH_COL.BANG_LAI];
          }
          if (!newRow[SH_COL.LOAI_GPLX] && oldRow[SH_COL.LOAI_GPLX]) {
            newRow[SH_COL.LOAI_GPLX] = oldRow[SH_COL.LOAI_GPLX];
          }
        }
        
        if (key.length > 1) dataMap[key] = newRow;
      });

      // Chuyển map thành mảng và sort lại STT
      var resultRows = Object.keys(dataMap).map(function(k) { return dataMap[k]; });
      
      // Sắp xếp lại STT 1, 2, 3...
      resultRows.forEach(function(r, idx) {
        r[SH_COL.STT] = String(idx + 1);
      });

      // Ghi đè toàn bộ sheet (nhanh hơn append từng dòng)
      sh.clearContents();
      sh.getRange(1, 1, 1, SH_HEADERS.length).setValues([SH_HEADERS])
        .setBackground("#198754").setFontColor("#ffffff").setFontWeight("bold");
      if (resultRows.length > 0) {
        var writeRange = sh.getRange(2, 1, resultRows.length, SH_HEADERS.length);
        writeRange.setNumberFormat("@");
        writeRange.setValues(resultRows);
      }
      sh.setFrozenRows(1);
    }
    
    invalidateAppDataCache_();
    addActivityLog(authUser.username, "SH_IMPORT", "Đã nhập " + finalRows.length + " dòng dữ liệu sát hạch ngày " + examDate);
    return { success: true, count: finalRows.length };
  } catch (e) {
    Logger.log("saveExaminationData error: " + e);
    return { success: false, message: String(e) };
  } finally {
    lock.releaseLock();
  }
}

function getExaminationData(forceRefresh, preloadedContext) {
  try {
    if (!forceRefresh && !preloadedContext) {
      var cachedSh = getAppCacheJson_("sh");
      if (cachedSh && cachedSh.success && Array.isArray(cachedSh.data)) {
        return cachedSh;
      }
    }

    var ss = getSS_();
    var courseNamesMap = (preloadedContext && preloadedContext.courseNamesMap) ? preloadedContext.courseNamesMap : getCourseNamesMap_(ss);
    var sh = ss.getSheetByName(CONFIG.SAT_HACH_SHEET_NAME);
    if (!sh || sh.getLastRow() < 2) {
      var emptyOut = { success: true, data: [], courseNames: courseNamesMap };
      putAppCacheJson_("sh", emptyOut);
      return emptyOut;
    }
    
    var data = sh.getRange(2, 1, sh.getLastRow() - 1, SH_HEADERS.length).getValues();
    
    // Deduplicate, normalize CCCDs và auto-heal MA_KHOA nếu bị lỗi số STT
    var uniqueData = [];
    var seenKeys = {};
    var hasDuplicates = false;

    var studentCourseMapByCccd = null;
    var studentCourseMapByNameDob = null;
    function ensureStudentCourseMaps_() {
      if (studentCourseMapByCccd !== null) return;
      studentCourseMapByCccd = {};
      studentCourseMapByNameDob = {};
      var dVals = null;
      if (preloadedContext && Array.isArray(preloadedContext.tableDataRows)) {
        dVals = preloadedContext.tableDataRows;
      } else {
        var dataSh = ss.getSheetByName(CONFIG.SHEET_NAME);
        if (dataSh && dataSh.getLastRow() > 1) {
          dVals = dataSh.getRange(2, 1, dataSh.getLastRow() - 1, Math.max(COL.MA_KHOA + 1, COL.SO_CMT + 1)).getValues();
        }
      }
      if (dVals && dVals.length) {
        for (var k = 0; k < dVals.length; k++) {
          var sRow = dVals[k];
          var sCccd = String(sRow[COL.SO_CMT] || "").trim().replace(/\D/g, "");
          if (sCccd.length < 12 && sCccd.length > 0) sCccd = ("000000000000" + sCccd).slice(-12);
          var sMk = String(sRow[COL.MA_KHOA] || "").trim();
          if (sMk) {
            if (sCccd) studentCourseMapByCccd[sCccd] = sMk;
            var sName = normalizeTextForSearch_(String(sRow[COL.HO_TEN] || ""));
            var sDob = formatDateDMY_(sRow[COL.NGAY_SINH]);
            if (sName) studentCourseMapByNameDob[sName + "|" + sDob] = sMk;
          }
        }
      }
    }
    
    for (var i = 0; i < data.length; i++) {
      var r = data[i];
      if (!r || r.length === 0) continue;
      while (r.length < SH_HEADERS.length) r.push("");
      
      var rawCccd = String(r[SH_COL.CCCD] || "").trim();
      if (/^\d+$/.test(rawCccd) && rawCccd.length < 12) {
        rawCccd = ("000000000000" + rawCccd).slice(-12);
        r[SH_COL.CCCD] = rawCccd; // Normalize in memory
        hasDuplicates = true;
      }

      // Auto-heal MA_KHOA nếu bị rỗng hoặc là số STT thuần túy
      var curMk = String(r[SH_COL.MA_KHOA] || "").trim();
      var curStt = String(r[SH_COL.STT] || "").trim();
      if (!curMk || curMk === "---" || curMk === curStt || /^\d{1,4}$/.test(curMk)) {
        ensureStudentCourseMaps_();
        var candCccdClean = rawCccd.replace(/\D/g, "");
        if (candCccdClean.length < 12 && candCccdClean.length > 0) candCccdClean = ("000000000000" + candCccdClean).slice(-12);
        var candNameNorm = normalizeTextForSearch_(String(r[SH_COL.HO_TEN] || ""));
        var candDob = String(r[SH_COL.NGAY_SINH] || "").trim();
        var foundMk = (studentCourseMapByCccd && studentCourseMapByCccd[candCccdClean]) || 
                      (studentCourseMapByNameDob && studentCourseMapByNameDob[candNameNorm + "|" + candDob]);
        if (foundMk && foundMk !== curMk) {
          r[SH_COL.MA_KHOA] = foundMk;
          hasDuplicates = true;
        }
      }

      if (r[SH_COL.NGAY_SAT_HACH] instanceof Date) {
        r[SH_COL.NGAY_SAT_HACH] = formatDateDMY_(r[SH_COL.NGAY_SAT_HACH]);
        hasDuplicates = true;
      }
      if (r[SH_COL.NGAY_SINH] instanceof Date) {
        r[SH_COL.NGAY_SINH] = formatDateDMY_(r[SH_COL.NGAY_SINH]);
        hasDuplicates = true;
      }

      var key = (rawCccd || (normalizeTextForSearch_(String(r[SH_COL.HO_TEN] || "")) + "|" + String(r[SH_COL.NGAY_SINH] || "").trim())) + "|" + String(r[SH_COL.NGAY_SAT_HACH] || "").trim();
      if (seenKeys[key] === undefined) {
        seenKeys[key] = uniqueData.length;
        uniqueData.push(r);
      } else {
        hasDuplicates = true;
        // Nếu có 2 dòng trùng cùng CCCD + Ngày sát hạch -> ưu tiên giữ dòng "Đạt", sau đó dòng có kết quả / import mới hơn
        var prevIdx = seenKeys[key];
        var prevR = uniqueData[prevIdx];
        var prevKqLow = safeTrim_(String(prevR[SH_COL.KET_QUA] || "")).normalize("NFC").toLowerCase();
        var curKqLow = safeTrim_(String(r[SH_COL.KET_QUA] || "")).normalize("NFC").toLowerCase();
        var prevIsDat = prevKqLow === "đạt" || prevKqLow === "dat" || prevKqLow.indexOf("đạt") === 0;
        var curIsDat = curKqLow === "đạt" || curKqLow === "dat" || curKqLow.indexOf("đạt") === 0;
        if ((curIsDat && !prevIsDat) || (curIsDat === prevIsDat && curKqLow && !prevKqLow)) {
          uniqueData[prevIdx] = r;
        }
      }
    }
    
    // If duplicates or unnormalized CCCDs were found, write clean data back to Google Sheets
    if (hasDuplicates) {
      sh.clearContents();
      sh.getRange(1, 1, 1, SH_HEADERS.length).setValues([SH_HEADERS])
        .setBackground("#198754").setFontColor("#ffffff").setFontWeight("bold");
      if (uniqueData.length > 0) {
        // Re-number STT
        uniqueData.forEach(function(row, idx) {
          row[SH_COL.STT] = String(idx + 1);
        });
        var writeRange = sh.getRange(2, 1, uniqueData.length, SH_HEADERS.length);
        writeRange.setNumberFormat("@");
        writeRange.setValues(uniqueData);
      }
      sh.setFrozenRows(1);
    }
    
    // ✅ OPTIMIZE: Precompute timestamp 1 lần trước khi sort
    var shDecorated = new Array(uniqueData.length);
    for (var sIdx = 0; sIdx < uniqueData.length; sIdx++) {
      shDecorated[sIdx] = {
        row: uniqueData[sIdx],
        ts: parseDateTimeToMs_(uniqueData[sIdx][SH_COL.NGAY_IMPORT])
      };
    }
    shDecorated.sort(function(a, b) { return b.ts - a.ts; });
    for (var uIdx = 0; uIdx < shDecorated.length; uIdx++) {
      uniqueData[uIdx] = shDecorated[uIdx].row;
    }
    
    var shOut = { success: true, data: uniqueData, courseNames: courseNamesMap };
    putAppCacheJson_("sh", shOut);
    return shOut;
  } catch (e) {
    Logger.log("getExaminationData error: " + e);
    return { success: false, message: String(e) };
  }
}

/* =========================
   Helpers
========================= */

function normalizeTextForSearch_(str) {
  if (!str) return "";
  return String(str)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d").replace(/Đ/g, "D")
    .toLowerCase()
    .trim();
}

function safeTrim_(s) {
  return s === null || s === undefined ? "" : String(s).trim();
}

function normalizeFolderName_(name) {
  var s = safeTrim_(name);
  if (!s) return "";
  return s.replace(/[\\/:*?"<>|]+/g, "_").trim();
}

function normalizeGender_(raw) {
  var v = safeTrim_(raw).toLowerCase();
  if (!v) return "";
  if (v === "1" || v === "m" || v === "male" || v === "nam") return "Nam";
  if (v === "2" || v === "f" || v === "female" || v === "nu" || v === "nữ") return "Nữ";
  return raw;
}

function getCourseNamesMap_(ss) {
  var map = {};
  var sh = ss.getSheetByName(CONFIG.COURSE_NAMES_SHEET_NAME);
  if (!sh) {
    sh = ss.insertSheet(CONFIG.COURSE_NAMES_SHEET_NAME);
    sh.appendRow(["Mã Khóa", "Tên Khóa"]);
    sh.getRange("A1:B1").setFontWeight("bold").setBackground("#f1f5f9");
    return map;
  }
  var data = sh.getDataRange().getValues();
  for (var i = 1; i < data.length; i++) {
    var ma = String(data[i][0] || "").trim();
    var ten = String(data[i][1] || "").trim();
    if (ma) map[ma] = ten;
  }
  return map;
}

function saveCourseName_(ss, maKhoa, tenKhoa) {
  if (!maKhoa || !tenKhoa) return;
  var sh = ss.getSheetByName(CONFIG.COURSE_NAMES_SHEET_NAME);
  if (!sh) {
    sh = ss.insertSheet(CONFIG.COURSE_NAMES_SHEET_NAME);
    sh.appendRow(["Mã Khóa", "Tên Khóa"]);
    sh.getRange("A1:B1").setFontWeight("bold").setBackground("#f1f5f9");
  }
  var data = sh.getDataRange().getValues();
  var foundIdx = -1;
  for (var i = 1; i < data.length; i++) {
    if (String(data[i][0] || "").trim() === maKhoa) {
      foundIdx = i + 1;
      break;
    }
  }
  if (foundIdx !== -1) {
    sh.getRange(foundIdx, 2).setValue(tenKhoa);
  } else {
    sh.appendRow([maKhoa, tenKhoa]);
  }
}

function getXmlText_(n, t) {
  if (!n) return "";
  var c = n.getChild(t);
  return c ? safeTrim_(c.getText()) : "";
}

function findTagTextRecursive_(e, t) {
  if (!e) return null;
  var c = e.getChild(t);
  if (c) return safeTrim_(c.getText());
  var chs = e.getChildren();
  for (var i = 0; i < chs.length; i++) {
    var r = findTagTextRecursive_(chs[i], t);
    if (r) return r;
  }
  return null;
}

/** Parse nhiều format date */
function parseAnyDate_(input) {
  if (input === null || input === undefined || input === "") return null;

  if (input instanceof Date && !isNaN(input.getTime())) return input;

  if (typeof input === "number" && isFinite(input)) {
    if (input > 20000) {
      var ms = (input - 25569) * 86400 * 1000;
      var d = new Date(ms);
      return isNaN(d.getTime()) ? null : d;
    }
    return null;
  }

  var s = safeTrim_(input);
  if (!s || s === "---" || s === ".") return null;

  if (s.indexOf("T") !== -1) {
    var iso = new Date(s);
    if (!isNaN(iso.getTime())) return iso;
  }

  var parts = s.split(/\s+/);
  var datePart = parts[0];
  var timePart = parts.length > 1 ? parts[1] : "";

  var m1 = datePart.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  if (m1) return buildDate_(+m1[1], +m1[2], +m1[3], timePart);

  var m2 = datePart.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (m2) {
    var d2 = +m2[1], m = +m2[2], y = +m2[3];
    if (m > 12 && d2 <= 12) { var tmp = d2; d2 = m; m = tmp; }
    return buildDate_(y, m, d2, timePart);
  }

  if (/^\d{8}$/.test(datePart)) {
    var first4 = +datePart.substring(0, 4);
    if (first4 > 1900) {
      return buildDate_(first4, +datePart.substring(4, 6), +datePart.substring(6, 8), timePart);
    }
    return buildDate_(+datePart.substring(4, 8), +datePart.substring(2, 4), +datePart.substring(0, 2), timePart);
  }

  var nat = new Date(s);
  if (!isNaN(nat.getTime())) return nat;
  return null;
}

function buildDate_(yyyy, mm, dd, timePart) {
  if (!yyyy || !mm || !dd) return null;
  if (mm < 1 || mm > 12 || dd < 1 || dd > 31) return null;

  var hh = 0, mi = 0, ss = 0;
  if (timePart) {
    var t = timePart.match(/^(\d{1,2}):(\d{1,2})(?::(\d{1,2}))?/);
    if (t) {
      hh = +t[1] || 0;
      mi = +t[2] || 0;
      ss = +t[3] || 0;
    }
  }

  var d = new Date(yyyy, mm - 1, dd, hh, mi, ss);
  return isNaN(d.getTime()) ? null : d;
}

function formatDateDMY_(input) {
  var d = parseAnyDate_(input);
  if (!d) return "";
  return Utilities.formatDate(d, TZ, "dd/MM/yyyy");
}

function formatDateTimeDMY_(input) {
  var d = parseAnyDate_(input);
  if (!d) return "";
  return Utilities.formatDate(d, TZ, "dd/MM/yyyy HH:mm:ss");
}

function parseDateTimeToMs_(s) {
  var d = parseAnyDate_(s);
  return d ? d.getTime() : 0;
}

/** Folder: chỉ setSharing khi tạo mới (giảm quota) */
function getOrCreateFolder_(parentId, name) {
  try {
    var parent = DriveApp.getFolderById(parentId);
    var its = parent.getFoldersByName(name);
    if (its.hasNext()) return its.next();

    var f = parent.createFolder(name);

    // chỉ setSharing khi folder mới
    f.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);

    return f;
  } catch (e) {
    return null;
  }
}

/**
 * Tối ưu import ảnh:
 * - Không setSharing từng file (mặc định)
 * - Có thể dùng Advanced Drive API nếu bật để insert nhanh hơn
 */
function saveBase64ImageToDriveOptimized_(folder, filenameBase, b64OrDataUrl) {
  try {
    var s = safeTrim_(b64OrDataUrl);
    if (!s) return "";

    var mime = "image/jpeg";
    var ext = ".jpg";

    // data:image/png;base64,...
    var m = s.match(/^data:([^;]+);base64,/i);
    if (m && m[1]) {
      mime = m[1].toLowerCase();
      if (mime === "image/png") ext = ".png";
      else if (mime === "image/webp") ext = ".webp";
      else ext = ".jpg";
    }

    if (s.indexOf(",") !== -1) s = s.split(",")[1];

    var bytes = Utilities.base64Decode(s.trim());
    var blob = Utilities.newBlob(bytes, mime, filenameBase + ext);

    var fileId = "";

    // Nếu bạn bật Advanced Drive service (Services > Drive API)
    var hasAdvancedDrive = (typeof Drive !== "undefined" && Drive && Drive.Files && Drive.Files.insert);
    if (hasAdvancedDrive) {
      var resource = {
        title: filenameBase + ext,
        mimeType: mime,
        parents: [{ id: folder.getId() }],
      };
      var created = Drive.Files.insert(resource, blob);
      fileId = created && created.id ? created.id : "";
      if (fileId && CONFIG.FORCE_PUBLIC_FILE) {
        // quyền public cho file (tốn quota) - chỉ bật khi thật sự cần
        Drive.Permissions.insert({ type: "anyone", role: "reader" }, fileId);
      }
      return fileId;
    }

    // Fallback DriveApp
    var file = folder.createFile(blob);
    fileId = file.getId();

    if (CONFIG.FORCE_PUBLIC_FILE) {
      file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    }
    return fileId;
  } catch (e) {
    return "";
  }
}

/* =========================
   DVHC mapping: cache theo từng mã + FIX "Xã Xã/Phường Phường"
   DVHC sheet expected:
   - Col A: Mã
   - Col B: Tên
   - Col C: Cấp
   - Col E: Tỉnh/Thành Phố
========================= */

var DVHC_CACHE_PREFIX = "DVHC2_"; // đổi prefix => sạch cache cũ

function convertNoiCtDvhcForUi_(rows) {
  if (!rows || !rows.length) return;
  var idx = COL.NOI_CT_MA_DVHC;
  if (!rows[0] || rows[0].length <= idx) return;

  var set = {};
  var codes = [];
  for (var i = 0; i < rows.length; i++) {
    var code = safeTrim_(rows[i][idx]);
    if (code && !set[code]) {
      set[code] = true;
      codes.push(code);
    }
  }
  if (!codes.length) return;

  var map = resolveDvhcCodes_(codes);

  for (var r = 0; r < rows.length; r++) {
    var c = safeTrim_(rows[r][idx]);
    if (!c) continue;
    rows[r][idx] = map[c] || c;
  }
}

function resolveDvhcCodes_(codes) {
  var cache = CacheService.getScriptCache();
  var out = {};
  var keys = [];
  for (var i = 0; i < codes.length; i++) keys.push(DVHC_CACHE_PREFIX + codes[i]);

  var cached = cache.getAll(keys) || {};
  var missing = [];
  for (var j = 0; j < codes.length; j++) {
    var code = codes[j];
    var key = DVHC_CACHE_PREFIX + code;
    if (cached[key]) out[code] = cached[key];
    else missing.push(code);
  }

  if (!missing.length) return out;

  var ss = getSS_();
  var sh = ss.getSheetByName(CONFIG.DVHC_SHEET_NAME);
  if (!sh || sh.getLastRow() < 2) return out;

  var lastRow = sh.getLastRow();
  var rawCodes = sh.getRange(2, 1, lastRow - 1, 1).getValues(); // getValues() để giữ mã gốc
  var vals = sh.getRange(2, 1, lastRow - 1, 5).getDisplayValues(); // getDisplayValues() cho tên/cấp/tỉnh

  // Tạo missSet với cả dạng gốc và dạng bỏ leading zero để match linh hoạt
  var missSet = {};
  var codeToOriginal = {}; // map normalized -> original code
  for (var k = 0; k < missing.length; k++) {
    missSet[missing[k]] = true;
    codeToOriginal[missing[k]] = missing[k];
    // Thêm dạng bỏ leading zero
    var stripped = missing[k].replace(/^0+/, '');
    if (stripped && stripped !== missing[k]) {
      missSet[stripped] = true;
      codeToOriginal[stripped] = missing[k];
    }
  }
  var leftToFind = missing.length;

  var putObj = {};
  for (var r = 0; r < vals.length; r++) {
    var code2 = safeTrim_(String(rawCodes[r][0])); // Dùng raw value cho mã
    if (!code2) continue;
    
    // Thử match trực tiếp hoặc match sau khi bỏ leading zero
    var originalCode = null;
    if (missSet[code2]) {
      originalCode = codeToOriginal[code2] || code2;
    } else {
      var stripped2 = code2.replace(/^0+/, '');
      if (stripped2 && missSet[stripped2]) {
        originalCode = codeToOriginal[stripped2] || stripped2;
      }
    }
    if (!originalCode) continue;

    var ten = safeTrim_(vals[r][1]);
    var cap = safeTrim_(vals[r][2]);
    var tinh = safeTrim_(vals[r][4]);

    var left = joinCapTen_(cap, ten);
    var full = left;
    if (tinh) full = left ? left + ", " + tinh : tinh;

    var val = full || code2;

    out[originalCode] = val;
    putObj[DVHC_CACHE_PREFIX + originalCode] = val;

    delete missSet[originalCode];
    // Cũng xóa dạng stripped nếu có
    var strippedOrig = originalCode.replace(/^0+/, '');
    if (strippedOrig !== originalCode) delete missSet[strippedOrig];
    leftToFind--;
    if (leftToFind <= 0) break;
  }

  try {
    cache.putAll(putObj, 21600); // 6 giờ
  } catch (e) {
    Logger.log("Cache putAll failed: " + e);
  }

  return out;
}

/** FIX "Xã Xã ..." nếu Tên đã chứa Cấp */
function joinCapTen_(cap, ten) {
  cap = safeTrim_(cap);
  ten = safeTrim_(ten);

  if (cap && ten) {
    var lowCap = cap.toLowerCase();
    var lowTen = ten.toLowerCase();

    if (lowTen.indexOf(lowCap + " ") === 0) {
      ten = ten.substring(cap.length).trim();
    }
  }

  var left = ((cap ? cap + " " : "") + (ten || "")).trim();
  return left.replace(/\s+/g, " ");
}

function clearDvhcCache() {
  // xoá cache DVHC2_* và dữ liệu bảng
  invalidateAppDataCache_();
  return "Đã xóa cache bảng dữ liệu. DVHC cache prefix hiện tại: " + DVHC_CACHE_PREFIX + " (muốn sạch cache DVHC cũ => đổi prefix).";
}

/**
 * ✅ BATCH SHARE TẤT CẢ FILE ẢNH ĐÃ CÓ TRONG FOLDER
 * Chạy 1 lần để fix ảnh cũ không hiển thị
 * 
 * CÁCH DÙNG:
 * 1. Mở Apps Script Editor
 * 2. Chọn function "batchShareAllImages"
 * 3. Click Run
 * 4. Đợi xong (có thể mất vài phút nếu nhiều ảnh)
 */
function batchShareAllImages() {
  try {
    var rootFolder = DriveApp.getFolderById(CONFIG.ROOT_FOLDER_ID);
    var subFolders = rootFolder.getFolders();
    
    var totalShared = 0;
    var totalErrors = 0;
    
    Logger.log("Bắt đầu batch share ảnh...");
    
    while (subFolders.hasNext()) {
      var folder = subFolders.next();
      Logger.log("Đang xử lý folder: " + folder.getName());
      
      var files = folder.getFiles();
      
      while (files.hasNext()) {
        var file = files.next();
        
        try {
          // Kiểm tra xem file đã public chưa
          var access = file.getSharingAccess();
          
          if (access !== DriveApp.Access.ANYONE_WITH_LINK && 
              access !== DriveApp.Access.ANYONE) {
            // Chưa public -> set public
            file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
            totalShared++;
            
            Logger.log("✅ Shared: " + file.getName() + " (" + file.getId() + ")");
          }
          
        } catch (e) {
          totalErrors++;
          Logger.log("❌ Lỗi share file " + file.getName() + ": " + e);
        }
      }
    }
    
    var msg = "Hoàn tất!\n" +
              "- Đã share: " + totalShared + " file\n" +
              "- Lỗi: " + totalErrors + " file";
    
    Logger.log(msg);
    return msg;
    
  } catch (e) {
    Logger.log("Lỗi batch share: " + e);
    return "Lỗi: " + e;
  }
}

/**
 * 🔍 DEBUG: Test load ảnh từ sheet
 * Kiểm tra 5 học viên đầu tiên để xem file ID có đúng không
 */
function testImageLoad() {
  try {
    var ss = getSS_();
    var sh = ensureDataSheet_(ss);
    
    if (sh.getLastRow() < 2) {
      Logger.log("Sheet chưa có dữ liệu!");
      return;
    }
    
    var data = sh.getRange(2, 1, Math.min(5, sh.getLastRow() - 1), HEADERS.length).getValues();
    
    Logger.log("=== KIỂM TRA 5 HỌC VIÊN ĐẦU TIÊN ===\n");
    
    for (var i = 0; i < data.length; i++) {
      var row = data[i];
      var maHV = row[COL.MA_HV];
      var hoTen = row[COL.HO_TEN];
      var driveId = row[COL.DRIVE_IMAGE_ID];
      
      Logger.log("--- Học viên " + (i+1) + " ---");
      Logger.log("Mã HV: " + maHV);
      Logger.log("Họ tên: " + hoTen);
      Logger.log("Drive ID từ sheet: " + driveId);
      Logger.log("Độ dài ID: " + (driveId ? driveId.length : 0));
      
      if (!driveId) {
        Logger.log("❌ KHÔNG CÓ DRIVE ID!\n");
        continue;
      }
      
      // Test thử mở file
      try {
        var file = DriveApp.getFileById(driveId);
        Logger.log("✅ File tồn tại: " + file.getName());
        Logger.log("URL: https://drive.google.com/uc?export=view&id=" + driveId);
        
        var access = file.getSharingAccess();
        Logger.log("Permission: " + access);
        
      } catch (e) {
        Logger.log("❌ LỖI KHI MỞ FILE: " + e);
        Logger.log("Có thể file ID bị sai format!");
      }
      
      Logger.log("");
    }
    
    return "Xem kết quả trong Execution Log (View → Logs)";
    
  } catch (e) {
    Logger.log("Lỗi test: " + e);
    return "Lỗi: " + e;
  }
}

function getCourseImagesBase64Map(courseId) {
  if (!courseId) return { success: false, message: "Thiếu mã khóa học" };
  try {
    var ss = getSS_();
    var sh = ensureDataSheet_(ss);
    var data = sh.getRange(2, 1, sh.getLastRow() - 1, HEADERS.length).getValues();
    
    var requests = [];
    var driveIds = [];
    
    for (var i = 0; i < data.length; i++) {
      var row = data[i];
      if (row[COL.MA_KHOA] === courseId) {
        var driveId = row[COL.DRIVE_IMAGE_ID];
        if (driveId && driveId.length > 5 && driveIds.indexOf(driveId) === -1) {
          var url = "https://drive.google.com/thumbnail?id=" + driveId + "&sz=w400";
          requests.push({
            url: url,
            method: "get",
            muteHttpExceptions: true
          });
          driveIds.push(driveId);
        }
      }
    }
    
    var map = {};
    if (requests.length > 0) {
      var responses = UrlFetchApp.fetchAll(requests);
      for (var j = 0; j < responses.length; j++) {
        var res = responses[j];
        if (res.getResponseCode() === 200) {
          var contentType = res.getHeaders()["Content-Type"] || "image/jpeg";
          var bytes = res.getContent();
          var base64 = Utilities.base64Encode(bytes);
          map[driveIds[j]] = "data:" + contentType + ";base64," + base64;
        }
      }
    }
    return { success: true, images: map };
  } catch (e) {
    return { success: false, message: e.toString() };
  }
}

function getCourseImagesZip(courseId) {
  if (!courseId) return { success: false, message: "Thiếu mã khóa học" };
  
  try {
    var ss = getSS_();
    var sh = ensureDataSheet_(ss);
    var data = sh.getRange(2, 1, sh.getLastRow() - 1, HEADERS.length).getValues();
    
    var courseNamesMap = getCourseNamesMap_(ss);
    var tenKhoa = courseNamesMap[courseId] || courseId;
    
    var requests = [];
    var meta = [];
    var seenNames = {};
    var token = ScriptApp.getOAuthToken();
    
    for (var i = 0; i < data.length; i++) {
      var row = data[i];
      if (row[COL.MA_KHOA] === courseId) {
        var driveId = String(row[COL.DRIVE_IMAGE_ID] || "").trim();
        var hoTen = String(row[COL.HO_TEN] || "Hoc_Vien_Chua_Ro").trim();
        var maHV = String(row[COL.MA_HV] || "KhongCoMa").trim();
        
        if (driveId && driveId.length > 5) {
          // ✅ Format tên file: Tên Học viên.Mã HV.Tên Khóa
          var name = (hoTen + "." + maHV + "." + tenKhoa).replace(/[\/\\:*?"<>|]/g, "").trim();
          if (seenNames[name]) {
            seenNames[name]++;
            name = name + " (" + seenNames[name] + ")";
          } else {
            seenNames[name] = 1;
          }
          
          var url = "https://drive.google.com/thumbnail?id=" + driveId + "&sz=w1200";
          requests.push({
            url: url,
            method: "get",
            headers: { Authorization: "Bearer " + token },
            muteHttpExceptions: true
          });
          
          meta.push({ name: name, driveId: driveId });
        }
      }
    }
    
    if (requests.length === 0) {
      return { success: false, message: "Khóa học này không có ảnh nào để tải." };
    }
    
    var responses = UrlFetchApp.fetchAll(requests);
    var blobs = [];
    var skipped = 0;
    
    for (var j = 0; j < responses.length; j++) {
      var res = responses[j];
      var m = meta[j];
      var isImage = false;
      var blob = null;
      
      if (res.getResponseCode() === 200) {
        var headers = res.getHeaders();
        var ct = headers["Content-Type"] || headers["content-type"] || "";
        if (ct.indexOf("image/") !== -1) {
          blob = res.getBlob();
          isImage = true;
        }
      }
      
      // Fallback: nếu UrlFetchApp trả về non-image, dùng DriveApp lấy file gốc
      if (!isImage) {
        try {
          var srcFile = DriveApp.getFileById(m.driveId);
          var srcBlob = srcFile.getBlob();
          var srcCt = srcBlob.getContentType() || "";
          if (srcCt.indexOf("image/") !== -1) {
            blob = srcBlob;
            isImage = true;
          }
        } catch (errDrive) {
          Logger.log("DriveApp fallback error for " + m.name + ": " + errDrive);
        }
      }
      
      if (isImage && blob) {
        var bCt = blob.getContentType() || "";
        var ext = "jpg";
        if (bCt.indexOf("png") !== -1) ext = "png";
        else if (bCt.indexOf("webp") !== -1) ext = "webp";
        else if (bCt.indexOf("gif") !== -1) ext = "gif";
        else if (bCt.indexOf("bmp") !== -1) ext = "bmp";
        else if (bCt.indexOf("jpeg") !== -1) ext = "jpg";
        
        blob.setName(m.name + "." + ext);
        blobs.push(blob);
      } else {
        skipped++;
        Logger.log("Bỏ qua file không phải ảnh hoặc không đọc được: " + m.name + " (ID: " + m.driveId + ")");
      }
    }
    
    if (blobs.length === 0) {
      return { success: false, message: "Không thể tải được ảnh nào. Vui lòng kiểm tra lại ID ảnh trên Drive." };
    }
    
    var safeTenKhoa = tenKhoa.replace(/[\/\\:*?"<>|]/g, "_").trim();
    var zipFileName = "ANH_KHOA_" + safeTenKhoa + ".zip";
    var zip = Utilities.zip(blobs, zipFileName);
    var base64 = Utilities.base64Encode(zip.getBytes());
    
    var msg = "Đã nén và tải về " + blobs.length + "/" + requests.length + " ảnh.";
    if (skipped > 0) {
      msg += " (Bỏ qua " + skipped + " file không phải ảnh hoặc bị lỗi)";
    }
    
    return {
      success: true,
      base64: base64,
      fileName: zipFileName,
      count: blobs.length,
      total: requests.length,
      skipped: skipped,
      msg: msg
    };
    
  } catch (e) {
    return { success: false, message: "Lỗi hệ thống: " + String(e) };
  }
}

/**
 * ✅ Dọn dẹp folder ảnh tạm cũ hơn 2 giờ trên Drive
 */
function cleanupOldTempFolders_() {
  try {
    var cutoff = new Date(Date.now() - 2 * 60 * 60 * 1000); // 2 giờ trước
    var folders = DriveApp.searchFolders('title contains "ANH_KHOA_" and trashed = false');
    while (folders.hasNext()) {
      var f = folders.next();
      if (f.getDateCreated() < cutoff) {
        f.setTrashed(true);
        Logger.log("Đã xóa folder tạm cũ: " + f.getName());
      }
    }
    // Cũng xóa file ZIP tạm cũ (nếu còn từ phiên bản trước)
    var files = DriveApp.searchFiles('title contains "ANH_KHOA_" and mimeType = "application/zip" and trashed = false');
    while (files.hasNext()) {
      var fz = files.next();
      if (fz.getDateCreated() < cutoff) {
        fz.setTrashed(true);
      }
    }
  } catch (e) {
    Logger.log("Cleanup lỗi (bỏ qua): " + String(e));
  }
}

/**
 * 🔧 RE-SYNC TẤT CẢ DRIVE ID TỪ FOLDER VÀO SHEET
 * 
 * VẤN ĐỀ: Google Sheets tự động format Drive ID thành số/date → ID bị hỏng
 * GIẢI PHÁP: Scan tất cả file trong folder, match theo tên file (mã HV), ghi lại ID đúng
 * 
 * CÁCH DÙNG:
 * 1. Mở Apps Script Editor
 * 2. Chọn function "resyncDriveIds"
 * 3. Click Run
 * 4. Đợi xong (có thể mất vài phút)
 */
function resyncDriveIds() {
  try {
    var ss = getSS_();
    var sh = ensureDataSheet_(ss);
    
    if (sh.getLastRow() < 2) {
      Logger.log("Sheet chưa có dữ liệu!");
      return "Sheet trống!";
    }
    
    Logger.log("Bắt đầu re-sync Drive IDs...\n");
    
    // 1️⃣ Đọc tất cả mã HV từ sheet
    var lastRow = sh.getLastRow();
    var data = sh.getRange(2, 1, lastRow - 1, HEADERS.length).getValues();
    
    // 2️⃣ Build map: mã HV -> row index
    var maHvMap = {};
    for (var i = 0; i < data.length; i++) {
      var maHV = String(data[i][COL.MA_HV] || "").trim();
      if (maHV) {
        maHvMap[maHV] = i + 2; // 1-based row
      }
    }
    
    Logger.log("Tổng số học viên trong sheet: " + Object.keys(maHvMap).length);
    
    // 3️⃣ Scan tất cả file trong folder Drive
    var rootFolder = DriveApp.getFolderById(CONFIG.ROOT_FOLDER_ID);
    var subFolders = rootFolder.getFolders();
    
    var fileMap = {}; // mã HV -> file ID
    var totalFiles = 0;
    
    while (subFolders.hasNext()) {
      var folder = subFolders.next();
      Logger.log("Đang scan folder: " + folder.getName());
      
      var files = folder.getFiles();
      
      while (files.hasNext()) {
        var file = files.next();
        var fileName = file.getName();
        totalFiles++;
        
        // ✅ FIX: Tên file dạng: 450004-20251223-141001.jpg
        // Bỏ extension để lấy mã HV
        var maHV = fileName.replace(/\.(jpg|jpeg|png|webp)$/i, "").trim();
        
        if (maHV && maHvMap[maHV]) {
          // Match! Lưu file ID
          fileMap[maHV] = file.getId();
        }
      }
    }
    
    Logger.log("\nTổng số file ảnh scan được: " + totalFiles);
    Logger.log("Số học viên match được ảnh: " + Object.keys(fileMap).length);
    
    // 4️⃣ Ghi lại Drive ID đúng vào sheet
    var updated = 0;
    var col = COL.DRIVE_IMAGE_ID + 1; // 1-based column
    
    for (var maHV in fileMap) {
      var rowIdx = maHvMap[maHV];
      var fileId = fileMap[maHV];
      
      // Ghi với setNumberFormat("@") để force text format
      sh.getRange(rowIdx, col).setNumberFormat("@").setValue(fileId);
      updated++;
      
      if (updated % 50 === 0) {
        Logger.log("Đã update: " + updated + " rows...");
      }
    }
    
    var msg = "✅ Hoàn tất!\n" +
              "- Tổng file scan: " + totalFiles + "\n" +
              "- Đã update: " + updated + " Drive IDs\n" +
              "- Học viên không có ảnh: " + (Object.keys(maHvMap).length - updated);
    
    invalidateAppDataCache_();
    Logger.log("\n" + msg);
    return msg;
    
  } catch (e) {
    Logger.log("Lỗi resync: " + e);
    return "Lỗi: " + e;
  }
}

/**
 * 🔍 DEBUG: Show sample để tìm vấn đề matching
 */
function debugFileNames() {
  try {
    var ss = getSS_();
    var sh = ensureDataSheet_(ss);
    
    // 1. Show 5 mã HV từ sheet
    Logger.log("=== 5 MÃ HV TRONG SHEET ===");
    var data = sh.getRange(2, COL.MA_HV + 1, 5, 1).getValues();
    for (var i = 0; i < data.length; i++) {
      Logger.log((i+1) + ". [" + data[i][0] + "]");
    }
    
    // 2. Show 5 tên file trong Drive
    Logger.log("\n=== 5 TÊN FILE TRONG DRIVE ===");
    var rootFolder = DriveApp.getFolderById(CONFIG.ROOT_FOLDER_ID);
    var subFolders = rootFolder.getFolders();
    
    var count = 0;
    while (subFolders.hasNext() && count < 5) {
      var folder = subFolders.next();
      Logger.log("Folder: " + folder.getName());
      
      var files = folder.getFiles();
      while (files.hasNext() && count < 5) {
        var file = files.next();
        Logger.log((count+1) + ". [" + file.getName() + "]");
        
        // Show extracted mã HV
        var parts = file.getName().split("_");
        Logger.log("   → Extracted mã HV: [" + parts[0] + "]");
        
        count++;
      }
    }
    
    return "Xem log để so sánh!";
    
  } catch (e) {
    Logger.log("Lỗi: " + e);
    return "Lỗi: " + e;
  }
}

/** 
 * ✅ CHẠY HÀM NÀY ĐỂ CẤP QUYỀN (AUTHORIZE)
 * Nếu gặp lỗi UrlFetch, hãy chọn hàm 'triggerAuth' ở trên rồi bấm nút 'Run' (Chạy)
 */
function triggerAuth() {
  try {
    UrlFetchApp.fetch("https://google.com");
    Logger.log("Cấp quyền thành công! Giờ Bro có thể quay lại Web App tải ảnh.");
  } catch (e) {
    Logger.log("Lỗi cấp quyền: " + e);
  }
}

/* ============================================================
   NEW FEATURES: SDT_DM & COURSE_GRAD
   ============================================================ */

/** Lấy thông tin bổ sung gộp chung */
function getExtraInfoInternal_(ss, preloadedShRows) {
  var sdtDm = {};
  var courseGrad = {};
  var accounting = {}; // MỚI
  
  // 1. SDT_DM (đọc tối đa 7 cột: Mã HV, SĐT, Đầu mối, TN, Ghi chú, Ngày TN, Trạng thái)
  var sh1 = ss.getSheetByName(CONFIG.EXTRA_INFO_SHEET_NAME);
  if (sh1) {
    var lr1 = sh1.getLastRow();
    if (lr1 < 1) {
       sh1.appendRow(["Mã HV", "Số điện thoại", "Đầu mối", "Tình trạng TN", "Ghi chú", "Ngày TN", "Trạng thái"]);
       sh1.getRange(1, 1, 1, 7).setBackground("#ffc107").setFontWeight("bold");
    } else {
       var nc1 = Math.min(7, Math.max(1, sh1.getLastColumn()));
       var v1 = sh1.getRange(1, 1, lr1, nc1).getValues();
       if (v1[0][0] && String(v1[0][0]).indexOf("-") !== -1) { 
         sh1.insertRowsBefore(1, 1);
         sh1.getRange(1, 1, 1, 7).setValues([["Mã HV", "Số điện thoại", "Đầu mối", "Tình trạng TN", "Ghi chú", "Ngày TN", "Trạng thái"]]).setBackground("#ffc107").setFontWeight("bold");
         v1 = sh1.getRange(1, 1, lr1 + 1, 7).getValues();
       }
       for (var i = 1; i < v1.length; i++) {
         var id = v1[i][0];
         if (id) {
           sdtDm[id] = { 
             sdt: String(v1[i][1] || ""), 
             dm: String(v1[i][2] || ""), 
             tn: String(v1[i][3] || "0"),
             note: String(v1[i][4] || ""),
             ngayTN: v1[i][5] ? formatDateDMY_(v1[i][5]) : "",
             status: normalizeStudentStatus_(v1[i][6])
           };
         }
       }
    }
  }

  // 2. COURSE_GRAD: [Mã Khóa, Ngày tốt nghiệp]
  var sh2 = ss.getSheetByName(CONFIG.COURSE_GRAD_SHEET_NAME);
  if (sh2) {
    var lr2 = sh2.getLastRow();
    if (lr2 < 1) {
       sh2.appendRow(["Mã Khóa", "Ngày tốt nghiệp"]);
       sh2.getRange(1, 1, 1, 2).setBackground("#198754").setFontColor("#fff").setFontWeight("bold");
    } else {
       var nc2 = Math.min(2, Math.max(1, sh2.getLastColumn()));
       var v2 = sh2.getRange(1, 1, lr2, nc2).getValues();
       if (v2[0][0] && String(v2[0][0]).toLowerCase().indexOf("mã") === -1) {
         sh2.insertRowsBefore(1, 1);
         sh2.getRange(1, 1, 1, 2).setValues([["Mã Khóa", "Ngày tốt nghiệp"]]).setBackground("#198754").setFontColor("#fff").setFontWeight("bold");
         v2 = sh2.getRange(1, 1, lr2 + 1, 2).getValues();
       }
       for (var j = 1; j < v2.length; j++) {
         var ck = v2[j][0];
         if (ck) courseGrad[ck] = formatDateDMY_(v2[j][1]);
       }
    }
  }

  // 3. KE_TOAN: [Mã HV, HP1, HP2, Sát hạch, LT, MP, H, D]
  var sh3 = ss.getSheetByName(CONFIG.ACCOUNTING_SHEET_NAME);
  if (!sh3) {
    sh3 = ss.insertSheet(CONFIG.ACCOUNTING_SHEET_NAME);
    sh3.appendRow(["Mã HV", "HP Lần 1", "HP Lần 2", "Lệ phí sát hạch", "Thi LT", "Thi MP", "Thi Hình", "Thi Đường"]);
    sh3.getRange(1, 1, 1, 8).setBackground("#6610f2").setFontColor("#fff").setFontWeight("bold");
  } else {
    var lr3 = sh3.getLastRow();
    if (lr3 >= 1) {
      var nc3 = Math.min(8, Math.max(1, sh3.getLastColumn()));
      var v3 = sh3.getRange(1, 1, lr3, nc3).getValues();
      if (v3[0][0] && String(v3[0][0]).indexOf("-") !== -1) {
         sh3.insertRowsBefore(1, 1);
         sh3.getRange(1, 1, 1, 8).setValues([["Mã HV", "HP Lần 1", "HP Lần 2", "Lệ phí sát hạch", "Thi LT", "Thi MP", "Thi Hình", "Thi Đường"]]).setBackground("#6610f2").setFontColor("#fff").setFontWeight("bold");
         v3 = sh3.getRange(1, 1, lr3 + 1, 8).getValues();
      }
      for (var k = 1; k < v3.length; k++) {
         var acId = v3[k][0];
         if (acId) {
           accounting[acId] = {
             hp1: v3[k][1] || "", hp2: v3[k][2] || "", lpsh: v3[k][3] || "",
             lt: v3[k][4] || "", mp: v3[k][5] || "", h: v3[k][6] || "", d: v3[k][7] || ""
           };
         }
      }
    }
  }
  
  // 4. SAT_HACH: Build examPassed map, satHachDetails & satHachSummaryByDate từ DATA_BC2
  // Luôn ưu tiên lấy kết quả của NGÀY SÁT HẠCH MỚI NHẤT cho mỗi học viên
  var examPassed = {}; // { [cccd]: true, [cccd12]: true, [name|dob]: true }
  var satHachDetails = {}; // { [cccd]: { ketQua, monThi, ngaySH, ghiChu, _examTs, _importTs } }
  var satHachSummaryByDate = {}; // { [date]: { date, candidates, passed, failed, absent, courses: [] } }

  function isSatHachPassedResult_(ketQuaStr) {
    var low = safeTrim_(String(ketQuaStr || "")).normalize("NFC").toLowerCase();
    return low === "đạt" || low === "dat" || low.indexOf("đạt") === 0;
  }

  function hasSatHachResult_(ketQuaStr, ghiChuStr) {
    var kqClean = safeTrim_(String(ketQuaStr || ""));
    if (kqClean) return true;
    var gcLow = safeTrim_(String(ghiChuStr || "")).toLowerCase();
    return /đạt|trượt|rớt|vắng|hỏng|không đạt/.test(gcLow);
  }

  function shouldReplaceSatHachDetail_(prev, cur) {
    if (!prev) return true;
    var prevPassed = isSatHachPassedResult_(prev.ketQua);
    var curPassed  = isSatHachPassedResult_(cur.ketQua);
    // Học viên đã có kết quả ĐẠT sát hạch -> luôn ưu tiên hiển thị ĐẠT hơn các dòng Chưa đạt/Vắng
    // (tránh dòng Chưa đạt cũ bị đảo MM/DD lớn hơn ngày Đạt đè mất kết quả Đạt)
    if (curPassed && !prevPassed) return true;
    if (!curPassed && prevPassed) return false;

    var prevHasRes = hasSatHachResult_(prev.ketQua, prev.ghiChu);
    var curHasRes  = hasSatHachResult_(cur.ketQua, cur.ghiChu);
    var prevTs = prev._examTs || parseDateTimeToMs_(prev.ngaySH);
    var curTs  = cur._examTs || parseDateTimeToMs_(cur.ngaySH);

    if (curHasRes && !prevHasRes) return true;
    if (!curHasRes && prevHasRes) return false;
    if (curTs > prevTs) return true;
    if (curTs < prevTs) return false;
    return (cur._importTs || 0) >= (prev._importTs || 0);
  }

  // ✅ OPTIMIZE: Tái sử dụng mảng DATA_BC2 đã đọc từ getBootstrapData (không đọc sheet lần 2)
  var v4 = null;
  if (Array.isArray(preloadedShRows)) {
    v4 = preloadedShRows;
  } else {
    var sh4 = ss.getSheetByName(CONFIG.SAT_HACH_SHEET_NAME);
    if (sh4 && sh4.getLastRow() > 1) {
      v4 = sh4.getRange(2, 1, sh4.getLastRow() - 1, SH_HEADERS.length).getValues();
    }
  }
  if (v4 && v4.length > 0) {
    for (var m = 0; m < v4.length; m++) {
      var rawCccd4 = safeTrim_(String(v4[m][SH_COL.CCCD] || ""));
      var sName4   = normalizeTextForSearch_(String(v4[m][SH_COL.HO_TEN] || ""));
      if (!rawCccd4 && !sName4) continue;
      var cccd4 = rawCccd4
        ? ((/^\d+$/.test(rawCccd4) && rawCccd4.length < 12) ? ("000000000000" + rawCccd4).slice(-12) : rawCccd4)
        : "";
      
      var kq4     = safeTrim_(String(v4[m][SH_COL.KET_QUA] || "")).normalize("NFC");
      var mon4    = safeTrim_(String(v4[m][SH_COL.MON_THI] || ""));
      var rawNgaySH = v4[m][SH_COL.NGAY_SAT_HACH];
      var ngaySH4 = safeTrim_(rawNgaySH instanceof Date ? formatDateDMY_(rawNgaySH) : String(rawNgaySH || ""));
      var examTs4 = parseDateTimeToMs_(rawNgaySH instanceof Date ? rawNgaySH : ngaySH4);
      var importTs4 = parseDateTimeToMs_(v4[m][SH_COL.NGAY_IMPORT]);
      var gc4     = safeTrim_(String(v4[m][SH_COL.GHI_CHU] || ""));
      var rawDob4 = v4[m][SH_COL.NGAY_SINH];
      var sDob4   = safeTrim_(rawDob4 instanceof Date ? formatDateDMY_(rawDob4) : (formatDateDMY_(rawDob4) || String(rawDob4 || "")));
      var mk4     = safeTrim_(String(v4[m][SH_COL.MA_KHOA] || ""));

      // Tổng hợp chi tiết thí sinh theo từng ngày sát hạch
      if (ngaySH4) {
        if (!satHachSummaryByDate[ngaySH4]) {
          satHachSummaryByDate[ngaySH4] = {
            date: ngaySH4,
            candidates: 0,
            passed: 0,
            failed: 0,
            absent: 0,
            courseMap: {}
          };
        }
        var sSum4 = satHachSummaryByDate[ngaySH4];
        sSum4.candidates++;
        var lKq4 = kq4.toLowerCase();
        var lGc4 = gc4.toLowerCase();
        var isDatRow = lKq4 === "đạt" || lKq4.indexOf("đạt") === 0;
        var isVangRow = lKq4.indexOf("vắng") !== -1 || lGc4.indexOf("vắng") !== -1;
        if (isDatRow) {
          sSum4.passed++;
        } else if (isVangRow) {
          sSum4.absent++;
        } else {
          sSum4.failed++;
        }
        if (mk4) sSum4.courseMap[mk4] = true;
      }

      var det = {
        ketQua: kq4,
        monThi: mon4,
        ngaySH: ngaySH4,
        ghiChu: gc4,
        _examTs: examTs4,
        _importTs: importTs4
      };

      if (cccd4 && shouldReplaceSatHachDetail_(satHachDetails[cccd4], det)) {
        satHachDetails[cccd4] = det;
      }
      if (rawCccd4 && rawCccd4 !== cccd4 && shouldReplaceSatHachDetail_(satHachDetails[rawCccd4], det)) {
        satHachDetails[rawCccd4] = det;
      }
      if (sName4 && sDob4) {
        var ndKey4 = sName4 + "|" + sDob4;
        if (shouldReplaceSatHachDetail_(satHachDetails[ndKey4], det)) {
          satHachDetails[ndKey4] = det;
        }
      }
    }

    // Dựng examPassed từ kết quả NGÀY MỚI NHẤT của từng học viên và xóa field tạm
    Object.keys(satHachDetails).forEach(function(kDet) {
      var dObj = satHachDetails[kDet];
      if (!dObj) return;
      var kqLow = safeTrim_(String(dObj.ketQua || "")).toLowerCase();
      if (kqLow === "đạt" || kqLow.indexOf("đạt") === 0) {
        examPassed[kDet] = true;
      }
      delete dObj._examTs;
      delete dObj._importTs;
    });

    // Chuyển courseMap thành mảng courses
    Object.keys(satHachSummaryByDate).forEach(function(dtK) {
      satHachSummaryByDate[dtK].courses = Object.keys(satHachSummaryByDate[dtK].courseMap || {});
      delete satHachSummaryByDate[dtK].courseMap;
    });
  }

  return {
    sdtDm: sdtDm,
    courseGrad: courseGrad,
    accounting: accounting,
    examPassed: examPassed,
    satHachDetails: satHachDetails,
    satHachSummaryByDate: satHachSummaryByDate,
    tuitionConfig: getTuitionConfigInternal_(),
    bankConfig: getBankConfigInternal_(),
    messageTemplates: getMessageTemplatesInternal_()
  };
}

/** Helper: Tự động gắn tag Full Name User và Thời gian cho ghi chú & sửa chữa (trừ user = maitruongan) */
function formatNoteWithUserHeader_(noteText, authUser, oldNoteText) {
  var s = safeTrim_(noteText);
  if (!s) return "";
  var lines = s.split("\n");
  var cleanedLines = [];
  for (var k = 0; k < lines.length; k++) {
    var cl = safeTrim_(lines[k]);
    if (cl) cleanedLines.push(cl);
  }
  if (!cleanedLines.length) return "";

  // Trừ user = maitruongan: giữ nguyên ghi chú không gắn tag
  if (isMaiTruongAn_(authUser)) {
    return cleanedLines.join("\n");
  }

  var userName = getUserFullName_(authUser);
  var timeStr = Utilities.formatDate(new Date(), TZ, "dd/MM/yyyy HH:mm");

  var oldLineSet = null;
  if (oldNoteText !== undefined && oldNoteText !== null) {
    oldLineSet = {};
    var oldLines = String(oldNoteText).split("\n");
    for (var j = 0; j < oldLines.length; j++) {
      var ol = safeTrim_(oldLines[j]);
      if (ol) oldLineSet[ol] = true;
    }
  }

  var formattedLines = [];
  for (var i = 0; i < cleanedLines.length; i++) {
    var line = cleanedLines[i];
    var m = line.match(/^\[[^\]]+\]:\s*(.*)$/);
    if (m) {
      if (oldLineSet && !oldLineSet[line]) {
        // Dòng cũ đã bị chỉnh sửa nội dung -> gắn lại tên đầy đủ của user sửa & thời gian mới
        formattedLines.push("[" + userName + " - " + timeStr + "]: " + safeTrim_(m[1]));
      } else {
        formattedLines.push(line);
      }
    } else {
      formattedLines.push("[" + userName + " - " + timeStr + "]: " + line);
    }
  }
  return formattedLines.join("\n");
}

function appendEditAuditNote_(baseNote, changesList, authUser) {
  var currentNote = safeTrim_(baseNote);
  if (isMaiTruongAn_(authUser) || !changesList || !changesList.length) {
    return currentNote;
  }
  var userName = getUserFullName_(authUser);
  var timeStr = Utilities.formatDate(new Date(), TZ, "dd/MM/yyyy HH:mm");
  var auditLine = "[" + userName + " - " + timeStr + "]: " + changesList.join("; ");
  return currentNote ? (currentNote + "\n" + auditLine) : auditLine;
}

function buildExtraInfoChanges_(oldRow, newSdt, newDm, newTn, newNgayTN, newStatus) {
  var oldSdt = oldRow ? safeTrim_(oldRow[1]) : "";
  var oldDm = oldRow ? safeTrim_(oldRow[2]) : "";
  var oldTn = oldRow ? (safeTrim_(oldRow[3]) || "0") : "0";
  var oldNgayTN = (oldRow && oldRow[5]) ? formatDateDMY_(oldRow[5]) : "";
  var oldSt = oldRow ? normalizeStudentStatus_(oldRow[6]) : "";

  var sSdt = safeTrim_(newSdt);
  var sDm = safeTrim_(newDm);
  var sTn = safeTrim_(newTn) === "1" ? "1" : "0";
  var sNgayTN = newNgayTN ? formatDateDMY_(newNgayTN) : "";
  var sSt = (newStatus !== undefined) ? normalizeStudentStatus_(newStatus) : oldSt;

  var changes = [];
  if (oldSdt !== sSdt) {
    changes.push(oldSdt ? ("Sửa SĐT: " + oldSdt + " -> " + (sSdt || "trống")) : ("Cập nhật SĐT: " + sSdt));
  }
  if (oldDm !== sDm) {
    changes.push(oldDm ? ("Sửa Đầu mối: " + oldDm + " -> " + (sDm || "trống")) : ("Cập nhật Đầu mối: " + sDm));
  }
  if (oldTn !== sTn) {
    changes.push("Cập nhật TN: " + (sTn === "1" ? ("Đạt TN" + (sNgayTN ? " (" + sNgayTN + ")" : "")) : "Chưa TN"));
  } else if (sTn === "1" && sNgayTN && oldNgayTN !== sNgayTN) {
    changes.push("Cập nhật Ngày TN: " + sNgayTN);
  }
  if (newStatus !== undefined && oldSt !== sSt) {
    changes.push("Đổi trạng thái: " + formatStudentStatusLabel_(oldSt) + " -> " + formatStudentStatusLabel_(sSt));
  }
  return changes;
}

/** Lưu thông tin học viên (SDT, Đầu mối, Trang thái TN, Ghi chú) */
function saveStudentExtraInfo(maHV, sdt, dauMoi, isGraduated, ghiChu, authUser) {
  var userLog = authUser ? (getUserFullName_(authUser) + " (" + (authUser.username || "") + ")") : "Công khai";
  if (!authUser) {
    return { success: false, message: "Yêu cầu xác thực tài khoản." };
  }
  if (isViewOnlyUser_(authUser)) {
    return { success: false, message: "Tài khoản chỉ có quyền XEM, không có quyền chỉnh sửa dữ liệu." };
  }
  
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
    var ss = getSS_();
    var sh = ss.getSheetByName(CONFIG.EXTRA_INFO_SHEET_NAME);
    if (!sh) {
      sh = ss.insertSheet(CONFIG.EXTRA_INFO_SHEET_NAME);
      sh.appendRow(["Mã HV", "Số điện thoại", "Đầu mối", "Tình trạng TN", "Ghi chú", "Ngày TN"]);
      sh.getRange(1, 1, 1, 6).setBackground("#ffc107").setFontWeight("bold");
    }
    
    var data = sh.getDataRange().getValues();
    var rowIdx = -1;
    var oldRow = null;
    for (var i = 1; i < data.length; i++) {
      if (String(data[i][0]) == String(maHV)) {
        rowIdx = i + 1;
        oldRow = data[i];
        break;
      }
    }
    
    var statusVal = isGraduated ? "1" : "0";
    var oldNote = oldRow ? String(oldRow[4] || "") : "";
    var formattedNote = formatNoteWithUserHeader_(ghiChu, authUser, oldNote);
    var changes = buildExtraInfoChanges_(oldRow, sdt, dauMoi, statusVal, "");
    formattedNote = appendEditAuditNote_(formattedNote, changes, authUser);

    if (rowIdx > -1) {
      sh.getRange(rowIdx, 2, 1, 4).setNumberFormat("@").setValues([[sdt, dauMoi, statusVal, formattedNote]]);
      if (!isGraduated) {
        sh.getRange(rowIdx, 6).setNumberFormat("@").setValue("");
      }
    } else {
      sh.appendRow([maHV, sdt, dauMoi, statusVal, formattedNote, ""]);
      sh.getRange(sh.getLastRow(), 1, 1, 6).setNumberFormat("@");
    }
    invalidateAppDataCache_(maHV);
    addActivityLog(userLog, "UPDATE_STUDENT_EXTRA_INFO", "Cập nhật thông tin bổ sung & ghi chú học viên " + maHV);
    return { success: true, formattedNote: formattedNote };
  } catch (e) {
    addActivityLog(userLog, "UPDATE_STUDENT_EXTRA_INFO_ERROR", "Lỗi cập nhật thông tin bổ sung học viên " + maHV + ": " + e.toString());
    return { success: false, message: e.toString() };
  } finally {
    lock.releaseLock();
  }
}

/** Lưu toàn bộ thông tin học viên (bao gồm thông tin chính, ảnh đại diện và thông tin bổ sung) */
function saveStudentAllInfo(maHV, mainInfo, extraInfo, photoBase64, authUser) {
  var userLog = authUser ? (getUserFullName_(authUser) + " (" + (authUser.username || "") + ")") : "Công khai";
  if (!authUser) {
    return { success: false, message: "Yêu cầu xác thực tài khoản." };
  }
  if (isViewOnlyUser_(authUser)) {
    return { success: false, message: "Tài khoản chỉ có quyền XEM, không có quyền chỉnh sửa dữ liệu." };
  }
  
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(30000);
    var ss = getSS_();
    var newPhotoDriveId = "";
    
    // 1. Lưu ảnh mới lên Drive nếu có (chỉ maitruongan được phép)
    if (photoBase64) {
      if (!isMaiTruongAn_(authUser)) {
        return { success: false, message: "Chỉ tài khoản 'maitruongan' mới được quyền cập nhật ảnh học viên." };
      }
      var folder;
      try {
        folder = DriveApp.getFolderById(CONFIG.IMAGE_FOLDER_ID);
      } catch (err) {
        var rootFolder = DriveApp.getFolderById(CONFIG.ROOT_FOLDER_ID);
        var subFolders = rootFolder.getFoldersByName("ANH_HOC_VIEN");
        if (subFolders.hasNext()) {
          folder = subFolders.next();
        } else {
          folder = rootFolder.createFolder("ANH_HOC_VIEN");
          if (CONFIG.FORCE_PUBLIC_FILE) {
            folder.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
          }
        }
      }
      newPhotoDriveId = saveBase64ImageToDriveOptimized_(folder, maHV, photoBase64);
    }
    
    // Lưu bản ghi thông tin học viên để dùng cho đồng bộ Sát hạch nếu cần
    var studentMainRecord = null;

    // 2. Cập nhật bảng DATA_BC1 (nếu là maitruongan và có dữ liệu mainInfo)
    var shMain = ss.getSheetByName(CONFIG.SHEET_NAME);
    if (shMain && shMain.getLastRow() >= 2) {
      var mainData = shMain.getRange(2, 1, shMain.getLastRow() - 1, HEADERS.length).getDisplayValues();
      var mainRowIdx = -1;
      for (var i = 0; i < mainData.length; i++) {
        if (String(mainData[i][COL.MA_HV]).trim() == String(maHV).trim()) {
          mainRowIdx = i + 2;
          studentMainRecord = mainData[i];
          break;
        }
      }
      if (mainInfo) {
        if (!isMaiTruongAn_(authUser)) {
          return { success: false, message: "Chỉ tài khoản 'maitruongan' mới được quyền chỉnh sửa thông tin hồ sơ chính của học viên." };
        }
        if (mainRowIdx > -1) {
          var oldPhotoDriveId = String(studentMainRecord[COL.DRIVE_IMAGE_ID] || "");
          shMain.getRange(mainRowIdx, COL.HO_TEN + 1).setValue(mainInfo.hoTen).setNumberFormat("@");
          shMain.getRange(mainRowIdx, COL.GIOI_TINH + 1).setValue(mainInfo.gioiTinh).setNumberFormat("@");
          shMain.getRange(mainRowIdx, COL.NGAY_SINH + 1).setValue(mainInfo.ngaySinh).setNumberFormat("@");
          shMain.getRange(mainRowIdx, COL.SO_CMT + 1).setValue(mainInfo.cccd).setNumberFormat("@");
          shMain.getRange(mainRowIdx, COL.NGAY_CAP_CMT + 1).setValue(mainInfo.ngayCapCccd).setNumberFormat("@");
          shMain.getRange(mainRowIdx, COL.NOI_CT_MA_DVHC + 1).setValue(mainInfo.noiCuTru).setNumberFormat("@");
          shMain.getRange(mainRowIdx, COL.SO_GPLX + 1).setValue(mainInfo.soGplx).setNumberFormat("@");
          shMain.getRange(mainRowIdx, COL.HANG_GPLX + 1).setValue(mainInfo.hangGplx).setNumberFormat("@");
          shMain.getRange(mainRowIdx, COL.NOI_CAP + 1).setValue(mainInfo.noiCap).setNumberFormat("@");
          shMain.getRange(mainRowIdx, COL.NGAY_CAP + 1).setValue(mainInfo.ngayCapGplx).setNumberFormat("@");
          if (mainInfo.soHoSo !== undefined) {
            shMain.getRange(mainRowIdx, COL.SO_HO_SO + 1).setValue(mainInfo.soHoSo).setNumberFormat("@");
          }
          if (newPhotoDriveId) {
            shMain.getRange(mainRowIdx, COL.DRIVE_IMAGE_ID + 1).setValue(newPhotoDriveId).setNumberFormat("@");
            if (oldPhotoDriveId && oldPhotoDriveId !== newPhotoDriveId && oldPhotoDriveId.length > 5) {
              try { DriveApp.getFileById(oldPhotoDriveId).setTrashed(true); } catch (errTrash) {}
            }
          }
          // Cập nhật bản copy cục bộ sau khi sửa mainInfo
          studentMainRecord[COL.HO_TEN] = mainInfo.hoTen;
          studentMainRecord[COL.NGAY_SINH] = mainInfo.ngaySinh;
          studentMainRecord[COL.SO_CMT] = mainInfo.cccd;
          studentMainRecord[COL.NOI_CT_MA_DVHC] = mainInfo.noiCuTru;
          studentMainRecord[COL.SO_GPLX] = mainInfo.soGplx;
        }
      }
    }
    
    // 3. Cập nhật bảng SDT_DM (Extra Info, Tình trạng TN, Ngày TN & Ghi chú)
    var formattedNote = "";
    var savedNgayTN = "";
    if (extraInfo) {
      var shExtra = ss.getSheetByName(CONFIG.EXTRA_INFO_SHEET_NAME);
      if (!shExtra) {
        shExtra = ss.insertSheet(CONFIG.EXTRA_INFO_SHEET_NAME);
        shExtra.appendRow(["Mã HV", "Số điện thoại", "Đầu mối", "Tình trạng TN", "Ghi chú", "Ngày TN", "Trạng thái"]);
        shExtra.getRange(1, 1, 1, 7).setBackground("#ffc107").setFontWeight("bold");
      } else if (shExtra.getLastColumn() < 7) {
        shExtra.getRange(1, 7).setValue("Trạng thái").setBackground("#ffc107").setFontWeight("bold");
      }
      
      var extraData = shExtra.getDataRange().getValues();
      var extraRowIdx = -1;
      var oldExtraRow = null;
      for (var j = 1; j < extraData.length; j++) {
        if (String(extraData[j][0]) == String(maHV)) {
          extraRowIdx = j + 1;
          oldExtraRow = extraData[j];
          break;
        }
      }
      
      var unameEdit = String(authUser.username || "").toLowerCase().trim();
      var canEditGradStatus = (unameEdit === "maitruongan" || unameEdit === "thaonguyen");
      var oldStatusVal = oldExtraRow ? String(oldExtraRow[3] || "0") : "0";
      var oldNgayTNVal = (oldExtraRow && oldExtraRow[5]) ? formatDateDMY_(oldExtraRow[5]) : "";
      var oldStuStatus = oldExtraRow ? normalizeStudentStatus_(oldExtraRow[6]) : "";
      var newStuStatus = (extraInfo.status !== undefined) ? normalizeStudentStatus_(extraInfo.status) : oldStuStatus;
      var statusVal = canEditGradStatus ? (extraInfo.isGraduated ? "1" : "0") : oldStatusVal;

      if (statusVal !== "1") {
        savedNgayTN = "";
      } else if (isMaiTruongAn_(authUser) && extraInfo.ngayTN !== undefined) {
        var rawNgayTN = safeTrim_(extraInfo.ngayTN);
        savedNgayTN = rawNgayTN ? (formatDateDMY_(rawNgayTN) || rawNgayTN) : "";
      } else {
        savedNgayTN = oldNgayTNVal;
      }

      var oldNote = oldExtraRow ? String(oldExtraRow[4] || "") : "";
      formattedNote = formatNoteWithUserHeader_(extraInfo.ghiChu, authUser, oldNote);
      var changes = buildExtraInfoChanges_(oldExtraRow, extraInfo.sdt, extraInfo.dauMoi, statusVal, savedNgayTN, newStuStatus);
      formattedNote = appendEditAuditNote_(formattedNote, changes, authUser);

      if (extraRowIdx > -1) {
        shExtra.getRange(extraRowIdx, 2, 1, 4).setNumberFormat("@").setValues([[extraInfo.sdt, extraInfo.dauMoi, statusVal, formattedNote]]);
        if (statusVal !== "1") {
          shExtra.getRange(extraRowIdx, 6).setNumberFormat("@").setValue("");
        } else if (isMaiTruongAn_(authUser) && extraInfo.ngayTN !== undefined) {
          shExtra.getRange(extraRowIdx, 6).setNumberFormat("@").setValue(savedNgayTN);
        }
        shExtra.getRange(extraRowIdx, 7).setNumberFormat("@").setValue(newStuStatus);
      } else {
        shExtra.appendRow([maHV, extraInfo.sdt, extraInfo.dauMoi, statusVal, formattedNote, savedNgayTN, newStuStatus]);
        shExtra.getRange(shExtra.getLastRow(), 1, 1, 7).setNumberFormat("@");
      }
    }

    // 4. Cập nhật Tình trạng & Ngày Sát Hạch trong DATA_BC2 (CHỈ TÀI KHOẢN maitruongan)
    var satHachUpdated = null;
    if (extraInfo && extraInfo.satHachUpdate && extraInfo.satHachUpdate.changed) {
      if (!isMaiTruongAn_(authUser)) {
        return { success: false, message: "Chỉ tài khoản 'maitruongan' mới được quyền chỉnh sửa tình trạng & ngày sát hạch." };
      }

      var shUp = extraInfo.satHachUpdate;
      var targetPassed = Boolean(shUp.isPassed);
      var rawNgaySH = safeTrim_(shUp.ngaySH);
      var formattedNgaySH = rawNgaySH ? (formatDateDMY_(rawNgaySH) || rawNgaySH) : "";

      var stCccd = safeTrim_((mainInfo && mainInfo.cccd) || (studentMainRecord && studentMainRecord[COL.SO_CMT]) || shUp.cccd || "");
      var stCccdNorm = (/^\d+$/.test(stCccd) && stCccd.length < 12) ? ("000000000000" + stCccd).slice(-12) : stCccd;
      var stName = safeTrim_((mainInfo && mainInfo.hoTen) || (studentMainRecord && studentMainRecord[COL.HO_TEN]) || "");
      var stNameNorm = normalizeTextForSearch_(stName);
      var stDob = safeTrim_((mainInfo && mainInfo.ngaySinh) || (studentMainRecord && studentMainRecord[COL.NGAY_SINH]) || "");
      var stMaKhoa = safeTrim_((studentMainRecord && studentMainRecord[COL.MA_KHOA]) || shUp.maKhoa || "");
      var stMaHang = safeTrim_((studentMainRecord && studentMainRecord[COL.MA_HANG]) || "");
      var stNoiCuTru = safeTrim_((mainInfo && mainInfo.noiCuTru) || (studentMainRecord && studentMainRecord[COL.NOI_CT_MA_DVHC]) || "");
      var stSoGplx = safeTrim_((mainInfo && mainInfo.soGplx) || (studentMainRecord && studentMainRecord[COL.SO_GPLX]) || "");

      var shBC2 = ensureExaminationSheet_(ss);
      var bc2LastRow = shBC2.getLastRow();
      var matchedIndices = [];
      var bc2Values = [];
      if (bc2LastRow >= 2) {
        bc2Values = shBC2.getRange(2, 1, bc2LastRow - 1, SH_HEADERS.length).getDisplayValues();
        for (var k = 0; k < bc2Values.length; k++) {
          var rowCccd = safeTrim_(bc2Values[k][SH_COL.CCCD]);
          var rowCccdNorm = (/^\d+$/.test(rowCccd) && rowCccd.length < 12) ? ("000000000000" + rowCccd).slice(-12) : rowCccd;
          var isCccdMatch = (stCccd && (rowCccd === stCccd || (stCccdNorm && rowCccdNorm === stCccdNorm)));
          var isNameDobMatch = (!stCccd && stNameNorm && stDob &&
            normalizeTextForSearch_(bc2Values[k][SH_COL.HO_TEN]) === stNameNorm &&
            safeTrim_(bc2Values[k][SH_COL.NGAY_SINH]) === stDob);
          if (isCccdMatch || isNameDobMatch) {
            matchedIndices.push(k);
          }
        }
      }

      var targetKetQua = targetPassed ? "Đạt" : "Chưa đạt";
      var latestIdx = -1;
      if (matchedIndices.length > 0) {
        // Nếu đang cập nhật Đạt -> ưu tiên chỉnh sửa chính dòng đã Đạt (nếu có), tránh bỏ sót dòng Đạt cũ
        var bestTs = -1;
        var bestIsDat = false;
        for (var m = 0; m < matchedIndices.length; m++) {
          var idxK = matchedIndices[m];
          var kqLowM = safeTrim_(bc2Values[idxK][SH_COL.KET_QUA]).normalize("NFC").toLowerCase();
          var isDatM = kqLowM === "đạt" || kqLowM === "dat" || kqLowM.indexOf("đạt") === 0;
          var ts = parseDateTimeToMs_(bc2Values[idxK][SH_COL.NGAY_SAT_HACH]) || 0;
          if (targetPassed) {
            if ((isDatM && !bestIsDat) || (isDatM === bestIsDat && ts >= bestTs)) {
              bestIsDat = isDatM;
              bestTs = ts;
              latestIdx = idxK;
            }
          } else if (ts >= bestTs) {
            bestTs = ts;
            latestIdx = idxK;
          }
        }
      }

      var updatedRowArr = null;
      if (latestIdx > -1) {
        var sheetRowNum = latestIdx + 2;
        if (targetPassed) {
          shBC2.getRange(sheetRowNum, SH_COL.KET_QUA + 1).setNumberFormat("@").setValue("Đạt");
          bc2Values[latestIdx][SH_COL.KET_QUA] = "Đạt";
          if (shUp.ngaySH !== undefined) {
            shBC2.getRange(sheetRowNum, SH_COL.NGAY_SAT_HACH + 1).setNumberFormat("@").setValue(formattedNgaySH);
            bc2Values[latestIdx][SH_COL.NGAY_SAT_HACH] = formattedNgaySH;
          }
        } else {
          // Nếu chuyển về Chưa đạt -> gỡ "Đạt" trên mọi dòng của học viên để đồng bộ trạng thái
          for (var uIdx = 0; uIdx < matchedIndices.length; uIdx++) {
            var rK = matchedIndices[uIdx];
            var curKqLow = safeTrim_(bc2Values[rK][SH_COL.KET_QUA]).toLowerCase();
            if (curKqLow === "đạt" || curKqLow === "dat" || curKqLow.indexOf("đạt") === 0) {
              shBC2.getRange(rK + 2, SH_COL.KET_QUA + 1).setNumberFormat("@").setValue("Chưa đạt");
              bc2Values[rK][SH_COL.KET_QUA] = "Chưa đạt";
            }
          }
          if (shUp.ngaySH !== undefined) {
            shBC2.getRange(sheetRowNum, SH_COL.NGAY_SAT_HACH + 1).setNumberFormat("@").setValue(formattedNgaySH);
            bc2Values[latestIdx][SH_COL.NGAY_SAT_HACH] = formattedNgaySH;
          }
        }
        updatedRowArr = bc2Values[latestIdx];
      } else if (targetPassed || formattedNgaySH) {
        // Học viên chưa có dòng nào trong DATA_BC2 -> Tạo mới 1 dòng chuẩn SH_HEADERS
        var nextStt = bc2LastRow >= 2 ? bc2LastRow : 1;
        var nowImportStr = Utilities.formatDate(new Date(), TZ, "dd/MM/yyyy HH:mm");
        var newShRow = [
          String(nextStt),
          stName,
          stDob,
          stCccd,
          stNoiCuTru,
          "",
          stSoGplx,
          "",
          "",
          stMaKhoa,
          stMaHang,
          formattedNgaySH,
          nowImportStr,
          targetKetQua,
          ""
        ];
        shBC2.appendRow(newShRow);
        shBC2.getRange(shBC2.getLastRow(), 1, 1, SH_HEADERS.length).setNumberFormat("@");
        updatedRowArr = newShRow;
      }

      satHachUpdated = {
        isPassed: targetPassed,
        ketQua: targetKetQua,
        ngaySH: formattedNgaySH,
        cccd: stCccd,
        row: updatedRowArr
      };
      addActivityLog(
        userLog,
        "UPDATE_STUDENT_SAT_HACH",
        "Cập nhật sát hạch HV " + maHV + " (" + stCccd + "): " + targetKetQua + (formattedNgaySH ? (" - Ngày SH: " + formattedNgaySH) : "")
      );
    }
    
    invalidateAppDataCache_(maHV);
    addActivityLog(userLog, "UPDATE_STUDENT_ALL_INFO", "Cập nhật hồ sơ & thông tin bổ sung học viên " + maHV);
    return {
      success: true,
      newPhotoDriveId: newPhotoDriveId,
      formattedNote: formattedNote,
      savedNgayTN: savedNgayTN,
      satHachUpdated: satHachUpdated
    };
  } catch (e) {
    addActivityLog(userLog, "UPDATE_STUDENT_ALL_INFO_ERROR", "Lỗi cập nhật học viên " + maHV + ": " + e.toString());
    return { success: false, message: e.toString() };
  } finally {
    lock.releaseLock();
  }
}

/** Cập nhật chỉ ảnh cho học viên (Nền trắng) */
function saveStudentPhotoOnly(maHV, photoBase64, authUser) {
  var userLog = authUser ? (authUser.username || authUser.user) : "Công khai";
  if (!authUser) {
    return { success: false, message: "Yêu cầu xác thực tài khoản." };
  }
  if (isViewOnlyUser_(authUser)) {
    return { success: false, message: "Tài khoản chỉ có quyền XEM, không có quyền chỉnh sửa dữ liệu." };
  }
  if (authUser.username !== "maitruongan") {
    return { success: false, message: "Chỉ tài khoản 'maitruongan' mới được quyền cập nhật ảnh học viên." };
  }
  
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(30000);
    var ss = getSS_();
    
    // Tìm thư mục lưu ảnh
    var folder;
    try {
      folder = DriveApp.getFolderById(CONFIG.IMAGE_FOLDER_ID);
    } catch (err) {
      var rootFolder = DriveApp.getFolderById(CONFIG.ROOT_FOLDER_ID);
      var subFolders = rootFolder.getFoldersByName("ANH_HOC_VIEN");
      if (subFolders.hasNext()) {
        folder = subFolders.next();
      } else {
        folder = rootFolder.createFolder("ANH_HOC_VIEN");
        if (CONFIG.FORCE_PUBLIC_FILE) {
          folder.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
        }
      }
    }
    
    // Lưu ảnh mới lên Drive
    var newPhotoDriveId = saveBase64ImageToDriveOptimized_(folder, maHV, photoBase64);
    if (!newPhotoDriveId) {
      return { success: false, message: "Không thể lưu ảnh lên Drive." };
    }
    
    // Cập nhật Drive ID vào bảng DATA_BC1
    var shMain = ss.getSheetByName(CONFIG.SHEET_NAME);
    if (shMain) {
      var lastRow = shMain.getLastRow();
      if (lastRow >= 2) {
        var mainData = shMain.getRange(2, 1, lastRow - 1, HEADERS.length).getValues();
        var mainRowIdx = -1;
        for (var i = 0; i < mainData.length; i++) {
          if (String(mainData[i][COL.MA_HV]) == String(maHV)) {
            mainRowIdx = i + 2;
            break;
          }
        }
        if (mainRowIdx > -1) {
          var oldPhotoDriveId = String(mainData[mainRowIdx - 2][COL.DRIVE_IMAGE_ID] || "");
          shMain.getRange(mainRowIdx, COL.DRIVE_IMAGE_ID + 1).setValue(newPhotoDriveId).setNumberFormat("@");
          
          // Xóa ảnh cũ trên Drive nếu có
          if (oldPhotoDriveId && oldPhotoDriveId !== newPhotoDriveId && oldPhotoDriveId.length > 5) {
            try { DriveApp.getFileById(oldPhotoDriveId).setTrashed(true); } catch (errTrash) {}
          }
          
          invalidateAppDataCache_(maHV);
          addActivityLog(userLog, "UPDATE_STUDENT_PHOTO", "Cập nhật ảnh cho học viên " + maHV);
          return { success: true, newPhotoDriveId: newPhotoDriveId };
        } else {
          return { success: false, message: "Không tìm thấy học viên với mã " + maHV };
        }
      }
    }
    return { success: false, message: "Không tìm thấy bảng dữ liệu học viên." };
  } catch (e) {
    addActivityLog(userLog, "UPDATE_STUDENT_PHOTO_ERROR", "Lỗi cập nhật ảnh học viên " + maHV + ": " + e.toString());
    return { success: false, message: e.toString() };
  } finally {
    lock.releaseLock();
  }
}

/** Cập nhật hàng loạt thông tin học viên theo khóa */
function saveBatchExtraInfo(updates, authUser) {
  var userLog = authUser ? (getUserFullName_(authUser) + " (" + (authUser.username || "") + ")") : "Công khai";
  if (!authUser) {
    return { success: false, message: "Yêu cầu xác thực tài khoản." };
  }
  if (isViewOnlyUser_(authUser)) {
    return { success: false, message: "Tài khoản chỉ có quyền XEM, không có quyền chỉnh sửa dữ liệu." };
  }
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(30000);
    var ss = getSS_();
    var sh = ss.getSheetByName(CONFIG.EXTRA_INFO_SHEET_NAME);
    if (!sh) {
      sh = ss.insertSheet(CONFIG.EXTRA_INFO_SHEET_NAME);
      sh.appendRow(["Mã HV", "Số điện thoại", "Đầu mối", "Tình trạng TN", "Ghi chú", "Ngày TN", "Trạng thái"]);
      sh.getRange(1, 1, 1, 7).setBackground("#ffc107").setFontWeight("bold");
    }

    var data = sh.getDataRange().getValues();
    var header = data[0] || [];
    var currentRows = data.slice(1).map(function(r) {
      return [
        String(r[0] || ""),
        String(r[1] || ""),
        String(r[2] || ""),
        String(r[3] || "0"),
        String(r[4] || ""),
        r[5] ? formatDateDMY_(r[5]) : "",
        normalizeStudentStatus_(r[6])
      ];
    });
    
    // Đảm bảo header có đủ 7 cột (thêm cột Trạng thái)
    if (header.length < 7) {
      sh.getRange(1, 1, 1, 7).setValues([["Mã HV", "Số điện thoại", "Đầu mối", "Tình trạng TN", "Ghi chú", "Ngày TN", "Trạng thái"]]).setBackground("#ffc107").setFontWeight("bold");
    }

    var maHvMap = {};
    currentRows.forEach(function(r, i) {
      maHvMap[String(r[0])] = i;
    });

    var newRows = [];
    updates.forEach(function(item) {
      var id = String(item.maHV);
      var oldRow = maHvMap.hasOwnProperty(id) ? currentRows[maHvMap[id]] : null;
      var oldNote = oldRow ? String(oldRow[4] || "") : "";
      var existingNgayTN = oldRow ? oldRow[5] : "";
      var existingStatus = oldRow ? normalizeStudentStatus_(oldRow[6]) : "";
      var finalNgayTN = (String(item.tn) === "1") ? (item.ngayTN ? formatDateDMY_(item.ngayTN) : existingNgayTN) : "";
      var finalStatus = (item.status !== undefined) ? normalizeStudentStatus_(item.status) : existingStatus;

      // ✅ FIX DÍNH LOG KHI CẬP NHẬT HÀNG LOẠT:
      // Nếu UI gửi cleanNote (ghi chú thực tế, đã tách khỏi log hệ thống) -> chỉ ghép thêm phần ghi chú mới vào oldNote
      // mà không làm mất/dính các dòng log [Người nhập - thời gian] cũ!
      var formattedNote;
      if (item.cleanNote !== undefined) {
        var prevClean = cleanNoteForPublic_(oldNote);
        var nextClean = safeTrim_(item.cleanNote);
        if (nextClean !== prevClean) {
          if (nextClean) {
            var newTagLine = formatNoteWithUserHeader_(nextClean, authUser, "");
            formattedNote = oldNote ? (oldNote + "\n" + newTagLine) : newTagLine;
          } else {
            formattedNote = oldNote;
          }
        } else {
          formattedNote = oldNote;
        }
      } else {
        formattedNote = formatNoteWithUserHeader_(item.note, authUser, oldNote);
      }

      var changes = buildExtraInfoChanges_(oldRow, item.sdt, item.dm, item.tn, finalNgayTN, finalStatus);
      formattedNote = appendEditAuditNote_(formattedNote, changes, authUser);

      var row = [id, item.sdt, item.dm, item.tn, formattedNote, finalNgayTN, finalStatus];
      
      if (maHvMap.hasOwnProperty(id)) {
        currentRows[maHvMap[id]] = row;
      } else {
        newRows.push(row);
      }
    });

    // Lưu lại rows đã sửa
    if (currentRows.length > 0) {
      sh.getRange(2, 1, currentRows.length, 7).setNumberFormat("@").setValues(currentRows);
    }
    
    // Append rows mới nếu có
    if (newRows.length > 0) {
      sh.getRange(sh.getLastRow() + 1, 1, newRows.length, 7).setNumberFormat("@").setValues(newRows);
    }

    invalidateAppDataCache_();
    addActivityLog(userLog, "BATCH_UPDATE_SUCCESS", "Đã cập nhật hàng loạt " + updates.length + " học viên.");
    return { success: true };
  } catch (e) {
    addActivityLog(userLog, "BATCH_UPDATE_ERROR", e.toString());
    return { success: false, message: e.toString() };
  } finally {
    lock.releaseLock();
  }
}

/** Lưu ngày tốt nghiệp của khóa học hoặc từ danh sách file Excel (nhiều khóa) */
function saveCourseGradFull(maKhoa, dateStr, studentStatusList, authUser, courseCodesToUpdate) {
  if (!authUser) return { success: false, message: "Yêu cầu xác thực." };
  if (isViewOnlyUser_(authUser)) return { success: false, message: "Tài khoản chỉ có quyền XEM, không có quyền chỉnh sửa dữ liệu." };
  var userLog = getUserFullName_(authUser) + " (" + (authUser.username || "") + ")";
  var lock = LockService.getScriptLock();
  try {
    var logDesc = (courseCodesToUpdate && courseCodesToUpdate.length)
      ? ("Cập nhật tốt nghiệp từ Excel (" + studentStatusList.length + " HV, các khóa: " + courseCodesToUpdate.join(", ") + ")")
      : ("Cập nhật tốt nghiệp khóa " + (maKhoa || "Excel") + " (" + studentStatusList.length + " HV)");
    addActivityLog(userLog, "COURSE_GRADUATION", logDesc);
    lock.waitLock(30000);
    var ss = getSS_();
    var d = parseAnyDate_(dateStr);
    var formattedDate = formatDateDMY_(d || dateStr);
    
    // 1. Lưu ngày tốt nghiệp khóa vào COURSE_GRAD
    var targetCourses = [];
    if (Array.isArray(courseCodesToUpdate) && courseCodesToUpdate.length > 0) {
      targetCourses = courseCodesToUpdate.filter(function(c) { return c && String(c).trim() && String(c).trim() !== "EXCEL_BATCH"; });
    } else if (maKhoa && String(maKhoa).trim() && String(maKhoa).trim() !== "EXCEL_BATCH") {
      targetCourses = [String(maKhoa).trim()];
    }

    if (targetCourses.length > 0) {
      var shGrad = ss.getSheetByName(CONFIG.COURSE_GRAD_SHEET_NAME);
      if (!shGrad) {
        shGrad = ss.insertSheet(CONFIG.COURSE_GRAD_SHEET_NAME);
        shGrad.appendRow(["Mã Khóa", "Ngày tốt nghiệp"]);
        shGrad.getRange(1, 1, 1, 2).setBackground("#198754").setFontColor("#fff").setFontWeight("bold");
      }
      var gradData = shGrad.getDataRange().getValues();
      var gradMap = {};
      for (var i = 1; i < gradData.length; i++) {
        var ck = String(gradData[i][0] || "").trim();
        if (ck) gradMap[ck] = i + 1;
      }
      targetCourses.forEach(function(ck) {
        var cleanCk = String(ck).trim();
        if (!cleanCk) return;
        var gRow = gradMap[cleanCk];
        if (gRow) {
          shGrad.getRange(gRow, 2).setValue(d).setNumberFormat("dd/mm/yyyy");
        } else {
          shGrad.appendRow([cleanCk, d]);
          var newLast = shGrad.getLastRow();
          shGrad.getRange(newLast, 2).setNumberFormat("dd/mm/yyyy");
          gradMap[cleanCk] = newLast;
        }
      });
    }

    // 2. Cập nhật trạng thái và ngày tốt nghiệp từng học viên trong SDT_DM (batch)
    var shSdt = ss.getSheetByName(CONFIG.EXTRA_INFO_SHEET_NAME);
    if (!shSdt) {
      shSdt = ss.insertSheet(CONFIG.EXTRA_INFO_SHEET_NAME);
      shSdt.appendRow(["Mã HV", "Số điện thoại", "Đầu mối", "Tình trạng TN", "Ghi chú", "Ngày TN"]);
      shSdt.getRange(1, 1, 1, 6).setBackground("#ffc107").setFontWeight("bold");
    }
    
    var sdtData = shSdt.getDataRange().getValues();
    var headerSdt = sdtData[0] || [];
    if (headerSdt.length < 6) {
      shSdt.getRange(1, 1, 1, 6).setValues([["Mã HV", "Số điện thoại", "Đầu mối", "Tình trạng TN", "Ghi chú", "Ngày TN"]]).setBackground("#ffc107").setFontWeight("bold");
    }

    var currentRows = sdtData.slice(1).map(function(r) {
      return [
        String(r[0] || ""),
        String(r[1] || ""),
        String(r[2] || ""),
        String(r[3] || "0"),
        String(r[4] || ""),
        r[5] ? formatDateDMY_(r[5]) : ""
      ];
    });

    var hvMap = {}; // maHV (upper) -> index in currentRows
    for (var j = 0; j < currentRows.length; j++) {
      var key = String(currentRows[j][0] || "").trim().toUpperCase();
      if (key) hvMap[key] = j;
    }

    var newRows = [];
    var newHvMap = {}; // maHV (upper) -> index in newRows

    (studentStatusList || []).forEach(function(item) {
      var rawId = String(item.maHV || "").trim();
      if (!rawId) return;
      var key = rawId.toUpperCase();
      var stt = item.isTN ? "1" : "0";
      var studentNgayTN = item.isTN ? formattedDate : "";

      if (hvMap.hasOwnProperty(key)) {
        var idx = hvMap[key];
        var oldRow = currentRows[idx];
        var changes = buildExtraInfoChanges_(oldRow, oldRow[1], oldRow[2], stt, studentNgayTN);
        currentRows[idx][3] = stt;
        currentRows[idx][4] = appendEditAuditNote_(oldRow[4], changes, authUser);
        currentRows[idx][5] = studentNgayTN;
      } else if (newHvMap.hasOwnProperty(key)) {
        var nIdx = newHvMap[key];
        var oldNewRow = newRows[nIdx];
        var changesNew = buildExtraInfoChanges_(oldNewRow, oldNewRow[1], oldNewRow[2], stt, studentNgayTN);
        newRows[nIdx][3] = stt;
        newRows[nIdx][4] = appendEditAuditNote_(oldNewRow[4], changesNew, authUser);
        newRows[nIdx][5] = studentNgayTN;
      } else {
        var initChanges = (stt === "1") ? ["Cập nhật TN: Đạt TN" + (studentNgayTN ? " (" + studentNgayTN + ")" : "")] : [];
        var initNote = appendEditAuditNote_("", initChanges, authUser);
        newHvMap[key] = newRows.length;
        newRows.push([rawId, "", "", stt, initNote, studentNgayTN]);
      }
    });

    if (currentRows.length > 0) {
      shSdt.getRange(2, 1, currentRows.length, 6).setNumberFormat("@").setValues(currentRows);
    }
    if (newRows.length > 0) {
      shSdt.getRange(shSdt.getLastRow() + 1, 1, newRows.length, 6).setNumberFormat("@").setValues(newRows);
    }

    invalidateAppDataCache_();
    return { success: true, formattedDate: formattedDate, updatedCourses: targetCourses };
  } catch (e) {
    addActivityLog(userLog, "COURSE_GRADUATION_ERROR", "Lỗi cập nhật tốt nghiệp: " + e.toString());
    return { success: false, message: e.toString() };
  } finally {
    lock.releaseLock();
  }
}

/** Lưu thông tin tài chính kế toán */
function saveAccountingInfo(maHV, data, authUser) {
  if (!authUser) return { success: false, message: "Yêu cầu xác thực tài khoản." };
  var uname = String(authUser.username || "").toLowerCase().trim();
  if (uname !== "hathanh" && !isMaiTruongAn_(authUser)) {
    return { success: false, message: "Chỉ tài khoản 'hathanh' hoặc 'maitruongan' mới có quyền Kế toán." };
  }
  var userLog = getUserFullName_(authUser) + " (" + uname + ")";
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
    var ss = getSS_();
    var sh = ss.getSheetByName(CONFIG.ACCOUNTING_SHEET_NAME);
    if (!sh) {
      sh = ss.insertSheet(CONFIG.ACCOUNTING_SHEET_NAME);
      sh.appendRow(["Mã HV", "HP Lần 1", "HP Lần 2", "Lệ phí sát hạch", "Thi LT", "Thi MP", "Thi Hình", "Thi Đường"]);
      sh.getRange(1, 1, 1, 8).setBackground("#6610f2").setFontColor("#fff").setFontWeight("bold");
    }
    
    var values = sh.getDataRange().getValues();
    var rowIdx = -1;
    var oldAccRow = null;
    for (var i = 1; i < values.length; i++) {
      if (String(values[i][0]) == String(maHV)) {
        rowIdx = i + 1;
        oldAccRow = values[i];
        break;
      }
    }
    
    var rowData = [
      maHV, data.hp1 || "", data.hp2 || "", data.lpsh || "", data.lt || "", data.mp || "", data.h || "", data.d || ""
    ];
    
    if (rowIdx > -1) {
      sh.getRange(rowIdx, 1, 1, 8).setValues([rowData]);
    } else {
      sh.appendRow(rowData);
    }
    sh.getRange(sh.getLastRow(), 1, 1, 8).setNumberFormat("@");

    // Ghi chú lại lịch sử sửa chữa Kế toán theo Full Name + Thời gian (trừ user = maitruongan)
    var updatedNote = undefined;
    if (!isMaiTruongAn_(authUser)) {
      var accLabels = ["HP Lần 1", "HP Lần 2", "Lệ phí SH", "Thi LT", "Thi MP", "Thi Hình", "Thi Đường"];
      var accKeys = ["hp1", "hp2", "lpsh", "lt", "mp", "h", "d"];
      var accChanges = [];
      for (var k = 0; k < accKeys.length; k++) {
        var oldVal = oldAccRow ? safeTrim_(oldAccRow[k + 1]) : "";
        var newVal = safeTrim_(data[accKeys[k]]);
        if (oldVal !== newVal) {
          accChanges.push(accLabels[k] + ": " + (oldVal ? (oldVal + " -> " + (newVal || "xóa")) : newVal));
        }
      }
      if (accChanges.length > 0) {
        var shExtra = ss.getSheetByName(CONFIG.EXTRA_INFO_SHEET_NAME);
        if (!shExtra) {
          shExtra = ss.insertSheet(CONFIG.EXTRA_INFO_SHEET_NAME);
          shExtra.appendRow(["Mã HV", "Số điện thoại", "Đầu mối", "Tình trạng TN", "Ghi chú", "Ngày TN"]);
          shExtra.getRange(1, 1, 1, 6).setBackground("#ffc107").setFontWeight("bold");
        }
        var extraVals = shExtra.getDataRange().getValues();
        var exRowIdx = -1;
        var oldNote = "";
        for (var j = 1; j < extraVals.length; j++) {
          if (String(extraVals[j][0]) == String(maHV)) {
            exRowIdx = j + 1;
            oldNote = String(extraVals[j][4] || "");
            break;
          }
        }
        updatedNote = appendEditAuditNote_(oldNote, ["Kế toán (" + accChanges.join(", ") + ")"], authUser);
        if (exRowIdx > -1) {
          shExtra.getRange(exRowIdx, 5).setNumberFormat("@").setValue(updatedNote);
        } else {
          shExtra.appendRow([maHV, "", "", "0", updatedNote, ""]);
          shExtra.getRange(shExtra.getLastRow(), 1, 1, 6).setNumberFormat("@");
        }
      }
    }

    invalidateAppDataCache_(maHV);
    addActivityLog(userLog, "UPDATE_ACCOUNTING", "Cập nhật tài chính kế toán học viên " + maHV);
    return { success: true, formattedNote: updatedNote };
  } catch (e) {
    return { success: false, message: e.toString() };
  } finally {
    lock.releaseLock();
  }
}

/** 
 * API lấy thông tin đầy đủ của 1 học viên để hiển thị trang Profile (tối ưu TextFinder + CacheService)
 */
function getStudentProfile(maHV) {
  try {
    var cleanMaHV = safeTrim_(String(maHV || ""));
    if (!cleanMaHV) return { success: false, message: "Thiếu mã học viên" };

    var cache = CacheService.getScriptCache();
    var profCacheKey = "PROF_" + cleanMaHV;
    try {
      var cachedProf = cache.get(profCacheKey);
      if (cachedProf) return JSON.parse(cachedProf);
    } catch (ePc) {}

    var ss = getSS_();
    var sh = ss.getSheetByName(CONFIG.SHEET_NAME);
    if (!sh) return { success: false, message: "Không tìm thấy sheet dữ liệu" };

    var lastRow = sh.getLastRow();
    if (lastRow < 2) return { success: false, message: "Không tìm thấy học viên: " + cleanMaHV };

    // ✅ OPTIMIZE: Tìm đúng 1 dòng bằng TextFinder thay vì tải toàn bộ hàng nghìn dòng DATA_BC1
    var studentRow = null;
    var foundRowIdx = -1;
    var idColRange = sh.getRange(2, COL.MA_HV + 1, lastRow - 1, 1);
    var foundCell = idColRange.createTextFinder(cleanMaHV).matchEntireCell(true).findNext();
    if (foundCell) {
      foundRowIdx = foundCell.getRow();
      studentRow = sh.getRange(foundRowIdx, 1, 1, HEADERS.length).getDisplayValues()[0];
      var rawDvhcVal = sh.getRange(foundRowIdx, COL.NOI_CT_MA_DVHC + 1).getValue();
      if (rawDvhcVal !== null && rawDvhcVal !== undefined && rawDvhcVal !== "") {
        studentRow[COL.NOI_CT_MA_DVHC] = String(rawDvhcVal);
      }
    }

    if (!studentRow) return { success: false, message: "Không tìm thấy học viên: " + cleanMaHV };

    // ✅ OPTIMIZE: Chỉ tìm đúng 1 dòng trong SDT_DM (tối đa 7 cột, có Trạng thái)
    var sdtDm = { sdt: "", dm: "", tn: "0", note: "", ngayTN: "", status: "" };
    var shSdt = ss.getSheetByName(CONFIG.EXTRA_INFO_SHEET_NAME);
    if (shSdt && shSdt.getLastRow() >= 2) {
      var sdtCell = shSdt.getRange(2, 1, shSdt.getLastRow() - 1, 1)
        .createTextFinder(cleanMaHV).matchEntireCell(true).findNext();
      if (sdtCell) {
        var ncSdt = Math.min(7, Math.max(1, shSdt.getLastColumn()));
        var exRow = shSdt.getRange(sdtCell.getRow(), 1, 1, ncSdt).getValues()[0];
        sdtDm = {
          sdt: String(exRow[1] || ""),
          dm: String(exRow[2] || ""),
          tn: String(exRow[3] || "0"),
          note: String(exRow[4] || ""),
          ngayTN: exRow[5] ? formatDateDMY_(exRow[5]) : "",
          status: normalizeStudentStatus_(exRow[6])
        };
      }
    }

    var maKhoa = safeTrim_(String(studentRow[COL.MA_KHOA] || ""));
    var ngayTnKhoa = sdtDm.ngayTN || "";
    if (!ngayTnKhoa && maKhoa) {
      var shGrad = ss.getSheetByName(CONFIG.COURSE_GRAD_SHEET_NAME);
      if (shGrad && shGrad.getLastRow() >= 2) {
        var gradCell = shGrad.getRange(2, 1, shGrad.getLastRow() - 1, 1)
          .createTextFinder(maKhoa).matchEntireCell(true).findNext();
        if (gradCell) {
          ngayTnKhoa = formatDateDMY_(shGrad.getRange(gradCell.getRow(), 2).getValue());
        }
      }
    }

    var tenKhoa = maKhoa;
    if (maKhoa) {
      var shNames = ss.getSheetByName(CONFIG.COURSE_NAMES_SHEET_NAME);
      if (shNames && shNames.getLastRow() >= 2) {
        var nameCell = shNames.getRange(2, 1, shNames.getLastRow() - 1, 1)
          .createTextFinder(maKhoa).matchEntireCell(true).findNext();
        if (nameCell) {
          var foundCourseName = safeTrim_(String(shNames.getRange(nameCell.getRow(), 2).getValue() || ""));
          if (foundCourseName) tenKhoa = foundCourseName;
        }
      }
    }

    // ✅ Tra cứu nhanh kết quả Sát hạch mới nhất của học viên qua TextFinder trên cột CCCD
    var satHachInfo = null;
    var rawCccdProf = safeTrim_(String(studentRow[COL.SO_CMT] || ""));
    if (rawCccdProf) {
      var shSh = ss.getSheetByName(CONFIG.SAT_HACH_SHEET_NAME);
      if (shSh && shSh.getLastRow() >= 2) {
        var cccdNoZero = rawCccdProf.replace(/^0+/, "");
        var cccdColRng = shSh.getRange(2, SH_COL.CCCD + 1, shSh.getLastRow() - 1, 1);
        var shMatches = cccdColRng.createTextFinder(rawCccdProf).matchEntireCell(true).findAll();
        if ((!shMatches || !shMatches.length) && cccdNoZero && cccdNoZero !== rawCccdProf) {
          shMatches = cccdColRng.createTextFinder(cccdNoZero).matchEntireCell(true).findAll();
        }
        if (shMatches && shMatches.length > 0) {
          var bestDet = null;
          for (var sm = 0; sm < shMatches.length; sm++) {
            var shRowVals = shSh.getRange(shMatches[sm].getRow(), 1, 1, SH_HEADERS.length).getValues()[0];
            var rKq = safeTrim_(String(shRowVals[SH_COL.KET_QUA] || "")).normalize("NFC");
            var rMon = safeTrim_(String(shRowVals[SH_COL.MON_THI] || ""));
            var rRawDt = shRowVals[SH_COL.NGAY_SAT_HACH];
            var rDt = safeTrim_(rRawDt instanceof Date ? formatDateDMY_(rRawDt) : String(rRawDt || ""));
            var rTs = parseDateTimeToMs_(rRawDt instanceof Date ? rRawDt : rDt);
            var rGc = cleanNoteForPublic_(String(shRowVals[SH_COL.GHI_CHU] || ""));
            var rLow = rKq.toLowerCase();
            var isDatCur = (rLow === "đạt" || rLow === "dat" || rLow.indexOf("đạt") === 0);
            var isDatBest = bestDet ? bestDet._isDat : false;
            if (!bestDet || (isDatCur && !isDatBest) || (isDatCur === isDatBest && rTs >= bestDet._ts)) {
              bestDet = {
                ketQua: rKq,
                monThi: rMon,
                ngaySH: rDt,
                ghiChu: rGc,
                isPassed: isDatCur,
                _isDat: isDatCur,
                _ts: rTs
              };
            }
          }
          if (bestDet) {
            satHachInfo = {
              ketQua: bestDet.ketQua,
              monThi: bestDet.monThi,
              ngaySH: bestDet.ngaySH,
              ghiChu: bestDet.ghiChu,
              isPassed: bestDet.isPassed
            };
          }
        }
      }
    }

    // Mapping dữ liệu để frontend dễ dùng (ẩn sạch nhật ký nội bộ & tên nhân viên trên trang QR công khai)
    var profile = {
      maHV: cleanMaHV,
      soHoSo: studentRow[COL.SO_HO_SO] || "",
      hoTen: studentRow[COL.HO_TEN],
      ngaySinh: studentRow[COL.NGAY_SINH],
      soCmt: studentRow[COL.SO_CMT],
      gioiTinh: studentRow[COL.GIOI_TINH],
      ngayCapCmt: studentRow[COL.NGAY_CAP_CMT],
      
      maKhoa: maKhoa,
      tenKhoa: tenKhoa,
      maHang: studentRow[COL.MA_HANG],
      khaiGiang: studentRow[COL.KHAI_GIANG],
      beGiang: studentRow[COL.BE_GIANG],
      csdt: studentRow[COL.CSDT],
      soGtvt: studentRow[COL.SO_GTVT],
      
      noiCuTru: studentRow[COL.NOI_CT_MA_DVHC],
      driveId: studentRow[COL.DRIVE_IMAGE_ID],
      
      soGplx: studentRow[COL.SO_GPLX] || "",
      hangGplx: studentRow[COL.HANG_GPLX] || "",
      ngayCapGplx: studentRow[COL.NGAY_CAP] || "",
      
      sdt: sdtDm.sdt,
      dauMoi: sdtDm.dm,
      isGraduated: sdtDm.tn === "1",
      status: sdtDm.status,
      statusLabel: formatStudentStatusLabel_(sdtDm.status),
      ghiChu: cleanNoteForPublic_(sdtDm.note),
      ngayTnKhoa: ngayTnKhoa,
      satHach: satHachInfo
    };
    
    // Convert mã DVHC sang tên nếu cần
    if (profile.noiCuTru && profile.noiCuTru.length > 0) {
      var noiCuTruCode = String(profile.noiCuTru).trim();
      var map = resolveDvhcCodes_([noiCuTruCode]);
      profile.noiCuTru = map[noiCuTruCode] || noiCuTruCode;
    }

    var profOut = { success: true, profile: profile };
    try { cache.put(profCacheKey, JSON.stringify(profOut), 120); } catch (ePs) {}
    return profOut;
    
  } catch (e) {
    return { success: false, message: e.toString() };
  }
}

/**
 * Trả về URL của Web App
 */
function getWebAppUrl() {
  return ScriptApp.getService().getUrl();
}
function updateShResultInSheet(cccd, status, authUser, examDate) {
  if (!authUser) return { success: false, message: "Yêu cầu xác thực tài khoản." };
  if (isViewOnlyUser_(authUser)) return { success: false, message: "Tài khoản chỉ có quyền XEM, không có quyền chỉnh sửa dữ liệu." };
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
    var ss = getSS_();
    var sh = ss.getSheetByName(CONFIG.SAT_HACH_SHEET_NAME);
    if (!sh) return { success: false, message: "Sheet không tồn tại" };
    
    var data = sh.getDataRange().getValues();
    var targetCccd = safeTrim_(String(cccd || ""));
    var targetNorm = (/^\d+$/.test(targetCccd) && targetCccd.length < 12) ? ("000000000000" + targetCccd).slice(-12) : targetCccd;
    var targetDate = safeTrim_(String(examDate || ""));
    var rowIdx = -1;
    var oldRow = null;
    var bestTs = -1;

    for (var i = 1; i < data.length; i++) {
      var rCccd = safeTrim_(String(data[i][SH_COL.CCCD] || ""));
      var rNorm = (/^\d+$/.test(rCccd) && rCccd.length < 12) ? ("000000000000" + rCccd).slice(-12) : rCccd;
      if (rCccd !== targetCccd && rNorm !== targetNorm) continue;

      var rawDt = data[i][SH_COL.NGAY_SAT_HACH];
      var rDate = safeTrim_(rawDt instanceof Date ? formatDateDMY_(rawDt) : String(rawDt || ""));
      if (targetDate) {
        if (rDate === targetDate) {
          rowIdx = i + 1;
          oldRow = data[i];
          break;
        }
      } else {
        var dtTs = parseDateTimeToMs_(rawDt instanceof Date ? rawDt : rDate);
        if (rowIdx === -1 || dtTs >= bestTs) {
          bestTs = dtTs;
          rowIdx = i + 1;
          oldRow = data[i];
        }
      }
    }
    
    if (rowIdx > -1) {
      var newKq = status ? "Đạt" : "";
      sh.getRange(rowIdx, SH_COL.KET_QUA + 1).setValue(newKq);
      var updatedNote = oldRow ? String(oldRow[SH_COL.GHI_CHU] || "") : "";
      if (!isMaiTruongAn_(authUser)) {
        updatedNote = appendEditAuditNote_(updatedNote, ["Cập nhật KQ sát hạch: " + (status ? "Đạt" : "Chưa đạt")], authUser);
        sh.getRange(rowIdx, SH_COL.GHI_CHU + 1).setValue(updatedNote);
      }
      var userLog = getUserFullName_(authUser) + " (" + (authUser.username || "") + ")";
      var matchedDate = oldRow ? safeTrim_(oldRow[SH_COL.NGAY_SAT_HACH] instanceof Date ? formatDateDMY_(oldRow[SH_COL.NGAY_SAT_HACH]) : String(oldRow[SH_COL.NGAY_SAT_HACH] || "")) : targetDate;
      invalidateAppDataCache_();
      addActivityLog(userLog, "SH_RESULT_UPDATE", "Cập nhật kết quả sát hạch CCCD " + cccd + (matchedDate ? (" ngày " + matchedDate) : "") + " -> " + (status ? "Đạt" : "Chưa đạt"));
      return { success: true, formattedNote: updatedNote, examDate: matchedDate };
    }
    return { success: false, message: "Không tìm thấy học viên" };
  } catch (e) {
    return { success: false, message: e.toString() };
  } finally {
    lock.releaseLock();
  }
}

function updateShNoteInSheet(cccd, date, note, authUser) {
  if (!authUser) return { success: false, message: "Yêu cầu xác thực tài khoản." };
  if (isViewOnlyUser_(authUser)) return { success: false, message: "Tài khoản chỉ có quyền XEM, không có quyền chỉnh sửa dữ liệu." };
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
    var ss = getSS_();
    var sh = ss.getSheetByName(CONFIG.SAT_HACH_SHEET_NAME);
    if (!sh) return { success: false, message: "Sheet không tồn tại" };
    
    var data = sh.getRange(2, 1, sh.getLastRow() - 1, SH_HEADERS.length).getValues();
    var rowIdx = -1;
    var oldNote = "";
    for (var i = 0; i < data.length; i++) {
      if (String(data[i][SH_COL.CCCD]).trim() === String(cccd).trim() && 
          String(data[i][SH_COL.NGAY_SAT_HACH]).trim() === String(date).trim()) {
        rowIdx = i + 2;
        oldNote = String(data[i][SH_COL.GHI_CHU] || "");
        break;
      }
    }
    
    if (rowIdx > -1) {
      var formattedNote = formatNoteWithUserHeader_(note, authUser, oldNote);
      sh.getRange(rowIdx, SH_COL.GHI_CHU + 1).setValue(formattedNote);
      var userLog = getUserFullName_(authUser) + " (" + (authUser.username || "") + ")";
      invalidateAppDataCache_();
      addActivityLog(userLog, "SH_NOTE_UPDATE", "Cập nhật ghi chú sát hạch CCCD " + cccd + " ngày " + date);
      return { success: true, formattedNote: formattedNote };
    }
    return { success: false, message: "Không tìm thấy dòng dữ liệu phù hợp" };
  } catch (e) {
    return { success: false, message: e.toString() };
  } finally {
    lock.releaseLock();
  }
}

function batchUpdateShResultsAndNotes(updates, authUser) {
  if (!authUser) return { success: false, message: "Yêu cầu xác thực tài khoản." };
  if (isViewOnlyUser_(authUser)) return { success: false, message: "Tài khoản chỉ có quyền XEM, không có quyền chỉnh sửa dữ liệu." };
  var userLog = getUserFullName_(authUser) + " (" + (authUser.username || "") + ")";
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(30000);
    var ss = getSS_();
    var sh = ss.getSheetByName(CONFIG.SAT_HACH_SHEET_NAME);
    if (!sh) return { success: false, message: "Sheet không tồn tại" };
    
    var lastRow = sh.getLastRow();
    if (lastRow < 2) return { success: false, message: "Không có dữ liệu để cập nhật" };
    
    var data = sh.getRange(2, 1, lastRow - 1, SH_HEADERS.length).getValues();
    
    // Create a lookup map of CCCD -> row index (1-based, index + 2)
    var cccdMap = {};
    var oldNoteMap = {};
    for (var i = 0; i < data.length; i++) {
      var cccd = String(data[i][SH_COL.CCCD]).trim();
      var examDate = String(data[i][SH_COL.NGAY_SAT_HACH]).trim();
      var k = cccd + "|" + examDate;
      cccdMap[k] = i + 2;
      oldNoteMap[k] = String(data[i][SH_COL.GHI_CHU] || "");
    }
    
    var updateCount = 0;
    updates.forEach(function(up) {
      var key = String(up.cccd).trim() + "|" + String(up.examDate).trim();
      var rowIdx = cccdMap[key];
      if (rowIdx) {
        var formattedNote = formatNoteWithUserHeader_(up.ghiChu, authUser, oldNoteMap[key]);
        sh.getRange(rowIdx, SH_COL.KET_QUA + 1).setValue(up.ketQua);
        sh.getRange(rowIdx, SH_COL.GHI_CHU + 1).setValue(formattedNote);
        updateCount++;
      }
    });
    
    invalidateAppDataCache_();
    addActivityLog(userLog, "SH_BATCH_UPDATE", "Đã cập nhật hàng loạt kết quả sát hạch của " + updateCount + " học viên.");
    return { success: true, count: updateCount };
  } catch (e) {
    Logger.log("batchUpdateShResultsAndNotes error: " + e);
    return { success: false, message: e.toString() };
  } finally {
    lock.releaseLock();
  }
}

/**
 * CẬP NHẬT HÀNG LOẠT HỌC VIÊN ĐẠT SÁT HẠCH TỪ FILE WORD (.doc/.docx) HOẶC EXCEL (.xls/.xlsx)
 * - Khớp theo CCCD (từ đối chiếu Họ tên + Ngày sinh với DATA_BC1) và Ngày sát hạch trích trong file.
 * - Nếu đã có dòng trong DATA_BC2 cùng CCCD & Ngày sát hạch -> cập nhật Kết quả = "Đạt".
 * - Nếu học viên có dòng trống kết quả / ngày thi trống -> cập nhật luôn dòng đó.
 * - Nếu học viên chưa có dòng trong DATA_BC2 (hoặc dòng cũ thuộc đợt thi ngày khác) -> thêm dòng mới chuẩn SH_HEADERS.
 */
function batchMarkStudentsPassedSatHach(items, authUser) {
  if (!authUser) return { success: false, message: "Yêu cầu xác thực tài khoản." };
  if (isViewOnlyUser_(authUser)) return { success: false, message: "Tài khoản chỉ có quyền XEM, không có quyền chỉnh sửa dữ liệu." };
  if (!Array.isArray(items) || items.length === 0) {
    return { success: false, message: "Không có học viên nào được chọn để cập nhật." };
  }

  var userLog = getUserFullName_(authUser) + " (" + (authUser.username || "") + ")";
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(60000);
    var ss = getSS_();
    var sh = ensureExaminationSheet_(ss);

    function normCccd_(val) {
      var c = safeTrim_(val).replace(/\D/g, "");
      if (!c) return "";
      return c.length < 12 ? ("000000000000" + c).slice(-12) : c;
    }

    var lastRow = sh.getLastRow();
    var existingRows = lastRow >= 2
      ? sh.getRange(2, 1, lastRow - 1, SH_HEADERS.length).getDisplayValues()
      : [];

    // Bản đồ tra cứu dòng hiện có trong DATA_BC2
    var exactCccdDateMap = {};   // normCccd|dd/MM/yyyy -> index trong existingRows
    var exactNameDobDateMap = {}; // normName|dob|dd/MM/yyyy -> index
    var blankResultCccdMap = {}; // normCccd -> index (dòng chưa có kết quả để cập nhật tại chỗ)
    var existingPassKeySet = {}; // Chống thêm trùng trong cùng 1 lần chạy

    for (var i = 0; i < existingRows.length; i++) {
      var r = existingRows[i];
      var rCccdNorm = normCccd_(r[SH_COL.CCCD]);
      var rDate = formatDateDMY_(r[SH_COL.NGAY_SAT_HACH]) || safeTrim_(r[SH_COL.NGAY_SAT_HACH]);
      var rNameNorm = normalizeTextForSearch_(r[SH_COL.HO_TEN]);
      var rDob = formatDateDMY_(r[SH_COL.NGAY_SINH]) || safeTrim_(r[SH_COL.NGAY_SINH]);
      var rKq = safeTrim_(r[SH_COL.KET_QUA]);

      if (rCccdNorm && rDate) {
        exactCccdDateMap[rCccdNorm + "|" + rDate] = i;
      }
      if (rNameNorm && rDob && rDate) {
        exactNameDobDateMap[rNameNorm + "|" + rDob + "|" + rDate] = i;
      }
      if (rCccdNorm && !rKq) {
        blankResultCccdMap[rCccdNorm] = i;
      }
    }

    var nowImportStr = Utilities.formatDate(new Date(), TZ, "dd/MM/yyyy HH:mm");
    var updatedCount = 0;
    var insertedCount = 0;
    var skippedCount = 0;
    var dirtyExisting = false;
    var newRows = [];
    var nextStt = existingRows.length + 1;

    for (var idx = 0; idx < items.length; idx++) {
      var it = items[idx] || {};
      var hoTen = safeTrim_(it.hoTen);
      var ngaySinh = formatDateDMY_(it.ngaySinh) || safeTrim_(it.ngaySinh);
      var cccdRaw = safeTrim_(it.cccd);
      var cccdNorm = normCccd_(cccdRaw);
      var noiCuTru = safeTrim_(it.noiCuTru);
      var bangLai = safeTrim_(it.bangLai);
      var maKhoa = safeTrim_(it.maKhoa);
      var loaiGplx = safeTrim_(it.loaiGplx);
      var ngaySH = formatDateDMY_(it.ngaySH) || safeTrim_(it.ngaySH);
      var nameNorm = normalizeTextForSearch_(hoTen);

      if (!hoTen && !cccdNorm) {
        skippedCount++;
        continue;
      }

      var dedupKey = (cccdNorm || (nameNorm + "|" + ngaySinh)) + "|" + ngaySH;
      if (existingPassKeySet[dedupKey]) {
        skippedCount++;
        continue;
      }
      existingPassKeySet[dedupKey] = true;

      // 1. Kiểm tra đã có đúng dòng trong DATA_BC2 cùng CCCD (hoặc Họ tên + Ngày sinh) và cùng Ngày sát hạch chưa
      var targetIdx = -1;
      if (cccdNorm && ngaySH && exactCccdDateMap[cccdNorm + "|" + ngaySH] !== undefined) {
        targetIdx = exactCccdDateMap[cccdNorm + "|" + ngaySH];
      } else if (nameNorm && ngaySinh && ngaySH && exactNameDobDateMap[nameNorm + "|" + ngaySinh + "|" + ngaySH] !== undefined) {
        targetIdx = exactNameDobDateMap[nameNorm + "|" + ngaySinh + "|" + ngaySH];
      } else if (cccdNorm && blankResultCccdMap[cccdNorm] !== undefined) {
        targetIdx = blankResultCccdMap[cccdNorm];
      }

      if (targetIdx > -1) {
        var curRow = existingRows[targetIdx];
        var curKqLow = safeTrim_(curRow[SH_COL.KET_QUA]).toLowerCase();
        var curDateStr = formatDateDMY_(curRow[SH_COL.NGAY_SAT_HACH]) || safeTrim_(curRow[SH_COL.NGAY_SAT_HACH]);
        var alreadyExactPass = (curKqLow === "đạt" || curKqLow === "dat") && (!ngaySH || curDateStr === ngaySH);

        curRow[SH_COL.KET_QUA] = "Đạt";
        if (ngaySH) curRow[SH_COL.NGAY_SAT_HACH] = ngaySH;
        if (!safeTrim_(curRow[SH_COL.MA_KHOA]) && maKhoa) curRow[SH_COL.MA_KHOA] = maKhoa;
        if (!safeTrim_(curRow[SH_COL.LOAI_GPLX]) && loaiGplx) curRow[SH_COL.LOAI_GPLX] = loaiGplx;
        if (!safeTrim_(curRow[SH_COL.CCCD]) && cccdRaw) curRow[SH_COL.CCCD] = cccdRaw;
        dirtyExisting = true;

        if (cccdNorm && blankResultCccdMap[cccdNorm] === targetIdx) {
          delete blankResultCccdMap[cccdNorm];
        }
        if (cccdNorm && ngaySH) exactCccdDateMap[cccdNorm + "|" + ngaySH] = targetIdx;

        if (alreadyExactPass) {
          skippedCount++;
        } else {
          updatedCount++;
        }
      } else {
        // 2. Chưa có dòng tương ứng -> Thêm dòng mới chuẩn 15 cột vào DATA_BC2
        var newRow = [
          String(nextStt++),
          hoTen,
          ngaySinh,
          cccdRaw || cccdNorm,
          noiCuTru,
          "",
          bangLai,
          "",
          "",
          maKhoa,
          loaiGplx,
          ngaySH,
          nowImportStr,
          "Đạt",
          ""
        ];
        newRows.push(newRow);
        insertedCount++;
      }
    }

    // Batch write: ghi gộp 1 lần cho hiệu năng cực nhanh
    if (dirtyExisting && existingRows.length > 0) {
      sh.getRange(2, 1, existingRows.length, SH_HEADERS.length)
        .setNumberFormat("@")
        .setValues(existingRows);
    }
    if (newRows.length > 0) {
      var appendStartRow = existingRows.length + 2;
      sh.getRange(appendStartRow, 1, newRows.length, SH_HEADERS.length)
        .setNumberFormat("@")
        .setValues(newRows);
    }

    invalidateAppDataCache_();
    var totalChanged = updatedCount + insertedCount;
    addActivityLog(
      userLog,
      "SH_PASS_FILE_IMPORT",
      "Cập nhật " + totalChanged + " HV đạt sát hạch từ file (" + updatedCount + " cập nhật, " + insertedCount + " thêm mới, " + skippedCount + " giữ nguyên)."
    );

    return {
      success: true,
      updatedCount: updatedCount,
      insertedCount: insertedCount,
      skippedCount: skippedCount,
      totalCount: totalChanged
    };
  } catch (e) {
    Logger.log("batchMarkStudentsPassedSatHach error: " + e);
    return { success: false, message: e.toString() };
  } finally {
    try { lock.releaseLock(); } catch (eL) {}
  }
}

/**
 * XÓA KHÓA HỌC: Xóa toàn bộ dữ liệu khóa học và ảnh trên Google Drive
 * CHỈ CHO PHÉP TÀI KHOẢN maitruongan THỰC HIỆN
 */
function deleteCourse(maKhoa, authUser) {
  if (!authUser) return { success: false, message: "Yêu cầu xác thực tài khoản." };
  var username = String(authUser.username || "").toLowerCase();
  if (username !== "maitruongan") {
    return { success: false, message: "Chỉ tài khoản 'maitruongan' mới được quyền xóa khóa học." };
  }
  
  var maKhoaClean = safeTrim_(maKhoa);
  if (!maKhoaClean) return { success: false, message: "Thiếu mã khóa học cần xóa." };
  
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(300000); // 5 min timeout
    var ss = getSS_();
    
    // 1. Quét học viên và Drive Image ID thuộc khóa trong DATA_BC1
    var shMain = ss.getSheetByName(CONFIG.SHEET_NAME);
    var deletedStudentIds = [];
    var deletedDriveIds = [];
    
    if (shMain && shMain.getLastRow() >= 2) {
      var mainData = shMain.getRange(2, 1, shMain.getLastRow() - 1, HEADERS.length).getValues();
      var remainingMainRows = [];
      
      for (var i = 0; i < mainData.length; i++) {
        var row = mainData[i];
        var rowMaKhoa = safeTrim_(row[COL.MA_KHOA]);
        if (rowMaKhoa.toLowerCase() === maKhoaClean.toLowerCase()) {
          var maHV = safeTrim_(row[COL.MA_HV]);
          var driveId = safeTrim_(row[COL.DRIVE_IMAGE_ID]);
          if (maHV) deletedStudentIds.push(maHV);
          if (driveId && driveId.length > 5) deletedDriveIds.push(driveId);
        } else {
          remainingMainRows.push(row);
        }
      }
      
      // Ghi lại DATA_BC1 với STT mới
      shMain.clearContents();
      shMain.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS])
        .setBackground("#0d6efd").setFontColor("#ffffff").setFontWeight("bold");
      
      if (remainingMainRows.length > 0) {
        remainingMainRows.forEach(function(r, idx) {
          r[COL.STT] = String(idx + 1);
        });
        var writeRange = shMain.getRange(2, 1, remainingMainRows.length, HEADERS.length);
        writeRange.setNumberFormat("@");
        writeRange.setValues(remainingMainRows);
      }
      shMain.setFrozenRows(1);
    }
    
    // 2. Xóa thông tin khóa khỏi DM_KHOA_HOC
    var shNames = ss.getSheetByName(CONFIG.COURSE_NAMES_SHEET_NAME);
    if (shNames && shNames.getLastRow() >= 2) {
      var namesData = shNames.getRange(2, 1, shNames.getLastRow() - 1, 2).getValues();
      var newNamesRows = [];
      for (var j = 0; j < namesData.length; j++) {
        if (safeTrim_(namesData[j][0]).toLowerCase() !== maKhoaClean.toLowerCase()) {
          newNamesRows.push(namesData[j]);
        }
      }
      shNames.clearContents();
      shNames.getRange(1, 1, 1, 2).setValues([["Mã Khóa", "Tên Khóa"]]).setFontWeight("bold").setBackground("#f1f5f9");
      if (newNamesRows.length > 0) {
        shNames.getRange(2, 1, newNamesRows.length, 2).setNumberFormat("@").setValues(newNamesRows);
      }
    }
    
    // 3. Xóa thông tin tốt nghiệp khóa khỏi COURSE_GRAD
    var shGrad = ss.getSheetByName(CONFIG.COURSE_GRAD_SHEET_NAME);
    if (shGrad && shGrad.getLastRow() >= 2) {
      var gradData = shGrad.getRange(2, 1, shGrad.getLastRow() - 1, 2).getValues();
      var newGradRows = [];
      for (var k = 0; k < gradData.length; k++) {
        if (safeTrim_(gradData[k][0]).toLowerCase() !== maKhoaClean.toLowerCase()) {
          newGradRows.push(gradData[k]);
        }
      }
      shGrad.clearContents();
      shGrad.getRange(1, 1, 1, 2).setValues([["Mã Khóa", "Ngày tốt nghiệp"]]).setBackground("#198754").setFontColor("#fff").setFontWeight("bold");
      if (newGradRows.length > 0) {
        shGrad.getRange(2, 1, newGradRows.length, 2).setValues(newGradRows);
      }
    }
    
    // 4. Xóa dữ liệu học viên thuộc khóa khỏi SDT_DM và KE_TOAN
    if (deletedStudentIds.length > 0) {
      var studentIdMap = {};
      deletedStudentIds.forEach(function(id) { studentIdMap[id.toLowerCase()] = true; });
      
      var shExtra = ss.getSheetByName(CONFIG.EXTRA_INFO_SHEET_NAME);
      if (shExtra && shExtra.getLastRow() >= 2) {
        var extraCols = Math.min(7, Math.max(6, shExtra.getLastColumn()));
        var extraData = shExtra.getRange(2, 1, shExtra.getLastRow() - 1, extraCols).getValues();
        var newExtraRows = [];
        for (var m = 0; m < extraData.length; m++) {
          var stId = safeTrim_(extraData[m][0]).toLowerCase();
          if (!studentIdMap[stId]) {
            newExtraRows.push([
              String(extraData[m][0] || ""),
              String(extraData[m][1] || ""),
              String(extraData[m][2] || ""),
              String(extraData[m][3] || "0"),
              String(extraData[m][4] || ""),
              extraData[m][5] ? formatDateDMY_(extraData[m][5]) : "",
              normalizeStudentStatus_(extraData[m][6])
            ]);
          }
        }
        shExtra.clearContents();
        shExtra.getRange(1, 1, 1, 7).setValues([["Mã HV", "Số điện thoại", "Đầu mối", "Tình trạng TN", "Ghi chú", "Ngày TN", "Trạng thái"]]).setBackground("#ffc107").setFontWeight("bold");
        if (newExtraRows.length > 0) {
          shExtra.getRange(2, 1, newExtraRows.length, 7).setNumberFormat("@").setValues(newExtraRows);
        }
      }
      
      var shAcc = ss.getSheetByName(CONFIG.ACCOUNTING_SHEET_NAME);
      if (shAcc && shAcc.getLastRow() >= 2) {
        var accData = shAcc.getRange(2, 1, shAcc.getLastRow() - 1, 8).getValues();
        var newAccRows = [];
        for (var n = 0; n < accData.length; n++) {
          var accStId = safeTrim_(accData[n][0]).toLowerCase();
          if (!studentIdMap[accStId]) {
            newAccRows.push(accData[n]);
          }
        }
        shAcc.clearContents();
        shAcc.getRange(1, 1, 1, 8).setValues([["Mã HV", "HP Lần 1", "HP Lần 2", "Lệ phí sát hạch", "Thi LT", "Thi MP", "Thi Hình", "Thi Đường"]]).setBackground("#6610f2").setFontColor("#fff").setFontWeight("bold");
        if (newAccRows.length > 0) {
          shAcc.getRange(2, 1, newAccRows.length, 8).setNumberFormat("@").setValues(newAccRows);
        }
      }
    }
    
    // 5. Xóa dữ liệu khóa khỏi DATA_BC2 (Sát hạch)
    var shSatHach = ss.getSheetByName(CONFIG.SAT_HACH_SHEET_NAME);
    if (shSatHach && shSatHach.getLastRow() >= 2) {
      var shData = shSatHach.getRange(2, 1, shSatHach.getLastRow() - 1, SH_HEADERS.length).getValues();
      var newShRows = [];
      for (var p = 0; p < shData.length; p++) {
        var shMaKhoa = safeTrim_(shData[p][SH_COL.MA_KHOA]);
        if (shMaKhoa.toLowerCase() !== maKhoaClean.toLowerCase()) {
          newShRows.push(shData[p]);
        }
      }
      newShRows.forEach(function(r, idx) {
        r[SH_COL.STT] = String(idx + 1);
      });
      shSatHach.clearContents();
      shSatHach.getRange(1, 1, 1, SH_HEADERS.length).setValues([SH_HEADERS])
        .setBackground("#198754").setFontColor("#ffffff").setFontWeight("bold");
      if (newShRows.length > 0) {
        shSatHach.getRange(2, 1, newShRows.length, SH_HEADERS.length).setNumberFormat("@").setValues(newShRows);
      }
      shSatHach.setFrozenRows(1);
    }
    
    // 6. Xóa tất cả ảnh đại diện của khóa trên Google Drive
    var deletedImageCount = 0;
    deletedDriveIds.forEach(function(dId) {
      try {
        var file = DriveApp.getFileById(dId);
        file.setTrashed(true);
        deletedImageCount++;
      } catch (errFile) {
        console.error("Lỗi xóa file Drive " + dId + ": " + errFile);
      }
    });
    
    // 7. Xóa thư mục của khóa trên Drive nếu có
    try {
      var folderName = normalizeFolderName_(maKhoaClean);
      if (folderName) {
        var rootFolder = DriveApp.getFolderById(CONFIG.ROOT_FOLDER_ID);
        var subFolders = rootFolder.getFoldersByName(folderName);
        while (subFolders.hasNext()) {
          var folder = subFolders.next();
          var filesInFolder = folder.getFiles();
          while (filesInFolder.hasNext()) {
            try { filesInFolder.next().setTrashed(true); } catch(eFF) {}
          }
          folder.setTrashed(true);
        }
      }
    } catch (errFolder) {
      console.error("Lỗi xóa folder Drive của khóa: " + errFolder);
    }
    
    invalidateAppDataCache_();
    addActivityLog(username, "DELETE_COURSE_SUCCESS", "Đã xóa hoàn toàn khóa " + maKhoaClean + " (" + deletedStudentIds.length + " HV, " + deletedImageCount + " ảnh Drive)");
    return { 
      success: true, 
      count: deletedStudentIds.length, 
      imageCount: deletedImageCount,
      maKhoa: maKhoaClean
    };
  } catch (e) {
    addActivityLog(authUser ? authUser.username : "unknown", "DELETE_COURSE_ERROR", "Lỗi xóa khóa " + maKhoaClean + ": " + e.toString());
    return { success: false, message: e.toString() };
  } finally {
    try { lock.releaseLock(); } catch(eLock) {}
  }
}


function getDriveImagesBase64Map(driveIds) {
  if (!driveIds || !driveIds.length) return { success: true, images: {} };
  try {
    var map = {};
    var uniqueIds = [];
    driveIds.forEach(function(id) {
      if (id && uniqueIds.indexOf(id) === -1) uniqueIds.push(id);
    });

    var requests = [];
    uniqueIds.forEach(function(dId) {
      requests.push({
        url: "https://drive.google.com/thumbnail?id=" + dId + "&sz=w400",
        method: "get",
        muteHttpExceptions: true
      });
    });

    if (requests.length > 0) {
      var responses = UrlFetchApp.fetchAll(requests);
      for (var j = 0; j < responses.length; j++) {
        var res = responses[j];
        if (res.getResponseCode() === 200) {
          var contentType = res.getHeaders()["Content-Type"] || "image/jpeg";
          var bytes = res.getContent();
          var base64 = Utilities.base64Encode(bytes);
          map[uniqueIds[j]] = "data:" + contentType + ";base64," + base64;
        }
      }
    }
    return { success: true, images: map };
  } catch (e) {
    return { success: false, message: e.toString(), images: {} };
  }
}

/** Lấy dữ liệu 1 ảnh học viên từ Google Drive trả về Base64 để tải trực tiếp */
function getStudentPhotoBase64(driveId) {
  if (!driveId) return { success: false, message: "Không tìm thấy ID ảnh trên Google Drive." };
  try {
    var file = DriveApp.getFileById(driveId);
    var blob = file.getBlob();
    var ct = blob.getContentType() || "image/jpeg";
    var b64 = Utilities.base64Encode(blob.getBytes());
    var ext = (ct.indexOf("png") !== -1) ? "png" : "jpg";
    return {
      success: true,
      base64: "data:" + ct + ";base64," + b64,
      ext: ext
    };
  } catch (e) {
    try {
      var token = ScriptApp.getOAuthToken();
      var res = UrlFetchApp.fetch("https://drive.google.com/thumbnail?id=" + driveId + "&sz=w1200", {
        headers: { Authorization: "Bearer " + token },
        muteHttpExceptions: true
      });
      if (res.getResponseCode() === 200) {
        var b = res.getBlob();
        var ct = b.getContentType() || "image/jpeg";
        return {
          success: true,
          base64: "data:" + ct + ";base64," + Utilities.base64Encode(b.getBytes()),
          ext: "jpg"
        };
      }
    } catch (e2) {}
    return { success: false, message: "Lỗi tải ảnh: " + e.toString() };
  }
}

/* ============================================================================
   NÂNG CẤP TOÀN DIỆN: TRẠNG THÁI HỌC VIÊN, CẤU HÌNH HỌC PHÍ, QUẢN TRỊ & BACKUP
   ============================================================================ */

function normalizeStudentStatus_(raw) {
  var s = safeTrim_(String(raw || "")).toUpperCase();
  if (!s || s === "DANG_HOC" || s === "ĐANG HỌC") return "";
  if (s === "BAO_LUU" || s === "BẢO LƯU") return "BAO_LUU";
  if (s === "CHUYEN_KHOA" || s === "CHUYỂN KHÓA") return "CHUYEN_KHOA";
  if (s === "RUT_HO_SO" || s === "RÚT HỒ SƠ") return "RUT_HO_SO";
  if (s === "HOAN_THANH" || s === "ĐÃ HOÀN THÀNH") return "HOAN_THANH";
  return s;
}

function formatStudentStatusLabel_(code) {
  var c = normalizeStudentStatus_(code);
  if (c === "BAO_LUU") return "Bảo lưu";
  if (c === "CHUYEN_KHOA") return "Chuyển khóa";
  if (c === "RUT_HO_SO") return "Rút hồ sơ";
  if (c === "HOAN_THANH") return "Đã hoàn thành";
  return "Đang học";
}

function cleanNoteForPublic_(noteStr) {
  if (!noteStr) return "";
  var raw = safeTrim_(String(noteStr));
  if (!raw || raw === "---") return "";
  var normalized = raw.replace(
    /\[[^\]\r\n]+?\s*-\s*\d{1,2}\/\d{1,2}\/\d{4}(?:\s*\d{1,2}:\d{2}(?::\d{2})?)?\]:\s*/g,
    "\n"
  );
  var auditPatterns = [
    /^(?:cập\s*nhật|sửa)\s+sđt\s*:/i,
    /^(?:cập\s*nhật|sửa)\s+đầu\s*mối\s*:/i,
    /^(?:cập\s*nhật|sửa)\s+(?:ngày\s+)?tn\s*:/i,
    /^(?:cập\s*nhật|sửa)\s+kq\s+sát\s+hạch\s*:/i,
    /^đổi\s+trạng\s+thái\s*:/i,
    /^kế\s*toán\s*\(.+\)$/i
  ];
  var lines = normalized.split(/\r?\n/);
  var kept = [];
  var seen = {};
  for (var i = 0; i < lines.length; i++) {
    var line = safeTrim_(lines[i]);
    if (!line || line === "---") continue;
    var parts = line.split(";");
    var keptParts = [];
    for (var j = 0; j < parts.length; j++) {
      var part = safeTrim_(parts[j]);
      if (!part || part === "---") continue;
      var isAudit = false;
      for (var p = 0; p < auditPatterns.length; p++) {
        if (auditPatterns[p].test(part)) { isAudit = true; break; }
      }
      if (!isAudit) keptParts.push(part);
    }
    if (keptParts.length > 0) {
      var cl = keptParts.join("; ");
      if (!seen[cl]) { seen[cl] = true; kept.push(cl); }
    }
  }
  return kept.join("; ");
}

/** CẤU HÌNH MỨC HỌC PHÍ CHUẨN THEO HẠNG ĐÀO TẠO (để tính công nợ tự động) */
var TUITION_CONFIG_PROP_KEY_ = "ASEAN_TUITION_CONFIG_V1";

function getTuitionConfigInternal_() {
  var defaults = {
    "B": 15000000,
    "B.01": 16000000,
    "B1": 16000000,
    "B2": 15000000,
    "C1": 17000000,
    "C": 17000000,
    "_LPSH_DEFAULT": 765000
  };
  try {
    var raw = PropertiesService.getScriptProperties().getProperty(TUITION_CONFIG_PROP_KEY_);
    if (raw) {
      var parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object") {
        Object.keys(parsed).forEach(function (k) {
          var v = Number(parsed[k]);
          if (!isNaN(v) && v >= 0) defaults[k] = v;
        });
      }
    }
  } catch (e) {}
  return defaults;
}

function getTuitionConfig() {
  return { success: true, config: getTuitionConfigInternal_() };
}

function saveTuitionConfig(feeMap, authUser) {
  if (!authUser) return { success: false, message: "Yêu cầu xác thực tài khoản." };
  var uname = safeTrim_(authUser.username).toLowerCase();
  var urole = safeTrim_(authUser.role).toUpperCase();
  if (!isMaiTruongAn_(authUser) && uname !== "hathanh" && urole !== "ACCOUNTANT") {
    return { success: false, message: "Chỉ tài khoản Kế toán ('hathanh') hoặc Quản trị viên ('maitruongan') mới được cấu hình học phí." };
  }
  try {
    var clean = {};
    Object.keys(feeMap || {}).forEach(function (k) {
      var key = safeTrim_(k).toUpperCase();
      if (!key) return;
      var num = Number(String(feeMap[k] || "0").replace(/[^\d]/g, "")) || 0;
      clean[key] = num;
    });
    PropertiesService.getScriptProperties().setProperty(TUITION_CONFIG_PROP_KEY_, JSON.stringify(clean));
    invalidateAppDataCache_();
    addActivityLog(getUserFullName_(authUser) + " (" + uname + ")", "UPDATE_TUITION_CONFIG", "Cập nhật cấu hình mức học phí theo hạng");
    return { success: true, config: getTuitionConfigInternal_() };
  } catch (e) {
    return { success: false, message: e.toString() };
  }
}

/** CẤU HÌNH MẪU TIN NHẮN THÔNG BÁO ZALO / SMS DÙNG CHUNG */
var MSG_TEMPLATES_PROP_KEY_ = "ASEAN_MSG_TEMPLATES_V1";
var ALLOWED_MSG_TEMPLATE_KEYS_ = ["GRAD", "SH", "RETAKE", "DOCS", "FEE"];

function getMessageTemplatesInternal_() {
  var saved = {};
  try {
    var raw = PropertiesService.getScriptProperties().getProperty(MSG_TEMPLATES_PROP_KEY_);
    if (raw) {
      var parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object") {
        ALLOWED_MSG_TEMPLATE_KEYS_.forEach(function (k) {
          if (typeof parsed[k] === "string" && parsed[k].trim()) {
            saved[k] = parsed[k];
          }
        });
      }
    }
  } catch (e) {}
  return saved;
}

function getMessageTemplates() {
  return { success: true, templates: getMessageTemplatesInternal_() };
}

function saveMessageTemplates(templatesMap, authUser) {
  if (!authUser) return { success: false, message: "Yêu cầu xác thực tài khoản." };
  if (isViewOnlyUser_(authUser)) {
    return { success: false, message: "Tài khoản chỉ xem không có quyền lưu mẫu thông báo dùng chung." };
  }
  try {
    var clean = {};
    ALLOWED_MSG_TEMPLATE_KEYS_.forEach(function (k) {
      if (templatesMap && typeof templatesMap[k] === "string" && templatesMap[k].trim()) {
        clean[k] = templatesMap[k].slice(0, 4000);
      }
    });
    PropertiesService.getScriptProperties().setProperty(MSG_TEMPLATES_PROP_KEY_, JSON.stringify(clean));
    invalidateAppDataCache_();
    var uname = safeTrim_(authUser.username).toLowerCase();
    addActivityLog(getUserFullName_(authUser) + " (" + uname + ")", "UPDATE_MSG_TEMPLATES", "Cập nhật mẫu tin nhắn thông báo học viên");
    return { success: true, templates: getMessageTemplatesInternal_() };
  } catch (e) {
    return { success: false, message: e.toString() };
  }
}

/** QUẢN TRỊ TÀI KHOẢN (CHỈ ADMIN maitruongan) */
function getAdminUsersList(authUser) {
  if (!isMaiTruongAn_(authUser)) {
    return { success: false, message: "Chỉ tài khoản Quản trị viên ('maitruongan') mới có quyền xem danh sách tài khoản." };
  }
  try {
    var ss = getSS_();
    var sh = ensureUsersSheet_(ss);
    var lastRow = sh.getLastRow();
    var lastCol = Math.max(5, sh.getLastColumn());
    var rows = lastRow >= 2 ? sh.getRange(2, 1, lastRow - 1, lastCol).getDisplayValues() : [];
    var list = [];
    for (var i = 0; i < rows.length; i++) {
      var u = safeTrim_(rows[i][0]).toLowerCase();
      if (!u) continue;
      list.push({
        username: u,
        fullName: safeTrim_(rows[i][2]) || getUserFullName_({ username: u }),
        role: safeTrim_(rows[i][3]).toUpperCase() || "USER",
        status: (safeTrim_(rows[i][4]).toUpperCase() === "LOCKED" || safeTrim_(rows[i][4]).toUpperCase() === "DISABLED") ? "LOCKED" : "ACTIVE",
        isHashed: isPasswordHashed_(rows[i][1])
      });
    }
    return { success: true, users: list };
  } catch (e) {
    return { success: false, message: e.toString() };
  }
}

function saveAdminUser(userData, authUser) {
  if (!isMaiTruongAn_(authUser)) {
    return { success: false, message: "Chỉ tài khoản Quản trị viên ('maitruongan') mới có quyền quản lý tài khoản." };
  }
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
    var u = safeTrim_(userData && userData.username).toLowerCase();
    var fullName = safeTrim_(userData && userData.fullName);
    var role = safeTrim_(userData && userData.role).toUpperCase() || "USER";
    var status = (safeTrim_(userData && userData.status).toUpperCase() === "LOCKED") ? "LOCKED" : "ACTIVE";
    var newPass = String((userData && userData.password) || "");

    if (!u || !/^[a-z0-9_.-]{3,32}$/.test(u)) {
      return { success: false, message: "Tên đăng nhập không hợp lệ (3-32 ký tự chữ thường, số, ., _, -)." };
    }
    if (u === "maitruongan" && status === "LOCKED") {
      return { success: false, message: "Không thể tự khóa tài khoản Quản trị viên chính 'maitruongan'." };
    }
    if (!fullName) fullName = u;

    var ss = getSS_();
    var sh = ensureUsersSheet_(ss);
    var lastRow = sh.getLastRow();
    var lastCol = Math.max(5, sh.getLastColumn());
    var rows = lastRow >= 2 ? sh.getRange(2, 1, lastRow - 1, lastCol).getDisplayValues() : [];
    var rowIdx = -1;
    for (var i = 0; i < rows.length; i++) {
      if (safeTrim_(rows[i][0]).toLowerCase() === u) {
        rowIdx = i + 2;
        break;
      }
    }

    if (rowIdx > -1) {
      if (newPass) {
        if (newPass.length < 6) return { success: false, message: "Mật khẩu mới phải có ít nhất 6 ký tự." };
        sh.getRange(rowIdx, 2).setNumberFormat("@").setValue(hashPassword_(newPass));
      }
      sh.getRange(rowIdx, 3, 1, 3).setNumberFormat("@").setValues([[fullName, role, status]]);
      if (status === "LOCKED" || newPass) {
        revokeOnlineSessionsForUser_(u);
      }
      addActivityLog("Mai Trường An (maitruongan)", "ADMIN_UPDATE_USER", "Cập nhật tài khoản " + u + " (Role: " + role + ", Status: " + status + (newPass ? ", đã đặt lại mật khẩu" : "") + ")");
    } else {
      if (!newPass || newPass.length < 6) {
        return { success: false, message: "Tài khoản mới phải có mật khẩu tối thiểu 6 ký tự." };
      }
      sh.appendRow([u, hashPassword_(newPass), fullName, role, status]);
      sh.getRange(sh.getLastRow(), 1, 1, 5).setNumberFormat("@");
      addActivityLog("Mai Trường An (maitruongan)", "ADMIN_CREATE_USER", "Tạo tài khoản mới: " + u + " (" + fullName + " - " + role + ")");
    }
    return getAdminUsersList(authUser);
  } catch (e) {
    return { success: false, message: e.toString() };
  } finally {
    lock.releaseLock();
  }
}

function deleteAdminUser(username, authUser) {
  if (!isMaiTruongAn_(authUser)) {
    return { success: false, message: "Chỉ tài khoản Quản trị viên ('maitruongan') mới có quyền xóa tài khoản." };
  }
  var u = safeTrim_(username).toLowerCase();
  if (!u || u === "maitruongan") {
    return { success: false, message: "Không thể xóa tài khoản Quản trị viên chính." };
  }
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
    var ss = getSS_();
    var sh = ensureUsersSheet_(ss);
    var rows = sh.getDataRange().getDisplayValues();
    for (var i = 1; i < rows.length; i++) {
      if (safeTrim_(rows[i][0]).toLowerCase() === u) {
        sh.deleteRow(i + 1);
        revokeOnlineSessionsForUser_(u);
        addActivityLog("Mai Trường An (maitruongan)", "ADMIN_DELETE_USER", "Đã xóa tài khoản: " + u);
        return getAdminUsersList(authUser);
      }
    }
    return { success: false, message: "Không tìm thấy tài khoản: " + u };
  } catch (e) {
    return { success: false, message: e.toString() };
  } finally {
    lock.releaseLock();
  }
}

function hashAllPlaintextPasswords(authUser) {
  if (!isMaiTruongAn_(authUser)) {
    return { success: false, message: "Chỉ tài khoản Quản trị viên ('maitruongan') mới được chạy thao tác này." };
  }
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
    var ss = getSS_();
    var sh = ensureUsersSheet_(ss);
    var lastRow = sh.getLastRow();
    if (lastRow < 2) return { success: true, upgraded: 0 };
    var vals = sh.getRange(2, 1, lastRow - 1, 2).getDisplayValues();
    var upgraded = 0;
    for (var i = 0; i < vals.length; i++) {
      var u = safeTrim_(vals[i][0]);
      var p = String(vals[i][1] || "");
      if (u && p && !isPasswordHashed_(p)) {
        sh.getRange(i + 2, 2).setNumberFormat("@").setValue(hashPassword_(p));
        upgraded++;
      }
    }
    addActivityLog("Mai Trường An (maitruongan)", "ADMIN_HASH_PASSWORDS", "Đã mã hóa SHA-256 cho " + upgraded + " tài khoản mật khẩu cũ.");
    var listRes = getAdminUsersList(authUser);
    listRes.upgraded = upgraded;
    return listRes;
  } catch (e) {
    return { success: false, message: e.toString() };
  } finally {
    lock.releaseLock();
  }
}

/** XEM NHẬT KÝ HOẠT ĐỘNG (LOGS) TRÊN WEB (CHỈ ADMIN maitruongan) */
function getActivityLogs(limit, filterUser, filterAction, authUser) {
  if (!isMaiTruongAn_(authUser)) {
    return { success: false, message: "Chỉ tài khoản Quản trị viên ('maitruongan') mới có quyền xem Nhật ký hoạt động." };
  }
  try {
    var ss = getSS_();
    var sh = ss.getSheetByName(SH_LOGS);
    if (!sh || sh.getLastRow() < 2) return { success: true, logs: [], total: 0 };
    var maxRows = Math.min(1000, Math.max(50, parseInt(limit, 10) || 300));
    var lastRow = sh.getLastRow();
    var startRow = Math.max(2, lastRow - maxRows + 1);
    var numRows = lastRow - startRow + 1;
    var raw = sh.getRange(startRow, 1, numRows, 4).getValues();

    var fUser = safeTrim_(filterUser).toLowerCase();
    var fAct = safeTrim_(filterAction).toLowerCase();
    var logs = [];
    for (var i = raw.length - 1; i >= 0; i--) {
      var dt = raw[i][0];
      var timeStr = (dt instanceof Date)
        ? Utilities.formatDate(dt, TZ, "dd/MM/yyyy HH:mm:ss")
        : String(dt || "");
      var usr = String(raw[i][1] || "");
      var act = String(raw[i][2] || "");
      var det = String(raw[i][3] || "");
      if (fUser && usr.toLowerCase().indexOf(fUser) === -1) continue;
      if (fAct && act.toLowerCase().indexOf(fAct) === -1) continue;
      logs.push({ time: timeStr, user: usr, action: act, details: det });
    }
    return { success: true, logs: logs, total: lastRow - 1 };
  } catch (e) {
    return { success: false, message: e.toString() };
  }
}

/** TỰ ĐỘNG SAO LƯU SPREADSHEET LÊN GOOGLE DRIVE (CHỈ ADMIN maitruongan / TRIGGER) */
var BACKUP_FOLDER_NAME_ = "BACKUP_QUANLY_ASEAN";
var BACKUP_KEEP_COUNT_ = 6;

function getOrCreateBackupFolder_() {
  var rootFolder = DriveApp.getFolderById(CONFIG.ROOT_FOLDER_ID);
  var it = rootFolder.getFoldersByName(BACKUP_FOLDER_NAME_);
  if (it.hasNext()) return it.next();
  return rootFolder.createFolder(BACKUP_FOLDER_NAME_);
}

function listDriveBackups_() {
  var folder = getOrCreateBackupFolder_();
  var files = folder.getFiles();
  var list = [];
  while (files.hasNext()) {
    var f = files.next();
    if (f.isTrashed()) continue;
    list.push({
      id: f.getId(),
      name: f.getName(),
      url: f.getUrl(),
      createdAt: Utilities.formatDate(f.getDateCreated(), TZ, "dd/MM/yyyy HH:mm"),
      ts: f.getDateCreated().getTime(),
      sizeKb: Math.round((f.getSize() || 0) / 1024)
    });
  }
  list.sort(function (a, b) { return b.ts - a.ts; });
  return { folderUrl: folder.getUrl(), backups: list };
}

function hasWeeklyBackupTrigger_() {
  try {
    var triggers = ScriptApp.getProjectTriggers();
    for (var i = 0; i < triggers.length; i++) {
      if (triggers[i].getHandlerFunction() === "scheduledWeeklyBackup") return true;
    }
  } catch (e) {}
  return false;
}

function getBackupStatus(authUser) {
  if (!isMaiTruongAn_(authUser)) {
    return { success: false, message: "Chỉ tài khoản Quản trị viên ('maitruongan') mới có quyền xem Sao lưu." };
  }
  try {
    var info = listDriveBackups_();
    return {
      success: true,
      folderUrl: info.folderUrl,
      backups: info.backups,
      weeklyTriggerEnabled: hasWeeklyBackupTrigger_()
    };
  } catch (e) {
    return { success: false, message: e.toString() };
  }
}

function backupSpreadsheetNow(authUser, isScheduled) {
  if (!isScheduled && !isMaiTruongAn_(authUser)) {
    return { success: false, message: "Chỉ tài khoản Quản trị viên ('maitruongan') mới có quyền sao lưu dữ liệu." };
  }
  try {
    var ss = getSS_();
    var folder = getOrCreateBackupFolder_();
    var stamp = Utilities.formatDate(new Date(), TZ, "yyyyMMdd_HHmm");
    var backupName = "BACKUP_QuanLyAsean_" + stamp;
    var copyFile = DriveApp.getFileById(ss.getId()).makeCopy(backupName, folder);

    // Giữ lại tối đa BACKUP_KEEP_COUNT_ bản mới nhất, chuyển bản cũ vào thùng rác
    var info = listDriveBackups_();
    if (info.backups.length > BACKUP_KEEP_COUNT_) {
      for (var i = BACKUP_KEEP_COUNT_; i < info.backups.length; i++) {
        try { DriveApp.getFileById(info.backups[i].id).setTrashed(true); } catch (eTr) {}
      }
      info = listDriveBackups_();
    }

    addActivityLog(
      isScheduled ? "Hệ thống Auto-Backup" : "Mai Trường An (maitruongan)",
      "BACKUP_SPREADSHEET",
      "Đã tạo bản sao lưu: " + backupName
    );
    return {
      success: true,
      fileName: backupName,
      fileUrl: copyFile.getUrl(),
      folderUrl: info.folderUrl,
      backups: info.backups,
      weeklyTriggerEnabled: hasWeeklyBackupTrigger_()
    };
  } catch (e) {
    return { success: false, message: "Lỗi sao lưu Drive: " + e.toString() };
  }
}

function toggleWeeklyBackupTrigger(enable, authUser) {
  if (!isMaiTruongAn_(authUser)) {
    return { success: false, message: "Chỉ tài khoản Quản trị viên ('maitruongan') mới có quyền cài lịch sao lưu." };
  }
  try {
    var triggers = ScriptApp.getProjectTriggers();
    for (var i = 0; i < triggers.length; i++) {
      if (triggers[i].getHandlerFunction() === "scheduledWeeklyBackup") {
        ScriptApp.deleteTrigger(triggers[i]);
      }
    }
    if (enable) {
      ScriptApp.newTrigger("scheduledWeeklyBackup")
        .timeBased()
        .onWeekDay(ScriptApp.WeekDay.SUNDAY)
        .atHour(2)
        .create();
    }
    addActivityLog(
      "Mai Trường An (maitruongan)",
      "BACKUP_TRIGGER",
      enable ? "Đã bật tự động sao lưu hàng tuần (Chủ nhật 02:00)" : "Đã tắt tự động sao lưu hàng tuần"
    );
    return getBackupStatus(authUser);
  } catch (e) {
    return { success: false, message: "Lỗi cấu hình lịch tự động: " + e.toString() };
  }
}

/** Hàm chạy tự động theo lịch Chủ nhật hàng tuần */
function scheduledWeeklyBackup() {
  backupSpreadsheetNow({ username: "maitruongan", user: "Hệ thống Auto-Backup" }, true);
}

/* ============================================================================
   VIP PRO BACKEND: VIETQR BANK CONFIG, DATA HEALTH AUTO-FIX,
   EXECUTIVE DIGEST (TELEGRAM / EMAIL) & PUBLIC CCCD+DOB LOOKUP
============================================================================ */

/** 1. CẤU HÌNH TÀI KHOẢN NGÂN HÀNG VIETQR ĐỘNG */
var BANK_CONFIG_PROP_KEY_ = "ASEAN_BANK_CONFIG_V1";

function getBankConfigInternal_() {
  var def = { bankId: "", accountNo: "", accountName: "TRUONG TCN TONG HOP ASEAN", template: "compact2" };
  try {
    var raw = PropertiesService.getScriptProperties().getProperty(BANK_CONFIG_PROP_KEY_);
    if (raw) {
      var parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object") {
        def.bankId = safeTrim_(parsed.bankId).toUpperCase();
        def.accountNo = safeTrim_(parsed.accountNo).replace(/\s+/g, "");
        def.accountName = safeTrim_(parsed.accountName) || def.accountName;
        def.template = safeTrim_(parsed.template) || "compact2";
      }
    }
  } catch (e) {}
  return def;
}

function getBankConfig() {
  return { success: true, config: getBankConfigInternal_() };
}

function saveBankConfig(cfg, authUser) {
  if (!authUser) return { success: false, message: "Yêu cầu xác thực tài khoản." };
  var uname = safeTrim_(authUser.username).toLowerCase();
  var urole = safeTrim_(authUser.role).toUpperCase();
  if (!isMaiTruongAn_(authUser) && uname !== "hathanh" && urole !== "ACCOUNTANT") {
    return { success: false, message: "Chỉ tài khoản Kế toán hoặc Quản trị viên mới được cấu hình tài khoản ngân hàng VietQR." };
  }
  try {
    var clean = {
      bankId: safeTrim_(cfg && cfg.bankId).toUpperCase().replace(/[^A-Z0-9]/g, ""),
      accountNo: safeTrim_(cfg && cfg.accountNo).replace(/[^\dA-Za-z]/g, ""),
      accountName: safeTrim_(cfg && cfg.accountName).slice(0, 80) || "TRUONG TCN TONG HOP ASEAN",
      template: safeTrim_(cfg && cfg.template) || "compact2"
    };
    PropertiesService.getScriptProperties().setProperty(BANK_CONFIG_PROP_KEY_, JSON.stringify(clean));
    invalidateAppDataCache_();
    addActivityLog(getUserFullName_(authUser) + " (" + uname + ")", "UPDATE_BANK_CONFIG", "Cập nhật tài khoản VietQR: " + clean.bankId + " - " + clean.accountNo);
    return { success: true, config: getBankConfigInternal_() };
  } catch (e) {
    return { success: false, message: e.toString() };
  }
}

/** 2. TỰ ĐỘNG LÀM SẠCH DỮ LIỆU (CHUẨN HÓA SĐT THIẾU SỐ 0 & ĐỒNG BỘ TN CHO HV ĐÃ ĐẠT SÁT HẠCH) */
function batchFixDataHealth(fixPhoneIds, syncGradIds, authUser) {
  if (!authUser) return { success: false, message: "Yêu cầu xác thực tài khoản." };
  if (isViewOnlyUser_(authUser)) {
    return { success: false, message: "Tài khoản chỉ xem không có quyền sửa dữ liệu." };
  }
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(30000);
    var ss = getSS_();
    var sh = ss.getSheetByName(CONFIG.EXTRA_INFO_SHEET_NAME);
    if (!sh) {
      sh = ss.insertSheet(CONFIG.EXTRA_INFO_SHEET_NAME);
      sh.appendRow(["Mã HV", "Số điện thoại", "Đầu mối", "Tình trạng TN", "Ghi chú", "Ngày TN", "Trạng thái"]);
      sh.getRange(1, 1, 1, 7).setBackground("#ffc107").setFontWeight("bold");
    }

    var data = sh.getDataRange().getValues();
    var header = data[0] || [];
    if (header.length < 7) {
      sh.getRange(1, 1, 1, 7).setValues([["Mã HV", "Số điện thoại", "Đầu mối", "Tình trạng TN", "Ghi chú", "Ngày TN", "Trạng thái"]]).setBackground("#ffc107").setFontWeight("bold");
    }

    var rows = data.slice(1).map(function (r) {
      return [
        String(r[0] || ""),
        String(r[1] || ""),
        String(r[2] || ""),
        String(r[3] || "0"),
        String(r[4] || ""),
        r[5] ? formatDateDMY_(r[5]) : "",
        normalizeStudentStatus_(r[6])
      ];
    });

    var idxById = {};
    rows.forEach(function (r, idx) { if (r[0]) idxById[String(r[0])] = idx; });

    var fixedPhones = 0;
    var fixedGrads = 0;
    var phoneSet = {};
    (Array.isArray(fixPhoneIds) ? fixPhoneIds : []).forEach(function (id) { if (id) phoneSet[String(id)] = true; });
    var gradSet = {};
    (Array.isArray(syncGradIds) ? syncGradIds : []).forEach(function (id) { if (id) gradSet[String(id)] = true; });

    Object.keys(phoneSet).forEach(function (id) {
      if (!idxById.hasOwnProperty(id)) return;
      var row = rows[idxById[id]];
      var digits = String(row[1] || "").replace(/\D/g, "");
      if (digits.length === 9 && digits.charAt(0) !== "0") {
        row[1] = "0" + digits;
        fixedPhones++;
      } else if (digits.length === 11 && digits.indexOf("84") === 0) {
        row[1] = "0" + digits.slice(2);
        fixedPhones++;
      }
    });

    var newRows = [];
    Object.keys(gradSet).forEach(function (id) {
      if (idxById.hasOwnProperty(id)) {
        var row = rows[idxById[id]];
        if (row[3] !== "1") {
          row[3] = "1";
          fixedGrads++;
        }
      } else {
        newRows.push([id, "", "", "1", "", "", ""]);
        fixedGrads++;
      }
    });

    if (rows.length > 0 && (fixedPhones > 0 || fixedGrads > 0)) {
      sh.getRange(2, 1, rows.length, 7).setNumberFormat("@").setValues(rows);
    }
    if (newRows.length > 0) {
      sh.getRange(sh.getLastRow() + 1, 1, newRows.length, 7).setNumberFormat("@").setValues(newRows);
    }

    if (fixedPhones > 0 || fixedGrads > 0) {
      invalidateAppDataCache_();
      var uname = safeTrim_(authUser.username).toLowerCase();
      addActivityLog(
        getUserFullName_(authUser) + " (" + uname + ")",
        "DATA_HEALTH_AUTOFIX",
        "Chuẩn hóa SĐT: " + fixedPhones + " HV; Đồng bộ TN từ Đạt SH: " + fixedGrads + " HV"
      );
    }
    return { success: true, fixedPhones: fixedPhones, fixedGrads: fixedGrads };
  } catch (e) {
    return { success: false, message: e.toString() };
  } finally {
    lock.releaseLock();
  }
}

/** 3. BÁO CÁO ĐIỀU HÀNH TỰ ĐỘNG QUA TELEGRAM BOT & EMAIL (CHỈ ADMIN maitruongan) */
var DIGEST_CONFIG_PROP_KEY_ = "ASEAN_DIGEST_CONFIG_V1";

function getDigestConfigInternal_() {
  var def = {
    telegramBotToken: "",
    telegramChatId: "",
    emailRecipients: "",
    scheduleMode: "OFF" // OFF | DAILY_18 | WEEKLY_MON_8
  };
  try {
    var raw = PropertiesService.getScriptProperties().getProperty(DIGEST_CONFIG_PROP_KEY_);
    if (raw) {
      var p = JSON.parse(raw);
      if (p && typeof p === "object") {
        def.telegramBotToken = safeTrim_(p.telegramBotToken);
        def.telegramChatId = safeTrim_(p.telegramChatId);
        def.emailRecipients = safeTrim_(p.emailRecipients);
        def.scheduleMode = safeTrim_(p.scheduleMode).toUpperCase() || "OFF";
      }
    }
  } catch (e) {}
  return def;
}

function getDigestTriggerMode_() {
  try {
    var triggers = ScriptApp.getProjectTriggers();
    for (var i = 0; i < triggers.length; i++) {
      if (triggers[i].getHandlerFunction() === "scheduledExecutiveDigest") {
        return getDigestConfigInternal_().scheduleMode || "DAILY_18";
      }
    }
  } catch (e) {}
  return "OFF";
}

function getDigestConfig(authUser) {
  if (!isMaiTruongAn_(authUser)) {
    return { success: false, message: "Chỉ tài khoản Quản trị viên ('maitruongan') mới có quyền cấu hình báo cáo tự động." };
  }
  var cfg = getDigestConfigInternal_();
  cfg.activeTriggerMode = getDigestTriggerMode_();
  return { success: true, config: cfg };
}

function saveDigestConfig(cfg, authUser) {
  if (!isMaiTruongAn_(authUser)) {
    return { success: false, message: "Chỉ tài khoản Quản trị viên ('maitruongan') mới có quyền lưu cấu hình báo cáo tự động." };
  }
  try {
    var mode = safeTrim_(cfg && cfg.scheduleMode).toUpperCase();
    if (mode !== "DAILY_18" && mode !== "WEEKLY_MON_8") mode = "OFF";
    var clean = {
      telegramBotToken: safeTrim_(cfg && cfg.telegramBotToken),
      telegramChatId: safeTrim_(cfg && cfg.telegramChatId),
      emailRecipients: safeTrim_(cfg && cfg.emailRecipients),
      scheduleMode: mode
    };
    PropertiesService.getScriptProperties().setProperty(DIGEST_CONFIG_PROP_KEY_, JSON.stringify(clean));

    // Đồng bộ GAS time-driven trigger
    var triggers = ScriptApp.getProjectTriggers();
    for (var i = 0; i < triggers.length; i++) {
      if (triggers[i].getHandlerFunction() === "scheduledExecutiveDigest") {
        ScriptApp.deleteTrigger(triggers[i]);
      }
    }
    if (mode === "DAILY_18") {
      ScriptApp.newTrigger("scheduledExecutiveDigest").timeBased().everyDays(1).atHour(18).create();
    } else if (mode === "WEEKLY_MON_8") {
      ScriptApp.newTrigger("scheduledExecutiveDigest").timeBased().onWeekDay(ScriptApp.WeekDay.MONDAY).atHour(8).create();
    }

    addActivityLog("Mai Trường An (maitruongan)", "UPDATE_DIGEST_CONFIG", "Cấu hình báo cáo tự động: " + mode);
    clean.activeTriggerMode = getDigestTriggerMode_();
    return { success: true, config: clean };
  } catch (e) {
    return { success: false, message: "Lỗi lưu cấu hình báo cáo: " + e.toString() };
  }
}

function buildExecutiveDigestReport_() {
  var ss = getSS_();
  var courseNamesMap = getCourseNamesMap_(ss);
  var tableRes = getTableData(false, courseNamesMap);
  var shRes = getExaminationData(false, { courseNamesMap: courseNamesMap, tableDataRows: tableRes.data || [] });
  var extra = getExtraInfoInternal_(ss, shRes.data || []);

  var rows = tableRes.data || [];
  var total = rows.length;
  var gradCount = 0;
  var shDatCount = 0;
  var pausedCount = 0;
  var missingContact = 0;
  var totalPaidHp = 0;
  var totalPaidLpsh = 0;
  var endingSoonCourses = {};
  var overdueCourses = {};
  var nowMs = Date.now();
  var DAY = 86400000;

  var parseNum = function (v) { return parseInt(String(v || "").replace(/[^\d]/g, ""), 10) || 0; };
  var parseDmy = function (s) {
    var p = String(s || "").trim().split("/");
    if (p.length !== 3) return 0;
    var d = new Date(parseInt(p[2], 10), parseInt(p[1], 10) - 1, parseInt(p[0], 10));
    return isNaN(d.getTime()) ? 0 : d.getTime();
  };

  for (var i = 0; i < rows.length; i++) {
    var r = rows[i];
    if (!r || !r[1]) continue;
    var maHV = r[1];
    var cccd = safeTrim_(r[4]);
    var cccdNo0 = cccd.replace(/^0+/, "");
    var ex = (extra.sdtDm && extra.sdtDm[maHV]) || {};
    var st = normalizeStudentStatus_(ex.status);
    var isPaused = (st === "BAO_LUU" || st === "RUT_HO_SO");
    if (isPaused) pausedCount++;

    var isGrad = ex.tn === "1";
    if (isGrad) gradCount++;

    var isDat = Boolean(extra.examPassed && (extra.examPassed[cccd] || extra.examPassed[cccdNo0]));
    if (isDat) shDatCount++;

    if (!isPaused && (!ex.sdt || !ex.dm)) missingContact++;

    var acc = (extra.accounting && extra.accounting[maHV]) || null;
    if (acc) {
      totalPaidHp += parseNum(acc.hp1) + parseNum(acc.hp2);
      totalPaidLpsh += parseNum(acc.lpsh) + parseNum(acc.lt) + parseNum(acc.mp) + parseNum(acc.h) + parseNum(acc.d);
    }

    var mk = r[16] || "";
    var bgMs = parseDmy(r[23]);
    if (mk && bgMs > 0 && !isPaused && !isGrad) {
      var diffDays = Math.floor((bgMs - nowMs) / DAY);
      if (diffDays >= 0 && diffDays <= 7) {
        if (!endingSoonCourses[mk]) endingSoonCourses[mk] = { name: courseNamesMap[mk] || mk, bg: r[23], count: 0 };
        endingSoonCourses[mk].count++;
      } else if (diffDays < -3) {
        if (!overdueCourses[mk]) overdueCourses[mk] = { name: courseNamesMap[mk] || mk, bg: r[23], count: 0 };
        overdueCourses[mk].count++;
      }
    }
  }

  var dateStr = Utilities.formatDate(new Date(), TZ, "dd/MM/yyyy HH:mm");
  var soonList = Object.keys(endingSoonCourses).map(function (k) {
    var c = endingSoonCourses[k];
    return "  • " + c.name + " (BG: " + c.bg + " — còn " + c.count + " HV chưa TN)";
  });
  var overList = Object.keys(overdueCourses).slice(0, 8).map(function (k) {
    var c = overdueCourses[k];
    return "  • " + c.name + " (BG: " + c.bg + " — còn " + c.count + " HV chưa TN)";
  });

  var fmtM = function (n) { return (Math.round(n / 100000) / 10).toLocaleString("vi-VN") + " tr"; };
  var lines = [
    "📊 BẢN TIN ĐIỀU HÀNH - TRƯỜNG TCN TỔNG HỢP ASEAN",
    "🕒 Thời điểm: " + dateStr,
    "────────────────────────",
    "👥 Tổng học viên: " + total + " HV (" + (tableRes.courses ? tableRes.courses.length : 0) + " khóa)",
    "🎓 Đã Tốt nghiệp: " + gradCount + " HV (" + (total ? ((gradCount / total) * 100).toFixed(1) : 0) + "%)",
    "🏆 Đã Đạt Sát hạch: " + shDatCount + " HV (" + (total ? ((shDatCount / total) * 100).toFixed(1) : 0) + "%)",
    "⏸️ Bảo lưu / Rút HS: " + pausedCount + " HV",
    "💰 Tổng thu ghi nhận: HP " + fmtM(totalPaidHp) + " | Lệ phí SH " + fmtM(totalPaidLpsh),
    "📌 Hồ sơ thiếu SĐT/Đầu mối: " + missingContact + " HV",
    "",
    "📅 KHÓA SẮP BẾ GIẢNG (7 ngày tới): " + soonList.length + " khóa"
  ];
  if (soonList.length) lines = lines.concat(soonList);
  lines.push("");
  lines.push("⚠️ KHÓA QUÁ HẠN BẾ GIẢNG CHƯA XONG TN: " + Object.keys(overdueCourses).length + " khóa");
  if (overList.length) lines = lines.concat(overList);

  return { subject: "[ASEAN] Bản tin Điều hành Đào tạo - " + dateStr, text: lines.join("\n") };
}

function sendExecutiveDigestNow(authUser, isScheduled) {
  if (!isScheduled && !isMaiTruongAn_(authUser)) {
    return { success: false, message: "Chỉ tài khoản Quản trị viên ('maitruongan') mới có quyền gửi báo cáo điều hành." };
  }
  try {
    var cfg = getDigestConfigInternal_();
    if (!cfg.telegramBotToken && !cfg.emailRecipients) {
      return { success: false, message: "Chưa nhập Telegram Bot Token / Chat ID hoặc Email nhận báo cáo." };
    }
    var report = buildExecutiveDigestReport_();
    var sentChannels = [];
    var errors = [];

    if (cfg.telegramBotToken && cfg.telegramChatId) {
      try {
        var tgResp = UrlFetchApp.fetch("https://api.telegram.org/bot" + cfg.telegramBotToken + "/sendMessage", {
          method: "post",
          contentType: "application/json",
          payload: JSON.stringify({ chat_id: cfg.telegramChatId, text: report.text }),
          muteHttpExceptions: true
        });
        if (tgResp.getResponseCode() >= 200 && tgResp.getResponseCode() < 300) {
          sentChannels.push("Telegram");
        } else {
          errors.push("Telegram lỗi HTTP " + tgResp.getResponseCode() + ": " + tgResp.getContentText().slice(0, 120));
        }
      } catch (eTg) {
        errors.push("Telegram: " + eTg.toString());
      }
    }

    if (cfg.emailRecipients) {
      try {
        MailApp.sendEmail({
          to: cfg.emailRecipients,
          subject: report.subject,
          body: report.text
        });
        sentChannels.push("Email");
      } catch (eEm) {
        errors.push("Email: " + eEm.toString());
      }
    }

    addActivityLog(
      isScheduled ? "Hệ thống Auto-Digest" : "Mai Trường An (maitruongan)",
      "SEND_EXECUTIVE_DIGEST",
      "Gửi qua: " + (sentChannels.join(", ") || "Không thành công") + (errors.length ? (" | Lỗi: " + errors.join("; ")) : "")
    );

    if (!sentChannels.length) {
      return { success: false, message: errors.join(" | ") || "Không gửi được qua kênh nào." };
    }
    return {
      success: true,
      channels: sentChannels,
      warnings: errors,
      preview: report.text
    };
  } catch (e) {
    return { success: false, message: e.toString() };
  }
}

/** Hàm chạy tự động theo lịch Báo cáo điều hành */
function scheduledExecutiveDigest() {
  sendExecutiveDigestNow({ username: "maitruongan", user: "Hệ thống Auto-Digest" }, true);
}

/** 4. CỔNG HỌC VIÊN TỰ TRA CỨU CÔNG KHAI BẰNG CCCD + NGÀY SINH (CHỐNG DÒ TỰ ĐỘNG) */
function lookupStudentProfileByCccdDob(cccdInput, dobInput) {
  try {
    var rawCccd = safeTrim_(cccdInput).replace(/\D/g, "");
    var rawDob = safeTrim_(dobInput);
    if (!rawCccd || rawCccd.length < 9) {
      return { success: false, message: "Vui lòng nhập đúng số CCCD/CMND (từ 9 đến 12 chữ số)." };
    }
    if (!rawDob) {
      return { success: false, message: "Vui lòng nhập ngày sinh để xác thực hồ sơ." };
    }

    // Chống dò tự động: tối đa 12 lần thử sai / 10 phút cho mỗi số CCCD
    var cache = CacheService.getScriptCache();
    var rlKey = "STU_LOOKUP_RL_" + rawCccd;
    var tries = parseInt(cache.get(rlKey) || "0", 10) || 0;
    if (tries >= 12) {
      return { success: false, message: "Tra cứu sai quá nhiều lần. Vui lòng thử lại sau 10 phút." };
    }

    // Chuẩn hóa ngày sinh người dùng nhập (hỗ trợ dd/mm/yyyy, dd-mm-yyyy, yyyy-mm-dd)
    var normDob = function (val) {
      var s = safeTrim_(val);
      if (!s) return "";
      var iso = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
      if (iso) {
        return ("0" + iso[3]).slice(-2) + "/" + ("0" + iso[2]).slice(-2) + "/" + iso[1];
      }
      var dmy = s.match(/^(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{4})$/);
      if (dmy) {
        return ("0" + dmy[1]).slice(-2) + "/" + ("0" + dmy[2]).slice(-2) + "/" + dmy[3];
      }
      return s;
    };
    var targetDob = normDob(rawDob);
    var cccdNoZero = rawCccd.replace(/^0+/, "");

    var ss = getSS_();
    var sh = ss.getSheetByName(CONFIG.SHEET_NAME);
    if (!sh || sh.getLastRow() < 2) {
      return { success: false, message: "Chưa có dữ liệu học viên." };
    }

    var cccdRng = sh.getRange(2, COL.SO_CMT + 1, sh.getLastRow() - 1, 1);
    var matches = cccdRng.createTextFinder(rawCccd).matchEntireCell(true).findAll();
    if ((!matches || !matches.length) && cccdNoZero && cccdNoZero !== rawCccd) {
      matches = cccdRng.createTextFinder(cccdNoZero).matchEntireCell(true).findAll();
    }
    if ((!matches || !matches.length) && rawCccd.length === 11 && rawCccd.charAt(0) !== "0") {
      matches = cccdRng.createTextFinder("0" + rawCccd).matchEntireCell(true).findAll();
    }

    var matchedMaHV = "";
    if (matches && matches.length > 0) {
      // Nếu học viên có nhiều khóa học -> ưu tiên hồ sơ mới nhất (dòng dưới cùng) khớp đúng ngày sinh
      for (var i = matches.length - 1; i >= 0; i--) {
        var rIdx = matches[i].getRow();
        var rowVals = sh.getRange(rIdx, 1, 1, 6).getDisplayValues()[0];
        var rowDob = normDob(rowVals[COL.NGAY_SINH]);
        if (rowDob && rowDob === targetDob) {
          matchedMaHV = safeTrim_(rowVals[COL.MA_HV]);
          break;
        }
      }
    }

    if (!matchedMaHV) {
      cache.put(rlKey, String(tries + 1), 600);
      return { success: false, message: "Không tìm thấy hồ sơ khớp cả số CCCD và Ngày sinh. Vui lòng kiểm tra lại!" };
    }

    cache.remove(rlKey);
    return getStudentProfile(matchedMaHV);
  } catch (e) {
    return { success: false, message: "Lỗi tra cứu hồ sơ: " + e.toString() };
  }
}


