<div align="center">
  <img src="assets/images/gitchan.png" alt="GitChan" width="128">
  <p>귀여운 Live2D 마스코트와 함께하는 GitHub 알림 데스크톱 앱</p>
  <p>
    <a href="https://gitchan-app.github.io/gitchan/"><img src="https://img.shields.io/badge/Website-gitchan--app.github.io-purple" alt="Website"></a>
    <a href="https://github.com/gitify-app/gitify"><img src="https://img.shields.io/badge/based%20on-Gitify-blue" alt="Based on Gitify"></a>
    <img src="https://img.shields.io/github/v/release/gitchan-app/gitchan" alt="Release">
    <img src="https://img.shields.io/github/license/gitchan-app/gitchan" alt="License">
    <img src="https://img.shields.io/badge/platform-macOS%20%7C%20Windows%20%7C%20Linux-blue" alt="Platform">
  </p>
</div>

---

**GitChan에는 Live2D 구성 요소와 샘플 모델이 포함됩니다.** 각 이용 조건과 배포 주체에 적용되는 SDK 출시 라이선스는 [라이선스](#라이선스)를 참조하세요.

GitChan은 [Gitify](https://github.com/gitify-app/gitify)를 기반으로 Live2D 캐릭터 지원을 추가하여 GitHub 알림 경험을 더욱 즐겁게 만들어주는 앱입니다.

![GitChan Preview](docs/preview.png)

---

## 다운로드

| 플랫폼 | 다운로드 |
|--------|----------|
| macOS | [GitChan-0.0.4-universal.dmg](https://github.com/gitchan-app/gitchan/releases/download/v0.0.4/GitChan-0.0.4-universal.dmg) |
| Windows | [GitChan-Setup-0.0.4.exe](https://github.com/gitchan-app/gitchan/releases/download/v0.0.4/GitChan-Setup-0.0.4.exe) |
| Linux | [GitChan-0.0.4.AppImage](https://github.com/gitchan-app/gitchan/releases/download/v0.0.4/GitChan-0.0.4.AppImage) |

모든 버전은 [Releases](https://github.com/gitchan-app/gitchan/releases) 페이지에서 확인하세요.

---

## 목차

- [다운로드](#다운로드)
- [기능](#기능)
- [설치 안내](#설치-안내)
- [개발 환경 설정](#개발-환경-설정)
- [실행 방법](#실행-방법)
- [사용 방법](#사용-방법)
- [Gitify에서 수정된 내용](#gitify에서-수정된-내용)
- [사용 기술 및 라이브러리](#사용-기술-및-라이브러리)
- [라이선스](#라이선스)
- [크레딧 및 출처](#크레딧-및-출처)
- [기여하기](#기여하기)

---

## 기능

- **Live2D 마스코트 캐릭터**: 6가지 Live2D 캐릭터 중 선택 가능
  - Hiyori - 밝고 활발한 여학생
  - Haru - 차분한 여성 캐릭터
  - Mao - 신비로운 마법사
  - Mark - 유쾌한 남성 캐릭터
  - Rice - 쿨한 마법사
  - Wanko - 충성스러운 강아지
- **자유로운 드래그 및 위치 기억**: 마스코트를 화면 어디든 드래그할 수 있으며, 위치는 재시작 후에도 유지됩니다
- **클릭 통과 투명 영역**: 마스코트의 투명한 영역은 뒤쪽 창의 클릭을 막지 않습니다
- **일러스트와 3D 마스코트**: 올빼미 후트, 가수 루미, 마법소녀 프리즘린을 포함한 45가지 일러스트 캐릭터와 4가지 3D 캐릭터. **설정 → 마스코트** 갤러리에서 55가지 캐릭터를 한 번에 미리 보고 고를 수 있습니다
- **움직이는 마스코트**: 모든 캐릭터가 대기 동작을 반복하고 클릭, 새 알림, 우클릭, **Play reaction**에 반응합니다. 캐릭터마다 빛과 입자가 나오는 스킬이 있고, 클릭하면 스킬과 두 가지 동작이 차례로 나옵니다. 시스템의 동작 줄이기나 저전력 설정을 켜면 스킬은 나오지 않습니다
- **인터랙티브 마스코트**: 클릭하면 반응 애니메이션, 더블클릭하면 GitChan 열기, 우클릭하면 반응 동작과 메뉴(열기, 캐릭터 변경, 위치 초기화, 숨기기, 종료)
- **언제든 표시/숨기기**: 설정 → 마스코트 또는 트레이 메뉴에서 전환 가능하며, 숨긴 상태는 유지됩니다
- **읽지 않은 알림 배지**: 마스코트 배지가 현재 읽지 않은 알림 수를 표시하고, 읽으면 자동으로 사라집니다
- **실시간 GitHub 알림**: 리뷰, 멘션, 승인 등의 데스크톱 알림 수신, 말풍선 메시지는 앱 언어(English / 한국어 / 日本語)를 따릅니다
- **마스코트 커스터마이징**:
  - 캐릭터 선택
  - 마스코트 크기 조절 (50-150%)
  - 창 크기 조절 (50-200%)
  - 배지 위치 조절 (20-200px)
  - 위치 초기화 버튼
- **커스텀 알림 사운드**: 알림 유형별 다른 사운드
- **크로스 플랫폼 지원**: macOS, Windows, Linux에서 동작

---

## 설치 안내

### macOS

"앱을 열 수 없음" 또는 "일반적으로 다운로드되지 않음" 경고가 표시되면:

1. **시스템 설정** → **개인 정보 보호 및 보안** 이동
2. **그래도 열기** 클릭

또는 터미널에서 실행:
```bash
xattr -cr /Applications/GitChan.app
```

### Windows

**브라우저 다운로드 경고 (Edge/Chrome):**

Edge에서 "일반적으로 다운로드되지 않음" 경고가 표시되면:
1. 다운로드 옆 **⋯** (점 세 개) 클릭
2. **유지** → **계속 유지** 클릭

**SmartScreen 경고 (설치 파일 실행 시):**

"Windows가 PC를 보호했습니다"가 표시되면:
1. **추가 정보** 클릭
2. **실행** 클릭

---

## 개발 환경 설정

### 사전 요구사항

- Node.js >= 24
- pnpm >= 10.27.0

### 클론 및 설치

```bash
git clone https://github.com/gitchan-app/gitchan.git
cd gitchan
pnpm install
```

---

## 실행 방법

### 개발 모드

```bash
# 빌드 및 변경 감시
pnpm watch

# 다른 터미널에서 앱 실행
pnpm start
```

### 프로덕션 빌드

```bash
# 모든 컴포넌트 빌드
pnpm build

# 플랫폼별 패키징
pnpm package:macos   # macOS용
pnpm package:win     # Windows용
pnpm package:linux   # Linux용
```

### 테스트

```bash
pnpm test
```

### 린트

```bash
pnpm lint        # 린트 문제 수정
pnpm lint:check  # 린트 문제 확인
```

### 버전 관리

GitChan은 `npm version`을 사용하여 버전을 관리합니다. 이 명령어는 자동으로 `package.json`을 업데이트하고 git 태그를 생성합니다.

```bash
pnpm release:patch   # 버그 수정 (0.1.0 → 0.1.1)
pnpm release:minor   # 새 기능 추가 (0.1.0 → 0.2.0)
pnpm release:major   # 호환성 깨지는 변경 (0.1.0 → 1.0.0)
```

각 명령어는 다음을 수행합니다:

1. `package.json`의 버전 업데이트
2. `Release vX.X.X` 메시지로 git 커밋 생성
3. `vX.X.X` git 태그 생성

---

## 사용 방법

1. **GitChan 실행**: 설치 후 앱을 실행합니다
2. **GitHub 로그인**: OAuth를 통해 GitHub 계정으로 인증합니다
3. **설정 구성**:
   - 설정으로 이동하여 원하는 대로 커스터마이징합니다
   - 좋아하는 마스코트 캐릭터를 선택합니다
   - 마스코트 크기와 창 크기를 조절합니다
   - 알림 설정을 구성합니다
4. **알림 수신**: 마스코트가 애니메이션과 사운드로 GitHub 이벤트를 알려줍니다

### 마스코트 조작

- **드래그**: 마스코트를 클릭하고 드래그하면 화면 어디로든 이동할 수 있으며, 위치는 재시작 후에도 유지됩니다
- **클릭**: 반응 애니메이션 실행
- **더블클릭**: GitChan 창 열기
- **우클릭**: 깜짝 놀라는 반응 동작 후 GitChan 열기, 캐릭터 변경, 위치 초기화, 마스코트 숨기기, 종료 메뉴 표시
- **클릭 통과**: 마스코트 주변의 투명한 영역은 뒤쪽 창의 클릭을 막지 않습니다
- **설정 → 마스코트**:
  - **마스코트 표시** 토글 (트레이 메뉴에서도 가능하며, 숨긴 상태는 유지됩니다)
  - **캐릭터** 선택
  - **마스코트 크기** 슬라이더 (50-150%)
  - **배지 위치** 슬라이더 (20-200px)
  - **창 크기** 슬라이더 (50-200%)
  - **위치 초기화** 버튼

---

## Gitify에서 수정된 내용

GitChan은 Gitify에 다음과 같은 기능과 수정사항을 추가했습니다:

### 새로운 기능

1. **Live2D 마스코트 시스템**
   - pixi-live2d-display를 사용한 Live2D 캐릭터 표시
   - 마스코트 표시를 위한 투명 오버레이 창
   - Live2D 캐릭터 모델 6가지 지원
   - 알림에 따른 캐릭터 애니메이션

2. **마스코트 커스터마이징**
   - 설정에서 캐릭터 선택
   - 마스코트 크기 조절 (50-150%)
   - 창 크기 조절 (50-200%)
   - 알림 배지 위치 조절 (20-200px)

3. **커스텀 알림 사운드**
   - 알림 유형별 다른 사운드:
     - `review-requested.wav` - 리뷰 요청
     - `mention.wav` - 멘션 및 팀 멘션
     - `approved.wav` - 승인 요청
     - `default.wav` - 기타 알림
   - 볼륨 조절 버튼

4. **업그레이드된 SDK 지원**
   - MOC3 v5 모델 지원을 위한 Live2D Cubism 5 SDK

### 수정된 파일

- `src/main/mascot.ts` - 마스코트 창 관리
- `src/main/mascot.html` - Live2D 렌더링 및 캔버스 관리
- `src/main/mascot-preload.ts` - 마스코트 창 IPC 브릿지
- `src/shared/constants.ts` - 마스코트 모델 정의
- `src/shared/events.ts` - IPC 이벤트 정의
- `src/renderer/types.ts` - 설정 타입 정의
- `src/renderer/context/defaults.ts` - 기본 설정값
- `src/renderer/components/settings/SystemSettings.tsx` - 설정 UI
- `src/preload/index.ts` - 마스코트 API가 포함된 프리로드 스크립트

### 추가된 에셋

- `assets/live2d/` - Live2D 모델 파일 (Hiyori, Haru, Mao, Mark, Rice, Wanko)
- `assets/lib/` - Live2D SDK 및 의존성
  - `live2dcubismcore.min.js` - Cubism 5 Core SDK
  - `pixi.v6.min.js` - PixiJS v6
  - `pixi-live2d-display-cubism4.min.js` - Live2D 표시 플러그인
- `assets/sounds/` - 커스텀 알림 사운드 파일

---

## 사용 기술 및 라이브러리

### 핵심 프레임워크

| 라이브러리 | 버전 | 설명 |
|------------|------|------|
| [Electron](https://www.electronjs.org/) | 39.2.7 | 크로스 플랫폼 데스크톱 앱 프레임워크 |
| [React](https://react.dev/) | 19.2.3 | UI 컴포넌트 라이브러리 |
| [TypeScript](https://www.typescriptlang.org/) | 5.9.3 | 타입 안전 JavaScript |

### Live2D 통합

| 라이브러리 | 버전 | 설명 |
|------------|------|------|
| [Live2D Cubism SDK](https://www.live2d.com/en/sdk/about/) | 5.x | Live2D 핵심 렌더링 엔진 |
| [PixiJS](https://pixijs.com/) | 6.x | 2D WebGL 렌더러 |
| [pixi-live2d-display](https://github.com/guansss/pixi-live2d-display) | - | PixiJS용 Live2D 모델 표시 |

### UI 컴포넌트

| 라이브러리 | 버전 | 설명 |
|------------|------|------|
| [Primer React](https://primer.style/react/) | 38.7.0 | GitHub 디자인 시스템 컴포넌트 |
| [Primer CSS](https://primer.style/css/) | 22.1.0 | GitHub 디자인 시스템 스타일 |
| [Tailwind CSS](https://tailwindcss.com/) | 4.1.18 | 유틸리티 우선 CSS 프레임워크 |

### 빌드 도구

| 라이브러리 | 버전 | 설명 |
|------------|------|------|
| [Webpack](https://webpack.js.org/) | 5.104.1 | 모듈 번들러 |
| [Babel](https://babeljs.io/) | 7.28.5 | JavaScript 컴파일러 |
| [electron-builder](https://www.electron.build/) | 26.4.0 | Electron 앱 패키저 |

### 테스트

| 라이브러리 | 버전 | 설명 |
|------------|------|------|
| [Jest](https://jestjs.io/) | 30.2.0 | 테스트 프레임워크 |
| [Testing Library](https://testing-library.com/) | 16.3.1 | React 테스트 유틸리티 |

---

## 라이선스

이 프로젝트는 **이중 라이선스 구조**를 사용합니다:

### 앱 코드 - MIT 라이선스

GitChan 앱 코드(Live2D 컴포넌트 제외)는 [MIT 라이선스](LICENSE)로 제공됩니다.

```text
MIT License

Copyright (c) GitChan Team

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.
```

### Live2D 구성 요소

- **Live2D Cubism Core** · [Live2D Proprietary Software License Agreement](https://www.live2d.com/eula/live2d-proprietary-software-license-agreement_en.html)
- **Live2D Cubism Framework** · [Live2D Open Software License Agreement](https://www.live2d.com/eula/live2d-open-software-license-agreement_en.html)
- **샘플 모델** · [Free Material License Agreement](https://www.live2d.com/eula/live2d-free-material-license-agreement_en.html) · [Terms of Use for Live2D Cubism Sample Data](https://www.live2d.com/en/learn/sample/model-terms/)

This content uses sample data owned and copyrighted by Live2D Inc. The sample data are utilized in accordance with terms and conditions set by Live2D Inc. This content itself is created at the author’s sole discretion.

SDK 출시 라이선스 요건은 Live2D 계약에 따라 배포 주체에 적용됩니다. 배포 방식과 면제 조건은 [SDK 출시 라이선스 안내](https://www.live2d.com/en/sdk/license/)를 참조하세요.

### 알림 사운드 - 커스텀/로열티 프리

`assets/sounds/`의 모든 알림 사운드 파일은 **커스텀 제작**되었으며 **로열티 프리**입니다. 자유롭게 사용, 수정, 배포할 수 있습니다.

---

## 크레딧 및 출처

### Gitify

GitChan은 오픈소스 GitHub 알림 앱인 [Gitify](https://github.com/gitify-app/gitify)를 기반으로 합니다.

- **저장소**: <https://github.com/gitify-app/gitify>
- **웹사이트**: <https://gitify.io>
- **라이선스**: MIT License
- **저작권**: Gitify Contributors

훌륭한 기반을 만들어주신 Gitify 팀에 진심으로 감사드립니다.

### Live2D Inc

Live2D 기술과 샘플 모델은 [Live2D Inc.](https://www.live2d.com/)에서 제공합니다.

- **Cubism SDK**: <https://www.live2d.com/en/sdk/>
- **사용된 샘플 모델**:
  - Hiyori (무료 소재)
  - Haru (무료 소재)
  - Mao (무료 소재)
  - Mark (무료 소재)
  - Rice (무료 소재)
  - Wanko (무료 소재)

### pixi-live2d-display

Live2D 모델 렌더링은 [pixi-live2d-display](https://github.com/guansss/pixi-live2d-display)를 사용합니다.

- **저장소**: <https://github.com/guansss/pixi-live2d-display>
- **제작자**: guansss
- **라이선스**: MIT License

### PixiJS

2D 렌더링은 [PixiJS](https://pixijs.com/)를 사용합니다.

- **저장소**: <https://github.com/pixijs/pixijs>
- **라이선스**: MIT License

### GitHub Primer

UI 컴포넌트는 [GitHub Primer](https://primer.style/)로 구축되었습니다.

- **저장소**: <https://github.com/primer>
- **라이선스**: MIT License

---

## 기여하기

기여를 환영합니다! Pull Request를 제출하기 전에 기여 가이드라인을 읽어주세요.

1. 저장소를 Fork합니다
2. 기능 브랜치를 생성합니다 (`git checkout -b feature/amazing-feature`)
3. 변경사항을 커밋합니다 (`git commit -m 'Add some amazing feature'`)
4. 브랜치에 푸시합니다 (`git push origin feature/amazing-feature`)
5. Pull Request를 생성합니다

---

## 지원

문제가 발생하거나 질문이 있으시면:

- **Issues**: <https://github.com/gitchan-app/gitchan/issues>
- **Discussions**: <https://github.com/gitchan-app/gitchan/discussions>

---

GitChan Team이 ❤️를 담아 만들었습니다
