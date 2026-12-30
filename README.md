# PERSONA CLASH

대화로 길들인 내 AI가, 대화하다 생긴 버릇을 물건으로 들고 나와 남의 AI와 겨루는 서비스.

> "네 AI는 평소에 너랑 무슨 대화를 하길래 저런 걸 가지고 싸우냐?"

## 실행

Node.js 22.12 이상이 필요하다.

```bash
npm install
```

```bash
npm run dev
```

브라우저에서 http://localhost:5173 을 연다. 아무 설정이 없으면 **MOCK**으로 뜬다. MOCK은 미리 써 둔 문장을 조립해 화면과 흐름을 보여 줄 뿐, AI가 만든 결과가 아니다.

## 실제 AI로 실행

키는 서버만 읽는다. 브라우저로 나가지 않는다.

**Anthropic (기본)** — 로그인하거나 키를 준다.

```bash
ant auth login   # or set ANTHROPIC_API_KEY, ant CLI: https://platform.claude.com/docs/en/cli-sdks-libraries/cli/quickstart
```

```bash
LLM_PROVIDER=anthropic npm run dev
```

Windows에서는 명령 앞에 붙이는 대신 `LLM_PROVIDER=anthropic`을 `.env`에 적는다.

**OpenAI 호환 서비스, 로컬 모델**

```bash
LLM_BASE_URL=http://localhost:11434/v1 LLM_MODEL=모델이름 npm run dev
```

다른 설정은 [.env.example](.env.example)을 `.env`로 복사해 적는다.

## 검사

타입, 단위·통합 테스트, 요구사항 추적, 빌드를 한꺼번에 본다.

```bash
npm run check
```

실제 Chromium으로 화면을 끝까지 눌러 본다.

```bash
npm run test:e2e
```

실제 LLM으로 훈련부터 심판까지 한 번 돌리고 `reports/`에 보고서를 남긴다. LLM을 36번쯤 부르므로 비용이 든다. MOCK으로는 돌지 않는다.

```bash
LLM_PROVIDER=anthropic npm run live:check
```

## claude.ai 체험 페이지

서버와 키 없이 claude.ai 페이지 안에서 도는 묶음이다. 보는 사람의 Claude 계정으로 AI를 부른다. `dist-artifact/`에 파일 셋이 만들어진다.

```bash
npm run build:artifact
```

## 문서

- [최종 보고서](docs/FINAL_REPORT.md)
- [지시서 원문](docs/MASTER_INSTRUCTIONS.md) · [제품 개요](docs/PRODUCT_BRIEF.md) · [요구사항 추적표](docs/REQUIREMENTS.md)
- [화면 구조](docs/INFORMATION_ARCHITECTURE.md) · [사용자 여정](docs/USER_JOURNEY.md)
- [구조](docs/ARCHITECTURE.md) · [데이터 모델](docs/DATA_MODEL.md)
- [테스트 계획](docs/TEST_PLAN.md) · [구현 계획](docs/IMPLEMENTATION_PLAN.md) · [결정 기록](docs/DECISIONS.md)
