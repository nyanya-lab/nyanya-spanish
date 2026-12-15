// [냐냐 PATCH] 악센트 제거 (á→a, ó→o, ñ→n 등) — 검색 시 악센트 무시용
        function stripAccents(str) {
            return (str || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
        }

        // [냐냐 PATCH] 입력창 전체 지우기 (X 버튼)
        function clearInputField(id) {
            const el = document.getElementById(id);
            if (el) { el.value = ''; el.focus(); }
        }

        // [냐냐 요청] 철자가 같고 품사가 다른 낱말(futuro 명사/형용사, presente, derecho…)을
        //   등록할 때, 품사를 먼저 골라두면 AI 추천이 그 품사의 뜻으로 채워준다 (2026-09-09).
        //   새 단어의 품사 칸은 **비워둔 채로 시작한다** — 기본값이 '명사' 이던 때는 안 고른 것과
        //   일부러 명사로 고른 것을 가릴 수가 없었다. 비어 있으면 AI 가 알아서 고르고,
        //   골라뒀으면 그 품사로만 채운다. 수정 모드는 이미 품사가 있으니 저절로 '고른 것' 이 된다.
        function pickedPosValue() {
            const el = document.getElementById('input-pos');
            return el ? el.value : '';
        }

        function togglePosFields() {
            const pos = document.getElementById('input-pos').value;
            const nounDetails = document.getElementById('field-noun-details');
            const verbConjugations = document.getElementById('field-verb-conjugations');
            const adjDetails = document.getElementById('field-adj-details');

            if (pos === 'noun') {
                nounDetails.classList.remove('hidden');
                verbConjugations.classList.add('hidden');
                adjDetails.classList.add('hidden');
            } else if (pos === 'verb') {
                nounDetails.classList.add('hidden');
                verbConjugations.classList.remove('hidden');
                adjDetails.classList.add('hidden');
            } else if (pos === 'adjective') {
                nounDetails.classList.add('hidden');
                verbConjugations.classList.add('hidden');
                adjDetails.classList.remove('hidden');
            } else {
                nounDetails.classList.add('hidden');
                verbConjugations.classList.add('hidden');
                adjDetails.classList.add('hidden');
            }
        }

        // [냐냐 PATCH] 동사 시제: 관용구처럼 '시제 블록'을 +/− 로 추가/삭제.
        //   각 블록 = 시제종류 select + 규칙/불규칙 select + 불규칙유형 select + AI추천 + 삭제 + 입력칸(6인칭 또는 현재분사 1칸)
        const CONJ_PERSON_KEYS = ['yo','tu','el','nos','vos','ellos'];
        const CONJ_PERSON_LABELS = ['yo (나)','tú (너)','él/ella','nosotros','vosotros','ellos/ellas'];
        const SINGLE_TENSES = ['gerundio', 'participio']; // 6인칭이 아니라 1칸만 있는 특수 시제
        // 시제 종류 (틀 — 나중에 자유롭게 추가/수정 가능)
        const TENSE_TYPE_OPTIONS = [
            { key: 'presente', label: '직설법 현재' },
            { key: 'indefinido', label: '직설법 부정과거' },
            { key: 'imperfecto', label: '직설법 불완료과거' },
            { key: 'futuro', label: '직설법 미래' },
            { key: 'condicional', label: '조건법' },
            { key: 'subjPresente', label: '접속법 현재' },
            { key: 'subjImperfecto', label: '접속법 불완료과거' },
            { key: 'imperativo', label: '명령법' },
            { key: 'gerundio', label: '현재분사 (gerundio · 1칸)' },
            { key: 'participio', label: '과거분사 (participio · 1칸)' },
            // [냐냐 요청] 현재진행은 넣지 않는다 — estar+현재분사라 새로 볼 게 없고,
            //   조회 화면에서도 퀴즈에서도 자리만 차지했다.
        ];
        // 불규칙 유형 (틀 — 학습하며 나중에 채우기)
        //   [냐냐 결정] '악센트 변형' 새로 (2026-10-26) — envío · continúo · me reúno 처럼 강세 부호만 붙는 것.
        //     9월엔 '규칙' 으로 두기로 했는데, 부호를 빼먹기 쉬워서 불규칙으로 표시하기로 바꿨다. 칸은 yo·tú·él·ellos.
        const IRREGULAR_TYPE_OPTIONS = ['none','1인칭','e ➡️ ie','o ➡️ ue','e ➡️ i','u ➡️ ue','악센트 변형','완전 불규칙','1인칭 및 e ➡️ ie','1인칭 및 e ➡️ i','1인칭 및 o ➡️ ue','기타 변형'];
        // [냐냐 요청] 현재분사는 불규칙 갈래가 현재시제와 아예 달라서 목록을 따로 쓴다.
        //   e➡️i: pedir→pidiendo · decir→diciendo · reír→riendo
        //   o➡️u: dormir→durmiendo · poder→pudiendo
        //   -yendo: 어간이 모음으로 끝남 (leer→leyendo · oír→oyendo · ir→yendo)
        // [냐냐 요청] 과거분사는 현재분사처럼 '어간이 이렇게 바뀐다' 는 갈래가 없다.
        //   -to(abierto·escrito·puesto) 와 -cho(dicho·hecho) 로 나눠봤지만 외울 때 도움이 안 돼서
        //   갈래를 둘로 줄였다 — 그냥 '불규칙' 과, 규칙형·불규칙형을 둘 다 쓰는 것.
        //   (imprimir→imprimido/impreso, freír→freído/frito 처럼 두 꼴이 다 살아 있는 동사)
        // [냐냐 요청] 부정과거도 제 갈래를 쓴다 (2026-10-07) — 현재시제 목록(e➡️ie·o➡️ue)과 아예 다르다.
        //   냐냐님이 배운 그대로: 1인칭 단수만(-car·-zar·-gar 철자) · 3인칭 단·복수만(e➡️i·o➡️u·i➡️y) · 모든 인칭(-ducir ➡️ -uj-) · 완전 불규칙.
        //   car·zar·gar 는 따로 나눴다 (냐냐님 — 어느 철자로 바뀌는지가 외울 거리라서).
        const IRREGULAR_TYPES_BY_TENSE = {
            gerundio: ['none', 'e ➡️ i', 'o ➡️ u', '-yendo', '기타 변형'],
            participio: ['none', '불규칙', '두 꼴 다 씀'],
            //   [냐냐 요청] 불완료과거는 갈래가 없다 — 불규칙은 ser · ir · ver 셋뿐 (2026-10-22). 규칙 / 불규칙만.
            imperfecto: ['none', '불규칙'],
            indefinido: ['none', '1인칭 -car ➡️ -qué', '1인칭 -zar ➡️ -cé', '1인칭 -gar ➡️ -gué',
                         '3인칭 e ➡️ i', '3인칭 o ➡️ u', '3인칭 i ➡️ y', '-ducir ➡️ -uj-', '완전 불규칙'],
            //   [냐냐 요청] 미래는 선생님 정리본(0029)대로 어간 갈래 셋 (2026-12-14) — 어미는 늘 규칙과 같다.
            //   예전엔 이 줄이 없어서 현재시제 갈래(e➡️ie …)가 떴다. 조건법도 어간이 같아서 같이 쓴다.
            futuro: ['none', '-br-', '-dr-', '완전 불규칙'],
            condicional: ['none', '-br-', '-dr-', '완전 불규칙'],
        };
        const FUTURO_TYPE_GUIDE = `Irregularity types for the future / conditional (only the stem changes, endings stay regular):
- "-br-" = haber→habr-, saber→sabr-, caber→cabr-
- "-dr-" = poder→podr-, poner→pondr-, salir→saldr-, tener→tendr-, valer→valdr-, venir→vendr- (and compounds: detener, componer, convenir…)
- "완전 불규칙" = decir→dir-, hacer→har-, querer→querr- (and compounds: deshacer, contradecir…)
- "none" = infinitive + endings (hablaré, comeré, viviré; oír→oiré)`;
        const INDEFINIDO_TYPE_GUIDE = `Irregularity types for the pretérito indefinido (pick the FIRST that fits):
- "1인칭 -car ➡️ -qué" = only yo changes spelling: buscar→busqué, tocar→toqué, sacar→saqué
- "1인칭 -zar ➡️ -cé" = only yo: empezar→empecé, almorzar→almorcé, cruzar→crucé
- "1인칭 -gar ➡️ -gué" = only yo: llegar→llegué, pagar→pagué, jugar→jugué
- "3인칭 e ➡️ i" = stem e→i only in él/ellos: pedir→pidió/pidieron, sentir→sintió, servir→sirvió
- "3인칭 o ➡️ u" = stem o→u only in él/ellos: dormir→durmió/durmieron, morir→murió
- "3인칭 i ➡️ y" = unstressed i→y only in él/ellos (stem ends in a vowel): leer→leyó/leyeron, creer→creyó, oír→oyó, construir→construyó
- "-ducir ➡️ -uj-" = every person takes -uj- with no written accent and 3rd plural -eron: conducir→conduje/condujo/condujeron, traducir→traduje
- "완전 불규칙" = irregular stem in every person (strong preterite or fully irregular): tener→tuve, estar→estuve, poder→pude, poner→puse, hacer→hice, venir→vine, decir→dije, querer→quise, saber→supe, ser/ir→fui, dar→di, ver→vi
- "none" = fully regular (hablar→hablé, comer→comí, vivir→viví)`;
        function irregularTypesFor(tense) { return IRREGULAR_TYPES_BY_TENSE[tense] || IRREGULAR_TYPE_OPTIONS; }
        function irrOptionsHtml(tense, cur) {
            const list = irregularTypesFor(tense);
            const val = list.includes(cur) ? cur : 'none';
            return list.map(o => `<option value="${o}" ${o === val ? 'selected' : ''}>${o === 'none' ? '- 형태 -' : o}</option>`).join('');
        }

        // [냐냐 요청] AI에게 활용을 물어볼 때 공통으로 붙이는 규칙 (블록별 추천 + 일괄 추가가 같이 씀)
        //   ⚠️ 재귀동사는 단어장이 재귀대명사를 포함해서 저장한다 (secarse → "me seco").
        //      현재분사도 같은 규칙으로 대명사를 붙인 형태여야 한다 (secarse → "secándose").
        const REFLEXIVE_RULE = `If the infinitive ends in -se it is REFLEXIVE and the reflexive pronoun MUST be kept:
- conjugated tenses put the pronoun before the verb (secarse → "me seco / te secas / se seca / nos secamos / os secáis / se secan", levantarse → "me levanto")
- the gerundio attaches it to the end with the written accent (secarse → "secándose", levantarse → "levantándose", dormirse → "durmiéndose", irse → "yéndose")
Never drop the pronoun for a reflexive verb.`;
        // [냐냐 요청] 과거분사는 재귀대명사를 붙이지 않는다. 대명사는 haber 앞에 간다
        //   (levantarse → "me he levantado", 분사 자체는 "levantado").
        //   현재분사(secándose)와 반대라서 따로 못박아 둔다.
        const PARTICIPIO_RULE_PROMPT = `You are a precise Spanish conjugation engine (standard peninsular Spanish).
For each verb give its participio (과거분사 / past participle) with correct accents, and classify it as EXACTLY one of:
- "none" = regular: -ar → -ado, -er/-ir → -ido (hablar→hablado, comer→comido, vivir→vivido; note the accent in leer→leído, oír→oído, traer→traído — those still count as regular)
- "불규칙" = any irregular participle, including a compound that inherits one (abrir→abierto, escribir→escrito, poner→puesto, ver→visto, volver→vuelto, romper→roto, morir→muerto, decir→dicho, hacer→hecho, descubrir→descubierto, componer→compuesto, devolver→devuelto)
- "두 꼴 다 씀" = a regular AND an irregular participle are both in use (imprimir→imprimido/impreso, freír→freído/frito, proveer→proveído/provisto); give the one used with haber first
⚠️ The participio NEVER carries the reflexive pronoun — levantarse → "levantado", not "levantadose" (the pronoun goes before haber: "me he levantado").
Give the masculine singular form. Never add "haber".`;
        const GERUNDIO_IRREGULAR_ENUM = IRREGULAR_TYPES_BY_TENSE.gerundio;
        const GERUNDIO_RULE_PROMPT = `You are a precise Spanish conjugation engine (standard peninsular Spanish).
For each verb give its gerundio (현재분사 / present participle) with correct accents, and classify the irregularity as EXACTLY one of:
- "none" = regular: -ar → -ando, -er/-ir → -iendo (hablar→hablando, comer→comiendo, vivir→viviendo)
- "e ➡️ i" = stem e becomes i (pedir→pidiendo, decir→diciendo, venir→viniendo, sentir→sintiendo, seguir→siguiendo, reír→riendo)
- "o ➡️ u" = stem o becomes u (dormir→durmiendo, morir→muriendo, poder→pudiendo)
- "-yendo" = stem ends in a vowel so the ending becomes -yendo (leer→leyendo, oír→oyendo, traer→trayendo, construir→construyendo, ir→yendo)
- "기타 변형" = none of the above fits
${REFLEXIVE_RULE}
Never add "estar".`;
        // 시제별 프롬프트 — 현재분사만 갈래 설명이 따로 있고, 나머지는 공통 틀을 쓴다
        function tenseRulePrompt(tense) {
            if (tense === 'gerundio') return GERUNDIO_RULE_PROMPT;
            if (tense === 'participio') return PARTICIPIO_RULE_PROMPT;
            const o = TENSE_TYPE_OPTIONS.find(t => t.key === tense);
            const label = o ? o.label : tense;
            return `You are a precise Spanish conjugation engine (standard peninsular Spanish).
Conjugate each verb in this tense: ${label} (internal key: ${tense}), all 6 persons, with correct accents.
"vos" means the Spanish 2nd person plural vosotros (-áis/-éis/-ís) — NEVER Argentinian voseo (-ás/-és).
${REFLEXIVE_RULE}
Also classify the irregularity as EXACTLY one of: ${irregularTypesFor(tense).map(t => `"${t}"`).join(', ')} ("none" = fully regular).${tense === 'indefinido' ? '\n' + INDEFINIDO_TYPE_GUIDE : ''}${(tense === 'futuro' || tense === 'condicional') ? '\n' + FUTURO_TYPE_GUIDE : ''}`;
        }
        // ============================================================
        // [냐냐 결정] 단어 등록 AI 추천 — 활용표는 시제 하나씩 따로 묻는다 (2026-10-12).
        //   통째 요청과 **동시에** 출발시켜서 기다림은 늘지 않는다. 동사처럼 보일 때만 (-ar/-er/-ir(se) 한 낱말, 품사를 동사로 골랐거나 안 골랐을 때).
        //   표가 깨졌는지는 코드로 본다 — 여섯 칸이 다 차고, 칸마다 글자만 세 낱말 이내.
        //   따로 받은 표가 멀쩡하면 그걸 쓰고, 못 받았으면 통째 답의 표, 둘 다 깨졌으면 그 시제만 3.1 로 다시.
        // ============================================================
        const FOCUS_CONJ_TENSES = ['presente', 'indefinido'];
        function looksLikeVerbInput(raw, pickedPos) {
            if (pickedPos && pickedPos !== 'verb') return false;
            return /^[a-záéíóúüñ]+(ar|er|ir|ír)(se)?$/i.test(String(raw || '').trim());
        }
        function focusedConjAsk(verb, tense, model) {
            const props = {};
            CONJ_PERSON_KEYS.forEach(k => { props[k] = { type: "STRING" }; });
            props.irregular = { type: "STRING", enum: irregularTypesFor(tense) };
            const keys = CONJ_PERSON_KEYS.concat(['irregular']);
            const schema = { type: "OBJECT", properties: props, required: keys, propertyOrdering: keys };
            return callGemini(`${tenseRulePrompt(tense)}\n\nVerb: "${verb}". Return JSON: {"yo","tu","el","nos","vos","ellos","irregular"}`,
                'Return ONLY JSON.', schema, 'minimal', model).then(t => extractAndParseJson(t));
        }
        function startFocusedConjAsks(raw, pickedPos) {
            if (!looksLikeVerbInput(raw, pickedPos)) return null;
            const out = {};
            FOCUS_CONJ_TENSES.forEach(t => { out[t] = focusedConjAsk(String(raw).trim(), t, GEMINI_MODEL_GRADE).catch(() => null); });
            return out;
        }
        function conjTableOk(c) {
            return !!c && CONJ_PERSON_KEYS.every(k => {
                const v = String(c[k] || '').trim();
                return !!v && v.split(/\s+/).length <= 3 && /^[a-záéíóúüñ ]+$/i.test(v);
            });
        }
        //   먼저 온 멀쩡한 답 (JSON 으로 읽히는 것). 둘 다 실패하면 마지막 오류를 던진다.
        //   [냐냐 지적] "아직 돌고 있어" — 103초 (2026-11-10). 그때 3.1 은 503(high demand)만 11초씩 끌다 내고
        //   다시 시도를 거듭했고, 3.5 Lite 는 30초를 넘겨 끊겼다. 같은 때 3.5 Flash 는 2초.
        //   WORD_SUGGEST_BACKUP_MS 안에 답이 없거나 둘 다 실패하면 3.5 Flash 도 같이 건다 (먼저 온 것).
        //   3.5 Flash 는 첨삭 경주와 하루 한도를 같이 써서 늦을 때만 — 한도에 걸린 날은 첨삭처럼 건너뛴다.
        const WORD_SUGGEST_BACKUP_MS = 12000;
        const WORD_SUGGEST_BACKUP_MODEL = 'gemini-3.5-flash';
        function wordSuggestRace(prompt, system, schema) {
            //   [냐냐 지적] "130초 돌파" (2026-11-24) — 3.5 Lite '10분 건너뛰기' 가 켜져 있으면 3.1 하나만 물었고, 그 3.1 엔 시간 제한이 없었다.
            //   3.1 이 늘어지고 받침(3.5 Flash)마저 하루 한도(429)면 끝없이 기다렸다. 경주라서 둘 다 물어도 기다림은 안 는다 —
            //   건너뛰기 표시는 보지 않고 둘 다 30초 제한을 건다. 둘 다 못 받으면 오프라인 추측으로 넘어간다.
            const tries = [
                callGeminiRaw(prompt, system, schema, 'minimal', GEMINI_MODEL_GRADE, 30000, true),
                callGeminiRaw(prompt, system, schema, 'minimal', GEMINI_MODEL_FLASH_LITE, 30000)
            ];
            return new Promise((resolve, reject) => {
                let left = 0, done = false, lastErr = null, backupOn = false, timer = null;
                const finish = () => { done = true; clearTimeout(timer); };
                const lose = (e) => {
                    if (e) lastErr = e;
                    if (done || --left > 0) return;
                    if (!backupOn) startBackup();
                    if (left <= 0) { finish(); reject(lastErr || new Error('빈 답')); }
                };
                const run = (p) => {
                    left++;
                    p.then(t => {
                        if (done) return;
                        if (extractAndParseJson(t)) { finish(); resolve(t); } else lose(null);
                    }).catch(lose);
                };
                const startBackup = () => {
                    if (backupOn || done) return;
                    backupOn = true;
                    const blocked = (typeof essayBlocks === 'function') && essayBlocks()[WORD_SUGGEST_BACKUP_MODEL] > Date.now();
                    if (blocked) return;
                    console.warn(`단어 추천: 답이 늦어 ${WORD_SUGGEST_BACKUP_MODEL} 도 같이 묻습니다`);
                    //   503 이면 다시 시도한다 (30초 안에서) — 재보니 3.5 Flash 도 한 번 503 을 내고 바로 다음엔 3초에 답했다
                    run(callGeminiRaw(prompt, system, schema, 'low', WORD_SUGGEST_BACKUP_MODEL, 30000)
                        .catch(e => { if (e && e.status === 429 && typeof blockEssayModel === 'function') blockEssayModel(WORD_SUGGEST_BACKUP_MODEL, e); throw e; }));
                };
                tries.forEach(run);
                timer = setTimeout(startBackup, WORD_SUGGEST_BACKUP_MS);
            });
        }
        //   [냐냐 지적] 따로 묻는 활용표에 시간 제한이 없어서, 3.5 가 늘어지면 본 답이 와도 그걸 끝없이 기다렸다 (2026-10-22, 1분).
        //   본 답이 온 뒤로는 최대 FOCUS_WAIT_MS 만 더 기다리고, 그때까지 안 오면 본 답의 표를 쓴다.
        const FOCUS_WAIT_MS = 2500;
        async function mergeFocusedConj(result, raw, asks) {
            const cap = new Promise(r => setTimeout(() => r(null), FOCUS_WAIT_MS));   // 두 시제가 같은 2.5초를 나눠 쓴다
            for (const t of FOCUS_CONJ_TENSES) {
                let got = asks ? await Promise.race([asks[t], cap]) : null;
                const mainTable = t === 'presente' ? result.conjugations : result.indefinido;
                if (!conjTableOk(got) && !conjTableOk(mainTable)) {
                    //   둘 다 깨졌을 때만 3.1 로 한 번 더 — 이것도 10초를 넘기면 그 시제는 비워 둔다
                    try { got = await Promise.race([focusedConjAsk(String(raw).trim(), t, GEMINI_MODEL_FLASH_LITE), new Promise(r => setTimeout(() => r(null), 10000))]); } catch (e) { got = null; }
                }
                if (!conjTableOk(got)) continue;   // 따로 받은 게 없으면 통째 답 그대로
                const table = {};
                CONJ_PERSON_KEYS.forEach(k => { table[k] = String(got[k]).trim(); });
                if (t === 'presente') {
                    result.conjugations = table;
                    if (IRREGULAR_TYPE_OPTIONS.includes(got.irregular)) {   // 갈래는 뒤에서 형태로 다시 잰다 (classifyPresentIrregular)
                        result.verbClass = got.irregular === 'none' ? 'regular' : 'irregular';
                        result.irregularType = got.irregular;
                    }
                } else {
                    const irr = irregularTypesFor('indefinido').includes(got.irregular) ? got.irregular : ((result.indefinido || {}).irregular || 'none');
                    result.indefinido = Object.assign(table, { irregular: irr });
                }
            }
        }

        // AI가 준 불규칙 갈래를 블록 콤보박스에 반영 (사용자가 이미 불규칙으로 지정해 뒀으면 건드리지 않음)
        // [냐냐 지적] 1칸짜리 시제가 둘(현재분사·과거분사)이 되면서 시제별 갈래를 봐야 한다.
        //   예전엔 현재분사 목록으로만 검사해서 과거분사의 '불규칙' 이 걸러졌다.
        function applySingleTenseIrregular(block, tense, type) {
            if (!type || !irregularTypesFor(tense).includes(type) || type === 'none') return;
            const cls = block.querySelector('.conj-block-class');
            const irr = block.querySelector('.conj-block-irr');
            if (!cls || !irr || cls.value === 'irregular') return;
            cls.value = 'irregular';
            irr.disabled = false;
            irr.value = type;
            paintTenseBlock(block);
        }

        function isSingleTense(t) { return SINGLE_TENSES.includes(t); }

        function hasConjValues(c) { return !!(c && (c.yo || c.tu || c.el || c.nos || c.vos || c.ellos || c.form)); }
        // 단어의 한 시제 변형을 얻는다 (구버전 conjugations = 현재시제 호환)
        function getTenseConj(word, key) {
            if (!word) return null;
            const byTense = word.conjugationsByTense || {};
            let c = byTense[key];
            if (!hasConjValues(c) && key === 'presente') c = word.conjugations;
            return hasConjValues(c) ? c : null;
        }
        // 표시·출제에 쓸 시제 키 목록, 등록 폼 순서대로
        function listTenseKeys(word) {
            return TENSE_TYPE_OPTIONS.map(o => o.key).filter(k => hasConjValues(getTenseConj(word, k)));
        }

        // ============================================================
        // [냐냐 요청] 시제가 비어 있는 동사를 단어장 맨 위에서 알려준다 (2026-09-08).
        //   시제가 비면 첨삭이 그 활용형을 못 알아본다 — 'puedo' 를 poder 의 꼴로 못 보고
        //   '아직 단어장에 없어요' 에 새 낱말로 띄웠다. 왜 종종 비는지는 아직 모른다.
        //   ⚠️ 내가 쓰는 시제만 본다. 시제는 열 가지라 다 채우라고 하면 알림이 영영 안 없어진다.
        //      '동사 과반이 채워둔 시제' 를 내가 쓰는 시제로 본다 — 새 시제를 배워 채워 나가면
        //      절반을 넘는 순간부터 저절로 낀다. 목록을 손으로 관리할 필요가 없다.
        //      (동사가 몇 개 없을 때 아무 시제나 끼지 않게 최소 개수도 같이 본다)
        const TENSE_ALERT_MIN_VERBS = 3;
        let tenseAlertHidden = false;   // 이번에 켜둔 동안만 접어둔다 — 저장하지 않는다
        function tenseGapSummary() {
            if (typeof vocabulary === 'undefined') return { rows: [], verbs: 0 };
            const verbs = vocabulary.filter(v => v && v.pos === 'verb');
            const rows = [];
            if (verbs.length < TENSE_ALERT_MIN_VERBS) return { rows, verbs: verbs.length };
            TENSE_TYPE_OPTIONS.forEach(o => {
                const have = verbs.filter(v => getTenseConj(v, o.key)).length;
                if (have < TENSE_ALERT_MIN_VERBS || have * 2 <= verbs.length) return;   // 안 쓰는 시제
                const miss = verbs.length - have;
                //   칩에는 짧은 이름을 쓴다 ('과거분사 (participio · 1칸)' → '과거분사')
                if (miss > 0) rows.push({ key: o.key, label: o.label.replace(/\s*\(.*\)\s*$/, ''), miss });
            });
            rows.sort((a, b) => b.miss - a.miss);
            return { rows, verbs: verbs.length };
        }
        function hideTenseGapAlert() { tenseAlertHidden = true; renderTenseGapAlert(); }
        function renderTenseGapAlert() {
            const box = document.getElementById('vocab-tense-alert');
            if (!box) return;
            const { rows, verbs } = tenseGapSummary();
            if (tenseAlertHidden || !rows.length) { box.classList.add('hidden'); box.innerHTML = ''; return; }
            const chip = (r) => `<button type="button" onclick="openBulkConj('${escapeAttr(r.key)}')"
                title="${escapeAttr(r.label)} 비어 있는 ${r.miss}개를 AI로 채워요"
                class="px-2.5 py-1 rounded-xl bg-white hover:bg-amber-100 border border-amber-200 text-[11px] font-bold text-amber-800 transition-all active:scale-95">
                ${escapeHtml(r.label)} <b class="text-amber-600">${r.miss}개</b></button>`;
            box.classList.remove('hidden');
            box.innerHTML = `
                <div class="bg-amber-50 border border-amber-200 rounded-2xl px-4 py-3 mb-2 flex items-start gap-3">
                    <span class="text-base leading-none mt-0.5 shrink-0">⏰</span>
                    <div class="min-w-0 flex-1">
                        <p class="text-xs font-black text-amber-800">시제가 비어 있는 동사가 있어요</p>
                        <p class="text-[11px] font-semibold text-amber-700/80 mt-0.5">
                            비어 있으면 첨삭이 그 활용형을 못 알아봐요 (puedo 를 poder 로 못 봐요). 동사 ${verbs}개 기준이에요.</p>
                        <div class="flex flex-wrap gap-1.5 mt-2">${rows.map(chip).join('')}</div>
                    </div>
                    <button type="button" onclick="hideTenseGapAlert()" title="이번엔 접어두기"
                        class="shrink-0 text-amber-400 hover:text-amber-700 transition-colors text-xs px-1">
                        <i class="fa-solid fa-xmark"></i></button>
                </div>`;
        }

        // ============================================================
        // [냐냐 요청] '불규칙'이라고 적혀 있지만 실제로는 규칙형인 시제를 걸러낸다.
        //   AI 가 단어를 채울 때, 다른 시제의 불규칙을 현재시제에 잘못 붙이는 일이 있었다.
        //   abrir 은 과거분사(abierto)가 불규칙인데 현재시제가 '1인칭 불규칙'으로 저장돼서
        //   완전히 규칙형인 abro 가 파랗게 강조됐다. 실데이터에서 9개가 이랬다
        //   (abrir·romper·sacar·cruzar·andar·leer·meter 현재 / contener·esquiar 현재분사).
        //
        //   스페인어 현재형 규칙 변화는 계산할 수 있으므로, 여섯 칸이 전부 계산 결과와
        //   같으면 그 시제는 규칙이다 — 라벨이 뭐라고 적혀 있든.
        //   ⚠️ 반대 방향(규칙이라 적혔는데 형태가 다름)은 건드리지 않는다.
        //      enviar(envío)·esquiar(esquío)처럼 악센트만 옮겨가는 동사가 걸려서,
        //      맞게 적어둔 것까지 불규칙으로 뒤집어 버린다.
        // ============================================================
        const REG_ENDINGS = {
            ar: ['o', 'as', 'a', 'amos', 'áis', 'an'],
            er: ['o', 'es', 'e', 'emos', 'éis', 'en'],
            ir: ['o', 'es', 'e', 'imos', 'ís', 'en']
        };
        const REG_PERSON_KEYS = ['yo', 'tu', 'el', 'nos', 'vos', 'ellos'];
        const REG_REFLEXIVE_PRONOUNS = ['me', 'te', 'se', 'nos', 'os', 'se'];
        function conjNorm(s) { return String(s || '').trim().toLowerCase().normalize('NFC'); }
        // 재귀동사는 단어장이 대명사를 포함해 저장한다 (levantarse → "me levanto")
        function regularPresentForms(infinitive) {
            let w = conjNorm(infinitive);
            let reflexive = false;
            if (w.endsWith('se')) { reflexive = true; w = w.slice(0, -2); }
            const ending = REG_ENDINGS[w.slice(-2)];
            const stem = w.slice(0, -2);
            if (!ending || !stem) return null;
            const out = {};
            REG_PERSON_KEYS.forEach((k, i) => {
                out[k] = (reflexive ? REG_REFLEXIVE_PRONOUNS[i] + ' ' : '') + stem + ending[i];
            });
            return out;
        }
        // [냐냐 요청] 불완료과거 (2026-10-22) — 불규칙이 ser · ir · ver 셋뿐이라 AI 없이 코드로 다 만든다.
        //   -ar → -aba… / -er·-ir → -ía… (reír → reía · oír → oía 도 그대로 맞다). 재귀는 대명사를 앞에 (me levantaba).
        //   돌려주는 것: { forms: {yo…ellos}, irregular } · 못 만들면 null.
        const IMPERF_IRREGULAR = {
            ser: ['era', 'eras', 'era', 'éramos', 'erais', 'eran'],
            ir:  ['iba', 'ibas', 'iba', 'íbamos', 'ibais', 'iban'],
            ver: ['veía', 'veías', 'veía', 'veíamos', 'veíais', 'veían'],
        };
        const IMPERF_ENDINGS = { ar: ['aba', 'abas', 'aba', 'ábamos', 'abais', 'aban'], er: ['ía', 'ías', 'ía', 'íamos', 'íais', 'ían'], ir: ['ía', 'ías', 'ía', 'íamos', 'íais', 'ían'] };
        function imperfectoFormsOf(infinitive) {
            let w = conjNorm(infinitive);
            const reflexive = /(ar|er|ir|ír)se$/.test(w);
            if (reflexive) w = w.slice(0, -2);
            const bare = w.replace(/[áéíóú]/g, ch => 'aeiou'['áéíóú'.indexOf(ch)]);
            let list, irregular = false;
            //   ver 의 겹낱말(prever · rever · entrever)만 ver 를 따른다 — volver · mover · llover 는 규칙
            const verPre = /^(pre|re|entre)ver$/.test(bare) ? bare.slice(0, -3) : null;
            if (IMPERF_IRREGULAR[bare]) { list = IMPERF_IRREGULAR[bare]; irregular = true; }
            else if (verPre !== null) { list = IMPERF_IRREGULAR.ver.map(x => verPre + x); irregular = true; }
            else {
                const ending = IMPERF_ENDINGS[bare.slice(-2)];
                const stem = bare.slice(0, -2);
                if (!ending || !stem || /\s/.test(bare)) return null;
                list = ending.map(e => stem + e);
            }
            const forms = {};
            REG_PERSON_KEYS.forEach((k, i) => { forms[k] = (reflexive ? REG_REFLEXIVE_PRONOUNS[i] + ' ' : '') + list[i]; });
            return { forms, irregular };
        }
        // [냐냐 요청] 직설법 미래 (2026-12-14·15) — 단어 등록 때도 채운다. 불완료과거처럼 AI 없이 코드로.
        //   원형 + é·ás·á·emos·éis·án. 어간만 바뀌는 불규칙 11개(+ 겹낱말 detener·componer·convenir·deshacer …)는 선생님 정리본 갈래대로.
        //   -ír 는 악센트를 떼고(oír → oiré), 재귀는 대명사를 앞에(me levantaré), 여러 낱말은 앞 동사만(darse de baja → me daré de baja).
        //   bendecir · maldecir · predecir 는 규칙형으로 둔다. hay 는 여섯 칸 habrá.
        //   12/14 에 동사 379개를 이 규칙으로 한 번에 채웠다 — 고치면 그것과 어긋나지 않게.
        const FUTURO_STEMS = [['bendecir', null], ['maldecir', null], ['predecir', null], ['satisfacer', 'satisfar', '완전 불규칙'],
            ['decir', 'dir', '완전 불규칙'], ['hacer', 'har', '완전 불규칙'], ['querer', 'querr', '완전 불규칙'],
            ['haber', 'habr', '-br-'], ['saber', 'sabr', '-br-'], ['caber', 'cabr', '-br-'],
            ['poder', 'podr', '-dr-'], ['poner', 'pondr', '-dr-'], ['salir', 'saldr', '-dr-'], ['tener', 'tendr', '-dr-'], ['valer', 'valdr', '-dr-'], ['venir', 'vendr', '-dr-']];
        const FUTURO_ENDINGS = ['é', 'ás', 'á', 'emos', 'éis', 'án'];
        function futuroFormsOf(infinitive) {
            const raw = conjNorm(infinitive);
            const forms = {};
            if (raw === 'hay') { REG_PERSON_KEYS.forEach(k => { forms[k] = 'habrá'; }); return { forms, irregular: '-br-' }; }
            const parts = raw.split(/\s+/).filter(Boolean);
            let head = parts[0] || '';
            const rest = parts.slice(1).join(' ');
            const reflexive = /(ar|er|ir|ír)se$/.test(head);
            if (reflexive) head = head.slice(0, -2);
            if (!/(ar|er|ir|ír)$/.test(head)) return null;
            let stem = head.replace(/ír$/, 'ir'), irregular = 'none';
            for (const [end, s, t] of FUTURO_STEMS) {
                if (head.endsWith(end)) { if (s) { stem = head.slice(0, head.length - end.length) + s; irregular = t; } break; }
            }
            REG_PERSON_KEYS.forEach((k, i) => { forms[k] = (reflexive ? REG_REFLEXIVE_PRONOUNS[i] + ' ' : '') + stem + FUTURO_ENDINGS[i] + (rest ? ' ' + rest : ''); });
            return { forms, irregular };
        }
        function regularGerundioForm(infinitive) {
            const w = conjNorm(infinitive);
            // 재귀는 대명사가 뒤에 붙고 악센트까지 생겨서(secándose) 계산이 복잡하다 — 건드리지 않는다
            if (w.endsWith('se')) return null;
            const type = w.slice(-2);
            if (!REG_ENDINGS[type]) return null;
            return w.slice(0, -2) + (type === 'ar' ? 'ando' : 'iendo');
        }
        function regularParticipioForm(infinitive) {
            const w = conjNorm(infinitive);
            if (w.endsWith('se')) return null;   // 재귀는 대명사를 떼야 해서 여기선 판단하지 않는다
            // 원형에 악센트가 있으면(oír·reír·freír) 어미를 못 알아본다 — 떼고 본다
            //   ⚠️ 모음 악센트만 뗀다 — 통째로 NFD 를 쓰면 ñ 도 n 이 되어 diseñar → 'disenado' 가 됐다 (2026-10-12)
            const bare = w.replace(/[áéíóú]/g, ch => 'aeiou'['áéíóú'.indexOf(ch)]);
            const type = bare.slice(-2);
            if (!REG_ENDINGS[type]) return null;
            const stem = bare.slice(0, -2);
            if (type === 'ar') return stem + 'ado';
            // -er/-ir 인데 어간이 센모음(a·e·o)으로 끝나면 -ído 로 악센트가 붙는다.
            //   leer→leído · oír→oído · traer→traído · caer→caído (이것도 규칙이다)
            //   약모음이면 안 붙는다 — construir→construido
            return stem + (/[aeo]$/.test(stem) ? 'ído' : 'ido');
        }
        // 이 시제의 저장된 형태가 규칙 변화와 완전히 같은가
        function tenseLooksRegular(word, tenseKey) {
            const c = getTenseConj(word, tenseKey);
            if (!word || !c) return false;
            if (tenseKey === 'gerundio') {
                const reg = regularGerundioForm(word.word);
                return !!reg && conjNorm(c.form) === reg;
            }
            if (tenseKey === 'participio') {
                const reg = regularParticipioForm(word.word);
                return !!reg && conjNorm(c.form) === reg;
            }
            if (tenseKey !== 'presente') return false; // 나머지 시제는 규칙표가 없으니 판단하지 않는다
            const reg = regularPresentForms(word.word);
            if (!reg) return false;
            return REG_PERSON_KEYS.every(k => conjNorm(c[k]) === conjNorm(reg[k]));
        }
        // ============================================================
        // [냐냐 지적] 현재시제 갈래를 여섯 칸의 형태로 직접 가른다 (2026-10-12).
        //   AI 가 levantarse(완전 규칙)를 '기타 변형' 으로, pedir(pido·pides)를 '1인칭 및 e ➡️ i' 로 골랐다.
        //   형태가 이미 있으니 코드로 잴 수 있다:
        //     tú·él·ellos 의 어간 모음이 바뀌었나 (e➡️ie · o➡️ue · e➡️i — 어간의 마지막 모음 하나)
        //     + yo 가 그 바뀐 어간으로도 설명이 안 되나 (tengo · digo · conozco → 1인칭)
        //   nosotros·vosotros 가 규칙형과 다르거나, 아래 모양들로 설명이 안 되면(ser · ir · estar · haber …) null
        //   — 그때는 AI 판단(또는 저장된 갈래)을 그대로 둔다.
        // ============================================================
        //   [냐냐 요청] 건너뛰던 모양도 알아본다 (2026-10-12) — 어간의 마지막 글자 하나가 이렇게 바뀌면:
        //     u ➡️ ue (jugar → juego, 갈래 새로 만듦) · o → hue (oler → huelo, o ➡️ ue 로 침)
        //     e → í (reír → río, e ➡️ i 로 침) · i → ie (adquirir → adquiero, 기타 변형)
        //     i → í · u → ú (enviar → envío · continuar → continúo) — 악센트만 옮겨감. 9월엔 '규칙', 10/26 부터 '악센트 변형'
        //     어간 + y (construir → construyo · huir → huyo, 기타 변형)
        //   ⚠️ 차례가 중요하다 — 같은 글자에서 여럿이 맞으면 앞의 것이 이긴다.
        const PRESENT_STEM_CHANGES = [
            ['e', 'ie', 'e ➡️ ie'], ['o', 'ue', 'o ➡️ ue'], ['e', 'i', 'e ➡️ i'],
            ['u', 'ue', 'u ➡️ ue'], ['o', 'hue', 'o ➡️ ue'], ['e', 'í', 'e ➡️ i'],
            ['i', 'ie', '기타 변형'], ['i', 'í', '악센트 변형'], ['u', 'ú', '악센트 변형'], ['', 'y', '기타 변형']
        ];
        function classifyPresentIrregular(infinitive, forms) {
            if (!forms) return null;
            const unacc = (s) => s.replace(/[áéíóú]/g, ch => 'aeiou'['áéíóú'.indexOf(ch)]);
            const bare = (s) => conjNorm(s).replace(/^(me|te|se|nos|os)\s+/, '');
            let w = conjNorm(infinitive).replace(/se$/, '');
            if (/\s/.test(w)) return null;
            if (/ír$/.test(w)) w = w.slice(0, -2) + 'ir';   // reír · oír · freír — 원형의 악센트는 어미를 가리는 데 방해만 된다
            const stem = w.slice(0, -2), ending = REG_ENDINGS[w.slice(-2)];
            if (!ending || !stem) return null;
            const f = {}, r = {};
            REG_PERSON_KEYS.forEach((k, i) => { f[k] = bare(forms[k]); r[k] = stem + ending[i]; });
            if (REG_PERSON_KEYS.some(k => !f[k])) return null;
            //   nosotros·vosotros 는 악센트를 떼고 본다 — reímos · dais · veis 는 악센트만 다른 규칙형이다
            const sameNV = (k) => unacc(f[k]) === unacc(r[k]);
            if (!sameNV('nos') || !sameNV('vos')) return null;
            let change = null, newStem = stem;
            if (f.tu !== r.tu || f.el !== r.el || f.ellos !== r.ellos) {
                for (const [from, to, label] of PRESENT_STEM_CHANGES) {
                    const at = from ? stem.lastIndexOf(from) : stem.length;
                    if (at < 0) continue;
                    const s2 = stem.slice(0, at) + to + stem.slice(at + from.length);
                    if (f.tu === s2 + ending[1] && f.el === s2 + ending[2] && f.ellos === s2 + ending[5]) { change = label; newStem = s2; break; }
                }
                if (!change) return null;
            }
            //   [냐냐 결정] yo 의 철자만 바뀐 것도 '1인칭' 으로 친다 (2026-10-12) — 문법책은 철자 규칙으로 보지만,
            //   yo 만 모양이 달라서 따로 외워야 한다: sigo · persigo · consigo · elijo · cojo · venzo.
            //   그래서 아래에서 yo 가 '바뀐 어간 + o' 와 다르기만 하면 1인칭이다 — 따로 봐줄 것이 없다.
            const yoIrr = f.yo !== newStem + ending[0];
            if (!change || change === 'none') {
                if (!yoIrr) return { verbClass: 'regular', irregularType: 'none' };
                return change ? null : { verbClass: 'irregular', irregularType: '1인칭' };   // 악센트 이동 + yo 불규칙은 이름이 없다
            }
            if (yoIrr) {
                //   '1인칭 및 …' 은 세 가지뿐이다 — 나머지(oír 의 oigo · oyes 처럼)는 이름이 없어 판단하지 않는다
                const both = '1인칭 및 ' + change;
                return IRREGULAR_TYPE_OPTIONS.includes(both) ? { verbClass: 'irregular', irregularType: both } : null;
            }
            return { verbClass: 'irregular', irregularType: change };
        }

        // [냐냐 요청] 부정과거 갈래도 형태로 잰다 (2026-10-12) — 냐냐님 갈래(IRREGULAR_TYPES_BY_TENSE.indefinido) 그대로.
        //   yo·él 은 악센트까지 본다 — 규칙형은 -é/-í/-ó 에 악센트가 있고, 악센트 없는 vi·vio·di·dio 는 불규칙이다.
        //   나머지 칸은 악센트를 떼고 본다 — leer 의 leíste·leímos 는 악센트만 붙은 규칙형이라 걸리면 안 된다.
        //   못 재면 null.
        const IND_ENDINGS = { ar: ['é', 'aste', 'ó', 'amos', 'asteis', 'aron'], er: ['í', 'iste', 'ió', 'imos', 'isteis', 'ieron'], ir: ['í', 'iste', 'ió', 'imos', 'isteis', 'ieron'] };
        function classifyIndefinidoIrregular(infinitive, forms) {
            if (!forms) return null;
            const unacc = (s) => s.replace(/[áéíóú]/g, ch => 'aeiou'['áéíóú'.indexOf(ch)]);
            const bare = (s) => conjNorm(s).replace(/^(me|te|se|nos|os)\s+/, '');
            const keepAcc = (k) => k === 'yo' || k === 'el';
            const cmp = (k, s) => keepAcc(k) ? s : unacc(s);
            let w = unacc(bare(infinitive));
            if (/\s/.test(w)) return null;
            w = w.replace(/se$/, '');
            const end = IND_ENDINGS[w.slice(-2)], stem = w.slice(0, -2);
            if (!end || !stem) return null;
            const f = {}, r = {};
            REG_PERSON_KEYS.forEach((k, i) => { f[k] = cmp(k, bare(forms[k])); r[k] = cmp(k, stem + end[i]); });
            if (REG_PERSON_KEYS.some(k => !f[k])) return null;
            const diff = REG_PERSON_KEYS.filter(k => f[k] !== r[k]);
            const is = (...ks) => diff.length === ks.length && ks.every(k => diff.includes(k));
            if (!diff.length) return 'none';
            if (is('yo')) {
                if (/car$/.test(w) && f.yo === stem.slice(0, -1) + 'qué') return '1인칭 -car ➡️ -qué';
                if (/zar$/.test(w) && f.yo === stem.slice(0, -1) + 'cé') return '1인칭 -zar ➡️ -cé';
                if (/gar$/.test(w) && f.yo === stem + 'ué') return '1인칭 -gar ➡️ -gué';
                return null;
            }
            if (is('el', 'ellos')) {
                if (f.el === stem + 'yó' && f.ellos === stem + 'yeron') return '3인칭 i ➡️ y';
                for (const [from, to, label] of [['e', 'i', '3인칭 e ➡️ i'], ['o', 'u', '3인칭 o ➡️ u']]) {
                    const at = stem.lastIndexOf(from);
                    if (at < 0) continue;
                    const s2 = stem.slice(0, at) + to + stem.slice(at + 1);
                    if (f.el === s2 + end[2] && f.ellos === s2 + end[5]) return label;
                }
                return null;
            }
            if (/ducir$/.test(w) && f.yo === stem.slice(0, -1) + 'je') return '-ducir ➡️ -uj-';
            if (diff.includes('nos') && diff.includes('tu')) return '완전 불규칙';
            return null;
        }

        // ============================================================
        // [냐냐 요청] 활용 점검 (2026-10-12) — 저장된 갈래(규칙·불규칙 유형)가 칸에 적힌 형태와 맞는지 코드로 훑는다.
        //   AI 를 안 부르니 바로 끝난다. 형태 자체가 맞는지는 여기서 모른다 — 갈래와 형태가 서로 맞는지만 본다.
        //   현재 · 부정과거는 유형까지, 현재분사 · 과거분사는 규칙/불규칙만 (갈래 목록이 형태로 갈리지 않는다).
        //   고칠 답을 잴 수 있으면 [고치기], 못 재면 [단어 열기] 만.
        // ============================================================
        function conjLabelOf(v, t) {
            const cls = (v.verbClassByTense || {})[t] || (t === 'presente' ? v.verbClass : 'regular') || 'regular';
            const irr = (v.irregularByTense || {})[t] || (t === 'presente' ? v.irregularType : 'none') || 'none';
            return cls === 'irregular' ? irr : 'none';
        }
        function findConjMismatches() {
            const out = [];
            let cells = 0;
            const verbs = (vocabulary || []).filter(v => v.pos === 'verb');
            verbs.forEach(v => {
                ['presente', 'indefinido', 'imperfecto', 'futuro', 'gerundio', 'participio'].forEach(t => {
                    const c = getTenseConj(v, t);
                    if (!hasConjValues(c)) return;
                    cells++;
                    const saved = conjLabelOf(v, t);
                    let fix = null, note = '';
                    if (t === 'futuro') {
                        //   미래도 코드로 잰다 (갈래: -br- · -dr- · 완전 불규칙)
                        const calc = futuroFormsOf(v.word);
                        if (!calc || calc.irregular === saved) return;
                        fix = calc.irregular;
                    } else if (t === 'imperfecto') {
                        //   불완료과거는 갈래가 규칙/불규칙 둘뿐 — ser · ir · ver 면 불규칙
                        const calc = imperfectoFormsOf(v.word);
                        if (!calc) return;
                        const got = calc.irregular ? '불규칙' : 'none';
                        if (got === saved) return;
                        fix = got;
                    } else if (t === 'presente' || t === 'indefinido') {
                        const m = t === 'presente' ? classifyPresentIrregular(v.word, c) : classifyIndefinidoIrregular(v.word, c);
                        const got = m && typeof m === 'object' ? m.irregularType : m;
                        if (!got || got === saved) return;
                        fix = got;
                    } else {
                        const reg = t === 'gerundio' ? regularGerundioForm(v.word) : regularParticipioForm(v.word);
                        if (!reg) return;
                        const same = conjNorm(c.form) === reg;
                        if (same && saved !== 'none') fix = 'none';
                        else if (!same && saved === 'none') note = `규칙형이면 ${reg}`;
                        else return;
                    }
                    out.push({ id: v.id, word: v.word, tense: t, saved, fix, note,
                        forms: isSingleTense(t) ? c.form : CONJ_PERSON_KEYS.map(k => c[k]).filter(Boolean).join(' · ') });
                });
            });
            return { list: out, verbs: verbs.length, cells };
        }
        let conjCheckState = null;
        function openConjCheckFromPanel(ev) {
            if (ev && ev.stopPropagation) ev.stopPropagation();
            closeDisplayPanel();
            openConjCheck();
        }
        function openConjCheck() {
            const modal = document.getElementById('conj-check-modal');
            //   AI 확인 중에 단어를 열었다가 다시 들어온 것 — 하던 것을 그대로 보여준다
            if (conjCheckState && conjCheckState.ai && conjCheckState.ai.running) {
                conjCheckState.awayForWord = false;
                modal.classList.remove('hidden');
                renderConjCheck();
                return;
            }
            conjCheckState = Object.assign(findConjMismatches(), { ai: conjAiLoadLeft() });
            if (conjCheckState.ai) conjAiPrune(conjCheckState.ai);
            modal.classList.remove('hidden');
            const sel = document.getElementById('conj-check-tense');
            if (sel) {
                const tenses = ['presente', 'indefinido', 'imperfecto', 'gerundio', 'participio'];
                sel.innerHTML = tenses.map(t => `<option value="${t}">${escapeHtml(bulkTenseLabel(t))} (${verbsWithTense(t).length})</option>`).join('');
                sel.disabled = false;
            }
            renderConjCheck();
        }
        function closeConjCheck() {
            if (conjCheckState && conjCheckState.ai) { conjCheckState.ai.cancelled = true; conjAiSaveLeft(conjCheckState.ai); }   // 진행 중이면 중단, 짚은 것까지는 남긴다
            document.getElementById('conj-check-modal').classList.add('hidden');
            conjCheckState = null;
        }

        // ============================================================
        // [냐냐 요청] 관용구 점검처럼 (2026-10-14)
        //   ① AI 가 짚은 줄은 이 기기(localStorage)에 남긴다 — 창을 닫거나 단어를 열어도 남고, 다시 열면 남은 것부터.
        //     시제마다 따로 남는다 (현재를 돌린 뒤 과거분사를 돌려도 현재 줄이 그대로). 같은 시제를 다시 돌리면 그 시제 줄만 새로.
        //     칸을 고쳐서 저장된 형태가 달라졌으면 그 줄은 저절로 빠진다.
        //   ② [단어 열기] 는 창을 숨겨만 두고, 단어 창을 닫으면 다시 띄운다.
        //   ③ AI 는 1분에 13번까지만 부른다 (무료 한도 15번).
        //   ④ [괜찮음] — AI 가 헛짚었으면 줄만 뺀다 (다음에 같은 시제를 돌리면 또 걸릴 수 있다).
        // ============================================================
        const CONJ_CHECK_LS = 'nyanya_conj_check_left';
        function conjStoredOf(v, tense) {
            const c = getTenseConj(v, tense) || {}, o = {};
            (isSingleTense(tense) ? ['form'] : CONJ_PERSON_KEYS).forEach(k => { o[k] = c[k] || ''; });
            return o;
        }
        function conjAiLoadLeft() {
            try {
                const d = JSON.parse(localStorage.getItem(CONJ_CHECK_LS) || 'null');
                if (!d || !Array.isArray(d.rows) || !d.rows.length) return null;
                return { tense: '', rows: d.rows, failed: [], running: false, cancelled: false, done: 0, total: 0, savedDate: d.d || '' };
            } catch (e) { return null; }
        }
        function conjAiSaveLeft(ai) {
            try {
                if (!ai || !ai.rows.length) localStorage.removeItem(CONJ_CHECK_LS);
                else localStorage.setItem(CONJ_CHECK_LS, JSON.stringify({ rows: ai.rows, d: ai.savedDate || getLocalDateString() }));
            } catch (e) {}
        }
        //   동사가 없어졌거나 칸이 바뀐 줄은 뺀다
        function conjAiPrune(ai) {
            const before = ai.rows.length;
            ai.rows = ai.rows.filter(r => {
                const v = (vocabulary || []).find(w => w.id === r.id);
                return v && conjOneLine(r.tense, conjStoredOf(v, r.tense)) === r.stored;
            });
            if (ai.rows.length !== before && !ai.running) conjAiSaveLeft(ai);
        }
        function conjTypeLabel(t) { return t === 'none' ? '규칙' : t; }
        function verbsWithTense(t) { return (vocabulary || []).filter(v => v.pos === 'verb' && hasConjValues(getTenseConj(v, t))); }

        // ============================================================
        // [냐냐 요청] AI 가 처음에 칸을 제대로 채웠나 (2026-10-12) — 형태 자체를 본다.
        //   ① 저장된 답을 보여주고 'AI 가 먼저 스스로 풀고, 맞으면 그대로 둬라' 로 묻는다 (시제 일괄 추가의 검증과 같은 말).
        //   ② 저장된 것과 다르게 나온 동사만 아무것도 안 보여주고 한 번 더 새로 풀게 한다.
        //   ③ **두 번 다** 저장된 것과 다를 때만 짚는다 — 한 번만 다르면 AI 가 헛짚은 것으로 본다.
        //   두 번 답이 같으면 [이걸로 바꾸기], 서로 다르면 둘 다 보여주고 [단어 열기] 만.
        // ============================================================
        //   [냐냐 지적] 무료 키는 1분에 15번까지다 (2026-10-12) — 301개 × 두 번이면 금방 걸려서 과거분사가 통째로 '못 받음' 이 됐다.
        //   429 가 오면 Gemini 가 알려주는 만큼('retry in 27s') 쉬었다가 같은 묶음을 다시 묻는다 (세 번까지).
        async function conjAskWithRetry(ai, fn) {
            for (let tryNo = 0; ; tryNo++) {
                if (ai.limiter) await ai.limiter();
                try { return await fn(); }
                catch (e) {
                    const msg = String((e && e.message) || e);
                    if (!/429/.test(msg) || tryNo >= 3 || ai.cancelled) throw e;
                    const m = /retry in ([\d.]+)s/i.exec(msg);
                    const waitS = Math.min(90, Math.ceil(m ? parseFloat(m[1]) : 30) + 2);
                    ai.waiting = waitS;
                    if (conjCheckState && conjCheckState.ai === ai) renderConjCheck();
                    await new Promise(r => setTimeout(r, waitS * 1000));
                    ai.waiting = 0;
                }
            }
        }
        //   저장된 칸에 '/' 로 두 꼴을 적어 둔 것(imprimido/impreso · freído/frito — '두 꼴 다 씀')은 AI 가 그중 하나만 내도 같다
        function sameConjAllowingAlts(tense, ai, stored) {
            const keys = isSingleTense(tense) ? ['form'] : CONJ_PERSON_KEYS;
            return keys.every(k => String(stored[k] || '').split('/').some(alt => sameForm(alt, ai[k])));
        }
        async function startConjAiCheck() {
            if (!(typeof hasGeminiApiKey === 'function' && hasGeminiApiKey())) { openApiKeyModal(); return; }
            const st = conjCheckState;
            if (!st || (st.ai && st.ai.running)) return;
            const sel = document.getElementById('conj-check-tense');
            const tense = (sel && sel.value) || 'presente';
            const targets = verbsWithTense(tense);
            //   다른 시제에서 남은 줄은 그대로 두고, 이 시제 줄만 새로 만든다
            const keep = st.ai ? st.ai.rows.filter(r => r.tense !== tense) : [];
            const ai = st.ai = { tense, rows: keep, failed: [], running: true, cancelled: false, done: 0, total: targets.length,
                                 savedDate: getLocalDateString(), limiter: makeIdiomVetLimiter(13) };
            if (sel) sel.disabled = true;
            renderConjCheck();
            const storedOf = (v) => conjStoredOf(v, tense);
            for (let i = 0; i < targets.length; i += BULK_BATCH) {
                if (ai.cancelled) break;
                const batch = targets.slice(i, i + BULK_BATCH);
                const words = batch.map(v => (v.word || '').trim());
                const stored = {};
                batch.forEach(v => { stored[verbKey(v.word)] = storedOf(v); });
                let first = null;
                try { first = await conjAskWithRetry(ai, () => bulkConjAsk(tense, words, stored)); }
                catch (e) { console.error(e); batch.forEach(v => ai.failed.push(v.word)); ai.done += batch.length; if (conjCheckState === st) renderConjCheck(); continue; }
                const odd = batch.filter(v => { const a = first[verbKey(v.word)]; if (!a) { ai.failed.push(v.word); return false; } return !sameConjAllowingAlts(tense, a, stored[verbKey(v.word)]); });
                let second = {};
                if (odd.length && !ai.cancelled) {
                    try { second = await conjAskWithRetry(ai, () => bulkConjAsk(tense, odd.map(v => v.word.trim()), null)); } catch (e) { console.error(e); second = {}; }
                }
                odd.forEach(v => {
                    const k = verbKey(v.word), a = first[k], b = second[k];
                    if (b && sameConjAllowingAlts(tense, b, stored[k])) return;   // 두 번째엔 저장된 것과 같다 — 헛짚음
                    const agree = !!b && sameConj(tense, a, b);
                    ai.rows.push({ id: v.id, word: v.word, tense, stored: conjOneLine(tense, stored[k]),
                        a: conjOneLine(tense, a), b: b ? conjOneLine(tense, b) : '', agree, pick: agree ? b : null });
                });
                ai.done += batch.length;
                conjAiSaveLeft(ai);   // 도중에 창을 닫아도 짚은 것까지는 남게
                if (conjCheckState !== st) return;   // 창을 닫았으면 그리지 않음
                renderConjCheck();
            }
            if (conjCheckState !== st) return;
            ai.running = false;
            conjAiSaveLeft(ai);
            if (sel) sel.disabled = false;
            renderConjCheck();
        }
        //   [괜찮음] — AI 가 헛짚은 줄을 뺀다
        function dismissConjAiRow(i) {
            const ai = conjCheckState && conjCheckState.ai;
            if (!ai || !ai.rows[i]) return;
            ai.rows.splice(i, 1);
            if (!ai.running) conjAiSaveLeft(ai);
            renderConjCheck();
        }
        function applyConjAiPick(i) {
            const st = conjCheckState, r = st && st.ai && st.ai.rows[i];
            const v = r && r.pick && vocabulary.find(w => w.id === r.id);
            if (!v) return;
            s3('word', v);
            const t = r.tense, data = {};
            if (isSingleTense(t)) data.form = r.pick.form; else CONJ_PERSON_KEYS.forEach(k => { data[k] = r.pick[k] || ''; });
            v.conjugationsByTense = v.conjugationsByTense || {};
            v.conjugationsByTense[t] = data;
            //   갈래도 새 형태에 맞춘다 — 형태로 잴 수 있으면 그걸로, 못 재면 AI 가 준 갈래
            const measured = t === 'presente' ? (classifyPresentIrregular(v.word, data) || {}).irregularType
                : t === 'indefinido' ? classifyIndefinidoIrregular(v.word, data) : null;
            const irr = measured || r.pick.irregular || 'none';
            v.verbClassByTense = v.verbClassByTense || {};
            v.irregularByTense = v.irregularByTense || {};
            if (irr === 'none') { v.verbClassByTense[t] = 'regular'; delete v.irregularByTense[t]; }
            else { v.verbClassByTense[t] = 'irregular'; v.irregularByTense[t] = irr; }
            if (t === 'presente') { v.conjugations = data; v.verbClass = v.verbClassByTense.presente; v.irregularType = v.irregularByTense.presente || 'none'; }
            st.ai.rows.splice(i, 1);
            afterConjFix(`${v.word} ${bulkTenseLabel(t)}을(를) 바꿨어요 ✨`);
        }
        function conjAiHtml(ai) {
            if (!ai) return `<div class="bg-violet-50 border border-violet-100 rounded-2xl p-3 text-xs text-violet-700 leading-relaxed font-medium">
                    🤖 <b>칸에 적힌 형태가 맞는지</b>는 위에서 시제를 고르고 <b>AI로 칸 확인</b>을 눌러 주세요.<br>
                    AI 가 직접 풀어 맞춰보고, <b>두 번 다</b> 다르게 나온 것만 짚어요.</div>`;
            if (ai.running) {
                const p = ai.total ? Math.round(ai.done / ai.total * 100) : 0;
                return `<div class="bg-violet-50 border border-violet-100 rounded-2xl p-3 space-y-2">
                    <p class="text-xs font-bold text-violet-700">🤖 ${escapeHtml(bulkTenseLabel(ai.tense))} 확인 중… ${ai.done}/${ai.total} <span class="text-violet-500">(${p}%)</span> · 짚은 것 ${ai.rows.length}개</p>
                    ${ai.waiting ? `<p class="text-[11px] font-bold text-amber-600">⏳ AI 무료 한도(1분에 15번)에 걸려서 ${ai.waiting}초 쉬었다가 이어서 해요</p>` : ''}
                    <div class="h-2 bg-white rounded-full overflow-hidden"><div class="h-full bg-violet-500 transition-all" style="width:${p}%"></div></div>
                    <p class="text-[10px] text-violet-400">무료 한도(1분 15번)에 안 걸리게 천천히 보내요 · 창을 닫으면 중단돼요 (짚은 것은 남아요)</p></div>`;
            }
            const failTxt = ai.failed.length ? ` · 못 받아온 것 ${ai.failed.length}개` : '';
            const head = ai.tense
                ? `<p class="text-[11px] font-bold text-violet-700">🤖 ${escapeHtml(bulkTenseLabel(ai.tense))} ${ai.total}개 봤어요 · 확인할 것 ${ai.rows.length}개${failTxt}</p>`
                : `<p class="text-[11px] font-bold text-violet-700">🤖 지난 확인${ai.savedDate ? `(${escapeHtml(ai.savedDate.slice(5).replace('-', '/'))})` : ''}에서 남은 것 ${ai.rows.length}개</p>`;
            const failList = ai.failed.length ? `<p class="text-[11px] text-rose-500 font-bold">못 받아온 동사: ${escapeHtml(ai.failed.join(', '))}</p>` : '';
            if (!ai.rows.length) return head + `<div class="bg-emerald-50 border border-emerald-100 rounded-2xl p-3 text-xs text-emerald-700 font-bold">${ai.tense ? 'AI 가 풀어도 저장된 칸과 같아요 ✨' : '남은 것이 없어요 ✨'}</div>` + failList;
            return head + failList + ai.rows.map((r, i) => `
                <div class="bg-violet-50/60 border border-violet-200 rounded-2xl p-3 space-y-1">
                    <div class="flex items-center gap-2">
                        <span class="font-extrabold text-slate-800">${escapeHtml(r.word)}</span>
                        <span class="text-[10px] font-bold text-indigo-600 bg-indigo-50 rounded-full px-2 py-0.5">${escapeHtml(bulkTenseLabel(r.tense))}</span>
                        <div class="ml-auto flex gap-1.5">
                            <button onclick="dismissConjAiRow(${i})" class="px-2 py-1 rounded-lg bg-white border border-slate-200 text-[11px] font-bold text-slate-500 hover:bg-slate-100">괜찮음</button>
                            <button onclick="openWordFromConjCheck('${r.id}')" class="px-2 py-1 rounded-lg bg-sky-600 hover:bg-sky-700 text-[11px] font-bold text-white">단어 열기</button>
                            ${r.agree ? `<button onclick="applyConjAiPick(${i})" class="px-2 py-1 rounded-lg bg-violet-600 hover:bg-violet-700 text-[11px] font-bold text-white">이걸로 바꾸기</button>` : ''}
                        </div>
                    </div>
                    <p class="text-xs break-words"><span class="font-bold text-slate-400">저장</span> <span class="text-rose-500">${escapeHtml(r.stored)}</span></p>
                    ${r.agree ? `<p class="text-xs break-words"><span class="font-bold text-slate-400">AI</span> <span class="text-emerald-700 font-bold">${escapeHtml(r.b)}</span></p>`
                        : `<p class="text-xs break-words"><span class="font-bold text-slate-400">AI ①</span> ${escapeHtml(r.a)}</p>
                           <p class="text-xs break-words"><span class="font-bold text-slate-400">AI ②</span> ${escapeHtml(r.b || '(못 받음)')}</p>
                           <p class="text-[10px] text-slate-400">AI 답도 서로 달라요 — 단어를 열어 직접 봐 주세요</p>`}
                </div>`).join('');
        }
        function renderConjCheck() {
            const st = conjCheckState;
            const body = document.getElementById('conj-check-body');
            if (!st || !body) return;
            const sub = document.getElementById('conj-check-sub');
            if (sub) sub.innerText = `동사 ${st.verbs}개 · 시제 칸 ${st.cells}개 · 갈래 어긋남 ${st.list.length}개`;
            const fixable = st.list.filter(x => x.fix);
            const btn = document.getElementById('conj-check-fixall');
            if (btn) { btn.classList.toggle('hidden', !fixable.length); btn.innerText = `갈래 전부 고치기 (${fixable.length})`; }
            const aiBtn = document.getElementById('conj-check-ai-btn');
            if (aiBtn) aiBtn.disabled = !!(st.ai && st.ai.running);
            const codeHtml = !st.list.length
                ? `<p class="text-[11px] font-bold text-slate-500">📋 갈래 ↔ 형태</p>
                   <div class="bg-emerald-50 border border-emerald-100 rounded-2xl p-3 text-xs text-emerald-700 font-bold">갈래와 형태가 전부 맞아요 ✨</div>
                   <p class="text-[11px] text-slate-400 leading-relaxed">통째로 다른 동사(ser · ir · estar · haber · oír)는 규칙형에서 잴 수가 없어 건너뛰어요 — 형태는 🤖 AI로 칸 확인이 봐요.</p>`
                : `<p class="text-[11px] font-bold text-slate-500">📋 갈래 ↔ 형태 — 어긋남 ${st.list.length}개</p>` + st.list.map((x, i) => `
                <div class="bg-slate-50 border border-slate-200 rounded-2xl p-3 space-y-1">
                    <div class="flex items-center gap-2">
                        <span class="font-extrabold text-slate-800">${escapeHtml(x.word)}</span>
                        <span class="text-[10px] font-bold text-indigo-600 bg-indigo-50 rounded-full px-2 py-0.5">${escapeHtml(bulkTenseLabel(x.tense))}</span>
                        <div class="ml-auto flex gap-1.5">
                            <button onclick="openWordFromConjCheck('${x.id}')" class="px-2 py-1 rounded-lg bg-white border border-slate-200 text-[11px] font-bold text-slate-500 hover:bg-slate-100">단어 열기</button>
                            ${x.fix ? `<button onclick="fixConjMismatch(${i})" class="px-2 py-1 rounded-lg bg-violet-600 hover:bg-violet-700 text-[11px] font-bold text-white">고치기</button>` : ''}
                        </div>
                    </div>
                    <p class="text-xs text-slate-500 break-words">${escapeHtml(x.forms)}</p>
                    <p class="text-xs font-bold"><span class="text-slate-400">저장된 갈래</span> <span class="text-rose-500">${escapeHtml(conjTypeLabel(x.saved))}</span>
                        ${x.fix ? `<span class="text-slate-300">→</span> <span class="text-slate-400">형태로 보면</span> <span class="text-emerald-600">${escapeHtml(conjTypeLabel(x.fix))}</span>`
                                : `<span class="text-slate-400">· 형태가 규칙형과 달라요${x.note ? ` (${escapeHtml(x.note)})` : ''} — 단어를 열어 갈래를 골라 주세요</span>`}</p>
                </div>`).join('');
            body.innerHTML = `<div class="space-y-2">${conjAiHtml(st.ai)}</div><div class="space-y-2 pt-2">${codeHtml}</div>`;
        }
        function applyConjFix(x) {
            const v = vocabulary.find(w => w.id === x.id);
            if (!v || !x.fix) return false;
            s3('word', v);
            v.verbClassByTense = v.verbClassByTense || {};
            v.irregularByTense = v.irregularByTense || {};
            if (x.fix === 'none') { v.verbClassByTense[x.tense] = 'regular'; delete v.irregularByTense[x.tense]; }
            else { v.verbClassByTense[x.tense] = 'irregular'; v.irregularByTense[x.tense] = x.fix; }
            if (x.tense === 'presente') {   // 구버전 호환 필드도 같이 (saveBulkConj 와 같다)
                v.verbClass = v.verbClassByTense.presente;
                v.irregularType = v.irregularByTense.presente || 'none';
            }
            return true;
        }
        function afterConjFix(msg) {
            saveToStorage();
            if (typeof renderWordList === 'function') renderWordList();
            if (typeof restoreExpandedCards === 'function') restoreExpandedCards();
            if (!conjCheckState) return;
            //   AI 확인 결과는 남겨 둔다 — 객체를 갈아끼우면 돌고 있던 AI 확인이 '창을 닫았다' 로 알고 멈춰서 그대로 덮는다
            const ai = conjCheckState.ai;
            Object.assign(conjCheckState, findConjMismatches());
            if (ai) { conjAiPrune(ai); if (!ai.running) conjAiSaveLeft(ai); }
            renderConjCheck();
            showToast(msg, "success");
        }
        function fixConjMismatch(i) {
            const x = conjCheckState && conjCheckState.list[i];
            if (x && applyConjFix(x)) afterConjFix(`${x.word} ${bulkTenseLabel(x.tense)} → ${conjTypeLabel(x.fix)} ✨`);
        }
        function fixAllConjMismatches() {
            if (!conjCheckState) return;
            const n = conjCheckState.list.filter(x => x.fix && applyConjFix(x)).length;
            if (n) afterConjFix(`${n}개를 고쳤어요 ✨`);
        }
        //   [단어 열기] — 점검 창은 숨겨만 두고, 단어 창을 닫으면 다시 띄운다 (AI 확인 결과 그대로)
        function openWordFromConjCheck(id) {
            const st = conjCheckState;
            if (st) {
                st.awayForWord = true;
                document.getElementById('conj-check-modal').classList.add('hidden');
            }
            openWordModal(id);
        }
        //   closeWordModal 이 부른다
        function conjCheckBackFromWord() {
            const st = conjCheckState;
            if (!st || !st.awayForWord || st.backWaiting) return;
            st.backWaiting = true;
            afterWordFlowDone(() => conjCheckState === st && st.awayForWord, () => {
                st.backWaiting = false;
                st.awayForWord = false;
                //   단어 창에서 갈래·칸을 고쳤을 수 있으니 코드 훑기는 새로, AI 줄은 바뀐 것만 뺀다
                Object.assign(st, findConjMismatches());   // 객체는 그대로 — AI 확인이 돌고 있으면 이어서 간다
                if (st.ai) conjAiPrune(st.ai);
                document.getElementById('conj-check-modal').classList.remove('hidden');
                renderConjCheck();
            }, () => { st.backWaiting = false; });
        }
        //   단어 창(과 이어 뜨는 유의어 채우기·확인창·관용구 겹침 창)이 다 닫힐 때까지 기다렸다가 fn.
        //   점검 창에서 단어를 열었다가 돌아올 때 쓴다. 그새 점검 창이 바뀌었으면(wanted 가 false) 그만둔다
        function afterWordFlowDone(wanted, fn, onGiveUp) {
            let n = 0;
            const shown = id => { const el = document.getElementById(id); return !!el && !el.classList.contains('hidden'); };
            const tick = () => {
                if (!wanted()) { if (onGiveUp) onGiveUp(); return; }
                const syn = (typeof _inSynonymFill !== 'undefined') && _inSynonymFill;
                if ((shown('word-modal') || shown('confirm-modal') || shown('idiom-dup-modal') || syn) && n++ < 1500) { setTimeout(tick, 400); return; }
                fn();
            };
            setTimeout(tick, 300);
        }

        // ============================================================
        // [냐냐 요청] 관용구 점검 — 실제로 쓰는 말인가 (2026-10-12)
        //   도구(표시 설정 › 도구 › 📘 관용구 점검) + 단어를 저장할 때 새로 적거나 고친 관용구만 뒤에서 조용히.
        //   AI(3.5 Flash-Lite · medium, 실패하면 3.1)가 넷으로 가른다:
        //     ok 괜찮음 · wrong 없는 말·틀린 말 · better 더 흔한 말이 있음 · regional 한 지역 말
        //   걸린 것만 '헛짚지 말라' 는 다른 말로 한 번 더 묻고, **두 번 다** 걸린 것만 짚는다 —
        //   10/6 에 한 번만 봤을 때 prender · recibir una inyección 처럼 실제로 쓰는 말도 걸렸다.
        //   통과한 관용구엔 vetted = { t: 본 글자, d: 날짜 } 를 남긴다. 글자를 고치면 t 가 달라져 저절로 다시 보게 된다.
        //   자동으로 고치지는 않는다 — 지울지·고칠지·메모로 돌릴지는 냐냐님 몫이라 [단어 열기] 만.
        // ============================================================
        const IDIOM_VET_BATCH = 40;
        function idiomIsVetted(it) { return !!(it && it.vetted && it.vetted.t === String(it.idiom || '').trim()); }
        function markIdiomVetted(it) { if (it) { it.vetted = { t: String(it.idiom || '').trim(), d: getLocalDateString() }; s3('wordOfIdiom', it); } }

        //   items: [{ k, idiom, meaning, word }] → { k: { verdict, suggestion, region, why } }
        async function idiomVetAsk(items, recheck) {
            const schema = { type: "OBJECT", properties: { items: { type: "ARRAY", items: { type: "OBJECT", properties: {
                k: { type: "STRING" },
                verdict: { type: "STRING", enum: ["ok", "wrong", "better", "regional"] },
                suggestion: { type: "STRING", description: "wrong·better·regional 일 때 대신 쓸 스페인어 표현. ok 면 빈 문자열" },
                region: { type: "STRING", description: "regional 일 때만 이 표현을 주로 쓰는 쪽 — '남'(중남미) 또는 '스'(스페인). 아니면 빈 문자열" },
                why: { type: "STRING", description: "한국어 한 줄 (40자 안쪽). ok 면 빈 문자열" }
            }, required: ["k", "verdict"] } } }, required: ["items"] };
            const list = items.map(x => `${x.k} | ${x.idiom} | ${x.meaning || '(뜻 없음)'} | 단어: ${x.word}`).join('\n');
            const rules = `You check a Korean learner's list of Spanish set expressions (관용구). Each line: id | expression | Korean meaning | the vocabulary word it belongs to.
Placeholders in [ ] (like [사람], [장소], [동사원형]) are slots the learner fills — they are fine, judge the expression around them.
A leading article (el/la/un/una…) or its absence is NOT a problem — never flag for that.
For each line give one verdict:
- "ok": a real expression native speakers actually use with that meaning (in Spain or Latin America or both). Spelling slips of one letter are still "ok" unless the word becomes another word.
- "wrong": not a real Spanish expression, ungrammatical, or the Korean meaning is clearly not what it means.
- "better": real but clearly unnatural for that meaning, and a much more common way exists — give it in "suggestion".
- "regional": used mainly in one region while the other says it differently (e.g. prender la luz = Latin America, Spain says encender la luz) — region 남 or 스, and the other region's way in "suggestion".
Output one item per line, same id, no line skipped.`;
            const prompt = recheck
                ? `${rules}\n\nThese lines were flagged once already, but a first look can be too strict. Look again carefully: if the expression is in fact used by natives (even if less common or informal), answer "ok". Only keep a flag you are sure of.\n\n${list}`
                : `${rules}\n\nBe fair, not strict: when in doubt, answer "ok".\n\n${list}`;
            const resp = await callGeminiGrade(prompt, 'Return ONLY JSON.', schema, 60000);
            const data = extractAndParseJson(resp) || {};
            const out = {};
            (data.items || []).forEach(it => {
                if (!it || !it.k) return;
                if (it.region !== '남' && it.region !== '스') it.region = '';
                out[String(it.k)] = it;
            });
            return out;
        }
        //   [냐냐 요청] 천천히 보내기 (2026-10-14) — 무료 한도가 1분에 15번이라 도구는 1분에 13번까지만 부른다.
        //   1,258개를 돌릴 때 240개를 못 받아온 게 이 한도에 걸린 탓으로 봤다.
        function makeIdiomVetLimiter(perMin) {
            const stamps = [];
            return async function () {
                for (;;) {
                    const now = Date.now();
                    while (stamps.length && now - stamps[0] >= 60000) stamps.shift();
                    if (stamps.length < perMin) { stamps.push(now); return; }
                    await new Promise(r => setTimeout(r, 60000 - (now - stamps[0]) + 50));
                }
            };
        }
        //   한 묶음: 한 번 보고, 걸린 것만 다시 — 두 번 다 걸린 것만 돌려준다. 429 면 기다렸다 다시 (onWait 로 알린다)
        async function idiomVetRun(items, onWait, limiter) {
            const retry = async (fn) => {
                for (let n = 0; ; n++) {
                    if (limiter) await limiter();
                    try { return await fn(); }
                    catch (e) {
                        const msg = String((e && e.message) || e);
                        if (!/429/.test(msg) || n >= 3) throw e;
                        const m = /retry in ([\d.]+)s/i.exec(msg);
                        const s = Math.min(90, Math.ceil(m ? parseFloat(m[1]) : 30) + 2);
                        if (onWait) onWait(s);
                        await new Promise(r => setTimeout(r, s * 1000));
                        if (onWait) onWait(0);
                    }
                }
            };
            const first = await retry(() => idiomVetAsk(items, false));
            const odd = items.filter(x => first[x.k] && first[x.k].verdict && first[x.k].verdict !== 'ok');
            const missing = items.filter(x => !first[x.k]);
            let second = {};
            if (odd.length) second = await retry(() => idiomVetAsk(odd, true));
            const flagged = odd.filter(x => second[x.k] && second[x.k].verdict && second[x.k].verdict !== 'ok')
                .map(x => Object.assign({}, x, second[x.k]));
            const passed = items.filter(x => first[x.k] && !flagged.some(f => f.k === x.k));
            return { flagged, passed, missing };
        }
        function idiomVetItemsOf(pairs) {
            return pairs.map(({ w, it }, i) => ({ k: 'i' + i, w, it, idiom: String(it.idiom || '').trim(), meaning: it.idiomMeaning || '', word: w.word }));
        }
        const IDIOM_VERDICT_LABEL = { wrong: '없는 말·틀린 말', better: '더 흔한 말이 있음', regional: '한 지역 말' };

        // ── 등록할 때: 새로 적었거나 고친 관용구만, 저장 뒤 조용히 ──
        async function vetIdiomsAfterSave(wordObj, prevWord) {
            try {
                if (!wordObj || !hasGeminiApiKey()) return;
                const prevTexts = new Set(((prevWord && prevWord.idioms) || []).map(it => String((it && it.idiom) || '').trim()));
                const pairs = (wordObj.idioms || []).filter(it => it && it.idiom && !idiomIsVetted(it) && !prevTexts.has(String(it.idiom).trim()))
                    .map(it => ({ w: wordObj, it }));
                if (!pairs.length) return;
                const items = idiomVetItemsOf(pairs);
                const res = await idiomVetRun(items, null);
                res.passed.forEach(x => markIdiomVetted(x.it));
                if (res.passed.length) saveToStorage();
                if (res.flagged.length) {
                    const lines = res.flagged.map(f => `<b>${escapeHtml(f.idiom)}</b> — ${escapeHtml(IDIOM_VERDICT_LABEL[f.verdict] || f.verdict)}${f.region ? ` (${escapeHtml(f.region)})` : ''}`
                        + (f.suggestion ? ` → ${escapeHtml(f.suggestion)}` : '')
                        + (f.why ? `<br><span class="font-medium">${escapeHtml(f.why)}</span>` : '')).join('<br>');
                    showActionNotice(`📘 관용구 점검 — "${escapeHtml(wordObj.word)}"<br>${lines}`, [{ label: '단어 열기', onClick: () => openWordModal(wordObj.id) }]);
                }
            } catch (e) { console.warn('관용구 점검(저장 뒤) 실패', e); }
        }
        //   버튼이 달리고 좀 오래 남는 알림 (showToast 는 3초면 사라지고 버튼을 못 단다)
        function showActionNotice(html, actions, ms) {
            const container = document.getElementById('toast-container');
            if (!container) return;
            const box = document.createElement('div');
            box.className = 'pointer-events-auto max-w-xs md:max-w-md px-4 py-3 rounded-2xl shadow-xl border bg-amber-50 border-amber-200 text-amber-900 text-sm font-bold space-y-2';
            box.innerHTML = `<div class="leading-relaxed">${html}</div><div class="flex gap-2 justify-end"></div>`;
            const row = box.lastElementChild;
            const close = () => { box.remove(); };
            (actions || []).forEach(a => {
                const b = document.createElement('button');
                b.className = 'px-3 py-1 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold';
                b.textContent = a.label;
                b.onclick = () => { close(); a.onClick && a.onClick(); };
                row.appendChild(b);
            });
            const x = document.createElement('button');
            x.className = 'px-3 py-1 rounded-lg bg-white border border-amber-200 text-amber-700 text-xs font-bold';
            x.textContent = '닫기';
            x.onclick = close;
            row.appendChild(x);
            container.appendChild(box);
            setTimeout(close, ms || 20000);
        }

        // ── 도구: 표시 설정 › 도구 › 📘 관용구 점검 ──
        // ============================================================
        // [냐냐 지적] 실용적으로 고치기 (2026-10-14)
        //   ① '단어 열기' 를 누르면 창이 닫히며 걸린 목록(26개)이 통째로 사라졌다 (como si 하나 고치고 나머지를 잃음).
        //     → 걸린 줄은 이 기기(localStorage)에 남긴다. 창을 닫거나 단어를 열어도 남고, 다시 열면 남은 것부터.
        //       단어 창을 닫으면 점검 창이 저절로 다시 뜬다.
        //       줄에는 단어 id · 관용구 iid · 그때 글자만 적고 그릴 때마다 단어장에서 다시 찾는다 —
        //       단어를 저장하면 객체가 통째로 바뀌기 때문. 글자가 바뀌었으면(손으로 고쳤으면) 줄을 뺀다,
        //       저장 뒤 점검이 새 글자를 다시 보니까.
        //   ② 수정 창만 열어 줘서 다 손으로 쳐야 했다.
        //     → 줄마다 '지금 / AI 추천' 을 나란히 두고, 어떤 경우인지 코드가 갈라 버튼을 단다:
        //       A  추천에 주인 단어(활용형 포함)가 있음 → [추천으로 바꾸기] 글자만 갈아끼움. iid 그대로라 점수·곡선 그대로
        //       B  추천이 낱말 하나 → [그 낱말 등록하기] 저장하면 옛 관용구 지울지 한 번 묻는다
        //       C1 추천 속 다른 낱말이 단어장에 있음 → [○○ 밑으로 옮겨 바꾸기] 점수·곡선도 옮긴다
        //       C2 단어장에 없음 → [새 단어 등록하고 옮기기] 등록 창에 단어+관용구 줄. 저장해야 옛 주인에서 뺀다 (새로 시작)
        //       모든 줄에 [괜찮음] [지우기] [단어 열기] 는 남긴다.
        //   ⚠️ 동사 원형으로 적은 틀 표현(¿Dónde estar (장소)?)은 냐냐님 약속이라 걸려도 [괜찮음] 쪽이다.
        // ============================================================
        let idiomCheckState = null;
        const IDIOM_CHECK_LS = 'nyanya_idiom_check_left';
        const IDIOM_ARTICLES = new Set('el la los las lo un una unos unas'.split(' '));
        const IDIOM_STOP = new Set(('el la los las lo un una unos unas a al del de en con por para sin sobre entre hasta desde hacia según tras ante contra '
            + 'y e o u ni que como si no me te se nos os le les mi mis tu tus su sus muy más').split(' '));
        //   주인으로 삼지 않는 흔한 동사 — hacer cola 는 hacer 가 아니라 la cola 밑이다
        const IDIOM_COMMON_VERBS = new Set('hacer tener estar ser ir dar poner pedir tomar haber llevar echar dejar quedar coger sacar meter venir salir'.split(' '));

        function allOwnIdiomPairs() {
            const out = [];
            (vocabulary || []).forEach(w => (Array.isArray(w.idioms) ? w.idioms : []).forEach(it => { if (it && String(it.idiom || '').trim()) out.push({ w, it }); }));
            return out;
        }
        function idiomNorm(s) {
            return String(s || '').toLowerCase().normalize('NFC')
                .replace(/\[[^\]]*\]|\([^)]*\)/g, ' ')
                .replace(/[¿?¡!.,;:…"'“”‘’«»\/~]/g, ' ')
                .replace(/\s+/g, ' ').trim();
        }
        function idiomTokens(s) { return idiomNorm(s).split(' ').filter(Boolean); }
        //   AI 추천이 'A / B' 로 둘을 주면 앞의 것을 쓴다
        function idiomCheckSug(r) { return String((r && r.suggestion) || '').split(/\s*[\/;]\s*/)[0].trim(); }
        //   단어 하나가 문장에서 보일 수 있는 모양 — 낱말 · 복수 · 형용사 성수 · 재귀동사 원형 · 등록한 활용형
        function idiomFormsOf(w) {
            const out = new Set();
            if (!w) return out;
            idiomTokens(w.word).filter(t => !IDIOM_STOP.has(t)).forEach(t => {
                out.add(t);
                if (w.pos === 'noun' || w.pos === 'adjective') { out.add(t + 's'); out.add(t + 'es'); }
                if (w.pos === 'adjective' && /o$/.test(t)) { const s = t.slice(0, -1); ['a', 'os', 'as'].forEach(x => out.add(s + x)); }
                if (/(ar|er|ir|ír)se$/.test(t)) out.add(t.slice(0, -2));
            });
            const walk = v => {
                if (!v) return;
                if (typeof v === 'string') { idiomTokens(v).forEach(t => { if (!IDIOM_STOP.has(t)) out.add(t); }); return; }
                if (typeof v === 'object') Object.keys(v).forEach(k => walk(v[k]));
            };
            if (w.pos === 'verb') { walk(w.conjugationsByTense); walk(w.conjugations); }
            return out;
        }
        function idiomBaseOf(w) {
            const t = idiomTokens(w && w.word).filter(x => !IDIOM_STOP.has(x));
            return t.length === 1 ? t[0] : '';
        }
        function idiomIsCommonVerb(w) {
            const b = idiomBaseOf(w);
            return !!b && (IDIOM_COMMON_VERBS.has(b) || IDIOM_COMMON_VERBS.has(b.replace(/se$/, '')));
        }
        //   낱말 하나짜리 단어만 — 모양 → 단어
        function idiomCheckVocabIndex() {
            const idx = new Map();
            (vocabulary || []).forEach(w => {
                if (!idiomBaseOf(w)) return;
                idiomFormsOf(w).forEach(f => { if (!idx.has(f)) idx.set(f, w); });
            });
            return idx;
        }
        //   이 줄은 어느 경우인가 → { kind: 'A'|'B'|'Bopen'|'self'|'C1'|'C2'|'', ... }
        function idiomCheckCase(r, w, idx) {
            const sug = idiomCheckSug(r);
            if (!sug || idiomNorm(sug) === idiomNorm(r.t)) return { kind: '' };
            const toks = idiomTokens(sug);
            const own = idiomFormsOf(w);
            const bare = toks.filter(t => !IDIOM_ARTICLES.has(t));
            if (bare.length === 1) {
                if (own.has(bare[0])) return { kind: 'self' };   // 추천이 이 단어 그 자체 — 관용구로 따로 둘 까닭이 없다
                const have = idx.get(bare[0]);
                return have ? { kind: 'Bopen', to: have } : { kind: 'B', head: sug.replace(/^(el|la|los|las|un|una)\s+/i, '') };
            }
            if (toks.some(t => own.has(t))) return { kind: 'A' };
            const content = toks.filter(t => !IDIOM_STOP.has(t));
            const hits = [];
            content.forEach(t => {
                const v = idx.get(t);
                if (v && v !== w && !idiomIsCommonVerb(v) && hits.indexOf(v) < 0) hits.push(v);
            });
            if (hits.length) return { kind: 'C1', to: hits.slice(0, 2) };
            const head = content.find(t => t.length >= 3 && !IDIOM_COMMON_VERBS.has(t) && !IDIOM_COMMON_VERBS.has(t.replace(/se$/, '')) && !idx.has(t));
            return head ? { kind: 'C2', head } : { kind: '' };
        }

        // ── 남은 목록 (이 기기) ──
        function idiomCheckLoadLeft() {
            try {
                const d = JSON.parse(localStorage.getItem(IDIOM_CHECK_LS) || 'null');
                return d && Array.isArray(d.rows) ? d : null;
            } catch (e) { return null; }
        }
        function idiomCheckSaveLeft() {
            const st = idiomCheckState;
            if (!st) return;
            try {
                if (!st.rows.length && !st.failed) localStorage.removeItem(IDIOM_CHECK_LS);
                else localStorage.setItem(IDIOM_CHECK_LS, JSON.stringify({ rows: st.rows, failed: st.failed || 0, d: st.savedDate || getLocalDateString() }));
            } catch (e) {}
        }
        //   줄 → 지금 단어장의 { w, it }. 없어졌거나 글자가 바뀌었거나 이미 봤음이면 null
        function idiomCheckResolve(r) {
            const w = r && (vocabulary || []).find(v => v.id === r.wid);
            const it = w && (Array.isArray(w.idioms) ? w.idioms : []).find(x => x && x.iid === r.iid);
            if (!it || String(it.idiom || '').trim() !== r.t || idiomIsVetted(it)) return null;
            return { w, it };
        }
        function idiomCheckPrune(st) {
            const before = st.rows.length;
            st.rows = st.rows.filter(r => idiomCheckResolve(r));
            if (st.rows.length !== before) idiomCheckSaveLeft();
        }
        function idiomCheckRowOf(f) {
            if (!f.it.iid && typeof ensureIdiomIds === 'function') ensureIdiomIds(f.w);
            return { wid: f.w.id, iid: f.it.iid, t: f.idiom, meaning: f.meaning, word: f.word,
                     verdict: f.verdict, suggestion: f.suggestion || '', region: f.region || '', why: f.why || '' };
        }

        function openIdiomCheckFromPanel(ev) {
            if (ev && ev.stopPropagation) ev.stopPropagation();
            closeDisplayPanel();
            openIdiomCheck();
        }
        function openIdiomCheck() {
            const modal = document.getElementById('idiom-check-modal');
            //   보는 중에 단어를 열었다가 다시 들어온 것 — 하던 것을 그대로 보여준다
            if (idiomCheckState && idiomCheckState.running) {
                idiomCheckState.awayForWord = false;
                modal.classList.remove('hidden');
                renderIdiomCheck();
                return;
            }
            const saved = idiomCheckLoadLeft();
            idiomCheckState = { running: false, cancelled: false, rows: saved ? saved.rows : [], done: 0, total: 0,
                                failed: saved ? (saved.failed || 0) : 0, waiting: 0, ran: false, savedDate: saved ? saved.d : '' };
            idiomCheckPrune(idiomCheckState);
            idiomCheckState.ran = idiomCheckState.rows.length > 0;
            idiomCheckFillScope();
            modal.classList.remove('hidden');
            renderIdiomCheck();
        }
        function idiomCheckFillScope() {
            const st = idiomCheckState;
            const listed = new Set(st.rows.map(r => r.wid + '::' + r.iid));
            const all = allOwnIdiomPairs(), fresh = all.filter(p => !idiomIsVetted(p.it) && !listed.has(p.w.id + '::' + p.it.iid));
            const sel = document.getElementById('idiom-check-scope');
            if (sel) {
                sel.innerHTML = `<option value="fresh">아직 안 본 것 (${fresh.length})</option><option value="all">전부 다시 (${all.length})</option>`;
                sel.disabled = false;
            }
        }
        function closeIdiomCheck() {
            if (idiomCheckState) { idiomCheckState.cancelled = true; idiomCheckSaveLeft(); }
            document.getElementById('idiom-check-modal').classList.add('hidden');
            idiomCheckState = null;
        }
        async function startIdiomCheck() {
            if (!hasGeminiApiKey()) { openApiKeyModal(); return; }
            const st = idiomCheckState;
            if (!st || st.running) return;
            const sel = document.getElementById('idiom-check-scope');
            const all = allOwnIdiomPairs();
            //   '아직 안 본 것' 은 남은 목록을 두고 그 밖의 것만 본다. '전부 다시' 는 목록도 새로 만든다
            if (sel && sel.value === 'all') st.rows = [];
            const listed = new Set(st.rows.map(r => r.wid + '::' + r.iid));
            const pairs = (sel && sel.value === 'all') ? all : all.filter(p => !idiomIsVetted(p.it) && !listed.has(p.w.id + '::' + p.it.iid));
            Object.assign(st, { running: true, done: 0, total: pairs.length, failed: 0, waiting: 0, retrying: 0, ran: true, savedDate: getLocalDateString() });
            if (sel) sel.disabled = true;
            renderIdiomCheck();
            const items = idiomVetItemsOf(pairs);
            const limiter = makeIdiomVetLimiter(13);
            let marked = 0;
            //   [냐냐 요청] 못 받아온 묶음은 끝에 한 번 더 (2026-10-14) — 1,258개 중 240개(40개 묶음 6개)를 못 받아왔다.
            //   그때 3.5 가 붐볐거나(503·무응답) 1분 한도에 걸린 것 — 같은 묶음을 나중에 보내니 3.7초에 다 왔다.
            //   그래서 다 돈 뒤 30초 쉬고, 못 받아온 것만 20개씩 작게 나눠 다시 보낸다. 그래도 안 되면 그때 '못 받아온 것' 으로 남긴다.
            const runBatches = async (list, size, failedOut) => {
                for (let i = 0; i < list.length; i += size) {
                    if (st.cancelled || idiomCheckState !== st) return false;
                    const batch = list.slice(i, i + size);
                    try {
                        const res = await idiomVetRun(batch, (s) => { st.waiting = s; if (idiomCheckState === st) renderIdiomCheck(); }, limiter);
                        res.passed.forEach(x => { markIdiomVetted(x.it); marked++; });
                        st.rows = st.rows.concat(res.flagged.map(idiomCheckRowOf));
                        res.missing.forEach(x => failedOut.push(x));
                    } catch (e) { console.error(e); batch.forEach(x => failedOut.push(x)); }
                    if (!st.retrying) st.done += batch.length;
                    idiomCheckSaveLeft();   // 도중에 창을 닫아도 짚은 것까지는 남게
                    if (idiomCheckState !== st) return false;
                    renderIdiomCheck();
                }
                return true;
            };
            let failedItems = [];
            const finish = () => { if (marked) saveToStorage(); };
            if (!await runBatches(items, IDIOM_VET_BATCH, failedItems)) { finish(); return; }
            if (failedItems.length) {
                st.retrying = failedItems.length;
                for (let left = 30; left > 0; left--) {
                    if (st.cancelled || idiomCheckState !== st) { finish(); return; }
                    st.waiting = left; renderIdiomCheck();
                    await new Promise(r => setTimeout(r, 1000));
                }
                st.waiting = 0;
                const again = [];
                if (!await runBatches(failedItems, 20, again)) { finish(); return; }
                failedItems = again;
                st.retrying = 0;
            }
            st.failed = failedItems.length;
            finish();
            st.running = false;
            idiomCheckSaveLeft();
            idiomCheckFillScope();
            renderIdiomCheck();
        }

        function renderIdiomCheck() {
            const st = idiomCheckState;
            const body = document.getElementById('idiom-check-body');
            if (!st || !body) return;
            const btn = document.getElementById('idiom-check-start');
            if (btn) btn.disabled = st.running;
            if (!st.ran) {
                body.innerHTML = `<div class="bg-sky-50 border border-sky-100 rounded-2xl p-3 text-xs text-sky-800 leading-relaxed font-medium">
                    📘 AI 가 관용구를 보고 <b>없는 말 · 더 흔한 말이 있는 것 · 한 지역 말</b>을 골라요.<br>
                    걸린 것만 한 번 더 보게 해서 <b>두 번 다</b> 걸린 것만 보여드려요. 통과한 건 '봤음' 으로 남아서 다음엔 건너뛰어요.<br>
                    걸린 목록은 창을 닫아도 남아요. 단어를 저장할 때도 새로 적은 관용구는 저절로 봐요.</div>`;
                return;
            }
            idiomCheckPrune(st);
            const p = st.total ? Math.round(st.done / st.total * 100) : 100;
            const failTxt = st.failed ? ` · 못 받아온 것 ${st.failed}개` : '';
            const head = st.running
                ? `<div class="bg-sky-50 border border-sky-100 rounded-2xl p-3 space-y-2">
                    <p class="text-xs font-bold text-sky-800">📘 보는 중… ${st.done}/${st.total} (${p}%) · 확인할 것 ${st.rows.length}개</p>
                    <div class="h-2 bg-white rounded-full overflow-hidden"><div class="h-full bg-sky-500 transition-all" style="width:${p}%"></div></div>
                    ${st.retrying ? `<p class="text-[11px] font-bold text-amber-600">🔁 못 받아온 ${st.retrying}개를 ${st.waiting ? `${st.waiting}초 뒤에 ` : ''}다시 보는 중이에요</p>`
                        : (st.waiting ? `<p class="text-[11px] font-bold text-amber-600">⏳ AI 무료 한도에 걸려서 ${st.waiting}초 쉬었다가 이어서 해요</p>` : '')}
                    <p class="text-[10px] text-sky-500">무료 한도(1분 15번)에 안 걸리게 천천히 보내요 · 창을 닫으면 중단돼요 (본 것·짚은 것은 남아요)</p></div>`
                : (st.total
                    ? `<p class="text-[11px] font-bold text-sky-800">📘 ${st.total}개 봤어요 · 확인할 것 ${st.rows.length}개${failTxt}</p>`
                    : `<p class="text-[11px] font-bold text-sky-800">📘 지난 점검${st.savedDate ? `(${escapeHtml(st.savedDate.slice(5).replace('-', '/'))})` : ''}에서 남은 것 ${st.rows.length}개${failTxt}</p>`)
                  + (!st.rows.length ? `<div class="bg-emerald-50 border border-emerald-100 rounded-2xl p-3 text-xs text-emerald-700 font-bold">${st.total ? '전부 실제로 쓰는 말이에요 ✨' : '남은 것이 없어요 ✨'}</div>` : '');
            const idx = st.rows.length ? idiomCheckVocabIndex() : null;
            const b = (cls) => `px-2 py-1 rounded-lg text-[11px] font-bold ${cls}`;
            const btnGo = b('bg-emerald-600 hover:bg-emerald-700 text-white');
            body.innerHTML = head + st.rows.map((r, i) => {
                const hit = idiomCheckResolve(r);
                const c = idiomCheckCase(r, hit.w, idx);
                const sug = idiomCheckSug(r);
                let action = '', hint = '';
                if (c.kind === 'A') {
                    action = `<button onclick="idiomCheckReplace(${i})" class="${btnGo}">추천으로 바꾸기</button>`;
                    hint = '글자만 바꿔요 · 점수·곡선 그대로';
                } else if (c.kind === 'B') {
                    action = `<button onclick="idiomCheckRegister(${i})" class="${btnGo}">${escapeHtml(c.head)} 등록하기</button>`;
                    hint = '저장하면 옛 관용구를 지울지 여쭤봐요';
                } else if (c.kind === 'Bopen') {
                    action = `<button onclick="idiomCheckOpenWord('${c.to.id}')" class="${btnGo}">${escapeHtml(c.to.word)} 열기</button>`;
                    hint = '추천 낱말은 이미 단어장에 있어요';
                } else if (c.kind === 'self') {
                    hint = `추천이 '${escapeHtml(hit.w.word)}' 그 자체예요 — 관용구로 따로 안 둬도 돼요`;
                } else if (c.kind === 'C1') {
                    action = c.to.map(v => `<button onclick="idiomCheckMove(${i}, '${v.id}')" class="${btnGo}">${escapeHtml(v.word)} ${idiomCheckDupIn(v, sug) ? '에 이미 있음 · 합치기' : '밑으로 옮겨 바꾸기'}</button>`).join('');
                    hint = '점수·곡선도 같이 옮겨요';
                } else if (c.kind === 'C2') {
                    action = `<button onclick="idiomCheckRegister(${i})" class="${btnGo}">새 단어 등록하고 옮기기</button>`;
                    hint = `'${escapeHtml(c.head)}' 로 등록 창을 열어요 · 저장해야 옮겨지고 새로 시작해요`;
                }
                const asking = st.askDel === r.wid + '::' + r.iid;
                return `
                <div class="bg-white border border-slate-200 rounded-2xl p-3 space-y-2">
                    <div class="flex items-center gap-2">
                        <span class="text-[11px] text-slate-400 font-bold truncate">${escapeHtml(hit.w.word)}</span>
                        <span class="shrink-0 text-[10px] font-bold rounded-full px-2 py-0.5 ${r.verdict === 'wrong' ? 'text-rose-600 bg-rose-50' : r.verdict === 'regional' ? 'text-sky-700 bg-sky-50' : 'text-amber-700 bg-amber-50'}">${escapeHtml(IDIOM_VERDICT_LABEL[r.verdict] || r.verdict)}${r.region ? ` (${escapeHtml(r.region)})` : ''}</span>
                    </div>
                    <div class="grid grid-cols-2 gap-2">
                        <div class="rounded-xl bg-slate-50 border border-slate-100 p-2 min-w-0">
                            <p class="text-[10px] font-bold text-slate-400">지금</p>
                            <p class="text-sm font-extrabold text-slate-800 break-words">${escapeHtml(r.t)}</p>
                            <p class="text-[11px] text-slate-500 break-words">${escapeHtml(hit.it.idiomMeaning || r.meaning || '(뜻 없음)')}</p>
                        </div>
                        <div class="rounded-xl ${sug ? 'bg-emerald-50 border-emerald-100' : 'bg-slate-50 border-slate-100'} border p-2 min-w-0">
                            <p class="text-[10px] font-bold ${sug ? 'text-emerald-600' : 'text-slate-400'}">AI 추천</p>
                            <p class="text-sm font-extrabold ${sug ? 'text-emerald-800' : 'text-slate-400'} break-words">${sug ? escapeHtml(r.suggestion) : '(없음)'}</p>
                        </div>
                    </div>
                    ${r.why ? `<p class="text-[11px] text-slate-500">${escapeHtml(r.why)}</p>` : ''}
                    <div class="flex flex-wrap items-center gap-1.5">
                        ${action}
                        <button onclick="idiomCheckOk(${i})" class="${b('bg-white border border-slate-200 text-slate-500 hover:bg-slate-100')}">괜찮음</button>
                        <button onclick="idiomCheckDelete(${i})" class="${asking ? b('bg-rose-600 hover:bg-rose-700 text-white') : b('bg-white border border-rose-200 text-rose-500 hover:bg-rose-50')}">${asking ? '정말 지울까요?' : '지우기'}</button>
                        <button onclick="idiomCheckOpenWord('${r.wid}')" class="${b('bg-sky-600 hover:bg-sky-700 text-white')}">단어 열기</button>
                    </div>
                    ${hint ? `<p class="text-[10px] text-slate-400">${hint}</p>` : ''}
                </div>`;
            }).join('');
        }

        // ── 줄 버튼 ──
        function idiomCheckRow(i) {
            const st = idiomCheckState, r = st && st.rows[i];
            const hit = r && idiomCheckResolve(r);
            return hit ? Object.assign({ r }, hit) : null;
        }
        //   단어장을 바꾼 뒤 — 저장하고, 줄을 빼고, 카드와 창을 다시 그린다
        function idiomCheckAfterChange(r, msg) {
            const st = idiomCheckState;
            if (st && r) st.rows = st.rows.filter(x => !(x.wid === r.wid && x.iid === r.iid));
            if (st) { st.askDel = ''; idiomCheckSaveLeft(); }
            saveToStorage();
            if (typeof renderWordList === 'function') renderWordList();
            if (typeof restoreExpandedCards === 'function') restoreExpandedCards();
            renderIdiomCheck();
            if (msg) showToast(msg, 'success');
        }
        //   [괜찮음] — 이 글자로 봤음 표시를 남겨 다음 점검에서 건너뛴다
        function idiomCheckOk(i) {
            const x = idiomCheckRow(i);
            if (!x) return;
            markIdiomVetted(x.it);
            idiomCheckAfterChange(x.r);
        }
        //   [지우기] — 한 번 더 눌러야 지운다 (확인창은 이 창 밑에 깔려서 안 쓴다)
        function idiomCheckDelete(i) {
            const st = idiomCheckState, x = idiomCheckRow(i);
            if (!x) return;
            const key = x.r.wid + '::' + x.r.iid;
            if (st.askDel !== key) { st.askDel = key; renderIdiomCheck(); return; }
            removeIdiomFromWord(x.w, x.it);
            idiomCheckAfterChange(x.r, `"${x.r.t}" 를 지웠어요`);
        }
        //   A [추천으로 바꾸기] — 관용구 글자만 갈아끼운다. iid 가 그대로라 점수·곡선·같이 걸린 단어도 그대로
        function idiomCheckReplace(i) {
            const x = idiomCheckRow(i);
            const sug = x && idiomCheckSug(x.r);
            if (!sug) return;
            x.it.idiom = sug;
            markIdiomVetted(x.it);   // AI 가 준 말이라 다시 묻지 않는다
            idiomCheckAfterChange(x.r, `"${x.r.t}" → "${sug}" 로 바꿨어요 (기록 그대로)`);
        }
        //   C1 [○○ 밑으로 옮겨 바꾸기] — 옛 주인에서 빼고 새 주인 밑에 추천 글자로. 점수·곡선도 옮긴다
        function idiomCheckMove(i, toId) {
            const x = idiomCheckRow(i);
            const sug = x && idiomCheckSug(x.r);
            const to = (vocabulary || []).find(v => v.id === toId);
            if (!sug || !to || to === x.w) return;
            if (!Array.isArray(to.idioms)) to.idioms = [];
            const dup = idiomCheckDupIn(to, sug);
            removeIdiomFromWord(x.w, x.it);
            if (dup) {
                //   이미 있으면 그 줄로 합친다 — 그쪽에 기록이 없을 때만 옛 기록을 넘긴다
                if (!dup.iid && typeof ensureIdiomIds === 'function') ensureIdiomIds(to);
                const from = `${x.w.id}::${x.it.iid}`, into = `${to.id}::${dup.iid}`;
                [idiomScores, idiomReview].forEach(store => {
                    if (store && store[from] && !store[into]) { store[into] = store[from]; delete store[from]; }
                    s3('idiom', from); s3('idiom', into);
                });
            } else {
                const moved = Object.assign({}, x.it, { idiom: sug });
                if (Array.isArray(moved.alsoUnder)) {
                    moved.alsoUnder = moved.alsoUnder.filter(id => id !== to.id);
                    if (!moved.alsoUnder.length) delete moved.alsoUnder;
                }
                markIdiomVetted(moved);
                to.idioms.push(moved);
                moveIdiomRecords(x.w.id, x.it, to.id);
            }
            idiomCheckAfterChange(x.r, dup ? `"${to.word}" 에 이미 있는 "${dup.idiom}" 로 합쳤어요`
                                           : `"${sug}" 를 "${to.word}" 밑으로 옮겼어요 (기록 같이)`);
        }
        function idiomCheckDupIn(w, text) {
            return (Array.isArray(w && w.idioms) ? w.idioms : []).find(t => t && idiomNorm(t.idiom) === idiomNorm(text)) || null;
        }
        //   B [그 낱말 등록하기] · C2 [새 단어 등록하고 옮기기] — 등록 창을 채워 연다. 낱말은 냐냐님이 바꿔도 된다 (empapado → empapar)
        function idiomCheckRegister(i) {
            const st = idiomCheckState, x = idiomCheckRow(i);
            if (!x) return;
            const c = idiomCheckCase(x.r, x.w, idiomCheckVocabIndex());
            if (c.kind !== 'B' && c.kind !== 'C2') return;
            st.pendingReg = { kind: c.kind, wid: x.r.wid, iid: x.r.iid, t: x.r.t };
            idiomCheckAwayForWord();
            openWordModal(null);
            document.getElementById('input-word').value = c.head;
            if (c.kind === 'C2') {
                addIdiomRow(idiomCheckSug(x.r), x.it.idiomMeaning || x.r.meaning || '');
                const box = document.getElementById('idiom-fields-box');
                const icon = document.getElementById('idiom-toggle-icon');
                if (box) box.classList.remove('hidden');
                if (icon) icon.className = "fa-solid fa-minus text-xs";
            }
        }
        //   [단어 열기] — 점검 창은 숨겨만 두고, 단어 창을 닫으면 다시 띄운다 (목록은 그대로)
        function idiomCheckOpenWord(id) {
            idiomCheckAwayForWord();
            openWordModal(id);
        }
        function idiomCheckAwayForWord() {
            const st = idiomCheckState;
            if (!st) return;
            st.awayForWord = true;
            st.askDel = '';
            document.getElementById('idiom-check-modal').classList.add('hidden');
        }
        //   closeWordModal 이 부른다. 유의어 채우기·확인창이 이어서 뜨면 그게 다 끝난 뒤에 띄운다
        function idiomCheckBackFromWord() {
            const st = idiomCheckState;
            if (!st || !st.awayForWord || st.backWaiting) return;
            st.backWaiting = true;
            afterWordFlowDone(() => idiomCheckState === st && st.awayForWord, () => {
                st.backWaiting = false;
                st.awayForWord = false;
                st.pendingReg = null;   // 등록 창을 그냥 닫았으면 옛 관용구는 그대로
                document.getElementById('idiom-check-modal').classList.remove('hidden');
                if (!st.running) idiomCheckFillScope();
                renderIdiomCheck();
            }, () => { st.backWaiting = false; });
        }
        //   performSaveWord 가 새 단어를 저장한 직후 부른다 — 점검 창에서 연 등록이면 옛 관용구를 정리한다
        function idiomCheckAfterNewWord(wordObj) {
            const st = idiomCheckState, pend = st && st.pendingReg;
            if (!pend) return;
            st.pendingReg = null;
            const r = st.rows.find(x => x.wid === pend.wid && x.iid === pend.iid);
            const hit = r && idiomCheckResolve(r);
            if (!hit) return;
            if (pend.kind === 'C2') {
                //   새 단어 밑에 추천 글자로 새로 들어갔다 — 옛 주인에서 뺀다 (점수는 새로 시작)
                removeIdiomFromWord(hit.w, hit.it);
                idiomCheckAfterChange(r);
                showToast(`"${pend.t}" 는 ${hit.w.word} 에서 뺐어요 — "${wordObj.word}" 밑에서 새로 시작해요`, 'info');
                return;
            }
            showActionNotice(`📘 "${escapeHtml(wordObj.word)}" 를 등록했어요.<br>옛 관용구 <b>${escapeHtml(pend.t)}</b> (${escapeHtml(hit.w.word)}) 는 지울까요?`, [
                { label: '지우기', onClick: () => {
                    const h = idiomCheckResolve(r);
                    if (h) { removeIdiomFromWord(h.w, h.it); idiomCheckAfterChange(r, `"${pend.t}" 를 지웠어요`); }
                } },
                { label: '남겨두기', onClick: () => {
                    const h = idiomCheckResolve(r);
                    if (h) { markIdiomVetted(h.it); idiomCheckAfterChange(r); }
                } }
            ], 60000);
        }

        // 화면에 쓸 실제 분류. 라벨이 불규칙인데 형태가 규칙형이면 규칙으로 돌려준다.
        function resolveTenseIrregularity(word, tenseKey, verbClass, irrType) {
            if (verbClass !== 'irregular') return { verbClass: verbClass, irrType: irrType };
            if (tenseLooksRegular(word, tenseKey)) return { verbClass: 'regular', irrType: 'none' };
            return { verbClass: verbClass, irrType: irrType };
        }

        // 블록 하나의 입력칸을 시제 종류에 맞게 렌더 (기존 입력값 최대한 보존)
        function renderBlockInputs(block) {
            const tense = block.querySelector('.conj-block-tense').value;
            const box = block.querySelector('.conj-block-inputs');
            const prev = readBlockConj(block);
            if (isSingleTense(tense)) {
                // [냐냐 지적] 과거분사 칸에도 '현재분사 (gerundio)' 라고 떠 있었다 — 시제에 맞춰 적는다
                const single = { gerundio: { label: '현재분사 (gerundio)', ph: 'teniendo' },
                                 participio: { label: '과거분사 (participio)', ph: 'tenido' } }[tense]
                            || { label: '한 칸', ph: '' };
                box.innerHTML = `<div class="space-y-1"><span class="text-[10px] font-bold text-slate-400">${single.label}</span><input type="text" data-person="form" placeholder="${single.ph}" autocomplete="off" class="conj-cell w-full bg-white px-3 py-2 rounded-lg border border-slate-200 text-sm text-center focus:outline-none font-semibold"></div>`;
                const el = box.querySelector('[data-person="form"]'); if (el && prev.form) el.value = prev.form;
            } else {
                box.innerHTML = `<div class="grid grid-cols-3 gap-2">` + CONJ_PERSON_KEYS.map((p, i) =>
                    `<div class="space-y-1"><span class="text-[10px] font-bold text-slate-400">${CONJ_PERSON_LABELS[i]}</span><input type="text" data-person="${p}" autocomplete="off" class="conj-cell w-full bg-white px-2 py-1.5 rounded-lg border border-slate-200 text-xs text-center focus:outline-none font-semibold"></div>`
                ).join('') + `</div>`;
                CONJ_PERSON_KEYS.forEach(p => { const el = box.querySelector(`[data-person="${p}"]`); if (el && prev[p]) el.value = prev[p]; });
            }
            paintTenseBlock(block);
        }
        // [냐냐 지적] 편집 화면에서 시제·유형과 상관없이 yo 칸만 늘 파랬다 (2026-10-07) — 현재시제 '1인칭' 만 생각하고 박아 둔 것.
        //   조회 화면(getConjugationCellMarkup)·퀴즈와 같은 잣대로 그 블록의 유형을 보고 칠한다. 유형을 바꾸면 바로 다시 칠한다.
        function irregularPersonsOf(irrType) {
            const t = String(irrType || '');
            const all = ['yo', 'tu', 'el', 'nos', 'vos', 'ellos'];
            if (!t || t === 'none') return [];
            if (t.includes('완전 불규칙') || t.includes('-ducir')) return all;
            if (t.startsWith('3인칭')) return ['el', 'ellos'];   // 부정과거 — 아래 현재시제 e ➡️ i 보다 먼저
            const s = new Set();
            if (t.includes('1인칭')) s.add('yo');
            if (t.includes('e ➡️ ie') || t.includes('o ➡️ ue') || t.includes('e ➡️ i') || t.includes('u ➡️ ue') || t.includes('악센트 변형')) ['yo', 'tu', 'el', 'ellos'].forEach(p => s.add(p));
            return [...s];
        }
        function paintTenseBlock(block) {
            if (!block) return;
            const cls = (block.querySelector('.conj-block-class') || {}).value;
            const irr = (block.querySelector('.conj-block-irr') || {}).value;
            const isIrr = cls === 'irregular' && !!irr && irr !== 'none';
            const on = isIrr ? irregularPersonsOf(irr) : [];
            block.querySelectorAll('.conj-block-inputs .conj-cell').forEach(el => {
                const blue = el.dataset.person === 'form' ? isIrr : on.includes(el.dataset.person);
                el.classList.toggle('text-blue-600', blue);
                el.classList.toggle('font-bold', blue);
                el.classList.toggle('font-semibold', !blue);
            });
        }
        function readBlockConj(block) {
            const d = {};
            block.querySelectorAll('.conj-block-inputs .conj-cell').forEach(el => { d[el.dataset.person] = el.value.trim(); });
            return d;
        }
        function fillBlockConj(block, data) {
            data = data || {};
            block.querySelectorAll('.conj-block-inputs .conj-cell').forEach(el => { const k = el.dataset.person; if (data[k]) el.value = data[k]; });
        }

        function addTenseBlock(tenseKey, data, vcVal, irrVal) {
            const box = document.getElementById('conj-tense-blocks');
            if (!box) return;
            if (!tenseKey) { // '+ 시제 추가' 버튼: 아직 안 쓴 시제 중 첫 번째로 (자동 생성 시제는 건너뜀)
                const used = [...box.querySelectorAll('.conj-block-tense')].map(s => s.value);
                tenseKey = TENSE_TYPE_OPTIONS.map(o => o.key).find(k => !used.includes(k)) || 'presente';
                data = {}; vcVal = 'regular'; irrVal = 'none';
            }
            const isRegular = (vcVal !== 'irregular');
            const block = document.createElement('div');
            block.className = 'conj-tense-block bg-white rounded-xl border border-slate-200 p-2.5 space-y-2';
            // 자동 생성 시제(현재진행)는 고를 수 없다 — 현재분사에서 만들어지므로
            const tenseOpts = TENSE_TYPE_OPTIONS
                .map(o => `<option value="${o.key}" ${o.key === tenseKey ? 'selected' : ''}>${o.label}</option>`).join('');
            const irrOpts = irrOptionsHtml(tenseKey, irrVal);
            block.innerHTML = `
                <div class="flex items-center gap-1 flex-wrap">
                    <select class="conj-block-tense flex-1 min-w-[104px] bg-indigo-50 px-2 py-1 rounded-lg border border-indigo-200 text-[11px] font-bold text-indigo-700 focus:outline-none" onchange="onBlockTenseChange(this)">${tenseOpts}</select>
                    <select class="conj-block-class bg-white px-1.5 py-1 rounded-lg border border-slate-200 text-[11px] font-medium focus:outline-none" onchange="onBlockClassChange(this)">
                        <option value="regular" ${isRegular ? 'selected' : ''}>규칙</option>
                        <option value="irregular" ${!isRegular ? 'selected' : ''}>불규칙</option>
                    </select>
                    <select class="conj-block-irr bg-white px-1.5 py-1 rounded-lg border border-slate-200 text-[11px] font-medium focus:outline-none" onchange="paintTenseBlock(this.closest('.conj-tense-block'))" ${isRegular ? 'disabled' : ''}>${irrOpts}</select>
                    <button type="button" onclick="aiFillBlock(this)" title="이 시제만 AI 추천 (빈칸만 채움)" class="w-7 h-7 shrink-0 rounded-lg bg-violet-500 hover:bg-violet-600 text-white flex items-center justify-center transition-all"><i class="fa-solid fa-wand-magic-sparkles text-[10px]"></i></button>
                    <button type="button" onclick="removeTenseBlock(this)" title="이 시제 삭제" class="w-7 h-7 shrink-0 rounded-lg bg-slate-50 hover:bg-rose-50 hover:text-rose-500 text-slate-400 flex items-center justify-center transition-all"><i class="fa-solid fa-minus text-[10px]"></i></button>
                </div>
                <div class="conj-block-inputs"></div>
            `;
            box.appendChild(block);
            renderBlockInputs(block);
            fillBlockConj(block, data);
        }

        // [냐냐 요청] 시제를 바꾸면 불규칙 유형 목록도 그 시제 것으로 다시 그린다.
        //   (예전엔 블록을 만들 때 한 번만 그려서, 현재분사 블록에도 '1인칭' 같은 현재시제 전용 항목이 남아 있었다)
        function onBlockTenseChange(sel) {
            const block = sel.closest('.conj-tense-block');
            const irr = block.querySelector('.conj-block-irr');
            if (irr) {
                const cur = irr.value;
                irr.innerHTML = irrOptionsHtml(sel.value, cur);
                if (irr.value === 'none' && cur !== 'none') {
                    // 새 시제엔 없는 유형이었으면 규칙으로 되돌림 (엉뚱한 유형이 남지 않게)
                    const cls = block.querySelector('.conj-block-class');
                    if (cls) cls.value = 'regular';
                    irr.disabled = true;
                }
            }
            renderBlockInputs(block);
        }
        function onBlockClassChange(sel) {
            const block = sel.closest('.conj-tense-block');
            const irr = block.querySelector('.conj-block-irr');
            const tense = block.querySelector('.conj-block-tense').value;
            if (sel.value === 'irregular') {
                irr.disabled = false;
                if (irr.value === 'none') irr.value = irregularTypesFor(tense).find(o => o !== 'none') || 'none';
            }
            else { irr.disabled = true; irr.value = 'none'; }
            paintTenseBlock(block);
        }
        function removeTenseBlock(btn) { const b = btn.closest('.conj-tense-block'); if (b) b.remove(); }

        // 모든 블록에서 시제별 변형 수집 (같은 시제 중복 시 마지막 블록 우선)
        function collectConjByTense() {
            const result = {};
            document.querySelectorAll('#conj-tense-blocks .conj-tense-block').forEach(block => {
                const tense = block.querySelector('.conj-block-tense').value;
                const d = readBlockConj(block);
                if (isSingleTense(tense)) { if ((d.form || '').trim()) result[tense] = { form: d.form.trim() }; }
                else if (CONJ_PERSON_KEYS.some(p => (d[p] || '').trim())) result[tense] = d;
            });
            return result;
        }
        // 시제별 규칙/불규칙 + 불규칙유형 수집
        function collectVerbInfoByTense() {
            const irregularByTense = {}, verbClassByTense = {};
            document.querySelectorAll('#conj-tense-blocks .conj-tense-block').forEach(block => {
                const tense = block.querySelector('.conj-block-tense').value;
                const cls = block.querySelector('.conj-block-class').value;
                const it = block.querySelector('.conj-block-irr').value;
                verbClassByTense[tense] = cls;
                if (cls === 'irregular' && it && it !== 'none') irregularByTense[tense] = it;
            });
            return { irregularByTense, verbClassByTense };
        }

        // 단어의 저장된 시제들로 블록을 다시 그림 (현재시제는 항상 하나 보장)
        function initConjBlocks(word) {
            const box = document.getElementById('conj-tense-blocks');
            if (!box) return;
            box.innerHTML = '';
            const byTense = (word && word.conjugationsByTense && Object.keys(word.conjugationsByTense).length) ? word.conjugationsByTense : (word && word.conjugations ? { presente: word.conjugations } : {});
            const irrByTense = (word && word.irregularByTense) || {};
            const vcByTense = (word && word.verbClassByTense) || {};
            // 자동 생성 시제(현재진행)는 입력 블록을 만들지 않는다 — 저장된 값이 있어도 그대로 보존만 됨
            let tenses = TENSE_TYPE_OPTIONS.map(o => o.key).filter(k => byTense[k]);
            if (!tenses.includes('presente')) tenses.unshift('presente'); // 현재시제 블록은 항상 하나
            tenses.forEach(t => {
                const rawVc = vcByTense[t] || ((t === 'presente' && word && word.verbClass) ? word.verbClass : (irrByTense[t] ? 'irregular' : 'regular'));
                const rawIrr = irrByTense[t] || ((t === 'presente' && word && word.irregularType) ? word.irregularType : 'none');
                // 조회 화면과 같은 것을 보여준다. 여기만 '불규칙'으로 열리면 카드와 어긋나 보인다.
                //   이 상태로 저장하면 잘못 적힌 값도 같이 바로잡힌다.
                const r = resolveTenseIrregularity(word, t, rawVc, rawIrr);
                addTenseBlock(t, byTense[t] || {}, r.verbClass, r.irrType);
            });
        }

        // AI로 현재 블록 시제만 추천 (빈칸만 채움, 기존 입력 보존)
        async function aiFillBlock(btn) {
            const block = btn.closest('.conj-tense-block');
            const wordInput = document.getElementById('input-word');
            const infinitive = (wordInput ? wordInput.value : '').trim().replace(/^(el|la|los|las)\s+/, '');
            if (!infinitive) { showToast("먼저 동사 원형을 입력해 주세요!", "error"); return; }
            if (!(typeof hasGeminiApiKey === 'function' && hasGeminiApiKey())) { openApiKeyModal(); return; }
            const tenseSel = block.querySelector('.conj-block-tense');
            const tense = tenseSel.value;
            const label = tenseSel.selectedOptions[0].text;
            const orig = btn.innerHTML; btn.disabled = true; btn.innerHTML = '<i class="fa-solid fa-spinner animate-spin text-[10px]"></i>';
            const seq = _wordFormSeq;
            try {
                if (isSingleTense(tense)) {
                    // [냐냐 요청] 1칸짜리 시제는 형태와 함께 불규칙 갈래도 같이 받아 콤보박스에 채운다
                    // [냐냐 지적] 여기가 현재분사 규칙으로 고정돼 있었다 — 과거분사 블록에서 눌러도
                    //   현재분사 규칙으로 물어보고 갈래도 현재분사 목록으로 받았다. 시제를 따라간다.
                    const schema = { type: "OBJECT", properties: { form: { type: "STRING" }, irregular: { type: "STRING", enum: irregularTypesFor(tense) } }, required: ["form", "irregular"] };
                    const resp = await callGemini(`${tenseRulePrompt(tense)}\n\nVerb: "${infinitive}". JSON: {"form":"...","irregular":"..."}`, `Return ONLY JSON.`, schema, 'minimal');
                    const data = extractAndParseJson(resp);
                    if (wordFormGone(seq)) return;   // 창이 바뀌었다 — 다른 단어 창에 넣지 않는다
                    const el = block.querySelector('[data-person="form"]'); if (el && !el.value.trim()) el.value = (data.form || '').trim();
                    applySingleTenseIrregular(block, tense, data.irregular);
                } else {
                    const schema = { type: "OBJECT", properties: { yo: { type: "STRING" }, tu: { type: "STRING" }, el: { type: "STRING" }, nos: { type: "STRING" }, vos: { type: "STRING" }, ellos: { type: "STRING" } }, required: ["yo", "tu", "el", "nos", "vos", "ellos"] };
                    const resp = await callGemini(`${tenseRulePrompt(tense)}\n\nVerb: "${infinitive}". Return JSON: {"yo","tu","el","nos","vos","ellos"}`, `Return ONLY JSON.`, schema, 'minimal');
                    const data = extractAndParseJson(resp);
                    if (wordFormGone(seq)) return;
                    CONJ_PERSON_KEYS.forEach(p => { const el = block.querySelector(`[data-person="${p}"]`); if (el && !el.value.trim()) el.value = (data[p] || '').trim(); });
                }
                showToast(`${label} 추천 완료! (빈칸만 채웠어요)`, "success");
            } catch (e) {
                console.error(e);
                showToast((typeof describeGeminiError === 'function') ? describeGeminiError(e) : "AI 추천 실패", "error");
            } finally { btn.disabled = false; btn.innerHTML = orig; }
        }

        // ============================================================
        // [냐냐 요청] 시제 일괄 추가
        //   시제를 하나 고르면, 그 시제가 비어 있는 동사를 AI가 묶음으로 채우고
        //   같은 목록을 AI가 한 번 더 풀게 해서 두 답이 갈린 것만 ⚠️로 올려 준다.
        //   (전부 눈으로 확인할 필요 없이, 갈린 것만 보면 됨)
        // ============================================================
        const BULK_BATCH = 20;    // 한 번에 물어볼 동사 수 (응답이 잘리지 않는 선)
        let bulkConjState = null; // { tense, targets, rows, running, cancelled, failed }

        // 일괄 추가로 채울 수 있는 시제 (자동 생성 시제인 현재진행은 제외)
        function bulkTenseOptions() { return TENSE_TYPE_OPTIONS.slice(); }

        function verbKey(s) {
            return String(s || '').toLowerCase().trim()
                .normalize('NFD').replace(/[̀-ͯ]/g, '')
                .replace(/[^a-z]/g, '');
        }
        function sameForm(a, b) {
            return String(a || '').toLowerCase().trim() === String(b || '').toLowerCase().trim();
        }
        // 두 응답이 같은 답인지 (1칸 시제는 form, 나머지는 6인칭 전부)
        function sameConj(tense, a, b) {
            const keys = isSingleTense(tense) ? ['form'] : CONJ_PERSON_KEYS;
            return keys.every(k => sameForm(a[k], b[k]));
        }
        // 사람이 읽을 한 줄 (1칸이면 그 형태, 6칸이면 · 로 이어서)
        function conjOneLine(tense, c) {
            const keys = isSingleTense(tense) ? ['form'] : CONJ_PERSON_KEYS;
            return keys.map(k => (c[k] || '')).filter(Boolean).join(' · ');
        }
        function verbsMissingTense(tense) {
            return vocabulary.filter(v => v.pos === 'verb' && !hasConjValues(getTenseConj(v, tense)));
        }

        // [냐냐 요청] 표시 설정 패널 안에서 열기 — 패널을 닫고 모달을 띄운다
        //   (패널의 위임 리스너가 삼키지 않도록 여기서 직접 전파를 끊는다)
        function openBulkConjFromPanel(ev) {
            if (ev && ev.stopPropagation) ev.stopPropagation();
            closeDisplayPanel();
            openBulkConj();
        }

        //   [냐냐 요청] 시제를 지정해서 열 수 있다 — 맨 위 알림의 칩이 그 시제로 바로 연다.
        function openBulkConj(tense) {
            const start = TENSE_TYPE_OPTIONS.some(o => o.key === tense) ? tense : 'gerundio';
            bulkConjState = { tense: start, targets: [], rows: [], running: false, cancelled: false, failed: [] };
            const modal = document.getElementById('bulk-conj-modal');
            if (modal) modal.classList.remove('hidden');
            const sel = document.getElementById('bulk-conj-tense');
            if (sel) {
                sel.innerHTML = bulkTenseOptions().map(o => `<option value="${o.key}" ${o.key === bulkConjState.tense ? 'selected' : ''}>${escapeHtml(o.label)}</option>`).join('');
                sel.disabled = false;
            }
            onBulkTenseChange();
        }
        function closeBulkConj() {
            if (bulkConjState) bulkConjState.cancelled = true; // 진행 중이면 중단
            const modal = document.getElementById('bulk-conj-modal');
            if (modal) modal.classList.add('hidden');
            bulkConjState = null;
        }
        function onBulkTenseChange() {
            const st = bulkConjState;
            if (!st || st.running) return;
            const sel = document.getElementById('bulk-conj-tense');
            st.tense = (sel && sel.value) || 'gerundio';
            st.targets = verbsMissingTense(st.tense);
            st.rows = []; st.failed = [];
            renderBulkConjIntro();
        }
        function setBulkConjAction(label, handler, disabled) {
            const btn = document.getElementById('bulk-conj-action');
            if (!btn) return;
            btn.innerText = label;
            btn.disabled = !!disabled;
            btn.classList.toggle('hidden', !handler);
            btn.onclick = handler || null;
        }
        // 문장에 넣을 짧은 이름 — 괄호 설명은 뗀다 ('현재분사 (gerundio · 1칸)' → '현재분사')
        function bulkTenseLabel(tense) {
            const o = TENSE_TYPE_OPTIONS.find(t => t.key === tense);
            return o ? o.label.replace(/\s*\(.*\)\s*$/, '') : tense;
        }

        function renderBulkConjIntro() {
            const st = bulkConjState;
            const body = document.getElementById('bulk-conj-body');
            const sub = document.getElementById('bulk-conj-sub');
            if (!st || !body) return;
            const verbCount = vocabulary.filter(v => v.pos === 'verb').length;
            const n = st.targets.length;
            if (sub) sub.innerText = `등록된 동사 ${verbCount}개 중 ${n}개가 비어 있어요`;
            if (n === 0) {
                body.innerHTML = `<div class="text-center py-10 text-slate-400 text-sm font-bold">모든 동사에 ${escapeHtml(bulkTenseLabel(st.tense))}이(가) 이미 있어요 🎉</div>`;
                setBulkConjAction('', null, false);
                return;
            }
            setBulkConjAction('AI로 채우기', startBulkConj, false);
            body.innerHTML = `
                <div class="bg-violet-50 border border-violet-100 rounded-2xl p-3 text-xs text-violet-700 leading-relaxed font-medium">
                    <b>${n}개</b> 동사의 <b>${escapeHtml(bulkTenseLabel(st.tense))}</b>을(를) AI가 만들고, <b>같은 목록을 AI가 한 번 더</b> 풀어서 맞춰봐요.<br>
                    두 답이 갈린 것만 ⚠️로 표시되니 그것만 확인하시면 돼요.
                </div>
                <div class="max-h-52 overflow-y-auto flex flex-wrap gap-1.5">
                    ${st.targets.map(v => `<span class="text-[11px] font-bold bg-slate-100 text-slate-600 px-2 py-1 rounded-lg">${escapeHtml(v.word)}</span>`).join('')}
                </div>`;
        }

        function renderBulkConjProgress(msg, pct) {
            const body = document.getElementById('bulk-conj-body');
            if (!body) return;
            const p = Math.max(0, Math.min(100, Math.round(pct)));
            body.innerHTML = `
                <div class="py-10 text-center space-y-3">
                    <i class="fa-solid fa-wand-magic-sparkles text-3xl text-violet-500 animate-pulse"></i>
                    <p class="text-sm font-bold text-slate-700">${escapeHtml(msg)}… <span class="text-violet-600">${p}%</span></p>
                    <div class="h-2 bg-slate-100 rounded-full overflow-hidden"><div class="h-full bg-violet-500 transition-all" style="width:${p}%"></div></div>
                    <p class="text-[11px] text-slate-400">창을 닫으면 중단돼요</p>
                </div>`;
        }

        // AI 한 번 호출 = 동사 목록 하나. candidates 를 주면 '검증(다시 풀어서 맞춰보기)' 모드.
        async function bulkConjAsk(tense, words, candidates) {
            const single = isSingleTense(tense);
            const props = { verb: { type: "STRING", description: "the infinitive exactly as given in the input list" } };
            if (single) props.form = { type: "STRING", description: tense === 'participio'
                ? "the participio (masculine singular) with correct accents, no haber, no reflexive pronoun"
                : "the gerundio with correct accents, no estar" };
            else CONJ_PERSON_KEYS.forEach(p => { props[p] = { type: "STRING" }; });
            props.irregular = { type: "STRING", enum: irregularTypesFor(tense) };
            const required = ['verb', 'irregular'].concat(single ? ['form'] : CONJ_PERSON_KEYS);
            const schema = {
                type: "OBJECT",
                properties: { items: { type: "ARRAY", items: { type: "OBJECT", properties: props, required } } },
                required: ["items"]
            };

            const listText = candidates
                ? words.map(w => `${w} -> ${conjOneLine(tense, candidates[verbKey(w)] || {}) || '?'}`).join('\n')
                : words.join('\n');
            const prompt = candidates
                ? `${tenseRulePrompt(tense)}\n\nEach line below is "verb -> a proposed answer". For EVERY verb, work out the answer yourself from the rules above FIRST, then output your own answer (keep the proposal only if your own derivation matches it). Output one item per verb, no verb skipped.\n\n${listText}`
                : `${tenseRulePrompt(tense)}\n\nAnswer for every verb below. Output one item per verb, in the same order, no verb skipped.\n\n${listText}`;

            //   모델을 적어 둔다 — 여러 동사를 한 번에 묻는 일이라 3.5 Lite 와 경주시키지 않는다 (3.5 통째 활용은 깨진 적이 있다, 2026-12-01)
            const resp = await callGemini(prompt, 'Return ONLY JSON.', schema, 'minimal', GEMINI_MODEL_FLASH_LITE);
            const data = extractAndParseJson(resp);
            const out = {};
            (data.items || []).forEach(it => {
                const k = verbKey(it && it.verb);
                if (!k) return;
                const row = { irregular: irregularTypesFor(tense).includes(it.irregular) ? it.irregular : 'none' };
                if (single) row.form = String(it.form || '').trim();
                else CONJ_PERSON_KEYS.forEach(p => { row[p] = String(it[p] || '').trim(); });
                if (!conjOneLine(tense, row)) return; // 알맹이가 없으면 버림
                out[k] = row;
            });
            return out;
        }

        async function startBulkConj() {
            const st0 = bulkConjState;
            //   [냐냐 요청] 불완료과거는 AI 없이 코드로 바로 (2026-10-22) — 불규칙이 ser · ir · ver 뿐이라 틀릴 일이 없다
            if (st0 && !st0.running && st0.tense === 'imperfecto' && st0.targets.length) {
                st0.rows = []; st0.failed = [];
                st0.targets.forEach(v => {
                    const imp = imperfectoFormsOf(v.word);
                    if (!imp) { st0.failed.push(v.word); return; }
                    const row = { id: v.id, word: v.word, meaning: v.meaning, irregular: imp.irregular ? '불규칙' : 'none', unverified: false, on: true };
                    CONJ_PERSON_KEYS.forEach(p => { row[p] = imp.forms[p]; });
                    row.text = conjOneLine('imperfecto', row);
                    row.alt = '';
                    st0.rows.push(row);
                });
                renderBulkConjResult();
                return;
            }
            if (!(typeof hasGeminiApiKey === 'function' && hasGeminiApiKey())) { openApiKeyModal(); return; }
            const st = bulkConjState;
            if (!st || st.running || st.targets.length === 0) return;
            st.running = true; st.rows = []; st.failed = [];
            setBulkConjAction('진행 중…', null, true);
            const tenseSel = document.getElementById('bulk-conj-tense');
            if (tenseSel) tenseSel.disabled = true;

            const batches = [];
            for (let i = 0; i < st.targets.length; i += BULK_BATCH) batches.push(st.targets.slice(i, i + BULK_BATCH));
            const totalSteps = batches.length * 2; // 만들기 + 검증
            let step = 0;
            const pct = () => (step / totalSteps) * 100;
            renderBulkConjProgress('만드는 중', 0);

            for (const batch of batches) {
                if (st.cancelled) break;
                const words = batch.map(v => (v.word || '').trim());
                let made = null;
                try {
                    renderBulkConjProgress('만드는 중', pct());
                    made = await bulkConjAsk(st.tense, words, null);
                } catch (e) {
                    console.error(e);
                    batch.forEach(v => st.failed.push(v.word));
                    step += 2;
                    continue;
                }
                step++;
                let verified = {};
                if (!st.cancelled) {
                    try {
                        renderBulkConjProgress('AI 검증 중', pct());
                        verified = await bulkConjAsk(st.tense, words, made);
                    } catch (e) { console.error(e); verified = {}; } // 검증만 실패하면 '검증 못 함'으로 남김
                }
                step++;
                batch.forEach(v => {
                    const k = verbKey(v.word);
                    const a = made[k], b = verified[k];
                    if (!a && !b) { st.failed.push(v.word); return; }
                    const chosen = b || a;                      // 검증본을 채택
                    const conflict = !!(a && b) && !sameConj(st.tense, a, b);
                    const row = { id: v.id, word: v.word, meaning: v.meaning, irregular: chosen.irregular || 'none', unverified: !b, on: true };
                    if (isSingleTense(st.tense)) row.form = chosen.form;
                    else CONJ_PERSON_KEYS.forEach(p => { row[p] = chosen[p]; });
                    row.text = conjOneLine(st.tense, row);
                    row.alt = conflict ? conjOneLine(st.tense, a) : '';
                    st.rows.push(row);
                });
            }

            if (bulkConjState !== st) return; // 진행 중에 창을 닫았으면 그리지 않음
            st.running = false;
            if (tenseSel) tenseSel.disabled = false;
            renderBulkConjResult();
        }

        function bulkConjRowHtml(r, i) {
            const flagged = !!(r.alt || r.unverified);
            const note = r.alt ? `⚠️ 1차 답: ${escapeHtml(r.alt)}` : (r.unverified ? '⚠️ 검증 못 함' : '');
            return `
                <label class="flex items-start gap-2 p-2 rounded-xl border ${flagged ? 'border-amber-300 bg-amber-50' : 'border-slate-200 bg-white'}">
                    <input type="checkbox" data-bulk-conj="${i}" ${r.on ? 'checked' : ''} onchange="toggleBulkConjRow(this)" class="w-4 h-4 accent-violet-600 shrink-0 mt-0.5">
                    <span class="text-[11px] font-bold text-slate-500 w-16 shrink-0 truncate">${escapeHtml(r.word)}</span>
                    <span class="min-w-0 flex-1">
                        <span class="block text-xs font-black text-blue-600 break-words">${escapeHtml(r.text)}</span>
                        ${note ? `<span class="block text-[10px] text-amber-700 font-bold mt-0.5">${note}</span>` : ''}
                    </span>
                    ${(r.irregular && r.irregular !== 'none') ? `<span class="text-[10px] font-bold text-rose-500 shrink-0">${escapeHtml(r.irregular)}</span>` : ''}
                </label>`;
        }

        function renderBulkConjResult() {
            const st = bulkConjState;
            const body = document.getElementById('bulk-conj-body');
            if (!st || !body) return;
            const items = st.rows.map((r, i) => ({ r, i }));
            const flagged = items.filter(x => x.r.alt || x.r.unverified);
            const clean = items.filter(x => !(x.r.alt || x.r.unverified));
            const sub = document.getElementById('bulk-conj-sub');
            if (sub) sub.innerText = `${st.rows.length}개 완성 · 확인 필요 ${flagged.length}개`;

            if (st.rows.length === 0) {
                body.innerHTML = `<div class="text-center py-10 text-slate-400 text-sm font-bold">받아온 결과가 없어요. 잠시 뒤 다시 시도해 주세요.</div>`;
                setBulkConjAction('다시 시도', renderBulkConjIntro, false);
                return;
            }

            body.innerHTML = `
                ${flagged.length ? `
                <div class="space-y-1.5">
                    <p class="text-[11px] font-bold text-amber-700">⚠️ 두 답이 갈렸어요 — 여기만 확인해 주세요 (${flagged.length}개)</p>
                    ${flagged.map(x => bulkConjRowHtml(x.r, x.i)).join('')}
                </div>` : `<div class="bg-emerald-50 border border-emerald-100 rounded-2xl p-3 text-xs text-emerald-700 font-bold">두 번 다 같은 답이 나왔어요 — 확인할 게 없어요 ✨</div>`}
                <div class="space-y-1.5">
                    <p class="text-[11px] font-bold text-slate-400">검증 통과 (${clean.length}개)</p>
                    ${clean.map(x => bulkConjRowHtml(x.r, x.i)).join('')}
                </div>
                ${st.failed.length ? `<p class="text-[11px] text-rose-500 font-bold">못 받아온 단어 ${st.failed.length}개: ${escapeHtml(st.failed.join(', '))}</p>` : ''}`;
            updateBulkConjActionLabel();
        }

        function updateBulkConjActionLabel() {
            const st = bulkConjState;
            if (!st) return;
            const n = st.rows.filter(r => r.on && r.text).length;
            setBulkConjAction(`${n}개 저장`, saveBulkConj, n === 0);
        }
        function toggleBulkConjRow(el) {
            const i = parseInt(el.getAttribute('data-bulk-conj'), 10);
            if (bulkConjState && bulkConjState.rows[i]) bulkConjState.rows[i].on = el.checked;
            updateBulkConjActionLabel();
        }

        function saveBulkConj() {
            const st = bulkConjState;
            if (!st) return;
            const tense = st.tense;
            const picked = st.rows.filter(r => r.on && r.text);
            if (picked.length === 0) { showToast("선택된 게 없어요", "error"); return; }
            let n = 0;
            picked.forEach(r => {
                const v = vocabulary.find(x => x.id === r.id);
                if (!v) return;
                s3('word', v);   // [v3] 일괄 추가가 새 저장소에 안 실리고 있었다 (2026-10-22) — 새로고침하면 사라졌을 것
                const data = {};
                if (isSingleTense(tense)) data.form = r.form;
                else CONJ_PERSON_KEYS.forEach(p => { data[p] = r[p] || ''; });
                v.conjugationsByTense = v.conjugationsByTense || {};
                v.conjugationsByTense[tense] = data;
                v.verbClassByTense = v.verbClassByTense || {};
                v.irregularByTense = v.irregularByTense || {};
                if (r.irregular && r.irregular !== 'none') {
                    v.verbClassByTense[tense] = 'irregular';
                    v.irregularByTense[tense] = r.irregular;
                } else {
                    v.verbClassByTense[tense] = 'regular';
                    delete v.irregularByTense[tense];
                }
                // 구버전 호환 필드도 같이 (현재시제일 때만)
                if (tense === 'presente') {
                    v.conjugations = data;
                    v.verbClass = v.verbClassByTense.presente;
                    v.irregularType = v.irregularByTense.presente || 'none';
                }
                n++;
            });
            const label = bulkTenseLabel(tense);
            const extra = (tense === 'gerundio') ? ' 현재진행도 같이 생겨요 ✨' : ' ✨';
            saveToStorage();
            closeBulkConj();
            if (typeof renderWordList === 'function') renderWordList();
            if (typeof restoreExpandedCards === 'function') restoreExpandedCards();
            showToast(`${label} ${n}개를 채웠어요!${extra}`, "success");
        }

        // [냐냐 PATCH] AI 추천 완료 여부 (완료 후 아무 칸에서 엔터 = 저장)
        let aiAutofillCompleted = false;
        let _skipContinueRegisterPrompt = false; // [냐냐 PATCH] 첨삭에서 등록 시 '계속 등록?' 팝업 스킵

        // [냐냐 PATCH] 단어 모달 드래그 이동 + 위치 기억
        let modalDragPos = null; // {left, top} — '계속 등록' 연속 창은 이 위치 유지, 직접 열면 null(중앙)
        let _modalDrag = null;
        function startModalDrag(e) {
            // 닫기 버튼 등은 드래그 시작 제외
            if (e.target.closest('button')) return;
            const inner = document.getElementById('word-modal-inner');
            if (!inner) return;
            const rect = inner.getBoundingClientRect();
            // 드래그 시작 시 flex 중앙정렬 해제하고 절대좌표로 고정
            applyModalPosition(rect.left, rect.top);
            _modalDrag = { startX: e.clientX, startY: e.clientY, origLeft: rect.left, origTop: rect.top };
            document.addEventListener('mousemove', onModalDrag);
            document.addEventListener('mouseup', endModalDrag);
            e.preventDefault();
        }
        function onModalDrag(e) {
            if (!_modalDrag) return;
            let newLeft = _modalDrag.origLeft + (e.clientX - _modalDrag.startX);
            let newTop = _modalDrag.origTop + (e.clientY - _modalDrag.startY);
            // 화면 밖으로 완전히 나가지 않게 살짝 제한
            const inner = document.getElementById('word-modal-inner');
            const w = inner.offsetWidth, h = 60; // 헤더 정도는 항상 보이게
            newLeft = Math.max(-w + 100, Math.min(newLeft, window.innerWidth - 100));
            newTop = Math.max(0, Math.min(newTop, window.innerHeight - h));
            applyModalPosition(newLeft, newTop);
        }
        function endModalDrag() {
            if (_modalDrag) {
                const inner = document.getElementById('word-modal-inner');
                const rect = inner.getBoundingClientRect();
                modalDragPos = { left: rect.left, top: rect.top }; // 위치 기억
            }
            _modalDrag = null;
            document.removeEventListener('mousemove', onModalDrag);
            document.removeEventListener('mouseup', endModalDrag);
        }
        function applyModalPosition(left, top) {
            const modal = document.getElementById('word-modal');
            const inner = document.getElementById('word-modal-inner');
            if (!modal || !inner) return;
            // flex 중앙정렬 해제 → 절대좌표 배치
            modal.classList.remove('items-center', 'justify-center');
            inner.style.position = 'fixed';
            inner.style.left = left + 'px';
            inner.style.top = top + 'px';
            inner.style.margin = '0';
        }
        function resetModalPosition() {
            // 중앙 정렬로 복귀 (직접 '새 단어 등록'/'수정' 버튼으로 열 때)
            const modal = document.getElementById('word-modal');
            const inner = document.getElementById('word-modal-inner');
            if (!modal || !inner) return;
            modal.classList.add('items-center', 'justify-center');
            inner.style.position = '';
            inner.style.left = '';
            inner.style.top = '';
            inner.style.margin = '';
            modalDragPos = null;
        }

        // [냐냐 요청] 검색했는데 없을 때 '등록하기' — 검색어를 등록창에 그대로 채워준다.
        //   검색은 단어와 뜻 둘 다에 걸리니, 한글이면 뜻 칸에 넣는다 (스페인어 칸에 한글이 들어가면 안 되니까)
        // ============================================================
        // [냐냐 요청] 제목줄의 보유·마스터·약점을 누르면 그 목록으로 바로 간다 (2026-09-16).
        //   ⚠️ 가리고 있는 것을 먼저 다 걷는다 — 검색어·품사·DELE·'오늘 틀린 단어' 가 걸려 있으면
        //      머리에 적힌 개수와 화면의 개수가 안 맞는다. 세어준 그 묶음을 그대로 보여준다.
        // ============================================================
        function jumpToVocabStat(kind) {
            if (typeof changeTab === 'function') changeTab('list');
            if (typeof vocabMode !== 'undefined' && vocabMode === 'idiom' && typeof toggleVocabMode === 'function') toggleVocabMode();
            const sb = document.getElementById('search-bar');
            if (sb && sb.value) { sb.value = ''; if (typeof handleSearchInput === 'function') handleSearchInput(); }
            if (typeof todayWrongFilterActive !== 'undefined') todayWrongFilterActive = false;
            activeFilterPos = [];
            activeFilterDele = [];
            activeFilterMastery = (kind === 'mastered') ? 'mastered' : 'all';
            activeFilterWeak = (kind === 'weak') ? 'weak' : 'all';
            if (typeof syncFilterPanelUI === 'function') syncFilterPanelUI();
            currentPage = 1;
            renderWordList();
            window.scrollTo(0, 0);
            //   [냐냐 요청] 토스트는 안 띄운다 (2026-09-16) — 요약줄에 이미 적혀 있다
        }

        //   [냐냐 요청] 머리 줄의 관용구 숫자 → 관용구 사전 보기로, 같은 거르개를 걸어서 (2026-09-23)
        function jumpToIdiomStat(kind) {
            jumpToVocabStat(kind);
            if (typeof vocabMode !== 'undefined' && vocabMode !== 'idiom' && typeof toggleVocabMode === 'function') toggleVocabMode();
        }

        //   단어장의 + 버튼 — 여기서 연 것만 '계속 등록?' 을 묻는다
        function openWordModalFromVocab() {
            openWordModal();
            _skipContinueRegisterPrompt = false;
        }
        function openWordModalFromSearch() {
            const q = ((document.getElementById('search-bar') || {}).value || '').trim();
            openWordModalFromVocab();
            if (!q) return;
            const isKorean = /[가-힣ㄱ-ㅎㅏ-ㅣ]/.test(q);
            const target = document.getElementById(isKorean ? 'input-meaning' : 'input-word');
            if (!target) return;
            target.value = q;
            if (!isKorean && typeof handleWordInput === 'function') handleWordInput(q);
            target.focus();
        }

        // ============================================================
        // [냐냐 요청] 단어 조회 창 (2026-09-16).
        //   여태 '보러 여는' 자리도 전부 수정창(openWordModal)이었다. 칸마다 입력칸이라
        //   내용을 읽기 어렵고, 잘못 건드리면 값이 바뀐다. 읽는 자리는 읽는 창으로 가른다.
        //   양식은 퀴즈 정답 화면과 같은 것을 그대로 쓴다 (buildWordBadgesHtml / buildNotesHtml /
        //   renderQuizConjugation) — 이미 한 단어를 통째로 펼쳐 보여주는 그림이다.
        // ============================================================
        let _wordViewId = null;
        function openWordView(wordId) {
            const w = (vocabulary || []).find(v => v.id === wordId);
            if (!w) { showToast("그 단어를 찾을 수 없어요", "error"); return; }
            const modal = document.getElementById('word-view-modal');
            if (!modal) { openWordModal(wordId); return; }   // 창이 없으면 예전처럼
            _wordViewId = wordId;

            document.getElementById('word-view-word').innerText = w.word || '';
            document.getElementById('word-view-meaning').innerText = w.meaning || '';
            const sp = document.getElementById('word-view-speak');
            if (sp) sp.onclick = (e) => { if (typeof speakText === 'function') speakText(e, w.word); };

            const dele = (typeof deleLevelBadgeHtml === 'function') ? deleLevelBadgeHtml(w.deleLevel) : '';
            const badges = (typeof buildWordBadgesHtml === 'function') ? buildWordBadgesHtml(w, { align: 'left' }) : '';
            document.getElementById('word-view-badges').innerHTML =
                badges + (dele ? `<span class="inline-flex items-center">${dele}</span>` : '');

            const notes = (typeof buildNotesHtml === 'function') ? buildNotesHtml(w, { idiomExamples: true }) : '';
            document.getElementById('word-view-body').innerHTML = (notes && notes.trim())
                ? notes : '<p class="text-xs text-slate-400 font-semibold">적어둔 정보가 없어요.</p>';
            //   [냐냐 요청] 규칙인 시제는 접어 둔다 — 외울 건 불규칙 꼴이라 그것만 펼친다 (2026-10-22)
            if (typeof renderQuizConjugation === 'function') renderQuizConjugation(w, null, 'word-view-conj-box', { collapseRegular: true });
            if (typeof linkVocabIn === 'function') linkVocabIn(document.getElementById('word-view-body'), '.ny-vlink-scan');   // [냐냐 요청] 메모 속 동사·관용구 누르기

            modal.classList.remove('hidden');
        }
        //   [냐냐 요청] 단어 조회에서 관용구를 누르면 뜨는 작은 창 (2026-10-06) — 유의어 칩처럼.
        //   뜻 · 예문 · 점수/DELE · 딸린 단어. 퀴즈·복습에선 부르지 않는다 (예문이 답을 보여줘서).
        function openIdiomView(ownerId, iid) {
            const owner = (vocabulary || []).find(v => v.id === ownerId);
            const it = owner && (owner.idioms || []).find(x => x.iid === iid);
            const modal = document.getElementById('idiom-view-modal');
            if (!it || !modal) { showToast("그 관용구를 찾을 수 없어요", "error"); return; }
            const grade = getIdiomGrade(owner.id, iid);
            const gi = GRADE_INFO[grade] || GRADE_INFO.normal;
            const words = idiomShownWords(owner, it).map(w => `<button type="button" onclick="closeIdiomView(); openWordView('${escapeAttr(String(w.id))}')" class="px-2 py-0.5 rounded-lg text-[12px] font-bold bg-violet-50 text-violet-700 hover:bg-violet-100">${escapeHtml(w.word)}</button>`).join(' ');
            document.getElementById('idiom-view-body').innerHTML = `
                <div class="flex items-start justify-between gap-2">
                    <div class="min-w-0">
                        <div class="flex items-center gap-1.5 flex-wrap">
                            <span class="text-lg font-black text-slate-900 break-words">${escapeHtml(it.idiom)}</span>
                            <button type="button" onclick="speakText(event, '${escapeAttr(it.idiom)}')" class="text-slate-400 hover:text-violet-500 px-1"><i class="fa-solid fa-volume-high text-sm"></i></button>
                        </div>
                        <p class="text-sm font-bold text-slate-500 mt-0.5 break-words">${escapeHtml(it.idiomMeaning || '')}</p>
                    </div>
                    <span class="flex items-center gap-1.5 shrink-0">
                        <span class="inline-flex items-center">${deleLevelBadgeHtml(it.dele)}</span>
                        <span class="px-2 py-0.5 text-[11px] font-black rounded-lg ${gi.badge}" title="${gi.label}">${formatIdiomScore(owner.id, iid)}</span>
                    </span>
                </div>
                ${it.example ? `
                <div class="bg-sky-50/60 rounded-2xl p-3">
                    <span class="block text-xs font-black text-sky-600 mb-1">✍️ 예문</span>
                    <span class="flex items-baseline gap-1"><span class="text-sm text-slate-700 italic leading-relaxed">${escapeHtml(it.example)}</span>${(typeof idiomSpeakerHtml === 'function') ? idiomSpeakerHtml(it.example) : ''}</span>
                    ${it.exampleMeaning ? `<span class="block text-sm text-slate-500 leading-relaxed">${escapeHtml(it.exampleMeaning)}</span>` : ''}
                </div>` : '<p class="text-xs text-slate-400 font-semibold">아직 예문이 없어요.</p>'}
                <div class="flex items-center gap-1.5 flex-wrap"><span class="text-[10px] font-black text-violet-500">원단어</span>${words}</div>`;
            modal.classList.remove('hidden');
        }
        function closeIdiomView() {
            const m = document.getElementById('idiom-view-modal');
            if (m) m.classList.add('hidden');
        }
        function closeWordView() {
            const m = document.getElementById('word-view-modal');
            if (m) m.classList.add('hidden');
            _wordViewId = null;
        }
        //   조회창에서 바로 고치러 넘어간다
        function editFromWordView() {
            const id = _wordViewId;
            closeWordView();
            if (id) openWordModal(id);
        }
        function goToWordFromView() {
            const id = _wordViewId;
            closeWordView();
            if (id && typeof goToWord === 'function') goToWord(id);
        }

        // ============================================================
        // [냐냐 지적] "관용구 AI 추천 안 돌아" (2026-11-03) — 3.1 Flash-Lite 가 잠깐 멈춰서 보완 ✨ 가 45초 넘게 돌았다.
        //   관용구 ✨ 세 버튼(보완·줄 ✨·예문 ✨)은 callGeminiWithBackup 으로 — 평소엔 3.1, 15초 넘거나 바쁘면 3.5 Flash → 3.5 Lite.
        //   순서는 BACKUP_CHAT — 3.5 Lite 는 스페인어 철자가 불안해서(todav&iacute;a) 저장될 스페인어를 먼저 맡기지 않는다.
        //   ⚠️ 활용표 채우기는 넣지 않는다 (3.5 가 깨뜨린 적이 있다, dictionary-data.js 의 callGeminiWithBackup 설명).
        // ============================================================

        // ============================================================
        // [냐냐 요청] 늦게 온 AI 답 (2026-11-03)
        //   관용구 ✨ 를 누르고 답이 오기 전에 저장하면, 답이 저장한 단어엔 안 들어가고 다음에 연 단어 창에 들어갔다.
        //   창마다 번호를 매겨, 답이 왔을 때 번호가 바뀌었으면 — 저장한 창의 관용구 답은 그 단어에 넣고, 나머지는 버린다.
        //   (뜻·예문·유의어·활용 칸의 답은 저장한 단어에 안 넣는다 — 냐냐님이 고르신 건 관용구다)
        // ============================================================
        let _wordFormSeq = 0;
        const _wordFormSavedAs = {};   // { 창 번호: 저장한 단어 id }
        function wordFormNext() { _wordFormSeq++; }
        function wordFormGone(seq) { return seq !== _wordFormSeq; }
        //   [냐냐 요청] 첨삭 카드에서 연 등록 창이면 그 첨삭의 노트 열쇠 (2026-11-03). 새 단어를 저장하면 그 카드 점수 목록에 들어간다 (점수는 addRegisteredWordToAiCard 가 가른다).
        //   창을 열거나 닫을 때 지운다 — '계속 등록' 으로 이어 적는 단어도 같은 첨삭에서 온 것으로 친다.
        let _wordFormFromAiCard = null;
        //   items: [{ idiom, idiomMeaning, example, exampleMeaning, onlyFill }] — 같은 글자의 관용구가 있으면 빈 칸만 채우고,
        //   없으면 새로 붙인다. onlyFill 은 적어 둔 줄을 채우던 답이라 그 줄이 없으면(저장 전에 글자를 고쳤으면) 버린다.
        function applyLateIdioms(seq, items) {
            const w = vocabulary.find(v => v.id === _wordFormSavedAs[seq]);
            if (!w) return;   // 취소로 닫은 창
            const key = t => normalizeSpanishAnswer(String(t || ''));
            if (!Array.isArray(w.idioms)) w.idioms = [];
            const prev = { idioms: w.idioms.map(it => Object.assign({}, it)) };
            let filled = 0, added = 0;
            (items || []).forEach(x => {
                if (!x || !String(x.idiom || '').trim()) return;
                const k = key(x.idiom);
                const mine = w.idioms.find(it => it && key(it.idiom) === k);
                if (mine) {
                    [['idiomMeaning', x.idiomMeaning], ['example', x.example], ['exampleMeaning', x.exampleMeaning]].forEach(([f, v]) => {
                        if (!String(mine[f] || '').trim() && String(v || '').trim()) { mine[f] = String(v).trim(); filled++; }
                    });
                    return;
                }
                if (x.onlyFill) return;
                //   다른 단어에 이미 있는 관용구는 붙이지 않는다 — 저장할 때처럼 어느 단어에 둘지 묻는 창을 여기선 못 띄운다
                if (vocabulary.some(o => (o.idioms || []).some(it => it && key(it.idiom) === k))) return;
                const it = { idiom: String(x.idiom).trim(), idiomMeaning: String(x.idiomMeaning || '').trim(), addedAt: Date.now() };
                if (String(x.example || '').trim()) it.example = String(x.example).trim();
                if (String(x.exampleMeaning || '').trim()) it.exampleMeaning = String(x.exampleMeaning).trim();
                w.idioms.push(it);
                added++;
            });
            if (!filled && !added) return;
            if (typeof ensureIdiomIds === 'function') ensureIdiomIds(w);
            s3('word', w);
            saveToStorage();
            vetIdiomsAfterSave(w, prev);
            renderWordList();
            updateStats();
            const bits = [];
            if (added) bits.push(`관용구 ${added}개를 더하고`);
            if (filled) bits.push(`빈 칸 ${filled}개를 채우고`);
            showToast(`늦게 온 AI 답 — "${w.word}" 에 ${bits.join(' ')} 저장했어요 ✨`, "success");
        }

        function openWordModal(wordId = null) {
            wordFormNext();
            _wordFormFromAiCard = null;
            document.getElementById('word-modal').classList.remove('hidden');
            document.getElementById('word-suggestions').classList.add('hidden');
            aiAutofillCompleted = false; // 모달 열 때 초기화
            //   [냐냐 요청] '계속 등록?' 은 단어장에서 연 등록창에서만 묻는다 (2026-09-17).
            //   기본은 안 묻고, 단어장의 + 버튼·빈 목록 버튼(openWordModalFromVocab)만 켠다.
            _skipContinueRegisterPrompt = true;
            resetModalPosition(); // [냐냐 PATCH] 직접 열면 항상 중앙에서 시작
            
            if (wordId) {
                const w = vocabulary.find(item => item.id === wordId);
                if (!w) return;
                aiAutofillCompleted = true; // [냐냐 PATCH] 수정 모드는 이미 내용이 있으니 바로 엔터 저장 가능
                
                document.getElementById('modal-title').innerHTML = `✏️ 단어 수정하기: <span class="text-indigo-600 font-extrabold">${w.word}</span>`;
                document.getElementById('modal-word-id').value = w.id;
                document.getElementById('input-word').value = w.word;
                document.getElementById('input-meaning').value = w.meaning;
                document.getElementById('input-pos').value = w.pos || 'noun';
                document.getElementById('input-gender').value = w.gender || 'none';
                document.getElementById('input-adj-agreement').value = w.adjAgreement || 'full';

                // [냐냐 PATCH] 시제 블록으로 로드 (규칙/불규칙·불규칙유형도 시제별)
                initConjBlocks(w);

                document.getElementById('input-example').value = w.example || '';
                document.getElementById('input-example-meaning').value = w.exampleMeaning || '';

                fillSynonymRows(w); // [냐냐 PATCH-5배치] 저장된 유의어/반의어 링크 복원

                // [냐냐 PATCH] 관용구 여러 개 지원 — 예전 단일 idiom/idiomMeaning 데이터도 자동 변환
                clearIdiomRows();
                const idiomList = (w.idioms && w.idioms.length > 0) ? w.idioms : (w.idiom ? [{ idiom: w.idiom, idiomMeaning: w.idiomMeaning || '' }] : []);
                const idiomBox = document.getElementById('idiom-fields-box');
                const idiomIcon = document.getElementById('idiom-toggle-icon');
                //   [냐냐 요청] 다른 단어와 같이 쓰는 관용구도 보통 줄처럼 싣는다 — 줄에 주인 id 를 달아 둔다
                const linkedList = (typeof linkedIdiomsOf === 'function') ? linkedIdiomsOf(w) : [];
                if (idiomList.length > 0 || linkedList.length > 0) {
                    idiomList.forEach(item => addIdiomRow(item.idiom, item.idiomMeaning, item.iid || '', '', item.example, item.exampleMeaning));
                    linkedList.forEach(({ owner, it }) => addIdiomRow(it.idiom, it.idiomMeaning, it.iid || '', owner.id, it.example, it.exampleMeaning));
                    if (idiomBox) idiomBox.classList.remove('hidden');
                    if (idiomIcon) idiomIcon.className = "fa-solid fa-minus text-xs";
                } else {
                    if (idiomBox) idiomBox.classList.add('hidden');
                    if (idiomIcon) idiomIcon.className = "fa-solid fa-plus text-xs";
                }
                document.getElementById('input-notes').value = w.notes || '';
            } else {
                document.getElementById('modal-title').innerHTML = `✨ 새로운 단어 등록`;
                document.getElementById('modal-word-id').value = '';
                document.getElementById('input-word').value = '';
                document.getElementById('input-meaning').value = '';
                document.getElementById('input-pos').value = '';   // 안 고른 채로 시작
                document.getElementById('input-gender').value = 'none';
                document.getElementById('input-adj-agreement').value = 'full';

                clearConjugationFields();
                
                document.getElementById('input-example').value = '';
                document.getElementById('input-example-meaning').value = '';
                clearIdiomRows();
                const idiomBoxNew = document.getElementById('idiom-fields-box');
                const idiomIconNew = document.getElementById('idiom-toggle-icon');
                if (idiomBoxNew) idiomBoxNew.classList.add('hidden');
                if (idiomIconNew) idiomIconNew.className = "fa-solid fa-plus text-xs";
                // [냐냐 PATCH-5배치] 유의어 칸도 초기화
                clearSynonymRows();
                const synBoxNew = document.getElementById('syn-fields-box');
                const synIconNew = document.getElementById('syn-toggle-icon');
                if (synBoxNew) synBoxNew.classList.add('hidden');
                if (synIconNew) synIconNew.className = "fa-solid fa-plus text-xs";
                document.getElementById('input-notes').value = '· ';
            }
            togglePosFields();
            toggleNotesClearBtn();
            // [냐냐 PATCH] 새 단어 등록이면 단어 입력칸에 바로 커서 (즉시 타이핑 가능)
            if (!wordId) {
                setTimeout(() => { const wi = document.getElementById('input-word'); if (wi) wi.focus(); }, 50);
            }
        }

        // [냐냐 요청] 메모에서 Alt+Enter(또는 Shift+Enter) 는 줄바꿈, 그냥 Enter 는 저장.
        //   예전엔 그냥 Enter 가 여기서 줄바꿈을 넣고, 그 이벤트가 창 전체 핸들러
        //   (handleWordModalKey)까지 올라가서 저장까지 같이 돼버렸다.
        //   줄바꿈을 넣을 때는 stopPropagation 으로 저장을 막는다.
        function handleNotesEnterKey(event) {
            if (event.key !== 'Enter') return;
            //   AI 추천 전에는 창 핸들러가 저장을 안 하므로(빈 키가 되지 않게) 그때는 줄바꿈을 넣는다
            if (!event.altKey && !event.shiftKey && aiAutofillCompleted) return;   // 저장은 handleWordModalKey 가 맡는다
            event.preventDefault();
            event.stopPropagation();
            const textarea = event.target;
            const start = textarea.selectionStart;
            const end = textarea.selectionEnd;
            const value = textarea.value;
            const insertion = '\n· ';
            textarea.value = value.slice(0, start) + insertion + value.slice(end);
            const newPos = start + insertion.length;
            textarea.selectionStart = textarea.selectionEnd = newPos;
            toggleNotesClearBtn();
        }

        // [냐냐 PATCH] 노트 전체 지우기 X 버튼
        function clearNotes() {
            const ta = document.getElementById('input-notes');
            if (!ta) return;
            ta.value = '';
            toggleNotesClearBtn();
            ta.focus();
        }
        function toggleNotesClearBtn() {
            const ta = document.getElementById('input-notes');
            const btn = document.getElementById('notes-clear-btn');
            if (!ta || !btn) return;
            btn.classList.toggle('hidden', !ta.value.trim());
        }

        // [냐냐 요청] 메모칸에도 기호 버튼 — 문법 노트 편집기와 같은 기호를 커서 자리에 끼워 넣는다.
        //   여긴 그냥 textarea 라 execCommand 대신 값을 직접 자르고 붙인다
        function renderNotesSymbolBar() {
            const box = document.getElementById('notes-symbol-bar');
            if (!box || typeof RT_SYMBOLS === 'undefined') return;
            box.innerHTML = RT_SYMBOLS.map(s =>
                `<button type="button" onmousedown="event.preventDefault()" onclick="insertNotesSymbol('${s.ch}')" title="${s.title} 넣기"
                    class="w-6 h-6 rounded-md bg-slate-100 hover:bg-violet-100 hover:text-violet-600 text-slate-600 font-black text-xs transition-colors">${s.ch}</button>`
            ).join('');
        }

        function insertNotesSymbol(ch) {
            const ta = document.getElementById('input-notes');
            if (!ta) return;
            const s = (ta.selectionStart != null) ? ta.selectionStart : ta.value.length;
            const e = (ta.selectionEnd != null) ? ta.selectionEnd : s;
            ta.value = ta.value.slice(0, s) + ch + ta.value.slice(e);
            const pos = s + ch.length;
            ta.focus();
            try { ta.setSelectionRange(pos, pos); } catch (err) {}
            toggleNotesClearBtn();
        }

        // [냐냐 PATCH] 관용구 입력칸 펼치기/접기
        function toggleIdiomSection() {
            const box = document.getElementById('idiom-fields-box');
            const icon = document.getElementById('idiom-toggle-icon');
            if (!box || !icon) return;
            const isHidden = box.classList.contains('hidden');
            box.classList.toggle('hidden');
            icon.className = isHidden ? "fa-solid fa-minus text-xs" : "fa-solid fa-plus text-xs";
            // 처음 펼칠 때 입력칸이 하나도 없으면 자동으로 1개 추가
            const entriesBox = document.getElementById('idiom-entries-box');
            if (isHidden && entriesBox && entriesBox.children.length === 0) {
                addIdiomRow();
            }
        }

        // [냐냐 PATCH] 관용구를 여러 개 등록할 수 있도록 행(row) 추가/삭제
        let idiomRowCounter = 0;
        //   [냐냐 지적] 표현 글자를 고치면 점수·곱선이 날아갔다 (2026-09-23).
        //   점수는 표현마다 붙은 내부 번호(iid)로 저장하는데, 저장할 때 그 번호를
        //   **글자로 찾아** 다시 붙였다 — 글자가 바뀜으면 못 찾고 새 번호를 받았다.
        //   → 편집창 줄에 번호를 실어두고, 저장할 때 그 번호로 이어 붙인다.
        //   ⚠️ 새로 시작하고 싶으면 그 줄을 지우고 다시 적으면 된다 (번호가 새로 나온다).
        //   [냐냐 요청] 관용구마다 예문 (2026-10-06). 관용구 사전·단어 조회에서만 보이고 퀴즈·쓰기·미션엔 안 나온다 —
        //   관용구 뜻 칸에 예문을 적으면 퀴즈에서 답이 보여서 칸을 따로 둔다. 편집 창에선 접어 둔다.
        function addIdiomRow(idiomText = '', meaningText = '', iid = '', ownerId = '', exampleText = '', exampleMeaningText = '') {
            const entriesBox = document.getElementById('idiom-entries-box');
            if (!entriesBox) { console.warn('idiom-entries-box 엘리먼트를 찾을 수 없음 — index.html이 최신 버전이 아닐 수 있어요'); return; }
            const rowId = 'idiom-row-' + (idiomRowCounter++);
            const row = document.createElement('div');
            row.id = rowId;
            row.className = 'space-y-1.5';
            if (iid) row.dataset.iid = iid;
            if (ownerId) row.dataset.owner = ownerId;   // 다른 단어와 같이 쓰는 관용구
            const q = (s) => String(s || '').replace(/"/g, '&quot;');
            const hasEx = !!(exampleText || exampleMeaningText);
            row.innerHTML = `
                <div class="flex gap-2 items-start">
                <input type="text" data-idiom-field="idiom" placeholder="예: ¿Qué tiempo hace?" autocomplete="off" value="${q(idiomText)}" class="flex-1 bg-slate-50 px-4 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500">
                <input type="text" data-idiom-field="meaning" placeholder="예: 날씨가 어때요?" autocomplete="off" value="${q(meaningText)}" class="flex-1 bg-slate-50 px-4 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500">
                <!-- [냐냐 요청] 관용구마다 AI 추천 — 비어 있으면 하나 추천해주고, 적어뒀으면 뜻을 채운다 -->
                <button type="button" onclick="autofillIdiomRow('${rowId}')" title="AI 추천 (비어 있으면 관용구를 추천, 적어뒀으면 뜻·예문을 채워요)" class="w-9 h-9 shrink-0 rounded-xl bg-violet-50 hover:bg-violet-100 text-violet-600 flex items-center justify-center transition-all"><i class="fa-solid fa-wand-magic-sparkles text-xs"></i></button>
                <button type="button" onclick="toggleIdiomExampleRow('${rowId}')" title="이 관용구의 예문" class="idiom-ex-toggle w-9 h-9 shrink-0 rounded-xl ${hasEx ? 'bg-sky-50 text-sky-500' : 'bg-slate-50 text-slate-300'} hover:bg-sky-100 hover:text-sky-600 flex items-center justify-center transition-all"><i class="fa-solid fa-quote-right text-xs"></i></button>
                <button type="button" onclick="document.getElementById('${rowId}').remove()" class="w-9 h-9 shrink-0 rounded-xl bg-slate-50 hover:bg-rose-50 hover:text-rose-500 text-slate-400 flex items-center justify-center transition-all"><i class="fa-solid fa-xmark text-xs"></i></button>
                </div>
                <div class="idiom-ex-box hidden flex gap-2 items-start pl-4">
                <input type="text" data-idiom-field="example" placeholder="관용구 예문 (스페인어)" autocomplete="off" value="${q(exampleText)}" class="flex-1 bg-white px-3 py-2 rounded-xl border border-slate-200 text-xs italic focus:outline-none focus:ring-2 focus:ring-sky-400">
                <input type="text" data-idiom-field="exampleMeaning" placeholder="예문 뜻" autocomplete="off" value="${q(exampleMeaningText)}" class="flex-1 bg-white px-3 py-2 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-sky-400">
                <button type="button" onclick="autofillIdiomExample('${rowId}')" title="이 관용구 예문을 AI로 (비어 있으면 만들고, 적어뒀으면 번역·철자를 채워요)" class="w-8 h-8 shrink-0 rounded-xl bg-sky-50 hover:bg-sky-100 text-sky-600 flex items-center justify-center transition-all"><i class="fa-solid fa-wand-magic-sparkles text-[10px]"></i></button>
                </div>
            `;
            entriesBox.appendChild(row);
        }
        function toggleIdiomExampleRow(rowId) {
            const box = document.querySelector(`#${rowId} .idiom-ex-box`);
            if (box) box.classList.toggle('hidden');
        }
        function markIdiomExampleToggle(row) {
            const exInp = row && row.querySelector('[data-idiom-field="example"]');
            const tog = row && row.querySelector('.idiom-ex-toggle');
            if (!tog) return;
            const has = !!(exInp && exInp.value.trim());
            tog.classList.toggle('bg-sky-50', has); tog.classList.toggle('text-sky-500', has);
            tog.classList.toggle('bg-slate-50', !has); tog.classList.toggle('text-slate-300', !has);
        }
        //   AI 버튼 돌릴 때 아이콘을 빙글빙글로 — 끝나면 되돌린다
        async function withSpinner(btn, job) {
            const icon = btn ? btn.querySelector('i') : null;
            const prev = icon ? icon.className : '';
            if (icon) icon.className = 'fa-solid fa-spinner fa-spin text-xs';
            if (btn) btn.disabled = true;
            try { return await job(); }
            catch (e) { showToast(typeof describeGeminiError === 'function' ? describeGeminiError(e) : "AI 추천 중 문제가 생겼어요", "error"); }
            finally { if (icon) icon.className = prev; if (btn) btn.disabled = false; }
        }

        // [냐냐 요청] 관용구 예문 줄의 AI 버튼 (2026-10-06) — 비어 있으면 만들고, 적어뒀으면 번역·철자를 채운다
        async function autofillIdiomExample(rowId) {
            const row = document.getElementById(rowId);
            if (!row) return;
            const idiom = (row.querySelector('[data-idiom-field="idiom"]') || {}).value || '';
            const mean = (row.querySelector('[data-idiom-field="meaning"]') || {}).value || '';
            const exInp = row.querySelector('[data-idiom-field="example"]');
            const exMeInp = row.querySelector('[data-idiom-field="exampleMeaning"]');
            if (!idiom.trim()) { showToast("먼저 관용구를 적어주세요!", "error"); return; }
            if (!hasGeminiApiKey()) { showToast("AI 추천은 설정에서 API 키를 등록해야 써요!", "error"); return; }
            const cur = exInp ? exInp.value.trim() : '';
            const seq = _wordFormSeq;
            await withSpinner(row.querySelector('[onclick^="autofillIdiomExample"]'), async () => {
                const schema = { type: "OBJECT", properties: { example: { type: "STRING" }, exampleMeaning: { type: "STRING" },
                    fixNote: { type: "STRING", description: "예문을 고쳤으면 무엇을 왜 고쳤는지 한국어 한 줄 (예: 'pensar 는 en 을 써요: pienso de → pienso en'). 안 고쳤으면 빈 문자열" } },
                    required: ["example", "exampleMeaning"] };
                //   [냐냐 지적] 'Me miro en el espejo' 를 적어두고 누르면 AI 가 'al espejo' 로 바꿔 넣었다 (2026-10-11) — 둘 다 맞는 말이다.
                //     [냐냐 기준] 틀린 건 고친다 — 전치사·낱말이 틀렸으면 그것도. 다만 **맞는 것을 다른 맞는 표현으로 갈아끼우지는 않는다.**
                //     고쳤으면 이유(fixNote)를 같이 받아 토스트로 보여준다. 이유 없이 바꿔 오면 취향으로 보고 적어둔 예문을 그대로 둔다.
                const prompt = cur
                    ? `스페인어 관용구 "${idiom}"(뜻: ${mean}) 의 예문 "${cur}" 를 한국어로 번역해줘.
예문에 **틀린 것**(철자·강세·동사 활용·전치사·낱말)이 있으면 example 에 고쳐 넣고, fixNote 에 무엇을 왜 고쳤는지 한 줄로 적어줘.
틀린 게 없으면 example 에 예문을 글자 그대로 돌려주고 fixNote 는 빈 문자열.
⚠️ 맞는 표현을 다른 맞는 표현으로 바꾸는 건 고치는 게 아니야 — 맞는 말이 여럿이면(예: mirarse en el espejo / mirarse al espejo) 학생이 쓴 쪽을 그대로 둬.
관용구 "${idiom}" 자체가 맞는 표현이면 그 낱말은 그대로 써야 해.`
                    : `스페인어 관용구 "${idiom}"(뜻: ${mean}) 를 그 뜻 그대로 쓴 짧고 자연스러운 스페인어 예문 한 문장과 한국어 번역을 만들어줘. 대괄호 자리는 알맞은 말로 채우고, 동사는 문장에 맞게 활용할 것.
관용구의 낱말(전치사 포함)은 바꾸지 말고 그대로 쓸 것. fixNote 는 빈 문자열.`;
                const res = await callGeminiWithBackup(prompt, "You are a careful Spanish (Spain) teacher. Output strictly the JSON schema. Korean translation. No markdown.", schema, BACKUP_CHAT);
                const data = (typeof res === 'string') ? extractAndParseJson(res) : res;
                if (!data) { showToast("AI 응답을 이해하지 못했어요. 다시 시도해주세요", "error"); return; }
                //   창이 바뀌었으면 — 적어 둔 예문은 이미 저장됐으니 번역만, 비어 있었으면 예문까지 저장한 단어에
                if (wordFormGone(seq)) {
                    applyLateIdioms(seq, [{ idiom, example: cur ? '' : data.example, exampleMeaning: data.exampleMeaning, onlyFill: true }]);
                    return;
                }
                let fixMsg = '';
                if (exInp && data.example) {
                    const next = data.example.trim();
                    const note = String(data.fixNote || '').trim();
                    if (!cur || next === cur) exInp.value = next;
                    else if (note) { exInp.value = next; fixMsg = note; }
                    else showToast(`AI 가 이유 없이 바꾸려 해서(${next}) 적어둔 예문을 그대로 뒀어요`, "info");
                }
                if (exMeInp && data.exampleMeaning) exMeInp.value = data.exampleMeaning.trim();
                markIdiomExampleToggle(row);
                if (fixMsg) showToast(`예문을 고쳤어요 — ${fixMsg}`, "warning");
                else showToast(cur ? "예문 번역을 채웠어요! ✨" : "예문을 만들었어요! ✨", "success");
            });
        }

        // [냐냐 요청] 관용구 칸 통째로 AI 보완 (2026-10-06).
        //   맨 위 '✨ AI 추천' 은 관용구 줄을 통째로 갈아 끼워서 이미 있는 단어엔 못 썼다 (번호·점수가 끊김).
        //   이건 있는 줄은 그대로 두고 ① 빈 뜻·예문만 채우고 ② 빠진 관용구를 0~3개 더한다.
        async function aiAugmentIdioms(btn) {
            const word = ((document.getElementById('input-word') || {}).value || '').trim();
            const meaning = ((document.getElementById('input-meaning') || {}).value || '').trim();
            if (!word) { showToast("먼저 단어를 입력해주세요!", "error"); return; }
            if (!hasGeminiApiKey()) { showToast("AI 추천은 설정에서 API 키를 등록해야 써요!", "error"); return; }
            const box = document.getElementById('idiom-fields-box');
            if (box && box.classList.contains('hidden')) toggleIdiomSection();
            const rows = [...document.querySelectorAll('#idiom-entries-box > div')];
            const cur = rows.map((r, i) => ({ i, r, idiom: (r.querySelector('[data-idiom-field="idiom"]') || {}).value.trim(),
                mean: (r.querySelector('[data-idiom-field="meaning"]') || {}).value.trim(),
                ex: ((r.querySelector('[data-idiom-field="example"]') || {}).value || '').trim() })).filter(x => x.idiom);
            const seq = _wordFormSeq;
            await withSpinner(btn, async () => {
                const item = { type: "OBJECT", properties: { idiom: { type: "STRING" }, idiomMeaning: { type: "STRING" }, example: { type: "STRING" }, exampleMeaning: { type: "STRING" } }, required: ["idiom", "idiomMeaning", "example", "exampleMeaning"] };
                const schema = { type: "OBJECT", properties: {
                    fill: { type: "ARRAY", items: { type: "OBJECT", properties: { i: { type: "INTEGER" }, idiomMeaning: { type: "STRING" }, example: { type: "STRING" }, exampleMeaning: { type: "STRING" } }, required: ["i", "idiomMeaning", "example", "exampleMeaning"] } },
                    add: { type: "ARRAY", items: item } }, required: ["fill", "add"] };
                const prompt = `스페인어 단어 "${word}"${meaning ? `(뜻: ${meaning})` : ''} 의 관용구 목록을 보완해줘.
지금 있는 관용구:
${cur.length ? cur.map(x => `${x.i}. ${x.idiom} = ${x.mean || '(뜻 없음)'} | 예문: ${x.ex || '(없음)'}`).join('\n') : '(없음)'}
① fill: 위 목록에서 뜻이나 예문이 비어 있는 줄만, 번호 i 와 함께 채워줘 (있는 뜻은 그대로 돌려줘). 다 차 있으면 빈 배열.
② add: 이 단어로 실제로 자주 쓰는 관용구·굳은 표현 가운데 위 목록에 없는 것을 0~3개. 억지로 만들지 말 것.
   '단어 + 빈칸' 뿐인 것이나 당연한 전치사 짝(en [장소], de [재료] 같은 것)은 넣지 말 것. 영어 뜻을 섞지 말 것.
예문은 그 관용구를 그 뜻 그대로 쓴 짧고 자연스러운 스페인어 한 문장, exampleMeaning 은 한국어 번역. idiomMeaning 에 예문을 넣지 말 것.`;
                const res = await callGeminiWithBackup(prompt, "You are a precise Spanish (Spain) dictionary. Output strictly the JSON schema. Korean meanings. No markdown.", schema, BACKUP_CHAT);
                const data = (typeof res === 'string') ? extractAndParseJson(res) : res;
                if (!data) { showToast("AI 응답을 이해하지 못했어요. 다시 시도해주세요", "error"); return; }
                if (wordFormGone(seq)) {
                    applyLateIdioms(seq, (data.fill || []).map(f => {
                        const x = cur.find(c => c.i === f.i);
                        return x && { idiom: x.idiom, idiomMeaning: f.idiomMeaning, example: f.example, exampleMeaning: f.exampleMeaning, onlyFill: true };
                    }).concat(data.add || []));
                    return;
                }
                let filled = 0, added = 0;
                (data.fill || []).forEach(f => {
                    const x = cur.find(c => c.i === f.i); if (!x) return;
                    const set = (field, v) => { const inp = x.r.querySelector(`[data-idiom-field="${field}"]`); if (inp && !inp.value.trim() && v) { inp.value = String(v).trim(); filled++; } };
                    set('meaning', f.idiomMeaning); set('example', f.example); set('exampleMeaning', f.exampleMeaning);
                    markIdiomExampleToggle(x.r);
                });
                const have = new Set(cur.map(x => normalizeSpanishAnswer(x.idiom)));
                (data.add || []).forEach(a => {
                    if (!a.idiom || have.has(normalizeSpanishAnswer(a.idiom))) return;
                    have.add(normalizeSpanishAnswer(a.idiom));
                    addIdiomRow(a.idiom.trim(), (a.idiomMeaning || '').trim(), '', '', (a.example || '').trim(), (a.exampleMeaning || '').trim());
                    added++;
                });
                showToast(filled || added ? `빈 칸 ${filled}개 채우고 관용구 ${added}개 더했어요 ✨` : "더 보탤 게 없대요 — 지금 목록 그대로 좋아요", filled || added ? "success" : "info");
            });
        }

        // [냐냐 요청] 관용구 행 하나만 AI로 채우기
        //   칸이 비어 있으면 그 단어로 자주 쓰는 표현을 하나 추천하고,
        //   이미 적어뒀으면 뜻을 채운다(철자·강세도 고쳐줌). 이미 있는 것과는 안 겹치게 보낸다.
        async function autofillIdiomRow(rowId) {
            const row = document.getElementById(rowId);
            if (!row) return;
            const idiomInp = row.querySelector('[data-idiom-field="idiom"]');
            const meanInp = row.querySelector('[data-idiom-field="meaning"]');
            const exInp = row.querySelector('[data-idiom-field="example"]');
            const exMeInp = row.querySelector('[data-idiom-field="exampleMeaning"]');
            const word = (document.getElementById('input-word') || {}).value || '';
            if (!word.trim()) { showToast("먼저 단어를 입력해주세요!", "error"); return; }
            if (!hasGeminiApiKey()) { showToast("AI 추천은 설정에서 API 키를 등록해야 써요!", "error"); return; }

            const btn = row.querySelector('[onclick^="autofillIdiomRow"]');
            const icon = btn ? btn.querySelector('i') : null;
            const prevCls = icon ? icon.className : '';
            if (icon) icon.className = 'fa-solid fa-spinner fa-spin text-xs';
            const seq = _wordFormSeq;

            try {
                const cur = idiomInp ? idiomInp.value.trim() : '';
                const meaning = (document.getElementById('input-meaning') || {}).value || '';
                // 다른 줄에 이미 있는 관용구 — 추천이 겹치지 않게
                const others = Array.prototype.slice.call(document.querySelectorAll('#idiom-entries-box [data-idiom-field="idiom"]'))
                    .map(i => i.value.trim()).filter(v => v && v !== cur);

                const schema = {
                    type: "OBJECT",
                    properties: {
                        idiom: { type: "STRING", description: "스페인어 관용구/자주 쓰는 표현. 강세 부호 정확히" },
                        meaning: { type: "STRING", description: "한국어 뜻 (짧고 자연스럽게, 예문은 넣지 말 것)" },
                        example: { type: "STRING", description: "이 관용구를 실제로 쓴 자연스러운 스페인어 예문 한 문장. 대괄호 자리는 알맞은 말로 채워서" },
                        exampleMeaning: { type: "STRING", description: "그 예문의 한국어 번역" }
                    },
                    required: ["idiom", "meaning", "example", "exampleMeaning"]
                };
                //   [냐냐 지적] 명사로 시작하는 표현에 관사를 붙여 주던 게 10/6 부터 안 됐다 (2026-10-12) — 그날 '적어 둔 줄은 그대로' 로
                //   바꾸면서 AI 것으로 갈아 끼우지 않게 됐다. 여기서 직접 시킨다.
                const prompt = cur
                    ? `스페인어 표현 "${cur}" 의 한국어 뜻을 채워줘. 철자나 강세가 틀렸으면 idiom 에 고쳐서 넣어줘. (관련 단어: "${word}"${meaning ? `, 뜻: ${meaning}` : ''})
명사로 시작하는 표현(명사구)인데 앞에 관사가 없으면, 그 표현을 실제로 쓸 때 붙는 관사(el·la·los·las·un·una 중 하나)를 붙여서 idiom 에 넣어줘 (예: lata de atún → una lata de atún, cepillo de dientes → el cepillo de dientes).
동사·전치사·부사·형용사로 시작하거나 이미 관사가 있으면 관사를 더하지 마.
대괄호 [ ] 안의 글자(빈칸 이름)는 적힌 그대로 둬 — [사람]을 [alguien] 처럼 바꾸지 마.`
                    : `스페인어 단어 "${word}"${meaning ? `(뜻: ${meaning})` : ''} 를 쓰는 자주 쓰이는 관용구나 표현을 하나만 추천해줘.${others.length ? ` 다음과 겹치지 않게: ${others.join(', ')}` : ''}`;
                const sys = "You are a precise Spanish dictionary. Output strictly the JSON schema. Korean meaning. No markdown, no extra text.";
                const res = await callGeminiWithBackup(prompt, sys, schema, BACKUP_CHAT);
                const data = (typeof res === 'string') ? extractAndParseJson(res) : res;
                if (!data) { showToast("AI 응답을 이해하지 못했어요. 다시 시도해주세요", "error"); return; }
                //   창이 바뀌었으면 — 적어 둔 줄은 빈 뜻·예문만 (철자 교정은 저장한 글자를 건드리니 안 한다), 빈 줄이었으면 추천을 붙인다
                if (wordFormGone(seq)) {
                    applyLateIdioms(seq, [{ idiom: cur || data.idiom, idiomMeaning: data.meaning, example: data.example, exampleMeaning: data.exampleMeaning, onlyFill: !!cur }]);
                    return;
                }

                if (idiomInp && data.idiom) {
                    //   빈칸 이름은 적어 둔 그대로 — 대괄호 수가 같으면 차례대로 되돌려 끼운다 ([alguien] → [사람])
                    let next = data.idiom.trim();
                    const mine = cur.match(/\[[^\]]*\]/g) || [], theirs = next.match(/\[[^\]]*\]/g) || [];
                    if (mine.length && mine.length === theirs.length) { let i = 0; next = next.replace(/\[[^\]]*\]/g, () => mine[i++]); }
                    idiomInp.value = next;
                }
                if (meanInp && data.meaning) meanInp.value = data.meaning.trim();
                //   예문은 비어 있을 때만 채운다 — 손으로 적어 둔 예문은 안 덮는다
                if (exInp && !exInp.value.trim() && data.example) exInp.value = data.example.trim();
                if (exMeInp && !exMeInp.value.trim() && data.exampleMeaning) exMeInp.value = data.exampleMeaning.trim();
                const exTog = row.querySelector('.idiom-ex-toggle');
                if (exTog && exInp && exInp.value.trim()) { exTog.classList.remove('bg-slate-50', 'text-slate-300'); exTog.classList.add('bg-sky-50', 'text-sky-500'); }
                showToast(cur ? "관용구 뜻을 채웠어요! ✨" : `"${(data.idiom || '').trim()}" 를 추천했어요! ✨`, "success");
            } catch (e) {
                showToast("AI 추천 중 문제가 생겼어요. 잠시 후 다시 시도해주세요", "error");
            } finally {
                if (icon) icon.className = prevCls || 'fa-solid fa-wand-magic-sparkles text-xs';
            }
        }

        // [냐냐 요청] 예문도 같은 방식으로 — 비어 있으면 만들어주고, 적어뒀으면 번역을 채운다
        async function autofillExampleRow() {
            const spInp = document.getElementById('input-example');
            const meInp = document.getElementById('input-example-meaning');
            const word = (document.getElementById('input-word') || {}).value || '';
            if (!word.trim()) { showToast("먼저 단어를 입력해주세요!", "error"); return; }
            if (!hasGeminiApiKey()) { showToast("AI 추천은 설정에서 API 키를 등록해야 써요!", "error"); return; }

            const btn = document.getElementById('example-ai-btn');
            const icon = btn ? btn.querySelector('i') : null;
            const prevCls = icon ? icon.className : '';
            if (icon) icon.className = 'fa-solid fa-spinner fa-spin text-xs';
            const seq = _wordFormSeq;

            try {
                const cur = spInp ? spInp.value.trim() : '';
                const meaning = (document.getElementById('input-meaning') || {}).value || '';
                const schema = {
                    type: "OBJECT",
                    properties: {
                        example: { type: "STRING", description: "그 단어를 쓴 스페인어 예문 한 문장. 강세 부호 정확히" },
                        meaning: { type: "STRING", description: "예문의 한국어 번역" }
                    },
                    required: ["example", "meaning"]
                };
                const prompt = cur
                    ? `스페인어 예문 "${cur}" 를 한국어로 번역해줘. 철자나 강세가 틀렸으면 example 에 고쳐서 넣어줘.`
                    : `스페인어 단어 "${word}"${meaning ? `(뜻: ${meaning})` : ''} 를 쓴 짧고 일상적인 예문 한 문장을 만들어줘.`;
                const sys = "You are a precise Spanish tutor. Output strictly the JSON schema. Korean translation. No markdown, no extra text.";
                const res = await callGemini(prompt, sys, schema);
                const data = (typeof res === 'string') ? extractAndParseJson(res) : res;
                if (!data) { showToast("AI 응답을 이해하지 못했어요. 다시 시도해주세요", "error"); return; }
                if (wordFormGone(seq)) return;   // 창이 바뀌었다 — 다른 단어 창에 넣지 않는다

                if (spInp && data.example) spInp.value = data.example.trim();
                if (meInp && data.meaning) meInp.value = data.meaning.trim();
                showToast(cur ? "예문 번역을 채웠어요! ✨" : "예문을 만들었어요! ✨", "success");
            } catch (e) {
                showToast("AI 추천 중 문제가 생겼어요. 잠시 후 다시 시도해주세요", "error");
            } finally {
                if (icon) icon.className = prevCls || 'fa-solid fa-wand-magic-sparkles text-xs';
            }
        }

        function clearIdiomRows() {
            const box = document.getElementById('idiom-entries-box');
            if (box) box.innerHTML = '';
        }

        function getIdiomRowsData() {
            const rows = document.querySelectorAll('#idiom-entries-box > div');
            const result = [];
            rows.forEach(row => {
                const idiomInput = row.querySelector('[data-idiom-field="idiom"]');
                const meaningInput = row.querySelector('[data-idiom-field="meaning"]');
                const idiomVal = idiomInput ? idiomInput.value.trim() : '';
                if (idiomVal) {
                    const row0 = { idiom: idiomVal, idiomMeaning: meaningInput ? meaningInput.value.trim() : '' };
                    const exIn = row.querySelector('[data-idiom-field="example"]');
                    const exMeIn = row.querySelector('[data-idiom-field="exampleMeaning"]');
                    if (exIn && exIn.value.trim()) row0.example = exIn.value.trim();
                    if (exMeIn && exMeIn.value.trim()) row0.exampleMeaning = exMeIn.value.trim();
                    if (row.dataset && row.dataset.iid) row0.iid = row.dataset.iid;   // 글자를 고쳐도 점수가 따라오게
                    if (row.dataset && row.dataset.owner) row0.owner = row.dataset.owner;   // 같이 쓰는 관용구 — 저장 때 따로 다룬다
                    result.push(row0);
                }
            });
            return result;
        }

        //   [냐냐 요청] 관용구에도 제 등록일을 박는다 (2026-09-15).
        //   여태 관용구엔 등록 시각이 없어서 사전의 '등록순' 이 주인 단어 등록일로 갈음됐다.
        //   이제 새로 적히는 관용구는 그 순간을 적어두고, 원래 있던 줄은 그대로 둔다
        //   (없는 날짜를 지어내면 옛 관용구가 전부 오늘 등록한 것처럼 보인다).
        function stampIdiomDates(rows, prevWord) {
            const norm = (t) => String(t || '').trim().toLowerCase();
            const before = new Map();
            const beforeById = new Map();
            (prevWord && Array.isArray(prevWord.idioms) ? prevWord.idioms : []).forEach(it => {
                if (!it) return;
                if (it.idiom) before.set(norm(it.idiom), it);
                if (it.iid) beforeById.set(it.iid, it);
            });
            const now = Date.now();
            (rows || []).forEach(r => {
                //   번호로 먼저 찾는다 — 글자를 고친 줄도 등록일·DELE·점수가 따라온다
                const old = (r.iid && beforeById.get(r.iid)) || before.get(norm(r.idiom));
                if (old) {
                    if (old.addedAt) r.addedAt = old.addedAt;   // 있던 줄은 그대로
                    if (old.dele && !r.dele) r.dele = old.dele;  // DELE 뱃지도 지키고
                    if (old.iid && !r.iid) r.iid = old.iid;
                    if (Array.isArray(old.alsoUnder) && old.alsoUnder.length && !r.alsoUnder) r.alsoUnder = old.alsoUnder.slice();   // 같이 걸린 단어도
                    if (old.vetted && !r.vetted) r.vetted = old.vetted;   // 관용구 점검 '봤음' — 글자를 고쳤으면 t 가 달라 저절로 다시 본다
                } else {
                    r.addedAt = now;                             // 이번에 새로 적은 줄
                }
            });
            return rows;
        }

        // ============================================================
        // [냐냐 PATCH-5배치] 유의어 / 반의어 블록 (관용구와 동일한 +/- 방식)
        //   유의어 = 스카이(하늘색) · 반의어 = 로즈(빨강)
        //   저장 시: 미등록 유의어는 자동 등록 + 상대 단어에도 양방향 자동 연결
        // ============================================================
        const SYN_POS_ABBR = { noun:'n.', verb:'v.', adjective:'adj.', adverb:'adv.', preposition:'prep.',
                              conjunction:'conj.', pronoun:'pron.', interrogative:'int.', phrase:'phr.' };
        const SYN_TYPES = { synonym: { label: '유의어', chip: 'bg-sky-50 text-sky-600', dot: 'text-sky-500' },
                            antonym: { label: '반의어', chip: 'bg-rose-50 text-rose-600', dot: 'text-rose-500' } };

        function toggleSynonymSection() {
            const box = document.getElementById('syn-fields-box');
            const icon = document.getElementById('syn-toggle-icon');
            if (!box || !icon) return;
            const isHidden = box.classList.contains('hidden');
            box.classList.toggle('hidden');
            icon.className = isHidden ? "fa-solid fa-minus text-xs" : "fa-solid fa-plus text-xs";
            const entriesBox = document.getElementById('syn-entries-box');
            if (isHidden && entriesBox && entriesBox.children.length === 0) addSynonymRow();
        }

        let synRowCounter = 0;
        function addSynonymRow(data = {}) {
            const box = document.getElementById('syn-entries-box');
            if (!box) return;
            const rowId = 'syn-row-' + (synRowCounter++);
            const esc = (v) => String(v || '').replace(/"/g, '&quot;');
            const type = data.type === 'antonym' ? 'antonym' : 'synonym';
            // [냐냐 PATCH] 품사는 영어 약자로 (n. v. adj. ...)
            const posOpts = ALL_POS_LIST.map(p =>
                `<option value="${p}" ${data.pos === p ? 'selected' : ''}>${SYN_POS_ABBR[p] || p}</option>`).join('');
            const g = data.gender || 'none';

            const row = document.createElement('div');
            row.id = rowId;
            row.className = 'bg-slate-50/60 border border-slate-200 rounded-xl p-2.5 space-y-2';
            row.innerHTML = `
                <!-- [냐냐 PATCH] 1줄: [종류][단어][품사][뜻][성별][x] -->
                <div class="flex gap-2 items-center">
                    <select data-syn-field="type" onchange="styleSynonymRow('${rowId}')" class="shrink-0 bg-white px-2 py-2 rounded-lg border border-slate-200 text-xs font-bold focus:outline-none focus:ring-2 focus:ring-sky-400">
                        <option value="synonym" ${type === 'synonym' ? 'selected' : ''}>유의어</option>
                        <option value="antonym" ${type === 'antonym' ? 'selected' : ''}>반의어</option>
                    </select>
                    <input type="text" data-syn-field="word" placeholder="단어" autocomplete="off" value="${esc(data.word)}" class="flex-1 min-w-0 bg-white px-3 py-2 rounded-lg border border-slate-200 text-sm font-bold focus:outline-none focus:ring-2 focus:ring-sky-400">
                    <!-- [냐냐 PATCH] 품사 + 성별을 나란히 (뜻이 사이에 끼지 않게) -->
                    <select data-syn-field="pos" onchange="styleSynonymRow('${rowId}')" class="shrink-0 bg-white px-1.5 py-2 rounded-lg border border-slate-200 text-xs font-normal text-slate-600 focus:outline-none focus:ring-2 focus:ring-sky-400">${posOpts}</select>
                    <select data-syn-field="gender" onchange="applySynonymArticle('${rowId}')" class="syn-gender-sel shrink-0 bg-white px-1.5 py-2 rounded-lg border border-slate-200 text-xs font-normal text-slate-600 focus:outline-none focus:ring-2 focus:ring-sky-400">
                        <option value="none" ${g === 'none' ? 'selected' : ''}>m./f.</option>
                        <option value="masculine" ${g === 'masculine' ? 'selected' : ''}>m.</option>
                        <option value="feminine" ${g === 'feminine' ? 'selected' : ''}>f.</option>
                    </select>
                    <input type="text" data-syn-field="meaning" placeholder="뜻" autocomplete="off" value="${esc(data.meaning)}" class="flex-1 min-w-0 bg-white px-3 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-sky-400">
                    <button type="button" onclick="autofillSynonymRow('${rowId}')" title="이 단어 AI로 채우기 (뜻·품사·오타검수)" class="w-8 h-8 shrink-0 rounded-lg bg-white hover:bg-violet-50 hover:text-violet-500 text-slate-400 border border-slate-200 flex items-center justify-center transition-all"><i class="fa-solid fa-wand-magic-sparkles text-xs"></i></button>
                    <button type="button" onclick="document.getElementById('${rowId}').remove()" class="w-8 h-8 shrink-0 rounded-lg bg-white hover:bg-rose-50 hover:text-rose-500 text-slate-400 border border-slate-200 flex items-center justify-center transition-all"><i class="fa-solid fa-xmark text-xs"></i></button>
                </div>
                <!-- 2줄: 차이 설명 (유의어일 때만) -->
                <div class="flex gap-2 items-center">
                    <input type="text" data-syn-field="difference" placeholder="차이 (예: dormido : 완전히 잠든 상태 | adormecido : 잠들기 직전의 졸림)" autocomplete="off" value="${esc(data.difference)}" class="flex-1 min-w-0 bg-white px-3 py-2 rounded-lg border border-slate-200 text-sm font-normal focus:outline-none focus:ring-2 focus:ring-sky-400">
                </div>
                <input type="hidden" data-syn-field="id" value="${esc(data.id)}">
            `;
            box.appendChild(row);
            styleSynonymRow(rowId);
        }

        // 종류(유의어/반의어)에 따라 블록 테두리 색을 바꿔줌
        function styleSynonymRow(rowId) {
            const row = document.getElementById(rowId);
            if (!row) return;
            const sel = row.querySelector('[data-syn-field="type"]');
            const isAnt = sel && sel.value === 'antonym';
            row.className = isAnt
                ? 'bg-rose-50/50 border border-rose-200 rounded-xl p-2.5 space-y-2'
                : 'bg-sky-50/50 border border-sky-200 rounded-xl p-2.5 space-y-2';
            // 명사가 아니면 성별 칸은 숨김
            const posSel = row.querySelector('[data-syn-field="pos"]');
            const genSel = row.querySelector('.syn-gender-sel');
            if (posSel && genSel) genSel.classList.toggle('hidden', posSel.value !== 'noun');
            if (posSel && posSel.value === 'noun') applySynonymArticle(rowId); // 명사면 관사 붙이기

            // [냐냐 PATCH] 반의어는 반대말이라 '차이' 설명이 필요 없음 → 칸 숨기고 값도 비움
            const diffInput = row.querySelector('[data-syn-field="difference"]');
            if (diffInput) {
                diffInput.classList.toggle('hidden', isAnt);
                if (isAnt) diffInput.value = '';
            }
        }

        // [냐냐 PATCH] 명사 + 성별이 정해지면 단어 칸에 관사를 바로 붙여줌 (la casa / el libro / el/la estudiante)
        function applySynonymArticle(rowId) {
            const row = document.getElementById(rowId);
            if (!row) return;
            const posSel = row.querySelector('[data-syn-field="pos"]');
            const genSel = row.querySelector('.syn-gender-sel');
            const wordInp = row.querySelector('[data-syn-field="word"]');
            if (!posSel || !genSel || !wordInp) return;
            if (posSel.value !== 'noun') return;
            const bare = wordInp.value.trim().replace(/^(el\/la|los\/las|un\/una|unos\/unas|el|la|los|las|un|una|unos|unas)\s+/i, '');
            if (!bare) return;
            wordInp.value = buildNounDisplayForm(bare, genSel.value, /s$/i.test(bare), 'noun');
        }

        // [냐냐 PATCH] 유의어 행 하나만 AI로 채우기 (뜻·품사·성별 + 철자 오타 교정)
        async function autofillSynonymRow(rowId) {
            const row = document.getElementById(rowId);
            if (!row) return;
            const wordInp = row.querySelector('[data-syn-field="word"]');
            const raw = wordInp ? wordInp.value.trim() : '';
            if (!raw) { showToast("먼저 유의어/반의어 단어를 입력해주세요!", "error"); return; }
            if (!hasGeminiApiKey()) { showToast("AI 추천은 설정에서 API 키를 등록해야 써요!", "error"); return; }

            const btn = row.querySelector('[onclick^="autofillSynonymRow"]');
            const icon = btn ? btn.querySelector('i') : null;
            const prevCls = icon ? icon.className : '';
            if (icon) icon.className = 'fa-solid fa-spinner fa-spin text-xs';
            const seq = _wordFormSeq;

            try {
                const bare = raw.replace(/^(el\/la|los\/las|un\/una|unos\/unas|el|la|los|las|un|una|unos|unas)\s+/i, '');
                // 이 행이 유의어인지 반의어인지 + 원래(메인) 단어 파악
                const typeSel = row.querySelector('[data-syn-field="type"]');
                const isSynonym = !(typeSel && typeSel.value === 'antonym');
                const mainWord = (document.getElementById('input-word') || {}).value || '';
                const mainMeaning = (document.getElementById('input-meaning') || {}).value || '';

                const schema = {
                    type: "OBJECT",
                    properties: {
                        correctedWord: { type: "STRING", description: "철자 오타가 있으면 교정한 올바른 스페인어 단어(관사 없이). 정상이면 그대로" },
                        meaning: { type: "STRING", description: "핵심 한글 뜻 (짧게)" },
                        pos: { type: "STRING", enum: ["noun","verb","adjective","adverb","preposition","conjunction","pronoun","interrogative","phrase"] },
                        gender: { type: "STRING", enum: ["none","masculine","feminine"], description: "명사일 때만. 아니면 none" },
                        isPlural: { type: "BOOLEAN" },
                        difference: { type: "STRING", description: isSynonym
                            ? `유의어일 때만. "${mainWord}"와 이 단어의 차이. 반드시 형식: "${mainWord} : 설명 | ${bare} : 설명" (파이프로 구분, 콜론 뒤 명사형 짧은 설명). 서술형 금지`
                            : "반의어면 빈 문자열" }
                    },
                    required: ["correctedWord","meaning","pos","gender","difference"]
                };
                //   [냐냐 지적] roca 의 유의어로 rock 을 넣으니 AI 가 '교정' 이라며 piedra · roca 로 바꿔버렸다 (2026-10-06).
                //     교정은 한두 글자 오타만 — 다른 낱말로 갈아끼우지 않게 못박고, 아래에서 코드로도 한 번 더 막는다.
                const fixRule = `correctedWord 는 한두 글자 철자 오타일 때만 고칠 것. "${bare}" 가 영어·외래어이거나 다른 뜻의 낱말이어도 다른 단어로 바꾸지 말고 "${bare}" 그대로 두고, 그 낱말 자체의 정보를 채울 것.`;
                const prompt = isSynonym
                    ? `스페인어 단어 "${mainWord}"(뜻: ${mainMeaning})의 유의어로 "${bare}"를 등록하려 해. "${bare}"의 정보를 JSON으로 채워줘. ${fixRule} "${mainWord}" 로 바꾸는 것도 안 됨. 뜻은 한국어로 짧게. difference에는 두 단어의 차이를 "단어A : 설명 | 단어B : 설명" 형식으로.`
                    : `스페인어 단어 "${bare}"의 정보를 JSON으로. ${fixRule} 뜻은 한국어로 짧게. difference는 빈 문자열.`;
                const sys = "You are a precise Spanish dictionary. Output strictly the JSON schema. Korean meaning. No markdown, no extra text.";
                const res = await callGemini(prompt, sys, schema);
                const data = (typeof res === 'string') ? extractAndParseJson(res) : res;
                if (!data) { showToast("AI 응답을 이해하지 못했어요. 다시 시도해주세요", "error"); return; }
                if (wordFormGone(seq)) return;   // 창이 바뀌었다 — 다른 단어 창에 넣지 않는다
                //   그래도 다른 낱말을 들고 오면(원래 단어로 · 세 글자 넘게 다른 낱말로) 아무것도 안 채운다 —
                //   뜻·품사도 그 낱말의 것이라 섞이면 더 헷갈린다.
                const bareKey = s => stripAccents(String(s || '').toLowerCase().trim()).replace(/^(el|la|los|las|un|una|unos|unas)\s+/, '');
                const proposed = String(data.correctedWord || '').trim();
                if (proposed && bareKey(proposed) !== bareKey(bare)
                    && (bareKey(proposed) === bareKey(mainWord) || typeof levenshtein !== 'function' || levenshtein(bareKey(proposed), bareKey(bare)) > 2)) {
                    showToast(`AI 가 "${bare}" 를 "${proposed}" (으)로 바꾸려 해서 그대로 뒀어요. 직접 채워 주세요`, "warning");
                    return;
                }

                // 값 채우기
                const posSel = row.querySelector('[data-syn-field="pos"]');
                const genSel = row.querySelector('.syn-gender-sel');
                const meanInp = row.querySelector('[data-syn-field="meaning"]');
                if (posSel && data.pos) posSel.value = data.pos;
                if (genSel && data.gender) genSel.value = data.gender;
                if (meanInp && data.meaning) meanInp.value = data.meaning;
                // 차이 설명 채우기 (유의어만)
                const diffInp = row.querySelector('[data-syn-field="difference"]');
                if (diffInp && isSynonym && data.difference) diffInp.value = data.difference;
                // 오타 교정된 단어 + 관사 반영
                const fixed = (data.correctedWord || bare).trim();
                if (wordInp) {
                    wordInp.value = (data.pos === 'noun')
                        ? buildNounDisplayForm(fixed, data.gender, data.isPlural, 'noun')
                        : fixed;
                }
                styleSynonymRow(rowId); // 성별칸 표시/숨김 + 관사 재적용
                const wasTypo = fixed.toLowerCase() !== bare.toLowerCase();
                showToast(wasTypo ? `철자를 "${fixed}"로 고치고 정보를 채웠어요! ✨` : "AI가 정보를 채웠어요! ✨", "success");
            } catch (e) {
                showToast("AI 추천 중 문제가 생겼어요. 잠시 후 다시 시도해주세요", "error");
            } finally {
                if (icon) icon.className = prevCls || 'fa-solid fa-wand-magic-sparkles text-xs';
            }
        }

        // [냐냐 요청] 유의어·반의어 칸 통째로 AI 보완 (2026-10-06) — 관용구 보완과 같은 방식.
        //   있는 줄은 그대로 두고 ① 빈 뜻·차이만 채우고 ② 빠진 유의어·반의어를 0~3개 더한다.
        async function aiAugmentSynonyms(btn) {
            const word = ((document.getElementById('input-word') || {}).value || '').trim();
            const meaning = ((document.getElementById('input-meaning') || {}).value || '').trim();
            if (!word) { showToast("먼저 단어를 입력해주세요!", "error"); return; }
            if (!hasGeminiApiKey()) { showToast("AI 추천은 설정에서 API 키를 등록해야 써요!", "error"); return; }
            const box = document.getElementById('syn-fields-box');
            if (box && box.classList.contains('hidden')) toggleSynonymSection();
            const rows = [...document.querySelectorAll('#syn-entries-box > div')];
            const get = (r, f) => ((r.querySelector(`[data-syn-field="${f}"]`) || {}).value || '').trim();
            const cur = rows.map((r, i) => ({ i, r, word: get(r, 'word'), type: get(r, 'type') || 'synonym', mean: get(r, 'meaning'), diff: get(r, 'difference') })).filter(x => x.word);
            const seq = _wordFormSeq;
            await withSpinner(btn, async () => {
                const schema = { type: "OBJECT", properties: {
                    fill: { type: "ARRAY", items: { type: "OBJECT", properties: { i: { type: "INTEGER" }, meaning: { type: "STRING" }, difference: { type: "STRING" } }, required: ["i", "meaning", "difference"] } },
                    add: { type: "ARRAY", items: { type: "OBJECT", properties: {
                        word: { type: "STRING", description: "관사 없이 단어만" }, pos: { type: "STRING", enum: ["noun","verb","adjective","adverb","preposition","conjunction","pronoun","interrogative","phrase"] },
                        gender: { type: "STRING", enum: ["none","masculine","feminine"] }, isPlural: { type: "BOOLEAN" }, meaning: { type: "STRING" },
                        type: { type: "STRING", enum: ["synonym","antonym"] }, difference: { type: "STRING" } }, required: ["word","pos","gender","meaning","type","difference"] } } }, required: ["fill", "add"] };
                const prompt = `스페인어 단어 "${word}"${meaning ? `(뜻: ${meaning})` : ''} 의 유의어·반의어 목록을 보완해줘.
지금 있는 것:
${cur.length ? cur.map(x => `${x.i}. [${x.type === 'antonym' ? '반의어' : '유의어'}] ${x.word} = ${x.mean || '(뜻 없음)'}${x.type === 'antonym' ? '' : ` | 차이: ${x.diff || '(없음)'}`}`).join('\n') : '(없음)'}
① fill: 위 목록에서 뜻이나 (유의어의) 차이가 비어 있는 줄만, 번호 i 와 함께 채워줘 (있는 건 그대로 돌려줘). 반의어의 difference 는 빈 문자열. 다 차 있으면 빈 배열.
② add: 위에 없는 유의어·반의어를 0~3개. 학습에 쓸모 있는 실제 낱말만, 억지로 만들지 말 것. 반의어가 있을 법한 단어인데 목록에 반의어가 없으면 하나는 넣을 것.
difference 는 유의어일 때만, 반드시 "${word.replace(/^(el|la|los|las)\s+/i, '')} : 짧은 명사형 설명 | 그 단어 : 짧은 명사형 설명" 형식. 영어 뜻을 섞지 말 것.`;
                const res = await callGemini(prompt, "You are a precise Spanish (Spain) dictionary. Output strictly the JSON schema. Korean meanings. No markdown.", schema);
                const data = (typeof res === 'string') ? extractAndParseJson(res) : res;
                if (!data) { showToast("AI 응답을 이해하지 못했어요. 다시 시도해주세요", "error"); return; }
                if (wordFormGone(seq)) return;   // 창이 바뀌었다 — 다른 단어 창에 넣지 않는다
                let filled = 0, added = 0;
                (data.fill || []).forEach(f => {
                    const x = cur.find(c => c.i === f.i); if (!x) return;
                    const set = (field, v) => { const inp = x.r.querySelector(`[data-syn-field="${field}"]`); if (inp && !inp.value.trim() && v) { inp.value = String(v).trim(); filled++; } };
                    set('meaning', f.meaning);
                    if (x.type !== 'antonym') set('difference', f.difference);
                });
                const have = new Set(cur.map(x => normalizeSpanishAnswer(x.word)));
                have.add(normalizeSpanishAnswer(word));
                (data.add || []).forEach(a0 => {
                    const a = fixSelfSynonym(a0, word);
                    if (!a || !a.word) return;
                    //   AI 가 'centro de fitness' 를 복수라고 해서 'los centro …' 가 됐다 — 첫 낱말이 -s 로 끝날 때만 복수로 믿는다
                    const plural = !!a.isPlural && /s$/i.test(a.word.trim().split(/\s+/)[0]);
                    const shown = buildNounDisplayForm(a.word.trim(), a.gender, plural, a.pos);
                    if (have.has(normalizeSpanishAnswer(shown)) || have.has(normalizeSpanishAnswer(a.word))) return;
                    have.add(normalizeSpanishAnswer(shown));
                    const t = a.type === 'antonym' ? 'antonym' : 'synonym';
                    addSynonymRow({ word: shown, pos: a.pos || 'noun', gender: a.gender || 'none', meaning: a.meaning || '', difference: t === 'antonym' ? '' : (a.difference || ''), type: t });
                    added++;
                });
                showToast(filled || added ? `빈 칸 ${filled}개 채우고 ${added}개 더했어요 ✨` : "더 보탤 게 없대요 — 지금 목록 그대로 좋아요", filled || added ? "success" : "info");
            });
        }

        function clearSynonymRows() {
            const box = document.getElementById('syn-entries-box');
            if (box) box.innerHTML = '';
        }

        // 폼에서 유의어 입력값 수집 (단어가 비어있는 줄은 무시)
        function getSynonymRowsData() {
            const rows = document.querySelectorAll('#syn-entries-box > div');
            const out = [];
            rows.forEach(row => {
                const get = (f) => { const el = row.querySelector(`[data-syn-field="${f}"]`); return el ? el.value.trim() : ''; };
                const word = get('word');
                if (!word) return;
                const pos = get('pos') || 'noun';
                const gender = get('gender') || 'none';
                const type = get('type') === 'antonym' ? 'antonym' : 'synonym';
                out.push({
                    id: get('id') || null,
                    // [냐냐 PATCH] 명사면 성별에 맞는 관사를 붙여서 저장
                    word: (pos === 'noun') ? buildNounDisplayForm(word, gender, /s$/i.test(word), pos) : word,
                    pos,
                    gender,
                    meaning: get('meaning'),
                    difference: (type === 'antonym') ? '' : get('difference'), // 반의어는 차이 설명 없음
                    type
                });
            });
            return out;
        }

        // 저장된 링크(id 기반)를 폼에 다시 채우기
        function fillSynonymRows(word) {
            clearSynonymRows();
            const links = (word && Array.isArray(word.synonyms)) ? word.synonyms : [];
            const box = document.getElementById('syn-fields-box');
            const icon = document.getElementById('syn-toggle-icon');
            links.forEach(link => {
                const target = vocabulary.find(v => v.id === link.id);
                if (!target) return; // 삭제된 단어는 건너뜀
                addSynonymRow({ id: target.id, word: target.word, pos: target.pos, gender: target.gender || 'none', meaning: target.meaning, difference: link.difference || '', type: link.type });
            });
            if (links.length > 0 && box && icon) {
                box.classList.remove('hidden');
                icon.className = "fa-solid fa-minus text-xs";
            }
        }

        //   [냐냐 지적] logotipo 를 등록하니 유의어 칸에 isotipo 대신 el logotipo 가 들어왔다 (2026-10-06).
        //     AI 가 단어 이름 자리에 원래 단어를 적어도 차이 설명엔 'logotipo : … | isotipo : …' 로 진짜 이름이 남아 있다.
        //     원래 단어와 같으면 차이 설명에서 다른 이름을 꺼내 쓰고, 그것도 없으면 그 줄은 버린다.
        //     악센트는 떼지 않는다 (carne ≠ carné).
        function fixSelfSynonym(item, mainWord) {
            if (!item || !item.word) return item;
            const ART = /^(el\/la|los\/las|el|la|los|las|un|una|unos|unas)\s+/;
            const key = s => String(s || '').normalize('NFC').toLowerCase().trim().replace(ART, '');
            if (!key(mainWord) || key(item.word) !== key(mainWord)) return item;
            const names = String(item.difference || '').split('|').map(p => p.split(':')[0].trim()).filter(Boolean);
            const other = names.find(n => key(n) && key(n) !== key(mainWord));
            if (!other) return null;
            return Object.assign({}, item, { word: other.replace(/^(el\/la|los\/las|el|la|los|las|un|una|unos|unas)\s+/i, '') });
        }

        // [냐냐 PATCH-5배치] 명사면 관사를 붙여서 표시형으로 (복수면 los/las)
        function buildNounDisplayForm(word, gender, isPlural, pos) {
            const raw = String(word || '').trim();
            if (!raw || pos !== 'noun') return raw;
            if (/^(el|la|los|las|un|una|unos|unas|el\/la|los\/las)\s+/i.test(raw)) return raw; // 이미 관사 있음
            let art;
            if (gender === 'feminine') art = isPlural ? 'las' : 'la';
            else if (gender === 'masculine') art = isPlural ? 'los' : 'el';
            else art = isPlural ? 'los/las' : 'el/la'; // 남녀공용
            return `${art} ${raw}`;
        }

        // 중복 판정: 단어 + 품사가 둘 다 같을 때만 같은 단어 (el poder 명사 ≠ poder 동사)
        //
        // [냐냐 요청] ⚠️ 악센트·물결표는 절대 떼고 비교하면 안 된다 — 스페인어는 뜻이 아예 달라진다.
        //   carne(고기) ≠ carné(증명서) · papa(감자) ≠ papá(아빠) · ano ≠ año(해)
        //   예전엔 NFD로 악센트를 떼서 비교했고, 그래서 carné를 carne의 중복으로 보고
        //   '합치기'(=한쪽 삭제)를 하자고 했다. NFC로 모양만 통일하고 글자는 그대로 본다.
        //   찾기·검색은 지금도 악센트를 무시한다(stripAccents) — 여기만 정확히 본다.
        function findExistingWord(wordText, pos, excludeId) {
            const norm = (t) => String(t || '').toLowerCase().trim()
                .normalize('NFC')
                .replace(/^(el\/la|los\/las|un\/una|unos\/unas|el|la|los|las|un|una|unos|unas)\s+/, '').trim();
            const target = norm(wordText);
            return vocabulary.find(w => w.id !== excludeId && norm(w.word) === target && w.pos === pos) || null;
        }

        // ⭐ 유의어/반의어 저장 — 자동 등록 + 양방향 연결 + 삭제된 링크 정리
        //   반환: { links, newIds, linkedNames }
        function applySynonymLinks(wordObj, rows) {
            const prevLinks = Array.isArray(wordObj.synonyms) ? wordObj.synonyms : [];
            const links = [];
            const newIds = [];      // 이번에 자동 등록된 단어들
            const linkedNames = []; // 자동 연결된 상대 단어 이름 (토스트용)

            rows.forEach(r => {
                // 1) 이미 링크된 단어(id 있음) → 그대로 사용
                let target = r.id ? vocabulary.find(v => v.id === r.id) : null;
                // 2) 단어+품사로 기존 단어 찾기 (중복 등록 방지)
                if (!target) target = findExistingWord(r.word, r.pos);
                // 3) 그래도 없으면 → 자동 등록 (단어·품사·뜻이 다 있으니 등록 요건 충족)
                if (!target) {
                    target = {
                        id: 'word-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7),
                        word: r.word,
                        meaning: r.meaning || '',
                        pos: r.pos || 'noun',
                        idioms: [],
                        example: '',
                        exampleMeaning: '',
                        notes: '',
                        mastered: false,
                        score: 0,
                        synonyms: []
                    };
                    if (target.pos === 'noun') target.gender = r.gender || 'none';
                    vocabulary.unshift(target);
                    s3('word', target); s3('wordOrder');
                    newIds.push(target.id);
                    //   [냐냐 요청] 등록하는 그 자리에서 DELE 레벨도 채운다 (유의어 자동 등록도 같이)
                    if (typeof ensureWordDeleLevel === 'function') ensureWordDeleLevel(target.id);
                    logAction('new-word'); // 자동 등록도 오늘 신규등록 카운트에 포함
                }
                if (target.id === wordObj.id) return; // 자기 자신은 링크 안 함

                links.push({ id: target.id, type: r.type, difference: r.difference || '' });

                // 4) 양방향 자동 연결 — 상대 단어에도 나를 걸어줌 (차이 설명은 그대로 공유)
                s3('word', target);
                if (!Array.isArray(target.synonyms)) target.synonyms = [];
                const already = target.synonyms.find(l => l.id === wordObj.id);
                if (already) {
                    already.type = r.type;
                    already.difference = r.difference || '';
                } else {
                    target.synonyms.push({ id: wordObj.id, type: r.type, difference: r.difference || '' });
                    if (!newIds.includes(target.id)) linkedNames.push(target.word); // 새로 등록한 건 토스트에서 제외
                }
            });

            // 5) 내가 뺀(−) 링크는 상대 쪽에서도 제거 (양방향 해제)
            const keptIds = links.map(l => l.id);
            prevLinks.forEach(old => {
                if (keptIds.includes(old.id)) return;
                const other = vocabulary.find(v => v.id === old.id);
                if (other && Array.isArray(other.synonyms)) {
                    other.synonyms = other.synonyms.filter(l => l.id !== wordObj.id);
                    s3('word', other);
                }
            });

            wordObj.synonyms = links;
            return { links, newIds, linkedNames };
        }

        // [냐냐 PATCH-5배치] 자동 등록된 단어들의 상세정보를 차례로 채우기 (한 번에 한 창씩)
        let _synonymFillQueue = [];
        let _inSynonymFill = false; // 유의어 자동채우기 진행 중 표시 (저장 흐름 분기용)
        function processSynonymQueue() {
            if (!_synonymFillQueue || _synonymFillQueue.length === 0) { _inSynonymFill = false; return; }
            const nextId = _synonymFillQueue.shift();
            const w = vocabulary.find(v => v.id === nextId);
            if (!w) { processSynonymQueue(); return; }
            _inSynonymFill = true;
            // openWordModal이 이 단어의 저장된 유의어 링크(원래 단어 포함)를 폼에 복원해줌
            openWordModal(nextId);
            // [냐냐 요청] 문법 표의 단어 연결에서 온 흐름이면 단어창을 연결창 위로 올린다.
            //   안 올리면 연결창(z-60)이 단어창(z-50)을 덮어서 창이 "아예 안 뜨는" 것처럼 보인다.
            //   (연결창 흐름이 아니면 아무것도 안 한다)
            if (typeof liftWordModalOverWordLink === 'function') liftWordModalOverWordLink();
            // 자동완성은 "빈 칸만" 채우도록(forceOverwrite=false) → 이미 걸려있는 유의어 링크를 지우지 않음
            setTimeout(() => {
                if (typeof triggerAiAutofill === 'function') triggerAiAutofill(false);
            }, 300);
        }

        function clearConjugationFields() {
            // [냐냐 PATCH] 시제 블록 초기화 — 빈 현재시제 블록 하나만 남김
            const box = document.getElementById('conj-tense-blocks');
            if (box) { box.innerHTML = ''; addTenseBlock('presente', {}, 'regular', 'none'); }
        }

        function closeWordModal() {
            wordFormNext();
            _wordFormFromAiCard = null;
            document.getElementById('word-modal').classList.add('hidden');
            hideAiLoadingOverlay();
            // [냐냐 요청] 단어 연결 화면에서 올려뒀던 경우 — 층·배경을 되돌리고,
            //   방금 고치거나 새로 등록한 내용을 반영해서 연결창을 다시 그린다
            if (typeof dropWordModalAfterWordLink === 'function' && dropWordModalAfterWordLink()) {
                if (typeof renderGrammarWordLink === 'function') renderGrammarWordLink();
            }
            //   관용구 점검·활용 점검 창에서 연 단어면 그 창을 다시 띄운다 (목록 그대로)
            if (typeof idiomCheckBackFromWord === 'function') idiomCheckBackFromWord();
            if (typeof conjCheckBackFromWord === 'function') conjCheckBackFromWord();
        }

        function showConfirm(title, desc, onOk, options = {}) {
            const modal = document.getElementById('confirm-modal');
            document.getElementById('confirm-modal-title').innerText = title;
            document.getElementById('confirm-modal-desc').innerText = desc;
            modal.classList.remove('hidden');

            // [냐냐 PATCH] 아이콘 커스터마이즈 (기본: 빨간 경고, 'happy'면 보라 스마일)
            const iconBox = document.getElementById('confirm-modal-icon-box');
            const iconEl = document.getElementById('confirm-modal-icon');
            if (iconBox && iconEl) {
                if (options.icon === 'happy') {
                    iconBox.className = "w-16 h-16 bg-violet-100 text-violet-600 rounded-full flex items-center justify-center text-3xl mx-auto";
                    iconEl.className = "fa-solid fa-face-smile";
                } else if (options.icon === 'info') {
                    iconBox.className = "w-16 h-16 bg-sky-100 text-sky-600 rounded-full flex items-center justify-center text-3xl mx-auto";
                    iconEl.className = "fa-solid fa-circle-info";
                } else {
                    iconBox.className = "w-16 h-16 bg-rose-100 text-rose-600 rounded-full flex items-center justify-center text-3xl mx-auto";
                    iconEl.className = "fa-solid fa-triangle-exclamation";
                }
            }
            //   [냐냐 요청] 그림을 넣는 팝업 (알 부화 메달) — 동그란 아이콘 자리를 그림이 대신한다
            const artBox = document.getElementById('confirm-modal-art');
            if (artBox) {
                artBox.innerHTML = options.artHtml || '';
                artBox.classList.toggle('hidden', !options.artHtml);
                if (iconBox) iconBox.classList.toggle('hidden', !!options.artHtml);
            }

            const btnOk = document.getElementById('confirm-ok-btn');
            const btnCancel = document.getElementById('confirm-cancel-btn');

            // [냐냐 PATCH] 버튼 라벨/색상 커스터마이즈 (기본: 삭제 확정 - 빨강)
            btnOk.innerText = options.okLabel || '삭제 확정';
            btnCancel.innerText = options.cancelLabel || '취소';
            btnCancel.classList.toggle('hidden', !!options.hideCancel);   // 고를 것이 없는 알림 (30분 쉬면 새로고침)
            if (options.okStyle === 'primary') {
                btnOk.className = "flex-1 py-3 bg-violet-600 hover:bg-violet-700 text-white font-bold rounded-xl text-sm transition-all active:scale-95 shadow-md shadow-violet-100";
            } else {
                btnOk.className = "flex-1 py-3 bg-red-600 hover:bg-red-700 text-white font-bold rounded-xl text-sm transition-all active:scale-95 shadow-md shadow-red-100";
            }

            const cleanup = () => {
                modal.classList.add('hidden');
                btnOk.onclick = null;
                btnCancel.onclick = null;
            };

            btnOk.onclick = () => {
                onOk();
                cleanup();
            };
            btnCancel.onclick = () => {
                if (options.onCancel) options.onCancel();
                cleanup();
            };
            // [냐냐 PATCH] 엔터로 확인 버튼 실행 (연속 등록 편하게)
            //   [냐냐 요청] noEnter 면 자동 포커스도 엔터 실행도 안 한다.
            //   갑자기 뜨는 알림(예: 알 부화)에 이걸 켜야 한다 — 쓰기 복습처럼 엔터를 계속
            //   누르는 중에 팝업이 뜨면, 그 엔터가 확인 버튼을 눌러버려서 내용을 볼 새도 없이 사라진다.
            if (!options.noEnter) {
                setTimeout(() => { try { btnOk.focus(); } catch(e){} }, 50);
            }
            const keyHandler = (e) => {
                if (modal.classList.contains('hidden')) { document.removeEventListener('keydown', keyHandler); return; }
                if (e.key === 'Enter' && !options.noEnter) { e.preventDefault(); btnOk.click(); document.removeEventListener('keydown', keyHandler); }
                else if (e.key === 'Escape') { e.preventDefault(); btnCancel.click(); document.removeEventListener('keydown', keyHandler); }
            };
            document.addEventListener('keydown', keyHandler);
        }

        // ============================================================
        // [냐냐 요청] 한글 뜻만 알 때 — 뜻 칸에 한글을 적고 'AI 추천'을 누르면
        //   스페인어 단어부터 찾아준다. (예전엔 스페인어를 모르면 아무것도 못 했다:
        //   오프라인 사전은 18개뿐이고, AI 추천은 스페인어 단어 칸을 기준으로만 돌았다)
        //   후보가 하나면 바로 채워서 이어가고, 여럿이면 단어칸 아래 목록에서 고르게 한다
        //   ("빨래" → la colada / lavar la ropa 처럼 갈리는 경우가 많다)
        // ============================================================
        const hasKoreanText = (s) => /[가-힣ㄱ-ㅎㅏ-ㅣ]/.test(String(s || ''));

        async function findSpanishFromKorean(meaningText) {
            const btn = document.getElementById('ai-autofill-btn');
            const originalHtml = btn ? btn.innerHTML : '';
            if (btn) { btn.disabled = true; btn.innerHTML = `<i class="fa-solid fa-spinner animate-spin"></i> 찾는 중...`; }
            const seq = _wordFormSeq;

            const prompt = `한국어 뜻 "${meaningText}" 에 해당하는 스페인어 단어·표현을 찾아주세요.
            - 실제로 쓰이는 것만 1~4개. 억지로 개수를 채우지 말 것.
            - 뜻이 갈리면 갈리는 대로 다 넣을 것. 예: "빨래" → la colada(빨랫감, 명사), lavar la ropa(빨래하다, 동사)
            - word: 명사면 관사를 붙여서(el/la), 동사는 원형, 그 외는 단어만.
            - meaning: 그 단어의 한국어 뜻을 짧게. 원래 물어본 뜻과 어떻게 다른지 드러나게 쓸 것.
            - difference: 다른 후보와 무엇이 다른지 한 줄로. 쓰임새·말투·상황 위주로 (예: "일상에서 가장 흔함", "문어체·격식, 말할 때는 거의 안 씀").
              후보가 하나뿐이면 빈 문자열.
            - example: 그 단어를 쓴 짧은 스페인어 예문 하나.
            - exampleMeaning: 그 예문의 한국어 뜻.
            - pos 는 noun/verb/adjective/adverb/preposition/conjunction/pronoun/interrogative/phrase 중 하나.
            - 가장 흔하고 대표적인 것을 맨 앞에 둘 것.`;
            const system = "You are a Spanish-Korean dictionary. Output strictly valid JSON matching the schema. No explanations, no markdown fences.";
            const schema = {
                type: "OBJECT",
                properties: {
                    candidates: {
                        type: "ARRAY",
                        items: {
                            type: "OBJECT",
                            properties: {
                                word: { type: "STRING", description: "스페인어 단어. 명사는 관사 포함(el libro), 동사는 원형" },
                                meaning: { type: "STRING", description: "짧은 한국어 뜻" },
                                difference: { type: "STRING", description: "다른 후보와 무엇이 다른지 한 줄" },
                                example: { type: "STRING", description: "그 단어를 쓴 짧은 스페인어 예문" },
                                exampleMeaning: { type: "STRING", description: "예문의 한국어 뜻" },
                                pos: { type: "STRING", description: "noun|verb|adjective|adverb|preposition|conjunction|pronoun|interrogative|phrase" }
                            },
                            required: ["word", "meaning", "pos"]
                        }
                    }
                },
                required: ["candidates"]
            };

            try {
                const responseText = await callGemini(prompt, system, schema, 'low', GEMINI_MODEL_FLASH_LITE);
                if (wordFormGone(seq)) return;   // 창이 바뀌었다 — 다른 단어 창에 넣지 않는다
                const result = extractAndParseJson(responseText);
                const list = (result.candidates || []).filter(c => c && (c.word || '').trim()).slice(0, 4);
                if (!list.length) {
                    showToast(`"${meaningText}" 에 맞는 스페인어를 못 찾았어요. 뜻을 조금 다르게 적어보세요!`, "warning");
                    return;
                }
                if (list.length === 1) {
                    // 하나뿐이면 바로 채우고 원래 흐름(단어 분석)으로 이어간다
                    document.getElementById('input-word').value = list[0].word.trim();
                    showToast(`"${list[0].word.trim()}" 를 찾았어요! 이어서 채우는 중...`, "success");
                    await triggerAiAutofill();
                    return;
                }
                //   [냐냐 요청] 좁은 드롭다운으로는 비교가 안 된다 — 나란히 펼쳐서 고르게 한다 (2026-09-15)
                openAiCandidates(list, meaningText);
                showToast(`비슷한 뜻이 ${list.length}개예요. 비교하고 골라주세요!`, "info");
            } catch (e) {
                console.warn("한글→스페인어 찾기 실패", e);
                showToast(describeGeminiError(e), "error");
            } finally {
                if (btn) { btn.disabled = false; btn.innerHTML = originalHtml; }
            }
        }

        // ============================================================
        // [냐냐 요청] 후보 비교 창 (2026-09-15).
        //   예전엔 단어칸 아래 좁은 드롭다운에 '단어 / 짧은 뜻 / 품사' 만 떠서,
        //   '혹시' 처럼 뜻이 여럿인 말을 찾으면 뭐가 다른지 몰라 하나씩 눌러봐야 했다.
        //   ⚠️ AI 를 더 부르지 않는다 — 같은 호출의 스키마에 차이·예문 칸만 더해서 받아온다.
        // ============================================================
        function openAiCandidates(list, meaningText) {
            const body = document.getElementById('ai-cand-body');
            const sub = document.getElementById('ai-cand-sub');
            if (!body) { renderAiWordCandidates(list); return; }
            if (sub) sub.innerText = `"${meaningText}" 로 찾은 ${list.length}개예요. 쓰임을 보고 고르면 그 단어로 이어서 채워드려요.`;
            body.innerHTML = list.map(c => {
                const word = String(c.word || '').trim();
                const safe = word.replace(/'/g, "\\'");
                const pos = (typeof POS_LABELS !== 'undefined' && POS_LABELS[c.pos]) ? POS_LABELS[c.pos] : (c.pos || '');
                const chip = (typeof posChipColor === 'function') ? posChipColor({ pos: c.pos }) : 'bg-slate-100 text-slate-600';
                //   이미 단어장에 있으면 알려준다 (또 등록하지 않게)
                const bare = (x) => String(x || '').toLowerCase().replace(/^(el|la|los|las|un|una)\s+/, '').trim();
                const have = (vocabulary || []).find(v => bare(v.word) === bare(word));
                return `
                <button type="button" onclick="pickAiWordCandidate('${safe}')"
                    class="text-left rounded-2xl border-2 border-slate-200 hover:border-violet-400 hover:bg-violet-50/40 p-4 space-y-2 transition-all active:scale-[0.99]">
                    <div class="flex items-center gap-2">
                        <span class="text-base font-extrabold text-slate-900 min-w-0 break-words">${escapeHtml(word)}</span>
                        <span class="shrink-0 px-2 py-0.5 text-[10px] font-black rounded-full ${chip}">${escapeHtml(pos)}</span>
                        ${have ? `<span class="ml-auto shrink-0 px-2 py-0.5 text-[10px] font-black rounded-lg bg-emerald-100 text-emerald-700">이미 있음 ${formatScore(have)}</span>` : ''}
                    </div>
                    <p class="text-sm font-bold text-slate-700">${escapeHtml(c.meaning || '')}</p>
                    ${c.difference ? `<p class="text-[11px] font-semibold text-violet-700 bg-violet-50 border border-violet-100 rounded-lg px-2 py-1.5">${escapeHtml(c.difference)}</p>` : ''}
                    ${c.example ? `<div class="bg-teal-50/40 border-l-2 border-teal-400 rounded-r-lg px-2 py-1.5">
                        <p class="text-[11px] font-bold text-slate-700">${escapeHtml(c.example)}</p>
                        ${c.exampleMeaning ? `<p class="text-[10px] text-slate-400 italic">${escapeHtml(c.exampleMeaning)}</p>` : ''}
                    </div>` : ''}
                </button>`;
            }).join('');
            document.getElementById('ai-cand-modal').classList.remove('hidden');
        }
        function closeAiCandidates() {
            const m = document.getElementById('ai-cand-modal');
            if (m) m.classList.add('hidden');
        }

        // 후보 목록은 단어칸 아래의 기존 자동완성 드롭다운 자리를 그대로 쓴다 (비교 창을 못 쓸 때의 그물)
        function renderAiWordCandidates(list) {
            const box = document.getElementById('word-suggestions');
            if (!box) return;
            box.innerHTML = list.map(c => {
                const safe = String(c.word).trim().replace(/'/g, "\\'");
                const posLabel = (typeof POS_LABELS !== 'undefined' && POS_LABELS[c.pos]) ? POS_LABELS[c.pos] : (c.pos || '');
                return `<div onclick="pickAiWordCandidate('${safe}')" class="px-4 py-2.5 hover:bg-violet-50 cursor-pointer flex items-center justify-between gap-2 text-xs transition-colors">
                    <div class="flex flex-col min-w-0">
                        <span class="font-bold text-slate-800 truncate">${escapeHtml(String(c.word).trim())}</span>
                        <span class="text-slate-400 text-[10px] truncate">${escapeHtml(c.meaning || '')}</span>
                    </div>
                    <span class="text-[9px] font-bold text-violet-600 bg-violet-50 rounded-md px-1.5 py-0.5 shrink-0">${escapeHtml(posLabel)}</span>
                </div>`;
            }).join('');
            box.classList.remove('hidden');
        }

        function pickAiWordCandidate(word) {
            closeAiCandidates();
            document.getElementById('word-suggestions').classList.add('hidden');
            document.getElementById('input-word').value = word;
            triggerAiAutofill();
        }

        //   뜻을 쉼표로 가른 한 칸씩 — '~가 당첨되다(역)' → '(역)~가 당첨되다', '입다(옷이) (역)' → '(역)입다(옷이)'
        //   ⚠️ 한 칸에 표시가 둘이면 순서대로 다 앞으로. 가운데 들어간 것도 앞으로 모은다.
        function normalizeMeaningMarks(meaning) {
            return String(meaning || '').split(',').map(part => {
                const marks = [];
                const rest = part.replace(/\s*\((역|재|남|스|구|속)\)\s*/g, (m, k) => { if (!marks.includes(k)) marks.push(k); return ' '; })
                    .replace(/\s+/g, ' ').replace(/\s+([.,;:!?)])/g, '$1').trim();   // '있다(역).' → '있다.' (빈칸 없이)
                return marks.map(k => `(${k})`).join('') + rest;
            }).join(', ');
        }

        // [냐냐 결정] 등록할 때 돌던 '뜻 지역 따로 묻기 · 엉뚱한 뜻 경고 · 등록 창 관용구 미리 점검' 은 뺐다 (2026-10-14).
        //   10/13 에 넣었는데(cc8bf81·336b832) 등록이 1.5초 → 3.5~6초로 늘고 Gemini 호출이 늘어 한도·3.5 멈춤에 휘둘렸다.
        //   뜻·지역은 Claude 가 7일마다 새 단어 점검(+ 월간 정리 12번)으로 더 정확히 본다. 저장 뒤 관용구 점검(vetIdiomsAfterSave)만 남긴다.
        //   되살리려면 cc8bf81·336b832·de7484b 를 본다.

        // PREMIUM LIVE AI AUTOFILL (Improved with actual Gemini intelligence for phrase & tip generation)
        async function triggerAiAutofill(force = true) {
            const rawWord = document.getElementById('input-word').value.trim();
            if (!rawWord) {
                // [냐냐 요청] 단어칸이 비어 있어도 뜻 칸에 한글이 있으면 거기서 스페인어를 찾아준다
                const meaningText = (document.getElementById('input-meaning')?.value || '').trim();
                if (hasKoreanText(meaningText)) {
                    if (!hasGeminiApiKey()) {
                        showToast("한글 뜻으로 스페인어를 찾으려면 Gemini API 키가 필요해요. 우측 상단 배지에서 등록해 주세요!", "warning");
                        openApiKeyModal();
                        return;
                    }
                    await findSpanishFromKorean(meaningText);
                    return;
                }
                showToast("단어 입력창에 스페인어 단어를 먼저 적어주세요! (한글 뜻만 알면 뜻 칸에 적고 눌러도 돼요)", "error");
                return;
            }

            // [PATCH] API 키가 없으면 굳이 실패할 호출을 시도하지 않고 바로 안내
            if (!hasGeminiApiKey()) {
                showToast("Gemini API 키가 없어서 AI 추천 대신 오프라인 추측을 사용합니다. 우측 상단 배지에서 키를 등록하면 진짜 AI 추천을 받을 수 있어요!", "warning");
                runOfflineAutofill(rawWord);
                return;
            }

            const btn = document.getElementById('ai-autofill-btn');
            const originalHtml = btn.innerHTML;
            
            btn.disabled = true;
            btn.innerHTML = `<i class="fa-solid fa-spinner animate-spin"></i> 분석 중...`;
            showAiLoadingOverlay();
            const seq = _wordFormSeq;

            // [PATCH-속도개선] 프롬프트를 간결하게 줄여서 모델이 더 빠르게 응답하도록 함
            //   [냐냐 요청] 품사를 직접 골라뒀으면 그 품사의 뜻으로만 채우게 한다.
            //   futuro 는 명사(미래)이자 형용사(미래의)라, 안 알려주면 AI 가 제 마음대로 고른다.
            const pickedPos = pickedPosValue();
            const pickedPosLine = pickedPos ? `
            ⚠️ 가장 중요: 이 단어를 **"${(typeof POS_LABELS !== 'undefined' && POS_LABELS[pickedPos]) || pickedPos}"(pos="${pickedPos}")로만** 분석하세요.
               철자가 같아도 품사에 따라 뜻이 다른 단어입니다 (futuro = 명사 '미래' / 형용사 '미래의').
               meaning·example·exampleMeaning·notes·synonyms 를 전부 그 품사로 쓰이는 경우로 채우고,
               pos 는 반드시 "${pickedPos}" 로 두세요. 다른 품사의 뜻은 섞지 마세요.` : '';
            //   [냐냐 지적] rock 을 등록하니 뜻에 '바위, 암석' (영어 뜻) 이 섞이고 유의어로 piedra 가 붙었다 (2026-10-06).
            //     예문은 셋 다 음악 이야기였다 — 철자가 영어와 같아서 뜻 칸에만 샌다. 이 한 줄로 세 번 다 '록 음악' 만 나왔다.
            const prompt = `스페인어 단어 "${rawWord}"를 분석해서 JSON 스키마에 맞게 채워주세요.${pickedPosLine}
            - **영어와 철자가 같은 낱말(rock, club, fan, test 등 외래어)은 스페인어에서 실제로 쓰이는 뜻만 적을 것. 영어 뜻을 섞지 말 것** (rock = 록 음악. '바위' 는 영어 뜻이라 안 됨 — 스페인어 바위는 roca). 유의어·반의어도 그 스페인어 뜻 기준으로.
            - 동사면 1인칭/e➡️ie/o➡️ue/e➡️i/u➡️ue(jugar)/악센트 변형(enviar→envío, continuar→continúo, reunir→reúno)/완전불규칙 중 정확히 분류하고 현재시제 변형 전부 채울 것.
            - 동사면 indefinido(직설법 부정과거) 6인칭도 전부 채우고, 부정과거 갈래(indefinido.irregular)를 그 목록에서 고를 것. 현재시제 갈래(irregularType)와 섞지 말 것 — buscar 는 현재 규칙이지만 부정과거는 '1인칭 -car ➡️ -qué'.
            - 어간모음 변화와 1인칭 불규칙이 함께 있으면 '1인칭 및 e ➡️ ie', '1인칭 및 e ➡️ i', '1인칭 및 o ➡️ ue'로 분류할 것. 예: tener(tengo, tienes...) = '1인칭 및 e ➡️ ie', decir(digo, dices, dice, decimos, decís, dicen) = '1인칭 및 e ➡️ i', venir(vengo, vienes...) = '1인칭 및 e ➡️ ie'.
            - 명사면 gender(성별)와 isPlural(복수형 여부)을 정확히 판단할 것. 입력 단어 자체가 이미 복수형이면(casas, libros 등) isPlural=true.
            - 명사면 nounUsualForm 도 볼 것: 실제로 보통 쓰는 꼴이 입력과 단·복수가 다르면 그 꼴을 (gafa→gafas, vacación→vacaciones, casas→casa). 입력이 이미 보통 꼴이거나 둘 다 흔하면 빈 문자열.
            - 명사의 복수가 단수와 **다른 뜻**으로도 쓰이면(el deber 의무 / los deberes 숙제, la esposa 아내 / las esposas 수갑) pluralMeaning 에 "los deberes = 숙제" 처럼 적을 것.
              뜻은 같은데 보통 복수로 쓴다는 이야기(gafas, pantalones)는 nounUsualForm 이 맡으니 meaning·notes 에 쓰지 말 것. 오타가 아니므로 correctedSpelling 에도 넣지 말 것.
            - estudiante, artista, cantante처럼 남녀 형태가 같고 관사만 바뀌는 사람 명사는 isCommonGender=true, gender='none'으로 (앱이 el/la로 표시함).
            - 여성명사인데 강세 있는 a-/ha-로 시작해서 단수에서 el을 쓰는 단어(agua, águila, alma, hambre, aula 등)는 usesElDespiteFeminine=true로 표시.
            - **의문사(qué, quién, dónde, cuándo, cómo, cuánto, por qué, cuál 등)와 의문사가 들어간 의문 구문은 품사를 무조건 pos="interrogative"(의문사)로 할 것.** 부사/대명사/구문으로 분류하지 말 것.
            - example은 실제로 쓰일 법한 자연스러운 스페인어 문장 1개, exampleMeaning은 그 정확한 한국어 번역.
            - **역구조 표시 (동사일 때):** 그 뜻이 **역구조동사**(gustar 처럼 '간접목적대명사 + 동사 + 주어' 로 쓰는 뜻)면 그 뜻 바로 **앞**에 "(역)". 그 밖의 뜻엔 붙이지 말 것.
              · 예: tocar → "만지다, 연주하다, (역)~가 당첨되다, (역)~가 할 차례다"
            - **재귀형(-se)으로만 쓰는 뜻은 meaning 에 넣지 말 것** — -se 동사는 학생이 따로 등록한다. 예: quedar → "남다, 만나기로 하다" ('머무르다' 는 quedarse 의 뜻이라 빼야 함). 입력이 -se 동사면 그 동사의 뜻을 그대로.
            - **지역 표시 (모든 품사):** 그 뜻이 **중남미에서만** 쓰이면 뜻 바로 앞에 "(남)", **스페인에서만** 쓰이면 "(스)".
              스페인·중남미 **양쪽에서 다 쓰는 뜻엔 절대 붙이지 말 것** — 확실할 때만. 대부분의 뜻은 표시가 없어야 한다.
              · 예: recién → "갓·막 ~한(+과거분사), (남)방금 ~했다, (남)~에야 비로소" / el zumo → "(스)주스" / el jugo → "(남)주스, 즙" / la casa → "집" (표시 없음)
            - **말투 표시 (모든 품사):** 그 뜻이 **구어**(말할 때만 쓰는 편한 말)면 뜻 바로 앞에 "(구)", **속어**(거친 말·욕·성적인 말)면 "(속)".
              "(구어)"·"(속어)"·"구어체" 같은 꼬리 글은 쓰지 말고 이 표시로만. 글에도 쓰는 보통 말엔 붙이지 말 것.
              · 예: la pasta → "파스타, 면류, (구)돈" / la caña → "지팡이, 사탕수수, (구)맥주 한 잔"
            - correctedSpelling: 입력 단어에 명백한 철자 오류가 있으면 올바른 철자만 여기에, 오타가 없으면 빈 문자열로 둘 것.
            - verbInfinitive: 동사인데 입력이 원형이 아니라 활용형이거나 대명사가 붙은 꼴이면(hablo, comí, mudarnos, dámelo) 사전 표제형 원형을 여기에. 재귀로 쓰인 꼴(mudarnos = 우리가 이사하다, me levanto)이면 -se 원형(mudarse, levantarse). 이미 원형이면(hablar, levantarse) 빈 문자열. 이때 meaning·example·활용표는 전부 그 원형 기준으로 채울 것.
            - adjMasculineBase: 형용사인데 입력이 여성형/복수형이면 사전 표제형인 남성 단수형을 여기에(관사 없이). 이미 남성 단수형이거나 성별로 안 변하는 형용사(feliz, azul 등)면 빈 문자열. 오타 교정(correctedSpelling)과는 별개로, 형태만 여성→남성으로 바꾸는 용도임.
            - idioms에는 (1) 진짜 흔한 관용구/숙어뿐 아니라 (2) 이 단어의 "핵심 문형/구문 패턴"도 넣을 것.
              구문 패턴 예시:
                · 특정 전치사와 자주 쓰이면: idiom "enfadado con [사람]", idiomMeaning "~에게 화가 난" 처럼 패턴+뜻으로.
                · gustar류 동사(gustar, encantar, importar 등)면 문형을 보여줄 것: idiom "[간접목적대명사] encanta [주어]", idiomMeaning "[주어]가 (나는) 너무 좋다" 처럼.
              대괄호 [ ]로 자리(주어/사람/사물 등)를 표시. 진짜 유용한 것만 0~3개, 없으면 빈 배열 []. 억지로 만들지 말 것.
            - notes는 "정말 알아두면 도움되는 특이사항"이 있을 때만 작성. 없으면 빈 문자열 ""로 둘 것 (억지로 채우지 말 것).
              쓸 만한 내용 예: 흔한 혼동 단어와의 차이, ser/estar 구분, 역구조동사 같은 문장 구조, 문화적/구어적 뉘앙스, 예외적 용법.
              **동사 활용·불규칙 변화 이야기는 절대 쓰지 말 것 — 활용형은 시제 표에 이미 전부 들어 있어서 두 번 쓰는 셈이 됨.**
                금지 예: "1인칭 단수와 3인칭 어미의 z가 c로 변화", "어간 모음 o가 ue로 변하는 불규칙 동사", "-ucir로 끝나는 동사의 전형적 불규칙", "어간변화 동사", "완전 불규칙 동사".
                (역구조동사처럼 '어떻게 활용하는가'가 아니라 '어떤 문장 구조로 쓰는가'인 내용은 표에 없으므로 써도 됨)
              절대 쓰지 말 것: "사람의 성품/상태/감정을 나타내는 형용사", "~를 뜻하는 명사", "일상에서 자주 쓰는 동사" 같이 뻔한 분류 설명. 형용사의 성·수 변화 여부(성변화 없음, 수변화 없음 등)도 이미 별도 항목이라 절대 쓰지 말 것. 남녀 공통 명사/성 구분 없는 명사라는 설명도 관사(el/la)로 이미 표시되므로 쓰지 말 것. 특정 전치사와 함께 쓰인다는 내용은 notes가 아니라 idioms(구문 패턴)에 넣을 것. **유의어/반의어 이야기는 notes에 절대 쓰지 말 것 — synonyms 항목이 따로 있음.** 뻔한 말만 나올 거면 빈 문자열로 둘 것.
              형식: "· "로 시작하는 불릿, 최대 2줄, 각 줄 25자 이내, 줄바꿈은 \\n 하나. 인사말/이름 호칭 금지. "~함/~됨/~임" 서술형 대신 명사형으로 끝낼 것.
            - **synonyms (중요, 반드시 채울 것):** 이 단어의 유의어(type="synonym")와 반의어(type="antonym")를 넣을 것.
              · 반의어가 존재하는 단어(형용사·부사·대부분의 상태/방향/크기 표현)라면 **반의어를 반드시 최소 1개** 넣을 것. 예: feliz↔triste, grande↔pequeño, abrir↔cerrar, siempre↔nunca, subir↔bajar.
              · 유의어도 있으면 1~2개 넣을 것. 학습에 도움되는 실제로 쓰이는 단어만.
              · 각 항목마다 word(관사 없이 단어만) · pos(품사) · gender(명사면 masculine/feminine, 아니면 none) · isPlural · meaning(한글 뜻) · type 을 전부 채울 것.
              · **difference(차이)는 유의어(synonym)일 때만 채울 것. 반의어(antonym)는 반대말이라 차이 설명이 필요 없으므로 반드시 빈 문자열 "" 로 둘 것.**
              · 유의어의 difference: **아래 형식을 반드시 지킬 것 (다른 형식 금지)**
                형식: "단어A : 설명 | 단어B : 설명"
                  · 파이프( | )로 두 항목을 나누고, 콜론( : ) 앞에 단어, 뒤에 설명.
                  · 설명은 **명사형으로 짧게 끝낼 것.** 서술형/구어체 금지.
                  · 좋은 예: "dormido : 완전히 잠든 상태 | adormecido : 잠들기 직전의 졸림, 손발 저림"
                  · 좋은 예: "ser : 본질·영구적 속성 | estar : 일시적 상태"
                  · 좋은 예: "feliz : 마음속 지속적 행복 | alegre : 겉으로 드러나는 밝음"
                  · 나쁜 예(금지): "dormido는 완전히 잠든 상태이고, adormecido는 ~를 의미함" ← 서술형 금지
                  · 나쁜 예(금지): "~에 가깝고," ← "가까움" 처럼 명사형으로
                차이가 거의 없는 완전 동의어면 사용역 차이라도 같은 형식으로: "단어A : 구어체 | 단어B : 문어체".
              · 정말 유의어도 반의어도 없는 단어(고유명사 등)만 빈 배열 [] 허용.`;

            const system = "You are a precise Spanish dictionary engine. Output must strictly follow the given JSON schema, in Korean where applicable. No greetings, no markdown fences, no conversational filler — just the structured facts.";
            
            const schema = {
                type: "OBJECT",
                properties: {
                    meaning: { type: "STRING", description: "핵심 한글 뜻 (명사는 복수로 입력해도 기본 뜻으로 — libros 도 '책'이지 '책들' 이 아님). 동사면 역구조로 쓰는 뜻 앞에 (역) — 예: 만지다, (역)~가 당첨되다. 재귀형(-se)으로만 쓰는 뜻은 넣지 않는다 (-se 동사는 따로 등록). 중남미에서만 쓰는 뜻 앞에 (남), 스페인에서만 쓰는 뜻 앞에 (스) — 양쪽 다 쓰면 표시 없음. 구어 뜻 앞에 (구), 속어 뜻 앞에 (속)" },
                    correctedSpelling: { type: "STRING", description: "입력된 스페인어 단어에 명백한 철자 오류가 있으면 올바른 철자를 여기에 (관사 없이 단어만). 오타가 없으면 빈 문자열. 예: 입력이 'hblar'면 'hablar', 입력이 'comer'면 빈 문자열" },
                    pos: { type: "STRING", enum: ["noun", "verb", "adjective", "adverb", "preposition", "conjunction", "pronoun", "phrase"] },
                    gender: { type: "STRING", enum: ["none", "masculine", "feminine"] },
                    isCommonGender: { type: "BOOLEAN", description: "사람을 가리키는 명사인데 형태가 남녀 공통이라 관사만 바뀌는 경우 true (el/la estudiante, el/la artista, el/la cantante). 이 경우 gender는 'none'으로. 성별이 고정된 명사(libro=남, casa=여)는 false" },
                    isPlural: { type: "BOOLEAN", description: "명사가 복수형이면 true, 단수형이면 false. 명사가 아니면 false. 예: casas/libros는 true, casa/libro는 false" },
                    //   [냐냐 요청] 보통 복수로 쓰는 명사(gafas)·평범한 명사의 복수 입력(casas)을 등록 때 짚어준다 (2026-10-06)
                    nounUsualForm: { type: "STRING", description: "명사일 때만. 이 명사를 실제로 보통 쓰는 꼴(관사 없이)이 입력과 단수·복수가 다르면 그 꼴. 예: 입력 'gafa'→'gafas', 'vacación'→'vacaciones', 'tijera'→'tijeras', 'pantalón'→'pantalones', 'casas'→'casa', 'libros'→'libro'. 입력이 이미 보통 쓰는 꼴이거나(casa, gafas, vacaciones) 단수·복수가 둘 다 흔하면 빈 문자열. 명사가 아니면 빈 문자열" },
                    pluralMeaning: { type: "STRING", description: "명사의 복수가 단수와 다른 뜻으로도 쓰일 때만 '복수 꼴(관사 포함) = 그 뜻'. 예: deber → 'los deberes = 숙제', esposa → 'las esposas = 수갑', celo → 'los celos = 질투'. 복수도 같은 뜻이면(casas, libros) 빈 문자열. 명사가 아니면 빈 문자열" },
                    usesElDespiteFeminine: { type: "BOOLEAN", description: "여성명사이지만 강세 있는 a-/ha-로 시작해서 단수에서 정관사 el을 쓰는 경우 true (예: agua, águila, alma, hambre, aula → el agua, el águila). 그 외에는 false. 남성명사이거나 복수형이면 false" },
                    adjAgreement: { type: "STRING", enum: ["full", "no-gender", "no-number", "invariable"], description: "형용사일 때만 사용. full=성·수 둘 다 변화(bueno/buena/buenos/buenas). no-gender=성별로는 안 변하고 수(단/복수)만 변화 — 보통 -e, -ista, -l, -z 로 끝남(tolerante→tolerantes, feliz→felices, fácil→fáciles, optimista→optimistas). no-number=수로는 안 변하고 성만 변화(매우 드묾). invariable=완전 불변. ⚠️주의: 남성형/여성형이 똑같으면(성별로 안 변하면) no-gender임. tolerante는 남녀 동일하고 tolerantes로 복수화되므로 반드시 no-gender. 형용사가 아니면 'full'" },
                    adjMasculineBase: { type: "STRING", description: "형용사이고 입력이 여성형(또는 복수형)이면, 사전 표제형인 '남성 단수형'을 여기에 (관사 없이). 예: 입력이 'buena'/'buenas'/'buenos'면 'bueno', 'roja'면 'rojo'. 이미 남성 단수형이거나(bueno) 성별로 안 변하는 형용사(feliz, azul, tolerante)이거나 형용사가 아니면 빈 문자열." },
                    //   [냐냐 지적] 문법 노트에서 mudarnos 를 눌러 등록하니 원형으로 안 바뀌었다 (2026-11-23).
                    //   형용사·명사는 표제형을 묻는데 동사만 없었다. 필수로 둔다 — 안 그러면 AI 가 칸을 빼먹는다 (correctedSpelling 과 같은 까닭).
                    verbInfinitive: { type: "STRING", description: "동사일 때만. 입력이 활용형이거나 대명사가 붙은 꼴이면 사전 표제형 원형 (hablo→hablar, comí→comer, dámelo→dar). 재귀로 쓰인 꼴이면 -se 원형 (mudarnos→mudarse, me levanto→levantarse). 이미 원형(hablar, levantarse)이거나 동사가 아니면 빈 문자열" },
                    verbClass: { type: "STRING", enum: ["regular", "irregular"] },
                    irregularType: { type: "STRING", enum: ["1인칭", "e ➡️ ie", "o ➡️ ue", "e ➡️ i", "u ➡️ ue", "악센트 변형", "완전 불규칙", "1인칭 및 e ➡️ ie", "1인칭 및 e ➡️ i", "1인칭 및 o ➡️ ue", "기타 변형"] },
                    conjugations: {
                        type: "OBJECT",
                        description: "현재시제 6인칭 변형. 반드시 표준 스페인(카스티야) 스페인어 기준으로 작성할 것 — 'vos' 키는 아르헨티나식 단수 'vos'가 아니라 스페인의 2인칭 복수 'vosotros'를 의미함 (예: tener→vos:'tenéis', llevar→vos:'lleváis'). 절대 -ás/-és 같은 아르헨티나식 voseo 어미를 쓰지 말 것.",
                        properties: {
                            yo: { type: "STRING", description: "yo (1인칭 단수)" },
                            tu: { type: "STRING", description: "tú (2인칭 단수)" },
                            el: { type: "STRING", description: "él/ella (3인칭 단수)" },
                            nos: { type: "STRING", description: "nosotros (1인칭 복수)" },
                            vos: { type: "STRING", description: "vosotros — 스페인식 2인칭 복수 '너희'. 아르헨티나 voseo 아님. -áis/-éis/-ís 어미 사용" },
                            ellos: { type: "STRING", description: "ellos/ellas (3인칭 복수)" }
                        },
                        //   [냐냐 지적] 순서를 안 주면 Gemini 가 칸 이름순(el·ellos·nos·tu·vos·yo)으로 쓴다 — 3.5 가 그 순서에서 헷갈려
                        //   yo 칸에 여섯 꼴과 칸 이름을 몰아 쓰곤 했다 ('tengo tienes … el ellos nos tu vos'). 활용표 순서대로 못박는다 (2026-10-12).
                        propertyOrdering: ["yo", "tu", "el", "nos", "vos", "ellos"]
                    },
                    // [냐냐 요청] AI 추천 한 번에 현재분사까지 같이 받는다 (현재진행은 여기서 자동 생성됨)
                    gerundio: {
                        type: "OBJECT",
                        description: "동사일 때만 채울 것. 현재분사(gerundio). -ar→-ando, -er/-ir→-iendo. 재귀동사(-se로 끝나는 동사)는 재귀대명사를 뒤에 붙이고 악센트까지 표기 (secarse→secándose, dormirse→durmiéndose). 절대 estar를 붙이지 말 것. 동사가 아니면 빈 문자열.",
                        properties: {
                            form: { type: "STRING", description: "현재분사 형태 (악센트 정확히)" },
                            irregular: { type: "STRING", enum: ["none", "e ➡️ i", "o ➡️ u", "-yendo", "기타 변형"], description: "현재분사의 불규칙 갈래. none=규칙(-ando/-iendo). 'e ➡️ i'=pedir→pidiendo·decir→diciendo. 'o ➡️ u'=dormir→durmiendo·poder→pudiendo. '-yendo'=어간이 모음으로 끝남(leer→leyendo·oír→oyendo·ir→yendo)" }
                        }
                    },
                    // [냐냐 지적] 과거분사는 AI 추천에 빠져 있어서 손으로 채워야 했다 (2026-09-03).
                    //   ⚠️ 과거분사는 재귀대명사를 붙이지 않는다 (levantarse → levantado).
                    //      현재분사(levantándose)와 반대라서 여기 못박아 둔다.
                    participio: {
                        type: "OBJECT",
                        description: "동사일 때만 채울 것. 과거분사(participio). -ar→-ado, -er/-ir→-ido. 재귀동사(-se)는 재귀대명사를 절대 붙이지 말 것 (levantarse→levantado). haber 도 붙이지 말 것. 센모음(a·e·o) 뒤에서는 -ído 로 악센트를 찍는다 (leer→leído, traer→traído, oír→oído). 약모음 뒤는 그냥 -ido (construir→construido). 동사가 아니면 빈 문자열.",
                        properties: {
                            form: { type: "STRING", description: "과거분사 형태 (남성 단수, 악센트 정확히)" },
                            irregular: { type: "STRING", enum: ["none", "불규칙", "두 꼴 다 씀"], description: "none=규칙(-ado/-ido, -ído 포함). '불규칙'=abierto·escrito·puesto·dicho·hecho 처럼 어미가 다른 것. '두 꼴 다 씀'=imprimir→imprimido/impreso, freír→freído/frito 처럼 두 꼴이 다 살아 있는 것" }
                        }
                    },
                    // [냐냐 요청] 직설법 부정과거도 같이 받는다 (2026-10-12) — 부정과거를 배우기 시작하셨다 (10/7).
                    //   갈래는 부정과거 전용 목록(IRREGULAR_TYPES_BY_TENSE.indefinido)을 쓴다 — 현재시제 갈래와 아예 다르다.
                    indefinido: {
                        type: "OBJECT",
                        description: "동사일 때만 채울 것. 직설법 부정과거(pretérito indefinido) 6인칭. 표준 스페인 스페인어 — 'vos' 키는 vosotros (-asteis/-isteis). 재귀동사는 재귀대명사를 앞에 (levantarse→me levanté, te levantaste…). 동사가 아니면 빈 값.",
                        properties: {
                            yo: { type: "STRING" }, tu: { type: "STRING" }, el: { type: "STRING" },
                            nos: { type: "STRING" }, vos: { type: "STRING", description: "vosotros (-asteis/-isteis)" }, ellos: { type: "STRING" },
                            irregular: { type: "STRING", enum: IRREGULAR_TYPES_BY_TENSE.indefinido, description: INDEFINIDO_TYPE_GUIDE }
                        },
                        propertyOrdering: ["yo", "tu", "el", "nos", "vos", "ellos", "irregular"]   // 현재시제와 같은 까닭
                    },
                    example: { type: "STRING", description: "자연스러운 스페인어 예문 1개" },
                    idioms: {
                        type: "ARRAY",
                        description: "이 단어의 관용구/숙어 + 핵심 문형·구문 패턴. (1)흔한 관용구, (2)전치사 콜로케이션(예: idiom 'enfadado con [사람]', mean '~에게 화가 난'), (3)gustar류 문형(예: idiom '[간접목적대명사] encanta [주어]', mean '[주어]가 너무 좋다'). 대괄호로 자리 표시. 유용한 것만 0~3개, 없으면 []. 억지로 만들지 말 것",
                        items: {
                            type: "OBJECT",
                            properties: {
                                idiom: { type: "STRING", description: "관용구/숙어 또는 구문 패턴 (스페인어). 자리는 [주어]/[사람]/[사물] 같이 대괄호로. 예: ¿Qué tiempo hace?, enfadado con [사람]" },
                                idiomMeaning: { type: "STRING", description: "관용구/패턴의 한국어 뜻 (예문은 넣지 말 것 — 아래 example 칸에)" },
                                example: { type: "STRING", description: "이 관용구를 실제로 쓴 자연스러운 스페인어 예문 한 문장. 대괄호 자리는 알맞은 말로 채워서" },
                                exampleMeaning: { type: "STRING", description: "그 예문의 한국어 번역" }
                            },
                            required: ["idiom", "idiomMeaning", "example", "exampleMeaning"]
                        }
                    },
                    exampleMeaning: { type: "STRING", description: "예문의 정확한 한국어 번역" },
                    synonyms: {
                        type: "ARRAY",
                        description: "이 단어의 유의어(type=synonym)와 반의어(type=antonym). 1~4개. 반의어가 존재할 수 있는 단어(형용사·부사·상태/방향/크기/시간 표현, 대칭 동사 등)라면 반의어를 반드시 최소 1개 포함할 것. 유의어도 있으면 함께. difference(차이)는 유의어일 때만 채우고(두 단어 이름을 모두 언급), 반의어는 빈 문자열로 둘 것. 정말 유의어도 반의어도 없는 단어만 빈 배열 허용",
                        items: {
                            type: "OBJECT",
                            properties: {
                                word: { type: "STRING", description: "유의어/반의어 (스페인어, 관사 없이 단어만. 명사도 관사 빼고). 등록하려는 원래 단어 자신은 절대 넣지 말 것 — difference 의 단어B 와 같은 낱말이어야 함" },
                                pos: { type: "STRING", enum: ["noun", "verb", "adjective", "adverb", "preposition", "conjunction", "pronoun", "phrase"], description: "그 단어의 품사" },
                                gender: { type: "STRING", enum: ["none", "masculine", "feminine"], description: "명사일 때만. 아니면 none" },
                                isPlural: { type: "BOOLEAN", description: "명사가 복수형이면 true" },
                                meaning: { type: "STRING", description: "그 단어의 핵심 한글 뜻" },
                                difference: { type: "STRING", description: "유의어(synonym)일 때만. 반드시 `단어A : 설명 | 단어B : 설명` 형식 (파이프로 구분, 콜론 뒤에 명사형 짧은 설명). 예: 'dormido : 완전히 잠든 상태 | adormecido : 잠들기 직전의 졸림'. 서술형 문장 금지. 반의어(antonym)는 반드시 빈 문자열" },
                                type: { type: "STRING", enum: ["synonym", "antonym"], description: "synonym=유의어, antonym=반의어" }
                            },
                            required: ["word", "pos", "gender", "meaning", "type"]
                        }
                    },
                    // [냐냐 요청] 동사 변화형은 시제 표에 이미 다 있으니 메모에 두 번 쓰지 않는다.
                    //   예전엔 허용 목록에 '불규칙'이 들어 있어서 "1인칭 단수 z가 c로 변화" 같은
                    //   표에 있는 내용이 메모에 그대로 또 들어왔다. 문장 구조(역구조동사 등)는 표에
                    //   없는 정보라 그대로 남긴다.
                    notes: { type: "STRING", description: "정말 도움되는 특이사항(혼동 단어 차이, ser/estar 구분, 역구조동사 같은 문장 구조, 뉘앙스, 예외 용법)만 · 불릿 2줄 이내로. 없으면 빈 문자열. 금지: 동사 활용·불규칙 변화 패턴 전부(활용은 시제 표에 이미 있음 — '1인칭 단수 z→c', '어간 o가 ue로 변함', '-ucir 동사의 전형적 불규칙', '어간변화 동사' 같은 서술 절대 금지), 뻔한 품사/뜻 분류('사람의 성품 묘사' 등), 형용사 성·수 변화 여부, 성별/관사, 전치사 콜로케이션(이건 idioms로). 명사형으로 끝낼 것" }
                },
                //   [냐냐 지적] máma 를 몇 번을 눌러도 mamá 로 안 고쳐줬다 (2026-09-28).
                //   재보니 AI 가 다섯 번에 두 번은 correctedSpelling 칸을 아예 빼고 답했다 —
                //   필수가 아니라서 빠지면 '오타 없음' 으로 지나갔다. 필수로 두면 오타가 없을 땐 빈 문자열이 온다.
                //   nounUsualForm · pluralMeaning 도 같은 까닭으로 필수 (2026-10-06) — 빼두니 esposa 의 '수갑' 을 세 번 다 빠뜨렸다.
                //   [냐냐 지적] astronauta 에 el/la 가 안 붙었다 (2026-11-24) — 재보니 네 번에 한 번 isCommonGender 칸을 빼고 답했다. 그래서 필수.
                required: ["meaning", "correctedSpelling", "verbInfinitive", "pos", "gender", "isCommonGender", "verbClass", "example", "exampleMeaning", "notes", "nounUsualForm", "pluralMeaning"]
            };

            try {
                // 실시간 API 호출 시도 (thinkingLevel: minimal → 단순 사전 조회라 깊은 추론 불필요, 가장 빠름)
                //   [냐냐 결정] 3.5 로 통째 + 동사면 현재·부정과거만 동시에 따로 (2026-10-12) — 3.1 이 그날 3~20초로 들쭉날쭉했다.
                //   3.5 통째는 활용을 틀린다(8개 중 3개). 같은 3.5 도 시제 하나만 따로 물으면 12/12 — 표는 따로 받은 쪽을 쓴다.
                //   3.5 가 실패하면 예전처럼 3.1 로.
                const conjAsks = startFocusedConjAsks(rawWord, pickedPos);
                //   [냐냐 지적] "거의 1분 걸렸어" (2026-10-22) — 3.5 가 늘어지면 15초를 다 기다린 뒤에야 3.1 로 갔다.
                //   이제 3.5 와 3.1 에 **동시에** 묻고 먼저 온 멀쩡한 답을 쓴다 (첨삭·쓰기 복습 채점과 같은 방식). 끊지는 않는다.
                const responseText = await wordSuggestRace(prompt, system, schema);
                // 대화형 응답이나 블록 헤더가 섞여 있어도 완벽하게 추출하여 분석
                const result = extractAndParseJson(responseText);
                if (result && result.pos === 'verb') await mergeFocusedConj(result, rawWord, conjAsks);
                if (wordFormGone(seq)) return;   // 창이 바뀌었다 — 다른 단어 창에 넣지 않는다
                //   [냐냐 요청] (역)·(재) 는 뜻 **앞** 에 (2026-09-29, 처음엔 뒤였다가 앞으로 통일).
                //   AI 가 자리를 헷갈려 뒤에 붙여 오기도 해서 뜻마다 앞으로 옮기고 띄어쓰기도 붙인다.
                if (result && typeof result.meaning === 'string') result.meaning = normalizeMeaningMarks(result.meaning);
                //   [냐냐 결정] (재) 표시는 없앴다 (2026-11-11) — -se 동사는 따로 등록하고(71개), (재) 는 -se 동사에 잘못 붙은 4개뿐이었다
                //   (quejarse → '(재)투덜대다'). 지시문에서 빼고, 그래도 붙여 오면 여기서 뗀다.
                if (result && typeof result.meaning === 'string') result.meaning = result.meaning.replace(/\(재\)/g, '');
                //   [냐냐 요청] 복수가 다른 뜻이면 메모에 한 줄 (2026-10-06). notes 에 쓰라고만 하면 AI 가 자주 빠뜨려서 칸을 따로 받는다.
                //   AI 가 같은 말을 notes 에 제 말로 또 적어 와서(· 아내 외에 수갑이라는 뜻이 있음 · 항상 복수형으로 사용됨)
                //   복수 이야기를 맡는 칸이 있을 땐 notes 의 복수 이야기 줄을 걷어낸다.
                const pluralMeaning = String((result && result.pos === 'noun' && result.pluralMeaning) || '').trim();
                const usualSaid = !!(result && result.pos === 'noun' && String(result.nounUsualForm || '').trim());
                if (pluralMeaning || usualSaid) {
                    const pmWord = (pluralMeaning.split('=')[1] || '').trim();
                    result.notes = String(result.notes || '').split('\n')
                        .filter(line => !/복수|단수/.test(line) && !(pmWord && line.includes(pmWord))).join('\n').replace(/\s+$/, '');
                }
                if (pluralMeaning) {
                    result.notes = (result.notes ? result.notes + '\n' : '') + '· 복수 ' + pluralMeaning;
                }

                // [냐냐 PATCH] 오타 감지: AI가 교정한 철자가 입력과 다르면 확인 팝업
                const corrected = (result.correctedSpelling || '').trim();
                const bareInput = rawWord.replace(/^(el|la|los|las|un|una|unos|unas)\s+/i, '').trim().toLowerCase();
                let isRealCorrection = corrected && corrected.toLowerCase() !== bareInput && corrected.toLowerCase() !== rawWord.toLowerCase();

                //   [냐냐 지적] 동사 활용형(mudarnos) → 원형(mudarse) 건의 (2026-11-23). 형용사 남성형 건의와 같은 모양.
                //   AI 가 원형을 '오타 교정' 칸에 같이 넣어 오기도 하니, 그 둘이 같으면 오타가 아니라 이쪽으로 돌린다.
                //   바꾸면 원형으로 **다시 묻는다** — 활용형으로 물은 답은 표가 그 꼴 기준이라 (재귀 대명사 me·te 가 빠지기도 한다)
                //   믿을 수가 없고, 원형이면 시제별로 따로 묻는 활용표(startFocusedConjAsks)도 돈다.
                const verbInf = String((result.pos === 'verb' && result.verbInfinitive) || '').trim().toLowerCase();
                //   [냐냐 지적] ocuparse 를 넣었는데 '원형이 아닌 것 같다' 고 떴다 (2026-11-24) — AI 가 se 를 뗀 ocupar 를 원형이라 했다.
                //   입력이 이미 원형 꼴(-ar/-er/-ir, -se 포함)이면 묻지 않는다. mudarnos·dámelo 같은 꼴만 여기 걸린다.
                const isConjugatedVerb = !!verbInf && /^[a-záéíóúüñ]+(ar|er|ir|ír)(se)?$/.test(verbInf)
                    && !/^[a-záéíóúüñ]+(ar|er|ir|ír)(se)?$/i.test(bareInput)
                    && stripAccents(verbInf) !== stripAccents(bareInput);
                if (isConjugatedVerb && isRealCorrection && stripAccents(corrected.toLowerCase()) === stripAccents(verbInf)) isRealCorrection = false;

                // [냐냐 PATCH] 형용사 여성형/복수형 → 남성 단수 기본형 건의 (오타와 별개)
                const mascBase = (result.adjMasculineBase || '').trim();
                const isFeminineAdj = !isRealCorrection && result.pos === 'adjective' && mascBase
                    && mascBase.toLowerCase() !== bareInput && mascBase.toLowerCase() !== rawWord.toLowerCase();

                // [냐냐 요청] 명사는 보통 쓰는 수(단수·복수)로 등록할지 묻는다 (2026-10-06) — 형용사 남성형 건의와 같은 모양.
                //   AI 가 엉뚱한 낱말을 들고 오면 안 되니 앞 세 글자가 같고 네 글자 안쪽으로만 다를 때만 받는다
                //   (vacación→vacaciones · lápiz→lápices 가 3).
                let usualForm = String(result.nounUsualForm || '').replace(/^(el|la|los|las)\s+/i, '').trim();
                const inputKey = stripAccents(bareInput);
                //   AI 가 복수형을 '오타 교정' 칸에 넣어 오기도 한다 (gafa → gafas). 수만 바뀐 거면 오타가 아니라 이쪽으로 돌린다 —
                //   오타 창으로 가면 관사가 단수로 붙어 'la gafas' 가 됐다.
                const numberPair = (a, b) => a === b + 's' || a === b + 'es' || b === a + 's' || b === a + 'es'
                    || (b.endsWith('z') && a === b.slice(0, -1) + 'ces') || (a.endsWith('z') && b === a.slice(0, -1) + 'ces');
                const correctedKey = stripAccents(corrected.toLowerCase());
                if (isRealCorrection && result.pos === 'noun' && (correctedKey === stripAccents(usualForm.toLowerCase()) || numberPair(correctedKey, inputKey))) {
                    if (!usualForm) usualForm = corrected;
                    isRealCorrection = false;
                }
                const usualKey = stripAccents(usualForm.toLowerCase());
                //   [냐냐 지적] impuestos 를 '보통 단수' 라며 바꾸자 했는데, 같은 답의 예문·관용구는 다 impuestos 였다 (2026-10-12).
                //   AI 가 바꾸자는 꼴이 제 예문·관용구에 한 번도 없고 입력한 꼴만 있으면 묻지 않는다 — 그 꼴로 쓰는 말이다.
                const aiTexts = stripAccents([result.example, ...((result.idioms || []).map(it => it && it.idiom)), ...((result.idioms || []).map(it => it && it.example))]
                    .filter(Boolean).join(' ').toLowerCase());
                const hasWord = (k) => !!k && new RegExp(`(^|[^a-zñ])${k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-zñ]|$)`).test(aiTexts);
                const aiUsesTyped = hasWord(inputKey) && !hasWord(usualKey);
                const isUsualNumber = !isRealCorrection && !isFeminineAdj && result.pos === 'noun' && usualForm
                    && usualKey !== inputKey && usualKey.slice(0, 3) === inputKey.slice(0, 3)
                    && typeof levenshtein === 'function' && levenshtein(usualKey, inputKey) <= 4
                    && !aiUsesTyped;

                if (isRealCorrection) {
                    showConfirm(
                        `혹시 "${corrected}"를 쓰려던 거였나요?`,
                        `입력하신 "${rawWord}"에 오타가 있는 것 같아요. "${corrected}"(으)로 고쳐서 등록할까요? (취소를 누르면 입력한 그대로 둡니다)`,
                        () => {
                            // 수정: 교정된 철자로 단어칸 교체 후 적용
                            document.getElementById('input-word').value = corrected;
                            applyAutofillResult(result, force);
                            saveAiWordCache(corrected, result);
                            AudioFX.playSuccess();
                            showToast(`"${corrected}"(으)로 고쳐서 적용했어요 ✨`, "success");
                        },
                        {
                            okLabel: '수정',
                            cancelLabel: '취소',
                            okStyle: 'primary',
                            onCancel: () => {
                                // 취소: 입력한 철자 그대로 정보만 적용
                                applyAutofillResult(result, force);
                                saveAiWordCache(rawWord, result);
                                showToast("입력한 철자 그대로 정보를 적용했어요", "info");
                            }
                        }
                    );
                } else if (isConjugatedVerb) {
                    showConfirm(
                        `동사 원형 "${verbInf}"(으)로 바꿀까요?`,
                        `동사는 원형으로 등록해요. 입력하신 "${rawWord}"는 "${verbInf}"의 활용형 같아서, 원형으로 바꿔 다시 분석할지 여쭤봐요. (그대로를 누르면 입력한 형태로 둡니다)`,
                        () => {
                            if (wordFormGone(seq)) return;
                            document.getElementById('input-word').value = verbInf;
                            if (typeof handleWordInput === 'function') handleWordInput(verbInf);
                            triggerAiAutofill(force);
                        },
                        {
                            okLabel: '원형으로',
                            cancelLabel: '그대로',
                            okStyle: 'primary',
                            onCancel: () => {
                                applyAutofillResult(result, force);
                                saveAiWordCache(rawWord, result);
                                showToast("입력하신 형태 그대로 적용했어요", "info");
                            }
                        }
                    );
                } else if (isFeminineAdj) {
                    showConfirm(
                        `혹시 여성형인가요? 남성형 "${mascBase}"로 바꿀까요?`,
                        `형용사는 보통 사전형인 남성 단수형으로 등록해요. 입력하신 "${rawWord}"는 여성형/복수형 같아서, 남성형 "${mascBase}"(으)로 바꿔서 등록할지 여쭤봐요. (그대로를 누르면 입력한 형태로 둡니다)`,
                        () => {
                            document.getElementById('input-word').value = mascBase;
                            applyAutofillResult(result, force);
                            saveAiWordCache(mascBase, result);
                            AudioFX.playSuccess();
                            showToast(`남성형 "${mascBase}"(으)로 바꿔서 적용했어요 ✨`, "success");
                        },
                        {
                            okLabel: '남성형으로',
                            cancelLabel: '그대로',
                            okStyle: 'primary',
                            onCancel: () => {
                                applyAutofillResult(result, force);
                                saveAiWordCache(rawWord, result);
                                AudioFX.playSuccess();
                                showToast("입력하신 형태 그대로 적용했어요 ✨", "info");
                            }
                        }
                    );
                } else if (isUsualNumber) {
                    //   보통 복수로 쓴다는 말은 이 창이 했으니 notes 에서 뺀다 (AI 가 이 경우 nounUsualForm 대신 오타 칸으로 보내기도 해서 위에서 못 걸렀다)
                    result.notes = String(result.notes || '').split('\n')
                        .filter(line => line.startsWith('· 복수 ') || !/복수|단수/.test(line)).join('\n').replace(/\s+$/, '');
                    //   방향은 꼴 길이로 정한다 — AI 가 'gafa' 를 isPlural=true 로 보내기도 해서 그걸 믿으면 거꾸로 묻는다.
                    //   복수형이 늘 더 길다 (gafa→gafas · lápiz→lápices · vacación→vacaciones).
                    const toPlural = usualKey.length > inputKey.length;
                    const art = result.isCommonGender ? (toPlural ? 'los/las' : 'el/la')
                        : result.gender === 'masculine' ? (toPlural ? 'los' : 'el')
                        : result.gender === 'feminine' ? (toPlural ? 'las' : ((result.usesElDespiteFeminine || isStressedInitialA(usualForm)) ? 'el' : 'la')) : '';
                    const shown = (art ? art + ' ' : '') + usualForm;
                    const numWord = toPlural ? '복수형' : '단수형';
                    showConfirm(
                        `보통 ${numWord} "${shown}"(으)로 써요`,
                        toPlural
                            ? `"${rawWord}"는 보통 복수형 "${shown}"(으)로 쓰는 명사예요. 복수형으로 등록할까요? (그대로를 누르면 입력한 형태로 둡니다)`
                            : `명사는 보통 단수형으로 등록해요. "${rawWord}"는 복수형 같아서, 단수형 "${shown}"(으)로 바꿔서 등록할지 여쭤봐요. (그대로를 누르면 입력한 형태로 둡니다)`,
                        () => {
                            document.getElementById('input-word').value = usualForm;   // 관사는 applyAutofillResult 가 붙인다
                            result.isPlural = toPlural;
                            if (toPlural) result.usesElDespiteFeminine = false;          // el agua → las aguas
                            applyAutofillResult(result, force);
                            saveAiWordCache(usualForm, result);
                            AudioFX.playSuccess();
                            showToast(`${numWord} "${shown}"(으)로 바꿔서 적용했어요 ✨`, "success");
                        },
                        {
                            okLabel: `${numWord}으로`,
                            cancelLabel: '그대로',
                            okStyle: 'primary',
                            onCancel: () => {
                                result.isPlural = !toPlural;   // 입력한 꼴의 수 — 관사가 그 꼴에 맞게 붙는다
                                applyAutofillResult(result, force);
                                saveAiWordCache(rawWord, result);
                                AudioFX.playSuccess();
                                showToast("입력하신 형태 그대로 적용했어요 ✨", "info");
                            }
                        }
                    );
                } else {
                    applyAutofillResult(result, force); // 기본 true(덮어쓰기), 유의어 자동채우기에선 false
                    saveAiWordCache(rawWord, result); // [PATCH-속도개선] 다음 조회를 위해 캐시 저장
                    AudioFX.playSuccess();
                    showToast("Gemini AI 분석 완료! 추천 정보를 적용했어요 ✨", "success");
                }
            } catch (e) {
                console.warn("AI API 통신 실패: 오프라인 추측으로 자동 전환", e);
                if (!wordFormGone(seq)) {
                    showToast(`${describeGeminiError(e)} 오프라인 추측으로 대체합니다.`, "error");
                    runOfflineAutofill(rawWord);
                }
            } finally {
                btn.disabled = false;
                btn.innerHTML = originalHtml;
                //   창이 바뀌었으면 새 창의 가림막·엔터 저장은 그 창 것이다
                if (!wordFormGone(seq)) {
                    hideAiLoadingOverlay();
                    aiAutofillCompleted = true; // [냐냐 PATCH] AI 추천 완료 → 이제 엔터로 저장 가능
                }
            }
        }

        // [PATCH-속도개선] 로딩 스켈레톤 + 경과시간 표시 (순수 UI 효과라 실제 응답 속도에는 영향 없음)
        let aiLoadingTimerHandle = null;
        function showAiLoadingOverlay() {
            const overlay = document.getElementById('ai-loading-overlay');
            const timerText = document.getElementById('ai-loading-timer-text');
            overlay.classList.remove('hidden');
            const startedAt = Date.now();
            clearInterval(aiLoadingTimerHandle);
            aiLoadingTimerHandle = setInterval(() => {
                const elapsed = ((Date.now() - startedAt) / 1000).toFixed(1);
                timerText.innerText = `보통 3~5초 정도 걸려요 (${elapsed}초)`;
            }, 100);
        }
        function hideAiLoadingOverlay() {
            clearInterval(aiLoadingTimerHandle);
            document.getElementById('ai-loading-overlay').classList.add('hidden');
        }

        // 결과값 UI 대입 처리부 (사용자가 입력 중인 값은 보존)
        // [냐냐 PATCH] 강세 있는 a-/ha- 로 시작하는 단어인지 판별 (el agua 규칙용)
        // á/há 로 시작하면 확실히 강세. a/ha 로 시작하면 스페인어 강세 규칙상 첫 음절에 강세가 오는
        // 흔한 경우(자음+모음으로 끝나거나 s로 끝나는 단어)를 근사적으로 판단. 확실치 않은 애매한 경우는
        // 흔히 el을 쓰는 단어들을 화이트리스트로 보정.
        const EL_FEMININE_WORDS = new Set([
            'agua','águila','alma','ala','área','arma','aula','hacha','hada','hambre','habla',
            'ancla','ánfora','asa','aya','haba','ave','acta','ascua','asta'
        ]);
        function isStressedInitialA(word) {
            if (!word) return false;
            const w = word.trim().toLowerCase();
            // á 또는 há 로 시작 → 무조건 강세
            if (/^h?á/.test(w)) return true;
            // 화이트리스트(흔히 el을 쓰는 강세 a- 여성명사)
            const bare = w.replace(/^h/, '');
            if (EL_FEMININE_WORDS.has(w) || EL_FEMININE_WORDS.has(word.trim().toLowerCase())) return true;
            return false;
        }

        // [냐냐 PATCH] 의문사는 AI가 부사/구문으로 줘도 무조건 '의문사(interrogative)' 품사로 강제
        function coerceInterrogativePos(word, pos) {
            // 앞뒤 물음표·느낌표·기호를 다 떼고 판단 (¿Dónde? → donde)
            const w = String(word || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
                .replace(/[¿?¡!.,;:"'()]/g, '').trim();
            const qWords = ['que','quien','quienes','donde','adonde','cuando','como','cuanto','cuanta','cuantos','cuantas','cual','cuales','porque'];
            const tokens = w.split(/\s+/).filter(Boolean);
            // 전치사 + 의문사 구문도 잡기 (de dónde, por qué, a dónde, con quién 등)
            //   → 짧은 구문(3단어 이하)에 의문사가 포함되면 의문사로 취급
            const hasQ = tokens.some(t => qWords.includes(t));
            if (qWords.includes(w) || (hasQ && tokens.length <= 3)) return 'interrogative';
            return pos;
        }

        function applyAutofillResult(result, forceOverwrite = false) {
            //   [냐냐 요청] 내가 고른 품사가 이긴다. 여기서 못박아야 아래의 성별·형용사·동사
            //   갈래도 그 품사를 따라간다 (AI 가 딴 품사를 보내면 칸이 엉뚱하게 열렸다).
            const pickedNow = pickedPosValue();
            if (result && pickedNow) result.pos = pickedNow;
            // 의문사 보정
            if (result && result.pos) {
                const rawW = document.getElementById('input-word') ? document.getElementById('input-word').value : '';
                result.pos = coerceInterrogativePos(rawW, result.pos);
            }
            const wordVal = document.getElementById('input-word').value.trim();
            
            const meaningInput = document.getElementById('input-meaning');
            // 사용자가 이미 뭔가를 적었다면, 강제 덮어쓰기 모드(추천 클릭)가 아닐 경우 지우지 않고 유지
            if (forceOverwrite || !meaningInput.value.trim()) {
                meaningInput.value = result.meaning || '';
            }

            const posInput = document.getElementById('input-pos');
            //   비어 있을 때만 AI 가 준 품사를 넣는다 (골라둔 것은 위에서 이미 이겼다)
            if (forceOverwrite || !posInput.value) {
                posInput.value = result.pos || 'noun';
            }
            togglePosFields();

            if (result.pos === 'noun') {
                //   그래도 칸이 빠진 채 성별 'none' 이면 남녀 공통으로 친다 — 성별 없는 명사는 그것뿐이다
                if (typeof result.isCommonGender !== 'boolean' && (!result.gender || result.gender === 'none')) result.isCommonGender = true;
                const genderInput = document.getElementById('input-gender');
                // 남녀 공통 명사(estudiante 등)는 성별 없음으로 저장
                const effectiveGender = result.isCommonGender ? 'none' : (result.gender || 'none');
                if (forceOverwrite || genderInput.value === 'none') {
                    genderInput.value = effectiveGender;
                }
                // [냐냐 PATCH] 명사에 정관사 자동으로 붙이기 (복수형이면 los/las, 남녀공통이면 el/la, 이미 관사가 있으면 그대로 둠)
                const wordInput = document.getElementById('input-word');
                const curWord = wordInput.value.trim();
                const alreadyHasArticle = /^(el|la|los|las|un|una|unos|unas|el\/la|los\/las)\s+/i.test(curWord);
                if (curWord && !alreadyHasArticle) {
                    let article = '';
                    if (result.isCommonGender) {
                        // 남녀 공통 명사: el/la 로 표시 (복수면 los/las)
                        article = result.isPlural ? 'los/las' : 'el/la';
                    } else if (result.gender === 'masculine') {
                        article = result.isPlural ? 'los' : 'el';
                    } else if (result.gender === 'feminine') {
                        // 강세 있는 a-/ha- 로 시작하는 여성 단수 명사는 발음 때문에 el을 씀 (el agua, el águila, el alma).
                        // 단, 복수는 다시 las로 돌아감 (las aguas). 형용사는 계속 여성으로 받으므로 gender는 feminine 유지.
                        // AI 판단(usesElDespiteFeminine)을 우선 쓰되, 없으면 로컬 규칙으로 보정.
                        const takesEl = (result.usesElDespiteFeminine === true) || isStressedInitialA(curWord);
                        if (result.isPlural) article = 'las';
                        else article = takesEl ? 'el' : 'la';
                    }
                    if (article) wordInput.value = `${article} ${curWord}`;
                }
            } else if (result.pos === 'adjective') {
                const adjAgreementInput = document.getElementById('input-adj-agreement');
                if (forceOverwrite || adjAgreementInput.value === 'full') {
                    adjAgreementInput.value = result.adjAgreement || 'full';
                }
            } else if (result.pos === 'verb') {
                // [냐냐 PATCH] AI 자동완성은 현재시제 블록을 채움 (없으면 만들고, 빈칸만 채움)
                //   갈래는 AI 말보다 형태로 잰 쪽을 믿는다 (classifyPresentIrregular — 못 재면 AI 그대로)
                const measured = classifyPresentIrregular(((document.getElementById('input-word') || {}).value || '').trim(), result.conjugations);
                if (measured) { result.verbClass = measured.verbClass; result.irregularType = measured.irregularType; }
                const box = document.getElementById('conj-tense-blocks');
                let presenteBlock = box ? [...box.querySelectorAll('.conj-tense-block')].find(b => b.querySelector('.conj-block-tense').value === 'presente') : null;
                if (!presenteBlock && box) {
                    addTenseBlock('presente', {}, result.verbClass || 'regular', result.irregularType || 'none');
                    presenteBlock = [...box.querySelectorAll('.conj-tense-block')].find(b => b.querySelector('.conj-block-tense').value === 'presente');
                }
                if (presenteBlock) {
                    // 규칙/불규칙 + 유형: 비어(규칙)있을 때만 또는 강제일 때만 반영
                    const clsSel = presenteBlock.querySelector('.conj-block-class');
                    const irrSel = presenteBlock.querySelector('.conj-block-irr');
                    if (forceOverwrite || clsSel.value === 'regular') {
                        clsSel.value = result.verbClass || 'regular';
                        onBlockClassChange(clsSel);
                        if (result.verbClass === 'irregular' && (forceOverwrite || irrSel.value === 'none')) irrSel.value = result.irregularType || '1인칭';
                        paintTenseBlock(presenteBlock);
                    }
                    if (result.conjugations) {
                        CONJ_PERSON_KEYS.forEach(key => {
                            const cell = presenteBlock.querySelector(`[data-person="${key}"]`);
                            if (cell && (forceOverwrite || !cell.value.trim())) cell.value = result.conjugations[key] || '';
                        });
                    }
                }
                // [냐냐 요청] 현재분사도 같이 등록 — 블록이 없으면 만들어서 채운다 (현재진행은 여기서 자동 생성됨)
                const ger = result.gerundio || {};
                const gerForm = String(ger.form || '').trim();
                if (gerForm && box) {
                    const gerBlock = [...box.querySelectorAll('.conj-tense-block')].find(b => b.querySelector('.conj-block-tense').value === 'gerundio');
                    if (!gerBlock) {
                        const irr = GERUNDIO_IRREGULAR_ENUM.includes(ger.irregular) ? ger.irregular : 'none';
                        addTenseBlock('gerundio', { form: gerForm }, irr !== 'none' ? 'irregular' : 'regular', irr);
                    } else {
                        const cell = gerBlock.querySelector('[data-person="form"]');
                        if (cell && (forceOverwrite || !cell.value.trim())) cell.value = gerForm;
                        applySingleTenseIrregular(gerBlock, 'gerundio', ger.irregular);
                    }
                }
                // [냐냐 지적] 과거분사도 같이 등록 (현재분사와 같은 방식)
                const par = result.participio || {};
                const parForm = String(par.form || '').trim();
                if (parForm && box) {
                    const parBlock = [...box.querySelectorAll('.conj-tense-block')].find(b => b.querySelector('.conj-block-tense').value === 'participio');
                    if (!parBlock) {
                        const irr = irregularTypesFor('participio').includes(par.irregular) ? par.irregular : 'none';
                        addTenseBlock('participio', { form: parForm }, irr !== 'none' ? 'irregular' : 'regular', irr);
                    } else {
                        const cell = parBlock.querySelector('[data-person="form"]');
                        if (cell && (forceOverwrite || !cell.value.trim())) cell.value = parForm;
                        applySingleTenseIrregular(parBlock, 'participio', par.irregular);
                    }
                }
                // [냐냐 요청] 직설법 부정과거도 같이 등록 (2026-10-12) — 블록이 없으면 만들고, 있으면 빈칸만
                const ind = result.indefinido || {};
                if (box && CONJ_PERSON_KEYS.some(k => String(ind[k] || '').trim())) {
                    const indIrr = irregularTypesFor('indefinido').includes(ind.irregular) ? ind.irregular : 'none';
                    const indBlock = [...box.querySelectorAll('.conj-tense-block')].find(b => b.querySelector('.conj-block-tense').value === 'indefinido');
                    if (!indBlock) {
                        const data = {};
                        CONJ_PERSON_KEYS.forEach(k => { data[k] = String(ind[k] || '').trim(); });
                        addTenseBlock('indefinido', data, indIrr !== 'none' ? 'irregular' : 'regular', indIrr);
                    } else {
                        CONJ_PERSON_KEYS.forEach(k => {
                            const cell = indBlock.querySelector(`[data-person="${k}"]`);
                            if (cell && (forceOverwrite || !cell.value.trim())) cell.value = String(ind[k] || '').trim();
                        });
                        applySingleTenseIrregular(indBlock, 'indefinido', indIrr);   // 이름은 '1칸' 이지만 갈래만 고치는 거라 여섯 칸 블록에도 맞다
                    }
                }
                // [냐냐 요청] 직설법 불완료과거도 같이 (2026-10-22) — AI 가 아니라 코드로 만든다 (불규칙이 ser · ir · ver 뿐)
                const rawInf = document.getElementById('input-word') ? document.getElementById('input-word').value : '';
                const imp = imperfectoFormsOf(rawInf);
                if (box && imp) {
                    const impBlock = [...box.querySelectorAll('.conj-tense-block')].find(b => b.querySelector('.conj-block-tense').value === 'imperfecto');
                    if (!impBlock) addTenseBlock('imperfecto', imp.forms, imp.irregular ? 'irregular' : 'regular', imp.irregular ? '불규칙' : 'none');
                    else {
                        CONJ_PERSON_KEYS.forEach(k => {
                            const cell = impBlock.querySelector(`[data-person="${k}"]`);
                            if (cell && (forceOverwrite || !cell.value.trim())) cell.value = imp.forms[k] || '';
                        });
                        applySingleTenseIrregular(impBlock, 'imperfecto', imp.irregular ? '불규칙' : 'none');
                    }
                }
                // [냐냐 요청] 직설법 미래도 같이 (2026-12-15) — 불완료과거와 같은 방식, 코드로 만든다
                const fut = futuroFormsOf(rawInf);
                if (box && fut) {
                    const futBlock = [...box.querySelectorAll('.conj-tense-block')].find(b => b.querySelector('.conj-block-tense').value === 'futuro');
                    if (!futBlock) addTenseBlock('futuro', fut.forms, fut.irregular !== 'none' ? 'irregular' : 'regular', fut.irregular);
                    else {
                        CONJ_PERSON_KEYS.forEach(k => {
                            const cell = futBlock.querySelector(`[data-person="${k}"]`);
                            if (cell && (forceOverwrite || !cell.value.trim())) cell.value = fut.forms[k] || '';
                        });
                        applySingleTenseIrregular(futBlock, 'futuro', fut.irregular);
                    }
                }
            }

            const exampleInput = document.getElementById('input-example');
            // 기본 형태의 유치한 예문인 경우에만 좋은 예문으로 자동 교체
            if (forceOverwrite || !exampleInput.value.trim() || exampleInput.value.startsWith('Quiero ') || exampleInput.value.startsWith('Me gusta ')) {
                exampleInput.value = result.example || '';
            }

            const exampleMeaningInput = document.getElementById('input-example-meaning');
            if (forceOverwrite || !exampleMeaningInput.value.trim()) {
                exampleMeaningInput.value = result.exampleMeaning || '';
            }

            // [냐냐 PATCH-5배치] AI가 유의어/반의어를 찾아줬으면 자동으로 채우고 섹션을 펼침
            // [냐냐 요청] 전체 ✨ 추천이어도 기존 유의어를 지우지 않고 '없는 것만 추가'로 합친다.
            //   예전엔 forceOverwrite면 clearSynonymRows()로 다 지워서, 이미 연결해둔
            //   양방향 링크가 통째로 끊어지는 문제가 있었음.
            if (result.synonyms && result.synonyms.length > 0) {
                // 이미 입력돼 있는 단어들 수집 (중복 추가 방지)
                const existing = new Set();
                document.querySelectorAll('#syn-entries-box > div').forEach(row => {
                    const inp = row.querySelector('input[data-syn-field="word"]');
                    if (inp && inp.value) existing.add(normalizeSpanishAnswer(inp.value));
                });
                let added = 0;
                const mainWordNow = ((document.getElementById('input-word') || {}).value || '').trim();
                result.synonyms.forEach(item0 => {
                    const item = fixSelfSynonym(item0, mainWordNow);
                    if (!item) return;
                    const t = item.type === 'antonym' ? 'antonym' : 'synonym';
                    // [냐냐 PATCH] 명사면 관사를 바로 붙여서 보여줌 (la casa)
                    const shown = buildNounDisplayForm(item.word, item.gender, item.isPlural, item.pos);
                    if (existing.has(normalizeSpanishAnswer(shown))) return; // 이미 있으면 건너뜀
                    existing.add(normalizeSpanishAnswer(shown));
                    added++;
                    addSynonymRow({
                        word: shown,
                        pos: item.pos || 'noun',
                        gender: item.gender || 'none',
                        meaning: item.meaning || '',
                        difference: (t === 'antonym') ? '' : (item.difference || ''), // 반의어는 차이 없음
                        type: t
                    });
                });
                if (added > 0) {
                    const synBoxAi = document.getElementById('syn-fields-box');
                    const synIconAi = document.getElementById('syn-toggle-icon');
                    if (synBoxAi) synBoxAi.classList.remove('hidden');
                    if (synIconAi) synIconAi.className = "fa-solid fa-minus text-xs";
                }
            }

            // [냐냐 PATCH] AI가 관용구를 찾아줬으면(여러 개 가능) 자동으로 채우고 섹션을 펼침
            //   [냐냐 요청] 관용구도 '없는 것만 더하기' (2026-10-06). 예전엔 줄을 통째로 갈아 끼워서
            //   이미 있는 단어에 누르면 관용구 번호(점수·곡선 연결)가 끊겼다. 같은 관용구가 있으면 빈 뜻·예문만 채운다.
            if (result.idioms && result.idioms.length > 0) {
                document.querySelectorAll('#idiom-entries-box > div').forEach(r => {
                    const inp = r.querySelector('[data-idiom-field="idiom"]');
                    if (inp && !inp.value.trim()) r.remove();   // 펼칠 때 생긴 빈 줄은 치운다
                });
                const rowsNow = [...document.querySelectorAll('#idiom-entries-box > div')];
                const keyOf = (t) => normalizeSpanishAnswer(String(t || ''));
                result.idioms.forEach(item => {
                    if (!item || !item.idiom) return;
                    const same = rowsNow.find(r => keyOf((r.querySelector('[data-idiom-field="idiom"]') || {}).value) === keyOf(item.idiom));
                    if (!same) { addIdiomRow(item.idiom, item.idiomMeaning, '', '', item.example, item.exampleMeaning); return; }
                    //   [냐냐 지적] 관사만 다르면(lata de atún ↔ una lata de atún) 글자만 AI 것으로 — 줄(번호·점수)은 그대로 (2026-10-12)
                    const tInp = same.querySelector('[data-idiom-field="idiom"]');
                    const ART = /^(el|la|los|las|un|una|unos|unas)\s+/i;
                    if (tInp && !ART.test(tInp.value.trim()) && ART.test(String(item.idiom).trim())) tInp.value = String(item.idiom).trim();
                    [['meaning', item.idiomMeaning], ['example', item.example], ['exampleMeaning', item.exampleMeaning]].forEach(([f, v]) => {
                        const inp = same.querySelector(`[data-idiom-field="${f}"]`);
                        if (inp && !inp.value.trim() && v) inp.value = String(v).trim();
                    });
                    markIdiomExampleToggle(same);
                });
                const idiomBoxAi = document.getElementById('idiom-fields-box');
                const idiomIconAi = document.getElementById('idiom-toggle-icon');
                if (idiomBoxAi) idiomBoxAi.classList.remove('hidden');
                if (idiomIconAi) idiomIconAi.className = "fa-solid fa-minus text-xs";
            }

            const notesInput = document.getElementById('input-notes');
            if (forceOverwrite || !notesInput.value.trim() || notesInput.value.includes('확인 필요') || notesInput.value.includes('직접 입력 필요')) {
                notesInput.value = result.notes || '';
            }
            toggleNotesClearBtn();
        }

        // API 키가 없을 때 도는 규칙 기반 추측 (하드코딩 사전은 뺐다 — 어미 규칙만 쓴다)
        function runOfflineAutofill(rawWord) {
            const cleanWord = rawWord.toLowerCase().trim().replace(/^(el\s+|la\s+|los\s+|las\s+)/, "");
            let match;
            // 동사형 규칙성 판별 (-ar, -er, -ir, 그리고 강세가 있는 -ír도 포함: oír, reír 등)
            if (cleanWord.endsWith("ar") || cleanWord.endsWith("er") || cleanWord.endsWith("ir") || cleanWord.endsWith("ír")) {
                const ending = cleanWord.slice(-2);
                const stem = cleanWord.slice(0, -2);
                let conj = {};
                
                if (ending === "ar") {
                    conj = { yo: stem+"o", tu: stem+"as", el: stem+"a", nos: stem+"amos", vos: stem+"áis", ellos: stem+"an" };
                } else if (ending === "er") {
                    conj = { yo: stem+"o", tu: stem+"es", el: stem+"e", nos: stem+"emos", vos: stem+"éis", ellos: stem+"en" };
                } else { // -ir 또는 -ír
                    conj = { yo: stem+"o", tu: stem+"es", el: stem+"e", nos: stem+"imos", vos: stem+"ís", ellos: stem+"en" };
                }
                
                match = {
                    meaning: "", 
                    pos: "verb",
                    verbClass: "regular",
                    irregularType: "none",
                    conjugations: conj,
                    example: `Quiero ${rawWord} hoy.`,
                    exampleMeaning: `나는 오늘 ${rawWord}하고 싶어.`, 
                    notes: "· 어미 규칙으로 현재시제 자동 계산\n· 뜻과 예문은 직접 입력 필요"
                };
            } else if (["con", "para", "por", "de", "en", "sin"].includes(cleanWord)) {
                match = {
                    meaning: "",
                    pos: "preposition",
                    example: `Voy a ir ${rawWord} mi amigo.`,
                    exampleMeaning: `나는 내 친구${rawWord} 같이 갈 거야.`,
                    notes: "· 자주 쓰이는 전치사\n· 뒤에 오는 명사와의 결합에 주의"
                };
            } else if (["y", "o", "pero", "porque", "como", "que"].includes(cleanWord)) {
                match = {
                    meaning: "",
                    pos: "conjunction",
                    example: `No voy ${rawWord} no quiero.`,
                    exampleMeaning: `나는 가고 싶지 않기 ${rawWord} 안 가.`,
                    notes: "· 문장을 이어주는 접속사"
                };
            } else {
                // 명사형 남/여성 기본 유추 및 관사 일치 처리 (Me gusta pelo 해소)
                const isFeminine = cleanWord.endsWith("a") || cleanWord.endsWith("ción") || cleanWord.endsWith("dad");
                const article = isFeminine ? "la" : "el";
                match = {
                    meaning: "", 
                    pos: "noun",
                    gender: isFeminine ? "feminine" : "masculine",
                    example: `Me gusta ${article} ${cleanWord}.`,
                    exampleMeaning: `나는 그 ${isFeminine ? '여성명사' : '남성명사'}(${cleanWord})를 좋아해.`, 
                    notes: "· 어미로 품사·성별 추정 (확인 필요)\n· 뜻은 직접 입력 필요"
                };
            }

            // UI에 적용 (AI 추천의 fallback이므로 덮어쓰기 허용)
            applyAutofillResult(match, true);
            AudioFX.playSuccess();
            aiAutofillCompleted = true; // [냐냐 PATCH] 오프라인 추천 완료 → 엔터로 저장 가능
            showToast(`품사/성별 규칙이 자동 세팅되었습니다! 뜻과 예문 번역을 완성해 주세요! 💡`, "warning");
        }

        // REAL-TIME SMART AUTOFILL ENGINE (실시간 어순 분석)
        function handleWordInput(value) {
            const suggestionsContainer = document.getElementById('word-suggestions');
            
            if (!value.trim()) {
                suggestionsContainer.classList.add('hidden');
                return;
            }

            // [PATCH] 어차피 'AI 추천' 버튼으로 정확하게 채우므로, 타이핑만으로 추측해서
            // 자동으로 채우던 기능은 제거함. 아래는 자동완성 후보 목록만 보여줌.
            showSuggestions(value.trim());
        }

        function showSuggestions(query) {
            const container = document.getElementById('word-suggestions');
            const cleanQuery = stripAccents(query.toLowerCase().trim()); // [냐냐 PATCH] 악센트 무시
            const results = [];

            // [냐냐 요청] 내 단어장에서만 찾는다 (하드코딩 사전 18개는 뺐다 — 검색만 어지럽혔다)
            vocabulary.forEach(item => {
                if (stripAccents(item.word.toLowerCase()).includes(cleanQuery)) {
                    results.push({ key: item.word, meaning: item.meaning, pos: item.pos, gender: item.gender, registeredId: item.id });
                }
            });

            if (results.length === 0) {
                container.classList.add('hidden');
                return;
            }

            // [냐냐 PATCH] 정렬 우선순위: ①정확히 일치 → ②그 단어로 시작 → ③포함, 각 그룹 안에서는 ABC순
            const stripArt = (w) => stripAccents((w || '').toLowerCase().trim().replace(/^(el\/la|los\/las|el|la|los|las|un|una|unos|unas)\s+/, '').trim());
            const q = cleanQuery;
            const rank = (w) => {
                const s = stripArt(w);
                if (s === q) return 0;            // 정확히 일치 → 맨 위
                if (s.startsWith(q)) return 1;    // 입력으로 시작
                return 2;                          // 그냥 포함
            };
            results.sort((a, b) => {
                const ra = rank(a.key), rb = rank(b.key);
                if (ra !== rb) return ra - rb;
                return stripArt(a.key).localeCompare(stripArt(b.key), 'es', { sensitivity: 'base' });
            });

            container.classList.remove('hidden');
            let html = '';
            results.slice(0, 15).forEach(r => {
                const safeKey = r.key.replace(/'/g, "\\'");
                html += `
                    <div onclick="selectSuggestion('${safeKey}', ${r.registeredId ? `'${r.registeredId}'` : 'null'})" class="px-4 py-2.5 hover:bg-slate-50 cursor-pointer flex items-center justify-between text-xs transition-colors gap-2">
                        <div class="flex flex-col min-w-0">
                            <span class="font-bold text-slate-800 truncate">${r.key}</span>
                            <span class="text-slate-400 text-[10px] truncate">${r.meaning}</span>
                        </div>
                        <span class="flex items-center gap-1 shrink-0">
                            ${r.registeredId ? '<span class="text-[9px] bg-emerald-50 text-emerald-600 px-2 py-0.5 rounded-full font-bold">등록됨</span>' : ''}
                            <span class="text-[9px] bg-violet-50 text-violet-600 px-2 py-0.5 rounded-full font-bold uppercase">${getPosAbbreviation(r.pos, r.gender)}</span>
                        </span>
                    </div>
                `;
            });
            container.innerHTML = html;
        }

        function selectSuggestion(word, registeredId) {
            document.getElementById('word-suggestions').classList.add('hidden');

            if (registeredId) {
                // 이미 등록된 단어 → 중복 등록 대신 수정 모드로 열기
                openWordModal(registeredId);
                showToast("이미 등록된 단어예요! 수정 모드로 열었어요 ✏️", "info");
                return;
            }
            // 후보는 이제 전부 내 단어장에서 오므로 여기까지 오지 않는다 (안전장치)
            document.getElementById('input-word').value = word;
        }

        // Save Word Action
        // ============================================================
        // [냐냐 PATCH-3차] 중복 단어 반반 비교 편집창
        //   중복 판정 = 단어 + 품사가 둘 다 같을 때 (el poder 명사 ≠ poder 동사)
        //   좌 = 기존 / 우 = 신규. 양쪽 각각 편집 가능. 최종 하나만 선택.
        //   ⚠️ 단어 모달은 전역 상태를 쓰므로, 여기선 폼 상태를 "스냅샷 객체"로 분리해서 다룸
        // ============================================================
        let dupState = null; // { oldWord, newWord, oldId }

        // 현재 등록 폼의 모든 값을 하나의 단어 객체(스냅샷)로 뽑아냄
        function snapshotWordForm() {
            const val = (id) => { const el = document.getElementById(id); return el ? el.value.trim() : ''; };
            return {
                word: val('input-word'),
                meaning: val('input-meaning'),
                pos: val('input-pos'),
                gender: val('input-gender'),
                adjAgreement: val('input-adj-agreement'),
                notes: val('input-notes'),
                example: val('input-example'),
                exampleMeaning: val('input-example-meaning'),
                idioms: getIdiomRowsData(),
                _synRows: getSynonymRowsData(),
                conjugationsByTense: collectConjByTense(),
                irregularByTense: collectVerbInfoByTense().irregularByTense,
                verbClassByTense: collectVerbInfoByTense().verbClassByTense
            };
        }

        // 스냅샷 → 화면에 보여줄 읽기/편집 카드 HTML
        function buildDupSideHtml(side, w) {
            const isOld = side === 'old';
            const title = isOld ? '기존 단어' : '신규 입력';
            const badge = isOld ? 'bg-slate-100 text-slate-600' : 'bg-violet-100 text-violet-700';
            const border = isOld ? 'border-slate-300' : 'border-violet-400';
            const inp = (field, label, value, ph = '') => `
                <div class="space-y-1">
                    <label class="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">${label}</label>
                    <input type="text" data-dup="${side}" data-field="${field}" value="${String(value || '').replace(/"/g, '&quot;')}" placeholder="${ph}" class="w-full bg-slate-50 px-3 py-2 rounded-lg border border-slate-200 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-violet-400">
                </div>`;

            // 관용구·유의어·시제는 편집 대신 "요약 표시" (편집하려면 창 닫고 원래 폼에서)
            const idiomTxt = (w.idioms && w.idioms.length)
                ? w.idioms.map(it => `${escapeHtml(it.idiom)} <span class="text-slate-400">— ${escapeHtml(it.idiomMeaning || '')}</span>`).join('<br>')
                : '<span class="text-slate-300">없음</span>';
            const synRows = w._synRows || [];
            const synTxt = synRows.length
                ? synRows.map(r => `<span class="${r.type === 'antonym' ? 'text-rose-600' : 'text-sky-600'} font-bold">${r.type === 'antonym' ? '반의어' : '유의어'}</span> ${escapeHtml(r.word)} <span class="text-slate-400">${escapeHtml(r.meaning || '')}</span>`).join('<br>')
                : '<span class="text-slate-300">없음</span>';
            const tenseKeys = Object.keys(w.conjugationsByTense || {}).filter(k => {
                const c = w.conjugationsByTense[k];
                return c && (c.yo || c.tu || c.el || c.nos || c.vos || c.ellos || c.form);
            });
            const tenseTxt = tenseKeys.length
                ? tenseKeys.map(k => {
                    const o = TENSE_TYPE_OPTIONS.find(t => t.key === k);
                    return `<span class="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-600 text-[10px] font-bold">${escapeHtml(o ? o.label : k)}</span>`;
                  }).join(' ')
                : '<span class="text-slate-300">없음</span>';

            const scoreTxt = isOld && dupState && dupState.oldWord && typeof dupState.oldWord.score === 'number'
                ? `<div class="text-[11px] font-bold text-slate-500">현재 점수: <span class="text-slate-800">${formatScore(dupState.oldWord)}</span> · 정답 ${dupState.oldWord.correctTotal || 0} / 오답 ${dupState.oldWord.wrongTotal || 0}</div>`
                : '';

            return `
            <div class="border-2 ${border} rounded-2xl p-4 space-y-3 bg-white">
                <div class="flex items-center justify-between">
                    <span class="px-2.5 py-1 rounded-lg text-[11px] font-black ${badge}">${title}</span>
                    ${scoreTxt}
                </div>
                ${inp('word', '단어', w.word)}
                ${inp('meaning', '뜻', w.meaning)}
                <div class="grid grid-cols-2 gap-2">
                    <div class="space-y-1">
                        <label class="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">품사</label>
                        <select data-dup="${side}" data-field="pos" class="w-full bg-slate-50 px-3 py-2 rounded-lg border border-slate-200 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-violet-400">
                            ${ALL_POS_LIST.map(p => `<option value="${p}" ${w.pos === p ? 'selected' : ''}>${POS_LABELS[p] || p}</option>`).join('')}
                        </select>
                    </div>
                    <div class="space-y-1">
                        <label class="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">성별</label>
                        <select data-dup="${side}" data-field="gender" class="w-full bg-slate-50 px-3 py-2 rounded-lg border border-slate-200 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-violet-400">
                            <option value="none" ${(!w.gender || w.gender === 'none') ? 'selected' : ''}>없음/공용</option>
                            <option value="masculine" ${w.gender === 'masculine' ? 'selected' : ''}>남성 (el)</option>
                            <option value="feminine" ${w.gender === 'feminine' ? 'selected' : ''}>여성 (la)</option>
                        </select>
                    </div>
                </div>
                ${inp('example', '예문', w.example)}
                ${inp('exampleMeaning', '예문 뜻', w.exampleMeaning)}
                <div class="space-y-1">
                    <label class="block text-[10px] font-bold text-slate-400 uppercase tracking-wider">메모</label>
                    <textarea data-dup="${side}" data-field="notes" rows="2" class="w-full bg-slate-50 px-3 py-2 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-violet-400">${escapeHtml(w.notes || '')}</textarea>
                </div>
                <div class="bg-slate-50 rounded-xl p-2.5 space-y-2 text-[12px] leading-relaxed">
                    <div><span class="text-[10px] font-black text-violet-600 uppercase">관용구</span><div class="mt-0.5">${idiomTxt}</div></div>
                    <div class="border-t border-slate-200 pt-2"><span class="text-[10px] font-black text-sky-600 uppercase">유의어·반의어</span><div class="mt-0.5">${synTxt}</div></div>
                    <div class="border-t border-slate-200 pt-2"><span class="text-[10px] font-black text-indigo-600 uppercase">등록된 시제</span><div class="mt-0.5 flex flex-wrap gap-1">${tenseTxt}</div></div>
                </div>
            </div>`;
        }

        function openDupModal(oldWord, newSnapshot, mergeFromId) {
            dupState = {
                oldId: oldWord.id,
                oldWord,
                mergeFromId: mergeFromId || null, // 수정 중이던 단어 (합쳐진 뒤 삭제됨)
                // 기존 단어 → 스냅샷 형태로 변환 (링크는 폼 행 형태로)
                oldSnap: {
                    word: oldWord.word, meaning: oldWord.meaning, pos: oldWord.pos,
                    gender: oldWord.gender || 'none', adjAgreement: oldWord.adjAgreement || 'full',
                    notes: oldWord.notes || '', example: oldWord.example || '', exampleMeaning: oldWord.exampleMeaning || '',
                    idioms: (oldWord.idioms && oldWord.idioms.length) ? oldWord.idioms : (oldWord.idiom ? [{ idiom: oldWord.idiom, idiomMeaning: oldWord.idiomMeaning || '' }] : []),
                    _synRows: (oldWord.synonyms || []).map(l => {
                        const t = vocabulary.find(v => v.id === l.id);
                        return t ? { id: t.id, word: t.word, pos: t.pos, meaning: t.meaning, difference: l.difference || '', type: l.type } : null;
                    }).filter(Boolean),
                    conjugationsByTense: oldWord.conjugationsByTense || (oldWord.conjugations ? { presente: oldWord.conjugations } : {}),
                    irregularByTense: oldWord.irregularByTense || {},
                    verbClassByTense: oldWord.verbClassByTense || {}
                },
                newSnap: newSnapshot
            };
            const sub = document.getElementById('dup-modal-sub');
            if (sub) sub.innerText = `"${newSnapshot.word}" (${POS_LABELS[newSnapshot.pos] || newSnapshot.pos}) — 양쪽 다 고칠 수 있어요. 남길 쪽을 골라주세요.`;
            document.getElementById('dup-side-old').innerHTML = buildDupSideHtml('old', dupState.oldSnap);
            document.getElementById('dup-side-new').innerHTML = buildDupSideHtml('new', dupState.newSnap);
            document.getElementById('dup-modal').classList.remove('hidden');
        }

        function closeDupModal() {
            document.getElementById('dup-modal').classList.add('hidden');
            dupState = null;
        }

        // 비교창의 편집 내용을 스냅샷에 다시 반영
        function collectDupSide(side) {
            const base = (side === 'old') ? { ...dupState.oldSnap } : { ...dupState.newSnap };
            document.querySelectorAll(`[data-dup="${side}"]`).forEach(el => {
                base[el.dataset.field] = el.value.trim();
            });
            return base;
        }

        // 최종 선택 — 고른 쪽만 남기고 나머지는 버림
        function resolveDuplicate(side) {
            if (!dupState) return;
            const chosen = collectDupSide(side);
            if (!chosen.word || !chosen.meaning) {
                showToast("단어와 뜻은 비워둘 수 없어요!", "error");
                return;
            }
            const target = vocabulary.find(v => v.id === dupState.oldId);
            if (!target) { closeDupModal(); return; }

            // 기존 단어 객체를 덮어씀 → 점수/학습기록은 그대로 유지됨 (중복 단어가 새로 안 생김)
            target.word = chosen.word;
            target.meaning = chosen.meaning;
            target.pos = chosen.pos;
            target.gender = chosen.gender;
            target.notes = chosen.notes || '';
            target.example = chosen.example || '';
            target.exampleMeaning = chosen.exampleMeaning || '';
            target.idioms = (chosen.idioms || []).filter(r => !(r.owner && r.owner !== target.id));   // 같이 쓰는 줄은 주인 것이라 뺀다
            target.idioms.forEach(r => { delete r.owner; });
            target.conjugationsByTense = chosen.conjugationsByTense || {};
            target.irregularByTense = chosen.irregularByTense || {};
            target.verbClassByTense = chosen.verbClassByTense || {};
            if (target.conjugationsByTense.presente) target.conjugations = target.conjugationsByTense.presente;

            // 유의어 링크도 고른 쪽 기준으로 다시 연결
            const synResult = applySynonymLinks(target, chosen._synRows || []);
            //   [냐냐 지적] 채우는 중이면 큐를 덮어쓰지 않고 뒤에 붙인다 (2026-09-22, saveWord 와 같은 규칙)
            if (synResult.newIds.length > 0) {
                const fresh = synResult.newIds.filter(id => _synonymFillQueue.indexOf(id) < 0);
                _synonymFillQueue = _inSynonymFill ? _synonymFillQueue.concat(fresh) : fresh;
            }

            // [냐냐 PATCH] 수정하다가 중복이 된 경우 → 두 단어를 하나로 합치고, 고치던 쪽은 삭제
            //   [냐냐 요청] 점수는 **더한다** (2026-10-02) — 예전엔 높은 쪽만 남겼다.
            //   점수는 맞히면 +, 틀리면 − 로 쌓이는 값이라, 두 자리에서 따로 한 연습을 다 세려면 더해야 한다.
            //   정답/오답 횟수도 합산, 곡선은 더 멀리 간 쪽을 통째로 (관용구 정리 때 정한 규칙과 같다)
            let mergedNote = '';
            if (dupState.mergeFromId && dupState.mergeFromId !== target.id) {
                const dying = vocabulary.find(v => v.id === dupState.mergeFromId);
                if (dying) {
                    target.score = clampScore(getScore(target) + getScore(dying));
                    if (dying.lastWrongDate && (!target.lastWrongDate || (dying.reviewStage || 0) > (target.reviewStage || 0))) {
                        ['reviewStage', 'curveEnteredDate', 'lastDemoteDate', 'lastReviewDate', 'lastWrongDate', 'keepDueDate'].forEach(f => {
                            if (dying[f] !== undefined && dying[f] !== null) target[f] = dying[f]; else delete target[f];
                        });
                    }
                    target.correctTotal = (target.correctTotal || 0) + (dying.correctTotal || 0);
                    target.wrongTotal = (target.wrongTotal || 0) + (dying.wrongTotal || 0);
                    if (dying.subjectivePassed) target.subjectivePassed = true;
                    syncWordFlags(target);

                    releaseWordIdioms(dying);   // 같이 걸린 관용구는 남은 단어로 넘긴다
                    // 사라지는 단어를 유의어로 걸어둔 곳에서 링크 제거
                    vocabulary.forEach(other => {
                        if (Array.isArray(other.synonyms)) {
                            if (other.synonyms.some(l => l.id === dying.id)) s3('word', other);
                            other.synonyms = other.synonyms.filter(l => l.id !== dying.id);
                        }
                    });
                    vocabulary = vocabulary.filter(v => v.id !== dying.id);
                    s3('word', target); s3('wordGone', dying.id);
                    if (typeof logAction === 'function') logAction('undo-new-word'); // 단어 수 -1
                    mergedNote = ' (중복 단어 2개를 하나로 합쳤어요)';
                }
            }

            closeDupModal();
            closeWordModal();
            logAction('snapshot');
            renderWordList();
            updateStats();
            saveToStorage();
            showToast(side === 'old'
                ? `기존 "${target.word}" 를 남겼어요 (점수·기록 유지)${mergedNote} ✅`
                : `신규 내용으로 "${target.word}" 를 덮어썼어요 (점수·기록 유지)${mergedNote} ✅`, "success");

            if (_synonymFillQueue.length > 0) setTimeout(() => processSynonymQueue(), 250);
        }

        // ============================================================
        // [냐냐 요청] 관용구 중복 — 다른 단어에 이미 붙은 관용구를 또 적으면 어느 단어에 붙일지 고른다 (2026-10-02).
        //   관용구는 단어 밑에 붙는 구조라 dar un paseo 가 dar 와 el paseo 에 따로따로 들어갔다 (30묶음 넘게).
        //   · 같은 표현 = 대소문자·문장부호(¿?¡!.…)·대괄호 글자만 무시. 악센트는 가른다 (carné ≠ carne 와 같은 원칙).
        //     'batir [el] récord' = 'batir el récord', '¿Qué tiempo hace ...?' = '¿Qué tiempo hace?'
        //   · 이번에 **새로 적은 줄**(번호 iid 가 없는 줄)만 본다 — 있던 줄을 고칠 때마다 뜨면 귀찮다.
        //   · 고른 단어 하나에만 남고 나머지에선 빠진다. 점수·곡선은 기록이 있는 쪽 것을 고른 단어로 옮긴다.
        // ============================================================
        const idiomDupKey = (s) => String(s || '').toLowerCase().normalize('NFC')
            .replace(/[¿?¡!.,;:…\[\]]/g, ' ').replace(/\s+/g, ' ').trim();

        let idiomDupState = null;   // { items: [{ row, text, meaning, owners: [{ w, it }], pick }] }
        let _idiomMovePending = []; // performSaveWord 가 새 단어 id 를 정한 뒤 처리한다

        // [냐냐 요청] 단어로 둘지 관용구로 둘지 추천 한 줄 (2026-10-02) — 관용구 정리 때 정한 기준 그대로:
        //   · 단어 자기 자신을 또 적은 것: 감탄 쓰임(¡Genial!)이면 관용구로 남겨도 되고, 아니면 뺀다
        //   · 빈칸 [ ] 이 있는 틀, '동사 + 낱말' 짝(poner la lavadora): 그 단어에 딸린 쓰임이라 관용구
        //   · 그 밖의 굳은 표현(a veces · por eso · sobre todo · 속담): 한 덩어리라 단어
        function wordOrIdiomAdvice(text, wordHits, selfId, formWord) {
            const isSelf = wordHits.some(w => w.id === '__form' || (selfId && String(w.id) === String(selfId)));
            const t = String(text || '').trim();
            if (isSelf) {
                return /^[¡!]/.test(t)
                    ? { pick: 'keep', say: '💡 감탄 쓰임이라 관용구로 남겨도 좋아요 (¡Genial! 처럼)' }
                    : { pick: 'drop', say: '💡 단어와 똑같아서 관용구에서 빼는 걸 추천해요' };
            }
            //   첫 낱말이 동사원형 모양일 때만 '동사 짝' 으로 본다 — 활용표로 되돌리면 sobre→sobrar, como→comer 로 헛짚는다
            //   ⚠️ 대괄호만으로는 안 가른다 — antes de [..] · fuera de [..] 같은 전치사구는 단어로 두기로 하셨다
            const toks = idiomDupKey(t.replace(/\[[^\]]*\]/g, ' ')).split(' ').filter(Boolean);
            if (toks.length <= 1) return { pick: 'drop', say: '💡 단어와 똑같아서 관용구에서 빼는 걸 추천해요' };
            const verbFirst = toks[0].length >= 2 && /(ar|er|ir|ír)(se)?$/.test(toks[0]);
            if (verbFirst) {
                return { pick: 'keep', say: '💡 동사로 시작하는 짝(poner la lavadora 처럼)이라 관용구가 어울려요 — 단어 쪽은 월간 정리 때 정리해요' };
            }
            return { pick: 'drop', say: '💡 한 덩어리로 굳은 표현이라 단어로만 두는 걸 추천해요' };
        }

        function findIdiomDupsInForm(selfId) {
            const rows = Array.prototype.slice.call(document.querySelectorAll('#idiom-entries-box > div'));
            const items = [];
            const seen = new Map();   // 이 창 안에서 같은 표현이 두 줄
            let inFormDup = null;
            rows.forEach(row => {
                const inp = row.querySelector('[data-idiom-field="idiom"]');
                const text = inp ? inp.value.trim() : '';
                if (!text) return;
                const key = idiomDupKey(text);
                if (seen.has(key)) { inFormDup = text; return; }
                seen.set(key, row);
                if (row.dataset && row.dataset.iid) return;   // 원래 있던 줄
                //   [냐냐 요청] 단어로 이미 있는 표현이면 그것부터 알린다 (2026-10-02).
                //   a veces · por eso 처럼 단어로 둔 굳은 표현을 관용구로 또 적으면 점수가 둘로 갈린다.
                //   지금 적는 단어 이름과 같아도 (단어 자기 자신을 관용구로) 같이 알린다.
                const wordHits = vocabulary.filter(w => idiomDupKey(w.word) === key);
                const formWord = ((document.getElementById('input-word') || {}).value || '').trim();
                if (formWord && idiomDupKey(formWord) === key && !wordHits.some(w => selfId && String(w.id) === String(selfId))) {
                    wordHits.push({ id: '__form', word: formWord, pos: (document.getElementById('input-pos') || {}).value || '' });
                }
                if (wordHits.length) {
                    const mInp = row.querySelector('[data-idiom-field="meaning"]');
                    const rec = wordOrIdiomAdvice(text, wordHits, selfId, formWord);
                    items.push({ kind: 'word', row, text, meaning: mInp ? mInp.value.trim() : '', words: wordHits, pick: rec.pick, advice: rec.say });
                    return;
                }
                const owners = [];
                vocabulary.forEach(w => {
                    if (selfId && String(w.id) === String(selfId)) return;
                    wordIdiomList(w).forEach(it => { if (idiomDupKey(it.idiom) === key) owners.push({ w, it }); });
                });
                if (owners.length) {
                    const mInp = row.querySelector('[data-idiom-field="meaning"]');
                    items.push({ row, text, meaning: mInp ? mInp.value.trim() : '', owners, pick: String(owners[0].w.id) });
                }
            });
            return { items, inFormDup };
        }

        function idiomRecLabel(wordId, it) {
            const key = `${wordId}::${it.iid || String(it.idiom || '').trim()}`;
            const s = (typeof idiomScores !== 'undefined' && idiomScores) ? idiomScores[key] : null;
            const r = (typeof idiomReview !== 'undefined' && idiomReview) ? idiomReview[key] : null;
            const bits = [];
            if (s && typeof s.score === 'number') bits.push(`점수 ${s.score}`);
            if (r && typeof r.stage === 'number') bits.push(`곡선 ${r.stage}칸`);
            return bits.length ? bits.join(' · ') : '기록 없음';
        }

        function renderIdiomDupModal() {
            if (!idiomDupState) return;
            const selfWord = (document.getElementById('input-word') || {}).value || '';
            const pickBtn = (i, val, label, sub, on) => `
                <button type="button" onclick="pickIdiomDup(${i}, this.dataset.v)" data-v="${escapeAttr(val)}"
                    class="w-full text-left px-3 py-2 rounded-xl border-2 transition-all ${on ? 'border-violet-500 bg-violet-50' : 'border-slate-200 bg-white hover:bg-slate-50'}">
                    <div class="flex items-center gap-2">
                        <i class="fa-${on ? 'solid fa-circle-dot text-violet-600' : 'regular fa-circle text-slate-300'} text-xs"></i>
                        <b class="text-sm text-slate-800">${escapeHtml(label)}</b>
                    </div>
                    <div class="text-[11px] text-slate-500 mt-0.5 pl-5">${sub}</div>
                </button>`;
            document.getElementById('idiom-dup-body').innerHTML = idiomDupState.items.map((x, i) => x.kind === 'word' ? `
                <div class="border border-amber-200 rounded-2xl p-4 space-y-2 bg-white">
                    <div class="text-sm"><b class="text-violet-700">${escapeHtml(x.text)}</b>
                        ${x.meaning ? `<span class="text-slate-400 text-xs">— ${escapeHtml(x.meaning)}</span>` : ''}</div>
                    <p class="text-[11px] font-bold text-amber-600">이 표현은 단어로 이미 있어요:
                        ${x.words.map(w => `${escapeHtml(w.word)}${w.pos ? ` <span class="text-slate-400">(${escapeHtml(POS_LABELS[w.pos] || w.pos)})</span>` : ''}${w.id === '__form' || (idiomDupState.selfId && String(w.id) === String(idiomDupState.selfId)) ? ' <span class="text-slate-400">— 지금 이 단어</span>' : ''}`).join(', ')}</p>
                    ${x.advice ? `<p class="text-[12px] font-semibold text-slate-600 bg-amber-50 rounded-lg px-2.5 py-1.5">${escapeHtml(x.advice)}</p>` : ''}
                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        ${pickBtn(i, 'drop', '관용구에서 빼기', '단어로만 둬요 (점수가 둘로 안 갈려요)', x.pick === 'drop')}
                        ${pickBtn(i, 'keep', '그래도 관용구로 두기', '단어와 관용구에 따로 있어요', x.pick === 'keep')}
                    </div>
                </div>` : `
                <div class="border border-slate-200 rounded-2xl p-4 space-y-2 bg-white">
                    <div class="text-sm"><b class="text-violet-700">${escapeHtml(x.text)}</b>
                        ${x.meaning ? `<span class="text-slate-400 text-xs">— ${escapeHtml(x.meaning)}</span>` : ''}</div>
                    <p class="text-[11px] font-bold text-slate-400">어느 단어에 붙일까요?</p>
                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        ${x.owners.map(o => pickBtn(i, String(o.w.id), o.w.word,
                            `이미 있어요 · ${escapeHtml(o.it.idiomMeaning || '')} · ${idiomRecLabel(o.w.id, o.it)}`,
                            x.pick === String(o.w.id))).join('')}
                        ${pickBtn(i, '__self', selfWord.trim() || '지금 단어', '지금 적는 단어로 옮기기 (기록도 따라와요)', x.pick === '__self')}
                        ${pickBtn(i, '__both', '둘 다', '원래 단어에도, 지금 단어에도 보여요 (점수는 하나)', x.pick === '__both')}
                    </div>
                </div>`).join('');
        }

        function openIdiomDupModal(items, selfId) {
            idiomDupState = { items, selfId: selfId || null };
            renderIdiomDupModal();
            document.getElementById('idiom-dup-modal').classList.remove('hidden');
        }

        function closeIdiomDupModal() {
            document.getElementById('idiom-dup-modal').classList.add('hidden');
            idiomDupState = null;
        }

        function pickIdiomDup(i, val) {
            if (!idiomDupState || !idiomDupState.items[i]) return;
            idiomDupState.items[i].pick = val;
            renderIdiomDupModal();
        }

        // 관용구 기록(점수·곡선)을 다른 단어 밑으로 옮긴다 — 키가 '단어id::관용구번호' 라서
        function moveIdiomRecords(fromWordId, it, toWordId) {
            const part = it.iid || String(it.idiom || '').trim();
            const from = `${fromWordId}::${part}`, to = `${toWordId}::${part}`;
            if (from === to) return;
            [typeof idiomScores !== 'undefined' ? idiomScores : null,
             typeof idiomReview !== 'undefined' ? idiomReview : null].forEach(store => {
                if (!store || !store[from]) return;
                if (!store[to]) store[to] = store[from];
                delete store[from];
                s3('idiom', from); s3('idiom', to);
            });
        }

        function hasIdiomRecord(wordId, it) {
            const key = `${wordId}::${it.iid || String(it.idiom || '').trim()}`;
            return !!((typeof idiomScores !== 'undefined' && idiomScores && idiomScores[key]) ||
                      (typeof idiomReview !== 'undefined' && idiomReview && idiomReview[key]));
        }

        function removeIdiomFromWord(w, it) {
            s3('word', w);
            if (Array.isArray(w.idioms) && w.idioms.length) w.idioms = w.idioms.filter(x => x !== it && !(it.iid && x.iid === it.iid));
            else if (w.idiom) { w.idiom = ''; w.idiomMeaning = ''; }
        }

        function confirmIdiomDup() {
            if (!idiomDupState) return;
            let kept = 0, moved = 0, dropped = 0;
            idiomDupState.items.forEach(x => {
                if (x.kind === 'word') {   // 단어로 이미 있는 표현
                    if (x.pick === 'drop') { x.row.remove(); dropped++; }
                    return;
                }
                if (x.pick === '__both') {
                    // 원래 단어에 그대로 두고 지금 단어에도 보이게 — 이 줄을 '같이 쓰는 줄' 로 바꿔 두면 저장이 걸어 준다
                    const src = x.owners.find(o => hasIdiomRecord(o.w.id, o.it)) || x.owners[0];
                    if (!src.it.iid && typeof ensureIdiomIds === 'function') ensureIdiomIds(src.w);
                    if (!src.it.iid) return;
                    x.row.dataset.iid = src.it.iid;
                    x.row.dataset.owner = src.w.id;
                    const tInp = x.row.querySelector('[data-idiom-field="idiom"]');
                    const mInp = x.row.querySelector('[data-idiom-field="meaning"]');
                    if (tInp) tInp.value = src.it.idiom;
                    if (mInp) mInp.value = src.it.idiomMeaning || '';
                    return;
                }
                if (x.pick === '__self') {
                    // 지금 단어로 — 기록이 있는 쪽을 데려온다 (없으면 첫 번째)
                    const src = x.owners.find(o => hasIdiomRecord(o.w.id, o.it)) || x.owners[0];
                    if (!src.it.iid && typeof ensureIdiomIds === 'function') ensureIdiomIds(src.w);
                    if (src.it.iid) x.row.dataset.iid = src.it.iid;
                    const mInp = x.row.querySelector('[data-idiom-field="meaning"]');
                    if (mInp && !mInp.value.trim()) mInp.value = src.it.idiomMeaning || '';
                    _idiomMovePending.push({ src, others: x.owners.filter(o => o !== src) });
                    moved++;
                } else {
                    // 원래 단어에 그대로 — 이 창의 줄은 뺀다. 다른 단어에도 있었으면 고른 단어 하나로 모은다
                    const keep = x.owners.find(o => String(o.w.id) === x.pick);
                    x.owners.filter(o => o !== keep).forEach(o => {
                        if (!hasIdiomRecord(keep.w.id, keep.it) && hasIdiomRecord(o.w.id, o.it)) {
                            if (!keep.it.iid && typeof ensureIdiomIds === 'function') ensureIdiomIds(keep.w);
                            // 번호가 달라서 키를 새로 짓는다
                            const part = keep.it.iid || String(keep.it.idiom || '').trim();
                            const oPart = o.it.iid || String(o.it.idiom || '').trim();
                            [idiomScores, idiomReview].forEach(store => {
                                const from = `${o.w.id}::${oPart}`, to = `${keep.w.id}::${part}`;
                                if (store && store[from] && !store[to]) { store[to] = store[from]; delete store[from]; }
                                s3('idiom', from); s3('idiom', to);
                            });
                        }
                        removeIdiomFromWord(o.w, o.it);
                    });
                    x.row.remove();
                    kept++;
                }
            });
            closeIdiomDupModal();
            if (kept) showToast(`관용구 ${kept}개는 원래 단어에 두었어요`, "info");
            if (dropped) showToast(`단어로 이미 있는 표현 ${dropped}개는 관용구에서 뺐어요`, "info");
            performSaveWord();
        }

        // performSaveWord 가 부른다 — 이 단어 id 가 정해진 뒤에 옛 단어에서 빼고 기록을 옮긴다
        function applyIdiomMoves(wordObj) {
            if (!_idiomMovePending.length) return;
            const pend = _idiomMovePending;
            _idiomMovePending = [];
            pend.forEach(({ src, others }) => {
                const row = (wordObj.idioms || []).find(r => src.it.iid && r.iid === src.it.iid);
                if (row) {
                    if (src.it.addedAt) row.addedAt = src.it.addedAt;   // 처음 등록한 날·DELE 는 따라온다
                    if (src.it.dele && !row.dele) row.dele = src.it.dele;
                    //   원래 자리에 같이 걸려 있던 단어들도 데려온다 (지금 단어는 빼고)
                    const also = (Array.isArray(src.it.alsoUnder) ? src.it.alsoUnder : []).filter(id => id !== wordObj.id);
                    if (also.length) row.alsoUnder = also;
                }
                moveIdiomRecords(src.w.id, src.it, wordObj.id);
                removeIdiomFromWord(src.w, src.it);
                others.forEach(o => removeIdiomFromWord(o.w, o.it));
            });
            showToast(`관용구 ${pend.length}개를 "${wordObj.word}" 로 옮겼어요 (기록 유지)`, "info");
        }

        // performSaveWord 가 부른다 — 다른 단어와 같이 쓰는 관용구 정리
        //   ① 창에 남은 줄: 주인 쪽 글자·뜻을 고친 대로 바꾸고, 이 단어 id 를 걸어 둔다 (둘 다 고르면 여기서 처음 걸린다)
        //   ② 창에서 지운 줄: 이 단어에서만 뗀다 — 주인에겐 그대로 남는다
        //   ③ 이 단어가 주인인 관용구를 지웠는데 같이 걸린 단어가 있으면 그쪽으로 넘긴다
        function applyIdiomLinks(wordObj, linkedRows, prevWord) {
            const keep = new Set();
            (linkedRows || []).forEach(r => {
                const owner = vocabulary.find(v => v.id === r.owner);
                const it = owner ? wordIdiomList(owner).find(x => x.iid === r.iid) : null;
                if (!it) return;
                s3('word', owner);
                it.idiom = r.idiom;
                if (r.idiomMeaning) it.idiomMeaning = r.idiomMeaning;
                if (r.example) it.example = r.example; else delete it.example;
                if (r.exampleMeaning) it.exampleMeaning = r.exampleMeaning; else delete it.exampleMeaning;
                if (!Array.isArray(it.alsoUnder)) it.alsoUnder = [];
                if (it.alsoUnder.indexOf(wordObj.id) < 0) it.alsoUnder.push(wordObj.id);
                keep.add(owner.id + '::' + it.iid);
            });
            linkedIdiomsOf(wordObj).forEach(({ owner, it }) => {
                if (keep.has(owner.id + '::' + it.iid)) return;
                s3('word', owner);
                it.alsoUnder = it.alsoUnder.filter(id => id !== wordObj.id);
                if (!it.alsoUnder.length) delete it.alsoUnder;
            });
            if (prevWord && Array.isArray(prevWord.idioms)) {
                const nowIds = new Set((wordObj.idioms || []).map(x => x.iid).filter(Boolean));
                prevWord.idioms.forEach(it => {
                    if (it && it.iid && !nowIds.has(it.iid) && Array.isArray(it.alsoUnder) && it.alsoUnder.length) handOverIdiom(wordObj, it);
                });
            }
        }

        function saveWord(skipIdiomMeaningCheck) {
            const wordVal = document.getElementById('input-word').value.trim();
            const meaningVal = document.getElementById('input-meaning').value.trim();

            if (!wordVal || !meaningVal) {
                showToast("단어 이름과 뜻은 필수입니다!", "error");
                return;
            }
            //   품사는 비워둔 채로 시작하므로 저장 전에 한 번 막는다 (AI 추천을 받으면 저절로 채워진다)
            if (!pickedPosValue()) {
                showToast("품사를 골라주세요!", "error");
                const el = document.getElementById('input-pos');
                if (el) el.focus();
                return;
            }
            //   [냐냐 요청] 뜻이 빈 관용구가 있으면 저장 전에 묻는다 (2026-10-12) — 그대로 저장할 수도, 돌아가서 채울 수도
            if (!skipIdiomMeaningCheck) {
                const blank = Array.prototype.slice.call(document.querySelectorAll('#idiom-entries-box > div')).filter(row => {
                    const t = row.querySelector('[data-idiom-field="idiom"]'), m = row.querySelector('[data-idiom-field="meaning"]');
                    return t && t.value.trim() && m && !m.value.trim();
                });
                if (blank.length) {
                    const names = blank.map(r => r.querySelector('[data-idiom-field="idiom"]').value.trim());
                    //   ⚠️ 저장은 한 박자 뒤에 — 저장이 또 확인 창(계속 등록?)을 띄우면 이 창의 뒷정리가 그 창을 닫아 버린다
                    //   noEnter — '엔터 = 저장' 으로 누른 엔터가 이 창까지 그냥 넘겨 버리지 않게
                    showConfirm("뜻이 빈 관용구가 있어요", names.join(' · '), () => setTimeout(() => saveWord(true), 0), {
                        okLabel: '그대로 저장', cancelLabel: '돌아가서 채우기', okStyle: 'primary', icon: 'info', noEnter: true,
                        onCancel: () => {
                            const box = document.getElementById('idiom-fields-box');
                            if (box && box.classList.contains('hidden') && typeof toggleIdiomSection === 'function') toggleIdiomSection();
                            const m = blank[0].querySelector('[data-idiom-field="meaning"]');
                            if (m) { m.scrollIntoView({ block: 'center' }); m.focus(); }
                        } });
                    return;
                }
            }

            const modalId = document.getElementById('modal-word-id').value;

            // [냐냐 PATCH-3차] "단어 + 품사"가 둘 다 같으면 → 반반 비교 편집창
            //   · 신규 등록뿐 아니라 [냐냐 PATCH] 수정할 때도 검사 (품사를 바꾸면 중복이 생길 수 있음)
            //   · 자기 자신은 제외
            {
                const posVal = document.getElementById('input-pos').value;
                const dup = findExistingWord(wordVal, posVal, modalId || null);
                if (dup) {
                    // 수정 중이면: 지금 고치던 단어(modalId)는 합쳐진 뒤 사라짐
                    openDupModal(dup, snapshotWordForm(), modalId || null);
                    return;
                }
            }

            // [냐냐 요청] 다른 단어에 이미 있는 관용구면 → 어느 단어에 붙일지 고르는 창
            {
                const chk = findIdiomDupsInForm(modalId || null);
                if (chk.inFormDup) {
                    showToast(`"${chk.inFormDup}" 가 관용구 칸에 두 줄 있어요. 하나를 지워주세요!`, "error");
                    return;
                }
                _idiomMovePending = [];
                if (chk.items.length) { openIdiomDupModal(chk.items, modalId || null); return; }
            }

            performSaveWord();
        }

        // [냐냐 PATCH] 단어 등록/수정 모달: AI 추천 완료 후 아무 칸에서 엔터 = 저장 (Shift+엔터는 줄바꿈)
        function handleWordModalKey(event) {
            if (event.key !== 'Enter' || event.shiftKey) return;
            if (!aiAutofillCompleted) return; // AI 추천 전에는 저장 안 함 (단어칸 엔터는 자체 핸들러가 추천 실행)
            const el = event.target;
            // 단어 입력칸은 자체 onkeydown이 처리하므로 건너뜀
            if (el && el.id === 'input-word') return;
            // input/textarea/select에서만 반응
            const tag = (el && el.tagName) ? el.tagName.toLowerCase() : '';
            if (tag !== 'input' && tag !== 'textarea' && tag !== 'select') return;
            event.preventDefault();
            saveWord();
        }

        function performSaveWord() {
            const wordVal = document.getElementById('input-word').value.trim();
            const meaningVal = document.getElementById('input-meaning').value.trim();
            const modalId = document.getElementById('modal-word-id').value;
            const pos = document.getElementById('input-pos').value;

            // [냐냐 PATCH] 새 등록은 항상 고유한 새 id를 부여 (중복 등록 시 원본과 id가 겹쳐
            // 한쪽을 지우면 다른 쪽도 지워지던 문제 방지). 수정 모드일 때만 기존 id 유지.
            const newId = 'word-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7);

            //   [냐냐 요청] 다른 단어가 주인인 관용구 줄은 내 관용구에 넣지 않는다 — 저장 끝에 따로 다룬다
            const allIdiomRows = getIdiomRowsData();
            const linkedIdiomRows = allIdiomRows.filter(r => r.owner && r.owner !== modalId);
            const ownIdiomRows = allIdiomRows.filter(r => !(r.owner && r.owner !== modalId));
            ownIdiomRows.forEach(r => { delete r.owner; });
            let prevWordForIdioms = null;

            let wordObj = {
                id: modalId || newId,
                word: wordVal,
                meaning: meaningVal,
                pos: pos,
                example: document.getElementById('input-example').value.trim(),
                exampleMeaning: document.getElementById('input-example-meaning').value.trim(),
                idioms: ownIdiomRows,
                notes: document.getElementById('input-notes').value.replace(/\s+$/, ''), // [냐냐 PATCH] 맨 앞 들여쓰기 공백은 보존, 끝쪽 공백만 정리
                mastered: false
            };

            if (pos === 'noun') {
                wordObj.gender = document.getElementById('input-gender').value;
            } else if (pos === 'adjective') {
                wordObj.adjAgreement = document.getElementById('input-adj-agreement').value;
            } else if (pos === 'verb') {
                // [냐냐 PATCH] 시제 블록에서 수집 (시제별 규칙/불규칙·유형 포함)
                const info = collectVerbInfoByTense();
                const byTense = collectConjByTense();
                wordObj.conjugationsByTense = byTense;
                wordObj.irregularByTense = info.irregularByTense;
                wordObj.verbClassByTense = info.verbClassByTense;
                // 구버전 호환 (현재시제 기준)
                wordObj.verbClass = info.verbClassByTense.presente || (Object.keys(info.irregularByTense).length ? 'irregular' : 'regular');
                wordObj.irregularType = info.irregularByTense.presente || 'none';
                wordObj.conjugations = byTense.presente || {};
            }

            if (modalId) {
                const index = vocabulary.findIndex(item => item.id === modalId);
                if (index !== -1) {
                    // [냐냐 PATCH-0배치] 수정해도 점수·학습기록은 그대로 보존 (안 그러면 수정할 때마다 점수가 0으로 리셋됨)
                    const prev = vocabulary[index];
                    prevWordForIdioms = prev;
                    // [냐냐 지적] 창에 없는 기록은 원래 단어에서 통째로 가져온다 (2026-09-29).
                    //   예전엔 아래에 적은 몇 개만 옮겨서 곡선 칸·복습한 날·DELE 레벨이 날아갔다.
                    //   곡선이 1일차로 돌아가 옛날 틀린 날부터 세니, 고치는 순간 '밀린 복습'으로 떴다
                    //   (activo·arreglarse). 품사 칸은 창이 정하는 것이라 품사를 바꾸면 버린다.
                    const FORM_OWNED = ['gender', 'adjAgreement', 'conjugations', 'conjugationsByTense',
                                        'irregularByTense', 'verbClassByTense', 'verbClass', 'irregularType'];
                    Object.keys(prev).forEach(k => {
                        if (!(k in wordObj) && !FORM_OWNED.includes(k)) wordObj[k] = prev[k];
                    });
                    wordObj.score = (typeof prev.score === 'number') ? prev.score : 0;
                    wordObj.mastered = prev.mastered || false;
                    wordObj.perfect = prev.perfect || false;
                    wordObj.weak = prev.weak || false;
                    wordObj.subjectivePassed = prev.subjectivePassed || false;
                    wordObj.correctTotal = prev.correctTotal || 0;
                    wordObj.wrongTotal = prev.wrongTotal || 0;
                    wordObj.synonyms = Array.isArray(prev.synonyms) ? prev.synonyms : [];
                    // [냐냐 PATCH] 등록순 유지 — 수정해도 배열 위치를 그대로 둠 (맨 앞으로 안 올림)
                    //   등록일(createdAt)은 보존, 수정일(updatedAt)만 갱신 (정렬엔 안 쓰지만 데이터로 남김)
                    wordObj.createdAt = prev.createdAt || prev.registeredAt || null;
                    wordObj.updatedAt = Date.now();
                    stampIdiomDates(wordObj.idioms, prev);   // 새로 더한 관용구에만 오늘 날짜
                    vocabulary[index] = wordObj; // 제자리 교체
                    s3('word', wordObj);
                    // 끝낼 때 한 번만 알린다 — 여기서도 띄우면 같은 말이 두 줄로 뜬다
                }
                logAction('snapshot');
            } else {
                wordObj.createdAt = Date.now(); // [냐냐 PATCH] 등록 시각 기록
                stampIdiomDates(wordObj.idioms, null);
                //   [v3] 점수 칸·관용구 번호를 등록할 때 바로 채운다 — 예전엔 다음에 열 때 채워져서 매일 견주기에 차이로 떴다
                if (typeof wordObj.score !== 'number') wordObj.score = 0;
                if (typeof syncWordFlags === 'function') syncWordFlags(wordObj, { silent: true });
                if (typeof ensureIdiomIds === 'function') ensureIdiomIds(wordObj);
                vocabulary.unshift(wordObj);
                s3('word', wordObj); s3('wordOrder');
                //   [냐냐 요청] 등록하는 그 순간 DELE 레벨을 물어서 채운다 (2026-09-15).
                //   기다리지 않는다 — 오는 대로 단어에 적히고 카드에 뱃지가 끼워진다.
                if (typeof ensureWordDeleLevel === 'function') ensureWordDeleLevel(wordObj.id);
                // 등록도 끝낼 때 한 번만 알린다 (아래 토스트 또는 '계속 등록?' 확인창이 이미 말해준다)
                logAction('new-word', null, wordObj.id); // [냐냐 PATCH] 오늘 새로 등록한 단어 수 추적
                //   첨삭 카드에서 연 창이면 그 카드 점수 목록에 넣는다 (카드는 아래 renderEsKoGrammarRefs 가 다시 그린다)
                if (_wordFormFromAiCard && typeof addRegisteredWordToAiCard === 'function') addRegisteredWordToAiCard(wordObj, _wordFormFromAiCard);
            }

            //   이 창에서 아직 기다리는 관용구 AI 답은 이제 저장한 이 단어로 간다 (applyLateIdioms)
            _wordFormSavedAs[_wordFormSeq] = wordObj.id;
            wordFormNext();

            applyIdiomMoves(wordObj);   // 관용구 중복 창에서 '지금 단어로 옮기기' 를 고른 것
            applyIdiomLinks(wordObj, linkedIdiomRows, prevWordForIdioms);   // 다른 단어와 같이 쓰는 관용구

            // [냐냐 PATCH-5배치] 유의어/반의어 — 미등록 단어 자동 등록 + 상대 단어에 양방향 연결
            const synResult = applySynonymLinks(wordObj, getSynonymRowsData());
            if (synResult.linkedNames.length > 0) {
                showToast(`${synResult.linkedNames.join(', ')}에도 자동으로 연결했어요 🔗`, "info");
            }
            //   [냐냐 요청] 새로 적었거나 고친 관용구는 저장 뒤 조용히 점검한다 — 기다리지 않는다, 걸리면 알림 하나 (2026-10-12)
            vetIdiomsAfterSave(wordObj, prevWordForIdioms);
            //   [냐냐 요청] 관용구 점검 창에서 연 등록이면 옛 관용구를 정리한다 (2026-10-14)
            if (!modalId && typeof idiomCheckAfterNewWord === 'function') idiomCheckAfterNewWord(wordObj);
            // ============================================================
            // [냐냐 지적] 유의어를 채우다가 또 유의어가 뜨면, 앞에서 기다리던 것이 사라졌다 (2026-09-22).
            //   여기서 큐를 통째로 덮어쓰고 있었다:
            //     A 저장 → 큐 [B, C] → B 를 채우다 D 가 새로 등록 → 큐 [D] (C 가 증발)
            //   C 는 자동 등록 때 넣은 뜻·품사만 남은 채로 영영 안 열린다.
            //   → 채우는 중이면 **뒤에 붙인다**. 기다리던 것을 다 채운 뒤 새로 생긴 것으로 넘어간다.
            //   ⚠️ 이미 줄 서 있는 것은 다시 안 넣는다 (같은 낱말이 두 번 열리지 않게).
            // ============================================================
            if (synResult.newIds.length > 0) {
                const fresh = synResult.newIds.filter(id => _synonymFillQueue.indexOf(id) < 0);
                _synonymFillQueue = _inSynonymFill ? _synonymFillQueue.concat(fresh) : fresh;
            }

            renderWordList();
            updateStats();
            // [냐냐 요청] 첨삭 결과의 '단어장에 없던 낱말' 칩이 바로 체크로 바뀌게 다시 그린다
            if (typeof renderEsKoGrammarRefs === 'function') { try { renderEsKoGrammarRefs(); } catch (err) {} }
            //   [냐냐 지적] 문법 노트의 초록 밑줄(단어장에 없는 낱말)도 등록하면 바로 빠지게 (2026-10-29)
            if (typeof refreshGrammarUnregMarks === 'function') { try { refreshGrammarUnregMarks(); } catch (err) {} }

            // [냐냐 PATCH] 지금 저장한 게 '유의어 자동채우기 큐'로 열린 단어라면
            //   → 팝업 없이 조용히 다음 큐로 넘어감 (또는 큐 끝이면 마무리)
            if (_inSynonymFill) {
                closeWordModal();
                if (_synonymFillQueue.length > 0) {
                    setTimeout(() => processSynonymQueue(), 250);
                } else {
                    _inSynonymFill = false;
                    showToast("유의어 단어 정보를 다 채웠어요! ✨", "success");
                }
                return;
            }

            // [냐냐 PATCH] 이번 저장으로 유의어가 자동 등록됐으면 → 상세정보 채울지 물어봄
            const autoCount = synResult.newIds.length;
            if (autoCount > 0) {
                closeWordModal();
                showConfirm(
                    `유의어 ${autoCount}개를 자동 등록했어요! 📚`,
                    `방금 등록한 ${autoCount}개 단어에 자세한 정보(뜻·예문 등)를 지금 채울까요? 한 창씩 차례로 열려요.`,
                    () => { _synonymFillQueue = [...synResult.newIds]; processSynonymQueue(); },
                    {
                        okLabel: '네, 채울게요',
                        cancelLabel: '나중에',
                        okStyle: 'primary',
                        icon: 'happy',
                        onCancel: () => { _synonymFillQueue = []; }
                    }
                );
                return;
            }

            // [냐냐 PATCH] 새 단어 등록이면 계속 등록할지 물어봄 (수정이면 그냥 닫기)
            if (!modalId) {
                // [냐냐 PATCH] 첨삭에서 등록한 경우엔 '계속 등록?' 팝업 없이 바로 닫기
                if (_skipContinueRegisterPrompt) {
                    _skipContinueRegisterPrompt = false;
                    showToast("단어를 등록했어요! 📚", "success");
                    closeWordModal();
                } else {
                    showConfirm(
                        "단어를 등록했어요! 📚",
                        "계속해서 다른 단어를 등록하시겠어요?",
                        () => { prepareNextWordEntry(); }, // 예 → 폼 비우고 바로 다음 단어 입력
                        {
                            okLabel: '계속 등록',
                            cancelLabel: '아니요',
                            okStyle: 'primary',
                            icon: 'happy', // [냐냐 PATCH] 경고 아이콘 대신 스마일
                            onCancel: () => { closeWordModal(); } // 아니요 → 등록창 닫기
                        }
                    );
                }
            } else {
                // [냐냐 PATCH] 수정 저장은 팝업 없이 바로 닫기 (토스트만)
                showToast("단어를 수정했어요! ✏️", "success");
                closeWordModal();
            }
        }

        // [냐냐 PATCH] 다음 단어를 바로 입력할 수 있게 폼 초기화 + 커서 이동
        function prepareNextWordEntry() {
            wordFormNext();
            document.getElementById('modal-word-id').value = '';
            document.getElementById('input-word').value = '';
            document.getElementById('input-meaning').value = '';
            document.getElementById('input-pos').value = '';   // 이어서 등록할 때도 비워둔다
            document.getElementById('input-gender').value = 'none';
            document.getElementById('input-adj-agreement').value = 'full';
            clearConjugationFields();
            document.getElementById('input-example').value = '';
            document.getElementById('input-example-meaning').value = '';
            clearIdiomRows();
            const ib = document.getElementById('idiom-fields-box');
            const ii = document.getElementById('idiom-toggle-icon');
            if (ib) ib.classList.add('hidden');
            if (ii) ii.className = "fa-solid fa-plus text-xs";
            // [냐냐 PATCH] 유의어/반의어 칸도 비움 (계속 등록 시 전 단어 유의어가 남던 버그)
            clearSynonymRows();
            const sb = document.getElementById('syn-fields-box');
            const si = document.getElementById('syn-toggle-icon');
            if (sb) sb.classList.add('hidden');
            if (si) si.className = "fa-solid fa-plus text-xs";
            document.getElementById('input-notes').value = '· ';
            document.getElementById('word-suggestions').classList.add('hidden');
            aiAutofillCompleted = false; // [냐냐 PATCH] 다음 단어는 다시 AI 추천 후 저장
            togglePosFields();
            toggleNotesClearBtn();
            setTimeout(() => { const wi = document.getElementById('input-word'); if (wi) wi.focus(); }, 50);
        }

        function deleteWord(wordId, event) {
            if (event) event.stopPropagation();
            const w = vocabulary.find(item => item.id === wordId);
            if (!w) return;

            showConfirm(
                `"${w.word}" 단어를 삭제할까요?`,
                "삭제한 데이터는 다시 꺼낼 수 없습니다.",
                () => {
                    const wasMastered = w.mastered; // [냐냐 PATCH] 삭제 전 마스터 여부
                    releaseWordIdioms(w);   // [냐냐 요청] 같이 걸린 관용구는 남은 단어로 넘긴다
                    // [냐냐 PATCH-5배치] 이 단어를 유의어/반의어로 걸어둔 모든 단어에서 링크 자동 제거
                    vocabulary.forEach(other => {
                        if (Array.isArray(other.synonyms) && other.synonyms.some(l => l.id === wordId)) {
                            other.synonyms = other.synonyms.filter(l => l.id !== wordId);
                            s3('word', other);
                        }
                    });
                    vocabulary = vocabulary.filter(item => item.id !== wordId);
                    s3('wordGone', wordId);
                    // [냐냐 PATCH] 일지/그래프 감소 — 등록/마스터 카운트 취소
                    if (typeof logAction === 'function') {
                        if (wasMastered) logAction('undo-new-mastered');
                        logAction('undo-new-word');
                    }
                    renderWordList();
                    updateStats();
                    showToast("단어를 삭제했습니다. 🗑️", "success");
                    AudioFX.playError();
                }
            );
        }

        // [냐냐 PATCH] 약점 단어(별표) 수동 토글
        //   [냐냐 요청] 마스터·약점을 한 버튼으로 (2026-09-15). 다섯 자리를 돈다.
        function cycleWordGrade(wordId, event) {
            if (event) event.stopPropagation();
            const w = vocabulary.find(item => item.id === wordId);
            if (!w) return;
            const to = nextGradeInCycle(getWordGrade(w));
            const master = (to === 'mastered' || to === 'perfect');
            setWordScore(w, GRADE_CYCLE_SCORE[to], master ? { subjectivePassed: true } : {});
            wordHandGradeCurve(w);   // [냐냐 요청] 손으로 누른 약점은 곡선에, 지나가기만 했으면 되돌림 (2026-09-28)
            if (master && typeof AudioFX !== 'undefined') AudioFX.playBell();
            showToast(gradeCycleToast(w.word, to), to === 'normal' ? 'info' : 'success');
            logAction('snapshot');
            renderWordList();
            updateStats();
            saveToStorage();
        }

        function toggleWeakWord(wordId, event) {
            if (event) event.stopPropagation();
            const w = vocabulary.find(item => item.id === wordId);
            if (w) {
                // [냐냐 PATCH-0배치] 3단계 순환: 해제 → 약점(-3) → 치명적 약점(-8) → 해제(0)
                const grade = getWordGrade(w);
                // (주관식 통과 이력은 건드리지 않음 — 나중에 점수가 다시 오르면 마스터 복귀 가능)
                if (grade === 'critical') {
                    setWordScore(w, 0);
                    wordHandGradeCurve(w);     // 같은 날 지나가며 넣은 곡선은 되돌린다
                    showToast(`"${w.word}" 약점 표시를 해제했어요`, "info");
                } else if (grade === 'weak') {
                    setWordScore(w, SCORE_CRITICAL);
                    putWordInCurveByHand(w);   // [냐냐 요청] 손으로 누른 약점도 곡선에 (2026-09-28)
                    showToast(`"${w.word}" 치명적 약점으로 표시했어요 🟥`, "success");
                } else {
                    setWordScore(w, SCORE_WEAK);
                    putWordInCurveByHand(w);
                    showToast(`"${w.word}" 약점 단어로 표시했어요 🟨`, "success");
                }
                logAction('snapshot');
                renderWordList();
                saveToStorage();
            }
        }

        function toggleMasterWord(wordId, event) {
            if (event) event.stopPropagation();
            const w = vocabulary.find(item => item.id === wordId);
            if (w) {
                // [냐냐 PATCH] 마스터 버튼 3단계 순환 (별표와 동일한 방식)
                //   해제 → 마스터(+5) → 완벽(+8) → 해제(0)
                const gradeM = getWordGrade(w);
                if (gradeM === 'perfect') {
                    setWordScore(w, 0);
                    wordHandGradeCurve(w);     // [냐냐 지적] 마스터 쪽 손질은 곡선을 안 바꾼다 (지나가며 넣은 것만 되돌림)
                    showToast(`"${w.word}" 마스터를 해제했어요`, "info");
                } else if (gradeM === 'mastered') {
                    setWordScore(w, SCORE_PERFECT, { subjectivePassed: true }); // 8점
                    AudioFX.playBell();
                    showToast(`"${w.word}" 완벽 단어로 올렸어요! 🏆 (8점)`, "success");
                } else {
                    setWordScore(w, SCORE_MASTER, { subjectivePassed: true }); // 5점
                    wordHandGradeCurve(w);
                    AudioFX.playBell();
                    showToast(`"${w.word}" 마스터 완료! ✅ (5점)`, "success");
                }
                renderWordList();
                updateStats();
                saveToStorage();
            }
        }

        // 현재시제 변형의 셀에서 불규칙 인칭만 파란색 글씨로 동적으로 골라내는 헬퍼
        function getConjugationCellMarkup(person, val, verbClass, irregularType) {
            if (!val) return `<div class="bg-white p-1 rounded-md border border-slate-100"><span class="text-slate-400 block">${person}</span><strong class="text-slate-800">-</strong></div>`;
            
            let isIrregular = false;
            if (verbClass === 'irregular') {
                const irr = irregularType || '';
                //   부정과거 갈래 (2026-10-07) — '3인칭 e ➡️ i' 가 아래 현재시제 규칙(e ➡️ i = yo·tú·él·ellos)에 걸리지 않게 먼저 가른다
                if (irr.startsWith('3인칭')) return getConjugationCellMarkupFinal(person, val, ['él', 'ellos'].includes(person));
                if (irr.includes('-ducir')) return getConjugationCellMarkupFinal(person, val, true);
                if (irr.includes('1인칭') && person === 'yo') {
                    isIrregular = true;
                }
                if (irr.includes('e ➡️ ie') && ['yo', 'tú', 'él', 'ellos'].includes(person)) {
                    isIrregular = true;
                }
                if (irr.includes('o ➡️ ue') && ['yo', 'tú', 'él', 'ellos'].includes(person)) {
                    isIrregular = true;
                }
                if ((irr.includes('e ➡️ i') || irr.includes('u ➡️ ue') || irr.includes('악센트 변형')) && ['yo', 'tú', 'él', 'ellos'].includes(person)) {
                    isIrregular = true;
                }
                if (irr.includes('완전 불규칙')) {
                    isIrregular = true;
                }
            }

            return getConjugationCellMarkupFinal(person, val, isIrregular);
        }
        function getConjugationCellMarkupFinal(person, val, isIrregular) {
            const colorClass = isIrregular ? 'text-blue-600 font-black' : 'text-slate-700 font-semibold';
            return `
                <div class="bg-white p-1 rounded-md border border-slate-100">
                    <span class="text-slate-400 block">${person}</span>
                    <strong class="${colorClass}">${val}</strong>
                </div>
            `;
        }

        // Render Vocabulary Tab List
        // [냐냐 PATCH] 필터/정렬 패널 펼치기/접기
        // [냐냐 PATCH] 필터 패널: 품사 중복선택 + 마스터/정렬 단일선택, 확인 눌러야 적용
        const ALL_POS_LIST = ['noun','verb','adjective','adverb','preposition','conjunction','pronoun','interrogative','phrase'];
        const POS_LABELS = { noun:'명사', verb:'동사', adjective:'형용사', adverb:'부사', preposition:'전치사', conjunction:'접속사', pronoun:'대명사', interrogative:'의문사', phrase:'구문' };
        const MASTERY_LABELS = { all:'전체', mastered:'마스터만', 'not-mastered':'미마스터' };
        const WEAK_LABELS = { all:'', weak:'약점만', 'not-weak':'약점제외' };
        // [냐냐 PATCH-0배치] 정렬 3종 × 방향 2가지
        //   등록순: recent(최근 먼저, 기본) ↔ oldest(오래된 먼저)
        //   점수순: weak-score(낮은 점수 먼저, 기본) ↔ score-desc(높은 점수 먼저)
        //   A→Z  : alpha-asc(a 먼저, 기본) ↔ alpha-desc(z 먼저)
        const SORT_LABELS = { recent:'최근 등록순 ↓', oldest:'오래된 등록순 ↑', 'weak-score':'점수 낮은순 ↓', 'score-desc':'점수 높은순 ↑', 'alpha-asc':'A→Z ↓', 'alpha-desc':'Z→A ↑' };
        const SORT_KEY_OF = { recent:'reg', oldest:'reg', 'weak-score':'score', 'score-desc':'score', 'alpha-asc':'alpha', 'alpha-desc':'alpha' };
        const SORT_DEFAULT_OF = { reg:'recent', score:'weak-score', alpha:'alpha-asc' };  // 처음 누를 때의 기본 방향
        const SORT_FLIP_OF = { recent:'oldest', oldest:'recent', 'weak-score':'score-desc', 'score-desc':'weak-score', 'alpha-asc':'alpha-desc', 'alpha-desc':'alpha-asc' };
        const SORT_BTN_LABEL = { recent:'등록순 ↓', oldest:'등록순 ↑', 'weak-score':'점수순 ↓', 'score-desc':'점수순 ↑', 'alpha-asc':'A→Z', 'alpha-desc':'Z→A' };

        // 적용된 필터 상태 (localStorage에서 복원, 없으면 기본값)
        let activeFilterPos = [];          // 빈 배열 = 전체
        let activeFilterMastery = 'not-mastered';
        let activeFilterWeak = 'all';
        //   [냐냐 요청] 처음·초기화 정렬은 최근 등록순 (2026-09-16)
        let activeFilterSort = 'recent';
        //   [냐냐 요청] DELE 레벨로도 거른다. 품사와 같은 규칙 — 패널에서는 전부 켜진 채로 시작하고,
        //   전부 켜져 있으면 '전체' 로 쳐서 안 거른다 ([] 로 저장). 'none' 은 아직 레벨이 없는 것.
        //   [냐냐 요청] '미정' 은 뺐다 (2026-09-15). 레벨 없는 것은 어떤 필터에서도 안 거른다 —
        //   거를 대상이 아니라 채우러 가야 하는 것이라, 패널에 안내를 대신 띄운다.
        const ALL_DELE_LIST = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
        let activeFilterDele = [];
        let pendingFilterDele = [...ALL_DELE_LIST];
        // 패널에서 선택 중인 임시 상태
        let pendingFilterPos = [];
        let pendingFilterMastery = 'not-mastered';
        let pendingFilterWeak = 'all';
        let pendingFilterSort = 'weak-score';

        //   [냐냐 요청] 품사처럼 전체 선택/해제 (2026-09-15)
        function toggleAllFilterDele() {
            const allOn = pendingFilterDele.length >= ALL_DELE_LIST.length;
            pendingFilterDele = allOn ? [] : [...ALL_DELE_LIST];
            document.querySelectorAll('.filter-dele-btn').forEach(b => styleFilterPill(b, pendingFilterDele.includes(b.dataset.deleLv)));
            updateDeleAllBtnLabel();
        }
        function updateDeleAllBtnLabel() {
            const btn = document.getElementById('filter-dele-all-btn');
            if (btn) btn.innerText = (pendingFilterDele.length >= ALL_DELE_LIST.length) ? '전체 해제' : '전체 선택';
        }

        function toggleFilterDele(btn) {
            const lv = btn.dataset.deleLv;
            const i = pendingFilterDele.indexOf(lv);
            if (i >= 0) pendingFilterDele.splice(i, 1); else pendingFilterDele.push(lv);
            styleFilterPill(btn, i < 0);
            updateDeleAllBtnLabel();
        }

        // [냐냐 PATCH] 필터/정렬 저장·복원 (localStorage)
        function saveFilterPrefs() {
            try {
                localStorage.setItem('nyanya_word_filters', JSON.stringify({
                    pos: activeFilterPos, mastery: activeFilterMastery, weak: activeFilterWeak, sort: activeFilterSort,
                    dele: activeFilterDele
                }));
            } catch (e) {}
        }
        function loadFilterPrefs() {
            try {
                const raw = localStorage.getItem('nyanya_word_filters');
                if (!raw) return; // 첫 방문 = 기본값 유지
                const f = JSON.parse(raw);
                if (Array.isArray(f.pos)) activeFilterPos = f.pos;
                if (Array.isArray(f.dele)) activeFilterDele = f.dele;
                if (f.mastery) activeFilterMastery = f.mastery;
                if (f.weak) activeFilterWeak = f.weak;
                if (f.sort) activeFilterSort = f.sort;
                const ms = document.getElementById('mastery-filter-select'); if (ms) ms.value = activeFilterMastery;
                const ws = document.getElementById('weak-filter-select'); if (ws) ws.value = activeFilterWeak;
                const ss = document.getElementById('sort-select'); if (ss) ss.value = activeFilterSort;
            } catch (e) {}
        }

        // ============================================================
        // [냐냐 PATCH-6배치] 카드 표시 설정 — 어떤 정보를 보여줄지 (뜻·품사·점수는 항상 표시)
        // ============================================================
        const DISPLAY_SECTIONS = [
            { key: 'conj',    label: '동사 시제' },
            { key: 'idioms',  label: '관용구' },
            { key: 'example', label: '예문' },
            { key: 'notes',   label: '노트' },
            { key: 'synonyms',label: '유의어·반의어' }
        ];
        const DEFAULT_DISPLAY = {
            sections: DISPLAY_SECTIONS.map(s => s.key),                          // 기본: 전부 표시
            tenses: TENSE_TYPE_OPTIONS.map(t => t.key)           // 기본: 모든 시제 표시
        };
        let displayPrefs = { sections: [...DEFAULT_DISPLAY.sections], tenses: [...DEFAULT_DISPLAY.tenses] };
        // [냐냐 PATCH] 설정 패널에서 편집 중인 임시 상태. [확인]을 눌러야 displayPrefs로 반영됨.
        let pendingDisplay = null;

        function isDisplayOn(key) { return displayPrefs.sections.includes(key); }
        function isTenseOn(key) { return displayPrefs.tenses.includes(key); }
        function isDisplayDefault() {
            return displayPrefs.sections.length === DEFAULT_DISPLAY.sections.length
                && displayPrefs.tenses.length === DEFAULT_DISPLAY.tenses.length;
        }
        function saveDisplayPrefs() {
            try { localStorage.setItem('nyanya_word_display', JSON.stringify(displayPrefs)); } catch (e) {}
        }
        function loadDisplayPrefs() {
            try {
                const raw = localStorage.getItem('nyanya_word_display');
                if (raw) {
                    const d = JSON.parse(raw);
                    if (Array.isArray(d.sections)) displayPrefs.sections = d.sections;
                    // 예전에 저장된 목록엔 현재진행이 들어 있을 수 있다 — 이제 목록에 없는 시제는 버린다
                    if (Array.isArray(d.tenses)) displayPrefs.tenses = d.tenses.filter(k => DEFAULT_DISPLAY.tenses.includes(k));
                }
            } catch (e) {}
        }

        function toggleDisplayPanel(ev) {
            if (ev && ev.stopPropagation) ev.stopPropagation();
            const panel = document.getElementById('display-panel');
            if (!panel) return;
            const willOpen = panel.classList.contains('hidden');
            if (typeof closeFilterPanel === 'function') closeFilterPanel();
            if (willOpen) {
                // 열 때 현재 설정을 임시본으로 복사 → 여기에 편집, [확인] 눌러야 반영
                pendingDisplay = { sections: [...displayPrefs.sections], tenses: [...displayPrefs.tenses] };
                renderDisplayPanel();
                panel.classList.remove('hidden');
            } else {
                panel.classList.add('hidden');
                pendingDisplay = null; // [확인] 없이 닫으면 편집 내용 버림
            }
        }
        function closeDisplayPanel() {
            const panel = document.getElementById('display-panel');
            if (panel) panel.classList.add('hidden');
            pendingDisplay = null;
        }

        function renderDisplayPanel() {
            const p = pendingDisplay || displayPrefs; // 패널은 항상 '편집 중' 상태를 그림
            const secBox = document.getElementById('display-section-box');
            const tenseBox = document.getElementById('display-tense-box');
            if (secBox) {
                secBox.innerHTML = DISPLAY_SECTIONS.map(sec => {
                    const on = p.sections.includes(sec.key);
                    const cls = on ? 'border-violet-500 bg-violet-50 text-violet-600' : 'border-slate-200 bg-slate-50 text-slate-500';
                    // [냐냐 PATCH] onclick 인라인 대신 data-속성 + 패널 위임 리스너 (렌더로 버튼 갈려도 안 깨짐)
                    return `<button type="button" data-disp-section="${sec.key}" class="text-[11px] font-bold px-2.5 py-1 rounded-lg border transition-all ${cls}">${sec.label}</button>`;
                }).join('');
            }
            if (tenseBox) {
                const conjOn = p.sections.includes('conj');
                // [냐냐 요청] 현재진행은 현재분사를 켜면 같이 나오므로 목록에서 뺀다
                tenseBox.innerHTML = TENSE_TYPE_OPTIONS.map(t => {
                    const on = p.tenses.includes(t.key) && conjOn;
                    const cls = !conjOn ? 'border-slate-100 bg-slate-50 text-slate-300 cursor-not-allowed'
                              : (on ? 'border-indigo-500 bg-indigo-50 text-indigo-600' : 'border-slate-200 bg-slate-50 text-slate-500');
                    return `<button type="button" data-disp-tense="${t.key}" ${conjOn ? '' : 'disabled'} class="text-[11px] font-bold px-2 py-1 rounded-lg border transition-all ${cls}">${escapeHtml(t.label)}</button>`;
                }).join('');
            }
            const allBtn = document.getElementById('display-all-btn');
            if (allBtn) allBtn.innerText = (p.sections.length === 0) ? '전부 선택' : '전부 해제';
        }

        // [냐냐 PATCH] 패널 전체에 클릭 위임 — 버튼이 다시 그려져도 항상 동작
        //   ⭐ 편집은 pendingDisplay(임시본)에만 한다. 실제 반영은 [확인]에서.
        function _displayPanelClick(ev) {
            const t = ev.target.closest('[data-disp-section],[data-disp-tense],[data-disp-action]');
            if (!t) return;
            ev.stopPropagation();
            if (!pendingDisplay) pendingDisplay = { sections: [...displayPrefs.sections], tenses: [...displayPrefs.tenses] };

            if (t.hasAttribute('data-disp-section')) {
                const key = t.getAttribute('data-disp-section');
                const i = pendingDisplay.sections.indexOf(key);
                if (i >= 0) pendingDisplay.sections.splice(i, 1); else pendingDisplay.sections.push(key);
            } else if (t.hasAttribute('data-disp-tense')) {
                if (t.disabled) return;
                const key = t.getAttribute('data-disp-tense');
                const i = pendingDisplay.tenses.indexOf(key);
                if (i >= 0) pendingDisplay.tenses.splice(i, 1); else pendingDisplay.tenses.push(key);
            } else if (t.getAttribute('data-disp-action') === 'all') {
                if (pendingDisplay.sections.length === 0) {
                    pendingDisplay.sections = [...DEFAULT_DISPLAY.sections];
                    pendingDisplay.tenses = [...DEFAULT_DISPLAY.tenses];
                } else { pendingDisplay.sections = []; }
            } else if (t.getAttribute('data-disp-action') === 'reset') {
                pendingDisplay = { sections: [...DEFAULT_DISPLAY.sections], tenses: [...DEFAULT_DISPLAY.tenses] };
            } else if (t.getAttribute('data-disp-action') === 'apply') {
                // ⭐ [확인] — 이때 비로소 실제 반영 + 저장. 카드 펼침 상태 유지.
                if (pendingDisplay) {
                    displayPrefs = { sections: [...pendingDisplay.sections], tenses: [...pendingDisplay.tenses] };
                    saveDisplayPrefs();
                }
                closeDisplayPanel();
                renderWordList();
                if (typeof restoreExpandedCards === 'function') restoreExpandedCards();
                return;
            }
            renderDisplayPanel(); // 임시본 기준으로 패널만 다시 그림 (목록은 안 건드림)
        }
        // 패널에 리스너 한 번만 부착
        (function attachDisplayPanelListener() {
            function bind() {
                const panel = document.getElementById('display-panel');
                if (panel && !panel._dispBound) { panel.addEventListener('click', _displayPanelClick); panel._dispBound = true; }
            }
            if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bind);
            else bind();
            setTimeout(bind, 500); // 안전망
        })();

        // [냐냐 PATCH-6배치] 카드 안의 동사 변형표 — 등록된 시제 중 "설정에서 켠 시제"만 전부 표시
        function buildCardConjHtml(w) {
            const irrByTense = w.irregularByTense || {};
            const vcByTense = w.verbClassByTense || {};

            // [냐냐 요청] 등록된 시제 + 자동 생성되는 시제(현재진행)를 등록 폼 순서대로
            const keys = listTenseKeys(w).filter(k => isTenseOn(k));
            if (keys.length === 0) return '';

            const labelOf = (k) => { const o = TENSE_TYPE_OPTIONS.find(t => t.key === k); return o ? o.label : k; };

            return keys.map(k => {
                const c = getTenseConj(w, k);
                if (!hasConjValues(c)) return '';
                const rawIrr = irrByTense[k] || ((k === 'presente') ? (w.irregularType || '') : '');
                const rawClass = vcByTense[k] || ((rawIrr && rawIrr !== 'none') ? 'irregular' : (k === 'presente' ? (w.verbClass || 'regular') : 'regular'));
                // 적혀 있는 게 불규칙이어도 형태가 규칙형이면 규칙으로 본다 (resolveTenseIrregularity 주석 참고)
                const resolved = resolveTenseIrregularity(w, k, rawClass, rawIrr);
                const irrType = resolved.irrType;
                const verbClass = resolved.verbClass;
                // 갈래 이름이 '불규칙' 자체면 '불규칙(불규칙)' 이 되니 괄호를 뺀다
                const clsText = (verbClass === 'regular' || !irrType || irrType === 'none') ? '규칙'
                    : (irrType === '불규칙' ? '불규칙' : `불규칙(${irrType})`);

                // [냐냐 지적] 1칸짜리 시제(현재분사·과거분사)는 불규칙이어도 파란색이 안 붙고 있었다.
                //   6인칭 시제는 '어느 인칭이 불규칙인가' 를 가리지만, 1칸은 그 한 칸이 곧 불규칙이다.
                const singleIrr = !(verbClass === 'regular' || !irrType || irrType === 'none');
                const body = (c.form && !c.yo)
                    ? `<div class="text-center py-1"><span class="text-sm font-black ${singleIrr ? 'text-blue-600' : 'text-slate-800'}">${escapeHtml(c.form)}</span></div>`
                    : `<div class="grid grid-cols-3 gap-1.5 text-center text-[10px]">
                            ${getConjugationCellMarkup('yo', c.yo, verbClass, irrType)}
                            ${getConjugationCellMarkup('tú', c.tu, verbClass, irrType)}
                            ${getConjugationCellMarkup('él', c.el, verbClass, irrType)}
                            ${getConjugationCellMarkup('nos', c.nos, verbClass, irrType)}
                            ${getConjugationCellMarkup('vos', c.vos, verbClass, irrType)}
                            ${getConjugationCellMarkup('ellos', c.ellos, verbClass, irrType)}
                        </div>`;

                return `
                <div class="bg-slate-50/80 rounded-2xl p-2.5 border border-slate-100 space-y-1">
                    <div class="flex items-center justify-between">
                        <span class="block text-[9px] font-bold text-indigo-500 tracking-wider uppercase">
                            ${escapeHtml(labelOf(k))} <span class="text-indigo-600 font-extrabold ml-1">(${escapeHtml(clsText)})</span>
                        </span>
                    </div>
                    ${body}
                </div>`;
            }).filter(Boolean).join('<div class="h-2"></div>');
        }

        function toggleFilterPos(btn) {
            const pos = btn.dataset.pos;
            const i = pendingFilterPos.indexOf(pos);
            if (i >= 0) pendingFilterPos.splice(i, 1);
            else pendingFilterPos.push(pos);
            styleFilterPill(btn, i < 0);
            updatePosAllBtnLabel();
        }
        // [냐냐 PATCH] 품사 전체 선택/해제 토글
        function toggleAllFilterPos() {
            const allOn = pendingFilterPos.length >= ALL_POS_LIST.length;
            pendingFilterPos = allOn ? [] : [...ALL_POS_LIST];
            document.querySelectorAll('.filter-pos-btn').forEach(b => styleFilterPill(b, pendingFilterPos.includes(b.dataset.pos)));
            updatePosAllBtnLabel();
        }
        function updatePosAllBtnLabel() {
            const btn = document.getElementById('filter-pos-all-btn');
            if (btn) btn.innerText = (pendingFilterPos.length >= ALL_POS_LIST.length) ? '전체 해제' : '전체 선택';
        }
        function setFilterMastery(btn) {
            pendingFilterMastery = btn.dataset.mastery;
            document.querySelectorAll('.filter-mastery-btn').forEach(b => styleFilterPill(b, b === btn));
        }
        function setFilterWeak(btn) {
            pendingFilterWeak = btn.dataset.weak;
            document.querySelectorAll('.filter-weak-btn').forEach(b => styleFilterPill(b, b === btn));
        }
        function setFilterSort(btn) {
            const key = btn.dataset.sortkey;
            // 이미 선택된 기준을 또 누르면 → 오름/내림 전환. 아니면 그 기준의 기본 방향으로.
            if (SORT_KEY_OF[pendingFilterSort] === key) {
                pendingFilterSort = SORT_FLIP_OF[pendingFilterSort];
            } else {
                pendingFilterSort = SORT_DEFAULT_OF[key];
            }
            renderSortButtons();
        }
        // 정렬 버튼 3개의 라벨(↓↑)과 활성 상태를 다시 그림
        function renderSortButtons() {
            const activeKey = SORT_KEY_OF[pendingFilterSort];
            document.querySelectorAll('.filter-sort-btn').forEach(b => {
                const key = b.dataset.sortkey;
                const on = (key === activeKey);
                b.innerText = on
                    ? SORT_BTN_LABEL[pendingFilterSort]
                    : (key === 'reg' ? '등록순' : (key === 'score' ? '점수순' : 'A→Z'));
                styleFilterPill(b, on);
            });
        }
        function styleFilterPill(btn, on) {
            if (on) {
                btn.className = btn.className.replace(/border-slate-200 bg-slate-50 text-slate-500/, 'border-violet-500 bg-violet-50 text-violet-600');
            } else {
                btn.className = btn.className.replace(/border-violet-500 bg-violet-50 text-violet-600/, 'border-slate-200 bg-slate-50 text-slate-500');
            }
        }

        // 패널 열 때 현재 '적용된' 값으로 임시상태 초기화 (최근 선택값 유지)
        function syncFilterPanelUI() {
            pendingFilterPos = activeFilterPos.length === 0 ? [...ALL_POS_LIST] : [...activeFilterPos];
            pendingFilterDele = activeFilterDele.length === 0 ? [...ALL_DELE_LIST] : [...activeFilterDele];
            document.querySelectorAll('.filter-dele-btn').forEach(b => styleFilterPill(b, pendingFilterDele.includes(b.dataset.deleLv)));
            updateDeleAllBtnLabel();
            if (typeof renderDeleMissingNote === 'function') renderDeleMissingNote('filter-dele-note', 'vocab');
            pendingFilterMastery = activeFilterMastery;
            pendingFilterWeak = activeFilterWeak;
            pendingFilterSort = activeFilterSort;
            document.querySelectorAll('.filter-pos-btn').forEach(b => styleFilterPill(b, pendingFilterPos.includes(b.dataset.pos)));
            document.querySelectorAll('.filter-mastery-btn').forEach(b => styleFilterPill(b, b.dataset.mastery === pendingFilterMastery));
            document.querySelectorAll('.filter-weak-btn').forEach(b => styleFilterPill(b, b.dataset.weak === pendingFilterWeak));
            renderSortButtons(); // [0배치] 정렬 버튼 3종 (방향 화살표 포함)
            updatePosAllBtnLabel();
        }

        function applyFilters() {
            activeFilterPos = (pendingFilterPos.length === 0 || pendingFilterPos.length === ALL_POS_LIST.length) ? [] : [...pendingFilterPos];
            activeFilterMastery = pendingFilterMastery;
            activeFilterWeak = pendingFilterWeak;
            activeFilterSort = pendingFilterSort;
            activeFilterDele = (pendingFilterDele.length === 0 || pendingFilterDele.length === ALL_DELE_LIST.length) ? [] : [...pendingFilterDele];
            const masterySel = document.getElementById('mastery-filter-select');
            const weakSel = document.getElementById('weak-filter-select');
            const sortSel = document.getElementById('sort-select');
            if (masterySel) masterySel.value = activeFilterMastery;
            if (weakSel) weakSel.value = activeFilterWeak;
            if (sortSel) sortSel.value = activeFilterSort;
            todayWrongFilterActive = false;
            currentPage = 1; // [냐냐 PATCH-페이지네이션] 필터 바꾸면 1페이지로
            saveFilterPrefs();
            closeFilterPanel();
            renderWordList();
        }
        function resetFilters() {
            pendingFilterPos = [...ALL_POS_LIST];
            pendingFilterMastery = 'not-mastered';
            pendingFilterWeak = 'all';
            pendingFilterSort = 'recent';
            pendingFilterDele = [...ALL_DELE_LIST];
            activeFilterDele = [];
            // [냐냐 PATCH] 활성 필터도 기본값으로 적용하고, 목록도 갱신 (단 패널은 열어둬서 확인 가능)
            activeFilterPos = [];
            activeFilterMastery = 'not-mastered';
            activeFilterWeak = 'all';
            activeFilterSort = 'recent';
            currentPage = 1; // [냐냐 PATCH-페이지네이션] 필터 초기화 시 1페이지로
            syncFilterPanelUI();
            saveFilterPrefs();
            renderWordList();
        }

        // [냐냐 PATCH] 현재 필터/정렬 한 줄 요약
        //   [냐냐 요청] 필터가 걸려 있으면 버튼 색을 바꾼다 — 단어장·관용구 사전이 같이 쓴다
        function syncFilterBtnColor() {
            const hasActiveFilter = activeFilterPos.length > 0 || activeFilterMastery !== 'not-mastered'
                || activeFilterWeak !== 'all' || activeFilterDele.length > 0 || activeFilterSort !== 'recent';
            const ON = "w-10 h-10 bg-violet-100 hover:bg-violet-200 rounded-xl border border-violet-400 text-sm text-violet-700 transition-all flex items-center justify-center";
            const OFF = "w-10 h-10 bg-slate-50 hover:bg-slate-100 rounded-xl border border-slate-200 text-sm text-slate-600 transition-all flex items-center justify-center";
            const fBtn = document.getElementById('filter-panel-btn');
            if (fBtn) fBtn.className = hasActiveFilter ? ON : OFF;
        }

        function renderFilterSummary() {
            const box = document.getElementById('filter-summary');
            if (!box) return;
            const chips = [];
            // 품사
            if (typeof vocabMode !== 'undefined' && vocabMode === 'idiom') chips.push('📘 관용구 사전');
            if (activeFilterPos.length > 0 && activeFilterPos.length < ALL_POS_LIST.length) {
                //   관용구 사전에서는 주인 단어의 품사로 거른다
                chips.push((vocabMode === 'idiom' ? '원단어 ' : '') + activeFilterPos.map(p => POS_LABELS[p] || p).join('·'));
            }
            // 마스터 상태 (기본 미마스터가 아닐 때만 표시... 은 아니고 항상 상태 보여주되 '전체'는 생략)
            if (activeFilterDele.length) chips.push('DELE ' + activeFilterDele.join('·'));
            if (activeFilterMastery !== 'all') chips.push(MASTERY_LABELS[activeFilterMastery]);
            // 약점 (전체가 아니면)
            if (activeFilterWeak !== 'all') chips.push(WEAK_LABELS[activeFilterWeak]);
            // 정렬은 항상 표시
            const sortLabel = SORT_LABELS[activeFilterSort] || activeFilterSort;

            const filterPart = chips.length > 0
                ? chips.map(c => `<span class="bg-violet-50 text-violet-600 font-bold px-2 py-0.5 rounded-full">${c}</span>`).join('')
                : `<span class="text-slate-400">전체 단어</span>`;
            box.innerHTML = `<i class="fa-solid fa-filter text-[9px]"></i>${filterPart}<span class="text-slate-300">·</span><span class="text-slate-500">${sortLabel}</span>`;
        }
        function closeFilterPanel() {
            document.getElementById('filter-panel').classList.add('hidden');
        }

        function toggleFilterPanel() {
            const panel = document.getElementById('filter-panel');
            const willOpen = panel.classList.contains('hidden');
            closeDisplayPanel(); // [6배치] 두 패널이 동시에 열리지 않게
            panel.classList.toggle('hidden');
            if (willOpen) syncFilterPanelUI();
        }

        // [냐냐 요청] 검색: 타이핑 중엔 렌더 안 함(렉 방지). 엔터 눌러야 검색.
        //   단, 검색창을 완전히 비우면 자동으로 전체 목록 복귀.
        function handleSearchInput() {
            const val = document.getElementById('search-bar').value;
            document.getElementById('search-clear-btn').classList.toggle('hidden', !val);
            if (val.trim()) todayWrongFilterActive = false;
            // 완전히 비우면 즉시 전체 복귀 (엔터 불필요)
            if (!val.trim()) {
                currentPage = 1;
                renderWordList();
            }
        }

        // [냐냐 요청] 엔터로 검색 실행
        function runSearch() {
            currentPage = 1;
            renderWordList();
        }

        function clearSearch() {
            const bar = document.getElementById('search-bar');
            bar.value = '';
            document.getElementById('search-clear-btn').classList.add('hidden');
            bar.focus();
            currentPage = 1; // [냐냐 PATCH-페이지네이션] 검색 지우면 1페이지부터
            renderWordList();
        }

        let wordListExpandedAll = false; // [냐냐 PATCH] 단어 카드 전체 펼침 상태 (기본 접힘)

        // [냐냐 PATCH-페이지네이션] 성능: 단어 850개+ 대응. 한 페이지에 50개씩만 렌더.
        //   currentPage는 일반 변수 → 메뉴 이동 시 유지, 새로고침 시 1로 리셋 (localStorage 저장 안 함)
        const WORDS_PER_PAGE = 12;
        let currentPage = 1;

        // ============================================================
        // [냐냐 요청] 쓰기 연습 — 지금 보고 있는 단어장 목록으로 스페인어를 2번씩 따라 쓴다.
        //   · 목록은 랜덤 순서 (같은 단어만 반복해서 만나지 않도록)
        //   · 정답을 보면서 그대로 입력 (철자·악센트를 손에 익히는 교정 연습)
        //   · 점수는 변하지 않음. 페이지 이동 없이 세션 안에서 끝까지 진행
        // ============================================================
        const WRITE_PRACTICE_TIMES = 2;
        let lastFilteredWords = [];
        let writePracticeState = null;

        function updateWritePracticeBtn() {
            const btn = document.getElementById('write-practice-btn');
            if (!btn) return;
            const n = lastFilteredWords.length;
            const cnt = document.getElementById('write-practice-count');
            if (cnt) cnt.innerText = n + '개';
            btn.disabled = n === 0;
            btn.classList.toggle('opacity-40', n === 0);
            btn.classList.toggle('cursor-not-allowed', n === 0);
        }

        // ============================================================
        // [냐냐 요청] 복습 탭 '쓰기' 설정 — 개수 / 범위 (단어만, 가볍게)
        // ============================================================
        //   [냐냐 요청] 기본 10 → 20. 1바퀴가 주관식이라 예전 개수로는 너무 짧다.
        //   [냐냐 확인] 2026-09-21 에 1 로 내렸다가 다시 20 — 그때 말씀하신 건
        //   오늘의 복습 묶음(todayReviewBatch) 여서 여긴 원래대로 둔다.
        const WRITE_COUNT_DEFAULT = 20;
        let writeCount = WRITE_COUNT_DEFAULT;

        // [냐냐 요청] 쓰기 복습에 관용구를 섞는다.
        //   단어 빈칸이 무거워서 잘 안 쓰게 되고, 그러면 관용구를 틀려도 다시 만날 일이 없었다.
        //   퀴즈처럼 비율로 섞되 기본은 0 — 지금까지처럼 단어 뜻만 나온다.
        //   [냐냐 요청] 막대(슬라이더)보다 고르는 게 낫다. 세 갈래로 나눈다.
        //     word  — 단어 뜻만 (기본, 지금까지와 같음)
        //     idiom — 관용구만
        //     mix   — 섞어서. 이때만 비율(idiom %)을 쓴다
        const WRITE_MIX_MIN = 10, WRITE_MIX_MAX = 90;   // 섞기 비율이 갈 수 있는 범위
        const WRITE_MIX_DEFAULT = { mode: 'word', idiom: 50 };
        let writeMix = { ...WRITE_MIX_DEFAULT };
        // 실제로 문제를 뽑을 때 쓰는 관용구 비율
        function writeIdiomPct() {
            if (writeMix.mode === 'idiom') return 100;
            if (writeMix.mode === 'mix') return Math.max(0, Math.min(100, writeMix.idiom || 0));
            return 0;
        }
        function loadWriteMix() {
            try { const r = localStorage.getItem('nyanya_write_mix'); if (r) writeMix = { ...WRITE_MIX_DEFAULT, ...JSON.parse(r) }; } catch (e) {}
            // 슬라이더가 막대였던 시절 값(0·100)이 남아 있으면 '섞어서' 가 한쪽으로 쏠린다.
            //   0/100 은 이제 '단어만'·'관용구만' 이 맡으므로 섞기 비율은 그 사이로 되돌린다.
            if (!(writeMix.idiom >= WRITE_MIX_MIN && writeMix.idiom <= WRITE_MIX_MAX)) writeMix.idiom = 50;
            if (writeMix.mode !== 'idiom' && writeMix.mode !== 'mix') writeMix.mode = 'word';
        }
        function saveWriteMix() {
            try { localStorage.setItem('nyanya_write_mix', JSON.stringify(writeMix)); } catch (e) {}
        }
        function setWriteMixMode(mode) {
            writeMix.mode = (mode === 'idiom' || mode === 'mix') ? mode : 'word';
            saveWriteMix();
            renderWriteMix();
        }
        function setWriteMix(v) {
            writeMix.idiom = Math.max(WRITE_MIX_MIN, Math.min(WRITE_MIX_MAX, parseInt(v, 10) || 50));
            saveWriteMix();
            renderWriteMix();
        }
        // [냐냐 요청] 슬라이더를 잡고 미는 게 번거로워서, 퍼센트 숫자를 눌러 0 → 50 → 100 으로
        //   돌린다. 중간 값(30 등)에서 누르면 그보다 큰 첫 단계로 간다. 슬라이더도 그대로 쓴다.
        //   0%·100% 는 이제 '단어만'·'관용구만' 이 맡으므로, 섞기 비율은 그 사이만 돈다.
        const WRITE_MIX_STEPS = [25, 50, 75];
        function cycleWriteMix() {
            const cur = writeMix.idiom || 0;
            const next = WRITE_MIX_STEPS.find(v => v > cur);
            setWriteMix(next === undefined ? WRITE_MIX_STEPS[0] : next);
        }

        function renderWriteMix() {
            renderWriteResume();
            // 고른 갈래에 표시
            document.querySelectorAll('.write-mix-btn').forEach(b => {
                const on = b.dataset.writeMix === writeMix.mode;
                b.classList.toggle('border-violet-500', on);
                b.classList.toggle('bg-violet-50', on);
                b.classList.toggle('text-violet-700', on);
                b.classList.toggle('border-slate-200', !on);
                b.classList.toggle('text-slate-600', !on);
            });
            // 비율 줄은 '섞어서' 일 때만
            const row = document.getElementById('write-mix-ratio');
            if (row) row.classList.toggle('hidden', writeMix.mode !== 'mix');

            const val = document.getElementById('write-mix-idiom');
            const lab = document.getElementById('write-mix-idiom-label');
            const wordLab = document.getElementById('write-mix-word-label');
            if (val && val.value !== String(writeMix.idiom)) val.value = writeMix.idiom;
            if (lab) lab.innerText = writeMix.idiom + '%';
            if (wordLab) wordLab.innerText = (100 - writeMix.idiom) + '%';

            // [냐냐 요청] 개수 안내는 여기 한 줄로 모은다 (범위 밑에도 따로 적어서 숫자가 어긋나 보였다).
            //   단어는 고른 범위 안의 개수, 관용구는 실제로 나올 수 있는 표현의 개수다.
            const hint = document.getElementById('write-mix-hint');
            if (hint) {
                //   [냐냐 요청] 범위에 없으면 '해당 ~이 없어서 전체에서 나와요' (writeEffectivePools)
                const P = writeEffectivePools();
                const n = P.idioms.length, wordN = P.words.length;
                const fbNote = [P.wordsFallback ? '단어' : '', P.idiomsFallback ? '관용구' : ''].filter(Boolean);
                hint.innerText = writeMix.mode === 'word'
                        ? (!wordN ? '등록된 단어가 없어요'
                            : (P.wordsFallback ? `해당 단어가 없어서 전체 ${wordN}개에서 나와요` : `단어 ${wordN}개에서 나와요`))
                    : (P.noIdiomsAtAll ? '등록된 관용구가 없어서 단어만 나와요'
                    : (writeMix.mode === 'idiom'
                        ? (P.idiomsFallback ? `해당 관용구가 없어서 전체 ${n}개에서 나와요` : `관용구 ${n}개에서 나와요`)
                    //   [냐냐 요청] 섞어서는 총 개수를 먼저 적고 내역은 괄호로 묶는다
                        : `${fbNote.length ? `해당 ${fbNote.join('·')}가 없어서 ${fbNote.join('·')}는 전체에서 나와요 · ` : ''}${wordN + n}개를 섞어서 내요 (단어 ${wordN} · 관용구 ${n})`));
            }
            //   시험 범위면 위 안내를 시험 안내로 덮는다 — 그래서 여기서 같이 그린다
            if (typeof renderWriteExamUi === 'function') renderWriteExamUi();
        }
        //   [냐냐 지적] 전체 개수를 적어서, 범위를 좁혀도 관용구는 그대로인 것처럼 보였다.
        //   지금 고른 범위 안에서 실제로 나올 수 있는 표현만 센다.
        // ============================================================
        // [냐냐 지적] 관용구 문제의 범위를 표현 제 등급으로 가른다 (2026-09-17).
        //   예전엔 '약점·마스터·안 외운·졸업' 범위를 고르면 **그 범위의 단어** 에 달린 관용구가 나왔다.
        //   관용구가 제 점수를 갖게 된 뒤로는 틀린 기준이다 — 약점 단어에 달렸다고 그 표현이 약점은 아니다.
        //   이제 단어장 전체의 표현을 놓고, 표현 하나하나의 등급·곡선으로 거른다.
        //   ('안 만난' 은 원래도 표현 단위로 봤다 — 같은 틀로 합친다)
        // ============================================================
        function idiomEntryInWriteScope(w, it) {
            const id = w.id, text = it.idiom;
            const grade = (typeof getIdiomGrade === 'function') ? getIdiomGrade(id, text) : 'normal';
            const mastered = (grade === 'mastered' || grade === 'perfect');
            switch (writeScope) {
                case 'untouched':
                    return (typeof isUntouchedIdiom === 'function') ? isUntouchedIdiom(id, text) : true;
                case 'mastered':     return mastered;
                case 'not-mastered': {
                    //   [냐냐 요청] 단어와 같이 곡선 안의 표현은 뺀다 (2026-09-28)
                    if (mastered) return false;
                    const key = (typeof idiomKey === 'function') ? idiomKey(id, text) : null;
                    const rec = key ? (idiomReview || {})[key] : null;
                    return !(rec && rec.lastWrongDate && (rec.stage || 0) < REVIEW_INTERVALS.length);
                }
                case 'all': {
                    //   [냐냐 결정] '전체' 도 곡선 안의 표현은 뺀다 (2026-10-31) — 단어와 같이
                    const key = (typeof idiomKey === 'function') ? idiomKey(id, text) : null;
                    const rec = key ? (idiomReview || {})[key] : null;
                    return !(rec && rec.lastWrongDate && (rec.stage || 0) < REVIEW_INTERVALS.length);
                }
                case 'graduated': {
                    const key = (typeof idiomKey === 'function') ? idiomKey(id, text) : null;
                    const rec = key ? (idiomReview || {})[key] : null;
                    return !!(rec && rec.lastWrongDate && (rec.stage || 0) >= REVIEW_INTERVALS.length);
                }
                default: return true;
            }
        }
        function writeScopeIdiomEntries() {
            const entries = [];
            (vocabulary || []).forEach(w => wordIdiomList(w).forEach(it => {
                if (idiomEntryInWriteScope(w, it)) entries.push({ w, it });
            }));
            return entries;
        }
        function countIdiomEntries() {
            return writeScopeIdiomEntries().length;
        }
        // ============================================================
        // [냐냐 요청] 고른 범위에 그 갈래가 하나도 없으면 **그 갈래 전체** 에서 낸다 (2026-09-17).
        //   예전엔 '관용구만 + 마스터' 처럼 해당 표현이 0개면 '관용구가 없어서 단어만 나와요' 하고
        //   엉뚱하게 단어로 넘어갔다. 이제 갈래는 지킨다 — 관용구는 관용구 전체에서,
        //   단어는 단어 전체에서, 섞어서는 각자 그렇게 채운 뒤 비율대로.
        //   ⚠️ 관용구가 아예 하나도 등록돼 있지 않을 때만 단어로 넘어간다 (낼 게 없으니까).
        // ============================================================
        function writeEffectivePools() {
            const mode = writeMix.mode;
            const scopedWords = ((typeof getWriteScopePool === 'function') ? getWriteScopePool() : (vocabulary || [])).filter(w => w && w.word);
            const scopedIdioms = writeScopeIdiomEntries();
            const allWords = (vocabulary || []).filter(w => w && w.word);
            const allIdioms = [];
            (vocabulary || []).forEach(w => wordIdiomList(w).forEach(it => allIdioms.push({ w, it })));
            const needWords = mode !== 'idiom';
            const needIdioms = mode !== 'word';
            const wordsFallback = needWords && !scopedWords.length && allWords.length > 0;
            const idiomsFallback = needIdioms && !scopedIdioms.length && allIdioms.length > 0;
            return {
                words: wordsFallback ? allWords : scopedWords,
                idioms: idiomsFallback ? allIdioms : scopedIdioms,
                wordsFallback, idiomsFallback,
                noIdiomsAtAll: allIdioms.length === 0
            };
        }

        // 단어 하나가 가진 관용구 목록 (예전 단일 필드 형태도 받아준다)
        // [냐냐 요청] 관용구도 소리내 들어본다. 표현은 통으로 들어야 입에 붙는다.
        //   따옴표가 섞여도 onclick 이 안 깨지게 인덱스가 아니라 escape 한 글자를 넘긴다.
        function speakIdiom(text) {
            if (typeof speakSpanishVoice === 'function') speakSpanishVoice(String(text || ''), 0.9);
        }
        function idiomSpeakerHtml(idiomText) {
            const safe = escapeHtml(String(idiomText || '')).replace(/'/g, '&#39;').replace(/"/g, '&quot;');
            return `<button type="button" onclick="event.stopPropagation(); speakIdiom(this.dataset.t)" data-t="${safe}" title="발음 듣기" class="shrink-0 w-5 h-5 rounded-full text-slate-400 hover:text-violet-600 hover:bg-violet-50 text-[10px] transition-colors"><i class="fa-solid fa-volume-high"></i></button>`;
        }

        function wordIdiomList(w) {
            if (!w) return [];
            const arr = Array.isArray(w.idioms) ? w.idioms : (w.idiom ? [{ idiom: w.idiom, idiomMeaning: w.idiomMeaning || '' }] : []);
            return arr.filter(x => x && String(x.idiom || '').trim() && String(x.idiomMeaning || '').trim());
        }

        // ============================================================
        // [냐냐 요청] 관용구 하나를 두 단어에 같이 둔다 (2026-10-02).
        //   batir el récord 를 el récord 에도, batir 에도 보이게. 표시는 따로 없이 그냥 둘 다에 나온다.
        //   · 관용구는 한 단어(주인) 밑에만 있고, 같이 보일 단어 id 를 it.alsoUnder 에 적는다.
        //     기록 키('주인id::번호')가 하나라 점수·곡선은 저절로 같이 쓴다.
        //   · 복습·퀴즈·첨삭·개수는 wordIdiomList(주인 것만)를 그대로 써서 **한 번만** 센다.
        //     두 단어에 다 보이게 하는 건 화면(카드·보기 창·편집 창·관용구 사전)뿐이다.
        //   · 주인에서 지우거나 주인 단어를 지우면 같이 걸린 단어로 넘어간다 (기록도 따라간다).
        // ============================================================
        function linkedIdiomsOf(w) {
            if (!w) return [];
            const out = [];
            (vocabulary || []).forEach(o => {
                if (o === w) return;
                wordIdiomList(o).forEach(it => {
                    if (Array.isArray(it.alsoUnder) && it.alsoUnder.indexOf(w.id) >= 0) out.push({ owner: o, it });
                });
            });
            return out;
        }
        //   화면용 — 내 관용구 + 같이 걸린 관용구 ({ owner, it }, 점수는 owner.id 로 본다)
        function wordIdiomDisplayList(w) {
            return wordIdiomList(w).map(it => ({ owner: w, it })).concat(linkedIdiomsOf(w));
        }
        //   이 관용구가 보이는 단어들 (주인 먼저)
        function idiomShownWords(owner, it) {
            const ids = Array.isArray(it.alsoUnder) ? it.alsoUnder : [];
            return [owner].concat(ids.map(id => (vocabulary || []).find(v => v.id === id)).filter(v => v && v !== owner));
        }
        //   주인에서 빠지는 관용구 — 같이 걸린 단어가 남아 있으면 그쪽으로 넘긴다. 넘겼으면 true
        function handOverIdiom(fromW, it, skipIds) {
            const skip = skipIds || [];
            const ids = (Array.isArray(it.alsoUnder) ? it.alsoUnder : []).filter(id => id !== fromW.id && skip.indexOf(id) < 0);
            const to = ids.map(id => (vocabulary || []).find(v => v.id === id)).find(Boolean);
            if (!to) return false;
            const moved = Object.assign({}, it);
            const rest = ids.filter(id => id !== to.id);
            if (rest.length) moved.alsoUnder = rest; else delete moved.alsoUnder;
            if (!Array.isArray(to.idioms)) to.idioms = [];
            to.idioms.push(moved);
            s3('word', to);
            if (typeof moveIdiomRecords === 'function') moveIdiomRecords(fromW.id, it, to.id);
            return true;
        }
        //   단어를 지우기 전에 — 내 관용구 중 같이 걸린 것은 넘기고, 남의 관용구에 걸린 내 id 는 뗀다
        function releaseWordIdioms(w) {
            if (!w) return;
            wordIdiomList(w).forEach(it => handOverIdiom(w, it));
            linkedIdiomsOf(w).forEach(({ owner, it }) => {
                s3('word', owner);
                it.alsoUnder = it.alsoUnder.filter(id => id !== w.id);
                if (!it.alsoUnder.length) delete it.alsoUnder;
            });
        }

        // [냐냐 요청] 관용구 문제는 '단어의 복제본'으로 만든다.
        //   word/meaning 만 관용구 것으로 갈아끼우면 채점·점수·결과 표시가 지금 코드 그대로 돈다.
        //   id 가 원래 단어와 같으므로 점수는 그 단어에 붙는다 (요청대로 단어와 똑같이 반영).
        function makeWriteIdiomTask(w, idiom) {
            return Object.assign({}, w, {
                word: String(idiom.idiom).trim(),
                meaning: String(idiom.idiomMeaning || '').trim() || w.meaning,
                pos: 'phrase',
                _idiomOf: w,          // 등급 변화는 원래 단어 기준으로 봐야 한다
                _isIdiomTask: true
            });
        }

        //   [냐냐 지적] 관용구 과제의 등급 변화는 그 표현 것으로 재야 한다 (2026-09-15).
        //   예전엔 원단어 등급을 쟀다 — 관용구가 제 점수를 갖기 전에 쓰던 코드다. 그래서
        //   표현이 약점이 되어도 결과 화면이 조용했고, 대신 점수가 안 움직인 원단어를 짚었다.
        function withTaskGradeShift(w, apply) {
            if (w && w._isIdiomTask && w._idiomOf && typeof getIdiomGrade === 'function') {
                const id = w._idiomOf.id, text = w.word;
                const before = getIdiomGrade(id, text);
                apply();
                return { gradeBefore: before, gradeAfter: getIdiomGrade(id, text) };
            }
            //   복제본이면 점수가 안 따라온다 — 단어장의 그 단어를 id 로 찾아 잰다
            const real = (w && (vocabulary || []).find(v => v.id === w.id)) || (w && (w._idiomOf || w._conjOf)) || w;
            return withGradeShift(real, apply);
        }

        // [냐냐 요청] 동사는 원형이 아니라 활용형으로 묻는다 (2026-09-02).
        //   원형은 활용형을 쓰려면 어차피 알아야 하니, 활용형으로 물으면 둘 다 시험된다.
        //   ⚠️ 시제를 먼저 고르고 그 안에서 인칭을 고른다. 칸을 통째로 섞으면 현재시제가
        //      6칸이라 1칸짜리 분사보다 여섯 배 자주 나온다.
        // [냐냐 요청] 어느 시제로 물어볼지 고를 수 있게 한다 (2026-09-08).
        //   처음엔 등록된 시제가 다 켜진 채로 시작하고, 빼고 싶은 것만 냐냐님이 끈다.
        //   고른 것은 저장·동기화에 같이 실어서 폰에서도 같은 설정이 따라온다 (saveToStorage 의 짐).
        //   ⚠️ 고른 시제가 그 동사에 안 채워져 있으면 그 동사는 원형으로 묻는다 (pickConjSlot 이 null).
        //   ⚠️ 다 빼면 동사도 원형으로 물어본다 — 그것도 고를 만한 값이라 막지 않는다.
        const WRITE_TENSES_KEY = 'nyanya_write_tenses';
        let writeTenses = null;   // null = 아직 안 정함 (ensureWriteTenses 가 채운다)

        //   지금 단어장에 활용이 채워져 있는 시제들
        function writeLiveTenseKeys() {
            const opts = (typeof TENSE_TYPE_OPTIONS !== 'undefined') ? TENSE_TYPE_OPTIONS : [];
            return opts.map(o => o.key).filter(k => writeVerbsFor(k));
        }
        function ensureWriteTenses() {
            if (writeTenses) return writeTenses;
            //   이 기기에만 적어뒀던 예전 값이 있으면 한 번 받아온다 (그 뒤로는 동기화 쪽이 임자)
            try {
                const raw = localStorage.getItem(WRITE_TENSES_KEY);
                if (raw) {
                    const v = JSON.parse(raw);
                    if (Array.isArray(v)) {
                        writeTenses = v.filter(x => typeof x === 'string');
                        localStorage.removeItem(WRITE_TENSES_KEY);
                        saveWriteTenses();
                        return writeTenses;
                    }
                }
            } catch (e) {}
            writeTenses = writeLiveTenseKeys();   // 처음 열면 전체
            return writeTenses;
        }
        function saveWriteTenses() {
            if (typeof s3 === 'function') s3('misc', 'writeTenses');   // [v3] 고른 시제가 새 저장소에 안 실려서 다시 열면 부정과거만 남았다 (10/26)
            if (typeof saveToStorage === 'function') { try { saveToStorage(); } catch (e) {} }
        }

        function pickConjSlot(w) {
            const picked = ensureWriteTenses();
            const opts = (typeof TENSE_TYPE_OPTIONS !== 'undefined') ? TENSE_TYPE_OPTIONS : [];
            const tenses = opts.map(o => o.key).filter(t => {
                if (picked.indexOf(t) < 0) return false;
                const c = (typeof getTenseConj === 'function') ? getTenseConj(w, t) : null;
                return c && (typeof hasConjValues === 'function' ? hasConjValues(c) : false);
            });
            if (!tenses.length) return null;
            const tense = tenses[Math.floor(Math.random() * tenses.length)];
            const c = getTenseConj(w, tense);
            // 화면에 뜨는 이름이라 짧게 — '현재분사 (gerundio · 1칸)' 은 문제 앞에 붙이기엔 길다
            const SHORT = { gerundio: '현재분사', participio: '과거분사' };
            const label = SHORT[tense] || (opts.find(o => o.key === tense) || {}).label || tense;
            if (typeof isSingleTense === 'function' && isSingleTense(tense)) {
                const form = String(c.form || '').trim();
                return form ? { tense, tenseLabel: label, person: 'form', personLabel: '', form } : null;
            }
            //   [냐냐 요청] 인칭은 '1인칭 단수' 처럼 적는다 (2026-09-17). 예전엔 yo · tú · él/ella 로 적었다.
            //   대명사는 AI 채점에 넘길 때만 같이 붙인다 (personPronoun).
            const persons = [
                ['yo', '1인칭 단수', 'yo'], ['tu', '2인칭 단수', 'tú'], ['el', '3인칭 단수', 'él/ella'],
                ['nos', '1인칭 복수', 'nosotros'], ['vos', '2인칭 복수', 'vosotros'], ['ellos', '3인칭 복수', 'ellos/ellas']
            ].filter(([k]) => String(c[k] || '').trim());
            if (!persons.length) return null;
            const [pk, plabel, pron] = persons[Math.floor(Math.random() * persons.length)];
            return { tense, tenseLabel: label, person: pk, personLabel: plabel, personPronoun: pron, form: String(c[pk] || '').trim() };
        }

        // ============================================================
        // [냐냐 요청] 활용형 문제의 뜻 줄 (2026-09-17).
        //   예전엔 '뜻 → 직설법 현재 · 2인칭 복수' 를 한 줄에 화살표로 이어 적었다.
        //   뜻은 뜻대로 한 줄, 시제·인칭은 그 밑 한 줄로 가르고, 단수·복수는 색을 달리한다
        //   (단수 하늘색 · 복수 자주색) — 글자만으로는 한눈에 안 갈렸다.
        //   ⚠️ 과제 뜻은 '뜻\n시제 · 인칭' 으로 담는다. 예전에 저장된 판(화살표)도 읽는다.
        // ============================================================
        function writeMeaningHtml(meaning, cls) {
            const raw = String(meaning || '');
            let main = raw, cue = '';
            const nl = raw.indexOf('\n');
            if (nl >= 0) { main = raw.slice(0, nl); cue = raw.slice(nl + 1); }
            else {
                const m = raw.match(/^(.*) → (.+?(?:인칭 [단복]수|분사))$/);
                if (m) { main = m[1]; cue = m[2]; }
            }
            const mainHtml = `<p class="${cls} break-words">${escapeHtml(main)}</p>`;
            if (!cue) return mainHtml;
            const cueHtml = cue.split(' · ').map(part => {
                const num = part.match(/^(\d인칭) (단수|복수)$/);
                if (!num) return `<span>${escapeHtml(part)}</span>`;
                //   [냐냐 요청] 옅은 바탕끼리는 한눈에 안 갈렸다 — 단수·복수 글자만 진한 두 색으로 칠한다
                const color = num[2] === '단수' ? 'bg-sky-500 text-white' : 'bg-orange-500 text-white';
                return `<span>${num[1]} <span class="inline-block px-1.5 py-[1px] rounded-md font-black ${color}">${num[2]}</span></span>`;
            }).join('<span class="text-slate-300 mx-1">·</span>');
            return mainHtml + `<p class="text-xs font-bold text-slate-500 pt-0.5">${cueHtml}</p>`;
        }

        //   이 과제의 지금 등급 — 복제본이면 점수가 안 따라오니 단어장의 그 단어를 id 로 찾아 잰다
        function writeTaskGradeNow(w) {
            if (!w) return null;
            if (w._isIdiomTask && w._idiomOf && typeof getIdiomGrade === 'function') return getIdiomGrade(w._idiomOf.id, w.word);
            const real = (vocabulary || []).find(v => v.id === w.id) || w._conjOf || w;
            return (typeof getWordGrade === 'function') ? getWordGrade(real) : null;
        }

        // 활용형 과제도 '단어의 복제본' 으로 만든다 (관용구 과제와 같은 방식).
        //   id 가 같아서 점수는 그 동사에 붙고, 채점·결과 화면이 지금 코드 그대로 돈다.
        function makeWriteConjTask(w, slot) {
            const cue = slot.personLabel ? `${slot.tenseLabel} · ${slot.personLabel}` : slot.tenseLabel;
            return Object.assign({}, w, {
                word: slot.form,
                meaning: `${w.meaning || ''}\n${cue}`,   // [냐냐 요청] 화살표 대신 줄을 바꾼다 (writeMeaningHtml)
                _conjOf: w,
                _conjSlot: slot,
                _isConjTask: true
            });
        }

        // 비율만큼 관용구 문제를 섞어서 낸다.
        //   [냐냐 요청] 예전엔 단어를 먼저 뽑고 그중 몇 개를 관용구로 바꿨다. 그러면 한 단어에
        //   표현이 여럿이어도 한 번에 하나밖에 못 나왔고, 표현이 많은 단어가 오히려 손해였다.
        //   이제 '표현' 하나하나를 후보로 놓고 전체에서 고른다 (관용구 1113개가 다 대상).
        //   같은 단어가 단어 문제와 관용구 문제로 겹쳐 나오지는 않게 한다.
        // ============================================================
        // [냐냐 요청] '안 외운' 에서는 +5 이상인데 마스터가 아닌 것을 먼저 낸다 (2026-09-28).
        //   따로 둔 '🏆 승급 대기' 버튼(+3 이상)은 없앴다 — 냐냐님 결정.
        //   점수는 찼는데 마스터 자격만 없는 것들이다 (게임·객관식처럼 자격을 안 주는 곳에서 모은 점수).
        //   한 번 나오면 저절로 빠진다 — 맞히면 마스터가 되어 범위를 떠나고, 틀리면 −2 로 +5 아래가 된다.
        //   그래서 예전 퀴즈 승급 대기처럼 같은 단어가 매 판 나오는 일은 없다 (건너뛴 것만 다시 앞에 선다).
        // ============================================================
        const WRITE_PRIORITY_MIN = 5;
        function writeFrontFirst(list, scoreOf) {
            const shuffled = shuffleArray(list.slice());
            if (writeScope !== 'not-mastered') return shuffled;
            const front = shuffled.filter(x => scoreOf(x) >= WRITE_PRIORITY_MIN);
            return front.length ? front.concat(shuffled.filter(x => scoreOf(x) < WRITE_PRIORITY_MIN)) : shuffled;
        }
        const writeWordScoreOf = (w) => getScore(w);
        const writeIdiomScoreOf = (e) => getIdiomScore(e.w.id, e.it.idiom);

        function buildWriteTasks(pool, count, idiomEntries) {
            //   관용구가 아예 없으면 비율과 상관없이 단어만
            const pct = (idiomEntries && !idiomEntries.length) ? 0 : writeIdiomPct();
            if (pct <= 0) return writeFrontFirst(pool, writeWordScoreOf).slice(0, count).map(toWriteVerbTask);

            const wantIdiom = Math.round(count * pct / 100);
            const entries = [];
            // [냐냐 지적] 범위를 '안 만난' 으로 골라도 관용구는 전체에서 나왔다 — 범위가 관용구엔 안 걸렸다.
            //   ⚠️ 그렇다고 '안 만난 단어' 안에서만 찾으면 안 된다. 관용구는 표현 단위라
            //   이미 만난 단어에 달린 표현도 처음일 수 있다 (실제로 1117개 중 541개가 그랬다).
            //   그래서 이 범위에서만 관용구는 단어장 전체를 보고, '안 만난 표현' 으로 거른다.
            //   [냐냐 지적] 다른 범위도 표현 제 등급으로 거른다 (idiomEntryInWriteScope)
            //   [냐냐 요청] 범위에 없으면 관용구 전체에서 — 부르는 쪽이 넘겨준다 (writeEffectivePools)
            (idiomEntries || writeScopeIdiomEntries()).forEach(e => entries.push(e));
            const idiomTasks = writeFrontFirst(entries, writeIdiomScoreOf).slice(0, wantIdiom)
                .map(e => makeWriteIdiomTask(e.w, e.it));

            // 관용구로 이미 나온 단어는 단어 문제에서 뺀다
            const used = new Set(idiomTasks.map(t => t._idiomOf.id));
            const rest = writeFrontFirst(pool.filter(w => !used.has(w.id)), writeWordScoreOf)
                .slice(0, Math.max(0, count - idiomTasks.length));
            return shuffleArray(idiomTasks.concat(rest.map(toWriteVerbTask)));
        }
        // 동사이고 활용이 채워져 있으면 활용형으로 묻는다. 없으면 예전처럼 원형.
        function toWriteVerbTask(w) {
            if (!w || w.pos !== 'verb') return w;
            const slot = pickConjSlot(w);
            return slot ? makeWriteConjTask(w, slot) : w;
        }
        const WRITE_COUNT_MIN = 1;
        const WRITE_COUNT_MAX = 200;
        //   [냐냐 요청] 쓰기 복습 범위 기본값은 '안 만난' (2026-09-17, 예전 '안 외운')
        let writeScope = 'untouched';

        // fromInput = 직접 적는 칸에서 부른 것 (그 칸의 값은 건드리지 않는다 — 타이핑 중이라)
        function selectWriteCount(n, fromInput) {
            const raw = parseInt(n, 10);
            // 지우는 중이면 아직 확정하지 않는다. 칸을 비운 채로 시작하면 그때 기본값으로 되돌린다
            if (fromInput && (!Number.isFinite(raw) || raw < WRITE_COUNT_MIN)) return;
            writeCount = Math.max(WRITE_COUNT_MIN, Math.min(WRITE_COUNT_MAX, Number.isFinite(raw) ? raw : WRITE_COUNT_DEFAULT));
            const input = document.getElementById('write-count-input');
            if (input && !fromInput) input.value = writeCount;
            document.querySelectorAll('.write-count-btn').forEach(b => {
                const on = Number(b.dataset.writeCount) === writeCount;
                b.classList.toggle('border-indigo-500', on);
                b.classList.toggle('bg-indigo-50', on);
                b.classList.toggle('text-indigo-700', on);
                b.classList.toggle('border-slate-200', !on);
                b.classList.toggle('text-slate-600', !on);
            });
        }

        //   그 시제가 채워진 동사가 몇 개인지 같이 적는다 (없는 시제를 고르면 헛돈다)
        function writeTenseOptions() {
            return (typeof TENSE_TYPE_OPTIONS !== 'undefined') ? TENSE_TYPE_OPTIONS : [{ key: 'presente', label: '직설법 현재' }];
        }
        function writeVerbsFor(tense) {
            return (vocabulary || []).filter(w => w.pos === 'verb'
                && typeof getTenseConj === 'function' && hasConjValues(getTenseConj(w, tense))).length;
        }
        function toggleWriteTense(key) {
            const cur = ensureWriteTenses();
            writeTenses = cur.includes(key) ? cur.filter(k => k !== key) : cur.concat([key]);
            saveWriteTenses();
            renderWriteTenses();
        }
        function setWriteTensesAll(on) {
            writeTenses = on ? writeLiveTenseKeys() : [];
            saveWriteTenses();
            renderWriteTenses();
        }
        //   [냐냐 지적] 채워진 동사가 없는 시제는 아예 안 그린다 — 열 칸 중 일곱이 0 으로
        //   흐려져 있으니 조잡했다. 개수도 뺐다 (고르는 데 쓰는 값이 아니다).
        //   짧은 이름으로 줄인다 ('현재분사 (gerundio · 1칸)' 은 칩에 넣기엔 길다).
        const WRITE_TENSE_SHORT = { gerundio: '현재분사', participio: '과거분사' };
        //   [냐냐 요청] 같은 설정을 두 곳에서 만진다 (2026-09-08) — 쓰기 연습 탭의 설정과,
        //   복습 배너를 눌렀을 때 뜨는 '몇 번에 나눠서 할까요?' 창. 값은 하나(writeTenses)라
        //   어디서 고치든 같이 따라오고 저장·동기화도 그대로다. 그릴 자리만 둘로 늘렸다.
        const WRITE_TENSE_BOXES = [
            { list: 'write-tense-list', all: 'write-tense-toggle-all', hint: 'write-tense-hint' },
            { list: 'review-tense-list', all: 'review-tense-toggle-all', hint: 'review-tense-hint' }
        ];
        function renderWriteTenses() {
            const picked = ensureWriteTenses();
            const live = writeLiveTenseKeys();
            WRITE_TENSE_BOXES.forEach(ids => renderWriteTenseBox(ids, picked, live));
        }
        function renderWriteTenseBox(ids, picked, live) {
            const box = document.getElementById(ids.list);
            if (box) {
                box.innerHTML = live.length
                    ? live.map(k => {
                        const o = writeTenseOptions().find(x => x.key === k) || { key: k, label: k };
                        const on = picked.includes(k);
                        const label = WRITE_TENSE_SHORT[k] || o.label;
                        return `<button type="button" onclick="toggleWriteTense('${k}')"
                            class="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full border text-[11px] font-bold transition-all ${on ? 'border-indigo-500 bg-indigo-50 text-indigo-700' : 'border-slate-200 text-slate-400 hover:bg-slate-50'}">
                            ${on ? '✓ ' : ''}${escapeHtml(label)}
                        </button>`;
                    }).join('')
                    : '<span class="text-[11px] text-slate-400">활용을 채워둔 동사가 아직 없어요</span>';
            }
            //   버튼 하나로 — 다 켜져 있으면 '모두 빼기', 아니면 '전체'
            const allOn = live.length > 0 && live.every(k => picked.includes(k));
            const btn = document.getElementById(ids.all);
            if (btn) {
                btn.innerText = allOn ? '모두 빼기' : '전체';
                btn.setAttribute('onclick', `setWriteTensesAll(${allOn ? 'false' : 'true'})`);
                btn.classList.toggle('hidden', !live.length);
            }
            const hint = document.getElementById(ids.hint);
            if (hint) hint.innerText = !picked.length
                ? '다 뺐어요 — 동사도 원형으로 물어봐요'
                : (allOn ? '등록된 시제에서 아무거나 나와요'
                         : '고른 시제로만 물어봐요 (그 시제가 없는 동사는 원형으로)');
        }

        function selectWriteScope(scope) {
            writeScope = scope;
            document.querySelectorAll('.write-scope-btn').forEach(b => {
                const on = b.dataset.writeScope === scope;
                b.classList.toggle('border-indigo-500', on);
                b.classList.toggle('bg-indigo-50', on);
                b.classList.toggle('text-indigo-700', on);
                b.classList.toggle('border-slate-200', !on);
                b.classList.toggle('text-slate-600', !on);
            });
            // [냐냐 요청] 범위 밑의 개수 줄은 없앴다 — 문제 유형 밑 한 줄이 단어·관용구를 같이 적는다
            if (typeof renderWriteMix === 'function') renderWriteMix();   // 시험 버튼도 여기서 같이 그린다
        }

        // ============================================================
        // [냐냐 요청] 쓰기 시험 — 마스터 · 약점 · 곡선 졸업 (2026-09-23).
        //   한 번에 다 보기엔 많아서, 복습처럼 회차로 나눠 푼다.
        //   - 시작하는 날 명단을 고정한다. 도중에 새로 마스터된 것은 다음 시험으로 간다.
        //   - 한 번 낸 것은 이 시험이 끝날 때까지 다시 안 낸다. 회차 크기는 고른 개수.
        //   - 날을 넘겨 이어서 한다 (저장·동기화에 싣는다).
        //   - 단어·관용구를 한 명단에 넣는다 — 문제 유형 설정은 안 탄다.
        //   - '봤음' 은 1바퀴 판정 순간에 적는다 (점수를 적는 순간과 같다). 건너뛴 건 다음 회차로.
        //   - 다 보면 기록을 남기고, 끝난 지 45일이 넘으면 버튼을 빨갛게 한다 (마감이 아니라 알림).
        // ============================================================
        //   [냐냐 결정] 약점 시험은 없앴다 (2026-09-28). 약점은 전부 곡선 안이라(재보니 28개 중 28개)
        //   명단이 오늘의 복습과 통째로 겹쳤고, 시험에서 맞히면 곡선은 안 밀고 점수만 붙었다.
        //   손으로 누른 약점도 이제 곡선에 들어간다 (core.js putWordInCurveByHand).
        //   ⚠️ 저장된 writeExams.weak 은 비어 있어서 그냥 둔다 (읽는 곳이 없다).
        const WRITE_EXAM_SCOPES = ['mastered', 'graduated'];
        const WRITE_EXAM_LABELS = { mastered: '마스터', graduated: '졸업' };
        const WRITE_EXAM_ICONS = { mastered: '🟩', graduated: '🎓' };
        const WRITE_EXAM_REMIND_DAYS = 45;   // [냐냐 결정] 30 → 45 (2026-09-23)
        const WRITE_EXAM_LONG_DAYS = 15;     // [냐냐 결정] 이만큼 넘게 걸린 시험은 '📌+N' 을 붙인다
        const WRITE_EXAM_HISTORY_MAX = 36;
        //   { scope: { cur: { start, keys: [], seen: { key: 1|0 } } | null, history: [{ start, end, total, ok, wrong: [{ w, m, i }] }] } }
        let writeExams = {};

        function isWriteExamScope(sc) { return WRITE_EXAM_SCOPES.includes(sc); }
        function writeExamOf(sc) {
            if (!writeExams || typeof writeExams !== 'object') writeExams = {};
            const ex = writeExams[sc] || (writeExams[sc] = { cur: null, history: [] });
            if (!Array.isArray(ex.history)) ex.history = [];
            return ex;
        }
        function writeExamShortDate(ds) {
            const p = String(ds || '').split('-');
            return p.length === 3 ? `${Number(p[1])}/${Number(p[2])}` : String(ds || '');
        }
        //   그 범위에서 지금 명단을 뽑는다 (단어 + 관용구). 범위 거르개가 writeScope 를 보므로 잠깐 바꿔 끼운다.
        function writeExamRosterNow(sc) {
            const saved = writeScope;
            writeScope = sc || writeScope;
            try {
                const words = getWriteScopePool().filter(w => w && w.word).map(w => String(w.id));
                const idioms = writeScopeIdiomEntries().map(e => idiomKey(e.w.id, e.it.iid || e.it.idiom));
                return { words, idioms };
            } finally { writeScope = saved; }
        }
        //   명단의 열쇠 하나를 문제로. 단어장에서 지워진 것은 null.
        function writeExamTaskOf(key) {
            const cut = key.indexOf('::');
            const wordId = cut >= 0 ? key.slice(0, cut) : key;
            const w = (vocabulary || []).find(v => String(v.id) === wordId);
            if (!w || !w.word) return null;
            if (cut < 0) return toWriteVerbTask(w);
            const it = findIdiomByKeyPart(w, key.slice(cut + 2));
            return it ? makeWriteIdiomTask(w, it) : null;
        }
        //   아직 안 본 문제들. 지워진 것은 명단에서도 뺀다 (전체 개수가 그만큼 준다).
        function writeExamPending(sc) {
            const cur = writeExamOf(sc).cur;
            if (!cur) return [];
            const out = [], gone = [];
            cur.keys.forEach(k => {
                if (k in cur.seen) return;
                const t = writeExamTaskOf(k);
                if (t) out.push(t); else gone.push(k);
            });
            if (gone.length) cur.keys = cur.keys.filter(k => !gone.includes(k));
            return out;
        }
        function writeExamSeenCount(cur) {
            return cur ? cur.keys.filter(k => k in cur.seen).length : 0;
        }
        function writeExamStatus(sc) {
            const ex = writeExamOf(sc);
            if (ex.cur) return { kind: 'doing', seen: writeExamSeenCount(ex.cur), total: ex.cur.keys.length };
            const last = ex.history[0];
            if (!last) return { kind: 'new' };
            const days = Math.max(0, daysSince(last.end));
            return { kind: days >= WRITE_EXAM_REMIND_DAYS ? 'old' : 'done', days, last };
        }

        //   1바퀴 판정 순간에 부른다 — 이 판이 시험이고, 명단에 있고, 아직 안 적은 것만
        function writeExamMark(s, w, ok) {
            if (!s || !s.examScope) return;
            const cur = writeExamOf(s.examScope).cur;
            if (!cur) return;
            const k = String(writeTaskKey(w));
            if (!cur.keys.includes(k) || (k in cur.seen)) return;
            cur.seen[k] = ok ? 1 : 0;
            s3('misc', 'writeExams');   // [v3] 10/26 — 새 저장소에 안 실리던 설정
            if (cur.keys.every(x => x in cur.seen)) s.examFinished = finishWriteExam(s.examScope);
        }
        //   틀린 것은 이름을 적어둔다 — 나중에 단어장에서 지우거나 고쳐도 기록은 그대로 남게
        //   ⚠️ 동사는 원형으로 적는다. 여기서 문제를 다시 만들면 활용형이 새로 뽑혀서 그때 물은 꼴과 다르다.
        function finishWriteExam(sc) {
            const ex = writeExamOf(sc);
            const cur = ex.cur;
            if (!cur) return null;
            const wrong = cur.keys.filter(k => cur.seen[k] === 0).map(k => {
                const t = writeExamTaskOf(k);
                const base = (t && t._conjOf) || t;
                //   id = 눌렀을 때 열 단어 (관용구면 그 표현이 달린 단어)
                return t ? { w: base.word, m: String(base.meaning || '').split('\n')[0], i: t._isIdiomTask ? 1 : 0,
                             id: String((t._idiomOf || t._conjOf || t).id) } : null;
            }).filter(Boolean);
            const sp = writeExamSplit(cur.keys, k => cur.seen[k] === 1);
            const rec = {
                start: cur.start, end: getLocalDateString(), total: cur.keys.length,
                ok: cur.keys.filter(k => cur.seen[k] === 1).length, wrong,
                tw: sp.w[1], ow: sp.w[0], ti: sp.i[1], oi: sp.i[0]    // 단어·관용구 따로 (총·맞힘)
            };
            ex.history.unshift(rec);
            if (ex.history.length > WRITE_EXAM_HISTORY_MAX) ex.history.length = WRITE_EXAM_HISTORY_MAX;
            ex.cur = null;
            s3('misc', 'writeExams');   // [v3] 10/26 — 새 저장소에 안 실리던 설정
            return rec;
        }
        function writeExamPct(rec) { return rec && rec.total ? Math.round(rec.ok / rec.total * 100) : 0; }
        //   명단을 단어 / 관용구로 갈라 센다 — 관용구 열쇠는 '단어id::표현id' 꼴이다.
        //   돌려주는 값: { w: [맞는 것 수, 전체], i: [맞는 것 수, 전체] }
        function writeExamSplit(keys, pred) {
            const out = { w: [0, 0], i: [0, 0] };
            (keys || []).forEach(k => {
                const b = String(k).includes('::') ? out.i : out.w;
                b[1]++;
                if (pred(k)) b[0]++;
            });
            return out;
        }
        function writeExamSplitText(sp) {
            return `단어 ${sp.w[0]}/${sp.w[1]}${sp.i[1] ? ` · 관용구 ${sp.i[0]}/${sp.i[1]}` : ''}`;
        }

        function startWriteExamRound() {
            const sc = writeScope;
            const ex = writeExamOf(sc);
            if (!ex.cur) {
                const r = writeExamRosterNow(sc);
                const keys = r.words.concat(r.idioms);
                if (!keys.length) { showToast(`${WRITE_EXAM_LABELS[sc]} 명단이 비어 있어요`, 'error'); return; }
                ex.cur = { start: getLocalDateString(), keys, seen: {} };
                s3('misc', 'writeExams');   // [v3] 10/26 — 새 저장소에 안 실리던 설정
            }
            const pending = writeExamPending(sc);
            if (!pending.length) {
                //   남은 게 다 지워진 것뿐이었으면 여기서 마무리한다
                finishWriteExam(sc);
                writePracticeSave();
                renderWriteExamUi();
                showToast('남은 문제가 없어서 시험을 마쳤어요', 'info');
                return;
            }
            writePracticeSave();
            const input = document.getElementById('write-count-input');
            if (input && !parseInt(input.value, 10)) selectWriteCount(WRITE_COUNT_DEFAULT);
            const setup = document.getElementById('write-setup');
            if (setup) setup.classList.add('hidden');
            beginWritePractice(shuffleArray(pending).slice(0, writeCount), {
                isTodayReview: false,
                batchSize: writeCount,
                scopeContinue: true,
                examScope: sc,
                onClose: () => { if (setup) setup.classList.remove('hidden'); }
            });
        }

        // [냐냐 요청] 시험 버튼 — 상태를 버튼 안에 다 넣는다 (2026-09-23, 밑의 설명 줄은 없앴다).
        //   진행 중: '🟩 마스터 · 9/23'(명단 고정일) / '단어 60/158 · 관용구 10/12' · 연노랑
        //   처음·끝남: 이름 옆에 '처음' / 'N일 전', 밑줄은 지금 목록 개수 · 끝난 지 45일 넘으면 연빨강
        function renderWriteExamUi() {
            WRITE_EXAM_SCOPES.forEach(sc => {
                const st = writeExamStatus(sc);
                const btn = document.querySelector(`.write-scope-btn[data-write-scope="${sc}"]`);
                const sub = document.querySelector(`[data-exam-sub="${sc}"]`);
                const dateEl = document.querySelector(`[data-exam-date="${sc}"]`);
                const on = writeScope === sc;
                if (btn) {
                    btn.classList.remove('bg-indigo-50', 'bg-amber-50', 'bg-rose-50');
                    const bg = st.kind === 'doing' ? 'bg-amber-50' : (st.kind === 'old' ? 'bg-rose-50' : (on ? 'bg-indigo-50' : ''));
                    if (bg) btn.classList.add(bg);
                }
                //   [냐냐 요청] 시점은 전부 이름 옆에 (2026-09-23) — 📌 고정일 / 처음 / N일 전.
                //   이름보다 작게 (10px). 개수는 밑줄에만.
                //   [냐냐 요청] 글씨색은 상태색 (회색 하나로 해봤다가 되돌렸다 — 상태색이 더 잘 읽힌다)
                const tone = st.kind === 'doing' ? 'text-amber-600' : (st.kind === 'old' ? 'text-rose-500' : 'text-slate-400');
                if (dateEl) {
                    //   [냐냐 결정] 'N일 전' 은 다 푼 날부터 센다 (2026-09-23). 다만 시험이 15일 넘게 걸렸으면
                    //   명단이 그만큼 더 오래됐다는 걸 '📌+60' 으로 붙인다 — 두 달 걸린 시험이 '1일 전' 으로만 보이지 않게.
                    let doneText = '';
                    if (st.last) {
                        const took = Math.max(0, daysSince(st.last.start) - daysSince(st.last.end));
                        //   [냐냐 요청] '49일 전' 이 길어서 'D+49' 로 (2026-09-23). 오늘 끝났으면 '오늘'
                        doneText = ` · ${st.days === 0 ? '오늘' : `D+${st.days}`}${took >= WRITE_EXAM_LONG_DAYS ? ` 📌+${took}` : ''}`;
                    }
                    dateEl.innerText = st.kind === 'doing' ? ` · 📌 ${writeExamShortDate(writeExamOf(sc).cur.start)}`
                        : st.kind === 'new' ? ' · 처음'
                        : doneText;
                    dateEl.className = 'text-[10px] ' + tone;
                }
                if (sub) {
                    let text;
                    if (st.kind === 'doing') {
                        const cur = writeExamOf(sc).cur;
                        text = writeExamSplitText(writeExamSplit(cur.keys, k => k in cur.seen));
                    } else {
                        //   [냐냐 요청] 처음·끝남은 '지금 누르면 나올 목록' 의 개수 (2026-09-23).
                        //   끝난 시험의 성적은 📜 기록에서 본다.
                        const r = writeExamRosterNow(sc);
                        text = `단어 ${r.words.length}${r.idioms.length ? ` · 관용구 ${r.idioms.length}` : ''}`;
                    }
                    sub.innerText = text;
                    sub.className = 'block text-[10px] font-bold mt-0.5 ' + tone;
                }
            });
            renderWriteExamHistory();

            const exam = isWriteExamScope(writeScope);
            const mixBlock = document.getElementById('write-mix-block');
            if (mixBlock) { mixBlock.classList.toggle('opacity-40', exam); mixBlock.classList.toggle('pointer-events-none', exam); }
            if (exam) {
                const hint = document.getElementById('write-mix-hint');
                if (hint) hint.innerText = '시험은 문제 유형과 상관없이 단어·관용구를 다 내요';
            }
            const startBtn = document.getElementById('write-start-btn');
            if (startBtn) {
                const st = exam ? writeExamStatus(writeScope) : null;
                startBtn.innerText = !exam ? '쓰기 시작하기'
                    : (st.kind === 'doing' ? `시험 이어서 · 남은 ${st.total - st.seen}개` : '시험 시작하기');
            }
        }

        // ============================================================
        // [냐냐 요청] 시험 기록은 팝업으로 — 마스터 · 졸업 탭 (2026-09-23, 약점은 9/28 에 뺐다).
        //   탭마다 몇 바퀴 돌았는지 적고, 기록마다 몇 바퀴째였는지 붙인다 (1바퀴 = 첫 시험).
        //   ⚠️ 여기서 '바퀴' 는 시험을 한 번 다 돈 것이다 — 쓰기 한 판 안의 1·2·3바퀴와는 다르다.
        // ============================================================
        let writeExamHistoryTab = 'mastered';
        function renderWriteExamHistory() {
            //   '📜 기록' 버튼은 시험을 한 번이라도 시작했으면 (진행 중인 바퀴도 팝업에 뜬다)
            const btn = document.getElementById('write-exam-history-btn');
            if (btn) btn.classList.toggle('hidden', !WRITE_EXAM_SCOPES.some(sc => { const ex = writeExamOf(sc); return ex.cur || ex.history.length; }));
        }
        function openWriteExamHistory(sc) {
            writeExamHistoryTab = sc || (isWriteExamScope(writeScope) ? writeScope : 'mastered');
            renderWriteExamHistoryModal();
            const m = document.getElementById('write-exam-history-modal');
            if (m) m.classList.remove('hidden');
        }
        function closeWriteExamHistory() {
            const m = document.getElementById('write-exam-history-modal');
            if (m) m.classList.add('hidden');
        }
        function renderWriteExamHistoryModal() {
            const tabs = document.getElementById('write-exam-history-tabs');
            const body = document.getElementById('write-exam-history-body');
            if (tabs) tabs.innerHTML = WRITE_EXAM_SCOPES.map(sc => {
                const on = sc === writeExamHistoryTab;
                const n = writeExamOf(sc).history.length;
                return `<button type="button" onclick="openWriteExamHistory('${sc}')" class="py-2 rounded-xl border-2 text-xs font-bold transition-all ${on ? 'border-indigo-500 bg-indigo-50 text-indigo-700' : 'border-slate-200 text-slate-600 hover:border-indigo-300'}">${WRITE_EXAM_ICONS[sc]} ${WRITE_EXAM_LABELS[sc]}<span class="block text-[10px] font-bold mt-0.5 ${on ? 'text-indigo-400' : 'text-slate-400'}">${n}바퀴</span></button>`;
            }).join('');
            if (!body) return;
            const ex = writeExamOf(writeExamHistoryTab);
            const h = ex.history;
            //   지금 돌고 있는 바퀴가 있으면 맨 위에 (다음 번호로)
            const doing = ex.cur ? `
                <div class="rounded-2xl border border-amber-200 bg-amber-50 px-3 py-2.5">
                    <p class="text-amber-700"><b>${h.length + 1}바퀴</b> · 진행 중 · 📌 ${writeExamShortDate(ex.cur.start)}</p>
                    <p class="text-[11px] text-amber-600 mt-0.5">${writeExamSplitText(writeExamSplit(ex.cur.keys, k => k in ex.cur.seen))} 봤어요</p>
                </div>` : '';
            //   [냐냐 요청] 틀린 단어를 누르면 단어 상세 (기록 팝업 위에 뜬다).
            //   예전 기록은 id 가 없어서 글자로 찾는다 — 관용구면 그 표현을 가진 단어.
            const wrongWordId = (x) => {
                if (x.id && (vocabulary || []).some(v => String(v.id) === String(x.id))) return String(x.id);
                const hit = x.i
                    ? (vocabulary || []).find(v => wordIdiomList(v).some(it => String(it.idiom).trim() === x.w))
                    : (vocabulary || []).find(v => String(v.word).trim() === x.w);
                return hit ? String(hit.id) : '';
            };
            let lastYear = '';
            const cards = h.map((rec, idx) => {
                const round = h.length - idx;
                //   [냐냐 요청] 해를 넘긴 시험은 끝난 날에 연도를 붙인다 — '12/20 ~ 26/1/3'
                const crossYear = String(rec.start || '').slice(0, 4) !== String(rec.end || '').slice(0, 4);
                const endText = crossYear ? `${String(rec.end).slice(2, 4)}/${writeExamShortDate(rec.end)}` : writeExamShortDate(rec.end);
                const range = rec.start === rec.end ? writeExamShortDate(rec.end) : `${writeExamShortDate(rec.start)} ~ ${endText}`;
                //   [냐냐 요청] 해가 바뀌는 자리에 '26년' 줄 — 날짜마다 연도를 붙이면 길어서.
                //   시작한 해(명단 고정일)로 가른다 — 12/20 ~ 1/3 은 25년 묶음에 들어간다.
                const year = String(rec.start || rec.end || '').slice(2, 4);
                const yearLine = (year && year !== lastYear)
                    ? `<div class="flex items-center gap-2 pt-1 text-[10px] font-black text-slate-400"><span>${year}년</span><span class="flex-1 border-t border-slate-200"></span></div>` : '';
                lastYear = year;
                const wrongChips = (rec.wrong || []).map(x => {
                    const id = wrongWordId(x);
                    const inner = `${x.i ? '<span class="text-[9px] font-black text-violet-500 mr-1">관용구</span>' : ''}${escapeHtml(x.w)}<span class="font-semibold text-slate-400"> ${escapeHtml(x.m || '')}</span>`;
                    return id
                        ? `<button type="button" onclick="openWordView('${escapeAttr(id)}')" class="inline-block m-0.5 px-2 py-0.5 rounded-lg border text-[10px] font-bold bg-rose-50 border-rose-200 text-rose-700 hover:bg-rose-100 transition-colors">${inner}</button>`
                        : `<span class="inline-block m-0.5 px-2 py-0.5 rounded-lg border text-[10px] font-bold bg-rose-50 border-rose-200 text-rose-700">${inner}</span>`;
                }).join('');
                return `${yearLine}
                <div class="rounded-2xl border border-slate-200 px-3 py-2.5">
                    <div class="flex items-center justify-between gap-2">
                        <p class="text-slate-700"><b>${round}바퀴</b> · ${rec.total}개 · ${range}</p>
                        <span class="text-emerald-600 shrink-0">${writeExamPct(rec)}%</span>
                    </div>
                    ${wrongChips ? `<details class="mt-1"><summary class="cursor-pointer text-[11px] text-rose-400">틀린 ${rec.wrong.length}개</summary><div class="-m-0.5 pt-1">${wrongChips}</div></details>` : ''}
                </div>`;
            }).join('');
            body.innerHTML = (doing + cards) || '<p class="text-slate-400 text-center py-6">아직 끝낸 시험이 없어요</p>';
        }

        function getWriteScopePool() {
            //   [냐냐 요청] 관용구 복습은 여기 끼우지 않는다 — 헤더 복습 배지의 '관용구' 로 들어간다.
            //   (범위는 '어떤 단어를 쓸까' 를 고르는 자리라, 표현 단위인 관용구와 결이 다르다)
            // [냐냐 요청] 아직 한 번도 안 만난 단어만
            if (writeScope === 'untouched') {
                return vocabulary.filter(w => (typeof isUntouchedWord === 'function') && isUntouchedWord(w));
            }
            // [냐냐 요청] 곡선을 졸업한 단어 (2026-09-11).
            //   졸업하면 어디에도 안 잡혀서 레이더에서 사라진다 — 오늘의 복습엔 안 나오고(졸업했으니),
            //   마스터 범위도 안 덮는다(재보니 30일차 대기 61개 중 85%가 마스터가 아니다).
            //   '안 외운'·'전체' 에는 들어가지만 1200개 속에 묻힌다.
            //   ⚠️ 곡선을 돌린 지 얼마 안 돼서 지금은 한 개뿐이다. 30일차가 넘어오면서 찬다.
            if (writeScope === 'graduated') {
                return vocabulary.filter(w => w.lastWrongDate && (w.reviewStage || 0) >= REVIEW_INTERVALS.length);
            }
            if (writeScope === 'mastered') return vocabulary.filter(w => w.mastered);
            //   [냐냐 요청] 곡선 안에 있는 단어는 뺀다 (2026-09-28) — 이미 오늘의 복습이 맡고 있다.
            //   자유 연습에서 맞히면 점수만 붙고 곡선은 안 가서, 복습 날 전에 미리 풀면 곡선이 흐려진다.
            //   (재보니 1216개 중 304개가 곡선 안이었다. 졸업한 것은 곡선 밖이라 남긴다.)
            if (writeScope === 'not-mastered') return vocabulary.filter(w => !w.mastered
                && !(w.lastWrongDate && (w.reviewStage || 0) < REVIEW_INTERVALS.length));
            //   [냐냐 결정] '전체' 도 곡선 안은 뺀다 (2026-10-31) — 재보니 1696개 중 541개가 곡선 안, 그중 309개가 30일 칸 대기.
            //   맞혀도 곡선은 안 가고, 틀리면 차례도 아닌 단어가 한 칸 뒤로 간다. 졸업한 것과 곡선 밖 마스터는 남긴다.
            if (writeScope === 'all') return vocabulary.filter(w => !(w.lastWrongDate && (w.reviewStage || 0) < REVIEW_INTERVALS.length));
            return vocabulary.slice();
        }

        function resetWriteSetup() {
            selectWriteCount(writeCount || WRITE_COUNT_DEFAULT);
            selectWriteScope(writeScope || 'untouched');
            renderWriteTenses();
            const setup = document.getElementById('write-setup');
            if (setup) setup.classList.remove('hidden');
            // [냐냐 요청] 인라인 진행 영역도 같이 정리 (진행 중이면 changeTab이 여기까지 안 옴)
            const play = document.getElementById('write-play-area');
            if (play) { play.classList.add('hidden'); play.innerHTML = ''; }
        }

        // [냐냐 요청] 쓰기는 '단어'만. 관용구·예문은 단어 빈칸이 이미 다루므로 여기선 안 씀.
        function startWriteReview() {
            if (isWriteExamScope(writeScope)) { startWriteExamRound(); return; }
            //   [냐냐 요청] 범위에 그 갈래가 없으면 그 갈래 전체에서 낸다 (writeEffectivePools)
            const P = writeEffectivePools();
            const pool = P.words;
            if (!pool.length && !P.idioms.length) { showToast("낼 단어·관용구가 없어요!", "error"); return; }
            // 칸을 비워둔 채 시작하면 기본값으로 (숫자가 없으면 몇 개를 뽑을지 알 수 없다)
            const input = document.getElementById('write-count-input');
            if (input && !parseInt(input.value, 10)) selectWriteCount(WRITE_COUNT_DEFAULT);
            const picked = buildWriteTasks(pool, writeCount, P.idioms);
            const setup = document.getElementById('write-setup');
            if (setup) setup.classList.add('hidden');
            beginWritePractice(picked, {
                isTodayReview: false,
                batchSize: writeCount,      // [냐냐 요청] '다음 N개 이어서'가 내가 고른 개수를 따라감
                scopeContinue: true,
                onClose: () => { if (setup) setup.classList.remove('hidden'); }
            });
        }

        // [냐냐 요청] 쓰기 복습 공용 시작점 — 테스트부터 하고, 틀린 것만 익힌다.
        //   1바퀴: 가리고 쓰기 (전체) — 한 번에 맞히면 +2, 거기서 끝
        //   2바퀴: 1바퀴에서 틀린 것만 보면서 2번씩 쓰기 (익히기, 점수 없음)
        //   3바퀴: 그 단어들만 다시 가리고 쓰기 — 맞아도 −1, 끝내 틀리면 −2
        //   ⚠️ 망각곡선·오답 기록은 1바퀴 결과 기준이다. 3바퀴에서 맞혔다고 취소되면 안 된다
        //      (2바퀴에서 답을 보고 온 거라 '기억하고 있었다'는 증거가 못 된다).
        //   ⚠️ '언제' 적느냐 — 맞히든 틀리든 **1바퀴 판정 순간** 이다 (2026-09-03 부터).
        //      맞히면 +2·곡선 앞, 틀리면 −2·곡선 뒤·복습 횟수를 그 자리에서 적는다 (writeFirstRoundFail).
        //      3바퀴는 점수 차액만 얹는다 (익혀서 맞힘 +0.5 / 끝내 틀림 −0.5). 중간에 그만둬도 틀린 기록은 남는다.
        //      (예전엔 틀린 것을 3바퀴가 끝나야 한꺼번에 적었다 — 그만두면 통째로 사라져서 바꿨다)
        //   마스터 자격(subjectivePassed)도 1바퀴 정답에만 준다 — 힌트 없이 떠올린 것만 인정.
        //   (쓰기 복습 밖에선 퀴즈 주관식·표 빈칸, 2026-09-28 부터 첨삭에서 제대로 쓴 것도 자격을 준다)
        //   [냐냐 요청] 팝업 폐지 → 복습 탭 '✍️ 쓰기' 영역 안에서 진행.
        //     단어장 ✍️ 버튼·헤더 📖 복습 배너에서 불러도 복습 탭으로 이동해서 거기서 푼다.
        function beginWritePractice(pool, opts) {
            // ⚠️ 순서 중요: changeTab('review')는 진행 중이 아니면 resetReviewTab()을 부르므로
            //    state를 세팅하기 '전에' 탭부터 옮긴다.
            if (typeof changeTab === 'function' && typeof activeTab !== 'undefined' && activeTab !== 'review') {
                changeTab('review');
            }
            if (typeof selectReviewMode === 'function') selectReviewMode('write');

            writePracticeState = {
                pool: shuffleArray(pool.slice()),
                totalCount: pool.length,  // 결과 화면용 — pool은 바퀴마다 줄어든다
                index: 0,
                done: 0,
                phase: 1,                 // 1 = 테스트(가리고), 2 = 익히기(보고 2번), 3 = 재테스트(가리고)
                wrongPool: [],            // 1바퀴에서 틀린 단어 — 2·3바퀴 대상
                retry: false,             // 3바퀴에서 틀린 뒤 '정답 보고 한 번 더' 중인지
                feedback: null,           // 1바퀴 채점 결과 화면 (정답/오답 표시)
                feedbackTimer: null,
                retryReason: null,        // 1바퀴 점수 기준 — 'synonym'(+2) | 'typo'(+1)
                usedRetries: {},          // 종류별로 한 번씩만 봐준다 { synonym, typo } — 유의어는 아래 synonymTried 로 따로
                synonymTried: [],         // 이 낱말에서 이미 되물은 유의어 답 (같은 답을 또 쓰면 오답)
                hint: '',                 // 1바퀴 재입력 안내 문구
                grading: false,           // AI 채점 중
                wrongCount: 0,            // 최종(3바퀴) 오답 수
                // [냐냐 지적] '1바퀴에서 이미 틀렸다' 는 표시를 단어에 박아두면 안 된다 (2026-09-07).
                //   과제 객체가 단어 그 자체일 때가 있어서(관용구·활용형이 아닌 낱말) 그대로
                //   저장까지 됐고, 다음 날 그 단어를 또 틀려도 '이미 적었다' 며 −2 도 곡선도
                //   복습 표시도 통째로 건너뛰었다. 복습 표시가 안 되니 계속 '오늘 할 것' 으로
                //   남아서 같은 단어가 회차마다 되풀이됐다. 이번 판 안에서만 기억한다.
                failedOnce: {},           // { '단어id::과제글자': true }
                results: [],              // [냐냐 요청] 결과 화면용 — {word, meaning, correct, firstTry}
                // [냐냐 요청] '다음 N개 이어서'가 처음 시작한 개수를 그대로 따라가도록 기억
                //   배너로 시작 → 5개 / 쓰기연습 탭에서 시작 → 내가 고른 개수
                batchSize: (opts && opts.batchSize) || pool.length,
                scopeContinue: !!(opts && opts.scopeContinue),
                isTodayReview: !!(opts && opts.isTodayReview),
                // [냐냐 기준] 관용구 곡선을 앞으로 미는 건 '관용구 복습' 으로 시작했을 때만
                idiomReview: !!(opts && opts.idiomReview),
                examScope: (opts && opts.examScope) || null,   // 쓰기 시험 회차면 그 범위 (writeExamMark)
                examFinished: null,                            // 이 회차에서 시험이 끝났으면 그 기록
                onClose: (opts && opts.onClose) || null
            };

            if (typeof _synonymAwarded !== 'undefined') _synonymAwarded = new Set();   // 판마다 덤 기록을 비운다
            renderWriteResume();   // 새 판을 시작하면 '아까 하던' 줄은 숨긴다 (첫 채점 때 새 판으로 덮인다)

            const setup = document.getElementById('write-setup');
            const play = document.getElementById('write-play-area');
            if (setup) setup.classList.add('hidden');
            if (play) { play.classList.remove('hidden'); play.innerHTML = ''; }
            renderWritePractice();
        }

        function closeWritePractice() {
            //   [냐냐 요청] 이어하기 — 중간에 나가도 진행 상태를 남긴다 (다 끝났으면 snapshot 이 지운다)
            if (writePracticeState) { writeSessionSnapshot(); try { saveToStorage(); } catch (e) {} }
            const cb = writePracticeState && writePracticeState.onClose;
            if (writePracticeState && writePracticeState.feedbackTimer) clearTimeout(writePracticeState.feedbackTimer);
            writePracticeState = null;
            writeReleaseKeyboard();
            const play = document.getElementById('write-play-area');
            if (play) { play.classList.add('hidden'); play.innerHTML = ''; }
            const setup = document.getElementById('write-setup');
            if (setup) setup.classList.remove('hidden');
            //   [냐냐 지적] 설정으로 돌아왔을 때 '단어 N개에서 나와요' 가 옛 숫자였다 (2026-09-22).
            //   방금 푼 것들은 이제 '안 만난' 이 아닌데 숫자가 그대로였다 — 돌아올 때 다시 센다.
            //   (새로고침 버튼을 따로 두지 않아도 되도록)
            if (typeof renderWriteMix === 'function') renderWriteMix();
            if (typeof renderWriteTenses === 'function') renderWriteTenses();
            renderWriteResume();
            if (typeof cb === 'function') { try { cb(); } catch (e) {} }
        }

        // [냐냐 요청] 폰에서 엔터를 칠 때마다 입력칸을 다시 눌러야 했다 (2026-11-04).
        //   화면을 다시 그리면 입력칸이 새로 만들어지는데, iOS 는 사람이 누른 그 순간이 아니면 focus() 로 자판을 못 연다
        //   (아래 setTimeout 의 focus 는 PC 에서만 먹혔다). 그래서 엔터·'다음' 을 누른 그 순간에 안 보이는 칸(자판 붙잡이)으로
        //   먼저 옮겨 자판을 띄운 채로 두고, 새 입력칸이 그려지면 그리로 넘긴다 — 자판이 떠 있을 땐 넘기는 게 막히지 않는다.
        //   결과 화면에선 붙잡이에 머문다. 거기서 자판의 엔터를 치면 '다음' 을 누른다. PC(마우스)는 예전 그대로.
        function writeIsTouch() { return !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches); }
        function writeKeepKeyboard() {
            if (!writeIsTouch()) return;
            let k = document.getElementById('write-kbd-keep');
            if (!k) {
                k = document.createElement('input');
                k.id = 'write-kbd-keep';
                k.type = 'text';
                k.tabIndex = -1;
                k.setAttribute('autocomplete', 'off'); k.setAttribute('autocapitalize', 'off'); k.setAttribute('spellcheck', 'false'); k.setAttribute('aria-hidden', 'true');
                //   글자 16px — 그보다 작으면 iOS 가 화면을 확대한다 (style.css 와 같은 까닭)
                k.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;opacity:0;font-size:16px;border:0;padding:0;pointer-events:none;';
                k.addEventListener('keydown', (e) => {
                    if (e.key !== 'Enter') return;
                    e.preventDefault();
                    const b = document.getElementById('write-next-btn') || document.getElementById('write-gate-btn');
                    if (b) b.click();
                });
                k.addEventListener('input', () => { k.value = ''; });   // 채점 중에 친 글자는 버린다
                document.body.appendChild(k);
            }
            try { k.focus({ preventScroll: true }); } catch (e) { k.focus(); }
        }
        function writeReleaseKeyboard() {
            const k = document.getElementById('write-kbd-keep');
            if (k && document.activeElement === k) k.blur();
        }

        function renderWritePractice() {
            const s = writePracticeState;
            const body = document.getElementById('write-play-area');
            if (!s || !body) return;
            //   입력칸에서 엔터를 친 그 순간이면 (곧 이 칸이 지워진다) 자판을 붙잡이로 옮겨 둔다
            if (document.activeElement && document.activeElement.id === 'write-practice-input') writeKeepKeyboard();
            //   다 끝난 결과 화면처럼 쓸 칸도 넘길 버튼도 없으면 자판을 내린다
            setTimeout(() => {
                if (!['write-practice-input', 'write-next-btn', 'write-gate-btn'].some(id => document.getElementById(id))) writeReleaseKeyboard();
            }, 80);

            // [냐냐 요청] 인라인 카드 껍데기 — 다른 복습 모드(깜빡이·단어빈칸)와 같은 골격
            const wrap = (inner) => `
                <div class="bg-white border border-slate-200 rounded-3xl p-6 space-y-4">
                    <div class="flex items-center justify-between">
                        <button onclick="closeWritePractice()" class="text-xs font-bold text-slate-400 hover:text-slate-600"><i class="fa-solid fa-arrow-left"></i> 나가기</button>
                        <span class="text-xs font-bold text-slate-500"><i class="fa-solid fa-pen-to-square text-amber-500 mr-1"></i>시험 → 익히기 → 중간 시험 → 마지막 시험</span>
                    </div>
                    ${inner}
                </div>`;

            // 바퀴별 안내 화면 (엔터로 넘어감)
            const gate = (emoji, title, desc, btnText, cls) => {
                body.innerHTML = wrap(`
                    <div class="text-center space-y-4 py-6">
                        <div class="text-5xl">${emoji}</div>
                        <p class="text-lg font-bold text-slate-900">${title}</p>
                        <p class="text-xs font-bold text-slate-500 leading-relaxed">${desc}</p>
                        <button id="write-gate-btn" onclick="writeKeepKeyboard(); renderWritePractice()" class="w-full ${cls} text-white py-3 rounded-xl text-sm font-bold transition-all active:scale-95">${btnText} (Enter) →</button>
                    </div>`);
                //   폰에서 자판이 떠 있으면 붙잡이에 머문다 (자판 엔터 = 이 버튼)
                setTimeout(() => { const b = document.getElementById('write-gate-btn'); if (b && !(writeIsTouch() && document.activeElement && document.activeElement.id === 'write-kbd-keep')) b.focus(); }, 60);
            };

            if (s.index >= s.pool.length) {
                // ── 1바퀴(테스트) 끝 → 틀린 게 있으면 2바퀴(익히기)로, 없으면 바로 결과 ──
                if (s.phase === 1 && s.wrongPool.length > 0) {
                    s.phase = 2;
                    s.pool = s.wrongPool.slice();
                    s.index = 0; s.done = 0; s.retry = false; s.lastWrong = '';
                    s.retryReason = null; s.usedRetries = {}; s.synonymTried = []; s.knewVerbHint = false; s.hint = ''; s.hintMine = ''; s.grading = false; s.feedback = null;
                    gate('✍️', `틀린 ${s.pool.length}개만 익혀볼게요`,
                        `단어를 보면서 ${WRITE_PRACTICE_TIMES}번씩 써요.<br>그 다음 다시 가리고 확인합니다.`,
                        '2바퀴 시작', 'bg-indigo-600 hover:bg-indigo-700');
                    return;
                }
                // ── 2바퀴(익히기) 끝 → 3바퀴(재테스트)로 ──
                //   [냐냐 요청] 활용형은 시제·인칭을 새로 뽑고, 오타는 안 봐준다 (2026-11-08, writeRerollTask 위 설명)
                const hasConj = (list) => list.some(x => x && x._isConjTask);
                if (s.phase === 2) {
                    s.phase = 3;
                    s.pool = shuffleArray(s.wrongPool.map(writeRerollTask));
                    s.finalPool = [];
                    s.index = 0; s.done = 0; s.retry = false; s.lastWrong = '';
                    s.retryReason = null; s.usedRetries = {}; s.synonymTried = []; s.knewVerbHint = false; s.hint = ''; s.hintMine = ''; s.grading = false; s.feedback = null;
                    gate('🙈', '중간 시험!',
                        `뜻만 보고 스페인어를 떠올려서 쓰세요.${hasConj(s.pool) ? '<br>동사는 시제·인칭을 새로 뽑았어요.' : ''}<br>오타도 틀림이에요 — 유의어만 한 번 더 기회를 줘요.`,
                        '3바퀴 시작', 'bg-violet-600 hover:bg-violet-700');
                    return;
                }
                // ── 3바퀴(중간 시험) 끝 → 틀린 게 있으면 4바퀴(마지막 시험)로 ──
                if (s.phase === 3 && (s.finalPool || []).length) {
                    s.phase = 4;
                    s.pool = shuffleArray(s.finalPool.map(writeRerollTask));
                    s.index = 0; s.done = 0; s.retry = false; s.lastWrong = '';
                    s.retryReason = null; s.usedRetries = {}; s.synonymTried = []; s.knewVerbHint = false; s.hint = ''; s.hintMine = ''; s.grading = false; s.feedback = null;
                    gate('🏁', `마지막 시험 · ${s.pool.length}개`,
                        `중간 시험에서 틀린 것만 한 번 더 가리고 써요.${hasConj(s.pool) ? '<br>동사는 시제·인칭을 또 새로 뽑았어요.' : ''}`,
                        '4바퀴 시작', 'bg-rose-500 hover:bg-rose-600');
                    return;
                }
                // ── 끝 → 결과 ──
                if (writeSession) { writeSessionClear(); try { saveToStorage(); } catch (e) {} }   // 다 끝났다 — 이을 게 없다
                const total = s.totalCount || s.pool.length;
                const nBy = (g) => (s.results || []).filter(r => r.gain === g).length;
                // [냐냐 요청] 성공 개수는 채점 결과에서 센다.
                //   total - wrongCount 로 세면 '건너뛰기'가 성공으로 잡혔다 (전부 건너뛰어도 "3개 중 3개 성공").
                const ok = (s.results || []).filter(r => r.correct).length;
                const skipped = Math.max(0, total - (s.results || []).length);
                let nextBtn = '';
                const batch = s.batchSize || total;
                if (s.isTodayReview && typeof getTodayReviewTasks === 'function') {
                    // 헤더 복습 배너 → 망각곡선 대상에서 이어서.
                    //   [냐냐 요청] 처음에 '몇 번에 나눠 할지' 골랐으면 그 계획의 다음 회차 개수를 따라간다.
                    //   그래서 나눔 팝업을 다시 띄우는 startTodayReviewShortcut 이 아니라 continueTodayReview 를 부른다.
                    const remain = getTodayReviewTasks().length;   // 단어 + 관용구
                    if (remain > 0) {
                        const nextN = (typeof peekNextTodayReviewCount === 'function')
                            ? peekNextTodayReviewCount(remain, batch) : Math.min(remain, batch);
                        nextBtn = `<button onclick="closeWritePractice(); continueTodayReview();" class="w-full bg-violet-600 hover:bg-violet-700 text-white py-3 rounded-xl text-sm font-bold transition-all active:scale-95">다음 ${nextN}개 이어서 →</button>`;
                    }
                } else if (s.examScope) {
                    //   시험은 명단에서 아직 안 본 것만 이어서 (끝났으면 이을 게 없다)
                    const left = writeExamPending(s.examScope).length;
                    if (left > 0) {
                        nextBtn = `<button onclick="closeWritePractice(); startWriteReview();" class="w-full bg-indigo-600 hover:bg-indigo-700 text-white py-3 rounded-xl text-sm font-bold transition-all active:scale-95">다음 ${Math.min(left, batch)}개 이어서 → <span class="font-semibold opacity-80">(남은 ${left}개)</span></button>`;
                    }
                } else if (s.scopeContinue && typeof getWriteScopePool === 'function') {
                    // [냐냐 요청] 쓰기연습 탭에서 시작 → 같은 범위에서 '내가 고른 개수'만큼 이어서
                    const poolLeft = (typeof writeEffectivePools === 'function')
                        ? (() => { const P = writeEffectivePools(); return P.words.length + P.idioms.length; })()
                        : getWriteScopePool().filter(x => x && x.word).length;
                    if (poolLeft > 0) {
                        nextBtn = `<button onclick="closeWritePractice(); startWriteReview();" class="w-full bg-indigo-600 hover:bg-indigo-700 text-white py-3 rounded-xl text-sm font-bold transition-all active:scale-95">다음 ${Math.min(poolLeft, batch)}개 이어서 →</button>`;
                    }
                }
                // [냐냐 요청] 맞은 단어 / 틀린 단어 목록 (단어 + 뜻)
                const res = s.results || [];
                const chip = (r, ok) => `<span class="inline-block m-0.5 px-2.5 py-1 rounded-xl border text-[11px] font-bold ${ok ? 'bg-emerald-50 border-emerald-200 text-emerald-700' : 'bg-rose-50 border-rose-200 text-rose-700'}">${r.isIdiom ? '<span class="text-[9px] font-black text-violet-500 mr-1">관용구</span>' : ''}${escapeHtml(r.word)}<span class="font-semibold text-slate-400"> ${escapeHtml(r.meaning)}</span></span>`;
                // [냐냐 요청] '한 번에 맞힌 것' 과 '2바퀴에서 익히고 3바퀴에 맞힌 것' 을 가른다.
                //   둘 다 초록으로 뭉뚱그리면 뭘 원래 알았고 뭘 방금 외웠는지 안 보인다.
                const okList = res.filter(r => r.correct && r.firstTry);
                const learnedList = res.filter(r => r.correct && !r.firstTry);
                const noList = res.filter(r => !r.correct);
                // [냐냐 요청] 실제로 붙은 점수대로 묶어서 보여준다 (오타 고친 +1을 +2로 뭉뚱그리지 않게)
                const groups = [
                    ['한 번에',      nBy(2),   '+2',   'text-emerald-600'],
                    ['오타 고쳐서',  nBy(1),   '+1',   'text-emerald-600'],
                    ['중간 시험에서', nBy(-1.5), '−1.5', 'text-amber-600'],
                    ['마지막 시험에서', nBy(-2), '−2', 'text-amber-600'],   // [냐냐 요청] 2026-11-08 네 바퀴 (예전엔 '3바퀴 오타 고쳐서')
                    ['끝내',         nBy(-2.5), '−2.5', 'text-rose-500']   // 9/21 부터 −2.5 인데 여기만 −2 로 세고 있었다
                ].filter(g => g[1] > 0).map(([label, n, pts, cls]) => `<span class="${cls}">${label} ${n}개 (${pts})</span>`);
                const scoreLine = groups.length ? `<p class="text-sm font-bold text-slate-600">${groups.join(' · ')}</p>` : '';
                //   익혀서 맞힌 것은 초록도 빨강도 아니다 — 노랑으로 따로 둔다 (점수도 −1 이다)
                const chipAmber = (r) => `<span class="inline-block m-0.5 px-2.5 py-1 rounded-xl border text-[11px] font-bold bg-amber-50 border-amber-200 text-amber-700">${r.isIdiom ? '<span class="text-[9px] font-black text-violet-500 mr-1">관용구</span>' : ''}${escapeHtml(r.word)}<span class="font-semibold text-slate-400"> ${escapeHtml(r.meaning)}</span></span>`;
                const listBlock = (title, arr, ok, tone) => arr.length ? `
                    <div class="text-left">
                        <p class="text-xs font-black ${tone || (ok ? 'text-emerald-600' : 'text-rose-500')} mb-1.5">${title} ${arr.length}개</p>
                        <div class="-m-0.5">${arr.map(r => (tone === 'text-amber-600' ? chipAmber(r) : chip(r, ok))).join('')}</div>
                    </div>` : '';
                // [냐냐 요청] 이번 복습으로 등급이 바뀐 단어들 (core.js 의 공용 표시를 쓴다)
                //   [냐냐 지적] 관용구는 제 점수를 가지니 표현 이름 그대로 짚는다 (2026-09-15).
                //   활용형 문제만 원형으로 바꿔 보여준다 (점수가 그 단어에 붙으므로).
                const shiftRows = res.map(r => r.isIdiom ? { ...r }
                    : { ...r, word: r.baseWord || r.word, meaning: r.baseMeaning || r.meaning });
                const shiftInner = (typeof gradeShiftHtml === 'function') ? gradeShiftHtml(shiftRows) : '';
                //   [냐냐 요청] 이번 복습으로 망각곡선을 졸업한 것 (2026-09-23) — 등급 변화보다 먼저
                const gradRows = shiftRows.filter(r => r.graduated);
                const gradInner = gradRows.length ? `
                    <div class="text-left">
                        <p class="text-xs font-black text-indigo-700 mb-1.5">🎓 망각곡선 졸업 ${gradRows.length}개</p>
                        <div class="-m-0.5">${gradRows.map(r => `<span class="inline-block m-0.5 px-2.5 py-1 rounded-xl border text-[11px] font-bold bg-indigo-50 border-indigo-300 text-indigo-800">${r.isIdiom ? '<span class="text-[9px] font-black text-violet-500 mr-1">관용구</span>' : ''}${escapeHtml(r.word)}${r.meaning ? `<span class="font-semibold text-slate-400"> ${escapeHtml(String(r.meaning).split('\n')[0])}</span>` : ''}</span>`).join('')}</div>
                    </div>` : '';
                //   [냐냐 요청] 졸업 실패 — 30일 칸에서 미끄러진 것 (2026-11-05). 틀린 순간 알림만 잠깐 떠서 놓쳤다
                const gradFailRows = shiftRows.filter(r => r.gradFail);
                const gradFailBack = REVIEW_INTERVALS[REVIEW_INTERVALS.length - 2];
                const gradFailInner = gradFailRows.length ? `
                    <div class="text-left">
                        <p class="text-xs font-black text-rose-600 mb-1.5">😢 졸업 실패 ${gradFailRows.length}개 <span class="font-bold text-slate-400">· ${gradFailBack}일 칸으로</span></p>
                        <div class="-m-0.5">${gradFailRows.map(r => `<span class="inline-block m-0.5 px-2.5 py-1 rounded-xl border text-[11px] font-bold bg-rose-50 border-rose-300 text-rose-700">${r.isIdiom ? '<span class="text-[9px] font-black text-violet-500 mr-1">관용구</span>' : ''}${escapeHtml(r.word)}${r.meaning ? `<span class="font-semibold text-slate-400"> ${escapeHtml(String(r.meaning).split('\n')[0])}</span>` : ''}</span>`).join('')}</div>
                    </div>` : '';
                const shiftLists = (gradInner || gradFailInner || shiftInner) ? `<div class="pt-2 mt-2 border-t border-slate-100 space-y-3">${gradInner}${gradFailInner}${shiftInner}</div>` : '';

                //   [냐냐 요청] 쓰기 시험 — 이 회차로 끝났으면 기록 한 줄, 아니면 어디까지 왔는지
                let examLine = '';
                if (s.examScope) {
                    const label = WRITE_EXAM_LABELS[s.examScope] || '';
                    const rec = s.examFinished;
                    if (rec) {
                        examLine = `<div class="bg-emerald-50 border border-emerald-200 rounded-2xl px-3 py-2.5 text-sm font-bold text-emerald-700">🏁 ${label} 시험 끝! 한 번에 맞힌 것 ${writeExamSplitText({ w: [rec.ow, rec.tw], i: [rec.oi, rec.ti] })} (${writeExamPct(rec)}%)</div>`;
                    } else {
                        const cur = writeExamOf(s.examScope).cur;
                        if (cur) examLine = `<p class="text-xs font-bold text-amber-600">📌 ${label} 시험 ${writeExamSplitText(writeExamSplit(cur.keys, k => k in cur.seen))} 봤어요</p>`;
                    }
                }
                const resultLists = (okList.length || learnedList.length || noList.length) ? `
                    <div class="pt-2 mt-2 border-t border-slate-100 space-y-3">
                        ${listBlock('✅ 바로 맞힌 단어', okList, true)}
                        ${listBlock('📖 익혀서 맞힌 단어', learnedList, true, 'text-amber-600')}
                        ${listBlock('❌ 끝내 틀린 단어', noList, false)}
                    </div>` : '';

                body.innerHTML = wrap(`
                    <div class="text-center space-y-4 py-6">
                        <div class="text-5xl">🎉</div>
                        <p class="text-lg font-bold text-slate-900">${total}개 중 ${ok}개 성공!${skipped ? `<span class="text-sm font-bold text-slate-400"> · 건너뜀 ${skipped}개</span>` : ''}</p>
                        ${examLine}
                        ${scoreLine}
                        ${shiftLists}
                        ${resultLists}
                        ${nextBtn}
                        <button onclick="closeWritePractice()" class="w-full bg-slate-100 hover:bg-slate-200 text-slate-600 py-3 rounded-xl text-sm font-bold transition-all active:scale-95">설정으로 돌아가기</button>
                    </div>`);
                return;
            }

            const w = s.pool[s.index];
            const isTest = (s.phase === 1 || s.phase === 3 || s.phase === 4);   // 가리고 쓰는 바퀴
            //   틀린 뒤 다시 쓰기는 3바퀴면 2번, 4바퀴면 1번 (writeLaterRetryTimes)
            const dotsCount = s.retry ? writeLaterRetryTimes(s) : (isTest ? 1 : WRITE_PRACTICE_TIMES);
            const dots = Array.from({ length: dotsCount }, (_, k) =>
                `<span class="w-2.5 h-2.5 rounded-full ${k < s.done ? 'bg-emerald-500' : 'bg-slate-200'}"></span>`).join('');
            const pct = Math.round(s.index / s.pool.length * 100);

            // [냐냐 요청] 품사 뱃지
            const posLabel = (typeof POS_LABELS !== 'undefined' && POS_LABELS[w.pos]) ? POS_LABELS[w.pos] : (w.pos || '');
            // [냐냐 요청] 관용구 문제는 한눈에 알아보게. 단어 하나가 아니라 표현을 쓰는 자리다.
            //   ⚠️ 어느 단어의 표현인지는 답을 가린 동안 적으면 안 된다 — 그 단어가 대개 정답
            //   안에 그대로 들어 있어서 답을 알려주는 꼴이 된다
            //   (예: '📘 관용구 · la línea' → 정답 'estar en la línea de [상황]').
            //   정답이 이미 드러난 화면(다시 쓰기)에서만 같이 적는다.
            const showIdiomBase = !!s.retry;
            const posHtml = w._isIdiomTask
                ? `<span class="inline-block text-[10px] font-black text-violet-600 bg-violet-100 border border-violet-200 rounded-lg px-2 py-0.5">📘 관용구${showIdiomBase ? ` · ${escapeHtml((w._idiomOf || {}).word || '')}` : ''}</span>`
                  //   [냐냐 지적] 질문인 표현이면 같이 알려준다 — 뜻만 봐서는 porque 인지 por qué 인지 모른다
                  + ((typeof idiomIsQuestion === 'function' && idiomIsQuestion(w.word))
                      ? ` <span class="inline-block text-[10px] font-black text-indigo-700 bg-indigo-100 border border-indigo-200 rounded-lg px-2 py-0.5">❓ 질문</span>` : '')
                : (posLabel
                    //   [냐냐 요청] 품사마다 단어장 카드와 같은 색으로 (2026-09-17).
                    //   ⚠️ 명사만은 성별 색(남 파랑·여 분홍)을 쓰지 않는다 — 답을 가린 채 묻는 자리라,
                    //      색이 el / la 를 알려주는 꼴이 된다. 명사는 회색 하나로 둔다.
                    ? `<span class="inline-block text-[10px] font-bold rounded-lg px-2 py-0.5 ${(w.pos === 'noun' || typeof posChipColor !== 'function') ? 'bg-slate-100 text-slate-600' : posChipColor(w)}">${escapeHtml(posLabel)}</span>`
                    : '');

            // [냐냐 요청] 익히기 바퀴 카드는 "퀴즈 정답 화면"과 같은 양식으로 정보를 전부 펼쳐서 보여줌
            //   (펴기/접기 없음. 관용구·예문·유의어·반의어·노트는 buildNotesHtml, 동사변형은 renderQuizConjugation이 담당)

            // [냐냐 요청] 바퀴별 카드 — 테스트(1·3): 가림(뜻만) / 익히기(2): 전체 정보 / 3바퀴 틀림: 정답 공개
            let cardHtml, inputLabel, placeholder;
            //   단어 설명(배지·관용구·노트·예문) — 2바퀴 카드와 3·4바퀴 틀린 뒤 다시 쓰기 카드가 같이 쓴다
            const showInfo = s.phase === 2 || !!s.retry;
            const badges = (showInfo && typeof buildWordBadgesHtml === 'function')
                ? buildWordBadgesHtml(w, { align: 'left', idiom: (w._isIdiomTask && w._idiomOf) ? { wordId: w._idiomOf.id, text: w.word } : null })
                : '';
            //   [냐냐 요청] 예문은 맨 밑으로 — 위쪽은 낱말·활용을 먼저 보는 자리로 둔다
            const notes = (showInfo && typeof buildNotesHtml === 'function') ? buildNotesHtml(w, { skipExample: true }) : '';
            const exampleOf = (w._isConjTask && w._conjOf) ? w._conjOf : w;
            const example = (showInfo && typeof buildExampleHtml === 'function') ? buildExampleHtml(exampleOf) : '';
            //   [냐냐 요청] 활용표를 관용구·노트 위로 올린다 — 이 바퀴에서 외울 게 그 표라
            //   아래에 두면 카드가 스크롤돼서 정작 안 보였다. 품사 칩만 낱말 옆에 남긴다.
            const parts = [notes, example].filter(x => x && x.trim());
            if (s.phase === 2) {
                //   [냐냐 요청] 활용형 문제는 익히기 바퀴에서 원형으로 — 뜻도 시제 꼬리표를 뗀 것으로
                const learnWord = writeRoundTarget(w, 2);
                const slotCue = (w._isConjTask && w._conjSlot)
                    ? (w._conjSlot.personLabel ? `${w._conjSlot.tenseLabel} · ${w._conjSlot.personLabel}` : (w._conjSlot.tenseLabel || '')) : '';
                const learnMean = (w._isConjTask && w._conjOf)
                    ? (w._conjOf.meaning || '') + (w._knewVerb && slotCue ? ` · ${slotCue}` : '')
                    : (w.meaning || '');
                //   [냐냐 지적] 원형 옆에 달았던 시제 배지는 뺐다 — 활용표를 위로 올린 뒤로는
                //   바로 밑 표 머리말('직설법 현재 · 틀린 꼴')이 같은 말을 하고 있다.
                const conjBack = (w._isConjTask && w._conjSlot)
                    ? (w._knewVerb
                        ? `<p class="text-[11px] font-bold text-indigo-500">동사(<b>${escapeHtml((w._conjOf && w._conjOf.word) || '')}</b>)는 알고 있어요 — 이 꼴을 익혀요</p>`
                        : `<p class="text-[11px] font-bold text-indigo-500">원형부터 익혀요</p>`)
                      + `<p class="text-[11px] font-bold text-slate-400">시험은 고른 시제에서 시제·인칭을 새로 뽑아 물어봐요 — 아래 표들도 같이 봐 두세요</p>`
                    : '';
                //   [냐냐 요청] 관용구는 어느 낱말에서 나온 표현인지 밑에 같이 보여준다 (2026-09-11).
                //   표현만 덩그러니 있으면 뿌리가 안 보인다. 활용형 과제에 원형을 보여주는 것과 같은 결이다.
                //   ⚠️ 익히기 바퀴(2)에서만 낸다. 1·3바퀴는 가리고 쓰는 자리라 알려주면 힌트가 된다.
                const idiomBack = (w._isIdiomTask && w._idiomOf && w._idiomOf.word)
                    ? `<p class="text-[11px] font-bold text-violet-500 break-words">📘 <b>${escapeHtml(w._idiomOf.word)}</b>${w._idiomOf.meaning ? `(${escapeHtml(w._idiomOf.meaning)})` : ''}에서 나온 표현이에요</p>`
                    : '';
                cardHtml = `
                    <div class="bg-slate-50 rounded-2xl border border-slate-200 p-5 space-y-1 max-h-[42vh] overflow-y-auto no-scrollbar">
                        <div class="text-left space-y-1">
                            <p class="text-2xl font-extrabold text-slate-900 break-words">${escapeHtml(learnWord)}</p>
                            <p class="text-sm font-bold text-slate-500 break-words">${escapeHtml(learnMean)}</p>
                            ${conjBack}
                            ${idiomBack}
                        </div>
                        ${badges && badges.trim() ? '<div class="border-t border-slate-200 my-2"></div>' + badges : ''}
                        <div id="write-conj-box" class="hidden"></div>
                        ${parts.length ? '<div class="border-t border-slate-100 my-3"></div>' + parts.join('<div class="border-t border-slate-100 my-3"></div>') : ''}
                        ${/* [냐냐 요청] 틀린 시제 말고 다른 시제들은 맨 밑으로 (2026-10-16) — 접힌 줄들이 위에 쌓여 관용구·노트가 안 보였다 */''}
                        <div id="write-conj-rest" class="hidden pt-3"></div>
                    </div>`;
                inputLabel = '보고 그대로 쓰세요 (엔터)';
                placeholder = learnWord;
            } else if (!s.retry) {
                //   3·4바퀴 활용형은 꼴을 새로 뽑았다 — 1바퀴와 다른 시제라 놀라지 않게 짚어 둔다 (writeRerollTask)
                const rerolled = s.phase >= 3 && w._isConjTask;
                cardHtml = `
                    <div class="bg-violet-50 rounded-2xl border border-violet-200 p-5 text-center space-y-1">
                        ${posHtml}
                        <p class="text-2xl font-extrabold text-violet-300 tracking-widest select-none">? ? ?</p>
                        ${writeMeaningHtml(w.meaning, 'text-base font-extrabold text-slate-800')}
                        ${rerolled ? `<p class="text-[11px] font-bold text-indigo-400">🎲 새로 뽑은 꼴</p>` : ''}
                    </div>`;
                inputLabel = '떠올려서 쓰세요 (엔터)';
                placeholder = '스페인어로...';
            } else {
                // [냐냐 요청] 내가 쓴 오답을 같이 보여줘서 어디가 틀렸는지 바로 비교
                const mine = (s.lastWrong || '').trim();
                //   [냐냐 요청] 동사는 방금 쓴 답으로 무엇을 쓸지 정한다 (2026-11-11) — 꼴만 틀렸으면 그 꼴, 동사를 몰랐으면 원형
                const ans = writeRetryTarget(s, w);
                const toBase = ans !== w.word;
                const ansMean = toBase ? ((w._conjOf && w._conjOf.meaning) || '') : w.meaning;
                const times = writeLaterRetryTimes(s) === 1 ? '한 번' : '2번';
                const conjCue = w._isConjTask
                    ? (toBase
                        ? `<p class="text-[11px] font-bold text-indigo-500 pt-1">원형부터 ${times} 써요 — 마지막 시험은 고른 시제에서 꼴을 새로 뽑아 물어요</p>`
                        : `<p class="text-[11px] font-bold text-indigo-500 pt-1">동사(<b>${escapeHtml((w._conjOf && w._conjOf.word) || '')}</b>)는 알고 있어요 — 이 꼴을 ${times} 써요</p>`)
                    : '';
                // [냐냐 요청] 틀린 자리만 빨갛게 — 어디가 다른지 눈으로 바로 보이게
                const mineHtml = mine
                    ? `<p class="text-xs font-bold text-slate-600 break-words">${(typeof charDiffOps === 'function') ? renderCharDiff(charDiffOps(mine, ans), 'user') : escapeHtml(mine)}</p>`
                    : `<p class="text-xs font-bold text-slate-300">(빈칸으로 제출했어요)</p>`;
                //   [냐냐 요청] 정답 쪽에도 표시 (2026-10-19) — 내 답 쪽 빨강은 '잘못·더 쓴 글자' 만 보여서,
                //   빠뜨린 글자(homre → hombre 의 b)는 어디에도 안 보였다. 정답에서 내가 안 쓴 글자를 초록 밑줄로.
                //   관사를 안 썼으면 관사는 표시하지 않는다 (관사는 안 써도 되는 자리라 '빠뜨림' 이 아니다)
                const artRe = /^(el\/la|los\/las|el|la|los|las|un|una|unos|unas)\s+/i;
                const artM = artRe.exec(ans);
                const ansHead = (artM && !artRe.test(mine)) ? artM[0] : '';
                const ansHtml = (mine && typeof charDiffOps === 'function')
                    ? escapeHtml(ansHead) + charDiffOps(mine, ans.slice(ansHead.length)).filter(([t]) => t === 'same' || t === 'ins')
                        .map(([t, ch]) => t === 'same' ? escapeHtml(ch) : `<span class="text-emerald-600 underline decoration-[3px] underline-offset-4">${escapeHtml(ch)}</span>`).join('')
                    : escapeHtml(ans);
                cardHtml = `
                    <div class="bg-rose-50 rounded-2xl border border-rose-200 p-5 text-center space-y-1">
                        ${posHtml}
                        <p class="text-2xl font-extrabold text-rose-600 break-words">${ansHtml}</p>
                        ${writeMeaningHtml(ansMean, 'text-sm font-bold text-slate-500')}
                        <div class="pt-2 mt-2 border-t border-rose-200 space-y-0.5">
                            <p class="text-[10px] font-bold text-slate-400">내가 쓴 답 <span class="font-normal">(빨강 = 잘못 쓴 글자 · 위 초록 밑줄 = 빠뜨렸거나 다르게 쓴 글자)</span></p>
                            ${mineHtml}
                        </div>
                        ${conjCue}
                        <p class="text-[10px] font-bold text-rose-400 pt-1">${s.phase === 3 ? '아쉬워요! 정답을 보고 2번 쓰고, 마지막 시험에서 다시 만나요' : '아쉬워요! 정답을 보고 한 번 더 쓰면 넘어가요'}</p>
                    </div>
                    ${/* [냐냐 요청] 틀린 뒤에도 2바퀴처럼 단어 설명을 같이 (2026-11-11) */''}
                    <div class="bg-slate-50 rounded-2xl border border-slate-200 p-4 space-y-1 max-h-[34vh] overflow-y-auto no-scrollbar">
                        ${badges && badges.trim() ? badges : ''}
                        <div id="write-conj-box" class="hidden"></div>
                        ${parts.length ? '<div class="border-t border-slate-100 my-3"></div>' + parts.join('<div class="border-t border-slate-100 my-3"></div>') : ''}
                        <div id="write-conj-rest" class="hidden pt-3"></div>
                    </div>`;
                inputLabel = s.phase === 3 ? '정답을 보고 2번 (엔터)' : '정답을 보고 한 번 더 (엔터)';
                placeholder = ans;
            }

            // [냐냐 요청] 1바퀴는 맞았는지 틀렸는지를 보여주고 넘어간다.
            //   예전엔 조용히 다음 단어로 넘어가서 채점이 됐는지조차 알 수 없었다.
            const fb = s.feedback;
            let feedbackHtml = '';
            if (fb) {
                const gainText = fb.gain === 1 ? '오타 고쳐서 +1' : (fb.gain === 2 ? '+2' : '');
                const mine = (fb.mine || '').trim();
                feedbackHtml = `
                    <div class="rounded-2xl border p-5 text-center space-y-1 ${fb.correct ? 'bg-emerald-50 border-emerald-200' : 'bg-rose-50 border-rose-200'}">
                        <p class="text-xs font-black ${fb.correct ? 'text-emerald-600' : 'text-rose-500'}">${fb.correct ? `✅ 정답! <span class="text-emerald-500">${gainText}</span>` : '❌ 아쉬워요'}</p>
                        <p class="text-2xl font-extrabold ${fb.correct ? 'text-emerald-700' : 'text-rose-600'} break-words">${escapeHtml(fb.answer)}</p>
                        ${fb.base ? `<p class="text-xs font-bold text-slate-400 break-words">원형 <b class="text-slate-600">${escapeHtml(fb.base)}</b></p>` : ''}
                        ${writeMeaningHtml(fb.meaning, 'text-sm font-bold text-slate-500')}
                        ${(!fb.correct && fb.why) ? `
                        <div class="pt-2 mt-2 border-t border-rose-200 text-xs">${fb.why}</div>` : ((!fb.correct && mine) ? `
                        <div class="pt-2 mt-2 border-t border-rose-200 space-y-0.5">
                            <p class="text-[10px] font-bold text-slate-400">내가 쓴 답</p>
                            <p class="text-xs font-bold text-rose-400 line-through break-words">${escapeHtml(mine)}</p>
                        </div>` : '')}
                        ${fb.correct ? '' : '<p class="text-[10px] font-bold text-rose-400 pt-1">2바퀴에서 다시 익혀요</p>'}
                        ${s.gradeStamp ? `<p class="text-[10px] font-semibold text-slate-300 pt-1">${escapeHtml(s.gradeStamp)}</p>` : ''}
                    </div>`;
            }

            body.innerHTML = wrap(`
                <div class="space-y-4">
                    <div>
                        <div class="flex items-center justify-between mb-1.5">
                            <span class="text-[11px] font-bold ${isTest ? 'text-violet-500' : 'text-slate-400'}">${s.phase === 1 ? '1바퀴 · 가리고 쓰기' : (s.phase === 2 ? '2바퀴 · 보고 쓰기' : (s.phase === 3 ? '3바퀴 · 중간 시험' : '4바퀴 · 마지막 시험'))} &nbsp;${s.index + 1} / ${s.pool.length}</span>
                            <span class="flex items-center gap-1.5">${dots}</span>
                        </div>
                        <div class="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                            <div class="h-full ${isTest ? 'bg-violet-500' : 'bg-indigo-500'} transition-all" style="width:${pct}%"></div>
                        </div>
                    </div>

                    ${fb ? feedbackHtml : cardHtml}

                    ${(!fb && s.hint) ? `<div class="bg-amber-50 border border-amber-200 rounded-2xl px-3 py-2.5 text-xs font-bold text-amber-800 leading-relaxed">
                        ${s.hint}
                        ${s.hintMine ? `<div class="mt-2 pt-2 border-t border-amber-200 flex items-baseline gap-2">
                            <span class="text-[10px] font-bold text-amber-600 shrink-0">내가 쓴 답</span>
                            <span class="text-xs font-bold text-slate-600 break-words">${writeRetryMineHtml(s, w)}</span>
                        </div>` : ''}
                    </div>` : ''}

                    ${fb ? `
                    <button id="write-next-btn" onclick="writeFirstRoundNext()" class="w-full ${fb.correct ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-rose-500 hover:bg-rose-600'} text-white py-3 rounded-xl text-sm font-bold transition-all active:scale-95">다음 (Enter) →</button>
                    ` : `
                    <div class="space-y-1.5">
                        <label class="block text-xs font-bold text-slate-500">${s.grading ? '<i class="fa-solid fa-spinner animate-spin"></i> 채점 중...' : inputLabel}</label>
                        <input id="write-practice-input" data-es type="text" autocomplete="off" autocapitalize="off" spellcheck="false"
                            onkeydown="writePracticeKeydown(event)" ${s.grading ? 'disabled' : ''}
                            class="w-full px-3 py-2.5 rounded-xl border-2 ${isTest && !s.retry ? 'border-violet-300 bg-violet-50/40 focus:ring-violet-400' : 'border-indigo-300 bg-indigo-50/40 focus:ring-indigo-400'} text-base font-bold focus:outline-none focus:ring-2 disabled:opacity-50"
                            placeholder="${escapeHtml(placeholder)}">
                        <p id="write-practice-hint" class="text-[11px] font-bold text-slate-400">${s.phase === 1 ? '유의어나 오타는 한 번 더 기회를 줘요' : ((s.phase >= 3 && !s.retry) ? '오타는 안 봐줘요 · 유의어만 한 번 더' : '악센트까지 정확히 써야 넘어가요')}${s.gradeStamp ? `<span class="ml-2 font-semibold text-slate-300">${escapeHtml(s.gradeStamp)}</span>` : ''}</p>
                    </div>`}

                    <div class="flex gap-2">
                        ${fb ? '' : `<button onclick="skipWritePractice()" class="flex-1 bg-slate-100 hover:bg-slate-200 text-slate-600 py-2.5 rounded-xl text-sm font-bold transition-all">건너뛰기</button>`}
                        <button onclick="closeWritePractice()" class="flex-1 bg-slate-100 hover:bg-slate-200 text-slate-600 py-2.5 rounded-xl text-sm font-bold transition-all">그만하기</button>
                    </div>
                </div>`);
            // [냐냐 요청] 익히기 바퀴에서 동사면 등록된 시제 전부 (퀴즈 정답 화면과 동일한 렌더러 재사용)
            //   [냐냐 요청] 시제 이름·규칙만 남기고 접어둔다 — 등록된 시제가 여섯이면
            //   표만으로 카드가 가득 차서 정작 낱말이 안 보였다. 궁금한 시제만 펴서 본다.
            //   [냐냐 지적] 틀린 시제는 맨 위에 펴 둔다 — 2바퀴는 퀴즈가 아니라 베껴 쓰는
            //   바퀴라, 불규칙 꼴이 화면에 있어야 외워진다. 이름만 적힌 배지로는 안 보인다.
            if ((s.phase === 2 || s.retry) && typeof renderQuizConjugation === 'function') {
                //   [냐냐 요청] 틀린 시제뿐 아니라 그 인칭 칸까지 짚는다 (2026-10-16)
                const askedTense = (w._isConjTask && w._conjSlot) ? { tenseKey: w._conjSlot.tense, person: w._conjSlot.person } : null;
                renderQuizConjugation(w, askedTense, 'write-conj-box',
                    { collapsed: true, openAsked: true, askedLabel: '틀린 꼴', only: 'asked' });
                //   [냐냐 요청] 3·4바퀴 시험은 고른 시제에서 새로 뽑아 묻는다 (2026-11-08) — 그 시제들 표는 펴 둔다
                renderQuizConjugation(w, askedTense, 'write-conj-rest',
                    { collapsed: true, only: 'rest', openKeys: (typeof ensureWriteTenses === 'function') ? ensureWriteTenses() : [] });
            }
            setTimeout(() => {
                const nextBtn = document.getElementById('write-next-btn');
                //   채점 결과 화면에선 '다음' 버튼에 포커스 — 폰은 버튼으로 옮기면 자판이 닫히니 붙잡이에 머문다
                if (nextBtn) { if (!(writeIsTouch() && document.activeElement && document.activeElement.id === 'write-kbd-keep')) nextBtn.focus(); return; }
                const el = document.getElementById('write-practice-input'); if (el) el.focus();
            }, 60);
            // [냐냐 요청] 익히기 바퀴(보고 쓰기)에선 매 시도마다 읽어줌 (1회차 제출 후 2회차에도 한 번 더).
            //   테스트 바퀴는 정답이 새어나가므로 안 읽음.
            //   [냐냐 지적] 활용형 문제는 화면·입력이 원형인데 소리만 활용형이라 어긋났다.
            //   둘 다 원형으로 맞춘다 (writeRoundTarget 이 그 바퀴에 쓸 말을 정한다).
            if (s.phase === 2 && typeof speakSpanishVoice === 'function') {
                setTimeout(() => speakSpanishVoice(writeRoundTarget(w, 2)), 120);
            }
            if (s.phase !== 1 && !s.examScope) writeSessionSnapshot();   // 2·3바퀴는 채점 저장이 드물어서 화면 그릴 때마다 메모리·새 저장소에만 싣는다
        }

        function skipWritePractice() {
            const s = writePracticeState;
            if (!s || s.grading) return;
            s.index++;
            s.done = 0;
            s.retry = false;
            s.lastWrong = '';
            s.retryReason = null;   // [냐냐 요청] 봐준 이유는 단어마다 초기화
            s.usedRetries = {}; s.synonymTried = []; s.knewVerbHint = false;
            s.hint = '';
            s.hintMine = '';
            s.feedback = null;
            renderWritePractice();
        }

        function writePracticeFlashWrong(el) {
            el.classList.add('border-red-400', 'bg-red-50');
            const hint = document.getElementById('write-practice-hint');
            if (hint) { hint.innerText = '다시 한 번 — 철자를 확인해 보세요'; hint.className = 'text-[11px] font-bold text-red-500'; }
            setTimeout(() => el.classList.remove('border-red-400', 'bg-red-50'), 500);
            el.select();
        }

        // [냐냐 요청] 쓰기 채점 정규화는 퀴즈와 같은 함수를 쓴다 (keepAccents=true).
        //   철자 연습이라 악센트만 살리고, 걷어내는 건 전부 같다 —
        //   자리표시자·한글·관사·문장부호. 예전엔 여기에 같은 정규식을 따로 들고 있다가
        //   관사 규칙이 한쪽만 바뀌어서 오답 설명이 어긋난 적이 있다.
        function normalizeWriteAnswer(s) { return normalizeSpanishAnswer(s, true); }
        function stripAccentMarks(s) {
            return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '');
        }
        //   [냐냐 요청] 슬래시로 갈린 답은 어느 쪽을 써도 인정한다 ("salir bien/mal")
        function writeAnswerMatches(userRaw, correctRaw) {
            //   [냐냐 지적] 'un montón' 을 'montón' 으로 써도 맞다고 하던 것 (indefiniteArticleMissing 참고)
            if (typeof indefiniteArticleMissing === 'function' && indefiniteArticleMissing(userRaw, correctRaw)) return false;
            if (normalizeWriteAnswer(userRaw) === normalizeWriteAnswer(correctRaw)) return true;
            return (typeof spanishAnswerMatches === 'function') && spanishAnswerMatches(userRaw, correctRaw, true);
        }

        // 같은 뜻이지만 다른 표현을 썼을 때 보여줄 안내.
        //   관용구면 '이 낱말을 써서' 로 좁혀준다 — 표현이 여럿이라 그냥 '다시'로는 못 맞힌다.
        //   [냐냐 요청] 힌트는 오타 힌트와 같은 '앞글자' 방식으로 준다.
        //   정답 표현에서 낱말을 골라 짚어주면 두 낱말짜리는 거의 답이고,
        //   등록된 단어를 통째로 알려줘도 그 단어가 대개 표현 안에 그대로 들어 있다.
        //   그래서 그 단어의 앞글자만 흘린다 (writePrefixHint 가 마지막 글자는 남겨둔다).
        function writeSynonymHint(userAnswer, w, fallback) {
            if (w && w._isIdiomTask) {
                //   [냐냐 지적] 힌트가 표현이 아니라 그 표현이 딸린 **단어** 의 앞글자였다 (2026-10-02).
                //   'de cuando en cuando'(cuando 밑)에 'de vez en cuando' 를 쓰면 "c 로 시작하는 단어를 써서" 가 떴다.
                //   다른 문제처럼 **표현 자체** 의 앞글자를 알려준다 (de vez… 를 썼으면 'de c').
                const p = writePrefixHint(userAnswer, w.word);
                if (p) return `💡 그것도 통하는 말이에요! 이번엔 외우려던 표현으로 — ${hintStartHtml(p)}`;
                return `💡 그것도 통하는 말이에요! 이번엔 외우려던 그 표현으로 써볼까요?`;
            }
            return fallback || `💡 그것도 같은 뜻이에요! 다른 단어를 생각해 볼까요?`;
        }
        // 악센트만 틀린 경우 — 봐주지는 않고 '한 번 더' 기회를 준다
        function writeAccentOnlyMiss(userRaw, correctRaw) {
            const u = normalizeWriteAnswer(userRaw);
            if (!u || writeAnswerMatches(userRaw, correctRaw)) return false;
            //   갈림이 있으면 그 꼴들과도 대본다 ("salir mal" 을 악센트만 틀리게 쓴 것도 같은 대접)
            const cands = (typeof spanishAnswerVariants === 'function')
                ? spanishAnswerVariants(correctRaw, true) : [normalizeWriteAnswer(correctRaw)];
            if (cands.some(c => stripAccentMarks(u) === stripAccentMarks(c))) return true;
            //   틀을 채워 쓴 답도 악센트만 빼면 맞는 경우 (templateFilledMatches)
            return (typeof templateFilledMatches === 'function') && templateFilledMatches(userRaw, correctRaw, false);
        }

        // [냐냐 지적] 채점이 오래 걸린다. 재보니 AI 한 번 왕복이 빠를 때 1초, 밀릴 땐 5~8초다.
        //   그런데 되묻는 경우의 대부분은 '철자가 살짝 틀린 것' 이고, 그건 AI 없이도 안다 —
        //   AI 프롬프트가 쓰는 기준("정답을 쓰려다 서너 글자 안쪽으로 틀림")과 같은 잣대를 여기서 쓴다.
        //   그러면 오타는 기다림 없이 그 자리에서 되묻고, AI 는 '다른 낱말을 썼나(유의어)' 를
        //   가려야 할 때만 부른다. 유의어는 대개 철자가 멀어서 여기 안 걸린다.
        //   ⚠️ 네 글자 미만은 건드리지 않는다 — 짧은 낱말은 두 글자만 달라도 아예 다른 낱말이다.
        //   ⚠️ 한 글자 차이(+ 붙은 두 글자가 뒤바뀐 것)까지만 오타로 본다. 두 글자가 진짜로 다르면
        //      televisor ↔ televisión 처럼 '다른 진짜 낱말' 일 수 있어서 그건 AI 에게 넘긴다.
        function writeLooksLikeTypo(userRaw, correctRaw) {
            if (typeof levenshtein !== 'function') return false;
            const u = normalizeWriteAnswer(userRaw), c = normalizeWriteAnswer(correctRaw);
            if (!u || !c || c.length < 4) return false;
            // [냐냐 지적] 여전히 느리다 → 두 글자까지 오타로 본다. 대신 안전장치를 하나 둔다:
            //   내가 쓴 답이 단어장에서 '어떤 낱말' 로 알아들어지면 그건 오타가 아닐 수 있다.
            //   (esperando 를 물었는데 esperado — 같은 동사 다른 활용, 또는 아예 다른 낱말)
            //   그런 건 판정이 갈리는 자리라 그대로 AI 에게 맡긴다.
            //   [냐냐 요청] 단, **한 글자** 차이면 다른 낱말이 돼도 오타로 본다 (2026-10-21) — perro 를 쓰려다 pero 가 된 건 대개 손 미끄러짐.
            //   고쳐 맞혀도 오타 대접(+1)이라 공짜는 아니다. 두 글자부터는 진짜로 헷갈렸을 수 있어 AI 에게 맡긴다.
            const d = levenshtein(u, c);
            if (d > 1 && typeof findVocabWordByForm === 'function' && findVocabWordByForm(userRaw)) return false;
            return d > 0 && d <= 2;
        }

        // [냐냐 요청] 내가 이미 등록해 둔 유의어면 AI 에게 물을 것도 없다 — 답이 단어장에 있다.
        //   (유의어만. 반의어는 뜻이 반대라 봐주면 안 된다)
        function writeRegisteredSynonym(userRaw, w) {
            const base = (w && (w._idiomOf || w._conjOf || w)) || w;
            const list = (base && Array.isArray(base.synonyms)) ? base.synonyms : [];
            if (!list.length || typeof vocabulary === 'undefined') return null;
            const u = normalizeWriteAnswer(userRaw);
            if (!u) return null;
            for (const sy of list) {
                if (!sy || sy.type === 'antonym') continue;
                const v = vocabulary.find(x => x.id === sy.id);
                if (v && normalizeWriteAnswer(v.word) === u) return v;
            }
            //   [냐냐 지적] 활용형 문제는 원형이 아니라 활용형으로 쓴다 — despertarse 과거분사에
            //   levantado 라고 쓰면 levantarse 의 꼴이다 (2026-09-29). 유의어들의 활용형까지 본다.
            if (w && w._isConjTask && typeof registeredSynonymByForm === 'function') {
                return registeredSynonymByForm(userRaw, base);
            }
            return null;
        }

        // [냐냐 요청] 유의어 짝에 적어둔 '차이' 를 정답 쪽 / 내가 쓴 쪽으로 가른다 (2026-09-28).
        //   글은 'feliz : 마음속 지속적 행복 | alegre : 겉으로 드러나는 밝음' 꼴이다 (AI 추천이 이 꼴로 채운다).
        //   정답 단어의 기록에 있으면 그걸, 없으면 유의어 쪽 기록에서 거꾸로 찾는다.
        //   ⚠️ 정답 쪽 이름은 돌려주지 않는다 — 그대로 보여주면 답이 드러난다.
        //   정답 쪽 설명을 못 찾으면 null (부르는 쪽이 예전 안내로 돌아간다).
        function writeSynonymDiff(w, syn) {
            const base = (w && (w._idiomOf || w._conjOf || w)) || w;
            if (!base || !syn) return null;
            const find = (from, toId) => ((from && Array.isArray(from.synonyms)) ? from.synonyms : [])
                .find(x => x && x.id === toId && String(x.difference || '').trim());
            const rec = find(base, syn.id) || find(syn, base.id);
            const text = rec ? String(rec.difference).trim() : '';
            if (!text) return null;
            const key = (x) => normalizeWriteAnswer(String(x || '').replace(/\([^)]*\)/g, ' '));
            const baseKey = key(base.word), synKey = key(syn.word);
            let target = '', mine = '';
            text.split('|').forEach(part => {
                const at = part.indexOf(':');
                if (at < 0) return;
                const who = key(part.slice(0, at)), desc = part.slice(at + 1).trim();
                if (!desc) return;
                if (who && who === baseKey) target = desc;
                else if (who && who === synKey) mine = desc;
            });
            return target ? { target, mine } : null;
        }

        // [냐냐 요청] 활용형 문제를 틀리면 2바퀴(익히기)는 '원형' 으로 익힌다 (2026-09-03).
        //   활용을 틀렸다는 건 대개 원형부터 흔들린다는 뜻이라, 익히기 바퀴에서 뿌리를 잡는다.
        //   3바퀴는 2바퀴와 같은 꼴로 묻는다 — 꼴만 틀렸으면 1바퀴의 그 시제, 동사를 몰랐으면 원형 (writeRoundTarget).
        //   과제 하나를 가리키는 열쇠. 같은 단어라도 관용구·활용형은 다른 과제라 글자까지 본다.
        //   [냐냐 요청] 활용형을 틀렸다고 알려줄 때 원형도 같이 적는다 — 활용형만 보면
        //   어느 동사였는지 몰라서 '뭘 틀렸는지' 가 안 남는다.
        function writeBaseForm(w) {
            return (w && w._isConjTask && w._conjOf && w._conjOf.word) ? w._conjOf.word : '';
        }

        //   일지 목록에 남길 열쇠 — 관용구는 표현 열쇠로, 단어는 그 id 로
        function writeTaskKey(w) {
            if (w && w._isIdiomTask && w._idiomOf && typeof idiomKey === 'function') return idiomKey(w._idiomOf.id, w.word);
            return w ? w.id : null;
        }
        //   [냐냐 요청] 오늘의 복습에서 푼 것만 '복습', 스스로 돌린 쓰기는 '연습' (2026-09-18)
        function writeLogKind(s) {
            return (s && s.isTodayReview) ? 'review' : 'practice';
        }
        //   ⚠️ 이 값이 writeSession 의 칸 이름이 된다. 서버는 . # $ [ ] / 가 든 칸 이름을 통째로 거절해서
        //   'de manga larga/corta' 를 틀린 창의 저장이 새로고침 때까지 전부 멈췄다 (2026-11-03)
        function writeFailKeySafe(k) {
            return String(k).replace(/[.#$\[\]\/]/g, '_');
        }
        function writeFailKey(w) {
            if (w && w._failKey) return w._failKey;   // 3·4바퀴에서 꼴을 새로 뽑은 과제 — 처음 과제의 열쇠 (writeRerollTask)
            return writeFailKeySafe(String((w && w.id) || '') + '::' + String((w && w.word) || ''));
        }
        //   고치기 전에 이 기기에 저장된 판에는 옛 칸 이름이 남아 있을 수 있다 — 불러올 때 바꿔 둔다
        function writeSessionSafeKeys(ws) {
            if (!ws) return ws;
            ['failedOnce', 'gradeBeforeFail', 'gradFail'].forEach(f => {
                if (!ws[f]) return;
                const out = {};
                Object.keys(ws[f]).forEach(k => { out[writeFailKeySafe(k)] = ws[f][k]; });
                ws[f] = out;
            });
            return ws;
        }

        //   [냐냐 요청] 동사는 알고 꼴만 틀렸으면(_knewVerb) 2바퀴도 그 활용형으로 익힌다 (2026-10-29).
        //   동사 자체를 못 떠올렸을 때만 원형으로 — 뿌리부터 잡아야 하는 건 그때뿐이다.
        //   3·4바퀴 시험은 꼴을 새로 뽑아 묻는다 (writeRerollTask) — 원형으로 묻지 않는다.
        function writeRoundTarget(w, phase) {
            if (phase === 2 && w && w._isConjTask && !w._knewVerb && w._conjOf && w._conjOf.word) return w._conjOf.word;
            return (w && w.word) || '';
        }

        // ============================================================
        // [냐냐 요청] 쓰기 복습 네 바퀴 (2026-11-08)
        //   1 시험 → 2 익히기(연달아 2번) → 3 중간 시험 → (틀리면 바로 2번 쓰기) → 4 마지막 시험(3바퀴에서 틀린 것만)
        //   · 3·4바퀴는 오타를 안 봐준다. 유의어만 한 번 되묻는다 (비슷한 뜻이 둘일 수 있어서 — 등록 유의어, 아니면 AI).
        //   · 활용형 과제는 3·4바퀴마다 고른 시제 안에서 시제·인칭을 새로 뽑는다 — 1바퀴에 물은 꼴 하나만 외워서
        //     맞히는 걸 막는다. 되도록 바로 전에 물은 꼴은 피한다.
        //   · 점수(그 단어 합): 3바퀴에서 맞힘 −1.5 · 마지막 시험에서 맞힘 −2 · 끝내 틀림 −2.5
        //   ⚠️ 꼴을 새로 뽑으면 글자가 바뀐다. '1바퀴에서 이미 −2 를 적었다'(failedOnce) · 졸업 실패 같은 기록은
        //      writeFailKey(과제 글자 포함)에 묶여 있어서, 새 과제에 처음 열쇠(_failKey)를 넘겨 둔다.
        //      안 그러면 다른 문제로 보고 −2 와 곡선을 또 적는다.
        // ============================================================
        function writeRerollTask(w) {
            if (!w || !w._isConjTask || !w._conjOf) return w;
            const prev = w._conjSlot || {};
            let slot = null;
            for (let i = 0; i < 8; i++) {
                const s2 = pickConjSlot(w._conjOf);
                if (!s2) break;
                slot = s2;
                if (s2.tense !== prev.tense || s2.person !== prev.person) break;
            }
            if (!slot) return w;
            const t = makeWriteConjTask(w._conjOf, slot);
            t._failKey = writeFailKey(w);
            if (w._knewVerb) t._knewVerb = true;
            return t;
        }

        function writePracticeKeydown(e) {
            if (e.key !== 'Enter') return;
            e.preventDefault();
            const s = writePracticeState;
            const el = document.getElementById('write-practice-input');
            if (!s || s.grading) return;              // AI 채점 중이면 엔터 무시
            if (s.feedback) { writeFirstRoundNext(); return; }  // 채점 결과를 보고 있으면 엔터로 다음
            if (!el) return;
            const w = s.pool[s.index];
            //   2바퀴에서 활용형 문제는 원형을 쓴다 (writeRoundTarget)
            //   [냐냐 요청] 2바퀴에서 물어본 그 꼴(틀린 꼴)로 써도 받아 준다 (2026-10-16) — 원형이든 그 꼴이든
            //   [냐냐 요청] 3·4바퀴에서 틀린 뒤 다시 쓰기는 정한 꼴 하나만 받는다 (2026-11-11, 11/8 엔 아무거나) —
            //   꼴만 틀렸으면 그 꼴, 동사를 몰랐으면 원형 (writeRetryTarget). 아무거나 받으면 꼴을 익히는 자리가 안 된다.
            const isMatch = s.retry
                ? writeAnswerMatches(el.value, writeRetryTarget(s, w))
                : (writeAnswerMatches(el.value, writeRoundTarget(w, s.phase))
                    || (s.phase === 2 && w && w._isConjTask && (writeAnswerMatches(el.value, w.word)
                        || (w._conjOf && w._conjOf.word && writeAnswerMatches(el.value, w._conjOf.word)))));

            // ── 2바퀴: 보면서 2번 쓰기 (익히기 — 점수 없음) ──
            if (s.phase === 2) {
                if (isMatch) {
                    s.done++;
                    if (s.done >= WRITE_PRACTICE_TIMES) { s.index++; s.done = 0; }
                    else el.value = '';
                    renderWritePractice();
                } else {
                    writePracticeFlashWrong(el);
                }
                return;
            }

            // ── 3·4바퀴에서 틀린 뒤 '정답 보고 쓰기' — 정확히 써야 넘어감 (점수 없음). 3바퀴는 2번, 4바퀴는 1번 ──
            if (s.retry) {
                if (isMatch) {
                    s.done++;
                    if (s.done < writeLaterRetryTimes(s)) { el.value = ''; renderWritePractice(); return; }
                    s.retry = false; s.lastWrong = ''; s.index++; s.done = 0;
                    s.hint = ''; s.hintMine = '';   // 지난 안내를 걷는다 (아래 [냐냐 지적] 참고)
                    renderWritePractice();
                }
                else writePracticeFlashWrong(el);
                return;
            }

            // [냐냐 요청] 빈칸으로 엔터를 치면 바로 넘기지 않고 한 번 물어본다 (가리고 쓰는 바퀴만).
            //   손이 미끄러져 엔터를 친 것과 정말 모르겠는 것을 가른다. 한 번 더 치면 그때 넘어간다.
            //   ⚠️ 물어본 자리를 '몇 번째 문제의 몇 바퀴' 로 기억한다 — 그래야 다음 단어에서 다시 묻는다.
            if (!el.value.trim()) {
                const askKey = s.index + ':' + s.phase;
                if (s.blankAskKey !== askKey) {
                    s.blankAskKey = askKey;
                    s.hint = '✏️ 빈칸이에요. 정말 모르겠으면 <b>한 번 더 엔터</b>를 치세요 — 모르는 것으로 넘어가요.';
                    s.hintMine = '';
                    renderWritePractice();
                    return;
                }
            } else if (s.blankAskKey === s.index + ':' + s.phase) {
                s.blankAskKey = null;      // 뭔가 쓰고 냈으면 빈칸 안내는 걷는다 (채점 중에 남아 있으면 헷갈린다)
                s.hint = '';
            }

            // ── 1바퀴: 가리고 쓰기 (테스트) — 퀴즈 주관식과 같은 채점 경로 ──
            if (s.phase === 1) { gradeWriteFirstRound(el.value); return; }

            // [냐냐 지적] 3바퀴는 안내문을 걷는 자리가 없었다 (2026-09-07).
            //   1바퀴는 채점 뒤 writeFirstRoundNext 가 s.hint 를 지우는데, 3바퀴는 여기서
            //   바로 채점하고 끝나서 '빈칸이에요…' 안내가 다음 단어까지 따라다녔다.
            //   (빈칸으로 엔터를 두 번 치면 위 else-if 를 안 거치고 여기로 떨어진다)
            s.hint = ''; s.hintMine = '';
            gradeWriteLaterRound(el.value);
        }

        //   틀린 뒤 정답 보고 쓰는 횟수 — 3바퀴(중간 시험)는 2번(익히기와 같게), 4바퀴(마지막)는 1번
        function writeLaterRetryTimes(s) {
            return (s && s.phase === 3) ? WRITE_PRACTICE_TIMES : 1;
        }

        //   [냐냐 요청] 3·4바퀴에서 틀린 동사는 방금 쓴 답으로 다시 쓸 꼴을 정한다 (2026-11-11).
        //   같은 동사의 다른 꼴(원형 포함)이나 그 꼴의 철자 실수면 = 동사는 안다 → 그 꼴. 다른 낱말·빈칸이면 → 원형.
        //   (1바퀴의 _knewVerb 와 같은 결 — 거긴 오타 기회가 있어 오타로 보고, 여긴 철자 실수도 '꼴을 틀린 것' 으로 본다)
        function writeRetryKnewVerb(w, mine) {
            if (!w || !w._isConjTask || !w._conjOf) return true;
            const m = String(mine || '').trim();
            if (!m) return false;
            const hit = (typeof findVocabWordByForm === 'function') ? findVocabWordByForm(m) : null;
            if (hit && hit.id === w._conjOf.id) return true;
            return writeLooksLikeTypo(m, w.word) || writeLooksLikeTypo(m, w._conjOf.word);
        }
        function writeRetryTarget(s, w) {
            if (w && w._isConjTask && w._conjOf && w._conjOf.word && s && s.retryBase) return w._conjOf.word;
            return w ? w.word : '';
        }

        // [냐냐 요청] 3·4바퀴는 오타를 안 봐주고 유의어만 한 번 되묻는다 (2026-11-08) — 비슷한 뜻의 낱말이 둘일 수 있다.
        //   돌려주는 것: 'correct' (AI 가 맞다고 함) · 되물을 안내 글 · '' (그대로 채점)
        //   등록 유의어·뜻이 통째로 같은 등록 낱말은 AI 없이, 그 밖은 AI 에게 묻는다.
        //   ⚠️ 오타·같은 낱말의 다른 꼴은 AI 를 부를 것도 없이 그대로 채점한다 — 그게 이 바퀴가 묻는 바로 그것이다.
        async function writeLaterSynonymCheck(userAnswer, w) {
            const s = writePracticeState;
            if (writeLooksLikeTypo(userAnswer, w.word) || (w._isIdiomTask && idiomOneWordTypo(userAnswer, w.word))) return '';
            const baseW = w._idiomOf || w._conjOf || w;
            const hit = (typeof findVocabWordByForm === 'function') ? findVocabWordByForm(userAnswer) : null;
            if (hit && baseW && hit.id === baseW.id) return '';
            const start = () => { const p = writePrefixHint(userAnswer, writeHintBase(w)); return p ? ' ' + hintStartHtml(p) : ''; };
            const syn = writeRegisteredSynonym(userAnswer, w);
            if (syn) return `💡 <b>${escapeHtml(syn.word)}</b> 도 맞는 말이지만, 지금 외우려는 건 다른 낱말이에요.${start()} 다시 한 번 써볼까요?`;
            if (typeof registeredSameMeaningWord === 'function' && registeredSameMeaningWord(userAnswer, w)) {
                return `💡 그것도 같은 뜻이에요! 지금 외우려는 다른 낱말을 떠올려 볼까요?${start()}`;
            }
            if (typeof aiGradeSubjective !== 'function' || !s) return '';
            s.grading = true;
            renderWritePractice();
            let ai = null;
            try { ai = await aiGradeSubjective(userAnswer, { word: w }); } catch (err) { console.warn(err); }
            s.grading = false;
            const gi = (typeof lastAiGradeInfo !== 'undefined') ? lastAiGradeInfo : null;
            s.gradeStamp = gi ? `채점 ${gi.m ? gi.m + ' · ' : '실패 · '}${gi.s}초` : '';
            if (!ai) return '';
            const v = String(ai.verdict || '').toLowerCase();
            if (v === 'correct' && !(typeof phraseAnswerIncomplete === 'function' && phraseAnswerIncomplete(userAnswer, w.word))) return 'correct';
            if (v === 'synonym' && (typeof synonymClaimIsReal !== 'function' || synonymClaimIsReal(userAnswer, w, ai.answerMeaning))) {
                return `💡 그것도 같은 뜻이에요! 지금 외우려는 다른 낱말을 떠올려 볼까요?${start()}`;
            }
            return '';
        }

        async function gradeWriteLaterRound(userRaw) {
            const s = writePracticeState;
            if (!s) return;
            const w = s.pool[s.index];
            if (!w) return;
            s.gradeStamp = '';
            const userAnswer = (typeof collapseAltShorthand === 'function') ? collapseAltShorthand(String(userRaw || '').trim(), w.word) : String(userRaw || '').trim();
            let isMatch = writeAnswerMatches(userAnswer, w.word);
            const key = writeFailKey(w);
            if (!isMatch && userAnswer) {
                s.laterSyn = s.laterSyn || {};
                const synKey = s.phase + ':' + key;
                if (!s.laterSyn[synKey]) {
                    const r = await writeLaterSynonymCheck(userAnswer, w);
                    if (writePracticeState !== s || s.pool[s.index] !== w) return;   // 채점 중에 나갔거나 넘어갔다
                    if (r === 'correct') isMatch = true;
                    else if (r) {
                        s.laterSyn[synKey] = true;
                        s.hint = r; s.hintMine = userAnswer;
                        const inp = document.getElementById('write-practice-input');
                        if (inp) inp.value = '';
                        renderWritePractice();
                        return;
                    }
                }
            }
            const final = s.phase === 4;

            // ── 3·4바퀴: 다시 가리고 쓰기 ──
            //   [냐냐 요청] 1바퀴에서 틀린 단어의 기록을 여기서 한꺼번에 반영한다.
            //   correct:false 로 부르는 건 "1바퀴에서 못 떠올렸다"는 사실을 지금 적는 것이다 —
            //   오답 횟수·틀린 날짜가 남고 망각곡선이 한 칸 뒤로 간다. 3바퀴에서 맞혔다고
            //   취소되지 않는다 (2바퀴에서 답을 보고 온 거라 기억했다는 증거가 아니다).
            //   [냐냐 요청] 델타는 맞혀도 마이너스다: 맞히면 −1, 끝내 틀리면 −2.
            //   1바퀴에서 못 떠올린 단어라 '아는 단어'로 볼 수 없다. 2바퀴에서 답을 보고
            //   두 번 베껴 쓴 뒤에 맞힌 것이라 기억했다는 증거가 아니다.
            //   그래도 다시 붙잡긴 했으니 끝내 틀린 −2 와는 구분해 준다.
            // [냐냐 지적] 관용구 과제는 단어 곡선을 건드리면 안 된다 — 그 표현은 제 곡선을 따로 갖는다.
            //   (1바퀴에서 이미 idiomReviewDemote 로 그 표현의 곡선을 뒤로 밀어뒀다)
            //   퀴즈와 단어 빈칸은 skipReviewDate 로 빼고 있었는데 여기만 빠져 있었다.
            const idiomTask = !!w._isIdiomTask;
            // [냐냐 지적] 1바퀴에서 틀린 순간 −2 와 곡선을 이미 적었다. 여기서는 차액만 반영한다:
            //   3바퀴에서 맞히면 +1 (합 −1), 끝내 틀리면 더할 게 없다 (합 −2). 곡선은 다시 안 민다.
            const already = !!s.failedOnce[key];
            //   [냐냐 요청] 3바퀴 오타 기회(2026-10-21)는 없앴다 (2026-11-08) — 3·4바퀴는 오타를 안 봐준다.
            //   그 자리의 −2 (예전 '3바퀴 오타 고쳐 맞힘') 는 이제 '마지막 시험에서 맞힘' 이다.
            if (isMatch) {
                const shift = withTaskGradeShift(w, () => {
                    if (typeof addWordScore !== 'function') return;
                    // ⚠️ 1바퀴에서 이미 적었으면 여기서는 '점수 차액'만 돌려준다.
                    //   correct 를 넘기면 오답 횟수가 두 번 세어지고 곡선도 또 뒤로 간다.
                    const idiomOf = idiomTask ? { wordId: (w._idiomOf || {}).id, text: w.word } : null;
                    //   [냐냐 요청] 중간 시험에서 맞히면 합이 −1.5 (2026-09-17, 예전 −1): 1바퀴 −2 에 +0.5 를 돌려준다
                    //   마지막 시험에서 맞히면 합 −2: 1바퀴 −2 에 더할 것 없음 (2026-11-08)
                    const back = final ? 0 : 0.5;
                    if (already) { if (back) addWordScore(w.id, back, { correctCount: 0, wrongCount: 0, skipReviewDate: true, idiom: idiomOf }); }
                    else addWordScore(w.id, -2 + back, { correct: false, skipReviewDate: idiomTask, idiom: idiomOf });
                });
                if (already && s.gradeBeforeFail && s.gradeBeforeFail[key] != null) shift.gradeBefore = s.gradeBeforeFail[key];
                if (!already && !idiomTask && typeof markWordReviewedToday === 'function') markWordReviewedToday(w.id, false);
                if (!already && typeof logAction === 'function') logAction(writeLogKind(s), null, writeTaskKey(w));
                s.results.push({ word: w.word, meaning: w.meaning || '', baseWord: (w._idiomOf || w._conjOf || w).word, baseMeaning: (w._idiomOf || w._conjOf || w).meaning || '', isIdiom: !!w._isIdiomTask, correct: true, firstTry: false, gain: final ? -2 : -1.5, gradFail: !!(s.gradFail || {})[key], ...shift });
                s.hint = ''; s.hintMine = '';
                s.index++;
                s.done = 0;
            } else if (!final) {
                // ── 3바퀴(중간 시험)에서 틀림 → 그 자리에서 정답 보고 2번 쓰고, 마지막 시험으로 ──
                //   점수는 아직 안 매긴다 — 마지막 시험 결과로 합이 정해진다 (−2 / −2.5).
                //   1바퀴 기록이 없으면(옛 이어하기) 1바퀴 몫(−2·곡선)을 지금 적어 둔다 — 마지막 시험은 차액만 얹는다.
                if (!already) {
                    const idiomOf = idiomTask ? { wordId: (w._idiomOf || {}).id, text: w.word } : null;
                    if (typeof addWordScore === 'function') addWordScore(w.id, -2, { correct: false, skipReviewDate: idiomTask, idiom: idiomOf });
                    if (!idiomTask && typeof markWordReviewedToday === 'function') markWordReviewedToday(w.id, false);
                    if (typeof logAction === 'function') logAction(writeLogKind(s), null, writeTaskKey(w));
                    s.failedOnce[key] = true;
                }
                s.finalPool = s.finalPool || [];
                s.finalPool.push(w);
                s.retry = true; s.done = 0;
                s.lastWrong = userAnswer;
                s.retryBase = !writeRetryKnewVerb(w, userAnswer);
                if (typeof speakSpanishVoice === 'function') setTimeout(() => speakSpanishVoice(writeRetryTarget(s, w)), 150);
            } else {
                s.wrongCount++;
                s.retry = true; s.done = 0;
                s.lastWrong = userAnswer;   // [냐냐 요청] 다시 쓰기 화면에 내가 쓴 오답 보여주기
                s.retryBase = !writeRetryKnewVerb(w, userAnswer);
                const shift = withTaskGradeShift(w, () => {
                    if (typeof addWordScore !== 'function') return;
                    const idiomOf = idiomTask ? { wordId: (w._idiomOf || {}).id, text: w.word } : null;
                    //   [냐냐 요청] 끝내 틀리면 합 −2.5 (2026-09-21, 예전 −2).
                    //   익혀서 맞힌 −1.5 와 0.5 밖에 차이가 안 나서, 3바퀴에서 붙잡았는지가 점수에 안 남았다.
                    //   ⚠️ 1바퀴에서 이미 −2 를 적었으면 여기서는 −0.5 만 더 얹는다 (맞힌 쪽의 +0.5 와 같은 모양).
                    //      오답 횟수와 곡선은 그때 이미 밀었으므로 다시 세지 않는다.
                    if (already) addWordScore(w.id, -0.5, { correctCount: 0, wrongCount: 0, skipReviewDate: true, idiom: idiomOf });
                    else addWordScore(w.id, -2.5, { correct: false, skipReviewDate: idiomTask, idiom: idiomOf });
                });
                if (already && s.gradeBeforeFail && s.gradeBeforeFail[key] != null) shift.gradeBefore = s.gradeBeforeFail[key];
                if (!already && !idiomTask && typeof markWordReviewedToday === 'function') markWordReviewedToday(w.id, false);
                if (!already && typeof logAction === 'function') logAction(writeLogKind(s), null, writeTaskKey(w));
                s.results.push({ word: w.word, meaning: w.meaning || '', baseWord: (w._idiomOf || w._conjOf || w).word, baseMeaning: (w._idiomOf || w._conjOf || w).meaning || '', isIdiom: !!w._isIdiomTask, correct: false, firstTry: false, gain: -2.5, gradFail: !!(s.gradFail || {})[key], ...shift });
                //   [냐냐 지적] 3바퀴에서 틀렸을 때는 안 읽어줬다 (2026-09-21).
                //   1바퀴 오답과 같은 자리다 — 화면에 정답이 이미 떠 있으니 새어나갈 게 없다.
                if (typeof speakSpanishVoice === 'function') {
                    setTimeout(() => speakSpanishVoice(writeRetryTarget(s, w)), 150);
                }
            }
            writePracticeSave();
            renderWritePractice();
        }

        // ============================================================
        // [냐냐 요청] 1바퀴(테스트) 채점 — 퀴즈 주관식과 같은 대접을 해준다.
        //   유의어를 썼거나 철자가 살짝 틀렸으면 한 번 더 쓸 기회를 주고,
        //   판정은 AI에게 맡긴다 (키가 없거나 실패하면 로컬 채점으로 폴백).
        //   점수도 퀴즈 주관식과 같은 값: 바로 정답 +2 / 유의어 후 정답 +2 / 오타 후 정답 +1
        // ============================================================
        //   [냐냐 요청] 900 → 600. 맞힌 건 확인만 되면 되니 더 기다릴 이유가 없다
        const WRITE_FEEDBACK_MS = 600;   // 정답은 잠깐 보여주고 알아서 넘어간다

        // [냐냐 요청] 쓰기 복습으로도 마스터가 되고 약점으로도 떨어지는데, 결과 화면이
        //   맞은/틀린 것만 보여줘서 그 변화를 알 수가 없었다. 점수를 매기기 전후의 등급을
        //   재두었다가 결과 화면에서 짚어준다.
        //   (재는 것도 그리는 것도 core.js 의 withGradeShift / gradeShiftHtml 을 같이 쓴다)
        //   과제의 지금 곡선 칸 — 관용구는 그 표현의 곡선, 나머지는 단어 곡선. inCurve 는 한 번이라도 틀려 곡선에 들어왔는지.
        function writeCurveSpot(w) {
            if (w._isIdiomTask && w._idiomOf) {
                const rec = (idiomReview || {})[idiomKey(w._idiomOf.id, w.word)];
                return { stage: rec ? (rec.stage || 0) : 0, inCurve: !!(rec && rec.lastWrongDate) };
            }
            const real = (vocabulary || []).find(v => v.id === w.id);
            return { stage: real ? (real.reviewStage || 0) : 0, inCurve: !!(real && real.lastWrongDate) };
        }
        function writeFirstRoundPass(w, gain) {
            const s = writePracticeState;
            //   [냐냐 요청] 이번에 곡선을 졸업했는지 결과 화면에 짚는다 (2026-09-23) — 밀기 전후 칸을 잰다
            const curveStage = () => writeCurveSpot(w).stage;
            const stageBefore = curveStage();
            // [냐냐 기준] 그 표현을 맞혔으면 곡선을 한 칸 앞으로 — 단, 관용구 복습으로 시작했을 때만.
            //   단어 복습에 섞여 나온 관용구나 퀴즈에서 맞힌 건 점수만 준다 (단어·문법과 같은 기준).
            if (w._isIdiomTask && w._idiomOf && typeof markIdiomSeen === 'function') markIdiomSeen(w._idiomOf.id, w.word);   // 만난 표현으로 기록
            const shift = withTaskGradeShift(w, () => {
                if (typeof addWordScore === 'function') addWordScore(w.id, gain, { correct: true, subjective: true,
                    idiom: w._isIdiomTask ? { wordId: (w._idiomOf || {}).id, text: w.word } : null });
            });
            //   [냐냐 요청] 칸은 점수를 올린 **뒤에** 민다 (2026-10-06) — 약점이면 졸업 대신 30일 칸에 머무는데,
            //   이번 정답으로 약점을 벗었으면 그대로 졸업해야 한다.
            if (w._isIdiomTask && w._idiomOf && s.idiomReview && typeof idiomReviewAdvance === 'function') idiomReviewAdvance(w._idiomOf.id, w.word);
            // 관용구 과제를 맞힌 것으로 단어 곡선을 앞으로 밀지 않는다 — 방금 그 표현의 곡선을 밀었다
            //   [냐냐 요청] 곡선을 한 칸 앞으로 미는 건 **오늘의 복습에서만** (2026-09-23).
            //   자유 연습·시험에서 맞히면 점수만 받는다. 마스터 시험에서 30일 기다리던 valor 가
            //   8일 만에 맞혀서 졸업해버렸다. 단어 빈칸·관용구와 같은 기준이다. 틀린 쪽(한 칸 뒤)은 그대로.
            if (!w._isIdiomTask && s.isTodayReview && typeof markWordReviewedToday === 'function') markWordReviewedToday(w.id, true);
            const graduated = stageBefore < REVIEW_INTERVALS.length && curveStage() >= REVIEW_INTERVALS.length;
            if (typeof logAction === 'function') { logAction(writeLogKind(s), null, writeTaskKey(w)); logAction('write', true); }
            s.results.push({ word: w.word, meaning: w.meaning || '', baseWord: (w._idiomOf || w._conjOf || w).word, baseMeaning: (w._idiomOf || w._conjOf || w).meaning || '', isIdiom: !!w._isIdiomTask, correct: true, firstTry: true, gain, graduated, ...shift });
            writeExamMark(s, w, true);
            s.feedback = { correct: true, gain, answer: w.word, meaning: w.meaning || '', mine: '', base: writeBaseForm(w) };
            writePracticeSave();
            renderWritePractice();
            // 정답은 굳이 손을 안 대도 넘어가게 (엔터를 치면 기다리지 않고 바로)
            s.feedbackTimer = setTimeout(() => {
                if (writePracticeState === s && s.feedback) writeFirstRoundNext();
            }, WRITE_FEEDBACK_MS);
        }
        function writeFirstRoundFail(w, mine, aiInfo) {
            const s = writePracticeState;
            //   [냐냐 요청] 졸업 실패도 결과 화면에 짚는다 (2026-11-05) — 30일 칸에서 미끄러진 것 (showGraduationFail 과 같은 잣대)
            const spotBefore = writeCurveSpot(w);
            // [냐냐 요청] 관용구는 제 망각곡선을 따로 갖는다 (단어 곡선과 별개).
            //   '다시 만나기' 는 그 곡선이 맡으므로 따로 표시해 둘 필요가 없다.
            if (w._isIdiomTask && w._idiomOf) {
                if (typeof markIdiomSeen === 'function') markIdiomSeen(w._idiomOf.id, w.word);   // 만난 표현으로 기록
                //   오늘의 관용구 복습으로 시작한 것이면 '복습에서 푼 것' 으로 넘긴다 —
                //   그래야 밖에서 틀려 오늘 줄에 남겨둔 표현이 여기서 줄에서 빠진다 (2026-09-14)
                if (typeof idiomReviewDemote === 'function') idiomReviewDemote(w._idiomOf.id, w.word, !!s.idiomReview);
            }
            // [냐냐 지적] 틀리는 '그 순간' 에 적는다 (2026-09-03). 예전엔 3바퀴까지 다 돌아야
            //   점수·곡선이 붙어서, 중간에 그만두면 틀린 기록이 통째로 사라졌다.
            //   ⚠️ 최종 점수는 그대로다 — 여기서 −2 를 먼저 적고, 3바퀴에서 맞히면 +1 을 돌려줘
            //   합이 −1 이 된다 (끝내 틀리면 −2 그대로). 곡선과 복습 횟수는 여기서 한 번만 민다.
            const idiomTask = !!w._isIdiomTask;
            const failKey = writeFailKey(w);
            if (!s.failedOnce[failKey]) {
                s.failedOnce[failKey] = true;
                //   [냐냐 지적] 3바퀴에서 등급 변화를 잴 때 쓸 '틀리기 전' 등급 (2026-09-17).
                //   cuero 가 −1 이 됐는데 '약점에서 벗어났어요' 가 떴다 — 3바퀴의 +차액만 재서,
                //   여기서 −2 로 약점에 잠깐 들어갔다가 나온 것을 '벗어났다' 로 읽었다.
                s.gradeBeforeFail = s.gradeBeforeFail || {};
                s.gradeBeforeFail[failKey] = writeTaskGradeNow(w);
                if (typeof addWordScore === 'function') {
                    addWordScore(w.id, -2, { correct: false, skipReviewDate: idiomTask,
                        idiom: idiomTask ? { wordId: (w._idiomOf || {}).id, text: w.word } : null });
                }
                // 관용구 과제는 단어 곡선을 건드리지 않는다 (그 표현의 곡선은 위에서 이미 밀었다)
                if (!idiomTask && typeof markWordReviewedToday === 'function') markWordReviewedToday(w.id, false);
                const last = REVIEW_INTERVALS.length - 1;
                if (spotBefore.inCurve && spotBefore.stage === last && writeCurveSpot(w).stage < last) {
                    s.gradFail = s.gradFail || {};
                    s.gradFail[failKey] = true;
                }
                //   [냐냐 요청] 1바퀴 결과를 정답률에도 넣는다. 이 가드 안이라 한 낱말당 한 번이다
                if (typeof logAction === 'function') { logAction(writeLogKind(s), null, writeTaskKey(w)); logAction('write', false); }
            }
            writeExamMark(s, w, false);
            //   [냐냐 요청] 활용형 문제 — 동사는 알았나? (2026-10-29)
            //   '낱말은 맞아요 · 재귀대명사' 로 되물었거나(knewVerbHint), 끝내 쓴 답이 같은 동사의 다른 꼴이면 알았다고 본다.
            //   [냐냐 지적] 철자로 되물은 것은 틀린 자리를 본다 (2026-10-30) — gozan 에 mozan 을 쓰고
            //   2바퀴에서 '동사는 알고 있어요' 가 떴다. 첫머리부터 틀렸으면 동사를 못 떠올린 것이라 원형으로,
            //   첫 두 글자가 맞으면(어미·악센트 쪽 실수) 동사는 안 것으로 본다.
            //   과제는 복제본이라 표시해도 단어장엔 안 남는다.
            if (w._isConjTask && w._conjOf) {
                const hit = (mine && typeof findVocabWordByForm === 'function') ? findVocabWordByForm(mine) : null;
                const head2 = (x) => normalizeWriteAnswer(String(x || '')).slice(0, 2);
                const startOk = (a) => { const h = head2(a); return h.length === 2 && (h === head2(w.word) || h === head2(w._conjOf.word)); };
                const typoNear = !!(s.usedRetries && s.usedRetries.typo) && (startOk(s.hintMine) || startOk(mine));
                if (s.knewVerbHint || typoNear || (hit && hit.id === w._conjOf.id)) w._knewVerb = true;
            }
            s.wrongPool.push(w);
            // 오답은 정답을 보여주고, 엔터를 눌러야 넘어간다 (그냥 지나가면 뭘 틀렸는지 모른다)
            // [냐냐 요청] 왜 틀렸는지까지 — 철자면 틀린 자리 표시, 다른 단어면 그 단어의 뜻
            const why = (typeof buildWrongAnswerHtml === 'function')
                ? buildWrongAnswerHtml(mine || '', w.word, Object.assign({ correctMeaning: w.meaning || '', correctPos: (!w._isIdiomTask && w.pos) || '' }, aiInfo || {})) : '';
            s.feedback = { correct: false, answer: w.word, meaning: w.meaning || '', mine: mine || '', why, base: writeBaseForm(w) };
            writePracticeSave();
            renderWritePractice();
            // [냐냐 요청] 틀렸을 때 정답을 한 번 읽어준다. 화면에 이미 답이 떠 있으니
            //   새어나갈 게 없고, 눈으로만 보고 넘어가는 것보다 귀로 한 번 듣는 게 남는다.
            //   (음소거면 speakSpanishVoice 가 알아서 안 읽는다)
            if (typeof speakSpanishVoice === 'function') {
                setTimeout(() => speakSpanishVoice(w.word), 150);
            }
        }
        function writeFirstRoundNext() {
            const s = writePracticeState;
            if (!s) return;
            writeKeepKeyboard();   // '다음' 을 누른 그 순간에 자판을 잡아 둔다 — 다음 입력칸으로 넘긴다 (폰만)
            if (s.feedbackTimer) { clearTimeout(s.feedbackTimer); s.feedbackTimer = null; }
            s.feedback = null;
            s.retryReason = null;
            s.usedRetries = {}; s.synonymTried = []; s.knewVerbHint = false;
            s.hint = '';
            s.hintMine = '';
            s.lastWrong = '';
            s.index++;
            s.done = 0;
            renderWritePractice();
        }
        // 한 번 더 쓰게 하기 (점수 반영 없음, 단어당 한 번만)
        // 다시 쓰기 안내에 붙일 '내가 쓴 답'.
        //   [냐냐 지적] 예전엔 오타로 되물을 때 틀린 글자를 빨갛게 칠했다. 그런데 앞글자 힌트와
        //   같이 뜨다 보니 답을 거의 알려주는 꼴이었다 — 'cassa' 라고 쓰면 'cas 로 시작해요' 옆에
        //   'cas[s]a' 가 뜨니 빼야 할 글자까지 보인다. 되묻기는 시험이지 교정이 아니다.
        //   그래서 되물을 땐 칠하지 않는다 (유의어 되묻기와 같다). 방금 뭐라고 썼는지만 보여준다.
        //   틀린 자리 표시는 '최종 오답' 화면에만 남는다 — 거긴 정답을 이미 보여주는 자리다.
        function writeRetryMineHtml(s, w) {
            return escapeHtml(s.hintMine || '');
        }

        //   [냐냐 요청] 힌트만 띄우면 방금 뭐라고 썼는지 잊는다. 내가 쓴 답도 같이 남긴다.
        function writeAskRetry(reason, hintHtml, mine) {
            const s = writePracticeState;
            s.usedRetries = s.usedRetries || {};
            s.usedRetries[reason] = true;
            if (reason === 'synonym') {
                s.synonymTried = s.synonymTried || [];
                const k = normalizeWriteAnswer(String(mine || ''));
                if (k && !s.synonymTried.includes(k)) s.synonymTried.push(k);
            }
            // 오타가 한 번이라도 끼면 점수는 오타 기준(+1). 유의어만이면 +2
            s.retryReason = s.usedRetries.typo ? 'typo' : reason;
            s.hint = hintHtml;
            s.hintMine = String(mine || '').trim();
            s.hintReason = reason;
            renderWritePractice();
        }
        // ============================================================
        // [냐냐 지적] 유의어를 두 번째로 쓰면 기회 없이 바로 오답이었다 (2026-10-14).
        //   de cuando en cuando 문제에 a veces → (d… 힌트) → de vez en cuando 를 썼는데, 같은 뜻을 또 떠올린 것이라 억울했다.
        //   다른 유의어면 한 번 더 되묻는다 — 힌트는 내 답과 겹친 만큼 길어진다(d… → de c…). 같은 답을 또 쓰면 오답, 3번까지.
        //   점수는 그대로 유의어 대접(+2) — 오타가 한 번이라도 끼면 오타 기준(+1).
        // ============================================================
        const WRITE_SYNONYM_TRIES = 3;
        function writeCanSynonymRetry(userAnswer) {
            const s = writePracticeState;
            if (!s) return false;
            const tried = s.synonymTried || [];
            const k = normalizeWriteAnswer(String(userAnswer || ''));
            return !tried.includes(k) && tried.length < WRITE_SYNONYM_TRIES;
        }

        // 앞글자 힌트: 정답과 내 답이 공유하는 앞부분 + 다음 한 글자
        //   [냐냐 요청] 유의어 힌트의 앞글자는 원형으로 (2026-10-02) — 활용형 문제 'nos llevamos' 에서 'n…' 은
        //   재귀대명사 첫 글자라 아무 도움이 안 됐다. 활용형 문제면 그 동사 원형(llevarse → 'l…')으로 준다.
        function writeHintBase(w) {
            return (w && w._isConjTask && w._conjOf && w._conjOf.word) ? w._conjOf.word : (w ? w.word : '');
        }
        function writePrefixHint(userRaw, correctRaw) {
            //   [냐냐 지적] 부정관사는 떼지 않는다 — 'un montón' 의 힌트가 'm' 이면 un 을 빼도 되는 줄 안다
            const bare = String(correctRaw || '').trim()
                .replace(/^(el\/la|los\/las|el|la|los|las)\s+/i, '');
            //   견줄 때도 관사째로 견줘야 앞글자 자리가 어긋나지 않는다 (정규화는 관사를 떼 버린다)
            const keepIndef = (typeof leadingIndefArticle === 'function') && !!leadingIndefArticle(bare);
            const flat = (x) => String(x || '').trim().toLowerCase().normalize('NFC').replace(/\s+/g, ' ');
            const u = keepIndef ? flat(userRaw) : normalizeWriteAnswer(userRaw);
            const c = keepIndef ? flat(bare) : normalizeWriteAnswer(bare);
            const shared = (typeof sharedPrefixLen === 'function') ? sharedPrefixLen(u, c) : 0;
            // ⚠️ 마지막 글자는 남긴다. 'cassa'처럼 앞이 거의 다 맞으면 정답을 통째로 흘리게 된다
            return bare.slice(0, Math.max(1, Math.min(shared + 1, bare.length - 1)));
        }

        async function gradeWriteFirstRound(userRaw) {
            const s = writePracticeState;
            if (!s) return;
            s.gradeStamp = '';   // AI 를 안 부르고 코드로 채점하면 표시하지 않는다
            const w = s.pool[s.index];
            //   끝 낱말만 이어 쓴 'mí ti'·'mí/ti' 는 첫째 것 하나로 줄여 채점 (collapseAltShorthand)
            const userAnswer = (typeof collapseAltShorthand === 'function') ? collapseAltShorthand(String(userRaw || '').trim(), w.word) : String(userRaw || '').trim();

            // 1) 맞음 — 다시 쓰기였다면 왜 다시 썼는지에 따라 점수가 갈린다
            if (writeAnswerMatches(userAnswer, w.word)) {
                writeFirstRoundPass(w, s.retryReason === 'typo' ? 1 : 2);
                return;
            }
            // 2) 빈칸이면 오답
            if (!userAnswer) { writeFirstRoundFail(w, userAnswer); return; }
            const used = (s.usedRetries = s.usedRetries || {});

            // [냐냐 지적] 활용형 과제에도 유의어가 있다 — 원형을 안 보여주고 뜻만 주니까
            //   다른 동사를 같은 시제·인칭으로 바르게 활용해 쓸 수 있다 (esperando ↔ aguardando).
            //   그래서 AI 채점을 그대로 탄다. 대신 '같은 동사인데 활용을 틀린 것' 은
            //   유의어가 아니라 오답이라고 프롬프트에서 갈라준다 (aiGradeSubjective).

            // 2-1) [냐냐 지적] 부정관사만 빠뜨림 — 'un montón' 을 'montón' 으로.
            //   나머지는 맞았으니 오타와 같은 대접으로 한 번 더 (철자로 이미 봐줬으면 오답).
            //   ⚠️ 악센트 검사보다 앞에 둔다. 정규화가 관사를 떼고 견주니, 그대로 두면
            //      '악센트가 빠졌어요' 라는 엉뚱한 말이 나간다.
            if (typeof indefiniteArticleMissing === 'function' && indefiniteArticleMissing(userAnswer, w.word)) {
                const art = leadingIndefArticle(w.word);
                const restOk = normalizeWriteAnswer(userAnswer) === normalizeWriteAnswer(w.word)
                    || stripAccentMarks(normalizeWriteAnswer(userAnswer)) === stripAccentMarks(normalizeWriteAnswer(w.word));
                if (restOk) {
                    if (used.typo) { writeFirstRoundFail(w, userAnswer); return; }
                    writeAskRetry('typo', `✏️ 관사까지 한 덩어리로 외우는 표현이에요! 다시 한 번 써볼까요?`, userAnswer);   // [냐냐 요청] 힌트는 유의어만 (2026-10-21)
                    return;
                }
            }

            // 2-2) [냐냐 지적] 재귀대명사만 빠뜨림 — llevarse 1인칭 복수 'nos llevamos' 를 'llevamos' 로 (2026-10-02).
            //   llevamos 는 llevar 의 꼴이라 '등록된 유의어(llevar)' 길로 빠져서 "llevar 도 맞는 말이에요 · n…" 이 뜨고
            //   llevar 에 덤 +1 까지 붙었다. 유의어가 아니라 nos 를 빠뜨린 것이다. 관사 빠뜨린 것과 같은 대접으로 한 번 더.
            //   ⚠️ 어느 대명사인지는 말하지 않는다 — 'nos' 라고 하면 정답을 통째로 주는 꼴이다.
            if (typeof reflexivePronounMissing === 'function' && reflexivePronounMissing(userAnswer, w.word)) {
                //   [냐냐 요청] 빼고 남은 동사가 단어장에 따로 있으면 뜻이 다른 동사다 (llevar ↔ llevarse) (2026-10-02).
                //     유의어로 걸어 둔 짝(dormir ↔ dormirse 처럼 뜻이 비슷)  → 되묻기, 그 동사 뜻을 같이
                //     유의어가 아닌 짝                                       → 오답 (뜻이 다른 동사를 쓴 것)
                //     단어장에 없음                                          → 아래 '재귀대명사가 빠졌어요' 한 번 더
                //   ⚠️ 그 동사에 덤은 주지 않는다 — 유의어를 떠올린 게 아니라 대명사를 빠뜨린 것이다.
                const baseW = w._idiomOf || w._conjOf || w;
                const plainV = (typeof findVocabWordByForm === 'function') ? findVocabWordByForm(userAnswer) : null;
                if (plainV && baseW && plainV.id !== baseW.id && String(plainV.pos || '').toLowerCase() === 'verb') {
                    const isSyn = (Array.isArray(baseW.synonyms) ? baseW.synonyms : []).some(sy => sy && sy.type !== 'antonym' && sy.id === plainV.id);
                    if (isSyn && writeCanSynonymRetry(userAnswer)) {
                        const p = writePrefixHint(userAnswer, writeHintBase(w));
                        writeAskRetry('synonym', `💡 그렇게 쓰면 <b>${escapeHtml(plainV.word)}</b>(${escapeHtml(String(plainV.meaning || '').trim())})예요. 이번엔 외우려던 동사로 써볼까요?${p ? ' ' + hintStartHtml(p) : ''}`, userAnswer);
                        return;
                    }
                    writeFirstRoundFail(w, userAnswer);
                    return;
                }
                if (used.typo) { writeFirstRoundFail(w, userAnswer); return; }
                s.knewVerbHint = true;   // 동사는 맞았다 — 2바퀴를 활용형으로
                writeAskRetry('typo', `✏️ 동사는 맞아요! <b>재귀대명사</b>가 빠졌어요. 다시 한 번 써볼까요?`, userAnswer);
                return;
            }

            // 3) 악센트만 틀림 → AI 부를 것도 없이 바로 '한 번 더' (철자로 이미 봐줬으면 오답)
            if (writeAccentOnlyMiss(userAnswer, w.word)) {
                if (used.typo) { writeFirstRoundFail(w, userAnswer); return; }
                writeAskRetry('typo', `✏️ 악센트가 빠졌거나 자리가 달라요! 다시 한 번 써볼까요?`, userAnswer);
                return;
            }

            // 3-0) [냐냐 지적] 내가 쓴 답이 '그 낱말의 다른 형태' 면 AI 를 부를 이유가 없다.
            //   같은 낱말인지 아닌지는 역추적으로 알 수 있고, 그 뒤 판정은 이미 정해진 규칙이다:
            //     활용형 문제에서 같은 동사 다른 형태 → 오답, 기회 없음 (그게 이 문제가 묻는 바로 그것)
            //     그 밖(명사 단·복수 등)          → 오타와 같은 대접으로 한 번 더
            //   다른 낱말로 알아들어지면 유의어일 수 있으니 그건 그대로 AI 가 본다.
            {
                const baseW = w._idiomOf || w._conjOf || w;
                const hit = (typeof findVocabWordByForm === 'function') ? findVocabWordByForm(userAnswer) : null;
                if (hit && baseW && hit.id === baseW.id) {
                    //   [냐냐 요청] 활용형 문제도 다른 유의어들처럼 한 번 되묻는다 (2026-09-07).
                    //   예전엔 여기서 바로 오답이었다 ('그게 이 문제가 묻는 바로 그것' 이라는 이유).
                    //   그런데 gustarse 처럼 활용형이 아예 아닌 꼴을 써도 기회 없이 끝나서,
                    //   무엇이 틀렸는지 모른 채 -2 를 맞았다. 되묻는 다른 길과 같은 대접으로 맞춘다.
                    //   ⚠️ 공짜는 아니다 — 오타 대접이라 고쳐 써도 +2 가 아니라 +1 이고,
                    //      철자로 이미 한 번 봐줬으면(used.typo) 그때는 그대로 오답이다.
                    if (used.typo) { writeFirstRoundFail(w, userAnswer); return; }
                    const p = writePrefixHint(userAnswer, w.word);
                    if (w._isConjTask) s.knewVerbHint = true;   // 같은 동사의 다른 꼴 — 2바퀴를 활용형으로
                    writeAskRetry('typo', `✏️ 낱말은 맞아요! 형태가 조금 달라요. 다시 한 번 써볼까요?`, userAnswer);
                    return;
                }
            }

            // 3-1) 내가 등록해 둔 유의어 — AI 없이 그 자리에서 되묻는다
            if (writeCanSynonymRetry(userAnswer)) {
                const syn = writeRegisteredSynonym(userAnswer, w);
                if (syn) {
                    //   [냐냐 지적] 이 길만 '무엇으로 시작하는지' 를 안 알려주고 있었다 (2026-09-07).
                    //   AI 가 유의어로 본 길도, 오타로 본 길도 다 앞글자를 흘려준다. 여기만 빠져서
                    //   '다른 낱말이에요' 만 듣고 뭘 떠올려야 할지 알 수가 없었다.
                    const p = writePrefixHint(userAnswer, writeHintBase(w));   // 활용형 문제면 원형 앞글자
                    const got = awardSynonymScore(userAnswer, w);
                    //   [냐냐 요청] 등록해 둔 '차이' 가 있으면 두 줄로 같이 보여준다 (2026-09-28).
                    //     💡 alegre 도 맞는 말이에요! 다시 한 번 써볼까요?
                    //     · f… : 마음속 지속적 행복        ← 정답 낱말은 앞글자로 가린다
                    //     · alegre : 겉으로 드러나는 밝음
                    //   차이 글이 없거나 나눌 수 없으면 예전처럼 'f… 로 시작해요'.
                    const diff = writeSynonymDiff(w, syn);
                    if (diff && p) {
                        const row = (label, text) => `<div class="mt-1 flex items-baseline gap-1.5"><span class="shrink-0">·</span><span>${label} : <span class="font-semibold">${escapeHtml(text)}</span></span></div>`;
                        const pBox = `<span class="inline-block align-baseline px-1.5 py-[1px] rounded-md bg-violet-100 border border-violet-200 text-violet-700 font-black tracking-[0.08em]">${escapeHtml(p)}…</span>`;
                        writeAskRetry('synonym', `💡 <b>${escapeHtml(syn.word)}</b> 도 맞는 말이에요! 다시 한 번 써볼까요?${synonymAwardNote(got)}`
                            + row(pBox, diff.target)
                            + (diff.mine ? row(`<b>${escapeHtml(syn.word)}</b>`, diff.mine) : ''), userAnswer);
                        return;
                    }
                    writeAskRetry('synonym', `💡 <b>${escapeHtml(syn.word)}</b> 도 맞는 말이지만, 지금 외우려는 건 다른 낱말이에요.${p ? ' ' + hintStartHtml(p) : ''} 다시 한 번 써볼까요?${synonymAwardNote(got)}`, userAnswer);
                    return;
                }
            }

            // 3-2-0) [냐냐 결정] 관용구에서 낱말 하나만 빠짐 — 오타와 같은 대접 (2026-10-31). 어느 낱말인지는 말하지 않는다.
            if (!used.typo && w._isIdiomTask && idiomOneWordMissing(userAnswer, w.word)) {
                writeAskRetry('typo', `✏️ 낱말이 하나 빠졌어요! 다시 한 번 써볼까요?`, userAnswer);
                return;
            }

            // 3-2) 철자가 살짝 틀린 것 — AI 를 안 부르고 그 자리에서 되묻는다 (기다림 0초)
            //   틀 표현은 통째 거리로는 못 잰다 (빈칸 자리에 무엇을 넣었느냐가 섞인다) — 고정 낱말 하나씩 본다 (idiomOneWordTypo)
            if (!used.typo && (writeLooksLikeTypo(userAnswer, w.word) || (w._isIdiomTask && idiomOneWordTypo(userAnswer, w.word)))) {
                writeAskRetry('typo', `✏️ 철자가 살짝 틀렸어요! 다시 한 번 써볼까요?`, userAnswer);
                return;
            }

            // 4) AI 채점
            const q = { word: w };
            let ai = null;
            const aiInfo = () => ai ? { aiIsRealWord: ai.answerIsRealWord, aiMeaning: ai.answerMeaning, comment: ai.comment, verdict: ai.verdict } : {};
            if (typeof aiGradeSubjective === 'function') {
                s.grading = true;
                renderWritePractice();
                try { ai = await aiGradeSubjective(userAnswer, q); } catch (err) { console.warn(err); }
                s.grading = false;
                //   [냐냐 지적] 채점이 느리다 → 누가 몇 초에 답했는지 작게 (2026-10-22)
                const gi = (typeof lastAiGradeInfo !== 'undefined') ? lastAiGradeInfo : null;
                s.gradeStamp = gi ? `채점 ${gi.m ? gi.m + ' · ' : '실패 · '}${gi.s}초${gi.miss.length ? ' (' + gi.miss.join(', ') + ')' : ''}` : '';
                if (writePracticeState !== s) return;   // 채점 중에 나갔으면 아무것도 하지 않음
            }

            // 5) AI가 없거나 실패 → 로컬 채점으로 폴백
            if (!ai) {
                const a = (typeof analyzeSubjectiveAnswer === 'function') ? analyzeSubjectiveAnswer(userAnswer, q) : { isCorrect: false };
                if (a.isCorrect) { writeFirstRoundPass(w, 2); return; }
                if (a.isSynonym && writeCanSynonymRetry(userAnswer)) {
                    const got = awardSynonymScore(userAnswer, w);
                    writeAskRetry('synonym', writeSynonymHint(userAnswer, w, a.hint) + synonymAwardNote(got), userAnswer);
                    return;
                }
                if (a.isTypo && !used.typo) { writeAskRetry('typo', `✏️ 철자가 살짝 틀렸어요! 다시 한 번 써볼까요?`, userAnswer); return; }
                writeFirstRoundFail(w, userAnswer, aiInfo());
                return;
            }

            let verdict = String(ai.verdict || '').toLowerCase();
            //   [냐냐 지적] AI 가 '유의어' 라고 해도 뜻이 안 겹치면 그냥 오답이다 (pesado ↔ pasado).
            //   오타로도 보지 않는다 — 글자가 비슷할 뿐 진짜 다른 낱말이다.
            if (verdict === 'synonym' && typeof synonymClaimIsReal === 'function'
                && !synonymClaimIsReal(userAnswer, w, ai.answerMeaning)) verdict = 'wrong';
            //   [냐냐 지적] 단어장 뜻 한 항목이 문제 뜻과 통째로 같으면 AI 가 틀렸다고 해도 되묻는다 (2026-10-02, de ↔ desde)
            if ((verdict === 'wrong' || verdict === 'typo') && typeof registeredSameMeaningWord === 'function'
                && registeredSameMeaningWord(userAnswer, w)) verdict = 'synonym';
            // 낱말이 빠진 표현은 AI가 정답이라 해도 받아주지 않는다 (퀴즈 주관식과 같은 규칙)
            if (verdict === 'correct' && typeof phraseAnswerIncomplete === 'function'
                && phraseAnswerIncomplete(userAnswer, w.word)) {
                if (!used.typo) {
                    writeAskRetry('typo', `✏️ 낱말이 빠졌어요! 통째로 하나의 표현이라 전부 써야 해요.`, userAnswer);
                    return;
                }
                writeFirstRoundFail(w, userAnswer, aiInfo());
                return;
            }
            if (verdict === 'correct') { writeFirstRoundPass(w, 2); return; }
            // [냐냐 요청] 같은 이유로는 한 번만 봐준다. 이유가 다르면(유의어 → 오타) 한 번 더.
            if (verdict === 'synonym' && writeCanSynonymRetry(userAnswer)) {
                const got = awardSynonymScore(userAnswer, w, ai.answerMeaning);
                writeAskRetry('synonym', writeSynonymHint(userAnswer, w,
                    `💡 그것도 같은 뜻이에요! 다른 단어를 생각해 볼까요? ${hintStartHtml(writePrefixHint(userAnswer, writeHintBase(w)))}`) + synonymAwardNote(got), userAnswer);
                return;
            }
            //   낱말이 통째로 붙었거나 따로 등록된 다른 단어면 오타로 봐주지 않는다 (después de ↔ después)
            if (verdict === 'typo' && typeof isOtherWholeAnswer === 'function' && isOtherWholeAnswer(userAnswer, w.word)) verdict = 'wrong';
            if (verdict === 'typo' && !used.typo) {
                // 오타가 3글자를 넘으면 봐주지 않는다 (퀴즈와 같은 기준 — 악센트를 뗀 문자열로 잰다)
                //   정답이 갈래('delante de mí / delante de ti')면 가장 가까운 갈래와 잰다 — 통째와 재면 'dente de mí' 도 3글자를 넘었다
                const dist = (typeof levenshtein === 'function' && typeof normalizeSpanishAnswer === 'function')
                    ? Math.min(levenshtein(normalizeSpanishAnswer(userAnswer), normalizeSpanishAnswer(w.word)),
                        ...((typeof spanishAnswerVariants === 'function') ? spanishAnswerVariants(w.word) : [])
                            .map(v => levenshtein(normalizeSpanishAnswer(userAnswer), v))) : 99;
                if (dist <= 3) {
                    writeAskRetry('typo', `✏️ 철자가 살짝 틀렸어요! 다시 한 번 써볼까요?`, userAnswer);
                    return;
                }
            }
            //   [냐냐 요청] 활용형 문제에서 동사는 맞고 꼴만 틀렸으면 한 번 더 (2026-10-09) — 3-0 과 같은 대접(+1, 오타로 이미 봐줬으면 오답).
            //   3-0 은 단어장에 채운 꼴만 알아본다. 안 채운 시제(부정과거 등)나 잘못 만든 꼴(tienemos)은 AI 의 sameVerb 로 본다.
            //   ⚠️ 단어장의 다른 낱말로 읽히면 봐주지 않는다 — AI 가 헛짚었을 수 있다.
            if (w._isConjTask && ai.sameVerb === true && used.typo) {
                //   되물을 기회는 썼지만 같은 동사라는 건 2바퀴에 쓴다 (활용형으로 익히기)
                const other = (typeof findVocabWordByForm === 'function') ? findVocabWordByForm(userAnswer) : null;
                if (!other || other.id === (w._conjOf || w).id) s.knewVerbHint = true;
            }
            if (w._isConjTask && ai.sameVerb === true && !used.typo) {
                const baseW = w._conjOf || w;
                const other = (typeof findVocabWordByForm === 'function') ? findVocabWordByForm(userAnswer) : null;
                //   [냐냐 지적] 'se pareciendo'(pareciéndose) 가 기회 없이 오답이었다 (2026-10-27) — 대명사 자리만 틀렸는데
                //   pareciendo 가 단어장의 parecer 로 읽혀 '다른 낱말' 로 막혔다. 재귀동사와 se 뗀 짝(parecerse ↔ parecer)은 같은 동사로 본다.
                //   대명사를 따로 써 넣은 답만 — 대명사를 아예 뺀 답(pareciendo)은 10/2 규칙(reflexivePronounMissing)대로 간다.
                const twin = other && /(^|\s)(me|te|se|nos|os)\s/i.test(userAnswer)
                    && String(other.word || '').trim() + 'se' === String(baseW.word || '').trim();
                if (!other || other.id === baseW.id || twin) {
                    const p = writePrefixHint(userAnswer, w.word);
                    if (w._isConjTask) s.knewVerbHint = true;   // 같은 동사의 다른 꼴 — 2바퀴를 활용형으로
                    writeAskRetry('typo', `✏️ 낱말은 맞아요! 형태가 조금 달라요. 다시 한 번 써볼까요?`, userAnswer);
                    return;
                }
            }
            writeFirstRoundFail(w, userAnswer, aiInfo());
        }

        // 저장 + 헤더(복습 배너·통계) 갱신
        // ============================================================
        // [냐냐 요청] 쓰기 복습 이어하기 (2026-10-16)
        //   예전엔 1바퀴 도중에 그만두면 그때까지 틀린 것도 2바퀴로 못 가고 그냥 끝났고, 다른 기기에선 이을 수도 없었다.
        //   한 문제 채점할 때마다(writePracticeSave) 진행 상태를 데이터에 같이 싣는다 — 바퀴 · 남은 문제 · 틀린 목록 · 결과.
        //   다른 기기·나중에 쓰기 화면을 열면 '아까 하던 쓰기 복습' 줄이 뜨고, 남은 1바퀴를 마저 풀고 2·3바퀴로 간다 (냐냐님 결정).
        //   ⚠️ 채점을 마친 문제(1바퀴 결과 화면·3바퀴 '한 번 더 쓰기')는 남은 문제에서 뺀다 — 다시 물으면 점수가 두 번 붙는다.
        //   오늘 것만 잇는다. 쓰기 시험 회차는 따로 이어지므로(writeExams) 여기 안 싣는다. 다 끝나면 지운다.
        // ============================================================
        let writeSession = null;
        function writeTaskDesc(w) {
            if (!w) return null;
            if (w._isIdiomTask && w._idiomOf) {
                const it = (Array.isArray(w._idiomOf.idioms) ? w._idiomOf.idioms : []).find(x => x && String(x.idiom || '').trim() === w.word);
                return { id: w._idiomOf.id, k: 'i', iid: (it && it.iid) || '', t: w.word };
            }
            if (w._isConjTask && w._conjOf) return Object.assign({ id: w._conjOf.id, k: 'c', slot: w._conjSlot }, w._knewVerb ? { kv: 1 } : {}, w._failKey ? { fk: w._failKey } : {});
            return { id: w.id, k: 'w' };
        }
        function writeTaskFromDesc(d) {
            if (!d || typeof vocabulary === 'undefined') return null;
            const w = vocabulary.find(v => v.id === d.id);
            if (!w) return null;
            if (d.k === 'i') {
                const it = (Array.isArray(w.idioms) ? w.idioms : []).find(x => x && ((d.iid && x.iid === d.iid) || String(x.idiom || '').trim() === d.t));
                return it ? makeWriteIdiomTask(w, it) : null;
            }
            if (d.k === 'c') {
                if (!d.slot || !d.slot.form) return null;
                const t = makeWriteConjTask(w, d.slot);
                if (d.kv) t._knewVerb = true;   // 동사는 알았던 것 — 2바퀴를 활용형으로
                if (d.fk) t._failKey = d.fk;    // 3·4바퀴에서 새로 뽑은 꼴 — 처음 과제의 열쇠 (writeRerollTask)
                return t;
            }
            return w;
        }
        function writeSessionSnapshot() {
            const s = writePracticeState;
            if (!s || s.examScope) return;
            const graded = !!(s.feedback || s.retry);
            let phase = s.phase, rest = s.pool.slice(s.index + (graded ? 1 : 0)), done = graded ? 0 : (s.done || 0);
            //   이 바퀴를 다 풀었으면 다음 바퀴 모양으로 적는다 (renderWritePractice 의 바퀴 넘김과 같은 규칙)
            if (!rest.length) {
                if (phase === 1 && s.wrongPool.length) { phase = 2; rest = s.wrongPool.slice(); done = 0; }
                else if (phase === 2) { phase = 3; rest = s.wrongPool.map(writeRerollTask); done = 0; }
                else if (phase === 3 && (s.finalPool || []).length) { phase = 4; rest = s.finalPool.map(writeRerollTask); done = 0; }
                else { writeSessionClear(); return; }
            }
            writeSession = {
                d: getLocalDateString(), at: Date.now(), phase, done,
                pool: rest.map(writeTaskDesc).filter(Boolean),
                wrongPool: s.wrongPool.map(writeTaskDesc).filter(Boolean),
                finalPool: (s.finalPool || []).map(writeTaskDesc).filter(Boolean),   // 3바퀴에서 틀린 것 — 4바퀴(마지막 시험) 몫
                results: s.results || [], failedOnce: s.failedOnce || {}, gradeBeforeFail: s.gradeBeforeFail || {}, gradFail: s.gradFail || {},
                wrongCount: s.wrongCount || 0, totalCount: s.totalCount || 0, batchSize: s.batchSize || 0,
                isTodayReview: !!s.isTodayReview, scopeContinue: !!s.scopeContinue, idiomReview: !!s.idiomReview
            };
            if (typeof s3 === 'function') s3('misc', 'writeSession');
        }
        function writeSessionClear() {
            if (!writeSession) return;
            writeSession = null;
            if (typeof s3 === 'function') s3('misc', 'writeSession');
        }
        //   [냐냐 지적] 날짜가 바뀌어도 틀린 단어는 2바퀴에서 익혀야 한다 (2026-10-16) —
        //   남은 1바퀴 단어는 밀린 복습으로 다시 나오니 빼고, 지난 판에서 틀린 것만 2바퀴부터 잇는다 (3일 안의 것만).
        function writeSessionLive() {
            const ws = writeSession;
            if (!ws || !Array.isArray(ws.pool)) return null;
            const today = getLocalDateString();
            if (ws.d === today) return ws.pool.length ? ws : null;
            const wrong = Array.isArray(ws.wrongPool) ? ws.wrongPool : [];
            const age = (typeof daysSince === 'function') ? daysSince(ws.d) : 1;
            if (!wrong.length || age > 3) return null;
            //   지난날 것 — 2바퀴부터 (3·4바퀴 중이었으면 남은 그 바퀴 그대로)
            const later = ws.phase >= 3;
            const pool = later ? ws.pool : wrong;
            return Object.assign({}, ws, { phase: later ? ws.phase : 2, pool, done: later ? ws.done : 0, stale: true });
        }
        function resumeWriteSession() {
            const ws = writeSessionLive();
            if (!ws) { renderWriteResume(); return; }
            const pool = ws.pool.map(writeTaskFromDesc).filter(Boolean);
            const wrongPool = (ws.wrongPool || []).map(writeTaskFromDesc).filter(Boolean);
            if (!pool.length) { writeSessionClear(); saveToStorage(); renderWriteResume(); return; }
            beginWritePractice(pool, { batchSize: ws.batchSize, scopeContinue: ws.scopeContinue, isTodayReview: ws.isTodayReview, idiomReview: ws.idiomReview,
                                       onClose: () => { const st = document.getElementById('write-setup'); if (st) st.classList.remove('hidden'); } });
            const s = writePracticeState;
            s.pool = pool;            // 섞지 않고 남은 차례 그대로
            s.phase = ws.phase || 1;
            s.done = ws.done || 0;
            s.wrongPool = wrongPool;
            s.finalPool = (ws.finalPool || []).map(writeTaskFromDesc).filter(Boolean);
            s.results = Array.isArray(ws.results) ? ws.results : [];
            s.failedOnce = ws.failedOnce || {};
            s.gradeBeforeFail = ws.gradeBeforeFail || {};
            s.gradFail = ws.gradFail || {};
            s.wrongCount = ws.wrongCount || 0;
            s.totalCount = ws.totalCount || pool.length;
            renderWritePractice();
        }
        function discardWriteSession() {
            writeSessionClear();
            saveToStorage();
            renderWriteResume();
        }
        //   쓰기 설정 화면 맨 위의 '아까 하던 쓰기 복습' 줄
        function renderWriteResume() {
            const box = document.getElementById('write-resume-banner');
            if (!box) return;
            const ws = writeSessionLive();
            if (!ws || writePracticeState) { box.innerHTML = ''; box.classList.add('hidden'); return; }
            const where = ws.phase === 1 ? `1바퀴 · 남은 ${ws.pool.length}개` : (ws.phase === 2 ? `2바퀴(익히기) · ${ws.pool.length}개` : (ws.phase === 3 ? `3바퀴(중간 시험) · ${ws.pool.length}개` : `4바퀴(마지막 시험) · ${ws.pool.length}개`));
            const wrong = (ws.wrongPool || []).length;
            const title = ws.stale ? `지난번 쓰기 복습에서 틀린 ${wrong}개가 남았어요` : '아까 하던 쓰기 복습이 있어요';
            box.classList.remove('hidden');
            box.innerHTML = `<div class="flex items-center gap-3 text-left px-4 py-3 rounded-2xl bg-violet-50 border border-violet-200">
                    <span class="text-2xl">✍️</span>
                    <div class="flex-1 min-w-0">
                        <p class="text-sm font-black text-violet-800">${title}</p>
                        <p class="text-[11px] font-bold text-violet-500">${ws.stale ? (ws.phase >= 3 ? `${where}부터` : '2바퀴(보고 쓰기)부터 익혀요') : `${where}${wrong ? ` · 틀린 것 ${wrong}개` : ''}`}</p>
                    </div>
                    <button type="button" onclick="discardWriteSession()" class="shrink-0 px-2.5 py-2 rounded-xl bg-white border border-violet-200 text-violet-500 text-xs font-bold hover:bg-violet-100">새로 시작</button>
                    <button type="button" onclick="resumeWriteSession()" class="shrink-0 px-3 py-2 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-black">이어서 하기</button>
                </div>`;
        }

        function writePracticeSave() {
            writeSessionSnapshot();   // [냐냐 요청] 이어하기 — 저장 전에 진행 상태를 싣는다
            try { if (typeof saveToStorage === 'function') saveToStorage(); } catch (err) {}
            if (typeof updateStatsSoon === 'function') updateStatsSoon(); else if (typeof updateStats === 'function') updateStats();
            // [냐냐 요청] 헤더 '오늘의 복습' 배너도 실시간 갱신
            if (typeof renderTodayReview === 'function') { try { renderTodayReview(); } catch (err) {} }
        }


        // ============================================================
        // [냐냐 요청] 관용구 사전 (2026-09-15). 단어장 안에서 버튼으로 오간다.
        //   1314개라 단어장과 맞먹는 규모다 — 검색·페이지 넘김을 그대로 쓴다.
        //   카드 모양도 단어장과 같은 틀을 쓴다 (냐냐님 말씀 — 편집 안 해도 되니 편하다).
        //   ⚠️ 기존 단어장은 건드리지 않는다. 모드가 'idiom' 일 때만 이 길로 샌다.
        //   ⚠️ 점수는 표현마다 따로다 (idiomScores). 주인 단어 점수와 섞이지 않는다.
        // ============================================================
        let vocabMode = 'word';   // 'word' | 'idiom'

        //   [냐냐 요청] 품사마다 다른 색 (2026-09-15). 단어 카드의 품사 뱃지와 같은 색을 쓴다.
        //   명사는 성에 따라 갈린다 (M. 파랑 / F. 분홍 / N. 회색).
        const POS_CHIP_COLOR = {
            verb: 'bg-orange-100 text-orange-600', adjective: 'bg-amber-100 text-amber-700',
            adverb: 'bg-emerald-100 text-emerald-700', preposition: 'bg-teal-100 text-teal-700',
            conjunction: 'bg-cyan-100 text-cyan-700', pronoun: 'bg-pink-100 text-pink-700',
            interrogative: 'bg-indigo-100 text-indigo-700', phrase: 'bg-purple-100 text-purple-600'
        };
        function posChipColor(w) {
            if (!w) return 'bg-slate-100 text-slate-600';
            if (w.pos === 'noun') {
                if (w.gender === 'masculine') return 'bg-blue-100 text-blue-600';
                if (w.gender === 'feminine') return 'bg-rose-100 text-rose-600';
                return 'bg-slate-100 text-slate-600';
            }
            return POS_CHIP_COLOR[w.pos] || 'bg-slate-100 text-slate-600';
        }
        function posChipLabel(w) {
            if (!w) return '';
            if (w.pos === 'interrogative') return 'Int.';
            return (typeof getPosAbbreviation === 'function') ? getPosAbbreviation(w.pos, w.gender) : (w.pos || '');
        }


        function renderVocabModeBtn() {
            const btn = document.getElementById('vocab-mode-btn');
            if (!btn) return;
            const onIdiom = (vocabMode === 'idiom');
            btn.innerHTML = onIdiom ? '📖 단어장' : '📘 관용구';
            btn.title = onIdiom ? '단어장으로 돌아가요' : '관용구 사전을 봐요';
            btn.className = onIdiom
                ? 'px-2.5 h-7 rounded-lg border border-violet-400 bg-violet-50 text-[11px] font-bold text-violet-700 transition-all active:scale-95 whitespace-nowrap'
                : 'px-2.5 h-7 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[11px] font-bold text-slate-500 transition-all active:scale-95 whitespace-nowrap';
        }

        function toggleVocabMode() {
            vocabMode = (vocabMode === 'idiom') ? 'word' : 'idiom';
            currentPage = 1;
            renderVocabModeBtn();
            renderWordList();
        }

        //   단어장 전체에서 관용구를 뽑아 한 줄씩 (주인 단어를 달고 온다)
        function allIdiomRows() {
            const out = [];
            (vocabulary || []).forEach(w => {
                (typeof wordIdiomList === 'function' ? wordIdiomList(w) : []).forEach(it => {
                    if (!it || !it.idiom) return;
                    out.push({ owner: w, it, text: String(it.idiom), meaning: String(it.idiomMeaning || '') });
                });
            });
            return out;
        }

        function renderIdiomList() {
            const grid = document.getElementById('vocabulary-grid');
            const emptyState = document.getElementById('vocab-empty-state');
            if (!grid) return;
            const raw = document.getElementById('search-bar').value.trim().toLowerCase();
            const q = stripAccents(raw);
            const isSearching = q.length > 0;

            let rows = allIdiomRows();
            if (isSearching) {
                rows = rows.filter(r => stripAccents(r.text.toLowerCase()).includes(q)
                    || stripAccents(r.meaning.toLowerCase()).includes(q)
                    || idiomShownWords(r.owner, r.it).some(o => stripAccents(String(o.word || '').toLowerCase()).includes(q)));
            }
            // [냐냐 지적] 필터가 하나도 안 걸리고 있었다 (2026-09-15). 검색·정렬만 썼다.
            //   관용구에도 점수·등급·DELE 가 있으니 단어장과 같은 필터를 그대로 건다.
            //   ⚠️ 품사는 표현 자체엔 없다 — 주인 단어의 품사로 거른다 (카드에 그게 보이므로 결이 맞다).
            //   ⚠️ 검색 중에는 단어장과 마찬가지로 필터를 무시한다 (전체에서 찾는다).
            if (!isSearching) {
                const posF = activeFilterPos, deleF = activeFilterDele;
                const mF = activeFilterMastery, wF = activeFilterWeak;
                rows = rows.filter(r => {
                    const ref = r.it.iid || r.text;
                    const g = getIdiomGrade(r.owner.id, ref);
                    const isMaster = (g === 'mastered' || g === 'perfect');
                    const isWeak = (g === 'weak' || g === 'critical');
                    if (posF.length && !idiomShownWords(r.owner, r.it).some(o => posF.includes(o.pos))) return false;
                    const ilv = (typeof normDeleLevel === 'function' ? normDeleLevel(r.it.dele) : r.it.dele) || '';
                    if (deleF.length && ilv && !deleF.includes(ilv)) return false;   // 레벨 없는 건 안 거른다
                    if (mF === 'mastered' && !isMaster) return false;
                    if (mF === 'not-mastered' && isMaster) return false;
                    if (wF === 'weak' && !isWeak) return false;
                    if (wF === 'not-weak' && isWeak) return false;
                    return true;
                });
            }
            //   [냐냐 요청] 단어장과 같은 정렬 기준을 따른다 (2026-09-15).
            //   관용구엔 등록일이 없어서 '등록순' 이 안 먹었다 — 주인 단어의 등록일로 대신한다.
            const sc = (r) => getIdiomScore(r.owner.id, r.it.iid || r.text);
            //   관용구 제 등록일이 있으면 그것으로, 없는 옛 줄은 주인 단어 등록일로 갈음한다
            const reg = (r) => Number(r.it.addedAt) || Number(r.owner.createdAt) || 0;
            const mode = isSearching ? 'alpha-asc' : activeFilterSort;
            const byText = (a, b) => a.text.localeCompare(b.text, 'es');
            if (mode === 'recent') rows.sort((a, b) => (reg(b) - reg(a)) || byText(a, b));
            else if (mode === 'oldest') rows.sort((a, b) => (reg(a) - reg(b)) || byText(a, b));
            else if (mode === 'score-desc') rows.sort((a, b) => (sc(b) - sc(a)) || byText(a, b));
            else if (mode === 'alpha-desc') rows.sort((a, b) => byText(b, a));
            else if (mode === 'alpha-asc') rows.sort(byText);
            else rows.sort((a, b) => (sc(a) - sc(b)) || byText(a, b));   // 기본: 약한 것부터

            if (!rows.length) {
                grid.innerHTML = '';
                if (emptyState) {
                    const t = document.getElementById('vocab-empty-title');
                    const d = document.getElementById('vocab-empty-desc');
                    if (t) t.innerText = isSearching ? '찾는 관용구가 없어요' : '등록된 관용구가 아직 없어요!';
                    if (d) d.innerText = isSearching ? '다른 말로 찾아보세요.' : '단어를 등록할 때 관용구도 같이 적어두면 여기에 모여요.';
                    emptyState.classList.remove('hidden');
                }
                renderPagination(0, 0);
                return;
            }
            if (emptyState) emptyState.classList.add('hidden');

            let pageItems = rows, totalPages = 1;
            if (!isSearching) {
                totalPages = Math.max(1, Math.ceil(rows.length / WORDS_PER_PAGE));
                if (currentPage > totalPages) currentPage = totalPages;
                if (currentPage < 1) currentPage = 1;
                const start = (currentPage - 1) * WORDS_PER_PAGE;
                pageItems = rows.slice(start, start + WORDS_PER_PAGE);
            }
            renderPagination(isSearching ? 0 : totalPages, rows.length);
            //   요약 줄과 필터 버튼 색도 같이 갱신한다 (단어장과 같은 자리를 쓴다)
            renderFilterSummary();
            syncFilterBtnColor();

            grid.innerHTML = pageItems.map(r => {
                const idRef = r.it.iid || r.text;
                const grade = getIdiomGrade(r.owner.id, idRef);
                const gi = GRADE_INFO[grade] || GRADE_INFO.normal;
                const rec = idiomScores[idiomKey(r.owner.id, idRef)] || {};
                const tries = (rec.correctTotal || 0) + (rec.wrongTotal || 0);
                const acc = tries ? Math.round((rec.correctTotal || 0) / tries * 100) : null;
                //   곡선에 들어와 있으면 오늘 차례인지도 같이 보여준다
                const cr = (idiomReview || {})[idiomKey(r.owner.id, idRef)];
                const due = cr && cr.lastWrongDate && typeof curveIsDue === 'function'
                    && curveIsDue(cr.lastReviewDate, cr.lastWrongDate, cr.stage || 0, cr.keepDueDate);
                //   [냐냐 요청] 주인 단어 줄은 품사·단어·뜻·그 단어 점수를 한 줄로 (2026-09-15).
                //   사전 아이콘 대신 품사를 쓰고, 품사마다 색이 다르다.
                //   [냐냐 요청] 같이 쓰는 단어가 있으면 원단어 줄이 그만큼 늘어난다 (2026-10-02)
                const ownerLines = idiomShownWords(r.owner, r.it).map(ow => {
                    const owGi = GRADE_INFO[getWordGrade(ow)] || GRADE_INFO.normal;
                    const owMean = String(ow.meaning || '').split(/[,;/·]/)[0].trim();
                    return `
                            <button onclick="openWordView('${escapeAttr(String(ow.id))}')" title="이 표현이 딸린 단어를 열어요"
                                class="w-full flex items-center gap-1.5 text-left rounded-lg hover:opacity-70 transition-opacity">
                                <span class="shrink-0 px-2 py-0.5 text-[10px] font-black rounded-full ${posChipColor(ow)}">${posChipLabel(ow)}</span>
                                <span class="text-[12px] font-extrabold text-slate-800 shrink-0">${escapeHtml(String(ow.word || ''))}</span>
                                <span class="text-[11px] text-slate-400 truncate min-w-0 flex-1">${escapeHtml(owMean)}</span>
                                <span class="shrink-0 px-2 py-0.5 rounded-lg text-[11px] font-black ${owGi.badge}" title="${owGi.label} · 그 단어의 점수">${formatScore(ow)}</span>
                            </button>`;
                }).join('<div class="h-1.5"></div>');
                return `
                <div class="rounded-3xl p-5 bg-white border border-slate-200 flex flex-col justify-between hover:shadow-md transition-all duration-300 relative gap-3">
                    <div class="space-y-2.5">
                        <div class="flex items-start justify-between gap-2">
                            <span class="min-w-0 leading-tight" style="word-break:break-word;">
                                <span class="text-lg font-extrabold text-slate-900 tracking-tight align-middle">${escapeHtml(r.text)}</span>
                                ${due ? '<span class="ml-1 align-middle text-[10px] font-black text-amber-700 bg-amber-100 rounded-full px-2 py-0.5">오늘 복습</span>' : ''}
                                <span class="block text-sm text-slate-500 font-semibold mt-0.5">${escapeHtml(r.meaning)}</span>
                                ${/* [냐냐 요청] 관용구 예문은 사전에서 보인다 (2026-10-06) */''}
                                ${r.it.example ? `<span class="block text-[13px] text-slate-600 italic mt-1.5 leading-snug">${escapeHtml(r.it.example)}</span>${r.it.exampleMeaning ? `<span class="block text-[12px] text-slate-400 leading-snug">${escapeHtml(r.it.exampleMeaning)}</span>` : ''}` : ''}
                            </span>
                            ${/* [냐냐 요청] 관용구 점수는 스피커 옆에 */''}
                            ${/* [냐냐 요청] 스피커 · 등급버튼 · DELE · 점수 차례로 (2026-09-15) */''}
                            <span class="flex items-center gap-1.5 shrink-0">
                                <button onclick="speakText(event, '${escapeAttr(r.text)}')" class="text-slate-400 hover:text-violet-500 transition-colors py-0.5 px-1"><i class="fa-solid fa-volume-high text-sm"></i></button>
                                ${gradeCycleBtnHtml(grade, `cycleIdiomGrade('${escapeAttr(String(r.owner.id))}', '${escapeAttr(String(idRef))}', event)`)}
                                ${acc === null ? '' : `<span class="text-[10px] font-bold text-slate-300">${acc}%</span>`}
                                ${/* [냐냐 요청] 점수는 그대로, 곡선에만 넣기 — DELE 옆 아이콘 (2026-11-05) */''}
                                ${curveManualChipHtml((idiomReview || {})[idiomKey(r.owner.id, idRef)], 'idiom', `toggleIdiomCurveManual('${escapeAttr(String(r.owner.id))}', '${escapeAttr(String(idRef))}', event)`)}
                                <span class="inline-flex items-center">${deleLevelBadgeHtml(r.it.dele)}</span>
                                <span class="px-2 py-0.5 text-[11px] font-black rounded-lg ${gi.badge}" title="${gi.label} · 이 표현의 점수 (${SCORE_MIN} ~ ${SCORE_MAX})">${formatIdiomScore(r.owner.id, idRef)}</span>
                            </span>
                        </div>
                        ${/* [냐냐 요청] 원단어 줄을 박스로 가둔다 — 단어장에서 관용구를 가두는 것과 같은 모양 */''}
                        <div class="bg-slate-50 border-l-2 border-violet-500 rounded-r-xl p-2.5">
                            <span class="block text-[8px] font-black text-violet-500 uppercase mb-1">Palabra (원단어)</span>
                            ${ownerLines}
                        </div>
                    </div>
                </div>`;
            }).join('');
        }

        function renderWordList() {
            renderStreakBadge();
            renderTodayReview();
            renderTenseGapAlert();
            renderVocabModeBtn();
            //   [냐냐 요청] 관용구 사전 모드면 그쪽으로 샌다 (단어장은 그대로 둔다)
            if (vocabMode === 'idiom') { renderIdiomList(); return; }
            const grid = document.getElementById('vocabulary-grid');
            const emptyState = document.getElementById('vocab-empty-state');
            const rawSearchVal = document.getElementById('search-bar').value.trim().toLowerCase();
            const searchVal = stripAccents(rawSearchVal); // [냐냐 PATCH] 악센트 무시 (o=ó)
            const isSearching = searchVal.length > 0; // [냐냐 PATCH] 검색 중이면 필터 무시하고 전체에서 검색
            const masteryFilter = isSearching ? 'all' : activeFilterMastery;
            const weakFilter = isSearching ? 'all' : activeFilterWeak;
            const posFilterActive = isSearching ? [] : activeFilterPos;
            const deleFilter = isSearching ? [] : activeFilterDele;
            // 검색 중이면 결과를 펼쳐서 보여주고, 아니면 전체 펼침 상태를 따름(기본 접힘)
            const expandedAll = (searchVal.length > 0 || todayWrongFilterActive) ? true : wordListExpandedAll;
            
            const filtered = vocabulary.filter(w => {
                const queryInWord = stripAccents(w.word.toLowerCase()).includes(searchVal);
                const queryInMeaning = stripAccents(w.meaning.toLowerCase()).includes(searchVal);
                // [냐냐 요청] 관용구도 찾아준다. 1113개가 검색에서 통째로 빠져 있어서
                //   'ganas' 를 쳐도 morirse de ganas 를 못 찾았다 (뭘 등록했는지 알 길이 없었다).
                const queryInIdiom = searchVal.length > 0 && wordIdiomList(w).some(it =>
                    stripAccents(String(it.idiom).toLowerCase()).includes(searchVal)
                    || stripAccents(String(it.idiomMeaning).toLowerCase()).includes(searchVal));
                const matchesSearch = queryInWord || queryInMeaning || queryInIdiom; // 메모는 여전히 제외
                const matchesPos = posFilterActive.length === 0 || posFilterActive.includes(w.pos);
                //   [냐냐 요청] DELE 레벨 — 아무것도 안 고르면 전체, 'none' 은 아직 레벨이 없는 것
                const matchesDele = deleFilter.length === 0
                    || (() => {
                        const lv = ((typeof normDeleLevel === 'function') ? normDeleLevel(w.deleLevel) : w.deleLevel) || '';
                        return !lv || deleFilter.includes(lv);   // 레벨이 아직 없는 건 안 거른다
                    })();
                // [냐냐 PATCH] 마스터 상태 (전체/마스터만/미마스터)
                const matchesMastery = masteryFilter === 'all'
                    || (masteryFilter === 'mastered' && w.mastered)
                    || (masteryFilter === 'not-mastered' && !w.mastered);
                // [냐냐 PATCH] 약점 필터 (전체/약점만/약점제외) — 분리됨
                const matchesWeak = weakFilter === 'all'
                    || (weakFilter === 'weak' && w.weak)
                    || (weakFilter === 'not-weak' && !w.weak);
                // [냐냐 요청] '오늘 틀린 단어'는 말 그대로 오늘 틀린 것만. (복습 주기는 헤더 배너가 담당)
                const matchesTodayWrong = !todayWrongFilterActive || (!w.mastered && w.lastWrongDate && daysSince(w.lastWrongDate) === 0);
                return matchesSearch && matchesPos && matchesDele && matchesMastery && matchesWeak && matchesTodayWrong;
            });

            // [냐냐 PATCH] 필터/정렬 요약 한 줄 + 활성 표시점
            renderFilterSummary();
            syncFilterBtnColor();
            //   ⚠️ ON/OFF 는 syncFilterBtnColor 안으로 옮겼으니 여기서 다시 적어준다
            const dBtn = document.getElementById('display-panel-btn');
            if (dBtn) dBtn.className = isDisplayDefault()
                ? "w-10 h-10 bg-slate-50 hover:bg-slate-100 rounded-xl border border-slate-200 text-sm text-slate-600 transition-all flex items-center justify-center"
                : "w-10 h-10 bg-violet-100 hover:bg-violet-200 rounded-xl border border-violet-400 text-sm text-violet-700 transition-all flex items-center justify-center";

            // [냐냐 PATCH] 단어 목록은 항상 ABC순(정관사 제외) — 검색 결과도 정렬
            const sortMode = isSearching ? 'alpha-asc' : activeFilterSort;

            // [냐냐 PATCH] 정렬용으로만 맨 앞 정관사/부정관사를 떼어냄 (단수·복수 모두)
            // 예: "el libro" → "libro", "las casas" → "casas". 화면에 보이는 단어는 그대로 유지됨.
            const stripArticle = (w) => {
                return (w || '')
                    .toLowerCase()
                    .trim()
                    .replace(/^(el\/la|los\/las|el|la|los|las|un|una|unos|unas)\s+/, '')
                    // [냐냐 PATCH] 알파벳 정렬 시 기호는 무시 (¿ ¡ [ ] ( ) ~ - · , . 등)
                    .replace(/[^\p{L}\p{N}\s]/gu, '')
                    .trim();
            };

            let filteredSorted = filtered;
            if (isSearching) {
                // [냐냐 PATCH] 검색 시: 완전 일치 → 검색어로 시작 → 포함, 그 안에서는 ABC순
                const q = searchVal; // 이미 악센트 제거됨
                const rank = (w) => {
                    const word = stripAccents(stripArticle(w.word));
                    const meaning = stripAccents((w.meaning || '').toLowerCase().trim());
                    if (word === q || meaning === q) return 0;           // 단어나 뜻이 정확히 일치 → 맨 위
                    if (word.startsWith(q)) return 1;                     // 검색어로 시작
                    return 2;                                             // 포함
                };
                filteredSorted = [...filtered].sort((a, b) => {
                    const ra = rank(a), rb = rank(b);
                    if (ra !== rb) return ra - rb;
                    return stripArticle(a.word).localeCompare(stripArticle(b.word));
                });
            } else if (sortMode === 'oldest') {
                filteredSorted = [...filtered].reverse();
            } else if (sortMode === 'alpha-asc') {
                filteredSorted = [...filtered].sort((a, b) => stripArticle(a.word).localeCompare(stripArticle(b.word)));
            } else if (sortMode === 'alpha-desc') {
                filteredSorted = [...filtered].sort((a, b) => stripArticle(b.word).localeCompare(stripArticle(a.word)));
            } else if (sortMode === 'weak-score') {
                // [냐냐 PATCH-0배치] 점수 낮은순(=약한 단어 먼저)
                filteredSorted = [...filtered].sort((a, b) => getScore(a) - getScore(b));
            } else if (sortMode === 'score-desc') {
                // [냐냐 PATCH-0배치] 점수 높은순(=잘 아는 단어 먼저)
                filteredSorted = [...filtered].sort((a, b) => getScore(b) - getScore(a));
            }
            // 'recent'는 등록 시 배열 맨 앞에 추가되므로(unshift) 별도 처리 없이 그대로 사용

            if (filteredSorted.length === 0) {
                grid.innerHTML = '';
                // [냐냐 요청] 검색해서 안 나온 경우엔 그 검색어를 바로 등록할 수 있게 안내를 바꾼다
                //   (버튼을 누르면 openWordModalFromSearch 가 검색어를 등록창에 채워준다)
                const q = document.getElementById('search-bar').value.trim();
                const t = document.getElementById('vocab-empty-title');
                const d = document.getElementById('vocab-empty-desc');
                const b = document.getElementById('vocab-empty-btn');
                const short = q.length > 20 ? q.slice(0, 20) + '…' : q;
                if (q) {
                    if (t) t.innerText = `"${short}" 는 아직 단어장에 없어요`;
                    if (d) d.innerText = '아래 버튼을 누르면 이 말이 등록창에 채워져요.';
                    if (b) b.innerHTML = `<i class="fa-solid fa-plus"></i> "${escapeHtml(short)}" 등록하기`;
                } else {
                    if (t) t.innerText = '등록된 단어가 아직 없어요!';
                    if (d) d.innerText = '새로운 단어를 등록하고 스페인어 학습을 시작해보세요!';
                    if (b) b.innerText = '첫 단어 등록하기';
                }
                emptyState.classList.remove('hidden');
                renderPagination(0, 0); // [냐냐 PATCH-페이지네이션] 결과 없으면 바도 숨김
                lastFilteredWords = []; // [냐냐 요청] 쓰기 연습이 쓸 목록
                updateWritePracticeBtn();
                return;
            }
            emptyState.classList.add('hidden');
            // [냐냐 요청] 지금 보고 있는 목록(필터·검색 반영)을 쓰기 연습에서 그대로 사용
            lastFilteredWords = filteredSorted;
            updateWritePracticeBtn();

            //   같은 철자·다른 품사 짝 찾기용 (카드 오른쪽 칩)
            const spellingIndex = buildSpellingIndex();
            // [냐냐 PATCH-페이지네이션] 검색 중엔 페이지 없이 전체 표시, 아니면 50개씩 잘라 그림
            let pageItems = filteredSorted;
            let totalPages = 1;
            if (!isSearching) {
                totalPages = Math.max(1, Math.ceil(filteredSorted.length / WORDS_PER_PAGE));
                // 필터/정렬로 결과가 줄어서 현재 페이지가 범위를 벗어나면 마지막 페이지로 보정
                if (currentPage > totalPages) currentPage = totalPages;
                if (currentPage < 1) currentPage = 1;
                const start = (currentPage - 1) * WORDS_PER_PAGE;
                pageItems = filteredSorted.slice(start, start + WORDS_PER_PAGE);
            }
            // 검색 중이면 페이지 바 숨김, 아니면 렌더
            renderPagination(isSearching ? 0 : totalPages, filteredSorted.length);

            let html = '';
            pageItems.forEach(w => {
                const isVerb = w.pos === 'verb';
                
                // 품사 뱃지 완벽한 영어 약어 표기로 개편 (F., M., N., V., Adj., Adv., Prep., Conj., Pron., Phr.)
                let badgeMarkup = '';
                if (w.pos === 'noun') {
                    if (w.gender === 'masculine') {
                        badgeMarkup = `<span class="px-2.5 py-0.5 text-[10px] font-black rounded-full bg-blue-100 text-blue-600 shadow-sm">M.</span>`;
                    } else if (w.gender === 'feminine') {
                        badgeMarkup = `<span class="px-2.5 py-0.5 text-[10px] font-black rounded-full bg-rose-100 text-rose-600 shadow-sm">F.</span>`;
                    } else {
                        badgeMarkup = `<span class="px-2.5 py-0.5 text-[10px] font-black rounded-full bg-slate-100 text-slate-600 shadow-sm">N.</span>`;
                    }
                } else if (w.pos === 'verb') {
                    badgeMarkup = `<span class="px-2.5 py-0.5 text-[10px] font-black rounded-full bg-orange-100 text-orange-600 shadow-sm">V.</span>`;
                } else if (w.pos === 'adjective') {
                    let adjSubLabel = '';
                    if (w.adjAgreement === 'no-gender') adjSubLabel = ' <span class="px-2.5 py-0.5 text-[10px] font-black rounded-full bg-amber-50 text-amber-600 border border-amber-200 shadow-sm">성 변화 X</span>';
                    else if (w.adjAgreement === 'no-number') adjSubLabel = ' <span class="px-2.5 py-0.5 text-[10px] font-black rounded-full bg-amber-50 text-amber-600 border border-amber-200 shadow-sm">수 변화 X</span>';
                    else if (w.adjAgreement === 'invariable') adjSubLabel = ' <span class="px-2.5 py-0.5 text-[10px] font-black rounded-full bg-amber-50 text-amber-600 border border-amber-200 shadow-sm">변화 X</span>';
                    badgeMarkup = `<span class="px-2.5 py-0.5 text-[10px] font-black rounded-full bg-amber-100 text-amber-700 shadow-sm">Adj.</span>${adjSubLabel}`;
                } else if (w.pos === 'adverb') {
                    badgeMarkup = `<span class="px-2.5 py-0.5 text-[10px] font-black rounded-full bg-emerald-100 text-emerald-700 shadow-sm">Adv.</span>`;
                } else if (w.pos === 'preposition') {
                    badgeMarkup = `<span class="px-2.5 py-0.5 text-[10px] font-black rounded-full bg-teal-100 text-teal-700 shadow-sm">Prep.</span>`;
                } else if (w.pos === 'conjunction') {
                    badgeMarkup = `<span class="px-2.5 py-0.5 text-[10px] font-black rounded-full bg-cyan-100 text-cyan-700 shadow-sm">Conj.</span>`;
                } else if (w.pos === 'pronoun') {
                    badgeMarkup = `<span class="px-2.5 py-0.5 text-[10px] font-black rounded-full bg-pink-100 text-pink-700 shadow-sm">Pron.</span>`;
                } else if (w.pos === 'interrogative') {
                    badgeMarkup = `<span class="px-2.5 py-0.5 text-[10px] font-black rounded-full bg-indigo-100 text-indigo-700 shadow-sm">Int.</span>`;
                } else if (w.pos === 'phrase') {
                    badgeMarkup = `<span class="px-2.5 py-0.5 text-[10px] font-black rounded-full bg-purple-100 text-purple-600 shadow-sm">Phr.</span>`;
                }

                // [냐냐 PATCH] 정답률 배지 — 카드 우측 하단, 점수 배지 왼쪽으로 이동 (시도 3회 이상일 때만)
                const acc = getWordAccuracy(w);
                let accHtml = '';
                if (acc !== null) {
                    const accColor = acc >= 80 ? 'bg-emerald-100 text-emerald-700'
                        : acc >= 50 ? 'bg-amber-100 text-amber-700'
                        : 'bg-rose-100 text-rose-600';
                    accHtml = `<span class="px-2 py-0.5 text-[11px] font-black rounded-lg ${accColor}" title="이번 달 정답률 (정답 ${w.correctTotal||0} / 시도 ${(w.correctTotal||0)+(w.wrongTotal||0)})">${acc}%</span>`;
                }

                // [냐냐 PATCH-0배치] 등급 5단계 카드 스타일 (완벽=찐초록 / 마스터=연초록 / 일반 / 약점 / 치명적)
                const grade = getWordGrade(w);
                const cardStyle =
                      grade === 'perfect'  ? 'border-2 border-emerald-500 bg-emerald-50/70 shadow-sm'
                    : grade === 'mastered' ? 'border border-emerald-200 bg-emerald-50/30 shadow-xs'
                    : grade === 'critical' ? 'border-2 border-red-300 bg-red-50/60 shadow-xs'
                    : grade === 'weak'     ? 'border-2 border-amber-300 bg-amber-50/50 shadow-xs'
                    :                        'border border-slate-200 shadow-xs bg-white';
                const gi = GRADE_INFO[grade];

                let verbClassText = '';
                if (isVerb) {
                    if (w.verbClass === 'regular') {
                        verbClassText = '규칙';
                    } else {
                        verbClassText = `불규칙(${w.irregularType || '기타'})`;
                    }
                }

                const pairHtml = samePosPairChips(w, spellingIndex);
                const pairPad = pairHtml ? Math.max(0, pairChipPadPx(w, spellingIndex) - 130) : 0;   // 아이콘 칸(약 130px) 밑은 원래 비어 있다
                html += `
                <div class="rounded-3xl p-5 ${cardStyle} flex flex-col justify-between hover:shadow-md transition-all duration-300 relative group gap-3">
                    ${pairHtml ? `<div data-pair-closed="${w.id}" class="absolute right-5 bottom-5 flex gap-1 ${expandedAll ? 'hidden' : ''}">${pairHtml}</div>` : ''}
                    ${/* [냐냐 요청] 정답률 · DELE · 점수는 오른쪽 아래. 접혀 있을 땐 감춘다 (2026-09-15).
                         ⚠️ 셋의 높이가 어긋나던 건 DELE 뱃지를 감싼 span 때문이었다 — 그 span 이
                            flex 칸이 되면서 안쪽 뱃지는 줄높이대로만 커져 1~2px 낮았다.
                            감싸개에 inline-flex 를 줘서 안쪽 뱃지가 그대로 서게 한다. */''}
                    <div data-card-badges="${w.id}" class="absolute bottom-2.5 right-3.5 flex items-center gap-1.5 pointer-events-none select-none ${expandedAll ? '' : 'hidden'}">
                        ${accHtml}
                        ${/* [냐냐 요청] 곡선에만 넣기 — DELE 옆 아이콘 (2026-11-05). 감싸개가 pointer-events-none 이라 칩이 스스로 켠다 */''}
                        ${curveManualChipHtml(w, 'word', `toggleWordCurveManual('${w.id}', event)`)}
                        <span data-dele="${w.id}" class="inline-flex items-center">${(typeof deleLevelBadgeHtml === 'function') ? deleLevelBadgeHtml(w.deleLevel) : ''}</span>
                        <span class="px-2 py-0.5 text-[11px] font-black rounded-lg ${gi.badge}" title="${gi.label} · 통합 점수 (${SCORE_MIN} ~ ${SCORE_MAX})">${formatScore(w)}</span>
                    </div>
                    <!-- [냐냐 PATCH] 우측 하단: [정답률] [점수] -->
                    <div class="space-y-2.5">
                        <div class="flex items-start justify-between gap-2">
                            <button onclick="toggleWordCard('${w.id}')" class="flex items-start gap-2 min-w-0 text-left flex-1">
                                <i class="fa-solid fa-chevron-right text-slate-300 text-xs transition-transform shrink-0 mt-2" data-card-chevron="${w.id}"></i>
                                <span class="min-w-0 leading-tight" style="word-break:break-word;">
                                    <span class="text-lg font-extrabold text-slate-900 tracking-tight align-middle">${w.word}</span>
                                    <span class="inline-flex items-center gap-1.5 align-middle ml-1" style="transform: translateY(1px);">${badgeMarkup}</span>
                                    <span class="block text-sm text-slate-500 font-semibold mt-0.5 ${expandedAll ? 'hidden' : ''}" data-card-meaning="${w.id}"${pairHtml ? ` style="padding-right:${Math.round(pairPad)}px"` : ''}>${w.meaning}</span>
                                </span>
                            </button>
                            <div class="flex flex-col items-end gap-1.5 shrink-0">
                            <div class="flex items-center gap-1">
                                <button onclick="speakText(event, '${w.word}')" class="text-slate-400 hover:text-violet-500 transition-colors py-0.5 px-1 shrink-0"><i class="fa-solid fa-volume-high text-sm"></i></button>
                                ${gradeCycleBtnHtml(grade, `cycleWordGrade('${w.id}', event)`)}
                                <button onclick="openWordModal('${w.id}')" class="w-7 h-7 rounded-full bg-slate-50 hover:bg-slate-100 text-slate-500 flex items-center justify-center transition-all">
                                    <i class="fa-solid fa-pen text-xs"></i>
                                </button>
                                <button onclick="deleteWord('${w.id}', event)" class="w-7 h-7 rounded-full bg-slate-50 hover:bg-rose-50 hover:text-rose-600 text-slate-400 flex items-center justify-center transition-all">
                                    <i class="fa-solid fa-trash-can text-xs"></i>
                                </button>
                            </div>
                            ${pairHtml ? `<div data-pair-open="${w.id}" class="flex flex-wrap justify-end gap-1 ${expandedAll ? '' : 'hidden'}">${pairHtml}</div>` : ''}
                            </div>
                        </div>

                        <!-- 접히는 본문 -->
                        <div class="word-card-body space-y-2 ${expandedAll ? '' : 'hidden'}" data-card-body="${w.id}">${buildCardBody(w)}</div>
                    </div>
                </div>
                `;
            });

            grid.innerHTML = html;
            // 펼침 상태에 따라 chevron 회전 동기화
            if (expandedAll) {
                document.querySelectorAll('[data-card-chevron]').forEach(c => { c.style.transform = 'rotate(90deg)'; });
            }
        }

        // ============================================================
        // [냐냐 요청] 같은 철자인데 품사가 다른 단어를 카드 오른쪽(아이콘 밑)에 칩으로 (2026-10-06).
        //   el futuro(명사) 카드에 'adj. futuro(미래의)' — 누르면 그 단어 조회 창이 뜬다.
        //   품사별로 따로 등록하는 게 원칙이라(칸·점수가 품사마다 다름) 묶지 않고 서로 이어만 준다.
        // ============================================================
        function spellingKeyOf(w) {
            return String((w && w.word) || '').toLowerCase().normalize('NFC')
                .replace(/^(el\/la|los\/las|el|la|los|las)\s+/, '').trim();
        }
        function buildSpellingIndex() {
            const m = new Map();
            (vocabulary || []).forEach(w => { const k = spellingKeyOf(w); if (!k) return; if (!m.has(k)) m.set(k, []); m.get(k).push(w); });
            return m;
        }
        //   [냐냐 요청] 아이콘(⇄)은 반의어 같아서 빼고, 그 품사 배지 색으로 칠한다 (2026-10-06).
        function pairsOf(w, index) {
            return ((index || buildSpellingIndex()).get(spellingKeyOf(w)) || []).filter(o => o.id !== w.id);
        }
        function pairChipText(o) {
            //   [냐냐 요청] 명사는 성별로 — 여성 f. · 남성 m. · 구분 없음 n. (2026-10-07). la capital ↔ el capital 처럼 명사끼리 짝일 때 갈린다
            const nounAbbr = { feminine: 'f.', masculine: 'm.' };
            const abbr = (o.pos === 'noun') ? (nounAbbr[o.gender] || 'n.')
                : ((typeof SYN_POS_ABBR !== 'undefined' && SYN_POS_ABBR[o.pos]) || o.pos || '');
            const mean = String(o.meaning || '').split(/[,;]/)[0].trim();
            //   [냐냐 요청] 철자가 같으니 단어는 또 안 쓴다 — 품사와 뜻만 (adv. 늦게) (2026-10-06)
            return `${abbr} ${mean || String(o.word || '')}`;
        }
        function samePosPairChips(w, index) {
            const others = pairsOf(w, index);
            if (!others.length) return '';
            return others.map(o => `<button type="button" onclick="event.stopPropagation(); openWordView('${escapeAttr(String(o.id))}')" title="같은 철자, 다른 품사 — ${escapeAttr(String(o.meaning || ''))}"
                    class="px-2 rounded-full text-[10px] font-black leading-[18px] whitespace-nowrap hover:opacity-70 transition-opacity ${posChipColor(o)}">${escapeHtml(pairChipText(o))}</button>`).join('');
        }
        //   접힌 카드에선 오른쪽 아래, 뜻 줄과 같은 높이에 띄운다 — 오른쪽 칸에 줄을 보태면 카드가 다른 카드보다 길어지고
        //   왼쪽 뜻 줄과 높이가 어긋났다 (냐냐님 지적). 뜻이 칩 밑으로 들어가지 않게 그만큼 오른쪽을 비워 둔다.
        function pairChipPadPx(w, index) {
            const others = pairsOf(w, index);
            if (!others.length) return 0;
            return others.reduce((s, o) => s + pairChipText(o).length * 6.6 + 22, 0);
        }

        // [냐냐 PATCH-페이지네이션] 페이지 바 렌더
        //   [냐냐 요청] 검색창과 같이 고정되는 필터 줄 오른쪽으로 이동 (아래 바는 폐지).
        //   모바일은 ‹ 3/12 › 축소판, sm 이상에서 맨앞/맨뒤 화살표까지 전부 표시.
        function renderPagination(totalPages, totalCount) {
            const bar = document.getElementById('vocab-pagination-sticky');
            if (!bar) return;
            // 예전 위치(그리드 아래)에 남아 있던 바가 있으면 정리
            const legacy = document.getElementById('vocab-pagination');
            if (legacy) legacy.remove();

            if (!totalPages || totalPages <= 1) { bar.innerHTML = ''; bar.classList.add('hidden'); return; }
            bar.classList.remove('hidden');

            const atFirst = currentPage <= 1;
            const atLast = currentPage >= totalPages;
            const ACT = "w-7 h-7 flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-indigo-600 font-bold text-[11px] transition-all active:scale-90";
            const DIS = "w-7 h-7 flex items-center justify-center rounded-lg text-slate-200 font-bold text-[11px] cursor-not-allowed";
            const btn = (icon, onclick, disabled, title, extraClass) =>
                `<button ${disabled ? 'disabled' : `onclick="${onclick}"`} title="${title}" class="${disabled ? DIS : ACT} ${extraClass || ''}"><i class="fa-solid ${icon}"></i></button>`;

            bar.innerHTML = `
                <div class="flex items-center gap-0.5">
                    ${btn('fa-angles-left', 'gotoPage(1)', atFirst, '맨 앞', 'hidden sm:flex')}
                    ${btn('fa-angle-left', `gotoPage(${currentPage - 1})`, atFirst, '이전')}
                    <div class="flex items-center gap-1 px-1">
                        <input id="page-jump-input" type="number" min="1" max="${totalPages}" value="${currentPage}"
                            onkeydown="if(event.key==='Enter'){event.preventDefault();jumpToPage();}"
                            onblur="jumpToPage()"
                            title="총 ${totalCount}개 단어"
                            class="w-9 h-6 text-center text-xs font-bold text-indigo-600 bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-300 focus:bg-white [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none">
                        <span class="text-[11px] font-bold text-slate-400 whitespace-nowrap">/ ${totalPages}</span>
                    </div>
                    ${btn('fa-angle-right', `gotoPage(${currentPage + 1})`, atLast, '다음')}
                    ${btn('fa-angles-right', `gotoPage(${totalPages})`, atLast, '맨 뒤', 'hidden sm:flex')}
                </div>`;
        }

        // [냐냐 요청] 단어 목록 새로고침 — 약점·점수 변동이 목록에 바로 반영되도록
        //   [냐냐 요청] 새로고침이 '되돌리기' 노릇을 한다 (2026-09-16).
        //   제목줄 숫자로 바로 갈 수 있게 되면서 필터가 저절로 걸리는 길이 생겼다.
        //   그걸 푸는 자리가 필요한데, 새로고침이 이미 '원래대로' 를 뜻하는 버튼이라 여기에 싣는다.
        //   검색어·관용구 사전 전환·'오늘 틀린 단어' 까지 같이 푼다.
        function refreshWordList() {
            const icon = document.getElementById('vocab-refresh-icon');
            if (icon) {
                icon.classList.add('fa-spin');
                setTimeout(() => icon.classList.remove('fa-spin'), 600);
            }
            const sb = document.getElementById('search-bar');
            if (sb && sb.value) { sb.value = ''; if (typeof handleSearchInput === 'function') handleSearchInput(); }
            if (typeof vocabMode !== 'undefined' && vocabMode === 'idiom' && typeof toggleVocabMode === 'function') toggleVocabMode();
            if (typeof todayWrongFilterActive !== 'undefined') todayWrongFilterActive = false;
            if (typeof resetFilters === 'function') resetFilters();
            else if (typeof renderWordList === 'function') renderWordList();
            if (typeof updateStats === 'function') updateStats();
            //   [냐냐 요청] 토스트는 안 띄운다 (2026-09-16) — 버튼을 누른 사람이 이미 아는 일이다
        }

        // [냐냐 요청] 페이지 직접 입력 → 엔터/포커스아웃 시 이동
        function jumpToPage() {
            const inp = document.getElementById('page-jump-input');
            if (!inp) return;
            let n = parseInt(inp.value, 10);
            const max = parseInt(inp.getAttribute('max'), 10) || 1;
            if (isNaN(n)) { inp.value = currentPage; return; } // 잘못 입력하면 원래대로
            if (n < 1) n = 1;
            if (n > max) n = max;
            if (n === currentPage) { inp.value = currentPage; return; } // 그대로면 무시
            gotoPage(n);
        }

        // [냐냐 PATCH-페이지네이션] 페이지 이동 + 목록 맨 위로 스크롤
        function gotoPage(page) {
            if (page < 1) page = 1;
            currentPage = page;
            renderWordList();
            // 목록 맨 위로 스크롤 (검색바 sticky 아래로 자연스럽게)
            const grid = document.getElementById('vocabulary-grid');
            if (grid) {
                const top = grid.getBoundingClientRect().top + window.scrollY - 120;
                window.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
            }
        }

        // [냐냐 PATCH] 전체 접기/펼치기 버튼 토글
        function toggleExpandAllBtn() {
            const btn = document.getElementById('expand-all-btn');
            const willExpand = !wordListExpandedAll;
            setAllWordCards(willExpand);
            if (btn) {
                // [냐냐 PATCH-6배치] 아이콘만 남겨서 span이 없음 → 툴팁(title)과 아이콘만 바꿔줌
                btn.title = willExpand ? '전체 접기' : '전체 펼치기';
                const icon = btn.querySelector('i');
                if (icon) icon.className = willExpand ? 'fa-solid fa-down-left-and-up-right-to-center' : 'fa-solid fa-up-right-and-down-left-from-center';
            }
        }

        // [냐냐 PATCH] 단어 카드 하나 접기/펼치기
        // [냐냐 PATCH] 어떤 카드가 펼쳐져 있는지 기억 (설정 바꿔서 다시 그려도 유지)
        const expandedCardIds = new Set();

        // [냐냐 PATCH-성능] 카드 본문 HTML을 따로 생성 — 접힌 카드는 본문을 아예 안 만들고,
        //   펼칠 때(toggleWordCard) 그때 채운다 → 750개 카드도 처음엔 헤더만 그려서 훨씬 가벼움
        function buildCardBody(w) {
            const isVerb = w.pos === 'verb';
            return `
                        <!-- Meaning section -->
                        <div class="space-y-1">
                            <p class="text-sm font-bold text-slate-500 flex items-center gap-1.5">
                                <span class="w-1.5 h-1.5 bg-violet-500 rounded-full"></span>
                                <span>뜻:</span>
                                <strong class="text-slate-800 font-bold">${w.meaning}</strong>
                            </p>
                        </div>

                        <!-- [냐냐 PATCH-6배치] 동사 변형표 — 설정에서 체크된 시제만, 등록된 시제 전부 -->
                        ${(isVerb && isDisplayOn('conj')) ? buildCardConjHtml(w) : ''}

                        <!-- 관용구 먼저, 예문 나중 (순서 변경) -->
                        ${(() => {
                            if (!isDisplayOn('idioms')) return '';
                            const ownList = (w.idioms && w.idioms.length > 0) ? w.idioms : (w.idiom ? [{ idiom: w.idiom, idiomMeaning: w.idiomMeaning || '' }] : []);
                            //   [냐냐 요청] 다른 단어와 같이 쓰는 관용구도 똑같이 보인다 — 점수는 주인 단어 쪽 것
                            const idiomList = ownList.map(it => ({ it, oid: w.id }))
                                .concat(linkedIdiomsOf(w).map(x => ({ it: x.it, oid: x.owner.id })));
                            if (idiomList.length === 0) return '';
                            //   [냐냐 요청] 표현마다 제 점수를 오른쪽에 낸다 (2026-09-15)
                            const rows = idiomList.map(({ it: item, oid }, idx) => {
                                const ref = item.iid || item.idiom;
                                const gi = GRADE_INFO[getIdiomGrade(oid, ref)] || GRADE_INFO.normal;
                                return `
                                <div class="${idx > 0 ? 'mt-2 pt-2 border-t border-slate-200/70' : ''} flex items-center gap-2">
                                    <span class="min-w-0 flex-1">
                                        <p class="font-bold text-slate-800 select-all">${item.idiom}</p>
                                        <p class="text-slate-400 italic">${item.idiomMeaning || ''}</p>
                                    </span>
                                    ${curveManualChipHtml((idiomReview || {})[idiomKey(oid, ref)], 'idiom', `toggleIdiomCurveManual('${escapeAttr(String(oid))}', '${escapeAttr(String(ref))}', event)`)}
                                    ${deleLevelBadgeHtml(item.dele)}
                                    <span class="shrink-0 px-2 py-0.5 rounded-lg text-[11px] font-black ${gi.badge}" title="${gi.label} · 이 표현의 점수">${formatIdiomScore(oid, ref)}</span>
                                </div>`;
                            }).join('');
                            return `
                        <div class="bg-slate-50 border-l-2 border-violet-500 rounded-r-xl p-2.5 text-xs">
                            <span class="block text-[8px] font-black text-violet-500 uppercase mb-1">Expresión (관용구)</span>
                            ${rows}
                        </div>
                            `;
                        })()}
                        ${(w.example && isDisplayOn('example')) ? `
                        <div class="bg-teal-50/40 border-l-2 border-teal-400 rounded-r-xl p-2.5 text-xs">
                            <span class="block text-[8px] font-black text-teal-600 uppercase">Ejemplo (예문)</span>
                            <p class="font-bold text-slate-800 mt-0.5 select-all">${w.example}</p>
                            <p class="text-slate-400 italic">${w.exampleMeaning || ''}</p>
                        </div>
                        ` : ''}

                        <!-- 핵심만 정리된 노트 -->
                        ${(w.notes && isDisplayOn('notes')) ? `<div class="bg-amber-50/60 p-2.5 rounded-2xl text-[13px] text-amber-900 leading-snug whitespace-pre-wrap font-medium"><span class="font-bold text-amber-700 block text-[10px] uppercase tracking-wider mb-1.5"><i class="fa-solid fa-thumbtack text-[9px]"></i> NOTE</span>${w.notes}</div>` : ''}
                        ${isDisplayOn('synonyms') ? buildSynonymChipsHtml(w) : ''}
                        `;
        }

        function toggleWordCard(id) {
            const body = document.querySelector(`[data-card-body="${id}"]`);
            const chevron = document.querySelector(`[data-card-chevron="${id}"]`);
            const meaning = document.querySelector(`[data-card-meaning="${id}"]`);
            if (!body) return;
            const nowHidden = body.classList.toggle('hidden');
            //   [냐냐 요청] 접으면 점수·DELE·정답률도 같이 감춘다 (2026-09-15)
            const badges = document.querySelector(`[data-card-badges="${id}"]`);
            if (badges) badges.classList.toggle('hidden', nowHidden);
            if (nowHidden) expandedCardIds.delete(id); else expandedCardIds.add(id);
            //   펼칠 때 DELE 레벨이 없으면 그때 한 번 물어본다 (있으면 아무 일도 안 한다)
            if (!nowHidden && typeof ensureWordDeleLevel === 'function') ensureWordDeleLevel(id);
            if (chevron) chevron.style.transform = nowHidden ? 'rotate(0deg)' : 'rotate(90deg)';
            if (meaning) meaning.classList.toggle('hidden', !nowHidden);
            //   같은 철자·다른 품사 칩 — 접히면 뜻 줄 옆(오른쪽 아래), 펼치면 아이콘 밑
            const pc = document.querySelector(`[data-pair-closed="${id}"]`), po = document.querySelector(`[data-pair-open="${id}"]`);
            if (pc) pc.classList.toggle('hidden', !nowHidden);
            if (po) po.classList.toggle('hidden', nowHidden);
        }

        // 다시 그린 뒤 펼쳐져 있던 카드를 복원
        function restoreExpandedCards() {
            expandedCardIds.forEach(id => {
                const badges = document.querySelector(`[data-card-badges="${id}"]`);
                if (badges) badges.classList.remove('hidden');
                const body = document.querySelector(`[data-card-body="${id}"]`);
                const chevron = document.querySelector(`[data-card-chevron="${id}"]`);
                const meaning = document.querySelector(`[data-card-meaning="${id}"]`);
                if (!body) return;
                body.classList.remove('hidden');
                if (chevron) chevron.style.transform = 'rotate(90deg)';
                if (meaning) meaning.classList.add('hidden');
            });
        }

        // [냐냐 PATCH] 전체 접기/펼치기
        function setAllWordCards(expand) {
            wordListExpandedAll = expand;
            // [냐냐 PATCH] 개별 펼침 기억도 같이 갱신
            expandedCardIds.clear();
            if (expand) document.querySelectorAll('[data-card-body]').forEach(b => expandedCardIds.add(b.getAttribute('data-card-body')));
            document.querySelectorAll('[data-card-body]').forEach(b => b.classList.toggle('hidden', !expand));
            //   [냐냐 지적] 전체 펼치기로 열었을 땐 뷰지를 안 켜줘서 점수·DELE·정답률이 숨은 채로 남았다
            document.querySelectorAll('[data-card-badges]').forEach(b => b.classList.toggle('hidden', !expand));
            document.querySelectorAll('[data-card-chevron]').forEach(c => { c.style.transform = expand ? 'rotate(90deg)' : 'rotate(0deg)'; });
            document.querySelectorAll('[data-card-meaning]').forEach(m => m.classList.toggle('hidden', expand)); // 펼치면 헤더 뜻 숨김
        }
