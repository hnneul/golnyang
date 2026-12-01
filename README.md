# golnyang

> 인공지능 프로그래밍 기말 대체 과제

제주 아라동의 **시간대별 카드 소비 데이터**를 분석해 <!-- TODO: 누구에게 무엇을 추천하는지 한 줄 (예: 지금 시간대에 붐비는/한산한 음식점 업종) --> 을 추천하는 서비스.

## 왜 만드나
<!-- TODO: 해결하려는 문제, 주 사용자 -->

## 데이터
| 데이터 | 출처 | 쓰는 곳 |
|---|---|---|
| 시간대별 카드 소비 패턴 (2023-01 ~ 2026-10) | 제주관광빅데이터플랫폼 | `data/ara_card.csv` (아라동만 추출) |
| 읍면동 내국인 유동인구 | 제주데이터허브 API | `data/check_footfall.py` (최신 자료 확인용) |

`ara_card.csv` 컬럼: 기준연월, 관광객구분(도민/관광객), 업종명, 시간대(00~23), 카드 매출액(원), 이용건수

## 실행
```bash
# 1) 원본 CSV(77MB, 저장소 미포함)에서 아라동만 뽑기
python data/make_ara_csv.py "<원본 CSV 경로>"

# 2) 유동인구 API 확인
python data/check_footfall.py
```

키 설정 (`.env`는 저장소에 올리지 않음):
```bash
cp .env.example .env   # 그다음 .env에 ANTHROPIC_API_KEY, JEJU_HUB_KEY 값 채우기
```

## 팀
- [@hnneul](https://github.com/hnneul)
- [@gPflsdla](https://github.com/gPflsdla)
