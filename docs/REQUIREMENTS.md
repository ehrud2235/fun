# 요구사항 추적표

출처는 [MASTER_INSTRUCTIONS.md](MASTER_INSTRUCTIONS.md)의 장 번호다. `npm run trace`가 이 표의 코드 경로와 테스트 ID가 실제로 있는지 검사한다.

상태: **완료**(코드와 자동 테스트가 있음) · **부분**(일부만, 이유를 적음) · **예정** · **미완료**(이 환경에서 할 수 없음, 이유를 적음)

## 페르소나 (5장)

| ID | 요구사항 | 출처 | 코드 | 테스트 | 상태 |
|---|---|---|---|---|---|
| R-PER-01 | 이름과 소개만으로 AI를 만든다. 성격 유형을 고르게 하지 않는다 | 5, 17 | src/core/PersonaService.ts, src/client/pages/NewPersona.tsx | T-PER-01 | 완료 |
| R-PER-02 | AI가 지금까지의 대화와 지시, 피드백에 맞춰 대답한다 | 5, 9 | src/core/TrainingService.ts, src/core/prompts.ts | T-TRN-01, T-SRV-01 | 완료 |
| R-PER-03 | 좋아요·별로예요와 지시가 이후 대화와 프로필에 반영된다 | 4, 13 | src/core/TrainingService.ts, src/core/prompts.ts, src/core/PersonaService.ts | T-TRN-01, T-TRN-02, T-PER-02 | 완료 |
| R-PER-04 | 열 가지 특징을 뽑는다 | 5 | src/core/PersonaFingerprintEngine.ts, src/core/PersonaService.ts, src/core/text.ts | T-FPR-01, T-FPR-03, T-FPR-04, T-PER-02, T-TXT-01, T-TXT-02, T-TXT-03, T-TXT-04, T-TXT-06 | 완료 |
| R-PER-05 | 특징마다 근거를 보여 준다 | 13 | src/core/PersonaService.ts, src/client/pages/Profile.tsx | T-FPR-01, T-PER-02 | 완료 |
| R-PER-06 | 사용자가 성향을 확인하고 고친다. 고친 항목은 유지된다 | 5 | src/core/PersonaService.ts, src/client/pages/Profile.tsx | T-PER-04, T-PER-05 | 완료 |
| R-PER-07 | 서비스 안의 대화와 사용자가 직접 넣고 승인한 자료만 쓴다 | 5, 11 | src/core/TrainingService.ts, src/client/pages/Training.tsx | T-TRN-03, T-PER-07, T-SAF-01 | 완료 |
| R-PER-08 | 심리 유형을 진단하지 않는다 | 5, 11 | src/core/safety.ts, src/core/PersonaService.ts, src/core/prompts.ts | T-PER-03 | 완료 |
| R-PER-09 | AI를 저장하고 고치고 지운다 | 12 | src/client/SaveService.ts, src/client/store.ts | T-SAV-01, T-SAV-02, T-SAV-03, T-E2E-12 | 완료 |
| R-PER-10 | 서로 다른 대화로 만든 AI가 구별된다 | 13 | src/core/PersonaFingerprintEngine.ts, src/core/PersonaService.ts | T-FPR-02, T-PER-06 | 완료 |

## 상징물 (6장)

| ID | 요구사항 | 출처 | 코드 | 테스트 | 상태 |
|---|---|---|---|---|---|
| R-SIG-01 | 이름, 종류, 설명, 외형, 사용 방식, 이유, 구별점, 한 줄 소개를 모두 만든다 | 6.4 | src/core/SignatureGenerator.ts, src/client/components/forms.tsx | T-SIG-01, T-SIG-08 | 완료 |
| R-SIG-02 | 고정 목록에서 고르지 않고, 물건 말고도 개념·말버릇·전략을 허용한다 | 6, 6.1 | src/core/prompts.ts | T-SIG-02 | 완료 |
| R-SIG-03 | 프로필의 특징 하나에 묶이고, 고른 이유를 설명한다 | 6.2 | src/core/SignatureGenerator.ts, src/core/prompts.ts | T-SIG-03, T-SIG-08 | 완료 |
| R-SIG-04 | 대결마다 특징은 유지하고 모습은 달라진다 (Anchor + Surprise) | 6.3 | src/core/SignatureGenerator.ts, src/core/prompts.ts | T-SIG-04, T-BTL-15 | 완료 |
| R-SIG-05 | 양쪽이 비슷하면 다시 만든다 | 6.5 | src/core/SignatureGenerator.ts | T-SIG-05 | 완료 |
| R-SIG-06 | 검·방패 같은 흔한 물건이 되풀이되지 않게 한다 | 6.5 | src/core/SignatureGenerator.ts | T-SIG-06, T-SIG-08, T-SIG-09 | 완료 |
| R-SIG-07 | 다시 만들 때 예전 것과 겹치지 않는다 | 6.5, 13 | src/core/SignatureGenerator.ts, src/client/store.ts | T-SIG-07, T-SIG-09 | 완료 |

## 대결 (7장)

| ID | 요구사항 | 출처 | 코드 | 테스트 | 상태 |
|---|---|---|---|---|---|
| R-BTL-01 | 말싸움(VERBAL CLASH): 3라운드. 주장, 반박, 재반박, 예상 밖의 전개 | 7 | src/core/BattleModeEngine.ts, src/core/prompts.ts | T-BTL-01, T-BTL-02, T-BTL-04 | 완료 |
| R-BTL-02 | 상황극(WILD CLASH): 같은 상황에 각자의 물건·전략·행동으로 대응. 물리 공격 불필요 | 7 | src/core/BattleModeEngine.ts, src/core/prompts.ts | T-BTL-04, T-BTL-18 | 완료 |
| R-BTL-03 | 선택 → 주제 → 상징물 공개 → 행동 → 대응 → 전개 → 결과 → 장면 정리 | 7 | src/core/BattleOrchestrator.ts, src/core/ResultService.ts | T-BTL-02, T-BTL-10, T-SRV-05 | 완료 |
| R-BTL-04 | 상대의 실제 대사에 대응한다 | 7, 13 | src/core/BattleOrchestrator.ts, src/core/prompts.ts, src/core/ResultService.ts | T-BTL-03, T-BTL-10, T-BTL-11 | 완료 |
| R-BTL-05 | 자기 말투를 유지한다 | 7, 13 | src/core/prompts.ts, src/core/BattleOrchestrator.ts | T-BTL-03, T-BTL-12 | 완료 |
| R-BTL-06 | 대사가 짧다 | 7, 13 | src/core/BattleModeEngine.ts | T-BTL-06, T-BTL-12 | 완료 |
| R-BTL-07 | AI가 승패를 선언하지 못한다 | 7 | src/core/safety.ts, src/core/BattleModeEngine.ts | T-BTL-05, T-SAF-02 | 완료 |
| R-BTL-08 | 중간에 끊겨도 끝난 대사를 잃지 않고 잇는다 | 13 | src/core/BattleOrchestrator.ts, src/client/store.ts, src/client/HttpEngine.ts | T-BTL-07, T-BTL-08, T-BTL-13, T-BTL-14, T-BTL-16, T-SRV-06, T-E2E-11 | 완료 |

## 심판 (8장)

| ID | 요구사항 | 출처 | 코드 | 테스트 | 상태 |
|---|---|---|---|---|---|
| R-JDG-01 | 여섯 항목의 점수와 이유를 낸다 | 8 | src/core/BattleJudge.ts, src/core/prompts.ts, src/client/components/battle.tsx | T-JDG-01, T-JDG-03 | 완료 |
| R-JDG-02 | 승자는 점수로 계산하고, 보여 주는 순서로 편들지 않게 한다 | 7, 8 | src/core/BattleJudge.ts | T-JDG-01, T-JDG-02, T-JDG-04, T-SHR-07 | 완료 |
| R-JDG-03 | 심판이 없어도 결과를 보여 준다 | 8 | src/core/BattleOrchestrator.ts, src/core/ResultService.ts, src/client/pages/Result.tsx | T-JDG-05 | 완료 |
| R-JDG-04 | 사용자 투표와 반응을 판정과 분리한다 | 8 | src/core/ResultService.ts, src/client/components/reactions.tsx | T-RES-01, T-E2E-03 | 완료 |

## 화면 (9장)

| ID | 요구사항 | 출처 | 코드 | 테스트 | 상태 |
|---|---|---|---|---|---|
| R-UX-01 | 로비: 내 AI, 대결 상대, 훈련실, 기록 | 9 | src/client/pages/Lobby.tsx | T-E2E-01, T-E2E-04 | 완료 |
| R-UX-02 | 훈련실: 대화, 피드백, 페르소나 확인 | 9 | src/client/pages/Training.tsx | T-FPR-05, T-E2E-02 | 완료 |
| R-UX-03 | 프로필: 말투, 행동 습관, 대표 상징물, 독특한 표현 | 9 | src/client/pages/Profile.tsx, src/client/components/forms.tsx | T-PER-04, T-E2E-02 | 완료 |
| R-UX-04 | 대결 준비: 양쪽 AI, 모드, 주제 | 9 | src/client/pages/Match.tsx, src/client/store.ts | T-BTL-17, T-E2E-03 | 완료 |
| R-UX-05 | 대결장: 대사, 상징물, 행동 설명, 라운드 결과 | 9 | src/client/pages/Battle.tsx, src/client/components/battle.tsx, src/client/playback.ts | T-BTL-10, T-BTL-13, T-E2E-01, T-E2E-03 | 완료 |
| R-UX-06 | 결과: 판정, 재미있는 대사, 독특한 행동, 공유, 재대결 | 9 | src/client/pages/Result.tsx | T-BTL-18, T-E2E-01, T-E2E-03 | 완료 |
| R-UX-07 | 대결 기록을 남기고 다시 본다 | 9, 12 | src/client/pages/Records.tsx, src/client/store.ts, src/client/SaveService.ts | T-RES-06, T-E2E-03 | 완료 |
| R-UX-08 | 인상적인 장면을 뽑아 공유한다 | 7, 12 | src/core/ResultService.ts, src/core/share.ts, src/client/picture.ts, src/client/components/share.tsx | T-RES-04, T-RES-05, T-E2E-07 | 완료 |
| R-UX-09 | 그림 없이 이름과 설명만으로 상징물을 이해할 수 있다 | 9 | src/client/components/forms.tsx, src/client/pages/Lobby.tsx | T-SIG-01, T-E2E-01, T-E2E-02 | 완료 |
| R-UX-10 | 휴대전화 폭, 어두운 화면, 키보드로 쓸 수 있다 | 9 | src/client/styles.css, src/client/App.tsx | T-E2E-08, T-E2E-09, T-E2E-10 | 완료 |

## LLM 연동 (3, 10, 13장)

| ID | 요구사항 | 출처 | 코드 | 테스트 | 상태 |
|---|---|---|---|---|---|
| R-LLM-01 | 어댑터로 LLM을 바꿔 끼운다 | 3, 10 | src/server/config.ts, src/server/providers/AnthropicProvider.ts, src/server/providers/OpenAICompatibleProvider.ts, src/client/PageEngine.ts | T-LLM-08, T-LLM-09, T-LLM-10, T-LLM-11, T-LLM-12, T-LLM-14, T-LLM-17, T-E2E-14 | 완료 |
| R-LLM-02 | AI 응답을 구조화된 JSON으로 검증하고, 틀리면 한 번 다시 묻는다 | 10 | src/core/ModelGateway.ts | T-LLM-01, T-LLM-02, T-LLM-03, T-LLM-07 | 완료 |
| R-LLM-03 | Mock과 실제 결과를 모든 산출물에서 구분한다 | 3, 13 | src/core/ModelGateway.ts, src/core/mock/MockProvider.ts, src/client/components/parts.tsx, src/core/share.ts | T-LLM-06, T-LLM-13, T-LLM-16, T-RES-02, T-RES-04, T-E2E-03, T-E2E-13 | 완료 |
| R-LLM-04 | 실제 LLM이 실패해도 Mock으로 바꾸지 않는다 | 3, 13 | src/core/ModelGateway.ts, src/server/config.ts, src/server/app.ts, src/client/PageEngine.ts | T-LLM-04, T-LLM-12, T-LLM-15, T-SRV-02, T-E2E-14 | 완료 |
| R-LLM-05 | 응답 시간, 토큰, 비용을 기록한다 | 16 | src/core/ModelGateway.ts, src/server/config.ts, src/server/app.ts | T-LLM-05, T-LLM-12, T-SRV-04 | 완료 |
| R-LLM-06 | 실제 LLM으로 전체 흐름을 점검하는 도구가 있다 | 4, 12 | scripts/live-check.ts, scripts/rehearsal.ts | T-LLM-18, T-LLM-19 | 완료 |

## 개인정보와 안전 (11장)

| ID | 요구사항 | 출처 | 코드 | 테스트 | 상태 |
|---|---|---|---|---|---|
| R-PRV-01 | 원본 훈련 대화를 공유하지 않는다 | 11 | src/core/share.ts, src/core/text.ts, src/client/components/share.tsx | T-TXT-05, T-SHR-02, T-SHR-03, T-RES-03, T-E2E-05, T-E2E-06 | 완료 |
| R-PRV-02 | 사용자가 승인한 정보만 공유한다 | 11 | src/core/share.ts, src/client/components/share.tsx, src/client/pages/Card.tsx | T-SHR-01, T-SHR-04, T-SHR-05, T-SHR-06, T-E2E-05 | 완료 |
| R-PRV-03 | 서버가 대화를 저장하거나 기록하지 않는다 | 11 | src/server/app.ts | T-SRV-03 | 완료 |
| R-PRV-04 | API 키가 화면으로 나가지 않는다 | 3, 11 | src/server/app.ts | T-LLM-13 | 완료 |
| R-SAF-01 | 특정 개인을 괴롭히는 데 쓰이지 않게 한다 | 11 | src/core/safety.ts, src/core/prompts.ts | T-SAF-01, T-SAF-03, T-BTL-09 | 완료 |
| R-SAF-02 | 현실의 위험한 행동을 구체적으로 설명하지 않는다 | 11 | src/core/prompts.ts | T-SAF-03 | 완료 |

## 개발 방식과 검증 (10, 13, 15장)

| ID | 요구사항 | 출처 | 코드 | 테스트 | 상태 |
|---|---|---|---|---|---|
| R-DEV-01 | 지정한 기술만 쓰고 게임 엔진을 넣지 않는다 | 10 | package.json | T-DEV-01 | 완료 |
| R-DEV-02 | 모듈 열 개의 책임을 나누고, LLM 호출과 결과 계산을 화면과 분리한다 | 10 | src/core/engine.ts, src/client/HttpEngine.ts, src/client/PageEngine.ts | T-DEV-02 | 완료 |
| R-DEV-03 | 요구사항을 코드, 테스트와 연결한다 | 15 | scripts/check-traceability.ts | T-DEV-03 | 완료 |
| R-VAL-01 | 사용자 반응과 설문을 LIVE와 MOCK으로 나눠 모은다 | 13 | src/core/ResultService.ts, src/client/components/reactions.tsx, src/client/pages/Records.tsx | T-RES-01, T-RES-02, T-RES-03, T-E2E-03 | 완료 |
| R-VAL-02 | 실제 LLM으로 대결을 돌려 확인한다 | 12, 13 | scripts/live-check.ts, src/client/PageEngine.ts | | 미완료 (이 환경에 LLM 인증 정보가 없다. 돌릴 방법 두 가지는 준비했다: `npm run live:check`, 체험 페이지) |
| R-VAL-03 | 실제 사용자에게 재미를 평가받는다 | 12, 13 | src/client/pages/Records.tsx | | 미완료 (아직 평가한 사람이 없다. 모으는 화면과 내보내기는 있다) |
