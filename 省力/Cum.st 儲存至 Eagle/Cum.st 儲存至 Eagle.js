// ==UserScript==
// @name         Cum.st Save to Eagle
// @name:zh-TW   Cum.st 儲存至 Eagle
// @name:ja      Cum.stの画像を直接Eagleに保存
// @name:en      Cum.st Save to Eagle
// @name:de      Cum.st-Bilder direkt in Eagle speichern
// @name:es      Guardar imágenes de Cum.st directamente en Eagle
// @description  Intercept download button on Cum.st post pages and save media directly to Eagle
// @description:zh-TW 攔截 Cum.st 作品頁的下載按鈕，改為直接儲存到 Eagle
// @description:ja Cum.stの投稿ページのダウンロードボタンを傍受し、Eagleに直接保存します
// @description:en Intercept the download button on Cum.st posts and save media directly to Eagle
// @description:de Abfangen des Download-Buttons auf Cum.st und Speichern in Eagle
// @description:es Intercepta el botón de descarga en Cum.st y guarda en Eagle
//
// @author       Max
// @namespace    https://github.com/Max46656/EverythingInGreasyFork/tree/main/%E7%9C%81%E5%8A%9B/Cum.st%20%E5%84%B2%E5%AD%98%E8%87%B3%20Eagle
// @license      MPL2.0
//
// @version      1.0.0
// @match        https://cum.st/creators/*/*/post/*
// @icon         https://t2.gstatic.com/faviconV2?client=SOCIAL&type=FAVICON&fallback_opts=TYPE,SIZE,URL&url=http://tw.eagle.cool&size=64
// @grant        GM_registerMenuCommand
// @grant        GM_xmlhttpRequest
// @grant        GM.getValue
// @grant        GM.setValue
// @grant        GM_notification
// @run-at       document-end
// ==/UserScript==

/**
 * Eagle API 客戶端
 * 負責與本機 Eagle 通訊、重試與資料夾列表
 */
class EagleClient {
  /**
   * 將圖片或檔案加入 Eagle（失敗時重試）
   * @param {string} urlOrBase64 - 圖片網址或 base64 data URL
   * @param {string} name - 檔案名稱
   * @param {string|string[]} folderId - 目標資料夾 ID
   * @param {number} [retryDelay=3000] - 重試間隔（毫秒）
   * @returns {Promise<boolean>} 是否最終成功
   */
  async save(urlOrBase64, name, folderId = [], retryDelay = 3000) {
    const data = {
      url: urlOrBase64,
      name,
      folderId: Array.isArray(folderId) ? folderId : [folderId],
      tags: [],
      website: location.href,
      headers: { referer: "https://cum.st/" }
    };

    const sendRequest = () => new Promise((resolve) => {
      if (!document || !document.title) {
        console.warn(`[${GM_info.script.name}] 分頁已關閉，停止 Eagle 儲存重試`);
        resolve(false);
        return;
      }

      GM_xmlhttpRequest({
        url: "http://localhost:41595/api/item/addFromURL",
        method: "POST",
        headers: { "Content-Type": "application/json" },
        data: JSON.stringify(data),
        timeout: 8000,
        onload: (r) => {
          if (r.status >= 200 && r.status < 300) {
            console.log(`[${GM_info.script.name}] ✓ 已新增: ${name}`);
            resolve(true);
          } else {
            console.warn(`[${GM_info.script.name}] Eagle 回應非 2xx: ${r.status} ${r.statusText || ""}`);
            resolve(false);
          }
        },
        onerror: (err) => {
          console.error(`[${GM_info.script.name}] 網路錯誤:`, err);
          resolve(false);
        },
        ontimeout: () => {
          console.warn(`[${GM_info.script.name}] 請求超時`);
          resolve(false);
        }
      });
    });

    while (true) {
      const ok = await sendRequest();
      if (ok) break;
      await new Promise((r) => setTimeout(r, retryDelay));
    }
    return true;
  }

  /**
   * 嘗試開啟 Eagle App
   * @returns {Promise<boolean>}
   */
  async openEagle() {
    window.open("eagle://open", "_self");

    const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

    const checkEagleStatus = () => new Promise((resolve) => {
      GM_xmlhttpRequest({
        url: "http://localhost:41595/api/library/info",
        method: "GET",
        timeout: 100,
        onload: (res) => resolve(res.status),
        onerror: () => resolve(0),
        ontimeout: () => resolve(0)
      });
    });

    let attempts = 0;
    const maxAttempts = 120;

    while (attempts < maxAttempts) {
      const status = await checkEagleStatus();
      if (status === 200) {
        console.info(`[${GM_info.script.name}] Eagle App 已就緒`);
        return true;
      }
      await sleep(500);
      attempts++;
    }

    console.error(`[${GM_info.script.name}] Eagle App 啟動逾時`);
    return false;
  }

  /**
   * 取得 Eagle 資料夾列表（含巢狀）
   * @returns {Promise<Array<{id: string, name: string}>>}
   */
  async getFolderList() {
    return new Promise((resolve) => {
      GM_xmlhttpRequest({
        url: "http://localhost:41595/api/folder/list",
        method: "GET",
        onload: (res) => {
          try {
            const folders = JSON.parse(res.responseText).data || [];
            const list = [];
            const appendFolder = (f, prefix = "") => {
              list.push({ id: f.id, name: prefix + f.name });
              if (f.children && f.children.length) {
                f.children.forEach((c) => appendFolder(c, "└── " + prefix));
              }
            };
            folders.forEach((f) => appendFolder(f));
            resolve(list);
          } catch (e) {
            console.error(`[${GM_info.script.name}] 解析資料夾列表失敗`, e);
            resolve([]);
          }
        },
        onerror: async () => {
          await this.openEagle();
          resolve([]);
        },
        ontimeout: async () => {
          await this.openEagle();
          resolve([]);
        }
      });
    });
  }
}

/**
 * 多語系
 */
class Localization {
  constructor() {
    this.translations = {
      "Eagle 資料夾：": {
        "zh-TW": "Eagle 資料夾：",
        "ja": "Eagle フォルダー：",
        "en": "Eagle Folder:",
        "de": "Eagle Ordner:",
        "es": "Carpeta de Eagle:"
      },
      "儲存到 Eagle": {
        "zh-TW": "儲存到 Eagle",
        "ja": "Eagle に保存",
        "en": "Save to Eagle",
        "de": "In Eagle speichern",
        "es": "Guardar en Eagle"
      },
      "已儲存到 Eagle": {
        "zh-TW": "已儲存到 Eagle",
        "ja": "Eagle に保存しました",
        "en": "Saved to Eagle",
        "de": "In Eagle gespeichert",
        "es": "Guardado en Eagle"
      },
      "請檢查 Eagle 程式是否正常運行、沒有當機、已開啟「瀏覽器擴充功能支援」": {
        "zh-TW": "✕ 請檢查 Eagle 程式是否正常運行、沒有當機、已開啟「瀏覽器擴充功能支援」",
        "ja": "✕ Eagle アプリが正常に動作しているか確認してください",
        "en": "✕ Please check if Eagle is running and Browser Extension Support is enabled",
        "de": "✕ Bitte prüfen Sie, ob Eagle läuft und die Browser-Erweiterungsunterstützung aktiviert ist",
        "es": "✕ Comprueba que Eagle esté en ejecución y el soporte de extensiones activado"
      },
      "選擇資料夾": {
        "zh-TW": "選擇 Eagle 資料夾",
        "ja": "Eagle フォルダーを選択",
        "en": "Select Eagle Folder",
        "de": "Eagle-Ordner auswählen",
        "es": "Seleccionar carpeta de Eagle"
      }
    };

    this.supportedLanguages = ["zh-TW", "ja", "en", "de", "es"];
    this.detectBrowserLanguage();
  }

  detectBrowserLanguage() {
    let detected;
    if (navigator.languages && navigator.languages.length > 0) {
      for (const lang of navigator.languages) {
        const normalized = this.normalizeLanguage(lang);
        if (this.supportedLanguages.includes(normalized)) {
          detected = normalized;
          break;
        }
      }
    } else if (navigator.language) {
      const normalized = this.normalizeLanguage(navigator.language);
      if (this.supportedLanguages.includes(normalized)) {
        detected = normalized;
      }
    }
    this.currentLanguage = detected || "zh-TW";
  }

  normalizeLanguage(lang) {
    lang = lang.toLowerCase();
    if (lang.startsWith("zh")) return "zh-TW";
    return lang.split("-")[0];
  }

  get(key) {
    const dict = this.translations[key];
    if (!dict) return key;
    return dict[this.currentLanguage] || dict["zh-TW"] || key;
  }
}

/**
 * 主邏輯：攔截 a[download] 並存入 Eagle
 */
class CumstEagleUI {
  constructor() {
    this.eagle = new EagleClient();
    this.i18n = new Localization();
    this.folderSelectId = "eagle-folder-select-cumst";
    this.isSaving = false;
    this.init();
  }

  async init() {
    this.registerMenu();
    this.bindDownloadIntercept();
    await this.addFolderSelect();
    this.observeDomChange();
    console.log(`[${GM_info.script.name}] 已初始化`);
  }

  /**
   * 註冊選單
   */
  registerMenu() {
    GM_registerMenuCommand(this.i18n.get("選擇資料夾"), async () => {
      await this.refreshFolderSelect(true);
    });
  }

  /**
   * 事件委派：攔截 a[download] 點擊
   * 注意：href / download 會隨目前瀏覽的 attachment 動態改變
   */
  bindDownloadIntercept() {
    document.addEventListener("click", async (event) => {
      const target = event.target.closest("a[download]");
      if (!target) return;

      if (!target.href || !target.href.includes("cdn.cum.st") && !target.href.includes("cum.st")) {
      }

      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();

      if (this.isSaving) {
        console.log(`[${GM_info.script.name}] 正在儲存中，忽略重複點擊`);
        return;
      }

      await this.saveCurrentDownload(target);
    }, true);
  }

  /**
   * 從 a[download] 取得當前媒體並存入 Eagle
   * @param {HTMLAnchorElement} anchor
   */
  async saveCurrentDownload(anchor) {
    this.isSaving = true;
    try {
      const url = anchor.href;
      let name = document.querySelector('head meta[property="og:description"]').content;

      if (!name) {
        const title = document.title?.replace(/\s*[·|].*$/, "").trim() || "Cumst Post";
        const extMatch = url.match(/\.(jpe?g|png|gif|webp|avif|mp4|webm|mov)(?:\?|$)/i);
        const ext = extMatch ? extMatch[1].toLowerCase() : "jpg";
        name = `${title}.${ext}`;
      }

      // 清理可能過長的檔名
      name = name.replace(/[\\/:*?"<>|]/g, "_").slice(0, 200);

      let folderId = await GM.getValue("eagle_last_folder", "");
      const select = document.getElementById(this.folderSelectId);
      if (select && select.value) {
        folderId = select.value;
        await GM.setValue("eagle_last_folder", folderId);
      }

      console.log(`[${GM_info.script.name}] 準備儲存: ${name}`);
      console.log(`[${GM_info.script.name}] URL: ${url.slice(0, 120)}...`);

      await this.eagle.save(url, name, folderId ? [folderId] : []);

      if (typeof GM_notification === "function") {
        GM_notification({
          text: `${this.i18n.get("已儲存到 Eagle")}: ${name}`,
          title: GM_info.script.name,
          timeout: 2500
        });
      }

      // 短暫視覺回饋：改變按鈕透明度
      const originalOpacity = anchor.style.opacity;
      anchor.style.opacity = "1";
      anchor.style.outline = "2px solid #4ade80";
      setTimeout(() => {
        anchor.style.opacity = originalOpacity;
        anchor.style.outline = "";
      }, 800);
    } catch (err) {
      console.error(`[${GM_info.script.name}] 儲存失敗:`, err);
    } finally {
      this.isSaving = false;
    }
  }

  /**
   * 在下載按鈕附近插入資料夾選擇器
   */
  async addFolderSelect() {
    const downloadBtn = document.querySelector("a[download]");
    if (!downloadBtn) {
      // 頁面可能尚未渲染完成，稍後由 observer 重試
      return;
    }

    if (document.getElementById(this.folderSelectId)) return;

    const wrapper = document.createElement("div");
    wrapper.id = "eagle-folder-wrapper-cumst";
    wrapper.style.cssText = `
      position: fixed;
      bottom: 20px;
      right: 20px;
      z-index: 99999;
      background: rgba(0,0,0,0.75);
      backdrop-filter: blur(8px);
      padding: 10px 14px;
      border-radius: 10px;
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: 13px;
      color: #fff;
      box-shadow: 0 4px 20px rgba(0,0,0,0.4);
    `;

    const label = document.createElement("label");
    label.textContent = this.i18n.get("Eagle 資料夾：");
    label.htmlFor = this.folderSelectId;
    label.style.whiteSpace = "nowrap";

    const select = document.createElement("select");
    select.id = this.folderSelectId;
    select.style.cssText = `
      padding: 4px 8px;
      border-radius: 6px;
      border: 1px solid #555;
      background: #1a1a1a;
      color: #eee;
      max-width: 220px;
      font-size: 13px;
    `;

    const warning = document.createElement("div");
    warning.id = "eagle-folder-timeout-warning-cumst";
    warning.textContent = this.i18n.get("請檢查 Eagle 程式是否正常運行、沒有當機、已開啟「瀏覽器擴充功能支援」");
    warning.style.cssText = `
      color: #f59e0b;
      font-size: 12px;
      margin-top: 6px;
      display: none;
      max-width: 280px;
    `;

    wrapper.appendChild(label);
    wrapper.appendChild(select);
    document.body.appendChild(wrapper);
    document.body.appendChild(warning);

    // 讓 warning 跟著 wrapper
    warning.style.position = "fixed";
    warning.style.bottom = "70px";
    warning.style.right = "20px";
    warning.style.zIndex = "99999";
    warning.style.background = "rgba(0,0,0,0.85)";
    warning.style.padding = "8px 12px";
    warning.style.borderRadius = "8px";

    await this.refreshFolderSelect();
  }

  /**
   * 重新載入資料夾列表
   * @param {boolean} [forceShowWarning=false]
   */
  async refreshFolderSelect(forceShowWarning = false) {
    const select = document.getElementById(this.folderSelectId);
    const warning = document.getElementById("eagle-folder-timeout-warning-cumst");
    if (!select) {
      await this.addFolderSelect();
      return;
    }

    select.innerHTML = "";
    const loadingOpt = document.createElement("option");
    loadingOpt.textContent = "Loading...";
    select.appendChild(loadingOpt);

    const fetchWithRetry = async () => {
      while (true) {
        try {
          const folders = await Promise.race([
            this.eagle.getFolderList(),
            new Promise((_, reject) => setTimeout(() => reject(new Error("TIMEOUT")), 2500))
          ]);

          if (warning) warning.style.display = "none";
          return folders;
        } catch (err) {
          if (warning) warning.style.display = "block";
          console.warn(`[${GM_info.script.name}] 取得資料夾失敗，3 秒後重試`, err);
          await new Promise((r) => setTimeout(r, 3000));
        }
      }
    };

    const folders = await fetchWithRetry();
    select.innerHTML = "";

    const emptyOpt = document.createElement("option");
    emptyOpt.value = "";
    emptyOpt.textContent = "(Root / 不指定)";
    select.appendChild(emptyOpt);

    const lastFolderId = await GM.getValue("eagle_last_folder", "");

    folders.forEach((f) => {
      const option = document.createElement("option");
      option.value = f.id;
      option.textContent = f.name;
      if (f.id === lastFolderId) option.selected = true;
      select.appendChild(option);
    });

    select.addEventListener("change", async () => {
      await GM.setValue("eagle_last_folder", select.value);
    });
  }

  /**
   * 監聽 DOM 變化（SPA / attachment 切換時下載按鈕可能重建）
   */
  observeDomChange() {
    let debounceTimer = null;
    const observer = new MutationObserver(() => {
      clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        if (!document.getElementById(this.folderSelectId)) {
          this.addFolderSelect();
        }
      }, 400);
    });

    observer.observe(document.body, {
      childList: true,
      subtree: true
    });
  }
}

new CumstEagleUI();
