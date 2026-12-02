let vocabulary = [];
        let activeTab = 'list';
        let currentFlashcardIndex = 0;
        let isFlashcardFlipped = false;
        let isMenuCollapsed = false;
        
        let nyanyaDiary = {};

        // [냐냐 결정] 새 저장 자리(v3, js/store3.js) — 데이터를 고치는 곳마다 그 항목을 쓴다 (욱진보드처럼).
        //   s3('word', w) · s3('idiom', key) · s3('grammar', id) · s3('diary') · s3('note', t) · s3('table', id) · s3('question', id) · s3('misc', '이름')
        //   값은 보내는 순간에 읽으니, 고치기 전에 불러도 되고 같은 것을 여러 번 불러도 한 번만 간다.
        function s3(kind, ...args) { try { if (typeof S3 !== 'undefined' && S3[kind]) S3[kind](...args); } catch (e) {} }

        // [냐냐 PATCH-수준맞춤] 매번 전체 기록을 보내는 대신, 작은 누적 요약만 유지.
        // 문제 풀 때마다 살짝씩만 갱신되고 크기가 거의 고정이라 토큰/속도에 거의 영향 없음.
        let learnerProfile = { totalAnswered: 0, totalCorrect: 0, wrongByPos: {}, wrongByGrammarType: {} };

        // [냐냐 요청] 관용구 망각곡선 — 단어와 따로 돈다.
        //   점수는 단어에 붙지만(그게 맞다), '언제 다시 볼지' 는 표현마다 달라야 한다.
        //   한 단어에 관용구가 여럿이면 각각 제 주기를 갖는다.
        //   키: "<단어id>::<관용구 원문>" — 단어를 지워도 남지만 뽑을 때 단어가 없으면 걸러진다.
        let idiomReview = {};

        // [냐냐 요청] 첨삭 노트 — 첨삭받은 문장을 통째로 남긴다.
        //   '내 학습 수준' 카드는 "어순 3회"처럼 세어놓기만 해서, 정작 내가 뭘 어떻게 틀렸는지는
        //   화면을 떠나는 순간 사라졌다. 그 숫자 뒤의 문장을 여기에 쌓아두고 다시 꺼내 본다.
        //   새 것이 앞. 오래된 것부터 버려서 AI_NOTE_LIMIT 개를 넘지 않는다 (동기화 용량 때문).
        let aiNotes = [];
        const AI_NOTE_LIMIT = 300;

        // [냐냐 PATCH] 질문에 답하기 코너용 - 내가 등록한 질문 목록
        let customQuestions = [];
        let currentQuestionForAnswer = null;
        let selectedQuestionTopics = []; // [] = 전체 주제. 랜덤 뽑기 주제 선택을 저장해서 유지
        let customGrammarTables = []; // [냐냐 PATCH] 사용자가 직접 만든 문법 표 (기본 표와 합쳐서 표시)

        // AI 꼬리대화 히스토리 및 힌트 상태 관리
        let aiChatHistory = [];
        let isAiHintVisible = false;

        // 실시간 입력 타이머
        // (실시간 입력 타이머는 더 이상 사용하지 않음 — AI 추천 버튼으로 대체됨)

        window.onload = async function() {
            // [냐냐 PATCH-진단] dictionary-data.js가 누락되면(업로드 안 됨) 여기서 멈춰서
            // 모든 버튼이 먹통처럼 보임 → 명확한 안내를 띄워서 원인을 알 수 있게 함
            if (typeof DEFAULT_VOCABULARY === 'undefined') {
                alert("필수 파일(dictionary-data.js)이 로드되지 않았어요!\n\nGitHub에 'js/dictionary-data.js' 파일이 업로드됐는지, 그리고 index.html에서 이 파일을 불러오는 줄이 있는지 확인해 주세요.");
                return;
            }
            await loadFromStorage();
            checkStatsReset(); // [냐냐 PATCH] 정답률 통계 월별 초기화 확인
            if (typeof updateEggProgress === 'function') updateEggProgress(); // [냐냐 PATCH] 알 상태 초기화/렌더
            if (typeof loadFilterPrefs === 'function') loadFilterPrefs(); // [냐냐 PATCH] 저장된 필터/정렬 복원
            if (typeof loadDisplayPrefs === 'function') loadDisplayPrefs(); // [냐냐 PATCH-6배치] 카드 표시 설정 복원
            if (typeof loadQuizMix === 'function') { loadQuizMix(); if (typeof renderQuizMix === 'function') renderQuizMix(); } // [냐냐 PATCH] 퀴즈 비율 슬라이더
            if (typeof loadWriteMix === 'function') { loadWriteMix(); if (typeof renderWriteMix === 'function') renderWriteMix(); } // [냐냐 요청] 쓰기 복습 관용구 비율
            if (typeof loadGrammarEditorWidth === 'function') loadGrammarEditorWidth(); // [냐냐 PATCH] 문법 편집창 너비 복원
            if (typeof loadAiGrammarScope === 'function') loadAiGrammarScope(); // [냐냐 요청] AI 미션 출제 문법 범위 복원
            if (typeof renderNotesSymbolBar === 'function') renderNotesSymbolBar(); // [냐냐 요청] 메모칸 기호 버튼
            // [냐냐 요청] 문법·개념은 마지막에 보던 모습으로 다시 시작한다.
            //   먼저 기본 모습을 깔고 → 저장된 설정으로 덮어쓴다. 순서 중요
            //   (initGrammarGroupsCollapsed 가 정렬·보기를 기본값으로 되돌려놓기 때문)
            if (typeof initGrammarGroupsCollapsed === 'function') initGrammarGroupsCollapsed();
            if (typeof loadGrammarFilterPrefs === 'function') loadGrammarFilterPrefs(); // 필터·정렬·보기·펼침 상태 복원
            renderWordList();
            updateStats();
            renderDiary();
            resetKoEsMissionState();
            updateApiKeyBadge();
            if (typeof updateMuteBadge === 'function') updateMuteBadge(); // [냐냐 PATCH-0배치] 음소거 배지

            // [냐냐 PATCH] 주관식 퀴즈: 제출 후 정답 확인 화면에서 엔터 한 번 더 치면 다음 문제로
            document.addEventListener('keydown', function(e) {
                if (e.key !== 'Enter') return;
                const quizTab = document.getElementById('tab-quiz');
                if (!quizTab || quizTab.classList.contains('hidden')) return; // 퀴즈 탭일 때만
                const reviewPanel = document.getElementById('quiz-review-panel');
                const nextBtn = document.getElementById('quiz-next-btn');
                // 정답 확인 패널이 열려있고(제출됨) 다음 버튼이 활성화됐을 때만
                if (reviewPanel && !reviewPanel.classList.contains('hidden') && nextBtn && !nextBtn.disabled) {
                    // 방금 제출한 엔터가 곧바로 다음 문제로 넘어가지 않도록 0.6초 가드
                    if (window._quizReviewShownAt && (Date.now() - window._quizReviewShownAt) < 600) return;
                    e.preventDefault();
                    nextQuizQuestion();
                }
            });

            if (!hasGeminiApiKey()) {
                setTimeout(() => {
                    showToast("AI 추천을 쓰려면 우측 상단 'AI 키 미등록' 배지를 눌러 Gemini API 키를 등록해 주세요!", "warning");
                }, 800);
            }

            if (!hasSyncPassword()) {
                setTimeout(() => {
                    showToast("기기 간 자동 동기화를 쓰려면 '동기화 비밀번호 설정하기' 배지를 눌러주세요!", "info");
                }, 1600);
            }
            
            if (window.innerWidth < 768) {
                collapseMobileMenu();
            }
            restoreReloadStash();   // [냐냐 요청] 새로고침 전에 쓰던 첨삭·보던 탭 (2026-10-07)
            initIdleReload();       // 1시간 쉬면 · 새 버전이면 새로고침 창

            document.addEventListener('keydown', function(e) {
                // [냐냐 요청] 문법 들춰보기 팝업은 어느 탭에서든 ESC 로 닫힌다
                if (e.key === 'Escape') {
                    const peek = document.getElementById('grammar-peek-modal');
                    if (peek && !peek.classList.contains('hidden')) { closeGrammarPeek(); return; }
                    //   [냐냐 요청] 단어 조회 창도 ESC 로 닫힌다 (2026-09-16)
                    const wv = document.getElementById('word-view-modal');
                    if (wv && !wv.classList.contains('hidden')) { closeWordView(); return; }
                    //   색인도 ESC 로 닫는다
                    if (typeof grammarIndexIsOpen === 'function' && grammarIndexIsOpen()) { toggleGrammarIndex(false); return; }
                }
                if (activeTab === 'cards') {
                    if (e.key === 'ArrowRight') nextFlashcard();
                    if (e.key === 'ArrowLeft') prevFlashcard();
                    if (e.key === ' ') {
                        e.preventDefault();
                        flipFlashcard();
                    }
                }
            });

            // 드롭다운 외부 클릭 시 닫기
            document.addEventListener('click', function(e) {
                const suggs = document.getElementById('word-suggestions');
                const inp = document.getElementById('input-word');
                if (suggs && e.target !== inp && !suggs.contains(e.target)) {
                    suggs.classList.add('hidden');
                }

                // [냐냐 PATCH] 필터 패널도 바깥 클릭하면 닫힘 (버튼 클릭은 stopPropagation으로 여기까지 안 옴)
                const filterPanel = document.getElementById('filter-panel');
                if (filterPanel && !filterPanel.classList.contains('hidden') && !filterPanel.contains(e.target)) {
                    filterPanel.classList.add('hidden');
                }
                // [냐냐 PATCH-6배치] 표시 설정 패널도 동일
                const displayPanel = document.getElementById('display-panel');
                if (displayPanel && !displayPanel.classList.contains('hidden') && !displayPanel.contains(e.target)) {
                    displayPanel.classList.add('hidden');
                }
                // [냐냐 PATCH] 문법표 필터 패널도 바깥 클릭하면 닫힘
                const gFilterPanel = document.getElementById('grammar-filter-panel');
                if (gFilterPanel && !gFilterPanel.classList.contains('hidden') && !gFilterPanel.contains(e.target)) {
                    gFilterPanel.classList.add('hidden');
                }
            });
        };

        // ============================================================
        // [냐냐 PATCH-진짜 동기화] Firebase Realtime Database를 1순위로 사용.
        // 이 방식은 Claude 안이든 밖이든, 폰이든 PC든, 어떤 브라우저에서 열어도
        // 똑같이 동기화됨 (Claude에 의존하지 않는 진짜 서버 저장).
        // Firebase 연결이 안 될 때만 Claude 아티팩트 저장소 → 이 기기 로컬 저장소 순으로 대체.
        // ============================================================
        // [냐냐 요청] 저장소 주소는 코드에 적지 않는다. 각자 자기 주소를 넣어 쓴다.
        //   예전엔 여기에 냐냐 저장소 주소가 박혀 있었다. 그러면 이 코드를 받은 사람이
        //   주소를 안 바꿨을 때 남의 저장소에 자기 데이터를 쌓게 된다.
        //   비워두면 주소를 넣기 전까지 동기화가 아예 시작되지 않는다 (이 기기에만 저장).
        const DEFAULT_FIREBASE_DB_URL = '';
        const FIREBASE_URL_KEY = 'nyanya_firebase_db_url';
        const SYNC_PASSWORD_KEY = 'nyanya_sync_password';

        // [냐냐 요청] 앱을 남에게 나눠줄 때, 그 사람이 자기 Firebase 를 쓰게 하기 위한 설정.
        //   비워두면 위 기본 주소 → 기존 사용자는 이 값을 건드릴 일이 없고 동작도 그대로다.
        //   주소만 다르면 데이터베이스 자체가 갈리므로 서로의 데이터가 섞이지 않는다.
        function getFirebaseDbUrl() {
            const custom = (localStorage.getItem(FIREBASE_URL_KEY) || '').trim();
            return custom ? normalizeDbUrl(custom) : DEFAULT_FIREBASE_DB_URL;
        }
        // 콘솔에서 복사한 주소는 끝에 `/` 나 `.json` 이 붙어 오기도 하고 https:// 가 빠지기도 한다.
        function normalizeDbUrl(raw) {
            let url = String(raw || '').trim();
            if (!url) return '';
            url = url.replace(/\.json$/i, '').replace(/\/+$/, '');
            if (!/^https?:\/\//i.test(url)) url = 'https://' + url;
            return url;
        }

        // [냐냐 PATCH-비밀번호 동기화] 비밀번호 자체가 Firebase 안에서의 "내 데이터 경로"가 됨.
        // 이 비밀번호는 코드(GitHub)에는 절대 들어가지 않고 이 기기의 localStorage에만 저장됨.
        // Firebase 규칙에서 이 경로를 모르는 사람은 읽기/쓰기가 막히도록 설정해야 진짜 보안이 생김
        // (콘솔 → Realtime Database → 규칙에서 와일드카드 규칙으로 변경 필요).
        function getSyncPassword() {
            return (localStorage.getItem(SYNC_PASSWORD_KEY) || '').trim();
        }
        function hasSyncPassword() {
            return getSyncPassword().length > 0;
        }
        function getFirebaseDataPath() {
            const pw = getSyncPassword();
            const url = getFirebaseDbUrl();
            // 주소나 비밀번호 중 하나라도 없으면 경로가 성립하지 않는다.
            //   ⚠️ 주소가 비었을 때 그냥 이어붙이면 "/vocab/xxx.json" 이라는 엉뚱한
            //      상대주소가 되어 내 사이트에 요청이 날아간다 (404). null 로 끊는다.
            if (!pw || !url) return null;
            return `${url}/vocab/${encodeURIComponent(pw)}.json`;
        }

        // [냐냐 지적] 새로고침이 느리다 (2026-10-07). 데이터(1.5MB)를 window.onload 가 끝난 뒤에야 받기 시작해서,
        //   페이지 여는 시간(약 1초)과 받는 시간(0.4~1.4초)이 줄줄이 이어졌다.
        //   이 파일이 읽히는 순간 미리 받기 시작하고, loadFromStorage 가 그걸 이어받는다 (겹쳐서 기다림이 준다).
        //   주소가 그새 바뀌었으면(설정에서 비밀번호를 바꾼 직후 등) 안 쓰고 새로 받는다.
        // ============================================================
        // [냐냐 결정] 새 저장소(v3)가 주 저장소 (2026-10-17) — "그냥 일단 지금 넘기자, 바꾸고 크로스체크를 매일 하자"
        //   읽기: <비밀번호>__v3 를 받아 펼친다 (S3.treeToPayload). 쓰기: 고치는 곳마다 S3 한 줄 (그 항목 자리만).
        //   옛 통째 저장(<비밀번호>)은 백업으로 계속 올린다 — 저장 번호 확인 없이. 다른 창 감지는 v3 의 meta/rev 로.
        //   매일 기기마다 한 번, 불러올 때 백업과 v3 를 견줘 meta/checks 에 적는다 (S3.backupCheck) — 고치진 않는다.
        //   ⚠️ 되돌리기: 아래 한 줄을 false 로. 그러면 예전처럼 통째를 읽고 v3 는 같이 쓰기 + 크로스체크로 돌아간다.
        //      (되돌릴 땐 그 사이 v3 에만 들어간 공부를 백업으로 옮겨야 한다 — 백업도 같이 올라가니 대개 같다)
        //   v3 가 아직 안 채워졌거나 못 읽으면 예전 길(통째)로 연다.
        // ============================================================
        const V3_PRIMARY = true;
        function getV3DataUrl() {
            const pw = getSyncPassword();
            const url = getFirebaseDbUrl();
            if (!pw || !url) return null;
            return `${url}/vocab/${encodeURIComponent(pw)}__v3.json`;   // 로컬 시험도 읽기는 진짜 자리 (쓰기는 store3 가 막는다)
        }
        const V3_CHECK_DAY_KEY = 'nyanya_v3_backupCheckDay';
        const v3BackupCheckDue = () => { try { return localStorage.getItem(V3_CHECK_DAY_KEY) !== getLocalDateString(); } catch (e) { return false; } };

        let _earlyDataFetch = null;
        try {
            const p = V3_PRIMARY ? getV3DataUrl() : getFirebaseDataPath();
            if (p) _earlyDataFetch = { path: p, promise: fetch(p).catch(() => null) };
        } catch (e) {}
        function takeEarlyDataFetch(path) {
            const e = _earlyDataFetch;
            _earlyDataFetch = null;   // 한 번만 쓴다 — 다음부터는 늘 새로 받는다
            return (e && e.path === path) ? e.promise.then(r => r || fetch(path)) : fetch(path);
        }

        function openSyncPasswordModal() {
            document.getElementById('sync-password-input').value = getSyncPassword();
            const urlInput = document.getElementById('sync-dburl-input');
            if (urlInput) urlInput.value = (localStorage.getItem(FIREBASE_URL_KEY) || '').trim();
            const adv = document.getElementById('sync-advanced');
            // [냐냐 요청] 주소는 이제 '고급 선택'이 아니라 반드시 넣어야 하는 값이라 항상 보여준다.
            if (adv) adv.classList.remove('hidden');
            document.getElementById('sync-password-modal').classList.remove('hidden');
        }
        function closeSyncPasswordModal() {
            document.getElementById('sync-password-modal').classList.add('hidden');
        }
        async function saveSyncPassword() {
            const value = document.getElementById('sync-password-input').value.trim();
            if (!value) {
                showToast("비밀번호를 입력해 주세요!", "error");
                return;
            }
            const urlInput = document.getElementById('sync-dburl-input');
            const newUrl = urlInput ? normalizeDbUrl(urlInput.value) : '';
            const oldUrl = getFirebaseDbUrl();

            const apply = async () => {
                if (urlInput) {
                    // 비우면 기본 주소로 돌아간다 — 되돌릴 길을 항상 남겨둔다.
                    if (newUrl) localStorage.setItem(FIREBASE_URL_KEY, newUrl);
                    else localStorage.removeItem(FIREBASE_URL_KEY);
                }
                localStorage.setItem(SYNC_PASSWORD_KEY, value);
                closeSyncPasswordModal();
                showToast("저장했어요! 동기화를 다시 확인하는 중...", "info");
                await loadFromStorage();
                renderWordList();
                updateStats();
                renderDiary();
                if (typeof renderGrammarTables === 'function') renderGrammarTables();
            };

            // 주소를 바꾸는 건 저장소를 통째로 갈아타는 것이라, 실수하면 빈 앱이 뜬다.
            // 원래 주소의 데이터가 지워지진 않지만 놀랄 수 있으니 한 번 확인받는다.
            if (newUrl !== oldUrl) {
                const shown = (u) => u || '(없음 — 이 기기에만 저장)';
                showConfirm(
                    oldUrl ? "저장소 주소를 바꿀까요?" : "저장소 주소를 넣을까요?",
                    `데이터를 가져올 곳이 바뀝니다.\n\n지금: ${shown(oldUrl)}\n바꾼 뒤: ${shown(newUrl)}\n\n원래 주소에 있던 데이터는 지워지지 않고 그대로 남아요. 주소를 되돌리면 다시 보입니다. 바꾸기 전에 '백업 · 복원'에서 백업 파일을 한 번 받아두시는 걸 권해요.`,
                    apply,
                    // ⚠️ 확인 창의 기본 버튼은 빨간 '삭제 확정' 이다. 지우는 게 아닌데
                    //    그대로 두면 누르기 무섭다 — 이름과 색을 바꿔 준다.
                    { okLabel: oldUrl ? '주소 바꾸기' : '주소 넣기', okStyle: 'primary', icon: 'info' }
                );
                return;
            }
            await apply();
        }

        function hasServerStorage() {
            return typeof window !== 'undefined' && window.storage && typeof window.storage.get === 'function';
        }

        // 저장·백업이 담는 필드 목록은 여기 한 곳에서만 정의한다.
        //   예전엔 백업(openBackupModal)이 따로 4개 필드만 담고 있어서, 문법 점수·알 상태 같은 게
        //   비상용 백업에 조용히 빠져 있었다. 이제 저장과 백업이 같은 payload 를 쓴다.
        function buildDataPayload() {
            return {
                vocabulary: vocabulary,
                nyanyaDiary: nyanyaDiary,
                learnerProfile: learnerProfile,
                customQuestions: customQuestions,
                selectedQuestionTopics: selectedQuestionTopics,
                customGrammarTables: customGrammarTables,
                pinnedGrammar: pinnedGrammar,
                hiddenDefaultGrammar: hiddenDefaultGrammar,
                masteredGrammar: masteredGrammar,
                grammarScores: grammarScores,             // [냐냐 요청] 문법표 점수
                grammarTransUsed: grammarTransUsed,       // [냐냐 요청] 번역에서 써본 문법 (마스터 자격)
                grammarDayGain: grammarDayGain,           // [냐냐 요청] 문법 점수 하루 상한 장부
                grammarReview: grammarReview,             // [냐냐 요청] 문법 망각곡선
                hiddenQuestionTopics: hiddenQuestionTopics,
                grammarCellHighlights: grammarCellHighlights,
                grammarCellMarks: grammarCellMarks,
                grammarCellWords: grammarCellWords,       // [냐냐 요청] 표 칸 ↔ 단어장 연결
                grammarTopics: GRAMMAR_ICONS,
                eggState: eggState,
                writeSession: (typeof writeSession !== 'undefined' && writeSession) ? writeSession : undefined,   // [냐냐 요청] 쓰기 복습 이어하기
                aiNotes: aiNotes,                         // [냐냐 요청] 첨삭 노트
                idiomReview: idiomReview,                 // [냐냐 요청] 관용구 망각곡선
                idiomScores: idiomScores,                 // [냐냐 요청] 관용구 점수
                deleResult: deleResult,                   // [냐냐 요청] DELE 가늠 (하루 한 번 산출)
                studyReports: studyReports,               // [냐냐 요청] 학습 정리 (이번 달·올해, 2026-10-29)
                grammarDeleLevels: grammarDeleLevels,     // [냐냐 요청] 문법 노트별 DELE 레벨
                //   [냐냐 요청] 쓰기 복습에서 고른 동사 시제 — 폰에서도 같은 설정이 따라오게 같이 보낸다.
                //   아직 안 정한 상태(null)면 안 보낸다 — 딴 기기에서 골라둔 걸 덮으면 안 된다.
                writeTenses: (typeof writeTenses !== 'undefined' && Array.isArray(writeTenses)) ? writeTenses : undefined,
                //   [냐냐 요청] 오늘의 복습을 한 번에 몇 개씩 잡을지 (2026-09-21) — 동사 시제와 같은 대접
                todayReviewBatch: (typeof todayReviewBatch === 'number' && todayReviewBatch > 0) ? todayReviewBatch : undefined,
                //   [냐냐 요청] 쓰기 복습에서 단어 / 관용구 고름 (2026-10-02, 처음엔 둘 다)
                todayReviewPick: (typeof todayReviewPick !== 'undefined' && todayReviewPick) ? todayReviewPick : undefined,
                //   [냐냐 요청] 쓰기 시험 명단·진행·기록 (2026-09-23) — 날을 넘기고 기기를 바꿔도 이어서
                writeExams: (typeof writeExams !== 'undefined' && writeExams) ? writeExams : undefined,
                //   [냐냐 요청] 관용구 미션의 뽑는 범위 (2026-10-02) — 안 고른 상태(null)면 안 보낸다
                idiomMissionScope: (typeof idiomMissionScope !== 'undefined' && Array.isArray(idiomMissionScope)) ? idiomMissionScope : undefined,
                idiomMissionDueFirst: (typeof idiomMissionDueFirst !== 'undefined' && typeof idiomMissionDueFirst === 'boolean') ? idiomMissionDueFirst : undefined,
                gameHighScores: (typeof collectGameHighScores === 'function') ? collectGameHighScores() : {},
                //   [냐냐 요청] 문법 보기 설정 (필터·정렬·펼침·색인 숨김) — 폰과 PC 가 같은 모습으로 열리게
                grammarPrefs: (typeof grammarPrefsSnapshot === 'function') ? grammarPrefsSnapshot() : undefined
            };
        }

        // ============================================================
        // [냐냐 지적] 저장은 전체 데이터를 통째로 올린다 (지금 776KB). 그런데 쓰기 복습은
        //   한 문제 풀 때마다 이걸 불러서, 20문제면 15MB 를 올리고 있었다.
        //   그래서 '이 기기 백업' 은 부를 때마다 바로 하고, 밖으로 나가는 업로드만 1초 미룬다.
        //   연달아 부르면 마지막 것 한 번만 올라간다 (20번 → 두세 번).
        //   ⚠️ 창을 닫거나 탭을 가리면 미룬 것을 즉시 올린다 (아래 pagehide/visibilitychange).
        //   ⚠️ dev-local.js 의 쓰기 차단은 saveToStorage 를 감싸므로 그대로 먹는다 —
        //      막히면 _savePending 이 안 차서 flush 도 아무 일을 안 한다.
        // ============================================================
        const SAVE_DEBOUNCE_MS = 1000;
        let _saveTimer = null;
        let _savePending = null;
        let _savePendingRev = null;

        // ============================================================
        // [냐냐 요청] 저장할 때 서버를 한 번 더 확인한다 (2026-10-07).
        //   왜: 저장은 통째로 덮어쓰기다. 같은 날 정리한 단어·관용구 두 번 몫이, 옛 데이터를 들고 있던
        //   다른 창의 저장 한 번에 통째로 되돌아갔다.
        //   어떻게: 올릴 때마다 '저장 번호'(savedRev)를 같이 적는다. 이 창은 불러올 때·올릴 때 그 번호를 기억하고,
        //   다음에 올리기 직전에 서버의 번호만(몇 글자) 읽어서 다르면 = 다른 곳이 그 사이 저장한 것 → 올리지 않고 묻는다.
        //   ⚠️ Claude 가 서버 데이터를 직접 고칠 때도 savedRev 를 새로 적는다 — 옛 창이 그 정리를 덮지 못하게 [[app-data-write-procedure]].
        //   ⚠️ 번호를 못 읽으면(연결 문제) 예전처럼 그냥 올린다 — 확인 때문에 저장이 막히면 더 큰 일이다.
        // ============================================================
        let _knownRev = null;          // 이 창이 마지막으로 서버와 맞춘 저장 번호
        let _sendingRev = null;        // 지금 올리는 중인 번호 — 올리는 사이 서버를 보면 내 번호가 보인다
        let _saveConflictShown = false;
        let _forceOverwrite = false;
        const newSaveRev = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
        const revPathOf = (p) => String(p).replace(/\.json$/, '/savedRev.json');

        function showSaveConflict() {
            if (_saveConflictShown || typeof showConfirm !== 'function') return;
            _saveConflictShown = true;
            showConfirm("다른 곳에서 더 나중에 저장했어요",
                "이 창은 옛 데이터라 그대로 저장하면 그쪽 공부를 덮어써요. 새로고침해서 최신 데이터를 받아올게요. 쓰던 첨삭·문법 편집창은 살려 둬요 (이 창에서 방금 바뀐 점수는 사라져요).",
                () => { _saveConflictShown = false; _savePending = null; hardReloadApp({ quick: true }); },
                { okLabel: '새로고침', cancelLabel: '이 창 것으로 덮어쓰기', okStyle: 'primary', icon: 'info', noEnter: true,
                  onCancel: () => {
                      _saveConflictShown = false;
                      if (typeof S3 !== 'undefined' && S3.primary) {
                          S3.force = true;
                          S3.flush().finally(() => { S3.force = false; });
                          return;
                      }
                      _forceOverwrite = true;
                      flushSaveToStorage().finally(() => { _forceOverwrite = false; });
                  } });
        }
        //   새 저장소가 보내기 직전에 다른 곳의 저장을 보면 같은 창을 띄운다 (store3.js 는 이 파일 뒤에 읽혀서 켜질 때 잇는다)
        window.addEventListener('DOMContentLoaded', () => { if (typeof S3 !== 'undefined') S3.onConflict = showSaveConflict; });

        async function saveToStorage(immediate) {
            stampTodayReviewDone();   // [냐냐 요청] 연속 복습일 — 오늘 줄이 비었나를 일지에 (2026-10-09)
            const payload = buildDataPayload();
            const rev = newSaveRev();
            payload.savedRev = rev;
            const json = JSON.stringify(payload);
            // 이 기기 백업은 미루지 않는다 (창을 갑자기 닫아도 남아야 한다)
            try { localStorage.setItem('nyanya_data_v2', json); } catch (e) {}
            _savePending = json;
            _savePendingRev = rev;
            if (immediate) return flushSaveToStorage();
            if (_saveTimer) clearTimeout(_saveTimer);
            _saveTimer = setTimeout(() => { _saveTimer = null; flushSaveToStorage(); }, SAVE_DEBOUNCE_MS);
        }

        let _backupHold = false;   // 매일 견주기가 옛 백업을 받기 전까지 백업 저장을 붙잡는다 (loadFromStorage)
        async function flushSaveToStorage() {
            if (_saveTimer) { clearTimeout(_saveTimer); _saveTimer = null; }
            if (_backupHold) return;   // 미룬 것(_savePending)은 그대로 — 견주기가 끝나면 올린다
            const json = _savePending;
            const rev = _savePendingRev;
            if (!json) return;

            // 1순위: Firebase (어디서 열어도 동기화됨) — 비밀번호를 설정해야 사용 가능
            const firebasePath = getFirebaseDataPath();
            if (firebasePath) {
                //   올리기 전에 서버의 저장 번호만 본다 — 내가 아는 번호와 다르면 다른 곳이 그 사이 저장한 것
                //   [냐냐 결정] 새 저장소가 주인이면 여긴 백업이다 — 번호 확인 없이 올린다 (다른 창 감지는 S3 가 v3 meta/rev 로)
                if (!_forceOverwrite && !(typeof S3 !== 'undefined' && S3.primary)) {
                    let serverRev;
                    try {
                        const r = await fetch(revPathOf(firebasePath), { cache: 'no-store' });
                        if (r.ok) serverRev = await r.json();
                    } catch (e) { serverRev = undefined; }
                    if (serverRev && serverRev !== _knownRev) {
                        console.warn('[저장 보류] 서버 번호', serverRev, '≠ 이 창', _knownRev);
                        showSaveConflict();
                        return;   // 미룬 것(_savePending)은 그대로 둔다 — '덮어쓰기' 를 고르면 그걸 올린다
                    }
                }
                _savePending = null;
                _sendingRev = rev;
                try {
                    const res = await fetch(firebasePath, {
                        method: 'PUT',
                        headers: { 'Content-Type': 'application/json' },
                        body: json
                    });
                    if (res.ok) {
                        _knownRev = rev || _knownRev;
                        _sendingRev = null;
                        updateSyncBadge(true);
                        return;
                    }
                } catch (e) {
                    console.warn("Firebase 저장 실패, 다른 저장소로 대체", e);
                }
                _sendingRev = null;
            }
            _savePending = null;

            // 2순위: Claude 아티팩트 저장소 (Claude 안에서만 동기화)
            if (hasServerStorage()) {
                try {
                    await window.storage.set('nyanya-vocab-data', json, false);
                    updateSyncBadge('claude-only');
                    return;
                } catch (e) {
                    console.warn("Claude 저장소도 실패, 이 기기에만 저장됨", e);
                }
            }

            updateSyncBadge(false);
        }

        // 나가는 순간(탭 닫기·홈으로 가기)에는 미룬 저장을 즉시 올린다
        window.addEventListener('pagehide', () => { try { flushSaveToStorage(); } catch (e) {} });
        document.addEventListener('visibilitychange', () => {
            if (document.visibilityState === 'hidden') { try { flushSaveToStorage(); } catch (e) {} }
        });

        async function loadFromStorage() {
            let payload = null;
            let firebaseReachable = false;

            // 1순위: Firebase에서 불러오기 — 비밀번호를 설정해야 사용 가능
            const firebasePath = getFirebaseDataPath();
            //   [냐냐 결정] 새 저장소부터 (위 V3_PRIMARY). 매일 한 번은 백업도 같이 받아 견준다 — 이 창이 백업을 덮기 전에.
            let v3Loaded = false, v3Tree = null;
            if (firebasePath && V3_PRIMARY && typeof S3 !== 'undefined' && getV3DataUrl()) {
                try {
                    const res = await takeEarlyDataFetch(getV3DataUrl());
                    if (res.ok) {
                        const tree = await res.json();
                        if (tree && tree.meta && tree.meta.seededAt) {
                            firebaseReachable = true;
                            v3Loaded = true;
                            payload = S3.treeToPayload(tree);
                            S3.primary = true;
                            S3.knownRev = tree.meta.rev || null;
                            //   [냐냐 요청] 매일 견주기용 백업(2MB)은 화면이 다 뜬 뒤에 받는다 (2026-10-22) — 예전엔 같이 받아서 하루 첫 로딩이 길었다.
                            //   대신 그때까지 이 창의 백업 저장을 붙잡아 둔다(_backupHold) — 먼저 올라가면 견줄 옛 백업이 덮인다.
                            if (v3BackupCheckDue()) { v3Tree = tree; _backupHold = true; }
                        }
                    }
                } catch (e) {
                    console.warn("[v3] 새 저장소를 못 읽음 — 통째 저장으로", e);
                }
            }
            if (firebasePath && !v3Loaded) {
                try {
                    const res = await takeEarlyDataFetch(firebasePath);   // 미리 받기 시작한 것이 있으면 그걸 쓴다
                    if (res.ok) {
                        firebaseReachable = true;
                        const data = await res.json();
                        if (data) { payload = data; _knownRev = data.savedRev || null; }   // 저장할 때 견줄 번호
                    }
                } catch (e) {
                    console.warn("Firebase 연결 실패, 다른 저장소 확인", e);
                }
            }

            if (firebasePath && firebaseReachable) {
                updateSyncBadge(true);
            } else if (!firebasePath) {
                // 비밀번호가 없는 건지, 주소가 없는 건지 구분해서 알려준다
                updateSyncBadge(getSyncPassword() ? 'no-url' : 'no-password');
            } else if (hasServerStorage()) {
                // 2순위: Claude 아티팩트 저장소
                try {
                    const result = await window.storage.get('nyanya-vocab-data', false);
                    if (result && result.value) payload = JSON.parse(result.value);
                    updateSyncBadge('claude-only');
                } catch (e) {
                    updateSyncBadge('sync-error');
                }
            } else {
                // 비밀번호는 있는데 서버에 못 닿은 경우 — 주소 오타일 수 있으니 눈에 띄게 알린다.
                updateSyncBadge(firebasePath ? 'sync-error' : false);
            }

            if (!payload) {
                // 3순위: 이 기기 로컬 백업 (통합 키)
                try {
                    const localV2 = localStorage.getItem('nyanya_data_v2');
                    if (localV2) payload = JSON.parse(localV2);
                } catch (e) {}
            }

            if (!payload) {
                // 4순위: 예전 버전(분리된 키)에 저장된 데이터가 있으면 마이그레이션
                const oldVocab = localStorage.getItem('nyanya_vocabulary');
                if (oldVocab) {
                    try {
                        payload = {
                            vocabulary: JSON.parse(oldVocab),
                            nyanyaDiary: JSON.parse(localStorage.getItem('nyanya_diary') || '{}')
                        };
                    } catch (e) {}
                }
            }

            applyDataPayload(payload);

            // 동기화를 켜뒀는데 서버에 못 닿았다면 저장하지 않는다.
            //   여기서 저장하면, 주소나 비밀번호를 잘못 입력했을 때 (그리고 그 기기에 로컬 백업이
            //   없으면) 기본 단어장이 엉뚱한 경로에 써진다. 원래 경로는 그대로 남지만 놀라게 된다.
            //   지금 상태는 어차피 로컬 백업에서 온 것이라 건너뛰어도 잃는 게 없다.
            if (firebasePath && !firebaseReachable) {
                console.warn('[동기화] 서버에 못 닿아 자동 저장을 건너뜁니다. 주소·비밀번호를 확인해 주세요.');
                return;
            }

            // 첫 실행(Firebase가 비어있던 경우)이거나 로컬/예전 데이터로 복구한 경우,
            // 지금 상태를 다시 저장해서 다음부터는 모든 기기가 동기화되도록 함
            saveToStorage();
            //   [냐냐 결정] 새 저장 자리(v3) — 켜진 뒤 정리들이 끝나고 처음 채우기 또는 크로스체크 (js/store3.js)
            if (firebaseReachable && typeof S3 !== 'undefined') setTimeout(() => { S3.afterBoot(); }, 8000);
            if (v3Tree) setTimeout(async () => {
                try {
                    const r = await fetch(firebasePath, { cache: 'no-store' });
                    const old = r.ok ? await r.json() : null;
                    if (old) {
                        try { localStorage.setItem(V3_CHECK_DAY_KEY, getLocalDateString()); } catch (e) {}
                        S3.backupCheck(old, v3Tree);
                    }
                } catch (e) { console.warn('[v3] 백업 견주기용 받기 실패', e); }
                finally { _backupHold = false; v3Tree = null; flushSaveToStorage(); }
            }, 3000);
        }

        // payload 를 현재 상태로 펼친다. payload 가 없으면 초기 상태로 되돌린다.
        //   불러오기(loadFromStorage)와 백업 가져오기(importBackupData)가 같은 경로를 쓰게 해서,
        //   필드가 하나 늘었을 때 한쪽만 빠지는 일이 없게 한다.
        function applyDataPayload(payload) {
            if (payload) {
                vocabulary = payload.vocabulary || [...DEFAULT_VOCABULARY];
                nyanyaDiary = payload.nyanyaDiary || {};
                learnerProfile = payload.learnerProfile || { totalAnswered: 0, totalCorrect: 0, wrongByPos: {}, wrongByGrammarType: {} };
                if (!learnerProfile.wrongByGrammarType) learnerProfile.wrongByGrammarType = {}; // 예전 데이터 마이그레이션
                aiNotes = Array.isArray(payload.aiNotes) ? payload.aiNotes : [];   // [냐냐 요청] 첨삭 노트
                if (typeof writeSession !== 'undefined') writeSession = writeSessionSafeKeys(payload.writeSession) || null;   // [냐냐 요청] 쓰기 복습 이어하기
                idiomReview = payload.idiomReview || {};                            // [냐냐 요청] 관용구 망각곡선
                idiomScores = payload.idiomScores || {};                             // [냐냐 요청] 관용구 점수
                deleResult = payload.deleResult || null;                            // [냐냐 요청] DELE 가늠
                studyReports = payload.studyReports || {};                          // [냐냐 요청] 학습 정리
                grammarDeleLevels = payload.grammarDeleLevels || {};                 // [냐냐 요청] 문법 노트별 DELE 레벨
                customQuestions = payload.customQuestions || [];
                selectedQuestionTopics = payload.selectedQuestionTopics || [];
                customGrammarTables = payload.customGrammarTables || [];
                pinnedGrammar = payload.pinnedGrammar || {};
                hiddenDefaultGrammar = payload.hiddenDefaultGrammar || [];
                masteredGrammar = payload.masteredGrammar || {};
                grammarScores = payload.grammarScores || {};             // [냐냐 요청] 문법표 점수
                grammarTransUsed = payload.grammarTransUsed || {};       // [냐냐 요청] 번역에서 써본 문법
                grammarDayGain = payload.grammarDayGain || {};            // [냐냐 요청] 문법 점수 하루 상한 장부
                grammarReview = payload.grammarReview || {};             // [냐냐 요청] 문법 망각곡선
                hiddenQuestionTopics = payload.hiddenQuestionTopics || [];
                grammarCellHighlights = payload.grammarCellHighlights || {};
                grammarCellMarks = payload.grammarCellMarks || {};
                grammarCellWords = payload.grammarCellWords || {};       // [냐냐 요청] 표 칸 ↔ 단어장 연결
                //   [냐냐 요청] 오늘의 복습 한 번에 몇 개씩 (없으면 지금 값 그대로 — 기본 100)
                if (typeof todayReviewPick !== 'undefined' && payload.todayReviewPick && typeof payload.todayReviewPick === 'object') {
                    todayReviewPick = { words: payload.todayReviewPick.words !== false, idioms: payload.todayReviewPick.idioms !== false };
                }
                if (typeof setTodayReviewBatch === 'function' && Number.isFinite(Number(payload.todayReviewBatch))) {
                    setTodayReviewBatch(payload.todayReviewBatch, { silent: true });
                }
                //   [냐냐 요청] 쓰기 복습 동사 시제 (없으면 null 로 둔다 — ensureWriteTenses 가 정한다)
                if (typeof writeTenses !== 'undefined') {
                    writeTenses = Array.isArray(payload.writeTenses)
                        ? payload.writeTenses.filter(x => typeof x === 'string') : null;
                }
                if (typeof writeExams !== 'undefined') {
                    writeExams = (payload.writeExams && typeof payload.writeExams === 'object') ? payload.writeExams : {};
                }
                //   [냐냐 요청] 관용구 미션 뽑는 범위 (없으면 null — '안 풀어본 것' 이 기본)
                if (typeof idiomMissionScope !== 'undefined') {
                    idiomMissionScope = Array.isArray(payload.idiomMissionScope)
                        ? payload.idiomMissionScope.filter(x => typeof x === 'string') : null;
                    if (typeof idiomMissionDueFirst !== 'undefined') {
                        idiomMissionDueFirst = (typeof payload.idiomMissionDueFirst === 'boolean') ? payload.idiomMissionDueFirst : null;
                    }
                    if (typeof syncIdiomScopeBadge === 'function') syncIdiomScopeBadge();
                }
                // [냐냐 PATCH] 저장된 주제(아이콘) 목록 복원 — 없으면 기본값 유지
                if (Array.isArray(payload.grammarTopics) && payload.grammarTopics.length) {
                    GRAMMAR_ICONS = payload.grammarTopics
                        .filter(t => t && (t.icon || '').trim())
                        .map(t => ({ icon: String(t.icon).trim(), label: (t.label ? String(t.label).trim() : String(t.icon).trim()) }));
                    if (GRAMMAR_ICONS.length === 0) GRAMMAR_ICONS = DEFAULT_GRAMMAR_ICONS.map(x => ({ ...x }));
                }
                eggState = Object.assign(defaultEggState(), payload.eggState || {});
                if (!Array.isArray(eggState.collection)) eggState.collection = [];
                // [냐냐 요청] 미니게임 역대기록 — 예전엔 이 기기 localStorage 에만 있어서
                //   폰과 PC 기록이 서로 안 보이고 '없어졌다 생겼다' 했다. 이제 같이 동기화한다.
                if (typeof mergeGameHighScores === 'function') mergeGameHighScores(payload.gameHighScores);
                //   [냐냐 요청] 문법 보기 설정은 여기서 바로 안 씌운다 — loadGrammarFilterPrefs 가
                //   나중에 돌면서 이 기기 값으로 덮어버린다. 세워뒀다가 그쪽 끝에서 씌운다.
                _syncedGrammarPrefs = (payload.grammarPrefs && typeof payload.grammarPrefs === 'object')
                    ? payload.grammarPrefs : null;
            } else {
                vocabulary = [...DEFAULT_VOCABULARY];
                nyanyaDiary = {};
                learnerProfile = { totalAnswered: 0, totalCorrect: 0, wrongByPos: {}, wrongByGrammarType: {} };
                aiNotes = [];
                idiomReview = {};
                idiomScores = {};
                deleResult = null;
                studyReports = {};
                grammarDeleLevels = {};
                customQuestions = [];
                selectedQuestionTopics = [];
                customGrammarTables = [];
                pinnedGrammar = {};
                hiddenDefaultGrammar = [];
                masteredGrammar = {};
                grammarScores = {};
                grammarTransUsed = {};
                grammarReview = {};
                hiddenQuestionTopics = [];
                grammarCellHighlights = {};
                grammarCellMarks = {};
                grammarCellWords = {};
                eggState = defaultEggState();
            }

            // [냐냐 PATCH-0배치] 통합 점수(score)로 1회 마이그레이션 (기존 약점/마스터 점수 합산)
            //   백업 가져오기로 예전 형식이 들어와도 여기서 같이 걸리게 안쪽에 둔다.
            if (typeof migrateWordScores === 'function') migrateWordScores();
            // [냐냐 요청] 곡선에 들어온 날을 옛 기록에도 한 번 채운다 (2026-09-14).
            //   이미 곡선 안에 있던 것은 진짜 진입일을 알 길이 없어서 '마지막으로 틀린 날' 로 채운다.
            //   실제보다 짧거나 같은 값이라 '적어도 이만큼' 이 된다. 오늘 이후로는 정확하게 자란다.
            if (typeof migrateCurveEnteredDates === 'function' && migrateCurveEnteredDates()
                && typeof saveToStorage === 'function') saveToStorage();
            // [냐냐 요청] 관용구마다 고유 id — 표현 글자를 고쳐도 망각곡선이 따라오게.
            //   ⚠️ 붙였으면 바로 저장한다. 저장을 안 하면 다음에 열 때 다른 id 가 새로 붙어서,
            //      그 사이에 쌓인 곡선 기록이 짝을 잃는다.
            if (typeof migrateIdiomIds === 'function' && migrateIdiomIds()
                && typeof saveToStorage === 'function') saveToStorage();
        }

        // [냐냐 요청] 설정 드롭다운 안의 '동기화' 행을 갱신.
        //   ⚠️ 예전엔 className을 통째로 덮어써서 메뉴에 넣으면 레이아웃이 깨졌음.
        //   이제 내용(innerHTML)만 바꾸고 스타일은 HTML에 맡긴다.
        // ============================================================
        // [냐냐 요청] 동기화가 꺼져 있으면 제목 밑에 한 줄로 알린다 (2026-09-15).
        //   설정 메뉴 안의 작은 배지는 열어봐야 보여서, 꺼진 줄 모르고 며칠을 쓰게 된다.
        //   그동안 그 기기에서 한 공부는 서버로 안 가고, 다른 기기에서 열면 감쪽같이 없다.
        //   ⚠️ 늘 펴진 채로 뜬다. 접는 건 이번 화면에서만이고 다음에 열면 다시 펴진다 —
        //      한 번 접었다고 영영 숨기면 알리는 뜻이 없어진다 (냐냐님 결정).
        // ============================================================
        let _syncWarnFolded = false;

        function toggleSyncWarningBar() {
            _syncWarnFolded = !_syncWarnFolded;
            renderSyncWarningBar();
        }

        let _syncWarnState = null;
        function renderSyncWarningBar() {
            const bar = document.getElementById('sync-warning-bar');
            if (!bar) return;
            const MSG = {
                'no-password': '동기화 비밀번호가 없어요 — 이 기기에서 한 공부가 다른 기기로 넘어가지 않습니다.',
                'no-url': '저장소 주소가 없어요 — 동기화가 꺼져 있어서 이 기기에서 한 공부가 다른 기기로 넘어가지 않습니다.',
                'sync-error': '서버에 못 닿았어요 — 지금 한 공부가 저장되지 않고 있습니다. 주소와 비밀번호를 확인해 주세요.',
                'claude-only': 'Claude 안에서만 동기화되고 있어요 — 폰이나 다른 기기에서는 안 보입니다.'
            };
            const msg = MSG[_syncWarnState];
            if (!msg) { bar.classList.add('hidden'); return; }
            bar.classList.remove('hidden');
            const txt = document.getElementById('sync-warning-text');
            const fix = document.getElementById('sync-warning-fix');
            const chev = document.getElementById('sync-warning-chevron');
            const btn = document.getElementById('sync-warning-toggle');
            if (txt) txt.innerText = _syncWarnFolded ? '동기화 꺼짐' : msg;
            if (fix) fix.classList.toggle('hidden', _syncWarnFolded);
            if (chev) chev.className = `fa-solid fa-chevron-${_syncWarnFolded ? 'down' : 'up'} text-[10px]`;
            if (btn) btn.title = _syncWarnFolded ? '펴기' : '접기';
        }

        function updateSyncBadge(state) {
            //   윗줄 경고도 같이 갱신한다 (연결됐으면 사라진다)
            _syncWarnState = (state === true) ? null : state;
            renderSyncWarningBar();
            const badge = document.getElementById('sync-status-badge');
            if (!badge) return;
            let dot = 'bg-slate-400', text = '이 기기에만 저장됨';
            if (state === true) { dot = 'bg-emerald-500'; text = '내 저장소로 동기화 중'; }
            else if (state === 'claude-only') { dot = 'bg-amber-500'; text = 'Claude 안에서만 동기화'; }
            else if (state === 'no-password') { dot = 'bg-violet-500'; text = '동기화 비밀번호 설정하기'; }
            // [냐냐 요청] 비밀번호는 있는데 주소가 없는 경우 — 주소를 코드에서 뺐으니 새로 생긴 상태
            else if (state === 'no-url') { dot = 'bg-violet-500'; text = '저장소 주소 넣기 (동기화 꺼짐)'; }
            else if (state === 'sync-error') { dot = 'bg-rose-500'; text = '동기화 실패 — 주소·비밀번호 확인'; }
            badge.innerHTML = `<span class="w-2 h-2 rounded-full ${dot} shrink-0"></span>`
                + `<span class="text-xs font-bold text-slate-700 flex-1">${text}</span>`
                + `<i class="fa-solid fa-chevron-right text-[10px] text-slate-300"></i>`;
            if (typeof updateSettingsAlertDot === 'function') updateSettingsAlertDot();
        }

        // 설정 버튼의 작은 점: 뭔가 설정이 필요하면 눈에 띄게
        function updateSettingsAlertDot() {
            const dot = document.getElementById('settings-alert-dot');
            if (!dot) return;
            const apiOk = (typeof hasGeminiApiKey === 'function') ? hasGeminiApiKey() : false;
            dot.className = 'w-1.5 h-1.5 rounded-full ' + (apiOk ? 'bg-emerald-500' : 'bg-amber-500');
        }

        // 설정 드롭다운 열기/닫기
        function toggleSettingsMenu(e) {
            if (e) e.stopPropagation();
            const menu = document.getElementById('settings-menu');
            if (!menu) return;
            menu.classList.toggle('hidden');
        }
        function closeSettingsMenu() {
            const menu = document.getElementById('settings-menu');
            if (menu) menu.classList.add('hidden');
        }
        // 바깥 아무 데나 누르면 닫힘
        document.addEventListener('click', (e) => {
            const menu = document.getElementById('settings-menu');
            const btn = document.getElementById('settings-menu-btn');
            if (!menu || menu.classList.contains('hidden')) return;
            if (menu.contains(e.target) || (btn && btn.contains(e.target))) return;
            menu.classList.add('hidden');
        });

        // 학습일지 로그 누적 기록 함수
        // [냐냐 PATCH-날짜버그수정] toISOString()은 UTC 기준이라 한국(UTC+9) 등에서는
        // 날짜가 하루 어긋날 수 있음(특히 자정~오전 9시, 그리고 차트의 날짜 범위 계산에서는
        // 항상 하루씩 밀림). 로컬(내 기기) 시간 기준으로 YYYY-MM-DD를 만드는 함수로 통일.
        // [냐냐 PATCH] 스페인어 여성 목소리 선택 + 공용 읽기 함수
        let _cachedEsVoice = null;
        function pickSpanishVoice() {
            if (_cachedEsVoice) return _cachedEsVoice;
            if (!('speechSynthesis' in window)) return null;
            const voices = window.speechSynthesis.getVoices() || [];
            const esVoices = voices.filter(v => (v.lang || '').toLowerCase().startsWith('es'));
            if (esVoices.length === 0) return null;
            // 여성 이름 힌트 (스페인어권 여성 음성들, 플랫폼별 다양)
            const femaleHints = ['mónica','monica','paulina','helena','laura','marisol','sabina','female','mujer','esperanza','lucia','lucía','conchita','penelope','penélope','elvira','sofia','sofía','ximena','dalia','estrella','camila','isabela','google español','eva','carmen'];
            // 남성 이름 힌트 (이건 피함)
            const maleHints = ['jorge','pablo','diego','carlos','male','hombre','juan','miguel','raul','raúl','enrique','javier','male'];
            const isFemale = (v) => femaleHints.some(h => (v.name || '').toLowerCase().includes(h));
            const isMale = (v) => maleHints.some(h => (v.name || '').toLowerCase().includes(h));
            // 1순위: 여성 이름 매칭 (중남미 es-419/es-MX 포함, 그다음 es-ES)
            let pick = esVoices.find(v => isFemale(v) && (v.lang||'').toLowerCase() === 'es-es')
                    || esVoices.find(v => isFemale(v));
            // 2순위: 남성으로 확인된 음성을 뺀 나머지 (여성일 확률 높음)
            if (!pick) pick = esVoices.find(v => !isMale(v) && (v.lang||'').toLowerCase() === 'es-es')
                            || esVoices.find(v => !isMale(v));
            // 3순위: 그래도 없으면 es-ES 또는 첫 음성
            if (!pick) pick = esVoices.find(v => (v.lang || '').toLowerCase() === 'es-es') || esVoices[0];
            // 음성 목록이 아직 안 불러와졌으면(0개) 캐시하지 않음 → 다음에 다시 시도
            if (esVoices.length === 0) return null;
            _cachedEsVoice = pick;
            return pick;
        }
        // 음성 목록은 비동기로 로드되므로 로드되면 캐시 초기화
        if ('speechSynthesis' in window) {
            window.speechSynthesis.onvoiceschanged = () => { _cachedEsVoice = null; pickSpanishVoice(); };
            try { window.speechSynthesis.getVoices(); } catch (e) {} // 미리 목록 로드 요청
        }
        function speakSpanishVoice(text, rate) {
            // [냐냐 PATCH-0배치] 전역 음소거 시 발음도 나가지 않음
            if (typeof isMuted === 'function' && isMuted()) return;
            if (!('speechSynthesis' in window)) {
                showToast("이 브라우저는 음성 합성을 지원하지 않아요.", "error");
                return;
            }
            // ============================================================
            // [냐냐 요청] 한글은 읽지 않는다 (2026-09-21).
            //   관용구에는 자리표시자가 한글로 들어 있다 — "llevar [시간] + [현재분사]".
            //   스페인어 목소리로 그 한글까지 읽어버려서 쓰기 복습이 시끄러웠다.
            //   대괄호 뭉치와 한글을 떼고 읽는다. 뗀 뒤 남는 게 없으면 아예 안 읽는다.
            //   (규칙은 채점이 쓰는 것과 같은 것 — RE_PLACEHOLDER · RE_HANGUL)
            // ============================================================
            const sayable = String(text || '')
                .replace(typeof RE_PLACEHOLDER !== 'undefined' ? RE_PLACEHOLDER : /[\[\(][^\]\)]*[\]\)]/g, ' ')
                .replace(typeof RE_HANGUL !== 'undefined' ? RE_HANGUL : /[ㄱ-ㅎㅏ-ㅣ가-힣]/g, ' ')
                .replace(/\s+/g, ' ').trim();
            if (!sayable) return;
            window.speechSynthesis.cancel();
            const u = new SpeechSynthesisUtterance(sayable);
            u.lang = 'es-ES';
            u.rate = rate || 0.9;
            u.pitch = 1.15; // [냐냐 요청] 살짝 높은 톤 = 더 여성적인 음색
            let voice = pickSpanishVoice();
            // 음성 목록이 아직 로드 안 됐으면 한 번 깨워서 다시 시도
            if (!voice) { window.speechSynthesis.getVoices(); _cachedEsVoice = null; voice = pickSpanishVoice(); }
            if (voice) u.voice = voice;
            window.speechSynthesis.speak(u);
        }

        // ============================================================
        // [냐냐 요청] AI에게 바로 물어보기 — 왼쪽 아래에 붙는 대화 패널.
        //   · 배경을 가리지 않아서 퀴즈·복습을 하면서 그때그때 물어볼 수 있음
        //   · 대화가 이어짐(앞 내용을 기억) · 새로고침 버튼으로 비우기
        //   · 탭을 옮겨도 대화는 그대로. 페이지를 새로고침하면 사라짐
        // ============================================================
        let askAiBusy = false;
        let askAiMessages = []; // { role: 'user' | 'ai', text }

        function toggleAskAi() {
            const panel = document.getElementById('ask-ai-panel');
            if (!panel) return;
            if (panel.classList.contains('hidden')) openAskAi(); else closeAskAi();
        }

        // ============================================================
        // [냐냐 요청] AI 패널 — 투명도 슬라이더 + 우상단 드래그 리사이즈
        //   · 그림자는 제거됨 (뒤 화면이 잘 보이도록)
        //   · 크기·투명도는 localStorage에 저장돼서 다음에 열 때 그대로 유지
        //   · pointer 이벤트라 마우스·터치 둘 다 동작
        // ============================================================
        const ASK_AI_MIN_W = 280, ASK_AI_MAX_W = 720;
        const ASK_AI_MIN_H = 260, ASK_AI_MAX_H = 900;

        function setAskAiOpacity(val) {
            const panel = document.getElementById('ask-ai-panel');
            const label = document.getElementById('ask-ai-opacity-label');
            const v = Math.max(30, Math.min(100, parseInt(val, 10) || 100));
            if (panel) panel.style.opacity = (v / 100).toString();
            if (label) label.innerText = v + '%';
            try { localStorage.setItem('nyanya_askai_opacity', String(v)); } catch (e) {}
        }

        function restoreAskAiPrefs() {
            const panel = document.getElementById('ask-ai-panel');
            if (!panel) return;
            try {
                const w = parseInt(localStorage.getItem('nyanya_askai_w') || '', 10);
                const h = parseInt(localStorage.getItem('nyanya_askai_h') || '', 10);
                if (w) panel.style.width = Math.max(ASK_AI_MIN_W, Math.min(ASK_AI_MAX_W, w)) + 'px';
                if (h) panel.style.height = Math.max(ASK_AI_MIN_H, Math.min(ASK_AI_MAX_H, h)) + 'px';
                const op = parseInt(localStorage.getItem('nyanya_askai_opacity') || '100', 10) || 100;
                const slider = document.getElementById('ask-ai-opacity');
                if (slider) slider.value = op;
                setAskAiOpacity(op);
            } catch (e) {}
        }

        function initAskAiResize() {
            const handle = document.getElementById('ask-ai-resize-handle');
            const panel = document.getElementById('ask-ai-panel');
            if (!handle || !panel || handle.dataset.bound === '1') return;
            handle.dataset.bound = '1';

            let startX = 0, startY = 0, startW = 0, startH = 0;

            const onMove = (e) => {
                // 패널이 좌하단 고정이므로 → 오른쪽으로 끌면 넓어지고, 위로 끌면 높아짐
                const dw = e.clientX - startX;
                const dh = startY - e.clientY;
                const w = Math.max(ASK_AI_MIN_W, Math.min(ASK_AI_MAX_W, startW + dw));
                const h = Math.max(ASK_AI_MIN_H, Math.min(ASK_AI_MAX_H, startH + dh));
                panel.style.width = w + 'px';
                panel.style.height = h + 'px';
                e.preventDefault();
            };

            const onUp = () => {
                window.removeEventListener('pointermove', onMove);
                window.removeEventListener('pointerup', onUp);
                window.removeEventListener('pointercancel', onUp);
                document.body.style.userSelect = '';
                try {
                    localStorage.setItem('nyanya_askai_w', String(Math.round(panel.offsetWidth)));
                    localStorage.setItem('nyanya_askai_h', String(Math.round(panel.offsetHeight)));
                } catch (e) {}
            };

            handle.addEventListener('pointerdown', (e) => {
                startX = e.clientX;
                startY = e.clientY;
                startW = panel.offsetWidth;
                startH = panel.offsetHeight;
                document.body.style.userSelect = 'none';
                window.addEventListener('pointermove', onMove);
                window.addEventListener('pointerup', onUp);
                window.addEventListener('pointercancel', onUp);
                e.preventDefault();
            });
        }

        function openAskAi(preset) {
            const panel = document.getElementById('ask-ai-panel');
            if (!panel) return;
            closeQuickWord();   // 같은 자리에 뜨는 단어 찾기 패널은 닫는다
            panel.classList.remove('hidden');
            initAskAiResize();
            restoreAskAiPrefs();
            const icon = document.getElementById('ask-ai-fab-icon');
            if (icon) icon.className = 'fa-solid fa-xmark';
            renderAskAiThread();
            const input = document.getElementById('ask-ai-input');
            if (input && preset) input.value = preset;
            setTimeout(() => { if (input) input.focus(); }, 60);
        }

        function closeAskAi() {
            const panel = document.getElementById('ask-ai-panel');
            if (panel) panel.classList.add('hidden');
            const icon = document.getElementById('ask-ai-fab-icon');
            if (icon) icon.className = 'fa-solid fa-comment-dots';
        }

        function clearAskAi() {
            askAiMessages = [];
            renderAskAiThread();
            const input = document.getElementById('ask-ai-input');
            if (input) { input.value = ''; input.focus(); }
        }

        // ============================================================
        // [냐냐 요청] 어디서든 단어 찾기·등록 (왼쪽 아래 초록 돋보기)
        //   · 결과는 '단어 + 뜻' 만 작게. 자세히 보려면 눌러서 단어창으로
        //   · 등록된 단어 → 단어창 / 사전에만 있는 단어 → 등록창에 채워서 열기
        //   · AI 패널과 같은 자리에 뜨므로 둘 중 하나만 열린다
        // ============================================================
        let _quickWordResults = [];   // 화면에 그린 결과 (클릭 시 인덱스로 찾음 — 따옴표 escape 걱정 없음)

        function toggleQuickWord() {
            const panel = document.getElementById('quick-word-panel');
            if (!panel) return;
            if (panel.classList.contains('hidden')) openQuickWord(); else closeQuickWord();
        }

        function openQuickWord(preset) {
            const panel = document.getElementById('quick-word-panel');
            if (!panel) return;
            closeAskAi();
            panel.classList.remove('hidden');
            const icon = document.getElementById('quick-word-fab-icon');
            if (icon) icon.className = 'fa-solid fa-xmark';
            const input = document.getElementById('quick-word-input');
            if (input && preset !== undefined && preset !== null) input.value = String(preset);
            renderQuickWordResults();
            setTimeout(() => { if (input) { input.focus(); input.select(); } }, 60);
        }

        function closeQuickWord() {
            document.getElementById('quick-word-panel')?.classList.add('hidden');
            const icon = document.getElementById('quick-word-fab-icon');
            if (icon) icon.className = 'fa-solid fa-magnifying-glass';
        }

        function clearQuickWord() {
            const input = document.getElementById('quick-word-input');
            if (input) { input.value = ''; input.focus(); }
            renderQuickWordResults();
        }

        function quickWordKeydown(e) {
            if (e.key === 'Escape') { closeQuickWord(); return; }
            if (e.key !== 'Enter') return;
            e.preventDefault();
            // 결과가 있으면 맨 위 것을 열고, 없으면 등록창으로
            if (_quickWordResults.length > 0) pickQuickWord(0);
            else openQuickWordRegister();
        }

        // 내 단어장에서 찾는다. 스페인어·한글 뜻 둘 다 검색된다
        //   [냐냐 요청] 예전엔 하드코딩 사전 18개를 뒤에 붙였는데, 대부분 이미 등록한
        //   단어라 결과만 어지럽혀서 뺐다.
        function quickWordMatches(query) {
            const norm = (s) => (typeof stripAccents === 'function')
                ? stripAccents(String(s || '').toLowerCase())
                : String(s || '').toLowerCase();
            const q = norm(query);
            if (!q) return [];

            const out = [];
            (typeof vocabulary !== 'undefined' ? vocabulary : []).forEach(w => {
                if (norm(w.word).includes(q) || norm(w.meaning).includes(q)) {
                    out.push({ word: w.word, meaning: w.meaning, pos: w.pos, id: w.id });
                }
                // [냐냐 요청] 관용구도 같이 찾는다 (2026-09-07). 표현은 1100개가 넘는데
                //   여기서는 안 찾아져서, 등록해 둔 표현을 두고 '없다' 고 나왔다.
                //   누르면 그 표현이 달린 단어창이 열린다 (표현은 단어에 딸려 있다).
                const idioms = (typeof wordIdiomList === 'function') ? wordIdiomList(w) : [];
                idioms.forEach(it => {
                    if (!norm(it.idiom).includes(q) && !norm(it.idiomMeaning).includes(q)) return;
                    out.push({ word: it.idiom, meaning: it.idiomMeaning, pos: 'phrase', id: w.id, idiomOf: w.word });
                });
            });

            // 정확히 일치 → 입력으로 시작 → 그냥 포함
            const rank = (r) => { const s = norm(r.word); return s === q ? 0 : (s.startsWith(q) ? 1 : 2); };
            out.sort((a, b) => {
                const ra = rank(a), rb = rank(b);
                if (ra !== rb) return ra - rb;
                return norm(a.word).localeCompare(norm(b.word), 'es');
            });
            return out;
        }

        function renderQuickWordResults() {
            const box = document.getElementById('quick-word-results');
            if (!box) return;
            const raw = (document.getElementById('quick-word-input')?.value || '').trim();
            document.getElementById('quick-word-clear')?.classList.toggle('hidden', !raw);

            if (!raw) {
                _quickWordResults = [];
                box.innerHTML = `
                    <div class="h-full flex flex-col items-center justify-center text-center gap-1.5 px-4">
                        <div class="text-2xl">🔎</div>
                        <p class="text-[11px] font-bold text-slate-500">찾을 단어를 적어주세요</p>
                        <p class="text-[10px] text-slate-400">스페인어 · 한글 뜻 · 관용구 다 돼요</p>
                    </div>`;
                return;
            }

            _quickWordResults = quickWordMatches(raw).slice(0, 40);
            if (_quickWordResults.length === 0) {
                box.innerHTML = `
                    <div class="h-full flex flex-col items-center justify-center text-center gap-1.5 px-4">
                        <div class="text-2xl">🆕</div>
                        <p class="text-[11px] font-bold text-slate-500">"${escapeHtml(raw)}" 는 아직 없어요</p>
                        <p class="text-[10px] text-slate-400">아래 '등록창 열기' 를 누르면 채워서 열어드려요</p>
                    </div>`;
                return;
            }

            // 이제 결과는 전부 내 단어장에서 온다 (사전 항목이 없으므로 '사전' 배지도 없다)
            box.innerHTML = _quickWordResults.map((r, i) => {
                const posLabel = (typeof POS_LABELS !== 'undefined' && POS_LABELS[r.pos]) ? POS_LABELS[r.pos] : '';
                //   [냐냐 요청] 관용구는 '어느 단어에 달린 표현인지' 를 같이 보여준다
                const badge = r.idiomOf
                    ? `<span class="text-[9px] font-bold text-violet-600 bg-violet-50 rounded-md px-1.5 py-0.5 shrink-0" title="${escapeAttr(r.idiomOf)} 의 관용구">💬 ${escapeHtml(r.idiomOf)}</span>`
                    : `<span class="text-[9px] font-bold text-emerald-600 bg-emerald-50 rounded-md px-1.5 py-0.5 shrink-0">등록됨</span>`;
                return `
                    <div onclick="pickQuickWord(${i})" title="단어창 열기"
                        class="px-2.5 py-2 rounded-xl hover:bg-slate-50 cursor-pointer flex items-center gap-2 transition-colors">
                        <div class="min-w-0 flex-1">
                            <p class="text-xs font-bold text-slate-800 truncate">${escapeHtml(r.word)}${posLabel ? `<span class="ml-1 text-[9px] font-medium text-slate-400">${escapeHtml(posLabel)}</span>` : ''}</p>
                            <p class="text-[11px] text-slate-500 truncate">${escapeHtml(r.meaning || '뜻 없음')}</p>
                        </div>
                        ${badge}
                    </div>`;
            }).join('');
        }

        function pickQuickWord(i) {
            const r = _quickWordResults[i];
            if (!r) return;
            if (r.id !== null && r.id !== undefined) {
                closeQuickWord();
                if (typeof openWordModal === 'function') openWordModal(r.id);
                return;
            }
            openQuickWordRegister(r.word);
        }

        // 등록창 열기. 한글이면 뜻 칸, 스페인어면 단어 칸에 넣는다 (단어장 검색의 '등록하기' 와 같은 규칙)
        function openQuickWordRegister(presetWord) {
            const raw = (presetWord !== undefined && presetWord !== null)
                ? String(presetWord).trim()
                : (document.getElementById('quick-word-input')?.value || '').trim();
            closeQuickWord();
            if (typeof openWordModal !== 'function') return;
            openWordModal();
            if (!raw) return;
            const isKorean = /[가-힣ㄱ-ㅎㅏ-ㅣ]/.test(raw);
            const target = document.getElementById(isKorean ? 'input-meaning' : 'input-word');
            if (!target) return;
            target.value = raw;
            if (!isKorean && typeof handleWordInput === 'function') handleWordInput(raw);
            target.focus();
            //   [냐냐 요청] 찾다가 없어서 등록창이 열린 것이니, AI 추천까지 바로 돌린다 (2026-09-15).
            //   창이 그려질 틈을 조금 준 뒤에 부른다.
            if (typeof triggerAiAutofill === 'function') setTimeout(() => triggerAiAutofill(), 220);
        }

        function renderAskAiThread() {
            const thread = document.getElementById('ask-ai-thread');
            if (!thread) return;
            if (!askAiMessages.length) {
                thread.innerHTML = `
                    <div class="h-full flex flex-col items-center justify-center text-center px-4 gap-1.5">
                        <div class="text-3xl">💬</div>
                        <p class="text-xs font-bold text-slate-500">풀다가 막히면 물어보세요</p>
                        <p class="text-[11px] font-semibold text-slate-400 leading-relaxed">단어 차이, 문법, 어순 무엇이든<br>대화는 이어서 물어볼 수 있어요</p>
                    </div>`;
                return;
            }
            thread.innerHTML = askAiMessages.map(m => {
                if (m.role === 'user') {
                    return `<div class="flex justify-end"><div class="bg-violet-600 text-white rounded-2xl rounded-br-md px-3 py-2 max-w-[85%] text-xs font-semibold whitespace-pre-wrap break-words">${escapeHtml(m.text)}</div></div>`;
                }
                if (m.role === 'pending') {
                    //   흘려 받는 중이면 받은 만큼 보여준다
                    if (m.text) return `<div class="flex justify-start"><div class="bg-slate-100 text-slate-800 rounded-2xl rounded-bl-md px-3 py-2 max-w-[90%] text-xs font-semibold leading-relaxed whitespace-pre-wrap break-words">${escapeHtml(m.text)}<span class="inline-block w-1.5 h-3 ml-0.5 bg-slate-400 align-middle animate-pulse"></span></div></div>`;
                    return `<div class="flex justify-start"><div class="bg-slate-100 text-slate-400 rounded-2xl rounded-bl-md px-3 py-2 text-xs font-bold">생각하는 중...</div></div>`;
                }
                const cls = m.error ? 'bg-red-50 text-red-600 border border-red-100' : 'bg-slate-100 text-slate-800';
                return `<div class="flex justify-start"><div class="${cls} rounded-2xl rounded-bl-md px-3 py-2 max-w-[90%] text-xs font-semibold leading-relaxed whitespace-pre-wrap break-words">${escapeHtml(m.text)}</div></div>`;
            }).join('');
            thread.scrollTop = thread.scrollHeight;
        }

        // ============================================================
        // [냐냐 요청] 글 쓰는 칸: Alt+엔터도 줄바꿈 · 쓴 만큼 칸이 늘어난다 (2026-11-03).
        //   data-autogrow 를 단 textarea 에만 건다 (첨삭 다섯 칸 + AI 질문). 값은 늘어날 수 있는 최대 높이 (비우면 50vh).
        //   ① Alt+엔터: 칸마다 달린 onkeydown 은 'Shift 가 아니면 제출' 이라 그대로면 제출된다 —
        //      문서 쪽 capture 단계에서 먼저 받아 줄을 넣고 거기서 멈춘다.
        //   ② 높이: 칠 때마다 내용에 맞추고, 제출 뒤 코드가 값을 비우면(input 이벤트가 안 난다) 그때도 맞추게
        //      처음 칸에 들어올 때 그 칸의 value 쓰기를 감싼다.
        // ============================================================
        function autogrowFit(el) {
            el.style.height = 'auto';
            const border = el.offsetHeight - el.clientHeight;
            el.style.height = (el.scrollHeight + border) + 'px';
            el.style.overflowY = (el.scrollHeight + border > el.offsetHeight + 1) ? 'auto' : 'hidden';
        }
        function autogrowInstall(el) {
            if (el._autogrow) return;
            el._autogrow = true;
            el.style.maxHeight = el.dataset.autogrow || '50vh';
            const desc = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value');
            Object.defineProperty(el, 'value', {
                configurable: true,
                get() { return desc.get.call(this); },
                set(v) { desc.set.call(this, v); autogrowFit(this); }
            });
        }
        document.addEventListener('focusin', (e) => {
            const el = e.target;
            if (el && el.matches && el.matches('textarea[data-autogrow]')) { autogrowInstall(el); autogrowFit(el); }
        });
        document.addEventListener('input', (e) => {
            const el = e.target;
            if (el && el.matches && el.matches('textarea[data-autogrow]')) { autogrowInstall(el); autogrowFit(el); }
        });
        document.addEventListener('keydown', (e) => {
            const el = e.target;
            if (e.key !== 'Enter' || !e.altKey || !el || !el.matches || !el.matches('textarea[data-autogrow]')) return;
            e.preventDefault();
            e.stopPropagation();
            el.setRangeText('\n', el.selectionStart, el.selectionEnd, 'end');
            autogrowFit(el);
            el.dispatchEvent(new Event('input', { bubbles: true }));
        }, true);

        function askAiKeydown(e) {
            // 엔터로 전송 (줄바꿈은 Shift+Enter · Alt+Enter)
            if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                submitAskAi();
            }
        }

        async function submitAskAi() {
            if (askAiBusy) return;
            const input = document.getElementById('ask-ai-input');
            if (!input) return;
            const q = input.value.trim();
            if (!q) { showToast("궁금한 걸 적어주세요!", "error"); return; }

            askAiBusy = true;
            input.value = '';
            askAiMessages.push({ role: 'user', text: q });
            askAiMessages.push({ role: 'pending' });
            renderAskAiThread();
            const btn = document.getElementById('ask-ai-send-btn');
            if (btn) btn.disabled = true;

            try {
                const sys = "너는 한국인 스페인어 학습자를 돕는 친절한 선생님이야. "
                    + "반드시 한국어로, 짧고 명확하게 답해. 예시가 필요하면 스페인어 문장 1~2개만 들어. "
                    + "군더더기 인사말 없이 바로 핵심부터. 마크다운 기호(**, ##)는 쓰지 마. "
                    + "앞선 대화가 있으면 그 맥락을 이어서 답해.";
                // 최근 대화 몇 개를 같이 보내서 맥락이 이어지게 함
                const history = askAiMessages
                    .filter(m => m.role === 'user' || (m.role === 'ai' && !m.error))
                    .slice(-9, -1)
                    .map(m => (m.role === 'user' ? '학생: ' : '선생님: ') + m.text)
                    .join('\n');
                const prompt = history ? `${history}\n학생: ${q}` : q;
                //   [냐냐 지적] 느리다 → 흘려 받아서 만들어지는 대로 보여준다 (2026-10-22). 흘려 받기가 안 되면 예전처럼 한 번에.
                let answer = '';
                const pend = askAiMessages.find(m => m.role === 'pending');
                try {
                    answer = await streamGeminiWithBackup(prompt, sys, (t) => {
                        if (pend) { pend.text = t; renderAskAiThread(); }
                    });
                } catch (se) {
                    if (String(se && se.message || '').includes('NO_API_KEY') || se.status === 401 || se.status === 403 || se.status === 429 || se.status >= 500 || se.timedOut) throw se;
                    console.warn('AI 질문하기: 흘려 받기 실패 → 한 번에 받기', se);
                    answer = await callGeminiWithBackup(prompt, sys, null, BACKUP_CHAT);
                }
                askAiMessages = askAiMessages.filter(m => m.role !== 'pending');
                askAiMessages.push({ role: 'ai', text: (answer || '').toString().trim() || '답을 받지 못했어요.' });
            } catch (e) {
                console.error(e);
                askAiMessages = askAiMessages.filter(m => m.role !== 'pending');
                askAiMessages.push({
                    role: 'ai', error: true,
                    text: (typeof describeGeminiError === 'function' ? describeGeminiError(e) : 'AI 응답을 받지 못했어요. 설정에서 API 키를 확인해 주세요.')
                });
            } finally {
                askAiBusy = false;
                if (btn) btn.disabled = false;
                renderAskAiThread();
                const el = document.getElementById('ask-ai-input');
                if (el) el.focus();
            }
        }

        function getLocalDateString(date = new Date()) {
            const y = date.getFullYear();
            const m = String(date.getMonth() + 1).padStart(2, '0');
            const d = String(date.getDate()).padStart(2, '0');
            return `${y}-${m}-${d}`;
        }

        // [냐냐 요청] 제대로 섞기 (Fisher-Yates).
        //   예전에 쓰던 sort(() => Math.random() - 0.5)는 고르게 안 섞여서
        //   앞쪽 항목이 계속 앞에 남는 편향이 있었음. 이 함수는 모든 순서가 같은 확률.
        //   배열을 직접 섞고 그대로 돌려주므로 기존 .sort(...) 자리에 그대로 대체 가능.
        function shuffleArray(arr) {
            for (let i = arr.length - 1; i > 0; i--) {
                const j = Math.floor(Math.random() * (i + 1));
                const tmp = arr[i]; arr[i] = arr[j]; arr[j] = tmp;
            }
            return arr;
        }

        // [냐냐 PATCH-수준맞춤] 누적된 작은 통계만으로 AI 프롬프트에 넣을 짧은 요약 문장 생성.
        // 전체 기록을 보내지 않고 이 요약 텍스트(보통 100토큰 이내)만 매번 같이 보냄.
        function buildLearnerProfileSummary() {
            const { totalAnswered, totalCorrect, wrongByPos, wrongByGrammarType } = learnerProfile;
            if (totalAnswered < 5) {
                return "학습 데이터가 아직 적어서 평균적인 초급자 기준으로 설명해 주세요.";
            }
            //   [냐냐 요청] 최근 15일만 본다. 그 안에 푼 게 적으면(5문제 미만) 누적으로 물러선다.
            const rec = recentAccuracy();
            const useRecent = rec.total >= 5;
            const accuracy = useRecent ? rec.pct : Math.round((totalCorrect / totalAnswered) * 100);
            let level = "초급";
            if (accuracy >= 85 && vocabulary.length >= 50) level = "중상급";
            else if (accuracy >= 70) level = "중급";

            const posNameKo = { noun: '명사', verb: '동사', adjective: '형용사', adverb: '부사', preposition: '전치사', conjunction: '접속사', pronoun: '대명사', phrase: '구문' };
            const weakPos = Object.entries(wrongByPos).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([pos]) => posNameKo[pos] || pos);
            const weakGrammar = Object.entries(wrongByGrammarType || {}).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([t]) => t);

            let summary = `학습자 수준: ${level} (정답률 ${accuracy}%, 총 ${totalAnswered}문제 풀이, 등록 단어 ${vocabulary.length}개).`;
            if (weakPos.length > 0) {
                summary += ` 자주 틀리는 품사: ${weakPos.join(', ')}.`;
            }
            if (weakGrammar.length > 0) {
                summary += ` 자유 작문에서 자주 틀리는 문법 유형: ${weakGrammar.join(', ')}.`;
            }
            summary += ` 이 수준에 맞게 문장 난이도와 설명의 깊이를 조절해 주세요 (초급이면 더 짧고 쉬운 표현, 중상급이면 더 자연스럽고 다양한 표현 사용). 자주 틀리는 문법 유형이 있다면 가능하면 그 부분을 다시 짚어주거나 비슷한 연습이 되도록 신경써 주세요.`;
            return summary;
        }

        function touchDiarySnapshot() {
            const today = getLocalDateString();
            s3('diary', today);   // 오늘 일지를 고치는 곳은 거의 다 여길 지난다 (logAction · 퀴즈 · 졸업 · 첨삭 문장 수)
            if (!nyanyaDiary[today]) {
                nyanyaDiary[today] = { registeredTotal: 0, masteredTotal: 0, quizTotal: 0, quizCorrect: 0, writeTotal: 0, writeCorrect: 0, aiSessions: 0, newWordsCount: 0, newMasteredCount: 0, reviewCount: 0, gameCount: 0, newGrammarCount: 0, newGrammarMasteredCount: 0 };
            }
            // 마이그레이션: 예전 데이터 구조(punches/quizzes/masters)가 남아있어도 안전하게 새 필드로 보강
            const d = nyanyaDiary[today];
            if (d.registeredTotal === undefined) d.registeredTotal = 0;
            if (d.masteredTotal === undefined) d.masteredTotal = 0;
            if (d.quizTotal === undefined) d.quizTotal = d.quizzes || 0;
            if (d.quizCorrect === undefined) d.quizCorrect = 0;
            // [냐냐 요청] 쓰기 복습 1바퀴 정오답 (2026-09-08). 이 날부터 쌓인다 —
            //   지난 날은 정오답이 어디에도 안 남아 있어서 채울 수가 없다.
            if (d.writeTotal === undefined) d.writeTotal = 0;
            if (d.writeCorrect === undefined) d.writeCorrect = 0;
            if (d.aiSessions === undefined) d.aiSessions = 0;
            if (d.newWordsCount === undefined) d.newWordsCount = 0;
            if (d.newMasteredCount === undefined) d.newMasteredCount = 0;
            if (d.newPerfectCount === undefined) d.newPerfectCount = 0; // [냐냐 PATCH-0배치]

            //   [냐냐 지적] 사이트가 버벅인다 (2026-10-26) — 아래 총계(단어 1,600 · 관용구 1,300 등급 세기)가 한 번에 30ms 쯤인데
            //   쓰기 복습 한 문제에 두세 번씩 돌았다. 총계는 0.15초 모았다가 한 번만 센다 (scheduleDiaryWork).
            _diaryTotalsDirty = true;
            scheduleDiaryWork();
        }
        function diarySnapshotTotals() {
            const d = nyanyaDiary[getLocalDateString()];
            if (!d) return;
            s3('diary');
            d.registeredTotal = vocabulary.length;
            d.masteredTotal = vocabulary.filter(w => w.mastered).length;
            // [냐냐 PATCH-0배치] 등급별 총계 스냅샷 (단어장 성장 그래프의 비율용) — 오늘부터 쌓임
            d.perfectTotal = vocabulary.filter(w => typeof getWordGrade === 'function' && getWordGrade(w) === 'perfect').length;
            d.weakTotal = vocabulary.filter(w => typeof getWordGrade === 'function' && getWordGrade(w) === 'weak').length;
            d.criticalTotal = vocabulary.filter(w => typeof getWordGrade === 'function' && getWordGrade(w) === 'critical').length;

            // [냐냐 요청] 관용구도 같은 방식으로 스냅샷 — 관용구 성장 그래프의 비율용 (2026-09-15)
            if (typeof wordIdiomList === 'function' && typeof getIdiomGrade === 'function') {
                let iTot = 0, iMas = 0, iWeak = 0;
                vocabulary.forEach(w => wordIdiomList(w).forEach(it => {
                    if (!it || !it.idiom) return;
                    iTot++;
                    const g = getIdiomGrade(w.id, it.iid || it.idiom);
                    if (g === 'mastered' || g === 'perfect') iMas++;
                    else if (g === 'weak' || g === 'critical') iWeak++;
                }));
                d.idiomTotal = iTot;
                d.idiomMasteredTotal = iMas;
                d.idiomWeakTotal = iWeak;
            }

            // [냐냐 요청] 문법표도 같은 방식으로 스냅샷 — 문법표 성장 그래프의 비율용
            if (typeof getAllGrammarTables === 'function' && typeof getGrammarGrade === 'function') {
                const gt = getAllGrammarTables();
                d.grammarTotal = gt.length;
                d.grammarMasteredTotal = gt.filter(t => ['mastered', 'perfect'].includes(getGrammarGrade(t.id))).length;
                d.grammarWeakTotal = gt.filter(t => ['weak', 'critical'].includes(getGrammarGrade(t.id))).length;
            }
        }

        // ============================================================
        // [냐냐 PATCH] 연속 학습일(streak) 계산 — nyanyaDiary(날짜별 기록) 기반
        // ============================================================
        // [냐냐 요청] 2026-10-09 부터 연속은 '오늘 복습을 다 한 날'만 센다.
        //   그 전 날들은 옛 기준(뭐든 하나 하면 인정) 그대로 — 지난 기록을 다시 매기지 않는다.
        const STREAK_REVIEW_RULE_FROM = '2026-10-09';

        // 단어·관용구·문법 '오늘 복습' 줄에 남은 게 하나도 없나.
        //   하루 안에서는 줄이 줄기만 한다(오늘 틀린 건 내일 차례) — 늘어나는 건 ↺ 로 복습을 무를 때뿐.
        //   남은 개수를 낸다 (못 재면 null)
        function todayReviewLeft() {
            const by = todayReviewLeftBy();
            return by ? by[0] + by[1] + by[2] : null;
        }
        //   [단어, 관용구, 문법] 따로 — 달력 상세의 복습 칸을 셋으로 나눠 보여준다 (2026-10-15)
        function todayReviewLeftBy() {
            if (typeof getReviewDueWords !== 'function') return null;
            return [getReviewDueWords().length,
                    typeof getIdiomDueList === 'function' ? getIdiomDueList().length : 0,
                    typeof getGrammarDueList === 'function' ? getGrammarDueList().length : 0];
        }
        function isTodayReviewClear() { return todayReviewLeft() === 0; }

        // 지난날의 복습 줄은 나중에 다시 잴 수 없으므로 저장할 때마다 그날 일지에 적어 둔다 (reviewDone · reviewLeft).
        //   매번 다시 재서 덮어쓴다 — ↺ 로 복습을 물러 줄이 다시 생기면 표시도 같이 꺼진다.
        //   일지가 없는 날(앱만 켠 날)은 기록을 새로 만들지 않는다.
        function stampTodayReviewDone() {
            try {
                const d = nyanyaDiary && nyanyaDiary[getLocalDateString()];
                if (!d) return;
                const by = todayReviewLeftBy();
                if (!by) return;
                const left = by[0] + by[1] + by[2];
                const clear = left === 0;
                if (d.reviewDone !== clear || d.reviewLeft !== left || JSON.stringify(d.reviewLeftBy) !== JSON.stringify(by)) s3('diary');
                const flip = !!d.reviewDone !== clear;
                d.reviewDone = clear;
                d.reviewLeft = left;   // 달력 상세의 복습 칸 '−N' (그날 남기고 끝낸 개수)
                d.reviewLeftBy = by;   // 단어·관용구·문법 따로 (10/15 부터)
                if (flip) {
                    if (typeof renderStreakBadge === 'function') renderStreakBadge();
                    if (typeof renderCalendar === 'function') renderCalendar();
                }
            } catch (e) {}
        }

        // 연속에 드는 날인가
        function isStreakDay(ds) {
            const d = nyanyaDiary[ds];
            if (!d) return false;
            //   옛 날은 그때 기준 그대로 — 연습·숫자만 한 날까지 세면 끊겼던 연속이 되살아난다 (10/8)
            if (ds < STREAK_REVIEW_RULE_FROM) return dayActivity(ds) - dayPracticeCount(d) >= 1;
            //   복습할 게 없던 날은 뭐든 하나는 해야 한다 (앱만 켠 날은 빼려고).
            return d.reviewDone === true && dayActivity(ds) >= 1;
        }

        function calcStreak() {
            // [냐냐 요청] 학습장에서 뭐든 하나만 해도 그날은 "학습한 날" (예전엔 5개 이상이어야 인정했다).
            //   달력의 ✗ 표시와 같은 기준(dayActivity)을 쓰므로 둘이 어긋나지 않는다.
            //   앱을 켜기만 한 날은 touchDiarySnapshot() 이 만든 빈 기록이라 0 → 자동으로 제외됨
            //   ⚠️ 2026-10-09 부터는 복습을 다 한 날만 (isStreakDay)
            const dates = Object.keys(nyanyaDiary || {}).filter(isStreakDay).sort(); // 오름차순
            if (dates.length === 0) return 0;

            const toDate = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
            const today = new Date(); today.setHours(0, 0, 0, 0);
            const oneDay = 86400000;

            // 가장 최근 학습일이 오늘이거나 어제여야 streak 유효
            const last = toDate(dates[dates.length - 1]);
            const daysSinceLast = Math.round((today - last) / oneDay);
            if (daysSinceLast > 1) return 0; // 이틀 이상 공백이면 streak 끊김

            // 최근 학습일부터 거꾸로 연속된 날 세기
            let streak = 1;
            for (let i = dates.length - 1; i > 0; i--) {
                const cur = toDate(dates[i]);
                const prev = toDate(dates[i - 1]);
                const gap = Math.round((cur - prev) / oneDay);
                if (gap === 1) streak++;
                else break;
            }
            return streak;
        }

        // [냐냐 PATCH] 학습 히트맵 (깃허브 잔디 스타일) — 최근 약 17주
        // ============================================================
        // [냐냐 PATCH] 미스터리 알 키우기 🥚 — 학습하면 알이 자라고 부화해서 정체불명 생물이 나옴!
        // ============================================================
        let eggState = null;
        function defaultEggState() {
            return {
                progress: 0,        // 현재 알의 누적 학습 포인트
                collection: [],     // 부화시킨 생물들의 id 목록 (도감)
                totalHatched: 0,    // 총 부화 수
                legendColors: {},   // 전설만: { 생물id: ['aurora','fuego',…] } 모은 오로라 색, 맨 끝이 가장 최근 (도감에 보이는 색)
                lastCountedTotal: null // 학습량 델타 계산용 (총 학습 활동 수 스냅샷)
            };
        }

        // 부화에 필요한 포인트
        //   [냐냐 결정] 500 → 1000 (2026-10-27) — 첨삭 문장 점수(10/15)가 붙고 하루 128점쯤이 돼서 4일에 하나씩 열렸다.
        //   700(문장 점수 전 속도) 과 견줘 보고 1000 을 고르셨다 — 8일에 하나쯤. 모아 둔 점수는 그대로 이어진다.
        const EGG_HATCH_GOAL = 1000;


        //   [냐냐 요청] 카드 색 = 메달 금속 (2026-10-13). 회색·파랑·연보라는 서로 잘 구분이 안 됐다.
        //   일반 구리 · 레어 은 · 에픽 금 · 전설 오로라(무지개). 전설이 금빛이던 걸 에픽에 주고 전설은 오로라로.
        //   [냐냐 요청] 효과는 계단식 — 등급이 오를 때마다 하나씩 붙는다:
        //   일반 단색 → 레어 + 금속 결(그라데이션) → 에픽 + 진한 테두리(2px) → 전설 + 빛줄기(legend-shine).
        const RARITY_INFO = {
            common:    { label: '일반',   color: 'text-[#9A5B2E]',  bg: 'bg-[#F6E2D0]', border: 'border border-[#E0B48E]', star: '⭐' },
            rare:      { label: '레어',   color: 'text-slate-600',  bg: 'bg-[linear-gradient(135deg,#F7F9FB_0%,#CDD5DF_45%,#F1F4F7_70%,#BCC6D2_100%)]', border: 'border border-[#BFC8D4]', star: '⭐⭐' },
            epic:      { label: '에픽',   color: 'text-amber-700',  bg: 'bg-[linear-gradient(135deg,#FFF7D6_0%,#F3D06A_45%,#FFF0B3_70%,#E9BE4C_100%)]', border: 'border-2 border-[#C9971C]', star: '⭐⭐⭐' },
            legendary: { label: '전설',   color: 'text-violet-700', bg: 'bg-gradient-to-br from-pink-100 via-cyan-50 to-violet-200', border: 'border-2 border-[#A78BFA]', star: '👑' },
        };

        // ============================================================
        // [냐냐 요청] 첨삭은 문장 하나에 4점 (2026-10-15) — 보물상자 점수와 달력 진하기.
        //   복습 한 단어는 몇 초인데 첨삭은 문장을 직접 써야 해서 몇 분이 걸린다. 그런데 둘 다 1 이라
        //   2주 동안 첨삭 몫이 전체의 2% 였다. 길게 쓴 날이 제대로 쳐지게 한 번이 아니라 **문장마다** 센다.
        //   자유 작문 · 질문에 답하기 · 번역 미션 · 관용구 미션 · **문법 복습 미션**(일지엔 복습으로 들어가는 것) 다 같은 잣대.
        //   일지에는 그날 첨삭 수(essayN)와 문장 수(essaySent)를 적는다. 개수 셈(aiSessions·reviewCount)이 이미 1 씩 치고
        //   덧붙는 몫은 문장×4 (dayEssayBonus). '총 N개 활동'·'N개 학습' 같은 개수는 한 일의 개수라 그대로.
        //   첨삭에서 오늘 차례를 맞게 써서 붙는 '🔁 오늘 복습' +1 은 따로 그대로 (쓰기 복습에서 했어도 받았을 몫).
        //   냐냐님 결정: 지난 첨삭도 친다 — migrateEssaySentences 가 한 번 채우고, 기준점(lastCountedTotal)을 안 옮기니 한 번에 들어간다.
        // ============================================================
        const ESSAY_SENTENCE_POINTS = 4;
        //   . ? ! 로 나눈다 (말줄임표는 안 나눔). 마침표를 빼먹어도 최소 1문장
        //   [냐냐 요청] 스페인어는 쉼표로 잇는 문장이 많다 (2026-10-18) — 쉼표로 나눈 조각도 **세 낱말 이상**이면 한 문장으로 친다.
        //     'Si llueve, no salgo' · 'Hola, me llamo Ana' 처럼 짧은 조각(두 낱말까지)은 따로 안 친다. 마침표 규칙은 그대로.
        //     지난 첨삭은 다시 세지 않는다 (migrateEssaySentences 는 한 번만 돈다 — 이미 연 상자·룰렛이 흔들리지 않게).
        function countEssaySentences(text) {
            const t = String(text || '').replace(/<[^>]*>/g, ' ').replace(/\.{3}|…/g, ' ').replace(/\s+/g, ' ').trim();
            if (!t) return 0;
            const words = (part) => part.split(/\s+/).filter(x => /\p{L}/u.test(x)).length;
            return Math.max(1, t.split(/(?<=[.!?])\s+/).filter(p => /\p{L}/u.test(p))
                .reduce((sum, sen) => sum + Math.max(1, sen.split(',').filter(seg => words(seg) >= 3).length), 0));
        }
        //   첨삭을 낼 때 부른다 (logAction 과 같은 자리)
        function noteEssaySentences(text) {
            const n = countEssaySentences(text);
            if (!n || typeof nyanyaDiary === 'undefined') return;
            if (typeof touchDiarySnapshot === 'function') touchDiarySnapshot();   // 그날 첫 활동이면 일지 칸부터 만든다
            const d = nyanyaDiary[getLocalDateString()];
            if (!d) return;
            d.essayN = (d.essayN || 0) + 1;
            d.essaySent = (d.essaySent || 0) + n;
        }
        //   [냐냐 요청] 첫 문장은 5점, 그 뒤로 문장마다 4점 (2026-10-15) — 1문장 5 · 2문장 9 · 3문장 13.
        //   = 첨삭 한 번 1점(개수 셈이 이미 친 몫) + 문장마다 4점. 그래서 덧붙는 몫은 문장 × 4.
        function dayEssayBonus(d) {
            return (d && d.essayN) ? (d.essaySent || 0) * ESSAY_SENTENCE_POINTS : 0;
        }
        //   지난 첨삭 채우기 (한 번만, eggState.essayMigrated) — 첨삭 노트(최근 300개, 9/1~)가 있는 날은 노트의 문장 수로,
        //   노트에 없는 몫(그 전 · 노트에서 밀려난 것)은 1문장으로 친다.
        function migrateEssaySentences() {
            if (!eggState || eggState.essayMigrated || typeof nyanyaDiary === 'undefined') return;
            const byDay = {};
            (typeof aiNotes !== 'undefined' && Array.isArray(aiNotes) ? aiNotes : []).forEach(n => {
                if (!n || !n.t || !n.mine) return;
                const ds = getLocalDateString(new Date(n.t));
                const x = byDay[ds] || (byDay[ds] = { n: 0, sent: 0, plain: 0 });
                x.n++; x.sent += countEssaySentences(n.mine);
                if (!n.rv) x.plain++;
            });
            Object.keys(nyanyaDiary).forEach(ds => {
                const d = nyanyaDiary[ds];
                if (!d || d.essayN) return;
                const x = byDay[ds] || { n: 0, sent: 0, plain: 0 };
                const missing = Math.max(0, (d.aiSessions || 0) - x.plain);   // 노트가 안 남은 첨삭
                const n = x.n + missing;
                if (!n) return;
                d.essayN = n;
                d.essaySent = x.sent + missing;
                s3('diary', ds);
            });
            eggState.essayMigrated = true;
            s3('misc', 'eggState');
        }
        // 총 학습 활동 수 (누적) — 알 성장의 기준
        function totalLearningActivity() {
            let sum = 0;
            for (const k in nyanyaDiary) {
                const d = nyanyaDiary[k];
                sum += (d.quizTotal || 0) + (d.aiSessions || 0) + (d.newWordsCount || 0) + (d.reviewCount || 0) + (d.gameCount || 0)
                     //   [냐냐 지적] 연습(9/18 에 복습에서 갈라짐)·숫자 쓰기·문법 등록이 빠져 있어서 쓰기 연습을 해도 알이 안 자랐다 (2026-10-10).
                     //   냐냐님 결정: 빠졌던 몫(361개)은 돌려받는다 — 기준점(lastCountedTotal)을 안 옮기니 다음 갱신 때 한 번에 들어간다.
                     + dayPracticeCount(d) + (d.newGrammarCount || 0)
                     + dayEssayBonus(d);
            }
            return sum;
        }

        // 학습할 때마다 호출 — 델타만큼 알 성장, 목표 도달 시 부화
        function updateEggProgress() {
            if (!eggState) eggState = defaultEggState();
            ensureRewardState();   // 새로 여는 상자보다 먼저 — 이미 연 상자 몫을 채워 둔다
            migrateEssaySentences();
            const total = totalLearningActivity();
            if (eggState.lastCountedTotal === null) {
                // 첫 실행: 기준점만 잡고 성장은 다음부터 (기존 학습량으로 갑자기 부화 방지)
                eggState.lastCountedTotal = total;
                renderEgg();
                return;
            }
            const delta = total - eggState.lastCountedTotal;
            if (delta > 0) {
                s3('misc', 'eggState');
                eggState.progress += delta;
                eggState.lastCountedTotal = total;
                // 부화 체크
                while (eggState.progress >= EGG_HATCH_GOAL) {
                    eggState.progress -= EGG_HATCH_GOAL;
                    hatchEgg();
                }
                saveToStorage();
            }
            renderEgg();
        }

        // 희귀도 뽑기 — 연속학습일/정답률이 높으면 희귀 확률 UP
        function rollRarity() {
            const streak = (typeof calcStreak === 'function') ? calcStreak() : 0;
            const acc = (learnerProfile && learnerProfile.totalAnswered >= 5)
                ? (learnerProfile.totalCorrect / learnerProfile.totalAnswered) : 0.5;
            // 보너스: 연속 7일+ 이거나 정답률 80%+ 이면 희귀 확률 상승
            let bonus = 0;
            if (streak >= 7) bonus += 0.08;
            if (streak >= 30) bonus += 0.07;
            if (acc >= 0.8) bonus += 0.08;

            const r = Math.random();
            // 기본 확률: legendary 2%, epic 8%, rare 25%, common 65% (+bonus는 상위 등급으로)
            if (r < 0.02 + bonus * 0.5) return 'legendary';
            if (r < 0.10 + bonus) return 'epic';
            if (r < 0.35 + bonus) return 'rare';
            return 'common';
        }

        // ============================================================
        // [냐냐 요청] 상자를 열면 등급대로 적립금 (2026-10-15) — 욱진보드 실천계획표의 쿠폰 상자를 보고.
        //   전설 7만 · 에픽 3만 · 레어(은) 1만 · 일반(동) 5천. 쓴 것은 지갑 창에서 적으면 빠지고 내역으로 남는다 (사진은 안 넣기로 함).
        //   eggState.reward = { earned: [{ t, id, r, amt }], spent: [{ t, what, amt, memo }] } — 잔액은 늘 합으로 센다.
        //   냐냐님 결정: 이미 연 상자도 친다 — 처음 한 번 collection 으로 채운다 (t 없음 = 예전 상자).
        // ============================================================
        // ============================================================
        // [냐냐 요청] 고정 금액 대신 룰렛 (2026-10-16). 상자를 열면 등급의 룰렛을 한 번 돌려 나온 금액이 적립된다.
        //   [냐냐님과 디자인 상의, 2026-10-16] 전부 7칸 · 칸마다 같은 확률. 금액은 작은 것부터 적고(ROULETTE_SLOTS),
        //   판 위 순서는 큰 것·작은 것이 번갈아 오게 섞는다(ROULETTE_ORDER) — 점점 오르는 판은 스릴이 없다.
        //   상자 하나 평균 ≈ 8,100원 (예전 고정 9,550원).
        //   안 돌린 룰렛은 earned 의 amt 가 null — 도감 카드에 룰렛 아이콘, 도감 위에 '아직 안 돌린 룰렛' 줄, 지갑에도 [돌리기].
        //   냐냐님 결정: 이미 받은 상자(고정 금액)도 다시 돌린다 — 한 번만 (rw.v2) 전부 '안 돌림' 으로 되돌린다.
        // ============================================================
        const ROULETTE_SLOTS = {
            common:    [0, 1000, 2000, 2500, 3000, 4000, 5000],
            rare:      [7000, 8000, 9000, 10000, 12000, 13000, 14000],
            epic:      [20000, 25000, 28000, 30000, 33000, 36000, 40000],
            legendary: [50000, 60000, 65000, 70000, 80000, 90000, 100000]
        };
        //   판 위 차례 (값 = 위 금액의 몇 번째인지) — 위에서 시계방향으로 제일 큰 것 · 제일 작은 것 · … 번갈아
        const ROULETTE_ORDER = [6, 0, 4, 1, 5, 2, 3];
        function ensureRewardState() {
            if (!eggState) return null;
            const rw = eggState.reward;
            //   [냐냐 지적] 회사에서 다 돌린 룰렛이 집에서 새로고침하니 처음으로 돌아가 있었다 (2026-10-16).
            //   Firebase 는 빈 배열을 지워서 돌려준다 — 쓴 것이 없으면 spent 가 통째로 사라진다.
            //   예전엔 spent 가 없으면 '기록이 없다' 로 보고 collection 으로 새로 만들어서 돌린 금액이 다 지워졌다.
            //   이제 받은 것(earned)이 있으면 그대로 두고, 빠진 배열만 빈 배열로 채운다. (earned 가 빈 배열이어도 같은 일이라 함께)
            if (rw && typeof rw === 'object' && (Array.isArray(rw.earned) || Array.isArray(rw.spent) || rw.v2)) {
                if (!Array.isArray(rw.earned)) rw.earned = [];
                if (!Array.isArray(rw.spent)) rw.spent = [];
            }
            if (rw && Array.isArray(rw.earned) && Array.isArray(rw.spent)) {
                if (!rw.v2) {   // 고정 금액으로 받았던 것 → 다시 돌린다 (한 번만)
                    rw.earned.forEach(x => { if (x) { x.amt = null; delete x.st; } });
                    rw.v2 = true;
                    s3('misc', 'eggState');
                }
                return rw;
            }
            const earned = (Array.isArray(eggState.collection) ? eggState.collection : []).map(id => {
                const c = CREATURES.find(x => x.id === id);
                return c ? { t: null, id, r: c.rarity, amt: null } : null;
            }).filter(Boolean);
            eggState.reward = { earned, spent: (rw && Array.isArray(rw.spent)) ? rw.spent : [], v2: true };
            s3('misc', 'eggState');
            return eggState.reward;
        }
        function rewardBalance() {
            const rw = ensureRewardState();
            if (!rw) return 0;
            const sum = (arr) => arr.reduce((s, x) => s + (Number(x && x.amt) || 0), 0);
            return sum(rw.earned) - sum(rw.spent);
        }
        //   안 돌린 룰렛 (earned 의 번호들, 오래된 것부터)
        function pendingRoulettes() {
            const rw = ensureRewardState();
            return rw ? rw.earned.map((x, i) => (x && x.amt == null) ? i : -1).filter(i => i >= 0) : [];
        }

        // ── 룰렛 창 ──
        let rouletteCur = null;   // { idx, onDone, spinning, done }
        function openRoulette(idx, onDone) {
            const rw = ensureRewardState();
            const x = rw && rw.earned[idx];
            if (!x || x.amt != null) { if (onDone) onDone(); return; }
            rouletteCur = { idx, onDone: onDone || null, spinning: false, done: false };
            document.getElementById('roulette-modal').classList.remove('hidden');
            renderRoulette(0);
        }
        function openNextRoulette() {
            const p = pendingRoulettes();
            if (p.length) openRoulette(p[0]);
        }
        function openCreatureRoulette(id, ev) {
            if (ev && ev.stopPropagation) ev.stopPropagation();
            const rw = ensureRewardState();
            const i = rw ? rw.earned.findIndex(x => x && x.id === id && x.amt == null) : -1;
            if (i >= 0) openRoulette(i);
        }
        function closeRoulette() {
            if (rouletteCur && rouletteCur.spinning) return;   // 도는 중엔 못 닫는다
            const done = rouletteCur && rouletteCur.onDone;
            rouletteCur = null;
            document.getElementById('roulette-modal').classList.add('hidden');
            renderEgg();
            const wm = document.getElementById('reward-modal');
            if (wm && !wm.classList.contains('hidden')) renderRewardWallet();
            if (done) setTimeout(done, 200);
        }
        // ============================================================
        // [냐냐님과 디자인 상의, 2026-10-16] 룰렛 그림
        //   · 칸 색 = 당첨 금액마다 다른 캔디 색 — 작을수록 차분(회색·파랑), 클수록 따뜻하게(노랑·주황·장미). 냐냐님이 '캔디' 를 고름.
        //   · 테두리·바늘 = 등급색 얇은 선 하나 ("확대했을 때 테두리가 너무 두꺼워").
        //   · 가운데 동그라미 = 메달 색 (동 구리 · 은 은빛 · 금 금빛 · 전설 오로라 네 조각) — 냐냐님 생각.
        //   · 전구·금줄·그러데이션은 다 뺐다 ("다 별로야").
        // ============================================================
        const ROULETTE_CANDY = {
            seg: ['#E2E8F0', '#C7D2FE', '#BAE6FD', '#A7F3D0', '#FDE68A', '#FED7AA', '#FDA4AF'],
            txt: ['#475569', '#3730A3', '#075985', '#065F46', '#92400E', '#9A3412', '#9F1239']
        };
        const ROULETTE_TIER = {
            common:    { rim: '#8A4B1F', hub: ['#E2A36B', '#C9844A'] },
            rare:      { rim: '#5F6673', hub: ['#E8EDF3', '#AEB7C3'] },
            epic:      { rim: '#A9761A', hub: ['#FFE58A', '#E9BE4C'] },
            legendary: { rim: '#7C3AED', hub: 'aurora' }
        };
        function rouletteLabel(v) { return v === 0 ? '꽝' : (v >= 10000 ? `${String(v / 10000)}만` : `${v / 1000}천`); }
        //   win = 판 위 몇 번째 칸이 당첨인지 (반짝이게) — 없으면 -1
        function rouletteWheelSvg(slots, rarity, win) {
            const n = ROULETTE_ORDER.length, seg = 360 / n, R = 88;
            const tier = ROULETTE_TIER[rarity] || ROULETTE_TIER.common;
            const pt = (deg, r) => { const a = (deg - 90) * Math.PI / 180; return [100 + r * Math.cos(a), 100 + r * Math.sin(a)]; };
            const paths = ROULETTE_ORDER.map((rank, i) => {
                const [x1, y1] = pt(i * seg, R), [x2, y2] = pt((i + 1) * seg, R);
                const mid = i * seg + seg / 2;
                const [tx, ty] = pt(mid, R * 0.62);
                return `<path d="M100 100 L${x1.toFixed(2)} ${y1.toFixed(2)} A${R} ${R} 0 0 1 ${x2.toFixed(2)} ${y2.toFixed(2)} Z" fill="${ROULETTE_CANDY.seg[rank]}" stroke="#fff" stroke-width="2"${win === i ? ' class="roulette-win"' : ''}/>
                    <text x="${tx.toFixed(1)}" y="${ty.toFixed(1)}" text-anchor="middle" dominant-baseline="central" font-size="15" font-weight="800" fill="${ROULETTE_CANDY.txt[rank]}" transform="rotate(${mid.toFixed(1)} ${tx.toFixed(1)} ${ty.toFixed(1)})">${rouletteLabel(slots[rank])}</text>`;
            }).join('');
            let hub;
            if (tier.hub === 'aurora') {
                const cols = ['#FBCFE8', '#A5F3FC', '#FDE68A', '#C4B5FD'];
                hub = cols.map((c, i) => {
                    const [x1, y1] = pt(i * 90, 16), [x2, y2] = pt((i + 1) * 90, 16);
                    return `<path d="M100 100 L${x1.toFixed(2)} ${y1.toFixed(2)} A16 16 0 0 1 ${x2.toFixed(2)} ${y2.toFixed(2)} Z" fill="${c}"/>`;
                }).join('') + `<circle cx="100" cy="100" r="16" fill="none" stroke="${tier.rim}" stroke-width="2"/>`;
            } else {
                hub = `<circle cx="100" cy="100" r="16" fill="${tier.hub[1]}" stroke="${tier.rim}" stroke-width="2"/><circle cx="100" cy="100" r="10" fill="${tier.hub[0]}"/>`;
            }
            return `<svg viewBox="0 0 200 200" width="260" height="260" aria-hidden="true">${paths}
                <circle cx="100" cy="100" r="${R + 1.5}" fill="none" stroke="${tier.rim}" stroke-width="3"/>${hub}</svg>`;
        }
        //   작은 룰렛 아이콘 — 도감 카드·도감 위 줄·지갑·버튼 (캔디 7칸, 얇은 테두리)
        function rouletteIconSvg(size) {
            const z = size || 16, n = 7, seg = 360 / n;
            const pt = (deg, r) => { const a = (deg - 90) * Math.PI / 180; return [12 + r * Math.cos(a), 12 + r * Math.sin(a)]; };
            const wedges = ROULETTE_ORDER.map((rank, i) => {
                const [x1, y1] = pt(i * seg, 10), [x2, y2] = pt((i + 1) * seg, 10);
                return `<path d="M12 12 L${x1.toFixed(2)} ${y1.toFixed(2)} A10 10 0 0 1 ${x2.toFixed(2)} ${y2.toFixed(2)} Z" fill="${ROULETTE_CANDY.seg[rank]}" stroke="#fff" stroke-width=".6"/>`;
            }).join('');
            return `<svg viewBox="0 0 24 24" width="${z}" height="${z}" aria-hidden="true" style="display:inline-block;vertical-align:-0.15em">${wedges}<circle cx="12" cy="12" r="10.4" fill="none" stroke="#94A3B8" stroke-width="1.2"/><circle cx="12" cy="12" r="2.4" fill="#fff" stroke="#94A3B8" stroke-width="1"/></svg>`;
        }
        function renderRoulette(rot) {
            const st = rouletteCur;
            const rw = ensureRewardState();
            const x = st && rw && rw.earned[st.idx];
            if (!x) return;
            const c = CREATURES.find(y => y.id === x.id);
            const info = RARITY_INFO[x.r] || {};
            const slots = ROULETTE_SLOTS[x.r] || ROULETTE_SLOTS.common;
            const left = pendingRoulettes().length;
            document.getElementById('roulette-head').innerHTML = `
                <div class="flex items-center gap-3">
                    <span class="shrink-0">${c ? creatureMedalSvg(c, 52, false) : ''}</span>
                    <div class="min-w-0 text-left">
                        <p class="text-sm font-black text-slate-800">${escapeHtml(c ? creatureSpanish(c) : x.id)} <span class="text-xs font-bold text-slate-400">${escapeHtml(c ? creatureKorean(c) : '')}</span></p>
                        <p class="text-[11px] font-bold ${info.color || 'text-slate-500'}">${escapeHtml(info.label || '')} ${info.star || ''} 룰렛 · ${fmtWon(slots[0])} ~ ${fmtWon(slots[slots.length - 1])}</p>
                    </div>
                </div>`;
            const winIdx = st.done ? ROULETTE_ORDER.indexOf(slots.indexOf(x.amt)) : -1;
            //   바늘도 등급색 (index.html 의 #roulette-pin)
            const pin = document.getElementById('roulette-pin');
            if (pin) { pin.setAttribute('fill', (ROULETTE_TIER[x.r] || ROULETTE_TIER.common).rim); pin.parentNode.style.display = ''; }
            document.getElementById('roulette-wheel').innerHTML = `<div id="roulette-rot" style="transition: transform 4.6s cubic-bezier(.1,.75,.1,1); transform: rotate(${rot}deg)">${rouletteWheelSvg(slots, x.r, winIdx)}</div>`;
            document.getElementById('roulette-result').innerHTML = st.done
                ? `<p class="roulette-pop text-3xl font-black ${x.amt === 0 ? 'text-slate-400' : 'text-amber-600'}">${x.amt === 0 ? '꽝! 😢' : `💰 ${fmtWon(x.amt)}!`}</p><p class="text-[11px] font-bold text-slate-400">잔액 ${fmtWon(rewardBalance())}</p>`
                : '';
            const btns = document.getElementById('roulette-btns');
            if (st.done) {
                btns.innerHTML = (left && !st.onDone
                    ? `<button onclick="rouletteNext()" class="flex-1 py-3 bg-amber-500 hover:bg-amber-600 text-white font-bold rounded-xl text-sm">다음 룰렛 (${left}개 남음)</button>` : '')
                    + `<button onclick="closeRoulette()" class="flex-1 py-3 bg-slate-100 hover:bg-slate-200 text-slate-600 font-bold rounded-xl text-sm">닫기</button>`;
            } else {
                btns.innerHTML = `<button id="roulette-spin-btn" onclick="spinRoulette()" class="flex-1 py-3 bg-amber-500 hover:bg-amber-600 disabled:bg-slate-300 text-white font-black rounded-xl text-sm inline-flex items-center justify-center gap-1.5">${rouletteIconSvg(18)} 돌리기</button>
                    <button onclick="closeRoulette()" class="px-4 py-3 bg-slate-100 hover:bg-slate-200 text-slate-600 font-bold rounded-xl text-sm">나중에</button>`;
            }
        }
        function spinRoulette() {
            const st = rouletteCur;
            const rw = ensureRewardState();
            const x = st && rw && rw.earned[st.idx];
            if (!x || st.spinning || st.done || x.amt != null) return;
            const slots = ROULETTE_SLOTS[x.r] || ROULETTE_SLOTS.common;
            const rank = Math.floor(Math.random() * slots.length);   // 몇 번째 금액 (칸마다 같은 확률)
            const i = ROULETTE_ORDER.indexOf(rank);                     // 그 금액이 판 위 몇 번째 칸인지
            //   결과는 돌리기 전에 정해 저장한다 — 도는 사이 창을 닫거나 새로고침해도 금액이 바뀌지 않게
            s3('misc', 'eggState');
            x.amt = slots[rank];
            x.st = Date.now();
            saveToStorage();
            st.spinning = true;
            const seg = 360 / ROULETTE_ORDER.length;
            const jitter = (Math.random() - 0.5) * seg * 0.6;
            const target = 360 * 6 + (360 - (i * seg + seg / 2)) + jitter;
            const btn = document.getElementById('roulette-spin-btn');
            if (btn) btn.disabled = true;
            const el = document.getElementById('roulette-rot');
            requestAnimationFrame(() => { if (el) el.style.transform = `rotate(${target}deg)`; });
            setTimeout(() => {
                if (rouletteCur !== st) return;
                st.spinning = false; st.done = true;
                if (typeof AudioFX !== 'undefined' && AudioFX.playSuccess) AudioFX.playSuccess();
                renderRoulette(target);
                renderEgg();
            }, 4400);
        }
        // ============================================================
        // [냐냐 요청] 한꺼번에 돌리기 (2026-10-16) — 지난 상자 18개를 하나씩 돌리기 귀찮다.
        //   남은 룰렛을 한 번에 돌리고(칸마다 같은 확률, 하나씩 돌린 것과 같은 결과) 메달별 금액·합계를 보여준다.
        // ============================================================
        function spinAllRoulettes() {
            const rw = ensureRewardState();
            const idxs = pendingRoulettes();
            if (!rw || !idxs.length) return;
            s3('misc', 'eggState');
            const now = Date.now();
            const got = idxs.map(i => {
                const x = rw.earned[i];
                const slots = ROULETTE_SLOTS[x.r] || ROULETTE_SLOTS.common;
                x.amt = slots[Math.floor(Math.random() * slots.length)];
                x.st = now;
                return x;
            });
            saveToStorage();
            const total = got.reduce((a, x) => a + x.amt, 0);
            const order = { legendary: 0, epic: 1, rare: 2, common: 3 };
            got.sort((a, b) => (order[a.r] - order[b.r]) || (b.amt - a.amt));
            const rows = got.map(x => {
                const c = CREATURES.find(y => y.id === x.id);
                const info = RARITY_INFO[x.r] || {};
                return `<div class="flex items-center gap-2 px-2 py-1.5 rounded-lg ${info.bg || 'bg-slate-50'}">
                    <span class="shrink-0">${c ? creatureMedalSvg(c, 28, false) : ''}</span>
                    <span class="text-xs font-bold text-slate-700 truncate flex-1 text-left">${escapeHtml(c ? (creatureKorean(c) || creatureSpanish(c)) : x.id)}</span>
                    <span class="text-xs font-black ${x.amt ? 'text-amber-700' : 'text-slate-400'} shrink-0">${x.amt ? fmtWon(x.amt) : '꽝'}</span>
                </div>`;
            }).join('');
            rouletteCur = { idx: -1, onDone: null, spinning: false, done: true, all: true };
            document.getElementById('roulette-modal').classList.remove('hidden');
            const pinSvg = document.getElementById('roulette-pin'); if (pinSvg) pinSvg.parentNode.style.display = 'none';   // 목록엔 바늘이 필요 없다
            document.getElementById('roulette-head').innerHTML = `<p class="text-base font-black text-slate-800">${rouletteIconSvg(20)} ${got.length}개를 한꺼번에 돌렸어요</p>`;
            document.getElementById('roulette-wheel').innerHTML = `<div class="space-y-1 max-h-64 overflow-y-auto no-scrollbar" style="width:260px">${rows}</div>`;
            document.getElementById('roulette-result').innerHTML = `<p class="roulette-pop text-3xl font-black text-amber-600">💰 ${fmtWon(total)}!</p><p class="text-[11px] font-bold text-slate-400">잔액 ${fmtWon(rewardBalance())}</p>`;
            document.getElementById('roulette-btns').innerHTML = `<button onclick="closeRoulette()" class="flex-1 py-3 bg-slate-100 hover:bg-slate-200 text-slate-600 font-bold rounded-xl text-sm">닫기</button>`;
            renderEgg();
        }
        function rouletteNext() {
            const p = pendingRoulettes();
            if (!p.length) return closeRoulette();
            rouletteCur = { idx: p[0], onDone: null, spinning: false, done: false };
            renderRoulette(0);
        }
        function fmtWon(n) { return `${(Number(n) || 0).toLocaleString('ko-KR')}원`; }

        // ── 지갑 창 ──
        let rewardTab = 'all', rewardAskDel = null;
        function openRewardWallet() {
            ensureRewardState();
            rewardTab = 'all'; rewardAskDel = null;
            document.getElementById('reward-modal').classList.remove('hidden');
            renderRewardWallet();
        }
        function closeRewardWallet() { document.getElementById('reward-modal').classList.add('hidden'); }
        function setRewardTab(t) { rewardTab = t; rewardAskDel = null; renderRewardWallet(); }
        function renderRewardWallet() {
            const rw = ensureRewardState();
            if (!rw) return;
            const bal = rewardBalance();
            document.getElementById('reward-balance').innerText = fmtWon(bal);
            //   이번 달 쌓인 것·쓴 것 — 소비를 돌아보는 한 줄
            const ym = getLocalDateString().slice(0, 7);
            const inMonth = (x) => { const t = x.st || x.t; return t && getLocalDateString(new Date(t)).slice(0, 7) === ym; };
            const mEarn = rw.earned.filter(x => x.amt != null && inMonth(x)).reduce((s, x) => s + x.amt, 0);
            const mSpend = rw.spent.filter(inMonth).reduce((s, x) => s + x.amt, 0);
            document.getElementById('reward-sub').innerText = `이번 달 +${fmtWon(mEarn)} · 쓴 것 −${fmtWon(mSpend)}`;
            const tabs = [['all', '전체'], ['earned', '쌓인 것'], ['spent', '쓴 것']];
            document.getElementById('reward-tabs').innerHTML = tabs.map(([k, label]) => `<button type="button" onclick="setRewardTab('${k}')"
                class="flex-1 py-1.5 rounded-xl border text-xs font-black transition-colors ${rewardTab === k ? 'bg-amber-500 border-amber-500 text-white' : 'bg-white border-slate-200 text-slate-500 hover:bg-slate-50'}">${label}</button>`).join('');
            const rows = [];
            if (rewardTab !== 'spent') rw.earned.forEach((x, i) => rows.push({ kind: 'e', x, i, t: (x.amt == null ? 9e15 : (x.st || x.t || 0)) }));   // 안 돌린 것은 맨 위
            if (rewardTab !== 'earned') rw.spent.forEach((x, i) => rows.push({ kind: 's', x, i, t: x.t || 0 }));
            rows.sort((a, b) => b.t - a.t || b.i - a.i);
            const day = (t) => t ? getLocalDateString(new Date(t)).slice(5).replace('-', '/') : '예전';
            document.getElementById('reward-body').innerHTML = rows.length ? rows.map(({ kind, x, i }) => {
                if (kind === 'e') {
                    const c = CREATURES.find(y => y.id === x.id);
                    const info = RARITY_INFO[x.r] || {};
                    return `<div class="flex items-center gap-2 px-3 py-2 rounded-xl bg-white border border-slate-100">
                        <span class="text-[10px] font-bold text-slate-400 w-9 shrink-0">${day(x.t)}</span>
                        <span class="text-sm">🗝️</span>
                        <span class="text-sm font-bold text-slate-700 truncate min-w-0">${escapeHtml(c ? creatureKorean(c) || creatureSpanish(c) : x.id)}</span>
                        <span class="text-[10px] font-bold ${info.color || 'text-slate-500'} shrink-0">${escapeHtml(info.label || '')}</span>
                        ${x.amt == null
                            ? `<button type="button" onclick="closeRewardWallet(); openRoulette(${i}, () => openRewardWallet())" class="ml-auto shrink-0 px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-[11px] font-black inline-flex items-center gap-1">${rouletteIconSvg(13)} 돌리기</button>`
                            : `<span class="ml-auto text-sm font-black ${x.amt ? 'text-emerald-600' : 'text-slate-400'} shrink-0">${x.amt ? '+' + fmtWon(x.amt) : '꽝'}</span>`}
                    </div>`;
                }
                const asking = rewardAskDel === i;
                return `<div class="flex items-center gap-2 px-3 py-2 rounded-xl bg-amber-50/60 border border-amber-100">
                    <span class="text-[10px] font-bold text-slate-400 w-9 shrink-0">${day(x.t)}</span>
                    <span class="text-sm">🛍️</span>
                    <div class="min-w-0 flex-1">
                        <p class="text-sm font-bold text-slate-700 truncate">${escapeHtml(x.what || '')}</p>
                        ${x.memo ? `<p class="text-[11px] text-slate-400 truncate">${escapeHtml(x.memo)}</p>` : ''}
                    </div>
                    <span class="text-sm font-black text-rose-500 shrink-0">−${fmtWon(x.amt)}</span>
                    <button type="button" onclick="delRewardSpend(${i})" title="이 기록 지우기" class="shrink-0 px-1.5 py-0.5 rounded-lg text-[10px] font-bold ${asking ? 'bg-rose-600 text-white' : 'text-slate-300 hover:text-rose-500'}">${asking ? '지울까요?' : '<i class="fa-solid fa-xmark"></i>'}</button>
                </div>`;
            }).join('') : `<p class="text-center text-sm text-slate-400 py-8">${rewardTab === 'spent' ? '아직 쓴 것이 없어요' : '아직 없어요'}</p>`;
        }
        function addRewardSpend() {
            const rw = ensureRewardState();
            const whatEl = document.getElementById('reward-what'), amtEl = document.getElementById('reward-amt'), memoEl = document.getElementById('reward-memo');
            const what = whatEl.value.trim(), amt = Math.round(Number(amtEl.value) || 0), memo = memoEl.value.trim();
            if (!what) { showToast('무엇을 샀는지 적어 주세요', 'error'); whatEl.focus(); return; }
            if (amt <= 0) { showToast('금액을 적어 주세요', 'error'); amtEl.focus(); return; }
            //   적립금보다 많이는 못 쓴다 — 모은 만큼만 (소비를 줄이자고 만든 것)
            if (amt > rewardBalance()) { showToast(`적립금이 모자라요 (지금 ${fmtWon(rewardBalance())})`, 'error'); amtEl.focus(); return; }
            rw.spent.push({ t: Date.now(), what, amt, memo: memo || undefined });
            s3('misc', 'eggState');
            whatEl.value = ''; amtEl.value = ''; memoEl.value = '';
            saveToStorage();
            renderRewardWallet(); renderEgg();
            showToast(`${what} −${fmtWon(amt)} 적었어요 · 남은 적립금 ${fmtWon(rewardBalance())}`, 'success');
        }
        //   잘못 적은 것 — 두 번 눌러야 지운다 (확인창이 이 창 밑에 깔려서)
        function delRewardSpend(i) {
            const rw = ensureRewardState();
            if (!rw || !rw.spent[i]) return;
            if (rewardAskDel !== i) { rewardAskDel = i; renderRewardWallet(); return; }
            rw.spent.splice(i, 1);
            s3('misc', 'eggState');
            rewardAskDel = null;
            saveToStorage();
            renderRewardWallet(); renderEgg();
        }

        function hatchEgg() {
            const rarity = rollRarity();
            const pool = CREATURES.filter(c => c.rarity === rarity);
            const creature = pool[Math.floor(Math.random() * pool.length)];
            const rw = ensureRewardState();   // ⚠️ collection 에 넣기 전에 — 뒤에 부르면 방금 연 것까지 '예전 상자' 로 한 번 더 센다
            s3('misc', 'eggState');
            eggState.collection.push(creature.id);
            eggState.totalHatched = (eggState.totalHatched || 0) + 1;
            if (rw) rw.earned.push({ t: Date.now(), id: creature.id, r: creature.rarity, amt: null });   // 룰렛을 돌려야 금액이 정해진다
            //   [냐냐 요청] 전설은 오로라 5색 중 하나로 깬다 (2026-10-13, 가안). 도감 칸은 생물 하나에 한 칸이고
            //   모은 색은 legendColors 에 쌓는다. 같은 색이 또 나오면 맨 뒤로 옮겨 그 색을 보여준다.
            let color = null, newColor = false;
            if (creature.rarity === 'legendary') {
                color = LEGEND_COLORS[Math.floor(Math.random() * LEGEND_COLORS.length)].key;
                const had = creatureLegendColors(creature.id);
                newColor = !had.includes(color);
                eggState.legendColors[creature.id] = had.filter(k => k !== color).concat(color);
            }
            // 부화 축하 팝업
            showHatchCelebration(creature, color, newColor);
        }

        //   [냐냐 요청] 상자가 한 번에 여럿 열리면 팝업이 서로 덮어써서 마지막 것만 보였다 (2026-10-15, 지난 첨삭 몫으로 3개가 한꺼번에).
        //   줄을 세워 하나 닫으면 다음 것이 뜬다.
        const hatchPopupQueue = [];
        let hatchPopupShowing = false;
        function showHatchCelebration(creature, color, newColor) {
            hatchPopupQueue.push([creature, color, newColor]);
            if (!hatchPopupShowing) nextHatchCelebration();
        }
        function nextHatchCelebration() {
            const job = hatchPopupQueue.shift();
            hatchPopupShowing = !!job;
            if (job) showHatchCelebrationNow(job[0], job[1], job[2]);
        }
        async function showHatchCelebrationNow(creature, color, newColor) {
            const info = RARITY_INFO[creature.rarity];
            const isNew = eggState.collection.filter(id => id === creature.id).length === 1;
            //   전설이면 몇 번째 색인지도 알린다 — 처음 만난 전설 / 이미 있는 전설의 새 색 / 이미 있는 색
            const lc = color ? LEGEND_COLORS.find(x => x.key === color) : null;
            const colorTag = lc ? `\n${lc.badge} ${lc.ko} 오로라` : '';
            const tail = isNew ? '\n\n✨ 도감에 새로 추가됐어요!'
                : (lc && newColor ? `\n\n✨ 새 색이에요! (${creatureLegendColors(creature.id).length}/${LEGEND_COLORS.length})` : '\n\n(이미 도감에 있어요)');
            //   [냐냐 요청] 팝업에 메달을 보여준다 (2026-10-13). 그림을 아직 안 받았으면 받고 띄운다 —
            //   늦어도 3초면 그냥 띄운다(그땐 이모지 메달).
            if (creature.icon && !window.CREATURE_ICONS) {
                await Promise.race([loadCreatureIcons(), new Promise(r => setTimeout(r, 3000))]);
            }
            if (typeof AudioFX !== 'undefined' && AudioFX.playSuccess) AudioFX.playSuccess();
            // [냐냐 요청] 부화했다고 탭을 옮기지 않는다. 하던 걸 계속하게 두고 팝업으로만 알린다.
            //   확인 버튼이 '도감 보기'(=탭 이동)였던 데다 엔터로 자동 실행돼서, 쓰기 복습 중에
            //   부화하면 제출용 엔터가 그대로 눌려 팝업을 못 보고 탭만 넘어가 있었다.
            //   그래서 기본 동작을 '닫기'로 바꾸고 noEnter 로 엔터도 막는다.
            //   [냐냐 요청] 적립금은 룰렛으로 (2026-10-16) — [룰렛 돌리기] 면 이 상자의 룰렛, [나중에 돌리기] 면 도감에 룰렛 아이콘으로 남는다
            const rwNow = ensureRewardState();
            let myIdx = -1;
            if (rwNow) for (let k = rwNow.earned.length - 1; k >= 0; k--) { const e = rwNow.earned[k]; if (e && e.id === creature.id && e.amt == null) { myIdx = k; break; } }
            const slots = ROULETTE_SLOTS[creature.rarity] || ROULETTE_SLOTS.common;
            showConfirm(
                `🎉 상자를 열었어요!`,
                `${creatureSpanish(creature)}\n${creatureKorean(creature)} · ${info.label} ${info.star}${colorTag}\n\n${creature.desc}${tail}${myIdx >= 0 ? `\n\n🎯 ${info.label} 룰렛 (${fmtWon(slots[0])} ~ ${fmtWon(slots[slots.length - 1])})을 돌려 적립금을 받아요!` : ''}`,
                () => { if (myIdx >= 0) openRoulette(myIdx, () => nextHatchCelebration()); else setTimeout(nextHatchCelebration, 250); },
                {
                    icon: 'happy',
                    okLabel: myIdx >= 0 ? '룰렛 돌리기' : '계속하기',
                    okStyle: 'primary',
                    cancelLabel: myIdx >= 0 ? '나중에 돌리기' : '도감 보기',
                    noEnter: true,
                    onCancel: () => { if (myIdx < 0) openEggCollection(); setTimeout(nextHatchCelebration, 250); },
                    artHtml: creatureMedalSvg(creature, 112, false, color)
                }
            );
        }

        // ============================================================
        // [냐냐 요청] 알 그림을 직접 그려 8단계로 (2026-10-02).
        //   예전엔 이모지 🥚 🐣 💥 셋을 돌려 써서 7단계라도 보이는 그림은 셋뿐이었다.
        //   냐냐님과 고른 것: 연보라 물결 띠(점박이는 '상한 알 같다' 해서 뺐다) · 마지막에 병아리를
        //   보여주지 않는다(500마리 중 뭐가 나올지 모르니까) — 금빛이 새고 틈 사이로 눈만.
        //   '꿈틀꿈틀'(4단계)부터 실제로 흔들린다 (.egg-wobble / .egg-hop, style.css).
        // ============================================================
        //   [냐냐 요청] 알 → 보물상자 (2026-10-13). 이제 생물 말고 물건·보물도 메달로 나와서 알이 어색했다.
        //   땅에서 파낸 흙투성이 상자 → 털어서 반짝 → 덜컹 → 걸쇠 풀림 → 틈으로 빛 → 열림.
        //   마지막에도 안에 뭐가 있는지는 보여주지 않는다 (알 때와 같은 이유). 이름(EGG_*, eggSvg)은 그대로 둔다.
        const EGG_STAGES = [
            '땅속에서 보물상자를 찾았어요',
            '흙을 털었더니 반짝반짝',
            '안에서 달그락 소리가 나요',
            '덜컹덜컹 흔들려요!',
            '찰칵, 걸쇠가 풀렸어요',
            '뚜껑 틈으로 빛이 새어 나와요',
            '반짝이는 게 보여요…',
            '곧 열려요!! 두근두근'
        ];
        function eggStageVisual(ratio) {
            const idx = Math.max(0, Math.min(EGG_STAGES.length - 1, Math.floor(ratio * EGG_STAGES.length)));
            const anim = idx >= 7 ? 'egg-hop' : (idx >= 3 ? 'egg-wobble' : '');
            return { idx, label: EGG_STAGES[idx], anim };
        }
        //   단계 그림 (SVG 글자). px 는 너비 — 높이는 비율대로.
        //   [냐냐 요청] 보물상자 (2026-10-13) — 밝은 갈색·진갈색 판자, 놋쇠 띠, 뚜껑에서 내려오는 걸쇠 + 열쇠 구멍 판.
        //   보라 띠는 '왜 있냐' 하셔서 뺐고, 매끈한 뚜껑 + 반사광은 '대머리 같다' 하셔서 판자 줄로 바꿨다.
        //   따로 그린 자물쇠는 '그냥 자물쇠잖아' 하셔서 상자에 붙은 걸쇠로.
        //   tight: 사이드바용 — 뚜껑이 닫힌 단계(1~5)는 위쪽 빈자리를 잘라 상자가 칸을 위아래로 채우게. 이때 px 는 높이.
        function eggSvg(idx, px, tight) {
            const WOOD = '#D39A62', WOOD_D = '#8B5A2B', EDGE = '#5E3A1A', GOLD = '#FFD966', GOLD_D = '#B7791F';
            const STRAP = '#C9953F', STRAP_D = '#8A5E1C', HOLE = '#4A2C12';
            const shadow = '<ellipse cx="42" cy="91" rx="32" ry="4" fill="#CECBF6" opacity=".55"/>';
            const star = (x, y, s, c) => `<path d="M0 -6 Q1 -1 6 0 Q1 1 0 6 Q-1 1 -6 0 Q-1 -1 0 -6 Z" fill="${c}" transform="translate(${x},${y}) scale(${s})"/>`;
            const heart = (x, y, s) => `<path d="M0 2 C0 -2 -6 -2 -6 2 C-6 5 0 8 0 9 C0 8 6 5 6 2 C6 -2 0 -2 0 2 Z" fill="#ED93B1" transform="translate(${x},${y}) scale(${s})"/>`;
            const rivet = (x, y) => `<circle cx="${x}" cy="${y}" r="1.3" fill="${STRAP_D}"/>`;
            const body = `<rect x="10" y="50" width="64" height="37" rx="4" fill="${WOOD}" stroke="${EDGE}" stroke-width="2"/>`
                + `<rect x="11" y="62" width="62" height="12" fill="${WOOD_D}"/>`
                + `<path d="M12 62 H72 M12 74 H72" stroke="${EDGE}" stroke-width="1.2" opacity=".6"/>`
                + `<rect x="19" y="50" width="6" height="37" fill="${STRAP}" stroke="${STRAP_D}" stroke-width="1"/><rect x="59" y="50" width="6" height="37" fill="${STRAP}" stroke="${STRAP_D}" stroke-width="1"/>`
                + rivet(22, 56) + rivet(22, 80) + rivet(62, 56) + rivet(62, 80)
                + `<path d="M10 79 V87 H18 M74 79 V87 H66" fill="none" stroke="${STRAP_D}" stroke-width="3" stroke-linejoin="round"/>`
                + `<rect x="10" y="50" width="64" height="37" rx="4" fill="none" stroke="${EDGE}" stroke-width="2"/>`;
            //   열쇠 구멍 판 (몸통 앞)
            const plate = `<path d="M33 57 Q33 54 36 54 H48 Q51 54 51 57 V70 Q51 75.5 42 77.5 Q33 75.5 33 70 Z" fill="${GOLD}" stroke="${GOLD_D}" stroke-width="2" stroke-linejoin="round"/>`
                + `<circle cx="35.8" cy="57" r="1" fill="${GOLD_D}"/><circle cx="48.2" cy="57" r="1" fill="${GOLD_D}"/>`
                + `<circle cx="42" cy="66.5" r="2.4" fill="${HOLE}"/><path d="M40.7 67.5 L40 72.5 H44 L43.3 67.5 Z" fill="${HOLE}"/>`;
            //   걸쇠 — 뚜껑에 붙어 있다. up 이면 위로 젖혀짐 (풀림)
            const hasp = (up) => up
                ? `<path d="M38 50 V41 Q38 37.5 42 37 Q46 37.5 46 41 V50 Z" fill="${GOLD}" stroke="${GOLD_D}" stroke-width="1.8" stroke-linejoin="round"/><rect x="40.5" y="40" width="3" height="4" rx="1" fill="${HOLE}"/>`
                : `<path d="M38 49 V59 Q38 62 42 62.5 Q46 62 46 59 V49 Z" fill="${GOLD}" stroke="${GOLD_D}" stroke-width="1.8" stroke-linejoin="round"/><rect x="40.5" y="56" width="3" height="4" rx="1" fill="${HOLE}"/>`;
            //   뚜껑 (납작한 반원통). dy: 들림, rot: 기울기
            const LID = 'M10 50 V41 Q10 29 42 29 Q74 29 74 41 V50 Z';
            const lid = (dy = 0, rot = 0, haspUp = false) => `<g transform="translate(0 ${-dy}) rotate(${rot} 42 40)">`
                + `<path d="${LID}" fill="${WOOD}" stroke="${EDGE}" stroke-width="2" stroke-linejoin="round"/>`
                + `<path d="M11 43 Q11 35 42 35 Q73 35 73 43 V48 H11 Z" fill="${WOOD_D}"/>`
                + `<path d="M11 43 Q11 35 42 35 Q73 35 73 43" fill="none" stroke="${EDGE}" stroke-width="1.2" opacity=".6"/>`
                + `<path d="M19 50 V31.5 Q22 30.8 25 30.5 V50 Z M59 30.5 Q62 30.8 65 31.5 V50 Z" fill="${STRAP}" stroke="${STRAP_D}" stroke-width="1"/>`
                + rivet(22, 36) + rivet(62, 36)
                + `<path d="${LID}" fill="none" stroke="${EDGE}" stroke-width="2" stroke-linejoin="round"/>`
                + `<rect x="8" y="47" width="68" height="5" rx="2" fill="${STRAP}" stroke="${STRAP_D}" stroke-width="1.4"/>`
                + hasp(haspUp) + `</g>`;
            //   흙 — 1단계는 반쯤 묻힘, 2단계는 자국만 조금
            const SOIL = '#7A5A3C', SOIL_L = '#9C7A55';
            const mound = `<path d="M-4 92 Q2 74 16 78 Q26 70 34 80 Q44 72 54 80 Q62 70 72 78 Q84 74 88 92 Z" fill="${SOIL}"/>`
                + `<path d="M4 88 Q14 82 24 86 M56 86 Q66 80 78 86" fill="none" stroke="${SOIL_L}" stroke-width="2" stroke-linecap="round"/>`
                + `<circle cx="10" cy="86" r="2" fill="${SOIL_L}"/><circle cx="76" cy="84" r="2.4" fill="${SOIL_L}"/><circle cx="44" cy="88" r="1.6" fill="${SOIL_L}"/>`;
            const smudges = (n) => [[30, 34, 6, 2.6], [58, 40, 4, 2], [14, 58, 4, 3], [50, 68, 5, 2.4], [68, 60, 3, 2], [36, 44, 3, 1.6]]
                .slice(0, n).map(([x, y, rx, ry]) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${SOIL}" opacity=".85"/>`).join('');
            const closed = body + plate + lid();
            let g;
            switch (idx) {
                case 0: g = closed + smudges(6) + mound; break;
                case 1: g = closed + smudges(2) + star(66, 30, .7, '#fff') + star(16, 70, .5, '#fff') + star(78, 22, .8, '#FAC775') + star(4, 40, .6, '#FAC775'); break;
                case 2: g = closed + heart(80, 20, 1) + heart(86, 34, .6)
                    + '<path d="M2 58 q-4 3 0 6 M-2 54 q-6 5 0 14" fill="none" stroke="#ED93B1" stroke-width="1.6" stroke-linecap="round"/>'; break;
                case 3: g = closed
                    + '<path d="M80 30 q5 3 6 8 M83 20 q7 3 8 11 M4 32 q-5 3 -6 8 M1 22 q-7 3 -8 11" fill="none" stroke="#AFA9EC" stroke-width="1.8" stroke-linecap="round"/>'; break;
                case 4: g = body + plate + lid(0, 0, true) + star(56, 38, .55, '#FAC775'); break;
                case 5: g = '<path d="M20 46 L8 36 M42 46 L42 30 M64 46 L76 36 M10 48 L-2 46 M74 48 L86 46" stroke="#FAC775" stroke-width="2.5" stroke-linecap="round" opacity=".85"/>'
                    + body + plate + '<rect x="10" y="43" width="64" height="8" rx="2" fill="#FFE9A8"/>' + lid(7, 0, true); break;
                case 6: g = '<path d="M42 44 L8 24 M42 44 L42 4 M42 44 L76 24 M42 44 L-4 42 M42 44 L88 42" stroke="#FAC775" stroke-width="4" stroke-linecap="round" opacity=".65"/>'
                    + body + plate + '<rect x="10" y="34" width="64" height="17" rx="3" fill="#FFF3C4"/>'
                    + star(26, 44, .6, '#fff') + star(56, 42, .75, '#fff') + star(42, 46, .45, '#EF9F27') + lid(17, -5, true); break;
                default: g = '<path d="M42 48 L10 6 M42 48 L42 -6 M42 48 L74 6 M42 48 L-4 30 M42 48 L88 30" stroke="#FAC775" stroke-width="5" stroke-linecap="round" opacity=".7"/>'
                    + body + plate + '<ellipse cx="42" cy="50" rx="34" ry="9" fill="#FFF3C4"/>'
                    + star(26, 46, .8, '#fff') + star(58, 44, 1, '#fff') + star(42, 40, .6, '#EF9F27') + lid(34, -12, true)
                    + star(80, 14, 1, '#EF9F27') + star(4, 18, .7, '#ED93B1') + star(84, 70, .6, '#AFA9EC');
            }
            if (tight) {
                const vb = idx <= 4 ? [-8, 18, 100, 78] : [-8, -12, 100, 110];
                return `<svg viewBox="${vb.join(' ')}" width="${Math.round(px * vb[2] / vb[3])}" height="${px}" aria-hidden="true">${shadow}${g}</svg>`;
            }
            return `<svg viewBox="-8 -12 100 110" width="${px}" height="${Math.round(px * 1.1)}" aria-hidden="true">${shadow}${g}</svg>`;
        }

        function renderEgg() {
            const container = document.getElementById('egg-widget');
            if (!eggState) eggState = defaultEggState();
            if (!Array.isArray(eggState.collection)) eggState.collection = [];
            const ratio = Math.min(1, eggState.progress / EGG_HATCH_GOAL);
            const stage = eggStageVisual(ratio);
            const pct = Math.round(ratio * 100);
            const remain = Math.max(0, EGG_HATCH_GOAL - eggState.progress);

            if (container) {
                //   [냐냐 요청] 학습기록 맨 아래에서 도감과 한 장으로 (2026-10-02) — 이 줄이 그 카드의 머리다
                container.innerHTML = `
                    <div class="flex items-center gap-2 mb-2">
                        <span class="text-sm">🗝️</span>
                        <h3 class="text-xs font-bold text-slate-700">보물상자 · 도감 <span class="font-normal text-slate-400">(${new Set(eggState.collection).size}/${CREATURES.length} 수집)</span></h3>
                    </div>
                    <div class="flex items-center gap-4">
                        <div class="shrink-0 ${stage.anim}">${eggSvg(stage.idx, 64)}</div>
                        <div class="flex-1 min-w-0 space-y-1.5">
                            <p class="text-sm font-black text-slate-800">${stage.label}</p>
                            <div class="h-2.5 bg-white/80 rounded-full overflow-hidden">
                                <div class="h-full bg-gradient-to-r from-indigo-400 to-violet-500 transition-all duration-500" style="width:${pct}%"></div>
                            </div>
                            <p class="text-[11px] text-slate-500">열기까지 <b class="text-indigo-500">${remain}</b> 학습 (${pct}%) · 🗝️ <b class="text-violet-600">${eggState.totalHatched || 0}번</b> 열었어요</p>
                        </div>
                        <button type="button" onclick="openRewardWallet()" title="적립금 · 쓴 내역"
                            class="shrink-0 flex flex-col items-center px-3 py-2 rounded-2xl bg-amber-50 border border-amber-200 hover:bg-amber-100 transition-colors">
                            <span class="text-[10px] font-bold text-amber-700">💰 적립금</span>
                            <span class="text-sm font-black text-amber-800">${fmtWon(rewardBalance())}</span>
                        </button>
                    </div>
                `;
            }
            // [냐냐 요청] 사이드바 일지 밑의 작은 알 — 그림과 남은 학습만 (2026-10-02)
            const mini = document.getElementById('egg-mini');
            if (mini) {
                //   [냐냐 요청] 상자가 칸을 위아래로 채우게 키우고, 남은 학습은 오른쪽 위 모서리에 숫자만 (2026-10-13)
                mini.title = `열기까지 ${remain} 학습 · ${stage.label} · 누르면 보물상자로`;
                mini.innerHTML = `<span class="${stage.anim}">${eggSvg(stage.idx, 92, true)}</span>
                    <span class="absolute top-1.5 right-3 text-sm font-black text-violet-600">${remain}</span>`;
            }
            // 도감(별도 하단 섹션)도 같이 갱신
            renderEggCollectionSection();
        }

        //   사이드바 알을 누르면 학습기록의 알·도감 카드로 간다
        function openEggWidget() { openEggCollection(); }

        // [냐냐 PATCH] 생물 도감 — 학습기록 맨 아래, 알 키우기 줄 바로 밑
        //   [냐냐 요청] 접지 않는다 (2026-10-02). 처음엔 '모은 것만' 이라 늘 펼쳐 둬도 길지 않다.
        function renderEggCollectionSection() {
            const sec = document.getElementById('egg-collection-section');
            if (!sec) return;
            if (!eggState) eggState = defaultEggState();
            if (!Array.isArray(eggState.collection)) eggState.collection = [];
            //   [냐냐 요청] 안 돌린 룰렛이 있으면 도감 위에 한 줄 (2026-10-16)
            const pend = (typeof pendingRoulettes === 'function') ? pendingRoulettes().length : 0;
            const banner = pend ? `<div class="mb-3 flex items-center gap-3 px-4 py-3 rounded-2xl bg-amber-50 border border-amber-200">
                    <span class="shrink-0">${rouletteIconSvg(26)}</span>
                    <p class="flex-1 text-sm font-bold text-amber-800">아직 안 돌린 룰렛이 <b>${pend}개</b> 있어요</p>
                    ${pend > 1 ? `<button type="button" onclick="spinAllRoulettes()" class="shrink-0 px-3 py-2 rounded-xl bg-white border border-amber-300 hover:bg-amber-100 text-amber-700 text-sm font-black">한꺼번에 돌리기</button>` : ''}
                    <button type="button" onclick="openNextRoulette()" class="shrink-0 px-3 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-sm font-black">돌리기</button>
                </div>` : '';
            sec.innerHTML = `${banner}<div id="egg-collection-body">${renderCollectionGrid()}</div>`;
        }

        //   [냐냐 요청] 부화 팝업의 '도감 보기' — 탭만 옮기면 도감이 맨 아래라 못 본 거나 같았다.
        //   그 자리로 내려간다 (2026-09-29). 이제 알 줄과 도감이 한 장이라 그 카드 머리로 간다.
        function openEggCollection() {
            changeTab('records');
            renderEgg();
            //   부드럽게 굴리면 창이 뒤에 있을 때 프레임이 안 돌아 멈춘다 — 바로 세운다 (changeTab 과 같은 이유)
            const sec = document.getElementById('egg-widget');
            if (sec) window.scrollTo(0, Math.max(0, sec.getBoundingClientRect().top + window.scrollY - 80));
        }

        // [냐냐 PATCH] 도감: 희귀도(모으기 힘든 순) 정렬 + '모은 것만 보기' 필터
        let eggCollectionOwnedOnly = true;   // [냐냐 요청] 처음엔 모은 것만 (2026-09-29). 버튼으로 전체를 본다
        const RARITY_ORDER = { legendary: 0, epic: 1, rare: 2, common: 3 }; // 힘든 순
        function toggleEggOwnedOnly() {
            eggCollectionOwnedOnly = !eggCollectionOwnedOnly;
            renderEggCollectionSection();
        }

        //   [냐냐 요청] 등급 딱지를 누르면 그 등급만 본다 (2026-09-21). 맨 앞에 '전체' 를 둔다.
        //   같은 딱지를 다시 누르면 전체로 돌아온다.
        let eggCollectionRarity = 'all';
        function setEggRarityFilter(r) {
            eggCollectionRarity = (eggCollectionRarity === r) ? 'all' : r;
            renderEggCollectionSection();
        }

        // ============================================================
        // [냐냐 요청] 도감의 모은 카드를 누르면 그 낱말로 (2026-10-02).
        //   단어장에 있으면 조회창, 없으면 낱말을 채운 등록 창 (퀴즈의 '등록' 과 같은 길).
        //   못 만난 칸(???)은 누르지 않는다 — 이름이 드러난다.
        //   도감 이름은 'pez (물고기)' 꼴이라 괄호 앞만 쓴다. 관사는 normalizeSpanishAnswer 가 떼고 맞춘다.
        //   ⚠️ 활용형 찾기(findVocabWordByForm)는 쓰지 않는다 — 'vino' 가 venir 로 갈 수 있다.
        // ============================================================
        function creatureSpanish(c) { return String((c && c.name) || '').split(' (')[0].trim(); }
        //   [냐냐 요청] 'pez (물고기)' 를 괄호 없이 두 줄로 — 스페인어 위, 한국어 아래 (2026-10-13). 저장된 이름은 그대로.
        function creatureKorean(c) { const m = String((c && c.name) || '').match(/ \((.*)\)$/); return m ? m[1] : ''; }
        function creatureVocabWord(c) {
            const es = creatureSpanish(c);
            if (!es || typeof vocabulary === 'undefined' || typeof normalizeSpanishAnswer !== 'function') return null;
            const key = normalizeSpanishAnswer(es);
            return vocabulary.find(v => normalizeSpanishAnswer(v.word) === key) || null;
        }
        function openCreatureWord(id) {
            const c = CREATURES.find(x => x.id === id);
            if (!c || !(eggState && eggState.collection || []).includes(id)) return;
            const w = creatureVocabWord(c);
            if (w) { if (typeof openWordView === 'function') openWordView(w.id); return; }
            const es = creatureSpanish(c);
            if (typeof openWordModal !== 'function') return;
            openWordModal();
            const input = document.getElementById('input-word');
            if (input) {
                input.value = es;
                if (typeof handleWordInput === 'function') handleWordInput(es);
            }
            showToast(`"${es}" 등록 창을 열었어요`, "info");
        }

        // ============================================================
        // [냐냐 요청] 도감을 이모지 대신 메달로 (2026-10-13).
        //   game-icons.net 실루엣(CC BY 3.0)을 메달 안에 금속빛으로 찍는다. 테두리 금속 = 희귀도
        //   (일반 동 · 레어 은 · 에픽 금 · 전설 홀로그램). 속성 색으로 테두리를 바꾸면 희귀도가 안 보여서 안 된다.
        //   그림(path)은 700KB 넘어서 js/creature-icons.js 로 따로 두고, 도감을 볼 때·알이 깰 때만 불러온다.
        //   ⚠️ 그 파일은 ?v= 자동 올리기(index.html 훅)에 안 걸린다 — 커밋마다 다시 받지 않게 일부러.
        //      파일을 다시 만들면 CREATURE_ICONS_VER 를 손으로 올릴 것.
        //   맞는 그림이 없는 생물(icon 칸 없음)은 이모지를 메달 안에 넣는다.
        // ============================================================
        const CREATURE_ICONS_VER = '4';   // 2: 환상 생물 26 · 3: 옛날 동물 10 · 4: 음식·자연·보물·무기·탈것·도구·동물 335 (2026-10-13)
        const CREATURE_METAL = {
            common:    { stops: ['#f6d2a8', '#c9844a', '#8a4b1f', '#e2a36b'], disc: ['#3a2416', '#1c110a'] },
            rare:      { stops: ['#ffffff', '#cfd6df', '#7c8696', '#e8edf3'], disc: ['#26334d', '#0e1526'] },
            epic:      { stops: ['#fff6c4', '#f3c742', '#a9761a', '#ffe58a'], disc: ['#2b1d4f', '#120b26'] },
            legendary: { stops: ['#fbcfe8', '#a5f3fc', '#fde68a', '#c4b5fd', '#f0abfc'], disc: ['#101a3d', '#050814'] },
        };
        let creatureIconsPromise = null;
        let creatureIconsFailedAt = 0;   // 못 받은 시각 — 30초 안엔 다시 안 받는다 (다시 그리기 → 또 받기 되풀이 막기)
        function loadCreatureIcons() {
            if (window.CREATURE_ICONS) return Promise.resolve(true);
            if (creatureIconsPromise) return creatureIconsPromise;
            creatureIconsPromise = new Promise(resolve => {
                const s = document.createElement('script');
                s.src = 'js/creature-icons.js?v=' + CREATURE_ICONS_VER;
                s.onload = () => resolve(!!window.CREATURE_ICONS);
                //   못 받으면(오프라인 등) 이모지로 그리고, 다음에 도감을 열 때 다시 받아 본다
                s.onerror = () => { creatureIconsPromise = null; creatureIconsFailedAt = Date.now(); s.remove(); resolve(false); };
                document.head.appendChild(s);
            });
            return creatureIconsPromise;
        }

        //   메달 한 개. locked 면 그림 대신 '?' (못 만난 칸 — 이름·모양이 드러나면 안 된다)
        //   그라데이션 id 가 겹치면 다른 메달 색을 끌어다 쓰니 메달마다 번호를 새로 붙인다.
        let creatureMedalSeq = 0;
        //   메달 안의 그림 — 실루엣 / 이모지(맞는 그림 없음·못 받음) / 빈칸(받는 중) / '?'(못 만남)
        const creatureIconFitCache = {};
        function creatureIconTransform(key, ds) {
            const plain = 'translate(37 37) scale(0.246)';   // 512 판 그림 (거의 전부)
            if (String(key).indexOf('badges/') !== 0) return plain;
            if (creatureIconFitCache[key]) return creatureIconFitCache[key];
            try {
                const ns = 'http://www.w3.org/2000/svg';
                const svg = document.createElementNS(ns, 'svg');
                svg.setAttribute('style', 'position:absolute;left:-9999px;top:0;width:600px;height:600px');
                const g = document.createElementNS(ns, 'g');
                ds.forEach(d => { const p = document.createElementNS(ns, 'path'); p.setAttribute('d', d); g.appendChild(p); });
                svg.appendChild(g); document.body.appendChild(svg);
                const b = g.getBBox();
                svg.remove();
                if (!b.width || !b.height) return plain;
                const s = 118 / Math.max(b.width, b.height);
                const tx = 100 - (b.x + b.width / 2) * s, ty = 100 - (b.y + b.height / 2) * s;
                return (creatureIconFitCache[key] = `translate(${tx.toFixed(1)} ${ty.toFixed(1)}) scale(${s.toFixed(3)})`);
            } catch (e) { return 'translate(37 37) scale(0.492)'; }
        }
        function creatureMedalInner(c, id, fill, locked) {
            const ds = (!locked && c.icon && window.CREATURE_ICONS) ? window.CREATURE_ICONS[c.icon] : null;
            if (locked) return `<text x="100" y="104" text-anchor="middle" dominant-baseline="central" font-size="78" font-weight="900" fill="url(#${fill})" opacity=".55" font-family="system-ui,sans-serif">?</text>`;
            //   [냐냐 지적] 왕관이 너무 작았다 (2026-10-15) — 'badges/' 묶음 10개(왕관·해·달·잎·구름·동전…)는
            //   512 판이 아니라 256 판에, 그것도 가운데 절반에만 그려져 있어서 1/4 크기로 나왔다.
            //   그 묶음은 그림의 실제 크기(getBBox)를 재서 다른 메달 그림만 하게(가로세로 큰 쪽 118) 가운데에 맞춘다.
            if (ds) return `<g transform="${creatureIconTransform(c.icon, ds)}" filter="url(#s${id})">${ds.map(d => `<path d="${d}" fill="url(#${fill})"/>`).join('')}</g>`;
            if (c.icon && !creatureIconsFailedAt) return '';   // 그림 받는 중 — 다 받으면 다시 그린다
            return `<text x="100" y="106" text-anchor="middle" dominant-baseline="central" font-size="80">${c.emoji}</text>`;
        }
        const svgStops = arr => arr.map((col, i) => `<stop offset="${(i / (arr.length - 1)).toFixed(2)}" stop-color="${col}"/>`).join('');

        //   color: 전설만 — 'aurora'(무지개 홀로그램) · 'fuego' · 'agua' · 'bosque' · 'noche'. 없으면 무지개.
        function creatureMedalSvg(c, size, locked, color) {
            if (c.rarity === 'legendary' && !locked && color && LEGEND_ELEM[color]) return legendElemMedalSvg(c, size, color);
            const m = CREATURE_METAL[c.rarity] || CREATURE_METAL.common;
            const id = 'cm' + (++creatureMedalSeq);
            const holo = c.rarity === 'legendary';
            const rays = Array.from({ length: 24 }, (_, i) => `<rect x="99" y="14" width="2" height="8" rx="1" transform="rotate(${i * 15} 100 100)"/>`).join('');
            const stars = holo ? Array.from({ length: 14 }, (_, i) => {
                const a = i * 2.39996, r = 20 + (i * 37) % 48;
                return `<circle cx="${(100 + Math.cos(a) * r).toFixed(1)}" cy="${(100 + Math.sin(a) * r).toFixed(1)}" r="${(0.6 + (i % 3) * 0.4).toFixed(1)}" fill="#fff" opacity="${0.35 + (i % 4) * 0.15}"/>`;
            }).join('') : '';
            return `<svg viewBox="0 0 200 200" width="${size}" height="${size}" aria-hidden="true"><defs>
                <linearGradient id="m${id}" x1="0" y1="0" x2="1" y2="1">${svgStops(m.stops)}</linearGradient>
                <radialGradient id="d${id}" cx="40%" cy="35%" r="75%"><stop offset="0" stop-color="${m.disc[0]}"/><stop offset="1" stop-color="${m.disc[1]}"/></radialGradient>
                <filter id="s${id}" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="2.5" stdDeviation="2" flood-color="#000" flood-opacity=".55"/></filter>
            </defs>
            ${holo ? `<circle cx="100" cy="100" r="98" fill="url(#m${id})" opacity=".25"/>` : ''}
            <circle cx="100" cy="100" r="90" fill="url(#m${id})"/>
            <circle cx="100" cy="100" r="90" fill="none" stroke="#000" stroke-opacity=".35" stroke-width="1.5"/>
            <g fill="#000" opacity=".22">${rays}</g>
            <circle cx="100" cy="100" r="76" fill="url(#d${id})" stroke="#000" stroke-opacity=".5" stroke-width="2"/>
            <circle cx="100" cy="100" r="72" fill="none" stroke="url(#m${id})" stroke-width="1.2" stroke-dasharray="2 4" opacity=".8"/>
            ${stars}${creatureMedalInner(c, id, 'm' + id, locked)}</svg>`;
        }

        // ============================================================
        // [냐냐 요청] 전설 = 오로라 계열 5가지 (2026-10-13).
        //   무지개(홀로그램) · 불 · 물 · 숲 · 밤. 속성 변종은 전설에만 있다 — 전설끼리라 테두리 장식까지
        //   속성마다 달라도 희귀도가 안 헷갈린다 (냐냐님이 고른 견본: 불꽃·물결·잎·별과 초승달 테두리).
        //   깰 때 다섯 중 하나가 같은 확률로 나온다. 도감은 생물 한 칸, 모은 색은 카드에 점으로.
        // ============================================================
        const LEGEND_COLORS = [
            { key: 'aurora', ko: '무지개', badge: '🌈', dot: 'linear-gradient(135deg,#fbcfe8,#a5f3fc,#fde68a,#c4b5fd)' },
            { key: 'fuego',  ko: '불',     badge: '🔥', dot: '#ff9f43' },
            { key: 'agua',   ko: '물',     badge: '💧', dot: '#38bdf8' },
            { key: 'bosque', ko: '숲',     badge: '🍃', dot: '#86c55a' },
            { key: 'noche',  ko: '밤',     badge: '🌙', dot: '#a78bfa' },
        ];
        const LEGEND_ELEM = {
            fuego:  { ring: ['#ffe29a', '#ff9f43', '#d9480f', '#ffb86b'], disc: ['#5a1208', '#1f0603'], fill: ['#fff3b0', '#ffb347', '#ff5e3a'] },
            agua:   { ring: ['#e0f7ff', '#7dd3fc', '#0369a1', '#bae6fd'], disc: ['#0c3a5e', '#04121f'], fill: ['#ffffff', '#a5f3fc', '#38bdf8'] },
            bosque: { ring: ['#ecfccb', '#86c55a', '#3f6212', '#bef264'], disc: ['#163b1c', '#07140a'], fill: ['#fefce8', '#bef264', '#65a30d'] },
            noche:  { ring: ['#f5f3ff', '#c4b5fd', '#5b21b6', '#ddd6fe'], disc: ['#1e1450', '#070418'], fill: ['#ffffff', '#ddd6fe', '#a78bfa'] },
        };
        //   모은 오로라 색 — 예전에 깬 전설(색 기록 없음)은 무지개 하나로 친다
        function creatureLegendColors(id) {
            if (!eggState.legendColors || typeof eggState.legendColors !== 'object') eggState.legendColors = {};
            const got = eggState.legendColors[id];
            if (Array.isArray(got) && got.length) return got.slice();
            return eggState.collection.includes(id) ? ['aurora'] : [];
        }
        //   [냐냐 요청] 카드의 모은 색 점을 누르면 그 색 메달을 크게 (2026-10-13)
        function showLegendColorMedal(id, key) {
            const c = CREATURES.find(x => x.id === id);
            const lc = LEGEND_COLORS.find(x => x.key === key);
            if (!c || !lc || !creatureLegendColors(id).includes(key)) return;
            showConfirm(`${lc.badge} ${lc.ko} 오로라`, `${creatureSpanish(c)}\n${creatureKorean(c)}`, () => {}, {
                okLabel: '닫기', okStyle: 'primary', hideCancel: true,
                artHtml: creatureMedalSvg(c, 168, false, key)
            });
        }
        function legendElemMedalSvg(c, size, kind) {
            const e = LEGEND_ELEM[kind];
            const id = 'cm' + (++creatureMedalSeq);
            const around = (n, fn) => Array.from({ length: n }, (_, i) => fn(i * 360 / n)).join('');
            const ring = {
                fuego: around(16, a => `<path transform="rotate(${a} 100 100)" d="M100 2 C106 10 104 14 100 16 C96 14 94 10 100 2Z" fill="url(#r${id})" stroke="#9a2a06" stroke-width=".8"/>`)
                    + around(16, a => `<path transform="rotate(${a + 11.25} 100 100)" d="M100 6 C104 11 103 14 100 15 C97 14 96 11 100 6Z" fill="#ffd166" opacity=".9"/>`),
                agua: around(20, a => `<path transform="rotate(${a} 100 100)" d="M90 9 Q95 3 100 9 Q105 3 110 9" fill="none" stroke="#e0f7ff" stroke-width="2.2" stroke-linecap="round"/>`)
                    + around(6, a => `<path transform="rotate(${a + 15} 100 100)" d="M100 1 C103 6 104 9 100 11 C96 9 97 6 100 1Z" fill="#7dd3fc" stroke="#0369a1" stroke-width=".8"/>`),
                bosque: around(18, a => `<path transform="rotate(${a} 100 100)" d="M100 4 C108 6 108 13 100 15 C92 13 92 6 100 4Z M100 5 L100 14" fill="#86c55a" stroke="#3f6212" stroke-width="1"/>`)
                    + `<circle cx="100" cy="100" r="93" fill="none" stroke="#3f6212" stroke-width="1.2" stroke-dasharray="1 3"/>`,
                noche: around(12, a => `<path transform="rotate(${a} 100 100) translate(100 7) scale(.55)" d="M0 -10 C1 -3 3 -1 10 0 C3 1 1 3 0 10 C-1 3 -3 1 -10 0 C-3 -1 -1 -3 0 -10Z" fill="#fef9c3"/>`)
                    + `<path d="M88 4 A14 14 0 1 0 112 4 A11 11 0 1 1 88 4Z" fill="#fde68a" stroke="#a16207" stroke-width="1" transform="translate(0 -1)"/>`,
            }[kind];
            const disc = {
                noche: Array.from({ length: 16 }, (_, i) => { const a = i * 2.39996, r = 18 + (i * 37) % 50; return `<circle cx="${(100 + Math.cos(a) * r).toFixed(1)}" cy="${(100 + Math.sin(a) * r).toFixed(1)}" r="${(0.6 + (i % 3) * 0.45).toFixed(1)}" fill="#fff" opacity="${0.3 + (i % 4) * 0.15}"/>`; }).join(''),
                agua: `<path d="M30 136 Q50 128 70 136 T110 136 T150 136 T190 136 L190 180 L10 180Z" fill="#38bdf8" opacity=".12"/><path d="M20 150 Q40 142 60 150 T100 150 T140 150 T180 150" fill="none" stroke="#7dd3fc" stroke-width="1.5" opacity=".35"/>`,
                fuego: `<radialGradient id="e${id}" cx="50%" cy="90%" r="60%"><stop offset="0" stop-color="#ff7a18" stop-opacity=".45"/><stop offset="1" stop-color="#ff7a18" stop-opacity="0"/></radialGradient><circle cx="100" cy="100" r="76" fill="url(#e${id})"/>`,
                bosque: `<path d="M40 150 Q60 120 70 150 M150 152 Q140 124 128 150" stroke="#4d7c0f" stroke-width="2" fill="none" opacity=".5"/><circle cx="58" cy="60" r="2" fill="#bef264" opacity=".5"/><circle cx="146" cy="68" r="1.6" fill="#bef264" opacity=".5"/><circle cx="132" cy="44" r="1.2" fill="#bef264" opacity=".5"/>`,
            }[kind];
            const ticks = Array.from({ length: 24 }, (_, i) => `<rect x="99" y="16" width="2" height="7" rx="1" transform="rotate(${i * 15} 100 100)"/>`).join('');
            return `<svg viewBox="-6 -6 212 212" width="${size}" height="${size}" aria-hidden="true"><defs>
                <linearGradient id="r${id}" x1="0" y1="0" x2="1" y2="1">${svgStops(e.ring)}</linearGradient>
                <linearGradient id="f${id}" x1="0" y1="0" x2="0" y2="1">${svgStops(e.fill)}</linearGradient>
                <radialGradient id="d${id}" cx="40%" cy="35%" r="75%"><stop offset="0" stop-color="${e.disc[0]}"/><stop offset="1" stop-color="${e.disc[1]}"/></radialGradient>
                <filter id="s${id}" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="2.5" stdDeviation="2" flood-color="#000" flood-opacity=".6"/></filter>
                <clipPath id="c${id}"><circle cx="100" cy="100" r="76"/></clipPath>
            </defs>
            ${ring}
            <circle cx="100" cy="100" r="88" fill="url(#r${id})"/>
            <circle cx="100" cy="100" r="88" fill="none" stroke="#000" stroke-opacity=".35" stroke-width="1.5"/>
            <g fill="#000" opacity=".2">${ticks}</g>
            <circle cx="100" cy="100" r="76" fill="url(#d${id})" stroke="#000" stroke-opacity=".5" stroke-width="2"/>
            <g clip-path="url(#c${id})">${disc}</g>
            <circle cx="100" cy="100" r="72" fill="none" stroke="url(#r${id})" stroke-width="1.2" stroke-dasharray="2 4" opacity=".8"/>
            ${creatureMedalInner(c, id, 'f' + id, false)}</svg>`;
        }

        function renderCollectionGrid() {
            if (!eggState) eggState = defaultEggState();
            if (!Array.isArray(eggState.collection)) eggState.collection = [];
            const owned = new Set(eggState.collection);
            const counts = {};
            eggState.collection.forEach(id => counts[id] = (counts[id] || 0) + 1);
            //   [냐냐 요청] 카드에 그 메달로 받은 적립금 (2026-10-16) — 여러 번 받았으면 합친 것
            const wonBy = {}, spinBy = {};
            ((typeof ensureRewardState === 'function' && ensureRewardState()) || { earned: [] }).earned.forEach(x => {
                if (!x || !x.id) return;
                if (x.amt == null) spinBy[x.id] = (spinBy[x.id] || 0) + 1;   // 안 돌린 룰렛
                else wonBy[x.id] = (wonBy[x.id] || 0) + (Number(x.amt) || 0);   // 꽝(0)도 '돌렸음' 으로 남긴다 — 아래에서 💣꽝
            });

            // 희귀도 순 정렬 (전설 → 에픽 → 레어 → 일반), 같은 등급이면 원래 순서 유지
            let list = CREATURES.map((c, i) => ({ ...c, _i: i }))
                .sort((a, b) => (RARITY_ORDER[a.rarity] - RARITY_ORDER[b.rarity]) || (a._i - b._i));
            if (eggCollectionOwnedOnly) list = list.filter(c => owned.has(c.id));
            if (eggCollectionRarity !== 'all') list = list.filter(c => c.rarity === eggCollectionRarity);
            //   메달 그림은 학습기록 탭에서 도감이 보일 때만 받는다 (앱 켤 때마다 700KB 받지 않게)
            if (!window.CREATURE_ICONS && !creatureIconsPromise && activeTab === 'records'
                && Date.now() - creatureIconsFailedAt > 30000
                && list.some(c => c.icon && owned.has(c.id))) {
                loadCreatureIcons().then(() => renderEggCollectionSection());
            }

            // 등급별 수집 현황 요약 — 누르면 그 등급만 본다 (맨 앞은 '전체')
            const chip = (key, star, label, color, bg, got, total) => {
                const on = (eggCollectionRarity === key);
                return `<button type="button" onclick="setEggRarityFilter('${key}')" title="${label}만 보기"
                    class="text-[10px] font-bold ${color} ${bg} px-1.5 py-0.5 rounded-md border transition-all ${on ? 'border-slate-400 ring-1 ring-slate-300' : 'border-transparent hover:border-slate-200'}">${star} ${label} ${got}/${total}</button>`;
            };
            const summary = chip('all', '🗂️', '전체', 'text-slate-600', 'bg-slate-100',
                    new Set(eggState.collection).size, CREATURES.length)
                + ['legendary', 'epic', 'rare', 'common'].map(r => {
                    const info = RARITY_INFO[r];
                    const total = CREATURES.filter(c => c.rarity === r).length;
                    const got = CREATURES.filter(c => c.rarity === r && owned.has(c.id)).length;
                    return chip(r, info.star, info.label, info.color, info.bg, got, total);
                }).join('');

            const cells = list.map(c => {
                const has = owned.has(c.id);
                const info = RARITY_INFO[c.rarity];
                if (has) {
                    const inVocab = !!creatureVocabWord(c);
                    const legend = c.rarity === 'legendary' ? creatureLegendColors(c.id) : null;
                    //   [냐냐 요청] 가로 카드 — 메달 왼쪽 크게, 이름·설명 오른쪽 (2026-10-13). 세로 3칸일 땐 메달이 작아 보였다.
                    return `<div onclick="openCreatureWord('${c.id}')" title="${inVocab ? '단어장에서 보기' : '단어장에 등록하기'}" class="relative flex items-center gap-3 p-2.5 pr-3 rounded-2xl ${info.bg} ${info.border || 'border border-slate-100'} ${c.rarity === 'legendary' ? 'legend-shine' : ''} cursor-pointer hover:brightness-95 transition-all">
                        <span class="absolute bottom-1 right-1.5 flex items-center gap-1 text-[10px]">${spinBy[c.id] ? `<button type="button" onclick="openCreatureRoulette('${c.id}', event)" title="안 돌린 룰렛 — 눌러서 돌리기" class="inline-flex items-center gap-0.5 font-black text-amber-600 hover:scale-110 transition-transform">${rouletteIconSvg(16)}${spinBy[c.id] > 1 ? `<span>×${spinBy[c.id]}</span>` : ''}</button>` : ''}${(c.id in wonBy) ? (wonBy[c.id] ? `<span class="font-black text-amber-700">💰${fmtWon(wonBy[c.id])}</span>` : `<span class="font-black text-slate-400" title="룰렛에서 꽝이 나왔어요">💣꽝</span>`) : ''}<span class="${inVocab ? '' : 'font-black text-violet-500'}">${inVocab ? '📖' : '＋'}</span></span>
                        ${counts[c.id] > 1 ? `<span class="absolute top-1 right-1.5 text-[10px] font-black ${info.color} bg-white/80 rounded-full px-1.5 py-0.5 shadow-sm">×${counts[c.id]}</span>` : ''}
                        <span class="shrink-0">${creatureMedalSvg(c, 88, false, legend ? legend[legend.length - 1] : null)}</span>
                        <div class="min-w-0 flex-1 space-y-1">
                            <p class="text-[9px] leading-none">${info.star}</p>
                            <div>
                                <p class="text-sm font-black ${info.color} leading-tight break-words">${creatureSpanish(c)}</p>
                                <p class="text-[11px] font-bold text-slate-400 leading-tight">${creatureKorean(c)}</p>
                            </div>
                            <p class="text-[11px] text-slate-600 leading-snug">${c.desc}</p>
                            ${legend ? `<p class="flex items-center gap-1 pt-0.5" title="모은 오로라 색 ${legend.length}/${LEGEND_COLORS.length}">${LEGEND_COLORS.map(lc => legend.includes(lc.key)
                                ? `<button type="button" onclick="event.stopPropagation(); showLegendColorMedal('${c.id}', '${lc.key}')" title="${lc.ko} 메달 보기" class="p-0.5 -m-0.5 rounded-full hover:scale-125 transition-transform"><span class="block w-2.5 h-2.5 rounded-full ring-1 ring-black/10" style="background:${lc.dot}"></span></button>`
                                : `<span class="w-2.5 h-2.5 rounded-full border border-slate-300 bg-white/60"></span>`).join('')}<span class="text-[9px] font-bold text-amber-700 ml-0.5">${legend.length}/${LEGEND_COLORS.length}</span></p>` : ''}
                        </div>
                    </div>`;
                } else {
                    return `<div class="relative flex items-center gap-3 p-2.5 pr-3 rounded-2xl bg-slate-50 border border-slate-100 opacity-60">
                        <span class="shrink-0">${creatureMedalSvg(c, 88, true)}</span>
                        <div class="min-w-0 flex-1 space-y-1">
                            <p class="text-[9px] leading-none opacity-50">${info.star}</p>
                            <p class="text-sm font-bold text-slate-300 leading-tight">???</p>
                            <p class="text-[11px] text-slate-400">아직 못 만났어요</p>
                        </div>
                    </div>`;
                }
            }).join('');

            const emptyMsg = (eggCollectionOwnedOnly && list.length === 0)
                ? '<p class="text-xs text-slate-400 text-center py-6">아직 모은 메달이 없어요! 보물상자를 열어 보세요 🗝️</p>'
                : ((list.length === 0)
                    ? '<p class="text-xs text-slate-400 text-center py-6">이 등급은 아직 없어요 🗝️</p>' : '');

            return `
                <div class="mt-3 space-y-2">
                    <div class="flex items-center justify-between gap-2 flex-wrap">
                        <div class="flex items-center gap-1 flex-wrap">${summary}</div>
                        <button onclick="toggleEggOwnedOnly()" class="text-[10px] font-bold px-2 py-1 rounded-lg border transition-all ${eggCollectionOwnedOnly ? 'border-violet-500 bg-violet-50 text-violet-600' : 'border-slate-200 bg-white text-slate-500 hover:bg-slate-50'}">
                            <i class="fa-solid ${eggCollectionOwnedOnly ? 'fa-check' : 'fa-eye'} text-[9px] mr-0.5"></i>모은 것만 보기
                        </button>
                    </div>
                    ${emptyMsg}
                    <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">${cells}</div>
                    <p class="text-[10px] text-slate-400 text-center pt-1">메달 그림: Lorc · Delapouite 외 (<a href="https://game-icons.net" target="_blank" rel="noopener" class="underline hover:text-slate-500">game-icons.net</a>, CC BY 3.0)</p>
                </div>`;
        }

        // [냐냐 PATCH] 학습 달력 상태
        let calView = 'month'; // 'month' | 'year' | 'decade'
        let calYear = new Date().getFullYear();
        let calMonth = new Date().getMonth(); // 0-11

        // [냐냐 요청] 그날 학습장에서 한 일의 개수 — 달력 진하기·✗ 표시·연속 학습일이 전부 이 하나를 쓴다.
        //   '한 일'만 센다: 마스터/완벽 달성 수는 퀴즈·복습의 결과라 같이 세면 한 번 한 걸 두 번 세게 됨.
        //   [냐냐 요청] 연습(스스로 돌린 쓰기·동사변형·빈칸)과 숫자 쓰기도 '한 일' (2026-10-10) — 숫자 쓰기는 일지 표에서 '연습' 칸에 합친다.
        function dayPracticeCount(d) {
            return d ? (d.practiceCount || 0) + (d.numTotal || 0) : 0;
        }
        function dayActivity(dateStr) {
            const d = nyanyaDiary[dateStr];
            if (!d) return 0;
            return (d.quizTotal || 0) + (d.aiSessions || 0) + (d.newWordsCount || 0)
                 + (d.reviewCount || 0) + (d.gameCount || 0) + (d.newGrammarCount || 0)
                 + dayPracticeCount(d);
        }
        //   달력 진하기용 — 첨삭은 문장마다 4 (dayEssayBonus). 개수(dayActivity)는 연속·✗·'N개 학습' 이 그대로 쓴다
        function dayEffort(dateStr) {
            return dayActivity(dateStr) + dayEssayBonus(nyanyaDiary[dateStr]);
        }
        function fmtDate(dt) {
            return `${dt.getFullYear()}-${String(dt.getMonth()+1).padStart(2,'0')}-${String(dt.getDate()).padStart(2,'0')}`;
        }
        // 상대평가 색상: 그 화면에서 가장 많이 한 값(maxVal) 대비 비율로 진하기 결정 (12단계)
        function calColor(n, maxVal) {
            if (n === 0) return 'bg-slate-100 border border-slate-200 text-slate-400';
            const ratio = maxVal > 0 ? n / maxVal : 0;
            // 12단계 색상 (연함 → 진함)
            const steps = [
                'bg-emerald-50 text-emerald-700',
                'bg-emerald-100 text-emerald-700',
                'bg-emerald-200 text-emerald-800',
                'bg-emerald-300 text-emerald-900',
                'bg-emerald-400 text-white',
                'bg-emerald-500 text-white',
                'bg-emerald-600 text-white',
                'bg-emerald-700 text-white',
                'bg-emerald-800 text-white',
                'bg-teal-800 text-white',
                'bg-teal-900 text-white',
                'bg-emerald-950 text-white',
            ];
            // ratio 0~1 을 1~12 단계로 매핑 (최소 1단계)
            let idx = Math.ceil(ratio * steps.length) - 1;
            if (idx < 0) idx = 0;
            if (idx >= steps.length) idx = steps.length - 1;
            return steps[idx];
        }

        // [냐냐 요청] 지금 펼쳐둔 날. 다시 그려도 보던 날을 그대로 이어간다 (기본은 오늘).
        let calSelectedDay = null;

        // [냐냐 PATCH] 달력 날짜 클릭 → 그날 상세 기록 (툴팁이 안 보일 때도 확실히 보이게)
        function showCalendarDayDetail(ds) {
            const box = document.getElementById('calendar-day-detail');
            if (!box) return;
            const prevPicked = calSelectedDay;
            calSelectedDay = ds;
            const log = (nyanyaDiary && nyanyaDiary[ds]) || {};
            // [냐냐 요청] 서식은 없앤 '일일 학습 일지' 것을 그대로 쓴다 — 그쪽이 읽기 편했다.
            //   퀴즈는 일지처럼 '맞은 수/푼 수' 로 낸다 (달력은 푼 수만 보여주고 있었다).
            // ============================================================
            // [냐냐 요청] 일지를 표로 (2026-09-17).
            //   열 = 단어 · 관용구 · 문법 (헤더 줄과 같은 차례·색), 줄 = 등록 · 마스터 · 약점, 맨 밑에 복습.
            //   퀴즈·AI 첨삭·미니 게임은 뺐다 — 학습기록 그래프에 있다.
            //   ⚠️ 뺀 것도 기록은 계속 쌓인다. 알 키우기와 '총 N개 활동' 이 그걸로 센다.
            //   관용구 등록은 따로 세지 않고 표현마다 적힌 등록일(addedAt)로 센다 — 9/15 부터 있다.
            // ============================================================
            const idiomRegOn = (day) => {
                let n = 0;
                (vocabulary || []).forEach(w => (typeof wordIdiomList === 'function' ? wordIdiomList(w) : []).forEach(it => {
                    if (it && it.addedAt && getLocalDateString(new Date(Number(it.addedAt))) === day) n++;
                }));
                return n;
            };
            const cells = {
                reg:    [log.newWordsCount || 0, idiomRegOn(ds), log.newGrammarCount || 0],
                //   [냐냐 지적] 마스터·약점은 적어둔 숫자 대신 그 날 목록으로 센다 (diaryFlagCount).
                //   그래야 셈을 고칠 때 지난 날도 같이 맞는다 — 목록이 온전한 날부터다.
                master: ['master-word', 'master-idiom', 'master-grammar'].map(k => diaryFlagCount(ds, log, k)),
                weak:   ['weak-word', 'weak-idiom', 'weak-grammar'].map(k => diaryFlagCount(ds, log, k))
            };
            const reviewN = log.reviewCount || 0;
            //   [냐냐 요청] 복습 칸 옆에 남긴 개수 '−N' (2026-10-09) — 오늘은 지금 남은 수, 지난날은 그날 마지막으로 적힌 수.
            //   기록이 생긴 10/9 부터만 나온다.
            const reviewLeftN = ds < STREAK_REVIEW_RULE_FROM ? 0
                : (ds === getLocalDateString() ? (todayReviewLeft() || 0) : (log.reviewLeft || 0));
            //   [냐냐 요청] 그날 곡선을 졸업한 수 '🎓N' — 한 수 옆에, 오늘도 지난날과 같이 (2026-10-13). 졸업 '예정' 은 오늘 칸에 안 띄운다.
            const gradN = countGraduatedOn(ds);
            //   [냐냐 결정] 마스터·약점 칸은 넷팅이라 음수가 될 수 있다 (2026-09-22).
            //   '총 N개 활동' 에서는 음수를 0 으로 본다 — 약점이 풀린 건 활동이 아니라 결과이고,
            //   그 활동(복습·첨삭)은 아래 줄에서 이미 세고 있다.
            const shownTotal = [...cells.reg, ...cells.master, ...cells.weak].reduce((a, b) => a + Math.max(0, b), 0)
                + reviewN + dayPracticeCount(log) + (log.aiSessions || 0);
            //   '총 N개 활동' 과 '쉬어갔네요' 판단은 예전처럼 뺀 활동까지 센다 — 퀴즈만 푼 날도 쉰 날이 아니다
            const total = shownTotal + (log.quizTotal || 0) + (log.gameCount || 0);   // 퀴즈·게임은 표에 없지만 활동이다
            //   [냐냐 요청] 색은 줄이고 세로선을 넣는다 (2026-09-17).
            //   열 이름은 어두운 한 색, 숫자는 그 줄 이름과 같은 색 (등록 어둡게 · 마스터 초록 · 약점 빨강),
            //   0 은 옅게, 복습 줄은 색 없이.
            const COLS = ['단어', '관용구', '문법'];
            const ROWS = [['reg', '등록', 'text-slate-700'], ['master', '마스터', 'text-emerald-600'], ['weak', '약점', 'text-rose-500']];
            const VLINE = 'border-l border-slate-200';
            // ============================================================
            // [냐냐 요청] 복습 줄도 위 세 칸 선 그대로 단어 · 관용구 · 문법으로 (2026-10-15) — 한 칸이라 자리가 남았다.
            //   단어·관용구는 일지에 적힌 번호(reviewIds)로 세고, 문법은 나머지다 — 문법 복습 미션은 번호 없이 적힌다.
            //   번호가 없던 옛날은 나눌 수 없어 예전처럼 한 칸. 🎓 졸업·−남은 것도 그 갈래 것만.
            //   남은 것을 갈래별로 적기 시작한 건 10/15 부터라, 그 전 날은 '복습' 이름 밑에 합친 −N 을 둔다.
            // ============================================================
            //   [냐냐 지적] 10/12 문법이 10 으로 나왔다 (팝업은 3) — 번호 없이 적힌 복습(첨삭 덤 복습에 번호를 붙이기 전)까지
            //   '나머지 = 문법' 으로 몰았기 때문. 문법은 문법 번호 + 문법 복습 번역 기록으로 세고,
            //   그래도 어느 갈래인지 모르는 복습이 남는 날(10/12 이전 며칠)은 나누지 않고 예전처럼 한 칸.
            //   [냐냐 지적] 오늘 칸이 다시 한 칸으로 합쳐졌다 (2026-10-16) — 갈래 모르는 복습 1개 때문에.
            //   남은 것을 갈래별로 아는 날(오늘·10/15 부터)은 늘 세 칸으로 나누고, 모르는 몫은 '복습' 밑에 +N 으로 따로.
            const reviewLeftBy = ds < STREAK_REVIEW_RULE_FROM ? null
                : (ds === getLocalDateString() ? todayReviewLeftBy() : (Array.isArray(log.reviewLeftBy) ? log.reviewLeftBy : null));
            const rIds = Array.isArray(log.reviewIds) ? log.reviewIds : [];
            let reviewSplit = null, reviewUnknown = 0;
            if (rIds.length || !reviewN || reviewLeftBy) {
                const p = diaryReviewParts(ds, log);
                const split = [p.word.length, p.idiom.length, p.grammar.length + p.rv.length];
                const rest = Math.max(0, reviewN - split[0] - split[1] - split[2]);
                if (!rest || reviewLeftBy) { reviewSplit = split; reviewUnknown = rest; }
            }
            const aiN = log.aiSessions || 0;
            const practiceN = dayPracticeCount(log);   // 숫자 쓰기 포함
            //   [냐냐 요청] 전부 가운데 정렬 · '개' 없이 · 세 열 너비는 같게 (table-fixed + colgroup) (2026-09-17)
            //   [냐냐 요청] 숫자를 누르면 그 날 무엇이었는지 (openDiaryDetail)
            //   [냐냐 요청] 0 인 칸도 눌러서 열린다 (2026-09-22) — 팝업 안에서 탭으로 오가니
            //   0 이라고 막아두면 그 갈래로 건너갈 길이 없다. 색만 흐리게 둔다.
            //   [냐냐 요청] 음수는 뜻이 뒤집히니 색도 뒤집는다 (2026-09-22):
            //     약점 −1 = 약점이 줄었다 (좋은 일) → 연초록 / 마스터 −1 = 마스터가 풀렸다 → 연빨강.
            //     0 은 '아무 일 없음' 자리라 연회색 그대로.
            //   [냐냐 결정] 바탕은 **좋은 일 / 아쉬운 일**, 글자는 **어느 줄인지** (2026-09-22).
            //     마스터 +·약점 − → 연초록 / 약점 +·마스터 − → 연빨강. 0 은 바탕 없이 연회색.
            //     등록 줄은 중립이다 — 좋고 나쁨이 아니라 그냥 한 일이라 바탕을 안 칠한다.
            const num = (v, color, what) => `<td class="${VLINE} p-0">
                <button type="button" onclick="openDiaryDetail('${ds}', '${what}')" class="w-full py-1 text-center font-black ${v === 0 ? 'text-slate-300' : color} ${diaryCellBg(String(what).split('-')[0], v)} hover:bg-white rounded transition-colors">${v}</button></td>`;
            const cellBtn = (v, what, span) => `<td ${span ? `colspan="${span}"` : ''} class="${VLINE} p-0">${v > 0
                ? `<button type="button" onclick="openDiaryDetail('${ds}', '${what}')" class="w-full py-1.5 text-center font-black text-slate-700 hover:bg-white rounded transition-colors">${v}</button>`
                : `<span class="block py-1.5 text-center font-black text-slate-300">${v}</span>`}</td>`;
            const grid = `
                <table class="w-full table-fixed text-xs">
                    <colgroup><col style="width:25%"><col style="width:25%"><col style="width:25%"><col style="width:25%"></colgroup>
                    <thead><tr>
                        <th></th>
                        ${COLS.map(t => `<th class="text-center pb-1 text-[10px] font-black text-slate-700 ${VLINE}">${t}</th>`).join('')}
                    </tr></thead>
                    <tbody>
                        ${ROWS.map(([key, label, color]) => `<tr class="border-t border-slate-200">
                            <td class="text-center py-1 text-[11px] font-bold ${color}">${label}</td>
                            ${cells[key].map((v, ci) => num(v, color, `${key === 'reg' ? 'reg' : key === 'master' ? 'master' : 'weak'}-${['word', 'idiom', 'grammar'][ci]}`)).join('')}
                        </tr>`).join('')}
                        ${/* [냐냐 요청] 첫 줄은 복습만, 그 밑 네 칸을 둘씩 나눠 연습·첨삭 (2026-09-18).
                             복습 = 오늘의 복습에서 푼 것 (문법 복습 번역 포함)
                             연습 = 스스로 돌린 쓰기·동사변형·빈칸 / 첨삭 = 번역·질문·작문 미션 */''}
                        <tr class="border-t border-slate-200">
                            <td class="text-center py-1.5 text-[11px] font-bold text-slate-700">복습${reviewSplit && reviewLeftN > 0 && !reviewLeftBy ? `<span class="block text-[10px] text-rose-400" title="${ds === getLocalDateString() ? '오늘 남은 복습' : '이 날 남기고 끝낸 복습'} ${reviewLeftN}개">−${reviewLeftN}</span>` : ''}${reviewUnknown ? `<span class="block text-[10px] text-slate-400" title="어느 갈래인지 기록이 없는 복습 ${reviewUnknown}개">+${reviewUnknown}</span>` : ''}</td>
                            ${reviewSplit ? reviewSplit.map((v, ci) => {
                                const g = countGraduatedOn(ds, 'wig'[ci]), l = reviewLeftBy ? (reviewLeftBy[ci] || 0) : 0;
                                const tip = [g ? `이 날 졸업 ${g}개` : '', l ? `${ds === getLocalDateString() ? '오늘 남은 복습' : '이 날 남기고 끝낸 복습'} ${l}개` : ''].filter(Boolean).join(' · ');
                                return `<td class="${VLINE} p-0"><button type="button" onclick="openDiaryDetail('${ds}', 'review', '${['word', 'idiom', 'grammar'][ci]}')"${tip ? ` title="${tip}"` : ''} class="w-full py-1.5 flex flex-wrap items-baseline justify-center gap-x-1 font-black hover:bg-white rounded transition-colors">
                                    <span class="${v > 0 ? 'text-slate-700' : 'text-slate-300'}">${v}</span>${g ? `<span class="text-[10px] text-emerald-600">🎓${g}</span>` : ''}${l > 0 ? `<span class="text-[10px] text-rose-400">−${l}</span>` : ''}</button></td>`;
                              }).join('')
                            : (reviewLeftN > 0 || gradN > 0)
                                ? `<td colspan="3" class="${VLINE} p-0"><button type="button" onclick="openDiaryDetail('${ds}', 'review')" class="w-full py-1.5 flex items-baseline justify-center gap-1.5 font-black hover:bg-white rounded transition-colors" title="${gradN ? `이 날 졸업 ${gradN}개` : ''}${gradN && reviewLeftN ? ' · ' : ''}${reviewLeftN ? `${ds === getLocalDateString() ? '오늘 남은 복습' : '이 날 남기고 끝낸 복습'} ${reviewLeftN}개` : ''}">
                                       <span class="${reviewN > 0 ? 'text-slate-700' : 'text-slate-300'}">${reviewN}</span>${gradN ? `<span class="text-[10px] text-emerald-600">🎓${gradN}</span>` : ''}${reviewLeftN > 0 ? `<span class="text-[10px] text-rose-400">−${reviewLeftN}</span>` : ''}</button></td>`
                                : cellBtn(reviewN, 'review', 3)}
                        </tr>
                        <tr class="border-t border-slate-200">
                            <td class="text-center py-1.5 text-[11px] font-bold text-slate-700">연습</td>
                            ${cellBtn(practiceN, 'practice')}
                            <td class="text-center py-1.5 text-[11px] font-bold text-slate-700 ${VLINE}">첨삭</td>
                            ${cellBtn(aiN, 'ai')}
                        </tr>
                    </tbody>
                </table>`;
            // [냐냐 요청] 복습 예정과 틀린 것을 버튼 한 줄로 (2026-09-04).
            //   예전엔 둘이 각각 세 줄(단어·관용구·문법)을 펼쳐서 사이드바가 너무 길어졌다.
            //   개수만 버튼에 얹고, 세부는 팝업 안의 탭에서 본다.
            const today = getLocalDateString();
            //   [냐냐 요청] 오늘 칸에서는 복습 예정을 안 보인다 (2026-10-02) — 오늘 할 복습은 복습 배너가 이미 보여준다.
            //   달력에서 다른 날을 누르면 그날 예정은 그대로 보인다.
            const plan3 = (ds !== today && typeof getAllScheduledOn === 'function') ? getAllScheduledOn(ds) : null;
            const bad3 = (ds === today && typeof getAllWrongOn === 'function') ? getAllWrongOn(ds) : null;
            //   [냐냐 요청] 복습 예정은 '단어·관용구' 와 '문법' 을 갈라서 낸다 (2026-09-21).
            //   복습이 실제로 둘로 갈려 있다 — 단어·관용구는 쓰기 복습 한 묶음, 문법은 번역 미션이다.
            //   합쳐서 '12개' 만 보면 어느 쪽 12개인지 몰라 할 일이 안 그려졌다.
            //   누르면 팝업도 그 갈래로 바로 열린다 (팝업 안 탭은 그대로).
            //   [냐냐 요청] '복습 예정' 은 줄 이름으로 위에 한 번만 쓰고, 버튼에는 갈래만 (2026-09-21).
            //   ⚠️ 두 버튼 너비는 늘 반반이다 (flex-1) — 개수에 따라 들쑥날쑥하면 눈에 거슬린다.
            //      대신 '단어·관용구' 가 길어서 좌우 여백을 px-1.5 로 줄였다. 이래야 세 자리(100개 넘는 날)도 안 잘린다.
            //   색은 둘 다 복습 예정의 노랑으로 맞춘다 — 갈래는 글자로 이미 갈리니 색까지 나눌 이유가 없다.
            const PLAN_TONE = 'bg-amber-50 border-amber-200 text-amber-700 hover:bg-amber-100';
            const pill = (label, n, kind, mode, tone) =>
                `<button onclick="openReviewPlanModal('${ds}', '${kind}', '${mode}')" class="flex-1 min-w-0 flex items-center justify-center gap-1 px-1.5 py-1.5 rounded-xl border font-black transition-all active:scale-95 ${tone}">
                    <span class="truncate">${label}</span><span class="shrink-0">${n}</span>
                 </button>`;
            const planWI = plan3 ? ((plan3.word || []).length + (plan3.idiom || []).length) : 0;
            const planG = plan3 ? (plan3.grammar || []).length : 0;
            //   [냐냐 요청] 그날 맞히면 졸업하는 수 (2026-10-11) — 숫자만. 목록엔 따로 표시하지 않는다(힌트가 된다).
            //   30일 칸에 있고 약점이 아닌 것만 (약점은 맞혀도 30일 칸에 머문다 — holdWeakAtLastStage).
            const lastStage = REVIEW_INTERVALS.length - 1;
            const gradCount = (p) => p ? (
                (p.word || []).filter(w => (w.reviewStage || 0) === lastStage && !isWeakGrade(getWordGrade(w))).length
                + (p.idiom || []).filter(e => e.stage === lastStage && !isWeakGrade(getIdiomGrade(e.word.id, e.idiom.iid || e.idiom.idiom))).length
                + (p.grammar || []).filter(t => ((grammarReview[t.id] || {}).stage || 0) === lastStage && !isWeakGrade(getGrammarGrade(t.id))).length
            ) : 0;
            const planGrad = gradCount(plan3);
            //   [냐냐 요청] 오늘 맞히면 졸업하는 수도 '총 N개 활동' 옆에 숫자만 (2026-10-20) — 오늘 칸엔 복습 예정 줄이 없어서 안 보였다.
            //   목록은 여전히 안 보인다(힌트가 된다). 오늘 이미 푼 것은 오늘 줄에서 빠지니 남은 것만 센다.
            const todayGrad = (ds === today && typeof getAllScheduledOn === 'function') ? gradCount(getAllScheduledOn(ds)) : 0;
            // ============================================================
            // [냐냐 요청] '오늘 틀린 것' 버튼 자리에 정답률을 (2026-09-24).
            //   셈은 15일 정답률과 같다 — 퀴즈 한 문제·쓰기 한 낱말·첨삭 한 문장이 저마다 한 번.
            //   누르면 팝업에서 갈래별 정답률과 오늘 틀린 목록을 본다 (예전 '틀린 것' 팝업 그대로).
            //   지난 날도 나온다 — 재료가 날마다 남아 있다 (틀린 목록은 오늘만).
            // ============================================================
            const acc = (typeof accuracyBetween === 'function') ? accuracyBetween(ds, ds) : null;
            const hasAcc = !!(acc && acc.pct !== null);
            const hasBad = !!(bad3 && bad3.total);
            //   정답률로 색을 나눈다 — 반도 못 맞히면 빨강, 8할 넘으면 초록 (약한 문법 칩과 같은 잣대)
            const accTone = !hasAcc ? 'bg-slate-50 border-slate-200 text-slate-500 hover:bg-slate-100'
                : acc.pct < 50 ? 'bg-rose-50 border-rose-200 text-rose-600 hover:bg-rose-100'
                : acc.pct < 80 ? 'bg-amber-50 border-amber-200 text-amber-700 hover:bg-amber-100'
                : 'bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100';
            //   틀린 게 있는 갈래로 바로 연다
            const accKind = hasBad ? (['word', 'idiom', 'grammar'].find(k => (bad3[k] || []).length) || 'word') : 'word';
            let planHtml = '';
            if (plan3 || hasAcc || hasBad) {
                //   ⚠️ 셋을 한 줄에 두면 사이드바가 좁아 글씨가 다 잘린다 ('복… 91').
                //      복습 예정 둘이 한 줄, 정답률은 그 밑에 한 줄 통째로.
                planHtml = `
                    <div class="mt-2 space-y-1 text-[11px]">
                        ${plan3 ? `
                            ${/* [냐냐 요청] 줄 이름 오른쪽에 둘을 합친 수도 회색으로 (2026-09-21) */''}
                            <p class="flex items-baseline px-0.5 text-[10px] font-black text-slate-400">
                                <span>📅 복습 예정</span>
                                <span class="ml-auto text-slate-400">${planWI + planG}${planGrad ? ` <span class="text-emerald-600" title="이날 맞히면 졸업하는 것 ${planGrad}개">· 🎓 ${planGrad}</span>` : ''}</span>
                            </p>
                            <div class="flex items-stretch gap-1.5">
                                ${pill('단어·관용구', planWI, 'word', 'plan', PLAN_TONE)}
                                ${pill('문법', planG, 'grammar', 'plan', PLAN_TONE)}
                            </div>` : ''}
                        ${(hasAcc || hasBad) ? `<div class="flex items-stretch pt-0.5">${pill('🎯 정답률', hasAcc ? acc.pct + '%' : '—', accKind, 'wrong', accTone)}</div>` : ''}
                    </div>`;
            }

            box.classList.remove('hidden');
            const isToday = ds === today;
            box.innerHTML = `
                <div class="flex items-baseline gap-1.5 mb-1.5 px-0.5">
                    <span class="font-black text-slate-700">${isToday ? '오늘' : fmtDateSlash(ds)}</span>
                    ${isToday ? `<span class="text-[10px] font-bold text-slate-400">${fmtDateSlash(ds)}</span>` : ''}
                    ${(total > 0 || todayGrad) ? `<span class="ml-auto text-[10px] font-black text-violet-600">${total > 0 ? `총 ${total}개 활동` : ''}${todayGrad ? `<span class="text-emerald-600" title="오늘 맞히면 졸업하는 것 ${todayGrad}개">${total > 0 ? ' · ' : ''}🎓 ${todayGrad}</span>` : ''}</span>` : ''}
                </div>
                ${/* [냐냐 요청] 상자를 빼고 글씨를 키웠다 (2026-09-04) — 이제 이 카드의 본문이라 가둘 이유가 없다 */''}
                ${/* [냐냐 요청] 오늘은 아직 한 게 없어도 표를 그린다 (2026-10-16) — 복습 줄의 '−남은 것' 이 보여야 해서 */''}
                ${(total > 0 || isToday)
                    ? `<div class="bg-slate-50 rounded-xl px-1.5 py-1.5">${grid}</div>`
                    : (ds > today
                        ? ''
                        : `<p class="text-slate-400 text-center text-xs py-3">${isToday ? '오늘의 첫 학습을 기록해보세요!' : '이 날은 쉬어갔네요 🌙'}</p>`)}
                ${planHtml}
            `;
            // 고른 날이 바뀌었으면 달력의 표시도 옮긴다 (renderCalendar 는 이 함수를 안 부른다)
            if (prevPicked !== ds && typeof renderCalendar === 'function') renderCalendar();
        }

        // [냐냐 요청] 달력에서 '단어 보기' → 그날 복습 예정 단어를 망각곡선 단계별로 묶어서 보여준다.
        //   단계를 보여주는 이유: 같은 '61개'라도 처음 틀린 40개인지 30일차 5개인지에 따라
        //   그날 복습의 성격이 완전히 다르다.
        //   단어를 누르면 팝업 위에 팝업을 또 띄우지 않고 그 자리에서 아래로 펼친다 (폰 배려).
        //   [냐냐 요청] mode 'wrong' 이면 '그 날 틀린 것' 을 같은 창으로 본다 (2026-09-04).
        // 목록 한 줄. 복습 예정 팝업과 곡선 칸 팝업이 같은 모양을 쓴다.
        //   단어·문법은 그 자리에서 펼쳐 더 본다 (팝업 위에 팝업을 또 띄우지 않는다).
        // ============================================================
        // [냐냐 요청] 곡선 위에서 얼마나 오래 붙잡고 있는지 (2026-09-14).
        //   곡선 안이면 'N일째', 졸업했으면 'N일 만에 졸업'.
        //   ⚠️ 졸업일은 lastReviewDate 를 쓴다 — 졸업하면 복습에 안 나오므로 그날에 멈춰 있다.
        //   ⚠️ 옛 기록은 들어온 날을 '마지막 틀린 날' 로 채웠다(migrateCurveEnteredDates).
        //      실제보다 짧게 나올 수 있는데, 냐냐님이 그냥 표시하기로 하셨다 — 곧 새 졸업이 쌓인다.
        // ============================================================
        //   [냐냐 요청] 졸업을 그날 일지에 적어 둔다 (2026-10-13) — d.graduated = ['w:단어id', 'i:관용구키', 'g:문법id'].
        //   예전엔 lastReviewDate 로 거꾸로 셌는데, 졸업한 뒤 다시 틀리면 그날 숫자에서 빠졌다.
        function noteGraduation(key) {
            try {
                if (typeof touchDiarySnapshot === 'function') touchDiarySnapshot();
                const d = nyanyaDiary && nyanyaDiary[getLocalDateString()];
                if (!d) return;
                const list = Array.isArray(d.graduated) ? d.graduated : [];
                if (list.indexOf(key) < 0) list.push(key);
                d.graduated = list;
            } catch (e) {}
        }
        //   그날 졸업한 수. 적어 둔 목록이 있으면 그걸 센다:
        //   지금도 졸업해 있거나, 그 뒤에 다시 틀려 돌아온 것(lastWrongDate 가 그날보다 뒤)은 센다.
        //   둘 다 아니면 첨삭 ↺ 처럼 졸업 자체가 무른 것이라 뺀다.
        //   목록이 없는 옛날(10/13 전)은 lastReviewDate 로 거꾸로 센다 — 다시 틀린 것은 빠진다.
        //   kind 'w'·'i'·'g' 를 주면 그 갈래만 센다 (달력 상세 복습 칸 셋)
        function countGraduatedOn(ds, kind) {
            const last = REVIEW_INTERVALS.length;
            const d = nyanyaDiary && nyanyaDiary[ds];
            if (d && Array.isArray(d.graduated)) {
                return d.graduated.filter(k => {
                    if (kind && k[0] !== kind) return false;
                    const id = k.slice(2);
                    let rec = null, stage = 0;
                    if (k[0] === 'w') { rec = (vocabulary || []).find(w => String(w.id) === id); stage = rec ? (rec.reviewStage || 0) : 0; }
                    else if (k[0] === 'i') { rec = (idiomReview || {})[id]; stage = rec ? (rec.stage || 0) : 0; }
                    else if (k[0] === 'g') { rec = (grammarReview || {})[id]; stage = rec ? (rec.stage || 0) : 0; }
                    if (!rec) return true;   // 지워진 것은 그날 졸업한 그대로 센다
                    return stage >= last || (rec.lastWrongDate || '') > ds;
                }).length;
            }
            const done = (rec, stage) => rec && rec.lastWrongDate && stage >= last && rec.lastReviewDate === ds;
            let n = 0;
            (vocabulary || []).forEach(w => {
                if ((!kind || kind === 'w') && done(w, w.reviewStage || 0)) n++;
                if (kind && kind !== 'i') return;
                const list = (typeof wordIdiomList === 'function') ? wordIdiomList(w) : [];
                list.forEach(it => { const r = (idiomReview || {})[idiomKey(w.id, it.idiom)]; if (done(r, (r && r.stage) || 0)) n++; });
            });
            if (kind && kind !== 'g') return n;
            const tables = (typeof getAllGrammarTables === 'function') ? getAllGrammarTables() : [];
            tables.forEach(t => { const r = (grammarReview || {})[t.id]; if (done(r, (r && r.stage) || 0)) n++; });
            return n;
        }
        function curveAgeHtml(kind, it) {
            let rec = null, stage = 0;
            if (kind === 'word') { rec = it; stage = it.reviewStage || 0; }
            else if (kind === 'idiom') {
                rec = (idiomReview || {})[idiomKey(it.word.id, it.idiom.idiom)];
                stage = (rec && rec.stage) || 0;
            } else {
                rec = (grammarReview || {})[it.id];
                stage = (rec && rec.stage) || 0;
            }
            if (!rec || !rec.lastWrongDate) return '';          // 곡선에 들어온 적이 없다
            const entered = rec.curveEnteredDate || rec.lastWrongDate;
            const chip = (text, cls) => `<span class="shrink-0 text-[10px] font-black ${cls} rounded-full px-2 py-0.5">${text}</span>`;
            if (stage >= REVIEW_INTERVALS.length) {
                if (!rec.lastReviewDate) return '';
                const n = Math.round((new Date(rec.lastReviewDate) - new Date(entered)) / 86400000);
                return (isNaN(n) || n < 0) ? '' : chip(`${n}일 만에 졸업`, 'text-emerald-600 bg-emerald-50');
            }
            return chip(`${daysSince(entered)}일째`, 'text-amber-700 bg-amber-100');
        }

        function reviewPlanItemHtml(kind, it) {
            const age = curveAgeHtml(kind, it);
            if (kind === 'word') {
                //   [냐냐 요청] 품사도 같이 낸다 (단어 더하기 창과 같은 이유 — 같은 철자가 둘 있다)
                const pos = (typeof POS_LABELS !== 'undefined' && POS_LABELS[it.pos]) ? POS_LABELS[it.pos] : (it.pos || '');
                return `<div class="border border-slate-200 rounded-xl overflow-hidden">
                    <button onclick="toggleReviewPlanWord('${it.id}')" class="w-full flex items-center gap-2 px-3 py-2 hover:bg-slate-50 text-left transition-colors">
                        <span class="font-bold text-slate-800 text-sm">${escapeHtml(it.word)}</span>
                        ${pos ? `<span class="shrink-0 text-[9px] font-bold text-violet-600 bg-violet-50 rounded-md px-1.5 py-0.5">${escapeHtml(pos)}</span>` : ''}
                        <span class="text-[11px] text-slate-400 truncate flex-1">${escapeHtml(it.meaning || '')}</span>
                        ${age}
                        <i id="rpw-icon-${it.id}" class="fa-solid fa-chevron-down text-[10px] text-slate-300"></i>
                    </button>
                    <div id="rpw-${it.id}" class="hidden px-3 pb-3"></div>
                </div>`;
            }
            if (kind === 'idiom') {
                const text = (it.idiom && it.idiom.idiom) || '';
                const mean = (it.idiom && it.idiom.idiomMeaning) || '';
                return `<div class="border border-slate-200 rounded-xl px-3 py-2">
                    <div class="flex items-center gap-2">
                        <span class="font-bold text-slate-800 text-sm min-w-0 truncate">${escapeHtml(text)}</span>
                        <span class="ml-auto shrink-0 text-[10px] font-bold text-violet-500 bg-violet-50 border border-violet-100 rounded-full px-2 py-0.5">${escapeHtml((it.word && it.word.word) || '')}</span>
                        ${age}
                    </div>
                    ${mean ? `<p class="text-[11px] text-slate-400 mt-0.5">${escapeHtml(mean)}</p>` : ''}
                </div>`;
            }
            return `<div class="border border-slate-200 rounded-xl overflow-hidden">
                <button onclick="toggleReviewPlanGrammar('${it.id}')" class="w-full flex items-center gap-2 px-3 py-2 hover:bg-slate-50 text-left transition-colors">
                    <span class="font-bold text-slate-800 text-sm min-w-0 truncate">${escapeHtml(it.icon || '📋')} ${escapeHtml(it.title || '')}</span>
                    <span class="ml-auto shrink-0 text-[10px] font-bold text-slate-400">${(typeof getGrammarScore === 'function') ? getGrammarScore(it.id).toFixed(1) + '점' : ''}</span>
                    ${age}
                    <i id="rpgm-icon-${it.id}" class="fa-solid fa-chevron-down text-[10px] text-slate-300 shrink-0"></i>
                </button>
                <div id="rpgm-${it.id}" class="hidden px-3 pb-3"></div>
            </div>`;
        }

        // [냐냐 지적] 팝업 탭줄 위로 목록이 지나가는 게 다 보였다 (2026-09-10).
        //   본문(#review-plan-body)에 p-5 가 있어서 붙박이 탭줄 위쪽 20px 이 빈 채로 남았다.
        //   탭줄을 흰 바탕으로 감싸 그 틈까지 덮는다 (-mt-5 로 올려붙이고 pt-5 로 그만큼 되돌린다).
        //   옆 여백까지 덮어야 한다(-mx-5 px-5) — '오늘 할 것' 빨간 점이 -left-1 로 밀려 있어서
        //   가로로 안 늘리면 그 점만 왼쪽 여백으로 새어 나온다. 너비는 여백 안쪽에 딱 맞아 가로줄은 안 생긴다.
        //   ⚠️ 붙박이 줄이 둘이면 한 옷 안에 같이 넣는다. 따로 top-0 을 주면 서로 겹쳐 뒤엣것이 가려진다.
        //   ⚠️ top 은 0 이 아니라 -20px 이다. 붙박이는 '테두리 상자'가 아니라 '여백까지 친 상자'를
        //      기준으로 붙는데 위쪽 여백이 -20px 이라, top-0 으로 두면 딱 그만큼 아래로 밀려서
        //      틈이 그대로 남는다 (재보니 20px 어긋났다). -top-5 로 그만큼 되돌린다.
        const STICKY_TABS_WRAP = 'sticky -top-5 z-10 -mt-5 pt-5 -mx-5 px-5 pb-1.5 bg-white';

        // ============================================================
        // [냐냐 요청] 일지의 숫자를 누르면 그 날 '무엇' 이었는지 목록으로 (2026-09-18).
        //   복습 예정 팝업(review-plan-modal)의 껍데기를 그대로 빌려 쓴다.
        //   ⚠️ 등록 단어·관용구는 등록일로 지난 날까지 되짚는다. 나머지는 적어둔 목록이라
        //      2026-09-18 부터만 나온다 — 그 전 날은 '숫자만 남아 있어요' 라고 알려준다.
        // ============================================================
        const DIARY_DETAIL_META = {
            'reg-word':      { icon: '📖', label: '등록한 단어',     field: 'regWordIds',       kind: 'word' },
            'reg-idiom':     { icon: '📘', label: '등록한 관용구',   field: null,               kind: 'idiom' },
            'reg-grammar':   { icon: '📋', label: '등록한 문법',     field: 'regGrammarIds',    kind: 'grammar' },
            'master-word':   { icon: '📖', label: '마스터한 단어',   field: 'masterWordIds',    kind: 'word' },
            'master-idiom':  { icon: '📘', label: '마스터한 관용구', field: 'masterIdiomKeys',  kind: 'idiom' },
            'master-grammar':{ icon: '📋', label: '마스터한 문법',   field: 'masterGrammarIds', kind: 'grammar' },
            'weak-word':     { icon: '📖', label: '약점이 된 단어',   field: 'weakWordIds',      kind: 'word' },
            'weak-idiom':    { icon: '📘', label: '약점이 된 관용구', field: 'weakIdiomKeys',    kind: 'idiom' },
            'weak-grammar':  { icon: '📋', label: '약점이 된 문법',   field: 'weakGrammarIds',   kind: 'grammar' },
            'review':        { icon: '🔁', label: '복습한 것',       field: 'reviewIds',        kind: 'mixed' },
            'practice':      { icon: '✍️', label: '연습한 것',       field: 'practiceIds',      kind: 'mixed' },
            'ai':            { icon: '🤖', label: '첨삭',            field: null,               kind: 'ai' }
        };
        //   그 날 등록한 관용구 (표현마다 적어둔 등록일로)
        function diaryIdiomsAddedOn(day) {
            const out = [];
            (vocabulary || []).forEach(w => (typeof wordIdiomList === 'function' ? wordIdiomList(w) : []).forEach(it => {
                if (it && it.addedAt && getLocalDateString(new Date(Number(it.addedAt))) === day) out.push({ w, it });
            }));
            return out;
        }
        // ============================================================
        // [냐냐 요청] 품사 칩은 단어장과 똑같이 — 영어 약자에 그 색 (2026-09-22).
        //   단어 카드·퀴즈 결과가 쓰던 그 칩을 여기 한 곳으로 모은다 (buildWordBadgesHtml 도 이걸 쓴다).
        //   M. 파랑 · F. 분홍 · N. 회색 · V. 주황 · Adj. 호박 · Adv. 초록 · Prep. 청록 …
        // ============================================================
        const POS_CHIP = {
            verb: ['bg-orange-100 text-orange-600', 'V.'],
            adjective: ['bg-amber-100 text-amber-700', 'Adj.'],
            adverb: ['bg-emerald-100 text-emerald-700', 'Adv.'],
            preposition: ['bg-teal-100 text-teal-700', 'Prep.'],
            conjunction: ['bg-cyan-100 text-cyan-700', 'Conj.'],
            pronoun: ['bg-pink-100 text-pink-700', 'Pron.'],
            interrogative: ['bg-indigo-100 text-indigo-700', 'Int.'],
            phrase: ['bg-purple-100 text-purple-600', 'Phr.']
        };
        function wordPosChip(w) {
            if (!w) return null;
            if (w.pos === 'noun') {
                if (w.gender === 'masculine') return ['bg-blue-100 text-blue-600', 'M.'];
                if (w.gender === 'feminine') return ['bg-rose-100 text-rose-600', 'F.'];
                return ['bg-slate-100 text-slate-600', 'N.'];
            }
            return POS_CHIP[w.pos] || null;
        }
        //   목록 줄에 붙이는 작은 꼴 (단어 카드의 칩보다 한 치수 작다)
        function wordPosChipHtml(w) {
            const c = wordPosChip(w);
            return c ? `<span class="shrink-0 px-1.5 py-0.5 rounded-md text-[9px] font-black ${c[0]}">${c[1]}</span>` : '';
        }

        //   열쇠 하나를 보여줄 줄로 (단어 id · 표현 열쇠 둘 다 받는다)
        // ============================================================
        // [냐냐 요청] 일지 복습 목록에 곡선 어디쯤인지 (2026-10-27).
        //   다섯 칸 점(1·3·7·14·30일차) 중 지금 칸을 진하게, 옆에 'N일'. 다 넘었으면 🎓 졸업.
        //   [냐냐 결정] 이 목록만 '3일차' 에서 '차' 를 뺀다 (2026-10-27) — 폰에서 뜻 자리가 모자라다. 학습기록 곡선 막대는 'N일차' 그대로.
        //   그 날 올라갔으면 ▲, 미끄러졌으면 ▼ — 그 뒤에 또 움직였으면 화살표 없이 지금 자리만 (기록이 지금 칸 하나뿐이다).
        // ============================================================
        function diaryCurveRecOf(key) {
            const sep = String(key).indexOf('::');
            if (sep > 0) {
                const wid = String(key).slice(0, sep), part = String(key).slice(sep + 2);
                const w = (vocabulary || []).find(v => String(v.id) === wid);
                const it = w ? findIdiomByKeyPart(w, part) : null;
                const r = (idiomReview || {})[it ? idiomKey(w.id, it.iid || it.idiom) : key];
                return r ? { wrong: r.lastWrongDate, review: r.lastReviewDate, demote: r.lastDemoteDate, stage: r.stage || 0 } : null;
            }
            const w = (vocabulary || []).find(v => String(v.id) === String(key));
            if (w) return { wrong: w.lastWrongDate, review: w.lastReviewDate, demote: w.lastDemoteDate, stage: w.reviewStage || 0 };
            const g = (typeof grammarReview !== 'undefined' && grammarReview) ? grammarReview[key] : null;
            return g ? { wrong: g.lastWrongDate, review: g.lastReviewDate, demote: g.lastDemoteDate, stage: g.stage || 0 } : null;
        }
        function diaryCurveChipHtml(key, ds) {
            const r = diaryCurveRecOf(key);
            if (!r || !r.wrong) return '';
            const L = REVIEW_INTERVALS.length;
            const later = [r.wrong, r.review, r.demote].some(d => d && d > ds);
            const move = later ? '' : (r.demote === ds ? 'down' : (r.review === ds ? 'up' : ''));
            const arrow = move === 'up' ? '<span class="text-emerald-500">▲</span>'
                : move === 'down' ? '<span class="text-rose-400">▼</span>' : '';
            const when = later ? ' (그 뒤에 또 움직인 지금 자리)' : '';
            //   [냐냐 지적] 졸업이 🎓 하나만 있어서 안 보였다 (2026-10-27) — 다섯 점을 다 초록으로 채우고 '🎓졸업' 을 단다.
            if (r.stage >= L) {
                const done = REVIEW_INTERVALS.map(() => '<span class="rounded-full w-1.5 h-1.5 bg-emerald-400"></span>').join('');
                return `<span title="망각곡선 졸업${move === 'up' ? ' — 이 날 졸업' : ''}${when}" class="shrink-0 flex items-center gap-1">
                    <span class="flex items-center gap-0.5">${done}</span>
                    <span class="w-[50px] flex items-center justify-end gap-0.5 text-[10px] font-black text-emerald-600">${arrow}🎓졸업</span>
                </span>`;
            }
            //   [냐냐 지적] 줄마다 들쭉날쭉했다 (2026-10-27) — 지금 칸 점만 커서 폭이 달랐고, 글자 칸·점수 칸 폭도 제각각이었다.
            //   점은 다 같은 크기로 두고 지금 칸은 테두리로, 글자 칸은 50px · 점수 칸은 w-12 로 못박는다.
            const dots = REVIEW_INTERVALS.map((d, i) => `<span class="rounded-full w-1.5 h-1.5 ${i === r.stage ? 'bg-amber-500 ring-2 ring-amber-200' : i < r.stage ? 'bg-amber-300' : 'bg-slate-200'}"></span>`).join('');
            const tip = `망각곡선 ${REVIEW_INTERVALS[r.stage]}일차 칸${move === 'up' ? ' — 이 날 한 칸 올라감' : move === 'down' ? ' — 이 날 미끄러짐' : ''}${when}`;
            return `<span title="${tip}" class="shrink-0 flex items-center gap-1">
                    <span class="flex items-center gap-0.5">${dots}</span>
                    <span class="w-[50px] flex items-center justify-end gap-0.5 text-[10px] font-black text-amber-700">${arrow}${REVIEW_INTERVALS[r.stage]}일</span>
                </span>`;
        }
        //   [냐냐 요청] 복습 목록은 곡선 칸 순서로 (2026-10-27) — 졸업 → 30일 → … → 1일, 같은 칸이면 ▲ · (그 뒤 움직임) · ▼.
        //   [냐냐 요청] 같은 날 — 칸마다 소제목('30일 · 12개')을 달아 묶고, 줄의 점·N일은 뺀다 (뜻 자리가 모자랐다). ▼ 만 줄에 남긴다.
        //   곡선 밖(기록 없음)은 맨 뒤 '곡선 기록 없음', 나머지는 원래 순서대로.
        function diaryCurveGroups(ids, ds) {
            const L = REVIEW_INTERVALS.length;
            const rank = (key) => {
                const r = diaryCurveRecOf(key);
                if (!r || !r.wrong) return [-1, 0];
                const later = [r.wrong, r.review, r.demote].some(d => d && d > ds);
                const mv = later ? 1 : (r.demote === ds ? 0 : 2);   // ▲ 2 · 그 뒤 움직임 1 · ▼ 0
                return [Math.min(r.stage, L), mv];
            };
            const sorted = ids.map((id, i) => ({ id, i, k: rank(id) }))
                .sort((a, b) => (b.k[0] - a.k[0]) || (b.k[1] - a.k[1]) || (a.i - b.i));
            const groups = [];
            sorted.forEach(x => {
                const g = groups[groups.length - 1];
                if (g && g.stage === x.k[0]) g.ids.push(x.id); else groups.push({ stage: x.k[0], ids: [x.id] });
            });
            return groups;
        }
        function diaryCurveGroupHeadHtml(stage, n) {
            const L = REVIEW_INTERVALS.length;
            const label = stage >= L ? '🎓 졸업' : stage < 0 ? '곡선 기록 없음' : `${REVIEW_INTERVALS[stage]}일`;
            const tone = stage >= L ? 'text-emerald-700 bg-emerald-50' : stage < 0 ? 'text-slate-500 bg-slate-50' : 'text-amber-700 bg-amber-50';
            //   [냐냐 요청] 소제목에 아까 그 다섯 점을 칸 이름 옆에 · 개수는 오른쪽 끝에 (2026-10-27)
            const dots = stage < 0 ? '' : `<span class="flex items-center gap-0.5">${REVIEW_INTERVALS.map((d, i) => `<span class="rounded-full w-1.5 h-1.5 ${
                stage >= L ? 'bg-emerald-400' : i === stage ? 'bg-amber-500 ring-2 ring-amber-200' : i < stage ? 'bg-amber-300' : 'bg-slate-200'}"></span>`).join('')}</span>`;
            return `<div class="px-3 py-1.5 border-b border-slate-100 flex items-center gap-2 text-[11px] font-black ${tone}">
                    <span>${label}</span>${dots}<span class="ml-auto font-bold opacity-60">${n}</span></div>`;
        }
        //   줄에는 ▼(그 날 미끄러짐)만 — 칸은 소제목이 말한다
        function diaryCurveDownHtml(key, ds) {
            const r = diaryCurveRecOf(key);
            if (!r || !r.wrong || r.demote !== ds || [r.wrong, r.review, r.demote].some(d => d && d > ds)) return '';
            return `<span title="이 날 한 칸 미끄러짐" class="shrink-0 text-[10px] font-black text-rose-400">▼</span>`;
        }
        function diaryRowHtml(key, curveDs) {
            //   curveDs 를 주면 (복습 목록) 점수 앞에 ▼ 를 달고 점수 칸 폭을 맞춘다
            const inCurveList = typeof curveDs === 'string';   // map 이 넘기는 번호는 무시
            const curve = inCurveList ? diaryCurveDownHtml(key, curveDs) : '';
            const sep = String(key).indexOf('::');
            if (sep > 0) {
                const wid = String(key).slice(0, sep), part = String(key).slice(sep + 2);
                const w = (vocabulary || []).find(v => String(v.id) === wid);
                const it = w && (typeof findIdiomByKeyPart === 'function') ? findIdiomByKeyPart(w, part) : null;
                const text = it ? it.idiom : part;
                const mean = it ? (it.idiomMeaning || '') : '';
                const gi = (w && typeof getIdiomGrade === 'function') ? (GRADE_INFO[getIdiomGrade(w.id, text)] || GRADE_INFO.normal) : null;
                return `<div class="flex items-center gap-2 px-3 py-2 border-b border-slate-100 last:border-0">
                    <span class="text-[10px] font-black text-violet-500 shrink-0">관용구</span>
                    <span class="text-sm font-bold text-slate-700 min-w-0 truncate">${escapeHtml(text)}</span>
                    <span class="text-xs text-slate-400 min-w-0 truncate flex-1">${escapeHtml(mean)}</span>
                    ${curve}
                    ${gi && w ? `<span class="shrink-0 ${inCurveList ? 'w-12 text-center' : ''} px-2 py-0.5 rounded-lg text-[11px] font-black ${gi.badge}">${formatIdiomScore(w.id, text)}</span>` : ''}
                </div>`;
            }
            const w = (vocabulary || []).find(v => String(v.id) === String(key));
            if (w) {
                const gi = GRADE_INFO[getWordGrade(w)] || GRADE_INFO.normal;
                //   [냐냐 요청] 단어 바로 옆에 품사도 — 단어장과 같은 영어 약자·같은 색 (2026-09-22).
                //   같은 철자가 품사만 다르게 등록된 낱말이 있어서 이름만으로는 어느 쪽인지 모른다.
                //   [시험] 품사를 앞에 — 폭을 고정한 칸에 가운데로 두고 그 뒤에 단어를 세운다.
                //   [냐냐 지적] 왼쪽이 치우쳐 보였다 (2026-09-22): 줄 여백 12px 에 칸 안 가운데맞춤이
                //   또 12px 를 더해 왼쪽만 24px 였다. 이 줄만 왼쪽 여백을 빼서 가운데맞춤이
                //   그 자리를 대신하게 한다 — 왼쪽·오른쪽이 12px 로 맞는다.
                return `<button type="button" onclick="closeReviewPlanModal(); goToWord('${escapeAttr(String(w.id))}')"
                    class="w-full flex items-center gap-2 pl-0 pr-3 py-2 border-b border-slate-100 last:border-0 text-left hover:bg-slate-50 transition-colors">
                    <span class="shrink-0 w-11 flex justify-center">${wordPosChipHtml(w)}</span>
                    <span class="text-sm font-bold text-slate-700 min-w-0 truncate">${escapeHtml(w.word)}</span>
                    <span class="text-xs text-slate-400 min-w-0 truncate flex-1">${escapeHtml(w.meaning || '')}</span>
                    ${curve}
                    <span class="shrink-0 ${inCurveList ? 'w-12 text-center' : ''} px-2 py-0.5 rounded-lg text-[11px] font-black ${gi.badge}">${formatScore(w)}</span>
                </button>`;
            }
            const t = (typeof getAllGrammarTables === 'function' ? getAllGrammarTables() : []).find(x => x.id === key);
            if (t) {
                const gi = GRADE_INFO[getGrammarGrade(t.id)] || GRADE_INFO.normal;
                return `<button type="button" onclick="closeReviewPlanModal(); goToGrammarNote('${escapeAttr(String(t.id))}')"
                    class="w-full flex items-center gap-2 px-3 py-2 border-b border-slate-100 last:border-0 text-left hover:bg-slate-50 transition-colors">
                    <span class="text-[10px] font-black text-[#5896cb] shrink-0">문법</span>
                    <span class="text-sm font-bold text-slate-700 min-w-0 truncate flex-1">${escapeHtml(t.title || '(제목 없음)')}</span>
                    ${curve}
                    <span class="shrink-0 ${inCurveList ? 'w-12 text-center' : ''} px-2 py-0.5 rounded-lg text-[11px] font-black ${gi.badge}">${formatGrammarScore(t.id)}</span>
                </button>`;
            }
            return `<div class="px-3 py-2 text-xs text-slate-400 border-b border-slate-100 last:border-0">지워진 항목이에요</div>`;
        }
        // ============================================================
        // [냐냐 요청] 아홉 칸이 저마다 팝업을 열던 것을 하나로 합치고 탭으로 오간다 (2026-09-22).
        //   윗줄 = 무엇을 (등록·마스터·약점 · 복습·연습·첨삭), 아랫줄 = 어느 갈래 (단어·관용구·문법).
        //   갈래가 없는 것(복습·연습·첨삭)은 아랫줄을 안 낸다.
        //   ⚠️ 탭에 적는 숫자는 일지 표에 적힌 그 숫자를 그대로 쓴다 — 두 화면이 어긋나면 안 된다.
        //   ⚠️ 갈래를 바꿔도 보던 갈래(단어/관용구/문법)를 기억한다. '마스터 단어' 에서
        //      '약점' 을 누르면 '약점 단어' 로 간다.
        // ============================================================
        //   [냐냐 요청] 복습·연습·첨삭은 탭에서 뺀다 (2026-09-22) — 그 셋은 따로 만들 것이다.
        //   [냐냐 요청] 갈래(단어·관용구·문법)를 위에, 무엇을(등록·마스터·약점)을 아래에 둔다.
        const DIARY_TAB_KINDS = [['reg', '📖 등록'], ['master', '🟢 마스터'], ['weak', '🔻 약점']];
        const DIARY_TAB_COLS = [['word', '단어'], ['idiom', '관용구'], ['grammar', '문법']];
        const DIARY_COL_KINDS = ['reg', 'master', 'weak'];   // 갈래가 갈리는 것
        // ============================================================
        // [냐냐 지적] "수식을 바꾸는 건데 왜 문제가 생겨?" (2026-09-22)
        //   칸 숫자는 화면에서 세는 게 아니라, 일이 벌어질 때마다 더하고 빼서 적어둔 값이었다.
        //   그래서 규칙(넷팅)을 바꿔도 이미 적힌 값은 옛 잘림이 섞인 채 그대로 남았다.
        //   → 목록이 온전한 날부터는 **그 자리에서 목록으로 센다** (된 것 − 벗어난 것).
        //     이러면 규칙을 고칠 때마다 지난 날도 저절로 맞고, 데이터를 손댈 일이 없다.
        //   ⚠️ 그 전 날은 목록이 없거나 중간부터라 적어둔 숫자를 그대로 쓴다.
        //   ⚠️ 적어두는 것(logAction)은 그대로 둔다 — 옛 날짜와 딴 기기가 그 숫자를 본다.
        // ============================================================
        const DIARY_LIST_FROM = '2026-09-22';     // 된 것·벗어난 것 목록이 하루치로 온전해진 날
        const DIARY_FLAG_LISTS = {
            'master-word':    ['masterWordIds',    'unmasterWordIds',    'newMasteredCount'],
            'weak-word':      ['weakWordIds',      'unweakWordIds',      'newWeakCount'],
            'master-idiom':   ['masterIdiomKeys',  'unmasterIdiomKeys',  'newIdiomMasteredCount'],
            'weak-idiom':     ['weakIdiomKeys',    'unweakIdiomKeys',    'newIdiomWeakCount'],
            'master-grammar': ['masterGrammarIds', 'unmasterGrammarIds', 'newGrammarMasteredCount'],
            'weak-grammar':   ['weakGrammarIds',   'unweakGrammarIds',   'newGrammarWeakCount']
        };
        function diaryFlagCount(ds, log, what) {
            const m = DIARY_FLAG_LISTS[what];
            if (!m) return 0;
            if (String(ds) >= DIARY_LIST_FROM) {
                return ((log[m[0]] || []).length) - ((log[m[1]] || []).length);
            }
            return log[m[2]] || 0;
        }

        //   [냐냐 결정] 칸 바탕 색 — 사이드바 표와 팝업 표가 같은 규칙을 쓴다 (2026-09-22).
        //     마스터 + · 약점 − → 연초록 (좋은 일) / 약점 + · 마스터 − → 연빨강 (아쉬운 일).
        //     등록 줄과 0 은 칠하지 않는다.
        function diaryCellBg(kind, v) {
            if (!v || kind === 'reg') return '';
            const good = (kind === 'master') ? (v > 0) : (v < 0);
            return good ? 'bg-emerald-50' : 'bg-rose-50';
        }

        //   일지 표의 칸 숫자 (팝업 탭과 표가 같은 값을 쓰게 한 곳에 모아둔다)
        function diaryTabCount(ds, log, what) {
            if (DIARY_FLAG_LISTS[what]) return diaryFlagCount(ds, log, what);
            switch (what) {
                case 'reg-word': return log.newWordsCount || 0;
                case 'reg-idiom': return diaryIdiomsAddedOn(ds).length;
                case 'reg-grammar': return log.newGrammarCount || 0;
                case 'master-word': return log.newMasteredCount || 0;
                case 'master-idiom': return log.newIdiomMasteredCount || 0;
                case 'master-grammar': return log.newGrammarMasteredCount || 0;
                case 'weak-word': return log.newWeakCount || 0;
                case 'weak-idiom': return log.newIdiomWeakCount || 0;
                case 'weak-grammar': return log.newGrammarWeakCount || 0;
                case 'review': return log.reviewCount || 0;
                case 'practice': return dayPracticeCount(log);   // 숫자 쓰기 포함
                case 'ai': return log.aiSessions || 0;
                default: return 0;
            }
        }
        //   [냐냐 요청] 탭 두 줄 대신 **일지 표 그대로** (2026-09-22).
        //   사이드바에서 보던 그 3×3 표를 팝업 안에 넣고, 칸을 누르면 그 목록이 뜬다.
        //   두 줄이 한 덩이로 줄고, 지금 어느 칸을 보고 있는지도 표 위에서 바로 보인다.
        //   색 규칙은 사이드바 표와 같다 (0 은 연회색, 음수는 뜻이 뒤집히니 색도 뒤집는다).
        function diaryTabsHtml(ds, log, what) {
            const dash = what.indexOf('-');
            const curKind = dash > 0 ? what.slice(0, dash) : what;
            const curCol = dash > 0 ? what.slice(dash + 1) : null;
            if (!curCol) return '';        // 복습·연습·첨삭은 표 없이 그 목록만 본다
            const ROWS = [['reg', '등록', 'text-slate-700'], ['master', '마스터', 'text-emerald-600'], ['weak', '약점', 'text-rose-500']];
            const VLINE = 'border-l border-slate-200';
            //   [냐냐 지적] 굵은 테두리가 칸 안쪽에 떠 있어서 표 선과 안 맞았다 (2026-09-22).
            //   버튼이 아니라 **칸(td) 자체**에 두르고, 안쪽으로(ring-inset) 그린다 —
            //   그래야 격자선과 딱 맞고, 맨 끝 칸(문법·약점)처럼 모서리에 붙은 칸도 어긋나지 않는다.
            //   바탕색도 칸에 칠해서 버튼 모서리가 아니라 칸 전체가 채워지게 한다.
            const cell = (k, c, color) => {
                const target = k + '-' + c, v = diaryTabCount(ds, log, target), on = (target === what);
                const tone = (v === 0) ? 'text-slate-300' : color;        // 글자는 줄 색
                const bg = diaryCellBg(k, v);                             // 바탕은 좋은 일/아쉬운 일 (사이드바와 같다)
                //   ⚠️ 표는 모서리가 둥글다. 오른쪽 아래 칸(문법·약점)은 그 둥근 모서리에 걸쳐 있어서
                //      네모난 테두리를 그리면 밖으로 삐져나온다 — 그 칸만 모서리를 같이 둥글린다.
                //   ⚠️ 클래스(rounded-br-2xl · ring-violet-500/60)로는 안 먹는다 —
                //      태풍은 처음에 본 클래스만 만들어 둔다. 모서리도 테두리도 직접 적는다.
                //   [냐냐 요청] 고른 칸 테두리는 **살짝 비치는 보라** (2026-09-22).
                //      보라는 이 앱에서 '지금 고른 것' 색이고, 초록·빨강(좋은 일·아쉬운 일)과 안 겹친다.
                const cornerCss = (k === 'weak' && c === 'grammar') ? 'border-bottom-right-radius:1rem' : '';
                const tdCss = [cornerCss, on ? 'box-shadow: inset 0 0 0 2px rgba(139,92,246,.8)' : ''].filter(Boolean).join(';');
                return `<td class="${VLINE} p-0 ${bg}"${tdCss ? ` style="${tdCss}"` : ''}>
                    <button type="button" onclick="openDiaryDetail('${ds}', '${target}')"${cornerCss ? ` style="${cornerCss}"` : ''}
                        class="w-full py-1.5 text-center text-xs font-black transition-colors ${tone} ${on ? '' : 'hover:bg-white/60'}">${v}</button></td>`;
            };
            return `<div class="${STICKY_TABS_WRAP} -mb-2.5">
                ${/* [냐냐 지적] 표 바깥에 회색 테두리가 하나 더 있었다 — 표 자체의 테두리와
                     안쪽 여백(p-1) 때문에 줄 선과 두 겹으로 보였다. 바탕과 둥근 모서리만 남긴다. */''}
                <table class="w-full table-fixed bg-slate-100 rounded-2xl overflow-hidden">
                    <colgroup><col style="width:22%"><col style="width:26%"><col style="width:26%"><col style="width:26%"></colgroup>
                    <thead><tr>
                        <th></th>
                        ${DIARY_TAB_COLS.map(([, label]) => `<th class="text-center pt-1.5 pb-0.5 text-[10px] font-black text-slate-500 ${VLINE}">${label}</th>`).join('')}
                    </tr></thead>
                    <tbody>
                        ${ROWS.map(([k, label, color]) => `<tr class="border-t border-slate-200">
                            <td class="text-center py-1 text-[11px] font-bold ${color}">${label}</td>
                            ${DIARY_TAB_COLS.map(([c]) => cell(k, c, color)).join('')}
                        </tr>`).join('')}
                    </tbody>
                </table>
            </div>`;
        }

        //   [냐냐 요청] 일지 팝업은 제목 밑에 바로 탭이 오게 (2026-09-22). 두 팝업이 껍데기를
        //   같이 쓰므로 여백만 좁혔다 폈다 한다 — 복습 예정 팝업은 예전 여백 그대로다.
        function setPlanModalCompact(modal, on) {
            const head = modal.querySelector('.border-b');
            const body = document.getElementById('review-plan-body');
            if (head) { head.classList.toggle('p-5', !on); head.classList.toggle('px-5', on); head.classList.toggle('pt-4', on); head.classList.toggle('pb-2', on); }
            if (body) { body.classList.toggle('pt-3', on); }
            //   [냐냐 요청] 스크롤바가 생겨도 내용 너비가 안 바뀌게 자리를 늘 비워둔다 (2026-09-22).
            //   탭을 오갈 때 목록이 길어지면 스크롤바가 나타나면서 표가 좁아졌다 넓어졌다 했다.
            //   ⚠️ 'stable' 만 주면 오른쪽에만 자리를 비워서 왼쪽보다 여백이 넓어 보인다.
            //      'both-edges' 로 양쪽에 같이 비워 둔다 — 스크롤바가 있든 없든 좌우가 같다.
            if (body) body.style.scrollbarGutter = 'stable both-edges';
            //   [냐냐 요청] 탭을 오갈 때마다 창 크기가 들쎄날쎄해서 키를 고정한다 (2026-09-22).
            //   목록이 길면 안에서 굴러간다. 복습 예정 팝업은 예전처럼 내용만큼만 높아진다.
            //   ⚠️ 클래스(h-[70vh])로는 안 먹는다 — 태풍은 처음에 본 클래스만 만들어 둔다.
            //   높이는 직접 적어 넣는다.
            //   [냐냐 요청] 일지 팝업만 옆으로 조금 넓힌다 (2026-09-22, 32rem → 36rem) —
            //   단어·품사·뜻·점수가 한 줄에 들어가야 해서 복습 예정 팝업보다 자리가 더 든다.
            const panel = modal.firstElementChild;
            if (panel) { panel.style.height = on ? '70vh' : ''; panel.style.maxWidth = on ? '36rem' : ''; }
        }

        //   그 날 받은 첨삭 기록 (시각은 UTC 로 적혀 있어서 한국 날짜로 바꿔 가른다)
        function diaryAiNotesOn(ds) {
            return (typeof aiNotes !== 'undefined' && Array.isArray(aiNotes))
                ? aiNotes.filter(n => n && n.t && getLocalDateString(new Date(n.t)) === ds) : [];
        }
        function diaryAiNoteRowHtml(n, curveDs) {
            const label = n.rv ? '문법 복습 번역' : ((((typeof AI_NOTE_MODES !== 'undefined' && AI_NOTE_MODES[n.mode]) || {}).label) || n.mode || '');
            //   문법 복습 번역이면 그 날 복습으로 움직인 문법 노트의 곡선 자리도 (diaryCurveChipHtml) —
            //   어느 노트로 낸 문제인지는 안 적혀 있어서, 걸린 노트 중 그 날 움직인 것만 고른다 —
            //   이 문장에서 맞힌 노트는 그 날 올라간 것, 틀린 노트는 그 날 미끄러진 것만 (다른 문장에서 움직인 걸 여기 붙이지 않게).
            const moved = (n.rv && typeof curveDs === 'string' && Array.isArray(n.gram))
                ? n.gram.filter(g => { const r = (typeof grammarReview !== 'undefined' && grammarReview) ? grammarReview[g.id] : null;
                                       if (!r || !r.lastWrongDate) return false;
                                       return g.ok ? (r.lastReviewDate === curveDs && r.lastDemoteDate !== curveDs) : r.lastDemoteDate === curveDs; })
                : [];
            return `<div class="px-3 py-2 border-b border-slate-100 last:border-0 space-y-0.5">
                        <p class="text-[10px] font-black text-indigo-500">${escapeHtml(label)}</p>
                        <p class="text-sm font-bold text-slate-700 break-words">${escapeHtml(n.mine || '')}</p>
                        ${n.fixed ? `<p class="text-xs text-emerald-600 break-words">→ ${escapeHtml(n.fixed)}</p>` : ''}
                        ${moved.map(g => `<p class="flex items-center gap-2 pt-0.5">
                            <span class="text-[10px] font-black text-[#5896cb] shrink-0">문법</span>
                            <span class="text-xs font-bold text-slate-600 min-w-0 truncate flex-1">${escapeHtml(g.n || '')}</span>
                            ${diaryCurveChipHtml(g.id, curveDs)}</p>`).join('')}
                    </div>`;
        }
        let diaryReviewKind = 'all';
        //   그 날 복습한 것을 갈래로 — 관용구는 '단어id::번호', 문법은 노트 id, 나머지는 단어
        function diaryReviewParts(ds, log) {
            const gIds = new Set(((typeof getAllGrammarTables === 'function') ? getAllGrammarTables() : []).map(t => t.id));
            const all = Array.isArray(log.reviewIds) ? log.reviewIds : [];
            const out = { all, word: [], idiom: [], grammar: [], rv: diaryAiNotesOn(ds).filter(n => n.rv) };
            all.forEach(id => {
                if (String(id).includes('::')) out.idiom.push(id);
                else if (gIds.has(id)) out.grammar.push(id);
                else out.word.push(id);
            });
            return out;
        }
        function diaryReviewTabsHtml(ds, log) {
            const p = diaryReviewParts(ds, log);
            const tabs = [['all', '전체', p.all.length + p.rv.length], ['word', '단어', p.word.length],
                          ['idiom', '관용구', p.idiom.length], ['grammar', '문법', p.grammar.length + p.rv.length]];
            return `<div class="${STICKY_TABS_WRAP}"><div class="flex gap-1.5">${tabs.map(([k, label, n]) => {
                const on = k === diaryReviewKind;
                return `<button type="button" onclick="openDiaryDetail('${ds}', 'review', '${k}')"
                    class="flex-1 py-1.5 rounded-xl border text-xs font-black transition-colors ${on ? 'bg-violet-600 border-violet-600 text-white' : 'bg-white border-slate-200 text-slate-500 hover:bg-slate-50'}">
                    ${label} <span class="${on ? 'text-violet-200' : (n ? 'text-slate-400' : 'text-slate-300')}">${n}</span></button>`;
            }).join('')}</div></div>`;
        }
        function openDiaryDetail(ds, what, kind) {
            const meta = DIARY_DETAIL_META[what];
            const modal = document.getElementById('review-plan-modal');
            if (!meta || !modal) return;
            const log = (nyanyaDiary && nyanyaDiary[ds]) || {};
            let rows = '', count = 0, note = '';

            if (what === 'reg-word') {
                //   등록일이 있는 단어는 그걸로 (지난 날까지), 없으면 적어둔 목록으로
                const byDate = (vocabulary || []).filter(w => w.createdAt && getLocalDateString(new Date(Number(w.createdAt))) === ds);
                const ids = byDate.length ? byDate.map(w => w.id) : (log.regWordIds || []);
                count = ids.length; rows = ids.map(diaryRowHtml).join('');
            } else if (what === 'reg-idiom') {
                const list = diaryIdiomsAddedOn(ds);
                count = list.length;
                rows = list.map(e => diaryRowHtml(idiomKey(e.w.id, e.it.idiom))).join('');
            } else if (what === 'ai') {
                //   [냐냐 지적] 문법 복습으로 푼 번역은 일지에서 '복습' 으로 센다 — 첨삭 목록에선 뺀다 (2026-09-23)
                const notes = diaryAiNotesOn(ds).filter(n => !n.rv);
                count = notes.length;
                rows = notes.map(diaryAiNoteRowHtml).join('');
            } else if (what === 'review') {
                //   [냐냐 요청] 복습 목록은 전체 · 단어 · 관용구 · 문법 탭으로 (2026-10-15) — 달력 표의 세 칸을 누르면 그 탭으로 열린다.
                //   ◀ ▶ 로 날을 넘겨도 보던 탭 그대로 (diaryReviewKind).
                if (kind) diaryReviewKind = kind;
                else if (modal.classList.contains('hidden')) diaryReviewKind = 'all';   // 갈래 없이 새로 열면 전체
                const parts = diaryReviewParts(ds, log);
                const k = diaryReviewKind;
                const ids = k === 'all' ? parts.all : parts[k];
                count = ids.length;
                rows = diaryCurveGroups(ids, ds).map(g => diaryCurveGroupHeadHtml(g.stage, g.ids.length) + g.ids.map(id => diaryRowHtml(id, ds)).join('')).join('');
                //   문법 복습으로 푼 번역도 같이 (그 날 첨삭 기록 중 복습 표시가 붙은 것) — 문법 탭에도
                if (k === 'all' || k === 'grammar') {
                    count += parts.rv.length;
                    if (parts.rv.length) rows += `<div class="px-3 py-1.5 border-b border-slate-100 flex items-center text-[11px] font-black text-indigo-500 bg-indigo-50">문법 복습 번역<span class="ml-auto font-bold opacity-60">${parts.rv.length}</span></div>`;
                    rows += parts.rv.map(n => diaryAiNoteRowHtml(n, ds)).join('');
                }
            } else {
                const ids = log[meta.field] || [];
                count = ids.length; rows = ids.map(diaryRowHtml).join('');
                //   연습 목록 맨 위에 숫자 쓰기 한 줄 — 숫자 문제는 낱말 목록이 없어서 푼 수만 적는다 (2026-10-10)
                if (what === 'practice' && (log.numTotal || 0) > 0) {
                    count += log.numTotal;
                    rows = `<div class="px-3 py-2 border-b border-slate-100 last:border-0 flex items-baseline gap-2">
                                <span class="text-sm font-bold text-slate-700">🔢 숫자 쓰기</span>
                                <span class="ml-auto text-xs font-black text-slate-500">${log.numTotal}문제</span>
                            </div>` + rows;
                }
            }

            //   숫자는 있는데 목록이 없으면 (적어두기 전 날) 그 사정을 적어준다
            //   ⚠️ 표·탭과 같은 숫자를 써야 한다 — 셈은 diaryTabCount 한 곳에만 둔다
            const shownCount = (what === 'reg-idiom') ? count : diaryTabCount(ds, log, what);
            // ============================================================
            // [냐냐 요청] 그 날 **벗어난 것**도 같이 보여준다 (2026-09-21).
            //   일지 칸의 숫자는 순증감이라 '된 것' 목록보다 작을 수 있다 (4개 됐는데 3개 풀리면 1).
            //   예전엔 그걸 "지금 남아 있는 건 4개예요" 라고만 적어서, 뭔가 지워진 줄로 읽혔다.
            //   이제 아래에 벗어난 목록을 붙이고, 윗줄에 셈을 그대로 적어준다 (4 − 3 = 1).
            // ============================================================
            const LEFT_META = {
                'master-word':   { field: 'unmasterWordIds',    label: '마스터에서 벗어난 단어' },
                'weak-word':     { field: 'unweakWordIds',      label: '약점에서 벗어난 단어' },
                'master-idiom':  { field: 'unmasterIdiomKeys',  label: '마스터에서 벗어난 관용구' },
                'weak-idiom':    { field: 'unweakIdiomKeys',    label: '약점에서 벗어난 관용구' },
                'master-grammar':{ field: 'unmasterGrammarIds', label: '마스터에서 벗어난 문법' },
                'weak-grammar':  { field: 'unweakGrammarIds',   label: '약점에서 벗어난 문법' }
            };
            const left = LEFT_META[what];
            const leftIds = (left && Array.isArray(log[left.field])) ? log[left.field] : [];
            const leftRows = leftIds.map(diaryRowHtml).join('');

            //   [냐냐 요청] '오늘 N개가 새로 들고…' 안내는 없앤다 (2026-09-22) —
            //   표와 두 목록이 이미 그 말을 하고 있다.
            //   ⚠️ '무엇이었는지 안 적어뒀어요' 는 목록이 없던 옛 날짜에만 할 말이다 (2026-09-22).
            //      오늘치 '약점 관용구 −1' 에서 "−1개를 했는데…" 가 뜨고 있었다 —
            //      목록으로 세는 칸(DIARY_FLAG_LISTS)은 목록이 온전한 날부터 이 안내를 안 낸다.
            const listedCell = !!DIARY_FLAG_LISTS[what] && String(ds) >= DIARY_LIST_FROM;
            if (!count && !leftIds.length && shownCount > 0 && !listedCell) {
                note = `${shownCount}개를 했는데 무엇이었는지는 안 적어뒀어요 — 2026-09-18 부터 남겨요.`;
            }
            //   ⚠️ 벗어난 것이 있어서 숫자가 다른 것은 안내하지 않는다 — 아래 목록이 그 사정이다.
            //      (예전 "일지엔 5개인데 지금 남아 있는 건 6개예요" 가 여기서 나왔다. 지워진 게 아니다)
            else if (count && shownCount && count !== shownCount && !leftIds.length && !(what === 'review' && diaryReviewKind !== 'all')) {
                note = (what === 'review' || what === 'practice')
                    ? `같은 것을 여러 번 푼 것은 하나로 묶었어요 (${shownCount}번 → ${count}개).`
                    //   등록은 지운 것이 빠지고, 유의어 자동 등록처럼 등록일이 없는 것도 빠진다
                    : `일지엔 ${shownCount}개인데 지금 남아 있는 건 ${count}개예요.`;
            }

            const titleEl = document.getElementById('review-plan-title');
            const subEl = document.getElementById('review-plan-sub');
            const bodyEl = document.getElementById('review-plan-body');
            //   [냐냐 요청] 제목에 '마스터한 단어 3개' 를 또 적지 않는다 (2026-09-22) —
            //   바로 밑 탭이 이미 그 말을 하고 있다. 날짜만 남긴다.
            //   할 말이 없으면 설명 줄을 통째로 숨긴다 (빈 줄이 공백으로 남아 있었다).
            //   [냐냐 요청] 날짜 옆 ◀ ▶ 로 팝업을 닫지 않고 어제·내일로 넘긴다 (2026-09-22).
            //   앞날은 일지가 없으니 오늘에서 멈춘다.
            if (titleEl) {
                const prev = addDaysToDateString(ds, -1), next = addDaysToDateString(ds, 1);
                const canNext = ds < getLocalDateString();
                const arrow = (target, icon, on) => on
                    ? `<button type="button" onclick="openDiaryDetail('${target}', '${what}')" class="w-7 h-7 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"><i class="fa-solid ${icon} text-[11px]"></i></button>`
                    : `<span class="w-7 h-7 inline-flex items-center justify-center text-slate-200"><i class="fa-solid ${icon} text-[11px]"></i></span>`;
                titleEl.innerHTML = `<span class="flex items-center gap-1">
                    ${arrow(prev, 'fa-chevron-left', true)}
                    <span class="font-bold text-slate-900">${fmtDateSlash(ds)}</span>
                    ${arrow(next, 'fa-chevron-right', canNext)}
                </span>`;
            }
            //   [냐냐 요청] 안내는 제목 밑이 아니라 **맨 아래**에 (2026-09-22) —
            //   있다 없다 할 때마다 표가 위아래로 밀려서 눈에 거슬렸다. 아래에 두면 표는 늘 같은 자리다.
            if (subEl) { subEl.innerText = ''; subEl.classList.add('hidden'); }
            //   머리와 본문의 위아래 여백도 줄인다 — 이 팝업은 탭이 바로 와야 한다.
            //   (복습 예정 팝업은 openReviewPlanModal 이 원래대로 되돌린다)
            setPlanModalCompact(modal, true);
            const leftBlock = leftRows
                ? `<div class="mt-4">
                       <p class="px-0.5 mb-1.5 text-[11px] font-black text-slate-400">↩️ ${escapeHtml(left.label)} ${leftIds.length}개</p>
                       <div class="bg-white rounded-2xl border border-slate-200 overflow-hidden opacity-80">${leftRows}</div>
                   </div>`
                : '';
            //   [냐냐 요청] 위 목록에도 이름표를 단다 (2026-09-22) — 아래 '벗어난 것' 에만 있어서
            //   위가 무슨 목록인지 이름이 없었다. 제목에서 뺀 말(마스터한 단어 3개)이 여기로 온 셈이다.
            const headLabel = rows
                ? `<p class="px-0.5 mb-1.5 text-[11px] font-black text-slate-500">${meta.icon} ${escapeHtml(meta.label)} ${count}개</p>`
                : '';
            //   할 말이 있으면 맨 아래에 한 줄 (표 자리를 밀지 않는다)
            const noteBlock = note
                ? `<p class="px-0.5 pt-1 text-[11px] font-semibold text-slate-400">${escapeHtml(note)}</p>`
                : '';
            if (bodyEl) bodyEl.innerHTML = (what === 'review' ? diaryReviewTabsHtml(ds, log) : diaryTabsHtml(ds, log, what)) + (rows
                ? `<div>${headLabel}<div class="bg-white rounded-2xl border border-slate-200 overflow-hidden">${rows}</div></div>`
                : `<p class="text-center text-sm text-slate-400 ${leftRows ? 'py-4' : 'py-10'}">${note ? '목록이 없어요' : '이 날은 없어요'}</p>`) + leftBlock + noteBlock;
            modal.classList.remove('hidden');
        }

        function openReviewPlanModal(ds, kind, mode) {
            const isWrong = (mode === 'wrong');
            const isToday = ds === getLocalDateString();
            //   [냐냐 요청] 'wrong' 은 이제 정답률 팝업이다 (2026-09-24) — 위에 갈래별 정답률, 밑에 오늘 틀린 목록.
            //   틀린 목록은 마지막으로 틀린 날 하나만 남아서 오늘만 온전하다 — 지난 날은 정답률만 본다.
            const NO_LIST = { word: [], idiom: [], grammar: [], total: 0 };
            const plan = isWrong
                ? (isToday && typeof getAllWrongOn === 'function' ? getAllWrongOn(ds) : NO_LIST)
                : ((typeof getAllScheduledOn === 'function') ? getAllScheduledOn(ds) : null);
            const modal = document.getElementById('review-plan-modal');
            if (!plan || !modal) return;
            const acc = (isWrong && typeof accuracyBetween === 'function') ? accuracyBetween(ds, ds) : null;
            const accPctText = (acc && acc.pct !== null) ? acc.pct + '%' : '—';

            // [냐냐 요청] 셋 다 여기서 본다. 곡선이 셋인데 단어만 열리면 나머지는 개수만 보고 끝이었다.
            const KINDS = [
                { key: 'word',    icon: '📖', label: '단어',   unit: '단어', list: plan.word || [] },
                { key: 'idiom',   icon: '📘', label: '관용구', unit: '표현', list: plan.idiom || [] },
                { key: 'grammar', icon: '📋', label: '문법',   unit: '문법', list: plan.grammar || [] }
            ];
            const cur = KINDS.find(k => k.key === kind) || KINDS[0];

            const titleEl = document.getElementById('review-plan-title');
            const subEl = document.getElementById('review-plan-sub');
            const bodyEl = document.getElementById('review-plan-body');

            if (titleEl) titleEl.innerText = isWrong
                ? `${fmtDateSlash(ds)} 정답률 ${accPctText}`
                : `${fmtDateSlash(ds)} 복습 예정 · ${cur.icon} ${cur.label} ${cur.list.length}개`;
            setPlanModalCompact(modal, false);      // 일지 팝업이 좁혀두고 갔을 수 있다
            if (subEl) {
                subEl.classList.remove('hidden');   // 일지 팝업이 숨겨두고 갔을 수 있다
                subEl.innerText = isWrong
                    ? '퀴즈 한 문제 · 쓰기 한 낱말 · 첨삭 한 문장을 한 번씩 세요.'
                    : (isToday
                        ? '밀린 복습까지 포함한 숫자예요. 약한 것부터 보여드려요.'
                        : '오늘 걸 제때 다 했을 때 기준이에요. 밀리면 이 날로 더 넘어와요.');
            }

            // [냐냐 요청] 팝업 안에서 '복습 예정 ↔ 틀린 것' 도 오간다 (2026-09-04).
            //   달력에서는 버튼 하나만 누르지만, 들어와서 반대쪽도 볼 수 있어야 한다.
            //   틀린 것은 오늘만 있으니(마지막으로 틀린 날 하나뿐), 오늘이 아니면 이 줄을 안 낸다.
            const otherTotal = isToday
                ? (isWrong
                    ? ((typeof getAllScheduledOn === 'function' ? getAllScheduledOn(ds) : null) || {}).total
                    : ((typeof getAllWrongOn === 'function' ? getAllWrongOn(ds) : null) || {}).total)
                : null;
            //   정답률 탭엔 개수 대신 정답률을 적는다 (사이드바 버튼과 같은 값)
            const wrongTabText = isWrong ? accPctText
                : ((typeof accuracyBetween === 'function' && accuracyBetween(ds, ds).pct !== null) ? accuracyBetween(ds, ds).pct + '%' : '—');
            const modeTab = isToday
                ? `<div class="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 rounded-2xl border border-slate-200 mb-1.5">
                    ${[['plan', '📅 복습 예정', (isWrong ? otherTotal : plan.total) || 0],
                       ['wrong', '🎯 정답률', wrongTabText]].map(([m, label, n]) =>
                        `<button onclick="openReviewPlanModal('${ds}', '${cur.key}', '${m}')" class="py-2 rounded-xl text-[11px] font-black transition-all ${((m === 'wrong') === isWrong) ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'}">${label} ${n}</button>`).join('')}
                   </div>`
                : '';

            // 셋을 오가는 줄. 0개인 것은 눌러도 볼 게 없으니 흐리게 둔다.
            const kindTabs = `<div class="grid grid-cols-3 gap-1.5 p-1 bg-slate-100 rounded-2xl border border-slate-200">
                ${KINDS.map(k => k.list.length
                    ? `<button onclick="openReviewPlanModal('${ds}', '${k.key}', '${isWrong ? 'wrong' : 'plan'}')" class="py-2 rounded-xl text-[11px] font-black transition-all ${k.key === cur.key ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'}">${k.icon} ${k.label} ${k.list.length}</button>`
                    : `<div class="py-2 rounded-xl text-[11px] font-black text-slate-300 text-center">${k.icon} ${k.label} 0</div>`).join('')}
            </div>`;
            const tabs = `<div class="${STICKY_TABS_WRAP}">` + modeTab + kindTabs + `</div>`;

            // 단계는 셋 다 같은 자리에 들어 있지만 꺼내는 길이 다르다
            const stageOf = (it) => cur.key === 'word' ? (it.reviewStage || 0)
                : cur.key === 'idiom' ? (it.stage || 0)
                : (((typeof grammarReview !== 'undefined' && grammarReview[it.id]) || {}).stage || 0);

            const groups = REVIEW_INTERVALS.map((days, stage) => ({
                days, stage,
                items: cur.list.filter(it => stageOf(it) === stage)
            })).filter(g => g.items.length);

            // 단어만 펼쳐서 더 볼 게 있다 (뱃지·메모). 표현·문법은 한 줄로 충분하다.
            const itemHtml = (it) => reviewPlanItemHtml(cur.key, it);

            const label = (stage) => stage === 0 ? '처음 틀린 뒤 첫 복습' : `${stage}번 복습한 ${cur.unit}`;

            if (isWrong) {
                //   갈래별 정답률 — 푼 게 있는 갈래만 한 줄씩 (맞힌 수/푼 수 · %)
                const accTone = (pct) => pct < 50 ? 'text-rose-500' : pct < 80 ? 'text-amber-600' : 'text-emerald-600';
                const accRows = acc ? [['❓ 퀴즈', acc.parts.quiz], ['✍️ 쓰기 (복습·연습)', acc.parts.write], ['🔢 숫자', acc.parts.num], ['🤖 첨삭', acc.parts.ai]]
                    .filter(([, p]) => p.t)
                    .map(([label, p]) => `<div class="flex items-baseline gap-2 px-3 py-2 border-b border-slate-100 last:border-0">
                        <span class="text-xs font-bold text-slate-600">${label}</span>
                        <span class="ml-auto text-[11px] font-bold text-slate-400">${Number.isInteger(p.c) ? p.c : p.c.toFixed(1)}/${p.t}</span>
                        <span class="w-10 text-right text-sm font-black ${accTone(p.pct)}">${p.pct}%</span>
                    </div>`).join('') : '';
                const accBox = accRows
                    ? `<div class="border border-slate-200 rounded-xl mb-3">${accRows}</div>`
                    : '<p class="text-slate-400 text-center text-xs py-3">이 날은 퀴즈·쓰기·숫자·첨삭을 안 했어요.</p>';
                //   틀린 목록은 오늘만 — 탭도 오늘만 낸다
                //   ⚠️ 붙박이 줄엔 위 탭(복습 예정 ↔ 정답률)만 둔다. 갈래 탭까지 넣으면
                //      정답률 표가 그 밑으로 밀려서 팝업을 열자마자 틀린 목록부터 보인다.
                const listPart = isToday
                    ? `<p class="px-0.5 pt-1 pb-1.5 text-[10px] font-black text-slate-400">⚠️ 오늘 틀린 것 ${plan.total} <span class="font-bold">— 퀴즈·게임·복습·첨삭 전부요</span></p>`
                      + `<div class="mb-1.5">${kindTabs}</div>` + (cur.list.length
                        ? `<div class="space-y-1.5">${cur.list.map(itemHtml).join('')}</div>`
                        : '<p class="text-slate-400 text-center text-xs py-4">이 갈래는 오늘 틀린 게 없어요 ✨</p>')
                    : '';
                bodyEl.innerHTML = (modeTab ? `<div class="${STICKY_TABS_WRAP}">${modeTab}</div>` : '') + accBox + listPart;
                modal.classList.remove('hidden');
                return;
            }
            bodyEl.innerHTML = tabs + (groups.length ? groups.map(g => `
                <div class="space-y-1.5">
                    <button onclick="toggleReviewPlanGroup(${g.stage})" class="w-full flex items-center gap-2 bg-white py-1.5 hover:bg-slate-50 rounded-lg transition-colors">
                        <i id="rpg-icon-${g.stage}" class="fa-solid fa-chevron-right text-[10px] text-slate-300 w-2.5"></i>
                        <span class="px-2 py-0.5 rounded-full bg-amber-100 text-amber-700 text-[10px] font-black">${g.days}일차</span>
                        <span class="text-[10px] font-bold text-slate-400">${label(g.stage)}</span>
                        <span class="ml-auto text-[10px] font-black text-slate-500">${g.items.length}개</span>
                    </button>
                    <div id="rpg-${g.stage}" class="hidden space-y-1.5">
                    ${g.items.map(itemHtml).join('')}
                    </div>
                </div>`).join('') : '<p class="text-slate-400 text-center text-xs py-4">이 날 예정된 게 없어요 ✨</p>');

            modal.classList.remove('hidden');
        }

        function toggleReviewPlanGroup(stage) {
            const box = document.getElementById('rpg-' + stage);
            const icon = document.getElementById('rpg-icon-' + stage);
            if (!box) return;
            const opening = box.classList.contains('hidden');
            box.classList.toggle('hidden');
            if (icon) icon.className = `fa-solid fa-chevron-${opening ? 'down' : 'right'} text-[10px] text-slate-300 w-2.5`;
        }

        function closeReviewPlanModal() {
            const m = document.getElementById('review-plan-modal');
            if (m) m.classList.add('hidden');
        }

        function toggleReviewPlanWord(id) {
            const box = document.getElementById('rpw-' + id);
            const icon = document.getElementById('rpw-icon-' + id);
            if (!box) return;
            const opening = box.classList.contains('hidden');
            box.classList.toggle('hidden');
            if (icon) icon.className = `fa-solid fa-chevron-${opening ? 'up' : 'down'} text-[10px] text-slate-300`;
            // 처음 펼칠 때만 내용을 만든다 (61개를 미리 다 그리면 무겁다)
            if (opening && !box.dataset.filled) {
                const w = vocabulary.find(v => v.id === id);
                if (w) {
                    const badges = (typeof buildWordBadgesHtml === 'function') ? buildWordBadgesHtml(w, { align: 'left' }) : '';
                    const notes = (typeof buildNotesHtml === 'function') ? buildNotesHtml(w, {}) : '';
                    const parts = [badges, notes].filter(x => x && x.trim());
                    box.innerHTML = parts.length
                        ? `<div class="space-y-2 pt-1">${parts.join('')}</div>`
                        : '<p class="text-[11px] text-slate-400 pt-1">적어둔 정보가 없어요.</p>';
                }
                box.dataset.filled = '1';
            }
        }

        // [냐냐 요청] 복습 예정 팝업에서 문법 노트를 그 자리에서 펼쳐 본다.
        //   그리는 방법은 '문법 노트 들춰보기'(openGrammarPeek)와 같은 블록 렌더러를 쓴다.
        function toggleReviewPlanGrammar(id) {
            const box = document.getElementById('rpgm-' + id);
            const icon = document.getElementById('rpgm-icon-' + id);
            if (!box) return;
            const opening = box.classList.contains('hidden');
            box.classList.toggle('hidden');
            if (icon) icon.className = `fa-solid fa-chevron-${opening ? 'up' : 'down'} text-[10px] text-slate-300 shrink-0`;
            if (opening && !box.dataset.filled) {
                const t = (typeof getAllGrammarTables === 'function') ? getAllGrammarTables().find(x => x.id === id) : null;
                const blocks = (t && typeof getNoteBlocks === 'function')
                    ? getNoteBlocks(t).map(b => b.type === 'text' ? renderNoteTextBlock(b) : renderNoteTableBlock(t, b)).filter(Boolean).join('')
                    : '';
                box.innerHTML = blocks
                    ? `<div class="space-y-2 pt-1">${blocks}</div>`
                    : '<p class="text-[11px] text-slate-400 pt-1">이 노트에는 아직 내용이 없어요.</p>';
                box.dataset.filled = '1';
            }
        }

        // [냐냐 결정] 복습을 **못 끝낸** 날에 주황 테두리 (2026-10-09) — '다 한 날' 쪽은 거의 모든 칸에 둘려서 안 보였다.
        //   지난날은 공부는 했는데 오늘 줄을 남긴 날만 (공부 안 한 날은 ✗ 가 이미 있다).
        //   [냐냐 결정] 오늘도 남은 게 있으면 테두리 (2026-10-11) — 테두리 = '복습이 남았다' 한 뜻. 다 끝내면 그 자리에서 사라진다.
        function calReviewBorder(ds, n, isPast) {
            const none = { cls: '', title: '' };
            if (ds < STREAK_REVIEW_RULE_FROM) return none;
            if (ds === getLocalDateString()) {
                const left = todayReviewLeft() || 0;
                return left > 0 ? { cls: 'border-2 border-orange-400', title: ` · 복습 ${left}개 남음` } : none;
            }
            const d = nyanyaDiary[ds];
            if (!d || n === 0 || !isPast || d.reviewDone === true) return none;
            return { cls: 'border-2 border-orange-400', title: ` · 복습 ${d.reviewLeft || 0}개 남김` };
        }

        function renderCalendar() {
            const container = document.getElementById('learning-calendar');
            const titleEl = document.getElementById('cal-title');
            if (!container || !titleEl) return;

            if (calView === 'month') {
                titleEl.innerText = `${calYear}년 ${calMonth + 1}월`;
                const first = new Date(calYear, calMonth, 1);
                const startDow = first.getDay(); // 0=일
                const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
                // 이달 최대 학습량 (상대평가 기준)
                let maxVal = 0;
                for (let d = 1; d <= daysInMonth; d++) {
                    const v = dayEffort(fmtDate(new Date(calYear, calMonth, d)));   // 진하기 기준은 첨삭 5배
                    if (v > maxVal) maxVal = v;
                }
                const todayStr = getLocalDateString();
                const dowHead = ['일','월','화','수','목','금','토'].map((d, i) =>
                    `<div class="text-center text-[10px] font-bold ${i===0?'text-rose-400':i===6?'text-blue-400':'text-slate-400'}">${d}</div>`).join('');
                let cells = '';
                for (let i = 0; i < startDow; i++) cells += `<div></div>`;
                for (let d = 1; d <= daysInMonth; d++) {
                    const ds = fmtDate(new Date(calYear, calMonth, d));
                    const n = dayActivity(ds);
                    const isToday = ds === todayStr;
                    // [냐냐 PATCH] 지나간 날인데 학습 기록이 0이면 은은한 회색 ✗ (빨강은 부담스러워서 부드럽게)
                    const isPast = ds < todayStr;
                    const showX = isPast && n === 0;
                    // [냐냐 요청] 앞으로 복습이 잡힌 날은 점을 찍어둔다 — 눌러보지 않아도 몰리는 날이 보이게.
                    const plan3 = (!isPast && typeof getAllScheduledOn === 'function') ? getAllScheduledOn(ds) : null;
                    const plan = (plan3 || {}).total || 0;
                    const dot = plan > 0 ? `<span class="absolute bottom-0.5 w-1 h-1 rounded-full bg-amber-500"></span>` : '';
                    const inner = showX
                        ? `<span class="relative flex items-center justify-center w-full h-full"><span class="text-slate-300">${d}</span><i class="fa-solid fa-xmark absolute text-slate-300/60 text-[13px]"></i></span>`
                        : `<span class="relative flex items-center justify-center w-full h-full">${d}${dot}</span>`;
                    //   [냐냐 요청] 여기도 단어·관용구와 문법을 갈라서 적는다 (2026-09-21)
                    const planTitle = plan > 0
                        ? ` · 복습 예정 단어·관용구 ${(plan3.word || []).length + (plan3.idiom || []).length}개 · 문법 ${(plan3.grammar || []).length}개`
                        : '';
                    // [냐냐 요청] 지금 펼쳐둔 날은 진하게, 오늘은 늘 테두리로 (둘이 겹치면 진한 쪽)
                    const isPicked = ds === (calSelectedDay || todayStr);
                    const ringCls = isPicked ? 'ring-2 ring-violet-600' : (isToday ? 'ring-2 ring-violet-400' : '');
                    //   [냐냐 요청] 복습을 못 끝낸 날은 칸 안쪽 주황 테두리 (2026-10-09) — 보라 테두리(오늘·고른 날)는 바깥(ring)이라 같이 보인다.
                    const rv = calReviewBorder(ds, n, isPast);
                    cells += `<div onclick="showCalendarDayDetail('${ds}')" class="aspect-square rounded-md flex items-center justify-center text-[10px] font-bold cursor-pointer hover:ring-2 hover:ring-violet-300 transition-all ${calColor(dayEffort(ds), maxVal)} ${rv.cls} ${ringCls}" title="${fmtDateSlash(ds)} · ${showX ? '학습 없음' : n + '개 학습'}${rv.title}${planTitle} (클릭하면 상세)">${inner}</div>`;
                }
                container.innerHTML = `<div class="grid grid-cols-7 gap-1 mb-1">${dowHead}</div><div class="grid grid-cols-7 gap-1">${cells}</div>`;
            } else if (calView === 'year') {
                titleEl.innerText = `${calYear}년`;
                // 각 월의 총 학습량
                const monthVals = [], monthEff = [];
                for (let m = 0; m < 12; m++) {
                    const dim = new Date(calYear, m + 1, 0).getDate();
                    let sum = 0, eff = 0;
                    for (let d = 1; d <= dim; d++) { const ds = fmtDate(new Date(calYear, m, d)); sum += dayActivity(ds); eff += dayEffort(ds); }
                    monthVals.push(sum); monthEff.push(eff);
                }
                const maxVal = Math.max(...monthEff);
                const cells = monthVals.map((v, m) =>
                    `<button onclick="calPickMonth(${m})" class="aspect-square rounded-lg flex flex-col items-center justify-center text-xs font-bold ${calColor(monthEff[m], maxVal)} transition-all hover:ring-2 hover:ring-violet-300" title="${calYear}년 ${m+1}월 · ${v}개 학습">
                        <span>${m + 1}월</span>
                        <span class="text-[9px] opacity-80">${v}</span>
                    </button>`).join('');
                container.innerHTML = `<div class="grid grid-cols-3 gap-2">${cells}</div>`;
            } else { // decade
                const startY = Math.floor(calYear / 10) * 10;
                titleEl.innerText = `${startY} ~ ${startY + 9}`;
                const yearVals = [];
                for (let y = startY; y < startY + 10; y++) {
                    let sum = 0, eff = 0;
                    for (const ds in nyanyaDiary) {
                        if (ds.startsWith(String(y))) { sum += dayActivity(ds); eff += dayEffort(ds); }
                    }
                    yearVals.push({ year: y, val: sum, eff });
                }
                const maxVal = Math.max(...yearVals.map(x => x.eff));
                const cells = yearVals.map(x =>
                    `<button onclick="calPickYear(${x.year})" class="aspect-square rounded-lg flex flex-col items-center justify-center text-xs font-bold ${calColor(x.eff, maxVal)} transition-all hover:ring-2 hover:ring-violet-300" title="${x.year}년 · ${x.val}개 학습">
                        <span>${x.year}</span>
                        <span class="text-[9px] opacity-80">${x.val}</span>
                    </button>`).join('');
                container.innerHTML = `<div class="grid grid-cols-3 gap-2">${cells}</div>`;
            }
        }

        // 제목 클릭 → 확대 (월→연→연도별)
        function calZoomOut() {
            if (calView === 'month') calView = 'year';
            else if (calView === 'year') calView = 'decade';
            renderCalendar();
        }
        // 연 화면에서 월 클릭 → 그 월 상세
        function calPickMonth(m) {
            calMonth = m;
            calView = 'month';
            renderCalendar();
        }
        // 연도별 화면에서 연도 클릭 → 그 해 월별
        function calPickYear(y) {
            calYear = y;
            calView = 'year';
            renderCalendar();
        }
        // 이전/다음 (화면 단위로)
        function calNav(dir) {
            if (calView === 'month') {
                calMonth += dir;
                if (calMonth < 0) { calMonth = 11; calYear--; }
                else if (calMonth > 11) { calMonth = 0; calYear++; }
            } else if (calView === 'year') {
                calYear += dir;
            } else {
                calYear += dir * 10;
            }
            renderCalendar();
        }

        function renderStreakBadge() {
            const streak = calcStreak();
            // 최고 기록 갱신 (learnerProfile에 저장)
            if (typeof learnerProfile !== 'undefined' && learnerProfile) {
                if (!learnerProfile.bestStreak) learnerProfile.bestStreak = 0;
                if (streak > learnerProfile.bestStreak) {
                    learnerProfile.bestStreak = streak;
                    s3('misc', 'learnerProfile');
                    saveToStorage();
                }
            }
            const best = (typeof learnerProfile !== 'undefined' && learnerProfile) ? (learnerProfile.bestStreak || 0) : 0;

            // 학습기록 탭의 연속 학습일 카드 갱신
            const mainEl = document.getElementById('streak-main');
            const bestEl = document.getElementById('streak-best');
            const fireEl = document.getElementById('streak-fire');
            if (mainEl && bestEl) {
                if (streak >= 1) {
                    mainEl.innerText = `${streak}일 연속`;
                    mainEl.className = "text-2xl font-black text-orange-700 leading-tight";
                    if (fireEl) fireEl.innerText = "🔥";
                    if (best === streak && best > 1) {
                        bestEl.innerText = `🎉 최고 기록 갱신 중! (${best}일)`;
                    } else {
                        bestEl.innerText = `최고 기록: ${best}일`;
                    }
                } else {
                    // 연속 끊김
                    mainEl.innerText = "0일 연속";
                    mainEl.className = "text-2xl font-black text-slate-400 leading-tight";
                    if (fireEl) fireEl.innerText = "❄️";
                    bestEl.innerText = best >= 1 ? `최고 기록: ${best}일` : "아직 기록이 없어요";
                }
            }

            // 사이드바 일일 학습일지의 연속 학습일 줄 갱신
            const diaryLine = document.getElementById('diary-streak-line');
            const diaryDays = document.getElementById('diary-streak-days');
            const diaryBest = document.getElementById('diary-streak-best');
            const diaryFire = document.getElementById('diary-streak-fire');
            if (diaryLine && diaryDays && diaryBest) {
                if (streak >= 1 || best >= 1) {
                    diaryLine.classList.remove('hidden');
                    diaryDays.innerText = `${streak}일 연속`;
                    diaryBest.innerText = `최고 ${best}일`;
                    if (diaryFire) diaryFire.innerText = streak >= 1 ? "🔥" : "❄️";
                    diaryDays.className = streak >= 1 ? "text-orange-700" : "text-slate-400";
                } else {
                    diaryLine.classList.add('hidden');
                }
            }
        }

        // [냐냐 PATCH-0배치] 오늘 복습하면 좋은 단어 = 오늘 틀린 단어. 통합 점수 낮은(=약한) 순.
        function getTodayReviewWords() {
            const today = getLocalDateString();
            return vocabulary
                .filter(w => w.lastWrongDate === today && !w.mastered)
                .sort((a, b) => getScore(a) - getScore(b));
        }

        // [냐냐 PATCH] 단어별 정답률 (이번 통계 기간 동안). 시도 3회 미만이면 null(표시 안 함)
        function getWordAccuracy(w) {
            const c = w.correctTotal || 0;
            const x = w.wrongTotal || 0;
            const total = c + x;
            if (total < 3) return null; // 데이터 적으면 신뢰 어려움
            return Math.round(c / total * 100);
        }

        // [냐냐 PATCH] 정답률 통계 주기적 초기화 (기본 1달마다) — 최근 실력만 반영
        const STATS_RESET_MONTHS = 1; // 몇 달마다 초기화할지 (1 또는 2)
        function currentStatsPeriod() {
            const d = new Date();
            // STATS_RESET_MONTHS 단위로 기간 키 생성 (예: 1달=매월, 2달=격월)
            const periodIndex = Math.floor(d.getMonth() / STATS_RESET_MONTHS);
            return `${d.getFullYear()}-${periodIndex}`;
        }
        function checkStatsReset() {
            const saved = localStorage.getItem('nyanya_stats_period');
            const now = currentStatsPeriod();
            if (saved && saved !== now) {
                // 기간이 바뀌었으면 모든 단어의 정답/오답 카운터 초기화
                vocabulary.forEach(w => { if (w.correctTotal || w.wrongTotal) s3('word', w); w.correctTotal = 0; w.wrongTotal = 0; });
                try { saveToStorage(); } catch (e) {}
            }
            try { localStorage.setItem('nyanya_stats_period', now); } catch (e) {}
        }

        // [냐냐 PATCH] 망각곡선 복습 — 틀린 날로부터 며칠 지났는지 계산
        function daysSince(dateStr) {
            if (!dateStr) return -1;
            const parts = dateStr.split('-').map(Number);
            if (parts.length !== 3) return -1;
            const then = new Date(parts[0], parts[1] - 1, parts[2]);
            const now = new Date();
            now.setHours(0, 0, 0, 0);
            then.setHours(0, 0, 0, 0);
            return Math.round((now - then) / (1000 * 60 * 60 * 24));
        }

        // 망각곡선 복습 주기 (일). 이 날짜에 해당하면 복습 대상
        const REVIEW_INTERVALS = [1, 3, 7, 14, 30];

        // [냐냐 요청] 틀렸을 때 곡선을 처음(0)으로 되돌리지 않고 '한 단계만' 뒤로 물린다.
        //   14일을 버틴 단어가 실수 한 번에 1일차로 떨어지는 게 과했다.
        //   퀴즈·게임·복습·첨삭 어디서 틀리든 이 규칙 하나로 간다.
        //     stage 4(30일) → 3(14일) → 2(7일) → 1(3일) → 0(1일) → 0
        //   ⚠️ 하루에 한 번만 물린다. 같은 오답 한 건에 addWordScore 와
        //      markWordReviewedToday 가 잇따라 불려서 두 단계씩 떨어지면 안 된다.
        //      (예전엔 둘 다 0으로 만들어서 몇 번을 불러도 결과가 같았다)
        // ============================================================
        // [냐냐 요청] 30일 칸(마지막 단계)에서 틀려 미끄러지면 '졸업에 실패했어요' 알림 (2026-10-14).
        //   졸업은 '망각곡선 졸업! 🎓' 이 뜨는데, 그 앞에서 미끄러진 건 아무 말 없이 14일 칸으로 내려가 있었다.
        //   단어·관용구·문법이 같은 말을 쓴다. 이미 졸업한 것을 다시 틀린 건 여기 안 든다 (30일 칸을 기다리던 것만).
        // ============================================================
        function showGraduationFail(label) {
            if (typeof showToast !== 'function') return;
            const back = REVIEW_INTERVALS[REVIEW_INTERVALS.length - 2];
            showToast(`"${label}" 졸업에 실패했어요 😢 ${back}일 칸으로 내려가요`, "info");
        }
        function demoteReviewStage(w) {
            if (!w) return;
            s3('word', w);
            const today = getLocalDateString();
            if (w.lastDemoteDate === today) return;
            w.lastDemoteDate = today;
            // 졸업한 단어(마지막 칸 밖)는 마지막 칸으로 당겨놓고 뺀다 — 안 그러면
            // 방금 잊어버린 단어를 30일 뒤에나 다시 묻게 된다
            const last = REVIEW_INTERVALS.length - 1;
            if (w.lastWrongDate && (w.reviewStage || 0) === last) showGraduationFail(w.word);
            const cur = Math.min(w.reviewStage || 0, last);
            w.reviewStage = Math.max(0, cur - 1);
        }

        // 오늘 복습해야 할 단어
        // [냐냐 요청] B방식 — 놓친 복습도 사라지지 않고 할 때까지 계속 뜬다.
        //   w.reviewStage = 지금까지 끝낸 복습 단계 수 (0이면 아직 1일차도 안 함)
        //   기준일 = 마지막으로 복습한 날(lastReviewDate). 아직 복습 전이면 틀린 날.
        //   다음 복습일 = 기준일 + REVIEW_INTERVALS[reviewStage] 일
        //   '정확히 그날'이 아니라 '그날이 지났으면' 계속 대상 → 밀린 복습 유지
        //   [냐냐 지적] 예전엔 마스터 단어를 통째로 빼고 있었다. 냐냐가 정한 규칙이 아니라
        //   이 함수를 처음 만든 날부터 그냥 박혀 있던 조건이었다. 그 바람에 마스터 단어는
        //   틀려서 곡선 안으로 들어와도 복습에 영영 안 나왔다 — 점수가 높으면(5 이상)
        //   마스터가 안 풀리기 때문이다. 실제로 aprender 는 40일 동안 안 나왔다.
        //   이제는 안 뺀다. 한 번도 안 틀린 단어는 lastWrongDate 가 없어서 어차피 안 나온다.
        // ============================================================
        // [냐냐 요청] '아직 한 번도 안 만난 단어' (2026-09-03).
        //   단어장 1174개에서 무작위로 20개씩 뽑으니 한 바퀴 도는 데 쉰 번이 넘게 걸린다 —
        //   실제로 절반이 넘는 단어가 아직 점수 한 번 못 받았다. 그 단어들만 골라 볼 수 있게 한다.
        //   ⚠️ '점수가 0' 만으로는 모자란다 (+2 받았다가 −2 로 돌아온 단어도 0이다).
        //      맞힌 적·틀린 적·곡선·마스터 흔적이 하나도 없어야 '안 만난 것' 이다.
        // ============================================================
        function isUntouchedWord(w) {
            if (!w) return false;
            return (w.score || 0) === 0
                && !(w.correctTotal || 0) && !(w.wrongTotal || 0)
                && !w.lastWrongDate && !w.lastReviewDate
                && !w.mastered && !w.perfect && !w.weak && !w.subjectivePassed;
        }

        // ============================================================
        // [냐냐 요청] 오늘 차례인 것이 **복습 밖에서** 틀려도 오늘 줄에 남긴다 (2026-09-14).
        //   냐냐님 말씀 — "내가 어떤 단어를 다른 데서 맨날 틀려. 근데 그럼 그 단어는
        //   복습으로 복습할 수가 없어서."  재보니 진짜로 그랬다:
        //     곡선에 들어온 단어 290개 중 쓰기 복습을 한 번도 못 받은 것이 26개,
        //     그 중 estar 는 다섯 번 틀리는 동안 복습에 한 번도 안 올라왔다.
        //   까닭은 이렇다 — 첨삭에서 틀리면 lastWrongDate 가 오늘로 덮어써지면서
        //   셈이 오늘부터 다시 시작돼 그날 줄에서 빠진다. 냐냐님은 하루에 첨삭을 열 번쯤 하고
        //   복습은 몰아서 한 번 하시니, 자주 틀리는 낱말일수록 첨삭이 먼저 와서 복습을 못 받는다.
        //   자주 틀린다는 건 제일 복습이 필요하다는 뜻인데 바로 그것이 빠지니 거꾸로 돌던 셈이다.
        //   ⚠️ 곡선은 손대지 않는다 — 한 칸 뒤로 가는 것도, 날짜도 하던 그대로다.
        //      바뀌는 건 '오늘 줄에 남는가' 하나뿐이다.
        //   ⚠️ **복습에서** 틀린 것은 그대로 빠진다 (문법과 같은 기준) — 오늘 몫은 이미 푼 것이다.
        //      복습 경로는 답이 맞든 틀리든 lastReviewDate 를 오늘로 적으므로 저절로 갈린다.
        //   ⚠️ 오늘 줄에 남길지는 **틀리는 그 순간에** 잰다. 날짜를 덮어쓰고 나면 알 수 없다.
        // ============================================================
        function curveIsDue(lastReviewDate, lastWrongDate, stage, keepDueDate) {
            const today = getLocalDateString();
            if (lastReviewDate === today) return false;        // 오늘 이미 복습함
            if (keepDueDate === today) return true;            // 밖에서 틀렸어도 오늘 몫은 남아 있다
            if (stage >= REVIEW_INTERVALS.length) return false; // 복습 주기 다 마침
            const base = lastReviewDate || lastWrongDate;      // 복습했으면 그날부터 다시 셈
            return daysSince(base) >= REVIEW_INTERVALS[stage]; // 지났으면 계속 대상(밀린 복습)
        }

        function migrateCurveEnteredDates() {
            let changed = false;
            (vocabulary || []).forEach(w => {
                if (w.lastWrongDate && !w.curveEnteredDate) { w.curveEnteredDate = w.lastWrongDate; changed = true; }
            });
            [idiomReview, grammarReview].forEach(book => {
                Object.keys(book || {}).forEach(k => {
                    const rec = book[k];
                    if (rec && rec.lastWrongDate && !rec.curveEnteredDate) { rec.curveEnteredDate = rec.lastWrongDate; changed = true; }
                });
            });
            return changed;
        }

        function getReviewDueWords() {
            return vocabulary.filter(w => w.lastWrongDate
                && curveIsDue(w.lastReviewDate, w.lastWrongDate, w.reviewStage || 0, w.keepDueDate)
            ).sort((a, b) => getScore(a) - getScore(b)); // [냐냐 PATCH-0배치] 점수 낮은(=약한) 순
        }

        // [냐냐 요청] 망각곡선 전체 그림 — 내 단어들이 지금 어느 칸에 흩어져 있나.
        //   달력은 '그날 예정'만 보여줘서, 30일차에 몇 개가 쌓였는지 같은 건 며칠씩
        //   눌러봐야 알 수 있었다. 여기서는 한 장으로 본다.
        //   ⚠️ 분류 기준은 getReviewDueWords 와 똑같이 간다. 한쪽만 고치면 숫자가 어긋난다.
        //   ⚠️ [냐냐 지적] 마스터와 곡선 졸업은 별개다. 예전엔 한 칸에 뭉쳐 세는 바람에
        //      "졸업 58개"처럼 보였는데, 사실 졸업은 0개이고 전부 마스터였다.
        //      그중 46개는 한 번도 안 틀려서 곡선에 들어온 적조차 없는 단어였다.
        //      곡선 위치(안/졸업/미진입)로 한 번 가르고, 마스터는 그 위에 겹치는 표시로 따로 센다.
        function getReviewCurveStats() {
            const today = getLocalDateString();
            const stats = {
                total: vocabulary.length,
                due: 0,               // 오늘 해야 할 것 (밀린 것 포함)
                overdue: 0,           // 그중 예정일이 지난 것
                waiting: 0,           // 곡선 안에 있지만 아직 차례가 아닌 것
                inCurve: 0,           // 곡선 안 전체 = due + waiting
                graduated: 0,         // 30일차까지 다 버틴 것
                never: 0,             // 한 번도 안 틀린 것 (곡선에 들어온 적 없음)
                mastered: 0,          // 마스터 — 곡선과 별개 축
                masteredNeverWrong: 0,// 마스터 중 한 번도 안 틀린 것
                masteredInCurve: 0,   // 마스터인데 곡선 안에도 들어 있는 것 (복습에는 나온다)
                byStage: REVIEW_INTERVALS.map(() => 0)   // 곡선 안 단어의 단계별 개수
            };
            vocabulary.forEach(w => {
                const stage = w.reviewStage || 0;
                if (w.mastered) stats.mastered++;
                if (!w.lastWrongDate) {
                    stats.never++;
                    if (w.mastered) stats.masteredNeverWrong++;
                    return;
                }
                if (stage >= REVIEW_INTERVALS.length) { stats.graduated++; return; }
                stats.inCurve++;
                stats.byStage[stage]++;
                if (w.mastered) stats.masteredInCurve++;
                if (w.lastReviewDate === today) { stats.waiting++; return; }
                const gap = daysSince(w.lastReviewDate || w.lastWrongDate);
                const kept = (w.keepDueDate === today);   // 밖에서 틀렸어도 남겨둔 오늘 몫
                if (kept || gap >= REVIEW_INTERVALS[stage]) {
                    stats.due++;
                    if (!kept && gap > REVIEW_INTERVALS[stage]) stats.overdue++;
                } else {
                    stats.waiting++;
                }
            });
            return stats;
        }

        // ============================================================
        // [냐냐 요청] 학습기록 망각곡선의 막대를 누르면 그 칸에 뭐가 들었는지 본다 (2026-09-07).
        //   개수만 보이니 '30일차 5개' 가 뭔지 알 수가 없었다.
        //   ⚠️ 고르는 기준은 getReviewCurveStats·getIdiomCurveStats·getGrammarCurveStats 의
        //      byStage 와 글자 그대로 같아야 한다. 한쪽만 고치면 막대와 목록의 수가 어긋난다.
        // ============================================================
        const CURVE_KINDS = {
            word:    { icon: '📖', label: '단어',   unit: '단어' },
            idiom:   { icon: '📘', label: '관용구', unit: '표현' },
            grammar: { icon: '📋', label: '문법',   unit: '문법' }
        };

        //   그 칸이 오늘 할 차례인가 (목록에서 앞으로 올리는 데 쓴다)
        function curveRecDue(lastReviewDate, lastWrongDate, stage, keepDueDate) {
            return curveIsDue(lastReviewDate, lastWrongDate, stage, keepDueDate);
        }

        //   곡선 위의 한 줄을 갈래에 상관없이 같은 모양으로 넘겨준다.
        //   기록이 놓인 자리가 셋 다 달라서(단어는 제 몸에, 관용구·문법은 따로) 여기서 한 번만 가른다.
        function eachCurveRec(kind, fn) {
            // [냐냐 요청] '한 번도 안 틀림' 을 둘로 가른다 (2026-09-10).
            //   만나서 다 맞힌 것과 아직 한 번도 안 만난 것은 전혀 다른 이야기인데 한 칸에 섞여 있었다.
            //   재보니 단어 1036개 중 만나본 건 117개뿐이고 919개는 아직 시작도 안 한 것이었다.
            //   ⚠️ 관용구는 점수도 곡선도 안 남아서 '만난 날'(lastSeenDate)을 따로 적어둔다 —
            //      markIdiomSeen 이 게임·퀴즈·쓰기에서 이미 그 일을 하고 있다.
            if (kind === 'word') {
                (vocabulary || []).forEach(w => fn({
                    it: w, wrong: w.lastWrongDate, review: w.lastReviewDate, keep: w.keepDueDate,
                    entered: w.curveEnteredDate || w.lastWrongDate,
                    stage: w.reviewStage || 0, sort: getScore(w),
                    //   [냐냐 지적] 쓰기 복습의 '안 만난' 개수와 안 맞았다 (2026-09-21).
                    //   여기서는 날짜·정오답 횟수만 봐서, 첨삭 훑기나 등급 버튼으로 점수만 붙은 단어를
                    //   '아직 안 만난 것' 으로 셌다 (607 ↔ 827, 220개 차이). 잣대를 한 곳으로 모은다.
                    met: !((typeof isUntouchedWord === 'function') ? isUntouchedWord(w)
                        : !(w.lastWrongDate || w.lastReviewDate || (w.correctTotal || 0) || (w.wrongTotal || 0)))
                }));
            } else if (kind === 'idiom') {
                (vocabulary || []).forEach(w => {
                    const list = (typeof wordIdiomList === 'function') ? wordIdiomList(w) : [];
                    list.forEach(item => {
                        const rec = (idiomReview || {})[idiomKey(w.id, item.idiom)] || {};
                        fn({ it: { word: w, idiom: item }, wrong: rec.lastWrongDate, review: rec.lastReviewDate,
                             keep: rec.keepDueDate, entered: rec.curveEnteredDate || rec.lastWrongDate,
                             stage: rec.stage || 0, sort: 0,
                             met: (typeof isUntouchedIdiom === 'function')
                                 ? !isUntouchedIdiom(w.id, item.idiom)
                                 : !!(rec.lastWrongDate || rec.lastReviewDate) });
                    });
                });
            } else {
                const tables = (typeof getAllGrammarTables === 'function') ? getAllGrammarTables() : [];
                tables.forEach(t => {
                    const rec = (grammarReview || {})[t.id] || {};
                    fn({ it: t, wrong: rec.lastWrongDate, review: rec.lastReviewDate, keep: rec.keepDueDate,
                         entered: rec.curveEnteredDate || rec.lastWrongDate, stage: rec.stage || 0,
                         sort: (typeof getGrammarScore === 'function') ? getGrammarScore(t.id) : 0,
                         met: !((typeof isUntouchedGrammar === 'function') ? isUntouchedGrammar(t.id)
                             : !(rec.lastWrongDate || rec.lastReviewDate)) });
                });
            }
        }

        //   [냐냐 요청] 곡선 목록은 **오래 붙잡고 있는 것부터** 낸다 (2026-09-14).
        //   들어온 날이 없는 것(곡선 밖 = '한 번도 안 틀림')은 뒤로 보내고 예전처럼 약한 순으로 둔다.
        function curveSortByAge(list) {
            const at = (x) => x.entered ? new Date(x.entered).getTime() : Infinity;
            list.sort((a, b) => (at(a) - at(b)) || (a.sort - b.sort));
            return list;
        }

        function getCurveStageItems(kind, stage) {
            const out = [];
            if (stage < 0 || stage >= REVIEW_INTERVALS.length) return out;
            eachCurveRec(kind, r => {
                if (!r.wrong || r.stage !== stage) return;
                out.push({ it: r.it, due: curveRecDue(r.review, r.wrong, stage, r.keep), sort: r.sort, entered: r.entered });
            });
            curveSortByAge(out);
            return out;
        }

        // ============================================================
        // [냐냐 요청] 막대 위의 숫자 넷도 눌러서 뭐가 들었는지 본다 (2026-09-07).
        //   오늘 복습할 것 · 곡선 안 · 곡선 졸업 · 한 번도 안 틀림.
        //   ⚠️ 고르는 기준은 getReviewCurveStats·getIdiomCurveStats·getGrammarCurveStats 와 같아야 한다.
        // ============================================================
        //   받침이 있으면 '이에요', 없으면 '예요' (표현·문법 vs 단어)
        function curveYeyo(unit) {
            const code = String(unit || '').charCodeAt(String(unit || '').length - 1) - 0xac00;
            return (code >= 0 && code <= 11171 && code % 28 === 0) ? '예요' : '이에요';
        }

        const CURVE_BUCKETS = [
            { key: 'due',       label: '오늘 복습할 것' },
            { key: 'inCurve',   label: '곡선 안' },
            { key: 'graduated', label: '곡선 졸업' },
            { key: 'never',     label: '한 번도 안 틀림' }
        ];

        function getCurveBucketItems(kind, bucket) {
            const out = [];
            const last = REVIEW_INTERVALS.length;
            eachCurveRec(kind, r => {
                if (!r.wrong) { if (bucket === 'never') out.push({ it: r.it, due: false, sort: r.sort, met: !!r.met }); return; }
                if (r.stage >= last) { if (bucket === 'graduated') out.push({ it: r.it, due: false, sort: r.sort, entered: r.entered }); return; }
                const due = curveRecDue(r.review, r.wrong, r.stage, r.keep);
                if (bucket === 'inCurve') out.push({ it: r.it, due, sort: r.sort, entered: r.entered });
                else if (bucket === 'due' && due) out.push({ it: r.it, due: true, sort: r.sort, entered: r.entered });
            });
            curveSortByAge(out);
            return out;
        }

        //   '한 번도 안 틀림' 은 천 개가 넘을 수 있다 — 한 번에 다 그리면 무겁다
        const CURVE_LIST_MAX = 300;

        function openCurveBucketModal(kind, bucket) {
            const modal = document.getElementById('review-plan-modal');
            const meta = CURVE_KINDS[kind];
            const bmeta = CURVE_BUCKETS.find(b => b.key === bucket);
            if (!modal || !meta || !bmeta) return;
            const rows = getCurveBucketItems(kind, bucket);
            const dueN = rows.filter(r => r.due).length;

            const titleEl = document.getElementById('review-plan-title');
            const subEl = document.getElementById('review-plan-sub');
            const bodyEl = document.getElementById('review-plan-body');
            if (titleEl) titleEl.innerText = `${bmeta.label} · ${meta.icon} ${meta.label} ${rows.length}개`;
            const y = curveYeyo(meta.unit);
            const SUB = {
                due: `곡선 차례가 된 ${meta.unit}${y}. 밀린 것도 다 들어 있어요.`,
                inCurve: `한 번이라도 틀려서 곡선에 들어와 있는 ${meta.unit}${y}.`,
                graduated: `${REVIEW_INTERVALS[REVIEW_INTERVALS.length - 1]}일까지 다 버틴 ${meta.unit}${y}.`,
                never: `한 번도 안 틀려서 곡선에 들어온 적이 없는 ${meta.unit}${y}. 만나본 것과 아직 안 만난 것을 갈라 뒀어요.`
            };
            if (subEl) subEl.innerText = (SUB[bucket] || '')
                + ((bucket !== 'due' && dueN) ? ` 이 중 ${dueN}개가 오늘 할 것이에요.` : '');

            const counts = {};
            CURVE_BUCKETS.forEach(b => { counts[b.key] = getCurveBucketItems(kind, b.key).length; });
            const tabs = `<div class="${STICKY_TABS_WRAP}"><div class="grid grid-cols-4 gap-1.5 p-1 bg-slate-100 rounded-2xl border border-slate-200">
                ${CURVE_BUCKETS.map(b => counts[b.key]
                    ? `<button onclick="openCurveBucketModal('${kind}', '${b.key}')" class="py-1.5 px-1 rounded-xl text-[10px] font-black leading-tight transition-all ${b.key === bucket ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'}">${b.label}<br><span class="text-[10px] font-bold">${counts[b.key]}</span></button>`
                    : `<div class="py-1.5 px-1 rounded-xl text-[10px] font-black leading-tight text-slate-300 text-center">${b.label}<br><span class="text-[10px] font-bold">0</span></div>`).join('')}
            </div></div>`;

            //   [냐냐 요청] 빨간 점은 뺐다 (2026-09-14). '오늘 복습할 것' 칸이 따로 있어서 겹치고,
            //   점 때문에 '오늘 할 것 먼저' 로 줄을 세우느라 오래된 순으로 못 보고 있었다.
            //   개수는 아래 설명 줄에 그대로 남긴다.
            const itemHtml = (r) => reviewPlanItemHtml(kind, r.it);
            const listHtml = (list) => {
                const shown = list.slice(0, CURVE_LIST_MAX);
                const more = list.length - shown.length;
                return `<div class="space-y-1.5">${shown.map(itemHtml).join('')}</div>`
                    + (more ? `<p class="text-[11px] text-slate-400 text-center pt-2">…외 ${more}개는 안 그렸어요 (너무 많아서요)</p>` : '');
            };
            // [냐냐 요청] '한 번도 안 틀림' 은 칸을 늘리지 않고 목록 안에서 두 묶음으로 가른다 (2026-09-10).
            //   냐냐님이 "표가 이뻐서 더 늘리고 싶진 않다" 고 하셔서 다섯째 칸을 안 만들었다.
            //   단계 팝업이 이미 묶음 모양을 쓰고 있어서 낯설지 않다. 묶음마다 따로 잘라야
            //   한쪽이 CURVE_LIST_MAX 를 다 먹고 다른 쪽이 안 보이는 일이 없다.
            const group = (icon, label, list) => list.length
                ? `<div class="space-y-1.5">
                        <p class="text-[11px] font-black text-slate-500 pt-1">${icon} ${label} ${list.length}</p>
                        ${listHtml(list)}
                   </div>`
                : '';
            const empty = '<p class="text-slate-400 text-center text-xs py-4">여기는 비어 있어요 ✨</p>';
            bodyEl.innerHTML = tabs + (!rows.length ? empty : (bucket === 'never'
                ? `<div class="space-y-3">
                        ${group('✅', `만나서 다 맞힌 ${meta.unit}`, rows.filter(r => r.met))}
                        ${group('⬜', `아직 안 만난 ${meta.unit}`, rows.filter(r => !r.met))}
                   </div>`
                : listHtml(rows)));
            modal.classList.remove('hidden');
        }

        function openCurveStageModal(kind, stage) {
            const modal = document.getElementById('review-plan-modal');
            const meta = CURVE_KINDS[kind];
            if (!modal || !meta) return;
            const rows = getCurveStageItems(kind, stage);
            const days = REVIEW_INTERVALS[stage];
            const dueN = rows.filter(r => r.due).length;

            const titleEl = document.getElementById('review-plan-title');
            const subEl = document.getElementById('review-plan-sub');
            const bodyEl = document.getElementById('review-plan-body');
            if (titleEl) titleEl.innerText = `${days}일차 · ${meta.icon} ${meta.label} ${rows.length}개`;
            const yeyo = curveYeyo(meta.unit);
            if (subEl) subEl.innerText = (stage === 0
                ? `아직 첫 복습을 못 넘긴 ${meta.unit}${yeyo}.`
                : `${stage}번 복습하고 ${days}일을 기다리는 ${meta.unit}${yeyo}.`)
                + (dueN ? ` 이 중 ${dueN}개가 오늘 할 것이에요.` : '');

            // 칸 사이를 오간다 — 빈 칸은 눌러도 볼 게 없으니 흐리게 둔다
            const counts = REVIEW_INTERVALS.map((d, i) => getCurveStageItems(kind, i).length);
            const tabs = `<div class="${STICKY_TABS_WRAP}"><div class="grid grid-cols-5 gap-1.5 p-1 bg-slate-100 rounded-2xl border border-slate-200">
                ${REVIEW_INTERVALS.map((d, i) => counts[i]
                    ? `<button onclick="openCurveStageModal('${kind}', ${i})" class="py-1.5 rounded-xl text-[11px] font-black leading-tight transition-all ${i === stage ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'}">${d}일<br><span class="text-[10px] font-bold">${counts[i]}</span></button>`
                    : `<div class="py-1.5 rounded-xl text-[11px] font-black leading-tight text-slate-300 text-center">${d}일<br><span class="text-[10px] font-bold">0</span></div>`).join('')}
            </div></div>`;

            bodyEl.innerHTML = tabs + (rows.length
                ? `<div class="space-y-1.5">${rows.map(r => reviewPlanItemHtml(kind, r.it)).join('')}</div>`
                : '<p class="text-slate-400 text-center text-xs py-4">이 칸은 비어 있어요 ✨</p>');
            modal.classList.remove('hidden');
        }

        // [냐냐 요청] 학습기록의 망각곡선 칸 — 왼쪽 단어 / 오른쪽 문법으로 반반.
        //   두 곡선이 규칙은 같고 대상만 다르므로, 한 틀로 그리고 이름만 바꿔 끼운다.
        function renderReviewCurveCard() {
            const box = document.getElementById('review-curve-body');
            if (!box) return;
            const num = (n, cls) => `<span class="text-lg font-black ${cls}">${n}</span><span class="text-[10px] font-bold text-slate-400 ml-0.5">개</span>`;
            // [냐냐 요청] 회색 설명 줄은 뺐다. 칸 이름만으로 읽히고, 줄 수가 달라서
            //   단어·문법·관용구 세 칸의 높이가 어긋나는 원인이기도 했다.
            //   [냐냐 요청] 숫자 칸도 눌러서 뭐가 들었는지 본다 (빈 칸은 안 눌린다)
            const cell = (label, n, cls, kind, bucket) => n
                ? `<button type="button" onclick="openCurveBucketModal('${kind}', '${bucket}')" title="여기 든 것 보기"
                        class="bg-slate-50 hover:bg-slate-100 rounded-2xl px-3 py-2.5 text-left transition-colors">
                    <p class="text-[10px] font-bold text-slate-500">${label}</p>
                    <p class="mt-0.5">${num(n, cls)}</p>
                </button>`
                : `<div class="bg-slate-50 rounded-2xl px-3 py-2.5 opacity-60">
                    <p class="text-[10px] font-bold text-slate-500">${label}</p>
                    <p class="mt-0.5">${num(n, cls)}</p>
                </div>`;

            const half = (title, icon, s, unit, barColor, howto, kind) => {
                // [냐냐 요청] '한 번도 안 틀림' 을 둘로 가른다 (2026-09-10). 칸은 그대로 넷이다 —
                //   넷째 칸의 뜻을 '만나서 다 맞힘' 으로 좁히고, '아직 안 만난 것' 은 표 밑에 회색 한 줄로 둔다.
                //   아직 안 만난 것은 곡선에 들어온 적이 없으니 곡선 표의 식구가 아니라는 뜻도 된다.
                //   숫자는 팝업과 같은 곳(getCurveBucketItems)에서 뽑아 서로 어긋나지 않게 한다.
                const neverRows = (typeof getCurveBucketItems === 'function') ? getCurveBucketItems(kind, 'never') : [];
                const neverMet = neverRows.filter(r => r.met).length;
                const neverNew = neverRows.length - neverMet;
                // 단계 막대 — 곡선 안에서 가장 많은 칸을 기준으로 길이를 잡는다
                //   [냐냐 요청] 누르면 그 칸에 뭐가 들었는지 본다 (빈 칸은 안 눌린다)
                const maxStage = Math.max(1, ...s.byStage);
                const bars = REVIEW_INTERVALS.map((days, i) => {
                    const n = s.byStage[i];
                    const pct = Math.round((n / maxStage) * 100);
                    const inner = `
                            <span class="w-12 shrink-0 text-[10px] font-black text-amber-700 bg-amber-100 rounded-full px-2 py-0.5 text-center">${days}일차</span>
                            <div class="flex-1 h-4 bg-slate-100 rounded-full overflow-hidden">
                                <div class="h-full ${barColor} rounded-full transition-all" style="width: ${n ? Math.max(pct, 4) : 0}%"></div>
                            </div>
                            <span class="w-10 shrink-0 text-right text-[11px] font-black text-slate-600">${n}개</span>`;
                    return n
                        ? `<button type="button" onclick="openCurveStageModal('${kind}', ${i})" title="이 칸에 든 ${unit} 보기"
                                class="w-full flex items-center gap-2 rounded-lg -mx-1 px-1 py-0.5 hover:bg-slate-50 transition-colors text-left">${inner}</button>`
                        : `<div class="flex items-center gap-2 -mx-1 px-1 py-0.5 opacity-60">${inner}</div>`;
                }).join('');
                return `
                <div class="space-y-3 h-full flex flex-col">
                    <div class="flex items-baseline gap-2">
                        <p class="text-xs font-black text-slate-700">${icon} ${title}</p>
                        <p class="text-[10px] text-slate-400 font-semibold">${howto}</p>
                    </div>
                    <div class="grid grid-cols-2 gap-2">
                        ${cell(s.overdue ? `오늘 복습할 것 (밀린 것 ${s.overdue})` : '오늘 복습할 것', s.due, s.due ? 'text-rose-500' : 'text-emerald-600', kind, 'due')}
                        ${cell(`곡선 안 ${unit}`, s.inCurve, 'text-amber-600', kind, 'inCurve')}
                        ${cell('곡선 졸업', s.graduated, 'text-emerald-600', kind, 'graduated')}
                        ${cell('만나서 다 맞힘', neverMet, 'text-slate-500', kind, 'never')}
                    </div>
                    ${neverNew
                        ? `<button type="button" onclick="openCurveBucketModal('${kind}', 'never')" title="여기 든 것 보기"
                            class="-mt-1 w-full text-left text-[10px] font-bold text-slate-400 hover:text-slate-600 transition-colors">
                            ⬜ 아직 안 만난 ${unit} <span class="font-black">${neverNew}</span>개
                        </button>`
                        : `<p class="-mt-1 text-[10px] font-bold text-slate-300">⬜ 아직 안 만난 ${unit} 0개</p>`}
                    <div class="space-y-1.5 mt-auto">
                        ${bars}
                    </div>
                </div>`;
            };

            const wordStats = getReviewCurveStats();
            const grammarStats = (typeof getGrammarCurveStats === 'function') ? getGrammarCurveStats() : null;
            // [냐냐 요청] 관용구도 제 곡선을 가지므로 현황에 같이 보여준다 (셋으로 나눈다)
            const idiomStats = (typeof getIdiomCurveStats === 'function') ? getIdiomCurveStats() : null;
            const col = (inner) => `<div class="md:pl-6 pt-5 md:pt-0 border-t md:border-t-0 border-slate-100">${inner}</div>`;
            box.innerHTML = `
                <div class="grid grid-cols-1 md:grid-cols-3 gap-5 md:gap-6 md:divide-x md:divide-slate-100 items-stretch">
                    <div>${half('단어', '📖', wordStats, '단어', 'bg-amber-400', '쓰기 복습으로', 'word')}</div>
                    ${idiomStats ? col(half('관용구', '📘', idiomStats, '표현', 'bg-violet-400', '쓰기 복습으로', 'idiom')) : ''}
                    ${grammarStats ? col(half('문법', '📋', grammarStats, '문법', 'bg-[#5896cb]', 'AI 문장 번역으로', 'grammar')) : ''}
                </div>`;
        }

        // ============================================================
        // ============================================================
        // [냐냐 요청] 관용구 망각곡선 — 단어·문법과 같은 주기(1·3·7·14·30일)
        //   복습 방법은 쓰기 복습의 관용구 문제. 틀리면 진입/한 칸 뒤로, 맞히면 한 칸 앞으로.
        // ============================================================
        // [냐냐 지적] 곡선 키가 '표현 글자' 였다. 표현을 한 글자만 고쳐도 그 기록이 고아가 돼
        //   조용히 사라진다 (단어·문법은 id 라서 이름을 바꿔도 멀쩡하다).
        //   그래서 관용구마다 고유 id(iid)를 붙이고 키를 `단어id::iid` 로 쓴다.
        //   못 찾으면 예전처럼 글자를 쓴다 — 옛 기록도 계속 읽힌다.
        function newIdiomId() {
            return 'i' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
        }
        // 그 단어의 관용구들에 id 를 채운다 (없는 것만). 새로 추가한 표현도 여기서 붙는다.
        function ensureIdiomIds(w) {
            if (!w || !Array.isArray(w.idioms)) return false;
            let changed = false;
            w.idioms.forEach(it => {
                if (it && String(it.idiom || '').trim() && !it.iid) { it.iid = newIdiomId(); changed = true; }
            });
            //   [v3] 10/23 견주기 — 새 관용구 번호를 처음 볼 때 붙이는데 새 저장소엔 안 실렸다. 기기마다 다른 번호가 생기면
            //   관용구 점수(번호로 적는다)가 따로 논다. 붙였으면 그 단어를 바로 싣는다.
            if (changed) s3('word', w);
            return changed;
        }
        // ============================================================
        // [냐냐 지적] 사이트 버벅임 (2026-10-26) — 관용구 하나의 등급을 볼 때마다 단어장 1,600개를 처음부터 두 번씩 훑었다.
        //   관용구 1,300개 등급을 세는 곳(일지 총계·달력 상세·머리 줄 숫자)마다 70ms 씩 걸렸다.
        //   id → 자리 표를 두고, 그 자리에 정말 그 단어가 있는지 확인해서 쓴다 (단어를 갈아끼우거나 지우면 저절로 다시 만든다).
        // ============================================================
        let _wordIdx = null, _wordIdxRef = null, _wordIdxLen = -1, _wordIdxMiss = new Set();
        function _rebuildWordIdx() {
            _wordIdx = new Map();
            _wordIdxMiss = new Set();
            (vocabulary || []).forEach((v, i) => { if (v && v.id != null) _wordIdx.set(String(v.id), i); });
            _wordIdxRef = vocabulary; _wordIdxLen = (vocabulary || []).length;
        }
        function wordById(id) {
            if (typeof vocabulary === 'undefined' || !vocabulary || id == null) return null;
            const k = String(id);
            if (!_wordIdx || _wordIdxRef !== vocabulary || _wordIdxLen !== vocabulary.length) _rebuildWordIdx();
            let i = _wordIdx.get(k);
            if (i === undefined && _wordIdxMiss.has(k)) return null;   // 방금 다시 만들어 봐도 없던 id (지워진 단어) — 또 훑지 않는다
            if (i === undefined || !vocabulary[i] || String(vocabulary[i].id) !== k) {
                _rebuildWordIdx();
                i = _wordIdx.get(k);
                if (i === undefined) _wordIdxMiss.add(k);
            }
            return (i !== undefined && vocabulary[i] && String(vocabulary[i].id) === k) ? vocabulary[i] : null;
        }
        // 표현 글자로 불러도, id 로 불러도 같은 키가 나오게 한다
        function idiomIdOf(wordId, idiomTextOrId) {
            const key = String(idiomTextOrId || '').trim();
            const w = wordById(wordId);
            if (!w) return key;
            ensureIdiomIds(w);
            const list = (typeof wordIdiomList === 'function') ? wordIdiomList(w) : [];
            const hit = list.find(x => x.iid === key) || list.find(x => String(x.idiom || '').trim() === key);
            return (hit && hit.iid) ? hit.iid : key;
        }
        // 키의 뒷조각(iid 또는 옛 글자)으로 그 표현을 찾는다
        function findIdiomByKeyPart(w, part) {
            const list = (w && typeof wordIdiomList === 'function') ? wordIdiomList(w) : [];
            return list.find(x => x.iid === part) || list.find(x => String(x.idiom || '').trim() === part) || null;
        }
        function idiomKey(wordId, idiomTextOrId) { return `${wordId}::${idiomIdOf(wordId, idiomTextOrId)}`; }

        // 불러온 직후 한 번 — 모든 표현에 id 를 붙이고, 글자로 저장돼 있던 곡선 기록을 id 키로 옮긴다.
        function migrateIdiomIds() {
            if (typeof vocabulary === 'undefined' || !Array.isArray(vocabulary)) return;
            let changed = false;
            vocabulary.forEach(w => { if (ensureIdiomIds(w)) changed = true; });
            if (typeof idiomReview === 'undefined' || !idiomReview) return changed;
            Object.keys(idiomReview).forEach(key => {
                const sep = key.indexOf('::');
                if (sep < 0) return;
                const wid = key.slice(0, sep), part = key.slice(sep + 2);
                const w = vocabulary.find(v => String(v.id) === wid);
                if (!w) return;
                const hit = findIdiomByKeyPart(w, part);
                if (!hit || !hit.iid || hit.iid === part) return;   // 이미 id 키거나 짝을 못 찾음
                const next = `${wid}::${hit.iid}`;
                if (!idiomReview[next]) idiomReview[next] = idiomReview[key];
                delete idiomReview[key];
                s3('mapItem', 'idiomReview', next); s3('mapItem', 'idiomReview', key);
                changed = true;
            });
            return changed;
        }

        function getIdiomReviewRec(key) {
            if (!idiomReview[key]) idiomReview[key] = { stage: 0, lastWrongDate: null, lastReviewDate: null };
            return idiomReview[key];
        }

        // 진입(곡선 밖이었으면) 또는 한 칸 뒤로
        //   [냐냐 요청] fromReview = 오늘의 복습(쓰기)에서 틀린 것 (2026-09-14).
        //     단어는 markWordReviewedToday 가 '오늘 몫 끝' 을 적어주는데 관용구엔 그 자리가 없었다.
        //     그게 없으면 오늘 줄에 남긴 표현이 복습에서 틀려도 계속 줄에 남아 하루 종일 돈다.
        function idiomReviewDemote(wordId, idiomText, fromReview) {
            const key = idiomKey(wordId, idiomText);
            s3('idiom', key);
            const rec = getIdiomReviewRec(key);
            const today = getLocalDateString();
            delete rec.handCurveUndo;   // 진짜로 틀렸다 — 손으로 넣은 곡선을 되돌릴 일이 없다
            //   오늘 차례였는데 복습 밖에서 틀렸으면 오늘 줄에 남긴다 (날짜를 덮어쓰기 전에 잰다)
            if (!fromReview && rec.lastWrongDate
                && curveIsDue(rec.lastReviewDate, rec.lastWrongDate, rec.stage || 0, rec.keepDueDate)) {
                rec.keepDueDate = today;
            }
            if (!rec.lastWrongDate) rec.curveEnteredDate = today;   // 곡선 밖 → 안, 그 한 번만
            if (rec.lastDemoteDate === today) {         // 하루에 한 번만 (단어·문법과 같은 규칙)
                if (fromReview) rec.lastReviewDate = today;   // 칸은 안 밀어도 오늘 몫은 끝났다
                return;
            }
            rec.lastDemoteDate = today;
            if (rec.lastWrongDate && (rec.stage || 0) === REVIEW_INTERVALS.length - 1) showGraduationFail(idiomText);
            const cur = Math.min(rec.stage || 0, REVIEW_INTERVALS.length - 1);
            rec.stage = rec.lastWrongDate ? Math.max(0, cur - 1) : 0;
            rec.lastWrongDate = today;
            rec.lastReviewDate = fromReview ? today : null;
        }

        // 한 칸 앞으로 (곡선 안에 있을 때만)
        function idiomReviewAdvance(wordId, idiomText) {
            const key = idiomKey(wordId, idiomText);
            s3('idiom', key);
            const rec = idiomReview[key];
            if (!rec || !rec.lastWrongDate) return;     // 곡선 밖이면 할 일 없음
            const before = rec.stage || 0;
            rec.stage = before + 1;
            rec.lastReviewDate = getLocalDateString();
            if (holdWeakAtLastStage(rec, 'stage', getIdiomGrade(wordId, idiomText), idiomText)) return;   // 약점이면 30일 칸에 머문다
            if (before < REVIEW_INTERVALS.length && rec.stage >= REVIEW_INTERVALS.length && typeof showToast === 'function') {
                showToast(`"${idiomText}" 망각곡선 졸업! 🎓`, "success");
                noteGraduation('i:' + key);
            }
        }

        // ============================================================
        // [냐냐 요청] 관용구도 '아직 안 만난 것' 을 가른다 (2026-09-03).
        //   ⚠️ 단어와 달리 관용구엔 맞힌 기록이 안 남는다 — 점수는 단어에 붙고, 곡선은 틀려야 생긴다.
        //   그래서 '만난 날' 을 곡선 기록에 같이 남긴다. 안 그러면 맞힌 표현이 영영 '안 만난 것' 으로 남는다.
        // ============================================================
        function markIdiomSeen(wordId, idiomText) {
            if (!wordId || !idiomText || typeof idiomKey !== 'function') return;
            const rec = getIdiomReviewRec(idiomKey(wordId, idiomText));
            s3('idiom', idiomKey(wordId, idiomText));
            if (rec) rec.lastSeenDate = getLocalDateString();
        }
        function isUntouchedIdiom(wordId, idiomText) {
            const key = (typeof idiomKey === 'function') ? idiomKey(wordId, idiomText) : null;
            const rec = key ? (idiomReview || {})[key] : null;
            if (rec && (rec.lastWrongDate || rec.lastSeenDate || (rec.stage || 0))) return false;
            //   [냐냐 지적] 점수 흔적도 '만난 것' 이다 (2026-09-21) — 단어와 같은 잣대.
            //   등급 버튼으로 매긴 점수는 곡선 기록(idiomReview)이 아니라 점수 기록(idiomScores)에 남는다.
            const sc = key ? (idiomScores || {})[key] : null;
            if (sc && ((sc.score || 0) !== 0 || (sc.correctTotal || 0) || (sc.wrongTotal || 0) || sc.subjectivePassed)) return false;
            return true;
        }

        //   문법 노트도 같은 잣대로 — 점수·번역에서 써봄·마스터 표시 중 하나라도 있으면 만난 것이다
        function isUntouchedGrammar(id) {
            const rec = (grammarReview || {})[id] || {};
            if (rec.lastWrongDate || rec.lastReviewDate || (rec.stage || 0)) return false;
            if (((typeof getGrammarScore === 'function') ? getGrammarScore(id) : 0) !== 0) return false;
            if ((grammarTransUsed || {})[id] || (masteredGrammar || {})[id]) return false;
            return true;
        }

        // 곡선 현황용 통계 (문법 쪽과 같은 모양). '전체'는 단어장에 적힌 관용구 총 개수다.
        function getIdiomCurveStats() {
            const today = getLocalDateString();
            const stats = {
                total: 0, due: 0, overdue: 0, waiting: 0, inCurve: 0,
                graduated: 0, never: 0, byStage: REVIEW_INTERVALS.map(() => 0)
            };
            (vocabulary || []).forEach(w => {
                const list = (typeof wordIdiomList === 'function') ? wordIdiomList(w) : [];
                list.forEach(it => {
                    stats.total++;
                    const rec = idiomReview[idiomKey(w.id, it.idiom)];
                    if (!rec || !rec.lastWrongDate) { stats.never++; return; }
                    const stage = rec.stage || 0;
                    if (stage >= REVIEW_INTERVALS.length) { stats.graduated++; return; }
                    stats.inCurve++;
                    stats.byStage[stage]++;
                    if (rec.lastReviewDate === today) { stats.waiting++; return; }
                    const gap = daysSince(rec.lastReviewDate || rec.lastWrongDate);
                    const kept = (rec.keepDueDate === today);   // 밖에서 틀렸어도 남겨둔 오늘 몫
                    if (kept || gap >= REVIEW_INTERVALS[stage]) {
                        stats.due++;
                        if (!kept && gap > REVIEW_INTERVALS[stage]) stats.overdue++;
                    } else {
                        stats.waiting++;
                    }
                });
            });
            return stats;
        }

        // 오늘 복습할 관용구 — [{ word, idiom, key, stage }]
        function getIdiomDueList() {
            const out = [];
            Object.keys(idiomReview || {}).forEach(key => {
                const rec = idiomReview[key];
                if (!rec || !rec.lastWrongDate) return;
                const stage = rec.stage || 0;
                if (!curveIsDue(rec.lastReviewDate, rec.lastWrongDate, stage, rec.keepDueDate)) return;
                const sep = key.indexOf('::');
                if (sep < 0) return;
                const wid = key.slice(0, sep), part = key.slice(sep + 2);
                const w = vocabulary.find(v => String(v.id) === wid);
                if (!w) return;                                          // 단어가 지워졌으면 뺀다
                // 그 표현이 아직 단어에 남아 있는지 (삭제됐을 수 있다 — 글자만 고친 건 id 로 따라온다)
                const found = findIdiomByKeyPart(w, part);
                if (!found) return;
                out.push({ word: w, idiom: found, key, stage });
            });
            // 오래 밀린 것부터
            return out.sort((a, b) => daysSince(idiomReview[b.key].lastReviewDate || idiomReview[b.key].lastWrongDate)
                                    - daysSince(idiomReview[a.key].lastReviewDate || idiomReview[a.key].lastWrongDate));
        }

        // [냐냐 요청] 문법 망각곡선 — 단어와 같은 주기(1·3·7·14·30일)를 쓴다.
        //   복습 방법은 빈칸이 아니라 'AI가 만든 문장을 내가 번역하기' 다.
        // [냐냐 기준 2026-09-07] 단어와 똑같이 간다.
        //   후퇴 — **어디서 틀리든** 한 칸 뒤로. 첨삭 네 모드, 빈칸 70% 미만.
        //     곡선 밖이었으면 0단계로 들여놓는다 (예전 grammarReviewEnter 가 하던 일).
        //     하루에 한 칸까지만 — 같은 오답 하나에 여러 번 불려도 두 칸 안 떨어진다.
        //   전진 — **복습 배너로 시작한 그 미션에서만.** 한 번 잘 썼다고 곡선이 나가면
        //     아무 데서나 칸이 움직여서 너무 빨리 졸업한다. 단어도 '오늘의 복습' 을 해냈을 때만 나간다.
        //   그 밖에서 제대로 쓴 것은 점수(+2)로만 쳐준다 — 단어의 wordsOk 와 같은 대접이다.
        // ============================================================
        function getGrammarReviewRec(id) {
            if (!grammarReview[id]) grammarReview[id] = { stage: 0, lastWrongDate: null, lastReviewDate: null };
            return grammarReview[id];
        }

        // 한 칸 뒤로 (어디서 틀리든). 곡선 밖이었으면 0단계로 들여놓는다
        //   [냐냐 요청] 단어·관용구와 잣대를 맞춘다 (2026-09-21).
        //     밖에서 틀리면 → 오늘 줄에 그대로 남긴다 (keepDueDate). 예전엔 날짜가 오늘로 덮여서
        //     틀린 문법이 오늘 줄에서 사라졌다 — 잘 써도 빠지고 틀려도 빠지니 줄이 너무 빨리 줄었다.
        //     복습 안에서 틀리면 → 오늘 몫은 푼 것이니 그대로 뺀다 (lastReviewDate 를 오늘로).
        //   fromReview = 문법 복습 줄에서 낸 문제인가 (관용구의 idiomReviewDemote 와 같은 인자)
        function grammarReviewDemote(id, fromReview) {
            if (!id) return;
            s3('grammar', id);
            const rec = getGrammarReviewRec(id);
            const today = getLocalDateString();
            delete rec.handCurveUndo;   // 진짜로 틀렸다 — 손으로 넣은 곡선을 되돌릴 일이 없다
            //   오늘 차례였는데 복습 밖에서 틀렸으면 오늘 줄에 남긴다 (날짜를 덮어쓰기 전에 잰다)
            if (!fromReview && rec.lastWrongDate
                && curveIsDue(rec.lastReviewDate, rec.lastWrongDate, rec.stage || 0, rec.keepDueDate)) {
                rec.keepDueDate = today;
            }
            if (!rec.lastWrongDate) rec.curveEnteredDate = today;   // 곡선 밖 → 안, 그 한 번만
            if (rec.lastDemoteDate === today) {         // 하루에 한 번만 (단어와 같은 규칙)
                if (fromReview) rec.lastReviewDate = today;   // 칸은 안 밀어도 오늘 몫은 끝났다
                return;
            }
            rec.lastDemoteDate = today;
            if (rec.lastWrongDate && (rec.stage || 0) === REVIEW_INTERVALS.length - 1) {
                const tt = (typeof getAllGrammarTables === 'function' ? getAllGrammarTables() : []).find(x => x.id === id);
                showGraduationFail((tt && tt.title) || '이 문법');
            }
            const cur = Math.min(rec.stage || 0, REVIEW_INTERVALS.length - 1);
            rec.stage = rec.lastWrongDate ? Math.max(0, cur - 1) : 0;   // 처음 들어오면 0단계부터
            rec.lastWrongDate = today;
            rec.lastReviewDate = fromReview ? today : null;
        }

        // 한 칸 앞으로 (곡선 안에 있을 때만)
        function grammarReviewAdvance(id) {
            if (!id) return;
            s3('grammar', id);
            const rec = grammarReview[id];
            if (!rec || !rec.lastWrongDate) return;     // 곡선 밖이면 할 일 없음
            const before = rec.stage || 0;
            rec.stage = before + 1;
            rec.lastReviewDate = getLocalDateString();
            const tt = (typeof getAllGrammarTables === 'function' ? getAllGrammarTables() : []).find(x => x.id === id);
            if (typeof getGrammarGrade === 'function'
                && holdWeakAtLastStage(rec, 'stage', getGrammarGrade(id), (tt && tt.title) || '이 문법')) return;   // 약점이면 30일 칸에 머문다
            if (before < REVIEW_INTERVALS.length && rec.stage >= REVIEW_INTERVALS.length
                && typeof showToast === 'function') {
                const t = tt;
                showToast(`"${(t && t.title) || '이 문법'}" 망각곡선 졸업! 🎓`, "success");
                noteGraduation('g:' + id);
            }
        }

        //   [냐냐 요청] 그 문법 하나가 오늘 차례인가 (2026-09-15).
        //   첨삭 어디서든 '오늘 줄에 있는 문법을 제대로 썼나' 를 물어보는 데 쓴다.
        //   getGrammarDueList 와 같은 잣대를 써야 해서 curveIsDue 하나로 묶는다.
        function isGrammarDueToday(id) {
            const rec = (typeof grammarReview !== 'undefined') ? grammarReview[id] : null;
            if (!rec || !rec.lastWrongDate) return false;      // 곡선 밖이면 복습할 것도 없다
            return curveIsDue(rec.lastReviewDate, rec.lastWrongDate, rec.stage || 0, rec.keepDueDate);
        }

        // 오늘 복습할 문법 노트 (약한 것부터)
        function getGrammarDueList() {
            const tables = (typeof getAllGrammarTables === 'function') ? getAllGrammarTables() : [];
            //   [냐냐 요청] 잣대는 curveIsDue 하나로 (2026-09-21) — 여기서 날짜를 따로 세던 탓에
            //   '밖에서 틀려서 오늘 줄에 남긴 것'(keepDueDate)이 이 목록에만 안 나왔다.
            return tables.filter(t => {
                const rec = grammarReview[t.id];
                if (!rec || !rec.lastWrongDate) return false;
                return curveIsDue(rec.lastReviewDate, rec.lastWrongDate, rec.stage || 0, rec.keepDueDate);
            }).sort((a, b) => getGrammarScore(a.id) - getGrammarScore(b.id));
        }

        // 오늘 복습할 문법 중 가장 약한 것으로 번역 미션 시작
        function startGrammarReview() {
            const due = getGrammarDueList();
            if (!due.length) { showToast("오늘 복습할 문법이 없어요! 🎉", "info"); return; }
            // [냐냐 요청] 오늘 복습할 문법을 전부 이어서 한다 (예전엔 가장 약한 하나만 하고 끝)
            if (typeof startGrammarReviewQueue === 'function') startGrammarReviewQueue(due.map(t => t.id));
            else if (typeof startTranslationWithGrammar === 'function') startTranslationWithGrammar(due[0].id, true);
        }

        // 헤더 '복습 · 관용구' 버튼 갱신
        //   [냐냐 요청] 단어와 한 묶음이 되면서 그 버튼은 헤더에서 뺐다 (단어 버튼이 둘 다 센다).
        //   버튼이 없으면 아래에서 그냥 빠져나간다 — 옛 화면이 캐시에 남아 있을 때를 위해 함수는 둔다.
        function renderIdiomReviewBtn() {
            const btn = document.getElementById('idiom-review-btn');
            const badge = document.getElementById('idiom-review-count-badge');
            if (!btn || !badge) return;
            const n = (typeof getIdiomDueList === 'function') ? getIdiomDueList().length : 0;
            const label = btn.querySelector('span');
            if (n === 0) {
                badge.innerText = '완료 ✓';
                btn.disabled = true;
                btn.classList.remove('bg-white/70', 'hover:bg-white', 'border-amber-200', 'cursor-pointer', 'active:scale-95');
                btn.classList.add('bg-slate-100', 'border-slate-200', 'cursor-not-allowed', 'opacity-70');
                badge.classList.remove('text-amber-700'); badge.classList.add('text-slate-400');
                if (label) { label.classList.remove('text-amber-600'); label.classList.add('text-slate-400'); }
            } else {
                badge.innerText = n + '개';
                btn.disabled = false;
                btn.classList.add('bg-white/70', 'hover:bg-white', 'border-amber-200', 'cursor-pointer', 'active:scale-95');
                btn.classList.remove('bg-slate-100', 'border-slate-200', 'cursor-not-allowed', 'opacity-70');
                badge.classList.add('text-amber-700'); badge.classList.remove('text-slate-400');
                if (label) { label.classList.add('text-amber-600'); label.classList.remove('text-slate-400'); }
            }
        }

        // 헤더 '복습 · 문법' 버튼 갱신 (단어 쪽은 renderTodayReview 가 한다)
        function renderGrammarReviewBtn() {
            const btn = document.getElementById('grammar-review-btn');
            const badge = document.getElementById('grammar-review-count-badge');
            if (!btn || !badge) return;
            const n = (typeof getGrammarDueList === 'function') ? getGrammarDueList().length : 0;
            const label = btn.querySelector('span');
            if (n === 0) {
                badge.innerText = '완료 ✓';
                btn.disabled = true;
                btn.classList.remove('bg-white/70', 'hover:bg-white', 'border-amber-200', 'cursor-pointer', 'active:scale-95');
                btn.classList.add('bg-slate-100', 'border-slate-200', 'cursor-not-allowed', 'opacity-70');
                badge.classList.remove('text-amber-700'); badge.classList.add('text-slate-400');
                if (label) { label.classList.remove('text-amber-600'); label.classList.add('text-slate-400'); }
            } else {
                badge.innerText = n + '개';
                btn.disabled = false;
                btn.classList.add('bg-white/70', 'hover:bg-white', 'border-amber-200', 'cursor-pointer', 'active:scale-95');
                btn.classList.remove('bg-slate-100', 'border-slate-200', 'cursor-not-allowed', 'opacity-70');
                badge.classList.add('text-amber-700'); badge.classList.remove('text-slate-400');
                if (label) { label.classList.add('text-amber-600'); label.classList.remove('text-slate-400'); }
            }
            mirrorMobileReviewBtns();
        }

        // [냐냐 요청] 문법 곡선 현황 — 학습기록 카드의 오른쪽 반을 채운다.
        //   단어(getReviewCurveStats)와 같은 모양으로 돌려준다.
        function getGrammarCurveStats() {
            const today = getLocalDateString();
            const tables = (typeof getAllGrammarTables === 'function') ? getAllGrammarTables() : [];
            const stats = {
                total: tables.length, due: 0, overdue: 0, waiting: 0, inCurve: 0,
                graduated: 0, never: 0, byStage: REVIEW_INTERVALS.map(() => 0)
            };
            tables.forEach(t => {
                const rec = grammarReview[t.id];
                if (!rec || !rec.lastWrongDate) { stats.never++; return; }
                const stage = rec.stage || 0;
                if (stage >= REVIEW_INTERVALS.length) { stats.graduated++; return; }
                stats.inCurve++;
                stats.byStage[stage]++;
                if (rec.lastReviewDate === today) { stats.waiting++; return; }
                const gap = daysSince(rec.lastReviewDate || rec.lastWrongDate);
                const kept = (rec.keepDueDate === today);   // 밖에서 틀렸어도 남겨둔 오늘 몫 (관용구와 같게)
                if (kept || gap >= REVIEW_INTERVALS[stage]) {
                    stats.due++;
                    if (!kept && gap > REVIEW_INTERVALS[stage]) stats.overdue++;
                } else {
                    stats.waiting++;
                }
            });
            return stats;
        }

        // [냐냐 요청] 달력에서 어떤 날을 누르면 그날 복습 예정 단어를 보여주기 위한 계산.
        //   오늘 칸은 getReviewDueWords() 를 그대로 쓴다 — 헤더 배너와 숫자가 어긋나면 안 되니까
        //   (오늘은 '밀린 것'까지 전부 포함된다).
        //   앞날은 '오늘 걸 제때 다 한다면' 기준의 예정이다. 밀리면 그만큼 다음 날로 넘어가 쌓인다.
        //   지난 날은 예정이라는 개념이 없으므로 null.
        function addDaysToDateString(ds, n) {
            const p = String(ds).split('-').map(Number);
            const d = new Date(p[0], p[1] - 1, p[2]);
            d.setDate(d.getDate() + n);
            return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        }
        function getReviewScheduledOn(ds) {
            const today = getLocalDateString();
            if (!ds || ds < today) return null;
            if (ds === today) return getReviewDueWords();
            return vocabulary.filter(w => {
                // 오늘 목록(getReviewDueWords)과 같은 기준 — 마스터라고 빼지 않는다
                if (!w.lastWrongDate) return false;
                const stage = w.reviewStage || 0;
                if (stage >= REVIEW_INTERVALS.length) return false;
                const base = w.lastReviewDate || w.lastWrongDate;
                return addDaysToDateString(base, REVIEW_INTERVALS[stage]) === ds;
            }).sort((a, b) => getScore(a) - getScore(b));
        }

        // [냐냐 요청] 달력 예정에 문법·관용구도 넣는다. 곡선이 셋인데 단어만 보이면
        //   '오늘 할 일'이 실제보다 적어 보인다. 계산 규칙은 단어와 같다.
        function getGrammarScheduledOn(ds) {
            const today = getLocalDateString();
            if (!ds || ds < today) return null;
            if (ds === today) return (typeof getGrammarDueList === 'function') ? getGrammarDueList() : [];
            const tables = (typeof getAllGrammarTables === 'function') ? getAllGrammarTables() : [];
            return tables.filter(t => {
                const rec = grammarReview[t.id];
                if (!rec || !rec.lastWrongDate) return false;
                const stage = rec.stage || 0;
                if (stage >= REVIEW_INTERVALS.length) return false;
                const base = rec.lastReviewDate || rec.lastWrongDate;
                return addDaysToDateString(base, REVIEW_INTERVALS[stage]) === ds;
            });
        }

        function getIdiomScheduledOn(ds) {
            const today = getLocalDateString();
            if (!ds || ds < today) return null;
            if (ds === today) return (typeof getIdiomDueList === 'function') ? getIdiomDueList() : [];
            const out = [];
            Object.keys(idiomReview || {}).forEach(key => {
                const rec = idiomReview[key];
                if (!rec || !rec.lastWrongDate) return;
                const stage = rec.stage || 0;
                if (stage >= REVIEW_INTERVALS.length) return;
                const base = rec.lastReviewDate || rec.lastWrongDate;
                if (addDaysToDateString(base, REVIEW_INTERVALS[stage]) !== ds) return;
                const sep = key.indexOf('::');
                if (sep < 0) return;
                const w = vocabulary.find(v => String(v.id) === key.slice(0, sep));
                if (!w) return;
                const found = findIdiomByKeyPart(w, key.slice(sep + 2));
                if (found) out.push({ word: w, idiom: found, key, stage });
            });
            return out;
        }

        // 그날 할 복습을 셋 합쳐서 — { word, grammar, idiom, total }
        function getAllScheduledOn(ds) {
            const word = getReviewScheduledOn(ds);
            if (word === null) return null;                    // 지난 날
            const grammar = getGrammarScheduledOn(ds) || [];
            const idiom = getIdiomScheduledOn(ds) || [];
            return { word, grammar, idiom, total: word.length + grammar.length + idiom.length };
        }

        // ============================================================
        // [냐냐 요청] 그 날 틀린 것 — 단어·관용구·문법 (2026-09-04).
        //   달력에서 오늘을 누르면 '복습 예정' 아래에 '오늘 틀린 것' 이 같이 뜬다.
        //   ⚠️ 오늘만 정확하다. 셋 다 'lastWrongDate'(마지막으로 틀린 날) 하나만 들고 있어서,
        //      지난 날을 물으면 '그 날 틀리고 그 뒤로 다시 안 틀린 것' 만 나온다. 그래서 오늘만 연다.
        //   문법은 lastWrongDate 하나로는 놓치는 게 있다 — 하루에 한 번만 물리니까,
        //   오늘 이미 물린 뒤에 또 틀린 건 날짜가 안 바뀐다.
        //   그래서 오늘 첨삭 기록(aiNotes)에서 틀리게 짚인 노트를 합쳐서 본다.
        // ============================================================
        function getAllWrongOn(ds) {
            if (!ds) return null;
            const words = (vocabulary || []).filter(w => w && w.lastWrongDate === ds);

            const idioms = [];
            Object.keys(idiomReview || {}).forEach(key => {
                const rec = idiomReview[key];
                if (!rec || rec.lastWrongDate !== ds) return;
                const sep = key.indexOf('::');
                if (sep < 0) return;
                const w = (vocabulary || []).find(v => String(v.id) === key.slice(0, sep));
                if (!w) return;
                const found = (typeof findIdiomByKeyPart === 'function') ? findIdiomByKeyPart(w, key.slice(sep + 2)) : null;
                if (found) idioms.push({ word: w, idiom: found, key, stage: rec.stage || 0 });
            });

            const tables = (typeof getAllGrammarTables === 'function') ? getAllGrammarTables() : [];
            const badIds = new Set();
            tables.forEach(t => {
                const rec = (typeof grammarReview !== 'undefined') ? grammarReview[t.id] : null;
                if (rec && rec.lastWrongDate === ds) badIds.add(t.id);
            });
            (typeof aiNotes !== 'undefined' ? (aiNotes || []) : []).forEach(n => {
                if (!n || !n.t) return;
                const d = new Date(n.t);
                if (isNaN(d) || getLocalDateString(d) !== ds) return;
                (n.gram || []).forEach(g => { if (g && g.id && !g.ok) badIds.add(g.id); });
            });
            const grammar = tables.filter(t => badIds.has(t.id));

            return { word: words, idiom: idioms, grammar, total: words.length + idioms.length + grammar.length };
        }

        // [냐냐 요청] 오늘의 복습(배너)에서 한 단어를 끝냈을 때 호출.
        //   맞았으면 다음 단계로, 핵심을 틀렸으면 한 단계 뒤로.
        // [냐냐 요청] 약점·치명적이면 졸업 대신 마지막 칸(30일)에 머문다 (2026-10-06).
        //   졸업은 '오늘의 복습에서 맞힌 횟수' 만 보고 점수는 안 봤다 — 단어 빈칸은 핵심 칸만 맞으면 칸이 나가서
        //   −8 에서 시작한 단어가 약점인 채로 졸업할 수 있었다. 30일 뒤 다시 나오고, 그때도 약점이면 또 머문다.
        //   점수는 부르는 쪽이 칸을 밀기 **전에** 이미 반영해 둔다 (쓰기 복습·단어 빈칸 둘 다).
        function holdWeakAtLastStage(rec, stageKey, grade, label) {
            if (!rec || (rec[stageKey] || 0) < REVIEW_INTERVALS.length || !isWeakGrade(grade)) return false;
            rec[stageKey] = REVIEW_INTERVALS.length - 1;
            if (typeof showToast === 'function') showToast(`"${label}" 은(는) 아직 약점이라 졸업 대신 30일 칸에 머물러요 💪`, "info");
            return true;
        }
        function markWordReviewedToday(wordOrId, wasCorrect) {
            const w = (typeof wordOrId === 'string') ? vocabulary.find(v => v.id === wordOrId) : wordOrId;
            if (!w) return;
            s3('word', w);
            w.lastReviewDate = getLocalDateString();
            if (wasCorrect) {
                const before = w.reviewStage || 0;
                w.reviewStage = before + 1;
                if (holdWeakAtLastStage(w, 'reviewStage', getWordGrade(w), w.word)) return;
                // [냐냐 요청] 마지막 칸을 넘어서는 순간을 알려준다. 예전엔 복습 목록에서
                //   그냥 사라지기만 해서 졸업한 줄도 몰랐다. 넘는 그 한 번만 뜬다.
                if (before < REVIEW_INTERVALS.length && w.reviewStage >= REVIEW_INTERVALS.length
                    && typeof showToast === 'function') {
                    const lastGap = REVIEW_INTERVALS[REVIEW_INTERVALS.length - 1];
                    showToast(`"${w.word}" 망각곡선 졸업! 🎓 ${lastGap}일을 버텼어요`, "success");
                    noteGraduation('w:' + w.id);
                }
            }
            else demoteReviewStage(w); // [냐냐 요청] 처음으로 되돌리지 않고 한 단계만 뒤로
        }

        // [냐냐 PATCH] 오늘 틀린 단어만 단어장에 필터링해서 보여주기
        let todayWrongFilterActive = false;
        function showTodayWrongInList() {
            todayWrongFilterActive = true;
            currentPage = 1; // [냐냐 PATCH-페이지네이션] 오늘 틀린 단어 필터도 1페이지부터
            // 다른 필터는 초기화
            const filter = document.getElementById('mastery-filter-select');
            if (filter) filter.value = 'all';
            const sortSel = document.getElementById('sort-select');
            if (sortSel) sortSel.value = 'weak-score';
            // [냐냐 요청] 헤더에서 눌러도 동작하도록 단어장 탭으로 이동 (기존엔 빠져 있었음)
            if (typeof changeTab === 'function') changeTab('list');
            renderWordList();
            const grid = document.getElementById('vocabulary-grid');
            if (grid) setTimeout(() => grid.scrollIntoView({ behavior: 'smooth', block: 'start' }), 100);
            showToast("오늘 틀린 단어를 모아서 보여드려요! ✏️", "info");
        }

        // [냐냐 요청] 헤더 '오늘 틀린 단어' 버튼 갱신.
        //   퀴즈·게임·복습 어디서 틀렸든 오늘 날짜로 기록된 단어를 센다.
        //   ※ 현재 헤더 버튼은 내려간 상태 — 버튼이 없으면 아무것도 안 하므로 두면 됨.
        //     나중에 버튼(id: today-wrong-btn)을 다시 달면 바로 살아남.
        function renderTodayWrongBtn() {
            const btn = document.getElementById('today-wrong-btn');
            const badge = document.getElementById('today-wrong-count-badge');
            if (!btn || !badge) return;
            const n = (typeof getTodayReviewWords === 'function') ? getTodayReviewWords().length : 0;
            badge.innerText = n + '개';
            if (n === 0) {
                btn.disabled = true;
                btn.classList.remove('bg-rose-50', 'hover:bg-rose-100', 'border-rose-200', 'cursor-pointer', 'active:scale-95');
                btn.classList.add('bg-slate-50', 'border-slate-200', 'cursor-not-allowed', 'opacity-70');
                badge.classList.remove('text-rose-700'); badge.classList.add('text-slate-400');
                btn.querySelector('.tracking-widest')?.classList.remove('text-rose-500');
                btn.querySelector('.tracking-widest')?.classList.add('text-slate-400');
            } else {
                btn.disabled = false;
                btn.classList.add('bg-rose-50', 'hover:bg-rose-100', 'border-rose-200', 'cursor-pointer', 'active:scale-95');
                btn.classList.remove('bg-slate-50', 'border-slate-200', 'cursor-not-allowed', 'opacity-70');
                badge.classList.add('text-rose-700'); badge.classList.remove('text-slate-400');
                btn.querySelector('.tracking-widest')?.classList.add('text-rose-500');
                btn.querySelector('.tracking-widest')?.classList.remove('text-slate-400');
            }
        }

        function renderTodayReview() {
            renderTodayWrongBtn(); // 버튼이 헤더에 있을 때만 동작 (지금은 내려가 있어 그냥 통과)
            renderGrammarReviewBtn(); // [냐냐 요청] 헤더 복습의 문법 쪽도 같이 갱신
            renderIdiomReviewBtn();   // [냐냐 요청] 관용구 쪽도
            // [냐냐 요청] 헤더 '오늘의 복습' 배너 갱신: 복습할 단어 개수 표시.
            //   0개면 회색 비활성 + '복습 완료 ✓', 있으면 활성 + 'N개'
            // [냐냐 요청] 단어·관용구는 한 버튼, 안에 두 숫자를 따로 (2026-10-02) — '91 · 19'
            const nW = (typeof getReviewDueWords === 'function') ? getReviewDueWords().length : 0;
            const nI = (typeof getIdiomDueList === 'function') ? getIdiomDueList().length : 0;
            const words = { length: nW + nI };
            const btn = document.getElementById('today-review-btn');
            const badge = document.getElementById('today-review-count-badge');
            if (!btn || !badge) return;

            // [냐냐 요청] 문법 버튼은 회색이 되는데 단어 버튼만 안 됐다. 지우려던 클래스가
            //   실제 마크업과 달랐기 때문이다 — 버튼은 bg-white/70 인데 bg-amber-50 을 지우고 있었고,
            //   글자도 .tracking-widest 를 찾았는데 그 클래스는 버튼 바깥의 '복습' 글자에 있다.
            //   문법 쪽(renderGrammarReviewBtn)과 같은 클래스를 쓰도록 맞춘다.
            const label = btn.querySelector('span');
            if (words.length === 0) {
                // 완료 상태 (회색 비활성)
                badge.innerText = '완료 ✓';
                btn.disabled = true;
                btn.classList.remove('bg-white/70', 'hover:bg-white', 'border-amber-200', 'cursor-pointer', 'active:scale-95');
                btn.classList.add('bg-slate-100', 'border-slate-200', 'cursor-not-allowed', 'opacity-70');
                badge.classList.remove('text-amber-700'); badge.classList.add('text-slate-400');
                if (label) { label.classList.remove('text-amber-600'); label.classList.add('text-slate-400'); }
            } else {
                // 활성 상태 (호박색)
                badge.innerText = `${nW} · ${nI}`;
                btn.title = `오늘 복습 총 ${nW + nI}개 — 단어 ${nW} · 관용구 ${nI}`;
                btn.disabled = false;
                btn.classList.add('bg-white/70', 'hover:bg-white', 'border-amber-200', 'cursor-pointer', 'active:scale-95');
                btn.classList.remove('bg-slate-100', 'border-slate-200', 'cursor-not-allowed', 'opacity-70');
                badge.classList.add('text-amber-700'); badge.classList.remove('text-slate-400');
                if (label) { label.classList.add('text-amber-600'); label.classList.remove('text-slate-400'); }
            }
            mirrorMobileReviewBtns();
        }

        // [냐냐 요청] 폰 복습 줄 (2026-11-04) — 헤더 복습 버튼의 모양·숫자·잠김을 그대로 베낀다.
        //   안쪽 글자의 id 는 떼어서 같은 id 가 둘이 되지 않게 한다. 폰에선 손가락으로 누르니 조금 크게.
        function mirrorMobileReviewBtns() {
            [['today-review-btn', 'today-review-btn-m'], ['grammar-review-btn', 'grammar-review-btn-m']].forEach(([src, dst]) => {
                const a = document.getElementById(src), b = document.getElementById(dst);
                if (!a || !b) return;
                b.className = a.className.replace(/\bpx-2 py-0\.5\b/, 'px-3 py-1');
                b.disabled = a.disabled;
                b.title = a.title;
                b.innerHTML = a.innerHTML.replace(/\sid="[^"]*"/g, '');
            });
        }

        // ============================================================
        // [냐냐 PATCH-0배치] 점수 통합 — 약점점수/마스터점수 두 축을 하나(score)로
        //   score: -10 ~ +10 (0.1 단위)
        //     +8 이상    = 완벽 (찐초록)
        //     +5 ~ +7.9 = 마스터 (연초록)  ※ 주관식 정답 경험(subjectivePassed) 필요
        //     -4.4 ~ +4.4 = 일반 (회색)
        //     -5 ~ -7.9 = 약점 (노랑)
        //     -8 이하  = 치명적 약점 (빨강)
        // ============================================================
        const SCORE_MIN = -10;
        const SCORE_MAX = 10;
        const SCORE_MASTER = 5;    // [냐냐 요청] 마스터 기준선 (4.5 → 5 로 되돌림, 2026-09-15)
        const SCORE_PERFECT = 8;   // 완벽 기준선
        const SCORE_WEAK = -5;     // [냐냐 요청] 약점 기준선 (-4.5 → -5 로 되돌림, 2026-09-15)
        const SCORE_CRITICAL = -8; // 치명적 약점 기준선

        function clampScore(n) {
            const v = Math.max(SCORE_MIN, Math.min(SCORE_MAX, n));
            return Math.round(v * 10) / 10; // 소수 첫째자리까지
        }

        // 단어의 현재 점수 (없으면 0)
        function getScore(w) {
            return (w && typeof w.score === 'number') ? w.score : 0;
        }

        // 점수 → 등급
        function getWordGrade(w) {
            const s = getScore(w);
            if (s >= SCORE_PERFECT && w.subjectivePassed) return 'perfect';
            if (s >= SCORE_MASTER && w.subjectivePassed) return 'mastered';
            if (s <= SCORE_CRITICAL) return 'critical';
            if (s <= SCORE_WEAK) return 'weak';
            return 'normal';
        }

        const GRADE_INFO = {
            perfect:  { label: '완벽',        emoji: '🟢', badge: 'bg-emerald-600 text-white' },
            mastered: { label: '마스터',      emoji: '🟩', badge: 'bg-emerald-100 text-emerald-700' },
            normal:   { label: '일반',        emoji: '⬜', badge: 'bg-slate-100 text-slate-500' },
            weak:     { label: '약점',        emoji: '🟨', badge: 'bg-amber-100 text-amber-700' },
            critical: { label: '치명적 약점', emoji: '🟥', badge: 'bg-red-100 text-red-600' }
        };

        // 점수 표시용 문자열 (+5 / -3.5 / 0)
        function formatScore(w) {
            const s = getScore(w);
            const txt = (Math.round(s * 10) / 10).toString();
            return s > 0 ? '+' + txt : txt;
        }

        // 점수 → mastered / weak 플래그 동기화 (+ 일지 카운트 증감)
        function syncWordFlags(w, opts = {}) {
            const silent = !!opts.silent; // 마이그레이션 등에서는 일지를 건드리지 않음
            const grade = getWordGrade(w);
            const shouldMaster = (grade === 'perfect' || grade === 'mastered');
            const shouldWeak = (grade === 'weak' || grade === 'critical');
            const wasMastered = !!w.mastered;
            const wasPerfect = !!w.perfect;
            const wasWeak = !!w.weak;
            const isPerfect = (grade === 'perfect');

            w.mastered = shouldMaster;
            w.weak = shouldWeak;
            w.perfect = isPerfect;
            //   [v3] 점수·subjectivePassed 를 직접 고친 뒤 여길 부르는 곳(게임 빈칸·병합)까지 같이 실린다.
            //   silent(불러올 때 한꺼번에 도는 것)는 바뀐 단어만 부르는 쪽(migrateWordScores)이 맡는다.
            if (!silent) s3('word', w);

            if (!silent) {
                if (!wasMastered && shouldMaster) logAction('new-mastered', null, w.id);
                else if (wasMastered && !shouldMaster) logAction('undo-new-mastered', null, w.id);
                if (!wasPerfect && isPerfect) logAction('new-perfect');
                else if (wasPerfect && !isPerfect) logAction('undo-new-perfect');
                //   [냐냐 요청] 일지 표의 '약점' 칸 (2026-09-17)
                if (!wasWeak && shouldWeak) logAction('new-weak', null, w.id);
                else if (wasWeak && !shouldWeak) logAction('undo-new-weak', null, w.id);
            }
        }

        // ⭐핵심⭐ 모든 점수 변동은 이 함수를 통해서만!
        //   addWordScore(wordId또는단어객체, 증감점수, { correct: true|false|null, subjective: true })
        // ============================================================
        // [냐냐 요청] 유의어를 썼으면 그 낱말에 점수를 준다 (2026-09-08).
        //   지금까지는 '그것도 맞는 말이지만…' 하고 되묻기만 했다. 그런데 뜻만 보고
        //   그 낱말을 떠올려 쓴 건 맞힌 것과 같은 증거다 — 물어본 낱말이 아니었을 뿐이다.
        //   ⚠️ 마스터 열쇠(subjectivePassed)는 안 준다. 화면에 뜬 뜻은 '물어본 낱말' 의 것이라
        //      그 낱말의 뜻을 보고 쓴 게 아니다.
        //   ⚠️ 한 판에 한 낱말당 한 번만. 같은 세션에서 되풀이해 받는 걸 막는다.
        // ============================================================
        //   [냐냐 요청] 덤은 +2 → +1 (2026-09-21). 물어본 낱말의 정답 점수는 그대로다 —
        //   한 문제에 +4 가 움직이던 것을 +3 으로 줄인다.
        const SYNONYM_AWARD = 1;
        let _synonymAwarded = new Set();   // 이번 판에 덤을 받은 낱말 id

        // ============================================================
        // [냐냐 지적] pesado 를 물었는데 pasado 라고 썼더니 'el pasado' 에 +2 가 갔다 (2026-09-18).
        //   pasado 는 오타가 아니라 진짜 다른 낱말이다 ('지난·과거의'). 틀린 건 덤을 준 쪽이다 —
        //   유의어 덤은 '같은 뜻의 다른 낱말을 떠올려 썼다' 는 증거로 주는 것인데,
        //   AI 가 'synonym' 이라고만 하면 뜻을 안 보고 그대로 줬다. AI 는 이 자리에서 곧잘 틀린다.
        //   그래서 코드가 한 번 더 본다 — 등록된 유의어이거나 뜻이 겹칠 때만 덤이다.
        //   ⚠️ 오타로 보지 않는다 (냐냐님 확인). 뜻이 다르면 그냥 오답이다.
        // ============================================================
        //   [냐냐 지적] 한 꼴이 두 낱말에 걸칠 수 있다 — levantado 는 levantar 의 것도, levantarse 의
        //   것도 된다 (2026-09-29). 단어장 전체에서 찾으면 먼저 나온 levantar(들어 올리다)만 집어 와서,
        //   despertarse 에 유의어로 걸어둔 levantarse 를 못 보고 오답이 됐다.
        //   → 물어본 낱말에 등록해 둔 유의어 중에 그 꼴이 있으면 그쪽을 먼저 쓴다.
        function registeredSynonymByForm(userAnswer, asked) {
            if (!asked || typeof findVocabWordByForm !== 'function' || typeof vocabulary === 'undefined') return null;
            const pool = (Array.isArray(asked.synonyms) ? asked.synonyms : [])
                .filter(sy => sy && sy.type !== 'antonym')
                .map(sy => vocabulary.find(x => x.id === sy.id))
                .filter(Boolean);
            return pool.length ? findVocabWordByForm(userAnswer, pool) : null;
        }
        //   내가 쓴 꼴이 가리키는 낱말 — 등록된 유의어가 먼저, 없으면 단어장 전체에서
        function synonymHitByForm(userAnswer, asked) {
            return registeredSynonymByForm(userAnswer, asked)
                || ((typeof findVocabWordByForm === 'function') ? findVocabWordByForm(userAnswer) : null);
        }

        function synonymClaimIsReal(userAnswer, askedWord, aiMeaning) {
            const asked = (askedWord && (askedWord._idiomOf || askedWord._conjOf || askedWord)) || null;
            if (!asked) return false;
            const hit = synonymHitByForm(userAnswer, asked);
            const overlap = (x, y) => !!(x && y && typeof meaningsOverlap === 'function' && meaningsOverlap(x, y));
            //   [냐냐 지적] 관용구 문제는 관용구의 뜻과 잰다 (2026-09-30). 예전엔 본 단어 뜻
            //   (aburrido '지루한')과 재고, 단어장에 없는 표현이면 통째로 떨어뜨려서
            //   'aburrirse de' 처럼 제대로 쓴 다른 표현이 늘 오답이었다 (estar aburrido de ~).
            //   단어장에 없어도 AI 가 말한 뜻이 관용구 뜻과 겹치면 유의어다. 덤은 awardSynonymScore 가
            //   단어장 낱말에만 주므로 여기서 통과해도 점수는 안 붙는다.
            //   [냐냐 지적] 그래도 aburrirse de 가 또 오답이었다 (2026-10-27) — AI 는 유의어라 했는데 뜻을 '~에 싫증 나다' 로 적어
            //   '~에 지루해하다/질리다' 와 글자가 안 겹쳤다. 표현의 뜻은 말을 바꿔 적기 쉬워서 글자 맞추기로는 못 잰다.
            //   관용구 문제는 AI 가 실제 표현이라며 뜻을 적어 줬으면(answerMeaning) 유의어 판정을 믿는다.
            //   이 관문은 pesado ↔ pasado 같은 낱말 문제용이고, 관용구는 덤도 없다 (되묻기만).
            if (askedWord && askedWord._isIdiomTask) {
                const im = String(askedWord.meaning || '');
                if (String(aiMeaning || '').trim()) return true;
                if (overlap(String(aiMeaning || ''), im)) return true;
                if (hit && hit.id !== asked.id && overlap(String(hit.meaning || ''), im)) return true;
            }
            if (!hit || hit.id === asked.id) return false;
            //   ① 내가 등록해 둔 유의어 (반의어는 빼고)
            const syns = Array.isArray(asked.synonyms) ? asked.synonyms : [];
            if (syns.some(sy => sy && sy.type !== 'antonym' && (sy.id === hit.id
                || (typeof normalizeSpanishAnswer === 'function'
                    && normalizeSpanishAnswer(sy.word || '') === normalizeSpanishAnswer(hit.word || ''))))) return true;
            //   ② 적어둔 뜻이 겹치는가 (단어 빈칸·퀴즈의 유의어 판정과 같은 잣대)
            const hm = String(hit.meaning || ''), am = String(asked.meaning || '');
            if (overlap(hm, am)) return true;
            //   ③ [냐냐 요청] 유의어인데 등록해 두지 않았고 뜻도 다른 말로 적어뒀을 수 있다 (2026-09-18).
            //   그때는 AI 가 말한 '네가 쓴 낱말의 뜻' 을 마지막으로 한 번 더 본다
            //   (aiMeaning. 채점이 돌려주는 answerMeaning 을 부르는 쪽이 넘겨준다).
            return overlap(String(aiMeaning || ''), am);
        }

        function awardSynonymScore(userAnswer, askedWord, aiMeaning) {
            if (typeof findVocabWordByForm !== 'function' || typeof addWordScore !== 'function') return null;
            const asked = (askedWord && (askedWord._idiomOf || askedWord._conjOf || askedWord)) || null;
            const hit = synonymHitByForm(userAnswer, asked);   // 덤도 등록된 유의어 쪽에 (levantar 말고 levantarse)
            if (!hit) return null;
            if (asked && hit.id === asked.id) return null;      // 물어본 그 낱말이면 덤이 아니다
            // ============================================================
            // [냐냐 요청] 덤은 **악센트까지 똑같이 썼을 때만** 준다 (2026-09-21).
            //   낱말 찾기는 악센트를 떼고라도 찾아준다 — 오타를 봐주려고 그렇게 해 뒀다.
            //   그런데 덤은 "다른 낱말을 제대로 알고 썼다" 에 주는 상이라 잣대가 달라야 한다.
            //   'carne'(고기)를 썼는데 단어장에 'el carné'(신분증)만 있으면, 찾기는 carné 를
            //   집어 오지만 냐냐님이 쓰신 말은 그게 아니다 — 그런 때는 힌트만 주고 점수는 안 준다.
            //   ⚠️ 관사는 상관없다 (normalizeSpanishAnswer 가 떼고 비교한다). 악센트만 본다.
            //   ⚠️ **원형 그대로 맞은 때만** 잰다. 활용형·복수형으로 걸린 것(comidas → la comida)은
            //      글자가 달라도 맞게 쓴 것이라 그대로 둔다 — 여기서 막으면 멀쩡한 덤이 사라진다.
            // ============================================================
            if (typeof normalizeSpanishAnswer === 'function') {
                const bare = normalizeSpanishAnswer(userAnswer), bareHit = normalizeSpanishAnswer(hit.word);
                if (bare && bare === bareHit
                    && normalizeSpanishAnswer(userAnswer, true) !== normalizeSpanishAnswer(hit.word, true)) return null;
            }
            //   뜻이 겹치지 않으면 덤이 아니다 (AI 가 '유의어' 라고 해도)
            if (!synonymClaimIsReal(userAnswer, askedWord, aiMeaning)) return null;
            if (_synonymAwarded.has(hit.id)) return null;
            _synonymAwarded.add(hit.id);
            addWordScore(hit, SYNONYM_AWARD, { correct: true });
            if (typeof saveToStorage === 'function') { try { saveToStorage(); } catch (e) {} }
            return hit;
        }
        //   덤을 받았으면 안내문 뒤에 한 줄 붙인다
        function synonymAwardNote(hit) {
            return hit ? ` <span class="text-emerald-600">${escapeHtml(hit.word)} 에 +${SYNONYM_AWARD} 드렸어요.</span>` : '';
        }

        // ============================================================
        // [냐냐 요청] 관용구도 저마다 점수를 갖는다 (2026-09-15).
        //   곡선(idiomReview)은 이미 표현마다 따로 돌고 있었는데 점수만 주인 단어로 갔다.
        //   'centro comercial' 을 맞힌 게 'comercial' 을 안다는 뜻은 아니라, 점수도 갈라놓는다.
        //   ⚠️ 이미 단어에 쌓인 점수는 그대로 둔다 — 지난 것 중 어느 몫이 관용구였는지 알 수 없다.
        //   ⚠️ 잣대는 단어와 똑같다 (-10 ~ +10, 같은 등급선, 마스터·완벽은 주관식 통과 필요).
        //      관용구에서 '주관식' 은 쓰기 복습과 주관식 퀴즈다 (냐냐님 결정).
        // ============================================================
        let idiomScores = {};   // { '단어id::표현id': { score, correctTotal, wrongTotal } }

        function getIdiomRec(wordId, idiomTextOrId) {
            const key = idiomKey(wordId, idiomTextOrId);
            if (!idiomScores[key]) idiomScores[key] = { score: 0, correctTotal: 0, wrongTotal: 0 };
            return idiomScores[key];
        }
        function getIdiomScore(wordId, idiomTextOrId) {
            const r = idiomScores[idiomKey(wordId, idiomTextOrId)];
            return (r && typeof r.score === 'number') ? r.score : 0;
        }
        function getIdiomGrade(wordId, idiomTextOrId) {
            const rec = idiomScores[idiomKey(wordId, idiomTextOrId)] || {};   // 키는 한 번만 만든다
            const s = (typeof rec.score === 'number') ? rec.score : 0;
            if (s >= SCORE_PERFECT && rec.subjectivePassed) return 'perfect';
            if (s >= SCORE_MASTER && rec.subjectivePassed) return 'mastered';
            if (s <= SCORE_CRITICAL) return 'critical';
            if (s <= SCORE_WEAK) return 'weak';
            return 'normal';
        }
        function formatIdiomScore(wordId, idiomTextOrId) {
            const s = getIdiomScore(wordId, idiomTextOrId);
            return (s > 0 ? '+' : '') + (Math.round(s * 10) / 10);
        }
        function addIdiomScore(wordId, idiomTextOrId, delta, opts = {}) {
            if (!wordId || !idiomTextOrId) return null;
            const r = getIdiomRec(wordId, idiomTextOrId);
            s3('idiom', idiomKey(wordId, idiomTextOrId));
            const cCount = (typeof opts.correctCount === 'number') ? opts.correctCount : (opts.correct === true ? 1 : 0);
            const wCount = (typeof opts.wrongCount === 'number') ? opts.wrongCount : (opts.correct === false ? 1 : 0);
            if (cCount) r.correctTotal = (r.correctTotal || 0) + cCount;
            if (wCount) r.wrongTotal = (r.wrongTotal || 0) + wCount;
            //   [냐냐 요청] 마스터·완벽은 단어와 똑같이 '직접 써서 맞힌 적이 있어야' 열린다 (2026-09-15).
            //   관용구에서는 쓰기 복습과 주관식 퀴즈가 그 자리다 (냐냐님 결정).
            const before = getIdiomGrade(wordId, idiomTextOrId);
            if (opts.correct === true && opts.subjective) r.subjectivePassed = true;
            r.score = clampScore((r.score || 0) + (delta || 0));
            logIdiomGradeChange(before, getIdiomGrade(wordId, idiomTextOrId), idiomKey(wordId, idiomTextOrId));
            return r.score;
        }
        //   [냐냐 요청] 일지 표의 관용구 마스터·약점 칸 (2026-09-17) — 단어와 같은 방식
        function logIdiomGradeChange(before, after, key) {
            if (typeof logAction !== 'function' || before === after) return;
            const isM = (g) => g === 'mastered' || g === 'perfect';
            const isW = (g) => g === 'weak' || g === 'critical';
            if (!isM(before) && isM(after)) logAction('new-idiom-mastered', null, key);
            else if (isM(before) && !isM(after)) logAction('undo-new-idiom-mastered', null, key);
            if (!isW(before) && isW(after)) logAction('new-idiom-weak', null, key);
            else if (isW(before) && !isW(after)) logAction('undo-new-idiom-weak', null, key);
        }

        function addWordScore(wordOrId, delta, opts = {}) {
            //   [냐냐 요청] 관용구 과제면 점수를 그 표현으로 보낸다 (2026-09-15).
            //   부르는 쪽이 opts.idiom = { wordId, text } 를 넘겨주면 여기서 갈라진다.
            if (opts.idiom && opts.idiom.wordId && opts.idiom.text) {
                return addIdiomScore(opts.idiom.wordId, opts.idiom.text, delta, opts);
            }
            const w = (typeof wordOrId === 'string')
                ? vocabulary.find(v => v.id === wordOrId)
                : wordOrId;
            if (!w) return null;
            s3('word', w);

            if (typeof w.score !== 'number') w.score = 0;

            // 정답률 카운터 + 틀린 날짜
            // [냐냐 요청] 한 번에 여러 칸을 채점한 경우엔 칸 하나당 하나씩 센다.
            //   correctCount/wrongCount 를 안 주면 지금까지처럼 correct 에 따라 1회만 센다.
            const cCount = (typeof opts.correctCount === 'number') ? opts.correctCount : (opts.correct === true ? 1 : 0);
            const wCount = (typeof opts.wrongCount === 'number') ? opts.wrongCount : (opts.correct === false ? 1 : 0);
            if (cCount) w.correctTotal = (w.correctTotal || 0) + cCount;
            if (wCount) w.wrongTotal = (w.wrongTotal || 0) + wCount;

            if (opts.correct === true) {
                if (opts.subjective) w.subjectivePassed = true; // 마스터 필수 조건
            } else if (opts.correct === false) {
                delete w.handCurveUndo;   // 진짜로 틀렸다 — 손으로 넣은 곡선을 되돌릴 일이 없다
                // [냐냐 요청] skipReviewDate가 true면 망각곡선 복습 대상에서 제외
                //   (단어빈칸에서 관용구/예문 칸만 틀린 경우 등)
                if (!opts.skipReviewDate) {
                    // [냐냐 요청] 오늘 차례였으면 오늘 줄에 남긴다 (2026-09-14).
                    //   아래에서 날짜를 덮어쓰기 **전에** 재야 한다 — 덮어쓰고 나면 알 수 없다.
                    //   복습에서 틀린 것이면 뒤이어 markWordReviewedToday 가 lastReviewDate 를
                    //   오늘로 적어서 이 표시를 덮는다 (curveIsDue 가 그쪽을 먼저 본다).
                    if (w.lastWrongDate && curveIsDue(w.lastReviewDate, w.lastWrongDate, w.reviewStage || 0, w.keepDueDate)) {
                        w.keepDueDate = getLocalDateString();
                    }
                    //   [냐냐 요청] 곡선에 들어온 날 (2026-09-14). 곡선 밖 → 안, 그 한 번만 찍는다.
                    //   lastWrongDate 는 틀릴 때마다 덮어써져서 '얼마나 오래 붙잡고 있나' 를 못 센다.
                    if (!w.lastWrongDate) w.curveEnteredDate = getLocalDateString();
                    w.lastWrongDate = getLocalDateString(); // '오늘 복습' 목록에 자동 등장
                    // [냐냐 요청] 퀴즈·게임·복습 어디서 틀리든 곡선을 한 단계 뒤로 (처음으로 되돌리지 않음)
                    demoteReviewStage(w);
                    w.lastReviewDate = null;
                }
            }

            w.score = clampScore(w.score + (delta || 0));
            syncWordFlags(w);
            return w.score;
        }

        // ============================================================
        // [냐냐 요청] 문법표 점수 — 단어와 같은 척도(-10~+10)·같은 등급을 그대로 쓴다
        //   빈칸 복습:  delta = 2 × clamp((정답률 − 0.7) / 0.3, −1, +1)   ← 표 하나당 한 번
        //   번역 미션:  제대로 씀 +1 / 썼는데 틀림 −2 / 안 쓰고 문장 맞음 0 / 안 쓰고 문장도 틀림 −2
        //   ⚠️ 플러스는 노트당 하루 +2 까지만 (GRAMMAR_DAY_CAP). 빈칸과 첨삭이 같은 주머니를 쓴다.
        //   ⚠️ 마스터·완벽은 점수만으로는 안 붙는다. 번역 미션에서 그 문법을 한 번이라도
        //      제대로 써봐야(grammarTransUsed) 열린다 — 단어의 subjectivePassed 와 같은 장치.
        // ============================================================
        // [냐냐 요청] 1.5 → 2. 표 하나당 한 번만 붙는 점수라 너무 안 올랐다
        //   (문법 노트 24개 평균이 1.31점, 완벽 구간은 0개였다)
        const GRAMMAR_FILL_MAX = 2;     // 빈칸 복습 만점/최저점
        // [냐냐 요청] +2 → +1 (2026-09-14). 하루 상한(+2)과 짝이다 —
        //   하루에 한 번 쓰면 +1, 두 번 이상 쓰면 +2 에서 멈춘다. 상한 +10 까지 닷새.
        //   틀린 건 −2 그대로라 맞히는 것보다 틀리는 것이 두 배로 무겁다. 그래야 약점이 드러난다
        //   (실기록 112건으로 재보니 지금 규칙은 약점 0개, 이 규칙은 약점 2개가 잡혔다).
        const GRAMMAR_TRANS_OK = 1;     // 한→스 미션에서 문법을 제대로 씀
        const GRAMMAR_TRANS_BAD = -2;   // 번역에서 문법을 틀리게 씀 / 안 쓰고 문장도 틀림
        // [냐냐 요청] 자유 작문만 절반(+1)이던 걸 없앤다. 절반이었던 이유는 '찾아보고 쓸 수
        //   있어서' 였는데, 이제 결과 카드에서 '찾아보고 씀(−2)' 을 직접 표시할 수 있다.
        //   찾아본 건 내가 표시하면 되니 네 모드 모두 제대로 쓰면 +2 로 통일한다.

        // [냐냐 요청] 자유 문장에 쓴 '내 단어장 단어' 점수 — 스펠링만 본다.
        //   뜻 판정은 유의어·문맥 때문에 부정확해서 예전부터 안 건드렸다. 스펠링은 객관적이라 괜찮다.
        const WORD_SPELL_OK = 2;
        const WORD_SPELL_BAD = -2;
        //   (단어 스펠링도 같은 이유로 네 모드 모두 +2)

        // [냐냐 요청] 등급이 바뀐 것을 결과 화면에서 짚어준다.
        //   쓰기 복습에만 있던 걸 단어 빈칸·퀴즈·AI 첨삭이 같이 쓰도록 여기로 올린다.
        const IS_MASTER_GRADE = (g) => g === 'mastered' || g === 'perfect';
        const IS_WEAK_GRADE = (g) => g === 'weak' || g === 'critical';
        // 점수를 매기기 전후의 등급을 재준다
        function withGradeShift(w, apply) {
            const before = getWordGrade(w);
            apply();
            return { gradeBefore: before, gradeAfter: getWordGrade(w) };
        }
        // 결과 화면에 붙일 '등급이 바뀐 단어' 블록. 바뀐 게 없으면 빈 글자를 준다.
        //   rows = [{ word, meaning, gradeBefore, gradeAfter }]
        function gradeShiftHtml(rows) {
            const list = (rows || []).filter(r => r && r.gradeBefore !== r.gradeAfter);
            if (!list.length) return '';
            // [냐냐 요청] 여섯 갈래로 갈라서 다 알려준다 (2026-09-08).
            //   예전엔 셋뿐이라 세 가지가 조용히 지나갔다 — 마스터와 완벽을, 약점과 치명적을
            //   각각 한 덩어리로 봤기 때문이다. ① 완벽으로 올라가도 아무 말이 없었고
            //   ② 약점이 치명적으로 더 나빠져도 조용했고 ③ 약점에서 벗어난 것은 아예 안 알려줬다.
            //   나빠질 때만 말해주고 좋아질 때 말이 없는 게 냐냐님이 짚은 대목이다.
            //   ⚠️ 한 단어는 한 갈래에만 넣는다 — 위에서부터 먼저 걸리는 곳으로 간다.
            //      (마스터에서 약점까지 한 번에 떨어지려면 9점이 움직여야 해서 실제로는 안 겹친다)
            const buckets = { perfect: [], master: [], leftWeak: [], weak: [], critical: [], lostMaster: [] };
            list.forEach(r => {
                const b = r.gradeBefore, a = r.gradeAfter;
                if (a === 'perfect') buckets.perfect.push(r);
                else if (a === 'mastered' && !IS_MASTER_GRADE(b)) buckets.master.push(r);
                else if (a === 'critical') buckets.critical.push(r);
                else if (a === 'weak' && !IS_WEAK_GRADE(b)) buckets.weak.push(r);
                else if (IS_MASTER_GRADE(b) && !IS_MASTER_GRADE(a)) buckets.lostMaster.push(r);
                else if (IS_WEAK_GRADE(b) && !IS_WEAK_GRADE(a)) buckets.leftWeak.push(r);
                //   남는 것: 완벽→마스터(아직 마스터), 치명적→약점(아직 약점). 굳이 말할 게 없다.
            });
            const chip = (r, tone) => `<span class="inline-block m-0.5 px-2.5 py-1 rounded-xl border text-[11px] font-bold ${tone}">${escapeHtml(r.word)}${r.meaning ? `<span class="font-semibold text-slate-400"> ${escapeHtml(r.meaning)}</span>` : ''}</span>`;
            const block = (title, arr, titleCls, tone) => arr.length ? `
                <div class="text-left">
                    <p class="text-xs font-black ${titleCls} mb-1.5">${title} ${arr.length}개</p>
                    <div class="-m-0.5">${arr.map(r => chip(r, tone)).join('')}</div>
                </div>` : '';
            //   좋은 소식을 먼저, 나쁜 소식을 뒤에
            const inner = block('🟢 완벽 달성', buckets.perfect, 'text-emerald-800', 'bg-emerald-200 border-emerald-400 text-emerald-900')
                        + block('🟩 이번에 마스터', buckets.master, 'text-emerald-700', 'bg-emerald-100 border-emerald-300 text-emerald-800')
                        + block('✨ 약점에서 벗어났어요', buckets.leftWeak, 'text-sky-700', 'bg-sky-50 border-sky-300 text-sky-800')
                        + block('🟨 약점이 됐어요', buckets.weak, 'text-amber-700', 'bg-amber-50 border-amber-300 text-amber-800')
                        + block('🟥 치명적 약점이 됐어요', buckets.critical, 'text-red-600', 'bg-red-50 border-red-300 text-red-700')
                        + block('↩️ 마스터가 풀렸어요', buckets.lostMaster, 'text-slate-500', 'bg-slate-100 border-slate-300 text-slate-600');
            return inner ? `<div class="space-y-3">${inner}</div>` : '';
        }

        // [냐냐 요청] 단어 빈칸 한 판에 붙는 점수 상한.
        //   칸마다 ±0.7 이 더해져서, 칸이 많으면 한 판에 +2.8 이 붙었다 —
        //   주관식 한 문제(+2)보다 큰 값이 한 번에 붙는 게 후했다.
        const WORD_FILL_MAX = 2.5;

        function getGrammarScore(id) {
            const s = grammarScores[id];
            return (typeof s === 'number') ? s : 0;
        }

        // 표시용 문자열 (+5 / -3.5 / 0) — 단어의 formatScore 와 같은 규칙
        function formatGrammarScore(id) {
            const s = getGrammarScore(id);
            const txt = (Math.round(s * 10) / 10).toString();
            return s > 0 ? '+' + txt : txt;
        }

        // 정답률(0~1) → 빈칸 복습 점수. 0점 기준 70%, 40% 이하는 바닥
        function grammarFillDelta(rate) {
            const t = (rate - 0.7) / 0.3;
            return clampScore(GRAMMAR_FILL_MAX * Math.max(-1, Math.min(1, t)));
        }

        // ============================================================
        // [냐냐 요청] 문법 점수에 하루 상한을 둔다 — 노트당 하루 +2 까지 (2026-09-14).
        //   냐냐님이 "문법은 점수가 금방 도달하는 것 같다" 고 하셔서 첨삭 기록 112건을 세어봤다:
        //   하루 평균 첨삭 10.2번, 한 노트가 하루에 평균 4.83번(최대 18번) 걸렸다.
        //   건당 +2 라 한 노트가 하루에 +9.7 — 상한 +10 을 하루 만에 찍을 수 있었다.
        //   실제로 노트 32개 중 22%가 +10 에 붙어 있고 약점은 0개였다 (단어는 3.3% / 11개).
        //   ⚠️ 상한은 **플러스에만** 건다. 틀린 건 건당 −2 그대로다 (냐냐님 결정) —
        //      지금 문제는 점수가 너무 오르는 것이지 너무 내리는 것이 아니다.
        //   ⚠️ 빈칸 복습(정답률 곡선 ±2)도 같은 장부를 쓴다 (냐냐님 결정). 상한은
        //      '그 문법이 하루에 받을 수 있는 양' 이라, 어디서 받았든 한 주머니로 센다.
        //   ⚠️ 수동으로 마스터 박기(setGrammarScore)는 상한을 안 탄다 — 그건 더하기가 아니라 못박기다.
        //   [냐냐 요청] 상한은 '오늘 순수하게 오른 만큼' 으로 센다 (2026-10-08).
        //     예전엔 받은 플러스만 쌓여서 +2 채운 뒤 −1 이 되면 그날은 다시 못 올렸다 (만회가 안 됨).
        //     이제 깎인 만큼 장부도 줄어서, 하루에 '아침보다 +2 넘게' 오를 수는 없되 틀린 건 만회된다.
        //     장부(up)는 음수도 된다 — 많이 깎인 날은 그만큼 다시 오를 수 있다.
        // ============================================================
        const GRAMMAR_DAY_CAP = 2;      // 노트 하나가 하루에 '아침보다' 오를 수 있는 양

        //   되돌리기(setGrammarEntryDelta)가 장부까지 되돌려야 해서 읽고 쓰는 길을 따로 둔다
        function getGrammarDayGain(id) {
            const rec = grammarDayGain[id];
            const today = getLocalDateString();
            return (rec && rec.d === today) ? (rec.up || 0) : 0;
        }
        function setGrammarDayGain(id, up) {
            if (!up) delete grammarDayGain[id];
            else grammarDayGain[id] = { d: getLocalDateString(), up };
        }

        function addGrammarScore(id, delta, opts = {}) {
            if (!id) return 0;
            s3('grammar', id);
            const before = getGrammarScore(id);
            let d = delta || 0;
            const got = getGrammarDayGain(id);
            if (d > 0) d = Math.min(d, Math.max(0, GRAMMAR_DAY_CAP - got));   // 오늘 남은 몫만큼만
            grammarScores[id] = clampScore(before + d);
            //   실제로 움직인 만큼(−10·+10 에 걸려 잘린 것 빼고) 장부에 더한다 — 내려간 것도 빼준다
            const moved = Math.round((grammarScores[id] - before) * 100) / 100;
            if (moved) setGrammarDayGain(id, Math.round((got + moved) * 100) / 100);
            if (opts.transUsed) grammarTransUsed[id] = true;   // 번역에서 제대로 써봤음 = 마스터 자격
            syncGrammarMastered(id, before);
            return grammarScores[id];
        }

        // 수동으로 마스터 박기 (✅ 버튼) — 단어의 별표처럼 점수를 기준선으로 못박는다
        function setGrammarScore(id, value, opts = {}) {
            if (!id) return 0;
            s3('grammar', id);
            const before = getGrammarScore(id);
            grammarScores[id] = clampScore(value);
            if (opts.transUsed) grammarTransUsed[id] = true;
            syncGrammarMastered(id, before);
            return grammarScores[id];
        }

        function getGrammarGrade(id) {
            const s = getGrammarScore(id);
            const canMaster = !!grammarTransUsed[id];   // 번역에서 써봐야 마스터가 열림
            if (s >= SCORE_PERFECT && canMaster) return 'perfect';
            if (s >= SCORE_MASTER && canMaster) return 'mastered';
            if (s <= SCORE_CRITICAL) return 'critical';
            if (s <= SCORE_WEAK) return 'weak';
            return 'normal';
        }

        // 점수가 바뀔 때 masteredGrammar(표시용)·헤더 통계·일지 카운트를 따라 맞춘다
        function syncGrammarMastered(id, beforeScore) {
            // [냐냐 요청] 헤더의 문법 보유/마스터/약점 숫자를 항상 최신으로
            if (typeof updateStats === 'function') setTimeout(updateStats, 0);
            const grade = getGrammarGrade(id);
            //   [냐냐 요청] 일지 표의 '약점' 칸 (2026-09-17). 약점은 번역 자격과 상관없이 점수로만 갈린다
            if (typeof beforeScore === 'number' && typeof logAction === 'function') {
                const wasWeak = beforeScore <= SCORE_WEAK;
                const nowWeak = (grade === 'weak' || grade === 'critical');
                if (!wasWeak && nowWeak) logAction('new-grammar-weak', null, id);
                else if (wasWeak && !nowWeak) logAction('undo-new-grammar-weak', null, id);
            }
            const nowMastered = (grade === 'mastered' || grade === 'perfect');
            const wasMastered = !!masteredGrammar[id];
            if (nowMastered === wasMastered) return;
            if (nowMastered) {
                masteredGrammar[id] = true;
                if (typeof logAction === 'function') logAction('new-grammar-mastered', null, id);
            } else {
                delete masteredGrammar[id];
                if (typeof logAction === 'function') logAction('undo-new-grammar-mastered', null, id);
            }
        }

        // 수동 설정 (별표/마스터 버튼용) — 점수를 특정 값으로 못박음
        function setWordScore(wordOrId, value, opts = {}) {
            const w = (typeof wordOrId === 'string')
                ? vocabulary.find(v => v.id === wordOrId)
                : wordOrId;
            if (!w) return null;
            s3('word', w);
            w.score = clampScore(value);
            if (opts.subjectivePassed === true) w.subjectivePassed = true;
            if (opts.subjectivePassed === false) w.subjectivePassed = false;
            syncWordFlags(w);
            return w.score;
        }

        // ============================================================
        // [냐냐 요청] 손으로 약점·치명적을 누르면 곡선에도 넣는다 (2026-09-28).
        //   예전엔 점수만 −5/−8 로 박혀서, 곡선 밖이면 오늘의 복습에 한 번도 안 나왔다.
        //   약점 시험을 없애면서(약점은 늘 곡선 안이라 복습과 겹쳤다) 이 구멍을 막는다.
        //   - 곡선 밖(처음이거나 졸업)이면 첫 칸에 오늘 날짜로 → 내일 복습에 나온다
        //   - 이미 곡선 안이면 그대로 둔다 (벌써 복습이 잡혀 있다)
        //   - 틀린 횟수·정답률은 안 건드린다 (실제로 틀린 게 아니다)
        //   - 약점을 해제해도 곡선에서 빼지 않는다 (들어간 복습은 돌다가 끝난다)
        // ============================================================
        //
        //   [냐냐 지적] 마스터는 곡선이 변하면 안 된다 — 마스터에서 0점으로 내리는 것도 (2026-09-28).
        //   등급 버튼은 일반 → 마스터 → 완벽 → 약점 → 치명적 → 일반 으로 돈다. 마스터를 0점으로
        //   내리려면 약점·치명적을 **지나가야** 해서, 지나가는 순간 곡선에 들어가 버렸다.
        //   → 넣기 전 모습을 handCurveUndo 에 떠두고, **같은 날** 손으로 약점 아닌 등급까지 돌리면
        //     되돌린다. 그 사이 진짜로 틀렸거나(표시를 지운다) 복습했으면 안 되돌린다.
        //     약점에 멈춘 채 날을 넘기면 그건 진짜 약점이다 — 표시는 다음 손질 때 치운다.
        const HAND_CURVE_FIELDS = { word: ['reviewStage', 'lastWrongDate', 'lastReviewDate', 'curveEnteredDate'],
                                    idiom: ['stage', 'lastWrongDate', 'lastReviewDate', 'curveEnteredDate'],
                                    grammar: ['stage', 'lastWrongDate', 'lastReviewDate', 'curveEnteredDate'] };
        function curveNeedsHandEntry(lastWrongDate, stage) {
            return !lastWrongDate || (stage || 0) >= REVIEW_INTERVALS.length;
        }
        function enterCurveByHand(obj, kind) {
            const stageKey = HAND_CURVE_FIELDS[kind][0];
            if (!obj || !curveNeedsHandEntry(obj.lastWrongDate, obj[stageKey])) return;
            const today = getLocalDateString();
            const snap = { on: today };
            HAND_CURVE_FIELDS[kind].forEach(k => { snap[k] = (obj[k] === undefined) ? null : obj[k]; });
            obj.handCurveUndo = snap;
            if (!obj.lastWrongDate) obj.curveEnteredDate = today;   // 곡선 밖 → 안, 그 한 번만 (addWordScore 와 같은 규칙)
            obj[stageKey] = 0;
            obj.lastWrongDate = today;
            obj.lastReviewDate = null;
        }
        function undoHandCurve(obj, kind, fromManual) {
            const u = obj && obj.handCurveUndo;
            if (!u) return;
            //   📅 버튼으로 넣은 건 등급을 돌려도 안 빠진다 — 그 버튼으로만 뺀다
            if (u.manual && !fromManual) return;
            delete obj.handCurveUndo;
            const stageKey = HAND_CURVE_FIELDS[kind][0];
            const untouched = u.on === getLocalDateString() && obj.lastWrongDate === u.on
                && !obj.lastReviewDate && !(obj[stageKey] || 0);
            if (!untouched) return;
            HAND_CURVE_FIELDS[kind].forEach(k => { if (u[k] === null) delete obj[k]; else obj[k] = u[k]; });
        }
        //   손으로 등급을 바꾼 뒤 부른다 — 약점이면 곡선에 넣고, 아니면 지나가며 넣은 것을 되돌린다
        function handGradeCurve(obj, kind, grade) {
            if (isWeakGrade(grade)) enterCurveByHand(obj, kind);
            else undoHandCurve(obj, kind);
        }
        function putWordInCurveByHand(w) { enterCurveByHand(w, 'word'); }
        function wordHandGradeCurve(w) { if (w) handGradeCurve(w, 'word', getWordGrade(w)); }
        //   관용구·문법은 곡선 기록이 따로 있다 (idiomReview / grammarReview) — 모양이 같아서 같이 쓴다
        function recHandGradeCurve(store, key, kind, grade, makeRec) {
            //   약점이 아니면 되돌릴 기록만 본다 — 없는 기록을 빈 채로 만들지 않는다
            const rec = isWeakGrade(grade) ? makeRec(key) : (store || {})[key];
            if (!rec) return;
            handGradeCurve(rec, kind, grade);
            //   되돌리고 나니 빈 껍데기뿐이면 (손으로 넣으며 새로 만든 기록) 통째로 치운다
            if (!isWeakGrade(grade) && !rec.handCurveUndo
                && Object.keys(rec).every(k => ['stage', 'lastWrongDate', 'lastReviewDate'].includes(k) && !rec[k])) {
                delete store[key];
            }
        }
        function idiomHandGradeCurve(wordId, ref) {
            recHandGradeCurve(idiomReview, idiomKey(wordId, ref), 'idiom', getIdiomGrade(wordId, ref), getIdiomReviewRec);
        }
        //   [냐냐 요청] 문법 노트 약점도 똑같이 곡선에 (2026-09-28)
        function grammarHandGradeCurve(id) {
            if (id) recHandGradeCurve(grammarReview, id, 'grammar', getGrammarGrade(id), getGrammarReviewRec);
        }
        const isWeakGrade = (g) => g === 'weak' || g === 'critical';

        // ============================================================
        // [냐냐 요청] 점수는 그대로, 곡선에만 넣기 (2026-11-04) — 단어 카드·관용구 줄의 📅 칩.
        //   예전엔 약점으로 눌러야 곡선에 들어가서 점수가 −5/−8 로 같이 바뀌었다.
        //   - 곡선 밖(처음이거나 졸업)이면 첫 칸에 → 내일 복습에 나온다 (약점 손질과 같은 enterCurveByHand)
        //   - 곡선 안이면 누를 수 없고 몇 일 칸인지·다음 복습 날만 보인다
        //   - 같은 날, 아직 복습 전이면 다시 눌러 뺄 수 있다 (넣기 전 모습으로)
        //   점수·등급·틀린 횟수·정답률은 안 건드린다.
        // ============================================================
        function curveStateOf(rec, kind) {
            const stage = (rec && rec[HAND_CURVE_FIELDS[kind][0]]) || 0;
            const u = rec && rec.handCurveUndo;
            const today = getLocalDateString();
            if (u && u.manual && u.on === today && rec.lastWrongDate === today && !rec.lastReviewDate && !stage) return { manualToday: true };
            if (!rec || curveNeedsHandEntry(rec.lastWrongDate, stage)) return { out: true, graduated: !!(rec && rec.lastWrongDate) };
            const base = rec.lastReviewDate || rec.lastWrongDate;
            const d = new Date(base + 'T00:00:00');
            d.setDate(d.getDate() + REVIEW_INTERVALS[stage]);
            const next = `${d.getMonth() + 1}/${d.getDate()}`;
            return { inCurve: true, days: REVIEW_INTERVALS[stage], next, due: daysSince(base) >= REVIEW_INTERVALS[stage] };
        }
        //   [냐냐 요청] 글자 없이 아이콘만, DELE 뱃지 옆에 같은 크기로 (2026-11-05).
        //   크기는 deleLevelBadgeHtml 과 같은 값 — 테는 ring 으로 그려야 높이가 안 늘어난다.
        //   뜻은 title 에만 남긴다.
        function curveManualChipHtml(rec, kind, onclick) {
            const st = curveStateOf(rec, kind);
            const base = 'shrink-0 inline-flex items-center px-1.5 py-0.5 rounded-lg text-[11px] font-black pointer-events-auto transition-colors';
            if (st.manualToday) return `<button type="button" onclick="${onclick}" title="오늘 곡선에 넣었어요 (내일 복습) — 누르면 빼요" class="${base} bg-amber-200 hover:bg-amber-300">📅</button>`;
            if (st.inCurve) return `<span title="곡선 ${st.days}일 칸 · ${st.due ? '오늘 복습' : st.next + ' 복습'} — 이미 잡혀 있어요" class="${base} bg-slate-100 opacity-40 grayscale">📅</span>`;
            return `<button type="button" onclick="${onclick}" title="곡선에 넣기 — 점수는 그대로, 내일 복습에 나와요" class="${base} bg-white ring-1 ring-inset ring-violet-200 hover:bg-violet-50">📅</button>`;
        }
        function toggleCurveManual(rec, kind) {
            if (curveStateOf(rec, kind).manualToday) { undoHandCurve(rec, kind, true); return 'out'; }
            if (!curveNeedsHandEntry(rec.lastWrongDate, rec[HAND_CURVE_FIELDS[kind][0]])) return '';
            enterCurveByHand(rec, kind);
            if (rec.handCurveUndo) rec.handCurveUndo.manual = true;
            return 'in';
        }
        function toggleWordCurveManual(wordId, event) {
            if (event) event.stopPropagation();
            const w = (typeof wordById === 'function') ? wordById(wordId) : vocabulary.find(v => v.id === wordId);
            if (!w) return;
            s3('word', w);
            const r = toggleCurveManual(w, 'word');
            if (r) showToast(r === 'in' ? `"${w.word}" 곡선에 넣었어요 — 내일 복습에 나와요 📅` : `"${w.word}" 곡선에서 뺐어요`, r === 'in' ? 'success' : 'info');
            afterCurveManual(event, w, 'word');
        }
        function toggleIdiomCurveManual(wordId, ref, event) {
            if (event) event.stopPropagation();
            const key = idiomKey(wordId, ref);
            s3('idiom', key);
            const rec = getIdiomReviewRec(key);
            const r = toggleCurveManual(rec, 'idiom');
            //   빼고 나니 빈 껍데기면 (넣으며 새로 만든 기록) 통째로 치운다 — recHandGradeCurve 와 같다
            if (r === 'out' && Object.keys(rec).every(k => ['stage', 'lastWrongDate', 'lastReviewDate'].includes(k) && !rec[k])) delete idiomReview[key];
            //   [냐냐 지적] ref 는 관용구 id(iid)일 때가 많아 알림에 이상한 글자가 떴다 (2026-11-05) — 표현 글자를 찾아 쓴다
            const owner = (typeof wordById === 'function') ? wordById(wordId) : null;
            const it = owner && (Array.isArray(owner.idioms) ? owner.idioms : []).find(x => x && (x.iid === ref || x.idiom === ref));
            const label = (it && it.idiom) || ref;
            if (r) showToast(r === 'in' ? `"${label}" 곡선에 넣었어요 — 내일 복습에 나와요 📅` : `"${label}" 곡선에서 뺐어요`, r === 'in' ? 'success' : 'info');
            afterCurveManual(event, idiomReview[key], 'idiom');
        }
        //   [냐냐 지적] 목록을 통째로 다시 그리면 펼쳐 둔 카드가 접혔다 (2026-11-05).
        //   누른 아이콘 하나만 새 모양으로 바꾸고, 머리 줄 복습 숫자만 다시 센다.
        function afterCurveManual(event, rec, kind) {
            const el = event && event.currentTarget;
            if (el && el.isConnected) el.outerHTML = curveManualChipHtml(rec, kind, el.getAttribute('onclick'));
            if (typeof logAction === 'function') logAction('snapshot');
            if (typeof renderTodayReview === 'function') renderTodayReview();
            saveToStorage();
        }

        // 기존 데이터 → 통합 점수로 1회 변환 (score = 마스터점수 - 약점점수)
        function migrateWordScores() {
            if (!Array.isArray(vocabulary)) return;
            vocabulary.forEach(w => {
                //   [v3] 새 단어는 점수 칸이 비어 있다가 여기서 채워진다 — 실제로 바뀐 단어만 새 저장소에 (전부 보내면 1,600개)
                const before = [w.score, !!w.mastered, !!w.weak, !!w.perfect, !!w.subjectivePassed, '_firstFailScored' in w].join('|');
                if (typeof w.score !== 'number') {
                    const oldMaster = (typeof w.masterScore === 'number') ? w.masterScore : 0;
                    const oldWeak = (typeof w.weakScore === 'number') ? w.weakScore : 0;
                    // 예전에 수동 마스터였던 단어는 만점 유지
                    if (w.mastered && oldMaster >= 8) w.score = SCORE_MAX;
                    else w.score = clampScore(oldMaster - oldWeak);
                    // 예전에 마스터였는데 점수가 낮게 나오면 마스터 유지선까지 올려줌 (상태 보존)
                    if (w.mastered && w.score < SCORE_MASTER) w.score = SCORE_MASTER;
                    if (w.mastered) w.subjectivePassed = true;
                }
                // [냐냐 지적] 쓰기 복습이 단어에 박아두고 간 '이번 판에 틀림' 표시를 걷어낸다 (2026-09-07).
                //   판마다 새로 세야 하는 값인데 저장까지 돼서, 한 번 틀린 단어는 그 뒤로
                //   틀려도 점수·곡선·복습 표시가 다 건너뛰어졌다. 이제 세션이 들고 있는다.
                if ('_firstFailScored' in w) delete w._firstFailScored;
                syncWordFlags(w, { silent: true }); // 일지 카운트는 건드리지 않음
                if (before !== [w.score, !!w.mastered, !!w.weak, !!w.perfect, !!w.subjectivePassed, '_firstFailScored' in w].join('|')) s3('word', w);
            });
        }

        // [냐냐 PATCH-0배치] 전역 음소거
        function isMuted() { return localStorage.getItem('nyanya_muted') === '1'; }
        function toggleMute() {
            const next = !isMuted();
            localStorage.setItem('nyanya_muted', next ? '1' : '0');
            if (next && 'speechSynthesis' in window) window.speechSynthesis.cancel();
            updateMuteBadge();
            showToast(next ? "소리를 껐어요 🔇" : "소리를 켰어요 🔊", "info");
        }
        function updateMuteBadge() {
            const btn = document.getElementById('mute-badge');
            if (!btn) return;
            const muted = isMuted();
            // [냐냐 요청] 설정 메뉴 행 형태. className은 건드리지 않음(레이아웃 깨짐 방지)
            btn.innerHTML = (muted
                ? `<i class="fa-solid fa-volume-xmark text-slate-400 w-4 text-center"></i><span class="text-xs font-bold text-slate-700 flex-1">소리 꺼짐</span>`
                : `<i class="fa-solid fa-volume-high text-violet-500 w-4 text-center"></i><span class="text-xs font-bold text-slate-700 flex-1">소리 켜짐</span>`)
                + `<span class="text-[10px] font-bold ${muted ? 'text-slate-400' : 'text-violet-500'}">${muted ? 'OFF' : 'ON'}</span>`;
        }

        // ============================================================
        // [냐냐 PATCH-0배치] 사이트 설명 모달 — 점수/등급 규칙 한 눈에
        // ============================================================
        function openHelpModal() {
            const body = document.getElementById('help-modal-body');
            if (body) body.innerHTML = buildHelpHtml();
            switchHelpTab('word');   // 열 때는 항상 단어 탭부터
            document.getElementById('help-modal').classList.remove('hidden');
        }
        function closeHelpModal() {
            document.getElementById('help-modal').classList.add('hidden');
        }

        function buildHelpHtml() {
            // [냐냐 요청] 등급 구간은 단어·문법이 똑같다. 두 탭에 각각 보여줘야 하므로
            //   설명 문구만 바꿔서 같은 표를 두 번 만든다 (한쪽에만 있으면 문법 탭에서
            //   "그래서 몇 점이 마스터인데?" 를 알 수가 없다).
            const buildGradeRows = (weakDesc) => [
                ['+8 ~ +10', '완벽', 'bg-emerald-600 text-white', '찐초록 — 확실히 내 것'],
                ['+5 ~ +7.9', '마스터', 'bg-emerald-100 text-emerald-700', '연초록 — 마스터 달성'],
                ['-4.4 ~ +4.4', '일반', 'bg-slate-100 text-slate-600', '아직 연습 중'],
                ['-5 ~ -7.9', '약점', 'bg-amber-100 text-amber-700', weakDesc],
                ['-10 ~ -8', '치명적 약점', 'bg-red-100 text-red-600', '집중 공략 대상']
            ].map(([range, name, cls, desc]) => `
                <tr class="border-b border-slate-100 last:border-0">
                    <td class="py-2.5 px-3 font-black text-slate-700 whitespace-nowrap">${range}</td>
                    <td class="py-2.5 px-3"><span class="px-2.5 py-1 rounded-lg text-[11px] font-black ${cls}">${name}</span></td>
                    <td class="py-2.5 px-3 text-slate-500 font-semibold">${desc}</td>
                </tr>`).join('');
            const gradeRows = buildGradeRows('자주 틀리는 단어');
            const gradeRowsGrammar = buildGradeRows('자주 틀리는 문법');

            // [냐냐 PATCH] 활동별 점수표 — 구분(퀴즈/미니게임/복습) 열로 묶어서 표시
            const SCORE_TABLE = [
                { group: '퀴즈', color: 'text-indigo-600 bg-indigo-50 border-indigo-200', rows: [
                    ['객관식', '+0.5', '−2'],
                    ['주관식', '+2', '−2'],
                    ['주관식 · 유의어 쓴 뒤 다시 정답', '+2', '−2'],
                    ['주관식 · 오타·악센트 고쳐서 다시 정답', '+1', '−2'],
                    ['주관식 · 내가 쓴 <b>그 유의어 낱말</b>에도 덤 <span class="text-[10px] font-semibold text-slate-400">(악센트까지 같을 때만)</span>', '+1', '—'],
                    ['동사 활용형', '+2', '−2'],
                    ['동사 활용형 · 악센트 고쳐서 다시 정답', '+1', '−2']
                ]},
                { group: '미니게임', color: 'text-teal-600 bg-teal-50 border-teal-200', rows: [
                    ['속사포', '+0.8', '−1'],
                    ['떨어지는 단어', '+0.8', '−0.5 <span class="text-[10px] font-semibold text-slate-400">(바닥까지 놓쳤을 때)</span>'],
                    ['듣기 받아쓰기', '점수 없음', '점수 없음']
                ]},
                // [냐냐 요청] 첨삭이 빠져 있었다 (2026-09-04). 문장 하나에 낱말 대여섯 개가
                //   한꺼번에 움직이는 곳이라, 지금은 여기가 단어 점수를 제일 많이 흔든다.
                { group: '첨삭', color: 'text-violet-600 bg-violet-50 border-violet-200', rows: [
                    ['내가 쓴 낱말 <span class="text-[10px] font-semibold text-slate-400">(문장을 통째로 훑어요)</span>',
                     '+2 <span class="text-[10px] font-semibold text-slate-400">(고친 문장에 그대로 살아남음)</span>',
                     '−2 <span class="text-[10px] font-semibold text-slate-400">(철자를 틀림 · lemones → limones)</span>'],
                    ['고쳐진 낱말 <span class="text-[10px] font-semibold text-slate-400">(muchas → muchísimo)</span>',
                     '점수 없음', '점수 없음'],
                    ['아는 단어인데 못 떠올림 <span class="text-[10px] font-semibold text-slate-400">(고친 문장에만 나온 내 단어)</span>', '—', '−2']
                ]},
                { group: '복습', color: 'text-amber-600 bg-amber-50 border-amber-200', rows: [
                    ['단어 빈칸 <span class="text-[10px] font-semibold text-slate-400">(한 판 합계 최대 ±2.5)</span>', '맞힌 칸당 +0.7 (동사변형 칸 +0.1)', '틀린 칸당 −0.5 (동사변형 칸 −0.1)'],
                    ['쓰기 복습 · 1바퀴에 바로 맞힘', '+2', '(점수 없이 2바퀴로)'],
                    ['쓰기 복습 · 1바퀴 · 유의어 쓴 뒤 다시 정답', '+2', '(점수 없이 2바퀴로)'],
                    ['쓰기 복습 · 1바퀴 · 오타·악센트 고쳐서 다시 정답', '+1', '(점수 없이 2바퀴로)'],
                    ['쓰기 복습 · 내가 쓴 <b>그 유의어 낱말</b>에도 덤', '+1', '—'],
                    ['쓰기 복습 · 익힌 뒤 3바퀴에서', '−1.5', '−2.5'],
                    ['문법표 빈칸', '단어 점수 무관', '마스터한 표를 틀리면 마스터 해제']
                ]}
            ];
            const scoreRows = SCORE_TABLE.map(g => g.rows.map(([act, ok, no], i) => `
                <tr class="border-b border-slate-100 ${i === g.rows.length - 1 ? 'border-b-2 border-b-slate-200' : ''}">
                    ${i === 0 ? `<td rowspan="${g.rows.length}" class="py-2.5 px-3 align-middle border-r border-slate-200"><span class="px-2 py-1 rounded-lg text-[11px] font-black border ${g.color} whitespace-nowrap">${g.group}</span></td>` : ''}
                    <td class="py-2.5 px-3 font-bold text-slate-700">${act}</td>
                    <!-- 맞혀도 마이너스인 칸이 있다 (쓰기 복습 3바퀴) → 값이 마이너스면 빨갛게 -->
                    <td class="py-2.5 px-3 font-black whitespace-nowrap ${/^[−-]/.test(ok) ? 'text-rose-500' : 'text-emerald-600'}">${ok}</td>
                    <td class="py-2.5 px-3 font-black text-rose-500 whitespace-nowrap">${no}</td>
                </tr>`).join('')).join('');

            const manualRows = [
                ['⭐ 별표 1번 클릭', '−5점 (약점)'],
                ['⭐ 별표 2번 클릭', '−8점 (치명적 약점)'],
                ['⭐ 별표 3번 클릭', '0점 (해제)'],
                ['✅ 마스터 1번 클릭', '+5점 (마스터)'],
                ['✅ 마스터 2번 클릭', '+8점 (완벽)'],
                ['✅ 마스터 3번 클릭', '0점 (해제)']
            ].map(([act, res]) => `
                <tr class="border-b border-slate-100 last:border-0">
                    <td class="py-2.5 px-3 font-bold text-slate-700">${act}</td>
                    <td class="py-2.5 px-3 font-semibold text-slate-600">${res}</td>
                </tr>`).join('');

            // [냐냐 요청] 단어 설명과 문법 설명을 아예 갈라서 탭으로 본다.
            //   한 두루마리에 다 이어 붙여 놓으니 문법 규칙을 찾으려면 한참 내려야 했다.
            const wordHtml = `
            <div class="space-y-2">
                <p class="text-sm text-slate-600 font-semibold leading-relaxed">
                    모든 단어는 <b class="text-violet-600">점수 하나(−10 ~ +10)</b>로 관리돼요.
                    맞히면 오르고 틀리면 내려가요. 점수에 따라 등급이 자동으로 바뀌어요.
                </p>
            </div>

            <div class="bg-slate-50 rounded-2xl border border-slate-200 p-4 space-y-3">
                <h4 class="text-sm font-black text-slate-800 flex items-center gap-2"><i class="fa-solid fa-layer-group text-violet-500"></i> 등급 5단계</h4>
                <table class="w-full text-xs"><tbody>${gradeRows}</tbody></table>
                <p class="text-[11px] text-slate-500 font-semibold leading-relaxed pt-1">
                    ⚠️ <b>마스터·완벽은 점수만으로는 안 돼요.</b> <b class="text-violet-600">주관식으로 한 번은 맞히거나 첨삭에서 한 번은 제대로 써야</b> 마스터가 열려요.
                    (미니게임만 돌려서는 마스터를 못 뚫습니다)
                </p>
            </div>

            <div class="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
                <h4 class="text-sm font-black text-slate-800 flex items-center gap-2"><i class="fa-solid fa-calculator text-indigo-500"></i> 활동별 점수</h4>
                <table class="w-full text-xs">
                    <thead>
                        <tr class="border-b-2 border-slate-200 text-[11px] text-slate-400 font-black uppercase">
                            <th class="py-2 px-3 text-left">구분</th>
                            <th class="py-2 px-3 text-left">활동</th>
                            <th class="py-2 px-3 text-left">정답</th>
                            <th class="py-2 px-3 text-left">오답</th>
                        </tr>
                    </thead>
                    <tbody>${scoreRows}</tbody>
                </table>
                <p class="text-[11px] text-slate-500 font-semibold leading-relaxed">
                    <b>첨삭의 잣대는 하나예요 — 내가 쓴 그 낱말이 고친 문장에 그대로 살아남았나.</b>
                    살아남았으면 제대로 쓴 것(+2), 고쳐졌으면 점수 없음(0), 철자를 틀린 것만 −2예요.
                    고쳐진 걸 −2로 치지 않는 건 <b>낱말은 아는데 자리를 잘못 쓴 것</b>일 때가 많아서예요.
                    점수가 이상하면 첨삭 결과에서 <b>↺ 를 눌러 점수를 직접 바꾸면</b> 돼요 — <b>+2 → 0 → −2</b> 로 돌아요.
                    줄은 점수순으로 놓이고, 점수를 바꿔도 자리는 그대로예요.
                </p>
            </div>

            <div class="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
                <h4 class="text-sm font-black text-slate-800 flex items-center gap-2"><i class="fa-solid fa-hand-pointer text-amber-500"></i> 직접 누르는 버튼</h4>
                <table class="w-full text-xs"><tbody>${manualRows}</tbody></table>
            </div>`;

            // ── 여기부터 문법 탭 ──────────────────────────────────
            const grammarHtml = `
            <!-- [냐냐 요청] 문법표 점수 규칙 -->
            <div class="bg-[#eef5fb] rounded-2xl border border-[#c3d9ec] p-4 space-y-3">
                <h4 class="text-sm font-black text-[#2c5578] flex items-center gap-2"><i class="fa-solid fa-book-open text-[#5896cb]"></i> 문법표 점수</h4>
                <p class="text-[11px] text-[#2c5578] font-semibold leading-relaxed">
                    문법·개념 노트도 <b>단어와 똑같은 −10 ~ +10 점수·등급 5단계</b>를 써요.
                </p>
                <!-- [냐냐 요청] 등급 표를 문법 탭에도 넣는다 — 몇 점이 마스터인지 여기서 바로 보이게 -->
                <table class="w-full text-xs bg-white rounded-xl overflow-hidden"><tbody>${gradeRowsGrammar}</tbody></table>
                <p class="text-[11px] text-[#2c5578] font-semibold leading-relaxed">
                    <b>약점(−5 이하)</b>이 되면 문법 탭의 약점 필터에 걸리고,
                    AI 번역 미션에서 <b>약점 문법만 골라 출제</b>할 수 있어요.
                </p>
                <table class="w-full text-xs bg-white rounded-xl overflow-hidden">
                    <thead>
                        <tr class="border-b-2 border-slate-200 text-[11px] text-slate-400 font-black uppercase">
                            <th class="py-2 px-3 text-left">활동</th>
                            <th class="py-2 px-3 text-left">점수</th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr class="border-b border-slate-100"><td class="py-2 px-3 font-black text-slate-700">문법표 빈칸 <b>다 맞음</b> (100%)</td><td class="py-2 px-3 font-black text-emerald-600">+2</td></tr>
                        <tr class="border-b border-slate-100"><td class="py-2 px-3 font-bold text-slate-600">빈칸 90% / 80%</td><td class="py-2 px-3 font-bold text-emerald-600">+1.3 / +0.7</td></tr>
                        <tr class="border-b border-slate-100"><td class="py-2 px-3 font-bold text-slate-600">빈칸 <b>70%</b></td><td class="py-2 px-3 font-bold text-slate-400">0 (본전)</td></tr>
                        <tr class="border-b border-slate-100"><td class="py-2 px-3 font-bold text-slate-600">빈칸 60% / 40% 이하</td><td class="py-2 px-3 font-bold text-rose-500">−0.7 / −2</td></tr>
                        <tr class="border-b border-slate-100"><td class="py-2 px-3 font-black text-slate-700">첨삭에서 <b>그 문법을 제대로 씀</b><br><span class="text-[10px] font-semibold text-slate-400">한→스 랜덤 미션 · 관용구 미션 · 질문에 답하기 · 스→한 자유 작문</span></td><td class="py-2 px-3 font-black text-emerald-600">+1</td></tr>
                        <tr class="border-b border-slate-100 bg-amber-50/60"><td class="py-2 px-3 font-black text-slate-700">한 문법이 <b>하루에 받는 플러스</b>는 여기까지<br><span class="text-[10px] font-semibold text-slate-400">빈칸이든 첨삭이든 한 주머니로 세요 · 마이너스는 상한 없음</span></td><td class="py-2 px-3 font-black text-amber-600">+2</td></tr>
                        <tr class="border-b border-slate-100"><td class="py-2 px-3 font-bold text-slate-600">번역에서 그 문법을 <b>틀리게 씀</b></td><td class="py-2 px-3 font-black text-rose-500">−2</td></tr>
                        <tr class="border-b border-slate-100"><td class="py-2 px-3 font-bold text-slate-600">그 문법을 안 쓰고 번역 — 문장은 맞음</td><td class="py-2 px-3 font-bold text-slate-400">0</td></tr>
                        <tr><td class="py-2 px-3 font-bold text-slate-600">그 문법을 안 쓰고 번역 — 문장도 틀림</td><td class="py-2 px-3 font-black text-rose-500">−2</td></tr>
                    </tbody>
                </table>
                <p class="text-[11px] text-[#2c5578] font-semibold leading-relaxed pt-1">
                    빈칸은 <b>표 하나 풀 때 한 번만</b> 반영돼요 (칸마다가 아니라 정답률로).
                    정답률 70%가 본전이고, 그보다 잘하면 오르고 못하면 내려가요.
                </p>
                <p class="text-[11px] text-[#2c5578] font-semibold leading-relaxed">
                    ⚠️ <b>문법표도 점수만으로는 마스터가 안 돼요.</b>
                    <b class="text-[#5896cb]">번역 미션에서 그 문법을 한 번이라도 제대로 써야</b> 마스터가 열려요.
                    (빈칸만 반복해서는 '외운 것'이지 '쓸 줄 아는 것'은 아니니까요)
                </p>
                <p class="text-[11px] text-slate-500 font-semibold leading-relaxed">
                    번역에서 <b>단어를 틀려도 문법표 점수는 안 깎여요.</b> 문법이 맞았으면 문법은 맞은 거예요.
                    단어 점수는 <b>단어대로 따로</b> 붙어요 — 철자를 제대로 쓴 단어는 +2, 틀리게 쓴 단어는 −2,
                    <b>철자는 맞는데 활용·성수를 틀린 낱말은 0점</b>이에요.
                </p>
            </div>

            <!-- [냐냐 요청] 문법 곡선이 언제 움직이나 — 단어와 다른 데가 있어서 따로 적는다 -->
            <div class="bg-[#eef5fb] rounded-2xl border border-[#c3d9ec] p-4 space-y-3">
                <h4 class="text-sm font-black text-[#2c5578] flex items-center gap-2"><i class="fa-solid fa-rotate text-[#5896cb]"></i> 문법 망각곡선</h4>
                <p class="text-[11px] text-[#2c5578] font-semibold leading-relaxed">
                    문법도 <b>단어와 같은 주기</b>(1·3·7·14·30일)로 다시 만나요. 다만 복습 방법이 빈칸이 아니라
                    <b>AI가 만든 한국어 문장을 내가 번역하기</b>예요. 복습 탭의 <b>📋 문법</b> 버튼으로 시작해요.
                </p>
                <table class="w-full text-xs bg-white rounded-xl overflow-hidden">
                    <thead>
                        <tr class="border-b-2 border-slate-200 text-[11px] text-slate-400 font-black uppercase">
                            <th class="py-2 px-3 text-left">언제</th>
                            <th class="py-2 px-3 text-left">단어</th>
                            <th class="py-2 px-3 text-left">문법</th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr class="border-b border-slate-100"><td class="py-2 px-3 font-black text-slate-700">곡선에 <b>들어오기</b></td><td class="py-2 px-3 font-bold text-slate-600">어디서 틀리든</td><td class="py-2 px-3 font-bold text-slate-600">어디서 틀리든</td></tr>
                        <tr class="border-b border-slate-100"><td class="py-2 px-3 font-black text-slate-700">한 칸 <b>앞으로</b></td><td class="py-2 px-3 font-bold text-emerald-600">복습에서만</td><td class="py-2 px-3 font-bold text-emerald-600">복습 + 첨삭에서 <b>오늘 차례</b>를 제대로 썼을 때</td></tr>
                        <tr><td class="py-2 px-3 font-black text-slate-700">한 칸 <b>뒤로</b></td><td class="py-2 px-3 font-bold text-rose-500">어디서 틀리든</td><td class="py-2 px-3 font-bold text-rose-500">어디서 틀리든</td></tr>
                    </tbody>
                </table>
                <p class="text-[11px] text-[#2c5578] font-semibold leading-relaxed">
                    <b>앞으로 가는 것만 단어와 달라요.</b> 어느 첨삭 탭에서든 <b>오늘 복습할 차례인 문법</b>을 제대로 쓰면
                    그걸로 오늘 복습을 한 것으로 쳐요 — 결과 카드에 <b>🔁 오늘 복습</b> 이 붙고, 일지의 <b>복습</b>도 하나 올라가요.
                    칸 사이 간격은 날짜가 정하니까 하루에 여러 번 써도 칸은 한 번만 나가요.
                    오늘 차례인 문법을 첨삭에서 <b>틀리게</b> 쓰면 <b>🔁 복습 실패</b> — 한 칸 뒤로 가고 오늘 몫은 끝나요 (단어·관용구와 같아요).
                </p>
                <p class="text-[11px] text-slate-500 font-semibold leading-relaxed">
                    오늘 차례가 <b>아닌</b> 문법을 첨삭에서 제대로 쓰면 <b>점수(+1)만</b> 올라가고 칸은 그대로예요.
                    문법표 빈칸은 <b>70% 미만</b>일 때 곡선에 들여놓기만 해요.
                </p>
            </div>

            <!-- [냐냐 요청] 첨삭이 '이 문장이 어느 노트를 썼나'를 어떻게 고르는지 -->
            <div class="bg-[#eef5fb] rounded-2xl border border-[#c3d9ec] p-4 space-y-3">
                <h4 class="text-sm font-black text-[#2c5578] flex items-center gap-2"><i class="fa-solid fa-wand-magic-sparkles text-[#5896cb]"></i> 어느 노트가 걸리나</h4>
                <p class="text-[11px] text-[#2c5578] font-semibold leading-relaxed">
                    첨삭은 <b>노트 제목이 아니라 노트에 적힌 것</b>을 읽고 판단해요. 노트마다 한 줄씩
                    <b>표 제목 + 내가 쓴 설명(400자까지) + 표 안의 스페인어</b>가 넘어가요. 제목이 넓어도(예: '위치를 나타내는 표현'
                    인데 내용은 al/del 축약) 적어둔 내용이 좁으면 엉뚱한 문장에 안 걸려요.
                    <b>판정이 어긋나면 노트를 고치면 돼요</b> — 특히 <b>표 제목</b>이 그 표가 뭘 다루는지 말해주는 유일한 줄이라,
                    비어 있으면 문법 탭 위에 노란 줄로 알려줘요.
                </p>
                <p class="text-[11px] text-[#2c5578] font-semibold leading-relaxed">
                    <b>동사 꼴은 노트와 상관없이 앱이 직접 잡아요.</b> 내 단어장의 동사 활용표를 보고 문장이 쓴 꼴을
                    알아내서(현재분사·과거분사·각 시제), 그 꼴을 가르치는 노트를 제목으로 찾아 같이 짚어요.
                    <b>현재진행(estar+현재분사)</b>과 <b>현재완료(haber+과거분사)</b>처럼 두 조각짜리는 조각이 다 있을 때만요.
                    AI는 한 문장이 노트 둘을 동시에 쓰면 하나만 고르는 버릇이 있어서, 그 자리를 앱이 메워요.
                </p>
                <p class="text-[11px] text-[#2c5578] font-semibold leading-relaxed">
                    그리고 AI는 노트를 짚을 때마다 <b>문장의 어느 조각 때문인지</b>를 같이 대야 해요. 그 조각이 내 문장에도
                    고친 문장에도 없으면 <b>그 노트는 통째로 버려요</b> — 점수도 곡선도 안 움직여요.
                    첨삭 결과의 문법 줄 아래 <b>'근거 · …'</b>가 그거예요. 이상한 근거가 보이면 그 판정이 틀린 거니
                    <b>해제 버튼</b>으로 되돌리면 돼요.
                </p>
            </div>`;

            // ── 다시 단어 탭 (복습·채점 규칙은 단어 이야기) ──────────
            const wordHtml2 = `
            <div class="bg-violet-50 rounded-2xl border border-violet-200 p-4 space-y-3">
                <h4 class="text-sm font-black text-violet-800 flex items-center gap-2"><i class="fa-solid fa-rotate text-violet-500"></i> 오늘의 복습 — 어떤 단어가 뽑히나요?</h4>
                <p class="text-xs text-violet-900 font-semibold leading-relaxed">
                    <b>틀린 적 있고 아직 마스터 안 한 단어</b>가 망각곡선에 따라 올라와요.
                    헤더의 <b>📖 복습</b> 버튼을 누르면 <b>쓰기 복습</b>으로 진행해요 (몇 번에 나눠서 할지 고르고, <b>한 번에 몇 개씩</b>인지는 그 창의 톱니바퀴에서 바꿀 수 있어요 — 기본 100개):
                    먼저 <b>가린 채 1번</b> 써서 아는지 확인하고(맞히면 여기서 끝),
                    틀린 것만 <b>보면서 2번</b> 쓴 다음 <b>순서를 섞어 다시 한 번</b> 확인해요.
                    ${/* [냐냐 지적] 예전 문구가 실제와 달랐다 (2026-09-22) — "중간에 그만두면 안 한 걸로
                         남아요" 라고 적혀 있었는데, 실제로는 문제를 푸는 그 자리에서 반영된다.
                         냐냐님이 "귀찮아서 그냥 꺼도 인정되는 게 마음에 걸렸다" 고 하셔서 사실대로 고친다. */''}
                    <b>망각곡선은 문제를 푸는 그 자리에서</b> 움직여요 — 1바퀴에 맞히면 한 칸 앞으로,
                    틀리면 한 칸 뒤로 가고 오늘 줄에서 빠져요 (틀린 건 곡선이 0칸으로 내려가 <b>내일 다시</b> 나와요).
                    그래서 <b>중간에 그만둬도 이미 푼 것은 그대로 인정</b>되고, 안 푼 것만 오늘 줄에 남아요.
                    3바퀴는 점수만 조금 달라져요 — 익혀서 맞히면 −1.5, 끝내 틀리면 −2.5.
                </p>
                <table class="w-full text-xs bg-white rounded-xl overflow-hidden">
                    <thead>
                        <tr class="border-b-2 border-violet-100 text-[11px] text-violet-400 font-black uppercase">
                            <th class="py-2 px-3 text-left">단계</th>
                            <th class="py-2 px-3 text-left">언제 뜨나</th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr class="border-b border-slate-100"><td class="py-2 px-3 font-black text-slate-700">1단계</td><td class="py-2 px-3 text-slate-600 font-semibold">틀린 날로부터 <b>1일</b> 뒤</td></tr>
                        <tr class="border-b border-slate-100"><td class="py-2 px-3 font-black text-slate-700">2단계</td><td class="py-2 px-3 text-slate-600 font-semibold">복습한 날로부터 <b>3일</b> 뒤</td></tr>
                        <tr class="border-b border-slate-100"><td class="py-2 px-3 font-black text-slate-700">3단계</td><td class="py-2 px-3 text-slate-600 font-semibold">복습한 날로부터 <b>7일</b> 뒤</td></tr>
                        <tr class="border-b border-slate-100"><td class="py-2 px-3 font-black text-slate-700">4단계</td><td class="py-2 px-3 text-slate-600 font-semibold">복습한 날로부터 <b>14일</b> 뒤</td></tr>
                        <tr class="border-b border-slate-100"><td class="py-2 px-3 font-black text-slate-700">5단계</td><td class="py-2 px-3 text-slate-600 font-semibold">복습한 날로부터 <b>30일</b> 뒤</td></tr>
                        <tr><td class="py-2 px-3 font-black text-emerald-600">졸업</td><td class="py-2 px-3 text-emerald-700 font-semibold">5단계까지 마치면 더 안 떠요 🎓</td></tr>
                    </tbody>
                </table>
                <ul class="text-xs text-violet-900 font-semibold leading-relaxed space-y-1.5 pt-1">
                    <li>• <b>틀린 당일</b>은 뜨지 않아요. 다음 날부터 시작해요.</li>
                    <li>• <b>놓쳐도 사라지지 않아요.</b> 복습일이 지나면 할 때까지 계속 떠요.</li>
                    <li>• 밀린 단어도 <b>하루에 한 번만</b> 떠요. (한 번 하면 그날은 빠짐)</li>
                    <li>• <b>곡선에 들어오는 건 어디서 틀리든</b>이에요 — 퀴즈·게임·복습·첨삭 어디든요.</li>
                    <li>• <b>한 칸 뒤로</b>도 어디서 틀리든 가요. 4단계에서 틀리면 3단계(7일 뒤)로, 처음부터 다시 하진 않아요.
                        같은 단어를 하루에 여러 번 틀려도 <b>한 칸만</b> 내려가요.</li>
                    <li>• <b>한 칸 앞으로 가는 건 '오늘의 복습'을 해냈을 때뿐이에요.</b>
                        퀴즈나 첨삭에서 잘 썼다고 나가지 않아요 — 그건 <b>점수만</b> 올려줘요.
                        <span class="text-slate-500">복습하라고 뜬 그 단어를 실제로 해냈을 때만 다음 칸으로 갑니다.</span></li>
                    <li>• 단어 빈칸에서 <b>관용구·예문 칸만</b> 틀린 건 복습 대상이 안 돼요. (뜻·철자·동사변형만 해당)</li>
                    <li>• <b>관용구를 틀리면 관용구 곡선만</b> 움직여요. 단어 곡선은 그대로고, <b>점수만</b> 그 단어에 −2 로 붙어요.
                        <span class="text-slate-500">점수는 단어 하나로 모으고, '언제 다시 볼지'만 표현마다 따로 셈해요.</span></li>
                    <li>• 그날 복습을 다 끝내면 버튼이 <b>회색 '완료 ✓'</b>로 바뀌어요.</li>
                </ul>
            </div>

            <div class="bg-indigo-50 rounded-2xl border border-indigo-200 p-4 space-y-3">
                <h4 class="text-sm font-black text-indigo-800 flex items-center gap-2"><i class="fa-solid fa-spell-check text-indigo-500"></i> 스페인어를 직접 쓰는 채점 — 퀴즈 주관식 · 쓰기 복습 1바퀴</h4>
                <p class="text-xs text-indigo-900 font-semibold leading-relaxed">
                    두 곳은 <b>똑같은 규칙</b>으로 채점해요. 뜻만 보고 스페인어를 떠올려 쓰는 같은 행위니까요.
                </p>
                <table class="w-full text-xs bg-white rounded-xl overflow-hidden">
                    <thead>
                        <tr class="border-b-2 border-indigo-100 text-[11px] text-indigo-400 font-black uppercase">
                            <th class="py-2 px-3 text-left">이렇게 쓰면</th>
                            <th class="py-2 px-3 text-left">이렇게 돼요</th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr class="border-b border-slate-100"><td class="py-2 px-3 font-black text-slate-700 whitespace-nowrap">그대로 정답</td><td class="py-2 px-3 text-slate-600 font-semibold">바로 통과 (AI도 안 불러요)</td></tr>
                        <tr class="border-b border-slate-100"><td class="py-2 px-3 font-black text-slate-700 whitespace-nowrap">유의어</td><td class="py-2 px-3 text-slate-600 font-semibold">"그것도 같은 뜻이에요" + <b>앞글자 힌트</b> → 한 번 더</td></tr>
                        <tr class="border-b border-slate-100"><td class="py-2 px-3 font-black text-slate-700 whitespace-nowrap">철자 오타</td><td class="py-2 px-3 text-slate-600 font-semibold">3글자 차이까지 → 한 번 더</td></tr>
                        <tr class="border-b border-slate-100"><td class="py-2 px-3 font-black text-slate-700 whitespace-nowrap">악센트만 틀림</td><td class="py-2 px-3 text-slate-600 font-semibold">그냥 안 넘어가요 → 한 번 더 <span class="text-slate-400">(esta/está 처럼 뜻이 갈려요)</span></td></tr>
                        <tr><td class="py-2 px-3 font-black text-slate-700 whitespace-nowrap">아예 틀림</td><td class="py-2 px-3 text-slate-600 font-semibold">오답. 왜 틀렸는지 짚어줘요</td></tr>
                    </tbody>
                </table>
                <ul class="text-xs text-indigo-900 font-semibold leading-relaxed space-y-1.5">
                    <li>• <b>봐주는 건 이유마다 한 번씩.</b> 유의어를 알려줘서 제 단어를 떠올렸는데 철자를 흘렸다면 그건 새로운 실수라 <b>한 번 더</b> 기회를 줘요. 같은 이유로 두 번은 안 봐줘요.</li>
                    <li>• <b>오타·악센트를 고쳐서 맞히면 +1</b>, 유의어만 거쳤으면 <b>+2</b>. 오타가 한 번이라도 끼면 +1이에요.</li>
                    <li>• 틀렸을 때는 세 갈래로 알려줘요 — <b>철자면</b> 틀린 자리만 빨갛게, <b>다른 진짜 단어면</b> 그 단어의 뜻을, <b>없는 단어면</b> 없다고요.</li>
                    <li>• <b>안 써도 되는 것</b>: 대괄호 자리표시자(<span class="text-slate-500">antes de [명사/동사원형]</span>), 한글, 관사(el·la·el/la), 문장부호(¿ ? ¡ !).</li>
                    <li>• <b>악센트는 어디서든 봅니다</b> — 퀴즈(주관식·동사 활용형)·쓰기 복습·단어 빈칸·문법표 빈칸·미니게임 전부요.
                        <span class="text-slate-500">esta/está 처럼 뜻이 갈리기도 하고, vosotros(-áis)나 부정과거(-é/-ó)는 악센트가 곧 그 형태거든요.</span>
                        틀리면 어디가 다른지 <b>글자에 표시</b>해 줘요.</li>
                </ul>
            </div>

            <div class="bg-slate-50 rounded-2xl border border-slate-200 p-4 space-y-2">
                <h4 class="text-sm font-black text-slate-800 flex items-center gap-2"><i class="fa-solid fa-percent text-teal-500"></i> 정답률 배지</h4>
                <p class="text-xs text-slate-600 font-semibold leading-relaxed">
                    카드에 뜨는 <b>%</b> 배지는 <b>시도 3회 이상</b>일 때만 보여요. 최근 실력만 반영하려고 <b>한 달마다 초기화</b>됩니다.
                </p>
            </div>`;


            //   [냐냐 요청] 관용구 탭 (2026-09-15). 등급선은 단어와 똑같으니 그 표를 그대로 쓴다.
            const idiomHtml = `
            <div class="bg-violet-50/60 rounded-2xl border border-violet-200 p-4 space-y-2">
                <h4 class="text-sm font-black text-slate-800 flex items-center gap-2"><i class="fa-solid fa-quote-left text-violet-500"></i> 관용구 점수</h4>
                <p class="text-xs text-slate-600 font-semibold leading-relaxed">
                    관용구는 <b>표현마다 제 점수</b>를 갖습니다. 주인 단어와 섞이지 않아요 —
                    <b>centro comercial</b> 을 맞힌 게 <b>comercial</b> 을 안다는 뜻은 아니니까요.
                </p>
                <p class="text-xs text-slate-600 font-semibold leading-relaxed">
                    점수 폭·등급선·마스터 조건은 <b>단어와 똑같습니다</b>. 마스터·완벽은
                    <b>직접 써서 맞힌 적</b>이 있어야 열리는데, 관용구에서는 <b>쓰기 복습</b>과
                    <b>주관식 퀴즈</b>가 그 자리예요.
                </p>
            </div>

            <div class="bg-slate-50 rounded-2xl border border-slate-200 p-4 space-y-2">
                <h4 class="text-sm font-black text-slate-800 flex items-center gap-2"><i class="fa-solid fa-plus-minus text-violet-500"></i> 점수가 오르내리는 곳</h4>
                <ul class="text-xs text-slate-600 font-semibold leading-relaxed space-y-1 list-disc pl-4">
                    <li><b>쓰기 복습</b> — 맞히면 오르고 틀리면 내려요 (단어와 같은 값)</li>
                    <li><b>퀴즈</b> — 관용구 문제(객관식·주관식) 맞히면 오르고 틀리면 −2</li>
                    <li><b>미니게임</b> — 행맨에서 관용구가 나오면 반영돼요</li>
                </ul>
                <p class="text-[11px] text-slate-400 font-semibold">
                    지금까지 단어에 쌓인 점수는 그대로 둡니다 — 지난 것 중 어느 몫이 관용구였는지 알 수 없어서요.
                    관용구는 0 부터 새로 쌓여요.
                </p>
            </div>

            <div class="bg-slate-50 rounded-2xl border border-slate-200 p-4 space-y-2">
                <h4 class="text-sm font-black text-slate-800 flex items-center gap-2"><i class="fa-solid fa-rotate text-amber-500"></i> 망각곡선 · 사전</h4>
                <ul class="text-xs text-slate-600 font-semibold leading-relaxed space-y-1 list-disc pl-4">
                    <li>관용구는 <b>제 망각곡선</b>을 따로 돕니다 (1·3·7·14·30일). 단어 곡선과 별개예요</li>
                    <li>헤더 복습 칸의 <b>단어·관용구</b> 버튼 하나로 들어가요 (숫자가 '단어 · 관용구' 로 따로 보여요).
                        열린 창에서 <b>📖 단어 / 📘 관용구</b> 를 골라 쓰기로 풀고(처음엔 둘 다), 창 맨 아래 <b>'관용구는 문장으로 연습하기'</b> 로 관용구 미션을 할 수도 있어요</li>
                    <li>문법처럼 <b>첨삭에서 오늘 차례인 관용구를 제대로 쓰면</b> 그걸로 오늘 복습을 한 것으로 쳐요 —
                        한 칸 앞으로, <b>🔁 오늘 복습</b> 뱃지, 일지 복습 +1. 오늘 차례가 아니면 점수만 붙어요.
                        오늘 차례인데 <b>틀리게</b> 쓰면 <b>🔁 복습 실패</b> — 한 칸 뒤로, 오늘 몫은 끝</li>
                    <li><b>📘 관용구 미션</b>에서 '오늘 복습할 관용구 먼저' 를 켜두면 오늘 몫부터 문장으로 나와요.
                        안 쓰고 다른 말로 옮기면 오늘 몫에 남아서 뒤에 다시 나와요</li>
                    <li>단어장에서 <b>📘 관용구</b> 를 누르면 표현만 모아 볼 수 있어요 (페이지 넘기기 옆)</li>
                    <li>등록은 따로 없습니다 — <b>단어에 적어둔 관용구</b>를 그대로 가져와요</li>
                </ul>
            </div>

            <div class="bg-slate-50 rounded-2xl border border-slate-200 p-4 space-y-2">
                <h4 class="text-sm font-black text-slate-800 flex items-center gap-2"><i class="fa-solid fa-layer-group text-emerald-500"></i> 등급</h4>
                <p class="text-[11px] text-slate-500 font-semibold leading-relaxed">단어·문법과 같은 구간을 씁니다.</p>
                <table class="w-full text-xs bg-white rounded-xl overflow-hidden"><tbody>${buildGradeRows('자주 틀리는 표현')}</tbody></table>
            </div>`;

            // [냐냐 요청] 🏷️ 표시 — 화면에 나오는 줄임 표시를 한곳에 (2026-10-07)
            //   동그라미는 '(역)' 글자를 그대로 적으면 markMeaningMarks 가 화면에서 그려준다.
            const legendRows = (rows) => rows.map(([k, v]) => `
                <tr class="border-b border-slate-100 last:border-0">
                    <td class="py-2 px-3 text-sm font-black text-slate-700 whitespace-nowrap">${k}</td>
                    <td class="py-2 px-3 text-slate-500 font-semibold">${v}</td>
                </tr>`).join('');
            const legendBox = (icon, title, sub, rows) => `
            <div class="bg-slate-50 rounded-2xl border border-slate-200 p-4 space-y-2">
                <h4 class="text-sm font-black text-slate-800 flex items-center gap-2">${icon} ${title}</h4>
                ${sub ? `<p class="text-[11px] text-slate-500 font-semibold leading-relaxed">${sub}</p>` : ''}
                <table class="w-full text-xs bg-white rounded-xl overflow-hidden"><tbody>${legendRows(rows)}</tbody></table>
            </div>`;
            const markHtml =
                legendBox('<i class="fa-regular fa-circle text-violet-500"></i>', '뜻 앞 동그라미', '그 뜻 하나에만 붙어요. 한 뜻에 둘이 붙기도 해요 — (남)(속)', [
                    ['(역)', '역구조동사로 쓰는 뜻 — <i>me gusta</i> 처럼 간접목적대명사 + 동사 + 주어'],
                    ['(남)', '중남미에서만 쓰는 뜻'],
                    ['(스)', '스페인에서만 쓰는 뜻'],
                    ['(구)', '구어 — 말할 때 쓰는 편한 말'],
                    ['(속)', '속어 — 거친 말·욕·성적인 말']
                ]) +
                legendBox('<i class="fa-solid fa-tag text-sky-500"></i>', '품사 약자', '', [
                    ['n.', '명사'], ['v.', '동사'], ['adj.', '형용사'], ['adv.', '부사'], ['prep.', '전치사'],
                    ['conj.', '접속사'], ['pron.', '대명사'], ['int.', '의문사'], ['phr.', '구문'], ['m. / f.', '남성 / 여성 (명사)']
                ]) +
                legendBox('<i class="fa-solid fa-robot text-amber-500"></i>', '첨삭 결과 카드', '', [
                    ['🔁 오늘 복습', '오늘 차례였던 것을 제대로 써서 복습으로 쳤어요 (한 칸 앞으로)'],
                    ['🔁 복습 실패', '오늘 차례였던 단어를 철자 틀리게 써서 복습 실패로 쳤어요 (한 칸 뒤로)'],
                    ['<i class="fa-solid fa-rotate-left text-slate-400"></i>', '점수 바꾸기 — 누를 때마다 + → 0 → −2'],
                    ['보라색 줄', '손으로 바꾸거나 직접 더한 점수 (AI 가 매긴 원래 평가와 갈라 보여요)'],
                    ['<i class="fa-solid fa-lock text-slate-300"></i>', '새로고침 전 카드를 되살렸는데, 그 사이 다른 곳에서 점수가 바뀐 줄 — 여기서는 못 고쳐요']
                ]);

            //   [냐냐 요청] ⌨️ 자판 — 영어 자판으로 칠 때 스페인 기호가 나오는 자리 (2026-12-02)
            //   ⚠️ js/es-keys.js 의 ES_SYMBOLS · altBracket 을 바꾸면 여기도 같이 고친다.
            const keyCap = (k) => `<span class="inline-block min-w-[1.6rem] text-center px-1.5 py-0.5 rounded-md border border-slate-300 bg-white shadow-[0_1px_0_#cbd5e1] font-mono text-[11px] text-slate-700">${k}</span>`;
            const keysHtml =
                `<p class="text-[11px] text-slate-500 font-semibold leading-relaxed px-1">PC 에서 <b>한/영을 영어로</b> 두고 칠 때만 바뀌어요 (실제 스페인어 자판 자리). 폰은 폰 자판 그대로, 비밀번호·API 키 칸은 안 바뀌어요.</p>` +
                legendBox('<i class="fa-solid fa-star text-violet-500"></i>', '자주 쓰는 것', '', [
                    ['ñ / Ñ', `${keyCap(';')} (L 오른쪽) · Shift 같이`],
                    ['á é í ó ú', `${keyCap("'")} (ñ 오른쪽) 누른 뒤 모음`],
                    ['ü', `Shift + ${keyCap("'")} 누른 뒤 u`],
                    ['¡ / ¿', `${keyCap('=')} (백스페이스 왼쪽) · Shift 같이`],
                    ["' (작은따옴표)", `${keyCap('-')} (0 오른쪽)`],
                    ['?', `Shift + ${keyCap('-')} · 또는 원래처럼 Shift + ${keyCap('/')}`],
                    ['~', `원래처럼 Shift + ${keyCap('`')} (1 왼쪽)`],
                    ['[ ]', `<b>Alt</b> + ${keyCap('[')} ${keyCap(']')} — 노트의 [사람] 같은 자리표시`],
                    ['{ }', `<b>Alt</b> + Shift + ${keyCap('[')} ${keyCap(']')}`]
                ]) +
                legendBox('<i class="fa-solid fa-keyboard text-sky-500"></i>', '나머지 자리', '그냥 누를 때 → Shift 같이 누를 때', [
                    [keyCap('/'), '- → ? (원래 그대로)'],
                    [keyCap(','), ', → ;'],
                    [keyCap('.'), '. → :'],
                    [keyCap('['), '` → ^'],
                    [keyCap(']'), '+ → *'],
                    [keyCap('\\'), 'ç → Ç'],
                    [keyCap('`'), 'º → ~ (원래 그대로)'],
                    [keyCap('2'), '2 → "'],
                    [keyCap('3'), '3 → ·'],
                    [keyCap('6'), '6 → &'],
                    [keyCap('7'), '7 → /'],
                    [keyCap('8') + ' ' + keyCap('9'), '8 9 → ( )'],
                    [keyCap('0'), '0 → =']
                ]);

            const tabBtn = (key, label, icon) => `
                <button id="help-tab-btn-${key}" onclick="switchHelpTab('${key}')"
                    class="flex-1 py-2.5 rounded-xl text-xs font-black transition-all">${icon} ${label}</button>`;
            return `
            <div class="sticky top-0 z-10 bg-white pb-3 -mt-1 pt-1">
                <div class="grid grid-cols-5 gap-1.5 p-1 bg-slate-100 rounded-2xl border border-slate-200">
                    ${tabBtn('word', '단어', '📖')}
                    ${tabBtn('idiom', '관용구', '📘')}
                    ${tabBtn('grammar', '문법', '📋')}
                    ${tabBtn('mark', '표시', '🏷️')}
                    ${tabBtn('keys', '자판', '⌨️')}
                </div>
            </div>
            <div id="help-pane-word" class="space-y-4">${wordHtml}${wordHtml2}</div>
            <div id="help-pane-idiom" class="hidden space-y-4">${idiomHtml}</div>
            <div id="help-pane-grammar" class="hidden space-y-4">${grammarHtml}</div>
            <div id="help-pane-mark" class="hidden space-y-4">${markHtml}</div>
            <div id="help-pane-keys" class="hidden space-y-4">${keysHtml}</div>`;
        }

        // [냐냐 요청] 설명 모달의 단어 / 문법 탭 전환
        function switchHelpTab(which) {
            const on  = 'flex-1 py-2.5 rounded-xl text-xs font-black transition-all bg-white text-slate-900 shadow-sm';
            const off = 'flex-1 py-2.5 rounded-xl text-xs font-black transition-all text-slate-500 hover:text-slate-800';
            ['word', 'idiom', 'grammar', 'mark', 'keys'].forEach(key => {
                const pane = document.getElementById('help-pane-' + key);
                const btn = document.getElementById('help-tab-btn-' + key);
                if (pane) pane.classList.toggle('hidden', key !== which);
                if (btn) btn.className = (key === which) ? on : off;
            });
            const body = document.getElementById('help-modal-body');
            if (body) body.scrollTop = 0;   // 탭을 바꾸면 맨 위부터 보여준다
        }

        // ============================================================
        // [냐냐 PATCH-5배치] 유의어/반의어 칩 — 단어카드·퀴즈결과·복습 어디서나 공용
        //   유의어 = 스카이(하늘) · 반의어 = 로즈(빨강). 클릭하면 그 단어로 이동
        // ============================================================
        // 품사 영어 약자
        const POS_ABBR = { noun:'n.', verb:'v.', adjective:'adj.', adverb:'adv.', preposition:'prep.',
                           conjunction:'conj.', pronoun:'pron.', interrogative:'int.', phrase:'phr.' };

        // [냐냐 PATCH] 차이 설명을 "dormido : 완전히 잠든 상태 | adormecido : 잠들기 직전" 형태로 파싱
        //   파싱되면 단어/설명을 나눠서 보기 좋게, 안 되면 통째로 한 줄로
        function parseDifference(diff) {
            const raw = String(diff || '').trim();
            if (!raw) return null;
            const parts = raw.split('|').map(x => x.trim()).filter(Boolean);
            const rows = parts.map(part => {
                const i = part.indexOf(':');
                if (i < 0) return { word: '', desc: part };
                return { word: part.slice(0, i).trim(), desc: part.slice(i + 1).trim() };
            });
            return rows.length ? rows : null;
        }

        function buildSynonymChipsHtml(w) {
            if (!w || !Array.isArray(w.synonyms) || w.synonyms.length === 0) return '';
            const groups = { synonym: [], antonym: [] };
            w.synonyms.forEach(link => {
                const t = vocabulary.find(v => v.id === link.id);
                if (!t) return; // 삭제된 단어는 표시 안 함
                (link.type === 'antonym' ? groups.antonym : groups.synonym).push({ t, diff: link.difference || '' });
            });
            const blocks = [];
            const render = (list, kind) => {
                if (list.length === 0) return;
                const isAnt = kind === 'antonym';
                const icon = isAnt
                    ? '<i class="fa-solid fa-right-left text-[9px]"></i>'
                    : '<i class="fa-solid fa-equals text-[9px]"></i>';
                const title = isAnt ? `${icon} 반의어` : `${icon} 유의어`;
                const titleCls = isAnt ? 'text-rose-600' : 'text-sky-600';
                // [냐냐 PATCH] 테두리 없이 배경색만
                const boxCls = isAnt ? 'bg-rose-50/60' : 'bg-sky-50/60';
                const chipCls = isAnt ? 'bg-rose-100 text-rose-700 hover:bg-rose-200' : 'bg-sky-100 text-sky-700 hover:bg-sky-200';
                const items = list.map(({ t, diff }) => {
                    const abbr = POS_ABBR[t.pos] || '';
                    const rows = parseDifference(diff);
                    // [냐냐 PATCH] 차이 설명: 화살표 → · 두껍지 않게 · 단어 바로 아래 붙여서
                    // [냐냐 PATCH] 구분 기호: 화살표 대신 가운뎃점(·)으로 담백하게
                    const diffHtml = rows ? `
                        <div class="basis-full space-y-0 pl-0.5">
                            ${rows.map(r => `
                            <div class="text-[12px] text-slate-500 font-normal leading-snug">
                                <span class="${isAnt ? 'text-rose-300' : 'text-sky-300'} font-black">·</span>
                                ${r.word ? `<b class="${isAnt ? 'text-rose-600' : 'text-sky-600'} font-semibold">${escapeHtml(r.word)}</b> : ` : ''}${escapeHtml(r.desc)}
                            </div>`).join('')}
                        </div>` : '';
                    return `
                    <div class="flex flex-wrap items-baseline gap-x-1.5 gap-y-0">
                        <button type="button" onclick="event.stopPropagation(); goToWord('${t.id}')" class="px-2 py-0.5 rounded-lg text-[12px] font-black ${chipCls} transition-all">${escapeHtml(t.word)}</button>
                        ${abbr ? `<span class="text-[10px] text-slate-400 font-bold">${abbr}</span>` : ''}
                        <span class="text-[12px] text-slate-700 font-semibold">${escapeHtml(t.meaning || '')}</span>
                        ${diffHtml}
                    </div>`;
                }).join('');
                blocks.push(`
                    <div class="${boxCls} p-2.5 rounded-2xl space-y-1.5">
                        <span class="font-bold ${titleCls} block text-[10px] uppercase tracking-wider">${title}</span>
                        ${items}
                    </div>`);
            };
            render(groups.synonym, 'synonym');
            render(groups.antonym, 'antonym');
            if (blocks.length === 0) return '';
            // [냐냐 PATCH] 유의어+반의어 두 박스 간격을 좁게 통일 (h-1.5 div 이중 간격 제거)
            return `<div class="space-y-2">${blocks.join('')}</div>`;
        }

        // 칩 클릭 → 그 단어로 이동 (단어장 탭 + 검색으로 콕 집어줌)
        function goToWord(wordId) {
            const w = vocabulary.find(v => v.id === wordId);
            if (!w) { showToast("그 단어를 찾을 수 없어요", "error"); return; }

            // [냐냐 PATCH] 퀴즈/복습/게임 중이면 탭을 옮기지 않음 (진행 기록이 날아가버림)
            //   → 그 자리에서 단어 창(오버레이)만 띄우고, 닫으면 하던 거 그대로
            if (typeof activeTab !== 'undefined' && ['quiz', 'review', 'games'].includes(activeTab)) {
                //   [냐냐 요청] 보러 여는 자리라 조회창으로 (2026-09-16)
                if (typeof openWordView === 'function') openWordView(wordId);
                else if (typeof openWordModal === 'function') openWordModal(wordId);
                return;
            }

            if (typeof changeTab === 'function') changeTab('list');
            const search = document.getElementById('search-bar');
            if (search) {
                search.value = w.word;
                if (typeof handleSearchInput === 'function') handleSearchInput();
                else if (typeof renderWordList === 'function') renderWordList();
            }
            setTimeout(() => {
                const grid = document.getElementById('vocabulary-grid');
                if (grid) grid.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }, 100);
            showToast(`"${w.word}"로 이동했어요 🔗`, "info");
        }

        // ============================================================
        // [냐냐 요청] 일지의 숫자를 누르면 '무엇' 이었는지 보여준다 (2026-09-18).
        //   숫자만 세던 것에 더해, 그 날 어떤 낱말·표현·노트였는지 목록도 남긴다.
        //   ⚠️ 등록 단어·관용구는 등록일(createdAt/addedAt)로 지난 날짜까지 되짚을 수 있지만,
        //      마스터·약점·복습·연습은 남겨둔 게 없어서 **오늘부터** 쌓인다.
        //   ⚠️ 되돌림(해제)이면 그 날 목록에서도 뺀다 — 숫자와 목록이 어긋나면 안 된다.
        // ============================================================
        const DIARY_ID_FIELD = {
            'new-word': 'regWordIds', 'undo-new-word': '-regWordIds',
            'new-grammar': 'regGrammarIds', 'undo-new-grammar': '-regGrammarIds',
            'new-mastered': 'masterWordIds', 'undo-new-mastered': '-masterWordIds',
            'new-weak': 'weakWordIds', 'undo-new-weak': '-weakWordIds',
            'new-grammar-mastered': 'masterGrammarIds', 'undo-new-grammar-mastered': '-masterGrammarIds',
            'new-grammar-weak': 'weakGrammarIds', 'undo-new-grammar-weak': '-weakGrammarIds',
            'new-idiom-mastered': 'masterIdiomKeys', 'undo-new-idiom-mastered': '-masterIdiomKeys',
            'new-idiom-weak': 'weakIdiomKeys', 'undo-new-idiom-weak': '-weakIdiomKeys',
            'review': 'reviewIds', 'practice': 'practiceIds'
        };
        //   목록이 실제로 바뀌었는지 알려준다 (아래 숫자 칸이 이 답을 보고 움직인다)
        function diaryRecordId(day, type, id) {
            if (!id) return false;
            const field = DIARY_ID_FIELD[type];
            if (!field) return false;
            const remove = field[0] === '-';
            const key = remove ? field.slice(1) : field;
            const d = nyanyaDiary[day];
            if (!d) return false;
            const list = Array.isArray(d[key]) ? d[key] : [];
            const i = list.indexOf(id);
            let changed = false;
            if (remove) { if (i >= 0) { list.splice(i, 1); changed = true; } }
            else if (i < 0) { list.push(id); changed = true; }
            if (list.length) d[key] = list; else delete d[key];
            return changed;
        }

        // ============================================================
        // [냐냐 지적] "어제 풀린 걸 왜 오늘 앞에서 빼?" (2026-09-21)
        //   일지 표의 숫자는 **그 날의 순증감** 이다 — 오늘 약점이 된 것에서 오늘 약점을 벗어난 것을 뺀다.
        //   (오늘 4개가 약점이 되고, 어제까지 약점이던 3개가 풀리면 4−3=1.)
        //   숫자는 그대로 두기로 했고, 대신 **벗어난 것도 목록으로 보여준다** — 냐냐님 말씀이다.
        //   "그럼 약점에서 벗어난 단어를 보여주면 되잖아."
        //   ⚠️ 같은 날 됐다가 풀린 것은 '된 것' 목록에서 빠질 뿐, 벗어난 목록에는 안 넣는다 —
        //      그 날로 치면 아무 일도 없던 셈이라 숫자(0)와도 맞는다.
        //   ⚠️ 옛 날짜(2026-09-18 이전)는 남겨둔 목록이 없어 숫자만 있다.
        // ============================================================
        const DIARY_UNDO_FIELD = {
            'undo-new-mastered': 'unmasterWordIds', 'undo-new-weak': 'unweakWordIds',
            'undo-new-idiom-mastered': 'unmasterIdiomKeys', 'undo-new-idiom-weak': 'unweakIdiomKeys',
            'undo-new-grammar-mastered': 'unmasterGrammarIds', 'undo-new-grammar-weak': 'unweakGrammarIds'
        };

        // ============================================================
        // [냐냐 결정] 마스터·약점 칸은 **그 날의 넷팅** 이다 (2026-09-22).
        //   "그냥 약점이 풀린 거잖아" — 어제까지 약점이던 것이 오늘 풀렸으면 오늘 −1 이 맞다.
        //   예전엔 0 밑으로 안 내려가게 막아둬서, 먼저 풀린 하나가 조용히 잘리고 (0 에서 −1 이
        //   되려다 0) 그 뒤에 든 둘만 남아 2 가 됐다 — 빼기도 개수도 아닌 숫자였다.
        //   → **0 밑으로도 내려간다.** 하루 종일 풀기만 했으면 −3 이라고 적힌다.
        //   ⚠️ 등록 칸은 그대로 0 에서 멈춘다 — 옛날에 등록한 단어를 오늘 지운 것을
        //      '오늘 −1 등록' 이라고 할 수는 없다 (그 날 한 일이 아니다).
        //   ⚠️ '총 N개 활동' 을 셀 때는 음수를 0 으로 본다 (아래 showCalendarDayDetail).
        //      약점이 풀린 건 활동이 아니라 결과다 — 그 활동은 복습·첨삭으로 이미 세어져 있다.
        // ============================================================
        const DIARY_NET_COUNTERS = new Set([
            'newMasteredCount', 'newWeakCount',
            'newIdiomMasteredCount', 'newIdiomWeakCount',
            'newGrammarMasteredCount', 'newGrammarWeakCount'
        ]);

        // ============================================================
        // [냐냐 지적] 사이트 버벅임 (2026-10-26) — 쓰기 복습 한 문제에 일지 총계 세기와 달력·일지 다시 그리기가
        //   두세 번씩 바로바로 돌아서 한 번에 0.2초 가까이 멈췄다(노트북에선 더). 0.15초 모았다가 한 번만 한다.
        //   머리 줄 숫자(updateStats)도 0.25초 모아 한 번 (updateStatsSoon).
        // ============================================================
        var _diaryTotalsDirty = false, _diaryWorkTimer = null, _diaryRenderWanted = false;   // var: touchDiarySnapshot 가 이 줄보다 앞에 있다
        function scheduleDiaryWork(render) {
            if (render) _diaryRenderWanted = true;
            if (_diaryWorkTimer) return;
            _diaryWorkTimer = setTimeout(() => {
                _diaryWorkTimer = null;
                if (_diaryTotalsDirty) { _diaryTotalsDirty = false; try { diarySnapshotTotals(); } catch (e) { console.warn(e); } }
                if (_diaryRenderWanted) {
                    _diaryRenderWanted = false;
                    try { renderDiary(); } catch (e) { console.warn(e); }
                    if (typeof updateEggProgress === 'function') { try { updateEggProgress(); } catch (e) {} }
                }
            }, 150);
        }
        let _statsSoonTimer2 = null;
        function updateStatsSoon() {
            if (_statsSoonTimer2) clearTimeout(_statsSoonTimer2);
            _statsSoonTimer2 = setTimeout(() => { _statsSoonTimer2 = null; if (typeof updateStats === 'function') updateStats(); }, 250);
        }
        function logAction(type, extra, id) {
            touchDiarySnapshot();
            const today = getLocalDateString();
            const idTouched = diaryRecordId(today, type, id);
            //   오늘 된 것이 아닌데 오늘 풀렸으면 '벗어난 것' 목록에 적어둔다
            if (id && !idTouched && DIARY_UNDO_FIELD[type]) {
                const key = DIARY_UNDO_FIELD[type];
                const d = nyanyaDiary[today];
                if (d) {
                    const list = Array.isArray(d[key]) ? d[key] : [];
                    if (list.indexOf(id) < 0) list.push(id);
                    d[key] = list;
                }
            }
            if (type === 'quiz') {
                nyanyaDiary[today].quizTotal++;
                if (extra) nyanyaDiary[today].quizCorrect++;
            } else if (type === 'write') {
                // [냐냐 요청] 쓰기 복습 1바퀴 — 한 낱말당 한 번만 (건너뛴 건 안 센다)
                nyanyaDiary[today].writeTotal = (nyanyaDiary[today].writeTotal || 0) + 1;
                if (extra) nyanyaDiary[today].writeCorrect = (nyanyaDiary[today].writeCorrect || 0) + 1;
            } else if (type === 'num') {
                // [냐냐 요청] 숫자 쓰기도 정답률에 (2026-10-08) — 한 문제당 한 번, extra = 맞힌 몫(0~1)
                nyanyaDiary[today].numTotal = (nyanyaDiary[today].numTotal || 0) + 1;
                const got = typeof extra === 'number' ? extra : (extra ? 1 : 0);
                if (got) nyanyaDiary[today].numCorrect = Math.round(((nyanyaDiary[today].numCorrect || 0) + got) * 1000) / 1000;
            } else if (type === 'ai') {
                nyanyaDiary[today].aiSessions++;
            } else if (type === 'new-word') {
                nyanyaDiary[today].newWordsCount++;
            } else if (type === 'new-mastered') {
                nyanyaDiary[today].newMasteredCount++;
            } else if (type === 'new-perfect') {
                nyanyaDiary[today].newPerfectCount = (nyanyaDiary[today].newPerfectCount || 0) + 1; // [냐냐 PATCH-0배치] 오늘 새로 완벽 달성
            } else if (type === 'undo-new-perfect') {
                nyanyaDiary[today].newPerfectCount = Math.max(0, (nyanyaDiary[today].newPerfectCount || 0) - 1);
            } else if (type === 'review') {
                nyanyaDiary[today].reviewCount = (nyanyaDiary[today].reviewCount || 0) + 1; // [냐냐 PATCH] 복습 제출 1개
            } else if (type === 'practice') {
                //   [냐냐 요청] 스스로 돌린 연습 — 쓰기 · 동사변형 · 빈칸 (2026-09-18).
                //   오늘의 복습에서 푼 것만 '복습' 으로 센다. 예전 기록은 갈라지지 않아 그대로 복습에 남는다.
                nyanyaDiary[today].practiceCount = (nyanyaDiary[today].practiceCount || 0) + 1;
            } else if (type === 'game') {
                nyanyaDiary[today].gameCount = (nyanyaDiary[today].gameCount || 0) + 1; // [냐냐 PATCH] 게임 1판 완료
            } else if (type === 'new-grammar') {
                nyanyaDiary[today].newGrammarCount = (nyanyaDiary[today].newGrammarCount || 0) + 1; // [냐냐 PATCH] 문법표 등록
            } else if (type === 'new-grammar-mastered') {
                nyanyaDiary[today].newGrammarMasteredCount = (nyanyaDiary[today].newGrammarMasteredCount || 0) + 1; // [냐냐 PATCH] 문법표 마스터
            } else if (type === 'undo-new-word') {
                nyanyaDiary[today].newWordsCount = Math.max(0, (nyanyaDiary[today].newWordsCount || 0) - 1); // [냐냐 PATCH] 단어 삭제 시 오늘 등록 취소
            } else if (type === 'undo-new-mastered') {
                //   [냐냐 결정] 마스터·약점은 넷팅이라 0 밑으로도 간다 (2026-09-22)
                nyanyaDiary[today].newMasteredCount = (nyanyaDiary[today].newMasteredCount || 0) - 1;
            } else if (type === 'undo-new-grammar') {
                nyanyaDiary[today].newGrammarCount = Math.max(0, (nyanyaDiary[today].newGrammarCount || 0) - 1); // [냐냐 PATCH] 문법표 삭제
            } else if (type === 'undo-new-grammar-mastered') {
                nyanyaDiary[today].newGrammarMasteredCount = (nyanyaDiary[today].newGrammarMasteredCount || 0) - 1;
            } else {
                //   [냐냐 요청] 일지 표(등록·마스터·약점 × 단어·관용구·문법)를 채우는 새 칸들 (2026-09-17).
                //   마스터와 같은 방식 — 들어가면 +1, 빠지면 −1. 이 날부터 쌓인다.
                //   [냐냐 결정] 마스터·약점은 0 밑으로도 간다 (DIARY_NET_COUNTERS) — 넷팅이다.
                const COUNTERS = {
                    'new-weak': ['newWeakCount', 1],                 'undo-new-weak': ['newWeakCount', -1],
                    'new-idiom-mastered': ['newIdiomMasteredCount', 1], 'undo-new-idiom-mastered': ['newIdiomMasteredCount', -1],
                    'new-idiom-weak': ['newIdiomWeakCount', 1],       'undo-new-idiom-weak': ['newIdiomWeakCount', -1],
                    'new-grammar-weak': ['newGrammarWeakCount', 1],   'undo-new-grammar-weak': ['newGrammarWeakCount', -1]
                };
                const c = COUNTERS[type];
                if (c) {
                    const next = (nyanyaDiary[today][c[0]] || 0) + c[1];
                    nyanyaDiary[today][c[0]] = DIARY_NET_COUNTERS.has(c[0]) ? next : Math.max(0, next);
                }
            }
            // 'snapshot' 타입은 touchDiarySnapshot()의 총합 갱신만으로 충분함

            saveToStorage();
            scheduleDiaryWork(true);   // 달력·일지·알은 0.15초 모아 한 번 (위 [냐냐 지적] 참고)
        }

        // 학습 일지 렌더링
        //   [냐냐 요청] 따로 있던 '일일 학습 일지' 목록은 없앴다 (2026-09-04) —
        //   달력에서 오늘을 고른 것과 내용이 똑같았다. 서식은 일지 것을 달력 상세가 물려받았다.
        function renderDiary() {
            renderStreakBadge();
            renderCalendar(); // [냐냐 PATCH] 학습 달력
            const today = getLocalDateString();
            showCalendarDayDetail(calSelectedDay || today);
        }

        // ============================================================
        // [냐냐 PATCH] 학습기록 탭: 기간별 통계 + 그래프
        // ============================================================
        let currentRecordRange = '7d';

        // [냐냐 요청] 그래프 가로축 단위 — 'day' | 'week' | 'month'
        //   기간을 바꾸면 그 기간에 어울리는 단위로 자동으로 맞춘 뒤, 냐냐가 직접 바꿀 수 있다.
        //   (1년치 365개를 700px 에 넣으면 점 하나가 2px 라 막대가 안 보인다 — 그래서 기본이 '월')
        let currentRecordUnit = 'day';
        let lastRecordSpan = null;   // {start, end} — 단위만 바꿔서 다시 그릴 때 쓴다

        function defaultRecordUnit(days) {
            if (days <= 45) return 'day';
            if (days <= 190) return 'week';   // 반년까지는 주
            return 'month';
        }

        //   redraw:false 면 버튼 모양만 맞춘다 (기간을 바꿀 때 — 어차피 곧바로 다시 그리니까)
        function setRecordUnit(unit, redraw = true) {
            currentRecordUnit = unit;
            document.querySelectorAll('.record-unit-btn').forEach(btn => {
                btn.className = "record-unit-btn px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all text-slate-500";
            });
            const activeBtn = document.getElementById({ day: 'unit-btn-day', week: 'unit-btn-week', month: 'unit-btn-month' }[unit]);
            if (activeBtn) activeBtn.className = "record-unit-btn px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all bg-white text-slate-900 shadow-sm";
            if (redraw && lastRecordSpan) renderRecordsForRange(lastRecordSpan.start, lastRecordSpan.end);
        }

        // [냐냐 PATCH] 학습기록 그래프 카드 접기/펼치기
        // ============================================================
        // [냐냐 요청] DELE 가늠 — 내 수준을 A1~C2 로 보여준다
        //   DELE 는 시험이라 앱이 등급을 줄 수는 없다. 다만 CEFR 이 실제로 나누는 세 축은
        //   이 앱에 이미 다 쌓여 있어서, 그걸로 "지금 어디쯤인지" 는 가늠할 수 있다.
        //     ① 어휘 — 개수가 아니라 '어떤 단어를 아느냐'. 마스터한 단어만 AI 가 CEFR 로 분류한다
        //     ② 문법 노트 — 같은 방식. 맞게 써본 노트(점수 플러스)만 센다
        //     ③ 동사 시제 — 문법 중에서도 CEFR 이 가장 또렷하게 가르는 축이라 따로 뽑는다
        //     ④ 정답률 — 최근 30일 퀴즈. 평생 누적을 쓰면 실력이 늘어도 안 움직인다
        //   전체 수준은 셋 중 '가장 낮은 축'. 단어만 많고 접속법을 모르면 B1 이 아니다.
        //   AI 를 부르므로 하루 한 번만 자동으로 돌고, 나머지는 새로고침 버튼으로 돌린다.
        // ============================================================
        const DELE_LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
        const DELE_LEVEL_COLOR = {
            A1: 'text-slate-500',  A2: 'text-sky-600',   B1: 'text-violet-600',
            B2: 'text-indigo-600', C1: 'text-emerald-600', C2: 'text-amber-600'
        };

        // 시제 단계 — 이 단계의 시제를 절반 넘게 갖추면 그 레벨을 통과한 것으로 본다
        const DELE_TENSE_STEPS = [
            { level: 'A1', keys: ['presente'] },
            { level: 'A2', keys: ['indefinido', 'imperfecto', 'futuro', 'imperativo'] },
            { level: 'B1', keys: ['condicional', 'subjPresente'] },
            { level: 'B2', keys: ['subjImperfecto'] }
        ];
        const DELE_TENSE_LABEL = {
            presente: '직설법 현재', indefinido: '부정과거', imperfecto: '불완료과거',
            futuro: '미래', imperativo: '명령법', condicional: '조건법',
            subjPresente: '접속법 현재', subjImperfecto: '접속법 불완료과거'
        };
        const DELE_TENSE_MIN_VERBS = 3;   // 동사 3개 이상에 넣어뒀으면 '쓸 줄 안다'고 본다

        // 정답률 구간
        const DELE_ACC_STEPS = [[92, 'C2'], [85, 'C1'], [78, 'B2'], [70, 'B1'], [60, 'A2'], [0, 'A1']];

        // ============================================================
        // [냐냐 요청] 단어·문법마다 DELE(CEFR) 레벨을 붙인다 (2026-09-15).
        //   여는 창 안에만 낸다 (목록에 다 붙이면 1373줄이 빽빽해진다 — 냐냐님 결정).
        //   ⚠️ 문법은 공짜다. DELE 가늠을 낼 때 AI 에게 이미 '노트를 전부 분류하라' 고 시켜놓고
        //      레벨별 개수와 예시 3개만 받아 쓰고 있었다 — 나머지 판정을 그냥 버리던 것을 주워 담는다.
        //   ⚠️ 단어는 **등록하는 그 순간** 물어서 채운다. 카드를 펼칠 때도 없으면 한 번 더 물어본다
        //      (키가 없었거나 그때 실패한 것을 위한 그물). 한 번 물으면 단어에 적어두니 두 번 묻지 않는다.
        //      이미 있던 1372개는 2026-09-15 에 묶음으로 한 번에 채웠다.
        // ============================================================
        let grammarDeleLevels = {};   // { 노트id: 'B1' }
        const DELE_LEVEL_BADGE = {
            A1: 'bg-slate-100 text-slate-500',  A2: 'bg-sky-100 text-sky-700',
            B1: 'bg-violet-100 text-violet-700', B2: 'bg-emerald-100 text-emerald-700',
            C1: 'bg-amber-100 text-amber-700',   C2: 'bg-rose-100 text-rose-700'
        };
        function normDeleLevel(x) {
            const lv = String(x || '').trim().toUpperCase();
            return DELE_LEVELS.indexOf(lv) >= 0 ? lv : null;
        }
        function deleLevelBadgeHtml(lv) {
            const v = normDeleLevel(lv);
            if (!v) return '';
            //   [냐냐 지적] 글자 크기가 작아 점수·정답률 뱃지와 높이가 안 맞았다 (2026-09-15).
            //   px-2 py-0.5 text-[11px] — 옆 뱃지들과 같은 값으로 맞춘다.
            return `<span class="px-2 py-0.5 rounded-lg text-[11px] font-black ${DELE_LEVEL_BADGE[v]} shrink-0" title="DELE(CEFR) 가늠 — AI 가 매긴 값이에요">${v}</span>`;
        }

        //   단어 하나의 레벨을 물어서 적어둔다. 이미 있으면 안 묻는다.
        async function ensureWordDeleLevel(wordId) {
            const w = (vocabulary || []).find(x => String(x.id) === String(wordId));
            if (!w || normDeleLevel(w.deleLevel)) return;
            if (typeof hasGeminiApiKey !== 'function' || !hasGeminiApiKey()) return;
            if (typeof callGemini !== 'function') return;
            const bare = String(w.word || '').replace(/^(el\/la|los\/las|el|la|los|las|un|una|unos|unas)\s+/i, '').trim();
            if (!bare) return;
            try {
                const res = await callGemini(
                    `Spanish word or phrase: "${bare}" (meaning in Korean: ${w.meaning || ''}).\n`
                    + `Classify it into exactly one CEFR level (A1, A2, B1, B2, C1, C2) by how common and basic it is in Spanish.`,
                    'Answer with strictly valid JSON matching the schema. No explanation.',
                    { type: 'OBJECT', properties: { level: { type: 'STRING' } }, required: ['level'] },
                    'low',
                    (typeof GEMINI_MODEL_FLASH_LITE !== 'undefined') ? GEMINI_MODEL_FLASH_LITE : undefined
                );
                const lv = normDeleLevel((extractAndParseJson(res) || {}).level);
                if (!lv) return;
                w.deleLevel = lv;
                s3('word', w);
                if (typeof saveToStorage === 'function') saveToStorage();
                document.querySelectorAll(`[data-dele="${w.id}"]`).forEach(el => { el.innerHTML = deleLevelBadgeHtml(lv); });
            } catch (e) { console.warn('DELE 레벨 물어보기 실패', e); }
        }

        // ============================================================
        // [냐냐 요청] DELE 가늠을 돌릴 때 비어 있는 레벨을 같이 채운다 (2026-09-15).
        //   밖에서 올리면 앱이 열려 있을 때 그 화면 메모리로 덮여서 지워진다 (실제로 겪었다).
        //   앱 안에서 돌면 그 화면이 값을 들고 저장하므로 지워질 일이 없다.
        //   ⚠️ 문법 노트도 같이 본다. DELE 호출은 '맞게 써본 노트' 만 분류해서, 안 써본 노트는
        //      레벨이 비어 있다. 남은 것만 한 번 더 물어본다 (노트는 많아야 서른 몇 개다).
        // ============================================================
        //   [냐냐 요청] 아직 레벨이 없는 것 세기 + 필터 패널의 안내 (2026-09-15).
        //   '미정' 을 골라 거르는 대신, 몇 개 남았는지 알려주고 채우러 갈 곳을 짚어준다.
        function countMissingDeleLevels() {
            const out = { words: 0, idioms: 0, notes: 0 };
            (vocabulary || []).forEach(w => {
                if (!w || !w.word) return;
                if (!normDeleLevel(w.deleLevel)) out.words++;
                (typeof wordIdiomList === 'function' ? wordIdiomList(w) : []).forEach(it => {
                    if (it && it.idiom && !normDeleLevel(it.dele)) out.idioms++;
                });
            });
            (typeof getAllGrammarTables === 'function' ? getAllGrammarTables() : []).forEach(t => {
                if (t && t.id && t.title && !normDeleLevel(grammarDeleLevels[t.id])) out.notes++;
            });
            out.total = out.words + out.idioms + out.notes;
            return out;
        }
        function renderDeleMissingNote(boxId, kind) {
            const box = document.getElementById(boxId);
            if (!box) return;
            const c = countMissingDeleLevels();
            const bits = (kind === 'grammar')
                ? (c.notes ? [`문법 ${c.notes}개`] : [])
                : [c.words ? `단어 ${c.words}개` : '', c.idioms ? `관용구 ${c.idioms}개` : ''].filter(Boolean);
            if (!bits.length) { box.classList.add('hidden'); box.innerHTML = ''; return; }
            box.classList.remove('hidden');
            box.innerHTML = `<div class="mt-1.5 flex items-center gap-2 text-[11px] font-bold text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-2.5 py-2">
                <span class="leading-relaxed">아직 레벨이 없는 게 있어요 — ${bits.join(' · ')}. 어느 레벨을 골라도 같이 보여요.</span>
                <button type="button" onclick="changeTab('records')" class="ml-auto shrink-0 px-2 py-1 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-[10px] font-black transition-colors">학습기록에서 채우기</button>
            </div>`;
        }

        async function fillMissingDeleLevels() {
            const out = { words: 0, notes: 0, idioms: 0 };
            if (typeof hasGeminiApiKey !== 'function' || !hasGeminiApiKey()) return out;
            if (typeof callGemini !== 'function') return out;
            const BATCH = 150;
            const bare = (x) => String(x || '').replace(/^(el\/la|los\/las|el|la|los|las|un|una|unos|unas)\s+/i, '').trim();
            const ask = async (head, lines) => {
                const res = await callGemini(
                    `${head}\nReturn "levels": exactly ${lines.length} entries, each written as "<number>|<LEVEL>" using the numbers below.\n\n`
                    + lines.map((t, i) => `${i + 1}. ${t}`).join('\n'),
                    'Output strictly valid JSON matching the schema. No explanation.',
                    { type: 'OBJECT', properties: { levels: { type: 'ARRAY', items: { type: 'STRING' } } }, required: ['levels'] },
                    'low',
                    (typeof GEMINI_MODEL_FLASH_LITE !== 'undefined') ? GEMINI_MODEL_FLASH_LITE : undefined
                );
                const arr = (extractAndParseJson(res) || {}).levels || [];
                const got = new Map();
                arr.forEach(raw => {
                    const m = String(raw || '').match(/^\s*(\d+)\s*\|\s*([A-Ca-c][12])\s*$/);
                    if (m) got.set(parseInt(m[1], 10) - 1, normDeleLevel(m[2]));
                });
                return got;
            };

            //   ① 단어
            const todo = (vocabulary || []).filter(w => w && w.word && !normDeleLevel(w.deleLevel));
            for (let i = 0; i < todo.length; i += BATCH) {
                const chunk = todo.slice(i, i + BATCH);
                try {
                    const got = await ask(
                        `Here are ${chunk.length} Spanish words or phrases a Korean learner has in their vocabulary list.\n`
                        + `Classify EVERY one into exactly one CEFR level (A1, A2, B1, B2, C1, C2) by how common and basic it is in Spanish.`,
                        chunk.map(w => bare(w.word)));
                    got.forEach((lv, j) => { if (lv && chunk[j] && !chunk[j].deleLevel) { chunk[j].deleLevel = lv; s3('word', chunk[j]); out.words++; } });
                } catch (e) { console.warn('[DELE] 단어 레벨 묶음 실패', e); }
            }

            //   ①-b 관용구 — 레벨은 표현 자체에 적어둔다 (it.dele). 단어와 같은 묶음 크기.
            //   [냐냐 확인] CEFR·DELE 은 낱말뿐 아니라 표현도 등급을 매긴다
            //   (por favor A1 · por si acaso B1 · dar por sentado C1).
            const idioms = [];
            (vocabulary || []).forEach(w => {
                (typeof wordIdiomList === 'function' ? wordIdiomList(w) : []).forEach(it => {
                    if (it && it.idiom && !normDeleLevel(it.dele)) idioms.push({ w, it });
                });
            });
            for (let i = 0; i < idioms.length; i += BATCH) {
                const chunk = idioms.slice(i, i + BATCH);
                try {
                    const got = await ask(
                        `Here are ${chunk.length} Spanish expressions or set phrases a Korean learner keeps in their notebook.
`
                        + `Classify EVERY one into exactly one CEFR level (A1, A2, B1, B2, C1, C2) by how common and basic it is in Spanish.`,
                        chunk.map(x => String(x.it.idiom).replace(/\[[^\]]*\]/g, '...').trim()));
                    got.forEach((lv, j) => { if (lv && chunk[j] && !chunk[j].it.dele) { chunk[j].it.dele = lv; s3('word', chunk[j].w); out.idioms++; } });
                } catch (e) { console.warn('[DELE] 관용구 레벨 묶음 실패', e); }
            }

            //   ② 문법 노트 — 남은 것만
            const tables = (typeof getAllGrammarTables === 'function') ? getAllGrammarTables() : [];
            const left = tables.filter(t => t && t.id && t.title && !normDeleLevel(grammarDeleLevels[t.id]));
            if (left.length) {
                try {
                    const got = await ask(
                        `Here are ${left.length} Spanish grammar note titles (Korean, sometimes with Spanish in parentheses) kept by a Korean learner.\n`
                        + `Classify EVERY note into exactly one CEFR level (A1, A2, B1, B2, C1, C2) by when that grammar point is normally taught.`,
                        left.map(t => String(t.title).replace(/\s+/g, ' ').trim()));
                    got.forEach((lv, j) => { if (lv && left[j]) { grammarDeleLevels[left[j].id] = lv; s3('mapItem', 'grammarDeleLevels', left[j].id); out.notes++; } });
                } catch (e) { console.warn('[DELE] 문법 레벨 묶음 실패', e); }
            }

            if (out.words || out.notes || out.idioms) {
                if (typeof saveToStorage === 'function') await saveToStorage(true);
                if (typeof renderWordList === 'function') renderWordList();
            }
            return out;
        }

        let deleResult = null;   // { date, overall, vocab, tense, acc, comment }
        let deleBusy = false;
        let deleAutoTried = false;   // 자동 갱신은 이 페이지에서 한 번만 (기간 버튼마다 AI를 부르면 안 된다)
        let _deleFillTried = false;  // 빈 레벨 채우기도 이 페이지에서 한 번만

        function deleIndex(lv) { const i = DELE_LEVELS.indexOf(lv); return i < 0 ? 0 : i; }

        // ── 축 ② 동사 시제 (로컬 계산) ──
        function deleTenseAxis() {
            const verbs = (vocabulary || []).filter(w => w && w.pos === 'verb');
            const count = {};
            verbs.forEach(w => {
                const keys = (typeof listTenseKeys === 'function') ? listTenseKeys(w) : [];
                keys.forEach(k => { count[k] = (count[k] || 0) + 1; });
            });
            const known = (k) => (count[k] || 0) >= DELE_TENSE_MIN_VERBS;

            // 현재시제조차 없으면 잰 게 아니다 — A1 이라고 단정하지 않고 비워 둔다
            if (!known('presente')) {
                return { level: null, detail: `동사 ${DELE_TENSE_MIN_VERBS}개에 현재시제를 넣으면 재기 시작해요`, counts: count };
            }
            let level = 'A1';
            let missing = [];
            for (const step of DELE_TENSE_STEPS) {
                const got = step.keys.filter(known);
                if (got.length * 2 >= step.keys.length) {      // 절반 이상이면 통과
                    level = step.level;
                } else {
                    missing = step.keys.filter(k => !known(k)).map(k => DELE_TENSE_LABEL[k] || k);
                    break;
                }
            }
            const detail = missing.length
                ? `${missing.slice(0, 2).join(' · ')} — 동사 ${DELE_TENSE_MIN_VERBS}개에 넣으면 올라가요`
                : '쓸 수 있는 시제를 다 갖췄어요';
            return { level, detail, counts: count };
        }

        // ── 축 ③ 정답률 (최근 30일 퀴즈) ──
        // ============================================================
        // [냐냐 요청] 정답률은 최근 15일만 본다 (2026-09-08).
        //   예전엔 한 번도 안 지워지는 누적값이라 초창기 성적이 계속 따라다녔다.
        //   재는 감은 그대로 둔다 — 퀴즈 한 문제 = 1, 첨삭 문장 하나 = 1.
        //   날짜가 붙은 자리가 둘이라 각각에서 가져온다:
        //     퀴즈  → nyanyaDiary[날짜].quizTotal / quizCorrect
        //     첨삭  → aiNotes 의 t(찍힌 시각) 와 ok
        //   ⚠️ 둘 다 지난 기록에 이미 있는 값이라, 옮기는 작업 없이 예전 것도 바로 세어진다.
        // ============================================================
        const ACC_WINDOW_DAYS = 15;

        //   [냐냐 요청] 갈래별로도 갈라서 돌려준다 — 퀴즈·첨삭·쓰기는 판정이 박한 정도가 달라서
        //   한 숫자로 뭉치면 무엇 때문에 낮은지 알 수가 없다.
        function recentAccuracy(days) {
            const n = days || ACC_WINDOW_DAYS;
            const today = getLocalDateString();
            return Object.assign({ days: n }, accuracyBetween(addDaysToDateString(today, -(n - 1)), today));
        }

        // [냐냐 요청] 일지에 그 날 정답률을 낸다 (2026-09-24). 15일 정답률과 같은 셈을 하루치로.
        //   from ~ to (둘 다 포함) 의 퀴즈·쓰기 복습·첨삭.
        function accuracyBetween(from, to) {
            const parts = { quiz: { t: 0, c: 0 }, ai: { t: 0, c: 0 }, write: { t: 0, c: 0 }, num: { t: 0, c: 0 } };
            Object.keys(nyanyaDiary || {}).forEach(ds => {
                if (ds < from || ds > to) return;
                const d = nyanyaDiary[ds] || {};
                parts.quiz.t += (d.quizTotal || 0);
                parts.quiz.c += (d.quizCorrect || 0);
                parts.write.t += (d.writeTotal || 0);
                parts.write.c += (d.writeCorrect || 0);
                parts.num.t += (d.numTotal || 0);     // [냐냐 요청] 숫자 쓰기 (2026-10-08)
                parts.num.c += (d.numCorrect || 0);
            });
            //   [냐냐 요청] 첨삭은 문장 하나 = 1문제, 맞힌 몫은 그 문장에서 + 받은 항목의 비율 (2026-10-07).
            //   예전엔 '완벽' 이어야 1, 아니면 0 이라 낱말 하나만 고쳐져도 통째로 틀림이었다.
            //   항목 = 단어·관용구·문법, 0점(고쳐짐·해제)은 뺀다. 10개 중 8개가 + 면 0.8문제 맞힘.
            //   예전 기록엔 단어·관용구 수가 없다 → 남아 있는 문법 맞음/틀림만으로, 그것도 없으면 예전처럼 맞음/틀림.
            const aiShare = (x) => {
                if (x.sc) {
                    const p = ['g', 'w', 'i'].reduce((a, k) => a + ((x.sc[k] || [])[0] || 0), 0);
                    const m = ['g', 'w', 'i'].reduce((a, k) => a + ((x.sc[k] || [])[1] || 0), 0);
                    if (p + m) return p / (p + m);
                } else if (Array.isArray(x.gram) && x.gram.length) {
                    return x.gram.filter(g => g && g.ok).length / x.gram.length;
                }
                return x.ok ? 1 : 0;
            };
            (typeof aiNotes !== 'undefined' ? aiNotes : []).forEach(x => {
                //   t 는 UTC 라 앞 10글자를 자르면 한국 새벽 0~9시가 전날로 간다
                const ds = (x && x.t) ? getLocalDateString(new Date(x.t)) : '';
                if (!ds || ds < from || ds > to) return;
                parts.ai.t++;
                parts.ai.c += aiShare(x);
            });
            Object.keys(parts).forEach(k => {
                parts[k].pct = parts[k].t ? Math.round((parts[k].c / parts[k].t) * 100) : null;
            });
            const total = parts.quiz.t + parts.ai.t + parts.write.t + parts.num.t;
            const correct = parts.quiz.c + parts.ai.c + parts.write.c + parts.num.c;
            return { total, correct, pct: total ? Math.round((correct / total) * 100) : null, parts };
        }

        //   [냐냐 지적] 정답률은 등급으로 옮기기 어렵다 — 퀴즈가 쉬우면 B2 가 나오고 어려우면 A2 가
        //   나오는데 그게 실력이 오르내린 게 아니다. 그래서 level 은 안 매기고 퍼센트만 낸다.
        //   (level 이 null 이라 deleBottleneck 의 '발목 잡는 축' 셈에서도 저절로 빠진다)
        function deleAccuracyAxis() {
            const r = recentAccuracy();
            if (r.total < 20) {
                return { level: null, detail: `최근 ${r.days}일에 ${r.total}문제라 아직 못 재요 (20문제부터)`, pct: null, total: r.total };
            }
            //   [냐냐 요청] 무엇 때문에 낮은지 알게 갈래를 괄호로 붙인다.
            //   단어(퀴즈+쓰기 복습) 와 AI 첨삭 — 첨삭은 문장 통째라 판정이 훨씬 박하다.
            const w = { t: r.parts.quiz.t + r.parts.write.t, c: r.parts.quiz.c + r.parts.write.c };
            const bits = [];
            if (w.t) bits.push(`단어 ${Math.round(w.c / w.t * 100)}%`);
            if (r.parts.ai.t) bits.push(`첨삭 ${r.parts.ai.pct}%`);
            const split = bits.length > 1 ? ` (${bits.join(' · ')})` : '';
            //   첨삭은 문장 하나를 0.8문제처럼 쪼개 세서 맞힌 수가 소수가 된다 — 보일 땐 반올림
            return { level: null, detail: `최근 ${r.days}일 ${Math.round(r.correct)}/${r.total}문제${split}`, pct: r.pct, total: r.total };
        }

        // ── 축 ① 어휘: AI 에게 보낼 표본 ──
        //   [냐냐 요청] 등록했다고 아는 게 아니다. 마스터한 단어만 센다.
        //     예전엔 '약점만 아니면' 이라 사실상 단어장 전체였고, 그러면 어휘 수준이 아니라
        //     '무엇을 적어뒀나' 를 재게 된다. 마스터는 주관식까지 통과해야 열리는 등급이라
        //     "이 단어 안다" 의 증거로 삼을 만하다.
        function deleVocabSample(limit = 200) {
            const pool = (vocabulary || []).filter(w => {
                if (!w || !w.word) return false;
                const g = getWordGrade(w);
                return g === 'mastered' || g === 'perfect';
            });
            const picked = shuffleArray(pool.slice()).slice(0, limit);
            // 관사·재귀대명사를 떼고 사전형만 보낸다 (el libro → libro)
            const clean = (s) => String(s || '').replace(/^(el|la|los|las|un|una)\s+/i, '').trim();
            return { words: picked.map(w => clean(w.word)).filter(Boolean), poolSize: pool.length, allSize: (vocabulary || []).length };
        }

        // 문법 노트도 같은 뜻으로 — 다만 기준이 다르다.
        //   문법 마스터는 5점 + 번역에서 써보기까지 있어야 열려서 실제로 몇 개 안 된다
        //   (30개 중 3개). 그걸로는 잴 수가 없어서, 점수가 플러스인 노트를 쓴다 =
        //   첨삭·빈칸에서 맞게 쓴 적이 틀린 적보다 많은 노트. '만들어만 둔 노트' 는 빠진다.
        function deleGrammarSample(limit = 80) {
            const all = (typeof getAllGrammarTables === 'function') ? getAllGrammarTables() : [];
            const pool = all.filter(t => {
                if (!t || !t.id || !String(t.title || '').trim()) return false;
                return getGrammarScore(t.id) > 0;
            });
            const picked = pool.slice(0, limit);
            return { titles: picked.map(t => String(t.title).trim()), poolSize: pool.length, allSize: all.length };
        }

        // 분포에서 '위에서 25% 지점' 의 레벨 — 네 단어 중 하나는 이 수준이라는 뜻
        function deleVocabLevelFromCounts(counts) {
            const total = DELE_LEVELS.reduce((a, lv) => a + (counts[lv] || 0), 0);
            if (!total) return null;
            let acc = 0;
            for (let i = DELE_LEVELS.length - 1; i >= 0; i--) {
                acc += (counts[DELE_LEVELS[i]] || 0);
                if (acc / total >= 0.25) return DELE_LEVELS[i];
            }
            return 'A1';
        }

        // ── 전체 = 가장 낮은 축 ──
        function deleOverall(axes) {
            const have = axes.filter(a => a && a.level);
            if (!have.length) return null;
            return have.reduce((lo, a) => deleIndex(a.level) < deleIndex(lo.level) ? a : lo, have[0]).level;
        }

        // ── 축 ⑤ 작문: AI 가 첨삭 문장을 직접 읽는다 ──
        //   [냐냐 요청] "DELE 가늠을 직접 해주면 좋겠어 — 지금은 그냥 통계야?" (2026-10-29)
        //   위 넷은 단어장·문법표에 '쌓아둔 것' 을 잰다. 시험은 내가 '써내는 것' 을 본다 — 그래서
        //   최근 첨삭에서 내가 쓴 문장과 고친 문장을 짝으로 보여주고 작문 수준을 묻는다.
        //   번역 미션은 뜻이 주어지니 내용이 아니라 스페인어 자체를 본다.
        const DELE_WRITE_DAYS = 45, DELE_WRITE_MAX = 30, DELE_WRITE_MIN = 8;
        function deleWritingSample(from, to, max = DELE_WRITE_MAX) {
            const today = getLocalDateString();
            const start = from || getLocalDateString(new Date(Date.now() - DELE_WRITE_DAYS * 86400000));
            const end = to || today;
            const seen = new Set();
            const pick = (typeof aiNotes !== 'undefined' ? (aiNotes || []) : []).filter(n => {
                if (!n || !n.t || !n.mine || n.mode === 'example') return false;
                const ds = getLocalDateString(new Date(n.t));
                if (ds < start || ds > end) return false;
                const k = String(n.mine).trim().toLowerCase();
                if (!k || seen.has(k)) return false;   // 같은 답을 두 번 낸 것
                seen.add(k);
                return true;
            });
            //   기간 전체에서 고르게 뽑는다 (앞뒤를 견줄 수 있게) — 그리고 옛것부터 차례로
            let picked = pick;
            if (pick.length > max) {
                const step = pick.length / max;
                picked = Array.from({ length: max }, (_, i) => pick[Math.floor(i * step)]);
            }
            picked = picked.slice().sort((a, b) => String(a.t).localeCompare(String(b.t)));
            const cut = (s, n) => { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n) + '…' : s; };
            const lines = picked.map((n, i) => {
                const ds = getLocalDateString(new Date(n.t)).slice(5);
                const task = n.ask ? ` [과제: ${cut(n.ask, 80)}]` : '';
                const fixed = n.fixed && cut(n.fixed, 220) !== cut(n.mine, 220) ? ` → 교정: "${cut(n.fixed, 220)}"` : ' → 고칠 것 없음';
                return `${i + 1}. (${ds})${task} 학생: "${cut(n.mine, 220)}"${fixed}`;
            });
            return { lines, total: pick.length };
        }
        async function deleWritingAxis() {
            const s = deleWritingSample();
            if (s.lines.length < DELE_WRITE_MIN) {
                return { level: null, detail: `최근 ${DELE_WRITE_DAYS}일 첨삭 문장이 ${s.lines.length}개라 아직 못 재요 (${DELE_WRITE_MIN}문장부터)` };
            }
            const prompt = `Below are ${s.lines.length} Spanish sentences a Korean learner (냐냐) wrote in the last ${DELE_WRITE_DAYS} days, oldest first, each followed by the teacher's correction. Translation tasks show the Korean they translated in [과제: …].

${s.lines.join('\n')}

Judge the CEFR level (A1, A2, B1, B2, C1, C2) of this learner's WRITTEN PRODUCTION, the way a DELE examiner scores the writing task:
- range of structures and tenses they actually produce (subordinate clauses, relatives, connectors, past tenses, subjunctive…)
- vocabulary range and precision
- accuracy: how many corrections each sentence needed, and how serious (a slipped accent is minor; a wrong tense or broken structure is not)
For translation tasks the meaning was given, so judge the Spanish they produced, not the content.
Pick the level they reach CONSISTENTLY across these sentences, not their single best sentence. If they sit between two levels, give the lower one.
"why": two short sentences IN KOREAN to 냐냐님 (존댓말) — what places them at this level, and the one thing missing for the next level, quoting one short Spanish fragment from the sentences above as evidence. Never answer in English.`;
            const schema = {
                type: "OBJECT",
                properties: {
                    level: { type: "STRING", enum: DELE_LEVELS },
                    why: { type: "STRING", description: "한국어 두 문장 — 이 수준인 까닭 · 다음 수준에 모자란 것 (근거 조각 하나)" }
                },
                required: ["level", "why"]
            };
            const data = extractAndParseJson(await callGeminiGrade(prompt, "당신은 DELE 작문 채점관입니다. 학습자의 실제 문장으로 CEFR 수준을 가늠합니다.", schema, 30000));
            const lv = normDeleLevel(data && data.level);
            if (!lv) throw new Error('BAD_LEVEL');
            return { level: lv, why: String(data.why || '').trim(), detail: `최근 ${DELE_WRITE_DAYS}일 첨삭 ${s.lines.length}문장을 AI가 직접 읽었어요` };
        }

        async function refreshDeleLevel(manual) {
            if (deleBusy) return;
            const tense = deleTenseAxis();
            const acc = deleAccuracyAxis();
            let vocab = deleResult && deleResult.vocab ? deleResult.vocab : null;

            const sample = deleVocabSample();
            const gSample = deleGrammarSample();
            let gram = deleResult && deleResult.gram ? deleResult.gram : null;
            const canAsk = (typeof getGeminiApiKey === 'function') && !!getGeminiApiKey();
            const enough = sample.words.length >= 20;
            //   [냐냐 요청] 작문은 AI 가 첨삭 문장을 직접 읽고 가늠한다 — 어휘·문법 분류와 따로, 동시에 묻는다
            let write = deleResult && deleResult.write ? deleResult.write : null;
            const writeP = canAsk ? deleWritingAxis().catch(e => { console.warn('DELE 작문 가늠 실패', e); return null; }) : null;
            if (writeP) { deleBusy = true; renderDeleCard(); }

            if (canAsk && enough) {
                deleBusy = true;
                renderDeleCard();
                try {
                    // 어휘와 문법을 한 번에 물어본다 — 하루 한 번 부르는 값이라 호출을 쪼개지 않는다
                    const levelCounts = () => ({
                        type: "OBJECT",
                        properties: Object.fromEntries(DELE_LEVELS.map(l => [l, { type: "INTEGER" }])),
                        required: DELE_LEVELS
                    });
                    const levelSamples = () => ({
                        type: "OBJECT",
                        properties: Object.fromEntries(DELE_LEVELS.map(l => [l, { type: "ARRAY", items: { type: "STRING" } }])),
                        required: DELE_LEVELS
                    });
                    const schema = {
                        type: "OBJECT",
                        properties: {
                            counts: levelCounts(),
                            samples: levelSamples(),
                            grammarCounts: levelCounts(),
                            grammarSamples: levelSamples(),
                            //   [냐냐 요청] 노트마다의 판정도 받아 적어둔다 (2026-09-15).
                            //   AI 는 이미 전부 분류하고 있었는데 개수와 예시 3개만 받아 쓰고 버렸다.
                            grammarLevels: { type: "ARRAY", items: { type: "STRING" } },
                            comment: { type: "STRING", description: "어휘와 문법을 아울러 한국어 한 문장 총평" }
                        },
                        required: ["counts", "samples", "grammarCounts", "grammarSamples", "grammarLevels", "comment"]
                    };
                    const gramBlock = gSample.titles.length
                        ? `

The same learner also keeps these ${gSample.titles.length} Spanish grammar notes (titles are Korean, often with Spanish examples in parentheses).
Classify EVERY note into exactly one CEFR level by when that grammar point is normally taught.
Return "grammarCounts" (the six numbers MUST add up to ${gSample.titles.length}) and "grammarSamples" (up to 3 note titles per level, copied EXACTLY as given, [] if none).
Also return "grammarLevels": one entry per note, written as "<note title copied EXACTLY>|<LEVEL>" — ${gSample.titles.length} entries, same order as given.

Grammar notes: ${gSample.titles.join(' / ')}`
                        : `

The learner has no usable grammar notes. Return "grammarCounts" with all six values 0, "grammarSamples" with all six empty arrays, and "grammarLevels" as [].`;
                    const prompt = `Here are ${sample.words.length} Spanish words a Korean learner has studied.
Classify EVERY word into exactly one CEFR level (A1, A2, B1, B2, C1, C2) by how common/basic it is in Spanish.
Return "counts" = how many words fell into each level (the six numbers MUST add up to ${sample.words.length}).
Return "samples" = up to 3 example words from the list for each level (use [] if none).
Return "comment" = ONE short sentence IN KOREAN about this learner's vocabulary and grammar together, addressed to 냐냐님 (e.g. "일상 어휘는 탄탄한데 접속법 노트가 아직 없어요"). Never answer in English.

Words: ${sample.words.join(', ')}${gramBlock}`;
                    // callGemini 는 글자를 돌려준다 — 다른 곳과 같이 extractAndParseJson 으로 푼다
                    const data = extractAndParseJson(await callGemini(prompt, "당신은 스페인어 어휘를 CEFR 기준으로 분류하는 평가자입니다.", schema, 'low'));
                    if (!data || !data.counts) throw new Error('BAD_JSON');
                    const counts = {};
                    DELE_LEVELS.forEach(l => { counts[l] = Math.max(0, parseInt(data.counts[l], 10) || 0); });
                    vocab = {
                        level: deleVocabLevelFromCounts(counts),
                        counts,
                        samples: data.samples || {},
                        sampled: sample.words.length,
                        poolSize: sample.poolSize,
                        detail: (sample.words.length >= sample.poolSize)
                            ? `마스터한 단어 ${sample.poolSize}개로 쟀어요 (단어장 ${sample.allSize}개 중)`
                            : `마스터한 단어 ${sample.poolSize}개 중 ${sample.words.length}개로 쟀어요`
                    };
                    if (gSample.titles.length && data.grammarCounts) {
                        const gCounts = {};
                        DELE_LEVELS.forEach(l => { gCounts[l] = Math.max(0, parseInt(data.grammarCounts[l], 10) || 0); });
                        const gTotal = DELE_LEVELS.reduce((a, l) => a + gCounts[l], 0);
                        gram = gTotal ? {
                            level: deleVocabLevelFromCounts(gCounts),
                            counts: gCounts,
                            samples: data.grammarSamples || {},
                            detail: `맞게 써본 문법 노트 ${gSample.poolSize}개로 쟀어요 (노트 ${gSample.allSize}개 중)`
                        } : null;
                    }
                    //   [냐냐 요청] 노트마다의 레벨을 제목으로 맞춰 적어둔다 (2026-09-15)
                    if (Array.isArray(data.grammarLevels)) {
                        const byTitle = new Map();
                        (getAllGrammarTables() || []).forEach(t => {
                            const k = String(t.title || '').replace(/\s+/g, ' ').trim().toLowerCase();
                            if (k) byTitle.set(k, t.id);
                        });
                        let got = 0;
                        data.grammarLevels.forEach(raw => {
                            const at = String(raw || '').lastIndexOf('|');
                            if (at < 0) return;
                            const title = String(raw).slice(0, at).replace(/\s+/g, ' ').trim().toLowerCase();
                            const lv = normDeleLevel(String(raw).slice(at + 1));
                            const id = byTitle.get(title);
                            if (id && lv) { grammarDeleLevels[id] = lv; s3('mapItem', 'grammarDeleLevels', id); got++; }
                        });
                        if (got) console.log(`[DELE] 문법 노트 ${got}개에 레벨을 적었어요`);
                    }
                    if (data.comment) { deleResult = Object.assign(deleResult || {}, { comment: String(data.comment) }); s3('misc', 'deleResult'); }
                } catch (e) {
                    console.warn('DELE 어휘 판정 실패', e);
                    if (manual) showToast(describeGeminiError(e), "error");
                } finally {
                    deleBusy = false;
                }
            } else if (manual) {
                if (!canAsk) showToast("어휘 수준은 AI 키가 있어야 잴 수 있어요", "info");
                else if (!enough) showToast("마스터한 단어가 20개는 있어야 어휘를 재요", "info");
            }

            if (writeP) {
                deleBusy = true;
                const w = await writeP;
                deleBusy = false;
                if (w) write = w;
            }

            //   [냐냐 요청] 전체 수준은 작문을 직접 읽은 값이 있으면 그것을 따른다 (2026-10-29).
            //   나머지 축은 '쌓아둔 것' 이라 근거로 아래에 남기고, 그 가운데 가장 낮은 축은 statOverall 로 따로 둔다.
            const statOverall = deleOverall([vocab, gram, tense, acc]);
            deleResult = Object.assign(deleResult || {}, {
                date: getLocalDateString(),
                tense, acc, vocab, gram, write, statOverall,
                overall: (write && write.level) ? write.level : statOverall
            });
            s3('misc', 'deleResult');
            renderDeleCard();
            saveToStorage();

            //   [냐냐 요청] 같은 걸음에 비어 있는 단어·문법 레벨도 채운다 (2026-09-15)
            try {
                const got = await fillMissingDeleLevels();
                if (got.words || got.notes || got.idioms) {
                    const bits = [];
                    if (got.words) bits.push(`단어 ${got.words}개`);
                    if (got.idioms) bits.push(`관용구 ${got.idioms}개`);
                    if (got.notes) bits.push(`문법 ${got.notes}개`);
                    if (typeof showToast === 'function') showToast(`${bits.join(' · ')}에 DELE 레벨을 채웠어요 🏷️`, "success");
                    renderDeleCard();
                }
            } catch (e) { console.warn('DELE 레벨 채우기 실패', e); }
        }

        // 어느 축이 발목을 잡는지
        function deleBottleneck(r) {
            const named = [
                { name: '어휘', a: r.vocab }, { name: '문법', a: r.gram },
                { name: '시제', a: r.tense }, { name: '정답률', a: r.acc }
            ].filter(x => x.a && x.a.level);
            if (named.length < 2) return null;
            const lo = Math.min(...named.map(x => deleIndex(x.a.level)));
            const at = named.filter(x => deleIndex(x.a.level) === lo);
            if (at.length === named.length) return null;   // 다 같으면 발목이랄 게 없다
            return at.map(x => x.name).join(' · ');
        }

        // 레벨 분포 막대 — 어휘와 문법이 같이 쓴다. 칸에 마우스를 올리면 예시가 뜬다
        const DELE_BAR_COLOR = { A1: 'bg-slate-400', A2: 'bg-sky-400', B1: 'bg-violet-400', B2: 'bg-indigo-500', C1: 'bg-emerald-500', C2: 'bg-amber-500' };
        function deleDistBar(axis) {
            if (!axis || !axis.counts) return '';
            const total = DELE_LEVELS.reduce((s, l) => s + (axis.counts[l] || 0), 0);
            if (!total) return '';
            return `<div class="mt-1 mb-1.5">
                <div class="flex h-2.5 rounded-full overflow-hidden bg-slate-100">
                    ${DELE_LEVELS.map(l => {
                        const c = axis.counts[l] || 0;
                        if (!c) return '';
                        const ex = ((axis.samples && axis.samples[l]) || []).slice(0, 3).join(', ');
                        return `<div class="${DELE_BAR_COLOR[l]}" style="width:${(c / total * 100).toFixed(1)}%" title="${l} ${c}개${ex ? ' — ' + escapeAttr(ex) : ''}"></div>`;
                    }).join('')}
                </div>
                <div class="flex flex-wrap gap-x-2 gap-y-0.5 mt-1">
                    ${DELE_LEVELS.filter(l => axis.counts[l]).map(l =>
                        `<span class="text-[10px] text-slate-400"><b class="${DELE_LEVEL_COLOR[l]}">${l}</b> ${axis.counts[l]}</span>`).join('')}
                </div>
            </div>`;
        }

        function renderDeleCard() {
            const box = document.getElementById('dele-level-box');
            if (!box) return;
            const r = deleResult;
            const btn = `<button onclick="refreshDeleLevel(true)" ${deleBusy ? 'disabled' : ''} class="text-[10px] font-bold px-2 py-1 rounded-lg border transition-all ${deleBusy ? 'bg-slate-100 text-slate-400 border-slate-200' : 'bg-white text-slate-500 border-slate-200 hover:bg-slate-50'}">
                <i class="fa-solid fa-arrows-rotate ${deleBusy ? 'fa-spin' : ''} mr-1"></i>${deleBusy ? '재는 중' : '다시 재기'}</button>`;

            if (!r || !r.overall) {
                box.innerHTML = `<div class="flex items-center justify-between gap-2">
                    <p class="text-[11px] text-slate-400">아직 가늠할 자료가 모자라요. 단어를 외우고 퀴즈를 풀면 나와요.</p>${btn}</div>`;
                return;
            }

            const axis = (name, a, extra) => {
                if (!a) return '';
                //   [냐냐 요청] 정답률은 등급 대신 퍼센트로 (등급으로 옮기기 어려운 축이라서)
                const lv = (typeof a.pct === 'number')
                    ? `<span class="text-xs font-black text-slate-700">${a.pct}%</span>`
                    : (a.level
                        ? `<span class="text-xs font-black ${DELE_LEVEL_COLOR[a.level] || 'text-slate-500'}">${a.level}</span>`
                        : `<span class="text-xs font-black text-slate-300">—</span>`);
                return `<div class="flex items-baseline gap-2 py-1">
                    <span class="text-[11px] font-bold text-slate-500 w-12 shrink-0">${name}</span>
                    ${lv}
                    <span class="text-[10px] text-slate-400 leading-snug">${escapeHtml(a.detail || '')}${extra || ''}</span>
                </div>`;
            };

            const neck = deleBottleneck(r);
            const writeLed = !!(r.write && r.write.level);   // 전체 수준이 작문 직접 가늠을 따랐나

            box.innerHTML = `
                <div class="flex items-center justify-between gap-2 mb-2">
                    <div class="flex items-baseline gap-2">
                        <span class="text-[10px] text-slate-400 font-bold">DELE 가늠</span>
                        <span class="text-3xl font-black ${DELE_LEVEL_COLOR[r.overall] || 'text-slate-600'}">${r.overall}</span>
                    </div>
                    ${btn}
                </div>
                ${axis('작문', r.write)}
                ${(r.write && r.write.why) ? `<p class="text-[11px] text-violet-700 bg-violet-50 border border-violet-100 rounded-xl px-2.5 py-1.5 mb-1.5 leading-relaxed">✍️ ${escapeHtml(r.write.why)}</p>` : ''}
                ${axis('어휘', r.vocab)}${deleDistBar(r.vocab)}
                ${axis('문법', r.gram)}${deleDistBar(r.gram)}
                ${axis('시제', r.tense)}
                ${axis('정답률', r.acc)}
                ${neck ? `<p class="text-[11px] text-amber-700 bg-amber-50 border border-amber-100 rounded-xl px-2.5 py-1.5 mt-2">👉 ${writeLed ? `쌓아둔 것 가운데 낮은 축은 <b>${neck}</b>` : `지금 발목을 잡는 건 <b>${neck}</b> — 전체 수준은 가장 낮은 축을 따라가요`}</p>` : ''}
                ${r.comment ? `<p class="text-[11px] text-slate-500 leading-relaxed mt-2">${escapeHtml(r.comment)}</p>` : ''}
                <p class="text-[10px] text-slate-300 mt-2">${r.date ? fmtDateSlash(r.date) + ' 기준 · ' : ''}${writeLed
                    ? `전체 수준은 AI가 내 첨삭 문장을 직접 읽고 가늠한 값이에요${r.statOverall && r.statOverall !== r.overall ? ` (단어장·문법표로만 보면 ${r.statOverall})` : ''} · 시험 결과는 아니에요`
                    : '시험 결과가 아니라 단어장·문법표에 쌓인 걸로 가늠한 값이에요'}</p>`;
        }

        // [냐냐 PATCH] 학습 수준 데이터를 사용자가 직접 볼 수 있게 보기 좋게 렌더링
        function renderLearnerProfileDisplay() {
            renderDeleCard();
            renderStudyReport();
            // 하루에 한 번만 자동으로. 나머지는 '다시 재기' 버튼으로 돌린다 (AI 를 부르니까)
            if (!deleAutoTried && (!deleResult || deleResult.date !== getLocalDateString())) {
                deleAutoTried = true;
                setTimeout(() => refreshDeleLevel(false), 300);
            }
            //   [냐냐 지적] 레벨 채우기는 DELE 가늠과 따로 돈다 (2026-09-15).
            //   가늠은 오늘 이미 돌았으면 안 도는데, 그러면 레벨도 영영 안 채워진다.
            //   학습기록을 열 때 빈 것이 있으면 이 화면에서 한 번 채운다 (한 번만).
            if (!_deleFillTried) {
                _deleFillTried = true;
                setTimeout(async () => {
                    try {
                        const got = await fillMissingDeleLevels();
                        if (got.words || got.notes || got.idioms) {
                            const bits = [];
                            if (got.words) bits.push(`단어 ${got.words}개`);
                            if (got.idioms) bits.push(`관용구 ${got.idioms}개`);
                            if (got.notes) bits.push(`문법 ${got.notes}개`);
                            if (typeof showToast === 'function') showToast(`${bits.join(' · ')}에 DELE 레벨을 채웠어요 🏷️`, "success");
                            if (typeof renderGrammarTables === 'function') renderGrammarTables();
                        }
                    } catch (e) { console.warn('DELE 레벨 채우기 실패', e); }
                }, 900);
            }
            //   [냐냐 지적] 접혀 있던 아래쪽(추정 수준·정답률·자주 틀리는 품사/문법)은 통째로 뺐다
            //   (2026-09-08). 제목을 눌러야 펴지는 자리라 정작 보고 싶은 숫자가 거기 숨어 있었고,
            //   DELE 상자가 같은 이야기를 더 잘한다. 정답률은 그 안 '정답률' 줄로 옮겼다.
            //   ⚠️ learnerProfile 자체는 그대로 쌓는다 — buildLearnerProfileSummary 가 AI 에게 넘긴다.
        }

        // ============================================================
        // [냐냐 요청] 학습 정리 — 한 기간의 공부를 말로 (2026-10-29)
        //   숫자 칩은 늘 그 자리에서 센다(AI 없이). 글은 버튼을 눌렀을 때만 AI 가 한 번 쓰고 저장한다.
        //   [냐냐 지적] 처음 판은 칸마다 예문 하나씩만 들고 같은 말을 되풀이했다 (내 수준·첨삭 평가·자주 틀린 것).
        //   예문은 필요 없고 '실제로 어디가 약한지' 만 요약해 달라 하셔서 — 문법 노트별 틀림/맞음 횟수와
        //   실수 유형 횟수를 숫자로 넘기고, 칸마다 맡은 말이 겹치지 않게 못박는다. 예문 인용은 금지.
        //   기간: 월간(기본 이번 달) · 연간 · 기간(날짜 둘) — ‹ › 로 넘긴다.
        //   다시 쓰기: 진행 중인 기간은 하루 한 번, 끝난 기간은 끝나기 전에 쓴 것만 한 번 더(그 뒤엔 확정).
        //   첨삭 노트는 9월부터라 그 전 기간은 공부한 양만 들어간다.
        // ============================================================
        let studyReports = {};          // { 'm:2026-10' | 'y:2026' | 'r:2026-10-01~2026-10-15': { date, at, upto, r: {...AI 글} } }
        let studyReportMode = 'month';  // 'month' · 'year' · 'range'
        let studyReportOff = 0;         // 0 = 이번 달/올해, 1 = 그 전 …
        let studyReportRange = null;    // { from, to } — '기간' 고를 때
        let studyReportBusy = '';       // 쓰는 중인 기간 키
        //   글 짜임을 바꾸면 올린다 — 옛 판으로 쓴 정리는 하루·확정 제한 없이 다시 쓸 수 있다 (10/29 1판 → 2판)
        const STUDY_REPORT_V = 2;

        function studyReportPeriod() {
            const now = new Date();
            const pad = (n) => String(n).padStart(2, '0');
            const today = getLocalDateString();
            if (studyReportMode === 'range') {
                const r = studyReportRange || { from: getLocalDateString(new Date(Date.now() - 29 * 86400000)), to: today };
                const from = r.from <= r.to ? r.from : r.to, end = r.from <= r.to ? r.to : r.from;
                const days = Math.round((new Date(end) - new Date(from)) / 86400000) + 1;
                const pTo = getLocalDateString(new Date(new Date(from).getTime() - 86400000));
                const pFrom = getLocalDateString(new Date(new Date(from).getTime() - days * 86400000));
                return { key: `r:${from}~${end}`, label: `${fmtDateSlash(from).slice(5)} ~ ${fmtDateSlash(end).slice(5)}`, title: `${fmtDateSlash(from)} ~ ${fmtDateSlash(end)}`,
                    from, end, to: end < today ? end : today, prev: { from: pFrom, to: pTo, label: `그 앞 ${days}일` }, unit: '기간' };
            }
            if (studyReportMode === 'year') {
                const y = now.getFullYear() - studyReportOff;
                const end = `${y}-12-31`;
                return { key: `y:${y}`, label: `${y}년`, title: `${y}년`, from: `${y}-01-01`, end, to: end < today ? end : today,
                    prev: { from: `${y - 1}-01-01`, to: `${y - 1}-12-31`, label: `${y - 1}년` }, unit: '해' };
            }
            const first = new Date(now.getFullYear(), now.getMonth() - studyReportOff, 1);
            const last = new Date(first.getFullYear(), first.getMonth() + 1, 0);
            const pFirst = new Date(first.getFullYear(), first.getMonth() - 1, 1);
            const pLast = new Date(first.getFullYear(), first.getMonth(), 0);
            const ym = `${first.getFullYear()}-${pad(first.getMonth() + 1)}`;
            const end = getLocalDateString(last);
            return { key: `m:${ym}`, label: `${first.getMonth() + 1}월`, title: `${first.getFullYear()}년 ${first.getMonth() + 1}월`,
                from: `${ym}-01`, end, to: end < today ? end : today,
                prev: { from: getLocalDateString(pFirst), to: getLocalDateString(pLast), label: `${pFirst.getMonth() + 1}월` }, unit: '달' };
        }
        //   기록이 시작된 날 — 그보다 앞으로는 못 넘긴다
        function studyFirstDay() {
            const ks = Object.keys(nyanyaDiary || {}).sort();
            return ks[0] || getLocalDateString();
        }

        //   한 기간의 숫자 — 일지와 첨삭 노트에서 센다
        function studyPeriodStats(from, to) {
            const s = { days: 0, reviewDoneDays: 0, newWords: 0, newMastered: 0, newGrammar: 0, newGrammarMastered: 0,
                reviews: 0, quiz: 0, write: 0, games: 0, essays: 0, essayPerfect: 0, issues: {}, notes: {}, avgLen: 0, acc: null, totals: null };
            const active = new Set();
            Object.keys(nyanyaDiary || {}).sort().forEach(ds => {
                if (ds < from || ds > to) return;
                const d = nyanyaDiary[ds] || {};
                const did = (d.quizTotal || 0) + (d.writeTotal || 0) + (d.reviewCount || 0) + (d.newWordsCount || 0)
                    + (d.gameCount || 0) + (d.numTotal || 0) + (d.aiSessions || 0) + (d.practiceCount || 0);
                if (did > 0) active.add(ds);
                if (d.reviewDone) s.reviewDoneDays++;
                s.newWords += Math.max(0, d.newWordsCount || 0);
                s.newMastered += Math.max(0, d.newMasteredCount || 0);
                s.newGrammar += Math.max(0, d.newGrammarCount || 0);
                s.newGrammarMastered += Math.max(0, d.newGrammarMasteredCount || 0);
                s.reviews += (d.reviewCount || 0);
                s.quiz += (d.quizTotal || 0);
                s.write += (d.writeTotal || 0);
                s.games += (d.gameCount || 0);
                if (d.registeredTotal) s.totals = { words: d.registeredTotal, mastered: d.masteredTotal || 0,
                    grammar: d.grammarTotal || 0, idioms: d.idiomTotal || 0, idiomMastered: d.idiomMasteredTotal || 0 };
            });
            let lenSum = 0;
            (typeof aiNotes !== 'undefined' ? (aiNotes || []) : []).forEach(n => {
                if (!n || !n.t || !n.mine) return;
                const ds = getLocalDateString(new Date(n.t));
                if (ds < from || ds > to) return;
                active.add(ds);
                s.essays++;
                if (n.ok) s.essayPerfect++;
                if (n.issue && n.issue !== '없음') s.issues[n.issue] = (s.issues[n.issue] || 0) + 1;
                //   [냐냐 지적] 어디가 약한지 — 첨삭이 짚은 문법 노트마다 맞음/틀림을 센다
                (Array.isArray(n.gram) ? n.gram : []).forEach(g => {
                    if (!g || !g.n) return;
                    const x = s.notes[g.n] || (s.notes[g.n] = { ok: 0, bad: 0 });
                    if (g.ok) x.ok++; else x.bad++;
                });
                lenSum += String(n.mine).trim().split(/\s+/).length;
            });
            s.days = active.size;
            s.avgLen = s.essays ? Math.round(lenSum / s.essays * 10) / 10 : 0;
            const a = (typeof accuracyBetween === 'function') ? accuracyBetween(from, to) : null;
            if (a && a.total) s.acc = { pct: a.pct, essayPct: a.parts.ai.pct, wordPct: (a.parts.quiz.t + a.parts.write.t) ? Math.round((a.parts.quiz.c + a.parts.write.c) / (a.parts.quiz.t + a.parts.write.t) * 100) : null };
            return s;
        }

        function studyStatsText(s) {
            const issues = Object.entries(s.issues).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(', ') || '없음';
            return `공부한 날 ${s.days}일 (그중 복습을 다 끝낸 날 ${s.reviewDoneDays}일) · 새 단어 ${s.newWords} · 새로 마스터한 단어 ${s.newMastered} · 새 문법 노트 ${s.newGrammar} · 문법 마스터 ${s.newGrammarMastered}
복습 ${s.reviews} · 퀴즈 ${s.quiz}문제 · 쓰기 복습 ${s.write}문제 · 미니 게임 ${s.games}판
첨삭 ${s.essays}문장 (완벽 ${s.essayPerfect}) · 첨삭 문장 평균 ${s.avgLen}낱말 · 첨삭이 고른 주된 실수 유형: ${issues}
정답률: ${s.acc ? `전체 ${s.acc.pct}%${s.acc.wordPct != null ? ` · 단어 ${s.acc.wordPct}%` : ''}${s.acc.essayPct != null ? ` · 첨삭 ${s.acc.essayPct}%` : ''}` : '자료 없음'}${s.totals ? `
기간 끝 누계: 단어장 ${s.totals.words}개 (마스터 ${s.totals.mastered}) · 문법 노트 ${s.totals.grammar} · 관용구 ${s.totals.idioms} (마스터 ${s.totals.idiomMastered})` : ''}`;
        }
        //   문법 노트별 — 틀림이 많은 것 / 잘 쓰는 것
        function studyNotesText(s) {
            const rows = Object.entries(s.notes || {});
            if (!rows.length) return '';
            const weak = rows.filter(([, x]) => x.bad > 0)
                .sort((a, b) => (b[1].bad - a[1].bad) || (a[1].ok - b[1].ok)).slice(0, 8)
                .map(([t, x]) => `· ${t}: 틀림 ${x.bad} · 맞음 ${x.ok}`);
            const strong = rows.filter(([, x]) => x.ok >= 3 && x.ok >= x.bad * 3)
                .sort((a, b) => b[1].ok - a[1].ok).slice(0, 6)
                .map(([t, x]) => `· ${t}: 맞음 ${x.ok} · 틀림 ${x.bad}`);
            return `${weak.length ? `틀림이 많은 노트\n${weak.join('\n')}` : ''}${strong.length ? `\n잘 쓰는 노트\n${strong.join('\n')}` : ''}`;
        }

        async function writeStudyReport() {
            const p = studyReportPeriod();
            if (studyReportBusy) return;
            if (!(typeof getGeminiApiKey === 'function' && getGeminiApiKey())) { showToast("학습 정리는 AI 키가 있어야 써요", "info"); return; }
            const cur = studyPeriodStats(p.from, p.to);
            if (!cur.days) { showToast(`${p.title}에는 공부한 기록이 없어요`, "info"); return; }
            const prev = studyPeriodStats(p.prev.from, p.prev.to);
            const sent = deleWritingSample(p.from, p.to, 40);
            const d = deleResult;
            const deleText = d && d.overall
                ? `전체 ${d.overall}${d.write && d.write.level ? ` (작문 직접 가늠 ${d.write.level})` : ''} · 어휘 ${(d.vocab && d.vocab.level) || '—'} · 문법 ${(d.gram && d.gram.level) || '—'} · 시제 ${(d.tense && d.tense.level) || '—'}${d.tense && d.tense.detail ? ` (${d.tense.detail})` : ''}`
                : '아직 없음';
            const ongoing = p.to < p.end;
            const notesCur = studyNotesText(cur), notesPrev = studyNotesText(prev);
            //   [냐냐 지적] '전치사에서 흔들렸어요' 로는 어디가 약한지 모른다 — 많이 틀린 노트마다
            //   그 노트를 틀린 문장 짝을 보여주고, 무엇을 무엇과 헷갈리는지 찾게 한다 (글에는 옮기지 않는다)
            const weakTitles = Object.entries(cur.notes || {}).filter(([, x]) => x.bad > 0)
                .sort((a, b) => b[1].bad - a[1].bad).slice(0, 5).map(([t]) => t);
            const cutS = (x, n) => { x = String(x || '').replace(/\s+/g, ' ').trim(); return x.length > n ? x.slice(0, n) + '…' : x; };
            const weakPairs = weakTitles.map(title => {
                const pairs = (typeof aiNotes !== 'undefined' ? (aiNotes || []) : []).filter(n => {
                    if (!n || !n.t || !n.mine || !Array.isArray(n.gram)) return false;
                    const ds = getLocalDateString(new Date(n.t));
                    return ds >= p.from && ds <= p.to && n.gram.some(g => g && g.n === title && !g.ok);
                }).slice(0, 5).map(n => `   학생: "${cutS(n.mine, 160)}" → 교정: "${cutS(n.fixed, 160)}"`);
                return pairs.length ? `· ${title}\n${pairs.join('\n')}` : '';
            }).filter(Boolean).join('\n');
            const prompt = `냐냐님의 스페인어 공부를 '${p.title}' 단위로 정리해 주세요.${ongoing ? ` 아직 진행 중인 기간이에요 (${fmtDateSlash(p.to)}까지).` : ''}

[${p.title} 숫자]
${studyStatsText(cur)}
${notesCur ? `\n[${p.title} 첨삭에서 문법 노트별로 맞음/틀림]\n${notesCur}\n` : ''}
[견줄 기간: ${p.prev.label}]
${prev.days ? studyStatsText(prev) + (notesPrev ? `\n${notesPrev}` : '') : '기록 없음 — 견주지 마세요.'}

[지금 DELE 가늠 — 화면 위 카드에 이미 나와 있어요]
${deleText}
${weakPairs ? `
[많이 틀린 노트마다, 그 노트를 틀린 문장 — 무엇을 무엇과 헷갈리는지 찾는 데만 쓰세요]
${weakPairs}
` : ''}
[${p.title}에 냐냐님이 쓴 첨삭 문장 — 읽고 판단하는 데만 쓰세요, 글에 옮기지 마세요]
${sent.lines.length ? sent.lines.join('\n') : '(이 기간엔 첨삭 기록이 없어요)'}

쓰는 법:
- 냐냐님께 말하듯 존댓말로, 솔직하게. 듣기 좋은 말이나 누구에게나 할 수 있는 말("꾸준히 하면 좋아져요")은 쓰지 마세요.
- 예문·스페인어 문장을 인용하지 마세요. 어디가 약하고 어디가 강한지를 위 숫자와 노트 이름으로 요약하세요.
- 숫자는 위에 있는 것만 쓰세요. 없는 숫자를 지어내지 마세요.
- 칸마다 맡은 말이 다릅니다. 한 칸에서 한 말을 다른 칸에서 되풀이하지 마세요:
  · did = 양과 꾸준함 (날 수·새 단어·마스터·복습·정답률, 견줄 기간과 늘고 준 것). 실수 이야기 금지.
  · level = DELE 등급 글자를 되풀이하지 마세요(위 카드에 있어요). 이 기간 문장으로 볼 때 이제 '할 수 있는 것'(쓰는 시제·짜임)과 '아직 못 하는 것'을 구체적으로. 실수 목록 금지.
  · writing = 문장 자체가 어떻게 달라졌나 (길이·짜임·완벽 비율·첨삭 정답률을 견줄 기간과). 실수 목록 금지.
  · weak = 실제로 약한 곳만, 횟수 근거와 함께 — 위 '틀림이 많은 노트' 와 실수 유형에서. how 에는 그 노트를 틀린 문장들을 읽고 찾은 '되풀이되는 헷갈림' 을 구체적으로 쓰세요 — 예: "사람 목적어 앞 a 를 빠뜨림 · le 자리에 lo", "en 자리에 a". 짧은 낱말(a, en, lo, le, por, para …)은 써도 되지만 문장은 옮기지 마세요. "실수가 잦았다 · 흔들렸다" 같은 뭉뚱그린 말은 금지.
  · strong = 이제 안정적으로 쓰는 것 (맞음이 많은 노트).
  · focus = 다음 ${p.unit}에 할 일 1~2개, weak 에서 골라 구체적으로.`;
            const schema = {
                type: "OBJECT",
                properties: {
                    headline: { type: "STRING", description: `${p.title}을 한 줄로 (30자 안팎)` },
                    did: { type: "STRING", description: "한 일 — 양과 꾸준함, 견줄 기간과 견줌. 2~3문장" },
                    level: { type: "STRING", description: "내 수준 — 지금 단계와 다음 단계까지 빈 것. 2~3문장" },
                    writing: { type: "STRING", description: "첨삭 평가 — 문장이 어떻게 달라졌나. 2~3문장. 첨삭이 없으면 빈 문자열" },
                    weak: { type: "ARRAY", items: { type: "OBJECT", properties: {
                        what: { type: "STRING", description: "약한 곳 이름 (노트 이름이나 실수 유형, 짧게)" },
                        how: { type: "STRING", description: "횟수 근거 + 되풀이되는 헷갈림을 구체적으로 한 줄 (문장 인용 없이, 짧은 낱말은 가능)" }
                    }, required: ["what", "how"] }, description: "약한 곳 2~5개, 많이 틀린 순" },
                    strong: { type: "ARRAY", items: { type: "STRING" }, description: "이제 안정적인 것 0~3개, 짧게" },
                    focus: { type: "ARRAY", items: { type: "STRING" }, description: `다음 ${p.unit}에 할 일 1~2개` }
                },
                required: ["headline", "did", "level", "writing", "weak", "strong", "focus"]
            };
            const system = "당신은 냐냐님의 스페인어 선생님입니다. 기록을 읽고 한 기간의 공부를 한국어로 짧고 구체적으로 정리합니다. 한국어로만 답합니다.";
            studyReportBusy = p.key;
            renderStudyReport();
            const t0 = Date.now();
            try {
                //   글이라 Flash 로 쓴다 — 막히면 채점 길(3.5 Flash-Lite → 3.1)로
                let raw;
                try { raw = await callGeminiRaw(prompt, system, schema, 'low', 'gemini-3.5-flash', 40000, true); }
                catch (e) {
                    if (String(e && e.message || '').includes('NO_API_KEY')) throw e;
                    console.warn('학습 정리: 3.5 Flash 실패 → 채점 모델로', e);
                    raw = await callGeminiGrade(prompt, system, schema, 0);
                }
                const r = extractAndParseJson(raw);
                if (!r || !r.did) throw new Error('BAD_JSON');
                studyReports[p.key] = { v: STUDY_REPORT_V, date: getLocalDateString(), at: new Date().toISOString(), upto: p.to, sec: Math.round((Date.now() - t0) / 100) / 10, r };
                s3('misc', 'studyReports');
                saveToStorage();
            } catch (e) {
                console.warn('학습 정리 실패', e);
                showToast(describeGeminiError(e), "error");
            } finally {
                studyReportBusy = '';
                renderStudyReport();
            }
        }

        function setStudyReportMode(mode) {
            studyReportMode = mode;
            studyReportOff = 0;
            if (mode === 'range' && !studyReportRange) {
                const today = getLocalDateString();
                studyReportRange = { from: getLocalDateString(new Date(Date.now() - 29 * 86400000)), to: today };
            }
            renderStudyReport();
        }
        function moveStudyReport(step) {
            //   step: -1 = 앞(옛날)으로, +1 = 뒤(요즘)로
            const next = studyReportOff - step;
            if (next < 0) return;
            const keep = studyReportOff;
            studyReportOff = next;
            if (studyReportPeriod().end < studyFirstDay()) studyReportOff = keep;   // 기록 시작 전으로는 안 간다
            renderStudyReport();
        }
        function setStudyReportRange() {
            const a = document.getElementById('study-range-from'), b = document.getElementById('study-range-to');
            if (!a || !b || !a.value || !b.value) return;
            studyReportRange = { from: a.value, to: b.value };
            renderStudyReport();
        }

        function renderStudyReport() {
            const box = document.getElementById('study-report-box');
            if (!box) return;
            const p = studyReportPeriod();
            const s = studyPeriodStats(p.from, p.to);
            const rep = studyReports[p.key];
            const today = getLocalDateString();
            const ongoing = p.to < p.end;
            //   진행 중이면 하루 한 번, 끝났으면 끝나기 전에 쓴 것만 한 번 더
            const canWrite = !rep || (rep.v || 1) < STUDY_REPORT_V || (ongoing ? rep.date !== today : (rep.upto || rep.date) < p.end);
            const busy = studyReportBusy === p.key;

            //   머리줄: ‹ 2026년 10월 › · 오른쪽에 월간 / 연간 / 기간
            const modes = [['month', '월간'], ['year', '연간'], ['range', '기간']].map(([k, lb]) =>
                `<button type="button" onclick="setStudyReportMode('${k}')" class="px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors ${k === studyReportMode ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-700'}">${lb}</button>`).join('');
            const arrow = (dir, ok) => `<button type="button" ${ok ? `onclick="moveStudyReport(${dir})"` : 'disabled'} class="w-7 h-7 rounded-lg flex items-center justify-center transition-colors ${ok ? 'text-slate-500 hover:bg-white' : 'text-slate-200'}"><i class="fa-solid fa-chevron-${dir < 0 ? 'left' : 'right'} text-xs"></i></button>`;
            let nav;
            if (studyReportMode === 'range') {
                nav = `<div class="flex items-center gap-1 flex-wrap">
                    <input id="study-range-from" type="date" value="${p.from}" max="${today}" onchange="setStudyReportRange()" class="text-[11px] font-bold text-slate-700 bg-white border border-slate-200 rounded-lg px-1.5 py-1">
                    <span class="text-slate-400 text-xs">~</span>
                    <input id="study-range-to" type="date" value="${p.end}" max="${today}" onchange="setStudyReportRange()" class="text-[11px] font-bold text-slate-700 bg-white border border-slate-200 rounded-lg px-1.5 py-1">
                </div>`;
            } else {
                //   한 칸 앞 기간이 기록 시작보다 뒤에 끝나야 ‹ 를 켠다
                const k = studyReportOff;
                studyReportOff = k + 1;
                const canBack = studyReportPeriod().end >= studyFirstDay();
                studyReportOff = k;
                nav = `<div class="flex items-center gap-0.5">${arrow(-1, canBack)}<span class="text-sm font-black text-slate-800 px-1 min-w-[96px] text-center">${p.title}</span>${arrow(1, studyReportOff > 0)}</div>`;
            }

            const chip = (label, val) => `<div class="bg-white/80 rounded-xl px-2.5 py-1.5 text-center min-w-[64px]"><div class="text-sm font-black text-slate-700">${val}</div><div class="text-[10px] text-slate-400 font-bold">${label}</div></div>`;
            const chips = `<div class="flex flex-wrap gap-1.5 mb-3">
                ${chip('공부한 날', s.days + '일')}${chip('새 단어', s.newWords)}${chip('마스터', s.newMastered)}${chip('첨삭', s.essays + '문장')}${chip('정답률', s.acc && s.acc.pct != null ? s.acc.pct + '%' : '—')}
            </div>`;
            const btn = busy
                ? `<button disabled class="text-[11px] font-bold px-3 py-1.5 rounded-lg bg-slate-100 text-slate-400"><i class="fa-solid fa-spinner animate-spin mr-1"></i>쓰는 중…</button>`
                : (canWrite
                    ? `<button type="button" onclick="writeStudyReport()" class="text-[11px] font-bold px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white transition-colors"><i class="fa-solid fa-pen-nib mr-1"></i>${rep ? '다시 쓰기' : '정리 쓰기'}</button>`
                    : `<span class="text-[10px] text-slate-400">${ongoing ? '오늘 이미 썼어요 · 내일 다시 쓸 수 있어요' : '확정된 정리예요'}</span>`);

            let body;
            if (busy) {
                body = `<p class="text-[11px] text-slate-400 py-3"><i class="fa-solid fa-spinner animate-spin mr-1"></i>${p.title} 기록과 첨삭 문장을 읽고 있어요… (10~30초)</p>`;
            } else if (rep && rep.r) {
                const r = rep.r;
                const para = (icon, title, text) => text ? `<div class="mt-3">
                    <p class="text-[11px] font-bold text-slate-500 mb-1">${icon} ${title}</p>
                    <p class="text-[12px] text-slate-700 leading-relaxed whitespace-pre-line">${escapeHtml(text)}</p></div>` : '';
                //   첫 판(10/29 오전)은 mistakes 칸이었다 — 그 글도 읽히게 둔다
                const weakRows = (Array.isArray(r.weak) ? r.weak : (r.mistakes || []).map(m => ({ what: m && m.what, how: m && m.tip })))
                    .filter(x => x && x.what).map(x => `<li class="flex gap-2"><span class="shrink-0 text-rose-500 font-black">·</span><span><b class="text-rose-600">${escapeHtml(x.what)}</b>${x.how ? ` <span class="text-slate-600">— ${escapeHtml(x.how)}</span>` : ''}</span></li>`).join('');
                const strong = (r.strong || []).filter(Boolean).map(x => `<span class="text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-100 rounded-lg px-2 py-0.5">${escapeHtml(x)}</span>`).join('');
                const focus = (r.focus || []).filter(Boolean).map(f => `<li>${escapeHtml(f)}</li>`).join('');
                body = `${r.headline ? `<p class="text-sm font-black text-slate-800">${escapeHtml(r.headline)}</p>` : ''}
                    ${para('📅', '한 일', r.did)}
                    ${para('🎯', '내 수준', r.level)}
                    ${para('✍️', '첨삭 평가', r.writing)}
                    ${weakRows ? `<div class="mt-3"><p class="text-[11px] font-bold text-slate-500 mb-1">🔁 약한 곳</p><ul class="space-y-1 text-[12px] leading-relaxed">${weakRows}</ul></div>` : ''}
                    ${strong ? `<div class="mt-3"><p class="text-[11px] font-bold text-slate-500 mb-1">💪 이제 안정적인 것</p><div class="flex flex-wrap gap-1">${strong}</div></div>` : ''}
                    ${focus ? `<div class="mt-3"><p class="text-[11px] font-bold text-slate-500 mb-1">👉 다음 ${p.unit}에 할 것</p><ul class="list-disc pl-5 text-[12px] text-slate-700 space-y-0.5">${focus}</ul></div>` : ''}
                    <p class="text-[10px] text-slate-300 mt-3">${fmtDateSlash(rep.date)}에 썼어요${rep.upto && rep.upto !== rep.date ? ` (${fmtDateSlash(rep.upto)}까지 기록)` : ''}</p>`;
            } else {
                body = `<p class="text-[11px] text-slate-400 py-2">${s.days ? `'정리 쓰기' 를 누르면 AI가 ${p.title} 기록과 첨삭 문장을 읽고 말로 정리해 드려요.` : `${p.title}에는 공부한 기록이 없어요.`}</p>`;
            }

            box.innerHTML = `<div class="flex items-center justify-between gap-2 mb-2 flex-wrap">
                    ${nav}<div class="flex bg-slate-100/80 rounded-xl p-0.5">${modes}</div>
                </div>
                <div class="flex items-center justify-end mb-2">${s.days ? btn : ''}</div>
                ${chips}<div class="bg-white/70 rounded-2xl p-4">${body}</div>`;
        }

        function toggleChartCard(bodyId, btnEl) {
            const body = document.getElementById(bodyId);
            if (!body) return;
            const chevron = btnEl ? btnEl.querySelector('i') : null;
            const isHidden = body.classList.toggle('hidden');
            if (chevron) chevron.style.transform = isHidden ? 'rotate(180deg)' : 'rotate(0deg)';
        }

        function setRecordRange(range) {
            currentRecordRange = range;
            document.querySelectorAll('.record-range-btn').forEach(btn => {
                btn.className = "record-range-btn px-3 py-1.5 rounded-lg text-xs font-bold transition-all text-slate-500";
            });
            const btnMap = { '7d': 'range-btn-7d', '30d': 'range-btn-30d', '1y': 'range-btn-1y', 'custom': 'range-btn-custom' };
            const activeBtn = document.getElementById(btnMap[range]);
            if (activeBtn) activeBtn.className = "record-range-btn px-3 py-1.5 rounded-lg text-xs font-bold transition-all bg-white text-slate-900 shadow-sm";

            const customBox = document.getElementById('record-custom-range-box');
            if (range === 'custom') {
                customBox.classList.remove('hidden');
                const end = new Date();
                const start = new Date();
                start.setDate(end.getDate() - 6);
                document.getElementById('record-custom-start').value = getLocalDateString(start);
                document.getElementById('record-custom-end').value = getLocalDateString(end);
                return; // '적용' 버튼을 눌러야 그려짐
            }
            customBox.classList.add('hidden');

            let days = 7;
            if (range === '30d') days = 30;
            else if (range === '1y') days = 365;

            // [냐냐 요청] 기간에 어울리는 단위로 자동 전환 (1년 → 월). 그 뒤에 단위 버튼으로 바꿀 수 있다
            setRecordUnit(defaultRecordUnit(days), false);

            const end = new Date();
            const start = new Date();
            start.setDate(end.getDate() - (days - 1));
            renderRecordsForRange(start, end);
        }

        function applyCustomRecordRange() {
            const startVal = document.getElementById('record-custom-start').value;
            const endVal = document.getElementById('record-custom-end').value;
            if (!startVal || !endVal) {
                showToast("시작일과 종료일을 모두 선택해 주세요!", "error");
                return;
            }
            const start = new Date(startVal);
            const end = new Date(endVal);
            if (start > end) {
                showToast("시작일이 종료일보다 늦을 수 없어요!", "error");
                return;
            }
            // 직접 고른 기간도 길이에 맞는 단위로 시작 (그 뒤 단위 버튼으로 변경 가능)
            const spanDays = Math.round((end - start) / 86400000) + 1;
            setRecordUnit(defaultRecordUnit(spanDays), false);
            renderRecordsForRange(start, end);
        }

        function getDateRangeArray(start, end) {
            const dates = [];
            const cur = new Date(start);
            cur.setHours(0,0,0,0);
            const endCopy = new Date(end);
            endCopy.setHours(0,0,0,0);
            while (cur <= endCopy) {
                dates.push(getLocalDateString(cur));
                cur.setDate(cur.getDate() + 1);
            }
            return dates;
        }

        // ============================================================
        // [냐냐 요청] 일별 series 를 주/월 단위로 접기
        //   항목마다 합치는 방법이 다르다:
        //     · 횟수(퀴즈·복습·게임·신규 등록…)  → 그 묶음의 합계
        //     · 누적 스냅샷(등록 단어 수·마스터 수) → 그 묶음의 마지막 값 (= 월말/주말 시점)
        //   정답률처럼 비율로 쓰는 값은 그래프 쪽에서 합계로 다시 계산하니까 여기선 안 건드린다.
        //   (합계의 비율이라 '평균의 평균'이 되지 않는다)
        // ============================================================
        //   ⚠️ practiceCount 가 빠져 있어서 활동 그래프의 '연습' 막대가 늘 0 이었다 (2026-10-10 고침)
        const RECORD_SUM_FIELDS = ['quizTotal', 'quizCorrect', 'writeTotal', 'writeCorrect', 'numTotal', 'numCorrect', 'aiSessions', 'newWordsCount', 'newMasteredCount',
                                   'reviewCount', 'practiceCount', 'gameCount', 'newGrammarCount', 'newGrammarMasteredCount', 'newPerfectCount'];
        const RECORD_LAST_FIELDS = ['registeredTotal', 'masteredTotal', 'perfectTotal', 'weakTotal', 'criticalTotal',
                                    'grammarTotal', 'grammarMasteredTotal', 'grammarWeakTotal',
                                    'idiomTotal', 'idiomMasteredTotal', 'idiomWeakTotal'];

        // 그 날짜가 속한 주의 시작(일요일) — 달력이 일요일 시작이라 맞춰준다
        function weekStartOf(ds) {
            const [y, m, d] = ds.split('-').map(Number);
            const dt = new Date(y, m - 1, d);
            dt.setDate(dt.getDate() - dt.getDay());
            return getLocalDateString(dt);
        }

        // [냐냐 요청] 주 라벨은 날짜(07/21)보다 '7월 4주'가 알아보기 쉽다.
        //   주가 시작하는 날(일요일)이 그 달의 몇째 주인지로 센다 — 1~7일=1주, 8~14일=2주 …
        function weekLabelOf(weekStart) {
            const mm = Number(weekStart.slice(5, 7));
            const dd = Number(weekStart.slice(8, 10));
            return `${mm}월 ${Math.floor((dd - 1) / 7) + 1}주`;
        }

        // [냐냐 요청] 일 라벨도 주·월과 같은 말투로 — '07/21' 대신 '7월 21일'
        function dayLabelOf(ds) {
            return `${Number(ds.slice(5, 7))}월 ${Number(ds.slice(8, 10))}일`;
        }

        // 묶음의 시작~끝 (같은 달이면 뒤쪽 달은 생략) — '7월 12일 ~ 18일'
        function spanLabelOf(first, last) {
            if (first === last) return dayLabelOf(first);
            return first.slice(0, 7) === last.slice(0, 7)
                ? `${dayLabelOf(first)} ~ ${Number(last.slice(8, 10))}일`
                : `${dayLabelOf(first)} ~ ${dayLabelOf(last)}`;
        }

        function aggregateRecordSeries(daily, unit) {
            const keyOf = unit === 'month' ? (d => d.date.slice(0, 7))
                        : unit === 'week'  ? (d => weekStartOf(d.date))
                        : (d => d.date);

            const buckets = [];
            const byKey = {};
            daily.forEach(d => {
                const k = keyOf(d);
                let b = byKey[k];
                if (!b) {
                    b = byKey[k] = { _key: k, _days: [] };
                    RECORD_SUM_FIELDS.forEach(f => b[f] = 0);
                    RECORD_LAST_FIELDS.forEach(f => b[f] = null);
                    buckets.push(b);
                }
                b._days.push(d.date);
                RECORD_SUM_FIELDS.forEach(f => b[f] += (d[f] || 0));
                // 마지막 '값이 있는' 날의 스냅샷 (등급별 총계는 예전 날짜엔 null 이라 건너뛴다)
                RECORD_LAST_FIELDS.forEach(f => { if (d[f] !== null && d[f] !== undefined) b[f] = d[f]; });
            });

            buckets.forEach(b => {
                const first = b._days[0];
                const last = b._days[b._days.length - 1];
                b.date = first;                 // 툴팁·정렬용 대표 날짜 (묶음의 첫날)
                // label = 달까지 적은 형태, labelShort = 달을 뗀 형태.
                //   [냐냐 요청] 가로축에서 앞 라벨과 같은 달이면 달을 안 적는다 (7월 21일 · 22일 · 23일 …)
                //   labelMonth 는 그 '같은 달인지' 비교용
                if (unit === 'month') {
                    b.labelMonth = b._key;
                    b.label = b.labelShort = `${Number(b._key.slice(5, 7))}월`;
                    b.fullLabel = `${b._key.slice(0, 4)}년 ${Number(b._key.slice(5, 7))}월`;
                } else if (unit === 'week') {
                    // 라벨은 '7월 4주', 툴팁엔 실제 날짜까지 — 묶음 첫날이 지난달이면 그 달 기준으로 적힌다
                    b.labelMonth = b._key.slice(0, 7);
                    b.label = weekLabelOf(b._key);
                    b.labelShort = b.label.split(' ')[1];                 // '4주'
                    b.fullLabel = `${b._key.slice(0, 4)}년 ${weekLabelOf(b._key)} (${spanLabelOf(first, last)})`;
                } else {
                    b.labelMonth = first.slice(0, 7);
                    b.label = dayLabelOf(first);
                    b.labelShort = `${Number(first.slice(8, 10))}일`;
                    b.fullLabel = `${first.slice(0, 4)}년 ${dayLabelOf(first)}`;
                }
                delete b._days;
            });
            return buckets;
        }

        function renderRecordsForRange(start, end) {
            lastRecordSpan = { start, end };   // 단위 버튼으로 다시 그릴 때 쓴다
            const dateKeys = getDateRangeArray(start, end);
            const allKeysSorted = Object.keys(nyanyaDiary).sort();

            // 누적값(등록 단어/마스터 단어)은 그 날 기록이 없으면 이전 값을 그대로 이어붙임(carry-forward)
            let lastRegistered = 0, lastMastered = 0;
            for (const k of allKeysSorted) {
                if (k < dateKeys[0]) {
                    if (nyanyaDiary[k].registeredTotal !== undefined) lastRegistered = nyanyaDiary[k].registeredTotal;
                    if (nyanyaDiary[k].masteredTotal !== undefined) lastMastered = nyanyaDiary[k].masteredTotal;
                }
            }

            let prevRegistered = null;
            let prevMastered = null;
            const dailySeries = dateKeys.map(date => {
                const log = nyanyaDiary[date];
                if (log) {
                    if (log.registeredTotal !== undefined) lastRegistered = log.registeredTotal;
                    if (log.masteredTotal !== undefined) lastMastered = log.masteredTotal;
                }
                // [냐냐 PATCH] 신규 등록/마스터 수: 명시적 기록이 있으면 그걸 쓰고,
                // 없으면(예전 데이터) '오늘 누적 - 어제 누적'으로 계산
                let newWords = (log && log.newWordsCount) || 0;
                let newMastered = (log && log.newMasteredCount) || 0;
                if (newWords === 0 && prevRegistered !== null && lastRegistered > prevRegistered) {
                    newWords = lastRegistered - prevRegistered;
                }
                if (newMastered === 0 && prevMastered !== null && lastMastered > prevMastered) {
                    newMastered = lastMastered - prevMastered;
                }
                prevRegistered = lastRegistered;
                prevMastered = lastMastered;
                return {
                    date,
                    registeredTotal: lastRegistered,
                    masteredTotal: lastMastered,
                    quizTotal: (log && log.quizTotal) || 0,
                    quizCorrect: (log && log.quizCorrect) || 0,
                    aiSessions: (log && log.aiSessions) || 0,
                    newWordsCount: newWords,
                    newMasteredCount: newMastered,
                    reviewCount: (log && log.reviewCount) || 0,
                    //   [냐냐 지적] 이 두 줄이 없어서 활동 그래프의 '연습' 막대가 늘 0 이었다 (2026-10-10)
                    practiceCount: (log && log.practiceCount) || 0,
                    numTotal: (log && log.numTotal) || 0,
                    gameCount: (log && log.gameCount) || 0,
                    newGrammarCount: (log && log.newGrammarCount) || 0,
                    newGrammarMasteredCount: (log && log.newGrammarMasteredCount) || 0,
                    // [냐냐 PATCH-0배치] 등급별 총계 (오늘부터 쌓임 — 과거 날짜는 undefined)
                    perfectTotal: (log && log.perfectTotal !== undefined) ? log.perfectTotal : null,
                    weakTotal: (log && log.weakTotal !== undefined) ? log.weakTotal : null,
                    criticalTotal: (log && log.criticalTotal !== undefined) ? log.criticalTotal : null,
                    newPerfectCount: (log && log.newPerfectCount) || 0,
                    // [냐냐 요청] 문법표 등급별 총계 (문법표 점수가 생긴 날부터 쌓임)
                    grammarTotal: (log && log.grammarTotal) || 0,
                    grammarMasteredTotal: (log && log.grammarMasteredTotal) || 0,
                    grammarWeakTotal: (log && log.grammarWeakTotal) || 0,
                    // [냐냐 요청] 관용구 등급별 총계 (2026-09-15 부터 쌓임)
                    idiomTotal: (log && log.idiomTotal) || 0,
                    idiomMasteredTotal: (log && log.idiomMasteredTotal) || 0,
                    idiomWeakTotal: (log && log.idiomWeakTotal) || 0
                };
            });

            // [냐냐 요청] 여기서 일/주/월로 접는다. 그래프 4개는 점 개수만 줄어들 뿐 그대로 동작한다
            const series = aggregateRecordSeries(dailySeries, currentRecordUnit);

            const totalQuiz = series.reduce((sum, d) => sum + d.quizTotal, 0);
            const totalQuizCorrect = series.reduce((sum, d) => sum + d.quizCorrect, 0);
            const totalAi = series.reduce((sum, d) => sum + d.aiSessions, 0);
            const totalNewWords = series.reduce((sum, d) => sum + d.newWordsCount, 0);
            const totalNewMastered = series.reduce((sum, d) => sum + d.newMasteredCount, 0);
            const latestRegistered = series.length ? series[series.length - 1].registeredTotal : vocabulary.length;
            const latestMastered = series.length ? series[series.length - 1].masteredTotal : 0;

            document.getElementById('record-stat-words').innerText = `${latestRegistered}개`;
            document.getElementById('record-stat-mastered').innerText = `${latestMastered}개`;
            document.getElementById('record-stat-new-words').innerText = `${totalNewWords}개`;
            document.getElementById('record-stat-new-mastered').innerText = `${totalNewMastered}개`;
            document.getElementById('record-stat-quiz').innerText = `${totalQuizCorrect}/${totalQuiz}`;
            document.getElementById('record-stat-ai').innerText = `${totalAi}회`;
            // [냐냐 PATCH] 문법(단어와 동일 항목) + 복습 + 게임 요약
            const totalReview = series.reduce((sum, d) => sum + (d.reviewCount || 0), 0);
            const totalGame = series.reduce((sum, d) => sum + (d.gameCount || 0), 0);
            const totalNewGrammar = series.reduce((sum, d) => sum + (d.newGrammarCount || 0), 0);
            const totalNewGrammarMastered = series.reduce((sum, d) => sum + (d.newGrammarMasteredCount || 0), 0);
            const grammarTotal = (typeof getGrammarTotalCount === 'function') ? getGrammarTotalCount() : 0;
            const grammarMastered = (typeof getGrammarMasteredCount === 'function') ? getGrammarMasteredCount() : 0;
            const setStat = (id, txt) => { const el = document.getElementById(id); if (el) el.innerText = txt; };
            setStat('record-stat-grammar', `${grammarTotal}개`);
            setStat('record-stat-grammar-mastered', `${grammarMastered}개`);
            setStat('record-stat-new-grammar', `${totalNewGrammar}개`);
            setStat('record-stat-new-grammar-mastered', `${totalNewGrammarMastered}개`);
            setStat('record-stat-review', `${totalReview}개`);
            setStat('record-stat-game', `${totalGame}판`);

            renderRecordLineChart(series);
            renderGrowthDailyChart(series);
            renderActivityChart(series); // [냐냐 PATCH] 퀴즈·AI·복습·게임 통합 그래프 (기존 퀴즈/AI 대체)
            renderGrammarGrowthChart(series); // [냐냐 PATCH] 문법표 성장 그래프
            renderIdiomGrowthChart(series);   // [냐냐 요청] 관용구 성장 그래프
            renderLearnerProfileDisplay();
        }

        //   첨삭 노트는 AI 첨삭 탭에 있으므로, 탭을 옮기고 그 유형만 걸러 놓는다.
        //   (부르던 유형 칩은 없앴지만, 유형으로 걸러 보는 길은 남겨둔다)
        function openAiNotesByIssue(issue) {
            changeTab('ai-feedback');
            if (typeof switchAiMode === 'function') switchAiMode('note');
            if (typeof setAiNoteFilter === 'function') setAiNoteFilter('issue:' + issue);
        }

        // [냐냐 요청] 첨삭 노트의 '약한 문법' 에서 그 문법 노트로 바로 건너뛴다
        // [냐냐 요청] 문법 노트를 팝업으로 들춰본다.
        //   탭을 옮기면 첨삭 노트에서 보던 자리·필터를 잃는다. 확인만 하려던 건데 손해가 크다.
        //   그래서 기본은 팝업, 정말 문법 탭으로 가고 싶으면 아래 버튼으로 간다.
        let _grammarPeekId = null;
        //   [냐냐 요청] ev = 첨삭이 이 노트를 짚은 근거 (문장에서 베껴온 조각).
        //   예전엔 칩 밑에 작게 달려 있었는데, 칩은 이름만 남기고 근거는 여기 위에 낸다.
        function openGrammarPeek(id, ev) {
            const t = getAllGrammarTables().find(x => x.id === id);
            if (!t) { showToast("그 문법 노트를 찾을 수 없어요", "error"); return; }
            _grammarPeekId = id;
            const evBox = document.getElementById('grammar-peek-evidence');
            if (evBox) {
                const e = String(ev || '').trim();
                evBox.classList.toggle('hidden', !e);
                evBox.innerHTML = e
                    ? `<span class="text-slate-400 font-bold">이 노트를 짚은 근거</span> <b class="text-violet-700">${escapeHtml(e)}</b>`
                    : '';
            }

            const gi = GRADE_INFO[getGrammarGrade(id)] || GRADE_INFO.normal;
            const titleEl = document.getElementById('grammar-peek-title');
            if (titleEl) {
                titleEl.innerHTML = `${t.icon ? `<span>${escapeHtml(t.icon)}</span>` : ''}
                    <span class="min-w-0 break-words">${escapeHtml(t.title || '문법 노트')}</span>
                    <span class="px-1.5 py-0.5 rounded-lg text-[10px] font-black ${gi.badge} shrink-0" title="${gi.label}">${formatGrammarScore(id)}</span>
                    ${deleLevelBadgeHtml(grammarDeleLevels[id])}`;
            }
            const body = document.getElementById('grammar-peek-body');
            if (body) {
                const blocks = getNoteBlocks(t)
                    .map(b => b.type === 'text' ? renderNoteTextBlock(b) : renderNoteTableBlock(t, b))
                    .filter(Boolean).join('');
                body.innerHTML = blocks || '<p class="text-xs text-slate-400 py-4 text-center">이 노트에는 아직 내용이 없어요.</p>';
            }
            const goto = document.getElementById('grammar-peek-goto');
            if (goto) goto.onclick = () => { closeGrammarPeek(); goToGrammarNote(id); };
            //   [냐냐 요청] 그 자리에서 바로 고친다 (2026-09-22) — 첨삭에서 노트를 들춰보다
            //   고칠 게 보이면 문법 탭까지 나갔다 오지 않아도 된다. 편집창은 탭과 상관없이 뜬다.
            const edit = document.getElementById('grammar-peek-edit');
            if (edit) edit.onclick = () => { closeGrammarPeek(); openGrammarEditor(id); };

            document.getElementById('grammar-peek-modal').classList.remove('hidden');
        }
        function closeGrammarPeek() {
            _grammarPeekId = null;
            const m = document.getElementById('grammar-peek-modal');
            if (m) m.classList.add('hidden');
        }

        // ============================================================
        // [냐냐 요청] 문법 노트 색인 (2026-09-16).
        //   목록은 나열형이라 '지금 어디쯤' 인지도, '무엇무엇이 있는지' 도 한눈에 안 들어왔다.
        //   주제별 목차를 옆에 띄우고, 제목을 누르면 goToGrammarNote 가 데려간다
        //   (가리고 있던 검색·필터를 걷고 그 주제를 펼치는 일은 그쪽이 이미 한다).
        //   ⚠️ 색인은 필터를 안 본다 — 필터에 걸려 안 보이는 노트도 색인에는 있어야
        //      '찾으러 오는 곳' 노릇을 한다.
        // ============================================================
        function toggleGrammarIndex(force) {
            const panel = document.getElementById('grammar-index-panel');
            const handle = document.getElementById('grammar-index-tab');
            if (!panel) return;
            const open = (force === undefined) ? panel.classList.contains('hidden') : !!force;
            panel.classList.toggle('hidden', !open);
            if (handle) handle.classList.toggle('hidden', open);   // 열려 있으면 손잡이는 숨는다
            grammarIndexOpenPref = open;
            saveGrammarFilterPrefs();
            if (open) renderGrammarIndex();
        }
        function grammarIndexIsOpen() {
            const panel = document.getElementById('grammar-index-panel');
            return !!panel && !panel.classList.contains('hidden');
        }
        //   [냐냐 요청] 색인은 펼친 채로 시작한다 (2026-09-16). 닫아두면 그것도 기억한다.
        //   ⚠️ 좁은 화면에서는 색인이 노트를 통째로 덮어서, 거기서는 닫힌 채로 시작한다.
        let grammarIndexOpenPref = true;
        function applyGrammarIndexDefault() {
            const open = grammarIndexOpenPref && window.innerWidth >= 1024;
            const panel = document.getElementById('grammar-index-panel');
            const handle = document.getElementById('grammar-index-tab');
            if (!panel) return;
            panel.classList.toggle('hidden', !open);
            if (handle) handle.classList.toggle('hidden', open);
            if (open) renderGrammarIndex();
        }

        //   [냐냐 요청] 색인의 주제 접힘은 목록의 접힘과 따로 둔다 (2026-09-16) —
        //   색인에서 주제를 접었다고 목록까지 접히면 찾으러 온 곳이 되레 가려진다.
        let grammarIndexCollapsed = {};
        function toggleGrammarIndexGroup(key) {
            grammarIndexCollapsed[key] = !grammarIndexCollapsed[key];
            renderGrammarIndex();
            saveGrammarFilterPrefs();   // 짐(grammarPrefs)에 들어 있는 값인데 저장을 안 불러서 다음 저장 때 딸려 갔다
        }
        //   [냐냐 요청] 주제 전체 접기 / 펼치기 (2026-09-16).
        //   하나라도 펼쳐져 있으면 '전부 접기', 다 접혀 있으면 '전부 펼치기' 로 움직인다.
        function allGrammarIndexKeys() {
            const keys = new Set();
            getAllGrammarTables().forEach(t => keys.add(grammarTopicKey(t)));
            return [...keys];
        }
        function toggleAllGrammarIndexGroups() {
            const keys = allGrammarIndexKeys();
            const anyOpen = keys.some(k => !grammarIndexCollapsed[k]);
            grammarIndexCollapsed = {};
            if (anyOpen) keys.forEach(k => { grammarIndexCollapsed[k] = true; });
            renderGrammarIndex();
            saveGrammarFilterPrefs();
        }
        function syncGrammarIndexFoldBtn() {
            const btn = document.getElementById('grammar-index-fold-btn');
            const icon = document.getElementById('grammar-index-fold-icon');
            if (!btn || !icon) return;
            const keys = allGrammarIndexKeys();
            const anyOpen = keys.some(k => !grammarIndexCollapsed[k]);
            btn.title = anyOpen ? '주제 전체 접기' : '주제 전체 펼치기';
            icon.className = anyOpen
                ? 'fa-solid fa-down-left-and-up-right-to-center text-[11px]'
                : 'fa-solid fa-up-right-and-down-left-from-center text-[11px]';
        }

        //   견줄 이름 — 글자·숫자만 남긴다 (따옴표·마침표·+ · 괄호 따위를 뺀다)
        function grammarIndexSortKey(title) {
            return String(title || '')
                .replace(/[^0-9A-Za-z\u00C0-\u024F\uAC00-\uD7A3\u3131-\u318E\s]/g, '')
                .replace(/\s+/g, ' ')
                .trim()
                .toLowerCase();
        }

        // ============================================================
        // [냐냐 요청] 색인에서 노트 숨기기 (2026-09-16).
        //   등록할수록 색인이 길어져 찾기가 되레 힘들어진다. 자주 안 보는 노트는
        //   색인에서 빼둘 수 있게 한다 — 목록·검색·복습에는 그대로 있다. 색인에서만 안 보인다.
        //   눈 버튼을 누르면 '숨기기 고르는 중' 이 되고, 그때만 숨긴 것까지 다 보이면서
        //   줄마다 눈 버튼이 생긴다. 이 상태에서는 눌러도 그 노트로 가지 않는다.
        // ============================================================
        let grammarIndexHidden = {};      // { 노트id: true }
        let grammarIndexEditing = false;  // 숨기기 고르는 중
        function toggleGrammarIndexEdit() {
            grammarIndexEditing = !grammarIndexEditing;
            renderGrammarIndex();
        }
        function toggleGrammarIndexHide(id, event) {
            if (event) event.stopPropagation();
            if (grammarIndexHidden[id]) delete grammarIndexHidden[id];
            else grammarIndexHidden[id] = true;
            saveGrammarFilterPrefs();
            renderGrammarIndex();
        }
        function showAllGrammarIndex() {
            grammarIndexHidden = {};
            saveGrammarFilterPrefs();
            renderGrammarIndex();
        }
        function syncGrammarIndexHideBtn() {
            const btn = document.getElementById('grammar-index-hide-btn');
            const icon = document.getElementById('grammar-index-hide-icon');
            if (!btn || !icon) return;
            btn.title = grammarIndexEditing ? '숨기기 고르기 끝내기' : '색인에서 숨기기';
            btn.className = grammarIndexEditing
                ? 'w-9 h-9 rounded-lg bg-violet-600 hover:bg-violet-700 text-white flex items-center justify-center transition-colors'
                : 'w-9 h-9 rounded-lg bg-white hover:bg-slate-100 text-slate-500 flex items-center justify-center transition-colors';
            icon.className = grammarIndexEditing ? 'fa-solid fa-check text-xs' : 'fa-solid fa-eye text-xs';
        }

        function renderGrammarIndex() {
            const box = document.getElementById('grammar-index-body');
            if (!box) return;
            const tables = getAllGrammarTables();
            const groups = {};
            tables.forEach(t => { const k = grammarTopicKey(t); (groups[k] = groups[k] || []).push(t); });
            const order = (typeof GRAMMAR_ICONS !== 'undefined' ? GRAMMAR_ICONS.map(g => g.icon) : []).filter(k => groups[k]);
            if (groups[GRAMMAR_OTHER_TOPIC]) order.push(GRAMMAR_OTHER_TOPIC);
            const hiddenCount = tables.filter(t => grammarIndexHidden[t.id]).length;
            //   고르는 중에만 뜨는 안내 줄 (숨긴 게 있으면 한 번에 되돌리는 버튼도)
            const editBar = grammarIndexEditing
                ? `<div class="flex items-center gap-2 px-2 py-2 rounded-lg bg-violet-50 border border-violet-200">
                        <span class="text-[10px] font-bold text-violet-700 leading-snug flex-1">눈을 눌러 색인에서 빼요. 목록·검색에는 그대로 있어요.</span>
                        ${hiddenCount ? `<button type="button" onclick="showAllGrammarIndex()" class="shrink-0 px-2 py-1 rounded-md bg-white hover:bg-violet-100 text-[10px] font-black text-violet-700 transition-colors">모두 보이기 ${hiddenCount}</button>` : ''}
                   </div>`
                : (hiddenCount ? `<p class="px-2 text-[10px] font-bold text-slate-400">숨긴 노트 ${hiddenCount}개</p>` : '');
            box.innerHTML = editBar + order.map(key => {
                const c = grammarTopicColor(key);
                const icon = key === GRAMMAR_OTHER_TOPIC ? '⭐' : key;
                const collapsed = !!grammarIndexCollapsed[key];
                //   [냐냐 요청] 색인 안에서는 가나다순 — 목록의 정렬(등록순 등)과 상관없이
                //   찾으려는 제목을 눈으로 훑는 곳이라 이름 순이 빠르다. 주제 차례는 그대로.
                //   ⚠️ 문장기호는 빼고 견준다 — 따옴표로 시작하는 제목("'hay' 동사 활용")이
                //      기호 때문에 맨 앞으로 튀어나가 이름 순이 어그러졌다.
                const all = [...groups[key]].sort((a, b) =>
                    grammarIndexSortKey(a.title).localeCompare(grammarIndexSortKey(b.title), 'ko'));
                //   고르는 중에는 숨긴 것까지 다 보여준다 (안 보이면 되돌릴 수가 없다)
                const list = grammarIndexEditing ? all : all.filter(t => !grammarIndexHidden[t.id]);
                if (!list.length) return '';
                const rows = list.map(t => {
                    const gi = GRADE_INFO[getGrammarGrade(t.id)] || GRADE_INFO.normal;
                    const pin = pinnedGrammar[t.id] ? '<i class="fa-solid fa-thumbtack text-[9px] text-violet-400 shrink-0"></i>' : '';
                    const off = !!grammarIndexHidden[t.id];
                    //   [냐냐 요청] 지금 보고 있는 노트는 색으로 짚어준다 (2026-09-16)
                    const on = (typeof grammarSoloId !== 'undefined' && grammarSoloId === t.id);
                    //   [냐냐 지적] title 은 안 단다 — 적힌 게 제목 그대로라,
                    //   마우스를 대면 브라우저 안내가 같은 말을 흰 상자로 한 번 더 띄운다 (2026-09-16)
                    const eye = grammarIndexEditing
                        ? `<span onclick="toggleGrammarIndexHide('${t.id}', event)" title="${off ? '색인에 다시 보이기' : '색인에서 숨기기'}"
                                class="shrink-0 w-6 h-6 rounded-md flex items-center justify-center transition-colors ${off ? 'text-slate-300 hover:text-violet-500' : 'text-violet-500 hover:bg-violet-100'}">
                                <i class="fa-solid ${off ? 'fa-eye-slash' : 'fa-eye'} text-[10px]"></i>
                           </span>`
                        : '';
                    const click = grammarIndexEditing
                        ? `toggleGrammarIndexHide('${t.id}', event)`
                        : `jumpFromGrammarIndex('${t.id}')`;
                    return `<button type="button" onclick="${click}"
                        class="w-full flex items-center gap-1.5 text-left px-2 py-1.5 rounded-lg transition-colors ${off ? 'opacity-40' : ''} ${on ? 'bg-violet-600' : 'hover:bg-violet-50'}">
                        ${eye}
                        ${pin}
                        <span class="text-[11px] font-bold truncate flex-1 min-w-0 ${on ? 'text-white' : 'text-slate-600'}">${escapeHtml(t.title || '(제목 없음)')}</span>
                        <span class="shrink-0 px-1.5 py-0.5 rounded-md text-[10px] font-black ${gi.badge}">${formatGrammarScore(t.id)}</span>
                    </button>`;
                }).join('');
                return `<div class="space-y-0.5">
                    ${/* [냐냐 요청] 접힘 화살표는 개수 옆(오른쪽 끝)으로 (2026-09-16) */''}
                    <button type="button" onclick="toggleGrammarIndexGroup('${key}')"
                        class="w-full flex items-center gap-1.5 px-2 py-1 rounded-lg ${c.b} hover:brightness-95 transition-all text-left">
                        <span class="text-sm shrink-0">${icon}</span>
                        <span class="text-[11px] font-black ${c.t} flex-1 min-w-0 truncate">${escapeHtml(grammarTopicLabel(key))}</span>
                        <span class="text-[10px] font-black ${c.t} opacity-60 shrink-0">${list.length}</span>
                        <i class="fa-solid fa-chevron-down ${c.t} text-[9px] shrink-0 transition-transform" style="${collapsed ? 'transform:rotate(-90deg);' : ''}"></i>
                    </button>
                    <div class="${collapsed ? 'hidden' : ''}">${rows}</div>
                </div>`;
            }).join('');
            if (!box.innerHTML.trim()) box.innerHTML = '<p class="text-xs text-slate-400 text-center py-8 font-semibold">아직 노트가 없어요.</p>';
            syncGrammarIndexFoldBtn();
            syncGrammarIndexHideBtn();
        }
        // ============================================================
        // [냐냐 요청] 색인에서 고르면 그 노트만 보여준다 (2026-09-16).
        //   예전엔 목록 전체를 둔 채 그 자리로 데려다만 놨다. 노트가 길어서, 가고 나서도
        //   위아래로 다른 노트가 붙어 있어 어디까지가 그 노트인지 알기 어려웠다.
        //   ⚠️ 이건 필터가 아니라 '한 노트만 보기' 다 — 다른 필터를 건드리지 않고 그 위에 얹힌다.
        //      푸는 길은 셋: 색인에서 다른 것 고르기 · 요약줄의 '전체 보기' · 새로고침 버튼.
        // ============================================================
        let grammarSoloId = null;
        function clearGrammarSolo() {
            grammarSoloId = null;
            renderGrammarTables();
            window.scrollTo(0, 0);
        }

        function jumpFromGrammarIndex(id) {
            //   좁은 화면에서는 색인이 노트를 덮으니 데려다주고 닫는다
            if (window.innerWidth < 1024) toggleGrammarIndex(false);
            grammarSoloId = id;
            goToGrammarNote(id);
        }

        //   [냐냐 요청] 제목줄의 문법 보유·마스터·약점도 같은 식으로 (2026-09-16)
        function jumpToGrammarStat(kind) {
            if (typeof changeTab === 'function') changeTab('grammar');
            const sb = document.getElementById('grammar-search');
            if (sb && sb.value) { sb.value = ''; }
            document.getElementById('grammar-search-clear')?.classList.add('hidden');
            grammarFilterTopics = [];
            grammarFilterDele = [];
            grammarFilterMastery = (kind === 'mastered') ? 'mastered' : (kind === 'weak' ? 'weak' : 'all');
            if (typeof syncGrammarFilterPanelUI === 'function') syncGrammarFilterPanelUI();
            saveGrammarFilterPrefs();
            renderGrammarTables();
            window.scrollTo(0, 0);
            //   [냐냐 요청] 토스트는 안 띄운다 (2026-09-16) — 요약줄에 이미 적혀 있다
        }

        function goToGrammarNote(id) {
            const t = getAllGrammarTables().find(x => x.id === id);
            if (!t) { showToast("그 문법 노트를 찾을 수 없어요", "error"); return; }
            changeTab('grammar');

            // [냐냐 요청] 데려다 놓기 전에 '가리고 있는 것'을 먼저 다 걷는다.
            //   검색어·주제 필터·마스터 필터가 걸려 있거나 그 주제가 접혀 있으면
            //   노트가 목록에 아예 안 그려진다. 그러면 펼쳐놔도 갈 자리가 없다.
            let 걷어냄 = false;
            const search = document.getElementById('grammar-search');
            if (search && search.value) { search.value = ''; 걷어냄 = true; }
            const clearBtn = document.getElementById('grammar-search-clear');
            if (clearBtn) clearBtn.classList.add('hidden');
            if (grammarFilterTopics.length || grammarFilterMastery !== 'all') {
                걷어냄 = true;
                pendingGrammarTopics = [];
                pendingGrammarMastery = 'all';
                grammarFilterTopics = [];
                grammarFilterMastery = 'all';
                if (typeof syncGrammarFilterPanelUI === 'function') syncGrammarFilterPanelUI();
            }
            delete grammarGroupCollapsed[grammarTopicKey(t)];   // 그 주제는 펼쳐 둔다
            grammarOpenState[id] = true;
            saveGrammarFilterPrefs();
            renderGrammarTables();

            scrollToGrammarNote(id);
            // 검색어·필터를 지웠으면 말해준다. 말없이 지우면 '내 필터가 왜 풀렸지' 가 된다
            //   [냐냐 요청] 색인에서 온 것이면 토스트를 안 띄운다 (2026-09-16) —
            //   색인에 보라색으로 짚어주고 '전체 보기' 도 화면에 떠 있어서 말로 또 할 것 없다.
            if (grammarSoloId === id) {
                /* 조용히 */
            } else {
                showToast(`"${t.title || '문법 노트'}" 로 이동했어요 🔗${걷어냄 ? ' (가리고 있던 검색·필터는 풀었어요)' : ''}`, "info");
            }
        }

        // 그 노트를 화면 가운데로. 위에 sticky 검색줄이 있어서 그 높이만큼 비켜 세운다.
        //   scrollIntoView 는 부드럽게 움직이는 동안 다른 스크롤에 밀려 취소되는 일이 있어서,
        //   자리를 직접 계산해 세우고 한 프레임 뒤에 한 번 더 확인한다.
        function scrollToGrammarNote(id, tries = 0) {
            const body = document.querySelector(`[data-grammar-body="${id}"]`);
            if (!body) {
                if (tries < 5) setTimeout(() => scrollToGrammarNote(id, tries + 1), 120);
                return;
            }
            const card = body.closest('.rounded-2xl') || body;
            const sticky = document.querySelector('#tab-grammar .sticky');
            const offset = (sticky ? sticky.getBoundingClientRect().height : 0) + 70;
            //   ⚠️ behavior:'smooth' 는 쓰지 않는다. 부드럽게 움직이는 동안 탭 전환이 세워둔
            //      스크롤 복원에 밀려 취소되는 일이 있고, 창이 앞에 없을 땐 아예 안 움직인다.
            //      실제로 3천 픽셀 아래 노트로 갈 때 한 픽셀도 안 갔다. 바로 세운다.
            const go = () => {
                const top = card.getBoundingClientRect().top + window.scrollY - offset;
                window.scrollTo(0, Math.max(0, top));
            };
            go();
            setTimeout(go, 220);          // 표가 그려지며 높이가 늘어난 뒤 한 번 더
            flashGrammarNote(card);
        }

        // 어디에 내려놓았는지 눈에 띄게 — 잠깐 노란 테두리
        function flashGrammarNote(card) {
            if (!card) return;
            card.classList.add('ring-4', 'ring-amber-300');
            setTimeout(() => card.classList.remove('ring-4', 'ring-amber-300'), 1600);
        }

        // [냐냐 PATCH] 날짜 표시 형식: 2026-07-09 → 2026/07/09, 축 라벨은 07/09
        function fmtDateSlash(ds) { return (ds || '').replace(/-/g, '/'); }
        function fmtDateShort(ds) { return (ds || '').slice(5).replace('-', '/'); }

        // [냐냐 요청] 가로축 라벨. 예전엔 '전체의 1/7 간격'이라 09/17, 11/08 처럼 아무 날짜에나 찍혀서 지저분했다.
        //   · 일 단위(11일 이상): 1·5·10·15·20·25일 같은 떨어지는 날에만 찍는다
        //   · 그 밖에는 균등 간격이되, 단위별로 넣을 수 있는 개수를 다르게 (월 라벨은 짧아서 더 많이 들어감)
        function recordChartXLabels(series, xOf, height) {
            const n = series.length;
            if (!n) return '';
            const MAX_LABELS = 14;      // 700px 기준으로 이 정도까진 안 겹친다
            // 라벨 사이 최소 간격 (viewBox 단위 ≈ px). 한글 라벨('7월 21일')은 넓어서 넉넉히 띄운다
            const MIN_GAP = currentRecordUnit === 'week' ? 58 : (currentRecordUnit === 'month' ? 30 : 52);

            let idxs;
            if (currentRecordUnit === 'day' && n > 10) {
                // 떨어지는 날에만 — 30·31일은 다음 달 1일과 붙어버리니 뺀다.
                // 기간이 길면 후보를 점점 성기게 (1·5·10… → 1·15 → 1일만)
                const rules = [
                    dd => dd === 1 || (dd % 5 === 0 && dd <= 25),
                    dd => dd === 1 || dd === 15,
                    dd => dd === 1
                ];
                for (const ok of rules) {
                    idxs = series.map((d, i) => i).filter(i => ok(Number(series[i].date.slice(8, 10))));
                    if (idxs.length <= MAX_LABELS) break;
                }
                if (idxs.length > MAX_LABELS) {   // 2년치처럼 1일만 찍어도 많으면 솎아낸다
                    const every = Math.ceil(idxs.length / MAX_LABELS);
                    idxs = idxs.filter((_, k) => k % every === 0);
                }
            } else {
                const every = Math.max(1, Math.ceil(n / MAX_LABELS));
                idxs = series.map((d, i) => i).filter(i => i % every === 0 || i === n - 1);
            }

            // 그래도 붙는 라벨이 있으면 뒤엣것을 버린다.
            // 마지막 라벨은 항상 살리되, 그 바로 앞이 너무 가까우면 앞엣것을 대신 뺀다
            const kept = [];
            let lastX = -Infinity;
            idxs.forEach(i => {
                const x = xOf(i);
                if (x - lastX >= MIN_GAP) { kept.push(i); lastX = x; }
                else if (i === n - 1) { kept.pop(); kept.push(i); lastX = x; }
            });

            // [냐냐 요청] 화면에 실제로 남은 라벨끼리 비교해서, 앞엣것과 같은 달이면 달을 뗀다.
            //   (라벨이 듬성듬성해지면 앞뒤 달이 달라지니 자동으로 달이 다시 붙는다)
            let prevMonth = null;
            return kept.map(i => {
                const d = series[i];
                const txt = (d.labelMonth && d.labelMonth === prevMonth ? d.labelShort : d.label) || fmtDateShort(d.date);
                prevMonth = d.labelMonth;
                return `<text x="${xOf(i).toFixed(1)}" y="${height - 8}" font-size="10" font-weight="700" fill="#475569" text-anchor="middle">${txt}</text>`;
            }).join('');
        }

        // [PATCH] 차트 너비를 기간 길이에 비례해서 늘리지 않고 항상 화면(컨테이너) 폭에 맞춤.
        // viewBox는 고정값(CHART_VIEW_WIDTH)을 쓰고 svg width="100%"로 반응형 처리 →
        // 기간이 길어져도(예: 1년) 좌우로 안 늘어나고 한 화면 안에 다 들어옴.
        const CHART_VIEW_WIDTH = 700;

        // [냐냐 PATCH] Y축 기준선 + 라벨 (세로축 기준점이 없다는 피드백 반영).
        // 마우스를 올리면(데스크탑) 정확한 수치도 <title>로 보이게 함.
        // [냐냐 PATCH-버그수정] 마우스 호버용 title 툴팁이 점이 너무 작아서 잘 안 보였음
        // → 클릭/탭하면 바로 뜨는 방식으로 교체 (모바일에서도 동작함)
        function showChartTooltip(event, tooltipId, text) {
            event.stopPropagation();
            const tooltip = document.getElementById(tooltipId);
            if (!tooltip) return;
            const container = tooltip.parentElement;
            const containerRect = container.getBoundingClientRect();
            const clientX = event.clientX !== undefined ? event.clientX : (event.touches && event.touches[0] ? event.touches[0].clientX : 0);
            const clientY = event.clientY !== undefined ? event.clientY : (event.touches && event.touches[0] ? event.touches[0].clientY : 0);
            let x = clientX - containerRect.left;
            let y = clientY - containerRect.top;
            x = Math.max(30, Math.min(x, containerRect.width - 30));
            tooltip.innerText = text;
            tooltip.style.left = `${x}px`;
            tooltip.style.top = `${Math.max(0, y - 38)}px`;
            tooltip.classList.remove('hidden');
            clearTimeout(tooltip._hideTimer);
            tooltip._hideTimer = setTimeout(() => tooltip.classList.add('hidden'), 2500);
        }

        function recordChartTooltipDiv(id) {
            return `<div id="${id}" class="hidden absolute z-10 bg-slate-900 text-white text-[10px] font-bold px-2 py-1 rounded-lg pointer-events-none whitespace-nowrap -translate-x-1/2" style="left:0; top:0;"></div>`;
        }

        // [냐냐 요청] minVal을 주면 왼쪽 축 하단이 0이 아니라 그 값에서 시작한다
        //   (성장 그래프처럼 이미 쌓인 양이 많을 때 변화폭이 눌려 보이는 걸 방지)
        function recordChartGridlines(maxVal, padding, chartW, chartH, width, suffix = '', minVal = 0) {
            const steps = 4;
            let html = '';
            const span = Math.max(1, maxVal - minVal);
            const valAt = (i) => Math.round(minVal + (span / steps) * i);
            // [냐냐 PATCH] 라벨이 길면(자릿수 많으면) 글씨 크기를 줄여 잘림 방지
            const longest = Math.max(...Array.from({ length: steps + 1 }, (_, i) => `${valAt(i)}${suffix}`.length));
            const fs = longest >= 6 ? 7 : (longest >= 5 ? 8 : 9);
            for (let i = 0; i <= steps; i++) {
                const val = valAt(i);
                const y = padding.top + chartH - (i / steps) * chartH;
                html += `<line x1="${padding.left}" y1="${y.toFixed(1)}" x2="${width - padding.right}" y2="${y.toFixed(1)}" stroke="#f1f5f9" stroke-width="1"/>`;
                html += `<text x="${(padding.left - 5).toFixed(1)}" y="${(y + 3).toFixed(1)}" font-size="${fs}" font-weight="700" fill="#475569" text-anchor="end">${val}${suffix}</text>`;
            }
            return html;
        }

        // [냐냐 요청] 성장 그래프용 축 범위 계산 — 하단 = 조회 시작일의 개수
        //   · 기간 중 단어를 지워서 더 낮아진 값이 있으면 그 값까지 내려서 선이 잘리지 않게 함
        //   · 변화가 거의 없어도 눈금이 겹치지 않도록 최소 폭 4 확보
        function growthAxisRange(values) {
            const vals = (values || []).filter(v => typeof v === 'number' && isFinite(v));
            if (!vals.length) return { min: 0, max: 4 };
            const lo = Math.max(0, Math.floor(Math.min(...vals)));
            const hi = Math.ceil(Math.max(...vals));
            const span = Math.max(4, hi - lo);
            return { min: lo, max: lo + span };
        }

        // [냐냐 요청] 성장 그래프(단어장·문법표·관용구)의 꺾은선은 점선으로 (2026-09-28)
        const GROWTH_LINE_DASH = '5 4';

        // [냐냐 PATCH] 오른쪽 축 라벨 (막대 그래프 기준선). 왼쪽=꺾은선 축, 오른쪽=막대 축
        // [냐냐 요청] 비율 축을 데이터에 맞춰 줄인다 — 20 단위로 올림 (2026-09-15).
        //   늘 0~100 으로 잡아두니 마스터 8% · 약점 1% 짜리 막대가 바닥에 붙어 안 보였다.
        //   20 단위라 20·40·60 을 넘나들 때만 눈금이 바뀐다 — 매번 들썩이지 않는다.
        //   바닥은 0 그대로다 (비율이라 0 이 뜻이 있다).
        function ratioAxisMax(values) {
            const top = Math.max(0, ...values.filter(v => typeof v === 'number' && isFinite(v)));
            return Math.min(100, Math.max(20, Math.ceil(top / 20) * 20));
        }

        function recordChartRightAxis(maxVal, padding, chartH, width, suffix = '', color = '#94a3b8') {
            const steps = 4;
            let html = '';
            const rx = width - padding.right + 6;
            for (let i = 0; i <= steps; i++) {
                const val = Math.round((maxVal / steps) * i);
                const y = padding.top + chartH - (i / steps) * chartH;
                html += `<text x="${rx.toFixed(1)}" y="${(y + 3).toFixed(1)}" font-size="9" font-weight="700" fill="${color}" text-anchor="start">${val}${suffix}</text>`;
            }
            return html;
        }

        // [냐냐 PATCH-0배치] 단어장 성장 — 등록 단어 수(꺾은선) + 마스터·약점 비율(막대 둘, 오른쪽 % 축)
        // [냐냐 요청] 마스터와 약점을 **막대 둘로 가른다** (2026-09-15).
        //   예전엔 완벽·마스터·약점·치명적을 한 막대에 네 단으로 쌓아서, 마스터가 늘었는지
        //   약점이 줄었는지를 한눈에 못 봤다. 카드 머리의 범례는 이미 '마스터 비율 / 약점 비율'
        //   둘이었는데 그래프만 넷이라 서로 어긋나기도 했다.
        //   완벽은 마스터 쪽에, 치명적은 약점 쪽에 합친다 (냐냐님 결정).
        //   문법표 성장 그래프가 이미 이 모양이라 둘이 같아진다.
        //   ⚠️ masteredTotal 은 완벽을 이미 품고 있고(mastered 플래그), weak·critical 은 서로 다른 등급이라
        //      약점 쪽만 둘을 더한다.
        //   ⚠️ 등급 총계는 오늘부터 쌓이기 시작 → 과거 날짜는 비어 있음 (막대 안 그림)
        function renderRecordLineChart(series) {
            const container = document.getElementById('record-line-chart');
            if (series.length === 0) { container.innerHTML = '<p class="text-xs text-slate-400 text-center py-8">데이터가 없어요</p>'; return; }

            const width = CHART_VIEW_WIDTH;
            const height = 180;
            const padding = { top: 16, right: 30, bottom: 28, left: 36 };
            const chartW = width - padding.left - padding.right;
            const chartH = height - padding.top - padding.bottom;

            const pct = (n, total) => (total > 0 && n !== null && n !== undefined) ? (n / total) * 100 : null;
            const withRatio = series.map(d => {
                const tot = d.registeredTotal;
                const perfect = d.perfectTotal;
                const has = (perfect !== null && perfect !== undefined);
                //   '마스터' 는 완벽을 이미 품고 있다. 약점 쪽만 치명적을 더해준다.
                const weakAll = has ? ((d.weakTotal || 0) + (d.criticalTotal || 0)) : null;
                return {
                    ...d,
                    rMaster: pct(d.masteredTotal, tot),     // 막대 ① 마스터(완벽 포함)
                    rWeakAll: pct(weakAll, tot),            // 막대 ② 약점(치명적 포함)
                    rPerfect: pct(perfect, tot),            // 아래 넷은 풍선말에만 쓴다
                    rMastered: has ? pct(Math.max(0, d.masteredTotal - perfect), tot) : null,
                    rWeak: pct(d.weakTotal, tot),
                    rCritical: pct(d.criticalTotal, tot),
                    hasGrade: has
                };
            });

            // [냐냐 요청] 왼쪽 축 하단을 0이 아니라 '조회 시작일의 단어 수'로
            const axis = growthAxisRange(series.map(d => d.registeredTotal));
            const minVal = axis.min;
            const maxVal = axis.max;
            const xInset = Math.min(14, chartW * 0.06);
            const xSpan = chartW - xInset * 2;
            const xStep = series.length > 1 ? xSpan / (series.length - 1) : 0;
            const xOf = (i) => padding.left + xInset + (series.length > 1 ? i * xStep : xSpan / 2);
            const baseY = height - padding.bottom;
            const yOfCount = (val) => padding.top + chartH - ((val - minVal) / (maxVal - minVal)) * chartH;
            const groupWidth = series.length > 0 ? chartW / series.length : chartW;
            const barWidth = Math.min(9, groupWidth * 0.5);

            //   비율 축은 데이터에 맞춰 20 단위로 (늘 100 이면 막대가 바닥에 붙는다)
            const pctMax = ratioAxisMax(withRatio.filter(d => d.hasGrade)
                .reduce((a, d) => a.concat([d.rMaster || 0, d.rWeakAll || 0]), []));
            //   막대 둘을 나란히 — 왼쪽 마스터(완벽 포함), 오른쪽 약점(치명적 포함)
            const GAP = 1.2;
            const half = Math.max(1.5, (barWidth - GAP) / 2);
            let bars = '';
            withRatio.forEach((d, i) => {
                if (!d.hasGrade) return; // 등급 기록이 없는 과거 날짜는 건너뜀
                const mH = ((d.rMaster || 0) / pctMax) * chartH;
                const wH = ((d.rWeakAll || 0) / pctMax) * chartH;
                const mx = xOf(i) - half - GAP / 2;
                const wx = xOf(i) + GAP / 2;
                bars += `<rect x="${mx.toFixed(1)}" y="${(baseY - mH).toFixed(1)}" width="${half.toFixed(1)}" height="${mH.toFixed(1)}" fill="#10b981" opacity="0.85" rx="1"/>`;
                bars += `<rect x="${wx.toFixed(1)}" y="${(baseY - wH).toFixed(1)}" width="${half.toFixed(1)}" height="${wH.toFixed(1)}" fill="#f43f5e" opacity="0.8" rx="1"/>`;
                //   풍선말에는 합치기 전 넷을 그대로 남긴다
                const txt = `${d.fullLabel}: 마스터 ${Math.round(d.rMaster || 0)}% (완벽 ${Math.round(d.rPerfect || 0)}% 포함) · 약점 ${Math.round(d.rWeakAll || 0)}% (치명적 ${Math.round(d.rCritical || 0)}% 포함)`.replace(/'/g, "\\'");
                bars += `<rect x="${(xOf(i) - Math.max(barWidth + 2, 14) / 2).toFixed(1)}" y="${padding.top}" width="${Math.max(barWidth + 2, 14).toFixed(1)}" height="${chartH.toFixed(1)}" fill="transparent" style="cursor:pointer" onclick="showChartTooltip(event, 'record-line-chart-tooltip', '${txt}')"/>`;
            });

            // 등록 단어 수 = 꺾은선 (왼쪽 개수 축)
            const linePath = withRatio.map((d, i) => `${i === 0 ? 'M' : 'L'} ${xOf(i).toFixed(1)} ${yOfCount(d.registeredTotal).toFixed(1)}`).join(' ');
            const lineDots = withRatio.map((d, i) => {
                const cx = xOf(i).toFixed(1);
                const cy = yOfCount(d.registeredTotal).toFixed(1);
                const txt = `${d.fullLabel}: 등록 단어 ${d.registeredTotal}개`.replace(/'/g, "\\'");
                return `<circle cx="${cx}" cy="${cy}" r="2.5" fill="#8b5cf6"/><circle cx="${cx}" cy="${cy}" r="9" fill="transparent" style="cursor:pointer" onclick="showChartTooltip(event, 'record-line-chart-tooltip', '${txt}')"/>`;
            }).join('');

            const anyGrade = withRatio.some(d => d.hasGrade);
            const legend = [
                ['#8b5cf6', '등록 단어(개)'],
                ['#10b981', '마스터 비율(완벽 포함)'],
                ['#f43f5e', '약점 비율(치명적 포함)']
            ].map(([c, l], k) =>
                //   첫째(등록 단어)는 꺾은선이라 점선 표시
                `<span class="inline-flex items-center gap-1"><span style="${k === 0 ? `width:12px;height:0;border-top:2px dashed ${c};` : `width:9px;height:9px;border-radius:2px;background:${c};`}display:inline-block;"></span><span class="text-[10px] font-bold text-slate-600">${l}</span></span>`
            ).join('<span class="mx-1.5"></span>');

            container.innerHTML = `
                ${recordChartTooltipDiv('record-line-chart-tooltip')}
                <svg viewBox="0 0 ${width} ${height}" style="width:100%; height:auto; display:block;" preserveAspectRatio="xMidYMid meet">
                    ${recordChartGridlines(maxVal, padding, chartW, chartH, width, '', minVal)}
                    ${recordChartRightAxis(pctMax, padding, chartH, width, '%', '#10b981')}
                    <line x1="${padding.left}" y1="${baseY}" x2="${width - padding.right}" y2="${baseY}" stroke="#cbd5e1" stroke-width="1"/>
                    ${bars}
                    <path d="${linePath}" fill="none" stroke="#8b5cf6" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="${GROWTH_LINE_DASH}"/>
                    ${lineDots}
                    ${recordChartXLabels(series, xOf, height)}
                </svg>
                <div class="flex items-center justify-center flex-wrap gap-y-1 pt-1.5">${legend}</div>
                ${anyGrade ? '' : '<p class="text-[10px] text-slate-400 text-center font-semibold pt-1">등급 비율은 오늘부터 기록돼요 — 며칠 지나면 막대가 쌓여요!</p>'}
            `;
        }

        // 일별 신규 등록(꺾은선) + 신규 마스터(막대) - 둘 다 갯수 기준, 같은 스케일 공유
        function renderGrowthDailyChart(series) {
            const container = document.getElementById('record-growth-daily-chart');
            if (series.length === 0) { container.innerHTML = '<p class="text-xs text-slate-400 text-center py-8">데이터가 없어요</p>'; return; }

            const width = CHART_VIEW_WIDTH;
            const height = 180;
            const padding = { top: 16, right: 34, bottom: 28, left: 36 };
            const chartW = width - padding.left - padding.right;
            const chartH = height - padding.top - padding.bottom;
            const baseY = height - padding.bottom;

            // [냐냐 PATCH] 신규 등록/마스터 = 단어 + 문법 합산
            series = series.map(d => ({
                ...d,
                _newTotal: (d.newWordsCount || 0) + (d.newGrammarCount || 0),
                _newMasteredTotal: (d.newMasteredCount || 0) + (d.newGrammarMasteredCount || 0)
            }));

            // [냐냐 PATCH] 등록(막대)=왼쪽축, 마스터(선)=오른쪽축 (스케일 분리)
            const leftMax = Math.max(1, ...series.map(d => d._newTotal));
            const rightMax = Math.max(1, ...series.map(d => Math.max(d._newMasteredTotal, d.newPerfectCount || 0)));
            // [냐냐 PATCH] 좌우 여백(inset) — 첫/마지막 막대가 축에 붙어 잘리는 것 방지
            const xInset = Math.min(14, chartW * 0.06);
            const xSpan = chartW - xInset * 2;
            const xStep = series.length > 1 ? xSpan / (series.length - 1) : 0;
            const xOf = (i) => padding.left + xInset + (series.length > 1 ? i * xStep : xSpan / 2);
            const yOf = (val) => padding.top + chartH - (val / leftMax) * chartH;        // 등록 (왼쪽)
            const yOfRight = (val) => padding.top + chartH - (val / rightMax) * chartH;  // 마스터 (오른쪽)
            const groupWidth = series.length > 0 ? chartW / series.length : chartW;
            const barWidth = Math.min(4, groupWidth * 0.24); // 막대 3개라 살짝 좁게

            // [냐냐 PATCH-0배치] 등록(보라, 왼쪽축) + 마스터(초록) + 완벽(찐초록) 막대 3개 (오른쪽축)
            let bars = '';
            series.forEach((d, i) => {
                //   [냐냐 확인] 마스터는 넷팅이라 풀린 날엔 음수다 (9/26 −2). 음수 높이는 SVG 오류라
                //   막대는 0 에서 멈추고, 실제 숫자는 눌렀을 때 뜨는 풀이에 그대로 적힌다 (2026-09-29).
                const rH = Math.max(0, d._newTotal / leftMax) * chartH;
                const mH = Math.max(0, d._newMasteredTotal / rightMax) * chartH;
                const pH = Math.max(0, (d.newPerfectCount || 0) / rightMax) * chartH;
                const bx = xOf(i) - barWidth * 1.5 - 1.5;  // 등록 (보라)
                const mx = xOf(i) - barWidth / 2;           // 마스터 (초록)
                const px = xOf(i) + barWidth / 2 + 1.5;     // 완벽 (찐초록)
                bars += `<rect x="${bx.toFixed(1)}" y="${(baseY - rH).toFixed(1)}" width="${barWidth.toFixed(1)}" height="${rH.toFixed(1)}" fill="#8b5cf6" opacity="0.8" rx="1.5"/>`;
                bars += `<rect x="${mx.toFixed(1)}" y="${(baseY - mH).toFixed(1)}" width="${barWidth.toFixed(1)}" height="${mH.toFixed(1)}" fill="#6ee7b7" opacity="0.9" rx="1.5"/>`;
                bars += `<rect x="${px.toFixed(1)}" y="${(baseY - pH).toFixed(1)}" width="${barWidth.toFixed(1)}" height="${pH.toFixed(1)}" fill="#059669" opacity="0.9" rx="1.5"/>`;
                const text = `${d.fullLabel}: 신규 등록 ${d._newTotal}개 (단어 ${d.newWordsCount||0}+문법 ${d.newGrammarCount||0}) · 신규 마스터 ${d._newMasteredTotal}개 · 신규 완벽 ${d.newPerfectCount||0}개`.replace(/'/g, "\\'");
                bars += `<rect x="${(xOf(i) - Math.max(barWidth * 3 + 3, 16) / 2).toFixed(1)}" y="${padding.top}" width="${Math.max(barWidth * 3 + 3, 16).toFixed(1)}" height="${chartH.toFixed(1)}" fill="transparent" style="cursor:pointer" onclick="showChartTooltip(event, 'record-growth-daily-chart-tooltip', '${text}')"/>`;
            });

            const legend2 = [
                ['#8b5cf6', '신규 등록'],
                ['#6ee7b7', '신규 마스터'],
                ['#059669', '신규 완벽']
            ].map(([c, l]) => `<span class="inline-flex items-center gap-1"><span style="width:9px;height:9px;border-radius:2px;background:${c};display:inline-block;"></span><span class="text-[10px] font-bold text-slate-600">${l}</span></span>`).join('<span class="mx-1.5"></span>');

            container.innerHTML = `
                ${recordChartTooltipDiv('record-growth-daily-chart-tooltip')}
                <svg viewBox="0 0 ${width} ${height}" style="width:100%; height:auto; display:block;" preserveAspectRatio="xMidYMid meet">
                    ${recordChartGridlines(leftMax, padding, chartW, chartH, width, '')}
                    ${recordChartRightAxis(rightMax, padding, chartH, width, '', '#10b981')}
                    <line x1="${padding.left}" y1="${baseY}" x2="${width - padding.right}" y2="${baseY}" stroke="#cbd5e1" stroke-width="1"/>
                    ${bars}
                    ${recordChartXLabels(series, xOf, height)}
                </svg>
                <div class="flex items-center justify-center flex-wrap gap-y-1 pt-1.5">${legend2}</div>
            `;
        }

        // [냐냐 PATCH] 학습 활동 통합 그래프: 총합=꺾은선(왼쪽축), 퀴즈·AI·복습·게임=막대(오른쪽축)
        // 색은 일지 숫자색과 맞춤: 퀴즈=amber, AI=indigo, 복습=sky, 게임=pink
        // [냐냐 PATCH] 신규등록은 값이 워낙 커서 막대만 1/10 축소 표시 (총합·툴팁은 실제 갯수 그대로)
        const ACT_REG_SCALE = 10;
        let activityHidden = []; // 숨긴 카테고리 key 목록 ('_total' 포함 가능)

        function toggleActivityCat(key) {
            const i = activityHidden.indexOf(key);
            if (i >= 0) activityHidden.splice(i, 1); else activityHidden.push(key);
            if (_lastActivitySeries) renderActivityChart(_lastActivitySeries); // 활동 그래프만 다시 그림
        }
        let _lastActivitySeries = null;

        // [냐냐 PATCH] 범례 전체 선택 / 전체 해제
        function setAllActivityCats(showAll) {
            activityHidden = showAll ? [] : ['_total', '_newReg', 'reviewCount', 'practiceCount', 'aiSessions', '_etc'];
            if (_lastActivitySeries) renderActivityChart(_lastActivitySeries);
        }

        function renderActivityChart(series) {
            const container = document.getElementById('record-activity-chart');
            if (!container) return;
            _lastActivitySeries = series; // 범례 토글 시 다시 그리기 위해 보관
            if (series.length === 0) { container.innerHTML = '<p class="text-xs text-slate-400 text-center py-8">데이터가 없어요</p>'; return; }

            const width = CHART_VIEW_WIDTH;
            const height = 200;
            const padding = { top: 18, right: 30, bottom: 28, left: 36 };
            const chartW = width - padding.left - padding.right;
            const chartH = height - padding.top - padding.bottom;
            const baseY = height - padding.bottom;

            //   [냐냐 요청] 일지 표와 같은 갈래로 (2026-09-18) — 퀴즈·게임은 '기타' 로 합치고 '연습' 을 낸다
            const allCats = [
                { key: '_newReg', label: '신규등록', color: '#8b5cf6', scale: ACT_REG_SCALE },
                { key: 'reviewCount', label: '복습', color: '#0ea5e9', scale: 1 },
                { key: 'practiceCount', label: '연습', color: '#f59e0b', scale: 1 },
                { key: 'aiSessions', label: 'AI', color: '#6366f1', scale: 1 },
                { key: '_etc', label: '기타', color: '#ec4899', scale: 1 },
            ];
            // 신규등록(단어+문법) 합산 — 총합엔 실제 갯수 그대로 반영. 기타 = 퀴즈 + 미니게임
            series = series.map(d => ({ ...d,
                practiceCount: dayPracticeCount(d),   // [냐냐 요청] 숫자 쓰기도 연습에 (2026-10-10)
                _newReg: (d.newWordsCount || 0) + (d.newGrammarCount || 0),
                _etc: (d.quizTotal || 0) + (d.gameCount || 0) }));
            const withTotal = series.map(d => ({ ...d, _total: allCats.reduce((s, c) => s + (d[c.key] || 0), 0) }));

            // 보이는 카테고리만 (범례 클릭으로 토글)
            const cats = allCats.filter(c => !activityHidden.includes(c.key));
            const showTotal = !activityHidden.includes('_total');

            // [냐냐 PATCH] 축 — 왼쪽=개별 활동 막대(등록은 ÷10), 오른쪽=총합(실제 갯수)
            const barMax = Math.max(1, ...withTotal.flatMap(d => cats.map(c => (d[c.key] || 0) / c.scale)));
            const totalMax = Math.max(1, ...withTotal.map(d => d._total));

            const xInset = Math.min(14, chartW * 0.06);
            const xSpan = chartW - xInset * 2;
            const xStep = series.length > 1 ? xSpan / (series.length - 1) : 0;
            const xOf = (i) => padding.left + xInset + (series.length > 1 ? i * xStep : xSpan / 2);
            const groupWidth = chartW / series.length;
            const barW = cats.length ? Math.max(2, Math.min(6, (groupWidth * 0.7) / cats.length)) : 4;

            let bars = '';
            withTotal.forEach((d, i) => {
                const groupCenter = xOf(i);
                const totalW = barW * cats.length;
                cats.forEach((c, ci) => {
                    const shown = (d[c.key] || 0) / c.scale; // 등록은 1/10로 그림
                    const barH = (shown / barMax) * chartH;  // 왼쪽 축 기준
                    const bx = groupCenter - totalW / 2 + ci * barW;
                    if (barH > 0) {
                        bars += `<rect x="${bx.toFixed(1)}" y="${(baseY - barH).toFixed(1)}" width="${barW.toFixed(1)}" height="${barH.toFixed(1)}" fill="${c.color}" opacity="0.85" rx="1"/>`;
                    }
                });
                const text = `${d.fullLabel}: 신규등록 ${d._newReg||0} · 복습 ${d.reviewCount||0} · 연습 ${d.practiceCount||0} · AI ${d.aiSessions||0} · 기타 ${d._etc||0} (총 ${d._total}개 활동)`.replace(/'/g, "\\'");
                const hitW = Math.max(totalW, 14);
                bars += `<rect x="${(groupCenter - hitW / 2).toFixed(1)}" y="${padding.top}" width="${hitW.toFixed(1)}" height="${chartH.toFixed(1)}" fill="transparent" style="cursor:pointer" onclick="showChartTooltip(event, 'record-activity-chart-tooltip', '${text}')"/>`;
            });

            // 총합 꺾은선 (오른쪽 축, 실제 갯수 기준, 점선)
            let totalLine = '';
            if (showTotal) {
                const yOfTotal = (val) => padding.top + chartH - (val / totalMax) * chartH;
                const linePath = withTotal.map((d, i) => `${i === 0 ? 'M' : 'L'} ${xOf(i).toFixed(1)} ${yOfTotal(d._total).toFixed(1)}`).join(' ');
                const lineDots = withTotal.map((d, i) => `<circle cx="${xOf(i).toFixed(1)}" cy="${yOfTotal(d._total).toFixed(1)}" r="2.5" fill="#8b5cf6"/>`).join('');
                totalLine = `<path d="${linePath}" fill="none" stroke="#8b5cf6" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="2 2" opacity="0.8"/>${lineDots}`;
            }

            // 범례 (클릭해서 켜고 끄기) — 총합은 맨 뒤 + 전체 선택/해제
            const legendItems = [...allCats, { key: '_total', label: '총합', color: '#8b5cf6', isLine: true }].map(c => {
                const on = !activityHidden.includes(c.key);
                const mark = c.isLine
                    ? `<span class="w-3 h-0 inline-block" style="border-top:2px dashed ${c.color};"></span>`
                    : `<span class="w-2 h-2 rounded-sm inline-block" style="background:${c.color};"></span>`;
                const note = (c.key === '_newReg') ? ` <span class="text-[9px] text-slate-400">(막대 ÷${ACT_REG_SCALE})</span>` : '';
                return `<button type="button" onclick="toggleActivityCat('${c.key}')" class="flex items-center gap-1 text-[10px] font-bold px-1.5 py-0.5 rounded-md transition-all ${on ? 'text-slate-600 bg-white/70' : 'text-slate-300 line-through'}">${mark}${c.label}${note}</button>`;
            }).join('');
            const bulkBtns = `
                <span class="w-px h-3 bg-slate-200 mx-0.5"></span>
                <button type="button" onclick="setAllActivityCats(true)" class="text-[10px] font-bold px-1.5 py-0.5 rounded-md text-slate-500 bg-white/70 hover:bg-white transition-all">전체 선택</button>
                <button type="button" onclick="setAllActivityCats(false)" class="text-[10px] font-bold px-1.5 py-0.5 rounded-md text-slate-500 bg-white/70 hover:bg-white transition-all">전체 해제</button>`;

            container.innerHTML = `
                ${recordChartTooltipDiv('record-activity-chart-tooltip')}
                <div class="flex flex-wrap items-center gap-1.5 mb-2">${legendItems}${bulkBtns}</div>
                <svg viewBox="0 0 ${width} ${height}" style="width:100%; height:auto; display:block;" preserveAspectRatio="xMidYMid meet">
                    ${recordChartGridlines(barMax, padding, chartW, chartH, width, '')}
                    ${showTotal ? recordChartRightAxis(totalMax, padding, chartH, width, '', '#8b5cf6') : ''}
                    <line x1="${padding.left}" y1="${baseY}" x2="${width - padding.right}" y2="${baseY}" stroke="#cbd5e1" stroke-width="1"/>
                    ${bars}
                    ${totalLine}
                    ${recordChartXLabels(series, xOf, height)}
                </svg>
                <p class="text-[10px] text-slate-500 mt-1.5 leading-relaxed">
                    하루에 뭘 얼마나 했는지 보여줘요. 활동별 <b>막대는 왼쪽 축</b>, <b>총합(점선)은 오른쪽 축</b> 기준이에요.
                    총합은 그날 한 활동을 <b>실제 갯수 그대로</b> 다 더한 값이고, 신규등록은 갯수가 많아 다른 활동이 안 보여서 <b>막대만 ${ACT_REG_SCALE}개당 1칸</b>으로 줄여 그렸어요.
                    범례를 눌러 보고 싶은 것만 골라 볼 수 있어요.
                </p>
            `;
        }


        // [냐냐 요청] 관용구 성장 — 등록 관용구(꺾은선) + 마스터·약점 비율(막대 둘) (2026-09-15).
        //   단어장·문법표 성장과 같은 틀이다. 관용구는 일별 스냅샷을 오늘부터 쌓으므로
        //   역산 없이 그 값을 그대로 쓴다 (과거 날짜는 비어 있어 막대를 안 그린다).
        function renderIdiomGrowthChart(series) {
            const container = document.getElementById('record-idiom-chart');
            if (!container) return;
            if (series.length === 0) { container.innerHTML = '<p class="text-xs text-slate-400 text-center py-8">데이터가 없어요</p>'; return; }

            const width = CHART_VIEW_WIDTH;
            const height = 160;
            const padding = { top: 16, right: 34, bottom: 28, left: 36 };
            const chartW = width - padding.left - padding.right;
            const chartH = height - padding.top - padding.bottom;
            const baseY = height - padding.bottom;

            const totOf = (i) => (series[i] && series[i].idiomTotal) || 0;
            const hasData = series.some(d => d && d.idiomTotal);
            const mRatio = (i) => totOf(i) > 0 ? ((series[i].idiomMasteredTotal || 0) / totOf(i)) * 100 : 0;
            const wRatio = (i) => totOf(i) > 0 ? ((series[i].idiomWeakTotal || 0) / totOf(i)) * 100 : 0;

            //   [냐냐 지적] 왼쪽 축이 0부터 시작했다 (2026-09-28). 스냅샷이 9/15 부터라 그 전 날짜가
            //   0 으로 들어가 축 바닥을 끌어내리고, 꺾은선도 0 에서 솟아 있었다.
            //   → 축도 선도 스냅샷이 있는 날만 쓴다 (단어장·문법표처럼 '처음 적힌 날의 개수' 가 바닥).
            const dataIdx = series.map((d, i) => i).filter(i => totOf(i) > 0);
            const axis = growthAxisRange(dataIdx.map(i => totOf(i)));
            const gMin = axis.min, maxVal = axis.max;
            const xInset = Math.min(14, chartW * 0.06);
            const xSpan = chartW - xInset * 2;
            const xStep = series.length > 1 ? xSpan / (series.length - 1) : 0;
            const xOf = (i) => padding.left + xInset + (series.length > 1 ? i * xStep : xSpan / 2);
            const yOfCount = (v) => padding.top + chartH - ((v - gMin) / (maxVal - gMin)) * chartH;
            const groupWidth = chartW / series.length;
            const barWidth = Math.min(6, groupWidth * 0.4);
            const pctMax = ratioAxisMax(series.reduce((a, d, i) => a.concat([mRatio(i), wRatio(i)]), []));

            let bars = '';
            series.forEach((d, i) => {
                if (!totOf(i)) return;            // 스냅샷이 없는 날은 막대를 안 그린다
                const mH = (mRatio(i) / pctMax) * chartH;
                const wH = (wRatio(i) / pctMax) * chartH;
                const half = barWidth / 2;
                bars += `<rect x="${(xOf(i) - barWidth / 2).toFixed(1)}" y="${(baseY - mH).toFixed(1)}" width="${half.toFixed(1)}" height="${mH.toFixed(1)}" fill="#8b5cf6" opacity="0.75" rx="1.5"/>`;
                bars += `<rect x="${xOf(i).toFixed(1)}" y="${(baseY - wH).toFixed(1)}" width="${half.toFixed(1)}" height="${wH.toFixed(1)}" fill="#f43f5e" opacity="0.6" rx="1.5"/>`;
                const text = `${d.fullLabel}: 등록 관용구 ${totOf(i)}개 · 마스터 ${Math.round(mRatio(i))}% · 약점 ${Math.round(wRatio(i))}%`.replace(/'/g, "\\'");
                bars += `<rect x="${(xOf(i) - Math.max(barWidth, 14) / 2).toFixed(1)}" y="${padding.top}" width="${Math.max(barWidth, 14).toFixed(1)}" height="${chartH.toFixed(1)}" fill="transparent" style="cursor:pointer" onclick="showChartTooltip(event, 'record-idiom-chart-tooltip', '${text}')"/>`;
            });

            const linePath = dataIdx.map((i, k) => `${k === 0 ? 'M' : 'L'} ${xOf(i).toFixed(1)} ${yOfCount(totOf(i)).toFixed(1)}`).join(' ');
            const lineDots = dataIdx.map(i => `<circle cx="${xOf(i).toFixed(1)}" cy="${yOfCount(totOf(i)).toFixed(1)}" r="2.5" fill="#8b5cf6"/>`).join('');

            container.innerHTML = `
                ${recordChartTooltipDiv('record-idiom-chart-tooltip')}
                <svg viewBox="0 0 ${width} ${height}" style="width:100%; height:auto; display:block;" preserveAspectRatio="xMidYMid meet">
                    ${recordChartGridlines(maxVal, padding, chartW, chartH, width, '', gMin)}
                    ${recordChartRightAxis(pctMax, padding, chartH, width, '%', '#8b5cf6')}
                    <line x1="${padding.left}" y1="${baseY}" x2="${width - padding.right}" y2="${baseY}" stroke="#cbd5e1" stroke-width="1"/>
                    ${bars}
                    <path d="${linePath}" fill="none" stroke="#8b5cf6" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="${GROWTH_LINE_DASH}"/>
                    ${lineDots}
                    ${recordChartXLabels(series, xOf, height)}
                </svg>
                ${hasData ? '' : '<p class="text-[10px] text-slate-400 text-center font-semibold pt-1">관용구 등급 비율은 오늘부터 기록돼요 — 며칠 지나면 막대가 쌓여요!</p>'}`;
        }

        // [냐냐 PATCH] 문법표 성장: 등록 문법(꺾은선) + 마스터 비율(막대) — 단어장 성장과 동일 형식
        function renderGrammarGrowthChart(series) {
            const container = document.getElementById('record-grammar-chart');
            if (!container) return;
            if (series.length === 0) { container.innerHTML = '<p class="text-xs text-slate-400 text-center py-8">데이터가 없어요</p>'; return; }

            const width = CHART_VIEW_WIDTH;
            const height = 160;
            const padding = { top: 16, right: 34, bottom: 28, left: 36 };
            const chartW = width - padding.left - padding.right;
            const chartH = height - padding.top - padding.bottom;
            const baseY = height - padding.bottom;

            // 문법은 일별 누적 스냅샷이 없으므로 현재 총계에서 역산해 일별 누적 만들기
            const grammarTotalNow = (typeof getGrammarTotalCount === 'function') ? getGrammarTotalCount() : 0;
            const grammarMasteredNow = (typeof getGrammarMasteredCount === 'function') ? getGrammarMasteredCount() : 0;
            const regByDay = new Array(series.length), masByDay = new Array(series.length);
            let regRun = grammarTotalNow, masRun = grammarMasteredNow;
            for (let i = series.length - 1; i >= 0; i--) {
                regByDay[i] = regRun;
                masByDay[i] = masRun;
                regRun = Math.max(0, regRun - (series[i].newGrammarCount || 0));
                masRun = Math.max(0, masRun - (series[i].newGrammarMasteredCount || 0));
            }
            const masteredRatioOf = (i) => regByDay[i] > 0 ? (masByDay[i] / regByDay[i]) * 100 : 0;
            // [냐냐 요청] 약점 비율 — 문법표 점수가 생긴 뒤 찍히는 스냅샷(grammarWeakTotal)을 쓴다.
            //   그 이전 날짜엔 데이터가 없으므로 0으로 둔다 (단어장 등급 스냅샷도 같은 방식으로 시작했음)
            const weakRatioOf = (i) => {
                const d = series[i] || {};
                const tot = d.grammarTotal || 0;
                return tot > 0 ? ((d.grammarWeakTotal || 0) / tot) * 100 : 0;
            };
            const hasWeakData = series.some(d => (d && d.grammarTotal) > 0);

            // [냐냐 요청] 왼쪽 축 하단을 0이 아니라 '조회 시작일의 문법표 수'로
            const gAxis = growthAxisRange(regByDay);
            const gMin = gAxis.min;
            const maxVal = gAxis.max;
            // [냐냐 PATCH] 좌우 여백(inset) — 첫/마지막 막대가 축에 붙어 잘리는 것 방지
            const xInset = Math.min(14, chartW * 0.06);
            const xSpan = chartW - xInset * 2;
            const xStep = series.length > 1 ? xSpan / (series.length - 1) : 0;
            const xOf = (i) => padding.left + xInset + (series.length > 1 ? i * xStep : xSpan / 2);
            const yOfCount = (v) => padding.top + chartH - ((v - gMin) / (maxVal - gMin)) * chartH;
            const groupWidth = chartW / series.length;
            const barWidth = Math.min(6, groupWidth * 0.4);

            //   단어장 성장과 같은 잣대로 비율 축을 줄인다 (20 단위)
            const pctMax = ratioAxisMax(series.reduce((a, d, i) =>
                a.concat([masteredRatioOf(i), hasWeakData ? weakRatioOf(i) : 0]), []));
            let bars = '';
            series.forEach((d, i) => {
                const mBarH = (masteredRatioOf(i) / pctMax) * chartH;
                const wBarH = (weakRatioOf(i) / pctMax) * chartH;
                if (hasWeakData) {
                    // 마스터·약점을 나란히 (단어장 성장과 같은 구성)
                    const half = barWidth / 2;
                    bars += `<rect x="${(xOf(i) - barWidth / 2).toFixed(1)}" y="${(baseY - mBarH).toFixed(1)}" width="${half.toFixed(1)}" height="${mBarH.toFixed(1)}" fill="#14b8a6" opacity="0.7" rx="1.5"/>`;
                    bars += `<rect x="${xOf(i).toFixed(1)}" y="${(baseY - wBarH).toFixed(1)}" width="${half.toFixed(1)}" height="${wBarH.toFixed(1)}" fill="#f43f5e" opacity="0.6" rx="1.5"/>`;
                } else {
                    bars += `<rect x="${(xOf(i) - barWidth / 2).toFixed(1)}" y="${(baseY - mBarH).toFixed(1)}" width="${barWidth.toFixed(1)}" height="${mBarH.toFixed(1)}" fill="#14b8a6" opacity="0.7" rx="1.5"/>`;
                }
                const text = `${d.fullLabel}: 등록 문법 ${regByDay[i]}개 · 마스터 비율 ${Math.round(masteredRatioOf(i))}%${hasWeakData ? ` · 약점 비율 ${Math.round(weakRatioOf(i))}%` : ''}`.replace(/'/g, "\\'");
                bars += `<rect x="${(xOf(i) - Math.max(barWidth, 14) / 2).toFixed(1)}" y="${padding.top}" width="${Math.max(barWidth, 14).toFixed(1)}" height="${chartH.toFixed(1)}" fill="transparent" style="cursor:pointer" onclick="showChartTooltip(event, 'record-grammar-chart-tooltip', '${text}')"/>`;
            });

            const linePath = series.map((d, i) => `${i === 0 ? 'M' : 'L'} ${xOf(i).toFixed(1)} ${yOfCount(regByDay[i]).toFixed(1)}`).join(' ');
            const lineDots = series.map((d, i) => `<circle cx="${xOf(i).toFixed(1)}" cy="${yOfCount(regByDay[i]).toFixed(1)}" r="2.5" fill="#5896cb"/>`).join('');

            container.innerHTML = `
                ${recordChartTooltipDiv('record-grammar-chart-tooltip')}
                <svg viewBox="0 0 ${width} ${height}" style="width:100%; height:auto; display:block;" preserveAspectRatio="xMidYMid meet">
                    ${recordChartGridlines(maxVal, padding, chartW, chartH, width, '', gMin)}
                    ${recordChartRightAxis(pctMax, padding, chartH, width, '%', '#14b8a6')}
                    <line x1="${padding.left}" y1="${baseY}" x2="${width - padding.right}" y2="${baseY}" stroke="#cbd5e1" stroke-width="1"/>
                    ${bars}
                    <path d="${linePath}" fill="none" stroke="#5896cb" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="${GROWTH_LINE_DASH}"/>
                    ${lineDots}
                    ${recordChartXLabels(series, xOf, height)}
                </svg>
            `;
        }

        // [냐냐 PATCH] 제목 헤더 접기/펼치기 (기본 접힘)
        let headerExpanded = false;
        // [냐냐 PATCH] 고정 사이드바의 좌우 위치를 실제 자리(aside)에 맞춰 동기화
        function syncSidebarPosition() {
            const aside = document.getElementById('sidebar-menu');
            const inner = document.getElementById('sidebar-inner');
            if (!aside || !inner) return;
            // 데스크톱(md 이상)에서만 fixed 위치 계산
            if (window.innerWidth >= 768) {
                const rect = aside.getBoundingClientRect();
                inner.style.left = rect.left + 'px';
                inner.style.width = rect.width + 'px';
            } else {
                inner.style.left = '';
                inner.style.width = '';
            }
        }
        window.addEventListener('resize', syncSidebarPosition);
        window.addEventListener('load', syncSidebarPosition);

        // [냐냐 PATCH] 맨 위로 버튼: 스크롤 내리면 나타남
        window.addEventListener('scroll', () => {
            const btn = document.getElementById('scroll-top-btn');
            if (btn) btn.classList.toggle('hidden', window.scrollY < 300);
        });

        // [냐냐 PATCH] 헤더 접기 기능 제거됨. AI연결·동기화·백업 버튼은 헤더에 직접 노출.

        function toggleMobileMenu() {
            if (isMenuCollapsed) expandMobileMenu();
            else collapseMobileMenu();
        }

        //   [냐냐 요청] 폰에서 메뉴는 페이지 맨 위에 펼쳐져서, 탭을 고르려면 위로 끝까지 올라가야 한다.
        //   그래서 탭을 바꿀 때 적는 자리가 늘 맨 위였다 (문법 노트 보다가 갔다 오면 맨 위, 2026-11-10).
        //   메뉴를 펼치는 그 순간의 자리를 따로 적어 두고 changeTab 이 이걸 쓴다.
        let menuOpenScroll = null;   // {tab, y}

        function collapseMobileMenu() {
            menuOpenScroll = null;
            const menu = document.getElementById('sidebar-menu');
            const icon = document.getElementById('menu-toggle-icon');
            menu.classList.add('hidden', 'md:flex');
            icon.className = "fa-solid fa-bars text-sm";
            const label = document.getElementById('menu-toggle-label');
            if (label) label.textContent = '메뉴';
            isMenuCollapsed = true;
        }

        function expandMobileMenu() {
            //   펼치기 전에 적는다 — 메뉴가 위에 끼면 브라우저가 스크롤을 밀어 숫자가 바뀐다
            if (activeTab) menuOpenScroll = { tab: activeTab, y: window.scrollY };
            const menu = document.getElementById('sidebar-menu');
            const icon = document.getElementById('menu-toggle-icon');
            menu.classList.remove('hidden');
            icon.className = "fa-solid fa-xmark text-sm";
            const label = document.getElementById('menu-toggle-label');
            if (label) label.textContent = '닫기';
            isMenuCollapsed = false;
        }

        // ============================================================
        // [냐냐 PATCH] 문법 표 (참고용 표 모음)
        // ============================================================
        let grammarOpenState = {}; // 표별 펼침 상태 기억
        let pinnedGrammar = {}; // [냐냐 PATCH] 고정된 문법 표 (항상 위+열림)
        let masteredGrammar = {}; // [냐냐 PATCH] 마스터한 문법 표 {tableId: true} — 이제 점수에서 자동으로 채워짐
        // [냐냐 요청] 문법표 점수 — 단어와 같은 척도(-10~+10)·같은 등급을 쓴다
        let grammarScores = {};        // {tableId: -10~+10}
        let grammarTransUsed = {};     // {tableId: true} 번역 미션에서 그 문법을 제대로 써본 적 있음 (마스터 자격)
        // [냐냐 요청] 문법 점수가 너무 빨리 찬다 (2026-09-14). {tableId: {d:'날짜', up:그날 받은 플러스}}
        let grammarDayGain = {};
        // [냐냐 요청] 문법 망각곡선 {tableId: {stage, lastWrongDate, lastReviewDate, lastDemoteDate}}
        let grammarReview = {};
        let hiddenDefaultGrammar = []; // [냐냐 PATCH] 삭제(숨김)한 기본 문법 표 id 목록
        let hiddenQuestionTopics = []; // [냐냐 PATCH] 질문 주제 드롭다운에서 숨긴 목록
        let grammarCellHighlights = {}; // [냐냐 PATCH] 문법표 칸별 강조 {tableId: {"ri-ci": true}}
        // [냐냐 요청] 칸 안의 '글씨 일부' 형광펜 (2026-09-10). 칸 통째 강조와 따로 논다.
        //   {tableId: {"블록id:행-열": ["su", "sus"]}} — 자리(숫자)가 아니라 글자를 적어둔다.
        //   그래야 칸 내용을 조금 고쳐도 형광펜이 안 어긋난다. 그 글자가 사라지면 저절로 안 그려진다.
        //   ⚠️ 칸 값 자체는 여전히 맨 글자다 — 표 낱말 훑기·단어 연결·AI 가 전부 글자로 읽기 때문에
        //      칸에 표시를 섞어 넣으면 안 된다. 그래서 색은 따로 적어두고 그릴 때만 입힌다.
        let grammarCellMarks = {};

        // [냐냐 요청] 표 칸 ↔ 단어장 연결 {tableId: {"블록id:행-열": 단어id}}
        //   칸 강조와 같은 방식으로 노트 바깥에 둔다 — 표를 편집해도 안 날아가고 동기화도 따라감.
        //   ⚠️ 이 연결이 있는 칸만 빈칸 채점에서 단어 점수를 건드린다.
        //      즉 "연결이 하나라도 있는 표 = 단어 시험" 이라 따로 켜고 끄는 스위치가 필요 없다.
        let grammarCellWords = {};

        const GRAMMAR_TABLES = [
            {
                id: 'possessive',
                icon: '🫰',
                title: '소유형용사 (mi, tu, su...)',
                desc: '명사 앞에 붙어 "누구의"를 나타내요. 뒤에 오는 명사의 수(단·복수)에 맞춰 변해요. nuestro/vuestro만 성(남·여)도 변해요.',
                headers: ['뜻', '단수 명사 앞', '복수 명사 앞'],
                highlightCols: [0],
                rows: [
                    ['나의', 'mi', 'mis'],
                    ['너의', 'tu', 'tus'],
                    ['그/그녀/당신의', 'su', 'sus'],
                    ['우리의', 'nuestro / nuestra', 'nuestros / nuestras'],
                    ['너희의', 'vuestro / vuestra', 'vuestros / vuestras'],
                    ['그들/당신들의', 'su', 'sus'],
                ],
                note: '예: mi libro (내 책), mis libros (내 책들), nuestra casa (우리 집)'
            },
            {
                id: 'demonstrative',
                icon: '👉',
                title: '지시사 (이 · 그 · 저)',
                desc: '거리에 따라 este(이·가까움) / ese(그·중간) / aquel(저·멀리)로 나뉘고, 각각 성·수에 맞춰 변해요.',
                headers: ['뜻', '남성 단수', '여성 단수', '남성 복수', '여성 복수'],
                highlightCols: [0],
                rows: [
                    ['이 (가까이)', 'este', 'esta', 'estos', 'estas'],
                    ['그 (조금 멀리)', 'ese', 'esa', 'esos', 'esas'],
                    ['저 (멀리)', 'aquel', 'aquella', 'aquellos', 'aquellas'],
                ],
                note: '중성 지시대명사 esto/eso/aquello는 "이것/그것/저것"처럼 특정 명사 없이 막연한 것을 가리킬 때 써요. 예: ¿Qué es esto? (이게 뭐야?)'
            },
            {
                id: 'object-pronoun',
                icon: '🎯',
                title: '목적격 대명사 (me, te, lo, le...)',
                desc: '직접목적격("~을/를")과 간접목적격("~에게")이 있어요. 보통 동사 앞에 와요.',
                headers: ['뜻', '직접목적격 (~을/를)', '간접목적격 (~에게)'],
                highlightCols: [0],
                rows: [
                    ['나', 'me', 'me'],
                    ['너', 'te', 'te'],
                    ['그/그것/당신(남)', 'lo', 'le'],
                    ['그녀/그것/당신(여)', 'la', 'le'],
                    ['우리', 'nos', 'nos'],
                    ['너희', 'os', 'os'],
                    ['그들/그것들/당신들(남)', 'los', 'les'],
                    ['그녀들/그것들/당신들(여)', 'las', 'les'],
                ],
                note: '예: Te veo (너를 봐), Le doy un libro (그에게 책을 줘). 둘 다 쓸 땐 간접+직접 순서: Me lo da (나에게 그것을 줘).'
            },
            {
                id: 'numbers',
                icon: '🔢',
                title: '숫자 (Números)',
                desc: '기수(0~100 주요 숫자). 16~29는 한 단어로 붙여 써요(dieciséis, veintiuno...). 31부터는 y로 연결해요(treinta y uno).',
                headers: ['숫자', '스페인어', '숫자', '스페인어'],
                highlightCols: [0, 2],
                rows: [
                    ['0', 'cero', '16', 'dieciséis'],
                    ['1', 'uno', '17', 'diecisiete'],
                    ['2', 'dos', '18', 'dieciocho'],
                    ['3', 'tres', '19', 'diecinueve'],
                    ['4', 'cuatro', '20', 'veinte'],
                    ['5', 'cinco', '21', 'veintiuno'],
                    ['6', 'seis', '30', 'treinta'],
                    ['7', 'siete', '40', 'cuarenta'],
                    ['8', 'ocho', '50', 'cincuenta'],
                    ['9', 'nueve', '60', 'sesenta'],
                    ['10', 'diez', '70', 'setenta'],
                    ['11', 'once', '80', 'ochenta'],
                    ['12', 'doce', '90', 'noventa'],
                    ['13', 'trece', '100', 'cien'],
                    ['14', 'catorce', '1000', 'mil'],
                    ['15', 'quince', '', ''],
                ],
                note: '예: 31 = treinta y uno, 45 = cuarenta y cinco, 100 = cien (딱 100), 101 = ciento uno'
            },
            {
                id: 'months',
                icon: '📅',
                title: '월 (Meses)',
                desc: '스페인어에서 월 이름은 소문자로 써요. 관사도 안 붙여요.',
                headers: ['한국어', '스페인어', '한국어', '스페인어'],
                highlightCols: [0, 2],
                rows: [
                    ['1월', 'enero', '7월', 'julio'],
                    ['2월', 'febrero', '8월', 'agosto'],
                    ['3월', 'marzo', '9월', 'septiembre'],
                    ['4월', 'abril', '10월', 'octubre'],
                    ['5월', 'mayo', '11월', 'noviembre'],
                    ['6월', 'junio', '12월', 'diciembre'],
                ],
                note: '예: en enero (1월에), el 5 de mayo (5월 5일)'
            },
            {
                id: 'weekdays',
                icon: '🗓️',
                title: '요일 (Días de la semana)',
                desc: '요일도 소문자로 써요. 월요일부터 시작해요. 모두 남성명사예요.',
                headers: ['한국어', '스페인어'],
                highlightCols: [0],
                rows: [
                    ['월요일', 'lunes'],
                    ['화요일', 'martes'],
                    ['수요일', 'miércoles'],
                    ['목요일', 'jueves'],
                    ['금요일', 'viernes'],
                    ['토요일', 'sábado'],
                    ['일요일', 'domingo'],
                ],
                note: '예: el lunes (월요일에), los lunes (매주 월요일). lunes~viernes는 복수형이 단수와 같아요(el lunes → los lunes).'
            },
        ];

        function getAllGrammarTables() {
            // 기본 표 + 사용자 표. 사용자가 기본 표를 수정하면 override로 대체.
            const result = [];
            GRAMMAR_TABLES.forEach(base => {
                if (hiddenDefaultGrammar.includes(base.id)) return; // [냐냐 PATCH] 삭제한 기본 표는 숨김
                const override = customGrammarTables.find(c => c.id === base.id);
                result.push(override ? { ...override, isCustom: !!override._edited } : base);
            });
            // 완전히 새로 만든 사용자 표 (기본 id와 겹치지 않는 것)
            customGrammarTables.forEach(c => {
                if (!GRAMMAR_TABLES.find(b => b.id === c.id)) result.push({ ...c, isCustom: true });
            });
            return result;
        }

        // [냐냐 PATCH] 문법표 통계 헬퍼
        function getGrammarTotalCount() {
            return getAllGrammarTables().length;
        }
        function getGrammarMasteredCount() {
            const ids = new Set(getAllGrammarTables().map(t => t.id));
            return Object.keys(masteredGrammar).filter(id => masteredGrammar[id] && ids.has(id)).length;
        }

        // [냐냐 요청] 문법표 정렬 — 단어장과 같은 방식.
        //   기준은 '등록순' 과 '가나다순' 둘. 같은 버튼을 또 누르면 오름/내림이 뒤집힌다.
        //   기본은 가나다순 (제목으로 찾는 일이 제일 많아서)
        const GSORT_KEY_OF = { newest: 'reg', oldest: 'reg', 'alpha-asc': 'alpha', 'alpha-desc': 'alpha' };
        const GSORT_DEFAULT_OF = { reg: 'newest', alpha: 'alpha-asc' };   // 처음 누를 때의 방향
        const GSORT_FLIP_OF = { newest: 'oldest', oldest: 'newest', 'alpha-asc': 'alpha-desc', 'alpha-desc': 'alpha-asc' };
        const GSORT_BTN_LABEL = { newest: '등록순 ↓', oldest: '등록순 ↑', 'alpha-asc': '가나다 ↓', 'alpha-desc': '가나다 ↑' };
        const GSORT_BASE_LABEL = { reg: '등록순', alpha: '가나다순' };

        let grammarSortMode = 'alpha-asc';

        // [냐냐 요청] 주제별 묶기 ↔ 그냥 목록. 목록일 땐 카드마다 주제 배지를 달아준다
        //   ⚠️ 아래쪽 grammarViewMode 는 '전체 펼치기 3단계' 용이라 이름이 다르다
        let grammarGroupView = 'group';   // 'group' | 'list'
        //   [냐냐 요청] 필터 패널 안의 '보기' 알약 (2026-09-15). 누르면 바로 바뀐다.
        function setGrammarViewMode(btn) {
            grammarGroupView = btn.dataset.gview;
            document.querySelectorAll('.grammar-view-btn').forEach(b => styleFilterPill(b, b === btn));
            saveGrammarFilterPrefs();
            renderGrammarTables();
        }

        function toggleGrammarViewMode() {
            grammarGroupView = (grammarGroupView === 'group') ? 'list' : 'group';
            saveGrammarFilterPrefs();
            renderGrammarTables();
        }
        function syncGrammarViewBtn() {
            const ico = document.getElementById('grammar-view-icon');
            const btn = document.getElementById('grammar-view-btn');
            if (!ico || !btn) return;
            const grouped = (grammarGroupView === 'group');
            ico.className = grouped ? 'fa-solid fa-layer-group' : 'fa-solid fa-list';
            btn.title = grouped ? '주제별로 묶여 있어요 — 눌러서 목록으로' : '목록으로 보고 있어요 — 눌러서 주제별로';
        }

        // ============================================================
        // [냐냐 PATCH-4차] 문법표 🔍 단어 찾기 모드
        //   켜면: 셀 안의 스페인어 단어에 밑줄 + 클릭 가능
        //   클릭 → 등록된 단어면 단어창 열기 (hablo → hablar 처럼 변형형도 원형 찾음)
        //          미등록이면 "등록할까요?" → AI 자동완성으로 바로 등록
        // ============================================================
        let grammarWordLookupMode = false;

        // 켜진 상태를 버튼 색으로 보여준다 (맨 윗줄로 옮겼으니 어디가 켜졌는지 티가 나야 한다)
        function syncGrammarLookupBtn() {
            const btn = document.getElementById('grammar-lookup-btn');
            if (!btn) return;
            const on = grammarWordLookupMode;
            btn.className = `w-10 h-10 rounded-xl border text-sm transition-all flex items-center justify-center ${
                on ? 'bg-sky-50 border-sky-300 text-sky-600' : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-600'}`;
            btn.title = on ? '단어 찾기 끄기' : '🔍 단어 찾기 (표 안의 단어를 눌러 단어장으로)';
        }

        function toggleGrammarWordLookup() {
            grammarWordLookupMode = !grammarWordLookupMode;
            renderGrammarTables();
            showToast(grammarWordLookupMode
                ? "🔍 단어 찾기 켰어요! 표 안의 단어를 눌러보세요"
                : "단어 찾기를 껐어요", "info");
        }

        // 셀 텍스트를 단어 단위로 쪼개서 클릭 가능한 조각으로 만듦
        //   (스페인어 글자만 단어로 취급 — 화살표·슬래시·괄호·숫자는 그대로 둠)
        function buildLookupCellHtml(text) {
            const raw = String(text || '');
            if (!raw.trim()) return '';
            const parts = raw.split(/([A-Za-zÁÉÍÓÚÜÑáéíóúüñ]+)/g);
            return parts.map(seg => {
                if (!/^[A-Za-zÁÉÍÓÚÜÑáéíóúüñ]+$/.test(seg)) return escapeHtml(seg);
                if (seg.length < 2) return escapeHtml(seg); // 한 글자는 건너뜀
                const safe = seg.replace(/'/g, "\\'");
                return `<span onclick="lookupGrammarWord('${safe}')" class="underline decoration-sky-400 decoration-2 underline-offset-2 cursor-pointer hover:text-sky-600 hover:bg-sky-50 rounded px-0.5 transition-colors">${escapeHtml(seg)}</span>`;
            }).join('');
        }

        function lookupGrammarWord(rawWord) {
            const word = String(rawWord || '').trim();
            if (!word) return;

            // 등록된 단어 찾기 (변형형도 원형으로 역추적)
            const found = (typeof findVocabWordByForm === 'function') ? findVocabWordByForm(word) : null;
            if (found) {
                openWordModal(found.id);
                showToast(`"${found.word}" 단어창을 열었어요`, "info");
                return;
            }

            // 미등록 → 등록할지 물어보고, 예면 AI 자동완성까지 실행
            showConfirm(
                `"${word}" 는 아직 단어장에 없어요`,
                "지금 등록할까요? AI가 뜻·품사·예문을 자동으로 채워줘요!",
                () => {
                    openWordModal();
                    _skipContinueRegisterPrompt = true; // [냐냐 PATCH] 문법표에서 온 등록은 '계속 등록?' 안 물어봄
                    const input = document.getElementById('input-word');
                    if (input) {
                        input.value = word;
                        if (typeof handleWordInput === 'function') handleWordInput(word);
                    }
                    setTimeout(() => {
                        if (typeof triggerAiAutofill === 'function') triggerAiAutofill();
                    }, 250);
                },
                { okLabel: '등록할래요', cancelLabel: '아니요', okStyle: 'primary', icon: 'happy' }
            );
        }

        // ============================================================
        // [냐냐 요청] 메모·문법 노트 속 동사·관용구를 눌러 단어 조회 창 (2026-10-08 요청 — 그때 기억에만 적고 코드는 없었다.
        //   2026-10-22 "안 돼..!" 로 알고 실제로 만듦). 범위는 **동사 + 관용구만** (냐냐님 결정 — 다 이으면 밑줄투성이).
        //   어디: 문법 노트 보기 화면의 글·표 칸, 단어 조회 창 메모. 편집창은 안 건드린다.
        //   동사는 활용형도 찾는다(findVocabWordByForm). 두 글자 이하(es·ha·va)는 너무 흔해 잇지 않는다.
        //   관용구는 빈칸([사람] 등)을 뺀 고정 낱말이 두 개 이상인 것만, 글에 그대로 나올 때.
        // ============================================================
        //   [냐냐 지적] 문법 탭이 엄청 버벅인다 (2026-10-26) — 색인 열쇠에 저장 횟수(S3.sentCount)를 넣어서 저장할 때마다 색인이 버려졌고,
        //   다시 만들 땐 낱말마다 findVocabWordByForm 을 돌려 10초 넘게 멈췄다. 데워진 때도 0.5초.
        //   이제 색인은 단어장이 바뀔 때만(단어 수 · 동사 활용 칸 수 · 관용구 수) 다시 만들고,
        //   동사는 '활용형 → 단어' 표를 한 번에 만들어 낱말마다 표를 한 번 찾는다. 관용구는 첫 낱말로 후보만 추린다.
        let _vlinkIdx = null, _vlinkIdxKey = '';
        const vlinkNorm = (x) => String(x || '').toLowerCase().normalize('NFC').trim();
        function vlinkIndexKey() {
            let conj = 0, idi = 0;
            (vocabulary || []).forEach(w => {
                if (w.pos === 'verb') { const c = w.conjugationsByTense || {}; Object.keys(c).forEach(t => { conj += Object.keys(c[t] || {}).length; }); }
                if (Array.isArray(w.idioms)) idi += w.idioms.length;
            });
            return (vocabulary || []).length + ':' + conj + ':' + idi;
        }
        function vlinkIndex() {
            const key = vlinkIndexKey();
            if (_vlinkIdx && _vlinkIdxKey === key) return _vlinkIdx;
            //   동사: 원형과 모든 활용형 → 단어 (재귀형 'me levanto' 는 뒤 낱말 'levanto' 로도)
            const verbs = new Map();
            const putForm = (f, w) => {
                const k = vlinkNorm(f);
                if (!k || k.length < 3) return;
                if (!verbs.has(k)) verbs.set(k, w);
                const last = k.split(/\s+/).pop();
                if (last !== k && last.length >= 3 && !verbs.has(last)) verbs.set(last, w);
            };
            (vocabulary || []).forEach(w => {
                if (w.pos !== 'verb') return;
                putForm(w.word, w);
                putForm(String(w.word || '').replace(/se$/i, ''), w);
                const c = w.conjugationsByTense || {};
                Object.keys(c).forEach(t => Object.keys(c[t] || {}).forEach(pk => putForm(c[t][pk], w)));
                if (w.conjugations) Object.keys(w.conjugations).forEach(pk => putForm(w.conjugations[pk], w));
            });
            //   관용구: 고정 낱말 둘 이상. 첫 낱말로 묶어 둔다
            const byFirst = new Map();
            (vocabulary || []).forEach(w => (Array.isArray(w.idioms) ? w.idioms : []).forEach(it => {
                if (!it || !it.idiom) return;
                const fixed = String(it.idiom).replace(/\[[^\]]*\]|\([^)]*\)/g, ' ').replace(/[¿?¡!.,;:]/g, ' ').replace(/\s+/g, ' ').trim();
                if (fixed.split(' ').length < 2 || /\//.test(fixed)) return;
                const first = vlinkNorm(fixed.split(' ')[0]);
                const esc = fixed.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
                const entry = { re: new RegExp('(?<![\\p{L}])' + esc + '(?![\\p{L}])', 'iu'), len: fixed.length, wid: w.id, iid: it.iid || '' };
                if (!byFirst.has(first)) byFirst.set(first, []);
                byFirst.get(first).push(entry);
            }));
            byFirst.forEach(list => list.sort((a, b) => b.len - a.len));
            _vlinkIdx = { verbs, byFirst };
            _vlinkIdxKey = key;
            return _vlinkIdx;
        }
        function vlinkVerbOf(tok, idx) { return idx.verbs.get(vlinkNorm(tok)) || null; }

        // ============================================================
        // [냐냐 요청] 문법 노트에서 '단어장에 아직 없는 낱말' 을 초록 밑줄로 (2026-10-28)
        //   다 이으면 밑줄투성이(낱말의 69%)라, 거꾸로 안 등록된 것만 — 껐다 켤 수 있게. 필터 패널 '보기' 에 버튼.
        //   켠 상태는 이 기기에만 기억한다. 누르면 '등록할까요?' (예전 🔍 단어 찾기의 lookupGrammarWord 그대로).
        //   빼는 것: 기능어·대명사·소유사·지시사·숫자(첨삭 '단어장에 없어요' 추천과 같은 목록) · 두 글자 이하 ·
        //   ej·inf 같은 약어 · 어미 조각(-aste) · 문장 가운데 대문자(이름).
        //   등록됐는데 그 시제 칸을 안 채운 동사(llueve·olvidó)는 초록으로 뜬다 — 채울 차례라는 신호로 둔다.
        // ============================================================
        let grammarMarkUnreg = false;
        try { grammarMarkUnreg = localStorage.getItem('nyanya_grammar_unreg') === '1'; } catch (e) {}
        function toggleGrammarMarkUnreg() {
            grammarMarkUnreg = !grammarMarkUnreg;
            try { localStorage.setItem('nyanya_grammar_unreg', grammarMarkUnreg ? '1' : '0'); } catch (e) {}
            syncGrammarUnregBtn();
            renderGrammarTables();
        }
        //   맨 윗줄 버튼 — 켜지면 초록 (🔍 단어 찾기 버튼과 같은 꼴)
        function syncGrammarUnregBtn() {
            const b = document.getElementById('grammar-unreg-btn');
            if (!b) return;
            b.className = `w-10 h-10 rounded-xl border text-sm transition-all flex items-center justify-center ${
                grammarMarkUnreg ? 'bg-emerald-50 border-emerald-300 text-emerald-600' : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-600'}`;
            b.title = grammarMarkUnreg ? '단어장에 없는 낱말 표시 끄기' : '단어장에 없는 낱말 표시 (초록 밑줄)';
        }
        //   [냐냐 지적] 등록해도 초록 밑줄이 안 사라져서 버튼을 껐다 켜야 했다 (2026-10-29).
        //   단어 저장 뒤 화면의 초록 낱말만 다시 본다 — 등록된 것은 밑줄을 풀고 동사·관용구 잇기를 다시 돌린다.
        //   노트를 다시 그리지 않으니 스크롤·펼침은 그대로다.
        function refreshGrammarUnregMarks() {
            //   [냐냐 요청] 첨삭 '질문에 답하기' 의 질문 글도 같은 표시를 쓴다 (2026-10-30) — 같이 다시 본다
            const places = [
                [document.getElementById('grammar-tables-container'), GRAMMAR_VLINK_SEL, null],
                [document.getElementById('question-display-text'), null, { unreg: true }]
            ];
            let fresh = false;
            places.forEach(([box, sel, opts]) => {
                const marks = box ? box.querySelectorAll('.ny-unreg[data-unreg]') : [];
                if (!marks.length) return;
                if (!fresh) {
                    vlinkIndex();                    // 단어장이 바뀌었으면 색인·표를 새로 (열쇠가 바뀐다)
                    _unregHave = null;               // 이름만 고친 저장은 열쇠가 그대로라 표를 직접 버린다
                    fresh = true;
                }
                let undone = 0;
                marks.forEach(sp => {
                    if (vlinkIsUnregistered(sp.getAttribute('data-unreg'))) return;
                    sp.replaceWith(document.createTextNode(sp.textContent));
                    undone++;
                });
                if (undone) { box.normalize(); linkVocabIn(box, sel, opts); }
            });
        }
        const VLINK_UNREG_SKIP = /^(ej|inf|adj|adv|ud|uds|vd|vds|etc|pl|sg|masc|fem|pres|pret|imp|fut|cond|subj|ind)$/;
        let _unregHave = null, _unregCache = new Map(), _unregKey = '';
        const vlinkBare = (x) => vlinkNorm(x).normalize('NFD').replace(/[̀-ͯ]/g, '');
        function vlinkIsUnregistered(tok) {
            const k = vlinkNorm(tok), bare = vlinkBare(tok);
            if (bare.length < 3 || VLINK_UNREG_SKIP.test(bare)) return false;
            if (typeof AI_FUNCTION_WORDS !== 'undefined' && (AI_FUNCTION_WORDS.has(k) || AI_FUNCTION_WORDS.has(bare))) return false;
            if (typeof AI_NUMBER_WORDS !== 'undefined' && AI_NUMBER_WORDS.has(bare)) return false;
            //   단어장이 바뀌면 다시 — 열쇠는 동사·관용구 색인과 같다
            if (_unregKey !== _vlinkIdxKey || !_unregHave) {
                _unregKey = _vlinkIdxKey; _unregCache = new Map(); _unregHave = new Set();
                (vocabulary || []).forEach(w => {
                    //   'el/la estudiante' · 'debajo de [장소]' 처럼 여러 낱말로 된 항목은 낱말마다 '있음' 으로 친다
                    String(w.word || '').replace(/\[[^\]]*\]|\([^)]*\)/g, ' ').split(/[^A-Za-zÀ-ÖØ-öø-ÿñÑ]+/).forEach(p => {
                        const b = vlinkBare(p);
                        if (b.length < 3) return;
                        _unregHave.add(b);
                        if (typeof spanishFormVariants === 'function') spanishFormVariants(b).forEach(v => _unregHave.add(v));
                        //   [냐냐 요청] 명사는 -or 만 여성형(-ora)도 '있음' — el profesor 면 profesora 도 (2026-10-29).
                        //   -o ↔ -a 는 다른 낱말이 되는 게 많아서(pesa/peso · punto/punta) 안 한다. 채점(findVocabWordByForm)은 그대로.
                        if (w.pos === 'noun' && /or$/.test(b)) { _unregHave.add(b + 'a'); _unregHave.add(b + 'as'); }
                    });
                });
            }
            if (_unregHave.has(bare)) return false;
            //   표에 없는 것만 활용형까지 찾는다 (낱말마다 돌리면 느려서 — 같은 낱말은 한 번만)
            if (_unregCache.has(bare)) return _unregCache.get(bare);
            const miss = !(typeof findVocabWordByForm === 'function' && findVocabWordByForm(tok));
            _unregCache.set(bare, miss);
            return miss;
        }
        function vlinkSpan(text, attrs) {
            const sp = document.createElement('span');
            sp.className = 'ny-vlink';
            Object.keys(attrs).forEach(a => { if (attrs[a]) sp.setAttribute(a, attrs[a]); });
            sp.textContent = text;
            return sp;
        }
        //   글 한 조각을 [글 | 링크] 조각들로 — 관용구 먼저, 남은 글에서 동사
        function vlinkSplit(text, idx, depth, unreg) {
            const d = depth || 0;
            if (d < 6 && idx.byFirst.size) {
                const cands = [];
                (text.match(/[A-Za-zÀ-ÖØ-öø-ÿñÑ]+/g) || []).forEach(t => { const l = idx.byFirst.get(vlinkNorm(t)); if (l) cands.push(...l); });
                cands.sort((a, b) => b.len - a.len);
                for (const id of cands) {
                    const m = id.re.exec(text);
                    if (!m) continue;
                    return vlinkSplit(text.slice(0, m.index), idx, d + 1, unreg && { ...unreg, tail: false })
                        .concat([vlinkSpan(m[0], { 'data-vlink-w': id.wid, 'data-vlink-i': id.iid })])
                        .concat(vlinkSplit(text.slice(m.index + m[0].length), idx, d + 1, unreg && { ...unreg, head: false }));
                }
            }
            const out = [];
            let last = 0, m;
            const re = /[A-Za-zÀ-ÖØ-öø-ÿñÑ]+/g;
            while ((m = re.exec(text))) {
                const w = vlinkVerbOf(m[0], idx);
                let sp = w ? vlinkSpan(m[0], { 'data-vlink-w': w.id }) : null;
                if (!sp && unreg) {
                    const before = text.slice(0, m.index), after = text.charAt(m.index + m[0].length);
                    const piece = /-$/.test(before) || after === '-'                                          // 어미 조각 -aste
                        || (unreg.head && m.index === 0) || (unreg.tail && m.index + m[0].length === text.length);   // habl<b>é</b>
                    const name = /^[A-ZÁÉÍÓÚÑ]/.test(m[0]) && (/[\p{L},]\s*$/u.test(before)                   // 문장 가운데 대문자
                        || (unreg.lower && !unreg.lower.has(m[0].toLowerCase())));                          // 소문자로는 안 나옴
                    if (!piece && !name && vlinkIsUnregistered(m[0])) {
                        sp = document.createElement('span');
                        sp.className = 'ny-unreg';
                        sp.setAttribute('data-unreg', m[0]);
                        sp.title = '단어장에 없어요 — 눌러서 등록';
                        sp.textContent = m[0];
                    }
                }
                if (!sp) continue;
                if (m.index > last) out.push(document.createTextNode(text.slice(last, m.index)));
                out.push(sp);
                last = m.index + m[0].length;
            }
            if (last < text.length) out.push(document.createTextNode(text.slice(last)));
            return out;
        }
        //   opts.unreg — 노트의 켜고 끄기와 상관없이 안 등록 낱말을 표시한다 (질문에 답하기의 질문 글)
        function linkVocabIn(root, selector, opts) {
            if (!root || typeof vocabulary === 'undefined') return;
            const idx = vlinkIndex();
            const unreg = !!(opts && opts.unreg) || (grammarMarkUnreg && selector === GRAMMAR_VLINK_SEL);
            //   [안 등록 표시] 이름(Juan·Nancy)은 문장 첫머리에 와서 '문장 가운데 대문자' 로는 못 거른다.
            //   이 화면 어디에서도 소문자로 안 나오는 낱말은 이름으로 보고 뺀다
            const lower = new Set();
            if (unreg) (root.textContent.match(/[a-zà-öø-ÿñ][A-Za-zÀ-ÖØ-öø-ÿñÑ]*/g) || []).forEach(x => lower.add(x.toLowerCase()));
            const scopes = selector ? root.querySelectorAll(selector) : [root];
            scopes.forEach(scope => {
                const walker = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT, {
                    acceptNode: (n) => (!/[A-Za-zÀ-ÿñÑ]{3}/.test(n.nodeValue) || n.parentElement.closest('.ny-vlink, .ny-unreg, a, button, input, textarea, [contenteditable="true"]'))
                        ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT
                });
                const nodes = [];
                while (walker.nextNode()) nodes.push(walker.currentNode);
                //   [안 등록 표시] 활용표는 어미만 굵게 쓴다(habl<b>é</b>) — 글 조각이 갈려서 'habl' 이 따로 잡혔다.
                //   같은 칸 안에서 앞뒤 조각에 글자가 붙어 있으면 그 끝의 낱말은 건너뛴다.
                const LET = /[A-Za-zÀ-ÖØ-öø-ÿñÑ]/;
                const blockOf = (x) => x.parentElement && x.parentElement.closest('div, p, li, td, th, h1, h2, h3, h4');
                const glued = (x, dir) => {
                    const gw = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT);
                    gw.currentNode = x;
                    const o = dir < 0 ? gw.previousNode() : gw.nextNode();
                    if (!o || blockOf(o) !== blockOf(x)) return false;
                    return LET.test(dir < 0 ? o.nodeValue.slice(-1) : o.nodeValue.charAt(0));
                };
                const glue = unreg ? nodes.map(x => ({ head: glued(x, -1), tail: glued(x, 1), lower })) : [];
                nodes.forEach((n, ni) => {
                    const parts = vlinkSplit(n.nodeValue, idx, 0, unreg && glue[ni]);
                    if (!parts.some(p => p.nodeType === 1)) return;
                    const frag = document.createDocumentFragment();
                    parts.forEach(p => frag.appendChild(p));
                    n.parentNode.replaceChild(frag, n);
                });
            });
        }
        document.addEventListener('click', (e) => {
            const un = e.target && e.target.closest && e.target.closest('.ny-unreg[data-unreg]');
            if (un) { e.preventDefault(); e.stopPropagation(); lookupGrammarWord(un.getAttribute('data-unreg')); return; }
            const el = e.target && e.target.closest && e.target.closest('.ny-vlink');
            if (!el) return;
            e.preventDefault(); e.stopPropagation();
            const wid = el.getAttribute('data-vlink-w'), iid = el.getAttribute('data-vlink-i');
            if (iid && typeof openIdiomFromAi === 'function') openIdiomFromAi(wid, iid);
            else if (wid && typeof openWordView === 'function') openWordView(wid);
        }, true);
        const GRAMMAR_VLINK_SEL = '.ny-gtable td, .nyanya-rt';

        function renderGrammarTables() {
            const container = document.getElementById('grammar-tables-container');
            if (!container) return;
            const query = (document.getElementById('grammar-search')?.value || '').trim().toLowerCase();
            document.getElementById('grammar-search-clear')?.classList.toggle('hidden', !query);

            let tables = getAllGrammarTables();
            //   [냐냐 요청] '한 노트만 보기' — 색인에서 고른 그 하나만 (검색·필터보다 앞선다)
            if (grammarSoloId) {
                const only = tables.filter(t => t.id === grammarSoloId);
                if (only.length) {
                    document.getElementById('grammar-empty-msg')?.classList.add('hidden');
                    container.innerHTML = only.map(t => renderGrammarNoteCard(t, '', true)).join('');
                    setTimeout(() => requestAnimationFrame(() => linkVocabIn(container, GRAMMAR_VLINK_SEL)), 30);
                    if (typeof updateGrammarFilterBadge === 'function') updateGrammarFilterBadge();
                    if (typeof renderGrammarFilterSummary === 'function') renderGrammarFilterSummary();
                    if (typeof renderGrammarHintBar === 'function') renderGrammarHintBar();
                    if (typeof grammarIndexIsOpen === 'function' && grammarIndexIsOpen()) renderGrammarIndex();
                    return;
                }
                grammarSoloId = null;   // 지워진 노트면 그냥 푼다
            }
            if (query) {
                tables = tables.filter(t => {
                    // [냐냐 요청] 블록 전체를 훑는다 — 글 블록 여러 개, 표 블록 여러 개 모두 검색됨
                    const parts = [t.title];
                    getNoteBlocks(t).forEach(b => {
                        if (b.type === 'text') parts.push(richTextToPlain(b.html));
                        else parts.push(b.caption || '', ...(b.headerRows || []).flat(), ...((b.rows || []).flat()));
                    });
                    const haystack = parts.join(' ').toLowerCase();
                    return haystack.includes(query);
                });
            }

            // [냐냐 PATCH] 마스터 상태 필터
            if (grammarFilterDele.length) {
                tables = tables.filter(t => {
                    const lv = normDeleLevel(grammarDeleLevels[t.id]) || '';
                    return !lv || grammarFilterDele.includes(lv);   // 레벨 없는 건 안 거른다
                });
            }
            if (grammarFilterMastery === 'mastered') tables = tables.filter(t => masteredGrammar[t.id]);
            else if (grammarFilterMastery === 'not-mastered') tables = tables.filter(t => !masteredGrammar[t.id]);
            // [냐냐 요청] 약점 문법표만 보기 (단어장의 약점 필터와 같은 기준)
            else if (grammarFilterMastery === 'weak') tables = tables.filter(t => ['weak', 'critical'].includes(getGrammarGrade(t.id)));
            // [냐냐 PATCH] 아이콘 주제 필터 (여러 개 선택 가능, 빈 배열=전체)
            if (grammarFilterTopics.length > 0) tables = tables.filter(t => grammarFilterTopics.includes(grammarTopicKey(t)));

            document.getElementById('grammar-empty-msg')?.classList.toggle('hidden', tables.length > 0);

            // [냐냐 요청] 정렬: 등록순(최신/오래된) · 가나다순(오름/내림). 'oldest' 는 원래 순서 그대로
            const byTitle = (a, b) => String(a.title || '').localeCompare(String(b.title || ''), 'ko');
            if (grammarSortMode === 'newest') tables = [...tables].reverse();
            else if (grammarSortMode === 'alpha-asc') tables = [...tables].sort(byTitle);
            else if (grammarSortMode === 'alpha-desc') tables = [...tables].sort((a, b) => byTitle(b, a));
            // [냐냐 PATCH] 고정된 표를 맨 위로 정렬 (고정끼리는 정렬된 순서 유지)
            tables = [...tables].sort((a, b) => (pinnedGrammar[b.id] ? 1 : 0) - (pinnedGrammar[a.id] ? 1 : 0));

            // [냐냐 요청] 검색·필터 중이 아니면 주제별로 묶어서 보여준다
            //   (주제 헤더는 펼친 채로 노트 제목을 나열하고, 노트 상세만 접힘)
            //   '목록으로 보기' 를 켜두면 검색·필터가 없어도 묶지 않는다
            const useGroups = grammarGroupView === 'group' && !query && grammarFilterTopics.length === 0 && grammarFilterMastery === 'all';
            container.innerHTML = useGroups
                ? renderGrammarGrouped(tables)
                : tables.map(t => renderGrammarNoteCard(t, query, true)).join('');
            setTimeout(() => requestAnimationFrame(() => linkVocabIn(container, GRAMMAR_VLINK_SEL)), 30);   // [냐냐 요청] 동사·관용구 누르기

            // [냐냐 PATCH] 필터 뱃지 + 요약 줄 갱신
            if (typeof updateGrammarFilterBadge === 'function') updateGrammarFilterBadge();
            if (typeof renderGrammarFilterSummary === 'function') renderGrammarFilterSummary();
            if (typeof syncGrammarExpandBtn === 'function') syncGrammarExpandBtn();
            if (typeof syncGrammarViewBtn === 'function') syncGrammarViewBtn();
            if (typeof syncGrammarLookupBtn === 'function') syncGrammarLookupBtn();
            syncGrammarUnregBtn();
            if (typeof renderGrammarHintBar === 'function') renderGrammarHintBar();
            //   [냐냐 요청] 색인이 열려 있으면 같이 새로 그린다 (점수·제목이 바뀌었을 수 있다)
            if (typeof grammarIndexIsOpen === 'function' && grammarIndexIsOpen()) renderGrammarIndex();
        }

        // [냐냐 요청] 주제별 그룹 렌더 — 주제 헤더(접기 가능) 아래에 그 주제 노트들
        let grammarGroupCollapsed = {}; // {주제키: true} 접힌 주제. 없으면 펼침(기본)
        function toggleGrammarGroup(key) {
            grammarGroupCollapsed[key] = !grammarGroupCollapsed[key];
            saveGrammarFilterPrefs();   // [냐냐 요청] 접어둔 주제도 기억
            renderGrammarTables();
        }
        function renderGrammarGrouped(tables) {
            if (!tables.length) return '';
            // 주제별로 묶기 (tables 는 이미 정렬·고정 반영된 순서라 그룹 안 순서도 그대로 유지됨)
            const groups = {};
            tables.forEach(t => { const k = grammarTopicKey(t); (groups[k] = groups[k] || []).push(t); });
            // 주제 순서: 주제 관리에서 정한 순서 → 맨 끝에 '기타'
            const order = (typeof GRAMMAR_ICONS !== 'undefined' ? GRAMMAR_ICONS.map(g => g.icon) : []).filter(k => groups[k]);
            if (groups[GRAMMAR_OTHER_TOPIC]) order.push(GRAMMAR_OTHER_TOPIC);
            return order.map(key => {
                const list = groups[key];
                const collapsed = !!grammarGroupCollapsed[key];
                const c = grammarTopicColor(key);
                const icon = key === GRAMMAR_OTHER_TOPIC ? '⭐' : key;
                const label = grammarTopicLabel(key);
                const cards = list.map(t => renderGrammarNoteCard(t, '')).join('');
                // [냐냐 요청] 주제 줄은 배경색 + 큰 글씨로 강조 (접혀 있을 때 이게 목차 역할)
                return `
                    <div class="space-y-2">
                        <button type="button" onclick="toggleGrammarGroup('${key}')" class="w-full flex items-center gap-2.5 px-4 py-3 rounded-2xl border ${c.b} ${c.r} hover:brightness-95 transition-all text-left">
                            <i class="fa-solid fa-chevron-down ${c.t} text-xs transition-transform shrink-0" style="${collapsed ? 'transform:rotate(-90deg);' : ''}"></i>
                            <span class="text-xl shrink-0">${icon}</span>
                            <span class="text-base font-extrabold ${c.t} flex-1 min-w-0 truncate">${escapeHtml(label)}</span>
                            <span class="text-xs font-black ${c.t} opacity-60 shrink-0">${list.length}</span>
                        </button>
                        <div class="${collapsed ? 'hidden' : ''} space-y-3">${cards}</div>
                    </div>`;
            }).join('');
        }

        // [냐냐 요청] 노트 카드 하나 — 그룹 모드·일반 모드가 공유
        //   showTopicBadge: 그룹으로 안 묶일 때(검색·필터 중)만 카드에 주제를 적어준다

        function renderGrammarNoteCard(t, query, showTopicBadge) {
                // [냐냐 요청] 노트 = 블록 목록 — 글 블록과 표 블록을 저장된 순서 그대로 그린다
                //   [냐냐 지적] 문법 탭 버벅임 (2026-10-26) — 접힌 노트의 본문까지 다 그려서 요소가 4,400 개였다(배치만 0.1초).
                //   본문은 펼친 노트만 그리고, 접힌 노트는 빈 칸으로 두었다가 펼칠 때 채운다 (toggleGrammarTable → fillGrammarNoteBody).
                const blocksHtml = '';
                // 펼침 상태 유지 (검색 중이면 다 펼침, 아니면 기존 상태/첫번째만)
                const isOpen = query ? true : (pinnedGrammar[t.id] ? true : (grammarOpenState[t.id] !== undefined ? grammarOpenState[t.id] : false));
                const editBtns = `
                    <span class="flex items-center gap-1 shrink-0" onclick="event.stopPropagation();">
                        ${(() => {
                            // [냐냐 요청] 점수를 접은 상태에서도 보이게 — 마스터 체크 바로 왼쪽에.
                            //   펼치면 아래쪽(빈칸 채우기 옆)에도 같은 배지가 있지만, 목록만 훑을 때 점수가 안 보였다
                            const gi = GRADE_INFO[getGrammarGrade(t.id)] || GRADE_INFO.normal;
                            //   [냐냐 요청] 제목 줄에서는 뺀다 (2026-09-15) — 아래에 이미 나와서 복잡했다
                            return '';
                        })()}
                        ${/* [냐냐 요청] 마스터·약점을 한 버튼으로 (2026-09-15) */''}
                        ${gradeCycleBtnHtml(getGrammarGrade(t.id), `cycleGrammarGrade('${t.id}', event)`)}
                        <button onclick="togglePinGrammar('${t.id}')" title="${pinnedGrammar[t.id] ? '고정 해제' : '위에 고정 (항상 열림)'}" class="w-7 h-7 rounded-lg flex items-center justify-center transition-colors ${pinnedGrammar[t.id] ? 'text-[#5896cb] bg-blue-50' : 'text-slate-400 hover:text-[#5896cb] hover:bg-blue-50'}"><i class="fa-solid fa-thumbtack text-xs"></i></button>
                        <button onclick="openGrammarEditor('${t.id}')" title="수정" class="w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:text-violet-600 hover:bg-violet-50 transition-colors"><i class="fa-solid fa-pen text-xs"></i></button>
<!-- [냐냐 요청] 단어 찾기(돋보기)는 표 하나가 아니라 전체에 걸리는 모드라, 카드에서 빼고
                             맨 윗줄 검색창 옆으로 옮겼다 (카드에 있으니 그 표만 켜지는 것처럼 보였다) -->
                        <!-- [냐냐 요청] 연결 상태 색·숫자 배지는 뺐다 — 다른 아이콘들과 같은 모양으로 -->
                        <button onclick="openGrammarWordLinkFor('${t.id}')" title="단어 연결 (표 칸을 단어장과 이어두기)" class="w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:text-violet-600 hover:bg-violet-50 transition-colors"><i class="fa-solid fa-link text-xs"></i></button>
                        <button onclick="deleteGrammarTable('${t.id}')" title="삭제" class="w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:text-red-500 hover:bg-red-50 transition-colors"><i class="fa-solid fa-trash text-xs"></i></button>
                    </span>`;
                // [냐냐 요청] 배지 대신 카드 테두리·배경색으로 등급 표시 (단어장 카드와 같은 방식)
                const grade = getGrammarGrade(t.id);
                const cardStyle =
                      grade === 'perfect'  ? 'border-2 border-emerald-500 bg-emerald-50/70 shadow-sm'
                    : grade === 'mastered' ? 'border border-emerald-200 bg-emerald-50/30 shadow-xs'
                    : grade === 'critical' ? 'border-2 border-red-300 bg-red-50/60 shadow-xs'
                    : grade === 'weak'     ? 'border-2 border-amber-300 bg-amber-50/50 shadow-xs'
                    :                        'border border-slate-200 shadow-sm bg-white';
                return `
                    <div class="ny-gcard rounded-2xl overflow-hidden ${cardStyle}">
                        <div class="w-full flex items-center justify-between gap-2 px-5 py-2.5">
                            <button type="button" onclick="toggleGrammarTable('${t.id}')" class="flex items-center gap-2.5 min-w-0 text-left flex-1">
                                <!-- [냐냐 요청] 노트 아이콘은 주제 아이콘과 같아서 뺐다 (그룹 헤더에 이미 있음).
                                     그룹으로 안 묶이는 검색·필터 중에만 표시 -->
                                ${showTopicBadge ? `<span class="text-2xl shrink-0">${t.icon || '📋'}</span>` : ''}
                                <div class="min-w-0 flex-1">
                                    <!-- 주제 배지도 마찬가지 -->
                                    ${showTopicBadge && grammarTopicKey(t) !== GRAMMAR_OTHER_TOPIC ? (() => { const c = grammarTopicColor(grammarTopicKey(t)); return `<span class="inline-block mb-1 text-[10px] font-bold ${c.t} ${c.b} px-1.5 py-0.5 rounded-md">${escapeHtml(grammarTopicLabel(grammarTopicKey(t)))}</span>`; })() : ''}
                                    <div class="flex items-center gap-1.5 min-w-0">
                                        <!-- [냐냐 요청] 제목은 살짝 연한 회색 (주제 줄이 강조라 노트 제목까지 새까맣면 무거움) -->
                                        <span class="font-extrabold text-slate-600 text-sm truncate">${escapeHtml(t.title || '(제목 없음)')}</span>
                                    </div>
                                </div>
                            </button>
                            ${editBtns}
                            <i class="fa-solid fa-chevron-down text-slate-400 text-xs transition-transform shrink-0 cursor-pointer" data-grammar-chevron="${t.id}" onclick="toggleGrammarTable('${t.id}')" style="${isOpen ? 'transform:rotate(180deg);' : ''}"></i>
                        </div>
                        <div class="${isOpen ? '' : 'hidden'} px-5 pb-5 space-y-3" data-grammar-body="${t.id}"${isOpen ? '' : ' data-lazy="1"'}>
                            ${isOpen ? grammarNoteBlocksHtml(t) : ''}
                            <!-- [냐냐 요청] 읽다가 바로 연습으로 이어가기 (헤더 아이콘이 많아서 여기에 둠) -->
                            <div class="flex items-center gap-2 pt-1">
                                <button type="button" onclick="startTranslationWithGrammar('${t.id}')" class="flex-1 py-2 rounded-xl border border-violet-200 bg-violet-50 hover:bg-violet-100 text-violet-700 text-xs font-bold transition-all active:scale-95">
                                    <i class="fa-solid fa-pen-nib mr-1"></i> 이 문법으로 번역 연습
                                </button>
                                <button type="button" onclick="startGrammarFillForTable('${t.id}')" class="flex-1 py-2 rounded-xl border border-[#c3d9ec] bg-[#eef5fb] hover:bg-[#dfeaf6] text-[#2c5578] text-xs font-bold transition-all active:scale-95">
                                    <i class="fa-solid fa-table-cells mr-1"></i> 빈칸 채우기
                                </button>
                                <!-- [냐냐 요청] 이 노트의 점수 — 단어 카드의 점수 배지와 같은 색·같은 척도 -->
                                ${(() => {
                                    const gi = GRADE_INFO[getGrammarGrade(t.id)] || GRADE_INFO.normal;
                                    return `${deleLevelBadgeHtml(grammarDeleLevels[t.id])}<span class="shrink-0 px-2.5 py-2 rounded-xl text-[11px] font-black ${gi.badge} select-none" title="${gi.label} · 이 노트의 점수 (${SCORE_MIN} ~ ${SCORE_MAX})">${formatGrammarScore(t.id)}</span>`;
                                })()}
                            </div>
                        </div>
                    </div>
                `;
        }

        function grammarNoteBlocksHtml(t) {
            return getNoteBlocks(t)
                .map(b => b.type === 'text' ? renderNoteTextBlock(b) : renderNoteTableBlock(t, b))
                .filter(Boolean)
                .join('');
        }
        //   접힌 채로 그렸던 노트를 펼칠 때 본문을 채운다 (버튼 줄 앞에 끼운다)
        function fillGrammarNoteBody(id) {
            const body = document.querySelector(`[data-grammar-body="${id}"]`);
            if (!body || !body.hasAttribute('data-lazy')) return;
            const t = (getAllGrammarTables() || []).find(x => x.id === id);
            if (!t) return;
            body.removeAttribute('data-lazy');
            body.insertAdjacentHTML('afterbegin', grammarNoteBlocksHtml(t));
            if (typeof linkVocabIn === 'function') setTimeout(() => linkVocabIn(body, GRAMMAR_VLINK_SEL), 30);
        }

        // [냐냐 요청] 조회 화면 — 글 블록
        //   style:'tip' 이면 예전 '표 아래 노트'처럼 💡 회색 상자로, 아니면 그냥 본문으로
        function renderNoteTextBlock(b) {
            if (!b.html || !richTextToPlain(b.html)) return '';
            if (b.style === 'tip') {
                return `<div class="text-sm text-slate-700 bg-slate-50 rounded-lg px-3 py-2.5 flex gap-2"><span class="shrink-0">💡</span><span class="nyanya-rt flex-1">${renderRichText(b.html)}</span></div>`;
            }
            return `<div class="nyanya-rt text-sm text-slate-800">${renderRichText(b.html)}</div>`;
        }

        // [냐냐 요청] 조회 화면 — 표 블록 (헤더 여러 줄 + 병합 + 칸/열 강조)
        function renderNoteTableBlock(t, b) {
            if (!tableBlockHasContent(b)) return '';   // 빈 표는 안 그림
            const cellHl = noteCellHighlights(t.id, b.id);   // {"행-열": true}
            const cellMk = noteCellMarks(t.id, b.id);        // {"행-열": ["형광펜 칠한 글자", …]}
            const hlCols = b.highlightCols || [0];           // 열 강조 (글씨체)
            // 헤더 줄끼리 색 차이는 두지 않는다 — 전부 같은 파랑 + 흰 글씨, 층은 칸 테두리로만 구분
            const hMerges = b.headerMerges || {};
            const hHidden = buildMergeHidden(hMerges);
            const headerRow = (b.headerRows || []).map((hr, hi) => {
                const cells = hr.map((h, ci) => {
                    if (hHidden.has(`${hi}-${ci}`)) return '';
                    const mg = hMerges[`${hi}-${ci}`];
                    const cs = mg ? Math.max(1, mg.cs || 1) : 1;
                    const rs = mg ? Math.max(1, mg.rs || 1) : 1;
                    const spanAttr = `${cs > 1 ? ` colspan="${cs}"` : ''}${rs > 1 ? ` rowspan="${rs}"` : ''}`;
                    return `<th class="text-center px-3 py-2.5 text-sm font-black align-middle border text-white bg-[#649fd0] border-[#5590c2]"${spanAttr}>${escapeHtml(h)}</th>`;
                }).join('');
                return cells ? `<tr>${cells}</tr>` : '';
            }).join('');
            // 셀 병합 — 대표 칸만 rowspan/colspan 으로 그리고 덮인 칸은 건너뜀
            const tMerges = b.merges || {};
            const tHidden = buildMergeHidden(tMerges);
            const bodyRows = (b.rows || []).map((r, ri) => {
                // 행마다 번갈아 배경색 (줄무늬) — 부드러운 파랑
                const rowBg = ri % 2 === 0 ? 'bg-white' : 'bg-[#f3f8fd]';
                const cells = (r || []).map((c, ci) => {
                    if (tHidden.has(`${ri}-${ci}`)) return '';
                    const mg = tMerges[`${ri}-${ci}`];
                    const cs = mg ? Math.max(1, mg.cs || 1) : 1;
                    const rs = mg ? Math.max(1, mg.rs || 1) : 1;
                    const spanAttr = `${cs > 1 ? ` colspan="${cs}"` : ''}${rs > 1 ? ` rowspan="${rs}"` : ''}`;
                    const cellBg = cellHl[`${ri}-${ci}`] ? 'bg-[#ffe0ec]' : '';
                    const colHl = hlCols.includes(ci) ? 'text-violet-600 font-extrabold' : 'text-slate-800 font-bold';
                    // 🔍 단어 찾기 모드: 셀 안의 스페인어 단어마다 밑줄 + 클릭 가능
                    //   단어 찾기 모드에서는 형광펜을 쉰다 (그 모드는 낱말마다 밑줄을 그어야 해서 겹친다)
                    const cellContent = grammarWordLookupMode
                        ? buildLookupCellHtml(c || '')
                        : markCellHtml(c || '', cellMk[`${ri}-${ci}`]);
                    // [냐냐 요청] 표 안에는 연결 표시를 하지 않는다 (밑줄도 점도 없앰).
                    //   노트 카드의 연결 아이콘으로 상태를 보고, 어느 칸인지는 연결창의 표
                    //   미리보기가 색으로 보여준다. 표 자체는 깔끔하게 둔다.
                    //   툴팁은 남겨서 칸에 올리면 어떤 단어인지는 알 수 있다.
                    const linked = getCellWord(t.id, b.id, ri, ci);
                    let cellTitle = '';
                    if (linked && !grammarWordLookupMode) {
                        // 따옴표까지 막아야 뜻에 " 가 들어가도 속성이 안 깨진다
                        const tip = `단어장 연결: ${linked.word}${linked.meaning ? ' — ' + linked.meaning : ''}`;
                        cellTitle = ` title="${escapeHtml(tip).replace(/"/g, '&quot;')}"`;
                    }
                    return `<td class="px-3 py-2 text-sm text-center align-middle border border-[#c3d9ec] ${colHl} ${cellBg}"${spanAttr}${cellTitle}>${cellContent}</td>`;
                }).join('');
                return `<tr class="${rowBg} hover:bg-[#fff8dd] transition-colors">${cells}</tr>`;
            }).join('');
            const cap = (b.caption || '').trim();
            return `${cap ? `<p class="text-xs font-black text-[#2c5578] mb-1 px-0.5">📋 ${escapeHtml(cap)}</p>` : ''}
            <div class="overflow-x-auto rounded-xl border border-[#c3d9ec]">
                <table class="w-full ny-gtable">
                    ${headerRow ? `<thead>${headerRow}</thead>` : ''}
                    <tbody>${bodyRows}</tbody>
                </table>
            </div>`;
        }

        // ============================================================
        // [냐냐 요청] '사람이 칠 수 없는 것' 규칙은 여기 한 곳에만 둔다.
        //   채점(normalizeSpanishAnswer)과 오답 설명(typeableForm)이 반드시 같은 규칙을 써야 한다.
        //   예전엔 각자 정규식을 들고 있다가 관사 규칙이 한쪽만 바뀌어서,
        //   'el agua' 에 'aqua' 를 쓴 오타가 '아예 다른 단어'로 잡힌 적이 있다.
        // ============================================================
        const RE_PLACEHOLDER = /[\[\(（【][^\]\)）】]*[\]\)）】]/g;      // "antes de [명사/동사원형]" 의 대괄호 뭉치
        const RE_HANGUL = /[ㄱ-ㅎㅏ-ㅣ가-힣]/g;                        // 답에 한글이 섞일 일은 없다
        const RE_LEADING_ARTICLE = /^(el\/la|los\/las|un\/una|unos\/unas|el|la|los|las|un|una|unos|unas)\s+/i;
        // ============================================================
        // [냐냐 지적] 'un montón' 의 un 은 떼면 안 된다 (2026-09-17).
        //   채점은 맨 앞 관사를 통째로 떼고 견준다 — 명사는 el/la 를 붙여 등록하니까 그게 맞다
        //   (관사는 성별 표시라 'libro' 라고만 써도 낱말은 맞힌 것이다).
        //   그런데 부정관사(un/una/unos/unas)로 시작하는 등록어는 명사가 아니라 표현이다
        //   (un montón · una vez · unos cuantos). 거기서 관사는 표현의 일부라, 빼고 쓰면 틀린 것이다.
        //   그래서 정답이 부정관사로 시작하면 쓴 답도 같은 관사로 시작해야 한다.
        //   'un/una ~' 처럼 갈려 있으면 둘 중 아무거나.
        // ============================================================
        const RE_LEADING_INDEF = /^\s*(un\/una|unos\/unas|unos|unas|un|una)\s+/i;
        function leadingIndefArticle(s) {
            const m = String(s || '').trim().match(RE_LEADING_INDEF);
            return m ? m[1].toLowerCase() : '';
        }
        //   정답에 있는 부정관사를 쓴 답이 빠뜨렸거나 다르게 썼으면 true
        function indefiniteArticleMissing(userRaw, correctRaw) {
            const need = leadingIndefArticle(correctRaw);
            if (!need) return false;
            const got = leadingIndefArticle(userRaw);
            if (!got) return true;
            const ok = need.split('/');
            return ok.indexOf(got) < 0;
        }
        // [냐냐 요청] 문답으로 적어둔 표현의 머리표 — "Q. ¿De dónde ser (주어)?" / "A.(주어) ser de [국가명사]".
        //   이건 표현의 일부가 아니라 '질문/대답' 이라는 딱지다. 그대로 두면 기호가 걷힌 뒤
        //   'a ser de' 처럼 앞에 a·q 가 남아서, 제대로 써도 오답이 됐다.
        const RE_QA_MARKER = /^\s*[QA]\s*[.:)]\s*/i;

        // ============================================================
        //   [냐냐 지적] 앞글자 힌트가 눈에 안 띈다 (2026-09-15).
        //   안내 상자가 통째로 진한 글씨라 <b> 로 굵게 해봐야 둘레와 구별이 안 됐다.
        //   글자 자체를 칩으로 띄우고 자간을 벌려서, 한눈에 '이게 힌트' 로 보이게 한다.
        //   퀴즈·쓰기 복습이 같이 쓴다.
        function hintStartHtml(prefix) {
            const p = String(prefix || '').trim();
            if (!p) return '';
            //   ⚠️ inline-flex + 큰 글씨로 만들었더니 줄 가운데에서 위아래로 어긋나고 혼자 튀었다.
            //      inline-block + align-baseline 이라야 둘레 글자와 밑줄이 맞는다. 글씨 크기도 같게 두고,
            //      색은 옅은 바탕에 진한 글씨로 — 눈에는 띄되 소리치지는 않게.
            return `<span class="inline-block align-baseline mx-0.5 px-1.5 py-[1px] rounded-md bg-violet-100 border border-violet-200 text-violet-700 font-black tracking-[0.08em]">${escapeHtml(p)}</span><span class="ml-0.5">로 시작해요.</span>`;
        }

        // [냐냐 요청] 틀렸을 때 "왜" 틀렸는지 짚어준다. 퀴즈·쓰기 복습·단어 빈칸이 같이 쓴다.
        //   · 철자만 틀렸으면 → 틀린 자리만 빨갛게 (내가 쓴 답 / 정답 양쪽)
        //   · 아예 다른 진짜 단어를 썼으면 → 그 단어의 뜻을 알려준다
        //   · 없는 단어면 → 없는 단어라고 알려준다
        // ============================================================
        // 문자 단위 LCS — 어디가 다른지 표시하려고. 대소문자는 무시하고 비교하되 원래 글자를 그대로 보여준다.
        //   'same' 양쪽에 다 있음 / 'del' 내가 쓴 답에만 있음(틀리게 씀) / 'ins' 정답에만 있음(빠뜨림)
        function charDiffOps(aRaw, bRaw) {
            const a = [...String(aRaw || '')], b = [...String(bRaw || '')];
            const ka = a.map(c => c.toLowerCase()), kb = b.map(c => c.toLowerCase());
            const n = a.length, m = b.length;
            if (n * m > 40000) return [['del', String(aRaw || '')], ['ins', String(bRaw || '')]]; // 안전장치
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
        // side 'user' = 내가 쓴 답(틀린 글자 빨강) / 'correct' = 정답(빠뜨린 글자 빨강)
        function renderCharDiff(ops, side) {
            const mark = (side === 'user') ? 'del' : 'ins';
            return ops.filter(([t]) => t === 'same' || t === mark)
                .map(([t, ch]) => t === 'same'
                    ? escapeHtml(ch)
                    : `<span class="bg-rose-200 text-rose-700 rounded-[3px] px-[1px]">${escapeHtml(ch)}</span>`)
                .join('');
        }
        // 단어장에서 이 답의 뜻을 찾아본다 (없으면 null)
        function lookupAnswerMeaning(raw) {
            const hit = lookupAnswerWord(raw);
            return (hit && hit.meaning) ? hit.meaning : null;
        }
        function lookupAnswerWord(raw) {
            if (typeof vocabulary === 'undefined' || !raw) return null;
            const n = (typeof normalizeSpanishAnswer === 'function') ? normalizeSpanishAnswer(raw) : String(raw).toLowerCase().trim();
            if (!n) return null;
            let hit = vocabulary.find(w => ((typeof normalizeSpanishAnswer === 'function') ? normalizeSpanishAnswer(w.word) : String(w.word).toLowerCase()) === n);
            if (!hit && typeof findVocabWordByForm === 'function') hit = findVocabWordByForm(raw);
            return hit || null;
        }
        // 사람이 칠 수 있는 형태만 남긴다 — 자리표시자 대괄호·괄호와 한글은 뺀다.
        //   (악센트·대소문자·문장부호는 그대로. 철자를 짚어주려면 원형이 필요하다)
        //   "después de [명사/동사원형]" → "después de" · "el/la joven" → "joven"
        //   ⚠️ 문장부호도 뺀다. 채점이 기호를 통째로 무시하므로(normalizeSpanishAnswer),
        //      남겨두면 안 쳐도 되는 마침표가 '빠뜨린 글자'로 빨갛게 칠해진다.
        function typeableForm(s) {
            return String(s || '')
                .replace(RE_QA_MARKER, '')
                .replace(RE_PLACEHOLDER, ' ')
                .replace(RE_HANGUL, ' ')
                .replace(/\s+/g, ' ').trim()
                .replace(RE_LEADING_ARTICLE, '')
                .replace(/[^\p{L}\p{N}\s]/gu, ' ')
                .replace(/\s+/g, ' ').trim();
        }
        // [냐냐 요청] '철자를 흘린 것'인가, '아예 다른 단어'인가.
        //   설명 문구를 고르는 데도, 단어 빈칸에서 틀린 글자를 칠할지 정하는 데도 같은 잣대를 쓴다.
        //   ⚠️ 거리는 악센트를 세는 쪽으로 재야 한다. normalizeSpanishAnswer 는 악센트를 떼기 때문에
        //      despues vs después 가 거리 0이 되어 '아예 다른 단어' 쪽으로 새어나갔다.
        // [냐냐 지적] 철자를 흘린 게 아니라 '다른 답' 인 경우 (2026-10-02).
        //   'después' 문제에 'después de' 를 쓰면 글자 3개 차이라 '철자가 틀렸어요' 로 칠해졌다.
        //   실은 따로 등록된 다른 단어(~한 후에)다. 둘 중 하나면 철자 실수로 보지 않는다:
        //     ① 낱말이 통째로 붙거나 빠졌다 (짧은 쪽 낱말들이 긴 쪽에 차례대로 다 들어 있다)
        //     ② 단어장에 **글자 그대로** 따로 등록된 다른 단어다 (활용형·복수형으로 짐작하지는 않는다 —
        //        casas 를 casa 의 다른 단어로 치면 안 된다)
        // [냐냐 지적] 관용구 문제에 질문인지 알려준다 (2026-10-02).
        //   'para qué'(무엇 때문에, 왜)를 물었는데 '📘 관용구' 딱지만 있어서 porque 를 썼다 — 질문인지 알 길이 없었다.
        //   ¿? 로는 못 가른다 (por qué · para qué · desde cuándo 처럼 ¿? 없이 적힌 게 8개).
        //   스페인어 의문사는 늘 악센트를 찍으니(qué·quién·cuál·cuándo·cuánto·dónde·cómo) 그걸로 본다.
        //   ⚠️ ¡Qué bonito! · ¡Cómo corre el tiempo! 같은 감탄문에도 들어 있어서 ¡ 로 시작하면 뺀다.
        const RE_INTERROG_WORD = /(^|[^\p{L}])(qué|quién|quiénes|cuál|cuáles|cuándo|cuánto|cuánta|cuántos|cuántas|dónde|adónde|cómo)(?![\p{L}])/iu;
        function idiomIsQuestion(text) {
            const t = String(text || '').trim().replace(RE_QA_MARKER, '').trim();
            if (/^¡/.test(t)) return false;
            return /^¿/.test(t) || RE_INTERROG_WORD.test(t.normalize('NFC'));
        }
        // [냐냐 지적] 재귀대명사만 빠뜨렸나 — 'nos llevamos' 를 'llevamos', 'llevándose' 를 'llevando' (2026-10-02).
        //   빠진 대명사(me·te·se·nos·os)를 돌려준다. 아니면 ''.
        //   앞에 따로 선 대명사, 또는 뒤에 붙은 대명사(현재분사·원형) 둘 다 본다. 붙은 꼴은 악센트도 같이 빠지니 떼고 견준다.
        function reflexivePronounMissing(userRaw, correctRaw) {
            const plain = (s) => String(s || '').toLowerCase().trim().normalize('NFC').replace(/[^\p{L}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
            const deacc = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '');
            const u = plain(userRaw), c = plain(typeableForm(correctRaw) || correctRaw);
            if (!u || !c || u === c) return '';
            const m = c.match(/^(me|te|se|nos|os) (.+)$/);
            if (m && (m[2] === u || deacc(m[2]) === deacc(u))) return m[1];
            const e = c.match(/^(\S+?)(me|te|se|nos|os)$/);
            //   뒤에 붙은 꼴은 동사원형(-ar/-er/-ir)·현재분사(-ndo)일 때만 — clase 를 'cla + se' 로 읽으면 안 된다
            if (e && !/\s/.test(c) && /(ar|er|ir|ndo)$/.test(deacc(e[1])) && deacc(e[1]) === deacc(u)) return e[2];
            return '';
        }
        function isOtherWholeAnswer(userRaw, correctRaw) {
            const norm = (s) => (typeof normalizeSpanishAnswer === 'function') ? normalizeSpanishAnswer(s) : String(s || '').toLowerCase().trim();
            const u = norm(userRaw), c = norm(typeableForm(correctRaw) || correctRaw);
            if (!u || !c || u === c) return false;
            const ut = u.split(' '), ct = c.split(' ');
            if (ut.length !== ct.length) {
                const [longT, shortT] = ut.length > ct.length ? [ut, ct] : [ct, ut];
                let k = 0;
                longT.forEach(t => { if (k < shortT.length && t === shortT[k]) k++; });
                if (k === shortT.length) return true;
            }
            return (typeof vocabulary !== 'undefined') && vocabulary.some(w => norm(w.word) === u);
        }
        // [냐냐 지적] 단어장 뜻 칸의 한 항목이 문제 뜻의 한 항목과 **통째로** 같은가 (2026-10-02).
        //   desde '~로부터' 문제에 de('~의, ~로부터, ~에 대한')를 쓰면, 내 단어장 기준으로는 같은 뜻인데
        //   AI 가 '틀림' 이라 해서 오답이 됐고 "de 는 ~로부터라는 뜻 · 뜻이 다르니 주의" 라는 모순된 안내가 떴다.
        //   meaningsOverlap 은 '왜' 한 글자도 겹친다고 봐서(porque ↔ para qué) AI 를 이기면 안 됐다.
        //   항목이 통째로 같을 때만 단어장을 믿는다. 괄호 설명·(역)·물결표·띄어쓰기는 무시한다.
        //   [냐냐 지적] frente a [대상] '[대상] 맞은편에' ↔ enfrente de [장소] '[장소]의 맞은편에' 를 다른 뜻으로 봤다 (2026-10-16).
        //   빈칸 표시([대상]·[장소])와 그 바로 뒤 조사는 빼고 견준다 — 남는 '맞은편에' 가 같으면 같은 뜻.
        function stripMeaningSlots(m) {
            return String(m || '').replace(/\[[^\]]*\]\s*(의|에게|에서|에|을|를|이|가|와|과|은|는|로|으로)?\s*/g, ' ');
        }
        function meaningItemsExactMatch(m1, m2) {
            const items = (m) => stripMeaningSlots(m).toLowerCase().replace(/\([^)]*\)/g, '')
                .split(/[,;/·]/).map(s => s.replace(/[~\s.]/g, '')).filter(s => s.length >= 2);
            const b = new Set(items(m2));
            return items(m1).some(x => b.has(x));
        }
        //   내가 쓴 답이 문제 단어 말고 단어장에 글자 그대로 있는 다른 단어이고, 뜻 한 항목이 통째로 같은가
        function registeredSameMeaningWord(userRaw, askedWord) {
            if (!askedWord || typeof vocabulary === 'undefined') return null;
            const base = askedWord._idiomOf || askedWord._conjOf || askedWord;
            if (askedWord._isIdiomTask || askedWord._isConjTask) return null;
            const norm = (s) => (typeof normalizeSpanishAnswer === 'function') ? normalizeSpanishAnswer(s, true) : String(s || '').toLowerCase().trim();
            const u = norm(userRaw);
            if (!u) return null;
            const want = askedWord.meaning || base.meaning;
            const hit = vocabulary.find(w => w.id !== base.id && norm(w.word) === u);
            if (hit && meaningItemsExactMatch(hit.meaning, want)) return hit;
            //   [냐냐 지적] 등록해 둔 관용구도 본다 (2026-11-03) — cuidadosamente(조심스럽게…) 에 쓴 con cuidado(el cuidado 의 관용구,
            //   조심스럽게)가 AI '틀림' 으로 바로 오답이었다. 관용구 글자가 답과 같고 뜻 한 항목이 통째로 같으면 되묻는다.
            for (const w of vocabulary) {
                const it = (w.idioms || []).find(x => x && norm(x.idiom) === u && meaningItemsExactMatch(x.idiomMeaning, want));
                if (it) return { id: w.id, word: it.idiom, meaning: it.idiomMeaning, _idiomOf: w };
            }
            return null;
        }
        function looksLikeSpellMiss(userRaw, correctRaw) {
            const user = String(userRaw || '').trim();
            const target = typeableForm(correctRaw) || String(correctRaw || '');
            if (!user || !target) return false;
            const norm = (s) => (typeof normalizeSpanishAnswer === 'function') ? normalizeSpanishAnswer(s) : String(s).toLowerCase().trim();
            const soft = (s) => String(s || '').toLowerCase().trim().replace(/\s+/g, ' ');
            if (soft(user) === soft(target)) return false;          // 아예 같으면 틀린 게 아니다
            if (!!norm(user) && norm(user) === norm(target)) return true;   // 악센트만 다름
            if (isOtherWholeAnswer(user, target)) return false;
            const dist = (typeof levenshtein === 'function') ? levenshtein(soft(user), soft(target)) : 99;
            // 정답 길이의 절반 안쪽으로 다르면 '철자를 틀린 것'으로 본다
            return dist > 0 && dist <= Math.max(1, Math.min(3, Math.floor(soft(target).length / 2)));
        }
        // opts: { aiIsRealWord: bool|undefined, aiMeaning: string, comment: string }
        function buildWrongAnswerHtml(userRaw, correctRaw, opts = {}) {
            const user = String(userRaw || '').trim();
            const correct = String(correctRaw || '');
            const target = typeableForm(correct) || correct;   // 철자 비교는 칠 수 있는 형태로
            if (!user) return `✏️ 정답은 <b>${escapeHtml(correct)}</b> 예요.`;
            //   재귀대명사만 빠뜨린 것 — 다른 낱말·유의어로 적지 않는다
            const reflexMiss = reflexivePronounMissing(user, correct);
            if (reflexMiss) {
                //   빼고 남은 동사가 단어장에 있으면 그 뜻을 같이 — 뜻이 다른 동사가 된다는 게 핵심이다 (llevar ↔ llevarse)
                const plainV = (typeof findVocabWordByForm === 'function') ? findVocabWordByForm(user) : null;
                const head = (plainV && String(plainV.pos || '').toLowerCase() === 'verb' && plainV.meaning)
                    ? `❌ 그렇게 쓰면 <b>${escapeHtml(plainV.word)}</b>(${escapeHtml(String(plainV.meaning).trim())})예요. 재귀대명사 <b>${escapeHtml(reflexMiss)}</b> 가 있어야 해요.`
                    : `✏️ 재귀대명사 <b>${escapeHtml(reflexMiss)}</b> 가 빠졌어요.`;
                return `
                    <div class="space-y-1 text-left">
                        <p class="font-bold text-rose-500">${head}</p>
                        <p class="font-bold text-slate-600">정답은 <b class="text-slate-900">${escapeHtml(correct)}</b> 예요.</p>
                    </div>`;
            }

            if (looksLikeSpellMiss(user, correct)) {
                const ops = charDiffOps(typeableForm(user) || user, target);
                return `
                    <div class="space-y-1.5 text-left">
                        <p class="font-black text-rose-500">✏️ 철자가 틀렸어요</p>
                        <div class="flex items-baseline gap-2">
                            <span class="text-[10px] font-bold text-slate-400 shrink-0 w-11">내 답</span>
                            <span class="font-bold text-slate-600 break-words">${renderCharDiff(ops, 'user')}</span>
                        </div>
                        <div class="flex items-baseline gap-2">
                            <span class="text-[10px] font-bold text-slate-400 shrink-0 w-11">정답</span>
                            <span class="font-black text-slate-800 break-words">${renderCharDiff(ops, 'correct')}</span>
                        </div>
                    </div>`;
            }

            // 아예 다른 단어 — 단어장에 있으면 그 뜻을, 없으면 AI 판단을 쓴다
            const knownWord = lookupAnswerWord(user);
            const known = (knownWord && knownWord.meaning) || null;
            const meaning = known || (opts.aiMeaning || '').trim();
            //   [냐냐 지적] el examen(시험) 에 probado 를 쓰자 '같은 뜻이지만' 이라고 했다 (2026-11-04).
            //   probado 는 probar(시험하다)의 과거분사라 '시험' 이 글자로 겹쳤을 뿐이다. 품사가 다르면 같은 뜻이라 하지 않는다.
            const posDiffers = !!(knownWord && knownWord.pos && opts.correctPos && knownWord.pos !== opts.correctPos);
            const isReal = known ? true : (opts.aiIsRealWord === true);
            // 받침에 따라 '이라는/라는' — "'개'이라는" 처럼 나오면 안 되니까
            const josa = (str) => {
                const c = String(str || '').charCodeAt(String(str).length - 1);
                const hasBatchim = c >= 0xAC00 && c <= 0xD7A3 && (c - 0xAC00) % 28 !== 0;
                return hasBatchim ? '이라는' : '라는';
            };
            //   [냐냐 지적] '~는 ○○이라는 뜻이에요' 는 **다른 뜻**이라 틀렸다는 설명이다 (2026-10-01).
            //   뜻이 정답과 겹치면 '뜻은 맞는데 왜 ❌?' 가 된다 — 그땐 갈라 적는다.
            //     단어장에서 찾은 뜻 = 진짜 유의어(되묻기는 이미 씀) → 같은 뜻이지만 다른 낱말/표현
            //     AI 가 준 뜻 = AI 가 '틀림' 이라 해놓고 뜻은 같다고 한 모순 → 뜻은 빼고 설명 한 줄로
            //   ⚠️ 뜻 겹침 잣대는 느슨하다 — '왜냐하면' 과 '무엇 때문에, 왜' 가 '왜' 하나로 겹친다.
            //      AI 가 '틀림'(뜻이 다르다)이라고 한 단어장 낱말까지 '같은 뜻' 으로 적으면 AI 설명과
            //      정면으로 부딪힌다 (porque ↔ para qué, 2026-10-01). 그땐 예전처럼 뜻을 적는다.
            const aiSaidWrong = /^(wrong|typo)$/i.test(String(opts.verdict || ''));
            //   단, 단어장 뜻 한 항목이 통째로 같으면(de ↔ desde '~로부터') AI 가 틀렸다고 해도 '같은 뜻' 으로 적는다
            const exactSame = !!(known && opts.correctMeaning && meaningItemsExactMatch(known, opts.correctMeaning));
            const sameMeaning = !!(isReal && meaning && opts.correctMeaning && !posDiffers && !(known && aiSaidWrong && !exactSame)
                && typeof meaningsOverlap === 'function' && meaningsOverlap(meaning, opts.correctMeaning));
            const kind = /\s/.test(target) ? '표현' : '낱말';
            //   활용형으로 찾은 단어면 원형을 같이 적는다 — 'probado 는 probar(시험하다, 맛보다)의 꼴이에요'
            const fromForm = !!(knownWord && knownWord.word && normalizeSpanishAnswer(knownWord.word) !== normalizeSpanishAnswer(user));
            const head = (sameMeaning && known)
                ? `💡 <b>${escapeHtml(user)}</b>도 같은 뜻이지만, 지금 외우는 건 다른 ${kind}이에요.`
                : (known && fromForm && !sameMeaning)
                ? `❌ <b>${escapeHtml(user)}</b>는 <b class="text-slate-800">${escapeHtml(typeableForm(knownWord.word) || knownWord.word)}</b>('${escapeHtml(known)}')의 꼴이에요.`
                : (isReal && meaning && !sameMeaning)
                ? `❌ <b>${escapeHtml(user)}</b>는 <b class="text-slate-800">'${escapeHtml(meaning)}'</b>${josa(meaning)} 뜻이에요.`
                : (opts.aiIsRealWord === false
                    //   여러 낱말이면 '없는 표현' — tomar en 처럼 낱말은 다 있는데 조합이 틀린 경우 (2026-10-06)
                    ? `❌ <b>${escapeHtml(user)}</b>는 없는 ${/\s/.test(user) ? '표현이에요' : '단어예요'}.`
                    : `❌ <b>${escapeHtml(user)}</b>는 답이 아니에요.`);
            //   [냐냐 지적] AI 설명 한 줄은 뜻을 보여줄 때도 같이 낸다 (2026-09-30).
            //   'cada vez en cuando 는 가끔씩이라는 뜻' 만 나오고 '올바른 표현은 de cuando en cuando'
            //   가 숨어서 왜 틀렸는지 알 수 없었다. 단, AI 가 '틀림·오타' 라고 한 설명만 —
            //   '좋은 동의어예요' 같은 칭찬이 ❌ 아래 붙으면 거꾸로 헷갈린다 (앱이 판정을 뒤집은 경우).
            //   판정을 안 넘겨주는 곳은 예전처럼 뜻이 없을 때만 낸다.
            //   단어장 뜻이 통째로 같아 '같은 뜻' 으로 적었으면, 그와 부딪히는 AI 설명('뜻이 다르니 주의')은 뺀다
            const showComment = !!opts.comment && !exactSame && (opts.verdict
                ? /^(wrong|typo)$/i.test(String(opts.verdict))
                : !(isReal && meaning) || (sameMeaning && !known));
            return `
                <div class="space-y-1 text-left">
                    <p class="font-bold text-rose-500">${head}</p>
                    <p class="font-bold text-slate-600">정답은 <b class="text-slate-900">${escapeHtml(correct)}</b> 예요.</p>
                    ${showComment ? `<p class="text-slate-400 font-semibold">${escapeHtml(opts.comment)}</p>` : ''}
                </div>`;
        }

        function escapeHtml(s) {
            return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        }

        function toggleGrammarTable(id) {
            const body = document.querySelector(`[data-grammar-body="${id}"]`);
            const chevron = document.querySelector(`[data-grammar-chevron="${id}"]`);
            if (!body) return;
            if (body.classList.contains('hidden')) fillGrammarNoteBody(id);   // 접힌 채로 그렸으면 지금 채운다
            const nowHidden = body.classList.toggle('hidden');
            grammarOpenState[id] = !nowHidden;
            if (chevron) chevron.style.transform = nowHidden ? 'rotate(0deg)' : 'rotate(180deg)';
            saveGrammarFilterPrefs();   // [냐냐 요청] 열어둔 노트도 기억
        }

        // ============================================================
        // [냐냐 요청] ⤢ 버튼 3단계 순환 — 접힌 데서 시작해 점점 펼쳐진다
        //   default    : 주제까지 다 접힘 (주제 줄만 = 목차)  ← 기본
        //   topics-open: 주제 펼침 (노트 제목 나열, 상세는 접힘)
        //   all-open   : 노트 상세까지 전부 펼침
        // ============================================================
        let grammarViewMode = 'default';
        // 기본이 '주제까지 접힘'이라, 처음 열 때 모든 주제를 접어둔다
        // [냐냐 요청] 들어올 때 항상 같은 모습으로 시작한다:
        //   주제로 묶여 있고 · 주제별 노트 제목까지 펼쳐져 있고 · 가나다순.
        //   (예전엔 주제까지 접어서 목차만 보여줬다)
        function initGrammarGroupsCollapsed() {
            grammarGroupCollapsed = {};          // 주제는 펼친 채로 = 노트 제목이 보인다
            grammarViewMode = 'topics-open';     // 전체 펼치기 버튼의 3단계 중 가운데
            grammarGroupView = 'group';          // 주제로 묶기
            grammarSortMode = 'alpha-asc';       // 가나다순
            getAllGrammarTables().forEach(t => { grammarOpenState[t.id] = false; });   // 노트 상세는 접힘
        }
        function toggleExpandAllGrammar() {
            setGrammarExpandMode({ 'default': 'topics-open', 'topics-open': 'all-open' }[grammarViewMode] || 'default');
        }
        //   [냐냐 요청] 맨 윗줄 버튼을 필터 패널 '펼치기' 알약 셋으로 옮기면서 단계를 바로 고르게 했다 (2026-10-28)
        function setGrammarExpandMode(mode) {
            if (mode === 'topics-open') {
                // → 주제 펼치기 (노트 제목까지)
                getAllGrammarTables().forEach(t => { grammarOpenState[t.id] = false; });
                grammarGroupCollapsed = {};
                grammarViewMode = 'topics-open';
            } else if (mode === 'all-open') {
                // → 노트 상세까지 전부 펼치기
                getAllGrammarTables().forEach(t => { grammarOpenState[t.id] = true; });
                grammarGroupCollapsed = {};
                grammarViewMode = 'all-open';
            } else {
                // → 기본 (주제까지 다 접기 = 목차만 보임)
                //   예전엔 여기서 initGrammarGroupsCollapsed 를 불러서 정렬·보기까지 되돌렸고,
                //   그 함수가 주제를 오히려 펼쳐놔서 '전부 접기' 가 안 먹었다. 접는 일만 한다.
                getAllGrammarTables().forEach(t => { grammarOpenState[t.id] = false; });
                grammarGroupCollapsed = {};
                getAllGrammarTables().forEach(t => { grammarGroupCollapsed[grammarTopicKey(t)] = true; });
                grammarViewMode = 'default';
            }
            saveGrammarFilterPrefs();
            renderGrammarTables();
        }
        function syncGrammarExpandBtn() {
            document.querySelectorAll('.grammar-expand-btn').forEach(b => styleFilterPill(b, b.dataset.gexpand === grammarViewMode));
        }

        // [냐냐 요청] 문법 목록 새로고침 (점수·약점 변동 반영) — 단어장 새로고침과 같은 역할
        //   [냐냐 요청] 새로고침이 '되돌리기' 노릇을 한다 (2026-09-16) — 단어장과 같은 규칙.
        //   검색어·필터·'한 노트만 보기' 를 모두 푼다.
        function refreshGrammarList() {
            const icon = document.getElementById('grammar-refresh-icon');
            if (icon) { icon.classList.add('animate-spin'); setTimeout(() => icon.classList.remove('animate-spin'), 500); }
            const sb = document.getElementById('grammar-search');
            if (sb && sb.value) sb.value = '';
            document.getElementById('grammar-search-clear')?.classList.add('hidden');
            grammarSoloId = null;
            if (typeof resetGrammarFilters === 'function') resetGrammarFilters();
            else renderGrammarTables();
            if (typeof updateStats === 'function') updateStats();
            //   [냐냐 요청] 토스트는 안 띄운다 (2026-09-16) — 버튼을 누른 사람이 이미 아는 일이다
        }

        // [냐냐 PATCH] 문법 표 고정 (항상 위+열림)
        function togglePinGrammar(id) {
            if (pinnedGrammar[id]) {
                delete pinnedGrammar[id];
                showToast("고정을 해제했어요", "info");
            } else {
                pinnedGrammar[id] = true;
                grammarOpenState[id] = true; // 고정하면 열어둠
                showToast("표를 위에 고정했어요 📌", "success");
            }
            s3('mapItem', 'pinnedGrammar', id); s3('misc', 'grammarPrefs');
            renderGrammarTables();
            saveToStorage();
        }

        function clearGrammarSearch() {
            const input = document.getElementById('grammar-search');
            if (input) { input.value = ''; input.focus(); }
            renderGrammarTables();
        }

        // [냐냐 PATCH] 문법표 마스터 토글 (헤더 문법 마스터 통계 + 일지 기록 연동)

        // ============================================================
        // [냐냐 요청] 등급 버튼을 하나로 합친다 (2026-09-15).
        //   예전엔 마스터(✓)와 약점(★)이 따로였고 각각 3단계로 돌았다. 버튼이 둘이라
        //   자리도 먹고, '지금 무슨 등급인지' 를 두 버튼을 같이 봐야 알 수 있었다.
        //   이제 한 버튼이 다섯 자리를 돈다 — 단어·문법·관용구 모두 같은 규칙.
        //     일반 → 마스터(+5) → 완벽(+8) → 약점(−5) → 치명적(−8) → 일반(0)
        // ============================================================
        const GRADE_CYCLE = ['normal', 'mastered', 'perfect', 'weak', 'critical'];
        const GRADE_CYCLE_SCORE = { normal: 0, mastered: SCORE_MASTER, perfect: SCORE_PERFECT, weak: SCORE_WEAK, critical: SCORE_CRITICAL };
        const GRADE_CYCLE_BTN = {
            perfect:  { cls: 'bg-emerald-600 border-2 border-emerald-700 text-white shadow-sm', icon: 'fa-circle-check' },
            mastered: { cls: 'bg-white border-2 border-emerald-400 text-emerald-500 shadow-sm', icon: 'fa-circle-check' },
            normal:   { cls: 'bg-slate-50 hover:bg-slate-100 text-slate-300', icon: 'fa-circle-half-stroke' },
            weak:     { cls: 'bg-amber-50 border-2 border-amber-400 text-amber-500 shadow-sm', icon: 'fa-star' },
            critical: { cls: 'bg-red-50 border-2 border-red-400 text-red-500 shadow-sm', icon: 'fa-star' }
        };
        function nextGradeInCycle(grade) {
            const i = GRADE_CYCLE.indexOf(grade);
            return GRADE_CYCLE[(i < 0 ? 0 : i + 1) % GRADE_CYCLE.length];
        }
        //   버튼 한 칸 — 어디서나 같은 모양으로 쓴다
        function gradeCycleBtnHtml(grade, onclick) {
            const g = GRADE_CYCLE_BTN[grade] || GRADE_CYCLE_BTN.normal;
            const nx = GRADE_INFO[nextGradeInCycle(grade)] || GRADE_INFO.normal;
            const now = GRADE_INFO[grade] || GRADE_INFO.normal;
            return `<button onclick="${onclick}" title="지금 ${now.label} — 누르면 ${nx.label}"
                class="w-7 h-7 rounded-full flex items-center justify-center transition-all shrink-0 ${g.cls}"><i class="fa-solid ${g.icon} text-xs"></i></button>`;
        }
        function gradeCycleToast(name, grade) {
            const gi = GRADE_INFO[grade] || GRADE_INFO.normal;
            if (grade === 'normal') return `"${name}" 표시를 해제했어요`;
            return `"${name}" ${gi.emoji} ${gi.label}으로 표시했어요`;
        }

        function cycleGrammarGrade(id, event) {
            if (event) event.stopPropagation();
            const t = getAllGrammarTables().find(x => x.id === id);
            const title = t ? (t.title || '이 표') : '이 표';
            const to = nextGradeInCycle(getGrammarGrade(id));
            const master = (to === 'mastered' || to === 'perfect');
            setGrammarScore(id, GRADE_CYCLE_SCORE[to], master ? { transUsed: true } : {});
            if (to === 'normal') delete grammarTransUsed[id];
            grammarHandGradeCurve(id);   // [냐냐 요청] 손으로 누른 약점은 곡선에, 지나가기만 했으면 되돌림
            if (master && typeof AudioFX !== 'undefined') AudioFX.playBell();
            showToast(gradeCycleToast(title, to), to === 'normal' ? 'info' : 'success');
            if (typeof logAction === 'function') logAction('snapshot');
            renderGrammarTables();
            saveToStorage();
            if (typeof updateStats === 'function') updateStats();
        }

        //   관용구 점수를 못박는다 (단어의 setWordScore 와 같은 자리)
        function setIdiomScore(wordId, idiomTextOrId, value, opts = {}) {
            const r = getIdiomRec(wordId, idiomTextOrId);
            s3('idiom', idiomKey(wordId, idiomTextOrId));
            const before = getIdiomGrade(wordId, idiomTextOrId);
            r.score = clampScore(value);
            if (opts.subjectivePassed === true) r.subjectivePassed = true;
            if (opts.subjectivePassed === false) delete r.subjectivePassed;
            if (typeof logIdiomGradeChange === 'function') logIdiomGradeChange(before, getIdiomGrade(wordId, idiomTextOrId), idiomKey(wordId, idiomTextOrId));
            return r.score;
        }
        function cycleIdiomGrade(wordId, ref, event) {
            if (event) event.stopPropagation();
            const to = nextGradeInCycle(getIdiomGrade(wordId, ref));
            const master = (to === 'mastered' || to === 'perfect');
            setIdiomScore(wordId, ref, GRADE_CYCLE_SCORE[to], { subjectivePassed: master ? true : (to === 'normal' ? false : undefined) });
            idiomHandGradeCurve(wordId, ref);   // [냐냐 요청] 손으로 누른 약점은 곡선에, 지나가기만 했으면 되돌림
            if (master && typeof AudioFX !== 'undefined') AudioFX.playBell();
            showToast(gradeCycleToast(String(ref), to), to === 'normal' ? 'info' : 'success');
            if (typeof renderWordList === 'function') renderWordList();
            saveToStorage();
        }

        // [냐냐 요청] 약점 문법표(별표) 수동 토글 — 단어의 toggleWeakWord 와 같은 3단계 순환
        //   해제 → 약점(-5) → 치명적 약점(-8) → 해제(0)
        function toggleWeakGrammar(id, event) {
            if (event) event.stopPropagation();
            const t = getAllGrammarTables().find(x => x.id === id);
            const title = t ? (t.title || '이 표') : '이 표';
            const grade = getGrammarGrade(id);
            if (grade === 'critical') {
                setGrammarScore(id, 0);
                showToast(`"${title}" 약점 표시를 해제했어요`, "info");
            } else if (grade === 'weak') {
                setGrammarScore(id, SCORE_CRITICAL);
                showToast(`"${title}" 치명적 약점으로 표시했어요 🟥`, "success");
            } else {
                setGrammarScore(id, SCORE_WEAK);
                showToast(`"${title}" 약점 문법표로 표시했어요 🟨`, "success");
            }
            grammarHandGradeCurve(id);   // [냐냐 요청] 약점이면 곡선에, 해제면 같은 날 넣은 것 되돌림
            if (typeof logAction === 'function') logAction('snapshot');
            renderGrammarTables();
            saveToStorage();
        }

        // [냐냐 요청] 수동 마스터 버튼 — 단어의 별표처럼 '점수를 못박는' 방식으로 통합
        //   마스터로 박으면 점수를 기준선(+5)까지 올리고 마스터 자격도 같이 준다.
        //   해제하면 점수를 0으로 되돌린다 (계속 쌓인 기록이 아니라 '내가 정한 상태'라서)
        function toggleMasterGrammar(id) {
            // [냐냐 요청] 단어 마스터 버튼과 똑같은 3단계 순환
            //   해제 → 마스터(+5) → 완벽(+8) → 해제(0)
            const t = getAllGrammarTables().find(x => x.id === id);
            const title = t ? (t.title || '이 표') : '이 표';
            const grade = getGrammarGrade(id);
            if (grade === 'perfect') {
                setGrammarScore(id, 0);
                delete grammarTransUsed[id];
                showToast(`"${title}" 마스터를 해제했어요`, "info");
            } else if (grade === 'mastered') {
                setGrammarScore(id, SCORE_PERFECT, { transUsed: true });   // 8점
                if (typeof AudioFX !== 'undefined') AudioFX.playBell();
                showToast(`"${title}" 완벽으로 올렸어요! 🏆 (8점)`, "success");
            } else {
                setGrammarScore(id, SCORE_MASTER, { transUsed: true });    // 5점
                if (typeof AudioFX !== 'undefined') AudioFX.playBell();
                showToast(`"${title}" 마스터 완료! ✅ (5점)`, "success");
            }
            grammarHandGradeCurve(id);   // 마스터 쪽 손질은 곡선을 안 바꾼다 (지나가며 넣은 것만 되돌림)
            renderGrammarTables();
            saveToStorage();
            if (typeof updateStats === 'function') updateStats(); // 헤더 마스터 문법 개수 갱신
        }

        // ============================================================
        // [냐냐 PATCH] 문법표 필터/정렬 패널 (단어장 필터 패널과 동일한 패턴)
        // - 주제(아이콘) 다중선택 + 마스터 상태 단일선택 + 정렬 단일선택, '확인' 눌러야 적용
        // ============================================================
        let grammarFilterTopics = [];       // [] = 전체, 아니면 아이콘 문자열(또는 '__other__') 목록
        let grammarFilterMastery = 'all';   // all | mastered | not-mastered
        //   [냐냐 요청] DELE 레벨로도 거른다 ([] = 전체, 'none' = 아직 레벨이 없는 것)
        //   [냐냐 요청] '미정' 은 뺐다 (2026-09-15) — 단어장과 같은 규칙
        const ALL_GDELE_LIST = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
        let grammarFilterDele = [];
        let pendingGrammarDele = [...ALL_GDELE_LIST];
        //   [냐냐 요청] 품사처럼 전체 선택/해제 (2026-09-15)
        function toggleAllGrammarDele() {
            const allOn = pendingGrammarDele.length >= ALL_GDELE_LIST.length;
            pendingGrammarDele = allOn ? [] : [...ALL_GDELE_LIST];
            document.querySelectorAll('.grammar-dele-btn').forEach(b => styleFilterPill(b, pendingGrammarDele.includes(b.dataset.gdele)));
            updateGrammarDeleAllLabel();
        }
        function updateGrammarDeleAllLabel() {
            const btn = document.getElementById('grammar-dele-all-btn');
            if (btn) btn.innerText = (pendingGrammarDele.length >= ALL_GDELE_LIST.length) ? '전체 해제' : '전체 선택';
        }
        function toggleAllGrammarTopics() {
            const all = allGrammarTopicKeys();
            const allOn = pendingGrammarTopics.length >= all.length;
            pendingGrammarTopics = allOn ? [] : all;
            renderGrammarTopicFilterButtons();
            updateGrammarTopicAllLabel();
        }
        function updateGrammarTopicAllLabel() {
            const btn = document.getElementById('grammar-topic-all-btn');
            if (btn) btn.innerText = (pendingGrammarTopics.length >= allGrammarTopicKeys().length) ? '전체 해제' : '전체 선택';
        }

        function toggleGrammarFilterDele(btn) {
            const lv = btn.dataset.gdele;
            const i = pendingGrammarDele.indexOf(lv);
            if (i >= 0) pendingGrammarDele.splice(i, 1); else pendingGrammarDele.push(lv);
            styleFilterPill(btn, i < 0);
            updateGrammarDeleAllLabel();
        }
        // 정렬은 기존 grammarSortMode('newest'|'oldest') 재사용
        let pendingGrammarTopics = [];
        let pendingGrammarMastery = 'all';
        let pendingGrammarSort = 'newest';

        const GRAMMAR_OTHER_TOPIC = '__other__'; // 아이콘 목록에 없는 표는 전부 '기타'로

        // 표 하나의 주제 키: 아이콘이 GRAMMAR_ICONS에 있으면 그 아이콘, 없으면 '기타'
        function grammarTopicKey(t) {
            const icon = t.icon || '';
            return (typeof GRAMMAR_ICONS !== 'undefined' && GRAMMAR_ICONS.find(g => g.icon === icon)) ? icon : GRAMMAR_OTHER_TOPIC;
        }
        function grammarTopicLabel(key) {
            if (key === GRAMMAR_OTHER_TOPIC) return '기타';
            const g = (typeof GRAMMAR_ICONS !== 'undefined') ? GRAMMAR_ICONS.find(x => x.icon === key) : null;
            return g ? g.label : '기타';
        }
        // [냐냐 PATCH] 주제별 색상 (GRAMMAR_ICONS 순서대로 팔레트 순환)
        const GRAMMAR_TOPIC_COLORS = [
            { t: 'text-violet-600', b: 'bg-violet-50', r: 'border-violet-200' },
            { t: 'text-sky-600', b: 'bg-sky-50', r: 'border-sky-200' },
            { t: 'text-emerald-600', b: 'bg-emerald-50', r: 'border-emerald-200' },
            { t: 'text-amber-600', b: 'bg-amber-50', r: 'border-amber-200' },
            { t: 'text-rose-600', b: 'bg-rose-50', r: 'border-rose-200' },
            { t: 'text-teal-600', b: 'bg-teal-50', r: 'border-teal-200' },
            { t: 'text-indigo-600', b: 'bg-indigo-50', r: 'border-indigo-200' },
            { t: 'text-pink-600', b: 'bg-pink-50', r: 'border-pink-200' },
            { t: 'text-cyan-600', b: 'bg-cyan-50', r: 'border-cyan-200' },
            { t: 'text-orange-600', b: 'bg-orange-50', r: 'border-orange-200' },
        ];
        function grammarTopicColor(key) {
            if (key === GRAMMAR_OTHER_TOPIC) return { t: 'text-slate-500', b: 'bg-slate-50', r: 'border-slate-200' };
            const idx = (typeof GRAMMAR_ICONS !== 'undefined') ? GRAMMAR_ICONS.findIndex(g => g.icon === key) : -1;
            return GRAMMAR_TOPIC_COLORS[(idx >= 0 ? idx : 0) % GRAMMAR_TOPIC_COLORS.length];
        }

        // 현재 표들에 실제로 존재하는 주제만 필터 버튼으로 렌더 (기타는 맨 뒤)
        //   지금 표들이 쓰는 주제 열쇠 전부 (전부 선택 = 안 거름)
        function allGrammarTopicKeys() {
            const present = new Set(getAllGrammarTables().map(grammarTopicKey));
            const ordered = (typeof GRAMMAR_ICONS !== 'undefined' ? GRAMMAR_ICONS.map(g => g.icon) : []).filter(ic => present.has(ic));
            if (present.has(GRAMMAR_OTHER_TOPIC)) ordered.push(GRAMMAR_OTHER_TOPIC);
            return ordered;
        }

        function renderGrammarTopicFilterButtons() {
            const box = document.getElementById('grammar-filter-topic-box');
            if (!box) return;
            const present = new Set(getAllGrammarTables().map(grammarTopicKey));
            const ordered = (typeof GRAMMAR_ICONS !== 'undefined' ? GRAMMAR_ICONS.map(g => g.icon) : []).filter(ic => present.has(ic));
            if (present.has(GRAMMAR_OTHER_TOPIC)) ordered.push(GRAMMAR_OTHER_TOPIC);
            if (ordered.length === 0) {
                box.innerHTML = '<span class="text-[11px] text-slate-400">표가 없어요</span>';
                return;
            }
            box.innerHTML = ordered.map(key => {
                const on = pendingGrammarTopics.includes(key);
                const label = key === GRAMMAR_OTHER_TOPIC ? '⭐ 기타' : `${key} ${grammarTopicLabel(key)}`;
                const cls = on ? 'border-violet-500 bg-violet-50 text-violet-600' : 'border-slate-200 bg-slate-50 text-slate-500';
                return `<button type="button" data-gtopic="${key}" onclick="toggleGrammarFilterTopic(this)" class="grammar-topic-btn text-[11px] font-bold px-2.5 py-1 rounded-lg border transition-all ${cls}">${label}</button>`;
            }).join('');
        }

        function toggleGrammarFilterTopic(btn) {
            const key = btn.dataset.gtopic;
            const i = pendingGrammarTopics.indexOf(key);
            if (i >= 0) pendingGrammarTopics.splice(i, 1);
            else pendingGrammarTopics.push(key);
            styleFilterPill(btn, i < 0); // vocab.js의 공용 헬퍼 재사용
            updateGrammarTopicAllLabel();
        }
        function setGrammarFilterMastery(btn) {
            pendingGrammarMastery = btn.dataset.gmastery;
            document.querySelectorAll('.grammar-mastery-btn').forEach(b => styleFilterPill(b, b === btn));
        }
        // 이미 고른 기준을 또 누르면 오름/내림 전환, 아니면 그 기준의 기본 방향 (단어장과 같은 규칙)
        function setGrammarFilterSort(btn) {
            const key = btn.dataset.gsort;
            pendingGrammarSort = (GSORT_KEY_OF[pendingGrammarSort] === key)
                ? GSORT_FLIP_OF[pendingGrammarSort]
                : GSORT_DEFAULT_OF[key];
            renderGrammarSortButtons();
        }

        // 정렬 버튼 라벨(↓↑)과 활성 상태 다시 그리기
        function renderGrammarSortButtons() {
            const activeKey = GSORT_KEY_OF[pendingGrammarSort];
            document.querySelectorAll('.grammar-sort-btn').forEach(b => {
                const key = b.dataset.gsort;
                const on = (key === activeKey);
                b.innerText = on ? GSORT_BTN_LABEL[pendingGrammarSort] : GSORT_BASE_LABEL[key];
                styleFilterPill(b, on);
            });
        }

        function syncGrammarFilterPanelUI() {
            //   [냐냐 요청] 주제도 품사·DELE 와 같은 규칙 — 패널에서는 전부 켜진 채로 시작한다
            pendingGrammarTopics = grammarFilterTopics.length === 0 ? allGrammarTopicKeys() : [...grammarFilterTopics];
            pendingGrammarMastery = grammarFilterMastery;
            document.querySelectorAll('.grammar-view-btn').forEach(b => styleFilterPill(b, b.dataset.gview === grammarGroupView));
            syncGrammarExpandBtn();
            pendingGrammarDele = grammarFilterDele.length === 0 ? [...ALL_GDELE_LIST] : [...grammarFilterDele];
            document.querySelectorAll('.grammar-dele-btn').forEach(b => styleFilterPill(b, pendingGrammarDele.includes(b.dataset.gdele)));
            renderDeleMissingNote('grammar-dele-note', 'grammar');
            pendingGrammarSort = grammarSortMode;
            renderGrammarTopicFilterButtons();
            updateGrammarTopicAllLabel();
            updateGrammarDeleAllLabel();
            document.querySelectorAll('.grammar-mastery-btn').forEach(b => styleFilterPill(b, b.dataset.gmastery === pendingGrammarMastery));
            renderGrammarSortButtons();
        }
        function toggleGrammarFilterPanel() {
            const panel = document.getElementById('grammar-filter-panel');
            if (!panel) return;
            const willOpen = panel.classList.contains('hidden');
            panel.classList.toggle('hidden');
            if (willOpen) syncGrammarFilterPanelUI();
            //   폰에선 버튼 오른쪽 끝에 맞춘 패널(288px)이 왼쪽 화면 밖으로 120px 나갔다 — 화면 안으로 민다 (2026-10-28)
            if (willOpen) {
                panel.style.right = '';
                const left = panel.getBoundingClientRect().left;
                if (left < 12) panel.style.right = (parseFloat(getComputedStyle(panel).right) - (12 - left)) + 'px';
            }
        }
        function closeGrammarFilterPanel() {
            document.getElementById('grammar-filter-panel')?.classList.add('hidden');
        }
        function applyGrammarFilters() {
            const allTopics = allGrammarTopicKeys();
            grammarFilterTopics = (pendingGrammarTopics.length === 0 || pendingGrammarTopics.length >= allTopics.length)
                ? [] : [...pendingGrammarTopics];
            grammarFilterMastery = pendingGrammarMastery;
            grammarFilterDele = (pendingGrammarDele.length === 0 || pendingGrammarDele.length === ALL_GDELE_LIST.length) ? [] : [...pendingGrammarDele];
            grammarSortMode = pendingGrammarSort;
            saveGrammarFilterPrefs();
            closeGrammarFilterPanel();
            renderGrammarTables();
        }
        function resetGrammarFilters() {
            pendingGrammarTopics = allGrammarTopicKeys();
            pendingGrammarMastery = 'all';
            pendingGrammarDele = [...ALL_GDELE_LIST];
            pendingGrammarSort = 'newest';
            grammarFilterTopics = [];
            grammarFilterMastery = 'all';
            grammarFilterDele = [];
            grammarSortMode = 'newest';
            syncGrammarFilterPanelUI();
            saveGrammarFilterPrefs();
            renderGrammarTables();
        }
        function updateGrammarFilterBadge() {
            const badge = document.getElementById('grammar-filter-badge');
            if (!badge) return;
            const active = grammarFilterTopics.length > 0 || grammarFilterMastery !== 'all'
                || grammarFilterDele.length > 0 || grammarSortMode !== 'newest';
            badge.classList.toggle('hidden', !active);
        }
        function renderGrammarFilterSummary() {
            const box = document.getElementById('grammar-filter-summary');
            if (!box) return;
            const chips = [];
            if (grammarFilterTopics.length > 0) chips.push(grammarFilterTopics.map(grammarTopicLabel).join('·'));
            if (grammarFilterDele.length) chips.push('DELE ' + grammarFilterDele.join('·'));
            //   [냐냐 요청] 한 노트만 보는 중일 때는 빠져나갈 길만 오른쪽에 둔다 (2026-09-16).
            //   무엇을 보고 있는지는 색인에 색으로 표시되고 화면에 그 노트가 떠 있으니,
            //   '~만 보는 중' 이라고 또 적을 것 없다.
            if (grammarSoloId) {
                box.innerHTML = `<button type="button" onclick="clearGrammarSolo()" class="ml-auto text-[11px] font-bold text-violet-500 hover:text-violet-700 underline underline-offset-2">전체 보기</button>`;
                return;
            }
            if (grammarFilterMastery === 'mastered') chips.push('마스터만');
            else if (grammarFilterMastery === 'not-mastered') chips.push('마스터 제외');
            else if (grammarFilterMastery === 'weak') chips.push('약점만');
            const sortLabel = { newest: '최신순', oldest: '오래된순', 'alpha-asc': '가나다순', 'alpha-desc': '가나다 역순' }[grammarSortMode] || '가나다순';
            const filterPart = chips.length > 0
                ? chips.map(c => `<span class="bg-violet-50 text-violet-600 font-bold px-2 py-0.5 rounded-full">${escapeHtml(c)}</span>`).join('')
                : `<span class="text-slate-400">전체 표</span>`;
            box.innerHTML = `<i class="fa-solid fa-filter text-[9px]"></i>${filterPart}<span class="text-slate-300">·</span><span class="text-slate-500">${sortLabel}</span>`;
        }
        // ============================================================
        // [냐냐 요청] 문법 보기 설정을 기기끼리 맞춘다 (2026-09-16).
        //   여태 이 설정들은 이 기기 localStorage 에만 있었다 — 색인에서 숨긴 노트를
        //   PC 에서 골라놔도 폰에서는 그대로 다 보였다. 이제 저장 짐(payload)에 같이 실어
        //   폰·PC 가 같은 모습으로 열린다. localStorage 는 그대로 둔다 (동기화가 꺼져 있거나
        //   서버에 아직 없을 때의 그물).
        //   ⚠️ 순서 주의: 시작할 때 loadFromStorage 가 먼저 돌고 loadGrammarFilterPrefs 가
        //      나중에 돈다. 그래서 서버에서 받은 것은 여기 세워뒀다가 마지막에 덮어씌운다 —
        //      안 그러면 이 기기의 옛 설정이 딴 기기에서 온 새 설정을 도로 밀어낸다.
        // ============================================================
        //   [냐냐 지적] 앱을 껐다 켜면 정렬·주제 묶기가 안 남았다 (2026-10-07).
        //     ① 보기를 바꾸자마자 창을 닫으면 1초 미룬 서버 저장이 끊긴다 — 이 기기엔 새 값이, 서버엔 옛 값이 남는데
        //        다음에 열 때 서버 것이 이겨서 옛 모습으로 돌아갔다. → 바꾼 시각(at)을 같이 적고 더 나중 것이 이긴다.
        //     ② 옛 데이터를 든 다른 창이 무엇이든 저장하면 그 창의 보기 설정까지 같이 올라가 덮었다 → 저장 번호(savedRev)가 막는다.
        let _syncedGrammarPrefs = null;
        let _grammarPrefsAt = 0;
        function grammarPrefsSnapshot() {
            return {
                at: _grammarPrefsAt || undefined,
                topics: grammarFilterTopics, mastery: grammarFilterMastery, sort: grammarSortMode, view: grammarGroupView,
                // [냐냐 요청] 마지막에 보던 모습까지 기억 — 펼침 단계 · 접어둔 주제 · 열어둔 노트
                expand: grammarViewMode, groups: grammarGroupCollapsed, open: grammarOpenState,
                indexOpen: grammarIndexOpenPref, indexHidden: grammarIndexHidden,
                indexGroups: grammarIndexCollapsed
            };
        }
        function applyGrammarPrefs(f) {
            if (!f || typeof f !== 'object') return;
            if (Array.isArray(f.topics)) grammarFilterTopics = f.topics;
            if (f.mastery) grammarFilterMastery = f.mastery;
            if (f.view === 'list' || f.view === 'group') grammarGroupView = f.view;
            // 예전에 저장해둔 값('topic' 등 지금은 없는 것)이 남아 있으면 기본(가나다순)으로
            if (f.sort) grammarSortMode = GSORT_KEY_OF[f.sort] ? f.sort : 'alpha-asc';
            // [냐냐 요청] 마지막에 보던 모습 복원 — 펼침 단계 · 접어둔 주제 · 열어둔 노트
            if (['default', 'topics-open', 'all-open'].includes(f.expand)) grammarViewMode = f.expand;
            if (f.groups && typeof f.groups === 'object') grammarGroupCollapsed = f.groups;
            if (f.open && typeof f.open === 'object') grammarOpenState = f.open;
            if (typeof f.indexOpen === 'boolean') grammarIndexOpenPref = f.indexOpen;
            if (f.indexHidden && typeof f.indexHidden === 'object') grammarIndexHidden = f.indexHidden;
            if (f.indexGroups && typeof f.indexGroups === 'object') grammarIndexCollapsed = f.indexGroups;
        }
        function saveGrammarFilterPrefs() {
            _grammarPrefsAt = Date.now();
            try { localStorage.setItem('nyanya_grammar_filters', JSON.stringify(grammarPrefsSnapshot())); } catch (e) {}
            s3('misc', 'grammarPrefs');
            //   딴 기기에도 넘어가게 짐에 실어 올린다 (1초 미룸이라 연달아 눌러도 한 번만 올라간다)
            if (typeof saveToStorage === 'function') saveToStorage();
        }
        function loadGrammarFilterPrefs() {
            let local = null;
            try {
                const raw = localStorage.getItem('nyanya_grammar_filters');
                if (raw) local = JSON.parse(raw);
            } catch (e) {}
            //   더 나중에 바꾼 쪽이 이긴다 — 옛 것을 먼저 깔고 새 것을 덮는다 (시각이 없는 옛 기록은 0)
            const atOf = (f) => (f && typeof f.at === 'number') ? f.at : 0;
            const both = [local, _syncedGrammarPrefs].filter(Boolean).sort((a, b) => atOf(a) - atOf(b));
            //   [냐냐 확인] 서버는 빈 객체를 지운다 — 다 펼친 상태(groups = {})가 '칸 없음' 으로 와서, 이긴 쪽인데도
            //   옛 기기의 접힘이 그대로 남았다 (10/19 크로스체크 groups·indexGroups). 이긴 쪽에 없는 칸은 빈 것으로 본다.
            const win = both[both.length - 1];
            if (win && win.at) ['groups', 'open', 'indexHidden', 'indexGroups'].forEach(k => { if (!win[k] || typeof win[k] !== 'object') win[k] = {}; });
            both.forEach(applyGrammarPrefs);
            _grammarPrefsAt = both.length ? atOf(both[both.length - 1]) : 0;
            //   [v3] 이 기기 것이 더 새것이면 짐(grammarPrefs)이 서버 것과 달라진다 — 새 저장소에도 싣는다 (10/19 크로스체크)
            if (local && atOf(local) > atOf(_syncedGrammarPrefs)) s3('misc', 'grammarPrefs');
        }

        // ---- 문법 표 편집기 ----
        let grammarEditorState = null; // { id, icon, title, desc, note, headers:[], rows:[[]] }

        // [냐냐 PATCH] 편집창(등록/수정) 너비 드래그 조절 — 열이 많은 표를 넓게 보기 위함. 조회 화면과 무관.
        let grammarEditorWidth = null; // px (null=기본 672)
        let _geResize = null;
        function loadGrammarEditorWidth() {
            try {
                const v = parseInt(localStorage.getItem('nyanya_grammar_editor_width') || '', 10);
                if (!isNaN(v)) grammarEditorWidth = v;
            } catch (e) {}
        }
        function clampGrammarEditorWidth(w) {
            const maxW = Math.round((window.innerWidth || 1200) * 0.95);
            return Math.max(480, Math.min(w, maxW, 1600));
        }
        function applyGrammarEditorWidth() {
            const box = document.getElementById('grammar-editor-box');
            if (!box) return;
            box.style.width = clampGrammarEditorWidth(grammarEditorWidth || 672) + 'px';
        }
        function startGrammarEditorResize(e) {
            const box = document.getElementById('grammar-editor-box');
            if (!box) return;
            e.preventDefault();
            _geResize = { startX: e.clientX, startW: box.getBoundingClientRect().width };
            document.addEventListener('mousemove', onGrammarEditorResize);
            document.addEventListener('mouseup', endGrammarEditorResize);
            document.body.style.userSelect = 'none';
        }
        function onGrammarEditorResize(e) {
            if (!_geResize) return;
            const box = document.getElementById('grammar-editor-box');
            if (!box) return;
            // 모달이 가운데 정렬이라 오른쪽으로 끈 만큼 좌우로 같이 늘어남 → ×2 해야 핸들이 커서를 따라감
            const w = clampGrammarEditorWidth(_geResize.startW + (e.clientX - _geResize.startX) * 2);
            box.style.width = w + 'px';
            grammarEditorWidth = w;
        }
        function endGrammarEditorResize() {
            _geResize = null;
            document.removeEventListener('mousemove', onGrammarEditorResize);
            document.removeEventListener('mouseup', endGrammarEditorResize);
            document.body.style.userSelect = '';
            try { if (grammarEditorWidth) localStorage.setItem('nyanya_grammar_editor_width', String(grammarEditorWidth)); } catch (e) {}
        }

        function openGrammarEditor(id) {
            if (id) {
                const existing = getAllGrammarTables().find(t => t.id === id);
                // [냐냐 요청] 옛 구조(desc/표/note)는 getNoteBlocks 가 블록으로 승격해 준다
                grammarEditorState = JSON.parse(JSON.stringify({
                    id: existing.id,
                    icon: existing.icon || '📋',
                    title: existing.title || '',
                    blocks: getNoteBlocks(existing),
                    _isBaseId: !!GRAMMAR_TABLES.find(b => b.id === existing.id)
                }));
                if (!grammarEditorState.blocks.length) grammarEditorState.blocks = [emptyTableBlock()];
            } else {
                grammarEditorState = {
                    id: 'custom-' + Date.now(),
                    icon: '📋',
                    title: '',
                    blocks: [emptyTextBlock('plain'), emptyTableBlock()],
                    _isBaseId: false
                };
            }
            geOpenBlocks = {};   // 접기 상태는 열 때마다 초기화 (전부 펼침)
            document.getElementById('grammar-editor-modal').classList.remove('hidden');
            applyGrammarEditorWidth(); // [냐냐 PATCH] 저장된/기본 너비 적용
            document.getElementById('grammar-editor-title').innerText = id ? '내용 수정' : '새로 만들기';
            renderGrammarEditorFields();
        }

        function closeGrammarEditor() {
            document.getElementById('grammar-editor-modal').classList.add('hidden');
            grammarEditorState = null;
        }

        // [냐냐 PATCH] 문법 종류별 아이콘 목록 — 냐냐가 '주제 관리'에서 직접 편집 가능(저장키 grammarTopics)
        const DEFAULT_GRAMMAR_ICONS = [
            { icon: '📘', label: '기본' },
            { icon: '🔢', label: '숫자' },
            { icon: '👤', label: '인칭/대명사' },
            { icon: '⏰', label: '시제' },
            { icon: '🔀', label: '동사변화' },
            { icon: '📝', label: '형용사' },
            { icon: '🔗', label: '전치사/접속사' },
            { icon: '❗', label: '불규칙' },
            { icon: '💬', label: '회화' },
            { icon: '⭐', label: '기타' },
        ];
        let GRAMMAR_ICONS = DEFAULT_GRAMMAR_ICONS.map(x => ({ ...x })); // 로드 시 저장된 목록으로 덮어씀
        function renderGeIconPicker(desired) {
            const sel = document.getElementById('ge-icon');
            if (!sel || sel.tagName !== 'SELECT') return;
            const cur = desired || sel.value || '📘';
            let opts = GRAMMAR_ICONS.map(g => `<option value="${g.icon}">${g.icon} ${escapeHtml(g.label)}</option>`).join('');
            // 현재 아이콘이 주제 목록에 없으면(구버전 기본표 등) 임시 옵션 추가
            if (cur && !GRAMMAR_ICONS.some(g => g.icon === cur)) {
                opts = `<option value="${cur}">${cur} (주제 미지정)</option>` + opts;
            }
            sel.innerHTML = opts;
            sel.value = cur; // 옵션 채운 뒤 값 지정 (빈 select에 미리 넣으면 안 먹힘)
        }
        // ============================================================
        // [냐냐 PATCH] 주제 관리 — 아이콘+주제 이름 목록을 직접 편집
        //   여기서 만든 주제로 필터(주제)·아이콘 피커·조회 표시가 전부 연동됨
        // ============================================================
        let topicEditorState = null; // 편집 중 임시 복사본 [{icon,label}]

        function openTopicManager() {
            topicEditorState = GRAMMAR_ICONS.map(x => ({ icon: x.icon, label: x.label }));
            renderTopicManagerList();
            document.getElementById('topic-manager-modal').classList.remove('hidden');
        }
        function closeTopicManager() {
            document.getElementById('topic-manager-modal').classList.add('hidden');
            topicEditorState = null;
        }
        function renderTopicManagerList() {
            const box = document.getElementById('topic-manager-list');
            if (!box || !topicEditorState) return;
            if (topicEditorState.length === 0) {
                box.innerHTML = '<p class="text-center text-sm text-slate-400 py-6">주제가 없어요. 아래 버튼으로 추가해 주세요!</p>';
                return;
            }
            box.innerHTML = topicEditorState.map((t, i) => `
                <div class="flex items-center gap-2">
                    <input type="text" value="${escapeHtml(t.icon || '').replace(/"/g, '&quot;')}" oninput="topicMgrUpdate(${i}, 'icon', this.value)" maxlength="8" placeholder="🙂" class="w-12 shrink-0 text-center bg-slate-50 px-1 py-2 rounded-lg border border-slate-200 text-lg focus:outline-none focus:ring-2 focus:ring-violet-500">
                    <input type="text" value="${escapeHtml(t.label || '').replace(/"/g, '&quot;')}" oninput="topicMgrUpdate(${i}, 'label', this.value)" placeholder="주제 이름 (예: 시제)" class="flex-1 min-w-0 bg-slate-50 px-3 py-2 rounded-lg border border-slate-200 text-sm font-bold focus:outline-none focus:ring-2 focus:ring-violet-500">
                    <button type="button" onclick="topicMgrMove(${i}, -1)" title="위로" class="w-7 h-7 shrink-0 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 ${i === 0 ? 'opacity-30 pointer-events-none' : ''}"><i class="fa-solid fa-chevron-up text-xs"></i></button>
                    <button type="button" onclick="topicMgrMove(${i}, 1)" title="아래로" class="w-7 h-7 shrink-0 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 ${i === topicEditorState.length - 1 ? 'opacity-30 pointer-events-none' : ''}"><i class="fa-solid fa-chevron-down text-xs"></i></button>
                    <button type="button" onclick="topicMgrDelete(${i})" title="삭제" class="w-7 h-7 shrink-0 rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-50"><i class="fa-solid fa-trash text-xs"></i></button>
                </div>
            `).join('');
        }
        function topicMgrUpdate(i, field, value) {
            if (!topicEditorState || !topicEditorState[i]) return;
            topicEditorState[i][field] = value; // input 값은 실시간 반영 (재렌더 안 함 → 포커스 유지)
        }
        function topicMgrAdd() {
            if (!topicEditorState) return;
            topicEditorState.push({ icon: '⭐', label: '' });
            renderTopicManagerList();
            // 방금 추가한 주제 이름 칸에 포커스
            const box = document.getElementById('topic-manager-list');
            const inputs = box ? box.querySelectorAll('input[type="text"]') : [];
            if (inputs.length >= 1) inputs[inputs.length - 1].focus();
        }
        function topicMgrDelete(i) {
            if (!topicEditorState) return;
            topicEditorState.splice(i, 1);
            renderTopicManagerList();
        }
        function topicMgrMove(i, dir) {
            if (!topicEditorState) return;
            const j = i + dir;
            if (j < 0 || j >= topicEditorState.length) return;
            [topicEditorState[i], topicEditorState[j]] = [topicEditorState[j], topicEditorState[i]];
            renderTopicManagerList();
        }
        function topicMgrReset() {
            showConfirm("주제 목록을 기본값으로?", "지금 편집 중인 내용이 기본 주제 목록으로 바뀌어요. (저장을 눌러야 실제로 적용돼요)", () => {
                topicEditorState = DEFAULT_GRAMMAR_ICONS.map(x => ({ ...x }));
                renderTopicManagerList();
            });
        }
        function saveTopicManager() {
            if (!topicEditorState) return;
            // 아이콘 비어있는 행은 제외, 주제 이름 없으면 아이콘으로 대체
            const cleaned = topicEditorState
                .map(t => ({ icon: (t.icon || '').trim(), label: (t.label || '').trim() }))
                .filter(t => t.icon)
                .map(t => ({ icon: t.icon, label: t.label || t.icon }));
            if (cleaned.length === 0) { showToast("주제를 하나 이상 남겨 주세요!", "error"); return; }
            GRAMMAR_ICONS = cleaned;
            s3('misc', 'grammarTopics');   // [v3] 10/26 — 새 저장소에 안 실리던 설정
            closeTopicManager();
            saveToStorage();
            renderGrammarTables();          // 조회 화면 주제 칩 갱신
            if (typeof renderGeIconPicker === 'function') renderGeIconPicker(); // 아이콘 피커 갱신
            showToast("주제 목록을 저장했어요! ✨", "success");
        }

        // ============================================================
        // [냐냐 요청] 편집기 = 블록 목록 — 글 블록과 표 블록을 추가·삭제·순서 변경
        //   ⚠️ 표를 건드릴 때마다 전체를 다시 그리면 글 블록의 커서가 날아간다.
        //      그래서 표 조작은 renderGeTableGrid(블록번호) 로 그 블록만 다시 그린다.
        // ============================================================
        let geOpenBlocks = {};   // 블록id → 펼침 여부 (없으면 펼친 것으로 봄)

        function geBlock(bi) {
            const s = grammarEditorState;
            return (s && s.blocks && s.blocks[bi]) ? s.blocks[bi] : null;
        }
        function geBlockOpen(id) { return geOpenBlocks[id] !== false; }
        function toggleGeBlock(id) { geOpenBlocks[id] = !geBlockOpen(id); renderGeBlocks(); }

        function renderGrammarEditorFields() {
            const s = grammarEditorState;
            if (!s) return;
            renderGeIconPicker(s.icon || '📘'); // [냐냐 PATCH] 주제 콤보박스 채우고 현재 값 선택
            document.getElementById('ge-title').value = s.title;
            renderGeBlocks();
        }

        // 서식 도구 모음 — 글 블록마다 하나씩 만들어 준다 (id 만 다름)
        function geRtToolbar(id) {
            const b = (fn, title, inner, cls) =>
                `<button type="button" onmousedown="event.preventDefault()" onclick="${fn}" title="${title}" class="${cls || 'w-7 h-7 rounded-lg text-slate-600 hover:bg-white hover:text-violet-600 font-black text-xs transition-all'}">${inner}</button>`;
            const sep = '<span class="w-px h-4 bg-slate-200 mx-0.5"></span>';
            const ico = 'w-7 h-7 rounded-lg hover:bg-white transition-all flex items-center justify-center';
            return `<div class="flex items-center gap-1 flex-wrap bg-slate-50 border border-slate-200 rounded-xl px-1.5 py-1">
                ${b(`rtExec('${id}','bold')`, '굵게', 'B')}
                ${b(`rtExec('${id}','italic')`, '기울임', 'I', 'w-7 h-7 rounded-lg text-slate-600 hover:bg-white hover:text-violet-600 font-black text-xs italic transition-all')}
                ${b(`rtHighlight('${id}')`, '형광펜', '<i class="fa-solid fa-highlighter text-[11px] text-amber-500"></i>', ico)}
                ${b(`rtRed('${id}')`, '빨간 글씨', '<i class="fa-solid fa-pen text-[11px] text-red-500"></i>', ico)}
                ${b(`rtBlue('${id}')`, '파란 글씨', '<i class="fa-solid fa-pen text-[11px] text-blue-600"></i>', ico)}
                ${b(`rtHeading('${id}')`, '소제목', 'H', 'w-7 h-7 rounded-lg text-slate-600 hover:bg-white hover:text-violet-600 font-black text-[11px] transition-all')}
                ${sep}
                ${b(`rtToggleList('${id}')`, '글머리 기호 넣기/빼기', '<i class="fa-solid fa-list-ul text-[11px] text-slate-600"></i>', ico)}
                ${b(`rtOutdent('${id}')`, '수준 올리기 (Shift+Tab)', '<i class="fa-solid fa-outdent text-[11px] text-slate-600"></i>', ico)}
                ${b(`rtIndent('${id}')`, '수준 내리기 (Tab)', '<i class="fa-solid fa-indent text-[11px] text-slate-600"></i>', ico)}
                ${sep}
                ${b(`rtClearFormat('${id}')`, '서식 지우기', '<i class="fa-solid fa-eraser text-[11px] text-slate-400"></i>', ico)}
                ${sep}
                ${b(`rtInsertLabel('${id}','ej.')`, '예시 표시 넣기', 'ej.', 'h-7 px-1.5 rounded-lg text-slate-600 hover:bg-white hover:text-violet-600 font-black text-[11px] transition-all')}
                ${b(`rtInsertLabel('${id}','Q.')`, '질문 표시 넣기', 'Q.', 'h-7 px-1.5 rounded-lg text-slate-600 hover:bg-white hover:text-violet-600 font-black text-[11px] transition-all')}
                ${b(`rtInsertLabel('${id}','A.')`, '답 표시 넣기', 'A.', 'h-7 px-1.5 rounded-lg text-slate-600 hover:bg-white hover:text-violet-600 font-black text-[11px] transition-all')}
                ${sep}
                <!-- [냐냐 요청] 자판으로 치기 번거로운 기호 -->
                ${RT_SYMBOLS.map(s => b(`rtInsertSymbol('${id}','${s.ch}')`, s.title + ' 넣기', s.ch,
                    'w-7 h-7 rounded-lg text-slate-600 hover:bg-white hover:text-violet-600 font-black text-sm transition-all')).join('')}
            </div>`;
        }

        function renderGeBlocks() {
            const s = grammarEditorState;
            const box = document.getElementById('ge-blocks');
            if (!s || !box) return;
            const total = s.blocks.length;
            box.innerHTML = s.blocks.map((b, bi) => {
                const open = geBlockOpen(b.id);
                const isText = b.type === 'text';
                const label = isText ? (b.style === 'tip' ? '💡 팁 상자' : '📝 글') : '📋 표';
                // 접었을 때만 미리보기를 보여준다 (펼친 채로 타이핑하면 미리보기가 옛 내용으로 남으니까)
                const preview = open ? '' : escapeHtml(geBlockPreview(b));
                const inner = isText ? `
                    ${geRtToolbar('ge-rt-' + bi)}
                    <div id="ge-rt-${bi}" contenteditable="true" spellcheck="false"
                        data-placeholder="내용을 자유롭게 적어보세요"
                        onkeydown="rtKeydown(event,'ge-rt-${bi}')" onpaste="rtPaste(event,'ge-rt-${bi}')" oninput="rtSyncState('ge-rt-${bi}')"
                        onclick="rtEditorClick(event,'ge-rt-${bi}')" title="Ctrl+클릭으로 줄을 여러 개 고를 수 있어요"
                        class="nyanya-rt-edit w-full bg-slate-50 px-4 py-2.5 rounded-xl border border-slate-200 text-sm"></div>` : `
                    <div class="flex justify-end gap-1">
                        <!-- [냐냐 요청] 이 표의 칸을 단어장 단어에 이어두는 화면 (이어둔 칸만 빈칸 채점에서 단어 점수를 받음) -->
                        <button type="button" onclick="openGrammarWordLink(${bi})" title="표 칸을 단어장 단어와 이어두기 — 단어 시험처럼 외우는 표에 쓰세요" class="mr-auto text-[11px] font-bold bg-violet-50 text-violet-600 px-2 py-1 rounded-lg hover:bg-violet-100"><i class="fa-solid fa-link"></i> 단어 연결</button>
                        <!-- [냐냐 요청] 칸 안의 글씨 일부에만 형광펜. 칸에서 글자를 드래그한 채로 누른다.
                             onmousedown 을 막아야 입력칸이 포커스를 안 잃어서 고른 글자가 살아 있다. -->
                        <button type="button" onmousedown="event.preventDefault()" onclick="geMarkSelection(${bi})" title="칸에서 글자를 드래그한 뒤 누르면 그 글자에만 형광펜 (아무것도 안 고르고 누르면 그 칸의 형광펜을 지웁니다)" class="text-[11px] font-bold bg-amber-50 text-amber-600 px-2 py-1 rounded-lg hover:bg-amber-100"><i class="fa-solid fa-highlighter"></i> 형광펜</button>
                        <button type="button" onclick="addGeHeaderRow(${bi})" title="헤더 줄을 맨 위에 추가 (최대 3줄)" class="text-[11px] font-bold bg-[#e8f2fb] text-[#2c5578] px-2 py-1 rounded-lg hover:bg-[#d8e9f7]"><i class="fa-solid fa-plus"></i> 헤더줄</button>
                        <button type="button" onclick="addGeColumn(${bi})" class="text-[11px] font-bold bg-violet-50 text-violet-600 px-2 py-1 rounded-lg hover:bg-violet-100"><i class="fa-solid fa-plus"></i> 열</button>
                        <button type="button" onclick="removeGeColumn(${bi})" class="text-[11px] font-bold bg-slate-100 text-slate-500 px-2 py-1 rounded-lg hover:bg-slate-200"><i class="fa-solid fa-minus"></i> 열</button>
                    </div>
                    <input id="ge-cap-${bi}" name="ge-cap" autocomplete="off" autocorrect="off" spellcheck="false" value="${escapeAttr(b.caption || '')}" oninput="updateGeTableCaption(${bi}, this.value)"
                        placeholder="표 제목 — 이 표가 뭘 다루는지 한 줄 (예: 직설법 현재 불규칙)" title="AI 채점·문장 만들기에 이 제목이 같이 넘어가요"
                        class="w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold text-slate-700 placeholder:text-slate-300 placeholder:font-normal focus:outline-none focus:ring-1 focus:ring-violet-400">
                    <div id="ge-grid-${bi}" class="overflow-x-auto"></div>
                    <button type="button" onclick="addGeRow(${bi})" class="w-full py-2 border border-dashed border-slate-300 rounded-xl text-xs font-bold text-slate-500 hover:bg-slate-50 hover:border-violet-300 transition-all"><i class="fa-solid fa-plus mr-1"></i> 행 추가</button>`;
                return `
                <div class="border border-slate-200 rounded-2xl overflow-hidden">
                    <div class="flex items-center gap-1 px-2 py-1.5 bg-slate-50 border-b border-slate-200">
                        <button type="button" onclick="toggleGeBlock('${b.id}')" class="flex items-center gap-2 min-w-0 flex-1 text-left">
                            <i class="fa-solid fa-chevron-down text-slate-400 text-[10px] transition-transform" style="${open ? 'transform:rotate(180deg);' : ''}"></i>
                            <span class="text-xs font-extrabold text-slate-600 shrink-0">${label}</span>
                            <span class="text-[11px] text-slate-400 truncate">${preview}</span>
                        </button>
                        ${isText ? `<button type="button" onclick="toggleGeTextStyle(${bi})" title="${b.style === 'tip' ? '보통 글로 바꾸기' : '💡 팁 상자로 바꾸기'}" class="w-6 h-6 rounded text-[11px] ${b.style === 'tip' ? 'bg-amber-100' : 'opacity-30 hover:opacity-100'}">💡</button>` : ''}
                        <button type="button" onclick="moveGeBlock(${bi}, -1)" title="블록 위로" class="w-6 h-6 rounded text-slate-400 hover:text-violet-600 ${bi === 0 ? 'invisible' : ''}"><i class="fa-solid fa-chevron-up text-[10px]"></i></button>
                        <button type="button" onclick="moveGeBlock(${bi}, 1)" title="블록 아래로" class="w-6 h-6 rounded text-slate-400 hover:text-violet-600 ${bi === total - 1 ? 'invisible' : ''}"><i class="fa-solid fa-chevron-down text-[10px]"></i></button>
                        <button type="button" onclick="removeGeBlock(${bi})" title="이 블록 삭제" class="w-6 h-6 rounded text-slate-400 hover:text-red-500"><i class="fa-solid fa-trash text-[10px]"></i></button>
                    </div>
                    <div class="${open ? '' : 'hidden'} p-2 space-y-2">${inner}</div>
                </div>`;
            }).join('');

            // 글 블록 내용은 innerHTML 로 넣어야 서식이 살아난다 (문자열 템플릿에 넣으면 escape 문제가 생김)
            s.blocks.forEach((b, bi) => {
                if (b.type !== 'text') return;
                const el = document.getElementById('ge-rt-' + bi);
                if (!el) return;
                el.dataset.stateKey = `blocks.${bi}.html`;
                el.innerHTML = b.html ? renderRichText(b.html) : '';
            });
            // 표 블록 그리드
            s.blocks.forEach((b, bi) => { if (b.type === 'table') renderGeTableGrid(bi); });
        }

        function geBlockPreview(b) {
            if (b.type === 'text') return (richTextToPlain(b.html) || '(비어 있음)').slice(0, 40);
            const head = (b.caption || '').trim()
                || ((b.headerRows || []).slice(-1)[0] || []).filter(h => (h || '').trim()).join(' · ');
            return `${head || '(제목 없음)'} — ${(b.rows || []).length}줄`;
        }

        function renderGeTableGrid(bi) {
            const s = grammarEditorState;
            const b = geBlock(bi);
            const grid = document.getElementById('ge-grid-' + bi);
            if (!s || !b || !grid) return;
            const hl = noteCellHighlights(s.id, b.id);   // 이 표 블록의 칸 강조 {"행-열": true}
            const mk = noteCellMarks(s.id, b.id);        // 칸 안 글씨 형광펜 {"행-열": ["글자", …]}
            const colCount = geColCount(bi);
            // ① 열 조작줄 — 열 이동 ◀▶ 과 열 강조는 따로 빼둔다
            //    (헤더를 가로로 병합해도 열마다 버튼이 그대로 남아 있어야 열을 옮길 수 있음)
            let html = '<table class="border-collapse w-full"><thead><tr>';
            for (let ci = 0; ci < colCount; ci++) {
                const isColHl = (b.highlightCols || []).includes(ci);
                html += `<th class="p-1 align-bottom">
                    <div class="flex items-center justify-center gap-1 mb-1">
                        <button type="button" onclick="moveGeCol(${bi}, ${ci}, -1)" title="왼쪽으로" class="w-5 h-5 rounded text-slate-400 hover:text-violet-600 hover:bg-violet-50 transition-colors flex items-center justify-center ${ci === 0 ? 'invisible' : ''}"><i class="fa-solid fa-chevron-left text-[9px]"></i></button>
                        <button type="button" onclick="moveGeCol(${bi}, ${ci}, 1)" title="오른쪽으로" class="w-5 h-5 rounded text-slate-400 hover:text-violet-600 hover:bg-violet-50 transition-colors flex items-center justify-center ${ci === colCount - 1 ? 'invisible' : ''}"><i class="fa-solid fa-chevron-right text-[9px]"></i></button>
                    </div>
                    <button type="button" onclick="toggleGeHighlight(${bi}, ${ci})" class="w-full text-[10px] font-bold rounded-md py-1 transition-all ${isColHl ? 'bg-[#5896cb] text-white' : 'bg-slate-100 text-slate-400 hover:bg-slate-200'}">${isColHl ? '★ 열 강조 켬' : '☆ 열 강조'}</button>
                </th>`;
            }
            html += `<th class="p-1 w-16"></th></tr>`;

            // ② 헤더 줄들 — 칸 우클릭으로 헤더끼리 병합, 오른쪽 버튼으로 줄 순서 바꾸기·삭제
            const hRows = b.headerRows;
            const hMerges = b.headerMerges || {};
            const hHidden = buildMergeHidden(hMerges);
            hRows.forEach((hr, hi) => {
                html += '<tr>';
                for (let ci = 0; ci < colCount; ci++) {
                    if (hHidden.has(`${hi}-${ci}`)) continue;   // 다른 헤더 칸에 덮임
                    const mg = hMerges[`${hi}-${ci}`];
                    const cs = mg ? Math.max(1, mg.cs || 1) : 1;
                    const rs = mg ? Math.max(1, mg.rs || 1) : 1;
                    const spanAttr = `${cs > 1 ? ` colspan="${cs}"` : ''}${rs > 1 ? ` rowspan="${rs}"` : ''}`;
                    // [냐냐 요청] 병합 표시는 따로 안 넣는다 — 입력칸이 합쳐진 넓이·높이만큼 늘어나는 걸로 충분
                    html += `<th class="p-1 align-middle"${spanAttr} oncontextmenu="openGeCellMenu(event, ${bi}, ${hi}, ${ci}, 'header')">
                        <input value="${escapeAttr(hr[ci] || '')}" oninput="updateGeHeader(${bi}, ${hi}, ${ci}, this.value)" placeholder="열 제목" class="ge-cell w-full min-w-[90px] bg-[#f3f8fd] border border-[#cfdeeb] rounded-lg px-2 py-1.5 text-xs font-bold text-[#2c5578] focus:outline-none focus:ring-1 focus:ring-[#5896cb]">
                    </th>`;
                }
                html += `<th class="p-1 align-middle">
                    <div class="flex items-center justify-center gap-0.5">
                        <button type="button" onclick="moveGeHeaderRow(${bi}, ${hi}, -1)" title="헤더 줄 위로" class="w-4 h-5 rounded text-slate-300 hover:text-violet-600 ${hi === 0 ? 'invisible' : ''}"><i class="fa-solid fa-chevron-up text-[9px]"></i></button>
                        <button type="button" onclick="moveGeHeaderRow(${bi}, ${hi}, 1)" title="헤더 줄 아래로" class="w-4 h-5 rounded text-slate-300 hover:text-violet-600 ${hi === hRows.length - 1 ? 'invisible' : ''}"><i class="fa-solid fa-chevron-down text-[9px]"></i></button>
                        <button type="button" onclick="removeGeHeaderRow(${bi}, ${hi})" title="헤더 줄 삭제" class="w-4 h-5 rounded text-slate-300 hover:text-red-500 ${hRows.length <= 1 ? 'invisible' : ''}"><i class="fa-solid fa-circle-minus text-[9px]"></i></button>
                    </div>
                </th></tr>`;
            });
            html += `</thead><tbody>`;
            // [냐냐 요청] 병합된 칸은 대표 칸만 그리고, 덮인 칸은 건너뜀
            const merges = b.merges || {};
            const hidden = buildMergeHidden(merges);
            b.rows.forEach((row, ri) => {
                html += '<tr>';
                for (let ci = 0; ci < colCount; ci++) {
                    if (hidden.has(`${ri}-${ci}`)) continue;      // 다른 칸에 덮임
                    const mg = merges[`${ri}-${ci}`];
                    const cs = mg ? Math.max(1, mg.cs || 1) : 1;
                    const rs = mg ? Math.max(1, mg.rs || 1) : 1;
                    const spanAttr = `${cs > 1 ? ` colspan="${cs}"` : ''}${rs > 1 ? ` rowspan="${rs}"` : ''}`;
                    const val = (row || [])[ci] || '';
                    // [냐냐 PATCH] 각 칸에 별표 → 클릭하면 연분홍 강조 토글 (편집 중에도 가능)
                    const isHl = !!hl[`${ri}-${ci}`];
                    const starColor = isHl ? 'text-pink-400' : 'text-slate-300 hover:text-pink-300';
                    // [냐냐 요청] 병합 표시는 따로 안 넣는다 — 기본 배경이 합쳐진 넓이·높이만큼 늘어나는 걸로 충분
                    const cellBg = isHl ? 'bg-[#ffe0ec]' : 'bg-slate-50';
                    html += `<td class="p-1 align-middle"${spanAttr} oncontextmenu="openGeCellMenu(event, ${bi}, ${ri}, ${ci}, 'body')">
                        <div class="ge-cell flex items-center gap-1 ${cellBg} rounded-lg px-1">
                            <button type="button" onclick="toggleGeCellHighlight(${bi}, ${ri}, ${ci})" title="칸 강조" class="${starColor} transition-colors shrink-0"><i class="fa-solid fa-star text-[10px]"></i></button>
                            <span class="relative flex-1 min-w-[70px] block">
                                <span class="ge-cell-ov absolute inset-0 px-2 py-1.5 text-xs leading-4 border border-transparent rounded-lg whitespace-pre overflow-hidden text-transparent pointer-events-none">${markCellHtml(val, mk[`${ri}-${ci}`], true)}</span>
                                <input value="${escapeAttr(val)}" data-ge-bi="${bi}" data-ge-ri="${ri}" data-ge-ci="${ci}" oninput="updateGeCell(${bi}, ${ri}, ${ci}, this.value); geSyncCellOverlay(this)" onscroll="geSyncCellOverlay(this)" onkeydown="handleGeCellKey(event, ${bi}, ${ri}, ${ci})" class="relative w-full bg-transparent border border-slate-200 rounded-lg px-2 py-1.5 text-xs leading-4 focus:outline-none focus:ring-1 focus:ring-violet-400">
                            </span>
                        </div>
                    </td>`;
                }
                // [냐냐 요청] 행 이동 ▲▼ 과 삭제를 헤더 줄처럼 한 줄로 나란히
                html += `<td class="p-1 align-middle">
                    <div class="flex items-center justify-center gap-0.5">
                        <button type="button" onclick="moveGeRow(${bi}, ${ri}, -1)" title="행 위로" class="w-4 h-5 rounded text-slate-300 hover:text-violet-600 transition-colors ${ri === 0 ? 'invisible' : ''}"><i class="fa-solid fa-chevron-up text-[9px]"></i></button>
                        <button type="button" onclick="moveGeRow(${bi}, ${ri}, 1)" title="행 아래로" class="w-4 h-5 rounded text-slate-300 hover:text-violet-600 transition-colors ${ri === b.rows.length - 1 ? 'invisible' : ''}"><i class="fa-solid fa-chevron-down text-[9px]"></i></button>
                        <button type="button" onclick="removeGeRow(${bi}, ${ri})" title="행 삭제" class="w-4 h-5 rounded text-slate-300 hover:text-red-500 transition-colors"><i class="fa-solid fa-circle-minus text-[9px]"></i></button>
                    </div>
                </td>`;
                html += '</tr>';
            });
            html += '</tbody></table>';
            grid.innerHTML = html;
        }

        // [냐냐 요청] 편집창에서도 진짜 형광펜이 보이게 한다 (2026-09-10).
        //   입력칸은 글자 일부를 못 칠하니 같은 글자를 뒤에 깔고 색만 비치게 한다.
        //   뒤에 깐 글자는 안 보여야 한다(text-transparent) — 안 그러면 두 겹으로 겹쳐 보인다.
        //   글자가 칸보다 길어 옆으로 밀리면 스크롤도 같이 맞춘다.
        function geSyncCellOverlay(el) {
            if (!el) return;
            const ov = el.parentElement ? el.parentElement.querySelector('.ge-cell-ov') : null;
            if (!ov) return;
            const st = grammarEditorState;
            const bi = Number(el.dataset.geBi), ri = Number(el.dataset.geRi), ci = Number(el.dataset.geCi);
            const b = st ? geBlock(bi) : null;
            const marks = (st && b) ? (noteCellMarks(st.id, b.id)[`${ri}-${ci}`] || []) : [];
            ov.innerHTML = markCellHtml(el.value, marks, true);
            ov.scrollLeft = el.scrollLeft;
        }

        // [냐냐 요청] 칸에서 고른 글자에만 형광펜 (2026-09-10).
        //   칸은 입력칸이라 서식을 못 담는다. 그래서 '어느 글자를 칠했나' 만 따로 적어두고
        //   조회 화면에서 그 글자를 찾아 칠한다 (markCellHtml). 칸 값은 맨 글자 그대로 남는다.
        //   같은 글자를 또 고르면 지운다. 아무것도 안 고르고 누르면 그 칸을 통째로 지운다.
        function geMarkSelection(bi) {
            const st = grammarEditorState;
            const b = geBlock(bi);
            if (!st || !b) return;
            const el = document.activeElement;
            if (!el || el.tagName !== 'INPUT' || el.dataset.geBi === undefined) {
                showToast("표 칸을 누르고 칠할 글자를 드래그한 뒤에 눌러주세요", "info");
                return;
            }
            const ri = Number(el.dataset.geRi), ci = Number(el.dataset.geCi);
            if (Number(el.dataset.geBi) !== bi || !Number.isFinite(ri) || !Number.isFinite(ci)) {
                showToast("이 표의 칸을 골라주세요", "info");
                return;
            }
            const map = noteCellMarks(st.id, b.id);
            const key = `${ri}-${ci}`;
            const cur = (map[key] || []).slice();
            const text = String(el.value || '');
            const sel = text.slice(el.selectionStart || 0, el.selectionEnd || 0).trim();
            if (!sel) {
                if (!cur.length) { showToast("칠할 글자를 드래그해서 골라주세요", "info"); return; }
                delete map[key];
                setNoteCellMarks(st.id, b.id, map);
                showToast("이 칸의 형광펜을 지웠어요", "success");
            } else {
                const at = cur.indexOf(sel);
                if (at >= 0) { cur.splice(at, 1); showToast(`"${sel}" 형광펜을 지웠어요`, "info"); }
                else { cur.push(sel); showToast(`"${sel}" 에 형광펜을 칠했어요 🖍️`, "success"); }
                if (cur.length) map[key] = cur; else delete map[key];
                setNoteCellMarks(st.id, b.id, map);
            }
            saveToStorage();
            //   격자를 통째로 다시 그리면 고른 글자와 커서가 풀려서 바로 또 못 누른다.
            //   뒤에 깐 글자만 새로 그리고 고른 상태는 그대로 둔다.
            geSyncCellOverlay(el);
        }

        // ── 블록 추가 / 삭제 / 순서 ────────────────────────────────
        function addGeBlock(type) {
            const s = grammarEditorState;
            if (!s) return;
            s.blocks.push(type === 'table' ? emptyTableBlock() : emptyTextBlock('plain'));
            renderGeBlocks();
            // 방금 추가한 블록으로 스크롤
            const box = document.getElementById('ge-blocks');
            if (box && box.lastElementChild) box.lastElementChild.scrollIntoView({ block: 'nearest' });
        }

        function removeGeBlock(bi) {
            const s = grammarEditorState;
            const b = geBlock(bi);
            if (!s || !b) return;
            if (s.blocks.length <= 1) { showToast("블록은 최소 하나는 있어야 해요", "error"); return; }
            const doRemove = () => {
                if (s.id) setNoteCellHighlights(s.id, b.id, {});   // 이 블록의 칸 강조도 정리
                s.blocks.splice(bi, 1);
                renderGeBlocks();
            };
            const kept = b.type === 'text'
                ? [richTextToPlain(b.html)].filter(v => (v || '').trim())
                : [...(b.headerRows || []).flat(), ...((b.rows || []).flat())].map(v => (v || '').toString().trim()).filter(Boolean);
            if (!kept.length) { doRemove(); return; }
            showConfirm(
                b.type === 'text' ? "이 글 블록을 지울까요?" : "이 표 블록을 지울까요?",
                `지워지는 내용: ${geLostPreview(kept)}`,
                doRemove,
                { okLabel: '지울래요', cancelLabel: '아니요' }
            );
        }

        function moveGeBlock(bi, dir) {
            const s = grammarEditorState;
            if (!s) return;
            const nb = bi + dir;
            if (nb < 0 || nb >= s.blocks.length) return;
            [s.blocks[bi], s.blocks[nb]] = [s.blocks[nb], s.blocks[bi]];
            renderGeBlocks();
        }

        // 글 블록을 보통 글 ↔ 💡 팁 상자로 전환
        function toggleGeTextStyle(bi) {
            const b = geBlock(bi);
            if (!b || b.type !== 'text') return;
            b.style = b.style === 'tip' ? 'plain' : 'tip';
            renderGeBlocks();
        }

        // [냐냐 PATCH] 편집 중 칸 강조 토글 (노트 id + 블록 id 기준으로 저장)
        function toggleGeCellHighlight(bi, ri, ci) {
            const s = grammarEditorState;
            const b = geBlock(bi);
            if (!s || !s.id || !b) return;
            const map = noteCellHighlights(s.id, b.id);
            const key = `${ri}-${ci}`;
            if (map[key]) delete map[key]; else map[key] = true;
            setNoteCellHighlights(s.id, b.id, map);
            renderGeTableGrid(bi);
        }

        function escapeAttr(s) {
            return String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
        }

        // ============================================================
        // [냐냐 요청] 뜻의 (역)·(재) 를 동그라미 글자로 보여준다 (2026-09-28).
        //   역 = 역구조동사로 쓰는 뜻 (tocar: (역)~가 당첨되다), 재 = 재귀로 쓰는 뜻. 표시는 뜻 앞 (2026-09-29).
        //   '역'·'재' 원문자는 유니코드에 없어서(㉮~㉻ 14자뿐) 화면에서 그린다.
        //   뜻이 나오는 곳이 50군데가 넘어서 하나씩 고치지 않고, 화면에 그 글자가 나타나면 바꿔 그린다.
        //   - 저장된 뜻은 '(역)' 그대로다. 괄호는 글자 크기 0 으로 숨겨서 복사해도 '(역)' 이 간다.
        //   - 직접 쓰는 칸(contenteditable)·입력칸은 안 건드린다 — 거기서는 글자로 고쳐야 한다.
        // ============================================================
        //   [냐냐 요청] (남)=중남미에서만 · (스)=스페인에서만 쓰는 뜻도 같은 동그라미로 (2026-10-06). 양쪽 다 쓰는 뜻엔 아무것도 안 붙인다.
        //   [냐냐 요청] (구)=구어(말할 때 쓰는 편한 말) · (속)=속어(거친 말·욕·성적인 말)도 같은 동그라미로 (2026-10-07)
        const MEAN_MARK_RE = /\((역|재|남|스|구|속)\)/;
        const MEAN_MARK_TITLE = { 역: '역구조동사로 쓰는 뜻', 재: '재귀동사로 쓰는 뜻', 남: '중남미에서만 쓰는 뜻', 스: '스페인에서만 쓰는 뜻',
                                  구: '구어 — 말할 때 쓰는 편한 말', 속: '속어 — 거친 말·욕·성적인 말' };
        const MEAN_MARK_SKIP = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'INPUT', 'OPTION', 'SELECT', 'TITLE']);
        function meanMarkSkip(node) {
            for (let n = node.parentNode; n && n.nodeType === 1; n = n.parentNode) {
                if (MEAN_MARK_SKIP.has(n.tagName) || n.isContentEditable || (n.classList && n.classList.contains('mean-mark'))) return true;
            }
            return false;
        }
        function markMeaningText(tn) {
            const text = tn.nodeValue;
            if (!text || text.indexOf('(') < 0 || !MEAN_MARK_RE.test(text) || meanMarkSkip(tn)) return;
            const frag = document.createDocumentFragment();
            const re = /\((역|재|남|스|구|속)\)/g;
            let last = 0, m;
            while ((m = re.exec(text))) {
                if (m.index > last) frag.appendChild(document.createTextNode(text.slice(last, m.index)));
                const sp = document.createElement('span');
                sp.className = 'mean-mark';
                sp.dataset.m = m[1];
                sp.title = MEAN_MARK_TITLE[m[1]] || '';
                sp.innerHTML = `<span class="mm-p">(</span>${m[1]}<span class="mm-p">)</span>`;
                frag.appendChild(sp);
                last = m.index + m[0].length;
            }
            if (last < text.length) frag.appendChild(document.createTextNode(text.slice(last)));
            tn.parentNode.replaceChild(frag, tn);
        }
        function markMeaningMarks(root) {
            if (!root) return;
            if (root.nodeType === 3) { markMeaningText(root); return; }
            if (root.nodeType !== 1 || MEAN_MARK_SKIP.has(root.tagName) || root.isContentEditable) return;
            if ((root.textContent || '').indexOf('(') < 0) return;
            const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
            const hits = [];
            for (let n = walker.nextNode(); n; n = walker.nextNode()) if (MEAN_MARK_RE.test(n.nodeValue || '')) hits.push(n);
            hits.forEach(markMeaningText);
        }
        (function watchMeaningMarks() {
            let queue = [], scheduled = false;
            const flush = () => { scheduled = false; const q = queue; queue = []; q.forEach(n => { if (n.isConnected) markMeaningMarks(n); }); };
            const start = () => {
                markMeaningMarks(document.body);
                new MutationObserver(muts => {
                    muts.forEach(mu => {
                        if (mu.type === 'characterData') queue.push(mu.target);
                        else mu.addedNodes.forEach(n => queue.push(n));
                    });
                    //   ⚠️ requestAnimationFrame 은 창이 가려져 있으면 안 돈다 (재봤다) — 바로 뒤 틈(microtask)에 처리한다
                    if (queue.length && !scheduled) { scheduled = true; Promise.resolve().then(flush); }
                }).observe(document.body, { childList: true, subtree: true, characterData: true });
            };
            if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
        })();
        function updateGeHeader(bi, hi, ci, val) {
            const b = geBlock(bi);
            if (b && b.headerRows[hi]) b.headerRows[hi][ci] = val;
        }
        function updateGeTableCaption(bi, val) {
            const b = geBlock(bi);
            if (b) b.caption = val;
        }
        function updateGeCell(bi, ri, ci, val) {
            const b = geBlock(bi);
            if (b && b.rows[ri]) b.rows[ri][ci] = val;
        }

        // ── [냐냐 요청] 헤더 줄 추가 / 삭제 / 순서 바꾸기 ──────────
        //   새 줄은 '맨 위'에 생김 — 기존 제목 줄 위에 '인칭' 같은 묶음 제목을 얹는 게 제일 흔해서
        function addGeHeaderRow(bi) {
            const b = geBlock(bi);
            if (!b) return;
            if (b.headerRows.length >= GRAMMAR_MAX_HEADER_ROWS) {
                showToast(`헤더는 최대 ${GRAMMAR_MAX_HEADER_ROWS}줄까지예요`, "error");
                return;
            }
            b.headerRows.unshift(new Array(geColCount(bi)).fill(''));
            b.headerMerges = remapMerges(b.headerMerges || {}, { insertRow: 0 });
            renderGeTableGrid(bi);
        }

        function removeGeHeaderRow(bi, hi) {
            const b = geBlock(bi);
            if (!b) return;
            if (b.headerRows.length <= 1) { showToast("헤더는 최소 한 줄은 있어야 해요", "error"); return; }
            const doRemove = () => {
                b.headerRows.splice(hi, 1);
                b.headerMerges = remapMerges(b.headerMerges || {}, { removeRow: hi });
                renderGeTableGrid(bi);
            };
            // 내용이 있을 때만 물어봄 (빈 줄은 그냥 지움)
            const kept = (b.headerRows[hi] || []).map(h => (h || '').toString().trim()).filter(Boolean);
            if (!kept.length) { doRemove(); return; }
            showConfirm(
                "이 헤더 줄을 지울까요?",
                `지워지는 제목: ${geLostPreview(kept)}`,
                doRemove,
                { okLabel: '지울래요', cancelLabel: '아니요' }
            );
        }

        function moveGeHeaderRow(bi, hi, dir) {
            const b = geBlock(bi);
            if (!b) return;
            const nh = hi + dir;
            if (nh < 0 || nh >= b.headerRows.length) return;
            // 세로 병합을 가로지르는 이동은 표가 무너지므로 막는다 (열 이동과 같은 규칙)
            if (mergeBlocksSwap(b.headerMerges || {}, hi, nh, 'row')) {
                showToast("세로로 합쳐진 헤더가 있어서 줄을 못 옮겨요. 먼저 병합을 분리해 주세요", "error");
                return;
            }
            [b.headerRows[hi], b.headerRows[nh]] = [b.headerRows[nh], b.headerRows[hi]];
            b.headerMerges = remapMerges(b.headerMerges || {}, { swapRows: [hi, nh] });
            renderGeTableGrid(bi);
        }

        // [냐냐 PATCH] 열 강조(글씨체) 토글 — 편집 중
        function toggleGeHighlight(bi, ci) {
            const b = geBlock(bi);
            if (!b) return;
            if (!b.highlightCols) b.highlightCols = [];
            const idx = b.highlightCols.indexOf(ci);
            if (idx >= 0) b.highlightCols.splice(idx, 1);
            else b.highlightCols.push(ci);
            renderGeTableGrid(bi);
        }

        // [냐냐 PATCH] 열 위치 이동 (좌우 스왑)
        function moveGeCol(bi, ci, dir) {
            const s = grammarEditorState;
            const b = geBlock(bi);
            if (!s || !b) return;
            const nc = ci + dir;
            if (nc < 0 || nc >= geColCount(bi)) return;
            // [냐냐 요청] 가로 병합 한가운데를 가로지르는 이동은 막는다 (예전엔 병합이 조용히 풀렸음)
            if (mergeBlocksSwap(b.headerMerges || {}, ci, nc, 'col')) {
                showToast("가로로 합쳐진 헤더가 있어서 열을 못 옮겨요. 먼저 병합을 분리해 주세요", "error");
                return;
            }
            if (mergeBlocksSwap(b.merges || {}, ci, nc, 'col')) {
                showToast("가로로 합쳐진 칸이 있어서 열을 못 옮겨요. 먼저 병합을 분리해 주세요", "error");
                return;
            }
            // 헤더 줄마다 스왑
            b.headerRows.forEach(hr => { [hr[ci], hr[nc]] = [hr[nc], hr[ci]]; });
            b.headerMerges = remapMerges(b.headerMerges || {}, { swapCols: [ci, nc] });
            // 각 행의 셀 스왑
            b.rows.forEach(row => {
                const x = row[ci] || '', y = row[nc] || '';
                row[ci] = y; row[nc] = x;
            });
            // 열 강조 목록 갱신
            if (b.highlightCols) {
                b.highlightCols = b.highlightCols.map(x => x === ci ? nc : (x === nc ? ci : x));
            }
            // [냐냐 요청] 병합·칸강조 좌표도 열 위치 반영
            b.merges = remapMerges(b.merges || {}, { swapCols: [ci, nc] });
            if (s.id) remapCellExtras(s, b, { swapCols: [ci, nc] });
            renderGeTableGrid(bi);
        }

        // [냐냐 PATCH] 표 편집 중 엔터 → 다음 칸(아래칸, 없으면 다음 열 맨 위)로 이동
        function handleGeCellKey(e, bi, ri, ci) {
            if (e.key !== 'Enter') return;
            e.preventDefault();
            const b = geBlock(bi);
            if (!b) return;
            const rowCount = b.rows.length;
            const colCount = geColCount(bi);
            let nr = ri + 1, nc = ci;
            if (nr >= rowCount) {
                // 아래 칸 없으면 다음 열의 맨 위로
                nr = 0;
                nc = ci + 1;
                if (nc >= colCount) return; // 마지막 열 마지막 행이면 그대로
            }
            const next = document.querySelector(`[data-ge-bi="${bi}"][data-ge-ri="${nr}"][data-ge-ci="${nc}"]`);
            if (next) { next.focus(); next.select(); }
        }

        function addGeRow(bi) {
            const b = geBlock(bi);
            if (!b) return;
            b.rows.push(new Array(geColCount(bi)).fill(''));
            renderGeTableGrid(bi);
        }

        // [냐냐 요청] 본문 행 위·아래로 옮기기 (헤더 줄 이동과 같은 규칙 — 헤더와는 안 섞임)
        function moveGeRow(bi, ri, dir) {
            const s = grammarEditorState;
            const b = geBlock(bi);
            if (!s || !b) return;
            const nr = ri + dir;
            if (nr < 0 || nr >= b.rows.length) return;
            // 세로 병합 한가운데를 가로지르는 이동은 표가 무너지므로 막는다
            if (mergeBlocksSwap(b.merges || {}, ri, nr, 'row')) {
                showToast("세로로 합쳐진 칸이 있어서 행을 못 옮겨요. 먼저 병합을 분리해 주세요", "error");
                return;
            }
            [b.rows[ri], b.rows[nr]] = [b.rows[nr], b.rows[ri]];
            b.merges = remapMerges(b.merges || {}, { swapRows: [ri, nr] });
            if (s.id) remapCellExtras(s, b, { swapRows: [ri, nr] });
            renderGeTableGrid(bi);
        }

        // [냐냐 요청] 지워질 내용 미리보기 — 너무 길면 뒤는 '외 N개'로 줄임
        function geLostPreview(values) {
            const v = values.slice(0, 5).join(', ');
            return v + (values.length > 5 ? ` 외 ${values.length - 5}개` : '');
        }

        function removeGeRow(bi, ri) {
            const s = grammarEditorState;
            const b = geBlock(bi);
            if (!s || !b) return;
            if (b.rows.length <= 1) { showToast("최소 한 줄은 있어야 해요", "error"); return; }
            const doRemove = () => {
                b.rows.splice(ri, 1);
                // [냐냐 요청] 병합·칸강조 좌표도 같이 당겨줌 (안 하면 엉뚱한 칸이 합쳐져 보임)
                b.merges = remapMerges(b.merges || {}, { removeRow: ri });
                if (s.id) remapCellExtras(s, b, { removeRow: ri });
                renderGeTableGrid(bi);
            };
            // [냐냐 요청] 내용이 있을 때만 물어봄 (빈 행은 그냥 지움)
            const kept = (b.rows[ri] || []).map(c => (c || '').toString().trim()).filter(Boolean);
            if (!kept.length) { doRemove(); return; }
            showConfirm(
                "이 행을 지울까요?",
                `지워지는 내용: ${geLostPreview(kept)}`,
                doRemove,
                { okLabel: '지울래요', cancelLabel: '아니요' }
            );
        }

        function addGeColumn(bi) {
            const b = geBlock(bi);
            if (!b) return;
            b.headerRows.forEach(hr => hr.push(''));
            b.rows.forEach(r => r.push(''));
            renderGeTableGrid(bi);
        }

        function removeGeColumn(bi) {
            const s = grammarEditorState;
            const b = geBlock(bi);
            if (!s || !b) return;
            if (geColCount(bi) <= 1) { showToast("최소 한 열은 있어야 해요", "error"); return; }
            const lastIdx = geColCount(bi) - 1;
            const doRemove = () => {
                b.headerRows.forEach(hr => hr.pop());
                b.rows.forEach(r => r.pop());
                // [냐냐 요청] 헤더 병합도 삭제된 열 반영
                b.headerMerges = remapMerges(b.headerMerges || {}, { removeCol: lastIdx });
                // 강조 목록에서 삭제된 열 제거
                if (b.highlightCols) b.highlightCols = b.highlightCols.filter(ci => ci !== lastIdx);
                // [냐냐 요청] 병합·칸강조도 삭제된 열 반영
                b.merges = remapMerges(b.merges || {}, { removeCol: lastIdx });
                if (s.id) remapCellExtras(s, b, { removeCol: lastIdx });
                renderGeTableGrid(bi);
            };
            // [냐냐 요청] 마지막 열의 헤더 제목·본문 내용이 있으면 물어봄 (빈 열은 그냥 지움)
            const kept = [
                ...b.headerRows.map(hr => hr[lastIdx]),
                ...b.rows.map(r => r[lastIdx])
            ].map(v => (v || '').toString().trim()).filter(Boolean);
            if (!kept.length) { doRemove(); return; }
            showConfirm(
                "맨 오른쪽 열을 지울까요?",
                `지워지는 내용: ${geLostPreview(kept)}`,
                doRemove,
                { okLabel: '지울래요', cancelLabel: '아니요' }
            );
        }

        // ============================================================
        // [냐냐 요청] 문법·개념 노트 — 서식 편집기 엔진
        //   저장 데이터가 글자가 아니라 HTML이 되므로, 반드시 허용 목록으로 걸러서 쓴다.
        //   허용 태그 외에는 전부 글자로 취급 → 웹에서 복붙해도 이상한 게 안 딸려옴
        // ============================================================
        const RT_ALLOWED_TAGS = ['UL', 'LI', 'B', 'STRONG', 'I', 'EM', 'U', 'MARK', 'SPAN', 'H4', 'BR', 'DIV', 'P'];

        function rtIsReddish(color) {
            if (!color) return false;
            const c = color.toString().toLowerCase().replace(/\s/g, '');
            if (c.includes('dc2626') || c.includes('ef4444') || c === 'red' || c.includes('e11d48')) return true;
            const m = c.match(/rgba?\((\d+),(\d+),(\d+)/);
            if (m) {
                const r = +m[1], g = +m[2], b = +m[3];
                return r > 120 && r > g * 1.6 && r > b * 1.6;
            }
            return false;
        }

        // [냐냐 요청] 파란 글씨 — 보라(#8b5cf6·#4c1d95)까지 파랑으로 잡히면 안 되므로
        //   'G 가 R 보다 크다' 는 조건을 같이 본다 (보라는 R 이 G 보다 크다)
        function rtIsBluish(color) {
            if (!color) return false;
            const c = color.toString().toLowerCase().replace(/\s/g, '');
            if (c.includes('2563eb') || c.includes('3b82f6') || c.includes('1d4ed8') || c === 'blue') return true;
            const m = c.match(/rgba?\((\d+),(\d+),(\d+)/);
            if (m) {
                const r = +m[1], g = +m[2], b = +m[3];
                return b > 120 && b > r * 1.6 && b > g * 1.25 && g >= r;
            }
            return false;
        }

        function rtHasBg(color) {
            if (!color) return false;
            const c = color.toString().toLowerCase().replace(/\s/g, '');
            if (!c || c === 'transparent' || c === 'initial' || c === 'inherit') return false;
            const m = c.match(/rgba?\(([^)]+)\)/);
            if (m) {
                const p = m[1].split(',').map(Number);
                if (p.length >= 4 && p[3] === 0) return false;              // 완전 투명
                // ⚠️ [버그] 편집창 배경(slate-50)까지 형광펜으로 인식하던 문제
                //    회색·흰색 계열(R≈G≈B)은 강조가 아니라 배경이므로 제외한다
                const mx = Math.max(p[0], p[1], p[2]), mn = Math.min(p[0], p[1], p[2]);
                if (mx - mn < 25) return false;
            }
            if (/^#?(fff|ffffff|f8fafc|f1f5f9|f9fafb)$/.test(c.replace('#', ''))) return false;
            return true;
        }

        // HTML 정화 — 허용 태그만 남기고, 색/배경 인라인 스타일은 mark/rt-red 로 정규화
        function sanitizeRichHtml(html) {
            if (!html) return '';
            const doc = document.implementation.createHTMLDocument('rt');
            const root = doc.body;
            // ⚠️ [버그] 복붙한 HTML은 태그 사이에 줄바꿈이 잔뜩 들어있는데,
            //    편집창이 pre-wrap이면 그게 전부 빈 줄로 보였음 → 태그 사이 줄바꿈만 제거
            root.innerHTML = String(html).replace(/>[ \t]*[\r\n]+[ \t]*</g, '><');

            const walk = (node) => {
                Array.from(node.childNodes).forEach(child => {
                    if (child.nodeType === 3) return;                 // 텍스트는 통과
                    if (child.nodeType !== 1) { child.remove(); return; } // 주석 등 제거
                    const tag = child.tagName;

                    // 스크립트/스타일은 내용까지 통째로 제거
                    if (tag === 'SCRIPT' || tag === 'STYLE') { child.remove(); return; }

                    walk(child); // 자식 먼저 정리

                    // execCommand가 만든 <font> → 의미 태그로 변환
                    if (tag === 'FONT') {
                        const col = child.getAttribute('color');
                        if (rtIsReddish(col) || rtIsBluish(col)) {
                            const rep = doc.createElement('span');
                            rep.className = rtIsReddish(col) ? 'rt-red' : 'rt-blue';
                            while (child.firstChild) rep.appendChild(child.firstChild);
                            child.replaceWith(rep);
                        } else {
                            const frag = doc.createDocumentFragment();
                            while (child.firstChild) frag.appendChild(child.firstChild);
                            child.replaceWith(frag);
                        }
                        return;
                    }

                    if (!RT_ALLOWED_TAGS.includes(tag)) {
                        // 허용 안 된 태그는 껍데기만 벗기고 내용은 살림
                        const frag = doc.createDocumentFragment();
                        while (child.firstChild) frag.appendChild(child.firstChild);
                        child.replaceWith(frag);
                        return;
                    }

                    // 스타일 → mark / rt-red / rt-blue 로 정규화
                    const style = child.getAttribute('style') || '';
                    const bgM = style.match(/background(?:-color)?\s*:\s*([^;]+)/i);
                    const fgM = style.match(/(?:^|;)\s*color\s*:\s*([^;]+)/i);
                    // ⚠️ 이미 저장된 rt-red 는 스타일이 없으므로 class 도 같이 봐야 함
                    //    (안 보면 저장→다시 열기 때 빨간 글씨가 풀려버림)
                    const hadRed = child.classList && child.classList.contains('rt-red');
                    const hadBlue = child.classList && child.classList.contains('rt-blue');
                    // [냐냐 요청] 글머리 없는 문단의 들여쓰기 단계(rt-in1~3)도 보존
                    const inLv = (child.className && child.className.toString().match(/\brt-in([1-3])\b/) || [])[1];
                    const wantMark = !!(bgM && rtHasBg(bgM[1]));
                    // 색을 바꿔 칠했으면(빨강→파랑) 새 인라인 색이 옛 class 를 이긴다
                    const fgRed = !!(fgM && rtIsReddish(fgM[1]));
                    const fgBlue = !!(fgM && rtIsBluish(fgM[1]));
                    const wantRed = fgRed || (hadRed && !fgBlue);
                    const wantBlue = fgBlue || (hadBlue && !fgRed);
                    const wantBold = /font-weight\s*:\s*(bold|[7-9]00)/i.test(style);
                    //   [냐냐 지적] 붙여넣으면 ej. 예문의 기울임이 풀렸다 (2026-09-28). 굵게처럼 글씨체 설정으로
                    //   온 기울임(font-style: italic — 다른 곳에서 복사하면 대개 이 꼴)도 <i> 로 살린다.
                    const wantItalic = /font-style\s*:\s*(italic|oblique)/i.test(style);

                    // 속성 전부 제거 (class는 아래에서 다시 지정)
                    Array.from(child.attributes).forEach(a => child.removeAttribute(a.name));
                    if (inLv && ['DIV', 'P', 'H4'].includes(child.tagName)) child.className = 'rt-in' + inLv;

                    let target = child;
                    if (wantMark && tag !== 'MARK') {
                        const mk = doc.createElement('mark');
                        while (target.firstChild) mk.appendChild(target.firstChild);
                        target.appendChild(mk);
                        target = mk;
                    }
                    if (wantRed || wantBlue) {
                        const cls = wantRed ? 'rt-red' : 'rt-blue';
                        if (child.tagName === 'SPAN') child.className = cls;
                        else {
                            const sp = doc.createElement('span');
                            sp.className = cls;
                            while (target.firstChild) sp.appendChild(target.firstChild);
                            target.appendChild(sp);
                        }
                    }
                    if (wantBold && !['B', 'STRONG', 'H4'].includes(child.tagName)) {
                        const bb = doc.createElement('b');
                        while (target.firstChild) bb.appendChild(target.firstChild);
                        target.appendChild(bb);
                    }
                    if (wantItalic && !['I', 'EM'].includes(child.tagName)) {
                        const ii = doc.createElement('i');
                        while (target.firstChild) ii.appendChild(target.firstChild);
                        target.appendChild(ii);
                    }
                    // 의미 없는 빈 span 은 껍데기 제거
                    if (child.tagName === 'SPAN' && !child.className) {
                        const frag = doc.createDocumentFragment();
                        while (child.firstChild) frag.appendChild(child.firstChild);
                        child.replaceWith(frag);
                    }
                });
            };
            walk(root);
            rtUnwrapListWrappers(root);
            return root.innerHTML;
        }

        // [냐냐 요청] 옛 편집기(execCommand)가 남긴 껍데기를 펴준다.
        //   <div><ul>…</ul></div> 처럼 목록이 문단 안에 들어가 있으면 div 의 padding 과
        //   ul 의 padding 이 겹쳐 계단 폭이 어긋나고, 그 줄에서 Tab 을 누르면 수준이 안 바뀐다.
        //   <li><div>글</div></li> 도 Tab 이 <blockquote> 를 만들게 하므로 같이 편다.
        //   이미 저장해둔 노트도 열었다 저장하면 자동으로 정리된다.
        function rtUnwrapListWrappers(root) {
            // ⓪ <h4><ul><li>글</li></ul></h4> → <ul><li><h4>글</h4></li></ul>
            //    (옛 편집기에서 소제목 줄에 글머리를 켜면 이 모양이 나왔다.
            //     겉모습은 그대로 두고 구조만 바로잡는다 — 소제목이 li 안으로 들어간다)
            Array.prototype.forEach.call(root.querySelectorAll('h4 > ul'), ul => {
                const h4 = ul.parentElement;
                if (!h4 || h4.tagName !== 'H4') return;
                Array.prototype.forEach.call(ul.querySelectorAll(':scope > li'), li => {
                    if (li.querySelector(':scope > h4')) return;      // 이미 소제목이면 그대로
                    const h = li.ownerDocument.createElement('h4');
                    Array.prototype.slice.call(li.childNodes).forEach(c => {
                        if (c.nodeType === 1 && c.tagName === 'UL') return;   // 하위 목록은 밖에 둔다
                        h.appendChild(c);
                    });
                    li.insertBefore(h, li.firstChild);
                });
                h4.replaceWith(ul);
            });
            // ① 목록만 감싸고 있는 div/p 껍데기 벗기기
            let guard = 0;
            while (guard++ < 20) {
                const wrap = Array.prototype.find.call(root.querySelectorAll('div, p'), n => {
                    const kids = Array.prototype.filter.call(n.childNodes,
                        c => c.nodeType === 1 || (c.nodeType === 3 && c.nodeValue.trim()));
                    return kids.length > 0 && kids.every(c => c.nodeType === 1 && c.tagName === 'UL');
                });
                if (!wrap) break;
                const frag = wrap.ownerDocument.createDocumentFragment();
                while (wrap.firstChild) frag.appendChild(wrap.firstChild);
                wrap.replaceWith(frag);
            }
            // ② li 안의 div/p 껍데기 벗기기 (소제목 h4 는 그대로 둔다 — 목록 속 소제목은 정상 구조)
            Array.prototype.forEach.call(root.querySelectorAll('li > div, li > p'), n => {
                const frag = n.ownerDocument.createDocumentFragment();
                while (n.firstChild) frag.appendChild(n.firstChild);
                // 줄이 두 개로 붙어버리지 않게, 뒤에 형제가 더 있으면 줄바꿈을 넣어준다
                if (n.nextSibling && !(n.nextSibling.nodeType === 1 && n.nextSibling.tagName === 'UL')) {
                    frag.appendChild(n.ownerDocument.createElement('br'));
                }
                n.replaceWith(frag);
            });
        }

        // 예전에 저장된 '그냥 글자'를 서식 HTML로 변환 (· 로 시작하는 줄은 목록으로)
        function rtPlainToHtml(text) {
            const lines = String(text == null ? '' : text).split(/\r?\n/);
            let out = '', inList = false;
            const esc = (t) => escapeHtml(t).replace(/ {2}/g, ' &nbsp;');
            lines.forEach(line => {
                const m = line.match(/^(\s*)[·•*\-]\s+(.*)$/);
                if (m) {
                    const depth = Math.min(2, Math.floor((m[1] || '').length / 2)); // 공백 2칸 = 한 단계
                    if (!inList) { out += '<ul>'.repeat(depth + 1); inList = depth + 1; }
                    else if (depth + 1 > inList) { out += '<ul>'.repeat(depth + 1 - inList); inList = depth + 1; }
                    else if (depth + 1 < inList) { out += '</ul>'.repeat(inList - (depth + 1)); inList = depth + 1; }
                    out += `<li>${esc(m[2])}</li>`;
                } else {
                    if (inList) { out += '</ul>'.repeat(inList); inList = 0; }
                    out += line.trim() ? `<div>${esc(line)}</div>` : '<div><br></div>';
                }
            });
            if (inList) out += '</ul>'.repeat(inList);
            return out;
        }

        // 저장값이 HTML인지 판별 (아니면 예전 글자 → 변환)
        function rtLooksLikeHtml(v) {
            return /<(ul|li|div|p|b|strong|mark|span|h4|br|i|em|u)\b[^>]*>/i.test(String(v || ''));
        }

        // 조회 화면 출력용 — 예전 글자면 변환하고, 항상 정화해서 내보냄
        function renderRichText(v) {
            if (!v) return '';
            const html = rtLooksLikeHtml(v) ? v : rtPlainToHtml(v);
            return sanitizeRichHtml(html);
        }

        // 검색·미리보기용 — 태그를 걷어낸 순수 글자
        function richTextToPlain(v) {
            if (!v) return '';
            const d = document.implementation.createHTMLDocument('rt');
            // 블록이 붙어버리면 검색이 안 되므로(ser본질…) 블록 경계에 공백을 넣어줌
            const spaced = (rtLooksLikeHtml(v) ? sanitizeRichHtml(v) : escapeHtml(v))
                .replace(/<\/(li|div|p|h4|ul)>/gi, ' ')
                .replace(/<br\s*\/?>/gi, ' ');
            d.body.innerHTML = spaced;
            return (d.body.textContent || '').replace(/\s+/g, ' ').trim();
        }

        // ── 툴바 명령 ───────────────────────────────────────────────
        let rtActiveEditorId = null;

        function rtFocusEditor(id) {
            const el = document.getElementById(id);
            if (!el) return null;
            rtActiveEditorId = id;
            if (document.activeElement !== el) el.focus();
            return el;
        }

        function rtExec(id, cmd, val) {
            const el = rtFocusEditor(id);
            if (!el) return;
            try { document.execCommand('styleWithCSS', false, false); } catch (e) {}
            try { document.execCommand(cmd, false, val === undefined ? null : val); } catch (e) {}
            rtSyncState(id);
        }

        // 선택 위치의 조상 중에 조건에 맞는 요소 찾기 (토글 판정용)
        function rtFindAncestor(id, test) {
            const el = document.getElementById(id);
            const sel = window.getSelection();
            if (!el || !sel || !sel.rangeCount) return null;
            let node = sel.anchorNode;
            while (node && node !== el) {
                if (node.nodeType === 1 && test(node)) return node;
                node = node.parentNode;
            }
            return null;
        }

        // 껍데기만 벗기고 내용은 남김 (서식 해제용)
        function rtUnwrapNode(node) {
            if (!node || !node.parentNode) return;
            const p = node.parentNode;
            while (node.firstChild) p.insertBefore(node.firstChild, node);
            p.removeChild(node);
            p.normalize && p.normalize();
        }

        const rtIsMarkNode = (n) =>
            n.tagName === 'MARK' || rtHasBg(n.style && n.style.backgroundColor);
        const rtIsRedNode = (n) =>
            (n.classList && n.classList.contains('rt-red'))
            || rtIsReddish(n.style && n.style.color)
            || (n.tagName === 'FONT' && rtIsReddish(n.getAttribute('color')));
        const rtIsBlueNode = (n) =>
            (n.classList && n.classList.contains('rt-blue'))
            || rtIsBluish(n.style && n.style.color)
            || (n.tagName === 'FONT' && rtIsBluish(n.getAttribute('color')));

        // [냐냐 요청] 서식 해제 — 형광펜과 빨간펜이 <span> 하나에 같이 얹혀 있을 수 있다.
        //   형광펜을 칠한 자리에 빨간펜을 칠하면 크롬이 둘을 한 span 으로 합쳐 버린다:
        //     <span style="background-color: rgb(254,240,138); color: rgb(220,38,38);">
        //   예전엔 해제할 때 이 span 을 통째로 벗겨서, 빨간펜만 지웠는데 형광펜까지 같이 날아갔다.
        //   그래서 지울 속성만 지우고, 남은 서식이 하나도 없을 때만 껍데기를 벗긴다.
        function rtRemoveStyle(node, kind) {
            if (!node) return;
            if (kind === 'mark') {
                if (node.tagName === 'MARK') {
                    // <mark> 는 배경 전용 태그라 껍데기를 벗긴다.
                    //   다만 글자색을 같이 지고 있으면 그 색은 살려서 span 으로 바꿔 끼운다
                    const color = node.style && node.style.color;
                    const isRed = node.classList && node.classList.contains('rt-red');
                    const isBlue = node.classList && node.classList.contains('rt-blue');
                    if (color || isRed || isBlue) {
                        const sp = document.createElement('span');
                        if (color) sp.style.color = color;
                        if (isRed) sp.className = 'rt-red';
                        else if (isBlue) sp.className = 'rt-blue';
                        while (node.firstChild) sp.appendChild(node.firstChild);
                        node.parentNode.replaceChild(sp, node);
                        return;
                    }
                    rtUnwrapNode(node);
                    return;
                }
                node.style.backgroundColor = '';
                node.style.background = '';
            } else {
                // 글자색은 빨강·파랑이 같은 자리를 쓰므로 한꺼번에 지운다
                node.style.color = '';
                if (node.classList) { node.classList.remove('rt-red'); node.classList.remove('rt-blue'); }
                if (node.tagName === 'FONT') node.removeAttribute('color');
            }
            const styleLeft = (node.getAttribute('style') || '').trim();
            const classLeft = (node.getAttribute('class') || '').trim();
            if (!styleLeft) node.removeAttribute('style');
            if (!classLeft) node.removeAttribute('class');
            // 아무 서식도 안 남은 빈 껍데기면 벗긴다 (span/font 만 — b·i·mark 는 그 자체가 서식)
            if ((node.tagName === 'SPAN' || node.tagName === 'FONT') && !styleLeft && !classLeft) {
                rtUnwrapNode(node);
            }
        }

        // 형광펜 — 이미 칠해져 있으면 해제 (브라우저별 명령 이름이 달라서 둘 다 시도)
        function rtHighlight(id) {
            const el = rtFocusEditor(id);
            if (!el) return;
            const hit = rtFindAncestor(id, rtIsMarkNode);
            if (hit) { rtRemoveStyle(hit, 'mark'); rtSyncState(id); return; }
            try { document.execCommand('styleWithCSS', false, true); } catch (e) {}
            let ok = false;
            try { ok = document.execCommand('hiliteColor', false, '#fef08a'); } catch (e) {}
            if (!ok) { try { document.execCommand('backColor', false, '#fef08a'); } catch (e) {} }
            rtSyncState(id);
        }

        // 색만 지우고 껍데기는 그대로 둔다 — 색을 바꿔 칠할 때 쓴다.
        //   ⚠️ rtRemoveStyle 은 빈 span 을 벗기면서 normalize 로 글자를 합치는데,
        //      그러면 골라둔 범위가 풀려버려서 새로 칠할 색이 아무 데도 안 묻는다.
        //      빈 껍데기는 어차피 저장할 때 sanitizeRichHtml 이 걷어낸다.
        function rtClearColorOnly(node) {
            if (!node) return;
            node.style.color = '';
            if (node.classList) { node.classList.remove('rt-red'); node.classList.remove('rt-blue'); }
            if (node.tagName === 'FONT') node.removeAttribute('color');
            if (!(node.getAttribute('style') || '').trim()) node.removeAttribute('style');
            if (!(node.getAttribute('class') || '').trim()) node.removeAttribute('class');
        }

        // 색펜 — 같은 색이면 해제, 다른 색이면 그 색을 걷어내고 새로 칠한다
        //   (색을 겹쳐 칠하면 span 이 계속 겹쳐 쌓이니까 먼저 벗긴다)
        const RT_PEN_COLORS = { red: '#dc2626', blue: '#2563eb' };
        function rtColorPen(id, kind) {
            const el = rtFocusEditor(id);
            if (!el) return;
            const same = kind === 'red' ? rtIsRedNode : rtIsBlueNode;
            const other = kind === 'red' ? rtIsBlueNode : rtIsRedNode;
            const hit = rtFindAncestor(id, same);
            if (hit) { rtRemoveStyle(hit, 'color'); rtSyncState(id); return; }
            const prev = rtFindAncestor(id, other);
            if (prev) rtClearColorOnly(prev);
            try { document.execCommand('styleWithCSS', false, true); } catch (e) {}
            try { document.execCommand('foreColor', false, RT_PEN_COLORS[kind]); } catch (e) {}
            rtSyncState(id);
        }
        // 빨간 글씨 — 이미 빨갛면 해제
        function rtRed(id) { rtColorPen(id, 'red'); }
        // [냐냐 요청] 파란 글씨 — 이미 파랗면 해제
        function rtBlue(id) { rtColorPen(id, 'blue'); }

        // ── [냐냐 요청] Ctrl+클릭으로 여러 줄 골라서 한번에 서식 주기 ──────
        //   contenteditable 은 떨어진 줄을 동시에 선택하는 걸 브라우저가 지원하지 않는다
        //   (Firefox 만 됨). 그래서 고른 줄을 직접 기억해 두고, 서식 버튼을 누르면
        //   그 줄들에 차례로 적용한다. 표시용 클래스는 저장할 때 떼어낸다.
        const RT_MARK_CLASS = 'rt-picked';

        function rtMarkedLines(id) {
            const el = document.getElementById(id);
            return el ? Array.prototype.slice.call(el.querySelectorAll('.' + RT_MARK_CLASS)) : [];
        }
        function rtClearMarks(id) {
            rtMarkedLines(id).forEach(n => {
                n.classList.remove(RT_MARK_CLASS);
                if (!n.className) n.removeAttribute('class');
            });
        }
        // 저장 전에 표시를 떼어낸 HTML (노트에 보라 배경이 굳어버리면 안 되니까)
        function rtStripMarks(html) {
            return String(html || '')
                .replace(new RegExp('\\s*class="' + RT_MARK_CLASS + '"', 'g'), '')
                .replace(new RegExp('(class="[^"]*?)\\s*' + RT_MARK_CLASS + '\\s*', 'g'), '$1');
        }

        // 편집기 클릭 — Ctrl(맥은 ⌘)+클릭이면 그 줄을 찍고/뺀다. 그냥 클릭이면 표시를 지운다
        function rtEditorClick(e, id) {
            if (e.ctrlKey || e.metaKey) {
                rtActiveEditorId = id;
                let n = e.target;
                const el = document.getElementById(id);
                while (n && n !== el && !(n.nodeType === 1 && ['LI', 'H4', 'DIV', 'P'].includes(n.tagName))) n = n.parentNode;
                if (n && n !== el) {
                    n.classList.toggle(RT_MARK_CLASS);
                    if (!n.className) n.removeAttribute('class');
                    e.preventDefault();
                }
                return;
            }
            rtClearMarks(id);
        }

        // 찍어둔 줄이 있으면 그 줄마다 커서를 옮겨가며 fn 을 돌린다.
        //   돌린 뒤 DOM 이 바뀔 수 있어서 살아있는 줄만 처리한다
        function rtRunOnMarked(id, fn) {
            const lines = rtMarkedLines(id);
            if (!lines.length) return false;
            rtClearMarks(id);
            lines.forEach(node => {
                if (!node.isConnected) return;
                const r = document.createRange();
                r.selectNodeContents(node); r.collapse(false);
                const s = window.getSelection(); s.removeAllRanges(); s.addRange(r);
                fn();
            });
            return true;
        }

        // 소제목 — 이미 소제목이면 일반 문단으로 되돌림 (토글)
        //   ⚠️ execCommand('formatBlock') 을 쓰면 글머리 목록 안에서 <li> 가 아니라 <ul> 전체를
        //      <h4> 로 감싸버리고, 그 뒤엔 다시 눌러도 안 벗겨졌다 (h4 안에 div 만 하나 더 생김).
        //      들여쓴 소제목을 풀 때 rt-in* 이 사라지는 문제도 있었다. 그래서 직접 바꾼다.

        // 커서가 놓인 '한 줄'에 해당하는 요소 (목록 줄이면 li)
        function rtLineBlock(id) {
            const el = document.getElementById(id);
            const sel = window.getSelection();
            if (!el || !sel || !sel.rangeCount) return null;
            let n = sel.anchorNode;
            if (n && n.nodeType === 3) n = n.parentNode;
            while (n && n !== el) {
                if (n.nodeType === 1 && ['LI', 'H4', 'DIV', 'P'].includes(n.tagName)) return n;
                n = n.parentNode;
            }
            return null;
        }

        // [냐냐 요청] 아무것도 안 쓴 빈 편집기에는 줄(블록)이 아직 없다.
        //   그럴 때 rtLineBlock 이 null 이라 소제목 버튼이 아무 반응도 없었다.
        //   → 빈 문단을 하나 만들어 커서를 넣어준 뒤 서식을 적용한다.
        //   (글머리·들여쓰기는 rtEnsureBlock / execCommand 가 알아서 만들어 줘서 원래 잘 됐다)
        // 커서를 그 줄 맨 뒤에 놓기 (여러 곳에서 쓴다)
        function rtCaretEnd(node) {
            if (!node) return;
            const r = document.createRange();
            r.selectNodeContents(node); r.collapse(false);
            const s = window.getSelection(); s.removeAllRanges(); s.addRange(r);
        }

        function rtEnsureLineBlock(id) {
            let block = rtLineBlock(id);
            if (block) return block;
            const el = document.getElementById(id);
            if (!el) return null;
            try { document.execCommand('formatBlock', false, 'div'); } catch (e) {}
            block = rtLineBlock(id);
            if (block) return block;
            // 브라우저가 formatBlock 을 안 먹으면 직접 만든다
            if (!el.textContent.trim()) el.innerHTML = '';   // 브라우저가 남긴 빈 <br> 치우기
            const div = document.createElement('div');
            div.appendChild(document.createElement('br'));
            el.appendChild(div);
            const r = document.createRange();
            r.setStart(div, 0); r.collapse(true);
            const s = window.getSelection(); s.removeAllRanges(); s.addRange(r);
            return div;
        }

        function rtHeading(id) {
            const el = rtFocusEditor(id);
            if (!el) return;
            // Ctrl+클릭으로 찍어둔 줄이 있으면 그 줄 전부에
            if (rtRunOnMarked(id, () => rtHeadingOne(id))) { rtSyncState(id); return; }
            rtHeadingOne(id);
            rtSyncState(id);
        }

        function rtHeadingOne(id) {
            const block = rtEnsureLineBlock(id);
            if (!block) return;

            const moveKids = (from, to) => { while (from.firstChild) to.appendChild(from.firstChild); };
            const caretEnd = (node) => {
                const r = document.createRange();
                r.selectNodeContents(node); r.collapse(false);
                const s = window.getSelection(); s.removeAllRanges(); s.addRange(r);
            };
            // 빈 줄이면 <br> 하나만 남기고 그 '앞'에 커서를 둔다.
            //   맨 뒤에 두면 타이핑한 글자가 <br> 뒤로 들어가서 첫 줄이 비어 보인다
            const caretInto = (node) => {
                if (node.textContent.trim()) { caretEnd(node); return; }
                node.innerHTML = '<br>';
                const r = document.createRange();
                r.setStart(node, 0); r.collapse(true);
                const s = window.getSelection(); s.removeAllRanges(); s.addRange(r);
            };

            if (block.tagName === 'H4') {
                const li = (block.parentNode && block.parentNode.tagName === 'LI') ? block.parentNode : null;
                if (li) {                       // 목록 줄이면 li 안으로 그냥 풀어준다
                    moveKids(block, li);
                    block.remove();
                    caretInto(li);
                } else {
                    const div = document.createElement('div');
                    if (block.className) div.className = block.className;   // 들여쓰기(rt-in*) 유지
                    moveKids(block, div);
                    block.parentNode.replaceChild(div, block);
                    caretInto(div);
                }
            } else if (block.tagName === 'LI') {
                // 목록 줄은 li 를 그대로 두고 안쪽만 소제목으로 (li 를 h4 로 바꾸면 목록이 깨진다)
                const h = document.createElement('h4');
                moveKids(block, h);
                block.appendChild(h);
                caretInto(h);
            } else {
                const h = document.createElement('h4');
                if (block.className) h.className = block.className;         // 들여쓰기 유지
                moveKids(block, h);
                block.parentNode.replaceChild(h, block);
                caretInto(h);
            }
        }

        // [냐냐 요청] 소제목 줄에서 엔터 → 다음 줄은 '보통 글' 로 시작한다.
        //   브라우저 기본 동작의 문제:
        //     · 줄 중간에서 엔터 → 소제목을 그대로 복제한다 (<h4>현재</h4><h4>시제</h4>)
        //     · 글머리 줄 안의 소제목에서 엔터 → 새 줄을 <li><div>…</div></li> 로 만든다.
        //       그 <div> 때문에 Tab 을 누르면 <blockquote> 가 생겨서 수준 변경이 깨졌다.
        //   true 를 돌려주면 기본 동작을 막고 우리가 만든 줄을 쓴다.
        function rtEnter(id) {
            const sel = window.getSelection();
            if (!sel || !sel.rangeCount || !sel.isCollapsed) return false;  // 범위 선택은 기본 동작에
            const line = rtLineBlock(id);
            if (!line || line.tagName !== 'H4') return false;               // 소제목 줄에서만 손댄다

            const h4 = line;
            const li = h4.closest('li');            // 글머리 줄 안의 소제목이면 새 줄도 li 로
            const anchor = li || h4;
            const r = sel.getRangeAt(0);

            // 커서 앞이 비어 있으면 = 줄 맨 앞 → 위에 빈 줄만 끼우고 커서는 소제목에 그대로 둔다
            const head = document.createRange();
            head.selectNodeContents(h4);
            head.setEnd(r.startContainer, r.startOffset);
            if (!head.toString().trim()) {
                const blank = document.createElement(li ? 'li' : 'div');
                blank.innerHTML = '<br>';
                anchor.parentNode.insertBefore(blank, anchor);
                return true;
            }

            // 커서 뒤 내용을 잘라내 새 줄로 옮긴다 (소제목 서식은 떼고)
            const tail = document.createRange();
            tail.selectNodeContents(h4);
            tail.setStart(r.startContainer, r.startOffset);
            const frag = tail.extractContents();

            const newLine = document.createElement(li ? 'li' : 'div');
            if (!li && h4.className) newLine.className = h4.className;      // 들여쓰기 단계는 이어받는다
            newLine.appendChild(frag);
            if (!newLine.textContent.trim()) newLine.innerHTML = '<br>';
            if (!h4.textContent.trim() && !h4.querySelector('br')) h4.appendChild(document.createElement('br'));

            anchor.parentNode.insertBefore(newLine, anchor.nextSibling);
            const r2 = document.createRange();
            r2.setStart(newLine, 0); r2.collapse(true);
            sel.removeAllRanges(); sel.addRange(r2);
            return true;
        }

        // ── 들여쓰기 / 글머리 기호 ────────────────────────────────
        const RT_MAX_LEVEL = 3;

        // 커서가 놓인 블록(문단) 찾기. 없으면 만들어줌
        function rtBlockOf(id) {
            const el = document.getElementById(id);
            const sel = window.getSelection();
            if (!el || !sel || !sel.rangeCount) return null;
            let n = sel.anchorNode;
            if (n && n.nodeType === 3) n = n.parentNode;
            while (n && n !== el) {
                if (n.nodeType === 1 && ['DIV', 'P', 'H4'].includes(n.tagName)) return n;
                n = n.parentNode;
            }
            return null;
        }
        function rtEnsureBlock(id) {
            let b = rtBlockOf(id);
            if (!b) { try { document.execCommand('formatBlock', false, 'div'); } catch (e) {} b = rtBlockOf(id); }
            return b;
        }
        function rtGetLevel(b) {
            for (let i = RT_MAX_LEVEL; i >= 1; i--) if (b.classList.contains('rt-in' + i)) return i;
            return 0;
        }
        function rtSetLevel(b, lv) {
            for (let i = 1; i <= RT_MAX_LEVEL; i++) b.classList.remove('rt-in' + i);
            if (lv > 0) b.classList.add('rt-in' + Math.min(RT_MAX_LEVEL, lv));
        }
        // 목록 중첩 깊이 (li 안일 때 1부터)
        function rtListDepth(id) {
            const el = document.getElementById(id);
            const sel = window.getSelection();
            if (!el || !sel || !sel.rangeCount) return 0;
            let n = sel.anchorNode, d = 0;
            while (n && n !== el) { if (n.nodeType === 1 && n.tagName === 'UL') d++; n = n.parentNode; }
            return d;
        }
        const rtInList = (id) => !!rtFindAncestor(id, n => n.tagName === 'LI');

        // 수준 내리기 — 목록 안이면 목록 단계, 아니면 문단 들여쓰기 (둘 다 같은 폭)
        function rtIndent(id) {
            const el = rtFocusEditor(id);
            if (!el) return;
            if (rtRunOnMarked(id, () => rtIndentOne(id))) { rtSyncState(id); return; }
            rtIndentOne(id);
            rtSyncState(id);
        }
        function rtIndentOne(id) {
            if (rtInList(id)) {
                if (rtListDepth(id) < RT_MAX_LEVEL) {
                    try { document.execCommand('indent'); } catch (e) {}
                }
            } else {
                const b = rtEnsureBlock(id);
                if (b) rtSetLevel(b, rtGetLevel(b) + 1);
            }
        }

        // 수준 올리기
        function rtOutdent(id) {
            const el = rtFocusEditor(id);
            if (!el) return;
            if (rtRunOnMarked(id, () => rtOutdentOne(id))) { rtSyncState(id); return; }
            rtOutdentOne(id);
            rtSyncState(id);
        }
        function rtOutdentOne(id) {
            if (rtInList(id)) {
                try { document.execCommand('outdent'); } catch (e) {}
            } else {
                const b = rtBlockOf(id);
                if (b) rtSetLevel(b, Math.max(0, rtGetLevel(b) - 1));
            }
        }

        // ── 글머리 기호 빼기 ──────────────────────────────────────
        //   예전엔 execCommand('outdent') 를 목록에서 빠져나올 때까지 반복했는데,
        //   커서 위치에 따라 결과가 제각각이었다:
        //     · 1수준에 커서를 두면 li 없는 빈 <ul> 이 남고
        //     · 두 줄을 선택하면 아래 목록이 윗줄 <div> 안으로 들어가서 한 단계 더 들어가 보였다
        //       (2수준 글씨가 41px 이어야 하는데 49px — div 의 padding 과 ul 의 padding 이 겹침)
        //   그래서 목록을 '줄 + 단계' 로 펼친 뒤 다시 쌓는다. 커서가 어디 있든 결과가 같다.

        // 목록을 훑어서 [{node: li, depth}] 로 펼친다. <ul><ul> 도 <li><ul> 도 같이 받는다
        function rtListLines(ul, depth, out) {
            Array.prototype.forEach.call(ul.children, n => {
                if (n.tagName === 'LI') {
                    out.push({ node: n, depth: depth });
                    Array.prototype.forEach.call(n.children, c => {
                        if (c.tagName === 'UL') rtListLines(c, depth + 1, out);
                    });
                } else if (n.tagName === 'UL') {
                    rtListLines(n, depth + 1, out);
                }
            });
        }

        // 선택에 걸친 '가장 바깥 <ul>' 들.
        //   커서만 있으면 그 목록 하나, 여러 줄을 범위로 잡았으면 걸친 목록 전부.
        //   ⚠️ 편집기 전체를 선택하면 커서(anchorNode)가 목록 밖이라 예전엔 목록을 못 찾고
        //      '글머리 넣기' 로 잘못 빠졌다 — 그때 첫 줄이 깨졌다. 그래서 범위도 같이 본다.
        let rtForcedTargets = null;   // Ctrl+클릭으로 찍어둔 li 들 (여러 줄 한번에 뺄 때)

        function rtSelectedLists(id) {
            const el = document.getElementById(id);
            const sel = window.getSelection();
            if (!el) return [];
            // 찍어둔 줄이 있으면 그 줄들이 속한 목록 전부 (여러 목록에 걸쳐 있어도 된다)
            if (rtForcedTargets && rtForcedTargets.size) {
                const outers = [];
                rtForcedTargets.forEach(li => {
                    let n = li, outer = null;
                    while (n && n !== el) { if (n.nodeType === 1 && n.tagName === 'UL') outer = n; n = n.parentNode; }
                    if (outer && outers.indexOf(outer) < 0) outers.push(outer);
                });
                if (outers.length) return outers;
            }
            if (!sel || !sel.rangeCount) return [];
            let n = sel.anchorNode, outer = null;
            while (n && n !== el) { if (n.nodeType === 1 && n.tagName === 'UL') outer = n; n = n.parentNode; }
            if (outer) return [outer];
            const range = sel.getRangeAt(0);
            if (range.collapsed) return [];
            return Array.prototype.filter.call(el.children, c => {
                if (c.tagName !== 'UL') return false;
                try { return range.intersectsNode(c); } catch (e) { return false; }
            });
        }

        function rtUnbullet(id) {
            const el = document.getElementById(id);
            if (!el) return;
            const lists = rtSelectedLists(id);
            if (!lists.length) return;
            // 목록을 갈아끼우면 선택 범위가 무효가 되니, 대상은 손대기 전에 전부 정해둔다
            const plan = lists.map(outer => {
                const lines = [];
                rtListLines(outer, 1, lines);
                return { outer, lines, targets: rtPickUnbulletTargets(lines) };
            });
            let lastDiv = null;
            plan.forEach(p => { lastDiv = rtUnbulletOne(p) || lastDiv; });
            if (lastDiv) {
                const sel = window.getSelection();
                const r = document.createRange();
                r.selectNodeContents(lastDiv);
                r.collapse(false);
                sel.removeAllRanges();
                sel.addRange(r);
            }
        }

        // 어떤 줄의 기호를 뺄지 — 커서만 있으면 그 줄, 범위로 잡았으면 걸친 줄 전부
        function rtPickUnbulletTargets(lines) {
            if (rtForcedTargets && rtForcedTargets.size) {
                const t = new Set();
                lines.forEach(ln => { if (rtForcedTargets.has(ln.node)) t.add(ln.node); });
                if (t.size) return t;
            }
            const sel = window.getSelection();
            const range = (sel && sel.rangeCount) ? sel.getRangeAt(0) : null;
            const targets = new Set();
            if (range && !range.collapsed) {
                lines.forEach(ln => { try { if (range.intersectsNode(ln.node)) targets.add(ln.node); } catch (e) {} });
            } else if (sel && sel.anchorNode) {
                // 커서를 담은 가장 안쪽 li
                let best = null;
                lines.forEach(ln => { if (ln.node.contains(sel.anchorNode) && (!best || best.contains(ln.node))) best = ln.node; });
                if (best) targets.add(best);
            }
            // 찍어둔 줄로 고르는 중이면 '아무것도 안 걸린 목록' 은 그대로 둔다 (엉뚱한 줄이 빠지면 안 됨)
            if (!targets.size && lines.length && !rtForcedTargets) targets.add(lines[0].node);
            return targets;
        }

        function rtUnbulletOne(plan) {
            const outer = plan.outer, lines = plan.lines, targets = plan.targets;
            if (!lines.length) return null;

            // 하위 목록은 이미 별도 줄로 뽑았으니 옮길 때 빼고 옮긴다
            const moveKids = (from, to) => {
                Array.prototype.slice.call(from.childNodes).forEach(c => {
                    if (c.nodeType === 1 && c.tagName === 'UL') return;
                    to.appendChild(c);
                });
                if (!to.childNodes.length) to.appendChild(document.createElement('br'));
            };

            const frag = document.createDocumentFragment();
            let stack = [], firstDiv = null;
            lines.forEach(ln => {
                if (targets.has(ln.node)) {
                    stack = [];                       // 목록을 끊고 문단으로 내보낸다
                    const div = document.createElement('div');
                    // 기호만 빼고 '있던 자리'는 유지 — 목록 N단계의 글씨 시작점 = rt-in{N}
                    if (ln.depth > 0) div.className = 'rt-in' + Math.min(RT_MAX_LEVEL, ln.depth);
                    moveKids(ln.node, div);
                    frag.appendChild(div);
                    if (!firstDiv) firstDiv = div;
                } else {
                    while (stack.length > ln.depth) stack.pop();
                    while (stack.length < ln.depth) {
                        const ul = document.createElement('ul');
                        (stack.length ? stack[stack.length - 1] : frag).appendChild(ul);
                        stack.push(ul);
                    }
                    const li = document.createElement('li');
                    moveKids(ln.node, li);
                    stack[stack.length - 1].appendChild(li);
                }
            });
            outer.parentNode.replaceChild(frag, outer);
            return firstDiv;   // 커서는 rtUnbullet 이 마지막 문단에 다시 놓아준다
        }

        // 글머리 기호 넣기/빼기
        //   ⚠️ execCommand('insertUnorderedList')는 중첩 목록에서 한 단계만 벗겨져서
        //      3단계에 있으면 세 번 눌러야 지워졌음 → 몇 단계든 한 번에 제거하도록 직접 처리
        function rtToggleList(id) {
            const el = rtFocusEditor(id);
            if (!el) return;

            // [냐냐 요청] Ctrl+클릭으로 찍어둔 줄이 있으면 그 줄들에만 적용한다.
            //   빼는 쪽은 목록을 통째로 다시 쌓으므로 한 줄씩 돌리면 나머지 줄의 참조가 끊긴다.
            //   그래서 찍어둔 li 를 대상 목록으로 한번에 넘긴다 (rtForcedTargets).
            const marked = rtMarkedLines(id);
            if (marked.length) {
                rtClearMarks(id);
                const lis = marked.map(n => (n.tagName === 'LI') ? n : n.closest('li')).filter(Boolean);
                if (lis.length) {
                    rtForcedTargets = new Set(lis);
                    try { rtUnbullet(id); } finally { rtForcedTargets = null; }
                } else {
                    // 전부 문단이면 줄마다 글머리를 켠다
                    marked.forEach(node => {
                        if (!node.isConnected) return;
                        const r = document.createRange();
                        r.selectNodeContents(node); r.collapse(false);
                        const s = window.getSelection(); s.removeAllRanges(); s.addRange(r);
                        rtAddBullet(id);
                    });
                }
                rtSyncState(id);
                return;
            }

            // 편집기 전체를 선택한 경우도 '목록 안' 으로 쳐야 한다 (rtInList 는 커서만 본다)
            if (rtSelectedLists(id).length) rtUnbullet(id);
            else rtAddBullet(id);
            rtSyncState(id);
        }

        // [냐냐 요청] execCommand('insertUnorderedList') 는 있던 줄을 그대로 두고 그 '안에' <ul> 을
        //   넣어버린다 — <div><ul>…</ul></div>, 소제목 줄이면 <h4><ul>…</ul></h4>.
        //   그러면 div/h4 의 padding 과 ul 의 padding 이 겹쳐 계단 폭이 어긋나고(위 5116줄 참고)
        //   Tab 을 눌러도 수준이 제대로 안 바뀐다. 그래서 <ul><li> 를 직접 만든다.
        //     · 소제목 줄 → <li><h4>…</h4></li> (소제목은 그대로 유지)
        //     · 보통 문단 → 껍데기를 벗겨 <li> 안으로
        function rtAddBullet(id) {
            const line = rtEnsureLineBlock(id);
            if (!line) return;
            if (line.tagName === 'LI' || line.closest('li')) return;   // 이미 목록 안
            const lv = rtGetLevel(line);
            rtSetLevel(line, 0);
            if (!line.className) line.removeAttribute('class');

            // 커서 자리를 기억해 둔다 (글자 노드는 옮겨도 그대로 살아있다)
            const sel = window.getSelection();
            const r0 = (sel && sel.rangeCount) ? sel.getRangeAt(0) : null;
            const cont = r0 ? r0.endContainer : null, off = r0 ? r0.endOffset : 0;

            const ul = document.createElement('ul');
            const li = document.createElement('li');
            ul.appendChild(li);
            line.parentNode.insertBefore(ul, line);
            if (line.tagName === 'H4') {
                li.appendChild(line);                                  // 소제목은 li 안에 그대로
            } else {
                while (line.firstChild) li.appendChild(line.firstChild);
                line.remove();
            }
            if (!li.childNodes.length) li.appendChild(document.createElement('br'));

            let restored = false;
            if (cont && cont.isConnected) {
                try {
                    const r = document.createRange();
                    r.setStart(cont, off); r.collapse(true);
                    sel.removeAllRanges(); sel.addRange(r);
                    restored = true;
                } catch (e) {}
            }
            if (!restored) rtCaretEnd(li);

            // 문단 들여쓰기(rt-in*) 단계가 있었으면 목록 단계로 옮겨준다.
            // 목록 1단계는 <ul> 을 만든 것으로 이미 셌으므로 나머지만 내린다
            for (let i = 0; i < Math.max(0, lv - 1); i++) { try { document.execCommand('indent'); } catch (e) {} }
        }
        // [냐냐 요청] ej. / Q. / A. 같은 표시를 커서 위치에 넣기 (서식 없이 그냥 글자로)
        //   [냐냐 요청] ej. 는 표시와 그 뒤 예문을 기울임꼴로 (2026-09-28).
        //     누르면 'ej. ' 를 기울여 넣고 기울임을 켠 채로 둔다 → 이어 치는 예문도 기울어진다.
        //     줄을 바꾸면(엔터) 기울임을 끈다 — 다음 줄은 보통 글이다 (rtKeydown).
        let rtEjItalicOn = null;   // 기울임을 켜둔 편집칸 id
        function rtInsertLabel(id, txt) {
            const el = rtFocusEditor(id);
            if (!el) return;
            try { document.execCommand('styleWithCSS', false, false); } catch (e) {}
            if (String(txt).toLowerCase() === 'ej.') {
                //   ⚠️ '기울여 치기' 를 명령(execCommand italic)으로 켜두면 엔터 뒤 새 줄까지 따라갔다 (재봤다).
                //      그래서 <i> 를 직접 끼우고 커서를 그 **안쪽 끝** 에 둔다 — 이어 치는 글이 태그 안으로 들어간다.
                try {
                    const sel = window.getSelection();
                    if (sel && sel.rangeCount && el.contains(sel.anchorNode)) {
                        const r = sel.getRangeAt(0);
                        r.deleteContents();
                        const it = document.createElement('i');
                        const tx = document.createTextNode(txt + ' ');
                        it.appendChild(tx);
                        r.insertNode(it);
                        const c = document.createRange();
                        c.setStart(tx, tx.length); c.collapse(true);
                        sel.removeAllRanges(); sel.addRange(c);
                    } else {
                        document.execCommand('insertHTML', false, `<i>${escapeHtml(txt)}&nbsp;</i>`);
                    }
                } catch (e) {}
                rtEjItalicOn = id;
            } else {
                try { document.execCommand('insertHTML', false, `${escapeHtml(txt)}&nbsp;`); } catch (e) {}
            }
            rtSyncState(id);
        }

        // [냐냐 요청] 자판으로 치기 번거로운 기호를 커서 자리에 바로 넣기.
        //   뒤에 공백은 붙이지 않는다 — 바로 이어서 치는 게 대부분이라 (·주의, [사물])
        const RT_SYMBOLS = [
            { ch: '·', title: '가운데 점' },
            { ch: '/', title: '빗금' },
            { ch: '[', title: '대괄호 열기' },
            { ch: ']', title: '대괄호 닫기' },
            { ch: '→', title: '화살표' },  // [냐냐 요청] 2026-09-28
            { ch: ':', title: '쌍점' },    // [냐냐 요청] 2026-10-05 — '· + 사람: ~' 처럼 메모에 자주 쓴다
            { ch: '~', title: '물결' }     // [냐냐 요청] 2026-10-06 — 스페인 자판은 AltGr+4 인데 한국 자판엔 AltGr 가 없고,
                                           //   Shift+` 는 es-keys 가 ª 로 바꾼다. 칠 길이 없다.
        ];

        function rtInsertSymbol(id, ch) {
            const el = rtFocusEditor(id);
            if (!el) return;
            try { document.execCommand('styleWithCSS', false, false); } catch (e) {}
            try { document.execCommand('insertHTML', false, escapeHtml(ch)); } catch (e) {}
            rtSyncState(id);
        }

        // 서식 싹 지우기 (선택 영역)
        function rtClearFormat(id) {
            const el = rtFocusEditor(id);
            if (!el) return;
            try { document.execCommand('removeFormat', false, null); } catch (e) {}
            rtSyncState(id);
        }

        // 편집 중 내용을 state에 반영
        function rtSyncState(id) {
            const el = document.getElementById(id);
            if (!el || !grammarEditorState) return;
            const key = el.dataset.stateKey;
            if (!key) return;
            // Ctrl+클릭 표시는 편집 중에만 쓰는 거라 저장할 내용에선 떼어낸다
            const html = rtStripMarks(el.innerHTML);
            // [냐냐 요청] 블록 구조 — "blocks.2.html" 같은 경로도 받는다
            const m = key.match(/^blocks\.(\d+)\.html$/);
            if (m) {
                const b = grammarEditorState.blocks && grammarEditorState.blocks[+m[1]];
                if (b) b.html = html;
                return;
            }
            grammarEditorState[key] = html;
        }

        // 목록 안에서 Tab = 수준 내리기 / Shift+Tab = 올리기
        function rtKeydown(e, id) {
            if (e.key === 'Tab') {
                e.preventDefault();
                if (e.shiftKey) rtOutdent(id); else rtIndent(id);
                return;
            }
            //   [냐냐 요청] ej. 로 켠 기울임은 줄을 바꾸면 끝낸다 (2026-09-28).
            //   ⚠️ 새 줄이 생긴 뒤에 기울임을 끄거나 <i> 를 벗기는 식은 안 됐다 (재봤다) — 브라우저가
            //      '기울여 치기' 를 기억해 두었다가 첫 글자에 다시 입힌다. 그래서 순서를 뒤집는다:
            //      커서를 <i> **밖으로 먼저 빼고** 줄을 바꾼다. 새 줄은 처음부터 기울임 밖이다.
            //   ⚠️ 한글 조합 중(isComposing) 엔터는 글자 확정이라 건드리지 않는다
            if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && rtEjItalicOn === id) {
                rtEjItalicOn = null;
                if (rtEnterOutOfItalic(id)) { e.preventDefault(); rtSyncState(id); return; }
            }
            // [냐냐 요청] 소제목 줄에서 엔터 → 다음 줄은 보통 글로.
            //   한글 조합 중(isComposing)에는 손대지 않는다 — 그 엔터는 글자를 확정하는 엔터다
            if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
                if (rtEnter(id)) { e.preventDefault(); rtSyncState(id); }
            }
        }
        //   커서가 <i>/<em> 끝에 있으면 그 뒤로 빼고 줄을 바꾼다. 해냈으면 true.
        function rtEnterOutOfItalic(id) {
            try {
                const ed = document.getElementById(id);
                const sel = window.getSelection();
                if (!ed || !sel || !sel.rangeCount || !sel.isCollapsed) return false;
                let n = sel.anchorNode, italicEl = null;
                while (n && n !== ed) { if (n.nodeType === 1 && (n.tagName === 'I' || n.tagName === 'EM')) italicEl = n; n = n.parentNode; }
                if (!italicEl || !ed.contains(italicEl)) return false;
                //   예문 한가운데서 엔터를 치면(커서 뒤에 기울임 글자가 남음) 브라우저에 맡긴다
                const tail = document.createRange();
                tail.setStart(sel.anchorNode, sel.anchorOffset);
                tail.setEndAfter(italicEl);
                if (tail.toString().replace(/ /g, ' ').trim()) return false;
                //   ⚠️ 줄 바꾸기 명령(insertParagraph)은 앞 글자의 기울임을 새 줄로 옮겨 붙였다 (재봤다).
                //      그래서 빈 줄을 직접 끼운다. 그 줄 = 편집칸 바로 아래 칸(첫 줄은 맨 글자라 <i> 자체).
                //      목록(LI) 안이면 브라우저에 맡긴다 — 목록 칸은 모양이 달라서.
                let line = italicEl;
                while (line.parentNode && line.parentNode !== ed) line = line.parentNode;
                if (line.nodeType === 1 && line.tagName === 'UL') return false;
                const nl = document.createElement('div');
                nl.appendChild(document.createElement('br'));
                line.parentNode.insertBefore(nl, line.nextSibling);
                const r = document.createRange();
                r.setStart(nl, 0); r.collapse(true);
                sel.removeAllRanges(); sel.addRange(r);
                return true;
            } catch (err) { return false; }
        }

        // 붙여넣기는 항상 정화해서 삽입 (웹에서 복사한 서식이 통째로 딸려오는 것 방지)
        function rtPaste(e, id) {
            e.preventDefault();
            const cb = e.clipboardData || window.clipboardData;
            if (!cb) return;
            const html = cb.getData('text/html');
            const text = cb.getData('text/plain');
            const safe = html ? sanitizeRichHtml(html) : escapeHtml(text || '').replace(/\r?\n/g, '<br>');
            try { document.execCommand('insertHTML', false, safe); } catch (err) {}
            rtSyncState(id);
        }

        // ============================================================
        // [냐냐 요청] 문법표 셀 병합 엔진 (가로 + 세로)
        //   저장 형태: t.merges = { "행-열": {cs, rs} }  ← 병합의 '대표 칸'만 기록
        //   rows/headers 구조는 그대로라 기존 데이터·복습 기능이 안 깨짐
        // ============================================================

        // 대표 칸이 덮고 있는(= 화면에 안 그려지는) 칸들의 집합
        function buildMergeHidden(merges) {
            const hidden = new Set();
            Object.keys(merges || {}).forEach(k => {
                const m = merges[k] || {};
                const [r, c] = k.split('-').map(Number);
                const cs = Math.max(1, m.cs || 1), rs = Math.max(1, m.rs || 1);
                for (let dr = 0; dr < rs; dr++) {
                    for (let dc = 0; dc < cs; dc++) {
                        if (dr === 0 && dc === 0) continue;
                        hidden.add(`${r + dr}-${c + dc}`);
                    }
                }
            });
            return hidden;
        }

        // (r,c)를 덮고 있는 대표 칸 찾기 (자기 자신이 대표면 자기 자신)
        function findMergeAnchor(merges, r, c) {
            const self = merges[`${r}-${c}`];
            if (self) return { r, c, cs: self.cs || 1, rs: self.rs || 1 };
            for (const k of Object.keys(merges || {})) {
                const m = merges[k];
                const [ar, ac] = k.split('-').map(Number);
                const cs = Math.max(1, m.cs || 1), rs = Math.max(1, m.rs || 1);
                if (r >= ar && r < ar + rs && c >= ac && c < ac + cs) return { r: ar, c: ac, cs, rs };
            }
            return { r, c, cs: 1, rs: 1 };
        }

        // 직사각형이 기존 병합을 자르지 않도록, 걸치는 병합들을 흡수해 사각형을 넓힘
        function expandMergeRect(merges, rect) {
            let { r1, c1, r2, c2 } = rect;
            for (let guard = 0; guard < 30; guard++) {
                let grew = false;
                Object.keys(merges || {}).forEach(k => {
                    const m = merges[k];
                    const [ar, ac] = k.split('-').map(Number);
                    const br = ar + Math.max(1, m.rs || 1) - 1;
                    const bc = ac + Math.max(1, m.cs || 1) - 1;
                    const overlap = !(br < r1 || ar > r2 || bc < c1 || ac > c2);
                    if (!overlap) return;
                    if (ar < r1) { r1 = ar; grew = true; }
                    if (br > r2) { r2 = br; grew = true; }
                    if (ac < c1) { c1 = ac; grew = true; }
                    if (bc > c2) { c2 = bc; grew = true; }
                });
                if (!grew) break;
            }
            return { r1, c1, r2, c2 };
        }

        // 행/열이 추가·삭제될 때 병합 좌표를 따라 옮김 (안 하면 엉뚱한 칸이 합쳐져 보임)
        function remapMerges(merges, opts) {
            const out = {};
            Object.keys(merges || {}).forEach(k => {
                const m = merges[k];
                let [r, c] = k.split('-').map(Number);
                let rs = Math.max(1, m.rs || 1), cs = Math.max(1, m.cs || 1);
                if (opts.removeRow !== undefined) {
                    const x = opts.removeRow;
                    if (x >= r && x < r + rs) rs--;          // 병합 안쪽 행이 사라짐 → 높이 축소
                    else if (x < r) r--;                      // 위쪽 행이 사라짐 → 위로 이동
                    if (rs < 1) return;
                }
                if (opts.removeCol !== undefined) {
                    const x = opts.removeCol;
                    if (x >= c && x < c + cs) cs--;
                    else if (x < c) c--;
                    if (cs < 1) return;
                }
                if (opts.insertRow !== undefined) {
                    const x = opts.insertRow;
                    if (x <= r) r++;                          // 위에 줄이 끼어듦 → 통째로 아래로 밀림
                    else if (x < r + rs) rs++;                // 병합 한가운데 끼어듦 → 높이가 늘어남
                }
                if (opts.swapCols) {
                    const [a, b] = opts.swapCols;
                    // 가로 병합은 좌표를 안 건드림 — 병합을 '가로지르는' 이동은 호출 쪽(moveGeCol)에서 미리 막는다
                    if (cs === 1) { if (c === a) c = b; else if (c === b) c = a; }
                }
                if (opts.swapRows) {
                    const [a, b] = opts.swapRows;
                    // 세로 병합도 마찬가지 — 가로지르는 줄 이동은 호출 쪽에서 미리 막는다
                    if (rs === 1) { if (r === a) r = b; else if (r === b) r = a; }
                }
                if (rs === 1 && cs === 1) return;             // 병합이 풀린 건 기록할 필요 없음
                out[`${r}-${c}`] = { cs, rs };
            });
            return out;
        }

        // 칸 강조도 같은 규칙으로 따라 옮김 (기존에 안 되어 있어서 행 삭제 시 강조가 어긋났음)
        //   [냐냐 요청] 칸 강조와 칸 안 형광펜은 같은 좌표를 쓰므로 줄·열이 움직이면 같이 옮긴다.
        //   한 곳으로 모아서 한쪽만 옮기고 다른 쪽을 잊는 일이 없게 한다.
        function remapCellExtras(s, b, opts) {
            if (!s || !s.id || !b) return;
            setNoteCellHighlights(s.id, b.id, remapCellHighlights(noteCellHighlights(s.id, b.id), opts));
            setNoteCellMarks(s.id, b.id, remapCellHighlights(noteCellMarks(s.id, b.id), opts));
        }

        function remapCellHighlights(hl, opts) {
            const out = {};
            Object.keys(hl || {}).forEach(k => {
                let [r, c] = k.split('-').map(Number);
                if (opts.removeRow !== undefined) {
                    if (r === opts.removeRow) return;
                    if (r > opts.removeRow) r--;
                }
                if (opts.removeCol !== undefined) {
                    if (c === opts.removeCol) return;
                    if (c > opts.removeCol) c--;
                }
                if (opts.swapCols) {
                    const [a, b] = opts.swapCols;
                    if (c === a) c = b; else if (c === b) c = a;
                }
                if (opts.swapRows) {
                    const [a, b] = opts.swapRows;
                    if (r === a) r = b; else if (r === b) r = a;
                }
                out[`${r}-${c}`] = hl[k];   // 값을 그대로 옮긴다 (칸 강조는 true, 형광펜은 글자 목록)
            });
            return out;
        }

        // ============================================================
        // [냐냐 요청] 헤더 여러 줄 (최대 3줄) + 헤더 전용 병합
        //   저장 형태: t.headerRows   = [['인칭','인칭','뜻'], ['단수','복수','']]
        //             t.headerMerges = { "헤더줄-열": {cs, rs} }
        //   헤더 좌표와 본문 좌표가 안 섞이도록 병합 맵을 따로 둔다 (본문은 t.merges 그대로)
        //   옛 데이터(headers 한 줄짜리)는 읽을 때 자동으로 한 줄 headerRows 로 승격됨
        // ============================================================
        const GRAMMAR_MAX_HEADER_ROWS = 3;

        function getHeaderRows(t) {
            const src = (t && Array.isArray(t.headerRows) && t.headerRows.length)
                ? t.headerRows
                : [(t && t.headers) || []];
            const n = Math.max(0, ...src.map(r => (r || []).length));
            return src.map(r => {
                const a = (r || []).slice(0, n).map(x => (x == null ? '' : x));
                while (a.length < n) a.push('');
                return a;
            });
        }

        // 열 하나의 제목을 위에서부터 이어 붙임 → '인칭 - 단수' (AI 채점에 보낼 문맥용)
        function grammarColumnLabel(t, ci) {
            const hRows = getHeaderRows(t);
            const hM = (t && t.headerMerges) || {};
            const parts = [];
            hRows.forEach((_, hi) => {
                const a = findMergeAnchor(hM, hi, ci);        // 병합에 덮인 칸이면 대표 칸 글자를 가져옴
                const v = ((hRows[a.r] && hRows[a.r][a.c]) || '').toString().trim();
                if (v && !parts.includes(v)) parts.push(v);
            });
            return parts.join(' - ');
        }

        // 두 열(또는 두 줄)을 맞바꾸는 게 병합 한가운데를 가로지르는지 검사
        //   가로지르면 표가 소리 없이 무너지므로 이동 자체를 막는다
        function mergeBlocksSwap(merges, a, b, axis) {
            return Object.keys(merges || {}).some(k => {
                const m = merges[k] || {};
                const [ar, ac] = k.split('-').map(Number);
                const size = Math.max(1, (axis === 'col' ? m.cs : m.rs) || 1);
                if (size === 1) return false;
                const p1 = (axis === 'col' ? ac : ar), p2 = p1 + size - 1;
                const inA = a >= p1 && a <= p2, inB = b >= p1 && b <= p2;
                return inA !== inB;                           // 한쪽만 병합 안에 있으면 가로지름
            });
        }

        // ============================================================
        // [냐냐 요청] 노트 = 블록 목록 — 글 블록과 표 블록을 원하는 만큼, 원하는 순서로
        //   저장 형태: t.blocks = [
        //     { id, type:'text',  html, style:'plain'|'tip' },
        //     { id, type:'table', headerRows, rows, merges, headerMerges, highlightCols }
        //   ]
        //   옛 구조(desc → 표 하나 → note)는 읽을 때 블록으로 자동 승격되므로 기존 노트가 그대로 열린다.
        //   저장할 때 옛 필드도 같이 채워둔다 — 캐시에 예전 버전 앱이 남아 있어도 빈 노트로 안 보이게.
        // ============================================================
        const LEGACY_TABLE_BLOCK_ID = 'legacy-table';

        function newBlockId() {
            return 'b' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
        }

        function emptyTextBlock(style) {
            return { id: newBlockId(), type: 'text', html: '', style: style === 'tip' ? 'tip' : 'plain' };
        }
        function emptyTableBlock() {
            return {
                id: newBlockId(), type: 'table',
                caption: '',
                headerRows: [['뜻', '스페인어']], rows: [['', ''], ['', '']],
                merges: {}, headerMerges: {}, highlightCols: [0]
            };
        }

        // 표 블록의 헤더 줄·행 폭을 맞춰서 돌려줌 (옛 headers 한 줄짜리도 여기서 승격됨)
        function normalizeTableBlock(b) {
            const hr = getHeaderRows(b);
            const width = Math.max(1, (hr[0] || []).length, ...((b.rows || []).map(r => (r || []).length)));
            return {
                id: b.id || newBlockId(),
                type: 'table',
                // [냐냐 요청] 표 제목 — 노트에 표가 여럿이면 어느 게 뭘 다루는 표인지 이것 말고는 알 길이 없다.
                //   열 제목줄(headerRows)은 '인칭·단수·복수' 같은 축 이름이라 주제를 말해주지 않는다.
                caption: String((b && b.caption) || ''),
                headerRows: hr.map(r => { const a = r.slice(); while (a.length < width) a.push(''); return a; }),
                rows: (b.rows || []).map(r => (r || []).slice()),
                merges: b.merges || {},
                headerMerges: b.headerMerges || {},
                highlightCols: b.highlightCols || [0]
            };
        }

        function tableBlockHasContent(b) {
            return (b.headerRows || []).some(hr => (hr || []).some(h => (h || '').toString().trim()))
                || (b.rows || []).some(r => (r || []).some(c => (c || '').toString().trim()));
        }

        function getNoteBlocks(t) {
            if (t && Array.isArray(t.blocks) && t.blocks.length) {
                return t.blocks.map(b => (b && b.type === 'table')
                    ? normalizeTableBlock(b)
                    : { id: (b && b.id) || newBlockId(), type: 'text', html: (b && b.html) || '', style: (b && b.style === 'tip') ? 'tip' : 'plain' });
            }
            // 옛 구조 → 블록으로 승격 (표 블록 id 를 고정값으로 둬야 예전 칸 강조가 그대로 붙는다)
            const out = [];
            if (t && t.desc) out.push({ id: 'legacy-desc', type: 'text', html: t.desc, style: 'plain' });
            const legacyTable = normalizeTableBlock({
                id: LEGACY_TABLE_BLOCK_ID,
                headerRows: (t && t.headerRows) || null, headers: (t && t.headers) || [],
                rows: (t && t.rows) || [], merges: (t && t.merges) || {},
                headerMerges: (t && t.headerMerges) || {}, highlightCols: (t && t.highlightCols) || [0]
            });
            if (tableBlockHasContent(legacyTable)) out.push(legacyTable);
            if (t && t.note) out.push({ id: 'legacy-note', type: 'text', html: t.note, style: 'tip' });
            return out;
        }

        // ── 칸 강조: 노트id → { "블록id:행-열": true } ─────────────
        //   예전 데이터는 "행-열" 만 있어서, 접두사가 없으면 첫(승격된) 표 블록 것으로 본다
        function migrateCellHighlightKeys(tableId) {
            const all = grammarCellHighlights[tableId];
            if (!all) return;
            let changed = false;
            const out = {};
            Object.keys(all).forEach(k => {
                if (k.indexOf(':') < 0) { out[`${LEGACY_TABLE_BLOCK_ID}:${k}`] = true; changed = true; }
                else out[k] = true;
            });
            if (changed) grammarCellHighlights[tableId] = out;
        }

        function noteCellHighlights(tableId, blockId) {
            const all = grammarCellHighlights[tableId] || {};
            const out = {};
            Object.keys(all).forEach(k => {
                const i = k.indexOf(':');
                if (i < 0) { if (blockId === LEGACY_TABLE_BLOCK_ID) out[k] = true; }
                else if (k.slice(0, i) === blockId) out[k.slice(i + 1)] = true;
            });
            return out;
        }

        //   칸 안 형광펜 — 칸 강조와 같은 열쇠 모양을 쓰되 값이 '글자 목록' 이다
        function noteCellMarks(tableId, blockId) {
            const all = grammarCellMarks[tableId] || {};
            const out = {};
            Object.keys(all).forEach(k => {
                const i = k.indexOf(':');
                if (i >= 0 && k.slice(0, i) === blockId) out[k.slice(i + 1)] = all[k];
            });
            return out;
        }
        function setNoteCellMarks(tableId, blockId, map) {
            s3('mapItem', 'grammarCellMarks', tableId);   // [v3] 10/22 크로스체크 — 칸 형광펜이 새 저장소에 안 실렸다
            const all = grammarCellMarks[tableId] || {};
            Object.keys(all).forEach(k => { if (k.indexOf(blockId + ':') === 0) delete all[k]; });
            Object.keys(map || {}).forEach(k => {
                const list = (map[k] || []).filter(x => String(x || '').trim());
                if (list.length) all[`${blockId}:${k}`] = list;
            });
            if (Object.keys(all).length) grammarCellMarks[tableId] = all;
            else delete grammarCellMarks[tableId];
        }

        //   칸 글자에 형광펜을 입힌다. 겹치는 자리는 먼저 잡은 쪽이 이기고,
        //   긴 글자부터 찾아야 짧은 것이 긴 것을 잘라먹지 않는다 ('su' 가 'sus' 를 쪼개면 안 된다).
        //   flat = 좌우 여백 없는 꼴. 편집창에서 입력칸 뒤에 깔 때 쓴다 —
        //   여백을 주면 글자가 밀려서 앞의 입력칸 글자와 어긋난다.
        function markCellHtml(text, marks, flat) {
            const t = String(text || '');
            const list = (marks || []).filter(Boolean).slice().sort((a, b) => b.length - a.length);
            if (!t || !list.length) return escapeHtml(t);
            const hits = [];
            list.forEach(m => {
                let from = 0, i;
                while ((i = t.indexOf(m, from)) >= 0) {
                    const end = i + m.length;
                    if (!hits.some(h => i < h.end && end > h.start)) hits.push({ start: i, end });
                    from = end;
                }
            });
            if (!hits.length) return escapeHtml(t);
            hits.sort((a, b) => a.start - b.start);
            let out = '', at = 0;
            hits.forEach(h => {
                out += escapeHtml(t.slice(at, h.start));
                const cls = flat ? 'bg-[#fef08a]' : 'bg-[#fef08a] rounded-sm px-0.5 box-decoration-clone';
                out += `<span class="${cls}">${escapeHtml(t.slice(h.start, h.end))}</span>`;
                at = h.end;
            });
            return out + escapeHtml(t.slice(at));
        }

        // ── 칸 ↔ 단어 연결: 노트id → { "블록id:행-열": 단어id } ─────
        function cellWordKey(blockId, ri, ci) { return `${blockId}:${ri}-${ci}`; }

        function getCellWordId(tableId, blockId, ri, ci) {
            const all = grammarCellWords[tableId];
            return all ? (all[cellWordKey(blockId, ri, ci)] || null) : null;
        }

        // 연결된 단어 객체. 단어가 지워졌으면 연결도 같이 정리하고 null
        function getCellWord(tableId, blockId, ri, ci) {
            const id = getCellWordId(tableId, blockId, ri, ci);
            if (!id) return null;
            const w = vocabulary.find(v => v.id === id);
            if (!w) { setCellWordLink(tableId, blockId, ri, ci, null); return null; }
            return w;
        }

        function setCellWordLink(tableId, blockId, ri, ci, wordId) {
            const key = cellWordKey(blockId, ri, ci);
            if (!wordId) {
                if (grammarCellWords[tableId]) {
                    delete grammarCellWords[tableId][key];
                    if (Object.keys(grammarCellWords[tableId]).length === 0) delete grammarCellWords[tableId];
                }
                return;
            }
            if (!grammarCellWords[tableId]) grammarCellWords[tableId] = {};
            grammarCellWords[tableId][key] = wordId;
        }

        // 카드의 연결 아이콘 → 수정창을 열고 그 표의 연결창까지 한 번에 띄운다
        //   (예전엔 수정 → 표 블록 찾기 → '단어 연결' 로 세 번 눌러야 했다)
        function openGrammarWordLinkFor(tableId) {
            if (typeof openGrammarEditor !== 'function') return;
            openGrammarEditor(tableId);
            const s = grammarEditorState;
            if (!s) return;
            const tableIdx = (s.blocks || []).map((b, i) => ({ b, i })).filter(x => x.b.type === 'table');
            if (tableIdx.length === 1) openGrammarWordLink(tableIdx[0].i);
            else if (tableIdx.length > 1) showToast("표가 여러 개예요 — 이을 표에서 '단어 연결'을 눌러주세요", "info");
            else showToast("이 노트에는 표가 없어요", "info");
        }

        // [냐냐 요청] 셀 텍스트 → 단어장 후보들 (하나만 고르지 않고 다 보여주고 고르게 한다)
        //   findVocabWordByForm 은 vocabulary 순서상 먼저 걸리는 하나만 준다. 그래서 'frío' 가
        //   freír(튀기다)의 1인칭 변형으로 잡히는 일이 생긴다 — 정확히 일치하는 걸 항상 앞에 둔다.
        function findVocabCandidates(rawCell) {
            const text = String(rawCell || '').trim();
            if (!text || typeof normalizeSpanishAnswer !== 'function') return [];
            const target = normalizeSpanishAnswer(text);
            if (!target) return [];
            const out = [];
            const seen = new Set();
            const push = (w) => { if (w && !seen.has(w.id)) { seen.add(w.id); out.push(w); } };
            // 1순위: 표기가 그대로 일치 (관사 차이는 normalizeSpanishAnswer 가 이미 흡수한다)
            vocabulary.forEach(v => { if (normalizeSpanishAnswer(v.word) === target) push(v); });
            // 2순위: 변형형 역추적 (동사 활용·복수형·형용사 성수)
            if (typeof findVocabWordByForm === 'function') push(findVocabWordByForm(text));
            // 3순위: [냐냐 지적] 어미를 빗금으로 적은 칸 (2026-10-05) — 서수 표의 'segundo/a/os/as' ·
            //   'primer/o/a/os/as' 는 칸 글자가 단어(segundo·primero)와 달라서 후보가 하나도 안 떴다.
            //   첫 조각(segundo · primer)과 거기에 -o 를 붙인 꼴(primero)로 단어장을 찾는다.
            //   ⚠️ 빗금 펼치기(spanishAnswerVariants)는 primo·prima 같은 엉뚱한 꼴까지 만들어서 쓰지 않는다.
            if (!out.length && text.indexOf('/') > 0) {
                const head = normalizeSpanishAnswer(text.split('/')[0]);
                const heads = new Set([head, /[^aeiou]$/.test(head) ? head + 'o' : '']);
                vocabulary.forEach(v => { const n = normalizeSpanishAnswer(v.word); if (n && heads.has(n)) push(v); });
                //   형용사로 등록된 쪽을 먼저 (cuarto/a 칸 → 형용사 cuarto 가 명사 el cuarto 보다 앞)
                out.sort((a, b) => (b.pos === 'adjective') - (a.pos === 'adjective'));
            }
            return out;
        }

        function setNoteCellHighlights(tableId, blockId, map) {
            s3('mapItem', 'grammarCellHighlights', tableId);   // [v3] 10/22 크로스체크 — 칸 강조가 새 저장소에 안 실렸다
            migrateCellHighlightKeys(tableId);
            const all = grammarCellHighlights[tableId] || {};
            Object.keys(all).forEach(k => { if (k.indexOf(blockId + ':') === 0) delete all[k]; });
            Object.keys(map || {}).forEach(k => { all[`${blockId}:${k}`] = true; });
            if (Object.keys(all).length) grammarCellHighlights[tableId] = all;
            else delete grammarCellHighlights[tableId];
        }

        // ============================================================
        // [냐냐 요청] 단어 연결 — 표의 스페인어 칸을 단어장 단어에 미리 이어둔다
        //   여기서 이어둔 칸만 빈칸 채점에서 단어 점수를 받는다. 채점하는 순간에 글자로
        //   추측하지 않는 게 핵심 — 'frío' 가 freír(튀기다)로 잡히는 사고를 여기서 막는다.
        // ============================================================
        let wordLinkState = null; // { tableId, blockId, title, cells:[{ri,ci,text,rowLabel,colHeader}] }

        // [냐냐 요청] 한 글자짜리 스페인어 낱말 — 전치사 a, 접속사 y·o·e·u.
        //   2글자 이상만 받던 탓에 'a' 가 단어장에 있는데도 연결 목록에 아예 안 떴다.
        //   아무 한 글자나 받으면 표의 기호·약자까지 딸려오니 실제로 쓰는 낱말만 허용한다.
        const SINGLE_LETTER_ES = new Set(['a', 'y', 'o', 'e', 'u']);

        // 스페인어 칸만 고른다 — 한글이 들어간 칸(뜻 열)과 빈 칸은 뺀다
        function isSpanishCell(text) {
            const s = String(text || '').trim();
            if (!s) return false;
            if (/[ㄱ-ㅎㅏ-ㅣ가-힣]/.test(s)) return false;
            if (SINGLE_LETTER_ES.has(s.toLowerCase())) return true;
            return /[A-Za-zÁÉÍÓÚÜÑáéíóúüñ]{2,}/.test(s);
        }

        function openGrammarWordLink(bi) {
            const s = grammarEditorState;
            const b = geBlock(bi);
            if (!s || !b || b.type !== 'table') return;
            const cells = [];
            (b.rows || []).forEach((row, ri) => {
                (row || []).forEach((c, ci) => {
                    if (!isSpanishCell(c)) return;
                    // [냐냐 요청] 행 이름(row[hlCols[0]])은 뺐다. '스페인어|뜻|스페인어|뜻' 처럼 짝지어진
                    //   표에서는 한 행의 모든 칸에 같은 뜻이 붙어서 calor 옆에 '감기' 가 뜨는 식으로 어긋난다.
                    //   표 생김새가 제각각이라 제대로 짝짓기가 어려워, 틀린 뜻을 보여주느니 안 보여준다.
                    cells.push({
                        ri, ci, text: String(c).trim(),
                        colHeader: (typeof grammarColumnLabel === 'function') ? grammarColumnLabel(b, ci) : ''
                    });
                });
            });
            // [냐냐 요청] 1열을 다 하고 2열로 넘어가는 순서. 표를 세로로 읽으며 이어주기 편하게.
            cells.sort((a, z) => (a.ci - z.ci) || (a.ri - z.ri));
            wordLinkState = { tableId: s.id, blockId: b.id, bi, title: s.title || '(제목 없음)', cells };
            renderGrammarWordLink();
            document.getElementById('word-link-modal').classList.remove('hidden');
        }

        function closeGrammarWordLink() {
            document.getElementById('word-link-modal').classList.add('hidden');
            wordLinkState = null;
            renderGrammarTables();   // 조회 화면의 연결 표시 갱신
        }

        // [냐냐 요청] 연결창 안에 그 표를 같이 그린다 — 창을 옆으로 밀지 않아도 어떤 칸인지 보인다.
        //   목록과 같은 번호를 칸에도 달아서 표 ↔ 목록이 눈으로 이어지고, 칸을 누르면 그 줄로 간다.
        //   색: 초록=이어둠, 보라=후보 있음, 노랑=단어장에 없음, 회색=이을 수 없는 칸(뜻·빈칸)
        function renderWordLinkTablePreview() {
            const st = wordLinkState;
            const box = document.getElementById('word-link-table');
            if (!box) return;
            const b = st ? geBlock(st.bi) : null;
            if (!st || !b) { box.innerHTML = ''; return; }

            const numOf = {};   // "행-열" → 목록에서 몇 번째인가
            st.cells.forEach((c, i) => { numOf[`${c.ri}-${c.ci}`] = i + 1; });

            const hMerges = b.headerMerges || {};
            const hHidden = buildMergeHidden(hMerges);
            const headerRow = (b.headerRows || []).map((hr, hi) => {
                const cells = hr.map((h, ci) => {
                    if (hHidden.has(`${hi}-${ci}`)) return '';
                    const mg = hMerges[`${hi}-${ci}`];
                    const cs = mg ? Math.max(1, mg.cs || 1) : 1, rs = mg ? Math.max(1, mg.rs || 1) : 1;
                    const span = `${cs > 1 ? ` colspan="${cs}"` : ''}${rs > 1 ? ` rowspan="${rs}"` : ''}`;
                    return `<th class="px-2 py-1.5 text-[11px] font-black text-white bg-[#649fd0] border border-[#5590c2]"${span}>${escapeHtml(h)}</th>`;
                }).join('');
                return cells ? `<tr>${cells}</tr>` : '';
            }).join('');

            const tMerges = b.merges || {};
            const tHidden = buildMergeHidden(tMerges);
            const bodyRows = (b.rows || []).map((r, ri) => {
                const cells = (r || []).map((c, ci) => {
                    if (tHidden.has(`${ri}-${ci}`)) return '';
                    const mg = tMerges[`${ri}-${ci}`];
                    const cs = mg ? Math.max(1, mg.cs || 1) : 1, rs = mg ? Math.max(1, mg.rs || 1) : 1;
                    const span = `${cs > 1 ? ` colspan="${cs}"` : ''}${rs > 1 ? ` rowspan="${rs}"` : ''}`;
                    const n = numOf[`${ri}-${ci}`];
                    if (!n) return `<td class="px-2 py-1 text-[11px] text-center text-slate-400 border border-[#c3d9ec] bg-white"${span}>${escapeHtml(c || '')}</td>`;
                    const linked = getCellWord(st.tableId, st.blockId, ri, ci);
                    const tone = linked ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                        : (findVocabCandidates(c).length ? 'bg-violet-50 border-violet-200 text-violet-800'
                            : 'bg-amber-50 border-amber-200 text-amber-800');
                    return `<td class="p-0 border ${tone}"${span}>
                        <button type="button" onclick="wordLinkFocusCell(${n - 1})" title="목록에서 보기"
                            class="w-full px-2 py-1 flex items-center justify-center gap-1 text-[11px] font-bold hover:brightness-95">
                            <span class="text-[9px] opacity-50 tabular-nums shrink-0">${n}</span>
                            <span class="truncate">${escapeHtml(c || '')}</span>
                        </button></td>`;
                }).join('');
                return `<tr>${cells}</tr>`;
            }).join('');

            box.innerHTML = `<div class="rounded-xl border border-[#c3d9ec] overflow-hidden">
                <table class="w-full">${headerRow ? `<thead>${headerRow}</thead>` : ''}<tbody>${bodyRows}</tbody></table>
            </div>`;
        }

        // 표의 칸을 누르면 아래 목록의 그 줄로 데려간다
        function wordLinkFocusCell(i) {
            const el = document.getElementById('word-link-row-' + i);
            if (!el) return;
            // 목록 칸 안에서 그 줄이 가운데 오게 직접 계산한다.
            //   scrollIntoView 는 스크롤 상자가 여럿일 때 엉뚱한 걸 움직이거나 아예 안 먹는 경우가 있다
            const box = document.getElementById('word-link-list');
            if (box) {
                const r = el.getBoundingClientRect(), br = box.getBoundingClientRect();
                const top = box.scrollTop + (r.top - br.top) - (box.clientHeight - r.height) / 2;
                box.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
            } else {
                el.scrollIntoView({ block: 'center', behavior: 'smooth' });
            }
            // 테두리는 인라인으로 — CDN Tailwind 라 나중에 붙인 클래스는 안 만들어질 수 있다
            el.style.outline = '2px solid #8b5cf6';
            el.style.outlineOffset = '2px';
            setTimeout(() => { el.style.outline = ''; el.style.outlineOffset = ''; }, 1200);
        }

        function renderGrammarWordLink() {
            const st = wordLinkState;
            const box = document.getElementById('word-link-list');
            const sum = document.getElementById('word-link-summary');
            renderWordLinkTablePreview();
            if (!st || !box) return;

            if (!st.cells.length) {
                box.innerHTML = `<p class="text-center text-sm text-slate-400 py-8">이 표에는 이어줄 스페인어 칸이 없어요.<br><span class="text-xs">한글만 있는 칸과 빈 칸은 목록에서 빠져요.</span></p>`;
                if (sum) sum.innerHTML = '';
                return;
            }

            let linked = 0, candidate = 0, missing = 0;
            box.innerHTML = st.cells.map((c, i) => {
                const cur = getCellWord(st.tableId, st.blockId, c.ri, c.ci);
                const cands = findVocabCandidates(c.text);
                if (cur) linked++; else if (cands.length) candidate++; else missing++;

                // 열이 바뀌는 자리에 그 열의 머리글을 끼워넣는다 (1열 묶음 → 2열 묶음 순서가 눈에 보이게)
                const prev = st.cells[i - 1];
                const colHead = (!prev || prev.ci !== c.ci)
                    ? `<div class="flex items-center gap-2 px-1 ${i ? 'pt-3' : ''} pb-1">
                           <span class="text-[11px] font-extrabold text-violet-600">${c.ci + 1}열</span>
                           ${c.colHeader ? `<span class="text-[11px] font-bold text-slate-400 truncate">${escapeHtml(c.colHeader)}</span>` : ''}
                           <span class="flex-1 h-px bg-slate-100"></span>
                       </div>`
                    : '';
                const left = `
                    <span class="w-5 shrink-0 text-[11px] font-bold text-slate-300 text-right tabular-nums">${i + 1}</span>
                    <div class="min-w-0 flex-1">
                        <div class="text-sm font-extrabold text-slate-800 truncate">${escapeHtml(c.text)}</div>
                    </div>`;

                let right;
                if (cur) {
                    // [냐냐 요청] 이어둔 단어를 눌러서 어떤 단어인지 확인할 수 있게 (단어창이 위로 열린다)
                    right = `
                        <button type="button" onclick="wordLinkPeek('${cur.id}')" title="${escapeHtml(cur.meaning || '')} — 눌러서 단어창 열기"
                            class="text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 px-2 py-1 rounded-lg truncate max-w-[45%] transition-colors">
                            <i class="fa-solid fa-link text-[9px]"></i> ${escapeHtml(cur.word)}
                        </button>
                        <button type="button" onclick="wordLinkUnset(${i})" title="연결 해제" class="w-7 h-7 shrink-0 rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-50"><i class="fa-solid fa-link-slash text-xs"></i></button>`;
                } else if (cands.length) {
                    const opts = cands.map(w => `<option value="${w.id}">${escapeHtml(w.word)} — ${escapeHtml((w.meaning || '').slice(0, 20))}</option>`).join('');
                    right = `
                        <select id="word-link-sel-${i}" class="min-w-0 max-w-[38%] bg-slate-50 px-2 py-1.5 rounded-lg border border-slate-200 text-[11px] font-bold focus:outline-none focus:ring-2 focus:ring-violet-500">${opts}</select>
                        <!-- 잇기 전에 어떤 단어인지 먼저 보기 -->
                        <button type="button" onclick="wordLinkPeekSelected(${i})" title="고른 단어 확인하기" class="w-7 h-7 shrink-0 rounded-lg text-slate-400 hover:text-sky-600 hover:bg-sky-50"><i class="fa-solid fa-magnifying-glass text-xs"></i></button>
                        <button type="button" onclick="wordLinkSet(${i})" class="shrink-0 text-[11px] font-bold bg-violet-600 hover:bg-violet-700 text-white px-2.5 py-1.5 rounded-lg transition-all active:scale-95">연결</button>`;
                } else {
                    // [냐냐 요청] 골라서 한 번에 등록 — 기본은 꺼둔다. la·mi 같은 문법 낱말이 섞여 있어서
                    //   '전부 등록' 은 일부러 안 만들었다 (켠 것만 등록한다)
                    right = `
                        <label class="shrink-0 flex items-center gap-1.5 text-[10px] font-bold text-slate-500 cursor-pointer select-none" title="한 번에 등록할 목록에 넣기">
                            <input type="checkbox" class="word-link-pick w-4 h-4 accent-violet-600 cursor-pointer" data-i="${i}">
                            고르기
                        </label>
                        <span class="text-[10px] font-bold text-amber-600 bg-amber-50 border border-amber-200 px-2 py-1 rounded-lg shrink-0">단어장에 없음</span>
                        <button type="button" onclick="wordLinkAddWord(${i})" class="shrink-0 text-[11px] font-bold bg-slate-100 hover:bg-slate-200 text-slate-600 px-2.5 py-1.5 rounded-lg transition-all active:scale-95"><i class="fa-solid fa-plus"></i> 추가</button>`;
                }

                return colHead + `<div id="word-link-row-${i}" class="flex items-center gap-2 px-3 py-2 rounded-xl border ${cur ? 'border-emerald-200 bg-emerald-50/40' : 'border-slate-200'}">${left}${right}</div>`;
            }).join('');

            if (sum) {
                sum.innerHTML = `
                    <div class="flex flex-wrap gap-1.5 text-[11px] font-bold">
                        <span class="px-2 py-1 rounded-lg bg-emerald-100 text-emerald-700">연결됨 ${linked}</span>
                        <span class="px-2 py-1 rounded-lg bg-violet-100 text-violet-700">후보 있음 ${candidate}</span>
                        <span class="px-2 py-1 rounded-lg bg-amber-100 text-amber-700">단어장에 없음 ${missing}</span>
                    </div>`;
            }
        }

        // [냐냐 요청] 어떤 단어인지 확인 — 단어창을 띄운다.
        //   예전엔 연결창(z-60)이 단어창(z-50)을 덮어서 연결창을 아예 숨겼는데, 그러면 뒤의 표까지
        //   사라져서 어떤 칸을 이어주는 중인지 알 수가 없었다. 이제 숨기지 않고 단어창을 위로 올린다.
        //   배경 어둠도 옅게 줄여서 뒤의 연결창·표가 그대로 보인다. 단어창은 제목줄을 잡고 옮길 수 있다.
        //   z 는 클래스 대신 인라인으로 준다 — Tailwind 를 CDN 으로 쓰고 있어서 나중에 붙인
        //   z-[65] 같은 클래스는 만들어지지 않을 수 있다.
        let wordModalLifted = false;

        function liftWordModalOverWordLink() {
            const link = document.getElementById('word-link-modal');
            if (!link || link.classList.contains('hidden')) return;   // 연결창 흐름이 아니면 그대로 둔다
            const el = document.getElementById('word-modal');
            if (!el) return;
            el.style.zIndex = '65';                       // 연결창(60) 위, 확인창(70) 아래
            el.style.backgroundColor = 'rgba(0,0,0,0.2)'; // 뒤가 비쳐 보이게
            el.style.backdropFilter = 'none';
            wordModalLifted = true;
        }

        // 단어창이 닫힐 때 vocab.js 의 closeWordModal 이 부른다
        function dropWordModalAfterWordLink() {
            if (!wordModalLifted) return false;
            wordModalLifted = false;
            const el = document.getElementById('word-modal');
            if (el) { el.style.zIndex = ''; el.style.backgroundColor = ''; el.style.backdropFilter = ''; }
            // 골라서 등록하는 중이면 다음 칸으로 넘어간다.
            //   유의어 자동채우기가 도는 중이면 그게 먼저 — 그 큐가 끝나고 이어서 간다.
            const inSyn = (typeof _inSynonymFill !== 'undefined') && _inSynonymFill;
            if (wordLinkRegQueue.length && !inSyn) setTimeout(() => processWordLinkRegQueue(), 250);
            return true;
        }

        function wordLinkPeek(wordId) {
            if (!wordId) return;
            openWordModal(wordId);
            liftWordModalOverWordLink();          // 연 다음에 올린다 (openWordModal 이 위치를 되돌리므로)
            _skipContinueRegisterPrompt = true;   // 확인하러 연 거라 '계속 등록?' 은 안 물어봄
        }

        function wordLinkPeekSelected(i) {
            const sel = document.getElementById('word-link-sel-' + i);
            if (sel && sel.value) wordLinkPeek(sel.value);
        }

        function wordLinkSet(i) {
            const st = wordLinkState; if (!st) return;
            const c = st.cells[i];
            const sel = document.getElementById('word-link-sel-' + i);
            if (!c || !sel || !sel.value) return;
            setCellWordLink(st.tableId, st.blockId, c.ri, c.ci, sel.value);
            saveToStorage();
            renderGrammarWordLink();
        }

        function wordLinkUnset(i) {
            const st = wordLinkState; if (!st) return;
            const c = st.cells[i]; if (!c) return;
            setCellWordLink(st.tableId, st.blockId, c.ri, c.ci, null);
            saveToStorage();
            renderGrammarWordLink();
        }

        // 후보가 하나뿐인 칸만 자동으로 잇는다. 여러 개면 어느 걸 고를지 사람이 정해야 하니 건너뛴다
        function wordLinkAutoAll() {
            const st = wordLinkState; if (!st) return;
            let n = 0, skipped = 0;
            st.cells.forEach(c => {
                if (getCellWordId(st.tableId, st.blockId, c.ri, c.ci)) return;
                const cands = findVocabCandidates(c.text);
                if (cands.length === 1) { setCellWordLink(st.tableId, st.blockId, c.ri, c.ci, cands[0].id); n++; }
                else if (cands.length > 1) skipped++;
            });
            saveToStorage();
            renderGrammarWordLink();
            showToast(n ? `${n}개를 이었어요!${skipped ? ` (후보가 여러 개인 ${skipped}개는 직접 골라주세요)` : ''}` : "자동으로 이을 게 없어요", n ? "success" : "info");
        }

        function wordLinkClearAll() {
            const st = wordLinkState; if (!st) return;
            showConfirm("이 표의 연결을 전부 해제할까요?", "단어 점수는 그대로 두고 연결만 끊어요. 다시 이으면 돼요!", () => {
                st.cells.forEach(c => setCellWordLink(st.tableId, st.blockId, c.ri, c.ci, null));
                saveToStorage();
                renderGrammarWordLink();
                showToast("연결을 전부 해제했어요", "info");
            });
        }

        // ── [냐냐 요청] 단어장에 없는 칸 골라서 한 번에 등록 ──────────
        //   '전부 등록' 버튼은 일부러 안 만들었다. 실제로 세어보니 못 찾는 칸의 대부분이
        //   la·las·mi·mis·su 같은 문법 낱말이라, 통째로 넣으면 단어장이 오염되고 단어 시험에도 나온다.
        //   그래서 켠 것만 등록한다. 등록창은 한 창씩 차례로 열려서 확인하며 저장하면 된다.
        let wordLinkRegQueue = [];   // 등록 대기 중인 칸 번호들

        function wordLinkPickedIndexes() {
            return Array.prototype.slice.call(document.querySelectorAll('.word-link-pick:checked'))
                .map(el => Number(el.dataset.i));
        }

        function toggleAllWordLinkPicks() {
            const boxes = document.querySelectorAll('.word-link-pick');
            if (!boxes.length) return;
            const turnOn = wordLinkPickedIndexes().length < boxes.length;   // 하나라도 꺼져 있으면 전부 켜기
            boxes.forEach(el => { el.checked = turnOn; });
        }

        function startWordLinkBulkRegister() {
            const picked = wordLinkPickedIndexes();
            if (!picked.length) { showToast("등록할 칸을 먼저 골라주세요 ('고르기' 체크)", "info"); return; }
            const names = picked.map(i => (wordLinkState.cells[i] || {}).text).filter(Boolean);
            showConfirm(
                `${picked.length}개를 등록할까요?`,
                `${names.slice(0, 6).join(', ')}${names.length > 6 ? ` 외 ${names.length - 6}개` : ''}\n등록창이 한 창씩 차례로 열려요. 창을 닫으면 다음으로 넘어가요.`,
                () => { wordLinkRegQueue = picked.slice(); processWordLinkRegQueue(); },
                { okLabel: '등록 시작', cancelLabel: '취소', okStyle: 'primary', icon: 'happy' }
            );
        }

        function processWordLinkRegQueue() {
            if (!wordLinkRegQueue.length) return;
            const i = wordLinkRegQueue.shift();
            wordLinkAddWord(i);   // 한 칸 등록하는 기존 흐름을 그대로 쓴다
        }

        // 단어장에 없는 칸 → 등록창을 열어준다 (돋보기의 등록 흐름을 그대로 씀).
        //   등록을 마치고 '다시 찾기'를 누르면 후보로 잡힌다
        function wordLinkAddWord(i) {
            const st = wordLinkState; if (!st) return;
            const c = st.cells[i]; if (!c) return;
            openWordModal();
            liftWordModalOverWordLink();
            _skipContinueRegisterPrompt = true;
            const input = document.getElementById('input-word');
            if (input) {
                input.value = c.text;
                if (typeof handleWordInput === 'function') handleWordInput(c.text);
            }
            setTimeout(() => { if (typeof triggerAiAutofill === 'function') triggerAiAutofill(); }, 250);
            showToast(wordLinkRegQueue.length
                ? `${c.text} — 저장하면 다음으로 넘어가요 (${wordLinkRegQueue.length}개 남음)`
                : "등록을 마치면 '다시 찾기'를 눌러주세요!", "info");
        }

        // ── 편집기: 우클릭 메뉴 / 병합 / 분리 ──────────────────────
        let geMenuCell = null;   // { bi, ri, ci, scope }  scope: 'body' | 'header'

        // 편집 중인 표 블록의 열 개수 (헤더 첫 줄 기준)
        function geColCount(bi) {
            const b = geBlock(bi);
            return (b && b.headerRows && b.headerRows[0]) ? b.headerRows[0].length : 0;
        }

        // 스코프별로 '칸 배열 + 병합 맵'을 한 쌍으로 넘겨줌 (병합 로직을 헤더·본문이 그대로 공유)
        function geGrid(bi, scope) {
            const b = geBlock(bi);
            if (!b) return { cells: [], merges: {}, rowCount: 0 };
            if (scope === 'header') {
                if (!b.headerMerges) b.headerMerges = {};
                return { cells: b.headerRows, merges: b.headerMerges, rowCount: b.headerRows.length };
            }
            if (!b.merges) b.merges = {};
            return { cells: b.rows, merges: b.merges, rowCount: b.rows.length };
        }

        function geMerges(bi, scope) {
            return geGrid(bi, scope).merges;
        }

        // 칸 우클릭 → 방향 메뉴 띄우기 (scope: 'body' | 'header' — 헤더는 헤더끼리만 합쳐짐)
        function openGeCellMenu(ev, bi, ri, ci, scope) {
            ev.preventDefault();
            ev.stopPropagation();
            const s = grammarEditorState;
            if (!s) return;
            scope = scope === 'header' ? 'header' : 'body';
            geMenuCell = { bi, ri, ci, scope };
            const g = geGrid(bi, scope);
            const merges = g.merges;
            const anchor = findMergeAnchor(merges, ri, ci);
            const isMerged = anchor.cs > 1 || anchor.rs > 1;
            const rowCount = g.rowCount, colCount = geColCount(bi);

            const item = (label, icon, onclick, disabled) => `
                <button type="button" ${disabled ? 'disabled' : `onclick="${onclick}"`}
                    class="w-full flex items-center gap-2 px-3 py-2 text-xs font-bold text-left transition-colors ${disabled ? 'text-slate-300 cursor-not-allowed' : 'text-slate-700 hover:bg-violet-50 hover:text-violet-700'}">
                    <i class="fa-solid ${icon} w-3.5 text-[10px]"></i>${label}
                </button>`;

            const canUp = anchor.r > 0;
            const canDown = anchor.r + anchor.rs < rowCount;
            const canLeft = anchor.c > 0;
            const canRight = anchor.c + anchor.cs < colCount;

            const menu = document.getElementById('ge-cell-menu');
            menu.innerHTML = `
                <div class="py-1">
                    ${item('위와 합치기', 'fa-arrow-up', 'mergeGeCell(\'up\')', !canUp)}
                    ${item('아래와 합치기', 'fa-arrow-down', 'mergeGeCell(\'down\')', !canDown)}
                    ${item('왼쪽과 합치기', 'fa-arrow-left', 'mergeGeCell(\'left\')', !canLeft)}
                    ${item('오른쪽과 합치기', 'fa-arrow-right', 'mergeGeCell(\'right\')', !canRight)}
                    ${isMerged ? '<div class="h-px bg-slate-100 my-1"></div>' + item('병합 분리하기', 'fa-table-cells', 'splitGeCell()') : ''}
                </div>`;
            menu.classList.remove('hidden');

            // 화면 밖으로 안 나가게 위치 보정
            const mw = 170, mh = menu.offsetHeight || 190;
            let x = ev.clientX, y = ev.clientY;
            if (x + mw > window.innerWidth - 8) x = window.innerWidth - mw - 8;
            if (y + mh > window.innerHeight - 8) y = Math.max(8, window.innerHeight - mh - 8);
            menu.style.left = x + 'px';
            menu.style.top = y + 'px';
        }

        function closeGeCellMenu() {
            const menu = document.getElementById('ge-cell-menu');
            if (menu) menu.classList.add('hidden');
            geMenuCell = null;
        }

        function mergeGeCell(dir) {
            const s = grammarEditorState;
            if (!s || !geMenuCell) return;
            const { bi, ri, ci, scope } = geMenuCell;
            closeGeCellMenu();
            const g = geGrid(bi, scope);
            const merges = g.merges;
            const a = findMergeAnchor(merges, ri, ci);

            // 현재 칸이 차지한 사각형에서 원하는 방향으로 한 칸 넓힘
            let rect = { r1: a.r, c1: a.c, r2: a.r + a.rs - 1, c2: a.c + a.cs - 1 };
            if (dir === 'up') rect.r1--;
            else if (dir === 'down') rect.r2++;
            else if (dir === 'left') rect.c1--;
            else if (dir === 'right') rect.c2++;

            if (rect.r1 < 0 || rect.c1 < 0 || rect.r2 >= g.rowCount || rect.c2 >= geColCount(bi)) {
                showToast("더 이상 합칠 칸이 없어요", "error");
                return;
            }
            // 다른 병합을 자르지 않도록 사각형 확장
            rect = expandMergeRect(merges, rect);

            // 대표 칸(왼쪽 위) 외에 내용이 있는 칸 확인
            const keepR = rect.r1, keepC = rect.c1;
            const cells = g.cells;
            const lost = [];
            for (let r = rect.r1; r <= rect.r2; r++) {
                for (let c = rect.c1; c <= rect.c2; c++) {
                    if (r === keepR && c === keepC) continue;
                    const v = (cells[r] && cells[r][c] || '').toString().trim();
                    if (v) lost.push(v);
                }
            }
            // [냐냐 요청] 대표 칸(왼쪽 위)이 비어 있고 살릴 글자가 딱 하나면 그 글자를 대표 칸으로 끌어올린다
            //   헤더 줄을 위에 새로 얹고 '뜻' 열을 세로로 합칠 때 글자가 사라지는 걸 막아줌
            if (lost.length === 1 && !((cells[keepR] && cells[keepR][keepC]) || '').toString().trim()) {
                if (!cells[keepR]) cells[keepR] = [];
                cells[keepR][keepC] = lost[0];
                lost.length = 0;
            }
            const applyMerge = () => {
                // 사각형 안의 기존 병합 제거 후 새 대표 칸 등록
                Object.keys(merges).forEach(k => {
                    const [r, c] = k.split('-').map(Number);
                    if (r >= rect.r1 && r <= rect.r2 && c >= rect.c1 && c <= rect.c2) delete merges[k];
                });
                for (let r = rect.r1; r <= rect.r2; r++) {
                    for (let c = rect.c1; c <= rect.c2; c++) {
                        if (r === keepR && c === keepC) continue;
                        if (cells[r]) cells[r][c] = '';
                    }
                }
                const cs = rect.c2 - rect.c1 + 1, rs = rect.r2 - rect.r1 + 1;
                if (cs > 1 || rs > 1) merges[`${keepR}-${keepC}`] = { cs, rs };
                renderGeTableGrid(bi);
            };
            if (!lost.length) { applyMerge(); return; }
            // [냐냐 요청] 앱 기본 확인창으로 — 브라우저 기본 confirm 은 차단되면 그냥 '아니요'가 돼버림
            showConfirm(
                "합치면 내용이 지워져요",
                `지워지는 내용: ${geLostPreview(lost)}`,
                applyMerge,
                { okLabel: '합칠래요', cancelLabel: '아니요' }
            );
        }

        function splitGeCell() {
            const s = grammarEditorState;
            if (!s || !geMenuCell) return;
            const { bi, ri, ci, scope } = geMenuCell;
            closeGeCellMenu();
            const merges = geMerges(bi, scope);
            const a = findMergeAnchor(merges, ri, ci);
            delete merges[`${a.r}-${a.c}`];
            renderGeTableGrid(bi);
        }

        // [냐냐 요청] 저장이 도중에 걸려 넘어지면 아무 말도 없이 창만 그대로 남는다 —
        //   '눌렀는데 반응이 없다' 로 보인다. 넘어진 걸 화면에 알려주고 콘솔에도 남긴다.
        async function saveGrammarEditor() {
            try { return await saveGrammarEditorInner(); }
            catch (e) {
                console.error('[문법 노트 저장 실패]', e);
                showToast("저장하다 걸렸어요: " + (e && e.message ? e.message : e), "error");
            }
        }
        async function saveGrammarEditorInner() {
            const s = grammarEditorState;
            s.icon = document.getElementById('ge-icon').value.trim() || '📋';
            s.title = document.getElementById('ge-title').value.trim();
            if (!s.title) { showToast("표 제목을 입력해 주세요!", "error"); return; }

            // [냐냐 요청] 글 블록 — 서식 편집기 내용을 정화해서 블록에 반영
            s.blocks.forEach((b, bi) => {
                if (b.type !== 'text') return;
                const el = document.getElementById('ge-rt-' + bi);
                if (!el) return;
                const html = sanitizeRichHtml(el.innerHTML);
                b.html = richTextToPlain(html) ? html : '';   // 알맹이가 없으면(빈 태그만) 빈 값으로
            });

            // [냐냐 요청] 표 블록 — 빈 행 정리
            //   ⚠️ 세로 병합에 덮인 행은 내용이 비어 있는 게 정상이라 그냥 지우면 표가 무너짐
            //      → 병합에 걸린 행은 남기고, 지운 행만큼 병합·강조 좌표를 보정한다
            s.blocks.forEach((b, bi) => {
                if (b.type !== 'table') return;
                // [냐냐 요청] 표 제목은 저장할 때 칸에서 다시 읽는다. 한글은 마지막 글자가 조합 중일 수 있어서
                //   oninput 만 믿으면 '쳤는데 안 들어간' 것처럼 보인다 (노트 제목도 같은 이유로 여기서 다시 읽는다).
                const capEl = document.getElementById('ge-cap-' + bi);
                if (capEl) b.caption = capEl.value.trim();
                b.merges = b.merges || {};
                const rowsCoveredByMerge = () => {
                    const set = new Set();
                    Object.keys(b.merges || {}).forEach(k => {
                        const m = b.merges[k];
                        const r = Number(k.split('-')[0]);
                        for (let dr = 0; dr < Math.max(1, m.rs || 1); dr++) set.add(r + dr);
                    });
                    return set;
                };
                for (let ri = b.rows.length - 1; ri >= 0; ri--) {
                    const hasText = (b.rows[ri] || []).some(c => (c || '').trim());
                    if (hasText || rowsCoveredByMerge().has(ri)) continue;
                    b.rows.splice(ri, 1);
                    b.merges = remapMerges(b.merges || {}, { removeRow: ri });
                    if (s.id) remapCellExtras(s, b, { removeRow: ri });
                }
                if (b.rows.length === 0) { b.rows = [new Array(geColCount(bi)).fill('')]; b.merges = {}; }
                b.headerRows = b.headerRows.map(hr => hr.map(h => (h == null ? '' : h.toString())));
            });

            // 내용이 하나도 없는 블록은 저장에서 뺀다 (빈 글 블록·빈 표가 노트에 남지 않게)
            const blocks = s.blocks.filter(b => b.type === 'text' ? !!b.html : tableBlockHasContent(b));

            // [냐냐 요청] 옛 필드도 같이 채워둔다 — 캐시에 예전 버전 앱이 남아 있어도 빈 노트로 안 보이게
            const firstTable = blocks.find(b => b.type === 'table');
            const firstPlain = blocks.find(b => b.type === 'text' && b.style !== 'tip');
            const firstTip = blocks.find(b => b.type === 'text' && b.style === 'tip');
            const tableData = {
                id: s.id, icon: s.icon, title: s.title,
                blocks: blocks,                                  // [냐냐 요청] 여기가 원본
                desc: firstPlain ? firstPlain.html : '',
                note: firstTip ? firstTip.html : '',
                headers: firstTable ? firstTable.headerRows[firstTable.headerRows.length - 1].slice() : [],
                headerRows: firstTable ? firstTable.headerRows : [],
                headerMerges: firstTable ? (firstTable.headerMerges || {}) : {},
                rows: firstTable ? firstTable.rows : [],
                merges: firstTable ? (firstTable.merges || {}) : {},
                highlightCols: firstTable ? (firstTable.highlightCols || [0]) : [0],
                _edited: true
            };

            // 기존 사용자 표면 교체, 아니면 추가
            const existingIdx = customGrammarTables.findIndex(c => c.id === s.id);
            const isDefaultId = GRAMMAR_TABLES.find(b => b.id === s.id);
            const isBrandNew = existingIdx < 0 && !isDefaultId; // 완전히 새로 만든 표
            if (existingIdx >= 0) customGrammarTables[existingIdx] = tableData;
            else customGrammarTables.push(tableData);
            s3('table', tableData.id);

            closeGrammarEditor();
            renderGrammarTables();
            if (isBrandNew && typeof logAction === 'function') logAction('new-grammar', null, s.id); // [냐냐 PATCH] 새 문법표 등록 기록
            await saveToStorage();
            if (typeof updateStats === 'function') updateStats(); // 헤더 문법 개수 갱신
            showToast("문법 표가 저장됐어요! ✨", "success");
        }

        function deleteGrammarTable(id) {
            const t = getAllGrammarTables().find(x => x.id === id);
            const isDefault = GRAMMAR_TABLES.find(b => b.id === id); // 기본 표인지
            showConfirm(
                `"${t ? t.title : '이 표'}"를 삭제할까요?`,
                "삭제한 표는 다시 꺼낼 수 없어요.",
                async () => {
                    customGrammarTables = customGrammarTables.filter(c => c.id !== id);
                    s3('table', id); s3('grammar', id); s3('mapItem', 'pinnedGrammar', id); s3('mapItem', 'grammarCellWords', id); s3('misc', 'hiddenDefaultGrammar');
                    if (isDefault && !hiddenDefaultGrammar.includes(id)) hiddenDefaultGrammar.push(id); // [냐냐 PATCH] 기본 표는 숨김 목록에 추가
                    delete grammarOpenState[id];
                    delete pinnedGrammar[id];
                    // [냐냐 PATCH] 일지/그래프 감소 — 삭제 시 등록/마스터 카운트도 취소
                    if (masteredGrammar[id]) { delete masteredGrammar[id]; if (typeof logAction === 'function') logAction('undo-new-grammar-mastered'); }
                    delete grammarScores[id];        // [냐냐 요청] 점수·마스터 자격도 같이 정리
                    delete grammarTransUsed[id];
                    delete grammarCellWords[id];     // [냐냐 요청] 단어 연결도 정리
                    if (typeof logAction === 'function') logAction('undo-new-grammar');
                    renderGrammarTables();
                    await saveToStorage();
                    showToast("표를 삭제했어요", "success");
                }
            );
        }

        // [냐냐 PATCH] 메뉴별 아이콘 색 (선택 안 됐을 때)
        const NAV_ICON_COLORS = {
            'list': 'text-violet-500',
            'grammar': 'text-teal-500',
            'cards': 'text-cyan-500',
            'review': 'text-indigo-500',
            'quiz': 'text-amber-500',
            'games': 'text-pink-500',
            'ai-feedback': 'text-sky-500',
            'records': 'text-emerald-500'
        };
        // [냐냐 PATCH] 선택된 메뉴의 배경색 = 그 메뉴의 색 (아이콘은 통일, 선택으로 색 구분)
        const NAV_SELECT_STYLES = {
            'list': { bg: 'bg-violet-50', text: 'text-violet-700' },
            'grammar': { bg: 'bg-teal-50', text: 'text-teal-700' },
            'cards': { bg: 'bg-cyan-50', text: 'text-cyan-700' },
            'review': { bg: 'bg-indigo-50', text: 'text-indigo-700' },
            'quiz': { bg: 'bg-amber-50', text: 'text-amber-700' },
            'games': { bg: 'bg-pink-50', text: 'text-pink-700' },
            'ai-feedback': { bg: 'bg-sky-50', text: 'text-sky-700' },
            'records': { bg: 'bg-emerald-50', text: 'text-emerald-700' }
        };
        // [냐냐 요청] 탭마다 마지막으로 보던 스크롤 위치. 탭을 왔다갔다해도 보던 자리로 돌아온다.
        //   왜 기억해 둬야 하나: 탭은 화면을 갈아끼우는 게 아니라 hidden 을 옮기는 방식이라
        //   스크롤 주체가 창(window) 하나뿐이다. 짧은 탭(대부분 720px = 스크롤 없음)으로 옮기는
        //   순간 브라우저가 스크롤을 0으로 깎아버려서, 돌아와도 맨 위였다.
        //   문법 탭이 제일 길어서(2,200px+, 표를 펼치면 더) 여기서 제일 크게 티가 났다.
        const tabScrollTop = {};
        // ============================================================
        // [냐냐 지적] 첨삭에서 점수를 바꿀 때 버벅였다 (2026-10-22) — 특히 문법.
        //   점수 한 번에 안 보이는 문법 탭 노트 34개를 통째로 다시 그리고(+동사 밑줄 훑기) 단어장 1,600개도 다시 그렸다.
        //   보이는 탭만 바로 그리고, 나머지는 '다시 그릴 것' 표시만 해 두었다가 그 탭을 열 때 그린다. 머리 줄 숫자는 0.25초 모아서 한 번.
        // ============================================================
        const _viewsDirty = { grammar: false, list: false };
        let _statsSoonTimer = null;
        function refreshViewsSoon(kinds) {
            kinds = kinds || {};
            if (kinds.grammar) { if (activeTab === 'grammar' && typeof renderGrammarTables === 'function') renderGrammarTables(); else _viewsDirty.grammar = true; }
            if (kinds.list) { if (activeTab === 'list' && typeof renderWordList === 'function') renderWordList(); else _viewsDirty.list = true; }
            if (_statsSoonTimer) clearTimeout(_statsSoonTimer);
            _statsSoonTimer = setTimeout(() => { _statsSoonTimer = null; if (typeof updateStats === 'function') updateStats(); }, 250);
        }
        function changeTab(tabId) {
            //   미뤄 둔 다시 그리기 (refreshViewsSoon) — 문법 탭은 아래에서 늘 다시 그린다
            if (tabId === 'list' && _viewsDirty.list) { _viewsDirty.list = false; if (typeof renderWordList === 'function') setTimeout(renderWordList, 0); }
            if (tabId === 'grammar') _viewsDirty.grammar = false;
            // 떠나기 전에 지금 보던 자리를 적어둔다 (깎이기 전에)
            //   폰 메뉴를 펼쳐서 온 거면 펼치던 때 자리를 쓴다 (지금은 메뉴 보려고 맨 위로 올라와 있다)
            if (activeTab && menuOpenScroll && menuOpenScroll.tab === activeTab) tabScrollTop[activeTab] = menuOpenScroll.y;
            else if (activeTab && activeTab !== tabId) tabScrollTop[activeTab] = window.scrollY;
            activeTab = tabId;
            document.querySelectorAll('main > section > div').forEach(el => el.classList.add('hidden'));
            document.getElementById(`tab-${tabId}`).classList.remove('hidden');

            // [냐냐 PATCH-4배치] 퀴즈는 '복습 · 퀴즈' 메뉴 안의 서브탭 → 사이드 메뉴는 복습이 켜진 것처럼 보이게
            const navKey = (tabId === 'quiz') ? 'review' : tabId;
            
            if (window.innerWidth < 768) {
                collapseMobileMenu();
            }

            const btns = {
                'list': 'nav-list',
                'cards': 'nav-cards',
                'review': 'nav-review',
                'quiz': 'nav-quiz',
                'games': 'nav-games',
                'ai-feedback': 'nav-ai',
                'records': 'nav-records',
                'grammar': 'nav-grammar'
            };
            
            Object.keys(btns).forEach(key => {
                const el = document.getElementById(btns[key]);
                if (!el) return;
                // [냐냐 PATCH] 플래시카드 메뉴는 숨김 유지 (className 재설정 때 튀어나오는 것 방지)
                const hiddenPrefix = (key === 'cards' || key === 'quiz') ? 'hidden ' : ''; // [4배치] 퀴즈 메뉴는 숨김 유지
                // [냐냐 PATCH] 아이콘 색은 전부 통일(회색), 선택했을 때만 그 메뉴의 색으로 강조
                const sel = NAV_SELECT_STYLES[key] || { bg: 'bg-violet-50', text: 'text-violet-700' };
                if (key === navKey) {
                    el.className = hiddenPrefix + `w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-left text-sm font-bold transition-all ${sel.bg} ${sel.text}`;
                } else {
                    el.className = hiddenPrefix + "w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-left text-sm font-medium transition-all text-slate-500 hover:bg-slate-50 hover:text-slate-700";
                }
                const icon = el.querySelector('i');
                if (icon) {
                    // 모든 개별 색 클래스 제거 → 통일된 회색 or 선택 시 흰색
                    Object.values(NAV_ICON_COLORS).forEach(c => icon.classList.remove(c));
                    icon.classList.remove('text-white', 'text-slate-400', 'text-slate-600', 'text-slate-900');
                    // 선택 시 글씨 색을 그대로 따라감(색 클래스 없음), 미선택은 옅은 회색
                    if (key !== navKey) icon.classList.add('text-slate-400');
                }
            });

            if (tabId === 'cards') {
                currentFlashcardIndex = 0;
                isFlashcardFlipped = false;
                document.getElementById('flashcard-inner').classList.remove('rotate-y-180');
                shuffleFlashcards();
                renderFlashcard();
            } else if (tabId === 'quiz') {
                // [냐냐 요청] 퀴즈 진행 중이면(quizSession 살아있음) 화면 유지. 처음/끝났을 때만 셋업 화면으로.
                const quizInProgress = (typeof quizSession !== 'undefined') && quizSession;
                if (!quizInProgress) {
                    initQuizTab();
                }
            } else if (tabId === 'games') {
                // 게임 탭 열면 메뉴로 초기화
                if (typeof resetGamesMenu === 'function') resetGamesMenu();
            } else if (tabId === 'review') {
                // [냐냐 요청] 복습 진행 중이면 화면 유지. 처음/끝났을 때만 셋업 화면으로.
                //   ⚠️ resetReviewTab()은 쓰기·단어빈칸·문법표빈칸을 전부 초기화하므로
                //      셋 중 하나라도 진행 중이면 건드리면 안 됨.
                const reviewInProgress =
                    (typeof fillState !== 'undefined' && fillState) ||
                    (typeof gfillState !== 'undefined' && gfillState) ||
                    (typeof writePracticeState !== 'undefined' && writePracticeState);
                if (typeof resetReviewTab === 'function' && !reviewInProgress) resetReviewTab();
            } else if (tabId === 'ai-feedback') {
                // [냐냐 요청] 탭 이동해도 진행 중이던 미션/결과/대화 유지.
                //   '아직 아무것도 안 한 완전 처음' 상태일 때만 초기화한다.
                //   판단 기준: 현재 모드가 기본(ko-es)이고, 미션도 없고, 결과창도 안 떠있으면 = 처음.
                const resultShown = !document.getElementById('ai-feedback-result').classList.contains('hidden');
                const freshStart = (currentAiMode === 'ko-es') && !aiCurrentKoreanSentence && !resultShown;
                if (freshStart) {
                    resetKoEsMissionState();
                }
            } else if (tabId === 'records') {
                // [냐냐 PATCH] 학습기록 탭 열 때마다 '숫자 요약'은 항상 접힌 상태로 시작
                const statsBody = document.getElementById('summary-stats-body');
                if (statsBody) statsBody.classList.add('hidden');
                const statsChevron = document.querySelector("button[onclick=\"toggleChartCard('summary-stats-body', this)\"] i");
                if (statsChevron) statsChevron.style.transform = 'rotate(180deg)';
                setRecordRange('7d');
                renderStreakBadge();
                if (typeof renderEgg === 'function') renderEgg(); // [냐냐 PATCH] 알 위젯
                renderReviewCurveCard(); // [냐냐 요청] 망각곡선 현황
            } else if (tabId === 'grammar') {
                // [냐냐 요청] 탭을 왔다갔다해도 마지막에 보던 모습 그대로 둔다
                //   (예전엔 여기서 grammarOpenState 를 비워서 펼쳐둔 노트가 다 접혔다)
                renderGrammarTables();
                if (typeof applyGrammarIndexDefault === 'function') applyGrammarIndexDefault();
            }

            // 펼쳐둔 것뿐 아니라 보던 자리까지 되돌린다. 처음 여는 탭은 맨 위에서 시작한다.
            //   ⚠️ requestAnimationFrame 으로 미루면 안 된다. 창이 백그라운드일 때는 프레임이
            //      돌지 않아서 복원이 영영 안 걸린다 (폰에서 앱을 잠깐 내렸다 올리면 그렇다).
            //      scrollHeight 를 한 번 읽어 레이아웃을 확정시킨 뒤 바로 세운다.
            const savedTop = tabScrollTop[tabId] || 0;
            void document.documentElement.scrollHeight;
            window.scrollTo(0, savedTop);
            // 폰트·이미지가 늦게 자리를 잡아 높이가 나중에 늘어나는 경우만 한 번 더 시도한다
            if (savedTop && Math.round(window.scrollY) !== savedTop) {
                requestAnimationFrame(() => window.scrollTo(0, savedTop));
            }
        }

        function triggerPunchLogo() {
            AudioFX.playPunch();
            
            const logo = document.getElementById('header-logo');
            logo.classList.add('punch-effect-right');
            setTimeout(() => logo.classList.remove('punch-effect-right'), 200);
        }

        // [냐냐 요청] 로고를 누르면 강력 새로고침 (2026-09-10).
        //   그냥 새로고침으로는 브라우저가 index.html 을 캐시에서 꺼내 쓸 수 있고, 그러면
        //   그 안의 ?v= 도 옛것이라 js·css 까지 통째로 옛 판이 돈다. 주소에 시각을 붙여
        //   '처음 보는 주소' 로 만들어서 index.html 부터 새로 받아오게 한다.
        //   ⚠️ 쓰던 글이 있으면 한 번 묻는다 — 헤더는 늘 보이는 자리라 잘못 눌릴 수 있다.
        //   quick = 30분 창·새 버전 창에서 부른 것 (2026-10-07). 파일을 전부 다시 받는 단계(약 1초)를 건너뛴다.
        //     새 버전 창은 ?v= 가 바뀌었을 때만 뜨니 새 주소로 어차피 새로 받고, 30분 쉬었으면
        //     GitHub Pages 의 캐시 기한(max-age=600, 10분)이 이미 지났다. 로고는 훅이 안 도는 커밋(클라우드 방)
        //     대비로 지금처럼 다 받는다.
        function hardReloadApp(opts) {
            const quick = !!(opts && opts.quick === true);
            //   첨삭 네 칸은 새로고침 뒤에 다시 채워주니(reload stash) 묻지 않는다 — 못 살리는 칸만 묻는다
            const typing = unrestorableTyping();
            //   [냐냐 요청] Ctrl+Shift+R 을 대신하는 자리라 js·css 까지 확실히 새로 받아야 한다.
            //   주소에 시각을 붙이면 index.html 은 새로 오지만, js·css 는 그 안의 ?v= 를 따라간다 —
            //   ?v= 가 그대로면 브라우저가 캐시 것을 계속 쓴다 (훅이 늘 올려주긴 하지만 그때뿐이다).
            //   그래서 지금 걸려 있는 파일들을 cache:'reload' 로 한 번 당겨 캐시를 갈아치운 뒤에 넘어간다.
            const go = async () => {
                //   미뤄둔 저장(1초)이 있으면 먼저 올린다 — 페이지가 넘어가면서 올리던 것이 끊기면 그 공부가 서버에 없다
                try { if (typeof flushSaveToStorage === 'function') await flushSaveToStorage(); } catch (e) {}
                if (quick) {
                    stashForReload();
                    const u = new URL(location.href);
                    u.searchParams.set('r', String(Date.now()));
                    location.replace(u.toString());
                    return;
                }
                try { if (window.caches && caches.keys) { const ks = await caches.keys(); await Promise.all(ks.map(k => caches.delete(k))); } } catch (e) {}
                try {
                    //   태그에 걸린 것 + 이 페이지가 실제로 받아온 것 전부 (글꼴·그림까지).
                    //   performance 기록에는 스타일시트가 끌어온 글꼴 파일처럼 태그에 안 보이는 것도 들어 있다.
                    const seen = new Set();
                    Array.from(document.querySelectorAll('script[src], link[href], img[src], source[src], video[src], audio[src]'))
                        .forEach(el => { const u = el.src || el.href; if (u) seen.add(u); });
                    try {
                        performance.getEntriesByType('resource').forEach(e => {
                            //   API 호출은 다시 부르면 안 된다 (Gemini 를 공짜로 한 번 더 때리는 셈이다)
                            if (['fetch', 'xmlhttprequest', 'beacon'].indexOf(e.initiatorType) >= 0) return;
                            if (e.name) seen.add(e.name);
                        });
                    } catch (e) {}
                    const urls = Array.from(seen)
                        .filter(u => /^https?:/.test(u) && u.indexOf('generativelanguage') < 0);
                    await Promise.all(urls.map(u => {
                        const same = u.indexOf(location.origin) === 0;
                        return fetch(u, { cache: 'reload', mode: same ? 'same-origin' : 'no-cors' }).catch(() => {});
                    }));
                } catch (e) {}
                stashForReload();
                try {
                    const u = new URL(location.href);
                    u.searchParams.set('r', String(Date.now()));
                    location.replace(u.toString());
                } catch (e) { location.reload(); }
            };
            if (typing && typeof showConfirm === 'function') {
                showConfirm("새로고침할까요?", "쓰던 글이 있어요. 새로고침하면 사라져요.", go,
                    { okLabel: '새로고침', cancelLabel: '아니요', okStyle: 'primary', icon: 'happy' });
                return;
            }
            go();
        }

        // ============================================================
        // [냐냐 요청] 새로고침해도 쓰던 첨삭은 살린다 · 1시간 쉬면 새로고침 창 · 새 버전 알림 (2026-10-07)
        //   왜: 저장은 통째로 덮어쓰기다. 회사 PC 를 켜둔 채 퇴근 → 집에서 공부 → 다음 날 그 창을 누르면
        //   집에서 한 게 날아간다. 오래 쉰 창은 새로 받아오게 하면 막힌다.
        //   그런데 새로고침이 쓰던 글을 날리면 안 되니, 첨삭 네 칸은 글과 문제(한국어 문장·노트·대목·관용구·
        //   질문·문법 복습 줄)를 이 탭에 맡겨뒀다가 다시 채운다. 맡기는 곳은 sessionStorage —
        //   같은 탭에서만 살고 서버로는 안 간다. 보던 탭도 같이 돌아온다.
        //   ⚠️ 못 살리는 것(단어 등록 창·쓰기 복습·빈칸·퀴즈 진행 중·열린 창)이 있으면 창을 미룬다.
        //      끝나거나 닫으면 다음 확인(30초마다)에 뜬다.
        //   [냐냐 요청] 첨삭 결과 카드도 살린다 (2026-10-07) — 점수를 고치려다 못 고치고 새로고침하는 일이 있어서.
        //     ↺·전부 0점·손으로 더하기가 그대로 되게 점수 줄(채점 전 모습 포함)까지 맡긴다.
        //     단어·노트·관용구는 붙잡고 있는 객체라 번호로 바꿔 맡기고 되살릴 때 다시 잇는다 (packAiRefs).
        //   ⚠️ 꼬일 수 있는 데 넷 — 이렇게 막는다:
        //     ① 문법 복습 줄 · ② 관용구 '오늘 복습' — 그 사이 집에서 끝냈을 수 있다 → 되살릴 때 지금도 오늘 차례인지 다시 잰다
        //     ③ ↺ 는 '채점 전 모습' 으로 되돌린다 — 그 사이 다른 곳에서 그 항목이 바뀌었으면 덮는다
        //        → 맡길 때의 점수 모습을 적어두고, 되살린 데이터와 다르면 그 줄을 잠근다 (aiEntryLocked)
        //     ④ 날짜를 넘기면 하루 상한·오늘 복습 장부가 엇갈린다 → 오늘 채점한 카드만 살린다
        //   [냐냐 요청] 쉬어서 뜨는 창엔 [그냥 쓰기] 가 없다 — 다 살아나니 고를 게 없다.
        //     (2026-10-08 부터 '30분 쉬면' 대신 '다른 곳에서 저장했으면' 뜬다 — 아래 checkServerRev)
        //     새 버전 창은 [그냥 쓰기] 를 남긴다 (같이 고치는 날은 하루에도 여러 번 배포한다).
        // ============================================================
        const RELOAD_STASH_KEY = 'nyanya_reload_stash';
        const REV_CHECK_MS = 5 * 60 * 1000;   // 보이는 동안 서버 저장 번호를 보는 간격 (아래 checkServerRev)
        let _lastActAt = Date.now();
        let _reloadAskOpen = false;
        let _newVersionSeen = '';      // 서버에서 본 새 버전 번호
        let _newVersionDeclined = '';  // '그냥 쓰기' 를 누른 버전 — 같은 버전으로 다시 묻지 않는다

        function boxValue(id) { const el = document.getElementById(id); return el ? String(el.value || '') : ''; }
        function isShown(id) { const el = document.getElementById(id); return !!el && !el.classList.contains('hidden'); }

        //   새로고침하면 사라지는데 되살릴 수 없는 글
        function unrestorableTyping() {
            const modalBoxes = isShown('word-modal') ? ['input-word', 'input-meaning'] : [];
            return modalBoxes.concat(['write-answer-input', 'fill-answer-input']).some(id => boxValue(id).trim());
        }
        //   지금 새로고침하면 끊기는 일이 있나 — 있으면 '다른 곳 저장' 창·새 버전 창을 미룬다
        function reloadWouldInterrupt() {
            if (unrestorableTyping()) return true;
            if ((typeof writePracticeState !== 'undefined' && writePracticeState)
                || (typeof fillState !== 'undefined' && fillState)
                || (typeof gfillState !== 'undefined' && gfillState)
                || (typeof numState !== 'undefined' && numState)
                || (typeof quizSession !== 'undefined' && quizSession)) return true;
            //   열린 창(등록·편집·확인 창 등) — 화면을 덮는 판이 하나라도 보이면
            return Array.from(document.querySelectorAll('div.fixed.inset-0')).some(el => !el.classList.contains('hidden') && el.offsetParent !== null);
        }

        //   점수 줄이 붙잡은 단어·노트·관용구를 번호로 바꿔 맡기고, 되살릴 때 지금 데이터의 그 객체로 다시 잇는다
        function aiRefIndex() {
            const words = new Set(typeof vocabulary !== 'undefined' ? vocabulary : []);
            const notes = new Set(typeof getAllGrammarTables === 'function' ? getAllGrammarTables() : []);
            const idioms = new Map();
            words.forEach(w => (w.idioms || []).forEach(it => { if (it && typeof it === 'object') idioms.set(it, w.id); }));
            return { words, notes, idioms };
        }
        function packAiRefs(v, ix) {
            return JSON.stringify(v, (k, x) => {
                if (!x || typeof x !== 'object') return x;
                if (ix.words.has(x)) return { $w: x.id };
                if (ix.notes.has(x)) return { $g: x.id };
                if (ix.idioms.has(x)) return { $i: ix.idioms.get(x), t: x.idiom, iid: x.iid || null };
                if (typeof x.then === 'function') return undefined;   // 기다리는 중인 AI 판정은 못 맡긴다
                return x;
            });
        }
        function unpackAiRefs(str) {
            const notes = (typeof getAllGrammarTables === 'function') ? getAllGrammarTables() : [];
            let missing = false;
            const out = JSON.parse(str, (k, x) => {
                if (!x || typeof x !== 'object') return x;
                if (x.$w !== undefined) { const w = vocabulary.find(v => v.id === x.$w); if (!w) missing = true; return w || null; }
                if (x.$g !== undefined) { const n = notes.find(t => t.id === x.$g); if (!n) missing = true; return n || null; }
                if (x.$i !== undefined) {
                    const w = vocabulary.find(v => v.id === x.$i);
                    const it = w && (w.idioms || []).find(o => o && ((x.iid && o.iid === x.iid) || o.idiom === x.t));
                    if (!it) missing = true;
                    return it || null;
                }
                return x;
            });
            return { out, missing };
        }
        //   ③ 잠금용 — 항목의 점수 모습. 서버를 한 바퀴 돌면 빈 칸·null 이 빠지므로 그런 차이는 같게 본다
        function fpCanon(v) {
            if (Array.isArray(v)) { const a = v.map(fpCanon).filter(x => x !== undefined); return a.length ? a : undefined; }
            if (v && typeof v === 'object') {
                const o = {};
                Object.keys(v).sort().forEach(k => { const c = fpCanon(v[k]); if (c !== undefined) o[k] = c; });
                return Object.keys(o).length ? o : undefined;
            }
            return (v === null || v === undefined || v === '') ? undefined : v;
        }
        const fpOf = (v) => JSON.stringify(fpCanon(v) || null);
        function fpWordEntry(e) { return (e && e.word && typeof snapshotWordScoreState === 'function') ? fpOf(snapshotWordScoreState(e.word)) : ''; }
        function fpGrammarEntry(e) {
            const id = e && e.note && e.note.id;
            if (!id) return '';
            return fpOf({ d: getGrammarDayGain(id), s: grammarScores[id], t: grammarTransUsed[id], m: masteredGrammar[id], r: grammarReview[id] });
        }
        function fpIdiomEntry(e) { return (e && e.key && typeof snapshotIdiomScoreState === 'function') ? fpOf(snapshotIdiomScoreState(e.key)) : ''; }

        function stashForReload() {
            try {
                const s = { at: Date.now(), tab: activeTab };
                if (typeof aiGradedKeys !== 'undefined' && aiGradedKeys.size) s.gradedKeys = Array.from(aiGradedKeys);   // 다시 낸 답은 첨삭만 — 새로고침해도 이어지게
                const mode = (typeof currentAiMode !== 'undefined') ? currentAiMode : null;
                s.aiMode = mode;
                const graded = isShown('ai-feedback-result');   // 지금 모드에서 채점 결과를 보는 중
                //   ④ 오늘 채점한 카드만 — 어제 것은 첨삭 노트 탭에 있다
                const today = getLocalDateString();
                const resultToday = graded && typeof aiResultDate !== 'undefined' && aiResultDate === today;
                if (resultToday) {
                    const ix = aiRefIndex();
                    s.result = { date: today, html: document.getElementById('ai-feedback-result').innerHTML,
                        refs: packAiRefs({ g: aiLastEsKoGrammar, w: aiLastEsKoWords, i: aiLastEsKoIdioms, zero: aiZeroAllSnapshot,
                            sug: aiLastSuggest, fb: aiLastFeedbackForAdd, note: _lastAiNoteKey, cands: aiIdiomCands,
                            corrected: aiLastCorrectedText }, ix),
                        fp: { g: aiLastEsKoGrammar.map(fpGrammarEntry), w: aiLastEsKoWords.map(fpWordEntry), i: aiLastEsKoIdioms.map(fpIdiomEntry) } };
                }
                //   채점한 미션은 카드를 살릴 때만 같이 살린다 — 카드 없이 문제만 살리면 같은 답을 또 내게 된다
                const keepGraded = (m) => !(graded && mode === m && !resultToday);
                if (typeof askAiMessages !== 'undefined' && askAiMessages.length) {
                    s.askAi = { msgs: askAiMessages.filter(m => m && m.role !== 'pending'), open: isShown('ask-ai-panel') };
                }
                if (typeof aiCurrentKoreanSentence !== 'undefined' && aiCurrentKoreanSentence && keepGraded('ko-es')) {
                    s.koEs = { sentence: aiCurrentKoreanSentence,
                        gid: aiCurrentGrammarForMission ? aiCurrentGrammarForMission.id : null,
                        detail: aiCurrentGrammarDetailForMission || '', reviewGid: aiMissionReviewGrammarId || null,
                        text: boxValue('ai-user-input') };
                }
                if (typeof grammarReviewTotal !== 'undefined' && grammarReviewTotal) {
                    s.review = { queue: grammarReviewQueue.slice(), total: grammarReviewTotal, done: grammarReviewDone,
                        cur: grammarReviewCurrentId, slotGraded: grammarReviewSlotGraded, lastNote: grammarReviewLastNoteId };
                }
                if (typeof aiIdiomMission !== 'undefined' && aiIdiomMission && aiIdiomMission.w && keepGraded('idiom')) {
                    s.idiom = { wid: aiIdiomMission.w.id, iid: aiIdiomMission.it.iid || null, idiom: aiIdiomMission.it.idiom,
                        key: aiIdiomMission.key, sentence: aiIdiomMission.sentence, review: !!aiIdiomMission.review,
                        hint: !!aiIdiomHintOn, text: boxValue('ai-idiom-input') };
                }
                if (typeof currentQuestionForAnswer !== 'undefined' && currentQuestionForAnswer && keepGraded('question')) {
                    s.question = { q: currentQuestionForAnswer, text: boxValue('question-answer-input') };
                }
                const free = boxValue('ai-free-input-es');
                if (free.trim() && keepGraded('es-ko')) s.esKo = { text: free };
                if (typeof aiRoleplay !== 'undefined' && aiRoleplay && keepGraded('roleplay')) {
                    s.roleplay = { st: aiRoleplay, text: boxValue('ai-rp-input') };
                }
                //   [냐냐 요청] 문법 편집창도 살린다 (2026-10-07) — 저장이 막혀 새로고침할 때 쓴 노트가 날아가면 안 된다.
                //   표 칸은 칠 때마다 상태에 들어가 있고, 글 덩어리·제목·표 제목만 화면에서 읽어 온다 (저장 때와 같은 자리).
                if (typeof grammarEditorState !== 'undefined' && grammarEditorState && isShown('grammar-editor-modal')) {
                    const st = JSON.parse(JSON.stringify(grammarEditorState));
                    const icon = document.getElementById('ge-icon'), title = document.getElementById('ge-title');
                    if (icon) st.icon = icon.value;
                    if (title) st.title = title.value;
                    (st.blocks || []).forEach((b, bi) => {
                        if (b.type === 'text') { const el = document.getElementById('ge-rt-' + bi); if (el) b.html = el.innerHTML; }
                        else if (b.type === 'table') { const c = document.getElementById('ge-cap-' + bi); if (c) b.caption = c.value; }
                    });
                    s.grammarEditor = { state: st, heading: (document.getElementById('grammar-editor-title') || {}).innerText || '' };
                }
                sessionStorage.setItem(RELOAD_STASH_KEY, JSON.stringify(s));
            } catch (e) { console.warn('새로고침 전 맡기기 실패', e); }
        }

        //   window.onload 끝에서 부른다 — 데이터·화면이 다 깔린 뒤에 채워야 덮이지 않는다
        function restoreReloadStash() {
            let s = null;
            try { s = JSON.parse(sessionStorage.getItem(RELOAD_STASH_KEY) || 'null'); sessionStorage.removeItem(RELOAD_STASH_KEY); } catch (e) {}
            if (!s || !s.at || Date.now() - s.at > 10 * 60 * 1000) return;   // 우리가 막 맡긴 것만
            try {
                if (Array.isArray(s.gradedKeys) && typeof aiGradedKeys !== 'undefined') s.gradedKeys.forEach(k => aiGradedKeys.add(k));
                if (s.tab && document.getElementById(`tab-${s.tab}`)) changeTab(s.tab);
                if (s.aiMode && typeof switchAiMode === 'function') switchAiMode(s.aiMode);
                const setBox = (id, v) => { const el = document.getElementById(id); if (el && v) el.value = v; };
                const notes = (typeof getAllGrammarTables === 'function') ? getAllGrammarTables() : [];
                //   ① 그 사이 다른 곳에서 끝냈으면 오늘 차례가 아니다 — 지금 데이터로 다시 잰다
                const stillDue = (id) => notes.some(t => t.id === id) && typeof isGrammarDueToday === 'function' && isGrammarDueToday(id);
                if (s.review && typeof renderGrammarReviewBar === 'function') {
                    const before = (s.review.queue || []).length;
                    grammarReviewQueue = (s.review.queue || []).filter(stillDue);
                    grammarReviewTotal = s.review.total || 0;
                    grammarReviewDone = Math.min(grammarReviewTotal, (s.review.done || 0) + (before - grammarReviewQueue.length));
                    grammarReviewCurrentId = s.review.cur || null;
                    //   지금 칸도 이미 끝났으면 '답을 낸 칸' 으로 — 다음 문법으로만 넘어가게
                    grammarReviewSlotGraded = !!s.review.slotGraded || !(grammarReviewCurrentId && stillDue(grammarReviewCurrentId));
                    grammarReviewLastNoteId = s.review.lastNote || null;
                }
                if (s.koEs && s.koEs.sentence) {
                    aiCurrentKoreanSentence = s.koEs.sentence;
                    aiCurrentGrammarForMission = s.koEs.gid ? (notes.find(t => t.id === s.koEs.gid) || null) : null;
                    aiCurrentGrammarDetailForMission = s.koEs.detail || '';
                    aiMissionReviewGrammarId = (s.koEs.reviewGid && stillDue(s.koEs.reviewGid)) ? s.koEs.reviewGid : null;
                    const h = document.getElementById('ai-mission-korean');
                    if (h) h.innerText = aiCurrentKoreanSentence;
                    setBox('ai-user-input', s.koEs.text);
                }
                if (s.review && typeof renderGrammarReviewBar === 'function') renderGrammarReviewBar();
                if (s.idiom && typeof vocabulary !== 'undefined') {
                    const w = vocabulary.find(v => v.id === s.idiom.wid);
                    const it = w && (w.idioms || []).find(x => x && ((s.idiom.iid && x.iid === s.idiom.iid) || x.idiom === s.idiom.idiom));
                    if (it) {
                        //   ② '오늘 복습' 으로 낸 관용구도 아직 오늘 차례인지 다시 잰다
                        const review = !!s.idiom.review && typeof idiomDueEntries === 'function'
                            && idiomDueEntries().some(e => e.key === s.idiom.key);
                        aiIdiomMission = { w, it, key: s.idiom.key, sentence: s.idiom.sentence, review };
                        const h = document.getElementById('ai-idiom-korean');
                        if (h) h.innerText = s.idiom.sentence;
                        document.getElementById('ai-idiom-review-pill')?.classList.toggle('hidden', !review);
                        aiIdiomHintOn = false;
                        if (s.idiom.hint && typeof toggleIdiomHint === 'function') toggleIdiomHint();
                        setBox('ai-idiom-input', s.idiom.text);
                    }
                }
                if (s.question && s.question.q && s.question.q.question) {
                    currentQuestionForAnswer = s.question.q;
                    if (typeof updateSaveAiQuestionBtn === 'function') updateSaveAiQuestionBtn();
                    const d = document.getElementById('question-display-text');
                    if (d) d.innerText = currentQuestionForAnswer.question;
                    if (typeof markQuestionWords === 'function') markQuestionWords();   // 안 등록 낱말 초록 밑줄
                    const badge = document.getElementById('question-topic-badge');
                    if (badge) badge.innerText = '주제 보기';
                    setBox('question-answer-input', s.question.text);
                }
                if (s.esKo) setBox('ai-free-input-es', s.esKo.text);
                if (s.roleplay && typeof restoreRoleplay === 'function') restoreRoleplay(s.roleplay.st, s.roleplay.text);
                let locked = 0;
                if (s.result && s.result.date === getLocalDateString()) {
                    const box = document.getElementById('ai-feedback-result');
                    const { out, missing } = unpackAiRefs(s.result.refs);
                    //   지워진 단어·노트가 끼어 있으면 점수 줄은 못 잇는다 — 카드 글만 보여준다
                    const ok = !missing && out;
                    aiLastEsKoGrammar = ok ? (out.g || []) : [];
                    aiLastEsKoWords = ok ? (out.w || []) : [];
                    aiLastEsKoIdioms = ok ? (out.i || []) : [];
                    aiZeroAllSnapshot = ok ? (out.zero || null) : null;
                    if (ok) {
                        aiLastSuggest = out.sug || { idioms: [], newWords: [] };
                        aiLastFeedbackForAdd = out.fb || null;
                        _lastAiNoteKey = out.note || null;
                        if (typeof aiScoreNoteKey !== 'undefined') aiScoreNoteKey = _lastAiNoteKey;   // ↺ 하면 그 노트의 정답률 수도 따라가게
                        aiIdiomCands = out.cands || [];
                        aiLastCorrectedText = out.corrected || '';
                        aiResultDate = s.result.date;
                        //   ③ 맡길 때와 점수 모습이 다르면 그 사이 다른 곳에서 바뀐 것 — 그 줄은 ↺ 를 잠근다
                        const lock = (list, fps, fn) => list.forEach((e, i) => { if (e && fps && fps[i] !== fn(e)) { e.locked = true; locked++; } });
                        lock(aiLastEsKoGrammar, s.result.fp.g, fpGrammarEntry);
                        lock(aiLastEsKoWords, s.result.fp.w, fpWordEntry);
                        lock(aiLastEsKoIdioms, s.result.fp.i, fpIdiomEntry);
                    }
                    if (box) {
                        box.innerHTML = s.result.html;
                        box.classList.remove('hidden');
                        if (typeof renderEsKoGrammarRefs === 'function') renderEsKoGrammarRefs();
                        if (typeof renderAiZeroAllBtn === 'function') renderAiZeroAllBtn();
                    }
                }
                if (s.askAi && Array.isArray(s.askAi.msgs) && typeof askAiMessages !== 'undefined') {
                    askAiMessages = s.askAi.msgs;
                    if (typeof renderAskAiThread === 'function') renderAskAiThread();
                    if (s.askAi.open && typeof openAskAi === 'function') openAskAi();
                }
                if (s.grammarEditor && s.grammarEditor.state && typeof renderGrammarEditorFields === 'function') {
                    grammarEditorState = s.grammarEditor.state;
                    geOpenBlocks = {};
                    document.getElementById('grammar-editor-modal').classList.remove('hidden');
                    if (typeof applyGrammarEditorWidth === 'function') applyGrammarEditorWidth();
                    const head = document.getElementById('grammar-editor-title');
                    if (head && s.grammarEditor.heading) head.innerText = s.grammarEditor.heading;
                    renderGrammarEditorFields();
                }
                if (s.koEs || s.idiom || s.question || s.esKo || s.result || s.askAi || s.grammarEditor) {
                    showToast(locked ? `새로고침 전 화면을 살려뒀어요 — 다른 곳에서 바뀐 ${locked}개는 점수를 못 고쳐요` : "새로고침 전 화면을 그대로 살려뒀어요 ✨",
                        locked ? "warning" : "success");
                }
            } catch (e) { console.warn('새로고침 뒤 되살리기 실패', e); }
        }

        //   지금 도는 버전 = index.html 이 붙여준 ?v= (pre-commit 훅이 커밋마다 올린다)
        function runningAppVersion() {
            const el = document.querySelector('script[src*="js/core.js"]');
            const m = el && /[?&]v=(\d+)/.exec(el.getAttribute('src') || '');
            return m ? m[1] : '';
        }
        let _versionCheckedAt = 0;
        async function checkNewAppVersion() {
            if (location.protocol === 'file:' || Date.now() - _versionCheckedAt < 5 * 60 * 1000) return;
            _versionCheckedAt = Date.now();
            const now = runningAppVersion();
            if (!now) return;
            try {
                const res = await fetch(location.pathname + '?vcheck=' + Date.now(), { cache: 'no-store' });
                if (!res.ok) return;
                const m = /js\/core\.js\?v=(\d+)/.exec(await res.text());
                if (m && m[1] !== now) _newVersionSeen = m[1];
            } catch (e) {}
        }

        // [냐냐 요청] 다른 곳에서 저장했을 때만 묻는다 (2026-10-08) — 예전엔 30분 쉬면 바뀐 게 없어도 무조건 떴다.
        //   서버의 저장 번호(savedRev, 몇 글자)만 읽어서 이 창이 아는 번호와 다르면 = 다른 곳이 그 사이 저장한 것.
        //   창으로 돌아올 때 + 보이는 동안 5분마다 잰다. 10분만 다른 컴퓨터에서 공부하고 와도 잡힌다.
        //   ⚠️ 이 창이 올리는 중이면 서버에 내 번호가 먼저 보일 수 있다 → _sendingRev 와 같으면 넘어간다.
        //   ⚠️ 번호를 못 읽으면(연결 문제) 조용히 넘어간다 — 저장 직전 확인이 한 번 더 막는다.
        let _otherSaveSeen = false;
        let _revCheckedAt = 0;
        async function checkServerRev() {
            const path = getFirebaseDataPath();
            const primary = typeof S3 !== 'undefined' && S3.primary;   // [냐냐 결정] 새 저장소면 v3 의 meta/rev 를 본다
            if (!path || (!primary && !_knownRev) || _otherSaveSeen || document.visibilityState !== 'visible') return;
            if (Date.now() - _revCheckedAt < 20 * 1000) return;
            _revCheckedAt = Date.now();
            try {
                const r = await fetch(primary ? getV3DataUrl().replace(/\.json$/, '/meta/rev.json') : revPathOf(path), { cache: 'no-store' });
                if (!r.ok) return;
                const serverRev = await r.json();
                const known = primary ? S3.knownRev : _knownRev, sending = primary ? S3.sendingRev : _sendingRev;
                if (serverRev && serverRev !== known && serverRev !== sending) _otherSaveSeen = true;
            } catch (e) {}
        }

        function askReloadIfDue() {
            if (_reloadAskOpen || reloadWouldInterrupt()) return;
            const other = _otherSaveSeen;
            const fresh = _newVersionSeen && _newVersionSeen !== _newVersionDeclined;
            if (!other && !fresh) return;
            _reloadAskOpen = true;
            const typed = ['ai-user-input', 'ai-free-input-es', 'ai-idiom-input', 'question-answer-input'].some(id => boxValue(id).trim());
            const keep = (typed || isShown('ai-feedback-result')) ? ' 보던 첨삭은 그대로 살려둘게요.' : '';
            const done = () => { _reloadAskOpen = false; _lastActAt = Date.now(); };
            showConfirm(other ? "다른 곳에서 공부한 게 있어요" : "새 버전이 나왔어요",
                (other ? "그대로 쓰면 그쪽 공부를 덮어써요. 최신 데이터를 받아올게요." : "고친 것을 받아오려면 새로고침해 주세요.") + keep,
                () => { done(); hardReloadApp({ quick: true }); },
                //   다른 곳 저장으로 뜬 창은 고를 게 없다 — 보던 것이 다 살아나니 [그냥 쓰기] 를 두지 않는다
                { okLabel: '새로고침', cancelLabel: '그냥 쓰기', okStyle: 'primary', icon: 'info', noEnter: true, hideCancel: other,
                  onCancel: () => { done(); if (fresh) _newVersionDeclined = _newVersionSeen; } });
        }

        function initIdleReload() {
            //   다른 곳 저장을 알아챈 뒤 처음 누른 것은 실행하지 않고 창부터 띄운다 — 옛 데이터로 버튼이 돌면 안 된다.
            //   뒤따르는 click 까지 삼킨다.
            let swallowUntil = 0;
            const onAct = (e) => {
                if (_reloadAskOpen) return;
                if (_otherSaveSeen && !reloadWouldInterrupt()) {
                    if (e.type === 'pointerdown' || e.type === 'keydown' || e.type === 'touchstart') {
                        e.preventDefault(); e.stopPropagation(); swallowUntil = Date.now() + 600;
                    }
                    askReloadIfDue();
                    return;
                }
                _lastActAt = Date.now();
            };
            ['pointerdown', 'keydown', 'wheel', 'touchstart'].forEach(t => document.addEventListener(t, onAct, { capture: true, passive: false }));
            window.addEventListener('scroll', onAct, { passive: true });
            ['mousedown', 'mouseup', 'click'].forEach(t => document.addEventListener(t, (e) => {
                if (Date.now() < swallowUntil) { e.preventDefault(); e.stopPropagation(); }
            }, true));
            //   돌아왔을 때 — 누르기 전에 창이 먼저 떠 있어야 한다
            const onBack = async () => { _revCheckedAt = 0; await checkServerRev(); askReloadIfDue(); await checkNewAppVersion(); askReloadIfDue(); };
            document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') onBack(); });
            window.addEventListener('focus', onBack);
            setInterval(askReloadIfDue, 30 * 1000);
            setInterval(checkServerRev, REV_CHECK_MS);
            setInterval(checkNewAppVersion, 30 * 60 * 1000);
        }

        // ============================================================
        // [냐냐 요청] 머리 줄 제목이 날마다 바뀐다 (2026-09-23) — '¡○○, 냐냐!'
        //   날짜로 고르니 하루 동안은 같고, 폰과 PC 에서도 같은 문구다. 마우스를 올리면 뜻.
        //   ⚠️ 머리 줄 폭 때문에 짧은 표현만 넣는다 (15글자 안쪽). 실제로 외치는 말만.
        //   ⚠️ 앞의 10줄 순서는 바꾸지 말 것 — 9/23 = Poco a poco 부터 하루씩 센다.
        //   냐냐님이 여자라 형용사는 여성형으로 (Tranquila · Bienvenida · Campeona …)
        // ============================================================
        const DAILY_TITLES = [
            ['Poco a poco', '조금씩 조금씩'],
            ['Paso a paso', '한 걸음씩'],
            ['Vamos', '가자!'],
            ['Ánimo', '힘내!'],
            ['Tú puedes', '넌 할 수 있어!'],
            ['Sigue así', '그대로 쭉!'],
            ['Qué bien', '잘하고 있어!'],
            ['Buen día', '좋은 하루!'],
            ['Hola', '안녕!'],
            ['A por ello', '해보자!'],
            ['Genial', '멋져!'],
            ['Buenos días', '좋은 아침!'],
            ['Venga', '자, 힘내!'],
            ['Muy bien', '아주 잘했어!'],
            ['Sin prisa', '서두르지 말고'],
            ['Qué guay', '완전 멋지다! (스페인 말투)'],
            ['Adelante', '앞으로!'],
            ['Bravo', '브라보!'],
            ['No te rindas', '포기하지 마!'],
            ['Buenas', '안녕! (가볍게)'],
            ['Fenomenal', '끝내줘!'],
            ['Otra vez', '한 번 더!'],
            ['Qué ilusión', '설렌다!'],
            ['Tranquila', '괜찮아, 천천히'],
            ['Buen trabajo', '수고했어!'],
            ['Al lío', '바로 시작! (스페인 말투)'],
            ['Estupendo', '훌륭해!'],
            ['Casi lo tienes', '거의 다 왔어!'],
            ['Mucho ánimo', '많이 힘내!'],
            ['Bien hecho', '잘했어!'],
            ['Con calma', '차분하게'],
            ['Perfecto', '완벽해!'],
            ['Una más', '하나만 더!'],
            ['Qué alegría', '기쁘다!'],
            ['Así se hace', '바로 그거야!'],
            ['Buenas tardes', '좋은 오후!'],
            ['A tope', '전력으로!'],
            ['Increíble', '믿을 수 없어!'],
            ['Sin miedo', '겁내지 말고!'],
            ['Eso es', '그거야!'],
            ['Mucha suerte', '행운을 빌어!'],
            ['Qué maravilla', '정말 멋져!'],
            ['Lo lograrás', '해낼 거야!'],
            ['Arriba', '힘내! (위로!)'],
            ['Qué emoción', '두근두근!'],
            ['Despacito', '천천히'],
            ['Eres la mejor', '네가 최고야!'],
            ['Claro que sí', '당연하지!'],
            ['Fuerza', '힘내!'],
            ['Qué orgullo', '자랑스러워!'],
            ['Nunca te rindas', '절대 포기하지 마!'],
            ['Bienvenida', '어서 와!'],
            ['Manos a la obra', '자, 시작하자!'],
            ['Qué crack', '대단해!'],
            ['Ya casi', '거의 다 됐어!'],
            ['Exacto', '정확해!'],
            ['Sonríe', '웃어!'],
            ['Buenas noches', '좋은 밤!'],
            ['Vas genial', '잘하고 있어!'],
            ['Olé', '올레!'],
            ['Cree en ti', '스스로를 믿어!'],
            ['Me encanta', '너무 좋아!'],
            ['Respira', '숨 한번 쉬고!'],
            ['Enhorabuena', '축하해!'],
            ['Cada día mejor', '날마다 더 나아져!'],
            ['Vale', '좋아! (스페인 말투)'],
            ['Qué pasada', '대박! (스페인 말투)'],
            ['A estudiar', '공부하자!'],
            ['Un abrazo', '꼭 안아줄게!'],
            ['Tú sí puedes', '너라면 할 수 있어!'],
            ['Disfruta', '즐겨!'],
            ['Madre mía', '세상에!'],
            ['Con todo', '온 힘을 다해!'],
            ['Mil gracias', '정말 고마워!'],
            ['Brillante', '반짝반짝!'],
            ['Sin parar', '멈추지 말고!'],
            ['Qué bonito', '예쁘다!'],
            ['Confía en ti', '너를 믿어!'],
            ['Por supuesto', '물론이지!'],
            ['Campeona', '챔피언!'],
            ['Vas muy bien', '아주 잘하고 있어!'],
            ['Guau', '와!'],
            ['Eres capaz', '넌 해낼 수 있어!'],
            ['Buen finde', '좋은 주말! (주말 줄임말)'],
            ['Felicidades', '축하해요!'],
            ['Dale', '가보자! (중남미 말투)'],
            ['Qué lista', '똑똑하다!'],
            ['Nos vemos', '또 봐!'],
            ['Viva', '만세!'],
            ['Buenísimo', '최고야!'],
            ['Pura vida', '인생 최고! (코스타리카 인사)'],
            ['Maravillosa', '멋져!'],
            ['Sí se puede', '할 수 있다! (응원 구호)'],
            ['Hasta mañana', '내일 봐!'],
            ['Chévere', '멋져! (중남미 말투)'],
            ['Qué fuerte', '대박!'],
            ['Salud', '건배!'],
            ['Qué padre', '멋지다! (멕시코 말투)'],
            ['Échale ganas', '힘내! (멕시코 말투)'],
            ['Buena onda', '좋은 기운! (중남미 말투)'],
            ['Un besito', '쪽!'],
            ['Hasta luego', '이따 봐!'],
            ['Aprende jugando', '놀면서 배우자!'],
            ['Buen provecho', '맛있게 먹어!'],
            ['A darle', '가보자!'],
            ['Gracias', '고마워!'],
            ['Te quiero', '사랑해!'],
            ['De nada', '천만에!'],
            ['Tú lo vales', '넌 그만한 가치가 있어!'],
            ['Qué maja', '착하다! (스페인 말투)'],
            ['Otro día más', '오늘도 하루 더!']
        ];
        //   [냐냐 요청] 글꼴도 날마다 바뀐다 (2026-09-23) — 손글씨 간판 넷 + 세로형·통통 넷.
        //   문구(111개)와 따로 돌아서 조합이 매일 달라진다. 크기는 글꼴마다 눈으로 맞췄다.
        //   ⚠️ 모두 영어·스페인어 글꼴이라 이름은 'Ñaña' 로 쓴다 — 한글을 섞으면 다른 글꼴로 대신 그려져 깨져 보였다.
        //   세로형 둘은 얇게 해달라고 하셔서 Bebas Neue·Anton(굵기가 하나뿐) 대신 Oswald·Antonio 300.
        const DAILY_TITLE_FONTS = [
            { family: "'Lobster', cursive", size: 24 },
            { family: "'Pacifico', cursive", size: 21 },
            { family: "'Kaushan Script', cursive", size: 23 },
            { family: "'Leckerli One', cursive", size: 22 },
            { family: "'Oswald', sans-serif", size: 25, weight: 300, upper: true, spacing: '.04em' },
            { family: "'Antonio', sans-serif", size: 25, weight: 300, upper: true, spacing: '.03em' },
            { family: "'Shrikhand', cursive", size: 21 },
            { family: "'Chewy', cursive", size: 25 }
        ];
        function renderDailyTitle() {
            const el = document.getElementById('app-title');
            if (!el) return;
            const [y, m, d] = getLocalDateString().split('-').map(Number);
            //   2026-09-23(처음 단 날)을 목록 첫 줄(Poco a poco)로 잡고 하루에 한 줄씩
            const dayNo = Math.floor((Date.UTC(y, m - 1, d) - Date.UTC(2026, 8, 23)) / 86400000);
            const pick = (list) => list[((dayNo % list.length) + list.length) % list.length];
            const [es, ko] = pick(DAILY_TITLES);
            const f = pick(DAILY_TITLE_FONTS);
            el.innerHTML = `<span class="text-[#D85A30]">¡${escapeHtml(es)},</span> <span class="text-[#534AB7]">Ñaña!</span>`;
            el.style.fontFamily = f.family;
            el.style.fontSize = f.size + 'px';
            el.style.fontWeight = f.weight || 400;
            el.style.textTransform = f.upper ? 'uppercase' : 'none';
            el.style.letterSpacing = f.spacing || 'normal';
            el.dataset.meaning = ko;
            el.dataset.baseSize = f.size;
            fitDailyTitle();
        }
        //   [폰] 긴 제목이 ⚙ 단추 밑으로 들어가 잘렸다 (2026-10-31, '☰ 메뉴' 로 단추가 넓어지며 더 심해짐) — 자리에 맞게 글씨를 줄인다.
        //   글꼴이 늦게 받아지면 폭이 달라지니 글꼴이 다 온 뒤에도, 화면 폭이 바뀔 때도 다시 잰다.
        function fitDailyTitle() {
            const el = document.getElementById('app-title');
            const gear = document.getElementById('settings-menu-btn');
            if (!el || !gear) return;
            const base = Number(el.dataset.baseSize) || 24;
            el.style.fontSize = base + 'px';
            const a = el.getBoundingClientRect();
            const room = gear.getBoundingClientRect().left - a.left - 8;
            if (room > 0 && a.width > room) el.style.fontSize = Math.max(12, Math.floor(base * room / a.width * 10) / 10) + 'px';
        }
        if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitDailyTitle);
        window.addEventListener('resize', fitDailyTitle);
        //   [냐냐 요청] 제목을 누르면 뜻이 제목 밑 말풍선으로 2초쯤 (2026-10-13).
        //   예전엔 마우스를 올리고 1초 기다려야 나오는 title 풍선이었다 — 기다려야 하는 줄 모르셨고 폰에선 아예 안 나왔다.
        //   그 title 풍선은 없앴다 (냐냐님 요청).
        function showTitleMeaning() {
            const el = document.getElementById('app-title');
            if (!el || !el.dataset.meaning) return;
            let b = document.getElementById('title-meaning');
            if (!b) {
                b = document.createElement('div');
                b.id = 'title-meaning';
                b.className = 'fixed z-[80] px-2.5 py-1 rounded-lg bg-slate-800 text-white text-xs font-bold shadow-lg pointer-events-none whitespace-nowrap transition-opacity duration-200';
                document.body.appendChild(b);
            }
            b.textContent = el.dataset.meaning;
            const r = el.getBoundingClientRect();
            b.style.opacity = '1';
            b.style.top = (r.bottom + 6) + 'px';
            const w = b.offsetWidth;
            b.style.left = Math.max(8, Math.min(window.innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + 'px';
            clearTimeout(b._hideTimer);
            b._hideTimer = setTimeout(() => { b.style.opacity = '0'; }, 2000);
        }
        renderDailyTitle();
        //   켜둔 채로 날짜가 넘어가면 다시 보러 왔을 때 바꾼다
        document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') renderDailyTitle(); });

        function logoClicked() {
            triggerPunchLogo();
            setTimeout(hardReloadApp, 180);   // 펀치 효과를 잠깐 보여주고 새로고침
        }

        function updateStats() {
            const total = vocabulary.length;
            const mastered = vocabulary.filter(w => w.mastered).length;
            const weak = vocabulary.filter(w => w.weak).length;
            const grammarTotal = (typeof getGrammarTotalCount === 'function') ? getGrammarTotalCount() : 0;
            const grammarMastered = (typeof getGrammarMasteredCount === 'function') ? getGrammarMasteredCount() : 0;
            // [냐냐 요청] 문법표 약점 개수도 헤더에 (약점 + 치명적 약점)
            const grammarWeak = (typeof getAllGrammarTables === 'function' && typeof getGrammarGrade === 'function')
                ? getAllGrammarTables().filter(t => ['weak', 'critical'].includes(getGrammarGrade(t.id))).length
                : 0;

            //   [냐냐 요청] 관용구도 머리 줄에 (2026-09-23) — 등급으로 센다 (일지 스냅샷과 같은 셈)
            let idiomTotal = 0, idiomMastered = 0, idiomWeak = 0;
            if (typeof wordIdiomList === 'function' && typeof getIdiomGrade === 'function') {
                vocabulary.forEach(w => wordIdiomList(w).forEach(it => {
                    if (!it || !it.idiom) return;
                    idiomTotal++;
                    const g = getIdiomGrade(w.id, it.iid || it.idiom);
                    if (g === 'mastered' || g === 'perfect') idiomMastered++;
                    else if (g === 'weak' || g === 'critical') idiomWeak++;
                }));
            }

            //   숫자만 적고, 무슨 숫자인지는 마우스를 올리면 뜬다 ('단어 마스터 158개')
            const setTxt = (id, val) => {
                const el = document.getElementById(id);
                if (!el) return;
                el.innerText = val;
                const btn = el.closest('[data-stat-name]');
                if (btn) btn.title = `${btn.dataset.statName} ${val}개 — 눌러서 보기`;
            };
            setTxt('header-total-vocab', total);
            setTxt('header-mastered-vocab', mastered);
            setTxt('header-weak-vocab', weak);
            setTxt('header-total-idiom', idiomTotal);
            setTxt('header-mastered-idiom', idiomMastered);
            setTxt('header-weak-idiom', idiomWeak);
            setTxt('header-total-grammar', grammarTotal);
            setTxt('header-mastered-grammar', grammarMastered);
            setTxt('header-weak-grammar', grammarWeak);
            // 모바일 핵심 통계
            setTxt('header-total-vocab-m', `${total}`);
            setTxt('header-mastered-vocab-m', `${mastered}`);
            // [냐냐 요청] 헤더 '오늘의 복습' 배너도 함께 갱신
            if (typeof renderTodayReview === 'function') renderTodayReview();
        }
