# 제주 플랜B

날씨 때문에 틀어진 제주 여행 일정을 AI가 대신 짜주는 대안 여행지 추천 웹서비스.
제주 콘텐츠 AI 부트캠프 자율주제 프로젝트입니다.

## 진행 상태

| 구분 | 상태 |
| --- | --- |
| 기획서, 설문 분석, 페르소나, 콘셉트, 소개글, 발표 자료 | 완료 (계속 최신화) |
| 웹서비스 첫 버전 (`app/index.html`): 대안 3곳 추천, 장소 80곳 | 완료 |
| **휴대폰 버전 (`app/mobile.html`)**: 출발점 55곳, 대안 109곳, 가까운 순 최대 8곳, 반나절 일정과 지도, 영어, 버스 시간 | 완료 |
| AI 자리 2곳 (추천 이유, 반나절 일정), 시스템 프롬프트, 내 컴퓨터 AI 테스트 | 완료 (공개 웹은 연결 안 함) |
| 실제 Claude API 연결, 중계 서버 배포 (Vercel) | 개발 전 (`server/reason-proxy.mjs`는 예시) |

설문 응답은 AI를 사용한 가상의 응답 50건이며, 실제 응답은 아직 받지 않았습니다.

## 웹에서 보기

GitHub Pages로 공개한 문서입니다.

| 문서 | 주소 |
| --- | --- |
| **서비스 (휴대폰 버전)** | https://baofei4.github.io/jeju-plan-b/app/mobile.html (영어: `?lang=en`) |
| 서비스 (첫 버전) | https://baofei4.github.io/jeju-plan-b/app/ |
| 소개글 | https://baofei4.github.io/jeju-plan-b/소개글.html |
| 랜딩페이지 | https://baofei4.github.io/jeju-plan-b/landing.html |
| AI 연결 구조 | https://baofei4.github.io/jeju-plan-b/AI연결구조.html |
| AI 참고 자료 | https://baofei4.github.io/jeju-plan-b/AI참고자료.html |
| 설문 리포트 | https://baofei4.github.io/jeju-plan-b/report.html |
| 기획서 | https://baofei4.github.io/jeju-plan-b/기획서.html |
| 페르소나 | https://baofei4.github.io/jeju-plan-b/페르소나.html |
| 콘셉트 | https://baofei4.github.io/jeju-plan-b/콘셉트.html |
| 콘셉트 보드 | https://baofei4.github.io/jeju-plan-b/concept.html |
| 발표대본 | https://github.com/Baofei4/jeju-plan-b/blob/main/docs/발표대본_2분20초.md |
| 이용 흐름도 | https://baofei4.github.io/jeju-plan-b/flow.html |
| 화면 목록 | https://baofei4.github.io/jeju-plan-b/화면목록.html |
| **발표자료 (HTML)** | https://baofei4.github.io/jeju-plan-b/발표_2분20초.html |

## 파일

| 파일 | 내용 |
| --- | --- |
| [docs/app/index.html](docs/app/index.html) | 서비스 첫 버전: 원래 장소·날씨·동행을 고르면 대안 3곳 추천 |
| [docs/app/mobile.html](docs/app/mobile.html) | **휴대폰 버전**: 최대 8곳 추천, 반나절 일정과 지도, AI 자리 2곳 |
| [docs/app/places_more.js](docs/app/places_more.js) | 휴대폰 버전 추가 장소: 출발점 35곳, 대안 29곳 (확인 필요) |
| [docs/app/reasons.js](docs/app/reasons.js) | 미리 써 둔 추천 이유 163개 |
| [docs/app/ai.js](docs/app/ai.js), [config.example.js](docs/app/config.example.js) | AI 연결 (화면 쪽)과 설정 견본 (`config.js`는 GitHub에 올리지 않음) |
| [prompts/system-prompt.md](prompts/system-prompt.md) | AI에게 매번 보내는 고정 지시 (추천 이유, 반나절 일정) |
| [server/](server/) | 중계 서버 예시, 내 컴퓨터 AI 테스트 서버 |
| [docs/AI연결구조.md](docs/AI연결구조.md), [docs/AI참고자료.md](docs/AI참고자료.md) | AI 연결 구조 그림과 AI 재료 정리 |
| [docs/app/places.js](docs/app/places.js) | 장소 데이터 (대안 80곳, 원래 일정 20곳) |
| [docs/app/places_en.js](docs/app/places_en.js) | 영어 화면용 장소 이름·소개, 권역·태그 영어 |
| [docs/장소후보.xlsx](docs/장소후보.xlsx) | 장소 데이터 Excel 정리본 (권역별 개수 포함) |
| [docs/기획서.md](docs/기획서.md) | 프로젝트 기획서 (8장 구성, 설문 반영·최신화 표시 포함) |
| [docs/설문지_날씨경험.md](docs/설문지_날씨경험.md) | 날씨 경험 설문지 (8문항) |
| [docs/설문결과.xlsx](docs/설문결과.xlsx) | 설문 응답 데이터 (가상 응답 50건) |
| [docs/report.html](docs/report.html) | 설문 리포트: 문항별 그래프, 유형별 비교, 대표 그룹, 인사이트 |
| [docs/report.docx](docs/report.docx) | 설문 리포트 Word 버전 (그래프 대신 표) |
| [docs/report.xlsx](docs/report.xlsx) | 문항별 집계 Excel (표와 연결된 차트) |
| [docs/flow.html](docs/flow.html) | 이용 흐름도 3가지 상황(윤서진 2개, 외국인 여행자 1개), 헤맬 만한 지점 표시 |
| [docs/화면목록.md](docs/화면목록.md) | 첫 버전 화면 5개: 목적, 꼭 들어갈 요소, 다음 화면 |
| [docs/콘셉트.md](docs/콘셉트.md) | 서비스 콘셉트: 슬로건, 공동 타깃, 말투·화면 느낌, 첫 버전 범위 |
| [docs/concept.html](docs/concept.html) | 콘셉트 보드: 색 4개, 버튼·카드 예시, 안내 문구 예시를 한 화면에 |
| [docs/페르소나.md](docs/페르소나.md) | 대표 그룹 4개 기준 페르소나 4명 |
| [docs/발표_2분20초.html](docs/발표_2분20초.html) | 2분 20초 발표 슬라이드 (10장, ← → 키로 넘기기, 음성·자막과 함께 재생) |
| [docs/발표대본_2분20초.md](docs/발표대본_2분20초.md) | 2분 20초 발표 대본 (10장) |
| [docs/소개글.md](docs/소개글.md) | 서비스 소개글 |
| 제주 플랜B 발표자료.pptx | 발표자료 (6장) |
| [test-data/](test-data/) | 집계 연습용 가상 샘플 (문서에 인용하지 않음) |

`docs/` 안의 `.html` 파일은 같은 이름의 `.md`를 웹에서 보기 좋게 만든 것입니다.

## 온라인 원본

- 기획서 문서: https://claude.ai/artifact/T5ZEzZyAU5pwYjko2KmCCa
- 발표자료: https://claude.ai/artifact/WXfDerfe83cDrRrYMxgcko
