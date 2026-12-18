// 제주 플랜B AI 연결 설정 — 견본 파일 (GitHub에 올라가는 쪽)
//
// 쓰는 법
//   1. 이 파일을 같은 폴더에 config.js 라는 이름으로 복사합니다.
//   2. config.js 에서 값을 바꿉니다. config.js 는 .gitignore 에 있어 GitHub에 올라가지 않습니다.
//   config.js 가 없으면(GitHub Pages가 그렇습니다) ai.js 의 기본값, 곧 '연결 안 함'으로 동작합니다.
//
// 지금 상태: 연결 안 함 (enabled: false)
//   결과 카드의 💬 추천 이유는 미리 써 둔 문장(reasons.js)을, 그것도 없으면 장소 소개(places.js)를 보여 줍니다.
//
// 연결하는 방법 (docs/AI연결구조.md 7장)
//   - 실제 연결: 중계 서버(server/reason-proxy.mjs 예시)를 배포하고, API 키는 그 서버의 환경 변수에만 넣습니다.
//   - 내 컴퓨터 테스트: server/local-test 의 테스트 서버 주소를 endpoint 에 넣습니다.
//
// 주의: 이 파일과 config.js 는 브라우저가 그대로 읽는 파일입니다. API 키를 절대 넣지 마세요.

window.PLANB_AI_CONFIG = {
  enabled: false,               // true: AI 연결, false: 연결 안 함 (기본 문장만)
  endpoint: "",                 // 중계 서버 주소. 예: "https://<내 프로젝트>.vercel.app/api/reason"
                                // 내 컴퓨터 테스트: "http://127.0.0.1:8768/api/reason"
  timeoutMs: 8000,              // 이 시간(밀리초) 안에 답이 없으면 기본 문장을 그대로 둡니다
                                // 내 컴퓨터 테스트(하위 에이전트가 답함)는 120000 정도로 넉넉히

  // AI가 맡을 자리 (켜면 AI 답을, 끄거나 실패하면 기본 화면을 보여 줌)
  features: {
    reasons: true,               // 결과 카드의 💬 추천 이유
    plan: true,                  // 반나절 일정 화면 (순서·머무는 시간·설명)
    chat: true                   // 결과·일정 화면의 💬 대화창 (끄면 규칙으로 간단히 답함)
  },

  // 중계 서버에 함께 보내는 값. 서버가 허용 목록 안에서만 받아들입니다.
  model: "claude-opus-5-5",     // 기본 모델
  effort: "low",                // 짧은 문장 몇 개라 low (low | medium | high)
  maxTokens: 16000,             // 답 길이 상한 (생각하는 데 쓰는 토큰 포함)

  promptFile: "prompts/system-prompt.md",  // 고정 지시(시스템 프롬프트) 파일. 중계 서버가 읽습니다
  promptVersion: "2026-12-18.6",           // 시스템 프롬프트를 고치면 이 값도 바꿔 주세요

  debug: false                  // true면 브라우저 콘솔에 요청·답·대신 보여 준 이유를 남깁니다
};
