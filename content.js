// UIT Auto ĐKHP Pro - Chrome Extension Content Script (Cloudflare Turnstile)

(function () {
    'use strict';

    console.log("[UIT-Auto] Chrome Extension (Cloudflare Turnstile) đã kích hoạt trên", window.location.href);

    const API_BASE = "https://dkhpapi.uit.edu.vn";
    const TURNSTILE_SITEKEY = "0x4AAAAAAEWd2o7mEFXkF5wM";
    let isScheduled = false;
    let scheduledTimerId = null;

    function playSuccessChime() {
        try {
            const ctx = new (window.AudioContext || window.webkitAudioContext)();
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = "triangle";
            osc.frequency.setValueAtTime(587.33, ctx.currentTime);
            osc.frequency.setValueAtTime(880, ctx.currentTime + 0.1);
            gain.gain.setValueAtTime(0.3, ctx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.6);
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start();
            osc.stop(ctx.currentTime + 0.6);
        } catch (e) {}
    }

    function getAuthToken() {
        return localStorage.getItem("authToken") || "";
    }

    // --- KHỞI TẠO VÀ LẤY MÃ CLOUDFLARE TURNSTILE CHUẨN XÁC 100% ---
    let turnstileWidgetId = null;
    let tokenResolveFn = null;
    let isTurnstileRendering = false;

    function initTurnstileWidget() {
        if (!document.getElementById("cf-turnstile-script")) {
            const s = document.createElement("script");
            s.id = "cf-turnstile-script";
            s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
            s.async = true;
            s.defer = true;
            document.head.appendChild(s);
        }

        let container = document.getElementById("uit-turnstile-container");
        if (!container) {
            container = document.createElement("div");
            container.id = "uit-turnstile-container";
            container.style.cssText = "position: fixed; top: 50%; left: 50%; transform: translate(-50%, -50%); z-index: 2147483647;";
            (document.body || document.documentElement).appendChild(container);
        }

        if (window.turnstile && turnstileWidgetId === null && !isTurnstileRendering && container) {
            try {
                isTurnstileRendering = true;
                turnstileWidgetId = window.turnstile.render("#uit-turnstile-container", {
                    sitekey: TURNSTILE_SITEKEY,
                    execution: "execute",
                    appearance: "interaction-only",
                    callback: function(token) {
                        isTurnstileRendering = false;
                        if (tokenResolveFn) {
                            const fn = tokenResolveFn;
                            tokenResolveFn = null;
                            fn(token);
                        }
                    },
                    "error-callback": function() {
                        isTurnstileRendering = false;
                        if (tokenResolveFn) {
                            const fn = tokenResolveFn;
                            tokenResolveFn = null;
                            fn("");
                        }
                    },
                    "timeout-callback": function() {
                        isTurnstileRendering = false;
                        if (tokenResolveFn) {
                            const fn = tokenResolveFn;
                            tokenResolveFn = null;
                            fn("");
                        }
                    },
                    "expired-callback": function() {
                        isTurnstileRendering = false;
                        if (tokenResolveFn) {
                            const fn = tokenResolveFn;
                            tokenResolveFn = null;
                            fn("");
                        }
                    }
                });
            } catch (e) {
                isTurnstileRendering = false;
                console.error("[UIT-Auto] Lỗi render Turnstile:", e);
            }
        }
    }

    async function getFreshCaptchaToken() {
        initTurnstileWidget();

        for (let i = 0; i < 15; i++) {
            if (window.turnstile) break;
            await new Promise(r => setTimeout(r, 100));
        }

        if (!window.turnstile) {
            console.warn("[UIT-Auto] window.turnstile chưa sẵn sàng!");
            return "";
        }

        if (turnstileWidgetId === null) {
            initTurnstileWidget();
        }

        return new Promise((resolve) => {
            let settled = false;
            const done = (token) => {
                if (!settled) {
                    settled = true;
                    tokenResolveFn = null;
                    resolve(token || "");
                }
            };

            tokenResolveFn = done;

            try {
                if (turnstileWidgetId !== null) {
                    window.turnstile.reset(turnstileWidgetId);
                    window.turnstile.execute(turnstileWidgetId);
                } else {
                    window.turnstile.reset();
                    window.turnstile.execute();
                }
            } catch (e) {
                console.error("[UIT-Auto] Lỗi execute Turnstile:", e);
                turnstileWidgetId = null;
            }

            // Timeout an toàn 3.5s để không bao giờ bị treo vòng camp  
            setTimeout(() => {
                if (!settled) {
                    let fallbackToken = "";
                    try {
                        fallbackToken = window.turnstile && window.turnstile.getResponse ? (window.turnstile.getResponse(turnstileWidgetId) || window.turnstile.getResponse()) : "";
                    } catch (e) {}
                    done(fallbackToken);
                }
            }, 3500);
        });
    }

    function createFloatingButton() {
        if (document.getElementById("uit-toggle-btn")) return;
        const btn = document.createElement("button");
        btn.id = "uit-toggle-btn";
        btn.innerHTML = "⚡ Auto ĐKHP";
        btn.style.cssText = `
            position: fixed !important;
            bottom: 25px !important;
            right: 25px !important;
            background: linear-gradient(135deg, #6366f1, #4f46e5) !important;
            color: white !important;
            border: 2px solid #818cf8 !important;
            border-radius: 50px !important;
            padding: 10px 18px !important;
            font-size: 13px !important;
            font-weight: bold !important;
            cursor: pointer !important;
            z-index: 2147483646 !important;
            box-shadow: 0 10px 20px rgba(79, 70, 229, 0.5) !important;
            font-family: system-ui, sans-serif !important;
            user-select: none !important;
        `;
        btn.onclick = () => {
            const panel = document.getElementById("uit-auto-dkhp-panel");
            if (panel) {
                panel.style.display = panel.style.display === "none" ? "flex" : "none";
            } else {
                injectUI(true);
            }
        };
        (document.body || document.documentElement).appendChild(btn);
    }

    function injectUI(forceOpen = false) {
        let container = document.getElementById("uit-auto-dkhp-panel");
        if (container) {
            if (forceOpen) container.style.display = "flex";
            return;
        }

        container = document.createElement("div");
        container.id = "uit-auto-dkhp-panel";
        container.style.cssText = `
            position: fixed !important;
            bottom: 75px !important;
            right: 25px !important;
            width: 400px !important;
            max-height: 85vh !important;
            background: #0f172a !important;
            color: #f8fafc !important;
            border: 1px solid #334155 !important;
            border-radius: 16px !important;
            box-shadow: 0 25px 35px -5px rgba(0, 0, 0, 0.8) !important;
            font-family: system-ui, -apple-system, sans-serif !important;
            font-size: 12px !important;
            z-index: 2147483647 !important;
            display: flex !important;
            flex-direction: column !important;
            overflow: hidden !important;
        `;

        container.innerHTML = `
            <div id="uit-panel-header" style="padding: 12px 16px; background: #1e293b; border-bottom: 1px solid #334155; display: flex; align-items: center; justify-content: space-between; cursor: move; user-select: none;">
                <div style="display: flex; align-items: center; gap: 8px;">
                    <span style="font-size: 16px;">⚡</span>
                    <strong style="font-size: 13px; color: #818cf8;">UIT Auto ĐKHP Pro (reCAPTCHA v3)</strong>
                </div>
                <div style="display: flex; align-items: center; gap: 6px;">
                    <span id="uit-clock" style="font-family: monospace; font-size: 11px; color: #94a3b8; background: #0f172a; padding: 2px 6px; border-radius: 6px; border: 1px solid #334155;">00:00:00.000</span>
                    <button id="uit-btn-close" style="background: transparent; border: none; color: #94a3b8; cursor: pointer; font-size: 14px; padding: 2px 6px;">✕</button>
                </div>
            </div>

            <div id="uit-panel-body" style="padding: 14px; overflow-y: auto; display: flex; flex-direction: column; gap: 12px; flex: 1;">
                <div style="display: flex; justify-content: space-between; align-items: center; background: #1e293b; padding: 8px 10px; border-radius: 8px; border: 1px solid #334155;">
                    <span style="color: #94a3b8;">Tài khoản:</span>
                    <span id="uit-auth-badge" style="font-weight: 600; color: #34d399;">✓ Đã Nhận Diện</span>
                </div>

                <div>
                    <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px;">
                        <strong style="color: #cbd5e1;">Danh Sách Lớp Cần Đăng Ký</strong>
                        <div style="display: flex; gap: 8px;">
                            <span id="uit-load-sample" style="color: #818cf8; cursor: pointer; font-size: 11px; text-decoration: underline;">Mẫu CS116</span>
                            <span id="uit-add-course" style="color: #34d399; cursor: pointer; font-size: 11px; font-weight: 600;">+ Thêm Môn</span>
                        </div>
                    </div>

                    <div id="uit-course-list" style="display: flex; flex-direction: column; gap: 6px; max-height: 150px; overflow-y: auto; padding-right: 2px;"></div>

                    <div style="display: flex; justify-content: space-between; margin-top: 6px; font-size: 11px; color: #94a3b8;">
                        <span id="uit-save-preset" style="cursor: pointer; color: #818cf8;">💾 Lưu danh sách</span>
                        <span id="uit-clear-courses" style="cursor: pointer; color: #f87171;">🗑 Xóa hết</span>
                    </div>
                </div>

                <div style="background: #1e293b; padding: 10px; border-radius: 8px; border: 1px solid #334155; display: flex; flex-direction: column; gap: 8px;">
                    <div style="display: flex; align-items: center; justify-content: space-between; gap: 8px;">
                        <label style="font-size: 11px; color: #cbd5e1;">⏰ Hẹn giờ mở cổng:</label>
                        <input type="text" id="uit-target-time" placeholder="09:00:00.000 (trống = ngay)" style="width: 150px; background: #0f172a; border: 1px solid #475569; border-radius: 6px; color: #818cf8; font-family: monospace; font-size: 11px; padding: 4px 6px; text-align: center;">
                    </div>
                    <div style="display: flex; align-items: center; justify-content: space-between; gap: 8px;">
                        <label style="font-size: 11px; color: #cbd5e1;">Số lần thử / Giãn cách (~3s):</label>
                        <div style="display: flex; gap: 4px;">
                            <input type="number" id="uit-retry-count" value="5" min="1" max="30" style="width: 45px; background: #0f172a; border: 1px solid #475569; border-radius: 6px; color: #f8fafc; font-size: 11px; padding: 3px 4px; text-align: center;">
                            <input type="number" id="uit-retry-interval" value="500" min="500" step="200" style="width: 55px; background: #0f172a; border: 1px solid #475569; border-radius: 6px; color: #f8fafc; font-size: 11px; padding: 3px 4px; text-align: center;">
                            <span style="font-size: 10px; color: #64748b; align-self: center;">ms</span>
                        </div>
                    </div>
                    <div style="display: flex; align-items: center; gap: 6px; padding-top: 2px;">
                        <input type="checkbox" id="uit-auto-camp" checked style="accent-color: #6366f1; cursor: pointer;">
                        <label for="uit-auto-camp" style="font-size: 11px; color: #a5b4fc; cursor: pointer; font-weight: 600;">🔄 Camp liên tục nếu lớp full sĩ số / lỗi (Tự động thử lại đến khi được)</label>
                    </div>
                </div>

                <div style="display: flex; gap: 6px;">
                    <button id="uit-btn-submit" style="flex: 1; background: linear-gradient(135deg, #6366f1, #3b82f6); color: white; border: none; border-radius: 8px; padding: 11px; font-weight: bold; cursor: pointer; font-size: 12px; box-shadow: 0 4px 12px rgba(99, 102, 241, 0.4);">
                        🚀 AUTO ĐĂNG KÝ NGAY
                    </button>
                    <button id="uit-btn-cancel" style="display: none; background: #ef4444; color: white; border: none; border-radius: 8px; padding: 11px 14px; font-weight: bold; cursor: pointer; font-size: 12px;">
                        Dừng
                    </button>
                </div>

                <div>
                    <div style="display: flex; justify-content: space-between; font-size: 11px; color: #94a3b8; margin-bottom: 4px;">
                        <span>Live Logs (Tiến trình):</span>
                        <span id="uit-clear-log" style="cursor: pointer; text-decoration: underline;">Xóa</span>
                    </div>
                    <div id="uit-log-box" style="background: #020617; border: 1px solid #1e293b; border-radius: 8px; padding: 8px; height: 110px; overflow-y: auto; font-family: monospace; font-size: 10.5px; line-height: 1.4; color: #94a3b8;">
                        <div>[Sẵn sàng] Tiện ích UIT Auto ĐKHP Pro (Cloudflare Turnstile) đã bật.</div>
                    </div>
                </div>
            </div>
        `;

        (document.body || document.documentElement).appendChild(container);
        makeDraggable(container, document.getElementById("uit-panel-header"));
        setupEventListeners();
        startClock();
        checkAuthStatus();
        loadSavedCourses();
        initTurnstileWidget();
    }

    function setupEventListeners() {
        const closeBtn = document.getElementById("uit-btn-close");
        if (closeBtn) {
            closeBtn.onclick = () => {
                const p = document.getElementById("uit-auto-dkhp-panel");
                if (p) p.style.display = "none";
            };
        }

        document.getElementById("uit-add-course")?.addEventListener("click", () => addCourseRow());
        document.getElementById("uit-load-sample")?.addEventListener("click", () => loadSampleCourses());
        document.getElementById("uit-save-preset")?.addEventListener("click", () => saveCourses());
        document.getElementById("uit-clear-courses")?.addEventListener("click", () => {
            const list = document.getElementById("uit-course-list");
            if (list) list.innerHTML = "";
        });
        document.getElementById("uit-clear-log")?.addEventListener("click", () => {
            const logBox = document.getElementById("uit-log-box");
            if (logBox) logBox.innerHTML = "";
        });

        document.getElementById("uit-btn-submit")?.addEventListener("click", handleAutoRegister);
        document.getElementById("uit-btn-cancel")?.addEventListener("click", cancelScheduled);
    }

    function addCourseRow(mamh = "", malop = "", malop_lt = "", isTh = false) {
        const list = document.getElementById("uit-course-list");
        if (!list) return;
        const row = document.createElement("div");
        row.style.cssText = "display: flex; gap: 4px; align-items: center; background: #1e293b; padding: 4px 6px; border-radius: 6px; border: 1px solid #334155;";

        row.innerHTML = `
            <input type="text" placeholder="Mã MH" value="${mamh}" class="c-mamh" style="width: 60px; background: #0f172a; border: 1px solid #475569; border-radius: 4px; color: white; font-size: 10.5px; padding: 2px 4px; text-transform: uppercase;">
            <input type="text" placeholder="Mã Lớp" value="${malop}" class="c-malop" style="flex: 1; min-width: 70px; background: #0f172a; border: 1px solid #475569; border-radius: 4px; color: white; font-size: 10.5px; padding: 2px 4px;">
            <input type="text" placeholder="Lớp LT" value="${malop_lt}" class="c-malop-lt" style="width: 65px; background: #0f172a; border: 1px solid #475569; border-radius: 4px; color: white; font-size: 10.5px; padding: 2px 4px;">
            <label style="font-size: 10px; color: #94a3b8; display: flex; align-items: center; gap: 2px; cursor: pointer;">
                <input type="checkbox" class="c-th" ${isTh ? 'checked' : ''} style="cursor: pointer;"> TH
            </label>
            <span class="c-del" style="color: #f87171; cursor: pointer; font-size: 12px; padding: 0 2px;">✕</span>
        `;

        row.querySelector(".c-del")?.addEventListener("click", () => row.remove());
        list.appendChild(row);
    }

    function loadSampleCourses() {
        const list = document.getElementById("uit-course-list");
        if (!list) return;
        list.innerHTML = "";
        addCourseRow("CS116", "CS116.R12", "", false);
        addCourseRow("CS116", "CS116.R12.1", "CS116.R12", true);
    }

    function getCoursesFromUI() {
        const rows = document.querySelectorAll("#uit-course-list > div");
        const list = [];
        rows.forEach(r => {
            const mamh = r.querySelector(".c-mamh")?.value.trim().toUpperCase();
            const malop = r.querySelector(".c-malop")?.value.trim();
            const malop_lt = r.querySelector(".c-malop-lt")?.value.trim();
            const isTh = r.querySelector(".c-th")?.checked ? 1 : 0;

            if (mamh && malop) {
                list.push({
                    mamh: mamh,
                    malop: malop,
                    malop_lythuyet: malop_lt || null,
                    thuchanh: isTh
                });
            }
        });
        return list;
    }

    function saveCourses() {
        const list = getCoursesFromUI();
        localStorage.setItem("uit_auto_dkhp_preset", JSON.stringify(list));
        log("success", `Đã lưu ${list.length} môn vào bộ nhớ.`);
    }

    function loadSavedCourses() {
        const saved = localStorage.getItem("uit_auto_dkhp_preset");
        if (saved) {
            try {
                const list = JSON.parse(saved);
                if (Array.isArray(list) && list.length > 0) {
                    const el = document.getElementById("uit-course-list");
                    if (el) {
                        el.innerHTML = "";
                        list.forEach(c => addCourseRow(c.mamh, c.malop, c.malop_lythuyet || "", c.thuchanh === 1));
                        return;
                    }
                }
            } catch (e) {}
        }
        addCourseRow();
    }

    function log(type, msg) {
        const box = document.getElementById("uit-log-box");
        if (!box) return;
        const now = new Date();
        const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`;
        
        let color = "#94a3b8";
        if (type === "success") color = "#34d399";
        else if (type === "error") color = "#f87171";
        else if (type === "warn") color = "#fbbf24";

        const div = document.createElement("div");
        div.style.color = color;
        div.textContent = `[${timeStr}] ${msg}`;
        box.appendChild(div);
        box.scrollTop = box.scrollHeight;
    }

    function startClock() {
        const clock = document.getElementById("uit-clock");
        if (!clock) return;
        setInterval(() => {
            const now = new Date();
            const h = String(now.getHours()).padStart(2, '0');
            const m = String(now.getMinutes()).padStart(2, '0');
            const s = String(now.getSeconds()).padStart(2, '0');
            const ms = String(now.getMilliseconds()).padStart(3, '0');
            clock.textContent = `${h}:${m}:${s}.${ms}`;
        }, 40);
    }

    function checkAuthStatus() {
        const badge = document.getElementById("uit-auth-badge");
        if (!badge) return;
        const token = getAuthToken();
        if (token) {
            badge.style.color = "#34d399";
            badge.textContent = "✓ Đã Nhận Diện";
        } else {
            badge.style.color = "#f87171";
            badge.textContent = "✕ Chưa nhận diện";
        }
    }

    function makeDraggable(el, header) {
        let pos1 = 0, pos2 = 0, pos3 = 0, pos4 = 0;
        header.onmousedown = dragMouseDown;

        function dragMouseDown(e) {
            e = e || window.event;
            if (e.target.tagName === "BUTTON" || e.target.tagName === "INPUT") return;
            e.preventDefault();
            pos3 = e.clientX;
            pos4 = e.clientY;
            document.onmouseup = closeDragElement;
            document.onmousemove = elementDrag;
        }

        function elementDrag(e) {
            e = e || window.event;
            e.preventDefault();
            pos1 = pos3 - e.clientX;
            pos2 = pos4 - e.clientY;
            pos3 = e.clientX;
            pos4 = e.clientY;
            el.style.top = (el.offsetTop - pos2) + "px";
            el.style.left = (el.offsetLeft - pos1) + "px";
            el.style.right = "auto";
            el.style.bottom = "auto";
        }

        function closeDragElement() {
            document.onmouseup = null;
            document.onmousemove = null;
        }
    }

    async function handleAutoRegister() {
        const token = getAuthToken();
        if (!token) {
            alert("⚠️ Chưa tìm thấy token đăng nhập!\nVui lòng F5 lại trang.");
            return;
        }

        const courses = getCoursesFromUI();
        if (courses.length === 0) {
            alert("⚠️ Vui lòng thêm ít nhất 1 môn học vào danh sách!");
            return;
        }

        const targetTime = document.getElementById("uit-target-time")?.value.trim();
        if (targetTime) {
            scheduleRegistration(targetTime, courses, token);
        } else {
            executeRegistration(courses, token);
        }
    }

    function scheduleRegistration(targetTimeStr, courses, authToken) {
        try {
            const parts = targetTimeStr.split(":");
            const targetH = parseInt(parts[0], 10);
            const targetM = parseInt(parts[1], 10);
            const secParts = parts.length > 2 ? parts[2].split(".") : ["0", "0"];
            const targetS = parseInt(secParts[0], 10);
            const targetMs = secParts.length > 1 ? parseInt(secParts[1].padEnd(3, "0").substring(0, 3), 10) : 0;

            const now = new Date();
            const target = new Date();
            target.setHours(targetH, targetM, targetS, targetMs);

            let diff = target.getTime() - now.getTime();
            if (diff < 0) {
                target.setDate(target.getDate() + 1);
                diff = target.getTime() - now.getTime();
            }

            isScheduled = true;
            document.getElementById("uit-btn-submit").textContent = "⏳ ĐANG CHỜ GIỜ G...";
            document.getElementById("uit-btn-submit").style.background = "#4338ca";
            document.getElementById("uit-btn-cancel").style.display = "block";

            log("warn", `Đã hẹn giờ mở cổng: ${targetTimeStr} (còn ~${(diff/1000).toFixed(1)}s)`);

            const checkInterval = setInterval(async () => {
                const curDiff = target.getTime() - new Date().getTime();
                if (curDiff <= 50) {
                    clearInterval(checkInterval);
                    isScheduled = false;
                    resetSubmitButton();
                    log("success", "🔥 ĐÃ ĐẾN GIỜ MỞ CỔNG! Bắt đầu kích hoạt gửi request...");
                    executeRegistration(courses, authToken);
                }
            }, 10);

            scheduledTimerId = checkInterval;
        } catch (e) {
            log("error", `Lỗi hẹn giờ: ${e.message}`);
        }
    }

    let isCampingActive = false;

    function cancelScheduled() {
        if (scheduledTimerId) {
            clearInterval(scheduledTimerId);
            scheduledTimerId = null;
        }
        isScheduled = false;
        isCampingActive = false;
        resetSubmitButton();
        log("warn", "Đã dừng hẹn giờ / dừng Camp.");
    }

    function resetSubmitButton() {
        const btn = document.getElementById("uit-btn-submit");
        const cancelBtn = document.getElementById("uit-btn-cancel");
        if (btn) {
            btn.textContent = "🚀 AUTO ĐĂNG KÝ NGAY";
            btn.style.background = "linear-gradient(135deg, #6366f1, #3b82f6)";
        }
        if (cancelBtn) cancelBtn.style.display = "none";
    }

    async function executeRegistration(courses, authToken) {
        const maxRetries = parseInt(document.getElementById("uit-retry-count")?.value || "5", 10);
        const intervalMs = parseInt(document.getElementById("uit-retry-interval")?.value || "500", 10);
        const autoCamp = document.getElementById("uit-auto-camp")?.checked ?? true;

        let remainingCourses = [...courses];
        let campRound = 1;
        isCampingActive = true;

        const cancelBtn = document.getElementById("uit-btn-cancel");
        const submitBtn = document.getElementById("uit-btn-submit");
        if (cancelBtn) {
            cancelBtn.style.display = "block";
            cancelBtn.textContent = "Dừng Camp";
        }

        log("info", `Bắt đầu tiến trình ĐKHP (${remainingCourses.length} môn, chế độ Auto-Camp: ${autoCamp ? "BẬT" : "TẮT"})...`);

        while (remainingCourses.length > 0 && isCampingActive) {
            if (campRound > 1) {
                log("info", `🔥 [Camp Vòng ${campRound}] Đang gửi lại cho ${remainingCourses.length} môn còn thiếu (${remainingCourses.map(c => c.malop).join(", ")})...`);
            }
            if (submitBtn) {
                submitBtn.textContent = `⛺ ĐANG CAMP (${remainingCourses.length} môn - Vòng ${campRound})`;
                submitBtn.style.background = "#ea580c";
            }

            let regSuccess = false;
            for (let attempt = 1; attempt <= maxRetries && isCampingActive; attempt++) {
                const startT = performance.now();
                
                const freshCaptcha = await getFreshCaptchaToken();
                if (!freshCaptcha) {
                    log("warn", `[Vòng ${campRound} - Lần ${attempt}] Đang lấy Captcha Token mới...`);
                    await new Promise(r => setTimeout(r, 150));
                    continue;
                }

                try {
                    const res = await fetch(`${API_BASE}/courses`, {
                        method: "POST",
                        headers: {
                            "Content-Type": "application/json",
                            "Authorization": `Bearer ${authToken}`
                        },
                        body: JSON.stringify({
                            courses: remainingCourses,
                            captcha: freshCaptcha
                        })
                    });

                    const latency = Math.round(performance.now() - startT);
                    const data = await res.json().catch(() => ({}));

                    if (res.ok && data.status !== 0) {
                        log("success", `[Vòng ${campRound} - Lần ${attempt}] POST /courses thành công (${latency}ms)!`);
                        regSuccess = true;
                        break;
                    } else {
                        const msg = data.message || res.statusText || "Lỗi";
                        log("warn", `[Vòng ${campRound} - Lần ${attempt}] ${msg} (${latency}ms)`);
                    }
                } catch (e) {
                    log("error", `[Vòng ${campRound} - Lần ${attempt}] Lỗi mạng: ${e.message}`);
                }

                if (attempt < maxRetries && isCampingActive) {
                    const actualDelay = Math.max(500, intervalMs);
                    log("warn", `⏳ Nghỉ ${(actualDelay / 1000).toFixed(2)}s trước lần thử tiếp theo để né chặn IP...`);
                    await new Promise(r => setTimeout(r, actualDelay));
                }
            }

            if (!isCampingActive) break;

            if (regSuccess) {
                log("info", "Đang chờ kết quả từ /courses-waiting-processing...");
                const pollResult = await pollStatus(authToken);

                if (pollResult) {
                    const thanhcong = pollResult.thanhcong || {};
                    const loi = pollResult.loi || {};

                    const successKeys = Object.keys(thanhcong).map(k => String(k).trim().toUpperCase());
                    
                    if (successKeys.length > 0) {
                        playSuccessChime();
                        log("success", `🎉 THÀNH CÔNG ${successKeys.length} MÔN: ${JSON.stringify(thanhcong)}`);
                        
                        // Lọc bỏ những môn đã đăng ký thành công ra khỏi danh sách cần camp tiếp
                        remainingCourses = remainingCourses.filter(c => {
                            const malop = String(c.malop || "").trim().toUpperCase();
                            const mamh = String(c.mamh || "").trim().toUpperCase();
                            const isDone = successKeys.includes(malop) || successKeys.includes(mamh);
                            return !isDone;
                        });
                    }

                    if (remainingCourses.length === 0) {
                        log("success", "🏆 TẤT CẢ CÁC MÔN ĐÃ ĐƯỢC ĐĂNG KÝ THÀNH CÔNG TRỌN VẸN!");
                        alert("🎉 CHÚC MỪNG: TẤT CẢ CÁC MÔN ĐÃ ĐĂNG KÝ THÀNH CÔNG!");
                        break;
                    } else {
                        log("warn", `⚠️ Còn ${remainingCourses.length} môn chưa được (Full sĩ số hoặc lỗi): ${remainingCourses.map(c => c.malop).join(", ")}`);
                        if (Object.keys(loi).length > 0) {
                            log("warn", `Chi tiết lỗi: ${JSON.stringify(loi)}`);
                        }
                    }
                }
            } else {
                log("error", `Vòng ${campRound}: Gửi request chưa thành công.`);
            }

            if (!autoCamp || !isCampingActive) {
                break;
            }

            // Nghỉ giãn cách trước vòng camp tiếp theo để chống spam server và né chặn IP
            const campJitter = Math.floor(Math.random() * 1000) - 500;
            const campDelay = Math.max(1500, intervalMs + campJitter);
            log("warn", `⛺ [Auto-Camp] Nghỉ ${(campDelay / 1000).toFixed(2)}s rồi tự động camp tiếp ${remainingCourses.length} môn còn lại...`);
            await new Promise(r => setTimeout(r, campDelay));
            campRound++;
        }

        isCampingActive = false;
        resetSubmitButton();
    }

    async function pollStatus(authToken) {
        for (let i = 1; i <= 15 && isCampingActive; i++) {
            const pollDelay = 2000 + Math.floor(Math.random() * 1000);
            await new Promise(r => setTimeout(r, pollDelay));
            try {
                const res = await fetch(`${API_BASE}/courses-waiting-processing`, {
                    headers: { "Authorization": `Bearer ${authToken}` }
                });
                if (res.ok) {
                    const data = await res.json();
                    if (data.task_status === "SUCCESS") {
                        const result = data.task_result || {};
                        return result;
                    }
                    log("info", `Đang xử lý (Lần ${i}, status: ${data.task_status})...`);
                }
            } catch (e) {}
        }
        log("warn", "Hết thời gian chờ phản hồi từ server.");
        return null;
    }

    // Tự động kiểm tra và gắn giao diện
    setInterval(() => {
        createFloatingButton();
        injectUI();
        initTurnstileWidget();
    }, 500);

})();
