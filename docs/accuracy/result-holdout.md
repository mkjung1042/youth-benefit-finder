# 매칭 정확도 결과 (holdout.csv)

표본 20쌍(프로그램 판단 맞음 20 · 안 맞음 0)을 사람이 원문 자격과 비교해 판단했어요.
판단 보류(모름) 5쌍은 계산에서 뺐어요.

| 항목 | 값 |
|---|---|
| 정확도 (프로그램과 사람 판단이 같음) | 7 / 15 (46.7%) |
| 잘못 보여 준 수 (프로그램 맞음 → 사람 안 맞음) | 8 / 15 (53.3%) |
| 놓친 수 (프로그램 안 맞음 → 사람 맞음) | 0 / 0 (-) |
| 판단 보류 | 5 |

> 표본은 프로그램 판단이 '맞음'인 쌍만 뽑았어요 (20쌍). 정확도는 '보여 준 정책 중 진짜 해당하는 비율'이에요.

## 잘못 보여 준 정책 (8)

| 번호 | 인물 | 정책 이름 | 프로그램이 든 이유 | 메모 |
|---|---|---|---|---|
| 1 | 민지 | [2026 취업날개 서비스 지원](https://www.youthcenter.go.kr/youthPolicy/ythPlcyTotalSearch/ythPlcyDetail/20261018005400213993) | 만 18~39세 대상 / 서울 거주 청년 대상 | '미취업 청년이 신청'. 재직자라 해당 없음(대상이 문장에만 있음) (판단: 정명근, Claude 초안 검토) |
| 5 | 준호 | [금연대학교 운영](https://www.youthcenter.go.kr/youthPolicy/ythPlcyTotalSearch/ythPlcyDetail/20261025005400214395) | 제한 조건 없음 | 전남 3개 대학 재학생 대상(문장에만 있음) (판단: 정명근, Claude 초안 검토) |
| 10 | 서연 | [심리상담 바우처 사업(구 전국민 마음투자 지원사업)](https://www.youthcenter.go.kr/youthPolicy/ythPlcyTotalSearch/ythPlcyDetail/20260107005400212076) | 제한 조건 없음 | 정신건강 위험군 대상, 의뢰서 필요(문장에만 있음) (판단: 정명근, Claude 초안 검토) |
| 11 | 서연 | [청년미래플러스](https://www.youthcenter.go.kr/youthPolicy/ythPlcyTotalSearch/ythPlcyDetail/20260718005400113261) | 만 15~34세 대상 | 참여 제한: 재학생 참여 제한. 재학생이라 해당 없음 (판단: 정명근, Claude 초안 검토) |
| 13 | 태현 | [유연근무 확대 등 일가정 양립 기업 환경 조성](https://www.youthcenter.go.kr/youthPolicy/ythPlcyTotalSearch/ythPlcyDetail/20261010005400113932) | 제한 조건 없음 | 사업주가 신청하는 지원 (판단: 정명근, Claude 초안 검토) |
| 14 | 태현 | [도시재생 전문인력 양성](https://www.youthcenter.go.kr/youthPolicy/ythPlcyTotalSearch/ythPlcyDetail/20260923005400113559) | 대학 졸업자 대상 | 6개 대학 대학원생(석박사) 대상 (판단: 정명근, Claude 초안 검토) |
| 16 | 태현 | [이공분야 대학중점연구소 지원사업(에너지)](https://www.youthcenter.go.kr/youthPolicy/ythPlcyTotalSearch/ythPlcyDetail/20261020005400214106) | 대학 졸업자 대상 | 대학 연구소에 주는 지원 (판단: 정명근, Claude 초안 검토) |
| 19 | 도윤 | [청년 자살시도자 치료비 지원](https://www.youthcenter.go.kr/youthPolicy/ythPlcyTotalSearch/ythPlcyDetail/20261025005400214392) | 만 15~34세 대상 | 응급실에 내원한 자살시도자 대상(문장에만 있음) (판단: 정명근, Claude 초안 검토) |

## 놓친 정책 (0)

없음

## 판단 보류 (5)

| 번호 | 인물 | 정책 이름 | 프로그램이 든 이유 | 메모 |
|---|---|---|---|---|
| 3 | 민지 | [대학일자리플러스센터 지원 사업](https://www.youthcenter.go.kr/youthPolicy/ythPlcyTotalSearch/ythPlcyDetail/20260907005400213379) | 만 15~34세 대상 | 대학 센터 운영비 지원 사업, 신청처가 경기도 대학뿐 (판단: 정명근, Claude 초안 검토) |
| 4 | 민지 | [미디어 청년창업 지원](https://www.youthcenter.go.kr/youthPolicy/ythPlcyTotalSearch/ythPlcyDetail/20261006005400113907) | 제한 조건 없음 | 대상이 1인 크리에이터·미디어 스타트업 (판단: 정명근, Claude 초안 검토) |
| 12 | 서연 | [소프트웨어 중심대학 지원사업](https://www.youthcenter.go.kr/youthPolicy/ythPlcyTotalSearch/ythPlcyDetail/20261004005400113866) | 대학생 대상 | 해당 대학 학생 대상, '도내'가 어디인지 불분명 (판단: 정명근, Claude 초안 검토) |
| 15 | 태현 | [청년 지역정착 활성화 사업](https://www.youthcenter.go.kr/youthPolicy/ythPlcyTotalSearch/ythPlcyDetail/20260330005400212319) | 만 19~45세 대상 | 의성군 기관 사업인데 원문에 거주 조건 문장이 없음 (판단: 정명근, Claude 초안 검토) |
| 20 | 도윤 | [대학가, 원룸촌 등 부동산 허위매물 등 수시모니터링](https://www.youthcenter.go.kr/youthPolicy/ythPlcyTotalSearch/ythPlcyDetail/20260922005400113528) | 제한 조건 없음 | 신청하는 혜택이 아니라 행정 단속 사업 (판단: 정명근, Claude 초안 검토) |
