# 매칭 정확도 결과 v2 (같은 40쌍을 지금 규칙으로 다시 판단)

사람 판단은 v1과 같고, 프로그램 판단만 지금 규칙으로 다시 했어요 (정책 원본 2026-12-27, 다시 판단한 날 2026-12-27). 판단 보류(모름) 5쌍은 계산에서 뺐어요.

| 항목 | v1 | v2 |
|---|---|---|
| 정확도 (프로그램과 사람 판단이 같음) | 29 / 35 (82.9%) | 35 / 35 (100.0%) |
| 잘못 보여 준 수 (프로그램 맞음 → 사람 안 맞음) | 6 / 15 (40.0%) | 0 / 9 (0.0%) |
| 놓친 수 (프로그램 안 맞음 → 사람 맞음) | 0 / 20 (0.0%) | 0 / 26 (0.0%) |
| 판단 보류 | 5 | 5 |

> 표본은 맞음·안 맞음을 20쌍씩 같은 수로 뽑았어요. 그래서 정확도는 전체 매칭 결과의 비율이 아니라, 두 판단 각각이 얼마나 믿을 만한지를 보는 숫자예요.

## 프로그램 판단이 바뀐 쌍 (8)

| 번호 | 인물 | 정책 이름 | v1 판단 | 프로그램이 든 이유 | 메모 |
|---|---|---|---|---|---|
| 2 | 민지 | [고시원 등 거주청년 이주비용 패키지 지원](https://www.youthcenter.go.kr/youthPolicy/ythPlcyTotalSearch/ythPlcyDetail/20260922005400113539) | 맞음 | '고시원·쪽방 등 주거취약 청년'에 해당하면 받을 수 있어요 | 대상이 쪽방·고시원 거주 주거취약계층(설명 문장에만 있음) (판단: 정명근, Claude 초안 검토) |
| 3 | 민지 | [충청북도 취업박람회](https://www.youthcenter.go.kr/youthPolicy/ythPlcyTotalSearch/ythPlcyDetail/20260929005400213671) | 맞음 | 다른 지역 정책이에요 | 박람회는 누구나 참가 가능하나 충북 지역 행사. 앱의 이름→지역 보정이 '충청북도'를 못 읽음 (판단: 정명근, Claude 초안 검토) |
| 5 | 준호 | [고립·은둔 청년 대상 선제적 sns 상담 실시](https://www.youthcenter.go.kr/youthPolicy/ythPlcyTotalSearch/ythPlcyDetail/20260930005400113725) | 맞음 | '고립·은둔 청년'에 해당하면 받을 수 있어요 | 대상이 고립·은둔 청년(설명 문장에만 있음) (판단: 정명근, Claude 초안 검토) |
| 6 | 준호 | [공공임대 대기자통합시스템 구축](https://www.youthcenter.go.kr/youthPolicy/ythPlcyTotalSearch/ythPlcyDetail/20260921005400113465) | 맞음 | 개인이 신청하는 혜택이 아니라 숨김 | 신청하는 혜택이 아니라 시스템 구축 사업 (판단: 정명근, Claude 초안 검토) |
| 7 | 준호 | [주거안정월세대출](https://www.youthcenter.go.kr/youthPolicy/ythPlcyTotalSearch/ythPlcyDetail/20240109005400100003) | 맞음 | 월세 거주 청년 대상이에요 | 월세 계약이 있어야 하는데 부모님 집 거주. 이름의 '월세' 조건을 놓침 (판단: 정명근, Claude 초안 검토) |
| 11 | 서연 | [청년 생애 첫 국민연금 보험료 지원](https://www.youthcenter.go.kr/youthPolicy/ythPlcyTotalSearch/ythPlcyDetail/20260930005400113735) | 맞음 | 2009년생 이후 출생자 대상이에요 | 참여 제한: 2009년생 이후부터 지원. 22세라 해당 없음 (판단: 정명근, Claude 초안 검토) |
| 14 | 태현 | [청년기업 융자지원사업](https://www.youthcenter.go.kr/youthPolicy/ythPlcyTotalSearch/ythPlcyDetail/20260330005400212318) | 맞음 | 다른 지역 정책이에요 | 원문은 '의성군에 거주 중인 청년기업'인데 지역 코드가 전국으로 들어감 (판단: 정명근, Claude 초안 검토) |
| 19 | 도윤 | [클린사업장 조성지원 사업](https://www.youthcenter.go.kr/youthPolicy/ythPlcyTotalSearch/ythPlcyDetail/20260928005400113609) | 맞음 | 개인이 신청하는 혜택이 아니라 숨김 | 사업장(회사)이 신청하는 지원, 개인 대상 아님 (판단: 정명근, Claude 초안 검토) |

## 아직 잘못 보여 주는 정책 (0)

없음

## 놓친 정책 (0)

없음

## 판단 보류 (5)

| 번호 | 인물 | 정책 이름 | v1 판단 | 프로그램이 든 이유 | 메모 |
|---|---|---|---|---|---|
| 3 | 민지 | [충청북도 취업박람회](https://www.youthcenter.go.kr/youthPolicy/ythPlcyTotalSearch/ythPlcyDetail/20260929005400213671) | 맞음 | 다른 지역 정책이에요 | 박람회는 누구나 참가 가능하나 충북 지역 행사. 앱의 이름→지역 보정이 '충청북도'를 못 읽음 (판단: 정명근, Claude 초안 검토) |
| 6 | 준호 | [공공임대 대기자통합시스템 구축](https://www.youthcenter.go.kr/youthPolicy/ythPlcyTotalSearch/ythPlcyDetail/20260921005400113465) | 맞음 | 개인이 신청하는 혜택이 아니라 숨김 | 신청하는 혜택이 아니라 시스템 구축 사업 (판단: 정명근, Claude 초안 검토) |
| 8 | 준호 | [문화예술 연수단원 지원사업](https://www.youthcenter.go.kr/youthPolicy/ythPlcyTotalSearch/ythPlcyDetail/20260928005400113612) | 맞음 | 만 20~34세 대상 / 대학 졸업자 대상 | 문화예술 전공 졸업자 조건, 전공은 입력에 없음 (판단: 정명근, Claude 초안 검토) |
| 9 | 서연 | [청년 특례 채무조정](https://www.youthcenter.go.kr/youthPolicy/ythPlcyTotalSearch/ythPlcyDetail/20260923005400113567) | 맞음 | 만 19~34세 대상 / 미취업 청년 대상 / 소득 기준은 공고에서 확인 필요 | 연체 채무가 있어야 함, 입력에 없음 (판단: 정명근, Claude 초안 검토) |
| 16 | 태현 | [청년층 정책모기지 지원](https://www.youthcenter.go.kr/youthPolicy/ythPlcyTotalSearch/ythPlcyDetail/20260923005400113575) | 맞음 | 만 19세 이상 대상 / 연소득 7,000만 원 이하 대상 | 부부 합산이면 8,000만 원으로 7,000만 원 초과. 혼인 여부가 입력에 없음 (판단: 정명근, Claude 초안 검토) |
