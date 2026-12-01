// TAB 4: LIVE AI TRANSLATION COACH
        let currentAiMode = 'ko-es';
        let aiCurrentWordForMission = null;
        let aiCurrentKoreanSentence = "";
        // [냐냐 요청] 이번 미션이 참고한 문법 노트와 같이 섞은 단어들 (첨삭 때 근거로 같이 넘김)
        let aiCurrentGrammarForMission = null;
        let aiCurrentGrammarDetailForMission = '';   // [냐냐 요청] 그 노트에서 이번에 지정한 대목
        let aiCurrentExtraWordsForMission = [];
        let aiLastCorrectedText = '';   // 미션 참고 칩을 '실제로 쓴 것' 으로 추리는 데 쓴다
        let aiForcedGrammarId = null;    // [냐냐 요청] 노트에서 '이 문법으로 번역 연습'을 눌렀을 때 딱 한 번 쓰임
        let aiForcedFromReview = false;  // 그 진입이 '오늘의 문법 복습' 이었나
        //   [냐냐 기준] 곡선의 칸이 움직이는 건 '복습 배너로 시작한 그 미션' 에서뿐이다.
        //   들어오는 것만 어디서든 한다. 이번 미션이 그 복습이면 여기에 그 문법 id 가 담긴다.
        let aiMissionReviewGrammarId = null;

        // [냐냐 요청] 오늘 복습할 문법을 전부 이어서 한다. 예전엔 배너를 눌러도 가장 약한 하나만
        //   하고 끝이라, 네 개면 네 번 눌러야 했다.
        let grammarReviewQueue = [];   // 아직 안 한 문법 id 들
        let grammarReviewTotal = 0;
        let grammarReviewDone = 0;
        let grammarReviewLastNoteId = null;   // 방금 푼 문법 — 채점 뒤에 이름을 밝히는 데 쓴다
        // [냐냐 요청] 지금 복습 중인 문법 (2026-09-14). '✨ 랜덤 문장 생성' 을 눌러도
        //   복습을 깨지 않고 이 문법 안에서 새 문장을 낸다.
        let grammarReviewCurrentId = null;
        let grammarReviewSlotGraded = false;   // 그 문법에 이미 답을 냈나 — 칸은 한 번만 움직인다

        function startGrammarReviewQueue(ids) {
            grammarReviewQueue = (ids || []).slice();
            grammarReviewTotal = grammarReviewQueue.length;
            grammarReviewDone = 0;
            if (!grammarReviewTotal) return;
            nextGrammarReviewMission();
        }

        function nextGrammarReviewMission() {
            const id = grammarReviewQueue.shift();
            if (!id) { renderGrammarReviewBar(); return; }
            grammarReviewCurrentId = id;
            grammarReviewSlotGraded = false;
            renderGrammarReviewBar();
            startTranslationWithGrammar(id, true);
        }

        function endGrammarReviewQueue() {
            grammarReviewQueue = [];
            grammarReviewTotal = 0;
            grammarReviewDone = 0;
            grammarReviewCurrentId = null;
            grammarReviewSlotGraded = false;
            renderGrammarReviewBar();
        }

        //   진행 줄 — 지금 몇 번째인지, 답을 내고 나면 '다음' 버튼.
        function renderGrammarReviewBar(state) {
            const box = document.getElementById('ai-grammar-review-bar');
            if (!box) return;
            //   복습 중에는 '랜덤 문장 생성' 이 이 문법 안에서 다시 낸다 — 버튼에 귀띔해 둔다
            const genBtn = document.getElementById('ai-generate-mission-btn');
            if (genBtn) genBtn.title = grammarReviewTotal ? '복습 중인 문법으로 새 문장을 냅니다' : '';
            if (!grammarReviewTotal) { box.classList.add('hidden'); box.innerHTML = ''; return; }
            const left = grammarReviewQueue.length;
            //   이미 답을 낸 칸을 다시 푸는 중이면(랜덤 문장 생성) 번호를 올리지 않는다
            const at = Math.min(grammarReviewDone + ((state === 'graded' || grammarReviewSlotGraded) ? 0 : 1), grammarReviewTotal);
            //   [냐냐 요청] 복습에서는 무슨 문법인지 푸는 중에도 알려준다 (2026-09-04).
            //   예전엔 감췄다 — '알면 짐작해서 쓰게 된다' 는 이유였는데, 그건 랜덤 미션 기준이다.
            //   복습은 어떤 문법인지 맞히는 게 아니라 그 문법을 다시 써보는 것이 목적이라,
            //   모르고 우회해 버리면 복습 자체가 헛돈다. 이름을 누르면 노트를 들춰볼 수 있다.
            const noteId = (state === 'graded') ? grammarReviewLastNoteId : (aiMissionReviewGrammarId || grammarReviewCurrentId);
            const note = (typeof getAllGrammarTables === 'function' && noteId)
                ? getAllGrammarTables().find(t => t.id === noteId) : null;
            box.classList.remove('hidden');
            box.innerHTML = `
                <div class="bg-amber-50 border border-amber-200 rounded-2xl px-4 py-2.5 flex items-center gap-3">
                    <span class="text-xs font-black text-amber-700 shrink-0">📋 문법 복습 ${state === 'graded' ? grammarReviewDone : at} / ${grammarReviewTotal}</span>
                    ${note ? `<button type="button" onclick="openGrammarPeek('${escapeAttr(note.id)}')" title="이 노트를 들춰봐요" class="text-[11px] font-bold text-amber-700 truncate min-w-0 underline decoration-amber-300 underline-offset-2 hover:text-amber-900 transition-colors">${escapeHtml(note.icon || '')} ${escapeHtml(note.title || '')}</button>` : ''}
                    <div class="ml-auto shrink-0">
                        ${(state === 'graded' || grammarReviewSlotGraded)
                            ? (left   //   답을 낸 칸이면 문장을 다시 뽑아도 '다음 문법' 을 계속 띄운다
                                ? `<button onclick="nextGrammarReviewMission()" class="bg-amber-500 hover:bg-amber-600 text-white px-3 py-1.5 rounded-xl text-[11px] font-bold transition-all active:scale-95">다음 문법 <i class="fa-solid fa-arrow-right"></i> <span class="opacity-80">${left}개 남음</span></button>`
                                : `<button onclick="endGrammarReviewQueue()" class="bg-emerald-500 hover:bg-emerald-600 text-white px-3 py-1.5 rounded-xl text-[11px] font-bold transition-all active:scale-95">오늘 문법 복습 끝! 🎉</button>`)
                            : `<button onclick="endGrammarReviewQueue()" title="복습을 여기서 그만둡니다" class="text-[11px] font-bold text-amber-500 hover:text-amber-700 px-2 py-1">그만하기</button>`}
                    </div>
                </div>`;
        }

        // [냐냐 요청] 문법 노트 → AI 첨삭으로 바로 가서 그 문법으로 미션 생성
        //   fromReview = '오늘의 문법 복습' 으로 들어온 것. 단어와 같은 규칙을 쓰려고 표시해 둔다 —
        //   단어 곡선도 배너(오늘의 복습)로 시작한 복습에서만 앞으로 간다 (fillState.isTodayReview).
        function startTranslationWithGrammar(id, fromReview) {
            aiForcedGrammarId = id;
            aiForcedFromReview = !!fromReview;
            if (typeof changeTab === 'function') changeTab('ai-feedback');
            if (typeof switchAiMode === 'function') switchAiMode('ko-es');
            setTimeout(() => { generateAiMission(); }, 80);
        }

        // [냐냐 요청] 첨삭 결과가 나올 때, 결과의 '맨 윗줄'이 보이는 자리로 스크롤한다.
        //   결과 위에는 두 개가 겹쳐 있다 — 페이지 헤더(top-0)와 입력영역(sm 이상에서 top-14).
        //   둘의 높이를 합친 만큼 내려서 멈춰야 결과 상단이 가려지지 않는다.
        //   ⚠️ 예전엔 querySelector('.sticky') 로 입력영역을 찾았는데, 실제 클래스는
        //      'static sm:sticky' 라서 영영 못 찾았다 (높이를 0 으로 계산 → 결과 위쪽
        //      517px 이 입력칸에 덮여서, 냐냐 눈에는 결과 아랫부분만 보였다).
        // [냐냐 요청] 입력영역 고정을 켜고/끈다.
        //   입력칸이 517px 이나 돼서, 고정한 채로 결과를 보면 화면 아래 140px 틈으로만
        //   읽게 된다. 그래서 결과가 뜨는 동안에는 고정을 풀어 결과가 화면을 다 쓰게 한다.
        function setAiInputSticky(on) {
            const el = document.getElementById('ai-input-sticky');
            if (el) el.classList.toggle('ai-unstick', !on);
        }

        function scrollAiResultIntoView() {
            const resultBox = document.getElementById('ai-feedback-result');
            if (!resultBox) return;
            setAiInputSticky(false);
            const header = document.querySelector('header');
            const headerH = header && getComputedStyle(header).position === 'sticky'
                ? header.getBoundingClientRect().height : 0;
            // 입력영역은 넓은 화면에서만 고정된다 (폰에서는 같이 밀려 올라가므로 0)
            const sticky = document.getElementById('ai-input-sticky');
            const stickyH = sticky && getComputedStyle(sticky).position === 'sticky'
                ? sticky.getBoundingClientRect().height : 0;
            const top = resultBox.getBoundingClientRect().top + window.scrollY - headerH - stickyH - 12;
            window.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
        }

        // 결과를 닫으면(모드 변경·새 미션 뽑기) 입력영역 고정을 되살린다.
        //   숨기는 곳이 여섯 군데라 한 곳씩 고치는 대신 결과 상자를 지켜본다.
        (function watchAiResultVisibility() {
            const box = document.getElementById('ai-feedback-result');
            if (!box || typeof MutationObserver === 'undefined') return;
            new MutationObserver(() => {
                if (box.classList.contains('hidden')) setAiInputSticky(true);
                else aiResultMode = currentAiMode;   // 지금 결과 상자에 든 것이 어느 탭의 결과인가
            }).observe(box, { attributes: true, attributeFilter: ['class'] });
        })();
        //   [냐냐 지적] 첨삭 노트에 갔다가 스→한 으로 오면 받은 첨삭이 사라졌다 (2026-12-01).
        //   결과 상자는 탭 다섯이 같이 쓰는 한 칸이라 탭을 바꾸면 숨겼는데, 돌아와도 다시 안 보였다.
        //   이제 그 결과를 낸 탭으로 돌아오면 다시 보여 준다 (다른 탭이 그사이 새 결과를 냈으면 그 탭 것이 된다).
        //   한→스 는 탭을 바꾸면 미션째 새로 시작하는 탭이라 그대로 둔다.
        let aiResultMode = null;

        // [냐냐 요청] 학습 팁 — 한 덩어리 줄글로 나오면 읽기 힘들어서 줄 단위로 나눠 그린다.
        //   프롬프트가 세 줄(잘한 점·규칙 설명·예시)로 주게 돼 있지만, 한 덩어리로 와도
        //   문장 끝에서 끊어 최소한의 줄나눔은 만들어 준다.
        function renderAiTip(text) {
            const el = document.getElementById('ai-coach-tip');
            const wrap = document.getElementById('ai-coach-tip-wrap');   // 총평 아래 붙는 칸 — 팁이 없으면 통째로 숨긴다
            const show = (on) => { if (wrap) wrap.classList.toggle('hidden', !on); };
            if (!el) return;
            let lines = String(text || '').split(/\n+/).map(s => s.trim()).filter(Boolean);
            // 줄바꿈 없이 길게 왔으면 문장 단위로 쪼갠다 (예시 줄은 붙여둔 채)
            if (lines.length === 1 && lines[0].length > 60) {
                lines = lines[0].split(/(?<=[.!?])\s+(?=[^\s])/).map(s => s.trim()).filter(Boolean);
            }
            if (!lines.length) { el.innerHTML = ''; show(false); return; }
            show(true);
            el.innerHTML = lines.map(l => {
                const m = l.match(/^예시\s*[:：]\s*(.*)$/);
                if (m) {
                    // [냐냐 요청] 예시 문장은 굵게 말고 기울임으로
                    return `<div class="mt-2 pt-2 border-t border-slate-200">
                        <span class="text-[11px] font-bold text-slate-500">예시</span>
                        <span class="italic text-slate-700">${m[1]}</span>
                    </div>`;
                }
                return `<div>${l}</div>`;
            }).join('');
        }

        // [냐냐 PATCH] B-2 첨삭: '바뀐 부분' 설명 리스트 렌더링 (어순/관사 변경도 표시)
        function renderAiChanges(feedback) {
            const box = document.getElementById('ai-changes-box');
            const list = document.getElementById('ai-changes-list');
            if (!box || !list) return;
            const changes = Array.isArray(feedback.changes) ? feedback.changes.filter(c => c && (c.from || c.to)) : [];
            if (changes.length === 0) {
                box.classList.add('hidden');
                list.innerHTML = '';
                return;
            }
            box.classList.remove('hidden');
            // [냐냐 요청] 사유 글씨가 작고 흐려서 잘 안 읽혔다 — 사유를 흰 칸에 담고
            //   글씨를 키우고(11px→13px) 진하게, 바뀐 말과 사유를 세로로 확실히 나눈다
            list.innerHTML = changes.map(c => {
                const from = (c.from || '').trim();
                const to = (c.to || '').trim();
                const why = (c.why || '').trim();
                return `<li class="bg-white rounded-xl px-3 py-2 border border-red-100/70 space-y-1">
                    <div class="text-sm leading-relaxed">
                        <span class="text-slate-400 line-through">${from}</span>
                        <span class="text-slate-300 mx-1">→</span>
                        <span class="text-red-600 font-extrabold">${to}</span>
                    </div>
                    ${why ? `<div class="text-[13px] text-slate-600 leading-relaxed">${why}</div>` : ''}
                </li>`;
            }).join('');
        }

        function switchAiMode(mode) {
            //   떠나는 탭의 결과가 이미 닫혀 있었으면(다음 문장 등) 돌아와도 되살리지 않는다
            const leavingBox = document.getElementById('ai-feedback-result');
            if (leavingBox && leavingBox.classList.contains('hidden') && aiResultMode === currentAiMode) aiResultMode = null;
            currentAiMode = mode;
            const btnKoEs = document.getElementById('ai-mode-btn-ko-es');
            const btnEsKo = document.getElementById('ai-mode-btn-es-ko');
            const btnQuestion = document.getElementById('ai-mode-btn-question');
            const btnIdiom = document.getElementById('ai-mode-btn-idiom');
            const btnNote = document.getElementById('ai-mode-btn-note');
            const btnRoleplay = document.getElementById('ai-mode-btn-roleplay');
            const paneKoEs = document.getElementById('ai-pane-ko-es');
            const paneEsKo = document.getElementById('ai-pane-es-ko');
            const paneQuestion = document.getElementById('ai-pane-question');
            const paneIdiom = document.getElementById('ai-pane-idiom');
            const paneNote = document.getElementById('ai-pane-note');
            const paneRoleplay = document.getElementById('ai-pane-roleplay');
            const resultBox = document.getElementById('ai-feedback-result');

            resultBox.classList.add('hidden');

            const activeClass = "py-2.5 rounded-lg text-xs font-bold transition-all bg-white text-slate-900 shadow-sm";
            const inactiveClass = "py-2.5 rounded-lg text-xs font-bold transition-all text-slate-500 hover:text-slate-900";
            btnKoEs.className = mode === 'ko-es' ? activeClass : inactiveClass;
            btnEsKo.className = mode === 'es-ko' ? activeClass : inactiveClass;
            btnQuestion.className = mode === 'question' ? activeClass : inactiveClass;
            if (btnIdiom) btnIdiom.className = mode === 'idiom' ? activeClass : inactiveClass;
            if (btnNote) btnNote.className = mode === 'note' ? activeClass : inactiveClass;
            if (btnRoleplay) btnRoleplay.className = mode === 'roleplay' ? activeClass : inactiveClass;
            paneKoEs.classList.toggle('hidden', mode !== 'ko-es');
            paneEsKo.classList.toggle('hidden', mode !== 'es-ko');
            paneQuestion.classList.toggle('hidden', mode !== 'question');
            if (paneIdiom) paneIdiom.classList.toggle('hidden', mode !== 'idiom');
            // 첨삭 노트는 쓰는 화면이 아니라 보는 화면이라 sticky 바깥에 있다.
            //   입력칸 넷이 다 접히므로 위에는 버튼 줄만 남는다.
            if (paneNote) paneNote.classList.toggle('hidden', mode !== 'note');
            if (paneRoleplay) paneRoleplay.classList.toggle('hidden', mode !== 'roleplay');

            if (mode === 'ko-es') {
                resetKoEsMissionState();
            } else if (mode === 'es-ko') {
                //   쓰던 글·받은 첨삭은 그대로 둔다 (다음 문장은 결과 상자의 '다음 문장' 이 비운다 — resetEsKoPane)
            } else if (mode === 'question') {
                // 질문 목록은 '질문 관리' 모달에서 보여주므로 여기선 별도 처리 불필요
            } else if (mode === 'idiom') {
                //   다른 탭 갔다 와도 받아둔 미션은 그대로 둔다 — 없을 때만 빈 상태로
                if (!aiIdiomMission) resetIdiomMissionState(); else syncIdiomScopeBadge();
            } else if (mode === 'note') {
                // 들어올 때마다 '틀린 것만' 부터. 펼쳐 둔 총평도 접고 시작한다
                aiNoteFilter = 'wrong';
                aiNoteShown = AI_NOTE_PAGE;
                aiNoteOpen = {};
                renderAiNoteList();
            } else if (mode === 'roleplay') {
                //   다른 탭 갔다 와도 하던 대화는 그대로 둔다
                renderRoleplay();
            }
            //   그 탭이 낸 결과가 상자에 남아 있으면 다시 보여 준다
            if (mode !== 'ko-es' && mode !== 'note' && aiResultMode === mode && resultBox.innerText.trim()) {
                resultBox.classList.remove('hidden');
            }
        }

        // [PATCH] 스->한 자유 작문 모드: 첨삭 후 다음 문장을 쓸 수 있도록 입력칸/결과창을 초기화
        function resetEsKoPane() {
            document.getElementById('ai-free-input-es').value = '';
            document.getElementById('ai-feedback-result').classList.add('hidden');
            document.getElementById('ai-free-input-es').focus();
        }

        // ============================================================
        // [냐냐 PATCH] 질문에 답하기 코너
        // ============================================================
        // ── 질문 관리 모달 ──
        function openQuestionManageModal() {
            document.getElementById('question-manage-modal').classList.remove('hidden');
            document.getElementById('question-search-input').value = '';
            renderCustomQuestionsList();
            refreshTopicsDatalist();
        }
        function closeQuestionManageModal() {
            document.getElementById('question-manage-modal').classList.add('hidden');
        }

        // [냐냐 PATCH] 드롭다운에서 숨긴 주제 목록 (질문은 유지, 목록에서만 숨김)
        // hiddenQuestionTopics는 core.js 전역에서 관리됨
        function refreshTopicsDatalist() {
            const sel = document.getElementById('new-question-topic-select');
            if (!sel) return;
            const prev = sel.value;
            const allTopics = [...new Set(customQuestions.map(q => q.topic).filter(Boolean))];
            const visible = allTopics.filter(t => !hiddenQuestionTopics.includes(t));
            // [냐냐 요청] '새 주제 입력' 을 맨 위로 (2026-09-10). 목록이 길면 끝까지 내려가야 했다.
            //   ⚠️ 맨 위에 두면 저절로 골라지므로, 처음 열 때는 첫 주제로 되돌려 놓는다 —
            //      안 그러면 창을 열 때마다 새 주제 입력칸이 펼쳐진다.
            let html = `<option value="__new__">➕ 새 주제 입력...</option>`;
            if (visible.length > 0) {
                html += visible.map(t => `<option value="${t.replace(/"/g, '&quot;')}">${t}</option>`).join('');
            }
            sel.innerHTML = html;
            // 이전 선택 유지 (있으면), 없으면 첫 주제
            if (prev && [...sel.options].some(o => o.value === prev)) sel.value = prev;
            else if (visible.length > 0) sel.value = visible[0];
            onTopicSelectChange();
        }
        // 드롭다운에서 '새 주제'를 고르면 텍스트 입력칸 표시
        function onTopicSelectChange() {
            const sel = document.getElementById('new-question-topic-select');
            const input = document.getElementById('new-question-topic-input');
            if (!sel || !input) return;
            if (sel.value === '__new__') {
                input.classList.remove('hidden');
                input.focus();
            } else {
                input.classList.add('hidden');
            }
        }

        function addCustomQuestion() {
            const input = document.getElementById('new-question-input');
            const sel = document.getElementById('new-question-topic-select');
            const topicInput = document.getElementById('new-question-topic-input');
            const text = input.value.trim();
            // 주제: 드롭다운이 '새 주제'면 입력칸 값, 아니면 선택값
            let topic;
            if (sel && sel.value === '__new__') {
                topic = topicInput.value.trim() || '기타';
            } else {
                topic = (sel && sel.value) ? sel.value : '기타';
            }
            if (!text) {
                showToast("질문 내용을 입력해 주세요!", "error");
                return;
            }
            // [냐냐 PATCH] 같은 주제에 중복 질문 확인
            const dup = customQuestions.find(q => (q.topic || '기타') === topic && q.question.trim().toLowerCase() === text.toLowerCase());
            if (dup) {
                showToast(`'${topic}' 주제에 이미 같은 질문이 있어요!`, "error");
                return;
            }
            customQuestions.push({ id: 'q-' + Date.now(), question: text, topic: topic });
            s3('question', customQuestions[customQuestions.length - 1].id);
            input.value = '';
            // 새로 만든 주제가 숨김 목록에 있었으면 다시 보이게
            const hi = hiddenQuestionTopics.indexOf(topic);
            if (hi >= 0) { hiddenQuestionTopics.splice(hi, 1); s3('misc', 'hiddenQuestionTopics'); }
            saveToStorage();
            renderCustomQuestionsList();
            refreshTopicsDatalist();
            if (sel) sel.value = topic; // 방금 등록한 주제 유지
            onTopicSelectChange();
            showToast(`'${topic}' 주제에 질문을 등록했어요! 📝`, "success");
        }

        // ── 주제 관리 모달 (드롭다운에서 숨기기/보이기) ──
        function openTopicManageModal() {
            renderTopicManageList();
            document.getElementById('topic-manage-modal').classList.remove('hidden');
        }
        function closeTopicManageModal() {
            document.getElementById('topic-manage-modal').classList.add('hidden');
        }
        function renderTopicManageList() {
            const box = document.getElementById('topic-manage-list');
            if (!box) return;
            const counts = {};
            customQuestions.forEach(q => { const t = q.topic || '기타'; counts[t] = (counts[t] || 0) + 1; });
            const topics = Object.keys(counts);
            if (topics.length === 0) {
                box.innerHTML = `<p class="text-xs text-slate-400 text-center py-4">등록된 주제가 없어요.</p>`;
                return;
            }
            box.innerHTML = topics.map(t => {
                const hidden = hiddenQuestionTopics.includes(t);
                return `<div class="flex items-center justify-between gap-2 px-3 py-2 rounded-xl border ${hidden ? 'bg-slate-50 border-slate-100' : 'bg-white border-slate-200'}">
                    <span class="flex items-center gap-2 min-w-0">
                        <span class="text-xs font-bold ${hidden ? 'text-slate-400 line-through' : 'text-slate-700'} truncate">${t}</span>
                        <span class="text-[10px] text-slate-400 shrink-0">${counts[t]}개</span>
                    </span>
                    <button onclick="toggleHiddenTopic('${t.replace(/'/g, "\\'")}')" title="${hidden ? '드롭다운에 다시 보이기' : '드롭다운에서 숨기기'}" class="shrink-0 ${hidden ? 'text-slate-400 hover:text-violet-500' : 'text-slate-300 hover:text-rose-500'} transition-colors px-1">
                        <i class="fa-solid ${hidden ? 'fa-eye' : 'fa-trash-can'} text-xs"></i>
                    </button>
                </div>`;
            }).join('');
        }
        async function toggleHiddenTopic(topic) {
            const i = hiddenQuestionTopics.indexOf(topic);
            if (i >= 0) hiddenQuestionTopics.splice(i, 1);
            else hiddenQuestionTopics.push(topic);
            s3('misc', 'hiddenQuestionTopics');   // [v3] 10/26 — 새 저장소에 안 실리던 설정
            await saveToStorage();
            renderTopicManageList();
            refreshTopicsDatalist();
        }

        function deleteCustomQuestion(id) {
            customQuestions = customQuestions.filter(q => q.id !== id);
            s3('question', id);
            saveToStorage();
            renderCustomQuestionsList();
            refreshTopicsDatalist();
        }

        // 주제별로 묶어서 보여주기 (+ 검색 필터 + 수정 버튼)
        // [냐냐 PATCH] 질문 관리: 주제별 접기/펼치기 상태 (기본 접힘)
        let questionTopicOpen = {};
        function toggleQuestionTopic(topic) {
            questionTopicOpen[topic] = !questionTopicOpen[topic];
            renderCustomQuestionsList();
        }
        // [냐냐 PATCH] 주제 이름 수정 — 그 주제의 모든 질문을 새 이름으로 옮김
        let _renamingTopic = null;
        function editQuestionTopic(topic) {
            _renamingTopic = topic;
            const input = document.getElementById('topic-rename-input');
            if (input) input.value = topic;
            const label = document.getElementById('topic-rename-old');
            if (label) label.innerText = topic;
            document.getElementById('topic-rename-modal').classList.remove('hidden');
            setTimeout(() => { if (input) input.focus(); }, 50);
        }
        function closeTopicRenameModal() {
            document.getElementById('topic-rename-modal').classList.add('hidden');
            _renamingTopic = null;
        }
        async function saveTopicRename() {
            const newName = (document.getElementById('topic-rename-input').value || '').trim();
            if (!newName) { showToast("주제 이름을 입력해 주세요!", "error"); return; }
            if (_renamingTopic === null) return;
            if (newName === _renamingTopic) { closeTopicRenameModal(); return; }
            let count = 0;
            customQuestions.forEach(q => {
                if ((q.topic || '기타') === _renamingTopic) { q.topic = newName; count++; s3('question', q.id); }
            });
            // 접힘 상태도 새 이름으로 옮김
            if (questionTopicOpen[_renamingTopic] !== undefined) {
                questionTopicOpen[newName] = questionTopicOpen[_renamingTopic];
                delete questionTopicOpen[_renamingTopic];
            }
            await saveToStorage();
            renderCustomQuestionsList();
            refreshTopicsDatalist();
            closeTopicRenameModal();
            showToast(`주제 이름을 "${newName}"(으)로 바꿨어요 (질문 ${count}개)`, "success");
        }

        function deleteQuestionTopic(topic) {
            const qs = customQuestions.filter(q => (q.topic || '기타') === topic);
            showConfirm(
                `"${topic}" 주제를 통째로 삭제할까요?`,
                `이 주제의 질문 ${qs.length}개가 모두 삭제돼요. 되돌릴 수 없어요.`,
                async () => {
                    customQuestions = customQuestions.filter(q => (q.topic || '기타') !== topic);
                    qs.forEach(q => s3('question', q.id));
                    await saveToStorage();
                    renderCustomQuestionsList();
                    refreshTopicsDatalist();
                    showToast(`"${topic}" 주제를 삭제했어요`, "success");
                }
            );
        }

        function renderCustomQuestionsList() {
            const box = document.getElementById('question-list-box');
            if (!box) return;
            // [냐냐 PATCH] 전체 질문 개수 항상 표시
            const totalEl = document.getElementById('question-total-count');
            if (totalEl) totalEl.innerText = customQuestions.length > 0 ? `총 ${customQuestions.length}개` : '';
            const searchVal = (document.getElementById('question-search-input')?.value || '').trim().toLowerCase();

            const filtered = customQuestions.filter(q =>
                !searchVal || q.question.toLowerCase().includes(searchVal) || (q.topic || '').toLowerCase().includes(searchVal)
            );

            if (filtered.length === 0) {
                box.innerHTML = `<p class="text-xs text-slate-400 text-center py-4">${customQuestions.length === 0 ? '등록된 질문이 없어요. 위에서 추가해 보세요!' : '검색 결과가 없어요.'}</p>`;
                return;
            }

            const groups = {};
            filtered.forEach(q => {
                const t = q.topic || '기타';
                if (!groups[t]) groups[t] = [];
                groups[t].push(q);
            });
            // [냐냐 PATCH] 각 주제 안의 질문은 ABC 오름차순 정렬
            Object.values(groups).forEach(qs => qs.sort((a, b) => a.question.localeCompare(b.question, 'es', { sensitivity: 'base' })));
            // [냐냐 PATCH] 주제는 내림차순 정렬
            const sortedTopics = Object.keys(groups).sort((a, b) => b.localeCompare(a, 'ko'));

            // 검색 중이면 다 펼침, 아니면 저장된 상태(기본 접힘)
            const searching = !!searchVal;

            box.innerHTML = sortedTopics.map(topic => {
                const qs = groups[topic];
                const isOpen = searching ? true : !!questionTopicOpen[topic];
                return `
                <div class="bg-slate-50 rounded-xl border border-slate-100 overflow-hidden">
                    <div class="flex items-center justify-between gap-2 px-3 py-2">
                        <button onclick="toggleQuestionTopic('${topic.replace(/'/g, "\\'")}')" class="flex items-center gap-2 flex-1 min-w-0 text-left">
                            <i class="fa-solid fa-chevron-right text-[10px] text-slate-400 transition-transform shrink-0" style="${isOpen ? 'transform:rotate(90deg);' : ''}"></i>
                            <span class="text-[11px] font-extrabold text-violet-600 bg-violet-50 px-2 py-0.5 rounded-full truncate">${topic}</span>
                            <span class="text-[10px] text-slate-400 shrink-0">${qs.length}개</span>
                        </button>
                        <div class="flex items-center shrink-0">
                            <button onclick="editQuestionTopic('${topic.replace(/'/g, "\\'")}')" title="주제 이름 수정" class="text-slate-300 hover:text-violet-500 transition-colors px-1"><i class="fa-solid fa-pen text-xs"></i></button>
                            <button onclick="deleteQuestionTopic('${topic.replace(/'/g, "\\'")}')" title="주제 전체 삭제" class="text-slate-300 hover:text-rose-500 transition-colors px-1"><i class="fa-solid fa-trash-can text-xs"></i></button>
                        </div>
                    </div>
                    <div class="${isOpen ? '' : 'hidden'} px-2 pb-2 space-y-1.5">
                        ${qs.map(q => `
                            <div class="flex items-center justify-between bg-white px-3 py-2 rounded-xl border border-slate-100 text-xs gap-2">
                                <span class="text-slate-700 font-semibold truncate pr-1 flex-1">${q.question}</span>
                                <button onclick="openQuestionEditModal('${q.id}')" class="text-slate-300 hover:text-violet-500 transition-colors shrink-0"><i class="fa-solid fa-pen"></i></button>
                                <button onclick="deleteCustomQuestion('${q.id}')" class="text-slate-300 hover:text-rose-500 transition-colors shrink-0"><i class="fa-solid fa-trash-can"></i></button>
                            </div>
                        `).join('')}
                    </div>
                </div>
            `;
            }).join('');
        }

        // ── 질문 수정 ──
        function openQuestionEditModal(id) {
            const q = customQuestions.find(item => item.id === id);
            if (!q) return;
            document.getElementById('edit-question-id').value = q.id;
            document.getElementById('edit-question-topic-input').value = q.topic || '기타';
            document.getElementById('edit-question-input').value = q.question;
            document.getElementById('question-edit-modal').classList.remove('hidden');
        }
        function closeQuestionEditModal() {
            document.getElementById('question-edit-modal').classList.add('hidden');
        }
        function saveEditedQuestion() {
            const id = document.getElementById('edit-question-id').value;
            const newText = document.getElementById('edit-question-input').value.trim();
            const newTopic = document.getElementById('edit-question-topic-input').value.trim() || '기타';
            if (!newText) {
                showToast("질문 내용을 입력해 주세요!", "error");
                return;
            }
            const q = customQuestions.find(item => item.id === id);
            if (q) {
                q.question = newText;
                q.topic = newTopic;
                s3('question', q.id);
                saveToStorage();
                renderCustomQuestionsList();
                refreshTopicsDatalist();
                closeQuestionEditModal();
                showToast("질문을 수정했어요! ✏️", "success");
            }
        }

        // ── 랜덤 질문 주제 설정 모달 (체크박스 다중선택, 설정 저장) ──
        function openTopicPickerModal() {
            if (customQuestions.length === 0) {
                showToast("먼저 '질문 관리'에서 질문을 등록해 주세요!", "error");
                return;
            }
            // 저장해 둔 섞기 비율을 슬라이더에 반영
            const mixRange = document.getElementById('question-ai-mix-range');
            if (mixRange) mixRange.value = String(questionAiMix);
            const mixLabel = document.getElementById('question-ai-mix-label');
            if (mixLabel) mixLabel.innerText = questionAiMix + '%';

            const listBox = document.getElementById('topic-picker-list');
            const topics = [...new Set(customQuestions.map(q => q.topic || '기타'))];

            // 저장된 선택이 비어있으면(=전체) 모두 체크된 상태로 보여줌
            const allSelected = selectedQuestionTopics.length === 0;

            listBox.innerHTML = `
                <label class="flex items-center gap-2 bg-violet-50 px-4 py-3 rounded-xl cursor-pointer border border-violet-100">
                    <input type="checkbox" id="topic-check-all" onchange="toggleAllTopicChecks(this.checked)" ${allSelected ? 'checked' : ''} class="w-4 h-4 accent-violet-600">
                    <span class="text-sm font-bold text-violet-700">전체 주제</span>
                </label>
                <div class="h-px bg-slate-100 my-1"></div>
            ` + topics.map(t => {
                const count = customQuestions.filter(q => (q.topic || '기타') === t).length;
                const checked = allSelected || selectedQuestionTopics.includes(t);
                return `
                    <label class="flex items-center justify-between gap-2 bg-slate-50 px-4 py-3 rounded-xl cursor-pointer border border-slate-100 hover:bg-violet-50 transition-colors">
                        <span class="flex items-center gap-2">
                            <input type="checkbox" data-topic-check="${t.replace(/"/g, '&quot;')}" onchange="onTopicCheckChange()" ${checked ? 'checked' : ''} class="w-4 h-4 accent-violet-600">
                            <span class="text-sm font-semibold text-slate-700">${t}</span>
                        </span>
                        <span class="text-xs text-slate-400">${count}개</span>
                    </label>
                `;
            }).join('');

            document.getElementById('topic-picker-modal').classList.remove('hidden');
        }
        function closeTopicPickerModal() {
            document.getElementById('topic-picker-modal').classList.add('hidden');
        }
        function toggleAllTopicChecks(checked) {
            document.querySelectorAll('[data-topic-check]').forEach(cb => { cb.checked = checked; });
        }
        function onTopicCheckChange() {
            // 개별 체크가 모두 켜졌는지 보고 '전체' 체크 상태 동기화
            const all = [...document.querySelectorAll('[data-topic-check]')];
            const allChecked = all.length > 0 && all.every(cb => cb.checked);
            const allBox = document.getElementById('topic-check-all');
            if (allBox) allBox.checked = allChecked;
        }
        function saveTopicSelection() {
            const all = [...document.querySelectorAll('[data-topic-check]')];
            const checkedTopics = all.filter(cb => cb.checked).map(cb => cb.getAttribute('data-topic-check'));
            if (checkedTopics.length === 0) {
                showToast("최소 한 개 주제는 선택해 주세요!", "error");
                return;
            }
            // 전부 선택이면 빈 배열로 저장(= 전체)해서 새 주제가 생겨도 자동 포함되게 함
            selectedQuestionTopics = (checkedTopics.length === all.length) ? [] : checkedTopics;
            s3('misc', 'selectedQuestionTopics');   // [v3] 10/26 — 새 저장소에 안 실리던 설정
            saveToStorage();
            closeTopicPickerModal();
            const label = selectedQuestionTopics.length === 0 ? '전체 주제' : selectedQuestionTopics.join(', ');
            showToast(`랜덤 뽑기 주제를 '${label}'(으)로 설정했어요! 🎯`, "success");
        }

        // ============================================================
        // [냐냐 요청] 랜덤 뽑기에 AI가 만든 질문을 섞는다.
        //   예전엔 등록한 질문만 돌고 돌았다. AI 질문은 답변을 제출한 뒤
        //   '연관 질문' 버튼으로만 나왔고 일회성이라 모을 수도 없었다.
        //   재료는 내가 등록한 질문의 주제 — 결이 비슷해서 이질감이 적다.
        // ============================================================
        const QUESTION_AI_MIX_KEY = 'nyanya_question_ai_mix';
        let questionAiMix = 30; // %
        function loadQuestionAiMix() {
            try {
                const v = parseInt(localStorage.getItem(QUESTION_AI_MIX_KEY) || '', 10);
                if (!isNaN(v)) questionAiMix = Math.min(100, Math.max(0, v));
            } catch (e) {}
        }
        function setQuestionAiMix(v) {
            questionAiMix = Math.min(100, Math.max(0, parseInt(v, 10) || 0));
            const lab = document.getElementById('question-ai-mix-label');
            if (lab) lab.innerText = questionAiMix + '%';
            try { localStorage.setItem(QUESTION_AI_MIX_KEY, String(questionAiMix)); } catch (e) {}
        }
        loadQuestionAiMix();

        // AI가 만든 질문일 때만 '이 질문 저장' 버튼을 보여준다
        function updateSaveAiQuestionBtn() {
            const btn = document.getElementById('question-save-ai-btn');
            if (!btn) return;
            const q = currentQuestionForAnswer;
            const savable = !!(q && q._aiMade && !q._saved);
            btn.classList.toggle('hidden', !savable);
        }
        function saveAiQuestion() {
            const q = currentQuestionForAnswer;
            if (!q || !q._aiMade) return;
            const topic = q.topic || '기타';
            const text = String(q.question || '').trim();
            if (!text) return;
            const dup = customQuestions.find(x => (x.topic || '기타') === topic
                && x.question.trim().toLowerCase() === text.toLowerCase());
            if (dup) { showToast(`'${topic}' 주제에 이미 같은 질문이 있어요!`, "info"); q._saved = true; updateSaveAiQuestionBtn(); return; }
            customQuestions.push({ id: 'q-' + Date.now(), question: text, topic: topic });
            s3('question', customQuestions[customQuestions.length - 1].id);
            q._saved = true;
            const hi = hiddenQuestionTopics.indexOf(topic);
            if (hi >= 0) { hiddenQuestionTopics.splice(hi, 1); s3('misc', 'hiddenQuestionTopics'); }
            saveToStorage();
            if (typeof renderCustomQuestionsList === 'function') renderCustomQuestionsList();
            if (typeof refreshTopicsDatalist === 'function') refreshTopicsDatalist();
            updateSaveAiQuestionBtn();
            showToast(`'${topic}' 주제에 질문을 저장했어요! 📝`, "success");
        }

        // 주제를 재료로 새 질문 하나를 만든다. 실패하면 null (부르는 쪽이 등록 질문으로 넘어간다)
        async function generateTopicQuestion(pool) {
            const topics = [...new Set(pool.map(q => q.topic || '기타'))];
            // 결을 잡아주려고 그 주제의 기존 질문을 몇 개 보여준다. 겹치지 말라고도 일러둔다.
            const samples = pool.slice().sort(() => Math.random() - 0.5).slice(0, 8)
                .map(q => `- [${q.topic || '기타'}] ${q.question}`);
            const prompt = `Topics: ${topics.join(', ')}
            Questions the student already has (do NOT repeat or lightly reword these):
            ${samples.join('\n            ')}

            Write ONE new Spanish question on one of those topics, in the same spirit and difficulty as the examples. It must be answerable from personal experience.
            ${buildLearnerProfileSummary()}`;
            const system = `You are a friendly Spanish conversation partner for a learner named "냐냐".
            Return JSON matching this schema:
            {
               "question": "The new question in Spanish",
               "koreanHint": "Korean meaning of the question, 1 sentence",
               "topic": "EXACTLY one of the given topics, copied verbatim"
            }
            Do not wrap JSON in markdown.`;
            const schema = {
                type: "OBJECT",
                properties: {
                    question: { type: "STRING" },
                    koreanHint: { type: "STRING" },
                    topic: { type: "STRING" }
                },
                required: ["question", "koreanHint", "topic"]
            };
            try {
                const data = extractAndParseJson(await callGeminiWithBackup(prompt, system, schema));
                if (!data || !String(data.question || '').trim()) return null;
                return {
                    id: 'ai-' + Date.now(),
                    question: String(data.question).trim(),
                    topic: topics.includes(data.topic) ? data.topic : (topics[0] || '기타'),
                    koreanHint: data.koreanHint || '',
                    _aiMade: true
                };
            } catch (e) {
                console.warn('AI 질문 생성 실패, 등록 질문으로 대신함', e);
                return null;
            }
        }

        //   [냐냐 요청] 질문 글에서 단어장에 없는 낱말은 초록 밑줄 — 눌러서 찾아보거나 등록 (2026-10-30).
        //   문법 노트의 '안 등록 낱말 표시' 와 같은 장치(linkVocabIn)이고, 동사·관용구는 점선으로 이어진다.
        //   질문이 짧아서 늘 켠다. 단어를 저장하면 refreshGrammarUnregMarks 가 여기 밑줄도 바로 지운다.
        function markQuestionWords() {
            const el = document.getElementById('question-display-text');
            if (!el || typeof linkVocabIn !== 'function') return;
            try { linkVocabIn(el, null, { unreg: true }); } catch (e) { console.warn('질문 낱말 표시 실패', e); }
        }

        async function pickRandomQuestion() {
            if (customQuestions.length === 0) {
                showToast("먼저 '질문 관리'에서 질문을 등록해 주세요!", "error");
                return;
            }
            // 저장된 주제 설정에 따라 후보군 결정 (빈 배열이면 전체)
            const pool = selectedQuestionTopics.length === 0
                ? customQuestions
                : customQuestions.filter(q => selectedQuestionTopics.includes(q.topic || '기타'));

            if (pool.length === 0) {
                showToast("설정한 주제에 질문이 없어요. '주제 설정'에서 다시 골라주세요!", "error");
                return;
            }

            // 주사위를 굴려 AI 차례면 새로 만든다. 키가 없거나 실패하면 조용히 등록 질문으로.
            let picked = null;
            if (questionAiMix > 0 && Math.random() * 100 < questionAiMix && hasGeminiApiKey()) {
                const btn = document.getElementById('question-pick-btn');
                const original = btn ? btn.innerHTML : '';
                if (btn) { btn.disabled = true; btn.innerHTML = `<i class="fa-solid fa-spinner animate-spin"></i> <span>만드는 중...</span>`; }
                try { picked = await generateTopicQuestion(pool); }
                finally { if (btn) { btn.disabled = false; btn.innerHTML = original; } }
            }
            if (!picked) picked = pool[Math.floor(Math.random() * pool.length)];
            currentQuestionForAnswer = picked;
            updateSaveAiQuestionBtn();
            document.getElementById('question-display-text').innerText = currentQuestionForAnswer.question;
            markQuestionWords();
            aiGradedKeys.delete(aiMissionKey('question', currentQuestionForAnswer.question));   // 다시 뽑힌 질문은 처음처럼 채점
            // [냐냐 PATCH] 주제는 기본적으로 숨김 (정답 유추 방지) — '주제 보기' 눌러야 보임
            const topicBadge = document.getElementById('question-topic-badge');
            const revealBtn = document.getElementById('question-topic-reveal-btn');
            if (topicBadge) topicBadge.innerText = '주제 보기';
            if (revealBtn) {
                revealBtn.classList.remove('bg-violet-600', 'text-white');
                revealBtn.classList.add('bg-white', 'text-violet-600');
                const icon = revealBtn.querySelector('i');
                if (icon) icon.className = 'fa-solid fa-eye text-[10px]';
            }
            document.getElementById('question-answer-input').value = '';
            document.getElementById('question-answer-input').disabled = false;
            document.getElementById('ai-feedback-result').classList.add('hidden');
            document.getElementById('question-followup-btn')?.classList.add('hidden');
            document.getElementById('question-translation-text')?.classList.add('hidden'); // 해석 숨김
            AudioFX.playPunch();
        }

        // [냐냐 PATCH] 주제 보기/숨기기 토글
        function toggleTopicReveal() {
            const topicBadge = document.getElementById('question-topic-badge');
            const revealBtn = document.getElementById('question-topic-reveal-btn');
            if (!topicBadge || !revealBtn || !currentQuestionForAnswer) {
                if (!currentQuestionForAnswer) showToast("먼저 '랜덤 질문 뽑기'를 눌러주세요!", "info");
                return;
            }
            const icon = revealBtn.querySelector('i');
            const isHidden = topicBadge.innerText === '주제 보기';
            if (isHidden) {
                topicBadge.innerText = currentQuestionForAnswer._isFollowup ? (currentQuestionForAnswer.koreanHint || '연관 질문') : (currentQuestionForAnswer.topic || '기타');
                revealBtn.classList.remove('bg-white', 'text-violet-600');
                revealBtn.classList.add('bg-violet-600', 'text-white');
                if (icon) icon.className = 'fa-solid fa-eye-slash text-[10px]';
            } else {
                topicBadge.innerText = '주제 보기';
                revealBtn.classList.remove('bg-violet-600', 'text-white');
                revealBtn.classList.add('bg-white', 'text-violet-600');
                if (icon) icon.className = 'fa-solid fa-eye text-[10px]';
            }
        }

        // [냐냐 PATCH] 질문 답하기 - 스페인어 질문 읽어주기 (item 2)
        function speakCurrentQuestion() {
            if (currentQuestionForAnswer && currentQuestionForAnswer.question) {
                speakSpanishVoice(currentQuestionForAnswer.question, 0.9);
            } else {
                showToast("먼저 '랜덤 질문 뽑기'를 눌러주세요!", "info");
            }
        }

        // [냐냐 PATCH] 스→한 자유작문 - 내가 쓴 스페인어 읽어주기
        function speakEsKoInput() {
            const el = document.getElementById('ai-free-input-es');
            const text = el ? el.value.trim() : '';
            if (text) {
                speakSpanishVoice(text, 0.9);
            } else {
                showToast("먼저 스페인어 문장을 입력해 주세요!", "info");
            }
        }

        // [냐냐 PATCH] 질문 해석 보기/숨기기 (AI로 한국어 번역, 결과 캐시) — item 6
        async function toggleQuestionTranslation() {
            const transEl = document.getElementById('question-translation-text');
            const btn = document.getElementById('question-translate-btn');
            if (!transEl || !currentQuestionForAnswer) {
                if (!currentQuestionForAnswer) showToast("먼저 '랜덤 질문 뽑기'를 눌러주세요!", "info");
                return;
            }
            // 이미 보이면 숨김
            if (!transEl.classList.contains('hidden')) {
                transEl.classList.add('hidden');
                return;
            }
            // 이미 번역해둔 게 있으면 바로 표시
            if (currentQuestionForAnswer._koreanTranslation) {
                transEl.innerText = '💬 ' + currentQuestionForAnswer._koreanTranslation;
                transEl.classList.remove('hidden');
                return;
            }
            // AI로 번역
            if (!hasGeminiApiKey()) {
                showToast("Gemini API 키가 필요해요. 우측 상단 배지에서 등록해 주세요!", "error");
                return;
            }
            const originalHtml = btn.innerHTML;
            btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin text-[10px]"></i> 번역 중';
            try {
                const prompt = `다음 스페인어 질문을 자연스러운 한국어로 번역해줘. 번역문만 출력(따옴표 없이): "${currentQuestionForAnswer.question}"`;
                const responseText = await callGemini(prompt, "당신은 스페인어-한국어 번역가입니다. 번역문만 간결하게 출력하세요.", null, 'low');
                const ko = (responseText || '').trim().replace(/^["']|["']$/g, '');
                currentQuestionForAnswer._koreanTranslation = ko;
                s3('question', currentQuestionForAnswer.id);
                transEl.innerText = '💬 ' + ko;
                transEl.classList.remove('hidden');
            } catch (e) {
                showToast(describeGeminiError(e), "error");
            } finally {
                btn.innerHTML = originalHtml;
            }
        }

        // [냐냐 PATCH] 연관 질문 생성용 - 직전에 답한 질문/답변 맥락
        let lastAnsweredQuestion = null;

        async function generateFollowupQuestion() {
            if (!lastAnsweredQuestion) {
                showToast("먼저 질문에 답변을 제출해 주세요!", "error");
                return;
            }
            if (!hasGeminiApiKey()) {
                showToast("Gemini API 키가 없어 연관 질문을 만들 수 없어요. 우측 상단 배지에서 키를 등록해 주세요!", "error");
                openApiKeyModal();
                return;
            }
            const btn = document.getElementById('question-followup-btn');
            const originalHtml = btn.innerHTML;
            btn.disabled = true;
            btn.innerHTML = `<i class="fa-solid fa-spinner animate-spin"></i> 생성 중...`;

            const prompt = `Previous question: "${lastAnsweredQuestion.question}"
            Student's answer (Spanish): "${lastAnsweredQuestion.answer}"
            Corrected answer: "${lastAnsweredQuestion.corrected}"

            Generate ONE natural follow-up question in Spanish that continues this conversation, as a real conversation partner would. It should build on the student's answer to keep the dialogue flowing (e.g., ask for more detail, a related opinion, or a next step). Keep it at a similar or slightly higher difficulty. Return JSON only.`;
            const system = `You are a friendly Spanish conversation partner for a learner named "냐냐". Create engaging follow-up questions that make conversation flow naturally.
            Return JSON matching this schema:
            {
               "followupQuestion": "The follow-up question in Spanish",
               "koreanHint": "Korean translation/meaning of the question, 1 sentence"
            }
            Do not wrap JSON in markdown.`;
            const schema = {
                type: "OBJECT",
                properties: {
                    followupQuestion: { type: "STRING" },
                    koreanHint: { type: "STRING" }
                },
                required: ["followupQuestion", "koreanHint"]
            };

            try {
                const responseText = await callGemini(prompt, system, schema, 'low');
                const data = extractAndParseJson(responseText);
                // 생성된 연관 질문을 현재 질문으로 세팅 (등록 질문 목록엔 저장 안 함 — 일회성 대화 흐름)
                currentQuestionForAnswer = { question: data.followupQuestion, _isFollowup: true, koreanHint: data.koreanHint || '' };
                updateSaveAiQuestionBtn(); // 연관 질문은 대화 흐름용이라 저장 버튼을 감춘다
                document.getElementById('question-display-text').innerText = data.followupQuestion;
                markQuestionWords();
                // 주제 배지를 한국어 힌트로 활용
                const topicBadge = document.getElementById('question-topic-badge');
                if (topicBadge) topicBadge.innerText = '주제 보기';
                // 답변창 초기화
                const answerInput = document.getElementById('question-answer-input');
                answerInput.value = '';
                answerInput.disabled = false;
                // 이전 채점 결과 숨기기
                document.getElementById('ai-feedback-result')?.classList.add('hidden');
                document.getElementById('question-followup-btn')?.classList.add('hidden');
                // [냐냐 PATCH] 이전 질문의 해석(번역) 숨기기 — 새 질문엔 안 맞으니까
                document.getElementById('question-translation-text')?.classList.add('hidden');
                showToast("이어지는 질문이 생성됐어요! 대화를 계속해 보세요 💬", "success");
                document.getElementById('question-display-text').scrollIntoView({ behavior: 'smooth', block: 'center' });
                setTimeout(() => answerInput.focus(), 300); // 바로 답변 입력 가능하게
            } catch (e) {
                console.error(e);
                showToast(describeGeminiError(e), "error");
            } finally {
                btn.disabled = false;
                btn.innerHTML = originalHtml;
            }
        }

        // [냐냐 PATCH] 답변창 엔터 처리: 제출 전이면 제출, 제출 후(연관질문 버튼 보이면)면 연관질문 생성
        function handleQuestionAnswerKeydown(e) {
            if (e.key !== 'Enter' || e.shiftKey) return; // Shift+Enter는 줄바꿈
            e.preventDefault();
            const submitBtn = document.getElementById('question-submit-btn');
            const followupBtn = document.getElementById('question-followup-btn');
            // 연관 질문 버튼이 보이면(=이미 답변 제출됨) → 엔터로 연관 질문 생성
            if (followupBtn && !followupBtn.classList.contains('hidden')) {
                generateFollowupQuestion();
            } else if (submitBtn && !submitBtn.disabled) {
                submitQuestionAnswer();
            }
        }

        // ============================================================
        // [냐냐 요청] 같은 미션에 두 번째로 낸 답은 첨삭만, 점수는 없이 (2026-10-16)
        //   결과가 나온 뒤에도 입력칸·제출이 그대로라, 같은 답(또는 고친 답)을 다시 내면 처음부터 다시 채점돼 점수가 또 붙었다.
        //   한→스 번역 · 관용구 미션 · 문법 복습 미션 · 질문에 답하기만 — 미션이 있는 곳. 스→한 자유 작문은 기준(미션)이 없어 그대로.
        //   두 번째부터: 첨삭 화면은 그대로 보여주고, 단어·관용구·문법 점수 · 복습 · 일지 · 보물상자 · 첨삭 노트 · 학습 수준은 건드리지 않는다.
        //   새로고침해도 이어진다 (stashForReload 가 같이 맡긴다).
        // ============================================================
        let aiGradedKeys = new Set();
        function aiMissionKey(mode, ask) { return `${mode}::${String(ask || '').replace(/\s+/g, ' ').trim()}`; }
        function showAiRegradeNotice() {
            const box = document.getElementById('ai-mission-refs');
            if (!box) return;
            box.innerHTML = `<div class="bg-slate-50 border border-slate-200 rounded-2xl px-3 py-2.5 text-xs font-bold text-slate-500">🔁 이 미션은 이미 채점했어요 — 다시 낸 답은 첨삭만 하고 점수는 안 붙여요</div>`;
            box.classList.remove('hidden');
        }

        async function submitQuestionAnswer() {
            if (!currentQuestionForAnswer) {
                showToast("먼저 '랜덤 질문 뽑기'를 눌러서 질문을 받아주세요!", "error");
                return;
            }
            const userAnswer = document.getElementById('question-answer-input').value.trim();
            if (!userAnswer) {
                showToast("스페인어로 답변을 입력해 주세요!", "error");
                return;
            }
            if (!hasGeminiApiKey()) {
                showToast("Gemini API 키가 등록되지 않아 AI 채점을 사용할 수 없습니다. 우측 상단 배지에서 키를 등록해 주세요!", "error");
                openApiKeyModal();
                return;
            }

            const submitBtn = document.getElementById('question-submit-btn');
            const originalHtml = submitBtn.innerHTML;
            submitBtn.disabled = true;
            submitBtn.innerHTML = `<i class="fa-solid fa-spinner animate-spin"></i> 채점 중...`;
            showToast("Gemini AI가 답변을 분석하고 있습니다...", "info");
            AudioFX.playPunch();

            // [냐냐 요청] 여기도 스페인어를 직접 쓰는 곳이라 스→한과 똑같이 단어·문법 점수를 매긴다
            const qScoreNotes = aiScoringNoteList();
            resetAiWritingScores();
            const gradeKey = aiMissionKey('question', currentQuestionForAnswer.question);
            const regrade = aiGradedKeys.has(gradeKey);

            const prompt = `Question (may be in Spanish or Korean): "${currentQuestionForAnswer.question}"
            Student's Spanish Answer: "${userAnswer}"
${aiVerbSlipText(userAnswer)}
            Evaluate whether the student's Spanish answer is grammatically correct AND is a sensible, appropriate response to the question (content relevance matters, not just grammar).
            For "correctedText": output the corrected sentence; wrap ONLY the words you actually changed/added inside '<span class='text-red-600 font-extrabold underline'>...</span>' tags. Already-correct words stay plain.
            For "originalMarked": output the student's ORIGINAL answer verbatim; wrap ONLY the wrong words inside '<span class='line-through text-slate-400'>...</span>' tags. Correct words stay plain.
            ${aiScoringNoteListText(qScoreNotes)}${aiIdiomJudgeStart(userAnswer)}
            ${buildLearnerProfileSummary()}`;
            const system = `You are an expert Spanish tutor evaluating a student named "냐냐" answering a practice question in Spanish.
            Return feedback matching this JSON schema:
            {
               "isCorrect": true/false,
               "verdict": "e.g., 완벽한 답변이에요! 🎉 or 다시 한 번 살펴볼까요? 📝",
               "userTranslation": "냐냐님이 실제로 쓴 스페인어 문장을 있는 그대로 한국어로 직역한 것 (의도와 다를 수 있으니 실제 쓴 대로). 1문장.",
               "correctedText": "The corrected Spanish answer. Wrap ONLY changed words in red span tags; leave correct words plain.",
               "originalMarked": "The student ORIGINAL answer verbatim, with ONLY wrong words wrapped in line-through span tags; correct words stay plain.",
               "message": "Concise feedback in Korean mentioning '냐냐님', 1-2 sentences. Comment on both grammar AND whether the answer actually addresses the question.",
               "breakdown": [
                  { "word": "ONE short Spanish word from correctedText. EXCEPTION: for reflexive verbs, keep the reflexive pronoun WITH the verb as one item (e.g. 'me llamo', 'se levanta' — NOT split into 'me'+'llamo'). Otherwise never a phrase or full clause.", "mean": "Its Korean meaning, 1-4 words only, never empty" }
               ],
               "changes": [
                  { "from": "original wrong part (word or phrase)", "to": "corrected part", "why": "왜 고쳤는지 한국어로. 규칙 이름과 이유를 함께 쓸 것. 예: '성수일치 — casa 가 여성명사라 bonito 가 아니라 bonita', '어순 — 스페인어는 꾸미는 말이 명사 뒤'. 1~2문장." }
               ],
               "tip": "냐냐님에게 주는 학습 설명. 이 항목이 AI 코멘트를 대신하므로 자세히 쓸 것. 반드시 줄바꿈(\\n)으로 나눈 두 줄로 쓸 것. 한 덩어리로 이어 쓰지 말 것. 1번째 줄: 이번 문장에서 잘한 점 또는 틀린 핵심 한 문장. 2번째 줄: 그 문법이 왜 그렇게 되는지 규칙 설명 1~2문장. 각 줄은 60자 이내로 짧게. 예문은 넣지 말 것 — 고친 문장이 이미 위에 있음. 격려만 늘어놓지 말고 실제로 배울 내용을 담을 것.",
               "issueType": "If isCorrect is false, classify the main issue as exactly one of: '어순', '성수일치', '동사변형', '시제', '전치사', '어휘선택', '내용부적절', '기타'. If isCorrect is true, use '없음'.",${AI_SCORING_JSON_FIELDS}${AI_NATURAL_JSON_FIELDS}
            }
            IMPORTANT for "breakdown": split correctedText into individual words/particles (typically 3-7 items), each exactly ONE word, "mean" never empty, no duplicates.${AI_SCORING_RULES_TEXT}${AI_NATURAL_RULES_TEXT}
            Do not wrap JSON in markdown blockticks.`;

            const schema = {
                type: "OBJECT",
                properties: {
                    isCorrect: { type: "BOOLEAN" },
                    verdict: { type: "STRING" },
                    userTranslation: { type: "STRING", description: "Korean translation of what the student ACTUALLY wrote (literal meaning, may differ from intent)" },
                    correctedText: { type: "STRING" },
                    originalMarked: { type: "STRING" },
                    message: { type: "STRING" },
                    breakdown: {
                        type: "ARRAY",
                        items: {
                            type: "OBJECT",
                            properties: {
                                word: { type: "STRING", description: "Exactly one Spanish word or particle, never a phrase or sentence" },
                                mean: { type: "STRING", description: "Korean meaning of that single word, 1-4 words, required and never empty" }
                            },
                            required: ["word", "mean"]
                        }
                    },
                    changes: {
                        type: "ARRAY",
                        items: {
                            type: "OBJECT",
                            properties: {
                                from: { type: "STRING" },
                                to: { type: "STRING" },
                                why: { type: "STRING" }
                            },
                            required: ["from", "to", "why"]
                        }
                    },
                    tip: { type: "STRING" },
                    issueType: { type: "STRING", enum: ["어순", "성수일치", "동사변형", "시제", "전치사", "어휘선택", "내용부적절", "기타", "없음"] },
                    ...aiScoringSchemaProps(),
                    ...aiNaturalSchemaProps()
                },
                required: ["isCorrect", "verdict", "correctedText", "originalMarked", "changes", "message", "breakdown", "tip", "issueType", ...AI_SCORING_REQUIRED, ...AI_NATURAL_REQUIRED]
            };

            try {
                const responseText = await callGeminiEssay(prompt, system, schema);   // [냐냐 요청] 첨삭은 Flash 두 개 경주
                const feedback = extractAndParseJson(responseText);
                undoReorderOnlyChanges(feedback);   // [냐냐 지적] 순서만 바꾼 '수정' 은 되돌린다
                applyListedChangesToFixed(feedback);   // [냐냐 지적] 바뀐 부분에 적은 고침은 고친 문장에도 넣는다

                // [냐냐 요청] 이 답변이 쓴 단어·문법에 점수를 반영하고 결과에 보여준다 (해제 버튼 포함)
                if (regrade) showAiRegradeNotice();
                else { aiGradedKeys.add(gradeKey); applyAiWritingScores(feedback, qScoreNotes); }

                const resultBox = document.getElementById('ai-feedback-result');
                const correctionBox = document.getElementById('ai-coach-correction-box');
                const originalRender = document.getElementById('ai-original-render');
                const correctedRender = document.getElementById('ai-corrected-render');
                const coachVerdict = document.getElementById('ai-coach-verdict');
                const coachMsg = document.getElementById('ai-coach-message');
                const coachTip = document.getElementById('ai-coach-tip');
                const coachIcon = document.getElementById('ai-coach-icon');

                resultBox.classList.remove('hidden');

                if (feedback.isCorrect) {
                    coachIcon.innerText = "🎉";
                    coachVerdict.className = "text-sm font-bold text-emerald-600";
                    correctionBox.classList.add('hidden');
                } else {
                    coachIcon.innerText = "📝";
                    coachVerdict.className = "text-sm font-bold text-rose-600";
                    correctionBox.classList.remove('hidden');
                    originalRender.innerHTML = feedback.originalMarked || userAnswer;
                    correctedRender.innerHTML = feedback.correctedText;
                    renderAiChanges(feedback);
                    // [냐냐 요청] '쓴 문장 실제 뜻'을 아래가 아니라 AI 코멘트 안 위로 이동 → 아래 칸은 숨김
                    const utEl = document.getElementById('ai-user-translation');
                    if (utEl) utEl.classList.add('hidden');
                }

                coachVerdict.innerText = feedback.verdict;
                // [냐냐 요청] 스→한과 동일하게: AI 코멘트 위에 '쓴 문장의 실제 뜻'을 박스로 표시
                // [냐냐 요청] 코멘트 박스엔 '쓴 문장의 실제 뜻'만 남긴다.
                //   AI 코멘트는 아래 학습 팁·교정 표시와 겹쳐서 뺐다.
                //   해석이 안 왔을 때만 박스가 비지 않게 코멘트로 대신한다 (feedback.message 는 Q&A 에 계속 쓰임)
                coachMsg.innerHTML = feedback.userTranslation
                    ? `<span class="text-[11px] font-bold text-sky-500">💬 쓴 문장의 실제 뜻</span> <span class="font-semibold text-slate-800">${feedback.userTranslation}</span>`
                    : `<span>${feedback.message}</span>`;

                renderAiTip(feedback.tip);
                renderAiNatural(feedback);

                // [냐냐 PATCH-수준맞춤] 질문 답하기 결과도 학습 프로필에 반영
                if (!regrade) {
                learnerProfile.totalAnswered++; s3('misc', 'learnerProfile');
                if (feedback.isCorrect) {
                    learnerProfile.totalCorrect++;
                } else if (feedback.issueType && feedback.issueType !== '없음') {
                    learnerProfile.wrongByGrammarType[feedback.issueType] = (learnerProfile.wrongByGrammarType[feedback.issueType] || 0) + 1;
                }
                }

                aiChatHistory = [
                    { role: "system", content: "당신은 냐냐님의 상냥하고 친절한 스페인어 선생님입니다. 이전 질문-답변 첨삭 결과에 이어지는 냐냐님의 추가 질문에 친절하고 정확하게 한국어로 대답해주세요." },
                    { role: "assistant", content: `<b>질문:</b> ${currentQuestionForAnswer.question}<br><b>냐냐님 답변:</b> ${userAnswer}<br><b>선생님 피드백:</b> ${feedback.message}<br><b>추천 답변:</b> ${feedback.correctedText.replace(/<[^>]*>/g, '')}${aiChatNaturalLine(feedback)}` }
                ];
                renderChatThread();

                if (!regrade) {
                    recordAiNote('question', currentQuestionForAnswer.question, userAnswer, feedback);
                    if (typeof noteEssaySentences === 'function') noteEssaySentences(userAnswer);   // 보물상자: 문장마다 4점
                    logAction('ai');
                }
                saveToStorage();
                updateStats();
                // [냐냐 PATCH] 연관 질문 생성 버튼 노출 + 직전 문답 맥락 저장
                lastAnsweredQuestion = { question: currentQuestionForAnswer.question, answer: userAnswer, corrected: (feedback.correctedText || '').replace(/<[^>]*>/g, '') };
                const followupBtn = document.getElementById('question-followup-btn');
                if (followupBtn) followupBtn.classList.remove('hidden');
                scrollAiResultIntoView();
                showToast("채점이 끝났어요! 궁금한 점을 하단에서 바로 질문해 보세요! ✨", "success");
            } catch (e) {
                console.error(e);
                showToast(describeGeminiError(e), "error");
            } finally {
                submitBtn.disabled = false;
                submitBtn.innerHTML = originalHtml;
            }
        }

        function toggleAiHint() {
            const hintBox = document.getElementById('ai-mission-hint-box');
            if (isAiHintVisible) {
                hintBox.classList.add('hidden');
                isAiHintVisible = false;
            } else {
                // [냐냐 요청] 목표 단어를 없앴으므로(2026-09-08) 힌트도 단어가 아니라
                //   이번 미션을 만든 문법 노트를 알려준다. 눌러서 노트를 들춰볼 수 있다.
                //   눌러야 보이는 자리라, 알려줘도 짐작해서 쓰게 되는 문제가 없다.
                if (!aiCurrentKoreanSentence) {
                    hintBox.innerText = "아직 미션 문장이 없어요. 먼저 '✨ 랜덤 문장 생성'을 눌러주세요!";
                } else if (!aiCurrentGrammarForMission) {
                    hintBox.innerText = "이번 미션은 참고한 문법 노트가 없어요.";
                } else {
                    const gn = aiCurrentGrammarForMission;
                    hintBox.innerHTML = `💡 <b>이번에 연습할 문법:</b> ${escapeHtml(gn.icon || '📋')} ${escapeHtml(gn.title || '')}
                        <button type="button" onclick="openGrammarPeek('${escapeAttr(gn.id)}')" class="ml-1 underline font-bold text-violet-600 hover:text-violet-800">노트 열기</button>`;
                }
                hintBox.classList.remove('hidden');
                isAiHintVisible = true;
                AudioFX.playPunch();
            }
        }

        // [PATCH] 한->스 모드는 이제 기본적으로 빈 상태로 시작 (자동 생성 없음)
        function resetKoEsMissionState() {
            const missionHeading = document.getElementById('ai-mission-korean');
            const resultBox = document.getElementById('ai-feedback-result');
            const hintBox = document.getElementById('ai-mission-hint-box');

            resultBox.classList.add('hidden');
            hintBox.classList.add('hidden');
            isAiHintVisible = false;
            document.getElementById('ai-user-input').value = '';
            aiCurrentWordForMission = null;
            aiCurrentKoreanSentence = "";

            missionHeading.innerText = "아직 생성된 문장이 없어요! 위의 '✨ 랜덤 문장 생성'을 눌러서 시작해보세요.";
        }

        // [PATCH] AI 호출이 실패했을 때만 쓰는 안전한 대체 문장 (기존 curated/rule 로직 재사용)
        // [PATCH] 내 단어장 기반으로 AI가 실시간으로 자연스러운 한국어 미션 문장을 생성
        // (이전엔 실패 시 미리 써둔 문장으로 대체했는데, 그 템플릿이 신체 부위 등에서
        //  "저기 있는 귀 좀 갖다 줄래?" 처럼 이상하게 나와서 — 그냥 실패를 솔직하게 알려주는 방식으로 변경)


        // [냐냐 요청] 문법 노트 한 개를 AI에게 넘길 글로 요약 — 표 칸뿐 아니라 노트에 쓴 설명까지 통째로
        function buildGrammarContextForMission(note) {
            const blocks = (typeof getNoteBlocks === 'function') ? getNoteBlocks(note) : [];
            const parts = [];
            blocks.forEach(b => {
                if (b.type === 'text') {
                    const t = (typeof richTextToPlain === 'function') ? richTextToPlain(b.html) : '';
                    if (t.trim()) parts.push('설명: ' + t.trim());
                    return;
                }
                const head = (b.headerRows || []).map(hr => (hr || []).join(' | ')).filter(h => h.replace(/[|\s]/g, ''));
                const rows = (b.rows || []).map(r => (r || []).join(' | ')).filter(r => r.replace(/[|\s]/g, ''));
                // [냐냐 요청] 표 제목. 열 제목줄('인칭 | 단수 | 복수')은 축 이름이라 주제를 말해주지 않는다 —
                //   노트에 표가 여럿이면 AI 는 이름표 없는 격자 여러 개를 받는 셈이었다.
                //   ⚠️ 라벨을 '표 제목줄' 과 다르게 둔 건 일부러다. 기존 라벨을 고치면 지문이 통째로 바뀌어
                //   노트 서른 개의 채점 단서가 한꺼번에 낡은 것이 된다 (단서는 지문 해시로 최신 여부를 본다).
                const cap = String(b.caption || '').trim();
                if (cap) parts.push('표 이름: ' + cap);
                if (head.length) parts.push('표 제목줄: ' + head.join(' / '));
                if (rows.length) parts.push('표 내용:\n' + rows.join('\n'));
            });
            return parts.join('\n');
        }

        // ============================================================
        // [냐냐 요청] 노트 안에서 '이번에 연습할 대목' 하나를 뽑는다.
        //   왜: 노트 전체를 주면 AI 가 매번 대표 패턴만 골라 쓴다 — 위치 노트면 늘 encima de 고,
        //   표 아래쪽에 적어둔 자잘한 것들은 문장으로 안 나온다. 대목을 콕 집어주면
        //   여러 번 하는 사이에 노트 구석까지 돌아간다. 고르는 건 코드가 하고(무작위) AI 는 따른다.
        //   ⚠️ 대목은 '노트에 적힌 줄' 그대로다. 요약하지 않는다 — 요약하면 디테일이 날아간다.
        // ============================================================
        // [냐냐 요청] 냐냐님은 노트에서 예문을 기울임(<i>)으로 적는다 (2026-09-04).
        //   그 표시를 읽어서 '이번 대목이 예문인지' 를 안다. 예문이면 소재를 더 세게 버리라고 시킨다.
        //   ⚠️ 예문을 대목 후보에서 빼자는 안은 접었다 — 예문에만 있는 용법이 있다.
        //   과거분사 노트가 그렇다: 'estar + 과거분사(형용사 용법)' 은 규칙 줄에 없고
        //   'Las ventanas están abiertas.' 라는 예문에만 있다. 빼면 그 연습이 사라진다.
        function noteItalicLines(note) {
            const out = [];
            const blocks = (typeof getNoteBlocks === 'function') ? getNoteBlocks(note) : [];
            blocks.forEach(b => {
                if (!b || b.type === 'table' || !b.html) return;
                (String(b.html).match(/<(i|em)\b[^>]*>[\s\S]*?<\/(i|em)>/gi) || []).forEach(seg => {
                    const t = ((typeof richTextToPlain === 'function') ? richTextToPlain(seg) : seg)
                        .replace(/\s+/g, ' ').trim();
                    if (t) out.push(t);
                });
            });
            return out;
        }
        function grammarDetailIsExample(note, line) {
            const t = String(line || '').replace(/\s+/g, ' ').trim();
            if (!t) return false;
            if (/^ej\.?\s/i.test(t)) return true;
            const head = t.slice(0, 14);
            return noteItalicLines(note).some(x => x.indexOf(head) >= 0);
        }

        function grammarNoteDetailLines(note) {
            const blocks = (typeof getNoteBlocks === 'function') ? getNoteBlocks(note) : [];
            const out = [];
            const add = (line) => {
                const t = String(line || '').replace(/\s+/g, ' ').trim();
                if (t.length < 4 || t.length > 200) return;
                if (!/[A-Za-zÁÉÍÓÚÜÑáéíóúüñ]/.test(t)) return;   // 스페인어가 한 글자도 없으면 연습거리가 아니다
                if (!out.includes(t)) out.push(t);
            };
            // 설명 글은 한 덩어리로 길게 적혀 있는 일이 많다 (노트 하나에 500자짜리 한 줄).
            //   통째로는 '대목'이 못 되므로 문장·예문(ej.) 단위로 쪼갠다.
            //   ⚠️ 안 쪼개면 길이 제한에 걸려 통째로 버려진다 — al/del 축약 설명이 딱 그랬다.
            const addText = (raw) => {
                String(raw || '').split('\n').forEach(line => {
                    const t = line.trim();
                    if (!t) return;
                    if (t.length <= 160) { add(t); return; }
                    t.replace(/([.!?])\s+/g, '$1\u0001').replace(/\s(ej\.)/g, '\u0001$1')
                        .split('\u0001').forEach(part => add(part.trim().slice(0, 200)));
                });
            };
            blocks.forEach(b => {
                if (b.type === 'text') {
                    const plain = (typeof richTextToPlain === 'function') ? richTextToPlain(b.html) : '';
                    addText(plain);
                    return;
                }
                // 표는 행 하나가 곧 대목이다 (제목줄은 뺀다 — 'ej.' 같은 머리말만 있어서)
                (b.rows || []).forEach(r => add((r || []).map(c => String(c || '').trim()).filter(Boolean).join(' | ')));
            });
            return out;
        }
        function pickGrammarNoteDetail(note) {
            const lines = grammarNoteDetailLines(note);
            if (!lines.length) return '';
            return lines[Math.floor(Math.random() * lines.length)];
        }


        // ============================================================
        // [냐냐 요청] 출제할 문법 범위 — 내가 고른 노트들 안에서만 문법을 뽑는다.
        //   여러 문법을 한 문장에 합치는 게 아니라, '출제 범위'를 좁히는 것.
        //   그래서 미션·첨삭 프롬프트는 그대로고, 고르는 풀만 달라진다.
        //   빈 배열 = 범위 안 정함 = 전체에서 무작위 (예전과 같음)
        // ============================================================
        const AI_SCOPE_KEY = 'nyanya_ai_grammar_scope';
        let aiMissionGrammarScope = [];
        let aiScopePending = null;   // 모달에서 고르는 중인 임시 선택 (취소하면 버림)

        function loadAiGrammarScope() {
            try {
                const raw = localStorage.getItem(AI_SCOPE_KEY);
                if (!raw) return;
                const v = JSON.parse(raw);
                if (Array.isArray(v)) aiMissionGrammarScope = v.filter(x => typeof x === 'string');
            } catch (e) {}
            syncAiScopeBadge();
        }
        function saveAiGrammarScope() {
            try { localStorage.setItem(AI_SCOPE_KEY, JSON.stringify(aiMissionGrammarScope)); } catch (e) {}
        }

        // 미션 재료로 쓸 수 있는 노트 (내용이 비어 있으면 AI 에게 줄 게 없다)
        function aiUsableGrammarNotes() {
            const all = (typeof getAllGrammarTables === 'function') ? getAllGrammarTables() : [];
            return all.filter(t => buildGrammarContextForMission(t).trim().length > 0);
        }

        // 지금 범위에 실제로 걸리는 노트들. 범위가 비었거나 다 지워졌으면 전체
        function aiScopedGrammarNotes() {
            const usable = aiUsableGrammarNotes();
            if (!aiMissionGrammarScope.length) return usable;
            const scoped = usable.filter(t => aiMissionGrammarScope.includes(t.id));
            return scoped.length ? scoped : usable;   // 고른 노트가 전부 지워진 경우 대비
        }

        function syncAiScopeBadge() {
            const badge = document.getElementById('ai-scope-badge');
            if (!badge) return;
            const picked = aiMissionGrammarScope.length
                ? aiUsableGrammarNotes().filter(t => aiMissionGrammarScope.includes(t.id)).length
                : 0;
            const on = picked > 0;
            badge.innerText = on ? `${picked}개` : '전체';
            badge.className = on
                ? 'bg-violet-100 text-violet-700 rounded-md px-1.5 py-0.5 text-[10px] font-black'
                : 'bg-slate-200 text-slate-600 rounded-md px-1.5 py-0.5 text-[10px] font-black';
        }

        // [냐냐 요청] 주제 접고 펴기 — 접힌 주제 키를 기억해 둔다 (모달을 다시 열어도 유지)
        let aiScopeCollapsed = {};

        function toggleAiScopeGroup(key) {
            aiScopeCollapsed[key] = !aiScopeCollapsed[key];
            renderAiGrammarScope();
        }

        // [냐냐 요청] 주제 단위로 한번에 켜고 끄기 — 그 주제가 다 켜져 있으면 끄고, 아니면 다 켠다
        function toggleAiScopeGroupAll(key) {
            if (!aiScopePending) return;
            const ids = aiUsableGrammarNotes()
                .filter(t => ((typeof grammarTopicKey === 'function') ? grammarTopicKey(t) : '__other__') === key)
                .map(t => t.id);
            if (!ids.length) return;
            const allOn = ids.every(id => aiScopePending.has(id));
            ids.forEach(id => { if (allOn) aiScopePending.delete(id); else aiScopePending.add(id); });
            renderAiGrammarScope();
        }

        function openAiGrammarScope() {
            const modal = document.getElementById('ai-grammar-scope-modal');
            if (!modal) return;
            // [냐냐 지적] 범위가 비어 있는 건 '전체' 라는 뜻이다 — 다 골라서 적용하면
            //   applyAiGrammarScope 가 빈 배열로 저장한다. 그걸 그대로 빈 Set 으로 열면
            //   전체를 골라뒀는데 모달은 전부 해제된 것처럼 보였다. 배지와 같게 맞춘다.
            //   지금 쓸 수 있는 노트로 걸러서 연다 — 세는 수(n / 전체)도 그래야 맞는다.
            const usable = new Set(aiUsableGrammarNotes().map(t => t.id));
            aiScopePending = aiMissionGrammarScope.length
                ? new Set(aiMissionGrammarScope.filter(id => usable.has(id)))
                : new Set(usable);
            renderAiGrammarScope();
            modal.classList.remove('hidden');
        }
        function closeAiGrammarScope() {
            document.getElementById('ai-grammar-scope-modal')?.classList.add('hidden');
            aiScopePending = null;
        }
        function toggleAiScopeNote(id) {
            if (!aiScopePending) return;
            if (aiScopePending.has(id)) aiScopePending.delete(id); else aiScopePending.add(id);
            renderAiGrammarScope();
        }
        function setAiScopeAll(on) {
            if (!aiScopePending) return;
            aiScopePending = on ? new Set(aiUsableGrammarNotes().map(t => t.id)) : new Set();
            renderAiGrammarScope();
        }
        // 약점·치명적 약점 문법만 담기 (문법 탭의 약점 필터와 같은 기준)
        function setAiScopeWeak() {
            if (!aiScopePending) return;
            const weak = aiUsableGrammarNotes().filter(t =>
                typeof getGrammarGrade === 'function' && ['weak', 'critical'].includes(getGrammarGrade(t.id)));
            if (!weak.length) {
                showToast("약점으로 잡힌 문법이 아직 없어요", "info");
                return;
            }
            aiScopePending = new Set(weak.map(t => t.id));
            renderAiGrammarScope();
        }
        function applyAiGrammarScope() {
            if (!aiScopePending) return;
            const all = aiUsableGrammarNotes();
            const picked = all.filter(t => aiScopePending.has(t.id)).map(t => t.id);
            // 전부 고른 건 '범위 없음'과 같으니 비워둔다 (배지가 '전체'로 보이게)
            aiMissionGrammarScope = (picked.length === all.length) ? [] : picked;
            saveAiGrammarScope();
            syncAiScopeBadge();
            closeAiGrammarScope();
            showToast(aiMissionGrammarScope.length
                ? `문법 ${aiMissionGrammarScope.length}개 범위로 출제할게요`
                : "전체 문법에서 출제할게요", "success");
        }

        function renderAiGrammarScope() {
            const box = document.getElementById('ai-scope-list');
            const countEl = document.getElementById('ai-scope-count');
            if (!box || !aiScopePending) return;
            const all = aiUsableGrammarNotes();
            if (countEl) countEl.innerText = `${aiScopePending.size} / ${all.length}개 선택`;

            if (!all.length) {
                box.innerHTML = `<div class="py-10 text-center text-xs text-slate-400">쓸 수 있는 문법 노트가 없어요.<br>문법·개념 탭에서 노트를 먼저 채워주세요.</div>`;
                return;
            }

            // 문법 탭과 같은 주제 순서로 묶어서 보여준다
            const groups = {};
            all.forEach(t => {
                const k = (typeof grammarTopicKey === 'function') ? grammarTopicKey(t) : '__other__';
                (groups[k] = groups[k] || []).push(t);
            });
            const order = (typeof GRAMMAR_ICONS !== 'undefined' ? GRAMMAR_ICONS.map(g => g.icon) : []).filter(k => groups[k]);
            if (typeof GRAMMAR_OTHER_TOPIC !== 'undefined' && groups[GRAMMAR_OTHER_TOPIC]) order.push(GRAMMAR_OTHER_TOPIC);
            Object.keys(groups).forEach(k => { if (order.indexOf(k) < 0) order.push(k); });

            box.innerHTML = order.map(key => {
                const label = (typeof grammarTopicLabel === 'function') ? grammarTopicLabel(key) : key;
                const list = groups[key];
                const onCount = list.filter(t => aiScopePending.has(t.id)).length;
                const allOn = onCount === list.length;
                const someOn = onCount > 0 && !allOn;
                const collapsed = !!aiScopeCollapsed[key];
                const safeKey = String(key).replace(/'/g, "\\'");

                const rows = list.map(t => {
                    const on = aiScopePending.has(t.id);
                    const grade = (typeof getGrammarGrade === 'function') ? getGrammarGrade(t.id) : null;
                    const weakChip = ['weak', 'critical'].includes(grade)
                        ? `<span class="text-[9px] font-black text-rose-600 bg-rose-50 rounded-md px-1.5 py-0.5 shrink-0">약점</span>` : '';
                    return `
                        <button type="button" onclick="toggleAiScopeNote('${t.id}')"
                            class="w-full text-left flex items-center gap-2.5 px-3 py-2 rounded-xl border transition-all ${
                                on ? 'bg-violet-50 border-violet-300' : 'bg-white border-slate-200 hover:border-slate-300'}">
                            <span class="w-4 h-4 shrink-0 rounded-md border flex items-center justify-center ${
                                on ? 'bg-violet-600 border-violet-600 text-white' : 'bg-white border-slate-300'}">
                                ${on ? '<i class="fa-solid fa-check text-[9px]"></i>' : ''}
                            </span>
                            <span class="text-xs font-bold text-slate-800 truncate flex-1">${escapeHtml(t.icon || '📋')} ${escapeHtml(t.title || '')}</span>
                            ${weakChip}
                        </button>`;
                }).join('');

                // 주제 줄: 왼쪽 화살표 = 접고 펴기 / 체크칸 = 그 주제 전부 켜고 끄기
                return `
                    <div>
                        <div class="flex items-center gap-1.5 mb-1.5">
                            <button type="button" onclick="toggleAiScopeGroup('${safeKey}')" title="${collapsed ? '펴기' : '접기'}"
                                class="w-5 h-5 shrink-0 rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-600 flex items-center justify-center transition-colors">
                                <i class="fa-solid fa-chevron-down text-[10px] transition-transform" style="${collapsed ? '' : 'transform:rotate(180deg);'}"></i>
                            </button>
                            <button type="button" onclick="toggleAiScopeGroupAll('${safeKey}')" title="${allOn ? '이 주제 전체 해제' : '이 주제 전체 선택'}"
                                class="flex items-center gap-2 flex-1 min-w-0 text-left rounded-lg px-1.5 py-1 hover:bg-slate-100 transition-colors">
                                <span class="w-4 h-4 shrink-0 rounded-md border flex items-center justify-center ${
                                    allOn ? 'bg-violet-600 border-violet-600 text-white'
                                    : someOn ? 'bg-violet-100 border-violet-300 text-violet-600' : 'bg-white border-slate-300'}">
                                    ${allOn ? '<i class="fa-solid fa-check text-[9px]"></i>' : someOn ? '<i class="fa-solid fa-minus text-[9px]"></i>' : ''}
                                </span>
                                <span class="text-[11px] font-black text-slate-500 truncate">${escapeHtml(label)}</span>
                                <span class="text-[10px] font-bold ${onCount ? 'text-violet-500' : 'text-slate-300'} shrink-0">${onCount}/${list.length}</span>
                            </button>
                        </div>
                        <div class="${collapsed ? 'hidden' : ''} space-y-1.5 pl-6">${rows}</div>
                    </div>`;
            }).join('');
        }

        // 내용이 있는 문법 노트 중에서 하나를 무작위로 (범위를 정해뒀으면 그 안에서만)
        // ============================================================
        // [냐냐 요청] 미션 문장은 내가 등록한 동사 시제로 옮길 수 있는 것만 (2026-10-02).
        //   '네가 같이 가준다면 고마울 거야'(접속법·조건법), '어제 산 접착제'(부정과거) 처럼 아직 안 배운
        //   시제가 꼭 필요한 문장이 최근 12개 중 2~3개꼴로 나왔다.
        //   시제 목록은 단어장에서 읽는다 — 동사 3개 이상에 채워둔 시제만 '배운 것' 으로 친다 (DELE 가늠과 같은 잣대).
        //   부정과거를 배워 동사에 채우면 코드 수정 없이 그날부터 미션에 섞인다.
        //   연습하는 문법 노트가 바로 그 시제를 가르치면 노트가 이긴다 (AI 에게 그렇게 일러둔다).
        // ============================================================
        const MISSION_TENSE_LABEL = {
            presente: '직설법 현재', gerundio: '현재진행 (estar + 현재분사)', participio: '현재완료 (haber + 과거분사)',
            indefinido: '부정과거', imperfecto: '불완료과거', futuro: '단순미래', condicional: '조건법',
            subjPresente: '접속법 현재', subjImperfecto: '접속법 과거', imperativo: '명령법'
        };
        function registeredMissionTenses() {
            const min = (typeof DELE_TENSE_MIN_VERBS === 'number') ? DELE_TENSE_MIN_VERBS : 3;
            const count = {};
            (vocabulary || []).forEach(v => {
                if (!v || v.pos !== 'verb') return;
                const t = (typeof verbTensesOf === 'function') ? verbTensesOf(v) : (v.conjugationsByTense || {});
                Object.keys(t).forEach(k => { const f = t[k]; if (f && Object.values(f).some(Boolean)) count[k] = (count[k] || 0) + 1; });
            });
            return Object.keys(MISSION_TENSE_LABEL).filter(k => (count[k] || 0) >= min);
        }
        function missionTenseRuleText(hasNote) {
            const have = registeredMissionTenses();
            if (!have.length) return '';
            const notYet = Object.keys(MISSION_TENSE_LABEL).filter(k => !have.includes(k));
            if (!notYet.length) return '';   // 다 배웠으면 막을 게 없다
            //   예시는 '아직 안 배운 것' 에 해당하는 것만 — 부정과거를 배우고 나면 '어제 ~했어' 를 막으면 안 된다
            const EX = {
                indefinido: "'어제 ~했어 · 지난주에 ~했어' → 부정과거",
                imperfecto: "'어렸을 때 ~하곤 했어 · 그땐 ~였어' → 불완료과거",
                futuro: "'~할 거야' 는 단순미래 대신 ir a + 동사원형으로 옮겨지게",
                condicional: "'~할 텐데 · ~하면 좋을 텐데' → 조건법",
                //   [냐냐 지적] '선생님은 우리에게 숙제를 다 끝내라고 하셨어' 가 나왔다 (2026-10-14) — 남에게 시킨 말을 옮기면
                //   decir que + 접속법이다. 예시에 없던 꼴이라 AI 가 못 걸렀다. 시키는·바라는·감정 꼴을 더 적어 둔다.
                subjPresente: "'~라면 좋겠어 · ~하기를 바라 · ~하기 전에(+다른 주어)' → 접속법\n· '~하라고 했어 · ~하라고 부탁했어 · ~하지 말라고 했어'(남에게 시킨 말을 옮기기, decir/pedir que …) → 접속법. 들은 말을 옮기려면 '~한다고 했어'(사실을 전하는 말)로\n· '~해서 기뻐 · ~할까 봐 걱정이야 · ~하도록 · ~할 때(앞으로의 일)' → 접속법",
                imperativo: "'~해줘 · ~해 · ~하지 마' 처럼 시키는 말 → 명령법. 부탁은 '~해줄 수 있어?' (poder + 동사원형) 로"
            };
            const examples = notYet.map(k => EX[k]).filter(Boolean);
            if (notYet.includes('subjImperfecto') && !notYet.includes('subjPresente')) examples.push("'~했더라면 · ~해준다면' → 접속법 과거");
            return `
[시제 제한 — 학생이 배운 동사 시제는 이것뿐입니다]
쓸 수 있는 것: ${have.map(k => MISSION_TENSE_LABEL[k]).join(' · ')}
그리고 동사원형을 붙여 쓰는 꼴 (ir a + 동사원형 으로 미래, tener que · hay que · querer · poder · necesitar + 동사원형).
아직 안 배운 것: ${notYet.map(k => MISSION_TENSE_LABEL[k]).join(' · ')}
→ 스페인어로 옮길 때 아직 안 배운 시제가 하나라도 필요해지는 문장은 만들지 마세요.
${examples.map(x => '· ' + x).join('\n')}${notYet.includes('indefinido') ? `
지난 일을 말하려면 '오늘 · 이번 주 · 방금 · 벌써 · 한 번도' 처럼 현재완료로 자연스럽게 옮겨지는 때로 잡으세요.` : ''}
내보내기 전에 이 문장을 직접 스페인어로 옮겨보고, 아직 안 배운 시제가 한 군데라도 나오면 문장을 다시 쓰세요.${hasNote ? `
단, 위 문법 노트가 바로 그 시제를 가르치는 노트라면 그 시제는 써도 됩니다 — 연습하라고 낸 문법이 먼저입니다.` : ''}
`;
        }

        function pickMissionGrammarNote() {
            const pool = aiScopedGrammarNotes();
            if (!pool.length) return null;
            return pool[Math.floor(Math.random() * pool.length)];
        }

        async function generateAiMission() {
            const missionHeading = document.getElementById('ai-mission-korean');
            const resultBox = document.getElementById('ai-feedback-result');
            const hintBox = document.getElementById('ai-mission-hint-box');
            const genBtn = document.getElementById('ai-generate-mission-btn');

            resultBox.classList.add('hidden');
            hintBox.classList.add('hidden');
            isAiHintVisible = false;
            document.getElementById('ai-user-input').value = '';
            // [냐냐 요청] 새 미션을 뽑으면 지난 미션의 참고 내용은 감춘다 (힌트 방지)
            const refsBox = document.getElementById('ai-mission-refs');
            if (refsBox) { refsBox.classList.add('hidden'); refsBox.innerHTML = ''; }
            aiCurrentGrammarForMission = null;
            aiCurrentGrammarDetailForMission = '';
            aiCurrentExtraWordsForMission = [];
            aiLastCorrectedText = '';

            if (!hasGeminiApiKey()) {
                showToast("Gemini API 키가 없어서 AI 문장 생성을 사용할 수 없어요. 우측 상단 배지에서 키를 등록해 주세요!", "error");
                missionHeading.innerText = "API 키가 없어서 문장을 생성할 수 없어요.";
                openApiKeyModal();
                aiCurrentWordForMission = null;
                aiCurrentKoreanSentence = "";
                return;
            }

            // [냐냐 요청] 문법표 1개를 골라 그 문법으로만 문장을 만든다
            //   노트에서 '이 문법으로 번역 연습'을 눌러 들어왔으면 그 문법을 쓴다 (한 번만)
            const manualId = aiForcedGrammarId;            // 노트에서 눌러 들어온 것
            const manualFromReview = aiForcedFromReview;
            aiForcedGrammarId = null;
            aiForcedFromReview = false;
            // [냐냐 요청] 복습 중에 '✨ 랜덤 문장 생성' 을 누르면 (2026-09-14).
            //   예전엔 복습 줄을 통째로 끝내고 아무 문법으로 가버렸다 — 복습하다 문장 하나가
            //   마음에 안 들어 다시 뽑으면 복습이 날아갔다. 이제는 지금 복습 중인 그 문법으로
            //   새 문장을 낸다. 대목(pickGrammarNoteDetail)은 매번 다시 뽑히니 같은 노트라도
            //   문장은 달라진다. 복습을 그만두려면 복습 줄의 '그만하기' 를 쓴다.
            //   ⚠️ 마지막 칸까지 답을 낸 뒤라면 복습은 끝난 것이니 그때는 진짜 랜덤으로 간다.
            const reviewOver = grammarReviewSlotGraded && !grammarReviewQueue.length;
            let forcedId = manualId, fromReview = manualFromReview;
            if (!forcedId && grammarReviewCurrentId && !reviewOver) {
                forcedId = grammarReviewCurrentId;
                fromReview = true;
            }
            //   복습 밖의 문법으로 갈아탔거나, 다 끝내고 랜덤을 누른 것이면 복습 줄을 접는다
            if (grammarReviewTotal && !fromReview) endGrammarReviewQueue();
            const forced = forcedId
                ? (typeof getAllGrammarTables === 'function' ? getAllGrammarTables().find(t => t.id === forcedId) : null)
                : null;
            //   칸은 한 문법에 한 번만 — 다시 내서 또 맞혀도 두 칸 나가지 않는다
            aiMissionReviewGrammarId = (forced && fromReview && !grammarReviewSlotGraded) ? forced.id : null;
            renderGrammarReviewBar();
            const grammarNote = forced || pickMissionGrammarNote();
            const grammarContext = grammarNote ? buildGrammarContextForMission(grammarNote) : '';
            // 노트 안에서 이번에 연습할 대목 하나 (매번 다른 줄이 걸리게)
            const grammarDetail = grammarNote ? pickGrammarNoteDetail(grammarNote) : '';
            // [냐냐 요청] 덧붙임 단어(단어장에서 두 개 더 섞기)는 뺐다 (2026-09-02).
            //   한 문장에 목표 단어 + 문법 노트 + 대목까지 넣으라는 마당에 단어를 둘 더 얹으니
            //   "저 식당 앞에 있는 그 프로젝트의 성공은…" 처럼 소재가 엉키는 문장이 나왔다.
            //   '어울릴 때만 쓰라' 고 열어뒀지만 값에 비해 어색함에 기여하는 쪽이 컸다.
            //   ⚠️ [냐냐 요청] 목표 단어도 뺐다 (2026-09-08). 9월 2일에는 '모르는 단어를 만나게
            //   하는 게 목적' 이라고 남겨뒀는데, 실제로 써보니 단어와 문법을 한 문장에 같이 넣느라
            //   억지스러워지고, 뜻이 겹치는 낱말을 써도 (gorra / sombrero) 목표 단어를 안 썼다고
            //   짚였다. 이제 미션은 문법 노트 하나만으로 만든다. 단어는 첨삭이 알아서 채점한다.
            //   ('내 예문으로 연습' 은 그 단어를 연습하는 기능이라 그대로 목표 단어를 쓴다)

            // 미션은 문법 노트 하나로 만든다 — 노트가 없으면 만들 수가 없다
            if (!grammarNote) {
                missionHeading.innerText = "문법·개념 탭에 노트를 하나 만들면 그 문법으로 미션이 나와요.";
                aiCurrentKoreanSentence = "";
                return;
            }

            const originalBtnHtml = genBtn.innerHTML;
            genBtn.disabled = true;
            genBtn.innerHTML = `<i class="fa-solid fa-spinner animate-spin"></i> 생성 중...`;
            missionHeading.innerHTML = `<span class="inline-flex items-center gap-2 text-slate-400 text-base"><i class="fa-solid fa-spinner animate-spin"></i> AI가 문장을 만들고 있어요... (보통 3~5초)</span>`;

            // [냐냐 지적] "'작가에 의해 쓰여졌다' 이것만 5번 본 것 같아."
            //   기록을 뒤져보니 원인은 하나였다 — 과거분사 노트가 복습 대상이라 미션이 그 노트로
            //   계속 지정됐고, 그 노트의 대목 열한 개가 죄다 수동태 예문이라 소재까지 같아졌다.
            //   ('북쪽으로 여행하는 것은…' 이 두 번 보인 건 미션이 두 번 나온 게 아니라
            //    같은 미션에 답을 두 번 낸 것이었다 — 첨삭 노트가 둘로 남았을 뿐이다.)
            //   ⚠️ 그래서 '짜임을 바꿔라' 고 하면 안 된다. 복습 중인 문법을 피하라는 말이 된다.
            //   바꿀 것은 소재뿐이다.
            //   그때는 최근에 낸 문장(aiNotes 의 ask 6개)을 보여주고 '이것들과 겹치지 마라' 고 못박았다.
            //   ⚠️ [냐냐 결정] 이 목록은 뺐다 (2026-10-29). '보고서를 프랑스어로 발표했어' 를 목록 맨 위에
            //   '겹치지 마' 로 보여줬는데 바로 다음 문장이 또 보고서였다 — 보여준 낱말이 오히려 떠오른다.
            //   최근 120문장을 훑어보니 목록이 있어도 겹침은 드물었고(계절·수업 요일 정도), 9/4 의 진짜 원인
            //   (대목 예문 소재 베끼기)은 아래 '대목의 소재는 옮겨오지 마세요' 가 따로 막는다.
            //   소재를 앱이 정해 주는 안은 '문법과 안 맞아 엉뚱해진다' 고 반려. 다시 넣을 땐 냐냐님과 상의.
            //   [냐냐 지적] 같은 까닭으로 아래 '말이 안 되는 예' 에서 물건 이름을 뺐다 (2026-11-08).
            //   '내 우산을 빌릴 수 있을까 → 네 우산' 이 하필 소유형용사 예라서, 소유형용사 복습이
            //   11/6·11/7 연달아 우산 문장으로 나왔다. 예에는 낱말 대신 뜻만 적는다.
            // [냐냐 요청] 복습 문장은 중간 길이로 (2026-10-26) — "문장이 길고 어려워서 실력은 느는데 부담스러워".
            //   최근 25개 중 절반 넘게가 '~해서/~는데, ~했어' 두 마디(평균 40자, 길면 59자)였다.
            //   복습은 매일 하는 몫이라 25~35자 한 이야기로, 랜덤 문장 생성(자유 연습)은 지금처럼 길게 둔다.
            //   '내 사전? 지금 줄게.' 같은 10자짜리는 너무 짧다고 하셨다 — 아래로도 막는다.
            const reviewShort = !!(forced && fromReview);
            const reviewLengthBlock = reviewShort ? `
[복습 문장 길이 — 꼭 지키세요]
· 한글 25~35자 (띄어쓰기 포함). 10자 남짓으로 너무 짧게도 만들지 마세요.
· 이야기는 하나만 — '~해서, ~했어 · ~는데, ~야' 처럼 두 이야기를 이어 붙이지 마세요.
· 꾸밈말(어디서 · 언제 · 누구랑)은 한두 개까지.
· 앞에서 꺼낸 것을 뒤에서 받는 문법이면 대상을 짧게 먼저 꺼내세요 — 꺼낼 때 '아까 빌려준 · 어제 산' 같은 꾸밈말을 붙이지 마세요.
좋은 예: '내 남동생? 지금 역 앞에서 걔 기다리고 있어.' · '우리 반에서 누가 제일 키가 커?' · '나는 주말마다 집 근처 공원에서 강아지랑 산책해.'
너무 긴 예: '외출 전에 항상 화장하는 시간이 너무 오래 걸려서, 나는 이제 거실 소파에 앉아서 화장하는 버릇을 들였어.' (두 이야기, 59자)
너무 짧은 예: '내 사전? 지금 줄게.'
` : '';
            const REVIEW_MAX_LEN = 45;   // 이보다 길면 한 번 다시 뽑는다 (두 번째는 그대로 쓴다)

            const prompt = `짧고 일상적인 구어체 한국어 문장을 1개 만들어주세요. 실제로 친구한테 말할 법한 자연스러운 문장으로, 너무 길지 않게.
            매우 중요: 문장은 100% 순수한 한국어로만 작성하고, 스페인어 단어나 알파벳, 영어를 절대 섞지 마세요. 학생이 이 한국어 문장을 보고 스스로 스페인어로 번역해야 하므로, 정답이 될 스페인어 철자를 한국어 문장 안에 노출하면 절대 안 됩니다.
            뭉뚱그린 문장은 안 됩니다 — '그것 · 저것 · 어떤 물건' 처럼 소재를 흐리면 학생이 무엇을 옮겨야 할지 알 수 없습니다. 무엇을 말하는 문장인지 한국어만 읽고도 분명해야 합니다.
${grammarContext ? `
[이번에 같이 연습할 문법 — 학생이 직접 정리해 둔 노트입니다]
제목: ${grammarNote.title || ''}
${grammarContext}

위 문법을 실제로 써야만 번역할 수 있는 문장으로 만들어 주세요. 노트의 설명까지 읽고, 그 문법이 자연스럽게 필요한 상황을 잡으세요.
아래 표 안의 스페인어는 참고용일 뿐이며, 만들 문장에는 절대 넣지 마세요.${grammarDetail ? `

[이번엔 그 노트에서 특히 이 대목]
${grammarDetail}
노트 전체가 아니라 이 대목이 이번 목표입니다. 이 대목을 실제로 써야만 번역되는 상황으로 문장을 잡으세요.
같은 노트라도 매번 다른 대목을 연습하려고 지정하는 것이니, 노트의 대표 패턴으로 슬쩍 돌아가지 마세요.
⚠️ 대목에서 가져올 것은 **문법 규칙뿐**입니다. 대목에 나오는 소재(사람 이름·사물·상황)는 그 규칙을 보여주려고
학생이 노트에 적어둔 예시일 뿐이니 그대로 옮겨오지 마세요. 예를 들어 대목이
'Don quijote fue escrito por Miguel de Cervantes.' 라면 가져올 것은 'ser + 과거분사 + por 행위자' 라는 짜임이지
'작가가 쓴 책' 이라는 소재가 아닙니다 — 그 짜임으로 전혀 다른 이야기를 만드세요.${grammarDetailIsExample(grammarNote, grammarDetail) ? `
🚫 이번 대목은 학생이 노트에 적어둔 **예문**입니다 (노트에서 기울임으로 표시해 둔 줄).
   그래서 소재를 베낄 위험이 특히 큽니다. 이 예문에 나오는 사람·사물·장소는 **하나도 쓰지 마세요**.
   짜임만 남기고 소재는 완전히 새로 잡으세요.` : ''}
다만 이 대목으로 도저히 자연스러운 문장이 안 나오면 '같은 노트 안의 다른 대목'으로 바꾸세요 — 자연스러움이 먼저입니다.
노트 밖으로 나가지는 마세요. 이 노트를 하나도 쓰지 않는 문장은 실패입니다 (대목을 바꾸는 건 괜찮고, 노트를 통째로 버리는 게 안 됩니다).` : ''}

✅ 내보내기 전 점검 — 학생이 이 한국어를 **가장 자연스럽게** 스페인어로 옮기면 이 문법이 저절로 나오나요?
낱말을 있는 그대로 옮기기만 해도 이 문법 없이 정답이 되는 문장이면 실패입니다. 다시 잡으세요.
예) 목적격 대명사를 연습하는데 '나는 내 남동생을 기다리고 있어' → 'Espero a mi hermano.' 로 끝나서 대명사가 필요 없음 (실패).
    '내 남동생? 지금 공원 앞에서 걔 기다리고 있어.' → 앞에서 꺼낸 사람을 다시 가리키니 'Lo espero …' 가 필요함 (성공).
대명사처럼 '앞에서 말한 것을 다시 받는' 문법이면, 대상을 문장 앞쪽에서 먼저 꺼내고 뒤에서 그것을 '그거 · 걔 · 걔한테' 처럼 받는 짜임으로 만드세요.
(대상을 먼저 분명히 꺼냈으니 위의 '뭉뚱그린 문장 금지' 와 부딪히지 않습니다.)` : ''}
${missionTenseRuleText(!!grammarContext)}

⚠️ 가장 중요 — 문장이 '말이 되는지' 반드시 검토하세요. 문법을 끼워 넣는 것보다 우선입니다.
내보내기 전에 스스로 물어보세요: "실제 사람이 이 말을 하는 상황이 존재하는가?"
말이 안 되는 예:
- 내 물건을 내가 빌려 달라고 하는 문장 → 모순 (빌리는 건 남의 물건이어야 함)
- "나는 어제 내일 갈 거야" → 시제가 서로 모순
- 서로 관계없는 소재를 한 문장에 억지로 몰아넣기
주어·소유자·시점·인과관계가 앞뒤로 맞아떨어지는지 확인하고, 조금이라도 어색하면 상황 자체를 다시 잡으세요.
문법을 넣으려다 어색해질 바에는, 그 문법이 자연스럽게 쓰이는 다른 상황을 고르는 게 낫습니다.
${reviewLengthBlock}
문장은 짧고 자연스러운 게 최우선입니다.
            ${buildLearnerProfileSummary()}`;
            const system = "You are a creative Spanish-learning content writer. Output strictly valid JSON matching the schema, in natural conversational Korean. The sentence must be written ENTIRELY in Korean script (Hangul) — never include Spanish words or Latin alphabet characters anywhere in the sentence, since the student must translate it themselves. No explanations, no markdown fences, no preamble.";
            const schema = {
                type: "OBJECT",
                properties: {
                    sentence: { type: "STRING", description: "100% 순수 한글로만 작성된 구어체 문장 1개. 스페인어 단어나 알파벳 절대 포함 금지" }
                },
                required: ["sentence"]
            };

            try {
                const askOnce = async () => {
                    const result = extractAndParseJson(await callGeminiWithBackup(prompt, system, schema));
                    return (result.sentence || '').trim();
                };
                let candidateSentence = await askOnce();
                if (reviewShort && candidateSentence.length > REVIEW_MAX_LEN) {
                    console.info('[복습 문장] 길어서 다시 뽑음', candidateSentence.length, candidateSentence);
                    try { candidateSentence = (await askOnce()) || candidateSentence; } catch (e) { /* 첫 문장을 쓴다 */ }
                }

                // [PATCH-안전장치] 그래도 스페인어/알파벳이 섞여 나오면(정답 노출) 실패로 처리
                if (/[a-zA-Z]/.test(candidateSentence)) {
                    throw new Error("SENTENCE_CONTAINS_SPANISH");
                }

                aiCurrentWordForMission = null;   // 목표 단어는 이제 없다
                aiCurrentKoreanSentence = candidateSentence;
                aiGradedKeys.delete(aiMissionKey('ko-es', candidateSentence));   // 새로 뽑은 미션 — 같은 글이 또 나와도 처음처럼
                // [냐냐 요청] 첨삭 때 근거로 쓰려고 이번 미션이 참고한 것들을 기억해 둔다
                aiCurrentGrammarForMission = grammarNote || null;
                aiCurrentGrammarDetailForMission = grammarDetail || '';
                aiCurrentExtraWordsForMission = [];   // 덧붙임 단어는 이제 안 준다
                missionHeading.innerText = aiCurrentKoreanSentence;
                AudioFX.playPunch();
            } catch (e) {
                console.warn("AI 미션 생성 실패", e);
                if (String(e.message || '').includes('SENTENCE_CONTAINS_SPANISH')) {
                    showToast("생성된 문장에 스페인어가 섞여 있어서 다시 시도해 주세요!", "error");
                } else {
                    showToast(describeGeminiError(e), "error");
                }
                missionHeading.innerText = "문장 생성에 실패했어요. '✨ 랜덤 문장 생성'을 다시 눌러주세요.";
                aiCurrentWordForMission = null;
                aiCurrentKoreanSentence = "";
            } finally {
                genBtn.disabled = false;
                genBtn.innerHTML = originalBtnHtml;
            }
        }

        //   kind = 'idiom' 이면 관용구 미션의 답이다 (2026-10-02) — 채점은 문법 미션과 똑같고,
        //   다른 것은 입력칸 · 문장 · 참고 줄 · 문법 복습을 안 건드리는 것 · 노트 갈래뿐이다.
        async function submitAiTranslationKoEs(kind) {
            const isIdiom = kind === 'idiom';
            const idiomMission = isIdiom ? aiIdiomMission : null;
            const missionSentence = isIdiom ? (idiomMission && idiomMission.sentence) : aiCurrentKoreanSentence;
            if (!missionSentence) {
                showToast(isIdiom ? "먼저 '✨ 문장 뽑기'를 눌러서 미션을 받아주세요!" : "먼저 '✨ 랜덤 문장 생성'을 눌러서 미션을 받아주세요!", "error");
                return;
            }
            const userText = document.getElementById(isIdiom ? 'ai-idiom-input' : 'ai-user-input').value.trim();
            if (!userText) {
                showToast("스페인어 답변을 입력해 주세요!", "error");
                return;
            }

            if (!hasGeminiApiKey()) {
                showToast("Gemini API 키가 등록되지 않아 AI 채점을 사용할 수 없습니다. 우측 상단 배지에서 키를 등록해 주세요!", "error");
                openApiKeyModal();
                return;
            }

            renderAiNatural(null); // 지난 결과의 '더 자연스러운 표현'을 먼저 치운다
            const gradeKey = aiMissionKey(isIdiom ? 'idiom' : 'ko-es', missionSentence);
            const regrade = aiGradedKeys.has(gradeKey);   // 같은 미션에 두 번째 답 — 첨삭만
            const submitBtn = document.getElementById(isIdiom ? 'ai-idiom-submit-btn' : 'ai-ko-es-submit-btn');
            const originalHtml = submitBtn.innerHTML;
            
            submitBtn.disabled = true;
            submitBtn.innerHTML = `<i class="fa-solid fa-spinner animate-spin"></i> 분석 중...`;
            showToast("Gemini AI가 냐냐님의 답변을 분석하고 있습니다...", "info");
            AudioFX.playPunch();

            // [냐냐 지적] 이 미션의 지정 문법을 채점 목록에서 빼고 있었다. 예전엔 grammarPointUsage 가
            //   그 문법을 따로 판정했으니 겹치지 말라고 뺀 것인데, 그 판정을 없앤 뒤(89c0a7e)에도
            //   빼는 것만 남았다. 그래서 미션이 연습하라고 내준 바로 그 문법만 아무도 채점하지 않았다 —
            //   제대로 써도 +2 가 안 붙고, 복습으로 시작한 미션이어도 곡선이 영영 안 나갔다.
            //   ('날씨' 미션에서 hace mal tiempo 를 맞게 써도 문법 판정이 0건이었다)
            const koEsScoreNotes = aiScoringNoteList();
            // [냐냐 요청] 네 모드가 같은 잣대로 채점한다. 여기만 노트 목록을 안 주고 있어서,
            //   미션 답안에 다른 문법을 잘 써도 그건 점수를 못 받았다. 문장을 '만들' 때는
            //   지금처럼 문법 하나만 보고 만든다 — 목록은 '채점' 에만 붙는다.
            const koEsNoteListText = aiScoringNoteListText(koEsScoreNotes);
            const refGrammar = isIdiom
                ? `\n            This mission was built around the student's set expression "${idiomMission.it.idiom}" (= ${String(idiomMission.it.idiomMeaning || '').replace(/"/g, "'")}). It is only the material the Korean sentence was made from: the student does NOT have to use it. Any correct translation is correct, and never mark the answer down or ask for that expression in "message", "changes" or "tip".\n`
                : aiCurrentGrammarForMission
                ? `\n            This mission was built from one of the notes listed above. Its full content (the student's own note):\n            제목: ${aiCurrentGrammarForMission.title || ''}\n            ${buildGrammarContextForMission(aiCurrentGrammarForMission).replace(/\n/g, '\n            ')}\n${aiCurrentGrammarDetailForMission ? `            The mission was aimed at THIS line of that note: ${aiCurrentGrammarDetailForMission}\n` : ''}            ⚠️ JUDGE THIS NOTE ("${String(aiCurrentGrammarForMission.title || '').replace(/"/g, "'")}") ON ITS OWN: if the student's answer uses it, you MUST list it with its exact title and the proving fragment — in "grammarOk" if that part is right, in "grammarBad" if that part is wrong — even when the rest of the sentence has other mistakes (a spelling slip or a wrong tense elsewhere does not make this note wrong, and does not let you skip it). Only if the answer does not use it at all, leave it out.\n`
                : '';
            const refWords = '';   // [냐냐 요청] 덧붙임 단어를 안 주므로 채점에도 알릴 게 없다

            //   관용구 미션이면 목표 관용구를 판정 후보에 꼭 넣는다 (부른 뒤 바로 비운다 — 다른 탭에 새지 않게)
            aiIdiomForcedCand = isIdiom ? { w: idiomMission.w, it: idiomMission.it } : null;
            const idiomJudgeText = aiIdiomJudgeStart(userText);
            aiIdiomForcedCand = null;
            //   '오늘 복습 먼저' 로 낸 관용구면 그 판정은 복습이다 — 틀려도 오늘 몫은 끝 (applyIdiomDelta)
            if (aiIdiomJudge) aiIdiomJudge.reviewKey = (isIdiom && idiomMission.review) ? idiomMission.key : null;
            const prompt = `Korean Mission: "${missionSentence}"
            Student's Spanish Answer: "${userText}"
${koEsNoteListText}${idiomJudgeText}${refGrammar}${refWords}${aiVerbSlipText(userText)}
            COMPLETENESS: the Spanish must carry EVERY piece of the Korean mission — each clause, each modifier, each object. If something in the Korean is missing from the answer (a dropped noun, a dropped "~하고 있는", a dropped reason), that is a mistranslation: set isCorrect=false, add the missing part in "correctedText", and say in "message" what was left out. Do not call a shortened answer "완벽" just because the Spanish it does contain is grammatical.
            There is NO required vocabulary word. The mission is a Korean sentence to translate, and any wording that is grammatical and carries the same meaning is correct — never ask the student to have used some other word just because you would have picked it. (If the student's word changes the MEANING — e.g. writing "name" where the Korean says "surname" — that is a mistranslation, and you say so as a meaning error.)
            Check the grammar is correct.
            CRITICAL GRADING RULE: A translation is CORRECT (isCorrect=true) as long as it is grammatically correct AND accurately conveys the Korean meaning. There are MANY valid ways to translate one sentence. DO NOT mark the student wrong just because their wording differs from any reference sentence — e.g. "Él es muy amable y simpático" and "Él tiene un carácter muy amable" can BOTH be correct translations of the same Korean sentence. Only mark isCorrect=false if there is an ACTUAL grammar error, wrong word, or mistranslation. If the student's sentence is fully correct, set isCorrect=true, and in "correctedText" simply return the student's own correct sentence (an alternative phrasing you like better goes in "moreNatural", never in correctedText). For "correctedText": wrap ONLY the words you actually changed/added inside '<span class='text-red-600 font-extrabold underline'>...</span>' tags; already-correct words stay plain. BEFORE OUTPUT, walk the two sentences word by word: if a word appears in the student's sentence and in your correction in the SAME form, it was NOT changed — leave it plain. Marking an unchanged word is a mistake; the student reads the red as "this is what I got wrong". Write the tag with SINGLE quotes exactly as shown — a double quote inside a JSON string breaks the whole response, and the student then sees a sentence that stops mid-way. The reverse is just as bad: EVERY word you changed, added or re-formed must be wrapped — es→está, el pie→mis pies and an added "mucho" all get tags. Count the differences between the two sentences, count your tags, and make the two numbers match. When you EXTEND a sentence, tag only the words you actually added: for "Ayer vi una película." → "Ayer vi una película con mi amigo y cenamos juntos.", the tags go on "con mi amigo y cenamos juntos" alone — "vi una película" stayed exactly as the student wrote it and must stay plain. Split "changes" the same way, one row per piece that really differs; never write a row whose "from" repeats words that did not change. Then give "changes" one row per difference, in the same order — a change you made but never explained leaves the student guessing why their sentence was rewritten. For "originalMarked": output the student original sentence verbatim, wrapping ONLY the wrong words inside '<span class='line-through text-slate-400'>...</span>' tags; correct words stay plain.
            ${buildLearnerProfileSummary()}`;
            
            const system = `You are an encouraging and extremely precise professional Spanish tutor tutoring a passionate student named "냐냐".
            Evaluate the student's translation. Accept ANY grammatically correct sentence that conveys the intended meaning as correct — there is never only one right translation. Return feedback matching this exact JSON schema:
            {
               "isCorrect": true/false,
               "verdict": "e.g., 완벽한 정답이에요! 🎉 or 다시 한 번 살펴볼까요? 📝",
               "correctedText": "The student's sentence with ONLY the real errors fixed - every correct word kept as written, even where you would phrase it differently. Wrap ONLY changed words in red span tags; correct words plain.",
               "originalMarked": "The student original sentence verbatim, with ONLY wrong words wrapped in line-through span tags; correct words plain.",
               "message": "Concise evaluation in Korean, 1-2 sentences max. Mention the student '냐냐님' and the key grammar point (어순/conjugation). No long essays.",
               "breakdown": [
                  { "word": "ONE short Spanish word from correctedText. EXCEPTION: for reflexive verbs, keep the reflexive pronoun WITH the verb as one item (e.g. 'me llamo', 'se levanta' — NOT split into 'me'+'llamo'). Otherwise never a phrase or full clause.", "mean": "Its Korean meaning, 1-4 words only, never empty" }
               ],
               "changes": [
                  { "from": "the original wrong part (word or phrase, e.g. 'el muy famoso restaurante')", "to": "the corrected part (e.g. 'un restaurante muy famoso')", "why": "왜 고쳤는지 한국어로. 규칙 이름과 이유를 함께 쓸 것. 예: '어순 — 스페인어는 형용사가 명사 뒤라 muy famoso 가 restaurante 뒤로', '관사 — 처음 언급하는 대상이라 el 대신 un'. 1~2문장." }
               ],
               "tip": "냐냐님에게 주는 학습 설명. 이 항목이 AI 코멘트를 대신하므로 자세히 쓸 것. 반드시 줄바꿈(\\n)으로 나눈 두 줄로 쓸 것. 한 덩어리로 이어 쓰지 말 것. 1번째 줄: 이번 문장에서 잘한 점 또는 틀린 핵심 한 문장. 2번째 줄: 그 문법이 왜 그렇게 되는지 규칙 설명 1~2문장. 각 줄은 60자 이내로 짧게. 예문은 넣지 말 것 — 고친 문장이 이미 위에 있음. 격려만 늘어놓지 말고 실제로 배울 내용을 담을 것."${AI_ISSUE_JSON_FIELD},${AI_SCORING_JSON_FIELDS}${AI_NATURAL_JSON_FIELDS}
            }${AI_NATURAL_RULES_TEXT}
            IMPORTANT for "changes": list EVERY meaningful change between the student sentence and the corrected one — word-order (어순), articles (el/un/la), gender/number, added/removed words. If a whole phrase was reordered, describe it as ONE change item (original phrase -> reordered phrase) with a clear reason. If already correct, use empty array [].
            IMPORTANT for "breakdown": split correctedText into its individual words/particles (typically 3-7 items). Each item must be exactly ONE word, EXCEPT reflexive verbs where the reflexive pronoun stays attached to the verb (e.g. "me llamo" is ONE item, not two). Never a full phrase or sentence, and "mean" must never be omitted or empty. Do not repeat the same word twice. Note: Korean "눈" is ambiguous (can mean either "snow"=nieve or "eye"=ojo) — always disambiguate from the Korean mission sentence itself, never assume.${AI_SCORING_RULES_TEXT}
            Do not wrap JSON in markdown blockticks.`;

            const schema = {
                type: "OBJECT",
                properties: {
                    isCorrect: { type: "BOOLEAN" },
                    verdict: { type: "STRING" },
                    correctedText: { type: "STRING" },
                    originalMarked: { type: "STRING" },
                    message: { type: "STRING" },
                    breakdown: {
                        type: "ARRAY",
                        items: {
                            type: "OBJECT",
                            properties: {
                                word: { type: "STRING", description: "Exactly one Spanish word or particle, never a phrase or sentence" },
                                mean: { type: "STRING", description: "Korean meaning of that single word, 1-4 words, required and never empty" }
                            },
                            required: ["word", "mean"]
                        }
                    },
                    changes: {
                        type: "ARRAY",
                        items: {
                            type: "OBJECT",
                            properties: {
                                from: { type: "STRING", description: "Original wrong part (word or phrase)" },
                                to: { type: "STRING", description: "Corrected part" },
                                why: { type: "STRING", description: "왜 고쳤는지 한국어로. 규칙 이름 + 이유를 함께, 1~2문장" }
                            },
                            required: ["from", "to", "why"]
                        }
                    },
                    tip: { type: "STRING" },
                    // [냐냐 요청] 참조 문법을 제대로 썼는지 — 문장 전체 정오(isCorrect)와 별개로 판정
                    ...aiIssueSchemaProp(),
                    ...aiScoringSchemaProps(),
                    ...aiNaturalSchemaProps()
                },
                required: ["isCorrect", "verdict", "correctedText", "originalMarked", "changes", "message", "breakdown", "tip", "issueType", ...AI_SCORING_REQUIRED, ...AI_NATURAL_REQUIRED]
            };

            try {
                const responseText = await callGeminiEssay(prompt, system, schema);   // [냐냐 요청] 첨삭은 Flash 두 개 경주
                // 안전 파서 작동
                const feedback = extractAndParseJson(responseText);
                undoReorderOnlyChanges(feedback);   // [냐냐 지적] 순서만 바꾼 '수정' 은 되돌린다
                applyListedChangesToFixed(feedback);   // [냐냐 지적] 바뀐 부분에 적은 고침은 고친 문장에도 넣는다

                const resultBox = document.getElementById('ai-feedback-result');
                const correctionBox = document.getElementById('ai-coach-correction-box');
                const originalRender = document.getElementById('ai-original-render');
                const correctedRender = document.getElementById('ai-corrected-render');
                const coachVerdict = document.getElementById('ai-coach-verdict');
                const coachMsg = document.getElementById('ai-coach-message');
                const coachTip = document.getElementById('ai-coach-tip');
                const coachIcon = document.getElementById('ai-coach-icon');

                // [냐냐 요청] 미션에 붙은 단어·문법은 '문장을 만드는 재료' 일 뿐이다.
                //   말이 통하게 옮겼으면 맞는 것이므로, 그것들을 썼는지로 따로 점수를 매기지 않는다.
                //   점수는 네 모드 모두 아래 applyAiWritingScores 한 곳에서만 나온다.
    
                aiLastCorrectedText = String(feedback.correctedText || '').replace(/<[^>]*>/g, '');
                // [냐냐 요청] '이번 미션이 참고한 내용' 카드는 없앴다 (2026-09-02).
                //   채점 결과에 '이 문장이 쓴 내 문법' 이 이미 나오므로 겹치고,
                //   복습으로 들어온 미션이면 어떤 문법인지 미리 알려주는 셈이라 짐작하게 된다.
                if (regrade) showAiRegradeNotice();
                else { aiGradedKeys.add(gradeKey); applyAiWritingScores(feedback, koEsScoreNotes, !isIdiom); }   // 점수 카드는 그 아래에 이어 붙는다
                //   ⚠️ true = 한→스 (문법) 미션의 답. 이 한 군데만 복습으로 쳐준다 (다른 탭은 안 넘긴다)
                //   [냐냐 요청] 문법 복습으로 낸 미션은 일지에 'AI 첨삭' 이 아니라 '복습' 으로 센다 (2026-09-17).
                //   ⚠️ 둘 다 세면 안 된다 — 알 키우기가 첨삭 횟수와 복습 개수를 더해서 자란다.
                //   관용구 미션은 문법 복습 줄과 상관이 없다 — 건드리지 않는다.
                const countAsReview = !regrade && !isIdiom && !!(aiMissionReviewGrammarId && grammarReviewTotal);
                if (!isIdiom) {
                    if (!regrade && aiMissionReviewGrammarId && grammarReviewTotal) { grammarReviewDone++; grammarReviewSlotGraded = true; }
                    grammarReviewLastNoteId = aiMissionReviewGrammarId || grammarReviewCurrentId;
                    aiMissionReviewGrammarId = null;   // 복습 한 번에 한 칸. 같은 미션을 다시 내도 또 나가지 않는다
                    renderGrammarReviewBar('graded');
                } else {
                    renderIdiomTargetResult(idiomMission);
                }
                resultBox.classList.remove('hidden');   // ⚠️ 847d5ce 에서 이 줄이 지워져 결과 카드가 안 보였다



                if (feedback.isCorrect) {
                    coachIcon.innerText = "🏆🏅";
                    coachVerdict.className = "text-sm font-bold text-emerald-600";
                    correctionBox.classList.add('hidden');
                } else {
                    coachIcon.innerText = "📝📝";
                    coachVerdict.className = "text-sm font-bold text-red-600";
                    correctionBox.classList.remove('hidden');
                    originalRender.innerHTML = feedback.originalMarked || userText;
                    correctedRender.innerHTML = feedback.correctedText;
                    renderAiChanges(feedback);
                }

                coachVerdict.innerText = feedback.verdict;
                coachMsg.innerHTML = feedback.message;

                renderAiTip(feedback.tip);
                renderAiNatural(feedback);

                // [냐냐 PATCH-수준맞춤] 1:1 첨삭(한->스) 결과도 학습 프로필에 반영
                //   목표 단어가 없어졌으므로 품사별 오답 집계는 여기서 안 한다 (예문 연습 쪽은 그대로)
                if (!regrade) {
                    learnerProfile.totalAnswered++; s3('misc', 'learnerProfile');
                    if (feedback.isCorrect) learnerProfile.totalCorrect++;
                }

                aiChatHistory = [
                    { role: "system", content: "당신은 냐냐님의 상냥하고 친절한 스페인어 선생님입니다. 이전 번역 피드백에 이어지는 냐냐님의 추가 질문이나 의구심에 대해 명쾌하고 친근하게 한국어로 대답해주세요." },
                    { role: "assistant", content: `<b>미션:</b> ${missionSentence}<br>${isIdiom ? `<b>이번 관용구:</b> ${idiomMission.it.idiom} (${idiomMission.it.idiomMeaning || ''})<br>` : ''}<b>냐냐님 제출 답안:</b> ${userText}<br><b>선생님 총평:</b> ${feedback.message}<br><b>정석 가이드라인:</b> ${feedback.correctedText.replace(/<[^>]*>/g, '')}${aiChatNaturalLine(feedback)}` }
                ];
                renderChatThread();

                //   복습으로 센 번역은 노트에 표시해 둔다 — 일지에서 첨삭 목록이 아니라 복습 목록에 나오게
                if (!regrade) {
                    recordAiNote(isIdiom ? 'idiom' : 'ko-es', missionSentence, userText, feedback, undefined, countAsReview);
                    if (typeof noteEssaySentences === 'function') noteEssaySentences(userText);   // 보물상자: 문장마다 4점 (복습 미션도 같이)
                    logAction(countAsReview ? 'review' : 'ai');
                    if (countAsReview) judgeMissedReviewTarget(feedback, grammarReviewLastNoteId);
                }   // 목표 문법을 채점이 빠뜨렸으면 따로 (기다리지 않음)
                saveToStorage();
                updateStats();
                scrollAiResultIntoView();
                showToast("AI 첨삭이 끝났습니다! 궁금한 점을 하단에서 바로 질문해 보세요! ✨", "success");
            } catch (e) {
                console.error(e);
                showToast(describeGeminiError(e), "error");
            } finally {
                submitBtn.disabled = false;
                submitBtn.innerHTML = originalHtml;
            }
        }

        // ============================================================
        // [냐냐 요청] 관용구 미션 — 한→스 랜덤 미션의 관용구판 (2026-10-02).
        //   '내 예문으로 연습' 자리를 대신한다 (한 달 동안 0번 쓰여서 냐냐님이 지우기로 했다).
        //   문법 미션은 그대로 두고, 여기서는 관용구 하나를 뽑아 그 관용구가 필요한 한국어 문장을 낸다.
        //   ⚠️ 9/8 에 목표 단어를 없앤 이유(gorra/sombrero — 뜻이 통하는 말을 써도 지적당했다)를 지킨다:
        //      그 관용구를 안 써도 맞게 옮겼으면 맞다. 썼으면 관용구 판정이 +점수를 붙이고,
        //      안 썼으면 벌점 없이 '이 관용구로도 쓸 수 있어요' 만 알려준다.
        //   곡선은 앞으로 밀지 않는다 — 앞으로는 복습에서만 (curve-outside-wrong-rule).
        //   뽑는 범위는 설정에서 고른다: 안 풀어본 것 · 곡선 안 · 약점 · 마스터 · 전부 (합쳐서 뽑는다).
        //   설정은 폰과 같이 맞춘다 (core.js 저장 묶음의 idiomMissionScope).
        // ============================================================
        const IDIOM_SCOPE_ITEMS = [
            { key: 'fresh',  label: '아직 한 번도 안 풀어본 것' },
            { key: 'curve',  label: '복습 곡선 안에 있는 것' },
            { key: 'weak',   label: '약점' },
            { key: 'master', label: '마스터' },
            { key: 'all',    label: '전부' }
        ];
        let idiomMissionScope = null;    // 저장된 값 (없으면 ['fresh'])
        let idiomScopePending = null;    // 설정 창에서 고르는 중
        let aiIdiomMission = null;       // { w, it, key, sentence }
        let aiIdiomForcedCand = null;    // 판정 후보에 꼭 넣을 목표 관용구 { w, it }
        let aiIdiomRecent = [];          // 최근에 낸 관용구 키 — 같은 게 바로 또 나오지 않게
        let aiIdiomHintOn = false;
        //   [냐냐 요청] '🔁 오늘 복습할 관용구 먼저' (2026-10-02) — 켜져 있으면 오늘 차례부터 낸다.
        //   범위 설정과 섞지 않으려고 창 밖 체크박스로 뒀다. 폰과 같이 맞춘다 (payload idiomMissionDueFirst).
        //   처음엔 켜짐. 안 쓰고 다른 말로 옮기면 오늘 몫에 남아 뒤로 돌고, 두 번째부터는 힌트를 열어 낸다.
        let idiomMissionDueFirst = null; // null = 아직 안 정함(켜짐으로 친다)
        let aiIdiomDueShown = {};        // 이번에 복습으로 몇 번 냈나 { key: n } — 두 번째부터 힌트를 연다
        function idiomDueFirstOn() { return idiomMissionDueFirst !== false; }
        function setIdiomDueFirst(on) {
            idiomMissionDueFirst = !!on;
            s3('misc', 'idiomMissionDueFirst');   // [v3] 10/26 — 새 저장소에 안 실리던 설정
            syncIdiomScopeBadge();
            if (typeof saveToStorage === 'function') saveToStorage();
        }
        function idiomDueEntries() {
            return (typeof getIdiomDueList === 'function' ? getIdiomDueList() : [])
                .map(d => ({ w: d.word, it: d.idiom, key: d.key }));
        }

        function idiomScopeNow() {
            const v = Array.isArray(idiomMissionScope) ? idiomMissionScope.filter(k => IDIOM_SCOPE_ITEMS.some(x => x.key === k)) : [];
            return v.length ? v : ['fresh'];
        }
        //   한 관용구가 어느 칸에 드나 — 설정 창의 개수와 뽑기가 같은 잣대를 쓴다
        function idiomScopeTest(key, wordId, idiomText) {
            const rec = (typeof idiomScores !== 'undefined' && idiomScores) ? idiomScores[key] : null;
            return {
                fresh: !rec || !((rec.correctTotal || 0) + (rec.wrongTotal || 0)),
                curve: (() => { const r = (typeof idiomReview !== 'undefined' && idiomReview) ? idiomReview[key] : null;
                                return !!(r && r.lastWrongDate && (r.stage || 0) < REVIEW_INTERVALS.length); })(),
                weak: ['weak', 'critical'].includes(getIdiomGrade(wordId, idiomText)),
                master: ['mastered', 'perfect'].includes(getIdiomGrade(wordId, idiomText)),
                all: true
            };
        }
        function idiomMissionEntries() {
            const out = [];
            (vocabulary || []).forEach(w => wordIdiomList(w).forEach(it => {
                const key = idiomKey(w.id, it.iid || it.idiom);
                out.push({ w, it, key, t: idiomScopeTest(key, w.id, it.idiom) });
            }));
            return out;
        }
        function idiomMissionPool(scope) {
            const on = scope || idiomScopeNow();
            return idiomMissionEntries().filter(e => on.some(k => e.t[k]));
        }

        function syncIdiomScopeBadge() {
            const badge = document.getElementById('ai-idiom-scope-badge');
            if (badge) {
                const on = idiomScopeNow();
                badge.innerText = on.includes('all') ? '전부' : `${idiomMissionPool(on).length}개`;
            }
            const chk = document.getElementById('ai-idiom-due-first');
            if (chk) chk.checked = idiomDueFirstOn();
            const cnt = document.getElementById('ai-idiom-due-count');
            if (cnt) {
                const n = idiomDueEntries().length;
                cnt.innerText = n ? `${n}개 남음` : '오늘 몫 끝 ✓';
                cnt.className = n ? 'text-[11px] font-black text-amber-600' : 'text-[11px] font-bold text-slate-400';
            }
        }
        function openIdiomScope() {
            idiomScopePending = new Set(idiomScopeNow());
            renderIdiomScope();
            document.getElementById('ai-idiom-scope-modal')?.classList.remove('hidden');
        }
        function closeIdiomScope() {
            document.getElementById('ai-idiom-scope-modal')?.classList.add('hidden');
            idiomScopePending = null;
        }
        function toggleIdiomScopeItem(key) {
            if (!idiomScopePending) return;
            if (idiomScopePending.has(key)) idiomScopePending.delete(key); else idiomScopePending.add(key);
            renderIdiomScope();
        }
        function renderIdiomScope() {
            const box = document.getElementById('ai-idiom-scope-list');
            if (!box || !idiomScopePending) return;
            const entries = idiomMissionEntries();
            const count = (k) => entries.filter(e => e.t[k]).length;
            const picked = [...idiomScopePending];
            const total = picked.length ? entries.filter(e => picked.some(k => e.t[k])).length : 0;
            box.innerHTML = IDIOM_SCOPE_ITEMS.map(x => {
                const on = idiomScopePending.has(x.key);
                return `<button type="button" onclick="toggleIdiomScopeItem('${x.key}')"
                    class="w-full text-left flex items-center gap-2.5 px-3 py-2.5 rounded-xl border transition-all ${on ? 'bg-pink-50 border-pink-300' : 'bg-white border-slate-200 hover:border-slate-300'}">
                    <span class="w-4 h-4 shrink-0 rounded-md border flex items-center justify-center ${on ? 'bg-pink-500 border-pink-500 text-white' : 'bg-white border-slate-300'}">${on ? '<i class="fa-solid fa-check text-[9px]"></i>' : ''}</span>
                    <span class="text-xs font-bold text-slate-800 flex-1">${x.label}</span>
                    <span class="text-[11px] font-bold text-slate-400">${count(x.key).toLocaleString()}개</span>
                </button>`;
            }).join('') + `<p class="text-[11px] text-slate-500 pt-1 text-right">고른 범위에서 <b class="text-pink-600">${total.toLocaleString()}개</b> 중에 뽑아요</p>`;
        }
        function applyIdiomScope() {
            if (!idiomScopePending) return;
            const picked = IDIOM_SCOPE_ITEMS.map(x => x.key).filter(k => idiomScopePending.has(k));
            if (!picked.length) { showToast("하나는 골라주세요!", "error"); return; }
            if (!idiomMissionPool(picked).length) { showToast("그 범위엔 관용구가 아직 없어요. 다른 칸도 골라주세요!", "info"); return; }
            idiomMissionScope = picked;
            s3('misc', 'idiomMissionScope');   // [v3] 10/26 — 새 저장소에 안 실리던 설정
            syncIdiomScopeBadge();
            closeIdiomScope();
            if (typeof saveToStorage === 'function') saveToStorage();
            showToast(`관용구 ${idiomMissionPool(picked).length.toLocaleString()}개 범위에서 출제할게요`, "success");
        }

        function resetIdiomMissionState() {
            aiIdiomMission = null;
            aiIdiomHintOn = false;
            const h = document.getElementById('ai-idiom-korean');
            if (h) h.innerText = "'✨ 문장 뽑기'를 누르면 관용구 하나로 미션이 나와요.";
            const input = document.getElementById('ai-idiom-input');
            if (input) input.value = '';
            ['ai-idiom-hint-box', 'ai-idiom-target-box', 'ai-idiom-review-pill'].forEach(id => document.getElementById(id)?.classList.add('hidden'));
            document.getElementById('ai-feedback-result')?.classList.add('hidden');
            syncIdiomScopeBadge();
        }

        function toggleIdiomHint() {
            const box = document.getElementById('ai-idiom-hint-box');
            if (!box) return;
            if (aiIdiomHintOn) { box.classList.add('hidden'); aiIdiomHintOn = false; return; }
            box.innerHTML = aiIdiomMission
                ? `💡 <b>이번에 써볼 관용구:</b> ${escapeHtml(aiIdiomMission.it.idiom)} <span class="text-amber-700/70">— ${escapeHtml(aiIdiomMission.it.idiomMeaning || '')}</span>`
                : "아직 미션 문장이 없어요. 먼저 '✨ 문장 뽑기'를 눌러주세요!";
            box.classList.remove('hidden');
            aiIdiomHintOn = true;
            if (typeof AudioFX !== 'undefined') AudioFX.playPunch();
        }

        async function generateIdiomMission() {
            const heading = document.getElementById('ai-idiom-korean');
            const btn = document.getElementById('ai-generate-idiom-btn');
            resetIdiomMissionState();
            if (!hasGeminiApiKey()) {
                showToast("Gemini API 키가 없어서 AI 문장 생성을 사용할 수 없어요. 우측 상단 배지에서 키를 등록해 주세요!", "error");
                openApiKeyModal();
                return;
            }
            //   오늘 복습 먼저 — 오늘 차례 중에서 최근에 안 낸 것부터(밀린 순). 다 한 번씩 냈으면 가장 오래전에 낸 것.
            //   안 쓰고 넘어간 것은 오늘 차례에 그대로 남아 있으므로 이렇게 저절로 뒤로 돈다.
            const due = idiomDueFirstOn() ? idiomDueEntries() : [];
            let pick = null, isReview = false;
            if (due.length) {
                pick = due.find(e => !aiIdiomRecent.includes(e.key))
                    || due.slice().sort((a, b) => aiIdiomRecent.indexOf(b.key) - aiIdiomRecent.indexOf(a.key))[0];
                isReview = true;
            } else {
                const pool = idiomMissionPool();
                if (!pool.length) { heading.innerText = "고른 범위에 관용구가 없어요. ⚙️ 뽑는 범위에서 다른 칸도 골라주세요."; return; }
                //   최근에 낸 것은 피한다 (범위가 좁아서 다 걸리면 그냥 뽑는다)
                const fresh = pool.filter(e => !aiIdiomRecent.includes(e.key));
                const from = fresh.length ? fresh : pool;
                pick = from[Math.floor(Math.random() * from.length)];
            }

            //   빈칸 있는 틀 표현인가 — [ ]/( ) 안이 한글 이름표일 때만 빈칸이다.
            //   '(Podría repetirme) otra vez' 처럼 괄호에 스페인어가 들었으면 '빼도 되는 말' 이지 빈칸이 아니다.
            const hasSlot = /[\[(][^\])]*[가-힣][^\])]*[\])]/.test(String(pick.it.idiom || ''));
            const recentAsks = (aiNotes || []).filter(n => n && n.mode === 'idiom' && n.ask)
                .map(n => String(n.ask).trim()).filter(Boolean).slice(0, 6);
            const orig = btn ? btn.innerHTML : '';
            if (btn) { btn.disabled = true; btn.innerHTML = `<i class="fa-solid fa-spinner animate-spin"></i> 생성 중...`; }
            heading.innerHTML = `<span class="inline-flex items-center gap-2 text-slate-400 text-base"><i class="fa-solid fa-spinner animate-spin"></i> AI가 문장을 만들고 있어요... (보통 3~5초)</span>`;

            const prompt = `짧고 일상적인 구어체 한국어 문장을 1개 만들어주세요. 실제로 친구한테 말할 법한 자연스러운 문장으로, 너무 길지 않게.
매우 중요: 문장은 100% 순수한 한국어로만 작성하고, 스페인어 단어나 알파벳, 영어를 절대 섞지 마세요. 학생이 이 한국어 문장을 보고 스스로 스페인어로 번역해야 합니다.

[이번에 연습할 스페인어 관용구 — 학생이 단어장에 적어둔 것]
${pick.it.idiom} = ${pick.it.idiomMeaning || ''}
(이 관용구가 달린 단어: ${pick.w.word} = ${pick.w.meaning || ''})

이 관용구를 쓰면 딱 맞게 번역되는 상황으로 문장을 잡으세요. 관용구의 뜻이 문장의 중심이어야 합니다.
⚠️ 위에 적힌 **그 뜻 그대로의 쓰임**이어야 합니다. 같은 낱말의 다른 쓰임은 안 됩니다 —
예: 'Más o menos [수량/상태] = 대략 ~ 정도' 를 연습하는데 '그냥 그저 그래' (más o menos 단독, '그럭저럭') 로 내면 실패입니다.${hasSlot ? `
⚠️ 이 관용구에는 [ ] / ( ) 로 표시한 **빈칸**이 있습니다. 빈칸은 학생이 직접 채워 넣는 자리라, 한국어 문장에
**그 빈칸에 들어갈 구체적인 말이 반드시 들어 있어야** 합니다 (사람·사물·장소·수량·동사 등, 빈칸 이름에 맞게).
예: 'Más o menos [수량/상태]' → '어제 모임에 대략 **서른 명** 정도 왔어' (빈칸 = 서른 명)
    'llegar a [장소]' → '나는 **학교에** 아홉 시에 도착했어' (빈칸 = 학교)
빈칸을 건너뛴 채 관용구 낱말만 쓰게 되는 문장은 실패입니다. 내보내기 전에 slotFill 에 '빈칸 → 들어갈 말' 을 적어서 스스로 확인하세요.` : ''}
뭉뚱그린 문장은 안 됩니다 — '그것 · 저것 · 어떤 물건' 처럼 소재를 흐리지 마세요.${recentAsks.length ? `

[최근에 낸 문장 — 소재가 겹치지 않게]
${recentAsks.map(a => '· ' + a).join('\n')}` : ''}
${missionTenseRuleText(false)}

⚠️ 문장이 '말이 되는지' 반드시 검토하세요. 실제 사람이 이 말을 하는 상황이 있어야 합니다.
${buildLearnerProfileSummary()}`;
            const system = "You are a creative Spanish-learning content writer. Output strictly valid JSON matching the schema, in natural conversational Korean. The sentence must be written ENTIRELY in Korean script (Hangul) — never include Spanish words or Latin alphabet characters. No explanations.";
            //   [냐냐 지적] 빈칸 있는 관용구에 빈칸 없는 쓰임('그냥 그저 그래' ← Más o menos [수량/상태])이 나왔다 (2026-10-02).
            //   빈칸에 무엇이 들어가는지 적게 해서(slotFill) 스스로 확인하게 하고, 비어 오면 한 번 다시 만든다.
            const schema = { type: "OBJECT", properties: {
                sentence: { type: "STRING", description: "100% 순수 한글로만 작성된 구어체 문장 1개" },
                ...(hasSlot ? { slotFill: { type: "STRING", description: "빈칸마다 '빈칸 → 문장 속 들어갈 한국어 말' (예: '[수량/상태] → 서른 명'). 한글로만" } } : {})
            }, required: hasSlot ? ["sentence", "slotFill"] : ["sentence"] };
            try {
                let res = extractAndParseJson(await callGeminiWithBackup(prompt, system, schema));
                if (hasSlot && !String((res && res.slotFill) || '').replace(/[\[\]()→\s-]/g, '').trim()) {
                    res = extractAndParseJson(await callGeminiWithBackup(prompt, system, schema));
                }
                const sentence = String((res && res.sentence) || '').trim();
                if (!sentence) throw new Error('EMPTY');
                if (/[a-zA-Z]/.test(sentence)) throw new Error('SENTENCE_CONTAINS_SPANISH');
                aiIdiomMission = { w: pick.w, it: pick.it, key: pick.key, sentence, review: isReview };
                aiGradedKeys.delete(aiMissionKey('idiom', sentence));
                aiIdiomRecent = [pick.key].concat(aiIdiomRecent.filter(k => k !== pick.key)).slice(0, 20);
                heading.innerText = sentence;
                document.getElementById('ai-idiom-review-pill')?.classList.toggle('hidden', !isReview);
                //   복습으로 두 번째 나온 것이면 힌트를 열고 낸다 — 두 번 연달아 못 떠올렸으면 알려주고 써보게
                if (isReview) {
                    aiIdiomDueShown[pick.key] = (aiIdiomDueShown[pick.key] || 0) + 1;
                    if (aiIdiomDueShown[pick.key] >= 2) toggleIdiomHint();
                }
                if (typeof AudioFX !== 'undefined') AudioFX.playPunch();
            } catch (e) {
                console.warn('관용구 미션 생성 실패', e);
                showToast(String(e.message || '').includes('SENTENCE_CONTAINS_SPANISH')
                    ? "생성된 문장에 스페인어가 섞여 있어서 다시 시도해 주세요!" : describeGeminiError(e), "error");
                heading.innerText = "문장 생성에 실패했어요. '✨ 문장 뽑기'를 다시 눌러주세요.";
                aiIdiomMission = null;
            } finally {
                if (btn) { btn.disabled = false; btn.innerHTML = orig; }
            }
        }

        function submitIdiomMission() { return submitAiTranslationKoEs('idiom'); }

        //   목표 관용구를 썼나 — 관용구 판정(aiIdiomJudge)이 오는 대로 미션 칸 아래에 한 줄
        function renderIdiomTargetResult(mission) {
            const box = document.getElementById('ai-idiom-target-box');
            const j = aiIdiomJudge;
            if (!box || !mission || !j) return;
            const show = () => {
                if (aiIdiomJudge !== j || aiIdiomMission !== mission) return;   // 그새 새 미션·새 첨삭
                const hit = (j.verdicts || []).find(x => x.c && idiomKey(x.c.w.id, x.c.it.iid || x.c.it.idiom) === mission.key);
                //   관용구 끝 글자가 제각각이라 조사(을/를)를 붙이지 않는 문장으로 쓴다
                const name = `<b>${escapeHtml(mission.it.idiom)}</b>`;
                const mean = mission.it.idiomMeaning ? ` <span class="opacity-70">(${escapeHtml(mission.it.idiomMeaning)})</span>` : '';
                let html, cls;
                if (hit && hit.v === 'ok') {
                    html = `✅ 이번 관용구를 제대로 썼어요! — ${name}`; cls = 'bg-emerald-50 border-emerald-200 text-emerald-800';
                } else if (hit && hit.v === 'bad') {
                    html = `✏️ 이번 관용구를 쓰려고 했는데 형태가 조금 달라요 — ${name}${mean}`; cls = 'bg-rose-50 border-rose-200 text-rose-800';
                } else if (hit && hit.v === 'zero') {
                    html = `✏️ 이번 관용구를 썼는데 고친 문장에서 바뀌었어요 — ${name}${mean}`; cls = 'bg-rose-50 border-rose-200 text-rose-800';
                } else if (j.state === 'failed') {
                    html = `💡 이번 관용구 — ${name}${mean}`; cls = 'bg-slate-50 border-slate-200 text-slate-700';
                } else {
                    html = `💡 이 문장은 이번 관용구로도 쓸 수 있어요 — ${name}${mean}`; cls = 'bg-amber-50 border-amber-200 text-amber-900';
                }
                if (mission.review && (!hit || hit.v === 'zero') && j.state !== 'failed') html += ` <span class="opacity-70">· 오늘 몫에 남겨뒀어요 — 뒤에 다시 나와요</span>`;
                box.className = `border p-3 rounded-2xl text-xs leading-relaxed font-semibold ${cls}`;
                box.innerHTML = html;
                syncIdiomScopeBadge();   // 오늘 몫 남은 수
            };
            box.className = 'border p-3 rounded-2xl text-xs leading-relaxed font-semibold bg-slate-50 border-slate-200 text-slate-400';
            box.innerHTML = '<i class="fa-solid fa-spinner animate-spin"></i> 이번 관용구를 썼는지 보는 중...';
            if (j.state === 'pending' && j.promise) j.promise.then(show, show); else show();
        }

        // ============================================================
        // [냐냐 요청] 스→한 자유 문장 첨삭에서도 문법표 점수를 반영한다.
        //   한→스는 문법을 정해주고 그 문법이 필요한 미션을 내지만,
        //   여기는 냐냐가 아무 문장이나 쓰므로 'AI 가 짚어준 노트'를 근거로 삼는다.
        //   점수는 네 모드 모두 같다 — 제대로 씀 +1(GRAMMAR_TRANS_OK) / 틀리게 씀 −2.
        //   (자유 작문만 절반이던 규칙은 2026-09-14 에 없앴다)
        //   AI 가 짚은 노트는 개수 제한 없이 다 반영한다 (한 문장이 문법 세 개를 쓰면 세 개 다).
        //   대신 AI 가 없는 제목을 지어낼 수 있으니 실제 노트와 이름이 맞는 것만 반영한다.
        // ============================================================
        let aiLastEsKoGrammar = [];   // [{ note, usage, delta }] — 결과 화면에 보여주려고 기억
        let aiLastEsKoWords = [];     // [{ word, ok, delta }] — 스펠링 판정 결과
        //   [냐냐 요청] AI 품사 정확도를 재려고 기록만 남긴다 (2026-09-22).
        //   점수도 동작도 안 건드린다 — 첫삭 노트에 { n: 품사를 받은 낱말 수,
        //   bad: [엇갈린 것] } 를 적어둔다. 일주일 쯤 쌓이면 숫자로 판단한다.
        let aiLastPosStats = null;

        // [냐냐 요청] 자유 문장에 쓴 '내 단어장 단어' 의 스펠링 점수 — 맞으면 +2 / 틀리면 −2.
        //   AI 가 돌려준 단어를 실제 단어장과 이름으로 맞춰본다. 없는 단어는 버린다.
        //   ⚠️ 뜻이 맞았는지는 보지 않는다 (유의어·문맥 탓에 판정이 부정확해서 원래부터 안 건드렸다)
        // 응답을 [{ name, ok }] 로 펴준다.
        //   지금 형식은 맞음/틀림이 갈린 문자열 배열(wordsOk/wordsBad)이다. 예전 형식
        //   ([{word, spelling}])도 받아준다 — 모델이 옛 꼴로 답해도 점수가 조용히 사라지지 않게.
        // [냐냐 요청] 첨삭이 "solo|adverb" 처럼 품사를 붙여 보낸다. 같은 철자가 품사만 다르게
        //   두 번 등록된 단어(solo 부사/형용사, joven 명사/형용사 등 11개)를 가려내려고 쓴다.
        //   ⚠️ 문법 노트 제목에도 이 함수를 쓴다. 제목에 | 가 들어 있어도 잘리면 안 되므로
        //      뒤 조각이 진짜 품사 이름일 때만 가른다.
        //   [냐냐 지적] 목록에 없는 품사가 오면 '|' 를 못 떼서 이름이 'la|article' 로 남고,
        //   그 꼴 그대로 '아직 단어장에 없어요' 에 떴다. AI 가 쓰는 품사 이름을 넉넉히 담아둔다.
        const AI_POS_WORDS = new Set(['noun', 'verb', 'adjective', 'adverb', 'preposition',
            'pronoun', 'conjunction', 'interrogative', 'phrase',
            'article', 'determiner', 'numeral', 'number', 'interjection', 'expression', 'idiom', 'other',
            // [냐냐 지적] 'Nancy|proper noun' 이 '|' 를 못 뗀 채로 추천 칩에 그대로 떴다
            'proper noun', 'proper-noun', 'propernoun', 'proper', 'name']);
        // [냐냐 지적] 'querer|verbo' · 'exhibir|verbo' 처럼 품사를 스페인어로 보내면 '|' 를 못 떼서,
        //   단어장에 있는 querer·exhibir 가 '아직 단어장에 없어요' 에 떴다 (2026-10-02).
        //   스페인어·한국어 품사 이름을 영어 이름으로 바꿔 읽는다.
        const AI_POS_ALIAS = {
            verbo: 'verb', sustantivo: 'noun', nombre: 'noun', adjetivo: 'adjective', adverbio: 'adverb',
            'preposición': 'preposition', preposicion: 'preposition', pronombre: 'pronoun',
            'conjunción': 'conjunction', conjuncion: 'conjunction', 'artículo': 'article', articulo: 'article',
            determinante: 'determiner', 'número': 'numeral', numero: 'numeral',
            'interjección': 'interjection', interjeccion: 'interjection', interrogativo: 'interrogative',
            frase: 'phrase', 'locución': 'phrase', locucion: 'phrase', 'expresión': 'phrase', expresion: 'phrase',
            'nombre propio': 'proper noun',
            '동사': 'verb', '명사': 'noun', '형용사': 'adjective', '부사': 'adverb', '전치사': 'preposition',
            '대명사': 'pronoun', '접속사': 'conjunction', '관사': 'article', '구': 'phrase', '표현': 'phrase', '숙어': 'phrase',
            '고유명사': 'proper noun'
        };
        // ============================================================
        // [냐냐 지적] trabajador 를 명사(근로자)로 썼는데 형용사(부지런한) 항목이 +2 를 받았다 (2026-09-22).
        //   낱말 훑기는 철자만 보고 단어장을 찾는다. AI 는 'trabajador|noun' 으로 품사까지 알려주는데
        //   그걸 점수 붙일 때는 안 보고 있었다.
        //   → **둘 다 품사를 아는데 서로 다르면 그 항목은 딱 그 낱말이 아니다** — 점수를 안 주고,
        //     대신 '아직 단어장에 없어요' 추천으로 띄운다 (명사 trabajador 를 새로 등록하시라고).
        //   ⚠️ 둘 다 알 때만 따진다 — 단어장 항목의 품사가 비어 있거나 AI 가 품사를 안 줌면 예전대로.
        //   ⚠️ 이름(proper) · 관사·지시사 같은 꺼더기 품사는 빼다 — AI 가 제각각으로 부른다.
        // ============================================================
        const POS_STRICT = new Set(['noun', 'verb', 'adjective', 'adverb']);
        function aiPosConflict(w, aiPos) {
            const a = String(aiPos || '').toLowerCase();
            const b = String((w && w.pos) || '').toLowerCase();
            if (!a || !b) return false;
            if (!POS_STRICT.has(a) || !POS_STRICT.has(b)) return false;
            return a !== b;
        }

        // 사람·지명 이름은 단어장에 넣을 것이 아니다 (뜻도 없고 외울 것도 없다)
        const AI_PROPER_POS = new Set(['proper noun', 'proper-noun', 'propernoun', 'proper', 'name']);
        //   [냐냐 요청] neutralKey 는 '점수를 안 주는' 칸이다 (ok === null).
        //     철자는 맞는데 활용·성수를 틀린 낱말 — 맞다고 +2 를 주면 성수일치 지적 바로 밑에
        //     그 동사가 +2 로 붙어 앞뒤가 안 맞는다. 틀렸다고 −2 를 주기엔 낱말을 아는 건 맞다.
        function flattenScoredList(feedback, okKey, badKey, legacyKey, legacyName, legacyFlag, neutralKey) {
            const out = [];
            const push = (v, ok) => {
                let s = String(v || '').trim();
                if (!s) return;
                let pos = '';
                const bar = s.lastIndexOf('|');
                if (bar > 0) {
                    const raw = s.slice(bar + 1).trim().toLowerCase();
                    const tail = AI_POS_ALIAS[raw] || raw;
                    if (AI_POS_WORDS.has(tail)) { pos = tail; s = s.slice(0, bar).trim(); }
                }
                if (s) out.push({ name: s, ok, pos });
            };
            if (Array.isArray(feedback && feedback[okKey])) feedback[okKey].forEach(v => push(v, true));
            if (neutralKey && Array.isArray(feedback && feedback[neutralKey])) feedback[neutralKey].forEach(v => push(v, null));
            if (Array.isArray(feedback && feedback[badKey])) feedback[badKey].forEach(v => push(v, false));
            // [냐냐 요청] AI 가 같은 항목을 맞음·틀림 양쪽에 넣어 오는 일이 있다.
            //   그럴 땐 틀림을 따른다 — 고쳐놓고 '제대로 썼다'고 하는 것보다, 한 번 더
            //   짚고 넘어가는 쪽이 덜 억울하다 (게다가 점수는 해제 버튼으로 되돌릴 수 있다).
            const bad = new Set(out.filter(e => e.ok === false).map(e => e.name.toLowerCase()));
            const neutral = new Set(out.filter(e => e.ok === null).map(e => e.name.toLowerCase()));
            if (bad.size || neutral.size) {
                for (let i = out.length - 1; i >= 0; i--) {
                    const n = out[i].name.toLowerCase();
                    if (out[i].ok === true && (bad.has(n) || neutral.has(n))) out.splice(i, 1);
                    else if (out[i].ok === null && bad.has(n)) out.splice(i, 1);
                }
            }
            if (!out.length && Array.isArray(feedback && feedback[legacyKey])) {
                feedback[legacyKey].forEach(it => {
                    const flag = String((it && it[legacyFlag]) || '').toLowerCase();
                    if (flag === 'correct' || flag === 'wrong') push(it && it[legacyName], flag === 'correct');
                });
            }
            return out;
        }

        //   okDelta 를 안 주면 +2 (단어 기본값 WORD_SPELL_OK). 네 모드 모두 같은 값을 쓴다.
        // [냐냐 요청] 엉뚱한 단어에 점수가 붙는 일이 있었다.
        //   AI 가 "se"(재귀대명사)나 "nada"(아무것도) 같은 기능어를 보내면, 역추적이 그걸
        //   동사 활용형으로 알아들었다 — se → saber(sé), nada → nadar(3인칭 단수).
        //   지시문에 '기능어는 빼라'고 적어뒀지만 가끔 섞여 온다.
        //   단어장에 그 낱말이 그대로 등록돼 있으면 그건 진짜니까 그대로 두고,
        //   등록돼 있지 않을 때만 '활용형이겠지' 하는 추측을 막는다.
        // [냐냐 요청] 여기 있는 낱말은 '아직 단어장에 없어요' 추천에서 뺀다.
        //   지시사만 해도 este/esta/esto/estos/estas … 열다섯 개라 다 등록하자면 끝이 없다.
        //   문법 노트에서 표로 익히는 것들이라 낱말 카드로 외울 것도 아니다.
        //   ⚠️ 점수는 그대로 붙는다 — 단어장에 직접 등록해 둔 것은 여기 있어도 그대로 채점된다
        //      (이 목록은 '활용형을 추측해서 억지로 맞추지 마라' 는 뜻으로도 쓰인다).
        //   악센트를 뗀 꼴과 붙인 꼴을 같이 넣어 둔다 — 두 자리에서 각각 다르게 다듬어 오기 때문.
        // [냐냐 요청] 숫자는 등록할 낱말이 아니다 (2026-09-07). 문법 노트에서 표로 익히는 것이고,
        //   꼴만 백 개가 넘어서 낱말 카드로 외울 것도 아니다.
        //   ⚠️ 서수(primero·segundo…)는 여기 안 넣는다 — 서수 노트가 이미 걸러내고 있고,
        //      cuarto(방)·segundo(초) 처럼 진짜 낱말로도 쓰는 것들이라 막으면 손해다.
        //   ⚠️ veintidós 처럼 악센트가 붙는 꼴이 있어서 악센트를 뗀 글자로 견준다.
        const AI_NUMBER_WORDS = new Set([
            'cero','dos','tres','cuatro','cinco','seis','siete','ocho','nueve','diez',
            'once','doce','trece','catorce','quince','dieciseis','diecisiete','dieciocho','diecinueve',
            'veinte','veintiuno','veintiun','veintiuna','veintidos','veintitres','veinticuatro',
            'veinticinco','veintiseis','veintisiete','veintiocho','veintinueve',
            'treinta','cuarenta','cincuenta','sesenta','setenta','ochenta','noventa',
            'cien','ciento','cientos','doscientos','trescientos','cuatrocientos','quinientos',
            'seiscientos','setecientos','ochocientos','novecientos',
            'mil','miles','millon','millones','billon','billones'
        ]);

        // [냐냐 요청] 낱말 앞에 올 수 있는 한정사 (2026-09-14).
        //   'la tarde'(오후)처럼 관사를 달고 등록된 명사인지, 'tarde'(늦게)처럼 관사가 없는
        //   다른 품사인지를 문장에서 가려내는 데 쓴다. 앞에 이런 말이 있으면 명사 쪽이다.
        const AI_DETERMINERS = new Set([
            'el','la','los','las','un','una','unos','unas','al','del',
            'mi','tu','su','mis','tus','sus','nuestro','nuestra','nuestros','nuestras',
            'este','esta','estos','estas','ese','esa','esos','esas',
            'aquel','aquella','aquellos','aquellas',
            'otro','otra','otros','otras','cada','todo','toda','todos','todas',
            'algun','alguna','algunos','algunas','ningun','ninguna'
        ]);
        //   ⚠️ poco·mucho 무리는 일부러 뺐다 — 한정사로도 쓰이지만('poco tiempo')
        //      부사로도 쓰여서('un poco tarde'), 넣으면 바로 그 경우를 놓친다.

        const AI_FUNCTION_WORDS = new Set([
            'el','la','los','las','un','una','uno','unos','unas','al','del','lo',
            'a','de','en','con','por','para','sin','sobre','entre','hasta','desde','hacia','tras',
            'me','te','se','nos','os','le','les','mi','tu','su','mis','tus','sus',
            'yo','ti','ella','ello','ellos','ellas','usted','ustedes','nosotros','vosotros',
            'el','tu','tú','él',
            'y','e','o','u','ni','que','si','no','pero','como','cuando','donde',
            'nada','nadie','nunca','algo','alguien','muy','ya','tan','solo',
            // 지시형용사·지시대명사
            'este','esta','esto','estos','estas',
            'ese','esa','eso','esos','esas',
            'aquel','aquella','aquello','aquellos','aquellas',
            // 소유대명사 (~의 것)
            'mio','mía','mio','mía','mios','mias','mío','míos','mías',
            'tuyo','tuya','tuyos','tuyas','suyo','suya','suyos','suyas',
            'nuestro','nuestra','nuestros','nuestras','vuestro','vuestra','vuestros','vuestras',
            // 의문사
            'qué','quién','quiénes','cuál','cuáles','cuándo','dónde','cómo','cuánto','cuánta','cuántos','cuántas',
            'quien','quienes','cual','cuales','cuanto','cuanta','cuantos','cuantas','porqué','porque',
            // 비교·정도
            'más','mas','menos','tanto','tanta','tantos','tantas','también','tambien','tampoco',
            // [냐냐 요청] 부정·부정칭 한정사 — ningún/ninguna 처럼 성수로 갈라지는 것들.
            //   지시사와 같은 이유다: 꼴만 대여섯 개씩이고 문법 노트에서 표로 익힌다.
            'ningún','ningun','ninguno','ninguna','ningunos','ningunas',
            'algún','algun','alguno','alguna','algunos','algunas',
            'cualquier','cualquiera','cualesquier','cualesquiera',
            // 수량·지칭 한정사
            'todo','toda','todos','todas','otro','otra','otros','otras','cada',
            'mucho','mucha','muchos','muchas','poco','poca','pocos','pocas',
            'varios','varias','demasiado','demasiada','demasiados','demasiadas','bastante','bastantes',
            'mismo','misma','mismos','mismas'
        ]);

        // [냐냐 요청] 이 문장에 딸린 추천.
        //   ① 문장에 나온 단어에 내가 등록해둔 관용구 중 이번에 안 쓴 것
        //      — 아는 표현인데 안 떠올린 것이라 다음에 써먹기 좋다
        //   ② 문장에는 나왔는데 단어장에 없는 낱말 — 등록하러 갈 수 있게
        //   AI 를 더 부르지 않는다. 교정본과 내 단어장만으로 만든다.
        let aiLastSuggest = { idioms: [], newWords: [] };

        // [냐냐 지적] 서수(primero·tercera)를 단어장에 등록하라고 권했다. 서수·지시사·숫자·요일·월은
        //   문법 노트의 표로 익히는 것이지 낱말 카드로 외울 것이 아니다.
        //   내 문법 노트의 표에 그 낱말이 있으면 추천에서 뺀다 — 목록을 손으로 관리할 필요가 없다.
        // ⚠️ [나중에 지울 것] 이 목록은 '부정과거를 활용표에 채운 동사가 하나도 없어서' 둔 임시방편이다.
        //   동사에 부정과거를 채우면 findVocabWordByForm 이 그 꼴을 알아보므로 여기 안 와도 걸린다.
        //   지우는 조건: 자주 쓰는 불규칙 동사(tener·hacer·decir·poder·poner·saber·querer·venir·traer·
        //   estar·andar·conducir)에 부정과거가 다 채워졌을 때. 그때 이 정규식을 지우고 추천을 한 번 재보면 된다.
        //   ⚠️ 단어장에 없는 동사의 과거형은 그래도 샌다 — 완전히 지울지, 안전망으로 남길지는 그때 판단.
        const STRONG_PRET_RE = /^(estuv|tuv|anduv|hub|pud|pus|sup|quis|vin|hic|hiz|dij|traj|[a-z]*duj)(e|iste|o|imos|isteis|ieron|eron)$/;
        const STRONG_PRET_EXCEPT = new Set(['traje', 'vino']);
        function looksConjugatedWord(k) {
            const t = String(k || '').toLowerCase();
            if (/(ando|iendo|yendo|aron|ieron|aste|iste|amos|emos|imos|é|ó|í)$/.test(t)) return true;
            return !STRONG_PRET_EXCEPT.has(t) && STRONG_PRET_RE.test(t);
        }
        function inGrammarNoteTable(raw) {
            if (typeof detectNoteCellsInText !== 'function' || typeof aiScoringNoteList !== 'function') return false;
            return detectNoteCellsInText(String(raw || ''), aiScoringNoteList()).size > 0;
        }

        function buildAiSuggestions(feedback) {
            const out = { idioms: [], newWords: [] };
            const bareTok = (x) => String(x || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
            // [냐냐 요청] '이 문장에 쓸 수 있었던 내 관용구' 는 없앴다 (2026-09-02).
            //   문장에 든 낱말 하나만 겹쳐도 그 낱말에 달린 표현이 전부 딸려나왔다.

            // [냐냐 지적] 추천은 '사전형' 으로만 낸다 (2026-09-03).
            //   예전엔 문장에 나온 꼴 그대로 냈다 — decoraron 을 추천해서, 이미 등록해 둔
            //   decorar 를 또 등록하라고 했다. 채점 목록(wordsOk/Bad/Form)은 사전형이라 그 걱정이 없다.
            const norm = (t) => String(t || '').toLowerCase().trim().normalize('NFC')
                .replace(/\[[^\]]*\]/g, ' ')
                .replace(/^(el\/la|los\/las|un\/una|unos\/unas|el|la|los|las|un|una|unos|unas)\s+/, '')
                .replace(/\s+/g, ' ').trim();
            // [냐냐 지적] AI 가 관사를 'un/una' 처럼 슬래시로 묶어 보내면 기능어 목록에 안 걸려서
            //   등록하라고 떴다 (el/la · los/las · unos/unas 도 같다). 조각이 전부 기능어면 거른다.
            //   글자로 쓴 숫자(dos·veinte·mil)와 아라비아 숫자(21·100·2026) 둘 다 막는다.
            //   'mil novecientos' 처럼 이어 쓴 것도 조각이 전부 숫자면 숫자로 본다.
            const isNumberKey = (k) => {
                if (/^[\d.,:/\s]+$/.test(k)) return true;
                const parts = String(k).split(/\s+/).filter(Boolean);
                return parts.length > 0 && parts.every(x => AI_NUMBER_WORDS.has(bareTok(x)) || x === 'y');
            };
            const isFunctionKey = (k) => {
                if (typeof AI_FUNCTION_WORDS === 'undefined') return false;
                if (AI_FUNCTION_WORDS.has(k)) return true;
                if (k.indexOf('/') < 0) return false;
                const parts = k.split('/').map(x => x.trim()).filter(Boolean);
                return parts.length > 1 && parts.every(x => AI_FUNCTION_WORDS.has(x));
            };
            // 단수/복수·성 변형까지 '이미 있음' 으로 친다 (medicamento ↔ los medicamentos)
            const have = new Set();
            (vocabulary || []).forEach(w => {
                const k = norm(w.word);
                if (!k) return;
                have.add(k);
                if (typeof spanishFormVariants === 'function') spanishFormVariants(k).forEach(v => have.add(v));
            });
            // 뜻은 낱말 분석에서 어간이 겹치는 것을 빌린다 (decorar ← decoraron '꾸며주셨다')
            const meanOf = (dict) => {
                const d = norm(dict);
                const head = d.slice(0, Math.min(4, d.length));
                const hit = (feedback && Array.isArray(feedback.breakdown) ? feedback.breakdown : [])
                    .find(b => head && norm(b && b.word).startsWith(head));
                return hit ? String(hit.mean || '').trim() : '';
            };

            // ============================================================
            // [냐냐 지적] 재귀동사를 썼는데 비재귀 원형이 추천에 떴다 (2026-09-14).
            //   'Me lavo las manos' 를 쓰면 AI 가 사전형을 'lavarse' 로 줄 때도 'lavar' 로 줄 때도 있다.
            //   'lavar' 로 오면 단어장에 없으니(냐냐님은 lavarse 만 등록해 두셨다) 새 낱말로 권하게 된다.
            //   프롬프트에도 못박았지만, AI 말만 믿지 않고 여기서 한 번 더 막는다.
            //   ⚠️ 짝을 통째로 막지는 않는다 — 냐냐님은 levantar/levantarse·sentar/sentarse 처럼
            //      둘 다 따로 등록해 두신 짝이 있다. 앞으로 비재귀형을 새로 배우실 때 추천이 막히면 안 된다.
            //      그래서 '이 문장이 그 동사를 재귀로 썼을 때' 만 비재귀형 추천을 접는다.
            // ============================================================
            //   ⚠️ 활용표 역추적만으로는 안 된다 — lavarse 는 등록돼 있는데 1인칭 칸('me lavo')이
            //      비어 있어서 못 찾는다. 그래서 어간과 재귀대명사의 자리로 본다.
            const REFL_PRON = new Set(['me', 'te', 'se', 'nos', 'os']);
            const reflexiveUsedHere = (inf) => {
                if (typeof vocabulary === 'undefined') return false;
                if (!/[aei]r$/i.test(inf)) return false;                     // 원형이 아니면 볼 것 없다
                const refl = vocabulary.find(v => norm(v.word) === norm(inf + 'se'));
                if (!refl) return false;                                     // 재귀형이 단어장에 없으면 그대로 권한다
                const stem = norm(inf).slice(0, -2);                         // lavar → lav
                const raws = String((feedback && feedback.originalMarked) || '')
                    .replace(/<[^>]*>/g, ' ').split(/[^\p{L}\p{N}]+/u).filter(Boolean);
                const ts = raws.map(norm);
                //   ① 재귀형의 활용표로 역추적 — 어간이 바뀌는 동사(acostar → acuesto)는 이쪽만 잡는다.
                //   ⚠️ 재귀대명사가 실제로 붙어 있을 때만 본다. findVocabWordByForm 은 대명사를 떼고도
                //      맞춰줘서, 비재귀로 쓴 'Lavo la ropa' 의 'Lavo' 까지 lavarse 로 돌려준다.
                //      그대로 두면 진짜 새 낱말인 lavar 를 영영 안 권하게 된다.
                if (typeof findVocabWordByForm === 'function') {
                    for (let i = 0; i < raws.length; i++) {
                        const cur = ts[i] || '';
                        //   붙여 쓴 꼴 — 'lavarme' · 'lavandose'
                        if (cur.length > 4 && /(?:me|te|se|nos|os)$/.test(cur)) {
                            const a = findVocabWordByForm(raws[i]);
                            if (a && a.id === refl.id) return true;
                        }
                        //   떨어뜨려 쓴 꼴 — 'me lavo'
                        if (i + 1 < raws.length && REFL_PRON.has(cur)) {
                            const b = findVocabWordByForm(raws[i] + ' ' + raws[i + 1]);
                            if (b && b.id === refl.id) return true;
                        }
                    }
                }
                //   ② 어간 + 재귀대명사의 자리 — 활용표에 칸이 비어 있는 동사(lavarse 의 1인칭)는 이쪽이 잡는다
                if (stem.length < 3) return false;
                for (let i = 0; i < ts.length; i++) {
                    const t = ts[i];
                    if (!t || !t.startsWith(stem)) continue;
                    //   앞에 재귀대명사가 떨어져 있는 꼴 — 'me lavo' · 'me las lavo'
                    for (let j = Math.max(0, i - 2); j < i; j++) if (REFL_PRON.has(ts[j])) return true;
                    //   뒤에 붙여 쓴 꼴 — 'lavarme' · 'lavandose'
                    if (t.length > stem.length + 2 && /(?:me|te|se|nos|os)$/.test(t)) return true;
                }
                return false;
            };

            // ============================================================
            // [냐냐 지적] AI 가 대신 골라 넣어준 낱말이 아무 데도 안 나왔다 (2026-09-21).
            //   냐냐님 말씀 — "내가 tomar 을 썼는데 첨삭이 '이럴 땐 beber 를 써야 한다' 고 고치잖아.
            //   그럼 beber 는 어디에도 점수를 안 주더라고."
            //   왜: AI 가 넣은 낱말은 wordsAdded 로 오는데, 추천을 만들 때 그 칸을 안 봤다.
            //     · 단어장에 **있으면** ④(알면서 못 꺼낸 것)가 −2 를 준다 — 그건 잘 돌고 있다.
            //     · 단어장에 **없으면** 갈 데가 없었다. 고친 문장 훑기는 활용형(bebes)을 거르므로
            //       거기서도 안 잡힌다. wordsAdded 는 사전형(beber)으로 오니 여기서 받으면 된다.
            //   ⚠️ 거르는 규칙은 그대로다 — 이미 등록된 것 · 기능어 · 숫자 · 이름 · 문법 노트 낱말 ·
            //      활용형은 아래에서 똑같이 빠진다. 칸 하나를 더 볼 뿐이다.
            // ============================================================
            //   ⚠️ flattenScoredList 는 칸 이름을 정해진 자리로만 받는다 — wordsAdded 는 따로 불러 붙인다
            const list = flattenScoredList(feedback, 'wordsOk', 'wordsBad', 'usedWords', 'word', 'spelling', 'wordsForm')
                .concat(flattenScoredList(feedback, 'wordsAdded'));
            const seen = new Set();
            list.forEach(item => {
                const raw = String((item && item.name) || '').trim();
                const key = norm(raw);
                if (!key || key.length < 2 || seen.has(key)) return;
                //   [냐냐 요청] 품사가 다르면 '있는 낱말' 로 치지 않는다 (2026-09-22) —
                //   단어장엔 형용사 trabajador 만 있고 명사로 쓰셨으면, 명사 쪽을 새로 권한다.
                const matched = (typeof findVocabWordByForm === 'function') ? findVocabWordByForm(raw) : null;
                const posDiff = aiPosConflict(matched, item.pos);
                if (!posDiff) {
                    if (have.has(key)) return;                                 // 이미 단어장에 있음
                    if (matched) return;
                }
                if (isFunctionKey(key) || isNumberKey(key)) return;
                if (AI_PROPER_POS.has(item.pos)) return;                       // [냐냐 지적] 이름은 등록할 낱말이 아니다
                //   [냐냐 지적] 이름을 'noun' 으로 보내오면 위 검사를 빠져나간다 (Carina·Youtube).
                //   사전형은 소문자다 — 대문자로 시작해 오면 고유명사로 본다 (2026-09-21)
                if (/^[A-ZÀ-Ü]/.test(raw)) return;
                if (IRREGULAR_AUX_FORMS.has(bareTok(key))) return;             // ser·ir·estar·haber 의 활용형
                if (inGrammarNoteTable(raw)) return;                           // [냐냐 지적] 문법 노트로 익히는 것
                if (looksConjugatedWord(key)) return;                          // 활용형 (불규칙 과거형 포함)
                if (reflexiveUsedHere(key)) return;                            // 재귀로 쓴 동사의 비재귀 원형
                seen.add(key);
                out.newWords.push({ word: raw, mean: meanOf(raw) });
            });
            // [냐냐 요청] 내가 몰라서 한글로 적은 자리를 AI 가 스페인어로 채워줬으면 그 낱말도 추천한다
            //   (내 문장엔 없고 고친 문장에만 있는 낱말). 위 목록은 '내가 쓴 낱말' 이라 여기 안 잡힌다.
            //   ⚠️ 동사 활용형은 뺀다 — 사전형이 아닌 꼴 그대로 등록하게 되면 안 된다 (decoraron 사고).
            const toks = (html) => String(html || '').replace(/<[^>]*>/g, ' ')
                .split(/[^\p{L}\p{N}]+/u).filter(Boolean);
            const mineSet = new Set(toks(feedback && feedback.originalMarked).map(norm));
            //   [냐냐 지적] 불규칙 과거형이 추천에 떴다 (tuvo·hizo·dijo·puso·supo…).
            //   이것들은 -ó 로 안 끝나서 어미 규칙에 안 걸리고, 부정과거를 활용표에 채운 동사가
            //   하나도 없어서 역추적도 못 한다. 어간이 정해진 닫힌 무리라 글자로 막는다.
            //   ⚠️ traje(정장)·vino(와인)는 진짜 명사이기도 해서 통과시킨다.
            const looksConjugated = (k) => looksConjugatedWord(k);
            //   [냐냐 지적] 이름(Nancy)은 등록할 낱말이 아니다. 여기는 품사를 모르니 대문자로 가른다 —
            //   스페인어는 요일·달·국적도 소문자라, 문장 첫 자리가 아닌 대문자는 거의 고유명사다.
            toks(feedback && feedback.correctedText).forEach((raw, i) => {
                const key = norm(raw);
                if (i > 0 && /^[A-ZÁÉÍÓÚÑÜ]/.test(raw)) return;
                if (!key || key.length < 3 || seen.has(key) || mineSet.has(key)) return;
                if (have.has(key)) return;
                if (isFunctionKey(key) || isNumberKey(key)) return;
                if (typeof findVocabWordByForm === 'function' && findVocabWordByForm(raw)) return;
                if (looksConjugated(key)) return;
                //   [냐냐 지적] 'fue' 를 등록하라고 권했다 — ser 의 부정과거가 활용표에 없어서
                //   역추적이 못 찾고, 어미 규칙에도 안 걸린다. 네 보조동사는 글자로 막는다.
                if (IRREGULAR_AUX_FORMS.has(bareTok(key))) return;
                if (inGrammarNoteTable(raw)) return;
                if (reflexiveUsedHere(key)) return;                            // 재귀로 쓴 동사의 비재귀 원형
                //   [냐냐 지적] 위에서 사전형으로 이미 받은 낱말의 활용형이 또 올라온다 (2026-09-21).
                //   'ronronear' 를 받아놓고 문장의 'ronronea' 까지 권하면 둘이 따로 등록된다.
                //   앞 여섯 글자가 같으면 같은 낱말로 보고 넘긴다 (사전형이 먼저 들어와 있다).
                if (key.length >= 6 && out.newWords.some(x => norm(x.word).slice(0, 6) === key.slice(0, 6))) return;
                seen.add(key);
                out.newWords.push({ word: raw, mean: meanOf(raw) });
            });

            out.newWords = out.newWords.slice(0, 5);
            return out;
        }

        // [냐냐 요청] 추천 낱말을 0점으로 자동 등록하던 것은 걷어냈다 (2026-09-22) —
        //   냐냐님이 원하신 건 '등록' 이 아니었다. 칩을 눌러 직접 등록하는 길만 남긴다.
        //   ⚠️ 다시 넣자는 말씀이 없는 한 되살리지 않는다 (director → directora 같은 성 변형까지 들어왔다).

        // [냐냐 요청] 첨삭 카드에서 등록한 단어는 그 카드 점수 목록에 바로 넣는다 (2026-11-03).
        //   추천 칩으로 등록했든 '단어장에 등록' 으로 따로 쳤든. 점수는 내 문장·고친 문장을 견줘 가른다 —
        //   단어 훑기와 같은 잣대: 내 문장에 있고 고친 문장에도 남음 +2 / 내 문장에 있었는데 바뀜 0 /
        //   내 문장에 없음(철자가 틀렸거나 선생님이 넣은 낱말, 따로 친 낱말) −2.
        //   점수는 다른 줄처럼 ↺ 로 바꾼다 (+2 → 0 → −2). 다른 첨삭으로 넘어간 뒤에 저장하면 넣지 않는다.
        function openAiCardWordRegister(word) {
            openQuickWordRegister(word);
            _wordFormFromAiCard = _lastAiNoteKey || null;
        }
        //   글에 이 단어가 (성·수 변형·활용형까지) 나오나. 활용표가 비어 있으면 동사 꼴을 못 찾는다 — 그땐 ↺ 로.
        function aiTextHasWord(html, w) {
            const lc = (s) => String(s || '').toLowerCase().normalize('NFC');
            const toks = aiStripTags(html || '').split(/[^\p{L}\p{N}]+/u).filter(Boolean).map(lc);
            if (!toks.length) return false;
            const key = lc(w.word).replace(/\[[^\]]*\]/g, ' ')
                .replace(/^(el\/la|los\/las|un\/una|unos\/unas|el|la|los|las|un|una|unos|unas)\s+/, '')
                .replace(/\s+/g, ' ').trim();
            if (!key) return false;
            if (key.indexOf(' ') >= 0) return (' ' + toks.join(' ') + ' ').indexOf(' ' + key + ' ') >= 0;
            const vars = (key.length >= 4) ? spanishFormVariants(key) : [key];
            return toks.some((t, i) => vars.indexOf(t) >= 0
                || findVocabWordByForm(t, [w]) === w
                || (i > 0 && findVocabWordByForm(toks[i - 1] + ' ' + t, [w]) === w));   // 'me lavo' 처럼 재귀대명사가 앞에 따로
        }
        function registeredWordDelta(w) {
            const fb = aiLastFeedbackForAdd;
            if (!fb) return WORD_SPELL_BAD;
            if (!aiTextHasWord(fb.originalMarked || fb.userText, w)) return WORD_SPELL_BAD;
            return aiTextHasWord(fb.correctedText, w) ? WORD_SPELL_OK : 0;
        }
        function addRegisteredWordToAiCard(w, noteKey) {
            if (!w || !noteKey || noteKey !== _lastAiNoteKey) return;
            if ((aiLastEsKoWords || []).some(e => e.word.id === w.id)) return;
            const prev = snapshotWordScoreState(w);
            const gradeBefore = (typeof getWordGrade === 'function') ? getWordGrade(w) : null;
            const delta = registeredWordDelta(w);
            if (delta) addWordScore(w, delta, { correct: delta > 0, subjective: delta > 0 });
            pushWordEntry({ word: w, ok: delta > 0, noScore: delta === 0, delta, baseDelta: WORD_SPELL_OK,
                prev, gradeBefore, groupDelta: delta, state: 'normal', undone: false, manual: true, registered: true });
            if (typeof saveToStorage === 'function') saveToStorage();
        }

        function aiSuggestHtml() {
            const s = aiLastSuggest || { idioms: [], newWords: [] };
            //   [냐냐 요청] 추천이 못 잡은 낱말도 여기서 바로 등록하게 '직접 추가' 버튼 (2026-10-29).
            //   추천이 하나도 없어도 줄은 남긴다 — 그때가 오히려 이 버튼이 필요한 때다.
            const addBtn = `<button type="button" onclick="openAiCardWordRegister('')" title="단어 등록 창 열기" class="shrink-0 px-2 py-0.5 rounded-lg bg-white border border-emerald-200 hover:bg-emerald-50 text-emerald-600 text-[10px] font-bold transition-colors"><i class="fa-solid fa-plus mr-0.5"></i> 단어장에 등록</button>`;
            if (!s.newWords.length) {
                return `<div class="mt-3 pt-3 border-t border-slate-200 flex items-center justify-between gap-2">
                    <p class="text-[11px] font-bold text-slate-400">추천할 새 낱말은 없어요</p>${addBtn}
                </div>`;
            }
            // [냐냐 요청] 등록하고 나면 체크 표시 (2026-09-07). 목록은 채점할 때 정해둔 그대로 두고,
            //   '지금 단어장에 있나' 만 그릴 때마다 다시 본다 — 따로 기억해 둘 게 없다.
            //   (단어를 저장하면 saveWord 가 이 카드를 다시 그린다)
            const chip = (x) => {
                const hit = (typeof findVocabWordByForm === 'function') ? findVocabWordByForm(x.word) : null;
                if (hit) {
                    return `<button type="button" onclick="openWordView('${escapeAttr(hit.id)}')" title="등록했어요 — 눌러서 열어보기" class="inline-flex items-center gap-1 border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-400 rounded-lg px-2 py-0.5 text-[11px] font-semibold transition-colors">
                        <i class="fa-solid fa-check text-[9px] text-emerald-500"></i><b class="line-through">${escapeHtml(x.word)}</b>
                        <span class="text-[10px] text-slate-300">${escapeHtml(x.mean)}</span>
                    </button>`;
                }
                return `<button type="button" onclick="openAiCardWordRegister(this.dataset.w)" data-w="${escapeAttr(x.word)}" title="눌러서 등록하기" class="inline-flex items-center gap-1 border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 rounded-lg px-2 py-0.5 text-[11px] font-semibold transition-colors">
                    <i class="fa-solid fa-plus text-[9px]"></i><b>${escapeHtml(x.word)}</b>
                    <span class="text-[10px] text-slate-400">${escapeHtml(x.mean)}</span>
                </button>`;
            };
            const left = s.newWords.filter(x => !(typeof findVocabWordByForm === 'function' && findVocabWordByForm(x.word))).length;
            const wordPart = `
                <div>
                    <div class="flex items-center justify-between gap-2 mb-1">
                        <p class="text-[11px] font-bold text-slate-500">${left ? '➕ 아직 단어장에 없어요' : '✅ 추천한 낱말을 다 등록했어요'}</p>${addBtn}
                    </div>
                    <div class="flex flex-wrap gap-1.5">${s.newWords.map(chip).join('')}</div>
                </div>`;
            return `<div class="mt-3 pt-3 border-t border-slate-200">${wordPart}</div>`;
        }

        // [냐냐 지적] '이 문장이 쓴 관용구' 는 뺐다 (2026-09-02).
        //   내 관용구 목록을 문장에 대조해 짚어줬는데, 자리표시자를 뗀 표현이 낱말 하나로 줄어드는 게 문제였다 —
        //   "llevar [시간] + [현재분사]" 가 'llevar' 가 되니, llevo 를 쓴 문장마다 "이 표현을 썼어요" 가 떴다.
        //   현재분사를 쓰지도 않았는데 말이다. 제대로 못 짚을 바에는 없는 게 낫다는 판단.
        //   관용구가 곡선에 드는 길은 단어 빈칸의 관용구 칸·퀴즈·관용구 복습으로 남는다.
        //   ('아직 단어장에 없어요' 추천은 그대로 둔다 — 그건 낱말 단위라 헛짚지 않는다)

        // ============================================================
        // [냐냐 요청] 첨삭에서 관용구를 다시 채점한다 — 이번엔 **판정을 AI 가** 한다 (2026-09-28).
        //   9/2 에 뺀 까닭은 코드가 낱말만 대조해서였다 (llevar [시간] + [현재분사] → 'llevar').
        //   그건 원리상 안 되는 길이라 되살리지 않는다. 대신 둘로 나눈다:
        //     ① 코드는 **후보만** 넓게 고른다 — 고정 낱말(기능어 빼고)의 사전형이 내 문장에 다 있는 표현.
        //        헐거워도 된다. 지난 첨삭 192문장으로 재보니 문장당 보통 8개, 많아야 28개였다.
        //     ② 첨삭 AI 에게 후보를 번호(I1·I2…)로 넘기고, 자리표시자까지 채웠는지 보고
        //        idiomsOk(제대로 씀) / idiomsBad(쓰려다 틀림) 으로 번호만 돌려받는다.
        //   점수·곡선·되돌리기는 단어와 **똑같이** 짠다 (냐냐님: "점수 되돌리는 로직 싹 다 똑같이"):
        //     제대로 씀 +2 · 마스터 자격 / 틀림 −2 · 곡선 한 칸 뒤 / ↺ 로 +2 → 0 → −2 / 전부 0점 / 더하기.
        //   ⚠️ 단어 채점은 건드리지 않는다 — 같은 AI 호출에 칸 두 개가 더 붙을 뿐이다.
        // ============================================================
        const AI_IDIOM_CAND_MAX = 30;
        //   후보를 고를 때 안 보는 낱말 — 이것만 겹치는 건 '같은 표현' 의 증거가 못 된다
        const AI_IDIOM_SKIP = new Set(['a', 'de', 'en', 'el', 'la', 'los', 'las', 'un', 'una', 'unos', 'unas', 'que', 'y', 'o',
            'con', 'por', 'para', 'se', 'me', 'te', 'lo', 'le', 'les', 'nos', 'os', 'al', 'del', 'no', 'mi', 'mis', 'tu', 'tus', 'su', 'sus']);
        let aiIdiomIndexCache = null;   // { sig, list: [{ w, it, content: [사전형…] }] }
        let aiIdiomCands = [];          // 이번 첨삭에 넘긴 후보 — 번호가 곧 자리 (I1 = [0])
        let aiLastEsKoIdioms = [];      // [{ w, it, key, ok, delta, baseDelta, groupDelta, prev, gradeBefore }]

        const aiIdiomNorm = (s) => normalizeSpanishAnswer(String(s || ''), false);
        //   재귀형은 '-se' 를 떼고 견준다 (me lavo → lavar / lavarse 어느 쪽으로 돌아와도 같게)
        //   문장부호(¿ ? ¡ ! .)는 떼고 견준다 — '¿De quién es [사물]?' 와 'De quién es [사물]' 는 같은 표현이다.
        //   자리표시자 [ ] ( ) 는 남긴다 (그게 표현을 가른다)
        const aiIdiomRawKey = (s) => String(s || '').toLowerCase().normalize('NFC')
            .replace(/[¿?¡!.,;:]/g, ' ').replace(/\s+/g, ' ').trim();
        const aiIdiomUnSe = (t) => String(t || '').replace(/(ar|er|ir|ír)se$/, '$1');
        //   ⚠️ 사전형 찾기(findVocabWordByForm)는 **내 문장 쪽에만** 쓴다. 관용구는 이미 사전형으로
        //      적혀 있어서 필요 없고, 관용구 1386개에 다 돌리면 첫 첨삭이 10초 멎었다 (재봤다: 9.8초).
        const aiIdiomLemma = (t) => {
            const v = (typeof findVocabWordByForm === 'function') ? findVocabWordByForm(t) : null;
            return aiIdiomUnSe(v ? aiIdiomNorm(v.word) : t);
        };
        function aiIdiomIndex() {
            let total = 0;
            (vocabulary || []).forEach(w => { total += wordIdiomList(w).length; });
            const sig = (vocabulary || []).length + ':' + total;
            if (aiIdiomIndexCache && aiIdiomIndexCache.sig === sig) return aiIdiomIndexCache.list;
            const list = [];
            (vocabulary || []).forEach(w => wordIdiomList(w).forEach(it => {
                const fixed = aiIdiomNorm(String(it.idiom).replace(RE_PLACEHOLDER, ' ')).split(' ').filter(Boolean);
                const content = Array.from(new Set(fixed.filter(t => !AI_IDIOM_SKIP.has(t)).map(aiIdiomUnSe)));
                if (content.length) list.push({ w, it, content });
            }));
            aiIdiomIndexCache = { sig, list };
            return list;
        }
        //   프롬프트에 붙일 후보 목록. 부르는 순간 aiIdiomCands 를 이번 첨삭 것으로 바꿔 끼운다.
        // ============================================================
        // [냐냐 지적] '¿De quién es el bolígrafo que está en el escritorio?' 에서 estar en [장소] 를 놓쳤다 (2026-09-28).
        //   첨삭 본 질문에 후보를 끼워 물었더니 네 번에 두 번은 하나만 짚고 멈췄다 — 문법 노트·단어 규칙이
        //   다 들어간 긴 질문이라 관용구 판단이 밀린다. 관용구만 짧게 따로 물으니 네 번 다 둘 다 잡았고
        //   헛짚기도 없었다 (재봤다). 그래서 판정은 **따로 묻고**, 첨삭과 **동시에** 보낸다 — 기다림이 거의 안 는다.
        //   첨삭 질문을 만들 때 이 함수를 부르면 후보를 고르고 판정 요청을 띄운다. 질문에 붙일 글은 없다('').
        // ============================================================
        const AI_IDIOM_JUDGE_TIMEOUT_MS = 25000;
        let aiIdiomJudge = null;      // { cands, state: 'pending'|'done'|'failed', verdicts: [{ c, v }], promise }
        function aiIdiomJudgeStart(userText) {
            aiIdiomCandidatesText(userText);   // 후보를 고른다 (aiIdiomCands)
            const cands = (aiIdiomCands || []).slice();
            const j = { cands, state: 'done', verdicts: [] };
            aiIdiomJudge = j;
            if (!cands.length || typeof callGemini !== 'function') return '';
            j.state = 'pending';
            const lines = cands.map((x, i) =>
                `I${i + 1} :: ${x.it.idiom}${x.it.idiomMeaning ? ` = ${String(x.it.idiomMeaning).replace(/\s+/g, ' ').slice(0, 60)}` : ''}`);
            const prompt = `Student's Spanish sentence: "${String(userText || '').replace(/"/g, "'")}"

            MY SET EXPRESSIONS (id :: expression = meaning; [ ] or ( ) marks a slot to fill):
            ${lines.join('\n            ')}

            For EVERY id above, in order, decide whether the student's sentence really uses that WHOLE expression:
            every fixed word present in that order (verbs may be conjugated, nouns/adjectives may agree), and every slot filled by something that fits its label ("[현재분사]" needs a real gerund -ando/-iendo, "[동사원형]" an infinitive, "[장소]" a place, "[사물]" a thing, "[사람]" a person, "[시간]" a time span).
            Sharing one word with an expression is NOT using it: "Cuando salgo llevo el móvil" does not use "llevar [시간] + [현재분사]", and "es mi casa" does not use "ser [시간/날짜]".
            A sentence with a second clause (que, y, porque, cuando…) often uses two or three expressions — judge each id on its own; finding one says nothing about the others.
            Verdict per id: "ok" = used correctly, "bad" = the student clearly reached for it but got the expression's own words wrong, "no" = not used. When unsure, "no".
            HOW TO DECIDE ok vs bad — two checks, nothing else:
            (1) the FIXED words (everything outside [ ] / ( )): present, spelled right, in the right order?
            (2) each slot: holds the right KIND of thing (a verb where it says [동사], a place where it says [장소] …)?
            Both yes → "ok". Do NOT look at how well the slot filler itself is spelled or conjugated: a wrong participle, a wrong person ending, a misspelled noun INSIDE a slot is a word error that is graded elsewhere, never this expression's error.
            So these are all "ok" for "todavía no + [동사]": "todavía no he escribido el informe" (escribido→escrito), "mi hermano todavía no ha hacido la tarea" (hacido→hecho), "ellos todavía no sabe nada" (sabe→saben).
            "bad" only when check (1) fails: "todavía he no escrito", "no todavía he comido".
            Write each verdict as "I<n>=ok", "I<n>=bad" or "I<n>=no" — one per id, none skipped.`;
            const schema = { type: "OBJECT", properties: { verdicts: { type: "ARRAY", items: { type: "STRING" },
                description: "후보마다 하나씩 차례대로 — 'I1=no' · 'I2=ok' · 'I3=bad'" } }, required: ["verdicts"] };
            const ask = callGemini(prompt, 'You judge whether a Spanish sentence uses given set expressions. Return ONLY JSON.', schema, 'low');
            const timeout = new Promise((_, rej) => setTimeout(() => rej(new Error('idiom judge timeout')), AI_IDIOM_JUDGE_TIMEOUT_MS));
            j.promise = Promise.race([ask, timeout]).then(raw => {
                const arr = ((extractAndParseJson(raw) || {}).verdicts) || [];
                //   'I2=ok' 꼴이 원칙이지만 번호 없이 'ok' 만 차례대로 오기도 한다 (재봤다) — 자리로 읽는다
                arr.forEach((v, i) => {
                    const s = String(v || '');
                    const m = /^\s*i?\s*(\d+)\s*[=:]\s*(ok|bad|no)\b/i.exec(s);
                    const idx = m ? Number(m[1]) - 1 : i;
                    const verdict = (m ? m[2] : ((s.match(/\b(ok|bad|no)\b/i) || [])[1] || '')).toLowerCase();
                    if (cands[idx] && (verdict === 'ok' || verdict === 'bad')) j.verdicts.push({ c: cands[idx], v: verdict });
                });
                j.state = 'done';
            }, err => { console.warn('관용구 판정 실패', err); j.state = 'failed'; });
            return '';   // 첨삭 본 질문에는 아무것도 안 붙인다
        }

        function aiIdiomCandidatesText(userText) {
            aiIdiomCands = [];
            try {
                const toks = aiIdiomNorm(userText).split(' ').filter(Boolean);
                const have = new Set(toks.concat(toks.map(aiIdiomUnSe), toks.map(aiIdiomLemma)));
                const hit = (c) => have.has(c) || have.has(c.split(' ').pop());
                //   같은 표현이 두 단어에 달려 있으면(dar un paseo) 한쪽만 — 두 번 채점하지 않는다
                //   ⚠️ 자리표시자까지 넣은 **원래 글자**로 견준다. 정규화하면 [ ] 가 빠져서
                //      'llevar [una prenda]' 와 'llevar [시간] + [현재분사]' 가 둘 다 'llevar' 가 된다 (실제로 그랬다).
                const seenText = new Set();
                aiIdiomCands = aiIdiomIndex()
                    .filter(x => x.content.every(hit))
                    .filter(x => { const k = aiIdiomRawKey(x.it.idiom); if (seenText.has(k)) return false; seenText.add(k); return true; })
                    .sort((a, b) => b.content.length - a.content.length)   // 겹치는 낱말이 많은(좁은) 표현부터
                    .slice(0, AI_IDIOM_CAND_MAX);
                //   [냐냐 요청] 관용구 미션의 목표 관용구는 낱말이 안 맞아도 늘 후보에 넣는다 (2026-10-02).
                //   활용·성수가 바뀌어 낱말 훑기에 안 걸려도 '썼나' 를 AI 가 판단하게 — 안 썼으면 'no' 가 온다.
                const f = aiIdiomForcedCand;
                if (f) {
                    const fk = idiomKey(f.w.id, f.it.iid || f.it.idiom);
                    const same = (x) => idiomKey(x.w.id, x.it.iid || x.it.idiom) === fk;
                    if (!aiIdiomCands.some(same)) {
                        const x = aiIdiomIndex().find(same) || { w: f.w, it: f.it, content: [] };
                        aiIdiomCands = [x].concat(aiIdiomCands).slice(0, AI_IDIOM_CAND_MAX);
                    }
                }
            } catch (e) { aiIdiomCands = []; }
            if (!aiIdiomCands.length) return `\n            MY SET EXPRESSIONS: (none for this sentence) — output [] for "idiomsOk" and "idiomsBad".\n`;
            const lines = aiIdiomCands.map((x, i) =>
                `I${i + 1} :: ${x.it.idiom}${x.it.idiomMeaning ? ` = ${String(x.it.idiomMeaning).replace(/\s+/g, ' ').slice(0, 60)}` : ''}`);
            return `\n            MY SET EXPRESSIONS (candidates for "idiomsOk"/"idiomsBad" — id :: expression = meaning; [ ] marks a slot to fill):\n            ${lines.join('\n            ')}\n`;
        }

        //   되돌리기용 — 반영 '전' 모습을 통째로 떠둔다 (점수 기록 + 곡선 기록)
        const aiClone = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
        function snapshotIdiomScoreState(key) {
            return { score: aiClone((idiomScores || {})[key]), review: aiClone((idiomReview || {})[key]) };
        }
        function restoreIdiomScoreState(e) {
            const before = getIdiomGrade(e.w.id, e.it.idiom);
            s3('idiom', e.key);
            if (e.prev.score === undefined) delete idiomScores[e.key]; else idiomScores[e.key] = aiClone(e.prev.score);
            if (e.prev.review === undefined) delete idiomReview[e.key]; else idiomReview[e.key] = aiClone(e.prev.review);
            //   일지의 관용구 마스터·약점 칸도 같이 되돌린다 (점수를 붙일 때 addIdiomScore 가 적어둔 것)
            if (typeof logIdiomGradeChange === 'function') logIdiomGradeChange(before, getIdiomGrade(e.w.id, e.it.idiom), e.key);
        }
        //   점수 하나를 반영한다 — 단어의 addWordScore 와 같은 규칙.
        //   맞음: +2 · 마스터 자격. 곡선은 **오늘 차례일 때만** 한 칸 앞으로 (e.due)
        //   틀림: −2 · 곡선 한 칸 뒤 (밖이었으면 들어온다)
        // ============================================================
        // [냐냐 요청] 첨삭에서 오늘 차례인 관용구를 제대로 쓰면 그걸로 오늘 복습을 한 것으로 친다 (2026-10-02).
        //   문법은 9/15 부터 이미 이렇다(applyEsKoGrammarScores 의 dueToday). 9/23 '앞으로는 복습에서만' 은
        //   valor 가 30일을 기다려야 하는데 시험에서 8일 만에 졸업한 일 때문이었다 — '오늘 차례' 만 치면
        //   칸 간격은 날짜가 정하므로 그 일이 안 생긴다. 하루에 몇 번 써도 한 칸.
        //   관용구 미션에서 '오늘 복습 먼저' 로 낸 문제(e.missionReview)는 복습 그 자체라
        //   틀려도 오늘 몫은 끝난다 (복습에서 틀린 것과 같다). 그 밖에서 틀린 건 지금처럼 오늘 줄에 남는다.
        //   덤으로 채운 오늘 몫은 일지 복습 +1 (쓰기 복습이 하나 풀 때마다 +1 인 것과 같은 잣대).
        // ============================================================
        //   [냐냐 요청] 첨삭 결과의 관용구를 누르면 관용구 조회창으로 바로 (2026-10-12) — 예전엔 주인 단어 창을 열어 관용구를 찾아봐야 했다.
        //   조회창은 주인 단어 밑에서 찾으므로, 같이 걸린 단어(alsoUnder)로 들어온 것이면 주인을 찾아 연다. 번호가 없는 옛 관용구는 단어 창으로.
        function openIdiomFromAi(wid, iid) {
            if (!iid || typeof openIdiomView !== 'function') { openWordView(wid); return; }
            const hasIt = (w) => w && Array.isArray(w.idioms) && w.idioms.some(x => x && x.iid === iid);
            const w0 = (vocabulary || []).find(v => v.id === wid);
            const owner = hasIt(w0) ? w0 : (vocabulary || []).find(hasIt);
            if (owner) openIdiomView(owner.id, iid); else openWordView(wid);
        }
        // ============================================================
        // [냐냐 요청] 결과 카드에도 졸업 · 졸업 실패를 그 줄 옆에 단다 (2026-10-15) — 🔁 오늘 복습 칩처럼.
        //   토스트('망각곡선 졸업! 🎓' · '졸업에 실패했어요 😢')는 결과가 뜨는 순간 같이 지나가서 놓친다.
        //   반영 전(prev) 칸과 지금 칸을 견준다. ↺ 로 점수를 바꾸면 칸도 따라 바뀌므로 그릴 때마다 잰다.
        //   졸업 = 곡선 안에서 마지막 칸을 넘음 · 졸업 실패 = 30일 칸(마지막 칸)에서 미끄러짐 (showGraduationFail 과 같은 잣대).
        //   약점이라 30일 칸에 머문 것은 둘 다 아니다.
        // ============================================================
        function aiCurveShift(before, after) {   // { inCurve, stage } 둘 → 'grad' | 'fail' | ''
            if (typeof REVIEW_INTERVALS === 'undefined' || !before || !before.inCurve || !after || !after.inCurve) return '';
            const L = REVIEW_INTERVALS.length, b = before.stage || 0, a = after.stage || 0;
            if (b < L && a >= L) return 'grad';
            if (b === L - 1 && a < L - 1) return 'fail';
            return '';
        }
        function aiCurveChip(kind, small) {
            if (!kind) return '';
            const size = small ? 'text-[9px] px-1.5' : 'text-[10px] px-2';
            const back = (typeof REVIEW_INTERVALS !== 'undefined') ? REVIEW_INTERVALS[REVIEW_INTERVALS.length - 2] : 14;
            return kind === 'grad'
                ? `<span title="이번 첨삭으로 망각곡선을 졸업했어요" class="shrink-0 ${size} font-black text-emerald-700 bg-emerald-100 rounded-full py-0.5">🎓 졸업</span>`
                : `<span title="30일 칸에서 미끄러져 ${back}일 칸으로 내려갔어요" class="shrink-0 ${size} font-black text-rose-600 bg-rose-100 rounded-full py-0.5">😢 졸업 실패</span>`;
        }
        function aiWordCurveShift(e) {
            const p = e && e.prev, w = e && e.word;
            if (!p || !w || typeof w !== 'object') return '';
            return aiCurveShift({ inCurve: !!p.lastWrongDate, stage: p.reviewStage }, { inCurve: !!w.lastWrongDate, stage: w.reviewStage });
        }
        function aiIdiomCurveShift(e) {
            const p = e && e.prev && e.prev.review, now = e && (idiomReview || {})[e.key];
            return aiCurveShift(p && { inCurve: !!p.lastWrongDate, stage: p.stage }, now && { inCurve: !!now.lastWrongDate, stage: now.stage });
        }
        function aiGrammarCurveShift(g) {
            const p = g && g.prev && g.prev.review;
            const now = g && g.note && (typeof grammarReview !== 'undefined') ? grammarReview[g.note.id] : null;
            return aiCurveShift(p && { inCurve: !!p.lastWrongDate, stage: p.stage }, now && { inCurve: !!now.lastWrongDate, stage: now.stage });
        }
        function aiIdiomAlsoReviewed(e) {
            //   [냐냐 요청] 틀려도 오늘 차례였으면 복습 실패로 친다 (2026-10-20, 단어·문법과 같은 잣대)
            return !!e && e.delta !== 0 && (e.due || e.missionReview);
        }
        function applyIdiomDelta(e, delta) {
            if (delta) {
                const ok = delta > 0;
                addIdiomScore(e.w.id, e.it.idiom, delta, { correct: ok, subjective: ok });
                if (ok) {
                    if (e.due && typeof idiomReviewAdvance === 'function') idiomReviewAdvance(e.w.id, e.it.idiom);
                } else if (typeof idiomReviewDemote === 'function') {
                    idiomReviewDemote(e.w.id, e.it.idiom, !!e.missionReview || !!e.due);   // 오늘 차례면 복습 실패 — 오늘 몫 끝
                }
            }
            syncAiBonusReview(e, aiIdiomAlsoReviewed(e));
        }
        //   덤으로 채운 오늘 몫을 일지 복습 칸에 맞춘다 — 점수를 0 으로 돌리면 도로 뺀다
        //   [냐냐 지적] 숫자만 올리고 무엇이었는지는 안 적어서, 일지에서 복습 칸을 눌러도 첨삭으로 한 복습이 목록에 없었다 (2026-10-12).
        //   쓰기 복습처럼 번호도 적는다 — 단어 id · 관용구 '단어id::번호' · 문법 노트 id (diaryRowHtml 이 셋 다 읽는다).
        //   ↺ 로 무를 때는 이 줄이 적어 넣은 번호만 뺀다 (쓰기 복습에서 따로 들어간 같은 번호는 두고).
        function aiBonusReviewId(e) {
            if (e.note && e.note.id) return e.note.id;
            if (e.w && e.it && typeof idiomKey === 'function') return idiomKey(e.w.id, e.it.iid || e.it.idiom);
            if (e.word) return (typeof e.word === 'object') ? e.word.id : e.word;
            return null;
        }
        function syncAiBonusReview(e, want) {
            const now = want ? 1 : 0;
            const had = e.reviewLogged || 0;
            const d0 = (typeof nyanyaDiary !== 'undefined') ? nyanyaDiary[getLocalDateString()] : null;
            const id = aiBonusReviewId(e);
            if (now > had && typeof logAction === 'function') {
                const already = !!(id && d0 && Array.isArray(d0.reviewIds) && d0.reviewIds.indexOf(id) >= 0);
                logAction('review', null, id);
                e.reviewIdAdded = !!id && !already;
            }
            if (now < had && typeof nyanyaDiary !== 'undefined') {
                const d = nyanyaDiary[getLocalDateString()];
                s3('diary');
                if (d) {
                    d.reviewCount = Math.max(0, (d.reviewCount || 0) - 1);
                    if (e.reviewIdAdded && id && Array.isArray(d.reviewIds)) {
                        const i = d.reviewIds.indexOf(id);
                        if (i >= 0) d.reviewIds.splice(i, 1);
                        if (!d.reviewIds.length) delete d.reviewIds;
                    }
                }
                e.reviewIdAdded = false;
            }
            e.reviewLogged = now;
        }

        // ============================================================
        // [냐냐 지적] 관용구도 단어와 같은 잣대로 코드가 한 번 더 본다 (2026-10-02).
        //   'Esto fue rompido, ¿por eso tienes uno adhesivo instántaneo?' 에서
        //   adhesivo instantáneo 는 철자를 틀렸는데(instántaneo) +2·오늘 복습이 붙었고,
        //   por eso 는 por casualidad 로 고쳐졌는데도 +2 였다. 관용구 판정은 '표현을 썼나' 만 묻기 때문이다.
        //   단어 규칙과 똑같이: 고친 문장에서 없어졌으면 0 (고쳐짐) · 남았는데 내 꼴이 틀렸으면 −2 (철자).
        //   - '고친 문장에 살아남았나' — 표현의 내용어(사전형)가 고친 문장에 다 있나 (활용형은 사전형으로 돌려 견준다)
        //   - '내 꼴이 틀렸나' — 내 문장에서 지운 줄(line-through)에 표현의 낱말이 들었거나,
        //     같은 낱말인데 악센트까지 견주면 고친 문장과 글자가 다를 때
        //   'bad' 는 그대로 둔다 (AI 가 이미 틀렸다고 본 것).
        // ============================================================
        function aiIdiomGuardVerdicts(j, feedback) {
            if (!j || !Array.isArray(j.verdicts) || !feedback) return;
            const fixedHtml = String(feedback.correctedText || '');
            const mineHtml = String(feedback.originalMarked || feedback.userText || '');
            if (!fixedHtml.trim()) return;
            const toks = (html) => String(html || '').replace(/<[^>]*>/g, ' ').split(/[^\p{L}\p{N}]+/u).filter(Boolean);
            const fixedRaw = toks(fixedHtml).map(t => t.toLowerCase().normalize('NFC'));
            const mineRaw = toks(mineHtml).map(t => t.toLowerCase().normalize('NFC'));
            //   고친 문장의 낱말 — 그대로 · 사전형 둘 다 (llegué → llegar)
            const fixedKeys = new Set();
            fixedRaw.forEach(t => { const n = aiIdiomUnSe(aiIdiomNorm(t)); fixedKeys.add(n); fixedKeys.add(aiIdiomLemma(t)); });
            //   내 문장에서 지운 줄의 낱말 — 키(그대로·사전형) → 내가 쓴 글자들
            const struck = new Map();
            const addStruck = (k, raw) => { if (!k) return; if (!struck.has(k)) struck.set(k, []); struck.get(k).push(raw); };
            (mineHtml.match(/<span[^>]*line-through[^>]*>[\s\S]*?<\/span>/gi) || []).forEach(sp => {
                toks(sp).forEach(t => { addStruck(aiIdiomUnSe(aiIdiomNorm(t)), t); addStruck(aiIdiomLemma(t), t); });
            });
            //   악센트까지 견줘서 틀린 낱말 — 악센트를 떼면 같은데 글자 그대로는 고친 문장에 없는 것
            const accentMiss = new Set();
            mineRaw.forEach(t => {
                const n = aiIdiomNorm(t);
                if (fixedRaw.includes(t)) return;
                if (fixedRaw.some(f => aiIdiomNorm(f) === n)) accentMiss.add(aiIdiomUnSe(n));
            });
            j.verdicts.forEach(x => {
                if (!x || x.v !== 'ok' || !x.c) return;
                const content = Array.isArray(x.c.content) && x.c.content.length
                    ? x.c.content
                    : aiIdiomNorm(String(x.c.it.idiom).replace(RE_PLACEHOLDER, ' ')).split(' ').filter(t => t && !AI_IDIOM_SKIP.has(t)).map(aiIdiomUnSe);
                if (!content.length) return;
                const survived = content.every(t => fixedKeys.has(t));
                if (!survived) { x.v = 'zero'; return; }                       // 고쳐져서 없어짐 → 0
                //   남았지만 내 꼴이 틀림 — 단어 규칙처럼 갈라 매긴다
                //     악센트·철자를 틀림 → −2 (instántaneo)
                //     진짜 있는 다른 꼴(활용·성수)로 썼다가 고쳐짐 → 0 (llegué → llego 같은 것)
                if (content.some(t => accentMiss.has(t))) { x.v = 'bad'; return; }
                const hits = content.filter(t => struck.has(t));
                if (!hits.length) return;
                const realForm = hits.every(t => struck.get(t).some(raw =>
                    typeof findVocabWordByForm === 'function' && !!findVocabWordByForm(raw)));
                x.v = realForm ? 'zero' : 'bad';
            });
        }

        //   따로 물은 판정(aiIdiomJudge)으로 점수를 붙인다. 판정이 아직 안 왔으면 칸을 '확인 중' 으로 두고
        //   오는 대로 붙인 뒤 다시 그린다. 그사이 새 첨삭을 시작했으면(판정이 바뀜) 늦게 온 것은 버린다.
        let aiIdiomPending = false;
        function applyEsKoIdiomScores(feedback, okDelta) {
            const gainOk = (typeof okDelta === 'number') ? okDelta : WORD_SPELL_OK;
            aiLastEsKoIdioms = [];
            aiIdiomPending = false;
            const j = aiIdiomJudge;
            if (!j) return;
            const finish = () => {
                aiIdiomGuardVerdicts(j, feedback);   // AI 가 'ok' 라 해도 고쳐졌거나 철자가 틀렸으면 바로잡는다
                //   양쪽에 오면 틀림을 따른다 (단어와 같은 이유)
                const bad = new Set(j.verdicts.filter(x => x.v === 'bad').map(x => x.c));
                const ok = new Set(j.verdicts.filter(x => x.v === 'ok' && !bad.has(x.c)).map(x => x.c));
                //   고쳐져서 없어진 표현은 0점으로 보여준다 (단어의 '고쳐짐 0' 과 같다)
                const zero = new Set(j.verdicts.filter(x => x.v === 'zero' && !bad.has(x.c) && !ok.has(x.c)).map(x => x.c));
                const push = (c, isOk, isZero) => {
                    const key = idiomKey(c.w.id, c.it.idiom);
                    if (aiLastEsKoIdioms.some(e => e.key === key)) return;
                    const delta = isZero ? 0 : (isOk ? gainOk : WORD_SPELL_BAD);
                    //   반영 '전' 에 오늘 차례였나 — 점수를 바꿔 다시 붙일 때도 이 값을 그대로 쓴다
                    const rec = (idiomReview || {})[key];
                    const due = !!(rec && rec.lastWrongDate && typeof curveIsDue === 'function'
                        && curveIsDue(rec.lastReviewDate, rec.lastWrongDate, rec.stage || 0, rec.keepDueDate));
                    const e = { w: c.w, it: c.it, key, ok: isOk, delta, baseDelta: isOk ? delta : gainOk, groupDelta: delta,
                                prev: snapshotIdiomScoreState(key), gradeBefore: getIdiomGrade(c.w.id, c.it.idiom), undone: false,
                                due, missionReview: !!(j.reviewKey && j.reviewKey === key), reviewLogged: 0 };
                    applyIdiomDelta(e, delta);
                    aiLastEsKoIdioms.push(e);
                };
                ok.forEach(c => push(c, true));
                bad.forEach(c => push(c, false));
                zero.forEach(c => push(c, false, true));
            };
            if (j.state !== 'pending') { finish(); return; }
            aiIdiomPending = true;
            j.promise.then(() => {
                if (aiIdiomJudge !== j) return;          // 새 첨삭이 시작됐다
                aiIdiomPending = false;
                finish();
                if (aiLastEsKoIdioms.length && typeof saveToStorage === 'function') saveToStorage();
                renderEsKoGrammarRefs();
                if (aiLastEsKoIdioms.length && typeof updateStats === 'function') updateStats();
            });
        }

        //   점수를 직접 정한다 (+2 / 0 / −2) — 반영 전으로 되돌린 뒤 그 점수로 다시 붙인다 (setWordEntryDelta 와 같다)
        function setIdiomEntryDelta(i, delta, quiet) {
            const e = aiLastEsKoIdioms[i];
            if (!e || e.delta === delta || aiEntryLocked(e, quiet)) return;
            restoreIdiomScoreState(e);
            e.delta = delta;
            e.ok = delta > 0;
            e.undone = (delta === 0);
            applyIdiomDelta(e, delta);
            if (quiet) return;
            if (typeof saveToStorage === 'function') saveToStorage();
            renderEsKoGrammarRefs();
            refreshViewsSoon({ list: true });
        }
        function cycleIdiomEntry(i) {
            const e = aiLastEsKoIdioms[i];
            if (!e || aiEntryLocked(e)) return;
            const to = nextEntryDelta(e, WORD_SPELL_OK);
            setIdiomEntryDelta(i, to);
            showToast(`"${e.it.idiom}" · ${fmtDelta(to)}`, "info");
        }

        //   첨삭이 놓친 관용구를 손으로 더한다 — 단어 더하기와 같은 모양 (0점으로 넣고 ↺ 로 고른다)
        function openAddIdiomPicker() {
            const modal = document.getElementById('add-idiom-modal');
            if (!modal) return;
            const box = document.getElementById('add-idiom-search');
            if (box) box.value = '';
            renderAddIdiomPicker();
            modal.classList.remove('hidden');
            if (box) setTimeout(() => box.focus(), 30);
        }
        function closeAddIdiomPicker() {
            document.getElementById('add-idiom-modal')?.classList.add('hidden');
        }
        function renderAddIdiomPicker() {
            const list = document.getElementById('add-idiom-list');
            if (!list) return;
            const typed = String((document.getElementById('add-idiom-search') || {}).value || '').trim();
            const already = new Set((aiLastEsKoIdioms || []).map(e => e.key));
            const flat = (x) => (typeof stripAccents === 'function' ? stripAccents(String(x || '')) : String(x || '')).toLowerCase().trim();
            //   검색 전에는 이번 문장의 후보를 먼저 보여준다 — 대개 그 안에 있다
            let rows;
            if (!typed) {
                rows = (aiIdiomCands || []).map(c => ({ w: c.w, it: c.it }));
                if (!rows.length) { list.innerHTML = '<p class="py-8 text-center text-xs text-slate-400 font-bold">찾을 관용구를 적어주세요</p>'; return; }
            } else {
                const q = flat(typed);
                rows = [];
                (vocabulary || []).forEach(w => wordIdiomList(w).forEach(it => {
                    if (flat(it.idiom).includes(q) || flat(it.idiomMeaning).includes(q)) rows.push({ w, it });
                }));
                rows = rows.slice(0, 40);
                if (!rows.length) { list.innerHTML = '<p class="py-8 text-center text-xs text-slate-400 font-bold">찾는 관용구가 없어요</p>'; return; }
            }
            list.innerHTML = (typed ? '' : '<p class="px-1 pb-1 text-[10px] font-bold text-slate-400">이 문장의 후보예요 — 없으면 위에서 찾아 주세요</p>') + rows.map(({ w, it }) => {
                const key = idiomKey(w.id, it.idiom);
                const has = already.has(key);
                return `<button type="button" ${has ? 'disabled' : `onclick="addIdiomEntryManually(this.dataset.w, this.dataset.t)"`}
                    data-w="${escapeAttr(w.id)}" data-t="${escapeAttr(it.idiom)}"
                    class="w-full flex items-center gap-2 px-3 py-2 rounded-xl border text-left transition-colors ${has ? 'border-slate-100 bg-slate-50 opacity-60' : 'border-slate-200 hover:bg-violet-50 hover:border-violet-200'}">
                    <span class="min-w-0 flex-1">
                        <span class="block text-sm font-extrabold text-slate-800 truncate">${escapeHtml(it.idiom)}</span>
                        <span class="block text-[10px] font-bold text-slate-400 truncate">${escapeHtml(it.idiomMeaning || '')}</span>
                    </span>
                    <span class="shrink-0 text-[10px] font-black ${has ? 'text-slate-400' : 'text-violet-500'}">${has ? '이미 있음' : '더하기'}</span>
                </button>`;
            }).join('');
        }
        function addIdiomEntryManually(wordId, text) {
            const w = (vocabulary || []).find(v => String(v.id) === String(wordId));
            const it = w ? wordIdiomList(w).find(x => x.idiom === text) : null;
            if (!w || !it) return;
            const key = idiomKey(w.id, it.idiom);
            if ((aiLastEsKoIdioms || []).some(e => e.key === key)) { showToast("이미 목록에 있어요", "info"); return; }
            //   단어 더하기와 같다 — 0 점으로 넣고 점수는 ↺ 로 고른다. AI 를 더 부르지 않는다.
            //   손으로 넣어도 오늘 차례였으면 +2 로 고를 때 오늘 복습으로 친다 (AI 가 놓친 걸 내가 채운 것이니)
            const rec = (idiomReview || {})[key];
            const due = !!(rec && rec.lastWrongDate && typeof curveIsDue === 'function'
                && curveIsDue(rec.lastReviewDate, rec.lastWrongDate, rec.stage || 0, rec.keepDueDate));
            aiLastEsKoIdioms.push({ w, it, key, ok: false, delta: 0, baseDelta: WORD_SPELL_OK, groupDelta: 0,
                prev: snapshotIdiomScoreState(key), gradeBefore: getIdiomGrade(w.id, it.idiom), undone: false, manual: true,
                due, missionReview: !!(aiIdiomJudge && aiIdiomJudge.reviewKey === key), reviewLogged: 0 });
            if (typeof saveToStorage === 'function') saveToStorage();
            closeAddIdiomPicker();
            renderEsKoGrammarRefs();
            showToast(`"${it.idiom}" 0점으로 넣었어요 — ↺ 로 바꿀 수 있어요`, "info");
        }

        // ============================================================
        // [냐냐 요청] 단어 점수는 '내가 쓴 낱말' 을 하나하나 다 훑어서 매긴다 (2026-09-03).
        //   예전엔 AI 가 보내준 목록만 봤다. 그래서 두 가지가 샜다:
        //   ① AI 가 빠뜨린 낱말은 점수가 아예 안 붙었다 ("Mis padres…" 를 썼는데 padre 가 조용히 빠짐)
        //   ② AI 가 고쳐놓고도 '잘 썼다' 고 보내면 +2 가 붙었다 (muchas → muchísimo 인데 mucho +2)
        //   이제 기준은 하나다 — 내가 쓴 그 낱말이 '고친 문장에 그대로 살아남았나'.
        //     살아남음 → 제대로 쓴 것 (+2)   /   고쳐짐 → 점수 없음 (0)
        //     단, AI 가 '철자를 틀렸다'(wordsBad) 고 짚은 것만 −2
        //   AI 목록은 이제 '철자 오류인가' 를 가리는 데만 쓴다. 어느 낱말을 봤는지는 코드가 정한다.
        // ============================================================

        //   성·수 변형까지 본다 — 단어장에 'el padre' 로 있는데 문장엔 'padres' 로 나오는 식이라
        //   토막을 그대로 찾으면 못 맞춘다. (동사 활용형은 findVocabWordByForm 이 맡는다)
        function spanishFormVariants(k) {
            const out = new Set();
            const add = (x) => { if (x && x.length > 1) out.add(x); };
            add(k);
            if (k.endsWith('es')) add(k.slice(0, -2));
            if (k.endsWith('s')) add(k.slice(0, -1));
            add(k + 's'); add(k + 'es');
            const base = k.replace(/s$/, '');
            if (base.endsWith('a')) { add(base.slice(0, -1) + 'o'); add(base.slice(0, -1) + 'os'); }
            if (base.endsWith('o')) { add(base.slice(0, -1) + 'a'); add(base.slice(0, -1) + 'as'); }
            return Array.from(out);
        }

        // [냐냐 지적] 낱말 순서만 바꾼 '수정' 은 되돌린다 (2026-10-03).
        //   "jardín bello" 를 "bello jardín" 으로 옮겨 놓고 '어순' 수정이라 적었다 — 형용사가 명사 뒤에 오는 건
        //   스페인어의 기본 순서라 틀린 게 아니다(앞에 두는 건 강조일 뿐). 지시문에 적어도 네 번에 한 번은 옮겨서
        //   여기서 한 번 더 거른다: 고친 쪽이 내 낱말들을 순서만 바꾼 것이면(철자 고침은 함께 있어도 됨)
        //   고친 문장을 내 순서로 되돌리고, 철자 고침이 있으면 그것만 남긴다.
        //   ⚠️ 뜻이 바뀌는 형용사(gran/grande·viejo·pobre…)를 옮긴 건 진짜 수정일 수 있어 건드리지 않는다.
        const AI_POSITION_MEANING_ADJ = /^(gran|grande|grandes|viejo|vieja|viejos|viejas|pobre|pobres|nuevo|nueva|nuevos|nuevas|mismo|misma|mismos|mismas|único|única|únicos|únicas|antiguo|antigua|antiguos|antiguas|cierto|cierta|ciertos|ciertas|propio|propia|propios|propias)$/i;
        const AI_REORDER_ARTICLES = new Set(['el', 'la', 'los', 'las', 'un', 'una', 'unos', 'unas']);
        function undoReorderOnlyChanges(feedback) {
            if (!feedback || !Array.isArray(feedback.changes) || typeof feedback.correctedText !== 'string') return;
            const bare = (t) => String(t || '').toLowerCase().normalize('NFC').replace(/[^\p{L}\p{N}]/gu, '');
            const close = (a, b) => a === b || (a.length >= 4 && b.length >= 4 && typeof levenshtein === 'function' && levenshtein(a, b) <= 2);
            feedback.changes = feedback.changes.filter(c => {
                const fromT = String((c && c.from) || '').trim().split(/\s+/).filter(Boolean);
                const toT = String((c && c.to) || '').trim().split(/\s+/).filter(Boolean);
                if (fromT.length < 2 || fromT.length !== toT.length) return true;
                if (toT.some(t => AI_POSITION_MEANING_ADJ.test(bare(t)))) return true;
                //   [냐냐 확인] 기능어가 끼면 진짜 어순 교정이다 (2026-11-02). 'Lo no sé → No lo sé' 를 되돌려서
                //   고친 문장이 'lo No sé' 가 되고 설명 줄까지 지워졌다. 되돌릴 것은 명사·형용사 자리뿐이다 (관사는 같이 옮겨도 된다).
                if (fromT.some(t => AI_FUNCTION_WORDS.has(bare(t)) && !AI_REORDER_ARTICLES.has(bare(t)))) return true;
                //   내 낱말 하나하나를 고친 쪽 낱말에 짝지어 본다 (같거나 철자만 살짝 다름)
                const used = new Array(toT.length).fill(false);
                const pairs = fromT.map(f => {
                    const i = toT.findIndex((t, k) => !used[k] && close(bare(f), bare(t)));
                    if (i >= 0) used[i] = true;
                    return i;
                });
                if (pairs.some(i => i < 0)) return true;                       // 다른 낱말이 끼었다 — 진짜 수정
                if (pairs.every((i, k) => i === k)) return true;               // 순서는 그대로 — 철자 고침 같은 것
                const restored = pairs.map(i => toT[i]).join(' ');            // 내 순서, 고친 쪽 철자
                const at = feedback.correctedText.indexOf(c.to.trim());
                if (at < 0) return true;
                feedback.correctedText = feedback.correctedText.slice(0, at) + restored + feedback.correctedText.slice(at + c.to.trim().length);
                if (bare(restored) === bare(fromT.join(' '))) return false;    // 순서만 바꾼 것 — 줄을 지운다
                c.to = restored;                                               // 철자 고침만 남긴다
                //   남은 철자 고침이 다른 줄(architecto → arquitecto)과 같으면 이 줄은 겹치니 뺀다
                const fixedPairs = fromT.map((f, k) => [bare(f), bare(toT[pairs[k]])]).filter(([a, b]) => a !== b);
                const covered = fixedPairs.every(([a, b]) => feedback.changes.some(o => o !== c && bare(o.from) === a && bare(o.to) === b));
                return !covered;
            });
        }
        // ============================================================
        // [냐냐 지적] 바뀐 부분과 고친 문장이 달랐다 (2026-11-02).
        //   'Piensas que Qué → Qué piensas que' 라고 적어 놓고 고친 문장은 '¿Piensas que qué es…' 그대로였다.
        //   AI 가 바뀐 부분에 적은 고침을 고친 문장에 안 넣은 것이다. 그대로 넣어 준다.
        //   ⚠️ 내 문장과 고친 문장에 from 이 딱 한 번씩 있고 to 는 고친 문장에 없을 때만 — 'es' 같은 짧은 말이
        //      딴 자리에도 있으면 어디를 고칠지 모르니 건드리지 않는다.
        // ============================================================
        function applyListedChangesToFixed(feedback) {
            if (!feedback || !Array.isArray(feedback.changes) || typeof feedback.correctedText !== 'string') return;
            const keys = (s) => String(s || '').replace(/<[^>]*>/g, ' ').split(/[^\p{L}\p{N}]+/u).filter(Boolean)
                .map(t => t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''));
            const countRun = (hay, run) => {
                let n = 0;
                for (let i = 0; i + run.length <= hay.length; i++) if (run.every((w, k) => hay[i + k] === w)) n++;
                return n;
            };
            const SOFT = { a: '[aá]', e: '[eé]', i: '[ií]', o: '[oó]', u: '[uúü]', n: '[nñ]' };
            const mine = keys(feedback.originalMarked);
            feedback.changes.forEach(c => {
                const to = String((c && c.to) || '').replace(/<[^>]*>/g, ' ').trim();
                const fromT = keys(c && c.from), toT = keys(to);
                if (!fromT.length || !toT.length || fromT.join(' ') === toT.join(' ')) return;
                const fixed = keys(feedback.correctedText);
                if (countRun(fixed, toT) > 0) return;                                       // 이미 들어가 있다
                if (countRun(fixed, fromT) !== 1 || countRun(mine, fromT) !== 1) return;
                const body = fromT.map(t => t.replace(/./gu, ch => SOFT[ch] || ch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
                    .join('(?:[^\\p{L}\\p{N}<]|<[^>]*>)+');
                const m = feedback.correctedText.match(new RegExp('(?<![\\p{L}\\p{N}])' + body + '(?![\\p{L}\\p{N}])', 'iu'));
                if (!m) return;
                const tagsIn = (s, re) => (s.match(re) || []).length;
                const OPEN = /<span\b/gi, CLOSE = /<\/span>/gi;
                if (tagsIn(m[0], OPEN) !== tagsIn(m[0], CLOSE)) return;                     // 태그가 어긋나게 잘린다
                const before = feedback.correctedText.slice(0, m.index);
                const inSpan = tagsIn(before, OPEN) > tagsIn(before, CLOSE);
                const put = inSpan ? to : `<span class='text-red-600 font-extrabold underline'>${to}</span>`;
                feedback.correctedText = before + put + feedback.correctedText.slice(m.index + m[0].length);
            });
        }
        //   단어장 뜻 두 개가 겹치나 — '~라고 생각한다' 와 '생각하다' 처럼 끝말만 다른 것도 같은 걸로 본다.
        //   (역)·(재) 표시·괄호 설명·물결표·띄어쓰기·'라고' 는 떼고, '~한다' 는 '~하다' 로 맞춘다.
        function koMeaningsOverlap(m1, m2) {
            const items = (m) => String(m || '').replace(/\([^)]*\)/g, ' ').split(/[,;/·]/)
                .map(s => s.replace(/[~\s.]/g, '').replace(/^라고|라고/g, '').replace(/한다$/, '하다').replace(/는다$/, '다'))
                .filter(s => s.length >= 2);
            const a = items(m1), b = items(m2);
            //   포함 관계는 짧은 쪽이 세 글자 이상일 때만 — '하다'(hacer) 가 '생각하다' 에 들어 있다고 겹치면 안 된다
            const inc = (x, y) => Math.min(x.length, y.length) >= 3 && (x.includes(y) || y.includes(x));
            return a.some(x => b.some(y => x === y || inc(x, y)));
        }
        function applyEsKoWordScores(feedback, okDelta) {
            const gainOk = (typeof okDelta === 'number') ? okDelta : WORD_SPELL_OK;
            aiLastEsKoWords = [];
            if (typeof vocabulary === 'undefined') return;

            // 관사를 떼고 악센트까지 그대로 비교한다 (carne ≠ carné 와 같은 이유)
            //   [냐냐 요청] 대괄호 자리표시자도 뗀다. 단어장에 "antes de [명사/동사원형]" 처럼
            //   적힌 항목이 26개 있는데, 냐냐가 문장에 쓰는 건 "antes de" 라서 예전엔 영영 안 맞았다.
            const norm = (s) => String(s || '').toLowerCase().trim().normalize('NFC')
                .replace(/\[[^\]]*\]/g, ' ')
                .replace(/^(el\/la|los\/las|un\/una|unos\/unas|el|la|los|las|un|una|unos|unas)\s+/, '')
                .replace(/\s+/g, ' ').trim();
            // [냐냐 지적] 관사를 안 뗀 '글자 그대로' 도 따로 둔다 (2026-09-14).
            //   norm 은 앞 관사를 떼는데, 그 바람에 두 가지가 어긋났다:
            //     'un poco'(조금) → 'poco' 가 되어 'poco'(거의 ~않은)와 한 칸에 섞였다
            //     'el este'(동쪽) → 'este' 가 되어 지시형용사 Este 에 갖다 붙었다
            const rawNorm = (x) => String(x || '').toLowerCase().trim().normalize('NFC')
                .replace(/\[[^\]]*\]/g, ' ').replace(/\s+/g, ' ').trim();
            // 같은 철자가 품사만 다르게 등록된 단어가 11개 있다 (solo 부사/형용사, joven 명사/형용사 …).
            const byWord = new Map();
            vocabulary.forEach(w => {
                const k = norm(w.word);
                if (!k) return;
                if (!byWord.has(k)) byWord.set(k, []);
                byWord.get(k).push(w);
            });
            const pickByPos = (cands, pos) => {
                if (!cands || !cands.length) return null;
                if (cands.length === 1 || !pos) return cands[0];
                return cands.find(w => String(w.pos || '').toLowerCase() === pos) || cands[0];
            };
            // 낱말 하나를 단어장 항목으로 (표기 그대로 → 성·수 변형 → 활용형 역추적)
            const resolve = (raw, pos) => {
                const k = norm(raw);
                if (!k) return null;
                // [냐냐 지적] 기능어는 '정확히 등록돼 있을 때' 만 인정한다 — 변형도 역추적도 안 한다.
                //   'me' 에 s 를 붙이면 'mes'(달) 가 되어, Me diverte… 를 쓴 문장에 el mes 가 잡혔다.
                //   (se → saber 같은 옛 사고도 같은 자리다)
                // [냐냐 지적] '정확히' 는 **관사까지 그대로** 라는 뜻이다 (2026-09-14).
                //   'el este'(동쪽)는 관사를 떼면 'este' 가 되는데, 그걸 지시형용사 Este 로 쳐서
                //   "Este fin de semana…" 를 쓴 문장에 '동쪽' 이 잡혔다.
                //   지금 이 규칙에 걸리는 건 este 하나뿐이다 (para·por·en 처럼 글자 그대로 등록된 것은 그대로 잡힌다).
                if (typeof AI_FUNCTION_WORDS !== 'undefined' && AI_FUNCTION_WORDS.has(k)) {
                    const exact = (byWord.get(k) || []).filter(w => rawNorm(w.word) === k);
                    return exact.length ? pickByPos(exact, pos) : null;
                }
                const hit = pickByPos(byWord.get(k), pos);
                if (hit) return hit;
                // 짧은 낱말은 한 글자만 붙여도 다른 낱말이 된다 — 네 글자부터 변형을 본다
                if (k.length >= 4) {
                    for (const v of spanishFormVariants(k)) {
                        const h = pickByPos(byWord.get(v), pos);
                        if (h) return h;
                    }
                }
                //   [냐냐 지적] 활용형 역추적은 품사를 안 본다 (2026-09-17). 'arriba'(부사·전치사)가
                //   arribar(도착하다)의 3인칭 꼴로 읽혀 −2 가 붙었다. AI 가 동사가 아니라고 했으면 받지 않는다.
                const back = (typeof findVocabWordByForm === 'function') ? findVocabWordByForm(k) : null;
                if (back && pos && pos !== 'verb' && String(back.pos || '').toLowerCase() === 'verb') return null;
                //   [냐냐 지적] 'sí'(네) 를 쓴 문장에 'si'(만약) 가 +2 를 받았다 (2026-11-03).
                //   findVocabWordByForm 은 악센트를 떼고 찾아서 sí → si 가 된다. 악센트만 다른 사전형에 닿았는데
                //   고친 문장에도 내 꼴 그대로 남았으면 그건 철자 실수가 아니라 다른 낱말이다 — 안 받는다.
                //   (고친 문장에서 악센트가 바뀌었으면 instántaneo 처럼 철자 실수라 그대로 받아 −2 로 간다)
                if (back) {
                    const bw = norm(back.word), strip = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '');
                    if (bw !== k && strip(bw) === strip(k) && fixedSet.has(k)) return null;
                }
                return back;
            };

            const tokensOf = (html) => String(html || '').replace(/<[^>]*>/g, ' ')
                .split(/[^\p{L}\p{N}]+/u).filter(Boolean);
            const mineToks = tokensOf(feedback && feedback.originalMarked);
            const fixedToks = tokensOf(feedback && feedback.correctedText);
            const fixedSet = new Set(fixedToks.map(t => norm(t)));
            const fixedFlat = ' ' + fixedToks.map(t => norm(t)).join(' ') + ' ';
            const mineFlat = ' ' + mineToks.map(t => norm(t)).join(' ') + ' ';

            // 원문을 못 받았으면 예전처럼 AI 목록만 보고 매긴다 (안전망)
            const aiList = flattenScoredList(feedback, 'wordsOk', 'wordsBad', 'usedWords', 'word', 'spelling', 'wordsForm');
            // AI 가 '철자를 틀렸다' 고 짚은 낱말 — 이것만 −2 의 근거로 쓴다
            const badIds = new Set();
            aiList.forEach(item => {
                if (item.ok !== false) return;
                const w = resolve(item.name, item.pos);
                if (w) badIds.add(w.id);
            });

            // ⑤ [냐냐 지적] 같은 철자가 명사로도, 동사 활용형으로도 등록돼 있을 때 (2026-09-04).
            //   훑기는 '글자 그대로 등록된 쪽' 을 먼저 집는다 — "Paseo un poco por la noche" 의
            //   paseo 가 pasear(산책하다)가 아니라 el paseo(산책)로 잡혔다.
            //   문장 안에서 그 낱말이 어느 품사였는지를 아는 건 AI 뿐이니(사전형|품사 로 받는다)
            //   그 목록에 든 항목을 이 문장의 임자로 친다.
            const aiIds = new Set();
            //   [냐냐 요청] 품사가 엇갈리는 항목은 이 문장의 임자가 아니다 — 점수에서 뻐다 (aiPosConflict)
            const posMismatchIds = new Set();
            aiLastPosStats = { n: 0, bad: [] };
            aiList.forEach(item => {
                const w = resolve(item.name, item.pos);
                if (!w) return;
                if (aiPosConflict(w, item.pos)) {
                    posMismatchIds.add(w.id);
                    aiLastPosStats.bad.push({ w: String(item.name || ''), ai: item.pos, v: String(w.pos || '') });
                    return;
                }
                aiIds.add(w.id);
            });
            //   AI 가 짚은 동사가 이 문장에서 취할 수 있는 꼴들 → 그 동사
            //   (등록된 활용형 + 규칙 현재분사·과거분사. 키는 norm 으로 맞춰야 악센트가 안 엇갈린다)
            //   [냐냐 요청] 토막 하나를 AI 가 어느 품사로 봤는지 (사전형 기준). 아래 resolveHere 가 쓴다.
            const aiPosByKey = new Map();
            aiList.forEach(item => {
                if (!item.pos) return;
                const k = norm(item.name);
                if (!k || aiPosByKey.has(k)) return;
                aiPosByKey.set(k, item.pos);
                if (typeof spanishFormVariants === 'function') {
                    spanishFormVariants(k).forEach(v => { if (!aiPosByKey.has(v)) aiPosByKey.set(v, item.pos); });
                }
            });
            const aiVerbForm = new Map();
            const formKey = (s) => norm(s).replace(/^(me|te|se|nos|os)\s+/, '');
            vocabulary.forEach(v => {
                if (!aiIds.has(v.id) || v.pos !== 'verb') return;
                const add = (f) => { const k = formKey(f); if (k && !aiVerbForm.has(k)) aiVerbForm.set(k, v); };
                const tenses = verbTensesOf(v);
                for (const tk in tenses) {
                    const forms = tenses[tk];
                    if (!forms) continue;
                    for (const pk in forms) if (forms[pk]) add(forms[pk]);
                }
                const bareInf = String(v.word || '').trim().replace(/se$/i, '');
                if (typeof regularGerundioForm === 'function') { const g = regularGerundioForm(v.word); if (g) add(g); }
                if (typeof regularParticipioForm === 'function') {
                    const pa = regularParticipioForm(bareInf);
                    if (pa) { add(pa); if (/o$/.test(pa)) { add(pa.slice(0, -1) + 'a'); add(pa + 's'); add(pa.slice(0, -1) + 'as'); } }
                }
                //   현재형을 안 채워둔 동사가 17개 있다 — pasear 도 그 중 하나라 'paseo' 가 안 나온다.
                //   규칙 동사일 때만 계산해서 채운다. 불규칙에 규칙표를 씌우면 없는 꼴이 생기고
                //   (jugar → 'jugo'), 그게 진짜 명사(el jugo)를 가로챈다.
                const presDone = Object.keys(tenses.presente || {}).some(k => (tenses.presente || {})[k]);
                const presClass = (v.verbClassByTense && v.verbClassByTense.presente) || v.verbClass || 'regular';
                if (!presDone && presClass !== 'irregular' && typeof regularPresentForms === 'function') {
                    const pres = regularPresentForms(v.word);
                    if (pres) for (const pk in pres) add(pres[pk]);
                }
            });
            //   토막 하나를 '이 문장에서의' 단어장 항목으로.
            //   ① 글자 그대로 등록된 것 중 AI 가 짚은 것  ①′ 없으면 AI 가 짚은 동사의 활용형
            //   ② 둘 다 안 맞으면 예전대로 (AI 가 목록을 빼먹었거나 품사를 안 붙였을 때의 안전망)
            //   관사를 달고 등록된 항목인가 ('la tarde' 는 예, 'tarde' 는 아니오)
            const hasArticle = (w) => /^(el\/la|los\/las|un\/una|unos\/unas|el|la|los|las|un|una|unos|unas)\s/i
                .test(String((w && w.word) || '').trim());
            const resolveHere = (raw, idx) => {
                const k = norm(raw);
                if (!k) return null;
                let cands = byWord.get(k) || [];
                //   기능어는 글자 그대로 등록된 것만 본다 (resolve 와 같은 규칙 —
                //   'el este'(동쪽)의 관사를 떼어 지시형용사 Este 에 갖다 붙이지 않는다)
                if (typeof AI_FUNCTION_WORDS !== 'undefined' && AI_FUNCTION_WORDS.has(k)) {
                    cands = cands.filter(w => rawNorm(w.word) === k);
                }
                // [냐냐 지적] 앞에 관사·지시사가 없으면 '관사를 달고 등록된 명사' 는 아니다 (2026-09-14).
                //   'un poco tarde' 의 tarde 는 la tarde(오후)가 아니라 부사다. AI 가 명사로 짚어도 그렇다 —
                //   실제로 AI 가 'la tarde|noun' 을 보내는 바람에 오후가 잡혔다.
                //   같은 철자가 '관사 붙은 명사 / 관사 없는 다른 품사' 로 갈려 등록된 것이 11개 있다
                //   (el complejo↔complejo · el derecho↔derecho · el futuro↔futuro · el joven↔joven …).
                //   ⚠️ 한쪽이 남을 때만 걸러낸다. 후보가 죄다 관사를 달고 있으면 가릴 수가 없으니 그냥 둔다.
                if (cands.length > 1 && typeof idx === 'number') {
                    const prev = (idx > 0) ? norm(mineToks[idx - 1]) : '';
                    if (!AI_DETERMINERS.has(prev)) {
                        const noArt = cands.filter(w => !hasArticle(w));
                        if (noArt.length) cands = noArt;
                    }
                }
                //   [냐냐 지적] 고른 항목의 품사가 AI 말과 다르면 점수를 안 준다 (2026-09-22).
                //   'es trabajador' 을 AI 는 명사로 봤는데, 관사 규칙(앞에 관사·지시사가 없으면
                //   '관사 달고 등록된 명사' 는 제외)이 el trabajador 를 떨괴내서 형용사가 +2 를 먹었다.
                //   관사 규칙은 'un poco tarde'(부사)를 지키는 규칙이라 그대로 두고,
                //   **품사가 엇갈리면 아무에게도 안 준다** — 틀린 항목에 주는 것보다 안 주는 게 낫다.
                const guard = (w) => {
                    if (!w) return w;
                    const ap = aiPosByKey.get(k);
                    //   [냐냐 요청] 정확도를 재려고 세어둔다 (점수엔 안 쓴다)
                    if (aiLastPosStats && ap && POS_STRICT.has(String(ap).toLowerCase())
                        && POS_STRICT.has(String(w.pos || '').toLowerCase())) {
                        aiLastPosStats.n++;
                        if (aiPosConflict(w, ap)) aiLastPosStats.bad.push({ w: String(raw || ''), ai: ap, v: String(w.pos || '') });
                    }
                    return aiPosConflict(w, ap) ? null : w;
                };
                const hit = cands.find(w => aiIds.has(w.id));
                if (hit) return guard(hit);
                const verb = aiVerbForm.get(k);
                if (verb) return guard(verb);
                //   [냐냐 지적] 원형·현재분사 뒤에 대명사가 붙은 꼴 (2026-10-05) — 'a encontrarme con mi amigo' 의
                //   encontrarme 를 encontrar(찾다)로 잡았다. 붙은 me 가 재귀(만나다)인지 목적어(나를 찾다)인지는
                //   낱말만으론 모르니, 대명사를 뗀 원형으로 AI 가 이 문장에서 짚은 동사를 고른다
                //   (encontrar · encontrarse 중 AI 가 encontrarse 라고 했으면 그쪽).
                if (typeof fvbfEncliticBases === 'function') {
                    const bases = fvbfEncliticBases(k);
                    if (bases.length) {
                        const byAi = vocabulary.find(v => aiIds.has(v.id) && v.pos === 'verb'
                            && bases.some(b => norm(v.word) === b || norm(v.word) === b + 'se'));
                        if (byAi) return guard(byAi);
                    }
                }
                //   위에서 걸러낸 후보가 있으면 그 안에서 고른다 (resolve 는 거르기 전 목록을 본다)
                if (cands.length) { const p = pickByPos(cands, ''); if (p) return guard(p); }
                return guard(resolve(raw, ''));
            };

            const done = new Set();
            const push = (w, survived, forceBad) => {
                if (!w || done.has(w.id)) return;
                if (posMismatchIds.has(w.id)) return;   // 품사가 다른 낱말 — 점수 대신 추천으로 간다
                done.add(w.id);
                // [냐냐 기준] 고쳐진 낱말은 점수를 안 준다(0). 철자를 틀린 것만 −2.
                const isBad = !!forceBad || badIds.has(w.id);
                const ok = survived && !isBad;
                const noScore = !survived && !isBad;
                const delta = ok ? gainOk : (isBad ? WORD_SPELL_BAD : 0);
                // [냐냐 요청] 되돌릴 수 있게 반영 '전' 상태를 통째로 떠둔다.
                const prev = snapshotWordScoreState(w);
                const gradeBefore = (typeof getWordGrade === 'function') ? getWordGrade(w) : null;
                //   [냐냐 요청] 첨삭에서 제대로 쓴 것도 마스터 자격(subjectivePassed)으로 친다 (2026-09-28).
                //   제 문장에 힌트 없이 떠올려 쓴 것이라 쓰기 복습 1바퀴 정답과 같다.
                //   예전엔 자격이 안 붙어서 hablar·comer 가 +10 인데도 마스터가 아니었다 (54개).
                //   ↺ 로 되돌리면 snapshotWordScoreState 가 자격까지 원래대로 돌린다.
                if (delta && typeof addWordScore === 'function') addWordScore(w, delta, { correct: ok, subjective: ok });
                pushWordEntry({ word: w, ok, noScore, delta, baseDelta: delta, prev, gradeBefore, state: 'normal', undone: false });
            };

            if (!mineToks.length) {
                // 원문이 없으면 예전 방식 (AI 목록 그대로)
                aiList.forEach(item => {
                    const w = resolve(item.name, item.pos);
                    if (!w || done.has(w.id)) return;
                    done.add(w.id);
                    const noScore = (item.ok === null);
                    const ok = (item.ok === true);
                    const delta = noScore ? 0 : (ok ? gainOk : WORD_SPELL_BAD);
                    const prev = snapshotWordScoreState(w);
                    const gradeBefore = (typeof getWordGrade === 'function') ? getWordGrade(w) : null;
                    if (delta && typeof addWordScore === 'function') addWordScore(w, delta, { correct: ok, subjective: ok });
                    pushWordEntry({ word: w, ok, noScore, delta, baseDelta: delta, prev, gradeBefore, state: 'normal', undone: false });
                });
                return;
            }

            // ① 여러 낱말짜리 항목 먼저 (토막으로는 안 잡힌다)
            // [냐냐 지적] 두 가지를 같이 고친다 (2026-09-14).
            //   ㉠ 관사가 붙은 채로 여러 낱말인 항목을 놓쳤다 — 'un poco' 는 norm 이 관사를 떼면
            //      'poco' 라 한 낱말이 되어 이 줄을 그냥 지나갔고, 아래 토막 훑기에서
            //      'poco'(거의 ~않은)로 잡혔다. 이제 관사를 안 뗀 꼴로도 찾는다.
            //   ㉡ 여기서 잡힌 낱말의 **토막은 아래에서 다시 세지 않는다.** 예전엔
            //      'el fin de semana' 를 잡아놓고 그 안의 'de' 와 'la semana' 까지 따로 점수를 줬다.
            //      한 번 쓴 자리는 한 번만 센다. 긴 것부터 자리를 잡는다.
            const usedTok = new Array(mineToks.length).fill(false);
            //   [냐냐 요청] 구 단어 안의 동사는 활용형도 그 자리로 본다 (2026-10-02).
            //   'poner la lavadora' 를 단어로 둬도 문장엔 'pongo la lavadora' 로 쓰는데, 글자 그대로만 견줘서 못 잡았다.
            //   동사 모양(-ar/-er/-ir, -se)인 자리만 활용표로 되돌려 본다 — 다른 자리는 예전처럼 글자 그대로.
            //   재귀형은 '-se' 를 떼고 견준다 (me quedé dormido → quedarse dormido).
            const phraseVerbMemo = new Map();
            const unSe = (s) => String(s || '').replace(/(ar|er|ir|ír)se$/, '$1');
            const phraseTokOk = (tok, want) => {
                const t = norm(tok);
                if (t === want) return true;
                if (!/(ar|er|ir|ír)(se)?$/.test(want)) return false;
                const key = t + '|' + want;
                if (phraseVerbMemo.has(key)) return phraseVerbMemo.get(key);
                const v = (typeof findVocabWordByForm === 'function') ? findVocabWordByForm(t) : null;
                const ok = !!v && String(v.pos || '').toLowerCase() === 'verb' && unSe(norm(v.word)) === unSe(want);
                phraseVerbMemo.set(key, ok);
                return ok;
            };
            const findSpan = (words) => {
                for (let i = 0; i + words.length <= mineToks.length; i++) {
                    let ok = true;
                    for (let j = 0; j < words.length; j++) {
                        if (usedTok[i + j] || !phraseTokOk(mineToks[i + j], words[j])) { ok = false; break; }
                    }
                    if (ok) return i;
                }
                return -1;
            };
            const phrases = [];
            vocabulary.forEach(w => {
                new Set([rawNorm(w.word), norm(w.word)]).forEach(k => {
                    if (k && k.includes(' ')) phrases.push({ w, words: k.split(' ') });
                });
            });
            phrases.sort((a, b) => b.words.length - a.words.length);
            phrases.forEach(({ w, words }) => {
                if (done.has(w.id)) return;
                const at = findSpan(words);
                if (at < 0) return;
                for (let j = 0; j < words.length; j++) usedTok[at + j] = true;
                //   살아남았나 — 내가 쓴 꼴 그대로(활용형 포함) 고친 문장에 있으면 산 것
                const mineSpan = mineToks.slice(at, at + words.length).map(t => norm(t)).join(' ');
                push(w, fixedFlat.includes(' ' + mineSpan + ' ') || fixedFlat.includes(' ' + words.join(' ') + ' '));
            });
            // ② 내가 쓴 낱말을 하나씩 (위에서 이미 먹은 토막은 건너뛴다)
            //   [냐냐 지적] 악센트만 틀린 낱말은 '철자 틀림' 이다 (2026-10-02) — instántaneo 가 0 이었다.
            //   AI 가 wordsBad 대신 wordsForm 에 넣으면 −2 가 빠졌다. 악센트를 떼면 고친 문장의 낱말과 같은데
            //   글자 그대로는 다르면 코드가 −2 로 잡는다 (Accents count — año 와 ano 는 다른 낱말).
            const deAccent = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
            const fixedLower = fixedToks.map(t => t.toLowerCase().normalize('NFC'));
            //   ⚠️ 악센트가 낱말을 바꾸는 경우(esta 이것 ↔ está 있다)는 다른 낱말이라 철자 틀림으로 치지 않는다 —
            //      고친 쪽 낱말이 단어장에서 같은 항목으로 닿을 때만 −2.
            const accentOnlyMiss = (tok, w) => {
                const t = String(tok || '').toLowerCase().normalize('NFC');
                if (!w || fixedLower.includes(t)) return false;
                const d = deAccent(t);
                if (d.length < 2) return false;
                return fixedToks.some(f => {
                    if (deAccent(f) !== d) return false;
                    const fw = resolve(f, '');
                    return !!fw && fw.id === w.id;
                });
            };
            // ============================================================
            // [냐냐 지적] 'Mi hermano se está poniendo la ropa' 의 poniendo 를 poner 로 잡았다 (2026-10-15) — ponerse 가 단어장에 있는데.
            //   poniendo · pone 같은 꼴은 poner 와 ponerse 가 같이 갖고 있어서, 단어장에서 먼저 나온 쪽이 잡혔다.
            //   그래서 앞을 본다: 바로 앞에 재귀대명사가 있거나(se pone), 보조동사만 건너 대명사가 있으면
            //   (se está poniendo · me voy a poner · te puedes poner) 재귀형이 단어장에 있을 때 그쪽으로.
            //   ⚠️ 사이에 목적대명사(lo·la·le…)가 끼면 '그에게 입혀 주다' 일 수 있어 건드리지 않는다.
            // ============================================================
            const REFL_PRON = new Set(['me', 'te', 'se', 'nos', 'os']);
            const AUX_LINK = new Set(['a', 'que', 'de']);
            const AUX_FORM = /^(esto|esta|estas|estamos|estais|estan|estaba|estabas|estabamos|estaban|estuve|estuvo|voy|vas|va|vamos|vais|van|iba|ibas|ibamos|iban|puedo|puedes|puede|podemos|podeis|pueden|podia|pude|pudo|quiero|quieres|quiere|queremos|quereis|quieren|queria|quise|quiso|debo|debes|debe|debemos|debeis|deben|debia|tengo|tienes|tiene|tenemos|teneis|tienen|tenia|tuve|tuvo|acabo|acabas|acaba|acabamos|acaban|acabe|acabo|empiezo|empiezas|empieza|empezamos|empiezan|empece|empezo|suelo|sueles|suele|solemos|suelen|necesito|necesitas|necesita|necesitamos|necesitan|voy|sigo|sigues|sigue|seguimos|siguen)$/;
            const preferReflexive = (w, idx) => {
                if (!w || w.pos !== 'verb' || /se$/i.test(String(w.word || '').trim())) return w;
                const refl = vocabulary.find(v => v.pos === 'verb' && norm(v.word) === norm(w.word) + 'se');
                if (!refl) return w;
                for (let j = idx - 1, steps = 0; j >= 0 && steps < 4; j--, steps++) {
                    const t = deAccent(mineToks[j]);
                    if (REFL_PRON.has(t)) return refl;
                    if (AUX_LINK.has(t) || AUX_FORM.test(t)) continue;
                    break;
                }
                return w;
            };
            //   [냐냐 지적] 'Al [동사원형]' 이 a+el 의 al 마다 잡혀서 마스터가 됐다 (2026-10-19).
            //   자리표시자를 떼면 'al' 한 낱말만 남아 아무 al 에나 닿았다. 낱말 하나 + 동사 자리([동사원형]·[현재분사])인 항목은
            //   바로 뒤 낱말이 그 꼴일 때만 친다. '[명사/동사원형]' 처럼 섞인 자리는 꼴로 가릴 수 없어 그대로 둔다.
            const ENCL = '(?:me|te|se|nos|os|lo|la|los|las|le|les)*';
            const SLOT_FORM = { '동사원형': new RegExp('(?:ar|er|ir|ír)' + ENCL + '$'), '현재분사': new RegExp('(?:ando|iendo|yendo)' + ENCL + '$') };
            const slotFits = (w, i) => {
                const m = /^\s*[^\s\[]+\s*\[([^\]]+)\]\s*$/.exec(String(w && w.word || ''));
                const re = m && SLOT_FORM[m[1].trim()];
                if (!re) return true;
                return re.test(String(mineToks[i + 1] || '').toLowerCase());
            };
            mineToks.forEach((tok, i) => {
                if (usedTok[i]) return;
                const survived = fixedSet.has(norm(tok));
                const w = preferReflexive(resolveHere(tok, i), i);
                if (w && !slotFits(w, i)) return;
                push(w, survived, !survived && accentOnlyMiss(tok, w));
            });
            // ②-b [냐냐 지적] 철자를 흘려 쓰면 단어장에 아예 안 닿아서 −2 가 조용히 빠진다 (2026-09-04).
            //   'lemones' 라고 쓰면 'el limón' 에 못 닿는다 — 토막으로도, 성·수 변형으로도, 활용형 역추적으로도.
            //   그래서 반대편에서 본다: 고친 문장의 낱말이 단어장 단어이고, 내가 그 자리에 쓴 낱말이
            //   단어장에 안 닿으면서 철자가 가까우면, 그건 '그 단어를 틀리게 쓴 것' 이다.
            //   ⚠️ AI 가 뭐라고 하든 상관없이 코드가 판단한다 — AI 는 이걸 '어휘선택' 으로 분류해 버린다.
            //   ⚠️ 네 글자 이상만 본다. 짧은 낱말은 한두 글자 차이로 아예 다른 낱말이 된다.
            if (typeof levenshtein === 'function') {
                const nearOf = new Map();       // 고친 문장 토막(정규화) → 단어장 단어
                fixedToks.forEach(tok => {
                    const k = norm(tok);
                    if (!k || k.length < 4 || nearOf.has(k)) return;
                    if (mineFlat.includes(' ' + k + ' ')) return;    // 내가 제대로 쓴 것은 위에서 매겼다
                    const w = resolve(tok, '');
                    if (w) nearOf.set(k, w);
                });
                mineToks.forEach(tok => {
                    const k = norm(tok);
                    if (!k || k.length < 4) return;
                    if (fixedSet.has(k)) return;                     // 고친 문장에도 그대로 있으면 틀린 게 아니다
                    if (resolve(tok, '')) return;                    // 단어장에 닿았으면 이미 매겼다
                    for (const [fk, w] of nearOf) {
                        if (done.has(w.id)) continue;
                        const room = Math.max(1, Math.min(3, Math.floor(fk.length / 3)));
                        if (levenshtein(k, fk) > room) continue;
                        push(w, false, true);                        // 철자 틀림 → −2
                        break;
                    }
                });
            }
            // ③ [냐냐 지적] 철자를 크게 틀리면 토막으로는 단어장을 못 찾는다 —
            //    'medicin' 이라고 쓰면 el medicamento 에 안 걸려서 −2 가 조용히 빠졌다.
            //    그래서 AI 가 '틀리게 썼다'(wordsBad)·'형태를 틀렸다'(wordsForm) 고 짚은 것은
            //    토막에서 못 찾았더라도 여기서 한 번 더 받는다.
            //    ⚠️ 잘 썼다(wordsOk)는 여기서 안 받는다 — 그건 위 훑기가 이미 다 했고,
            //       예전에 'es' 를 'está' 로 고쳐놓고 estar 에 +2 를 주던 사고가 그쪽에서 났다.
            //    ⚠️ 그렇다고 다 받으면 반대쪽 사고가 난다 — AI 가 '고친 문장의 낱말' 을 오답으로
            //       올려서, 쓰지도 않은 buscar·porque 에 −2 가 붙었다. 그래서 '내가 쓴 토막과
            //       어간이 겹치는 것' 만 받는다 (medicin ↔ medicamento 는 medic 를 공유한다).
            const bare = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
            const mineBare = mineToks.map(t => bare(norm(t)));
            //   [냐냐 지적] 앞 네 글자로만 재면 두 번째 글자가 틀린 오타를 놓친다 (lemones ↔ limon).
            //   어간이 겹치거나(medicin ↔ medicamento) 철자가 가깝거나, 둘 중 하나면 받는다.
            const sharesStem = (dict) => {
                const d = bare(norm(dict));
                if (d.length < 4) return false;
                return mineBare.some(t => {
                    if (t.length < 4) return false;
                    if (t.startsWith(d.slice(0, 4)) || d.startsWith(t.slice(0, 4))) return true;
                    if (typeof levenshtein !== 'function') return false;
                    return levenshtein(t, d) <= Math.max(1, Math.min(3, Math.floor(d.length / 3)));
                });
            };
            aiList.forEach(item => {
                if (item.ok === true) return;
                if (!sharesStem(item.name)) return;
                const w = resolve(item.name, item.pos);
                if (!w || done.has(w.id)) return;
                done.add(w.id);
                const isBad = (item.ok === false);
                const delta = isBad ? WORD_SPELL_BAD : 0;
                const prev = snapshotWordScoreState(w);
                const gradeBefore = (typeof getWordGrade === 'function') ? getWordGrade(w) : null;
                if (delta && typeof addWordScore === 'function') addWordScore(w, delta, { correct: false });
                pushWordEntry({ word: w, ok: false, noScore: !isBad, delta, baseDelta: delta, prev, gradeBefore, state: 'normal', undone: false });
            });
            // ④ [냐냐 요청] 알면서 못 떠올린 단어도 −2 (2026-09-04).
            //   'rizo(곱슬)' 라고 쓴 자리를 'arroz(쌀)' 로 고쳐줬는데, arroz 는 단어장에 있는 단어다.
            //   글자가 멀어서 철자 오류로도 안 잡히고, 내가 안 썼으니 훑기에도 안 들어와서
            //   아무 흔적이 없었다. 고친 문장에만 나온 내 단어는 '아는데 못 꺼낸 것' 으로 본다.
            //   ⚠️ 기능어는 뺀다. AI 는 문장을 손볼 때마다 con·de·a 를 넣고 빼는데,
            //      그걸 '못 떠올린 단어' 로 치면 첨삭마다 −2 가 줄줄이 붙는다.
            const FUNC_POS = new Set(['preposition', 'article', 'pronoun', 'conjunction', 'determiner']);
            // ③-b [냐냐 지적] 고친 문장에 들어간 **여러 낱말 표현** 을 먼저 자리 잡는다 (2026-09-17).
            //   내 문장은 ① 에서 긴 표현부터 자리를 잡는데, 고친 문장 쪽은 낱말 하나씩만 봤다.
            //   그래서 AI 가 넣어준 'arriba de' 는 아예 안 잡히고, 그 안의 'arriba' 가 동사 arribar 로 읽혀 −2 가 붙었다.
            //   여기서 잡힌 표현의 토막은 아래(④·④-b)에서 다시 세지 않는다.
            //   점수는 낱말과 같은 규칙 — 기능어(전치사 등)면 0, 내용어면 −2 (못 떠올린 것).
            const fixedUsed = new Array(fixedToks.length).fill(false);
            const findFixedSpan = (words) => {
                for (let i = 0; i + words.length <= fixedToks.length; i++) {
                    let ok = true;
                    for (let j = 0; j < words.length; j++) {
                        if (fixedUsed[i + j] || !phraseTokOk(fixedToks[i + j], words[j])) { ok = false; break; }
                    }
                    if (ok) return i;
                }
                return -1;
            };
            phrases.forEach(({ w, words }) => {
                if (done.has(w.id)) return;
                if (mineFlat.includes(' ' + words.join(' ') + ' ')) return;   // 내가 쓴 표현은 ① 에서 매겼다
                const at = findFixedSpan(words);
                if (at < 0) return;
                for (let j = 0; j < words.length; j++) fixedUsed[at + j] = true;
                const isFunc = FUNC_POS.has(String(w.pos || '').toLowerCase());
                push(w, false, !isFunc);
                const e = aiLastEsKoWords[aiLastEsKoWords.length - 1];
                if (e && e.word.id === w.id) { if (isFunc) e.added = true; else e.missed = true; }
            });
            //   표현 안에 든 토막 — AI 가 따로 올려도 받지 않는다
            const inFixedPhrase = (name) => {
                const parts = norm(name).split(' ').filter(Boolean);
                if (!parts.length) return false;
                return parts.every(p => fixedToks.some((t, i) => fixedUsed[i] && norm(t) === p));
            };
            //   [냐냐 요청] 어느 낱말인지는 AI 에게 대놓고 묻는다 — wordsAdded (2026-09-10).
            //     예전엔 고친 문장의 토막을 훑어 짐작했는데 두 가지가 샜다:
            //     ① 내가 쓴 낱말의 성 변형까지 딴 낱말로 봤다 — 'caro'(비싼)를 'cara' 로 고쳐준 것을
            //        'la cara'(얼굴)로 잡아 −2 를 줬다. 정작 caro 는 따로 0점이 매겨져 있었다.
            //     ② 같은 철자로 품사만 다르게 등록된 낱말이 23개인데 품사를 안 넘겨서 동전 던지기였다
            //        ('complejo' 는 el complejo(단지·명사)와 complejo(복잡한·형용사)가 둘 다 있다).
            //     AI 목록에는 품사가 붙어 오고, '내 낱말의 변형인지 진짜 새 낱말인지' 도 AI 가 가른다.
            //   ⚠️ 옛 응답에는 이 칸이 없다 — 그때만 예전 훑기로 돌아간다. 빈 배열은 '없다' 로 믿는다.
            const missedOne = (name, pos) => {
                const k = norm(name);
                if (!k || k.length < 3) return;
                if (mineFlat.includes(' ' + k + ' ')) return;      // 내가 쓴 것은 위에서 매겼다
                if (inFixedPhrase(name)) return;                    // ③-b 에서 표현으로 매겼다
                if (typeof AI_FUNCTION_WORDS !== 'undefined' && AI_FUNCTION_WORDS.has(k)) return;
                const w = resolve(name, pos);
                if (!w || done.has(w.id)) return;
                if (FUNC_POS.has(String(w.pos || '').toLowerCase())) return;
                //   [냐냐 지적] 비슷한 뜻의 다른 낱말로 바꿔 쓴 것은 '못 떠올린 것' 이 아니다 (2026-10-03).
                //   "¿Te parece también?" 을 AI 가 "¿tú también lo piensas?" 로 고치자 pensar 가 −2 였다 —
                //   냐냐님은 parecer(~라고 생각한다)로 같은 뜻을 말했다. rizo(곱슬)→arroz(쌀) 처럼 뜻이 다른
                //   낱말을 잘못 고른 것과 다르다. 내가 쓴 낱말 중 '고쳐짐(0)' 이 된 같은 품사의 낱말과
                //   뜻이 겹치면 −2 대신 0 으로 둔다.
                const swappedFrom = aiLastEsKoWords.find(e => e && e.noScore && !e.missed && !e.added && e.word
                    && e.word.id !== w.id
                    && String(e.word.pos || '').toLowerCase() === String(w.pos || '').toLowerCase()
                    && koMeaningsOverlap(e.word.meaning, w.meaning));
                if (swappedFrom) {
                    push(w, false, false);                         // 0 — 바꿔 쓴 것
                    const e0 = aiLastEsKoWords[aiLastEsKoWords.length - 1];
                    if (e0 && e0.word.id === w.id) e0.swappedFrom = swappedFrom.word.word;
                    return;
                }
                push(w, false, true);                              // −2
                const e = aiLastEsKoWords[aiLastEsKoWords.length - 1];
                if (e && e.word.id === w.id) e.missed = true;
            };
            //   [냐냐 지적] 고친 문장에 활용형으로 들어간 동사를 놓쳤다 (2026-09-14).
            //     ponerse 를 vestirse 로 고쳐줬는데 vestirse 가 화면에 아예 안 나왔다.
            //     AI 는 원형(vestirse)으로 알려주는데 문장에 있는 건 활용형(vistiéndose)이라,
            //     아래 '지어낸 낱말인가' 검사(글자 그대로 있나)에 걸려 통째로 버려지고 있었다.
            //     그래서 고친 문장의 토막이 가리키는 단어장 항목을 미리 모아두고 그것도 같이 본다.
            const fixedWordIds = new Set();
            fixedToks.forEach(tok => { const w = resolve(tok, ''); if (w) fixedWordIds.add(w.id); });
            const reallyInFixed = (name, pos) => {
                if (fixedFlat.includes(' ' + norm(name) + ' ')) return true;
                const w = resolve(name, pos);
                return !!(w && fixedWordIds.has(w.id));
            };
            const added = (feedback && Array.isArray(feedback.wordsAdded)) ? feedback.wordsAdded : null;
            if (added) {
                added.forEach(raw => {
                    const cut = String(raw || '').split('|');
                    const name = cut[0].trim();
                    if (!name) return;
                    const pos = (cut[1] || '').trim().toLowerCase();
                    //   지어낸 낱말은 버린다 — 고친 문장에 진짜로 있어야 한다 (활용형까지 본다)
                    if (!reallyInFixed(name, pos)) return;
                    missedOne(name, pos);
                });
            } else {
                fixedToks.forEach((tok, i) => { if (!fixedUsed[i]) missedOne(tok, ''); });
            }
            // ④-b [냐냐 요청] AI 가 고친 문장에 넣은 **기능어**도 0 점으로 보여준다 (2026-09-14).
            //   냐냐님 말씀 — "내가 안 쓰고 ai가 문장 수정해줄 때 쓴 단어들 0점으로 일단 다 넣어줄래?
            //   예를들면 para, vestirse". 화면에 por → para 로 고쳐줬는데 por 만 0 점으로 남고
            //   para 는 아무 데도 없었다.
            //   기능어를 빼둔 건 −2 를 줄줄이 붙이지 않으려던 것이라, 점수를 안 주는 지금은 뺄 이유가 없다.
            //   ⚠️ 점수는 0 이다 — 내용어(−2)와 달리 '알면서 못 꺼낸 것' 으로 치지 않는다 (냐냐님 결정).
            //   ⚠️ AI 목록(wordsAdded)으로는 못 받는다. 지시문이 '관사·전치사·대명사는 빼라' 고
            //      못박아 뒀기 때문이다. 그래서 여기서만 코드가 고친 문장을 직접 훑는다.
            //   ⚠️ 단어장에 등록된 것만 나온다 — 칩을 누르면 그 단어가 열려야 하기 때문이다.
            fixedToks.forEach((tok, i) => {
                const k = norm(tok);
                if (!k) return;
                if (fixedUsed[i]) return;                       // ③-b 에서 표현으로 매겼다
                if (mineFlat.includes(' ' + k + ' ')) return;   // 내가 쓴 것은 위에서 매겼다
                const w = resolve(tok, '');
                if (!w || done.has(w.id)) return;
                const isFunc = (typeof AI_FUNCTION_WORDS !== 'undefined' && AI_FUNCTION_WORDS.has(k))
                    || FUNC_POS.has(String(w.pos || '').toLowerCase());
                if (!isFunc) return;                            // 내용어는 위 missedOne 이 맡는다
                push(w, false, false);                          // 0 — 보여만 준다
                const e = aiLastEsKoWords[aiLastEsKoWords.length - 1];
                if (e && e.word.id === w.id) e.added = true;
            });
            // [냐냐 요청] 점수 묶음으로 보여준다 — +2 쫙, 0 쫙, −2 쫙 (2026-09-04).
            //   묶음과 순서는 여기서 한 번만 정한다(groupDelta). 칩을 눌러 점수를 바꿔도
            //   자리를 안 옮긴다 — 옮기면 누를 때마다 줄이 튀어서 서식이 이랬다저랬다 한다.
            aiLastEsKoWords.sort((a, b) => (b.delta - a.delta) || String(a.word.word || '').localeCompare(String(b.word.word || ''), 'es'));
            aiLastEsKoWords.forEach(e => { e.groupDelta = e.delta; });
        }

        // ============================================================
        // [냐냐 요청] 미션이 내준 목표 단어 (2026-09-03). 문법 규칙 표와 같은 모양으로 간다:
        //     제대로 씀            → +2  (단어 훑기가 이미 준다)
        //     썼는데 틀림          → −2  (단어 훑기가 이미 준다)
        //     안 쓰고 우회, 문장 맞음 → 0   (패스 — 다른 말로 뜻을 살렸으면 그건 실력이다)
        //     안 쓰고 우회, 문장 틀림 → −2  ← 여기만 새로 붙인다
        //   ⚠️ 문장 자체를 오답 처리하지는 않는다. 예전에 '지정 단어를 안 썼다' 는 이유로
        //      맞은 문장을 틀렸다고 하던 걸 고친 적이 있다 — 그 규칙은 그대로다.
        // ============================================================
        // [냐냐 요청] '목표 단어를 안 쓰고 문장도 틀렸으면 −2' 는 없앴다 (2026-09-08).
        //   목표 단어 자체가 사라져서 부를 데가 없다. applyMissionTargetWordScore 삭제.

        //   [냐냐 요청] 문법을 제대로 썼을 때 주는 점수는 모드마다 다르다.
        //     한→스 랜덤 미션 / 질문에 답하기 / 내 예문 연습 = +2
        //     스→한 자유 작문 = +1 (아는 문법을 골라 쓰는 거라 절반)
        //     틀리게 쓴 경우는 어디서든 −2.
        //   ok = 제대로 썼나 / canMove = 복습 배너로 시작한 그 미션인가
        // [냐냐 기준 2026-09-07] 틀리면 어디서든 한 칸 뒤로 간다 — 단어와 똑같이.
        //   앞으로 가는 건 여전히 복습 미션에서만이다 (아무 데서나 나가면 너무 빨리 졸업한다).
        //   하루에 한 칸만 물리는 건 grammarReviewDemote 가 막아준다.
        function applyGrammarCurve(id, ok, canMove) {
            if (ok) {
                if (canMove && typeof grammarReviewAdvance === 'function') grammarReviewAdvance(id);
                return;                                   // 복습 밖에서 잘 쓴 건 점수만
            }
            //   [냐냐 요청] 복습 안에서 틀린 건 오늘 몫을 푼 것이니 줄에서 빼고,
            //   밖에서 틀린 건 오늘 줄에 남긴다 (2026-09-21, 단어·관용구와 같은 잣대).
            //   ⚠️ 틀린 쪽에서 canMove 는 곧 '복습 줄 안'이다 — 배너가 지목한 노트(reviewId)이거나
            //      오늘 복습 줄의 다른 노트(inQueue)일 때만 켜진다. 'dueToday' 는 제대로 썼을 때만 붙는다.
            if (typeof grammarReviewDemote === 'function') grammarReviewDemote(id, !!canMove);
        }

        // ============================================================
        // [냐냐 요청] 근거 확인 — AI 가 문법 노트를 짚을 때 '문장의 어느 조각 때문인지'를 같이 받는다.
        //   그 조각이 냐냐님 문장에도, 고친 문장에도 없으면 그 노트는 버린다(점수도 곡선도 없음).
        //   제목만 보고 아무 문장에나 갖다 붙이던 것을 코드로 막는 장치다.
        //   ⚠️ AI 가 형식을 통째로 무시하고 제목만 보내면 확인을 끈다 — 안 그러면 문법 점수가 전부 사라진다.
        // ============================================================
        function aiStripTags(html) {
            return String(html || '').replace(/<[^>]*>/g, ' ');
        }
        // 비교용으로 악센트·대소문자·문장부호를 지운다 (ñ 은 NFD 에서 n 으로 풀려 양쪽 다 같아진다)
        function grammarEvidenceNorm(s) {
            return String(s || '')
                .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
                .toLowerCase()
                .replace(/[^a-z0-9 ]+/g, ' ')
                .replace(/\s+/g, ' ').trim();
        }
        //   문장을 따로따로 담는다 — 이어 붙이면 '내 문장 끝 + 고친 문장 앞'이 한 조각처럼 걸린다
        function grammarEvidenceHaystack(feedback) {
            const f = feedback || {};
            return [f.originalMarked, f.correctedText, f.userText]
                .map(x => grammarEvidenceNorm(aiStripTags(x))).filter(Boolean);
        }
        // 조각이 문장에 있나. '...' 은 사이가 벌어진 규칙(más ... que)이라 한 문장 안에서 순서만 맞으면 인정
        function grammarEvidenceFound(ev, hays) {
            const parts = String(ev || '').replace(/…/g, '...').split('...')
                .map(x => grammarEvidenceNorm(x)).filter(Boolean);
            const list = Array.isArray(hays) ? hays : [hays];
            if (!parts.length || !list.length) return false;
            return list.some(hay => {
                if (!hay) return false;
                let from = 0;
                for (const part of parts) {
                    const at = hay.indexOf(part, from);
                    if (at < 0) return false;
                    from = at + part.length;
                }
                return true;
            });
        }

        // ============================================================
        // [냐냐 요청] 동사 꼴로 노트를 같이 짚는다 (2026-09-04).
        //   왜: AI 는 한 문장이 노트 둘을 동시에 쓰면 하나만 고른다 — 'estoy pidiendo' 를
        //   현재분사로만 보고 현재진행은 빠뜨렸다. 프롬프트에 그 예문을 그대로 적어뒀는데도 그렇다.
        //   예전엔 AI 가 노트마다 뽑아준 '신호' 로 형제를 이었는데 그건 걷어냈다.
        //   대신 앱이 이미 가진 것으로 판다 — 단어장의 동사 활용표다.
        //     ① 문장이 어떤 동사 꼴을 썼는지는 등록된 활용형·규칙형 계산으로 알아낸다
        //     ② 그 꼴을 가르치는 노트는 '제목과 표 제목' 으로 찾는다 (본문은 안 본다 —
        //        현재분사 노트가 '과거분사는 수동적' 이라고 대조로 적어둬서 과거분사 노트로도 잡혔다)
        //   현재진행·현재완료처럼 두 조각으로 된 꼴은 조각이 다 있을 때만 친다.
        //   시제를 새로 배워 노트를 만들면 이름만 맞으면 저절로 걸린다 — 손댈 것이 없다.
        // ============================================================
        const VERB_FORM_NOTE_NAMES = {
            presente:      ['직설법 현재', '현재시제', 'presente'],
            indefinido:    ['부정과거', '단순과거', 'indefinido'],
            imperfecto:    ['불완료과거', 'imperfecto'],
            futuro:        ['미래', 'futuro'],
            condicional:   ['조건법', 'condicional'],
            subjPresente:  ['접속법 현재', 'subjuntivo'],
            subjImperfecto:['접속법 불완료'],
            imperativo:    ['명령법', 'imperativo'],
            gerundio:      ['현재분사', 'gerundio'],
            participio:    ['과거분사', 'participio'],
            // [냐냐 요청] 두 조각짜리는 이름을 넓게 잡는다 (2026-09-10).
            //   앱의 시제 목록에는 없다 (estar+현재분사, haber+과거분사라 따로 안 둔다).
            //   예전엔 '현재진행'·'현재완료' 만 적어놔서, 과거완료·미래진행 노트를 만드시면
            //   여기 이름을 손으로 더해야 걸렸다. '진행'·'완료' 만 보면 저절로 걸린다 —
            //   어느 시제인지는 아래 noteAuxTense 가 노트에 적힌 구조로 가른다.
            //   ⚠️ '불완료과거' 에 든 '완료' 는 빼야 한다. 그래서 앞 글자가 '불' 이면 안 친다.
            progresivo:    [/진행/, 'progresivo'],
            perfecto:      [/(^|[^불])완료/, 'perfecto']
        };
        // 그 꼴을 '가르치는' 노트. 제목과 표 제목만 본다.
        //   auxTenses 를 주면 '보조동사가 무슨 시제로 왔나' 까지 맞아야 인정한다 (noteAuxTense 참고).
        function notesTeachingVerbForm(key, notes, auxTenses) {
            const names = VERB_FORM_NOTE_NAMES[key] || [];
            if (!names.length) return [];
            return (notes || []).filter(t => {
                //   [냐냐 지적] 제목만 본다 (2026-10-06). 예전엔 표 제목까지 봐서, 날씨 노트의 표 '현재형 vs 현재진행 (llover · nevar)'
                //   때문에 날씨 노트가 '현재진행을 가르치는 노트' 가 됐다 — 'estoy yendo al café' 에 날씨 +1.
                //   같은 까닭으로 날씨 노트가 '시제 노트' 로 몰려 표 칸 훑기(hace calor)에서도 빠져 있었다.
                //   재보니 표 제목으로만 걸리던 노트는 날씨 하나뿐이었다.
                const head = String(t.title || '').toLowerCase();
                const hit = names.some(n => (n instanceof RegExp) ? n.test(head) : head.includes(String(n).toLowerCase()));
                if (!hit) return false;
                if (!auxTenses) return true;
                const need = noteAuxTense(t);
                if (!need) return true;                       // 구조를 안 적어두셨으면 예전처럼 다 인정
                const got = auxTenses[need.verb];
                return !got || got === need.tense;            // 시제를 못 알아냈으면 벌하지 않는다
            });
        }
        // ============================================================
        // [냐냐 요청] 노트에 적어둔 구조에서 '보조동사의 시제' 를 읽는다 (2026-09-10).
        //   냐냐님이 짚으셨다 — "내용에 estar(현재) haber(현재) 이렇게 썼는데도 안 돼?"
        //   맞는 말씀이다. 노트 글에 이렇게 적혀 있다:
        //     현재완료 → '1. 구조 : Haber(현재) + P.P'
        //     현재진행 → '구조 : estar(현재) + gerundio(현재분사)'
        //   예전엔 코드가 활용표만 보고 이 줄을 안 읽어서, 'Estaba comiendo'(과거진행) 도
        //   'Había comido'(과거완료) 도 현재진행·현재완료 노트로 잡혔다.
        //   이제 이 줄을 읽어 보조동사 시제가 맞을 때만 인정한다.
        //   ⚠️ 보는 원형은 estar·haber 둘뿐이다 — 짜임을 만드는 게 이 둘이라서다.
        //      그래야 'gerundio(현재분사)' 같은 딴 괄호를 구조로 오해하지 않는다.
        //   새 시제를 배워 노트를 만들 땐 구조만 적으면 된다 — 코드는 안 고쳐도 된다.
        //     ej. 과거완료 노트에 'Haber(불완료과거) + P.P' 라고 적으면 había 일 때만 걸린다.
        // ============================================================
        const AUX_TENSE_WORDS = [        // 긴 것부터 — '불완료과거' 가 '과거' 에 먼저 먹히면 안 된다
            ['접속법 불완료과거', 'subjImperfecto'], ['접속법 현재', 'subjPresente'],
            ['불완료과거', 'imperfecto'], ['부정과거', 'indefinido'], ['단순과거', 'indefinido'],
            ['조건법', 'condicional'], ['현재', 'presente'], ['미래', 'futuro']
        ];
        function noteAuxTense(note) {
            if (!note) return null;
            const blocks = (typeof getNoteBlocks === 'function') ? getNoteBlocks(note) : (note.blocks || []);
            const text = blocks.filter(b => b && b.type !== 'table' && b.html)
                .map(b => (typeof richTextToPlain === 'function') ? richTextToPlain(b.html) : '')
                .join(' ');
            const m = text.match(/\b(haber|estar)\s*\(\s*([^)]{1,20}?)\s*\)/i);
            if (!m) return null;
            const inside = m[2];
            const found = AUX_TENSE_WORDS.find(([w]) => inside.indexOf(w) >= 0);
            return found ? { verb: m[1].toLowerCase(), tense: found[1] } : null;
        }
        // ============================================================
        // [냐냐 지적] 시제 노트는 표 칸으로 판단하지 않는다 (2026-09-10).
        //   냐냐님이 현재완료 노트에 'este fin de semana'·'hace mucho' 같은 시간부사구를 적어두셨다.
        //   그런데 그 부사구는 현재완료 전용이 아니다 — 어느 시제에나 붙는 곁다리다.
        //   실데이터로 재보니 현재완료를 한 번도 안 쓴 문장 여섯이 현재완료 노트에 걸렸다:
        //     'Este fin de semana voy a pasear.'(현재) · 'Hace mucho calor hoy.'(날씨)
        //   칸 훑기는 원래 '닫힌 목록' 노트를 위한 장치다 — 지시사·숫자·요일·날씨처럼
        //   그 낱말이 나오면 곧 그 문법인 것들. 시제 노트는 그런 목록이 아니고,
        //   대신 동사 꼴 잇기라는 더 확실한 장치를 이미 갖고 있다. 그쪽만 믿는다.
        //   ⚠️ 색인 자체(buildNoteCellIndex)는 그대로 둔다 — '단어 등록 추천에서 빼기'가 같은
        //      색인을 쓰는데, 거기선 노트 표에 적힌 낱말이면 시제 노트든 아니든 익히는 중인 게 맞다.
        //      그래서 빼는 것은 '이 문장이 이 노트를 썼나' 를 보는 채점 자리에서만 한다.
        // ============================================================
        function isVerbFormNote(note) {
            if (!note) return false;
            return Object.keys(VERB_FORM_NOTE_NAMES)
                .some(k => (notesTeachingVerbForm(k, [note]) || []).length > 0);
        }

        // 단어장의 동사 활용형을 '꼴 → 시제키' 로 한 번에 펴둔다 (등록된 것 + 규칙형 계산)
        function buildVerbFormIndex() {
            const idx = new Map();     // 정규화한 꼴 → Set(시제키)
            const lemma = new Map();   // 정규화한 꼴 → 원형(정규화)
            const nonVerb = new Set(); // 단어장에 동사 아닌 품사로 등록된 꼴 (단·복수까지)
            const exact = new Map();   // 악센트까지 남긴 꼴 → Set(시제키) — tarde 와 tardé 를 가른다
            if (typeof vocabulary === 'undefined') return { idx, lemma, nonVerb, exact };
            const nz = (x) => (typeof normalizeSpanishAnswer === 'function')
                ? normalizeSpanishAnswer(x) : String(x || '').toLowerCase().trim();
            const nzExact = (x) => (typeof normalizeSpanishAnswer === 'function')
                ? normalizeSpanishAnswer(x, true) : String(x || '').toLowerCase().trim();
            const put = (form, key, inf) => {
                const f = nz(form);
                if (!f) return;
                if (!idx.has(f)) idx.set(f, new Set());
                idx.get(f).add(key);
                if (inf && !lemma.has(f)) lemma.set(f, nz(inf));
                const e = nzExact(form);
                if (!exact.has(e)) exact.set(e, new Set());
                exact.get(e).add(key);
            };
            // [냐냐 지적] 'las comidas'(음식)를 comer 의 과거분사로 잡았다 (2026-09-04).
            //   규칙형 계산이 comido → comida/comidos/comidas 를 다 넣는데, comida 는 단어장에
            //   명사로도 등록돼 있다. 명사로 등록된 꼴은 과거분사 후보에서 뺀다.
            //   ⚠️ 성 변형(comida→comido)은 넣지 않는다 — 진짜 과거분사까지 막아버린다. 단·복수만.
            vocabulary.forEach(v => {
                if (v.pos === 'verb') return;
                const k = nz(String(v.word || '').replace(/^(el|la|los|las|un|una|unos|unas)\s+/i, ''));
                if (!k) return;
                nonVerb.add(k); nonVerb.add(k + 's'); nonVerb.add(k + 'es');
            });
            // [냐냐 지적] 재귀동사의 현재분사는 'secándose' 하나로만 저장돼 있는데, 문장에서는
            //   인칭마다 대명사가 바뀐다 (secándome·secándote·secándonos). 대명사를 뗀 어간과
            //   인칭별 꼴을 같이 넣어둔다 — 어간은 -ando/-iendo/-yendo·-ar/-er/-ir 로 끝날 때만 나온다.
            const putEnclitic = (form, key, inf) => {
                if (typeof fvbfEncliticBases !== 'function') return;
                fvbfEncliticBases(nz(form)).forEach(b => {
                    put(b, key, inf);
                    ['me', 'te', 'se', 'nos', 'os'].forEach(pr => put(b + pr, key, inf));
                });
            };
            vocabulary.forEach(v => {
                if (v.pos !== 'verb') return;
                const inf = String(v.word || '').trim();
                const tenses = verbTensesOf(v);
                Object.keys(tenses).forEach(tk => {
                    const forms = tenses[tk] || {};
                    Object.keys(forms).forEach(pk => {
                        put(forms[pk], tk, inf);
                        putEnclitic(forms[pk], tk, inf);
                        // 등록해 둔 과거분사도 형용사처럼 성·수가 붙는다 (escrito → escrita/escritos/escritas).
                        //   규칙형 계산 쪽은 이미 이렇게 하고 있었다 — 등록형만 빠져 있었다.
                        if (tk !== 'participio') return;
                        const f = String(forms[pk] || '').trim();
                        if (!/o$/.test(f)) return;
                        const st = f.slice(0, -1);
                        ['a', 'os', 'as'].forEach(sfx => put(st + sfx, 'participio', inf));
                    });
                });
                // 안 채워둔 시제라도 규칙형이면 계산해서 넣는다 (현재분사·과거분사만 — 계산이 확실한 둘)
                const bare = inf.replace(/se$/i, '');
                if (typeof regularGerundioForm === 'function') {
                    put(regularGerundioForm(inf), 'gerundio', inf);
                    putEnclitic(regularGerundioForm(inf), 'gerundio', inf);
                }
                if (typeof regularParticipioForm === 'function') {
                    const pa = regularParticipioForm(bare);
                    if (pa) {
                        put(pa, 'participio', inf);
                        // 과거분사는 형용사처럼 성·수가 붙는다 (escrito/escrita/escritos/escritas)
                        const st = pa.slice(0, -1);
                        ['a', 'os', 'as'].forEach(sfx => put(st + sfx, 'participio', inf));
                    }
                }
            });
            return { idx, lemma, nonVerb, exact };
        }

        // [냐냐 요청] 짜임을 만드는 동사와, 활용표에 없어도 알아봐야 하는 심한 불규칙.
        //   ⚠️ 네 동사(estar·haber·ser·ir)뿐이다 — 늘어나지 않는다.
        //   두 군데가 같이 쓴다: 동사 꼴 알아보기, 그리고 '아직 단어장에 없어요' 추천에서 빼기
        //   ('fue' 를 등록하라고 권한 적이 있다 — ser 의 부정과거가 활용표에 없어서 낱말로 보였다).
        // [냐냐 요청] 시제별로 갈라 둔다 (2026-09-10). 짜임을 만드는 두 동사는 '어느 시제로 왔나' 가
        //   곧 무슨 짜임인가를 말해준다 — estoy+분사는 현재진행, estaba+분사는 과거진행이다.
        //   합쳐 놓으면 둘을 못 가른다. 아래 두 벌은 이 표에서 뽑아 쓴다 (내용은 예전과 같다).
        const AUX_TENSE_FORMS = {
            estar: {
                presente:   ['estoy','estas','esta','estamos','estais','estan'],
                imperfecto: ['estaba','estabas','estabamos','estabais','estaban'],
                indefinido: ['estuve','estuviste','estuvo','estuvimos','estuvisteis','estuvieron'],
                futuro:     ['estare','estaras','estara','estaremos','estareis','estaran'],
                condicional:['estaria','estarian']
            },
            haber: {
                presente:   ['he','has','ha','hemos','habeis','han'],
                imperfecto: ['habia','habias','habiamos','habiais','habian'],
                futuro:     ['habre','habras','habra','habremos','habreis','habran'],
                condicional:['habria','habrian']
            }
        };
        //   꼴 → 시제키 (보조동사별). 'esta' 처럼 겹치는 꼴이 있어도 예전과 똑같이 다룬다.
        const AUX_FORM_TENSE = { estar: new Map(), haber: new Map() };
        Object.keys(AUX_TENSE_FORMS).forEach(v => {
            Object.keys(AUX_TENSE_FORMS[v]).forEach(tk => {
                AUX_TENSE_FORMS[v][tk].forEach(f => { if (!AUX_FORM_TENSE[v].has(f)) AUX_FORM_TENSE[v].set(f, tk); });
            });
        });
        const ESTAR_FORMS = new Set(AUX_FORM_TENSE.estar.keys());
        const HABER_FORMS = new Set(AUX_FORM_TENSE.haber.keys());
        //   ser 와 ir 은 부정과거가 글자까지 똑같다 (fui/fue/fueron …)
        const SER_IR_FORMS = new Set(['soy','eres','es','somos','sois','son',
            'era','eras','eramos','erais','eran',
            'fui','fuiste','fue','fuimos','fuisteis','fueron',
            'sere','seras','sera','seremos','sereis','seran','seria','serian',
            'voy','vas','va','vamos','vais','van',
            'iba','ibas','ibamos','ibais','iban']);
        const IRREGULAR_AUX_FORMS = new Set([...ESTAR_FORMS, ...HABER_FORMS, ...SER_IR_FORMS]);

        // 문장이 쓴 동사 꼴 → { 시제키: 근거 낱말 }
        function detectVerbFormsInText(text, corrected) {
            const out = new Map();
            if (!text) return out;
            const nz = (x) => (typeof normalizeSpanishAnswer === 'function')
                ? normalizeSpanishAnswer(x) : String(x || '').toLowerCase().trim();
            const toks = String(text).replace(/<[^>]*>/g, ' ').split(/[^\p{L}\p{N}]+/u).filter(Boolean);
            const { idx, lemma, nonVerb, exact } = buildVerbFormIndex();
            const mark = (key, ev) => { if (!out.has(key)) out.set(key, ev); };
            // ============================================================
            // [냐냐 확인] 'regalo'(선물)가 부정과거 +1 을 받았다 (2026-11-01).
            //   악센트를 떼고 찾아서 regaló 로 읽혔다. 첨삭 300개를 재보니 tarde(tardé) 9번·
            //   trabajo(trabajó) 6번·calle(callé) 4번·frío(frió) 3번이 같은 식으로 시제에 걸려 있었다.
            //   시제(활용표)는 이제 악센트까지 같은 꼴만 인정한다.
            //   단, 악센트를 빠뜨리고 쓰신 것은 살린다 — AI 가 그 낱말의 악센트만 고쳐줬으면
            //   ('desperto' → 'despertó') 뜻한 꼴은 고친 쪽이다.
            //   ⚠️ 글자가 똑같아 못 가르는 둘은 코드가 안 정하고 AI 판정에 맡긴다:
            //     현재와 같은 꼴 (hablamos·vivimos)  ·  명사로도 등록된 꼴 (vino·traje)
            // ============================================================
            const nzExact = (x) => (typeof normalizeSpanishAnswer === 'function')
                ? normalizeSpanishAnswer(x, true) : String(x || '').toLowerCase().trim();
            const fixedSpell = new Map();   // 악센트 뗀 꼴 → 고친 문장에 적힌 꼴들
            String(corrected || '').replace(/<[^>]*>/g, ' ').split(/[^\p{L}\p{N}]+/u).filter(Boolean).forEach(w => {
                const k = nz(w);
                if (!fixedSpell.has(k)) fixedSpell.set(k, new Set());
                fixedSpell.get(k).add(nzExact(w));
            });
            const meantSpelling = (raw, t) => {
                const mine = nzExact(raw);
                const fx = fixedSpell.get(t);
                return (fx && fx.size === 1 && !fx.has(mine)) ? [...fx][0] : mine;
            };
            const tenseOk = (key, raw, t) => {
                const sp = meantSpelling(raw, t);
                const got = exact.get(sp);
                if (!got || !got.has(key)) return false;
                if (key === 'presente') return true;
                return !got.has('presente') && !(sp === t && nonVerb.has(t));
            };
            let estarTok = '', haberTok = '', gerTok = '', partTok = '';
            //   [냐냐 요청] 보조동사가 '무슨 시제로 왔나' 를 같이 담는다 - 현재진행/과거진행을 가르는 열쇠다
            const auxTenses = {};
            // 진행·완료를 만드는 두 동사는 어느 시제로 와도 알아봐야 한다 (estaba/había …).
            //   둘 다 심한 불규칙이고 활용표에 다 채워져 있으리란 보장이 없어서 글자로도 받아둔다.
            //   ⚠️ 이 목록은 estar·haber 두 동사만이다 — 짜임을 만드는 게 이 둘뿐이라 늘어나지 않는다.
            const bare = (x) => String(x).normalize('NFD').replace(/[̀-ͯ]/g, '');
            const ARTICLES = new Set(['el','la','los','las','un','una','unos','unas','lo']);
            let prevWasHaber = false, prevWasArticle = false;
            toks.forEach(raw => {
                const t = nz(raw);
                if (!t) { prevWasHaber = false; prevWasArticle = false; return; }
                const b = bare(t);
                const keys = idx.get(t);
                //   ⚠️ 과거분사는 여기서 통째로 표시하지 않는다 — 명사 자리인지 아래에서 가려야 한다.
                if (keys) keys.forEach(k => {
                    if (k === 'participio') return;
                    if (k === 'gerundio' || tenseOk(k, raw, t)) mark(k, raw);
                });
                // 현재분사는 어미가 유일하게 안전하다 — 틀리게 쓴 꼴(pediendo)도 여기서 잡힌다.
                const isGer = t.length >= 6 && /(ando|iendo|yendo)$/.test(b);
                if (isGer) { mark('gerundio', raw); if (!gerTok) gerTok = raw; }
                else if (keys && keys.has('gerundio') && !gerTok) gerTok = raw;
                // 과거분사는 어미로는 못 잡는다 (nido·lado·partido 가 다 걸린다) — 활용표로만 본다.
                //   단, 바로 앞이 haber 면 그 자리는 과거분사 자리다. 틀리게 쓴 꼴도 여기서 잡힌다.
                //   [냐냐 지적] 명사 자리는 뺀다 — 단어장에 명사로 등록된 꼴이거나 관사 바로 뒤면
                //   그건 명사다 ('las comidas' = 음식). 과거분사가 형용사로 쓰일 땐 명사 뒤에 온다.
                //   haber 뒤는 예외 없이 과거분사 자리라 그쪽이 이긴다.
                const nounish = nonVerb.has(t) || prevWasArticle;
                const isPart = (prevWasHaber && t.length >= 4 && /(ado|ido|to|cho)$/.test(b))
                    || (!nounish && keys && keys.has('participio'));
                if (isPart) { mark('participio', raw); if (!partTok) partTok = raw; }
                const lem = lemma.get(t);
                if ((lem === 'estar' || ESTAR_FORMS.has(b)) && !estarTok) { estarTok = raw; auxTenses.estar = AUX_FORM_TENSE.estar.get(b) || ''; }
                const isHaber = (lem === 'haber' || HABER_FORMS.has(b));
                if (isHaber && !haberTok) { haberTok = raw; auxTenses.haber = AUX_FORM_TENSE.haber.get(b) || ''; }
                prevWasHaber = isHaber;
                prevWasArticle = ARTICLES.has(b);
            });
            // 두 조각이 다 있을 때만 — 'estoy en casa' 는 현재진행이 아니다
            if (estarTok && gerTok) mark('progresivo', `${estarTok} ${gerTok}`);
            if (haberTok && partTok) mark('perfecto', `${haberTok} ${partTok}`);
            out.auxTenses = auxTenses;      // 목록을 도는 데는 안 끼어든다 (Map 에 얹어 둔 곁가지)
            return out;
        }

        // ============================================================
        // [냐냐 요청] 노트 표에 적힌 낱말이 문장에 그대로 있으면 그 노트를 쓴 것이다 (2026-09-04).
        //   냐냐님이 'Esta fecha de nacimiento…' 를 썼는데 지시형용사 노트가 안 걸렸다.
        //   동사 꼴 잇기는 동사만 보므로 지시사·숫자·요일·날씨처럼 '닫힌 목록' 노트는 AI 만 믿어야 했다.
        //   그런데 그런 노트는 코드가 더 확실히 안다 — 표에 그 낱말이 적혀 있으니까.
        //   조건 넷을 다 넘어야 인정한다 (실데이터 33문장으로 재보니 13건 잡히고 헛짚음 0):
        //     ① 표 칸이 한 낱말        — 네 글자 이상. 구는 아래의 따로 된 잣대로 본다
        //     ② 네 글자 이상            — dar·por·las 는 아무 문장에나 걸린다 (3글자로 낮추면 실제로 걸렸다)
        //     ③ 그 노트에만 있는 낱말   — 두 노트가 나눠 가진 낱말은 어느 쪽인지 못 가른다
        //     ④ 악센트까지 똑같이       — esta(이것) 와 está(estar) 는 다른 말이다
        // ============================================================
        // 표 이름이 '<동사>와 같이 쓰이는 …' 이면 그 동사를 돌려준다 (없으면 빈 글자).
        //   냐냐님이 표 이름을 그렇게 적으신다: 'hacer 와 같이 쓰이는 명사' · 'tener와 같이 쓰이는 명사'
        //   · 'estar 와 같이 쓰이는 형용사'. 한글로 적힌 '동사와 함께 쓰이는…' 은 안 걸린다 (원형이 아니라서).
        function cellCaptionVerb(caption) {
            const m = String(caption || '')
                .match(/([A-Za-zÁÉÍÓÚÜÑáéíóúüñ]+(?:ar|er|ir))\s*(?:와|과)?\s*(?:같이|함께)\s*쓰이는/);
            //   원형은 악센트를 떼고 맞춘다 — 문장 쪽 원형(sentenceVerbLemmas)도 뗀 꼴이라서다 (oír → oir)
            return m ? m[1].toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '') : '';
        }
        // ============================================================
        // [냐냐 지적] 'Esta novela, la traducí…' 를 맞다고 했다 (2026-11-08) — traduje 인데.
        //   단어장 활용표엔 traduje 가 제대로 있었다. AI(3.5 Flash)가 놓쳤고, 코드 훑기는 표에 있는 꼴만 알아봐서
        //   표에 없는 틀린 꼴은 그냥 지나갔다.
        //   불규칙 동사를 규칙형으로 쓴 꼴을 코드가 찾아 채점 지시문에 짚어 준다 — 판정은 AI 가 한다 (냐냐님이 1번 고름).
        //   ⚠️ 코드가 직접 고치지 않는 까닭: 찾는 잣대가 헛짚을 수 있다. jugar 의 규칙형 'jugo' 는 '주스' 이기도 하다.
        //      짚어만 주면 AI 가 문장을 보고 걸러 준다.
        //   현재·부정과거만 — 규칙형을 계산할 수 있는 시제가 이 둘이다. ser·ir·estar·haber 는 규칙형이 말이 안 돼서 뺀다.
        // ============================================================
        const SLIP_ENDINGS = {
            presente:   { ar: ['o', 'as', 'a', 'amos', 'áis', 'an'], er: ['o', 'es', 'e', 'emos', 'éis', 'en'], ir: ['o', 'es', 'e', 'imos', 'ís', 'en'] },
            indefinido: { ar: ['é', 'aste', 'ó', 'amos', 'asteis', 'aron'], er: ['í', 'iste', 'ió', 'imos', 'isteis', 'ieron'], ir: ['í', 'iste', 'ió', 'imos', 'isteis', 'ieron'] }
        };
        const SLIP_PERSONS = ['yo', 'tu', 'el', 'nos', 'vos', 'ellos'];
        const SLIP_PERSON_LABEL = { yo: 'yo', tu: 'tú', el: 'él/ella', nos: 'nosotros', vos: 'vosotros', ellos: 'ellos' };
        const SLIP_TENSE_LABEL = { presente: 'present indicative (직설법 현재)', indefinido: 'preterite (부정과거)' };
        const SLIP_SKIP = new Set(['ser', 'ir', 'estar', 'haber']);
        function regularizedVerbSlips(text) {
            if (typeof vocabulary === 'undefined') return [];
            const nz = (x) => (typeof normalizeSpanishAnswer === 'function') ? normalizeSpanishAnswer(x) : String(x || '').toLowerCase().trim();
            //   악센트 뗀 꼴 → 쓰신 그대로의 꼴 (지시문에는 쓰신 글자로 보여 준다: traduci 가 아니라 traducí)
            const toks = new Map();
            (String(text || '').toLowerCase().normalize('NFC').match(/[a-záéíóúüñ]+/g) || []).forEach(raw => {
                const k = nz(raw);
                if (k.length >= 4 && !toks.has(k)) toks.set(k, raw);
            });
            if (!toks.size) return [];
            let index = null;
            try { index = buildVerbFormIndex(); } catch (e) { return []; }
            const bare = (s) => String(s || '').trim().toLowerCase().normalize('NFC').replace(/^(me|te|se|nos|os)\s+/, '');
            const slips = new Map();   // 틀린 꼴(악센트 뗀) → 짚을 말
            vocabulary.forEach(v => {
                if (v.pos !== 'verb') return;
                const inf = bare(v.word).replace(/se$/, '');
                const plain = inf.replace(/[áéíóú]/g, ch => 'aeiou'['áéíóú'.indexOf(ch)]);
                if (/\s/.test(plain) || SLIP_SKIP.has(plain)) return;
                const stem = plain.slice(0, -2), type = plain.slice(-2);
                const tenses = verbTensesOf(v);
                Object.keys(SLIP_ENDINGS).forEach(tk => {
                    const forms = tenses[tk], end = SLIP_ENDINGS[tk][type];
                    if (!forms || !end || !stem) return;
                    SLIP_PERSONS.forEach((pk, i) => {
                        const right = bare(forms[pk]);
                        const wrong = nz(stem + end[i]);
                        if (!right || nz(right) === wrong) return;      // 그 칸은 규칙형 그대로다
                        if (!toks.has(wrong)) return;
                        if (index.idx.has(wrong) || index.nonVerb.has(wrong)) return;   // 단어장의 다른 맞는 꼴·낱말이다
                        if (!slips.has(wrong)) slips.set(wrong, { form: toks.get(wrong), inf: String(v.word || '').trim(), tense: tk, person: pk, right });
                    });
                });
            });
            return [...slips.values()];
        }
        function aiVerbSlipText(text) {
            const list = regularizedVerbSlips(text);
            if (!list.length) return '';
            return `
            VERB FORM CHECK — taken from the student's own conjugation tables. Check every line below; do not skip it:
${list.map(f => `            - "${f.form}" looks like a REGULAR-pattern ${SLIP_TENSE_LABEL[f.tense]} of "${f.inf}", but ${f.inf} is irregular there: the ${SLIP_PERSON_LABEL[f.person]} form is "${f.right}".`).join('\n')}
            If the student meant that verb in that tense, it is a conjugation error: fix it in correctedText, add a "changes" row for it, set isCorrect=false, and judge the note that teaches that tense as wrongly used. If in this sentence the word is really something else (another word, a name), ignore that line.
`;
        }

        // 문장에 나온 동사들의 원형 (활용표 역추적 + 심한 불규칙 넷은 글자로)
        function sentenceVerbLemmas(raws) {
            const set = new Set();
            const nzs = (x) => (typeof normalizeSpanishAnswer === 'function')
                ? normalizeSpanishAnswer(x) : String(x || '').toLowerCase().trim();
            const bare = (x) => String(x).normalize('NFD').replace(/[̀-ͯ]/g, '');
            let lemma = null;
            try { lemma = buildVerbFormIndex().lemma; } catch (e) { lemma = null; }
            (raws || []).forEach(raw => {
                const t = nzs(raw);
                if (!t) return;
                const l = lemma && lemma.get(t);
                if (l) set.add(l);
                const b = bare(t);
                if (ESTAR_FORMS.has(b)) set.add('estar');
                if (HABER_FORMS.has(b)) set.add('haber');
                if (SER_IR_FORMS.has(b)) { set.add('ser'); set.add('ir'); }
            });
            return set;
        }
        // ============================================================
        // [냐냐 지적] 소유형용사가 안 따라왔다 (2026-09-10).
        //   'con tu perro' 를 쓰셨는데 소유형용사 노트가 안 걸렸다. tu·mi·su 가 두세 글자라
        //   ②(네 글자 이상)에 걸려 색인에서 통째로 빠져 있었다. nuestro·vuestro 만 걸렸다.
        //   ②는 dar·por·las 가 아무 문장에나 걸려서 둔 규칙이라 그냥 낮출 수는 없다 —
        //   낮추면 es·son(시간) · en·con·por·sin(전치사) · dar(역구조) 까지 딸려온다.
        //   그래서 짧은 칸만 조건 둘을 더 넘게 한다:
        //     ③′ 단어장에 어떤 꼴로도 안 닿을 것 — 어휘로 익히는 낱말은 아무 문장에나 나온다.
        //        en·con·por·sin·dar·sed·sol·mes·ya 가 걸러지고, es·son 도 ser 로 역추적돼 걸러진다.
        //     ④′ 관사·인칭대명사가 아닐 것 — los(관사)·yo·tú 는 표의 축 이름이지 그 문법의 표지가 아니다.
        //   남는 것은 열둘뿐이다: mi mis mío tu tus su sus · ese esa eso · dos mil.
        //   실문장 14개로 재보니 제대로 여섯 개 잡히고 헛짚음 0.
        //   ⚠️ 기능어 목록(AI_FUNCTION_WORDS)으로는 못 가른다 — tu·mi 도, en·con 도 다 기능어다.
        // ============================================================
        const SHORT_CELL_SKIP = new Set(['el', 'la', 'los', 'las', 'un', 'una', 'lo', 'al', 'del',
            'yo', 'tú', 'él', 'ella', 'usted', 'ustedes',
            'nosotros', 'nosotras', 'vosotros', 'vosotras', 'ellos', 'ellas']);
        function shortCellOk(k) {
            if (k.length >= 4) return true;
            if (SHORT_CELL_SKIP.has(k)) return false;
            return !(typeof findVocabWordByForm === 'function' && findVocabWordByForm(k));
        }
        let _noteCellIndex = null;   // { words: 낱말→노트id, phrases: 구→노트id, vWords/vPhrases: 동사가 있어야 인정하는 칸 }
        function buildNoteCellIndex(notes) {
            const nz = (x) => String(x || '').toLowerCase().normalize('NFC').trim();
            const owner = new Map();    // 낱말 → 노트id (둘 이상이면 null 로 눌러둔다)
            // [냐냐 지적] 시간 미션을 풀었는데 시간 노트가 안 잡혔다. 한 낱말짜리 칸만 봐서인데,
            //   시간 표현은 'y media' 'en punto' 'de la mañana' 처럼 거의 다 여러 낱말이라
            //   원리상 걸릴 수가 없었다. 구도 같이 색인한다.
            //   4글자 제한을 둔 것은 짧은 낱말(dar·por)이 아무 문장에나 걸려서였는데,
            //   구는 길수록 헛짚기 어려워 같은 걱정이 없다. 대신 낱말 2~5개·글자 6자 이상으로 막는다
            //   ('a las'·'en la' 같은 토막은 떨어진다). 주인이 둘 이상이면 버리는 것은 낱말과 같다.
            const phraseOwner = new Map();
            // ============================================================
            // [냐냐 지적] '¿Cuándo tiempo llevas…?' 에 tener 노트가 걸렸다 (2026-09-10).
            //   'tiempo' 가 tener 표 칸이라서인데, 그 표가 가르치는 건 'tener tiempo'(시간이 있다)
            //   라는 짝이지 'tiempo' 라는 낱말이 아니다. tener 가 없으면 그냥 흔한 명사다.
            //   (같은 이유로 'Hace buen tiempo hoy' 도 tener 노트에 걸리고 있었다)
            //   **노트 제목이 동사를 말하면**('tener'와 같이 쓰이는 명사) 그 노트의 칸은
            //   옛 색인에서 빼고, 동사가 함께 있을 때만 인정하는 칸(vWords)으로만 둔다.
            //   ⚠️ 제목이 주제인 노트(날씨)는 안 건드린다 — 'lluvia'·'nublado' 는 낱말 자체가
            //      그 주제라 동사 없이도 근거가 된다. 'Llueve mucho' 도 그대로 잡힌다.
            //   재보니 이 규칙에 걸리는 노트는 tener 하나뿐이다.
            // ============================================================
            const verbTitled = new Set();
            (notes || []).forEach(t => {
                const bare = String(t.title || '').replace(/['"‘’“”]/g, ' ');
                if (cellCaptionVerb(bare)) verbTitled.add(t.id);
            });
            (notes || []).forEach(t => {
                if (verbTitled.has(t.id)) return;     // 제목이 동사를 말하는 노트는 vWords 로만 본다
                const seen = new Set();
                (typeof noteSpanishCells === 'function' ? noteSpanishCells(t) : []).forEach(c => {
                    const k = nz(c);
                    if (/^[a-záéíóúüñ]{2,}$/.test(k)) {
                        if (!shortCellOk(k)) return;      // 짧은 칸은 조건 둘을 더 넘어야 한다
                        if (seen.has(k)) return;
                        seen.add(k);
                        owner.set(k, owner.has(k) ? null : t.id);
                        return;
                    }
                    const words = k.split(/[^a-záéíóúüñ]+/).filter(Boolean);
                    if (words.length < 2 || words.length > 5) return;
                    const key = words.join(' ');
                    if (key.replace(/ /g, '').length < 6 || seen.has(key)) return;
                    seen.add(key);
                    phraseOwner.set(key, phraseOwner.has(key) ? null : t.id);
                });
            });
            const words = new Map();
            owner.forEach((id, k) => { if (id) words.set(k, id); });
            const phrases = new Map();
            phraseOwner.forEach((id, k) => { if (id) phrases.set(k, id); });
            // ============================================================
            // [냐냐 지적] 'Hace mucho calor hoy.' 가 날씨 노트를 안 짚었다 (2026-09-10).
            //   왜: 'calor'·'frío' 가 날씨 노트와 tener 노트에 둘 다 적혀 있어서 ③(그 노트에만
            //   있는 낱말)에 걸려 버려졌다. 'sol' 은 세 글자라 ②에 걸렸다. 하필 가장 흔한 셋이다.
            //   그런데 이건 애매한 낱말이 아니다 — 'hace calor' 면 날씨, 'tengo calor' 면 tener 다.
            //   가르는 열쇠를 냐냐님이 이미 표 이름에 적어두셨다:
            //     날씨 노트 → 'hacer 와 같이 쓰이는 명사'  ·  tener 노트 → 'tener와 같이 쓰이는 명사'
            //   그 동사가 문장에 같이 있을 때만 인정하는 칸으로 따로 색인한다. 동사가 다르니
            //   더는 안 겹치고, 겹칠 걱정이 없으니 짧은 낱말(sol)도 받을 수 있다.
            //   ⚠️ 위의 색인은 손대지 않는다 — 이건 순수하게 '더하기' 다. 지금 잡히는 것은 그대로 잡힌다.
            // ============================================================
            const vWords = new Map(), vPhrases = new Map();
            const vSeen = new Map();     // '원형칸' → 노트id (둘 이상이면 null)
            (notes || []).forEach(t => {
                const blocks = (typeof getNoteBlocks === 'function') ? getNoteBlocks(t) : (t.blocks || []);
                blocks.forEach(b => {
                    if (!b || b.type !== 'table') return;
                    const verb = cellCaptionVerb(b.caption);
                    if (!verb) return;
                    noteSpanishCells({ blocks: [b] }).forEach(c => {
                        const k = nz(c);
                        const parts = k.split(/[^a-záéíóúüñ]+/).filter(Boolean);
                        if (!parts.length || parts.length > 5) return;
                        //   한 낱말은 두 글자부터 받는다 (동사가 함께 있어야 하니 헛짚을 일이 없다)
                        const key = parts.join(' ');
                        if (key.replace(/ /g, '').length < 2) return;
                        const vk = verb + '::' + (parts.length > 1 ? '~' : '') + key;
                        vSeen.set(vk, vSeen.has(vk) ? null : t.id);
                    });
                });
            });
            vSeen.forEach((id, vk) => {
                if (!id) return;
                (vk.indexOf('::~') >= 0 ? vPhrases : vWords).set(vk, id);
            });
            // ============================================================
            // [냐냐 지적] 'Esta mañana me ha sentado mal la leche' 가 역구조동사를 안 짚었다 (2026-09-21).
            //   왜: 칸 글자를 그대로 찾는데, 노트엔 원형 'sentar' 가 적혀 있고 문장엔 'ha sentado' 다.
            //   'me gusta' 류가 잡히던 건 첫 표에 활용형(gusta·gustan)이 적혀 있어서였다.
            //   그래서 **원형 칸은 활용형도 같은 칸으로 친다** — 단어장 활용형 색인이 이미 안다.
            //   ⚠️ 대신 **대명사(me·te·le·nos·os·les·se)가 문장에 있을 때만** 인정한다.
            //      dar·quedar·tocar 처럼 보통 뜻으로도 흔한 동사가 아무 문장에나 걸리기 때문이다
            //      ('¿Qué horas dan clases?' 가 역구조로 잡히던 것). 역구조·재귀는 대명사가 곧
            //      그 문법이라, 조건을 붙이는 게 오히려 그 문법인지를 가려준다.
            //   냐냐님 문장 163개로 재보니: 새로 잡힘 6개(역구조 4·재귀 2), 헛짚음 0.
            //   ⚠️ 원형 칸이 있는 노트는 역구조동사·재귀동사 둘뿐이다 (재보고 넣었다).
            //   ⚠️ 대명사를 안 써서 틀린 문장(Cuesto comer…)은 여기 안 걸린다 — 냐냐님과 그렇게 정했다.
            // ============================================================
            const nzs = (x) => (typeof normalizeSpanishAnswer === 'function')
                ? normalizeSpanishAnswer(x) : nz(x);
            const infOwner = new Map();
            let allInf = null;
            try { allInf = new Set(buildVerbFormIndex().lemma.values()); } catch (e) { allInf = null; }
            if (allInf && allInf.size) {
                (notes || []).forEach(t => {
                    if (verbTitled.has(t.id)) return;      // 제목이 동사를 말하는 노트는 vWords 로만
                    (typeof noteSpanishCells === 'function' ? noteSpanishCells(t) : []).forEach(c => {
                        const k = nzs(c);
                        if (!/^[a-záéíóúüñ]{3,}$/.test(k) || !allInf.has(k)) return;   // 단어장이 아는 원형만
                        infOwner.set(k, infOwner.has(k) ? null : t.id);
                    });
                });
            }
            const lemmaWords = new Map();
            infOwner.forEach((id, k) => { if (id) lemmaWords.set(k, id); });
            return { words, phrases, vWords, vPhrases, lemmaWords };
        }
        //   원형 칸을 열어주는 대명사 — 역구조(간접목적)·재귀 둘 다 여기 든다
        const CLITIC_PRONOUNS = new Set(['me', 'te', 'le', 'les', 'nos', 'os', 'se']);
        //   단어장의 굳은 구 가운데 전치사·접속사로 시작하는 것 (por eso · sin embargo · a veces …) — 칸 훑기에서 그 안 낱말을 가린다
        const FIXED_PHRASE_HEADS = new Set(['por', 'para', 'a', 'al', 'de', 'del', 'en', 'con', 'sin', 'sobre', 'y', 'o', 'ni', 'pero', 'aunque']);
        let _fixedPhrases = null, _fixedPhrasesN = -1;
        function fixedPhraseTokenMask(toks) {
            const mask = new Array(toks.length).fill(false);
            if (typeof vocabulary === 'undefined') return mask;
            if (!_fixedPhrases || _fixedPhrasesN !== vocabulary.length) {
                _fixedPhrasesN = vocabulary.length;
                _fixedPhrases = [];
                vocabulary.forEach(v => {
                    const p = String(v.word || '').toLowerCase().normalize('NFC').replace(/\[[^\]]*\]|\([^)]*\)/g, ' ')
                        .split(/[^a-záéíóúüñ]+/).filter(Boolean);
                    if (p.length >= 2 && p.length <= 4 && FIXED_PHRASE_HEADS.has(p[0])) _fixedPhrases.push(p);
                });
            }
            _fixedPhrases.forEach(p => {
                for (let i = 0; i + p.length <= toks.length; i++) {
                    if (p.every((w, j) => toks[i + j] === w)) for (let j = 0; j < p.length; j++) mask[i + j] = true;
                }
            });
            return mask;
        }
        //   낱말마다 '거리·가게·사람 이름의 일부인가' — 아래 raws 와 차례가 같다.
        //   ⚠️ 대문자만으로는 안 가른다 — 냐냐님이 달·요일을 문장 중간에도 대문자로 쓰신다 ('al tenis Julio').
        //      첨삭 300개를 재보니 대문자만 볼 때 빠지는 건 그 Julio 하나였고 진짜 이름은 없었다.
        const NAME_BEFORE = new Set(['calle', 'avenida', 'plaza', 'paseo', 'barrio', 'carretera',
            'hotel', 'restaurante', 'bar', 'café', 'cafetería', 'tienda', 'farmacia', 'hospital', 'mercado',
            'don', 'doña', 'señor', 'señora']);
        function properNounTokens(text) {
            const s = String(text || '').replace(/<[^>]*>/g, ' ');
            const out = [];
            let prev = '';
            for (const m of s.matchAll(/[\p{L}\p{N}]+/gu)) {
                out.push(NAME_BEFORE.has(prev) && /^\p{Lu}/u.test(m[0]));
                prev = m[0].toLowerCase();
            }
            return out;
        }
        // 문장이 건드린 노트 → { 노트id: 근거 낱말 }
        function detectNoteCellsInText(text, notes) {
            const out = new Map();
            if (!text) return out;
            if (!_noteCellIndex || _noteCellIndex._n !== (notes || []).length) {
                _noteCellIndex = buildNoteCellIndex(notes);
                _noteCellIndex._n = (notes || []).length;
            }
            const nz = (x) => String(x || '').toLowerCase().normalize('NFC').trim();
            const raws = String(text).replace(/<[^>]*>/g, ' ').split(/[^\p{L}\p{N}]+/u).filter(Boolean);
            // 구를 먼저 본다 — 같은 노트가 둘 다 걸리면 긴 쪽이 더 분명한 근거다.
            if (_noteCellIndex.phrases.size) {
                const hay = ' ' + raws.map(nz).join(' ') + ' ';
                _noteCellIndex.phrases.forEach((id, key) => {
                    if (out.has(id)) return;
                    if (hay.indexOf(' ' + key + ' ') >= 0) out.set(id, key);
                });
            }
            //   [냐냐 지적] 원형 칸을 원형 그대로 써도 대명사가 있어야 한다 (2026-09-23).
            //   'Vamos a quedar en la…'(만나기로 하다)가 역구조동사 +1 을 받았다 — 대명사 조건이
            //   활용형(아래)에만 걸리고, 원형 글자가 칸과 똑같으면 여기서 그냥 걸렸다.
            //   '-se' 로 끝나는 원형(levantarse)은 대명사를 제 안에 달고 있으니 그대로 둔다.
            const LW0 = _noteCellIndex.lemmaWords;
            //   [냐냐 확인] 대명사는 그 동사 바로 앞(세 낱말 안)에 있어야 한다 (2026-11-01).
            //   문장 어디에든 있으면 열어줬더니, 상황극처럼 말을 이어 붙인 글에서
            //   '¿Cuánto cuesta?' 가 딴 문장의 me 로 역구조동사 +1 을 받았다. ('me ha sentado' 는 두 칸 앞)
            const cliticNear = (i) => {
                for (let j = Math.max(0, i - 3); j < i; j++) if (CLITIC_PRONOUNS.has(nz(raws[j]))) return true;
                return false;
            };
            //   [냐냐 확인] 이름의 일부는 문법이 아니다 — 'calle Mayor' 가 비교급 +1 을 받았다 (2026-11-01).
            const nameTok = properNounTokens(text);
            //   [냐냐 지적] 'por eso' 의 eso 로 지시사 노트 +1 이 붙었다 (2026-10-06).
            //   단어장에 굳은 표현으로 등록된 '전치사·접속사로 시작하는 구'(por eso · sin embargo · a veces …) 안의 낱말은
            //   한 낱말 칸 훑기에서 뺀다. 'esta mañana' 처럼 지시사로 시작하는 구는 그대로 둔다 — 그건 진짜 지시사다.
            const fixedTok = fixedPhraseTokenMask(raws.map(nz));
            raws.forEach((raw, ri) => {
                const k = nz(raw);
                if (!k || fixedTok[ri] || nameTok[ri]) return;
                const id = _noteCellIndex.words.get(k);
                if (!id || out.has(id)) return;
                if (LW0 && LW0.get(k) === id && !cliticNear(ri) && !/se$/.test(k)) return;
                out.set(id, raw);
            });
            // 표 이름이 동사를 말하는 칸 — 그 동사가 문장에 같이 있을 때만 인정한다.
            //   'hace calor' 는 날씨, 'tengo calor' 는 tener 노트. 겹치는 낱말을 이렇게 가른다.
            const vW = _noteCellIndex.vWords, vP = _noteCellIndex.vPhrases;
            if ((vW && vW.size) || (vP && vP.size)) {
                const verbs = sentenceVerbLemmas(raws);
                if (verbs.size) {
                    const hay = ' ' + raws.map(nz).join(' ') + ' ';
                    vP.forEach((id, vk) => {
                        if (out.has(id)) return;
                        const cut = vk.split('::~');
                        if (!verbs.has(cut[0])) return;
                        if (hay.indexOf(' ' + cut[1] + ' ') >= 0) out.set(id, cut[1]);
                    });
                    vW.forEach((id, vk) => {
                        if (out.has(id)) return;
                        const cut = vk.split('::');
                        if (!verbs.has(cut[0])) return;
                        if (hay.indexOf(' ' + cut[1] + ' ') >= 0) out.set(id, cut[1]);
                    });
                }
            }
            //   원형 칸(역구조·재귀) — 활용형도 같은 칸으로 치되, 대명사가 있을 때만 (위 색인의 설명 참고)
            const LW = _noteCellIndex.lemmaWords;
            if (LW && LW.size && raws.some(r => CLITIC_PRONOUNS.has(nz(r)))) {
                let lemma = null;
                try { lemma = buildVerbFormIndex().lemma; } catch (e) { lemma = null; }
                if (lemma) {
                    const nzs = (x) => (typeof normalizeSpanishAnswer === 'function')
                        ? normalizeSpanishAnswer(x) : nz(x);
                    raws.forEach((raw, ri) => {
                        const l = lemma.get(nzs(raw));
                        if (!l || !cliticNear(ri)) return;
                        const id = LW.get(l);
                        if (id && !out.has(id)) out.set(id, raw);   // 근거는 쓰신 그 활용형으로
                    });
                }
            }
            return out;
        }

        // [냐냐 지적] 복습으로 쳐주는 건 **한→스 미션의 답** 에서만이다 (2026-09-15).
        //   냐냐님 말씀 — "스→한에서 오늘의 복습 문법을 맞추면 복습 개수에서 빠진다."
        //   재현해 보니 정말 그랬다. aiMissionReviewGrammarId 는 한→스 답을 채점할 때만 지워지는데,
        //   복습 미션을 받아놓고 **답을 안 한 채** 다른 탭으로 가면 그 플래그가 살아 있었다.
        //   그 상태로 스→한·질문·예문 어디서 채점하든 복습 줄에 든 문법이 '오늘 복습 끝' 으로
        //   빠지고 칸까지 앞으로 나갔다. 복습을 한 적이 없는데도.
        //   그래서 이 함수를 부르는 쪽이 '이건 한→스 미션의 답이다' 라고 알려줘야만 복습으로 친다.
        function applyEsKoGrammarScores(feedback, notes, okDelta, isMission) {
            const reviewId = isMission
                ? ((typeof aiMissionReviewGrammarId !== 'undefined') ? aiMissionReviewGrammarId : null)
                : null;
            const gainOk = (typeof okDelta === 'number') ? okDelta : GRAMMAR_TRANS_OK;
            aiLastEsKoGrammar = [];
            const list = flattenScoredList(feedback, 'grammarOk', 'grammarBad', 'usedGrammar', 'title', 'usage');
            if (!notes || !notes.length) return;
            if (typeof addGrammarScore !== 'function') return;
            // [냐냐 요청] AI 가 노트를 하나도 안 짚어도 동사 꼴 훑기는 돌린다 (2026-09-04).
            //   문장을 제대로 써서 고칠 데가 없으면 AI 가 문법 목록을 통째로 비워 보내는 일이 있는데,
            //   그때 현재진행을 잘 쓴 것까지 같이 사라졌다. 다만 고친 문장조차 없으면 판단할 근거가 없다.
            if (!list.length && !String((feedback && feedback.correctedText) || '').trim()) return;

            const norm = (s) => String(s || '').toLowerCase().replace(/\s+/g, '');
            const byTitle = new Map();
            notes.forEach(t => byTitle.set(norm(t.title), t));
            //   [냐냐 지적] AI 가 노트 이름 대신 노트 안의 소제목을 이름처럼 보낼 때가 있다 (2026-10-01).
            //   '비교급' 노트의 '최상급' 단락을 보고 '최상급 >> la más elegante' 라고 보내서, 없는 이름으로
            //   버려졌다. 모르는 이름이면 그 말이 글(또는 표 제목)에 들어 있는 노트가 **딱 하나**일 때만
            //   그 노트로 받는다. '전치사' 처럼 여러 노트에 나오는 말은 지금처럼 버린다. 짧은 말(3자 미만)은 안 본다.
            const contentKey = new Map();
            const byContent = (title) => {
                const k = norm(title);
                if (k.length < 3) return null;
                const hits = notes.filter(t => {
                    if (!contentKey.has(t.id)) {
                        const caps = (t.blocks || []).map(b => (b && b.caption) || '').join(' ');
                        contentKey.set(t.id, norm(aiStripTags(noteRichText(t)) + ' ' + caps));
                    }
                    return contentKey.get(t.id).includes(k);
                });
                return hits.length === 1 ? hits[0] : null;
            };

            // '제목 >> 근거 조각' 을 갈라서, 근거가 문장에 실제로 있는 것만 남긴다
            const hay = grammarEvidenceHaystack(feedback);
            // ============================================================
            // [냐냐 지적] 잘 썼다(+2)는 근거가 '내 문장' 에 있어야 한다 (2026-09-10).
            //   냐냐님이 'tengo que es silantro leyendo un libro' 라고 쓰셨고 AI 가 통째로
            //   'hay que leer libros en silencio' 로 고쳤는데, 의무 표현 노트가 +2 를 받았다.
            //   AI 가 근거를 제 고친 문장에서 떠왔기 때문이다 — 'hay que leer' 는 AI 가 쓴 말이다.
            //   냐냐님 말씀 그대로다 — "나 의무 나타내는 표현 틀렸는디".
            //   그래서 +2 쪽만 내 문장으로 근거를 좁힌다. 틀렸다(−2)는 지금처럼 양쪽 다 본다:
            //   무엇으로 고쳤는지를 근거로 대는 게 자연스럽고, 그건 벌이라 후하게 봐도 손해가 없다.
            //   ⚠️ 악센트·대소문자는 grammarEvidenceNorm 이 이미 걷어내므로,
            //      악센트만 고쳐준 경우까지 여기서 떨어지지는 않는다.
            //   ⚠️ 못 찾으면 그냥 버린다(0). −2 로 바꾸지는 않는다 — 우리가 아는 건
            //      'AI 주장에 근거가 없다' 지 '냐냐님이 시도했다가 틀렸다' 가 아니다.
            // ============================================================
            const mineHayOnly = [feedback && feedback.originalMarked, feedback && feedback.userText]
                .map(x => grammarEvidenceNorm(aiStripTags(x))).filter(Boolean);
            const useEvidence = list.some(it => String(it.name || '').includes('>>'));
            const parsed = [];
            list.forEach(item => {                       // AI 가 짚은 만큼 다 반영한다 (개수 제한 없음)
                const cut = String(item.name || '').split('>>');
                const title = cut[0].trim();
                const ev = cut.slice(1).join('>>').trim();
                const note = byTitle.get(norm(title)) || byContent(title);
                if (!note) return;                       // 지어낸 제목은 버린다
                //   잘 썼다는 내 문장에서, 틀렸다는 어느 쪽에서든 근거를 대야 한다
                const where = (item.ok === true) ? mineHayOnly : hay;
                if (useEvidence && !grammarEvidenceFound(ev, where)) return;   // 근거를 못 대면 점수도 없다
                parsed.push({ note, ok: item.ok, ev });
            });
            // [냐냐 요청] AI 가 빠뜨린 '동사 꼴 노트' 를 코드가 채운다 (2026-09-04).
            //   AI 는 한 문장이 노트 둘을 동시에 쓰면 하나만 고른다. 동사 꼴은 단어장 활용표로
            //   코드가 확실히 알아낼 수 있으니, AI 를 기다리지 않고 여기서 잇는다.
            //   맞음/틀림 잣대는 꼴에 따라 다르다:
            //     한 낱말짜리(현재분사·과거분사·각 시제) → 그 낱말이 고친 문장에 그대로 살아남았나.
            //       ('pediendo' 는 고쳐졌으니 현재분사 노트는 틀림)
            //     두 조각짜리(현재진행·현재완료) → 고친 문장에도 그 짜임이 그대로 있나.
            //       (estoy + 현재분사 는 그대로 남았다 — 틀린 건 분사의 철자지 짜임이 아니다)
            if (typeof detectVerbFormsInText === 'function') {
                const COMPOUND = new Set(['progresivo', 'perfecto']);
                //   [냐냐 지적] 'Como muy mucho aspirina … tengo mucho dolor' 처럼 같은 낱말을
                //   두 번 쓰면서 한 번만 틀리는 일이 있다. '고친 문장에 있나' 로만 보면 살아남은 쪽을
                //   보고 +2 를 준다. 그래서 '몇 번 나오나' 로 센다 — 개수가 줄었으면 하나는 고쳐진 것이다.
                const mineHay = grammarEvidenceNorm(aiStripTags(feedback && feedback.originalMarked));
                const fixedHay = grammarEvidenceNorm(aiStripTags(feedback && feedback.correctedText));
                const countIn = (hay, k) => {
                    if (!k) return 0;
                    let n = 0, at = 0;
                    while ((at = (' ' + hay + ' ').indexOf(' ' + k + ' ', at)) >= 0) { n++; at += k.length; }
                    return n;
                };
                const wordSurvived = (ev) => String(ev || '').split(/\s+/).filter(Boolean).every(w => {
                    const k = grammarEvidenceNorm(w);
                    if (!k) return false;
                    const before = countIn(mineHay, k);
                    if (before <= 1) return fixedHay.indexOf(k) >= 0;   // 한 번 썼으면 있나 없나로
                    return countIn(fixedHay, k) >= before;              // 여러 번 썼으면 개수가 안 줄어야
                });
                const fixedForms = detectVerbFormsInText(feedback && feedback.correctedText);
                const already = new Set(parsed.map(x => x.note.id));
                const extra = [];
                const mineForms = detectVerbFormsInText(feedback && feedback.originalMarked, feedback && feedback.correctedText);
                //   보조동사 시제까지 넘긴다 - 'Estaba comiendo'(과거진행)가 현재진행 노트로 새지 않게
                const auxT = mineForms.auxTenses || null;
                //   [냐냐 지적] 두 조각짜리는 **보조동사 조각만** 본다 (2026-09-15).
                //     예전엔 '고친 문장에도 그 짜임이 있나' 로만 봐서, 'Yo ha comido' 를
                //     'Yo he comido' 로 고쳐줘도 짜임(haber+p.p.)은 남았다며 통과시켰다.
                //     현재완료 노트의 핵심이 바로 Haber 활용인데 그걸 틀린 것을 못 잡았다.
                //     분사만 틀린 경우를 봐주려던 원래 뜻은 그대로다 — 'Estoy pediendo' 를
                //     'Estoy pidiendo' 로 고쳐도 보조동사 Estoy 는 살아남으니 현재진행은 통과한다
                //     (틀린 분사 철자는 현재분사 노트가 따로 −2 를 받는다).
                //   ⚠️ ev 의 첫 낱말이 늘 보조동사다. 재귀대명사는 애초에 안 들어온다
                //      ('Se está lavando' → progresivo: 'está lavando').
                const auxOf = (ev) => String(ev || '').trim().split(/\s+/)[0] || '';
                mineForms.forEach((ev, key) => {
                    const ok = COMPOUND.has(key)
                        ? (fixedForms.has(key) && wordSurvived(auxOf(ev)))
                        : wordSurvived(ev);
                    notesTeachingVerbForm(key, notes, auxT).forEach(note => {
                        if (extra.some(e => e.note.id === note.id)) return;
                        if (already.has(note.id)) {
                            // [냐냐 지적] 동사 꼴은 코드가 기계적으로 안다 — 내가 쓴 그 낱말이 고친 문장에
                            //   그대로 살아남았나. AI 판정과 어긋나면 코드를 따른다. 양쪽 다 고친다:
                            //   ① 내림 — 'es hecho' → 'fue hecha' 로 고쳐놓고 근거를 고친 문장에서 떠와 +2 를 줬다.
                            //   ② 올림 — 'es escrita' → 'fue escrita' 인데 과거분사에 −2 를 줬다. 분사는 그대로
                            //      살아남았고 틀린 건 옆의 ser 시제다. 지시문에도 '옆 낱말이 바뀌었다고 그 노트를
                            //      벌하지 마라' 고 적혀 있는데 AI 가 어긴 것이라, 코드가 바로잡는 게 맞다.
                            //   근거도 코드가 찾은 낱말로 바꾼다 — AI 근거는 오류까지 묶어 와서 오해를 부른다.
                            const hit = parsed.find(x => x.note.id === note.id);
                            if (hit && hit.ok !== ok) { hit.ok = ok; hit.ev = ev; }
                            return;
                        }
                        extra.push({ note, ok, ev });
                    });
                });
                // [냐냐 요청] 노트 표의 낱말이 그대로 나온 것도 같은 잣대로 더한다 (지시사·숫자·날씨…).
                detectNoteCellsInText(feedback && feedback.originalMarked, notes).forEach((ev, noteId) => {
                    const note = (notes || []).find(t => t.id === noteId);
                    if (!note || extra.some(e => e.note.id === noteId)) return;
                    if (isVerbFormNote(note)) return;          // 시제 노트는 동사 꼴로만 본다
                    const ok = wordSurvived(ev);
                    if (already.has(noteId)) {
                        // 표 낱말도 같은 잣대 — 그 낱말이 살아남았으면 그 노트는 제대로 쓴 것이다
                        const hit = parsed.find(x => x.note.id === noteId);
                        if (hit && hit.ok !== ok) { hit.ok = ok; hit.ev = ev; }
                        return;
                    }
                    extra.push({ note, ok, ev });
                });
                // [냐냐 지적] '¿…o usas trecia cubierta?' 를 'tercera' 로 고쳐줬는데 서수 노트가 +2 였다.
                //   내가 쓴 문장에는 'primera' 만 있어서 그것만 보고 '잘 썼다' 로 끝났다.
                //   고친 쪽에만 있는 노트 낱말은 '그 문법을 쓰려다 틀린 것' 이다.
                //   ⚠️ 고친 쪽이 한 낱말일 때만 본다. AI 가 짜임을 통째로 바꾼 자리
                //   ('usas' → 'estás usando la')는 내가 시도한 게 아니라 AI 가 넣은 것이라 벌하면 안 된다.
                //   ⚠️ changes 의 from 이 비어 있으면 AI 가 새로 넣은 말이다 — 역시 건드리지 않는다.
                ((feedback && feedback.changes) || []).forEach(ch => {
                    const to = String((ch && ch.to) || '').replace(/<[^>]*>/g, ' ').trim();
                    const from = String((ch && ch.from) || '').replace(/<[^>]*>/g, ' ').trim();
                    if (!to || !from) return;
                    if (to.split(/\s+/).filter(Boolean).length !== 1) return;
                    const hitMap = detectNoteCellsInText(to, notes);
                    hitMap.forEach((word, noteId) => {
                        const note = (notes || []).find(t => t.id === noteId);
                        if (!note || isVerbFormNote(note)) return;   // 시제 노트는 동사 꼴로만 본다
                        const inExtra = extra.find(e => e.note.id === noteId);
                        if (inExtra) { inExtra.ok = false; inExtra.ev = `${from} → ${word}`; return; }
                        const hit = parsed.find(x => x.note.id === noteId);
                        if (hit) { hit.ok = false; hit.ev = `${from} → ${word}`; return; }
                        extra.push({ note, ok: false, ev: `${from} → ${word}` });
                    });
                });
                // ============================================================
                // [냐냐 지적] 'esta' 를 지시형용사로 잘못 읽고 +2 를 줬다 (2026-09-10).
                //   냐냐님이 '¿Dónde esta la casa…?' 라고 쓰셨다 — 'está'(estar)를 악센트 없이 쓰신 것인데,
                //   지시사 노트 표에 'esta'(이~) 칸이 있어서 그 노트가 걸렸다. 글자만 보면 못 가른다.
                //   냐냐님이 짚으셨다 — "왜 몰라? 오타로 수정을 했잖아 AI 가."
                //   맞는 말씀이다. changes 에 'esta → está' 가 그대로 있다.
                //   그래서 이렇게 가른다:
                //     내 근거 낱말이 고쳐졌고, 고친 낱말이 그 노트 것이 아니면 → 그 노트를 쓴 게 아니다 (뺀다)
                //     고친 낱말도 그 노트 것이면                          → 쓰려다 틀린 것 (위에서 −2, 그대로 둔다)
                //   'esta → está' 는 'está' 가 지시사 노트에 없으니 빠지고,
                //   'esa → esta' 는 둘 다 지시사라 −2 로 남는다.
                //   ⚠️ 근거가 딱 그 고쳐진 낱말일 때만 뺀다. 같은 노트가 문장 딴 데서
                //      멀쩡한 낱말로도 걸렸으면 그건 진짜 근거다.
                //   ⚠️ +2 든 −2 든 똑같이 뺀다 — 안 쓴 문법은 잘 쓴 것도 틀린 것도 아니다.
                // ============================================================
                const evNorm = (x) => String(x || '').toLowerCase().normalize('NFC')
                    .replace(/[^a-záéíóúüñ ]+/g, ' ').replace(/\s+/g, ' ').trim();
                ((feedback && feedback.changes) || []).forEach(ch => {
                    const to = String((ch && ch.to) || '').replace(/<[^>]*>/g, ' ').trim();
                    const from = String((ch && ch.from) || '').replace(/<[^>]*>/g, ' ').trim();
                    if (!to || !from) return;
                    if (from.split(/\s+/).filter(Boolean).length !== 1) return;   // 한 낱말 고침만
                    const fromHits = detectNoteCellsInText(from, notes);
                    if (!fromHits.size) return;
                    const toHits = detectNoteCellsInText(to, notes);
                    fromHits.forEach((word, noteId) => {
                        if (toHits.has(noteId)) return;                  // 고친 것도 그 노트 것 → 쓰려다 틀린 것
                        if (evNorm(word) !== evNorm(from)) return;       // 근거가 딴 낱말이면 진짜 근거다
                        const drop = (arr) => {
                            const i = arr.findIndex(e => e.note.id === noteId && evNorm(e.ev) === evNorm(from));
                            if (i >= 0) arr.splice(i, 1);
                        };
                        drop(extra); drop(parsed);
                    });
                });
                extra.slice(0, 4).forEach(e => parsed.push(e));
            }

            // [냐냐 지적] 시간 복습에서 'las veintidos y media' 를 쓰고 'las diez y media' 로 고쳐졌는데
            //   시간 노트가 목록에 아예 안 떴다 (2026-09-08). 검출은 내 문장만 보는데, 내가 쓴 꼴이
            //   틀려서 표의 어느 칸과도 안 맞았기 때문이다 — 시도는 했는데 흔적이 안 남는다.
            //   ⚠️ 복습 미션의 그 노트에만 적용한다. 그 노트를 쓰라고 낸 문제이므로,
            //      고친 문장에는 그 노트의 표현이 들어갔는데 내 문장에는 없으면 '쓰려다 틀린 것' 이다.
            //      근거가 없어서 안 건드린다는 9/7 규칙과 어긋나지 않는다 — 고친 문장이 근거다.
            //      랜덤 미션·자유 작문에는 안 쓴다. AI 가 제 마음대로 넣은 표현일 수 있다.
            if (reviewId
                && typeof detectNoteCellsInText === 'function'
                && !parsed.some(x => x.note.id === reviewId)) {
                //   ⚠️ 시제 노트는 여기서도 뺀다 (2026-09-10). 현재완료 복습에서 'esta semana' 만
                //      보고 −2 를 주면, 시간부사구를 쓴 것이지 현재완료를 쓴 게 아니다.
                //      대신 못 잡는 것 = '시제를 안 쓰고 문장도 틀림' 인데, 그건 원래
                //      일부러 보류해 둔 경우다 (2026-09-04 결정). 그대로 안 준다.
                const found = notes.find(t => t.id === reviewId);
                const note = isVerbFormNote(found) ? null : found;
                const inFixed = note && detectNoteCellsInText(feedback && feedback.correctedText, notes).get(note.id);
                const inMine = note && detectNoteCellsInText(feedback && feedback.originalMarked, notes).get(note.id);
                if (note && inFixed && !inMine) parsed.push({ note, ok: false, ev: inFixed });
            }

            // [냐냐 요청] 복습으로 낸 그 문법은 AI 가 안 짚어도 판정을 붙인다 (2026-09-07).
            //   AI 가 grammarOk/Bad 에 그 노트를 안 넣으면 (또는 근거를 문장에서 못 찾으면)
            //   그 노트는 목록에서 통째로 빠졌다 — 점수도 곡선도 안 돌아서, 복습을 하고도
            //   칸이 안 나갔다. 미션 자체가 그 문법을 써야 풀리게 만든 것이므로,
            //   짚은 게 없을 때만, 그리고 '문장이 맞았을 때만' 제대로 쓴 것으로 친다.
            //   ⚠️ 복습 미션에서만 한다. 랜덤 미션·자유 작문은 지금처럼 AI 판정만 따른다.
            //   ⚠️ [냐냐 지적] 틀린 문장에 −2 를 주면 안 된다 (2026-09-07). 문장이 틀렸다고
            //      그 문법을 틀린 게 아니다 — 'Cuesto comer una fresa porque hace mucho frío hoy'
            //      는 costar 를 잘못 썼을 뿐 'hace mucho frío' 는 완벽한데, 날씨 노트가 −2 를 맞았다.
            //      아무도 안 짚었으면 그 문법이 왜 틀렸는지 댈 근거가 없다는 뜻이므로 건드리지 않는다.
            //      (그러면 곡선도 그대로 남아서 다음에 다시 복습으로 나온다 — 그게 맞다)
            if (reviewId
                && feedback && feedback.isCorrect
                && !parsed.some(x => x.note.id === reviewId)) {
                const note = notes.find(t => t.id === reviewId);
                if (note) parsed.push({ note, ok: true, ev: '' });
            }

            // 같은 노트가 맞음·틀림 양쪽에 오면 틀림을 따른다 (근거가 달라서 앞단 정리에 안 걸린다)
            const badIds = new Set(parsed.filter(x => x.ok === false).map(x => x.note.id));

            const done = new Set();
            parsed.forEach(item => {
                const note = item.note;
                if (done.has(note.id)) return;           // 중복은 버린다
                if (item.ok && badIds.has(note.id)) return;
                done.add(note.id);
                const usage = item.ok ? 'correct' : 'wrong';
                const delta = item.ok ? gainOk : GRAMMAR_TRANS_BAD;
                // [냐냐 요청] 망각곡선까지 담아야 '다 돌릴 수 있다'. 예전엔 점수만 담아서
                //   해제해도 곡선에 들어간 건 그대로 남았다.
                const prev = {
                    dayGain: (typeof getGrammarDayGain === 'function') ? getGrammarDayGain(note.id) : 0,
                    score: (typeof grammarScores !== 'undefined') ? grammarScores[note.id] : undefined,
                    transUsed: (typeof grammarTransUsed !== 'undefined') ? grammarTransUsed[note.id] : undefined,
                    mastered: (typeof masteredGrammar !== 'undefined') ? masteredGrammar[note.id] : undefined,
                    review: (typeof grammarReview !== 'undefined' && grammarReview[note.id])
                        ? JSON.parse(JSON.stringify(grammarReview[note.id])) : undefined
                };
                addGrammarScore(note.id, delta, { transUsed: usage === 'correct' });
                // [냐냐 기준] 곡선에 들어오는 건 어디서든, 칸이 움직이는 건 복습 배너로 시작한 미션에서만.
                //   그래야 아무 데서나 한 칸씩 나가서 너무 빨리 졸업하는 일이 없다.
                //   여기 밖에서 제대로 쓴 것은 점수(+2)로만 쳐준다 — 단어의 wordsOk 와 같은 대접.
                // ============================================================
                // [냐냐 요청] 복습 줄을 푸는 김에 쓴 '오늘 몫의 다른 문법' 도 쳐준다 (2026-09-14).
                //   냐냐님 말씀 — "앞에 문법 복습에서 했어. 그럼 거기에서 복습 횟수 인정해주는 건
                //   어때? 너무 많이 하는 느낌이야." 한 문장이 노트를 두셋씩 건드리는 일이 흔한데,
                //   지금은 배너가 지목한 그 노트만 칸이 나가서 이미 제대로 쓴 문법을 또 문제로 냈다.
                //   ⚠️ 두 조건을 다 넘을 때만이다:
                //     ① 복습 줄 안에서 (aiMissionReviewGrammarId 가 살아 있을 때)
                //     ② 오늘 복습 대상으로 줄에 남아 있는 것만
                //   랜덤 미션에서까지 열어주면 아무 데서나 한꺼번에 졸업한다 (2026-09-07 규칙).
                //   [냐냐 지적] 틀리게 썼어도 줄에서 뺀다 (2026-09-14).
                //     처음엔 '제대로 쓴 것만' 으로 뒀는데 냐냐님이 짚으셨다 —
                //     "복습에서 틀리게 써도 복습에서 빼야 되는 거 아닐까." 맞는 말씀이다.
                //     이미 오늘 그 문법을 만났고, 틀렸으면 곡선이 한 칸 뒤로 가 있다(아래 applyGrammarCurve).
                //     그 상태로 같은 날 또 문제를 내는 건 처음에 줄이려던 바로 그것이다.
                //     곡선이 뒤로 갔으니 어차피 곧 다시 나온다 — 그게 곡선이 할 일이다.
                //   ⚠️ 칸이 앞으로 나가는 건 여전히 '제대로 썼을 때만' 이다 (applyGrammarCurve 의 ok).
                //     여기서 넓힌 건 '오늘 줄에서 빼는가' 하나뿐이다.
                const inQueue = !!reviewId
                    && note.id !== reviewId
                    && typeof grammarReviewQueue !== 'undefined'
                    && grammarReviewQueue.indexOf(note.id) >= 0;
                // ============================================================
                // [냐냐 요청] 어느 탭에서든 **오늘 차례인 문법을 제대로 쓰면** 복습으로 친다 (2026-09-15).
                //   2026-09-07 에는 '복습 미션에서만 칸이 나간다' 로 뒀다. 아무 데서나 나가면
                //   너무 빨리 졸업한다는 이유였는데, 세어보니 그 걱정이 틀렸다 —
                //   칸 사이 간격(1·3·7·14·30일)은 날짜가 정하므로 하루에 스무 번 써도 칸은 하루 한 번만
                //   나간다. 졸업까지 최소 55일은 그대로다. 달라지는 건 '복습을 빼먹어서 밀리는 것' 뿐이다.
                //   냐냐님은 하루 8.4번 첨삭을 하시고 한 번에 문법 1.9개가 걸린다. 거기서 제대로 쓴 것을
                //   안 쳐주면 이미 쓸 줄 아는 문법을 또 문제로 내게 된다.
                //   ⚠️ '오늘 차례' 는 날짜로만 판단한다(isGrammarDueToday). 복습 배너를 눌렀는지와
                //      상관없다 — 눌렀느냐로 갈리면 같은 행동이 어떤 날은 쳐지고 어떤 날은 안 쳐진다.
                //   ⚠️ **제대로 썼을 때만** 이다. 틀리게 쓴 건 지금처럼 칸만 뒤로 간다.
                //   ⚠️ 안 쓰는 문법은 어차피 여기 안 걸린다 — 그건 복습 미션으로만 풀린다.
                // ============================================================
                //   [냐냐 요청] 틀리게 써도 오늘 차례였으면 **복습 실패** (2026-10-20) — 단어(10/6)와 같은 잣대.
                //     한 칸 뒤 + 오늘 몫 끝(줄에서 빠짐) + 🔁 복습 실패. 예전엔 오늘 줄에 남겨서(9/14 규칙) 단어와 어긋났다.
                const dueBefore = (typeof isGrammarDueToday === 'function') && isGrammarDueToday(note.id);
                const dueToday = item.ok && dueBefore;
                const canMove = (note.id === reviewId) || inQueue || dueBefore;
                applyGrammarCurve(note.id, item.ok, canMove);
                if (inQueue) {
                    grammarReviewQueue.splice(grammarReviewQueue.indexOf(note.id), 1);
                    if (grammarReviewTotal) grammarReviewDone++;
                }
                //   '🔁 오늘 복습' 표는 배너 줄에서 뺀 것과 오늘 차례를 채운 것 둘 다에 붙인다
                const ge = { note, usage, delta, baseDelta: delta, prev, canMove,
                    alsoReviewed: inQueue || (dueBefore && note.id !== reviewId), isReviewTarget: !!reviewId && note.id === reviewId,
                    ev: item.ev, state: 'normal', undone: false, reviewLogged: 0 };
                aiLastEsKoGrammar.push(ge);
                //   [냐냐 요청] 덤으로 채운 오늘 몫은 일지 복습 +1 (2026-10-02). 복습 미션이 지목한 노트는
                //   미션 자체가 복습으로 세어지므로(countAsReview) 여기 안 걸린다 — alsoReviewed 가 그 노트를 뺀다.
                syncAiBonusReview(ge, ge.alsoReviewed && delta !== 0);
            });
            // 단어와 같이 점수순(낮은 것부터). 한 번만 정하고 점수를 바꿔도 자리는 안 옮긴다.
            aiLastEsKoGrammar.sort((a, b) => (a.delta - b.delta) || String(a.note.title || '').localeCompare(String(b.note.title || ''), 'ko'));
            //   [냐냐 요청] 덤으로 복습이 된 건 토스트 말고 결과 카드에 '🔁 오늘 복습' 칩으로 단다
            //   (2026-09-14). 토스트는 지나가 버려서, 줄이 왜 줄었는지 나중에 다시 볼 수가 없다.
        }

        // [냐냐 요청] AI 가 잘못 알아들어 붙은 점수를 한 건씩 해제한다.
        //   반영 전 상태를 그대로 되돌린다 (점수뿐 아니라 정답/오답 횟수, 망각곡선 날짜까지).
        function snapshotWordScoreState(w) {
            const keys = ['score', 'correctTotal', 'wrongTotal', 'lastWrongDate', 'reviewStage',
                          'lastDemoteDate', // 곡선을 하루 한 번만 물리는 표시 — 되돌릴 때 같이 지워야 재반영이 먹는다
                          'keepDueDate',    // '오늘 줄에 남김' 표시 — 오늘 차례였나를 반영 전 모습으로 재는 데도 쓴다
                          'lastReviewDate', 'weak', 'mastered', 'perfect', 'subjectivePassed'];
            const snap = {};
            keys.forEach(k => { snap[k] = w[k]; });
            return snap;
        }

        function restoreWordScoreState(w, snap) {
            s3('word', w);   // [v3] ↺·전부 0점으로 0 이 되면 addWordScore 를 안 지나서 새 저장소에 안 실렸다 (10/17 백업 견주기에서 'dar')
            Object.keys(snap).forEach(k => {
                if (snap[k] === undefined) delete w[k];
                else w[k] = snap[k];
            });
        }

        // ============================================================
        // [냐냐 요청] 첨삭에서 오늘 차례인 단어를 쓰면 복습으로 친다 (2026-10-06) — 문법·관용구와 같은 잣대.
        //   그대로 살아남음(+) = 복습 성공 (한 칸 앞) · 철자 틀림(−) = 복습 실패 (한 칸 뒤, 오늘 몫은 끝)
        //   고쳐짐(0) = 없던 일. 🔁 오늘 복습 딱지 + 일지 복습 +1. ↺ 로 점수를 바꾸면 복습도 같이 따라간다.
        //   ⚠️ 'AI 가 넣은 단어'(④ 알면서 못 떠올림)는 냐냐님이 쓴 낱말이 아니라 안 친다.
        //   '오늘 차례였나' 는 점수를 매기기 **전** 모습(prev)으로 잰다 — 매긴 뒤엔 lastWrongDate 가 오늘로 바뀐다.
        // ============================================================
        function wordDueBefore(prev) {
            return !!(prev && prev.lastWrongDate) && typeof curveIsDue === 'function'
                && curveIsDue(prev.lastReviewDate, prev.lastWrongDate, prev.reviewStage || 0, prev.keepDueDate);
        }
        function applyWordReviewCredit(e) {
            if (!e) return;
            e.alsoReviewed = !!e.due && e.delta !== 0;
            if (e.alsoReviewed && typeof markWordReviewedToday === 'function') markWordReviewedToday(e.word, e.delta > 0);
            syncAiBonusReview(e, e.alsoReviewed);
        }
        function pushWordEntry(entry) {
            entry.due = wordDueBefore(entry.prev);
            aiLastEsKoWords.push(entry);
            applyWordReviewCredit(entry);
        }

        // ============================================================
        // [냐냐 요청] 스페인어로 직접 쓰는 모드는 모두 같은 방식으로 점수를 매긴다.
        //   스→한(자유 작문) · 질문에 답하기 · 내 예문으로 연습 — 셋 다 냐냐가 스페인어를
        //   직접 쓰는 곳이라 한쪽만 점수가 붙으면 일관성이 없다.
        //   지시문·스키마·반영 함수를 여기 한 곳에 두고 세 곳이 같이 쓴다.
        // ============================================================
        function aiScoringNoteList() {
            return (typeof getAllGrammarTables === 'function') ? getAllGrammarTables() : [];
        }
        // ============================================================
        // [냐냐 요청] 채점이 노트를 읽는 방법 (2026-09-04 다시 짬).
        //   예전엔 AI 가 노트마다 '규칙 한 줄' 을 미리 써두고(grammarAiHints) 채점은 그 줄만 봤다.
        //   제목이 넓은 노트가 아무 문장에나 걸리는 걸 막으려던 장치였다.
        //   표마다 제목을 달 수 있게 되면서 그 자리를 냐냐님이 쓴 글이 대신하게 됐다 —
        //   글은 이미 노트에 있고 표는 표 제목이 말해주니, 요약을 한 번 더 거칠 이유가 없다.
        //   AI 단서는 통째로 걷어냈다: 만들기 버튼도, 분당 한도 대기도, 낡음 판정도, 손으로 고치기도 없다.
        // ============================================================
        function grammarHintSource(t) {
            return buildGrammarContextForMission(t).trim();
        }

        const GRAMMAR_HINT_SYSTEM = 'You are a Spanish grammar analyst. Return ONLY JSON, no markdown fences.';

        // ============================================================
        // [냐냐 요청] 노트 보강 (2026-09-03) — 노트에 빠진 용법을 AI 가 찾아 제안한다.
        //   ⚠️ 2026-09-04 부터 화면에서 들어가는 길이 없다 (문법 탭 윗줄의 버튼을 뺐다).
        //      코드는 통째로 묵혀둔다 — 되살리려면 renderGrammarHintBar 에 버튼 한 줄만 되돌리면 된다.
        //      이유는 그 함수 위 주석에 적어뒀다. 되살릴지 다시 묻지 말 것.
        //   왜: 채점은 '노트에 적힌 규칙' 으로만 판단한다. 그래서 노트가 좁으면 안 걸린다 —
        //   '동서남북' 노트가 Corea del Sur 용법만 담고 있어서 'viajar al norte' 가 안 걸렸다.
        //   노트를 넓히는 게 답인데 서른 개를 손으로 채우는 건 할 일이 아니다. AI 가 뽑고 사람은 고른다.
        //   ⚠️ 고른 것만 들어간다. 노트에 이미 있는 것과 주제를 벗어난 것은 프롬프트에서 막는다.
        // ============================================================
        let grammarBoost = null;   // { items: [{noteId, title, es, ko, ex, on}], running, done, total }

        async function askGrammarBoost(t) {
            const src = grammarHintSource(t);
            if (!src) return [];
            const prompt = `Below is one grammar note kept by a Korean learner of Spanish.

            NOTE CONTENT:
            ${src.slice(0, 3000)}

            List 3-6 items this note is MISSING — usages, forms or set phrases that belong to the very same
            topic but are not written anywhere above. Stay strictly inside this note's topic: if the note is
            about "de + el = del" with compass points, "al norte" (direction) belongs, but "por la tarde" does not.
            Skip anything already present, even in a different wording. If the note is already complete, return [].
            For each item: "es" the Spanish (a word, form or short pattern), "ko" its short Korean meaning,
            "ex" one short natural Spanish example sentence using it.`;
            const schema = {
                type: "OBJECT",
                properties: {
                    items: {
                        type: "ARRAY",
                        items: {
                            type: "OBJECT",
                            properties: {
                                es: { type: "STRING", description: "스페인어 (낱말·형태·짧은 패턴)" },
                                ko: { type: "STRING", description: "짧은 한국어 뜻" },
                                ex: { type: "STRING", description: "짧은 예문 하나" }
                            },
                            required: ["es", "ko"]
                        }
                    }
                },
                required: ["items"]
            };
            const data = extractAndParseJson(await callGemini(prompt, GRAMMAR_HINT_SYSTEM, schema, 'low'));
            return (data && Array.isArray(data.items) ? data.items : [])
                .map(x => ({ es: String((x && x.es) || '').trim(), ko: String((x && x.ko) || '').trim(), ex: String((x && x.ex) || '').trim() }))
                .filter(x => x.es && x.ko).slice(0, 6);
        }

        function openGrammarBoost(noteId) {
            const all = (typeof aiScoringNoteList === 'function') ? aiScoringNoteList() : [];
            const targets = noteId ? all.filter(t => t.id === noteId) : all.filter(t => grammarHintSource(t));
            if (!targets.length) { showToast("보강할 노트가 없어요", "info"); return; }
            grammarBoost = { items: [], running: true, done: 0, total: targets.length, failed: 0 };
            const modal = document.getElementById('grammar-boost-modal');
            if (modal) modal.classList.remove('hidden');
            renderGrammarBoost();
            runGrammarBoost(targets);
        }
        function closeGrammarBoost() {
            const modal = document.getElementById('grammar-boost-modal');
            if (modal) modal.classList.add('hidden');
            if (grammarBoost) grammarBoost.running = false;
        }

        async function runGrammarBoost(targets) {
            const nap = (ms) => new Promise(r => setTimeout(r, ms));
            for (const t of targets) {
                if (!grammarBoost || !grammarBoost.running) return;   // 창을 닫으면 멈춘다
                let got = null;
                //   분당 한도(429)에 걸리면 쉬었다 그 노트만 다시 (단서 만들기와 같은 방식)
                for (let tries = 0; tries < 3 && !got; tries++) {
                    try { got = await askGrammarBoost(t); }
                    catch (e) {
                        const rate = e && (e.status === 429 || e.apiStatus === 'RESOURCE_EXHAUSTED');
                        if (!rate || tries === 2) break;
                        await nap(20000);
                    }
                }
                if (got) got.forEach(x => grammarBoost.items.push({ noteId: t.id, title: t.title || '', es: x.es, ko: x.ko, ex: x.ex, on: true }));
                else grammarBoost.failed++;
                grammarBoost.done++;
                renderGrammarBoost();
                await nap(500);
            }
            if (grammarBoost) grammarBoost.running = false;
            renderGrammarBoost();
        }

        function toggleGrammarBoostItem(i) {
            if (!grammarBoost || !grammarBoost.items[i]) return;
            grammarBoost.items[i].on = !grammarBoost.items[i].on;
            renderGrammarBoost();
        }
        function toggleGrammarBoostNote(noteId) {
            if (!grammarBoost) return;
            const mine = grammarBoost.items.filter(x => x.noteId === noteId);
            const allOn = mine.every(x => x.on);
            mine.forEach(x => { x.on = !allOn; });
            renderGrammarBoost();
        }

        function renderGrammarBoost() {
            const body = document.getElementById('grammar-boost-body');
            const foot = document.getElementById('grammar-boost-foot');
            if (!body || !grammarBoost) return;
            const b = grammarBoost;
            const bar = b.running
                ? `<div class="mb-3">
                    <p class="text-xs font-bold text-violet-600 mb-1"><i class="fa-solid fa-spinner animate-spin"></i> 노트를 읽는 중… ${b.done}/${b.total}</p>
                    <div class="h-2 bg-slate-100 rounded-full overflow-hidden"><div class="h-full bg-violet-500 transition-all" style="width:${Math.round(b.done / b.total * 100)}%"></div></div>
                   </div>`
                : `<p class="text-xs font-bold text-slate-500 mb-3">${b.items.length}개를 찾았어요${b.failed ? ` · ${b.failed}개 노트는 실패` : ''} — 넣을 것만 체크하세요</p>`;
            if (!b.items.length) {
                body.innerHTML = bar + (b.running ? '' : '<p class="py-10 text-center text-sm text-slate-400 font-bold">보탤 게 없어요 🎉</p>');
            } else {
                const byNote = new Map();
                b.items.forEach((x, i) => {
                    if (!byNote.has(x.noteId)) byNote.set(x.noteId, { title: x.title, rows: [] });
                    byNote.get(x.noteId).rows.push({ x, i });
                });
                body.innerHTML = bar + Array.from(byNote.values()).map(g => `
                    <div class="mb-3">
                        <button type="button" onclick="toggleGrammarBoostNote('${escapeAttr(g.rows[0].x.noteId)}')" class="text-[11px] font-black text-slate-600 mb-1 hover:text-violet-600">📋 ${escapeHtml(g.title)}</button>
                        <div class="space-y-1">
                            ${g.rows.map(({ x, i }) => `
                                <label class="flex items-start gap-2 bg-white border ${x.on ? 'border-violet-200' : 'border-slate-200'} rounded-xl px-3 py-2 cursor-pointer">
                                    <input type="checkbox" ${x.on ? 'checked' : ''} onchange="toggleGrammarBoostItem(${i})" class="mt-0.5 w-4 h-4 accent-violet-600">
                                    <span class="min-w-0">
                                        <span class="text-xs font-extrabold text-slate-800">${escapeHtml(x.es)}</span>
                                        <span class="text-xs font-bold text-slate-500"> — ${escapeHtml(x.ko)}</span>
                                        ${x.ex ? `<span class="block text-[11px] text-slate-400">${escapeHtml(x.ex)}</span>` : ''}
                                    </span>
                                </label>`).join('')}
                        </div>
                    </div>`).join('');
            }
            if (foot) {
                const n = b.items.filter(x => x.on).length;
                foot.innerHTML = b.running
                    ? `<button type="button" onclick="closeGrammarBoost()" class="w-full py-3 rounded-xl bg-slate-100 text-slate-600 text-sm font-bold">그만두기</button>`
                    : `<div class="flex gap-2">
                        <button type="button" onclick="closeGrammarBoost()" class="flex-1 py-3 rounded-xl bg-slate-100 text-slate-600 text-sm font-bold">닫기</button>
                        <button type="button" onclick="applyGrammarBoost()" ${n ? '' : 'disabled'} class="flex-1 py-3 rounded-xl ${n ? 'bg-violet-600 hover:bg-violet-700 text-white' : 'bg-slate-100 text-slate-400'} text-sm font-bold">${n}개 노트에 넣기</button>
                       </div>`;
            }
        }

        // 고른 항목을 노트에 글 블록으로 붙인다 (표 구조는 노트마다 달라서 건드리지 않는다)
        function applyGrammarBoost() {
            if (!grammarBoost) return;
            const picked = grammarBoost.items.filter(x => x.on);
            if (!picked.length) return;
            const all = (typeof getAllGrammarTables === 'function') ? getAllGrammarTables() : [];
            const byNote = new Map();
            picked.forEach(x => { if (!byNote.has(x.noteId)) byNote.set(x.noteId, []); byNote.get(x.noteId).push(x); });

            let touched = 0;
            byNote.forEach((rows, noteId) => {
                const t = all.find(x => x.id === noteId);
                if (!t) return;
                const lines = rows.map(r => `${escapeHtml(r.es)} — ${escapeHtml(r.ko)}${r.ex ? ` <span style="color:#94a3b8">${escapeHtml(r.ex)}</span>` : ''}`);
                const html = `<b>✨ 더 알아두기</b><br>${lines.join('<br>')}`;
                const blocks = ((typeof getNoteBlocks === 'function') ? getNoteBlocks(t) : []).slice();
                blocks.push({ id: (typeof newBlockId === 'function') ? newBlockId() : ('b' + Date.now()), type: 'text', html, style: 'tip' });
                const next = Object.assign({}, t, { blocks, _edited: true });
                const i = customGrammarTables.findIndex(c => c.id === noteId);
                if (i >= 0) customGrammarTables[i] = next; else customGrammarTables.push(next);
                s3('table', noteId);
                touched++;
            });
            if (typeof saveToStorage === 'function') saveToStorage();
            if (typeof renderGrammarTables === 'function') renderGrammarTables();
            closeGrammarBoost();
            showToast(`${picked.length}개를 노트 ${touched}곳에 넣었어요 ✨`, "success");
        }

        // 문법 탭 위의 한 줄 — 단서가 없는 노트가 있을 때만 보인다
        // [냐냐 요청] 표 제목이 빈 표를 찾는다 (2026-09-04).
        //   채점은 이제 표 제목을 읽는다. 제목이 없으면 AI 는 이름표 없는 격자를 받는 셈이라
        //   비어 있는 걸 알려주고 그 노트로 바로 데려간다. 다 채우면 줄이 사라진다.
        function notesMissingCaption() {
            return (typeof aiScoringNoteList === 'function' ? aiScoringNoteList() : []).filter(t => {
                const blocks = (typeof getNoteBlocks === 'function') ? getNoteBlocks(t) : (t.blocks || []);
                return blocks.some(b => b && b.type === 'table' && !String(b.caption || '').trim()
                    && (typeof tableBlockHasContent !== 'function' || tableBlockHasContent(b)));
            });
        }
        function openFirstMissingCaption() {
            const list = notesMissingCaption();
            if (!list.length) { showToast("표 제목이 다 채워져 있어요", "info"); return; }
            if (typeof openGrammarEditor === 'function') openGrammarEditor(list[0].id);
        }

        // [냐냐 요청] 이 줄은 '표 제목이 빈 표가 있다' 는 경고에만 쓴다. 빈 표가 없으면 줄 자체가 없다.
        //   ⚠️ '✨ 노트 보강' 버튼은 2026-09-04 에 뺐다. 기능(openGrammarBoost·모달·프롬프트)은
        //      코드에 그대로 묵혀둔다 — 다시 쓰려면 여기에 버튼 한 줄만 되돌리면 된다.
        //      뺀 이유: ① 동사 꼴은 활용표 잇기가 노트와 상관없이 짚는다 ② 채점에 넘어가는 노트 글은
        //      400자에서 자르는데 보강은 줄을 노트 맨 끝에 붙인다 — 노트 31개 중 14개가 이미 400자를
        //      넘어서, 붙여도 채점이 못 본다. 남는 값은 '읽을거리로 노트가 넓어지는 것' 뿐인데
        //      그건 냐냐님이 싫다고 한 바로 그 지점이다 (내 노트에 AI 가 쓴 줄이 섞이는 것).
        //   되살릴지 다시 묻지 말 것. 냐냐님이 묵혀두기로 정했다.
        function renderGrammarHintBar() {
            const box = document.getElementById('grammar-hint-bar');
            if (!box) return;
            const missing = notesMissingCaption();
            if (!missing.length) { box.className = 'hidden'; box.innerHTML = ''; return; }
            const names = missing.slice(0, 3).map(t => t.title || '(제목 없음)').join(', ');
            const more = missing.length > 3 ? ` 외 ${missing.length - 3}개` : '';
            box.className = 'flex items-center flex-wrap gap-2 text-[11px] font-bold text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2';
            box.innerHTML = `<i class="fa-solid fa-triangle-exclamation text-amber-500"></i>
                <span class="flex-1 min-w-0">표 제목이 없는 노트 ${missing.length}개 — 채점이 무슨 표인지 몰라요 · ${escapeHtml(names)}${more}</span>
                <button type="button" onclick="openFirstMissingCaption()" class="shrink-0 px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-[11px] font-bold transition-all active:scale-95">채우러 가기</button>`;
        }

        // ============================================================
        // [냐냐 요청] 채점에 넘어가는 노트 한 줄 — 전부 냐냐님이 쓴 것으로만 만든다 (2026-09-04).
        //   표 제목 + 노트에 적어둔 글 + 표 안의 스페인어. AI 가 요약한 줄은 더 안 쓴다.
        //   ⚠️ 표 전체는 노트 하나에 3천 자라 통째로는 못 보낸다. 그래서 여기는 여전히 '추린 것' 이다.
        // ============================================================
        function noteRichText(t) {
            const strip = (h) => String(h || '').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
            // 글 블록을 전부 잇는다. 예전엔 첫 블록 하나만 봤는데, 표 아래 팁 상자에
            //   정작 중요한 예외가 적혀 있는 노트가 많다.
            const parts = (t.blocks || []).filter(b => b && b.type !== 'table' && b.html).map(b => strip(b.html));
            if (!parts.length && t.desc) parts.push(strip(t.desc));
            if (t.note) parts.push(strip(t.note));
            return parts.filter(Boolean).join(' · ');
        }
        // 표 안에서 '스페인어처럼 보이는 칸' 만 추린다 — 이 노트가 문장에 걸렸는지 보는 신호가 된다
        function noteSpanishCells(t) {
            const strip = (h) => String(h || '').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
            const out = [];
            const push = (c) => {
                // [냐냐 지적] 표 칸에는 괄호로 뜻·보기를 달아둔다 — 'quince/cuarto(1/4)' · 'treinta/media(절반)'
                //   · 'hora(s)'. 괄호를 안 떼면 두 가지가 망가진다:
                //     ① (1/4) 의 슬래시가 아래 낱말 쪼개기에 끼어들어 'quince4)' 'quinc4)' 가 나왔다
                //     ② 괄호 안에 한글이 있으면 칸이 통째로 버려져서 treinta·media 를 잃었다
                //   괄호 안은 어차피 설명이라 떼고 본다.
                const s = strip(c).replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();
                // 낱말뿐 아니라 짧은 문구도 신호가 되므로 쉼표·물음표·¿¡ 까지 허용하되,
                //   한글이 섞인 칸은 뜻풀이라 제외한다.
                if (!s || s.length > 40 || /[ㄱ-ㅎ가-힣]/.test(s)) return;
                if (!/^[¿¡A-Za-zÁÉÍÓÚÜÑáéíóúüñ]/.test(s)) return;
                // [냐냐 지적] 서수는 'tercer/o/a/os/as' 꼴로 적혀 있다. 슬래시 때문에 통째로 걸러져서
                //   서수 노트의 낱말이 하나도 안 잡혔다. 슬래시 묶음은 펴서 넣는다.
                //   짧은 조각은 어미다 — 붙이기(tercer+o)와 끝모음 갈아끼우기(sexto→sexta) 둘 다 만든다.
                //   틀린 꼴이 몇 개 섞여도 문장에 나타날 일이 없어서 해가 없다.
                if (s.indexOf('/') >= 0) {
                    const parts = s.split('/').map(x => x.trim()).filter(Boolean);
                    const base = parts[0];
                    const stem = base.split(/\s+/).pop();
                    const add = (x) => { if (x && x.length > 2 && !out.includes(x)) out.push(x); };
                    add(base);
                    parts.slice(1).forEach(pp => {
                        if (pp.length > 3) { add(pp); return; }          // 'nuestro / nuestra' 처럼 온낱말
                        add(stem + pp);                                   // tercer + a
                        if (/[aeiouáéíóú]$/i.test(stem)) add(stem.slice(0, -1) + pp);   // sexto → sexta
                    });
                    return;
                }
                if (!/^[¿¡?!.,'’\- A-Za-zÁÉÍÓÚÜÑáéíóúüñ]+$/.test(s)) return;
                if (!out.includes(s)) out.push(s);
            };
            (t.blocks || []).forEach(b => (b.rows || []).forEach(r => (r || []).forEach(push)));
            (t.rows || []).forEach(r => (r || []).forEach(push));
            return out;
        }
        function aiScoringNoteHint(t) {
            // 표 제목이 제일 짧고 정확하다 — 노트에 표가 여럿이면 이게 유일한 이름표다
            const caps = (t.blocks || []).map(b => String((b && b.caption) || '').trim()).filter(Boolean);
            const capTxt = caps.join(' / ').slice(0, 120);
            //   [냐냐 요청] 안 자른다 (2026-09-04). 150 → 400 → 통째로.
            //   자르면 하필 뒷부분의 예문·예외가 날아간다 — 노트 31개 중 14개가 400자를 넘었다.
            //   합쳐서 16,844자, 토큰으로 6천 남짓이라 통째로 보내도 된다.
            //   (표는 여전히 낱말 12개만 추린다. 표 모든 행까지 넣으면 20,467자인데
            //    칸 대부분이 뜻풀이·활용형이라 얻는 것보다 잡음이 크다.)
            const desc = noteRichText(t);
            const ex = noteSpanishCells(t).slice(0, 12).join(', ').slice(0, 240);
            return [capTxt && `표: ${capTxt}`, desc, ex && `e.g. ${ex}`].filter(Boolean).join(' | ');
        }
        function aiScoringNoteListText(notes) {
            if (!notes || !notes.length) return '';
            const lines = notes.map(t => {
                const hint = aiScoringNoteHint(t);
                return `- ${t.title || ''}${hint ? ` :: ${hint}` : ''}`;
            });
            return `\n            My grammar notes. Each line is "TITLE :: what the note actually contains - 표: its table names, then the student's own written explanation, then e.g. Spanish taken from its tables".\n            The TITLE is only a label the student typed - it is often broader than the note. JUDGE ONLY BY THE CONTENT after "::",\n            never by the title: a note titled "위치를 나타내는 표현" whose content is about al/del is NOT used by a sentence with no contraction.
            The content is the student's own note, written in shorthand (X = does not apply, · = bullet). Read what it teaches; a topic the note never mentions is not covered by that note.\n            ${lines.join('\n            ')}\n`;
        }
        // [냐냐 요청] 실수 유형. 예전엔 자유 작문·질문답하기에만 있어서, 한→스 미션과
        //   예문 연습으로 틀린 것은 첨삭 노트에서 유형 없이 떠돌았다. 네 곳이 같은 표를 쓴다.
        const AI_ISSUE_TYPES = ["어순", "성수일치", "동사변형", "시제", "전치사", "어휘선택", "기타", "없음"];
        const AI_ISSUE_JSON_FIELD = `,
               "issueType": "If isCorrect is false, classify the main mistake as exactly one of: '어순', '성수일치', '동사변형', '시제', '전치사', '어휘선택', '기타'. If isCorrect is true, use '없음'."`;
        function aiIssueSchemaProp() {
            return { issueType: { type: "STRING", enum: AI_ISSUE_TYPES, description: "주된 실수 유형. 정답이면 '없음'" } };
        }

        // 응답 JSON 예시에 끼워 넣을 항목.
        //   [냐냐 요청] 예전엔 [{word, spelling}] 꼴이라 단어 하나에 39자를 썼다. 응답이 길어지면
        //   maxOutputTokens 에 걸려 잘리므로, 맞음/틀림을 배열로 갈라 이름만 담는다 (10자).
        const AI_SCORING_JSON_FIELDS = `
               "grammarOk": ["for each note this sentence uses CORRECTLY: \"EXACT note title >> the exact Spanish fragment that proves it\""],
               "grammarBad": ["for each note this sentence uses INCORRECTLY: \"EXACT note title >> the exact Spanish fragment that proves it\""],
               "wordsOk": ["each content word the student spelled CORRECTLY, written as \\"dictionary form|part of speech\\""],
               "wordsForm": ["each content word spelled correctly but put in the WRONG FORM, written as \\"dictionary form|part of speech\\""],
               "wordsBad": ["each content word the student MISSPELLED, written as \\"dictionary form|part of speech\\""],
               "wordsAdded": ["each content word that is in YOUR correctedText but NOT in the student's sentence, written as \\"dictionary form|part of speech\\""]`;
        //   [냐냐 지적] 관용구는 여기서 묻지 않는다 (2026-09-28) — 따로 짧게 묻는다 (aiIdiomJudgeStart).
        //   [냐냐 지적] 팁에는 terceira, 고친 문장에는 tercera 처럼 같은 낱말을 다르게 적어 보낸 적이 있다.
        //   어느 쪽이 맞는지 알 수 없으니 배우는 사람만 헷갈린다. 네 모드 프롬프트가 같이 쓴다.
        const AI_SPELLING_CONSISTENCY_RULE = `
            SPELLING CONSISTENCY: every Spanish word you write in "tip", "message" or "changes" must be spelled EXACTLY as it appears in "correctedText" — same letters, same accents. Before output, re-read your own text and fix any word that differs. Writing "tercera" in one place and "terceira" in another teaches the student the wrong word. Every item in "changes" must actually be applied in "correctedText": if you list "A -> B", then B is what appears in "correctedText" and A does not.

            DO NOT SAY THE SAME THING THREE TIMES. "message", "naturalWhy" and "tip" are three different slots and each must carry something the other two do not:
            - "message": the verdict on THIS answer — what the student got right, and what the main error was. One or two sentences.
            - "naturalWhy": only the reason a native would phrase it differently. If "moreNatural" is empty, this is empty too.
            - "tip": the RULE behind it — why Spanish works that way, so the student can apply it next time. Not a repeat of the verdict, not a repeat of the natural phrasing.
            Concretely, this is the failure to avoid: message says "반복되는 단어를 대명사로 바꾸면 더 자연스러워집니다", naturalWhy says "지시대명사를 활용해 자연스럽게 표현했어요", and tip says "'esa ropa' 대신 'esta'처럼 지시대명사를 사용해보세요" — three sentences, one idea, and the student's eye slides off all of them. When "moreNatural" is filled, ONLY "naturalWhy" may discuss that rephrasing; "message" and "tip" must then talk about something else — the grammar the student actually used, or the rule behind the correction you made.`;
        const AI_SCORING_RULES_TEXT = `
            IMPORTANT for "wordsOk"/"wordsForm"/"wordsBad": all three are REQUIRED — always output them, using [] when empty. Output plain strings only, never objects. Walk through the student's ORIGINAL sentence and place each content word they actually wrote (nouns, verbs, adjectives, adverbs), in its dictionary form, into exactly one of the three lists. Dictionary form = verbs as infinitive (es → ser, tengo → tener), nouns as singular with article (libros → el libro), adjectives as masculine singular (bonita → bonito). A verb used REFLEXIVELY keeps the "-se": "me lavo las manos" is "lavarse", never "lavar"; "me acuesto" is "acostarse"; "se llama" is "llamarse". The reflexive and the plain verb are two different dictionary entries, so giving the wrong one credits the wrong word. Skip articles, bare one-word prepositions and pronouns. DO include multi-word set phrases and connectors as a single entry (e.g. "antes de", "después de", "al lado de", "a la derecha de", "tener ganas de") — these are vocabulary items too, so never split or drop them. Accents count — año and ano are different words. Which list a word goes in: "wordsBad" ONLY when the student misspelled it — the letters they typed are not a real Spanish word (put the dictionary form of the word they were CLEARLY trying to write). A correctly spelled real word can NEVER go in "wordsBad", however wrong it was for this sentence; if you replaced it, it belongs in "wordsForm"; "wordsForm" when the word is spelled correctly but you did NOT leave it as it was — a wrong conjugation (es → son), a wrong gender or number ending (caros → caro, aquel → aquellos), or a word you had to swap for a different one (es → está, Cuál → Qué, el pie → mis pies). The student knew the word but did not place it right here, so it earns nothing either way; "wordsOk" only for words that survive into correctedText exactly as the student wrote them. Never list a word the student did not write. BEFORE OUTPUT, walk the three lists once more and delete any entry whose word does not literally appear in the student's ORIGINAL sentence — words YOU added in "correctedText" are yours, not theirs, and must never earn or lose the student points. ALWAYS append "|" and the part of speech the word has IN THIS SENTENCE — exactly one of noun, verb, adjective, adverb, preposition, pronoun, conjunction, interrogative, phrase. The same spelling can be different parts of speech ("vivo solo|adverb" but "un café solo|adjective"; "el joven|noun" but "un chico joven|adjective"), so decide from how it is actually used here, never from the word alone. Never omit the "|part of speech".
            IMPORTANT for "wordsAdded": REQUIRED - always output it, using [] when empty. This is the MIRROR of the three lists above: every content word that appears in YOUR "correctedText" but NOT in the student's original sentence - the words YOU chose for them. Same format and same dictionary-form rules, "dictionary form|part of speech". By itself it neither earns nor loses points; the app needs it because the same spelling can be two different words ("complejo" is both the adjective 복잡한 and the noun 단지) and only you know which one you meant. Keep two things OUT of it: (a) a word that is merely another FORM of a word the student wrote - they wrote "caro" and you wrote "cara", that is their word re-inflected and belongs in "wordsForm", not here; (b) articles, bare one-word prepositions and pronouns.
            IMPORTANT for "grammarOk"/"grammarBad": both are REQUIRED — always output them, using [] when empty. Output the note titles exactly as given in the list above, and never invent a title.
            WALK SENTENCE BY SENTENCE. The student may write one sentence or a whole paragraph. Take the sentences ONE AT A TIME, in order, and ask of each: which of my notes does THIS sentence use? A long text is not one judgement - it is that question repeated. Notes found in a later sentence matter exactly as much as ones in the first, and the same note may be exercised by several sentences (list it once, with the clearest fragment). It is a failure to answer for the first sentence and stop: a five-sentence text that returns two notes is almost always a text you stopped reading. Be STRICT: before listing a note, point to the exact word or structure in the student's sentence that matches the note's hint. If you cannot point to one, leave the note out. A single structure often belongs to TWO notes at once — "Estoy buscando" is BOTH the gerundio note (the -ando ending itself) AND the present-progressive note (estar + gerundio); list both, never just the one that feels most specific. List EVERY note you can point to concretely — one sentence often exercises three or four of them at once (e.g. "tu tercera gorra se mancha" uses the ordinal note, the possessive-adjective note AND the reflexive-verb note). Leaving out a note the student really used costs them the points and the review they earned, so do not hold back when you can point to the word. What you must NOT do is list a note merely because its topic feels related, because the sentence is in the present tense, or because it contains some noun — the note's own rule must be visibly used. Concretely: a note titled "위치를 나타내는 표현" whose hint is about "del / al" and "encima de, cerca de, al lado de" is NOT used by a sentence that just says "sobre el pie" — no contraction, none of its phrases — so that note belongs in NEITHER list, not in "grammarOk" and not in "grammarBad". Read the hint, not the title: the title is a topic, the hint is the rule. A note whose hint lists specific words (e.g. months, weekdays, possessives) counts only if one of those actual words appears in the sentence.
            DECIDING which of the two lists a note goes in: ask whether THE NOTE'S OWN RULE was applied wrongly.
            - "grammarBad" only when the note's own rule is what you had to fix. Example: the student wrote "a frente mi casa" and you corrected it to "frente a mi casa" — a note about location expressions goes in "grammarBad", because the fixed phrase IS that note's rule. Another: the student wrote "el libro que es sobre el pie" and you corrected it to "el libro que está arriba de mis pies" — you rewrote the location phrase itself, so a location note is "grammarBad", never "grammarOk". Ask yourself: did I have to touch the very structure this note teaches? If yes it is "grammarBad", no matter how much of the rest of the sentence was fine. Decide in this order, never the other way round: (1) does the sentence actually exercise this note's rule, judged from its hint? If no, the note goes in NEITHER list and you are done with it. (2) For a note that passed (1), ask whether the part of the sentence that note covers came through your correction UNTOUCHED. Untouched → "grammarOk". Touched for ANY reason → "grammarBad". "The part that note covers" means the words its own rule is about, not the whole sentence. Two versions of one example, for a note about location phrases (del/al, encima de, arriba de):
            - student wrote "el libro que es sobre el pie" and you returned "el libro que está sobre el pie" — you only swapped the verb, which is a ser/estar rule, NOT this note's rule; the location phrase "sobre el pie" survived exactly as written, so this note is "grammarOk".
            - student wrote "el libro que es sobre el pie" and you returned "el libro que está arriba de mis pies" — now you rewrote the location phrase itself, so this note is "grammarBad".
            The same test decides "wordsOk" vs "wordsForm" for each word: survived as written, or not.
            - "grammarOk" when the student applied the note's rule correctly, even if you changed other words nearby for a DIFFERENT reason. Example: the student wrote "¿Cuál pantalones es más caros que aquel?" and you fixed the interrogative (Cuál→Qué), the verb agreement (es→son) and the demonstrative (aquel→esos) — a note about COMPARATIVES stays in "grammarOk", because "más ... que" itself was used correctly. Do not punish a note just because a word standing next to it changed.
            NEVER blame the student for a structure YOU introduced. "grammarBad" means the student REACHED FOR that note's rule and got it wrong. If the structure appears only in your correction and nowhere in the student's own sentence, that note goes in NEITHER list. Example: the student wrote "Me diverte viajar al norte" (a perfectly good sentence needing only diverte→divierte); if you rewrite it as "Será muy divertido viajar al norte", the SER+ADJ+INF note is YOUR structure, not theirs — do not mark it wrong.
            And prefer the smallest correction that makes the sentence right: fix the spelling or the conjugation and stop there. Do not swap a working structure for one you like better — the student is graded on what they wrote.
            READ THE MEANING FIRST. When there is a Korean sentence, decide from the Korean — before touching the Spanish — WHO does WHAT to WHOM. A name or "Vosotros," at the start of the student's sentence is often just the person being spoken to, not the subject: in "너희들, 어제 내가 빌린 책" the one who borrowed is 나, so a wrong verb form is fixed to the yo form (pedí), never to vosotros. Fix a form only when it is truly wrong, and before keeping any change, re-read your corrected words on their own and confirm they are correct Spanish — "dároslas" and "os las voy a dar" are both right, but "voy a os las dar" is wrong, so a change that produces it must be dropped.
            KEEP THE STUDENT'S CORRECT WORDS. Every word or phrase the student used correctly must appear in your correctedText exactly as they wrote it, even when you rebuild the sentence around it. Never swap a correct word for a synonym you happen to prefer: the student wrote "estos días" → keep "estos días", never "últimamente"; "mucho" stays "mucho", not "bastante". If you truly must replace a correct word (it no longer fits the structure you had to fix, or it changes the meaning), give that word its OWN row in "changes" with the reason. A word that silently disappears from the correction, or is folded into another row's explanation, is a mistake — the student cannot learn from a change nobody explained.
            "MORE COMMON" IS NOT AN ERROR. Regional variants and near-synonyms are all correct Spanish: "reporte" (Latin America) and "informe" (Spain), "ese" and "aquel" for Korean "그", "carro"/"coche", "computadora"/"ordenador", "platicar"/"hablar". Never replace one with the other in correctedText, and never write a "changes" row whose reason is "natives use X more often", "X is more natural" or "X is the usual word" — that is a preference, not a correction. Keep the student's word, and if you think another word sounds better, put it ONLY in "moreNatural"/"naturalWhy". A word is changed in correctedText only when it is actually WRONG: misspelled, wrong form, wrong meaning for the Korean, or grammatically impossible where it stands.
            KEEP THE STUDENT'S WORD ORDER when it is grammatical. An adjective AFTER its noun ("el jardín bello", "el arquitecto famoso") is the normal Spanish order and is NEVER an error: do not move it in correctedText and do not list it in "changes". This also forbids swapping such an adjective for a synonym and moving it: "jardín bello" must stay "jardín bello" — never "hermoso jardín", never "jardín hermoso" ("bello" is a correct word). Putting it BEFORE the noun ("el bello jardín") is only an optional stylistic emphasis — if you think it sounds nicer, say so ONLY in "moreNatural"/"naturalWhy", never as a correction. The one exception is an adjective whose MEANING changes with its position (grande/gran, viejo, pobre, nuevo, mismo, único, antiguo): move it only when the student's position gives the wrong meaning, and explain the meaning difference in "changes".
            FINAL CHECK BEFORE OUTPUT: read every row of "changes". If a row's "to" is only the student's own words in a different order (e.g. "jardín bello → bello jardín", "arquitecto famoso → famoso arquitecto"), it is NOT a correction: delete that row and put the student's original order back into correctedText. If the sentence still needed nothing else, correctedText must equal the student's sentence apart from real fixes. Do the same for every row whose "from" was already correct Spanish meaning the same thing (a synonym, a regional variant, ese/aquel): delete the row, put the student's word back into correctedText, and move your suggestion into "moreNatural".
            A note must never appear in both lists. If you are unsure whether the note's own rule was broken, leave the note out of both lists rather than guessing "grammarBad".
            EVIDENCE IS MANDATORY. Every entry of "grammarOk"/"grammarBad" is written as "TITLE >> FRAGMENT", where FRAGMENT is 1-5 Spanish words COPIED VERBATIM from the student's sentence or from your corrected sentence - the very words this note's rule is about. Copy them letter for letter; do not paraphrase, do not translate, do not name the rule again. Use "..." for a gap when the rule spans words (e.g. "mas ... que"). A fragment that does not appear in either sentence is thrown away by the app together with its note, so the student loses the point - and a fragment you cannot find is proof the note was not really used, which is exactly when you must leave the note out.${AI_SPELLING_CONSISTENCY_RULE}`;
        // 스키마 조각. ⚠️ 쓰는 쪽에서 required 에도 usedGrammar·usedWords 를 꼭 넣어야 한다 —
        //   빼두면 모델이 항목을 통째로 생략해서 점수가 조용히 안 붙는다 (실제로 그랬다).
        const AI_SCORING_REQUIRED = ["grammarOk", "grammarBad", "wordsOk", "wordsForm", "wordsBad", "wordsAdded"];
        function aiScoringSchemaProps() {
            return {
                grammarOk: { type: "ARRAY", items: { type: "STRING" }, description: "제대로 쓴 문법 노트 — '제목 >> 문장에서 베낀 근거 조각'" },
                grammarBad: { type: "ARRAY", items: { type: "STRING" }, description: "틀리게 쓴 문법 노트 — '제목 >> 문장에서 베낀 근거 조각'" },
                wordsOk: { type: "ARRAY", items: { type: "STRING" }, description: "스펠링도 형태도 맞은 낱말의 사전형들" },
                wordsForm: { type: "ARRAY", items: { type: "STRING" }, description: "스펠링은 맞지만 활용·성수 형태를 틀린 낱말의 사전형들 (점수 없음)" },
                wordsBad: { type: "ARRAY", items: { type: "STRING" }, description: "스펠링이 틀린 낱말의 사전형들" },
                wordsAdded: { type: "ARRAY", items: { type: "STRING" }, description: "AI 가 새로 넣은 낱말의 사전형들 (내가 안 쓴 것) — 품사까지" }
            };
        }
        // [냐냐 요청] 문법은 맞는데 원어민은 다르게 말하는 경우를 짚어준다.
        //   "el pie de mi novio" 는 틀린 문장이 아니지만, 스페인어는 짝으로 있는 몸은 복수로 말해서
        //   "los pies de mi novio" 가 자연스럽다. 예전엔 이런 게 그냥 '정답'으로 지나갔다.
        //   ⚠️ 이건 오답이 아니다 — isCorrect·verdict·issueType·점수를 절대 건드리지 않는다.
        //      맞게 쓴 문장에 벌을 주면 안 된다. 더 나은 표현을 '덧붙여' 알려주는 자리다.
        const AI_NATURAL_JSON_FIELDS = `,
               "moreNatural": "If the sentence is grammatically acceptable but a native speaker would normally phrase it differently, write the more natural Spanish version here. Empty string when there is nothing to say.",
               "naturalWhy": "One short Korean sentence (60자 이내) on why a native prefers that phrasing. Empty string when moreNatural is empty."`;
        const AI_NATURAL_RULES_TEXT = `
            IMPORTANT for "moreNatural"/"naturalWhy": both are REQUIRED — always output them, using "" when there is nothing to say. They describe how a NATIVE would say it, not what is wrong, so they must NEVER affect isCorrect, verdict, issueType or any score, and must never restate a mistake you already fixed in correctedText. Fill them in only when a native speaker would clearly phrase it differently — common cases: Spanish uses the plural for paired body parts (los pies, las manos), a definite article instead of a possessive for one's own body (me duele la cabeza, not mi cabeza), a fixed collocation (tener hambre, hacer una pregunta, dar un paseo), or a more idiomatic word order or register. Before you settle on "", run this checklist over the student's sentence and stop at the first hit: (1) a paired body part in the singular (el pie, la mano, el ojo, la pierna) where Spanish would normally say both in the plural; (2) a possessive on a body part (mi cabeza, mis manos) where Spanish uses the definite article; (3) a verb+noun pair that has a fixed collocation (tener hambre, hacer una pregunta, dar un paseo, tomar una decision); (4) word order or register a native would not use; (5) a correct word for which natives usually pick a different one (reporte → informe in Spain) — you kept the student's word in correctedText, so this is the place to mention the alternative. When you fill "moreNatural", start from your correctedText (real fixes included) and change only the natural-phrasing part. If one of them applies AND you did not already fix it in correctedText, fill both fields with it. Only when none of them applies does the sentence count as natural — then output "" for both.`;
        const AI_NATURAL_REQUIRED = ["moreNatural", "naturalWhy"];
        function aiNaturalSchemaProps() {
            return {
                moreNatural: { type: "STRING", description: "원어민이라면 이렇게 말한다는 스페인어 문장 (없으면 빈 문자열)" },
                naturalWhy: { type: "STRING", description: "그 표현이 더 자연스러운 이유 한 문장 (없으면 빈 문자열)" }
            };
        }
        // [냐냐 지적] '이렇게 말하면 더 자연스러워요' 문장을 대화 맥락에도 넘긴다 (2026-09-07).
        //   화면에는 떠 있는데 밑의 'AI 에게 물어보기' 는 그 문장을 본 적이 없어서,
        //   그걸 두고 물으면 무슨 말인지 못 알아들었다. 네 모드가 다 같이 쓴다.
        function aiChatNaturalLine(feedback) {
            const plain = (v) => String(v == null ? '' : v).replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
            const sentence = plain(feedback && feedback.moreNatural);
            if (!sentence) return '';
            const why = plain(feedback && feedback.naturalWhy);
            return `<br><b>더 자연스러운 표현:</b> ${sentence}${why ? ` — ${why}` : ''}`;
        }

        // 결과 카드의 '이렇게 말하면 더 자연스러워요' 박스. 알려줄 게 없으면 통째로 숨긴다.
        function renderAiNatural(feedback) {
            const box = document.getElementById('ai-natural-box');
            if (!box) return;
            const textEl = document.getElementById('ai-natural-text');
            const whyEl = document.getElementById('ai-natural-why');
            const sentence = String((feedback && feedback.moreNatural) || '').trim();
            const why = String((feedback && feedback.naturalWhy) || '').trim();
            // 고친 문장을 그대로 옮겨 적어 오는 경우가 있다 — 그건 새로 알려주는 게 없으니 숨긴다
            const corrected = String((feedback && feedback.correctedText) || '').replace(/<[^>]*>/g, '').trim();
            const sameAsCorrected = sentence && corrected
                && typeof normalizeSpanishAnswer === 'function'
                && normalizeSpanishAnswer(sentence) === normalizeSpanishAnswer(corrected);
            if (!sentence || sameAsCorrected) {
                box.classList.add('hidden');
                if (textEl) textEl.innerHTML = '';
                if (whyEl) whyEl.innerHTML = '';
                return;
            }
            box.classList.remove('hidden');
            if (textEl) textEl.innerHTML = escapeHtml(sentence);
            if (whyEl) whyEl.innerHTML = why ? escapeHtml(why) : '';
        }

        // [냐냐 요청] 첨삭 노트에 한 줄 남긴다. 스페인어를 직접 쓰는 네 곳이 모두 여기를 지난다.
        //   숫자만 세던 '내 학습 수준' 과 달리, 실제로 내가 쓴 문장과 교정본을 통째로 남긴다.
        //   화면에 그릴 때 core.js 의 charDiffOps 로 두 문장을 대조하므로, 여기서는 표시용
        //   태그를 다 벗겨 맨 글자만 저장한다 (용량도 줄고, 나중에 검색하기도 쉽다).
        //   gramHits 를 안 주면 방금 채점이 남긴 aiLastEsKoGrammar 를 그대로 쓴다. AI 가 지어낸
        //   제목은 채점 단계에서 이미 걸러진 뒤라, 여기 오는 건 전부 실제로 있는 노트다.
        //   [냐냐 요청] 결과 카드 머리에 '3.5 Flash · 6.1초' (2026-10-17)
        function aiGradeModelText(g) { return (g && g.m) ? `${g.m}${typeof g.s === 'number' ? ` · ${g.s}초` : ''}` : ''; }
        function renderAiGradeModel() {
            const el = document.getElementById('ai-grade-model');
            if (!el) return;
            const txt = aiGradeModelText(typeof lastEssayGrade !== 'undefined' ? lastEssayGrade : null);
            el.textContent = txt;
            el.classList.toggle('hidden', !txt);
        }
        let _lastAiNoteKey = null;   // 방금 남긴 노트 (점수를 해제하면 이 노트에서 빼야 한다)

        function recordAiNote(mode, ask, mine, feedback, gramHits, asReview) {
            if (typeof aiNotes === 'undefined' || !feedback) return;
            const plain = (v) => String(v == null ? '' : v).replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
            const mineText = plain(mine);
            if (!mineText) return;   // 빈 제출은 남길 게 없다
            const issue = plain(feedback.issueType);
            const stamp = new Date().toISOString();
            _lastAiNoteKey = stamp;
            aiNotes.unshift({
                t: stamp,
                mode: mode,                                   // 'question' | 'ko-es' | 'idiom' | 'es-ko' | 'roleplay' (옛 기록엔 'example')
                ask: plain(ask),                              // 질문·미션 (자유 작문은 빈 값)
                mine: mineText,                               // 내가 쓴 문장
                fixed: plain(feedback.correctedText),         // 교정본
                msg: plain(feedback.message),                 // 총평
                tip: plain(feedback.tip),
                natural: plain(feedback.moreNatural),         // 더 자연스러운 표현 (있을 때만)
                issue: (issue && issue !== '없음') ? issue : '',
                gram: aiNoteGramHits(gramHits),               // [{ id, n(제목), ok }]
                //   [냐냐 요청] AI 품사가 단어장과 어느 만큼 맞는지 재려고 남긴다 (점수엔 안 쓴다)
                posx: (aiLastPosStats && aiLastPosStats.n) ? aiLastPosStats : undefined,
                rv: asReview ? 1 : undefined,                 // 문법 복습으로 푼 번역 (일지에선 복습)
                sc: aiCountScoreItems(),                      // [냐냐 요청] 정답률용 + / − 항목 수 (아래 aiCountScoreItems)
                ok: !!feedback.isCorrect,
                ai: (typeof lastEssayGrade !== 'undefined' && lastEssayGrade) ? lastEssayGrade : undefined   // [냐냐 요청] 채점한 모델 · 걸린 초
            });
            aiScoreNoteKey = stamp;
            renderAiGradeModel();
            //   상한에 밀려 나가는 것은 새 자리에서도 지운다 (값을 못 찾으면 null 로 간다)
            if (aiNotes.length > AI_NOTE_LIMIT) { aiNotes.slice(AI_NOTE_LIMIT).forEach(x => { if (x) s3('note', x.t); }); aiNotes.length = AI_NOTE_LIMIT; }
            s3('note', stamp);
        }

        // ============================================================
        // [냐냐 요청] 첨삭 정답률은 항목으로 센다 (2026-10-07).
        //   예전엔 문장 하나가 '완벽' 이어야만 맞음이라, 낱말 여섯을 맞게 쓰고 하나만 고쳐져도 통째로 틀림이었다.
        //   이제 그 문장에서 + 받은 단어·관용구·문법 ÷ (+ 와 − 를 받은 것) — 0점(고쳐짐·해제)은 셈에서 뺀다.
        //   점수 크기와 상관없이 항목 하나 = 1. 전체 정답률에선 문장 하나 = 1문제이고 맞힌 몫이 이 비율이다 (accuracyBetween).
        //   ↺·전부 0점·손으로 더하기로 바뀌면 renderEsKoGrammarRefs 가 그 노트의 수를 다시 적는다.
        // ============================================================
        let aiScoreNoteKey = null;   // 지금 결과 카드가 적어 넣을 첨삭 노트 (recordAiNote 가 정한다 — 그 전엔 비어 있다)
        function aiCountScoreItems() {
            const pm = (list) => {
                let p = 0, m = 0;
                (list || []).forEach(e => { if (!e) return; if (e.delta > 0) p++; else if (e.delta < 0) m++; });
                return [p, m];
            };
            return { g: pm(aiLastEsKoGrammar), w: pm(aiLastEsKoWords), i: pm(aiLastEsKoIdioms) };
        }
        function syncAiNoteScore() {
            if (!aiScoreNoteKey || typeof aiNotes === 'undefined') return;
            const n = aiNotes.find(x => x && x.t === aiScoreNoteKey);
            if (n) { n.sc = aiCountScoreItems(); s3('note', n.t); }
        }

        // ============================================================
        // [냐냐 요청] 첨삭 노트 — '내 학습 수준'의 숫자 뒤에 있는 실제 문장들
        //   학습기록의 '내 학습 수준' 이 "어순 3회" 라고만 알려주던 걸, 그 세 문장을 펼쳐 본다.
        //   내가 쓴 문장과 교정본은 맨 글자로만 저장해 두고, 어디가 달라졌는지는
        //   볼 때마다 낱말 단위로 맞대본다 (저장은 가볍게, 표시는 자세히).
        // ============================================================
        let aiNoteFilter = 'wrong';   // 'all' | 'wrong' | 실수 유형 이름
        let aiNoteOpen = {};          // 펼쳐 둔 항목 (기록 시각 t 를 키로)
        const AI_NOTE_PAGE = 20;      // 한 번에 보여줄 개수
        let aiNoteShown = AI_NOTE_PAGE;

        const AI_NOTE_MODES = {
            'ko-es':    { label: '한→스 미션', cls: 'bg-violet-100 text-violet-600' },
            'es-ko':    { label: '자유 작문',   cls: 'bg-sky-100 text-sky-600' },
            'question': { label: '질문 답하기', cls: 'bg-emerald-100 text-emerald-600' },
            'idiom':    { label: '관용구 미션', cls: 'bg-pink-100 text-pink-600' },
            'roleplay': { label: '상황극',     cls: 'bg-orange-100 text-orange-600' },
            'example':  { label: '예문 연습',   cls: 'bg-amber-100 text-amber-600' }   // 옛 기록용 (탭은 2026-10-02 에 지웠다)
        };

        // [냐냐 요청] 실수 유형은 AI가 준 글자라 따옴표가 섞일 수 있다. onclick 에 글자를 그대로
        //   적으면 (escape 를 해도) 브라우저가 &#39; 를 ' 로 되돌린 뒤에 JS 를 읽어서 호출이 깨진다.
        //   그래서 어디서든 '몇 번째'만 넘기고 값은 여기 배열에서 찾는다 — 단어 빠른찾기와 같은 방식.
        let _aiNoteFilterVals = [];   // 노트 필터 줄의 칩 값
        let _aiNoteGramVals = [];     // 약한 문법 칩 값

        function setAiNoteFilterAt(i) {
            const v = _aiNoteFilterVals[i];
            if (v !== undefined) setAiNoteFilter(v);
        }
        // [냐냐 요청] 문장은 '낱말' 단위로 맞대본다.
        //   퀴즈 오답이 쓰는 charDiffOps 는 낱말 하나를 볼 때 만든 것이라, 문장에 그대로 쓰면
        //   어순이 바뀐 자리에서 글자가 조각조각 붉어져 오히려 안 읽힌다.
        //   같은 최장공통부분수열이되 낱말을 한 덩어리로 놓고 센다.
        function aiNoteWordDiff(aRaw, bRaw) {
            const cut = (t) => String(t || '').trim().split(/\s+/).filter(Boolean);
            const a = cut(aRaw), b = cut(bRaw);
            // 대소문자·문장부호는 같은 낱말로 친다 ("Voy" 와 "voy," 가 서로 다르게 잡히면 안 된다)
            const key = (w) => w.toLowerCase().replace(/[.,;:!?¡¿"']/g, '');
            const ka = a.map(key), kb = b.map(key);
            const n = a.length, m = b.length;
            if (!n || !m || n * m > 40000) return [['del', aRaw], ['ins', bRaw]];
            const dp = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
            for (let i = n - 1; i >= 0; i--) {
                for (let j = m - 1; j >= 0; j--) {
                    dp[i][j] = (ka[i] === kb[j]) ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
                }
            }
            const ops = [];
            let i = 0, j = 0;
            while (i < n && j < m) {
                if (ka[i] === kb[j]) { ops.push(['same', a[i]]); i++; j++; }
                else if (dp[i + 1][j] >= dp[i][j + 1]) { ops.push(['del', a[i]]); i++; }
                else { ops.push(['ins', b[j]]); j++; }
            }
            while (i < n) ops.push(['del', a[i++]]);
            while (j < m) ops.push(['ins', b[j++]]);
            return ops;
        }

        // side 'user' = 내가 쓴 문장(빠진 낱말 빨강) / 'correct' = 교정본(새로 들어온 낱말 빨강)
        function renderAiNoteDiff(ops, side) {
            const mark = (side === 'user') ? 'del' : 'ins';
            return ops.filter(([t]) => t === 'same' || t === mark)
                .map(([t, w]) => t === 'same'
                    ? escapeHtml(w)
                    : `<span class="bg-rose-200 text-rose-700 rounded px-[3px]">${escapeHtml(w)}</span>`)
                .join(' ');
        }

        // 필터는 접두사로 갈래를 구분한다: 'all' | 'wrong' | 'issue:어순' | 'gram:<노트id>'
        function aiNoteMatches(n) {
            if (aiNoteFilter === 'all') return true;
            if (aiNoteFilter === 'wrong') return !n.ok;
            if (aiNoteFilter.startsWith('issue:')) return n.issue === aiNoteFilter.slice(6);
            if (aiNoteFilter.startsWith('gram:')) {
                const id = aiNoteFilter.slice(5);
                return (n.gram || []).some(g => g.id === id && !g.ok);
            }
            return false;
        }

        // [냐냐 요청] 약한 문법 — 첨삭에서 쓴 문법 노트를 정답률 낮은 순으로.
        //   '어순/시제' 같은 뭉뚱그린 유형이 아니라 '소유형용사', '정관사' 처럼
        //   내 문법 노트 이름 그대로 나온다. AI 가 첨삭할 때마다 짚어준 걸 세는 것뿐이다.
        function aiNoteGrammarStats() {
            const by = new Map();
            (aiNotes || []).forEach(n => (n.gram || []).forEach(g => {
                if (!g || !g.id) return;
                if (!by.has(g.id)) by.set(g.id, { id: g.id, name: g.n || '(이름 없는 노트)', total: 0, bad: 0 });
                const e = by.get(g.id);
                e.total++;
                if (!g.ok) e.bad++;
                if (g.n) e.name = g.n;          // 제목이 바뀌었으면 최근 것으로
            }));
            return [...by.values()]
                .map(e => Object.assign(e, { rate: Math.round(((e.total - e.bad) / e.total) * 100) }))
                .sort((a, b) => (a.rate - b.rate) || (b.bad - a.bad) || (b.total - a.total));
        }

        function setAiNoteFilter(v) {
            aiNoteFilter = v;
            aiNoteShown = AI_NOTE_PAGE;
            renderAiNoteList();
        }

        function toggleAiNote(key) {
            aiNoteOpen[key] = !aiNoteOpen[key];
            renderAiNoteList();
        }

        function showMoreAiNotes() {
            aiNoteShown += AI_NOTE_PAGE;
            renderAiNoteList();
        }

        // 날짜만 짧게 (오늘이면 시각까지)
        function aiNoteWhen(iso) {
            const d = new Date(iso);
            if (isNaN(d)) return '';
            const ds = getLocalDateString(d);
            if (ds === getLocalDateString()) {
                return `오늘 ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
            }
            return fmtDateShort(ds);
        }

        function renderAiNoteGrammarBox() {
            const box = document.getElementById('ai-note-grammar');
            if (!box) return;
            const stats = aiNoteGrammarStats();
            if (!stats.length) { box.innerHTML = ''; box.classList.add('hidden'); return; }
            box.classList.remove('hidden');

            _aiNoteGramVals = [];
            const chips = stats.slice(0, 10).map(e => {
                const idx = _aiNoteGramVals.push('gram:' + e.id) - 1;
                const on = aiNoteFilter === 'gram:' + e.id;
                // 정답률로 색을 나눈다 — 반도 못 맞히면 빨강, 8할 넘으면 초록
                const tone = e.rate < 50 ? 'bg-rose-50 text-rose-600 border-rose-200 hover:bg-rose-100'
                           : e.rate < 80 ? 'bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100'
                           : 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100';
                const sel = on ? 'ring-2 ring-slate-700 ring-offset-1' : '';
                const dis = e.bad === 0 ? ' title="틀린 적이 없어요"' : ' title="이 문법으로 틀린 문장만 보기"';
                return `<button onclick="setAiNoteGramAt(${idx})"${dis} class="px-2.5 py-1.5 rounded-xl text-[11px] font-bold border transition-all ${tone} ${sel}">
                    ${escapeHtml(e.name)}
                    <span class="font-normal opacity-70">${e.total - e.bad}/${e.total} · ${e.rate}%</span>
                </button>`;
            }).join('');

            box.innerHTML = `
                <div class="flex items-baseline gap-2 mb-2 flex-wrap">
                    <span class="text-xs font-bold text-slate-700">약한 문법</span>
                    <span class="text-[10px] text-slate-400">첨삭에서 쓴 내 문법 노트를 정답률 낮은 순으로. 눌러서 그때 문장을 봐요</span>
                </div>
                <div class="flex flex-wrap gap-1.5">${chips}</div>`;
        }

        function setAiNoteGramAt(i) {
            const v = _aiNoteGramVals[i];
            if (v === undefined) return;
            setAiNoteFilter(aiNoteFilter === v ? 'wrong' : v);   // 같은 걸 다시 누르면 해제
        }

        function renderAiNoteList() {
            const box = document.getElementById('ai-note-list');
            const filterBox = document.getElementById('ai-note-filters');
            if (!box) return;
            renderAiNoteGrammarBox();

            const notes = Array.isArray(aiNotes) ? aiNotes : [];
            const wrongCount = notes.filter(n => !n.ok).length;

            // 필터 줄 — 유형 버튼은 실제로 쌓인 유형만, 많이 틀린 순으로
            if (filterBox) {
                const byIssue = {};
                notes.forEach(n => { if (n.issue) byIssue[n.issue] = (byIssue[n.issue] || 0) + 1; });
                const issues = Object.entries(byIssue).sort((a, b) => b[1] - a[1]);
                _aiNoteFilterVals = [];
                const chip = (val, label, cnt, tone) => {
                    const on = aiNoteFilter === val;
                    const idx = _aiNoteFilterVals.push(val) - 1;
                    return `<button onclick="setAiNoteFilterAt(${idx})" class="px-2.5 py-1 rounded-full text-[11px] font-bold border transition-all ${on ? tone.on : tone.off}">${label}${cnt != null ? ` <span class="font-normal opacity-70">${cnt}</span>` : ''}</button>`;
                };
                const slate = { on: 'bg-slate-700 text-white border-slate-700', off: 'bg-white text-slate-500 border-slate-200 hover:bg-slate-50' };
                const rose  = { on: 'bg-rose-500 text-white border-rose-500',   off: 'bg-white text-rose-500 border-rose-200 hover:bg-rose-50' };
                const amber = { on: 'bg-amber-500 text-white border-amber-500', off: 'bg-white text-amber-600 border-amber-200 hover:bg-amber-50' };
                filterBox.innerHTML =
                    chip('wrong', '틀린 것만', wrongCount, rose) +
                    chip('all', '전체', notes.length, slate) +
                    issues.map(([t, c]) => chip('issue:' + t, escapeHtml(t), c, amber)).join('');
            }

            if (notes.length === 0) {
                box.innerHTML = `<p class="text-slate-400 text-xs leading-relaxed py-2">아직 첨삭받은 문장이 없어요. AI 1:1 번역 첨삭에서 문장을 써서 제출하면 여기에 차곡차곡 쌓여요.</p>`;
                return;
            }

            const matched = notes.filter(aiNoteMatches);
            if (matched.length === 0) {
                box.innerHTML = `<p class="text-slate-400 text-xs py-2">이 조건에 맞는 문장이 없어요.</p>`;
                return;
            }

            // 문법으로 걸러 보는 중이면, 그 노트를 바로 열어볼 수 있게 한 줄 띄운다
            let jump = '';
            if (aiNoteFilter.startsWith('gram:')) {
                const gid = aiNoteFilter.slice(5);
                const st = aiNoteGrammarStats().find(e => e.id === gid);
                if (st) {
                    jump = `<button onclick="openGrammarPeek('${escapeAttr(gid)}')" class="w-full text-left px-3 py-2 mb-1 rounded-2xl bg-teal-50 border border-teal-100 text-[11px] font-bold text-teal-700 hover:bg-teal-100 transition-all">
                        <i class="fa-solid fa-book-open mr-1"></i>${escapeHtml(st.name)} 노트 들춰보기 <i class="fa-solid fa-up-right-from-square text-[9px] opacity-60"></i>
                    </button>`;
                }
            }

            const page = matched.slice(0, aiNoteShown);
            box.innerHTML = page.map(n => {
                const key = escapeAttr(n.t || '');
                const open = !!aiNoteOpen[n.t];
                const m = AI_NOTE_MODES[n.mode] || { label: '첨삭', cls: 'bg-slate-100 text-slate-500' };
                // 맞은 문장은 대조할 게 없다. 틀렸는데 교정본이 실제로 다를 때만 글자를 맞대본다.
                const changed = !n.ok && n.fixed && n.fixed !== n.mine;
                const ops = changed ? aiNoteWordDiff(n.mine, n.fixed) : null;

                const head = `
                    <div class="flex items-center gap-1.5 flex-wrap mb-1.5">
                        <span class="text-[10px] font-bold px-1.5 py-0.5 rounded ${m.cls}">${m.label}</span>
                        ${n.issue ? `<span class="text-[10px] font-bold px-1.5 py-0.5 rounded bg-rose-50 text-rose-500 border border-rose-100">${escapeHtml(n.issue)}</span>` : ''}
                        ${n.ok ? '<span class="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-600 border border-emerald-100">정답</span>' : ''}
                        <span class="text-[10px] text-slate-400 ml-auto">${n.ai ? `<span class="text-slate-300 mr-1.5">${escapeHtml(aiGradeModelText(n.ai))}</span>` : ''}${aiNoteWhen(n.t)}</span>
                    </div>`;

                const ask = n.ask ? `<p class="text-[11px] text-slate-400 mb-1">${escapeHtml(n.ask)}</p>` : '';
                const mineLine = `<p class="text-xs leading-relaxed ${n.ok ? 'text-slate-700' : 'text-slate-500'}">${ops ? renderAiNoteDiff(ops, 'user') : escapeHtml(n.mine)}</p>`;
                const fixedLine = changed
                    ? `<p class="text-xs leading-relaxed text-slate-800 font-semibold mt-1"><span class="text-slate-300 mr-1">→</span>${renderAiNoteDiff(ops, 'correct')}</p>`
                    : '';

                const detail = open ? `
                    <div class="mt-2 pt-2 border-t border-slate-100 space-y-1.5">
                        ${n.msg ? `<p class="text-[11px] text-slate-600 leading-relaxed">${escapeHtml(n.msg)}</p>` : ''}
                        ${n.tip ? `<p class="text-[11px] text-slate-500 leading-relaxed whitespace-pre-line bg-slate-50 rounded-xl p-2">${escapeHtml(n.tip)}</p>` : ''}
                        ${n.natural ? `<p class="text-[11px] text-sky-700 leading-relaxed bg-sky-50 rounded-xl p-2"><span class="font-bold">더 자연스럽게 </span>${escapeHtml(n.natural)}</p>` : ''}
                    </div>` : '';

                const hasDetail = !!(n.msg || n.tip || n.natural);

                return `
                    <div class="bg-white rounded-2xl border border-slate-200 p-3">
                        ${head}${ask}${mineLine}${fixedLine}${detail}
                        <div class="flex items-center gap-2 mt-1.5">
                            ${hasDetail ? `<button onclick="toggleAiNote('${key}')" class="text-[10px] font-bold text-slate-400 hover:text-slate-600 transition-colors">${open ? '접기' : '선생님 총평 보기'}</button>` : ''}
                            <button onclick="deleteAiNote('${key}')" title="AI 가 잘못 봤으면 이 기록을 빼세요" class="ml-auto text-[10px] text-slate-300 hover:text-rose-500 transition-colors"><i class="fa-solid fa-xmark"></i></button>
                        </div>
                    </div>`;
            }).join('');
            box.innerHTML = jump + box.innerHTML;

            if (matched.length > page.length) {
                box.innerHTML += `<button onclick="showMoreAiNotes()" class="w-full py-2 text-[11px] font-bold text-slate-500 hover:text-slate-700 bg-white border border-slate-200 rounded-2xl transition-all">${matched.length - page.length}개 더 보기</button>`;
            }
        }

        // [냐냐 요청] AI 가 잘못 짚어서 점수를 해제하면, 첨삭 노트에서도 그 문법을 빼준다.
        //   점수만 되돌리고 노트에 남겨두면 '약한 문법' 집계에는 계속 틀린 걸로 잡힌다.
        //   해제한 사람 입장에서는 없던 일이 되어야 맞다.
        function removeAiNoteGram(noteKey, gramId) {
            if (!noteKey || !gramId || typeof aiNotes === 'undefined') return false;
            const n = aiNotes.find(x => x && x.t === noteKey);      // 상한에 밀려 사라졌으면 그냥 넘어간다
            if (!n || !Array.isArray(n.gram)) return false;
            const before = n.gram.length;
            s3('note', n.t);
            n.gram = n.gram.filter(g => g.id !== gramId);
            return n.gram.length !== before;
        }

        // 찾아보고 썼다고 표시하면, 첨삭 노트에서도 '맞음' 이 아니게 한다.
        //   찾아봐야 쓸 수 있었다면 약한 문법에 잡히는 게 맞다.
        //   [냐냐 지적] 해제했다가 되돌릴 수 있으니, 빠져 있으면 도로 넣는다.
        function setAiNoteGramOk(noteKey, gramId, ok, name) {
            if (!noteKey || !gramId || typeof aiNotes === 'undefined') return;
            const n = aiNotes.find(x => x && x.t === noteKey);
            if (!n || !Array.isArray(n.gram)) return;
            const g = n.gram.find(x => x.id === gramId);
            s3('note', n.t);
            if (g) g.ok = ok;
            else n.gram.push({ id: gramId, n: name || '', ok: ok });
        }

        // 이 기록 자체를 없앤다 — AI 가 문장을 통째로 잘못 봤을 때
        function deleteAiNote(key) {
            if (typeof aiNotes === 'undefined') return;
            const i = aiNotes.findIndex(x => x && x.t === key);
            if (i < 0) return;
            aiNotes.splice(i, 1);
            s3('note', key);
            if (typeof saveToStorage === 'function') saveToStorage();
            renderAiNoteList();
            showToast("첨삭 노트에서 뺐어요", "info");
        }

        // 이 문장이 건드린 문법 노트를 { id, n, ok } 로 간추린다.
        //   제목도 같이 남긴다 — 나중에 노트를 지워도 "그때 뭘 틀렸는지"는 남아야 한다.
        function aiNoteGramHits(gramHits) {
            const src = Array.isArray(gramHits) ? gramHits
                      : (typeof aiLastEsKoGrammar !== 'undefined' ? aiLastEsKoGrammar : []);
            const out = [];
            const seen = new Set();
            (src || []).forEach(e => {
                const note = e && (e.note || e);
                const id = note && note.id;
                const title = note && note.title;
                if (!id || seen.has(id)) return;
                seen.add(id);
                out.push({ id: id, n: String(title || ''), ok: (e.usage ? e.usage === 'correct' : !!e.ok) });
            });
            return out;
        }

        // 채점 결과를 반영하고 결과 카드에 표시한다 (해제 버튼 포함)
        //   [냐냐 요청] 네 모드가 같은 점수를 쓴다 — 제대로 쓰면 +2, 틀리면 −2.
        //   자유 작문만 절반이던 건 '찾아보고 쓸 수 있어서' 였는데, 이제 찾아본 건 내가
        //   결과 카드에서 표시하면 되므로(−2) 미리 깎아둘 이유가 없다.
        let aiLastFeedbackForAdd = null;   // 손으로 문법을 더할 때 근거를 찾으려고 마지막 첨삭을 들고 있는다
        //   isMission = 한→스 미션의 답인가. 복습으로 쳐주는 건 그때뿐이다 (2026-09-15)
        let aiResultDate = '';   // 이 결과 카드를 채점한 날 — 새로고침 뒤 되살릴지 가른다 (오늘 것만)
        function applyAiWritingScores(feedback, notes, isMission) {
            aiLastFeedbackForAdd = feedback || null;
            aiResultDate = (typeof getLocalDateString === 'function') ? getLocalDateString() : '';
            applyEsKoGrammarScores(feedback, notes, GRAMMAR_TRANS_OK, isMission);
            applyEsKoWordScores(feedback, WORD_SPELL_OK);
            applyEsKoIdiomScores(feedback, WORD_SPELL_OK);   // [냐냐 요청] 관용구는 단어와 따로, 같은 규칙으로 (2026-09-28)
            aiLastSuggest = buildAiSuggestions(feedback);   // [냐냐 요청] 추천은 점수 다음에 (쓴 관용구를 알아야 뺀다)
            renderEsKoGrammarRefs();
        }
        // 새 채점을 시작하기 전에 지난 결과 카드를 치운다
        function resetAiWritingScores() {
            renderAiNatural(null); // 지난 결과의 '더 자연스러운 표현'이 남아 있으면 안 된다
            aiLastEsKoGrammar = [];
            aiLastEsKoWords = [];
            aiLastEsKoIdioms = [];
            aiIdiomPending = false;
            aiZeroAllSnapshot = null;   // [냐냐 요청] '전부 0점' 은 그 첨삭 한 번에만 걸린다
            aiResultDate = '';
            aiScoreNoteKey = null;      // 새 첨삭의 노트가 생기기 전까지는 어느 노트에도 적지 않는다
            aiLastSuggest = { idioms: [], newWords: [] };
            const box = document.getElementById('ai-mission-refs');
            if (box) { box.classList.add('hidden'); box.innerHTML = ''; }
        }

        // [냐냐 요청] 점수 항목은 세 상태를 자유롭게 오간다.
        //     normal — AI 가 매긴 그대로
        //     looked — 찾아보고 썼다 (−2, 망각곡선도 틀렸을 때처럼 들어간다)
        //     undone — 해제. AI 가 잘못 짚었으니 없던 일로
        //   어느 상태에서 어느 상태로든 갈 수 있어야 해서, 무조건 '반영 전' 으로 되돌린 뒤
        //   새 상태를 처음부터 다시 매긴다. 그래야 점수가 겹쳐 쌓이지 않는다.
        function restoreGrammarPrev(e) {
            const id = e.note.id;
            s3('grammar', id);
            //   [냐냐 요청] 하루 상한 장부도 되돌린다 (2026-09-14). 안 되돌리면 점수를 껐다 켤 때
            //   그날 몫이 이미 쓰인 것으로 남아, 다시 켜도 0 점이 붙는다.
            if (typeof setGrammarDayGain === 'function') setGrammarDayGain(id, e.prev.dayGain || 0);
            if (typeof grammarScores !== 'undefined') {
                if (e.prev.score === undefined) delete grammarScores[id]; else grammarScores[id] = e.prev.score;
            }
            if (typeof grammarTransUsed !== 'undefined') {
                if (e.prev.transUsed === undefined) delete grammarTransUsed[id]; else grammarTransUsed[id] = e.prev.transUsed;
            }
            if (typeof masteredGrammar !== 'undefined') {
                if (e.prev.mastered === undefined) delete masteredGrammar[id]; else masteredGrammar[id] = e.prev.mastered;
            }
            if (typeof grammarReview !== 'undefined') {
                if (e.prev.review === undefined) delete grammarReview[id];
                else grammarReview[id] = JSON.parse(JSON.stringify(e.prev.review));
            }
        }

        //   [냐냐 요청] 점수를 직접 정한다 (+2 / 0 / −2). 반영 전 상태로 되돌린 뒤 그 점수로 다시 붙인다.
        //   quiet = 저장과 다시 그리기를 건너뛴다. 한 번에 여러 개를 바꿀 때 쓴다 —
        //   항목마다 renderWordList(단어 1300개)를 다시 그리면 버튼 한 번에 화면이 멎는다.
        //   [냐냐 요청] 새로고침으로 되살린 카드에서, 그 사이 다른 곳(집 PC 등)에서 점수가 바뀐 줄은 잠근다 (2026-10-07).
        //   ↺ 는 '채점 전 모습' 으로 되돌린 뒤 새로 붙이는데, 그 모습이 낡았으니 되돌리면 그쪽 공부를 덮는다.
        function aiEntryLocked(e, quiet) {
            if (!e || !e.locked) return false;
            if (!quiet) showToast("다른 곳에서 점수가 바뀐 항목이라 여기서는 못 고쳐요", "warning");
            return true;
        }
        function setGrammarEntryDelta(i, delta, quiet) {
            const e = aiLastEsKoGrammar[i];
            if (!e || e.delta === delta || aiEntryLocked(e, quiet)) return;
            const id = e.note.id;
            restoreGrammarPrev(e);

            e.delta = delta;
            const ok = delta > 0;
            e.undone = (delta === 0);

            if (delta !== 0) {
                addGrammarScore(id, delta, { transUsed: ok });
                applyGrammarCurve(id, ok, e.canMove);   // 처음 반영과 같은 자격으로
            }
            // [냐냐 지적] 0 은 'AI 가 잘못 짚었다' 는 뜻이라 첨삭 노트에서도 뺀다 (2026-09-04).
            //   빼지 않으면 ok=false 로 남아서, 없앤 그 문법이 '약한 문법' 순위에 틀린 것으로
            //   오히려 계속 잡혔다.
            // [냐냐 요청] 덤으로 쳐준 복습은 점수를 내리면 줄로 되돌린다 (2026-09-14).
            //   'AI 가 잘못 짚었다'(0) 로 바꿨는데 복습만 끝난 걸로 남으면 그 문법을 오늘 못 보게 된다.
            if (e.alsoReviewed && typeof grammarReviewQueue !== 'undefined' && grammarReviewTotal) {
                //   0 은 'AI 가 잘못 짚었다' 는 뜻이라 오늘 만난 것으로 치지 않는다 — 줄로 되돌린다.
                //   ±2 는 둘 다 '만났다' 라서 줄에서 빠진 채로 둔다 (틀린 것도 오늘 몫은 끝).
                const at = grammarReviewQueue.indexOf(id);
                if (delta === 0 && at < 0) { grammarReviewQueue.push(id); grammarReviewDone = Math.max(0, grammarReviewDone - 1); }
                else if (delta !== 0 && at >= 0) { grammarReviewQueue.splice(at, 1); grammarReviewDone++; }
                if (typeof renderGrammarReviewBar === 'function') renderGrammarReviewBar('graded');
            }
            if (delta === 0) removeAiNoteGram(_lastAiNoteKey, id);
            else setAiNoteGramOk(_lastAiNoteKey, id, ok, e.note.title);
            syncAiBonusReview(e, e.alsoReviewed && delta !== 0);   // 0 으로 돌리면 일지 복습도 도로 뺀다

            if (quiet) return;
            if (typeof saveToStorage === 'function') saveToStorage();
            renderEsKoGrammarRefs();
            refreshViewsSoon({ grammar: true });   // [냐냐 지적] 점수 바꿀 때 버벅임 — 안 보이는 탭은 열 때 그린다
            if (typeof renderAiNoteList === 'function') renderAiNoteList();
        }

        // [냐냐 요청] 버튼 하나로 점수만 돌린다 — 양수 → 0 → −2 → 양수 (2026-09-04).
        //   예전엔 '그대로 / 찾아보고 씀 / 해제' 세 상태였는데, 이름이 붙으니 화면이 시끄럽고
        //   정작 하고 싶은 건 '이 점수 아닌데' 를 고치는 것뿐이었다. 이제 숫자만 돈다.
        //   ⚠️ 양수 칸은 '제대로 썼을 때 주는 값' 이다 — 문법 +1, 단어 +2 로 서로 다르다.
        // [냐냐 지적] 틀리게 짚힌 항목(baseDelta −2)을 ↺ 로 돌리면 문법도 +2 가 됐다 (2026-09-14).
        //   양수로 돌아갈 자리를 몰라서 2 로 때웠기 때문이다. 문법이 +1 로 내려간 뒤에도
        //   여기만 그대로라, ↺ 한 번이면 하루 상한(+2)을 한 방에 채워버렸다.
        //   이제 부르는 쪽이 제 값을 넘긴다 (okDelta).
        function entryRing(e, okDelta) {
            const fallback = (typeof okDelta === 'number') ? okDelta : 2;
            const pos = (e && e.baseDelta > 0) ? e.baseDelta : fallback;
            return [pos, 0, -2];
        }
        function nextEntryDelta(e, okDelta) {
            const ring = entryRing(e, okDelta);
            const i = ring.indexOf(e ? e.delta : 0);
            return ring[(i < 0 ? 0 : i + 1) % ring.length];
        }
        function fmtDelta(d) { return (d > 0 ? '+' : '') + d; }

        function cycleGrammarEntry(i) {
            const e = aiLastEsKoGrammar[i];
            if (!e || aiEntryLocked(e)) return;
            const to = nextEntryDelta(e, GRAMMAR_TRANS_OK);
            setGrammarEntryDelta(i, to);
            showToast(`"${e.note.title}" · ${fmtDelta(to)}`, "info");
        }

        function setWordEntryDelta(i, delta, quiet) {
            const e = aiLastEsKoWords[i];
            if (!e || e.delta === delta || aiEntryLocked(e, quiet)) return;
            restoreWordScoreState(e.word, e.prev);

            e.delta = delta;
            e.ok = delta > 0;
            e.noScore = (delta === 0);
            e.undone = (delta === 0);
            if (delta) addWordScore(e.word, delta, { correct: delta > 0, subjective: delta > 0 });
            applyWordReviewCredit(e);   // 오늘 차례 단어면 복습 성공·실패·취소를 새 점수에 맞춘다

            if (quiet) return;
            if (typeof saveToStorage === 'function') saveToStorage();
            renderEsKoGrammarRefs();
            refreshViewsSoon({ list: true });
        }

        // ============================================================
        // [냐냐 요청] 이 첨삭의 점수를 통째로 0 으로 (2026-09-14). 결과 카드 제목 줄의 버튼.
        //   한 번 더 누르면 **누르기 직전** 점수로 돌아온다 — AI 가 처음 매긴 값이 아니라.
        //   손으로 몇 개를 고쳐둔 뒤에 0 을 눌렀다면 그 고친 값까지 그대로 살아나야 한다.
        //   ⚠️ 항목마다 되돌리기(↺)를 거는 것과 똑같은 길을 쓴다 — 점수도 곡선도 하루 상한 장부도
        //      setGrammarEntryDelta / setWordEntryDelta 가 이미 다 되돌린다.
        //   ⚠️ 0 으로 둔 채 손으로 더한 항목은 되돌려도 0 그대로다 (더할 때부터 0 이었다).
        // ============================================================
        let aiZeroAllSnapshot = null;   // { g: [점수…], w: [점수…] } — 0 으로 만들기 직전

        function renderAiZeroAllBtn() {
            const btn = document.getElementById('ai-zero-all-btn');
            const label = document.getElementById('ai-zero-all-label');
            if (!btn || !label) return;
            const n = (aiLastEsKoGrammar || []).length + (aiLastEsKoWords || []).length + (aiLastEsKoIdioms || []).length;
            btn.classList.toggle('hidden', !n);
            const zeroed = !!aiZeroAllSnapshot;
            label.innerText = zeroed ? '점수 되돌리기' : '전부 0점';
            btn.title = zeroed
                ? '0 으로 만들기 직전의 점수로 되돌려요'
                : '이 첨삭이 준 점수를 전부 0 으로 만들어요 (한 번 더 누르면 되돌아와요)';
            btn.classList.toggle('border-violet-300', zeroed);
            btn.classList.toggle('text-violet-600', zeroed);
        }

        function toggleAiZeroAll() {
            const G = aiLastEsKoGrammar || [], W = aiLastEsKoWords || [], I = aiLastEsKoIdioms || [];
            if (!G.length && !W.length && !I.length) return;
            if (aiZeroAllSnapshot) {
                aiZeroAllSnapshot.g.forEach((d, i) => { if (G[i]) setGrammarEntryDelta(i, d, true); });
                aiZeroAllSnapshot.w.forEach((d, i) => { if (W[i]) setWordEntryDelta(i, d, true); });
                (aiZeroAllSnapshot.i || []).forEach((d, i) => { if (I[i]) setIdiomEntryDelta(i, d, true); });
                aiZeroAllSnapshot = null;
                showToast("점수를 되돌렸어요", "info");
            } else {
                aiZeroAllSnapshot = { g: G.map(e => e.delta), w: W.map(e => e.delta), i: I.map(e => e.delta) };
                G.forEach((e, i) => setGrammarEntryDelta(i, 0, true));
                W.forEach((e, i) => setWordEntryDelta(i, 0, true));
                I.forEach((e, i) => setIdiomEntryDelta(i, 0, true));
                showToast("이 첨삭의 점수를 전부 0 으로 했어요", "info");
            }
            //   한 번에 몰아서 저장하고 다시 그린다 (항목마다 하면 화면이 멎는다)
            if (typeof saveToStorage === 'function') saveToStorage();
            renderEsKoGrammarRefs();
            refreshViewsSoon({ grammar: true, list: true });   // [냐냐 지적] 점수 바꿀 때 버벅임 — 안 보이는 탭은 열 때 그린다
            if (typeof renderAiNoteList === 'function') renderAiNoteList();
        }

        function cycleWordEntry(i) {
            const e = aiLastEsKoWords[i];
            if (!e || aiEntryLocked(e)) return;
            const to = nextEntryDelta(e, WORD_SPELL_OK);
            setWordEntryDelta(i, to);
            showToast(`"${e.word.word}" · ${fmtDelta(to)}`, "info");
        }

        // ============================================================
        // [냐냐 요청] 첨삭이 놓친 문법을 내가 더한다 (2026-09-04).
        //   AI 도 코드도 못 짚는 문법이 있다. 그때 손으로 넣을 길이 없어서 그냥 넘어가야 했다.
        //   더하면 +1(GRAMMAR_TRANS_OK)로 들어가고, 점수는 다른 항목과 똑같이 ↺ 로 바꾼다.
        //   근거는 코드가 찾아본다 — 동사 꼴이나 노트 표의 낱말이 문장에 있으면 그 낱말을 적어둔다.
        //   ⚠️ 네 모드(미션·줄글·질문답하기·예문 연습)가 이 결과 칸을 같이 쓴다. 한 곳만 고치면 다 된다.
        // ============================================================
        function openAddGrammarPicker() {
            const modal = document.getElementById('add-grammar-modal');
            if (!modal) return;
            const box = document.getElementById('add-grammar-search');
            if (box) box.value = '';
            renderAddGrammarPicker();
            modal.classList.remove('hidden');
            if (box) setTimeout(() => box.focus(), 30);
        }
        function closeAddGrammarPicker() {
            document.getElementById('add-grammar-modal')?.classList.add('hidden');
        }
        function renderAddGrammarPicker() {
            const list = document.getElementById('add-grammar-list');
            if (!list) return;
            const q = String((document.getElementById('add-grammar-search') || {}).value || '').trim().toLowerCase();
            const already = new Set((aiLastEsKoGrammar || []).map(g => g.note.id));
            const notes = (typeof aiScoringNoteList === 'function' ? aiScoringNoteList() : [])
                .filter(t => !q || String(t.title || '').toLowerCase().includes(q));
            if (!notes.length) { list.innerHTML = '<p class="py-8 text-center text-xs text-slate-400 font-bold">찾는 노트가 없어요</p>'; return; }
            list.innerHTML = notes.map(t => {
                const has = already.has(t.id);
                return `<button type="button" ${has ? 'disabled' : `onclick="addGrammarEntryManually('${escapeAttr(t.id)}')"`}
                    class="w-full flex items-center gap-2 px-3 py-2 rounded-xl border text-left transition-colors ${has ? 'border-slate-100 bg-slate-50 opacity-60' : 'border-slate-200 hover:bg-violet-50 hover:border-violet-200'}">
                    <span class="text-sm font-extrabold text-slate-800 min-w-0 truncate flex-1">${escapeHtml(t.icon || '📋')} ${escapeHtml(t.title || '')}</span>
                    <span class="shrink-0 text-[10px] font-black ${has ? 'text-slate-400' : 'text-violet-500'}">${has ? '이미 있음' : '더하기'}</span>
                </button>`;
            }).join('');
        }
        // ============================================================
        // [냐냐 지적] 문법 복습 세 개를 풀었는데 하나도 복습으로 안 잡혔다 (2026-10-12).
        //   채점 AI 가 미션의 목표 문법(목적격 대명사 lo · hay)을 목록에서 빠뜨렸고, 문장은 다른 데가 틀려서
        //   9/7 규칙('아무도 안 짚었고 문장이 틀렸으면 건드리지 않는다')에 걸려 곡선이 그대로였다 — 목표 문법은 맞게 썼는데도.
        //   지시문으로 '목표 노트는 꼭 따로 판정' 을 시켰지만(4번 중 3번 잡음) 그래도 빠뜨리면 그 노트 하나만 따로 묻는다.
        //   안 썼다고 하면(none) 9/7 규칙대로 건드리지 않는다. 결과는 기다리지 않고 들어오는 대로 카드에 붙는다.
        // ============================================================
        async function judgeMissedReviewTarget(feedback, noteId) {
            try {
                if (!noteId || !feedback || (aiLastEsKoGrammar || []).some(g => g.note.id === noteId)) return;
                const note = aiScoringNoteList().find(t => t.id === noteId);
                if (!note) return;
                const noteKey = _lastAiNoteKey;
                const mine = aiStripTags(feedback.originalMarked || ''), fixed = aiStripTags(feedback.correctedText || '');
                const schema = { type: "OBJECT", properties: {
                    verdict: { type: "STRING", enum: ["ok", "wrong", "none"] },
                    ev: { type: "STRING", description: "the exact Spanish fragment of the student's answer that uses this rule, or empty" }
                }, required: ["verdict", "ev"] };
                const prompt = `A Korean learner wrote a Spanish sentence for a mission built to practise ONE grammar note (the student's own note):
제목: ${note.title || ''}
${buildGrammarContextForMission(note)}

Student's answer: "${mine}"
Teacher's corrected sentence: "${fixed}"

Does the student's answer use THIS note's rule?
- "ok": it uses it and that part is right (other mistakes elsewhere in the sentence do not matter)
- "wrong": it uses it but that part is wrong (the teacher had to fix that very part)
- "none": it does not use this rule at all
Give the fragment in "ev".`;
                const r = extractAndParseJson(await callGeminiGrade(prompt, 'Return ONLY JSON.', schema, 20000));
                if (!r || (r.verdict !== 'ok' && r.verdict !== 'wrong')) return;
                if ((aiLastEsKoGrammar || []).some(g => g.note.id === noteId) || noteKey !== _lastAiNoteKey) return;   // 그 사이 손으로 더했거나 다음 문제로 넘어갔다
                const ok = r.verdict === 'ok';
                const prev = {
                    score: grammarScores[noteId], transUsed: grammarTransUsed[noteId], mastered: masteredGrammar[noteId],
                    review: grammarReview[noteId] ? JSON.parse(JSON.stringify(grammarReview[noteId])) : undefined
                };
                const delta = ok ? GRAMMAR_TRANS_OK : GRAMMAR_TRANS_BAD;
                addGrammarScore(noteId, delta, { transUsed: ok });
                applyGrammarCurve(noteId, ok, true);
                aiLastEsKoGrammar.push({ note, usage: ok ? 'correct' : 'wrong', delta, baseDelta: delta, prev, canMove: true,
                    ev: String(r.ev || '').trim(), state: 'normal', undone: false, isReviewTarget: true, reviewLogged: 0 });
                setAiNoteGramOk(noteKey, noteId, ok, note.title);
                if (typeof saveToStorage === 'function') saveToStorage();
                renderEsKoGrammarRefs();
                refreshViewsSoon({ grammar: true });   // [냐냐 지적] 점수 바꿀 때 버벅임 — 안 보이는 탭은 열 때 그린다
                if (typeof renderTodayReview === 'function') { try { renderTodayReview(); } catch (e) {} }
            } catch (e) { console.warn('복습 목표 문법 따로 판정 실패', e); }
        }

        function addGrammarEntryManually(noteId) {
            const notes = (typeof aiScoringNoteList === 'function') ? aiScoringNoteList() : [];
            const note = notes.find(t => t.id === noteId);
            if (!note) return;
            if ((aiLastEsKoGrammar || []).some(g => g.note.id === noteId)) { showToast("이미 목록에 있어요", "info"); return; }

            // 근거를 코드가 찾아본다 (동사 꼴 → 노트 표 낱말 순). 못 찾으면 '직접 더함'.
            const mine = (aiLastFeedbackForAdd && aiLastFeedbackForAdd.originalMarked) || '';
            let ev = '';
            if (mine && typeof detectVerbFormsInText === 'function') {
                const mf = detectVerbFormsInText(mine, aiLastFeedbackForAdd && aiLastFeedbackForAdd.correctedText);
                mf.forEach((word, key) => {
                    if (ev) return;
                    if ((notesTeachingVerbForm(key, notes, mf.auxTenses || null) || []).some(x => x.id === noteId)) ev = word;
                });
            }
            if (!ev && mine && typeof detectNoteCellsInText === 'function') {
                const hit = detectNoteCellsInText(mine, notes).get(noteId);
                if (hit) ev = hit;
            }

            const prev = {
                score: (typeof grammarScores !== 'undefined') ? grammarScores[noteId] : undefined,
                transUsed: (typeof grammarTransUsed !== 'undefined') ? grammarTransUsed[noteId] : undefined,
                mastered: (typeof masteredGrammar !== 'undefined') ? masteredGrammar[noteId] : undefined,
                review: (typeof grammarReview !== 'undefined' && grammarReview[noteId])
                    ? JSON.parse(JSON.stringify(grammarReview[noteId])) : undefined
            };
            // [냐냐 요청] 근거를 찾았으면 판정까지 한다 — 그 낱말이 고친 문장에 살아남았나.
            //   다른 항목과 똑같은 잣대다. 근거를 못 찾으면 '썼다' 는 냐냐님 말을 믿고 +1(GRAMMAR_TRANS_OK).
            //   ⚠️ AI 를 더 부르지 않는다. 수기 추가가 느려지면 그때부터 본선이 되어버린다.
            let ok = true;
            if (ev) {
                const fixedHay = grammarEvidenceNorm(aiStripTags(
                    (aiLastFeedbackForAdd && aiLastFeedbackForAdd.correctedText) || ''));
                const k = grammarEvidenceNorm(ev);
                ok = !k || fixedHay.indexOf(k) >= 0;
            }
            const delta = ok ? GRAMMAR_TRANS_OK : GRAMMAR_TRANS_BAD;
            const canMove = (noteId === grammarReviewLastNoteId);
            addGrammarScore(noteId, delta, { transUsed: ok });
            applyGrammarCurve(noteId, ok, canMove);
            aiLastEsKoGrammar.push({
                note, usage: ok ? 'correct' : 'wrong', delta, baseDelta: delta,
                prev, canMove, ev: ev || '직접 더함', state: 'normal', undone: false, manual: true
            });
            setAiNoteGramOk(_lastAiNoteKey, noteId, ok, note.title);
            if (typeof saveToStorage === 'function') saveToStorage();
            closeAddGrammarPicker();
            renderEsKoGrammarRefs();
            refreshViewsSoon({ grammar: true });   // [냐냐 지적] 점수 바꿀 때 버벅임 — 안 보이는 탭은 열 때 그린다
            if (typeof renderAiNoteList === 'function') renderAiNoteList();
            showToast(`"${note.title}" ${fmtDelta(delta)}`, delta > 0 ? "success" : "info");
        }

        // ============================================================
        // [냐냐 요청] 첨삭이 놓친 단어를 손으로 더한다 (2026-09-14). 문법 더하기와 같은 모양.
        //   냐냐님 말씀 — "못 잡는 단어들이 생각보다 좀 있어서, 특히 재귀동사랑 일반동사."
        //   실제로 재보니 못 잡는 까닭이 셋이었다:
        //     ① 단어장에 아예 없는 동사 (vivir·sentir) — 이건 더하기로도 못 넣는다. 등록이 먼저다
        //     ② 활용표에 안 채워진 칸 ('me lavo' — lavarse 는 있는데 1인칭이 비어 있다)
        //     ③ 같은 철자가 품사만 다르게 등록됨 ('como' 가 접속사 como 에 먹혀 comer 를 놓친다)
        //   ②③ 은 이 더하기로 그 자리에서 메운다.
        // ============================================================
        function openAddWordPicker() {
            const modal = document.getElementById('add-word-modal');
            if (!modal) return;
            const box = document.getElementById('add-word-search');
            if (box) box.value = '';
            renderAddWordPicker();
            modal.classList.remove('hidden');
            if (box) setTimeout(() => box.focus(), 30);
        }
        function closeAddWordPicker() {
            document.getElementById('add-word-modal')?.classList.add('hidden');
        }
        function renderAddWordPicker() {
            const list = document.getElementById('add-word-list');
            if (!list) return;
            const typed = String((document.getElementById('add-word-search') || {}).value || '').trim();
            const already = new Set((aiLastEsKoWords || []).map(e => e.word.id));
            //   [냐냐 요청] 검색 전에는 목록을 안 낸다 — 단어가 1300개라 다 그리면 느리고 볼 수도 없다.
            if (!typed) { list.innerHTML = '<p class="py-8 text-center text-xs text-slate-400 font-bold">찾을 단어를 적어주세요</p>'; return; }
            // [냐냐 요청] 단어장 검색창과 같은 순서로 낸다 (2026-09-14) —
            //   ① 단어나 뜻이 정확히 일치 → ② 검색어로 시작 → ③ 그냥 포함. 묶음 안에서는 ABC 순.
            //   악센트는 무시하고, 관사는 떼고 본다 ('la casa' 를 'casa' 로 찾는다). 단어장 검색과 같은 잣대다.
            const flat = (x) => (typeof stripAccents === 'function' ? stripAccents(String(x || '')) : String(x || ''))
                .toLowerCase().trim();
            const bare = (x) => flat(x).replace(/^(el\/la|los\/las|el|la|los|las|un|una|unos|unas)\s+/, '');
            const q = flat(typed);
            const rank = (w) => {
                const word = bare(w.word), mean = flat(w.meaning);
                if (word === q || mean === q) return 0;     // 정확히 일치 → 맨 위
                if (word.startsWith(q)) return 1;           // 검색어로 시작
                return 2;                                   // 그냥 포함
            };
            const hits = (vocabulary || [])
                .filter(w => bare(w.word).includes(q) || flat(w.word).includes(q) || flat(w.meaning).includes(q))
                .sort((a, b) => (rank(a) - rank(b)) || bare(a.word).localeCompare(bare(b.word)))
                .slice(0, 40);
            if (!hits.length) { list.innerHTML = '<p class="py-8 text-center text-xs text-slate-400 font-bold">단어장에 없어요 — 먼저 등록해 주세요</p>'; return; }
            list.innerHTML = hits.map(w => {
                const has = already.has(w.id);
                //   [냐냐 요청] 품사를 같이 낸다 — 같은 철자가 품사만 다르게 등록된 낱말이 있어서
                //   (el complejo 단지 / complejo 복잡한) 이름만 보고는 어느 쪽인지 못 고른다.
                const pos = (typeof POS_LABELS !== 'undefined' && POS_LABELS[w.pos]) ? POS_LABELS[w.pos] : (w.pos || '');
                return `<button type="button" ${has ? 'disabled' : `onclick="addWordEntryManually('${escapeAttr(w.id)}')"`}
                    class="w-full flex items-center gap-2 px-3 py-2 rounded-xl border text-left transition-colors ${has ? 'border-slate-100 bg-slate-50 opacity-60' : 'border-slate-200 hover:bg-violet-50 hover:border-violet-200'}">
                    <span class="min-w-0 flex-1">
                        <span class="flex items-baseline gap-1.5 min-w-0">
                            <span class="text-sm font-extrabold text-slate-800 truncate">${escapeHtml(w.word || '')}</span>
                            ${pos ? `<span class="shrink-0 text-[9px] font-bold text-violet-600 bg-violet-50 rounded-md px-1.5 py-0.5">${escapeHtml(pos)}</span>` : ''}
                        </span>
                        <span class="block text-[10px] font-bold text-slate-400 truncate">${escapeHtml(w.meaning || '')}</span>
                    </span>
                    <span class="shrink-0 text-[10px] font-black ${has ? 'text-slate-400' : 'text-violet-500'}">${has ? '이미 있음' : '더하기'}</span>
                </button>`;
            }).join('');
        }
        function addWordEntryManually(wordId) {
            const w = (vocabulary || []).find(v => String(v.id) === String(wordId));
            if (!w) return;
            if ((aiLastEsKoWords || []).some(e => e.word.id === w.id)) { showToast("이미 목록에 있어요", "info"); return; }
            // [냐냐 요청] 손으로 더한 단어는 0 점으로 시작한다 (2026-09-14).
            //   예전엔 '내 문장에 있나 / 고친 문장에 살아남았나' 로 판정해서 +2 를 주기도 했는데,
            //   애초에 첨삭이 못 잡아서 손으로 넣는 자리라 그 판정의 근거가 약했다.
            //   0 으로 넣어두고 점수는 ↺ 로 고른다 (+2 / 0 / −2).
            //   ⚠️ AI 를 더 부르지 않는다 (문법 더하기와 같은 이유).
            const delta = 0;
            const prev = snapshotWordScoreState(w);
            const gradeBefore = (typeof getWordGrade === 'function') ? getWordGrade(w) : null;
            pushWordEntry({ word: w, ok: false, noScore: true, delta, baseDelta: WORD_SPELL_OK,
                prev, gradeBefore, groupDelta: delta, state: 'normal', undone: false, manual: true });
            if (typeof saveToStorage === 'function') saveToStorage();
            closeAddWordPicker();
            renderEsKoGrammarRefs();
            refreshViewsSoon({ list: true });
            showToast(`"${w.word}" 0점으로 넣었어요 — ↺ 로 바꿀 수 있어요`, "info");
        }

        // 결과 아래에 '이 문장이 쓴 문법'과 점수 변화를 보여준다 (한→스의 참고 카드와 같은 자리)
        function renderEsKoGrammarRefs() {
            syncAiNoteScore();   // 점수가 바뀔 때마다 여기로 온다 — 정답률용 + / − 수도 같이 맞춘다
            const box = document.getElementById('ai-mission-refs');
            if (!box) return;
            // [냐냐 요청] 한→스는 같은 칸에 '이번 미션이 참고한 내용' 을 먼저 그린다.
            //   점수 카드가 그걸 덮어써서 단어 점수와 해제·찾아봄 버튼이 안 보였다. 위에 남겨둔다.
            const keep = box.querySelector('[data-mission-refs]');
            const keepHtml = keep ? keep.outerHTML : '';
            const hasSuggest = !!((aiLastSuggest || {}).idioms || []).length || !!((aiLastSuggest || {}).newWords || []).length;
            if (!aiLastEsKoGrammar.length && !aiLastEsKoWords.length && !aiLastEsKoIdioms.length && !hasSuggest) {
                box.innerHTML = keepHtml;
                box.classList.toggle('hidden', !keepHtml);
                return;
            }

            // [냐냐 요청] 점수 배지 하나로 말한다 (2026-09-04). 멘트('찾아보고 썼어요' 같은)는 다 뺐다.
            //   ↺ 를 누르면 점수만 돈다 (문법 +1 / 단어 +2 → 0 → −2). 자리는 점수순으로 한 번만 정해져 있어서
            //   점수를 바꿔도 줄이 안 뛴다.
            const badge = (d) => {
                const cls = d > 0 ? 'bg-emerald-100 text-emerald-700'
                          : (d < 0 ? 'bg-rose-100 text-rose-600' : 'bg-slate-100 text-slate-400');
                return `<span class="shrink-0 w-9 text-center rounded-lg py-0.5 text-[11px] font-black tabular-nums ${cls}">${fmtDelta(d)}</span>`;
            };
            //   새로고침 뒤 되살린 카드에서 그 사이 다른 곳에서 바뀐 줄 — ↺ 대신 자물쇠 (aiEntryLocked)
            const lockMark = `<span title="다른 곳에서 점수가 바뀌어서 여기서는 못 고쳐요" class="shrink-0 w-5 text-center text-[10px] text-slate-300"><i class="fa-solid fa-lock"></i></span>`;
            const cycleBtn = (fn, i) => `<button type="button" onclick="${fn}(${i})" title="점수 바꾸기 (+1 → 0 → −2)" class="shrink-0 w-6 h-6 rounded-full bg-slate-100 hover:bg-violet-100 text-slate-400 hover:text-violet-600 text-[10px] transition-colors"><i class="fa-solid fa-rotate-left"></i></button>`;

            //   [냐냐 요청] 손으로 바꾼 줄(↺)·직접 더한 줄은 보라색 (2026-10-06) — 단어 칩과 같다. AI 가 매긴 원래 평가와 한눈에 갈린다.
            const grammarHtml = aiLastEsKoGrammar.map((g, i) => `
                <div class="flex items-center gap-2 border rounded-xl px-2.5 py-1.5 ${(g.delta !== g.baseDelta || g.manual) ? 'bg-violet-50 border-violet-300' : 'bg-white border-slate-200'}">
                    ${badge(g.delta)}
                    ${/* [냐냐 지적] 제목을 누르면 문법 탭으로 점프했는데 그 노트가 화면에 바로 안 보였다.
                         들춰보기 팝업으로 보내기로 했던 대로 고친다 — 팝업 안에 '문법·개념 탭에서 보기' 가
                         있어서 탭으로 가는 길도 그대로 남는다. 따로 있던 돋보기는 같은 일이라 뺐다. */''}
                    ${/* [냐냐 요청] 근거는 칩에서 빼고 들춰보기 팝업 위쪽에 낸다 (2026-09-07).
                         칩은 문법 이름만 이고, 왜 짚였는지는 노트를 열었을 때 보면 된다. */''}
                    <button type="button" onclick="openGrammarPeek(this.dataset.id, this.dataset.ev)"
                        data-id="${escapeAttr(g.note.id)}" data-ev="${escapeAttr(g.ev || '')}"
                        title="이 문법 노트 들춰보기" class="flex-1 text-left min-w-0">
                        <div class="text-xs font-extrabold text-slate-800 truncate">${escapeHtml(g.note.icon || '📋')} ${escapeHtml(g.note.title || '')}</div>
                    </button>
                    ${/* [냐냐 요청] 복습 줄을 푸는 김에 제대로 써서 오늘 몫으로 쳐준 문법 (2026-09-14) */''}
                    ${/* [냐냐 요청] 지금 복습하는 그 문법에도 같은 딱지를 단다 (2026-10-05) — 예전엔 '덤으로 쳐준 다른 문법' 에만 붙어서
                         정작 복습 대상이 안 보였다. 일지 복습 +1 은 미션 자체가 세므로 여기선 화면 딱지만 단다(alsoReviewed 는 그대로). */''}
                    ${(g.alsoReviewed || g.isReviewTarget) && g.delta !== 0
                        ? (g.delta > 0
                            ? `<span title="${g.isReviewTarget ? '지금 복습하는 문법이에요' : '이 문법도 오늘 복습으로 쳤어요 — 복습 줄에서 뺐습니다'}" class="shrink-0 text-[10px] font-black text-amber-700 bg-amber-100 rounded-full px-2 py-0.5">🔁 오늘 복습</span>`
                            : `<span title="오늘 차례였던 문법 — 틀리게 써서 복습 실패로 쳤어요 (한 칸 뒤로, 오늘 몫은 끝)" class="shrink-0 text-[10px] font-black text-rose-600 bg-rose-100 rounded-full px-2 py-0.5">🔁 복습 실패</span>`)
                        : ''}
                    ${aiCurveChip(aiGrammarCurveShift(g))}
                    ${g.locked ? lockMark : cycleBtn('cycleGrammarEntry', i)}
                </div>`).join('');

            // [냐냐 요청] 단어는 점수 묶음으로 — +2 쫙, 0 쫙, −2 쫙 (2026-09-04).
            //   묶음은 채점할 때 정해둔 것(groupDelta)을 쓴다. 점수를 바꿔도 칩이 딴 묶음으로
            //   안 넘어간다 — 넘어가면 누를 때마다 줄이 튄다. 바뀐 칩만 제 점수를 달고 있는다.
            const wordGroups = [];
            aiLastEsKoWords.forEach((w, i) => {
                const g = (typeof w.groupDelta === 'number') ? w.groupDelta : w.delta;
                let bucket = wordGroups.find(x => x.g === g);
                if (!bucket) { bucket = { g, items: [] }; wordGroups.push(bucket); }
                bucket.items.push({ w, i });
            });
            const wordHtml = wordGroups.map(bucket => `
                <div class="flex items-start gap-2">
                    ${badge(bucket.g)}
                    <div class="flex flex-wrap gap-1 flex-1 min-w-0">
                        ${bucket.items.map(({ w, i }) => {
                            const moved = w.delta !== bucket.g;
                            // [냐냐 요청] 뜻도 같이 낸다 — 전부 (2026-09-24). 예전엔 첫 뜻만 12자까지 냈는데
                            //   quedar 처럼 뜻이 여럿이면 문장에서 쓴 뜻('만나기로 하다')이 안 보였다.
                            //   뜻은 절반이 6자 이하라 대부분 짧다. 긴 칩은 칩 안에서 줄이 바뀐다.
                            const mean = String(w.word.meaning || '').trim();
                            return `<span class="inline-flex items-center gap-1 max-w-full border rounded-lg pl-2 pr-1 py-0.5 ${moved ? 'border-violet-300 bg-violet-50' : 'border-slate-200 bg-white'}">
                                <button type="button" onclick="openWordView('${w.word.id}')" class="min-w-0 text-left break-keep hover:opacity-70 transition-opacity">
                                    <span class="text-[11px] font-extrabold text-slate-800">${escapeHtml(w.word.word || '')}</span>${mean ? `<span class="text-[10px] text-slate-400 ml-1">${escapeHtml(mean)}</span>` : ''}
                                </button>
                                ${moved ? `<span class="text-[10px] font-black ${w.delta > 0 ? 'text-emerald-600' : (w.delta < 0 ? 'text-rose-500' : 'text-slate-400')}">${fmtDelta(w.delta)}</span>` : ''}
                                ${w.registered ? `<span title="이 첨삭에서 새로 등록한 단어" class="shrink-0 text-[9px] font-black text-emerald-700 bg-emerald-100 rounded-full px-1.5 py-0.5">🆕 등록</span>` : ''}
                                ${w.alsoReviewed ? `<span title="${w.delta > 0 ? '오늘 차례였던 단어 — 오늘 복습으로 쳤어요 (한 칸 앞으로)' : '오늘 차례였던 단어 — 철자가 틀려 복습 실패로 쳤어요 (한 칸 뒤로)'}" class="shrink-0 text-[9px] font-black rounded-full px-1.5 py-0.5 ${w.delta > 0 ? 'text-amber-700 bg-amber-100' : 'text-rose-600 bg-rose-100'}">🔁 ${w.delta > 0 ? '오늘 복습' : '복습 실패'}</span>` : ''}
                                ${aiCurveChip(aiWordCurveShift(w), true)}
                                ${w.locked ? lockMark : `<button type="button" onclick="cycleWordEntry(${i})" title="점수 바꾸기 (+2 → 0 → −2)" class="w-4 h-4 rounded-full hover:bg-slate-100 text-[9px] text-slate-400 hover:text-violet-600 transition-colors"><i class="fa-solid fa-rotate-left"></i></button>`}
                            </span>`;
                        }).join('')}
                    </div>
                </div>`).join('');

            // [냐냐 요청] 관용구는 단어와 **따로 칸** (2026-09-28). 모양은 단어 칩과 똑같다 — 점수 묶음 · ↺.
            //   이름을 누르면 그 관용구가 달린 단어가 열린다.
            const idiomGroups = [];
            aiLastEsKoIdioms.forEach((e, i) => {
                const g = (typeof e.groupDelta === 'number') ? e.groupDelta : e.delta;
                let bucket = idiomGroups.find(x => x.g === g);
                if (!bucket) { bucket = { g, items: [] }; idiomGroups.push(bucket); }
                bucket.items.push({ e, i });
            });
            const idiomHtml = idiomGroups.map(bucket => `
                <div class="flex items-start gap-2">
                    ${badge(bucket.g)}
                    <div class="flex flex-wrap gap-1 flex-1 min-w-0">
                        ${bucket.items.map(({ e, i }) => {
                            const moved = e.delta !== bucket.g;
                            const mean = String(e.it.idiomMeaning || '').trim();
                            return `<span class="inline-flex items-center gap-1 max-w-full border rounded-lg pl-2 pr-1 py-0.5 ${moved ? 'border-violet-300 bg-violet-50' : 'border-slate-200 bg-white'}">
                                <button type="button" onclick="openIdiomFromAi('${escapeAttr(e.w.id)}', '${escapeAttr(e.it.iid || '')}')" class="min-w-0 text-left break-keep hover:opacity-70 transition-opacity">
                                    <span class="text-[11px] font-extrabold text-slate-800">${escapeHtml(e.it.idiom)}</span>${mean ? `<span class="text-[10px] text-slate-400 ml-1">${escapeHtml(mean)}</span>` : ''}
                                </button>
                                ${moved ? `<span class="text-[10px] font-black ${e.delta > 0 ? 'text-emerald-600' : (e.delta < 0 ? 'text-rose-500' : 'text-slate-400')}">${fmtDelta(e.delta)}</span>` : ''}
                                ${aiIdiomAlsoReviewed(e) ? (e.delta > 0
                                    ? `<span title="이 관용구는 오늘 복습으로 쳤어요" class="shrink-0 text-[9px] font-black text-amber-700 bg-amber-100 rounded-full px-1.5 py-0.5">🔁 오늘 복습</span>`
                                    : `<span title="오늘 차례였던 관용구 — 틀리게 써서 복습 실패로 쳤어요 (한 칸 뒤로, 오늘 몫은 끝)" class="shrink-0 text-[9px] font-black text-rose-600 bg-rose-100 rounded-full px-1.5 py-0.5">🔁 복습 실패</span>`) : ''}
                                ${aiCurveChip(aiIdiomCurveShift(e), true)}
                                ${e.locked ? lockMark : `<button type="button" onclick="cycleIdiomEntry(${i})" title="점수 바꾸기 (+2 → 0 → −2)" class="w-4 h-4 rounded-full hover:bg-slate-100 text-[9px] text-slate-400 hover:text-violet-600 transition-colors"><i class="fa-solid fa-rotate-left"></i></button>`}
                            </span>`;
                        }).join('')}
                    </div>
                </div>`).join('');

            // [냐냐 요청] 등급이 바뀐 단어가 있을 때만 한 덩어리 보여준다.
            //   해제·찾아봄으로 점수를 바꾸면 여기도 같이 다시 계산된다 (지금 등급을 그때그때 읽으므로)
            //   관용구도 같이 센다 (2026-09-28)
            const shiftRows = aiLastEsKoWords.map(e => ({
                word: e.word.word, meaning: e.word.meaning || '',
                gradeBefore: e.gradeBefore, gradeAfter: (typeof getWordGrade === 'function') ? getWordGrade(e.word) : e.gradeBefore
            })).concat(aiLastEsKoIdioms.map(e => ({
                word: e.it.idiom, meaning: e.it.idiomMeaning || '',
                gradeBefore: e.gradeBefore, gradeAfter: getIdiomGrade(e.w.id, e.it.idiom)
            })));
            const shiftInner = (typeof gradeShiftHtml === 'function') ? gradeShiftHtml(shiftRows) : '';
            const shiftHtml = shiftInner ? `<div class="mt-3 pt-3 border-t border-slate-200">${shiftInner}</div>` : '';

            box.innerHTML = keepHtml + `
                ${keepHtml ? '<div class="border-t border-slate-200 my-3"></div>' : ''}
                ${/* [냐냐 요청] 하나도 안 걸렸을 때도 이 줄은 낸다 — 그때가 바로 손으로 더해야 할 때다 */''}
                <div class="text-xs font-bold text-slate-500 mb-1.5 flex items-center gap-1.5">
                    <i class="fa-solid fa-book-open text-violet-500"></i><span>이 문장이 쓴 내 문법</span>
                    <button type="button" onclick="openAddGrammarPicker()" title="첨삭이 놓친 문법을 내가 더해요" class="ml-auto shrink-0 px-2 py-0.5 rounded-lg bg-white border border-violet-200 hover:bg-violet-50 text-violet-600 text-[10px] font-bold transition-colors"><i class="fa-solid fa-magnifying-glass mr-0.5"></i> 문법 더하기</button>
                </div>
                ${grammarHtml
                    ? `<div class="space-y-1.5">${grammarHtml}</div>`
                    : '<p class="text-[11px] text-slate-400 py-1.5">걸린 문법이 없어요 — 쓴 게 있으면 위에서 더해 주세요.</p>'}
                ${/* [냐냐 요청] 문법과 같이, 하나도 안 걸렸을 때도 이 줄은 낸다 — 그때가 더해야 할 때다 */''}
                <div class="text-xs font-bold text-slate-500 mb-1.5 mt-3 flex items-center gap-1.5">
                    <i class="fa-solid fa-spell-check text-violet-500"></i><span>스펠링 점수</span>
                    <button type="button" onclick="openAddWordPicker()" title="첨삭이 놓친 단어를 내가 더해요" class="ml-auto shrink-0 px-2 py-0.5 rounded-lg bg-white border border-violet-200 hover:bg-violet-50 text-violet-600 text-[10px] font-bold transition-colors"><i class="fa-solid fa-magnifying-glass mr-0.5"></i> 단어 더하기</button>
                </div>
                ${wordHtml
                    ? `<div class="space-y-1.5">${wordHtml}</div>`
                    : '<p class="text-[11px] text-slate-400 py-1.5">걸린 단어가 없어요 — 쓴 게 있으면 위에서 더해 주세요.</p>'}
                ${/* [냐냐 요청] 관용구 칸 — 단어와 따로 (2026-09-28). 안 걸렸을 때도 줄은 낸다 (더할 자리) */''}
                <div class="text-xs font-bold text-slate-500 mb-1.5 mt-3 flex items-center gap-1.5">
                    <i class="fa-solid fa-quote-left text-violet-500"></i><span>관용구 점수</span>
                    <button type="button" onclick="openAddIdiomPicker()" title="첨삭이 놓친 관용구를 내가 더해요" class="ml-auto shrink-0 px-2 py-0.5 rounded-lg bg-white border border-violet-200 hover:bg-violet-50 text-violet-600 text-[10px] font-bold transition-colors"><i class="fa-solid fa-magnifying-glass mr-0.5"></i> 관용구 더하기</button>
                </div>
                ${idiomHtml
                    ? `<div class="space-y-1.5">${idiomHtml}</div>`
                    : (aiIdiomPending
                        ? '<p class="text-[11px] text-violet-500 py-1.5"><i class="fa-solid fa-spinner animate-spin mr-1"></i>관용구를 확인하고 있어요…</p>'
                        : '<p class="text-[11px] text-slate-400 py-1.5">걸린 관용구가 없어요 — 쓴 게 있으면 위에서 더해 주세요.</p>')}
                ${shiftHtml}
                ${(typeof aiSuggestHtml === 'function') ? aiSuggestHtml() : ''}
                ${(grammarHtml || wordHtml || idiomHtml) ? `<p class="text-[10px] text-slate-400 mt-2">↺ 눌러서 점수 바꾸기 · 이름을 누르면 열려요</p>` : ''}`;
            box.classList.remove('hidden');
            renderAiZeroAllBtn();   // [냐냐 요청] '전부 0점' 버튼의 이름·노출도 같이 맞춘다
        }

        //   rp = 상황극(roleplay.js)에서 부를 때 { text, countText, ask, head } — 채점은 같고 갈래만 둔다. 끝까지 채점되면 true 를 돌려준다.
        async function submitAiTranslationEsKo(rp) {
            const userEsText = rp ? rp.text : document.getElementById('ai-free-input-es').value.trim();
            if (!userEsText) {
                showToast("검사받을 스페인어 문장을 적어주세요!", "error");
                return;
            }

            if (!hasGeminiApiKey()) {
                showToast("Gemini API 키가 등록되지 않아 AI 채점을 사용할 수 없습니다. 우측 상단 배지에서 키를 등록해 주세요!", "error");
                openApiKeyModal();
                return;
            }

            const submitBtn = document.getElementById(rp ? 'ai-rp-grade-btn' : 'ai-es-ko-submit-btn');
            const originalHtml = submitBtn.innerHTML;

            // 지난 결과의 문법·단어 카드가 새 채점을 기다리는 동안 남아 있지 않게
            resetAiWritingScores();

            submitBtn.disabled = true;
            submitBtn.innerHTML = `<i class="fa-solid fa-spinner animate-spin"></i> 분석 중...`;
            showToast(rp ? "Gemini AI가 상황극 대사를 분석하고 있습니다..." : "Gemini AI가 자유 문장의 문법을 분석하고 있습니다...", "info");
            AudioFX.playPunch();

            // [냐냐 요청] 내가 등록해 둔 문법 노트 제목을 주고, 이 문장이 실제로 쓰는 문법을 짚게 한다.
            //   내용까지 다 보내면 25개라 너무 길어져서 제목만 준다 (제목이 충분히 서술적이다)
            const scoreNotes = aiScoringNoteList();
            const noteListText = aiScoringNoteListText(scoreNotes);

            // [냐냐 요청] 단어 후보 목록은 주지 않는다.
            //   예전엔 단어장에서 앞글자가 비슷한 것을 추려 보여줬는데, parece 의 'pare' 에
            //   pareja·pared 가 걸려 엉뚱한 단어가 섞였고 AI 가 그 목록에서 고르려는 유인도 생겼다.
            //   그냥 '문장에 실제로 쓴 단어'를 사전형으로 돌려받아 단어장과 대조한다.
            const prompt = `${rp ? rp.head : `Student's Free Spanish Sentence: "${userEsText}"`}

            Analyze this sentence. Identify any grammar/word order issues (like placing 'no' after verbs, wrong gender-number agreements) and provide a perfect natural translation to Korean. For "correctedText": wrap ONLY the words you actually changed/added inside '<span class='text-red-600 font-extrabold underline'>...</span>' tags; already-correct words stay plain. BEFORE OUTPUT, walk the two sentences word by word: if a word appears in the student's sentence and in your correction in the SAME form, it was NOT changed — leave it plain. Marking an unchanged word is a mistake; the student reads the red as "this is what I got wrong". Write the tag with SINGLE quotes exactly as shown — a double quote inside a JSON string breaks the whole response, and the student then sees a sentence that stops mid-way. The reverse is just as bad: EVERY word you changed, added or re-formed must be wrapped — es→está, el pie→mis pies and an added "mucho" all get tags. Count the differences between the two sentences, count your tags, and make the two numbers match. When you EXTEND a sentence, tag only the words you actually added: for "Ayer vi una película." → "Ayer vi una película con mi amigo y cenamos juntos.", the tags go on "con mi amigo y cenamos juntos" alone — "vi una película" stayed exactly as the student wrote it and must stay plain. Split "changes" the same way, one row per piece that really differs; never write a row whose "from" repeats words that did not change. Then give "changes" one row per difference, in the same order — a change you made but never explained leaves the student guessing why their sentence was rewritten. For "originalMarked": output the student original sentence verbatim, wrapping ONLY the wrong words inside '<span class='line-through text-slate-400'>...</span>' tags; correct words stay plain.
${noteListText}${aiIdiomJudgeStart(userEsText)}${aiVerbSlipText(userEsText)}
            ${buildLearnerProfileSummary()}`;
            
            const system = `You are an expert Spanish tutor evaluating a student named "냐냐".
            Return feedback matching this JSON schema:
            {
               "isCorrect": true/false,
               "verdict": "e.g., 어순이 완벽해요! 🟢 or 어순을 다시 살펴봐요! 🟠",
               "correctedText": "The student's sentence with ONLY the real errors fixed - every correct word kept as written, even where you would phrase it differently. Wrap ONLY changed words in red span tags; correct words plain.",
               "originalMarked": "The student original sentence verbatim, with ONLY wrong words wrapped in line-through span tags; correct words plain.",
               "message": "Concise grammatical analysis in Korean mentioning '냐냐님', 1-2 sentences max. No long essays.",
               "interpretation": "A natural Korean translation of what the student's ORIGINAL sentence actually means (interpret their sentence as written, so they can check if it matches their intent). 1 sentence.",
               "breakdown": [
                  { "word": "ONE short Spanish word from correctedText. EXCEPTION: for reflexive verbs, keep the reflexive pronoun WITH the verb as one item (e.g. 'me llamo', 'se levanta' — NOT split into 'me'+'llamo'). Otherwise never a phrase or full clause.", "mean": "Its Korean meaning, 1-4 words only, never empty" }
               ],
               "changes": [
                  { "from": "original wrong part (word or phrase)", "to": "corrected part", "why": "왜 고쳤는지 한국어로. 규칙 이름과 이유를 함께 쓸 것. 예: '성수일치 — casa 가 여성명사라 bonito 가 아니라 bonita', '어순 — 스페인어는 꾸미는 말이 명사 뒤'. 1~2문장." }
               ],
               "tip": "냐냐님에게 주는 학습 설명. 이 항목이 AI 코멘트를 대신하므로 자세히 쓸 것. 반드시 줄바꿈(\\n)으로 나눈 두 줄로 쓸 것. 한 덩어리로 이어 쓰지 말 것. 1번째 줄: 이번 문장에서 잘한 점 또는 틀린 핵심 한 문장. 2번째 줄: 그 문법이 왜 그렇게 되는지 규칙 설명 1~2문장. 각 줄은 60자 이내로 짧게. 예문은 넣지 말 것 — 고친 문장이 이미 위에 있음. 격려만 늘어놓지 말고 실제로 배울 내용을 담을 것.",
               "issueType": "If isCorrect is false, classify the main mistake as exactly one of: '어순', '성수일치', '동사변형', '시제', '전치사', '어휘선택', '기타'. If isCorrect is true, use '없음'.",${AI_SCORING_JSON_FIELDS}${AI_NATURAL_JSON_FIELDS}
            }${AI_SCORING_RULES_TEXT}${AI_NATURAL_RULES_TEXT}
            IMPORTANT for "breakdown": split correctedText into its individual words/particles (typically 3-7 items). Each item must be exactly ONE word, EXCEPT reflexive verbs where the reflexive pronoun stays attached to the verb (e.g. "me llamo" is ONE item, not two). Never a full phrase or sentence, and "mean" must never be omitted or empty. Do not repeat the same word twice.
            Do not wrap JSON in markdown blockticks.`;

            const schema = {
                type: "OBJECT",
                properties: {
                    isCorrect: { type: "BOOLEAN" },
                    verdict: { type: "STRING" },
                    correctedText: { type: "STRING" },
                    originalMarked: { type: "STRING" },
                    message: { type: "STRING" },
                    interpretation: { type: "STRING", description: "학생이 쓴 원래 문장의 자연스러운 한국어 해석 (의도 확인용)" },
                    breakdown: {
                        type: "ARRAY",
                        items: {
                            type: "OBJECT",
                            properties: {
                                word: { type: "STRING", description: "Exactly one Spanish word or particle, never a phrase or sentence" },
                                mean: { type: "STRING", description: "Korean meaning of that single word, 1-4 words, required and never empty" }
                            },
                            required: ["word", "mean"]
                        }
                    },
                    changes: {
                        type: "ARRAY",
                        items: {
                            type: "OBJECT",
                            properties: {
                                from: { type: "STRING" },
                                to: { type: "STRING" },
                                why: { type: "STRING" }
                            },
                            required: ["from", "to", "why"]
                        }
                    },
                    tip: { type: "STRING" },
                    issueType: { type: "STRING", enum: ["어순", "성수일치", "동사변형", "시제", "전치사", "어휘선택", "기타", "없음"], description: "주된 문법 실수 유형 분류. 정답이면 '없음'" },
                    ...aiScoringSchemaProps(),
                    ...aiNaturalSchemaProps()
                },
                required: ["isCorrect", "verdict", "correctedText", "originalMarked", "changes", "message", "breakdown", "tip", "issueType", ...AI_SCORING_REQUIRED, ...AI_NATURAL_REQUIRED]
            };

            try {
                const responseText = await callGeminiEssay(prompt, system, schema);   // [냐냐 요청] 첨삭은 Flash 두 개 경주
                // 안전 파서 작동
                const feedback = extractAndParseJson(responseText);
                undoReorderOnlyChanges(feedback);   // [냐냐 지적] 순서만 바꾼 '수정' 은 되돌린다
                applyListedChangesToFixed(feedback);   // [냐냐 지적] 바뀐 부분에 적은 고침은 고친 문장에도 넣는다

                const resultBox = document.getElementById('ai-feedback-result');
                const correctionBox = document.getElementById('ai-coach-correction-box');
                const originalRender = document.getElementById('ai-original-render');
                const correctedRender = document.getElementById('ai-corrected-render');
                const coachVerdict = document.getElementById('ai-coach-verdict');
                const coachMsg = document.getElementById('ai-coach-message');
                const coachTip = document.getElementById('ai-coach-tip');
                const coachIcon = document.getElementById('ai-coach-icon');

                // [냐냐 요청] 이 문장이 쓴 내 문법 노트·단어에 점수를 반영하고 결과에 보여준다
                //   (자유 작문만 절반이던 규칙은 이미 없앴다 — 네 모드 모두 같은 값을 쓴다)
                applyAiWritingScores(feedback, scoreNotes);

                resultBox.classList.remove('hidden');

                if (feedback.isCorrect) {
                    coachIcon.innerText = "⭐🟢";
                    coachVerdict.className = "text-sm font-bold text-emerald-600";
                    correctionBox.classList.add('hidden');
                } else {
                    coachIcon.innerText = "📝🟠";
                    coachVerdict.className = "text-sm font-bold text-red-600";
                    correctionBox.classList.remove('hidden');
                    //   상황극은 학생 말이 여러 줄이다 — 점수 쪽이 읽는 값은 그대로 두고 화면에서만 줄을 나눈다
                    const showLines = (v) => rp ? String(v).replace(/\n/g, '<br>') : v;
                    originalRender.innerHTML = showLines(feedback.originalMarked || userEsText);
                    correctedRender.innerHTML = showLines(feedback.correctedText);
                    renderAiChanges(feedback);
                }

                coachVerdict.innerText = feedback.verdict;
                // [냐냐 PATCH] AI 코멘트 위에 '냐냐님 문장의 추정 해석' 표시 (의도 확인용)
                // [냐냐 요청] 코멘트 박스엔 '추정 해석'만 남긴다 (위 질문 답변 화면과 같은 이유)
                coachMsg.innerHTML = (feedback.interpretation && !rp)
                    ? `<span class="text-[11px] font-bold text-sky-500">📝 추정 해석</span> <span class="font-semibold text-slate-800">${feedback.interpretation}</span>`
                    : `<span>${feedback.message}</span>`;

                renderAiTip(feedback.tip);
                renderAiNatural(feedback);

                // [냐냐 PATCH-수준맞춤] 1:1 첨삭(스->한 자유작문) 결과도 학습 프로필에 반영
                // (자유 작문은 특정 단어/품사가 없는 대신, AI가 분류한 문법 실수 유형으로 추적)
                learnerProfile.totalAnswered++; s3('misc', 'learnerProfile');
                if (feedback.isCorrect) {
                    learnerProfile.totalCorrect++;
                } else if (feedback.issueType && feedback.issueType !== '없음') {
                    learnerProfile.wrongByGrammarType[feedback.issueType] = (learnerProfile.wrongByGrammarType[feedback.issueType] || 0) + 1;
                }

                aiChatHistory = [
                    { role: "system", content: "당신은 냐냐님의 상냥하고 친절한 스페인어 선생님입니다. 이전 자유 작문 첨삭 결과에 이어지는 냐냐님의 추가 질문에 친절하고 정확하게 한국어로 대답해주세요." },
                    { role: "assistant", content: `${rp ? `<b>상황극:</b> ${rp.ask}<br>` : ''}<b>냐냐님 ${rp ? '상황극 대사' : '자유 문장'}:</b> ${userEsText}<br><b>선생님 피드백:</b> ${feedback.message}<br><b>추천 교정본:</b> ${feedback.correctedText.replace(/<[^>]*>/g, '')}${aiChatNaturalLine(feedback)}` }
                ];
                renderChatThread();

                recordAiNote(rp ? 'roleplay' : 'es-ko', rp ? rp.ask : '', userEsText, feedback);
                if (typeof noteEssaySentences === 'function') noteEssaySentences(rp ? rp.countText : userEsText);   // 보물상자: 문장마다 4점
                logAction('ai');
                saveToStorage();
                updateStats();
                scrollAiResultIntoView();
                showToast(rp ? "상황극 첨삭이 끝났어요! 궁금한 점은 아래 대화창에 남겨 보세요! ✨" : "자유 문장 검토가 끝났습니다! 의문점은 바로 하단 대화창에 남겨보세요! ✨", "success");
                return true;
            } catch (e) {
                console.error(e);
                showToast(describeGeminiError(e), "error");
            } finally {
                submitBtn.disabled = false;
                submitBtn.innerHTML = originalHtml;
            }
        }

        // [냐냐 PATCH] AI 답변의 마크다운(**굵게**, ### 제목, * 목록, 줄바꿈)을 HTML로 변환 + 가독성
        function formatAiText(text) {
            if (!text) return '';
            let html = text;
            // [냐냐 PATCH] 과한 줄바꿈 정리: 연속 빈 줄(3개+)을 2개로 축소
            html = html.replace(/\n{3,}/g, '\n\n');
            html = html
                .replace(/^###\s*(.+)$/gm, '<div class="font-black text-slate-900 mt-2 mb-1">$1</div>') // ### 제목
                .replace(/^##\s*(.+)$/gm, '<div class="font-black text-slate-900 mt-2 mb-1">$1</div>')
                .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>') // **굵게**
                .replace(/`(.+?)`/g, '<code class="bg-slate-200 px-1 rounded text-[0.9em]">$1</code>') // `코드`
                .replace(/^\s*[\*\-]\s+(.+)$/gm, '<div class="flex gap-1.5 my-0.5"><span class="text-indigo-400">•</span><span>$1</span></div>') // * 목록
                .replace(/---+/g, '<hr class="my-2 border-slate-200">') // 구분선
                .replace(/\n\n/g, '<br>') // 문단 구분은 br 1개
                .replace(/\n/g, '<br>'); // 나머지 줄바꿈
            return html;
        }

        // [냐냐 PATCH] 핵심 분석 한 줄 — 단어장에 없는 단어면 등록 버튼 추가 (item 4)
        // [냐냐 PATCH] 단어가 이미 등록됐는지 스마트 확인 (동사 변형·형용사 성수변화 포함)
        // [냐냐 PATCH] 입력 단어와 일치하는 단어장 항목을 찾아 반환 (없으면 null)
        //   동사 변형·형용사 성수·명사 단복수까지 관대하게 매칭 — task 7: 등록됨→수정창 열기용
        // ⚠️ 먼저 걸리는 것을 그냥 돌려주면 안 된다. 후보마다 '얼마나 확실한 일치인지'
        //   등급을 매겨서 가장 좋은 것을 고른다.
        //   [냐냐 요청] 예전엔 단어장 순서가 곧 우선순위였다. 그래서 "duermo" 를 쓰면
        //   dormir 가 아니라 dormirse 가 점수를 받았다 — dormirse 의 "me duermo" 에서
        //   재귀대명사를 뗀 "duermo" 가 먼저 걸렸기 때문이다.
        //   재귀형과 아닌 형이 같이 등록된 동사가 28개라 이게 자주 어긋났고,
        //   냐냐 입장에서는 "분명히 쓴 단어에 점수가 안 붙는" 걸로 보였다.
        //   (그 단어에 점수가 안 붙는 데서 끝나지 않는다 — 엉뚱한 단어가 대신 받는다.)
        //   REG_FORM = 등록은 안 됐지만 '규칙형이면 이 꼴이 나온다' 고 계산해서 맞춘 것 (등록된 꼴보다 아래)
        //   [냐냐 지적] 'carne'(고기)를 썼는데 'el carné'(신분증)가 점수를 받았다 (2026-09-21).
        //     악센트를 떼고 맞추니 둘이 같은 낱말이 되고, 단어장에서 먼저 나온 carné 가 이겼다.
        //     **악센트까지 똑같은 것** 이 있으면 그 쪽을 먼저 쓴다 (WORD_EXACT). 없으면 예전 그대로다.
        const FVBF_RANK = { WORD_EXACT: -1, WORD: 0, FORM: 1, NOUN_NUM: 2, REG_FORM: 3, REFLEXIVE: 4, ENCLITIC: 5, ENCLITIC_SE: 6, ADJ_STEM: 7 };

        // [냐냐 요청] 동사 뒤에 붙여 쓰는 대명사를 뗀 형태도 만들어 둔다.
        //   "presentarles" → "presentar", "dármelo" → "dar", "hablándome" → "hablando"
        //   원형(-ar/-er/-ir)이나 현재분사(-ando/-iendo/-yendo)로 끝날 때만 인정한다.
        //   이 조건이 없으면 "tomate"(토마토)에서 te 를 떼어 tomar 로 붙는 식의 오인이 생긴다.
        //   악센트는 normalizeSpanishAnswer 가 이미 떼어 준다 (dármelo → darmelo → dar).
        const FVBF_ENCLITICS = ['me', 'te', 'se', 'nos', 'os', 'lo', 'la', 'le', 'los', 'las', 'les'];
        function fvbfEncliticBases(word) {
            const out = [];
            const isVerbBase = (s) => s.length >= 3 && /(ar|er|ir|ando|iendo|yendo)$/.test(s);
            // 대명사는 최대 두 개까지 붙는다 (dármelo = dar + me + lo)
            const peel = (s, depth) => {
                if (depth > 2) return;
                FVBF_ENCLITICS.forEach(p => {
                    if (!s.endsWith(p) || s.length <= p.length + 2) return;
                    const rest = s.slice(0, -p.length);
                    if (isVerbBase(rest) && out.indexOf(rest) < 0) out.push(rest);
                    peel(rest, depth + 1);
                });
            };
            peel(word, 1);
            return out;
        }

        // ============================================================
        // [냐냐 지적] 재귀동사를 잘 못 잡는다 (2026-09-14). 원인은 재귀가 아니라 '옛 기록' 이었다.
        //   활용은 conjugationsByTense 에 시제별로 들어가는데, 그 칸이 생기기 전에 등록한 동사는
        //   옛 conjugations 에만 있다. 읽는 줄이 이랬다:
        //       v.conjugationsByTense || (v.conjugations ? { presente: v.conjugations } : {})
        //   conjugationsByTense 가 '객체로는 있는데 안이 빈' 동사는 || 가 그쪽을 골라버려서
        //   옛 칸을 영영 안 봤다. 그런 동사가 267개 중 16개였고 절반이 재귀동사였다:
        //     lavarse · ducharse · levantarse · sentarse · afeitarse · peinarse · dedicarse
        //     llover · nevar · morir · nacer · crecer · oir · lucir · odiar · pasear
        //   'me lavo' 가 여섯 칸 다 채워져 있는데도 하나도 안 걸리던 게 이것 때문이다.
        //   ⚠️ 고르는 게 아니라 합친다. 새 칸에 현재시제가 있으면 그쪽이 이기고, 비었을 때만 옛 칸을 쓴다.
        // ============================================================
        function verbTensesOf(v) {
            const byTense = (v && v.conjugationsByTense) || {};
            const filled = (o) => !!o && Object.keys(o).some(k => o[k]);
            if (filled(byTense.presente) || !filled(v && v.conjugations)) return byTense;
            return Object.assign({}, byTense, { presente: v.conjugations });
        }

        //   pool 을 주면 그 안에서만 찾는다 (유의어로 등록해 둔 낱말들 등). 안 주면 단어장 전체.
        function findVocabWordByForm(rawWord, pool) {
            const target = normalizeSpanishAnswer(rawWord);
            if (!target) return null;
            //   악센트까지 남긴 꼴 — carne · carné 처럼 악센트만 다른 두 낱말을 가른다
            const targetExact = normalizeSpanishAnswer(rawWord, true);
            // 재귀동사 대응: 앞의 재귀대명사(me/te/se/nos/os)를 뗀 형태도 준비
            //   예: "me llamo" → "llamo", "se llama" → "llama"
            const stripReflexive = (s) => s.replace(/^(me|te|se|nos|os)\s+/, '');
            const targetNoReflexive = stripReflexive(target);
            // 뒤에 붙은 대명사를 뗀 형태들 ("presentarles" → "presentar")
            const encliticBases = fvbfEncliticBases(target);

            let best = null, bestRank = Infinity;
            // 같은 등급이면 단어장에서 먼저 나온 것을 쓴다 (예전과 같은 순서)
            const offer = (v, rank) => { if (rank < bestRank) { best = v; bestRank = rank; } };

            for (const v of (pool || vocabulary)) {
                if (bestRank === FVBF_RANK.WORD_EXACT) break; // 더 좋은 게 나올 수 없다
                // 1) 원형/사전형 그대로 일치
                const vWordN = normalizeSpanishAnswer(v.word);
                if (vWordN === target) {
                    //   악센트까지 같으면 그 쪽이 이긴다 (carne → la carne, carné → el carné)
                    offer(v, normalizeSpanishAnswer(v.word, true) === targetExact ? FVBF_RANK.WORD_EXACT : FVBF_RANK.WORD);
                    continue;
                }
                // 1-2) 붙임 대명사를 뗀 원형과 일치 — "presentarles" → presentar
                //   재귀형으로만 등록된 동사(presentarse)도 받아주되, 그냥 원형이 등록돼
                //   있으면 그쪽이 이기도록 등급을 한 칸 낮춘다.
                if (encliticBases.length) {
                    if (encliticBases.indexOf(vWordN) >= 0) offer(v, FVBF_RANK.ENCLITIC);
                    else if (/(ar|er|ir)se$/.test(vWordN) && encliticBases.indexOf(vWordN.slice(0, -2)) >= 0) {
                        offer(v, FVBF_RANK.ENCLITIC_SE);
                    }
                }
                // 2) 동사: 등록된 모든 시제/인칭 변형과 대조
                if (v.pos === 'verb') {
                    const tenses = verbTensesOf(v);
                    for (const tk in tenses) {
                        const forms = tenses[tk];
                        if (!forms) continue;
                        for (const pk in forms) {
                            if (!forms[pk]) continue;
                            const formN = normalizeSpanishAnswer(forms[pk]);
                            // 글자 그대로 맞은 것이 재귀대명사를 떼고 맞춘 것보다 항상 낫다.
                            //   "duermes" → dormir 의 "duermes"(그대로) 가
                            //               dormirse 의 "te duermes"(뗀 뒤) 를 이긴다.
                            //   "te duermes" → 반대로 dormirse 가 그대로 맞아서 이긴다.
                            if (formN === target) { offer(v, FVBF_RANK.FORM); break; }
                            const formNoReflexive = stripReflexive(formN);
                            if (formN === targetNoReflexive || formNoReflexive === target
                                || formNoReflexive === targetNoReflexive) {
                                offer(v, FVBF_RANK.REFLEXIVE);
                            }
                            // 현재분사에 대명사가 붙은 꼴 — "hablándome" → hablando
                            if (encliticBases.length && encliticBases.indexOf(formN) >= 0) {
                                offer(v, FVBF_RANK.ENCLITIC);
                            }
                            // [냐냐 지적] 재귀동사의 현재분사는 3인칭 꼴 하나로만 저장된다
                            //   (secarse → 'secándose'). 문장에서는 인칭마다 대명사가 바뀌니
                            //   secándome·secándote·secándonos 가 하나도 안 걸렸다 (재귀동사 45개 중 44개).
                            //   저장된 꼴에서도 대명사를 떼서 어간끼리 맞춘다.
                            //   'me estoy secando' 처럼 대명사를 앞으로 빼 쓴 'secando' 도 이걸로 걸린다.
                            if (bestRank > FVBF_RANK.ENCLITIC) {
                                const formBases = fvbfEncliticBases(formN);
                                if (formBases.length && (formBases.indexOf(target) >= 0
                                    || formBases.some(b => encliticBases.indexOf(b) >= 0))) {
                                    offer(v, FVBF_RANK.ENCLITIC);
                                }
                            }
                            // [냐냐 지적] 과거분사는 형용사처럼 성·수가 붙는다 —
                            //   'escrito' 로 등록돼 있어도 'escritas' 는 같은 동사다 (안 그러면 추천에 활용형이 뜬다)
                            if (tk === 'participio' && /o$/.test(formN)) {
                                const stem = formN.slice(0, -1);
                                if (target === stem + 'a' || target === stem + 'os' || target === stem + 'as') {
                                    offer(v, FVBF_RANK.REG_FORM);
                                }
                            }
                        }
                    }
                    // [냐냐 지적] 등록 안 된 시제라도 '규칙형' 이면 계산해서 알아본다 (2026-09-03).
                    //   decorar 에 과거분사를 안 채워두면 'decorado' 라고 써도 그 동사에 점수가 안 붙었다.
                    //   불규칙(escrito·hecho·puesto)은 계산으로 못 만드니 그건 여전히 등록돼 있어야 한다.
                    //   과거분사는 형용사처럼 성·수가 붙기도 한다 — decorada/decorados 도 같이 본다.
                    if (bestRank > FVBF_RANK.REG_FORM) {
                        const bareInf = String(v.word || '').trim().replace(/se$/i, '');   // 과거분사는 대명사를 뗀다
                        const cands = [];
                        if (typeof regularGerundioForm === 'function') {
                            const g = regularGerundioForm(v.word);
                            if (g) cands.push(g);
                        }
                        if (typeof regularParticipioForm === 'function') {
                            const pa = regularParticipioForm(bareInf);
                            if (pa) {
                                cands.push(pa);
                                if (/o$/.test(pa)) cands.push(pa.slice(0, -1) + 'a', pa + 's', pa.slice(0, -1) + 'as');
                            }
                        }
                        for (const f of cands) {
                            const fN = normalizeSpanishAnswer(f);
                            if (fN && (fN === target || fN === targetNoReflexive)) { offer(v, FVBF_RANK.REG_FORM); break; }
                        }
                    }
                }
                // 3) 형용사: 남성형으로 등록됐어도 여성형/복수형이면 같은 단어로 취급
                if (v.pos === 'adjective') {
                    // [냐냐 지적] 'nueve'(9)를 'nuevo'(새로운)로 받아 점수를 줬다 (2026-09-08).
                    //   어간(nuev)에 아무 형용사 어미나 붙여봐서 그랬다. 스페인어 형용사는
                    //   갈래마다 바뀌는 어미가 정해져 있다 — -o 는 o/a/os/as 로만 가고 -e 로는 안 간다.
                    //   갈래별로 만들 수 있는 꼴만 적어두고 글자가 그대로 맞을 때만 인정한다.
                    //   (덤으로 'granda' 같은 없는 꼴이 떨어지고, 'felices' 가 새로 걸린다)
                    const base = normalizeSpanishAnswer(v.word);
                    const forms = new Set([base]);
                    if (/[oa]s$/.test(base)) {
                        const st = base.slice(0, -2);
                        ['o', 'a', 'os', 'as'].forEach(sfx => forms.add(st + sfx));
                    } else if (/[oa]$/.test(base)) {
                        const st = base.slice(0, -1);
                        ['o', 'a', 'os', 'as'].forEach(sfx => forms.add(st + sfx));
                    } else if (/es$/.test(base)) {
                        forms.add(base.slice(0, -1));           // grandes → grande
                        forms.add(base.slice(0, -2));           // faciles → facil
                    } else if (/e$/.test(base)) {
                        forms.add(base + 's');                  // grande → grandes
                    } else {
                        //   자음으로 끝나는 것은 복수 -es 만 붙고 여성형이 없는 게 보통이다
                        //   (fácil·azul·gris·feliz·social — 'facila' 는 없는 낱말이다).
                        //   여성형을 만드는 갈래는 -or 와 -án/-ón/-ín, 그리고 -ol(español)뿐이다.
                        //   [냐냐 지적] 처음엔 자음 전부에 -a 를 열어뒀는데, 실제 형용사 222개 중
                        //   자음으로 끝나는 30개를 세어보니 여성형이 있는 건 trabajador 하나였다.
                        forms.add(base + 'es');
                        if (/(or|ol|an|on|in)$/.test(base)) {
                            forms.add(base + 'a');
                            forms.add(base + 'as');
                        }
                        if (/z$/.test(base)) forms.add(base.slice(0, -1) + 'ces');   // feliz → felices
                    }
                    //   [냐냐 지적] 남성 단수 명사 앞에서 줄어드는 꼴 (2026-10-05) — 'el tercer piso' · 'mi primer día' 의
                    //   tercer·primer 가 안 걸려서 서수 단어가 첨삭 점수에 아예 안 떴다. buen·mal·gran·algún·ningún 도 같다.
                    const APOCOPE = { primero: 'primer', tercero: 'tercer', bueno: 'buen', malo: 'mal', alguno: 'algun',
                        ninguno: 'ningun', grande: 'gran', cualquiera: 'cualquier', santo: 'san' };
                    if (APOCOPE[base]) forms.add(APOCOPE[base]);
                    if (forms.has(target)) offer(v, FVBF_RANK.ADJ_STEM);
                }
                // 4) 명사: 단수형 등록됐으면 복수형도 같은 단어로 취급 (그 반대도)
                if (v.pos === 'noun') {
                    // 관사 뗀 형태로 비교
                    const stripArt = (s) => s.replace(/^(el|la|los|las|un|una|unos|unas)\s+/, '');
                    const vn = stripArt(normalizeSpanishAnswer(v.word));
                    const tn = stripArt(target);
                    if (vn === tn) { offer(v, FVBF_RANK.WORD); continue; }
                    // 스페인어 복수 규칙: +s / +es / z→ces
                    const plurals = (s) => {
                        const arr = [s + 's', s + 'es'];
                        if (s.endsWith('z')) arr.push(s.slice(0, -1) + 'ces');
                        return arr;
                    };
                    // 단수→복수 또는 복수→단수 매칭
                    if (plurals(vn).includes(tn) || plurals(tn).includes(vn)) offer(v, FVBF_RANK.NOUN_NUM);
                }
            }
            return best;
        }

        // [냐냐 요청] '핵심 분석' 카드를 없애면서 그걸 그리던 함수들도 같이 뺐다 (2026-09-02).
        //   toggleAiBreakdown / resetBreakdown / buildBreakdownRow /
        //   refreshBreakdownRegisterButtons / registerWordFromBreakdown
        //   AI 가 주는 낱말 쪼갠 결과(breakdown)는 '아직 단어장에 없어요' 칩을 만드는 데만 쓴다.


        function renderChatThread() {
            const threadEl = document.getElementById('ai-chat-thread');
            threadEl.innerHTML = '';
            
            if (aiChatHistory.length <= 2) {
                threadEl.innerHTML = `
                    <div class="text-center text-slate-400 py-4 font-semibold">
                        🤖 AI에게 실시간으로 추가 질문을 해보세요!<br>
                        "왜 이 전치사가 들어가죠?", "성별 일치는 어떻게 되나요?" 등을 아래에 편하게 타이핑해 물어보세요.
                    </div>
                `;
                return;
            }

            for (let i = 2; i < aiChatHistory.length; i++) {
                const msg = aiChatHistory[i];
                if (msg.role === 'user') {
                    threadEl.innerHTML += `
                        <div class="flex justify-end">
                            <div class="bg-indigo-600 text-white rounded-2xl px-4 py-2.5 max-w-[85%] text-sm font-semibold shadow-xs">
                                ${formatAiText(msg.content)}
                            </div>
                        </div>
                    `;
                } else {
                    threadEl.innerHTML += `
                        <div class="flex justify-start gap-2 items-start">
                            <div class="w-7 h-7 bg-indigo-100 rounded-full flex items-center justify-center text-sm shrink-0">🤖</div>
                            <div class="bg-slate-100 text-slate-800 rounded-2xl px-4 py-3 max-w-[85%] text-sm font-medium shadow-2xs leading-relaxed">
                                ${formatAiText(msg.content)}
                            </div>
                        </div>
                    `;
                }
            }
            
            setTimeout(() => {
                threadEl.scrollTop = threadEl.scrollHeight;
            }, 50);
        }

        async function sendFollowupQuestion() {
            const inputEl = document.getElementById('ai-followup-input');
            const question = inputEl.value.trim();
            if (!question) return;

            if (!hasGeminiApiKey()) {
                showToast("Gemini API 키가 등록되지 않아 AI와의 대화를 사용할 수 없습니다. 우측 상단 배지에서 키를 등록해 주세요!", "error");
                openApiKeyModal();
                return;
            }

            const sendBtn = document.getElementById('ai-chat-send-btn');
            const originalHtml = sendBtn.innerHTML;

            aiChatHistory.push({ role: "user", content: question });
            renderChatThread();
            inputEl.value = '';

            sendBtn.disabled = true;
            sendBtn.innerHTML = `<i class="fa-solid fa-spinner animate-spin"></i>`;
            AudioFX.playPunch();

            let contextPrompt = `이전 대화 맥락:\n`;
            aiChatHistory.slice(0, -1).forEach(m => {
                contextPrompt += `${m.role === 'user' ? '학생(냐냐)' : '선생님'}: ${m.content}\n`;
            });
            contextPrompt += `\n학생(냐냐)의 새로운 질문: "${question}"\n\n위 질문에 대해 스페인어 선생님으로서 상냥하고 정확하게 답변해 주세요.`;

            try {
                const response = await callGeminiWithBackup(contextPrompt, "You are a friendly, encouraging Spanish tutor. Talk in natural, warm Korean to the student '냐냐님'. Give clear and accurate grammar answers, concisely. IMPORTANT: Do NOT greet or start with phrases like '냐냐님 안녕하세요' — this is an ongoing conversation, so answer the question directly without any greeting.", null, BACKUP_CHAT);
                aiChatHistory.push({ role: "assistant", content: response.trim() });
                AudioFX.playSuccess();
                renderChatThread();
            } catch (e) {
                console.error(e);
                aiChatHistory.push({ role: "assistant", content: `앗, 냐냐님! ${describeGeminiError(e)}` });
                renderChatThread();
            } finally {
                sendBtn.disabled = false;
                sendBtn.innerHTML = originalHtml;
            }
        }

        function speakText(event, textIdOrWord) {
            if (event) event.stopPropagation();
            
            let utteranceText = textIdOrWord;
            const targetEl = document.getElementById(textIdOrWord);
            if (targetEl) {
                utteranceText = targetEl.innerText;
            }

            if ('speechSynthesis' in window) {
                speakSpanishVoice(utteranceText, 0.9);
            } else {
                showToast("죄송합니다. 현재 브라우저가 원어민 음성 합성을 지원하지 않습니다.", "error");
            }
        }
