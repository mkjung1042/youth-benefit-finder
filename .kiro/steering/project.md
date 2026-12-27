# 혜택zip (청년혜택 찾기, 포트폴리오 버전)

## 목적
20~30대가 한 문장 또는 조건 5개(나이·지역·연소득·취업 상태·주거 형태)를 입력하면
받을 수 있는 청년 정책과 그 이유를 보여준다.

## 원칙
- 대상 판단은 브라우저의 규칙 기반 매칭으로 한다 (AI에 맡기지 않는다)
- AI는 문장 이해(parse), 해당 이유 설명(explain), 정책 질문 답변(ask)만 맡는다
- AI가 실패하거나 꺼져 있어도 모든 기능은 규칙 기반으로 동작해야 한다
- API 키는 서버 환경변수(GEMINI_API_KEY)에만 둔다. 브라우저 코드에 키를 넣지 않는다

## 구조
- public/ : 화면 (index.html, css/style.css, js/app.js, data/*.json)
- api/ai.js : Vercel 서버 함수, lib/ai-core.js 를 호출
- lib/ai-core.js : 입력 검사, 호출 제한, Gemini 호출, 대체 처리
- server.js : 로컬 개발 서버 (정적 파일 + /api/ai)
- test/ : node --test 로 실행하는 서버 로직 테스트

## 데이터 형식 (public/data/policies.json, 배열)
{ "id": "p1", "name": "", "minAge": 19, "maxAge": 34, "regions": ["전국"], "maxIncome": null,
  "employment": ["재직","구직","학생"], "housing": ["월세"], "benefit": "",
  "deadline": "2026-12-31 또는 상시 등 글자", "url": "", "detail": "", "reason": "" }
- regions에 "전국"이 있으면 모든 지역 해당, maxIncome 단위는 만원, null이면 소득 조건 없음

## API: /api/ai
- GET  → { "ai": true|false }  (키 존재 여부만, 키 자체는 절대 내보내지 않음)
- POST { "mode": "parse", "text": "" } → { "user": {age, region, income, employment, housing} | null }
- POST { "mode": "explain", "user": {...}, "policyIds": ["p1"] } → { "results": [{ "id", "reason" }] }
- POST { "mode": "ask", "user": {...}, "policyId": "p1", "question": "" } → { "answer": "" | null }
- 정책 내용은 서버가 policies.json 에서 id로 찾는다. 브라우저가 보낸 정책 내용은 쓰지 않는다
- AI 실패 시 200 + 빈 결과(null, []). 잘못된 입력은 400, 과도한 호출은 429

## 규칙
- 외부 라이브러리 없이 작성, Node.js 18 이상
- 한국어 UI, 모바일 우선
