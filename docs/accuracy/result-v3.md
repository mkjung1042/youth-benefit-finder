# 매칭 정확도 결과 v3 (3단계: 맞음 / 확인 필요 / 안 맞음)

사람 판단은 그대로이고, 프로그램 판단만 3단계 규칙으로 다시 했어요 (정책 원본 2026-12-27, 다시 판단한 날 2026-12-27).
'맞음'의 정확도는 '맞음'으로 보여 준 정책 중 사람도 맞음이라고 한 비율이에요. 사람이 '모름'이라고 한 쌍은 정확도 계산에서 뺐어요.
'확인 필요'는 숨긴 게 아니라 '확인이 필요한 혜택' 상자에 따로 보여 주는 것이라 놓친 수에 넣지 않고, 몇 쌍이 갔는지만 셌어요.

| 항목 | sample.csv 표본 만들 때 | holdout.csv 표본 만들 때 | sample.csv 3단계 | holdout.csv 3단계 |
|---|---|---|---|---|
| 쌍 수 (사람 판단 모름) | 40 (5) | 20 (5) | 40 (5) | 20 (5) |
| '맞음'의 정확도 (보여 준 것 중 진짜 해당) | 9 / 15 (60.0%) | 7 / 15 (46.7%) | 7 / 7 (100.0%) | 7 / 7 (100.0%) |
| 진짜 해당인데 '안 맞음'으로 숨긴 수 | 0 | 0 | 0 | 0 |
| '확인 필요'로 간 수 | - | - | 4 (사람: 맞음 2 · 안 맞음 0 · 모름 2) | 5 (사람: 맞음 0 · 안 맞음 4 · 모름 1) |

> 'sample.csv 표본 만들 때'는 1차 측정(result-v1.md)의 프로그램 판단, 'holdout.csv 표본 만들 때'는 검증 표본 측정(result-holdout.md)의 판단이에요. sample.csv를 1차 규칙 수정 직후 다시 판단한 숫자는 result-v2.md에 있어요.
> 3단계 규칙은 두 표본을 보고 만들었어요. 그래서 여기 숫자는 '이 표본에서는 이렇게 됐다'는 뜻이고, 새 표본에서 같은 숫자가 나온다는 보장은 아니에요.

## sample.csv

| 번호 | 인물 | 정책 이름 | 사람 판단 | 전 | 3단계 | 프로그램이 든 이유 |
|---|---|---|---|---|---|---|
| 1 | 민지 | [온국민평생배움터 운영](https://www.youthcenter.go.kr/youthPolicy/ythPlcyTotalSearch/ythPlcyDetail/20260310005400112106) | 맞음 | 맞음 | 맞음 | 제한 조건 없음 |
| 2 | 민지 | [고시원 등 거주청년 이주비용 패키지 지원](https://www.youthcenter.go.kr/youthPolicy/ythPlcyTotalSearch/ythPlcyDetail/20260922005400113539) | 안 맞음 | 맞음 | **안 맞음** | '고시원·쪽방 등 주거취약 청년'에 해당하면 받을 수 있어요 |
| 3 | 민지 | [충청북도 취업박람회](https://www.youthcenter.go.kr/youthPolicy/ythPlcyTotalSearch/ythPlcyDetail/20260929005400213671) | 모름 | 맞음 | **안 맞음** | 다른 지역 정책이에요 |
| 4 | 민지 | [2026 전월세 안심계약 도움서비스 운영](https://www.youthcenter.go.kr/youthPolicy/ythPlcyTotalSearch/ythPlcyDetail/20261021005400214222) | 맞음 | 맞음 | **확인 필요** | 대상: 찾기가 어려운 1인가구 — 해당하면 신청할 수 있어요 |
| 5 | 준호 | [고립·은둔 청년 대상 선제적 sns 상담 실시](https://www.youthcenter.go.kr/youthPolicy/ythPlcyTotalSearch/ythPlcyDetail/20260930005400113725) | 안 맞음 | 맞음 | **안 맞음** | '고립·은둔 청년'에 해당하면 받을 수 있어요 |
| 6 | 준호 | [공공임대 대기자통합시스템 구축](https://www.youthcenter.go.kr/youthPolicy/ythPlcyTotalSearch/ythPlcyDetail/20260921005400113465) | 모름 | 맞음 | **안 맞음** | 개인이 신청하는 혜택이 아니라 숨김 |
| 7 | 준호 | [주거안정월세대출](https://www.youthcenter.go.kr/youthPolicy/ythPlcyTotalSearch/ythPlcyDetail/20240109005400100003) | 안 맞음 | 맞음 | **안 맞음** | 월세 거주 청년 대상이에요 |
| 8 | 준호 | [문화예술 연수단원 지원사업](https://www.youthcenter.go.kr/youthPolicy/ythPlcyTotalSearch/ythPlcyDetail/20260928005400113612) | 모름 | 맞음 | **확인 필요** | 대상: 문화예술관련 전공 청년 — 해당하면 신청할 수 있어요 |
| 9 | 서연 | [청년 특례 채무조정](https://www.youthcenter.go.kr/youthPolicy/ythPlcyTotalSearch/ythPlcyDetail/20260923005400113567) | 모름 | 맞음 | **확인 필요** | 대상: 채무상환에 어려움을 겪는 만 34세 이하 청년 중 각 채무조정 제도의 지원요건을 충족하는 자 (사전채무조정 청년특례) — 해당하면 신청할 수 있어요 |
| 10 | 서연 | [청년 자금지원을 위한 햇살론유스 운영](https://www.youthcenter.go.kr/youthPolicy/ythPlcyTotalSearch/ythPlcyDetail/20260724005400113307) | 맞음 | 맞음 | 맞음 | 만 19~34세 대상 / 연소득 3,500만 원 이하 대상 |
| 11 | 서연 | [청년 생애 첫 국민연금 보험료 지원](https://www.youthcenter.go.kr/youthPolicy/ythPlcyTotalSearch/ythPlcyDetail/20260930005400113735) | 안 맞음 | 맞음 | **안 맞음** | 2009년생 이후 출생자 대상이에요 |
| 12 | 서연 | [2026 전월세 안심계약 도움서비스 운영](https://www.youthcenter.go.kr/youthPolicy/ythPlcyTotalSearch/ythPlcyDetail/20261021005400214222) | 맞음 | 맞음 | **확인 필요** | 대상: 찾기가 어려운 1인가구 — 해당하면 신청할 수 있어요 |
| 13 | 태현 | [모두의 AI 경진대회](https://www.youthcenter.go.kr/youthPolicy/ythPlcyTotalSearch/ythPlcyDetail/20260930005400113707) | 맞음 | 맞음 | 맞음 | 제한 조건 없음 |
| 14 | 태현 | [청년기업 융자지원사업](https://www.youthcenter.go.kr/youthPolicy/ythPlcyTotalSearch/ythPlcyDetail/20260330005400212318) | 안 맞음 | 맞음 | **안 맞음** | 다른 지역 정책이에요 |
| 15 | 태현 | [중남미 지역기구 인턴 파견](https://www.youthcenter.go.kr/youthPolicy/ythPlcyTotalSearch/ythPlcyDetail/20260310005400112102) | 맞음 | 맞음 | 맞음 | 만 18세 이상 대상 / 대학 졸업자 대상 |
| 16 | 태현 | [청년층 정책모기지 지원](https://www.youthcenter.go.kr/youthPolicy/ythPlcyTotalSearch/ythPlcyDetail/20260923005400113575) | 모름 | 맞음 | 맞음 | 만 19세 이상 대상 / 연소득 7,000만 원 이하 대상 |
| 17 | 도윤 | [청년 자금지원을 위한 햇살론유스 운영](https://www.youthcenter.go.kr/youthPolicy/ythPlcyTotalSearch/ythPlcyDetail/20260724005400113307) | 맞음 | 맞음 | 맞음 | 만 19~34세 대상 / 연소득 3,500만 원 이하 대상 |
| 18 | 도윤 | [청년 모두를 위한 재무상담 운영](https://www.youthcenter.go.kr/youthPolicy/ythPlcyTotalSearch/ythPlcyDetail/20260918005400113454) | 맞음 | 맞음 | 맞음 | 만 19~34세 대상 |
| 19 | 도윤 | [클린사업장 조성지원 사업](https://www.youthcenter.go.kr/youthPolicy/ythPlcyTotalSearch/ythPlcyDetail/20260928005400113609) | 안 맞음 | 맞음 | **안 맞음** | 개인이 신청하는 혜택이 아니라 숨김 |
| 20 | 도윤 | [청년주택드림청약통장](https://www.youthcenter.go.kr/youthPolicy/ythPlcyTotalSearch/ythPlcyDetail/20260616005400113238) | 맞음 | 맞음 | 맞음 | 만 19~34세 대상 / 연소득 5,000만 원 이하 대상 / 무주택 청년 대상 |
| 21 | 민지 | [고졸자 후속관리 지원모델 개발 사업](https://www.youthcenter.go.kr/youthPolicy/ythPlcyTotalSearch/ythPlcyDetail/20260923005400113574) | 안 맞음 | 안 맞음 | 안 맞음 | 미취업 청년 대상이에요 / 고졸자 대상이에요 |
| 22 | 민지 | [6070청춘공작소](https://www.youthcenter.go.kr/youthPolicy/ythPlcyTotalSearch/ythPlcyDetail/20261020005400214144) | 안 맞음 | 안 맞음 | 안 맞음 | 다른 지역 정책이에요 |
| 23 | 민지 | [자립준비청년 자립지원정착금 지원](https://www.youthcenter.go.kr/youthPolicy/ythPlcyTotalSearch/ythPlcyDetail/20261024005400214371) | 안 맞음 | 안 맞음 | 안 맞음 | 만 24세까지예요 / 다른 지역 정책이에요 / '자립준비청년'에 해당하면 받을 수 있어요 |
| 24 | 민지 | [서구 청년 천원 복비(부동산 중개보수) 지원사업](https://www.youthcenter.go.kr/youthPolicy/ythPlcyTotalSearch/ythPlcyDetail/20260806005400213321) | 안 맞음 | 안 맞음 | 안 맞음 | 다른 지역 정책이에요 |
| 25 | 준호 | [과학기술정책 전문인력 육성사업](https://www.youthcenter.go.kr/youthPolicy/ythPlcyTotalSearch/ythPlcyDetail/20261223005400214912) | 안 맞음 | 안 맞음 | 안 맞음 | 다른 지역 정책이에요 |
| 26 | 준호 | [서산시 일자리종합센터 취업지원 프로그램 운영](https://www.youthcenter.go.kr/youthPolicy/ythPlcyTotalSearch/ythPlcyDetail/20260504005400213058) | 안 맞음 | 안 맞음 | 안 맞음 | 다른 지역 정책이에요 |
| 27 | 준호 | [청년한부모 자녀양육비 지원](https://www.youthcenter.go.kr/youthPolicy/ythPlcyTotalSearch/ythPlcyDetail/20261020005400214094) | 안 맞음 | 안 맞음 | 안 맞음 | 만 35세부터예요. 11년 뒤에 해당돼요 / 다른 지역 정책이에요 / 가구 소득이 중위소득 65%(4인 가구 월 422만 원)보다 월 120만 원 많아요 / '한부모가정'에 해당하면 받을 수 있어요 / '자녀가 있거나 임신 중인 청년'에 해당하면 받을 수 있어요 |
| 28 | 준호 | [장기간부 도약적금](https://www.youthcenter.go.kr/youthPolicy/ythPlcyTotalSearch/ythPlcyDetail/20260918005400113441) | 안 맞음 | 안 맞음 | 안 맞음 | '군 복무 중인 청년'에 해당하면 받을 수 있어요 |
| 29 | 서연 | [건강증진대학만들기](https://www.youthcenter.go.kr/youthPolicy/ythPlcyTotalSearch/ythPlcyDetail/20261030005400214590) | 안 맞음 | 안 맞음 | 안 맞음 | 다른 지역 정책이에요 |
| 30 | 서연 | [청년농업인 영농정착지원](https://www.youthcenter.go.kr/youthPolicy/ythPlcyTotalSearch/ythPlcyDetail/20260506005400213147) | 안 맞음 | 안 맞음 | 안 맞음 | 다른 지역 정책이에요 / 영농 종사자 대상이에요 / '농업인'에 해당하면 받을 수 있어요 / '농어업 종사·준비 청년'에 해당하면 받을 수 있어요 |
| 31 | 서연 | [대구 청년 재무 클리닉 운영](https://www.youthcenter.go.kr/youthPolicy/ythPlcyTotalSearch/ythPlcyDetail/20261105005400214732) | 안 맞음 | 안 맞음 | 안 맞음 | 다른 지역 정책이에요 |
| 32 | 서연 | [기존주택 매입 청년 임대사업](https://www.youthcenter.go.kr/youthPolicy/ythPlcyTotalSearch/ythPlcyDetail/20260406005400212510) | 안 맞음 | 안 맞음 | 안 맞음 | 만 34세부터예요. 12년 뒤에 해당돼요 / 다른 지역 정책이에요 / 전세 거주 청년 대상이에요 |
| 33 | 태현 | [출산장려금 지원](https://www.youthcenter.go.kr/youthPolicy/ythPlcyTotalSearch/ythPlcyDetail/20260330005400212327) | 안 맞음 | 안 맞음 | 안 맞음 | 다른 지역 정책이에요 / '자녀가 있거나 임신 중인 청년'에 해당하면 받을 수 있어요 |
| 34 | 태현 | [2026 창업컨설팅](https://www.youthcenter.go.kr/youthPolicy/ythPlcyTotalSearch/ythPlcyDetail/20260408005400212630) | 안 맞음 | 안 맞음 | 안 맞음 | 다른 지역 정책이에요 |
| 35 | 태현 | [매곡산업단지 복합개발사업](https://www.youthcenter.go.kr/youthPolicy/ythPlcyTotalSearch/ythPlcyDetail/20260407005400212551) | 안 맞음 | 안 맞음 | 안 맞음 | 다른 지역 정책이에요 |
| 36 | 태현 | [경기청년 기회사다리금융](https://www.youthcenter.go.kr/youthPolicy/ythPlcyTotalSearch/ythPlcyDetail/20250407005400210696) | 안 맞음 | 안 맞음 | 안 맞음 | 다른 지역 정책이에요 |
| 37 | 도윤 | [청년 마음건강센터 운영](https://www.youthcenter.go.kr/youthPolicy/ythPlcyTotalSearch/ythPlcyDetail/20261025005400214391) | 안 맞음 | 안 맞음 | 안 맞음 | 다른 지역 정책이에요 |
| 38 | 도윤 | [정신건강 심리상담 바우처 사업](https://www.youthcenter.go.kr/youthPolicy/ythPlcyTotalSearch/ythPlcyDetail/20260504005400113116) | 안 맞음 | 안 맞음 | 안 맞음 | 다른 지역 정책이에요 |
| 39 | 도윤 | [청년희망주택 임대료 지원](https://www.youthcenter.go.kr/youthPolicy/ythPlcyTotalSearch/ythPlcyDetail/20261104005400214717) | 안 맞음 | 안 맞음 | 안 맞음 | 다른 지역 정책이에요 |
| 40 | 도윤 | [청년 창업지원자금 융자지원](https://www.youthcenter.go.kr/youthPolicy/ythPlcyTotalSearch/ythPlcyDetail/20260929005400213682) | 안 맞음 | 안 맞음 | 안 맞음 | 다른 지역 정책이에요 / (예비)창업자 대상이에요 |

## holdout.csv

| 번호 | 인물 | 정책 이름 | 사람 판단 | 전 | 3단계 | 프로그램이 든 이유 |
|---|---|---|---|---|---|---|
| 1 | 민지 | [2026 취업날개 서비스 지원](https://www.youthcenter.go.kr/youthPolicy/ythPlcyTotalSearch/ythPlcyDetail/20261018005400213993) | 안 맞음 | 맞음 | **확인 필요** | 대상: 미취업 청년 — 해당하면 신청할 수 있어요 |
| 2 | 민지 | [찾아가는 청년주거 상담소](https://www.youthcenter.go.kr/youthPolicy/ythPlcyTotalSearch/ythPlcyDetail/20260921005400113469) | 맞음 | 맞음 | 맞음 | 만 19~34세 대상 |
| 3 | 민지 | [대학일자리플러스센터 지원 사업](https://www.youthcenter.go.kr/youthPolicy/ythPlcyTotalSearch/ythPlcyDetail/20260907005400213379) | 모름 | 맞음 | **안 맞음** | 개인이 신청하는 혜택이 아니라 숨김 |
| 4 | 민지 | [미디어 청년창업 지원](https://www.youthcenter.go.kr/youthPolicy/ythPlcyTotalSearch/ythPlcyDetail/20261006005400113907) | 모름 | 맞음 | **확인 필요** | 대상: 입주 청년 크리에이터 — 해당하면 신청할 수 있어요 |
| 5 | 준호 | [금연대학교 운영](https://www.youthcenter.go.kr/youthPolicy/ythPlcyTotalSearch/ythPlcyDetail/20261025005400214395) | 안 맞음 | 맞음 | **확인 필요** | 대상: 3개 대학(청암대, 동신대, 세한대) 문의 3개 대학 재학생 중 금연희망 청년 — 해당하면 신청할 수 있어요 |
| 6 | 준호 | [산업맞춤 단기직무능력인증과정 Match業](https://www.youthcenter.go.kr/youthPolicy/ythPlcyTotalSearch/ythPlcyDetail/20260320005400112238) | 맞음 | 맞음 | 맞음 | 만 19세 이상 대상 |
| 7 | 준호 | [경기 컬처패스](https://www.youthcenter.go.kr/youthPolicy/ythPlcyTotalSearch/ythPlcyDetail/20261031005400214661) | 맞음 | 맞음 | 맞음 | 경기 거주 청년 대상 |
| 8 | 준호 | [청년도약 인재양성 부트캠프](https://www.youthcenter.go.kr/youthPolicy/ythPlcyTotalSearch/ythPlcyDetail/20260714005400113259) | 맞음 | 맞음 | 맞음 | 만 19~34세 대상 / 대학 졸업자 대상 |
| 9 | 서연 | [청년인문교실](https://www.youthcenter.go.kr/youthPolicy/ythPlcyTotalSearch/ythPlcyDetail/20260927005400113592) | 맞음 | 맞음 | 맞음 | 만 19~39세 대상 |
| 10 | 서연 | [심리상담 바우처 사업(구 전국민 마음투자 지원사업)](https://www.youthcenter.go.kr/youthPolicy/ythPlcyTotalSearch/ythPlcyDetail/20260107005400212076) | 안 맞음 | 맞음 | **확인 필요** | 대상: 정서적 어려움이 있는 국민 — 해당하면 신청할 수 있어요 |
| 11 | 서연 | [청년미래플러스](https://www.youthcenter.go.kr/youthPolicy/ythPlcyTotalSearch/ythPlcyDetail/20260718005400113261) | 안 맞음 | 맞음 | **안 맞음** | 재학생은 참여할 수 없어요 |
| 12 | 서연 | [소프트웨어 중심대학 지원사업](https://www.youthcenter.go.kr/youthPolicy/ythPlcyTotalSearch/ythPlcyDetail/20261004005400113866) | 모름 | 맞음 | 맞음 | 대학생 대상 |
| 13 | 태현 | [유연근무 확대 등 일가정 양립 기업 환경 조성](https://www.youthcenter.go.kr/youthPolicy/ythPlcyTotalSearch/ythPlcyDetail/20261010005400113932) | 안 맞음 | 맞음 | **안 맞음** | 개인이 신청하는 혜택이 아니라 숨김 |
| 14 | 태현 | [도시재생 전문인력 양성](https://www.youthcenter.go.kr/youthPolicy/ythPlcyTotalSearch/ythPlcyDetail/20260923005400113559) | 안 맞음 | 맞음 | **안 맞음** | 개인이 신청하는 혜택이 아니라 숨김 |
| 15 | 태현 | [청년 지역정착 활성화 사업](https://www.youthcenter.go.kr/youthPolicy/ythPlcyTotalSearch/ythPlcyDetail/20260330005400212319) | 모름 | 맞음 | 맞음 | 만 19~45세 대상 |
| 16 | 태현 | [이공분야 대학중점연구소 지원사업(에너지)](https://www.youthcenter.go.kr/youthPolicy/ythPlcyTotalSearch/ythPlcyDetail/20261020005400214106) | 안 맞음 | 맞음 | **안 맞음** | 개인이 신청하는 혜택이 아니라 숨김 |
| 17 | 도윤 | [청년전용 보증부 월세대출](https://www.youthcenter.go.kr/youthPolicy/ythPlcyTotalSearch/ythPlcyDetail/20260922005400113545) | 맞음 | 맞음 | 맞음 | 만 19~34세 대상 / 연소득 5,000만 원 이하 대상 / 월세 거주 청년 대상 |
| 18 | 도윤 | [국토공간정보 인력양성](https://www.youthcenter.go.kr/youthPolicy/ythPlcyTotalSearch/ythPlcyDetail/20260922005400113517) | 맞음 | 맞음 | 맞음 | 제한 조건 없음 |
| 19 | 도윤 | [청년 자살시도자 치료비 지원](https://www.youthcenter.go.kr/youthPolicy/ythPlcyTotalSearch/ythPlcyDetail/20261025005400214392) | 안 맞음 | 맞음 | **확인 필요** | 대상: 청년층 자살시도자 — 해당하면 신청할 수 있어요 |
| 20 | 도윤 | [대학가, 원룸촌 등 부동산 허위매물 등 수시모니터링](https://www.youthcenter.go.kr/youthPolicy/ythPlcyTotalSearch/ythPlcyDetail/20260922005400113528) | 모름 | 맞음 | 맞음 | 제한 조건 없음 |
