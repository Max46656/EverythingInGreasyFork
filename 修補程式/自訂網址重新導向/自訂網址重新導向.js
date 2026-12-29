// ==UserScript==
// @name         自訂網址重新導向
// @name:en      Custom URL Redirect
// @name:ja      カスタムURLリダイレクト
// @name:de      Benutzerdefinierte URL-Umleitung
// @name:uk      Кастомне перенаправлення URL
// @description  以正規表達式自訂網址轉換規則，並依序套用符合的規則。內建常見手機版路徑模式（如 m.、/mobile/），可自動將手機版網址改為電腦版；亦可自行新增規則處理任意網址替換。支援網域黑名單與 SPA 路由。
// @description:en Define custom URL rewrite rules with regular expressions and apply matching rules in order. Includes built-in mobile path patterns (e.g. m., /mobile/) so mobile URLs can be redirected to desktop versions; you can also add your own rules for any URL transformation. Supports domain blacklist and SPA routing.
// @description:ja 正規表現でカスタムURL変換ルールを定義し、一致するルールを順に適用します。m. や /mobile/ など一般的なモバイル版パスを内蔵し、モバイルURLをデスクトップ版へ自動リダイレクト可能。任意のURL置換ルールも追加できます。ドメインブラックリストとSPAルーティングに対応。
// @description:de Definieren Sie benutzerdefinierte URL-Umschreiberegeln mit regulären Ausdrücken und wenden Sie passende Regeln der Reihe nach an. Enthält eingebaute Mobilpfad-Muster (z. B. m., /mobile/), sodass Mobil-URLs zur Desktop-Version umgeleitet werden können; eigene Regeln für beliebige URL-Transformationen sind ebenfalls möglich. Unterstützt Domain-Blacklist und SPA-Routing.
// @description:uk Визначайте власні правила перетворення URL за допомогою регулярних виразів і застосовуйте відповідні правила послідовно. Вбудовані поширені шляхи мобільної версії (напр. m., /mobile/) дозволяють автоматично перенаправляти мобільні URL на десктопну версію; також можна додавати власні правила для будь-яких замін. Підтримує чорний список доменів і SPA-маршрутизацію.
//
// @author       Max
// @namespace    https://github.com/Max46656/EverythingInGreasyFork/tree/main/%E4%BF%AE%E8%A3%9C%E7%A8%8B%E5%BC%8F/Mobile%20to%20Desktop%20URL%20Redirect
// @supportURL   https://github.com/Max46656/EverythingInGreasyFork/issues/new?template=bug_report.yml&labels=bug,userscript&title=%5B%E6%89%8B%E6%A9%9F%E7%89%88%E7%B6%B2%E5%9D%80%E9%87%8D%E6%96%B0%E5%B0%8E%E5%90%91%E5%88%B0%E9%9B%BB%E8%85%A6%E7%89%88%5D%20%E5%95%8F%E9%A1%8C%E5%9B%9E%E5%A0%B1
// @license      MPL2.0
//
// @version      2.1.1
// @match        *://*/*
// @icon         https://cdn-icons-png.flaticon.com/512/3559/3559356.png
// @grant        GM_xmlhttpRequest
// @grant        GM_registerMenuCommand
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_info
// @run-at       document-start
// @require      https://update.greasyfork.org/scripts/569411/1824218/SPA%20%E5%8B%95%E6%85%8B%E8%B7%AF%E7%94%B1%E7%9B%A3%E8%81%BD%E5%99%A8.js
// @downloadURL https://update.greasyfork.org/scripts/548125/%E6%89%8B%E6%A9%9F%E7%89%88%E7%B6%B2%E5%9D%80%E9%87%8D%E6%96%B0%E5%B0%8E%E5%90%91%E5%88%B0%E9%9B%BB%E8%85%A6%E7%89%88.user.js
// @updateURL https://update.greasyfork.org/scripts/548125/%E6%89%8B%E6%A9%9F%E7%89%88%E7%B6%B2%E5%9D%80%E9%87%8D%E6%96%B0%E5%B0%8E%E5%90%91%E5%88%B0%E9%9B%BB%E8%85%A6%E7%89%88.meta.js
// ==/UserScript==
// @icon from Smashicons

const LOG_PREFIX = `[${GM_info.script.name}]`;

/**
 * 規則管理器
 *
 * 儲存格式維持物件：{ [selector]: { match, replace } }
 * - selector：正規表達式字串，用來測試目前 hostname 或完整 URL
 * - 舊資料以 hostname 為 key 的規則可直接沿用（hostname 字串本身即可當正則使用）
 * - 多條符合時，依 Object.entries 順序依序套用
 */
class SwitcherRuleManager {
    constructor() {
        this.blacklist = Array.isArray(GM_getValue("blacklist", []))
            ? GM_getValue("blacklist", [])
            : [];
        const stored = GM_getValue("customRules", {});
        this.customRules = stored && typeof stored === "object" && !Array.isArray(stored)
            ? stored
            : {};
    }

    saveBlacklist() {
        GM_setValue("blacklist", this.blacklist);
    }

    saveCustomRules() {
        GM_setValue("customRules", this.customRules);
    }

    addToBlacklist(hostname) {
        if (!hostname) return false;
        if (!this.blacklist.includes(hostname)) {
            this.blacklist.push(hostname);
            this.saveBlacklist();
            return true;
        }
        return false;
    }

    removeFromBlacklist(hostname) {
        if (!hostname) return false;
        const nextList = this.blacklist.filter((domain) => domain !== hostname);
        if (nextList.length !== this.blacklist.length) {
            this.blacklist = nextList;
            this.saveBlacklist();
            return true;
        }
        return false;
    }

    isBlacklisted(hostname) {
        return Boolean(hostname && this.blacklist.includes(hostname));
    }

    /**
     * 新增或更新規則（以 selector 為 key）
     * @param {string} selector - 正規表達式字串（可對 hostname 或完整 URL 測試）
     * @param {{match: string, replace: string}} rule
     */
    upsertCustomRule(selector, rule) {
        if (!selector || !rule) return;
        this.customRules[selector] = {
            match: rule.match ?? "",
            replace: rule.replace ?? ""
        };
        this.saveCustomRules();
    }

    /**
     * 刪除規則
     * @param {string} selector
     * @returns {boolean}
     */
    deleteCustomRule(selector) {
        if (!selector || !this.customRules[selector]) return false;
        delete this.customRules[selector];
        this.saveCustomRules();
        return true;
    }

    /**
     * 取得所有規則（依儲存順序）
     * @returns {Array<{selector: string, match: string, replace: string}>}
     */
    getAllCustomRules() {
        return Object.entries(this.customRules).map(([selector, rule]) => ({
            selector,
            match: rule?.match ?? "",
            replace: rule?.replace ?? ""
        }));
    }

    /**
     * 取得目前網址／hostname 符合的規則（依 Object.entries 順序）
     * selector 會對 hostname 與完整 URL 各測試一次
     * @param {string} url
     * @param {string} hostname
     * @returns {Array<{selector: string, match: string, replace: string}>}
     */
    getMatchingRules(url, hostname) {
        const matched = [];
        for (const [selector, rule] of Object.entries(this.customRules)) {
            if (!selector) continue;
            try {
                const re = new RegExp(selector, "i");
                if (re.test(hostname) || re.test(url)) {
                    matched.push({
                        selector,
                        match: rule?.match ?? "",
                        replace: rule?.replace ?? ""
                    });
                }
            } catch (err) {
                console.warn(`${LOG_PREFIX} 無效的規則 selector，已略過: ${selector}`, err);
            }
        }
        return matched;
    }
}

/**
 * 設定介面
 */
class DesktopSwitcherUI {
    constructor(switcher, ruleManager) {
        this.switcher = switcher;
        this.ruleManager = ruleManager;
        this.menuId = "desktopSwitcherMenu";
    }

    get i18n() {
        return {
            "zh-TW": {
                title: "電腦版重新導向設定",
                currentHost: "目前網域：",
                blacklistSection: "黑名單管理",
                addCurrentBlacklist: "將目前網域加入黑名單",
                removeCurrentBlacklist: "從黑名單移除目前網域",
                emptyBlacklist: "黑名單目前為空。",
                remove: "移除",
                customRulesSection: "自訂規則列表",
                noCustomRules: "尚無自訂規則。",
                addRuleSection: "新增自訂規則",
                selector: "選擇器（Regex，對 hostname 或完整 URL）：",
                matchPattern: "比對模式（Regex 字串）：",
                replaceValue: "替換字串：",
                addRule: "新增規則",
                save: "儲存",
                delete: "刪除",
                invalidRegex: "無效的正則表達式",
                missingFields: "請填寫選擇器、比對模式與替換字串"
            },
            en: {
                title: "Desktop Redirect Settings",
                currentHost: "Current Host:",
                blacklistSection: "Blacklist",
                addCurrentBlacklist: "Add Current Host to Blacklist",
                removeCurrentBlacklist: "Remove Current Host from Blacklist",
                emptyBlacklist: "Blacklist is empty.",
                remove: "Remove",
                customRulesSection: "Custom Rules",
                noCustomRules: "No custom rules configured.",
                addRuleSection: "Add Custom Rule",
                selector: "Selector (Regex for hostname or full URL):",
                matchPattern: "Match Pattern (Regex String):",
                replaceValue: "Replacement String:",
                addRule: "Add Rule",
                save: "Save",
                delete: "Delete",
                invalidRegex: "Invalid regular expression",
                missingFields: "Please fill in selector, match pattern and replacement string"
            }
        };
    }

    getLanguage() {
        const lang = (navigator.language || navigator.userLanguage || "en").toLowerCase();
        return lang.startsWith("zh") ? "zh-TW" : "en";
    }

    getMenuTitle() {
        return this.i18n[this.getLanguage()].title;
    }

    /**
     * 驗證正則字串是否合法
     * @param {string} matchString
     * @param {boolean} [allowEmpty=false]
     * @returns {boolean}
     */
    validatePattern(matchString, allowEmpty = false) {
        const t = this.i18n[this.getLanguage()];
        if (!matchString || !String(matchString).trim()) {
            if (allowEmpty) return true;
            alert(t.missingFields);
            return false;
        }
        try {
            new RegExp(matchString);
            return true;
        } catch (err) {
            alert(`${t.invalidRegex}: ${matchString}`);
            return false;
        }
    }

    toggleMenu() {
        const existing = document.getElementById(this.menuId);
        if (existing) {
            existing.remove();
            return;
        }
        this.createMenuElement();
    }

    createMenuElement() {
        const t = this.i18n[this.getLanguage()];
        const currentHost = window.location.hostname;

        const container = document.createElement("div");
        container.id = this.menuId;
        container.style.cssText = [
            "position:fixed",
            "top:10px",
            "right:10px",
            "background:rgb(36,36,36)",
            "color:rgb(204,204,204)",
            "border:1px solid rgb(80,80,80)",
            "padding:10px",
            "z-index:2147483647",
            "width:400px",
            "max-width:92vw",
            "box-shadow:0 0 12px rgba(0,0,0,0.6)"
        ].join(";");

        container.innerHTML = `
            <style>
                #${this.menuId} .ds-scroll {
                    overflow-y: auto;
                    max-height: 80vh;
                    font-family: system-ui, -apple-system, sans-serif;
                    font-size: 13px;
                }
                #${this.menuId} input:not([type="checkbox"]),
                #${this.menuId} select,
                #${this.menuId} button {
                    background: rgb(50, 50, 50);
                    color: rgb(204, 204, 204);
                    border: 1px solid rgb(80, 80, 80);
                    margin: 5px 0;
                    padding: 6px 8px;
                    width: 100%;
                    box-sizing: border-box;
                    border-radius: 3px;
                }
                #${this.menuId} button {
                    cursor: pointer;
                }
                #${this.menuId} button:hover {
                    background: rgb(70, 70, 70);
                }
                #${this.menuId} label {
                    margin-top: 6px;
                    display: block;
                }
                #${this.menuId} .ds-header {
                    display: flex;
                    justify-content: space-between;
                    align-items: center;
                    margin-bottom: 8px;
                }
                #${this.menuId} .ds-header h3 {
                    margin: 0;
                    font-size: 15px;
                }
                #${this.menuId} .ds-close {
                    width: auto;
                    padding: 4px 10px;
                    margin: 0;
                }
                #${this.menuId} .ds-meta {
                    font-size: 12px;
                    color: rgb(165, 165, 165);
                    margin-bottom: 8px;
                    word-break: break-all;
                }
                #${this.menuId} .ds-row-inline {
                    display: flex;
                    gap: 6px;
                }
                #${this.menuId} .ds-row-inline button {
                    flex: 1;
                }
                #${this.menuId} .ds-list-item {
                    display: flex;
                    justify-content: space-between;
                    align-items: center;
                    background: rgb(46, 46, 46);
                    border: 1px solid rgb(70, 70, 70);
                    border-radius: 3px;
                    padding: 5px 8px;
                    margin: 4px 0;
                    gap: 8px;
                }
                #${this.menuId} .ds-list-item span {
                    word-break: break-all;
                }
                #${this.menuId} .ds-mini-btn {
                    width: auto;
                    padding: 3px 8px;
                    margin: 0;
                    font-size: 12px;
                }
                #${this.menuId} .ds-rule-header {
                    cursor: pointer;
                    background: rgb(50, 50, 50);
                    padding: 6px 8px;
                    margin: 5px 0;
                    border-radius: 3px;
                    word-break: break-all;
                }
                #${this.menuId} .ds-rule-body {
                    padding: 6px 8px;
                    border: 1px solid rgb(80, 80, 80);
                    border-radius: 3px;
                    margin-bottom: 6px;
                }
                #${this.menuId} h4 {
                    margin: 12px 0 6px;
                    font-size: 13px;
                    border-bottom: 1px solid rgb(65, 65, 65);
                    padding-bottom: 3px;
                }
            </style>
            <div class="ds-scroll">
                <div class="ds-header">
                    <h3>${t.title}</h3>
                    <button id="dsCloseMenu" class="ds-close">✕</button>
                </div>
                <div class="ds-meta">${t.currentHost} <strong>${currentHost}</strong></div>

                <h4>${t.blacklistSection}</h4>
                <div class="ds-row-inline">
                    <button id="dsAddCurrentBlacklist">${t.addCurrentBlacklist}</button>
                    <button id="dsRemoveCurrentBlacklist">${t.removeCurrentBlacklist}</button>
                </div>
                <div id="dsBlacklistContainer"></div>

                <div id="dsRulesContainer"></div>

                <h4>${t.addRuleSection}</h4>
                <label>${t.selector}</label>
                <input type="text" id="dsNewSelector" value="${currentHost}" placeholder="m\\.example\\.com 或 ^m\\.">
                <label>${t.matchPattern}</label>
                <input type="text" id="dsNewMatch" placeholder="://m\\.">
                <label>${t.replaceValue}</label>
                <input type="text" id="dsNewReplace" placeholder="://">
                <button id="dsAddRuleBtn">${t.addRule}</button>
            </div>
        `;

        const targetRoot = document.body || document.documentElement;
        targetRoot.appendChild(container);

        this.renderBlacklist();
        this.renderRules();

        document.getElementById("dsCloseMenu").addEventListener("click", () => {
            container.remove();
        });

        document.getElementById("dsAddCurrentBlacklist").addEventListener("click", () => {
            this.switcher.addBlacklist();
            this.renderBlacklist();
        });

        document.getElementById("dsRemoveCurrentBlacklist").addEventListener("click", () => {
            this.switcher.removeBlacklist();
            this.renderBlacklist();
        });

        document.getElementById("dsAddRuleBtn").addEventListener("click", () => {
            const selectorInput = document.getElementById("dsNewSelector");
            const matchInput = document.getElementById("dsNewMatch");
            const replaceInput = document.getElementById("dsNewReplace");

            const selectorVal = (selectorInput.value || "").trim();
            const matchVal = matchInput.value;
            const replaceVal = replaceInput.value;

            if (!this.validatePattern(selectorVal)) return;
            if (!this.validatePattern(matchVal)) return;
            // replace 允許空字串

            this.ruleManager.upsertCustomRule(selectorVal, {
                match: matchVal,
                replace: replaceVal
            });

            matchInput.value = "";
            replaceInput.value = "";
            this.renderRules();
            this.switcher.evaluateRoute();
        });
    }

    renderBlacklist() {
        const container = document.getElementById("dsBlacklistContainer");
        if (!container) return;
        const t = this.i18n[this.getLanguage()];
        const list = this.ruleManager.blacklist;

        if (!list.length) {
            container.innerHTML = `<div class="ds-meta">${t.emptyBlacklist}</div>`;
            return;
        }

        container.innerHTML = "";
        list.forEach((domain) => {
            const item = document.createElement("div");
            item.className = "ds-list-item";
            item.innerHTML = `
                <span>${domain}</span>
                <button class="ds-mini-btn" data-domain="${domain}">${t.remove}</button>
            `;
            item.querySelector("button").addEventListener("click", () => {
                this.ruleManager.removeFromBlacklist(domain);
                this.renderBlacklist();
            });
            container.appendChild(item);
        });
    }

    renderRules() {
        const container = document.getElementById("dsRulesContainer");
        if (!container) return;
        const t = this.i18n[this.getLanguage()];
        const rules = this.ruleManager.getAllCustomRules();

        container.innerHTML = `<h4>${t.customRulesSection}</h4>`;
        if (!rules.length) {
            container.innerHTML += `<div class="ds-meta">${t.noCustomRules}</div>`;
            return;
        }

        rules.forEach((rule, index) => {
            const wrapper = document.createElement("div");
            const headerId = `dsRuleHeader${index}`;
            const bodyId = `dsRuleBody${index}`;
            const selectorId = `dsSelector${index}`;
            const matchId = `dsMatch${index}`;
            const replaceId = `dsReplace${index}`;
            const saveId = `dsSaveRule${index}`;
            const deleteId = `dsDeleteRule${index}`;

            // 編輯時若改了 selector，舊 key 要刪除再寫新 key
            const originalSelector = rule.selector;

            wrapper.innerHTML = `
                <div class="ds-rule-header" id="${headerId}">
                    <strong>${this.escapeHtml(rule.selector) || "(empty)"}</strong>
                </div>
                <div class="ds-rule-body" id="${bodyId}" style="display: none;">
                    <label>${t.selector}</label>
                    <input type="text" id="${selectorId}" value="${this.escapeAttr(rule.selector)}">
                    <label>${t.matchPattern}</label>
                    <input type="text" id="${matchId}" value="${this.escapeAttr(rule.match)}">
                    <label>${t.replaceValue}</label>
                    <input type="text" id="${replaceId}" value="${this.escapeAttr(rule.replace)}">
                    <div class="ds-row-inline">
                        <button id="${saveId}">${t.save}</button>
                        <button id="${deleteId}">${t.delete}</button>
                    </div>
                </div>
            `;
            container.appendChild(wrapper);

            document.getElementById(headerId).addEventListener("click", () => {
                const body = document.getElementById(bodyId);
                body.style.display = body.style.display === "none" ? "block" : "none";
            });

            document.getElementById(saveId).addEventListener("click", () => {
                const selectorVal = (document.getElementById(selectorId).value || "").trim();
                const matchVal = document.getElementById(matchId).value;
                const replaceVal = document.getElementById(replaceId).value;
                if (!this.validatePattern(selectorVal)) return;
                if (!this.validatePattern(matchVal)) return;

                // selector 變更時，刪除舊 key 再寫入新 key
                if (selectorVal !== originalSelector) {
                    this.ruleManager.deleteCustomRule(originalSelector);
                }
                this.ruleManager.upsertCustomRule(selectorVal, {
                    match: matchVal,
                    replace: replaceVal
                });
                this.renderRules();
                this.switcher.evaluateRoute();
            });

            document.getElementById(deleteId).addEventListener("click", () => {
                this.ruleManager.deleteCustomRule(originalSelector);
                this.renderRules();
            });
        });
    }

    /**
     * 轉義 HTML 文字內容
     * @param {string} str
     * @returns {string}
     */
    escapeHtml(str) {
        return String(str ?? "")
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;");
    }

    /**
     * 轉義 attribute 值
     * @param {string} str
     * @returns {string}
     */
    escapeAttr(str) {
        return String(str ?? "")
            .replace(/&/g, "&amp;")
            .replace(/"/g, "&quot;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;");
    }
}

/**
 * 主切換邏輯
 */
class DesktopSwitcher {
    constructor() {
        this.url = window.location.href;
        this.hostname = window.location.hostname;
        this.ruleManager = new SwitcherRuleManager();
        this.ui = new DesktopSwitcherUI(this, this.ruleManager);

        this.activeRouteRule = null;
        this.checkToken = 0;
        this.lastCheckedUrl = "";

        // 內建手機版常見模式（當沒有符合的自訂規則時使用）
        this.mobilePatterns = [
            { match: /:\/\/m\./, replace: "://" },
            { match: /\/m\//, replace: "/" },
            { match: /\.mobile\./, replace: "." },
            { match: /\/mobile\//, replace: "/" },
            { match: /\.wap\./, replace: "." },
            { match: /\?view=mobile(&|$)/, replace: "?" },
            { match: /&view=mobile/, replace: "" },
            { match: /\?device=mobile(&|$)/, replace: "?" },
            { match: /&device=mobile/, replace: "" }
        ];

        this.registerMenu();
    }

    syncLocationState() {
        this.url = window.location.href;
        this.hostname = window.location.hostname;
    }

    resetRouteCheck(nextRule = null) {
        this.checkToken += 1;
        this.activeRouteRule = nextRule;
        this.lastCheckedUrl = "";
        this.syncLocationState();
    }

    evaluateRoute(routeRule = null) {
        this.syncLocationState();
        if (routeRule !== null) {
            this.activeRouteRule = routeRule;
        }
        this.switch2Desktop();
    }

    registerMenu() {
        GM_registerMenuCommand(`⚙ ${this.ui.getMenuTitle()}`, () => this.ui.toggleMenu());
        GM_registerMenuCommand(`⭘ 加入黑名單：${this.hostname}`, () => this.addBlacklist());
        GM_registerMenuCommand(`✕ 從黑名單移除：${this.hostname}`, () => this.removeBlacklist());
        GM_registerMenuCommand("？ 檢視黑名單", () => this.showBlacklist());
    }

    addBlacklist() {
        this.syncLocationState();
        this.updateBlacklist(true, this.hostname, this.getDesktopUrl());
    }

    removeBlacklist() {
        this.syncLocationState();
        this.updateBlacklist(false, this.hostname, this.getDesktopUrl());
    }

    showBlacklist() {
        const message = this.ruleManager.blacklist.length
            ? this.ruleManager.blacklist.join("\n")
            : "（空）";
        console.log(`${LOG_PREFIX} 目前黑名單：\n${message}`);
    }

    updateBlacklist(add, hostname, desktopUrl) {
        const applyChange = (targetHost) => {
            if (!targetHost) return;
            if (add) {
                if (this.ruleManager.addToBlacklist(targetHost)) {
                    console.log(`${LOG_PREFIX} 已將 ${targetHost} 加入黑名單`);
                } else {
                    console.warn(`${LOG_PREFIX} ${targetHost} 已在黑名單中`);
                }
            } else {
                if (this.ruleManager.removeFromBlacklist(targetHost)) {
                    console.log(`${LOG_PREFIX} 已將 ${targetHost} 從黑名單移除`);
                } else {
                    console.warn(`${LOG_PREFIX} ${targetHost} 不在黑名單中`);
                }
            }
            this.ui.renderBlacklist();
        };

        if (!desktopUrl || desktopUrl === this.url) {
            applyChange(hostname);
            return;
        }

        this.checkDesktopUrl(
            desktopUrl,
            (_finalUrl, finalHostname) => {
                applyChange(finalHostname);
            },
            (errorMessage) => {
                console.error(`${LOG_PREFIX} 無法${add ? "加入" : "移除"}黑名單: ${errorMessage}`);
                applyChange(hostname);
            }
        );
    }

    checkDesktopUrl(desktopUrl, onSuccess, onFailure) {
        GM_xmlhttpRequest({
            method: "HEAD",
            url: desktopUrl,
            timeout: 3000,
            onload: (response) => {
                if (response.status >= 200 && response.status < 400) {
                    const finalUrl = response.finalUrl || desktopUrl;
                    try {
                        const urlObj = new URL(finalUrl);
                        onSuccess(finalUrl, urlObj.hostname);
                    } catch (error) {
                        console.error(`${LOG_PREFIX} 無效的 URL: ${finalUrl}, 錯誤: ${error.message}`);
                        onFailure(`無效的 URL 格式: ${finalUrl}`);
                    }
                } else {
                    console.error(`${LOG_PREFIX} 請求失敗，狀態碼: ${response.status}, URL: ${desktopUrl}`);
                    onFailure(`無法訪問電腦版，狀態碼: ${response.status}`);
                }
            },
            onerror: () => {
                console.error(`${LOG_PREFIX} 網絡錯誤，URL: ${desktopUrl}`);
                onFailure("網絡錯誤，無法完成請求");
            },
            ontimeout: () => {
                console.error(`${LOG_PREFIX} 請求超時，URL: ${desktopUrl}`);
                onFailure("請求超時，無法訪問電腦版");
            }
        });
    }

    /**
     * 將字串或 RegExp 轉成 RegExp
     * @param {string|RegExp} rawMatch
     * @returns {RegExp|null}
     */
    compileMatchPattern(rawMatch) {
        if (rawMatch instanceof RegExp) return rawMatch;
        if (typeof rawMatch !== "string" || !rawMatch) return null;
        try {
            return new RegExp(rawMatch);
        } catch (err) {
            console.error(`${LOG_PREFIX} 無法編譯正則: ${rawMatch}`, err);
            return null;
        }
    }

    /**
     * 依序套用一組 pattern 到 URL
     * @param {string} targetUrl
     * @param {Array<{match: string|RegExp, replace: string}>} patterns
     * @returns {string}
     */
    applyPatternList(targetUrl, patterns) {
        let resultUrl = targetUrl;
        for (const pattern of patterns) {
            const regex = this.compileMatchPattern(pattern.match);
            if (regex && regex.test(resultUrl)) {
                console.log(`${LOG_PREFIX} 符合模式: ${regex}`);
                resultUrl = resultUrl.replace(regex, pattern.replace);
            }
        }
        return resultUrl;
    }

    /**
     * 計算對應的電腦版網址
     * 優先順序：
     * 1. activeRouteRule.transforms（SPA 路由）
     * 2. 所有 selector 符合的自訂規則（依 Object.entries 順序依序套用）
     * 3. 內建 mobilePatterns
     * @returns {string|null}
     */
    getDesktopUrl() {
        this.syncLocationState();
        let tempUrl = this.url;

        // 1. SPA / 動態路由規則
        if (this.activeRouteRule && Array.isArray(this.activeRouteRule.transforms)) {
            tempUrl = this.applyPatternList(tempUrl, this.activeRouteRule.transforms);
            if (tempUrl !== this.url) return tempUrl;
        }

        // 2. 自訂規則（selector 符合者，依序套用）
        const matchingRules = this.ruleManager.getMatchingRules(this.url, this.hostname);
        if (matchingRules.length > 0) {
            console.log(`${LOG_PREFIX} 找到 ${matchingRules.length} 條符合的自訂規則`);
            for (const rule of matchingRules) {
                console.log(`${LOG_PREFIX} 套用規則 selector=${rule.selector}, match=${rule.match}`);
                try {
                    const regex = this.compileMatchPattern(rule.match);
                    if (regex) {
                        const next = tempUrl.replace(regex, rule.replace);
                        if (next !== tempUrl) {
                            tempUrl = next;
                        }
                    }
                } catch (error) {
                    console.error(`${LOG_PREFIX} 套用自訂規則失敗: ${error.message}`);
                }
            }
            if (tempUrl !== this.url) return tempUrl;
        }

        // 3. 內建手機版模式
        tempUrl = this.applyPatternList(this.url, this.mobilePatterns);
        return tempUrl !== this.url ? tempUrl : null;
    }

    switch2Desktop() {
        this.syncLocationState();
        if (this.ruleManager.isBlacklisted(this.hostname)) {
            return;
        }

        const routeKey = `${this.activeRouteRule?.name || "default"}::${this.url}`;
        if (this.lastCheckedUrl === routeKey) {
            return;
        }
        this.lastCheckedUrl = routeKey;

        const currentToken = ++this.checkToken;
        const desktopUrl = this.getDesktopUrl();
        if (desktopUrl === null) return;

        const isStale = () => currentToken !== this.checkToken;

        console.log(`${LOG_PREFIX} 嘗試解析 canonical tag: ${this.url}`);
        GM_xmlhttpRequest({
            method: "GET",
            url: this.url,
            timeout: 3000,
            onload: (response) => {
                if (isStale()) return;
                if (response.status >= 200 && response.status < 400) {
                    const parser = new DOMParser();
                    const doc = parser.parseFromString(response.responseText, "text/html");
                    const canonical = doc.querySelector('link[rel="canonical"]');
                    if (canonical && canonical.href && canonical.href !== this.url) {
                        try {
                            const canonicalHostname = new URL(canonical.href).hostname;
                            if (this.ruleManager.isBlacklisted(canonicalHostname)) {
                                console.warn(`${LOG_PREFIX} 阻止重新導向，黑名單域名: ${canonicalHostname}`);
                                return;
                            }
                            console.log(`${LOG_PREFIX} 找到 canonical URL: ${canonical.href}`);
                            window.location.replace(canonical.href);
                            return;
                        } catch (error) {
                            console.error(`${LOG_PREFIX} 無效的 canonical URL: ${canonical.href}, 錯誤: ${error.message}`);
                        }
                    } else {
                        console.warn(`${LOG_PREFIX} 未找到有效 canonical tag，嘗試模式符合`);
                    }
                } else {
                    console.error(`${LOG_PREFIX} 無法載入頁面內容: ${response.status}`);
                }
                tryPatternMatch();
            },
            onerror: () => {
                if (isStale()) return;
                console.error(`${LOG_PREFIX} 網絡錯誤: ${this.url}`);
                tryPatternMatch();
            },
            ontimeout: () => {
                if (isStale()) return;
                console.error(`${LOG_PREFIX} 請求超時: ${this.url}`);
                tryPatternMatch();
            }
        });

        const tryPatternMatch = () => {
            if (isStale()) return;
            console.log(`${LOG_PREFIX} 嘗試切換到電腦版網址: ${desktopUrl}`);
            this.checkDesktopUrl(
                desktopUrl,
                (finalUrl, finalHostname) => {
                    if (isStale()) return;
                    if (this.ruleManager.isBlacklisted(finalHostname)) {
                        console.warn(`${LOG_PREFIX} 阻止重新導向，黑名單域名: ${finalHostname}`);
                        return;
                    }
                    console.log(`${LOG_PREFIX} 正在重新導向到電腦版: ${finalUrl}`);
                    window.location.replace(finalUrl);
                },
                (errorMessage) => {
                    if (isStale()) return;
                    console.error(`${LOG_PREFIX} 無法切換到電腦版: ${errorMessage}`);
                }
            );
        };
    }
}

const desktopSwitcher = new DesktopSwitcher();

const routeHandler = new DynamicRouteHandler({
    matchPatterns: [/.*/],
    onEnter: () => {
        desktopSwitcher.evaluateRoute({
            name: "default-spa-route",
            transforms: []
        });
    },
    onLeave: () => {
        desktopSwitcher.resetRouteCheck();
    },
    onRefresh: () => {
        desktopSwitcher.evaluateRoute({
            name: "default-spa-route",
            transforms: []
        });
    },
    debug: false
});

routeHandler.start();
