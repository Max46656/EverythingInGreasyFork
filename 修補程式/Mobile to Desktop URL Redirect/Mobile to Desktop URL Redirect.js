// ==UserScript==
// @name         手機版網址重新導向到電腦版
// @name:en      Mobile to Desktop URL Redirect
// @name:ja      モバイル版URLからデスクトップ版へのリダイレクト
// @name:de      Umleitung von Mobil-URL zur Desktop-Version
// @name:uk      Перенаправлення URL з мобільної на десктопну версію
// @description  當載入手機版網頁時，若電腦版存在，則自動重新導向到電腦版網址。
// @description:en When a mobile webpage is loaded, automatically redirects to the desktop version if it exists.
// @description:ja モバイル版ウェブページが読み込まれた際、デスクトップ版が存在する場合、自動的にデスクトップ版のURLにリダイレクトします。
// @description:de Wenn eine mobile Webseite geladen wird, wird automatisch zur Desktop-Version umgeleitet, falls diese existiert.
// @description:uk Коли завантажується мобільна веб-сторінка, автоматично перенаправляє на десктопну версію, якщо вона існує。
//
// @author       Max
// @namespace    https://github.com/Max46656/EverythingInGreasyFork/tree/main/%E4%BF%AE%E8%A3%9C%E7%A8%8B%E5%BC%8F/Mobile%20to%20Desktop%20URL%20Redirect
// @supportURL   https://github.com/Max46656/EverythingInGreasyFork/issues/new?template=bug_report.yml&labels=bug,userscript&title=%5B%E6%89%8B%E6%A9%9F%E7%89%88%E7%B6%B2%E5%9D%80%E9%87%8D%E6%96%B0%E5%B0%8E%E5%90%91%E5%88%B0%E9%9B%BB%E8%85%A6%E7%89%88%5D%20%E5%95%8F%E9%A1%8C%E5%9B%9E%E5%A0%B1
// @license      MPL2.0
//
// @version      2.0.2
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

class SwitcherRuleManager {
    constructor() {
        this.blacklist = Array.isArray(GM_getValue("blacklist", []))
            ? GM_getValue("blacklist", [])
            : [];
        const storedRules = GM_getValue("customRules", {});
        this.customRules = storedRules && typeof storedRules === "object" ? storedRules : {};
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

    upsertCustomRule(hostname, rule) {
        if (!hostname || !rule) return;
        this.customRules[hostname] = {
            match: rule.match,
            replace: rule.replace
        };
        this.saveCustomRules();
    }

    deleteCustomRule(hostname) {
        if (!hostname || !this.customRules[hostname]) return false;
        delete this.customRules[hostname];
        this.saveCustomRules();
        return true;
    }

    getCustomRule(hostname) {
        return this.customRules[hostname] || null;
    }

    getAllCustomRules() {
        return Object.entries(this.customRules).map(([hostname, rule]) => ({
            hostname,
            match: rule?.match ?? "",
            replace: rule?.replace ?? ""
        }));
    }
}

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
                hostname: "網域（Hostname）：",
                matchPattern: "比對模式（Regex 字串）：",
                replaceValue: "替換字串：",
                addRule: "新增規則",
                save: "儲存",
                delete: "刪除",
                invalidRegex: "無效的正則表達式",
                missingFields: "請填寫完整的比對模式與替換字串"
            },
            "en": {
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
                hostname: "Hostname:",
                matchPattern: "Match Pattern (Regex String):",
                replaceValue: "Replacement String:",
                addRule: "Add Rule",
                save: "Save",
                delete: "Delete",
                invalidRegex: "Invalid regular expression",
                missingFields: "Please enter both match pattern and replacement string"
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

    validatePattern(matchString) {
        const t = this.i18n[this.getLanguage()];
        if (!matchString || !matchString.trim()) {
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
        container.style.position = "fixed";
        container.style.top = "10px";
        container.style.right = "10px";
        container.style.background = "rgb(36, 36, 36)";
        container.style.color = "rgb(204, 204, 204)";
        container.style.border = "1px solid rgb(80, 80, 80)";
        container.style.padding = "10px";
        container.style.zIndex = "2147483647";
        container.style.width = "380px";
        container.style.maxWidth = "92vw";
        container.style.boxShadow = "0 0 12px rgba(0,0,0,0.6)";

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
                <label>${t.hostname}</label>
                <input type="text" id="dsNewHostname" value="${currentHost}">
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
            const hostInput = document.getElementById("dsNewHostname");
            const matchInput = document.getElementById("dsNewMatch");
            const replaceInput = document.getElementById("dsNewReplace");

            const targetHost = (hostInput.value || window.location.hostname).trim();
            const matchVal = matchInput.value;
            const replaceVal = replaceInput.value;

            if (!targetHost || !this.validatePattern(matchVal)) return;
            if (replaceVal === undefined || replaceVal === null) return;

            this.ruleManager.upsertCustomRule(targetHost, {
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
            wrapper.innerHTML = `
                <div class="ds-rule-header" id="dsRuleHeader${index}">
                    <strong>${rule.hostname}</strong>
                </div>
                <div class="ds-rule-body" id="dsRuleBody${index}" style="display: none;">
                    <label>${t.matchPattern}</label>
                    <input type="text" id="dsMatch${index}" value="${rule.match}">
                    <label>${t.replaceValue}</label>
                    <input type="text" id="dsReplace${index}" value="${rule.replace}">
                    <div class="ds-row-inline">
                        <button id="dsSaveRule${index}">${t.save}</button>
                        <button id="dsDeleteRule${index}">${t.delete}</button>
                    </div>
                </div>
            `;
            container.appendChild(wrapper);

            document.getElementById(`dsRuleHeader${index}`).addEventListener("click", () => {
                const body = document.getElementById(`dsRuleBody${index}`);
                body.style.display = body.style.display === "none" ? "block" : "none";
            });

            document.getElementById(`dsSaveRule${index}`).addEventListener("click", () => {
                const matchVal = document.getElementById(`dsMatch${index}`).value;
                const replaceVal = document.getElementById(`dsReplace${index}`).value;
                if (!this.validatePattern(matchVal)) return;

                this.ruleManager.upsertCustomRule(rule.hostname, {
                    match: matchVal,
                    replace: replaceVal
                });
                this.renderRules();
                this.switcher.evaluateRoute();
            });

            document.getElementById(`dsDeleteRule${index}`).addEventListener("click", () => {
                this.ruleManager.deleteCustomRule(rule.hostname);
                this.renderRules();
            });
        });
    }
}

class DesktopSwitcher {
    constructor() {
        this.url = window.location.href;
        this.hostname = window.location.hostname;
        this.ruleManager = new SwitcherRuleManager();
        this.ui = new DesktopSwitcherUI(this, this.ruleManager);

        this.activeRouteRule = null;
        this.checkToken = 0;
        this.lastCheckedUrl = "";

        this.mobilePatterns = [
            { match: /:\/\/m\./, replace: "://" },
            { match: /\/m\//, replace: "/" },
            { match: /\.mobile\./, replace: "." },
            { match: /\/mobile\//, replace: "/" },
            { match: /\.wap\./, replace: "." },
            { match: /\?view=mobile(&|$)/, replace: "?" },
            { match: /&view=mobile/, replace: "" },
            { match: /\?device=mobile(&|$)/, replace: "?" },
            { match: /&device=mobile/, replace: "" },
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
        console.log(`目前黑名單：\n${message}`);
    }

    updateBlacklist(add, hostname, desktopUrl) {
        const applyChange = (targetHost) => {
            if (!targetHost) return;
            if (add) {
                if (this.ruleManager.addToBlacklist(targetHost)) {
                    console.log(`已將 ${targetHost} 加入黑名單`);
                } else {
                    console.warn(`${targetHost} 已在黑名單中`);
                }
            } else {
                if (this.ruleManager.removeFromBlacklist(targetHost)) {
                    console.log(`已將 ${targetHost} 從黑名單移除`);
                } else {
                    console.warn(`${targetHost} 不在黑名單中`);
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
                console.error(`無法${add ? "加入" : "移除"}黑名單: ${errorMessage}`);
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
                        console.error(`無效的 URL: ${finalUrl}, 錯誤: ${error.message}`);
                        onFailure(`無效的 URL 格式: ${finalUrl}`);
                    }
                } else {
                    console.error(`請求失敗，狀態碼: ${response.status}, URL: ${desktopUrl}`);
                    onFailure(`無法訪問電腦版，狀態碼: ${response.status}`);
                }
            },
            onerror: () => {
                console.error(`網絡錯誤，URL: ${desktopUrl}`);
                onFailure("網絡錯誤，無法完成請求");
            },
            ontimeout: () => {
                console.error(`請求超時，URL: ${desktopUrl}`);
                onFailure("請求超時，無法訪問電腦版");
            }
        });
    }

    compileMatchPattern(rawMatch) {
        if (rawMatch instanceof RegExp) return rawMatch;
        if (typeof rawMatch !== "string" || !rawMatch) return null;
        return new RegExp(rawMatch);
    }

    applyPatternList(targetUrl, patterns) {
        let resultUrl = targetUrl;
        for (const pattern of patterns) {
            const regex = this.compileMatchPattern(pattern.match);
            if (regex && regex.test(resultUrl)) {
                console.log(`符合路由/手機版模式: ${regex}`);
                resultUrl = resultUrl.replace(regex, pattern.replace);
            }
        }
        return resultUrl;
    }

    getDesktopUrl() {
        this.syncLocationState();
        let tempUrl = this.url;

        if (this.activeRouteRule && Array.isArray(this.activeRouteRule.transforms)) {
            tempUrl = this.applyPatternList(tempUrl, this.activeRouteRule.transforms);
            if (tempUrl !== this.url) return tempUrl;
        }

        const customPattern = this.ruleManager.getCustomRule(this.hostname);
        if (customPattern) {
            console.log(`應用自訂規則於: ${this.hostname}, match=${customPattern.match}`);
            try {
                const regex = this.compileMatchPattern(customPattern.match);
                if (regex) {
                    tempUrl = tempUrl.replace(regex, customPattern.replace);
                    if (tempUrl !== this.url) return tempUrl;
                }
            } catch (error) {
                console.error(`應用自訂規則失敗: ${error.message}`);
            }
        } else {
            tempUrl = this.applyPatternList(tempUrl, this.mobilePatterns);
        }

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

        console.log(`嘗試解析 canonical tag: ${this.url}`);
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
                                console.warn(`阻止重新導向，黑名單域名: ${canonicalHostname}`);
                                return;
                            }
                            console.log(`找到 canonical URL: ${canonical.href}`);
                            window.location.replace(canonical.href);
                            return;
                        } catch (error) {
                            console.error(`無效的 canonical URL: ${canonical.href}, 錯誤: ${error.message}`);
                        }
                    } else {
                        console.warn(`未找到有效 canonical tag，嘗試模式符合`);
                    }
                } else {
                    console.error(`無法載入頁面內容: ${response.status}`);
                }
                tryPatternMatch();
            },
            onerror: () => {
                if (isStale()) return;
                console.error(`網絡錯誤: ${this.url}`);
                tryPatternMatch();
            },
            ontimeout: () => {
                if (isStale()) return;
                console.error(`請求超時: ${this.url}`);
                tryPatternMatch();
            }
        });

        const tryPatternMatch = () => {
            if (isStale()) return;
            console.log(`嘗試切換到電腦版網址: ${desktopUrl}`);
            this.checkDesktopUrl(
                desktopUrl,
                (finalUrl, finalHostname) => {
                    if (isStale()) return;
                    if (this.ruleManager.isBlacklisted(finalHostname)) {
                        console.warn(`阻止重新導向，黑名單域名: ${finalHostname}`);
                        return;
                    }
                    console.log(`正在重新導向到電腦版: ${finalUrl}`);
                    window.location.replace(finalUrl);
                },
                (errorMessage) => {
                    if (isStale()) return;
                    console.error(`無法切換到電腦版: ${errorMessage}`);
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
