// [냐냐 요청] 오프라인 사전(OFFLINE_DICT_DB)은 뺐다.
//   하드코딩된 18개짜리라 1,100개 단어장 옆에서는 검색을 어지럽히기만 했다.
//   API 키가 없을 때 도는 추측(runOfflineAutofill)은 어미 규칙만으로 그대로 돈다.
//   이 파일에는 기본 단어(DEFAULT_VOCABULARY)와 공용 도구들이 남아 있다.

        // Custom Toast Notification System
        function showToast(message, type = 'success') {
            const container = document.getElementById('toast-container');
            const toast = document.createElement('div');
            toast.className = `flex items-center gap-3 px-5 py-3.5 rounded-2xl shadow-xl border text-sm font-bold transition-all duration-300 transform translate-y-2 opacity-0 pointer-events-auto max-w-xs md:max-w-md ${
                type === 'success' 
                ? 'bg-emerald-50 border-emerald-100 text-emerald-800' 
                : type === 'error'
                ? 'bg-rose-50 border-rose-100 text-rose-800'
                : 'bg-amber-50 border-amber-100 text-amber-800'
            }`;
            
            const icon = type === 'success' 
                ? '<i class="fa-solid fa-circle-check text-emerald-500 text-base"></i>' 
                : type === 'error'
                ? '<i class="fa-solid fa-triangle-exclamation text-rose-500 text-base"></i>'
                : '<i class="fa-solid fa-lightbulb text-amber-500 text-base"></i>';
                
            toast.innerHTML = `${icon} <span class="flex-1">${message}</span>`;
            container.appendChild(toast);
            
            setTimeout(() => {
                toast.classList.remove('translate-y-2', 'opacity-0');
            }, 10);
            
            setTimeout(() => {
                toast.classList.add('translate-y-2', 'opacity-0');
                setTimeout(() => toast.remove(), 300);
            }, 3000);
        }

        const AudioFX = {
            ctx: null,
            init() {
                if (!this.ctx) {
                    this.ctx = new (window.AudioContext || window.webkitAudioContext)();
                }
            },
            playPunch() {
                this.init();
                const osc = this.ctx.createOscillator();
                const gain = this.ctx.createGain();
                osc.connect(gain);
                gain.connect(this.ctx.destination);
                osc.type = 'triangle';
                osc.frequency.setValueAtTime(150, this.ctx.currentTime);
                osc.frequency.exponentialRampToValueAtTime(40, this.ctx.currentTime + 0.15);
                gain.gain.setValueAtTime(0.8, this.ctx.currentTime);
                gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + 0.15);
                osc.start();
                osc.stop(this.ctx.currentTime + 0.15);
            },
            playBell() {
                this.init();
                const now = this.ctx.currentTime;
                const osc1 = this.ctx.createOscillator();
                const gain1 = this.ctx.createGain();
                osc1.type = 'sine';
                osc1.frequency.setValueAtTime(1200, now);
                gain1.gain.setValueAtTime(0.3, now);
                gain1.gain.exponentialRampToValueAtTime(0.01, now + 1.0);
                osc1.connect(gain1);
                gain1.connect(this.ctx.destination);
                const osc2 = this.ctx.createOscillator();
                const gain2 = this.ctx.createGain();
                osc2.type = 'sine';
                osc2.frequency.setValueAtTime(1500, now);
                gain2.gain.setValueAtTime(0.15, now);
                gain2.gain.exponentialRampToValueAtTime(0.01, now + 0.8);
                osc2.connect(gain2);
                gain2.connect(this.ctx.destination);
                osc1.start(now);
                osc2.start(now);
                osc1.stop(now + 1.0);
                osc2.stop(now + 1.0);
            },
            playSuccess() {
                this.init();
                const now = this.ctx.currentTime;
                const notes = [300, 450, 600];
                notes.forEach((freq, idx) => {
                    const osc = this.ctx.createOscillator();
                    const gain = this.ctx.createGain();
                    osc.connect(gain);
                    gain.connect(this.ctx.destination);
                    osc.frequency.setValueAtTime(freq, now + idx * 0.08);
                    gain.gain.setValueAtTime(0.15, now + idx * 0.08);
                    gain.gain.exponentialRampToValueAtTime(0.005, now + idx * 0.08 + 0.15);
                    osc.start(now + idx * 0.08);
                    osc.stop(now + idx * 0.08 + 0.2);
                });
            },
            playError() {
                this.init();
                const now = this.ctx.currentTime;
                const osc = this.ctx.createOscillator();
                const gain = this.ctx.createGain();
                osc.connect(gain);
                gain.connect(this.ctx.destination);
                osc.type = 'sawtooth';
                osc.frequency.setValueAtTime(180, now);
                osc.frequency.linearRampToValueAtTime(100, now + 0.25);
                gain.gain.setValueAtTime(0.15, now);
                gain.gain.exponentialRampToValueAtTime(0.01, now + 0.25);
                osc.start(now);
                osc.stop(now + 0.25);
            }
        };

        // [냐냐 PATCH-0배치] 전역 음소거 — play* 메서드를 감싸서 음소거 시 소리를 내지 않음
        Object.keys(AudioFX).forEach(k => {
            if (typeof AudioFX[k] === 'function' && k.indexOf('play') === 0) {
                const _orig = AudioFX[k];
                AudioFX[k] = function (...args) {
                    try { if (localStorage.getItem('nyanya_muted') === '1') return; } catch (e) {}
                    return _orig.apply(this, args);
                };
            }
        });

        // JSON 추출 및 파싱 안전 처리 (불필요한 텍스트 우회용)
        // [냐냐 지적] 첨삭 결과가 문장 중간에서 뚝 끊긴 적이 있다. 원인은 AI 가 JSON 문자열 안에
        //   HTML 을 큰따옴표로 적어 보낸 것 — "correctedText": "... <span class="text-red-600">..."
        //   저 class=" 에서 문자열이 끝나버려 뒤가 통째로 날아간다. 프롬프트에도 홑따옴표로
        //   쓰라고 적어뒀지만, 그걸 잊어도 화면이 깨지지 않게 여기서 한 번 더 고친다.
        function repairHtmlQuotesInJson(s) {
            return String(s || '').replace(/<([a-zA-Z][^>]*?)>/g, (tag) =>
                tag.replace(/=\s*"([^"]*)"/g, "='$1'"));
        }

        function extractAndParseJson(text) {
            const firstBrace = text.indexOf('{');
            const lastBrace = text.lastIndexOf('}');
            if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
                const jsonString = text.substring(firstBrace, lastBrace + 1);
                try {
                    return JSON.parse(jsonString);
                } catch (e) {
                    return JSON.parse(repairHtmlQuotesInJson(jsonString));   // 태그 안 따옴표만 바꿔 다시
                }
            }
            throw new Error("No valid JSON object found in response");
        }

        // ============================================================
        // [냐냐 PATCH] Gemini API 키를 브라우저에 직접 저장/조회하는 헬퍼
        // 원래 코드는 apiKey가 항상 빈 문자열("")이라 모든 AI 호출이
        // 100% 실패하고 항상 오프라인 추측 로직으로 빠지고 있었습니다.
        // 이제 사용자가 직접 본인의 무료 Gemini API 키를 등록하면
        // 진짜 AI 응답을 받아올 수 있습니다.
        // ============================================================
        const GEMINI_KEY_STORAGE_NAME = 'nyanya_gemini_api_key';

        function getGeminiApiKey() {
            return (localStorage.getItem(GEMINI_KEY_STORAGE_NAME) || '').trim();
        }

        function hasGeminiApiKey() {
            return getGeminiApiKey().length > 0;
        }

        function openApiKeyModal() {
            const modal = document.getElementById('api-key-modal');
            const input = document.getElementById('api-key-input');
            input.value = getGeminiApiKey();
            modal.classList.remove('hidden');
        }

        function closeApiKeyModal() {
            document.getElementById('api-key-modal').classList.add('hidden');
        }

        function saveApiKey() {
            const input = document.getElementById('api-key-input');
            const value = input.value.trim();
            if (!value) {
                showToast("API 키를 입력해 주세요!", "error");
                return;
            }
            localStorage.setItem(GEMINI_KEY_STORAGE_NAME, value);
            closeApiKeyModal();
            showToast("Gemini API 키가 저장되었습니다! 이제부터 진짜 AI 추천이 작동합니다 ✨", "success");
            updateApiKeyBadge();
        }

        function clearApiKey() {
            localStorage.removeItem(GEMINI_KEY_STORAGE_NAME);
            document.getElementById('api-key-input').value = '';
            showToast("API 키가 삭제되었습니다.", "warning");
            updateApiKeyBadge();
        }

        function updateApiKeyBadge() {
            const badge = document.getElementById('api-key-status-badge');
            if (!badge) return;
            // [냐냐 요청] 설정 메뉴 행 형태. className은 건드리지 않음(레이아웃 깨짐 방지)
            const ok = hasGeminiApiKey();
            badge.innerHTML = `<span class="w-2 h-2 rounded-full ${ok ? 'bg-emerald-500' : 'bg-slate-400'} shrink-0"></span>`
                + `<span class="text-xs font-bold text-slate-700 flex-1">${ok ? 'AI 연결됨' : 'AI 키 미등록'}</span>`
                + `<i class="fa-solid fa-chevron-right text-[10px] text-slate-300"></i>`;
            if (typeof updateSettingsAlertDot === 'function') updateSettingsAlertDot();
        }
        // ============================================================
        // [냐냐 PATCH] 다른 기기로 데이터 옮기기 (이 앱은 서버가 없어서
        // localStorage에만 저장됨 → 기기/브라우저마다 따로 저장되는 게 정상 동작.
        // 수동으로 내보내기/가져오기 해서 다른 기기에 옮길 수 있게 함)
        // ============================================================
        function openBackupModal() {
            // 예전엔 여기서 4개 필드만 담아서, 문법 점수·직접 만든 표·알 상태가 백업에 빠져 있었다.
            // 이제 저장(saveToStorage)과 똑같은 payload 를 쓴다.
            document.getElementById('backup-export-area').value = JSON.stringify(buildDataPayload());
            document.getElementById('backup-import-area').value = '';
            document.getElementById('backup-modal').classList.remove('hidden');
        }

        // 백업이 커서(단어 수백 개) 복사·붙여넣기로 옮기다 잘리는 일이 있다. 파일로도 받게 한다.
        function downloadBackupFile() {
            const json = JSON.stringify(buildDataPayload());
            const stamp = new Date().toISOString().slice(0, 10);
            const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
            const a = document.createElement('a');
            a.href = url;
            a.download = `nyanya-backup-${stamp}.json`;
            document.body.appendChild(a);
            a.click();
            a.remove();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
            showToast("백업 파일을 저장했어요! 안전한 곳에 보관해 주세요 💾", "success");
        }

        // 받아둔 백업 파일을 그대로 가져오기 칸에 넣어준다.
        function loadBackupFile(input) {
            const file = input.files && input.files[0];
            if (!file) return;
            const reader = new FileReader();
            reader.onload = () => {
                document.getElementById('backup-import-area').value = String(reader.result || '');
                showToast("파일을 불러왔어요. 아래 '가져오기'를 눌러 주세요!", "info");
            };
            reader.onerror = () => showToast("파일을 읽지 못했어요.", "error");
            reader.readAsText(file);
            input.value = '';
        }

        function closeBackupModal() {
            document.getElementById('backup-modal').classList.add('hidden');
        }

        function copyBackupExport() {
            const area = document.getElementById('backup-export-area');
            area.select();
            try {
                navigator.clipboard.writeText(area.value);
                showToast("복사했어요! 다른 기기의 '가져오기'에 붙여넣어 주세요 📋", "success");
            } catch (e) {
                document.execCommand('copy');
                showToast("복사했어요! 다른 기기의 '가져오기'에 붙여넣어 주세요 📋", "success");
            }
        }

        function importBackupData() {
            const raw = document.getElementById('backup-import-area').value.trim();
            if (!raw) {
                showToast("붙여넣을 데이터가 없어요!", "error");
                return;
            }
            let parsed;
            try {
                parsed = JSON.parse(raw);
            } catch (e) {
                showToast("데이터 형식이 올바르지 않아요. 복사한 내용 전체를 그대로 붙여넣어 주세요!", "error");
                return;
            }
            if (!parsed || !Array.isArray(parsed.vocabulary)) {
                showToast("단어장 데이터를 찾을 수 없어요. 올바른 백업 내용인지 확인해 주세요!", "error");
                return;
            }
            showConfirm(
                "현재 기기의 데이터를 덮어쓸까요?",
                `가져올 데이터에는 단어 ${parsed.vocabulary.length}개가 들어있어요. 현재 이 기기에 저장된 데이터는 사라집니다.`,
                () => {
                    // 불러오기와 같은 경로를 써서 필드가 하나 빠지는 일이 없게 한다.
                    // (예전 4개짜리 백업도 그대로 들어온다 — 없는 값은 초기값이 된다)
                    applyDataPayload(parsed);
                    saveToStorage();
                    if (typeof S3 !== 'undefined' && S3.primary) S3.replaceAll();   // [냐냐 결정] 새 저장소도 통째로 바꾼다
                    renderWordList();
                    updateStats();
                    renderDiary();
                    if (typeof renderGrammarTables === 'function') renderGrammarTables();
                    closeBackupModal();
                    showToast(`단어 ${vocabulary.length}개를 이 기기로 가져왔어요! 🎉`, "success");
                }
            );
        }
        // ============================================================

        // Live Gemini API Connector Utility
        // [냐냐 요청] 앱 전체가 Flash-Lite 하나만 쓴다. 예전엔 '정밀한 판단은 Flash' 라고 적어뒀는데
        //   실제로는 그 상수를 아무 데서도 안 써서 주석만 남아 있었다 — 헷갈리니 지운다.
        //   2026-09-02 에 Flash(gemini-3-flash-preview)로 재봤다: 미션 문장 생성이 10~31초였다
        //   (Lite 는 5.5~6.4초). 문장 품질도 눈에 띄게 낫지 않아서 올리지 않기로 했다.
        const GEMINI_MODEL_FLASH_LITE = 'gemini-3.1-flash-lite';
        // ============================================================
        // [냐냐 요청] 채점은 '생각' 을 끈다 (2026-10-02) — 첨삭 네 탭 채점 + 쓰기 복습·퀴즈 주관식 채점.
        //   'low' 는 6/24 처음 만들 때 들어간 기본값일 뿐 따로 정한 적이 없었다.
        //   같은 답으로 low / minimal 을 견줘보니 판정이 네 번 다 똑같았다 (맞는 답 · 틀린 답 ·
        //   자유 작문 비교급 · 세 문장짜리 — 노트 10개 · 단어 17개까지 같음). 시간은
        //   7.6→4.1 · 7.1→4.0 · 6.9→3.5초. 쓰기 복습 채점은 1.5→1.2초.
        //   ⚠️ 문장을 '만드는' 쪽(미션 출제·질문 생성)은 그대로 low 다 — minimal 로 해보니
        //      '저것은 뭐야' 처럼 프롬프트가 금지한 흐릿한 문장이 바로 나왔다. 시제 제한도 생각이 필요하다.
        //   판정이 이상해지면 이 한 줄을 'low' 로 돌리면 된다.
        //   ⚠️ [냐냐 결정] 같은 날 'low' 로 되돌렸다 (2026-10-02). 관용구 미션 '요즘 너의 스페인어 실력은 어때?' 에
        //      '¿Estos días hablas español?'(스페인어 하니?) 를 minimal 이 두 번 중 한 번 정답으로 넘겼다 —
        //      low 는 두 번 다 뜻이 다르다고 잡았다. "속도보다 판정이 틀리는 게 더 해롭다." 채점은 다시 7~9초.
        //      상수는 남겨둔다 — 다시 재볼 때 이 한 줄만 바꾸면 된다.
        //   [냐냐 요청] 채점만 3.5 Flash-Lite · medium 으로 (2026-10-06). 나머지 호출은 3.1 그대로.
        //      같은 미션 답으로 재보니 3.5 는 low·minimal 이면 생각을 아예 안 한다 (생각 토큰 0, 2초) —
        //      그래서 'estás' 활용 틀림도, 'hablas español' 뜻 틀림도 정답으로 넘겼다.
        //      medium 은 생각 ~2,500 토큰, 10초 안팎으로 둘 다 잡았다 (3.1 low 는 같은 날 9~14초).
        //      되돌리기: 아래 두 줄을 GEMINI_MODEL_FLASH_LITE · 'low' 로.
        //      ⚠️ 3.5 에 'low' 를 주면 생각이 꺼진다 — 채점 모델을 3.5 로 두는 동안 'low' 로 내리지 말 것.
        // ============================================================
        const GEMINI_MODEL_GRADE = 'gemini-3.5-flash-lite';
        const AI_GRADE_THINKING = 'medium';
        //   timeoutMs: 재시도까지 다 합친 기다림 상한 (0 = 제한 없음). 넘기면 err.timedOut 을 달아 던진다.
        //   fastFail: 5xx 를 다시 시도하지 않고 바로 던진다 — 채점 3.5 가 과부하(503)일 때 3.1 로 곧장 넘기려고 (callGemini 가 켠다)
        async function callGeminiRaw(promptText, systemInstruction = '', jsonSchema = null, thinkingLevel = 'low', model = GEMINI_MODEL_FLASH_LITE, timeoutMs = 0, fastFail = false) {
            const apiKey = getGeminiApiKey(); // [PATCH] 더 이상 빈 문자열이 아니라 사용자가 등록한 실제 키를 사용
            if (!apiKey) {
                throw new Error("NO_API_KEY");
            }
            const apiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;
            
            const payload = {
                contents: [{ parts: [{ text: promptText }] }]
            };
            
            if (systemInstruction) {
                payload.systemInstruction = {
                    parts: [{ text: systemInstruction }]
                };
            }
            
            // [PATCH-속도개선] Gemini 3 계열은 기본적으로 깊게 "생각"하고 답하느라 느림.
            // 단순 사전조회/문장채점 수준에는 깊은 추론이 필요 없으므로 thinkingLevel을 낮춰서
            // 체감 응답속도를 크게 끌어올림. (minimal/low = 가장 빠름)
            payload.generationConfig = {
                thinkingConfig: { thinkingLevel: thinkingLevel.toUpperCase() },
                // [냐냐 요청] 768은 너무 빠듯했음 — 첨삭 응답(총평+단어분석+수정내역+팁)이
                //   한국어라 토큰을 많이 먹어서 JSON이 중간에 잘리는 일이 잦았다.
                //   상한일 뿐이라 짧은 응답은 그대로 짧게 끝나고 요금도 안 늘어난다.
                //   [냐냐 요청] 2048 → 4096. usedWords·usedGrammar 배열이 붙으면서 응답이 더
                //   길어졌고, 잘리면 JSON 파싱이 깨져 '네트워크 문제'처럼 보였다.
                maxOutputTokens: 4096
            };
            if (jsonSchema) {
                payload.generationConfig.responseMimeType = "application/json";
                payload.generationConfig.responseSchema = jsonSchema;
            }
            
            // [PATCH-에러분류] 401/403(키 오류), 429(요청 과다/한도초과)는 재시도해도 똑같이 실패하므로
            // 즉시 정확한 원인을 담아 에러를 던짐. 그 외(네트워크 끊김, 5xx)는 여러 번 재시도해서
            // 일시적인 통신/서버 문제는 사용자가 다시 누르지 않아도 알아서 복구되게 함.
            let delay = 500;
            const MAX_ATTEMPTS = 4; // 최초 1회 + 재시도 3회
            const deadline = timeoutMs ? Date.now() + timeoutMs : 0;
            const timeoutError = () => { const err = new Error(`Timed out after ${timeoutMs}ms`); err.timedOut = true; return err; };
            for (let i = 0; i < MAX_ATTEMPTS; i++) {
                let timer = null;
                try {
                    let signal;
                    if (deadline) {
                        const left = deadline - Date.now();
                        if (left <= 0) throw timeoutError();
                        const ctl = new AbortController();
                        timer = setTimeout(() => ctl.abort(), left);
                        signal = ctl.signal;
                    }
                    const response = await fetch(apiUrl, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify(payload),
                        signal
                    });
                    if (!response.ok) {
                        const errBody = await response.text().catch(() => '');
                        let apiStatus = '';
                        let apiMessage = '';
                        try {
                            const parsed = JSON.parse(errBody);
                            apiStatus = parsed?.error?.status || '';
                            apiMessage = parsed?.error?.message || '';
                        } catch (parseErr) { /* 본문이 JSON이 아닐 수도 있음 */ }
                        const err = new Error(`API response status ${response.status}: ${apiMessage || errBody}`);
                        err.status = response.status;
                        err.apiStatus = apiStatus;
                        err.body = errBody;   // 429 가 하루 한도인지(PerDay) 분당인지는 본문 details 에만 있다
                        throw err;
                    }
                    const result = await response.json();
                    const cand = result.candidates?.[0];
                    const text = cand?.content?.parts?.[0]?.text || '';
                    // [냐냐 요청] 잘리거나 빈 응답을 여기서 잡아낸다.
                    //   예전엔 잘린 JSON을 그대로 돌려줘서 파싱이 깨졌고, 그 에러엔 status 가 없어
                    //   '네트워크 문제'로 안내됐다. 서버가 끊긴 줄 알기 딱 좋았다.
                    const finishReason = cand?.finishReason || '';
                    if (finishReason === 'MAX_TOKENS') {
                        const err = new Error('Response truncated (MAX_TOKENS)');
                        err.finishReason = 'MAX_TOKENS';
                        throw err;
                    }
                    if (!text) {
                        const reason = finishReason || result.promptFeedback?.blockReason || 'EMPTY';
                        const err = new Error(`Empty response (${reason})`);
                        err.finishReason = reason;
                        throw err;
                    }
                    return text;
                } catch (e) {
                    if (deadline && e.name === 'AbortError') e = timeoutError();
                    // 키 오류/요청형식 오류/한도초과는 재시도해도 소용없으므로 즉시 중단.
                    //   잘린 응답(MAX_TOKENS)도 다시 물어봐야 똑같이 잘리므로 바로 알린다.
                    const permanent = e.status === 400 || e.status === 401 || e.status === 403
                        || e.status === 429 || e.finishReason === 'MAX_TOKENS' || e.timedOut
                        || (fastFail && e.status >= 500);
                    if (i === MAX_ATTEMPTS - 1 || permanent) throw e;
                    if (deadline && Date.now() + delay >= deadline) throw timeoutError();
                    await new Promise(resolve => setTimeout(resolve, delay));
                    delay *= 2; // 0.5s → 1s → 2s 점진적으로 늘려가며 재시도
                } finally {
                    clearTimeout(timer);
                }
            }
        }

        // ============================================================
        // [냐냐 요청] 3.5 가 멈추면 10분 동안 건너뛴다 (2026-10-14).
        //   10/13 저녁부터 3.5 Flash-Lite 가 구글 쪽 과부하(503 high demand)로 오래 멈췄다 — 'Say OK' 한 줄도 30초 무응답.
        //   그동안 채점은 매번 3.5 를 20초 기다린 뒤 3.1 로, 단어 추천은 15초 기다린 뒤 3.1 로 가서 한 번에 20~30초씩 걸렸다.
        //   3.5 가 시간 초과·5xx 를 내면 그때부터 10분은 3.5 를 부르지 않고 바로 3.1 로 간다 (생각 medium·high 는 3.1 low 로 —
        //   채점이 3.1 로 넘어갈 때 쓰던 그 설정). 10분 뒤 다시 3.5 를 한 번 해 보고 되면 원래대로.
        //   3.5 가 멀쩡하면 아무것도 달라지지 않는다. 기기마다 따로 기억한다 (localStorage).
        //   ⚠️ 429(한도)·400·401·403 은 모델 탓이 아니라 건너뛰기를 켜지 않는다.
        // ============================================================
        const GRADE_DOWN_KEY = 'nyanya_grade_model_down_until';
        const GRADE_DOWN_MS = 10 * 60 * 1000;
        let gradeDownUntil = 0;
        try { gradeDownUntil = Number(localStorage.getItem(GRADE_DOWN_KEY)) || 0; } catch (e) {}
        function isGradeModelDown() { return Date.now() < gradeDownUntil; }
        function markGradeModelDown() {
            gradeDownUntil = Date.now() + GRADE_DOWN_MS;
            try { localStorage.setItem(GRADE_DOWN_KEY, String(gradeDownUntil)); } catch (e) {}
            console.warn(`${GEMINI_MODEL_GRADE} 가 멈춘 것 같아 10분 동안 ${GEMINI_MODEL_FLASH_LITE} 로 바로 갑니다`);
        }
        async function callGemini(promptText, systemInstruction = '', jsonSchema = null, thinkingLevel = 'low', model = GEMINI_MODEL_FLASH_LITE, timeoutMs = 0) {
            //   [냐냐 지적] 모델을 안 정한 호출(3.1 하나뿐이던 21곳 — 문법 힌트·번역·게임 채점·뜻 채우기 …)도
            //   3.1 에 5초 먼저 기회를 주고, 답이 없으면 3.5 Lite 도 같이 묻는다 (2026-12-01). 모델을 일부러 적은 호출은 그대로.
            //   3.5 Lite 는 low·minimal 이면 생각이 꺼져 답이 흐려지니 medium (minimal 을 부른 곳은 빠른 게 목적이라 그대로 minimal).
            if (arguments.length < 5 && !timeoutMs && typeof raceGeminiChain === 'function') {
                const backupLevel = String(thinkingLevel).toLowerCase() === 'minimal' ? 'minimal' : 'medium';
                const tries = [[GEMINI_MODEL_FLASH_LITE, thinkingLevel]];
                if (!isGradeModelDown()) tries.push([GEMINI_MODEL_GRADE, backupLevel]);
                const okText = (t) => { if (!t) return ''; if (!jsonSchema) return t; try { return (typeof extractAndParseJson !== 'function' || extractAndParseJson(t)) ? t : ''; } catch (e) { return ''; } };
                return raceGeminiChain(tries, (m, lvl, isLite) =>
                    callGeminiRaw(promptText, systemInstruction, jsonSchema, lvl, m, isLite ? 0 : 30000, !isLite).then(okText), 'AI(기본)');
            }
            const isGrade = model === GEMINI_MODEL_GRADE && GEMINI_MODEL_GRADE !== GEMINI_MODEL_FLASH_LITE;
            if (isGrade && isGradeModelDown()) {
                const lvl = /^(medium|high)$/i.test(thinkingLevel) ? 'low' : thinkingLevel;
                return callGeminiRaw(promptText, systemInstruction, jsonSchema, lvl, GEMINI_MODEL_FLASH_LITE, 0);   // 3.1 쪽엔 시간 제한을 안 건다 (callGeminiGrade 와 같은 까닭)
            }
            try {
                //   [냐냐 지적] 쓰기 복습이 틀릴 때마다 너무 느렸다 (2026-10-16) — 3.5 가 503 을 내면 같은 3.5 로 0.5·1·2초 다시 시도하느라
                //   제한 시간(8초)을 다 쓰고 나서야 3.1 로 넘어갔다. 채점 3.5 는 5xx 면 다시 시도하지 않고 바로 던져서
                //   callGeminiGrade 가 곧장 3.1 로 받게 한다 (그리고 아래에서 10분 건너뛰기가 켜진다).
                return await callGeminiRaw(promptText, systemInstruction, jsonSchema, thinkingLevel, model, timeoutMs, isGrade);
            } catch (e) {
                const down = e && (e.timedOut || [500, 502, 503, 504].includes(e.status));
                if (isGrade && down) markGradeModelDown();
                throw e;
            }
        }

        // [냐냐 요청] 채점 전용 — 3.5 가 막히면 3.1 로 다시 채점한다 (2026-10-06).
        //   바꾼 바로 그날 3.5 가 몇 분씩 '사용자가 많다'(503)만 돌려줬다. 같은 때 3.1 은 멀쩡했다.
        //   키 오류·요청 형식 오류는 모델을 바꿔도 똑같으니 그대로 던진다.
        //   3.1 은 예전 채점 설정(low) 그대로 — 그 설정으로 뜻 틀림까지 잡던 것을 10/2 에 확인했다.
        //   [냐냐 요청] 시간 제한도 둔다 — 3.5 가 오류 없이 마냥 늦을 때가 있었다 (쓰기 복습 채점 9초, 한 번은 45초 넘게).
        //     첨삭 채점은 평소 10~13초라 20초, 쓰기 복습·퀴즈 채점은 평소 1~2초라 5초(10/16 에 8초 → 5초). 넘기면 3.1 로 넘긴다.
        //     3.1 쪽엔 제한을 안 건다 — 거기서 끊으면 채점을 못 받는다.
        async function callGeminiGrade(promptText, systemInstruction, jsonSchema, timeoutMs = 20000) {
            try {
                return await callGemini(promptText, systemInstruction, jsonSchema, AI_GRADE_THINKING, GEMINI_MODEL_GRADE, timeoutMs);
            } catch (e) {
                const sameEverywhere = String(e && e.message || '').includes('NO_API_KEY')
                    || e.status === 400 || e.status === 401 || e.status === 403;
                if (sameEverywhere || GEMINI_MODEL_GRADE === GEMINI_MODEL_FLASH_LITE) throw e;
                console.warn(`채점: ${GEMINI_MODEL_GRADE} 실패 → ${GEMINI_MODEL_FLASH_LITE} 로 다시`, e);
                return await callGemini(promptText, systemInstruction, jsonSchema, 'low', GEMINI_MODEL_FLASH_LITE);
            }
        }

        // ============================================================
        // [냐냐 지적] 문장 만들기 — 3.1 이 막히면 3.5 가 받는다 (2026-10-31).
        //   "복습 랜덤 문장 생성 실패했다고 계속 나와" — 그 시각 3.1 Flash-Lite 는 503(high demand) 이거나 40초 넘게 무응답,
        //   3.5 Flash-Lite 0.8초 · 3.5 Flash 3초로 멀쩡했다. 미션·질문 생성은 3.1 하나뿐이라 그대로 실패로 끝났다.
        //   평소엔 지금처럼 3.1 low. 5xx·429·15초 넘김이면 다시 시도하지 않고 3.5 쪽으로 넘긴다 (순서는 아래).
        //   ⚠️ 3.5 Lite 는 low 면 생각이 꺼져 흐릿한 문장이 나오니 medium 으로. 시간 넘김은 10분 기억해 3.1 을 또 기다리지 않는다.
        //   ⚠️ 문장 만들기와 AI 대화(같은 날 냐냐님 요청)에만 쓴다 — 단어 등록 활용표는 3.5 가 깨뜨린 적이 있어서(10/6) 여기로 돌리지 말 것.
        // ============================================================
        const WITH_BACKUP_LITE_MS = 15000;
        const WITH_BACKUP_NEXT_MS = 25000;
        const WITH_BACKUP_SKIP_MS = 10 * 60 * 1000;
        let liteSkipUntil = 0;
        //   대화(스페인어 설명)는 3.5 Flash 부터 — 3.5 Lite medium 은 같은 질문 3번에 'todav&iacute;a' · 'todavίa'(그리스 글자) 가 섞여 나왔다.
        //   한글 문장 만들기는 Lite 부터 — Flash 는 첨삭 경주와 하루 한도를 같이 쓴다.
        const BACKUP_SENTENCE = [[GEMINI_MODEL_GRADE, 'medium'], ['gemini-3.5-flash', 'low']];
        const BACKUP_CHAT = [['gemini-3.5-flash', 'low'], [GEMINI_MODEL_GRADE, 'medium']];
        function isGeminiBusy(e) { return !!e && (e.timedOut || e.status === 429 || e.status >= 500); }
        //   [냐냐 지적] "재미나이 api 개느려 — 거의 모든 곳" (2026-12-01). 그 시각 3.1 Lite 는 한 줄에 4~16초, 3.5 Lite 0.8초.
        //   예전엔 3.1 이 15초 동안 답이 없어야 다음 모델로 넘어갔다. 이제 3.1 에 GEMINI_HEAD_START_MS 만 먼저 기회를 주고,
        //   그때까지 답이 없으면 다음 모델도 **같이** 걸어 먼저 온 답을 쓴다 (앞 모델은 끊지 않는다 — 그쪽이 먼저 오면 그걸 쓴다).
        //   어느 쪽이 실패하면 기다리지 않고 바로 그다음 모델을 건다. 3.1 이 멀쩡한 날은 5초 안에 오니 지금과 같다.
        const GEMINI_HEAD_START_MS = 5000;
        function raceGeminiChain(tries, run, label) {
            return new Promise((resolve, reject) => {
                let i = 0, left = 0, done = false, last = null, timer = null;
                const next = () => {
                    clearTimeout(timer);
                    while (i < tries.length && tries[i][0] === GEMINI_MODEL_FLASH_LITE && Date.now() < liteSkipUntil) i++;
                    if (i >= tries.length) { if (!left && !done) { done = true; reject(last || new Error('빈 답')); } return; }
                    const [model, level] = tries[i++];
                    const isLite = model === GEMINI_MODEL_FLASH_LITE;
                    left++;
                    run(model, level, isLite).then(t => {
                        left--;
                        if (done) return;
                        if (t) { done = true; clearTimeout(timer); resolve(t); } else next();
                    }, e => {
                        left--;
                        if (done) return;
                        if (!isGeminiBusy(e)) { done = true; clearTimeout(timer); reject(e); return; }
                        if (isLite && e.timedOut) liteSkipUntil = Date.now() + WITH_BACKUP_SKIP_MS;
                        console.warn(`${label}: ${model} 막힘 → 다음 모델로`, e);
                        last = e;
                        next();
                    });
                    if (i < tries.length) timer = setTimeout(next, GEMINI_HEAD_START_MS);
                };
                next();
            });
        }
        async function callGeminiWithBackup(promptText, systemInstruction, jsonSchema, backups = BACKUP_SENTENCE) {
            const tries = [[GEMINI_MODEL_FLASH_LITE, 'low'], ...backups];
            const okText = (t) => { if (!t) return ''; if (!jsonSchema) return t; try { return (typeof extractAndParseJson !== 'function' || extractAndParseJson(t)) ? t : ''; } catch (e) { return ''; } };
            return raceGeminiChain(tries, (model, level, isLite) =>
                callGeminiRaw(promptText, systemInstruction, jsonSchema, level, model, isLite ? WITH_BACKUP_LITE_MS : WITH_BACKUP_NEXT_MS, true).then(okText), 'AI');
        }

        // ============================================================
        // [냐냐 요청] 첨삭 채점은 Flash 두 개에 같이 묻고 먼저 온 답을 쓴다 (2026-10-17)
        //   '너희들, 어제 내가 빌린…' 미션에서 3.5 Flash-Lite 가 앞의 Vosotros 를 주어로 보고 pedié → pedisteis,
        //   맞게 쓴 dároslas → 틀린 'voy a os las dar' 로 고쳤다. 같은 프롬프트로 재보니(10/17, 8번):
        //     3.5 Flash-Lite medium 9.7초 · 3.5 Flash low 6.1/5.8초 · 3.6 5.6/13.9초 · 3.7 8.4초 · 3.8 8.3/11.0초 — Flash 는 다 맞혔다
        //     ('요즘 스페인어 실력 어때?' 에 '¿Estos días hablas español?' 뜻 틀림도). 3.8 은 학생 낱말을 가장 잘 살린다.
        //   냐냐님 결정: 3.5 Flash 와 3.8 Flash 를 동시에 — 한도(무료 하루 ~20번)는 모델마다 따로라 첨삭 횟수는 그대로이고,
        //   한쪽이 느리거나 막혀도 다른 쪽이 받는다. 둘 다 못 쓰면 예전 채점(callGeminiGrade: 3.5 Lite → 3.1)으로.
        //   하루 한도(429 PerDay)에 걸린 모델은 한도가 다시 차는 미국 서부 자정(한국 오후 4~5시)까지 건너뛴다. 분당 한도면 1분만.
        //   끊지 않는다 — 25초 지나도 Flash 답이 없으면 예전 채점도 같이 걸어서 먼저 온 것을 쓴다.
        //   쓰기 복습·퀴즈 주관식(하루 수십 번)은 여기 안 탄다 — 그대로 aiGradeRace.
        // ============================================================
        const ESSAY_GRADE_MODELS = ['gemini-3.5-flash', 'gemini-3.8-flash'];
        const ESSAY_GRADE_THINKING = 'low';
        const ESSAY_BLOCK_KEY = 'nyanya_essay_model_block';
        function essayBlocks() { try { return JSON.parse(localStorage.getItem(ESSAY_BLOCK_KEY) || '{}') || {}; } catch (e) { return {}; } }
        function nextPacificMidnight() {
            //   지금 미국 서부 시각을 읽어서 그날 자정까지 남은 시간을 더한다 (서머타임은 Intl 이 맞춰 준다)
            const now = new Date();
            const pt = new Date(now.toLocaleString('en-US', { timeZone: 'America/Los_Angeles' }));
            const left = (24 * 3600 - (pt.getHours() * 3600 + pt.getMinutes() * 60 + pt.getSeconds())) * 1000;
            return now.getTime() + left + 60 * 1000;
        }
        function blockEssayModel(model, e) {
            const daily = /per.?day|daily/i.test(String(e && e.body || '') + String(e && e.message || ''));
            const b = essayBlocks();
            b[model] = daily ? nextPacificMidnight() : Date.now() + 60 * 1000;
            try { localStorage.setItem(ESSAY_BLOCK_KEY, JSON.stringify(b)); } catch (err) {}
            console.warn(`첨삭: ${model} 한도 — ${daily ? '오늘은' : '1분 동안'} 건너뜁니다`);
        }
        let lastEssayGradeModel = '';
        //   [냐냐 요청] 어느 모델이 몇 초에 채점했는지 — 결과 카드와 첨삭 노트에 남긴다 (뭐가 맞는지 견주려고)
        let lastEssayGrade = null;   // { m: '3.5 Flash', s: 6.1 }
        function essayModelLabel(m) {
            if (m === 'fallback') return (typeof isGradeModelDown === 'function' && isGradeModelDown()) ? '3.1 Lite' : 'Lite';
            const x = String(m || '').match(/gemini-([\d.]+)-flash(-lite)?/);
            return x ? `${x[1]} Flash${x[2] ? '-Lite' : ''}` : String(m || '');
        }
        async function callGeminiEssay(promptText, systemInstruction, jsonSchema) {
            lastEssayGrade = null;
            const t0 = Date.now();
            const b = essayBlocks();
            const models = ESSAY_GRADE_MODELS.filter(m => !(b[m] > Date.now()));
            const okText = (t) => { try { return !!(t && (typeof extractAndParseJson !== 'function' || extractAndParseJson(t))); } catch (e) { return false; } };
            return new Promise((resolve, reject) => {
                let done = false, left = 0, lastErr = null, fallbackOn = false, timer = null;
                const win = (t, m) => { if (done) return; done = true; clearTimeout(timer); lastEssayGradeModel = m; lastEssayGrade = { m: essayModelLabel(m), s: Math.round((Date.now() - t0) / 100) / 10 }; console.log(`첨삭 채점: ${m} ${lastEssayGrade.s}초`); resolve(t); };
                const lose = (e) => { lastErr = e; left--; if (!done && left <= 0) { if (!fallbackOn) startFallback(); else { done = true; clearTimeout(timer); reject(lastErr); } } };
                const ask = (m) => {
                    left++;
                    callGeminiRaw(promptText, systemInstruction, jsonSchema, ESSAY_GRADE_THINKING, m)
                        .then(t => okText(t) ? win(t, m) : lose(new Error('빈 답')))
                        .catch(e => {
                            const msg = String(e && e.message || '');
                            if (msg.includes('NO_API_KEY') || e.status === 401 || e.status === 403) { if (!done) { done = true; clearTimeout(timer); reject(e); } return; }
                            if (e.status === 429) blockEssayModel(m, e);
                            lose(e);
                        });
                };
                const startFallback = () => {
                    if (fallbackOn || done) return;
                    fallbackOn = true; left++;
                    callGeminiGrade(promptText, systemInstruction, jsonSchema, 0).then(t => win(t, 'fallback')).catch(lose);
                };
                if (!models.length) { startFallback(); return; }
                models.forEach(ask);
                timer = setTimeout(startFallback, 25000);
            });
        }

        // ============================================================
        // [냐냐 지적] AI 질문하기가 느리다 (2026-10-22) — 답이 다 만들어질 때까지 '생각하는 중...' 만 보였다.
        //   흘려 받기(streamGenerateContent, SSE)로 바꿔 글자가 만들어지는 대로 보여준다. 모델·생각 수준은 그대로.
        //   onText(지금까지 받은 글 전부) 를 받을 때마다 부른다. 실패하면 던진다 — 부르는 쪽이 예전 방식으로 다시 묻는다.
        // ============================================================
        //   firstTextMs: 첫 글자가 올 때까지의 상한 (없으면 제한 없음). 글이 오기 시작하면 끊지 않는다. 넘기면 err.timedOut.
        async function streamGemini(promptText, systemInstruction, thinkingLevel, onText, model, firstTextMs = 0) {
            const apiKey = getGeminiApiKey();
            if (!apiKey) throw new Error('NO_API_KEY');
            const m = model || GEMINI_MODEL_FLASH_LITE;
            const payload = { contents: [{ parts: [{ text: promptText }] }],
                generationConfig: { thinkingConfig: { thinkingLevel: String(thinkingLevel || 'low').toUpperCase() }, maxOutputTokens: 4096 } };
            if (systemInstruction) payload.systemInstruction = { parts: [{ text: systemInstruction }] };
            const ctl = firstTextMs ? new AbortController() : null;
            let timer = ctl ? setTimeout(() => ctl.abort(), firstTextMs) : null;
            try {
                const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${m}:streamGenerateContent?alt=sse&key=${apiKey}`,
                    { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload), signal: ctl ? ctl.signal : undefined });
                if (!res.ok || !res.body) {
                    const err = new Error(`API response status ${res.status}`);
                    err.status = res.status;
                    try { err.body = await res.text(); } catch (e) {}
                    throw err;
                }
                const reader = res.body.getReader();
                const dec = new TextDecoder();
                let buf = '', text = '';
                for (;;) {
                    const { value, done } = await reader.read();
                    if (done) break;
                    buf += dec.decode(value, { stream: true });
                    let i;
                    while ((i = buf.indexOf('\n')) >= 0) {
                        const line = buf.slice(0, i).trim();
                        buf = buf.slice(i + 1);
                        if (!line.startsWith('data:')) continue;
                        try {
                            const j = JSON.parse(line.slice(5).trim());
                            const parts = (((j.candidates || [])[0] || {}).content || {}).parts || [];
                            const add = parts.filter(p => p && !p.thought && typeof p.text === 'string').map(p => p.text).join('');
                            if (add) {
                                clearTimeout(timer);
                                text += add;
                                if (typeof onText === 'function') onText(text);
                            }
                        } catch (e) { /* 덜 온 줄 — 다음 조각과 이어진다 */ }
                    }
                }
                return text;
            } catch (e) {
                if (ctl && e.name === 'AbortError') {
                    const err = new Error(`No text after ${firstTextMs}ms`);
                    err.timedOut = true;
                    throw err;
                }
                throw e;
            } finally {
                clearTimeout(timer);
            }
        }

        // [냐냐 요청] AI 질문하기도 3.1 이 막히면 3.5 가 받는다 (2026-10-31) — callGeminiWithBackup 과 같은 차례를 흘려 받기로.
        //   앞 모델이 글을 조금 보내다 끊겨도 다음 모델의 글이 onText 로 그 자리를 덮는다.
        async function streamGeminiWithBackup(promptText, systemInstruction, onText) {
            const tries = [[GEMINI_MODEL_FLASH_LITE, 'low'], ...BACKUP_CHAT];
            let last = null;
            for (const [model, level] of tries) {
                const isLite = model === GEMINI_MODEL_FLASH_LITE;
                if (isLite && Date.now() < liteSkipUntil) continue;
                try {
                    //   흘려 받기는 두 모델 글이 한 칸에 섞이니 경주 대신 첫 글자 제한만 줄인다 (15초 → 6초, 2026-12-01)
                    const text = await streamGemini(promptText, systemInstruction, level, onText, model, isLite ? 6000 : WITH_BACKUP_NEXT_MS);
                    if (text) return text;
                } catch (e) {
                    if (!isGeminiBusy(e)) throw e;
                    if (isLite && e.timedOut) liteSkipUntil = Date.now() + WITH_BACKUP_SKIP_MS;
                    console.warn(`AI 질문하기: ${model} 막힘 → 다음 모델로`, e);
                    last = e;
                }
            }
            if (last) throw last;
            return '';
        }

        // [PATCH-에러분류] callGemini가 던진 에러를 사용자에게 보여줄 정확한 한국어 메시지로 변환
        function describeGeminiError(e) {
            const msg = String(e && e.message || '');
            if (msg.includes('NO_API_KEY')) {
                return "API 키가 없어서 AI를 사용할 수 없습니다.";
            }
            if (e && e.status === 401 || e && e.status === 403) {
                return "Gemini API 키가 유효하지 않아요. 우측 상단 배지에서 키를 다시 확인해 주세요.";
            }
            if (e && e.status === 429) {
                return "요청이 너무 많아서 잠시 제한됐어요 (무료 요금제는 분당/일일 요청 수 제한이 있어요). 1분 정도 후에 다시 시도해 주세요.";
            }
            if (e && e.status === 400) {
                return "요청 형식에 문제가 생겼어요. 잠시 후 다시 시도해 주세요.";
            }
            if (e && (e.status >= 500)) {
                return "Gemini 서버에 일시적인 문제가 있어요. 잠시 후 다시 시도해 주세요.";
            }
            // [냐냐 요청] 잘린 응답·빈 응답을 '네트워크 문제'로 뭉뚱그리지 않는다.
            //   원인이 다르면 대처도 달라서 (문장을 줄이는 것 vs 인터넷 확인) 구분해서 알려준다.
            if (e && e.finishReason === 'MAX_TOKENS') {
                return "AI 답변이 너무 길어져서 중간에 잘렸어요. 문장을 조금 짧게 해서 다시 시도해 주세요.";
            }
            if (e && (e.finishReason === 'SAFETY' || e.finishReason === 'RECITATION')) {
                return "AI가 이 문장에는 답변을 만들지 않았어요. 문장을 조금 바꿔서 다시 시도해 주세요.";
            }
            if (e && e.finishReason) {
                return "AI가 답변을 만들지 못했어요. 잠시 후 다시 시도해 주세요.";
            }
            if (msg.includes('No valid JSON') || e instanceof SyntaxError) {
                return "AI 답변을 읽지 못했어요 (형식 오류). 다시 시도해 주세요.";
            }
            //   [냐냐 지적] "AI 연결 끊겼대" (2026-12-15) — 모델들이 30초 안에 답을 못 해 멈춘 것도 '인터넷 연결 확인' 으로 떴다.
            //   인터넷은 멀쩡했다 (바로 다시 하니 2초). 늦어서 멈춘 건 따로 알린다.
            if (e && e.timedOut) {
                return "AI 가 너무 늦어서 기다리다 멈췄어요 (구글 쪽이 붐비는 중). 잠시 후 다시 눌러 주세요.";
            }
            return "AI 통신 중 네트워크 문제가 발생했어요. 인터넷 연결을 확인하고 다시 시도해 주세요.";
        }

        // [PATCH-속도개선] 같은 단어를 다시 조회할 때 AI를 또 호출하지 않고 즉시 재사용하기 위한 캐시
        const AI_WORD_CACHE_KEY = 'nyanya_ai_word_cache';
        function getAiWordCache() {
            try { return JSON.parse(localStorage.getItem(AI_WORD_CACHE_KEY) || '{}'); }
            catch (e) { return {}; }
        }
        function saveAiWordCache(word, result) {
            const cache = getAiWordCache();
            cache[word.toLowerCase().trim()] = result;
            try { localStorage.setItem(AI_WORD_CACHE_KEY, JSON.stringify(cache)); } catch (e) {}
        }

        function clearAiWordCacheUI() {
            try { localStorage.removeItem(AI_WORD_CACHE_KEY); } catch (e) {}
            showToast("단어 추천 캐시를 초기화했어요! 다음 AI 추천부터 새로 조회해요. ✨", "success");
        }


        const DEFAULT_VOCABULARY = [
            {
                id: "seed-1",
                word: "tener",
                meaning: "가지다",
                pos: "verb",
                verbClass: "irregular",
                irregularType: "1인칭 및 e ➡️ ie",
                conjugations: {
                    yo: "tengo",
                    tu: "tienes",
                    el: "tiene",
                    nos: "tenemos",
                    vos: "tenéis",
                    ellos: "tienen"
                },
                example: "No tengo dinero ahora.",
                exampleMeaning: "나 지금 돈이 한 푼도 없어.",
                notes: "· 소유를 나타내는 핵심 동사\n· 나이 표현에도 사용 (Tengo 20 años)",
                mastered: false
            },
            {
                id: "seed-2",
                word: "el agua",
                meaning: "물",
                pos: "noun",
                gender: "masculine",
                example: "Quiero el agua.",
                exampleMeaning: "저 그 물 좀 원해요.",
                notes: "· 문법상 여성명사지만 단수 관사는 el\n· 복수형은 여성형 las aguas",
                mastered: false
            },
            {
                id: "seed-3",
                word: "querer",
                meaning: "원하다",
                pos: "verb",
                verbClass: "irregular",
                irregularType: "e ➡️ ie",
                conjugations: {
                    yo: "quiero",
                    tu: "quieres",
                    el: "quiere",
                    nos: "queremos",
                    vos: "queréis",
                    ellos: "quieren"
                },
                example: "Hoy los quiero comer.",
                exampleMeaning: "나 오늘 그것들을 꼭 먹고 싶어.",
                notes: "· e→ie 불규칙 동사\n· nosotros·vosotros는 규칙형 유지",
                mastered: false
            },
            {
                id: "seed-4",
                word: "con",
                meaning: "~와 함께",
                pos: "preposition",
                example: "Quiero ir al cine con Margarita.",
                exampleMeaning: "마르가리타랑 같이 영화관에 가고 싶어.",
                notes: "· 전치사\n· '나와 함께'=conmigo, '너와 함께'=contigo",
                mastered: false
            },
            {
                id: "seed-5",
                word: "porque",
                meaning: "왜냐하면, ~때문에",
                pos: "conjunction",
                example: "No voy porque estoy muy cansado.",
                exampleMeaning: "나 너무 피곤하기 때문에 안 갈 거야.",
                notes: "· 접속사 (이유)\n· 의문사 '¿Por qué?'와 표기가 다름",
                mastered: false
            }
        ];
