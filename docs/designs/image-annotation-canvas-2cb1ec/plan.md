# 이미지와 메모를 배치하는 캔버스 구현 계획

그룹 리사이즈 커서 일치, 8개 조절점 균일 비율 보존, 공용 호버 툴팁과 동적 오버레이 톤앤매너 정합, 모바일 시안 기반 컨텍스트 도크 반영은 [그룹 리사이즈 정합, 동적 오버레이 톤앤매너와 모바일 컨텍스트 도크 개선](#그룹-리사이즈-정합-동적-오버레이-톤앤매너와-모바일-컨텍스트-도크-개선)을 따른다. 전 영역 UI/UX 결함의 순차적 근본 개선, 무깜빡임 렌더링과 즉각적 피드백 확보는 [UI/UX 결함 근본 개선과 즉각적 피드백 확보](#uiux-결함-근본-개선과-즉각적-피드백-확보)를 따른다. 테스트 환경의 다중 설정 분리, 단일 책임 엔드포인트 구축과 테스트 코드의 구현 내부 비의존 전환은 [테스트 환경 체계화와 구현 비의존 전환](#테스트-환경-체계화와-구현-비의존-전환)을 따른다. 이미지 그룹, 분리된 마크다운 메모, 뱃지, 테두리, 다중 선택과 캔버스 엔진 개편은 [이미지 그룹, 분리 메모와 캔버스 엔진 개편](#이미지-그룹-분리-메모와-캔버스-엔진-개편)을 따른다. 내보내기, 캔버스 토스트와 모바일 시트 배경의 변경은 [내보내기와 토스트, 모바일 시트 표시 갱신](#내보내기와-토스트-모바일-시트-표시-갱신)을 따른다. 첫 열림과 기존 시트 검증은 [모바일 시트의 첫 열림 전환](#모바일-시트의-첫-열림-전환)과 [React Aria Sheet 재도입](#react-aria-sheet-재도입)에 있다. 첫 접속과 카드별 완료는 [첫 접속과 프로젝트 카드 미리보기](#첫-접속과-프로젝트-카드-미리보기)의 기준을 따른다.

기준은 [캔버스 요구사항](requirements.md), [아키텍처 결정](decisions/group-and-detached-memo-architecture.md), [라우팅 결정](decisions/browser-routing.md), [캔버스와 ZIP 라이브러리 결정](decisions/canvas-and-zip-libraries.md), [아이콘 라이브러리 결정](decisions/icon-library.md)이다. 개발 전 [저장소 개발 지침](../../dev/README.md)과 [프런트엔드 개발 가이드](../developer-portfolio-f4b7/codes/frontend.md)에서 모듈과 테스트에 적용할 규칙을 확인한다. 앱 소스, 테스트와 설정은 앱 패키지에 두고 기존 포트폴리오의 앱 진입 링크는 실제 배포 주소를 검증한 뒤 연결한다.

## 그룹 리사이즈 정합, 동적 오버레이 톤앤매너와 모바일 컨텍스트 도크 개선

데스크톱과 모바일 모두에서 그룹 크기 조절 중 포인터와 조절점 위치가 어긋나는 문제, 변 조절점 드래그 시 소속 이미지 비율이 왜곡되는 문제, 버튼 호버 툴팁과 포털(Portal) 오버레이의 톤앤매너 이탈 문제, 모바일 시안 대비 컨텍스트 도크 및 터치 복사 미반영 문제를 네 절차로 순차 해결한다. 기준 요구사항은 [이미지 배치](requirements.md#이미지-배치), [이미지 그룹](requirements.md#이미지-그룹), [UI 기본 기준](requirements.md#기본-기준), [모바일 바텀 시트](requirements.md#모바일-바텀-시트)와 [UI 조작의 응답성과 렌더링](requirements.md#ui-조작의-응답성과-렌더링)이다.

**진행 상태.** 절차 1~4 모두 완료(`canvas:lint` 경고 0건, `canvas:typecheck`, `canvas:build`, `canvas:test:unit` 149건, `canvas:test:model` 18건, `canvas:test:dom` 8건, `canvas:test:components` 24건, `canvas:test:browser` 143건, `canvas:test:e2e` 6건 총 348건 단독 실행 전수 통과).

### 원하는 결과와 유지할 제약

- **원하는 결과.**
  - 그룹 선택 시 조절점 배치 기준과 리사이즈 배율 계산 기준을 소속 이미지 프레임 합집합(`imageBounds`)으로 일치시켜, 고정 크기 이미지 뱃지(상단 `34px`, 우측 최대 `300px`)와 그룹 바깥 테두리 때문에 포인터와 조절점이 어긋나지 않게 한다.
  - 이미지 뱃지와 그룹 뱃지를 월드 좌표 픽셀 기준 높이 `26px`, 글꼴 `14px`(굵기 `600`), 좌우 여백 `10px`, 최소 너비 `28px`, 최대 너비 `300px`, 대상 상단 간격 `8px`로 통일하고 `badgeFontSize`를 `entities/project` 단일 상수로 관리해 캔버스, 히트 테스트와 통합 이미지 내보내기에 동일 적용한다.
  - 그룹의 8개 조절점(모서리 4개와 변 4개) 모두 소속 이미지의 개별 `비율 유지하지 않음` 설정과 무관하게 각 이미지의 현재 가로세로 비율과 이미지 간 상대 위치 및 간격을 동일 배율로 보존한다. 모서리 조절점은 대각선 연속 투영으로 반대편 꼭짓점을 고정하고, 변 조절점은 드래그한 축(Axis)이 포인터를 추종하면서 반대편 변 중심을 기준으로 직교 축(Axis)도 동일 배율로 조절한다.
  - 공용 `Tooltip` 컴포넌트를 `shared/ui`에 도입해 데스크톱 아이콘 전용 버튼(에디터 헤더, 하단 도구, 객체 트레이, 상세 패널, 내보내기 패널)에 일관된 시각 스펙(`12px`, `5px 8px` 여백, `6px` 반경, `offset: 6px`, 불투명 다크 표면 `#1f1d24`, `1px` 외곽선, 그림자, 화살표 생략)과 타이밍(`delay: 350ms`, `closeDelay: 150ms`, 워밍업 즉시 전환, `100~150ms` 중단 가능 CSS 전환, 터치 억제)을 적용한다. 브라우저 기본 `title` 혼용과 텍스트 라벨이 보이는 버튼의 중복 툴팁을 제거한다.
  - 문서 최상위 포털로 렌더링되는 툴팁, `Choice` 팝오버, 파일 메뉴 팝오버(`.project-download-menu`)와 모바일 서브뷰도 서비스 디자인 토큰으로 통일한다.
  - 모바일 하단 도크를 `mobile-editor.html` 시안에 맞춰 선택 상태별 전용 도크(기본, 이미지, 그룹, 메모, 다중 선택, 자르기)와 상단 붙여넣기 도구로 전환해, 모바일 터치로 복사, 삭제, 자르기, 그룹 배치와 다중 선택 집계를 원탭 실행할 수 있게 한다.
- **유지할 제약.**
  - 그룹 테두리와 그룹 뱃지는 기존과 동일하게 소속 이미지와 소속 이미지 뱃지를 모두 감싸는 `groupContentBounds` 기준으로 렌더링하고, 캔버스, 히트 테스트와 통합 이미지 내보내기(PNG, JPG, SVG) 일치를 유지한다.
  - 단일 이미지와 메모의 크기 조절, 자르기, 낙관적 편집 스토어, 일괄 트랜잭션, 마크다운 메모 편집과 6개 독립 테스트 엔드포인트 규칙을 유지한다.
  - FSD 단방향 의존과 `index.ts` 단일 참조, `getBoundingClientRect` 및 이벤트 전파 차단 메서드(`preventDefault`, `stopPropagation`) 금지, 작동에 필수적인 JSDoc 외 코드 주석 금지, 임의 식별자 금지, 상위 디렉터리 컨텍스트 반복 및 `Feature`/`Entities`/`View`/`Controller` 네이밍 금지를 준수한다.

### 확정된 설계 결정

1. **그룹 조절점 기준 분리(결정 2-A)와 뱃지 규격 단일화.** 그룹 테두리와 그룹 뱃지는 `groupContentBounds`를 유지하되, 그룹 크기 조절 선택선과 8개 조절점은 순수 이미지 프레임 합집합(`imageBounds`)에 배치한다. `resizeGroupMembers`도 동일한 `snapshot.imageBounds`와 반대편 고정 기준점을 사용해 포인터와 조절점 위치를 일치시키고, 드래그 중 그룹 테두리와 그룹 뱃지는 갱신된 멤버에 맞춰 매 프레임 재산출한다. 이미지 뱃지와 그룹 뱃지의 월드 크기 상수(`badgeHeight = 26`, `badgeFontSize = 14`, `badgePaddingX = 10`, `badgeMinimumWidth = 28`, `badgeMaxWidth = 300`, `badgeGap = 8`, `badgeCharacterWidth = 9`)는 `entities/project` 단일 원천으로 통합한다.
2. **그룹 8개 조절점 전수 균일 비율 보존(결정 1-A).** 모서리 조절점은 단일 이미지(`resizeImageCorner`)와 동일한 대각선 직교 투영으로 `uniformScale`을 연속 계산해 축(Axis) 전환 시 역방향 점프를 제거한다. 변 조절점은 드래그한 축(Axis)의 변위에서 `uniformScale`을 계산해 맞은편 변 중심 기준으로 양 축(Axis)을 동일 배율로 스케일링한다. 모바일 터치에서도 동일한 규칙과 `44×44px` 터치 영역을 적용한다.
3. **공용 `Tooltip` 컴포넌트와 포털 토큰 통일.** `apps/canvas/src/shared/ui/tooltip.tsx`와 `tooltip.css`를 신설하고 `shared/ui/index.ts`에서 export한다. `.control-tooltip` 단순 선언 규칙과 `.project-download-menu` 하드코딩 색상을 제거하고 공용 토큰(`--tooltip-*`, `--panel-*`, `--editor-chrome-*`)으로 통일한다.
4. **모바일 선택 상태별 전용 도크 전환.** `mobile-editor.html` 시안 구조를 따라 모바일 하단 도크를 `320px` 이내 폭으로 상태별 분리하고, 터치 복사 트리거, 다중 선택 개수 표시와 원탭 편집 조작을 제공한다. 시트가 활성화되면 기존과 동일하게 상단 헤더와 하단 도크를 숨긴다.

### 신규 및 보강 검증 시나리오 목록

| 영역 | 검증 시나리오와 외부 관찰 기준 | 배치 대상 | 실행 계층 | TDD 적용 여부 |
| :--- | :--- | :--- | :--- | :--- |
| 그룹 리사이즈 커서 일치와 8개 조절점 균일 비율 | 모서리 대각선 드래그 시 역방향 점프 부재와 `imageBounds` 기준 포인터 추종, 긴 라벨 뱃지 돌출 상태에서도 우측 및 좌측 조절점 커서 일치, 4개 변 조절점(`n`, `s`, `w`, `e`) 드래그 시 드래그 축(Axis) 커서 일치 및 맞은편 변 중심 기준 균일 비율 유지, 개별 `keepRatio: false` 멤버 포함 시에도 그룹 리사이즈 비율 보존, 최소 크기 하한 도달 시 반대편 기준점 고정 | `tests/unit/entities-project/group-resize-geometry.test.ts`, `tests/unit/widgets-editor-canvas/interaction-machine.test.ts`, `tests/integration/browser/resize.test.ts` | `unit`, `browser` | `group-resize-geometry.test.ts` 전 시나리오와 브라우저 커서 추종 및 비율 검증 TDD 적용 |
| 공용 호버 툴팁과 포털 오버레이 톤앤매너 | 데스크톱 호버 `350ms` 지연 표시와 인접 버튼 워밍업 즉시 전환, 툴팁 있는 버튼에서 없는 버튼 이동 시 잔류 부재, 클릭 즉시 해제와 키보드 포커스 즉시 표시 및 `Escape` 해제, 터치 입력 시 툴팁 미표시, 다크 캔버스 HUD 및 라이트 패널 위 `12px` 컴팩트 높이(`<= 28px`), `offset >= 4px`, `1px` 외곽선과 WCAG AA 대비 유지, 텍스트 라벨 표시 버튼의 중복 툴팁 부재와 네이티브 `title` 제거 | `tests/integration/components/shared-controls.test.tsx`, `tests/integration/browser/inspector.test.ts` | `components`, `browser` | 공용 `Tooltip` 타이밍, 대비, 크기, 키보드, 터치 억제 TDD 적용 |
| 모바일 컨텍스트 도크, 터치 복사와 모바일 터치 리사이즈 | 모바일 기본, 이미지, 그룹, 메모, 다중 선택, 자르기 도크 전환과 `320px` 뷰포트 비넘침, 모바일 원탭 객체 복사 후 상단 붙여넣기 도구로 붙여넣기 완결, 모바일 그룹 터치 조절점 드래그 시 커서 추종과 이미지 비율 보존, 모바일 파일 메뉴 팝오버 디자인 토큰 일치와 호버 툴팁 미표시 | `tests/integration/browser/inspector.test.ts`, `tests/integration/browser/mobile-export.test.ts`, `tests/integration/browser/project-list.test.ts` | `browser` | 모바일 복사 붙여넣기, 컨텍스트 도크 전환과 모바일 터치 그룹 리사이즈 검증 적용 |

### 1. 그룹 리사이즈 기준 단일화, 8개 조절점 균일 비율 보존과 뱃지 규격 상향

**선행 조건.** 없음.

**파일 변경 계획.**

- **생성.** 없음.
- **수정.**
  - `apps/canvas/src/entities/project/model/border-geometry.ts` 및 `apps/canvas/src/entities/project/index.ts`: 뱃지 크기 상수를 높이 `26px`, 글꼴 `14px`(`badgeFontSize` export 추가), 좌우 여백 `10px`, 최소 너비 `28px`, 최대 너비 `300px`, 간격 `8px`, 문자 추정 폭 `9px`로 상향해 이미지 뱃지와 그룹 뱃지에 단일 적용.
  - `apps/canvas/src/widgets/editor-canvas/ui/{canvas-asset.tsx,canvas-group.tsx}` 및 `apps/canvas/src/features/export-image/model/render.ts`: 중복 선언된 로컬 `badgeFontSize`를 제거하고 `@/entities/project`의 `badgeFontSize`를 참조.
  - `apps/canvas/src/entities/project/model/group-resize.ts`: 모서리 조절점에 대각선 직교 투영 `uniformScale` 적용, 변 조절점에 드래그 축(Axis) 기반 `uniformScale`과 반대편 변 중심 고정 대칭 스케일링 적용, 개별 `keepRatio`와 무관한 비율 및 간격 보존과 최소 크기 하한 고정 기준점 유지.
  - `apps/canvas/src/widgets/editor-canvas/ui/interaction-layer.tsx`: 그룹 선택선과 8개 조절점 배치 기준을 `groupContentBounds`에서 소속 이미지 프레임 합집합(`imageBounds`)으로 전환.
  - `apps/canvas/src/widgets/editor-canvas/model/interaction-machine.ts`: 그룹 조절점 포인터 다운 및 터치 `touchDragSlop` 진입 시 기준점 일관성 점검.
  - `apps/canvas/tests/unit/entities-project/{group-resize-geometry.test.ts,z-order-and-border.test.ts}` 및 `apps/canvas/tests/integration/browser/resize.test.ts`: 상향된 뱃지 규격(`26px`/`14px`/`300px`/`8px`), 모서리 대각선 투영, 긴 라벨 뱃지 돌출 상태 커서 일치, 4개 변 조절점 균일 비율 보존, 데스크톱 및 모바일 터치 그룹 리사이즈 시나리오 추가.
- **삭제.** 없음.

**TDD 여부 및 검증 기준.**

- TDD 적용: `group-resize-geometry.test.ts`에 변 조절점 균일 비율, 모서리 역방향 점프 방지, 긴 뱃지 돌출 커서 일치 시나리오를 먼저 실패 확인(Red)한 뒤 구현(Green)한다.
- `canvas:lint`, `canvas:typecheck`, `canvas:test:unit`, `canvas:test:browser` 통과를 확인한다.

### 2. 공용 `Tooltip` 컴포넌트 도입과 동적 오버레이 UI 톤앤매너 정합

**선행 조건.** 절차 1 완료.

**파일 변경 계획.**

- **생성.**
  - `apps/canvas/src/shared/ui/tooltip.tsx`: React Aria `TooltipTrigger`와 `Tooltip`을 감싸 기본 `delay={350}`, `closeDelay={150}`, `offset={6}`, `containerPadding={12}`, `shouldCloseOnPress={true}`, `isDisabled` 연동을 제공하는 공용 `Tooltip` 컴포넌트.
  - `apps/canvas/src/shared/ui/tooltip.css`: 불투명 다크 표면(`#1f1d24`), 웜 아이보리 텍스트(`#f5f2eb`), `1px` 외곽선, 소프트 그림자, `12px`/`16px` 타이포그래피, `5px 8px` 패딩, `6px` 반경, `max-width: 240px`, 중단 가능 CSS `transition`과 `prefers-reduced-motion` 스타일.
- **수정.**
  - `apps/canvas/src/shared/ui/index.ts`: 공용 `Tooltip`과 타입 export 추가.
  - `apps/canvas/src/shared/styles/index.css`: 툴팁 토큰 추가 및 기존 `.control-tooltip` 단순 선언 규칙 제거.
  - `apps/canvas/src/features/project-archive/project-download.css`: `.project-download-menu`의 하드코딩 색상과 그림자를 공용 디자인 토큰으로 통일.
  - `apps/canvas/src/widgets/editor-canvas/ui/{editor.tsx,editor-toolbar.tsx,canvas-tools.tsx,compact-tools.tsx,inspector.tsx}`, `apps/canvas/src/features/edit-project/ui/{project-title.tsx,image-upload.tsx,image-tray.tsx,group-tray.tsx,memo-tray.tsx,image-size.tsx,group-detail.tsx}`, `apps/canvas/src/features/project-archive/project-download.tsx`, `apps/canvas/src/features/export-image/ui/{export-preview.tsx,export-file.tsx,export-range-dialog.tsx}`, `apps/canvas/src/shared/ui/panel-heading.tsx`: 네이티브 `title` 제거(`editor-toolbar.tsx`), 데스크톱 아이콘 전용 버튼 전체에 공용 `Tooltip` 일관 적용, 텍스트 라벨이 표시되는 버튼에서는 중복 툴팁 억제.
  - `apps/canvas/tests/integration/components/shared-controls.test.tsx` 및 `apps/canvas/tests/integration/browser/inspector.test.ts`: 공용 `Tooltip` 지연, 인접 버튼 즉시 전환, 클릭 해제, 키보드 `Escape`, 터치 억제, 크기 및 대비 검증 추가.
- **삭제.** 없음.

**TDD 여부 및 검증 기준.**

- TDD 적용: `shared-controls.test.tsx`에 공용 `Tooltip` 타이밍, 크기(`height <= 28px`), `offset >= 4px`, 대비, 키보드와 터치 억제 시나리오를 먼저 작성(Red)한 뒤 구현(Green)한다.
- `canvas:lint`, `canvas:typecheck`, `canvas:test:components`, `canvas:test:browser` 통과를 확인한다.

### 3. 모바일 시안 기반 컨텍스트 도크, 터치 복사와 모바일 오버레이 정합

**선행 조건.** 절차 2 완료.

**파일 변경 계획.**

- **생성.** 없음.
- **수정.**
  - `apps/canvas/src/widgets/editor-canvas/ui/{editor.tsx,canvas-tools.tsx,editor.css}`: `mobile-editor.html` 시안 기준 모바일 하단 컨텍스트 도크 6종(기본, 이미지, 그룹, 메모, 다중 선택, 자르기)과 상단 붙여넣기 도구 분리, 모바일 원탭 복사 및 삭제와 그룹 배치 연동, `320px` 폭 비넘침과 `44×44px` 터치 영역, 헤더 뒤로가기 광학 정렬과 모바일 시트 우측 아이콘 광학 정렬 정합.
  - `apps/canvas/tests/integration/browser/{inspector.test.ts,mobile-export.test.ts,project-list.test.ts}`: 모바일 선택 상태별 컨텍스트 도크 전환, 모바일 터치 복사 및 붙여넣기, 모바일 파일 메뉴 토큰과 호버 툴팁 미표시 시나리오 추가.
- **삭제.** 없음.

**TDD 여부 및 검증 기준.**

- TDD 적용: 모바일 원탭 복사 후 붙여넣기, 선택 상태별 도크 전환과 `320px` 비넘침 시나리오를 브라우저 통합 테스트에 추가해 확인한다.
- `canvas:lint`, `canvas:typecheck`, `canvas:test:browser` 통과를 확인한다.

### 4. 데스크톱 및 모바일 전체 6개 엔드포인트 최종 교차 검증

**선행 조건.** 절차 1~3 완료.

**파일 변경 계획.**

- **생성.** 없음.
- **수정.**
  - `docs/designs/image-annotation-canvas-2cb1ec/plan.md`: 진행 상태와 최종 통과 건수 갱신.
- **삭제.** 없음.

**TDD 여부 및 검증 기준.**

- `canvas:lint`(경고 0건), `canvas:typecheck`, `canvas:build`와 6개 독립 테스트 엔드포인트(`canvas:test:unit`, `canvas:test:model`, `canvas:test:dom`, `canvas:test:components`, `canvas:test:browser`, `canvas:test:e2e`) 단독 실행 전수 통과를 확인한다.

## UI/UX 결함 근본 개선과 즉각적 피드백 확보

캔버스 편집기와 프로젝트 목록, 이미지 내보내기, 아카이브 전반에서 확인된 시각 불일치, 상세 패널 최상단 누락, 모바일 바텀 시트 클리핑, 조작 종료 되돌아감(snap-back), 이미지 재디코딩 깜빡임, 프레임당 전체 재렌더링, 마크다운 메모 조회 및 커서 어긋남, 그룹 뱃지 겹침, 내보내기 대기 무표시 비활성화를 여섯 절차로 순차 해결한다. 기준 요구사항은 [이미지 배치](requirements.md#이미지-배치), [이미지 그룹](requirements.md#이미지-그룹), [메모](requirements.md#메모), [편집 조작](requirements.md#편집-조작), [이미지 파일로 저장](requirements.md#이미지-파일로-저장), [코드 구조](requirements.md#코드-구조), [테스트 환경](requirements.md#테스트-환경), [UI](requirements.md#ui), [모바일 바텀 시트](requirements.md#모바일-바텀-시트)와 [UI 조작의 응답성과 렌더링](requirements.md#ui-조작의-응답성과-렌더링)이다.

**진행 상태.** 절차 1~6 모두 완료(`canvas:lint` 경고 0건, `canvas:typecheck`, `canvas:build`, `canvas:test:unit` 145건, `canvas:test:model` 18건, `canvas:test:dom` 8건, `canvas:test:components` 22건, `canvas:test:browser` 137건, `canvas:test:e2e` 6건 총 336건 단독 실행 전수 통과).

### 원하는 결과와 유지할 제약

- **원하는 결과.**
  - 캔버스 전 기능(선택, 이동, 크기 조절, 자르기, 그룹 생성과 해제, 그룹 배치, 복사 붙여넣기, 라벨과 테두리 및 색상 변경, 메모 편집, 삭제, 화면 이동과 확대 및 축소)에서 조작 종료 되돌아감(snap-back), 이미지 재디코딩 공백, 프레임당 전체 재렌더링과 비동기 대기 중 무반응을 제거한다.
  - 디자인 토큰을 Noir Studio 다크 팔레트와 웜 라이트 패널 팔레트로 일원화하고, 데스크톱 포인터 버튼(`28~32px`)과 모바일 터치 버튼(`44×44px`) 규격, 3조건 반응형 미디어 쿼리, 광학 간격과 다크 표면 오류 대비(WCAG AA 4.5:1 이상)를 충족한다.
  - 이미지 상세 패널 최상단에 선택한 이미지의 `28×28px` 썸네일(파일명 미표시)을 복구하고, 데스크톱에서는 머리글 우측에 삭제 아이콘과 닫기 아이콘을 배치하며 상세 영역 하단의 중복 객체 삭제 섹션을 제거한다. 품질 섹션은 불투명도와 JPG 품질 슬라이더를 제거하고 병렬 숫자 입력(`%` 단위 내장, 하단 테두리 전용)과 하단 JPG 품질 미리보기 구성으로 전환한다. 모바일 바텀 시트는 머리글 좌측 식별 요소(이미지 썸네일, 그룹 이름, 메모 제목)와 하단 객체 삭제 섹션을 유지하면서 상단 클리핑과 세로 모드 과다 공백을 제거한다.
  - 데스크톱 객체 트레이는 우측 상세 패널 표시 영역과 하단 도크를 회피하고 하단 공간이 부족하면 대상과 뱃지 위로 배치하며 첫 페인트와 줌 및 팬 중 위치 점프를 제거한다.
  - 그룹 뱃지와 그룹 바깥 테두리 기하, `group.order` 순번, 긴 라벨 최대 폭 상한과 말줄임(`…`)을 캔버스, 히트 테스트와 통합 이미지 내보내기(PNG, JPG, SVG)에서 단일 원천으로 일치시킨다.
  - 마크다운 메모는 조회 모드와 편집 모드 모두에서 `#`, 백틱(`` ` ``), `**` 스타일을 일관되게 표시하고, 편집 중 커서 위치 일치, 한글 IME 조합 유실 방지와 실제 스크롤 컨테이너 기반 모바일 키보드 보정을 유지한다.
  - 데스크톱 내보내기 설정 변경, 내보내기 진입, 프로젝트 목록 `BlobImage` 교체, 모바일 파일 메뉴 표시와 모바일 한도 상세 복귀에서 즉각적 피드백과 상태 연속성을 확보한다.
- **유지할 제약.**
  - 기존 요구사항에 명시된 기능, UI와 UX 요소(이미지별 불투명도와 JPG 품질 조절 및 미리보기 즉시 반영, 데스크톱 64 MiB 용량 한도 사전 검증, 메모 제외 통합 내보내기, 썸네일 분리, IndexedDB v1~v5 업그레이드, ZIP v1~v3 호환, 다중 탭 동기화, 캔버스 토스트 규칙)를 제거하거나 약화하지 않는다.
  - FSD 단방향 의존과 `index.ts` 단일 참조, `getBoundingClientRect` 및 이벤트 전파 차단 메서드(`preventDefault`, `stopPropagation`) 금지, 작동에 필수적인 JSDoc 외 코드 주석 금지, 서비스 코드와 테스트 코드 및 문서 전체에서 임의 식별자 금지를 준수한다.
  - 테스트는 구축된 6개 단일 책임 엔드포인트(`canvas:test:unit`, `canvas:test:model`, `canvas:test:dom`, `canvas:test:components`, `canvas:test:browser`, `canvas:test:e2e`)와 `eslint.config.mjs` 정적 가드를 따른다. 운영 UI에 테스트 전용 속성, Props, 전역 훅 또는 분기를 추가하지 않는다.

### 근본 개선 설계 결정

1. **디자인 토큰 계층 단일화와 반응형 미디어 쿼리 통일.** `shared/styles/index.css`를 라이트 표면, 다크 표면(`.dark-detail-surface`), 강조 대비(`--on-accent-ink`, `--on-accent`), 포인터와 터치 규격, 전역 `:where(button)` 초기화의 단일 원천으로 통합한다. `editor.css`의 구 팔레트 덮어쓰기를 제거하고, 모든 공용 UI 스타일의 모바일 분기를 `use-mobile-layout.ts`와 동일한 3조건 OR 미디어 쿼리로 통일한다.
2. **기기별 상세 패널 삭제 UI 분리, 품질 병렬 숫자 입력 전환과 모바일 시트 패딩 단일화.** 데스크톱 상세 패널 머리글은 썸네일(이미지 선택 시)과 삭제 및 닫기 아이콘 버튼을 배치하고 상세 영역 하단의 중복 삭제 섹션을 제외한다. 이미지 상세의 품질 섹션은 슬라이더를 제거하고 불투명도와 JPG 품질을 병렬 `UnitField`(`variant="underline"`)로 병렬 배치한 뒤 하단에 미리보기를 배치한다. 모바일 바텀 시트는 머리글 식별 요소와 하단 객체 삭제 섹션을 유지하고, 그립 상단 여백을 단일 컨테이너에서 관리해 음수 오프셋 클리핑과 세로 모드 과다 공백을 제거한다.
3. **단일 낙관적 문서 스토어와 일괄 트랜잭션 정산.** `entities/project`의 순수 문서 변이 적용(`mutations.ts`)과 `features/edit-project`의 단일 낙관적 스토어(`optimistic-store.ts`: `loadedDocument`, `committedRevision` 기반 커밋 대기열, 실시간 드래프트 레이어)를 `CanvasStage`, `Inspector`, 트레이의 단일 원천으로 공급한다. 모든 IndexedDB 저장은 커밋 `revision`을 반환하고, 배치와 메모를 함께 수정하는 씬 변경(`commitScene`)과 다중 삭제(`deleteObjects`)는 `app/composition/storage/document.ts`의 단일 `readwrite` 트랜잭션으로 통합해 조작 종료 되돌아감과 다중 재검증을 제거한다.
4. **문서 단위 에셋 수명 관리와 명령형 인터랙션 분리.** `useOriginal`은 문서의 `assets` 수명에 맞춰 디코딩 완료 이미지를 동기 반환해 그룹 전환이나 자르기 안내 전환 시 0프레임 무깜빡임을 유지한다. 드래그와 마키 프리뷰, 도착 링 애니메이션과 줌 배율 동기화는 외부 스토어 및 Konva 명령형 갱신으로 분리해 `pointermove`, 휠, 핀치 중 불필요한 React 전체 재렌더링과 stale `view` 덮어쓰기를 제거한다.
5. **단일 기하 원천과 메트릭 고정 마크다운 렌더링.** `entities/project`에 그룹 외곽 테두리 기준 뱃지 기하, `outsideBadgeRect` 최대 너비 상한, `truncateBadgeLabel`, 마크다운 토크나이저와 스타일 라인 레이아웃(`layoutStyledMemoLines`)을 통합한다. 편집 `<textarea>`, `MemoMarkdownMirror`와 조회 `MemoText` 모두 레이아웃 메트릭을 `font-weight: 400`으로 고정하고 `em` 비례 시각 굵기를 적용해 글리프 폭 차이에 따른 커서 어긋남을 제거한다.
6. **내보내기 2단계 갱신과 `BlobImage` 오프-DOM 원자적 교체.** 데스크톱 내보내기는 64 MiB 사전 검증과 실제 형식 미리보기 규칙을 보존하면서 `onChangeEnd`와 짧은 디바운스, Worker 디코딩 캐시, 비차단 진행 표시와 `isPending` 버튼 상태를 결합한다. `BlobImage`는 오프-DOM `decode()` 완료 후에만 표시 URL을 교체하고, 모바일 내보내기 `한도 상세` 전환은 `display: none` 대신 `visibility: hidden`과 `inert`로 스크롤 컨테이너 박스를 유지한다.

### 테스트 배치와 시나리오 기반 TDD 전략

기존 `apps/canvas/tests/` 구조를 유지해 파일 파편화를 방지한다. 단위, 모델, DOM, 브라우저 통합 시나리오는 기존 FSD 슬라이스 및 도메인 테스트 파일에 통합하고, `features/export-image` 컴포넌트 및 스타일 검증을 위해 `tests/integration/components/image-export.test.tsx` 1건만 신설한다(`features/export-image/ui/render-provider.tsx`를 작성해 `index.ts`에서 `RenderExportProvider`를 export하고 원시 Context는 `composition.ts`에 유지한다). 모든 신규 테스트는 아래 확정된 시나리오 목록에만 근거해 작성하며 무의미한 픽스처와 임의 식별자를 배제한다.

#### 신규 및 보강 검증 시나리오 목록

| 영역 | 검증 시나리오와 외부 관찰 기준 | 배치 대상 | 실행 계층 | TDD 적용 여부 |
| :--- | :--- | :--- | :--- | :--- |
| 디자인 토큰, 버튼 규격과 공용 컨트롤 | 다크 표면(`FieldError`, 비유효 `ColorPicker` HEX, `ImageQualityPreview` 실패 문구) WCAG 4.5:1 대비와 라이트 표면 `#9a283d` 유지, 데스크톱 `28~32px` 대 `48rem` 이하 뷰포트(`pointer: fine`) `44×44px` 전환, `ColorPicker` 무채색(S=0/V=0) Hue 보존과 프리셋 스와치 `onChange`/`onChangeEnd` 호출, `ImageOpacity`와 `ImageQuality` 하단 테두리 전용 및 사방 outline 부재, `FieldError` 비표시 시 여백 미점유 | `tests/integration/components/shared-controls.test.tsx`, `detail-panels-and-memo.test.tsx`, `tests/integration/browser/inspector.test.ts` | `components`, `browser` | `ColorPicker` 무채색 Hue, 품질 입력 outline, `FieldError` 미점유, 다크 대비와 반응형 규격 TDD 적용 |
| 상세 패널 헤더, 삭제 UI, 테두리, 품질과 모바일 시트 | 데스크톱 이미지 상세 최상단 `28×28px` 썸네일(파일명 부재)과 머리글 삭제 및 닫기 버튼 시각 정합, 데스크톱 상세 영역 하단 중복 삭제 섹션 부재, 모바일 머리글 식별 요소와 하단 삭제 섹션 유지, 품질 섹션 병렬 숫자 입력(`불투명도 %`, `JPG 품질 %`, 슬라이더 부재)과 하단 미리보기 즉시 반영, `useBorder` 활성화/굵기/색상 동시 수정 병합과 실패 롤백, `useImageQuality` 지연 없는 즉시 미리보기 반영과 실패 복구, `MobileSheet` `touchcancel` 복구 중 종료 요청 수락과 렌더 경고 부재, 모바일 세로/가로 시트 상단 클리핑 및 과다 여백 제거와 기본 높이 스크롤 영역 탐색 | `tests/integration/dom/color-edit.test.tsx`, `tests/integration/components/detail-panels-and-memo.test.tsx`, `shared-controls.test.tsx`, `tests/integration/browser/inspector.test.ts`, `export.test.ts`, `project-list.test.ts` | `dom`, `components`, `browser` | `useBorder` 동시 수정 및 롤백, `useImageQuality` 즉시 반영, 품질 병렬 숫자 입력 전환, `MobileSheet` 복구 중 종료, 기기별 삭제 UI 분기 TDD 적용 |
| 데스크톱 트레이 배치와 뷰포트 보정 | 객체 중앙 하단 기본 배치, 우측 상세 패널 표시 시 회피와 해제 시 복귀, 하단 공간 부족 시 대상과 뱃지 위 상단 배치, 상하 모두 부족 시 안전 영역 클램프, 트레이별 실제 너비 기반 좌우 클램프, 줌과 팬 변환 반영, 선택 첫 프레임 점프 부재와 상세 패널 토글 및 재렌더 후 위치 유지 | `tests/unit/widgets-editor-canvas/tray-position.test.ts` (신설), `tests/integration/browser/inspector.test.ts` | `unit`, `browser` | 순수 트레이 기하 계산 전체 TDD 적용 |
| 낙관적 편집, 무깜빡임과 명령형 렌더링 | 순수 문서 투영(단일/일괄 이동, 리사이즈, 자르기, 그룹, 메모, 붙여넣기, 일괄 삭제 순번 재부여), `committedRevision` 정산과 지연 응답 비덮어쓰기 및 실패 개별 롤백, 다중 탭 필드 단위 병합, `pointerUp` 커밋 우선 정산과 마키 동일 선택 억제, `cameraStore` scale 구독과 `listenForPinch` 선초기화, 마운트 중복 `revalidate()` 제거와 다중 탭/복귀 동기화 유지, 조작 종료 및 라벨/테두리/연속 Nudge 무되돌아감, Color Picker 드래그 실시간 캔버스 반영, 그룹 생성/해제 시 이미지 공백 프레임 부재, 휠/핀치 중 조절점과 1px 테두리 동기화 및 도착 링 줌/팬 안정성, 드래그 중 불필요 재렌더링과 `find("Image")` 탐색 억제 | `tests/unit/entities-project/`, `tests/unit/features-edit-project/`, `tests/unit/widgets-editor-canvas/`, `tests/integration/model/`, `tests/integration/browser/resize.test.ts`, `inspector.test.ts` | `unit`, `model`, `browser` | 문서 투영, 커밋 정산, 상태 머신 정산 순서, `cameraStore` scale, `listenForPinch` 선초기화, 낙관적 스토어 비동기 경합 TDD 적용 |
| 그룹 뱃지, 마크다운 메모, IME와 다중 선택 | 그룹 테두리 `1~10px` 바깥 확장 기준 뱃지 비겹침, `outsideBadgeRect` 최대 너비 상한과 `truncateBadgeLabel` 말줄임(`…`)의 캔버스/히트 테스트/PNG/JPG/SVG 일치, 그룹 삭제 후 `group.order` 일관성, `layoutStyledMemoLines` 토큰 분할과 누적 X 좌표, 편집 `<textarea>`와 미러의 `#`/`**` 줄바꿈 및 커서 좌표 일치, 조회 모드 마크다운 스타일 렌더링, 한글 IME 조합 중 캔버스 클릭 시 글자 무유실과 `UnsavedMemos` 미표시, 스크롤된 메모의 `observeMemoCaret` Y 좌표 정확도와 `useMemoViewportOffset` 리셋 방지, `OverlayScrollArea` 썸 드래그 동기화, 비-macOS `Ctrl+클릭`/`Ctrl+드래그`와 macOS `Control+클릭` 보존, 플로팅 트레이 포커스 시 `Delete`/`Backspace` 삭제와 입력란/모달 보호, 미저장 메모 즉시 복사 반영 | `tests/unit/entities-project/z-order-and-border.test.ts`, `memo-lines.test.ts`, `tests/unit/features-export-image/request.test.ts`, `tests/unit/widgets-editor-canvas/marquee-hit-test.test.ts`, `interaction-machine.test.ts`, `tests/integration/dom/`, `tests/integration/components/detail-panels-and-memo.test.tsx`, `tests/integration/browser/inspector.test.ts`, `export.test.ts` | `unit`, `dom`, `components`, `browser` | 그룹 뱃지 기하 및 말줄임, 스타일 라인 레이아웃, 플랫폼별 다중 선택, 삭제 키 가드, 실시간 메모 복사, IME 커밋, `observeMemoCaret` 스크롤 보정, `useMemoViewportOffset` 유지 TDD 적용 |
| 내보내기, 프로젝트 목록과 아카이브 UX | PNG/SVG 요청에서 JPG 품질 의존성 분리, 데스크톱 품질 슬라이더 드래그 중 중복 전체 해상도 렌더링 억제와 `이미지 저장` 진행 표시, 64 MiB 초과 차단과 정상 복귀 동기화, `.export-preview-icon` hover/press 불투명 배경 유지, `내보내기` 버튼 대기 중 진행 아이콘과 중복 클릭 차단, `.choice-popover` Portal 토큰 일관성, `BlobImage` 오프-DOM `decode()` 무공백 교체와 오류 전환, 모바일 파일 메뉴 첫 프레임 표시, 모바일 `한도 상세` 복귀 시 스크롤 위치(`scrollTop`)와 초점 보존 | `tests/unit/features-export-image/request.test.ts`, `tests/integration/components/image-export.test.tsx` (신설), `project-filter.test.tsx`, `shared-controls.test.tsx`, `tests/integration/browser/export.test.ts`, `mobile-export.test.ts`, `project-list.test.ts` | `unit`, `components`, `browser` | 요청 분기, 드래그 중복 렌더 억제, 불투명 hover 배경, Portal 토큰, `BlobImage` 무공백 교체, 모바일 메뉴 첫 프레임, `한도 상세` 스크롤 보존 TDD 적용 |

### 1. 디자인 토큰 단일화, 기기별 버튼 규격과 공용 UI 컨트롤 정합

**선행 조건.** 없음.

**파일 변경 계획.**

- **생성.** 없음.
- **수정.**
  - `apps/canvas/src/shared/styles/index.css`: Noir Studio 다크 토큰과 라이트 토큰 통일, `--on-accent-ink`, `--detail-error`, `--detail-preview-surface` 추가, `.dark-detail-surface` 스코프의 `--error`, `--inspector-*`, `--field-line`, `--preview-mat` 오버라이드 완결, 저특이도 `:where(button)` 전역 UA 초기화 추가, 포인터 규격(`--control-pointer: 30px`, `--control-pointer-compact: 28px`, `--optical-icon-gap: 6px`)과 3조건 모바일 미디어 쿼리 통일.
  - `apps/canvas/src/shared/ui/{checkbox.css,color-picker.css,toggle-button-group.css,unit-field.css,number-input.css,radio-choices.css,popover.css}`: 3조건 모바일 미디어 쿼리 통일, `color-picker-hex-input`과 `color-picker-hue-track` `44px` 터치 규격 확장, `.color-picker-swatch-item` 테두리 리셋, 다크 팝오버 오류 토큰 바인딩, `unit-field.css` 사방 outline을 `framed` 변형으로 한정.
  - `apps/canvas/src/shared/ui/color-picker.tsx`: 무채색(S=0 또는 V=0) HSB 변환 시 기존 Hue 보존 및 프리셋 스와치 선택 시 `onChange`/`onChangeEnd`와 내부 상태 일관 호출.
  - `apps/canvas/src/features/export-image/ui/image-quality-preview.css`: 다크 상세 표면 연동 매트 배경, 직각 모서리와 어두운 테두리 적용.
  - `apps/canvas/src/features/edit-project/ui/{color-disclosure.css,detail-panels.css,border-fields.css,image-size.css,project-title.css}` 및 `apps/canvas/src/features/project-archive/project-download.css`: 3조건 모바일 미디어 쿼리, `--optical-icon-gap` 통일, 트레이 선택 전경색 `--on-accent-ink` 교정, `var(--error)` 단일 참조, 데스크톱 `28~30px` 및 모바일 `44px` 버튼 규격 통일.
  - `apps/canvas/src/widgets/editor-canvas/ui/editor.css`: 상단 `:root`와 `.editor-page`의 구 자주빛 덮어쓰기 제거, 글래스 HUD(`backdrop-filter`, 테두리) 적용, 헤더/도크/줌 버튼 데스크톱 포인터 규격(`30px`)과 뒤로가기 및 내보내기 광학 여백 보정.
- **삭제.** 없음.

**TDD 여부 및 검증 기준.**

- TDD 적용: `shared-controls.test.tsx`에서 `ColorPicker` 무채색 Hue 보존, 프리셋 스와치 이벤트 호출, 다크/라이트 표면 오류 대비와 `max-width: 48rem` 반응형 `44px` 전환 시나리오를 먼저 실패 확인(Red)한 뒤 수정(Green)한다.
- `canvas:lint`, `canvas:typecheck`, `canvas:test:components`, `canvas:test:browser` 통과 및 구 자주빛 토큰(`#3a303b`, `#27232b`)과 밝은 매트(`#efe5df`) 잔존 0건을 확인한다.

### 2. 상세 패널 최상단 복구, 품질 병렬 숫자 입력 전환, 기기별 삭제 UI 분리와 모바일 바텀 시트 안정화

**선행 조건.** 절차 1 완료.

**파일 변경 계획.**

- **생성.**
  - `apps/canvas/src/features/edit-project/model/use-border.ts`: 테두리 `enabled`, `width`, `color`의 단일 낙관적 상태, 동시 수정 병합, 요청 토큰 기반 실패 롤백과 오류 상태 관리(`useBorder`).
- **수정.**
  - `apps/canvas/src/shared/ui/{mobile-sheet.tsx,mobile-sheet.css}`: 렌더 중 `setImmediate(false)`를 `useLayoutEffect`로 이관, `changeOpen(false)`의 `recovering` 차단 해제 및 복구 취소 정리, 그립 상단 패딩 책임 단일화.
  - `apps/canvas/src/features/edit-project/model/{use-image-quality.ts,use-image-dimensions.ts}`: `useImageQuality`의 120ms 스로틀 제거 및 즉시 미리보기 반환, `useImageDimensions`의 미사용 배치 비율 상태와 상수 제거.
  - `apps/canvas/src/features/edit-project/ui/{border-fields.tsx,image-opacity.tsx,field-error.tsx,field-error.css,image-detail.tsx,group-detail.tsx,memo-detail.tsx,detail-panels.css}` 및 `apps/canvas/src/features/edit-project/index.ts`: `useBorder` 적용, `ImageOpacity`에서 슬라이더를 제거하고 레이블 상단 배치 `UnitField`(`variant="underline"`, `%` 단위 내장)로 전환, `ImageDetail` 품질 섹션을 불투명도와 JPG 품질 병렬 숫자 입력과 하단 미리보기 배치로 재구성, `FieldError` 비표시 시 미렌더링 및 숨김 높이 예약 제거, 상세 영역 하단의 객체 삭제 섹션을 모바일 전용으로 분기.
  - `apps/canvas/src/widgets/editor-canvas/ui/{inspector.tsx,image-quality.tsx,editor.css}`: `InspectorHeading`에 이미지 선택 시 `28×28px` `ImageThumbnail`(파일명 미표시)과 모바일 그룹/메모 제목 및 데스크톱 우측 삭제와 닫기 버튼 배치, `ImageQuality`에서 슬라이더를 제거하고 레이블 상단 배치 `UnitField`(`variant="underline"`, `%` 단위 내장)와 하단 `ImageQualityPreview`로 전환, `.editor-inspector-close`/`.editor-inspector-action` 버튼 스타일 완결, 모바일 세로 모드 `--sheet-handle-size` 과다 공백과 `.editor-inspector-viewport` `-8px` 음수 오프셋 제거, 기본 높이(`55dvh`) 가시 높이 및 시트 스크롤 정합, 미사용 `.editor-selection`과 구 슬라이더 스타일 정리.
- **삭제.** 없음.

**TDD 여부 및 검증 기준.**

- TDD 적용: `useBorder` 동시 수정과 실패 롤백(`test:dom`), `useImageQuality` 즉시 미리보기(`test:dom`), 품질 병렬 숫자 입력(슬라이더 부재, 하단 테두리 전용, 사방 outline 부재)과 `FieldError` 비점유(`test:components`), `MobileSheet` 복구 중 종료(`test:components`), 데스크톱 대 모바일 삭제 UI 분기(`test:components`)를 Red -> Green -> Refactor로 검증한다. 기존 `detail-panels-and-memo.test.tsx`, `export.test.ts`, `project-list.test.ts`의 이미지 품질과 불투명도 조작은 병렬 숫자 입력 기준으로 정합화한다.
- `canvas:lint`, `canvas:typecheck`, `canvas:test:unit`, `canvas:test:dom`, `canvas:test:components`, `canvas:test:browser` 통과 및 데스크톱/모바일 이미지 상세 최상단 썸네일과 닫기 버튼, 품질 병렬 숫자 입력 정상 표시를 확인한다.

### 3. 데스크톱 트레이 순수 배치 계산, 뷰포트 보정과 첫 프레임 점프 제거

**선행 조건.** 절차 2 완료.

**파일 변경 계획.**

- **생성.**
  - `apps/canvas/src/widgets/editor-canvas/model/tray-position.ts`: 대상 본체와 상단 뱃지/하단 테두리 영역, 카메라 뷰포트, 실제 트레이 크기와 장애물(상단 헤더, 하단 도크, 우측 상세 패널)을 입력으로 안전 영역 산출, 좌우 실제 너비 클램프, 하단 부족 시 상단 배치를 계산하는 순수 함수 모듈.
  - `apps/canvas/tests/unit/widgets-editor-canvas/tray-position.test.ts`: 순수 트레이 배치 시나리오 단위 테스트.
- **수정.**
  - `apps/canvas/src/shared/input/track-bounds.ts`: `placementAttributes`에 `"data-open"` 추가.
  - `apps/canvas/src/widgets/editor-canvas/model/camera-store.ts`: `viewportYOffset`이 반영된 유효 뷰포트 동기 조회 메서드 추가.
  - `apps/canvas/src/widgets/editor-canvas/index.ts`: `tray-position.ts` 순수 함수와 타입 export.
  - `apps/canvas/src/widgets/editor-canvas/ui/{canvas-stage.tsx,editor.css}`: 트레이 호스트의 JSX 인라인 `left`/`top` 제거, 좌상단 정수 좌표 배치 전환, `useLayoutEffect` + 트레이 `observeSize` + 장애물 `observeElementBounds` + `cameraStore.bindOverlaySync` 단일 구독 바인딩.
- **삭제.** 없음.

**TDD 여부 및 검증 기준.**

- TDD 적용: `tray-position.test.ts`의 7개 순수 배치 시나리오(기본 하단, 우측 패널 회피/복귀, 하단 부족 상단 배치, 극단 뷰포트 클램프, 트레이별 실제 폭, 줌/팬 변환)를 먼저 작성(Red)한 뒤 구현(Green)한다.
- `canvas:lint`, `canvas:typecheck`, `canvas:test:unit`, `canvas:test:browser` 통과 및 트레이 선택 첫 프레임 점프, 상세 패널 가림, 하단 이미지 가림이 0건임을 확인한다.

### 4. 단일 낙관적 편집 아키텍처, 이미지 무깜빡임 캐시와 프레임당 재렌더링 제거

**선행 조건.** 절차 3 완료.

**파일 변경 계획.**

- **생성.**
  - `apps/canvas/src/entities/project/model/mutations.ts`: 배치, 그룹, 메모, 일괄 삭제와 순번 재계산의 순수 문서 변이 적용 규칙.
  - `apps/canvas/src/features/edit-project/model/pending-mutations.ts`: `committedRevision` 기반 커밋 대기열 정산과 개별 실패 롤백 규칙.
  - `apps/canvas/src/features/edit-project/model/optimistic-store.ts`: `loadedDocument`, `pendingMutations`, `transientDrafts`를 결합한 단일 낙관적 스토어.
  - `apps/canvas/src/widgets/editor-canvas/model/preview-store.ts`: 드래그, 크기 조절, 자르기, 마키 프리뷰 외부 스토어.
- **수정.**
  - `apps/canvas/src/entities/project/index.ts`: 순수 문서 변이 적용 함수와 패치 타입 export.
  - `apps/canvas/src/shared/input/wheel-zoom.ts`: `listenForPinch` 마운트 시 `trackBounds` 선초기화와 외부 영역 치수 reader 주입 수용.
  - `apps/canvas/src/app/composition/storage/{commit-edit.ts,placement-storage.ts,group-storage.ts,memo-storage.ts,document.ts,project-editor-provider.tsx}`: 모든 저장 메서드의 `revision` 반환, 사전 생성 ID 수용, `document.ts`에 `commitScene`과 `deleteObjects` 단일 `readwrite` 트랜잭션 통합.
  - `apps/canvas/src/app/router/use-project-revalidation.ts`: 초기 마운트 무조건 중복 `revalidate()` 제거(BroadcastChannel 변경 메시지와 백그라운드 복귀 동기화 유지).
  - `apps/canvas/src/features/edit-project/{operations.ts,composition.ts,index.ts}` 및 `model/{use-edit-writes.ts,use-placement-editing.ts,use-image-dimensions.ts,use-color-edit.ts,use-numeric-edit.ts}` 및 상세/트레이 UI: 단일 낙관적 스토어와 실시간 Color Picker 드래프트 연동, 입력 확정 시 draft 조기 폐기 제거, 연속 저장 재검증 병합.
  - `apps/canvas/src/widgets/editor-canvas/model/{use-original.ts,camera-store.ts,interaction-machine.ts,photo-paint.ts}`: 문서 `assets` 단위 수명 관리와 디코딩 완료 이미지 동기 반환, `cameraStore` scale 구독 단일화, `pointerUp` 커밋 우선 정산과 마키 동일 선택 억제, `photo-paint.ts` 등록 기반 레지스트리와 월드 좌표 오클루전 캐시.
  - `apps/canvas/src/widgets/editor-canvas/ui/{editor.tsx,canvas-stage.tsx,interaction-layer.tsx,resize-handle.tsx,overlay-layer.tsx,canvas-asset.tsx,canvas-group.tsx,canvas-memo.tsx}`: `effectiveDocument` 단일 원천 참조, `deleteObjects` 및 일괄 Nudge 적용, `preview-store.ts` 기반 `pointermove` 전체 재렌더링과 `bindOverlaySync` 재구독 제거, `OverlayLayer` `view` prop 제거 및 Konva `rAF` 명령형 애니메이션, 휠/핀치 `handleScale` 실시간 동기화.
- **삭제.**
  - `apps/canvas/src/features/edit-project/model/{pending-geometry.ts,use-pending-geometry.tsx}` (단일 낙관적 문서 스토어 통합 완료 후 제거).

**TDD 여부 및 검증 기준.**

- TDD 적용: 순수 문서 투영(`test:unit`), 커밋 대기열 정산 및 다중 탭 필드 병합(`test:unit`), 상태 머신 `pointerUp` 정산 순서 및 마키 동등성(`test:unit`), `cameraStore` scale 구독 및 `listenForPinch` 선초기화(`test:unit`/`test:model`), 지연 스토리지 낙관적 스토어 경합 및 마운트 중복 재검증 제거(`test:model`)를 Red -> Green -> Refactor로 검증한다.
- `canvas:lint`, `canvas:typecheck`, `canvas:test:unit`, `canvas:test:model`, `canvas:test:dom`, `canvas:test:components`, `canvas:test:browser` 통과 및 조작 종료 snap-back, 그룹 전환 이미지 공백, Color Picker 지연, 도착 링 줌 점프 0건을 확인한다.

### 5. 그룹 뱃지 단일 기하, 마크다운 메모 정합과 다중 선택 및 삭제 확장

**선행 조건.** 절차 4 완료.

**파일 변경 계획.**

- **생성.**
  - `apps/canvas/src/entities/project/model/memo-markdown.ts` (`features/edit-project/model/memo-markdown.ts` 이관).
- **수정.**
  - `apps/canvas/src/entities/project/model/{border-geometry.ts,memo-lines.ts}` 및 `apps/canvas/src/entities/project/index.ts`: 그룹 외곽 테두리 기준 단일 뱃지 기하 함수, `outsideBadgeRect` 최대 너비 상한, `truncateBadgeLabel`, `layoutStyledMemoLines` 추가 및 export.
  - `apps/canvas/src/features/edit-project/{index.ts,model/use-memo-session.ts,model/memo-input.ts,ui/memo-field.tsx,ui/memo-field.css,ui/memo-markdown-mirror.tsx,ui/memo-caret.ts}`: `memo-markdown` 참조 전환, `readLiveMemoBodies` 실시간 메모 텍스트 병합, IME 조합 중 캔버스 클릭 시 `blur`/`compositionend` 경유 커밋과 `dispose()` 안전 커밋, `heading`/`strong`의 `font-weight: 400` 고정 및 `em` 비례 `text-shadow` 굵기 표현, `.overlay-scroll-viewport` 스크롤 기반 캐럿 보정.
  - `apps/canvas/src/shared/ui/overlay-scroll-area.tsx`: 썸 드래그 중 산술 계산과 `rAF` 배칭으로 동기 DOM 조회 및 중복 `handleScroll` 재측정 제거.
  - `apps/canvas/src/features/export-image/model/{request.ts,render.ts,memo-layout.ts,export-selection-state.ts}`: 단일 그룹 기하 함수와 `group.order` 적용, PNG/JPG/SVG 뱃지 `truncateBadgeLabel` 말줄임 적용, 썸네일 메모 스타일 레이아웃 연계.
  - `apps/canvas/src/widgets/editor-canvas/model/{hit-test.ts,interaction-machine.ts,use-memo-viewport.ts}`: 단일 그룹 기하 및 `group.order` 일치, `PointerInput` `ctrlKey`와 플랫폼별 다중 선택 분기(macOS `Control+클릭` 보존), `useMemoViewportOffset` `ref` 기반 불필요 리셋 방지.
  - `apps/canvas/src/widgets/editor-canvas/ui/{canvas-group.tsx,canvas-asset.tsx,memo-text.tsx,canvas-stage.tsx,canvas-keys.tsx,inspector.tsx,editor.tsx}`: `group.order` 일원화, 조회 모드 `MemoText` 마크다운 스타일 및 400 메트릭 기반 굵기 렌더링, `ctrlKey` 전달, IME 조합 중 즉시 언마운트 제거, 비입력/비모달 루트 `Delete`/`Backspace` 실행 통합, `copySelection`의 `readLiveMemoBodies` 사용.
- **삭제.**
  - `apps/canvas/src/features/edit-project/model/memo-markdown.ts` (`entities/project` 이관 후 원본 삭제).

**TDD 여부 및 검증 기준.**

- TDD 적용: 그룹 뱃지 외곽 기하 및 말줄임(`test:unit`), `layoutStyledMemoLines`(`test:unit`), `exportGroups` `group.order` 및 외곽 기하(`test:unit`), 플랫폼별 다중 선택 및 삭제 키 가드(`test:unit`), 실시간 메모 복사 및 IME `dispose()` 커밋(`test:unit`), `useMemoViewportOffset` 리셋 방지(`test:dom`), `MemoField` 커서 위치 일치 및 `observeMemoCaret` 스크롤 보정(`test:components`), 한글 IME 조합 중 캔버스 클릭 무유실(`test:browser`)을 Red -> Green -> Refactor로 검증한다.
- `canvas:lint`, `canvas:typecheck`, `canvas:test:unit`, `canvas:test:model`, `canvas:test:dom`, `canvas:test:components`, `canvas:test:browser` 통과를 확인한다.

### 6. 내보내기, 프로젝트 목록과 아카이브 UX 개선과 전체 교차 검증

**선행 조건.** 절차 5 완료.

**파일 변경 계획.**

- **생성.**
  - `apps/canvas/src/features/export-image/ui/render-provider.tsx`: 원시 `RenderExportContext`를 감싸 `index.ts`로 export하는 `RenderExportProvider` 컴포넌트.
  - `apps/canvas/tests/integration/components/image-export.test.tsx`: 데스크톱 내보내기 품질 드래그 중복 렌더 억제, 진행 표시, 용량 한도 동기화, `.export-preview-icon` 불투명 hover 배경 검증 컴포넌트 테스트.
- **수정.**
  - `apps/canvas/src/shared/styles/index.css`: 공용 라이트 패널 토큰(`--panel-surface`, `--panel-ink`, `--panel-muted`, `--panel-hover`, `--panel-focus`, `--panel-shadow`) 정리 및 `.choice-popover` Portal 스타일 명시.
  - `apps/canvas/src/shared/ui/{blob-image.tsx,choice.tsx}`: `BlobImage` 오프-DOM `decode()` 완료 후 원자적 URL 교체(이전 URL 해제 레이스 방지 유지), `Choice` 표면 토큰 정합.
  - `apps/canvas/src/features/export-image/{index.ts,model/use-export-session.ts,model/use-preview.ts,model/request.ts,ui/image-export.tsx,ui/export-preview.tsx,ui/export-preview.css,ui/export-scroll.tsx,ui/image-export.css,ui/export-bottom-sheet.css}` 및 `apps/canvas/src/app/composition/export/prepare-export.ts`: `RenderExportProvider` export, PNG/SVG 품질 의존성 분리, 데스크톱 `onChangeEnd` + 짧은 디바운스 + Worker 이미지 디코딩 캐시 + `이미지 저장` `isPending` 및 기존 미리보기 위 비차단 진행 표시, `toggleExport` 중복 가드, `.export-preview-icon` 불투명 hover/press 배경, `image-export.css` 토큰 통일, 모바일 `ExportScroll` `visibility: hidden` + `inert` + `preventScroll: true`로 `한도 상세` 복귀 시 `scrollTop` 보존.
  - `apps/canvas/src/widgets/editor-canvas/ui/{editor.tsx,editor.css}`: `ImageExportTrigger`의 `pending` 진행 아이콘 표시와 강조 배경 유지.
  - `apps/canvas/src/features/project-archive/use-file-menu-position.ts`: 앵커 선행 추적과 `useLayoutEffect` 즉시 위치 계산으로 1프레임 지연 완화.
- **삭제.** 없음.

**TDD 여부 및 검증 기준.**

- TDD 적용: PNG/SVG 품질 의존성 분리(`test:unit`), 데스크톱 내보내기 드래그 중복 렌더 억제, 진행 표시, 불투명 hover 배경, `.choice-popover` Portal 토큰, `BlobImage` 무공백 교체(`test:components`), `내보내기` 버튼 대기 피드백, 모바일 파일 메뉴 첫 프레임 표시, 모바일 `한도 상세` 스크롤 보존(`test:browser`)을 Red -> Green -> Refactor로 검증한다.
- 최종 완료 판정: `canvas:lint`(경고 0건), `canvas:typecheck`, `canvas:build`와 6개 독립 테스트 엔드포인트(`canvas:test:unit`, `canvas:test:model`, `canvas:test:dom`, `canvas:test:components`, `canvas:test:browser`, `canvas:test:e2e`)가 각각 단독 실행으로 모두 통과함을 확인하고, 이 계획의 진행 상태를 갱신한다.

## 테스트 환경 체계화와 구현 비의존 전환

`apps/canvas`의 테스트 실행 구조를 단일 러너 및 단일 책임 엔드포인트로 재구성하고, FSD 공개 진입점(`index.ts`) 기반 배치와 197개 시나리오 중심의 TDD 검증 체계로 전환한다. 기준 요구사항은 [테스트 코드](requirements.md#테스트-코드), [테스트 환경](requirements.md#테스트-환경)과 [구현 전 정적 검사](requirements.md#구현-전-정적-검사)다.

**진행 상태.** 절차 1~6을 모두 완료했다(`canvas:lint` 경고 0건, `canvas:typecheck`, `canvas:build`, 단위 114건, 모델 18건, DOM 3건, 컴포넌트 10건, 브라우저 통합 124건, 크로스 브라우저 E2E 6건 총 275건 전수 통과).

### 확정된 설계 결정

1. **테스트 스크립트 전면 재구성.** 기존 혼합 실행 스크립트 `test` (`vitest run && playwright test`), `test:integration` (`vitest ... && playwright ...`) 및 루트 `canvas:test`, `canvas:test:integration`을 완전히 제거한다. 실행 환경별 독립 설정 파일과 단일 책임 엔드포인트(`test:unit`, `test:model`, `test:dom`, `test:components`, `test:browser`, `test:e2e` 및 로컬 watch/UI)만 유지한다.
2. **모든 테스트의 `index.ts` 단일 참조 강제.** `tests/**`의 모든 테스트 파일은 슬라이스의 공개 진입점(`index.ts` 및 `shared/styles/index.css`)만 참조한다. `export *` 대신 필요한 도메인 함수와 타입만 `index.ts`에서 명시적으로 export하며, `eslint.config.mjs`의 `boundaries/dependencies`를 `tests/**`까지 확장해 내부 파일 직접 import를 정적 검사에서 차단한다.

### 원하는 결과와 유지할 제약

- **원하는 결과.**
  - Vitest와 Playwright를 혼합 실행하지 않으며, 서로 다른 테스트 스위트를 `&&`로 직렬 결합하지 않는다.
  - `package.json`의 테스트 엔드포인트에서 `--project` 수동 나열, 특정 인자 누적과 `'e2e-*'`, `'components*'` 같은 와일드카드 하드코딩을 0건으로 제거한다.
  - 테스트 실행에 필요한 모든 엔드포인트(단위, 모델 통합, DOM 통합, 컴포넌트 브라우저, Playwright 브라우저 통합, 크로스 브라우저 E2E, 로컬 watch와 UI 모드)를 사전에 정의한다.
  - 요구사항에 명시된 기능, UI와 UX 요소를 197개 시나리오로 고정하고, 시나리오 목록에 근거한 테스트만 유지해 무의미한 픽스처와 구현 내부 의존 테스트를 제거한다.
  - CI 전용 재시도와 `forbidOnly`, 고정 로케일과 타임존, `pageerror` 및 미처리 콘솔 오류 자동 감시, 절대 경로 `setupFiles`를 적용한다.
- **유지할 제약.**
  - 요구사항에 명시된 모든 기능, UI와 UX 요소(이미지 배치, 뱃지, 테두리, 그룹, 다중 선택, 복사 붙여넣기, 독립 마크다운 메모, Color Picker, 객체별 상세 UI, 트레이, 모바일 바텀 시트, 메모 제외 내보내기, 썸네일 분리, IndexedDB v1~v5 업그레이드, ZIP v1~v3 호환, 다중 탭 동기화, 오류 복구, 토스트, 크로스 브라우저 E2E)를 누락 없이 검증한다.
  - `apps/canvas/vite.config.mjs`의 고정 로컬 포트(`5173`, `strictPort: true`) 규칙을 유지한다.
  - 운영 UI에 테스트 전용 식별자 속성, 테스트 전용 Props 또는 테스트 분기를 추가하지 않는다.
  - 서비스 코드, 테스트 코드와 계획서에 임의의 식별자(시나리오 번호, 약어 코드 등)를 사용하지 않는다. 테스트 제목, 모듈명과 시나리오 설명이 주석이나 임의 번호 없이 검증 대상을 스스로 설명하도록 작성한다.
  - 모든 파일명은 `kebab-case`를 준수하고, 작동에 필수적인 JSDoc 외 코드 주석은 작성하지 않는다.

### 적용할 테스트 환경 디자인 패턴

1. **설정 조합 팩토리 패턴 (`mergeConfig`와 `createPlaywrightConfig`).** Vitest는 공용 베이스(`vitest.shared.ts`)와 용도별 독립 설정 파일(`vitest.unit.config.ts`, `vitest.model.config.ts`, `vitest.dom.config.ts`, `vitest.components.config.ts`)로 분리하고, Playwright는 공용 팩토리(`playwright.shared.ts`)와 용도별 설정 파일(`playwright.browser.config.ts`, `playwright.e2e.config.ts`)로 분리한다. 각 엔드포인트는 `-c <config>` 단일 인자만 전달한다.
2. **Playwright Custom Fixture와 App Harness 패턴 (`test.extend`).** `pageerror`와 미처리 콘솔 오류 자동 감지, `baseURL` 기반 세션 진입, WebKit 지속 컨텍스트 옵션 일관성, 접근성 역할과 이름 기반 UI 조작 및 중복 유틸리티(PNG 생성과 업로드, 캔버스 색상 좌표 탐색, ZIP 다운로드와 매니페스트 검증, 애니메이션 프레임 대기, 색상 입력과 뷰포트 표시 확인)를 `tests/support/playwright/`로 수렴한다.
3. **Ports & Adapters 주입과 FSD 공개 진입점 패턴.** 단위, 모델, DOM, 컴포넌트 테스트는 슬라이스의 공개 진입점(`index.ts`)과 공용 인터페이스를 통해서만 호출하고, 저장소와 워커 연동은 동일 인터페이스의 테스트 공급자로 검증해 운영 코드에 테스트 분기가 유입되지 않도록 격리한다.
4. **Test Data Builder와 시드 팩토리 패턴.** 도메인 불변식을 만족하는 최소 유효 객체 빌더(`tests/support/project-document.ts`)와 IndexedDB v1~v5 시드 팩토리(`tests/support/playwright/indexeddb-seed.ts`)를 제공해 시나리오에 필요한 속성만 지정한다.
5. **결정적 실행 환경과 정적 가드 패턴.** `TZ`, `locale`, `forbidOnly`, CI 전용 `retries`, 고정 `outputDir`, 절대 경로 `setupFiles`, `tests/` 대상 ESLint 규칙을 적용한다.

### FSD 기반 테스트 배치 구조와 `index.ts` 공개 export 구성

FSD 공식 문서의 Public API 원칙에 따라 슬라이스 인접 배치(`src/**/__tests__`)는 `eslint.config.mjs`의 동일 슬라이스 `internal` 허용 규칙 때문에 `index.ts` 우회를 허용하고, `src/` 내부 파일 1:1 미러링은 테스트 파일 파편화를 유발한다. 이에 따라 `src/` 외부의 `apps/canvas/tests/`를 외부 소비자로 유지하고, 1차 분류는 실행 환경으로, 2차 분류(`tests/unit/`)는 FSD 슬라이스 공개 인터페이스 단위로 통합한다.

- **디렉터리 배치.**
  - `apps/canvas/tests/support/`: 공용 도메인 빌더(`project-document.ts`)와 `playwright/` 하위의 Custom Fixture, App Harness, 에셋/캔버스/다운로드/타이밍/시드 헬퍼(테스트 실행 대상에서 제외).
  - `apps/canvas/tests/unit/`: 슬라이스 공개 인터페이스 단위 통합 디렉터리(`entities-project/`, `features-edit-project/`, `features-export-image/`, `widgets-editor-canvas/`, `shared/`).
  - `apps/canvas/tests/integration/model/`: 2개 이상 슬라이스의 순수 모델 조합 검증(아카이브 v1~v3, 업로드, 내보내기 및 썸네일 분기).
  - `apps/canvas/tests/integration/dom/`: jsdom 기반 DOM 입력, IME 조합, 폼 오류 복구 검증.
  - `apps/canvas/tests/integration/components/`: Vitest Browser Mode(Chromium) 기반 실브라우저 스타일, 포커스, 스크롤, 공용 컨트롤, 마크다운 미러 검증.
  - `apps/canvas/tests/integration/browser/`: Playwright(Chromium 운영 빌드) 기반 IndexedDB, Worker, Konva, 다중 탭, 모바일 시트, 내보내기 통합 검증.
  - `apps/canvas/tests/e2e/`: Playwright(Chromium, Firefox, WebKit) 기반 크로스 브라우저 종단 편집 및 파일 왕복 검증.
- **`index.ts` 명시적 export 대상 (`export *` 금지).**
  - `entities/project/index.ts`, `shared/ui/index.ts`: 추가 export 불필요(대상 심볼 전체 기존 export 유지, 기존 7개 테스트 파일의 import 경로만 단일화).
  - `features/edit-project/index.ts`: `queueGeometry`, `settleGeometry`, `visibleGeometry`, `type PendingGeometry`, `uploadImages`, 제목 저장용 테스트 공급자(또는 `SaveProjectTitleContext` 공개 진입점).
  - `features/export-image/index.ts`: `resizePanelWidth`, `exportRequestFormat`, `exportGroups`, `exportImages`, `exportStandaloneMemos`, `requestBounds`, `thumbnailRequest`, `resizeSelection`, `selectionInBounds`, `exportContentKey`, `selectionForContent`, `updateExportSelection`.
  - `features/project-archive/index.ts`: `buildManifest`, `format`, `version`, `parseManifest`, `UnsupportedArchiveVersion`, `restoreDocument`.
  - `widgets/editor-canvas/index.ts`: `createInteractionMachine`, `desktopDragSlop`, `touchDragSlop`, `touchLongPressMs`, `hitTestMarquee`, `mergeMarqueeSelection`, `normalizeMarqueeRect`, `fitViewport`, `zoomAt`, `zoomTo`, `emptySelection`, `selectSingle`, `createCameraStore`, `observePhotoPaint`, `registerPhotoPaint`, `recognizeOpaqueOriginal` 및 공개 타입(`resize-edge.ts`의 순수 기하 함수는 `entities/project`로 하향 재배치해 도메인 일관성을 유지하고, 미사용 `classifyPointerStart`와 `shouldCancelGesture`는 제거).

### 사전에 정의할 테스트 엔드포인트 구성

| 유형 | `apps/canvas` 스크립트 | 루트 `package.json` 스크립트 | 실행 대상 설정 파일 | 단일 책임 |
| :--- | :--- | :--- | :--- | :--- |
| 단위 (Node) | `test:unit` | `canvas:test:unit` | `vitest.unit.config.ts` | 순수 계산, 도메인 기하, 상태 머신, 토크나이저 검증 |
| 모델 통합 (Node) | `test:model` | `canvas:test:model` | `vitest.model.config.ts` | 아카이브 v1~v3 호환, 업로드 순번, 내보내기 요청 분기 검증 |
| DOM 통합 (jsdom) | `test:dom` | `canvas:test:dom` | `vitest.dom.config.ts` | 레이아웃 비의존 DOM 상태, IME 및 입력 오류 복구 검증 |
| 컴포넌트 (Vitest Browser) | `test:components` | `canvas:test:components` | `vitest.components.config.ts` | 실제 Chromium 레이아웃, 포커스, ARIA 공용 컨트롤, 마크다운 미러 검증 |
| 브라우저 통합 (Playwright) | `test:browser` | `canvas:test:browser` | `playwright.browser.config.ts` | 운영 빌드 기반 IndexedDB, Worker, Konva, 시트, 내보내기 통합 검증 |
| 크로스 브라우저 E2E (Playwright) | `test:e2e` | `canvas:test:e2e` | `playwright.e2e.config.ts` | Chromium, Firefox, WebKit 프로젝트 편집과 파일 왕복 검증 |
| 로컬 개발 Watch / UI | `test:unit:watch`, `test:model:watch`, `test:dom:watch`, `test:components:watch`, `test:browser:ui`, `test:e2e:ui` | `canvas:test:unit:watch`, `canvas:test:browser:ui`, `canvas:test:e2e:ui` | 각 계층의 설정 파일 | 로컬 반복 개발과 시각적 디버깅 |

### 서비스 전체 테스트 시나리오 목록 (총 197건)

모든 테스트 케이스는 아래 5개 영역의 시나리오 항목에 대응하며, 시나리오에 대응하지 않는 무의미한 픽스처나 내부 구현 전용 검증문은 작성하지 않는다. 각 항목에는 임의의 번호나 약어 코드를 부여하지 않고 동작 문장 자체로 검증 대상을 식별한다.

#### 이미지 배치, 뱃지, 테두리, 이미지 그룹, 다중 선택, 복사 붙여넣기와 뷰포트 (39건)

| 영역 | 검증 시나리오와 외부 관찰 기준 | 실행 계층 | TDD 적용 대상 |
| :--- | :--- | :--- | :--- |
| 업로드 순번과 뱃지 (5건) | 선택 순번 1..N 및 자동 메모 미생성, 중간 삭제 후 1..N 재정렬, 부분 실패 시 연속 순번, 바깥 좌상단 뱃지 위치 및 선택 무관 색상, 공백 `blur` 시 순번 복귀 | `model` 2, `browser` 3 | 중간 삭제 재정렬, 바깥 뱃지 위치 및 색상, 공백 `blur` 복귀 |
| 리사이즈, 자르기와 안쪽 테두리 (6건) | 캔버스 밖 릴리스 확정 및 `pointercancel` 복원, 자르기 보존 및 원본 복원, 지연 저장 경합 방지, 테두리 1~10px 검증과 초소형 내부 채색 클램프, 선택선 우선 가림 | `unit` 3, `browser` 3 | 자르기 보존 및 복원, 테두리 1~10px 검증과 클램프, 선택선 우선 가림 |
| 이미지 그룹 수명과 배치 (10건) | 생성 직후 자유 배치 유지, 수평(윗면 16px)/수직(왼쪽면 16px) 배치, 개별 멤버 리사이즈 시 자동 재배치 미실행, 뱃지 제외 비례 리사이즈와 최소 1px 클램프 및 crop 보존, 그룹 바깥 테두리와 그룹 뱃지(`그룹 N`/공백 복귀), 통합 z-order 가림, 1개 유지 및 0개 자동 삭제, 그룹 해제 | `unit` 4, `browser` 6 | 자유 배치 유지, 수평/수직 배치, 자동 재배치 미실행, 비례 리사이즈와 crop 보존, 그룹 테두리와 뱃지, 통합 z-order, 1개 유지 및 0개 자동 삭제 |
| 다중 선택과 복사 붙여넣기 (11건) | 1px 교차 마키 및 가산 마키, `Cmd+Click`/`Cmd+Drag`, 모바일 450ms 롱프레스 아이콘 종료 UI와 드래그 취소, 라벨 접미사 없는 복제와 신규 순번, 15회 반복 계단식 래핑, 뷰포트 가시 대 비가시 중앙 배치, 그룹 복제, 모바일 터치 붙여넣기 UI, 300ms 도착 강조 링 | `unit` 3, `model` 3, `browser` 5 | 전체 11건 |
| 뷰포트 줌, 팬과 삭제 보호 (7건) | 커서 기준 휠 줌과 `<output>` 포맷(`<0.1%`~`1600%`), `Space+Drag` 및 창 `blur` 해제, `전체 보기` 패널 회피와 빈 캔버스 복귀, 모바일 한 손가락 팬/선택 이동, 핀치 인터럽트 및 잔여 1손가락 잠금, 페이지 오버플로우 스크롤 차단, 편집 중 `Delete` 보호 | `unit` 1, `model` 2, `browser` 4 | 커서 기준 휠 줌과 포맷, `Space+Drag` 창 `blur` 해제, 모바일 팬과 핀치 잠금, 오버플로우 스크롤 차단 |

#### 독립 마크다운 메모, Color Picker, 객체별 상세 UI, 트레이와 모바일 바텀 시트 (44건)

| 영역 | 검증 시나리오와 외부 관찰 기준 | 실행 계층 | TDD 적용 대상 |
| :--- | :--- | :--- | :--- |
| 독립 메모 CRUD와 호환 (7건) | 중앙 단독 메모 생성과 트레이 표시, 진입/종료 및 포커스 복귀, 이동 영속화, `e`/`s`/`se` 리사이즈 1px 하한, 복사 붙여넣기, 편집 중 `Delete` 보호, 구버전 부착 메모 단독 배치 호환 | `unit` 1, `browser` 6 | 전체 7건 |
| 마크다운, 스크롤과 IME 병합 (12건) | `#`~`######` 크기 불변 굵게, `**` 비기울임 및 기호 스타일, 백틱 기호 스타일 및 중첩 차단, 백슬래시 이스케이프 원문 무손실, 미종결 5,000자 50ms 이내 선형 시간, 글자 크기 12~48px 정수 검증, 커스텀 스크롤 가로 폭 불변과 썸 드래그 및 대비, 한글 IME 조합 중 원격 Yjs 지연 병합, 반복 문자 동시 위치 삭제, 지연/역순 알림과 실패 재시도 | `unit` 4, `dom` 1, `components` 5, `browser` 2 | 전체 12건 |
| 대비 팔레트와 Color Picker (7건) | WCAG 4.5:1 대비 팔레트, HSB 영역/슬라이더 동기화, HEX 3/6자리 정규화와 비유효 `aria-invalid`, 추천 스와치 중복 제거 및 모바일 44px 크기, 데스크톱 Popover `Escape` 복귀, 모바일 서브뷰 `뒤로` 복귀, 색상 저장 실패 복구 및 레이아웃 전환 초점 보존 | `unit` 1, `dom` 1, `components` 4, `browser` 1 | 전체 7건 |
| 객체별 상세 UI와 트레이 (8건) | `ImageDetail` 필수 구성과 제외 요소(파일명, 배치 비율 슬라이더, 탭, 스위치, 테두리 슬라이더, 불필요 구분선) 부재, 라벨/테두리 1~10px/치수 경합 방지, `GroupDetail` 전용 구성, `MemoDetail` 투명 트리거 행 유지, 객체 전환 단일 교체, 데스크톱 중앙 하단 아이콘 트레이, 뷰포트 클램핑, 좁은 폭 `CompactTools` 초점 복귀 | `components` 3, `browser` 5 | 전체 8건 |
| 모바일 바텀 시트와 반응형 접근성 (10건) | 2단계 스냅과 드래그 중 뷰포트 변동 하단 연속성, 본문 스크롤 후 스와이프 일체 종료, X/바깥 탭 첫 프레임 즉시 제거와 관통 차단, 터치 취소 스냅 복구, 활성 중 배경 차단과 상단 숨김, 시트 내 가상 키보드 가림 방지와 시트 Y 불변, 캔버스 메모 가상 키보드 임시 이동과 복귀, 320×280 `Tab` 접근, 가로 모드 우측 정렬, 기기별 조작 영역(44px 대 28~32px)과 포인터/키보드 포커스 링 구분 | `components` 1, `browser` 9 | 전체 10건 |

#### 메모 제외 통합 이미지 내보내기, 출력 범위 조절과 썸네일 분리 (39건)

| 영역 | 검증 시나리오와 외부 관찰 기준 | 실행 계층 | TDD 적용 대상 |
| :--- | :--- | :--- | :--- |
| 메모 제외와 범위 키 불변성 (4건) | 통합 내보내기 단독 메모 제외, 메모/제목 편집 시 `exportContentKey` 불변 및 지정 범위 유지, 이미지/그룹 변경 시 범위와 배율 초기화, 빈/메모 전용 프로젝트 저장 비활성화 | `unit` 3, `model` 1 | 전체 4건 |
| 뱃지, 테두리, 크롭, 그룹 합성 (7건) | 바깥 뱃지와 32px 여백, 불투명도 40% 이미지 안쪽 테두리 불투명 유지, 테두리 2배 미만 치수의 음수 사각형 방어, 크롭 및 배치 크기 반영, 그룹 바깥 테두리와 빈 그룹 제외, 통합 z-order 가림, 범위 밖 비겹침 요소 제외 | `unit` 3, `model` 1, `browser` 3 | 전체 7건 |
| PNG, JPG, SVG 품질과 XML 정제 (7건) | PNG 무손실과 투명 여백, JPG 흰색 합성 및 안내, 형식별 품질 매핑, 개별 대 전체 JPG 품질 독립 적용, 240바이트 안전 파일명, SVG `<image>` 임베딩과 XML 특수문자 이스케이프, XML 1.0 제어문자/서로게이트/비문자 정제 | `unit` 2, `browser` 5 | 전체 7건 |
| 범위 조절, 한도와 Worker 복구 (10건) | 데스크톱 범위 팝업 차단과 접근성, 사용자 지정 `<clipPath>` 영역 정밀도, 8핸들/4변 최소 1px 클램핑, 핸들 드래그 시점 고정, 12,288px 및 28M 픽셀 한도 판정과 기기별 안내, 64 MiB 초과 차단, 한도 상세 복귀, Worker 실패 재시도, 프로젝트 전환 시 이전 요청 억제 | `unit` 2, `browser` 8 | `<clipPath>` 영역 정밀도, 8핸들 최소 1px 클램핑, 12,288px/28M/64 MiB 한도 판정, Worker 재시도와 프로젝트 전환 억제 |
| 데스크톱/모바일 내보내기 UI와 썸네일 분리 (11건) | 데스크톱 패널 너비 320~700px 클램핑 및 취소 복원, 모바일 기본 높이 제어 비활성화 및 스와이프 확장, 미리보기 팬/핀치와 본문 스크롤 분리, 핀치 5%p 눈금 보간, 모바일 즉시 시트 제거 및 백그라운드 다운로드, 썸네일 단독 메모 포함 및 0px 여백, 카드별 15초 타임아웃 격리, 카드 높이 유지 및 8 MiB 캐시, ZIP 미리보기 메모 전용 지원, ZIP 복원 직후 내보내기와 썸네일 분리 일관성 | `unit` 1, `model` 2, `browser` 8 | 패널 너비 클램핑, 모바일 즉시 시트 제거, 썸네일 메모 포함/0px 여백/15초 타임아웃 격리/8 MiB 캐시/ZIP 복원 일관성 |

#### IndexedDB v5, ZIP v3 호환, 다중 탭 동기화, 실패 복구, 목록, 토스트와 E2E (47건)

| 영역 | 검증 시나리오와 외부 관찰 기준 | 실행 계층 | TDD 적용 대상 |
| :--- | :--- | :--- | :--- |
| IndexedDB v1~v4 -> v5 업그레이드 (7건) | v1~v4에서 v5로 업그레이드와 스토어/인덱스 갱신, 빈 숨김 및 고아 메모 정리, 본문 있는 부착 메모 단독 변환, `registrationOrder`와 기본 테두리 보충, 레거시 단독 메모 비정수 `zIndex` 정규화, 손상 레코드 실패 시 원자적 롤백, 타 탭 연결 차단 대기 후 재개 | `browser` 7 | 고아 메모 정리, 부착 메모 단독 변환, `registrationOrder`와 테두리 보충, 레거시 단독 메모 비정수 `zIndex` 정규화 |
| ZIP v3 및 v1/v2 아카이브 (11건) | v3 전 필드 라운드트립과 배치 `updatedAt` 보존, v2/v1 하위 호환, 손상/불일치 거부, 미지원 버전 `UnsupportedArchiveVersion`, 4대 한도(32 MiB, 10장, 20,736,000px), 오류 후 바깥 종료와 아이콘 재선택, 준비 중 바깥 차단, 모바일 저장 잠금 전환, 취소 및 실패 시 기존 프로젝트 보존 | `model` 7, `browser` 4 | v3 라운드트립, v1/v2 하위 호환, 손상 및 미지원 버전 거부, 4대 한도 검증 |
| 다중 탭 동기화와 저장 실패 복구 (15건) | 정상 커밋 전파와 실패 시 알림 미전송, 단일 축 치수 동시 편집 병합, 동일 속성 경합 수렴, Yjs CRDT 병합, 지연/중복/역순 알림 허용, 백그라운드 복귀 동기화, `pendingGeometry` 대기 병합, 생성/제목/배치/품질/색상/메모/삭제/ZIP 다운로드 실패 복구 | `unit`/`model` 1, `dom` 2, `browser` 12 | 지연/역순 알림 허용, `pendingGeometry` 병합, 배치/품질/색상 저장 실패 복구 및 색상 토큰 경쟁 |
| 프로젝트 목록, 필터와 토스트 (11건) | `createdAt` 기록과 불변성, 정렬 3종과 `createdAt` 누락 후순위, 공백/대소문자 정규화 검색과 초기화, 미확정 해제 보존, 모바일 필터 시트 스크롤 보존, 200% 확대/낮은 높이 접근성, 토스트 단일 교체와 배치, 4초 만료와 모션 감소, 버튼/스와이프/터치 취소 복귀 | `model`/`browser` 2, `components`/`browser` 1, `browser` 8 | `createdAt` 기록 및 불변성, 3종 정렬과 누락 후순위, 정규화 검색과 초기화 |
| 크로스 브라우저 E2E (3건) | Chromium, Firefox, WebKit 생성 -> 편집 -> 딥링크 재진입 -> PNG 일치 -> ZIP v3 저장/복원 -> 새로고침 확인, WebKit 영속 컨텍스트 호환 및 프로필 정리 | `e2e` 3 | 패리티 검증 |

#### 코드 불변식, 렌더링 성능, 정적 검사 규칙과 브라우저 자동화 결정성 (28건)

| 영역 | 검증 시나리오와 검증 기준 | 실행 계층 | TDD 적용 대상 |
| :--- | :--- | :--- | :--- |
| 포인터 상태 머신 안전성 (7건) | `pointercancel`, `lostpointercapture`(정상 `pointerup` 후 무시 대 비정상 롤백), 창 `blur`/`visibilitychange`, `Escape` 조건부 취소, 드래그 중 핀치 인터럽트, 핀치 후 잔여 1손가락 잠금, `setPointerCapture` 캔버스 밖 릴리스 확정 | `unit` 6, `browser` 1 | 포인터 상태 머신 6개 복구 및 잠금 시나리오 |
| 명령형 카메라, 컬링과 구독 수명 (6건) | 대형 10장 팬/줌 중 React 커밋 0회, 동일 뷰포트 무시 및 `yOffset` 분기, 불투명 JPEG 역순 컬링 2px inset과 테두리/뱃지 보존, 컬링 예외 조건(PNG, opacity<1, 회전 등), 컬링 픽셀 일치, `unsubscribe()` 자원 누수 0건 | `unit` 4, `browser` 2 | 카메라 `yOffset` 분기, JPEG 2px inset 역순 컬링과 예외 조건, `unsubscribe()` 누수 방지 |
| 정적 검사, FSD 모듈 참조 규칙과 스크립트 규격 (6건) | 금지 DOM/이벤트 API 0건, `eslint-disable` 0건, `src/`와 `tests/` 전체 FSD `index.ts` 단일 참조 강제, 테스트 내 `.locator("..")`/내부 CSS 클래스/`window.readEditorScene`/`test.only` 0건, `package.json` 혼합 실행/`--project`/와일드카드 0건, `tsconfig.test.json` 타입 무결성 | `static-lint` 6 | 금지 DOM/이벤트 API 규칙, `tests/` FSD `index.ts` 단일 참조 규칙, 스크립트 규격 검증 |
| 러너 격리와 브라우저 자동화 결정성 (9건) | Vitest/Playwright 파일 수집 상호 배타, 고정 포트 `5173`과 `strictPort`, `forbidOnly`, CI 전용 `retries`, `TZ`/`locale` 고정, `pageerror`/`console.error` 자동 실패, WebKit persistent context 옵션 일관성, HiDPI `devicePixelRatio` 좌표 보정, 오프라인 외부 네트워크 요청 0건 | `browser` 5, `e2e` 4 | 고정 포트 `5173` 유지, `pageerror`/`console.error` 자동 실패, HiDPI `devicePixelRatio` 좌표 보정 |

### 제거 및 재작성 대상 기존 테스트 감사 목록

- **미사용 코드 중복 테스트 제거:** `viewport.test.ts`의 `classifyPointerStart`, `shouldCancelGesture` 검증 블록과 `src/widgets/editor-canvas/model/viewport.ts`의 미사용 함수를 제거한다.
- **내부 구현 결합 검증문 재작성:** `z-order-and-border.test.ts`의 `estimateBadgeWidth` 계수(`1.75`) 재계산과 `SceneEntry` 내부 타이브레이킹, `group-resize-geometry.test.ts`의 객체 참조 동일성(`notEqual`), `interaction-machine.test.ts`의 `getState().kind`와 `clock.pendingCount()` 검증문을 모두 외부 관찰 결과 검증으로 교체한다.
- **과대 결합 테스트 분할 및 누락 보강:** `inspector.test.ts`에 집중된 그룹 시나리오를 독립 시나리오(중간 삭제 순번 재정렬, 공백 라벨 복귀, 그룹 자유 배치, 통합 z-order, 그룹 1개 유지와 0개 삭제, `Cmd` 다중 선택, 모바일 롱프레스, 300ms 붙여넣기 강조 링)로 분할하고, 미검증 시나리오(레거시 단독 메모 비정수 `zIndex` 정규화, 색상 토큰 경쟁, ZIP 다운로드 한도 초과 대 일반 실패, 연속 토스트 교체 및 `prefers-reduced-motion`, `pageerror` 자동 실패, HiDPI 좌표 보정, 오프라인 무요청)를 보강한다.

### 시나리오 기반 TDD 실행 규칙

1. **시나리오 근거 선행 원칙.** 모든 신규 또는 재작성 테스트는 위 시나리오 목록의 검증 항목에 대응해야 하며, 시나리오 근거가 없는 픽스처와 유틸리티는 생성하지 않는다. 서비스 코드, 테스트 코드와 문서에 임의의 식별자(번호, 약어 코드)를 부여하지 않고 `describe`와 `test` 문장 자체가 검증 대상을 설명하도록 작성한다.
2. **Red -> Green -> Refactor 적용 범위.**
   - **TDD 적용:** 정적/설정 가드 신설(`tests/` FSD `index.ts` 단일 참조 규칙, 테스트 금지 셀렉터 및 전역 훅, 스크립트 규격, `pageerror` 자동 실패), 미검증 시나리오 보강(중간 삭제 재정렬, 바깥 뱃지 및 공백 복귀, 선택선 우선 가림, 그룹 자유 배치와 수명 및 z-order, `Cmd`/롱프레스 다중 선택과 300ms 붙여넣기 강조 링, `Space+Drag` 창 `blur`와 오버플로우 차단, 레거시 단독 메모 비정수 `zIndex`, 색상 토큰 경쟁, ZIP 다운로드 실패 분기, HiDPI 좌표 보정, 오프라인 무요청), 내부 구현 의존 검증문의 외부 인터페이스 교체(Red: 새 시나리오 테스트 또는 정적 가드 실패 확인 -> Green: `index.ts` 공개 export 추가, 표준 ARIA 보완 또는 결함 수정 -> Refactor: 중복 헬퍼를 `tests/support/`로 수렴).
   - **TDD 비적용(패리티 검증):** 순수 설정 파일 분리(절차 1), 이미 통과 중인 E2E 및 브라우저 시나리오의 파일 이동과 헬퍼 치환은 인위적 Red 단계를 생략하고 전환 전후 동일 시나리오 통과로 검증한다.
3. **검증 실행 규칙.** 각 절차 종료 시 변경된 계층의 독립 엔드포인트를 실행하고, 최종 절차에서 `canvas:lint`, `canvas:typecheck`, `canvas:build`와 6개 독립 테스트 엔드포인트를 각각 실행해 전체 통과를 판정한다.
4. **서비스 코드 수정 대응 원칙.** 테스트 편의를 위한 테스트 전용 속성, Props, 전역 훅 또는 분기는 추가하지 않는다. FSD `index.ts`의 명시적 export 추가, 표준 ARIA 역할과 이름 보완, 또는 시나리오 테스트에서 드러난 요구사항 미충족 결함의 최소 수정만 수행하며, 기존 기능, UI와 UX, 저장 형식과 호환성이 변형되지 않도록 전 계층 테스트로 교차 검증한다. 요구사항 간 충돌이나 구조 변경이 필요하면 임의로 수정하지 않고 승인을 요청한다.

### 1. 다중 설정 파일 분리와 규격 엔드포인트 구축

**선행 조건.** 확정된 설계 결정 1 반영.

**파일 변경 계획.**

- **생성.** `apps/canvas/vitest.shared.ts`(공용 React 플러그인, `tsconfigPaths`, `optimizeDeps.include`, 결정적 `TZ`, `restoreMocks`/`clearMocks`/`unstubGlobals`, 고정 아티팩트 위치), `apps/canvas/vitest.setup.dom.ts`(절대 경로 기반 DOM 정리 자동화), `apps/canvas/vitest.unit.config.ts`, `apps/canvas/vitest.model.config.ts`, `apps/canvas/vitest.dom.config.ts`, `apps/canvas/vitest.components.config.ts`, `apps/canvas/playwright.shared.ts`(고정 포트 `5173`과 `strictPort: true`, `forbidOnly`, CI 전용 `retries`, `locale`과 `timezoneId` 고정, 고정 `outputDir` 및 리포트 위치, `reuseExistingServer: !process.env.CI`와 `PLAYWRIGHT_SKIP_BUILD` 분기, 공통 `actionTimeout`과 `expect.timeout`), `apps/canvas/playwright.browser.config.ts`(`testDir: "./tests/integration/browser"`, Chromium 단일 프로젝트), `apps/canvas/playwright.e2e.config.ts`(`testDir: "./tests/e2e"`, Chromium, Firefox, WebKit 3개 프로젝트).
- **수정.** `apps/canvas/package.json`(기존 `test`와 `test:integration` 제거, 6개 독립 실행 엔드포인트와 로컬 watch/UI만 단일 `-c <config>`로 정의), 루트 `package.json`(기존 `canvas:test`와 `canvas:test:integration` 제거, 독립 워크스페이스 프록시 엔드포인트 정의), `apps/canvas/tsconfig.test.json`(신규 `vitest.*.ts`, `playwright.*.ts` 설정 파일 포함).
- **삭제.** `apps/canvas/vitest.config.ts`, `apps/canvas/playwright.config.ts`.

**TDD 여부 및 검증 기준.**

- 실행 인프라 분리 단계이므로 신규 단위 TDD는 적용하지 않으며, 러너 파일 수집 상호 배타, 고정 포트 `5173`, `forbidOnly`, CI 전용 `retries`, `TZ`/`locale` 고정과 스크립트 규격의 충족을 직접 확인한다.
- `apps/canvas/package.json`과 루트 `package.json`에서 Vitest와 Playwright 혼합, `&&` 결합, `--project` 나열, `*` 와일드카드가 0건임을 확인한다.
- 6개 독립 엔드포인트(`canvas:test:unit`, `canvas:test:model`, `canvas:test:dom`, `canvas:test:components`, `canvas:test:browser`, `canvas:test:e2e`)와 `canvas:typecheck`, `canvas:build`가 각각 단독 실행으로 통과함을 확인한다.

### 2. FSD 테스트 디렉터리 재편, `index.ts` 단일 참조와 ESLint 확장

**선행 조건.** 절차 1 완료.

**파일 변경 계획.**

- **생성.** `apps/canvas/tests/support/project-document.ts`(도메인 불변식을 만족하는 Test Data Builder, `@/entities/project`만 참조), FSD 슬라이스 단위 `apps/canvas/tests/unit/` 하위 5개 디렉터리(`entities-project/`, `features-edit-project/`, `features-export-image/`, `widgets-editor-canvas/`, `shared/`).
- **수정.**
  - 공개 진입점 구성: `apps/canvas/src/entities/project/index.ts`(필요 시 `resize-edge` 하향 이동), `apps/canvas/src/features/edit-project/index.ts`, `apps/canvas/src/features/export-image/index.ts`, `apps/canvas/src/features/project-archive/index.ts`, `apps/canvas/src/widgets/editor-canvas/index.ts`(명시적 export, `export *` 금지), `apps/canvas/src/widgets/editor-canvas/model/viewport.ts`(미사용 `classifyPointerStart`, `shouldCancelGesture` 제거).
  - 정적 검사 확장: `apps/canvas/eslint.config.mjs`(`tests/**/*.{ts,tsx}` 및 테스트 설정 파일 린트 포함, `import/resolver`에 `./tsconfig.test.json` 지정, `boundaries/elements`에 `test`와 `test-support` 추가해 모든 테스트의 `index.ts` 단일 참조 강제, `test.only`/`it.only`와 `eslint-disable` 차단), `apps/canvas/tsconfig.test.json`(`eslint.config.mjs` 포함).
  - 테스트 이동 및 내부 검증문 교체: `tests/unit/` 16개 파일을 5개 슬라이스 공개 인터페이스 디렉터리로 재배치하고 19개 우회 테스트 파일 전체를 `index.ts` import로 전환하며, `viewport`, `z-order-and-border`, `group-resize-geometry`, `interaction-machine`의 내부 구현 결합 검증문과 미사용 함수 테스트를 외부 관찰 시나리오(자르기/테두리/그룹 비례 리사이즈/통합 z-order/포인터 상태 머신 복구) 기준으로 재작성한다.
- **삭제.** `tests/unit/` 평면 경로의 구형 파일(재배치 완료 후 제거) 및 미사용 `viewport.ts` 함수 테스트.

**TDD 여부 및 검증 기준.**

- TDD 적용: `eslint.config.mjs`의 `tests/` FSD 모듈 참조 규칙과 재작성된 단위 시나리오 검증문(테두리, 그룹 비례 리사이즈, 통합 z-order, 포인터 상태 머신 6개 복구, 카메라와 컬링, `unsubscribe()` 해제)을 먼저 검증(Red -> Green -> Refactor)한다.
- `canvas:lint`(경고 0건), `canvas:typecheck`, `canvas:test:unit`, `canvas:test:model`, `canvas:test:dom`, `canvas:test:components`가 모두 통과하고 `tests/`의 `index.ts` 우회 import와 임의 식별자가 0건임을 확인한다.

### 3. Playwright Custom Fixture, App Harness와 공용 테스트 헬퍼 통합

**선행 조건.** 절차 2 완료.

**파일 변경 계획.**

- **생성.** `apps/canvas/tests/support/playwright/fixtures.ts`(`test.extend` 기반 `pageerror` 및 미처리 콘솔 오류 자동 실패, `baseURL` 기반 에디터 세션 진입, WebKit 지속 컨텍스트 옵션 상속 및 임시 프로필 정리 일관화), `apps/canvas/tests/support/playwright/image-assets.ts`(PNG 생성과 업로드 통합), `apps/canvas/tests/support/playwright/canvas-probe.ts`(전역 `window` 오염 없는 HiDPI `devicePixelRatio` 보정 캔버스 색상 좌표 탐색), `apps/canvas/tests/support/playwright/downloads.ts`(다운로드 바이트 추출, ZIP 저장과 `manifest.json` 검증 통합), `apps/canvas/tests/support/playwright/timing.ts`(프레임 안정 대기), `apps/canvas/tests/support/playwright/controls.ts`(색상 HEX 입력, 입력값 정착 대기, 뷰포트 표시 확인, 접근성 기반 App Harness 조작), `apps/canvas/tests/support/playwright/indexeddb-seed.ts`(v1~v5 마이그레이션 시드, 날짜 정렬 시드, 격리된 저장소 오류 주입).
- **수정.** 없음.
- **삭제.** 없음(절차 4 완료 후 `context.ts`, `editor-scene.ts` 삭제).

**TDD 여부 및 검증 기준.**

- TDD 적용: `pageerror`/콘솔 오류 발생 시 자동 실패와 `deviceScaleFactor: 2` HiDPI 캔버스 좌표 일치 조건을 검증한다.
- `canvas:typecheck`, `canvas:lint` 통과 및 신규 헬퍼 모듈에 `window` 전역 훅, 하드코딩 `origin`, 내부 CSS 클래스 셀렉터가 0건임을 확인한다.

### 4. 브라우저 통합과 E2E 테스트의 구현 내부 의존 제거와 App Harness 전환

**선행 조건.** 절차 3 완료.

**파일 변경 계획.**

- **생성.** 없음.
- **수정.**
  - 표준 ARIA 역할과 이름 보완(`src/`): 편집 툴바, 시트 핸들, `UnitField` 그룹, 미리보기 영역 등 테스트가 내부 CSS 클래스(`.editor-dock`, `.canvas-memo-key`, `.mobile-sheet-grip`, `.percent-track`, `.project-card-preview`)나 부모 탐색(`.locator("..")`)에 의존하지 않고 접근성 역할과 이름으로 식별할 수 있도록 필요한 요소에만 표준 ARIA 역할과 이름을 보완한다(테스트 전용 속성 및 분기 미추가).
  - 테스트 전환: `apps/canvas/tests/integration/browser/` 8개 파일과 `apps/canvas/tests/e2e/project-files.test.ts`를 절차 3의 Custom Fixture와 App Harness로 전환하고, `window.readEditorScene`, 내부 CSS 클래스 셀렉터, `.locator("..")`/`xpath=..`/`parentElement` 순회, 하드코딩 `http://127.0.0.1:5173`, 일반 상태 확인용 IndexedDB 직접 조회를 제거한다.
- **삭제.** `apps/canvas/tests/integration/browser/context.ts`, `apps/canvas/tests/integration/browser/editor-scene.ts`.

**TDD 여부 및 검증 기준.**

- TDD 적용(ARIA 보완 및 내부 의존 제거 지점): 접근성 로케이터로 전환한 테스트에서 미비한 ARIA 역할/이름을 먼저 확인(Red)하고 표준 ARIA를 보완(Green)한 뒤 구형 셀렉터를 제거(Refactor)한다.
- `canvas:test:browser`와 `canvas:test:e2e` 실행 시 `pageerror`와 미처리 콘솔 오류 0건, 기존 시나리오 전수 통과를 확인한다.

### 5. 미검증 시나리오 TDD 보강

**선행 조건.** 절차 4 완료.

**파일 변경 계획.**

- **생성.** 시나리오 응집 기준에 따라 기존 슬라이스/기능 테스트 파일에 추가하기 어려운 독립 영역이 있을 때만 최소 신규 테스트 파일을 생성한다(중복 파일 생성 금지).
- **수정.**
  - `tests/unit/` 및 `tests/integration/model/`: 카메라 `yOffset` 분기, 불투명 JPEG 2px inset 역순 컬링과 예외 조건, `unsubscribe()` 누수 방지, 내보내기 32px 여백, 40% 불투명도 테두리와 음수 사각형 방어 등 미검증 조건 보강.
  - `tests/integration/dom/` 및 `tests/integration/components/`: 마크다운 굵게 비기울임과 백틱 기호 스타일, 커스텀 스크롤 가로 폭 불변과 썸 드래그, 한글 IME와 원격 Yjs 병합, Color Picker 동기화와 색상 토큰 경쟁 및 저장 실패 복구, 객체별 상세 UI 구성과 제외 요소 부재, 모바일 시트 2단계 스냅과 가상 키보드 대응 보강.
  - `tests/integration/browser/`: 이미지 중간 삭제 순번 재정렬, 바깥 뱃지와 공백 라벨 복귀, 선택선 우선 가림, 그룹 자유 배치와 1개 유지 및 0개 자동 삭제, 그룹 z-order, 다중 선택(`Cmd+Click`/`Drag`, 450ms 롱프레스)과 300ms 붙여넣기 강조 링, `Space+Drag` 창 `blur` 해제와 페이지 오버플로우 스크롤 차단, 레거시 단독 메모 비정수 `zIndex` 정규화, ZIP 다운로드 한도 초과 대 일반 실패 구분, 연속 토스트 교체와 `prefers-reduced-motion`, `setPointerCapture` 캔버스 밖 릴리스, 대형 10장 팬/줌 중 React 커밋 0회, 컬링 픽셀 일치, HiDPI `devicePixelRatio` 좌표 보정 보강.
  - `tests/e2e/project-files.test.ts`: WebKit 지속 컨텍스트 옵션 일관성과 오프라인 외부 네트워크 요청 0건 검증 보강.
- **삭제.** 없음.

**TDD 여부 및 검증 기준.**

- TDD 적용: 각 미검증 시나리오마다 외부 관찰 기준의 테스트를 먼저 작성(Red 또는 미검증 조건 확인) -> 결함 발견 시 프로덕션 코드 최소 수정(Green) -> 공용 빌더 정리(Refactor) 순서로 진행한다.
- 197개 시나리오 전체가 각 계층의 자동화 테스트 또는 정적 검사에 100% 매핑되어 통과하며, 테스트 코드에 임의 식별자와 불필요한 주석이 0건임을 확인한다.

### 6. 정적 가드 최종 잠금과 전체 엔드포인트 교차 검증

**선행 조건.** 절차 5 완료.

**파일 변경 계획.**

- **생성.** 없음.
- **수정.** `apps/canvas/eslint.config.mjs`(내부 CSS 셀렉터, `.locator("..")`, `xpath=..`, `window.readEditorScene`, `test.only`, `tests/` FSD 우회 import 차단 규칙을 모두 `error` 수준으로 최종 잠금), `docs/designs/image-annotation-canvas-2cb1ec/plan.md`(진행 상태와 최종 검증 결과 갱신).
- **삭제.** 전환 과정에서 사용처가 사라진 중복 헬퍼와 임시 산출물 정리.

**TDD 여부 및 검증 기준.**

- 최종 완료 판정: `canvas:lint`(경고 0건), `canvas:typecheck`, `canvas:build`와 6개 독립 테스트 엔드포인트(`canvas:test:unit`, `canvas:test:model`, `canvas:test:dom`, `canvas:test:components`, `canvas:test:browser`, `canvas:test:e2e`)가 각각 단독 실행으로 모두 통과한다.
- `apps/canvas/tests/` 전수 검사에서 `window.readEditorScene`, 내부 CSS 클래스 셀렉터, `.locator("..")`, `xpath=..`, 하드코딩 `origin`, `eslint-disable`, FSD `index.ts` 우회 import, 임의 시나리오 식별자가 0건이고, `package.json`에 혼합 실행, `&&` 결합, `--project`, `*` 와일드카드가 0건임을 확인한다.

## 이미지 그룹, 분리 메모와 캔버스 엔진 개편

이미지 그룹, 분리된 마크다운 메모, 뱃지, 테두리, 다중 선택, 복사 붙여넣기, 기기별 상세 UI와 캔버스 렌더링 최적화를 여섯 절차로 순차 구현한다. 기준 요구사항은 [이미지 배치](requirements.md#이미지-배치), [이미지 그룹](requirements.md#이미지-그룹), [메모](requirements.md#메모), [편집 조작](requirements.md#편집-조작), [이미지 파일로 저장](requirements.md#이미지-파일로-저장), [로컬 프로젝트 관리](requirements.md#로컬-프로젝트-관리), [편집용 파일로 저장](requirements.md#편집용-파일로-저장), [코드 구조](requirements.md#코드-구조)와 [UI](requirements.md#ui)다. 근거 조사 자료는 [캔버스 상호작용과 그룹 설계 조사](references/canvas-interaction-and-groups.md), [마크다운 메모와 색상 선택 조사](references/markdown-memo-and-color-picker.md)와 [IndexedDB v5, ZIP v3, 복합 내보내기와 정적 검사 조사](references/storage-archive-and-export-v3.md)다.

**진행 상태.** 절차 1~6을 모두 완료했다. 각 절차를 완료할 때마다 이 항목의 상태와 검증 결과를 갱신했다. 각 모듈 절차마다 코드 리뷰와 검증은 최대 1회 수행했다.

### 공통 통합 설계 패턴

파편화된 구현을 방지하기 위해 앱 전체에 다음 다섯 가지 단일 패턴을 일관되게 적용한다.

- **단일 관찰 구독 패턴.** 크기, 경계, 휠 줌, 카메라, 다중 탭 변경과 커서 위치 관찰은 모두 `unsubscribe()` 함수를 제공하는 동일한 구독 인터페이스를 반환하고 호출부에서 해제한다.
- **단일 상태 머신과 불변 스냅샷 롤백 패턴.** 팬, 마키 선택, 객체 이동, 개별 크기 조절, 자르기, 그룹 비례 크기 조절, 모바일 롱프레스 다중 선택과 핀치 인터럽트는 단일 계층형 상태 머신과 불변 `SceneSnapshot`으로 처리한다. 취소나 비정상 종료 시 단일 경로에서 스냅샷으로 복원하고 `idle`로 복귀한다.
- **단일 낙관적 편집과 저장 트랜잭션 패턴.** 치수, 테두리, 라벨, 색상과 그룹 편집은 최신성 토큰 또는 리비전 기반 낙관적 상태 정산을 공유하며, 영속 저장은 모두 단일 IndexedDB `readwrite` 트랜잭션(`commitEdit`)에서 최신 레코드 재조회 후 수정하고 성공 시에만 `BroadcastChannel`로 프로젝트 ID와 리비전을 전파한다.
- **단일 기하 계산 원천.** 이미지 안쪽 테두리, 그룹 바깥쪽 테두리, 바깥 뱃지, 그룹 포함 영역, 수평 및 수직 정렬, 그룹 비례 크기 조절, 통합 겹침 순서와 붙여넣기 좌표 계산은 모두 `entities/project`의 순수 함수로 배치하고 Konva 편집기, OffscreenCanvas 내보내기, SVG 직렬화와 마이그레이션이 공유한다.
- **단일 React Aria 합성 및 네이밍 패턴.** `shared/ui`는 도메인에 의존하지 않는 React Aria 프리미티브를 `children`과 Compound Component로 조합한다. 모든 폴더와 파일은 `kebab-case`로 명명하고 `Controller`, `Adapter`, `View`, `Feature`, `Entities` 같은 분류 접미사를 사용하지 않는다. 컴포넌트 Props 타입은 `컴포넌트명 + Props`로 선언하며, 테스트에는 테스트 전용 식별자 속성을 선언하지 않는다.

### FSD 계층별 모듈화 구조

`@boundaries/eslint-plugin`의 단방향 의존(`app > pages > widgets > features > entities > shared`)과 공개 진입점(`index.ts`) 규칙을 준수한다.

- **`shared`.** `shared/styles`의 다크 프로스티드 디자인 토큰, `shared/color`의 HEX 정규화와 대비 팔레트 계산, `shared/input`의 브라우저 줌 단일 모듈과 Observer 기반 경계 추적, `shared/ui`의 React Aria 공용 프리미티브를 배치한다.
- **`entities/project`.** `Placement`, `Group`, 분리된 `Memo`, `BorderStyle` 도메인 타입, 등록 순번, 테두리 및 뱃지 기하, 그룹 정렬 및 비례 크기 조절, 통합 겹침 순서, 클립보드 배치 계산과 `validateDocument`를 배치한다.
- **`features`.** `features/edit-project`는 편집 연산 인터페이스, 선형 마크다운 토크나이저, 투명 입력 미러 메모 편집기, 테두리와 색상 편집 세션, 객체별 상세 UI와 하단 트레이를 담당한다. `features/export-image`는 메모 제외 통합 이미지 내보내기와 썸네일 요청 분리를, `features/project-archive`는 ZIP v3 직렬화와 v1 및 v2 하위 호환 복원을 담당한다.
- **`widgets/editor-canvas`.** 명령형 카메라 저장소, 3계층 Konva 스테이지, 계층형 상태 머신, 불변 스냅샷, 마키 및 히트 판정, 개선된 불투명 JPEG 컬링과 데스크톱 및 모바일 편집 화면 조립을 담당한다.
- **`pages`와 `app`.** `pages`는 라우트 레이아웃과 위젯 조립만 유지하고, `app/composition`은 IndexedDB v5 스토리지, ZIP v3 워커와 내보내기 워커 구현을 연결한다.

### 1. 정적 검사 정비와 Reflow 및 브라우저 줌 입력 통합

**완료 및 검증 결과.** `apps/canvas/src/shared/input/wheel-zoom.ts`로 `Ctrl+Wheel`과 Safari `gesturestart`/`gesturechange` 브라우저 확대 방지를 통합하고 `apps/canvas/eslint.config.mjs`에 `no-restricted-syntax` 전역 차단과 단일 파일 스코프 예외를 적용했다. 6개 파일의 `getBoundingClientRect`를 Observer 기반 측정으로 교체했다. `eslint --max-warnings 0`, `typecheck`, Vitest `unit`/`model`/`dom` 78건과 Playwright 브라우저 통합 검증(`toast`, `mobile-export`, `export`, `inspector`) 87건이 모두 통과했다. 소스 코드 내 `eslint-disable` 주석, `stopPropagation`과 `getBoundingClientRect`는 0건이다.

**선행 조건.** 없음. 모든 후속 구현 절차 전에 먼저 완료해 금지 API 유입을 정적 단계에서 차단한다.

**파일 변경 계획.**

- **생성.** `apps/canvas/src/shared/input/wheel-zoom.ts`(데스크톱 `Ctrl+Wheel`과 Safari `gesturestart`/`gesturechange` 브라우저 전체 확대 방지를 단일 구독 인터페이스로 통합).
- **수정.** `apps/canvas/eslint.config.mjs`(`src/**/*.{ts,tsx}` 전체에 `stopPropagation`, `getBoundingClientRect`와 `preventDefault` `no-restricted-syntax` 오류 규칙 추가, `src/shared/input/wheel-zoom.ts`에만 `preventDefault` 스코프 예외 선언, 소스 내 예외 주석 0건 유지), `apps/canvas/src/shared/input/index.ts`(Safari 제스처 `preventDefault` 제거 후 `wheel-zoom.ts` 연결), `apps/canvas/src/shared/input/track-bounds.ts`, `apps/canvas/src/shared/ui/toast.tsx`, `apps/canvas/src/shared/ui/mobile-sheet.tsx`, `apps/canvas/src/widgets/editor-canvas/ui/canvas-stage.tsx`, `apps/canvas/src/widgets/editor-canvas/model/use-viewport.ts`, `apps/canvas/src/features/export-image/ui/use-range-preview.ts`, `apps/canvas/src/features/export-image/ui/export-scroll.tsx`, `apps/canvas/src/features/edit-project/ui/memo-caret.ts`(6개 파일의 `getBoundingClientRect`를 `IntersectionObserver` 및 `ResizeObserver` 기반 비동기 경계 관찰로 교체).
- **삭제.** 없음.

**TDD 여부 및 검증 기준.**

- 정적 설정 정비와 기존 동작 보존 리팩터링이므로 신규 단위 TDD는 적용하지 않는다.
- `pnpm --filter @nwleedev/canvas lint`와 `typecheck`가 경고 0건으로 통과하고, 소스 코드에 `eslint-disable` 주석이 없음을 확인한다.
- 기존 브라우저 통합 테스트(`toast.test.ts`, `mobile-export.test.ts`, `export.test.ts`, `inspector.test.ts`)에서 토스트 50%/80% 스와이프, 모바일 시트 높이 전환, 가상 키보드 커서 표시와 데스크톱 `Ctrl+Wheel` 캔버스 확대가 기존과 동일하게 통과함을 확인한다.

### 2. 도메인 모델, IndexedDB v5 마이그레이션과 편집 연산 확장

**완료 및 검증 결과.** 도메인 모델(이미지 안쪽 테두리, 그룹 바깥쪽 테두리, 바깥 뱃지, 등록 순번, 그룹 수평 및 수직 정렬, 스냅샷 비례 크기 조절, 통합 겹침 순서, 클립보드 배치), IndexedDB v5 업그레이드(빈 숨김 레거시 메모 제외와 본문 있는 부착 메모 단독 변환)와 그룹 및 독립 메모 편집 연산을 구현했다. 규격화된 실행 명령어로 `lint`, `typecheck`, `build`, 단위 테스트 11개 파일 71건, Vitest 통합(`model`, `dom`, `components`) 5개 파일 21건과 브라우저 통합 `storage-upgrade` 검증 통과를 확인했다. 기존 부착 메모 자동 생성에 의존하는 브라우저 통합 테스트는 절차 4~6 전환 대상이며 절차 6에서 일괄 전환한다.

**선행 조건.** 절차 1 완료.

**파일 변경 계획.**

- **생성.** `apps/canvas/src/entities/project/model/border-geometry.ts`(이미지 안쪽 테두리 inset, 음수 치수 클램핑, 그룹 바깥쪽 테두리 outset, 물리 1px 하한 보정, 이미지 및 그룹 바깥 뱃지 사각형 계산), `apps/canvas/src/entities/project/model/group-layout.ts`(그룹 경계 계산, 수평 윗면 정렬과 수직 왼쪽면 정렬), `apps/canvas/src/entities/project/model/group-resize.ts`(불변 스냅샷 기반 그룹 비례 크기 조절, `1px` 전역 최소 스케일 클램핑, `crop` 보존), `apps/canvas/src/entities/project/model/z-order.ts`(단독 이미지, 그룹과 소속 이미지, 단독 메모의 통합 겹침 순서 정규화), `apps/canvas/src/entities/project/model/registration-order.ts`(이미지 `registrationOrder` 1부터 재정렬, 그룹 기본 순번과 라벨 표시 규칙), `apps/canvas/src/entities/project/model/clipboard.ts`(내부 복사 페이로드, 비접미사 라벨 유지, 뷰포트 가시 판정 기반 계단식 및 중앙 붙여넣기 좌표), `apps/canvas/src/app/composition/storage/group-storage.ts`(그룹 CRUD, 멤버 0개 자동 제거 및 1개 유지, 수평/수직 배치와 일괄 크기 갱신 저장), `apps/canvas/tests/unit/group-resize-geometry.test.ts`, `apps/canvas/tests/unit/z-order-and-border.test.ts`, `apps/canvas/tests/unit/clipboard-paste.test.ts`.
- **수정.** `apps/canvas/src/entities/project/model/records.ts`, `apps/canvas/src/entities/project/model/project.ts`, `apps/canvas/src/entities/project/model/geometry.ts`, `apps/canvas/src/entities/project/model/validate-document.ts`, `apps/canvas/src/entities/project/index.ts`, `apps/canvas/src/app/composition/storage/schema.ts`, `apps/canvas/src/app/composition/storage/projects.ts`(v5 스키마 업그레이드, 빈 숨김 레거시 메모 정리, 본문 있는 레거시 메모 `attachedMemoRect` 좌표 변환, 실패 시 예외 재전파로 원자적 롤백), `apps/canvas/src/app/composition/storage/commit-edit.ts`, `apps/canvas/src/app/composition/storage/document.ts`, `apps/canvas/src/app/composition/storage/placement-records.ts`, `apps/canvas/src/app/composition/storage/placement-storage.ts`, `apps/canvas/src/app/composition/storage/memo-storage.ts`, `apps/canvas/src/app/composition/storage/project-editor-provider.tsx`, `apps/canvas/src/features/edit-project/operations.ts`, `apps/canvas/src/features/edit-project/composition.ts`, `apps/canvas/tests/unit/geometry.test.ts`, `apps/canvas/tests/integration/browser/storage-upgrade.test.ts`.
- **삭제.** `entities/project/model/geometry.ts`의 부착 메모 전용 리사이즈 함수(`memoSizeAtEdge` 등 더 이상 사용하지 않는 코드 제거; 레거시 마이그레이션용 `attachedMemoRect`는 유지).

**TDD 여부 및 검증 기준.**

- **단위 TDD 필수 (`tests/unit/`).** 순수 도메인 규칙의 경계값과 불변식을 구현 전에 작성한다.
  - `group-resize-geometry.test.ts`: 스냅샷 기반 그룹 비례 크기 조절 시 고정 크기 뱃지가 왜곡되지 않음, 가장 작은 멤버가 `1px` 하한에 도달하면 그룹 전체 스케일이 정지해 상대 비율이 보존됨, 멤버 `crop` 원본 영역이 변경되지 않고 자동 수평/수직 재배치가 실행되지 않음을 검증한다.
  - `z-order-and-border.test.ts`: 중간 이미지 삭제 시 `registrationOrder`가 1부터 재정렬됨, 그룹 겹침 순서 변경 시 소속 이미지와 그룹 테두리의 순서가 일치함, 이미지 안쪽 테두리가 프레임 치수 이하일 때 음수 사각형이 생성되지 않음, 축소 배율에서 화면 유효 굵기가 물리 1px 이상으로 유지됨을 검증한다.
  - `clipboard-paste.test.ts`: 복사 원본이 뷰포트 내부일 때 반복 붙여넣기마다 계단식 오프셋이 증가하고 뷰포트 이탈 시 가시 영역으로 순환함, 뷰포트 외부일 때 중앙에 배치됨, 원본 `label`에 접미사가 추가되지 않고 새 `registrationOrder`가 부여됨을 검증한다.
  - `geometry.test.ts`: 레거시 마이그레이션용 `attachedMemoRect`와 수평(윗면 정렬)/수직(왼쪽면 정렬) 그룹 배치 좌표를 검증한다.
- **브라우저 통합 검증 (`storage-upgrade.test.ts`).** v1, v2, v3, v4 시드 DB(빈 숨김 메모와 본문 있는 부착 메모 혼재)를 v5로 업그레이드했을 때 본문 있는 메모만 원래 좌표의 단독 메모로 복원되고 빈 숨김 메모는 생성되지 않음을 확인한다. 업그레이드 중 손상 레코드 오류 시 기존 DB 버전과 데이터가 원자적으로 보존되고, 두 탭 간 `BroadcastChannel`과 Yjs `Y.Text` 동시 편집이 수렴함을 확인한다.

### 3. 다크 프로스티드 토큰과 React Aria 공용 UI 프리미티브

**완료 및 검증 결과.** `shared/styles/index.css`에 다크 프로스티드 디자인 토큰과 공용 편집 레이아웃 클래스를 추가하고, `shared/color/index.ts`에 `normalizeHexColor`와 WCAG 4.5:1 이상 대비를 보장하는 `deriveSurfaceContrastPalette`를 구현했다. `shared/ui`에 `Checkbox`, `ToggleButtonGroup`, `Popover`, `ColorPicker`, `OverlayScrollArea`와 하단 선 전용 `UnitField`/`NumberInput` 변형, 다크 `mobile-sheet.css`를 추가하고 공개 진입점을 통합했다. 규격화된 실행 명령어로 `lint`, `typecheck`, `build`, 단위 테스트 12개 파일 77건(`color-palette.test.ts` 6건 포함)과 Vitest 통합 6개 파일 26건(Chromium Browser Mode `shared-controls.test.tsx` 5건 포함) 통과를 확인했다.

**선행 조건.** 절차 1 완료. 절차 2와 파일이 겹치지 않으나 순차 검증 원칙에 따라 절차 2 완료 후 진행한다.

**파일 변경 계획.**

- **생성.** `apps/canvas/src/shared/ui/checkbox.tsx`, `apps/canvas/src/shared/ui/checkbox.css`, `apps/canvas/src/shared/ui/toggle-button-group.tsx`, `apps/canvas/src/shared/ui/toggle-button-group.css`, `apps/canvas/src/shared/ui/popover.tsx`, `apps/canvas/src/shared/ui/popover.css`, `apps/canvas/src/shared/ui/color-picker.tsx`, `apps/canvas/src/shared/ui/color-picker.css`, `apps/canvas/src/shared/ui/overlay-scroll-area.tsx`, `apps/canvas/src/shared/ui/overlay-scroll-area.css`, `apps/canvas/tests/unit/color-palette.test.ts`, `apps/canvas/tests/integration/components/shared-controls.test.tsx`.
- **수정.** `apps/canvas/src/shared/styles/index.css`(다크 프로스티드 글래스 표면, 하단 선 전용 투명 입력 필드, 외곽선 없는 색상 코드 트리거, `13.5px` 흰색 섹션 제목과 `12px` 캡션, 데스크톱 `28px`~`32px` vs 모바일 `44px` 버튼 및 광학 간격 토큰 정의), `apps/canvas/src/shared/color/index.ts`(`normalizeHexColor`, `deriveSurfaceContrastPalette`), `apps/canvas/src/shared/ui/unit-field.tsx`, `apps/canvas/src/shared/ui/unit-field.css`, `apps/canvas/src/shared/ui/number-input.tsx`, `apps/canvas/src/shared/ui/number-input.css`, `apps/canvas/src/shared/ui/mobile-sheet.css`, `apps/canvas/src/shared/ui/index.ts`.
- **삭제.** 대체 완료 후 사용처가 남지 않는 `apps/canvas/src/shared/ui/switch.tsx`와 `apps/canvas/src/shared/ui/switch.css`는 절차 5 완료 시점에 사용처를 확인한 뒤 제거한다.

**TDD 여부 및 검증 기준.**

- **단위 TDD 필수 (`tests/unit/color-palette.test.ts`).** 3자리/6자리 HEX 파싱과 대문자 정규화, 잘못된 HEX 거부, 배경색 명도별 대비비 4.5:1 이상 전경색 및 스크롤바 썸 대비 색상 산출을 검증한다.
- **컴포넌트 통합 검증 (`tests/integration/components/shared-controls.test.tsx`, Vitest Browser Mode).** `Checkbox` Space 토글, `ToggleButtonGroup` 단일 선택과 방향키 이동, `ColorPicker`의 HSB `ColorArea`/`ColorSlider`/`ColorField`/`ColorSwatchPicker` 상호 동기화와 잘못된 HEX 입력 시 `aria-invalid`, `Popover` `Escape` 해제 및 트리거 포커스 복귀, `OverlayScrollArea` 오버플로우 표시 시 가로 폭(`clientWidth`) 불변과 썸 `setPointerCapture` 드래그를 실제 Chromium에서 검증한다.

### 4. 명령형 카메라, 3계층 Konva 캔버스, 다중 선택, 그룹과 복사 붙여넣기

**완료 및 검증 결과.** `camera-store.ts`, `interaction-machine.ts`, `scene-snapshot.ts`, `hit-test.ts`, 개선된 역순 누적 불투명 JPEG 컬링 `photo-paint.ts`와 3계층 Konva 스테이지(`contentLayer`, `InteractionLayer`, `OverlayLayer`)를 구현했다. `CanvasAsset`(안쪽 테두리와 바깥 뱃지), `CanvasGroup`(바깥 테두리, 소속 이미지와 그룹 뱃지 통합 겹침 순서), `CanvasMemo`, `CanvasKeys`, `CanvasTools`를 통합하고, 구형 명암비 샘플 워커 및 보정선 파일 6개와 구형 엔진 파일 2개를 삭제했다. 규격화된 실행 명령어로 `lint`, `typecheck`, `build`와 단위 테스트 14개 파일 91건(`marquee-hit-test.test.ts` 6건, `interaction-machine.test.ts` 8건 포함) 통과를 확인했다.

**선행 조건.** 절차 2와 절차 3 완료.

**파일 변경 계획.**

- **생성.** `apps/canvas/src/widgets/editor-canvas/model/camera-store.ts`(명령형 카메라 저장소, RAF Konva/DOM 동기 브리지, `useZoomScale` 선택 구독), `apps/canvas/src/widgets/editor-canvas/model/interaction-machine.ts`(단일 계층형 상태 머신, 마키, `Cmd+Click`, 모바일 롱프레스 `450ms` 타이머와 `touchMultiSelect`, 핀치 인터럽트, `pointercancel`/`blur`/`Escape` 일괄 취소), `apps/canvas/src/widgets/editor-canvas/model/scene-snapshot.ts`(불변 스냅샷 생성, 프리뷰, 취소 롤백과 커밋 diff), `apps/canvas/src/widgets/editor-canvas/model/hit-test.ts`(단일 히트 판정과 월드 좌표 AABB 마퀴 교차 판정), `apps/canvas/src/widgets/editor-canvas/ui/canvas-group.tsx`(그룹 바깥 테두리, 소속 이미지, 소속 뱃지와 그룹 바깥 뱃지 통합 렌더링), `apps/canvas/src/widgets/editor-canvas/ui/canvas-memo.tsx`(독립 메모 객체 캔버스 표현), `apps/canvas/src/widgets/editor-canvas/ui/interaction-layer.tsx`(선택선, 메모화된 8개 조절점, 마키 사각형, 자르기 가이드), `apps/canvas/src/widgets/editor-canvas/ui/overlay-layer.tsx`(`listening={false}`, `300ms` 붙여넣기 도착 강조 링), `apps/canvas/tests/unit/interaction-machine.test.ts`, `apps/canvas/tests/unit/marquee-hit-test.test.ts`.
- **수정.** `apps/canvas/src/widgets/editor-canvas/model/selection.ts`(다중 선택 `ReadonlySet<string>`, `Cmd+Click` 토글, 그룹 및 개별 멤버 선택 규칙), `apps/canvas/src/widgets/editor-canvas/model/object-editing.ts`, `apps/canvas/src/widgets/editor-canvas/model/photo-paint.ts`(역순 누적 불투명 JPEG 컬링과 크롭 불투명 이미지 허용, 테두리/뱃지 보존), `apps/canvas/src/widgets/editor-canvas/ui/canvas-stage.tsx`(3계층 `<Layer>` 조립과 `setPointerCapture` 통합 위임), `apps/canvas/src/widgets/editor-canvas/ui/canvas-asset.tsx`(부착 메모와 명암비 보정선 제거, 이미지 안쪽 테두리와 바깥 좌상단 뱃지 렌더링), `apps/canvas/src/widgets/editor-canvas/ui/resize-handle.tsx`(메모화 및 보로노이 히트 계산 캐싱), `apps/canvas/src/widgets/editor-canvas/ui/canvas-keys.tsx`(다중 선택 `Delete`, `Cmd+C`/`Cmd+V`, 방향키 미세 이동), `apps/canvas/src/widgets/editor-canvas/ui/canvas-tools.tsx`(`useSyncExternalStore` 배율 `<output>`, 모바일 텍스트 없는 다중 선택 종료 아이콘, 클립보드 유무에 따른 모바일 `44×44px` 붙여넣기 아이콘), `apps/canvas/src/widgets/editor-canvas/ui/editor.tsx`, `apps/canvas/src/app/router/index.tsx`(명암비 샘플 Provider 제거).
- **삭제.** 명암비 대비 보정선 전용 파일 6개(`apps/canvas/src/app/composition/editor/selection-sample-worker.ts`, `apps/canvas/src/app/composition/editor/selection-sample-provider.tsx`, `apps/canvas/src/widgets/editor-canvas/composition.ts`, `apps/canvas/src/widgets/editor-canvas/model/use-selection-sample.ts`, `apps/canvas/src/widgets/editor-canvas/model/selection-contrast.ts`, `apps/canvas/src/widgets/editor-canvas/ui/selection-support.tsx`)와 대체되는 구형 엔진 파일 2개(`apps/canvas/src/widgets/editor-canvas/model/scene-layers.ts`, `apps/canvas/src/widgets/editor-canvas/model/use-viewport.ts`).

**TDD 여부 및 검증 기준.**

- **단위 TDD 필수 (`tests/unit/`).**
  - `interaction-machine.test.ts`: `moving`/`resizing`/`cropping` 도중 `pointercancel`, 창 `blur`, `Escape` 또는 두 손가락 핀치 인터럽트 발생 시 스냅샷으로 즉시 복원되고 저장 커밋이 호출되지 않음을 검증한다. 모바일 롱프레스 만료 전 허용치 초과 이동 시 미선택 대상은 `panning`, 선택 대상은 `moving`으로 전이하고, 핀치 종료 후 잔여 한 손가락이 떨어질 때까지 오동작이 차단됨을 검증한다.
  - `marquee-hit-test.test.ts`: 역방향 마키 좌표 정규화, 1px 경계 접촉 포함, 그룹과 단독 메모 교차 선택, 보조키 조합 시 초기 선택 스냅샷 보존을 검증한다.
- **브라우저 통합 검증 (Playwright `browser`).**
  - 조절점 드래그 중 포인터가 캔버스 밖으로 이동한 뒤 릴리스해도 크기가 확정되고 새로고침 후 유지됨을 확인한다.
  - 외부 이미지가 그룹보다 높은 `zIndex`로 겹칠 때 그룹 소속 이미지와 그룹 테두리 및 뱃지가 함께 가려짐을 픽셀로 확인한다.
  - 1,920×1,080 이미지 10장과 그룹 및 메모 배치 상태에서 팬과 줌 중 React 커밋 0회와 `<output aria-label="확대율">` 문자열 갱신을 확인한다.
  - 반복 복사 붙여넣기(계단식/중앙 배치, 라벨 접미사 없음, 모바일 터치 붙여넣기 UI, `300ms` 도착 강조 링과 `prefers-reduced-motion`)를 확인한다.

### 5. 독립 마크다운 메모 편집기, 기기별 상세 UI와 이미지 하단 트레이

**완료 및 검증 결과.** 선형 $O(n)$ 마크다운 토크나이저(`memo-markdown.ts`), 투명 입력과 동일 메트릭 미러 레이어 및 `OverlayScrollArea`를 결합한 `MemoField`, 테두리 검증(`border-validation.ts`), 최신성 토큰 기반 `useColorEdit`, 데스크톱 `Popover`와 모바일 시트 서브뷰를 통합한 `ColorDisclosure`와 체크박스 및 병렬 굵기/색상 `BorderFields`를 구현했다. `ImageSize`에서 배치 비율 슬라이더와 원본 치수 텍스트를 제거하고 `너비`/`높이` 캡션, `비율 유지` 체크박스와 초기화 아이콘 버튼으로 전환했으며, 파일명과 불필요한 구분선을 제거한 `ImageDetail`, `GroupDetail`, `MemoDetail`과 데스크톱 중앙 하단 아이콘 트레이(`ImageTray`, `GroupTray`, `MemoTray`)를 `Inspector`와 `CanvasStage`에 통합했다. 구형 `memo-attachment`, `memo-background-color`, `memo-background-layout`, `use-memo-background-save`와 미사용 `shared/ui/switch`를 삭제했다. 규격화된 실행 명령어로 `lint`, `typecheck`, `build`와 단위 테스트 16개 파일 104건(`memo-markdown.test.ts` 7건, `border-validation.test.ts` 6건 포함) 통과를 확인했다.

**선행 조건.** 절차 3과 절차 4 완료.

**파일 변경 계획.**

- **생성.** `apps/canvas/src/features/edit-project/model/memo-markdown.ts`(선형 $O(n)$ 블록 및 인라인 마크다운 토크나이저), `apps/canvas/src/features/edit-project/model/border-validation.ts`(1~10px 테두리 굵기 클램핑, 라벨 정규화), `apps/canvas/src/features/edit-project/model/use-color-edit.ts`(최신성 토큰 기반 낙관적 색상 편집 훅), `apps/canvas/src/features/edit-project/ui/memo-markdown-mirror.tsx`(동일 메트릭 `display: inline` `<span>` 미러 렌더러), `apps/canvas/src/features/edit-project/ui/color-disclosure.tsx`(데스크톱 `Popover`와 모바일 `MobileSheet` 서브뷰 통합 색상 트리거 세션), `apps/canvas/src/features/edit-project/ui/border-fields.tsx`(테두리 체크박스, 굵기 입력과 외곽선 없는 색상 트리거 병렬 배치), `apps/canvas/src/features/edit-project/ui/image-detail.tsx`, `apps/canvas/src/features/edit-project/ui/group-detail.tsx`, `apps/canvas/src/features/edit-project/ui/memo-detail.tsx`, `apps/canvas/src/features/edit-project/ui/image-tray.tsx`(데스크톱 이미지 중앙 하단 아이콘 위주 5개 논리 조작 트레이), `apps/canvas/src/features/edit-project/ui/group-tray.tsx`, `apps/canvas/src/features/edit-project/ui/memo-tray.tsx`, `apps/canvas/tests/unit/memo-markdown.test.ts`, `apps/canvas/tests/unit/border-validation.test.ts`.
- **수정.** `apps/canvas/src/features/edit-project/ui/memo-field.tsx` 및 `memo-field.css`(투명 `<textarea>` + `MemoMarkdownMirror` + `OverlayScrollArea` + `bindMemoInput` IME 가드 결합), `apps/canvas/src/features/edit-project/ui/image-size.tsx` 및 `image-size.css`(배치 비율 슬라이더와 원본 치수 텍스트 제거, `너비`/`높이` 상단 캡션, `비율 유지` 체크박스와 원본 크기 복구 아이콘 버튼), `apps/canvas/src/features/edit-project/ui/use-color-dialog-focus.ts`, `apps/canvas/src/features/edit-project/index.ts`, `apps/canvas/src/widgets/editor-canvas/ui/inspector.tsx`(객체 유형별 상세 패널 및 모바일 시트 분기, 파일명과 불필요한 구분선 제거, 데스크톱은 이미지 트레이의 상세 클릭 시 표시), `apps/canvas/src/widgets/editor-canvas/model/use-inspector-panel.ts`, `apps/canvas/src/widgets/editor-canvas/ui/editor.css`.
- **삭제.** `apps/canvas/src/features/edit-project/ui/memo-attachment.tsx`, `apps/canvas/src/features/edit-project/ui/memo-attachment.css`, `apps/canvas/src/features/edit-project/ui/memo-background-color.tsx`, `apps/canvas/src/features/edit-project/ui/memo-background-color.css`, `apps/canvas/src/features/edit-project/ui/memo-background-layout.tsx`(독립 메모 상세 UI와 `color-disclosure.tsx`로 완전 대체), 그리고 사용처가 없는 경우 `apps/canvas/src/shared/ui/switch.tsx`, `switch.css`.

**TDD 여부 및 검증 기준.**

- **단위 TDD 필수 (`tests/unit/`).**
  - `memo-markdown.test.ts`: `#` 제목(글자 크기 불변, 굵기 토큰), 한글 조사 인접 `**강조**와`, 다중 백틱 코드 스팬 내부의 `**` 무시와 백틱 기호 포함, `**` 기호 포함과 비기울임, 백슬래시 이스케이프, 종결되지 않은 별표 5,000자 입력의 선형 처리 시간(50ms 이내)을 검증한다.
  - `border-validation.test.ts`: `0`, `15`, 소수, 비숫자 입력의 `1`~`10` 클램핑과 오류 유지, 공백 라벨의 기본 순번 복귀 정규화를 검증한다.
- **브라우저 통합 및 HTML 시안 대조 (Vitest Browser Mode + Playwright `browser`).**
  - 한글 IME 조합 중 다중 탭 Yjs 병합이 조합을 끊지 않고 `compositionend` 뒤 커서 위치와 양쪽 본문을 보존함을 확인한다.
  - 미러 레이어와 `<textarea>`의 `# ` 제목 및 `**굵은 글씨**` 끝 커서 좌표 오차를 직접 측정하고, 오버플로우 커스텀 스크롤바 드래그와 모바일 가상 키보드 커서 표시를 확인한다.
  - 데스크톱(`1440×900`, `1050×760`)과 모바일(`320×568`, `390×844`, `667×375`)에서 `temps/canvas-ui/html/desktop-editor.html`, `mobile-editor.html`과 대조해 이미지 하단 트레이 중앙 정렬 및 클램핑, 다크 프로스티드 상세 패널, 구분선 부재, 파일명 및 슬라이더 제거, 체크박스, 병렬 굵기/색상, 트리거 항목 기본 배경색 유지 및 모바일 색상 서브뷰 뒤로가기 포커스 복귀를 확인한다.

### 6. 메모 제외 합성 내보내기, ZIP v3 호환과 영향 테스트 전체 전환

**완료 및 검증 결과.** `features/export-image`에서 통합 이미지 내보내기 대상에서 메모를 제외하고 이미지 바깥 뱃지, 안쪽 테두리, 그룹 바깥 테두리, 그룹 뱃지, 통합 z-order와 32px 여백을 PNG, JPG, SVG 렌더러에 반영했으며, 프로젝트 카드 및 ZIP 미리보기 썸네일은 단독 메모를 유지하도록 분리했다. `features/project-archive`에 ZIP v3(그룹, 뱃지, 테두리, 독립 메모) 직렬화와 v1/v2 하위 호환 복원(빈 숨김 레거시 메모 제외, 본문 있는 레거시 부착 메모의 단독 메모 변환)을 구현했다. 편집기 통합 검증 중 확인한 `MemoSession` 컨텍스트 범위, 체크박스 포인터 히트 영역, 스테이지 더블클릭 히트 판정, 단일 축 크기 조절 커밋, 가상 키보드 뷰포트 오프셋 동기화와 모바일 시트 좁은 뷰포트 스크롤 및 `.unit-field` 포커스 노출을 함께 보정했다. 영향 테스트 10개(`export-selection`, `export-request`, `hidden-memo`, `appearance`, `upload-images`, `export`, `mobile-export`, `inspector`, `resize`, `project-list`, `project-files`)를 모두 전환했다. 규격화된 실행 명령어로 `canvas:lint`(경고 0건), `canvas:typecheck`, `canvas:test:unit`(16개 파일 108건), `canvas:test:integration`(Vitest 6개 파일 25건, Playwright `browser` 121건), `canvas:test:e2e`(Chromium, Firefox, WebKit 3건)과 `canvas:build`가 모두 통과했다.

**선행 조건.** 절차 2, 4, 5 완료.

**파일 변경 계획.**

- **생성.** 없음(기존 내보내기, 아카이브와 테스트 파일을 책임에 맞게 확장 및 전환).
- **수정.**
  - 내보내기 및 썸네일: `apps/canvas/src/features/export-image/model/request.ts`(통합 이미지 내보내기에서 메모 제외, 이미지 바깥 뱃지, 안쪽 테두리, 그룹 바깥 테두리, 그룹 뱃지, 통합 z-order와 32px 여백 계산), `apps/canvas/src/features/export-image/model/export-selection-state.ts`(`exportContentKey`에서 `memos`와 `memoBodies` 제거), `apps/canvas/src/features/export-image/model/render.ts`(PNG/JPG/SVG 워커 렌더링 분리, `globalAlpha`와 안쪽 테두리 분리, 음수 `<rect>` 방어, SVG 라벨 XML 정제 및 출력 범위 클리핑, 썸네일 전용 단독 메모 렌더링 유지), `apps/canvas/src/features/export-image/model/thumbnail-request.ts`, `apps/canvas/src/features/export-image/ui/image-export.tsx`(메모 잘림 경고 `hasClippedMemo` 제거), `apps/canvas/src/app/composition/export/render-project-thumbnail.ts`.
  - ZIP v3 및 v1/v2 호환: `apps/canvas/src/features/project-archive/model/manifest.ts`(v3 스키마), `apps/canvas/src/features/project-archive/model/parse-manifest.ts`(v1, v2, v3 허용), `apps/canvas/src/features/project-archive/model/restore-document.ts`(v1 및 v2 부착 메모 변환, 빈 숨김 메모 제외, 그룹/뱃지/테두리 복원), `apps/canvas/src/app/composition/archive/read-project.ts`, `write-project.ts`.
  - 영향 받는 기존 테스트 9개 전환(절차 2에서 전환한 `geometry.test.ts`와 `storage-upgrade.test.ts` 포함 총 10개 + `upload-images.test.ts`): `apps/canvas/tests/unit/export-selection.test.ts`, `apps/canvas/tests/integration/model/hidden-memo.test.ts`, `apps/canvas/tests/integration/model/appearance.test.ts`, `apps/canvas/tests/integration/model/upload-images.test.ts`(부착 메모 가시성 정책 대신 순번 부여 및 독립 객체 업로드 검증), `apps/canvas/tests/integration/browser/export.test.ts`, `apps/canvas/tests/integration/browser/mobile-export.test.ts`, `apps/canvas/tests/integration/browser/inspector.test.ts`, `apps/canvas/tests/integration/browser/resize.test.ts`, `apps/canvas/tests/e2e/project-files.test.ts`.
- **삭제.** `apps/canvas/src/features/export-image/model/memo-layout.ts` 내 통합 내보내기용 `hasClippedMemo` 제거(썸네일과 ZIP 미리보기 메모 줄바꿈 기능은 유지).

**TDD 여부 및 검증 기준.**

- **단위 및 모델 TDD 필수 (`tests/unit/`, `tests/integration/model/`).**
  - `export-selection.test.ts`: 단독 메모 생성, 편집, 배경색 변경 시 `exportContentKey`가 불변이고, 이미지 뱃지/테두리/그룹 변경 시에만 초기화됨을 검증한다.
  - `hidden-memo.test.ts`와 `appearance.test.ts`: ZIP v3(그룹, 라벨, 테두리, 단독 메모) 왕복, v1 및 v2 부착 메모 변환 복원(빈 숨김 메모 제외), `exportImages`(메모 제외)와 `thumbnailRequest`(단독 메모 포함) 분리를 검증한다.
  - `upload-images.test.ts`: 단일 및 다중 업로드 시 부착 메모를 자동 생성하지 않고 선택 순서대로 `registrationOrder`를 부여함을 검증한다.
- **브라우저 통합, E2E 및 최종 완료 검증.**
  - `export.test.ts`와 `mobile-export.test.ts`: 불투명도 40% + 자르기 + 안쪽 4px 테두리 + 라벨 뱃지 이미지 2장과 그룹(바깥 2px 테두리, 그룹 뱃지) 및 단독 메모가 함께 있는 프로젝트에서 PNG, SVG, JPG 출력이 메모를 제외하고 테두리, 뱃지, 통합 z-order와 32px 여백을 정확히 반영함을 픽셀과 SVG DOM으로 검증한다. 데스크톱 출력 범위 바깥의 뱃지와 테두리가 SVG DOM에 남지 않고, 특수문자가 포함된 라벨이 정상 XML로 파싱됨을 검증한다.
  - `project-list.test.ts`와 `project-files.test.ts`: 프로젝트 목록 카드 미리보기와 ZIP 불러오기 미리보기에 단독 메모가 `system-ui, sans-serif` 줄 높이 1 기준으로 표시되고, Chromium, Firefox, WebKit E2E에서 v3 ZIP 저장 및 복원 전후 PNG 바이트가 일치함을 확인한다.
  - 최종 게이트: `pnpm --filter @nwleedev/canvas lint`, `typecheck`, `test:unit`, `test:integration`, `test:e2e`, `build` 전부 통과와 1,920×1,080 이미지 10장 + 그룹 + 메모 성능 표본 기록 및 `HANDOFF.md` 갱신으로 완료를 판정한다.

## 테스트 환경 전환

Vitest로 단위 테스트와 컴포넌트 통합 테스트를 실행하고, Playwright Test로 운영 빌드의 브라우저 통합 테스트와 E2E를 실행한다는 계획이다. 각 테스트는 사용자에게 보이는 결과를 판정할 수 있는 실행 환경에 배치한다. 세 종류를 저장소 최상위에서 각각 실행할 수 있게 하고, 자동화로 재현하기 어려운 기기별 조작은 별도 브라우저 검증으로 확인한다. [테스트 환경](requirements.md#테스트-환경) [테스트 코드](requirements.md#테스트-코드) [사용 환경](requirements.md#사용-환경) [로컬 서버와 조작 영상 분석](requirements.md#로컬-서버와-조작-영상-분석)

전환 전에는 `apps/canvas`의 단위 및 브라우저 테스트를 `node:test`로 실행했다. [기존 테스트 목록](references/test-scenarios.md)에 19개 파일의 선언 178곳과 새 위치를 기록했다.

### 실행 환경 배치 기준

- **단위.** Vitest의 Node 프로젝트에서 배치, 자르기, 확대 기준점, 출력 한도, 사용자 설정의 기본값과 같은 계산 및 데이터 규칙을 검증한다. 같은 기능을 브라우저에서 확인하는 경우 화면 조작과 최종 결과를 연결하는 대표 사례를 검증한다.
- **통합.** 저장 실패 후 입력 보존과 버튼 상태, 필터 확인 전후의 DOM 상태는 Vitest의 jsdom 프로젝트에서 검증한다. 실제 레이아웃과 포커스 이동, 스크롤 및 포인터 이벤트가 필요한 공용 시트와 조작 컴포넌트는 Playwright 공급자를 사용하는 Vitest Browser Mode에서 검증한다. 운영 Worker, IndexedDB, 실제 이미지 인코더와 ZIP 형식처럼 앱의 여러 구현을 함께 사용해야 하는 기능은 Playwright Test의 브라우저 통합 프로젝트에서 검증한다.
- **E2E.** Playwright Test의 E2E 프로젝트에서 운영 빌드를 실행하고, 실제 페이지에서 시작해 파일을 받거나 다시 불러오는 주요 흐름을 검증한다. 예를 들어 프로젝트 생성, 이미지와 메모 편집, ZIP 다운로드, 프로젝트 목록에서 ZIP 재불러오기까지 이어서 확인한다.

Excalidraw는 jsdom으로 편집기 모델과 UI를 연결하는 내보내기 검증을 수행한다. Canvas에서는 이 구성을 DOM 상태 확인에 적용하고 실제 캔버스 렌더링과 파일 출력은 브라우저에서 확인한다. Immich는 일부 E2E를 검증 범위가 더 좁은 실행 환경으로 이전해 브라우저 전체 흐름에 필요한 시나리오를 선별한다. Penpot은 브라우저 검증 전에 앱을 빌드하고 테스트 환경에서 사용하며, 렌더링이 기능 결과인 사례에서는 화면을 검증한다. Canvas에도 운영 빌드 재사용과 출력 또는 애니메이션에 한정한 화면 검증을 적용한다.

### 1. 기존 시나리오와 검증 기준 확인

**기준 실행 완료.** Node 24.19.0, pnpm 11.25.0과 5173번 포트의 운영 빌드에서 브라우저 외부 테스트 77건과 Chromium 테스트 141건이 통과했다. Chromium 집계에는 상위 테스트와 하위 단계로 함께 보고된 검사도 포함된다. ESLint와 앱 및 테스트 타입 검사도 통과했다. 빌드에는 500 kB를 초과한 번들에 대한 Vite 경고가 있었다.

- [기존 테스트 목록](references/test-scenarios.md)의 선언별 입력, 조작, 기대 결과를 이전 기준으로 사용한다. 전환 전에 기존 단위 및 브라우저 명령을 실행해 파일별 실행 건수, 매개변수로 생성되는 사례, 브라우저, 실패 여부를 기록한다. 기존 실패는 원인과 영향을 확인한 뒤 해당 사례의 전환을 진행한다.
- 규칙과 기존 데이터 호환, 실패 복구, 저장 후 재조회, 화면 포커스 및 실제 파일을 기준으로 이전할 검증을 식별한다. 업로드 선택 순서는 사용자가 보는 배치와 저장 결과에서 판정한다. 비율 조작은 접근 가능한 이름으로 슬라이더를 찾고 너비와 높이 표시 및 최종 저장값을 확인한다. 연속 터치 검사는 이름이 지정된 슬라이더 그룹 안에서 트랙 위치를 계산한다. 32px 출력 여백, 출력 한도와 같이 요구사항으로 근거를 확인한 수치는 유지한다.
- 완료는 178개 선언에 포함된 사례마다 이전 대상, 다른 검사에서 보존하는 검증, 또는 탐색 검증이 필요한 조건을 확인해 기록한 상태다. 검증 가치가 불명확한 사례는 확인할 기능이나 기대 결과를 먼저 특정한다. 이 절차는 기존 검사와 소스 확인을 사용한다.

### 2. Vitest 단위 및 컴포넌트 통합 환경 구성

**Vitest 실행 확인.** 기존 모델 및 계산 테스트 77건과 제목 편집 실패 재시도, 모바일 필터 키보드 조작 테스트가 통과했다. 여러 모듈을 사용하는 기존 테스트는 `integration/model/`에 배치했다. 테스트 파일마다 생성하던 Vite 서버를 제거하고 프로젝트 공통 별칭을 설정했다.

- `apps/canvas/vitest.config.ts`에서 Node, jsdom, Browser Mode 프로젝트의 실행 환경과 탐색 대상을 정의한다. `apps/canvas/tests/` 아래의 `unit/`, `integration/model/`, `integration/dom/`, `integration/components/`를 각각 탐색한다. 앱과 동일한 Vite 별칭과 React JSX 설정을 적용한다. 기존 Node 테스트 중 파일별로 Vite 서버를 생성하는 네 파일이 프로젝트 설정으로 같은 앱 모듈을 해석하는지 확인한 뒤, 중복 초기화와 종료 처리를 정리한다.
- 같은 저장소에서 Vite 8.2.2와 함께 사용 중인 Vitest 및 `@vitest/browser-playwright` 4.1.11을 후보로 삼는다. `jsdom` 31.0.1은 앱의 Node 24.15 이상 조건을 지원하는 후보이며, Canvas 합성 검증은 브라우저에 배치하므로 jsdom의 선택 의존성인 네이티브 Canvas 구현은 추가하지 않는다. 실제 도입 전에는 [개발 지침의 의존성 확인 기준](../../dev/README.md#dependency-changes)에 따라 Node, React, Vite, Playwright 및 pnpm과의 호환성, 해석된 의존성의 버전과 변경 범위를 확인한다.
- 컴포넌트 렌더링과 조작 도구는 jsdom에서 React Testing Library와 사용자 이벤트 도구를, Browser Mode에서 `vitest-browser-react`와 Vitest의 브라우저 조작 API를 검토한다. 기존 컴포넌트와 앱 Provider를 그대로 렌더링할 수 있는지, 역할과 이름으로 찾을 수 있는지, 테스트 종료 시 DOM을 정리할 수 있는지 대표 검증에서 확인한다.
- 단위 검증은 출력 한도의 경계값과 이전 저장 응답이 최신 드래그에 미치는 영향부터 이전한다. jsdom에서는 제목 편집에 공백을 입력하면 확인이 비활성화되고, 유효한 입력의 저장이 실패하면 초안을 보존해 재시도할 수 있는지 확인한다. Browser Mode에서는 공용 모바일 시트와 실제 진입 버튼을 대상으로 제한된 화면에서 시트 본문을 스크롤해 입력란에 도달하고 닫힘 뒤 진입 버튼에 포커스가 돌아오는지 확인한다.
- [코드 구조](requirements.md#코드-구조)와 [프런트엔드 테스트 지침](../developer-portfolio-f4b7/codes/frontend.md#테스트)을 적용한다. 실제 React와 컴포넌트를 사용하고, 통제할 저장 지연이나 오류는 모델이 운영에서도 사용하는 인터페이스에 연결한다. 테스트 전용 Props, DOM 식별자, 운영 분기, 페이지와 위젯의 중계용 Props를 추가하지 않는다. 테스트가 생성한 DOM, 관찰 구독, 타이머와 저장 상태는 테스트 종료 시 정리한다.
- 완료는 프로젝트별로 실행 환경이 필요한 검사만 발견하고 별칭, TSX, 스타일이 올바르게 해석되며 대표 시나리오의 성공과 실패를 판정하는 상태다. 실행 환경 설정에는 TDD가 필요하지 않으며 대표 테스트의 입력과 검증 조건으로 환경을 확인한다.

### 3. Playwright 브라우저 통합 및 E2E 환경 구성

**실행 환경 구성 완료.** 최상위 명령과 Playwright Test 설정을 추가했다. Playwright가 5173번 포트에 운영 미리보기를 시작해 Chromium 통합 검사 123건을 실행한 뒤 서버를 종료했다. 같은 포트에서 미리보기가 이미 실행 중이면 새 실행이 중단되는 것도 확인했다. 이전 검사에서 별도 건수로 집계한 하위 검사 18건은 Playwright의 검증 단계로 보존했다. 이전 절차에 기록된 `test:browser`는 전환 전 명령이다.

- `apps/canvas/playwright.config.ts`에서 `tests/integration/browser/`와 `tests/e2e/`를 탐색하는 프로젝트를 정의한다. 기존 Canvas의 Playwright 1.64.1과 호환되는 같은 버전의 `@playwright/test`를 초기 후보로 검증한다. 각 테스트는 독립 브라우저 컨텍스트에서 실행한다. 동일 저장소를 공유하는 두 탭 시나리오는 한 테스트 컨텍스트에 두 페이지를 생성한다.
- 한 번의 전체 검증에서 브라우저 통합과 E2E는 동일한 운영 빌드를 사용한다. Playwright가 5173번 포트에서 실행 전 미리보기 서버를 시작하고 실행 후 종료한다. 포트가 이미 사용 중이면 기존 서버를 재사용하지 않고 [포트 확인 기준](requirements.md#로컬-서버와-조작-영상-분석)에 따라 중단한다. Vitest Browser Mode의 컴포넌트 검증에는 앱의 포트 고정 설정과 분리된 자체 서버를 사용한다.
- `apps/canvas/package.json`의 `test:unit`, `test:integration`, `test:e2e`를 각 실행의 진입점으로 두고, 최상위 `package.json`에는 같은 이름 앞에 `canvas:`를 붙인 명령을 연결한다. 통합 명령은 Vitest 통합 프로젝트와 Playwright 브라우저 통합 프로젝트를 모두 실행한다. `apps/canvas/tsconfig.test.json`이 테스트 TSX와 설정 파일을 검사하는지 확인하고 ESLint 및 타입 검사와 함께 실행한다. 전체 이전까지 기존 명령의 사용처를 확인하고, 확인된 사용처가 새 명령으로 전환된 뒤 이전 실행기를 제거한다.
- Chromium의 CDP 입력이나 화면 크기 조작을 사용하는 사례는 Chromium 프로젝트에 유지한다. 표준 입력과 결과만 사용하는 ZIP 불러오기, 초점 복구, 파일 저장 등의 대표 시나리오를 WebKit과 Firefox에서도 검증할 수 있는지 확인한다. 런타임 또는 브라우저 지원 차이가 있으면 재현 조건과 제외 근거를 기록한다.
- 완료는 최상위에서 세 종류를 각각 실행하고 실패한 사례를 식별할 수 있으며, 빈 포트에서 운영 빌드에 접속하고 점유된 포트에서 실패가 보고되는 상태다. 설정 전환은 빌드, 서버 수명과 실행 결과로 검증하므로 TDD가 필요하지 않다.

### 4. 기존 테스트 이전과 핵심 사용자 시나리오 검증

**기존 테스트 이전 완료.** 전환 전 선언 178곳을 새 파일 위치와 대조했다. 업로드 테스트에서는 파일 읽기와 저장 호출의 교차 순서 검사를 선택 순서와 저장 결과 검증으로 정리했다. 프로젝트 생성, 편집 주소에 직접 접속, PNG 저장, ZIP 재불러오기와 새로고침을 한 흐름으로 검증하는 E2E를 추가했다. Chromium, Firefox와 WebKit에서 복원 전후 PNG가 바이트 단위로 일치했다. WebKit에서는 임시 세션의 IndexedDB 이미지 저장 제한이 재현돼 테스트마다 별도 디스크 프로필을 사용했다. 테스트 종료 시 해당 프로필을 삭제한다. [사용 환경](requirements.md#사용-환경)

- **편집과 저장.** 치수 입력과 배치 비율 조절을 번갈아 수행하면 두 값이 일치하고, 오래된 응답이 마지막 편집을 덮지 않는지 확인한다. 다른 탭에서 수정하거나 새로고침하면 최신 저장값을 표시하는지 확인한다. 메모 입력과 숨김, 객체 삭제 실패 뒤 복구는 화면 표시와 다시 조회한 배치로 판정한다. [이미지 배치](requirements.md#이미지-배치) [편집 조작](requirements.md#편집-조작) [로컬 프로젝트 관리](requirements.md#로컬-프로젝트-관리)
- **목록과 불러오기.** 생성 날짜가 없는 기존 프로젝트를 포함해 정렬과 검색이 확인을 누른 뒤 적용되는지 확인한다. 카드 한 곳의 미리보기가 지연되거나 실패해도 완료된 카드를 표시하는지 확인한다. 손상된 ZIP은 오류 확인 후 새 파일을 선택할 수 있는지, 정상 ZIP은 원본 이미지, 자르기, 메모 본문과 표시 설정이 복원되는지 확인한다. [로컬 프로젝트 관리](requirements.md#로컬-프로젝트-관리) [편집용 파일로 저장](requirements.md#편집용-파일로-저장) [프로젝트 목록 UI](requirements.md#프로젝트-목록-ui)
- **내보내기.** 미리보기가 준비되는 중에도 저장 입력으로 최종 생성을 시작하고 토스트를 닫은 뒤 파일을 받을 수 있는지 확인한다. 실제 PNG, SVG와 JPG에서 형식, 치수, 선택 범위, 불투명도 또는 메모 배경을 해당 형식에 맞게 판정한다. 저장 실패 뒤 재시도할 수 있고, 프로젝트를 전환했을 때 이전 내보내기의 응답이 새 프로젝트에 표시되지 않는지 확인한다. [이미지 파일로 저장](requirements.md#이미지-파일로-저장) [모바일 내보내기 UI](requirements.md#모바일-내보내기-ui)
- **시트와 토스트.** 시트의 기본 높이와 펼친 상태에서 미리보기 조작 조건을 확인한다. 닫힘 방식별 초점과 배경 조작 제한, 모바일 스와이프 중 본문 표시, 오류 알림과 저장 시작 알림을 확인한다. 토스트에 대한 현재 검사에서 자동 닫힘, 닫기 버튼과 스와이프를 보존한다. [모바일 바텀 시트](requirements.md#모바일-바텀-시트) [캔버스 토스트](requirements.md#캔버스-토스트)
- 테스트는 역할과 접근 가능한 이름으로 조작하고, 테스트가 다루는 대상에 따라 화면, 초점, 저장 후 재조회 값 또는 다운로드 파일 내용을 검증한다. 지연과 실패의 조건은 외부 연동 지점에서 재현하고, 동일한 의미를 갖는 이전 테스트의 검증 조건을 비교한다. 임의 대기 시간, 함수 호출 횟수나 DOM 구조에만 의존하는 판정, 여러 사례에 사용되지 않는 공통 fixture와 검사용 스크립트는 추가하지 않는다. 요구 동작이 사라지는 조건을 통제할 수 있는 대표 사례에서 판정이 실제로 실패하는지 확인한다. [테스트 코드](requirements.md#테스트-코드) [프런트엔드 테스트 지침](../developer-portfolio-f4b7/codes/frontend.md#테스트)
- 완료는 기존 테스트가 확인한 의미 있는 기대 결과가 새 환경에서도 모두 판정되고 새로 발견한 미검증 조건이 기록된 상태다. 유지할 동작의 이전은 기존 검사와 전환 후 검사를 비교한다. 조사 중 새로 발견한 서비스 결함을 고치는 경우 해당 수정 절차에서 실패를 먼저 재현하는 테스트의 필요성을 판단한다.

### 5. 재현성과 자동화가 검증하지 못한 조작 확인

**로컬 실행 결과.** 최상위 단위 검사 58건, 통합 검사 144건과 E2E 3건이 통과했다. 통합 집계에는 Vitest 21건과 Playwright 123건이 포함된다. 잠금 파일을 사용한 설치, 앱 및 테스트 타입 검사, ESLint와 운영 빌드도 통과했다. 앱 소스의 변경이 없고 전환 전후 빌드에서 JS와 CSS 파일명의 콘텐츠 해시가 일치했다.

**화면과 전환.** Chromium 1,440×900 및 390×844에서 목록, 작업면과 이미지 내보내기를 HTML 시안과 대조했다. 데스크톱 내보내기 패널은 시안과 같은 400px 너비였고, 모바일 시트의 기본 높이에서 상단은 시안과 서비스 모두 약 262px에 있었다. 두 화면에서 이미지 추가와 PNG 저장을 확인했다. 모바일에서는 저장으로 시트가 사라지고 토스트가 표시되는 흐름과, 닫기 버튼으로 시트를 닫은 뒤 목록 링크로 복귀하는 흐름도 확인했다.

FFmpeg로 25fps 녹화를 프레임 단위로 확인했다. 모바일에서 시트 상단이 약 563px, 262px를 거쳐 기본 위치에 정착했고 저장 뒤 시트가 사라진 다음 토스트가 표시됐다. 데스크톱 ZIP 알림은 오른쪽 스와이프 중 오른쪽 경계가 약 1,503px까지 이동해 1,440px 화면 밖의 약 63px가 잘렸다. 기존 스와이프 테스트의 통과와 이 표시 결과를 구분한다.

**응답성 표본.** 데스크톱의 목록 첫 접속과 재접속에서 새 프로젝트 버튼 확인 시점은 104ms와 31ms였다. 1,920×1,080 이미지 열 장과 메모 열 개를 가져온 Chromium 운영 빌드에서 편집 제목 표시까지 직접 접속 56ms, 새로고침 79ms를 기록했다. 휠 이동과 배율 버튼 조작 중 관찰한 35개 프레임 콜백 간격의 95백분위는 33.4ms, 최댓값은 50ms였고 PNG 저장이 완료됐다. 이 표본은 자동화 환경 한 번의 관찰이며 React 렌더링 횟수나 실기기 성능을 측정한 결과는 아니다.

**별도 확인 항목.** 실제 모바일 브라우저의 주소 표시줄, 시스템 키보드, 물리 터치와 터치패드 입력, 실제 배포 호스트의 직접 접속은 확인이 남았다. 로컬 브라우저 검사와 배포 호스트 검증의 범위는 [배포 이후 확인](#배포-이후-확인)에서 구분한다.

- 로컬과 CI에서 잠금 파일의 의존성, 저장소의 Node 및 pnpm 버전, 해당 Playwright 버전의 브라우저를 사용한다. 새 환경에는 `pnpm --filter @nwleedev/canvas exec playwright install chromium firefox webkit`으로 브라우저를 설치한다. CI가 구성되면 타입 검사, ESLint, 단위, 통합과 E2E를 개별 결과로 표시하고, 브라우저 실패에는 로그와 추적 자료를 보존한다. 현재 Canvas에 연결된 CI가 확인되지 않으므로 CI 공급자 설정과 CI에서의 실행 결과는 별도로 확인한다.
- 자동화에서 모의 화면 키보드와 CDP 입력으로 확인한 범위는 [기존 테스트 목록](references/test-scenarios.md)에 기록한다. 모바일 주소 표시줄이 접히는 동안의 시트 위치, 실제 입력기와 핀치, 데스크톱에서 토스트의 오른쪽 스와이프 중 잘림은 브라우저에서 추가로 확인한다. 시안 비교는 [UI 상세](requirements.md#ui-상세)의 적용 순서를 따른다. 첫 접속과 다수 이미지 편집은 [사용 환경](requirements.md#사용-환경)의 재현 조건에서 측정하고, 시트와 토스트의 전환은 FFmpeg로 프레임 단위까지 확인한다. 사용한 기기와 입력 조건, 예상과 실제 결과를 기록하고 반복 재현이 가능한 누락은 해당 테스트에 반영한다.
- 완료는 이전 실행기에 대한 명령과 `node:test` 가져오기가 제거되고, 세 테스트 종류가 직접 실행되며, 기존 검증과 새 판정의 대응 관계 및 기기별 확인 결과를 확인할 수 있는 상태다. 검증에 필요한 실제 기기나 브라우저를 사용할 수 없으면 확인하지 못한 동작과 조건을 기록한다. 환경 재현성 및 탐색 검증에는 TDD가 필요하지 않다.

## 내보내기와 토스트, 모바일 시트 표시 갱신

모바일에서는 `이미지 저장`을 누르면 최종 파일 생성을 시작하면서 시트와 오버레이를 즉시 닫고 캔버스에 `이미지 저장을 시작합니다.`를 표시한다. 토스트가 사라진 뒤에도 파일 생성을 계속한다. 두 기기 모두 파일명 아래에는 해상도만 표시한다. 캔버스와 프로젝트 목록의 토스트는 각각 최신 알림 하나를 최대 4초 동안 표시한다. 객체 속성과 내보내기 시트에는 같은 어두운 오버레이를 적용하고, 두 시트가 열린 동안 캔버스의 상단 조작을 숨긴다. [이미지 파일로 저장](requirements.md#이미지-파일로-저장) [모바일 내보내기 UI](requirements.md#모바일-내보내기-ui) [모바일 바텀 시트](requirements.md#모바일-바텀-시트) [캔버스 토스트](requirements.md#캔버스-토스트)

**범위와 현재 상태.** 공용 토스트, 이미지 추가 및 프로젝트 생성 오류, 모바일 시트 표시와 이미지 내보내기를 구현하고 네 화면의 통합 검증을 완료했다. 이전 플랜에 기록된 투명한 속성 시트 오버레이, 용량 표시 검사와 모바일 저장 뒤 시트 유지 시나리오는 당시 검증 기록이다. 현재 적용할 기준은 이 항목을 따른다.

**시안 대조.** `temps/canvas-ui/html/`의 네 화면을 기준으로 배치, 말단 조작과 상태 전환을 확인한다. 데스크톱 토스트의 배치, 데스크톱 내보내기 시안에 남은 용량 및 `계산 중` 표시와 모바일 기본 높이 시안의 흐린 슬라이더 및 초기화 버튼에는 최신 요구사항을 적용한다. 모바일 저장의 즉시 닫힘과 캔버스 토스트, 객체 속성 및 내보내기 시트의 같은 오버레이, 이미지 추가 결과별 알림과 프로젝트 생성 실패 알림은 시안에서 확인한 흐름을 재현한다. [UI 상세](requirements.md#ui-상세)

브라우저 검사는 역할, 이름과 레이블로 사용자가 조작하는 요소를 찾는다. 응답의 지연과 실패는 기존 Worker, 브라우저 또는 저장소 연동 지점에서 재현한다. 테스트는 화면, 포커스, 저장한 프로젝트와 다운로드 파일을 검증한다. 테스트 전용 식별자나 서비스의 테스트용 분기를 추가하지 않는다. [테스트 지침](../developer-portfolio-f4b7/codes/frontend.md#테스트)

### 1. 공용 토스트의 표시 수명과 스와이프

**변경 전 검증.** 린트, 타입 검사와 단위 테스트 77건이 통과했다. 기존 ZIP은 유효한 파일을 다운로드했으나 안내를 닫는 버튼과 데스크톱 스와이프 닫힘을 확인하는 새 브라우저 검사 두 건은 실패했다.

**구현 검증.** 유효한 ZIP 다운로드를 포함한 브라우저 검사 네 건이 통과했다. X 클릭과 Enter, 데스크톱 오른쪽 스와이프와 짧은 이동의 복귀, 모바일 상하 스와이프와 터치 취소 후 복귀, 내보내기 패널에 가려진 동안의 만료를 확인했다. 모바일 하향과 데스크톱 오른쪽 드래그 중에는 도구 모음에 포커스를 둘 수 없었고 알림을 닫은 뒤에는 다시 사용할 수 있었다.

**배치 변경 전 확인.** ZIP 다운로드 시 모바일 토스트는 화면 가운데에 정렬됐다. 데스크톱 토스트는 도구 모음 왼쪽에 표시되어 새 세로 배치 검사에서 실패했다.

**배치 변경 후 검증.** 데스크톱 토스트는 파일 도구 모음 아래 8px에 표시됐고 양쪽 오른쪽 끝은 화면 좌표 1,422px에 일치했다. 표시 전후의 도구 모음 좌표와 크기도 일치했다. 390px Chromium과 320px WebKit에서 모바일 토스트의 가로 중앙은 각각 195px과 160px이었으며, 토스트와 하단 도구 모음 사이의 간격은 18px이었다. ZIP 다운로드, 알림 닫기와 스와이프를 포함한 집중 검사 네 건이 통과했다.

- **대상과 코드 작성 기준.** `shared/ui`에 단일 알림 표시, 만료와 입력을 담당하는 공용 UI를 추가한다. 캔버스에는 토스트 표시 영역 하나를 배치하고 `features/project-archive/project-download.tsx`의 기존 ZIP 다운로드 요청 안내를 첫 사용처로 연결한다. ZIP 준비, 실패와 재시도는 기존 기능 모듈에서 관리한다. 알림 문구와 종류는 입력을 처리하는 기능에서 결정하고, 컴포넌트 Props에는 표시와 조작에 쓰는 값만 전달한다. 상위 화면에 기능 상태를 중계하는 Props나 JSX Props를 추가하지 않는다. 활성 알림, 만료와 포인터 입력의 상태를 중복 저장하지 않는다. 포인터 이동 중 변위와 불투명도를 반영할 때 편집기 전체를 다시 렌더링하지 않는다. 제스처의 입력 범위는 토스트 표면으로 제한하고 X 버튼의 클릭 및 키보드 조작을 유지한다. 알림을 교체하거나 종료할 때 이전 타이머, 프레임과 포인터 구독을 정리한다. 관찰 함수를 추가하는 경우 `unsubscribe()`를 반환하고 관찰을 시작한 쪽에서 해제한다. [React 합성과 상태](requirements.md#react-합성과-상태) [프론트엔드 설계 규칙](../developer-portfolio-f4b7/codes/frontend.md#설계-규칙)
- **시안과 완료 기준.** 따뜻한 밝은 배경, 짙은 글자, 상태 아이콘과 `알림 닫기` 버튼을 대조한다. 모바일은 하단 도구 모음 위에서 화면의 가로 중앙에 맞추고 아래에서 올라오게 한다. 데스크톱은 파일 도구 모음 아래에서 오른쪽 끝을 맞추고 오른쪽에서 들어오게 한다. 토스트를 표시하거나 제거해도 도구 모음의 위치를 유지한다. 위치와 불투명도 전환은 지연 없이 160ms `ease-in`을 적용한다. 생성부터 마지막 페이드까지 4초다. 시트 또는 Offcanvas가 열리면 같은 위치에서 가려지고 만료 시각은 유지된다.
- **브라우저 TDD.** 기존 ZIP 내려받기 시나리오에서 복원할 수 있는 파일과 접근 가능한 다운로드 요청 안내를 확인한다. 토스트가 표시되기 전후의 도구 모음 위치, 데스크톱에서 도구 모음과 토스트의 오른쪽 끝 및 세로 간격, 모바일에서 화면과 토스트의 가로 중심 및 도구 모음과의 세로 간격을 대조한다. 다시 다운로드해 알림 하나만 보이는지 확인하고, 제어한 시계로 가려진 시간까지 포함한 만료와 교체 후 만료 시점을 검증한다. X에 대한 포인터와 키보드 입력, 50% 직전과 경계에서 손을 뗐을 때의 복귀와 닫힘, 80% 이동 제한, 터치 취소를 검사한다. 모바일 상하, 데스크톱 좌우를 실제 입력으로 검증한다. 모바일 하향과 데스크톱 오른쪽 드래그에서 해당 도구의 입력을 차단하고 배경 조작, 캔버스 시점과 객체 배치가 바뀌지 않는지 확인한다. 입장 방향, 위치를 유지하는 X 및 자동 닫힘, 이동을 계속하는 스와이프 닫힘은 실제 표시 프레임으로 대조한다. [캔버스 토스트](requirements.md#캔버스-토스트) [테스트 지침](../developer-portfolio-f4b7/codes/frontend.md#테스트)

### 2. 이미지 추가와 프로젝트 생성 오류 연결

**변경 전 검증.** 전체 실패와 재선택, 부분 실패와 프로젝트 재열기, 기존 ZIP 안내 교체, 연속 프로젝트 생성 실패의 안내 만료를 확인하는 브라우저 검사 네 건은 기존 인라인 안내에서 실패했다.

**구현 검증.** 브라우저 검사 네 건이 통과했다. 손상 파일만 선택한 뒤 같은 이름의 정상 파일을 다시 추가했다. 입력 순서와 관계없이 부분 실패에서 정상 이미지가 저장되고 프로젝트를 다시 열어도 유지됐다. 연속 생성 실패에서도 기존 카드가 남았고 다시 생성할 수 있었다.

- **대상과 코드 작성 기준.** 절차 1의 표시 인터페이스에 `features/edit-project/ui/image-upload.tsx`의 이미지 추가 결과, `app/router/index.tsx`와 `pages/projects/ui/projects-page.tsx`의 생성 결과를 연결한다. 기존 이미지 추가 결과에서 전체 실패와 일부 실패를 구분하고, 정상 이미지의 저장과 마지막 이미지 선택을 유지한다. 업로드 오류가 한 번만 표시되게 하면서 파일 다시 선택, 추가 중 표시와 목록 조회 실패의 복구 흐름을 유지한다. 프로젝트 생성은 라우트 Action에서 처리한다. 같은 오류가 연속으로 발생해도 각 실패 응답을 한 번씩 반영하고 목록 시안의 위치에서 최신 토스트를 표시한다. 호출부가 사용하는 하위 모듈은 공개 진입점에서 참조하며 기능별 응답 객체를 페이지나 위젯에 통째로 전달하지 않는다. [코드 구조](requirements.md#코드-구조) [프론트엔드 설계 규칙](../developer-portfolio-f4b7/codes/frontend.md#설계-규칙)
- **브라우저 TDD.** `inspector.test.ts`에서 손상 이미지와 정상 이미지의 조합을 바꿔 `이미지를 불러오지 못했습니다.`와 `일부 이미지를 불러오지 못했습니다.`를 확인한다. 일부가 실패했을 때 정상 이미지가 캔버스와 다시 연 프로젝트에 남고, 전부 실패했을 때 새 객체가 생기지 않으며 다시 선택해서 추가할 수 있어야 한다. 다른 알림이 표시된 상태에서 이미지 추가 실패가 발생하면 새 문구만 표시되어야 한다. `project-list.test.ts`에서는 기존 저장소 연결에서 프로젝트 생성 실패를 재현하고 목록과 카드가 유지되는지, 같은 실패를 연속으로 받아도 위치가 같은 알림 하나만 보이고 두 번째 실패부터 4초 뒤 사라지는지, 정상 응답 뒤 새 프로젝트로 이동하는지 확인한다. [프로젝트 목록 UI](requirements.md#프로젝트-목록-ui) [캔버스 토스트](requirements.md#캔버스-토스트) [테스트 지침](../developer-portfolio-f4b7/codes/frontend.md#테스트)

### 3. 모바일 시트 배경, 상단 조작과 미리보기 조작

**변경 전 화면.** 390×844 Chromium에서 운영 빌드를 검증했다. 객체 속성 시트의 배경은 투명했고 내보내기 시트의 배경은 `rgb(19 14 21 / 33%)`였다.

**변경 전 브라우저 검사.** 내보내기 시트의 상단 조작 숨김과 포커스 복귀는 통과했다. 객체 속성 시트 기본 높이에서 파일 조작이 보였고, 내보내기 배율 트랙의 기본 및 펼친 높이 화면 픽셀이 달라 두 검사가 실패했다.

**구현 검증.** 집중 브라우저 검사 세 건이 통과했다. 속성 및 내보내기 시트의 두 높이에서 상단 조작을 숨겼고, 닫기 후 포커스와 편집 도구를 복원했다. 초기화와 배율은 기본 높이에서 입력을 받지 않았고 두 높이에서 배율 트랙의 같은 위치를 캡처한 픽셀이 일치했다.

- **대상과 코드 작성 기준.** `shared/ui/mobile-sheet.tsx`와 공용 스타일의 React Aria 시트 동작을 사용한다. `widgets/editor-canvas/ui/editor.tsx`와 `editor.css`에서 기존 시트 표시 상태에 맞춰 상단 조작을 숨기고 닫힌 뒤 다시 표시한다. 포커스를 받을 기존 요소의 수명을 유지하고 모달 해제 뒤 포커스를 복귀시킨다. 객체 속성과 내보내기는 같은 배경 색상 토큰을 사용하고, 필터와 ZIP은 각 화면의 어두운 오버레이를 유지한다. `features/export-image/ui/export-preview.tsx`와 해당 스타일에서 배율 슬라이더와 초기화 버튼의 실제 비활성 상태를 유지하면서 기본 높이의 표시 색상과 불투명도를 펼친 높이와 일치시킨다. 높이는 공용 시트가 제공하는 상태에서 읽고 화면별로 복제하지 않는다. 화면 배치에 쓰는 값은 기존 Props와 상태에서 계산하고 CSS 배치는 토큰과 기존 Flex 및 Grid를 활용한다. [모바일 바텀 시트](requirements.md#모바일-바텀-시트) [모바일 내보내기 UI](requirements.md#모바일-내보내기-ui) [프론트엔드 설계 규칙](../developer-portfolio-f4b7/codes/frontend.md#설계-규칙)
- **브라우저 TDD와 화면 대조.** `inspector.test.ts`와 `mobile-export.test.ts`에서 기본 높이와 펼친 높이 모두 홈, 제목과 파일 조작의 가시성 및 입력 차단을 확인한다. X, 바깥 탭과 스와이프의 각 닫힘 규칙 뒤 상단 조작과 포커스가 돌아오고 선택한 객체와 캔버스 시점이 유지되어야 한다. 기본 높이의 배율과 초기화는 터치 및 키보드로 실행되지 않고, 펼친 뒤 조작하면 배율이 바뀌고 초기화된다. 기존 핀치, 스크롤, 짧은 화면과 키보드 포커스 검사도 실행한다. 덮개 픽셀과 트랙, 손잡이, 배율 표시 및 초기화의 정지 화면 색상은 별도 브라우저 시각 대조로 확인한다. [테스트 지침](../developer-portfolio-f4b7/codes/frontend.md#테스트)

### 4. 공통 파일 정보와 모바일 최종 파일 생성의 분리

**변경 전 검증.** 브라우저 검사 8건 중 데스크톱 파일 형식, 치수와 픽셀 검사는 통과했다. 데스크톱 생성 중과 네 모바일 화면의 생성 완료 후 용량 표시가 남았고, 모바일 한도 상세에 현재 바이트가 표시됐다. 모바일 시트가 열릴 때 최종 PNG 생성 요청 두 건이 실행됐다.

**구현 검증.** 집중 브라우저 검사 네 건이 통과했다. 두 화면의 파일 정보에서 해상도와 파일명을 확인했다. 모바일에서 PNG, SVG, JPG와 JPG 품질을 바꾸는 동안 최종 파일 요청은 없었고 저장 입력에 지정한 품질의 JPG와 실제 치수가 저장됐다. 데스크톱 전체 및 선택 범위의 PNG, SVG, JPG 결과와 모바일 한도 상세 왕복을 확인했다.

- **대상과 코드 작성 기준.** `features/export-image/ui/export-file.tsx`와 스타일에서 파일명 아래에 해상도를 표시하고 바이트 표기, 구분 기호와 용량 계산 안내를 제거한다. 한도 상세에서는 치수, 픽셀 수와 파일 상한을 확인할 수 있게 한다. `ui/image-export.tsx`, `model/use-preview.ts`에서 미리보기 준비와 모바일 최종 파일 요청을 분리한다. 형식, 품질과 범위는 파일명과 함께 저장 입력 시점에 확정하고 모바일 저장 명령은 이벤트에서 실행한다. 화면용 미리보기에 기존 Worker와 요청 취소 기능을 활용한다. 출력 크기, 픽셀 수와 64 MiB 검사는 기존 규칙을 재사용하고, 데스크톱의 범위 적용 및 취소, 현재 설정에 대한 저장 허용과 오류 복구를 유지한다. 브라우저 URL과 Worker의 수명은 이를 생성하는 기능에서 관리한다. 최신 요청이 아닌 결과를 현재 미리보기나 다른 프로젝트에 반영하지 않는다. [이미지 파일로 저장](requirements.md#이미지-파일로-저장) [데스크톱 출력 범위 조절 UI](requirements.md#데스크톱-출력-범위-조절-ui) [프론트엔드 설계 규칙](../developer-portfolio-f4b7/codes/frontend.md#설계-규칙)
- **브라우저 TDD.** `export.test.ts`와 `mobile-export.test.ts`에서 PNG, SVG 및 JPG 파일명과 해상도를 확인하고, 로딩과 완료 모두 파일 정보에 용량이나 계산 문구가 없는지 검사한다. 미리보기만 열거나 형식 및 JPG 품질을 변경했을 때 모바일의 최종 파일 생성이 시작되지 않는지 기존 생성 인터페이스에서 확인한다. 실제 런타임의 다운로드 이벤트를 기다린 뒤 파일 스트림을 열어 PNG 헤더와 픽셀, SVG 치수와 이미지 및 메모, JPG 형식과 품질 변경의 반영을 기존 검사 방식으로 확인한다. 데스크톱의 범위 적용 및 취소, 파일 한도 상세 왕복과 초기화도 확인한다. 용량 문구를 확인하던 기존 검증은 해상도, 다운로드 결과와 한도 검증으로 갱신한다. [테스트 코드](requirements.md#테스트-코드) [테스트 지침](../developer-portfolio-f4b7/codes/frontend.md#테스트)

### 5. 모바일 저장 진입, 즉시 닫힘과 실패 안내

**변경 전 검증.** 미리보기와 최종 파일 요청을 분리한 뒤에도 저장 입력에서 시트가 유지됐다. 다운로드 요청 실패는 시트 안에 표시됐고 캔버스에는 저장 시작 및 실패 안내가 표시되지 않았다.

**구현 검증.** 집중 브라우저 검사 일곱 건이 통과했다. 미리보기 디코딩을 보류한 상태에서 저장을 누르면 첫 프레임에 시트와 오버레이가 제거됐고 파일 메뉴와 저장 시작 안내가 표시됐다. 알림을 닫은 뒤 실제 PNG가 저장됐고, 늦게 완료된 디코딩은 다시 연 SVG 미리보기를 변경하지 않았다. 중복 저장 차단, 저장 시점의 JPG 값, 출력 너비 12,289px 제한, 64 MiB 파일 허용 및 초과 차단, 인코딩 실패 후 재시도와 프로젝트 이탈 시 이전 결과 차단을 확인했다.

- **대상과 코드 작성 기준.** 절차 1, 3, 4가 완료되면 `features/export-image/model/use-export-session.ts`, `ui/image-export.tsx`와 `ui/export-panel.tsx`의 저장 진입 및 닫힘을 연결한다. 내보내기 기능에서 진행 중인 파일 생성과 미리보기 디코딩의 수명을 시트 표시와 분리한다. `이미지 저장` 입력에서 파일 생성, 즉시 닫기와 시작 안내를 실행한다. 시작 토스트에는 왼쪽에 움직이지 않는 알림 아이콘을 표시한다. 진행 중인 미리보기 디코딩과 파일 생성은 서로 기다리지 않으며 늦은 미리보기 응답은 닫힌 시트나 새 요청을 변경하지 못한다. 저장 상태를 여러 화면에 복제하거나 Effect에서 저장을 다시 실행하지 않는다. 공용 시트의 즉시 닫기 방식과 브라우저 다운로드 함수를 재사용한다. 파일 생성 또는 다운로드 요청 실패나 용량 초과는 캔버스 토스트에 표시한다. 토스트 제거와 파일 생성은 독립적으로 처리하고 프로젝트 이탈 뒤 이전 결과를 새 화면에 반영하지 않는다. [이미지 파일로 저장](requirements.md#이미지-파일로-저장) [모바일 내보내기 UI](requirements.md#모바일-내보내기-ui) [프론트엔드 설계 규칙](../developer-portfolio-f4b7/codes/frontend.md#설계-규칙)
- **브라우저 TDD.** `mobile-export.test.ts`에서 먼저 필요한 곳에 미리보기 응답을 지연시킨다. 화면에 준비 상태를 표시한 채 사용자가 저장하면 시트와 오버레이가 다음 표시 프레임에 제거되고 상단 조작 및 포커스가 돌아와야 한다. 저장 파일의 생성 및 다운로드를 미리보기 응답보다 먼저 완료시켜 시작 토스트, 파일명, 실제 형식과 치수를 확인한다. 별도로 파일 생성을 지연시키고 시작 토스트를 닫아도 다운로드가 완료되는지 확인한다. 시트를 다시 활성화하거나 설정을 바꿔도 진행 중인 파일은 저장을 눌렀을 때의 형식과 품질을 사용하고, 진행 중 같은 저장 입력을 반복해도 다운로드가 중복되지 않아야 한다. 출력 치수 초과는 저장 전에, 64 MiB를 초과하는 결과는 생성 뒤 검사한다. 한도 내 파일과 한도 초과, 인코딩 또는 다운로드 요청 실패를 구분해 다운로드 유무와 오류 안내, 재시도 결과를 검증한다. 토스트 문구만으로 저장 성공을 판정하지 않는다. [테스트 지침](../developer-portfolio-f4b7/codes/frontend.md#테스트)

### 6. 통합 화면과 성능 확인

**변경 전 계측.** 1440×900 Chromium에서 1,920×1,080 PNG 10장과 메모가 있는 프로젝트를 ZIP으로 복원했다. 세 차례 캔버스 이동에서 최대 프레임 간격은 각각 16.8ms였고 React 커밋은 32회, 31회와 31회였다. 이후 내보내기 입력부터 데스크톱 미리보기 표시까지 836ms가 걸렸다. HTML 시안 네 화면의 저장 및 오류 안내를 25fps로 녹화해 변경 후 화면과 대조한다.

**운영 빌드 화면 대조.** 5173에서 데스크톱과 모바일의 캔버스 및 프로젝트 목록을 확인했다. HTML 시안 351프레임과 운영 빌드 408프레임을 FFmpeg로 추출했다. 객체 속성과 내보내기의 어두운 배경, 기본 높이와 펼친 높이의 배율 및 초기화 표시, 저장 뒤 시트 제거와 토스트 진입, 프로젝트 생성 실패의 하단 안내, 데스크톱 Offcanvas의 저장 후 유지를 확인했다.

**프레임과 다운로드 계측.** 모바일 Chromium의 터치와 WebKit의 키보드 저장 검사에서 입력 확정 후 첫 관찰 프레임인 13.3ms와 11ms에 각각 시트가 제거되고 토스트가 표시됐다. 784×546 PNG 다운로드 이벤트는 조작 재생 시작부터 각각 65ms와 42ms에 수신했다. 토스트는 처음 화면 하단 방향으로 10px 떨어진 위치에서 시작해 연속 프레임으로 기본 위치에 도달했다. WebKit에서 첫 표시가 정지한 화면으로 시작하던 현상은 CSS `@starting-style` 적용 후 재현되지 않았다. Chromium에서 토스트의 12단계 터치 이동 중 React 커밋은 한 번이었다.

**편집 응답성 비교.** 같은 1,920×1,080 PNG 10장과 메모, 화면 크기와 마우스 입력으로 세 차례 계측했다. 변경 후 최대 프레임 간격은 16.8ms, 16.8ms와 16.7ms였고 React 커밋은 32회, 31회와 31회였다. 데스크톱 미리보기는 같은 실행에서 836ms에 표시됐다. 모바일 검증은 Chromium과 일반 프로필의 Playwright WebKit 에뮬레이션에서 진행했다.

**최종 검증.** 브라우저 검사 141건, 단위 검사 77건, 타입 검사, ESLint와 운영 빌드가 통과했다. 브라우저 검사에는 320px 모바일, 낮은 가로 화면, 글자 확대 200%, 모션 감소, 시트 포커스 및 캔버스 편집 회귀가 포함됐다. Android Brave와 iOS Safari 실기기 검증은 남아 있다.

- **TDD 미적용.** 5173에서 운영 빌드로 네 HTML 시안과 구현 화면의 배치, 버튼과 입력 색상, 시트 전환과 오류 안내를 대조한다. 390×844 모바일과 1440px 데스크톱에 더해 320px 모바일, 낮은 가로 화면, 글자 확대 200%와 모션 감소 환경을 확인한다. 객체 속성과 메모 설정, 캔버스 이동과 확대, Offcanvas 너비와 범위 적용 및 취소, 폼 포커스 및 화면 키보드, 프로젝트 검색 및 정렬, 카드 미리보기, ZIP 확인과 불러오기 중 보호에 기존 검사를 실행한다. 실기기 Android Brave와 iOS Safari에서는 생성 뒤 다운로드가 시작되는지, 시트의 닫힘과 포커스가 브라우저 주소창 및 키보드 변화에 영향을 받는지 확인한다. 실행할 기기가 없으면 브라우저 에뮬레이션의 확인 범위를 기록한다. [기본 기준](requirements.md#기본-기준) [UI 조작의 응답성과 렌더링](requirements.md#ui-조작의-응답성과-렌더링) [테스트 지침](../developer-portfolio-f4b7/codes/frontend.md#테스트)
- **완료 기준.** 시트의 첫 표시, 저장 입력 뒤 시트 제거와 다운로드 요청까지의 시간을 각각 기록한다. 같은 화면과 1,920×1,080 이미지 10장 및 메모로 적용 전후의 편집 응답성을 비교한다. 토스트 드래그와 파일 생성 중의 프레임 간격 및 React 커밋은 별도로 계측한다. 캔버스의 기존 `lint`, `typecheck`, `test`, `test:browser`와 `build`를 실행하고 위 절차별 검사에서 실제 파일, 포커스 및 상태 전환이 확인돼야 한다. 유지할 출력이나 기존 UI 조작에 차이가 발생하면 해당 절차의 완료를 보류한다. [정량 개선 기록](requirements.md#정량-개선-기록) [저장소 개발 지침](../../dev/README.md)

## 모바일 시트의 첫 열림 전환

모바일 이미지 속성, 이미지 내보내기, 프로젝트 필터와 ZIP 불러오기 시트가 처음 활성화될 때 화면 하단에서 기본 높이까지 연속해서 이동한다. [모바일 바텀 시트](requirements.md#모바일-바텀-시트)

1. **비교 기준 확인 완료.** 공식 예제는 화면 아래에서 나타나 같은 방향으로 이동하며 0.33초가량에 정착했다. 기존 캔버스에서는 첫 표시 프레임에 시트가 기본 높이로 이동했다. 같은 화면에서 브라우저 기본 스크롤을 끝까지 진행한 후보는 이전 비교 기준보다 느렸다. [React Aria Sheet 재도입](#react-aria-sheet-재도입)
2. **공용 전환 적용 완료.** 활성화와 재활성화에서 시트가 화면 하단부터 이동했다. 기존 브라우저 조작이 이동 중의 좌표를 먼저 읽을 수 있어 실제 화면에서 조작 대상이 표시된 뒤 위치를 확인하도록 검사 준비를 조정했다. 속성의 비율 조절, 키보드와 X 닫힘, 필터 검색과 정렬, 내보내기 미리보기 조작을 포함한 집중 검사 11건이 통과했다. [프런트엔드 설계 규칙](../developer-portfolio-f4b7/codes/frontend.md#설계-규칙)
3. **통합 검증 완료.** 5173에서 네 시트의 기본 높이와 주요 조작 요소의 배치를 모바일 HTML 시안과 대조했다. 펼쳤을 때는 기존 React Aria 방식에 따라 네 시트의 위에 32px 여백이 남는다. 화면 높이 300px와 글자 확대 200% 조건에서 열림 중 ZIP 다시 선택 버튼으로 포커스를 옮기면 버튼 일부가 가려졌다. 기본 높이 도달 뒤 포커스가 있는 요소가 화면 안에 표시되도록 필요할 때 시트 본문을 스크롤한다. 같은 조건에서 버튼이 표시되고 키보드로 조작할 수 있음을 확인했다. 브라우저 검사 123건과 단위 검사 77건, 타입 검사, 린트와 운영 빌드가 통과했다. [프런트엔드 테스트 지침](../developer-portfolio-f4b7/codes/frontend.md#테스트)

390×844 Chromium에서 같은 입력을 세 번씩 실행했다. 필터에서 첫 표시와 기본 높이 도달은 65~67ms와 148~150ms, 이미지 속성은 65~68ms와 148~151ms, 내보내기는 81~83ms와 165~167ms, ZIP 불러오기는 파일 선택 후 61~67ms와 143~151ms였다. React Aria 재도입 전의 기본 높이 도달은 같은 순서로 177~186ms, 180~199ms, 193~196ms, 170~175ms였다. 직전 버전의 필터는 61~67ms에 기본 높이로 즉시 이동했다. WebKit 필터는 30~47ms에 표시를 시작했고 113~129ms에 도달했다.

Chromium 녹화에서 필터 시트 상단의 픽셀은 843px, 802px, 690px, 572px와 518px에 나타났다. 마지막 구간에서 이동량이 감소했고 같은 시트 색상이 화면 하단까지 이어졌다. 모션 감소에서는 표시와 정착이 같은 프레임에 이루어졌다. 열림 도중 바깥을 탭하면 시트가 즉시 사라졌고, Escape로 닫으면 시트가 화면 밖으로 이동한 뒤 두 경우 모두 실행 버튼에 포커스가 복귀했다. 실제 Android와 iOS 기기에서의 전환은 검증하지 않았다.

필터를 세 번 활성화해 React 커밋을 계측했다. 시트가 이동하는 동안 매번 같은 프레임에서만 커밋 두 건을 관측했다. 여러 이동 프레임에서 반복되는 React 커밋은 관측되지 않았다.

## React Aria Sheet 재도입

모바일의 이미지 속성, 이미지 내보내기, 프로젝트 필터와 ZIP 불러오기는 React Aria `Sheet` 기반 공용 바텀 시트를 사용한다. 화면별 기본 높이와 배치는 모바일 HTML 시안을 기준으로 한다. [모바일 바텀 시트](requirements.md#모바일-바텀-시트) [UI 상세](requirements.md#ui-상세)

공식 예제의 펼친 높이, 상단 여백과 하향 스와이프 닫힘을 대조한다. X와 바깥 탭은 입력 확정 직후 시트와 오버레이가 함께 사라지는지 검증한다. 처음 기본 높이에 도달하는 시간은 별도로 계측해 변경 전보다 빠른지 확인한다. [공식 Snap points 예제](https://react-aria.adobe.com/Sheet#snap-points)

### 1. 비교 기준과 적용 버전 확인

**TDD 미적용.** 이전 측정과 설치된 1.22.1 및 재도입 후보 1.23.0의 공개 API를 확인한다. 현재 캔버스와 공식 `Show place` 예제에서 같은 기기, 브라우저, 화면 크기, 모션 설정과 입력 방식으로 시트 열기, 위쪽 스와이프와 아래쪽 스와이프를 비교한다. 기본 높이가 다른 화면은 실제 높이와 이동 거리를 함께 기록한다. [이전 브라우저 비교](#열림과-닫힘-속도-및-본문-표시-개선)

첫 표시, 기본 또는 펼친 높이 도달, 시트와 오버레이 제거, 편집 도구와 포커스 복귀를 각각 확인한다. 공개 기능으로 스와이프 닫힘과 X 및 바깥 탭의 즉시 닫힘을 함께 제공할 수 있는지 확인한다. Android Brave의 주소창이 표시된 경우와 접힌 경우를 구분하고, iOS Safari에서는 화면 키보드와 닫힘을 확인한다. 적용 후보, 비교 조건과 실기기 확인 범위를 기록하면 공용 컴포넌트의 전환을 시작할 수 있다. [정량 개선 기록](requirements.md#정량-개선-기록)

**비교 기준 확인.** 390×844 터치 환경에서 기본 높이 도달을 세 번씩 계측했다. 현재 필터는 Chromium에서 179~202ms, WebKit에서 208~227ms였다. 공식 예제는 각각 312~313ms와 229~253ms였다. 두 시트의 기본 높이는 326px와 280px다. 공식 예제의 확인 범위는 공개 문서에 배포된 화면이며 라이브러리 패키지의 버전별 실행을 대신하지 않는다. 현재 설치된 1.22.1로 공용 컴포넌트를 먼저 검증한다. 1.23.0은 이전 비교에서 WebKit 닫힘 지연이 확인되어 별도 비교 대상으로 둔다. Android Brave의 녹화가 있으며 새 빌드를 실행할 실기기는 확인하지 못했다.

**열림 개선 후보 확인.** 390×844 브라우저에서 React Aria 1.22.1의 464px 기본 높이를 별도로 비교했다. 시트의 첫 스크롤을 감지한 뒤 브라우저의 `scrollIntoView`로 기본 위치의 요소를 표시하면, 기본 높이 정착은 Chromium에서 384ms에서 65ms로, WebKit에서 212ms에서 26ms로 줄었다. 두 브라우저 모두 기존 문서 스크롤 400px을 유지했고 포커스는 대화상자로 이동했다. 첫 스크롤 전에 같은 이동을 실행하면 Chromium에서 포커스가 시트로 들어가지 않았다. 이미지 속성에서 같은 정착과 포커스를 재검증한다.

### 2. 공용 컴포넌트와 이미지 속성 전환

`shared/ui/mobile-sheet.tsx`, `mobile-sheet.css`와 이미지 속성 연결을 전환한다. 공용 컴포넌트는 React Aria `Sheet`의 공개 기능으로 높이 전환, 모달 표시와 포커스를 제공한다. 입력별 닫힘이 완료될 때까지 배경 조작 차단을 유지한다. 이미지와 메모의 입력값 및 저장은 편집 기능에서 관리한다. HTML 시안의 투명 오버레이, 핸들, 썸네일, 파일명, 탭과 치수 입력의 배치를 기본 높이, 이동 중과 펼친 높이에서 대조한다. [모듈과 의존성](requirements.md#모듈과-의존성) [React 합성과 상태](requirements.md#react-합성과-상태) [프런트엔드 설계 규칙](../developer-portfolio-f4b7/codes/frontend.md#설계-규칙)

**브라우저 TDD.** `inspector.test.ts`에서 시트 상단을 위로 드래그하면 설정이 순차적으로 드러나고, 펼친 뒤에도 시트 위에 여백이 남는지 확인한다. 펼친 시트의 핸들 주변을 탭했을 때 높이를 유지해야 한다. 하향 스와이프로 닫으면 핸들과 본문이 함께 아래로 이동한다. X와 바깥 탭은 입력이 확정된 뒤 첫 표시 프레임에 시트와 오버레이가 함께 제거되는지 검증한다. 각 입력에서 편집 도구와 포커스가 복귀하고 파일 메뉴와 캔버스 시점이 그대로인지 확인한다.

화면 키보드가 열린 상태에서 치수 입력과 커서가 가려지지 않는지 확인하고, 메모 탭으로 바꾼 뒤 시트 위치와 편집값을 대조한다. 기존 브라우저 검사에서 시트가 화면 상단에 닿는지 확인하던 조건은 펼친 높이와 상단 여백 기준으로 갱신한다. 뷰포트 변경 중 위치와 화면 하단 픽셀을 재검증한다. 이미지 속성의 표시, 입력과 닫힘 검증이 통과하면 나머지 화면을 전환한다. [테스트 코드](requirements.md#테스트-코드) [프런트엔드 테스트 지침](../developer-portfolio-f4b7/codes/frontend.md#테스트)

**변경 전 회귀 검사.** 현재 서비스는 X와 바깥 탭 뒤 첫 표시 프레임에 시트 및 오버레이가 남았다. 스와이프로 펼쳤을 때에는 핸들 주변 탭 뒤에도 위치를 유지했으나 상단 여백이 없었다. 기존 배경 차단과 시트 닫힘 뒤 ZIP 저장 조작은 통과했다.

**갱신된 후보의 집중 검증.** 390×844 Chromium 운영 빌드에서 기본 높이 정착은 기존 181~199ms에서 64~66ms로 줄었다. X와 바깥 탭은 입력 뒤 처음 관찰한 14~16ms 프레임에 시트와 오버레이가 함께 제거됐다. HTML 시안과 후보의 기본 높이에서 제목, 닫기와 탭의 위치가 일치했다. 펼친 높이에서는 후보의 같은 요소가 위쪽 여백만큼 32px 아래에 표시됐다.

화면 높이가 104px 바뀌는 위아래 드래그에서 시트 위치와 화면 하단 픽셀을 확인했다. 320×280에서 Tab으로 높이 입력을 편집했고, 화면 키보드와 메모 탭을 오가며 입력값이 유지되는지도 확인했다. 바깥 영역은 시트의 네이티브 스크롤 영역에서 분리해 배경에서 시작한 팬과 핀치로 시트나 캔버스가 이동하지 않도록 했다. 5173에서 속성 브라우저 검사 36건 및 ESLint, 타입 검사와 운영 빌드가 통과했다.

**이전 적용 검증.** 화면 전체까지 펼치고 X와 바깥 탭에서도 닫힘 효과를 적용한 후보를 확인했다. 390×844 Chromium에서 후보의 제목과 탭 위치는 기본 높이와 전체 높이 모두 HTML 시안과 일치했다.

기존 빌드와 후보의 운영 빌드에서 같은 기본 높이를 적용해 세 번씩 정착 시간을 계측했다. 손가락을 뗀 뒤 기존 빌드는 181~199ms, 후보는 398~400ms에 정착했다. 후보에서 X와 바깥 탭으로 닫았을 때 시트는 330~331ms에 제거됐다. 편집 도구와 문서 스크롤은 시트 제거 뒤 복구됐다.

React Aria Components 1.22.1은 내부 스크롤 컨테이너를 브라우저의 부드러운 스크롤로 이동시킨다. 진입과 퇴장, 스냅 이동 시간을 설정하는 공개 옵션이 없다. 적용 후보는 변경 전보다 빠르게 기본 높이에 도달하는 기준을 충족하지 못했다.

`Sheet` 내부는 시트 배치의 시작 위치에 동적 뷰포트 높이인 `100dvh`를 사용한다. 드래그 중 화면 높이를 104px 늘리자 시트 상단이 104px 내려갔고, 화면 높이를 104px 줄이자 시트 상단이 104px 올라갔다. `overscrollPadding`을 적용한 비교에서는 기본 스냅 위치가 바뀌었다. 320×280에서 Tab으로 높이 입력란에 도달해도 입력란 전체가 표시되지 않았다. 기본 높이 정착, 화면 높이 변경 중 위치 유지와 입력란 접근은 모두 2단계 적용 조건이다. [공용 시트 요구사항](requirements.md#모바일-바텀-시트)

**기존 시트의 닫힘 수정.** 기존 운영 빌드는 CSS의 `180ms`를 `.18s`로 압축했다. 닫힘 애니메이션은 숫자 부분을 0.18ms로 해석해 중간 프레임이 생략됐다. 공용 시트는 CSS와 Web Animations API에서 같은 밀리초 값을 사용한다. 편집기는 이미지 속성 대화상자가 화면에서 제거될 때까지 `전체 보기`와 배경 조작을 비활성 상태로 유지하고, 종료 후 실행 버튼에 포커스를 복귀시킨다. 객체를 삭제한 경우에는 기존 캔버스 포커스 복귀를 적용한다.

390×844 Chromium 운영 빌드에서 X를 탭한 뒤 시트는 214ms와 215ms에, 바깥을 탭한 뒤에는 217ms에 제거됐다. 세 실행 모두 시트가 제거된 프레임에서 `전체 보기`가 표시됐다. 기본 높이와 전체 높이에서 제목, 닫기 버튼과 탭의 위치는 HTML 시안과 일치했다. 5173의 브라우저 테스트 116건, 단위 테스트 77건, ESLint, 타입 검사와 운영 빌드가 통과했다.

같은 크기의 WebKit 운영 빌드에서 프로젝트 필터는 X 뒤 203ms와 210ms, 바깥 탭 뒤 210ms에 제거됐다. WebKit 자동화에서 이미지 추가는 수정 전후 모두 실패해 이미지 속성의 닫힘을 계측하지 못했다.

447×764 Chromium 운영 빌드에서 위로 이동하는 터치 입력 50개를 변경 전후에 각각 세 번 전달했다. 드래그 중 React 커밋은 모든 실행에서 1회였고 문서 스크롤은 0px였다. 브라우저 프레임 콜백 간격의 중앙값은 모두 16.7ms였다. 최댓값은 변경 전 16.8ms였고, 변경 후 세 실행 중 한 번 33.4ms였다. 실제 Android Brave의 주소창과 iOS Safari의 화면 키보드는 실기기 확인 대상으로 남아 있다.

### 3. 이미지 내보내기 전환

**완료.** 모바일 내보내기에 공용 시트를 적용했다. 5173에서 내보내기 브라우저 검사 26건을 통과했고 ESLint와 타입 검사도 통과했다. 본문 스크롤과 미리보기 팬 및 핀치를 분리하고 같은 PNG를 저장하는 흐름을 다시 확인했다.

**변경 전 회귀 검사.** 현재 내보내기는 X와 바깥 탭 뒤 첫 표시 프레임에 시트와 오버레이가 남았다. 닫힌 뒤 내보내기 버튼으로 포커스를 돌렸고 파일 메뉴는 실행되지 않았다.

별도 Chromium 터치 비교에서 React Aria 1.22.1은 같은 하향 드래그를 취소하거나 정상 종료한 경우 모두 닫힘을 요청했다. 공용 후보는 취소하면 이전 스냅으로 복귀했고, 같은 거리에서 손을 정상적으로 떼면 시트가 사라졌다. 내보내기의 기존 취소 및 PNG 저장 검사로 다시 확인한다.

**내보내기 확인.** 390×844 Chromium에서 기본 높이의 제목, 닫기 버튼과 미리보기 초기화 버튼은 HTML 시안과 같은 위치에 표시됐다. 펼친 상태에서 각 요소는 새 상단 여백과 함께 32px 아래에 표시됐다. X와 바깥 탭은 모두 첫 프레임 제거를 확인했다.

844×390에서는 상단 여백의 소수점 위치와 네이티브 스냅 위치가 달라 저장 버튼 하단이 화면을 0.40625px 벗어났다. 공용 상단 여백을 CSS 픽셀 단위로 정렬한 뒤 844×390과 853×308에서 저장 버튼 전체에 접근했다. 스와이프 취소 후 브라우저가 시트를 다른 위치로 다시 정착시키는 경우에는 스크롤 종료를 확인해 이전 스냅으로 돌아오게 했다. 내보내기의 취소 및 정상 종료 검사에서 두 동작을 모두 확인했다.

모바일 내보내기 컴포넌트에 공용 시트를 연결한다. HTML 시안의 머리글, 어두운 오버레이, 미리보기와 배율, 파일 형식 및 품질, 저장 조작을 대조한다. 같은 화면 크기에서 높이를 바꾸는 동안 미리보기의 높이와 설정 사이 간격을 유지한다. 한도 상세의 왕복과 데스크톱 Offcanvas를 기존 흐름으로 검증한다. [모바일 내보내기 UI](requirements.md#모바일-내보내기-ui) [프런트엔드 설계 규칙](../developer-portfolio-f4b7/codes/frontend.md#설계-규칙)

**브라우저 TDD.** `mobile-export.test.ts`에서 기본 높이의 미리보기에서 시작한 위 스와이프가 시트를 펼치는지 확인한다. 펼친 높이에서 미리보기 내부의 팬과 핀치는 시트와 본문 스크롤을 움직이지 않아야 한다. 미리보기 밖의 본문을 스크롤하면 미리보기와 배율 표시가 나머지 설정과 같은 거리만큼 이동해야 한다. 키보드로 본문 상단에 이동한 다음 터치할 때도 시트를 내릴 수 있어야 한다. 기존 한도 상세, 포커스 복귀와 PNG 저장 검사를 재사용해 실제 출력의 치수와 픽셀을 비교한다. [테스트 코드](requirements.md#테스트-코드) [프런트엔드 테스트 지침](../developer-portfolio-f4b7/codes/frontend.md#테스트)

### 4. 프로젝트 필터와 ZIP 불러오기 전환

**완료.** 프로젝트 필터와 ZIP 불러오기에 공용 시트를 적용했다. 5173에서 프로젝트 목록 브라우저 검사 35건이 통과했다. 읽기 및 미리보기 준비의 바깥 입력 차단, 저장 중 닫기 제한, 실패 후 재시도와 복원한 프로젝트로의 이동을 확인했다. ESLint, 타입 검사와 운영 빌드도 통과했다.

**변경 전 회귀 검사.** 스크롤된 프로젝트 목록에서 기존 필터의 X와 카드 위 바깥 탭 뒤 첫 프레임에 시트 및 오버레이가 남았다. Escape와 확인의 하향 닫힘 검사는 통과했다.

**연속 드래그와 저장 보호.** Chromium에서 펼친 시트를 닫고 다시 활성화하면, 이전 스크롤 끝의 튕김이 남은 경우 두 번째 드래그 도중 시트의 스크롤이 종료됐다. 시트 자체의 끝단 튕김을 비활성화한 뒤 필터 제목과 검색란, ZIP 파일명과 미리보기에서 연속 스와이프를 검증했다. ZIP을 저장하거나 실패 상태로 전환하면 React Aria가 닫기 제한에 맞춰 스냅 거리를 다시 계산한다. 기존 스냅 위치를 복원해 저장 시작과 실패 시 시트가 다른 높이로 이동하지 않도록 했다.

**표시와 응답 시간.** 390×844에서 필터의 제목, 검색란, 정렬과 하단 버튼이 기본 높이에서 HTML 시안과 같은 위치에 표시됐다. ZIP 오류 타일의 상단은 시안보다 4px 위였다. 펼쳤을 때 머리글은 새 상단 여백만큼 아래에 표시됐다. 운영 빌드에서 필터의 기본 높이 도달은 Chromium 62~66ms, WebKit 29~60ms였고 X와 바깥 탭은 각각 입력 뒤 첫 관찰 프레임인 15~16ms와 10~13ms에 시트가 제거됐다.

모바일 필터와 ZIP 불러오기에 공용 시트를 연결한다. 필터는 시안의 제목, 검색, 정렬과 하단 버튼을 대조하고, ZIP은 파일명, 미리보기, 진행 상태와 오류별 복구 조작을 대조한다. ZIP 읽기와 미리보기 준비 중에는 바깥 입력을 차단하고, 저장 중에는 닫기와 중복 확인을 차단하면서 높이 전환을 유지한다. 저장 완료 시 파일 정보와 배경 차단을 퇴장 완료까지 유지하고 복원한 프로젝트 편집 화면으로 한 번 이동한다. 데스크톱 필터 팝오버와 ZIP 확인 모달은 기존 회귀 검사에 포함한다. [프로젝트 목록 UI](requirements.md#프로젝트-목록-ui) [프런트엔드 설계 규칙](../developer-portfolio-f4b7/codes/frontend.md#설계-규칙)

**브라우저 TDD.** `project-list.test.ts`에서 검색과 정렬을 적용한 뒤 목록에 반영된 프로젝트를 확인한다. 스크롤된 목록에서 필터의 X와 카드 위 바깥 탭으로 시트와 오버레이가 즉시 사라지고, 목록 주소와 위치가 유지되며 필터 버튼에 포커스가 복귀하는지 확인한다.

ZIP은 앱에서 저장한 파일을 사용하고 파일 읽기, 미리보기 준비와 저장을 기존 테스트 조건으로 지연시킨다. 보호 중 바깥 탭이나 허용되지 않은 닫기 입력을 줘도 파일명과 진행 상태가 남아야 한다. 실패 뒤 다시 시도하거나 같은 파일을 복원한 후 실제 프로젝트와 원본 이미지의 표시를 확인한다. [테스트 코드](requirements.md#테스트-코드) [프런트엔드 테스트 지침](../developer-portfolio-f4b7/codes/frontend.md#테스트)

### 5. 통합 검증과 이전 구현 정리

**완료.** 네 화면의 공용 `Sheet` 적용, 이전 구현 제거, 통합 회귀 검사와 운영 빌드 계측을 마쳤다. 실기기 검증과 라이브러리 갱신 시 확인할 항목은 후속 백로그에 있다.

**이전 구현 정리.** 사용처가 사라진 `sheet-snap.ts`와 자체 시트의 전환 스타일 및 이벤트 처리를 제거했다. 데스크톱 속성과 내보내기, 범위 및 색 선택 팝업에서 사용하는 뷰포트 구독은 유지했다.

**키보드 닫힘 회귀.** 320×300에서 글자를 200%로 키우면 하단 버튼에 Tab으로 이동한 뒤 Enter를 눌러도 시트가 닫히지 않았다. 포커스로 인한 본문 스크롤이 시트의 퇴장 이동을 중단했다. 닫힘이 시작될 때 스크롤을 유발하지 않고 포커스를 대화상자 자체로 이동한다. 필터의 `확인`과 ZIP 오류의 `취소`로 닫은 후 목록 위치와 실행 버튼 포커스를 확인하는 브라우저 검사를 추가했다.

같은 WebKit 화면에서는 필터 확인 버튼 하단 0.40625 CSS px가 가려졌다. 포커스 요소를 화면 안으로 이동할 때 필요한 스크롤 거리를 정수 CSS 픽셀로 올림한 뒤, 필터 확인과 ZIP 오류의 파일 다시 선택 및 취소에 키보드로 접근했다.

실제 화면의 기본 높이와 내부 배치는 모바일 HTML 시안과 대조한다. 펼친 높이의 위쪽 여백과 드래그 닫힘은 공식 예제, X 및 바깥 탭은 즉시 닫힘 요구사항을 적용한다. 짧은 가로 화면, 글자 확대, 모션 감소와 실제 기기별 키보드도 확인한다. 같은 입력으로 화면 하단 픽셀, 배경 위치와 배율, 전환 프레임 간격과 React 커밋 수를 기록한다. 요구사항을 충족하지 못한 화면의 전환은 완료를 보류한다. [UI 조작의 응답성과 렌더링](requirements.md#ui-조작의-응답성과-렌더링) [정량 개선 기록](requirements.md#정량-개선-기록)

**통합 검증.** 5173의 Chromium 브라우저 검사 123건, 단위 테스트 77건, ESLint, 타입 검사와 운영 빌드가 통과했다. 네 화면의 기본 및 펼친 상태를 390×844 HTML 시안과 비교했다. 위아래 드래그 중 높이가 바뀌는 조건에서는 배경 위치와 화면 하단 픽셀을 확인했다. WebKit에서도 필터 입력과 Escape, ZIP 오류의 X와 바깥 탭, 320×300에서 글자를 두 배로 키운 상태의 하단 버튼 조작을 확인했다.

**조작 계측.** 447×764 Chromium 운영 빌드에서 같은 이미지 속성 화면에 위쪽 터치 이동 50개를 전달했다. 변경 전후 세 번씩 기록한 프레임 콜백 간격은 중앙값 16.7ms, 최댓값 16.8ms였다. 문서 스크롤은 모두 0px이었다. 드래그 동안 React 커밋은 변경 전 1회에서 변경 후 2회로 바뀌었다. 변경 후 계측에는 첫 열림이 완료되는 React Aria 모달 상태 전환도 포함됐다.

### 재도입 후속 백로그

전환 중 새로 확인한 부가 이슈는 화면, 라이브러리 및 브라우저 버전, 재현 입력, 관찰한 증상, 시안 또는 요구사항과의 차이, 후속 검증을 기록한다. 기존 기능을 수행할 수 없거나 요구사항을 충족하지 못하는 경우에는 전환 단계의 미완료 항목으로 관리한다.

- **React Aria 버전 갱신 후 검증.** 설치된 1.22.1에서 WebKit 필터의 X, 바깥 탭과 Escape, Chromium에서 필터와 ZIP의 연속 스와이프를 확인했다. 이전 1.23.0 비교의 WebKit 닫힘 지연은 버전을 갱신할 때 재검증한다. Chromium에서 시트 끝단의 튕김과 ZIP 저장 보호 상태가 바뀔 때 스냅 위치도 확인한다. [이전 브라우저 비교](#열림과-닫힘-속도-및-본문-표시-개선)
- **WebKit의 이미지 업로드 자동화.** 전환 전후 자동화에서 IndexedDB가 이미지 `Blob` 저장을 거부해 업로드 뒤 이미지 속성 및 내보내기를 검증하지 못했다. 이 두 화면의 업로드 이후 시나리오는 Chromium에서 실행했다.
- **실기기 주소창 이동과 입력별 닫힘 체감.** 현재 자체 시트의 Brave 녹화에서는 주소창이 그대로여도 펼침 중 정체와 편집 도구의 늦은 복귀가 나타났다. 새 시트에서 같은 증상이 나타나면 웹 콘텐츠 위치와 앱의 스크롤 및 캔버스 상태를 구분해 비교한다. X와 바깥 탭의 차이가 남으면 포인터 해제, 닫기 입력 확정, 시트 제거와 도구 복귀 시각을 각각 기록한다. [시트 드래그와 배경 위치 조사](#실기기에서-시트-드래그와-배경-위치-유지) [입력별 닫힘 관찰](#바깥-입력과-x-버튼의-닫힘-시간)

## 공용 모바일 바텀 시트 설계와 전환

[모바일 바텀 시트](requirements.md#모바일-바텀-시트), [모바일 내보내기 UI](requirements.md#모바일-내보내기-ui), [프로젝트 목록 UI](requirements.md#프로젝트-목록-ui)를 적용한다. 캔버스는 시트의 기하와 전환을 관리하고, 모달 접근성에는 React Aria의 공개 기능을 활용한다. 1단계의 비교 기준을 확인하고 2단계에서 공용 인터페이스를 확정한다. 3단계의 필터에서 닫힘 전환을 검증한 뒤 4단계의 스냅과 화면 키보드를 연결한다. 5단계에서 나머지 세 화면을 전환하고 6단계에서 함께 검증한다.

### 1. 실제 사례와 이전 구현의 원인 확인

- **Apple 지도의 검색 카드.** 공식 iPhone 안내의 화면에서 중앙 손잡이, 검색란, X와 키보드 위 결과 목록을 확인했다. 카드를 위아래로 드래그하는 조작과 카드 안에서 결과를 읽는 조작이 함께 제공된다. 캔버스에는 높이 전환과 본문 스크롤의 역할을 적용한다. 지도와 상호작용하는 방식이나 키보드에 따라 카드 높이가 바뀌는 동작은 캔버스의 모달 및 키보드 기준과 따로 판단한다.
- **Bluesky의 모바일 신고 대화상자.** 신고 화면은 공용 시트의 핸들, 본문과 닫기 버튼을 조합한다. 공용 모듈은 부분 및 전체 높이, 닫기 제한과 완료 통지를 제공한다. Android는 명시적 닫기에 하향 이동을 사용하고, 닫히는 동안 본문 크기 관찰이 레이아웃을 다시 조정하지 않게 한다. iOS는 애니메이션 완료 뒤 시트를 정리한다. 캔버스에도 닫힘 요청과 실제 제거를 분리하는 방식을 적용한다.
- **Material의 전체 높이 시트 데모.** 공식 영상 프레임에서 부분 높이, 전체 높이의 X, 닫힘 중 아래로 이동하며 여전히 표시되는 시트, 닫힌 화면을 확인했다. 바깥 탭과 아래 스와이프는 모달 시트의 별도 닫기 입력이다. 이 자료에서 확인한 이동 방향과 패널의 연속 표시를 대조 기준으로 삼는다. 영상의 시간은 캔버스 전환 시간의 기준으로 사용하지 않는다.
- **이전 자체 구현.** `sheet-gesture.ts`는 포인터 캡처, 이동 프레임, 높이 판정과 종료 타이머를 관리했다. 전체 높이의 상단을 누르기만 해도 높이가 변하는 문제를 수정한 이력이 있고, 닫히는 중에는 속성 시트가 61px, 필터가 16px 높이로 남은 프레임이 관찰됐다. 높이 전환과 화면 치수 갱신이 겹쳤을 때는 키보드를 닫으면서 Android 에뮬레이터의 펼친 필터 상단이 312px 이동했다. 새 설계에서는 높이 변경을 확정된 스냅에 연결한다. 키보드는 내부 본문만 보정하고, 시트 제거는 실제 이동 완료에 연결한다. [이전 자체 시트 검증](#이전-모바일-시트-호환성-검증과-적용-결과)
- **현재 React Aria Sheet.** 스와이프의 정착 시간은 브라우저가 정하며 공개 API에는 목표 스냅으로 이동하거나 시간을 설정하는 기능이 없다. 일부 화면의 본문이 중간 높이에서 가려진 원인은 앱 CSS가 본문 높이를 스냅 상태에 연동한 것이었고 전체 높이 기준으로 배치해 수정했다. 현재 X와 바깥 탭의 즉시 제거는 공용 래퍼의 제거 정책에서 발생한다. 로컬에서는 두 입력이 첫 관찰 프레임에 제거됐으며 실기기의 추가 지연 원인은 미확정이다. 이전 WebKit 닫힘 실패와 ZIP 하향 스와이프의 간헐적 시간 초과는 재현 조건으로 기록하고 확인되지 않은 원인을 추정하지 않는다. [본문 및 개폐 측정](#열림과-닫힘-속도-및-본문-표시-개선) [입력 지연 관찰](#바깥-입력과-x-버튼의-닫힘-시간)
- **TDD 미적용.** 모바일 HTML 시안 두 파일에서 네 화면의 기본 높이, 핸들, 머리글, 본문과 하단 조작을 비교한다. 시안에서 닫기 입력 직후 시트가 사라지는 경우 최신 닫힘 요구사항을 적용한다. 5173 운영 빌드로 키보드, 중간 높이와 닫힘의 현재 상태를 기록하고, 실기기 재현과 기존 기록을 구분한다. 기준 앱과 시안의 확인 범위를 기록하면 구현 단계로 진행한다. [HTML 시안 대조](requirements.md#ui-상세) [정량 개선 기록](requirements.md#정량-개선-기록) [프런트엔드 개발 가이드](../developer-portfolio-f4b7/codes/frontend.md#테스트)

- **비교 기준 확인.** Chromium의 390×844에서 모바일 시안 두 파일을 실행해 필터, ZIP 오류, 속성과 내보내기의 기본 높이 및 하위 조작을 확인했다. 시안의 시트 상단은 각각 518px, 422px, 380px, 262px이었다. 기존 코드의 운영 빌드는 성공했고, 5173에서 필터 펼침과 화면 키보드 가림을 검증하는 Chromium 테스트 두 건이 통과했다. 기존 닫힘 테스트는 입력 직후 배경이 조작되는 동작을 기대하므로 전환 동안의 표시와 배경 입력 차단을 검증하도록 갱신한다.
- **변경 전 계측.** 390×844에서 필터 활성화부터 제목 위치가 연속 세 프레임 안정될 때까지 Chromium은 373~380ms, WebKit은 277~304ms였다. 각 브라우저에서 네 번 측정했다. 클릭 이벤트부터 X와 바깥 탭으로 화면에서 사라지기까지 Chromium은 12~15ms, WebKit은 5~12ms였으며 이동 중인 프레임은 없었다. Android 14 에뮬레이터의 Chrome에서는 검색란을 탭하면 가시 높이가 773px에서 461px로 바뀌고 제목은 496px에서 184px로 이동했다. 문서 스크롤은 0px, 검색란 포커스는 유지됐다.

### 2. 공용 인터페이스와 화면별 책임 확정

- **대상과 코드.** `shared/ui`의 `MobileSheet`를 공용 진입점으로 유지한다. 제어형 `isOpen`과 `onOpenChange`, 닫기 정책, `children`을 기본 인터페이스 후보로 삼는다. 머리글, 본문, 하단과 닫기 버튼은 실제 사용 명세에 맞는 하위 요소로 합성한다. 내용을 전달하는 `header`, `footer`, `renderPreview` 같은 별도 JSX Props를 추가하지 않는다. 기본 높이, 색과 간격은 화면별 스타일 및 공용 토큰으로 표현한다. 모바일 화면에 남는 `SheetContent` 의존성은 공용 본문으로 전환할 때 해당 사용처에서 정리한다.
- **닫기 정책과 상태.** `allowed`, `outside-blocked`, `locked`처럼 현재 필요한 배타적 닫기 정책을 타입으로 구분한다. ZIP의 읽기와 미리보기 준비는 바깥 닫기만 차단하고, 저장은 사용자의 닫기 전체를 차단한다. ZIP, 필터, 속성과 내보내기는 각각 파일, 입력 초안, 편집 및 출력 상태를 소유한다. 전환 끝에 화면 이동이나 파일 정리가 필요한 사용처에만 공용 완료 알림을 연결한다. 필터의 `DialogTrigger`와 기능의 열림 상태를 복제하지 않는다. [코드 구조](requirements.md#코드-구조) [React 합성과 상태](requirements.md#react-합성과-상태) [프런트엔드 개발 가이드](../developer-portfolio-f4b7/codes/frontend.md#설계-규칙)
- **TDD 미적용.** 네 화면의 기존 호출부를 대조해 필수 설정과 자식 조합으로 화면을 구성할 수 있는지 검토한다. 타입 검사로 사용할 수 없는 정책을 배제하고, 다음 단계의 브라우저 TDD로 실제 조작을 검증한다. 사용 화면 한 곳의 데이터 때문에 공용 Props가 필요해지면 해당 데이터의 책임 모듈과 조합 위치를 다시 확인한다. [테스트 가이드](../developer-portfolio-f4b7/codes/frontend.md#테스트)

- **인터페이스 확정.** 호출부는 제어형 열림 상태 또는 기존 `DialogTrigger` 상태를 연결하고, React Aria `Dialog`와 본문을 자식으로 전달한다. 공용 시트는 닫기 정책과 선택적인 완료 알림을 제공한다. 미리보기는 전체 높이 정착 여부만 읽고 화면별 기능 상태는 기존 사용처에서 유지한다.

### 3. 프로젝트 필터의 모달 수명과 닫힘 전환

- **코드 작성.** `ModalOverlay`, `Modal`, `Dialog`를 합성해 바깥 입력, 포커스와 배경 스크롤을 관리한다. `Modal`의 입력 영역은 시트 표면에 맞춘다. 기능이 전달한 열림 의도와 전환 중 모달 표시 수명을 구분한다. 닫기가 확정되면 모달의 배경 차단을 유지하고 닫기와 본문 조작을 중복 실행하지 않는다. X, 바깥 탭, Escape와 필터 확인은 화면에 보이는 현재 위치에서 하나의 하향 이동을 시작한다. 시트와 오버레이를 같은 완료 처리에서 제거한 뒤 실행 요소에 포커스를 돌린다.
- **전환 제어.** 명시적 열림과 닫힘은 공용 모션 토큰과 플랫폼 애니메이션을 이용해 시트 표면의 `transform`과 오버레이의 `opacity`를 제어한다. Web Animations API를 적용하는 경우 완료와 취소를 같은 전환 수명에 연결하며 화면 이탈, 재열림과 모션 감소 설정 변경에서 이전 애니메이션을 정리한다. 종료 중 `ModalOverlay`에 닫힌 상태를 먼저 전달하면 라이브러리의 배경 스크롤 잠금이 해제될 수 있으므로 모달의 표시 수명은 전환 완료까지 유지한다. 포인터를 누르는 순간에 닫지 않고, 기존 공개 닫기 경로로 취소와 바깥 입력을 판정한다. 실기기에서 `pointerup` 이후 `click` 전 구간에 차이가 확인될 때만 바깥 입력을 받는 요소의 스타일을 검토한다. [구현 규칙](requirements.md#코드-구조) [프런트엔드 개발 가이드](../developer-portfolio-f4b7/codes/frontend.md#설계-규칙)
- **브라우저 TDD.** 기존 `project-list.test.ts`의 실제 프로젝트와 필터를 사용한다. 같은 상태에서 카드 위 바깥 탭과 X로 닫아 중간 프레임에 제목, 핸들과 조작 요소가 함께 이동하는지 확인한다. 닫힘 중에는 뒤 카드가 조작되지 않고 주소가 유지되며, 끝난 뒤 실행 버튼에 포커스가 돌아오고 후속 탭으로 실제 편집기에 이동해야 한다. Escape와 `확인`, 취소된 바깥 드래그, 빠른 연속 닫기와 재열기, 모션 감소의 즉시 제거도 확인한다. 기존 즉시 제거 기대값은 닫힘 시작과 종료를 따로 검증하도록 갱신한다. 고정 밀리초 대기, 내부 CSS 상태나 테스트 전용 Props에 의존하지 않는다. [테스트 코드](requirements.md#테스트-코드) [테스트 가이드](../developer-portfolio-f4b7/codes/frontend.md#테스트)

- **회귀 테스트 확인.** 변경 전 코드에서 바깥 탭, Escape와 X 모두 화면 안에서 아래로 이동하는 프레임이 없어 새 테스트가 실패했다. 새 테스트는 제목, 검색창과 확인 버튼의 위치, 배경 카드의 조작 가능 여부, 목록 주소와 포커스 복귀를 확인한다.
- **전환 검증.** 기본 높이에서도 뷰포트 전체 높이만큼 이동하던 초안은 Chromium 첫 이동에서 제목이 567px에서 852px로 바뀌어 화면에 남은 전환을 검증하지 못했다. 표면의 현재 위치에서 화면 하단까지의 거리만 적용한 뒤 바깥 탭, Escape와 X의 이동 프레임, 배경 입력 차단 및 포커스 복귀가 통과했다.
- **열림 프레임 확인.** 모달의 진입 상태를 기다리던 초안에서는 Chromium이 제목을 기본 위치에 먼저 표시한 뒤 화면 아래로 옮겼다. 표면이 표시되는 처음 렌더부터 기본 높이만큼 아래에서 진입하도록 바꿨다. Chromium과 WebKit의 390×844 프레임에서 제목이 위로 연속 이동해 기본 위치에 정착했다.

### 4. 네이티브 스냅과 가상 키보드

- **코드 작성.** 시트가 소유하는 스크롤 영역에 기본 높이, 전체 높이와 종료 지점을 정의한다. 기본 높이의 세로 입력은 외곽 스냅이 받고, 전체 높이에서는 본문의 스크롤을 우선 허용한다. 본문 시작에 도달한 아래 스와이프는 시트로 전달하고 시트 밖 문서로의 스크롤 전달은 막는다. 네이티브 스와이프는 이동 자체가 닫힘 전환이므로 종료 지점에 정착하면 별도 하향 전환 없이 제거한다. 잠정 스냅 이벤트를 닫힘으로 처리하지 않는다. 지원되는 완료 신호와 앱 소유 마커를 비교하고 이벤트 미지원 환경에서는 종료 위치의 관찰로 같은 동작을 검증한다. 짧은 드래그나 방향을 되돌린 입력에서 시트가 유지돼야 한다.
- **뷰포트와 렌더링.** `revealControl`과 기존 뷰포트 보정의 책임을 확인해 가려진 내부 스크롤 영역만 보정한다. `visualViewport` 치수와 확정 스냅 높이를 구분하고, 키보드가 열리거나 닫힐 때 높이 전환을 다시 시작하지 않는다. 관찰이 필요하면 최소 인자와 `unsubscribe()`를 사용하고, 모달 수명이 끝나면 예약한 프레임과 구독을 정리한다. 드래그마다 React 상태를 갱신하거나 같은 치수를 다시 적용하지 않는다. [모듈과 의존성](requirements.md#모듈과-의존성) [프런트엔드 개발 가이드](../developer-portfolio-f4b7/codes/frontend.md#설계-규칙)
- **브라우저 TDD.** 필터에서 제목, 입력란 주변과 본문에서 시작한 위 스와이프가 전체 높이까지 이어지고 짧은 탭은 기존 입력을 실행하는지 확인한다. 중간 높이에서도 드러난 본문은 표시되고 조작할 수 있어야 한다. 전체 높이에서 핸들 주변을 누른 채 정지했다가 놓으면 위치를 유지하고, 이동을 되돌리거나 취소해 다른 위치에 정착하지 않았으면 이전 높이를 유지하는지 확인한다. 전체 높이에서 아래쪽으로 읽은 본문을 먼저 시작 위치로 되돌린 뒤 시트 높이가 바뀌는지 확인한다. 두 높이에서 키보드를 표시하고 닫아 입력란과 커서가 보이고 입력값과 문서 스크롤이 유지되는지 검증한다. [테스트 코드](requirements.md#테스트-코드) [테스트 가이드](../developer-portfolio-f4b7/codes/frontend.md#테스트)

- **회귀 기준 확정.** 핸들 쪽 좌우 여백에서 탭과 하향 스와이프를 실행해 정지 접촉, 시트가 보이는 동안 배경 차단과 닫힘 후 복귀를 확인한다. 키보드 가림은 기본 높이에서 155px, 전체 높이에서 312px으로 재현한다. Android Chrome의 실제 키보드는 레이아웃 뷰포트도 312px 줄였다. 이 경우 브라우저 표시 영역의 변화량과 시트 자체의 추가 이동을 구분한다.
- **스냅 검증.** 앱 소유의 기본, 전체 및 닫힘 위치를 네이티브 스크롤에 연결했다. 필터에서 제목과 검색란 주변으로 펼치고 핸들 여백에서 아래로 내려 닫는 동작이 통과했다. 화면 가림을 재현했을 때 기본 및 전체 높이의 제목 위치, 문서 스크롤, 입력값과 설정 조작이 유지됐다. Android Chrome 에뮬레이터에서는 키보드를 열고 닫을 때 기본 높이 제목이 레이아웃 뷰포트의 변화량만큼 이동한 뒤 기존 위치로 복귀했다.
- **화면 키보드 실동작.** Android 14 에뮬레이터에서 필터를 전체 높이까지 펼친 뒤 화면 키보드를 열고 닫았다. 레이아웃 뷰포트는 773px에서 461px로 줄었다가 복귀했다. 시트 제목은 세 상태 모두 49px에 있었고 문서 스크롤은 0px이었다.
- **Android 터치 스크롤 확인.** 에뮬레이터 Chrome 113은 스크롤 요소 자체를 터치 대상에서 제외한 상태에서 자식이 받은 세로 터치로도 시트를 이동시키지 않았다. 스크롤 요소에서 터치를 받을 수 있게 하고, 모달의 바깥 입력 판단에 사용하는 표면을 스크롤 요소 안에 배치했다. 시트 위쪽의 빈 영역은 스크롤 시작 영역에서 제외했다. Chrome 113에서 제목으로 시작한 위 스와이프가 기본 높이에서 전체 높이까지 이어지는 것을 확인했다.

### 5. 속성, 내보내기와 ZIP 불러오기 전환

- **속성.** `inspector.tsx`의 모바일 분기를 공용 시트로 전환한다. 편집값과 선택 상태는 편집기 책임에 두고 투명한 오버레이에서 배경을 차단한다. `inspector.test.ts`는 이미지와 메모 탭, 숫자 키보드 열기와 닫기, 중첩 색상 UI의 Escape, 파일 메뉴 동작 및 객체 삭제 뒤 작업면 포커스 복귀를 실제 편집 시나리오로 검증한다.
- **내보내기.** `export-panel.tsx`의 모바일 분기를 전환하고 미리보기 입력과 시트 스크롤을 높이별로 구분한다. 기본 높이에서 미리보기의 세로 스와이프가 시트를 펼치고 전체 높이에서 미리보기 내부 팬과 핀치가 본문을 움직이지 않아야 한다. `mobile-export.test.ts`에서 배율과 설정 위치, 한도 상세의 뒤로가기와 Escape, 조작 전후 결과가 같은 PNG 저장을 검증한다. 데스크톱 내보내기와 [일반 미리보기 배율 예외](#일반-내보내기-미리보기-배율-기준)를 유지한다.
- **ZIP.** `project-import.tsx`에서 기존 단계별 닫기 정책과 공용 시트의 이동 범위를 연결한다. 저장 중에는 시트가 기본 높이보다 내려가 닫힐 수 없게 하면서 전체 높이로 이동할 수 있게 한다. 현재 `ArchiveImportProvider`가 함께 실행하는 저장과 화면 이동을 구분한다. 저장 명령은 저장 성공을 반환하고, 모바일 기능 화면이 닫힘 완료 뒤 복원된 프로젝트로 이동한다. 데스크톱은 기존 저장 후 이동 시점을 유지한다. `project-list.test.ts`에서 저장 중 바깥 입력과 하향 스와이프, 중복 확인, 오류 뒤 같은 파일 재시도와 아이콘 재선택을 검증한다. 저장 성공 시에는 전환 뒤 편집기로 이동하며 복원된 프로젝트가 한 건만 생성돼야 한다.
- **TDD 적용과 코드 기준.** 각 화면의 새 시트에서만 중간 상태와 사용자 결과가 달라지는 기존 브라우저 테스트를 확장한다. 화면별 상태를 공용 시트로 이동하거나 래퍼 전용 JSX Props를 추가하지 않는다. 높이, 파일명, 미리보기, 오류 안내, 버튼과 여백을 갱신된 HTML 시안과 대조하고 닫힘 전환은 최신 요구사항을 따른다. [코드 구조](requirements.md#코드-구조) [프런트엔드 개발 가이드](../developer-portfolio-f4b7/codes/frontend.md#설계-규칙) [테스트 가이드](../developer-portfolio-f4b7/codes/frontend.md#테스트)

- **전환 회귀 기준.** 기존 속성 시트에서 바깥 탭으로 파일 메뉴를 차단한 채 실제 이동하는 프레임을 관찰하는 테스트가 실패했다. ZIP 저장 테스트는 잠겨 있던 IndexedDB 쓰기를 완료시킨 뒤 시트가 이동하는 동안 파일명과 목록 주소를 유지하는지, 닫힘 후 복원된 한 프로젝트로 이동하는지 확인한다.
- **화면 연결 확인.** 속성 시트의 투명 오버레이, 닫힘 중 파일 메뉴 차단, 닫힌 뒤 편집용 ZIP 내려받기와 가로 화면의 폭을 확인했다. ZIP 파일 오류의 재선택 아이콘과 데스크톱의 저장 후 이동도 통과했다. 모바일 ZIP 재시도에서는 드래그 없이 전체 높이로 바뀌는 경우를 확인했다. 내보내기의 펼친 높이에서 미리보기 조작이 활성화되는 조건과 함께 공용 스냅을 적용한 뒤 재검증한다.
- **저장과 화면 이동 검증.** 모바일과 데스크톱의 저장 실패 및 같은 파일 재시도가 통과했다. 모바일 저장 진행 중에는 기본 높이와 전체 높이 사이를 이동할 수 있고 바깥 탭, 하향 닫기와 Escape가 저장을 중단하지 않는다. 파일명이 표시된 시트가 내려가는 중에는 프로젝트 목록 주소를 유지했고 닫힘 뒤 복원된 프로젝트 한 건이 편집기에 표시됐다.
- **편집기 회귀 수정.** 높이가 짧고 글자가 큰 속성 시트에서 입력란의 포커스가 탭으로 이동하면 레이아웃이 바뀌어 탭의 터치 위치가 어긋났다. 레이아웃 변경 규칙을 제거하고 시야에서 가려진 입력만 시트 안에서 보정한다. 객체를 삭제한 뒤에는 시트가 닫힘을 완료할 때 작업면에 포커스를 복귀시킨다. 내보내기의 미리보기 팬, 핀치, 배율, 한도 상세와 저장 파일을 기존 시나리오에서 확인했다.

### 6. 통합 검증과 이전 모바일 시트 정리

- **TDD 미적용.** 네 화면에서 390×844, 짧은 가로 화면, 200% 글자 확대와 모션 감소를 검증한다. 동일 기기 및 입력 조건에서 최초 표시와 기본 높이 정착, 스와이프 후 정착, X와 바깥 탭의 해제부터 첫 이동 및 제거까지를 각각 반복 측정한다. 첫 제거 프레임은 화면 기록과 대조하고 동작 중 누락 프레임과 React 커밋도 비교한다. 실기기 Android와 iOS의 결과를 브라우저 에뮬레이션과 구분한다. [정량 개선 기록](requirements.md#정량-개선-기록) [테스트 가이드](../developer-portfolio-f4b7/codes/frontend.md#테스트)
- **완료 기준.** 모달 종료 중 배경 입력과 스크롤이 계속 차단되고, 동작이 끝난 뒤 유지해야 할 포커스와 파일 결과를 확인한다. 네 화면이 전환된 뒤 사용처가 없는 이전 모바일 `Sheet` 연결과 전용 스타일을 정리한다. 데스크톱 모달과 Offcanvas에서 공유하는 구독 및 스타일은 호출부를 확인한다. 5173에서 ESLint, 타입 검사, 단위 테스트, 운영 빌드와 브라우저 회귀를 완료하고 화면별 결과를 절차에 기록한다. [코드 구조](requirements.md#코드-구조) [프런트엔드 개발 가이드](../developer-portfolio-f4b7/codes/frontend.md#설계-규칙)
- **통합 실행 결과.** 이전 `Sheet` 사용 코드와 내보내기의 확장 상태 전달 모듈을 제거했다. ESLint, 타입 검사, 단위 테스트 77건, 운영 빌드 및 5173 Chromium 브라우저 회귀 111건이 통과했다. 운영 미리보기에서 Chromium과 WebKit의 필터와 ZIP 오류 조작, Chromium의 속성과 내보내기 표시를 확인했다. 390×844에서 필터 입력과 정렬, 속성 탭 및 치수, 내보내기 미리보기와 형식 선택의 배치를 시안과 대조했다. ZIP 오류 타일 상단은 시안 548px, 실행 화면 545px이었다.
- **전환 계측.** 390×844에서 필터 열림 정착은 Chromium 227~241ms, WebKit 238~278ms였다. 입력을 놓은 뒤 사라지기까지 Chromium은 X 215ms와 바깥 탭 217ms, WebKit은 X 213~214ms와 바깥 탭 214~215ms였다. 입력별로 각 브라우저에서 두 번 측정했으며 첫 이동 시간도 같은 프레임 간격 안에 있었다. 실기기 Android와 iOS의 전환 시간과 화면 키보드 동작은 확인이 필요하다.
- **렌더링 계측.** Chromium에서 프로젝트 필터 제목을 잡고 50개 터치 이동을 보내는 동안 React 커밋은 발생하지 않았다. 시트 높이는 브라우저의 스크롤로 갱신하고 스냅에 정착하면 본문 조작에 필요한 전체 높이 여부를 갱신한다.

### 위쪽 드래그 중 시트 하단 유지

[모바일 바텀 시트](requirements.md#모바일-바텀-시트)의 하단 표시 기준을 공용 시트에 적용한다. 전체 높이에서 위로 계속 드래그하면 시트의 세로 스크롤 끝에서 브라우저가 표시하는 효과 때문에 시트 아래로 배경 캔버스가 드러난다.

1. **원인 확인 완료.** 영상 12.62초에 드러난 영역의 색 분포는 시트가 닫힌 10.96초 화면의 같은 위치와 일치했다. 447×764 Chrome 모바일 에뮬레이션에서 전체 높이의 속성 시트를 위로 드래그하자 하단 DOM 좌표는 764px에 유지됐다. 실제 화면의 맨 아래 한 줄에는 캔버스가 나타났다. 공용 세로 스크롤 영역의 `overscroll-behavior-y`를 브라우저에서 `contain`에서 `none`으로 바꾸자 캔버스가 가려졌고, 원래 설정을 다시 적용하자 하단 한 줄에 캔버스가 나타났다.
2. **공용 시트의 세로 스크롤 끝 효과 수정 및 픽셀 검증.** `shared/ui/mobile-sheet.css`의 공용 세로 스크롤 영역에 브라우저의 스크롤 끝 효과를 차단하는 설정을 적용한다. 네이티브 스냅과 공용 컴포넌트 인터페이스를 유지하고, 공용 CSS만 변경한다. 기본 높이에서 전체 높이까지 드래그하는 경우와 전체 높이에서 핸들 및 좌우 여백을 더 위로 드래그하는 경우를 확인한다. 누른 상태, 위쪽 이동 중, 손을 놓은 직후와 정착 후의 실제 브라우저 스크린샷에서 시트 너비 안의 하단 픽셀을 대조한다. 시트가 닫힌 화면과 정착한 화면을 각각 기준으로 삼으며 배경 캔버스나 빈 영역이 나타나면 실패로 판정한다. DOM 좌표와 최대 스크롤 값은 원인 분석에 사용한다. [코드 구조](requirements.md#코드-구조) [프런트엔드 개발 가이드](../developer-portfolio-f4b7/codes/frontend.md#설계-규칙) [테스트 가이드](../developer-portfolio-f4b7/codes/frontend.md#테스트)
3. **공용 시트의 기존 동작 검증.** 기존 브라우저 테스트로 이미지 속성, 필터, 내보내기와 ZIP 불러오기의 스냅 전환을 검증한다. 아래로 드래그할 때의 닫힘과 포커스 복귀, 본문과 미리보기의 독립 스크롤, 화면 키보드 가림 보정과 ZIP 저장 중 닫기 제한을 확인한다. 가로 모바일은 시트가 배치된 너비를 유지하는지 확인한다. 390×844에서 모바일 HTML 시안과 네 시트의 핸들, 머리글 및 주요 조작을 대조한다. 같은 터치 입력에서 변경 전후의 프레임 간격과 드래그 중 React 커밋 수를 기록한다. [UI 상세](requirements.md#ui-상세) [정량 개선 기록](requirements.md#정량-개선-기록) [테스트 코드](requirements.md#테스트-코드) [테스트 가이드](../developer-portfolio-f4b7/codes/frontend.md#테스트)

- **픽셀 검증 완료.** 공용 시트의 세로 스크롤 끝 효과를 차단했다. 447×764 Chrome 모바일 에뮬레이션에서 기본 높이에서 시트를 펼쳤다. 전체 높이에서는 핸들과 좌우 여백을 각각 위로 드래그했다. 브라우저 스크린샷 29장에서 화면 하단 431×3픽셀을 대조했다. 변경 전에는 하단 한 줄에서 캔버스 색이 확인됐다. 변경 후 드러난 캔버스 픽셀은 0개였다. 전체 높이에서 하단 픽셀과 정착 화면의 채널별 RGB 차이는 20 이내였고, 시트 하단 좌표는 화면 끝인 764px에 유지됐다.
- **브라우저 및 시안 대조 완료.** 5173에서 브라우저 테스트 111건과 단위 테스트 77건, 타입 검사, ESLint와 운영 빌드가 통과했다. 390×844에서 모바일 HTML 시안 두 편과 실제 속성, 내보내기, 필터, ZIP 오류 화면을 대조했다. 기본 높이의 시트 상단은 각각 380px, 262px, 518px, 422px로 시안과 일치했다. 네 시트 모두 가운데 핸들에서 위로 드래그해 전체 높이로 펼칠 수 있었고 머리글의 세로 위치도 시안과 일치했다. 속성의 메모 탭, 내보내기의 JPG 선택, 프로젝트 검색 적용과 ZIP 파일 다시 선택 버튼을 확인했다. 실제 모바일 기기의 화면은 확인하지 않았다.
- **드래그 응답 검증 완료.** 447×764 Chrome에서 속성 시트를 위로 펼치는 50회 터치 이동을 기존 설정과 변경 설정으로 각각 세 번 실행했다. 이동 시작부터 손을 떼기 직전까지 측정한 React 루트 커밋은 양쪽 모두 회당 1회였다. 프레임 콜백 간격 중앙값은 양쪽 모두 16.7ms였고 최댓값은 16.8ms였다.

### 실기기에서 시트 드래그와 배경 위치 유지

[모바일 바텀 시트](requirements.md#모바일-바텀-시트)의 높이 전환, 닫힘과 배경 고정 기준은 공용 시트에 적용한다. 재현한 두 원인은 드래그 중 변경되는 스냅 기준 치수와 이전 입력의 종료 판정이다. 네이티브 스냅을 유지한 상태에서 두 경로를 각각 수정하고 Android Brave에서 확인한다. 화면 전체의 이동, 앱의 스크롤과 캔버스 조작은 따로 판정한다.

#### 영상과 실행에서 확인한 원인

- **화면 녹화.** 원본 1,147프레임을 가변 재생 시각과 연결해 시트 상단과 주소창의 위치를 추적했다. 주소창이 여섯 번 접히고 다섯 번 나타났다. 주소창이 이미 접힌 6.125~6.142초에 시트 상단은 영상 좌표 약 372px에서 672px로 내려갔다. 주소창이 표시된 채 위치를 유지한 16.398~16.415초에는 상단이 약 800px에서 592px로 올라갔다. 7.338~8.020초에는 주소창이 나타난 뒤 시트가 아래로 계속 이동해 사라졌다. 같은 영상에도 시트가 연속해서 닫힌 구간이 있다. 손가락의 이동 및 해제 시점은 별도 입력 기록으로 확인한다.
- **배경 이동.** 주소창 표시와 접힘을 비교한 원본 프레임 네 쌍에서 웹 콘텐츠의 상단 경계는 영상 좌표 231px에서 73px로 이동했다. 캔버스 이미지의 동일한 영역도 가로 변화 없이 158px 위로 이동했다. 이 네 쌍에는 브라우저 콘텐츠 이동과 별개인 팬 또는 확대 근거가 없다. Chromium은 뷰포트에서 처리하는 입력으로 브라우저 도구 모음을 먼저 움직일 수 있으므로 문서 스크롤이 0px이어도 같은 화면 이동이 가능하다. 현재 Brave 버전에서 시트 입력이 뷰포트까지 전달되는지 별도로 확인한다.
- **드래그 중 스냅 기준 변경.** 5173에서 Chrome 모바일 에뮬레이션의 화면 높이를 위 드래그 중 764px에서 868px로 변경했다. 문서 스크롤이 0px이고 시트 스크롤이 571px인 상태에서 시트 상단이 193px에서 297px로 내려갔다. 아래 드래그 중 반대로 868px에서 764px로 바꾸자 시트 스크롤 563px에서 상단이 305px에서 201px로 올라갔다. 시트 앞 빈 공간과 표면 높이가 같은 `100dvh`를 사용해서 두 값이 함께 변경된다. 브라우저에서 빈 공간 높이만 드래그 시작 값으로 고정하자 두 방향 모두 높이 변경 순간의 상단 좌표가 유지됐고 시트 표면은 가시 영역 하단을 덮었다. 기본 높이 마커와 ZIP 잠금 위치도 동적 치수에 의존한다.
- **종료 신호와 위치 보정.** 현재 `sheet-snap.ts`는 새 접촉에서 이전에 보류한 종료 신호와 타이머를 폐기하지 않고, 닫힘과 전체 높이 사이의 위치를 기본 높이로 확정할 수 있다. 모듈에 이벤트 순서를 재현했을 때 이전 종료 신호가 다음 입력에 적용돼 브라우저가 정착한 전체 높이를 앱이 기본 높이로 되돌렸다. Chrome 모바일 에뮬레이션의 실제 내보내기 시트에서는 긴 하향 드래그의 `touchcancel` 뒤에도 시트가 닫혔다. 짧은 취소는 원래 높이로 복귀했다. ZIP 보호 상태가 바뀌면 현재 관찰을 다시 등록하면서 진행 중인 드래그를 고려하지 않고 위치를 보정한다. 모듈 실험으로 이 분기를 확인했다. 이전 신호와 ZIP 보호 상태가 영상의 어느 프레임에 관여했는지는 실기기 로그가 필요하다.

#### 구현과 검증 순서

1. **실기기 원인 분리. TDD 미적용.** 같은 앱 리비전에서 Android Brave의 엔진 버전과 주소창 위치를 기록한다. 주소창 표시 또는 접힘으로 시작하는 느린 스와이프, 빠른 플링, 잠깐 정지한 뒤 이동, 방향을 되돌리거나 이어서 다시 접촉하는 경우를 각각 확인한다. 시트가 닫힌 화면에서 일반 페이지 스크롤로 주소창이 움직이는 장면을 비교에 사용한다. 기기 화면 녹화에서 원본 프레임 시각을 읽고 시작과 끝의 동기 표식으로 터치 및 계측 시각을 맞춘다. 주소창, 시트 상하단과 배경 표식은 입력 시작, 해제, 취소 시각에 대조한다. 같은 구간의 문서, 목록, 시트와 본문 스크롤, 레이아웃 및 시각 뷰포트, 캔버스 시점 및 배율, 현재 포커스와 시트 정착을 기록한다. 화면상의 배경 좌표와 웹 콘텐츠 상단을 기준으로 한 배경 좌표를 모두 비교한다. 성능 계측은 화면 전송을 끈 별도 반복에서 진행한다. [정량 개선 기록](requirements.md#정량-개선-기록)
2. **높이 기준과 표시 영역 분리. 브라우저 TDD 적용.** 시트의 빈 공간, 기본 높이 마커와 ZIP 보호 상태의 스냅 기준 치수를 한 번의 드래그와 관성 정착 동안 일관되게 사용한다. 표면과 오버레이는 현재 가시 영역과 하단을 덮고, 뷰포트가 변경되면 같은 의미의 스냅 위치에 표시상 점프 없이 이어져야 한다. 고정된 최소 뷰포트 높이를 표면에 적용하면 주소창이 접힌 뒤 하단을 덮지 못할 수 있다. 화면 키보드가 가리는 부분은 포커스가 있는 입력과 내부 스크롤의 교집합에서 보정한다. 키보드 표시, 주소창 이동, 화면 회전 또는 페이지 핀치가 시트의 스냅 전환을 시작하지 않게 한다. 회전이나 확대 등으로 조작을 계속할 수 없으면 진행 중인 닫기 판정을 취소하고 유효한 위치에 한 번 정착한다. 공유 뷰포트 관찰의 사용처는 데스크톱에도 있으므로 시작 치수와 정착 제어는 모바일 시트 내부에서 관리한다.

   위와 아래 드래그 중 표시 높이를 늘리거나 줄이고, 손을 뗀 직후 다시 바꾼다. 뷰포트 변경 명령이 터치 자체를 취소하는 경우는 별도 결과로 기록한다. 기본 및 전체 높이에서 실제 화면에 표시된 시트 상단, 하단의 픽셀과 조작 요소 위치를 확인한다. 배경 캔버스나 빈 부분이 나타나면 실패로 판정한다.

   같은 화면 크기에서 미리보기, 버튼과 입력란은 시트 이동으로 크기가 변하지 않아야 한다. 화면 키보드가 있는 짧은 화면에서 실제 포커스에 접근할 수 있어야 한다. [코드 구조](requirements.md#코드-구조) [프런트엔드 개발 가이드](../developer-portfolio-f4b7/codes/frontend.md#설계-규칙)
3. **정착과 닫힘 판정 단일화. 브라우저 TDD 적용.** 현재 입력과 정착을 구분하고 새 입력, 모달 제거와 요청 취소 시 이전 종료 판정 및 예약을 폐기한다. 네이티브 스크롤과 앱이 동시에 위치를 바꾸지 않도록 진행 중에는 앱의 `scrollTop` 보정을 중지한다. 시트가 유효한 스냅에 도달하면 현재 입력의 결과를 한 번 확정한다. 시트 자체의 `scrollend`를 지원하지 않거나 위치가 바뀌지 않아 이벤트가 생기지 않는 경우에는 입력 종료와 실제 위치의 안정 조건으로 판정한다. 네이티브 팬이 시작될 때 발생하는 `pointercancel`과 터치 자체가 취소되는 경우를 구별한다. ZIP 보호 변경은 닫기 가능 여부에 즉시 반영하고, 진행 중인 시트 위치를 다시 초기화하지 않는다.

   긴 하향 드래그를 정상적으로 놓으면 기본 높이를 다시 거치지 않고 닫힌다. 같은 거리에서 취소하면 시트는 열린 상태에 정착한다. 짧은 스와이프와 전체 높이에서의 탭은 허용된 기존 위치를 유지한다. 연속 플링과 두 번째 드래그 사이에 이전 종료가 도착해도 이전 높이로 되돌아가면 실패한다. 관성 중 X나 바깥 탭을 주면 현재 표시 위치에서 한 번의 닫힘이 진행되고, 시트와 오버레이가 화면에서 사라진 뒤 포커스와 배경 조작이 복귀해야 한다. [테스트 코드](requirements.md#테스트-코드) [테스트 가이드](../developer-portfolio-f4b7/codes/frontend.md#테스트)
4. **배경 및 입력 대상 분리.** 공용 시트의 `overscroll-behavior-y: none`과 React Aria 모달의 배경 차단을 유지한다. 실제 문서 스크롤 전달이 확인되면 확인한 스크롤 영역과 모달 표시 구간에서만 차단한다. 본문의 전달을 일괄 차단하면 본문 시작점에서 시트로 이어지는 하향 스와이프가 끊긴다. 내보내기 본문에 키보드 포커스가 남으면 현재 `overscroll-behavior-y: contain`이 후속 터치의 시트 전달까지 차단한다. 키보드로 본문을 조작할 때의 차단은 유지하고 포인터 입력을 시작하면 본문 상단에서 시트로 전달되도록 한다. 실제 키 입력으로 본문 상단에 도달한 뒤 아래로 드래그하는 브라우저 회귀 테스트를 추가한다. 루트의 `overscroll-behavior`를 주소창 고정 수단으로 사용하지 않는다. 네이티브 방식으로 시트 입력이 브라우저 도구 모음을 움직이는 현상이 남으면 시트 높이 제스처만 제어하는 방식을 별도 검증한다. 후보는 기존 공용 인터페이스와 React Aria 모달, 화면별 기능 상태를 유지해야 한다.

   시트가 열린 때부터 닫힘을 완료할 때까지 문서와 스크롤한 목록의 위치, 캔버스 시점과 배율 및 실제 화면의 배경 표식을 대조한다. 브라우저 도구 모음이 독립적으로 바뀐 경우에는 앱 표시 영역을 기준으로 한 배경 위치도 확인한다.

   제어형 드래그를 비교한다면 시작 요소와 확정된 높이에 따라 받을 입력을 터치 전에 정한다. 브라우저가 맡은 스크롤을 중간에 `touch-action` 변경이나 포인터 캡처로 가져올 수 없다. 핸들과 머리글뿐 아니라 속성 탭 및 치수 입력 주변과 기본 높이의 내보내기 미리보기에서 시작하는 펼침을 보존한다. 전체 높이에서는 일반 본문을 먼저 스크롤한다. 본문이 상단에 도달하는 접촉과 상단에서 시작하는 다음 접촉의 전달을 따로 확인한다. Chrome의 안쪽 및 바깥쪽 스크롤 비교에서 첫 접촉은 안쪽 상단에서 정지했고 다음 접촉이 바깥으로 전달됐다.

   확대 미리보기의 팬과 핀치는 경계를 지나도 시작 영역에서 수행하고, 버튼 탭과 입력 포커스는 정상 작동해야 한다. 추가 손가락, 대각선, 방향 전환과 캡처 해제에서 의도하지 않은 높이 전환이나 버튼 실행이 없음을 확인한다. 조작 중 화면 이동은 프레임당 최대 한 번 반영하고 React 상태는 높이 전환이 확정될 때 갱신한다. 문서 전역의 터치 제한, 이벤트 기본 동작 취소와 전파 차단은 추가하지 않는다. 네이티브 스냅 및 입력 방식 변경이 필요하거나 시안의 기존 조작을 유지하지 못하면 적용을 보류한다.
5. **통합 및 실기기 통과 기준. 추가 TDD 미적용.** [UI 상세](requirements.md#ui-상세)의 모바일 HTML 시안과 네 시트의 표시 및 조작을 대조한다. 안정된 기준 장면에서 최하단 캔버스 픽셀, 배경 위치와 배율, 이동 범위에서 한 방향으로 입력할 때의 역방향 이동과 중간 멈춤, 프레임 간격과 React 커밋 수를 변경 전후 같은 조건으로 기록한다. 화면 조작 테스트에서는 역할과 이름으로 대상을 찾고 화면에 표시되는 결과와 실제 저장 결과로 판단한다. 브라우저 도구 모음 이동은 Android Brave 및 Chrome에서 확인하고, iOS Safari는 주소창과 키보드가 겹치는 경우를 확인한다. `scrollend` 지원 여부가 다른 환경의 결과는 따로 기록한다.

   - **이미지 속성.** 탭 전환과 스와이프, 치수 입력 포커스를 구별한다. 펼치는 중 보이는 입력과 불투명도 조작이 가려지지 않아야 한다. 닫았다 다시 열어 편집값을 확인하고, 배경 이미지의 시점, 배율 및 선택을 대조한다.
   - **이미지 내보내기.** 기본 높이의 미리보기에서 펼친다. 전체 높이에서 본문 스크롤과 미리보기의 팬 및 핀치를 각각 실행하고, 설정과 한도 상세를 왕복한 뒤 실제 PNG의 치수와 픽셀을 확인한다.
   - **프로젝트 필터.** 스크롤된 목록에서 X, 바깥 탭, Escape와 확인을 비교한다. 닫힘을 시작한 입력이 카드에 전달되지 않아야 한다. 검색과 정렬 적용, 목록 위치 및 포커스 복귀를 확인한다.
   - **ZIP 불러오기.** 읽기, 미리보기 준비, 저장 중의 제한을 각각 확인한다. 드래그와 저장 상태 전환이 겹쳐도 파일명과 진행 상태를 유지해야 한다. 실패한 파일의 재시도와 성공 후 닫힘 완료 뒤 한 번의 프로젝트 이동을 실제로 확인한다.
   - **공용 시트.** 키보드 열기와 닫기, 세로 및 짧은 가로 화면, 200% 글자 확대와 모션 감소 조건을 확인한다. 이동 중 그림자와 모서리를 제외한 하단을 같은 기기의 정착 화면 및 가려진 배경과 비교한다. 닫힘 시 핸들, 머리글, 본문과 오버레이가 각각 사라지는 프레임을 확인하고, X와 바깥 탭의 해제부터 첫 이동과 마지막 표시까지를 같은 조건에서 비교한다.

#### 실행 기록

- **1단계 기준 확인.** 실제 Android Brave 및 iOS Safari에 연결할 수 있는 기기는 확인되지 않았다. Chrome 에뮬레이션에서 높이 변화와 종료 판정을 재현한 구간부터 진행한다. 변경 전 ESLint, 타입 검사와 단위 테스트 77건이 통과했다. Android 14 에뮬레이터의 Chrome 113에서 필터를 위로 드래그했을 때 높이는 773px로 유지됐고 문서 스크롤은 0px이었다. 주소창이 움직이는 실기기 조건은 재현하지 못했다.
- **2단계 실패 재현.** 5173의 Chromium에서 터치를 유지한 채 뷰포트 높이를 104px 늘리자 위로 드래그하던 핸들이 208px에서 312px로 내려갔다. 아래로 드래그하며 높이를 104px 줄인 경우에는 핸들이 194px에서 90px로 올라갔다. 두 브라우저 테스트 모두 이 위치 변화에서 실패했다.
- **2단계 적용 확인.** 첫 터치에서 시트의 빈 공간과 기본 위치를 기록했다. 조작 중 치수가 바뀌었을 때만 두 값을 고정하고 정착 뒤 현재 뷰포트 기준을 다시 적용한다. 화면 높이가 바뀌어도 상단 위치와 하단 PNG 픽셀이 유지됐고 같은 터치의 후속 이동이 이어졌다. 손을 뗀 뒤 868px 화면의 전체 높이에 정착했다. 5173에서 속성 브라우저 테스트 4건과 필터 및 ZIP 테스트 8건이 통과했다.
- **3단계 실패 재현.** 5173의 Chromium에서 전체 높이의 내보내기 시트를 화면 하단까지 길게 드래그한 뒤 터치를 취소했다. 시트가 유지되어야 하는 테스트에서 대화상자가 사라져 실패했다. 같은 거리에서 정상 해제했을 때는 닫힘과 진입 버튼 포커스 복귀를 검증한다.
- **3단계 적용 확인.** 취소는 이전에 확정한 위치로 복귀하고 정상 해제만 닫힘을 확정한다. 이전 종료 신호를 폐기하고 실제 스냅 위치에서만 높이를 갱신한다. Chromium의 긴 취소 및 정상 해제 테스트가 통과했다. 중간 위치의 종료 신호를 주입한 드래그에서는 상단이 59px에서 0px까지 이동하고 역방향으로 밀리지 않았다. `scrollend`가 없는 Android 14 에뮬레이터의 Chrome 113에서도 필터를 펼친 뒤 긴 취소로 유지하고 같은 거리의 정상 해제로 닫은 뒤 포커스를 복귀했다.
- **4단계 실패 재현.** Chrome에서 키보드로 완전히 펼친 내보내기 본문 상단에 포커스를 둔 뒤 아래로 드래그하자 머리글 위치가 36px에 머물렀다. 브라우저에서 포인터 입력에 한해 스크롤 전달을 허용하자 드래그 중 381px로 내려갔고 기본 높이의 머리글 위치인 298px에 정착했다. 문서 스크롤은 0px이었다. 같은 입력을 실행하는 브라우저 테스트는 시트가 펼친 위치에서 이동하지 않아 실패했다.
- **4단계 적용 확인.** 내보내기 본문에서 터치를 시작하면 시트로 스크롤을 전달하고 키 입력 시 본문의 기존 차단을 다시 적용한다. 키보드로 본문 상단에 이동한 뒤 현재 화면의 두 높이 차이만큼 드래그하고 잠깐 멈춘 뒤 손을 뗀다. 시트가 기본 높이에 정착하고 문서 스크롤이 0px인 것을 확인했다. 키보드로 미리보기와 본문을 각각 조작하는 기존 테스트도 통과했다.
- **5단계 화면 확인.** 390×844에서 속성, 내보내기, 필터와 ZIP 오류의 기본 높이, 전체 높이의 머리글 위치와 주요 조작을 모바일 HTML 시안과 대조했다. 447×764에서 전체 높이 이후 추가 위쪽 드래그를 포함한 스크린샷 29장의 화면 하단을 비교해 드러난 캔버스 픽셀이 0개인 것을 확인했다. WebKit 27.2 에뮬레이션에서 검색 입력, X와 Escape로 닫기, 포커스 복귀가 통과했다. 실제 Android Brave와 iOS Safari에서 주소창이 바뀌는 드래그는 확인하지 않았다.
- **5단계 렌더링 확인.** 447×764 Chrome에서 터치 이동 50회를 세 번씩 실행했다. 최초 변경에서는 치수가 그대로여도 터치 시작 시 스타일을 갱신해 React 커밋이 회당 1회에서 2회로 늘었다. 실제 치수 변경이 있을 때만 스타일을 적용하자 변경 전후 모두 React 커밋은 회당 1회, 프레임 간격 중앙값은 16.7ms였다. 최종 세 번의 측정에서 프레임 간격 최댓값은 16.8ms였다.
- **5단계 통합 검증.** ESLint, 타입 검사, 단위 테스트 77건과 운영 빌드가 통과했다. 5173에서 기본 병렬 설정의 전체 실행 중 320×280 이미지 속성의 Tab 이동 검사 한 건이 입력란 전체가 표시되기를 기다리다 시간 초과로 실패했다. 같은 검사는 단독 실행에서 통과했고, 동시 실행 수를 3으로 지정한 전체 재실행에서는 브라우저 테스트 115건이 모두 통과했다.

## React Aria Sheet 전환

모바일 프로젝트 필터, 이미지 속성, 이미지 내보내기와 ZIP 불러오기에 React Aria `Sheet`를 적용한 기록이다. 즉시 제거와 이전 속도 기준은 변경 전 비교에 사용한다. 새 구현의 기준은 [공용 모바일 바텀 시트 설계와 전환](#공용-모바일-바텀-시트-설계와-전환)에 있다.

당시 390×844를 기본 시안 대조 크기로 사용했다. 기본 높이와 전체 높이에서 핸들, 모서리, 머리글, 본문의 첫 요소와 하단 조작을 비교했다. 짧은 세로 화면, 가로 화면과 200% 글자 확대의 결과는 화면별 검증 기록에 있다.

### 모바일 시트의 즉시 닫힘과 ZIP 복구

아래는 즉시 닫힘을 적용했던 절차와 검증 결과다. 새 시트에서 유지할 기능과 비교 기준을 확인할 때 사용한다.

1단계에서 현재 버전의 제어 방식과 시안 차이를 확인한다. 2단계의 공용 닫힘 기준을 사용할 수 있으면 3단계에서 ZIP 처리 상태와 연결한다. 4단계의 열림 계측과 [첫 접속과 프로젝트 카드 미리보기](#첫-접속과-프로젝트-카드-미리보기)는 닫힘 구현과 별도로 진행할 수 있다. 각 단계의 재현 조건, 결과와 미확인 항목을 기록한다.

#### 1. 최신 닫힘 기준과 React Aria 공개 기능 확인

- **대상과 시안.** 모바일 편집기와 목록 시안에서 버튼, Escape, 바깥 입력, 아래 스와이프로 시트를 닫아 본다. 모바일 ZIP은 준비 완료와 오류 상태의 바깥 탭으로 닫히고 파일을 읽거나 저장하는 중에는 유지된다. 필터와 이미지 내보내기의 바깥 탭, 아래 스와이프 뒤 남아 있는 220ms 전환은 최신 요구사항을 기준으로 검증한다. 데스크톱 ZIP에는 읽기, 미리보기 준비와 저장 중의 바깥 입력 예외 및 복구 버튼 표시 기준을 적용한다.
- **코드 범위와 착수 조건.** 설치된 React Aria 1.22.1의 `isOpen`, `onOpenChange`, `shouldCloseOnInteractOutside`와 `preventDismissal`을 확인한다. 버튼, Escape와 바깥 입력으로 닫힘 의사가 전달되는 시점, 시트와 오버레이를 같은 React 렌더에서 제거했을 때 배경 잠금과 포커스가 복구되는지를 확인한다. 스와이프의 닫힘 신호는 라이브러리가 시트의 화면 이탈을 관찰한 뒤 전달한다. 손을 뗀 시점과 브라우저가 닫힘으로 결정한 시점이 같은지 가정하지 않는다. 화면 밖으로 나가기 전에 확정해야 하는 조건에 공개 신호가 없다면 그 스와이프 조건을 보류하고 버튼, Escape와 바깥 입력을 별도로 판정한다. 관찰자나 내부 스크롤 요소에 직접 의존하는 구현을 착수 조건으로 삼지 않는다. [코드 구조](requirements.md#코드-구조) [프런트엔드 개발 가이드](../developer-portfolio-f4b7/codes/frontend.md#설계-규칙)
- **TDD 미적용.** 이 단계에서는 현재 앱과 시안의 사용자 입력부터 종료까지 관찰한다. 입력 방식별 첫 화면 밖 프레임, 배경 조작 복귀와 포커스 복귀를 기록한다. 확인된 공개 기능과 검증하지 못한 입력 조건을 구분하면 완료한다.

- **실행 결과.** 390×844 HTML 시안에서 ZIP 읽기 오류, 미지원 버전, 용량 초과와 저장 실패의 파일명, 복구 조작과 바깥 탭을 확인했다. 설치된 1.22.1에서 버튼, Escape와 바깥 입력은 공개 닫힘 요청으로 처리할 수 있다. 스와이프는 화면 이탈 뒤 공개 닫힘 요청을 전달한다. 스와이프 자체는 네이티브 스냅에 맡기고 닫힘 요청을 받은 시점부터 별도 전환 없이 제거하는 조건을 적용한다.

#### 2. 공용 시트의 즉시 제거와 배경 조작 차단

- **대상과 코드.** 공유 `MobileSheet`는 시트와 오버레이를 함께 구성하고, 각 화면은 기존 열림 상태와 닫힘 결정을 관리한다. 공개 닫힘 신호가 검증된 입력은 해당 상태 소유자가 종료를 한 번 확정해 같은 렌더에서 시트와 오버레이를 제거하도록 연결한다. `DialogTrigger`를 제어형으로 연결할 때 열림 상태를 추가로 복제하지 않는다. 바깥 입력은 라이브러리의 상호작용 경계와 오버레이를 사용하고 입력 시작에 직접 제거하지 않는다. 모달 해제와 포커스 복귀는 라이브러리의 기본 동작과 기존 실행 버튼 참조를 우선 사용한다. 최근 편집, 미리보기와 화면 키보드 처리의 수명은 각 기능에서 유지한다. `children` 합성을 유지하며, 자체 제스처, 프레임별 상태 갱신과 이벤트 전파 차단은 추가하지 않는다. [코드 구조](requirements.md#코드-구조) [React 합성과 상태](requirements.md#react-합성과-상태) [프런트엔드 개발 가이드](../developer-portfolio-f4b7/codes/frontend.md#설계-규칙)
- **브라우저 TDD.** 기존 `project-list.test.ts`에서 모바일 필터 시트 위쪽에 보이는 프로젝트 카드를 찾고, 오버레이가 덮고 있는 카드 위치를 한 번 탭한다. 필터와 오버레이가 같은 표시 프레임에서 사라지고 목록 주소 및 적용한 필터가 유지되며 실행 버튼에 포커스가 복귀하는지 확인한다. 같은 카드를 새 입력으로 탭해 해당 편집 주소로 이동한다. 별도 입력으로 닫기 버튼과 Escape도 검증한다. 실행 버튼이 사라지는 화면은 이어서 조작할 수 있는 요소로 포커스가 이동하는지 확인한다. 닫힘 프레임은 사용자의 입력 이후 실제 표시 위치를 기준으로 측정하고 닫힘 CSS 클래스나 내부 상태를 단언하지 않는다. 공개 신호가 확인된 스와이프는 짧게 아래로 끌면 기본 높이에 머물고, 닫힘으로 결정된 스와이프는 핸들만 남기는 중간 프레임 없이 제거되는지 비교한다.
- **화면별 회귀.** `inspector.test.ts`는 투명한 오버레이를 한 번 탭해 속성 시트만 닫고 후속 탭에서 파일 메뉴를 조작하는지 확인한다. `mobile-export.test.ts`는 어두운 오버레이, 한도 상세에서 돌아오는 Escape와 시트를 닫는 Escape의 구분, 포커스 복귀, 미리보기 드래그와 핀치 및 PNG 저장을 확인한다. 390×844 기준으로 시트가 열린 동안의 키보드, 배경 잠금과 상하 스냅을 시안의 배치와 함께 대조한다. [테스트 코드](requirements.md#테스트-코드) [프런트엔드 개발 가이드](../developer-portfolio-f4b7/codes/frontend.md#테스트)

- **실행 결과.** 수정을 적용하기 전에는 필터의 바깥 탭, Escape와 닫기 버튼 모두 입력 뒤 첫 프레임에 시트가 남았다. 공용 시트가 종료 상태를 받는 렌더에서 오버레이와 본문을 함께 제거하도록 변경한 뒤 세 입력과 카드의 후속 탭, 스와이프 종료 및 속성 시트의 파일 메뉴 차단을 확인했다. 내보내기 상세의 Escape, 미리보기 팬과 핀치, PNG 저장 및 객체 삭제 뒤 포커스 복귀도 통과했다.

#### 3. ZIP 처리 중 바깥 입력과 오류 복구

- **대상과 코드.** `useProjectImport`의 읽기, 미리보기 준비, 저장 및 실패 상태에서 바깥 입력 허용 여부와 복구 동작을 계산한다. 바깥 입력 조건과 전체 닫기 금지 조건은 역할이 다르므로 구분한다. 저장 중에는 기존 `preventDismissal`과 저장 중복 방지를 유지하고, 읽기나 미리보기 준비에는 바깥 입력에 한해 보호 조건을 적용한다. 데스크톱 모달과 모바일 시트는 같은 상태를 사용한다. `project-import.tsx`의 기존 `FilePicker`, `IconButton`과 저장 명령을 연결한다. 파일 문제는 파일을 다시 선택하고 저장 실패는 검증한 같은 문서로 재시도한다. 처리와 검증은 기능 모듈이 관리한다. 파일 교체나 허용된 종료 시 기존 취소 신호를 정리하고 늦게 도착한 이전 응답을 표시하지 않는다. [프로젝트 목록 UI](requirements.md#프로젝트-목록-ui) [코드 구조](requirements.md#코드-구조) [프런트엔드 개발 가이드](../developer-portfolio-f4b7/codes/frontend.md#설계-규칙)
- **시안 대조.** 파일명, 진행 안내, 미리보기와 기본 높이의 하단 버튼 배치를 두 기기에서 확인한다. 시안의 파일 검증 실패에 있는 아이콘형 재선택에서 버튼 형태와 이름을 확인한다. 시안의 저장 실패에 남은 `다시 시도` 화면 문구는 최신 요구사항에 따라 아이콘형 재시도와 접근 가능한 이름으로 대체한다. 저장 중에도 모바일 시트를 다른 스냅 높이로 이동할 수 있어야 한다.
- **브라우저 TDD.** `project-list.test.ts`의 실제 앱에서 저장한 ZIP을 재사용한다. 파일 읽기와 미리보기 합성이 완료되지 않도록 각각 기존 브라우저 경계에서 응답을 제어하고, 두 기기에서 바깥을 클릭하거나 탭해도 창, 파일명과 주소가 유지되는지 확인한다. 저장은 기존 IndexedDB 지연 시나리오를 확장해 바깥 입력, 닫기, 취소, Escape와 중복 확인을 적용하고 지연 해제 후 원본 이미지가 복원된 프로젝트 한 건이 열리는지 확인한다. 잘못된 파일은 파일명과 오류가 표시된 상태에서 재선택 아이콘으로 정상 ZIP을 선택한다. 별도 저장 실패는 파일 선택 창 없이 같은 파일을 재시도하고 복원된 편집 화면과 목록의 프로젝트 수로 결과를 확인한다. 복구 버튼은 역할과 이름으로 찾고, 보이는 버튼 문구가 없는지는 화면 표시로 확인한다. [테스트 코드](requirements.md#테스트-코드) [프런트엔드 개발 가이드](../developer-portfolio-f4b7/codes/frontend.md#테스트)

- **실행 결과.** 데스크톱과 모바일에서 파일 읽기, 미리보기 준비와 저장 중 바깥 입력을 차단했다. 손상 파일, 미지원 버전과 원본 개수 초과는 파일명과 실패 원인을 표시하고 미리보기 위치의 아이콘으로 파일을 재선택한다. 저장 실패는 미리보기를 유지한 채 하단 아이콘으로 같은 ZIP을 복원한다. Chromium 브라우저 검사 17건이 통과했다. 390×844에서 시안과 서비스의 타일 크기 및 하단 버튼 위치가 일치했다. 서비스의 오류 타일은 시안보다 약 15px 아래에 있다. 파일 오류에 맞춰 스냅 높이를 동적으로 바꾸면 하단 버튼이 화면 밖으로 밀려 현재 스냅을 유지했다. 320×400에서도 오류 안내와 실행 버튼을 확인했다.

#### 4. 시트의 기본 높이 도달 시간 개선

- **대상과 코드.** 열기 입력부터 시트 첫 표시와 기본 높이 정착까지 따로 측정한다. 프로젝트 필터와 속성은 공용 시트 진입 구간을, 내보내기는 메모 저장과 최신 리비전 대기를, ZIP은 파일 선택과 첫 처리 상태 표시를 구분한다. 진입 전에 지연이 관찰되면 해당 상태를 관리하는 기능 모듈에서 불필요한 준비를 첫 화면 뒤로 미루거나 기존 데이터를 재사용한다. 저장 및 검증이 끝나야 사용할 수 있는 조작은 현재 조건을 유지한다. 스냅 높이와 전환을 수정해야 하면 실제 단축이 확인된 공개 방식을 검토하고 닫힘, 키보드와 포커스의 검증을 다시 수행한다. 1.23.0의 이전 측정은 첫 표시 개선과 기본 높이 도달 시간 및 닫힘 실패를 구분해 참고한다. [모바일 바텀 시트 요구사항](requirements.md#모바일-바텀-시트) [프런트엔드 개발 가이드](../developer-portfolio-f4b7/codes/frontend.md#설계-규칙)
- **TDD 미적용.** 임의의 시간 기대값을 새 테스트에 넣지 않는다. 같은 브라우저, 기본 높이와 파일 조건에서 여러 번 비교해 기본 높이 정착 중앙값과 변동 폭을 기록한다. 준비 순서가 바뀌면 저장 직후의 메모와 ZIP에서 복원한 이미지가 실제 출력에 포함되는 기존 테스트를 재실행한다. 단축이 측정 오차 범위에 머물거나 모달 동작이 바뀌면 그 접근을 적용하지 않는다. [정량 개선 기록](requirements.md#정량-개선-기록) [프런트엔드 개발 가이드](../developer-portfolio-f4b7/codes/frontend.md#테스트)

- **실행 결과.** 390×844 Chromium에서 필터를 다섯 번 열어 첫 표시와 정착을 측정했다. 닫힘 변경 전후의 첫 표시 중앙값은 81ms와 82ms, 기본 높이 정착은 모두 386ms였다. 1.22.1은 브라우저의 `smooth` 스크롤로 초기 위치까지 이동하며 이동 시간을 지정하는 공개 옵션을 제공하지 않는다. 기본 높이, 스냅과 모션 감소 설정을 유지했고 기본 높이 도달 시간 단축은 미충족 상태다.

### 바깥 입력과 X 버튼의 닫힘 시간

아래는 즉시 닫힘을 적용한 시점의 비교 계획과 관찰 결과다. 새 전환의 계측은 [공용 시트 통합 검증](#6-통합-검증과-이전-모바일-시트-정리)을 따른다.

[모바일 바텀 시트](requirements.md#모바일-바텀-시트)의 기준을 필터, 이미지 속성, 이미지 내보내기와 ZIP 불러오기에 적용한다. 기본 높이에서 X와 바깥 영역이 모두 화면에 표시되고 닫을 수 있는 상태를 비교한다. [ZIP 처리 중 닫힘 예외](requirements.md#프로젝트-목록-ui)와 기존 화면별 포커스 복귀를 검증한다.

#### 1. 입력 전달과 화면 제거 시간 비교

- **관찰과 시안 대조.** `mobile-projects.html`과 `mobile-canvas.html`에서 X 버튼과 실제로 조작할 수 있는 바깥 영역의 배치, 어두운 오버레이와 투명한 속성 시트를 대조한다. ZIP 시안은 X와 준비 완료 또는 오류 상태의 바깥 클릭이 모두 창을 닫는다. 필터와 내보내기의 바깥 닫힘은 서비스 요구사항을 기준으로 한다. [HTML 시안 대조 기준](requirements.md#ui-상세)
- **측정과 착수 조건.** 포인터를 놓은 시점부터 `click` 전달, 공개 닫힘 요청, 시트와 오버레이가 함께 사라지는 첫 표시 프레임까지의 구간을 각각 확인한다. 같은 기기, 브라우저, 화면 크기, 입력 방식과 포커스 상태에서 X와 바깥 입력의 순서를 번갈아 측정한다. 터치와 마우스의 결과는 따로 기록하고, 가상 키보드가 열린 상태의 뷰포트 변화도 별도로 확인한다. 중앙값과 측정 범위를 비교하고 표시 프레임의 관찰 해상도를 명시한다. [정량 개선 기록](requirements.md#정량-개선-기록)
- **TDD 미적용 및 초기 관찰.** 개발 서버를 사용해 390×844 로컬 Chromium과 WebKit에서 모바일 필터의 X와 바깥 영역을 탭과 마우스 클릭으로 각각 네 번 조작했다. 모든 표본에서 포인터를 놓은 뒤 첫 관찰 프레임에 시트 DOM이 제거됐다. 탭에서 `pointerup`과 `click`의 차이는 0~3ms였다. 이 관찰 범위는 로컬 브라우저의 DOM 제거 시점이다. 기존 브라우저 검사는 `click`에서 측정을 시작하므로 그 전에 발생하는 지연을 포함하지 않는다. 입력별 차이가 나타나는 조건을 확보한 뒤 원인에 해당하는 구현 절차를 시작한다.

#### 2. 공용 시트의 바깥 닫힘 시간 개선

- **코드 작성.** `shared/ui/mobile-sheet.tsx`의 닫힘 상태와 오버레이의 동시 제거, React Aria `Sheet`의 공개 닫힘과 포커스 관리 기능을 사용한다. 설치 버전에서 바깥 입력은 `pointerdown`으로 시작 위치를 확인하고 `click`에서 닫힘을 요청한다. X 버튼도 일반 포인터 입력에서는 React Aria의 `onPress`를 `click`에서 확정한다. 실제로 `click` 도착 전 차이가 확인되면 X 버튼과 바깥 입력을 받는 요소의 `touch-action` 및 브라우저 입력 처리 차이를 확인한다. 해당 차이가 원인이면 `mobile-sheet.css`에서 실제 바깥 입력을 받는 공개 스타일 적용 대상에 한해 `touch-action: manipulation`을 비교한다. 시트 스와이프, 미리보기 핀치와 브라우저 확대를 확인한 뒤 적용 여부를 결정한다. 닫힘 요청 이후 차이가 확인되면 기능의 종료 처리와 공유 상태 갱신을 추적하고 지연의 원인이 되는 부분만 수정한다.
- **구현 제약.** 닫힘 상태는 기존 책임 모듈에서 한 번만 변경한다. 공용 시트에는 ZIP 조건이나 서비스별 상태를 추가하지 않고 `shouldCloseOnInteractOutside`의 기존 호출 방식으로 제한을 전달한다. 자체 `pointerdown` 또는 `pointerup`에서 시트를 제거하거나 프레임마다 상태를 갱신하면 취소된 조작이 닫힘으로 이어지거나 뒤쪽 요소가 같은 입력을 받을 수 있다. 라이브러리 내부 DOM, 강제 동기 렌더링, 입력 지연 타이머, `preventDefault()`와 `stopPropagation()`에 의존하지 않는다. 공개 기능이나 바깥 영역의 스타일만으로 안전하게 개선할 수 없는 조건은 재현 결과와 함께 기록한다. [코드 구조](requirements.md#코드-구조) [React 합성과 상태](requirements.md#react-합성과-상태) [프런트엔드 개발 가이드](../developer-portfolio-f4b7/codes/frontend.md#설계-규칙)
- **브라우저 TDD.** 재현된 경우 기존 `project-list.test.ts`의 필터 닫기 검사를 확장한다. 같은 프로젝트 카드와 필터 상태를 준비한 뒤 실제 탭 또는 클릭으로 X와 카드 위 오버레이를 각각 조작한다. 포인터를 놓은 뒤 첫 관찰 프레임에 시트가 사라지고 카드 위치가 다시 입력을 받는지 비교한다. 첫 탭은 주소와 필터 상태를 유지하고 실행 버튼에 포커스를 복귀시킨다. 같은 카드를 다시 탭하면 편집기로 이동해야 한다. 바깥에서 시작한 입력이 취소되거나 드래그로 끝나면 시트를 유지하는 사례도 검증한다. 현재 환경에서 두 입력의 차이가 재현되지 않으면 기존 동작 검사를 유지하고 실기기 계측으로 재현 여부를 판단한다.
- **테스트 코드.** 기존 프로젝트 데이터와 역할 및 접근 가능한 이름으로 요소를 찾는다. 포인터 해제와 표시 프레임의 관찰 코드는 테스트에서만 실행하고, 내부 상태, 이벤트 호출 횟수와 CSS 클래스는 기대값으로 사용하지 않는다. 화면 상태 변화나 프레임을 기다린다. 고정 대기 시간이나 공통 밀리초 상한을 CI 통과 조건으로 사용하지 않는다. [테스트 코드](requirements.md#테스트-코드) [프런트엔드 개발 가이드](../developer-portfolio-f4b7/codes/frontend.md#테스트)

#### 3. 화면별 회귀와 실기기 확인

- **브라우저 회귀.** `inspector.test.ts`는 속성 시트의 바깥 탭이 파일 메뉴를 실행하지 않고 X와 같은 시점에 시트를 제거하는지 확인한다. `mobile-export.test.ts`는 내보내기의 바깥 입력과 X, 한도 상세의 Escape, 미리보기 스크롤과 핀치, PNG 저장을 확인한다. `project-list.test.ts`는 ZIP 준비 완료와 오류에서 두 닫기 입력을 비교한다. 읽기, 미리보기 준비, 저장 중에는 바깥 입력으로 파일명과 진행이 유지되는지 기존 지연 시나리오로 확인한다. 시트 스냅과 화면 키보드, 포커스 복귀는 기존 검사로 검증한다.
- **실기기 확인 및 완료 기준.** 5173 운영 빌드에서 같은 조건으로 변경 전후를 계측한다. Android와 iOS 실기기 및 재현 브라우저에서 오버레이 색과 X 위치가 시안에 맞는지, 두 입력 모두 포인터를 놓은 뒤 같은 표시 프레임 기준으로 시트와 오버레이가 사라지는지 확인한다. X 자체의 지연이 증가하지 않아야 한다. 브라우저별 프레임 해상도보다 작은 차이와 반복해서 관찰되는 추가 프레임을 구별한다. 이 단계는 별도 TDD를 추가하지 않고 위 시나리오의 회귀 실행과 실기기 측정으로 검증한다. 미측정 환경과 재현되지 않은 조건은 완료 여부와 함께 기록한다. [정량 개선 기록](requirements.md#정량-개선-기록) [프런트엔드 개발 가이드](../developer-portfolio-f4b7/codes/frontend.md#테스트)

### 열림과 닫힘 속도 및 본문 표시 개선

아래는 React Aria `Sheet`의 열림 및 닫힘 시간과 본문 표시를 비교한 기록이다. 이후 적용한 즉시 닫힘은 [모바일 시트의 즉시 닫힘과 ZIP 복구](#모바일-시트의-즉시-닫힘과-zip-복구)에 있다. 새 시트의 닫힘은 [공용 모바일 바텀 시트 설계와 전환](#공용-모바일-바텀-시트-설계와-전환)의 기준을 적용한다.

최초 전환을 적용한 운영 빌드를 비교 기준으로 사용한다. 속도 개선과 본문 표시 결과는 아래 절차별로 기록한다.

#### 1. 시안과 서비스의 기준 측정 및 공개 기능 확인

- **시안과 기준 측정.** `temps/canvas-ui/html/`의 모바일 목록과 편집기에서 네 시트를 처음 표시하고, 중간 높이에서 손가락을 멈춘 뒤 끝까지 펼치며, 버튼과 하향 스와이프로 각각 닫는다. 시안의 첫 높이, 머리글과 본문 순서, 드래그 중 설정의 노출 순서, 닫히면서 가려지는 방향을 기록한다. 두 HTML 시안에 있는 220ms는 드래그 뒤 위치가 정착하는 전환의 값이다. 버튼을 통한 첫 열림과 닫힘 시간을 각각 관찰하고 현행 서비스에서도 같은 조작을 반복한다.
- **측정 기준.** 열기 조작부터 첫 표시 프레임과 기본 높이의 정착까지 각각 걸린 시간을 측정한다. ZIP은 파일 선택이 전달된 시점부터 측정하고 미리보기 생성 시간은 따로 기록한다. 닫기는 버튼이나 Escape로 닫기를 실행한 시점, 또는 닫기로 이어진 스와이프에서 손을 뗀 시점부터 시트 전체가 화면에서 사라진 첫 프레임까지 측정한다. 닫힘 시간, 배경을 다시 조작할 수 있는 시점과 포커스가 복귀하는 시점은 각각 기록한다. 브라우저, 기기, 화면 크기, 모션 설정, 시작 높이와 파일 조건을 같게 두고 여러 번 측정한다. 전후 중앙값과 변동 폭을 비교하고 측정 오차 범위의 차이는 단축으로 판단하지 않는다.
- **착수 조건.** 현재 React Aria 1.22.1의 열림과 닫힘은 브라우저의 부드러운 스크롤을 사용한다. 공개 `swipeAnimation`은 이동에 동기화하는 시각 효과를 제공한다. 현재 공개 인터페이스에는 시트 이동 시간과 가속도를 직접 지정하는 옵션이 없다. 표시 시작 지연과 시트 이동 시간 중 어떤 구간을 공개 기능으로 단축할 수 있는지 확인한다. 1.23.0의 열림 시작 지연 개선은 비교 후보로 삼고, 열림과 닫힘을 각각 계측한다. 의존성 변경은 이 단계의 결과와 [코드 구조](requirements.md#코드-구조)의 적용 조건을 확인한 뒤 별도로 결정한다.
- **TDD 미적용.** 첫 표시, 기본 높이 정착, 닫힘 완료를 같은 조건에서 기록해 비교 기준을 마련한다. 본문 노출 절차는 독립적으로 착수할 수 있다. [프런트엔드 개발 가이드](https://nwlee.com/codes/frontend.md)

**기준 측정 완료.** 390×844 Chromium 터치 환경에서 운영 빌드별로 7회 측정했다. 1.22.1의 기본 높이 정착 중앙값은 필터 331ms, 속성 397ms, 내보내기 448ms, ZIP 360ms였다. 버튼으로 닫은 뒤 완전히 사라질 때까지 걸린 중앙값은 각각 264ms, 330ms, 364ms, 298ms였다. 1.23.0은 네 화면의 첫 표시를 각각 약 한 프레임 앞당겼지만 기본 높이 정착은 각각 331ms, 398ms, 448ms, 359ms였다. 화면에 표시된 기본 높이는 각각 326px, 464px, 582px, 403px로 시안과 일치했다. HTML 시안의 속성과 필터, 내보내기는 버튼을 누르면 다음 관찰 프레임에서 이동을 끝냈다. 220ms는 시안의 드래그 정착 값으로 확인했다.

#### 2. 공용 시트 열림과 닫힘 개선

- **대상과 시안 재현.** 공용 `MobileSheet`의 열림과 닫힘을 대상으로 한다. 첫 열림은 화면 하단에서 기본 높이로 이어지고, 닫힘에서는 핸들, 머리글, 본문과 해당 화면의 배경 표시가 함께 전환되는 것을 시안과 대조한다. 첫 표시와 버튼을 사용할 수 있는 시점을 각각 확인한다. 속도 조절은 절차 1에서 실제 단축이 확인된 공개 기능에 한해 적용한다. 두 전환 중 하나를 공개 기능으로 단축할 수 없으면 그 전환의 다음 결정을 남긴다. 배경 효과만 빨라진 결과는 시트 이동 시간 단축과 구분한다.
- **브라우저 TDD.** `project-list.test.ts`의 모바일 필터에서 열기 직후 닫기와, 닫은 직후 다시 열기를 검증한다. 같은 시트가 중복으로 표시되거나 마지막 핸들이 멈추지 않고, 닫힘이 끝난 뒤 실행 버튼에 포커스가 돌아오는지 확인한다. 닫기 버튼과 Escape를 사용한 경우 및 모션 감소 설정에서도 시트 재열기와 배경 조작 복귀를 확인한다. 시간 자체는 임의의 고정값을 단언하는 회귀 테스트 대신 절차 1의 반복 계측으로 검증한다.
- **완료 기준.** 같은 조건에서 첫 열림과 닫힘의 완료 시간이 각각 단축되고, 각 전환의 중간 프레임과 모달 동작이 유지된다. 제스처와 포커스 관리는 React Aria 공개 기능을 사용하고, 이동 프레임마다 화면의 React 상태를 갱신하지 않는다. 공개 기능의 한계 때문에 남은 전환은 완료로 표시할 수 없다. [코드 구조](requirements.md#코드-구조) [프런트엔드 개발 가이드](https://nwlee.com/codes/frontend.md)

**속도 개선 보류.** 1.23.0의 Chromium 비교 빌드에서는 닫기 조작 뒤 화면에서 약 한 프레임 만에 사라졌고, WebKit에서는 필터 닫힘이 3초 안에 완료되지 않는 경우가 있었다. 부드러운 닫힘과 브라우저 간 동작을 모두 충족하는 공개 옵션을 확인하지 못해 1.22.1을 유지한다. 브라우저가 결정하는 이동 시간과 가속도를 같은 요구사항 아래에서 단축할 공개 방법이 확인되면 이 절차를 재개한다.

#### 3. 이미지 속성 시트의 드래그 중 본문 표시

- **대상과 시안 재현.** 이미지 속성 패널의 본문 표시 영역을 갱신한다. 모바일 편집기 시안에서 핸들과 머리글을 위로 움직이면서 썸네일, 이름과 탭의 배치, 너비와 높이, 배치 비율, 불투명도, 품질과 객체 삭제가 드러나는 순서를 확인한다. 메모 탭에서 글자 크기, 배경색 및 색상 상세의 뒤로가기도 확인한다. 390×844 Chromium의 현행 서비스에서는 시트가 781px까지 드러났을 때 본문 높이가 약 297px에 머물러, 화면 안에 들어온 불투명도 입력란이 잘린다.
- **브라우저 TDD.** `inspector.test.ts`에서 이미지를 선택하고 시트의 핸들 영역을 끌어 기본 높이와 전체 높이 사이에서 멈춘다. 손을 떼기 전에 불투명도 조작이 화면에 드러난 시트 영역 안에서 실제로 표시되는지 확인한다. 기존 너비 입력란과 먼저 표시된 조작의 크기가 유지되고, 추가로 드러난 공간에 본문이 이어지는지 검증한다. 메모 탭에서도 중간 높이에 글자 설정이 표시되는지 확인하고, 손을 뗀 뒤 색상 상세로 이동했다가 돌아온다. 기존 너비 입력 포커스, 키보드 표시와 값 유지 시나리오를 재사용한다.
- **완료 기준.** 손을 떼기 전에도 사용자에게 표시될 조작을 확인하고, 전체 높이 정착 뒤 스크롤과 저장이 가능해야 한다. 기존 전체 높이에서의 삭제 및 속성 시트를 닫은 뒤 파일 메뉴를 사용하는 흐름을 유지한다. 이미지와 메모의 편집 상태는 기존 기능이 관리한다. [React 합성과 상태](requirements.md#react-합성과-상태) [프런트엔드 개발 가이드](https://nwlee.com/codes/frontend.md)

**변경 전 재현.** Chromium 390×844에서 핸들을 위로 끌다가 멈췄다. 너비 입력란의 크기는 유지됐고 불투명도 입력란의 좌표는 화면 안에 들어왔지만, 해당 위치를 터치해도 입력란에 닿지 않았다.

**수정 확인.** 기본 높이는 스냅에 사용하고 속성 본문은 전체 시트 높이를 기준으로 배치한다. 같은 네이티브 터치에서 손을 떼기 전에 불투명도 입력란이 표시되고 입력란 중심이 터치 대상인 것을 확인했다. 시안 대조에서도 너비, 배치 비율 다음에 불투명도와 이미지 품질이 나타났다. 메모 탭은 중간 높이에서 글자 크기 입력이 표시됐고, 스와이프를 마친 뒤 색상 상세로 이동했다가 돌아올 수 있었다. 높이 이동에 필요한 새 React 상태나 관찰자는 추가하지 않았다.

화면 키보드가 시트를 가릴 때와 짧은 창에서 키보드로 포커스를 이동할 때는 현재 스냅 높이를 기준으로 본문을 스크롤한다. 390×844 화면 키보드 모의 검사에서 시트 위치와 편집값을 유지했고, 320×280에서는 Tab으로 높이 입력란에 도달해 값을 저장했다.

#### 4. 이미지 내보내기 시트의 드래그 중 본문 표시

- **대상과 시안 재현.** 모바일 내보내기 시트에서 체크무늬 미리보기, 배율과 초기화, 파일 형식과 품질, 파일 정보와 저장, 한도 상세의 순서를 비교한다. 기본 높이에서 미리보기 또는 머리글에서 스와이프를 시작한 뒤 중간 높이에도 미리보기의 크기와 배율 조작의 배치가 유지되고 아래 설정이 차례로 드러나는지 확인한다. 전체 높이에서는 미리보기 드래그와 핀치, 본문 스크롤을 각각 검증한다. 일반 미리보기의 최대 배율은 [시안 대조 예외](#일반-내보내기-미리보기-배율-기준)를 따른다.
- **브라우저 TDD.** `mobile-export.test.ts`에서 스와이프 중 파일 형식이나 품질 조작이 표시될 위치에서 손가락을 멈추고, 미리보기와 배율은 같은 크기이며 뒤따르는 설정은 화면에 표시되는지 확인한다. 전체 높이에서 미리보기만 드래그하거나 핀치하고, 본문을 별도로 스크롤해 저장 조작에 도달한다. 미리보기 조작 전후 PNG의 치수와 바이트, 한도 상세의 왕복과 포커스 복귀는 기존 시나리오로 확인한다.
- **완료 기준.** 중간 높이에서도 본문이 차례로 드러나고 미리보기 조작이 시트의 높이와 본문 스크롤에 영향을 주지 않아야 한다. 출력, 미리보기와 시트의 상태를 각각 관리하고 데스크톱 Offcanvas와 출력 범위를 기존 검사로 확인한다. [모바일 내보내기 UI](requirements.md#모바일-내보내기-ui) [프런트엔드 개발 가이드](https://nwlee.com/codes/frontend.md)

**변경 전 재현.** Chromium 390×540에서 미리보기 중앙을 위로 스와이프하다 멈췄다. 미리보기 크기와 배율 표시 위치는 유지됐지만 화면 안에 들어온 `전체 JPG 품질` 레이블이 본문 영역에 잘렸다.

**수정 확인.** 내보내기 본문을 전체 시트 높이로 배치했다. 390×844 중간 프레임에서 체크무늬 미리보기, 배율과 형식의 크기와 순서는 유지되고 파일 정보와 저장 버튼이 차례로 드러나는 것을 HTML 시안과 대조했다. 미리보기 조작의 전환은 기존 스냅 상태를 계속 사용한다.

#### 5. 프로젝트 필터와 ZIP 불러오기 시트의 드래그 중 본문 표시

- **필터 시안과 검증.** 모바일 목록 시안의 어두운 배경, 중앙 핸들, 제목, 검색과 정렬, 동일한 너비의 `초기화`와 `확인`을 대조한다. 중간 높이와 짧은 화면에서 가림이 있는지 확인한다. **TDD는 가림이 재현되는 경우 적용한다.** `project-list.test.ts`에서 제목 또는 검색란 주변을 끌고 중간 높이에서 멈춰 검색과 정렬, 화면에 들어온 하단 조작의 표시를 확인한다. 검색 입력을 확정해 목록 결과를 검증하고 기존 키보드 가림과 포커스 복귀 시나리오를 재사용한다.
- **ZIP 시안과 브라우저 TDD.** 모바일 목록 시안의 파일명, 가로 미리보기, 오류와 재선택, 저장 진행 표시, 하단의 `취소`와 `불러오기`를 대조한다. `project-list.test.ts`에서 앱이 저장한 ZIP을 선택하고 기본 높이에서 파일명 또는 미리보기를 끌어 중간 높이에 머무른다. 손을 떼기 전에 해당 화면 영역에 들어온 파일명과 미리보기, 진행 안내와 하단 버튼이 유지되는지 확인한다. 저장을 지연시킨 상태에서도 높이를 바꾸고 같은 파일의 저장이 완료되는지 검증한다. 오류와 동일 파일 재시도, 저장 중 닫기 제한과 복원된 이미지 확인은 기존 시나리오를 재사용한다.
- **완료 기준.** 필요한 변경은 목록의 모바일 시트 표시 범위에 한정한다. 데스크톱 필터 팝오버와 ZIP 확인 모달의 조작을 유지하고, 필터 초안과 ZIP 저장 진행은 각각의 기능이 관리한다. [프로젝트 목록 UI](requirements.md#프로젝트-목록-ui) [프런트엔드 개발 가이드](https://nwlee.com/codes/frontend.md)

**변경 전 대조.** 필터는 390×844, 390×440, 844×390 및 390×844에서 글자를 200%로 확대한 조건에서 검색란, 정렬과 하단 버튼이 잘리지 않았다. ZIP 불러오기는 긴 파일명으로 저장한 뒤 파일명에서 위로 스와이프할 때 미리보기 하단과 저장 진행 안내가 화면 안에 들어왔지만 본문에 잘렸다. 이 재현 조건을 기존 ZIP 저장과 복원 시나리오에 추가했다.

**수정 확인.** ZIP 본문은 긴 파일명, 미리보기와 저장 안내를 표시하는 데 필요한 높이를 확보한다. 높이가 낮은 화면에서는 미리보기 높이를 조절해 기본 스냅에서도 하단 버튼을 조작할 수 있게 했다. 390×844, 390×440, 844×390 및 390×844에서 글자를 200%로 확대한 조건에서 모두 기본 높이와 전체 높이의 `불러오기` 버튼을 확인했다. 각 화면에서 미리보기 크기는 스냅을 바꾸는 동안 유지된다. 필터의 레이아웃은 변경할 필요가 없었다.

중간 높이의 시안에서는 ZIP 하단 버튼이 화면 아래에 붙어 있다. 서비스에서는 버튼도 본문과 함께 위로 이동하며 전체 높이에 도달하면 화면 하단에 놓인다. 중간 높이에서 파일명, 미리보기, 저장 안내와 하단 버튼이 겹치지 않는 것을 확인했다.

#### 6. 운영 빌드에서 화면, 조작과 성능 재검증

- **화면과 조작 검증.** 5173의 운영 빌드에서 네 시트의 첫 열림, 기본 높이와 전체 높이 사이의 이동, 최종 닫힘을 HTML 시안과 대조한다. 같은 화면과 조작을 기록해 전환 중간 프레임에서 핸들, 머리글, 본문과 하단 조작의 위치, 크기와 가림을 확인한다. 기본 390×844, 짧은 세로 화면, 가로 화면, 200% 글자 확대와 모션 감소 조건을 구분한다. 키보드가 열리거나 닫힐 때와 모의 화면 축소 조건에서 입력란, 문서 스크롤과 포커스를 확인한다. 물리 기기에서 확인하지 못한 동작은 별도 상태로 기록한다.
- **TDD 미적용 및 완료 기준.** 앞 절차의 사용자 시나리오를 재실행하고 기존 데스크톱과 파일 저장 회귀 테스트도 확인한다. 조작 중 표시를 검증할 때는 역할과 이름으로 찾은 요소가 화면에 드러난 시트 범위에 충분히 들어오는 중간 프레임에서 잘림과 가림을 확인한다. 조작 시작점과 이동 거리는 시트와 대상 요소의 실제 위치에서 정한다. 절차 1의 열림과 닫힘 시간, 프레임 간격과 React 렌더링을 비교하고, ESLint, 타입 검사, 단위 테스트, 운영 빌드와 브라우저 테스트를 확인한다. 화면별 통과 결과와 미검증 조건을 플랜에 남긴다. [테스트 코드](requirements.md#테스트-코드) [정량 개선 기록](requirements.md#정량-개선-기록) [프런트엔드 개발 가이드](https://nwlee.com/codes/frontend.md)

**회귀 검증 완료.** 5173 운영 빌드에서 단위 테스트 77개와 브라우저 테스트 89개, ESLint와 타입 검사를 통과했다. Chromium에서 HTML 시안과 기본 높이, 드래그 중간 프레임, 전체 높이를 대조했다. 미리보기 드래그와 핀치, 본문 스크롤, PNG 치수와 바이트, ZIP 저장과 복원, 포커스 복귀 및 데스크톱 동작을 기존 시나리오로 확인했다. 화면 키보드는 모의 검사로 검증했다. 실제 모바일 기기의 키보드와 주사율별 입력 응답은 추가로 확인해야 한다.

**성능 비교.** 390×844 Chromium 터치 환경에서 이미지 한 장과 메모가 있는 편집 화면 및 같은 파일을 사용하는 ZIP 시트를 대상으로, 손을 떼기 전에 프레임마다 네이티브 터치 이동을 12회 전달하는 조작을 세 번 반복했다. 비교 구간의 프레임 간격 95백분위는 변경 전후 16.7~16.8ms였고, 수정한 세 시트의 React 루트 커밋은 이동 구간마다 전후 모두 1회였다. 별도 예비 실행 한 차례에서는 이미지 속성에서 33ms 간격 두 건이 관측됐다. 이 측정으로 실제 기기의 끊김 여부를 판정하지 않는다.

최종 빌드에서 열림 완료 시간 중앙값은 필터 331ms, 속성 397ms, 내보내기 448ms, ZIP 357ms였다. 버튼 닫힘은 각각 265ms, 330ms, 364ms, 296ms였다. 변경 전과 차이가 최대 3ms여서 이 값은 동작 속도 개선 근거로 사용하지 않는다.

아래 1~6은 공용 시트를 적용할 당시의 절차와 검증 결과다.

### 1. 공개 기능과 화면 기준 확인

- **대상과 시안 확인.** 설치된 React Aria 버전의 스냅, 본문 스크롤, 닫힘, 배경 잠금, 포커스 복귀와 키보드 보정의 공개 범위를 확인한다. `temps/canvas-ui/html/`의 모바일 목록과 편집기에서 네 시트를 직접 조작한다. 각 시트의 첫 노출 높이, 핸들, 제목과 닫기, 본문 첫 조작 및 하단 버튼을 기록한다. 현재 서비스에서는 같은 화면에서 속성 시트와 필터의 드래그 종료 직후 핸들이 멈추는 구간을 재계측한다.
- **키보드 확인과 착수 판정.** 현재 브라우저 설정에서는 화면 키보드가 표시될 때 브라우저가 레이아웃을 이미 줄일 수 있다. 레이아웃이 줄어드는 조건과 표시 영역만 가려지는 조건에서 하단 여백이 중복되지 않는지, 스크롤로 마지막 조작에 도달하는지 확인한다. 기본 높이에서 하단 입력란 탭과 키보드 접근이 실패하면 가려진 영역과 스크롤할 수 있는 요소를 기록한다. 공개 기능으로 검증 가능한 화면부터 전환한다. 비공개 스크롤 요소에 접근하거나 스와이프를 자체 구현해야 하는 조건은 적용 전에 남은 제약으로 기록한다. [코드 구조](requirements.md#코드-구조) [프런트엔드 개발 가이드](https://nwlee.com/codes/frontend.md)
- **TDD 미적용.** 이 절차에서는 기존 앱과 독립 시안의 조작을 직접 확인하고 변경 전 측정값을 확보한다. 화면 키보드 모의 검사와 실제 기기 검증을 구분한다. 화면별 재현 결과와 전환 착수 판정을 기록하면 완료한다.

**착수 확인.** 5173의 독립 검증에서 React Aria 1.22.1의 공개 구성으로 첫 스냅 위치 표시와 입력 포커스를 확인했다. Chromium 터치 실험에서는 상향 스와이프로 전체 높이까지 이동했다. 실제 시트 상단에서 본문 시작 위치를 분리한 구성에서 Chromium, WebKit과 Firefox 모두 닫기 버튼으로 시트가 사라지고 포커스가 복귀했다. 상단 여백이 없는 전체 높이 구성에서는 Chromium과 WebKit의 닫힘이 완료되지 않는 경우가 있었다. 시안의 상단 여백을 유지하는 공통 구조에서 닫힘을 회귀 검증한다. 기존 서비스의 390×844 Chromium 재계측에서는 속성 시트가 61px, 필터가 16px 높이에 머문 뒤 제거됐다. 키보드 모의 검사와 실제 기기 키보드 검증은 화면별 전환에서 진행한다.

### 2. 프로젝트 필터에 공통 시트 적용

- **대상과 시안 재현.** 공통 시트와 모바일 필터를 전환한다. 목록 위의 어두운 배경과 둥근 시트 상단, 중앙 핸들, 제목과 닫기 버튼을 맞춘다. 검색란과 정렬 선택은 세로로 배치하고 같은 너비의 `초기화` 및 `확인`을 하단에 나란히 배치한다. 기본 높이와 전체 높이, 짧은 화면에서 검색란 및 두 버튼에 도달해 조작할 수 있는지 확인한다. 데스크톱 필터 팝오버는 기존 테스트로 검증한다. [프로젝트 목록 UI](requirements.md#프로젝트-목록-ui)
- **브라우저 TDD.** 기존 `project-list.test.ts`의 실제 프로젝트 목록을 사용한다. 제목과 검색란 주변에서 위로 스와이프하면 시트가 펼쳐지고, 일반 탭은 입력 포커스나 정렬 선택을 실행하는지 확인한다. 기본 높이와 전체 높이에서 이름 검색란을 탭한 뒤 키보드 표시 조건에서 입력란 전체와 입력값이 보이는지 검증한다. 일반 키보드의 Tab으로 정렬 및 `확인`에 도달해 실제 목록 결과가 바뀌는지 확인한다. 닫기, Escape와 하향 스와이프 뒤 배경 스크롤, 목록 위치와 포커스를 검증한다. 드래그를 놓은 뒤 화면 안에서 핸들이 멈추는 구간이 있는지 연속 프레임으로 확인한다. 검색과 정렬의 적용 시점은 기존 시나리오로 검증한다.
- **완료 기준.** 검색 초안과 정렬은 필터 기능에서 관리한다. 공통 시트는 화면마다 필요한 상태나 JSX 전달 Props에 의존하지 않는다. 이전 자동 펼침과 핸들 버튼에 의존하는 테스트를 최신 사용자 조작으로 갱신한다. 닫힘 중 핸들 정지 시나리오로 전환 전 테스트 실패를 확인한다. 닫힘 마지막 프레임까지 시트와 핸들이 함께 이동하는 것을 화면에서 확인한다. [React 합성과 상태](requirements.md#react-합성과-상태) [프런트엔드 개발 가이드](https://nwlee.com/codes/frontend.md)

**변경 전 검증.** 390×844 시안에서 필터 첫 높이는 326px이며, 제목과 검색 및 정렬, 하단 버튼은 전체 높이에서도 같은 상대 위치에 있었다. 기존 서비스에서 넓게 펼친 필터를 제목에서 아래로 스와이프하는 새 회귀 시나리오는 실패했다. 같은 Chromium에서 펼침 방향의 터치 이동 12회를 세 번 계측한 프레임 간격 95백분위는 모두 16.7ms였다. 이동 중 25ms 초과 간격과 React 루트 커밋은 없었다.

**변경 후 검증.** 모바일과 데스크톱 필터 브라우저 테스트 4건 및 타입 검사가 통과했다. 390×844에서 기본 높이 326px, 검색란과 하단 버튼의 위치가 시안과 일치했다. 스크롤바 공간을 예약하는 내장 브라우저에서는 시트 너비가 시안보다 15px 좁았다. Chromium에서 내려 닫을 때 시트 상단이 화면의 721px부터 마지막 표시 프레임의 837px까지 이동했고 필터 버튼에 포커스가 돌아갔다. 같은 터치 이동 계측에서 프레임 간격 95백분위는 16.7~16.8ms였고, 25ms를 넘긴 간격은 세 번 중 한 번 발생했다. 이동 구간의 React 루트 커밋은 각 2회였다. Android 14 Chrome 에뮬레이터에서는 화면 키보드가 표시된 뒤에도 검색란과 확인 버튼이 표시되고 문서 스크롤이 0으로 유지됐다. Android 뒤로가기로 키보드를 닫은 뒤 검색 값과 포커스가 유지됐다.

### 3. 이미지 속성 시트와 입력 노출 전환

- **대상과 시안 재현.** 선택한 이미지의 썸네일, 파일명, 닫기와 이미지 및 메모 탭을 시안 순서에 맞춘다. 이미지 탭은 편집 모드, 단위가 포함된 너비 및 높이, 배치 비율, 불투명도, JPG 품질과 객체 삭제의 배치를 비교한다. 메모 탭에서는 표시 스위치, 부착 방향, 글자 크기, 배경색 상세와 뒤로가기를 확인한다. 투명 배경으로 캔버스의 밝기를 유지하고, 닫은 뒤 상단 파일 메뉴로 이동하는 흐름을 검증한다. [기기별 속성 UI와 기본 기준](requirements.md#기본-기준)
- **브라우저 TDD.** 기존 `inspector.test.ts`에서 이미지를 추가하고 기본 높이의 너비 입력을 탭한다. 키보드가 표시되는 조건에서 입력란 전체와 단위가 표시 영역 안에 들어오고, 편집값과 포커스가 유지되는지 확인한다. 시트를 펼쳐 높이로 포커스를 옮긴 뒤 메모 탭의 글자 크기와 배경색 상세의 색 코드까지 스크롤해 값을 확정한다. 탭을 바꾸거나 키보드 표시 영역을 복원한 뒤에도 시트가 열린 상태이며 확정값이 유지되는지 검증한다. 실제 기기에서는 키보드의 다음 입력 이동, 키보드 직접 닫기와 탭 전환을 별도로 확인한다.
- **완료 기준.** 시트가 열린 상태에서는 뒤의 파일 메뉴와 캔버스를 조작할 수 없다. 시트를 닫으면 이미지 선택, 캔버스 시점과 배율이 유지되고 기존 메뉴에서 실제 ZIP을 저장할 수 있다. 색상 상세의 뒤로가기, 객체 삭제 뒤 캔버스 복귀, 데스크톱 속성 패널은 기존 시나리오로 확인한다. 화면 조립과 이미지 및 메모 편집 책임을 구분하고 표시 영역 변화에 편집값을 복제하지 않는다. [React 합성과 상태](requirements.md#react-합성과-상태) [프런트엔드 개발 가이드](https://nwlee.com/codes/frontend.md)

**변경 전 검증.** 기존 모바일 속성 패널은 배경 파일 메뉴에 키보드로 접근할 수 있었다. 키보드가 표시 영역만 줄이는 Chromium 모의 조건에서는 입력란을 표시하는 과정에서 시트 외곽이 위로 움직였다. Android 14 Chrome 에뮬레이터에서는 숫자 키보드가 표시된 뒤 기본 높이의 너비 입력란이 화면 아래에 가려졌다.

**변경 후 검증.** 390×844 시트의 시작 위치는 약 380px, 그립은 31×3px, 머리글 시작 위치는 약 441px로 시안과 일치했다. Chromium에서 하향 스와이프를 놓은 뒤 시트 상단이 628px에서 마지막 표시 프레임의 837px까지 이동하고 실행 버튼에 포커스가 복귀했다. 312px의 키보드 모의 가림에서 기본 높이의 위치와 너비 입력란을 유지했다. Android 14 Chrome 에뮬레이터의 숫자 키보드가 표시된 상태에서는 505px 표시 영역 안에 너비 입력란 전체가 들어왔고, 키보드를 닫은 뒤에도 기본 높이와 입력값이 유지됐다. 전체 높이에서 색 코드 입력란은 461px 표시 영역 안에 있었다. 두 입력의 문서 스크롤은 0이었다.

### 4. 이미지 내보내기와 미리보기 조작 전환

- **대상과 시안 재현.** 어두운 배경, 제목과 닫기, 체크무늬 미리보기와 초기화, 배율 표시, PNG·SVG·JPG 선택, 전체 JPG 품질, 파일 정보, 한도 상세와 저장 버튼 순서를 기본 높이와 전체 높이에서 비교한다. 미리보기와 배율 슬라이더는 설정과 같은 본문에서 스크롤하며 높이를 전환해도 미리보기 크기가 일정해야 한다. 한도 상세의 제목, 왼쪽 뒤로가기, 오른쪽 닫기와 세로로 배치한 수치를 대조한다. [모바일 내보내기 UI](requirements.md#모바일-내보내기-ui)
- **브라우저 TDD.** `mobile-export.test.ts`에서 기본 높이 미리보기 위로 스와이프해 시트를 펼친다. 이때 미리보기 시점과 배율을 확인한다. 전체 높이에서 미리보기 안을 드래그하거나 핀치하면 시트와 본문은 움직이지 않아야 한다. 미리보기 바깥에서 본문을 스크롤하면 미리보기와 배율 조작이 함께 움직여야 한다. 한도 상세를 왕복해 설정과 시점 및 포커스가 보존되는지, 짧은 화면에서 품질과 저장 조작에 도달하는지 확인한다. 조작 전후 실제 저장한 PNG의 치수와 바이트를 비교한다.
- **완료 기준.** 미리보기의 조작과 시트 스냅은 다른 책임으로 검증한다. 슬라이더와 선택지는 키보드로 조작하고, 화면 키보드를 사용하는 입력란 시나리오는 필터와 속성에서 검증한다. 데스크톱 Offcanvas와 출력 범위를 기존 테스트로 검증한다. 일반 미리보기의 최대 배율은 [시안 대조 예외](#일반-내보내기-미리보기-배율-기준)를 따른다. [React 합성과 상태](requirements.md#react-합성과-상태) [프런트엔드 개발 가이드](https://nwlee.com/codes/frontend.md)

**변경 전 검증.** 390×844 시안에서 기본 높이는 약 582px이고 미리보기 높이는 270px이다. 기존 서비스에서는 머리글에서 위로 스와이프해 펼친 뒤에도 그립이 별도 포커스 가능한 버튼으로 남아 새 회귀 시나리오가 실패했다.

**화면과 조작 검증.** 내장 브라우저의 390×844에서 시트 상단은 약 262px, 미리보기 영역은 358×270px로 시안과 일치했다. Chromium, Firefox와 WebKit에서 파일 한도 상세로 이동한 뒤 Escape로 설정에 복귀하고, 한도 상세 버튼으로 포커스가 돌아오는 것을 확인했다. 닫기 뒤 포커스는 내보내기 실행 버튼으로 복귀했다. Chromium에서 하향 스와이프 뒤 시트 상단이 698px에서 마지막 표시 프레임의 837px까지 이동했다. 390×540 Android 에뮬레이터 터치에서 시트 상단이 0px에 머무는 동안 설정 본문이 59px 스크롤된 뒤 스와이프로 시작 위치에 복귀했다. Chromium 자동 검사에서는 본문의 양방향 키보드 스크롤, 머리글 드래그를 취소한 뒤 본문 위치 유지, 미리보기 드래그 및 핀치 뒤 동일한 PNG 바이트를 확인했다. 데스크톱 내보내기 회귀 10건이 통과했다.

### 5. ZIP 불러오기 시트 전환

- **대상과 시안 재현.** 목록의 어두운 배경, 중앙 핸들, 제목과 닫기, 굵은 파일명, 가로 미리보기, 진행 및 오류 표시와 오른쪽 하단의 `취소` 및 `불러오기`를 비교한다. 정상 ZIP과 다시 선택할 수 있는 오류에서 기본 높이와 전체 높이의 미리보기, 안내와 실행 조작을 대조한다. 짧은 화면에서도 파일명과 오류를 읽고 하단 버튼에 도달할 수 있어야 한다. [프로젝트 목록 UI](requirements.md#프로젝트-목록-ui)
- **브라우저 TDD.** `project-list.test.ts`에서 실제 프로젝트를 저장한 ZIP을 불러온다. 파일명과 미리보기에서 시작한 스와이프, 닫기와 취소 후 포커스 복귀를 확인한다. 기존 저장 인터페이스에서 저장을 지연시켜 스냅 위치가 달라져도 선택한 파일과 저장 진행이 유지되고, 닫기, 취소, 중복 확인, 바깥 탭, 닫기 방향 스와이프와 Escape로 저장을 중단할 수 없는지 검사한다. 저장 성공 뒤 복원한 이미지가 새 프로젝트에 나타나는지 확인한다. 저장 실패 때는 기존 프로젝트를 보존하고 같은 파일로 재시도할 수 있어야 한다.
- **완료 기준.** 기존 파일 확인, 오류 처리, ZIP 매니페스트와 저장 책임을 기능에서 유지한다. 저장 중 높이가 고정된다는 이전 테스트는 높이가 바뀌어도 파일과 저장이 보존되는지 확인하도록 갱신한다. 저장 실패 및 재시도 테스트와 데스크톱 확인 모달을 함께 실행한다. [코드 구조](requirements.md#코드-구조) [프런트엔드 개발 가이드](https://nwlee.com/codes/frontend.md)

**변경 전 검증.** 390×844 시안에서 기본 높이는 정상 파일의 경우 403px, 오류 안내와 파일 다시 선택 조작이 표시되는 경우 476px였다. 미리보기 크기는 358×190px였다. 기존 서비스에서 프로젝트 ZIP을 실제로 내려받아 선택한 뒤 파일명과 미리보기에서 시작한 스와이프 및 닫기 후 포커스 복귀를 확인했다. 저장을 지연시켰을 때는 위로 스와이프해도 제목의 위치가 그대로여서 새 회귀 시나리오가 실패했다.

**변경 후 검증.** 390×844 Chromium에서 정상 파일과 파일 오류의 기본 높이, 미리보기와 하단 버튼 위치가 시안과 일치했다. 정상 파일의 닫힘을 기록한 20개 프레임 동안 파일명과 미리보기가 유지됐고, 마지막 표시 프레임에서 시트 상단은 837px이었다. 파일명과 미리보기에서 스와이프한 뒤 닫기와 취소로 실행 버튼에 포커스가 돌아왔다. 저장 중 기본 높이와 전체 높이를 오가도 파일명과 진행 상태가 유지됐으며, 닫기, 취소, 중복 확인, 바깥 탭, 하향 스와이프와 Escape를 시도한 뒤에도 저장이 진행됐다. 저장 완료 뒤 두 원본 이미지가 새 프로젝트에 표시됐다. 데스크톱의 저장 실패 후 동일 파일 재시도, 생성 시각과 프로젝트 카드 검사가 통과했다. Chromium 자동화에서 모션 감소 모드의 연속 스와이프가 간헐적으로 중단됐으며, 기본 모션을 적용한 연속 스와이프는 통과했다.

### 6. 통합 검증과 사용하지 않는 시트 코드 정리

- **시안과 조작 검증.** 5173의 운영 빌드에서 네 시트의 첫 높이, 전체 높이, 내려 닫는 마지막 프레임과 포커스 복귀를 확인한다. 핸들을 포함한 머리글과 본문이 함께 움직이고 화면 아래에 핸들이 멈추지 않아야 한다. 390×844, 짧은 세로 및 가로 화면, 200% 글자 확대와 모션 감소 조건을 기록한다. 데스크톱 팝오버, 속성 패널, ZIP 모달과 Offcanvas도 회귀 검증한다.
- **키보드와 저장 검증.** 모의 검사에서는 고정 시간 대기 없이 다음 화면 프레임에서 실제 요소 상자와 표시 영역을 비교한다. 화면 키보드가 열리기 전과 열린 뒤의 입력란 전체, 포커스, 문서 및 본문의 스크롤 위치를 확인한다. Chromium은 터치 입력으로, WebKit과 Firefox는 지원하는 포인터 및 키보드 조작으로 검증한다. 모의 검사와 별도로 iOS Safari와 Android Chrome 실제 기기에서 필터의 한글 조합, 속성 시트의 숫자 키보드와 색 코드 입력, 키보드의 다음 입력, 직접 닫기와 탭 전환을 각각 실행한다. 필요한 안내, 닫기와 저장 또는 확인 버튼에 도달하며, 배경 화면과 저장값이 유지되는지 확인한다. 실기기 확인을 완료하지 못하면 해당 결과는 검증 대기로 기록한다.
- **TDD 미적용 및 완료 기준.** 앞 절차의 사용자 시나리오를 재사용한다. 모듈의 사용처를 확인한 뒤 전환한 화면에서만 쓰였던 자체 시트 제스처, 높이 상태, 스타일과 진입점을 정리한다. 기존에 다른 화면에서도 사용하는 뷰포트 구독을 확인한다. 같은 화면과 조작으로 프레임 간격, 정지 구간과 관련 컴포넌트의 렌더링 횟수를 변경 전후에 비교한다. ESLint, 타입 검사, 단위 테스트, 운영 빌드와 브라우저 테스트를 실행한다. 단계별로 통과 조건과 실제 결과를 이 플랜에 갱신한다. [정량 개선 기록](requirements.md#정량-개선-기록) [테스트 코드](requirements.md#테스트-코드) [프런트엔드 개발 가이드](https://nwlee.com/codes/frontend.md)

**코드 정리.** 네 화면이 공용 `MobileSheet`를 사용한다. 기존 자체 제스처와 시트 높이 조정, 그립 버튼, 시트 위치에 따른 알림 보정 및 사용하지 않는 입력 뷰포트 구독을 제거했다. 데스크톱 속성 및 내보내기 패널, 출력 범위와 확대 상태의 팝오버에서 여전히 사용하는 뷰포트 구독은 유지했다.

**프레임과 렌더링 측정.** 개발 빌드의 390×844 Chromium에서 필터 머리글을 같은 거리로 움직이는 터치 12회를 세 번 반복했다. 프레임 간격 95백분위는 전환 전 16.7ms, 정리 후 16.8ms였다. 정리 후 두 회차에서 25ms를 넘긴 간격이 각각 1회였다. 조작 구간의 React 루트 커밋은 회차당 0회에서 2회로 바뀌었다. 닫힘의 마지막 프레임과 실행 버튼 포커스 복귀는 화면별 검증에 기록했다.

**운영 빌드 검증.** 캔버스 패키지의 ESLint, 타입 검사, 단위 테스트 77건과 운영 빌드가 통과했다. 5173에서 운영 빌드를 제공해 브라우저 테스트 87건을 실행했고 모두 통과했다. 짧은 세로 화면, 가로 화면, 200% 글자 확대 및 모션 감소 조건의 조작과 저장을 확인했다. 시트 안의 버튼은 화면에 표시되어 터치가 전달되는 위치에서 조작했다. 내장 브라우저의 스크롤바 예약에 따른 필터 너비 차이와 모션 감소에서 ZIP 연속 터치가 중단된 Chromium 자동화 조건은 각 화면의 검증 기록에 남겼다. 실제 Android와 iOS 기기의 화면 키보드 검증은 남아 있다.

## 이전 모바일 시트 호환성 검증과 적용 결과

이 절은 핸들 탭, 입력 포커스에 따른 펼침과 속성 시트가 열린 상태의 외부 파일 메뉴가 필요했던 시점의 검증 기록이다. 새 전환 절차에는 [현재 모바일 시트 요구사항](requirements.md#모바일-바텀-시트)을 적용한다.

React Aria `Sheet` 1.22.1의 공개 API로 앱이 원하는 높이 전환을 제어할 수 없어 네 모바일 화면의 교체를 보류했다. React Aria의 모달과 폼 조작을 계속 사용하고 공통 시트에서 터치 및 입력 포커스에 따른 높이 전환을 적용했다. 이전 시트 절차의 실행 결과는 변경 전 비교 자료로 사용한다. 새 착수 기준은 [모바일 바텀 시트](requirements.md#모바일-바텀-시트), [모바일 내보내기 UI](requirements.md#모바일-내보내기-ui), [프로젝트 목록 UI](requirements.md#프로젝트-목록-ui)와 [UI 기본 기준](requirements.md#기본-기준)이다.

### 당시 HTML 시안의 화면 기준

`temps/canvas-ui/html/`의 네 화면을 내장 브라우저에서 대조했다. 모바일은 390×844에서 기본과 전체 높이를, 데스크톱은 목록과 편집기의 팝오버, 모달 및 Offcanvas를 확인했다. 시안은 배치, 컴포넌트 구성, 상태별 외형과 전환을 비교하는 자료다. 시안의 속성 탭에서 시작한 위쪽 드래그와 기본 높이의 너비 및 프로젝트 이름 입력 포커스는 시트를 펼치지 않았다. 이 조작에는 갱신된 요구사항을 적용한다.

- **이미지 속성.** 밝은 시트의 상단 중앙에 짧은 색상 핸들을 표시한다. 머리글은 왼쪽 썸네일과 파일명, 오른쪽 닫기 순이다. 바로 아래에 같은 너비의 이미지 및 메모 탭을 배치하고 선택 탭을 하단 색상선으로 표시한다. 이미지 탭은 세 편집 모드 아이콘, 단위가 안에 있는 너비 및 높이 필드, 배치 비율과 복원 아이콘, 불투명도, 이미지별 JPG 품질과 미리보기, 하단의 객체 삭제 순이다. 메모 탭은 표시 스위치, 2×2 부착 방향, 증감 버튼 사이의 글자 크기, 색상 견본과 색 코드 순이다. 배경색 상세는 같은 시트에 뒤로가기, 2행의 색상 견본과 색 코드 입력을 표시한다. 두 높이 모두 캔버스 도구는 가려지고 상단 파일 메뉴는 접근 가능하다.
- **이미지 내보내기.** 어두운 오버레이 위에 핸들, 제목, 닫기를 표시한다. 본문에는 체크무늬 미리보기와 오른쪽 위 초기화 아이콘, 배율 슬라이더와 수치가 먼저 나타난다. 같은 폭의 PNG, SVG와 JPG 선택지, 전체 JPG 품질이 이어진다. 굵은 파일명 다음 줄에 치수와 예상 용량을 표시한다. 한도 상세 아이콘은 파일 정보 오른쪽에, 본문과 같은 너비의 저장 버튼은 그 아래에 둔다. PNG와 SVG에서는 품질 수치 100을 유지하고 슬라이더를 비활성화한다. 미리보기와 배율은 설정과 함께 움직인다. 한도 상세는 같은 시트에서 왼쪽 뒤로가기와 제목, 오른쪽 닫기를 표시하고 치수, 픽셀 수와 용량을 세로로 배치한다.
- **프로젝트 필터.** 어둡게 표시한 목록 위에 둥근 상단의 밝은 시트를 배치한다. 중앙 핸들, 왼쪽 제목과 오른쪽 닫기 아래에 이름 검색과 현재 정렬 선택이 세로로 이어진다. 하단에서 같은 너비의 `초기화`와 `확인`을 나란히 배치하고 확인에 강조색을 적용한다. 전체 높이에서도 입력과 버튼 크기는 같다.
- **ZIP 불러오기.** 목록 오버레이 위의 시트에 중앙 핸들, 제목과 닫기, 굵은 파일명, 가로 미리보기, 상태와 하단 오른쪽의 `취소` 및 `불러오기`를 표시한다. 오류에서는 미리보기 대체 표시, 오류 문구, `파일 다시 선택`을 제공하고 유효한 파일을 준비하기 전에는 불러오기를 비활성화한다.
- **데스크톱 비교 기준.** 필터는 실행 버튼 아래의 팝오버, ZIP 확인은 왼쪽 미리보기와 오른쪽 파일 정보가 있는 중앙 모달이다. 속성은 오른쪽 여백이 있는 플로팅 패널이며 삭제 행은 메모 설정 다음에 있다. 내보내기는 전체 화면 오버레이를 사용하는 오른쪽 Offcanvas이며, 출력 범위 조절은 그 위에 표시되는 중앙 모달이다. 일반 미리보기 최대 배율은 [기존 시안 대조 예외](#일반-내보내기-미리보기-배율-기준)를 적용한다.

### 1. 공개 API 호환성 확인과 변경 전 기준

- **대상과 순서.** 설치된 `react-aria-components` 1.22.1을 기준으로 `SheetTrigger`, `SheetOverlay`, `Sheet`, `SheetContent`의 공개 타입과 문서를 확인한다. `snapPoints`와 네이티브 스와이프, 펼침 여부를 읽는 `isExpanded`와 열림 상태 변경을 전달하는 `onOpenChange`의 역할을 구분한다. 기본 높이에서 보이는 전체 표면을 위로 밀기, 핸들 탭과 키보드로 높이 전환, 입력 포커스로 펼치기, 키보드 표시 및 해제 중 위치 유지, 짧은 드래그와 취소 복귀 및 한 번에 닫기를 확인한다.
- **착수 기준.** 스크롤 스냅과 본문 스크롤을 활용하면서 공개 API나 앱이 직접 관리하는 DOM만으로 높이 전환을 확인한다. 키보드 위에 콘텐츠를 드러내는 라이브러리 기본 처리와 시트 외곽을 표시 영역에 맞추는 요구를 따로 비교한다. 내부 스크롤 요소 선택자, 비공개 상태, 다시 마운트해 높이를 변경하는 방식, 사용자 조작을 막는 강제 스크롤에 의존하면 해당 전환을 보류한다. 속성 시트의 외부 조작과 ZIP 저장 중 잠금 등 화면별 조건은 각 단계에서 다시 판정한다.
- **코드와 검증 기준.** 공통 시트 UI 및 브라우저 연결은 `shared`의 기존 책임을 기준으로 검토하고 기능 상태는 각 사용처에서 확인한다. 시안의 소스를 전용 구현으로 옮기지 않는다. 기존 앱의 기본 높이와 전체 높이, 터치 탭과 드래그를 실제로 조작하고 배치, 프레임 간격 및 React 커밋 수의 비교 기준을 확보한다. **TDD는 적용하지 않는다.** 이 절차의 산출물은 브라우저별로 확인한 사용 가능 조건, 보류 이유와 다음 단계의 착수 판정이다.

**호환성 판정.** 1.22.1의 공개 API에는 목표 높이로 이동하는 명령이 없다. 앱에서 렌더링한 앵커를 사용한 브라우저 검증에서도 같은 명령으로 높이를 전환할 수 없었다. Chromium에서는 시트가 표시 영역 바깥으로 이동했고, WebKit과 Firefox에서는 시트가 닫혔다. 이미지 속성의 외부 파일 메뉴와 ZIP 저장 중 높이 잠금 조건도 모달 및 `preventDismissal`의 기본 동작과 일치하지 않는다. 네 화면의 `Sheet` 교체는 보류한다. 아래 단계에서는 현재 React Aria 모달과 폼 조작을 활용하며 공통 시트의 높이 전환, 제스처와 표시 영역 갱신을 검증한다.

**이전 위치 변화.** 390×844에서 화면 키보드 높이를 모의해 표시 영역을 복원하면 펼친 필터의 상단이 한 프레임에서 394px 아래로 이동했다. Android 14 에뮬레이터에서 Chrome의 화면 키보드를 직접 닫을 때에도 상단이 312px 이동했다. 하단은 새 표시 영역을 따르지만 높이의 180ms 전환은 이전 치수에서 시작했다. 모의 검사에서 모션 감소 설정을 적용하면 상단 위치 변화가 0px이었다. 높이 선택과 화면 치수 갱신을 따로 검증한다.

**변경 전 조작 계측.** 390×844 Chromium 개발 화면에서 필터 핸들의 이동 좌표 12개를 세 번 전달했다. 프레임 간격의 95백분위는 세 번 모두 16.7ms이고 25ms를 초과한 간격은 없었다. 이동 중 React 루트 커밋은 각각 0회, 2회, 0회였다. 같은 환경과 입력으로 변경 뒤를 비교한다.

### 2. 공통 시트와 프로젝트 필터 전환

- **대상.** `apps/canvas/src/shared/ui/`의 시트, 핸들과 뷰포트 연결을 대조하고, 공통 조건을 통과하면 `features/project-filter/ui/` 모바일 화면을 첫 사용처로 연결한다. 시트는 열림과 표시 높이의 조작에 집중한다. 필터는 기존 검색어와 정렬 초안, 초기화, 확인만 관리한다. 제목으로 이동하는 초기 포커스와 검색란에 포커스했을 때만 발생하는 펼침을 구분한다.
- **코드 기준.** 필요한 요소만 명시적으로 연결하는 컴포넌트 합성을 사용한다. `pages`와 `widgets`에 검색 상태나 JSX 전달용 Props를 추가하지 않는다. 같은 높이 상태를 라이브러리, 필터와 뷰포트에 중복 저장하지 않는다. 뷰포트 구독을 유지하면 기존 구독 인터페이스와 해제 책임을 적용하고, 같은 치수의 재통지나 연속 프레임마다 무관한 UI를 갱신하지 않는다.
- **TDD 필수.** 기존 `project-list.test.ts`의 모바일 필터 시나리오에서 별도 브라우저 저장소에 실제 프로젝트를 준비한다. 필터를 열어 기본 높이를 확인하고 제목, 검색란 주변과 정렬 조작 영역에서 시작하는 위쪽 스와이프를 각각 실행한다. 드래그는 펼침만 발생하고 짧은 탭은 원래 조작을 실행해야 한다. 검색란 탭과 키보드 포커스로 펼침, 포커스와 초안 유지, 배경 목록 스크롤 차단 및 시트를 닫은 뒤 스크롤 재개를 확인한다. 핸들의 정지 접촉과 탭, 짧은 이동 및 취소 뒤 복귀, 펼친 상태의 긴 하향 드래그 한 번으로 닫힘을 같은 테스트 묶음에서 확인한다.
- **완료 기준.** 검색 결과와 정렬은 `확인` 뒤에만 변경된다. 닫기 및 초기화 시나리오와 데스크톱 팝오버가 기존과 일치한다. 필터의 외형과 간격을 시안에 대조하는 절차에는 TDD를 적용하지 않는다.

**변경 전 검증.** 기존 모바일 필터의 목록 스크롤 차단 및 복귀는 통과했다. 새 사용자 시나리오는 제목에서 시작한 스와이프를 통과했지만, 검색란에서 시작한 스와이프에서 전체 높이로 펼쳐지지 않아 실패했다.

**키보드 재검증.** 시트 높이의 전환을 펼침 진행값 및 드래그 변위의 전환과 분리했다. Android 14 에뮬레이터의 Chrome에서 화면 키보드 표시 높이 773→461px와 해제 후 복원 461→773px를 관찰했다. 펼친 필터의 상단 이동은 변경 전 닫힘 기준 312px에서 표시 및 해제 모두 0px로 줄었다. 측정한 40개 프레임의 하단 오차는 0.001px 미만이었다.

**검증 완료.** 제목, 검색란과 정렬 조작에서 시작한 위쪽 터치 드래그, 입력 포커스 후 펼침, 핸들의 정지 접촉 및 높이 전환, 짧은 이동과 취소 복귀, 한 번의 하향 드래그로 닫기 및 닫은 뒤 목록 스크롤이 통과했다. Chromium은 같은 시나리오를 연속 두 번 통과했고, WebKit과 Firefox에서는 Tab으로 검색란에 포커스해 펼치고 Escape로 닫은 뒤 포커스가 복귀했다. 390×844 내장 브라우저에서 필터 배치와 입력 시 펼침을 시안 및 요구사항에 대조했다.

### 3. ZIP 불러오기 시트 전환

- **대상.** `apps/canvas/src/features/project-archive/project-import.tsx`의 모바일 확인 화면을 공통 `Sheet`에 연결한다. 파일 선택, 파일명과 미리보기 준비, 확인, 오류 및 재시도는 기존 기능에서 관리한다. `preventDismissal`은 닫기를 막으면서 높이 전환은 허용하므로 저장 중 핸들과 스와이프가 높이를 바꾸지 않는지 따로 검증한다. 이 잠금을 유지할 수 있는 경우에만 교체한다.
- **코드 기준.** ZIP 분석과 저장 상태를 공통 시트로 이동하지 않는다. 파일명, 미리보기, 오류와 하단 버튼은 기존 기능의 상태를 기준으로 표시하고 중복 상태나 전달용 콜백을 추가하지 않는다. 데스크톱 확인 모달은 모바일 전환과 분리한다.
- **TDD 필수.** `project-list.test.ts`의 실제 편집용 ZIP 다운로드와 다시 불러오기 시나리오를 재사용한다. 파일명과 미리보기에서 시작한 위쪽 스와이프로 시트가 펼쳐지는지, 닫기와 취소 뒤 포커스가 복귀하는지 검증한다. 저장 중에는 스와이프, 탭과 Escape로 높이 또는 열림 상태가 달라지지 않고, 저장 성공 뒤 새 프로젝트와 복원한 값을 실제 화면에서 확인한다. 오류에서는 현재 파일과 안내를 유지하고 재시도 또는 파일 다시 선택이 가능해야 한다. 저장 실패는 기존 저장 인터페이스에서 재현한다.

**변경 전 검증.** 앱에서 저장한 편집용 ZIP을 다시 선택한 상태에서 파일명에서 시작한 스와이프는 통과했고, 머리글 제목에서 시작한 스와이프는 시트가 기본 높이에 남아 실패했다. 파일 복원과 재시도는 기존 시나리오와 대조한다.

**검증 완료.** ZIP 파일명, 제목, 닫기 버튼과 미리보기에서 시작한 위쪽 스와이프가 전체 높이로 전환됐다. 닫기와 취소 뒤 불러오기 버튼으로 포커스가 복귀했다. 실제 ZIP 저장을 지연시킨 동안 스와이프, 핸들 탭 및 Escape에도 시트가 유지됐으며 저장을 재개하자 새 프로젝트에서 원본 이미지가 표시됐다. 390×844 내장 브라우저에서 핸들, 파일명, 미리보기와 하단 버튼 배치를 시안과 대조했다.

### 4. 이미지 내보내기 시트 전환

- **대상.** `apps/canvas/src/features/export-image/ui/`에서 모바일 시트와 미리보기의 스크롤, 배율 표시 및 한도 상세를 대조한다. 기본 높이에서 미리보기의 위쪽 드래그는 시트를 펼친다. 전체 높이에서는 본문 스크롤에 미리보기와 슬라이더가 함께 움직이고 미리보기에서 시작한 시점 이동과 핀치는 그 조작을 끝까지 유지한다. 한도 상세에서 뒤로가기와 Escape로 설정과 실행 버튼의 포커스를 복원하고 시트 높이를 유지한다. 이 조건을 충족할 때 모바일만 전환한다.
- **코드 기준.** 미리보기의 포인터 입력과 시점, 시트 높이, 내보내기 설정 및 합성은 각 책임에 둔다. 배율과 파일 상태를 공통 시트에서 복제하지 않는다. 이벤트의 시작 요소와 조작 상태로 입력을 구분하고 서비스 코드에서 이벤트 전파 차단을 추가하지 않는다. 데스크톱 Offcanvas, 출력 범위와 파일 저장 로직은 기존 경로를 유지한다.
- **TDD 필수.** `mobile-export.test.ts`에서 기본 높이의 미리보기 안을 한 손가락으로 위로 민 뒤, 시트가 펼쳐지고 미리보기 안 이미지의 위치와 배율이 유지되는지 확인한다. 기존 기본 높이의 높이 불변 검증은 이 세로 입력에 한해 교체한다. 펼친 상태에서는 미리보기에서 시작해 영역 밖으로 나가는 드래그와 핀치에서 본문과 시트 위치를 기록하고, 평범한 본문 스크롤에서는 미리보기와 배율 조작이 같은 거리만큼 이동하는지 확인한다. 짧은 화면에서 품질 설정 및 저장에 접근하고 한도 상세를 왕복한다. 미리보기 조작 전후에 같은 설정으로 저장한 PNG의 치수와 바이트 비교를 유지한다.

**변경 전 검증.** 기본 높이 미리보기에서 가로 드래그와 핀치로 시점 및 배율이 바뀌지 않았다. 미리보기 안에서 시작한 위쪽 스와이프는 시트가 기본 높이에 남아 실패했다.

**검증 완료.** 기본 높이의 미리보기에서 시트를 펼치고, 전체 높이에서 미리보기를 이동하거나 핀치하는 동안 시트 위치와 본문 스크롤이 유지됐다. 조작 전후 PNG 치수 및 바이트가 같았다. 모바일 내보내기 브라우저 테스트 19건이 통과했다. 390×844 내장 브라우저에서 기본 높이와 전체 높이의 미리보기, 설정, 저장 버튼 및 한도 상세를 시안과 대조했다.

### 5. 이미지 속성 시트의 조건부 전환

- **착수 기준.** `Sheet`는 모달을 사용하고 바깥 클릭 시 닫기 조건을 조정하는 옵션은 바깥 요소를 조작할 권한을 부여하지 않는다. 기본 및 전체 높이에서 기존 편집기 파일 메뉴가 화면과 접근성 트리에서 사용 가능하고, 그 위에 표시된 메뉴에서 편집용 ZIP을 실제로 저장할 수 있는지를 공개 API와 기존 조립 구조로 확인한다. 시트 밖의 조작을 차단하거나 메뉴의 위치와 동작을 바꿔야 할 경우 모달 교체를 보류한다. 자체 시트에서 신규 드래그와 키보드 규칙을 충족한다. 시트 및 편집기의 구조 변경이 필요한 경우 유지할 동작과 영향을 검토한 뒤 별도로 결정한다.
- **대상과 코드 기준.** `apps/canvas/src/widgets/editor-canvas/ui/inspector.tsx`, 편집기 헤더 및 속성 표시 모델과 기존 뷰포트 구독을 확인한다. 이미지와 메모의 편집, 색상 설정과 파일 명령은 기존 기능에서 관리한다. 시트 높이를 제어하는 곳과 브라우저 표시 영역을 읽는 곳을 구분한다. 구독 해제와 지연된 포커스 보정을 시트 수명에 맞춰 확인하고, 헤더나 캔버스에 전달 전용 상태를 추가하지 않는다.
- **TDD 필수.** `inspector.test.ts`의 실제 이미지 업로드와 이미지 선택 흐름에서 썸네일, 파일명, 두 탭과 입력란에서 위로 시작하는 드래그를 검증한다. 드래그 뒤에는 탭 선택이나 편집값이 그대로여야 하며, 탭만 하면 본문이 전환돼야 한다. 기본 높이의 너비 입력을 탭해 펼치고, 전체 높이에서 다른 입력을 선택한 뒤 키보드를 닫거나 메모 탭을 선택한다. 전환 중 프레임마다 시트 하단을 `visualViewport.offsetTop + visualViewport.height`와 대조하고, 상단 위치에서 표시 영역 이동으로 설명되지 않는 급격한 변화와 중간 기본 높이 복귀가 없는지 확인한다. 너비와 글자 크기의 저장, 색상 상세의 입력 및 복귀, 두 높이의 파일 메뉴와 ZIP 다운로드, 객체 삭제 및 닫기 후 캔버스 조작을 확인한다.

**변경 전 검증.** 썸네일, 파일명, 이미지 탭, 메모 탭과 너비 입력란에서 시작한 위쪽 스와이프 다섯 건과 너비 필드의 입력 포커스에서 전체 높이 전환에 실패했다. 기존 ZIP 다운로드와 캔버스 조작 검증은 유지했다.

**검증 완료.** 썸네일, 파일명, 두 탭 및 너비 입력란에서 위로 스와이프하면 탭과 편집값을 유지한 채 시트가 펼쳐졌다. 너비 입력에 포커스한 뒤 높이 입력과 메모 탭으로 이동하는 동안 시트 외곽은 모의 표시 영역을 따랐으며, 너비와 메모 글자 크기 변경이 적용됐다. 기본 높이와 전체 높이에서 파일 메뉴의 ZIP 저장을 확인했다. 390×844 세로 화면의 기본 높이에서 핸들 영역을 시안과 같은 61px로 맞추고 머리글, 탭과 치수 입력의 위치를 대조했다.

**속성 시트 화면 키보드 검증.** Android 14 에뮬레이터에서 기본 높이의 너비 입력에 포커스하자 속성 시트가 펼쳐지고 화면 키보드가 표시됐다. 키보드가 표시된 상태에서 높이 입력을 선택한 뒤 메모 탭으로 전환했다. 키보드를 다시 표시하고 Android 뒤로 가기로 직접 닫는 동작도 확인했다. 두 전환에서 측정한 30프레임의 시트 상단 이동은 0px였고 하단 오차는 0.001px 미만이었다.

### 6. 통합 검증과 이전 코드 정리

- **TDD는 적용하지 않는다.** 앞 절차의 시나리오를 기존 TypeScript `node:test`와 Playwright 실행 방식으로 재실행한다. 역할, 이름과 레이블로 요소를 찾고 실제 화면 좌표와 뷰포트로 시작점 및 기대 위치를 구한다. 기본 높이가 전제인 시나리오에서는 자동 스크롤로 조작할 위치를 준비하는 대신 시트의 현재 위치와 터치 대상이 이미 화면에 들어오는지 확인한 뒤 터치를 시작한다. Chromium에서는 기존 CDP 터치 입력을 사용하고, WebKit과 Firefox에서는 지원하는 키보드 및 포인터 조작, 본문 스크롤과 포커스를 확인한다. 취소 입력과 화면 키보드의 실제 동작은 가능한 환경에서 확인한다. 가상 뷰포트 축소 검사는 Android 및 iOS 화면 키보드 실기기 확인과 구분해 기록한다.
- **성능과 접근성.** 일반 세로, 짧은 가로, 글자 확대 및 모션 감소 조건을 확인한다. 사용자가 보이는 중간 프레임에서 시트 상단과 하단, 미리보기 및 슬라이더 상대 위치를 비교한다. 동일 브라우저, 화면 크기, 이미지, 입력 거리 및 반복 횟수로 프레임 간격의 95백분위, 지연 프레임과 조작과 무관한 컴포넌트의 React 커밋을 전환 전후에 기록한다. 측정은 [정량 개선 기록](requirements.md#정량-개선-기록)에 따르며 단일 실행 수치를 일반화하지 않는다. 화면 키보드 중 포커스, 뒤로가기, 모달의 바깥 차단, 닫은 뒤 포커스 복귀를 확인한다.
- **정리와 완료.** 마지막 사용처를 확인한 뒤 연결이 끝난 자체 제스처 코드, 스타일과 진입점만 제거한다. 뷰포트 구독, 팝오버와 보류한 시트가 사용하는 공통 코드는 해당 호출부를 유지한다. 각 단계에서 [코드 구조](requirements.md#코드-구조), [React 합성과 상태](requirements.md#react-합성과-상태)와 [테스트 코드](requirements.md#테스트-코드)를 확인한다. 검증은 5173에서 기존 ESLint, 타입 검사, 단위 테스트, 운영 빌드와 브라우저 테스트를 실행한다. 검증 대기는 화면 위치, 포커스나 저장 결과로 판단한다. 테스트 전용 Props, 내부 선택자, 임의의 고정 대기 및 추가 실행 스크립트를 도입하지 않는다. 단계별로 전환 조건과 검증 결과를 기록하고, 보류한 화면은 전환 완료에 포함하지 않는다.

**필터 조작 재계측.** 같은 Chromium 개발 화면에서 필터 핸들 이동 좌표 12개를 세 번 전달했다. 변경 전 95백분위는 세 번 모두 16.7ms였고 변경 뒤에는 16.7ms, 16.8ms, 16.8ms였다. 25ms 초과 프레임 간격은 전후 모두 없었다. 이동 중 React 루트 커밋은 변경 전 0회, 2회, 0회였고 변경 후 0회, 2회, 2회였다. 입력마다 React 렌더링을 반복하는 현상은 관찰되지 않았다. 세 번의 측정에서는 렌더링 횟수가 개선됐는지 판단하기 어렵다.

**통합 검증 완료.** 사용처별 제스처 예외와 공용 진입점을 제거했다. 브라우저 테스트는 실제 이미지, 프로젝트 및 ZIP을 사용해 조작, 표시 영역, 포커스와 저장 결과를 확인한다. 5173에서 운영 빌드를 실행해 브라우저 테스트 89건을 통과했다. 세로와 가로 화면, 글자 확대와 모션 감소 조건을 포함한다. ESLint, 타입 검사, 단위 테스트 77건과 운영 빌드도 통과했다. 물리 Android 및 iOS 기기의 화면 키보드는 확인하지 않았다.

## 첫 접속과 프로젝트 카드 미리보기

[사용 환경](requirements.md#사용-환경)과 [프로젝트 목록 UI](requirements.md#프로젝트-목록-ui)에 따라 첫 화면을 사용할 수 있는 시점과 카드별 미리보기 완료 시점을 따로 확인한다. 목록과 편집기 주소의 초기 요청을 먼저 측정한다. 카드 미리보기는 실패와 완료 상태를 검증하며 첫 접속 최적화와 별도로 진행할 수 있다.

### 1. 목록과 편집기의 초기 로딩과 기본 조작

- **실행 기록.** 변경 전 Vite 운영 빌드의 초기 JavaScript는 1,674.26 kB, gzip 기준 568.69 kB였다. 편집기 라우트와 ZIP 읽기 및 목록 썸네일 합성을 분리한 빌드는 초기 JavaScript가 1,098.56 kB, gzip 기준 341.62 kB였다. 편집기 로더는 라우트 코드와 병렬로 실행한다. 편집 시 필요한 이미지 및 ZIP 저장 Worker는 편집기 모듈과 함께 준비한다. 첫 요청의 전송량을 확인했으며 실제 첫 표시와 조작 가능 시간은 별도로 비교한다.

- **접속 비교.** 다운로드 200KiB/s, 지연 100ms와 CPU 4배 제한에서 세 번씩 측정했다. 캐시를 비운 목록의 첫 표시는 3,164ms에서 2,244ms, `새 프로젝트` 조작 가능 시점은 3,453ms에서 2,445ms가 됐다. 편집기 직접 접속의 첫 표시는 3,152ms에서 2,244ms, `이미지 추가`는 3,471ms에서 3,458ms였다. 캐시를 유지한 목록은 352ms에서 347ms, 편집기는 343ms에서 472ms가 됐다. 운영 빌드의 로컬 재검증에서는 편집기 청크 요청이 한 차례 더 필요했다. 진입 스크립트에서 편집기 모듈을 앞서 요청하는 실험은 편집기 재접속을 953ms로 지연시켜 적용하지 않았다. 데이터 생성, ZIP 복원, 이전 탭 연결 해제와 IndexedDB 이전 브라우저 검사 다섯 건이 통과했다.

- **기준 측정.** 5173 운영 빌드에서 캐시가 없는 접속과 재접속을 구분한다. 목록 주소에서는 첫 내용 표시, 목록 항목 또는 빈 상태의 표시, 새 프로젝트와 카드의 조작 가능 시점을 기록한다. 편집기 주소에 직접 접속해 제목, 캔버스와 이미지 추가 조작의 준비 시점을 기록한다. HTML 응답, 초기 JavaScript 다운로드와 실행, IndexedDB 연결과 조회, 첫 카드 미리보기 완료를 구분한다. 모바일 Chromium에서 다운로드 200KiB/s, 지연 100ms와 CPU 4배 제한을 적용한 한 차례의 비교에서 목록 첫 표시 약 3.15초와 초기 JavaScript 요청 약 2.96초를 관찰했다. 같은 조건에서 반복한 결과를 기준으로 사용한다.
- **코드 작성.** 초기 라우터가 편집기와 목록의 기능을 정적으로 함께 import하는 부분을 우선 확인한다. `app/router`는 React Router의 라우트 단위 지연 로딩으로 실제 진입 화면에 필요한 조립 코드와 조회를 연결한다. 공용 탐색, 주소, 로딩과 오류 UI의 책임은 유지한다. 지연 로딩 때문에 직접 접속에서 컴포넌트와 로더가 순차로 기다리게 되는지 비교한다. `app/composition`에서는 처음부터 들어오는 ZIP과 이미지 Worker를 용도별로 검토하고, 필요한 시점에 별도 파일로 요청하는 Vite 구성을 우선 비교한다. 페이지에 기능 상태, 구체적인 IndexedDB 구현이나 Worker 전달용 Props를 추가하지 않는다. 목록 미리보기 자체가 필요로 하는 첫 Worker 요청이 오히려 늦어지는지도 별도로 측정한다. [코드 구조](requirements.md#코드-구조) [프런트엔드 개발 가이드](../developer-portfolio-f4b7/codes/frontend.md#설계-규칙)
- **TDD 미적용.** 번들 크기와 시간은 같은 조건의 전후 측정으로 비교한다. 새 프로젝트 생성 뒤 편집기로 이동, 저장된 편집기 주소로 직접 접속, 빈 목록과 존재하지 않는 프로젝트 주소의 안내, 기존 데이터 복원을 기존 브라우저 시나리오로 확인한다. 구버전 IndexedDB 연결을 유지한 탭 때문에 목록이 대기하는 경우는 `storage-upgrade.test.ts`의 기존 시나리오로 확인한다. 원인이 그 연결 대기로 확인되어 복구 UI를 변경하는 경우에만 별도 TDD를 적용한다. 기존 탭을 유지하면 대기 원인을 확인할 수 있고 연결이 해제되면 기존 프로젝트가 목록에 나타나는지 검증한다. 대기를 해결하기 위해 저장소를 초기화하지 않는다.
- **완료 기준.** HTML 시안의 목록 헤더, 카드와 진행 상태의 배치를 유지한다. 카드 미리보기 준비 중에도 프로젝트 이름과 편집 화면으로 이동하는 조작이 먼저 제공되어야 한다. 목록과 편집기에서 최초 조작까지 반복 측정한 시간이 개선됐는지 검증하고, 로컬 모의와 실제 배포 측정을 구분한다. [HTML 시안 대조 기준](requirements.md#ui-상세) [정량 개선 기록](requirements.md#정량-개선-기록) [프런트엔드 개발 가이드](../developer-portfolio-f4b7/codes/frontend.md#테스트)

### 2. 프로젝트 카드별 미리보기 완료와 오류 처리

- **대상과 재현.** `widgets/project-preview`와 `app/composition/export`에서 카드의 화면 진입, IndexedDB 문서 조회, Worker 요청과 응답, 이미지 표시를 순서대로 확인한다. 최초 카드의 Worker가 응답하지 않도록 모의했을 때 해당 카드의 로딩 표시는 유지됐고 두 번째 카드에는 미리보기가 표시됐다. 실제 사용 중 신고된 건은 어느 구간에서 멈췄는지 미확정이다. 데스크톱과 모바일 시안의 첫 카드 로딩, 오류, 빈 미리보기와 다른 카드의 정상 표시를 대조한다.
- **코드 작성.** 카드별 진행, 성공, 오류와 빈 미리보기의 표시는 `CardPreview`에서 관리하고, Worker 요청과 제한 시간은 요청을 실행하는 조립부에서 처리한다. `ReadPreviewContext`의 카드별 호출 방식과 목록 데이터 조회를 유지한다. 응답이 없는 구간이 확인되면 각 미리보기 요청의 취소와 완료를 연결하고 기존 `requestWorker`의 오류 처리와 `finally` 정리를 재사용한다. 미리보기 제한 시간은 실제 문서 읽기와 합성 측정값에 근거해 정한다. 이미지 내보내기나 ZIP의 Worker 처리 기한에 공통 제한을 적용하지 않는다. 화면 밖으로 이동하거나 프로젝트 리비전이 바뀔 때 이전 요청의 취소와 구독의 `unsubscribe()`를 호출하고 이미 취소된 응답이나 이전 리비전이 최신 미리보기를 덮지 않게 한다. 준비된 이미지를 가지고 있는 카드는 후속 합성 중에도 기존 표시를 유지한다. [모듈과 의존성](requirements.md#모듈과-의존성) [React 합성과 상태](requirements.md#react-합성과-상태) [프런트엔드 개발 가이드](../developer-portfolio-f4b7/codes/frontend.md#설계-규칙)
- **브라우저 TDD.** `project-list.test.ts`에서 서로 다른 제목과 실제 이미지 한 장을 저장한 프로젝트 두 개를 만든다. 기존 Worker 실행 인터페이스에서 한 프로젝트의 응답만 보류하고, 먼저 처리된 카드에 실제로 디코딩된 캔버스 이미지가 표시되는지 확인한다. 다른 카드는 이름과 열기 링크를 유지하고 진행 표시를 제공해야 한다. 지연한 응답을 완료하면 첫 카드도 이미지로 전환한다. 별도 무응답 실행에서는 제어 가능한 시계 또는 기존 요청 경계에서 만료를 발생시켜, 해당 카드만 오류 상태로 전환하고 나머지 카드 이미지와 카드 높이가 유지되는지 확인한다. 이미지가 없는 프로젝트는 기존 생성 흐름으로 만들고 빈 미리보기와 구별한다. 카드별 역할, 접근 가능한 이름, 로드된 이미지와 실제 편집 주소로 검증한다.
- **경합과 회귀.** 목록에서 스크롤해 카드가 화면을 벗어나거나, 필터로 숨겼다가 다시 표시하거나, 다른 탭에서 프로젝트를 편집하는 기존 브라우저 검사에 지연 응답을 연결한다. 되돌아온 카드에 최신 합성이 표시되고 다른 카드에 잘못 반영되지 않는지 확인한다. 관찰 콜백 호출 수 자체는 테스트 기대값으로 삼지 않는다. 크기, 배율과 같은 기존 결과의 재사용이 필요 조건을 충족하는지는 이전 카드 테스트와 운영 측정으로 확인한다. [프로젝트 목록 UI](requirements.md#프로젝트-목록-ui) [테스트 코드](requirements.md#테스트-코드) [프런트엔드 개발 가이드](../developer-portfolio-f4b7/codes/frontend.md#테스트)

- **실행 결과.** 900×600 PNG 한 장을 사용한 로컬 Chromium 개발 서버의 단일 실행에서 Worker 응답에 31ms, 목록 이동부터 이미지 디코딩에 85ms가 걸렸다. 응답 누락으로 인한 무한 대기를 막기 위해, 화면에 들어온 카드의 문서 조회부터 Worker 완료까지 15초 기한을 적용했다. 제한 시간까지 응답하지 않으면 해당 카드에만 오류를 표시하고 타이머와 Worker를 해제한다. 기존 화면 이탈과 리비전 변경에 따른 취소도 같은 정리 경로를 사용한다. 14,999ms의 로딩과 15,000ms의 오류 전환, 대기 중 편집기로 이동, 지연 해제 뒤 실제 이미지와 별도 카드의 정상 이미지 표시를 검증했다. 실기기에서 보고된 무한 로딩의 원인은 확인하지 못했다.

### 3. 최신 요구사항 통합 검증

아래 실행 결과는 초기 로딩과 카드 미리보기 개선 시점의 기준이다. 새 모바일 시트의 닫힘 전환 및 화면 검증은 [공용 모바일 바텀 시트 설계와 전환](#공용-모바일-바텀-시트-설계와-전환)을 따른다.

- **TDD 미적용.** 앞 단계에서 추가하거나 확장한 기존 TypeScript 브라우저 테스트와 ZIP 저장 복원, 데스크톱 Offcanvas, 키보드 보정, 시트 본문과 미리보기 배치 및 프로젝트 카드 스크롤 시나리오를 재실행한다. Chromium 네이티브 터치에서 스와이프 중간 프레임과 닫힌 첫 프레임을 확인한다. WebKit과 Firefox에서는 버튼, Escape, 바깥 조작과 포커스를 확인하고 지원 환경에서 터치 조작도 실행한다. 일반 내보내기 미리보기 상한은 [시안 대조 예외](#일반-내보내기-미리보기-배율-기준)를 적용한다.
- **완료 기준.** 시트와 오버레이는 함께 제거되어야 한다. 닫기에 사용한 입력으로 배경 UI가 실행되지 않아야 하며 ZIP 처리 후 파일과 저장 결과가 보존되어야 한다. 모바일과 데스크톱 목록의 첫 표시와 주요 조작, 카드별 완료 상태를 HTML 시안과 대조한다. 캐시 조건과 플랫폼이 같은 운영 빌드에서 첫 화면, 미리보기 완료, 열림 시간과 스와이프 중 프레임 및 React 렌더링을 전후 비교한다. ESLint, 타입 검사, 단위 테스트, 운영 빌드와 브라우저 회귀 결과를 절차별로 기록한다. 실기기 키보드, 배포 환경 또는 공개 API 제약으로 확인하지 못한 조건은 검증 결과에서 명시한다. 검증용 상태, 선택자나 스크립트는 운영 코드에 추가하지 않는다. [코드 구조](requirements.md#코드-구조) [테스트 코드](requirements.md#테스트-코드) [프런트엔드 개발 가이드](../developer-portfolio-f4b7/codes/frontend.md#테스트)

- **검증 결과.** ESLint, 타입 검사, 운영 빌드와 단위 테스트 77건이 통과했다. 5173 운영 빌드에서 브라우저 검사 111건을 다시 실행해 모두 통과했다. 첫 실행에서는 저장 중 ZIP 시트를 기본 높이로 내리는 검사 한 건이 제한 시간을 초과했고, 해당 검사는 단독과 전체 재실행에서 통과했다. 편집기에 진입한 뒤 네트워크를 차단해 이미지 추가, PNG 내보내기와 편집용 ZIP 저장을 확인했다. Firefox와 WebKit의 모바일 폭에서도 버튼, Escape, 바깥 입력과 포커스 복귀를 확인했다. 새 구현은 스와이프 프레임마다 React 상태를 갱신하지 않는다. Android 및 iOS 실기기의 프레임과 화면 키보드는 검증하지 않았다.

## 코드 구조와 조작 성능 개선

[코드 구조](requirements.md#코드-구조), [HTML 시안 적용 기준](requirements.md#html-시안-적용-기준), [UI 조작의 응답성과 렌더링](requirements.md#ui-조작의-응답성과-렌더링)을 기준으로 편집기, 프로젝트 목록, 이미지 내보내기, 프로젝트 저장과 복원을 검토한다. 각 모듈의 책임과 실행 비용을 확인하고, 변경 후 기존 조작, 화면 표시와 저장된 값 및 파일을 검증한다. 컴포넌트 렌더링 횟수나 프레임 지연을 개선한 경우 같은 조건에서 변경 전후를 측정한다.

### 일반 내보내기 미리보기 배율 기준

**시안과 요구사항의 차이 확인.** [이미지 파일로 저장](requirements.md#이미지-파일로-저장)에서 일반 내보내기 미리보기의 최대 배율은 400%다. Chromium에서 데스크톱 시안과 펼친 모바일 시안의 일반 미리보기 배율 슬라이더에 End를 입력하자 두 화면 모두 300%로 표시됐다. 데스크톱 출력 범위 조절 팝업의 상한은 요구사항에서 별도로 300%로 정한다.

**시안 대조 예외.** 일반 내보내기 미리보기의 최대 배율은 서비스에서 400%, HTML 시안에서 300%를 유지한다. 일반 미리보기 배율은 코드 구조와 조작 성능 검토 대상에서 제외한다.

### 편집기 관찰과 프로젝트 카드

변경 전 ESLint, 타입 검사, 단위 테스트 77건과 편집기, 크기 조절 및 프로젝트 목록의 브라우저 테스트 45건이 통과했다. 편집기에서는 Firefox와 WebKit에서 교차 관찰을 해제한 뒤 지연된 알림이 메모 커서 측정 요소를 다시 생성하는 현상을 재현했다. 프로젝트 목록에서는 카드 여섯 개가 표시된 상태에서 설정을 변경하지 않고 필터를 확인하면 카드 미리보기 컴포넌트가 여섯 개 모두 다시 렌더링됐다.

메모 관찰이 끝난 뒤 기존 콜백을 차단하고 구독 해제 호출을 통일한다. 프로젝트 목록에서는 검색어와 정렬 조건이 같을 때 적용 상태를 유지한다. 메모 편집과 키보드 닫힘, 포인터 취소, 카드 미리보기, 필터 및 목록 스크롤을 기존 시나리오로 다시 검증한다.

**검증 완료.** 동일한 브라우저 재현에서 해제 뒤 생성된 커서 측정 요소는 Firefox와 WebKit에서 각각 1개에서 0개로 줄었다. Chromium에서는 전후 모두 0개였으며 세 브라우저에서 입력 포커스가 유지됐다. Chromium 운영 빌드의 1,440×900 화면에서 프로젝트 여섯 개에 동일한 필터를 세 번 적용했다. 적용당 카드 미리보기 함수 실행은 변경 전 6회, 변경 후 0회였다. ESLint, 타입 검사, 운영 빌드, 편집기와 목록의 브라우저 테스트 45건, 내보내기 패널과 미리보기 이동의 브라우저 테스트 3건이 통과했다.

### 시트의 화면 표시 영역과 포커스

속성, 필터, ZIP 불러오기와 내보내기 시트의 화면 표시 영역 추적을 검토한다. 입력 포커스가 이동하거나 시트가 비활성화된 뒤 이전 스크롤 보정이 실행되는지 확인한다. 시트 하단, 본문 스크롤, 포커스 복귀와 미리보기 이동을 기존 브라우저 시나리오로 검증한다.

화면 표시 영역을 한 프레임 안에서 축소했다가 복원했을 때 이전 포커스 보정으로 본문이 171~172px 이동했다. Firefox와 WebKit에서는 모바일 내보내기 시트의 관찰을 해제한 뒤 스크롤 안내 속성이 다시 추가됐다. 복원과 구독 해제 시 대기 중인 포커스 보정 및 교차 관찰 기록을 취소한다.

Chromium에서 두 요소를 관찰한 채 치수가 같은 화면 표시 영역 이벤트 12건을 전달하자 CSS 변수를 120회 설정했다. 바뀐 치수만 반영하고 구독 해제 인터페이스를 통일한다. 390×844 화면의 펼친 필터를 50px 내렸을 때 시안은 기본 높이 326px로 전환했으며 서비스는 844px로 돌아갔다. 시안 기준에 맞춰 32px 이상 내려 닫기 기준에 이르기 전에는 기본 높이로 전환하도록 한다.

**검증 완료.** 같은 화면 표시 영역 이벤트에서 CSS 변수 설정은 120회에서 0회로 줄었고, 실제 치수 변경은 즉시 반영됐다. Chromium, Firefox와 WebKit에서 복원 직후의 불필요한 본문 이동과 해제 후 스크롤 안내 재표시가 사라졌다. Chromium 터치 검사에서 50px 하향 입력으로 시트가 접혔으며 짧은 입력 및 취소로는 펼친 상태가 유지됐다. ESLint, 타입 검사, 운영 빌드와 시트, 포커스 및 ZIP 불러오기 브라우저 테스트 18건이 통과했다.

### 이미지 합성과 Worker의 수명

이미지 합성 중 요청 교체와 취소, Worker 응답 실패와 재시도를 검토한다. 미리보기와 저장 파일에서 자르기, 이미지 불투명도, 메모 색상과 저장 치수가 유지되는지 확인한다. 이미지 합성 비용을 변경하면 같은 입력에서 실행 시간 또는 디코딩 횟수를 비교한다.

변경 전 내보내기 및 저장 오류 브라우저 테스트 9건이 통과했다. Chromium에서 원본 이미지의 배치 너비를 800px, 1,200px, 1,600px로 변경하자 320×240px 크기와 같은 품질의 JPG 미리보기 요청이 세 번 발생했다. 미리보기 출력 치수와 합성 입력이 같으면 이전 요청을 재사용한다. 개별 JPG 압축과 전체 합성의 임시 캔버스는 인코딩과 디코딩이 끝난 뒤 해제한다.

공용 Worker 요청에서 응답 검사 함수가 예외를 던지면 요청과 Worker가 계속 대기했다. 예외가 발생하면 요청을 실패로 완료하고 Worker를 종료한다. 미리보기 오류 시 이전 이미지 표시와 다시 시도 후의 초점 복귀를 유지한다.

**검증 완료.** Chromium 운영 빌드에서 같은 크기의 JPG 미리보기 Worker 요청은 3회에서 0회로 줄었다. Chromium, Firefox와 WebKit에서 응답 검사 예외가 요청 실패로 전달되고 Worker는 한 번 종료됐다. 세 브라우저의 합성 파일 18건과 메모 잘림 값은 변경 전후가 일치했다. JPG 합성 중 추적한 캔버스 면적 합의 최댓값은 16,671,816에서 10,451,016픽셀로 줄었고, 반환 시에는 0픽셀이었다. 운영 빌드와 내보내기, ZIP 불러오기 및 카드 브라우저 테스트 11건이 통과했다.

### 프로젝트 저장과 탭 간 동기화

IndexedDB에 저장하는 동안 오류와 취소가 발생하거나 같은 프로젝트를 다른 탭에서 편집하는 경우를 검토한다. 현재 입력 및 선택, 저장한 수정의 순서, 최근 문서의 복원, 실패 뒤 재시도를 기존 브라우저 검증과 대조한다. 편집용 ZIP의 기존 레코드와 파일 형식을 유지한다.

변경 전 프로젝트 목록과 IndexedDB 업그레이드 검사 15건, 여러 탭의 편집과 트랜잭션 중단 검사 5건이 통과했다. 같은 프로젝트와 리비전의 알림 12건을 연속 수신하자 전체 문서를 12회 읽었다. 진행 중인 읽기와 동일한 알림으로 읽기를 다시 시작하지 않도록 하고 새 리비전과 탭 복귀 시 갱신을 유지한다. 전체 문서의 읽기 트랜잭션을 중단했을 때 프로젝트 오류 화면과 별도로 전역 Promise 거부가 발생하는 현상도 재현했다.

ZIP 저장의 원본 픽셀 한도를 넘기자 일반 저장 실패와 재시도를 표시했다. Worker가 한도 초과를 구분해 전달하고 기존 한도 안내를 표시하도록 수정한다. 정상 ZIP 저장과 같은 파일을 다시 불러오는 동작, 미리보기 준비 중 취소와 저장 실패 뒤 재시도를 확인한다.

**검증 완료.** Chromium 운영 빌드에서 같은 리비전 알림 12건에 대한 전체 문서 읽기는 12회에서 1회로 줄었다. 강제 읽기 중단 뒤 기존 오류 화면과 다시 열기가 동작했고 전역 미처리 거부는 1건에서 0건이 됐다. 원본 합계 20,987,520픽셀의 ZIP에서는 한도 안내를 표시하고 다운로드를 실행하지 않았다. 정상 ZIP 다운로드와 저장소, 목록, 탭 간 편집 및 복원 브라우저 테스트 20건이 통과했다.

### 연속 캔버스 조작과 남은 DOM 관찰

캔버스 이동과 핀치의 입력 처리에서 불필요한 렌더링 및 할당을 확인한다. 출력 범위와 파일 메뉴, 색상 팝오버의 DOM 관찰 시작과 종료도 대조한다. 기존 화면 조작, 브라우저의 키보드 포커스와 출력 파일을 유지하며 변경 전후를 비교한다.

**메모 배경색 행의 시안 대조 예외.** 서비스에는 [이미지 속성 패널의 요구사항](requirements.md#ui)을 적용한다. 행을 클릭하거나 탭할 때와 색상 선택 UI가 표시되는 동안 기본 배경색을 유지한다. 데스크톱 HTML 시안은 그대로 유지한다. 행을 클릭할 때와 색상 선택 UI가 표시되는 동안 나타나는 데스크톱 시안의 강조색 차이는 시안 대조에서 제외한다.

Chromium 운영 빌드에서 편집 캔버스를 1,600%까지 확대했다. 추가 확대 휠 입력 12건과 같은 로컬 좌표의 포인터 이동 12건에서 각각 캔버스 컴포넌트가 12회 렌더링됐다. 추가 휠 입력이 배율을 바꾸지 않거나 포인터 위치가 같으면 해당 입력에 따른 화면 상태 갱신을 생략한다. 확대 한계에서 두 손가락의 중심이 이동할 때도 시점을 옮길 수 있어야 하며, 취소 후 다시 드래그할 수 있고 객체 배치가 유지되는지 검증한다.

출력 범위 조절과 메모 색상 선택의 관찰 해제를 공통 구독 인터페이스로 통일한다. 출력 범위는 창 크기 변경 이후에도 조절 및 적용할 수 있어야 하고, 색상 선택은 화면 너비가 바뀔 때 입력 선택 범위를 유지하며 닫을 때 색상 행으로 초점이 복귀해야 한다. 파일 메뉴와 내보내기 스크롤에서 이벤트 리스너와 DOM 관찰을 해제하고 대기 중인 애니메이션 프레임을 취소하는 시점을 확인했다.

**검증 완료.** Chromium 운영 빌드에서 확대 한계의 동일 휠 입력 12건과 좌표가 같은 포인터 이동 12건의 렌더링은 각각 12회에서 0회로 줄었다. 확대 및 축소 한계에서 두 손가락 중심을 14px 옮기자 배율을 유지하면서 시점도 14px 이동했다. 취소 후 다시 드래그하자 시점이 가로 41px, 세로 29px 이동했다.

운영 빌드에서 메모 배경색 행은 마우스로 누를 때와 색상 선택 UI가 표시되는 동안 기본 배경색을 유지했다. 1,440px에서 390px로 전환해도 색 코드의 선택 범위가 유지됐으며, Escape로 닫은 뒤 색상 행으로 초점이 복귀했다. 출력 범위 팝업을 연 채 창 너비를 1,440px에서 1,080px로 조절한 뒤 포인터와 방향키로 범위를 적용하자 저장 치수가 184×226px에서 156×204px로 바뀌었다. 후속 조절을 취소해도 적용 치수를 유지했다.

**통합 검증.** ESLint, 타입 검사, 운영 빌드, 단위 테스트 77건과 Chromium 브라우저 테스트 81건이 통과했다. 일반 미리보기 배율을 검증하는 기존 시나리오 2건은 시안 대조 예외에 따라 실행 대상에서 제외했다. 모바일 조작은 브라우저의 터치 입력으로 검증했다.

## 갱신된 UI 요구사항 실행 계획

기존 캔버스의 사용자 데이터와 저장 형식을 보존하면서 [이미지 배치](requirements.md#이미지-배치), [편집 조작](requirements.md#편집-조작), [이미지 파일로 저장](requirements.md#이미지-파일로-저장), [로컬 프로젝트 관리](requirements.md#로컬-프로젝트-관리), [편집용 파일로 저장](requirements.md#편집용-파일로-저장)의 변경을 구현한다. 데스크톱은 오른쪽 Offcanvas에서 중앙의 출력 범위 조절 팝업을 열고 모바일은 편집 화면의 바텀 시트에서 기본 출력 범위로 저장한다. 이미지 이름은 표시하며 이름 변경 UI는 백로그에서 관리한다. 프로젝트 제목 편집은 별도 기능이다.

화면의 구성과 조작은 [UI 상세](requirements.md#ui-상세)에 따라 `temps/canvas-ui/html/`의 데스크톱과 모바일 프로젝트 목록 및 캔버스 편집 시안을 기준으로 검증한다. 브라우저에서 말단 컴포넌트의 배치, 시각적 표현과 상호작용까지 대조한다.

만약 elements.md 파일이 필요할 경우 elements.md 파일이 존재하는 커밋을 찾아서 확인한다.

남은 확인과 배포 순서는 [진행 조건](#진행-조건)을 따른다. 이후 변경에서는 변경 대상, 적용할 가이드, 검증과 통과 조건을 확인한다. 결정이 필요한 사항은 영향을 받는 절차에 기록하고, 해당 결정과 무관한 절차를 진행한다. 같은 파일을 변경하는 절차는 순서대로 진행한다.

1~10단계의 통합 결과는 [11단계 검증 기록](#11단계-검증-기록)에 있다. [12단계 화면 갱신](#12-최신-ui-명세에-따른-화면과-조작-갱신), [13단계 모바일 시트와 객체 삭제](#13-모바일-바텀-시트와-객체-삭제), [14단계 데스크톱 출력 범위 조절](#14-데스크톱-출력-범위-팝업의-아이콘-조작), [15단계 치수 입력과 메모 편집](#15-치수-입력과-메모-편집-회귀-검증)의 검증 결과는 이후 변경을 검증할 때 비교 자료로 사용한다.

TDD를 명시한 절차는 추가하거나 수정한 테스트가 변경 전 동작에서 실패하는지 확인한 뒤 해당 코드를 작성하고 다시 실행한다. 완료는 새 요구사항을 검증한 결과로 판정한다.

[코드 구조](requirements.md#코드-구조)에 따라 기존 테스트 파일과 실행 명령을 먼저 사용한다. 테스트 입력은 확인할 결과를 재현하는 데 필요한 값으로 구성한다. 기존 테스트에서 검증할 수 있으면 별도 fixture나 실행 스크립트 파일을 추가하지 않는다.

[React 합성과 상태](requirements.md#react-합성과-상태)에 따라 각 절차에서 변경하는 `pages`와 `widgets`의 컴포넌트와 호출부를 함께 검토한다. 역할 분리만 하는 변경은 코드 검토와 기존 회귀 테스트로 검증한다.

### 1. 정적 검사와 회귀 기준 확보

**완료.** 캔버스 ESLint 설정에 `react-hooks/set-state-in-effect`를 오류로 적용했다. 기존 검사 통과 후 새 규칙을 켜고 전체 린트를 다시 통과했다. 같은 입력을 Effect에서 동기적으로 상태에 복제한 예시는 오류로 보고했고 렌더링 중 계산한 예시는 통과했다.

타입 검사, 기존 단위 테스트 46개, 운영 빌드와 5173 운영 미리보기의 Chromium 브라우저 테스트 1개를 통과했다. 운영 빌드는 기존 번들 크기 경고를 보고했다. 변경분 리뷰에서 새 규칙이 기존 앱 소스 범위에만 적용되고 FSD 및 Hooks 검사 범위가 유지되는 것을 확인했다. 이미지 이름 수정 버튼에 의존하는 브라우저 검증은 5에서 현재 요구에 맞춰 교체한다.

- **근거와 착수 조건.** [구현 전 정적 검사](requirements.md#구현-전-정적-검사), [테스트 코드](requirements.md#테스트-코드), [저장소 개발 지침](../../dev/README.md)을 적용한다. 캔버스 패키지는 React 19, React Aria Components 1.22, React Router 7, Konva 10과 Node 24를 사용한다. 화면을 설계하기 전에 [UI 요구사항](requirements.md#ui)과 [캔버스 UI 구성](elements.md)을 확인한다.
- **변경 코드와 설계.** FSD 계층별 import 규칙과 React Hooks 규칙은 `apps/canvas/eslint.config.mjs`에서 관리한다. `set-state-in-effect`를 오류로 검사한다. 새 경고가 나오면 파생값 계산과 사용자 이벤트 처리는 해당 모듈에서 해결하고 실제 외부 구독만 Effect로 유지한다. 기존 브라우저 테스트의 이미지 이름 변경 확인, CSS 선택자와 고정 대기에 의존하는 항목은 그 사용자 조작을 변경하는 절차에서 사용자 조작과 결과를 검증하도록 갱신한다.
- **가이드 적용.** 슬라이스별 책임을 나누고 다른 슬라이스는 하위 계층의 공개 진입점으로 호출한다. 앱과 페이지는 라우트 및 화면을 조립하고 검증, 저장과 재시도는 기능이 맡는다. UI는 직접 쓰는 값과 동작만 받으며 Props 타입에 컴포넌트 이름을 붙인다. `pages`와 `widgets`에는 전달 전용 Props와 화면 영역을 채우는 별도 JSX Props를 두지 않는다. 컴포넌트는 화면 조립, 조작, 기능 상태의 변경 이유에 따라 분리하고 `children` 또는 명시적인 하위 컴포넌트로 조립한다. 컴포넌트와 Hook은 모듈 최상위에서 정의한다. 동일한 상태를 복제하지 않고 파생값은 계산한다. 사용자 명령은 이벤트에서 실행하고 Effect는 외부 연동과 정리에 사용한다. 검증은 공개 입력과 관찰 가능한 화면, 반환값과 저장 결과를 대상으로 하며 테스트 전용 식별자, 내부 호출 순서, 고정 대기를 사용하지 않는다. 설치된 도구와 기존 스크립트를 사용한다. Strict Mode를 우회하거나 경고를 숨기는 분기를 추가하지 않는다. [프런트엔드 개발 가이드](https://nwlee.com/codes/frontend.md)
- **검증과 완료.** TDD 없이 `pnpm --filter @nwleedev/canvas`로 `lint`, `typecheck`, `test`, `build`를 실행한다. 운영 미리보기가 5173 포트에 준비되면 같은 필터로 `test:browser`를 실행한다. 새 정적 규칙은 적용 대상 코드를 위반 형태로 바꿨을 때 오류를 보고하고 올바른 코드에서는 통과하는지 확인한다. 기존 규칙이나 테스트에서 실패가 나오면 원인을 확인한 뒤 의존 절차를 시작한다.

### 2. 기기별 프로젝트 목록과 ZIP 진입

이 절의 완료 기록은 당시 목록과 ZIP 동작을 대상으로 한다. 최신 목록 헤더, 정렬 조작과 ZIP 확인은 [12단계의 목록 헤더와 ZIP 확인](#목록-헤더와-zip-확인), 카드 규격은 [프로젝트 카드 절차](#프로젝트-카드의-동일-높이와-캔버스-미리보기)를 적용한다.

**헤더 완료.** 데스크톱은 왼쪽, 모바일은 오른쪽에 생성과 ZIP 불러오기 버튼을 나란히 배치했다. Chromium 운영 빌드의 1,440px와 390px 화면에서 두 버튼의 위치, 프로젝트 생성, 잘못된 ZIP 오류 및 정상 ZIP 복원을 확인했다. 변경 검토에서 기존 버튼과 ZIP 명령을 재사용하고 배치 차이는 CSS에서만 관리하는 것을 확인했다. ESLint, 타입 검사, 단위 테스트 46개, 기존 브라우저 테스트 1개와 운영 빌드를 통과했다.

**가로 터치 화면 재검증.** 기존 목록 헤더는 화면 너비만으로 배치를 정해 844×390 터치 화면에서 생성과 불러오기 버튼을 왼쪽에, 정렬 메뉴를 오른쪽에 표시했다. 코드 검토에서 목록 헤더의 CSS가 편집기와 동일한 기기별 배치 조건을 사용하도록 맞췄다.

Chromium, Firefox와 Playwright WebKit의 390×844 및 844×390 터치 화면에서 오른쪽에 생성과 불러오기 버튼만 표시됐다. 1,440×900과 844×390 마우스 화면에서는 왼쪽의 두 버튼과 오른쪽의 정렬 메뉴를 확인했다. ESLint, 운영 빌드와 기존 Chromium 브라우저 테스트 61개가 통과했다.

**공통 카드와 ZIP 시각 완료.** 변경 전에는 카드에 합성 이미지 한 장만 표시됐고, 업로드와 편집용 ZIP에 이미지별 시각이 빠졌다. 추가한 테스트에서 이 문제와 잘못된 매니페스트 시각의 허용을 재현했다. 변경 후 단위 테스트 49개와 Chromium 브라우저 테스트 4개, ESLint, 타입 검사 및 운영 빌드를 통과했다.

Chromium에서 두 기기 너비의 카드에 개별 이미지가 앞에서 뒤 순서로 표시되는지 확인했다. 390px 목록에 이미지 12장을 표시했을 때 첫 이미지 영역은 높이 132px, 나머지는 최소 64px였다. 실제로 저장한 ZIP의 매니페스트와 복원 프로젝트에서 이미지 세 장의 시각이 원래 저장값과 일치했다.

코드 검토에서 공통 카드가 가시 영역에서 썸네일을 순차 생성하고 화면이 사라질 때 요청과 URL을 정리하는지 확인했다. 기존 배치와 ZIP의 시각 누락을 허용하고, 새 값은 프로젝트 편집과 같은 트랜잭션에서 기록한다. 메모만 수정했을 때 이미지 시각의 갱신 기준은 백로그에 있다.

**ZIP 불러오기 취소와 저장 재시도 검증.** 운영 빌드에서 내보낸 ZIP을 선택해 파일명과 대표 이미지가 표시되는 것을 확인했다. 취소하면 불러오기 버튼으로 초점이 돌아왔고 목록에는 기존 프로젝트만 남았다. 같은 파일로 다시 열어 원본 이미지 쓰기 요청이 성공한 직후 IndexedDB 트랜잭션을 중단하자 확인 창에 저장 실패 안내가 표시됐다. 다른 탭에서는 중단한 프로젝트의 주소를 열 수 없었고 기존 프로젝트의 이미지는 계속 표시됐다.

같은 창에서 불러오기를 다시 누르자 다른 편집 주소에서 이미지가 복원됐다. 열어 둔 다른 탭의 목록에도 새 카드가 표시됐으며 두 탭에서 기존 프로젝트와 새 프로젝트가 각각 한 번씩 나타났다. 코드 검토에서 새 레코드가 하나의 트랜잭션에서 저장되고 커밋 뒤 변경 알림이 전달되는 순서를 확인했다. Chromium, Firefox, Playwright WebKit과 390×844 Chromium 터치 에뮬레이션에서 이 흐름을 검증했다. ESLint, 타입 검사, 운영 빌드, 단위 테스트 67개와 Chromium 브라우저 테스트 48개가 통과했다.

**정렬과 생성 시각 변경 전 검증.** 운영 미리보기에서 브라우저 테스트 세 건을 실행했다. 새 프로젝트와 ZIP으로 복원한 프로젝트의 레코드에 생성 시각이 없어 저장 검사 두 건이 실패했다. 기본 목록은 최신 업데이트순을 유지했으나 정렬 메뉴가 없어 선택 검사가 실패했다.

**프로젝트 정렬 완료.** 데스크톱 헤더 오른쪽에서 세 정렬 기준을 선택할 수 있다. 생성 날짜순에서 날짜가 있는 항목은 오래된 순으로 표시하고 날짜가 없는 항목은 그 뒤에 표시한다. 같은 정렬값을 가진 항목은 기존 최신 업데이트 순서를 유지한다. Chromium, Firefox와 Playwright WebKit의 1,440px 화면에서 정렬 변경과 키보드 진입을 확인했고, 390px 목록을 다시 열면 최신 업데이트순을 사용했다.

새 프로젝트를 만들거나 ZIP 복원을 확인하면 저장 시각을 생성 시각과 첫 업데이트 시각으로 기록한다. ZIP 대표 이미지를 불러오는 단계에서는 프로젝트를 저장하지 않는다. 기존 프로젝트에 생성 시각이 없으면 제목을 수정한 뒤에도 필드가 누락된 상태로 남았다. 이미지별 업데이트 시각만 바꾼 프로젝트는 기본 목록 순서를 바꾸지 않았다.

정렬 기준 선택은 페이지에서 관리하고 프로젝트 모델에서 목록 순서를 계산한다. 코드 검토에서 최신 업데이트순이 기존 로더 순서를 사용하고 나머지 두 기준은 복사한 목록을 정렬하는 것을 확인했다. 정렬에만 쓰는 생성 시각은 카드 위젯의 입력 타입에 포함하지 않는다. 새 프로젝트와 ZIP 복원은 기존 IndexedDB 저장과 변경 알림을 사용한다.

정렬 모델을 분리한 운영 빌드에서 데스크톱의 세 가지 정렬, 모바일 기본 순서 및 ZIP 복원을 다시 확인했다. 생성 시각이 없는 프로젝트는 생성 날짜순에서 뒤에 표시됐고 편집 후에도 생성 시각이 기록되지 않았다. ESLint, 타입 검사, 단위 테스트 74개, 운영 빌드와 Chromium 브라우저 테스트 61개가 통과했다. 운영 빌드에는 기존 번들 크기 경고가 남았다.

- **근거와 선행 작업.** [로컬 프로젝트 관리](requirements.md#로컬-프로젝트-관리), [프로젝트 목록과 ZIP 불러오기](elements.md#목록과-zip-불러오기)와 [편집용 파일](requirements.md#편집용-파일로-저장)을 적용한다. 두 기기의 기본 정렬은 프로젝트 최신 업데이트순이다. 데스크톱에서는 생성 날짜순과 이름순도 선택할 수 있다. 카드 안의 이미지는 캔버스 겹침 순서로 배치하고, 가장 앞에 그려지는 이미지를 큰 첫 칸에 표시한다.
- **목록과 카드 조립.** 저장소의 `updatedAt` 인덱스와 재조회를 사용한다. `widgets/project-preview/project-list.tsx`에서 공통 카드의 제목, 시각, 링크와 이미지 영역을 조립한다. 미리보기 생성과 카드 배치는 [12단계의 프로젝트 카드 절차](#프로젝트-카드의-동일-높이와-캔버스-미리보기), 진행 중 요청과 이미지 URL 정리는 [미리보기 요청 취소](#프로젝트-카드-미리보기-상태와-요청-취소)를 적용한다.
- **이미지 업데이트 시각과 ZIP.** 배치 레코드에 선택 필드 `updatedAt`을 추가하고 새 이미지나 이미지 자체의 변경을 저장할 때 프로젝트 변경과 같은 IndexedDB 트랜잭션에 기록한다. ZIP 매니페스트에 저장된 이미지별 시각을 포함하며 새 프로젝트로 복원할 때 그 값을 유지한다. 시각이 없는 이전 레코드와 ZIP을 읽을 수 있게 하고, 시각 정보가 없는 이미지에는 임의의 과거 시각을 기록하지 않는다.
- **정렬 메뉴와 생성 시각.** `pages/projects/ui/projects-page.tsx`의 데스크톱 그리드 위 오른쪽에 공용 `Choice`를 연결한다. 페이지는 사용자가 고른 정렬 기준을 `entities/project/model/sort.ts`의 프로젝트 모델에 전달하고 반환된 순서로 카드를 표시한다. 최신 업데이트순은 프로젝트의 마지막 업데이트 시각을 내림차순으로 사용한다. 생성 날짜순에서는 생성 시각이 있는 프로젝트를 오름차순으로 표시하고 기존에 생성 시각이 없는 프로젝트는 뒤에 표시한다. 이름순은 프로젝트 제목의 한국어 로캘 정렬을 사용한다. 프로젝트를 만들거나 ZIP을 불러와 새 로컬 프로젝트를 생성할 때 `createdAt`을 기록한다. 이후 편집에서도 같은 값을 보존하고 기존에 생성 시각이 없는 레코드에는 값을 넣지 않는다.
- **정렬 TDD.** `tests/browser/project-list.test.ts`에 생성 순서, 마지막 수정 순서와 제목 순서가 서로 다른 프로젝트를 준비한다. 생성 날짜순에서 가장 먼저 만든 프로젝트가 앞에 오고 생성 시각이 없는 프로젝트가 모두 뒤에 오는지 확인한다. 최신 업데이트순은 프로젝트 수정에 따라 갱신되는지, 이름순은 제목 순서를 따르는지 확인한다. 카드 안 이미지의 겹침 순서와 모바일 기본 순서도 확인한다. 새 프로젝트를 만들거나 ZIP을 불러오면 그 로컬 프로젝트의 생성 시각을 기록하고, 생성 시각이 없는 기존 레코드를 열거나 편집해도 값이 추가되지 않는지 확인한다.
- **가이드 적용.** 슬라이스별 책임을 나누고 다른 슬라이스는 하위 계층의 공개 진입점으로 호출한다. 앱과 페이지는 라우트 및 화면을 조립하고 검증, 저장과 재시도는 기능이 맡는다. UI는 직접 쓰는 값과 동작만 받으며 Props 타입에 컴포넌트 이름을 붙인다. `pages`와 `widgets`에는 전달 전용 Props와 화면 영역을 채우는 별도 JSX Props를 두지 않는다. 컴포넌트는 화면 조립, 조작, 기능 상태의 변경 이유에 따라 분리하고 `children` 또는 명시적인 하위 컴포넌트로 조립한다. 컴포넌트와 Hook은 모듈 최상위에서 정의한다. 동일한 상태를 복제하지 않고 파생값은 계산한다. 사용자 명령은 이벤트에서 실행하고 Effect는 외부 연동과 정리에 사용한다. 검증은 공개 입력과 관찰 가능한 화면, 반환값과 저장 결과를 대상으로 하며 테스트 전용 식별자, 내부 호출 순서, 고정 대기를 사용하지 않는다. 등록된 프로젝트 링크는 링크로 표시하고 생성과 불러오기는 각 명령의 기존 성공과 실패 처리를 유지한다. 프로젝트 목록은 로더에서 읽고 선택한 기준의 프로젝트 순서와 저장된 겹침 순서에 따른 카드 내부 이미지 순서를 각각 계산한다. 미리보기 조회와 URL 수명은 카드 조립에서 관리하며 공용 이미지 UI는 브라우저 저장소를 직접 열지 않는다. [프런트엔드 개발 가이드](https://nwlee.com/codes/frontend.md)
- **TDD와 완료.** 기존 매니페스트 테스트에서 이미지별 시각의 직렬화와 복원, 기존 ZIP의 시각 생략과 잘못된 값 거부를 검증한다. `tests/browser/project-list.test.ts`에서 겹치는 두 이미지를 추가한 뒤 두 기기의 카드에 개별 이미지가 앞에서 뒤 순서로 표시되고 첫 칸이 큰지 확인한다. 프로젝트 업데이트가 목록 순서에 반영되고 이미지 위치 변경으로 카드 겹침 순서가 바뀌지 않는지 대조한다. 기존 프로젝트 열기와 ZIP 복원도 확인한다.

### 3. 프로젝트 제목 편집과 저장

**제목 저장 기준.** 제목 편집에는 취소 조작을 제공하지 않는다. 입력란이 비어 있거나 공백만 있는 동안 완료 버튼을 비활성화한다. 최신 기기별 편집 진입과 배치는 [12단계의 편집기 상단과 제목](#편집기-상단과-제목)을 적용한다.

**변경 전 확인.** 제목 편집의 브라우저 테스트 세 건을 기존 운영 빌드에서 실행했다. 제목 수정 버튼이 없어 빈 입력 검증, 다른 탭과 ZIP 반영, 저장 실패 후 재시도 검증이 모두 실패했다. 변경 전 ESLint, 타입 검사와 단위 테스트 67개는 통과했다.

**구현과 검증 완료.** 편집 라우트는 프로젝트 문서를 위젯에 직접 전달하고 페이지는 위젯이 들어갈 레이아웃을 제공한다. 위젯은 제목, 도구와 파일 작업을 헤더에서 JSX로 조립한다. 도구 영역을 `EditorToolbar`로 분리해 `children`으로 구성한다. 제목 입력과 저장 진행 및 오류는 편집 기능에서 관리한다.

제목 수정 전후에 중앙 배치를 확인했다. 빈 입력과 공백 입력에서는 완료 버튼을 사용할 수 없다. Enter로 제출한 트랜잭션을 중단하면 이전 제목이 보존되고 입력란의 값과 포커스가 유지된다. 이어서 Enter를 눌러 다시 저장했다. 다른 탭, 프로젝트 목록과 새로고침 뒤에 새 제목이 표시됐다. 다운로드한 편집용 ZIP의 파일명과 매니페스트 제목이 일치했고 새 프로젝트에서 같은 제목을 복원했다.

코드 검토에서 라우트가 읽은 문서를 위젯에 직접 연결하고 헤더의 별도 JSX Props를 제거한 것을 확인했다. 제목 저장은 IndexedDB 트랜잭션 안에서 최신 레코드를 읽고 성공한 뒤에만 다른 탭에 알린다. ZIP 파일명과 매니페스트는 같은 저장본의 제목을 사용한다.

ESLint, 타입 검사, 단위 테스트 67개, 운영 빌드와 Chromium 브라우저 테스트 53개를 통과했다. 운영 빌드는 기존 번들 크기 경고를 보고했다. Chromium, Firefox와 Playwright WebKit의 769px 화면에서 제목과 입력란 수평 중앙, 긴 제목과 헤더 버튼의 간격, Tab으로 접근한 수정 버튼과 저장 후 포커스 복귀를 확인했다. 390px 화면에서는 제목을 계속 표시하고 수정 버튼을 숨겼다.

- **근거와 착수 조건.** [편집기 상단과 작업면](elements.md#편집기-상단과-작업면)의 제목 수정 진입과 완료 동작을 적용한다. 완료 조작과 저장 명령에서 제목이 비어 있거나 공백만인지 확인한다. 이미지 이름 수정은 [백로그](requirements.md#백로그)에 유지한다.
- **화면 조립 점검.** `pages/editor/ui/editor-page.tsx`와 `widgets/editor-canvas/ui/editor.tsx`, `editor-toolbar.tsx`의 호출부를 함께 확인한다. 라우트의 화면 배치, 헤더의 영역 배치, 제목 편집과 저장의 책임을 구분한다. 헤더의 제목 및 도구 JSX Props와 페이지의 문서 전달 전용 Props를 제거한다. 역할 분리 후 새로고침과 편집 주소 직접 열기, 헤더의 기존 도구 조작과 제목 편집의 포인터 및 키보드 진입을 기존 브라우저 검증으로 확인한다.
- **변경 코드와 설계.** 편집기 헤더는 제목을 가운데에 배치한다. 제목에 마우스를 올리거나 키보드로 제목 조작에 진입할 때 오른쪽에 수정 아이콘을 표시한다. 제목 자리에 테두리와 배경이 없는 입력란을 열고 완료 아이콘을 누르면 저장한다. 제목 입력의 임시 상태, 검증, 저장 실패와 재시도는 `features/edit-project/ui/project-title.tsx`와 기능 모델에 둔다. 프로젝트 ID를 입력 상태의 수명에 사용한다. `app/composition/storage/projects.ts`에서 기존 프로젝트 레코드의 제목, 편집 시각과 리비전을 한 IndexedDB 트랜잭션으로 저장하고 성공 후 기존 변경 채널로 알린다. 기존 `createCommitEdit`는 콜백을 호출한 뒤 처음 읽은 프로젝트 레코드를 다시 쓰므로 현재 인터페이스에 제목 저장을 그대로 끼워 넣으면 제목이 사라질 수 있다. `commitWrite`와 변경 알림을 재사용하는 제목 명령을 별도로 연결한다.
- **가이드 적용.** 슬라이스별 책임을 나누고 다른 슬라이스는 하위 계층의 공개 진입점으로 호출한다. 앱과 페이지는 라우트 및 화면을 조립하고 검증, 저장과 재시도는 기능이 맡는다. UI는 직접 쓰는 값과 동작만 받으며 Props 타입에 컴포넌트 이름을 붙인다. `pages`와 `widgets`에는 전달 전용 Props와 화면 영역을 채우는 별도 JSX Props를 두지 않는다. 컴포넌트는 화면 조립, 조작, 기능 상태의 변경 이유에 따라 분리하고 `children` 또는 명시적인 하위 컴포넌트로 조립한다. 컴포넌트와 Hook은 모듈 최상위에서 정의한다. 동일한 상태를 복제하지 않고 파생값은 계산한다. 사용자 명령은 이벤트에서 실행하고 Effect는 외부 연동과 정리에 사용한다. 검증은 공개 입력과 관찰 가능한 화면, 반환값과 저장 결과를 대상으로 하며 테스트 전용 식별자, 내부 호출 순서, 고정 대기를 사용하지 않는다. 제목 검증과 저장은 기능에서 맡고 Provider로 저장 명령만 전달한다. 저장 이후 목록과 편집기를 다시 읽은 값에서 제목을 표시한다. 백그라운드 갱신이 편집 중 입력을 덮지 않게 하고, 폼을 사용하면 필요한 입력과 오류만 그 폼이 관리한다. [프런트엔드 개발 가이드](https://nwlee.com/codes/frontend.md)
- **검증과 완료.** TDD를 적용한다. `tests/browser/project-title.test.ts`에서 제목을 지우거나 공백만 입력하면 완료 버튼이 비활성화되고, 글자를 입력하면 다시 활성화되는지 확인한다. 제목 완료 후 새로고침, 같은 브라우저의 다른 탭, 목록과 편집용 ZIP을 다시 열어 변경한 제목을 확인한다. 프로젝트 쓰기 직후 IndexedDB 트랜잭션을 중단해 저장 실패를 재현한다. 이전 제목과 현재 입력값, 포커스가 유지되고 키보드로 다시 저장할 수 있는지 확인한다. 편집 중 가운데 배치, 포인터와 키보드에서 수정 진입 및 포커스 표시를 확인한다.

### 4. 캔버스 도구 배치와 배율 슬라이더

**구현과 브라우저 검증 완료.** 데스크톱은 홈, 이미지 추가와 선택 및 이동을 헤더 왼쪽에, 기존 제목을 가운데에, 내보내기와 ZIP을 오른쪽에 배치했다. 왼쪽 아래에 배율 슬라이더를 추가했다. 모바일은 이미지 추가, 선택, 이동과 내보내기를 하단 가운데에 두고 그 위에 배율, 확대, 축소와 전체 보기를 배치했다.

선택과 이동, 배율 슬라이더, 확대와 축소 및 전체 보기의 표현을 `canvas-tools.tsx`에서 관리한다. 작업면은 기기별 표시 위치에 도구를 배치하고 기존 캔버스 조작을 연결한다. Chromium에서 1,440px, 390px와 320px의 전체 보기, 모바일 시트를 닫은 뒤 캔버스 선택과 시점 유지, 확대 후 내보내기 범위 유지를 확인했다.

절대 배율의 최솟값, 최댓값과 범위 안 배율에서 기준점의 문서 좌표가 유지되는지 확인하는 테스트 세 개를 작성했다. 변경 전에는 절대 배율 함수가 없어 실패했다. 변경 후 시점 테스트 12개를 포함한 단위 테스트 52개, 기존 브라우저 회귀 테스트 4개, ESLint, 타입 검사와 운영 빌드가 통과했다. 운영 빌드는 기존 번들 크기 경고를 보고했다.

Chromium 운영 빌드의 1,440×900 및 390×844 화면에서 도구 위치와 선택 표시를 확인했다. 키보드와 포인터로 데스크톱 배율 슬라이더를 조작하고 두 화면에서 확대, 축소와 전체 보기를 사용했다. 마우스 드래그, 휠, 터치패드를 흉내 낸 스크롤과 에뮬레이션 터치 이동 및 핀치로 시점을 바꾼 뒤에도 IndexedDB에 저장된 이미지 위치와 크기가 같았다. 두 화면에서 내보내기 화면이 열렸고 데스크톱에서는 ZIP을 다운로드했다. 물리 터치패드와 모바일 실기기 검증은 10단계와 백로그에서 관리한다.

코드 검토에서 화면 너비가 변경되어도 업로드와 내보내기 버튼을 같은 컴포넌트로 유지하고, 시점 조작은 배치 저장을 호출하지 않는 것을 확인했다. 긴 프로젝트 제목이 헤더 버튼에 겹치는 문제를 수정했다. 320, 390, 769와 1,440px에서 제목이 가운데에 있고 버튼에 겹치지 않았다.

파일 선택 중 1,440px에서 390px로 화면 너비를 바꿔도 선택기가 유지됐다. 잘못된 이미지를 선택했을 때 데스크톱에서는 첨부 버튼 아래에, 320px와 390px 모바일에서는 배율 도구 위에 오류 안내가 화면 안에 표시됐다.

**속성 패널과 겹치지 않는 전체 보기.** 현재 오른쪽 오버레이에서 전체 보기를 누르면 사진, 메모와 조절점이 패널 뒤에 가려졌다. Chromium의 1,440×900, 390×844와 320×480에서 그려진 작업 범위와 패널의 가로 겹침은 각각 142px, 203px, 191px였다. 전체 보기를 실행할 때 현재 패널의 위치와 크기를 읽고, 겹침이 있을 때는 전체 작업을 가장 큰 배율로 담을 수 있는 영역에 맞춘다. 패널을 열 때는 현재 시점을 유지한다.

세 화면에서 반복하자 가로 겹침은 모두 0px가 됐다. 패널은 열려 있었고 Chromium에서 전체 보기 전후 ZIP의 이미지 배치와 메모가 일치했다. Firefox와 Playwright WebKit에서도 같은 세 화면의 회귀 테스트가 통과했다. 390×844와 320×480은 브라우저 터치 에뮬레이션으로 확인했다. 코드 검토에서 패널 크기는 버튼을 눌렀을 때만 읽고 시점의 위치와 배율만 변경하는 것을 확인했다. ESLint, 타입 검사, 운영 빌드, 단위 테스트 67개와 Chromium 브라우저 테스트 47개가 통과했다.

**시점 변경 중 객체 렌더링 재사용.** 이미지 열 장과 메모 열 개를 연 상태에서 휠 확대와 축소를 18회 반복할 때 문서 루트의 스타일 읽기가 실행당 180회에서 0회로 줄었다. 같은 이미지, 메모와 조작 상태를 사용하는 동안 객체의 기존 렌더링을 재사용한다. 배율은 계속 갱신됐으며 프레임 콜백 간격은 실행마다 달랐다. [측정 조건과 결과](references/edit-rendering-performance.md#시점-변경-중-이미지-객체-렌더링-재사용)

기존 Chromium 브라우저 테스트에서 이미지 및 메모 선택, 모바일 터치 이동, 크기 조절 중 핀치 취소, 저장 후 ZIP 복원을 확인했다. 코드 검토에서 메모 편집과 포인터 취소가 현재 상태를 사용하는 것을 확인했다. ESLint, 타입 검사, 운영 빌드, 단위 테스트 67개와 Chromium 브라우저 테스트 48개가 통과했다.

- **배율 기준.** 배율 슬라이더와 확대 및 축소 버튼은 캔버스 중앙의 문서 위치를 고정한다. 휠은 기존 포인터 위치를 기준으로 확대하고, 전체 보기는 현재 객체가 작업 영역에 들어오는 배율을 사용한다.

- **근거와 선행 작업.** [편집기 상단과 작업면](elements.md#편집기-상단과-작업면)과 [캔버스 이동과 확대](requirements.md#캔버스-화면-이동과-확대)를 적용한다. 3에서 제목 UI가 확정되지 않았으면 헤더의 기존 제목 영역을 사용한다.
- **변경 코드와 설계.** `widgets/editor-canvas/ui/editor.tsx`, `editor-header.tsx`와 `editor.css`의 도구 그룹을 재배치한다. 데스크톱에서는 홈과 구분선, 이미지 추가, 선택과 이동을 왼쪽에 두고 ZIP과 내보내기를 오른쪽에 둔다. 모바일 도구는 하단 가운데에 둔다. 각 기기의 내보내기 버튼을 편집 화면의 공통 열기 명령에 연결하고, Offcanvas와 바텀 시트 조립은 8과 9에서 진행한다. 선택과 이동은 제어형 선택 그룹으로 표시하고 `model/use-viewport.ts`와 `viewport.ts`가 같은 시점과 배율을 관리한다. 데스크톱 왼쪽 아래 슬라이더는 현재 배율을 읽고 기존 확대 규칙과 한도를 이용해 절대 배율을 적용한다. 기기별 배율 도구에 현재 배율, 확대와 축소, 전체 보기를 연결한다. 시점 조절과 객체 좌표 저장은 별도 기능으로 유지한다.
- **가이드 적용.** 슬라이스별 책임을 나누고 다른 슬라이스는 하위 계층의 공개 진입점으로 호출한다. 앱과 페이지는 라우트 및 화면을 조립하고 검증, 저장과 재시도는 기능이 맡는다. UI는 직접 쓰는 값과 동작만 받으며 Props 타입에 컴포넌트 이름을 붙인다. `pages`와 `widgets`에는 전달 전용 Props와 화면 영역을 채우는 별도 JSX Props를 두지 않는다. 컴포넌트는 화면 조립, 조작, 기능 상태의 변경 이유에 따라 분리하고 `children` 또는 명시적인 하위 컴포넌트로 조립한다. 컴포넌트와 Hook은 모듈 최상위에서 정의한다. 동일한 상태를 복제하지 않고 파생값은 계산한다. 사용자 명령은 이벤트에서 실행하고 Effect는 외부 연동과 정리에 사용한다. 검증은 공개 입력과 관찰 가능한 화면, 반환값과 저장 결과를 대상으로 하며 테스트 전용 식별자, 내부 호출 순서, 고정 대기를 사용하지 않는다. 배율 표시를 따로 저장하지 않는다. 포인터, 키보드와 브라우저 입력 구독은 기존 수명에 맞춰 정리한다. 의미 있는 버튼 이름, 눌림 상태와 포커스 표시는 테스트와 실제 화면에서 같은 값을 사용한다. [프런트엔드 개발 가이드](https://nwlee.com/codes/frontend.md)
- **검증과 완료.** 절대 배율의 좌표 계산에는 TDD를 적용한다. `tests/viewport.test.ts`에 최저와 최고 배율 및 확대 기준점 유지 사례를 먼저 작성한다. 도구와 슬라이더 배치는 브라우저에서 확인한다. 데스크톱 1,440×900과 모바일 390×844에서 선택과 이동, 확대와 축소와 전체 보기, 마우스, 터치패드와 터치 입력을 확인한다. 배율이나 시점을 바꾼 전후에 저장된 객체 위치와 크기가 같아야 한다.

### 5. 객체 선택과 이미지 속성 패널

**완료.** 데스크톱에서 이미지를 한 번 누르면 선택되고 더블클릭하면 오른쪽 속성 패널이 열린다. 모바일에서는 선택한 이미지의 수정 버튼으로 오른쪽 위 패널을 열고 이미지와 메모 탭을 전환한다. 패널을 연 채 바깥 캔버스를 이동할 수 있고 닫으면 수정 버튼으로 포커스가 돌아간다. 속성에는 저장된 이미지 이름이나 원본 파일명을 표시한다.

크기 조절 테스트에서 이미지 이름 수정 버튼 대신 캔버스의 선택 색을 확인하도록 바꿨다. 파일 선택기를 실제 버튼에서 열고 이미지가 그려질 때까지 조건으로 기다린다. 목록 테스트는 썸네일 패널 없이도 업로드가 끝났는지 캔버스에서 확인하고, 품질과 너비를 바꾸기 전에 이미지를 더블클릭한다. 크기 조절의 확정과 취소, 다시 연 치수 및 이미지별 업데이트 시각의 검증은 유지한다. 수정한 기존 브라우저 회귀 테스트 4개와 타입 검사가 통과했다.

변경 전 브라우저 테스트에서 단일 클릭으로 데스크톱 패널이 열리고 모바일 패널에 메모 탭이 없는 동작을 재현했다. 코드 검토 중 데스크톱 패널이 캔버스의 너비를 줄이는 문제도 확인했다. 캔버스 크기가 그대로인지 검증하는 단언을 추가하고 패널을 오른쪽 오버레이로 수정했다. 같은 이미지의 썸네일은 저장 중에도 같은 원본을 사용한다.

Chromium 운영 빌드의 1,440×900, 390×844와 320×480에서 패널을 열어 캔버스 크기가 유지되고 패널이 전체 보기 버튼을 가리지 않는 것을 확인했다. 모바일은 패널 왼쪽에 조작 가능한 캔버스 영역을 확보했다. 너비를 변경해 저장한 뒤 열린 패널과 썸네일이 유지됐다. 같은 이름의 이미지 전환, 데스크톱 메모 더블클릭과 저장본 재열기, 모바일 패널을 연 채 터치 이동과 메모 두 번 탭을 포함한 브라우저 테스트 8개가 통과했다. 단위 테스트 52개, ESLint, 타입 검사와 운영 빌드도 통과했다.

**모바일 키보드가 아래쪽 메모를 가리는 문제.** Android 14 에뮬레이터의 412px 너비 Chrome 113에서 Gboard가 열리면 보이는 높이가 773px에서 461px로 줄었다. 변경 전에는 메모 입력란이 화면 위쪽 기준 약 562~618px에 있어 입력란 56px가 모두 가려졌다. 브라우저가 초점을 줄 때 스크롤을 허용해도 같은 위치에 남았다.

모바일에서 메모를 편집하는 동안 브라우저가 보고하는 표시 영역을 읽고, 필요한 만큼 캔버스와 입력란을 같은 거리만큼 옮긴다. 같은 Android 화면에서 아래쪽 입력란은 405~461px에 표시됐고, 위쪽 입력란은 약 269~325px를 유지했다. Gboard에서 문자를 입력하고 공백으로 확정한 뒤 자동 저장과 새로고침 후 본문을 확인했다. 키보드를 닫자 아래쪽 입력란이 원래 위치로 돌아갔다.

코드 검토에서 모바일의 메모 편집 중에만 브라우저 표시 영역을 구독하고 해당 이동량을 화면 좌표에 적용하는 것을 확인했다. Chromium, Firefox와 Playwright WebKit의 터치 화면에서도 표시 영역 높이를 줄였다가 복원해 입력란과 이미지의 이동, 입력 내용 유지와 원래 위치 복귀를 확인했다.

**화면 키보드 위에서 긴 메모 편집.** Chromium의 390×844 화면에서 메모 조절점으로 입력란 높이를 193px까지 늘린 뒤 키보드 위로 112px가 남는 상태를 모사했다. 변경 전에는 입력란의 윗부분만 옮겨 아래 81px가 가려졌다. 변경 후에는 입력란 높이를 112px로 맞춰 그 안에서 본문을 스크롤할 수 있다. 키보드를 닫으면 원래의 입력란 높이와 캔버스 위치가 돌아온다. [편집 조작](requirements.md#편집-조작)

보이는 영역의 크기 변경과 이동 알림을 브라우저 프레임당 한 번 처리한다. 편집을 시작하거나 창 크기, 문서 스크롤 위치 또는 캔버스 크기가 바뀌었을 때 캔버스 위치를 읽고, 보이는 영역만 달라질 때는 그 값을 재사용한다. 긴 메모가 가려지는 조건에서 `VisualViewport`의 크기 변경과 이동 알림을 같은 프레임에 열두 번 보냈을 때 캔버스 좌표 조회가 17회에서 0회로 줄었다. 입력란 위치와 높이가 같은 별도 실행에서는 열두 알림에 대한 React 렌더 반영이 0회였다. [코드 구조](requirements.md#코드-구조)

Chromium, Firefox와 Playwright WebKit에서 짧은 메모의 높이를 유지하면서 키보드 위로 올리고, 긴 메모는 112px 안에서 방향키로 아래쪽 줄까지 이동했다. 표시 영역을 되돌렸을 때 본문과 포커스는 유지됐고 입력란은 원래 높이와 위치로 돌아갔다. 키보드가 차지하는 영역은 브라우저에서 모사했다. 브라우저 테스트 74건, 단위 테스트 76건, ESLint, 타입 검사와 운영 빌드가 통과했다.

**모바일 메모 편집 중 캔버스 위치 확인.** 메모를 편집하는 동안 `IntersectionObserver`가 전달한 캔버스 좌표를 사용한다. 창 크기, 문서 스크롤 또는 캔버스 크기가 바뀌면 좌표를 다시 받는다. 브라우저의 표시 영역만 바뀌면 기존 캔버스 좌표를 사용한다. 화면에 보이는 영역은 브라우저 상태로 구독하고 메모의 이동량과 높이는 현재 배치에서 계산한다. [코드 구조](requirements.md#코드-구조)

390×844 화면에서 메모를 열고 표시 영역을 줄인 뒤 창 너비를 418px로 바꿨다. Chromium에서 메모 코드의 동기 좌표 조회는 4회에서 0회로 줄었고, 입력란은 이전과 같이 화면 위에서 282~330px에 표시됐다. Firefox와 Playwright WebKit에서도 같은 위치를 확인했다. 표시 높이를 36px로 더 줄이자 입력란 높이도 36px로 줄었다. 표시 영역을 복원한 뒤 세 브라우저에서 처음 높이 48px, 위치, 포커스와 입력 내용이 유지됐다.

Android 14 에뮬레이터의 Chrome 113에서 화면 아래쪽 메모를 탭했다. Gboard가 열리며 표시 높이가 약 773px에서 461px로 줄었고 메모 입력란은 화면 위에서 약 413~461px에 표시됐다. 키보드를 닫으면 입력란은 약 537px 위치로 돌아갔다. 문자를 입력하고 새로고침한 뒤 메모를 다시 열어 저장된 본문을 확인했다. ESLint, 타입 검사, 운영 빌드, 단위 검사 76건과 브라우저 검사 74건이 통과했다.

**브라우저 확대 중 메모의 가로 표시 범위.** Chromium의 390×844 화면에서 브라우저를 200%로 확대했을 때 보이는 너비는 195px이었다. 메모 입력란은 127~263px에 남아 오른쪽 68px가 가려졌다. 캔버스와 브라우저 표시 영역이 겹치는 범위를 가로와 세로에 모두 적용한다. 작업면과 입력란을 함께 이동하고, 입력란이 영역보다 클 때는 편집 중 크기만 맞춘다. [모바일 편집기 UI](elements.md#편집기-1)

Chromium에서 200% 브라우저 확대 후 입력란은 너비 136px를 유지하며 59~195px에 표시됐다. 표시 너비를 112px로 줄이고 오른쪽으로 이동한 조건에서는 입력란도 그 안에 표시됐다. Firefox와 Playwright WebKit의 390×844와 844×390에서도 같은 동작을 확인했다. 브라우저 배율과 표시 영역을 복원하면 입력란은 원래 위치와 크기로 돌아왔고 포커스와 입력을 유지했다. 작업 전후 편집용 ZIP의 이미지 배치와 메모의 치수, 방향, 글자 크기와 배경색이 같았으며 새로고침 뒤 변경한 본문을 다시 열었다.

Android 14 에뮬레이터에서 Chrome 113을 200%로 확대하고 Gboard를 열었을 때 보이는 영역은 약 206×231px였다. 입력란은 가로 70~206px, 세로 약 183~231px에 표시됐다. 키보드로 문자를 입력한 뒤 배율을 복원하고 키보드를 닫자 입력란과 본문이 원래 위치에 표시됐다.

ESLint, 타입 검사, 운영 빌드, 단위 검사 76건과 브라우저 검사 74건이 통과했다.

**메모 글자 크기의 중복 저장 방지.** 8을 입력하고 Enter를 누르면 숫자 입력이 하한인 12px을 저장한 직후 비활성화됐다. 초점을 잃을 때 이전 값 16px의 저장이 한 번 더 들어가 ZIP에 16px이 남았다. 저장 중에는 확정한 값을 입력란에 표시하고, 같은 설정에서 쓰기가 끝나기 전에 들어온 추가 확정은 처리하지 않는다.

브라우저 테스트에서 Enter로 8을 12px에 맞추고, 위 방향키로 13px을 저장한 뒤, 57을 입력하고 Tab으로 이동해 48px을 저장했다. 48px 쓰기를 중단한 별도 Chromium 실행에서는 실패 안내가 표시됐고 입력과 ZIP에 13px이 유지됐다. 같은 조작으로 재시도하자 48px이 저장됐다. 코드 검토에서 설정 저장을 마칠 때 로컬 프로젝트를 다시 읽고 실패 시 저장된 값을 표시하는 흐름을 확인했다.

Chromium 데스크톱과 390×844 터치 에뮬레이션에서 12px과 48px을 비교했다. 캔버스와 다운로드한 PNG 및 JPG에서 표본 글자 H의 픽셀 높이는 각각 9px와 35px였다. SVG에는 각 글자 크기가 기록됐고 ZIP을 새 프로젝트로 열고 새로고침해도 48px과 본문이 유지됐다. Firefox와 Playwright WebKit에서도 Enter와 Tab의 저장 결과를 확인했다. ESLint, 타입 검사, 단위 테스트 67개, Chromium 브라우저 테스트 49개와 운영 빌드가 통과했다.

- **근거와 선행 작업.** 4의 도구 배치를 바탕으로 [데스크톱](elements.md#데스크톱)과 [모바일](elements.md#모바일)의 패널 배치, [이미지 객체와 속성](elements.md#이미지-객체와-속성), [편집 조작](requirements.md#편집-조작)을 적용한다. 이미지 이름 변경은 [백로그](requirements.md#백로그)에 유지한다.
- **변경 코드와 설계.** `widgets/editor-canvas/ui/canvas-asset.tsx`와 `canvas-stage.tsx`에서 이미지 더블클릭을 속성 패널에 연결하고 메모 더블클릭과 두 번 탭을 본문 입력에 연결한다. `model/use-inspector-panel.ts`에서 선택된 객체와 별도로 패널의 열림과 닫힘을 관리한다. `ui/inspector.tsx`는 데스크톱에서는 화면 위, 아래와 오른쪽에서 떨어진 오버레이에 이미지와 메모 설정을 배치한다. 공통 필드에 그룹 라벨, 입력 라벨과 테두리 및 배경이 없는 입력 스타일을 적용하고 현재 썸네일과 이름을 한 세트만 표시한다. 기존 메모 표시 스위치, 글자 크기, 방향과 이미지별 JPG 품질 입력은 같은 설정에 연결한다. 기존 `features/edit-project/ui/image-name.tsx`의 입력, 저장과 취소 UI 호출을 제거하되 이름 값의 조회와 ZIP 호환을 유지한다. 모바일에서 이미지를 선택하면 오른쪽 아래에 수정 버튼을 표시한다. 버튼을 누르면 폭을 줄인 오른쪽 위 패널을 연다. 패널의 왼쪽에 그룹 라벨을, 오른쪽에 이미지와 메모 아이콘을 둔다. 모달 없이 패널을 배치해 열린 상태에서도 캔버스를 조작할 수 있게 한다.
- **가이드 적용.** 슬라이스별 책임을 나누고 다른 슬라이스는 하위 계층의 공개 진입점으로 호출한다. 앱과 페이지는 라우트 및 화면을 조립하고 검증, 저장과 재시도는 기능이 맡는다. UI는 직접 쓰는 값과 동작만 받으며 Props 타입에 컴포넌트 이름을 붙인다. `pages`와 `widgets`에는 전달 전용 Props와 화면 영역을 채우는 별도 JSX Props를 두지 않는다. 컴포넌트는 화면 조립, 조작, 기능 상태의 변경 이유에 따라 분리하고 `children` 또는 명시적인 하위 컴포넌트로 조립한다. 컴포넌트와 Hook은 모듈 최상위에서 정의한다. 동일한 상태를 복제하지 않고 파생값은 계산한다. 사용자 명령은 이벤트에서 실행하고 Effect는 외부 연동과 정리에 사용한다. 검증은 공개 입력과 관찰 가능한 화면, 반환값과 저장 결과를 대상으로 하며 테스트 전용 식별자, 내부 호출 순서, 고정 대기를 사용하지 않는다. 표시 대상은 선택 ID와 현재 프로젝트에서 계산한다. 패널 배치가 바뀌어도 메모 입력 세션과 편집 명령을 복제하지 않는다. 위치와 포커스 확인은 사용자에게 제공하는 역할과 이름을 사용한다. [프런트엔드 개발 가이드](https://nwlee.com/codes/frontend.md)
- **검증과 완료.** 더블클릭과 포커스 회귀에는 브라우저 TDD를 적용한다. `tests/browser/inspector.test.ts`에서 이미지 더블클릭은 속성 패널, 메모 더블클릭은 메모 입력으로 연결되는지 확인한다. 모바일에서는 선택 후 수정 버튼, 이미지와 메모 항목 전환, 패널을 연 채 바깥 캔버스 이동, 닫은 후 초점 복귀 및 두 번 탭 편집을 확인한다. 같은 이름의 다른 이미지로 바꿔도 썸네일과 이름이 한 세트인지, 화면과 패널의 스크롤 위치가 그대로인지 확인한다. 이동과 크기 변경, 메모 입력 및 저장 중 패널과 캔버스의 표시가 유지되는지 확인한다. 외형과 간격은 TDD 없이 실제 화면에서 검토한다.

### 6. 이미지 편집 모드와 치수 계산

**완료.** 비율 유지, 자유 조절과 자르기를 속성 패널의 너비 및 높이 입력과 캔버스 조절점에 연결했다. 입력으로 치수를 바꿀 때 왼쪽 위를 유지한다. 자르기 모드에 들어가는 동안 기존 프레임을 유지하며, 치수나 조절점을 확정하면 원본 영역과 프레임을 함께 저장한다. 원본 크기 복원은 저장된 자르기를 해제한다.

변경 전 절대 치수 계산을 검증하는 테스트가 실패했다. 변경 후 치수와 자르기 테스트 16개를 포함한 단위 테스트 55개, Chromium 브라우저 테스트 8개, ESLint, 타입 검사와 운영 빌드를 통과했다. 기존 크기 조절 테스트에 ZIP 복원을 추가해 조작과 취소, 다시 열기, 새 프로젝트로 불러온 이미지 및 메모 치수를 확인했다.

1,440×900과 390×844 운영 빌드에서 세 모드, 너비와 높이, 확대 입력 차단, 저장된 자르기 유지와 원본 복원을 확인했다. 두 탭에서 자유 조절 모드로 너비와 높이를 동시에 저장했을 때 두 값이 유지됐다. 치수 변경은 IndexedDB 트랜잭션에서 현재 배치에 적용한다. 코드 검토에서 저장 결과를 기다리는 동안에도 캔버스 조절점과 속성 패널이 같은 편집 모드를 적용하는 것을 확인했다.

반투명 자르기 안내가 캔버스에 나타났고 겹친 메모 픽셀을 바꾸지 않았다. 안내를 켜기 전후에 다운로드한 PNG, JPG, SVG의 바이트가 각각 일치했다. 저장한 자르기는 184×196px PNG에 반영됐으며, 편집용 ZIP을 새 프로젝트로 불러온 뒤 프레임 좌표와 원본 자르기 영역이 유지됐다.

**모바일의 크기 조절 중 핀치 전환.** 390×844 Chromium 터치 화면에서 오른쪽 조절점을 움직인 뒤 두 번째 손가락을 대고 벌렸다. 캔버스의 배율이 높아졌고 선택이 유지됐다. 전체 보기로 돌아왔을 때 화면에 원래 프레임이 표시됐으며, 즉시 저장한 ZIP과 새로고침 뒤 저장한 ZIP의 이미지 배치와 메모가 처음과 일치했다.

`tests/browser/resize.test.ts`에 이 흐름을 추가했다. 두 번째 손가락을 대기 전에 먼저 조절점을 놓도록 바꾼 확인 실행에서는 이미지 너비가 320px에서 350px로 저장돼 비교에 실패했다. 코드 검토에서 테스트가 터치 입력을 전달하고 화면에 그려진 조절 결과와 실제 다운로드 파일을 대조하는 것을 확인했다. ESLint, 타입 검사, 운영 빌드, 단위 테스트 65개와 Chromium 브라우저 테스트 35개가 통과했다.

**크기 조절 테스트의 재열기 순서.** 재열기 후 캔버스 초기화를 650ms 늦추자 이미지가 그려지기 전에 전체 보기가 실행됐고, 화면에 잡힌 이미지 높이가 8px 짧았다. 복원한 이미지가 그려진 뒤 전체 보기를 실행하도록 테스트 순서를 바꿨다. 같은 지연 조건에서 높이가 일치했다. 이 변경과 모바일 키보드 수정을 포함해 ESLint, 타입 검사, 운영 빌드, 단위 테스트 65개와 Chromium 브라우저 테스트 36개가 통과했다.

**이미지별 JPG 품질 미리보기에 자르기 반영.** 160×100px 이미지의 오른쪽 파란 영역을 잘라 너비를 80px로 줄이면 상세 JPG 미리보기에는 파란 영역이 남았다. 상세 미리보기에 저장된 자르기 영역을 전달해 통합 JPG와 같은 이미지 그리기 경로를 사용한다. 코드 검토에서 자르기 영역의 좌표와 치수가 같으면 새 미리보기 요청을 만들지 않는 것을 확인했다.

Chromium, Firefox와 Playwright WebKit에서 자른 미리보기의 오른쪽 픽셀이 빨간색으로 바뀌었다. 이미지별 JPG 품질을 0으로 바꾸고 전체 저장 품질은 100으로 유지했을 때 상세 미리보기와 실제 JPG에서 같은 위치의 픽셀 값이 각 브라우저에서 일치했다. Chromium에서는 수정 전 파란색이었던 픽셀이 자른 뒤 RGBA (220, 30, 40, 255)였고 품질 변경 뒤 미리보기와 다운로드 모두 (231, 38, 39, 255)였다. 390×844 Chromium과 Playwright WebKit의 터치 화면에서도 같은 결과를 확인했다. ESLint, 타입 검사, 운영 빌드, 단위 테스트 65개와 Chromium 브라우저 테스트 42개가 통과했다.

**이미지별 JPG 품질 저장 실패 뒤 복구.** 품질 0% 쓰기를 중단하면 상세 설정에는 0%가 남았고, 다운로드한 JPG에는 마지막 저장값 100%가 적용됐다. 실패한 조작의 임시값을 지우고 상세 설정과 미리보기에 마지막 저장값을 다시 적용한다. 코드 검토에서 앞선 저장이 늦게 끝나거나 값이 반복되어도 현재 조절 중인 값과 오류 상태를 덮지 않는 것을 확인했다.

Chromium, Firefox와 Playwright WebKit에서 실패 안내 뒤 슬라이더가 100%로 돌아왔고, 실패 전후에 다운로드한 JPG의 바이트가 일치했다. 품질을 0%, 1%, 0%로 연달아 바꾸고 즉시 저장하자 슬라이더에 0%가 유지됐으며 다운로드한 JPG의 바이트가 달라졌다. 별도 Chromium 실행에서 너비와 높이, 품질을 연달아 바꾸고 즉시 내보냈을 때 JPG는 192×220px였고 편집용 ZIP에는 마지막 배치 치수인 128×84px과 품질 2%가 기록됐다. ESLint, 타입 검사, 운영 빌드, 단위 테스트 67개와 Chromium 브라우저 테스트 50개를 통과했다.

**캔버스에서 크기 저장에 실패했을 때의 안내.** 속성 패널을 닫고 조절점을 끈 뒤 IndexedDB 쓰기를 중단했다. 변경 전에는 이전 크기가 복원됐고 실패 안내는 닫힌 패널에 가려졌다. 이미지 배치, 메모 크기와 내보내기 준비의 실패 안내를 캔버스 왼쪽 위에 표시한다. 코드 검토에서 캔버스의 크기나 배치를 바꾸지 않는 오버레이로 안내를 배치하고 업로드 및 ZIP 안내와 공통 스타일을 사용하는 것을 확인했다.

Chromium, Firefox와 Playwright WebKit에서 이미지 크기 저장을 중단하자 실패 안내가 표시됐다. 같은 이미지의 화면 위치와 저장된 배치 및 메모는 이전 값으로 유지됐다. 다시 조절하자 안내가 사라지고 PNG 및 ZIP에 새 너비가 반영됐다. Chromium의 390×844 터치 화면에서 이미지 크기로 같은 흐름을 확인했고, 데스크톱에서 메모 크기 저장 실패와 재시도도 확인했다.

별도 Chromium 실행에서 IndexedDB 쓰기를 보류한 채 이미지 내보내기와 ZIP 저장을 차례로 눌렀다. 두 조작 모두 저장 완료를 기다렸고, 쓰기를 재개하자 PNG 너비는 여백을 포함해 416px, ZIP의 배치 너비는 352px로 저장됐다.

ESLint, 타입 검사, 운영 빌드, 단위 테스트 65개와 Chromium 브라우저 테스트 43개가 통과했다.

**메모 조절점이 움직인 축만 저장.** 오른쪽 메모의 너비를 320px에서 352px로 늘리자 기존 구현은 ZIP에 기록하는 메모 높이도 72px에서 240px로 덮어썼다. 메모를 아래에 붙일 때 240px가 적용되는 상태였다. 조절점으로 조작하는 너비 또는 높이만 저장 명령에 전달하고, 트랜잭션에서 읽은 다른 치수를 보존한다.

코드 검토에서 미리보기와 저장에 같은 한 축의 변경을 적용하는 것을 확인했다. 화면에서 이미지와 맞닿는 변의 길이는 이미지 치수에서 계산한다. 편집용 ZIP은 기존 너비와 높이 필드를 사용한다.

Chromium, Firefox와 Playwright WebKit에서 메모의 부착 방향을 네 방향으로 차례로 바꾸면서 조절점을 대각선으로 끌었다. 매번 이미지의 화면 위치와 치수가 유지됐고, 저장한 ZIP에서 메모의 조작 대상 치수만 바뀌었다. 새로고침 뒤 ZIP에서도 마지막 방향과 두 치수가 유지됐다. 390×844 Chromium 터치 에뮬레이션에서도 같은 흐름을 확인했다. ESLint, 타입 검사, 운영 빌드, 단위 테스트 65개와 Chromium 브라우저 테스트 44개가 통과했다.

세 데스크톱 엔진과 Chromium 터치 에뮬레이션에서 이 ZIP을 목록으로 돌아가 새 프로젝트로 열고 다시 저장했다. 메모가 위에 붙은 상태로 두 치수가 모두 복원됐다. 데스크톱의 메모는 384×136px, 작은 원본을 사용한 터치 화면의 메모는 152×104px였다. 이미지의 배치 위치와 치수도 복원 전후에 일치했다.

**자르기 안내에서 편집 중인 원본 재사용.** 1,920×1,080px PNG의 배치 높이를 540px로 줄인 뒤 자르기 모드를 다섯 번 켜고 껐다. Chromium에서는 모드를 켤 때마다 원본용 객체 URL을 추가로 만들었다. 이미지와 자르기 안내가 원본 식별자로 같은 디코딩 결과를 공유하도록 변경했다. 코드 검토에서 마지막 사용처가 화면에서 사라지면 이미지의 소스를 해제하고 객체 URL을 폐기하는 것을 확인했다.

변경 후 같은 Chromium 검사에서 모드 전환 중 원본용 객체 URL 추가 생성이 5회에서 0회로 줄었다. Firefox와 Playwright WebKit에서도 추가 생성은 0회였다. 세 브라우저에서 자르기를 켤 때마다 반투명 안내가 표시되고 끌 때 원래 화면으로 돌아왔다. 자르기 모드만 켠 채 저장한 ZIP의 원본 바이트와 프레임 치수가 입력과 일치했으며, 목록으로 돌아오자 추적한 원본용 URL이 모두 해제됐다. ESLint, 타입 검사, 운영 빌드, 단위 테스트 67개와 Chromium 브라우저 테스트 48개가 통과했다.

- **근거와 선행 작업.** 5의 패널에 [이미지 배치](requirements.md#이미지-배치)와 [이미지 설정 입력](elements.md#이미지-설정-입력)의 편집 모드, 왼쪽 위 기준 치수 입력과 임시 자르기 표시를 연결한다.
- **변경 코드와 설계.** `entities/project/model/geometry.ts`와 `crop.ts`에 치수 입력의 순수 계산 함수를 두고, `features/edit-project/ui/image-size.tsx`와 `model/use-placement-editing.ts`는 치수 입력, 세 모드를 고르는 아이콘 그룹과 그룹 라벨 옆 크기 초기화 버튼을 기존 저장 명령에 연결한다. 속성 패널의 치수는 현재 배치값과 원본에서 계산한다. 너비 또는 높이 입력은 왼쪽 위를 고정한다. 비율 유지에서는 현재 비율로 다른 치수를 계산하고, 자유 조절에서는 입력한 축만 바꾼다. 자르기에서는 프레임이 늘어나지 않게 각 축을 제한하고 저장할 원본 영역과 프레임을 함께 계산한다. 늘인 이미지에서 자르기 모드를 선택하면 프레임을 유지하며 원본 비율로 채우고, 조절을 확정하는 시점에만 자른 영역을 저장한다. 조절점 드래그는 `widgets/editor-canvas/model/resize-edge.ts`의 반대쪽 변과 꼭짓점 고정 동작을 유지한다. 모드 선택 UI, 저장된 `keepRatio`와 임시 자르기 모드의 수명을 구분한다. 자르기 안내용 반투명 이미지는 `canvas-asset.tsx`의 표시용 요소로만 그리고 원본과 저장된 자르기 정보는 내보내기에 그대로 사용한다.
- **가이드 적용.** 슬라이스별 책임을 나누고 다른 슬라이스는 하위 계층의 공개 진입점으로 호출한다. 앱과 페이지는 라우트 및 화면을 조립하고 검증, 저장과 재시도는 기능이 맡는다. UI는 직접 쓰는 값과 동작만 받으며 Props 타입에 컴포넌트 이름을 붙인다. `pages`와 `widgets`에는 전달 전용 Props와 화면 영역을 채우는 별도 JSX Props를 두지 않는다. 컴포넌트는 화면 조립, 조작, 기능 상태의 변경 이유에 따라 분리하고 `children` 또는 명시적인 하위 컴포넌트로 조립한다. 컴포넌트와 Hook은 모듈 최상위에서 정의한다. 동일한 상태를 복제하지 않고 파생값은 계산한다. 사용자 명령은 이벤트에서 실행하고 Effect는 외부 연동과 정리에 사용한다. 검증은 공개 입력과 관찰 가능한 화면, 반환값과 저장 결과를 대상으로 하며 테스트 전용 식별자, 내부 호출 순서, 고정 대기를 사용하지 않는다. 배치와 원본 영역의 불변 조건을 엔티티에서 확인하고 기능은 입력의 확정과 취소와 실패를 처리한다. React Aria 입력은 값을 관리하는 기존 방식으로 연결한다. 입력 중의 값으로 저장된 프로젝트를 복제하거나 자르기 안내 상태를 파일 요청에 포함하지 않는다. [프런트엔드 개발 가이드](https://nwlee.com/codes/frontend.md)
- **검증과 완료.** TDD를 적용한다. `tests/geometry.test.ts`와 `tests/crop.test.ts`에 원본 비율과 배치 비율이 다른 이미지, 너비와 높이 입력의 왼쪽 위 유지, 자르기에서 확장 시도, 두 축 중 한 축만 줄어드는 조작, 모드 전환 뒤 원본 영역 유지와 원본 크기 복원 사례를 추가한다. 기대 치수와 원본 영역은 테스트가 준비한 좌표에서 독립적으로 계산한다. 기존 `tests/browser/resize.test.ts`에서 바깥에 놓았을 때의 마지막 치수, 브라우저 취소 뒤 저장본, 재열기와 ZIP 복원을 확인한다. 반투명 안내의 위치와 메모 가림은 화면에서, 안내가 빠진 결과는 실제 다운로드 픽셀로 확인한다.

### 7. 이미지 불투명도와 메모 배경색

**적용 기준 확정.** `불투명도`의 기본값은 100%, 메모 배경색의 기본값은 흰색(`#FFFFFF`)이다. 변경값을 캔버스와 세 형식의 내보내기 미리보기 및 저장 파일에 적용하고 편집용 ZIP에 보존한다. 값이 없는 기존 프로젝트와 ZIP에는 같은 기본값을 적용한다.

JPG 품질과 불투명도는 입력에 임시값을 표시하고 최신 입력에 해당하는 저장 결과만 반영하는 기능을 공유한다. Chromium 데스크톱과 Playwright WebKit의 모바일 크기 화면에서 불투명도 37% 저장을 한 번 실패시켰다. 오류가 표시되고 입력값은 100%로 돌아왔다. 같은 값을 다시 입력하자 새로고침 뒤에도 캔버스에 37%에 해당하는 알파가 표시됐다. Chromium의 JPG 품질 테스트에서는 실패 직후 다운로드가 이전 파일과 같고 재시도 후에는 바뀌는 것을 확인했다.

메모 배경색의 저장 결과는 요청별로 구분한다. Chromium 운영 빌드에서 파란색, 주황색, 파란색 순으로 저장을 요청하고 IndexedDB에서 첫 요청을 실패시켰다. 변경 전에는 마지막 파란색이 저장된 뒤에도 오류가 표시됐다. 변경 후에는 마지막 저장이 성공하면 오류가 표시되지 않았다. 마지막 요청에 실패를 유도했을 때는 오류가 표시됐으며, 선택기를 닫으면 이미 저장된 주황색을 확인할 수 있었다. 같은 파란색을 다시 저장하자 오류가 사라지고 파란색이 표시됐다.

**변경 전 모델 검증.** `tests/appearance.test.ts`의 테스트 네 건을 실행했다. 새 레코드와 기존 레코드에서 기본 불투명도와 메모 배경색이 합성 요청에 포함되지 않았다. 불투명도 0%와 설정한 메모 배경색도 합성 요청에 빠졌고, 모델 검증은 유효하지 않은 불투명도 값을 거부하지 않았다.

편집용 ZIP 테스트 세 건은 불투명도 직렬화, 값이 없는 ZIP의 복원 기본값, 유효하지 않은 값 거부에서 실패했다. 속성 패널 테스트 세 건은 색상 버튼이나 불투명도 입력을 찾는 단계에서 실패했다. 데스크톱과 모바일 내보내기 테스트도 불투명도 입력을 찾지 못했다. 세 형식의 미리보기와 파일 픽셀은 설정 입력을 연결한 뒤 대조한다.

**저장 모델과 ZIP 검증.** 새 레코드에는 기본값을 기록한다. 이전 ZIP의 두 필드가 생략된 상태는 읽고 다시 저장할 때 보존하며 합성에서 100%와 흰색을 적용한다. 저장한 불투명도와 숨긴 메모의 배경색을 복원하고 원본 바이트를 유지하는 검사를 포함해 단위 테스트 74개와 타입 검사가 통과했다. 속성 패널과 내보내기의 브라우저 검증은 입력을 연결한 뒤 진행한다.

**합성 함수 검증.** Chromium에서 공통 합성 함수에 불투명도 40%인 이미지와 파란색 메모를 전달했다. 전체 너비와 이미지가 일부 잘리는 너비에서 PNG, SVG, JPG의 미리보기와 저장용 이미지를 생성했다. 12개 결과의 이미지와 메모, 원본의 투명 영역과 바깥 여백 픽셀을 확인했다. PNG와 SVG는 투명 영역을 유지했고 JPG는 흰색 위에 합성했다.

**운영 화면과 파일 검증.** 편집 화면에서 불투명도와 메모 배경색을 설정한 뒤 Chromium 데스크톱의 전체 및 선택 영역 내보내기와 390×844 터치 화면의 바텀 시트를 확인했다. PNG, SVG, JPG의 미리보기와 다운로드에서 이미지 픽셀, 메모 색, 원본의 투명 영역과 여백을 대조했다. 메모를 숨긴 뒤 미리보기와 PNG에서 메모 영역이 빠지는 것도 확인했다. 내려받은 편집용 ZIP을 새 프로젝트로 불러오자 불투명도 40%, 숨김 상태와 파란색 배경이 복원됐으며 ZIP에 든 원본 이미지 바이트가 업로드 파일과 일치했다.

**색상 선택기 검증 완료.** 1,440×460과 320×480 화면에서 색상 선택기가 버튼을 가리던 문제를 수정했다. 높이가 512px 이하이면 색조와 색상 코드 입력을 가로로 배치한다. Chromium, Firefox와 Playwright WebKit에서 1,440×1,450, 1,440×460, 320×480 화면의 색상 조작과 Escape로 닫은 뒤 포커스 복귀를 확인했다. 세 브라우저에서 팝오버는 높이 460px 데스크톱에서 버튼 위로 열렸고, 나머지 두 화면에서는 버튼 아래에서 화면 안에 들어왔다. Chromium에서는 흰색에서 색조를 바꾼 뒤 채도와 명도를 조작해 파란색을 고를 수 있었다.

코드 검토에서 불투명도와 배경색이 IndexedDB 트랜잭션으로 저장되며, 이전 ZIP의 선택 필드와 원본 이미지 바이트가 보존되는 것을 확인했다. 미리보기와 저장 파일은 공통 합성을 사용한다. SVG는 원본을 그대로 포함하는 경로와 일부 영역을 PNG로 포함하는 경로에서 각각 알파를 한 번 적용한다. 카드 이미지는 불투명도를 0%로 설정해도 식별할 수 있다.

**7단계 완료.** ESLint, 타입 검사, 단위 테스트 74개, 운영 빌드와 Chromium 브라우저 테스트 58개가 통과했다. 운영 빌드에는 기존 번들 크기 경고가 남았다.

**색상 선택기 배치와 초점 확인.** 운영 빌드의 실제 이미지 속성 패널에 현재 메모 색을 읽는 임시 React Aria `ColorPicker`와 `Popover`를 연결했다. Chromium, Firefox와 Playwright WebKit에서 1,440×1,450px 창은 선택기를 색상 버튼 아래에, 1,440×460px 창과 320×480px 화면은 위에 표시했다. 1,440×900px 창에서도 색상 값을 조작할 수 있었다. 선택기는 스크롤되는 속성 패널 바깥에 표시되고, Escape로 닫으면 패널이 열린 채 색상 버튼으로 초점이 돌아왔다. 브라우저별 네 화면 조건에서 총 12개 검사를 통과했다.

검증한 React Aria 1.22.1의 팝오버에는 `--available-width` 값이 없어 처음에는 내용에 따라 선택기 폭이 달라졌다. 화면 너비로 폭을 제한하자 320px 화면의 세 브라우저에서 선택기 폭은 272px였으며, 입력란은 화면 안에서 포인터로 조작할 수 있었다. 실제 편집값을 연결한 뒤 색상 변경, 새로고침과 내보내기 결과를 검증한다.

- **근거와 실행 순서.** [이미지 설정 입력](elements.md#이미지-설정-입력)의 불투명도 입력과 [메모 설정 입력](elements.md#메모-설정-입력)의 배경색 선택기를 편집 모델에 연결한다. 편집 화면과 로컬 저장을 확인한 뒤 [이미지 파일로 저장](requirements.md#이미지-파일로-저장)의 공통 합성과 [편집용 파일로 저장](requirements.md#편집용-파일로-저장)의 ZIP 입출력을 연결한다.
- **변경 코드와 설계.** `widgets/editor-canvas/ui/inspector.tsx`를 통해 기능의 입력을 배치한다. `불투명도`에는 기존 수치 입력과 레이블을 재사용한다. 메모 배경색은 레이블과 현재 색상 견본을 표시한다. 색상 버튼을 누르면 속성 패널에서 사용할 `features/edit-project/ui/memo-background-color.tsx`의 React Aria `ColorPicker`를 연다. `DialogTrigger`, `Popover`, `Dialog`를 조합하고 색상 버튼을 기준으로 선택기를 배치한다.
- **선택기 배치.** 아래쪽을 기본 위치로 두고 화면 하단 공간이 부족하면 위쪽을 사용한다. 화면 가장자리에서 가로 위치와 선택기 크기를 조정한다. 속성 패널 내부에 고정 좌표로 표시할 경우 패널의 스크롤 영역에서 잘릴 수 있으므로, 기존 공용 `choice.tsx`와 같은 React Aria 오버레이 방식을 사용한다. 닫으면 속성 패널을 유지하고 색상 버튼으로 포커스를 돌려보낸다.
- **화면 반영과 로컬 저장.** `widgets/editor-canvas/ui/canvas-asset.tsx`에서 이미지 불투명도를 이미지에만 적용하고 메모 배경색을 별도로 그린다. 이미지의 불투명도 100%에서는 원본 이미지의 투명 영역을 그대로 표시한다. `entities/project/model/records.ts`와 검증 모델에 값을 정의하고 `app/composition/storage/placement-storage.ts` 및 `memo-storage.ts`에서 해당 속성을 각각 저장한다.
- **이미지 합성과 편집용 ZIP.** `features/export-image/model/request.ts`와 `render.ts`에서 저장한 불투명도와 표시 중인 메모의 배경색을 미리보기와 저장 이미지에 공통으로 적용한다. PNG와 SVG에는 합성된 투명도를 보존하고 JPG는 흰색 배경 위에 합성한다. `features/project-archive/model/manifest.ts`, `parse-manifest.ts`와 `restore-document.ts`에서 원본 바이트와 별도로 두 설정값을 저장하고 복원한다. 숨긴 메모의 배경색도 ZIP에 남기며, 이전 프로젝트와 ZIP에서 누락된 값에는 기본값을 적용한다.
- **가이드 적용.** 슬라이스별 책임을 나누고 다른 슬라이스는 하위 계층의 공개 진입점으로 호출한다. 앱과 페이지는 라우트 및 화면을 조립하고 검증, 저장과 재시도는 기능이 맡는다. UI는 직접 쓰는 값과 동작만 받으며 Props 타입에 컴포넌트 이름을 붙인다. `pages`와 `widgets`에는 전달 전용 Props와 화면 영역을 채우는 별도 JSX Props를 두지 않는다. 컴포넌트는 화면 조립, 조작, 기능 상태의 변경 이유에 따라 분리하고 `children` 또는 명시적인 하위 컴포넌트로 조립한다. 컴포넌트와 Hook은 모듈 최상위에서 정의한다. 동일한 상태를 복제하지 않고 파생값은 계산한다. 사용자 명령은 이벤트에서 실행하고 Effect는 외부 연동과 정리에 사용한다. 검증은 공개 입력과 관찰 가능한 화면, 반환값과 저장 결과를 대상으로 하며 테스트 전용 식별자, 내부 호출 순서, 고정 대기를 사용하지 않는다. 편집 값과 임시 자르기 안내의 표시 상태를 구별한다. 선택기 표시를 위해 저장된 값을 별도 폼이나 Context에 복제하지 않는다. 브라우저 저장소와 ZIP 처리기는 운영 Provider의 기존 역할을 사용한다. [프런트엔드 개발 가이드](https://nwlee.com/codes/frontend.md)
- **값과 ZIP의 TDD.** `tests/appearance.test.ts`에서 새 객체와 값이 없는 기존 객체의 기본값, 불투명도의 최솟값과 최댓값 및 유효하지 않은 입력을 검사한다. `tests/hidden-memo.test.ts`의 ZIP 검증에 비기본 불투명도와 숨긴 메모 배경색의 직렬화 및 복원, 값이 없는 기존 ZIP의 기본값, 원본 바이트 보존을 추가한다.
- **선택기 브라우저 TDD.** `tests/browser/inspector.test.ts`에서 메모 배경색 버튼의 접근 가능한 이름과 초기 색상을 확인한다. 데스크톱의 짧은 창과 320px 너비의 모바일 화면에서 선택기를 열어 입력 위치를 확인한다. Escape로 닫은 뒤 속성 패널이 열린 채 버튼으로 초점이 돌아오는지 검사한다. 비기본 불투명도와 메모 배경색을 설정하면 선택한 객체와 견본에 반영되고, 새로고침과 편집용 ZIP 복원 뒤에도 같은 값이 표시되는지 확인한다.
- **합성 브라우저 TDD.** `tests/browser/export.test.ts`에서 투명 영역이 있는 원본에 비기본 불투명도를 적용하고 메모 배경색을 바꾼다. 데스크톱 전체 및 선택 영역의 미리보기와 PNG, SVG 및 JPG 저장본을 확인한다. PNG와 SVG의 투명 영역 및 이미지 알파, JPG의 흰색 배경과 합성색, 메모 배경색을 검증한다. 메모를 숨긴 상태로 생성한 이미지에서 해당 배경이 빠지는지 확인한다. `tests/browser/mobile-export.test.ts`로 바텀 시트에서 같은 문서의 미리보기와 저장 파일을 검증한다.

### 8. 데스크톱 내보내기 Offcanvas와 전체 화면

**변경 전 확인.** 너비 1,440px의 운영 빌드에서는 내보내기 패널을 열면 캔버스가 1,008px로 줄었다. 미리보기에 범위 조절점 여덟 개가 바로 표시됐다. PNG에서는 품질 입력이 없고 JPG의 최솟값은 1이었다.

**데스크톱 내보내기 완료.** 너비 조절의 방향과 한도, 적용된 범위와 전체 화면 초안, 편집 내용이 바뀔 때의 범위 재설정, JPG의 품질 범위와 PNG 및 SVG의 고정 품질을 검증했다. 변경 전 모델 모듈이 없었고 브라우저에는 내보내기 대화상자가 없어 새 테스트가 실패했다. 구현 후 단위 테스트 65개, Chromium 브라우저 테스트 10개, ESLint, 타입 검사와 운영 빌드가 통과했다.

코드 검토에서 확대된 미리보기를 끌 때 범위 편집이 함께 열리고, 패널 퇴장 후 포커스가 본문에 남는 문제를 확인했다. 끌기와 클릭을 구분하고 패널이 화면에서 제거된 뒤 호출 버튼에 포커스를 돌려준다. Chromium에서 패널 너비를 432px에서 540px로 늘려도 캔버스는 1,440px을 유지했다. 너비 조절을 취소하면 시작 너비로 돌아갔다. Escape로 전체 화면과 패널을 차례로 닫고 각 호출 버튼에 포커스가 돌아오는 것을 확인했다. 시스템의 동작 줄이기 설정에서는 패널 퇴장 애니메이션을 생략했다.

운영 빌드에서 125% 미리보기의 범위 조절점을 끌어 미리보기 바깥에서 놓아도 시점과 배율, 마지막 범위가 유지됐다. 적용 전후 실제 PNG가 184×226px, 1,775바이트에서 156×18px, 208바이트로 바뀌었고 미리보기 치수와 일치했다. 한도를 넘긴 배치도 범위를 줄인 뒤 740×740px PNG로 저장됐다. 긴 메모에는 잘림 안내가 표시됐다. 브라우저에서 운영 Worker의 JPG 응답을 보류한 뒤 SVG 생성이 완료된 상태에서 전달해도 다운로드는 선택한 SVG를 유지했다.

범위의 오른쪽 아래 조절점을 안으로 끌고 적용하면 패널에 표시된 출력 너비와 높이가 모두 줄어드는지 검증한다. 범위 편집을 적용하거나 취소한 뒤에는 범위 편집 버튼에, Offcanvas나 모바일 바텀 시트를 닫은 뒤에는 편집기의 내보내기 버튼에 포커스가 돌아오는지 확인한다. 운영 빌드에서 데스크톱과 모바일 내보내기 Chromium 테스트 25개가 통과했다.

- **근거와 선행 작업.** 5와 6의 편집 조작에 [내보내기 Offcanvas와 출력 범위 조절](elements.md#내보내기-offcanvas와-출력-범위-조절)과 [이미지 파일로 저장](requirements.md#이미지-파일로-저장)을 적용한다. 캔버스를 유지한 채 오른쪽 가장자리에서 내보내기 패널을 열고 왼쪽 조절선으로 너비를 바꾼다.
- **패널 조립과 디자인 패턴.** `features/export-image/ui/image-export.tsx`에 형식, 품질, 파일 정보, 오류와 저장 UI를 공유하는 콘텐츠를 둔다. `ui/export-panel.tsx`와 Offcanvas 스타일에서 오른쪽 진입과 퇴장, 화면 위 레이어와 너비를 구성한다. 기존 편집기 그리드에서 내보내기 패널에 별도 열을 배정하는 규칙을 제거한다. Offcanvas는 화면 가장자리에서 열리는 오버레이이며 배경 상호작용은 모달 정책으로 결정한다. 내보내기 중 캔버스를 뒤에 계속 표시하고 입력을 패널 안으로 제한하는 모달 구성을 구현안으로 선택한다. React Aria의 `ModalOverlay`, `Modal`, `Dialog`가 초점 관리와 배경 입력 차단을 맡는다. 대화상자 이름은 표시된 제목에 연결하며 닫기 버튼과 Escape를 닫기 동작으로 사용한다. CSS 진입과 퇴장 효과는 `prefers-reduced-motion`을 따른다.
- **너비와 입력.** 왼쪽 조절선은 현재 너비와 허용 범위를 전달하는 키보드 접근 가능한 세로 구분선으로 구성한다. 포인터를 캡처해 핸들 밖에서도 조절을 이어가고 취소되면 시작 너비를 복원한다. 왼쪽 방향키는 패널을 넓히고 오른쪽 방향키는 줄인다. CSS로 설정한 기본 너비와 최소 사용 너비, 현재 뷰포트의 가용 너비를 계산에 사용한다. 드래그와 키보드는 같은 너비 제한 계산을 사용하며 너비 변경은 캔버스 시점과 출력 사각형에 반영하지 않는다.
- **전체 화면과 출력 상태.** `export-preview.tsx`의 확대와 이동을 재사용한다. Offcanvas 미리보기에는 적용된 사각형의 합성본을 표시한다. 미리보기 열기 버튼으로 전체 화면을 열면 전체 소스 이미지와 여덟 조절점을 표시한다. 전체 화면 대화상자를 여는 동안 패널과 출력 설정을 유지한다. 취소 또는 Escape는 범위 초안을 버리고, 적용은 초안을 반영한다. 둘 다 패널의 미리보기 열기 버튼으로 초점을 돌려보낸다. 패널을 닫으면 편집기의 내보내기 버튼으로 돌아간다.
- **합성 요청.** `model/resize-selection.ts`, `request.ts`와 `use-preview.ts`를 재사용한다. 저장 완료를 기다리는 프로젝트 리비전과 이미지와 메모의 실제 변경을 판별하는 기준을 구분한다. 제목, 선택과 편집 캔버스 시점만 바뀌면 범위와 미리보기 배율을 유지한다. 이미지 또는 메모가 바뀌면 상하좌우 32px 기본 범위와 100% 미리보기 배율을 적용한다. 범위 초기화 버튼은 배율을 유지한다. 새 합성 전에는 직전 미리보기를 표시하고 저장은 현재 설정으로 생성한 파일이 준비되면 허용한다.
- **불투명도와 메모 배경색.** 7단계의 공통 합성을 사용한다. 이미지 불투명도 또는 메모 배경색 변경을 문서 변경으로 감지하고, 전체와 선택 영역의 미리보기 및 저장본을 7단계 합성 테스트에서 검증한다.
- **형식별 품질과 착수 기준.** 두 기기의 [내보내기 설정과 저장](elements.md#내보내기-설정과-저장)에 따라 PNG와 SVG에서 품질 100을 표시하고 입력을 비활성화한다. [이미지 파일로 저장](requirements.md#이미지-파일로-저장)에 따라 PNG와 SVG 인코딩에는 JPG 품질을 적용하지 않는다.
- `image-export.tsx`에 편집할 JPG 품질만 상태로 저장한다. 두 기기가 같은 `PercentSlider`를 사용하고 선택한 형식에서 표시 값과 `isDisabled`를 계산한다. PNG와 SVG에서는 100을 표시한 채 입력을 비활성화한다. JPG로 돌아오면 세션의 JPG 값으로 입력을 활성화한다. `model/export-quality.ts`에서는 JPG의 0~100을 0~1로 정규화한다. 공통 요청 형식에서 PNG와 SVG는 기본값 1을 사용한다. `render.ts`에서 품질값을 JPG 인코딩에 적용한다. 이미지별 JPG 품질은 합성 이미지 전체의 품질과 독립적으로 유지한다.
- **가이드 적용.** 슬라이스별 책임을 나누고 다른 슬라이스는 하위 계층의 공개 진입점으로 호출한다. 앱과 페이지는 라우트 및 화면을 조립하고 검증, 저장과 재시도는 기능이 맡는다. UI는 직접 쓰는 값과 동작만 받으며 Props 타입에 컴포넌트 이름을 붙인다. `pages`와 `widgets`에는 전달 전용 Props와 화면 영역을 채우는 별도 JSX Props를 두지 않는다. 컴포넌트는 화면 조립, 조작, 기능 상태의 변경 이유에 따라 분리하고 `children` 또는 명시적인 하위 컴포넌트로 조립한다. 컴포넌트와 Hook은 모듈 최상위에서 정의한다. 동일한 상태를 복제하지 않고 파생값은 계산한다. 사용자 명령은 이벤트에서 실행하고 Effect는 외부 연동과 정리에 사용한다. 검증은 공개 입력과 관찰 가능한 화면, 반환값과 저장 결과를 대상으로 하며 테스트 전용 식별자, 내부 호출 순서, 고정 대기를 사용하지 않는다. 패널과 대화상자는 기존 콘텐츠를 `children`으로 조합하고 앱의 편집 세션은 계속 유지한다. 너비와 출력 범위는 별도의 UI 상태로 관리한다. Worker 응답과 이미지 URL은 요청 및 화면 수명에 맞춰 취소하거나 해제한다. [프런트엔드 개발 가이드](https://nwlee.com/codes/frontend.md)
- **TDD와 완료.** `tests/export-selection.test.ts`에 기존 적용값이 있는 상태의 적용, 취소, 범위 초기화, 제목만 바꾼 경우와 실제 이미지 또는 메모 변경의 결과를 먼저 추가한다. 너비 계산은 `tests/export-panel-width.test.ts`에서 왼쪽 및 오른쪽 이동, 최소와 최대, 창 축소를 검증한다. `tests/browser/export.test.ts`에서 오른쪽 오버레이, 실제 마우스 및 키보드 너비 변경, 두 단계의 초점 복귀와 조절점 위치를 확인한다.
- **품질 TDD.** `tests/export-request.test.ts`에서 실제 요청 생성 함수로 JPG 0과 100이 각각 0과 1이 되는지, 이전 JPG 값이 PNG와 SVG의 요청 품질을 바꾸지 않는지 검증한다. `tests/browser/export.test.ts`에서 JPG 품질을 37로 설정한 뒤 PNG와 SVG를 각각 선택해 값이 100이고 입력이 비활성인지 확인한다. 키보드나 포인터로 값을 바꿀 수 없는지 검사한다. JPG로 돌아가면 37이 다시 표시되고 0과 100을 선택할 수 있어야 한다.
- 브라우저 검증에서는 미리보기 밖에서 포인터를 놓아도 마지막 초안이 유지되는지, 범위 조절점을 드래그하는 동안 시점과 배율이 고정되는지 확인한다. 적용 전후 미리보기와 다운로드의 내용, 치수와 용량을 대조한다. 한도 초과 후 저장 가능 상태 복귀와 메모 잘림 경고를 검사한다. 늦은 합성 응답은 브라우저에서 운영 Worker의 응답 전달 순서를 바꿔 재현한다. 간격, 정렬과 전환 표현은 렌더링된 화면에서 확인한다.

### 9. 모바일 내보내기 바텀 시트

이 절의 배치와 검증 기록은 당시의 화면 기준을 따른다. 최신 본문 스크롤과 간격은 [12단계의 모바일 확인](#기기별-내보내기와-파일-상태)을 적용한다.

**변경 전 확인.** 320×480과 390×844에서 내보내기를 열어도 편집 주소는 유지됐다. JPG를 고르면 설정 본문을 스크롤해야 했고 범위 조절점 여덟 개가 표시됐다. 844×390 터치 화면에서는 너비 기준으로 데스크톱 배치가 적용됐다. 세로 화면 두 크기와 짧은 가로 화면에서 바텀 시트 배치를 확인한다.

**브라우저 테스트 추가.** 320×480과 390×844에서 같은 편집 주소에 내보내기 대화상자가 열리는지, 844×390 터치 화면에서 형식과 저장 조작을 스크롤 없이 사용할 수 있는지, JPG와 PNG 및 SVG를 바꿀 때 품질 입력이 어떻게 달라지는지 검증한다. 기존 운영 빌드에서는 두 세로 화면에 대화상자가 없었고, 짧은 가로 화면에서 파일 형식이 뷰포트 바깥에 표시돼 네 사례 모두 실패했다.

**모바일 바텀 시트 완료.** 운영 빌드에서 320×480, 390×844와 844×390 터치 화면에 같은 편집 주소로 시트를 열고 세 형식의 품질, 미리보기, 해상도와 예상 용량, 저장을 스크롤 없이 조작했다. 확대된 미리보기를 손가락으로 옮기기 전후에 받은 PNG의 바이트가 같았다. 메모 입력 직후의 파일에 편집이 반영됐고 저장에 실패하면 입력을 보존한 채 다시 시도할 수 있었다. 다른 탭의 이미지 너비 변경이 적용되자 출력 범위와 배율이 갱신됐다. 시트를 닫으면 선택과 시점이 유지되고 포커스가 내보내기 버튼으로 돌아왔다.

코드와 실제 화면을 검토하면서 미리보기가 공간을 받지 못하고 긴 파일명이 형식 버튼까지 덮는 문제를 확인했다. 짧은 가로 화면에서는 설정과 미리보기를 두 열에 배치했다. 짧은 세로 화면에는 형식 레이블을 버튼과 같은 줄에 두고 파일명을 한 줄로 제한했다. 전체 파일명 값은 화면 읽기와 저장에 사용한다. 미리보기의 여백은 배정된 높이에 맞춰 줄인다. 긴 제목이 있는 ZIP을 불러온 320×480에서 JPG 미리보기 높이는 약 68px이었고 해상도와 예상 용량이 같은 줄에 있었다. 세 화면에서 용량 계산 중과 출력 한도 초과에는 저장을 사용할 수 없었다.

바텀 시트의 접근 가능한 이름을 화면 제목에 연결했다. 정상 출력에는 같은 Worker 결과를 미리보기와 저장에서 사용하고, 저장할 수 없는 크기에서 미리보기가 필요하면 축소용 요청을 사용한다. 이전 모바일 설정의 내부 스크롤과 범위 편집 연결은 제거했다. 단위 테스트 65개, Chromium 브라우저 테스트 19개, ESLint, 타입 검사와 운영 빌드가 통과했다.

- **근거와 선행 작업.** [이미지 내보내기 바텀 시트](elements.md#이미지-내보내기-바텀-시트)에 따라 편집 화면에서 바텀 시트를 열고 스크롤 없이 조작할 수 있게 배치한다. 미리보기는 시트에 남은 높이를 사용한다. 기본 출력 사각형, 파일 정보, 한도, 미리보기 배율과 저장 규칙은 [이미지 파일로 저장](requirements.md#이미지-파일로-저장)을 적용한다. 8의 공통 출력 콘텐츠와 Worker 연결이 필요하다.
- **시트 조립과 디자인 패턴.** `widgets/editor-canvas/ui/editor.tsx`에서 하단 내보내기 버튼으로 그 편집 화면의 공용 내보내기 대화상자를 바텀 시트로 연다. URL과 편집기 마운트를 유지한다. 입력을 시트 안으로 제한하는 모달 구성을 구현안으로 선택한다. 설치된 React Aria `Sheet`는 자체 스크롤로 스와이프와 위치 전환을 처리한다. 현재 요구에 맞춰 `ModalOverlay`, `Modal`, `Dialog`로 아래쪽 배치와 진입을 구성한다. 시트의 이름은 표시된 제목에 연결한다. 닫기 버튼이나 Escape로 닫으면 기존 캔버스 선택과 시점을 유지하고 하단 내보내기 버튼으로 초점을 돌려보낸다.
- **열기와 저장.** `editor.tsx`의 `readReadyRevision`과 `model/use-export-session.ts`를 재사용해 메모 저장을 완료하고 저장된 문서가 반영된 후 시트를 연다. 실패하면 편집 화면에서 기존 실패 안내를 표시하고 편집 상태를 유지한다. 시트는 이미지와 보이는 메모를 감싸는 상하좌우 32px 기본 사각형을 사용한다. 형식 선택과 품질 입력은 8의 공통 UI를 재사용한다. JPG에서는 0~100을 조절하고 PNG와 SVG에서는 100을 표시한 채 입력을 비활성화한다. 데스크톱 범위 초안과 조절점은 시트에 연결하지 않는다. 한도를 넘으면 저장을 비활성화하고 편집 캔버스에서 배치를 조정하도록 안내한다. 8의 이미지와 메모 변경 판별을 재사용한다. 변경된 문서가 반영되면 기본 출력 사각형을 다시 계산하고 미리보기 배율을 100%로 되돌린다.
- **스크롤 없는 배치.** `ui/export-preview.css`와 시트 스타일에서 제목, 형식, 품질 행, 파일 정보와 저장 조작에 필요한 높이를 먼저 확보한다. 품질 행의 높이는 입력이 비활성일 때도 확보한다. 미리보기에는 그리드의 `minmax(0, 1fr)` 행으로 나머지 높이를 할당하고 이미지 비율을 유지해 맞춘다. 파일명 아래 한 줄에 해상도와 예상 용량을 둔다. 동적 뷰포트 높이와 화면 가장자리의 안전 영역을 반영하고 기존 설정 영역의 `overflow-y: auto`와 고정 미리보기 높이를 교체한다.
- 시트와 배경의 스크롤 위치는 유지한다. 배율을 올린 미리보기 내부에서는 손가락이나 방향키로 시점을 이동할 수 있다. 이 조작으로 시트가 밀리거나 이미지 파일의 치수, 용량 또는 내용이 바뀌지 않아야 한다. 작은 화면에서는 미리보기 높이와 여백부터 조정한다. 실제 화면에서 조작 요소가 들어오지 않으면 접근 가능한 대체 배치가 확정될 때까지 그 화면 조건의 완료 판정을 보류한다.
- **가이드 적용.** 슬라이스별 책임을 나누고 다른 슬라이스는 하위 계층의 공개 진입점으로 호출한다. 앱과 페이지는 라우트 및 화면을 조립하고 검증, 저장과 재시도는 기능이 맡는다. UI는 직접 쓰는 값과 동작만 받으며 Props 타입에 컴포넌트 이름을 붙인다. `pages`와 `widgets`에는 전달 전용 Props와 화면 영역을 채우는 별도 JSX Props를 두지 않는다. 컴포넌트는 화면 조립, 조작, 기능 상태의 변경 이유에 따라 분리하고 `children` 또는 명시적인 하위 컴포넌트로 조립한다. 컴포넌트와 Hook은 모듈 최상위에서 정의한다. 동일한 상태를 복제하지 않고 파생값은 계산한다. 사용자 명령은 이벤트에서 실행하고 Effect는 외부 연동과 정리에 사용한다. 검증은 공개 입력과 관찰 가능한 화면, 반환값과 저장 결과를 대상으로 하며 테스트 전용 식별자, 내부 호출 순서, 고정 대기를 사용하지 않는다. 공통 형식과 품질, 파일 정보와 저장 조작을 시트에 합성한다. 편집 상태와 문서는 기존 편집 세션을 사용하고 시트 높이나 미리보기 배율을 합성 입력에 복제하지 않는다. 열기와 닫기는 사용자 이벤트로 처리한다. [프런트엔드 개발 가이드](https://nwlee.com/codes/frontend.md)
- **TDD와 완료.** `tests/browser/mobile-export.test.ts`에서 편집 주소를 유지한 채 시트 열기, 메모 입력 직후 최신 저장본 다운로드, 닫은 뒤 기존 선택과 시점 및 버튼 초점 복귀를 검증한다. 저장 실패는 테스트에서 저장 의존성의 응답을 제어해 재현한다. 편집기의 입력이 남고 시트가 열리지 않으며 재시도 후 열 수 있는지 확인한다. 정상 저장은 실제 IndexedDB와 Worker를 사용한다. 다른 탭에서 이미지 배치나 메모 본문을 실제로 변경하면 열린 시트에서 기본 출력 사각형을 다시 계산하고 미리보기 배율을 100%로 되돌리는지 확인한다.
- **모바일 품질 TDD.** 같은 `tests/browser/mobile-export.test.ts`에서 JPG 품질을 37로 바꾼 뒤 PNG와 SVG를 차례로 선택한다. 두 형식에서 품질 행이 보이고 값이 100이며 터치나 키보드로 바꿀 수 없는지 확인한다. JPG로 돌아가면 37과 조절 기능이 복원되고 0과 100도 선택할 수 있어야 한다.
- **불투명도와 메모 배경색.** 7단계의 공통 합성으로 미리보기와 파일을 생성한다. 속성 패널에서 비기본값을 설정한 뒤 바텀 시트를 열고 미리보기와 저장 파일에 같은 값이 반영되는지 검증한다.
- 320×480, 390×844와 가로로 놓은 짧은 모바일 화면에서 긴 파일명, 세 형식의 품질 행, 용량 계산 중과 한도 초과를 확인한다. 시트와 문서가 스크롤되지 않고 모든 설정과 저장 버튼에 접근할 수 있는지 검사한다. 품질 입력 상태가 바뀌어도 미리보기가 배정된 높이에 들어가는지 확인한다. 확대된 미리보기를 움직여도 시트 위치와 저장한 파일의 치수 및 바이트 수가 유지되는지 대조한다. 간격과 시각적 잘림은 브라우저에서 확인한다.

### 10. 화면 통합과 배포 전 재검증

**화면 조립 변경 전 확인.** 캔버스 작업 영역이 캔버스 객체에 전달하기만 하는 저장 및 상세 패널 명령과, 상세 패널이 하위 설정에 전달하기만 하는 편집 명령을 확인했다. 편집기 안에서 같은 선택을 공유하는 컴포넌트가 해당 명령을 직접 사용하도록 조립을 정리한다.

Chromium 1,440×900 운영 화면에서 1,920×1,080 이미지 열 장과 메모 열 개를 담은 160,369바이트 ZIP을 사용했다. 두 실행의 첫 이미지 표시 시간은 116~117ms였다. 화면 이동과 확대 조작에서 프레임 간격의 중앙값은 16.7ms, 95백분위는 16.7~16.8ms였다. PNG 다운로드까지 303ms가 걸렸으며 두 파일의 치수는 9,920×2,408px이고 크기는 462,586바이트였다. 다시 저장한 ZIP에 같은 이미지와 메모가 각각 열 개 있는지 확인했다.

**화면 조립과 운영 빌드 검증.** 캔버스 객체와 속성 패널의 설정이 편집기에서 공유하는 선택과 편집 명령을 직접 사용하도록 연결했다. 코드 검토에서 캔버스 단계와 속성 패널의 전달 전용 Props를 제거했고, 작업 영역의 DOM 순서, 선택 조건, 저장 실패 처리와 포커스 호출은 유지했다. 새 컨텍스트 범위는 편집기 내부로 제한했다.

Chromium, Firefox와 Playwright WebKit의 1,440×900 데스크톱 및 390×844 터치 화면에서 목록의 프로젝트 생성, 객체 선택, 너비와 메모 색 저장, 내보내기, 포커스 복귀와 ZIP을 통한 새 프로젝트 복원을 확인했다. 데스크톱에서는 출력 범위를 조절하고 미리보기와 다운로드의 PNG 너비가 일치하는지 확인했다. ESLint, 타입 검사, 단위 테스트 74개, 운영 빌드와 Chromium 브라우저 테스트 61개가 통과했다. 빌드는 기존 번들 크기 경고를 보고했다.

같은 1080p 문서로 변경 후 두 번 측정했다. 첫 이미지 표시까지 115~119ms, 화면 이동과 확대의 프레임 간격 중앙값은 16.7ms, 95백분위는 16.8ms였다. PNG 다운로드는 304~305ms였고 출력 치수와 바이트 수는 변경 전과 같았다. 다시 저장한 ZIP에 이미지와 메모가 각각 열 개 남았다.

**현재 운영 빌드의 Safari 확인.** macOS Safari 26.6.2 일반 창에서 기존 테스트 프로젝트의 편집 주소를 새로고침했다. Offcanvas는 PNG 224×236px와 예상 용량 2,090바이트를 표시했다. 전체 화면 범위 편집에서 조절점 여덟 개를 확인했다. Escape를 한 번 누르면 범위 편집 버튼으로, 한 번 더 누르면 편집기의 내보내기 버튼으로 포커스가 돌아왔다. 물리 터치패드 입력과 개선 화면의 사용자 검토는 남아 있다.

**데스크톱 부분 검증.** Firefox 157과 Playwright WebKit 27.2에서 1,440×900 운영 빌드를 열었다. 두 브라우저에서 125% 미리보기의 조절점을 끌어 바깥에서 놓아도 시점과 마지막 범위가 유지됐다. 적용 전후 다운로드한 PNG의 치수는 184×226px에서 156×19px로 바뀌었고 각 미리보기의 치수와 일치했다. 이 검증은 브라우저 자동화로 수행했다.

macOS Safari 26.6.2의 일반 창에 PNG를 추가한 뒤 패널에서 304×296px 미리보기, 예상 용량과 PNG의 비활성 품질 조절을 확인했다. 전체 화면에는 범위 조절점 여덟 개가 표시됐다. Escape를 눌렀을 때 먼저 패널의 범위 편집 버튼으로, 한 번 더 눌렀을 때 편집기의 내보내기 버튼으로 포커스가 돌아갔다.

범위 초기화가 표시되지 않는 상태에서 취소와 적용이 왼쪽에 배치되는 문제를 1,280×720 화면에서 확인했다. 조작 버튼 묶음의 그리드 열을 지정해 초기화 아이콘의 표시 여부와 관계없이 두 버튼을 오른쪽 위에 둔다. Chromium, Firefox와 Playwright WebKit에서 적용 버튼의 오른쪽 변이 미리보기의 오른쪽 변과 일치했다.

Chromium 156의 1,440×900 운영 빌드에서 1,920×1,080 PNG 열 장과 메모 열 개를 담은 편집용 ZIP을 불러왔다. 두 번의 실행에서 새로고침부터 첫 이미지 확인까지 117~127ms였다. 실행마다 시점 이동과 확대, 축소를 여덟 번씩 수행해 프레임 간격 135개를 기록했다. 두 실행 모두 중앙값과 95백분위는 16.7ms였다. 내보내기 버튼을 누른 뒤 9,920×2,432px PNG 다운로드까지 956~974ms였고 파일은 각각 20,169,788바이트였다. 다시 저장한 편집용 ZIP의 메모 열 개와 이미지별 시각을 원래 값과 대조하고 다른 편집 주소로 불러왔다.

두 번째 실행에서 PNG를 생성하는 도중 패널을 닫았다. 합성 요청 후 456ms에 Worker가 종료됐고 캔버스 확대와 축소를 바로 사용할 수 있었다. 이 구간의 프레임 간격 39개에서 중앙값은 16.7ms, 95백분위는 16.8ms였다. 패널이 열려 있는 동안 편집기 조작은 모달로 제한된다. 이 비교는 자동화한 데스크톱 실행에서 패널 닫기와 편집 재개를 검증한다.

별도 Chromium 실행에서 같은 해상도의 이미지 열 장과 메모를 연 상태로 첫 이미지를 끌어 이동하고, 붙어 있는 메모를 편집한 뒤 속성 입력으로 너비를 1,700px로 바꿨다. 이동을 마치기 직전과 직후 그려진 위치가 같았다. 세 조작에서 기록한 프레임 간격 25개의 중앙값과 95백분위는 16.7ms였다. 실제로 받은 SVG와 편집용 ZIP에는 수정한 메모가 포함됐고, ZIP에는 이동한 좌표와 1,700×956.25px의 배치가 저장됐다. 크기를 바꾸는 이 검사는 속성 입력으로 수행했다.

**모바일 부분 검증.** Firefox와 Playwright WebKit의 390×844 및 844×390 터치 화면에서 편집 주소를 유지한 채 시트를 열었다. JPG 품질의 0과 100을 선택하고 비율을 유지한 미리보기와 실제 JPG 다운로드를 확인했다. 시트와 문서는 스크롤되지 않았고 Escape로 닫으면 원래 버튼으로 포커스가 돌아왔다. 이 검증에는 브라우저 터치 에뮬레이션을 사용했다.

Android 14 에뮬레이터의 Chrome 113을 853×308 가로 화면으로 돌렸을 때 주 포인터가 `fine`, 호버가 `none`으로 보고됐다. 이 조건에서 데스크톱 패널이 열리고 문서 높이가 30px 넘쳤다.

짧은 가로 화면에서 호버를 지원하지 않는 정밀 포인터에도 바텀 시트를 사용한다. 높이 352px 이하에서는 파일명과 한 줄로 묶인 해상도 및 용량을 저장 버튼 옆에 두고 설정 사이의 세로 간격을 줄인다. 수정한 853×308 Android 화면에서는 PNG, JPG, SVG 모두 미리보기 높이가 약 103px이었고 문서와 시트의 세로 넘침은 0px이었다. JPG 품질을 0과 100으로 조절했고 시트를 닫자 내보내기 버튼으로 포커스가 돌아갔다. 시트를 열어 둔 채 세로와 가로를 오갈 때에도 JPG 품질과 편집 주소가 유지됐다. 같은 크기의 Chromium 데스크톱에서 호버 가능한 마우스를 사용하면 Offcanvas가 열렸다.

412px 너비의 Android 에뮬레이터에서 Gboard가 열리자 보이는 높이가 773px에서 461px로 줄었다. 메모 입력란 아래쪽은 화면 위에서 약 249px에 있어 키보드 위에 남았다. Gboard 두벌식 자판으로 ㅎ, 하, 한을 조합하는 동안 메모 변경분이 저장되지 않았다. 공백으로 조합을 확정하자 변경분이 저장됐고 새로고침 뒤에도 본문이 남았다. 기기에 저장된 224×236px SVG 1,226바이트에도 확정한 글자가 들어 있었다.

같은 Android 환경에서 화면 이동 도구를 고른 뒤 Android 입력 명령으로 밀자 브라우저가 터치 입력을 받고 이미지가 가로로 약 60px 이동했다. Chrome DevTools Protocol에서 두 접촉을 벌리고 모아 캔버스 배율이 100%에서 172%, 이어 111%로 바뀌는 것도 확인했다. 이번 기기 화면 캡처에서는 Chrome의 페이지 글자가 앱과 비교용 HTML 모두에서 그려지지 않았다. 터치, 파일과 화면 치수는 브라우저 상태와 기기에서 저장된 파일로 검증했고 Gboard 표시는 기기 화면에서 확인했다.

**Android 키보드와 메모 위치 확인 중 합성 프로세스 중단.** Android 14 에뮬레이터의 Chrome 113.0.5672.136 일반 탭에서 `46cadc7a` 운영 빌드를 열었다. CSS 너비 412px에서 이미지를 아래로 약 144px 이동한 뒤 메모를 두 번 탭했다. Gboard가 열리면서 보이는 높이가 773px에서 461px로 줄었고, 이미지의 아래 변은 532px에서 396px로 이동했다. 포커스가 있는 메모 입력란은 화면 위쪽 기준 405~461px에 표시됐다.

이 실행에서는 Chrome의 GPU 합성 프로세스가 중단되어 입력 확정과 파일 저장까지 확인하지 못했다. 에뮬레이터의 그래픽 모드를 바꿔도 같은 프로세스 중단이 발생했다. 데스크톱 Chromium의 모바일 화면 검사에서는 키보드에 해당하는 높이가 줄어들 때 입력란과 캔버스가 함께 이동했고, 메모 입력 직후 PNG 저장과 저장 실패 뒤 재시도도 통과했다.

**Android에서 Gboard 입력부터 SVG 저장과 ZIP 복원까지 검증.** Android 14의 Pixel 6 Pro 에뮬레이터를 호스트 GPU 모드로 시작하고 Chrome 113.0.5672.136 일반 탭에서 JPG 품질 저장 실패 복구를 포함한 운영 빌드를 열었다. CSS 너비 412px에서 이미지를 아래로 옮겨 붙어 있는 메모를 두 번 탭했다. Gboard가 열리고 보이는 높이가 773px에서 461px로 줄었을 때 입력란 전체는 보이는 화면 위쪽 기준 379~435px에 들어왔다. Gboard 영문 자판으로 입력한 뒤 키보드를 닫자 보이는 높이가 773px로 돌아왔다.

같은 편집 주소의 바텀 시트에서 224×236px SVG를 저장했다. 기기에 저장된 파일은 예상 용량과 같은 1,498바이트였으며 입력한 메모 본문이 들어 있었다. 1,362바이트 편집용 ZIP에도 공백을 포함한 메모 원문이 남았다. Android 파일 선택기에서 그 ZIP을 선택하자 불러오기 창에 파일명과 대표 이미지가 표시됐다. 새 프로젝트로 불러온 뒤 편집 주소를 새로고침하고 메모를 열어 같은 본문을 확인했다. 이 실행에서는 GPU 합성 프로세스 중단이 재현되지 않았다. 모바일 실기기와 한글 조합 입력은 이번 실행 범위에 포함되지 않았다.

**Android Gboard 두벌식 조합 중 자동 저장 보류.** 같은 Android 14 에뮬레이터와 운영 빌드에서 두벌식 자판의 키를 눌러 `ㅎ`, `하`, `한`을 차례로 입력했다. 각 단계에서 자동 저장 대기 시간인 500ms보다 긴 750ms를 기다렸고, 메모의 IndexedDB 변경분은 0건이었다. 공백으로 `한`을 확정하자 변경분이 1건 저장됐다. 같은 메모에 `ㄱ`, `그`, `글`을 입력하며 이전 변경분 1건이 유지되는지 확인했다. 공백으로 `글`을 확정하자 변경분이 2건이 됐다.

원래 편집 주소를 새로고침한 뒤 본문 `한 글 `을 확인했다. 내려받은 224×236px SVG는 1,231바이트, 편집용 ZIP은 1,164바이트였고 두 파일에 마지막 공백까지 들어 있었다. Android 파일 선택기에서 ZIP을 골라 새 프로젝트로 불러온 뒤 새로고침해도 같은 본문이 표시됐다. 실기기 한글 조합 입력은 [백로그](requirements.md#백로그)에 남아 있다.

별도 Chromium 모바일 검사에서 다른 탭의 메모 저장이 열린 시트에 반영됐다. 출력 치수 224×236px은 유지됐고 미리보기 배율은 125%에서 100%로 돌아왔다. 실제 내려받은 SVG의 텍스트에 새 본문이 들어 있었다.

**내보내기를 다시 열었을 때의 범위와 배율.** 데스크톱에서 출력 너비를 10px 줄인 뒤 패널을 닫고 캔버스를 확대하면, 변경 전에는 다시 연 패널이 214×236px에서 기본값 224×236px로 돌아갔다. 수정 후 Chromium, Firefox와 Playwright WebKit에서 캔버스를 확대하고 선택을 해제해도 적용한 출력 범위와 125% 배율이 유지됐다. 이미지를 추가한 뒤에는 새 기본 범위와 100% 배율을 표시했다. 같은 브라우저의 모바일 에뮬레이션에서는 시트를 다시 열어도 배율이 유지됐고, 다른 탭에서 이미지 너비를 바꿨다가 되돌려도 배율은 100%에 머물렀다.

코드 검토에서 내보내기 범위와 배율을 프로젝트별 편집 화면의 수명에 맞춰 관리하고 실제 이미지나 메모가 바뀌면 이전 값을 버리는지 확인했다. 패널을 닫으면 기존 Worker 요청을 중단하고 미리보기 URL을 해제한다. ESLint, 타입 검사, 운영 빌드, 단위 테스트 65개와 Chromium 브라우저 테스트 21개가 통과했다.

**브라우저 간 편집용 ZIP 복원.** Chromium 156과 Firefox 157의 데스크톱에서 PNG 두 장과 메모 두 개가 든 버전 1 ZIP을 각각 열었다. 한 이미지의 너비를 160px에서 192px로 바꾸고 앱에서 버전 2 ZIP을 저장했다. Playwright WebKit 27.2의 iPhone 15 에뮬레이션에서 파일명과 대표 이미지를 확인했다. 취소했을 때 목록은 비어 있었고, 다시 선택해 불러오면 별도 편집 주소를 열었다.

모바일에서 다시 저장한 ZIP의 원본 PNG 바이트, 이미지 위치와 치수, 겹침 순서, 품질 및 업데이트 시각이 데스크톱에서 저장한 값과 일치했다. 시각이 없던 이미지에는 값이 추가되지 않았다. 메모는 같은 이미지에 붙어 있었다. 숨긴 메모의 본문과 설정은 ZIP에 남았고, 모바일에서 내려받은 SVG에는 표시 중인 메모만 포함됐다.

같은 모바일 검증에서 원본 저장 요청이 성공한 직후 IndexedDB 트랜잭션을 중단했다. 불러오기 창에 저장 실패가 표시됐고 프로젝트 1개와 원본, 배치, 메모, 메모 변경분 각각 2개가 그대로 남았다. 같은 창에서 재시도하자 프로젝트 하나를 새로 열었고 목록에서 기존 카드의 주소와 썸네일을 다시 확인했다.

**최신 빌드에서 편집용 ZIP 한도 확인.** Chromium에서 ZIP 크기, 압축 해제 후 합계, 원본 장수와 총 픽셀 수를 각각 초과시키고 저장 및 불러오기 거부를 확인했다. Playwright WebKit의 모바일 화면에서도 네 한도를 넘는 파일이 불러오기에 실패했다. 두 브라우저에서 기존 프로젝트의 매니페스트와 원본이 보존됐고, 정상 ZIP을 다시 고르면 새 프로젝트의 원본도 일치했다. [한도별 수치와 확인 방법](references/editable-file-format.md#최신-운영-빌드에서-한도별-거부와-재시도)

**최신 빌드에서 통합 이미지 저장 재개.** Chromium 데스크톱은 너비 12,289px, 모바일 터치 화면은 높이 12,289px와 28,005,600픽셀에서 저장을 막았다. 데스크톱에서는 전체 화면에서 범위를 줄였고 모바일에서는 바텀 시트를 닫고 배치를 줄였다. 허용 범위로 조정한 뒤 내려받은 PNG의 치수와 바이트 수는 화면 값과 일치했다.

두 화면에서 정확히 2,800만 픽셀인 PNG와 품질 100 JPG는 64 MiB를 초과했다. JPG 품질을 50으로 낮추자 5,000×5,600px와 10,478,027바이트로 저장됐다. [출력 한도별 검사와 코드 검토](references/image-export-quality.md#최신-운영-빌드에서-출력-한도와-저장-재개)

**반복된 글자를 두 탭에서 삭제.** Chromium의 두 탭에서 같은 메모 `가가가가`를 열었다. 한 탭은 첫 글자를 Delete로 지웠고 다른 탭은 마지막 글자를 선택해 Backspace로 지웠다. 기존 코드는 두 입력을 모두 마지막 글자 삭제로 해석해 양쪽에 `가가가`가 남았다. 편집 직전 선택 영역과 편집 후 커서 위치를 사용하도록 수정했다. Chromium, Firefox와 Playwright WebKit에서 두 삭제가 모두 반영됐고 새로고침 뒤에도 `가가`가 남았다.

코드 검토에서 입력 전 선택 영역으로 변경 전후 문자열을 설명할 수 있을 때만 그 위치의 변경을 저장하는 것을 확인했다. Chromium의 조합 입력에서 첫 글자를 선택하고 `ㄴ`에서 `나`로 조합하는 동안 메모 변경분은 저장되지 않았다. 조합을 확정하자 변경분이 한 건 저장됐고 양쪽 탭에 `나가`가 표시됐다. ESLint, 타입 검사, 운영 빌드, 단위 테스트 65개와 Chromium 브라우저 테스트 22개가 통과했다.

**메모에 제어 문자가 있을 때 SVG 저장.** Chromium 모바일 화면에서 메모에 U+000C가 있으면 SVG 미리보기를 디코딩할 수 없어 저장 버튼이 활성화되지 않았다. 코드 검토에서 XML 1.0에서 허용하지 않는 문자를 U+FFFD로 바꾼 본문으로 SVG를 생성하고 줄바꿈과 잘림 경고를 계산하는지 확인했다.

Chromium과 Playwright WebKit에서는 편집기에서 입력한 메모를, Firefox에서는 편집용 ZIP으로 복원한 메모를 SVG로 저장했다. 내려받은 SVG에서 대체 문자, `<`, `&`와 이모지를 확인했다. 새로고침한 프로젝트에는 U+000C가 포함된 원래 메모가 남았다. ESLint, 타입 검사, 운영 빌드, 단위 테스트 65개와 Chromium 브라우저 테스트 23개가 통과했다.

**자른 이미지의 미리보기와 저장 파일 비교.** Chromium과 Playwright WebKit 데스크톱에서 빨강과 파랑이 절반씩 들어 있는 160×100px 이미지의 오른쪽을 잘라 너비를 80px로 줄였다. 자르기 모드를 벗어난 편집 화면에서는 파란색 픽셀이 사라졌다. 세 출력 형식에서 미리보기와 내려받은 파일의 바이트가 각각 일치했다. 출력 치수는 144×236px이고, 사진 중앙은 빨간색, 메모 배경은 흰색이었다. 바깥 여백은 PNG와 SVG에서 투명했고 JPG에서 흰색이었다.

**SVG에 저장하는 사진과 메모 범위.** 변경 전에는 너비 80px로 자른 사진을 내보내도 SVG에 내장된 PNG가 160px이었고 잘라낸 파란색 픽셀이 남았다. 출력 범위를 줄이는 경우에는 화면에서 가린 메모 줄도 SVG의 텍스트 요소에 남았다. 잘라낸 사진과 출력 범위에 걸친 사진 및 메모는 화면에 표시할 부분을 PNG로 만들어 SVG에 담는다. 범위 안에 온전히 들어오는 원본 사진과 메모에는 각각 기존 이미지와 SVG 텍스트 형식을 사용한다.

Chromium, Firefox와 Playwright WebKit에서 내려받은 SVG를 열고 내장된 PNG의 픽셀과 텍스트를 확인했다. 캔버스에서 이미지를 자른 경우와 내보내기 범위에서 자른 경우 모두 파란색 픽셀이 내장 PNG에서 사라졌다. 출력 범위 밖 메모 줄은 SVG 텍스트에서 사라졌고, 범위 안의 글자는 내장 PNG에 그려졌다. 코드 검토에서 잘린 요소의 임시 비트맵 크기를 출력 범위 안의 픽셀로 제한하고 PNG 변환 뒤 임시 캔버스를 비우는 것을 확인했다. ESLint, 타입 검사, 운영 빌드, 단위 테스트 65개와 Chromium 브라우저 테스트 25개가 통과했다.

Chromium 156의 1,440×900 화면에서 1,920×1,080 PNG 열 장의 왼쪽 절반을 메모와 함께 5열 2행으로 배치했다. 두 번 모두 5,056×2,368px SVG를 저장했다. SVG에는 각각 960×1,080px인 PNG 열 장이 들어 있었고 총 파일 크기는 19,683,883바이트였다. SVG 형식을 선택하기 직전부터 다운로드가 시작될 때까지 1,113~1,123ms였다.

**높이가 짧은 모바일 속성 패널.** 320×280px 터치 화면에서 이미지 높이 입력란까지 스크롤해도 고정 제목이 입력란 중앙을 가렸고 문서가 28px 세로로 넘쳤다. 코드 검토에서 제목과 설정을 별도 영역으로 배치해 설정만 스크롤되도록 했다. 짧은 화면에서는 하단 조작 두 줄에 필요한 높이를 확보하고 남는 높이를 캔버스와 속성 패널에 적용한다.

Chromium, Firefox와 Playwright WebKit의 320×280px 터치 화면에서 입력란 전체가 제목 아래에 표시되고 터치로 높이를 바꿔 저장할 수 있었다. 세 브라우저 모두 문서의 세로 넘침은 0px이었다. Chromium의 320×480, 390×844, 853×308과 844×390에서도 배율 도구, 내보내기 버튼과 속성 버튼을 가리는 요소가 없는지 확인했다. ESLint, 타입 검사, 운영 빌드, 단위 테스트 65개와 Chromium 브라우저 테스트 26개가 통과했다.

Android 14 에뮬레이터의 853×308px Chrome 113은 손가락을 정밀 포인터로 보고했다. 모바일 속성 패널의 높이 입력란은 약 34px에서 44px로 바뀌었다. Gboard 숫자 키보드가 열린 뒤 보이는 화면 높이는 112px였고 입력란은 그 안에 들어왔다. 높이를 저장한 뒤 값이 패널에 표시됐고, 닫자 편집기의 속성 버튼이 접힌 상태로 바뀌었다.

**내보내기 메모의 줄바꿈.** 16px 메모의 본문 너비가 96px일 때 기존 SVG는 단어 가운데서 줄을 바꾸고 편집 화면에서 볼 수 있는 세 번째 줄을 내보내지 않았다. 내보내기에서 편집기의 글꼴과 줄 높이 설정을 사용하고, 공백이나 하이픈에서 우선 줄을 바꾼다. 코드 검토에서 줄바꿈과 잘림 경고가 같은 계산을 적용하고, 보이는 줄과 바로 다음 줄까지만 계산해 잘림을 판단하는 것을 확인했다.

Chromium, Firefox와 Playwright WebKit에서 `LABEL`, `REPORT`, `THIRD`가 각각 한 줄씩 SVG에 저장되고 줄 높이가 편집 입력란과 같은 것을 확인했다. 네 번째 줄을 추가하면 잘림 경고가 표시됐다. Chromium에서 같은 메모를 PNG와 JPG로 저장했을 때도 세 번째 줄의 어두운 글자 픽셀이 각각 167개였다. ESLint, 타입 검사, 운영 빌드, 단위 테스트 65개와 Chromium 브라우저 테스트 27개가 통과했다.

**글자를 200%로 확대한 모바일 내보내기 검증.** Chromium, Firefox와 Playwright WebKit의 터치 화면에서 루트 글자 크기를 16px에서 32px로 바꾸고, 긴 프로젝트 제목을 가진 이미지의 JPG 설정을 확인했다. 320×480px에서는 저장 버튼이 JPG 선택을 가렸고 시트 내용이 세로로 488px 넘쳤다. 390×844px에서는 JPG를 고를 수 있었으나 합성 이미지 미리보기의 높이가 0px이었다. 853×308px에서는 JPG 선택과 저장 버튼을 터치할 수 없었다.

글자 크기를 유지한 채 조작 요소의 여백과 설정 배치를 바꾼 시안에서는 세 화면 모두 JPG 선택과 저장 버튼에 터치할 수 있었다. 320×480px에서는 미리보기가 20px 높이로 줄었고 853×308px에서는 저장 버튼이 미리보기 맞춤 버튼과 겹쳤다. 수정 후에는 같은 화면에서 형식 선택, JPG 품질 조절, 합성 이미지 미리보기와 확대 조작부터 저장까지 이어서 확인한다. 파일 정보와 조작 요소가 겹치거나 시트와 편집 화면을 스크롤해야 하면 검증을 완료로 표시하지 않는다.

시트 너비가 15rem 이하거나 높이가 16rem 이하이면 형식과 품질 조작을 각각 한 행에 배치하고, 해상도와 용량을 짧은 표기로 같은 줄에 표시한다. 스크린 리더에서는 전체 해상도와 바이트 수를 읽을 수 있다. 짧은 가로 화면에서는 미리보기 위에 경고를 배치한다. 코드 검토에서 글자 크기와 별도로 44px 터치 영역을 유지하고, 설정과 저장 영역을 스크롤하거나 문서의 넘침을 가리는 방식 없이 조작할 수 있는지 확인했다.

글자 크기를 두 배로 키운 Chromium, Firefox와 Playwright WebKit의 320×480, 390×844, 844×390, 853×308px에서 JPG 선택, 품질 터치 조절, 미리보기 확대와 원복, 파일 정보와 JPG 저장, 닫은 뒤 초점 복귀를 확인했다. Chromium에서 메모 잘림 경고가 있을 때 320×480px와 853×308px의 미리보기 영역 높이는 각각 55px와 88px였으며 문서와 시트의 넘침은 없었다. ESLint, 타입 검사, 운영 빌드, 단위 테스트 65개와 Chromium 브라우저 테스트 31개를 통과했다.

Firefox에서 긴 한글 제목의 JPG를 저장할 때 이름 끝의 `.nwlee`가 사라졌다. 이미지와 편집용 ZIP에 공통으로 사용하는 파일명 생성에서 전체 접미사 길이를 먼저 확보하고, 접미사를 포함한 파일명 전체가 UTF-8 기준 240바이트 이내가 되도록 제목을 줄인다. 화면에 표시한 파일명과 브라우저가 보고한 다운로드 이름은 한글의 유니코드 정규형을 맞춰 비교했을 때 일치했다. 글자를 키운 Firefox와 Playwright WebKit에서 편집용 ZIP 저장 버튼에 접근할 수 있었고, 저장한 파일의 이름에는 `.nwlee.zip`이 붙었다. ZIP 매니페스트에는 전체 프로젝트 제목이 들어 있었다.

**Android 에뮬레이터의 1080p ZIP 확인.** Android 14의 Chrome 113에서 1,920×1,080 PNG 열 장과 메모 열 개를 담은 29,811,330바이트 ZIP을 열었다. Android 파일 선택기에서 파일을 누른 뒤 불러오기 버튼이 활성화되기까지 1,840ms, 불러오기를 확인한 뒤 편집 화면에 이미지가 처음 그려지기까지 568ms였다.

같은 문서에서 ZIP 저장을 시작하고 캔버스 확대 버튼을 눌렀다. 183ms 이내에 캔버스 배율이 100%에서 125%로 바뀌었다. ZIP 다운로드 요청은 399ms에 전달됐고, 시작 후 725ms에 Android 다운로드 폴더에서 29,808,848바이트 파일을 확인했다. ZIP 저장을 전후해 수집한 프레임 콜백 간격 45개에서 최댓값은 16.7ms였다. Chrome 브라우저 프로세스의 PSS는 파일 선택 전 109,443KiB, 불러오기 확인 전 125,475KiB, 편집 화면 진입 후 122,304KiB였다. 메모리는 세 시점에서 표본을 채취했으며 실기기에서 렌더러와 브라우저의 최대 메모리를 측정하는 절차는 남아 있다.

다시 저장한 ZIP에서 원본 PNG 열 장의 SHA-256과 이름, 위치, 크기, 순서, 품질, 이미지별 업데이트 시각을 불러오기 전 값과 대조했다. 메모 열 개의 본문과 부착 정보, 프로젝트 제목과 스키마 버전도 일치했다.

**Android Chrome의 형식 버튼과 글자 크기.** Chrome 113이 호버를 지원하지 않는 정밀 포인터를 보고한 853×308px 화면에서 형식 버튼 높이가 33.7px였다. 공용 라디오 스타일이 시트의 최소 높이 규칙을 덮어쓰는 것을 확인하고 시트 안에서 최소 44px를 확보했다. 853×308px와 412×773px의 형식 버튼은 각각 45.7px로 표시됐다.

Android 시스템 글자 크기와 Chrome의 접근성 텍스트 배율을 각각 200%로 설정했다. 확인한 웹 페이지의 루트 글자와 형식 레이블은 모두 16px였다. 두 화면에서 브라우저에 터치 드래그를 전달해 JPG 품질을 27로 조절하고 미리보기를 125%로 확대했다가 100%로 되돌렸다. 시트와 문서의 가로 및 세로 넘침은 0px였고 닫은 뒤 내보내기 버튼으로 초점이 돌아갔다. ESLint, 타입 검사, 운영 빌드, 단위 테스트 65개와 Chromium 브라우저 테스트 31개를 통과했다.

**메모가 있는 1080p 프로젝트의 저사양 화면 비교.** Chromium에서 CPU를 12.1배 제한하고 이미지 열 장과 메모 열 개를 포함한 두 배치를 측정했다. 사진을 펼쳐 놓은 14% 화면은 프레임 콜백 간격의 95백분위가 원본에서 33~50ms였고, 사진이 겹친 49% 화면은 약 283ms였다. 49% 화면에서 960×540 또는 1,280×720 비트맵을 배율에 따라 사용해도 95백분위는 약 283ms였다. 화면에 원본을 그리는 방식을 유지한다. [배율에 따른 비트맵 비교](references/edit-rendering-performance.md#메모를-표시한-상태에서-배율에-따른-비트맵-비교)

**같은 1080p 프로젝트에서 Canvas 2D 가속 비교.** 이미지 열 장과 메모 열 개가 겹치는 50% 화면에서 확대와 축소를 반복했다. Apple M2 Pro의 Chromium 창에서 CPU를 12.1배 제한한 두 번의 프레임 간격 95백분위는 하드웨어 Canvas 2D에서 26.6~26.9ms, 소프트웨어 Canvas 2D와 GPU 합성에서 348.4~361.7ms였다. 헤드리스 소프트웨어 실행에서는 283.3~300.0ms였다. 소프트웨어 그리기에서 보간을 끄면 프레임 간격이 줄고 이동 중 세부 선이 더 자주 사라졌다. 화면에는 기본 보간을 유지한다. [가속 상태와 브라우저 추적 비교](references/edit-rendering-performance.md#canvas-2d-가속에-따른-확대와-축소의-지연)

**디자인 검토용 화면 확인.** 내장 브라우저에서 사진 두 장과 메모가 있는 프로젝트를 ZIP으로 불러와 데스크톱과 모바일 크기에서 같은 프로젝트를 열었다. 두 목록 모두 앞에 배치한 이미지가 큰 첫 칸에 나타났다.

데스크톱에서 이미지 더블클릭으로 속성을 열고, 내보내기의 미리보기에서 범위 편집을 연 뒤 취소했다. 취소 뒤 범위 편집 버튼으로, Offcanvas를 닫은 뒤 편집기의 내보내기 버튼으로 초점이 돌아갔다.

모바일에서는 오른쪽 위 속성 패널, JPG 바텀 시트와 실제 다운로드를 확인했다. JPG 선택 상태에서 시트와 문서의 가로 및 세로 넘침은 0px였다.

[캔버스 디자인 체계](../../../apps/canvas/DESIGN.md)의 도구 위치, 카드 표시 기준과 기기별 내보내기 방식을 최신 UI 요구사항에 맞췄다.

사용자 디자인 검토는 대기 중이다.

**프로젝트 카드의 미리보기 행 배치.** 앞에 그려지는 이미지가 가장 큰 칸을 차지하고, 다른 이미지는 캔버스의 겹침 순서대로 이어진다. 변경 전 390px 화면에서 이미지 세 장이 높이 255px인 미리보기의 위쪽 132px에만 들어갔다.

이 기록은 이미지 수에 따라 행을 추가하던 동작을 확인한 결과다. 현재 목록 카드의 완료 기준은 [12단계의 프로젝트 카드 절차](#프로젝트-카드의-동일-높이와-캔버스-미리보기)에 따른다.

이미지 2~5장은 두 행의 높이를 미리보기에 맞춘다. 이미지가 여섯 장 이상이면 항목 수에 맞춰 행을 추가한다. Chromium 운영 빌드의 320px, 390px와 1,440px 화면에서 세로형과 가로형 썸네일의 전체 영역을 확인했다. 390px에서 첫 칸 높이는 132px에서 255px가 됐다.

회귀 테스트에 이미지 두 장, 세 장, 네 장의 오른쪽 모서리 배치와 이미지 열두 장의 마지막 행 표시를 추가했다. 프로젝트 순서와 이미지 순서도 함께 확인한다. 코드 검토에서 목록 카드의 배치는 목록의 스타일시트에서 정하고, ZIP 불러오기 화면은 공통 미리보기 스타일을 계속 적용하는 것을 확인했다.

Chromium, Firefox와 Playwright WebKit에서 목록 회귀 테스트를 통과했다. ESLint, 타입 검사, 운영 빌드, 단위 테스트 65개와 Chromium 브라우저 테스트 34개를 통과했다.

**이미지 속성 패널의 너비와 입력 표현.** 당시 속성 패널 명세에 맞춰 썸네일 아래 구분선을 제거하고 레이블과 간격으로 구분했다. 두 기기에서 수치 입력의 기본 테두리와 배경을 없앴다. 브라우저에서 입력 포커스가 표시될 때 2px 외곽선과 44px 모바일 입력 높이를 확인했다.

354px 화면에서 모바일 패널 폭을 294px에서 224px로 조정했다. 패널 왼쪽에서 보이는 캔버스 너비는 52px에서 122px가 됐다. 320px와 390px 화면에서도 패널과 페이지의 가로 넘침은 없었다. 데스크톱 1,440px 화면에서는 패널 너비 320px를 유지하고, 입력한 이미지 치수가 반영되는 것을 확인했다.

320px 화면에서 루트 글자 크기를 200%로 올리면 긴 파일명이 한 글자씩 줄바꿈되고 메모 방향 버튼이 가로로 넘쳤다. 썸네일 너비를 설정 영역에 맞춰 제한했다. 제목과 조작 버튼을 한 줄에 놓을 공간이 부족하면 두 줄로 배치하고, 메모 방향은 모바일에서 두 열로 표시한다.

운영 빌드에서 메모 글자 크기와 부착 방향을 변경했다. Chromium, Firefox와 Playwright WebKit의 회귀 테스트에서 가로 스크롤 없이 네 방향을 선택하고, 패널을 닫은 뒤 수정 버튼으로 초점이 돌아오는 것을 확인했다. 코드 검토에서 모바일 배치와 패널 내부 필드에 변경을 한정했다. ESLint, 타입 검사, 운영 빌드, 단위 테스트 65개와 Chromium 브라우저 테스트 34개를 통과했다.

**글자를 확대한 상태에서 모바일 속성 패널의 높이 변경.** Chromium과 Playwright WebKit에서 320px 너비와 200% 글자 크기를 유지한 채 화면 높이를 600px에서 280px로 줄였다. 변경 전에는 두 줄로 배치된 제목과 탭이 패널 높이를 넘어 설정 영역이 0px이 됐다. 메모 탭 중앙을 눌러도 하단 배율 표시가 입력을 받았다.

짧은 화면에서는 제목과 탭을 한 줄에 두고, 하단 편집 도구의 여백을 조정한다. 배율 도구와 편집 도구는 두 줄에 따로 배치하고 44px 터치 영역을 유지한다. 같은 조건의 Chromium 운영 화면에서 설정 영역은 60px 높이였고 54px 높이 입력란 전체가 들어왔다. 배율 도구의 아래쪽과 편집 도구의 위쪽은 겹치지 않았다.

Chromium, Firefox와 Playwright WebKit의 회귀 테스트에서 높이를 줄인 뒤 이미지 치수를 입력하고 메모 탭으로 돌아갔다. 이전에 선택한 메모 방향이 표시됐고, 패널이 열린 상태에서 캔버스 확대와 축소를 실행할 수 있었다. 패널을 닫자 속성 버튼으로 초점이 돌아왔다. ESLint, 타입 검사, 운영 빌드, 단위 테스트 65개와 Chromium 브라우저 테스트 34개를 통과했다.

별도 Playwright WebKit 실행에서 JPG 시트를 열어 둔 채 390×844px에서 844×390px로 바꿨다가 돌아왔다. 편집 주소, JPG 품질 50과 미리보기 배율 125%가 유지됐으며, 전후에 내려받은 2,119바이트 JPG가 일치했다. 이 검증은 브라우저의 화면 크기 변경으로 방향 전환을 모사했다.

**두 탭에서 같은 이미지의 너비와 높이 편집.** 비율을 유지하지 않는 모드에서 한 탭의 오른쪽 조절점을 움직인 채 다른 탭에서 이미지 높이를 310px로 저장했다. 변경 전에는 조절점을 놓자 너비 384px와 드래그 시작 시점의 높이 240px가 저장됐다. 조절점으로 바꾼 치수만 저장하고, 저장할 때 나머지 치수는 IndexedDB에서 읽은 값을 사용한다.

Chromium, Firefox와 Playwright WebKit에서 두 탭과 새로고침한 화면에 384×310px가 표시됐다. Chromium에서는 아래쪽 조절점으로 높이를 바꾸는 동안 다른 탭에서 너비를 저장한 뒤에도 390×304px가 남았다. 코드 검토에서 저장 요청에 변경된 축의 치수와 조절점 이동에 따른 좌표 이동량이 포함되는지 확인했다. ESLint, 타입 검사, 운영 빌드, 단위 테스트 65개와 Chromium 브라우저 테스트 32개를 통과했다.

**저장 알림 지연, 중복과 누락.** [여러 탭에서의 저장과 재조회 요구사항](requirements.md#로컬-프로젝트-관리)을 Chromium, Firefox와 Playwright WebKit의 두 편집 탭에서 검증했다. IndexedDB 커밋 후 생성된 최신 알림을 먼저 전달했다. 이어서 이전 알림과 최신 알림을 다시 전달해도 메모가 이전 본문으로 돌아가거나 같은 편집을 두 번 표시하지 않았다.

한 탭의 자동 저장 한 건을 실패시켜 본문 앞의 수정이 저장 대기 상태에 남게 했다. 다른 탭에서 본문 끝에 추가한 내용의 저장 알림을 보류했다. 표시 중인 탭에 `visibilitychange` 이벤트를 발생시켜 재조회하자 두 수정이 함께 표시됐다. 입력란의 초점이 유지됐고, 재시도한 뒤 다른 탭과 새로고침한 화면에서도 합친 본문이 확인됐다. 이 검증은 브라우저의 탭 전환을 모사한다.

보류한 알림과 표시 이벤트를 모두 보내지 않은 실행은 두 수정의 병합을 확인하는 단계에서 실패했다. 변경 검토에서 테스트가 실제 IndexedDB 저장과 화면의 본문 및 초점을 확인하는 것을 대조했다. ESLint, 타입 검사, 운영 빌드, 단위 테스트 65개와 Chromium 브라우저 테스트 33개를 통과했다.

**Chrome의 뒤로 가기 캐시에서 편집 탭 복원.** macOS Chrome 158.0.8127.88에서 `d61abc06` 운영 빌드를 사용했다. 한 편집 탭에서 본문 앞에 입력하고 IndexedDB 저장을 실패시킨 뒤 빈 페이지로 이동했다. 같은 프로젝트의 다른 탭이 본문 끝에 추가한 내용을 IndexedDB에 저장했고, 그 저장 알림은 전달을 보류했다.

두 번의 실행에서 페이지를 떠날 때 브라우저의 `visibilitychange`에 숨김 상태가 기록됐고, 뒤로 가기 직후 표시 상태와 `pageshow.persisted === true`를 확인했다. 메모에 두 수정이 함께 표시됐고 입력란으로 초점이 돌아왔다. 저장을 다시 시도한 뒤 두 탭과 새로고침한 화면에서 같은 본문을 확인했다. 자동화로 탭 선택만 전환했을 때는 표시 상태의 변화를 관찰하지 못했다.

**Safari 일반 창에서 최신 빌드 검증.** macOS Safari 26.6.2에서 `af109c40`의 운영 빌드를 사용했다. Offcanvas 너비 조절점에서 방향키를 눌러 너비를 432px에서 456px로 바꿨다. PNG의 전체 JPG 품질은 100으로 고정됐고, JPG에서는 97로 바꿀 수 있었다.

전체 화면에서 오른쪽 조절점을 끌고 Escape로 취소하자 미리보기는 304×296px를 유지했고, 범위 편집 버튼으로 초점이 돌아왔다. 같은 조작을 적용하면 미리보기가 279×296px로 바뀌었다. 내려받은 PNG 헤더의 치수와 파일 크기 2,581바이트가 각각 화면 표시와 일치했다. Offcanvas를 Escape로 닫자 편집기의 내보내기 버튼으로 초점이 돌아갔다.

편집용 ZIP은 8,183바이트였다. 압축 항목의 무결성을 확인했고 버전 2 매니페스트에서 원본, 이미지 배치와 메모가 각각 하나임을 확인했다. ZIP 불러오기 창에는 대표 이미지가 표시됐다. 새 편집 주소를 Safari의 다른 탭에서 직접 열고 새로고침한 뒤, 전체 미리보기의 원래 치수 304×296px와 2,765바이트가 복원됐다.

**속성 패널이 열린 전체 보기와 ZIP 복원 재검증.** macOS Safari 26.6.2 일반 창에서 `541607f2`의 운영 빌드를 열었다. 1,040×500px PNG와 아래에 붙은 메모를 100%로 본 상태에서 속성 패널을 열자 작업의 오른쪽이 패널 뒤에 가려졌다. 전체 보기를 누르자 배율이 90%로 바뀌고 이미지, 메모와 조절점 모두 패널 왼쪽에 표시됐다. 속성 패널에는 배치 치수가 1,040×500px로 계속 표시됐다.

메모에 본문을 입력한 다음 편집용 ZIP과 PNG를 내려받았다. 3,227바이트 ZIP의 압축 검사를 통과했고, 원본 바이트와 저장된 이미지 치수, 메모 본문 및 부착 방향을 확인했다. 목록에서 그 ZIP을 선택했을 때 파일명과 대표 이미지가 표시됐으며, 확인 후 새 편집 주소를 열었다. 새로고침 뒤 메모를 열어 같은 본문을 확인했다. 복원 전과 후의 두 PNG는 모두 1,104×636px, 18,610바이트였으며 바이트가 일치했다. 내보내기 패널을 Escape로 닫으면 내보내기 버튼으로 초점이 돌아왔다.

**Safari에서 이미지별 JPG 품질과 메모 글자 크기 복원.** macOS Safari 26.6.2 일반 창에서 160×100px PNG를 추가했다. 전체 JPG 품질을 100%로 두고 이미지별 품질을 100%에서 0%로 바꾸자 224×236px JPG의 실제 용량이 23,994바이트에서 19,607바이트로 줄었다. 두 파일의 실제 치수와 용량은 각각 내보내기 화면에 표시된 값과 일치했다.

메모 글자 크기에 8을 입력하고 Enter를 누르자 12px로, 57을 입력하고 Tab을 누르자 48px로 표시됐다. 편집용 ZIP에 이미지별 품질 0%, 저장한 이미지의 업데이트 시각과 메모 글자 크기 48px이 기록됐으며, 원본 PNG의 바이트가 보존됐다. 목록에서 ZIP을 선택하자 파일명과 대표 이미지가 표시됐고, 복원한 편집 주소를 새로고침한 뒤에도 품질은 0%, 메모 글자 크기는 48px였다. 다시 내보낸 JPG는 복원 전 19,607바이트 JPG와 동일했다. 내보내기 패널을 닫으면 편집기의 내보내기 버튼으로 초점이 돌아왔다.

- **근거와 선행 작업.** 확정된 절차의 검증을 마친 뒤 [사용 환경](requirements.md#사용-환경), [디자인 사례 조사와 개선](requirements.md#디자인-사례-조사와-개선), [정량 개선 기록](requirements.md#정량-개선-기록)과 [배포 전 필수 확인](#배포-전-필수-확인)을 적용한다. 미확정 절차가 있으면 해당 기능의 완료는 보류한다.
- **화면 구조 검증.** `apps/canvas/src/pages/`와 `apps/canvas/src/widgets/`의 컴포넌트 선언과 호출부를 대조한다. 각각의 Props가 화면 표시, 배치 판단 또는 조작에 직접 쓰이는지 확인하고 전달 전용 Props와 화면 영역을 채우는 별도 JSX Props가 남아 있으면 담당 역할에 맞게 정리한다. 제목, 헤더 도구, 목록과 카드, 속성 패널 및 기기별 내보내기에서 변경 전과 같은 조작과 포커스 동작을 기존 브라우저 검증으로 확인한다.
- **변경 코드와 설계.** 독립 절차의 브라우저 시나리오에서 목록 → 편집 → 내보내기 → ZIP 복원을 연결한다. 기존 `tests/browser/resize.test.ts`의 파일 선택과 캔버스 픽셀 확인이 필요한 부분은 앱의 실제 접근 가능한 조작과 관찰 가능한 결과를 우선 사용한다. 테스트 간 공유는 공통 브라우저 실행 설정에 한정하고 사용자 시나리오는 독립적으로 실행한다. 기존 CSS 토큰과 Lucide 아이콘을 사용해 `#EE5165` 테마, 레이블, 포커스와 실제 렌더링 정렬을 대조한다. 디자인 사례별로 배치와 조작을 살피고, 적용한 사례와 사용자의 작업에 미치는 효과를 기록한다. 개발 서버와 미리보기는 프로젝트의 엄격한 5173 포트를 사용한다.
- **가이드 적용.** 슬라이스별 책임을 나누고 다른 슬라이스는 하위 계층의 공개 진입점으로 호출한다. 앱과 페이지는 라우트 및 화면을 조립하고 검증, 저장과 재시도는 기능이 맡는다. UI는 직접 쓰는 값과 동작만 받으며 Props 타입에 컴포넌트 이름을 붙인다. `pages`와 `widgets`에는 전달 전용 Props와 화면 영역을 채우는 별도 JSX Props를 두지 않는다. 컴포넌트는 화면 조립, 조작, 기능 상태의 변경 이유에 따라 분리하고 `children` 또는 명시적인 하위 컴포넌트로 조립한다. 컴포넌트와 Hook은 모듈 최상위에서 정의한다. 동일한 상태를 복제하지 않고 파생값은 계산한다. 사용자 명령은 이벤트에서 실행하고 Effect는 외부 연동과 정리에 사용한다. 검증은 공개 입력과 관찰 가능한 화면, 반환값과 저장 결과를 대상으로 하며 테스트 전용 식별자, 내부 호출 순서, 고정 대기를 사용하지 않는다. 테스트마다 독립된 브라우저 저장소를 쓰고 공유 데이터와 열어 둔 브라우저 세션을 정리한다. 변경을 재현했을 때 검증이 실패하는지 확인하며 커버리지 수치를 기능 완료로 해석하지 않는다. [프런트엔드 개발 가이드](https://nwlee.com/codes/frontend.md)
- **검증과 완료.** 통합 단계 자체에는 TDD를 적용하지 않는다. 기존 `lint`, `typecheck`, `test`, `build`, `test:browser`를 다시 실행한다. 데스크톱은 Offcanvas 열기, 너비 조절, 범위 적용과 취소를 검증한다. 모바일은 같은 편집 화면에서 바텀 시트 열기와 편집 복귀를 검증한다. 본문 조작은 [모바일 내보내기 UI](requirements.md#모바일-내보내기-ui)의 스크롤과 간격 기준을 적용한다. Chromium, Firefox와 WebKit에서 창 크기별 조작과 양식 및 초점을 대조하고, Safari 일반 브라우징과 물리 터치패드는 실제 환경에서 확인한다. 1080p 이미지 열 장과 메모를 배치한 뒤 초기 읽기, 이동과 확대와 내보내기 중 편집 응답을 비교한다. 모바일 에뮬레이터와 실기기 입력 및 ZIP 성능 측정은 요구사항의 백로그에 따라 관리한다. 기능별 코드 검토를 한 번 진행하고 각 절차에 검토 결과를 기록한다. 최신 UI 명세를 적용한 화면의 사용자 검토는 12단계의 검증 뒤에 진행한다. 배포 이후 검증은 배포가 진행된 뒤 수행한다.

**UI 갱신 뒤 1080p 재검증.** Chromium 156.0.8078.4 헤드리스의 1,440×900px 화면에서 픽셀 비율 1과 CPU 제한 없음으로 측정했다. 1,920×1,080px 그라데이션 PNG 열 장과 표시 중인 메모 열 개를 5열 2행으로 배치한 22,849,761바이트 ZIP을 열었다. 두 번의 새로고침에서 첫 이미지 확인은 114~127ms였다. 화면 이동과 확대의 650ms 구간에서 프레임 간격 95백분위는 66.7~83.3ms였다. 9,904×2,512px PNG의 다운로드는 950~956ms였고 두 파일은 각각 화면 표시와 같은 22,838,912바이트였다.

SVG로 전환한 직후 패널을 닫고 확대를 실행하자 35~37ms에 확대율 표시가 바뀌었다. 다시 저장한 ZIP에는 원본 열 장과 메모 본문 열 개가 들어 있었다. 이 수치는 이번 표본의 배치와 이미지에 해당한다.

### 11. elements.md 전수 대조와 화면, UI 및 UX 갱신

현재 캔버스의 데스크톱과 모바일 화면을 [캔버스 UI 구성](elements.md)의 기준에 맞춘다. 프로젝트 목록에서 편집과 파일 저장까지 화면 전체의 배치와 개별 조작 요소가 상태에 따라 어떻게 표시되고 동작하는지 확인한다. [기능 요구사항](requirements.md)의 저장 동작, 기존 데이터와 ZIP 호환성을 보존한다.

**이전 명세의 검증 기록.** 데스크톱과 모바일의 화면 배치, 말단 조작과 상태 표시를 당시 운영 미리보기와 대조했다. 최신 명세를 적용한 화면은 [12단계](#12-최신-ui-명세에-따른-화면과-조작-갱신)에서 확인한다.

- **명세를 항목별로 대조한다.** 10단계의 검증 결과를 기준으로 [공통 표현](elements.md#공통-표현), [데스크톱](elements.md#데스크톱), [모바일](elements.md#모바일)과 [두 기기에서 사용하는 요소](elements.md#두-기기에서-사용하는-요소)를 검토한다. 화면과 패널의 배치부터 버튼, 아이콘, 레이블, 입력, 조절점과 상태 표시까지 확인한다. 같은 컴포넌트라도 기기나 상태에 따라 배치, 표시 조건 또는 조작 결과가 달라지면 각각 확인한다. [구성 근거](elements.md#구성-근거)에서 적용하기로 한 배치와 동작도 대조한다.
- **차이를 보완하고 근거를 남긴다.** 각 적용 항목을 해당 화면과 확인 방법에 연결하고, 이미 충족한 항목은 기존 테스트나 실행 화면에서 확인한 결과를 기록한다. 누락이나 불일치가 있으면 아래 작업 단위에서 수정하고 같은 상태와 조작을 다시 확인한다. `elements.md`에 대응 요소가 없는 기능을 발견하면 [기능 요구사항](requirements.md)과 [백로그](requirements.md#백로그)를 먼저 확인한다. 기능은 확정됐으나 요소의 표시나 동작을 결정할 근거가 부족하거나 두 문서가 충돌하면, 대상 기기와 상태, 필요한 결정을 이 절에 기록하고 해당 항목을 보류한다. 물리 터치패드 확인을 기다리는 동안 독립적인 화면 작업을 진행할 수 있다.
- **공통 표현과 안내.** `apps/canvas/src/shared/styles/`와 `apps/canvas/src/shared/ui/`에서 기존 색, 글자, 간격 토큰과 React Aria 조작 요소를 대조한다. 버튼, 입력, 아이콘, 선택 표시와 포커스의 모양 및 조작 영역을 맞춘다. 고정 상태 영역, 진행 표시, 오류, 경고, ZIP 토스트, 팝오버와 툴팁의 표시 위치와 시점을 각 화면에 적용한다. 상태가 바뀌어도 미리보기와 버튼이 밀리지 않는지, 알림이 현재 포커스를 가리지 않는지, 팝오버를 닫으면 열었던 버튼으로 포커스가 돌아오는지 확인한다.
- **프로젝트 목록과 편집용 ZIP.** `apps/canvas/src/pages/projects/`, `apps/canvas/src/widgets/project-preview/`와 `apps/canvas/src/features/project-archive/`에서 데스크톱 그리드와 정렬, 모바일 한 열 목록, 카드의 이미지 순서와 대체 표시, 새 프로젝트와 목록의 조회 상태를 맞춘다. 데스크톱 ZIP 모달과 모바일 ZIP 바텀 시트의 파일명, 미리보기, 진행, 오류와 재시도를 확인한다. 정상 ZIP을 불러오면 새 편집기가 열리고, 실패나 취소 뒤에는 기존 프로젝트를 계속 열 수 있어야 한다. 편집용 ZIP 저장을 요청했을 때 토스트가 한 번 표시되는지 확인한다.
- **편집기와 이미지 속성.** `apps/canvas/src/widgets/editor-canvas/`와 `apps/canvas/src/features/edit-project/`에서 제목 편집, 파일 메뉴, 이미지 추가, 선택, 이동, 배율과 전체 보기의 위치와 상태를 맞춘다. 두 기기에서 이미지와 메모의 선택선, 조절점, 드래그, 직접 입력과 저장을 확인한다. 데스크톱 오른쪽 패널과 모바일 하단 패널에서 썸네일과 이름, 편집 모드, 치수와 원본 복원, 불투명도, 이미지별 JPG 품질 미리보기, 메모 표시와 부착 방향, 글자 크기와 배경색을 항목별로 확인한다. 객체를 바꾸거나 값을 저장할 때 시점과 열린 패널을 유지하고, 모바일에서 화면 키보드가 열려도 편집 중인 메모와 닫기 조작에 도달할 수 있어야 한다.
- **이미지 내보내기.** `apps/canvas/src/features/export-image/`의 데스크톱 Offcanvas, 출력 범위 조절 팝업과 모바일 바텀 시트를 갱신한다. 데스크톱 오버레이는 작업면의 클릭, 드래그, 스크롤과 단축키를 차단한다. 패널에서는 너비 조절과 포커스 순환이 가능해야 한다. 범위 편집을 적용하거나 취소하면 범위 조절 버튼에, 패널을 닫으면 내보내기 버튼에 포커스를 돌린다. 두 기기에서 미리보기 배율과 이동, 파일 형식, 전체 JPG 품질, 파일명, 치수와 예상 용량, 한도 상세, 경고와 저장을 확인한다. 모바일에서 JPG 품질 안내, 메모 잘림 경고와 저장 오류가 함께 표시되어도 바텀 시트 본문을 스크롤해 설정과 저장 버튼에 도달할 수 있어야 한다.
- **화면 사이의 상태를 확인한다.** 목록에서 새 프로젝트 또는 기존 프로젝트를 열고, 이미지 추가, 선택과 메모 편집을 거쳐 내보내기와 ZIP 저장 및 복원을 실행한다. 별도로 실패, 취소와 재시도 경로를 밟는다. 화면과 패널을 여닫을 때 명세에 따라 저장된 값, 객체 선택, 시점과 배율, 입력과 키보드 포커스가 유지되거나 초기화되는지 확인한다. 편집기, 속성 패널과 내보내기는 각각의 스크롤 범위와 배경 조작 가능 여부를 확인한다.
- **가이드 적용.** 화면 조립은 `pages`와 `widgets`, 입력 검증, 저장 및 재시도는 해당 `features`, 도메인에 의존하지 않는 UI는 `shared`가 맡는다. 다른 슬라이스는 하위 계층의 공개 진입점으로 호출한다. 컴포넌트에는 직접 쓰는 값과 함수만 넘기고 `pages`와 `widgets`에 전달 전용 Props나 배치용 JSX Props를 두지 않는다. 화면 배치, 조작, 기능 상태의 역할이 다르면 모듈을 분리하고 `children` 또는 명시적인 하위 컴포넌트로 합성한다. 이름으로 역할을 드러내고 Props 타입은 컴포넌트 이름으로 식별한다. 컴포넌트와 Hook은 모듈 최상위에서 정의한다. 상태를 중복 저장하지 않고 파생값은 계산하며, 사용자 명령은 이벤트에서 실행하고 Effect는 외부 연동과 정리에 사용한다. 검증은 접근 가능한 이름과 역할로 사용자 조작을 실행해 화면, 저장값과 파일을 관찰한다. [프런트엔드 개발 가이드](https://nwlee.com/codes/frontend.md) [저장소 개발 지침](../../dev/README.md) [React 합성과 상태](requirements.md#react-합성과-상태)
- **TDD와 회귀 검증.** 화면의 색, 간격과 정렬은 실제 렌더링을 비교한다. 기존 테스트로 잡을 수 없는 상호작용 차이를 수정할 때는 사용자에게 보이는 실패를 먼저 재현한다. `apps/canvas/tests/browser/project-list.test.ts`에서 ZIP 오류 후 재선택과 프로젝트 보존을, `project-title.test.ts`와 `inspector.test.ts`에서 입력 오류 시 값과 포커스 유지를, `export.test.ts`에서 배경 조작 차단과 단계별 포커스 복귀를, `mobile-export.test.ts`에서 경고와 오류가 함께 표시될 때 저장 버튼의 위치와 도달 가능성을 확인한다. 기존 테스트가 확인하는 조건은 재사용한다. 테스트 전용 UI 식별자, 내부 호출 순서나 고정 대기에 의존하지 않는다.
- **완료 기준.** 5173 포트의 운영 미리보기에서 데스크톱과 모바일 세로 및 가로 화면을 열고, 목록 → 편집 → 이미지 내보내기 → ZIP 저장과 복원을 확인한다. 기본, 선택, 처리 중, 빈 화면, 오류, 재시도와 비활성 상태를 대조하고 실제 렌더링의 광학 정렬, 가림, 가로 넘침과 키보드 포커스를 확인한다. 모바일 뷰포트에서 확인한 배치와 운영체제 화면 키보드에서 확인한 입력 결과는 따로 기록한다. PNG, SVG, JPG 저장 파일의 치수와 실제 바이트 수가 미리보기 정보와 일치하고 기존 프로젝트와 ZIP을 계속 열 수 있어야 한다. `lint`, `typecheck`, `test`, `build`, `test:browser`와 변경분 검토 결과를 기록한다. `elements.md`의 모든 적용 항목에 검증 결과가 있고 미반영 항목이 없을 때 완료 처리하며, 개선 화면은 사용자 검토를 기다린다.

#### 11단계 검증 기록

- **공통 표현과 안내.** 목록과 작업면의 바탕색, 주요 버튼의 채움, 제목 글자 크기와 버튼 조작 영역을 화면에서 확인했다. 키보드로 `전체 보기`에 포커스를 옮겼을 때 툴팁이 표시됐다. 상태 아이콘, 단위와 접근 가능한 이름, 오류와 경고의 고정 표시 영역은 화면과 기존 브라우저 테스트에서 대조했다.
- **목록과 ZIP.** Chromium에서 데스크톱의 세 정렬 기준, 기존 프로젝트의 생성 날짜 보존과 두 기기의 카드 썸네일 순서를 확인했다. 빈 목록과 이미지가 없는 카드, 1장 미리보기의 16:10 비율, 2장과 3장의 칸 배치 및 4px 간격을 확인했다. 390px 목록은 16px 좌우 여백과 24px 카드 간격의 한 열이었다. ZIP 불러오기 취소와 저장 실패 후 기존 프로젝트를 열고 같은 ZIP을 복원했다. 데스크톱과 390px 터치 화면에서 ZIP 다운로드 요청을 한 번 실패시킨 뒤 파일 상태 영역의 `다시 시도`로 다운로드했다. 파일 동작으로 포커스가 돌아왔고 다운로드 요청 토스트는 한 번 표시됐다.
- **편집기와 속성 패널.** 제목이 비어 있을 때 완료가 비활성화되고 저장 실패 뒤 입력과 포커스가 유지됐다. 이미지 선택으로 데스크톱의 320px 속성 패널을 열었고 본문 스크롤과 닫은 뒤 포커스 복귀를 확인했다. 속성 썸네일의 이미지 해석 실패 후 안내 아이콘 한 개와 파일명이 표시됐다. 유효한 이미지로 선택을 바꾸자 썸네일이 돌아왔고 패널 스크롤은 유지됐다. 320px 모바일 뷰포트에서 글자를 두 배로 키우고 높이를 줄여도 속성 입력에 도달했다.
- **이미지와 메모 조작.** 기존 브라우저 테스트로 이미지 모드와 치수 입력, 불투명도와 이미지별 JPG 미리보기를 확인했다. 메모 탭에서 표시 스위치, 네 방향, 글자 크기와 배경색을 조작하고 값을 다시 열었다. 배치 조절점을 벗어나 놓으면 마지막 조작이 저장됐고, 조작 도중 핀치로 전환하면 캔버스만 확대됐다. Android 14 에뮬레이터의 Chrome 113에서 Gboard가 열리자 412px 화면의 표시 높이는 773px에서 461px로 줄었다. 메모 입력과 속성 패널 닫기 버튼은 각각 화면 위에서 약 170~200px, 249~293px에 표시됐다. Gboard의 화면 키로 `Memo`를 입력한 뒤 속성 패널을 닫고 내보내기 미리보기를 열었다. 새로고침 후에도 메모 본문이 복원됐다.
- **내보내기.** Chromium에서 범위 적용과 취소, 오버레이 아래 조작 차단, 패널 너비 조절과 포커스 복귀를 확인했다. 조절점 사이의 왼쪽 테두리에서 끌자 가로 범위만 달라지고 미리보기 스크롤 위치가 유지됐다. 1,440×900px Firefox와 Playwright WebKit에서 400px 패널, 화면 전체의 70% 검은색 오버레이, 팝오버와 범위 편집 뒤 포커스 복귀를 확인했다. 두 브라우저에서 테두리로 조절한 출력은 204×236px에서 196×236px로 바뀌었다. 실제 PNG 용량도 화면의 바이트 수와 일치했다.
- **macOS Safari 일반 창.** Safari 26.6.2에서 버전 1 ZIP의 대표 이미지를 확인하고 새 프로젝트로 복원했다. 제목을 저장하고 편집 주소를 새로고침하자 제목, 이미지와 메모가 유지됐다. 내보내기 패널은 400px로 열렸고, 어두운 오버레이 아래의 이미지 추가 위치를 눌러도 파일 선택기가 열리지 않았다. 출력 범위의 왼쪽 테두리를 끌어 384×316px에서 367×316px로 줄였다. 적용 뒤 범위 조절 버튼으로 포커스가 돌아왔고, 다운로드한 PNG의 치수와 5,669바이트 용량이 화면과 일치했다. Escape로 패널을 닫자 이미지 내보내기 버튼으로 포커스가 돌아왔다. 다시 저장한 2,557바이트 버전 2 ZIP은 압축 무결성 검사를 통과했고 원본 이미지 바이트와 메모 본문이 이전 ZIP과 일치했다.
- **모바일 내보내기.** Chromium 터치 에뮬레이션의 320×480, 390×844, 844×390, 853×308px에서 기본 글자와 200% 글자 확대 시 설정과 저장에 스크롤 없이 도달했다. 메모 경고와 저장 오류가 함께 표시돼도 미리보기와 저장 버튼의 배치가 유지됐다. PNG, SVG와 JPG에 자르기, 해당 이미지 불투명도와 메모 배경색이 반영됐다.
- **검사 결과.** ESLint, 타입 검사, 운영 빌드, 단위 테스트 76개와 Chromium 브라우저 테스트 63개를 통과했다. [물리 터치패드](#배포-전-코드-검토와-남은-확인)는 실제 기기에서 확인해야 한다. 모바일 실기기 입력은 [백로그](requirements.md#백로그)에서 관리하고, 개선 화면은 사용자가 검토한다.

### 12. 최신 UI 명세에 따른 화면과 조작 갱신

[HTML 시안 적용 기준](requirements.md#html-시안-적용-기준)에 따라 프로젝트 목록, 편집기와 파일 화면을 갱신한다. [캔버스 UI 구성](elements.md)은 대조할 요소와 상태를 확인하는 데 사용한다. 디자인의 기준은 브라우저에서 렌더링한 시안의 외형과 조작에 따른 변화다. [기능 요구사항](requirements.md), 기존 프로젝트 데이터, 자동 저장과 ZIP 호환성을 유지하며 이미지 이름 변경 UI는 [백로그](requirements.md#백로그)에 둔다. 물리 터치패드 확인과 독립적인 화면 작업은 먼저 진행할 수 있다.

**변경 전 화면 확인.** 390×844 Chromium 운영 미리보기에서 작업면은 화면 위 60~731px, 하단 편집 도구는 731~844px에 표시됐다. 배율 도구는 하단 편집 도구 내부의 740~784px에 표시됐다. 내보내기 시트를 열면 시트의 아래쪽은 844px, 좌우는 화면 가장자리와 일치했다. 배율 도구의 배치와 속성 패널이 열린 상태를 다음 화면 검증에서 확인한다.

[공통 UI 기준](requirements.md#기본-기준)에 따라 변경한 행과 열의 배치에서 Flexbox 정렬을 우선 적용했는지 검토한다. 데스크톱과 모바일에서 화면 너비나 문구 길이가 달라져도 같은 묶음의 아이콘, 레이블과 조작 요소가 정해진 기준에 맞는지 확인한다. 고정 여백이나 이동값으로 위치를 보정한 부분은 화면에서 보정이 필요한지 확인한다. 입력 필드는 기본 상태와 포커스 상태를 비교하고, 모바일에서 화면 키보드가 열려도 값과 단위가 필드 높이의 가운데에 표시되는지 확인한다.

기존 브라우저 검사에서 데스크톱 Offcanvas의 너비 조절, 범위 적용과 포커스 복귀를 확인했다. 데스크톱 1,440px와 모바일 390px 및 320px에서 열린 속성 패널을 피해 전체 보기를 적용했다. 화면 키보드가 표시 높이를 줄일 때 메모 위치가 조정되고, 모바일 내보내기 시트를 닫으면 선택과 이동한 시점이 유지됐다. 변경 전 검사 여섯 건이 통과했다.

1. **기기별 시안과 현재 서비스를 렌더링한다.** 요구사항이 지정한 데스크톱 및 모바일의 목록과 캔버스 HTML 네 파일을 브라우저에서 연다. [시각 대조와 완료 판정](#시각-대조와-완료-판정)에 따라 시안과 현재 서비스를 같은 화면 크기와 조작 상태에서 비교하고, 화면별로 적용할 요소를 말단 컴포넌트까지 확인한다.
2. **공통 표현과 프로젝트 목록을 갱신한다.** [공통 조작과 상태 표시](#공통-조작과-상태-표시), [목록 헤더와 ZIP 확인](#목록-헤더와-zip-확인), [프로젝트 카드](#프로젝트-카드의-동일-높이와-캔버스-미리보기)를 대상으로 확인한 차이를 반영한다. 변경 후에도 같은 화면 크기와 상태를 다시 열어 말단 요소와 화면 전체를 대조한다.
3. **편집기와 속성 패널을 갱신한다.** [편집기 상단과 제목](#편집기-상단과-제목)에서 모바일 작업면의 표시 범위와 제목 편집 방식부터 확인한다. [플로팅 배율과 속성 패널](#플로팅-배율-조절과-모바일-속성-패널)에서 열린 패널과 도구를 피하는 전체 보기, 짧은 화면과 화면 키보드에서의 조작을 확인한다. 이미지 추가, 객체 선택과 이동, 이미지 및 메모 설정, 직접 입력과 저장을 차례로 확인한다.
4. **내보내기와 편집 복귀를 갱신한다.** 각 미리보기와 파일 화면을 [기기별 내보내기와 파일 상태](#기기별-내보내기와-파일-상태)에 따라 검증한다. 모바일 시트와 독립 미리보기 조작은 편집기의 배율 및 속성 패널을 검증한 뒤 확인한다.

- **변경 대상과 가이드.** 11단계에 적은 `apps/canvas/src/`의 목록, 편집기, 속성, 내보내기와 공용 UI 중 차이가 확인된 파일을 갱신한다. [코드 구조](requirements.md#코드-구조)에 따라 페이지와 위젯은 화면을 조립하고 기능은 입력 검증, 저장 및 재시도를 맡는다. 같은 역할의 공용 UI와 디자인 토큰을 재사용한다. 페이지와 위젯은 직접 쓰는 값과 동작만 Props로 받고 화면 영역은 `children` 또는 명시적인 하위 컴포넌트로 조립한다. 파생값은 렌더링에서 계산하고 사용자 명령은 이벤트에서 실행하며 Effect는 외부 연동과 정리에 사용한다. [프런트엔드 개발 가이드](https://nwlee.com/codes/frontend.md) [저장소 개발 지침](../../dev/README.md)
- **TDD 적용 조건.** 배치, 색, 여백과 광학 정렬은 실제 렌더링으로 검증한다. 사용자 조작의 회귀를 기존 테스트로 잡을 수 없으면 해당 조건에 한해 변경 전에 실패를 재현한다. 예를 들어 `inspector.test.ts`에서는 좁은 화면에서 속성 패널의 `전체 보기`를 실행하고 패널을 닫은 뒤 플로팅 도구의 복귀를, `mobile-export.test.ts`에서는 미리보기 배율 변경 후 시트를 닫았을 때 편집기 배율과 선택의 보존을 확인한다. 숨긴 메모의 경고와 출력 처리가 달라졌다면 `export.test.ts`에서 메모를 숨기기 전후의 경고와 실제 파일을 비교한다. 접근 가능한 이름과 역할로 조작하고 화면, 선택값과 저장 결과를 검증한다.
- **완료 기준.** 5173 포트의 운영 미리보기에서 데스크톱, 모바일 세로와 짧은 가로 화면을 열어 목록 → 편집 → 이미지 저장 → ZIP 저장 및 복원을 확인한다. 기본, 선택, 빈 화면, 처리 중, 비활성, 실패와 재시도 상태에 해당하는 명세를 모두 대조한다. 실제 렌더링에서 조작 가림, 가로 넘침, 아이콘과 글자 정렬, 오류로 인한 배치 이동을 확인한다. 뷰포트를 바꾼 검사와 운영체제 키보드 및 물리 입력 검증을 구분해 기록한다. PNG, SVG와 JPG의 치수 및 바이트 수가 화면 표시와 일치하고 기존 프로젝트와 ZIP을 계속 열 수 있어야 한다. `lint`, `typecheck`, `test`, `build`, `test:browser`와 변경분 검토 결과를 기록한다. 적용 항목마다 검증 결과가 있고 미반영 또는 미확인 항목이 없으면 [개선 화면의 사용자 검토](requirements.md#디자인-사례-조사와-개선)를 기다린다.

#### ZIP 파일 재선택의 포커스와 목록 진행 상태

320×308 Chromium에서 손상된 ZIP을 다시 고르면 읽기 상태로 전환하면서 파일 재선택 버튼이 사라졌고 포커스가 문서 본문으로 옮겨갔다. 파일을 다시 확인할 때 포커스가 창 안에 유지되는지 확인한다. Tab으로 닫기 버튼에 이동할 수 있어야 하며 Escape로 닫으면 목록의 ZIP 불러오기 버튼으로 포커스가 돌아와야 한다.

개발 빌드에서 목록의 조회와 생성 진행 표시를 렌더링할 때 React Aria가 경고를 표시했다. 목록 조회와 버튼 안의 진행 표시를 확인해 기존 아이콘과 보조 기술용 상태 이름, 진행 중 중복 실행 방지를 유지한다. 운영 화면의 배치와 함께 개발 콘솔의 렌더링 경고 및 React 중복 키 경고를 확인한다.

**코드 작성 기준.** 목록 페이지는 조회 상태와 생성 버튼을 표시한다. ZIP 오류와 재선택 시 포커스는 확인 창이 관리한다. 컴포넌트는 직접 사용하는 값과 콜백을 받고, 기존 진행 아이콘과 React Aria의 버튼 및 모달을 사용한다. ZIP 검사 및 복원 모델과 저장 형식은 유지한다. [프런트엔드 개발 가이드](https://nwlee.com/codes/frontend.md)

**검증.** 1,200×760, 390×844와 320×308에서 손상된 파일을 다시 고른 뒤 포커스와 Escape 동작을 확인한다. 기존 목록 검사로 검색과 정렬, 정상 ZIP, 취소와 저장 실패 후 재시도를 검증한다. 검사는 실제 브라우저에서 수행한다.

**검증 결과.** Chromium, Firefox와 Playwright WebKit의 1,200×760, 390×844 및 320×308에서 손상된 ZIP을 다시 선택했다. 변경 뒤 포커스는 확인 창에 남았고 Tab은 닫기 버튼으로 이동했다. Escape로 닫자 목록의 ZIP 불러오기 버튼에 포커스가 돌아왔다. 이 조작에서 중복 키 경고는 발생하지 않았다.

Chromium의 1,200×760과 390×844에서 브라우저 저장을 보류해 새 프로젝트 생성 버튼의 진행 아이콘과 상태 이름을 확인했다. 생성 중 Enter를 다시 눌러도 저장을 재개한 뒤 프로젝트는 한 건만 표시됐다. 진행 표시의 렌더링 경고와 React 중복 키 경고는 발생하지 않았다. 버튼과 진행 표시의 접근 가능한 이름 연결도 확인했다.

ESLint, 타입 검사, 단위 검사 76건, 브라우저 검사 64건과 운영 빌드가 통과했다.

#### 메모 본문의 글꼴과 줄 높이

Chromium의 1,200×760과 390×844에서 같은 한글 본문을 시안과 서비스의 메모에 입력했다. 시안은 시스템 산세리프, 서비스는 Arial을 우선 사용했다. 시안의 기본 줄 높이는 21.12px였고 서비스는 16px이었다. 기본 72px 높이의 메모에서 안쪽 여백을 제외하면 본문 높이는 48px이다. 세 줄을 그대로 표시하고 저장할 수 있도록 글자 크기와 같은 줄 높이를 적용한다.

[메모 편집 조작](requirements.md#편집-조작)에 따라 시스템 산세리프를 공용 글꼴로 사용한다. 캔버스 본문, 입력과 합성 요청에서 같은 글꼴 및 줄 높이 기준을 적용한다. 프로젝트 목록과 ZIP 확인 창의 대표 이미지를 합성할 때도 같은 글꼴과 줄 높이를 적용한다.

**코드 작성 기준.** 공용 스타일이 메모 표현 값을 정의한다. 캔버스와 입력은 표시를 담당하고, 파일 내보내기는 합성 요청을 작성하며 프로젝트와 ZIP 저장 형식은 유지한다. 렌더러에 전달하는 글꼴과 줄 높이는 공용 스타일 모듈에서 읽는다. [코드 구조](requirements.md#코드-구조)

**검증.** 두 기기에서 편집을 시작하고 닫을 때 글꼴, 메모 위치와 배치 크기를 비교한다. 기존 세 줄 SVG 검사와 PNG 미리보기, ZIP 대표 이미지 및 재열기에서 글자 표시와 본문 보존을 확인한다.

**검증 결과.** Chromium의 1,200×760과 390×844에서 메모를 열면 시스템 산세리프 16px와 줄 높이 16px가 적용됐다. 같은 메모를 편집하기 전후의 배치 크기와 위치가 같았고 문서가 스크롤되지 않았다. Chromium과 Playwright WebKit의 두 화면에서 내려받은 PNG와 SVG에 한글과 영문을 섞은 메모 세 줄이 모두 표시됐다. SVG에는 시스템 산세리프와 16px인 줄 사이 거리가 기록됐다.

프로젝트 카드와 ZIP 확인 창의 대표 PNG는 바이트가 일치했다. 복원한 프로젝트에서 메모 전체를 다시 열었다. 두 화면에서 React 중복 키 경고는 발생하지 않았다. ESLint, 타입 검사, 단위 검사 76건, 브라우저 검사 64건과 운영 빌드가 통과했다.

**선택한 빈 메모의 안내.** 데스크톱과 모바일 시안에서 빈 메모를 선택하면 `메모 입력`이 세로 가운데에 표시됐다. 160px 너비의 서비스에서는 데스크톱 안내가 두 줄로 줄바꿈됐고 모바일 안내는 위쪽에 붙었다. 두 기기에서 짧은 안내를 세로 가운데에 배치한다. 사용자 본문은 기존 12px 안쪽 여백과 16px 기본 줄 높이를 적용한다. [이미지 객체와 속성](elements.md#이미지-객체와-속성)

Chromium, Firefox와 Playwright WebKit의 1,200×760과 390×844에서 160×72px 빈 메모의 안내는 한 줄이었다. 글자가 나타난 범위는 메모 위에서 29~42px였다. 두 화면에서 Enter로 편집을 열면 안내가 사라졌고, 빈 메모를 선택한 채 저장한 SVG에도 안내가 들어가지 않았다.

한글과 영문을 섞은 본문 세 줄로 확인했을 때 기존 줄 높이는 16px였다. 캔버스와 입력란에서 그린 본문 글자의 세로 위치는 Chromium에서 1px, Firefox에서 최대 3px 차이가 있었고 Playwright WebKit에서는 같았다. 세 브라우저에서 다시 열린 메모에 본문 세 줄이 모두 남았다. ESLint, 타입 검사, 운영 빌드, 단위 검사 76건과 브라우저 검사 74건이 통과했다.

#### 메모 본문이 표시되는 줄과 잘림 경고

160×72px 메모에 긴 한글 구절을 넣고 Enter로 다음 줄을 추가하면 입력란에는 세 줄이 보였다. 캔버스와 SVG는 앞부분의 공백에서 먼저 줄을 바꿔 마지막 줄이 잘렸다. 데스크톱과 모바일 시안에서도 메모에 직접 입력할 수 있었다. 서비스의 기본 줄 높이는 16px이고 안쪽 여백은 12px이다. [편집 조작](requirements.md#편집-조작)

프로젝트 모델은 Unicode 줄바꿈 규칙과 글자 폭으로 메모에 표시할 줄을 계산한다. 캔버스는 본문, 안쪽 영역의 크기 또는 글꼴 설정이 바뀔 때 계산한다. 내보내기는 같은 계산으로 파일에 들어갈 줄을 정하고 잘림 경고를 표시한다. 프로젝트 카드와 ZIP 확인 창의 대표 이미지도 같은 렌더러에서 생성한다. [코드 구조](requirements.md#코드-구조), [프런트엔드 개발 가이드](https://nwlee.com/codes/frontend.md)

Chromium, Firefox와 Playwright WebKit의 운영 빌드에서 1,200×760과 390×844 화면을 확인했다. 문제가 있던 한글 본문의 세 줄이 입력란, 캔버스와 SVG에 표시됐다. 개발 화면에서도 긴 영문 단어와 괄호가 포함된 한글을 확인했다. 네 줄을 명시적으로 입력하면 첫 세 줄을 표시하고 잘림 경고가 나타났다. Chromium 모바일 화면에서 내려받은 PNG와 JPG에도 한글 세 줄이 들어갔다. ESLint, 타입 검사, 단위 검사 76건, 운영 빌드와 브라우저 검사 74건이 통과했다.

#### 자르기 모드에서 프레임 바깥의 원본 표시

1,200×760과 390×844의 HTML 시안은 자르기 모드에서 프레임 바깥의 원본을 반투명하게 표시했다. 실제 서비스에서는 이미지의 불투명도가 0%일 때도 프레임 안에 안내 이미지가 비쳤다. 프레임에 남긴 사진은 설정한 불투명도로 보이고, 바깥 부분은 조절점을 끄는 동안과 확정한 뒤에도 반투명하게 표시돼야 한다. 두 시안에서 조작할 수 없는 배치 비율의 채움과 손잡이는 회색이었고 서비스는 채움을 테마색으로 표시했다.

**코드 작성 기준.** 자르기 안내에는 캔버스 객체에 사용한 원본과 화면에 표시하는 프레임 및 원본 영역을 적용한다. 자르기 안내를 다른 객체 뒤에 그린다. 기존 디코딩 이미지와 현재 프레임을 재사용한다. 배치 비율과 내보내기 품질은 공용 슬라이더의 비활성 스타일을 적용한다. [코드 구조](requirements.md#코드-구조)

**검증.** 데스크톱과 모바일에서 0% 및 100% 불투명도, 조절 중과 확정 후의 프레임 경계, 다른 객체와 겹치는 부분을 확인한다. 다른 편집 모드에서 안내가 사라지고 PNG와 ZIP에서 확정한 자르기만 반영되는지 확인한다. 화면 표현은 브라우저에서 대조하고 기존 자르기와 내보내기 검사를 실행한다.

**검증 결과.** Chromium의 1,200×760과 390×844에서 불투명도를 0%로 바꾸고 자르기 모드에 들어갔다. 변경 전에는 프레임 안쪽 픽셀의 알파가 89였고 변경 후에는 0이었다. 마우스와 모바일 터치 조절점을 안으로 끌어 줄인 부분은 조작 중과 확정 뒤에 알파 89로 표시됐다. 다른 모드를 선택하면 바깥 안내가 사라졌다. Firefox 데스크톱에서도 같은 픽셀 값을 확인했다.

데스크톱에서 뒤에 있는 이미지와 겹치는 곳의 픽셀은 안내 표시 전후에 같았다. 두 화면에서 자르기 모드의 배치 비율과 PNG 설정의 전체 JPG 품질에는 같은 회색을 적용했다. 비율 유지 모드로 바꾸면 배치 비율이 테마색으로 돌아왔다. 강제 색상 모드에서도 비활성 표시를 구분할 수 있었다. 자르기를 확정한 프로젝트에서 모드 전환 전후와 ZIP 복원 뒤 내려받은 PNG의 바이트가 일치했다. 이 조작에서 React 중복 키 경고는 발생하지 않았다.

ESLint, 타입 검사, 단위 검사 76건, 브라우저 검사 64건과 운영 빌드가 통과했다.

#### 슬라이더 양 끝의 손잡이와 배율 표시

390×844 HTML 시안의 속성 시트에서는 불투명도와 이미지별 JPG 품질의 손잡이 전체가 트랙 양 끝에 표시됐다. 서비스의 390×844와 320×568에서는 손잡이의 바깥 5px와 포커스 표시가 시트 본문의 양쪽에서 잘렸다. 데스크톱과 모바일 내보내기에서는 배율을 50%에서 400%로 바꾸면 트랙 너비가 약 4px 줄었다.

**코드 작성 기준.** 공용 슬라이더에서 손잡이, 트랙, 채움과 포커스 표시의 크기를 맞춘다. React Aria가 같은 값으로 손잡이와 채움을 계산한다. 배율값의 자리는 내보내기 도구에서 확보한다. 배치 비율, 불투명도, 품질과 미리보기의 값 범위 및 확정 시점은 유지한다. [코드 구조](requirements.md#코드-구조)

**검증.** 데스크톱, 모바일과 좁은 시트에서 Home, End와 터치로 양 끝값에 도달하고 손잡이 및 포커스 표시의 잘림을 확인한다. 내보내기와 출력 범위 조절 화면에서 값에 따라 트랙이 움직이지 않는지 검사한다. 비활성 및 강제 색상 상태를 검증하고 기존 브라우저 검사를 실행한다.

**검증 결과.** Chromium의 1,200×760, 390×844와 320×568에서 불투명도와 이미지별 JPG 품질을 0과 100으로 바꿨다. 손잡이 전체와 4px의 포커스 표시 공간이 본문 너비 안에 들어왔다. Chromium에서 데스크톱 트랙을 클릭하고 모바일의 손잡이를 터치로 끌어 양 끝값을 확인했다. Firefox와 Playwright WebKit의 1,200×760 및 320×568에서도 손잡이 양끝이 보였다.

세 엔진에서 내보내기 미리보기를 50%와 400%로 바꿔도 트랙 좌표가 같았다. 데스크톱 출력 범위 조절에서도 50% 및 300%에서 트랙 위치가 같았다. PNG의 비활성 품질을 확인했고 Chromium 강제 색상 모드에서는 손잡이와 채움에 같은 시스템 색을, 트랙에 테두리를 표시했다. 이 조작에서 React 중복 키 경고는 발생하지 않았다.

ESLint, 타입 검사, 단위 검사 76건과 브라우저 검사 64건 및 운영 빌드가 통과했다.

#### 출력 범위 미리보기의 휠과 핀치

Chromium에서 Safari 형식의 제스처를 보내자 편집 캔버스의 배율은 바뀌었고 출력 범위 팝업의 미리보기는 100%에 머물렀다. 팝업의 휠은 시안과 서비스에서 배율을 바꿨지만 서비스는 브라우저의 기본 휠 동작도 허용했다. 팝업 안에서 실제 사용하는 확대 입력만 처리하고 다른 요소의 기본 조작은 유지한다.

**코드 작성 기준.** 브라우저의 누적 핀치 배율을 직전 값에 상대적인 배율로 바꾸는 처리와 휠의 단위 변환을 편집기와 팝업에서 공유한다. 편집기는 포인터 기준의 캔버스 변환을, 팝업은 자신의 미리보기 배율을 관리한다. 캔버스의 입력 장치 분류와 출력 범위, 저장 상태를 그대로 사용한다. [코드 구조](requirements.md#코드-구조)

**검증.** 자동 입력으로 편집기의 휠 이동 및 확대와 핀치를 확인한다. 팝업에서는 휠과 Safari 형식의 연속 핀치, 중복 휠, 닫았다 다시 열었을 때의 초기값을 검증한다. 두 화면의 배율, 출력 범위와 저장 파일이 독립적인지 확인한다. 브라우저 이벤트 검사와 실제 터치패드 검사를 구분한다.

**검증 결과.** Chromium, Firefox와 Playwright WebKit 1,200×760에서 편집기의 가로 및 세로 휠 입력은 이미지를 화면에서 19px 및 23px 옮기면서 배율 100%를 유지했다. 세로 휠 확대와 Safari 형식의 핀치 뒤에는 각각 122%와 183%가 표시됐다.

출력 범위 팝업의 합성 핀치는 100%에서 150%, 200%로 바뀌었고 진행 중에 들어온 Ctrl+휠은 배율을 유지했다. 핀치 종료 뒤 휠과 줄 단위 휠로 확대했다. Chromium에서 브라우저가 전달한 마우스 휠도 팝업 안에서 기본 동작이 취소됐다. 같은 제스처를 적용 버튼에서 시작했을 때는 가로채지 않았다.

확대만 하고 적용한 PNG는 조작 전 파일과 바이트가 일치했다. 팝업을 다시 열면 배율이 100%였고, 범위의 왼쪽 조절점만 한 칸 안으로 옮기면 PNG 너비가 1px 줄었다. 팝업을 닫자 범위 버튼으로 포커스가 돌아왔고, Offcanvas를 닫자 편집 캔버스의 183%가 유지됐다. 세 엔진에서 React 중복 키 경고는 발생하지 않았다. 실제 터치패드 검증은 별도로 진행한다.

ESLint, 타입 검사, 단위 검사 76건, 브라우저 검사 64건과 운영 빌드가 통과했다.

#### 출력 범위 조절점과 미리보기의 입력 구분

데스크톱 출력 범위 팝업에는 테두리와 여덟 조절점이 있고, 모바일 내보내기에는 미리보기 이동과 초기화가 있다. 데스크톱에서는 조절점에 포커스를 둔 상태에서 방향키를 누르면 허용 축의 범위가 달라지고, 미리보기에 포커스를 둔 상태에서 누르면 시점이 이동한다. 선택 테두리와 조절점은 포인터를 누른 위치에 따라 범위를 바꾼다. [출력 범위 조절](elements.md#내보내기-offcanvas와-출력-범위-조절)

미리보기는 방향키를 누른 곳이 미리보기 본체인지 확인한다. 조절점과 선택 테두리의 입력은 이벤트 전파를 중단하지 않고 처리한다. [코드 구조](requirements.md#코드-구조)

1,200×760 Chromium, Firefox, WebKit에서 300%에서 빈 미리보기를 끌면 시점이 이동했고, 미리보기에 포커스를 두고 방향키를 눌러도 이동했다. 왼쪽 조절점의 세로 방향키는 범위를 유지했고 오른쪽 방향키는 출력 너비를 1px 줄였다. 두 방향키 입력에서 미리보기와 페이지의 스크롤 좌표가 유지됐다. 적용 뒤 포커스가 범위 조절 버튼으로 돌아왔고 PNG의 치수는 343×326px였다. React 중복 키 경고가 발생하지 않았다.

#### 데스크톱 출력 범위의 테두리와 반복 드래그

1,200×760 Chromium에서 데스크톱 시안을 열어 출력 범위의 흰색 안쪽 선, 어두운 분홍색 바깥 선과 반투명한 바깥 영역을 확인했다. 서비스도 같은 두 줄을 표시한다. 두 선은 출력 사각형의 크기에 포함되지 않는다. 테두리의 포인터 입력 영역과 여덟 조절점은 같은 사각형을 따른다. [출력 범위 조절](elements.md#내보내기-offcanvas와-출력-범위-조절)

오른쪽 아래 조절점을 허용 범위 바깥쪽으로 끌면 출력 범위를 유지한다. Chromium 1,200×760 개발 화면에서 첫 이동 뒤 프레임을 나누어 포인터를 열두 번 더 이동했다. 출력 좌표가 같은 동안 React 렌더 결과를 반영한 횟수가 12회에서 0회로 줄었다. 포인터를 누를 때 미리보기 사각형을 한 번 읽어 출력 픽셀과 화면 좌표의 비율을 계산하며 이동 중에는 이 값을 재사용한다. [코드 구조](requirements.md#코드-구조)

Chromium, Firefox와 Playwright WebKit의 1,200×760 및 780×360에서 100% 배율로 여덟 조절점의 가운데를 모두 조작할 수 있었다. 미리보기 바깥에서 마우스 버튼을 놓아도 출력 범위를 적용할 수 있었고, 드래그 중 포인터 취소 이벤트를 보내면 시작 범위로 돌아왔다. 범위를 재설정한 뒤 오른쪽 아래 조절점에서 왼쪽 방향키를 누르고 적용하자 출력 너비가 224px에서 223px로 줄었다. 출력 범위 조절 버튼으로 포커스가 돌아왔고 React 중복 키 경고가 없었다. 브라우저 테스트 74건, 단위 테스트 76건, ESLint, 타입 검사와 운영 빌드가 통과했다.

#### 조절점과 테두리를 드래그하는 동안 미리보기 고정

범위 테두리나 조절점이 포인터를 잡는 동안 미리보기 시점과 배율을 고정한다. 미리보기는 입력을 시작한 요소와 포인터 ID를 기록하고, 브라우저가 보고하는 포인터 캡처 상태로 범위 조절 중인지 판단한다. 포인터를 놓거나 캡처가 해제되면 미리보기 조작을 다시 받는다. [이미지 파일로 저장](requirements.md#이미지-파일로-저장)

1,200×760 Chromium에서 오른쪽 아래 조절점을 잡은 채 휠과 Safari 형식의 합성 핀치를 차례로 전달했다. 변경 전 미리보기는 100%에서 113%, 147%로 커졌다. 변경 후에는 Chromium, Firefox와 Playwright WebKit에서 같은 입력과 Ctrl+휠을 보내도 100% 배율과 미리보기 이미지 위치가 유지됐다. 오른쪽 테두리를 잡아 미리보기 밖으로 움직인 경우에도 같은 결과를 확인했다.

입력을 섞은 드래그와 같은 거리로 끌기만 한 경우에 적용한 PNG를 비교했다. 각 브라우저에서 모서리로 조절한 PNG는 211×154px, 테두리로 조절한 PNG는 211×164px였으며, 두 입력 조건에서 받은 파일은 바이트 단위로 같았다. 캡처가 해제되면 진행 중인 범위 변경을 되돌렸고 휠 확대가 다시 작동했다. Escape 뒤 포커스가 범위 조절 버튼으로 돌아왔으며 React 중복 키 경고는 발생하지 않았다.

ESLint, 타입 검사, 운영 빌드, 단위 테스트 76건과 브라우저 테스트 74건이 통과했다.

#### 모바일 색 선택기와 한도 상세의 Escape

모바일 시안에서 메모 배경색 선택기는 속성 시트 안에, 파일 한도 상세는 내보내기 시트 안에 열린다. 두 화면의 돌아가기 버튼은 각 시트를 유지하고 이전 설정으로 돌아간다. 서비스의 Escape 동작도 같은 화면과 포커스 복귀를 제공한다. [코드 구조](requirements.md#코드-구조)

Escape를 누른 곳이 해당 화면 안인지 확인한다. 파일 한도 상세에서는 시트의 키보드 닫기 기능을 일시적으로 비활성화해 Escape가 먼저 상세만 닫도록 한다. 색 코드 입력 중에는 문자 조합을 끝내기 전까지 Escape로 색 선택기를 닫지 않는다.

390×844 Chromium, Firefox와 WebKit에서 색 선택기를 닫으면 배경색 버튼으로 포커스가 돌아왔다. 한도 상세에서 첫 Escape는 JPG 품질을 유지하며 설정으로 돌아갔고, 설정에서 다시 누르면 시트가 닫히고 편집기의 내보내기 버튼으로 돌아갔다. 색 선택기와 한도 상세에서 누른 Escape는 상위 요소까지 전달됐으며 기본 동작 취소 여부는 거짓이었다. 데스크톱 색 선택기와 320px 모바일의 기존 브라우저 검사도 통과했다.

#### 제목 편집과 프로젝트 필터의 확인 입력

제목 편집은 입력란의 Enter와 완료 버튼에서 같은 저장 동작을 실행한다. 공백뿐인 입력과 저장 중 재실행을 막고, 저장을 마치면 제목 편집 버튼으로 포커스를 돌린다. 비동기 저장 실패를 처리한 뒤 React의 폼 재설정이 입력값을 이전 제목으로 돌리는 현상을 브라우저에서 확인했다. 제목 입력란의 키보드 조작과 완료 버튼의 실행을 연결해 실패 당시의 입력값과 포커스를 유지했다. 프로젝트 필터는 폼의 확인 동작에서만 검색과 정렬을 함께 적용한다. [코드 구조](requirements.md#코드-구조)

데스크톱 1,200×760과 모바일 390×844의 Chromium, Firefox, WebKit에서 공백 제목, 제목 저장, IndexedDB 쓰기 중단과 재시도를 확인했다. 필터는 검색 입력에서 Enter를 누르거나 확인을 누르면 목록에 반영하고 포커스를 필터 버튼으로 돌렸다. 제목과 필터를 조작하는 동안 문서가 다시 로드되지 않았다. 기존 제목과 목록 필터 검사 네 건이 통과했고, 확인한 흐름에서 React 중복 키 경고가 발생하지 않았다.

#### 작업면과 내보내기 조작의 키보드 입력

최신 데스크톱 시안의 Offcanvas에는 패널 너비 손잡이가 있고, 모바일 시안에는 너비 손잡이 없이 바텀 시트와 미리보기 배율이 표시된다. 작업면과 조절점, 너비 손잡이는 자신에게 포커스가 있을 때만 해당 단축키를 처리한다. 데스크톱에서 문서 본문에 포커스가 있을 때 Space를 누른 채 작업면을 끄는 동작도 제공한다. [코드 구조](requirements.md#코드-구조)

Chromium, Firefox 및 WebKit에서 Space를 누른 채 끌면 이미지 배치 크기를 유지하며 시점이 이동했다. 오른쪽 조절점의 아래 방향키는 너비를 유지했고 오른쪽 방향키는 너비를 1px 늘렸다. Offcanvas 손잡이의 좌우 방향키는 패널 너비를 24px씩 바꿨다. 해당 키 입력은 브라우저의 기본 동작을 취소하지 않았다. 출력 범위 팝업에서는 미리보기 포커스의 방향키가 시점만 이동했고, 모바일에서는 빼기 키가 배율을 400%에서 375%로 바꿨다.

미리보기가 설정 본문 안에 있던 상태에서 방향키의 기본 동작 취소를 제거하자 모바일 390×844의 시트 본문이 40~60px 함께 움직였다. 데스크톱 1,200×480의 Firefox와 WebKit에서도 Offcanvas 본문이 40~51px 움직였다. 미리보기에 `overflow: hidden`과 `overscroll-behavior: contain`을 함께 적용해도 Firefox에서 바깥 본문이 움직였다. 이후 설정 본문과 미리보기의 스크롤을 분리해 방향키의 기본 동작 취소를 제거했다.

#### 미리보기 방향키와 트랙패드 확대의 대안 검증

미리보기와 설정 본문을 같은 스크롤 요소 안에 중첩하면 CSS만으로 방향키가 바깥 본문을 움직이는 현상을 막기 어려웠다. Firefox에서 `overscroll-behavior: contain`을 적용한 미리보기는 130px 끝까지 이동한 다음 아래 방향키에서 바깥 본문을 60px 움직였다. 포커스를 기준으로 본문에 `overflow: hidden`을 적용하면 해당 방향키는 본문을 옮기지 않았지만, 포커스를 유지한 채 바깥 본문 위에서 휠을 굴려도 스크롤이 멈췄다.

미리보기와 본문을 DOM의 형제 요소로 분리한 두 가지 브라우저 실험을 진행했다. 하나는 본문의 미리보기 자리에 CSS 앵커를 두고 다른 하나는 본문의 스크롤 위치를 미리보기에 반영했다. 두 방식 모두 Chromium 156, Firefox 157과 Playwright WebKit 27.2에서 방향키가 미리보기만 32px 움직였다. 미리보기 스크롤 끝에서도 본문은 0px에 머물렀다. 별도로 본문을 휠로 120px 스크롤하면 미리보기가 기존 자리와 같은 속도로 위로 지났다. 미리보기에 포커스가 돌아오면 해당 위치가 화면 안에 나타났다. 실제 내보내기 화면의 세로 및 가로 배치, 파일 한도 상세 전환, 포커스 순환과 기존 Android Chrome 113 환경의 동작은 통합 검증 대상이다.

Chromium DevTools에서 1.4배 핀치를 합성했다. 직접 터치에서는 `touch-action: none`으로 브라우저 배율이 1.0에 머물렀고 Pointer Events를 끝까지 받을 수 있었다. 데스크톱 트랙패드 방식의 입력은 Ctrl이 설정된 휠 이벤트로 전달됐다. `touch-action: none`, `overscroll-behavior: none`과 iframe을 각각 적용해도 브라우저의 표시 배율이 1.0에서 1.4로 변했다. Ctrl 휠의 기본 동작을 취소한 비교 조건에서는 1.0이 유지됐다. 실제 macOS 트랙패드의 확인 결과와 구분한다.

방향키를 정리할 때는 미리보기 자체와 설정 본문의 스크롤을 분리하는 방식을 먼저 검증한다. 데스크톱 트랙패드 확대는 미리보기 안팎의 브라우저 확대와 편집기 배율을 각각 비교한다. [코드 구조](requirements.md#코드-구조)

#### 데스크톱 핀치의 브라우저 기본 확대 검증

편집 캔버스와 출력 범위 미리보기 안에서는 핀치로 앱의 배율을 바꾸고, 편집 캔버스 밖에서는 브라우저 확대를 사용할 수 있어야 한다. 현재 확인한 일반 창의 동작을 유지하려면 핀치의 기본 동작 취소를 허용할 위치와 입력을 정해야 한다. [캔버스 화면 이동과 확대](requirements.md#캔버스-화면-이동과-확대) [코드 구조](requirements.md#코드-구조)

Chromium 156.0.8078.4에서 레이아웃과 페인트를 격리한 고정 영역, 요소의 CSS 확대와 변환, 페이지 최대 배율 지정, 포인터 캡처를 비교했다. 터치패드 형태의 1.4배 핀치에 브라우저가 Ctrl이 붙은 휠을 전달했다. 네 조건에서 페이지가 140%로 확대됐다. 이 휠에는 포인터 ID가 없었다. 조작 영역에서 휠의 기본 확대를 취소한 비교 조건에서는 안쪽 핀치의 페이지 배율이 100%였고 바깥 핀치는 페이지를 140%로 확대했다.

전체 화면에서는 페이지 배율이 100%였지만, 문서 전체를 전체 화면으로 전환하면 조작 영역 밖에서도 브라우저 핀치 확대가 적용되지 않았다. 사용자 활성화가 없는 상태에서 핀치만으로 전체 화면을 요청하면 요청이 거부됐고 페이지는 140%로 확대됐다.

같은 Chromium으로 실제 서비스의 편집 캔버스와 출력 범위 팝업에 1.4배 핀치를 입력했다. 현재 코드에서는 캔버스와 미리보기의 배율이 커지고 페이지는 100%에 머물렀다. 두 휠 핸들러의 기본 동작 취소를 뺀 비교에서는 페이지도 함께 확대됐다. 편집기의 돌아가기 버튼 위에서 핀치하면 두 비교 조건 모두 페이지가 140%로 바뀌고 캔버스는 기존 배율을 유지했다. 이 결과는 브라우저 자동 입력으로 확인했다.

#### 데스크톱 출력 범위 미리보기의 확대 기준점

휠과 트랙패드 확대는 포인터 아래의 이미지 지점을 기준으로 삼는다. 배율 슬라이더는 미리보기 중심을 기준으로 배율을 바꾼다. 빈 미리보기에서 끌면 100%에서도 시점이 움직이고, 테두리와 조절점은 이미지와 같은 위치를 따른다. `미리보기 초기화`는 배율과 시점을 되돌린다. Tab으로 확대 영역 밖에 있는 조절점에 포커스하면 시점을 옮겨 조절점과 포커스 표시를 화면 안에 드러낸다. [데스크톱 출력 범위 조절 UI](requirements.md#데스크톱-출력-범위-조절-ui)

Chromium의 1,200×760에서 배율을 100%에서 137%로 올렸다. 시안에서는 포인터가 가리키는 이미지 지점이 유지됐고, 변경 전 서비스에서는 약 38px 이동했다. 변경 후 같은 지점의 오차는 1px 미만이었다. 세로 크기에 맞춘 기본 미리보기 높이는 변경 전 약 240px에서 시안과 같은 약 218px가 됐다. 서로 다른 원본 이미지의 가로 치수는 각 종횡비에 따라 달랐다.

시점과 배율은 출력 범위 미리보기에서 관리하며 이미지, 테두리와 조절점에 함께 적용한다. 포인터 기준 좌표 계산에는 공통 위치 관찰을 사용하고, 포커스를 드러낼 때 필요한 조절점 좌표는 포커스가 이동한 시점에 확인한다. [코드 구조](requirements.md#코드-구조)

Chromium, Firefox와 Playwright WebKit의 1,200×760 및 780×360에서 같은 점에 휠을 여섯 번 전달했다. 포인터 아래 지점의 이동은 0.24px 이내였고 미리보기 사각형은 화면 조건별로 한 번씩 조회했다. 기본 배율에서 미리보기를 25px 오른쪽과 15px 아래로 끌었고, 300%에서 Tab으로 화면 밖에 있던 왼쪽 위 조절점을 드러냈다. 적용 뒤 출력 치수는 224×236px로 유지됐고 실행 버튼으로 포커스가 돌아왔다.

Chromium DevTools의 마우스 핀치와 Playwright WebKit에서 합성한 제스처 이벤트로 확대를 확인했다. 두 조건 모두 미리보기만 확대됐으며 포인터 아래 지점의 오차는 1px 미만이었다. 브라우저 자체 확대를 막는 기존 이벤트 처리는 유지한다. 물리 트랙패드 입력은 별도 검증이 필요하다.

ESLint, 타입 검사, 단위 테스트 76건과 운영 빌드가 통과했다. 첫 전체 브라우저 실행에서 모바일 메모를 다시 열었을 때 빈 값이 표시되는 사례가 한 번 있었다. 같은 코드로 재실행한 브라우저 테스트 74건은 모두 통과했다.

#### 출력 범위 드래그의 좌표 조회

[데스크톱 출력 범위 조절 UI](requirements.md#데스크톱-출력-범위-조절-ui)를 적용한다. 각 변에서 시작한 드래그는 그 변만, 모서리에서 시작한 드래그는 인접한 두 변을 옮긴다. 화면에서의 이동 거리를 출력 픽셀로 변환할 때 드래그 시작 시점의 미리보기 크기를 사용한다. `ResizeObserver`로 미리보기 크기를 받아 두고 네 변과 여덟 조절점에서 움직일 방향을 구분한다. [코드 구조](requirements.md#코드-구조)

Chromium에서 데스크톱 HTML 시안의 출력 범위 창을 열어 모서리를 안쪽으로 끌었다. 서비스의 1,440×900 및 1,200×760 화면에서는 100~175% 배율에서 네 변과 오른쪽 아래 모서리를 끌었다. 반대쪽 변과 미리보기 시점이 유지됐고, Chromium에서 같은 입력의 이동 거리는 변경 전후에 일치했다. 드래그 다섯 번에 대한 선택 영역의 사각형 조회는 5회에서 0회로 줄었다. Firefox와 Playwright WebKit에서도 같은 조작에서 0회였다.

브라우저 테스트 74건, 단위 테스트 76건, ESLint, 타입 검사와 운영 빌드가 통과했다.

#### 키보드 포커스로 출력 범위 조절점 드러내기

확대한 출력 범위 미리보기에서 Tab이나 Shift+Tab으로 조절점에 포커스하면 조절점 전체와 바깥쪽 여유 4px가 보이도록 시점만 옮긴다. 포커스를 받은 조절점과 미리보기의 사각형은 `IntersectionObserver`가 전달한 같은 기록에서 읽는다. 포커스가 옮겨지거나 창을 닫으면 이전 조절점의 이동 요청을 취소한다. [데스크톱 출력 범위 조절 UI](requirements.md#데스크톱-출력-범위-조절-ui) [코드 구조](requirements.md#코드-구조)

1,440×900 Chromium의 데스크톱 시안에서 300% 확대 후 첫 조절점에 Tab으로 포커스하자 조절점이 미리보기 밖에 있었다. 서비스는 300%에서 조절점 여덟 개를 차례로 드러냈다. Tab 여덟 번과 Shift+Tab 한 번에서 조절점의 동기 사각형 조회가 9회에서 0회로 줄었고, Chromium에서 변경 전후 조절점의 화면 좌표가 모두 일치했다. Firefox와 Playwright WebKit에서도 같은 이동 순서에서 조절점 전체가 보였다. 포커스만 옮길 때는 출력 치수가 유지됐고 Shift+오른쪽 방향키로 첫 조절점을 옮겨 적용하자 출력 너비가 10px 줄었다.

780×360 창에서도 세 브라우저에서 같은 포커스 순서를 확인했다. Chromium에서 좌표 통지를 늦춘 채 Tab을 연속으로 누르자 마지막 조절점에 맞춰 시점이 한 번 이동했다. Escape로 창을 닫으면 Offcanvas의 출력 범위 조절 버튼으로 포커스가 돌아왔다. 브라우저 테스트 74건, 단위 테스트 76건, ESLint, 타입 검사와 운영 빌드가 통과했다.

#### 데스크톱 일반 휠의 기본 동작

편집 캔버스와 출력 범위 미리보기의 일반 휠은 기본 동작을 취소하지 않는다. 편집기에서 휠을 확대에 사용할 때는 Konva가 해당 휠 이벤트로 갱신한 작업면 좌표를 사용한다. 휠 핸들러에서 작업면 사각형을 다시 조회하던 코드를 제거했다. [코드 구조](requirements.md#코드-구조)

Chromium, Firefox와 Playwright WebKit의 1,200×760 및 1,024×480에서 브라우저 휠을 전달했다. 가로 19px와 세로 23px를 함께 보낸 입력에서 편집 배율을 유지했고, 세로 휠로 편집 배율과 출력 범위 미리보기 배율을 각각 바꿨다. 세 입력의 기본 동작은 취소되지 않았으며 페이지와 뒤쪽 내보내기 패널의 스크롤 위치는 그대로였다.

Chromium의 캔버스 픽셀을 추가로 확인했다. 대각선 휠 입력에 맞춰 이미지가 가로 19px와 세로 23px 이동했다. 세로 휠로 배율을 바꿀 때 포인터 아래 이미지 지점의 이동은 1px 미만이었다. 휠 처리에는 Konva의 사각형 조회 한 번만 관찰됐다.

Chromium에서 트랙패드 핀치를 모의 실행했다. 취소를 생략한 출력 범위 미리보기에서는 브라우저 배율이 125%가 됐다. Ctrl 또는 Meta가 있는 휠의 기존 취소 처리를 유지한 버전에서는 편집기와 미리보기 각각의 배율이 바뀌었고 브라우저 배율은 100%였다. 이 경우와 WebKit 제스처 이벤트에는 기본 동작 취소가 남아 있다. 코드 구조 요구사항에 맞는 대안과 물리 트랙패드 검증은 미완료다.

#### macOS WebKit의 핀치 종료와 좌표 조회

macOS 26.6.2의 WKWebView에 AppKit 확대 입력을 합성했다. 브라우저 기본 동작을 그대로 두자 페이지 배율이 100%에서 약 159%로 바뀌었다. `touch-action: none`과 `overscroll-behavior: none`을 함께 적용하거나 viewport 메타 태그로 배율을 제한한 비교 조건에서도 페이지 배율이 바뀌었다.

최소 비교 화면에서는 시작 이벤트를 취소하면 페이지 배율이 100%에 머물렀다. 서비스에서 변경 이벤트의 취소를 생략하자 WebKit이 변경 이벤트 여섯 건에 대응하는 Ctrl 휠 여섯 건을 추가로 보냈다. 편집기와 출력 범위 팝업은 이 휠을 취소했고, 편집기에서는 Konva의 좌표 조회가 늘었다. 변경 이벤트의 취소를 유지하고 종료 이벤트는 기본 동작을 허용한 채 핀치 상태와 좌표 관찰을 정리한다. [코드 구조](requirements.md#코드-구조)

같은 입력을 1,200×760 편집기와 출력 범위 팝업에 보냈다. 종료 이벤트를 취소하지 않아도 두 화면의 작업 배율은 각각 100%에서 159%로 바뀌고 페이지 배율은 100%에 머물렀다. 출력 범위 팝업에서 반대 방향으로 핀치하면 미리보기가 100%로 돌아왔다. 팝업을 닫고 Offcanvas 머리글에서 핀치하면 페이지가 약 159%로 확대됐다.

편집기는 핀치가 진행되는 동안 작업면 좌표를 재사용해 변경 이벤트 여섯 건의 사각형 조회를 여섯 번에서 두 번으로 줄였다. 출력 범위 팝업은 배율 변경에 화면 좌표가 필요하지 않아 좌표 관찰을 시작하지 않는다. 물리 트랙패드와 모바일 Safari 실기기 입력은 별도 검증이 필요하다.

1,200×760 최신 데스크톱 시안에서 출력 범위 팝업에 일반 휠을 입력하자 미리보기 배율이 100%에서 130%로 바뀌고 초기화하면 100%로 돌아왔다. 기존 서비스의 범위 조절, 일반 휠, 모바일 핀치를 포함한 Chromium 브라우저 테스트 73건과 단위 테스트 76건, ESLint, 타입 검사 및 운영 빌드가 통과했다.

#### 모바일 내보내기 저장 후 미리보기 복귀 시나리오

`mobile-canvas.html`을 Chromium의 390×844 세로 화면과 844×390 가로 화면에서 열었다. 세로 화면에는 미리보기 아래에 파일 형식과 저장 버튼이 이어졌고, 가로 화면에는 미리보기와 설정이 두 열로 표시됐다. 설정 본문의 끝으로 내려가면 `이미지 저장`이 보였다. 본문 시작으로 돌아가면 미리보기 조절 도구가 처음 위치에 나타났고 초기화 버튼은 배율을 100%로 되돌렸다.

- **터치로 저장하고 미리보기로 돌아가기.** 390×844에서 `이미지 저장`으로 첫 PNG를 내려받는다. 미리보기 바깥 본문을 스크롤해 미리보기로 돌아온다. 미리보기 안에서 한 손가락으로 시점을 옮기고 두 손가락으로 배율을 조절한다. 두 조작 동안 본문의 스크롤 위치와 슬라이더의 화면 위치를 유지해야 한다. 다시 내려받은 PNG는 첫 파일과 이름, 치수 및 바이트가 같아야 한다. 초기화하면 원래 시점과 100% 배율로 돌아온다. [모바일 미리보기 시점과 시트 스크롤](#모바일-미리보기-시점과-시트-스크롤)
- **키보드로 저장 위치와 미리보기 사이를 오가기.** 설정 본문의 끝으로 이동한 뒤 닫기 버튼에서 Tab을 누르면 본문, 미리보기 순으로 포커스가 이동한다. 미리보기에 포커스가 가면 화면 안에 표시되고, 아래 방향키는 이미지 시점만 움직인다. 본문에 포커스를 옮겨 End를 누르면 미리보기가 본문과 함께 위로 지나가고 미리보기 안의 시점과 배율은 유지된다. 400%에서 확인한다.

기존 브라우저 테스트는 짧은 화면의 저장 버튼과 한도 상세 복귀, 파일 형식별 품질 변경, 저장 오류 후 재시도 및 시트 닫기 후 편집 상태를 검증한다. 저장 후 터치 복귀와 키보드 포커스에 따른 조작은 `apps/canvas/tests/browser/mobile-export.test.ts`에서 검증한다.

**데스크톱 Offcanvas의 스크롤.** 미리보기의 조작 영역과 설정 본문을 분리한다. 설정을 스크롤하면 미리보기는 같은 거리만큼 움직인다. 미리보기 높이를 `ResizeObserver`에서 받아 너비를 변경한 직후 높이를 조회하는 단계를 없앴다. 위치를 맞추고 키보드 포커스를 보이게 하는 데 화면 좌표를 사용한다. 모바일 시트는 [같은 본문 스크롤 영역](#모바일-내보내기-미리보기와-설정의-공통-스크롤)을 사용한다.

모바일 200% 글자 확대 검사는 본문을 시작으로 돌린 뒤 초기화 버튼을 누른다. 저장 오류 검사는 스크롤을 마친 위치에서 경고와 저장 버튼의 배치를 비교한다. 편집한 메모를 내보낼 때는 메모를 한 번 탭한 뒤 입력 포커스가 생겼는지 확인한다.

Chromium, Firefox와 Playwright WebKit에서 390×844와 844×390의 모바일 시트 및 1,200×480의 Offcanvas를 열었다. 설정 본문의 끝에서 저장 버튼에 접근했고 본문을 시작으로 돌리자 미리보기의 너비, 높이와 위치가 유지됐다. 확인한 화면에서 브라우저 오류가 발생하지 않았다.

#### 모바일 내보내기 미리보기와 설정의 공통 스크롤

이 절은 미리보기에서 시작한 세로 스와이프를 본문 스크롤에 사용하던 당시의 검증 기록이다. 최신 터치 동작은 [모바일 미리보기 시점과 시트 스크롤](#모바일-미리보기-시점과-시트-스크롤)을 따른다.

이미지 내보내기 시트에서 미리보기, 배율 슬라이더와 설정을 같은 본문 스크롤 영역에 둔다. 한 손가락으로 미리보기 위를 세로로 밀어 본문을 스크롤한다. 미리보기 안의 이미지를 드래그로 옮기는 조작은 보류한다. 배율 슬라이더, 핀치, 방향키, 초기화 및 저장은 기존 동작을 유지한다. [모바일 내보내기 UI](requirements.md#모바일-내보내기-ui)

이전 배치에서는 미리보기를 본문 위에 겹쳐 놓고 스크롤 이벤트가 전달된 뒤 위치를 바꿨다. Chromium의 390×844 터치 입력에서 실제 렌더링을 연속 캡처하자 본문과 미리보기의 상대 위치가 프레임에 따라 최대 8px 어긋났다. 모바일에서는 미리보기와 설정을 한 스크롤 영역의 자식으로 배치해 위치 추적 이벤트를 제거한다. 데스크톱 Offcanvas는 기존 조작 구조를 적용한다.

변경 후 Chromium의 390×844 터치 화면에서 미리보기에 키보드 포커스를 둔 채 화면을 밀었다. 비교 가능한 캡처 24장에서 미리보기, 배율 조절과 설정 사이의 상대 위치가 같았다. Chromium, Firefox, Playwright WebKit의 390×844 및 844×390에서 본문, 배율과 미리보기가 같은 거리만큼 움직였고 제목은 제자리에 남았다. 미리보기 방향키, 본문 휠, 한도 상세 복귀와 PNG 다운로드도 확인했다. [모바일 내보내기 브라우저 테스트](../../../apps/canvas/tests/browser/mobile-export.test.ts)

브라우저 테스트 74건, 단위 테스트 76건, ESLint, 타입 검사와 운영 빌드가 통과했다.

**터치 입력 순서 검증.** Chromium의 390×844 터치 에뮬레이션에서 HTML 시안의 미리보기는 한 손가락으로 밀 때 합성 이미지가 움직였다. 서비스에서 같은 조작을 하자 세로 입력은 본문을 105px 스크롤했고, 가로 입력에서는 본문과 미리보기 안의 이미지가 제자리에 있었다. 스크롤을 시작하기 전에 두 손가락을 벌리면 본문의 위치와 페이지 배율은 유지되고 미리보기 배율만 101%에서 274%로 올라갔다. 스크롤이 시작된 뒤 두 번째 손가락을 대면 미리보기 배율은 101%에 머물렀다. Android Chrome과 iOS Safari 실기기에서는 스크롤이 끝나는 지점의 반동과 두 손가락을 대는 순서에 따른 동작을 확인한다.

**400% 확대 상태의 스크롤 검증.** Chromium의 390×844 터치 에뮬레이션에서 미리보기 위를 한 손가락으로 밀어 본문을 110px 스크롤했다. 스크롤 위치가 바뀐 23개 프레임에서 미리보기 안의 이미지 위치와 크기, 미리보기와 배율 슬라이더 사이의 거리, 시트 제목의 위치가 모두 유지됐다. 같은 입력에서 HTML 시안은 미리보기 안의 이미지를 움직였다. 서비스는 [모바일 내보내기 UI](requirements.md#모바일-내보내기-ui)의 공통 스크롤과 드래그 보류 기준을 적용한다. 핀치 확대 전후의 PNG 바이트 비교를 포함한 모바일 내보내기 브라우저 테스트 19건이 통과했다.

JPG 미리보기를 400%로 확대해 320×480, 390×844, 844×390에서 다시 확인했다. Chromium은 미리보기 위의 터치 스와이프, Firefox와 Playwright WebKit은 같은 위치의 휠 입력으로 본문을 스크롤했다. 세 화면에서 미리보기와 배율 슬라이더가 본문과 같이 움직였고 시트 제목과 미리보기 내부의 이미지 위치 및 배율이 유지됐다.

운영 빌드를 Chromium에서 같은 세 화면 크기로 열고 PNG 미리보기 배율을 400%로 맞췄다. 미리보기 위에서 세로로 밀었을 때 본문과 미리보기는 같은 거리만큼 움직였다. 이동 거리는 화면 크기 순서대로 110px, 109px, 63px였다. 기록한 프레임에서 미리보기와 배율 슬라이더 사이의 간격, 미리보기 내부의 이미지 위치와 크기가 유지됐다. 본문 끝에 도달한 뒤 같은 방향으로 다시 밀었을 때도 세 화면에서 본문과 미리보기 위치가 유지됐다. 모바일 내보내기 브라우저 테스트 19건이 통과했다.

**Android 에뮬레이터의 터치 검증.** Android 14 에뮬레이터의 Chrome 113에서 412×773 CSS px로 열고 미리보기를 400%로 확대했다. 미리보기 위에서 운영체제 터치 입력으로 밀자 본문이 약 99px 스크롤됐다. 스크롤 위치가 바뀐 28개 프레임에서 미리보기와 배율 슬라이더 사이의 거리, 시트 제목 위치, 미리보기 안의 이미지 위치와 크기는 1 CSS px 이내로 유지됐다. 본문 끝에서 같은 방향으로 밀었을 때도 34개 프레임에서 본문 위치와 요소 간 거리가 유지됐다.

같은 Chrome에서 브라우저 터치 입력으로 두 손가락을 먼저 벌리자 미리보기만 100%에서 216%로 확대됐다. 한 손가락으로 스크롤이 시작된 뒤 두 번째 손가락을 대고 벌렸을 때에는 미리보기와 페이지 배율이 유지됐다. 기존 모바일 내보내기 브라우저 테스트 19건이 통과했다. 핀치 전후에 저장한 PNG 파일은 바이트 단위로 일치했다. Android Chrome과 iOS Safari 실기기에서의 반동과 핀치 확인은 [백로그](requirements.md#백로그)에 남아 있다.

#### 모바일 미리보기 시점과 시트 스크롤

변경 전 서비스에서는 미리보기 위에서 시작한 세로 스와이프로 본문을 스크롤했다. 최신 모바일 HTML 시안에서는 같은 입력으로 미리보기 안의 이미지가 움직였다. 미리보기와 배율 슬라이더 및 나머지 설정을 같은 본문에 두고, 미리보기 안의 시점 이동과 시트 본문 스크롤을 터치가 시작된 영역에 따라 구분했다. 본문을 스크롤할 때는 브라우저가 같은 영역에 있는 요소를 함께 움직인다. [모바일 내보내기 UI](requirements.md#모바일-내보내기-ui) [프런트엔드 개발 가이드](https://nwlee.com/codes/frontend.md)

- **변경 대상.** 미리보기의 터치 조작에서 한 손가락 시점 이동을 제공한다. 두 손가락 핀치, 배율 슬라이더, 방향키와 초기화 동작을 유지한다. 터치가 영역 밖으로 이동하거나 취소된 뒤에도 다음 터치가 지정된 영역에서 시작할 수 있어야 한다. 시점 이동 중에는 미리보기 이미지의 위치만 갱신하며 기존 포인터 입력과 크기 관찰을 재사용한다. [코드 구조](requirements.md#코드-구조)
- **본문 스크롤 검증.** 390×844와 320×480 세로 화면, 844×390 가로 화면에서 미리보기 바깥 본문을 밀어 저장 버튼까지 이동한다. 미리보기 칸과 배율 슬라이더의 이동 거리를 본문 이동 거리와 프레임별로 대조한다. 요소 사이의 간격과 미리보기의 시점 및 배율은 유지돼야 한다.
- **미리보기 조작 검증.** 미리보기 안에서 가로와 세로로 끌어 합성본의 시점이 이동하는지 확인한다. 본문 스크롤 위치, 미리보기 배율과 슬라이더의 화면 위치를 대조한다. 미리보기에서 시작한 터치가 바깥으로 나가는 경우, 본문에서 시작한 터치가 미리보기 위로 들어오는 경우와 한 손가락에서 두 손가락으로 전환하는 경우를 확인한다. 기본 배율과 400% 미리보기 배율에서 각각 실행한다. 페이지 자체 확대와 핀치 배율은 구분해 관찰한다.
- **기존 시나리오 갱신.** 미리보기 위를 밀어 본문을 스크롤한다고 가정하는 모바일 내보내기 검증을 위 동작으로 갱신한다. 본문 스크롤, 시점 이동과 핀치 뒤 저장한 PNG의 이름, 치수와 바이트를 첫 저장 파일과 비교한다. Android Chrome과 iOS Safari 실기기에서 스크롤 끝의 반동과 입력 영역 경계를 추가 확인한다. [모바일 내보내기 브라우저 테스트](../../../apps/canvas/tests/browser/mobile-export.test.ts)

**검증 결과.** 최신 390×844 모바일 시안과 서비스에서 같은 대각선 터치 입력을 미리보기 안에 보냈다. 기본 배율에서 합성본이 가로 26px, 세로 60px 이동했고 시트 본문의 스크롤 위치와 슬라이더 위치는 유지됐다. 서비스의 390×844, 320×480, 844×390에서 미리보기 배율 100%와 400%로 확인했다. 미리보기 바깥에서 시작해 그 위로 들어가는 스와이프에서 본문과 슬라이더가 같은 거리만큼 움직였고 프레임별로 측정한 미리보기와 슬라이더 사이 간격의 변화는 0px이었다. 세로와 가로 화면에서 한 손가락 이동 중 두 번째 손가락을 대고 벌리자 본문 위치를 유지한 채 배율이 100%에서 220%로 바뀌었다. 터치를 취소한 뒤 다시 끌 수 있었다.

Chromium 터치 에뮬레이션은 일부 가장자리 입력을 인접한 미리보기로 보정했다. 미리보기 바깥 설정과 바깥 여백에서 본문 스크롤을 확인했으며 실기기에서 가장자리 입력을 추가 확인한다. 조작 전후 PNG 파일은 바이트 단위로 같았다. 기존 모바일 내보내기 시나리오를 포함해 브라우저 테스트 74건과 단위 테스트 76건, ESLint, 타입 검사와 운영 빌드가 통과했다.

#### 미리보기 가장자리의 터치 대상과 본문 스크롤

412×773 CSS px인 Android 14 에뮬레이터의 Chrome 113에서 미리보기 왼쪽 가장자리는 16px에 있었다. 운영체제 터치로 왼쪽 8px와 12px 지점을 위로 밀자 Chrome은 시작 위치를 미리보기로 전달했다. 합성본만 약 116px 움직였고 본문은 그대로였다. 왼쪽 3px와 미리보기 아래 설정에서 시작하면 본문이 스크롤됐다. 390×844 최신 모바일 HTML 시안에서도 브라우저를 통해 보낸 왼쪽 여백 입력은 미리보기로 전달됐다. [모바일 내보내기 UI](requirements.md#모바일-내보내기-ui)

미리보기와 좌우 여백을 포함한 영역에서 키보드 조작을 제공한다. 손가락으로 미리보기를 이동하거나 확대할 수 있는 영역은 화면에 그려진 미리보기 안으로 한정한다. 미리보기 크기와 초기화 버튼의 위치, 방향키 조작 및 포커스 표시를 유지한다. [기본 기준](requirements.md#기본-기준) [코드 구조](requirements.md#코드-구조)

수정한 운영 빌드에서 Android 운영체제 터치로 왼쪽 8px와 12px, 오른쪽 8px 여백을 밀었다. 본문이 110~113 CSS px 움직였고 미리보기 안 합성본의 위치는 0.1px 이내에서 같았다. 양쪽 안쪽 경계에서 2px 안으로 들어간 지점에서 끌면 합성본만 움직였고 본문 위치를 유지했다. 두 경우 모두 페이지의 스크롤과 확대는 발생하지 않았다.

이미지와 메모 열 세트를 넣은 운영 빌드에서 CDP로 이동 입력 20회씩을 보내 변경 전 프레임을 측정했다. 설정 본문을 밀자 미리보기와 배율 슬라이더가 약 115px 함께 움직였고 상대 위치의 차이는 0.01 CSS px 미만이었다. 미리보기를 한 손가락으로 이동하거나 두 손가락으로 217%까지 확대하는 동안에는 본문 위치가 유지됐다.

조작별 프레임 콜백 타임스탬프 간격의 95백분위는 16.7ms였다. 핀치 네 차례 중 한 차례의 최대 간격은 50ms였다. 핀치 구간마다 React 트리 변경 반영 22회와 스타일 재계산 40회를 관찰했다. 50ms 간격의 원인과 실기기 프레임 표시 시각은 추가 확인이 필요하다. [정량 개선 기록](requirements.md#정량-개선-기록)

동일한 입력을 수정 후 반복하자 여백에서 시작한 동작도 본문을 약 115px 스크롤했고, 미리보기와 배율 슬라이더 사이 간격을 유지했다. 핀치 네 차례 가운데 한 차례의 프레임 콜백 간격은 95백분위와 최댓값이 33.3ms였다. 핀치 중 변경 반영 횟수와 스타일 재계산 횟수는 변경 전과 같았다.

브라우저 검사는 여백에서 미리보기 안으로 이어지는 스와이프를 검증한다. 반대 방향으로 경계를 지나는 미리보기 이동과 핀치, 조작 전후 PNG의 바이트 일치, 키보드 방향키와 포커스 복귀도 확인했다. 운영 빌드, ESLint, 타입 검사, 단위 테스트 76건과 브라우저 테스트 74건이 통과했다.

#### 모바일 내보내기 미리보기의 핀치 갱신

Android 14 에뮬레이터의 Chrome 113에서 1,920×1,080 이미지와 메모 열 세트를 열었다. 412×773 CSS px 화면에서 두 손가락 이동을 20회씩 입력했고 최종 배율은 217%였다. 배율 갱신을 프레임마다 예약하는 것만으로는 스타일 재계산 40회가 줄지 않았다. 이미지의 이동 위치와 확대율이 별도로 적용되기 때문이다. [UI 조작의 응답성과 렌더링](requirements.md#ui-조작의-응답성과-렌더링)

같은 프레임의 터치 입력을 모두 계산하고 화면에는 마지막 확대율과 위치를 함께 적용한다. 손을 떼는 시점에 대기 중인 값도 반영한다. 출력 파일, 시트 본문 스크롤, 입력과 함께 움직이는 확대 기준점 및 최종 배율은 유지한다. [모바일 내보내기 UI](requirements.md#모바일-내보내기-ui) [코드 구조](requirements.md#코드-구조)

같은 조건에서 핀치를 네 차례씩 반복했다. 스타일 재계산은 회당 40회에서 20회로 줄었고 React 트리 변경 반영은 22회로 같았다. 프레임 콜백 타임스탬프 간격의 95백분위는 전후 모두 16.7ms였다. 변경 전 최댓값은 16.7~66.7ms였고 변경 후 네 차례 모두 16.7ms였다.

최종 배율 217%와 미리보기 위치가 변경 전과 같았고, 시트의 스크롤 위치와 미리보기 및 배율 슬라이더의 간격도 유지됐다. 확대 기준점의 세로 위치는 계측한 프레임에서 0.01 CSS px 이내로 유지됐다. 실제 기기의 화면 표시 속도는 별도로 확인한다. [정량 개선 기록](requirements.md#정량-개선-기록)

이동 입력 20회를 네 개씩 연달아 전달한 조건도 세 차례 확인했다. 브라우저가 전달한 포인터 이동 이벤트는 회당 13~16개였다. 세 차례 모두 마지막 확대율 217%와 미리보기 위치를 유지했다.

기존 브라우저 시나리오에서는 두 손가락을 연속으로 벌린 직후 손을 떼고, 마지막 접촉 간 거리에 대응하는 배율과 조작 전후 PNG의 바이트 일치를 확인했다. [모바일 내보내기 브라우저 테스트](../../../apps/canvas/tests/browser/mobile-export.test.ts)

운영 빌드, ESLint, 타입 검사, 단위 테스트 76건과 브라우저 테스트 74건이 통과했다.

#### 미리보기 배율 변경 중 내보내기 설정 렌더링

모바일에서 미리보기를 핀치하거나 배율을 조절할 때 바뀐 합성본과 배율을 표시하고, 값이 그대로인 형식, 품질, 파일 정보와 저장 버튼의 재렌더링을 줄인다. 데스크톱 Offcanvas와 범위 편집도 포커스와 출력 크기를 유지해야 한다. [UI 조작의 응답성과 렌더링](requirements.md#ui-조작의-응답성과-렌더링) [이미지 파일로 저장](requirements.md#이미지-파일로-저장)

390×844 Chromium에서 한 손가락 이동과 두 손가락 핀치를 각각 세 번 실행한다. 바텀 시트, 설정 본문, 파일 정보와 미리보기의 렌더링 횟수를 비교한다. 본문 스크롤 위치 및 배율 표시 위치, 닫았다 다시 열었을 때의 배율과 내려받은 PNG의 바이트를 확인한다. 범위 편집, 형식 변경, 한도 상세와 초기화는 기존 브라우저 테스트로 검증한다. 조작과 렌더링을 브라우저에서 확인하므로 별도 단위 TDD를 적용하지 않는다.

390×844 모바일 시안에서 미리보기 안을 한 손가락으로 끌 때 배율이 유지됐고 두 손가락을 벌리자 100%에서 220%로 커졌다. 두 조작 모두 본문 스크롤과 배율 표시 위치가 유지됐다. 1,200×760 데스크톱 시안에서는 미리보기 위의 버튼으로 범위 편집을 열었다. 서비스 일반 미리보기의 상한은 400%를 유지한다. [모바일 내보내기 UI](requirements.md#모바일-내보내기-ui)

서비스의 배율 상태와 범위 상태는 닫았다 다시 열 때 복원하는 데도 쓰인다. 미리보기는 기존 배율 컨텍스트에서 새 값을 받고, 내보낼 내용이 같으면 범위 편집에 전달하는 변경 함수의 참조가 유지된다. 설정을 조립하는 컴포넌트는 입력이 같을 때 렌더링을 생략하므로 배율만 바꾸면 바텀 시트, 설정 본문과 파일 정보가 다시 렌더링되지 않는다.

계측용 운영 빌드에서 1,920×1,080 이미지 한 장을 사용하고 각 조작에 12번의 이동 입력을 보냈다. 변경 전후 세 번 모두 핀치당 바텀 시트, 설정 본문과 파일 정보의 렌더링이 각각 13회에서 0회로 줄었다. 배율 상태를 관리하는 컴포넌트와 미리보기는 핀치당 각각 13회였다. 한 손가락 이동에서는 미리보기와 배율 슬라이더가 각각 12회였다. 본문 스크롤과 배율 표시 위치는 그대로였고, 다시 열면 220%가 유지됐다. 조작 전후 51,176바이트 PNG를 비교해 파일 내용이 같은 것을 확인했다. 모바일 실기기의 프레임 지연은 별도로 확인한다.

운영 빌드, ESLint, 타입 검사, 단위 테스트 76건과 브라우저 테스트 74건이 통과했다. 브라우저에서 다른 탭의 편집으로 미리보기가 초기화되는 동작과 Offcanvas의 범위 적용, 포커스 복귀도 확인했다.

#### 미리보기 시점 이동 중 배율 조작부 렌더링

미리보기의 시점만 바뀌고 배율이 같으면 배율 슬라이더와 현재 배율 문구의 렌더링을 생략한다. 직접 슬라이더를 조작하거나 핀치하면 변경된 값을 반영한다. 내보내기 본문의 스크롤 위치, 미리보기 초기화와 저장 파일은 기존과 같아야 한다. [UI 조작의 응답성과 렌더링](requirements.md#ui-조작의-응답성과-렌더링) [모바일 내보내기 UI](requirements.md#모바일-내보내기-ui)

앞 절차와 같은 390×844 Chromium에서 한 손가락 이동과 핀치의 렌더링 횟수를 각각 세 번 비교한다. 데스크톱과 모바일의 시안에서 슬라이더와 숫자가 같은 위치에 남는지 확인한다. 기존 브라우저 테스트로 키보드, 배율 초기화와 범위 편집을 검증한다. 성능 차이는 브라우저에서 계측하므로 별도 단위 TDD를 적용하지 않는다.

배율 슬라이더와 현재 배율 문구를 같은 컴포넌트에 두고 표시할 값과 배율 변경 함수를 전달한다. 표시하는 값이 같고 호출할 함수가 그대로면 렌더링을 생략한다. 일반 미리보기와 범위 미리보기는 각자 쓰는 배율 상태와 입력 검증을 유지한다.

1,920×1,080 이미지를 넣은 계측용 운영 빌드에서 변경 전후 같은 드래그를 세 번씩 실행했다. 조작마다 12번의 이동 입력을 보냈다. 세 번 모두 한 손가락 이동 중 배율 슬라이더 렌더링이 12회에서 0회로 줄었다. 미리보기는 12회 렌더링돼 이동을 반영했다. 핀치에서는 배율 슬라이더가 13회에서 12회로 줄었고 220%를 표시했다. 시트를 다시 열자 220%가 복원됐고, 방향키와 End 입력은 배율을 갱신했다. 초기화 후에는 100%로 돌아왔다. 본문 스크롤과 배율 표시 위치는 그대로였으며 조작 전후 PNG는 바이트 단위로 같았다.

390×844 모바일 시안과 1,200×760 데스크톱 시안에서는 오른쪽 방향키 한 번에 배율이 100%에서 105%로 올라갔고 배율 문구의 세로 위치는 그대로였다. 이 절차에서 확인한 서비스 일반 미리보기의 방향키 조절 간격은 모바일 1%p, 데스크톱 25%p였다. 최신 기준은 [미리보기 배율 슬라이더의 조절 간격](#미리보기-배율-슬라이더의-조절-간격)에 기록한다. 모바일 실기기의 프레임 지연은 별도로 확인한다.

운영 빌드, ESLint, 타입 검사, 단위 테스트 76건과 브라우저 테스트 74건이 통과했다.

#### 미리보기 배율 슬라이더의 조절 간격

최신 데스크톱과 모바일 시안에서 슬라이더에 포커스를 두고 오른쪽 방향키를 두 번 누른 뒤 왼쪽 방향키를 눌렀다. 두 화면 모두 100%, 105%, 110%, 105% 순서로 표시했다. 서비스의 일반 미리보기 슬라이더도 5%p 단위를 사용한다. 일반 미리보기는 400%까지, 출력 범위 팝업은 300%까지 제공한다. [이미지 파일로 저장](requirements.md#이미지-파일로-저장)

기존 브라우저 시나리오에서 방향키의 기대값을 시안과 맞추고, 직접 조절한 배율이 닫았다 열어도 유지되는지와 내용 변경 후 초기화되는지를 검증한다. 일반 미리보기와 출력 범위 미리보기의 양 끝 배율, 핀치, 제목과 용량의 표시, 동일한 PNG 저장은 브라우저에서 확인한다.

Chromium, Firefox와 Playwright WebKit의 1,200×760 데스크톱 및 390×844 모바일에서 일반 미리보기는 `100%, 105%, 110%, 105%, 50%, 400%`를 표시했다. 데스크톱 출력 범위 조절에서도 같은 순서로 조절됐고 End에서는 300%를 표시했다. 모든 배율에서 문구의 세로 위치는 같았다. Chromium에서 모바일 시안과 서비스에 같은 핀치 입력을 보내자 두 화면 모두 배율 문구는 213%, 슬라이더 눈금은 215%였고 오른쪽 방향키를 누르면 220%를 표시했다.

운영 빌드, ESLint, 타입 검사, 단위 테스트 76건과 브라우저 테스트 74건이 통과했다. 브라우저 검사에서는 닫았다 열었을 때 배율 복원, 다른 탭에서 편집한 뒤 초기화, 데스크톱 범위 적용 및 모바일 미리보기 조작 전후 PNG 바이트 일치를 확인했다.

#### 내보내기 미리보기 배율 행의 정렬

배율 레이블, 트랙, 현재값과 데스크톱 초기화 버튼을 한 줄에서 Flexbox로 가운데 정렬한다. 현재값에는 공통 글자 크기와 숫자 너비를 적용한다. 현재값이 두 자리에서 세 자리로 바뀌어도 트랙 너비를 유지한다. 모바일 트랙의 터치 높이는 44px로 유지한다. [UI 기본 기준](requirements.md#기본-기준) [모바일 내보내기](elements.md#이미지-내보내기-바텀-시트)

390×844, 320×480과 844×390 Chromium 운영 빌드에서 시안과 미리보기의 위치 및 크기가 일치했다. 기존 모바일 배율 숫자는 13px였고 트랙의 보이는 오른쪽 끝은 390×844에서 시안보다 약 15px 안쪽이었다. 수정 후 숫자는 시안과 같은 12px였고 트랙의 오른쪽 끝 차이는 약 1px였다.

320×480에서 글자를 200%로 키우면 한 줄에 텍스트가 차지하는 폭 때문에 트랙 너비가 약 25px로 줄었다. 배율 조작 영역이 좁으면 레이블과 현재값을 첫 줄에 두고 트랙에 둘째 줄 전체를 배정한다. 같은 Chromium 화면에서 트랙 너비는 254px였다. 확대 글자 시나리오에는 트랙 양쪽의 서로 다른 위치를 탭해 배율을 선택하고 초기화한 뒤 저장까지 실행하는 검증을 추가한다.

세 크기에서 한 손가락으로 끌고 두 손가락으로 전환한 뒤 한 손가락으로 다시 끌었다. 배율은 200%로 바뀌었고 시트 본문의 스크롤 위치, 미리보기 프레임과 배율 행은 그대로였다. 조작 전후에 저장한 PNG 바이트가 일치했다.

Chromium, Firefox와 Playwright WebKit에서 배율을 키보드로 50%, 55%, 400%로 바꿔도 배율 숫자와 트랙에 배정된 너비는 같았다. 데스크톱 출력 범위 팝업에서는 300%까지 조절했고, 취소하면 팝업을 열었던 버튼으로 포커스가 돌아왔다. 320×480에서 글자가 두 배일 때는 세 브라우저에서 화면을 탭해 두 배율을 선택하고 PNG를 저장했다.

브라우저 테스트 74건, 단위 테스트 76건, ESLint, 타입 검사와 운영 빌드가 통과했다.

#### 페이지를 확대한 상태의 모바일 내보내기 시트

390×844에서 시안을 열고 페이지를 200%로 확대하자 내보내기 시트의 닫기 버튼이 보이는 영역 밖에 있었다. 서비스에서도 시트 높이는 보이는 영역에 맞았으나 너비가 390px로 남아 닫기 버튼이 가려졌다. 내보내기 시트는 목록에서 검증한 배치 방식을 재사용해 현재 보이는 영역의 너비, 왼쪽과 아래쪽에 맞춘다. 내보내기 모달이 공용 화면 관찰을 연결한다. [모바일 내보내기 UI](requirements.md#모바일-내보내기-ui), [프런트엔드 개발 가이드](https://nwlee.com/codes/frontend.md)

Chromium의 390×844, 320×480과 844×390에서 페이지를 200%로 확대해도 44×44px 닫기 버튼이 모두 보였다. 미리보기 위에서 한 손가락으로 밀면 미리보기 배율은 100%를 유지하고 본문은 41px 스크롤됐다. 390×844에서 미리보기 안의 핀치는 페이지 배율 200%를 유지하며 미리보기 배율만 212%로 올렸다. 한도 상세를 열고 돌아온 뒤 저장한 PNG는 확대 전 파일과 바이트가 일치했다.

운영 빌드, ESLint, 타입 검사, 단위 검사 76건과 브라우저 검사 74건이 통과했다.

#### 모바일 내보내기 설정의 첫 스와이프 검증

320×480에서 긴 제목의 프로젝트로 내보내기 시트를 열고 곧바로 스와이프한 검사가 전체 브라우저 테스트에서 두 번 실패했다. 같은 검사를 단독으로 세 번 실행했을 때는 통과했다. 전체 실행 중 실패한 스와이프는 이후에도 스크롤 위치를 바꾸지 않았다.

합성 이미지가 나타난 뒤 시트의 설정 본문에서 Chromium의 터치 스크롤 제스처를 실행한다. 브라우저가 손가락 이동 이벤트를 시간에 따라 생성하도록 하고, 설정 본문이 스크롤될 때까지 기다린다. 제목이 제자리에 남아 있는지 확인하고 기존 파일 형식 및 저장 버튼 접근 검사와 닫은 뒤 포커스 복귀 검사를 실행한다. [모바일 내보내기 브라우저 테스트](../../../apps/canvas/tests/browser/mobile-export.test.ts)

수정한 320×480 시나리오를 단독으로 세 번 실행했다. 세 번 모두 통과했으며 전체 브라우저 테스트 73건도 통과했다. 단위 테스트 76건, ESLint, 타입 검사와 운영 빌드가 통과했다.

#### 내보내기 미리보기의 배율과 시점 초기화

[이미지 파일로 저장](requirements.md#이미지-파일로-저장)에 따라 내보낼 이미지나 메모가 바뀌면 미리보기 배율과 시점을 초기화한다. Offcanvas, 모바일 시트와 출력 범위 팝업은 기존 조작 순서와 포커스를 유지한다.

내보내기 기능 안에서 미리보기들이 같은 내보내기 상태를 읽도록 구성하고 `contentKey`와 배율 제어 Props를 제거했다. 출력 범위 팝업은 자르기 미리보기를 자식 요소로 받아 제목과 조작 버튼을 배치한다. 드래그와 핀치 상태는 해당 미리보기에서 관리한다. 내보낼 내용이 바뀌면 이전 시점을 버리되 조작 중인 요소는 화면에 남아 있다. [코드 구조](requirements.md#코드-구조)

모바일 브라우저 테스트에서 시트를 닫았다 열면 배율이 유지되는지, 다른 탭에서 이미지 너비를 바꿨다가 원래 값으로 되돌리면 배율이 100%로 복귀하고 이전 시점이 다시 나타나지 않는지 확인했다. 두 변경에서 미리보기 포커스가 유지됐으며 저장한 PNG 치수도 표시값과 일치했다. 데스크톱 브라우저 테스트는 범위 팝업을 여닫을 때의 포커스 복귀, 범위 적용 및 취소 결과를 확인한다.

Chromium에서 1,200×760 데스크톱 시안과 390×844 모바일 시안을 서비스와 같은 화면 크기로 열었다. 시안과 서비스 모두에서 슬라이더로 배율을 바꾼 뒤 초기화 버튼을 누르면 100%로 돌아왔다.

#### 내보내기 초기화 버튼과 형식 선택 표시

데스크톱 출력 범위 팝업의 `미리보기 초기화`는 시안의 기본 배경, 마우스와 누름 상태의 반투명 배경, 키보드 포커스 테두리를 표시한다. Chromium 1,200×760에서 기본 배경과 마우스를 올린 상태의 배경이 시안과 일치했다. Tab으로 이동하면 같은 색의 2px 테두리가 버튼 바깥으로 3px 떨어져 나타났다.

모바일에서는 미리보기와 배율 도구 사이, 배율 도구와 형식 설정 사이의 간격을 조정했다. Chromium에서 390×844 및 320×480의 세로 시트와 844×390의 가로 시트를 열었을 때 `파일 형식` 레이블의 세로 위치와 세 버튼의 가로 배치가 각 시안과 일치했다. 보이는 버튼 바탕은 39px 높이이며 44px 터치 영역 안에서 세로 가운데에 놓인다.

데스크톱과 모바일 모두 PNG, SVG와 JPG에 같은 너비를 배정한다. 모바일 200% 글자 확대 검사는 설정을 스크롤해 품질을 변경하고 미리보기 초기화와 저장을 실행했다. 색과 간격을 화면에서 대조한 뒤 데스크톱과 모바일의 내보내기 브라우저 테스트 28건을 통과했다. [HTML 시안 적용 기준](requirements.md#html-시안-적용-기준)

#### 데스크톱 내보내기 미리보기의 크기와 너비 변경

데스크톱 시안에 맞춰 미리보기 높이, 배율 행의 높이와 간격, 파일 형식 버튼의 높이와 사이 간격을 조정했다. Chromium에서 1,200×480과 1,440×900의 시안과 서비스를 열었다. 미리보기 높이는 각각 110.39px와 182px였고 배율 행은 두 조건에서 모두 30px였다. 형식 버튼의 높이는 39px, 버튼 사이 간격은 5px였으며 상단 위치는 서비스가 시안보다 0.5px 높았다. [데스크톱 내보내기 UI](elements.md#내보내기-offcanvas와-출력-범위-조절)

패널 경계를 끌면 미리보기와 본문의 너비가 함께 바뀐다. 공통 여백으로 미리보기의 위쪽과 왼쪽을 정렬하고, 스크롤바가 차지하는 공간을 반영한 본문 너비를 `ResizeObserver`에서 받는다. Chromium의 1,200×480 개발 화면에서 기본 너비 400px에서 496px까지 포인터를 여덟 번 이동시켰다. 너비 변경 중 미리보기 위치를 맞추기 위한 사각형 조회가 16회에서 0회로 줄었다. 미리보기 내부에 포커스가 돌아올 때 화면 밖으로 잘린 조작을 다시 보이게 하는 좌표 계산은 유지한다. [코드 구조](requirements.md#코드-구조)

Chromium, Firefox와 Playwright WebKit의 1,200×480에서 너비 조절 뒤 미리보기와 저장 버튼의 양쪽 끝이 맞았다. Chromium에서는 스크롤바가 차지하는 11px를 포함해 확인했다. 400% 미리보기에서 아래 방향키를 누르면 이미지가 32px 위로 움직였고 본문 위치는 유지됐다. 본문에 포커스를 두고 End를 누르면 미리보기와 설정이 함께 이동했다. 세 브라우저에서 PNG 저장과 Escape 포커스 복귀를 확인했다.

브라우저 테스트 74건, 단위 테스트 76건, ESLint와 타입 검사가 통과했다. 마지막 형식 버튼 간격 조정 뒤 데스크톱 내보내기 테스트 9건과 운영 빌드를 다시 통과했다. [데스크톱 내보내기 브라우저 테스트](../../../apps/canvas/tests/browser/export.test.ts)

#### 데스크톱 미리보기의 자르기와 초기화 버튼

Offcanvas의 `출력 범위 조절`과 범위 팝업의 `미리보기 초기화`에 같은 데스크톱 버튼 스타일을 적용했다. 두 버튼은 미리보기 오른쪽 위에 놓이며, 38px 버튼 안에 18px 아이콘을 표시한다. 배경과 그림자, 포커스 표시를 같은 규칙에서 관리한다. [내보내기 Offcanvas와 출력 범위 조절](elements.md#내보내기-offcanvas와-출력-범위-조절)

Chromium의 1,200×760에서 두 버튼의 위치, 크기, 선 굵기와 그림자를 시안과 대조했다. 기본 상태, 마우스를 올렸을 때, 누르는 동안과 키보드 포커스 상태도 일치했다. 시안과 서비스에서 Enter로 범위 팝업을 열고 취소하면 조절 버튼으로 포커스가 돌아왔다. 300%로 확대한 팝업에서 초기화 버튼을 누르면 100%로 돌아왔다. 데스크톱과 모바일 내보내기 브라우저 테스트 28건 및 운영 빌드가 통과했다.

#### 데스크톱 출력 범위 변을 조절할 때의 좌표 조회

출력 범위의 변을 잡을 때 미리보기의 실제 표시 영역은 한 번 읽는다. 표시 영역과 이미 알고 있는 출력 사각형의 위치 및 크기로 포인터와 각 변의 거리를 구한다. 이전에는 SVG 변을 찾는 좌표와 배율을 계산하는 좌표를 각각 읽었다. 드래그를 시작했을 때의 배율로 이동을 계산하고 기존 적용과 취소 흐름을 사용한다. [코드 구조](requirements.md#코드-구조)

Chromium에서 1,200×760과 1,024×480 데스크톱 시안의 출력 범위 팝업을 열고 모서리 드래그를 확인했다. 서비스는 같은 크기의 화면에서 네 변과 오른쪽 아래 모서리를 각각 19px 움직였다. 기존 범위 조절 테스트에서 팝업의 적용과 취소, 초점 복귀, 미리보기 이동과 범위 변경이 분리되어 있는지 확인한다. [데스크톱 내보내기 브라우저 테스트](../../../apps/canvas/tests/browser/export.test.ts)

Chromium, Firefox와 WebKit에서 네 변의 좌표 조회는 드래그를 시작할 때마다 두 번에서 한 번으로 줄었다. 모서리 조절은 한 번이었다. 기본 424×376px에서 네 변과 오른쪽 아래 모서리를 각각 같은 방향으로 움직였을 때 두 화면 모두 변경 전후의 출력 치수가 같았다.

#### 모바일 미리보기 핀치의 중심 좌표

모바일 바텀 시트의 핀치는 두 손가락 사이를 기준으로 합성본을 확대한다. 미리보기의 크기와 위치가 유지되는 동안 중심 좌표를 재사용한다. 시트 크기, 본문 스크롤 또는 미리보기 위치가 달라지면 좌표를 갱신한다. 시트가 움직이는 전환 중에도 현재 위치를 사용한다. 핀치를 마치거나 내보낼 내용이 바뀌면 관찰과 입력 구독을 정리한다. [코드 구조](requirements.md#코드-구조)

Chromium의 390×844 및 844×390 화면에서 100%로 시작한 미리보기에 포인터 이동 24회를 전달했다. 중간에 설정 본문을 24px 스크롤했으며, 변경 전후 합성본의 위치와 크기 및 최종 배율 200%가 같았다. 미리보기의 `getBoundingClientRect()` 호출은 각 화면에서 24회에서 2회로 줄었다. 시트를 세로로 움직이는 전환과 핀치를 겹친 별도 검사에서는 전환 중 표본 9건에서 현재 미리보기 위치와 핀치에 사용한 위치가 일치했다.

#### 편집 캔버스의 터치 좌표 재사용

편집 캔버스와 내보내기 미리보기는 표시 영역의 위치와 크기를 추적하는 공용 입력 모듈을 사용한다. 편집 캔버스에서는 첫 접촉에서 관찰을 시작하고 마지막 접촉을 놓거나 작업면이 닫히면 정리한다. 이 좌표는 화면 이동, 핀치와 탭 위치 판정에 사용한다. [코드 구조](requirements.md#코드-구조)

Chromium의 390×844 및 844×390에서 한 손가락 이동과 두 손가락 확대를 각각 포인터 이동 12회로 재현했다. 편집 화면 쪽 사각형 조회가 이동에서 13회에서 2회로, 핀치에서 14회에서 2회로 줄었다. 두 화면에서 이미지의 이동 및 확대 결과는 변경 전후 픽셀 위치와 크기가 같았다. 작업면을 도중에 7px와 5px 옮겼을 때 새 위치가 반영됐다. 공용화 뒤 내보내기 미리보기의 설정 본문을 스크롤하며 다시 핀치했을 때도 이전과 같은 픽셀 위치와 배율이 나왔다. 전체 브라우저 테스트 65건이 통과했다.

#### 같은 크기의 첫 통지에서 좌표 재사용

390×844 Chromium에서 캔버스 이동과 핀치를 각각 세 번 실행했다. 첫 접촉에서 화면 사각형을 읽은 뒤 `ResizeObserver`가 같은 390×844 크기를 알렸다. 다음 포인터 입력에서 사각형을 다시 읽어 조작당 두 번 조회했다. `offsetX`와 `offsetY`도 Chromium에서 레이아웃을 갱신할 수 있으므로 조작 도중 좌표를 얻는 수단으로 교체할 이점이 없다. [코드 구조](requirements.md#코드-구조) [정량 개선 기록](requirements.md#정량-개선-기록)

처음 읽은 화면 사각형과 통지된 요소 크기가 같으면 좌표를 재사용한다. 실제 크기, 스크롤, 시트 이동과 창 위치가 바뀔 때는 다시 확인한다. 조작 전후의 조회 횟수, 이미지 픽셀 위치와 배율을 비교한다. 모바일 내보내기 시트의 미리보기 이동과 핀치, 캔버스 선택과 크기 조절은 기존 브라우저 검사로 확인한다.

같은 128×96 이미지를 올린 계측용 운영 빌드에서 한 손가락 이동과 두 손가락 핀치를 각각 세 번 반복했다. 조작당 이동 입력 12회가 각각 포인터 이벤트 12건과 24건으로 전달됐다. 크기가 같은 화면에서는 앱의 좌표 조회가 조작당 2회에서 1회로 줄었다. 입력 도중 작업면을 12px 줄이고 오른쪽으로 6px 옮긴 경우에는 새 좌표를 읽었고 조회 횟수는 3회에서 2회로 줄었다. 정상 및 중간 크기 변경 조건에서 마지막 이미지 픽셀 위치와 치수는 변경 전후에 일치했다. 캔버스 영역의 렌더링은 한 손가락 이동 13회와 핀치 14회로 같았다. 이 측정은 앱의 공용 좌표 조회를 세며 Konva 내부 처리와 실기기 프레임 시간은 포함하지 않는다.

최신 데스크톱과 모바일 시안에서 화면 이동 도구를 누른 뒤 마우스와 한 손가락으로 각각 끌어 작업면의 이미지 이동을 확인했다. 운영 빌드, ESLint, 타입 검사, 단위 테스트 76건과 브라우저 테스트 74건이 통과했다. 모바일 내보내기 미리보기를 움직이거나 확대해도 본문 스크롤과 저장할 PNG는 유지됐다.

#### 내보내기 미리보기의 투명 배경과 범위 밖 음영

데스크톱 Offcanvas와 모바일 바텀 시트의 PNG 및 SVG 미리보기에는 시안에서 확인한 연한 회분홍 체크무늬를 표시한다. JPG는 흰색으로 표시한다. 데스크톱 출력 범위 팝업은 같은 체크무늬 위에 반투명 음영을 더해 사각형 밖을 구별한다. [내보내기 설정과 저장](elements.md#내보내기-설정과-저장)

Chromium에서 1,200×760 데스크톱 시안과 390×844 모바일 시안을 서비스와 대조했다. PNG 및 SVG 미리보기 바탕의 두 색과 16px 반복 간격, JPG의 흰색이 일치했다. 데스크톱 출력 범위 팝업의 사각형 밖에서도 표본 픽셀의 색이 시안과 같았다. 합성본의 투명도, 메모 배경색과 파일 형식 전환을 포함한 기존 내보내기 브라우저 테스트 28건이 통과했다.

#### 빈 편집 캔버스의 이미지 추가 버튼

빈 캔버스의 이미지 아이콘, 안내 문구와 `이미지 추가`를 화면 가운데에 배치했다. Chromium에서 데스크톱 시안 1,200×760 및 1,024×480, 모바일 시안 390×844, 844×390 및 320×300을 대조했다. 버튼은 데스크톱에서 높이 38px, 모바일에서 44px로 표시됐다. 안내 문구와 버튼의 간격은 9px이며 버튼의 바탕색, 글자색과 아이콘 선 굵기가 시안과 같았다. [편집기 상단과 작업면](elements.md#편집기-상단과-작업면)

키보드 포커스 선은 시안과 같이 2px 두께를 사용하고 버튼에서 3px 띄웠다. 어두운 캔버스와 구분하기 위해 서비스의 밝은 선 색을 유지했다. 작업면과의 대비는 7.94:1이며 시안의 선 색은 2.40:1이었다. 320×300에서 글자를 두 배로 키웠을 때도 안내와 버튼이 하단 도구 위에 표시됐다. 가운데 버튼을 탭해 첫 이미지를 추가했다.

#### 이미지 선택 보조선의 React 키

선택선과 사진의 대비가 낮으면 해당 변의 일부에 밝거나 어두운 보조선을 표시한다. 같은 좌표가 계산되어도 각 변에서 읽은 표본을 구별할 수 있어야 한다. [코드 구조](requirements.md#코드-구조)

선택한 이미지의 너비를 IndexedDB에 양수 `5e-324`로 저장하고 새 리비전을 반영하자 Chromium에서 위치가 `0,0,0,0`으로 겹친 보조선에 React 중복 키 경고가 일곱 번 발생했다. 보조선을 변과 그 변의 표본 순서로 구별한다. 좌표와 보조선 색을 계산하는 기준은 유지했다.

Chromium, Firefox와 WebKit에서 같은 저장값이 화면에 반영됐고 중복 키 경고는 발생하지 않았다. 일반 치수로 돌아간 뒤 속성 패널에서 너비를 300px로 수정해 저장했다.

#### HTML 시안에서 확인한 사용자 조작과 브라우저 테스트

1,200×760 데스크톱과 390×844 모바일에서 프로젝트 목록과 편집기 HTML 시안을 각각 열어 조작했다. [HTML 시안 적용 기준](requirements.md#html-시안-적용-기준)과 [테스트 코드](requirements.md#테스트-코드)에 따라 실제 서비스에서 입력과 관찰할 결과를 다음과 같이 검증한다.

- **프로젝트 목록**. 대소문자가 다른 검색 대상 두 건과 일치하지 않는 한 건이 있을 때, 앞뒤 공백이 붙은 이름 검색과 생성 날짜순을 함께 확인하면 일치하는 카드 두 장이 처음 생성된 순서대로 표시된다. 필터 안에서 `초기화`한 후 데스크톱 팝오버 밖을 클릭하거나 모바일 시트의 `필터 닫기`를 탭하면 이전 검색 결과를 유지하고 필터 버튼으로 포커스가 돌아온다. 다시 열어 이전 검색어와 정렬을 확인한다. `초기화` 다음에 `확인`을 누르면 최신 업데이트순으로 전체 카드와 개수가 복원된다. 목록의 검색 결과 없음 및 즉시 초기화는 기존 검사를 함께 실행한다. [목록 브라우저 테스트](../../../apps/canvas/tests/browser/project-list.test.ts)
- **빈 캔버스와 첫 이미지**. 새 프로젝트에서는 화면 가운데의 `이미지 추가`와 도구 모음의 이미지 추가를 모두 찾을 수 있고 내보내기는 비활성화된다. 데스크톱에서 Enter로, 모바일에서 탭으로 가운데 버튼의 파일 선택을 연다. 파일을 선택하지 않으면 빈 상태를 유지한다. 실제 PNG를 선택하면 작업면에 그려지고 빈 상태 안내가 사라지며 내보내기 미리보기를 열 수 있다. 320×300에서 글자를 두 배로 키워도 파일 조작과 하단 도구 사이에서 같은 흐름을 실행한다. [편집 브라우저 테스트](../../../apps/canvas/tests/browser/inspector.test.ts)
- **모바일 제목과 메모**. 제목 옆 연필을 탭하면 기존 제목이 선택되고 같은 영역에 입력란을 표시한다. 빈값이나 공백만 입력하면 완료를 비활성화한다. 완료를 탭하면 연필로 포커스가 돌아오고 목록에서 같은 프로젝트를 다시 열어 바꾼 제목을 확인한다. 메모 선택을 해제한 상태에서는 한 번 탭으로 입력란에 포커스를 옮긴다. 입력을 마친 뒤 한 번 탭해 다시 열면 저장한 문장이 남아 있다. 데스크톱 메모는 기존 더블클릭 테스트로 확인한다. [제목 브라우저 테스트](../../../apps/canvas/tests/browser/project-title.test.ts) [편집 브라우저 테스트](../../../apps/canvas/tests/browser/inspector.test.ts)
- **데스크톱 Offcanvas**. 배경의 이미지 추가 위치를 클릭해도 파일 선택을 열지 않고 패널을 유지한다. 키보드로 다시 열면 닫기 버튼에 포커스가 놓인다. `Shift+Tab`과 `Tab`으로 닫기와 너비 조절점 사이를 순환하고 `Escape`를 누르면 내보내기 버튼에 포커스가 돌아온다. 기존 범위 적용과 취소 검사도 실행한다. [데스크톱 내보내기 브라우저 테스트](../../../apps/canvas/tests/browser/export.test.ts)
- **모바일 시트와 저장 파일**. 시트 손잡이와 설정 스크롤, 이미지와 메모 탭, 파일 메뉴의 ZIP 다운로드는 기존 검사로 확인한다. 내보내기 시트에서 PNG를 저장한 뒤 미리보기 바깥 본문을 직접 스크롤해 미리보기로 돌아간다. 미리보기 안에서 한 손가락으로 시점을 옮기거나 두 손가락으로 배율을 조절할 때는 본문의 위치를 유지한다. 다시 받은 PNG의 치수와 바이트가 같은지 확인한다. 파일 한도 상세에서 돌아오면 한도 버튼에, 시트를 닫으면 내보내기 버튼에 포커스가 돌아온다. [편집 브라우저 테스트](../../../apps/canvas/tests/browser/inspector.test.ts) [모바일 내보내기 브라우저 테스트](../../../apps/canvas/tests/browser/mobile-export.test.ts)

HTML 시안에서는 화면 상태, 조작과 전환을 확인한다. 이미지 디코딩, 프로젝트 저장과 다운로드 파일 확인은 서비스의 브라우저 테스트에서 실행한다. 화면 모서리, 아이콘, 색과 간격은 두 화면을 열어 별도로 대조한다.

브라우저 테스트 7건을 추가하고 데스크톱 Offcanvas 테스트에 키보드 조작을 보강했다. Chromium 브라우저 테스트 72건과 단위 테스트 76건, ESLint, 타입 검사와 운영 빌드가 통과했다.

#### 글자를 키운 짧은 모바일 화면의 이미지 추가

320×240에서 글자를 두 배로 키우면 하단 도구가 빈 캔버스의 가운데 버튼을 가렸다. 기존 브라우저 테스트에 해당 크기를 추가해 버튼이 하단 도구와 겹치면서 검사가 실패하는 것을 확인했다. [HTML 시안 적용 기준](requirements.md#html-시안-적용-기준)

모바일 작업면의 높이가 줄면 빈 상태를 상단 파일 조작과 하단 도구 사이에 배치한다. 안내가 들어갈 폭을 확보하도록 세로 공간이 특히 짧을 때만 안내 묶음의 좌우 여백을 줄인다. 공용 이미지 추가 버튼과 파일 선택 동작을 재사용했다. 배치를 위해 JavaScript로 좌표를 조회하지 않는다. [코드 구조](requirements.md#코드-구조)

글자 크기 200%인 320×240, 320×300, 390×300 및 568×240에서 Chromium, Firefox와 WebKit의 터치 에뮬레이션으로 가운데 버튼을 탭해 파일 선택을 열었다. 320×240에서 제목을 편집 중일 때도 안내와 버튼은 상단 파일 조작과 하단 도구 사이에 표시됐다. Chromium 브라우저 테스트에서 320×240의 빈 프로젝트에 실제 PNG를 추가하고 내보내기 미리보기를 열었다. 1,200×760, 1,024×480, 390×844, 844×390과 320×300의 기본 글자 크기에서는 시안에서 확인한 가운데 배치를 유지했다. [편집 브라우저 테스트](../../../apps/canvas/tests/browser/inspector.test.ts)

#### 프로젝트 카드의 수직 배치와 필터 입력

Chromium에서 1,200×760 데스크톱, 390×844, 320×360 및 844×390 모바일 목록 시안을 열고 서비스와 대조했다. 첫 카드가 시안보다 데스크톱에서 5.5px, 모바일에서 11.5px 위에 표시됐다. 상단 도구와 결과 개수 사이 여백, 개수와 카드 사이 여백, 제목과 수정 시각의 글자 크기 및 간격을 조정한다. 카드의 미리보기 크기와 한 화면에서 같은 카드 높이는 유지한다. [프로젝트 목록 UI](requirements.md#프로젝트-목록-ui)

데스크톱 필터 검색 입력의 높이는 36px에서 44px로 맞춘다. 모바일 필터는 바깥 목록에 불투명도 61%의 어두운 갈색 오버레이를 표시한다. 배경색, 시트 모서리, 제목과 입력의 간격, 확인 버튼의 바탕과 모서리를 시안에 맞춘다. 모바일의 닫기 버튼과 하단 동작에는 44px 높이의 터치 영역을 확보한다. [코드 구조](requirements.md#코드-구조)

변경 뒤 기본 글자 크기에서 첫 카드의 상단은 데스크톱 115px, 모바일 103px이었다. 카드 높이, 제목 및 수정 시각 위치와 두 검색 입력의 높이가 시안과 같았다. 모바일 390×844에서는 필터 시트 상단 543px, 검색 입력 상단 639.5px와 확인 버튼 상단 784px가 각각 일치했다. 기존 검증에서 검색, 세 정렬 순서, 닫기 후 적용값과 포커스 복귀, ZIP 복원과 같은 높이의 카드 미리보기를 확인한다. [목록 브라우저 테스트](../../../apps/canvas/tests/browser/project-list.test.ts)

Chromium, Firefox와 WebKit에서 844×390 모바일 및 글자 크기 200%의 320×240 모바일과 780×300 데스크톱을 열었다. 세 조건 모두에서 검색과 정렬을 적용하고 필터 버튼에 포커스가 돌아오는 것을 확인했다. Chromium 브라우저 테스트 73건, 단위 테스트 76건, ESLint, 타입 검사와 운영 빌드가 통과했다.

#### 프로젝트 카드의 제목, 셰브런과 미리보기 상태 아이콘

두 목록 시안과 서비스의 카드 여섯 개를 Chromium에서 비교했다. 769px, 900px, 1,050px, 1,200px와 1,440px 데스크톱 및 320×480, 390×844와 844×390 모바일에서 카드 높이와 열 배치는 일치했다. 1,200×760 및 390×844에서는 같은 제목의 표시 폭이 시안보다 약 10px 넓었다. 셰브런은 시안보다 1px 위에 있었고, 포인터로 카드를 가리켜도 강조색으로 바뀌지 않았다. 빈 미리보기 아이콘은 시안의 27px보다 3px 작았다. [프로젝트 목록 UI](requirements.md#프로젝트-목록-ui)

카드의 제목 자간, 텍스트와 셰브런 사이 간격, 두 요소의 강조색과 셰브런 위치를 맞췄다. 목록의 상태 아이콘 크기와 선 두께를 카드 미리보기 상태에도 적용했다. 공용 미리보기 컴포넌트, 카드 링크와 캔버스 합성 규칙을 재사용한다. [프로젝트 카드 명세](elements.md#프로젝트-카드)

변경 뒤 같은 제목의 표시 폭, 셰브런 위치와 강조색, 빈 미리보기 아이콘 크기와 선 두께가 두 시안과 일치했다. 여덟 화면에서 같은 높이와 열 배치가 유지됐다. 기본 글자 크기를 두 배로 키운 1,440×900과 320×480에서도 카드 높이가 같았고 가로 스크롤이 생기지 않았다. 카드 링크의 접근 가능한 이름에서 긴 제목 전체를 확인했다. 데스크톱 Enter와 모바일 탭으로 편집기를 열고 뒤로 가기로 목록에 복귀했으며 중복 React 키 경고는 발생하지 않았다.

기존 Chromium 브라우저 테스트 74건, 단위 테스트 76건, ESLint, 타입 검사와 운영 빌드가 통과했다. 목록 브라우저 테스트에는 검색과 정렬, 카드 높이, 캔버스 합성 미리보기와 ZIP 복원이 포함된다. [목록 브라우저 테스트](../../../apps/canvas/tests/browser/project-list.test.ts)

#### 목록 필터, 내보내기 시트와 출력 범위의 회귀 시나리오

Chromium에서 네 HTML 시안을 열었다. 데스크톱 목록은 필터 팝오버, 데스크톱 편집기는 Offcanvas와 출력 범위 팝업까지 열었다. 모바일 목록에서는 필터를 열고 닫았으며, 모바일 편집기에서는 이미지 속성 및 내보내기 시트를 열었다. 다음 세 조작을 서비스의 브라우저 테스트에서 확인한다. [HTML 시안 적용 기준](requirements.md#html-시안-적용-기준)

- **모바일 프로젝트 목록.** 390×540 화면에 스크롤이 필요한 목록을 만들고 필터를 연다. 시트 위로 보이는 카드에 스와이프해도 카드가 움직이지 않고 같은 목록에 머문다. 필터를 닫아 필터 버튼으로 포커스가 돌아온 뒤 같은 위치에서 같은 방향으로 스와이프하면 목록이 움직인다. [프로젝트 목록 브라우저 테스트](../../../apps/canvas/tests/browser/project-list.test.ts)
- **모바일 내보내기.** 390×844 화면에서 손잡이를 위로 끌어 전체 화면으로 펼치고 아래로 끌어 기본 높이로 돌아온다. 시트가 이동하는 중과 손을 뗀 뒤에 미리보기 높이가 유지되는지 확인한다. 손잡이 탭과 Enter, 한도 상세에서 돌아온 뒤의 JPG 품질, 미리보기 배율과 포커스도 함께 검증한다. [모바일 내보내기 브라우저 테스트](../../../apps/canvas/tests/browser/mobile-export.test.ts)
- **데스크톱 출력 범위.** 한쪽 변을 움직여 출력 너비를 줄인 뒤 적용하고 팝업을 다시 연다. `범위 재설정`을 누르면 조절점이 원래 위치로 돌아가고 팝업과 적용 버튼은 제자리에 남는다. `적용`하기 전까지 Offcanvas에는 줄어든 치수가 표시된다. 적용하면 원래 출력 치수가 표시되고 Offcanvas의 미리보기 배율이 유지되며 범위 조절 버튼으로 포커스가 돌아온다. [데스크톱 내보내기 브라우저 테스트](../../../apps/canvas/tests/browser/export.test.ts)

Chromium 브라우저 테스트 74건과 단위 테스트 76건, ESLint, 타입 검사 및 운영 빌드가 통과했다. 모바일 스와이프와 손잡이 조작은 Chromium의 터치 에뮬레이션에서 확인했다.

#### 모바일 시트의 드래그 높이 계산

최신 모바일 시안을 Chromium에서 390×844와 844×390으로 열어 이미지 속성 시트와 내보내기 시트의 손잡이를 위아래로 끌었다. 두 크기 모두 서비스의 기본 높이와 전체 화면 높이가 시안과 같았다. 844×390에서 이미지 속성은 기본 214.5px, 내보내기는 기본 331.5px였다.

두 시트의 손잡이는 포인터 이동 거리를 전달한다. CSS는 각 시트의 기본 높이 또는 현재 보이는 화면 높이에 이동 거리를 더하고, 손을 떼거나 취소하면 이동 거리를 지운다. 드래그 한 번을 시작할 때 손잡이가 시트의 `getBoundingClientRect()`를 직접 호출한 횟수는 1회에서 0회로 줄었다. [코드 구조](requirements.md#코드-구조)

Chromium 터치 에뮬레이션에서 위로 끌기, 아래로 끌기, 조작 취소와 Enter를 확인했다. 두 시트의 드래그 중 높이와 손을 뗀 뒤 높이는 변경 전과 같았다. Firefox와 Playwright WebKit의 모바일 화면에서도 포인터 드래그와 Enter로 같은 동작을 확인했다. [내보내기 브라우저 테스트](../../../apps/canvas/tests/browser/mobile-export.test.ts) [속성 시트 브라우저 테스트](../../../apps/canvas/tests/browser/inspector.test.ts)

브라우저 테스트 74건, 단위 테스트 76건, ESLint, 타입 검사와 운영 빌드가 통과했다.

#### UI 조작의 프레임 지연과 React 렌더링 확인

[UI 조작의 응답성과 렌더링](requirements.md#ui-조작의-응답성과-렌더링)에 따라 모바일 바텀 시트 손잡이를 위로 끌어올릴 때 발생하는 끊김부터 재현한다. 이미지 속성과 내보내기 시트를 기본 높이에서 펼치고 다시 접으며, 손잡이를 움직이는 구간과 손을 뗀 뒤 최종 높이에 도달하는 구간을 측정한다. 시트 본문 스크롤과 내보내기 미리보기의 시점 이동도 각각 측정한다. 시트가 표시 영역 하단에 붙는 위치, 펼침과 접힘, 포커스 복귀와 본문 스크롤을 유지한다.

다음으로 캔버스의 이미지 이동과 크기 조절, 핀치와 확대율 조절, 메모 입력, 목록의 필터 적용과 스크롤을 확인한다. 저장 중인 메모에 이어서 입력하고 카드 미리보기가 표시된 목록을 스크롤하는 상황을 포함한다. 목록, 편집기, 파일 조작과 패널에서 할 수 있는 조작을 기존 브라우저 시나리오와 대조해 빠진 항목을 검증에 추가한다.

운영 빌드에서 프레임 간격, 누락된 프레임과 스타일 계산, 레이아웃, 페인트가 걸린 시간을 확인한다. 별도 프로파일링 실행에서 조작 중 컴포넌트별 렌더링 횟수와 React가 변경을 반영한 횟수를 확인한다. 동일한 기기, 브라우저, 화면 크기, 입력과 프로젝트에서 여러 번 실행하고 변경 전후를 비교한다. [사용 환경](requirements.md#사용-환경)의 이미지 10장과 메모 조건에서도 반복한다. 자동화한 터치와 실제 기기에서 얻은 측정값에 각각 실행 조건을 명시한다. [정량 개선 기록](requirements.md#정량-개선-기록)

성능 기록에서 지연을 일으킨 작업을 찾은 뒤 그 작업의 코드를 개선한다. 기존 브라우저 테스트로 화면 조작과 저장을 검증한다. 프레임 지연과 렌더링 횟수는 프로파일링에서 다시 측정한다. 실행 환경에 따라 달라지는 프레임 시간에는 단위 TDD를 적용하지 않는다.

**예비 측정.** Chromium의 390×844 터치 에뮬레이션에서 이미지 한 장을 표시하고 각 시트의 손잡이에 위쪽 포인터 이동을 24회 보냈다. 손가락을 떼기 전 이동 구간에서 이미지 속성의 레이아웃 계산 22회와 React 트리 변경 반영 5회, 내보내기의 레이아웃 계산 23회와 React 트리 변경 반영 0회를 관찰했다. 각 시트를 한 차례 측정했다. 끊김이 보고된 실제 기기의 프레임 기록과 컴포넌트별 렌더링 횟수는 별도로 확인한다.

**모바일 시트의 프레임별 갱신.** 이미지 속성 및 내보내기 시트의 공용 손잡이는 프레임당 마지막 포인터 위치만 반영한다. 같은 위치가 다시 들어오면 스타일 값을 갱신하지 않는다. 손을 떼거나 조작을 취소하면 남은 프레임 갱신을 취소한다. 390×844 모바일 HTML 시안에서 두 손잡이를 위로 끌었을 때 시트가 손가락을 따라 올라갔다. 손을 떼면 두 시안 모두 다음 화면 갱신 때 최종 높이로 바뀌었다. 서비스의 높이 확정 시점과 손잡이 조작 기준을 유지한다.

Chromium 390×844에서 이동 입력을 프레임마다 네 번씩 12프레임에 걸쳐 보냈다. 이동 중 CSS 속성 갱신은 두 시트 모두 43회에서 11회로 줄었다. 프레임 간격은 변경 전후 약 16.7ms였고 레이아웃 계산은 이미지 속성 12회, 내보내기 13회로 같았다. React 트리 변경 반영 횟수도 이미지 속성 4회와 내보내기 0회로 같았다. 실제 기기에서 보고된 끊김과 프레임 지연은 별도로 확인한다.

Chromium, Firefox와 Playwright WebKit에서 마지막 포인터 위치가 시트 높이에 반영됐고 두 시트 모두 표시 영역 하단에 붙었다. 다음 프레임을 기다리던 도중 드래그를 취소하자 시작 높이가 복원됐다. Enter를 사용한 펼침과 접힘, 전체 브라우저 테스트 74건, 단위 테스트 76건, ESLint, 타입 검사와 운영 빌드를 통과했다.

#### 이미지 속성 시트 그림자의 페인트 비용

Android 14 에뮬레이터의 Chrome 113에서 1,920×1,080 이미지 10장과 표시 중인 메모 10개를 열었다. 브라우저 콘텐츠 영역은 412×773 CSS px, 픽셀 비율은 3.5였고 디스플레이는 60Hz였다. 두 시트에 조작당 터치 이동 20회를 보내 펼침과 접힘을 각각 세 번 측정했다. 현재 이미지 속성 시트를 펼칠 때 프레임 콜백 간격의 95백분위는 33.3~50.0ms였고, 내보내기 시트는 16.7ms였다. 브라우저의 프레임 콜백 시간이며 실기기의 표시 시간을 측정한 값은 아니다. [정량 개선 기록](requirements.md#정량-개선-기록)

캔버스와 속성 본문을 각각 가리거나 시트 전체를 합성 레이어로 올리면 지연이 재현됐다. 시트의 그림자를 끄자 여섯 번 모두 16.7ms였고, 패널 전체에 드롭 섀도 필터를 적용하면 접힘이 느려졌다.

화면 전체 너비의 속성 시트에는 높이가 고정된 그림자를 위쪽 가장자리에 맞춰 옮겨 모바일 HTML 시안과 같은 위치에 그림자를 표시한다. 시트의 모서리, 크기와 본문 스크롤은 기존 레이아웃을 따른다. 가로 화면에서 오른쪽에 붙는 시트는 기존 그림자로 옆면까지 표시한다. [모바일 편집기](elements.md#편집기-1)

Android에서 같은 조작을 반복하고 그림자와 테두리 주변을 화면 캡처로 비교한다. 휴대전화 너비, 낮은 화면, 브라우저 확대와 키보드가 열린 시트에서 그림자의 위치와 조작 대상을 확인한다. 기존 브라우저 테스트에서 시트 높이, 입력, 선택, 닫기와 포커스 복귀를 확인한다.

변경 후 같은 Android 에뮬레이터에서 펼침과 접힘을 세 번씩 반복했다. 여섯 번 모두 이동 중 프레임 콜백 간격의 95백분위와 최댓값은 16.7ms였다. 시트는 접으면 약 425px, 펼치면 약 773px 높이로 돌아왔으며 하단은 화면 표시 영역의 하단에서 1px 이내에 있었다.

Chromium의 390×844 및 320×395에서 시트 위 42px 영역의 픽셀이 변경 전후에 모두 일치했다. 390×844에서 Firefox는 전체 화면이 일치했고 Playwright WebKit은 색 채널의 최대 차이가 2/255였다. Chromium에서 페이지를 200%로 확대해도 시트는 표시 영역 안에 있었고, 색 채널의 최대 차이는 7/255였다. 운영 빌드, ESLint, 타입 검사, 단위 테스트 76건과 브라우저 테스트 74건이 통과했다.

Android 14 에뮬레이터의 Chrome 113에서 기본 높이와 펼친 높이로 각각 너비 입력을 탭해 시스템 숫자 키보드를 열었다. 웹 콘텐츠 표시 높이는 약 773px에서 457px로 줄었고, 시트 하단과 표시 영역 하단의 차이는 두 조건 모두 0.01px 이하였다. 값과 `px` 단위의 중심은 바깥 필드의 세로 중심과 각각 일치했다.

기본 높이의 포커스 표시는 바깥 2px 선 한 겹이었다. 뒤로 가기로 키보드를 닫자 표시 높이가 약 773px로 돌아왔고 시트 하단도 함께 이동했다. 문서 스크롤 좌표는 (0, 0)이었다. Android 실기기의 드래그 응답은 추가 확인이 필요하다.

#### 모바일 시트 손잡이를 놓은 뒤 높이 확정

412×773px Chromium에서 최신 모바일 HTML 시안의 두 시트를 열었다. 손잡이를 30px 위나 아래로 끌면 시트가 손가락을 따라 움직였고, 손을 떼면 다음 프레임 콜백에서 전체 화면 높이 또는 기본 높이에 도달했다. 운영 빌드의 두 시트도 첫 콜백에서 최종 높이에 도달했다. 기본 높이는 속성 시트가 425.2px, 내보내기 시트가 533.5px였다. 두 시트의 펼친 높이는 773.1px였고, 하단은 기본 높이와 펼친 높이 모두 브라우저의 콘텐츠 표시 영역 하단과 일치했다. [UI 조작의 응답성과 렌더링](requirements.md#ui-조작의-응답성과-렌더링)

Android 14 에뮬레이터의 Chrome 113에서도 두 시트의 펼침과 접힘을 각각 세 번 측정했다. 화면 픽셀 비율은 3.5였고 주사율은 60Hz였다. 프로젝트에는 1,920×1,080 이미지 10장과 표시 중인 메모 10개가 있었다. 조작마다 터치 이동을 20회 보냈다.

첫 실행에서 이동 구간의 프레임 콜백 타임스탬프 간격은 12회 모두 95백분위가 16.7ms였다. 속성 시트를 처음 펼칠 때만 최대 100ms였고 나머지 최댓값은 16.7ms였다. 속성 시트에 한정한 추적과 두 시트의 펼침 및 접힘을 다시 측정한 실행에서는 100ms 지연이 재현되지 않았다. 재실행에서 손잡이를 잡기 직전부터 놓기 전까지 React 트리 변경 반영은 속성 시트가 펼침 2~5회와 접힘 4회, 내보내기 시트가 펼침 0~1회와 접힘 1회였다.

두 시트의 마지막 재실행 12회에서 손을 뗀 뒤 14.1~17.4ms에 실행된 첫 프레임 콜백에서 최종 높이를 확인했다. 각 조작에서 직후 다섯 콜백의 타임스탬프 간격은 16.7ms였다. 별도로 30px를 끈 조작에서도 두 시트가 첫 콜백에서 최종 높이에 도달했다.

내보내기 시트에서는 최종 높이 도달 뒤에도 콜백 실행 시각 사이에 약 31ms와 38ms의 간격이 한 번씩 있었다. 브라우저의 콜백 타임스탬프, 콜백이 실행된 시각과 기기 화면의 표시 시각은 각각 구분한다. Android 실기기의 지연과 최초 100ms 간격의 원인은 추가 확인이 필요하다. [정량 개선 기록](requirements.md#정량-개선-기록)

#### 모바일 속성 시트의 펼침과 설정 렌더링

선택한 객체와 설정이 같을 때는 시트를 펼치거나 접어도 이미지 정보, 치수, JPG 품질 미리보기와 메모 설정을 다시 렌더링하지 않도록 한다. 다른 이미지를 선택하거나 치수 또는 메모 설정을 바꾸면 시트에 새 값이 표시되어야 한다. [UI 조작의 응답성과 렌더링](requirements.md#ui-조작의-응답성과-렌더링) [코드 구조](requirements.md#코드-구조)

390×844에서 1,920×1,080 이미지 10장을 놓고 시트의 손잡이를 움직이는 구간과 손을 뗀 뒤를 나누어 렌더링 횟수를 확인한다. 펼친 상태에서 시트 높이와 미리보기 유지, 접었을 때 `전체 보기` 복귀를 검증한다. 이어 다른 이미지 선택, 편집 모드 전환, 너비 저장과 메모 설정을 확인한다. 렌더링 횟수는 브라우저에서 측정하고 별도 단위 TDD를 적용하지 않는다.

렌더링 횟수를 계측하도록 별도로 만든 운영 빌드에서 변경 전후 세 차례씩 측정했다. 손을 뗀 뒤 이미지 정보의 추가 렌더링은 회당 4회에서 0회로 줄었다. 치수, JPG 품질 미리보기와 메모 설정의 추가 렌더링은 각각 2회에서 0회로 줄었다. 편집기, 캔버스 영역과 시트는 각각 2회 렌더링됐고 캔버스 안의 이미지 객체는 변경 전후 모두 다시 렌더링되지 않았다. 세 차례 모두 JPG 미리보기 이미지가 유지됐고 시트를 접자 `전체 보기`가 다시 표시됐다.

비율 유지를 끈 채 너비를 980.5px로 바꾸자 현재 치수에 반영됐다. 메모 표시를 켜고 시트를 펼쳐도 스위치는 켜진 상태였으며, 새로 추가해 선택된 이미지의 이름이 시트에 표시됐다. 운영 빌드, ESLint, 타입 검사, 단위 테스트 76건과 브라우저 테스트 74건이 통과했다.

#### 캔버스 이동과 핀치 중의 렌더링

[캔버스 화면 이동과 확대](requirements.md#캔버스-화면-이동과-확대)와 [UI 조작의 응답성과 렌더링](requirements.md#ui-조작의-응답성과-렌더링)에 따라 시점이나 배율만 달라질 때 이미지 목록 및 값이 그대로인 도구의 렌더링을 생략한다. 선택된 이미지의 조절점은 화면에서 같은 크기와 조작 영역을 유지한다. 이동과 확대 중 객체 순서, 선택 상태와 저장 치수는 유지한다. [코드 구조](requirements.md#코드-구조)

390×844에서 1,920×1,080 이미지 10장을 올린 뒤 화면 이동 도구로 한 손가락 이동과 두 손가락 핀치를 각각 세 번 실행한다. 각 조작에서 도구, 이미지 목록과 선택된 이미지의 렌더링 횟수를 센다. 모바일과 데스크톱에서 이미지 선택, 조절점과 메모 편집, 전체 보기, 저장 및 내보내기를 기존 브라우저 시나리오로 검증한다. 조작과 렌더링을 브라우저에서 확인하므로 별도 단위 TDD를 적용하지 않는다.

데스크톱과 모바일 HTML 시안에서 화면 이동 도구를 선택해 드래그하자 작업면의 이미지 위치가 바뀌었다. `전체 보기`를 누르자 드래그 전과 같은 영역을 표시했다. 시점만 변경되는 구간에는 이미지 목록의 렌더링을 생략하고, 핀치 배율은 조절점이 직접 읽도록 연결했다. 이동 도구와 전체 보기에는 이전과 같은 모드와 동작을 적용한다.

Chromium에서 렌더링 횟수를 계측한 운영 빌드로 변경 전후 세 차례씩 실행했다. 한 손가락 이동에서는 이미지 목록을 재구성한 횟수와 두 도구의 렌더링 횟수가 각각 25회에서 0회로 줄었다. 핀치에서는 이미지 목록을 재구성한 횟수가 26회에서 0회로, 도구는 각각 25회에서 0회로 줄었다. 선택된 이미지는 24회에서 0회로 줄었으며 조절점은 배율 변경을 받아 8px 표시 크기와 44px 모바일 기본 조작 영역을 유지했다. 캔버스 영역 렌더링 횟수는 이동 25회, 핀치 26회로 같았다. 실제 기기의 프레임 지연은 별도로 확인한다.

운영 빌드, ESLint, 타입 검사, 단위 테스트 76건과 브라우저 테스트 74건이 통과했다.

#### 메모 자동 저장 중 캔버스 갱신

편집 중인 메모의 저장 대기 변경분은 그 입력란에서 반영한다. 캔버스는 입력란에 가려진 본문을 다시 계산할 필요가 없으므로 화면에 그릴 메모의 변경분만 구독한다. 편집을 닫으면 저장 대기 변경분을 포함한 본문이 캔버스에 표시되어야 한다. 기존 저장 순서, 실패 후 재시도, 여러 탭에서 들어온 본문 병합을 유지한다. [로컬 프로젝트 관리](requirements.md#로컬-프로젝트-관리) [UI 조작의 응답성과 렌더링](requirements.md#ui-조작의-응답성과-렌더링)

390×844에서 1,920×1,080 이미지 10장을 두고 선택한 메모의 각 줄이 자동 저장될 때 캔버스 영역, 이미지 목록, 메모 입력과 본문 계산 횟수를 확인한다. 편집을 닫거나 새로고침한 뒤 본문을 확인한다. 다른 탭에서 들어온 변경의 병합과 저장 실패 후 재시도는 기존 브라우저 검사로 검증한다. 렌더링 횟수는 브라우저에서 측정하고 별도 단위 TDD를 적용하지 않는다.

Chromium에서 렌더링 횟수를 계측한 운영 빌드로 변경 전후 자동 저장을 세 번씩 실행했다. 자동 저장 한 번당 캔버스 영역은 4회에서 2회, 이미지 목록은 2회에서 1회로 줄었다. 캔버스에 표시할 메모 본문 계산은 2회에서 0회로 줄었다. 입력란은 4회였고, 저장본을 다시 읽을 때 이미지 객체 10개는 각각 한 번씩 렌더링됐다. 저장 후 페이지를 새로 열어 입력한 세 줄을 확인했다. 모바일 실기기의 입력 지연은 별도로 확인한다.

운영 빌드, ESLint, 타입 검사, 단위 테스트 76건과 브라우저 테스트 74건이 통과했다. 브라우저 테스트에서 탭 간 메모 변경 병합과 저장 실패 후 재시도를 확인했다.

#### 저장본 재조회 후 이미지 렌더링

메모 자동 저장과 프로젝트 제목 변경으로 프로젝트를 다시 읽을 때 화면에서 그대로인 이미지 객체의 렌더링을 생략한다. 이미지 이동, 크기 조절, 자르기와 메모 크기 조절은 저장 중에도 미리 적용된 값을 표시한다. 저장이 실패하거나 저장본을 읽었을 때는 저장 결과와 일치해야 한다. 다른 탭이 같은 배치를 바꾼 경우에도 실제 저장된 값과 순서를 반영한다. [코드 구조](requirements.md#코드-구조) [UI 조작의 응답성과 렌더링](requirements.md#ui-조작의-응답성과-렌더링)

앞 절차와 같은 390×844 환경에서 이미지 10장을 표시하고 메모 자동 저장과 제목 저장 시 렌더링 횟수를 각각 세 번 측정한다. 배치와 메모의 저장 및 재시도, 여러 탭, 내보내기와 다시 열기는 기존 브라우저 테스트로 검증한다. 성능 차이는 브라우저에서 계측하므로 별도 단위 TDD를 적용하지 않는다.

IndexedDB를 다시 읽으면 같은 값으로 새 객체가 만들어지고, 저장과 무관한 이미지도 갱신된 프로젝트 리비전을 받았다. 편집 종류에 따라 문서 재조회를 생략하면 다른 탭의 변경을 놓칠 수 있으므로 문서 재조회는 유지했다. 이미지 원본은 등록 뒤 같은 식별자로 덮어쓰지 않으므로 캔버스는 원본 식별자, 원본 치수와 화면에 필요한 배치 및 메모 값을 비교한다. 배치 또는 메모 크기의 임시 변경을 표시하는 이미지는 그 변경이 저장본에 반영될 때까지 리비전을 읽는다.

Chromium에서 렌더링 횟수를 계측한 운영 빌드에 1,920×1,080 이미지 10장을 표시했다. 변경 전후에 각각 세 번씩 메모를 입력해 자동 저장을 기다리고 프로젝트 제목을 바꿔 저장했다. 두 조작에서 저장 한 번당 이미지 객체 렌더링이 10회에서 0회로 줄었다. 캔버스 영역은 2회, 이미지 목록은 1회로 같았다. 페이지를 새로 연 뒤 입력한 메모 세 줄이 표시됐다. 모바일 실기기의 프레임 지연은 별도로 확인한다.

1,200×760 데스크톱과 390×844 모바일 HTML 시안에서 각각 메모를 더블클릭하거나 한 번 탭해 편집하고 `Escape`를 눌러 닫았다. 편집 전후 본문의 위치가 같고 입력한 내용이 남는 것을 확인했다. 서비스는 기존 브라우저 테스트에서 같은 진입 동작, 저장 후 본문, 불투명도와 메모 배경색, 저장 실패 후 배치 복귀 및 재시도와 다른 탭의 치수 반영을 확인했다. 운영 빌드, ESLint, 타입 검사, 단위 테스트 76건과 브라우저 테스트 74건이 통과했다.

#### 이미지 속성 패널의 배치와 모바일 탭

현재 HTML 시안과 서비스에 495×288px 이미지를 표시하고 속성 머리글을 대조했다. 두 기기에서 썸네일은 40px였고, 파일명은 시안 14px와 서비스 16px로 차이가 났다. [이미지 객체와 속성](elements.md#이미지-객체와-속성)

1,200×760 데스크톱에서 패널 너비 332px는 유지하고 위, 아래와 오른쪽 여백을 18px, 모서리 반경을 11px로 맞췄다. 40px 썸네일, 파일명의 시작점과 행간, 38px 닫기 버튼과 18px 아이콘이 시안과 같은 위치와 크기로 표시됐다.

390×844 모바일에서 시트의 위쪽 모서리 반경은 14px다. 썸네일은 왼쪽 15px, 파일명은 왼쪽 65px에서 시작한다. 두 탭은 시안과 같은 위치와 너비에서 각각 높이 44px로 표시되며, 레이블의 크기와 굵기는 같다. 선택한 탭을 밑선으로 구분한다. 닫기는 44×44px 영역을 사용하고 열린 시트의 `전체 보기`를 함께 표시한다.

Chromium, Firefox와 Playwright WebKit에서 1,200×760 데스크톱, 844×390 모바일, 글자 크기를 200%로 키운 390×844와 320×300 모바일을 확인했다. 긴 파일명이 닫기와 탭을 가리지 않았고, 모바일 탭을 전환하고 패널을 닫으면 이미지 속성 버튼으로 포커스가 돌아갔다. WebKit에서는 영구 프로필로 이미지를 추가했다.

브라우저 테스트 74건, 단위 테스트 76건, ESLint, 타입 검사와 운영 빌드가 통과했다.

#### 화면 배치 전환 중 이미지 속성 열림과 닫기 포커스

최신 데스크톱과 모바일 HTML 시안은 각 기기에서 창 너비를 바꿔도 열린 속성과 닫기 버튼의 포커스를 유지했다. 서비스에서는 창 너비를 1,310px에서 650px로 줄이면 열린 속성이 사라졌다. 모바일에서 속성을 다시 열고 닫은 뒤 창을 넓히자 데스크톱에서 열었던 패널이 다시 표시됐다. [편집 조작](requirements.md#편집-조작) [이미지 객체와 속성](elements.md#이미지-객체와-속성)

속성 패널의 열림과 닫힘을 두 배치에서 이어간다. 모바일에서 펼친 상태는 패널을 열어 둔 동안 모바일 배치로 돌아오면 복원한다. 닫기 버튼에 포커스한 상태에서 배치를 전환하면 새 배치의 닫기 버튼에서 조작을 이어간다. 현재 선택, 각 기기의 패널 배치와 저장된 편집값을 유지한다. [코드 구조](requirements.md#코드-구조) [프런트엔드 개발 가이드](https://nwlee.com/codes/frontend.md)

브라우저에서 속성을 열고 두 배치를 왕복한 뒤 선택한 이미지 이름 및 치수, 닫기 버튼의 포커스와 시트의 높이를 확인한다. 모바일과 데스크톱 각각에서 패널을 닫은 뒤 배치를 바꿔도 닫힌 채로 있는지 확인한다. 기존 검사에서 패널 진입과 닫기, 캔버스 선택, 탭 전환과 파일 조작을 확인한다.

Chromium, Firefox와 Playwright WebKit에서 창 너비 1,310px와 650px 사이를 양방향으로 전환했다. 닫기 버튼의 포커스, 이미지 이름과 156px로 저장한 너비는 유지됐다. 내보내기 버튼에 포커스한 채 전환하자 포커스는 그 버튼에 남았다. 456.5px 모바일 시트를 830px로 펼치고 데스크톱을 거쳐 돌아왔을 때 펼친 높이가 복원됐다.

두 배치 모두 닫으면 진입 버튼으로 포커스가 돌아왔고 다른 배치에서도 패널이 닫혀 있었다. 모바일에서 다시 열면 기본 높이가 표시됐다. 운영 빌드, ESLint, 타입 검사, 단위 테스트 76건과 기존 브라우저 테스트 74건이 통과했다.

#### 화면 배치 전환 중 속성 입력 유지

최신 데스크톱과 모바일 HTML 시안은 각 기기에서 창 너비를 바꿔도 확정 전 너비 153px와 입력란의 포커스를 유지했다. 변경 전 서비스에서는 데스크톱에서 153px를 입력한 채 모바일 배치로 전환하자 입력란의 포커스가 사라지고 마지막 저장값인 156px가 표시됐다. [편집 조작](requirements.md#편집-조작) [공통 UI 기준](requirements.md#기본-기준)

두 배치에서 같은 속성 입력을 사용한다. 모바일에는 포커스된 입력란이 들어 있는 탭을 표시한다. 배치 전환으로 입력란이 가려지면 속성 시트 본문만 필요한 거리만큼 스크롤한다. 입력값은 Enter를 누르거나 포커스가 입력란을 떠날 때 확정한다. [이미지 설정 입력](elements.md#이미지-설정-입력) [코드 구조](requirements.md#코드-구조)

Chromium, Firefox와 Playwright WebKit에서 1,310×830 데스크톱에서 320×395 모바일로 전환했다. 확정 전 너비 153px와 마지막 저장값 156px가 각각 표시됐고, 페이지 스크롤 좌표를 유지하면서 입력란이 드러났다. Enter로 너비를 확정한 뒤 149px를 입력하고 데스크톱으로 전환했다. 포커스와 입력값은 유지됐고 Tab으로 저장했다.

데스크톱에서 메모 글자 크기 22px를 입력한 채 650×830 모바일로 전환하자 메모 탭에 포커스된 입력란이 표시됐다. 데스크톱으로 돌아와 Tab으로 확정한 뒤 편집용 ZIP의 너비 149px와 글자 크기 22px를 확인했다. Chromium의 1,310×830, 390×844와 320×395에서 패널, 닫기 버튼과 너비 입력의 배치가 변경 전과 같았다.

운영 빌드, ESLint, 타입 검사, 단위 테스트 76건과 기존 브라우저 테스트 74건이 통과했다.

#### 배치 비율과 이미지별 JPG 품질

현재 데스크톱과 모바일 HTML 시안에서 편집 모드, 치수, 배치 비율과 JPG 품질 입력을 비교했다. 편집 모드는 레이블 옆에 아이콘 세 개를 가로로 배치한다. 원본 복원은 배치 비율의 값 옆에 둔다. 입력의 단위, 그룹 구분선과 미리보기 바탕을 시안에 맞췄다.

1,200×760 데스크톱에서 배치 비율과 `표시와 품질` 제목은 시안과 1px 이내에 표시됐다. 390×844 모바일에서는 원본 복원에 44px 터치 영역을 확보했다. 직접 편집할 수 있는 불투명도 값 아래에 오류 안내 공간을 둔다. 이 공간 때문에 JPG 품질 미리보기는 시안보다 데스크톱에서 약 7px, 모바일에서 약 22px 아래에 표시됐다. 미리보기 높이는 각 화면에서 시안과 같은 약 84px 및 93px였다.

JPG 품질 저장에 실패하면 마지막 저장값을 복원하고, 미리보기 아래 미리 확보한 공간에 원인과 재시도 방법을 표시한다. 슬라이더에 안내를 연결했다. Chromium 브라우저 테스트 74건과 단위 테스트 76건, ESLint, 타입 검사 및 운영 빌드가 통과했다.

#### JPG 품질을 끄는 동안 미리보기 갱신

1,200×760 데스크톱과 390×844 모바일에서 이미지별 JPG 품질을 연속으로 낮췄다. 두 시안은 드래그 중 합성 이미지를 갱신했다. 변경 전 서비스는 슬라이더 값을 표시하고, 약 1.3초 동안 계속 끄는 경우에는 놓은 뒤에 처음으로 미리보기를 바꿨다. 드래그 중에도 중간 품질을 표시하고 끝나면 마지막 값을 반영한다. [이미지 파일로 저장](requirements.md#이미지-파일로-저장) [이미지 설정 입력](elements.md#이미지-설정-입력)

중간 미리보기의 Worker 요청 간격을 제한하고 새 합성이 표시될 때까지 이전 이미지를 유지한다. 저장은 슬라이더 조작이 끝날 때 실행한다. 동일한 드래그를 반복해 최초 결과가 표시되는 시간, 드래그 중 바뀐 이미지 수, 프레임 간격 및 미리보기 컴포넌트의 렌더링 횟수를 확인한다. 품질 조절 종료 후에 최종값이 저장되고 기존의 자르기, 파일 합성, 저장 실패와 재시도가 유지되는지 확인한다. [UI 조작의 응답성과 렌더링](requirements.md#ui-조작의-응답성과-렌더링) [코드 구조](requirements.md#코드-구조) [프런트엔드 개발 가이드](https://nwlee.com/codes/frontend.md)

Chromium 계측용 운영 빌드에서 이동 입력 36회를 보냈다. 495×288px 이미지에서는 변경 후 첫 결과가 데스크톱에서 41ms, 모바일에서 59ms에 표시됐다. 1,920×1,080px 이미지와 4배 CPU 제한에서는 각각 72ms와 81ms였다. 네 조건 모두 드래그 중 미리보기의 표시 갱신이 0회에서 10회로 늘었다. 미리보기 컴포넌트는 데스크톱에서 40회에서 22회, 모바일에서 40회에서 24회로 줄었다.

중간 요청을 포함한 Worker 호출은 조작당 데스크톱 11회, 모바일 12회였다. 프레임 콜백 간격의 95백분위는 변경 전후 약 16.7~16.8ms였다. 프레임 수치는 Chromium에서 측정했으며 실기기의 표시 시간은 별도로 확인한다.

데스크톱과 모바일에서 드래그를 마치고 프로젝트를 새로고침하자 품질 10과 같은 미리보기 바이트가 복원됐다. 기존 브라우저 테스트는 자르기와 품질을 반영한 JPG 다운로드, 저장 실패 시 이전 품질 복원과 재시도를 확인한다. 브라우저 테스트 74건, 단위 테스트 76건, ESLint, 타입 검사와 운영 빌드가 통과했다.

#### 이미지 치수와 불투명도 오류 안내

1,200×760 및 390×844 HTML 시안에서 잘못된 치수를 확정하면 마지막 치수로 복귀하고 입력 아래에 안내가 나왔다. 서비스의 안내는 배치 비율 레이블 일부를 덮었다. 불투명도 저장을 중단했을 때 1,200×760, 390×844 및 320×568에서 이미지별 JPG 품질이 17~38px 아래로 옮겨갔다.

**코드 작성 기준.** 치수와 불투명도는 기존 저장 모델을 사용한다. 입력이 허용값을 벗어나면 치수 입력란을 마지막 확정값으로 돌리고, 안내를 문제가 발생한 각 입력에 연결한다. 두 안내는 표시 전에도 같은 줄 수를 확보하는 표현 요소를 공유한다. [코드 구조](requirements.md#코드-구조)

**검증.** 빈 입력, 0과 음수, 자르기 모드의 현재 치수 초과, 서로 다른 두 입력의 오류를 확인한다. 오류와 정상 상태에서 배치 비율과 품질의 위치를 비교한다. 저장 실패와 재시도를 실제 브라우저에서 확인하고 저장한 치수와 불투명도를 다시 연다.

**결과.** 너비와 높이의 마지막 확정값을 복원했다. 두 입력이 각각 오류 상태를 유지하고 안내를 확인할 수 있다. 불투명도 저장을 중단해도 품질의 위치는 유지됐다. 값을 다시 입력해 저장한 치수와 불투명도를 프로젝트를 다시 열어 확인했다. 데스크톱 1,200×760, 모바일 390×844와 320×568에서 확인했다. 320×844에서 글자를 두 배로 키워도 안내 문구의 줄바꿈 전후에 품질의 본문 내 위치는 같았다. 이 조건에서 파일명과 탭이 겹치는 현상은 별도로 확인했다.

ESLint, 타입 검사, 단위 검사 76건, Chromium 브라우저 검사 64건과 운영 빌드가 통과했다. 치수 및 불투명도 오류와 복구는 Firefox와 WebKit에서도 확인했다.

#### 모바일 이미지 속성의 머리글과 탭 간격

모바일 속성 시트의 머리글에는 썸네일, 파일명과 닫기 조작을 두고 그 아래에 이미지와 메모 탭을 표시한다. 글자를 두 배로 키우면 기존 머리글의 높이보다 썸네일과 두 줄 파일명이 커져 탭을 덮었다.

머리글이 콘텐츠 높이만큼 늘어나게 한다. 키보드로 표시 영역이 줄어든 경우에는 썸네일 크기를 제한해 탭 아래의 스크롤 영역과 닫기 조작을 확보한다. [코드 구조](requirements.md#코드-구조)

Chromium, Firefox와 WebKit에서 390×844, 320×844, 320×600 및 320×280을 확인했다. 기본 글자 크기에서 머리글과 탭의 간격은 8px였다. 글자를 두 배로 키웠을 때 320×844에서 머리글이 탭을 덮던 40px 겹침이 사라졌고, 320×280에서는 설정을 스크롤할 수 있는 44px 영역이 남았다. 두 탭을 전환하고 닫기를 실행했다. React 중복 키 경고가 발생하지 않았다.

#### 모바일 이미지 속성 탭 전환과 본문 스크롤

320×280, 390×390과 390×844의 모바일 HTML 시안에서는 `이미지`와 `메모` 탭을 전환하면 선택한 탭의 설정을 맨 위부터 표시했다. 변경 전 서비스는 320×280에서 이미지 설정을 200px 스크롤한 뒤 메모 탭을 열어도 200px 위치를 표시했다. 메모 설정을 더 스크롤한 뒤 이미지 탭으로 돌아오면 324px 위치를 표시했다. [HTML 시안 적용 기준](requirements.md#html-시안-적용-기준)

선택한 탭이 바뀌는 이벤트에서 설정 본문을 맨 위로 돌린다. Chromium, Firefox와 Playwright WebKit의 320×280 및 390×844에서 본문을 스크롤한 뒤 탭을 선택하고 방향키로 돌아왔다. 두 탭 모두 본문 스크롤 위치는 0이었고 방향키로 선택한 탭에 포커스가 남았다. 페이지 스크롤은 (0, 0)이었다.

Chromium에서 1,024×480 데스크톱과 390×844 모바일의 속성 패널을 95px 스크롤한 뒤 캔버스에서 다른 이미지를 선택했다. 스크롤 위치는 그대로였고 썸네일은 새로 선택한 이미지 한 장을 표시했다. 운영 빌드, ESLint, 타입 검사, 단위 테스트 76건과 브라우저 테스트 74건이 통과했다. [편집 조작](requirements.md#편집-조작)

#### 모바일 속성 시트의 본문 높이와 하단 안전 영역

변경 전 서비스의 시트는 390×844에서 모바일 HTML 시안과 같은 위치에 열렸지만, 시트 아래쪽 내부 여백 때문에 스크롤 영역 높이가 333.19px였다. 시안의 본문은 화면 하단까지 이어져 341.19px였다. 320×280의 서비스는 머리글 높이와 탭 사이 간격도 달라 본문 높이가 26px였다. [HTML 시안 적용 기준](requirements.md#html-시안-적용-기준)

본문을 시트 하단까지 이어서 표시하고 하단 안전 영역 여백은 스크롤 끝에서 확보한다. 기본 글자 크기에서 머리글의 높이는 53px, 닫기와 탭의 높이는 44px, 탭 사이 간격은 5px다. Chromium의 320×280, 390×390과 390×844에서 본문 높이는 각각 31px, 91.5px와 341.19px였으며 각 모바일 시안과 같았다.

화면이 짧은 상태에서 글자를 키우면 숫자 입력란 높이에 맞춰 시트의 최소 높이를 늘린다. 320×280에서 글자를 200%로 키웠을 때 Chromium, Firefox와 Playwright WebKit에서 본문 높이는 약 44.8px였다. 높이 입력란 전체가 본문 안에 들어왔고 값을 저장한 뒤 닫으면 속성 버튼으로 포커스가 돌아왔다.

Chromium에서 하단 안전 영역을 34px로 모의 설정했다. 본문은 화면 하단까지 이어졌고 스크롤 끝에서 `배경색` 조작이 안전 영역 위에 표시됐다. 포커스된 너비 입력란을 유지한 채 키보드가 열린 조건처럼 보이는 영역을 높이 385px로 줄이자 시트 하단이 따라 이동했다. 문서 스크롤은 (0, 0)이었다. 운영 빌드, ESLint, 타입 검사, 단위 테스트 76건과 브라우저 테스트 74건이 통과했다.

#### 내보내기 진입과 저장 버튼

최신 데스크톱 1,200×760 및 모바일 390×844 시안에서 `이미지 내보내기`와 `이미지 저장`은 `#EE5165` 바탕에 `#211D20` 글자와 아이콘을 사용한다. 서비스는 데스크톱 진입과 두 기기의 저장에 어두운 붉은색을, 모바일 진입 아이콘에 흰색을 사용하고 있었다.

두 버튼에 같은 색, 모서리와 아이콘 간격을 적용한다. 데스크톱 진입은 글자와 아이콘을 높이 38px에 표시한다. 모바일 진입은 44×44px에서 아이콘만 표시한다. 저장 버튼은 각 패널의 콘텐츠 너비를 채우며 데스크톱은 38px, 모바일은 44px 높이를 사용한다. [코드 구조](requirements.md#코드-구조)

Chromium에서 두 시안과 버튼 높이, 너비, 모서리, 아이콘 간격과 선 굵기가 일치했다. 글자와 바탕의 대비는 4.76:1이었다. 두 화면에서 저장 버튼에 키보드 포커스를 옮겨 Enter로 PNG를 저장했다. React 중복 키 경고가 발생하지 않았다.

#### 데스크톱 출력 범위 팝업의 표면과 버튼

1,200×760 최신 데스크톱 시안에서 출력 범위 팝업은 600×380px이며 밝은 아이보리색을 사용한다. 15px 제목과 오른쪽의 36px 높이 `취소` 및 `적용`은 같은 줄에 놓인다. `적용`은 테마색 바탕과 짙은 글자, `취소`는 투명한 바탕을 사용한다. 범위를 바꾸면 제목 옆에 옅은 분홍색 `범위 재설정`이 나타난다. [코드 구조](requirements.md#코드-구조)

브라우저에서 팝업의 바탕과 모서리, 제목, 버튼, 재설정 아이콘과 38×38px의 미리보기 초기화 버튼을 대조했다. 버튼 너비와 높이, 제목과 버튼의 배치 좌표, 보이는 색상 및 아이콘 선 굵기가 일치했다. 재설정으로 `적용`에 포커스가 옮겨갔고, `취소`와 `적용`을 실행하면 Offcanvas의 범위 조절 버튼으로 포커스가 돌아왔다.

#### 데스크톱 출력 범위 팝업의 배율 슬라이더

1,200×760 시안에서 배율 행은 미리보기 아래 가운데에 놓이고 너비는 370px이다. 레이블, 트랙과 현재 배율을 같은 줄에 표시한다. 서비스는 배율값에 44px 가까운 너비를 배정해 실제 트랙이 시안보다 짧았다. 공용 슬라이더를 유지하고 출력 범위 팝업에서만 트랙과 수치의 표시를 조정했다. [코드 구조](requirements.md#코드-구조)

배율 행을 370px로 맞추고 32px의 수치 영역을 확보했다. 브라우저 화면에서 레이블, 밝은 회색 트랙과 수치의 위치를 대조했다. Chromium, Firefox와 WebKit에서 1,200×760 기본 글자 및 1,024×540의 200% 글자 크기로 Home, End와 손잡이 드래그를 실행했다. 50%와 300%에서 트랙과 수치 영역의 위치가 같았고 포커스 표시가 잘리지 않았다. 미리보기 초기화로 100%를 복원했다.

#### 모바일 내보내기 시트의 머리글과 조작 아이콘

390×844 시안에서 내보내기 시트 위쪽 모서리의 반경은 15px이다. 17px 제목을 44px 높이의 닫기 조작과 정렬한다. 파일 한도 상세는 같은 줄 왼쪽에 뒤로가기, 오른쪽에 닫기를 둔다. 두 아이콘의 표시 크기는 18px, 미리보기 초기화 아이콘은 17px이다. 초기화 아이콘에 32px 바탕과 44×44px 터치 영역을 제공한다. [코드 구조](requirements.md#코드-구조)

브라우저에서 제목과 닫기, 손잡이 및 미리보기 초기화의 위치와 크기를 시안과 대조했다. 머리글과 본문 여백을 함께 바꿔 기본 높이에서 미리보기의 위쪽 위치를 유지했다. Chromium, Firefox 및 WebKit에서 손잡이를 끌어 펼쳐도 미리보기 높이가 같았고, 초기화로 400%에서 100%로 복귀했다. 한도 상세에서 돌아오면 한도 버튼으로, 시트를 닫으면 편집기의 내보내기 버튼으로 포커스가 돌아왔다. 320×480과 844×390에서 닫기와 초기화의 터치 영역을 확인하고 본문을 스크롤해 저장 버튼에 접근했다.

#### 모바일에서 한 번 탭해 메모 입력

[편집 조작](requirements.md#편집-조작)에 따라 모바일의 선택 도구에서 메모를 한 번 탭하면 해당 객체를 선택하고 본문 입력을 연다. 390×844에서 HTML 시안은 한 번의 탭으로 입력을 열었고 기존 서비스는 선택만 유지했다. 데스크톱 더블클릭과 키보드의 Enter 동작은 유지한다.

캔버스의 포인터 조작과 메모 진입 문구를 갱신한다. 기존 메모 입력과 저장 흐름을 재사용한다. 메모의 선택 여부에 관계없이 한 번 탭해 본문 입력과 포커스가 표시되는지, 이미지 탭은 객체 선택으로 끝나는지, 메모 위에서 끌거나 두 손가락으로 조작할 때 입력이 열리지 않는지 실제 화면에서 확인한다. 모바일 세로와 가로에서 입력을 닫았다 다시 열고, 본문과 배치가 새로고침 뒤에도 유지되는지 확인한다. 기존 브라우저 메모 편집 검사의 터치 횟수를 현재 요구사항에 맞춘다.

**검증 결과.** Chromium과 Playwright WebKit의 390×844 및 853×380 화면에서 선택되지 않은 메모와 이미 선택된 메모를 각각 한 번 탭해 입력과 포커스를 확인했다. 다시 열린 메모와 새로고침 후의 메모에서 입력한 한글 본문을 읽었다. 이미지 탭은 객체를 선택했고, Chromium에서 메모 위 4px 및 22px 드래그, 두 손가락 핀치와 이동 도구의 탭은 입력을 열지 않았다. 데스크톱 1,200×760에서 클릭은 선택, 더블클릭은 메모 입력으로 동작했다. ESLint, 타입 검사, 운영 빌드, 단위 검사 76건과 브라우저 검사 64건이 통과했다. 모바일 실기기의 화면 키보드는 [백로그](requirements.md#백로그)에서 검증한다.

#### 저장 중 메모를 닫고 다시 열기

모바일 390×844에서 시안은 메모를 닫았다가 한 번 탭해 다시 열면 방금 입력한 본문을 표시했다. 서비스에서는 IndexedDB에 기록된 뒤 화면이 저장본을 받기까지 재조회를 지연시키면 메모를 다시 열 때 빈 값이 먼저 나타나고, 재조회가 끝난 뒤 입력값이 표시됐다.

화면에 아직 도착하지 않은 로컬 변경분을 편집 세션에서 관리한다. 캔버스와 입력란은 저장본과 로컬 Yjs 변경분을 함께 읽는다. 저장본에 같은 메모 ID와 변경분 ID가 포함되면 로컬 항목을 정리한다. 같은 메모의 저장은 입력 순서대로 처리한다. 이미지 내보내기와 편집용 ZIP은 이전 저장에 실패한 변경분도 다시 저장한 뒤 합성하거나 압축한다. [로컬 프로젝트 관리](requirements.md#로컬-프로젝트-관리) [코드 구조](requirements.md#코드-구조)

Chromium 390×844에서 저장본 재조회를 지연시켜도 메모를 다시 여는 즉시 본문과 포커스가 표시됐다. 쓰기 트랜잭션을 지연시킨 경우와 첫 저장을 한 번 실패시킨 경우 모두 메모를 다시 열어 본문을 교체한 뒤 새로고침했을 때 교체한 문장만 남았다. 메모를 닫은 뒤 첫 저장을 복구하고 받은 SVG와 편집용 ZIP에도 본문이 포함됐다. 브라우저 테스트 74건, 단위 테스트 76건, ESLint, 타입 검사와 운영 빌드가 통과했다.

#### 시각 대조와 완료 판정

- **비교 조건.** 같은 브라우저, 뷰포트와 브라우저 배율에서 시안과 서비스의 대응 화면을 연다. 프로젝트 내용, 선택한 이미지, 열린 패널과 입력값을 비교할 수 있는 상태로 맞춘다. 데스크톱 기본 및 좁은 창, 모바일 세로 및 짧은 가로 화면을 확인한다. 목록, 필터, ZIP 확인, 편집기, 속성 패널과 시트, 내보내기, 출력 범위와 한도 상세는 실제 조작으로 연다.
- **확인할 요소.** 화면 전체에서 영역의 위치, 크기와 정보 순서를 비교한 뒤 패널과 그룹을 거쳐 버튼, 아이콘, 레이블, 입력란 안의 단위, 선택 표시, 슬라이더 트랙과 손잡이, 캔버스 조절점, 툴팁, 오류와 재시도 표시까지 확인한다. 요소별로 보이는 크기와 정렬, 색, 글자 크기와 굵기, 여백, 테두리와 배경을 대조한다. 해당 요소가 포커스, 선택, 비활성, 처리 중 또는 실패에 따라 달라지는 모습과 팝오버 및 시트가 열리고 닫힐 때의 전환도 확인한다.
- **반영 방법.** 시안의 HTML, CSS와 JavaScript는 브라우저에서 시안을 표시하고 조작하는 데만 사용한다. 화면에서 관찰한 결과를 서비스의 컴포넌트, 스타일과 기존 기능으로 구현한다. 반영 여부의 근거는 렌더링한 화면과 조작 후의 변화로 한정한다. 소스, DOM 구조, 클래스명이나 CSS 선언의 일치 여부는 판정에 사용하지 않는다.
- **판정과 기록.** 변경 뒤 같은 조건에서 두 화면을 나란히 비교하고, 필요한 경우 해당 요소의 캡처를 함께 확인한다. 검증 기록에 기기, 화면, 상태, 요소, 확인한 차이와 결과를 남긴다. 상위 배치가 맞아도 그 안에 미반영 또는 미확인 요소가 있으면 해당 화면의 시각 검증을 계속한다. 적용 범위의 말단 요소까지 대조를 마치고 미반영과 미확인이 모두 해소되면 완료로 판정한다. 기능 회귀는 기존 동작과 저장 결과로 별도 확인한다.
- **모바일 캔버스 배율.** [캔버스 화면 이동과 확대](requirements.md#캔버스-화면-이동과-확대)에 따라 하단의 `전체 보기`와 두 손가락 핀치를 검증한다. 현재 확대율 표시와 확대 및 축소 버튼은 데스크톱에서 확인한다.

#### 공통 조작과 상태 표시

[공통 표현과 안내](elements.md#공통-표현), [디자인 시스템 구성 근거](elements.md#디자인-시스템)를 적용한다. 공용 스타일과 말단 UI에서 필요한 차이만 갱신하고 실제 화면에서 확인한다.

- **대상과 가이드.** `apps/canvas/src/shared/styles/`와 `shared/ui/`에서 색, 글자, 간격, 버튼 조작 영역과 포커스 표시에 쓰는 토큰을 확인한다. 화면과 패널의 표면을 구분하고 배경과 테두리는 가독성, 입력 위치, 선택과 조절점처럼 역할이 있는 곳에 적용한다. 정렬은 `Select`, 내보내기 형식과 메모 방향은 `RadioGroup`, 편집 모드와 작업 도구는 단일 선택 `ToggleButtonGroup`로 대조한다. 모바일 속성의 `이미지`와 `메모` 영역은 `Tabs`, 파일 명령은 `Menu`를 적용한다. 공용 UI는 전달받은 값과 `children`으로 표시하고 페이지와 위젯은 해당 기능을 조립한다. 입력 검증과 저장, 재시도는 기능 모듈에서 담당한다. [프런트엔드 개발 가이드](https://nwlee.com/codes/frontend.md)
- **화면 검증.** 실제 한글 레이블과 아이콘의 보이는 중심, 여러 줄 레이블의 첫 줄 정렬, 숫자와 단위의 기준선을 확인한다. 아이콘 그림 20px와 클릭 및 터치 영역 36px 및 44px를 각각 확인한다. 선택과 키보드 포커스가 구별되는지, 작업면은 키보드 진입에서만 둘레에 포커스를 표시하는지 확인한다. 기본과 비활성 상태, 진행, 경고, 실패 및 재시도를 각각 재현해 버튼과 미리보기 위치를 비교한다. 토스트는 포커스를 옮기지 않고 겹치는 요소가 있으면 파일 상태 영역을 사용한다. 팝오버는 원래 배치를 유지하며 Escape나 닫기 뒤 여는 버튼으로 포커스를 돌린다. 움직임 줄이기를 켜면 파일 패널이 전환 모션 없이 표시되는지 확인한다. 시각 표현에는 TDD를 적용하지 않는다.

#### 목록 헤더와 ZIP 확인

[HTML 시안 적용 기준](requirements.md#html-시안-적용-기준)과 [프로젝트 목록 UI](requirements.md#프로젝트-목록-ui)를 적용한다. 밝은 바탕의 상단 왼쪽에 데스크톱은 프로젝트 아이콘과 제목을, 모바일은 프로젝트 아이콘을 표시한다. 오른쪽에는 필터, ZIP 불러오기와 새 프로젝트를 배치한다. 필터는 데스크톱에서 버튼 아래 팝오버로, 모바일에서 바텀 시트로 연다. 선택을 취소하거나 읽기 및 저장에 실패해도 기존 목록을 유지한다.

- **대상과 가이드.** 페이지는 목록 위젯과 생성, ZIP 불러오기 기능을 조립한다. 목록 위젯은 확정된 필터로 표시할 프로젝트를 계산한다. 검색과 정렬 입력은 필터 기능에서, 날짜의 비교 규칙은 프로젝트 모델에서 관리한다. ZIP 기능은 파일 확인, 오류, 복원과 재시도를 담당한다. 모달과 시트는 파일명, 캔버스 미리보기, 실행 버튼과 상태 표현을 공유한다. [프런트엔드 개발 가이드](https://nwlee.com/codes/frontend.md)
- **검증과 완료.** 두 기기의 필터에서 정렬의 현재값, 펼침 아이콘, 선택한 항목의 체크와 초기화 및 확인 버튼을 대조한다. 방향키 선택, Escape 후 기존값과 포커스 유지, 생성 날짜가 없는 프로젝트의 뒤쪽 배치를 확인한다. ZIP 확인은 데스크톱 중앙 모달, 모바일 하단 시트에서 파일 검증 중, 유효한 파일, 형식 및 한도 오류, 저장 실패와 재시도를 확인한다. 모바일 짧은 화면에서는 ZIP 시트 본문을 스크롤해도 하단 실행 버튼에 도달할 수 있어야 한다. 기존 `project-list.test.ts`의 생성, 정렬, ZIP 취소 및 저장 재시도 검사를 재사용한다. 상태와 포커스에서 기존 검사가 다루지 않는 회귀를 확인한 경우에만 TDD를 적용한다.

#### 프로젝트 카드의 동일 높이와 캔버스 미리보기

[프로젝트 카드 명세](elements.md#프로젝트-카드)와 [HTML 시안 적용 기준](requirements.md#html-시안-적용-기준)을 적용한다. 각 프로젝트의 저장된 캔버스를 이미지 한 장으로 합성한다. 이미지의 위치, 크기, 겹침 순서, 자르기와 불투명도를 반영하고 표시 중인 메모를 함께 그린다. 두 기기 모두 미리보기 아래에 제목과 마지막 편집 시각을 둔다. 데스크톱은 창 너비에 맞춰 열 수가 달라지며 1,200px 시안에서는 세 열로 표시된다. 모바일은 한 열로 표시한다.

- **변경 전 확인.** 카드가 이미지별 썸네일을 표시했고 미리보기 조회의 반환 타입과 카드가 받는 타입이 일치하지 않아 타입 검사가 실패했다.
- **변경 대상과 가이드.** 목록 위젯은 카드 링크와 미리보기의 표시 상태를 담당한다. 미리보기 틀은 데스크톱 16:10, 모바일 16:8.5 비율을 사용한다. 내보내기 기능의 합성 규칙과 앱이 연결하는 Worker를 재사용한다. 미리보기 읽기와 정리는 [미리보기 요청 취소](#프로젝트-카드-미리보기-상태와-요청-취소)를 따른다. 제목 전체는 링크의 이름으로, 마지막 편집 시각은 링크 설명으로 제공한다. [코드 구조](requirements.md#코드-구조)
- **화면 검증.** 카드가 준비 중, 빈 프로젝트, 조회 실패와 합성 완료 상태에서 같은 미리보기 영역을 쓰는지 확인한다. 데스크톱의 너비별 열 배치와 모바일 한 열에서 길이가 다른 제목을 포함한 카드 높이, 미리보기 아래의 제목과 시각 위치를 대조한다. 카드 링크의 Tab 순서와 Enter 이동, 글자를 확대한 경우의 줄바꿈을 확인한다.
- **회귀 검증.** 두 기기에서 프로젝트 기본 순서와 제목 및 시각을 확인한다. 기존 목록 브라우저 검사에서 1장, 2장, 3장, 4장과 8장 프로젝트가 한 장의 미리보기를 표시하는지 확인하고, 겹친 이미지가 앞쪽 이미지에 가려지는지 검사한다. 내보낸 SVG와 편집용 ZIP 복원 결과에도 이미지 8장이 포함되는지 확인한다.

**검증 결과.** Chromium 운영 미리보기의 1,440×900과 390×844에서 합성 이미지 한 장, 16:10 비율, 빈 프로젝트와 이미지가 있는 프로젝트의 카드 높이, 제목과 시각 위치를 확인했다. 이미지 8장의 배치에서는 뒤쪽 이미지가 가려지는 상태를 확인했고 SVG와 ZIP으로 저장한 뒤 ZIP에서 이미지 8장을 복원했다. 목록 브라우저 검사 7건, 단위 테스트 76개, 타입 검사, ESLint와 운영 빌드가 통과했다. 카드의 오류 표시, 글자 확대와 모바일 가로 화면은 최종 화면 확인에 포함한다.

#### 편집기 상단과 제목

[UI 기본 기준](requirements.md#기본-기준), [제목 저장 요구사항](requirements.md#로컬-프로젝트-관리)과 [HTML 시안 적용 기준](requirements.md#html-시안-적용-기준)을 적용한다. 두 기기에서 작업면을 상단까지 이어 그리며 돌아가기와 제목, 파일 조작을 상단 양쪽에 띄운다. 제목은 같은 줄에서 글자 크기를 유지한 채 편집하고 입력란에는 밑줄을 표시한다. 빈 값과 공백뿐인 값은 완료할 수 없으며 저장 뒤에는 새 제목을 표시하고 편집 버튼으로 포커스를 돌린다.

- **대상과 가이드.** `widgets/editor-canvas/`의 상단 배치와 `features/edit-project/ui/project-title.tsx`의 제목 편집 UI를 확인한다. 위젯은 기기별 배치를 조립하고 제목 기능은 입력, 검증, 저장과 재시도를 담당한다. 제목과 파일 조작을 함께 읽을 수 있도록 실제 화면에서 제목 크기, 여백과 글자 위계를 확인한다. 패널 조립에는 하위 컴포넌트와 `children`을 사용하고 전달 전용 Props를 두지 않는다. [프런트엔드 개발 가이드](https://nwlee.com/codes/frontend.md)
- **회귀 검증.** `project-title.test.ts`에서 키보드로 편집을 시작한 후 입력에 포커스가 이동하고, 제목과 입력의 글자 크기가 같은지 확인한다. 빈 값과 공백의 완료 비활성화, 실패 후 입력 보존과 저장 재시도, 다른 탭과 ZIP에 제목이 반영되는 기존 검사를 유지한다. 창 크기별로 상단 버튼 뒤에 작업면이 이어지고 한 줄 제목이 파일 조작을 밀지 않는지 확인한다.

**변경 전 확인.** 첫 상단 배치에서 이미지 추가 도구가 제목 뒤에 가려졌고, 1,280×720 화면에서 이전 높이 계산으로 하단에 빈 영역이 남았다. 데스크톱 도구를 하단 중앙에 배치하고 작업면을 화면 높이에 맞췄다. 좁은 데스크톱의 더보기, 모바일 도구와 접히는 속성 시트는 다음 절에서 대조한다.

**검증 결과.** 내장 브라우저에서 1,280×720 화면의 작업면과 하단 도구, 390×844 화면의 인라인 제목 입력과 포커스를 확인했다. 높이 280px의 모바일 화면에서 파일 메뉴와 속성 닫기 버튼이 겹쳤다. 속성을 연 동안 하단의 편집 도구를 숨겨 스크롤할 공간을 확보했고 파일 메뉴와 닫기 버튼을 사용할 수 있게 했다. 모바일 속성 회귀 검사, 전체 브라우저 검사 63건, 단위 검사 76개, 타입 검사, ESLint와 운영 빌드가 통과했다.

#### 플로팅 배율 조절과 모바일 속성 패널

[HTML 시안 적용 기준](requirements.md#html-시안-적용-기준)과 [UI 기본 기준](requirements.md#기본-기준)을 적용한다. 데스크톱은 배율 조작을 왼쪽 하단에 띄운다. 너비가 1,050px를 넘으면 편집 도구를 하단 중앙에, 그 이하의 데스크톱에서는 이미지 추가와 더보기를 오른쪽 아래에 둔다. 더보기에서 도구를 선택하거나 Escape를 누르면 팝오버를 닫는다. 모바일은 중앙 하단 도구에 전체 보기를 함께 두고 핀치로 배율을 바꾼다.

- **속성 시트.** 화면 아래 가장자리에 붙인다. 손잡이를 끌거나 버튼으로 실행해 기본 높이와 전체 화면 높이를 전환한다. 시트가 열리면 하단 편집 도구를 숨기고 기본 높이에서는 시트 머리글에서 전체 보기를 제공한다. 시트가 펼쳐져도 파일 메뉴가 위에 표시되고 ZIP 저장을 실행할 수 있어야 한다. 화면 키보드가 열리면 시트를 보이는 화면의 아래 가장자리에 맞춘다.
- **코드 검토.** 배율과 선택은 기존 캔버스 모델을 재사용한다. 손잡이의 드래그 중 높이는 React 렌더링과 별도로 표시하고, 확정한 열림 상태만 위젯에서 관리한다. 위젯은 화면을 조립하고 기존 파일 저장 기능을 호출한다. [코드 구조](requirements.md#코드-구조)
- **검증.** 1,000px 데스크톱에서 더보기의 화면 이동 선택, 닫힘과 이미지 속성 패널의 포커스 복귀를 확인했다. 모바일 390×844에서는 시트의 하단 밀착, 드래그로 펼치기, Enter로 접기, 펼친 상태에서 ZIP 저장과 시트 높이 유지를 확인했다. 높이 280px의 속성 입력과 닫기, 핀치로 배율을 바꿔도 이미지의 저장된 배치가 바뀌지 않는 조건을 기존 브라우저 검사로 확인했다. 실기기의 화면 키보드와 터치패드는 통합 단계에서 확인한다.

#### 전체 보기의 가림 영역 조회

`전체 보기`에서 닫힌 속성 패널과 모바일 속성 시트 뒤에 숨은 하단 도구는 사각형 조회에서 제외한다. 캔버스, 헤더와 화면에 표시되는 도구 및 패널의 좌표는 실행 시점에 읽는다. [캔버스 화면 이동과 확대](requirements.md#캔버스-화면-이동과-확대) [코드 구조](requirements.md#코드-구조)

`IntersectionObserver`로 사각형을 받아 적용하는 시험에서는 최종 이미지 위치가 같았지만 `전체 보기` 직후 이미지를 선택하거나 조절점을 움직이는 브라우저 검사 일곱 건이 실패했다. 시험 구현을 되돌리자 내보내기, 크기 조절과 속성 검사 36건이 통과했다. 즉시 이어지는 이미지와 조절점 입력을 유지하기 위해 보이는 요소의 좌표는 동기로 확인한다.

1,440×900 데스크톱과 390×844, 320×480 및 853×308 터치 화면에서 속성 패널을 열고 닫으며 `전체 보기`를 실행했다. 모바일에서 시트가 열렸을 때의 동기 사각형 조회는 4회에서 3회로 줄었다. 세 브라우저에서 패널을 닫은 조건의 조회도 3회였다. Chromium에서 패널이 열려 있을 때 이미지의 픽셀 좌표는 네 화면 모두 변경 전과 같았다. Firefox와 Playwright WebKit에서도 이미지가 헤더와 패널에 가려지지 않았다.

브라우저 테스트 74건, 단위 테스트 76건, ESLint, 타입 검사와 운영 빌드가 통과했다.

#### 캔버스 크기가 바뀐 직후의 전체 보기

Chromium에서 캔버스의 화면 너비를 1,200px에서 740px로 바꾸고 같은 브라우저 이벤트에서 `전체 보기`를 실행했다. 그리기 영역이 아직 1,200px일 때 그 너비로 배치해 이미지가 오른쪽 끝에서 잘렸다. 캔버스의 배치 공간과 가림 영역을 한 시점의 화면 치수로 계산하면 그리기 영역의 크기가 뒤이어 갱신돼도 현재 화면 안에 이미지를 맞출 수 있다.

그릴 콘텐츠가 없으면 가림 영역을 읽기 전에 처음 배율과 시점으로 돌아간다. 콘텐츠가 있으면 실행 시점의 좌표를 계속 읽어 패널을 열거나 창 크기를 바꾼 직후에 적용한다. 앞 절의 비동기 좌표 조회에서는 전체 보기 직후 이어지는 입력과 맞지 않는 경우가 있었다.

Chromium, Firefox와 Playwright WebKit에서 같은 너비 변경을 재현했다. 세 브라우저 모두 그리기 영역의 크기가 바뀌기 전에 `전체 보기`를 실행했으며, 변경 뒤 이미지 픽셀의 가로 중심은 740px 영역의 중심과 0.5px 차이였다.

세 브라우저에서 빈 프로젝트를 125%로 확대하고 `전체 보기`를 누르면 100%로 돌아갔다. 캔버스나 가림 요소의 사각형을 조회한 횟수는 0회였다. 1,000×510에서 데스크톱 속성 패널을 열고, 390×844에서 모바일 속성 시트를 펼쳤다가 접은 직후에 각각 `전체 보기`를 눌렀다. 두 화면의 이미지가 패널과 겹치지 않았다. 브라우저 테스트 74건, 단위 테스트 76건, ESLint, 타입 검사와 운영 빌드가 통과했다.

#### 브라우저 페이지를 확대한 상태의 전체 보기

브라우저 페이지를 확대했을 때 `전체 보기`는 현재 보이는 화면과 작업면이 겹치는 부분에서 상단 도구, 하단 도구와 속성 패널을 피한다. 캔버스 배율과 시점을 바꾸고 브라우저 페이지의 확대율을 유지한다.

390×844의 200% 화면에서 기본 속성 시트의 높이와 보이는 화면 높이가 모두 422px여서 작업면이 가려졌다. 페이지가 확대된 세로 화면의 기본 속성 시트에는 보이는 높이의 55%를 적용해 작업면을 남긴다. 같은 검사에서 시트는 약 232px였고, 이미지와 표시 중인 메모는 시트 위에 들어왔다. 가로 화면의 우측 하단 패널은 기존 높이 규칙을 사용한다. [모바일 편집기](elements.md#편집기-1)

Chromium의 390×844, 320×480과 853×308에서 페이지를 200%로 확대하고 속성 패널의 `전체 보기`를 실행했다. 브라우저가 화면의 다른 부분을 표시한 뒤에도 이미지와 메모는 보이는 영역 안에 표시됐고 패널과 겹치지 않았다. 시트를 펼쳐 메모 설정을 열고 접은 뒤 100%로 돌아왔다. 세 화면에서 조작 전후에 저장한 PNG의 내용과 크기는 같았다.

#### 높이가 낮은 모바일 화면의 속성 시트

320×308 화면에서 최신 모바일 시안의 기본 속성 시트는 약 169px 높이였다. 서비스에서는 시트가 247px를 차지해 헤더 아래에 8px만 남았고, `전체 보기`를 눌러도 사진을 식별할 수 없었다. 짧은 화면의 기본 시트 높이를 보이는 화면의 55%로 맞춘다. 시트를 펼치면 화면 전체를 사용하고 설정은 시트 안에서 스크롤한다. [모바일 편집기](elements.md#편집기-1)

캔버스의 배율 계산과 시트의 펼침 상태를 그대로 사용하고 편집기 스타일의 기본 높이를 바꾼다. 시트 높이를 React 상태에 복제하지 않는다. [코드 구조](requirements.md#코드-구조), [프런트엔드 개발 가이드](https://nwlee.com/codes/frontend.md)

Chromium, Firefox와 Playwright WebKit의 운영 미리보기에서 320×280, 320×308, 390×844와 844×390 화면을 확인했다. 320×308에서 `전체 보기`를 누르면 사진이 약 40×29px로 헤더와 시트 사이에 표시됐다. 320×280에서 글자를 200%로 키운 Chromium에서도 사진이 헤더나 시트에 가려지지 않았고 메모 방향, 이미지 높이 입력과 시트 닫기에 접근할 수 있었다.

운영 빌드, ESLint, 타입 검사, 단위 검사 76건과 속성 시트 펼침 및 접힘을 포함한 브라우저 검사 74건이 통과했다.

ESLint, 타입 검사, 운영 빌드, 단위 테스트 76건과 브라우저 테스트 74건이 통과했다.

#### 편집기를 열 수 없을 때 복구 조작

프로젝트 읽기에 실패하면 편집기의 어두운 작업면 가운데에 오류 아이콘과 문구, `다시 열기` 및 `목록으로 돌아가기`를 배치한다. 상단에 공용 목록 버튼을 둔다. 정상적으로 프로젝트를 읽은 뒤 제목과 편집 도구를 표시한다. 존재하지 않는 주소에서는 프로젝트를 찾을 수 없다는 안내를 표시한다. [편집기 상단과 작업면](elements.md#편집기-상단과-작업면)

1,200×760 데스크톱과 390×844 모바일의 Chromium에서 저장소 읽기를 한 번 중단하고 시안의 실패 화면과 비교했다. 작업면의 바탕색, 중앙의 29px 오류 아이콘, 14px 문구와 복구 버튼 위치가 일치했다. 복구 버튼의 높이는 데스크톱에서 38px, 모바일에서 44px였다. 재시도의 저장소 응답을 600ms 늦춰도 버튼 크기와 포커스가 유지됐고, 응답을 받으면 같은 주소에서 프로젝트가 열렸다.

390×844의 Firefox와 Playwright WebKit에서도 복구 버튼과 시안의 크기 및 위치 차이는 0.5px 미만이었다. 세 브라우저의 320×240에서 글자 크기를 200%로 키웠다. 가로 스크롤 없이 오류 작업면 안에서 세로로 스크롤할 수 있었고, 키보드 포커스를 옮기면 두 복구 조작이 각각 화면에 온전히 표시됐다. 존재하지 않는 편집 주소의 안내를 확인한 뒤 목록으로 돌아가 기존 프로젝트를 열 수 있었다.

ESLint, 타입 검사, 운영 빌드, 단위 테스트 76건과 브라우저 테스트 74건이 통과했다.

#### 기기별 내보내기와 파일 상태

[데스크톱 Offcanvas와 범위 조절](elements.md#내보내기-offcanvas와-출력-범위-조절), [모바일 내보내기 바텀 시트](elements.md#이미지-내보내기-바텀-시트), [내보내기 설정과 저장](elements.md#내보내기-설정과-저장)을 적용한다. `features/export-image/ui/`에서 기기별 패널과 공통 미리보기 및 파일 정보를 대조한다.

- **데스크톱 확인.** Offcanvas의 70% 검은 오버레이가 전체 화면을 덮고 배경의 포인터, 스크롤과 편집 단축키가 차단되는지 확인한다. 기본 400px, 최소 320px의 패널을 포인터와 방향키로 조절하고, Tab 순환과 닫기 뒤 포커스 복귀를 확인한다. `출력 범위 조절` 버튼이나 미리보기의 짧은 클릭으로 화면 중앙의 출력 범위 팝업을 연다. 확대된 미리보기의 드래그는 시점만 바꾼다. 팝업은 너비와 높이를 화면의 절반으로 배치하고, 좁은 창에서는 조작에 필요한 최소 너비를 적용한다. 여덟 조절점의 위치와 키보드 접근을 검증한다. 미리보기를 휠로 확대하고 오른쪽 위 초기화 버튼으로 100%로 되돌려도 편집 중인 출력 범위를 유지한다. 범위 적용, 취소와 초기화 후 각각의 치수, 예상 용량과 포커스 복귀를 검증한다.

  **검증 결과.** 내장 브라우저의 1,200×760 화면에서 600×380px 팝업과 배경 가림, 미리보기 오른쪽 위 초기화 버튼을 확인했다. Chromium에서 범위 변경 중 적용 버튼의 위치가 유지됐고 휠 확대 후 미리보기 초기화로 변경한 범위가 되돌아가지 않았다. Offcanvas 위로 편집기 파일 버튼이 올라오던 렌더링을 확인해 겹침 순서를 수정하고, Offcanvas가 해당 위치의 포인터 입력을 받는지 검증했다.
- **모바일 확인.** 시트가 좌우와 아래 가장자리에 붙고 하단 안전 영역을 내부에서 확보하는지 확인한다. 시트 안쪽 너비 560px 전후에서 한 열과 두 열을 비교한다. 기본 높이와 펼친 상태에서 설정과 설정 그룹 사이의 간격 기준이 적용되는지 대조한다. 짧은 세로 및 가로 화면에서 JPG를 선택하고 기본 스크롤바가 보이지 않는 상태로 시트 본문을 세로로 스크롤한다. 품질 입력, 파일 정보와 `이미지 저장`에 접근할 수 있는지 확인한다. 미리보기 배율 조작과 시트 본문 스크롤을 각각 확인하고, 시트를 닫은 뒤 기존 작업면 배율, 시점과 선택을 확인한다. [모바일 내보내기 UI](requirements.md#모바일-내보내기-ui)

  **변경 전 확인.** 390×844 화면에서 기본 시트 높이는 736px이었다. 시트에는 펼침 손잡이가 없고 설정 전체를 한 화면에 맞추며, PNG를 선택해도 JPG 안내 자리가 남아 파일 정보와 저장이 아래로 떨어졌다. 미리보기의 별도 배율 조작과 한도 팝오버는 각각 오른쪽 위 초기화와 시트 내부 상세 화면을 기준으로 갱신한다.

  **검증 결과.** 내장 브라우저의 390×844 운영 화면에서 시트 높이는 기본 582px, 펼친 상태 844px이었고 두 상태의 미리보기 높이는 270px이었다. 본문이 아래로 이어질 때 하단에 그라데이션이 표시됐다. 파일 한도 상세에서 뒤로 가기를 누르면 설정 화면의 한도 상세 버튼으로 포커스가 돌아왔다. 터치 화면에서는 미리보기 밖에서 본문을 스크롤하고, 미리보기 안에서는 한 손가락으로 이동하고 두 손가락으로 확대했다. 조작 전후 PNG 파일의 바이트는 같았다.

  **코드 검토.** 내보내기와 이미지 속성 시트는 같은 손잡이를 사용한다. 모바일 상세 화면과 데스크톱 팝오버는 파일 한도 목록을 공유한다. 미리보기 제스처는 미리보기의 위치와 배율만 바꾼다. 파일 형식, JPG 품질과 저장 요청은 내보내기 기능에서 관리한다. 한도 상세에서 돌아올 때 시트와 품질 값을 유지한다.

  **회귀 검사.** Chromium 터치 화면 320×480, 390×844, 844×390과 853×308에서 파일 형식, 글자 200% 확대와 저장을 확인했다. 전체 브라우저 검사 64건, 단위 검사 76건, 타입 검사, ESLint와 운영 빌드가 통과했다.
- **공통 결과와 가이드.** 첫 합성과 재계산, 미리보기 실패와 재시도, 한도 초과와 저장 실패를 각각 확인한다. 한도 상세에서 너비, 높이, 픽셀 수와 바이트 수를 각 한도와 비교한다. 새 용량을 계산하는 중 이전 미리보기와 파일 정보 자리를 유지하고, 파일명이 길어도 확장자가 보이는지 확인한다. 긴 메모 경고는 합성 전에 표시하며 숨긴 메모는 경고와 합성에서 제외하고 ZIP 복원 시 원문과 표시 상태를 유지한다. 실제 다운로드 파일에서 자르기, 이미지 불투명도와 표시 중인 메모의 배경색이 반영되는지 확인한다. 기능은 출력과 저장 상태를 관리하고 공용 UI는 받은 값과 조작을 표시한다. 화면마다 같은 미리보기와 파일 정보 조작을 재사용한다. 미리보기의 배율과 시점은 출력 파일 및 편집기 배율과 독립적으로 유지한다. [프런트엔드 개발 가이드](https://nwlee.com/codes/frontend.md)
- **TDD와 완료.** `export.test.ts`와 `mobile-export.test.ts`에서 범위 결과, 포커스 복귀, 미리보기 배율 독립, 숨긴 메모와 실제 다운로드 파일의 기존 시나리오를 재사용한다. 회귀 조건이 빠졌으면 해당 사용자 동작의 실패를 먼저 재현한다. 색, 아이콘 정렬, 배경 가림과 파일 상태 영역의 위치는 렌더링으로 확인한다. 일반 창, 터치 에뮬레이션 및 실기기에서 확인한 범위를 각각 기록한다.

#### 패널 머리글과 내보내기 스타일

공용 패널 머리글의 제목과 닫기 배치를 `shared/ui`에서 관리한다. 내보내기 기능의 설정과 Offcanvas 스타일은 `features/export-image`에서 관리한다. 편집기 위젯에는 속성 패널의 화면 배치와 내보내기 버튼을 배치하는 스타일을 둔다. [코드 구조](requirements.md#코드-구조)

데스크톱 Offcanvas의 너비 조절, 범위 조절 대화상자와 포커스 복귀를 확인한다. 모바일 시트의 펼침 높이, 스크롤, 한도 상세 전환과 저장을 기존 브라우저 검사로 확인한다. 속성 패널과 메모 배경색 선택기의 제목과 닫기도 함께 확인한다.

**검증 결과.** 편집기 위젯은 내보내기 버튼 위치와 시트가 열린 동안 편집 도구의 표시 여부를 관리한다. 내보내기와 메모 배경색 선택기는 공용 패널 머리글을 사용한다. Chromium의 브라우저 검사 64건, 단위 검사 76건, 타입 검사, ESLint와 운영 빌드가 통과했다. Firefox 일반 컨텍스트와 Playwright WebKit 영구 프로필에서 데스크톱 패널 너비, 중앙 범위 대화상자, 모바일 시트 높이와 파일 한도 상세의 포커스 복귀를 확인했다.

**파일 저장과 복원.** Chromium 운영 빌드를 1,200×760, 390×844와 853×308px로 열고 목록에서 프로젝트를 생성했다. 편집기에서 저장한 PNG, SVG와 JPG의 치수와 바이트 수는 화면 표시와 일치했다. 편집용 ZIP을 새 프로젝트로 복원하고 편집기를 새로고침한 뒤 다시 저장한 PNG는 원래 파일과 바이트가 같았다.

#### 원본 시안 렌더링과 상태 대조

원본 HTML 네 파일을 Chromium에서 직접 열었다. 1,200×760과 390×844에서 목록, 제목 편집, 내보내기 패널과 시트를 조작했다. 데스크톱 범위 조절 팝업은 600×380px로 열렸고, 모바일에서 시트를 펼쳐도 미리보기 높이는 270px이었다.

두 기기의 시안에서 이미지 속성, 메모 표시 전환과 색상 선택기를 열었다. 시안에서 저장한 ZIP을 목록에 다시 불러왔고, 잘못된 ZIP을 고른 뒤 파일을 다시 선택해 복원했다. 모바일은 속성 시트를 펼친 상태로 파일 메뉴를 열어 ZIP을 저장했다.

- **목록 상태.** 실화면에서 빈 목록 문구가 서비스에는 본문 왼쪽 위에, 시안에는 이미지 아이콘과 함께 목록 영역 가운데에 표시됐다. 빈 상태, 조회 중과 조회 실패를 같은 위치에 두고 실패 시 재시도를 유지한다.
- **내보내기.** 1,200×760에서 시안의 데스크톱 미리보기 높이는 175px, 서비스는 288px이었다. 데스크톱 미리보기 높이와 파일 정보의 위치를 맞춘다. 두 기기의 미리보기 아래에 배율 슬라이더와 현재 값을 표시한다. 모바일에서는 초기화 아이콘을 미리보기 오른쪽 위에 두고 한도 상세에서 Escape를 누르면 설정으로 돌아오게 한다. 출력 범위, 저장 바이트, 핀치와 포커스 복귀는 기존 브라우저 검사로 확인한다.

**수정 후 확인.** 1,200×760에서 데스크톱 미리보기 높이는 175px이다. 설정 바로 아래에 파일 정보와 저장 버튼이 표시된다. 두 기기에서 파일 형식 제목 아래에 PNG, SVG와 JPG가 나란히 놓인다. 390×844 및 853×308에서 미리보기 배율이 보였고 한도 상세에서 Escape를 누르자 기존 값과 시트가 유지되며 한도 상세 버튼으로 포커스가 돌아왔다.

**키보드 검증.** Chromium, Firefox와 Playwright WebKit에서 한도 상세는 첫 Escape에 설정으로 돌아오고, 두 번째 Escape에 시트를 닫아 편집기 내보내기 버튼으로 포커스를 돌렸다.

**목록과 회귀 검사.** 데스크톱, 모바일 세로와 가로에서 빈 목록 안내가 가운데에 표시됐다. 손상된 이미지를 담은 카드의 오류 미리보기는 정상 미리보기와 같은 크기였다. 세 화면에서 글자를 200%로 늘려도 페이지에 가로 넘침이 없었다. 브라우저 검사 64건, 단위 검사 76건, 타입 검사, ESLint와 운영 빌드가 통과했다.

#### 이미지 속성과 메모 설정의 말단 조작

1,200×760과 390×844에서 원본 시안과 서비스를 열어 선택 이미지, 메모 설정과 배경색 선택기를 비교했다. 시안은 썸네일, 파일명과 닫기를 한 줄에 두고, 편집 모드는 아이콘으로 한 행에 표시한다. 치수 단위는 입력 안에 있으며 배치 비율 초기화는 현재 비율 옆에 있다. 서비스는 편집 모드가 세로로 길어져 이 조작들이 아래로 밀렸다.

- **이미지 속성.** 두 기기의 머리글, 배치 및 표시와 품질 구획을 맞춘다. 편집 모드와 치수의 접근 가능한 이름, 자르기, 직접 입력과 원본 복원을 유지한다.
- **메모 설정.** 부착 방향의 순서와 레이블, 선택 표시를 맞춘다. 메모 설정은 기존 저장 동작을 유지한다. 모바일 배경색 선택 화면의 전환과 포커스 복귀는 별도로 대조한다.

**검증 결과.** 1,200×760과 390×844에서 편집 모드 아이콘 세 개와 치수 입력 두 개가 각각 한 줄에 표시됐다. 치수 입력은 화면 안에 들어왔고 픽셀 단위가 각 테두리 안에 표시됐다. 이미지 속성 머리글에 썸네일과 파일명을 한 번만 표시하고, 배치 비율 옆에 초기화 아이콘을 배치했다. 메모의 부착 방향은 위, 아래, 왼쪽, 오른쪽 순서의 두 열로 표시하며 글자 크기 입력의 단위는 테두리 안에 배치했다.

1,000×900에서 데스크톱 속성 패널을 열면 파일 동작 버튼이 패널 왼쪽으로 이동한다. 속성을 닫았을 때 진입 버튼으로 포커스가 돌아왔다. 기존 브라우저 검사 64건과 단위 검사 76건, 타입 검사, ESLint와 운영 빌드가 통과했다.

#### 편집 모드의 선택 표시와 키보드 전환

1,440×900 데스크톱과 390×844 모바일 시안에서 편집 모드와 메모 부착 방향의 선택 배경은 `#F5E2E6`였다. 서비스의 편집 모드 배경은 `#FDE7E9`였다. 두 조작에 같은 선택 배경을 적용하고, 메모 설정의 글자 크기 레이블은 시안과 같은 `글자 크기`로 표시한다. 숫자 입력의 접근 가능한 이름에는 `px`를 포함한다.

두 시안에서 `비율 유지`에 포커스한 채 오른쪽 방향키를 누르면 `비율 유지하지 않음`으로 포커스가 이동하고 선택도 바뀌었다. 서비스에서는 방향키가 포커스만 이동시켰다. 편집 모드를 기본 라디오 그룹과 같은 방식으로 조작할 수 있게 하고, 모드 아이콘에 마우스를 올리거나 키보드 포커스를 옮기면 모드 이름이 표시되도록 한다. 선택으로 바뀐 모드는 이미지 크기 조절과 자르기에 바로 반영한다. [이미지 설정 입력](elements.md#이미지-설정-입력)

Chromium의 데스크톱과 모바일 화면, Firefox의 데스크톱 및 Playwright WebKit의 모바일 화면에서 편집 모드와 메모 부착 방향의 선택 배경을 확인했다. Chromium에서 두 시안과 운영 빌드의 편집 모드 배경을 캡처해 같은 색을 확인했다. 모드를 마우스, 터치와 방향키로 전환하고 `글자 크기` 증가 버튼으로 16px에서 17px로 바꿨다. Chromium에서는 마우스와 키보드로 모드 이름을 열고 Escape로 닫은 뒤 해당 모드에 포커스가 유지됐다. 기존 검사에서 모드가 다른 탭과 크기 조절에 반영됐고 글자 크기를 Enter와 Tab으로 확정할 수 있었다. 단위 테스트 76건, 브라우저 테스트 74건, ESLint, 타입 검사와 운영 빌드가 통과했다.

#### 메모 배경색 선택

390×844의 시안에서는 배경색을 열면 속성 시트의 썸네일과 탭 자리에 뒤로 버튼, 색상 견본과 색 코드 입력을 표시했다. 색을 바꾼 뒤 같은 시트의 메모 탭으로 돌아오며 시트 손잡이는 계속 보였다. 데스크톱 시안의 선택기는 속성 패널 왼쪽 하단에 간격을 두고 열렸다.

시안과 같이 두 기기의 배치를 나누고 견본과 색상 코드 입력 및 저장 동작을 재사용한다. 기본 높이와 펼친 모바일 시트에서 뒤로와 Escape의 포커스 복귀, 파일 메뉴 열기, 잘못된 색상 코드와 재접속 뒤 색상 복원을 확인한다. 데스크톱의 팝오버 좌표와 좁은 높이에서의 스크롤도 확인한다.

**검증 결과.** 390×844에서 색상 선택기를 열면 시트가 기본 높이일 때도 견본 여섯 개와 색상 코드 입력이 나타났다. 시트를 펼쳐 파일 메뉴를 열고 Escape로 닫아도 색상 선택기가 유지됐다. 뒤로 가기와 색상 선택기에서의 Escape는 메모 탭의 배경색 버튼으로 포커스를 돌렸다. 올바르지 않은 코드는 입력 오류를 표시했고 올바른 코드로 바꿔 선택기를 다시 열면 저장한 값을 표시했다. 이 흐름은 Chromium, Firefox와 Playwright WebKit에서 확인했다.

1,200×760에서는 팝오버를 속성 패널 왼쪽 아래에 8px 떨어뜨렸다. 320×480에서는 색상 선택기가 시트 내부에서 스크롤되고 시트 밖으로 넘치지 않았다. 기존 브라우저 검사 64건, 타입 검사, ESLint와 운영 빌드가 통과했다.

390×844 모바일 시안에서 색 견본을 탭하면 색이 적용되고 선택기가 열린 상태로 유지됐다. 서비스에서는 견본을 선택한 입력이 진입 버튼의 전환 동작에도 전달되어 선택기가 닫혔다. 모바일 진입 버튼과 시트 안의 선택기를 분리해 견본을 바꾼 뒤에도 색 코드를 편집할 수 있게 했다. 데스크톱 팝오버는 React Aria의 `DialogTrigger`가 열고 닫는다. 두 기기에서 견본과 색 코드 입력 및 저장을 공유한다. [프런트엔드 개발 가이드](https://nwlee.com/codes/frontend.md)

Chromium, Firefox와 Playwright WebKit의 390×844 터치 입력에서 견본 두 개를 연달아 선택해 색상 코드와 선택 표시가 갱신되는지 확인했다. 잘못된 코드의 안내, 유효한 코드의 저장, 돌아가기 뒤 버튼 포커스와 새로고침 뒤 색상 복원도 확인했다. Chromium의 320×308, 320×480과 844×390에서 페이지를 200%로, 390×844에서는 400%로 확대한 상태로 견본 선택, 색 코드 입력과 돌아가기를 사용했다. 브라우저 테스트 74건과 단위 테스트 76건, ESLint, 타입 검사와 운영 빌드가 통과했다.

#### 배치 전환 중 메모 배경색 편집

최신 데스크톱과 모바일 HTML 시안에서 색 코드를 입력하고 일부 문자를 선택한 채 창 너비를 바꿨다. 각 시안은 입력값, 포커스와 선택 범위를 유지했다. 서비스에서는 팝오버와 시트 내 선택기 사이를 전환하면 확정 전 코드는 남았지만 포커스가 닫기 버튼으로 이동했다. [메모 설정 입력](elements.md#메모-설정-입력)

배치 전환 후에도 색 코드 입력란이나 같은 색 견본에서 조작을 이어간다. 색 코드에서는 커서 위치와 문자 선택 범위도 유지한다. 팝오버가 닫히는 중에는 배경에 남은 포커스 제한이 해제된 뒤 시트의 입력란을 사용한다. 견본에 포커스가 있었다면 새 배치에 같은 견본이 표시된 뒤 포커스를 옮긴다. [코드 구조](requirements.md#코드-구조)

열기 직후와 닫은 뒤의 포커스, 저장된 배경색과 편집 중인 색 코드가 서로 영향을 주는지 확인한다. 잘못된 코드의 오류 안내, 견본 선택과 화면 위치를 기존 브라우저 검사로 확인한다.

Chromium, Firefox와 Playwright WebKit에서 1,310×830 데스크톱과 390×645 모바일을 오갔다. 입력 중인 코드와 커서 위치 및 문자 선택 범위가 유지됐고, 확정 전에는 적용된 색이 흰색이었다. Enter로 색 코드를 적용한 뒤 연노랑 견본에 포커스한 채 두 배치를 왕복하고 Space로 선택했다.

두 배치에서 Escape로 선택기를 닫으면 메모 설정의 배경색 버튼으로 포커스가 돌아갔다. 저장한 견본을 배경색 버튼에서 확인했으며 문서의 스크롤 좌표는 (0, 0)이었다. 운영 빌드, ESLint, 타입 검사, 단위 테스트 76건과 브라우저 테스트 74건이 통과했다.

#### 페이지를 확대한 상태의 메모 배경색 선택

390×844를 400%로 확대하면 색 견본 너비는 약 17px, 뒤로 가기 버튼의 너비는 약 22px이었다. 320×480을 같은 배율로 확대했을 때는 가로로 16px이 넘쳤고, 선택기 영역이 손잡이와 세로로 17px 겹쳐 시트를 펼칠 수 없었다. 390×844 기본 배율에서는 시안의 3열을 적용한다. 선택기가 좁아지면 공통 터치 크기에 맞춰 견본을 2열 또는 1열로 배치한다. 매우 좁으면 제목을 뒤로 가기 버튼 아래에 두고, 선택기 본문은 손잡이 아래에서 시작한다. [프런트엔드 개발 가이드](https://nwlee.com/codes/frontend.md)

Chromium에서 320×480을 200%로 확대했을 때 견본은 2열이었다. 320×480과 390×844를 400%로 확대하면 한 열로 배열했고 견본과 뒤로 가기의 너비는 44 CSS px 이상이었다. 가로 넘침과 손잡이 겹침은 0px이었다. 가장 짧은 경우 본문 높이가 34 CSS px였으며, 시트를 펼치고 본문을 세로로 밀어 마지막 견본, 색 코드 입력과 뒤로 가기를 사용했다. 390×844 기본 배율의 3열과 색 저장은 Chromium, Firefox와 Playwright WebKit에서 확인했다. 브라우저 테스트 74건, 단위 테스트 76건, ESLint, 타입 검사와 운영 빌드가 통과했다.

#### 데스크톱 속성 패널의 메모 조작과 스크롤

1,200×760에서 패널과 머리글의 크기는 데스크톱 시안과 일치했다. 스크롤할 때 머리글 바로 아래에 내용이 지나가도록 14px의 위쪽 여백을 스크롤 본문에 포함했다. 썸네일, 이름과 닫기 버튼은 제자리에 표시한다.

데스크톱 시안과 같이 메모 표시 스위치의 행 높이는 38px, 방향 선택지 두 행의 높이 합과 행 사이 간격은 79px로 맞췄다. 글자 크기와 배경색 버튼의 배치를 조정한 뒤 배경색 버튼의 세로 위치는 시안과 약 1px 차이였다. 데스크톱과 모바일에서 같은 것으로 확인한 선택 색, 아이콘과 견본의 표현을 한 곳에서 관리한다. 스위치와 증감 버튼은 기기별 조작 크기를 적용한다.

800×450에서 글자를 200%로 키우면 배경색 팝오버의 왼쪽이 화면 밖으로 잘렸다. React Aria가 제공하는 기준 패널 너비를 사용해 팝오버를 패널 왼쪽에 남는 공간 안에 표시한다.

Chromium, Firefox와 Playwright WebKit의 1,200×760과 1,000×510, 글자를 200%로 키운 800×450에서 본문을 스크롤하고 메모 글자 크기를 변경했다. 스크롤바가 숨겨진 상태에서 본문을 움직여도 머리글의 위치가 유지됐다. 색 선택기는 화면 안에 표시됐고 Escape를 누르면 배경색 버튼으로 포커스를 돌렸다. 너비 입력에 포커스를 옮기면 본문이 스크롤돼 입력란이 나타났다. 390×844의 모바일 시트에서는 스위치, 방향 선택지, 글자 크기 입력과 배경색 버튼의 좌표 및 크기가 변경 전과 같았다.

1,000×510의 시안은 패널 아래에 하단 도구 묶음을 표시하고 화면 하단과 패널 사이에 76px을 확보했다. 당시 서비스는 패널 왼쪽에 하단 도구를 표시해 아래로 18px만 비웠다. [데스크톱 속성 패널 아래의 하단 도구](#데스크톱-속성-패널-아래의-하단-도구)

브라우저 테스트 74건, 단위 테스트 76건, ESLint, 타입 검사와 운영 빌드가 통과했다. 전체 브라우저 검사 한 차례에서 모바일 미리보기 핀치 뒤 PNG 다운로드를 기다리다 시간 초과가 발생했다. 그 검사는 단독 실행과 전체 재실행에서 통과했다.

#### 페이지를 확대한 상태의 데스크톱 이미지 속성

기본 배율의 1,280×760과 1,000×510에서 시안과 서비스의 패널, 머리글과 닫기 버튼 위치가 같았다. 같은 시안을 200%와 300%로 확대하면 보이는 화면 밖으로 패널과 닫기 버튼이 밀렸다. 서비스의 기존 배치도 같은 위치였다. 확대할 때 현재 보이는 영역의 오른쪽에 패널을 배치하고 본문만 세로로 스크롤할 수 있게 한다. 메모 배경색 선택기는 확대 상태에서 보이는 영역 안에 배치한다. [데스크톱 편집기 UI](requirements.md#기본-기준) [프런트엔드 개발 가이드](https://nwlee.com/codes/frontend.md)

두 화면 크기에서 확대 후 닫기, 너비 설정의 키보드 접근, 메모 배경색 선택과 색 코드 입력을 확인한다. 색 선택기를 닫으면 배경색 버튼이, 패널을 닫으면 돌아간 포커스의 버튼이 현재 보이는 화면 안에 있어야 한다. 확대를 해제한 뒤 패널 크기와 메모 설정을 시안과 다시 대조한다. 화면과 브라우저 포커스 동작은 브라우저로 검증한다. [코드 구조](requirements.md#코드-구조)

Chromium에서 두 화면을 200%와 300%로 확대해 닫기 버튼과 머리글이 보이는 상태로 설정 본문을 스크롤했다. 1,280×760에서는 너비 입력으로 포커스를 옮겼고, 1,000×510에서는 배경색 팝오버에서 색 코드를 입력해 저장했다. Escape로 색 선택기를 닫으면 배경색 버튼에 포커스가 돌아왔다. 속성을 닫은 뒤 브라우저는 최종 포커스가 놓인 속성 또는 더보기 버튼을 보이는 영역에 표시했다. 문서 스크롤 좌표는 (0, 0)이었다. 좁은 창에서 더보기로 다시 열었을 때도 닫기 버튼은 화면 안에 있었다. 배율을 100%로 되돌리면 시안의 머리글, 닫기와 패널 좌표로 돌아왔다.

확대 상태에서 메모 배경색과 내보내기 한도 팝오버는 공용 위치 기준을 사용한다. 1,000×510을 300%로 확대한 상태에서 두 팝오버는 높이 154px 안에 표시됐다. 설정, 한도 상세와 캔버스로 복귀하는 흐름도 확대 상태에서 확인했다. 브라우저 테스트 74건과 단위 테스트 76건, ESLint, 타입 검사와 운영 빌드가 통과했다. 확대와 화면 이동 검증은 Chromium의 브라우저 확대 에뮬레이션을 사용했다.

#### 메모 배경색 행의 열림 상태

1,280×760 데스크톱과 390×844 모바일 시안에서 메모 배경색을 열면 견본과 색 코드가 유지됐다. 포인터가 버튼에 있을 때만 분홍빛 효과가 보였고, 포인터를 옮기면 색 선택기가 열린 상태에서도 행이 투명했다. 서비스에서는 포인터를 옮겨도 행에 회색 배경이 남았다. 색 선택기를 여는 동작에서는 행의 기본 바탕, 견본과 색 코드를 유지한다. 키보드 포커스와 색 선택은 기존 동작을 검증한다. [이미지 속성 UI](requirements.md#기본-기준) [프런트엔드 개발 가이드](https://nwlee.com/codes/frontend.md)

Chromium의 두 화면에서 색 선택기를 열고 포인터를 옮기는 동안 행의 기본 바탕, 흰색 견본과 `#FFFFFF`가 유지됐다. 데스크톱에서 열기 전에 포인터를 올렸을 때는 시안과 같은 분홍빛이 나타났다. 색 선택기 안으로 포커스가 옮겨지면 행은 기본 바탕을 표시했다. 메모 배경색 행, 내보내기 미리보기 조작과 파일 메뉴에서 같은 포인터 강조 색을 공용으로 사용한다. 운영 빌드, ESLint와 브라우저 테스트 74건이 통과했다.

#### 치수와 메모 글자 크기의 포커스 표시

1,280×760 데스크톱과 390×844 모바일 시안은 너비, 높이와 메모 글자 크기에서 숫자와 단위를 감싼 영역에 2px 선을 한 겹 그렸다. 서비스의 너비와 높이에는 바깥 테두리 및 숫자 영역 안의 포커스 선이 함께 보였고, 메모 글자 크기의 바깥 테두리는 색만 바뀌었다. 세 입력에 같은 바깥선과 안쪽 여백을 적용한다. 숫자와 단위의 위치는 [세로 가운데 정렬](#입력값과-단위의-세로-가운데-정렬)에서 확인한다. [이미지 속성 UI](requirements.md#기본-기준) [프런트엔드 개발 가이드](https://nwlee.com/codes/frontend.md)

클릭, 탭과 키보드로 세 입력을 열고 숫자 영역의 선, 단위를 감싼 선, 입력 높이와 단위 위치를 시안과 대조한다. 프로젝트 이름 검색과 색 코드 입력은 필드 자체에 한 겹을 표시하고, 프로젝트 제목은 아래쪽 한 줄로 표시한다. 너비와 높이의 검증 및 저장, 메모 글자 크기의 증감과 저장, 불투명도 값 조절은 기존 회귀 검사로 확인한다. [코드 구조](requirements.md#코드-구조)

**검증 결과.** 1,280×760에서 클릭과 Tab, 390×844에서 탭과 Tab으로 확인했다. 세 입력은 시안과 같은 2px 바깥선과 단위 위치를 표시했다. 기본 높이는 각각 36px, 38px이다. 기본 테두리는 패널 배경과의 대비를 유지하기 위해 서비스의 기존 색을 사용한다. 높이가 낮은 모바일 화면에는 기존의 좁은 세로 여백과 줄 높이를 적용했다. 320×280에서 글자 크기를 200%로 늘려도 높이 입력을 열고 값을 저장하는 회귀 검사가 통과했다.

#### 입력값과 단위의 세로 가운데 정렬

모바일에서 숫자 키보드를 열어도 너비, 높이와 메모 글자 크기의 숫자와 단위를 필드 높이의 가운데에 놓는다. 포커스 전후에 입력 위치와 높이를 비교하고, 데스크톱과 모바일 HTML 시안의 필드 배치를 각각 확인한다. 값을 입력하고 저장한 뒤 필드와 포커스가 정상 동작하는지 기존 브라우저 검사로 확인한다. 화면 배치를 확인하는 변경이므로 별도 단위 TDD를 적용하지 않는다. [공통 UI 기준](requirements.md#기본-기준) [입력과 모달](elements.md#공통-표현)

390×395 Chromium에서 이미지 너비 입력의 바깥 높이는 38px였지만 입력 상자의 중심은 5.8px 위에 있었다. 높이가 낮은 화면에 적용한 안쪽 여백과 줄 높이가 입력 상자를 줄였고, 숫자와 단위를 기준선으로 맞추는 배치가 필드의 남은 세로 공간을 아래쪽에 남겼다. 포커스 전후 좌표는 같았다. 좁은 화면의 여백과 줄 높이를 유지하고 공용 필드에서 숫자와 단위를 세로 가운데에 맞춘다.

Android 14 에뮬레이터의 Chrome에서 숫자 키보드를 열어 콘텐츠 표시 영역을 412×368px로 줄였다. 같은 화면에 변경 전 스타일을 적용하자 필드 중앙과 너비 입력 상자의 중심이 5.94px, 단위 상자의 중심이 4.04px 어긋났다. 공용 Flexbox 가운데 정렬을 적용한 뒤 두 차이는 모두 0px이었고 바깥 높이는 38px였다. 높이와 메모 글자 크기 필드도 포커스 상태에서 바깥 높이 38px와 세로 가운데 정렬을 유지했다.

Chromium과 Playwright WebKit의 모바일 시안에서는 너비와 높이 입력 상자가 바깥 필드의 가운데에 있었다. Firefox의 데스크톱 시안에서 입력 상자는 중앙보다 1.25px 위에 있었다. 서비스는 Chromium과 Playwright WebKit의 모바일 크기와 Firefox의 데스크톱 크기에서 포커스 전후 입력 상자와 단위를 가운데에 유지했다. 운영 빌드, ESLint, 타입 검사, 단위 테스트 76건과 브라우저 테스트 74건이 통과했다.

#### 이미지 치수 입력의 표시 자릿수

데스크톱과 모바일 시안에서 너비를 소수로 입력하면 확정 후 정수로 표시됐다. 서비스는 이미지 치수를 소수로 입력하고 저장할 수 있다. 입력에 포커스했을 때도 마지막 확정 치수를 소수 둘째 자리까지 표시하고, 사용자가 작성하는 값을 입력 중 그대로 표시한다. 자르기 모드의 기본 표시가 허용 상한을 넘지 않게 한다. 입력을 바꾸지 않고 확정해도 표시 자릿수에 맞춰 저장값이 변경되지 않아야 한다. [편집 조작](requirements.md#편집-조작)

두 기기에서 숫자가 잘리지 않고 단위가 표시되는지, 변경하지 않은 입력과 직접 입력한 소수가 편집용 ZIP에 정확히 남는지 확인한다. 자르기 상한은 기존 치수와 입력 검증을 사용한다. 기존 브라우저 테스트를 다시 실행하고 별도 테스트 코드는 추가하지 않는다.

**검증 결과.** Chromium 데스크톱과 모바일, Firefox 데스크톱 및 Playwright WebKit 모바일에서 너비에 입력한 `248.246105334588`이 확정 뒤 `248.25`로 표시됐다. 포커스했을 때 수치가 입력란 안에 들어갔고, 값을 바꾸지 않고 Enter를 누른 뒤 저장한 편집용 ZIP에는 입력한 너비가 그대로 남았다. 자르기 모드에서 입력란과 현재 치수 요약은 `248.24`를 표시했다. 상한을 넘는 `248.25`를 입력하면 오류가 표시됐고 저장된 너비는 유지됐다.

#### 화면 키보드 전환 중 모바일 바텀 시트 하단

실기기에서 이미지 너비를 탭하면 이미지 속성 시트와 숫자 키보드 사이에 작업면이 드러났다. 속성 시트는 기본과 전체 높이로 열고, 목록 필터는 프로젝트 이름에 포커스해 각각 화면 키보드를 열었다 닫는다. 키보드가 전환되는 동안 각 시트의 하단이 브라우저에 보이는 웹 콘텐츠의 하단과 맞는지 확인한다. 내보내기와 ZIP 불러오기 확인도 같은 하단 배치 기준을 적용한다. [공통 UI 기준](requirements.md#기본-기준) [프런트엔드 개발 가이드](https://nwlee.com/codes/frontend.md)

닫힌 상태, 전환 중과 키보드가 열린 뒤를 각각 관찰한다. 브라우저 표시 영역의 높이와 위쪽 위치를 바꾸고 CSS 배치 영역과 브라우저가 보고한 창 높이가 다른 경우도 확인한다. 시트 아래에 배경이 나타나는지, 페이지 위치 및 입력 포커스가 바뀌는지 비교한다.

**검증 결과.** Android 14 에뮬레이터의 Chrome에서 기본 높이와 펼친 높이의 이미지 속성 시트, 목록 필터의 화면 키보드를 열고 닫았다. 측정한 프레임에서 시트 하단과 표시 영역 하단의 차이는 0px이었으며 페이지 스크롤 위치도 그대로였다. Chromium에서 표시 영역의 높이와 위쪽 위치를 7단계로 바꿔 속성, 내보내기, 목록 필터와 ZIP 확인 시트를 확인했다. 모든 단계에서 하단의 틈과 페이지 스크롤은 0px이었다. iOS Safari 실기기 확인은 남아 있다.

모바일 화면 키보드가 열릴 때 배치 영역의 높이를 줄이도록 변경한 운영 빌드에서 다시 검증했다. Android Chrome의 이미지 너비 입력과 목록의 프로젝트 이름 검색에 포커스해 키보드를 열고 닫았다. 기본 및 펼친 속성 시트와 목록 필터 시트 모두 관찰한 전환 프레임에서 시트 하단과 표시 영역의 하단 차이는 0px이었다. Playwright WebKit에서도 표시 영역의 높이와 위쪽 위치를 7단계로 바꿔 속성, 색 코드 입력, 내보내기, 목록 필터와 ZIP 확인 시트의 하단이 붙어 있음을 확인했다.

속성 시트 그림자를 변경한 뒤 Android 14 에뮬레이터에서 목록 필터도 다시 확인했다. 프로젝트 이름 입력에 포커스하면 표시 높이가 약 773px에서 461px로 줄었고, 키보드를 닫으면 773px로 돌아왔다. 두 상태 모두 필터 시트 하단과 표시 영역 하단의 차이는 0.01px 이하였다. 검색을 적용하자 일치하는 프로젝트가 표시됐고 필터 버튼으로 포커스가 돌아왔다.

운영 빌드, ESLint, 타입 검사, 단위 테스트 76건과 브라우저 테스트 74건이 통과했다.

#### 모바일 메모 설정의 간격과 표시

390×844에서 메모 탭과 배경색 선택 화면을 시안과 대조했다. 메모 표시 스위치의 켜짐과 꺼짐 색을 시안에 맞췄다. 부착 방향은 2×2 배열의 높이 37px인 선택지, 17px 화살표와 선택된 항목의 분홍색 배경과 굵은 글자로 표시한다. 부착 방향 첫 행은 시안과 같은 상단 284px에 배치됐다.

메모 글자 크기 입력의 테두리는 높이 38px이며 증감 버튼은 각각 44×44px의 터치 영역을 유지한다. Firefox에서는 숫자 필드의 내부 입력 너비가 증감 버튼을 시트 오른쪽으로 밀었다. 숫자와 단위를 감싸는 영역의 너비를 지정해 한 묶음으로 배치한다. 배경색 버튼의 상단은 변경 전 453px에서 시안과 같은 437px로 이동했다. 19px 견본, 굵은 색 코드와 오른쪽 화살표를 같은 줄에 표시한다. 색 선택 화면에서 견본과 색 코드 입력 사이의 간격을 맞췄다.

Chromium, Firefox와 Playwright WebKit에서 390×844의 기본 글자 크기, 320×240과 853×308의 200% 글자 크기로 확인했다. 방향을 왼쪽으로 바꾸고 17px과 `#CCAABB`를 저장했다. 색 선택기를 닫으면 배경색 버튼으로 포커스가 복귀했고, 메모를 껐다가 다시 켜면 세 값이 복원됐다. 모든 화면에서 시트 본문의 가로 넘침은 0px이었다.

기존 브라우저 테스트 74건과 단위 테스트 76건, ESLint, 타입 검사와 운영 빌드가 통과했다. 증감과 직접 입력, 색 선택을 연달아 실행한 초기 검증에서 React의 `flushSync` 경고가 한 차례 발생했다. 이후 세 브라우저에서 실행한 메모 표시와 색 저장 검증에는 같은 경고가 나타나지 않았다.

#### 메모 글자 크기 저장 중 입력 유지

390×844의 Chromium에서 글자 크기 증감 버튼을 사용하거나 Enter로 값을 확정할 때 경고를 재현했다. React가 저장 중 입력란을 비활성화하는 순간 입력 포커스가 빠졌고, React Aria의 `NumberField`가 포커스를 잃으며 값을 확정하는 과정에서 `flushSync`를 호출했다.

글자 크기는 이미지 불투명도와 품질이 사용하는 수치 편집 상태를 재사용한다. 저장 중에도 숫자 입력을 계속 사용하며 마지막으로 확정한 값을 표시한다. 저장에 성공하면 React Router의 로더 결과 갱신과 같은 우선순위에서 임시값을 정리한다. 그래야 로더에 새 값이 반영되기 직전에 이전 저장값이 잠깐 나타나 입력 중인 숫자를 덮는 현상을 피할 수 있다. 저장에 실패하면 직전 저장값과 오류를 함께 표시한다.

Chromium, Firefox와 Playwright WebKit에서 증감 버튼과 Enter로 17, 12, 48, 27px을 연달아 적용했다. 입력란에서 포커스가 빠지거나 이전 값이 다시 표시되는 경우는 없었고, 바로 저장한 ZIP에는 27px이 들어 있었다. 28px의 저장을 한 번 실패시키면 입력값이 27px로 돌아가면서 오류가 표시됐다. 포커스를 유지한 채 재시도해 다시 저장한 ZIP은 28px을 담았다. 색 선택기를 닫으면 포커스가 배경색 버튼으로 돌아왔고 세 브라우저에서 같은 경고가 발생하지 않았다.

이미지별 JPG 품질의 실패 후 재시도와 불투명도 저장을 포함해 브라우저 테스트 74건, 단위 테스트 76건, ESLint, 타입 검사와 운영 빌드가 통과했다.

#### 이미지별 JPG 품질 미리보기

1,200×760의 시안에서 품질 미리보기는 높이 84px의 밝은 중립색 배경 가운데에 있었다. 같은 화면의 서비스에서는 가로로 긴 이미지 한 장의 미리보기가 200px 높이로 표시되어 메모 설정이 아래로 밀렸다. 미리보기 영역의 높이를 정하고 사진 비율, 자르기 및 품질 반영을 유지한다. 생성 중과 오류 상태에서도 메모 설정 위치가 변하지 않는지 확인한다.

**검증 결과.** 1,200×760과 390×844에서 미리보기 영역은 84px이었다. 합성 결과는 사진 비율을 유지하며 가운데에 표시됐다. 생성 요청을 늦추거나 실패시켜도 미리보기 높이와 데스크톱 메모 제목의 위치가 유지됐다. 자르기 영역과 JPG 품질이 미리보기 및 저장 파일에 반영되는 브라우저 검사도 통과했다. 전체 브라우저 검사 64건, 단위 검사 76건, 타입 검사, ESLint와 운영 빌드가 통과했다.

**미리보기 생성 실패와 다시 시도.** 이미지별 JPG 품질을 바꾼 직후 JPG 디코딩을 실패시키면 미리보기에 오류 문구만 표시돼 현재값으로 다시 생성할 수 없었다. 내보내기 미리보기의 진행 아이콘, 오류 안내와 `다시 시도` 버튼을 이미지별 미리보기에서도 사용한다. 다시 시도할 때 슬라이더 값을 유지하고 포커스를 미리보기 영역으로 옮긴다. [이미지 설정 입력](elements.md#이미지-설정-입력)

Chromium에서 정상 미리보기 높이는 1,200×760에서 83.6px, 390×844에서 92.8px로 각 HTML 시안과 같았다. JPG 생성 실패 전후와 다시 시도 후에도 같은 치수였다. Chromium, Firefox와 Playwright WebKit에서 모바일 390×844 및 320×480을 확인했다. 320×480에서는 글자를 두 배로 키운 뒤에도 미리보기 안에서 오류와 다시 시도 버튼을 사용할 수 있었다.

Chromium에서 첫 미리보기의 디코딩을 지연한 뒤 실패시켰다. 진행 아이콘, 오류와 복구된 미리보기가 차례로 같은 영역에 표시됐다. 품질을 99로 바꾼 뒤 실패시켰을 때도 다시 시도한 후 값이 99였다. 전체 이미지 내보내기의 JPG 미리보기를 같은 방법으로 실패시킨 뒤 다시 시도하자 합성 이미지가 표시되고 저장 버튼을 사용할 수 있었다.

ESLint, 타입 검사, 운영 빌드, 단위 검사 76건과 브라우저 검사 74건이 통과했다.

#### 모바일 이미지 설정의 세로 간격

390×844에서 495×288px 이미지를 선택하고 속성 시트를 펼쳤다. 파일명 아래 편집 모드와 치수 입력란은 시안과 같은 높이에 표시됐다. 배치 비율 조절선의 위쪽은 시안보다 약 17px, JPG 미리보기의 위쪽은 약 22px 아래에 있었다.

원본 복원 버튼은 44×44px의 터치 영역을 확보하고, 치수 오류 줄 오른쪽의 빈 공간을 사용해 배치 비율 조절선을 시안의 높이에 맞췄다. 불투명도 수치 입력란은 26px 높이로 배치하고 가로 입력 영역을 넓혔다. 배치 비율 조절선과 `표시와 품질` 제목의 세로 위치는 시안과 1px 이내로 일치했고 JPG 미리보기의 차이는 약 3px였다. 치수와 저장 오류를 위한 공간은 미리 확보한다.

Chromium, Firefox와 Playwright WebKit에서 320×240, 390×844, 853×308 화면의 기본 및 200% 글자 크기를 확인했다. 너비에 0을 입력하면 오류가 표시됐고 조절선 위치는 유지됐다. 원본 복원 버튼을 누르면 495×288px로 돌아왔다. 불투명도를 직접 입력한 뒤 시트를 다시 열어 저장값을 확인했고, 키보드로 JPG 품질을 조절했다. 브라우저 테스트 74건, 단위 테스트 76건, ESLint, 타입 검사와 운영 빌드가 통과했다.

#### 표시와 품질 설정의 세로 정렬

불투명도 조절, 이미지별 JPG 품질 조절과 미리보기를 두 화면에서 Flexbox로 세로 배치한다. 미리보기 위에는 공통 간격을 사용하고, 두 저장 오류에 필요한 공간은 미리 확보한다. [UI 기본 기준](requirements.md#기본-기준) [이미지 설정 입력](elements.md#이미지-설정-입력)

같은 화면 크기에서 `표시와 품질` 제목을 기준으로 미리보기의 위치를 시안과 비교한다. 불투명도를 직접 입력하고 JPG 품질을 키보드로 조절한다. 각 저장을 실패시킨 뒤 기존 값으로 돌아오는지, 오류가 나타나도 미리보기 위치와 크기가 유지되는지, 재시도한 값이 보존되는지 확인한다.

**검증 결과.** Chromium에서 제목과 미리보기 사이의 세로 간격을 시안과 비교했다. 1,440×900 데스크톱에서는 차이가 7.39px에서 1.61px로 줄었고, 390×844 모바일에서는 3.39px에서 0.39px로 줄었다.

Chromium의 1,440px, 390px와 320px 화면 및 Firefox와 Playwright WebKit의 390px 화면에서 두 항목의 저장을 각각 중단했다. 입력값은 마지막 저장값으로 돌아갔고 오류 안내가 표시될 때도 미리보기의 위치와 크기가 유지됐다. 저장을 다시 시도한 값은 새로고침 후 IndexedDB에서 확인했다. 브라우저 검사 74건, 단위 검사 76건, ESLint, 타입 검사와 운영 빌드가 통과했다.

#### 모바일 배치 비율의 원본 복원 정렬

390×844에서 배치 비율의 값 끝과 원본 복원 아이콘을 HTML 시안과 대조했다. 서비스에서 44px 터치 너비를 값 옆에 모두 확보하자 값과 아이콘이 시안보다 왼쪽에 놓였다. 값 옆에는 시안의 27px 너비를 두고, 그 가운데에 44×44px 버튼을 배치한다. 시트 본문은 양쪽 여백까지 스크롤 영역에 포함해 버튼 전체에 닿을 수 있게 한다.

모바일 브라우저에서 페이지를 400% 확대하면 기존 이미지 설정의 본문이 가로로 최대 74 CSS px 넘쳤고 너비나 배율을 조작할 때 반대편 레이블이 잘렸다. 패널의 콘텐츠 폭이 좁으면 편집 모드, 치수, 배치 비율과 메모 설정을 여러 줄에 배치한다. 두 탭을 나란히 둘 공간이 좁을 때는 세로로 배치하고 패널 안에서 스크롤해 접근한다. [UI 기본 기준](requirements.md#기본-기준) [이미지 설정 입력](elements.md#이미지-설정-입력)

**검증 결과.** Chromium 390×844에서 비율 값의 오른쪽 끝과 복원 아이콘의 좌표는 시안과 1 CSS px 이내로 일치했다. 아이콘 오른쪽의 터치 영역을 눌러 410px로 바꾼 이미지를 원본 495×288px로 복원했다. 너비에 0을 입력해 오류를 표시했을 때도 복원 버튼의 위치와 저장된 치수가 유지됐다. Firefox와 Playwright WebKit의 같은 모바일 너비에서도 복원 버튼을 조작했다. Chromium의 320×240과 844×390, 320×240에서 글자 크기 200% 조건에서도 가로 넘침 없이 조작했다.

Chromium의 390×844와 320×480 모바일 에뮬레이션에서 페이지를 400% 확대했다. 두 탭의 패널과 설정 본문에 가로 넘침이 없었고 너비 변경, 원본 복원, 메모 글자 크기 변경과 부착 방향 선택을 확인했다. 메모 색상 코드를 Enter로 적용하고 입력란에서 Escape를 누르면 배경색 버튼으로 포커스가 돌아왔다. ESLint, 타입 검사, 단위 테스트 76건, 브라우저 테스트 74건과 운영 빌드가 통과했다.

#### 배치 비율과 치수 입력의 동기화

배치 비율, 너비와 높이 입력란, 현재 치수 안내가 같은 치수에서 표시값을 구하도록 정리한다. [편집 조작](requirements.md#편집-조작)의 순환 업데이트 방지 기준에 따라 사용자 입력의 확정 시점에만 기존 치수 저장을 호출한다. 비율 유지, 비율 유지하지 않음과 자르기의 치수 규칙을 재사용하고, 늦은 저장 응답이 더 최근 조작의 표시를 덮어쓰지 않도록 한다. [코드 구조](requirements.md#코드-구조) [프런트엔드 가이드](https://nwlee.com/codes/frontend.md)

모바일에서 슬라이더를 여러 위치로 끄는 동안 손을 떼기 전부터 세 표시가 일치하는지 확인한다. 데스크톱에서 너비의 소수값을 확정하면 슬라이더와 높이가 갱신되는지 확인한다. 비율 유지하지 않음 모드에서 높이만 바꾸면 배치 비율을 유지해야 한다. 저장을 보류한 상태에서 치수를 변경했다가 원래 값으로 되돌린 뒤 마지막 치수가 새로고침 후에도 표시되는지 확인한다. [속성 패널 브라우저 테스트](../../../apps/canvas/tests/browser/inspector.test.ts)

**검증 결과.** Chromium의 390×844 모바일 터치 환경에서 슬라이더를 양방향으로 움직이는 동안 입력란과 현재 치수가 함께 바뀌었다. 데스크톱에서 너비를 562.95px로 확정하자 높이와 배치 비율이 각각 562.95px와 112.59%로 바뀌었다. 비율 유지하지 않음 모드에서는 높이를 바꿔도 너비와 배치 비율을 유지했다.

IndexedDB 쓰기를 보류한 상태에서 배치 비율을 변경하고 원래 너비를 다시 입력했다. 조작당 한 번씩 저장됐으며 새로고침 후 마지막 치수가 표시됐다. 자르기와 저장 검사를 포함한 브라우저 테스트 78건과 단위 테스트 77건이 통과했다. ESLint, 타입 검사와 운영 빌드도 통과했다.

#### 모바일 속성 시트의 상단 파일 동작

390×844에서 속성 시트를 펼친 상태를 비교했다. 시안은 파일 버튼을 왼쪽에 두고 시트 손잡이를 같은 높이의 가운데에 표시했다. 서비스는 파일 버튼을 오른쪽에 두고 손잡이를 그 아래에 표시했다. 파일 메뉴가 열리는 방향, 캔버스로 복귀했을 때 프로젝트 제목과 파일 버튼의 위치, 시트를 열거나 닫을 때의 포커스를 함께 확인한다.

**검증 결과.** 320×480과 390×844에서 속성 시트를 열면 파일 버튼이 왼쪽으로 이동했고, 펼친 시트에서는 파일 버튼과 손잡이의 표시 중심 차이가 1px 이하였다. 열린 시트에서는 메뉴를 파일 버튼 묶음의 왼쪽 끝에, 시트를 닫은 상태에서는 오른쪽 끝에 맞췄다. 기본 높이에서 편집용 ZIP을 내려받고 펼친 상태에서 Escape로 메뉴만 닫을 수 있었다. 속성 시트를 닫으면 제목과 오른쪽 파일 버튼을 다시 표시하고 이미지 속성 버튼으로 포커스를 돌렸다.

#### 가로 화면의 모바일 속성 시트

853×308에서 시안의 기본 속성 시트는 우측 하단 360×169px, 서비스는 화면 너비를 채운 853×248px이었다. 시안은 남은 작업면에 프로젝트 제목과 파일 버튼을 표시했다. 기본 시트를 오른쪽 아래로 옮기고 펼치면 전체 화면을 사용한다. 기본 상태의 왼쪽 작업면, 전체 보기, 펼침과 접힘, 파일 메뉴와 키보드 포커스를 확인한다.

**검증 결과.** 853×308에서는 기본 시트가 오른쪽 아래 360×169px에 표시됐다. 844×390에서도 너비는 360px이었다. 두 크기에서 전체 보기를 누르면 선택한 이미지의 오른쪽 조절점이 시트 왼쪽에 들어왔다.

기본 상태에서 ZIP을 저장했고 손잡이를 위로 끌면 시트가 화면을 채웠다. 펼친 상태에서는 파일 버튼이 손잡이의 터치 영역을 피했다. Enter로 접으면 제목이 나타났고, 시트를 닫으면 이미지 속성 버튼으로 포커스가 돌아왔다.

Chromium, Firefox와 Playwright WebKit의 853×308 화면에서 파일 메뉴가 버튼 묶음의 가까운 쪽 끝을 기준으로 열리고 Escape로 닫혔다. 메뉴를 닫았을 때 파일 메뉴 버튼으로 포커스가 돌아왔다.

#### 페이지를 확대한 상태의 속성 시트와 파일 메뉴

페이지를 200%로 확대하자 390×844에서 닫기 버튼이 보이는 영역 밖에 있었고 844×390에서는 기본 속성 시트 전체가 가려졌다. 시트 너비만 줄이면 펼친 상태에서 파일 버튼이 접기 손잡이를 덮었다. 시트와 상단 파일 조작을 현재 보이는 영역에 맞추고, 가로 화면의 기본 시트는 오른쪽에 둔다. 폭이 좁아 파일 버튼과 손잡이가 겹치는 경우에는 손잡이를 파일 버튼 아래로 옮긴다. [모바일 편집기](elements.md#편집기-1)

편집기는 공용 화면 관찰로 받은 좌표를 헤더와 속성 시트에 적용한다. 손잡이는 펼치기와 접기 입력을 받는다. 높이가 낮으면 탭과 설정을 함께 스크롤한다. 확대 상태에서 파일 메뉴를 처음 열 때는 React Aria가 첫 배치를 계산한 뒤 보이는 화면에 맞춰 메뉴 위치를 조정한다. 첫 배치를 생략하면 메뉴가 투명해져 터치할 수 없었다. [코드 구조](requirements.md#코드-구조), [프런트엔드 개발 가이드](https://nwlee.com/codes/frontend.md)

Chromium의 390×844, 320×480, 320×308과 844×390에서 페이지를 200%로 확대했다. 기본 높이와 펼친 상태에서 각각 파일 메뉴를 탭해 ZIP을 저장했다. 메모 표시를 변경한 뒤 시트를 접고 닫았다. 세로와 가로 화면에서 화면 가장자리 쪽을 중심으로 핀치했을 때도 같은 조작을 확인했다. 390×844, 320×480과 844×390의 400% 화면에서는 ZIP을 저장하고 손잡이를 탭해 시트를 접었다.

내보내기 시트도 200%에서 다시 열어 본문 스크롤, 한도 상세와 닫기를 확인했다. 확대 전후의 PNG 바이트는 같았다. 운영 빌드, ESLint, 타입 검사, 단위 검사 76건과 브라우저 검사 74건이 통과했다.

#### 열린 모바일 파일 메뉴의 정렬 갱신

뷰포트 변경 알림을 프레임마다 한 번 처리하고, 창 크기나 보이는 영역의 가로 중심이 바뀌었을 때 버튼 묶음의 위치를 다시 읽는다. 처음 열 때는 버튼 묶음의 현재 위치를 즉시 확인한다. 메뉴를 위아래로 옮기거나 화면 안쪽으로 조정하는 동작은 React Aria의 배치를 사용한다.

Chromium에서 메뉴를 열어 둔 채 844×390에서 667×320으로 줄이고 되돌렸다. 정렬은 오른쪽 끝, 왼쪽 끝, 오른쪽 끝 순으로 바뀌었고 메뉴와 버튼 사이 간격은 8px였다. 크기를 바꿀 때 서비스의 버튼 좌표 조회는 변경당 두 번에서 한 번으로 줄었다. 가로 중심이 같은 상태에서 연속으로 스크롤 알림을 열두 번 보냈을 때 버튼 좌표를 다시 읽지 않았다. Firefox와 Playwright WebKit에서도 정렬 전환과 Escape 포커스 복귀를 확인했다. 브라우저 테스트 74건, 단위 테스트 76건, ESLint, 타입 검사와 운영 빌드가 통과했다.

844×390의 펼친 속성 시트에서 시안의 파일 버튼과 중앙 손잡이 영역이 겹쳤다. 손잡이 영역의 25개 지점 가운데 12개 지점에서 브라우저가 파일 버튼을 포인터 대상으로 판정했다. 서비스는 파일 버튼을 손잡이 왼쪽에 두어 겹침을 막으며, 메뉴는 이동한 버튼 묶음의 왼쪽 끝에 맞춘다.

#### 모바일 가로 화면을 세로로 돌릴 때 열린 파일 메뉴

Chromium 모바일 모드에서 파일 메뉴를 열고 844×390에서 390×844로 바꾸면, 메뉴가 가로 화면 좌표에 남아 오른쪽으로 넘쳤다. 브라우저가 페이지를 축소하자 메뉴 배치도 갱신되지 않았다. 가로 화면에서 기본 속성 시트를 열고 글자를 200%로 키웠을 때에는 파일 버튼이 화면 중심 왼쪽으로 옮겨 갔지만 메뉴가 계속 오른쪽 끝에 맞춰졌다. [모바일 편집기](elements.md#모바일)

메뉴의 위치 기준을 뷰포트로 바꿨다. 메뉴가 열린 뒤에는 파일 버튼 묶음의 크기나 뷰포트가 바뀔 때 브라우저가 전달하는 사각형으로 정렬을 다시 결정한다. 메뉴 정렬을 위한 동기 사각형 조회는 메뉴를 열 때 한 번이며 화면 방향과 글자 크기가 바뀔 때는 발생하지 않았다. 메뉴를 화면 안에 배치하고 키보드 포커스를 관리하는 기존 React Aria 동작을 사용한다.

Chromium, Firefox와 Playwright WebKit에서 속성 시트를 닫은 상태, 기본 높이와 전체 화면으로 펼친 상태로 각각 가로와 세로 화면을 오갔다. 메뉴는 파일 버튼 묶음과 8px 간격을 유지했고 브라우저는 페이지를 100%로 표시했다. 가로 화면에서 글자 크기를 두 배로 키워도 메뉴가 파일 버튼의 가까운 끝에 맞춰졌다. Android 14 에뮬레이터의 Chrome 113에서도 853×308과 412×773을 오갔다. 세 시트 상태에서 각각 메뉴를 유지했고 Escape로 닫으면 파일 메뉴 버튼으로 포커스가 돌아왔다.

기존 Chromium 브라우저 테스트 74건, 단위 테스트 76건, ESLint, 타입 검사와 운영 빌드가 통과했다.

회전 수정 뒤에도 열린 메뉴가 브라우저 페이지 확대를 따라가지 않는 경우를 확인했다. 이 조작은 [브라우저 확대 중 모바일 파일 메뉴](#브라우저-확대-중-모바일-파일-메뉴)에서 검증한다.

#### 브라우저 확대 중 모바일 파일 메뉴

844×390 Chromium 모바일 모드에서 오른쪽 파일 메뉴를 열고 브라우저 페이지 자체를 150%와 200%로 확대했다. 시안은 메뉴를 화면 오른쪽 가장자리에서 11px 띄워 표시했고, 서비스는 확대 전 좌표에 남아 보이는 영역 밖으로 벗어났다. 세로 화면과 기본 및 전체 화면 속성 시트에서도 메뉴가 보이는 영역을 벗어나는지 확인했다. [모바일 편집기](elements.md#모바일)

브라우저가 확대된 경우 보이는 영역의 위치와 크기에 맞춰 열린 메뉴를 배치한다. 파일 버튼 묶음과 메뉴의 사각형은 브라우저가 전달한 값을 사용한다. 메뉴에 필요한 너비가 부족하면 저장 항목이 줄을 바꾸고, 화면 높이가 더 짧으면 메뉴 안에서 스크롤할 수 있다. 메뉴의 키보드 탐색과 ZIP 저장은 기존 React Aria 메뉴에서 처리한다.

Chromium 모바일 모드의 844×390 및 390×844에서 속성 시트를 닫은 상태, 기본 높이와 전체 화면으로 펼친 상태의 메뉴를 각각 열었다. 페이지 배율을 150%, 200%, 400%, 100% 순서로 바꿔도 각 배율에서 메뉴가 보이는 영역에 들어왔고 저장 항목의 키보드 포커스가 유지됐다. 브라우저에 두 손가락 핀치와 스와이프를 전달해 페이지를 확대하고 보이는 영역을 가로와 세로로 이동했다. 두 방향에서 메뉴가 보이는 영역에 맞춰 이동했다. 400% 상태에서 Enter로 ZIP을 저장해 파일 형식을 확인했고 메뉴를 닫았을 때 파일 버튼으로 포커스가 돌아왔다.

844×390의 400%에서는 시안의 메뉴가 높이 25.5px로 잘렸다. 서비스는 메뉴 전체 높이 54px가 보이는 영역 안에 들어오도록 위치를 조정해 저장 항목 전체를 표시한다. 100%로 돌아왔을 때 파일 버튼 기준 위치를 복원한다. 390×844의 400%에서 발견된 줄바꿈은 [모바일 파일 메뉴의 저장 항목 줄바꿈](#모바일-파일-메뉴의-저장-항목-줄바꿈)에서 확인한다.

Chromium, Firefox와 Playwright WebKit에서도 메뉴를 열고 화면 방향과 글자 크기를 바꾼 뒤 정렬 및 포커스 복귀를 다시 확인했다. Chromium 브라우저 테스트 74건, 단위 테스트 76건, ESLint, 타입 검사와 운영 빌드가 통과했다. 페이지 핀치 입력은 Chromium 모바일 모드에서 검증했으며 실기기 입력은 확인하지 않았다.

#### 모바일 파일 메뉴의 저장 항목 줄바꿈

390×844 Chromium 모바일 화면의 400%에서 보이는 너비는 97.5px였다. 시안의 `ZIP`은 한 줄에 있었고 서비스에서는 두 줄로 나뉘었다. 메뉴 너비에 아이콘과 문구가 함께 들어가면 가로 배치를 유지한다. 문구를 읽을 공간이 부족하면 아이콘을 윗줄에 표시하고 메뉴의 좌우 여백을 줄인다. 문구는 가능한 경우 단어 사이에서 줄을 바꾼다. [모바일 편집기](elements.md#모바일)

320×640과 390×844 Chromium 모바일 모드에서 페이지를 400%로 확대했다. 두 화면에서 `편집용`, `ZIP`, `저장`은 각각 한 줄에 표시됐고 저장 항목 전체가 보였다. 메뉴 너비와 내부 스크롤 너비는 각각 58px와 약 76px로 각 화면에서 일치했다. 100%로 되돌리면 149.3×54px 메뉴와 파일 버튼 기준 위치가 복원됐다. 844×390의 400%에서도 아이콘과 문구가 가로로 놓였다.

Firefox와 Playwright WebKit에서 메뉴 너비를 58px로 제한해 렌더링하자 같은 줄바꿈이 나타났고 메뉴 안에서 가로 스크롤이 생기지 않았다. 320×480 Chromium 모바일 모드의 400%에서 속성 시트를 펼친 상태로 Enter를 눌러 ZIP 파일을 내려받았다. ZIP 형식과 파일 이름을 확인했고 메뉴가 닫힌 뒤 파일 메뉴 버튼으로 포커스가 돌아왔다. 기존 Chromium 브라우저 테스트 74건, 단위 테스트 76건, ESLint, 타입 검사와 운영 빌드가 통과했다.

#### 확대된 화면에서 파일 메뉴를 처음 열 때의 배치

확대된 화면에서 파일 메뉴를 열 때 보이는 영역의 최대 너비와 높이를 먼저 적용한다. `IntersectionObserver`에서 파일 버튼 묶음과 메뉴의 사각형을 받은 뒤 메뉴를 표시한다. Chromium의 320×640과 844×390에서 페이지를 400%로 확대해 메뉴를 열고 사각형 전달을 120ms 늦췄다. 변경 전에는 메뉴 일부가 보이는 화면 밖에 있었다. 변경 뒤 두 화면에서 처음 표시된 프레임부터 메뉴가 화면에 들어왔다.

390×844에서는 모바일 시안과 서비스의 메뉴 크기가 149.3×54px였다. 메뉴 오른쪽이 파일 버튼 묶음의 오른쪽에 맞았고 세로 간격은 8px였다. Chromium, Firefox와 Playwright WebKit에서 앱이 메뉴를 열 때 파일 버튼 묶음의 좌표를 직접 조회한 횟수는 1회에서 0회로 줄었다. Chromium에서 키보드로 메뉴를 연 뒤 844×390과 390×844를 오가도 저장 항목에 포커스가 유지됐다. 400%에서 Enter로 ZIP을 저장했으며, 메뉴가 닫힌 뒤 파일 메뉴 버튼으로 포커스가 돌아왔다.

ESLint, 타입 검사, 운영 빌드, 단위 테스트 76건과 브라우저 테스트 74건이 통과했다.

#### 모바일 파일 메뉴의 표시와 속성 손잡이

390×844의 Chromium에서 속성 시트를 닫았을 때, 기본 높이로 열었을 때와 전체 화면으로 펼쳤을 때 메뉴를 비교했다. 메뉴의 밝은 배경, 모서리, 그림자와 저장 항목의 글자 굵기와 여백을 시안에 맞췄다. 메뉴는 149.3×54px이고 ZIP 아이콘은 18px이다. 메뉴가 열릴 때 파일 버튼은 강조색 바탕에 어두운 아이콘을 표시한다. 저장 항목은 44px 이상의 조작 영역을 확보하고 키보드 포커스에 윤곽선을 표시한다.

320×240에서 글자를 200%로 키우면 전체 화면으로 펼친 시트의 손잡이 영역에 파일 버튼 묶음이 18px 들어왔다. 버튼 묶음의 위치를 조정해 이 화면에서 손잡이와 8px 간격을 확보했다. Chromium, Firefox와 Playwright WebKit에서 손잡이 영역의 20개 지점을 검사했다. 변경 전 Chromium과 Firefox에서는 세 지점이 파일 버튼에 가려졌다. 변경 뒤 세 브라우저에서 파일 버튼에 가려진 지점은 없었고, 손잡이 왼쪽 가장자리에서 탭해 시트를 접었다.

세 브라우저에서 320×240의 200% 글자 크기로 시트를 닫은 상태, 기본 높이와 전체 화면 상태를 확인했다. Enter로 메뉴를 열면 저장 항목에 포커스가 표시됐고, Escape로 닫으면 파일 메뉴 버튼으로 돌아왔다. 펼친 시트에서 저장한 ZIP의 파일명과 파일 형식을 확인했다. 브라우저 테스트 74건, 단위 테스트 76건, ESLint, 타입 검사와 운영 빌드가 통과했다.

#### 선택 영역의 조절점 색

브라우저에서 캔버스의 이미지와 메모 조절점, 데스크톱 출력 범위의 조절점을 비교한다. 시안의 채운 강조색과 어두운 윤곽을 적용하고, 조절점에 마우스나 손가락을 대고 끌 수 있는 범위와 키보드 이동은 유지한다.

**검증 결과.** 시안의 출력 범위 조절점 중앙은 `#EE5165`였다. 기존 서비스에서 흰색이던 이미지와 메모 조절점의 중앙이 1,200×760과 390×844에서 같은 강조색으로 표시됐다. 데스크톱 출력 범위에서도 조절점 여덟 개에 같은 채움색과 어두운 윤곽이 표시됐다. 드래그, 키보드 조절, 자르기와 출력 범위 적용을 포함한 브라우저 검사 64건, 단위 검사 76건, 타입 검사, ESLint와 운영 빌드가 통과했다.

#### 모바일 캔버스의 조절점과 메모 터치 영역

390×844 시안에서 이미지 아래 변의 조절점 터치 영역은 변 아래로 4px까지 걸쳤다. 변에서 메모 안쪽으로 10px 떨어진 지점은 메모 편집을 열었다. 서비스에서는 그 지점에 이미지 조절점의 터치 영역이 겹쳐 편집을 시작하지 못했다.

데스크톱과 모바일에서 조절점의 보이는 크기는 시안의 8px를 적용한다. 모바일은 44px의 터치 영역을 이미지 쪽과 메모 바깥쪽으로 각각 옮기고, 테두리에 놓인 정사각형의 중심은 유지한다. 드래그 이벤트는 상위 그룹에도 전달하고, 이미지 이동 그룹은 자신에서 시작한 입력만 처리한다. [이미지 객체와 속성](elements.md#이미지-객체와-속성) [코드 구조](requirements.md#코드-구조)

Chromium의 390×844 터치 화면에서 네 방향에 붙인 메모를 이미지 쪽 가장자리에서 10px 안쪽으로 탭해 편집을 열었다. 이미지 쪽에서 맞닿은 변의 조절점을 끌면 이미지와 메모의 맞닿은 변이 함께 줄었다. 메모 바깥 변에서 15px 떨어진 곳을 24px 더 끌었을 때는 메모 두께만 24px 늘었다. 기존 브라우저 검사에서 드래그 취소, 핀치 전환, 저장 실패와 ZIP 복원까지 확인했다.

데스크톱 1,200×760과 모바일 390×844에서 확대 전후 조절점의 보이는 크기가 같았다. 오른쪽 조절점으로 포커스를 옮기자 2px 외곽선이 표시됐다. 방향키로 치수를 바꾼 뒤에도 포커스는 같은 조절점에 남았다. ESLint, 타입 검사, 운영 빌드, 단위 검사 76건과 브라우저 검사 74건이 통과했다.

#### 이미지와 메모의 바깥선과 맞닿은 선

1,200×760 데스크톱과 390×844 모바일 시안을 100%에서 비교했다. 선택한 객체의 바깥선은 2px, 이미지와 메모가 맞닿은 선은 1px이었다. 시안의 바깥선은 객체 안쪽에, 맞닿은 선은 메모 쪽에 표시됐다. 서비스에서는 각 선이 3px와 2px였고 경계 양쪽을 차지했다.

캔버스에 바깥선은 객체 안쪽, 맞닿은 선은 메모 쪽에 그린다. 확대하거나 축소할 때도 화면에 보이는 선 두께를 유지한다. 선택색과 대비가 낮은 사진에서는 안쪽에 보조선 1px를 표시한다. 바깥선의 조절점이 없는 부분은 이미지와 메모를 함께 움직이는 데 쓴다. [이미지 객체와 속성](elements.md#이미지-객체와-속성)

선택을 해제하면 시안의 기본 선은 사진을 비쳐 보이게 했다. 서비스의 불투명한 중립색 대신 흰색과 25% 불투명도의 1px 선을 사용한다. 불투명도가 낮아진 사진에서 보조선이 필요한지는 사진 뒤에 실제로 보이는 캔버스 바탕색을 기준으로 판단한다.

Chromium에서 두 기기의 렌더링 픽셀을 대조했다. 바깥선과 맞닿은 선은 각각 2px와 1px였고 대비가 낮은 사진 쪽에만 보조선 1px가 나타났다. 모바일에서 메모를 네 방향에 붙였을 때 맞닿은 선은 항상 메모 쪽에 있었다. 아래에 붙인 메모는 200%로 확대해도 같은 1px 두께를 유지했다. 두 화면에서 바깥선을 끌면 이미지와 메모가 가로로 24px 이동했고 크기는 유지됐다.

두 화면에서 불투명도 50%의 어두운 사진은 선택선과 구별됐고, 이 사진에서 불필요했던 보조선이 사라졌다. 선택 여부를 바꿔 내려받은 PNG, SVG와 JPG 파일은 각각 바이트 단위로 같았다.

Firefox와 Playwright WebKit에서도 데스크톱과 모바일의 선택 상태에 따른 선 두께와 기본 선 색을 확인했다. ESLint, 타입 검사, 운영 빌드, 단위 검사 76건과 브라우저 검사 74건이 통과했다.

#### 캔버스의 선택선과 메모 스타일 조회

선택한 이미지가 배율에 맞춰 조절점의 크기를 갱신할 때마다 문서에서 공용 색과 글꼴을 다시 조회했다. 캔버스를 초기화할 때 공용 CSS 값과 메모 글꼴, 줄 높이를 한 번 읽고, 그 값을 조절점과 메모를 그리는 컴포넌트에 전달한다. 메모 본문 표시와 기존 메모 대비 계산에는 같은 값을 사용한다.

Chromium, Firefox와 Playwright WebKit의 1,200×760에서 선택한 이미지와 두 줄 메모를 둔 채 확대 세 번과 축소 세 번을 실행했다. 조작 중 캔버스 코드의 공용 스타일 조회는 브라우저마다 6회에서 0회로 줄었다. 각 브라우저에서 같은 배율로 그린 여섯 화면의 전체 캔버스 픽셀이 변경 전후에 일치했다. 이미지 드래그와 화면 이동에서 이미지가 입력 거리에 맞춰 움직였으며, 조작 중 스타일을 다시 조회하지 않았다. 브라우저 테스트 74건, 단위 테스트 76건, ESLint, 타입 검사와 운영 빌드가 통과했다.

#### 캔버스 확대와 축소 중 이미지와 메모 조회

배율을 바꿀 때마다 이미지와 표시 중인 메모를 찾는 인덱스를 재생성했다. 이미지 목록과 메모 목록의 변경을 기준으로 각각의 인덱스를 갱신한다. 배율을 바꾸면 기존 인덱스를 사용하고, IndexedDB에서 문서를 다시 불러오면 최신 이미지와 메모의 표시 상태를 캔버스에 반영한다. [코드 구조](requirements.md#코드-구조)

Chromium, Firefox와 Playwright WebKit의 1,200×760 개발 화면에서 이미지와 두 줄 메모가 보이는 상태로 확대 세 번과 축소 세 번을 실행했다. 브라우저마다 두 인덱스의 생성 횟수 합계가 24회에서 0회로 줄었다. 각 배율에서 그린 여섯 화면의 전체 캔버스 픽셀이 변경 전후에 일치했다.

이미지 추가, 메모 편집과 색 변경, 다른 탭에서 저장한 배치와 메모 반영을 포함한 Chromium 브라우저 테스트 74건이 통과했다. 단위 테스트 76건, ESLint, 타입 검사와 운영 빌드도 통과했다.

#### ZIP 다운로드 알림과 열린 시트

가로 화면의 기본 속성 시트에서 ZIP을 저장하고 바로 시트를 펼쳐 파일 메뉴를 다시 열면, 이전 성공 알림이 이미지 파일명과 겹친다. 시안의 성공 알림 위치와 표시 시간을 대조한다. 파일 메뉴, 시트 제목과 포커스가 보이는 상태에서 저장 요청이 한 번만 안내되는지 확인한다.

**검증 결과.** 시안에서 ZIP을 내려받으면 오른쪽 위에 체크 아이콘과 성공 문장이 나타났다. 서비스도 같은 위치에 알림을 띄운다. 속성 시트가 그 위치에 가까우면 파일명과 닫기 버튼 위의 오른쪽 영역에 표시한다. 같은 파일 메뉴를 다시 열면 이전 성공 알림을 닫는다.

320×360, 320×480, 390×844와 853×308에서 ZIP 내려받기 직후 시트를 펼쳤다. 알림은 파일명, 손잡이와 닫기 버튼의 영역을 가리지 않았다. 320×480에서 글자를 두 배로 키웠을 때도 확인했다. 메뉴를 다시 열면 알림이 사라지고, Escape를 누르면 파일 메뉴 버튼으로 포커스가 돌아왔다. 메뉴를 다시 열지 않으면 알림은 약 2~3초 뒤에 사라졌다. 데스크톱 1,200×760에서는 열린 속성 패널 왼쪽에서 알림을 확인했다.

390×844 모바일 시안을 다시 열었다. 속성 시트를 펼치면 ZIP 알림이 닫기 버튼 위에 남았다. 서비스는 시트가 화면 상단에 가까워질 때 오른쪽 위의 여유 공간으로 알림을 옮겨 닫기, 손잡이와 파일 메뉴를 보이게 한다.

시트 크기가 달라지면 브라우저가 전달하는 테두리 상자의 높이로 알림 위치를 계산한다. 같은 드래그에서 ZIP 알림 배치를 위한 사각형 조회는 390×844 및 844×390 각각 9회에서 0회로 줄었다.

Chromium, Firefox와 WebKit에서 ZIP 다운로드, 시트 펼치기, 알림이 조작을 가리지 않는 상태와 파일 메뉴를 다시 열었을 때 알림이 사라지는 것을 확인했다. 열린 시트에서 글자를 200%로 키운 뒤 드래그해도 확대된 글자에 맞춰 알림을 옮겼다. 브라우저 테스트 74건, 단위 테스트 76건, ESLint, 타입 검사와 운영 빌드가 통과했다.

#### 편집기 상단의 목록 이동과 파일 버튼

데스크톱 시안은 제목 왼쪽에 돌아가기 화살표를 두고, 오른쪽에는 `내보내기` 레이블이 있는 강조 버튼과 ZIP 아이콘을 표시한다. 서비스는 목록 링크에 집 아이콘을, ZIP 버튼에 텍스트를 표시하고 있다. 시안의 아이콘과 레이블을 적용한 뒤 목록 이동, 내보내기, ZIP 저장과 키보드 포커스를 확인한다.

**검증 결과.** 데스크톱 1,200×760에서는 목록 화살표, `내보내기` 레이블과 ZIP 아이콘을 표시한다. ZIP 버튼을 Tab으로 선택하면 `편집용 ZIP 저장` 툴팁이 나타나고 Enter를 누르면 ZIP 파일이 내려받아진다. 모바일에서는 파일 버튼을 44×44px로 유지하고 메뉴 안에 ZIP 아이콘과 이름을 함께 표시한다.

모바일 320×480, 390×844와 853×308에서 파일 메뉴를 키보드로 열고 닫은 뒤 버튼으로 포커스가 돌아왔다. 같은 화면에서 메뉴 항목을 탭해 실제 ZIP 다운로드를 확인했다. 네 화면에서 이미지 내보내기를 열고 Escape로 닫은 뒤 버튼으로 포커스가 돌아왔고, 돌아가기 화살표는 프로젝트 목록을 열었다.

ZIP 버튼에는 기존 React Aria 버튼과 공용 툴팁 스타일을 사용했다. 내보내기와 다운로드를 시작하는 기능은 기존 진입점에서 처리하고, 사용처가 없던 ZIP 레이블 스타일을 정리했다. 운영 빌드, ESLint, 타입 검사, 단위 검사 76건과 브라우저 검사 64건이 통과했다.

#### 프로젝트 목록 작업 버튼과 캔버스 미리보기 여백

목록의 상단 작업과 카드 배치는 최신 시안에 따라 갱신한다. 두 기기 모두 상단 오른쪽에 필터, ZIP 불러오기, 새 프로젝트를 배치한다. 카드에는 합성 이미지 아래 제목과 마지막 편집 시각을 표시하고, 목록의 구분선을 제거한다. 가로형 및 세로형 이미지와 빈 프로젝트로 미리보기 여백, 같은 화면에서의 카드 높이와 편집기 링크를 확인한다.

**검증 결과.** Chromium 운영 빌드의 1,200×760 데스크톱 화면에서 세 열, 390×844와 320×360 모바일 화면에서 한 열로 표시됐다. 세 화면에서 카드 제목과 시각이 미리보기 아래에 있었다. 기존 목록 검사에서 합성 이미지와 빈 프로젝트의 카드 높이, 캔버스로 이동하는 링크, 겹친 이미지의 표시와 ZIP 복원을 확인했다. 최신 시안은 [카드 미리보기의 합성 영역](#카드-미리보기의-합성-영역)에서 대조했다.

#### 카드 미리보기의 합성 영역

1,200×760 데스크톱과 390×844, 320×360 모바일 시안을 브라우저에서 열고 같은 사진과 메모를 서비스에서 불러왔다. 세 화면에서 제목, 날짜와 셰브런의 세로 위치 및 카드 높이가 일치했다. 데스크톱 카드 높이는 272.83px, 모바일은 각각 261.19px와 224px였다. 시안에서 합성본은 미리보기 너비의 87%, 높이의 83% 안에서 가운데에 놓였다. 기존 서비스는 상하좌우 여백을 모두 미리보기의 너비로 계산했다. [프로젝트 카드](elements.md#프로젝트-카드)

미리보기의 가로 여백은 너비, 세로 여백은 높이를 기준으로 정했다. 데스크톱에서 너비에 맞춘 합성본은 318.02px에서 307.42px로 바뀌었고 시안은 307.39px였다. 390×844 모바일에서 높이에 맞춘 합성본은 154.41px에서 157.88px로 바뀌었고 시안은 157.84px였다. 빈 카드의 27px 아이콘과 셰브런도 시안과 같은 위치에 있었다.

Chromium, Firefox와 Playwright WebKit의 1,200×760, 390×844와 320×360에서 합성 영역의 너비와 높이 비율을 확인했다. 844×390 Chromium 터치 화면의 카드 높이는 383.38px였고 합성본의 최대 높이는 시안의 259.25px와 가까운 259.28px였다. ESLint, 타입 검사, 운영 빌드, 단위 테스트 76건과 브라우저 테스트 75건이 통과했다.

#### 고밀도 화면에서 카드 미리보기의 선명도

여백 변경 전, Chromium의 장치 픽셀 비율 2에서 사진과 메모가 든 같은 프로젝트 다섯 건과 빈 프로젝트 한 건을 열었다. 첫 합성 이미지의 실제 표시 폭은 1,200×760에서 약 590 장치 픽셀, 390×844에서 약 490 장치 픽셀이었다. 긴 변이 320px인 기존 합성본을 표시하면 사진의 세부와 메모 글자가 시안보다 흐리게 보였다.

같은 목록에서 Worker에 전달하는 해상도를 바꿔 두 화면을 비교했다. 390×844에서 미리보기 영역의 표시 크기에 맞춘 첫 PNG는 491×309px였다. 화면에 들어온 세 PNG의 파일 크기 합계는 320px에서 303,868바이트, 표시 크기에 맞췄을 때 845,645바이트, 긴 변을 640px로 통일했을 때 1,123,630바이트였다. 1,200×760에서 표시 크기에 맞춘 첫 PNG는 590×371px였다. 사진의 세부와 메모의 글자는 두 화면에서 더 뚜렷하게 보였다.

390×844에서 같은 카드 세 개의 Worker 응답 시간은 320px 조건에서 18.5~25.8ms, 표시 크기에 맞춘 두 실행에서 21.3~28.9ms였다. 이 실험은 목록의 초기 요청을 비교했다. [UI 조작의 응답성과 렌더링](requirements.md#ui-조작의-응답성과-렌더링)

화면에 들어온 카드의 합성 영역과 장치 픽셀 비율에 맞춰 미리보기를 합성한다. 합성 영역의 각 축을 장치 픽셀 32개 단위로 올림하고 긴 변은 최대 640px로 제한한다. 합성 내용이 같고 이미 충분한 해상도의 이미지가 있으면 재사용한다. 더 높은 해상도가 필요한 동안은 기존 이미지를 표시하고 화면 밖으로 나간 카드의 진행 중 요청을 취소한다. ZIP 확인 미리보기는 기존 합성 크기를 사용한다.

390×844 Chromium에서 장치 픽셀 비율 2와 CPU 4배 제한으로 프로젝트 12건을 열어 터치 스크롤을 세 번씩 비교했다. 실제 이동 거리는 기존 612~622px, 적용 후 617~622px였다. 프레임 콜백 간격의 95백분위는 두 방식 모두 16.7~16.8ms였다. 첫 합성 PNG는 320×201px에서 510×320px로 바뀌었고, 첫 Worker 응답 시간은 28.3~29.1ms에서 32.0~43.9ms로 늘었다.

초기 목록 표시와 스크롤에서 완성한 PNG 다섯 장의 합계는 534,782바이트에서 1,509,585바이트로 늘었다. 이 다섯 장을 픽셀당 4바이트인 RGBA로 디코딩한 뒤 모두 보관하면 계산상 1,169,920바이트에서 3,518,720바이트로 늘어난다. 이 계산에는 원본 디코딩 버퍼와 브라우저의 이미지 캐시가 포함되지 않는다. 목록에서 재사용하는 PNG 캐시의 한도는 8MiB다.

Chromium, Firefox와 Playwright WebKit에서 390×844를 844×390으로 바꾸자 첫 카드의 미리보기가 640×402px로 바뀌었다. Chromium에서 응답을 늦춰도 기존 미리보기가 보였다. 세로 방향으로 돌아갔다가 가로 방향으로 바꾸거나 필터를 적용한 뒤 초기화했을 때 추가 합성 요청은 0건이었다. ESLint, 타입 검사, 운영 빌드, 단위 테스트 76건과 브라우저 테스트 75건이 통과했다. 실기기의 메모리 최고 사용량과 서로 다른 픽셀 밀도의 모니터 사이에서 창을 이동하는 동작은 추가로 확인한다.

#### 두 기기의 프로젝트 이름 검색과 정렬

두 기기 모두 최신 업데이트순으로 목록을 연다. 데스크톱 팝오버와 모바일 바텀 시트에서 프로젝트 이름을 검색하고 공용 `Choice`에서 정렬을 고른다. `확인`을 누르면 두 값을 함께 적용하고 결과 수를 표시한다. `초기화`는 열린 필터의 입력을 기본값으로 바꾸고, 확인 전에 닫으면 입력한 값을 버린다. 모바일에서는 바텀 시트 밖의 목록 스크롤을 막고 닫으면 복원한다.

기존 목록 브라우저 검사에서 세 가지 정렬, 생성 시각이 없는 프로젝트의 위치와 기존 레코드 보존을 확인한다. 이 검사에 이름의 부분 일치, 대소문자와 앞뒤 공백, 검색 결과가 없을 때 목록을 즉시 복원하는 조작을 포함한다. 필터의 현재값, 팝오버와 시트의 포커스 복귀, 44px 터치 영역과 시트 스크롤은 브라우저에서 확인한다.

**서비스에서 확인한 동작.** 데스크톱 팝오버와 390×844 및 320×360 바텀 시트에서 앞뒤 공백을 포함한 대문자 검색어와 생성 날짜순을 적용했다. 대소문자가 다른 제목 두 건이 생성 날짜순으로 표시됐다. 필터를 열어 초기화한 뒤 Escape를 누르면 이전 검색과 정렬이 유지됐다. 검색 결과가 없을 때 목록의 `필터 초기화`를 누르면 전체 목록이 복원되고 필터 버튼으로 포커스가 돌아왔다.

모바일 시트가 열려 있을 때 배경에 휠 입력을 보내도 목록이 이동하지 않았다. 닫은 뒤에는 목록을 스크롤할 수 있었다. 정렬 메뉴에서 현재 값과 선택 표시를 확인했다. 필터는 공용 `Choice`와 React Aria의 팝오버 및 모달을 사용한다. 확인 전 입력값은 열린 필터에서만 관리하고, 확정된 값은 목록 위젯에서 관리한다.

853×308 터치 에뮬레이션에서는 입력 영역에 스크롤이 생겼다. 정렬 선택까지 스크롤해 44px 높이의 옵션을 탭하고 이름 검색과 정렬을 적용했다. ESLint, 타입 검사, 운영 빌드, 단위 검사 76건과 브라우저 검사 64건이 통과했다.

#### 프로젝트 목록의 빈 상태와 검색 결과 없음

데스크톱과 모바일 목록 시안에서 저장된 프로젝트가 없는 경우와 검색 결과가 없는 경우를 각각 열었다. 두 상태의 안내에 15px 본문, 27px 이미지 아이콘과 9px 간격을 적용한다. 검색 결과가 없으면 결과 수를 표시하고 `필터 초기화` 버튼을 90×44px로 배치한다. 프로젝트가 없는 경우에는 결과 수가 차지하는 행을 생략한다. [목록의 조작과 상태](elements.md#목록의-조작과-상태)

Chromium의 데스크톱 1,200×760, 모바일 390×844와 320×360에서 각 시안과 서비스를 대조했다. 안내 아이콘, 본문, 결과 수와 초기화 버튼의 위치와 크기가 일치했다. 초기화하면 기본 정렬의 전체 목록이 다시 표시되고 필터 버튼으로 포커스가 돌아왔다. 데스크톱은 Enter, 모바일은 탭으로 실행했다.

Chromium, Firefox와 Playwright WebKit의 780×300 및 320×240에서 글자를 두 배로 키워도 목록이 가로로 넘치지 않았다. 세로로 스크롤해 초기화 버튼을 실행한 뒤 전체 목록 두 건과 필터 버튼 포커스를 확인했다. 브라우저 테스트 74건, 단위 테스트 76건, ESLint, 타입 검사와 운영 빌드가 통과했다.

#### 목록 조회와 새 프로젝트 만들기의 상태 표시

1,200×760과 390×844에서 빈 목록 및 검색 결과 없음의 아이콘, 안내와 초기화 버튼 위치는 시안과 일치했다. IndexedDB의 열기 완료를 늦추거나 목록 읽기를 한 번 중단하면 서비스의 상단 영역이 줄어 안내가 데스크톱에서 4px, 모바일에서 16px 위에 표시됐다. 목록을 아직 읽지 못한 단계에서도 상단 영역의 최소 높이를 목록 버튼 크기에 맞춘다. 목록 읽기 오류 문구는 `프로젝트를 불러오지 못했습니다.`로 표시한다.

Chromium에서 조회 중 아이콘과 안내 위치가 두 시안과 일치했다. Chromium, Firefox와 Playwright WebKit에서 조회 실패 안내와 `다시 시도` 버튼 위치가 일치했다. 다시 시도하면 기존 프로젝트 한 건이 복원됐다. 검색 결과 없음의 `필터 초기화`는 전체 목록을 복원하고 필터 버튼으로 포커스를 돌렸다. 카드 목록에 보조 기술이 읽을 수 있는 `프로젝트 목록` 이름을 적용했다. 상단 조작의 표시 시점은 [조회가 진행되는 동안의 목록 조작](#조회가-진행되는-동안의-목록-조작)에서 다룬다.

새 프로젝트의 IndexedDB 저장을 한 번 중단해 실패 토스트를 확인했다. 토스트 문구와 17px 아이콘, 우측 하단 18px 여백을 두 시안과 맞췄다. 토스트가 표시돼도 목록 배치와 `새 프로젝트` 버튼 포커스를 유지한다. 320×240 Chromium에서 글자를 200%로 키워도 토스트가 상단 버튼과 겹치거나 화면 너비를 넘지 않았다. 다시 실행하자 프로젝트가 만들어졌고 목록에 한 건만 남았다. [목록의 조작과 상태](elements.md#목록의-조작과-상태)

ESLint, 타입 검사, 운영 빌드, 단위 테스트 76건과 브라우저 테스트 74건이 통과했다. 기존 브라우저 테스트에서 저장 데이터의 버전 변환이 실패할 때 새 오류 문구와 원본 보존 및 재시도를 확인한다.

#### 조회가 진행되는 동안의 목록 조작

데스크톱과 모바일 시안에서 목록을 불러오는 중이거나 조회에 실패해도 상단의 `필터`, `ZIP 불러오기`, `새 프로젝트`가 표시됐다. 목록 경로의 상위 레이아웃에서 상단 조작을 렌더링한다. 목록 조회, 진행과 실패 화면은 하위 경로의 본문에서 전환한다. 목록 위젯은 확정된 필터값을 상단 조작과 조회 결과에 공유한다. 저장 상태와 실패 안내는 기존 새 프로젝트 및 ZIP 동작에서 처리한다. [목록의 조작과 상태](elements.md#목록의-조작과-상태)

Chromium에서 IndexedDB 연결 완료를 보류했을 때 1,200×760과 390×844의 상단 조작과 진행 안내 위치가 시안과 일치했다. 두 화면의 조회 실패 상태에서도 상단 조작과 안내 위치가 일치했다. 조회 중에 필터 입력에 포커스를 둔 상태로 목록 읽기를 완료하자 필터와 검색어가 유지됐다. 조회 실패 화면에서 ZIP 제목으로 검색을 적용하고 재시도하면 해당 프로젝트만 표시됐다. 읽기를 마치는 중에도 열린 ZIP 확인 창과 대표 이미지가 유지됐으며 확인 후 새 프로젝트로 복원됐다.

목록 조회와 동시에 새 프로젝트를 만드는 경우에는 생성 요청을 편집기로 이어지는 탐색으로 제출한다. 상위 경로의 생성 작업은 IndexedDB 저장이 완료되면 새 편집기로 이동한다. 목록을 읽는 요청은 하위 경로에 있으므로 별도로 재조회하는 동안에도 생성 작업과 이동은 한 탐색으로 처리된다. Chromium의 데스크톱과 모바일, Firefox의 데스크톱 및 Playwright WebKit의 모바일에서 연결 완료 전에 만들기를 눌렀다. 연결을 다시 진행하자 편집기로 이동했고 목록에는 기존 프로젝트, ZIP으로 복원한 프로젝트와 새 프로젝트가 각각 한 건씩 남았다.

같은 네 조건에서 목록을 읽기 전에 ZIP 불러오기를 확인하면 확인 창에서 저장을 기다렸다. 저장이 끝나면 새 편집기가 열렸다. 목록 조회 실패가 계속되는 동안 첫 생성 작업의 저장을 중단하면 실패 토스트가 표시됐고, 같은 버튼으로 다시 시도하면 새 프로젝트가 한 건 생성됐다. 기존 프로젝트와 ZIP으로 불러온 작업이 보존됐다. ESLint, 타입 검사, 운영 빌드, 단위 테스트 76건과 브라우저 테스트 74건이 통과했다.

#### 프로젝트 카드 미리보기 상태와 요청 취소

보이는 카드에서 미리보기 합성을 시작한다. 진행 중 카드가 스크롤로 화면 밖에 나가면 요청을 취소하고 다시 보일 때 읽는다. 한 번 표시한 미리보기는 같은 카드에서 스크롤을 왕복하는 동안 재사용한다. 카드가 교체되거나 목록을 닫으면 진행 중 요청과 이미지 URL을 정리한다.

390×420 Chromium에서 합성 응답을 보류하자 카드가 화면 밖으로 나간 뒤에도 요청이 진행 중이었다. 합성이 진행 중, 실패, 완료인 카드와 빈 프로젝트 카드에서 높이와 제목 및 편집 시각 위치를 비교한다. 다시 보일 때 합성 재개, 실패한 카드의 Enter 이동과 완료한 미리보기의 스크롤 재사용을 운영 빌드에서 확인한다. 이 조건은 Worker 응답을 보류하거나 실패시키는 브라우저 조작으로 검증하고 기존 목록 검사를 다시 실행한다.

**서비스에서 확인한 동작.** Chromium의 1,200×420 데스크톱과 390×420 터치 에뮬레이션, WebKit의 390×420 터치 에뮬레이션에서 진행 중인 카드가 화면 밖으로 나가면 Worker가 종료됐고 다시 보일 때 새 요청이 시작됐다. 합성이 끝난 미리보기는 스크롤을 왕복해도 같은 이미지 URL을 사용했다. 편집기로 이동하면 진행 중인 Worker는 종료됐고 이전 목록의 이미지 URL은 해제됐다.

네 상태에서 카드 높이는 데스크톱 약 273px, 모바일 약 261px였다. 같은 카드의 상태가 바뀌어도 제목과 마지막 편집 시각 위치가 유지됐다. 진행 중인 카드는 클릭으로, 미리보기 생성에 실패한 카드는 Enter로 같은 프로젝트를 열었다. 움직임 줄이기를 켠 상태에서 진행 아이콘은 회전하지 않았다. 운영 빌드, ESLint, 타입 검사, 단위 검사 76건과 브라우저 검사 64건이 통과했다.

#### 저장본 갱신 중 프로젝트 카드 미리보기

다른 탭의 편집으로 카드 미리보기를 다시 만들 때 기존 이미지를 유지하고 최신 합성이 준비되면 교체한다. 제목과 마지막 편집 시각은 목록 조회가 끝나면 갱신한다. 카드가 화면 밖으로 나가거나 더 최신 편집이 도착하면 진행 중인 합성을 취소한다. 카드의 높이, 링크, 포커스와 최초 로딩 및 오류 표시 기준을 유지한다. [프로젝트 카드](elements.md#프로젝트-카드) [UI 조작의 응답성과 렌더링](requirements.md#ui-조작의-응답성과-렌더링)

1,200×760 데스크톱과 390×844 모바일 Chromium에서 이미지를 표시한 목록을 열고 다른 탭에서 제목과 불투명도를 저장했다. 목록의 Worker 요청을 보류하자 두 화면 모두 이전 이미지가 사라지고 진행 표시가 나타났다. 같은 조건으로 변경 전후의 이미지 유지 여부, 카드 높이와 최신 합성의 불투명도를 대조한다. 기존 목록과 ZIP 검사도 실행한다. 이 검증은 탭 간 저장과 Worker 완료 시점에 따른 표시 변경을 브라우저에서 확인한다.

카드는 프로젝트 식별자로 유지하고, 리비전이 바뀌면 미리보기 조회를 다시 시작한다. 새 합성이 진행되는 동안 이미 표시 중인 미리보기는 유지한다. 미리보기가 없는 상태에서는 진행 표시를 사용하며, 새 요청의 결과에 따라 합성 이미지, 빈 프로젝트 또는 오류를 표시한다. 새 리비전이 도착하면 이전 요청을 취소한다.

변경 후 합성을 보류한 두 화면에서 기존 이미지와 카드 높이가 유지됐다. 서비스와 HTML 시안의 카드 높이는 각각 데스크톱 272.83px, 모바일 261.19px였다. 불투명도를 25%와 50%로 연달아 저장하자 오래된 요청이 종료됐고 최신 미리보기의 이미지 중앙 알파값은 128이었다. 카드 링크의 포커스가 유지됐으며 이 시나리오에서 중복 키 경고는 발생하지 않았다.

운영 빌드, ESLint, 타입 검사, 단위 테스트 76건과 브라우저 테스트 74건이 통과했다.

#### 프로젝트 제목 변경 중 썸네일 재사용

제목만 바뀐 저장본을 읽을 때 카드에 이미 있는 합성 이미지를 재사용한다. 이미지 배치, 자르기, 불투명도, 메모나 그리기 설정이 바뀌면 최신 썸네일을 만든다. 이전 요청의 취소와 새 결과가 준비될 때까지 기존 이미지를 표시하는 동작을 유지한다. [프로젝트 카드](elements.md#프로젝트-카드) [정량 개선 기록](requirements.md#정량-개선-기록)

1,200×760 데스크톱과 390×844 모바일 Chromium에서 다른 탭으로 제목과 이미지 불투명도를 바꾸고 목록에서 실행한 합성 요청 수와 카드의 이미지 URL을 대조한다. 불투명도가 바뀌면 새 이미지의 알파값을 확인한다. 빈 프로젝트, ZIP 확인과 불러오기, 카드의 동일 높이는 기존 브라우저 검사로 검증한다. 사용자에게 보이는 결과는 브라우저에서 확인하므로 별도 단위 TDD를 적용하지 않는다.

프로젝트 리비전마다 다시 합성하면 제목 변경도 Worker를 실행한다. 변경 알림만 보고 저장본 조회를 건너뛰면 다른 탭의 편집을 놓칠 수 있으므로 저장본을 계속 읽는다. 원본을 덮어쓰지 않는 저장 규칙에 따라 원본 식별자, 실제 출력에 쓰는 이미지 순서와 배치, 보이는 메모 및 그리기 설정을 비교한다. 마지막 합성은 해당 카드가 보관한다. ZIP 확인은 기존 합성 함수를 사용한다.

두 화면에서 제목 저장으로 실행한 Worker 요청이 각각 1회에서 0회로 줄었고, 합성 이미지 URL이 유지됐다. 불투명도를 50%로 바꾸면 새 합성 요청 한 번이 실행됐고 이미지 중앙의 알파값은 128이었다. 메모 본문을 변경한 경우에도 새 합성 이미지로 교체됐다. HTML 시안과 서비스의 카드 높이는 데스크톱 272.83px, 모바일 261.19px였다. 운영 빌드, ESLint, 타입 검사, 단위 테스트 76건과 브라우저 테스트 74건이 통과했다.

#### 필터를 적용했다 해제할 때 카드 합성 재사용

Chromium에서 각각 1,920×1,080 이미지 한 장을 담은 프로젝트 9건을 열었다. 필터로 한 건만 남겼다가 해제하면 화면에 다시 나타나는 카드의 합성이 반복됐다. 1,200×760 데스크톱에서는 매번 8건, 390×844 모바일에서는 매번 2건의 Worker 요청이 발생했다. 두 화면에서 세 번씩 같은 방법으로 확인했다. [프로젝트 카드](elements.md#프로젝트-카드) [정량 개선 기록](requirements.md#정량-개선-기록)

목록을 보는 동안 합성이 끝난 최근 미리보기를 보관한다. 카드를 다시 표시할 때 저장본을 읽어 기존 합성과 내용이 같은 경우에만 재사용한다. 목록을 벗어나면 보관 자료를 정리하고, 표시 영역 밖 카드의 요청 취소와 이미지 URL 정리를 유지한다. 원본이나 편집 정보를 별도로 저장하지 않는다. [코드 구조](requirements.md#코드-구조) [프런트엔드 개발 가이드](https://nwlee.com/codes/frontend.md)

같은 조건에서 필터 해제에 따른 Worker 요청 수를 비교한다. 필터에서 숨긴 프로젝트를 다른 탭에서 수정한 뒤 최신 합성이 표시되는지, 처음 보이는 카드는 합성이 시작되는지, 빈 프로젝트와 오류의 배치와 조작이 같은지 확인한다.

목록에서 재사용할 PNG와 합성 비교 문자열의 추정 보관량은 8 MiB로 제한한다. 긴 변 320px인 미리보기를 기준으로, 일반 데스크톱 목록에서 약 두 화면 분량을 보관할 수 있는 용량이다. 한도를 넘으면 오래 사용하지 않은 항목부터 보관 자료에서 제거한다. 현재 카드가 화면에 표시하는 미리보기와 그 URL은 카드가 관리한다.

변경 뒤 같은 조건에서 세 번씩 필터를 해제했고 두 화면 모두 추가 Worker 요청은 매번 0건이었다. Chromium에서 두 HTML 시안과 서비스의 첫 카드 위치와 높이는 각각 일치했다. 필터에 가린 프로젝트의 불투명도를 다른 탭에서 50%로 저장하고 다시 표시하자 미리보기 중앙의 알파값이 255에서 128로 바뀌었다.

1,200×3,500 Chromium에서 미리보기 33건의 PNG 합계는 8,917,854바이트였다. 전체를 가리는 검색을 적용했다 해제하자 30건을 재사용하고 3건을 합성했다. 편집기를 열었다가 목록으로 돌아오면 33건을 합성했다. 운영 빌드, ESLint, 타입 검사, 단위 테스트 76건과 브라우저 테스트 74건이 통과했다.

#### 프로젝트 카드의 가시 영역 관찰 공유

프로젝트 목록의 미리보기는 가시 영역 관찰기 하나를 공유한다. 각 카드는 화면에 들어올 때 합성을 시작하며, 완료 전에 화면 밖으로 나가거나 프로젝트가 갱신되면 해당 요청을 취소한다. 합성이 끝난 이미지는 같은 카드에서 스크롤을 왕복할 때 재사용한다. [프로젝트 카드](elements.md#프로젝트-카드) [정량 개선 기록](requirements.md#정량-개선-기록)

변경 전에는 카드마다 관찰기를 만들고, 브라우저에서 받은 첫 알림도 카드마다 따로 처리했다. 한 관찰기가 여러 대상을 다룰 수 있으므로 카드의 합성 상태는 각 카드가 관리하고, 가시 영역 알림만 목록에서 공유한다. 관찰을 끝낸 카드에 앞서 대기열에 들어간 알림은 새 요청에 사용하지 않는다. [코드 구조](requirements.md#코드-구조)

각각 320×192px PNG 한 장이 있는 프로젝트 160개를 같은 목록에 열었다. Chromium 156에서 1,200×760 데스크톱과 390×844 터치 화면으로 처음 진입한 뒤 80번째 카드로 스크롤했다가 처음으로 돌아왔다. 화면별 세 차례 측정에서 첫 진입 때 관찰기 생성과 가시 영역 콜백은 각각 160회에서 1회로 줄었다. 스크롤을 마친 시점의 콜백은 데스크톱 169회와 모바일 163회에서 각각 2회로 줄었다. 카드별 통지 수는 유지됐으며, 수치는 관찰기 생성과 콜백 호출 횟수를 나타낸다.

두 화면에서 시안과 카드 너비 및 높이가 일치했고, 스크롤을 왕복한 뒤 첫 카드의 기존 미리보기 URL을 재사용했다. 합성 중인 카드를 화면 밖으로 스크롤하자 진행 중인 요청이 취소됐고 다시 보일 때 미리보기가 표시됐다. 390×844 Firefox와 Playwright WebKit에서도 같은 스크롤과 취소 동작을 확인했다. 브라우저 테스트 74건, 단위 테스트 76건, ESLint, 타입 검사와 운영 빌드가 통과했다.

두 Chromium 화면에서 다른 탭으로 첫 카드의 제목을 저장했다. 기존 미리보기를 유지하면서 제목을 갱신했고, 데스크톱에서 Enter로, 모바일에서는 탭으로 같은 프로젝트를 열 수 있었다.

#### 긴 프로젝트 제목과 짧은 창의 필터

제목 길이와 관계없이 카드와 미리보기를 목록 열 안에 배치한다. 1,200×760 Chromium에서 한글과 영문이 이어진 제목의 카드가 열 바깥으로 늘어나 문서 너비가 1,299px이 됐다. 카드 너비는 각 열에 맞추고 기존 제목 말줄임과 링크의 전체 제목을 유지한다.

필터 높이가 가용 공간을 넘으면 팝오버 또는 바텀 시트 안에서 스크롤해 검색, 정렬, 초기화와 확인에 도달할 수 있게 한다. 200% 글자 크기에서 780×300 데스크톱 팝오버의 확인 버튼이 화면 아래로 벗어났고, 320×240 바텀 시트에서 스크롤 가능한 입력 영역의 높이는 4px이었다. 기존 React Aria 팝오버와 모달은 각각 표시 위치와 포커스를 관리하고, 두 화면은 같은 대화상자와 검색 폼을 사용한다.

같은 크기의 운영 빌드에서 카드 높이, 미리보기 열 맞춤과 가로 넘침을 확인한다. 짧은 창에서는 필터 안에서 스크롤해 검색과 정렬을 적용하고, 결과와 포커스 복귀를 확인한다. 모바일에서는 시트가 열린 동안 배경 목록이 고정되는지 확인한다. 배치는 렌더링과 조작으로 검증하고 기존 목록 검사로 검색, 정렬과 저장을 회귀 검증한다.

**서비스에서 확인한 동작.** Chromium, Firefox와 WebKit의 1,200×760, 780×300, 390×844, 320×480, 320×240과 667×320에서 네 카드가 같은 높이로 표시됐고 문서가 가로로 넘치지 않았다. 1,200×760 Chromium에서 긴 제목의 미리보기 너비는 501px에서 열 너비인 약 353px로 줄었다. 링크 이름에는 전체 제목이 남았다.

세 브라우저의 780×300과 320×240에서 글자를 두 배로 키우고 검색과 이름순 정렬을 적용했다. 320×240 Chromium에서 시트의 세로 스크롤 영역은 211px였다. 두 조건 모두 확인 뒤 일치하는 카드 두 개가 남았고 필터 버튼으로 포커스가 돌아왔다. 모바일 터치 에뮬레이션에서 시트를 열면 배경 목록의 스크롤이 멈추고 닫으면 다시 스크롤됐다. 정렬과 필터에서 차례로 Escape를 누르면 각 버튼에 포커스가 돌아왔고 검색 초안은 적용되지 않았다.

320×240 터치 에뮬레이션에서도 시트 안을 세로로 스크롤해 44px 높이의 확인 버튼을 누를 수 있었다. 운영 빌드, ESLint, 타입 검사, 단위 검사 76건과 브라우저 검사 64건이 통과했다.

#### 프로젝트 필터 입력과 정렬 메뉴

[프로젝트 목록 UI](requirements.md#프로젝트-목록-ui)에 따라 공용 정렬 선택을 사용한다. 데스크톱 팝오버를 열면 검색 입력란이 먼저 포커스를 받고 안쪽에 2px 외곽선을 표시한다. 모바일 바텀 시트를 열면 제목이 먼저 포커스를 받는다. Tab을 누르면 `필터 닫기` 버튼, 검색 입력란 순으로 이동한다.

Chromium의 1,200×760 데스크톱 및 390×844와 320×360 터치 화면에서 각각의 HTML 시안과 서비스의 열림 상태를 비교했다. 패널과 검색, 정렬, 초기화 및 확인의 위치와 크기가 일치했다. 정렬 메뉴는 두 기기 모두 펼침 버튼과 같은 너비로 표시됐으며 항목 글자 크기는 14px, 높이는 33px이었다. 모바일의 닫기, 검색, 정렬을 여는 버튼, 초기화와 확인은 높이 44px을 유지했다.

검증은 시안과 서비스의 렌더링 비교, 검색과 정렬 적용, 확인 없이 닫기, 필터 버튼으로 포커스 복귀 순서로 진행한다. 200% 글자 크기의 짧은 화면에서는 시트나 팝오버 안에서 조작할 수 있는지 확인한다. 검색과 정렬 및 배경 스크롤은 기존 목록 브라우저 테스트로 검증한다.

Chromium, Firefox와 Playwright WebKit에서 글자 크기를 두 배로 키운 780×300 데스크톱과 320×240 터치 화면으로 확인했다. 검색어와 이름순 정렬을 적용해 목록으로 돌아왔다. 필터를 다시 열어 검색어를 바꾼 뒤 확인 전에 닫자 기존 검색어와 정렬이 유지됐고 필터 버튼으로 포커스가 돌아왔다. 브라우저 테스트 74건, 단위 테스트 76건, ESLint, 타입 검사와 운영 빌드가 통과했다.

#### 화면 너비가 바뀔 때 열린 프로젝트 필터

데스크톱 및 모바일 HTML 시안에서 열린 필터에 검색어와 생성 날짜순을 입력했다. 창 너비를 바꿨다가 되돌려도 입력값과 검색란 포커스가 유지됐다. 변경 전 서비스에서는 데스크톱 팝오버가 닫혔고, 모바일 시트에서 데스크톱 팝오버로 이동하면 입력한 검색어와 정렬이 초기화됐다. [프로젝트 목록 UI](requirements.md#프로젝트-목록-ui)

필터가 열린 동안 데스크톱 팝오버와 모바일 바텀 시트의 위치와 표시를 전환한다. 검색어, 정렬과 사용할 수 있는 포커스 대상은 유지한다. 확인한 뒤에만 목록을 갱신하고, 취소하면 기존 검색과 정렬을 유지한다. 두 기기의 첫 포커스, 배경 클릭 및 스크롤, 키보드와 시트의 배치를 다시 확인한다. [코드 구조](requirements.md#코드-구조) [프런트엔드 개발 가이드](https://nwlee.com/codes/frontend.md)

Chromium, Firefox와 Playwright WebKit에서 창 너비를 1,200px와 390px 사이에서 바꿨다. 검색어, 선택한 텍스트 범위 및 생성 날짜순이 남았다. 모바일에서 배경을 클릭해도 필터가 유지됐고, 확인하면 일치하는 항목이 생성 날짜순으로 표시됐다. 모바일 닫기 버튼에 포커스한 상태로 창을 넓히면 포커스가 검색란으로 옮겨갔다. 데스크톱에서 팝오버 바깥을 클릭하면 적용된 목록이 그대로 표시됐다.

같은 세 브라우저에서 정렬 메뉴를 펼친 상태로 창을 좁혔다. 열린 메뉴에서 `이름순`을 선택할 수 있었고, 필터의 검색어도 유지됐다.

Chromium에서 데스크톱 및 모바일 시안의 검색 입력과 확인 버튼 사각형이 각각 1px 이내로 일치했다. 모바일의 화면 배경 표본 픽셀도 같았다. 모바일에서 페이지를 200%로 확대해도 시트의 좌우와 하단이 보이는 영역에 맞았고 검색을 적용할 수 있었다.

Android 14 에뮬레이터의 Chrome 113에서 시스템 키보드를 열고 닫으니 웹 콘텐츠의 표시 높이가 약 773px에서 461px로 줄었다가 돌아왔다. 두 상태 모두 시트 하단과 표시 영역 하단의 차이는 0.01px 이하였다. 검색을 적용하면 필터 버튼에 포커스가 돌아왔다.

브라우저 테스트 74건, 단위 테스트 76건, ESLint, 타입 검사와 운영 빌드가 통과했다.

#### 목록 필터 적용 상태의 접근성 설명

검색어 또는 기본값과 다른 정렬을 적용하면 두 기기의 필터 버튼에 점이 나타난다. 기존에는 브라우저 접근성 트리에서 점이 뜻하는 상태를 확인할 수 없었다. React Aria 버튼에 적용 상태를 설명하는 문구를 연결한다. 점과 버튼 배치는 시안과 같고 버튼 이름은 `필터`로 유지한다. [코드 구조](requirements.md#코드-구조), [프런트엔드 개발 가이드](https://nwlee.com/codes/frontend.md)

Chromium 운영 미리보기의 1,200×760 및 390×844 화면에서 확인했다. 검색어를 입력하고 `확인`을 누르면 접근성 트리의 필터 버튼에 `프로젝트 필터 적용됨` 설명이 나타났다. 초기화한 값을 적용하면 점과 설명이 함께 사라졌다. 기존 필터 브라우저 검사 네 건, ESLint, 타입 검사와 운영 빌드가 통과했다. [목록 브라우저 테스트](../../../apps/canvas/tests/browser/project-list.test.ts)

#### ZIP 불러오기 확인 창과 캔버스 미리보기

데스크톱은 미리보기를 왼쪽에, 파일명과 상태를 오른쪽에 배치한다. 모바일 시트에서는 파일명, 미리보기, 상태 순서로 표시하고 본문만 스크롤한다. 배경을 어둡게 가린 상태에서 취소와 불러오기 버튼을 하단에 유지한다.

미리보기에는 확인 전에 읽은 프로젝트의 이미지와 메모를 합성한다. 목록 카드에서 쓰는 합성 방식과 표시 요소를 재사용한다. 정상 ZIP, 이미지가 없는 ZIP, 읽을 수 없는 파일과 미리보기 생성 실패를 구분해 표시한다. 검증에는 실제 편집용 ZIP, 취소 뒤 목록 복귀, 저장 실패 뒤 재시도와 짧은 모바일 시트를 포함한다.

**서비스에서 확인한 동작.** Chromium 운영 빌드에서 1,200×760 모달은 캔버스 미리보기 왼쪽, 파일명 오른쪽으로 표시했다. 390×844와 320×360 시트는 파일명 다음에 미리보기를 표시했다. 오류 파일을 같은 이름의 정상 ZIP으로 교체해 스크롤 위치를 같은 값으로 맞췄을 때 미리보기와 하단 버튼의 좌표가 유지됐다.

이미지 두 장과 표시된 메모가 합성됐다. 빈 ZIP에는 이미지 없음 표시가 나타났다. 손상된 파일, 지원하지 않는 버전, 32 MiB를 넘는 파일은 각각 오류를 안내하고 불러오기를 막았다. 파일을 다시 고르면 같은 창에서 확인할 수 있었고, Escape를 누르면 목록의 ZIP 불러오기 버튼으로 포커스가 돌아왔다.

853×308 터치 에뮬레이션에서 본문을 스크롤해 오류와 파일 선택 버튼에 접근했다. 유효한 파일에서 미리보기 Worker가 응답하지 않거나 실패하는 경우에도 각각 편집기로 복원했다. 로컬 목록에서 사용하던 합성과 표시 컴포넌트를 함께 사용한다. ZIP 유효성 확인, 이미지 합성과 저장 상태를 구분하고, 창을 닫거나 파일을 다시 선택하면 이전 미리보기 요청을 취소한다.

화면 변경을 포함한 단위 검사 76건과 전체 브라우저 검사 64건이 통과했다. 저장을 시작할 때 진행 중인 미리보기의 결과를 보존하도록 정리한 뒤 운영 빌드, ESLint, 타입 검사, 목록과 모바일 내보내기 브라우저 검사 25건을 다시 통과했다.

#### 최신 시안의 ZIP 확인 창과 상태별 높이

[HTML 시안 적용 기준](requirements.md#html-시안-적용-기준)에 따라 두 기기의 ZIP 확인 창에서 제목, 닫기, 미리보기, 파일명, 오류 안내와 하단 버튼의 배치를 맞춘다. 모바일 시트에서 상태 영역은 안내에 필요한 공간을 사용한다. 오류가 표시되면 본문 높이에 따라 시트 위쪽 위치가 바뀌며 하단 버튼은 같은 위치에 표시된다. 짧은 화면에서는 제목과 하단 버튼 사이의 본문이 스크롤된다. [ZIP 확인](elements.md#zip-확인)

Chromium의 1,200×760 데스크톱과 390×844, 320×240 및 853×308 터치 화면에서 정상 ZIP과 손상된 ZIP을 각각 열었다. 확인 창과 미리보기, 닫기, 재선택 및 하단 버튼의 위치와 크기가 시안과 일치했다. 390×844에서 정상 시트는 약 378px, 읽기 실패 시트는 약 451px였다. 두 상태에서 `취소`와 `불러오기`는 화면 하단에서 같은 위치를 유지했다.

창을 열면 닫기 버튼이 먼저 포커스를 받는다. 손상된 ZIP 뒤에 다른 파일을 고르면 포커스가 창에 유지되고 Escape로 닫으면 목록의 ZIP 불러오기 버튼에 돌아오는지 확인한다. 기존 테스트로 취소 뒤 프로젝트 보존, 복원 실패와 재시도 및 정상 ZIP 복원을 확인한다.

320×240 Chromium에서 글자 크기를 두 배로 키우자 시트 하단 영역이 본문을 덮어 `파일 다시 선택`을 실행할 수 없었다. 본문 조작에 필요한 높이를 확보하고 제목, 본문과 하단 버튼을 한 번에 표시하기 어려우면 시트 전체도 스크롤하게 했다.

Chromium, Firefox와 Playwright WebKit에서 같은 화면 크기와 글자 크기로 긴 파일명의 손상된 ZIP을 열었다. `파일 다시 선택`을 탭해 정상 ZIP 미리보기를 확인했다. Escape로 닫으면 목록의 ZIP 불러오기 버튼으로 포커스가 돌아왔고, 다시 열어 확인하자 복원된 프로젝트의 편집 화면으로 이동했다.

ESLint, 타입 검사, 운영 빌드와 단위 테스트 76건, 브라우저 테스트 74건이 통과했다.

#### ZIP 미리보기 준비와 화면 너비 변경

데스크톱 1,200×760과 모바일 390×844에서 정상 ZIP과 손상된 ZIP을 각각 열었다. 제목, 미리보기, 하단 버튼과 오류의 재선택 버튼 위치는 각 시안과 일치했다. 서비스에서 정상 ZIP의 미리보기 합성을 늦추자 두 화면 모두 준비 안내가 떠 있는 동안 복원을 시작할 수 있었다. 데스크톱 오류 화면의 `파일 다시 선택`에 포커스를 두고 너비를 700px로 줄이자 포커스가 본문으로 이동했고, 창을 다시 넓힌 뒤 파일 선택 창을 열 수 없었다. [로컬 프로젝트 관리](requirements.md#로컬-프로젝트-관리) [ZIP 확인](elements.md#zip-확인)

파일 확인에 성공하면 미리보기 준비 상태를 표시한다. 준비가 끝나면 미리보기, 빈 상태 아이콘 또는 오류 아이콘을 표시하고 `불러오기`를 활성화한다. 데스크톱 모달과 모바일 시트로 배치가 바뀌어도 열린 대화상자와 현재 포커스를 유지한다. 유효한 ZIP의 복원, 미리보기 합성 실패, 준비 중 취소, 화면 너비를 바꾼 뒤 키보드 재선택과 취소를 확인한다. 기존 목록 검사는 취소와 복원 실패 뒤 기존 프로젝트 보존 및 재시도를 검증한다. [코드 구조](requirements.md#코드-구조) [프런트엔드 개발 가이드](https://nwlee.com/codes/frontend.md)

Chromium의 데스크톱과 모바일에서 미리보기 합성 응답을 보류하는 동안 `불러오기`가 비활성화됐다. 합성이 끝난 뒤에는 미리보기가 표시됐고 확인을 눌러 편집기로 이동했다. 정상 및 읽기 오류 상태의 창, 제목, 미리보기와 버튼 위치는 변경 전과 같았다.

Chromium, Firefox와 Playwright WebKit에서 1,200px에서 700px로 줄였다 넓혀도 `파일 다시 선택`에 포커스가 남았다. Enter를 눌러 정상 ZIP을 고른 뒤 미리보기를 확인했다. 미리보기 준비 중 취소하면 목록으로 돌아가 ZIP 불러오기 버튼에 포커스가 복귀했다. 유효한 ZIP의 미리보기 합성만 실패시키면 실패 아이콘이 표시됐고 `불러오기`를 눌러 편집기로 이동했다. 390×844 Chromium에서 이미지가 없는 ZIP도 빈 상태 아이콘을 확인한 뒤 복원했다.

브라우저 테스트 74건, 단위 테스트 76건, ESLint, 타입 검사와 운영 빌드가 통과했다.

#### 페이지를 확대한 상태의 모바일 목록 시트

390×844 모바일 화면을 200%로 확대하자 최신 시안과 서비스 모두에서 정상 ZIP 확인 창과 필터 시트가 보이는 영역 밖으로 밀렸다. 100% 배율에서는 두 시트의 높이와 하단 위치가 시안과 같았다. 화면을 확대한 뒤에는 시트를 현재 보이는 영역의 좌우와 아래에 맞추고, 내용이 길면 시트 안에서 스크롤한다. [모바일 프로젝트 목록](elements.md#프로젝트-목록-1)

목록 시트와 편집기는 같은 화면 관찰을 사용해 보이는 영역의 크기와 위치를 CSS에 전달한다. ZIP 복원과 필터 적용은 각 기능에서 관리하며, React Aria는 포커스 이동과 모달 동작을 관리한다. [코드 구조](requirements.md#코드-구조), [프런트엔드 개발 가이드](https://nwlee.com/codes/frontend.md)

Chromium의 390×844, 844×390과 320×308 화면에서 200%로 확대한 뒤 검색 조건을 적용하고 손상된 ZIP을 다시 선택해 정상 프로젝트를 열었다. 화면 오른쪽 아래를 중심으로 핀치했을 때도 시트와 닫기 버튼은 보이는 영역 안에 있었다. 운영 빌드, ESLint, 타입 검사, 단위 검사 76건과 브라우저 검사 74건이 통과했다.

#### ZIP 저장 실패 뒤 재시도 포커스

1,200×760 데스크톱과 390×844, 320×400 모바일의 최신 목록 시안을 Chromium에서 열었다. 정상 ZIP과 읽기 오류 화면에서 제목, 닫기 버튼, 미리보기와 하단 버튼의 위치가 서비스와 일치했다. 320×400에서 Tab으로 `파일 다시 선택`에 포커스를 옮기자 본문이 스크롤돼 버튼이 표시됐다. [ZIP 확인](elements.md#zip-확인)

서비스에서 Enter로 확인한 ZIP의 IndexedDB 저장을 중단했다. 변경 전에는 세 화면에서 포커스가 대화상자 밖으로 이동했다. 변경 후에는 React Aria의 처리 중 상태를 사용해 버튼에 포커스를 유지하고 재실행을 막았다. 저장에 실패하면 같은 버튼에 `다시 시도`를 표시한다. Chromium의 세 화면과 390×844의 Firefox 및 Playwright WebKit에서 Enter를 한 번 더 눌러 동일한 ZIP을 복원했다.

390×844 Chromium에서 저장 응답을 늦췄다. 처리 중 버튼에 키보드 포커스가 유지됐고 Enter를 다시 눌러도 복원 요청은 한 번이었다. Escape를 눌렀을 때는 확인 창이 유지됐다. 기존 Chromium 브라우저 테스트 74건, 단위 테스트 76건, ESLint, 타입 검사와 운영 빌드가 통과했다. [목록 브라우저 테스트](../../../apps/canvas/tests/browser/project-list.test.ts)

#### ZIP 불러오기 한도별 안내

1,200×760과 390×844에서 32 MiB를 1바이트 넘는 파일을 열었다. 시안과 서비스의 미리보기와 하단 버튼은 같은 위치에 표시됐다. 시안은 ZIP 파일 용량 초과를 안내했고, 서비스는 초과한 항목을 구분하지 않았다. 저장 실패 화면은 두 기기에서 안내 문구와 `다시 시도` 버튼 위치가 일치했다.

ZIP 파일 용량, 압축을 푼 데이터 양, 원본 수, 원본의 총 픽셀 수를 검사한 결과를 불러오기 화면에 전달한다. 각 안내에는 해당 검사의 한도 값을 사용한다. 32 MiB를 넘는 ZIP에는 시안과 같은 문구를 표시한다. 목록과 확인 창은 기존 파일 재선택 및 저장 재시도 흐름을 사용한다. ZIP 저장에서 원본 수를 초과했을 때도 같은 검사 결과로 원본 수 안내를 표시한다.

Chromium 데스크톱과 모바일, Firefox 데스크톱, 320×240에서 글자를 두 배로 키운 Playwright WebKit 모바일에서 네 가지 한도, 지원하지 않는 버전과 손상된 파일을 차례로 열었다. 각 경우에 별도 안내가 표시되고 `불러오기`는 비활성화됐다. 파일 재선택을 취소하면 기존 오류가 유지됐고 정상 ZIP을 다시 고르면 대표 이미지가 표시됐다. IndexedDB 저장을 한 번 중단하자 기존 프로젝트 한 건이 유지됐고, 포커스가 유지된 `다시 시도`를 실행하면 복원 프로젝트 한 건이 추가됐다. [ZIP 확인](elements.md#zip-확인)

Chromium에서 원본 이미지 11장을 추가하고 편집용 ZIP 저장을 실행했다. 최대 10장이라는 안내가 표시됐고 다운로드는 시작되지 않았다. ESLint, 타입 검사, 운영 빌드, 단위 테스트 76건과 브라우저 테스트 74건이 통과했다.

#### 제목 편집 입력과 완료 아이콘

기존 화면의 320×480 모바일 뷰포트에서 글자를 두 배로 키우면 제목 입력 너비가 0px이 되고 완료 버튼이 내보내기와 겹친다. 1,200×760 화면에서도 편집을 시작할 때 제목 도구 묶음의 폭이 약 113px 늘어난다.

시안에 따라 같은 위치에서 제목을 편집하고 체크 아이콘으로 완료한다. 제목 편집에 진입하면 현재 제목을 선택하고, 읽기와 편집 전환에서 돌아가기와 파일 버튼 위치를 유지한다. 데스크톱과 일반 및 확대 글자 모바일 화면에서 입력 너비, 터치 영역, 빈 제목과 저장 실패 뒤 포커스를 확인한다.

**서비스에서 확인한 동작.** Chromium의 1,200×760, 390×844와 320×360 화면에서 편집을 열어도 제목 도구 묶음의 폭이 바뀌지 않았다. 세 화면에서 기존 제목 전체가 선택됐고 공백만 남기면 완료가 비활성화됐다. 데스크톱에서는 체크 아이콘 툴팁과 Enter 저장을 확인했고, 모바일에서는 44×44px 버튼을 탭해 저장했다. 저장 뒤 연필 아이콘으로 포커스가 돌아왔다.

Chromium, Firefox와 Playwright WebKit의 320×480 터치 에뮬레이션에서 글자를 두 배로 키웠다. 입력란은 76×44px, 완료 버튼은 44×44px였고 두 요소가 제목 영역 안에 들어왔다. 파일 버튼과 완료 버튼 사이에는 16px가 남았다. Chromium에서 저장을 한 번 중단하자 입력값이 유지되고 입력란으로 포커스가 돌아갔다. 같은 버튼을 다시 탭해 저장했다.

제목의 밑줄, 상태 안내와 버튼은 제목 편집 기능의 스타일로 이동했다. 편집기 위젯은 제목과 파일 조작의 배치를 관리한다. 화면 변경 이후 단위 검사 76건과 전체 브라우저 검사 64건이 통과했다. 확대 상태의 입력 높이를 맞춘 뒤 운영 빌드, ESLint, 타입 검사와 제목 및 속성 패널 브라우저 검사를 다시 통과했다.

##### 긴 제목과 기기별 상단 도구

데스크톱 시안에 맞춰 돌아가기, 제목 수정, 제목 변경 완료와 ZIP 저장 버튼의 조작 영역을 38×38px로 맞췄다. Chromium의 1,440×900과 1,050×680에서 제목 묶음의 너비는 긴 제목을 입력해도 최대 420px였다. 제목과 입력란의 시작 위치는 왼쪽 56px였고 입력란 높이는 29px였다. 속성 패널을 닫은 시안과 서비스에서 이미지 내보내기와 ZIP 저장 버튼의 위치와 크기가 일치했다.

390×844 모바일에서는 제목과 입력란이 왼쪽 55px에서 시작하고 완료 버튼과 파일 버튼은 44×44px로 표시됐다. Chromium, Firefox와 Playwright WebKit에서 320×460에 글자를 두 배로 키우면 입력 너비가 변경 전 70px에서 109px로 늘어났다. 이때 제목 글자도 14px에서 28px로 커진다. 세 브라우저의 가로 화면 전환에서도 입력과 포커스가 유지됐고, 공백만 입력하면 완료가 비활성화됐다. 저장 뒤에는 수정 버튼으로 포커스가 돌아왔다. 이 시나리오에서 React 키 중복 경고는 발생하지 않았다.

상단 도구에서 사용하는 버튼 크기는 편집기 레이아웃이 제공한다. 제목 편집 컴포넌트는 입력, 저장 진행과 실패, 포커스 전환을 처리한다. 긴 제목의 표시 너비와 입력 너비는 CSS로 정한다.

이미지가 있는 프로젝트의 제목을 바꾸고 데스크톱 ZIP 저장 버튼과 모바일 파일 메뉴에서 각각 편집용 ZIP을 저장했다. 두 파일명에 바꾼 제목이 반영됐다. ESLint, 타입 검사, 운영 빌드, 단위 테스트 76건과 브라우저 테스트 74건이 통과했다.

##### 제목과 편집용 ZIP의 저장 실패 안내

제목 저장 실패는 돌아가기 버튼과 제목을 포함한 상단 묶음 아래에 표시한다. 제목 입력과 다시 저장은 기존 조작을 사용한다. 제목과 ZIP의 안내는 같은 영역을 사용한다. 한 줄에 들어가면 좌우에, 두 줄이 필요하면 위아래에 배치한다. 안내의 높이가 화면의 남은 공간을 넘으면 안내 영역을 스크롤한다. 안내를 여닫아도 제목 입력란과 파일 버튼의 위치는 유지한다.

1,200×760 데스크톱과 390×844 모바일의 HTML 시안에서 제목 저장 실패 안내는 제목 묶음의 왼쪽 끝에 맞춰 표시됐다. 같은 화면에서 서비스는 각각 38px와 44px 오른쪽에 표시했다. 변경 뒤 기본 글자 크기에서 안내 시작 위치, 12px 문구, 15px 아이콘과 안내 높이 38px가 시안과 일치했다.

IndexedDB의 제목 저장 트랜잭션을 한 번 중단하고 편집용 ZIP 다운로드도 한 번 실패시켰다. Chromium, Firefox와 Playwright WebKit에서 입력값이 남았고 입력란의 `aria-describedby`로 제목 오류를 참조할 수 있었다. 390×844에서는 두 안내가 8px 간격으로 위아래에 놓였다. 320×240에서 글자를 두 배로 키우고 안내 영역을 스크롤해 ZIP 저장을 다시 실행했다. 이때 ZIP 파일명과 내부 문서의 제목은 마지막 저장값이었다. 제목을 다시 저장하고 ZIP을 내려받자 두 곳 모두 변경한 제목이 반영됐다. 제목 저장에 성공하면 수정 버튼으로 포커스가 돌아왔다.

ESLint, 타입 검사, 운영 빌드, 단위 테스트 76건과 브라우저 테스트 74건이 통과했다.

#### 빈 캔버스와 이미지 추가

빈 캔버스 가운데에 이미지 아이콘과 빈 상태 안내 및 `이미지 추가` 버튼을 표시한다. 하단의 이미지 추가는 데스크톱 넓은 화면에서 레이블을 붙이고, 모바일과 데스크톱의 더보기 배치에서는 아이콘만 표시한다. 중앙과 하단 버튼은 같은 이미지 추가 기능을 사용한다. 이미지를 추가하면 중앙 안내를 숨기고 내보내기를 사용할 수 있게 한다.

빈 캔버스의 중앙 버튼과 하단 버튼에서 파일 선택을 열고, 한 장과 여러 장을 각각 추가한다. 읽기 실패, 다시 시도, 입력 처리 중 중복 추가 차단과 빈 상태에서 첫 이미지가 표시되는 전환을 확인한다.

모바일은 하단 도구의 `전체 보기`와 핀치를 사용한다. 데스크톱은 현재 확대율과 확대 및 축소 버튼을 함께 표시한다. 빈 화면에서도 기기별 조작의 위치를 확인한다.

**서비스에서 확인한 동작.** Chromium의 1,200×760, 1,000×700, 390×844, 320×300과 853×308에서 빈 상태와 이미지가 있는 화면을 확인했다. 빈 상태에서는 내보내기가 비활성화됐고 첫 이미지가 표시되면 사용할 수 있었다. 1,200px 데스크톱의 하단 이미지 추가에는 레이블을 표시했다. 1,000px 데스크톱과 터치 화면에서는 하단에 아이콘을 표시했다.

중앙 버튼에서 손상된 이미지를 선택하고 다시 시도에서 정상 파일을 추가했다. 읽기를 지연시켰을 때 중앙과 도구 모음의 버튼이 모두 비활성화됐다. 하단 버튼에서 두 파일을 한 번에 골라 배치가 총 세 건임을 확인했다. 업로드 상태와 실행은 이미지 추가 기능에서 한 번 관리한다.

320×300에서 글자를 두 배로 키워도 중앙 추가 버튼은 하단 도구 위에 있었다. 320×300과 853×308에서는 오류 안내와 다시 시도 버튼이 상단 버튼 및 중앙 추가 버튼을 가리지 않았다. 모바일 세 화면에 `전체 보기`가 표시됐고 확대율과 확대 및 축소 버튼은 두 데스크톱 화면에서 표시됐다. 기존 핀치 회귀 검증에서는 이미지의 저장된 배치가 유지됐다.

운영 빌드, ESLint, 타입 검사, 단위 검사 76건과 브라우저 검사 64건이 통과했다.

#### 이미지 추가 상태와 다시 시도

도구 모음 위에 이미지 추가 진행 상태, 실패 안내와 `다시 시도` 버튼을 표시한다. 모바일 속성 시트가 도구 모음을 가릴 때와 화면 높이가 낮을 때는 기존 상단 안내 영역을 사용한다. 짧은 화면에서 안내가 한 번에 들어오지 않으면 안내 영역 안에서 스크롤해 읽을 수 있게 한다. 다시 시도에서 연 파일 선택창이 유지되도록 안내 위치가 바뀌어도 같은 파일 입력을 사용한다. [이미지 추가 UI](elements.md#편집기-상단과-작업면)

손상된 파일을 선택해 비교하자 시안과 서비스 모두 데스크톱에서 안내가 도구 모음 위 8px에 놓였고 높이는 38px였다. 가로 1,200px에서는 도구 모음 가운데에, 1,000px에서는 도구 모음 오른쪽에 맞췄다. 390×844의 모바일 안내는 44px 터치 영역을 확보하고 도구 모음 위 8px에 배치했다. 320×240에서 글자를 두 배로 키웠을 때 상단 안내 영역 안을 스크롤해 다시 시도할 수 있었고 하단 도구는 가려지지 않았다.

Chromium, Firefox와 Playwright WebKit에서 다시 시도 파일 선택창을 연 뒤 390×844에서 853×308로 화면 크기를 바꿔도 선택한 파일이 추가됐다. 읽기를 지연한 뒤 속성 시트를 열자 진행 상태를 볼 수 있었다. 이어 배치 저장을 실패시키자 같은 곳에서 오류를 확인하고 속성 시트를 닫지 않은 상태로 다른 파일을 추가했다. 기존 파일과 다시 시도에서 선택한 파일만 각각 한 번 저장됐다. Chromium에서는 속성 시트를 화면 전체로 펼친 뒤에도 다시 시도할 수 있었다.

ESLint, 타입 검사, 운영 빌드, 단위 검사 76건과 브라우저 검사 74건이 통과했다.

#### 출력 범위 조절 미리보기와 좁은 창

데스크톱 범위 조절에서 출력 사각형 바깥의 미리보기 전체를 어둡게 표시한다. 범위 버튼에는 자르기 아이콘을, 배율 슬라이더에는 채운 강조색 손잡이를 표시한다. 1,200×760에서는 팝업을 화면의 절반 크기로 유지하고, 짧은 창이나 확대 글자에서는 여덟 조절점을 배치할 수 있도록 팝업의 최소 높이를 적용한다.

범위를 끌거나 키보드로 바꿔도 테두리와 그늘의 안쪽이 같은 좌표를 사용하는지 확인한다. 범위 재설정 뒤 팝업이 유지되고 적용 버튼으로 포커스가 이동하는지, 미리보기 시점 초기화와 범위 재설정이 각각 필요한 값만 바꾸는지 확인한다.

**서비스에서 확인한 동작.** Chromium의 1,200×760에서 팝업은 600×380px, 미리보기는 576×264px였다. 미리보기 화면의 출력 범위 안쪽과 양옆을 비교해 가림색이 양옆까지 이어지는 것을 확인했다. 배율 105%에서 출력 테두리와 가림색이 시작되는 위치의 차이는 1px 미만이었다.

780×360에서 미리보기의 높이는 70px에서 140px로 늘었다. 780×460에서 글자를 두 배로 키웠을 때는 52px에서 224px로 늘었다. 두 화면 모두 기본 배율에서 여덟 조절점이 보였다. 키보드로 범위를 재설정하면 배율 105%가 유지되고 포커스가 `적용`으로 이동했다. 미리보기 초기화는 배율을 100%로 되돌리고 조절 중인 출력 범위를 유지했다.

ESLint, 타입 검사, 단위 검사 76건과 Chromium 브라우저 검사 64건이 통과했다. 버튼 색과 배율 텍스트를 맞춘 최종 운영 빌드에서 미리보기 크기와 키보드 동작 및 데스크톱 내보내기 브라우저 검사 9건을 다시 확인했다.

#### 출력 범위 조절점의 클릭 영역과 순서

800×350에서 글자를 200%로 키우면 서비스의 미리보기 높이는 113px였고 기본 출력 사각형은 약 32×21px였다. 각 조절점의 클릭 영역은 92×92px여서 여덟 조절점의 중심 모두에서 오른쪽 아래 조절점이 입력을 받았다. 같은 창 크기의 시안에서도 조절점 영역이 서로 겹쳤다.

미리보기 안쪽 여백은 미리보기 높이에 맞춰 정하고 배율 행은 글자가 차지하는 높이만큼 배치한다. 조절점은 출력 사각형의 꼭짓점과 변의 가운데에 배치하고 시안의 24px 클릭 영역을 적용한다. 사각형을 더 작게 줄였을 때는 클릭 영역이 각 변 길이의 절반을 넘지 않도록 한다. 보이는 정사각형은 8px를 유지한다. Tab으로 왼쪽 위부터 시계 방향으로 이동한다. 조절점의 위치와 크기는 CSS에서 정하고 드래그의 출력 좌표 변환은 기존 `ResizeObserver`의 크기를 사용한다. [코드 구조](requirements.md#코드-구조)

1,200×760에서 두 화면의 팝업은 600×380px, 미리보기는 574×264px였다. 출력 비율이 같은 표본에서 서비스의 기본 출력 테두리는 약 315×206px, 시안은 약 313×205px였다. 범위 재설정이 나타나도 미리보기 위치는 유지됐다.

Chromium, Firefox와 Playwright WebKit의 800×350, 글자 200% 조건에서 미리보기 높이는 138px였다. 여덟 조절점을 각각 끌자 선택한 변이나 모서리에 맞닿은 두 변이 움직였다. 너비 19px, 높이 17px 안팎으로 줄인 사각형에서도 각 조절점의 중심이 지정한 입력을 받았다. 300%에서 Tab과 Shift+Tab으로 이동하면 포커스한 조절점이 미리보기 안에 들어왔다. 미리보기 초기화는 범위를 유지하면서 100%로 돌아갔고, 범위 재설정은 적용 버튼으로 포커스를 보냈다. 오른쪽 변을 1px 안으로 옮겨 적용하고 다운로드한 PNG는 873×572px였다. React 중복 키 경고는 발생하지 않았다.

ESLint, 타입 검사, 운영 빌드, 단위 테스트 76건과 브라우저 테스트 74건이 통과했다.

#### 페이지를 확대한 상태의 출력 범위 조절

Chromium의 1,440×900에서 기본 배율의 팝업 크기는 서비스와 데스크톱 시안 모두 720×450px이었다. 페이지를 200%로 확대하면 두 화면 모두 팝업의 25%만 보이고 `취소`와 `적용`이 보이는 영역 밖에 있었다. 페이지를 확대할 때는 공용 화면 관찰을 사용해 오버레이와 팝업을 현재 보이는 영역에 맞춘다. 가용 공간이 부족하면 머리글의 동작을 두 번째 줄에 배치하고, 미리보기 크기를 확보한 뒤 팝업 안에서 세로로 스크롤한다. 미리보기 위의 휠 입력은 미리보기 배율을 바꾸고 팝업 스크롤 위치는 유지한다. [데스크톱 출력 범위 조절 UI](requirements.md#데스크톱-출력-범위-조절-ui) [프런트엔드 개발 가이드](https://nwlee.com/codes/frontend.md)

Chromium에서 1,440×900은 200%, 900×540과 780×360은 300%로 확대해 확인했다. 세 화면 모두 오버레이가 보이는 영역 전체를 덮었다. 조절점에 키보드 포커스를 두고 오른쪽 변을 1px 줄인 뒤 미리보기 위에서 휠을 굴리자 배율만 바뀌었다. `적용`을 클릭하면 범위 조절 버튼으로 포커스가 돌아왔고, 저장한 PNG의 치수는 표시값과 같은 223×246px였다.

1,440×900에서 브라우저에 핀치 입력을 보내 보이는 영역의 왼쪽과 위쪽이 각각 475px, 78px 떨어진 상태도 확인했다. 오버레이는 이동한 영역을 덮었고, `취소`를 누르면 직전 출력 치수와 범위 조절 버튼의 포커스가 돌아왔다. ESLint, 타입 검사, 운영 빌드, 단위 테스트 76건과 브라우저 테스트 74건이 통과했다.

#### 확대 상태의 출력 범위 팝업 머리글

일반 화면의 제목, 범위 재설정 및 취소와 적용은 시안과 같은 줄에 배치한다. 팝업 너비가 부족하면 제목과 조작을 여러 줄에 배치한다. `범위 재설정`은 범위를 바꾼 뒤에 표시하고, 표시 여부가 달라져도 머리글과 미리보기 크기를 유지한다. 재설정으로 `적용`에 포커스를 옮길 때 해당 버튼이 보이도록 팝업 안을 스크롤한다. [데스크톱 출력 범위 조절 UI](requirements.md#데스크톱-출력-범위-조절-ui)

변경 전 Chromium의 780×360 화면에서 페이지를 300%로 확대하고 글자를 200%로 키운 뒤 범위를 바꾸면 제목에 배정된 폭이 0px로 줄었고, 가로로 15px 넘쳤다. 수정 후 같은 조건에서 제목 전체가 한 줄에 표시됐고 가로 넘침이 사라졌다. 범위 재설정 전후 머리글 높이는 145px, 팝업 높이는 96px로 같았다. 적용에 포커스를 옮기면 버튼 전체가 보였고, Enter로 적용하자 Offcanvas의 범위 조절 버튼에 포커스가 돌아왔다.

1,200×760 Chromium, Firefox와 Playwright WebKit에서 시안과 제목, 취소, 적용 및 미리보기 좌표가 일치했다. 세 브라우저의 800×350 화면에서 글자를 두 배로 키워 범위 재설정, 적용 버튼의 포커스와 취소 후 이전 출력 치수 보존을 확인했다. Chromium에서는 1,120×620의 300% 페이지 확대와 200% 글자 크기, 780×360의 300% 페이지 확대와 150% 글자 크기도 검증했다.

브라우저 테스트에 780×360의 확대 조건을 추가했다. 브라우저 테스트 75건, 단위 테스트 76건, ESLint, 타입 검사와 운영 빌드가 통과했다.

#### 내보내기 패널 닫기와 동작 줄이기

데스크톱은 오른쪽으로, 모바일은 아래쪽으로 이동하며 닫힌다. 패널이 닫히면 내보내기 버튼에 포커스를 돌린다. 동작 줄이기가 켜져 있거나 패널이 닫히는 중 켜지면 이동 없이 닫기를 마친다.

Chromium에서 데스크톱 Offcanvas와 모바일 시트의 진입을 확인했다. 데스크톱은 닫힐 때 180ms 동안 오른쪽으로 이동했지만 모바일 시트는 닫기 직후 사라졌다. Offcanvas가 닫히는 도중 동작 줄이기를 켜면 패널이 제거되지 않았고 내보내기 버튼에 포커스도 돌아오지 않았다.

두 패널은 같은 닫기 처리에서 화면 제거를 확인하고 편집기로 돌아간다. 모바일의 한도 상세에서는 첫 Escape로 설정 화면에 돌아가는 동작을 유지한다. 일반, 동작 줄이기와 동작 줄이기를 닫는 도중 켜는 조건을 브라우저에서 재현하고, 전환 위치와 포커스 복귀를 확인한다.

**서비스에서 확인한 동작.** Chromium과 WebKit의 1,200×760 및 390×844에서 일반 환경의 데스크톱 패널은 오른쪽으로, 모바일 시트는 아래로 이동한 뒤 사라졌다. 동작 줄이기를 켜면 두 패널이 최종 위치에서 열렸고 닫힐 때 이동하는 프레임이 없었다. 전환 중 문서의 너비와 높이는 그대로였다.

두 브라우저에서 닫히는 도중 동작 줄이기를 켜자 패널이 제거되고 내보내기 버튼으로 포커스가 돌아왔다. 같은 버튼으로 다시 연 뒤 닫기 버튼도 사용할 수 있었다. 운영 빌드, ESLint, 타입 검사, 단위 검사 76건과 브라우저 검사 64건이 통과했다. 모바일 한도 상세를 닫고 설정으로 돌아오는 기존 검사도 통과했다.

#### 기기별 내보내기 배치 전환과 포커스

데스크톱과 모바일 HTML 시안 각각에서 JPG 품질에 포커스를 둔 채 창 너비를 바꾸자 품질값과 포커스가 유지됐다. 변경 전 서비스는 품질 99를 유지했지만 데스크톱 Offcanvas와 모바일 바텀 시트를 전환하면서 포커스를 닫기 버튼으로 옮겼다. [HTML 시안 적용 기준](requirements.md#html-시안-적용-기준)

두 배치는 하나의 내보내기 대화상자를 공유한다. 전환할 때 파일 형식과 품질 설정을 유지하고, 포커스된 설정이 본문 밖에 있으면 그 설정이 보일 만큼 본문을 스크롤한다. 데스크톱에서는 너비 조절 손잡이를, 모바일에서는 시트 높이 조절 손잡이를 표시한다. 데스크톱 손잡이의 선과 표시 막대는 Flexbox로 가운데에 맞춘다. [공통 UI 기준](requirements.md#기본-기준) [프런트엔드 개발 가이드](https://nwlee.com/codes/frontend.md)

Chromium, Firefox와 Playwright WebKit에서 1,200×760과 320×360 사이를 양방향으로 왕복했다. 같은 JPG 품질 슬라이더에 포커스가 남았고 짧은 화면에서도 슬라이더 전체가 보였다. 방향키로 다시 품질을 바꿀 수 있었으며, 값을 바꾸기 전 저장한 JPG의 544×456px 출력 치수와 파일 바이트는 배치를 왕복한 뒤에도 같았다. 데스크톱에서 414px로 정한 너비가 복원됐고 Escape로 닫으면 내보내기 버튼으로 포커스가 돌아왔다.

Chromium에서 데스크톱 출력 너비를 1px 줄인 뒤 모바일로 전환하자 기본 출력 범위인 544×456px로 표시됐다. 데스크톱으로 돌아오면 적용한 543×456px 범위와 JPG 파일 바이트가 복원됐다. 운영 빌드, ESLint, 타입 검사, 단위 테스트 76건과 브라우저 테스트 74건이 통과했다.

#### 내보내기 미리보기의 확대 중심과 시점 전환

200%에서 데스크톱 HTML 시안은 합성본의 중앙을 미리보기 칸 가운데에 표시했다. 기존 서비스는 미리보기 안쪽의 스크롤 시작 위치를 사용해 합성본의 높이 약 25% 지점을 가운데에 표시했다. 두 시안 모두 창 너비를 바꿨다가 돌아왔을 때 드래그로 놓은 시점을 유지했고, 서비스는 두 기기 배치를 전환하면 시점을 초기화했다. [캔버스 UI 구성](elements.md#내보내기-설정과-저장) [이미지 파일로 저장](requirements.md#이미지-파일로-저장)

두 기기의 일반 미리보기는 Flexbox로 합성본을 가운데에 맞춘 뒤 확대한다. 내보내기가 열린 동안 공유하는 시점을 이미지의 CSS 이동값에 적용한다. 미리보기 초기화와 실제 문서 변경은 중앙을 다시 표시한다. 데스크톱 출력 범위 조절 팝업에서는 팝업 자체의 시점과 배율을 사용한다. [공통 UI 기준](requirements.md#기본-기준) [프런트엔드 개발 가이드](https://nwlee.com/codes/frontend.md)

1,200×760 데스크톱과 390×844 모바일에서 같은 출력 비율의 합성본을 200%로 비교했다. 화면에 그려진 합성본의 가로와 세로는 각 시안과 1px 이내로 일치했다. Chromium, Firefox와 Playwright WebKit에서 가로 64px, 세로 48px 이동한 뒤 두 배치를 왕복해도 이동량을 유지했다. `미리보기 초기화`를 누르면 가운데와 100%로 돌아왔고, 이동과 전환 전후에 저장한 874×572px PNG는 각 브라우저에서 바이트 단위로 같았다.

Chromium 운영 빌드의 390×844 모바일 배치에서 동일한 이미지로 포인터 이동을 24회 보냈다. 드래그 구간의 React 갱신 반영은 26회에서 2회로 줄었다. 데스크톱은 전후 2회였다. 운영 빌드, ESLint, 타입 검사, 단위 테스트 76건과 브라우저 테스트 74건이 통과했다. [정량 개선 기록](requirements.md#정량-개선-기록)

#### 기기 전환 중 미리보기 조작의 포커스

두 HTML 시안에서 창 너비를 바꿔도 미리보기 이동 영역과 배율 슬라이더에 포커스가 남았다. 기존 서비스에서는 내보내기 배치가 바뀌면 포커스가 데스크톱 너비 조절 손잡이나 모바일 시트 손잡이로 옮겨갔다. 미리보기 배치를 전환하면 직전에 조작한 요소에 포커스를 돌린다. 전환한 배치에 출력 범위 버튼이 없으면 미리보기 이동 영역에 포커스를 둔다. 포커스된 요소가 가려지면 내보내기 본문을 필요한 만큼 스크롤한다. [HTML 시안 적용 기준](requirements.md#html-시안-적용-기준)

Chromium, Firefox와 Playwright WebKit에서 1,200×420과 320×360을 양방향으로 왕복했다. 전환 직후 방향키를 누르면 미리보기 시점이 32px 이동하거나 배율이 5%p 바뀌었다. 시점을 옮길 때 본문 스크롤과 출력 치수는 유지됐다. 미리보기 초기화 버튼의 포커스를 유지했고 Enter로 배율을 100%로 되돌렸다. 형식 선택에 있던 포커스는 해당 선택에 남았고 Escape로 닫으면 내보내기 버튼으로 돌아왔다.

Chromium에서 합성본 디코딩이 실패하도록 한 뒤 두 방향으로 전환해 `다시 시도`의 포커스가 유지되는지 확인했다. Enter로 다시 시도하자 미리보기가 표시되고 저장 버튼을 사용할 수 있었다. 운영 빌드, ESLint, 타입 검사, 단위 테스트 76건과 브라우저 테스트 74건이 통과했다.

#### 데스크톱 내보내기 미리보기의 휠과 확대 기준

1,200×420 데스크톱 HTML 시안에서 미리보기 위에 세로 휠 입력을 보내자 100%에서 143%로 확대됐다. 미리보기 이동 영역에 포커스하고 `+`를 누르면 100%에서 115%가 됐다. 변경 전 서비스에서는 두 입력 모두 배율이 100%에 머물렀다. [HTML 시안 적용 기준](requirements.md#html-시안-적용-기준)

데스크톱 Offcanvas에서 일반 휠은 포인터 아래의 이미지 지점을 기준으로 확대하거나 축소한다. 배율 슬라이더와 키보드의 확대 및 축소 키는 미리보기 가운데의 지점을 기준으로 삼는다. 미리보기와 설정 본문에 입력한 휠을 각각 확대와 스크롤에 사용한다. Ctrl 또는 Meta를 함께 누른 휠은 브라우저가 처리한다. 기존 일반 미리보기의 배율 범위 50~400%와 출력 범위 조절 팝업의 50~300%를 적용한다. [이미지 파일로 저장](requirements.md#이미지-파일로-저장) [프런트엔드 개발 가이드](https://nwlee.com/codes/frontend.md)

Chromium, Firefox와 Playwright WebKit의 1,200×420에서 휠 확대 전후 포인터 아래 이미지 지점의 차이는 0.5px 미만이었다. 시점을 옮긴 뒤 배율 슬라이더를 방향키로 조절했을 때 가운데 이미지 지점의 차이는 0.01px 이하였다. 50%와 400%까지 조작하는 동안 미리보기 휠에서 본문 스크롤과 브라우저 배율을 유지했고, 설정 본문 위 휠은 설정만 스크롤했다. 조작 전후 544×456px PNG 파일은 브라우저별로 바이트 단위로 같았다. 운영 빌드, ESLint, 타입 검사, 단위 테스트 76건과 브라우저 테스트 74건이 통과했다.

Chromium에서 같은 위치에 휠 입력을 여섯 번 연속으로 보냈을 때 미리보기 영역의 좌표를 한 번 조회했다. 일반 휠 여섯 건과 Ctrl을 누른 휠 한 건에서 기본 동작 취소가 없었다. Ctrl을 누른 휠은 미리보기 배율을 바꾸지 않았다. [정량 개선 기록](requirements.md#정량-개선-기록)

#### 내보내기 후 이미지 속성 패널 복귀

이미지 속성 패널이 열린 상태에서 내보내기 화면을 열면 속성 조작을 숨긴다. 내보내기를 닫으면 같은 객체의 속성, 본문 스크롤 위치와 모바일에서 선택한 탭을 다시 표시한다. 내보내기 버튼으로 포커스를 돌리고 캔버스의 시점과 배율을 유지한다.

200% 글자 크기의 Chromium에서 내보내기를 닫자 1,200×560 데스크톱과 320×480 모바일 모두 속성 본문 스크롤이 0으로 돌아왔다. 모바일에서는 메모 탭에서 이미지 탭으로 바뀌었다. 패널을 숨기는 동안 열린 상태와 조작을 보존하는지, 내보내기 중 속성 영역이 탐색에 나타나지 않는지 두 기기의 운영 화면에서 확인한다.

**서비스에서 확인한 동작.** Chromium, Firefox와 WebKit에서 같은 두 화면을 확인했다. 내보내기 전에 기록한 속성 스크롤은 데스크톱 1,345px와 모바일 450px였고, 닫은 뒤에도 같았다. 모바일에서는 메모 탭이 유지됐고 두 기기에서 선택한 이미지의 이름과 썸네일이 한 세트로 표시됐다. 캔버스에 그린 이미지의 위치와 크기도 같았다.

내보내기가 열린 동안 속성 패널은 화면과 키보드 탐색에서 숨겨졌다. 내보내기를 닫으면 내보내기 버튼으로 포커스가 돌아왔고, 복귀한 속성 패널에서 메모 배경색 선택기를 다시 열고 닫을 수 있었다. Chromium에서는 속성을 숨기는 동안 썸네일 URL이 해제됐고, 복귀할 때 새 URL로 같은 썸네일이 표시됐다.

운영 빌드, ESLint, 타입 검사, 단위 검사 76건과 브라우저 검사 64건이 통과했다.

#### 편집기 형제 컴포넌트의 중복 키

편집기 진입과 패널 전환 때 발생하는 React의 `Encountered two children with the same key` 경고를 개발 빌드에서 확인한다. 내보내기와 속성 패널의 `Activity`가 같은 부모 아래에서 프로젝트 ID를 공통으로 사용한다. 편집 라우트가 프로젝트 ID로 편집 세션의 수명을 관리하므로 속성 패널에 붙인 중복 키를 제거한다.

Chromium 데스크톱에서 변경 전 경고를 17회 관찰했다. 변경 뒤 1,200×760 데스크톱과 390×844 모바일에서 프로젝트 생성, 이미지 추가, 속성 및 내보내기 전환, 새 프로젝트 진입과 목록 필터를 확인했다. 두 화면 모두 해당 경고가 0회였고, 내보내기 후 속성의 스크롤 위치와 모바일 메모 탭이 유지됐다.

#### 이미지 속성의 머리글, 슬라이더와 값 표기 대조

HTML에서 렌더링한 속성 패널 캡처와 1,200×760 및 390×844 Chromium 화면을 같은 크기에서 비교했다. 초기 화면에서 데스크톱 머리글은 85px로 시안의 68px보다 높았다. 두 화면의 슬라이더 트랙은 4px로 가늘고 손잡이는 16px였다. JPG 품질 레이블과 값에 시안과 다른 문구와 백분율 기호가 표시됐다.

데스크톱 머리글을 68px로 맞추고 닫기 아이콘의 보이는 크기를 줄였다. 클릭 및 터치 영역은 두 화면에서 44×44px였다. 속성 슬라이더 트랙은 8px, 손잡이는 14px로 표시했다. 편집 모드와 입력 레이블, 배치 비율과 현재 치수, 모바일 선택 탭 밑줄, 메모 표시 스위치의 색과 크기를 비교해 변경했다.

이미지 속성에는 `이미지별 JPG 품질`과 단위 없는 값을 표시한다. 내보내기의 전체 JPG 품질도 0~100의 숫자로 표시하고 배치 비율과 불투명도에는 백분율을 붙인다. 두 크기에서 키보드로 이미지별 품질을 100에서 99로 바꾼 뒤 100으로 되돌렸다. 내보내기를 닫은 뒤 기존 속성 스크롤과 모바일 메모 탭이 유지됐다.

너비와 높이 입력을 데스크톱 36px, 모바일 38px로 맞췄다. 입력값과 픽셀 단위는 같은 기준선에 놓인다. 배치 비율의 기본 상단을 250%로 조정해 100%에서 손잡이가 트랙의 약 40%에 놓였다. 시안의 최솟값은 10%로 손잡이가 약 38%에 놓인다. 서비스는 1px까지 조절하고 현재 배치가 큰 경우에도 슬라이더로 조절할 수 있도록 동적 범위를 유지한다.

두 화면에서 495px 너비 이미지로 트랙을 눌러 확대하고, Home과 End를 눌러 너비를 1px 및 1,237.5px로 바꾼 뒤 원본 크기 버튼으로 495px를 복원했다. 모바일 시트 머리글의 `전체 보기`는 열린 시트에서도 캔버스를 맞춰 보는 조작이다. [플로팅 배율 조절과 모바일 속성 패널](#플로팅-배율-조절과-모바일-속성-패널)

ESLint, 타입 검사, 운영 빌드와 단위 검사 76건, 브라우저 검사 64건이 통과했다. 메모 색상 선택기의 렌더링은 다음 절에 기록한다.

#### 내보내기의 배율, 파일 형식과 품질 상태 대조

1,200×760 Offcanvas와 390×844 바텀 시트에서 미리보기 아래 배율과 전체 JPG 품질의 트랙은 4px였고 밝은 손잡이는 16px였다. 파일 형식 선택은 시안보다 옅고 밑줄이 안쪽에서 끝났다. 배율과 품질의 트랙을 8px, 손잡이를 14px로 표시하고 이미지 속성과 같은 슬라이더 스타일을 사용한다. PNG와 SVG에서 비활성 품질은 100과 회색 표식을 유지한다. 선택한 파일 형식에는 옅은 테마색과 폭 전체의 밑줄을 표시한다. 미리보기의 투명 격자, 한도와 배율 초기화 아이콘의 크기도 비교해 조정했다.

두 크기에서 PNG를 열고 JPG를 선택해 Home으로 전체 품질을 0으로 바꿨다. 미리보기 배율을 End로 400%까지 올렸다. 강제 색상 모드에서도 손잡이와 트랙의 테두리가 보였다. 데스크톱 출력 범위 팝업에서 격자 배경을 확인했다. 320×480에서는 파일 형식 레이블의 줄 높이를 조정한 뒤 선택지 전체가 스크롤 영역 안으로 들어오는지 확인했다.

같은 높이로 펼친 모바일 메모 배경색 화면과 파일 한도 화면도 비교했다. 메모 배경색의 문구를 `색 코드`로 맞추고 견본과 입력의 모서리 반경을 6px로 두었다. 열려 있는 동안 속성의 배경색 버튼에 바탕을 표시한다. 파일 한도 상세는 각 레이블 아래에 현재값과 한도를 사선으로 구분한다. 폭과 높이 한도, 총 픽셀 한도와 64 MiB 파일 한도는 기존 허용값에서 표시한다. Chromium에서 변경 뒤 바탕, 견본 여섯 개와 기본값 `#FFFFFF`, 파일 한도의 세 항목과 설정 화면으로 돌아가는 조작을 확인했다.

ESLint, 타입 검사, 운영 빌드, 단위 검사 76건과 브라우저 검사 64건이 통과했다.

최신 목록과 카드 미리보기 오류, 필터 및 ZIP 확인창은 현재 HTML 파일 버전의 렌더링을 확보한 뒤 대조한다. 내보내기의 일반 미리보기는 최대 400%를 유지한다. 300% 상한인 시안과는 100%의 손잡이 위치가 다르다. 미리보기 배율은 저장 이미지의 치수에 영향을 주지 않는다.

#### 편집 도구의 선택 표시와 좁은 데스크톱 배치

좁은 데스크톱에서는 이미지 속성이 열려도 하단 도구를 패널 왼쪽에서 사용할 수 있다. Chromium의 1,000×760 화면에서 변경 전 속성 패널이 `캔버스 도구 더보기`를 가려 클릭을 받았다. 글자를 200%로 확대했을 때는 800px에서 도구가 왼쪽으로 나갔고, 1,000px에서 배율 도구와 겹쳤다. 1,200px에서도 넓어진 속성 패널이 중앙 도구를 가렸다.

속성 패널 옆에 도구를 배치한다. 글자가 커져 두 묶음이 한 줄에 들어오지 않으면 배율 도구와 편집 도구를 서로 다른 줄에 놓는다. [캔버스 편집 화면의 배치 기준](requirements.md#기본-기준)

데스크톱 1,200×760 및 모바일 390×844의 시안 캡처와 비교해 편집 도구의 아이콘 버튼 영역을 데스크톱 38×38px, 모바일 44×44px로 두었다. 선택한 도구와 열린 속성에는 테마색 바탕과 짙은 아이콘을 표시한다. 좁은 데스크톱 더보기에서 글자가 있는 선택 항목에는 진한 테마색 바탕과 흰색 글자를 사용한다. 모바일 파일 메뉴를 열었을 때 버튼에 테마색을 표시하고 메뉴에서 ZIP 항목을 조작할 수 있다.

Chromium의 1,000×760에서 열린 속성 패널과 더보기 버튼 사이에 20px가 확보됐다. 이미지를 선택한 채로 더보기를 열고 `화면 이동`과 `선택`을 전환했으며 항목을 선택하면 메뉴가 닫혔다. 기본 글자 크기에서 1,050px 너비는 오른쪽에 더보기를, 1,051px 너비는 화면 중앙에 편집 도구를 표시했다. 390×844와 853×308에서는 속성 위의 파일 메뉴를 열고 Escape로 닫았다. 네 화면에서 React 중복 키 경고는 발생하지 않았다.

Chromium, Firefox와 WebKit의 글자 200% 조건에서 800px, 1,000px, 1,200px 화면을 확인했다. 전체 보기와 화면 이동을 클릭할 수 있었고 가로 스크롤이 생기지 않았다. ESLint, 타입 검사, 운영 빌드, 단위 검사 76건과 브라우저 검사 64건이 통과했다.

#### 데스크톱 속성 패널 아래의 하단 도구

데스크톱 시안의 1,000×510, 1,050×760과 950×350에서 속성 패널의 아래쪽 끝은 화면 하단으로부터 76px이었다. 오른쪽의 이미지 추가와 더보기 묶음은 그보다 12px 아래에 배치됐다. 1,051×760의 시안은 패널을 화면 하단으로부터 18px 위까지 늘리고 편집 도구를 가운데에 표시했다.

기존 1,050px 기준으로 간소화한 도구를 표시할 때 작업면 높이도 확인한다. 패널과 하단 도구를 함께 표시할 높이가 되면 오른쪽 도구를 패널 아래에 배치한다. 이미지 추가와 더보기 사이 간격을 4px로 맞추고, 왼쪽 배율 조절은 버튼을 38px, 현재 배율 칸을 48px로 표시한다. 작업면이 13rem보다 낮으면 도구를 패널 옆에 배치해 설정을 스크롤할 높이를 확보한다.

Chromium에서 데스크톱 시안을 다시 열어 1,000×510의 속성 패널, 88×46px의 오른쪽 도구 묶음과 182×46px의 배율 조절 묶음이 같은 좌표와 크기로 표시되는 것을 확인했다. 1,050px에서 1,051px로 창을 키웠다가 되돌려도 패널이 열린 상태를 유지했다.

Chromium, Firefox와 Playwright WebKit에서 800×450의 글자를 200%로 확대하면 도구가 패널 아래에 표시됐고, 800×360에서는 패널 옆으로 이동했다. 가로 스크롤 없이 전체 보기와 설정 본문을 사용할 수 있었다. 더보기에서 화면 이동과 선택을 바꾸고 Escape와 속성 닫기를 실행해 더보기 버튼으로 포커스가 돌아오는 것을 확인했다. 브라우저 테스트 74건, 단위 테스트 76건, ESLint, 타입 검사와 운영 빌드가 통과했다.

#### 어두운 메모의 본문과 입력 글자색

메모의 글자색은 배경과 4.5:1 이상의 대비를 확보한다. 데스크톱 1,200×760과 모바일 390×844에서 시안과 서비스의 색 코드에 각각 `#202020`을 입력했다. 시안에서는 본문이 밝게 표시됐고 서비스에서는 본문과 입력란이 어두웠다. PNG와 JPG의 본문 영역에 밝은 픽셀이 없었고 SVG에는 기존 짙은 글자색이 기록됐다.

캔버스 표시, 메모 입력과 내보내기는 같은 메모 글자색 규칙을 적용한다. 밝은 배경에서는 대비가 충분한 기존 글자색을 사용한다. 대비가 부족하면 밝은색과 검정 중 더 잘 읽히는 색을 적용한다. 선택선의 보조색 계산도 공통 sRGB 명도와 대비 계산을 사용한다. ZIP에는 입력한 배경색과 메모 본문을 기존과 같은 형식으로 저장한다.

두 화면의 캔버스와 입력란에서 수정 후 밝은 글자를 확인했다. 실제 PNG 미리보기와 PNG 및 JPG 다운로드에서 밝은 본문과 어두운 배경을 픽셀로 확인했고, SVG에서는 밝은 글자색과 `#202020` 배경을 확인했다. 256개 회색 배경의 최소 대비는 4.51:1이었다. 배경색이 없거나 흰색인 메모는 기존 글자색을 사용했다. 두 화면에서 React 중복 키 경고가 없었으며 ESLint, 타입 검사, 운영 빌드, 단위 검사 76건과 브라우저 검사 64건이 통과했다.

#### 내보내기 본문 스크롤과 파일 정보 배치

데스크톱 Offcanvas는 머리글을 고정하고 미리보기부터 저장 버튼까지 하나의 본문에서 스크롤한다. 1,200×300 Chromium에서 변경 전 미리보기와 설정의 표시 높이가 32px로 줄었다. 변경 후 시안과 같이 머리글 바로 아래에 미리보기가 나타나며, 높이 240px의 본문에서 설정과 저장까지 이동할 수 있다.

1,200×760 시안에서 미리보기 위쪽은 60px, 저장 버튼 위쪽은 약 539px였다. 서비스는 각각 68px와 571px에서 60px와 약 540px로 바뀌었다. 파일명, 치수와 예상 용량을 묶고 두 줄의 중앙에 한도 상세 아이콘을 맞췄다. 데스크톱과 모바일은 같은 파일 정보와 좁은 폭의 축약 표시를 사용한다. 390×844의 모바일 시트는 머리글을 48px로 맞춰 미리보기 위쪽이 시안과 같은 약 343px에 놓였다.

Chromium 데스크톱에서 본문에 포커스하고 PageDown으로 스크롤했으며, 짧은 창에서 머리글은 그대로 보였다. 기본과 짧은 창에서 다운로드 실패를 유도한 뒤 저장 버튼의 위치가 유지됐고 재시도 때 PNG 다운로드가 시작됐다. ESLint, 타입 검사, 운영 빌드, 단위 검사 76건과 브라우저 검사 64건이 통과했다.

#### 모바일 내보내기의 JPG 품질과 저장 버튼 간격

390×844에서 시트 본문의 스크롤 위치를 맨 위로 맞춘 뒤 PNG 상태를 비교했다. 변경 전 저장 버튼의 위쪽은 시안보다 48.75px 아래에 있었다. 전체 JPG 품질 설정이 19px, 경고와 오류를 표시할 공간이 29.75px의 차이를 만들었다.

품질 조절의 터치 높이를 44px로 유지하면서 슬라이더가 본문 배치에서 차지하는 높이를 줄였다. 안내 글자는 시안과 같은 12px로 표시한다. 파일 정보 영역에 두 안내가 각각 한 줄에 들어갈 너비가 있으면 한 줄씩 확보하고, 너비가 줄거나 글자가 커지면 긴 안내가 줄바꿈할 공간을 확보한다.

Chromium의 390×844에서 PNG의 파일 정보 위쪽은 시안과 같은 약 830px, JPG는 1px 이내였다. PNG의 저장 버튼은 약 969px에서 약 932px로 올라갔고, 시안과의 차이는 11px였다. JPG의 저장 버튼은 약 960px로 시안보다 약 10px 아래였다. 이 간격은 메모 잘림 경고와 저장 오류가 동시에 표시될 때 각 안내에 한 줄을 확보하면서 생긴다. 같은 화면 크기의 Firefox와 Playwright WebKit에서도 같은 차이와 44px 터치 영역을 확인했다.

같은 화면에서 슬라이더의 위쪽과 아래쪽 가장자리를 터치해 JPG 품질이 각각 25와 75로 바뀌는 것을 확인했다. 메모 잘림 경고가 표시된 상태에서 다운로드 실패를 유도했다. 두 안내가 각각 한 줄로 표시됐고 미리보기와 저장 버튼의 위치가 유지됐다. 다시 누르면 JPG 다운로드가 시작됐다. ESLint, 타입 검사, 운영 빌드, 단위 테스트 76건과 브라우저 테스트 74건이 통과했다.

#### 내보내기 제목과 파일 한도 상세 목록

390×844에서 모바일 시안의 첫 한도 레이블은 서비스보다 6px 아래, 마지막 값은 8px 아래에 있었다. 1,200×760 데스크톱에서는 서비스의 Offcanvas와 한도 상세 제목이 16px였고, 상세에서 돌아가는 아이콘이 16px였다. 시안은 제목을 17px, 아이콘을 18px로 표시했다.

두 기기가 공유하는 한도 목록의 글자색과 레이블 굵기, 항목 간격을 맞췄다. 모바일 시트는 상세 화면에서만 머리글 아래 4px와 본문 위 2px를 더 확보하고, 목록 양옆을 17px 띄운다. 데스크톱 팝오버에서는 제목과 목록 사이 간격을 9px로 조정한다. 내보내기 머리글과 팝오버는 같은 제목과 아이콘 스타일을 사용한다. Offcanvas의 제목과 닫기 버튼을 맞춘 뒤에도 미리보기 시작 위치는 60px로 유지됐다.

Chromium, Firefox와 Playwright WebKit에서 두 화면의 한도 목록 여섯 줄이 각 시안과 같은 세로 위치에 표시됐다. 데스크톱에서 Offcanvas의 닫기 영역은 38×38px였고 팝오버의 돌아가기 아이콘은 18×18px로 시안과 일치했다. 320×480 모바일 Chromium에서 글자를 200%로 키워도 한도 값을 가로 스크롤 없이 읽을 수 있었다. 각 화면에서 설정으로 돌아오면 한도 상세 버튼으로 포커스가 복귀했고, 변경한 JPG 품질과 미리보기 배율이 유지됐다. 이어 JPG 다운로드를 확인했다.

ESLint, 타입 검사, 운영 빌드, 단위 테스트 76건과 브라우저 테스트 74건이 통과했다.

#### Offcanvas의 설정 간격과 너비 조절

1,200×760에서 두 Offcanvas를 기본 너비 400px로 열었다. 서비스의 JPG 안내는 한 줄이어도 두 줄 높이를 차지했다. 파일 정보와 저장 버튼은 시안보다 각각 약 16px와 18px 아래에 있었다. 양쪽 시안에서 사용하는 JPG 안내 문구와 12px 글자 크기를 적용하고, 안내가 실제로 차지하는 줄 수만큼 배치한다. PNG와 SVG에서 안내 영역을 접는 동작을 유지한다.

데스크톱에서는 미리보기 배율의 값과 초기화 버튼, 파일 형식과 전체 JPG 품질 조절의 간격을 맞췄다. 두 화면에서 한도 상세 아이콘을 18px로 표시한다. Chromium, Firefox와 Playwright WebKit에서 패널 너비 320px, 400px와 700px의 파일 정보, 파일 형식 버튼과 배율 초기화 버튼의 위치가 시안과 일치했다. PNG와 JPG에서 저장 버튼은 시안과 2px 이내였다. 모바일 390×844에서도 JPG 안내와 파일 정보 시작 위치가 시안과 일치했다. 저장 버튼은 두 안내의 표시 공간을 확보해 시안보다 11px 아래에 표시됐다.

데스크톱에서 패널 너비의 상한을 700px로, 좌우 방향키 조작을 14px로 맞췄다. 1,200×760과 800×480에서 손잡이를 양방향으로 끝까지 끈 뒤 왼쪽, 오른쪽 방향키를 눌렀다. 시안과 서비스에서 모두 700px, 320px, 334px, 320px 순으로 표시됐다. 배율을 400%에서 초기화하면 100%로 돌아왔고 PNG를 다운로드할 수 있었다. [Offcanvas 구성](elements.md#내보내기-offcanvas와-출력-범위-조절)

1,200×480에서 패널 너비를 320px로 조절하고 메모 잘림 경고가 표시된 JPG의 다운로드를 한 번 실패시켰다. 글자를 200%로 확대했을 때 다운로드 오류는 세 줄을 사용했다. 파일 정보 영역이 13rem보다 좁으면 오류에 세 줄을 확보한다. 기본 글자와 200% 글자에서 오류가 추가돼도 미리보기와 저장 버튼의 본문 위치가 유지됐고 가로 넘침이 없었다. 한도 상세를 닫으면 한도 버튼으로 포커스가 돌아왔으며 재시도하면 JPG가 다운로드됐다.

ESLint, 타입 검사, 운영 빌드, 단위 테스트 76건과 브라우저 테스트 74건이 통과했다. 모바일의 기존 브라우저 테스트는 새 안내 문구가 JPG를 선택했을 때만 표시되는지 확인한다.

#### 데스크톱 Offcanvas 너비 손잡이와 드래그 종료

패널 왼쪽 가운데에 시안과 같은 3×34px 붉은 손잡이를 표시한다. 포인터로 눌러 끌 수 있는 폭은 16px로 유지하며, 키보드로 접근하면 포커스 윤곽을 표시한다. 마우스를 놓은 위치로 너비를 확정하고 끌기가 취소되면 조작을 시작하기 전의 너비로 돌린다. [Offcanvas 구성](elements.md#내보내기-offcanvas와-출력-범위-조절) [UI 기본 기준](requirements.md#기본-기준)

Chromium, Firefox와 Playwright WebKit의 1,200×760 및 1,200×330 화면에서 시안과 서비스의 손잡이 위치 및 붉은 픽셀 분포가 일치했다. 너비를 320px와 700px까지 조절했고 방향키 한 번에 14px가 변경됐다. 조작 도중 포인터 캡처를 해제하면 원래 너비로 돌아왔다.

Chromium에서 472px 너비로 시작해 마지막 이동보다 왼쪽으로 34px 떨어진 위치에서 마우스를 놓았다. 기존에는 492px에서 멈췄고 수정 후에는 놓은 위치에 해당하는 526px로 확정됐다. 기존 브라우저 시나리오에 이 순서의 마우스 입력과 최종 너비 검증을 추가했다.

높이 330px에서도 본문 끝에서 배율 초기화 버튼으로 키보드 포커스를 옮기고 PNG를 저장했다. 출력 범위 팝업에서 조절점을 방향키로 움직인 뒤 취소하자 팝업을 열었던 버튼으로 포커스가 돌아왔다. 브라우저 테스트 74건, 단위 테스트 76건, ESLint, 타입 검사와 운영 빌드가 통과했다.

#### 페이지를 확대한 상태의 데스크톱 Offcanvas

1,440×900의 기본 배율에서 데스크톱 시안과 서비스는 모두 오른쪽에 너비 400px의 Offcanvas를 표시했다. 화면 왼쪽 위를 기준으로 200% 확대하면 두 패널이 모두 보이는 영역 밖으로 나갔다. 확대 상태에서는 공용 화면 관찰로 패널을 보이는 영역의 오른쪽에 붙이고, 표시 가능한 높이와 너비를 적용한다. 확대나 이동만으로 사용자가 정한 너비를 바꾸지 않는다. 가용 너비가 320px 이하면 너비 조절 손잡이를 접고, 설정은 기존 본문에서 스크롤한다. [Offcanvas 구성](elements.md#내보내기-offcanvas와-출력-범위-조절) [프런트엔드 개발 가이드](https://nwlee.com/codes/frontend.md)

900×540을 300%로 확대했을 때 한도 팝오버가 보이는 화면 왼쪽 밖에 열렸다. 페이지 확대 중에는 팝오버를 화면의 왼쪽 아래로 옮기고 목록을 내부에서 스크롤할 수 있게 했다. 키보드로 미리보기에서 설정으로 이동할 때는 공용 포커스 관찰로 본문에서 해당 컨트롤을 드러낸다.

Chromium의 1,440×900에서 화면 한쪽을 기준으로 200% 확대하고, 900×540과 780×360에서는 배율을 300%로 맞췄다. 세 화면에서 출력 범위 팝업을 열고 취소한 뒤 Tab으로 한도 상세에 이동했다. 상세의 스크롤과 돌아가기, 이미지 저장, 닫기와 포커스 복귀를 확인했다. 확대 전후 PNG 바이트는 같았고, 확대를 해제하면 기존 너비 470px로 돌아왔다.

900×540과 780×360에서 페이지를 300%로 확대한 뒤 패널을 처음 여는 경우도 확인했다. 확대를 해제하면 기본 너비 400px로 돌아왔다. ESLint, 타입 검사, 운영 빌드, 단위 테스트 76건과 브라우저 테스트 74건이 통과했다.

#### 데스크톱 내보내기 미리보기의 키보드 포커스

내보내기 본문의 끝에서 미리보기나 근처의 배율 조작에 포커스가 돌아오면 본문을 스크롤해 조작 요소를 드러낸다. 출력 범위 창과 Offcanvas가 브라우저에서 포커스한 요소와 표시 영역의 사각형을 받는 절차를 공유한다. 이전 포커스의 좌표가 뒤늦게 도착하면 이동에 사용하지 않는다. Offcanvas는 본문의 스크롤 위치를, 출력 범위 창은 미리보기의 시점을 조정한다. [코드 구조](requirements.md#코드-구조)

1,200×380 및 780×360의 Chromium, Firefox와 Playwright WebKit에서 400%로 확대하고 본문 끝까지 스크롤했다. Tab으로 미리보기, 출력 범위 조절, 배율 슬라이더와 배율 초기화에 차례로 포커스했다. 각 요소가 본문 안에 보였고 배율과 출력 치수가 유지됐다. Chromium에서 순회 한 번에 Offcanvas 표시 영역을 동기로 조회한 횟수는 4회에서 0회로 줄었다. Space로 미리보기를 초기화하자 100%로 돌아왔으며, 출력 범위 창에서 Escape를 누르면 Offcanvas의 출력 범위 조절 버튼에 포커스가 돌아왔다.

출력 범위 창의 300%에서도 여덟 조절점에 Tab으로 모두 접근했다. Shift+Tab으로 돌아가도 포커스 표시가 보였고, 포커스 이동에 따른 출력 치수 변동은 없었다.

Chromium 780×360에서 미리보기 조작 요소를 순회한 직후의 화면을 픽셀 단위로 비교했으며 변경 전후 차이는 0픽셀이었다. 좌표 통지를 늦춘 채 Tab을 연속으로 누르면 마지막으로 포커스한 초기화 버튼에 맞춰 본문이 한 번 스크롤됐다. 브라우저 테스트 74건, 단위 테스트 76건, ESLint, 타입 검사와 운영 빌드가 통과했다.

#### 데스크톱 파일 한도 상세 위치

데스크톱에서 한도 상세를 열면 Offcanvas 왼쪽 아래에 배치한다. 실제 HTML 시안은 1,200×760과 1,200×300에서 왼쪽 간격이 11px, 화면 하단 간격이 14px였다. 기존 서비스에서는 설정과 미리보기 위에 겹쳤으며, 짧은 창에서는 팝오버 높이가 143px로 제한됐다.

한도 상세를 파일 정보 안의 아이콘으로 열되 패널 자체를 배치 기준으로 사용한다. 닫기에는 시안의 뒤로 화살표를 공용 머리글에 적용한다. 파일 정보는 기기별 한도 조작을 합성하고, 두 화면의 치수와 픽셀 및 용량은 공용 한도 목록으로 표시한다.

Chromium, Firefox와 WebKit의 두 창 높이에서 팝오버는 244×220px이며, 패널 왼쪽 및 화면 아래 간격이 시안과 각각 일치했다. Chromium의 800×300에서는 패널 너비를 480px로 늘린 뒤에도 같은 간격과 위치를 확인했다. Escape와 뒤로 버튼으로 닫으면 내보내기 패널이 열린 채 한도 아이콘으로 포커스가 돌아왔다. 일반 미리보기는 End로 최대 400%까지 조절했다. ESLint, 타입 검사, 운영 빌드, 단위 검사 76건과 브라우저 검사 64건이 통과했다.

#### 내보내기 버튼의 글자색과 파일 저장 확인

[UI 기본 기준](requirements.md#기본-기준)에 따라 붉은색 `이미지 저장`과 `적용` 버튼은 흰색 글자를 사용한다. 데스크톱의 내보내기 버튼도 흰색 글자를 읽을 수 있는 진한 테마색으로 표시한다. 모바일에서 아이콘만 보이는 내보내기 버튼에는 기존 강조색을 사용한다.

운영 빌드에서 `이미지 저장`과 `적용`은 밝은 테마색에 어두운 글자였고, 데스크톱 내보내기 버튼은 흰색 글자의 대비가 3.50:1이었다. 배경과 글자에 기존 버튼에서 쓰는 색을 적용한 뒤 기본, 가리키기와 비활성 표시를 확인한다. 데스크톱, 모바일 세로 및 짧은 가로 화면에서 파일 정보와 실제 PNG, SVG, JPG의 치수 및 용량을 대조한다. 편집용 ZIP을 복원한 프로젝트에서 같은 PNG가 저장되는지 확인한다.

**서비스에서 확인한 동작.** Chromium의 1,200×760, 390×844와 853×308에서 글자가 있는 내보내기 버튼과 저장 및 적용 버튼의 기본 대비는 6.94:1이었다. 데스크톱 저장 및 적용 버튼을 가리키면 7.88:1이었다. 모바일 내보내기 아이콘은 3.50:1이었다. 출력 계산 중에는 저장 버튼이 비활성 상태로 표시됐고 계산을 마치면 흰색 글자와 진한 테마색으로 바뀌었다.

세 화면에서 같은 프로젝트의 이미지와 메모를 304×286px로 저장했다. PNG 2,993바이트, SVG 2,370바이트, JPG 3,446바이트가 표시된 용량과 일치했다. 각 화면에서 편집용 ZIP을 다른 프로젝트로 복원한 뒤 다시 저장한 PNG는 복원 전 파일과 바이트가 같았다.

운영 빌드, ESLint, 타입 검사, 단위 검사 76건과 브라우저 검사 64건이 통과했다.

### 13. 모바일 바텀 시트와 객체 삭제

시트 전환의 최신 작업과 검증 기준은 [React Aria Sheet 전환](#react-aria-sheet-전환)을 따른다. 이 절의 시트 실행 결과는 이전 동작의 비교 자료다. 객체 삭제의 화면별 위치와 저장 검증은 아래에 유지한다.

모바일의 이미지 속성, 이미지 내보내기, 프로젝트 필터와 ZIP 확인에 동일한 높이 전환 규칙을 적용한다. 데스크톱과 모바일은 각각의 시안 위치에서 선택한 객체를 삭제할 수 있어야 한다. 기준은 [모바일 바텀 시트](requirements.md#모바일-바텀-시트), [모바일 내보내기 UI](requirements.md#모바일-내보내기-ui), [편집 조작](requirements.md#편집-조작), [UI 기본 기준](requirements.md#기본-기준)이다.

#### 13.1 시안과 서비스의 변경 전 기준 확인

- **TDD 판정.** 이 절차는 변경 전 화면과 테스트의 기준을 확보한다. 기존 검사를 실행하고 테스트가 현재 보장하는 동작을 식별한다.
- **시안에서 확인한 동작.** 모바일 편집기와 프로젝트 목록의 시안에서 네 시트 모두 상단 중앙에 짧은 손잡이를 표시했다. 손잡이 양옆에서 드래그할 수 있고, 펼친 상태에서 짧게 내리면 기본 높이로 복귀하며 닫기 위치를 넘으면 한 번의 드래그로 닫혔다. 내보내기 시트의 기본 높이에서는 미리보기 내부의 이동과 핀치가 적용되지 않았고, 펼친 상태에서는 본문 스크롤과 미리보기 조작이 각각 작동했다.
- **삭제 조작의 기준.** 데스크톱 시안은 속성 패널 하단, 모바일 시안은 `이미지` 탭 하단에 왼쪽 `객체 삭제` 레이블과 오른쪽 휴지통 버튼을 배치했다. 데스크톱에서는 캔버스 작업면에 포커스한 상태에서 `Delete`도 작동했다. 삭제 성공 후 선택과 속성 패널이 해제되고 캔버스에 포커스가 남았다.
- **서비스 비교.** `sheet-handle.tsx`, `viewport-sheet.tsx`와 네 화면의 현재 연결을 확인한다. 현재 속성과 내보내기는 높이 전환을 공유하며, 필터와 ZIP 확인은 뷰포트 배치까지만 연결되어 있다. 삭제 저장 명령은 `placement-storage.ts`에 있으며 편집기 UI에는 연결되어 있지 않다. 구현 전에 [저장소 개발 지침](../../dev/README.md)에 따라 기존 테스트 결과를 확보하고, 높이 전환과 연속 조작을 동일한 화면 조건에서 기록한다.

##### 화면별 시안 구성

- **데스크톱 프로젝트 목록.** 1,440×900에서 프로젝트 이름과 편집 시각을 합성 미리보기 아래에 표시한 같은 높이의 카드가 세 열에 배치됐다. 상단 오른쪽의 필터 버튼 아래에 이름 입력, 정렬 선택, `초기화`와 `확인`이 있는 팝오버가 표시됐다. ZIP 확인은 화면 중앙에 표시되며 왼쪽에 미리보기, 오른쪽에 파일명과 상태, 하단 오른쪽에 `취소`와 `불러오기`가 배치됐다.
- **모바일 프로젝트 목록.** 390×844에서 상단 왼쪽은 프로젝트 아이콘, 오른쪽은 필터, ZIP 불러오기와 새 프로젝트 아이콘이었다. 카드는 한 열이었다. 필터 시트는 손잡이와 제목, 닫기, 프로젝트 이름과 정렬, 동일한 너비의 `초기화`와 `확인` 순이었다. ZIP 확인 시트는 손잡이, 제목과 닫기, 파일명, 가로형 미리보기와 하단의 두 동작 순이었다. 두 시트의 하단은 보이는 화면 아래에 맞았다.
- **데스크톱 캔버스.** 작업면 왼쪽 아래에 배율 도구, 하단 중앙에 편집 도구, 상단에 프로젝트 제목과 파일 조작이 표시됐다. 오른쪽 속성 패널은 너비 332px이고 썸네일과 이름, 닫기 아래에 이미지 설정과 메모 설정이 세로로 배치됐다. 배치 편집은 모드 아이콘, 단위를 포함한 너비와 높이 입력란, 배치 비율 슬라이더와 원본 복원 아이콘으로 구성됐다. 삭제 행은 패널 맨 아래에서 접근한다. 내보내기 패널과 출력 범위 팝업은 14단계에서 검증한다.
- **모바일 캔버스.** 속성 시트의 손잡이 아래에 썸네일, 이미지 이름과 닫기, 같은 너비의 `이미지`와 `메모` 탭이 표시됐다. 이미지 탭은 배치, 표시와 품질, 객체 삭제 순이었다. 메모 탭은 표시 스위치, 부착 방향, 글자 크기와 배경색 견본을 제공했다. 내보내기 시트는 손잡이와 제목, 닫기 아래에 미리보기와 초기화 아이콘, 배율, 형식과 품질, 파일 정보와 저장 버튼을 표시했다. 기본 높이에서 화면에 들어오는 본문 범위는 시트마다 달랐다.

**변경 전 검증.** 운영 빌드, ESLint, 타입 검사, 단위 테스트 77건과 Chromium 브라우저 테스트 78건이 통과했다. 브라우저 테스트는 포트 5173의 운영 미리보기에서 실행했다. 바텀 시트와 출력 범위의 새 검증은 각 절차에서 변경 전 실패를 확인한다.

**내보내기 시트의 변경 전 계측.** 390×844 Chromium에서 1,920×1,080 PNG 한 장을 추가하고 손잡이 이동 입력을 12회씩 전달했다. 세 차례 모두 드래그 중 React 루트 커밋은 0회, 높이 확정까지 포함하면 1회였다. 프레임 간격의 95백분위는 18.5ms, 18.1ms, 27.6ms였다.

390×620의 펼친 시트에서 같은 이미지로 본문 스크롤과 미리보기 핀치를 각각 세 차례 측정했다. 이동 입력 12회 동안 본문 스크롤은 React 루트 커밋 0회, 프레임 간격의 95백분위 18.3~18.7ms였다. 미리보기 핀치는 매번 100%에서 196%로 확대했고 커밋 14회, 95백분위 17.5~31.6ms였다. 계측 구간에는 마지막 입력 뒤 프레임 콜백 세 번이 포함됐다.

#### 13.2 네 바텀 시트의 높이 전환

- **변경 대상.** `shared/ui`의 시트 손잡이와 뷰포트 배치, 이미지 속성의 `inspector.tsx`, 내보내기의 `export-panel.tsx`, 목록의 `filter.tsx`와 `project-import.tsx`를 대조한다. 시트별 상단 조작 영역과 본문, 하단 동작을 확인하고 손잡이 탭, 양옆 드래그, 닫기와 초기 높이 복귀를 연결한다. 데스크톱 필터 팝오버, ZIP 확인 모달, 내보내기 Offcanvas는 기존 동작을 유지한다.
- **코드 검토 기준.** [코드 구조](requirements.md#코드-구조)와 [React 합성과 상태](requirements.md#react-합성과-상태)를 적용한다. 여러 시트에서 같은 이유로 변경되는 높이 조작은 공용 UI 책임이다. 필터 적용, ZIP 복원, 이미지 설정과 내보내기 상태는 해당 기능의 책임이다. 높이에서 계산하는 표시 상태의 중복, 전달 전용 Props, 불필요한 Effect와 기존 뷰포트 구독의 중복을 확인한다. 브라우저 구독과 진행 중 전환의 정리, React Aria의 대화상자 조작과 포커스 복귀도 확인한다.
- **통과 조건.** 네 시트에서 탭으로 기본 높이와 전체 높이를 전환한다. 기본 높이에서 본문의 일반 영역을 위로 스와이프하면 전체 높이가 되며, 입력란과 조작 버튼의 정상 사용을 방해하지 않는다. 펼친 시트는 짧게 내리면 기본 높이가 되고, 닫기 기준을 넘기면 한 번에 닫힌다. 이동 도중 시트 상단이 손가락을 따라가고, 놓은 위치에서 최종 위치까지 연속적으로 전환된다. 기준 미달, 터치 취소와 모션 감소 설정에서도 올바른 높이와 포커스를 확인한다. 열고 닫을 때 보이는 영역 하단에 붙으며, 키보드가 표시되는 동안 시트 아래에 목록이나 작업면이 드러나지 않아야 한다.
- **내부 요소 크기.** 같은 화면 크기에서 기본 높이, 드래그 도중, 전체 높이와 복귀 상태를 각각 대조한다. 손잡이, 머리글, 탭, 입력란, 버튼과 미리보기의 너비와 높이를 유지하며 보이는 본문의 길이만 변경한다. 390×844 시안에서 속성 탭은 약 45px, 너비 입력은 36px, 내보내기 미리보기는 270px, 필터 이름 입력과 주요 버튼은 44px, ZIP 미리보기는 약 190px 높이를 유지했다. 844×390에서는 속성 시트가 전체 높이에서도 오른쪽 360px 너비를 유지했고 내보내기의 미리보기와 설정은 두 열에 표시됐다. 두 화면의 측정값을 비교 자료로 사용하며, 화면 키보드가 표시될 때도 동일한 환경 안에서 높이 상태를 대조한다.
- **TDD 필수.** 현재 서비스에는 전체 높이에서 한 번에 닫히는 전환과 필터 및 ZIP 확인의 높이 조작이 빠져 있다. `mobile-export.test.ts`의 기존 펼침 테스트에 손잡이 옆에서 시작하는 드래그를 추가한다. 전체 높이에서 짧게 내리면 기본 높이에서 멈추고, 충분히 길게 내리면 한 번의 입력으로 시트가 사라지며 열기 버튼으로 포커스가 복귀하는지 검증한다. 별도 입력에서 시트가 움직인 뒤 터치를 취소하고 같은 높이와 직전 본문 스크롤 위치가 복원되는지 확인한다.
- **테스트 입력과 기대값.** 접근 가능한 이름으로 시트와 손잡이를 찾고 실제 크기에서 드래그 좌표를 구한다. Chromium의 기존 CDP 입력으로 여러 지점의 이동과 종료 또는 취소를 재현한다. 이동 중 시트 높이가 양 끝 사이에 드는지와 같은 요소의 크기가 유지되는지 확인한다. 손을 뗀 뒤에는 펼침 상태와 시트 높이가 모두 기대값에 도달할 때까지 기다린다. `inspector.test.ts`에서 입력란과 탭, `project-list.test.ts`의 기존 필터 및 ZIP 시나리오에서 손잡이 탭과 본문 크기 유지, 닫기 후 기존 목록이나 선택한 ZIP 동작을 확인한다. 순수 높이 판정 함수가 필요한 경우에는 그 함수의 반환 상태로 기준 미달, 기준값과 초과를 검증한다.

**변경 전 실패 확인.** 기존 운영 빌드에서는 내보내기 시트 손잡이 왼쪽에서 드래그해도 시트 높이가 변하지 않았다. 필터와 ZIP 확인 시트에서는 높이를 전환하는 손잡이 버튼에 접근할 수 없었다. 이 세 조건을 브라우저 테스트에서 재현했다.

**변경 후 검증.** Chromium에서 내보내기 시트의 손잡이 옆 시작, 짧게 접기, 드래그 취소와 본문 스크롤 위치 복원, 한 번에 닫기와 포커스 복귀를 확인했다. 필터의 적용 전 닫기, ZIP 확인과 목록 카드 시나리오에서 높이 전환과 입력 또는 미리보기 크기 유지도 확인했다. 390×844 필터의 기본 높이 326px, 검색 입력 358×44px, 확인 버튼 174.5×44px가 시안과 일치했다. 844×390에서 펼칠 때 속성 시트가 오른쪽 360px에서 전체 너비로 바뀌던 차이를 재현했다. 수정한 뒤 두 높이의 시트 왼쪽이 484px이고 너비 입력란 크기가 같은 것을 브라우저 테스트로 확인했다.

Android 14 에뮬레이터의 Chrome에서 Gboard 표시 전, 표시 중과 닫은 뒤 필터 시트 하단을 확인했다. 보이는 영역 높이는 773px, 461px, 773px였고 기본 및 전체 높이 모두 시트 하단이 각 화면 하단과 일치했으며 문서 스크롤 좌표는 0이었다.

**펼친 시트의 상단 터치.** [모바일 바텀 시트](requirements.md#모바일-바텀-시트)에 따라 펼친 상태에서 핸들과 좌우 여백을 터치할 때 표시 높이를 유지한다. 공용 시트 구현에서 터치 시작 시의 불필요한 높이 전환을 제거하고, 손을 뗀 뒤의 탭 전환과 드래그 접기, 한 번에 닫기 및 취소 동작을 유지한다.

**변경 전 확인.** 447×916 Chromium 터치 화면에서 펼친 이미지 속성 시트의 상단을 누르고 이동하지 않아도 높이가 916px에서 480px로 줄었다가 916px로 복귀했다. 기본 높이를 측정하는 동안 표시 상태를 잠시 변경했고 그 값을 시작점으로 CSS 전환이 발생했다.

**검증 방법.** 운영 빌드에서 상단 터치 시작부터 손을 떼기 전까지 프레임마다 시트의 상단 위치와 높이를 비교한다. 중앙 핸들과 좌우 여백을 각각 확인하고, 손을 뗀 뒤에는 중앙 탭만 기본 높이로 전환하는지 검증한다. 이미지 속성, 이미지 내보내기, 프로젝트 필터와 ZIP 확인에서 기존 접기, 닫기 및 취소 시나리오를 실행한다.

**검증 완료.** 447×916 Chromium 터치 화면에서 네 시트의 중앙 핸들, 왼쪽 여백과 오른쪽 여백을 각각 눌렀다. 접촉 중 각 입력의 15개 프레임에서 시트 상단과 높이의 변화는 모두 0px였다. 중앙 핸들은 손을 뗀 뒤 기본 높이로 전환했다. 프로젝트 필터의 닫기 기준보다 8px 덜 내리면 접혔고, 8px 더 내리면 닫혔다.

Chromium, Firefox와 Playwright WebKit에서 표시하지 않는 가상 요소의 계산 높이와 실제 기본 높이가 세 화면 크기에서 일치했다. ESLint, 타입 검사, 운영 빌드, 단위 테스트 77건과 Chromium 브라우저 테스트 81건이 통과했다. 일반 내보내기 미리보기 배율을 검증하는 시나리오 2건은 기존 검토 범위에 따라 제외했다.

#### 13.3 시트 본문, 캔버스와 미리보기 조작

- **13.2 이후 변경 대상.** 속성과 내보내기 시트 본문, 내보내기 미리보기, 편집기의 시점 도구를 대조한다. 기본 높이에서는 본문 스크롤을 제한한다. 펼친 상태에서 본문이 넘치면 본문만 스크롤한다. 내보내기에서 미리보기 밖의 세로 스와이프와 미리보기 안의 한 손가락 이동, 두 손가락 핀치를 높이별로 구분한다. 필터 및 ZIP 확인의 본문과 하단 동작도 같은 높이 기준으로 검증한다.
- **모바일 캔버스 도구 표시.** 최신 HTML 시안은 속성 시트가 기본 높이 또는 전체 높이로 표시되는 동안 `전체 보기`를 포함한 하단 캔버스 도구를 숨긴다. 시트가 닫히면 하단 도구를 다시 표시한다. [모바일 편집기 구성](elements.md#편집기-1)의 기본 높이 시트 머리글 배치에는 [HTML 시안 적용 기준](requirements.md#html-시안-적용-기준)을 우선 적용한다. 두 높이에서 하단 도구의 화면 표시와 키보드 접근이 제한되고, 상단의 파일 메뉴는 유지되는지 확인한다.
- **코드 검토 기준.** [HTML 시안 적용 기준](requirements.md#html-시안-적용-기준)과 [코드 구조](requirements.md#코드-구조)를 적용한다. 조작이 시작된 요소와 시트 상태로 입력 대상을 구분하는지, 진행 중 경계를 지나도 조작 대상이 유지되는지 확인한다. HTML의 이벤트 전파 차단을 서비스 코드에 적용하지 않는다. 높이의 파생값과 미리보기의 시점 상태를 각 책임에서 관리하고 상위 화면의 상태 복제, 연속 입력마다 발생하는 동기 레이아웃 조회, 조작과 무관한 컴포넌트의 재렌더링을 확인한다.
- **통과 조건.** 기본 높이에서는 본문과 미리보기 상태가 유지되고 허용된 본문 스와이프로 시트가 펼쳐진다. 펼친 상태에서 본문을 스크롤하면 미리보기, 배율 슬라이더와 설정이 같은 거리만큼 이동하며 미리보기 내부의 위치와 배율이 유지된다. 미리보기에서 시작한 이동과 핀치는 시트의 스크롤 위치를 변경하지 않는다. 짧은 화면과 가로 화면에서도 키보드와 터치로 마지막 설정 및 주 동작에 접근할 수 있어야 한다. 내보내기 전후의 캔버스 시점과 선택을 확인하고, 같은 설정에서 미리보기 조작 전후의 저장 파일을 비교한다.
- **TDD 필수.** `mobile-export.test.ts`의 기존 입력 분리와 PNG 비교 테스트를 확장한다. 390×844에서 기본 높이의 미리보기 안에 한 손가락 이동과 두 손가락 핀치를 차례로 입력한다. 시트 높이, 본문 스크롤, 합성 이미지 위치와 배율을 각각 확인한다. 미리보기 밖의 스와이프로 펼친 뒤 같은 조작을 반복하고 미리보기만 변경되는지 확인한다. 본문이 넘치는 별도 뷰포트에서는 미리보기와 슬라이더가 같은 거리만큼 이동하는지 확인한다. 조작 전후 파일 치수와 PNG 바이트 비교는 유지한다.
- **도구 회귀 테스트.** `inspector.test.ts`에서 데스크톱 열린 패널의 `전체 보기` 검증을 유지한다. 모바일은 시트의 기본 높이와 전체 높이에서 `전체 보기`가 화면과 키보드 순회에서 제외되는지, 같은 상태에서 파일 메뉴가 열리는지 확인한다. 시트를 닫으면 `전체 보기`를 다시 실행하고 화면 밖에 있던 이미지가 표시되는지 확인한다. 기존 모바일 테스트의 머리글 버튼 전제는 최신 시안에 맞춰 갱신한다.

**변경 전 실패 확인.** 기본 높이의 내보내기 미리보기에서 한 손가락으로 이동하자 표시 이미지 좌표가 오른쪽으로 36px, 위로 42px 이동했다. 미리보기 시점이 고정되는 조건에서 브라우저 테스트가 실패했다.

**변경 후 검증.** 390×844의 기본 높이에서 미리보기 이동과 핀치로 시트 높이, 본문 스크롤, 이미지 위치와 배율이 바뀌지 않았다. 일반 본문에서 위로 스와이프하면 시트가 펼쳐졌다. 펼친 시트에서 미리보기 이동이 본문과의 경계를 지나도 미리보기만 이동했다. 본문이 넘치는 390×540에서도 핀치 후 본문 위치, 출력 치수와 예상 용량이 유지됐고 동일한 PNG를 저장했다. 320×480, 844×390과 853×308에서는 본문 스크롤 시 미리보기와 배율 조작이 같은 거리만큼 이동했다.

속성 시트의 기본 및 전체 높이에서 `전체 보기`를 화면과 키보드 순회에서 제외했고, 상단 파일 메뉴에서 편집용 ZIP을 저장했다. 기본 높이에서는 캔버스 이동과 핀치가 적용되지 않았다. 시트를 비활성화한 뒤 이미지를 화면 밖으로 이동하고 `전체 보기`로 다시 표시했다. 필터, 속성 및 ZIP 확인에서도 본문 터치 스와이프로 펼침을 확인했다. ZIP 확인의 미리보기에서도 본문 스와이프를 시작할 수 있다. 브라우저 테스트는 미리보기에서 시작한 스와이프와 ZIP 복원을 함께 검증한다.

#### 13.4 객체 삭제의 속성 버튼과 데스크톱 키보드

- **변경 대상.** 편집 기능의 명령과 `project-editor-provider.tsx`의 저장 연결, `inspector.tsx`의 삭제 행과 데스크톱 작업면의 키보드 진입을 확인한다. 속성 시트 합성 변경은 13.2 이후에 반영한다. 삭제 저장 명령과 연결 메모 정리의 확인은 시트 높이 전환과 독립적으로 진행할 수 있다.
- **코드 검토 기준.** [모듈과 의존성](requirements.md#모듈과-의존성), [React 합성과 상태](requirements.md#react-합성과-상태)를 적용한다. 버튼과 키보드가 동일한 삭제 동작을 사용하고 삭제 진행, 실패와 프로젝트 갱신은 편집 기능과 저장 조립부에서 책임을 구분한다. 공용 아이콘 버튼에는 표현과 사용자 조작에 필요한 값만 전달한다. 기존 저장 명령에서 프로젝트 일치 여부, 연결된 메모와 변경분, 다른 배치가 참조하는 원본 이미지의 보존 조건을 확인한다.
- **통과 조건.** 데스크톱 버튼, 캔버스의 `Delete`와 모바일 `이미지` 탭 버튼이 선택한 객체와 연결 메모만 삭제한다. 입력란과 메모 편집기의 `Delete`는 텍스트 편집을 유지한다. 선택이 없거나 다른 대화상자에 포커스가 있을 때 객체를 삭제하지 않는다. 성공 시 선택과 속성 패널이 정리되고 작업면으로 포커스가 복귀한다. 저장 실패 뒤에는 대상이 계속 표시되며 재시도할 수 있어야 한다. 연속 조작이나 다른 탭의 변경으로 다른 객체가 삭제되지 않는지 확인한다. 새로고침, 목록 미리보기, 내보낸 이미지와 편집용 ZIP에서도 삭제한 객체가 제외되는지 확인한다.
- **TDD 필수.** `inspector.test.ts`에서 서로 구별되는 이미지 두 장과 메모를 기존 업로드 헬퍼로 준비한다. 데스크톱의 속성 버튼과 캔버스 `Delete`, 모바일의 이미지 탭 버튼을 독립된 프로젝트에서 실행한다. 삭제 직후와 다시 조회한 화면에서 대상과 연결 메모만 사라졌는지, 다른 이미지를 계속 조작할 수 있는지 확인한다. 이전 속성 버튼이 사라진 뒤 작업면에 포커스가 있는지도 검증한다. 제목이나 메모의 텍스트에 커서를 두고 `Delete`를 눌러 글자와 객체의 변화를 각각 확인한다.
- **저장 실패와 복구 테스트.** `project-list.test.ts`에서 사용하는 실제 IndexedDB 트랜잭션 중단 방식으로 삭제 한 건을 실패시킨다. 대상 프로젝트의 배치 삭제 요청까지 진행된 트랜잭션만 중단한다. 오류 표시와 대상의 유지, 독립 탭의 재조회에서 이미지와 메모의 보존, 재시도 후 삭제 반영을 검증한다. 새로고침과 편집용 ZIP 복원 결과를 중심으로 저장 확인을 구성한다. 기존 단일 트랜잭션의 저장 형식과 원본 보존 규칙은 유지한다.

**변경 전 실패 확인.** 데스크톱과 모바일 속성에 삭제 버튼이 없었고, 데스크톱 작업면의 `Delete`를 눌러도 선택과 패널이 유지됐다. 관련 브라우저 테스트 네 건에서 실패를 확인했다. 선택이 없거나 제목과 메모를 편집할 때의 `Delete` 검증은 변경 전에도 통과했다.

**저장 결과 확인.** 1,440×900 Chromium에서 이미지 두 장 중 하나를 속성 버튼으로 삭제했다. 내보내기 미리보기, 내려받은 PNG와 목록 카드에서 남은 이미지의 픽셀을 확인했다. 편집용 ZIP에는 남은 이미지와 그 이미지의 배치만 포함됐고, ZIP 확인 화면에서도 같은 미리보기를 확인한 뒤 프로젝트를 복원했다.

**삭제 직후 화면 확인.** 모바일에서 선택된 두 번째 이미지를 삭제하자 저장에서는 없어졌지만 별도 Konva 레이어에 픽셀이 남았다. 선택 표시를 위해 옮긴 객체는 원래 그룹이 제거된 뒤에도 남아 있었다. 원래 그룹이 제거된 객체를 레이어 재배치 전에 해제한 뒤 삭제 브라우저 테스트 다섯 건이 통과했다. 모바일에서 삭제 직후와 새로고침 뒤의 화면 및 남은 이미지의 메모를 확인했다. 트랜잭션 중단 시에는 다른 탭에서도 삭제 대상 이미지와 메모를 유지했고, 같은 삭제 버튼으로 재시도했다.

**데스크톱 삭제 행 위치 갱신.** [이미지 속성 패널 요구사항](requirements.md#ui)과 HTML 시안에 따라 `객체 삭제`를 이미지와 메모 설정 뒤, 스크롤 영역의 마지막에 배치한다. 기존 삭제 명령을 사용하고 삭제 처리 중에는 버튼을 비활성화한다. 모바일에서는 `이미지` 탭 하단에 표시한다.

**검증 방법.** 일반 높이와 낮은 데스크톱 창에서 메모 설정 뒤에 삭제 행이 표시되는지 확인한다. 낮은 창에서는 본문을 스크롤해 버튼에 접근하고, 키보드로는 메모 설정 다음에 포커스가 이동해야 한다. 데스크톱 버튼과 `Delete` 키, 모바일 이미지 탭의 기존 삭제 시나리오에서 선택한 객체가 사라지고 작업면으로 포커스가 복귀하는지 확인한다.

**검증 완료.** Chromium, Firefox와 Playwright WebKit에서 1,440×900 및 1,100×520 화면을 확인했다. 데스크톱 삭제 행은 메모 설정 뒤에 표시됐다. 낮은 창에서는 본문을 스크롤해 버튼에 접근했다. 키보드로 메모 배경색에 포커스를 둔 뒤 Tab을 누르자 삭제 버튼으로 이동했다. 터치 화면에서는 삭제 행이 `이미지` 탭에서만 표시됐고, 삭제 후 작업면으로 포커스가 복귀했다. ESLint, 타입 검사, 운영 빌드, 단위 테스트 77건과 삭제 및 속성 패널 브라우저 테스트 12건이 통과했다.

#### 13.5 회귀 검사와 응답성 확인

- **브라우저 확인.** 기존 `inspector.test.ts`, `mobile-export.test.ts`, `project-list.test.ts`의 사용자 시나리오에 13.2~13.4의 조건을 연결한다. 특히 기본 높이부터 본문 스크롤 또는 미리보기 조작을 가정하던 검사는 펼침을 포함한 절차로 갱신한다. 필터의 적용 전 닫기, ZIP 가져오기 취소와 실패 후 복원, 속성 파일 메뉴, 메모 입력, 내보내기 포커스와 파일 저장도 확인한다. 화면은 사용자에게 제공하는 역할과 레이블로 조작하고, 저장 실패는 기존 외부 연결 조건에서 재현한다.
- **실행 순서.** 13.2~13.4의 테스트를 기존 TypeScript `node:test`와 Playwright 파일에서 먼저 실행한다. 5173의 변경 전 운영 미리보기에서 `--test-name-pattern`으로 대상 테스트를 지정하고, 요구 동작의 검증문에서 실패하는지 확인한다. 구현 후 같은 테스트와 기존 브라우저 검사를 실행한다. 좌표는 접근 가능한 요소에서 구하고 고정 대기 대신 상태, 좌표 또는 저장 결과를 기다린다. 터치 CDP 시나리오는 Chromium에서 실행하고, 다른 브라우저에서는 키보드와 일반 포인터 경로를 검증한다.
- **TDD 판정.** 이 절차는 통합 회귀 확인과 계측이다. 렌더링 및 프레임 측정은 시나리오별 변경 전후 비교에 사용한다.
- **성능 비교.** [UI 조작의 응답성과 렌더링](requirements.md#ui-조작의-응답성과-렌더링)과 [정량 개선 기록](requirements.md#정량-개선-기록)을 적용한다. 같은 기기, 화면 크기, 프로젝트와 입력 횟수에서 변경 전후의 시트 드래그, 높이 확정, 본문 스크롤과 미리보기 핀치를 반복한다. 프레임 지연과 시트, 설정 본문, 미리보기와 목록 카드의 렌더링 횟수를 각각 기록한다. 조작 중 위치 건너뜀이나 조작과 무관한 컴포넌트의 렌더링 증가가 없어야 한다.
- **완료 조건.** Chromium, Firefox와 WebKit에서 지원하는 시나리오를 확인한다. 모바일 화면 키보드의 시트 하단과 포커스는 실제 모바일 브라우저에서 별도로 확인한다. ESLint, 타입 검사, 기존 단위 및 브라우저 테스트와 운영 빌드 결과를 기록한다.

**응답성 측정.** 13.1과 같은 Chromium 화면, 이미지와 입력에서 세 차례 반복했다. 390×844 내보내기 시트의 드래그 도중 React 루트 커밋은 0회였고 높이 확정 시 1회였다. 프레임 간격의 95백분위는 16.7~26.1ms였다. 390×620에서 펼친 본문을 스크롤할 때 커밋은 0회였고 95백분위는 17.7~18.3ms였다.

100%에서 196%로 확대한 핀치는 루트 커밋 14회와 95백분위 18.0~33.3ms를 기록했다. 컴포넌트 관측을 별도로 실행한 세 차례에는 미리보기의 커밋 12회를 확인했고 캔버스와 설정 본문의 추가 커밋은 관측되지 않았다.

390×620 필터의 상단을 12회씩 이동한 첫 계측에서 드래그 중 루트 커밋이 11~12회였다. 앵커 위치 재계산이 필요한 데스크톱에는 팝오버를 유지하고 모바일에는 공용 시트 모달을 적용했다. 같은 조작을 세 차례 반복한 결과 드래그 중 루트 커밋은 0회였고 높이 확정까지 포함하면 2회였다. 세 차례 모두 목록 카드의 추가 커밋은 관측되지 않았다. 프레임 간격은 브라우저의 콜백 시각을 기준으로 집계했다.

**통합 회귀 검증.** 운영 빌드, ESLint, 타입 검사, 단위 테스트 77건과 Chromium 브라우저 테스트 83건이 통과했다. Firefox와 WebKit에서는 모바일 필터를 펼친 뒤 입력, 접기, Escape 닫기와 진입 버튼 포커스 복귀를 확인했다. Android 14 에뮬레이터의 화면 키보드 확인은 13.2와 15에 기록했다.

### 14. 데스크톱 출력 범위 팝업의 아이콘 조작

머리글 오른쪽에는 `취소`와 `적용` 아이콘을 배치하고, 범위 재설정은 미리보기 오른쪽 위 아이콘에서 실행한다. 구성 기준은 [데스크톱 출력 범위 조절 UI](requirements.md#데스크톱-출력-범위-조절-ui)와 [내보내기 Offcanvas](elements.md#내보내기-offcanvas와-출력-범위-조절)다.

- **시안과 서비스 비교.** 1,440×900 시안에서 Offcanvas는 오른쪽 400px, 출력 범위 팝업은 중앙 720×450px이었다. 제목 오른쪽의 X는 투명한 배경, 체크는 `#EE5165` 배경과 짙은 아이콘이다. 두 버튼 모두 36×36px이며, 미리보기 오른쪽 위의 밝은 38×38px 재설정 아이콘은 처음부터 표시됐다. 미리보기에는 출력 범위 선과 여덟 조절점이 있고, 배율 조작은 미리보기 아래에 배치됐다. 현재 서비스의 팝업은 제목 옆의 범위 재설정과 미리보기의 시점 초기화를 별도로 제공하며 `취소`와 `적용`은 문자 버튼이다.
- **변경 대상과 코드 검토 기준.** `export-range-dialog.tsx`, `export-preview.tsx`, `image-export.tsx`와 해당 스타일에서 팝업과 일반 내보내기 미리보기의 조작을 대조한다. 팝업은 모달과 머리글 조립을, 미리보기는 아이콘 배치와 접근 가능한 이름을, 내보내기 기능은 편집 중인 출력 범위와 적용 및 취소를 담당한다. [코드 구조](requirements.md#코드-구조)와 [React 합성과 상태](requirements.md#react-합성과-상태)에 따라 React Aria 모달과 공용 아이콘 버튼의 활용, 사용자 이벤트에서의 명령 실행, 시점과 범위 상태의 중복 및 무관한 미리보기 재계산을 확인한다.
- **통과 조건.** 팝업에 `범위 재설정` 버튼은 한 개이며, `취소`, `적용`과 함께 접근 가능한 이름으로 조작할 수 있어야 한다. 범위선을 조절한 뒤 재설정하면 기본 출력 영역을 복원하고 미리보기 배율과 시점을 유지한다. 적용하면 파일 출력 치수에 반영하고 취소나 Escape는 진입 전 범위를 유지한다. 최신 시안에서 너비 874px를 726px로 조절해 이 차이를 확인했다. 팝업에서 돌아오면 시작 버튼으로 포커스가 복귀하고, 일반 Offcanvas의 배율과 미리보기 초기화 및 모바일 내보내기는 기존 기능을 유지한다.
- **TDD 필수 범위.** 기존 `export.test.ts`는 편집 후 재설정 버튼이 나타나고 실행 뒤 사라지는 동작과 별도 미리보기 초기화를 검증한다. 같은 테스트에서 새 조작 규칙을 먼저 검증한다. 출력 범위 팝업을 처음 표시할 때 접근 가능한 이름으로 찾은 `범위 재설정`이 한 개이고 미리보기 우측 상단에 있는지 확인한다. 조절점으로 범위를 변경하고 시점을 옮긴 뒤 키보드로 재설정한다. 조절점이 기본 범위로 복귀하고, 직전 배율과 시점 및 이미 적용한 출력 치수가 유지되는지 확인한다. 버튼은 재설정 전후 같은 위치에서 조작할 수 있어야 한다.
- **유지할 검증.** 같은 흐름에서 `취소` 또는 Escape 후 기존 출력 치수, `적용` 후 새 출력 치수와 다운로드 이미지의 크기를 확인한다. 이전 범위 적용값과 편집 중 범위의 차이는 기존 `export-selection.test.ts`로 검증한다. 계산 단위에 새 테스트가 필요한지는 범위 계산 변경 여부에 따라 판단한다. 아이콘 모양, 색상, 확대 화면의 겹침과 조절점 가림은 시안과 실제 브라우저를 대조한다.

**변경 전 실패 확인.** 일반 창과 확대 창의 기존 운영 빌드에서 출력 범위 팝업을 처음 표시했을 때 접근 가능한 `범위 재설정` 버튼이 0개였다. 처음부터 한 개를 제공하는 조건에서 브라우저 테스트 두 건이 실패했다.

**변경 후 검증.** 1,440×900 Chromium에서 `취소`와 `적용`은 각각 36×36px이고, `범위 재설정`은 38×38px이다. 세 아이콘 버튼의 위치는 HTML 시안과 일치했고 `적용` 배경은 `#EE5165`였다. 일반 창과 확대 창에서 재설정 버튼의 위치, 배율과 시점 유지, 적용 전 출력 치수 보존과 포커스 복귀를 확인했다. 확대 창에서 키보드로 조절점을 선택하면 팝업 본문이 스크롤되므로 재설정 버튼의 위치는 미리보기 기준으로 비교했다. Chromium의 기존 내보내기 브라우저 테스트 10건과 Firefox 및 WebKit의 키보드 재설정, 취소와 포커스 복귀 확인을 통과했다.

### 15. 치수 입력과 메모 편집 회귀 검증

13단계의 속성 시트 변경과 객체 삭제가 [편집 조작](requirements.md#편집-조작), [캔버스 화면 이동과 확대](requirements.md#캔버스-화면-이동과-확대) 및 [UI 기본 기준](requirements.md#기본-기준)의 입력과 편집을 보존하는지 검증한다.

- **TDD 판정.** 치수 갱신과 메모 편집의 기존 동작을 보존하는 절차다. `inspector.test.ts`의 치수 직접 입력, 슬라이더 동기화, 늦은 저장과 화면 가장자리 메모 입력 검사를 재실행한다. 입력 포커스 선, 행 배경과 실제 키보드에 따른 화면 위치는 브라우저에서 대조한다.
- **치수 입력.** 값과 단위 바깥의 포커스 선 한 겹과 세로 가운데 정렬을 클릭, 탭, 키보드로 확인한다. [배치 비율과 치수 입력의 동기화](#배치-비율과-치수-입력의-동기화)의 소수 정밀도, 저장 지연과 입력 방향별 검증을 재실행한다. 시안의 표시용 정밀도와 서비스에서 확정한 저장 정밀도를 각각 대조한다.
- **메모 배경색과 편집.** 데스크톱은 배경색 팝오버, 모바일은 속성 시트 안의 색상 선택 화면을 확인한다. 데스크톱 시안에서는 배경색 행 위에 포인터가 있는 동안 배경에 색이 표시된다. 서비스의 통과 기준은 [UI 기본 기준](requirements.md#기본-기준)에 명시된 기본 배경색, 견본과 색상 코드의 유지다. 메모를 화면 가장자리에서 편집해도 페이지와 작업면의 스크롤 좌표가 유지되어야 한다. 모바일 키보드가 커서를 가릴 때만 캔버스의 표시 위치가 일시적으로 바뀌고, 키보드를 닫으면 키보드가 표시되기 직전의 화면 위치와 배율로 복귀하는지 확인한다.
- **코드와 검증 범위.** [코드 구조](requirements.md#코드-구조)에 따라 입력, 메모 상태, 화면 배치와 브라우저 관찰의 책임을 대조한다. 같은 값을 여러 상태에 복제하는지 확인하고, 기존 편집 모델과 입력을 사용하는 브라우저 시나리오를 우선 실행한다. 실제 모바일 키보드의 검증과 브라우저 에뮬레이션의 검증 결과를 각각 기록한다.

**변경 전 검증.** Chromium에서 치수 연동, 늦은 저장과 모바일 메모 입력 브라우저 테스트 5건이 통과했다. Android 14 에뮬레이터의 Chrome과 Gboard에서 이미지 너비 필드에 포커스했다. 보이는 화면 높이는 773px에서 457px로 바뀌었고 시트 하단은 두 높이 모두 화면 하단과 일치했다.

포커스 선은 필드 전체의 바깥 한 겹이었고 값과 단위의 세로 중심이 일치했다. 기본 높이에서 키보드가 표시되자 너비 입력의 세로 중심은 471px로 내려가 키보드에 가렸다. 전체 높이에서는 입력이 키보드 위에 유지됐다.

**변경 후 검증.** 같은 Android 에뮬레이터에서 키보드가 표시된 상태로 화면 하단과 시트 하단은 모두 457px였다. 기본 높이에서 너비 입력란의 하단은 441px였고, 값과 단위 및 테두리 영역의 세로 중심은 각각 423px로 일치했다. 전체 높이에서도 포커스를 유지했고 문서 스크롤 좌표는 0이었다. 각 상태의 좌표는 조건을 충족한 프레임을 연속 다섯 번 확인한 뒤 기록했다.

## 변경된 요구사항 우선 적용

이 절부터 [배포 전 필수 확인](#배포-전-필수-확인)의 실행 결과까지는 이전 요구사항을 대상으로 작성된 계획과 검증 기록이다. 같은 동작에 대한 착수 기준은 [갱신된 UI 요구사항 실행 계획](#갱신된-ui-요구사항-실행-계획)을 적용한다.

아래 절차를 남은 화면 통합과 배포 전 확인보다 먼저 진행한다. 이후 절차에도 같은 검증 기준을 적용한다. 모바일 화면은 브라우저 개발자 도구에서 화면 크기별로 확인한다. 모바일 에뮬레이터, 실기기, 터치 입력 및 시스템 키보드 검증은 [백로그](requirements.md#백로그)에서 관리한다.

[이미지 배치](requirements.md#이미지-배치), [메모 부착](requirements.md#이미지에-붙이는-메모), 당시 기기별 UI 요구사항, [편집 조작](requirements.md#편집-조작), [사용 환경](requirements.md#사용-환경), [이미지 파일로 저장](requirements.md#이미지-파일로-저장)과 [편집용 파일로 저장](requirements.md#편집용-파일로-저장)을 적용한다. 아래 기존 절차의 실행 기록은 이전 동작의 증거로 사용한다. 객체별 선택, 원본 크기 상한, 독립적인 메모 너비와 높이, 한 번 눌러 편집하는 방식의 검증은 새 절차로 대체한다.

### 객체 선택 시 이미지 속성 중복과 스크롤 방지

[편집 조작](requirements.md#편집-조작)의 선택 항목 표시와 스크롤 유지 기준을 적용한다. 착수 전에 요구사항 전체와 FSD 파일 배치 및 기존 React Aria 공용 컴포넌트의 재사용 여부를 확인한다.

1. `apps/canvas/src/widgets/editor-canvas/ui/inspector.tsx`와 `canvas-stage.tsx`, `apps/canvas/src/features/edit-project/ui/image-name.tsx`에서 객체 선택에 따른 표시 갱신과 이름 편집의 포커스 이동을 확인한다. 선택할 때마다 현재 객체의 속성이 어떻게 바뀌는지 확인하고, 패널의 항목 수와 높이, 문서 및 패널의 스크롤 위치를 비교한다. 중복 항목이 생기는 시점과 스크롤이 이동하는 시점을 기록한다.
2. TypeScript 브라우저 회귀 검증에서는 같은 객체를 여러 번 선택하고, 파일명이 같은 별도 객체와 다른 이름의 객체를 번갈아 선택한다. 각 선택에서 썸네일과 이름, 이름 수정 버튼이 한 세트인지 확인한다. 빈 곳을 눌러 선택을 해제한 뒤 다시 선택해도 항목이 누적되지 않아야 한다. 데스크톱과 모바일 화면 크기에서 패널이 열린 동안 선택으로 인한 스크롤 이동이 없어야 한다. 저장 후에는 새 이름, 취소 후에는 기존 이름이 표시되는지 확인한다. 두 경우 모두 키보드 포커스가 돌아오는 위치를 확인한다. 같은 재현 조건에서 실패를 확인할 수 있으면 수정에 앞서 회귀 테스트를 작성한다.

원본을 배치할 때 원본 ID를 배치 ID로도 사용한다. 속성 패널은 같은 부모 아래의 썸네일과 이름 영역 및 크기 영역에 두 ID를 그대로 React 키로 사용했다. Chromium에서 한 객체의 선택 해제와 재선택을 여덟 번 반복하자 이름 영역이 두 개에서 아홉 개로 늘었다. 각 영역의 키에 역할을 붙여 구분하고 원본 또는 배치가 바뀔 때 해당 편집 상태를 갱신하는 기준을 유지했다. 기존 속성 패널과 이름 수정 컴포넌트를 재사용했다.

크기 조절 브라우저 테스트에 선택 해제 시 이름 수정 버튼 0개, 재선택 시 1개와 문서 및 패널의 스크롤 위치 비교를 추가했다. 변경 전에는 첫 재선택에서 버튼이 2개로 늘어 실패했다. 변경 뒤 데스크톱 회귀 테스트가 통과했고, 390×844 Chromium에서 패널을 열고 선택 해제와 재선택을 다섯 번 반복할 때 버튼은 0개와 1개를 오갔다. 문서와 패널의 스크롤 위치는 모두 0을 유지했다. 원래 화면에서 페이지가 밀린 시점은 다시 관찰하지 못했다.

Chromium 운영 빌드에서 같은 파일명의 너비 320px와 250px 객체, 다른 이름의 180px 객체를 번갈아 선택했다. 선택 여섯 번 모두 대상 너비가 정확히 표시됐고 썸네일과 이름 수정 버튼은 각각 하나였다. 320px 객체의 이름 수정을 취소하자 기존 이름이 남았고, 다시 수정해 저장하자 그 객체의 이름만 바뀌었다. 저장과 취소 뒤 포커스는 이름 수정 버튼으로 돌아왔다. 문서와 패널의 스크롤 위치는 모두 0이었다. 이 객체 전환과 포커스 검사는 운영 빌드에서 별도로 실행했다.

코드 검토에서는 동일한 부모 아래에 있는 네 속성 영역의 키를 비교했다. 이름, 크기, 메모와 JPG 품질은 서로 다른 편집 상태를 관리하므로 각 영역의 갱신 기준을 유지했다. 키를 조합하는 동작은 각 표시 요소에 짧게 적을 수 있어 별도 공용 모듈을 추가하지 않았다.

### 캔버스 포커스 표시

객체 바깥의 선택 테두리와 이미지 및 메모 사이의 구분선은 [이미지 배치](requirements.md#이미지-배치)의 표시 규칙을 따른다. `canvas-asset.tsx`에서 제거한 두 선과 기존 테두리 드래그 동작을 복원한다. 빈 캔버스를 누르면 객체의 선택 표시가 사라지고 작업 영역 둘레에 새 선이 생기지 않는지 확인한다. 이미지나 메모를 누르면 작업 영역 둘레에는 선이 생기지 않고 해당 객체의 테두리와 구분선이 표시되는지 확인한다.

당시 기기별 UI의 포커스 기준을 적용한다. `apps/canvas/src/widgets/editor-canvas/ui/editor.css`에서 포커스 표시를 관리하고, `canvas-stage.tsx`의 키보드 진입과 포인터 입력 처리를 유지한다. 별도 UI 컴포넌트가 필요하지 않으므로 기존 캔버스 작업 영역과 공용 포커스 색상을 사용한다.

Chromium 운영 빌드에서 1,440×900 화면의 빈 캔버스와 이미지를 클릭하고, 390×844 터치 설정에서 두 곳을 각각 탭했다. 모두 캔버스에 포커스가 유지됐고 계산된 테두리 스타일은 `none`이었다. 데스크톱에서 Tab으로 캔버스에 진입하면 실선이 적용됐다. 단위 TDD 대신 브라우저에서 입력 방식별로 검증했다.

객체의 선택 테두리와 이미지 및 메모 사이의 구분선을 복원했다. Chromium 운영 빌드의 1,440×900 마우스 입력과 390×844 터치 설정에서 이미지와 메모를 각각 선택했을 때 두 선이 그려졌다. 빈 곳을 누르면 두 선이 사라졌다. 두 화면에서 클릭과 탭 후 작업 영역의 포커스 선과 네 변의 테두리 스타일은 모두 `none`이었다. 운영 빌드와 크기 조절 브라우저 회귀 테스트도 통과했다.

Tab으로 캔버스에 들어간 뒤 같은 작업 영역을 클릭하면 Chromium이 `:focus-visible` 상태를 유지해 작업 영역 둘레를 붉게 그렸다. 작업 영역에서 포인터 입력을 받으면 실선을 숨기고 해당 영역을 벗어나면 그 입력 상태를 지운다. 수정한 운영 빌드에서 마우스 클릭과 390×844 화면의 탭 모두 테두리가 사라졌고, Tab으로 다시 들어가면 실선이 돌아왔다. 크기 조절 브라우저 회귀 테스트도 통과했다.

### 메모 편집, 크기 조절 종료와 패널 표시 확인

[이미지 배치](requirements.md#이미지-배치)와 [편집 조작](requirements.md#편집-조작)의 변경 사항을 적용한다. 단계마다 착수 전에 요구사항 전체를 읽고 FSD에 따른 파일 배치와 기존 React Aria 공용 컴포넌트의 재사용 여부를 확인한다.

1. 메모 표시에 공통 레이아웃을 유지하고 본문 편집 상태와 포커스를 구분한다. `apps/canvas/src/features/edit-project/ui/memo-field.tsx`와 `memo-field.css`에서 읽기와 입력 상태의 차이를 확인한다. 데스크톱에서 화면 가장자리의 메모를 한 번 클릭한 뒤 더블클릭한다. 표시 위치와 치수, 배경, 글자, 여백, 페이지 스크롤과 캔버스 시점을 비교한다. 모바일 브라우저 뷰포트에서는 배치와 가림을 확인한다. 화면과 포커스가 검사 대상이므로 별도 단위 TDD를 하지 않는다.
2. 조절점은 드래그를 시작한 포인터의 정상 종료와 취소를 구분한다. `apps/canvas/src/widgets/editor-canvas/ui/resize-handle.tsx`의 입력 처리와 `apps/canvas/src/widgets/editor-canvas/model/resize-edge.ts`의 치수 계산을 살핀다. TypeScript 브라우저 회귀 테스트에서 이미지의 꼭짓점과 변 가운데, 메모 바깥 변 조절점을 각각 끌고 조절점 밖에서 놓는다. 놓기 직전의 치수가 화면에 남고 프로젝트를 다시 열어도 유지되는지 확인한다. 취소된 드래그는 새 치수로 저장되지 않는지 확인한다. 정상 종료와 취소의 회귀를 재현할 수 있으므로 이 단계에 TDD를 적용한다.
3. 패널과 캔버스를 계속 표시하면서 변경된 값과 최신 미리보기를 반영한다. `apps/canvas/src/widgets/editor-canvas/ui/inspector.tsx`와 `editor.tsx`, `apps/canvas/src/features/export-image/ui/image-export.tsx` 및 `apps/canvas/src/features/export-image/model/use-preview.ts`를 확인한다. 이름, 너비, 비율 유지, 자르기, 메모 표시와 부착 방향, 적용 가능한 JPG 품질을 바꾼다. 데스크톱과 모바일 뷰포트에서 조작 중과 확정 직후 및 저장과 미리보기 갱신을 기다리는 동안 프레임을 비교한다. 열려 있던 패널이나 캔버스가 비는 프레임, 이전 값으로 잠시 돌아가는 프레임이 없어야 한다. 화면 연속성이 기준이므로 별도 단위 TDD를 하지 않는다. 내보내기 조절점 사용 중 시점 유지와 편집 문서 변경 후 범위 및 배율 초기화도 [기존 절차](#속성-패널-표시-유지와-내보내기-초기화)에 따라 확인한다.

4. 이미지 속성의 공용 숫자 입력으로 메모 글자 크기를 변경한다. 기존 메모 저장 레코드와 ZIP 명세에 선택 필드를 두고, 값이 없는 객체에는 16px을 적용한다. 편집 캔버스, 입력란, 합성 레이아웃과 출력이 같은 값을 사용하는지 확인한다. 두 객체의 설정을 다르게 저장한 뒤 재진입과 ZIP 복원에서 값이 객체별로 유지되는지 확인한다.

Chromium 운영 빌드에서 새 객체의 메모 글자 크기 16px을 확인했다. 36px로 설정하자 편집 입력란과 저장한 SVG에 36px이 반영됐다. ZIP을 새 프로젝트로 열고 새로고침한 뒤에도 36px이 유지됐고, 추가한 두 번째 객체는 16px을 사용했다. 8px과 57px을 입력하면 각각 12px과 48px로 조정됐다.

메모 입력란은 캔버스 본문의 안쪽 영역과 배율을 사용한다. Chromium 1,440×900의 80% 배율에서 더블클릭한 뒤 입력 포커스와 스크롤 좌표 (0, 0)를 확인했다. 본문을 입력하고 프로젝트를 다시 열었을 때 저장한 문구를 확인했다. 390×844 Chromium에서 전체 보기 후 같은 메모를 더블클릭해 입력란이 열리는 것을 확인했다. 페이지 스크롤 좌표는 (0, 0)이었고 문서 너비는 390px이었다. 이 검사는 데스크톱 마우스를 사용했다.

Chromium에서 이미지 변과 꼭짓점, 메모 아래 변의 조절점을 대각선으로 끌어 정사각형 밖에서 놓았다. 세 경우 모두 드래그 중 표시된 크기가 놓은 뒤에도 유지됐다. 꼭짓점과 메모 크기는 새로고침해서도 확인했다. 메모의 바깥쪽 길이는 이미지 하단부터 선택선까지의 화면 좌표로 비교했으며 변경 전 79px, 변경 직후와 새로고침 뒤 각각 130px이었다. 이미지 변을 끄는 중에 브라우저에서 `pointercancel`을 전달하자 변경 중이던 크기를 버리고 직전 크기로 돌아갔다. 이 입력 조건에서는 조절점 밖에서 놓을 때 크기가 풀리는 현상이 재현되지 않았다. TypeScript 회귀 테스트는 이 세 조절점과 취소를 Chromium에서 반복 확인한다.

데스크톱 Chromium 속성 패널에서 이름, 너비, 비율 유지, 자르기, 메모 표시, 부착 방향과 JPG 품질을 바꿨다. 390×844에서는 너비, 비율 유지, 메모 표시, 부착 방향과 JPG 품질을 바꿨다. 각각 42개와 32개 프레임에서 속성 패널, 썸네일과 캔버스 이미지가 사라지지 않았다. 같은 두 화면의 내보내기 패널에서 PNG를 JPG로 바꾼 뒤 전체 품질을 연속 변경했다. 각 화면에서 확인한 42개 프레임 모두 패널과 캔버스 요소 및 미리보기 이미지가 유지됐다. 이 검사는 표시 여부를 확인했으며 모든 프레임의 치수 또는 픽셀 일치와 내보내기 범위 조절 중 시점 유지까지 판정하지 않았다.

1,440×900 Firefox와 WebKit의 일반 브라우징 프로필에서도 메모를 더블클릭한 뒤 페이지 스크롤 좌표 (0, 0)을 확인했다. 이미지 오른쪽 변의 조절점을 대각선으로 끌어 정사각형 밖에서 놓았고 너비 320px이 400px로 바뀌었다. 두 엔진 모두 새로고침 뒤 400px을 표시했다.

두 엔진에서 내보내기 미리보기를 150%로 확대하고 가로로 32px 이동했다. 위쪽 테두리의 조절점이 없는 곳을 끌었을 때 시점과 출력 치수가 유지됐다. 위쪽 조절점을 대각선으로 끌어 놓았을 때는 출력 치수만 464×436px에서 464×410px로 바뀌었다. 두 드래그 뒤의 미리보기 위치는 모두 가로 32px, 세로 0px이었다. 테두리 검증은 브라우저가 포인터 위치에서 실제로 테두리 요소를 선택하는 좌표로 제한했다.

회귀 테스트는 `apps/canvas/tests/browser/resize.test.ts`에 둔다. 프로젝트 생성, PNG 업로드와 조절점 드래그는 실제 편집 화면에서 실행한다. 캔버스 픽셀에서 이미지와 메모의 길이를 읽어 조절점 밖에서 놓기 전후를 비교한다. 취소하면 이전 치수를 유지하고 프로젝트를 다시 열면 마지막으로 확정한 치수를 복원하는지 확인한다. 캔버스 패키지는 기존 잠금 파일에 있는 Playwright 1.64.1과 playwright-core 1.64.1을 개발용으로 사용한다. 운영 번들에는 포함되지 않는다. Chromium을 설치하고 이 앱이 5173 포트에서 실행 중인 상태에서 `pnpm --filter @nwleedev/canvas test:browser`로 실행한다.

이 절의 코드 검토에서 읽기 상태는 Konva의 기본 글꼴을 사용하고 입력란은 같은 값을 CSS에 따로 두는 것을 확인했다. 글꼴, 크기와 줄 높이를 공용 스타일에 정의하고 두 상태에서 사용한다. 안쪽 치수는 기존 메모 좌표 계산을 공유한다. 내보내기는 Worker에서 잘림과 행 길이를 계산하므로 편집기의 CSS와 합치지 않았다. 캔버스 크기 조절은 Konva 노드의 좌표를 사용하고 내보내기는 미리보기 안의 DOM 좌표를 사용한다. 두 처리 모두 드래그 시작과 종료를 기록하지만 좌표와 저장 시점이 달라 하나의 모듈로 통합하지 않았다.

Chromium 운영 빌드에서 80% 배율로 메모를 편집했을 때 입력란의 글꼴은 Arial, 크기와 줄 높이는 각각 12px이었다. 페이지 스크롤 좌표는 (0, 0)이었다. 두 줄을 입력하고 내보내기 미리보기를 연 뒤 프로젝트를 다시 열어 같은 본문을 확인했다. ESLint, 타입 검사, 운영 빌드와 크기 조절 브라우저 테스트가 통과했다.

#### 모바일 메모 입력과 페이지 스크롤

[캔버스 화면 이동과 확대](requirements.md#캔버스-화면-이동과-확대)와 [편집 조작](requirements.md#편집-조작)에 따라 메모를 탭할 때 문서와 캔버스의 스크롤 범위나 표시 위치가 바뀌지 않아야 한다. 390×844 터치 환경에서 오른쪽 가장자리에 걸친 메모를 탭하면 입력이 열리는 프레임의 문서 스크롤 범위가 가로로 46px, 세로로 100px 늘었다. 이어 키보드 없이 캔버스 시점이 가로로 46px 움직였다.

캔버스 바깥으로 이어지는 입력란의 표시와 포커스에 의한 브라우저 스크롤을 확인한다. 모바일 시안처럼 키보드가 화면을 가리는 동안에만 캔버스 표시 위치를 임시로 보정한다. 입력을 열기 전, 열린 직후, 키보드가 보일 때와 닫힌 뒤에 문서 스크롤 범위와 좌표, 캔버스에 그린 이미지의 좌표와 배율, 속성 패널 본문 위치를 각각 비교한다. 화면 포커스와 스크롤 동작은 브라우저로 검증한다. [프런트엔드 개발 가이드](https://nwlee.com/codes/frontend.md)

390×844 모바일 시안에서 메모를 한 번 탭해 포커스를 옮겼을 때 문서 크기와 메모 위치가 같았다. 같은 크기의 서비스에서 오른쪽에 걸친 입력란을 캔버스에서 잘라 표시한 뒤에는 열리는 프레임에도 문서 스크롤 범위가 390×844, 좌표가 (0, 0)이었다. 같은 위치에 메모가 열렸고, 새로 입력한 본문을 다시 열어 확인했다.

키보드를 가정해 보이는 높이를 줄이면 캔버스와 입력란이 함께 움직였다. 높이를 되돌리면 편집 초점을 유지한 채 키보드를 열기 직전 위치로 돌아왔다. 입력 첫 줄이 보이는 높이에서도 입력란 전체를 맞추려고 시점이 이동하는 경우가 남았다. 후속 검증에서는 커서가 보이는 경우, 커서만 가려진 경우와 여러 줄 입력 중 커서가 이동하는 경우를 구분한다. Android Chrome과 iOS Safari의 실제 키보드 동작은 별도로 확인한다.

가장자리 메모를 탭하는 기존 브라우저 시나리오에 문서 스크롤 범위와 캔버스 이미지 위치 비교를 추가했다. 브라우저 테스트 74건, 단위 테스트 76건, ESLint, 타입 검사와 운영 빌드가 통과했다.

#### 모바일 키보드와 메모 커서

[편집 조작](requirements.md#편집-조작)과 모바일 UI 명세에 따라 입력란 일부가 가려져도 커서가 보이면 캔버스를 움직이지 않는다. 커서 줄이 가리면 그 줄을 드러낼 거리만큼 캔버스와 입력란을 함께 세로로 이동한다. 키보드를 닫을 때 편집 초점과 본문을 유지하며 열기 직전 위치로 돌아간다.

기존 브라우저 시나리오에서 첫 줄이 보이는 상태, 다음 줄로 이동해 커서가 가린 상태, 이미 이동한 캔버스에서 커서가 다시 보이는 상태와 키보드를 닫은 뒤를 확인한다. 입력란의 크기, 이미지의 가로 위치와 배율, 페이지의 크기와 스크롤 좌표도 함께 비교한다. 데스크톱과 메모 저장 흐름은 기존 브라우저 검사로 확인한다. [코드 구조](requirements.md#코드-구조) [프런트엔드 개발 가이드](https://nwlee.com/codes/frontend.md)

최신 390×844 모바일 시안에서 첫 줄의 커서가 보일 때 메모의 위치가 고정됐고, 줄을 추가해 커서가 가릴 때 작업 영역이 위로 움직였다. 서비스에서는 첫 줄이 보이는 동안 위치가 같았다. 세 번째 줄로 이동했을 때 Chromium, Firefox와 Playwright WebKit에서 각각 위로 27px, 25px과 28px 이동해 커서 줄의 아래쪽이 키보드를 모의한 높이와 맞았다. Chromium의 320×600과 844×390에서도 같은 조건을 확인했다. 키보드를 닫으면 입력 내용과 초점을 유지하고 원래 시점으로 돌아왔으며 페이지 스크롤 좌표는 (0, 0)이었다. 입력란 너비와 높이, 가로 위치는 유지했다.

커서 줄을 관찰할 때 메모 입력과 같은 글자 크기, 줄 높이와 줄바꿈을 적용한다. 브라우저가 비동기로 전하는 줄 위치를 사용하고, 키보드가 닫히거나 메모가 입력 초점을 잃으면 관찰을 정리한다. 브라우저 테스트 74건과 단위 테스트 76건, ESLint, 타입 검사와 운영 빌드가 통과했다. iOS Safari와 Android Chrome 실기기에서는 화면 키보드 및 한글 조합 입력을 추가 확인한다.

#### 모바일 브라우저의 여러 줄 메모 입력

Android 14 에뮬레이터의 Chrome에서 하단 메모의 화면 키보드를 열고 줄을 추가하자 브라우저의 표시 영역 상단이 312px 내려갔다. 문서 스크롤 좌표는 (0, 0)이었으며 프로젝트 제목과 파일 조작이 표시 영역 위로 벗어났다.

화면 키보드가 열릴 때 브라우저가 페이지의 배치 높이를 키보드 위의 공간에 맞출 수 있게 한다. 기존 커서 보정으로 커서가 가릴 때만 캔버스를 옮기고, 키보드를 닫으면 위치와 배율을 복원한다. 메모를 상단과 하단에 두고 탭, 여러 줄 입력과 키보드 닫기를 확인한다. 목록 검색과 속성 시트에서도 화면 키보드를 열고 닫아 시트가 표시 영역 하단을 따르는지 확인한다. 브라우저 화면과 시스템 키보드 동작을 확인하는 절차이므로 단위 TDD를 적용하지 않는다.

Android Chrome에서 상단 메모의 입력 위치가 유지됐고 하단 메모에서는 키보드에 가린 커서 줄만큼 캔버스가 움직였다. 여러 줄을 입력해도 웹 콘텐츠의 표시 영역 상단은 0px이었고 프로젝트 제목과 파일 조작에 접근할 수 있었다. 키보드를 닫으면 포커스와 입력값을 유지하면서 편집 전 배율과 위치로 돌아왔다. 바텀 시트의 재검증은 [화면 키보드 전환 중 모바일 바텀 시트 하단](#화면-키보드-전환-중-모바일-바텀-시트-하단)에 기록했다.

속성 시트의 그림자를 변경한 뒤 Android 14 에뮬레이터에서 메모를 한 번 탭해 시스템 키보드를 다시 열었다. 커서가 키보드에 가리지 않을 때는 키보드를 열고 닫아도 메모 입력란의 위쪽이 476px에 있었다. 캔버스를 아래로 밀어 입력란이 약 586px에서 시작하게 한 경우에는 키보드가 열리자 458px로 이동했고, 키보드를 닫자 586px로 돌아왔다.

두 조건 모두 포커스가 유지됐고 문서 스크롤 좌표와 표시 영역의 위쪽 위치는 0이었다. 메모 편집과 속성 시트 조작을 검증하는 기존 브라우저 테스트 다섯 건도 통과했다.

#### 모바일 속성 시트가 열린 상태의 메모 편집

화면 키보드가 열려 올라온 속성 시트가 메모 커서를 가리면, 커서가 시트 위에 보일 만큼 캔버스의 표시 위치를 잠시 옮긴다. 가로 화면에서 메모 커서가 시트 옆에 있으면 캔버스의 표시 위치를 유지한다. 키보드를 닫으면 메모에 포커스를 유지하고 키보드를 열기 직전 위치와 배율로 돌아간다. 문서와 시트의 스크롤 위치는 유지한다. [편집 조작](requirements.md#편집-조작) [코드 구조](requirements.md#코드-구조) [프런트엔드 개발 가이드](https://nwlee.com/codes/frontend.md)

Android 14 에뮬레이터의 Chrome과 Gboard에서 속성 시트를 기본 높이로 열어 검증했다. 변경 전에는 키보드가 나타나자 시트 상단이 348px에서 208px로 올라왔고 메모 입력란은 306px에 머물러 커서가 시트 뒤로 가려졌다. 변경 후에는 입력란이 192px로 이동해 첫 줄이 보였다. 입력 후 키보드를 닫자 입력란은 본문과 포커스를 유지한 채 306px로 돌아왔다. 문서와 시트의 스크롤 위치는 모두 0이었다.

같은 에뮬레이터에서 처음부터 커서가 시트 위에 있으면 입력란은 160px에 머물렀다. 844px 너비의 Chromium 가로 화면에서 웹 콘텐츠 높이를 600px에서 410px로 줄였을 때, 시트가 입력란 일부를 덮어도 커서가 시트 옆에 있으면 캔버스의 위치를 유지했다. 커서가 시트와 가로로 겹치면 커서 줄이 시트 위에 보일 만큼 위로 옮겼다. 높이를 되돌리자 입력란은 가로 위치, 크기와 본문을 유지한 채 원래 위치로 돌아왔다.

단위 테스트 76건과 브라우저 테스트 74건, ESLint, 타입 검사와 운영 빌드가 통과했다.

### 편집기 도구와 패널의 시각적 위계 개선

[디자인 사례 조사와 개선](requirements.md#디자인-사례-조사와-개선)과 [편집 화면 사례 조사](references/editor-visual-research.md#다음-편집기-개선에-적용할-조사)를 적용한다. 현재 데스크톱에서는 제목, 편집 도구와 저장 및 배율 도구가 같은 상단에 배치돼 있다. 현재 모바일에서는 하단 한 줄에 편집 및 배율 도구가 있고 별도 줄에 속성과 편집 파일 저장이 놓여 있다.

1. 데스크톱은 프로젝트 제목과 내보내기, 편집 파일 저장을 상단에서 찾을 수 있게 한다. 선택, 이동, 이미지 추가는 캔버스 아래쪽에서 하나의 그룹으로 배치하고 배율 조작과 구별한다. 이미지 속성은 선택한 대상과 연결해 오른쪽에서 확인한다.
2. 모바일은 제목과 파일 조작을 상단에 두고 하단에 한 손으로 사용하는 도구를 배치한다. 선택한 이미지의 속성 진입점은 선택 상태와 함께 표시한다. 이미지와 메모는 도구 뒤에 가리지 않게 확인한다. 속성과 내보내기는 하단 패널에서 조작하고 이미지 저장과 편집 파일 저장을 계속 제공한다.
3. `widgets/editor-canvas/ui/editor.tsx`, `editor-header.tsx` 및 `editor.css`에서 배치를 조정한다. 같은 조작은 기존 React Aria 버튼과 Lucide 아이콘을 재사용한다. 편집기와 내보내기의 패널 제목, 버튼, input 레이블과 슬라이더를 화면에서 비교한다. 바뀐 배치에 별도 테스트 코드는 추가하지 않는다. 실제 화면은 1,440×900, 390×844와 320px 너비에서 확인한다. 선택, 메모 편집, 속성 열고 닫기, PNG 및 ZIP 저장과 키보드 포커스를 검증한다.
4. 대단원 코드 리뷰에서 좁은 너비, 스크롤 및 패널 전환의 겹침을 확인한다. 같은 역할의 UI 생성과 마크업 중복을 검토한다. 결과를 화면에서 확인한 뒤 사용자 검토를 기다린다.

데스크톱 작업면을 상단 문서 바와 하단 도구 줄 사이에 배치했다. 파일 조작은 상단 오른쪽에서 찾을 수 있다. 하단에는 선택, 이동과 업로드를 가운데에 묶고 별도의 배율 그룹을 오른쪽에 둔다. 선택한 대상의 속성은 작업면 오른쪽에서 조작한다. 모바일은 상단 문서 바에 제목과 ZIP 저장 및 내보내기를 배치했다. 하단에서 선택과 이동 및 추가를 왼쪽, 배율을 오른쪽에 두고 객체를 선택하면 속성 버튼을 별도로 표시한다.

내장 브라우저의 1,440×900, 390×844와 320×720에서 화면을 확인했다. 데스크톱에서 작업면을 상단 바 아래로 옮겨 사진의 윗부분이 가려지는 현상을 해소했다. 모바일은 390px에서 형식 버튼이 하단 저장 영역 뒤로 가려지는 것을 확인해 미리보기 높이를 화면 높이의 26% 이내로 조정했다. 390px에서 전체 보기 후 사진과 메모가 작업면 안에 들어왔고 속성을 열면 선택한 사진이 패널 위에 보였다. 속성과 내보내기를 Enter로 닫았을 때 각 진입 버튼으로 포커스가 돌아왔다. 데스크톱에서 메모를 두 번 클릭해 입력란을 열었다. 모바일 화면에서 내려받은 PNG는 964×736px였고 ZIP의 항목 두 개는 CRC 검사를 통과했다.

코드 리뷰에서 두 화면이 같은 파일 작업과 캔버스 도구를 재사용하고 위치만 기기별로 조정하는지 확인했다. 배율, 선택, 내보내기와 ZIP 저장 처리는 각 기존 모듈에 남겼다. 좁은 화면에서는 버튼 높이를 유지하고 ZIP 버튼의 표시 문구에서 접근 가능한 이름을 만든다. ESLint, 타입 검사, 기존 TypeScript 테스트 46개와 운영 빌드가 통과했다.

### 속성 패널 표시 유지와 내보내기 초기화

[편집 조작](requirements.md#편집-조작)과 [이미지 파일로 저장](requirements.md#이미지-파일로-저장)의 패널 표시, 문서 변경 시 초기화 및 드래그 중 시점 유지 기준을 적용한다. 착수 전에 요구사항 전체를 확인하고 FSD 계층과 기존 React Aria 공용 UI의 재사용 여부를 점검한다.

1. `widgets/editor-canvas/ui/editor.tsx`와 `widgets/editor-canvas/ui/inspector.tsx`에서 선택한 객체의 이동, 크기 조절, 속성 변경과 메모 자동 저장 중 패널이 사라지거나 다시 만들어지는지 확인한다. 화면에서 계속 사용할 패널과 변경되는 객체 데이터를 구분한다. 데스크톱과 모바일 너비에서 드래그 시작부터 저장된 값이 표시될 때까지 화면을 확인한다. 메모는 연속 입력과 자동 저장을 모두 포함한다.
2. `features/export-image/ui/image-export.tsx`, `features/export-image/ui/export-preview.tsx`와 `features/export-image/model/use-preview.ts`에서 패널 표시와 합성 요청의 수명을 확인한다. 범위 조절 중에는 미리보기를 유지하고 최신 요청의 파일만 저장할 수 있는지 확인한다. 새 출력 계산이 끝나기 전에 다시 범위를 바꾸는 경우도 검사한다.
3. `features/export-image/model/use-export-session.ts`와 내보내기 화면의 임시 상태를 살핀다. 이미지와 메모가 실제로 변경되는 시점에 한해 범위와 배율을 초기화한다. 필요하면 변경 판정을 내보내기 모델에 분리하고 TypeScript 테스트를 추가한다. 범위를 줄이고 확대해 둔 다음 이미지 이동과 크기 조절, 메모 입력과 표시 변경을 각각 적용해 32px 여백의 현재 전체 범위와 100% 배율을 확인한다. 편집 캔버스의 시점 이동, 확대 및 선택 변경만 했을 때는 초기화하지 않는지 확인한다.
4. 깜빡임과 드래그는 브라우저에서 확인한다. `features/export-image/ui/preview-selection.tsx`와 `export-preview.tsx`의 조절점 및 테두리를 기본 배율과 확대 후 이동한 상태에서 각각 끈다. 변 가운데와 꼭짓점, 미리보기 안에서 놓기와 바깥에서 놓기를 비교한다. 320px와 390px 모바일 너비에서는 JPG 품질 조절이 표시된 상태도 확인한다. 저장 결과의 치수는 조절점이 변경한 범위와 대조한다. 대단원 검토에서는 패널 수명, 초기화 판단 및 기존 드래그 처리 코드를 비교해 중복을 확인한다.

속성 패널의 원본 썸네일은 같은 이미지의 저장본을 다시 읽어도 기존 이미지 URL을 사용한다. JPG 품질 미리보기와 내보내기 미리보기는 마지막으로 디코딩한 이미지를 다음 결과가 준비될 때까지 표시한다. 저장 가능 여부는 최신 합성 요청의 결과로만 판단한다. 내보내기 범위와 배율은 편집 문서의 저장 버전에 맞춰 적용한다. 범위 조절과 시점 이동은 저장 버전을 바꾸지 않는다.

1,440×900 Chromium에서 이미지를 끌고 너비를 저장하는 동안 관찰한 27개 프레임에서 속성 패널, 원본 썸네일과 JPG 품질 미리보기가 계속 표시됐다. 같은 화면에서 메모 입력과 자동 저장을 관찰한 99개 프레임에서도 세 요소가 유지됐다. 내보내기를 열고 다른 탭에서 너비, 메모 본문과 메모 표시를 각각 저장했다. 각 변경 후 현재 전체 범위와 100%가 복원됐고, 캔버스에서 선택만 바꿨을 때는 조절 범위와 125%가 유지됐다.

내보내기 Worker 전달을 450ms 늦춘 검사에서는 조절점을 끈 뒤 계산이 끝나기 전에 범위를 다시 줄였다. 관찰한 48개 프레임에서 패널과 미리보기가 모두 유지됐다. 저장 버튼은 계산 중 비활성화됐고 마지막 PNG는 패널과 같은 636×616px였다. 390×844 브라우저 터치에서는 400%로 확대하고 위쪽 조절점을 미리보기 밖까지 끌었다. 시점은 가로 646px와 세로 0px로 유지됐고 저장 범위 높이만 736px에서 702px로 바뀌었다.

Firefox와 WebKit의 1,440×900 영구 프로필에서도 내보내기를 열고 범위를 줄인 뒤 125%로 확대했다. 다른 탭에서 Firefox는 이미지 너비를 바꾸고 WebKit은 이미지를 한 장 추가했다. 각각 624×556px와 988×760px의 전체 범위와 100%로 돌아왔다. 변경 반영을 기다리는 동안 표본으로 확인한 5개와 7개 프레임에서 패널과 미리보기 이미지가 계속 표시됐다.

320×640 Chromium의 JPG 화면에서 미리보기를 400%로 확대하고 위쪽 조절점을 왼쪽 바깥까지 끌었다. 시점은 가로 538px와 세로 0px로 유지됐고 저장 범위는 964×736px에서 964×695px로 바뀌었다. 300%에서 테두리를 끄는 동안 미리보기와 설정 목록의 스크롤 위치가 유지됐다. 두 검사에는 브라우저 터치 입력을 사용했다.

390×844 Chromium에서 이미지 속성 패널을 연 채 선택한 객체를 브라우저 터치로 옮기고 패널에서 너비를 저장했다. 관찰한 35개 프레임에서 패널과 두 이미지가 계속 표시됐다. IndexedDB에서 배치 좌표가 (24, 24)에서 (59, 49)로, 이미지 너비가 640px에서 540px로 바뀐 것을 확인했다.

1,440×900 Chromium에서 이미지 아래에 붙은 메모 본문 영역부터 마우스로 끌어 객체를 이동했다. IndexedDB의 배치 좌표는 (24, 24)에서 (64, 47)로 바뀌었다. 이미지 너비 640px, 메모의 640×72px 크기와 부착 방향은 유지됐다. 드래그와 저장을 관찰한 34개 프레임에서 이미지 속성 패널과 JPG 품질 미리보기가 계속 표시됐다.

대단원 검토에서 JPG 품질과 내보내기의 미리보기 교체 처리를 `use-preview.ts`로 모았다. 포인터의 이동 및 범위 계산과 원본 파일 읽기는 기존 모듈을 사용한다. 브라우저에서 이미지 표시와 저장 버튼의 전환을 함께 확인할 수 있어 별도 모델 테스트를 추가하지 않았다. ESLint, 타입 검사, 기존 TypeScript 테스트 46개와 운영 빌드가 통과했다.

### 남은 기능 작업 전 FSD 배치 정리

편집용 ZIP 저장과 이미지 내보내기는 `shared/worker/respond.ts`에서 Worker마다 한 번 요청을 받고 결과나 실패 응답을 보내는 처리를 공유한다. 운영 빌드에서 ZIP 저장과 복원, PNG, SVG와 JPG 내보내기를 포함한 Chromium 테스트 62개가 통과했다. ESLint, 타입 검사와 단위 테스트 76개도 통과했다. 빌드에는 기존 번들 크기 경고가 남아 있다.

이미지 합성을 `features/export-image/model/render.ts`로 옮겼다. 앱의 Worker 진입점은 내보내기 기능의 조립용 API를 호출한다. Chromium에서 실제 Worker가 저장된 자르기 영역을 100×50px PNG, JPG, SVG와 50×25px 카드용 PNG에 반영하는지 출력 픽셀로 확인했다. ESLint, 앱 및 테스트 타입 검사, 테스트 25개와 운영 빌드가 통과했다.

ZIP 매니페스트 작성과 해석, 파일 및 원본 한도 검사를 `features/project-archive/model/`로 옮겼다. ZIP 입출력 어댑터는 기능의 조립용 API를 호출하고 zip.js의 Reader와 Writer 수명을 관리한다. ZIP을 읽을 때와 IndexedDB에 문서를 저장할 때 적용하는 문서 검증은 `entities/project/model/validate-document.ts`에서 공유한다. Chromium에서 Worker가 작성한 ZIP을 실제 어댑터로 읽어 원본 바이트, 자르기 영역, 메모의 숨김 상태와 새 이미지 배치에 대한 연결을 확인했다. 버전 1 호환 검사를 포함한 TypeScript 테스트 25개, 타입 검사, ESLint와 운영 빌드가 통과했다. ZIP에서 새 프로젝트 문서를 만들 때 식별자를 다시 부여하고 이미지와 메모를 연결하는 규칙을 보관 기능으로 분리했다. ZIP 어댑터는 원본 추출과 이미지 디코딩을 담당하며 보관 기능에 원본 읽기를 주입한다. Chromium에서 Worker로 작성한 ZIP을 다시 읽어 새 프로젝트 식별자, 원본 바이트, 자르기 영역, 숨긴 메모의 본문과 이미지 연결을 확인했다.

프로젝트 목록 페이지는 헤더, 새 프로젝트 조작과 목록 위젯을 조립한다. 카드와 빈 목록 표시, 날짜 표기 및 기기별 카드 배치는 위젯에서 관리한다. ZIP 불러오기 대화상자의 스타일은 불러오기 기능에서 불러온다. Chromium에서 빈 목록을 열고 프로젝트를 만든 뒤 목록으로 돌아가 카드의 제목과 저장 시각을 확인하고 해당 프로젝트를 다시 열었다.

메모 입력 요소, 한글 조합과 Yjs 변경분 처리, 자동 저장 대기열과 편집 세션을 `features/edit-project/`로 옮겼다. 캔버스는 메모 입력의 위치와 크기를 지정하고, 메모 기능은 입력과 자동 저장을 관리한다. 사용처가 사라진 속성 패널의 메모 입력 스타일을 제거했다. 390×844 Chromium 터치 에뮬레이션에서 메모를 두 번 탭해 편집하고 저장 대기 시간 전에 내보내기를 열었다. 프로젝트를 새로고침한 뒤 같은 본문을 확인했다. ESLint, 타입 검사, 테스트 25개와 운영 빌드가 통과했다.

Konva 작업면, 포인터 조작과 영역 선택을 `widgets/editor-canvas/`로 분리했다. 편집 페이지는 위젯의 진입 API로 캔버스를 조립하고 기존 화면 도구가 표시되는 위치를 지정한다. 뷰포트와 크기 조절 테스트는 분리한 모듈을 계속 실행한다. 390×844 Chromium에서 이미지 선택과 속성 열기, 메모 두 번 탭 편집 및 내보내기 열기를 확인했다. ESLint, 타입 검사, 테스트 25개와 운영 빌드가 통과했다.

이미지 속성 패널과 품질 미리보기의 조립을 `widgets/image-inspector/`에 두고, 이름 변경, 배치 크기 조절과 메모 부착 조작을 `features/edit-project/`로 분리했다. 패널은 공용 `PanelHeading`으로 닫기 조작을 제공한다. 390×844 Chromium에서 패널을 열어 메모를 추가하고 IndexedDB에서 선택한 이미지와의 연결을 확인했다. 닫기 뒤에는 열기 버튼으로 포커스가 돌아왔다. ESLint, 타입 검사, 테스트 25개와 운영 빌드가 통과했다.

이미지 추가 조작과 파일에서 원본 정보를 만드는 코드를 `features/edit-project/`에 두었다. 이미지 디코딩과 임시 URL 정리는 `shared/image/`에서 한 번 정의해 편집 기능과 ZIP 읽기 어댑터가 함께 사용한다. Chromium에서 파일 선택기로 42×30px PNG를 추가해 선택 상태를 확인했고, 잘못된 PNG 입력은 오류를 표시했다. 저장된 이미지는 한 장이었고 ZIP을 다시 읽었을 때 이름과 치수가 유지됐다. ESLint, 타입 검사, 테스트 25개와 운영 빌드가 통과했다.

내보내기 패널을 여는 상태, 범위 선택과 버튼 포커스 복귀를 `features/export-image/`로 옮겼다. 편집 화면은 이미지 내보내기와 편집용 ZIP에서 메모 저장 완료를 기다린 뒤 저장 순서를 읽는 동작을 공유한다. Chromium에서 메모 변경 직후 내보내기를 열고 IndexedDB의 새 본문을 확인했으며, 패널을 닫으면 내보내기 버튼으로 포커스가 돌아왔다. ESLint, 타입 검사, 테스트 25개와 운영 빌드가 통과했다.

배치 선택, 자르기 토글과 배치 및 메모 치수 저장의 오류 처리를 `features/edit-project/model/use-placement-editing.ts`로 옮겼다. 편집 기능은 기존 Provider의 저장 명령을 사용하고 페이지는 캔버스와 속성 패널을 같은 편집 상태로 조립한다. 390×844 Chromium에서 비율 유지 설정을 끄고 자르기를 켠 뒤 오른쪽 변을 끌었다. 원본 표시 영역의 너비가 160px에서 120px로 바뀌어 IndexedDB에 저장됐다. ESLint, 타입 검사, 테스트 25개와 운영 빌드가 통과했다.

IndexedDB 편집 명령이 공유하는 트랜잭션 완료 처리, 저장 순서 증가와 성공 알림을 `app/composition/storage/commit-edit.ts`로 분리했다. 배치와 메모 조작은 같은 트랜잭션 경로를 사용한다. Chromium 두 탭에서 존재하지 않는 배치에 대한 수정이 실패한 뒤 유효한 위치 변경을 저장했다. 다른 탭은 성공한 저장 순서 2만 한 번 알림으로 받고 IndexedDB에서 변경된 위치를 읽었다. ESLint, 타입 검사, 테스트 25개와 운영 빌드가 통과했다.

메모 부착, 방향과 표시 상태, 치수 및 본문 변경분을 기록하는 IndexedDB 명령을 `memo-storage.ts`로 분리했다. 같은 프로젝트에 속하는 메모인지 확인하는 조회를 통합했다. Chromium에서 동일한 본문 변경분을 동시에 두 번 저장하자 한 건만 남고 저장 순서가 한 번 증가했다. 이후 메모를 숨기고 오른쪽에 붙인 뒤에도 본문을 복원했다. ESLint, 타입 검사, 테스트 25개와 운영 빌드가 통과했다.

이미지 추가, 이름과 품질 수정, 배치 변경 및 삭제를 `placement-storage.ts`로 분리했다. 문서 삭제와 배치 삭제는 배치에 연결된 레코드의 삭제 규칙을 공유한다. Chromium의 실제 IndexedDB에서 이미지 이름과 자르기를 동시에 저장해 두 값이 남는지 확인했다. 배치를 삭제하면 참조가 끊긴 원본과 연결된 메모가 함께 정리됐다. ESLint, 타입 검사, 테스트 25개와 운영 빌드가 통과했다.

FSD 대단원 코드 리뷰에서 목록 카드와 ZIP 불러오기 대화상자가 같은 미리보기 스타일을 사용하지만 그 스타일은 목록 위젯에만 있음을 확인했다. 두 화면에서 사용하는 스타일을 `shared/styles/`로 옮겼다. 편집 화면의 포커스 ref는 작업면, 속성 열기, 속성 닫기와 복귀 시점을 각각 가리킨다. Loader가 준 문서는 별도 상태로 복사하지 않으며, 앱 Provider는 편집 기능에 저장 명령과 저장 순서 조회를 연결한다. ESLint의 레이어 참조 및 순환 검사, 타입 검사, 테스트 25개와 운영 빌드가 통과했다. Chromium UI에서 PNG, SVG와 JPG 파일을 각각 저장해 같은 자르기 영역의 픽셀을 확인했다. 프로젝트 카드가 표시됐고 UI에서 저장한 편집용 ZIP을 다시 불러오자 새 프로젝트에 이름과 자르기 영역이 복원됐다. 선택 영역 다운로드와 카드 픽셀의 비교는 내보내기 절차에서 확인한다.

구현과 호출부를 함께 읽어 입력, 반환값, 상태와 부수 효과를 확인한다. 각 작업 단위에서 어떤 책임을 분리할지, 어떤 구현을 재사용할지, 어디의 참조를 바꿀지 정한다. 하나의 책임으로 묶인 파일은 함께 옮기고, 여러 책임이 있는 파일은 해당 코드부터 분리한다.

1. 편집기에서는 `editor-page.tsx`의 화면 조립, 선택 상태, 배치 변경과 메모 저장, 내보내기 준비를 확인한다. 페이지에는 라우트별 화면 조립을 두고, 캔버스와 속성 패널은 위젯으로 구성한다. 여러 화면 블록이 쓰는 선택 상태는 편집기 조립 지점에서 한 번 관리한다. 메모 입력과 저장, 이미지 읽기와 크기 조절, 내보내기 준비는 기존 편집 및 내보내기 기능의 책임에 맞게 분리한다. 목록 페이지는 목록 블록과 프로젝트 가져오기 기능을 조립한다.
2. 저장 및 ZIP 코드에서는 `document.ts`, `read-project.ts`와 `write-project.ts`의 문서 검증, 편집 규칙, 트랜잭션, 매니페스트와 ZIP 바이트 처리를 구분한다. 프로젝트 모델과 관련 기능에 검증과 편집 규칙을 두고, 트랜잭션과 ZIP 라이브러리 연동은 해당 어댑터가 처리한다. 앱 조립부는 라우터와 Provider에서 구현을 연결하고 초기화와 수명을 관리한다.
3. 호출부를 하위 슬라이스의 진입 API로 연결한다. 이전 구현과 전달 전용 Props를 제거하고 동일한 책임이 겹치는 모듈은 합칠지 검토한다. 코드 리뷰에서 파일이 옮겨진 위치와 함께 남은 각 모듈의 책임, 상태의 위치, 의존 방향과 순환 참조 여부를 확인한다.

책임 분리와 파일 이동은 기존 TypeScript 테스트, ESLint와 브라우저 회귀 검증으로 확인한다. 분리 과정에서 동작 규칙을 수정해야 할 때는 해당 규칙부터 검증할 테스트가 필요한지 판단한다. 브라우저에서 프로젝트 생성과 재열기, 이미지와 메모 편집, 여러 탭 저장, PNG·SVG·JPG 내보내기와 ZIP 왕복을 확인한 뒤 남은 기능 작업을 재개한다.

### 앱과 페이지에 남은 기능 코드 분리

남은 기능 작업 전에 [코드 구조 요구사항](requirements.md#코드-구조)을 현재 코드에 다시 적용한다. 앞 절의 검증 기록은 기존 동작을 확인하는 데 사용한다.

1. `pages/editor/ui/editor-page.tsx`에서 메모 저장 완료를 기다린 뒤 저장 순서를 읽는 처리와 내보내기 영역을 지정하는 처리를 확인한다. 편집과 내보내기 기능이 제공하는 명령은 각 기능에 두고, 두 명령의 실행 순서와 화면 간 상호작용은 편집기 위젯에서 조립한다. 같은 페이지에서 관리하는 속성 패널의 열림 상태와 포커스 복귀, 저장에 실패한 메모의 표시도 각각 화면 블록과 편집 기능의 책임으로 나눈다. 페이지는 편집 화면을 배치한다.
2. `app/router/index.tsx`와 `app/composition/`의 호출 순서를 확인해 라우트 처리, Provider 연결, 브라우저 입출력과 기능 규칙을 구분한다. `storage/commit-edit.ts`에서 저장 순서 갱신과 실제 IndexedDB 트랜잭션을 분리한다. 성공 알림은 트랜잭션 완료 뒤에만 발행하는 동작을 보존한다. ZIP과 이미지 Worker는 기능 모델이 이미지와 ZIP을 만드는지, Worker 어댑터가 요청 전달과 응답 및 취소 처리를 맡는지 확인한다. 앱에는 실제 구현을 선택하고 연결하는 코드를 둔다.
3. 위 항목과 함께 나머지 `app`과 `pages`의 코드 본문과 호출부를 확인한다. 각 분리 단위에서 수정할 호출부, 하위 레이어에 추가하거나 재사용할 모듈, 분리 후 제거할 구현을 확정한다. 프로젝트와 배치의 규칙은 `entities`에서, 도메인과 무관한 UI와 브라우저 도구는 `shared`에서 먼저 사용처를 찾는다. 공통 책임이 확인된 코드만 공유한다.

편집 페이지는 편집기 위젯을 배치한다. 위젯은 캔버스와 속성 패널이 쓰는 선택 상태와 두 내보내기 명령의 실행 순서를 연결한다. 속성 패널의 열림 상태와 포커스 복귀는 패널 전용 훅에서 관리한다. 메모 편집 기능은 입력 세션과 저장에 실패한 본문의 표시를 제공한다. 내보내기 버튼에 기존 공용 아이콘 버튼을 연결했다. 프로젝트 레코드 검증과 저장 순서 갱신은 `entities/project`로 분리했다. IndexedDB 어댑터는 현재 트랜잭션 안에서 두 규칙을 호출하고 커밋이 끝난 뒤 변경 알림을 보낸다.

Chromium 운영 빌드의 1,440×900 화면에서 메모 편집 직후 다운로드한 SVG에 새 본문이 들어갔다. ZIP을 불러와 연 새 프로젝트에서도 같은 본문을 확인했다. 390×844 화면에서는 속성 패널을 열고 닫을 때 닫기 버튼과 열기 버튼으로 각각 포커스가 이동했다. 두 탭 중 속성 패널에서 너비를 280px로 저장한 뒤 다른 탭의 너비 입력에도 같은 값이 표시됐다.

절차 마지막에 각 모듈의 실제 책임과 의존 방향을 한 번 검토한다. ESLint로 레이어 참조와 순환 참조를 검사하고 기존 TypeScript 테스트를 실행한다. 브라우저에서 메모 수정 직후 내보내기와 ZIP 저장, 프로젝트 다시 열기, 속성 패널을 닫은 뒤 포커스 복귀, 두 탭에서의 저장과 알림을 확인한다. 책임 분리만 하는 작업은 기존 검증을 재사용한다. 저장 순서나 실패 처리의 회귀를 기존 검사로 확인할 수 없는 경우 그 동작에 한해 TypeScript 테스트가 필요한지 판단한다.

초기 이미지 배치와 메모 부착, 이미지 이름 검증을 프로젝트 모델로 분리했다. 저장 어댑터는 현재 레코드를 읽고 모델의 반환값을 트랜잭션에 기록한다. 편집 기능 모델은 저장 요청을 추적하고 현재 요청이 끝날 때까지 기다린다. Provider는 프로젝트별 저장소 명령과 라우터 재조회를 연결한다. ZIP과 이미지 내보내기에서 공통으로 쓰는 Worker 요청, 중단과 종료 처리를 `shared/worker`에 두었다. 앱은 형식별 Worker와 응답 변환을 연결한다.

대단원 검토에서 프로젝트 목록의 헤더와 하위 블록 조립, 라우터의 호출과 재조회, 어댑터의 트랜잭션과 알림 순서를 확인했다. 편집 화면에서 선택 상태는 한 곳에 유지한다. 데스크톱과 모바일 속성 패널의 열림 상태는 초기값과 조작이 다르다. 패널 참조는 캔버스에서 보이는 영역 계산에 쓰고 각 버튼 참조는 포커스 이동에 쓴다. 저장 요청을 담는 ref는 화면 렌더링과 별도로 관리한다. 공용 아이콘 버튼과 패널 제목을 재사용한다.

기존 TypeScript 테스트 25개, ESLint, 타입 검사와 운영 빌드가 통과했다. 최종 Chromium 운영 빌드에서 이미지 추가와 메모 부착, 수정 직후 SVG 저장, ZIP 다운로드와 새 프로젝트 복원, 390×844 화면의 속성 패널 포커스 복귀, 두 탭의 너비 갱신을 다시 확인했다.

### 객체 선택, 이동과 크기 조절 안정화

[이미지 배치](requirements.md#이미지-배치)와 [메모 부착](requirements.md#이미지에-붙이는-메모)의 객체 조작을 먼저 반영한다. 21.58초 분량의 데스크톱 녹화에서 약 2~4.5초에는 객체가 표시된 위치 바깥에 세로 선택선이 나타났다. 약 16~18초에는 이미지와 메모의 크기가 연달아 바뀌는 동안 선택선이 현재 경계와 떨어져 보였다. 조작 시점은 화면 변화에서 추정했다. 프레임만으로 포인터를 놓은 시점이나 저장의 성공 여부를 단정할 수 없다.

[각 절차의 착수와 완료 기준](#각-절차의-착수와-완료-기준)을 아래 여섯 단계에 각각 적용한다. 소스와 테스트 파일은 `apps/canvas/` 기준으로 적는다. 착수 시 기존 `lint`, `typecheck`, `test`, `build`로 기준 상태를 확인한다. [코드 구조](requirements.md#코드-구조)의 FSD 계층, 모듈별 책임, 슬라이스 진입 API와 순환 참조 금지 규칙을 적용한다. 페이지는 화면을 조립하고 앱 Provider는 IoC 방식으로 기존 저장 명령을 연결한다. 캔버스가 문서, 선택 상태, 폼과 저장소를 복제하거나 구체 저장소를 직접 가져오지 않는지 확인한다. 폼 구독과 캐시 규칙은 기존 입력과 조회가 유지되는지 확인할 때 적용한다. 추가 의존성과 검사 스크립트는 필요하지 않다.

#### 이미지와 메모의 크기 계산

착수 전에는 배치 치수와 메모 부착 규칙을 맡는 `entities/project` 진입 API를 먼저 확인한다. 위젯 모델의 변경은 조절점 입력을 치수 계산에 연결하는 일로 한정한다. 기존 속성 입력을 유지하므로 이 단계에서 추가할 React Aria 컴포넌트가 없는지 확인한다.

순수 좌표 계산을 화면과 저장에서 분리한다. `src/widgets/editor-canvas/model/resize-edge.ts`를 수정해 변과 꼭짓점의 입력으로 이미지 프레임을 결정하고, `src/widgets/editor-canvas/ui/canvas-asset.tsx` 안의 기존 꼭짓점 계산은 이 모델에 통합한다. 메모가 붙은 변의 길이는 `src/entities/project/model/geometry.ts`의 기존 부착 계산을 재사용한다.

TDD를 적용한다. `tests/geometry.test.ts`에서 비율 유지가 켜진 꼭짓점 드래그, 비율 유지가 꺼진 변 드래그와 반대편 고정 위치를 확인한다. 네 부착 방향에서 이미지 크기를 바꾸면 메모의 맞닿는 변 길이만 따라가는지 검사한다. 메모 조절점에 대각선 이동량을 주면 부착 방향에 따라 높이 또는 너비만 바뀌고 이미지의 위치와 치수는 유지되어야 한다. 실제 모델의 반환값을 비교한다.

네 꼭짓점의 치수 계산을 위젯 모델로 통합하고 기존 오른쪽 아래 조절점에서 같은 함수를 사용한다. 비율을 유지할 때는 드래그 위치를 시작 프레임의 대각선에 투영해 반대쪽 꼭짓점을 고정한다. 비율 잠금을 끄면 두 축을 따로 계산한다. 기존 React Aria 입력은 그대로 사용한다. TypeScript 테스트는 새 계산 함수가 없을 때 실패했고, 함수 연결 뒤 네 꼭짓점과 메모 네 방향을 포함한 전체 27개가 통과했다. ESLint, 타입 검사와 운영 빌드도 통과했다. 추가 조절점의 표시와 전체 조작의 브라우저 검증은 아래 단계에서 확인한다.

#### 변과 꼭짓점 자르기

착수 전에는 원본 영역 계산이 `entities/project`에 있고 저장 명령은 편집 기능을 통해 호출되는지 확인한다. 기존 자르기 토글이 그대로 쓰이는지 확인하고, 위젯은 조절점과 기존 명령을 연결한다.

한 번의 자르기 계산으로 프레임과 원본 표시 영역을 함께 구한다.

`src/entities/project/model/crop.ts`에 꼭짓점 자르기를 추가하고 기존 축별 제한을 공유한다. `src/entities/project/index.ts`에서 필요한 연산을 내보내고 `src/widgets/editor-canvas/ui/canvas-asset.tsx`에서 기존 자르기 저장 명령에 연결한다. 기존 자르기 영역, 원본 파일, ZIP 버전과 IndexedDB 스키마는 유지한다.

TDD를 적용한다. `tests/crop.test.ts`에서 네 꼭짓점을 안쪽으로 끌어 반대편 꼭짓점과 원본의 반대쪽 내용이 고정되는지 검사한다. 예를 들어 160×120 프레임의 오른쪽 아래 조절점을 왼쪽으로 30px, 위로 20px 끌면 왼쪽 위를 유지한 채 130×100이 된다. 한 축은 안쪽, 다른 축은 바깥쪽인 경우에는 안쪽 축만 줄어들어야 한다. 두 축 모두 바깥으로 끌면 편집값이 생기지 않고, 이어서 자르면 이미 가려진 원본 영역이 다시 나타나지 않아야 한다. 기존 변 자르기 테스트도 실행한다.

꼭짓점 자르기는 기존 변 계산을 가로와 세로에 각각 적용한다. 변과 꼭짓점이 한 저장 함수를 사용한다. 새 테스트는 꼭짓점 연산이 없을 때 실패했고, 구현 뒤 기존 검사를 포함한 TypeScript 테스트 30개가 통과했다. ESLint, 타입 검사와 운영 빌드도 통과했다.

데스크톱 Chromium의 1,440×900 화면에서 오른쪽 아래 조절점을 왼쪽으로 30px, 위로 20px 끌었다. 160×120px 배치는 130×100px가 됐고 위치 (24, 24)는 유지됐다. IndexedDB에서 원본 영역 (0, 0, 130, 100)을 확인했고 새로고침 뒤에도 같은 값이 남았다. 나머지 꼭짓점과 축별 제한은 모델 테스트에서 확인했다.

#### 선택선과 정사각형 조절점

착수 전에는 위젯 내부에서 기존 Konva 조절점을 공유할 수 있는지 확인한다. 속성 패널이나 도구에 DOM 조작이 필요하면 기존 React Aria 공용 컴포넌트를 우선 확인한다. 도형 표시와 포인터 판정의 책임을 구분하고 조절점 Props를 별도 타입으로 선언한다.

렌더링과 적중 판정을 분리한다. `src/widgets/editor-canvas/ui/canvas-asset.tsx`에서 이미지와 메모를 감싸는 바깥 테두리, 더 얇은 구분선과 조절점을 같은 현재 좌표에서 그린다.

`src/widgets/editor-canvas/ui/resize-handle.tsx`를 이미지와 메모가 공유하도록 수정하고, 모든 호출을 전환한 뒤 선 전체를 드래그 대상으로 삼던 `src/widgets/editor-canvas/ui/edge-handle.tsx`를 삭제한다. 선택선에는 `src/shared/styles/index.css`의 테마 색을 사용한다. Konva Transformer의 조절점 배치를 참고하되 노드 전체의 배율을 바꾸는 대신 이미지와 메모 치수 명령을 분리한다.

시각 확인에는 TDD를 적용하지 않는다. 브라우저에서 이미지 조절점 8개와 보이는 메모의 조절점 1개가 지정된 위치에 표시되는지 확인한다. 메모의 부착 방향을 네 번 바꾸고, 메모를 숨기거나 선택을 해제했을 때 이전 조절점이 사라지는지 확인한다. 바깥 변의 조절점 밖이나 메모 꼭짓점을 끌어도 메모 크기가 바뀌지 않아야 한다. 선택 전후 색상과 굵기를 비교하고 선택 상태에서 구분선이 더 얇게 보이는지 확인한다.

이미지와 메모의 조절점은 같은 정사각형 컴포넌트를 사용한다. 선 전체에서 크기를 조절하던 컴포넌트를 제거했다. 테두리, 구분선과 조절점은 이미지 및 메모의 이동 그룹에 두어 함께 움직인다. 데스크톱 Chromium에서 이미지 조절점 8개와 메모 조절점 1개, 네 부착 방향을 확인했다. 바깥 변에서 조절점이 아닌 부분을 끌면 객체가 이동했고 메모 높이는 유지됐다. 아래 메모의 조절점을 가로 25px와 세로 20px만큼 대각선으로 끌었을 때는 메모 높이만 20px 늘었다. 바깥 테두리와 구분선은 각각 2px와 1px로 그렸다. 기존 TypeScript 테스트 30개, ESLint, 타입 검사와 운영 빌드가 통과했다.

#### 포인터에 따른 조작 선택과 취소

착수 전에는 화면 좌표와 포인터 처리를 위젯 모델에 두고, 객체 선택은 편집 기능의 기존 진입 API를 이용하는지 확인한다. 파일 추가나 속성 열기 같은 기존 React Aria 조작도 같은 컴포넌트를 계속 사용하는지 확인한다.

시작점에 따라 조작 대상을 정하고 포인터가 추가되거나 취소되면 진행 중 조작을 종료하는 상태 전이 규칙을 둔다. 조절점, 객체 본체, 빈 작업면과 화면 이동 도구를 구분한다. `src/widgets/editor-canvas/model/use-viewport.ts`와 `src/widgets/editor-canvas/model/viewport.ts`를 수정한다.

캔버스와 속성 패널이 공유하는 선택은 기존 편집 세션에서 읽는다. 조절점은 객체 ID로 눌렀을 때 선택하고, 모바일에서 객체 본체를 가볍게 탭해 선택하는 기존 규칙은 유지한다. 핀치나 포인터 취소로 중단한 크기 변경을 저장하지 않는다.

순수 입력 분류에만 TDD를 적용한다. `tests/viewport.test.ts`에 객체 본체, 조절점과 빈 작업면에서 같은 이동량을 입력해 선택, 크기 조절과 화면 이동이 시작되는 조건을 검사한다. 두 번째 접점 추가와 입력 취소는 모델에서 저장으로 이어지지 않는지 확인한다. 실제 적중, 드래그 종료, 빈 화면 클릭과 화면 이동 도구의 우선순위는 데스크톱 브라우저에서 검증한다.

조절점에 기록한 배치 ID를 누르는 순간 선택한다. 화면 이동 도구를 켰거나 두 번째 포인터가 들어오면 객체를 계속 편집하지 않는다. 포인터 시작 분류와 취소 판정은 위젯의 순수 모델에서 검증했다. 데스크톱 Chromium에서 정상 드래그는 이미지 크기를 저장했고, 합성 `pointercancel` 뒤에는 조절점이 시작 위치로 돌아왔다. 화면 이동 도구로 조절점에서 드래그하면 화면만 (35, 40)px 이동했고, 빈 캔버스를 클릭하면 조절점이 사라졌다. TypeScript 테스트 35개, ESLint, 타입 검사와 운영 빌드가 통과했다.

#### 드래그 종료와 저장 완료 사이 표시 유지

변경 전 데스크톱 Chromium 1,440×900 화면에서 같은 원점의 IndexedDB 쓰기 트랜잭션으로 저장을 약 1.2초 지연시켰다. 배치를 (24, 24)에서 (84, 59)로 끌었지만, 포인터를 놓고 100ms 뒤에는 다시 (24, 24)로 표시됐다. 저장과 재조회 뒤에는 (84, 59)로 돌아왔다. 같은 조건에서 포인터를 놓은 직후의 표시 위치와 저장된 위치를 비교한다.

착수 전에는 위젯의 표시값과 편집 기능의 저장 완료 처리를 구분하고, 앱 Provider에는 연결 코드만 남는지 확인한다. 저장 상태로 새 UI가 필요할 때는 기존 오류 표시와 React Aria 조작을 먼저 확인한다.

편집 화면에는 최종 좌표를 먼저 반영하는 낙관적 갱신을 적용한다. 저장된 문서와 현재 조작에만 필요한 표시값을 구분한다. `src/widgets/editor-canvas/model/pending-geometry.ts`를 추가해 진행 중 조작과 저장 완료의 적용 순서를 관리하고, `src/widgets/editor-canvas/ui/canvas-asset.tsx`에서 위치, 크기와 자르기의 표시값을 연결한다. `src/features/edit-project/model/use-placement-editing.ts`에서 배치와 메모 저장 성공 여부를 호출부에 전달한다. `src/features/edit-project/model/use-edit-writes.ts`의 저장 및 재조회 완료 처리와 `src/app/composition/storage/project-editor-provider.tsx`의 주입 지점을 사용한다. 실패한 쓰기와 완료된 쓰기가 다음 조작에 남는지 확인하고 필요한 완료 처리만 수정한다.

상태 전환에는 TDD를 적용한다. `tests/pending-geometry.test.ts`에 이전 저장이 늦게 끝나도 두 번째 조작의 표시값이 유지되는 경우, 실패나 취소가 그 조작에만 적용되는 경우, 재조회로 최신 위치와 치수가 반영되면 표시용 값이 정리되는 경우를 추가한다. 실제 IndexedDB 및 라우터 연동은 데스크톱 브라우저에서 확인한다. 저장을 지연시키고 포인터를 놓은 직후부터 재조회까지 이전 위치가 다시 나타나지 않는지 관찰한다. 두 탭에서 같은 치수를 바꿨을 때 마지막으로 저장된 값이 보이고 서로 다른 속성의 변경이 모두 남는지 확인한다.

커밋된 저장 번호가 화면의 문서에 도달할 때까지 마지막 조작의 위치와 치수를 표시한다. 실패하면 그 조작의 임시값만 제거한다. 자르기 저장은 시작 좌표 전체를 덮지 않고 움직인 변의 차이만 최신 배치에 적용한다. 대기 중인 변경의 순서, 개별 실패와 뒤늦은 재조회를 모델 테스트 네 건으로 확인했다. 전체 테스트 39개, ESLint, 타입 검사와 운영 빌드가 통과했다.

같은 데스크톱 Chromium과 약 1.2초 쓰기 지연에서 첫 드래그를 마치고 100ms 뒤 표시 위치는 (84, 59)였다. 저장 전에 다시 끌자 (114, 79)가 표시됐고 재조회 및 새로고침 뒤에도 그 위치가 남았다. 이전에는 첫 드래그 뒤 (24, 24)가 잠깐 표시됐다. 두 탭에서 200px와 220px로 너비를 순서대로 저장해 마지막 값이 전파되는 것을 확인했다. 다른 탭의 위치와 너비 변경이 겹친 뒤에는 두 탭 모두 위치 (84, 59)와 너비 260px를 표시했다.

#### 단일 이미지 업로드의 기본 메모와 표시 설정

[메모 부착](requirements.md#이미지에-붙이는-메모)과 [편집 조작](requirements.md#편집-조작)을 다시 확인한다. 이미지, 배치, 빈 메모는 하나의 IndexedDB 트랜잭션에 기록한다. `src/app/composition/storage/placement-storage.ts`는 기존 `placeOriginal`과 `attachMemo`를 호출해 세 레코드를 저장한다. 실패하면 세 레코드 모두 남기지 않는다.

`src/features/edit-project/ui/memo-attachment.tsx`에서 기존 공용 React Aria `Switch`를 재사용한다. 표시 상태를 바꾸는 명령은 `src/features/edit-project/operations.ts`에서 선언하고 `src/app/composition/storage/project-editor-provider.tsx`에서 연결한다. `src/app/composition/storage/memo-storage.ts`의 표시 명령은 같은 트랜잭션 안에서 배치에 붙은 메모를 조회한다. 메모가 없는 기존 배치는 처음 켤 때 빈 메모를 만든다. 기존 메모의 본문, 부착 방향과 치수를 보존한다.

기존 모델과 스키마를 재사용하므로 순수 모델에 별도 TDD를 추가하지 않는다. 실제 IndexedDB를 쓰는 브라우저에서 새 이미지마다 빈 메모가 하나씩 바로 표시되는지 확인한다. 데스크톱과 모바일의 객체 속성에는 켜진 `메모 표시` 스위치가 있고 별도의 추가 버튼이 없어야 한다. 스위치를 조작하면 선택한 객체의 메모만 숨겨지거나 다시 표시되어야 한다.

메모가 없는 기존 배치는 처음 켰을 때만 메모를 만드는지 확인한다. 두 탭에서 동시에 켜도 메모가 하나만 남아야 한다. 토글을 끄고 새로고침하거나 ZIP을 다시 불러왔을 때 숨김 상태와 기존 본문이 보존되는지 확인한다. 실패한 업로드는 이미지, 배치와 메모 중 어느 것도 남기지 않아야 한다.

새 이미지마다 기본 메모를 같은 트랜잭션에 기록하고, 속성 패널에서 공용 표시 스위치를 재사용한다. 데스크톱 Chromium에서 이미지 두 장을 한 장씩 올려 배치마다 보이는 빈 메모가 하나씩 저장되는 것을 확인했다. 메모 저장에 오류를 주입한 업로드는 원본, 배치와 메모를 남기지 않았다. 메모가 없는 배치를 두 탭에서 동시에 켰을 때 메모 하나만 추가됐다.

메모를 숨긴 뒤 새로고침하자 숨김 상태가 유지됐다. 메모 편집 이벤트를 발생시켜 본문을 입력하고 숨긴 뒤 편집용 ZIP을 다운로드했다. 다른 프로젝트로 다시 불러오면 메모는 숨겨져 있었고, 스위치를 켜자 같은 본문이 표시됐다. TypeScript 테스트 39개, ESLint, 타입 검사와 운영 빌드가 통과했다.

#### 여러 이미지 업로드와 메모 기본값

[이미지 배치](requirements.md#이미지-배치), [메모 부착](requirements.md#이미지에-붙이는-메모), [편집 조작](requirements.md#편집-조작)과 나머지 요구사항을 착수 전에 확인한다. FSD 파일 배치와 기존 React Aria 구성의 재사용 여부를 확인한다. `src/shared/ui/file-picker.tsx`의 React Aria `FileTrigger`에 복수 선택을 연결한다. ZIP 불러오기에서 쓰는 단일 파일 선택은 유지한다.

`src/features/edit-project/ui/image-upload.tsx`에서 파일을 선택하면 업로드를 시작하고 실패한 파일을 안내한다. `src/features/edit-project/model/upload-images.ts`에는 선택한 파일 수에 따라 메모 기본 표시를 결정하고 각 파일의 검증과 저장을 연결한다. `src/features/edit-project/operations.ts`에서 필요한 저장 입력을 정의하고 `src/app/composition/storage/project-editor-provider.tsx`에서 운영 저장소를 연결한다. `src/app/composition/storage/placement-storage.ts`에서 이미지별 원본과 배치 및 초기 메모 상태를 함께 저장한다. 날짜나 저장 순서, 메모 스키마 및 프로젝트 재조회는 기존 동작을 유지한다. 메모를 켤 때는 기존 `src/features/edit-project/ui/memo-attachment.tsx`의 공용 스위치를 사용한다.

파일은 순차 처리해 선택한 모든 이미지를 동시에 디코딩하지 않는다. 브라우저에서 읽거나 저장할 수 없는 파일을 사용자에게 알리고, 저장에 실패한 파일의 불완전한 레코드가 남지 않는지 확인한다. ZIP 저장의 기존 장수 한도는 업로드에 적용하지 않는다. `src/features/project-archive/project-download.tsx`에서 원본 장수 한도로 편집 파일을 저장할 수 없는 경우 원인을 안내할 수 있도록 기존 저장 오류 전달 방식과 `src/app/composition/archive/archive-worker.ts`를 확인한다.

메모 기본값에는 TDD를 적용한다. `tests/upload-images.test.ts`에서 한 장을 선택하면 저장한 객체의 메모가 표시되고, 여러 파일을 선택하면 추가된 객체의 메모가 모두 꺼진 상태인지 검증한다. 여러 파일 중 한 장만 저장되는 경우에도 처음 선택한 파일 수를 기준으로 처리하는지 확인한다. 데스크톱과 모바일 크기의 운영 빌드에서는 다중 파일 선택, 한 번에 11장 추가, 새로고침 뒤 표시 상태, 한 객체의 메모만 켜기, 기존 객체의 상태 유지와 ZIP 한도 안내를 확인한다. ZIP 한도 이내인 프로젝트는 저장 후 불러와 메모 상태를 비교한다. 마무리 검토에서 파일 선택 UI와 저장 로직의 중복 및 FSD 의존 방향을 확인한다.

ZIP 저장은 기존 원본 장수 검사를 재사용한다. `src/app/composition/archive/archive-providers.tsx`에서 Worker를 시작하기 전에 검사하므로 원본을 Worker에 전달하기 전에 장수 초과를 알 수 있다. `src/features/project-archive/model/limits.ts`에서 같은 조건을 저장과 불러오기에 적용하고 `src/features/project-archive/project-download.tsx`에서 장수 초과를 안내한다. 기존 ZIP 한도와 형식은 유지한다. ESLint와 운영 빌드에서 이 연결을 확인했다. 다중 업로드와 ZIP 안내의 브라우저 검증은 이 절차에서 진행한다.

ESLint, 타입 검사, TypeScript 테스트 43개와 운영 빌드가 통과했다. 파일 선택기는 이미지 추가와 ZIP 불러오기가 공유한다. 업로드 모델은 최초 선택 장수로 메모 표시를 정하고 저장소는 새 메모의 표시 상태를 원본 및 배치와 같은 트랜잭션에 기록한다. 기존 메모 스위치를 재사용했으며, 검토한 파일에서 별도로 합칠 파일 선택 UI나 저장 규칙은 발견하지 않았다.

5173 운영 빌드의 1,440×900 화면에서 한 장씩 추가했을 때는 메모가 켜졌고 두 장을 함께 추가했을 때는 꺼졌다. 세 장을 담은 편집용 ZIP을 저장하고 단일 파일 선택으로 새 프로젝트에 불러왔다. 일괄 업로드했던 이미지 한 장의 스위치만 켜고 다른 일괄 업로드 이미지와 앞서 한 장씩 추가한 이미지의 표시 상태가 각각 꺼짐과 켜짐으로 유지되는지 확인했다. 390×844 화면에서는 빈 프로젝트에 한 번에 11장을 추가하고 편집용 ZIP 저장을 눌러 10장 한도 안내를 확인했다. 모바일 화면은 브라우저 너비를 바꿔 검사했다.

대단원 리뷰에서 파일 디코딩 사이에는 대기 중인 개별 저장이 없어, 편집용 ZIP과 이미지 내보내기가 아직 진행 중인 업로드를 기다리지 않을 수 있음을 확인했다. 편집 Provider에서 기존 저장 대기 기능에 업로드 작업 전체를 등록했다. 파일별 IndexedDB 트랜잭션은 유지하고, 현재 탭의 로더는 묶음 처리가 끝난 뒤 갱신한다. 기존 파일 선택기와 메모 스위치를 재사용하며 별도 상태 추적을 추가하지 않았다. ESLint, 타입 검사, 테스트 43개와 운영 빌드가 통과했다.

내장 브라우저의 운영 빌드에서 빈 프로젝트에 10장을 선택했다. 이미지 추가 버튼이 비활성화된 상태를 확인한 직후 편집용 ZIP 저장을 눌렀다. 내려받은 ZIP에는 원본, 배치와 숨긴 메모가 각각 10개 있었으며 손상된 항목은 없었다. 같은 프로젝트에 6장을 추가하면서 이미지 추가 버튼이 비활성화된 상태를 확인한 직후 내보내기를 열었다. SVG를 저장해 읽었을 때 이미지 요소가 16개 있었다. 클릭 이벤트의 정확한 시각과 마지막 파일 저장 시각의 순서는 따로 측정하지 않았다.

**일괄 업로드 중 일부 파일의 실패와 재시도.** Chromium, Firefox와 Playwright WebKit 데스크톱에서 기존 이미지가 있는 프로젝트에 네 파일을 선택했다. 두 번째 이미지의 원본, 배치와 메모 쓰기 요청이 성공한 뒤 IndexedDB 트랜잭션을 중단했다. 세 번째 파일은 PNG로 읽을 수 없었다. 실패 안내에는 두 파일명만 표시됐고, 중단된 트랜잭션의 원본, 배치와 메모는 저장소에 남지 않았다. 프로젝트 저장 순서는 성공한 두 이미지에 대해서만 증가했다.

새로고침한 뒤 내려받은 편집용 ZIP에는 기존 이미지와 일괄 업로드에 성공한 두 이미지가 캔버스 겹침 순서대로 담겼다. 기존 이미지의 메모는 표시 상태를 유지했고 새 이미지 두 장의 메모는 숨겨져 있었다. 저장이 중단된 파일을 한 장만 다시 선택하자 메모가 표시된 상태로 저장됐고, 다시 받은 ZIP에서 확인했다. 390×844 Chromium 터치 에뮬레이션에서도 같은 결과를 확인했다. ESLint, 타입 검사, 운영 빌드, 단위 테스트 67개와 Chromium 브라우저 테스트 50개를 통과했다.

#### 화면, 편집과 저장의 회귀 확인

착수 전에는 실제 변경 파일의 레이어와 재사용한 컴포넌트 목록을 대조한다. 공용 React Aria 컴포넌트에 새 구현이 겹치거나, 페이지와 앱 조립부에 기능 동작이 추가된 경우 그 동작을 맡을 모듈을 확인한다.

브라우저 검증에는 TDD를 적용하지 않는다. 이 단계에서 추가하거나 수정하는 소스 파일은 없다.

당시 적용한 웹 UI 설계와 사용성 평가 기준과 [캔버스 디자인 체계](../../../apps/canvas/DESIGN.md)를 기준으로 데스크톱 1,440×900과 브라우저 개발자 도구의 390×844, 320×640 화면을 확인한다. 모바일은 화면 너비와 높이를 지정해 캔버스와 패널이 겹치는 영역, 가로 넘침, 조절점의 보이는 위치, 텍스트와 아이콘의 광학 정렬을 확인한다.

데스크톱에서는 조작 중 프레임에서 깜빡임과 선택선 잔상이 없는지 확인한다. 새로고침과 ZIP 재불러오기로 배치, 메모의 부착 및 표시 상태, 이름과 자르기 영역이 복원되는지 검사한다. PNG, SVG와 JPG에 같은 원본 영역이 남고 선택선과 조절점이 저장 파일에 그려지지 않아야 한다. 숨긴 메모는 합성본에서 빠지고 ZIP에서 다시 복원되어야 한다. 메모 직접 편집과 자동 저장, 화면 이동과 확대, 내보내기와 두 탭의 수정도 확인한다. `lint`, `typecheck`, `test`, `build`를 실행하고 공용 조절점과 UI 중복, 실제 파일별 책임 및 FSD 의존 방향을 한 번 검토한 뒤 다음 단계로 이동한다.

데스크톱 Chromium에서 선택 테두리의 내부가 Konva의 포인터 적중 영역을 차지해 메모 더블클릭이 막혔다. 외곽선의 채우기를 비활성화해 선은 드래그할 수 있고 내부 입력은 이미지와 메모에 전달되도록 수정했다. 실제 마우스로 메모를 열고 본문을 입력했다. PNG, SVG와 JPG를 내려받았고, SVG에는 본문이 들어갔다. 메모를 숨기고 다시 저장한 SVG에는 본문이 없었다.

데스크톱 1,440×900, 모바일 크기 390×844와 320×640에서 렌더링을 확인했다. 320px의 초기 위치에서는 전체 보기 도구가 이미지 일부와 겹쳤다. 전체 보기 후 이미지와 메모가 도구 아래에 들어왔다. 모바일 속성 패널을 열고 전체 보기를 실행하자 선택 객체는 390px에서 패널보다 약 23px, 320px에서 약 24px 위에 들어왔다. 두 모바일 크기에서 가로 넘침은 없었다.

1,920×1,080 PNG 열 장을 넣은 데스크톱 Chromium에서 휠 확대와 축소를 열 차례 번갈아 실행했다. 600ms 동안 프레임 콜백 간격의 95백분위는 일반 편집 화면에서 14.9ms, 내보내기 패널을 여는 동안 15.4ms였다. 최대는 각각 15.2ms와 28.5ms였다. 개발 빌드에서 CPU 제한 없이 조건별 한 차례 수집한 값이다.

대단원 코드 리뷰에서 메모 크기의 미리보기와 저장이 같은 좌표 계산을 사용하도록 통합했다. 저장 대기 변경의 표시 및 정리에도 같은 저장 번호 판정을 사용한다. React Aria 속성 조작은 공용 스위치와 선택 컴포넌트를 재사용하고, 캔버스 조절점은 Konva에서 처리한다. 변경한 파일의 import와 계층을 확인했고 ESLint, 타입 검사, TypeScript 테스트 39개와 운영 빌드가 통과했다.

### 1. 화면 구성과 공용 UI 유형 결정

Lucide React 1.70.0을 캔버스 앱에 추가했다. ISC 라이선스이며 React 19를 peer dependency로 지원한다. 잠금 파일에는 새 패키지 한 개가 추가됐고 기존 React와 타입 패키지를 재사용한다. 목록과 ZIP 불러오기, 편집기 및 내보내기의 직접 그린 아이콘을 교체했다. 선택 영역 도형은 유지했다. 공용 선택과 패널 제목의 조작은 기존 React Aria 구성으로 유지하며 새 Provider를 추가하지 않았다.

ESLint, 운영 빌드와 기존 테스트 18개가 통과했다. Chromium에서 1,440px와 390px 화면의 내보내기 패널을 키보드로 열고 닫은 후 포커스가 내보내기 버튼으로 돌아왔으며 두 너비 모두 가로 넘침이 없었다. 메인 JS의 gzip 크기는 461.42kB에서 463.63kB로 변했다.

접근 가능한 이름이 필요한 아이콘 조작을 공용 `IconButton`으로 묶었다. 버튼은 React Aria의 press와 ref 전달을 유지하며 선택 상태나 저장소를 직접 관리하지 않는다. 공용 `Choice`, `PercentSlider`, `PanelHeading`은 선택, 연속 값 조절과 닫기 조작에 재사용한다. 파일 선택은 `FileTrigger`, 파일 확인은 `Modal`과 `Dialog`를 기능 화면에서 조합한다. 자르기 상태에는 `ToggleButton`을 적용할 수 있다. 날짜 선택과 표 편집처럼 캔버스의 작업에 쓰일 조건이 정해지지 않은 유형은 도입 시점을 별도로 검토한다.

Chromium에서 1,440px와 390px 화면의 확대 버튼이 각각 배율을 바꾸는 것을 확인했다. 390px 화면에서 조작 영역은 44×44 CSS px였고 16×16 CSS px SVG 상자의 중심과 일치했다. 두 너비에서 내보내기 닫기 후 포커스 복귀를 다시 확인했다. ESLint, 운영 빌드와 기존 테스트 18개가 통과했다.

당시 적용한 웹 UI 설계와 사용성 평가 기준에 따라 프로젝트 목록, 파일 불러오기, 편집기와 내보내기를 데스크톱과 모바일의 작업 순서에 맞춰 각각 설계한다. 편집 중 선택한 이미지가 보이는지, 패널과 화면 키보드가 작업 영역을 얼마나 가리는지 확인한다. 포커스, 색상 대비, 아이콘 내부 여백과 조작 영역을 따로 확인한다. 테마 토큰에는 요구사항의 주 색상을 사용한다.

현재 `shared/ui/` 구성과 [React Aria 컴포넌트 목록](https://react-aria.adobe.com/getting-started)을 대조한다. 기존 공용 요소로 충족되는 유형, 추가할 유형, 다른 공용 요소를 조합해 구성할 유형과 적용하기 어려운 유형을 구분하고 이유를 남긴다. 현재 사용처가 없는 유형도 서비스에서 재사용할 수 있으면 공용 구성에 포함한다. 아이콘은 목록 이동, 파일 가져오기, 이미지 추가, 내보내기, 선택과 이동, 확대와 축소, 패널 닫기, 부착 방향과 자르기에 필요한 기호를 Lucide 카탈로그에서 대조한다. 도입할 버전과 라이선스, React 호환성 및 Vite 운영 빌드의 전후 크기를 확인한다.

변경 대상은 `shared/ui/`, `shared/styles/`와 각 화면의 조립부다. React Aria의 조합과 슬롯을 기준으로 공용 조작을 재사용한다. 기기별 작업 순서는 화면에서 구성한다. Lucide로 바꾼 조작 아이콘의 기존 SVG와 중복 스타일을 제거한다. 영역 선택 도형과 파일을 생성하는 SVG는 별도로 유지한다. [React Aria 구성](https://react-aria.adobe.com/getting-started)

화면 구성과 공용 요소의 시각 검증에는 TDD를 적용하지 않는다. 대표 화면을 렌더링해 글자와 아이콘 그림의 중심을 비교하고 데스크톱 키보드와 모바일 터치로 포커스, 패널 여닫기와 주요 조작을 확인한다.

현행 화면의 시각 기준을 확인했다. Chromium 1,440×900과 390×844에서 편집기와 PNG 내보내기를 캡처했다. 두 화면에서 확대 도구의 아이콘과 배율, 입력 방식 선택의 Chevron과 글자, 내보내기 제목과 닫기 아이콘의 높이를 비교했다. 이 표본에서 중심 높이를 보정할 부분은 발견하지 않았다. 데스크톱은 사진과 오른쪽 패널을 함께 표시한다. 모바일은 하단 패널이 편집 화면 위에 열린다. 모바일에서 확대 조작의 한 줄을 확보하면서 패널을 스크롤할 수 있도록 전체 보기 버튼은 다음 줄에 놓인다. 모바일 키보드가 열린 상태와 변경된 메모 편집은 3단계와 5단계에서 확인한다.

변경한 공용 아이콘 버튼과 사용처를 검토했다. 닫기와 확대 조작은 공용 버튼을 사용한다. 선택 도구의 눌림 상태와 파일 선택 조합은 각각 해당 화면에서 관리한다. 이 변경으로 추가한 상태 훅이나 ref는 없으며 기존 포커스 복귀 ref는 버튼에 전달한다.


비율 유지와 메모 표시는 공용 React Aria Switch를 사용한다. 스위치의 트랙과 선택, 포커스 및 비활성 스타일은 공용 UI에 둔다. 이미지 추가와 ZIP 불러오기는 파일 하나를 선택하는 공용 FilePicker를 사용한다. 파일 유형, 읽기 오류, 저장과 미리보기는 각 사용처에서 관리한다. 이미지 너비 입력의 편집 중 상태와 여백 입력의 정수 단위가 다르므로 이번 절차에서 하나의 입력으로 합치지 않았다.

Chromium 운영 빌드의 1,440×900 화면에서는 키보드로 이미지를 추가하고 두 스위치를 조작했다. 390×844 화면에서는 같은 절차를 터치로 확인했다. 두 화면에서 편집용 ZIP을 저장하고 불러오기 창에서 대표 이미지를 확인한 뒤 취소했다. 데스크톱에서는 취소 후 불러오기 버튼으로 포커스가 돌아왔다. 새 상태 훅이나 ref 없이 기존 React Aria 상태와 파일 선택을 재사용했다. ESLint, 타입 검사, TypeScript 테스트 25개와 운영 빌드가 통과했다. 나머지 React Aria 유형의 적용 여부는 공용 UI 목록에서 이어서 확인한다.

파일 형식, 내보내기 범위와 메모 부착 방향은 공용 RadioChoices를 사용한다. React Aria가 그룹 이름, 좌우 방향키와 선택 상태를 연결한다. 각 화면은 텍스트 또는 접근 가능한 이름을 붙인 아이콘을 자식으로 배치한다. Chromium 운영 빌드에서 1,440×900 키보드와 390×844 터치로 오른쪽 부착, SVG와 선택 영역 전환을 확인했다. 새 상태 훅과 ref는 추가하지 않았다. ESLint, 타입 검사, 기존 테스트 25개와 운영 빌드가 통과했다.

공식 목록을 사용 상황과 대조했다. Button, FileTrigger, RadioGroup, Select, Slider와 Switch는 공용 요소로 구성했다. Modal과 Tooltip은 창의 수명과 표시 위치를 관리하는 화면에서 조합한다. NumberField와 TextField는 재사용 후보이며 정수 여백과 편집 중 소수점 너비를 같은 저장 시점으로 처리하지 않는다. 날짜, 색상, 계층형 탐색과 목록 가상화는 현재 앱에 해당 조작이 없어 적용 시점을 정하지 않았다.

이름, 이미지 너비와 저장하지 못한 메모는 공용 TextField 배치를 사용한다. 내보내기 여백은 단위를 표시하는 공용 NumberInput으로 구성했다. React Aria가 입력과 레이블을 연결하며 여백의 접근성 이름에는 단위가 포함된다. 입력값을 확정하고 저장하는 시점은 각 화면에서 관리한다. 캔버스 위 메모 입력은 기존 Yjs 연결을 사용한다.

Chromium 운영 빌드의 1,440×900과 390×844에서 이미지 이름과 소수점 너비 210.5px를 저장했다. 두 화면에서 여백을 24px로 변경하면 출력 너비와 높이가 각각 48px 늘었다. 여백 입력은 단위를 포함한 접근성 이름으로 찾을 수 있었다. 공용 입력에는 상태 훅, ref나 저장소 의존성을 추가하지 않았다.

공용 UI 대단원 리뷰에서 라디오 선택의 기본 테두리, 선택 테두리와 포커스 스타일을 한곳에 모았다. 내보내기 행과 부착 방향의 선택색 및 포커스 간격은 각 배치에 맞게 유지한다. 부착 방향 그리드는 항목 수에 맞춰 같은 너비의 열을 만든다. Chromium 1,440×900과 390×844에서 부착 방향과 파일 형식의 캡처를 비교했다. 화살표가 각 조작 영역 가운데에 놓였고, 파일 형식은 데스크톱에서 레이블 옆에, 모바일에서 레이블 아래에 표시됐다. 방향키와 터치로 부착 및 내보내기 범위를 바꾸고 ZIP 불러오기 취소도 확인했다.

새 공용 조작에는 상태 훅이나 ref가 없다. 기존 이미지 ref는 Blob URL을 DOM에 연결하며 파일 불러오기의 ref는 요청 취소에 쓴다. 이름과 너비 입력의 상태는 각각 편집 중인 값과 저장 시점을 관리한다. 목록 조회나 저장된 문서를 별도 상태에 복제하지 않는다.

### 2. 배치 모델과 기존 문서 호환

원본 픽셀로 자른 영역을 배치 프레임과 구분해 저장한다. 네 변의 자르기 계산은 끄는 쪽의 원본 영역만 줄이며 바깥 방향으로 끌어도 확대하지 않는다. 일반 크기 조절은 저장한 원본 영역을 보존한다. 새 ZIP은 버전 2로 쓰고 버전 1은 자르기 정보 없이 읽는다. IndexedDB의 기존 배치는 선택 필드 없이 읽을 수 있으며 store와 인덱스는 유지한다.

자르기 계산과 ZIP 매니페스트 검사를 추가했다. Chromium에서 실제 IndexedDB에 자르기를 저장한 뒤 프레임을 140×80으로 늘렸다. 저장소를 다시 열고 ZIP으로 저장해 복원하자 원본 영역 (20, 0, 80, 80), 프레임 크기와 원본 바이트가 모두 유지됐다. 이 검사는 저장과 ZIP 모듈을 직접 호출했다. Chromium에서 버전 1 ZIP을 실제 읽기 모듈로 열어 100×80 배치와 메모 연결 및 본문 변경분을 복원했다. 같은 브라우저의 두 탭에서 자르기와 JPG 품질 63을 동시에 저장한 뒤 두 값이 모두 남는 것을 확인했다.

메모의 붙은 변은 배치 치수에서 계산하고 저장된 너비와 높이에서 바깥으로 뻗는 값만 사용한다. 네 방향과 두 이미지 크기에서 접점과 두께를 확인했다. 대단원 검토에서 캔버스와 내보내기가 같은 부착 계산을 사용하고 저장 필드를 중복 추가하지 않는 것을 확인했다. 이번 변경에는 상태 훅, ref 또는 새 UI 컴포넌트가 없다. ESLint, 운영 빌드와 테스트 23개가 통과했다. 화면의 원본 크기 상한과 메모 모서리 조절점은 다음 절차에서 교체한다. 캔버스 및 내보내기 연결은 뒤 절차에서 진행한다.

`entities/project/model/`에서 배치 프레임, 비율 유지, 자르기와 늘이기, 부착 방향에 따른 메모 치수 규칙을 정한다. 원본과 배치 치수를 분리해 원본보다 큰 배치를 허용한다. 원본 이미지 수와 픽셀 수의 제한 및 별도의 합성 크기 제한을 유지한다. `app/composition/storage/`와 `app/composition/archive/`에서 기존 IndexedDB 레코드와 버전 1 ZIP을 새 모델로 읽는 조건을 정하고 새 상태의 저장과 복원을 연결한다. 기존 메모 폭이나 높이를 맞닿는 이미지 변에 맞출 때 바깥으로 뻗은 길이, 원문, 숨김과 이미지 연결을 보존한다. 자르기는 비율 유지가 꺼진 상태에서만 활성화할 수 있다. 원본 비율을 유지하면서 프레임을 줄이고 확대는 제한한다. 프레임을 줄일 때는 끄는 변만 안쪽으로 이동하고 맞은편 변을 고정한다. 늘인 이미지에서 자르기를 켜면 프레임의 위치와 치수를 유지한 채 원본 비율로 채운 미리보기를 표시한다. 토글을 켤 때는 문서를 저장하지 않는다. 프레임을 줄이는 드래그가 끝나면 프레임과 보이는 영역을 함께 저장한다. 저장한 자르기 영역은 토글, 비율 유지, 이동, 일반 크기 조절과 독립적으로 유지한다. 프로젝트를 다시 열거나 편집용 ZIP에서 복원할 때도 마지막으로 저장한 영역을 사용한다. 원본 크기 복원 시에는 자르기를 해제한다.

배치와 원본을 분리한 도메인 모델을 기준으로 `records.ts`, `geometry.ts`, `validate-document.ts`와 저장 어댑터를 수정한다. 원본 크기 상한과 고정 비율을 전제하는 공통 검증을 교체한다. 유한한 양수 치수와 유효한 원본 참조 검증은 유지한다. ZIP 쓰기 버전과 읽을 수 있는 버전을 구분해 기존 버전 1을 계속 불러온다. 저장에서는 크기와 자르기처럼 함께 바뀌어야 하는 값을 한 트랜잭션에서 갱신한다. 왼쪽이나 위쪽을 자를 때 바뀌는 프레임 원점은 같은 커밋에 넣고, 다른 탭의 이름, 품질과 메모 수정이 유지되는지 확인한다. 조작 미리보기는 저장본과 별도로 관리한다. [Konva 문서 상태 관리](https://konvajs.org/docs/data_and_serialization/Best_Practices.html), [IndexedDB 트랜잭션](https://www.w3.org/TR/IndexedDB/#transactions)

TDD는 배치 계산과 저장 호환에 적용한다. 실제 모델에 가로와 세로가 다른 이미지와 네 부착 방향을 입력해 조절 축과 접점, 비율을 유지한 확대와 축소, 자르기 중 확대 제한 및 원본 비율 보존을 검사한다. 비율 유지를 켠 상태에서는 자르기를 시작할 수 없는지, 자르기 토글을 끄면 마지막으로 저장한 영역을 유지한 채 일반 크기 조절로 돌아가는지 확인한다. 토글만 켰다가 끄면 저장 전 표시로 돌아오는지 검사한다. 자른 뒤 토글을 끄고 비율 유지 설정을 바꾼 뒤 이미지를 옮기고 확대한다. 프레임의 위치와 크기는 바뀌고, 원본에서 보이는 영역은 그대로인지 확인한다. 원본 크기로 되돌린 뒤에는 원본 전체가 보이는지 확인한다. 기존 ZIP을 실제 불러오기 기능으로 열고 새 편집 상태가 담긴 ZIP을 저장한 뒤 다시 열어 크기, 자르기와 원본 바이트를 비교한다. 실제 IndexedDB를 사용하는 브라우저에서 이전 레코드 재열기와 두 탭의 변경을 확인한다. 같은 속성에는 마지막으로 저장한 값이 표시되어야 한다. 서로 다른 속성의 수정과 메모 병합은 보존한다.

### 3. 선택, 드래그와 메모 직접 편집

이미지 너비의 원본 크기 상한을 제거했다. 비율 유지가 켜져 있으면 현재 프레임의 비율에 맞춰 조절한다. 꺼져 있으면 속성의 너비 입력은 높이를 유지하고 기존 캔버스 모서리 조절은 두 축을 독립적으로 바꾼다. 원본 크기 복원은 원본 치수를 적용하고 자르기 영역을 초기화한다. 캔버스 이미지는 이미 저장된 자르기 영역을 사용한다. 비율 스위치와 배율 슬라이더는 React Aria 조작을 사용하고 저장은 기존 편집 명령을 호출한다. [React Aria Switch](https://react-aria.adobe.com/Switch), [React Aria Slider](https://react-aria.adobe.com/Slider)

변경된 크기 규칙의 테스트가 구현 전 실패하고 구현 후 통과했다. ESLint, 운영 빌드와 기존 검사 포함 23개가 통과했다. 선택 상태를 배치 ID 하나로 변경했다. 이미지와 메모는 동일한 배치로 선택되며, 이미지 속성의 품질 입력도 같은 배치에 연결된다. 터치의 첫 탭과 화면 이동 판정에는 기존 선택 및 포인터 흐름을 유지한다. 변경 후 ESLint, 운영 빌드와 테스트 23개가 통과했다. 이미지와 메모의 맞닿은 선은 이미지 크기를 조절하고 메모의 바깥 변은 메모 두께를 조절하도록 연결했다. 이미지에 메모가 없을 때는 기존 모서리 조절점을 유지한다. 네 방향의 좌표와 비율 유지 검사는 구현 전 실패했고 구현 후 통과했다. Chromium에서 맞닿은 선을 끌어 이미지 높이를 110px에서 130px로 바꾼 뒤 메모의 바깥 변을 끌어 메모 두께만 72px에서 87px로 바뀌는 것을 실제 저장값으로 확인했다. [Konva 드래그](https://konvajs.org/docs/react/Drag_And_Drop.html)

React Aria 토글로 자르기를 연결했다. 비율 유지가 꺼진 배치에서 네 변을 조절할 수 있다. 토글과 미리보기는 편집 화면에 두고, 프레임과 원본 영역은 드래그 종료 시 기존 배치 저장 명령으로 기록한다. Chromium 데스크톱에서 160×120 원본을 160×90 프레임에 놓고 토글만 켰을 때 자르기가 저장되지 않는 것을 확인했다. 오른쪽 변을 40px 안쪽으로 끌어 토글을 끄고 다시 열었을 때 원본 영역 (0, 15, 120, 90)이 유지됐다. [React Aria ToggleButton](https://react-aria.adobe.com/ToggleButton)

Konva의 캔버스 위 DOM 입력 방식에 따라 메모 본문에 React Aria 텍스트 영역을 배치했다. 속성 패널의 메모 입력을 제거하고 기존 Yjs 바인딩, 자동 저장과 실패 시 원문 보존을 재사용한다. 편집을 닫는 중 시작한 저장도 이미지 내보내기와 ZIP 저장 전에 기다린다. 입력 등록과 종료 중 저장 추적은 편집 세션이 맡는다. [Konva 텍스트 편집](https://konvajs.org/docs/sandbox/Editable_Text.html), [React Aria TextArea](https://react-aria.adobe.com/TextArea)

데스크톱 Chromium에서 메모를 더블클릭하고 입력한 본문을 새로고침 뒤 복원했다. Chromium의 390×844 터치 에뮬레이션에서는 속성 패널을 열지 않고 메모를 두 번 탭해 입력에 포커스를 주었다. 입력 직후 편집을 닫고 내보내기를 열었을 때 IndexedDB에 새 본문이 저장돼 있었다. ESLint, 운영 빌드와 기존 검사 24개가 통과했다. 390×844 Chromium 터치 에뮬레이션에서 이미지를 탭해 선택하고 아래에 붙은 메모와 맞닿는 선을 손가락 입력으로 끌었다. 이미지 높이는 110px에서 약 130px로 바뀌었고 비율 유지에 따라 너비도 바뀌었다. 메모 높이는 72px였다. 이어 메모의 아래쪽 바깥 변을 끌자 이미지 치수와 위치는 그대로였고 메모 높이만 약 87px로 바뀌었다. 두 결과는 IndexedDB에서 확인했다. 같은 터치 에뮬레이션에서 160×120px 이미지의 자르기 토글만 켰을 때 자르기 영역이 저장되지 않았다. 오른쪽 변을 40px 안으로 끌자 프레임의 왼쪽 위치를 유지한 채 원본 영역 (0, 0, 120, 120)이 저장됐다. 토글을 끄고 프로젝트를 다시 열어 같은 영역과 프레임을 복원했고, 원본의 오른쪽 파란 영역 대신 남은 빨간 영역이 보이는지 캔버스 픽셀로 확인했다. 모바일 속성 패널이 열리면 패널에 가려져 있던 캔버스 복귀 버튼의 자리를 패널 헤더 닫기 버튼이 맡는다. 패널을 열면 닫기 버튼으로, 닫으면 이미지 속성 버튼으로 포커스가 이동한다. 390×844 Chromium에서 터치와 Enter로 포커스 이동을 확인했다. Chromium 조합 입력으로 ㅎ, 하, 한을 차례로 입력해 한글을 확정한 뒤, 메모를 닫고 프로젝트를 다시 열어 본문을 복원했다. ESLint, 운영 빌드와 테스트 24개가 통과했다. 실제 기기의 화면 키보드와 운영체제 한글 입력기 검증은 남아 있다.

편집기 화면 블록과 편집 기능에서 배치 하나를 기준으로 선택과 조작을 처리한다. 이미지 본체와 이동용 테두리, 이미지와 메모가 만나는 선, 메모의 반대쪽 바깥 변을 각각 끌어 이동과 두 가지 크기 조절을 구분한다. 반대편 고정 변과 포인터 이동량을 확인하고 확대 상태에도 같은 조작 결과가 나와야 한다. 모바일에서 첫 탭을 마쳐 선택하고 다음 드래그로 옮기는 동작, 빈 작업면 이동과 핀치 확대를 보존한다. 두 번 클릭하거나 두 번 탭하면 메모 본문에서 편집한다. 메모 편집 중 선택 변경, 한글 조합 입력과 화면 키보드가 표시된 상태를 확인한다. 데스크톱과 모바일 이미지 속성에 자르기 토글을 연결한다. 비율 유지가 꺼져 있을 때 토글을 켤 수 있는지 확인한다. 데스크톱 Cmd 드래그는 후속 검토 대상으로 둔다. 4:3 사진을 16:9로 늘인 뒤 토글을 켜면 프레임은 그대로이고 사진이 원본 비율로 프레임을 채우는지 확인한다. 토글만 켠 뒤 프로젝트를 다시 열면 기존 배치가 보이고, 변을 안쪽으로 끌어 놓은 뒤 다시 열면 자른 영역이 복원되는지 검사한다. 자르기 좌표의 TDD에서는 위, 아래, 왼쪽, 오른쪽 변을 각각 안쪽으로 끈다. 끄는 변과 같은 쪽의 이미지 내용만 잘리고 맞은편 변의 위치와 그 옆의 이미지 내용이 그대로인지 확인한다. 데스크톱에서 마우스로, 모바일에서 손가락으로 같은 동작을 확인한다.

`selection.ts`의 객체 구분과 관련 분기를 배치 선택으로 바꾼다. `memo-resize.ts`의 모서리 계산과 `canvas-asset.tsx`의 기존 조절점을 변 단위 조작으로 교체한다. `use-viewport.ts`에서는 포인터 시작 지점과 입력의 수를 기준으로 배치 이동, 크기 조절과 화면 이동을 구분한다. 핀치나 포인터 취소로 중단된 드래그는 저장하지 않는지 확인한다. `editor-page.tsx`에서 속성 패널의 메모 입력 배치를 제거하고 기존 메모 입력 모듈을 캔버스 안에서 재사용한다. Yjs 변경분 저장, 한글 조합 입력과 내보내기 전 입력 저장은 유지한다. 배치 ID가 유지되는 동안 선택이나 크기 변경으로 원본 이미지를 다시 디코딩하지 않도록 확인한다. [Pointer Events](https://www.w3.org/TR/pointerevents3/), [React 상태 유지와 초기화](https://react.dev/learn/preserving-and-resetting-state), [Yjs 문서 변경분](https://docs.yjs.dev/api/document-updates)

TDD는 조작 분류와 좌표 변환의 재현 가능한 규칙에 적용한다. 네 방향에서 맞닿은 선과 바깥 변에 각각 동일한 포인터 이동을 입력해 바뀌는 치수, 그대로인 변과 접점을 검사한다. 데스크톱 포인터와 모바일 터치 검증에서는 다른 배치로 전환할 때 기존 테두리가 사라지고 드래그 종료 뒤 저장된 위치 또는 치수가 새로고침 후 복원되는지 확인한다. 메모는 입력이 멈춘 뒤 저장되는지 확인한다.

390×844 Chromium 터치 에뮬레이션에서 이미지와 메모 사이의 변을 끌던 도중 포인터를 취소하거나 두 번째 손가락으로 핀치를 시작했다. 두 경우 모두 IndexedDB의 배치, 메모 치수와 프로젝트 저장 순서가 유지됐다.

3단계 코드 리뷰에서 같은 변 조작 UI가 `EdgeHandle`에 모이고 이미지, 자르기와 메모의 좌표 계산이 각각 분리된 것을 확인했다. 속성 패널 닫기는 공용 `PanelHeading`을 사용하고 치수 조절은 공용 `PercentSlider`를 사용한다. 선택, 자르기 미리보기와 오류 표시는 화면 상태로, 포인터 추적, 포커스와 메모 저장 명령은 ref로 관리한다. 입력 중인 메모와 닫히는 메모는 저장 명령을 호출하는 시점이 달라 각각 추적한다. 메모 입력은 기능 전용 저장 명령을 사용하며 저장소 구현은 앱 구성에서 연결한다. 실제 기기에서는 화면 키보드를 열었을 때 메모 입력 영역으로 접근할 수 있는지도 확인한다.

### 4. 카드, 미리보기와 저장 파일의 배치 일치


목록 카드와 내보내기가 같은 요청 생성 함수에서 저장된 원본 영역과 배치 프레임을 받는다. PNG와 JPG는 원본 영역을 프레임에 그린다. SVG는 프레임 안에 원본 영역을 표시하고 프레임 밖 픽셀을 가린다. 메모는 기존 SVG 텍스트로 유지한다.

Chrome에서 왼쪽이 빨갛고 오른쪽이 파란 120×60px 원본의 왼쪽 절반을 100×30px 프레임에 내보냈다. 출력의 (85, 15)에서 수정 전 PNG와 JPG는 파란색이고 SVG는 투명이었다. 수정 후 세 파일 모두 100×30px였고 같은 지점이 빨간색이었다. 프로젝트 카드와 이미지 요청이 동일한 원본 영역을 전달하는 자동 검사도 추가했다. Chromium 1,440×900에서 같은 자르기를 적용한 100×60px 프로젝트 카드와 전체 내보내기 미리보기를 디코딩했다. UI에서 60×30px 사각형을 그려 선택 영역 미리보기와 다운로드 PNG도 확인했다. 네 결과 모두 비교 지점이 빨간색이었다. 전체 범위 PNG, JPG, SVG 다운로드와 편집용 ZIP 재불러오기 결과는 FSD 대단원 검증에 기록했다. Chromium에서 105×83px 선택 영역을 실제 UI로 그려 PNG, SVG와 JPG를 각각 다운로드했다. 세 형식 모두 자른 이미지와 표시 중인 메모를 렌더링했다. SVG에는 원문이 텍스트 요소로 남았다. 메모를 숨긴 프로젝트에서 같은 영역을 내보냈을 때 세 형식 모두 메모 글자가 없었고 SVG에도 텍스트 요소가 없었다. 이미지 밖에서 PNG와 SVG는 투명했고 JPG는 흰색이었다.

`features/export-image/`와 `app/composition/export/`에서 같은 배치와 자르기 규칙을 목록 카드, 내보내기 미리보기, PNG, SVG와 JPG에 적용한다. 비율을 유지해 자른 이미지와 프레임에 맞춰 늘린 이미지를 전체와 선택 영역에서 비교한다. 숨긴 메모가 합성 결과에서 빠지고 편집용 ZIP에는 원문과 숨김 상태가 복원되는지 확인한다. JPG 흰 배경과 JPG 전용 품질 조작도 회귀 검증에 포함한다.

`features/export-image/model/request.ts`에 보이는 원본 영역을 전달하고 `render.ts`에서 PNG, JPG와 SVG가 같은 원본 영역을 표시하도록 수정한다. SVG는 프레임 비율이 원본과 다를 때 자르기와 늘이기를 구분해 렌더링한다. 목록 카드는 같은 자르기를 적용하되 기존대로 메모를 제외한다. 자르기를 켜기만 한 상태와 드래그를 마친 직후 각각 이미지 내보내기와 ZIP 저장을 실행한다. 미확정 미리보기와 마지막 저장본이 섞이지 않고, 드래그 후 출력에는 저장된 변경이 포함되는지 검사한다. 자른 뒤 토글을 끄고 크기를 조절해 저장한다. 목록 카드와 미리보기, PNG, SVG와 JPG에서 잘린 부분이 다시 나타나지 않는지 확인한다. PNG, SVG와 JPG에 같은 원본 영역이 표시되고, 프로젝트를 다시 열거나 편집용 ZIP을 불러와도 해당 영역과 조절한 크기가 복원되는지 확인한다. [SVG 이미지 요소](https://www.w3.org/TR/SVG2/embedded.html#ImageElement)

TDD는 자르기 영역과 합성 치수에 적용한다. 색 구역이 서로 다른 원본과 비율이 다른 프레임을 사용해 실제 생성한 파일의 치수와 보이는 색 구역을 확인한다. SVG는 텍스트와 잘림을 보존한 채 실제로 렌더링되는지 확인한다. 원본 크기, 맞닿은 메모와 두 내보내기 범위에서도 같은 규칙을 검사한다.

4단계 코드 리뷰에서 카드와 내보내기의 배치 계산이 같은 요청 생성 함수를 사용하고, 미리보기와 다운로드가 같은 Worker 결과를 쓰는 것을 확인했다. 패널 제목, 닫기와 배율 조절은 공용 UI를 사용한다. 포커스 ref와 미리보기 드래그 ref는 각각 버튼 포커스와 이동 중 포인터를 가리킨다. 미리보기 배율은 작업면 배율과 별도로 사용자가 조절하며 문서 좌표를 바꾸지 않는다. 이 검토 범위에서 통합할 UI나 상태 중복은 발견하지 않았다. Chromium 1,440×900의 실제 UI에서 자르기를 켜기만 한 상태의 PNG는 기존 120×40px와 오른쪽 파란 픽셀을 유지했고, 같은 상태에서 저장한 편집용 ZIP에는 자르기 영역이 없었다. 오른쪽 변을 60px 안으로 끈 직후 PNG를 저장하자 60×40px로 줄고 비교 지점은 빨간색이었다. 이어서 저장한 ZIP을 읽었을 때 원본 영역 (0, 10, 60, 40)이 복원됐다.

### 5. 기기별 화면과 렌더링 검증


Chromium 운영 빌드를 1,440×900, 390×844와 320×720에서 열었다. 데스크톱은 속성과 내보내기 패널을 캔버스 오른쪽에 배치했다. 모바일은 하단 패널을 사용했고, 세 크기 모두 가로 넘침이 없었다. Enter로 내보내기를 열고 닫을 때 닫기 버튼과 내보내기 버튼으로 각각 포커스가 이동했다. 모바일 내보내기 헤더는 아이콘으로 표시됐다.

1,440×900과 390×844의 내보내기 화면을 캡처해 제목과 닫기 아이콘, 확대 도구와 배율 숫자의 배치를 비교했다. 모바일에서 미리보기의 전체 보기 버튼이 다음 줄로 내려갔고 터치 화면에도 마우스 입력 방식 선택이 표시됐다. 390×844에서 내보내기 패널 위쪽에 남는 캔버스 영역은 화면 상단부터 약 186px까지였다. 화면 도구의 배치와 이미지가 가려지는 조건은 후속 검증에 포함한다. 모바일 터치 환경의 캔버스에서는 마우스와 터치패드 선택을 숨겼다. Chromium 운영 빌드의 390px와 320px 터치 화면에서 전체 보기가 동작하고 가로 넘침이 없는지 확인했다. 1,440px와 390px 마우스 환경에서는 입력 방식 선택이 표시됐다. ESLint, 타입 검사, 테스트 25개와 운영 빌드가 통과했다.

390×844 Chromium에서 화면 아래에 놓인 이미지가 모바일 속성 패널 뒤에 가려지는 조건을 재현했다. 기존 전체 보기는 패널 뒤 작업면을 포함해서 맞췄다. 패널 상단은 약 287px였고 전체 보기 이후에도 이미지가 약 255~332px에 걸쳤다. 패널이 열릴 때마다 시점을 자동 이동하면 사용자가 맞춘 위치가 바뀐다. 전체 보기를 선택할 때만 보이는 작업면에 맞추도록 했다. 같은 조건에서 이미지가 약 166~243px에 들어와 패널 위에 전부 보였다. ESLint, 타입 검사, 테스트 25개와 운영 빌드가 통과했다.

Chromium 1,440×900 운영 빌드에서 1,920×1,080 그라데이션 PNG 10장과 빈 메모 상자 10개를 5열 2행으로 배치한 ZIP(19,788,306바이트)을 열었다. 휠 확대와 축소를 18회 요청하고 프레임 콜백 간격을 조건별 세 번 기록했다. CPU 제한 없이 내보내기 패널 닫힘 조건의 95백분위는 13.8~14.1ms, 패널을 열어 PNG를 생성하는 조건에서는 13.4~14.3ms였다. CPU를 12.1배 제한하면 각각 14.3ms와 26.7~27.7ms였다. 패널 열기와 미리보기 대기 시간이 후자의 측정 구간에 포함되므로 차이를 Worker만의 비용으로 볼 수 없다. 패널을 열지 않은 첫 제한 없음 실행과 마지막 12.1배 실행의 최대 간격은 각각 160.2ms와 225.7ms였다. 최초 진입, 화면 이동, 배치 이동, 크기 조절, 자르기와 메모 입력의 새 측정은 남아 있다.

390×844 Chromium 터치 에뮬레이션에서도 같은 1080p 10장 배치로 핀치 확대를 조건별 두 번 실행했다. 두 접점의 간격을 72px에서 120px로 늘렸고 모든 실행에서 캔버스 배율이 바뀌었다. 예비 측정의 95백분위는 CPU 제한 없음에서 패널 닫힘 159.2~160.0ms, PNG 미리보기 생성 14.2~14.3ms였고, 12.1배 제한에서는 각각 14.1~14.3ms와 27.5~39.1ms였다. 실행마다 확대율을 초기화하지 않아 시작 배율이 4%에서 126%까지 달랐다. 미리보기 대기 시간도 포함됐으므로 수치는 조건별 성능 차이의 근거로 사용하지 않는다. 같은 390×844 터치 조건에서 전체 보기로 초기화한 뒤 4%에서 6%로 확대하는 핀치를 조건별 세 번 반복했다. 모든 실행은 첫 터치 직전부터 650ms 동안 프레임 간격을 수집했고, 미리보기 완료를 기다리는 시간은 별도로 처리했다. 95백분위는 CPU 제한 없음에서 패널 닫힘 14.0~14.1ms, PNG 미리보기 생성 14.1~14.3ms였다. CPU 12.1배 제한에서는 각각 14.2ms와 14.3~26.7ms였다. 12.1배의 PNG 조건에서 최대 간격은 26.7~52.7ms였다. 측정에는 제스처 직후에도 남은 고정 구간이 포함되며, 패널과 Worker의 비용은 분리하지 않았다.

같은 1080p PNG 10장 배치를 전체 보기로 초기화하고 화면 이동 도구로 90px 이동했다. Chromium 운영 빌드의 1,440×900 마우스와 390×844 터치에서 각 CPU 조건을 세 번 실행했다. 12회 모두 캔버스 픽셀에서 이미지의 왼쪽 위치가 24px에서 114px로 바뀌었다. 650ms 관측 구간의 프레임 간격 95백분위는 CPU 제한 없음에서 데스크톱 14.1~14.2ms, 모바일 14.0~14.1ms였다. CPU 12.1배 제한에서는 각각 14.2~14.4ms와 14.2~26.1ms였다. 모바일 제한 조건의 최대 간격은 66.3ms였다. 이 측정은 내보내기 패널을 닫은 상태에서 진행했다.

같은 1080p PNG 10장과 빈 메모 상자 배치를 저장한 뒤 운영 빌드의 프로젝트 URL에 직접 진입했다. 탐색 시작부터 서로 다른 첫 번째와 열 번째 원본 이미지가 캔버스의 `drawImage`에 전달될 때까지를 Chromium에서 조건별 세 번 측정했다. 1,440×900에서 CPU 제한 없이 첫 호출은 52.7~115.1ms, 열 번째는 52.9~115.2ms였다. CPU 12.1배 제한에서는 각각 634.6~708.6ms와 636.2~708.7ms였다. 390×844 터치 에뮬레이션에서 CPU 제한 없이 각각 49.1~113.8ms와 63.2~133.7ms였고, 12.1배 제한에서는 592.5~614.0ms와 595.4~614.1ms였다. 같은 브라우저 프로필에서 반복 탐색해 캐시를 초기화하지 않았다. 이 기준은 그리기 호출 시각이며 화면 합성이나 물리 화면 표시 시각을 포함하지 않는다.

1080p PNG 10장과 메모 상자가 있는 Chromium 운영 빌드에서 선택한 이미지 한 장을 좌우로 60px씩 끌었다. 데스크톱 1,440×900 마우스와 모바일 390×844 터치를 CPU 제한 없음과 12.1배 제한에서 세 번씩 측정했다. 12회 모두 IndexedDB에서 요청한 위치 변경을 확인했다. 입력 직전부터 650ms 동안 프레임 간격의 95백분위는 데스크톱에서 제한 없음 13.9~14.2ms, 12.1배 제한 14.1~14.3ms였고, 모바일에서 각각 14.1ms와 14.1~14.3ms였다. 최대 간격은 제한 조건에서 데스크톱 26.6ms, 모바일 27.4ms였다. 내보내기와 겹치지 않는 조건이다.

Chromium 운영 빌드의 1080p PNG 10장 배치에서 첫 이미지의 비율 유지를 끄고 초기 프레임을 1,920×150px로 배치했다. 아래 메모와 맞닿는 변을 약 35px씩 위아래로 끌었다. 데스크톱 1,440×900과 모바일 390×844 터치에서 CPU 조건별로 세 번씩 실행했고, 12회 모두 IndexedDB의 이미지 높이가 요청한 만큼 바뀌었다. 650ms 구간의 프레임 간격 95백분위는 CPU 제한 없음에서 데스크톱 14.6~14.9ms, 모바일 13.6~15.0ms였다. 12.1배 제한에서는 각각 15.0~15.2ms와 15.1~15.3ms였다. 제한 조건의 최대 간격은 데스크톱 26.7ms와 모바일 15.3ms였다. 이 측정에서 메모 두께와 이미지 너비는 별도로 수집하지 않았다.

1080p PNG 10장 배치에서 첫 이미지 프레임을 160×90px로 설정하고 자르기 모드에서 오른쪽 변을 매번 10px씩 안으로 끌었다. Chromium 운영 빌드의 1,440×900 마우스와 390×844 터치에서 CPU 제한 없음과 12.1배 제한으로 세 번씩 실행했다. 12회 모두 IndexedDB에서 왼쪽 위치가 유지되고 프레임과 원본 영역의 너비가 줄어든 것을 확인했다. 650ms 구간의 프레임 간격 95백분위는 데스크톱에서 제한 없음 14.9~15.0ms, 12.1배 제한 15.1ms였고 모바일에서는 각각 14.9~15.1ms와 15.1~15.2ms였다. 제한 조건 최대 간격은 데스크톱 26.8ms, 모바일 28.4ms였다. 앞선 자르기에서 남은 영역을 다음 실행에 사용했으므로 CPU 영향을 같은 시작 치수에서 비교한 결과로 해석하지 않는다.

1080p PNG 10장과 메모가 있는 Chromium 운영 빌드에서 메모를 직접 열어 본문을 한 번씩 교체하고, 입력 직전부터 1,100ms 동안 프레임 간격을 측정했다. 내보내기는 닫은 상태였다. 1,440×900과 390×844 터치 에뮬레이션에서 CPU 조건별 세 번씩 실행했다. 12회 모두 IndexedDB에 본문 변경분을 한 건씩 추가했고, 각 화면을 새로고침해 마지막 본문이 복원되는지 확인했다. 95백분위는 제한 없음에서 데스크톱 13.9~14.5ms, 모바일 13.8~14.9ms였다. CPU 12.1배 제한에서는 각각 15.1~15.2ms와 14.8~15.0ms였고 최대는 양쪽 모두 15.4ms였다. 입력 자동화로 본문을 교체했으며 실제 화면 키보드와 운영체제 한글 조합 입력 시간은 포함하지 않았다.

확정된 공용 UI와 아이콘을 목록, 불러오기, 편집 속성과 내보내기에 연결한다. 공용 UI는 `shared/ui/`에서 관리하고 페이지에 고유한 배치는 각 페이지에서 구성한다. 데스크톱과 모바일 운영 빌드에서 화면을 캡처해 광학 정렬, 작업면 가림, 키보드 포커스와 터치 영역을 확인한다. 대단원 마지막 검토에서 공용 요소의 중복을 확인하고 같은 역할의 구현을 통합한다.

편집기 헤더, 이미지 속성 및 내보내기의 기기별 조립 위치를 점검한다. 공용 표시와 조작은 재사용하고 기기마다 다른 조작 순서는 해당 화면에서 관리한다. 기존 저장, 내보내기, 탭 간 반영과 포커스 복귀를 새 화면에서도 검증한다.

렌더링과 시각 검증에는 TDD를 적용하지 않는다. 1080p PNG 열 장과 메모가 있는 문서를 처음 열 때와 화면 이동, 배율 변경, 배치 이동, 크기 조절, 자르기와 메모 입력 중의 프레임 기록을 비교한다. 내보내기 Worker가 동시에 동작하는 조건도 확인한다. 조작 중 이미지 소실, 깜빡임과 치수 되돌아감을 확인하고 변경 전후의 양쪽 기기 조건을 구분해 남긴다. 긍정적인 변화가 확인되면 [정량 개선 기록](requirements.md#정량-개선-기록)에 따라 증상, 원인, 조사한 대안과 선택 이유를 함께 남긴다. 이 절차와 저장 및 출력 회귀 검증을 마친 뒤 남은 화면 통합과 배포 전 확인으로 이동한다.

5단계 코드 리뷰에서 캔버스가 속성 패널의 DOM ID를 전역으로 조회하던 부분을 수정했다. 페이지가 조립하는 패널의 DOM 참조를 캔버스에 연결한다. 패널 참조는 보이는 영역 계산에 사용하고 닫기 버튼 참조는 포커스 이동에 사용한다. 작업면 배율과 출력 미리보기 배율은 서로 다른 조작을 제공하므로 별도로 관리한다. 포인터 추적용 ref는 렌더링 없이 현재 조작을 기록하고 화면에 그리는 선택 영역은 별도 상태로 관리한다. 화면별 조작과 기존 공용 버튼 및 슬라이더를 비교했고 새 공용 요소가 필요한 중복은 발견하지 않았다. 390×844 Chromium에서 전체 보기 후 이미지가 약 166~243px에 그려지고 패널은 약 287px에서 시작하는 것을 다시 확인했다. ESLint, 타입 검사, 테스트 25개와 운영 빌드가 통과했다.

## 구현 전 ESLint 설정

상태: 완료. 캔버스 패키지의 lint와 TypeScript 검사 및 빌드가 통과했다. 조립부 외부의 `idb` 직접 import는 거부되고 조립부의 import는 허용된다.

[코드 구조](requirements.md#코드-구조)에 따라 기능 코드를 작성하기 전에 새 앱의 `eslint.config.mjs`를 구성한다. 지원 버전을 확인한 뒤 React Hooks의 `rules-of-hooks`, `static-components`와 해당 버전에서 지원하는 컴포넌트 및 Hook 팩토리 검사를 설정한다. FSD 참조 방향, 슬라이스 내부 접근, 구체 어댑터 직접 import는 파일 범위를 제한한 `no-restricted-imports`와 필요한 경우 경로를 해석하는 경계 규칙으로 검사한다. 별칭과 상대 경로를 모두 고려하며 조립부의 허용 범위를 지정한다. [React 정적 컴포넌트 검사](https://react.dev/reference/eslint-plugin-react-hooks/lints/static-components), [ESLint import 제한](https://eslint.org/docs/latest/rules/no-restricted-imports)

TDD는 적용하지 않는다. 기존 ESLint CLI로 적용 설정을 확인하고 필요한 경우 표준 입력으로 허용 및 금지 사례의 판정을 확인한다. 별도 스크립트나 픽스처는 추가하지 않는다. 직접 컴포넌트 호출이나 동적 import처럼 설정한 규칙이 잡지 못하는 형태와 모듈 책임, Props 전달, 상태의 기준 위치는 검토에서 확인한다. 폼과 서버 데이터 전용 규칙은 해당 도구를 채택한 절차에서 다시 검토한다.

설정이 완료되려면 ESLint의 `--print-config`에서 UI, 모델과 조립부에 의도한 규칙이 적용돼야 한다. 표준 입력을 사용한다면 화면의 구체 어댑터 import와 렌더링 중 컴포넌트 정의는 거부되고, 하위 슬라이스의 공개 API와 조립부의 구체 어댑터 import는 허용되는지 확인한다. 별칭과 상대 경로가 같은 대상에 닿는 경우도 확인한다. 설정으로 판정하지 못하는 항목은 해당 기능 절차의 검토에 포함한다. [ESLint CLI](https://eslint.org/docs/latest/use/command-line-interface)

## 캔버스 테스트의 TypeScript 전환

기존 테스트 파일 5개를 TypeScript로 전환했다. Node 테스트 러너와 Vite 모듈 로딩을 유지하고, 테스트용 TypeScript 설정을 패키지의 타입 검사에 연결했다. 타입 검사와 ESLint가 통과했고 기존 테스트 25개를 모두 실행해 통과했다.

[테스트 코드 요구사항](requirements.md#테스트-코드)을 적용한다. 다음 테스트 코드 변경에 앞서 `apps/canvas/tests/`의 기존 `.test.mjs` 파일을 `.test.ts`로 전환한다. 배치와 뷰포트 좌표, 자르기, 합성 치수, 숨긴 메모와 ZIP 호환 검사의 시나리오와 판정 기준을 유지한다.

현재 앱 TypeScript 설정은 `src`만 검사한다. 테스트용 TypeScript 설정에서 `tests/`와 Node 타입을 다루고, 테스트 입력과 기대값에 사용하는 앱 타입을 검사한다. 현재 Node 테스트 러너와 Vite 모듈 로딩은 그대로 사용할 수 있는지 확인한다. 테스트 실행과 타입 검사에서 동일한 테스트 파일을 발견하고, 기존 테스트가 모두 실행되며, 잘못된 타입의 입력을 검사에서 잡는지 확인한다. 이 전환에는 별도 동작 테스트를 추가하지 않는다.

## 각 절차의 착수와 완료 기준

다음 기준은 앞으로 진행하는 모든 대단원과 세부 절차에 적용한다. 각 절차를 시작하기 전에 최신 [요구사항 전체](requirements.md)를 읽는다. 특히 [코드 구조](requirements.md#코드-구조)를 기준으로 이번에 바꿀 동작과 그대로 유지할 동작을 확인한다. 대단원 시작 시 한 번 확인했어도 다음 세부 절차에 들어가기 전에 다시 확인한다.

1. 작업할 파일마다 맡는 일과 FSD 레이어를 확인한다. `app`은 초기화, 라우팅과 의존성 조립을, `pages`는 라우트별 화면 조립을 맡는다. `widgets`는 기존 `features`, `entities`, `shared`의 슬라이스 진입 API를 먼저 확인한다. 기능 동작이나 공유 모델을 화면 파일에 추가하기 전에 이를 맡는 하위 모듈을 찾는다. 추가, 수정, 통합, 분리, 삭제할 파일과 호출부를 확정한 뒤 작업한다.
2. UI를 건드리는 절차는 `apps/canvas/src/shared/ui/index.tsx`와 사용처를 먼저 확인한다. 기존 React Aria 공용 컴포넌트를 재사용하거나 확장할 수 있는지 살피고, 필요한 조작이 빠져 있으면 React Aria에서 제공하는 유형을 먼저 검토한다. 추가하거나 바꾸는 컴포넌트의 Props는 별도 타입 또는 인터페이스로 선언한다. 모델이나 설정만 다루는 절차에서는 UI 변경이 없음을 확인한다. 캔버스에 그리는 도형과 조절점은 기존 Konva 구현의 재사용 여부를 확인한다.
3. 세부 절차마다 TDD 적용 여부를 정한다. 적용할 때는 테스트 파일, 입력, 관찰할 동작과 기대값을 플랜에 적는다. 테스트 이름과 단언만으로 검증하는 동작을 알 수 있어야 한다. 실제 모델이나 연결 지점을 실행하고 입력이 바뀌면 결과도 검증할 수 있게 한다. 통과할 값만 돌려주는 대역이나 검증에 쓰이지 않는 fixture, 객체, 스크립트를 추가하지 않는다.

절차마다 공식 문서에서 적용할 패턴과 동작을 확인하고, 추가하거나 수정할 코드와 제거, 통합 또는 분리할 코드를 정한다. 컴포넌트에 의존성 주입과 제어 역전이 필요한지 절차당 한 번 판단한다. 브라우저 저장소와 같은 외부 동작을 조립부에서 연결하고, 화면 컴포넌트 테스트에서는 실제 사용자 조작과 관찰 가능한 상태를 검증한다. 저장 동작 자체는 실제 IndexedDB 통합 테스트로 확인한다. 대단원 코드 리뷰에서 중복된 `useState`, `useEffect`, `useMemo`, `useCallback`, `useRef`를 찾고 각 ref의 용도를 확인한다. [React useRef](https://react.dev/reference/react/useRef)

대단원 종료 리뷰에서는 기존 컴포넌트와 새 컴포넌트의 역할, 조작과 상태 표현을 비교한다. 같은 역할과 변경 이유를 가진 중복은 통합하고 기존 사용처의 동작을 확인한다. 화면별 역할이 다른 경우에는 해당 화면에 둔다.

컴포넌트를 추가하거나 변경할 때 각 Props를 받는 곳에서 화면 표시, 판단 또는 조작에 직접 사용하는지 확인한다. `pages`와 `widgets`에서 하위로 넘기기만 하는 값과 콜백은 직접 사용하는 컴포넌트에 연결한다. 화면 영역을 채우기 위한 별도 JSX Props를 발견하면 해당 영역의 조립 책임을 확인하고 `children`이나 명시적인 하위 컴포넌트로 조립한다. 코드 리뷰에서 화면 조립, 조작과 기능 상태를 맡는 컴포넌트의 책임과 변경 이유를 확인한다. [프런트엔드 개발 가이드](https://nwlee.com/codes/frontend.md)

작업 전 대상 슬라이스와 추가, 수정, 제거할 파일을 확인한다. 기존 파일을 확장할 때는 기존 코드와 변경할 코드가 같은 책임을 맡고 같은 이유로 변경되는지 확인한다. 외부 동작을 연결하는 절차는 필요한 기능, 주입하는 곳, 실제로 호출하는 곳을 정한다. 상태를 추가하는 절차는 원본 상태를 변경하는 곳과 그 값에서 표시값을 구하는 곳을 정한다. 사용처가 하나여도 기능 코드는 책임에 맞는 하위 레이어에 두고, 이름은 상위 경로의 역할을 되풀이하지 않는다.

각 절차의 마지막에 변경한 import, Props, Context와 상태 위치를 한 번 검토한다. Props는 받는 곳에서 소비하는 값과 호출하는 함수로 제한한다. 화면 합성은 `children`과 명시적 하위 컴포넌트로 표현한다. 깊은 하위 트리에서 값을 공유해야 Context를 추가하며, 주입 접근 훅은 현재 기능을 반환하는 일만 맡는다. 렌더링 중 컴포넌트 타입을 만들거나 컴포넌트 함수를 직접 호출하는 곳이 없는지 확인한다. 발견한 문제를 해결하고 기존 검사와 해당 절차의 동작 검증을 통과하면 절차를 마친다. [React 상태 공유](https://react.dev/learn/sharing-state-between-components), [FSD 공개 API](https://feature-sliced.design/docs/reference/public-api)

React Hook Form, TanStack Query, Zustand와 서버·클라이언트 분리 규칙은 해당 도구나 실행 환경을 채택한 절차에서 적용한다. React Hook Form을 채택하면 폼 수명과 필드별 구독을 확인하고 편집 모델과 같은 값을 계속 복제하지 않는지 검토한다. 서버 조회를 추가하면 쿼리 키와 취소 신호, 캐시 갱신, 성공 데이터의 표시용 파생과 입력 검증을 각각 확인한다. 현재 로컬 조회에는 라우터 로더와 주입된 저장소를 사용한다.

## FSD 파일 구성과 의존성 조립

상태: 파일 배치와 주입 위치를 확정했다. 라우터와 목록 슬라이스의 초기 진입점을 사용하며, 저장소와 Worker의 연결은 해당 기능을 구현할 때 추가하고 검증한다.

[코드 구조](requirements.md#코드-구조)에 따라 `app`은 라우트, Provider와 브라우저 구현을 연결하고 `pages`는 라우트별 레이아웃을 조립한다. 화면 블록은 `widgets`, 사용자 기능은 `features`, 문서 모델과 편집 규칙은 `entities`, 도메인과 무관한 UI와 도구는 `shared`에 둔다. 사용 화면 수와 관계없이 같은 기준을 적용한다. 하위 레이어의 진입 API를 사용하며 기존 ESLint가 상위 레이어 참조, 슬라이스 내부 파일 접근과 순환 참조를 잡는지 확인한다. [FSD 레이어](https://feature-sliced.design/docs/reference/layers), [FSD Public API](https://feature-sliced.design/docs/reference/public-api)

`app/composition/`에서 IndexedDB, ZIP과 Worker 구현을 Provider 및 라우터에 연결한다. 데이터 읽기와 쓰기 규칙, ZIP 매니페스트 해석과 이미지 합성은 해당 기능이나 모델에서 맡는다. 브라우저의 일반 기능을 감싸는 도구는 `shared`에서 관리한다. 타입은 해당 기능을 호출하는 하위 슬라이스에서 정의하고 앱 조립부는 필요한 구현을 주입한다. [React Router의 라우트 객체](https://reactrouter.com/start/data/route-object)

이 절차에는 별도 TDD를 적용하지 않는다. 기능 절차의 테스트에서 조립된 실제 동작을 확인한다. 통합 단계에서 레이어 방향, 슬라이스 내부 파일 우회, 순환 참조, 다른 앱의 소스 참조가 없는지 확인한다.

조립부 검토에서는 목록 조회, 프로젝트 읽기 및 저장, ZIP 읽기 및 쓰기, 이미지 출력의 소비자가 각각 사용하는 기능만 받는지 확인한다. 조립부가 구성한 저장소와 Worker의 수명은 컴포넌트 렌더링과 분리한다. 구현체를 바꿀 때 UI와 문서 모델의 import 또는 구현이 바뀌어야 한다면 의존성 연결을 다시 검토한다.

## 목록 헤더와 조작 시안 확정

상태: 헤더와 카드 그리드의 표시 구조를 구현했다. Chromium의 360px와 1053px 화면에서 헤더 하나, 문구 없는 직사각형과 가로 넘침이 없는 것을 확인했다. 새 프로젝트와 불러오기는 각 절차에서 동작을 연결한다. 카드가 화면에 들어오면 저장된 이미지와 메모 배치를 기존 합성 Worker로 읽어 긴 변 최대 320px의 PNG를 표시한다. 목록을 벗어나면 진행 중 요청을 취소하고 표시 URL을 해제한다. Chromium 운영 빌드에서 640×320px 이미지와 메모가 담긴 카드가 320×196px로 표시됐고, 이미지 너비를 줄인 뒤 목록으로 돌아오자 320×116px로 갱신됐다. 출력 너비가 13,096px인 배치는 내보내기 저장이 비활성화됐고 목록에서는 320×2px 미리보기가 표시됐다. 카드 미리보기는 축소할 캔버스 치수로 검사하고, 이미지 저장은 실제 파일의 치수로 검사한다. iPhone 15를 에뮬레이션한 WebKit 영구 프로필에서 393px 너비에 헤더 하나와 문구 없는 직사각형이 표시됐다. 프로젝트 카드의 320×196px 미리보기와 편집 시각을 확인했고 가로 넘침은 없었다. 새 프로젝트 아이콘의 흰색과 붉은 배경의 계산 대비는 3.50:1, 조작 영역은 44×44 CSS px였다. 데스크톱 Chromium에서는 Tab으로 새 프로젝트와 불러오기에 차례로 접근했고 각각 2px 포커스 윤곽선을 확인했다.

목록 헤더와 로고 자리 표시는 `pages/projects/ui/`에 둔다. 캔버스 헤더는 `pages/editor/ui/`에 둔다. 공통 아이콘 버튼은 `shared/ui/`, 테마 토큰은 `shared/styles/`에서 관리한다.

[로컬 프로젝트 관리와 UI 검토 기준](requirements.md#로컬-프로젝트-관리)을 적용한다. 목록 전용 헤더 왼쪽에는 문구 없는 직사각형을 두고, 오른쪽에는 새 프로젝트와 불러오기 아이콘 버튼을 배치한다. 본문은 캔버스 미리보기, 프로젝트 이름과 마지막 편집 시각을 담은 카드 그리드로 구성한다. 도움말과 설정은 [백로그](requirements.md#백로그)에서 관리한다. [Carbon 버튼 지침](https://carbondesignsystem.com/components/button/usage/), [W3C 버튼 패턴](https://www.w3.org/WAI/ARIA/apg/patterns/button/)

TDD는 적용하지 않는다. 데스크톱과 모바일에서 카드의 미리보기와 제목이 읽히고 가로 넘침이 없는지 확인한다. 직사각형 안에 문구가 없는지, 버튼에 접근 가능한 이름이 있는지 확인한다. 클릭과 터치에서 기본 테두리가 나타나지 않고 키보드에서는 포커스 표시가 한 겹으로 보이는지 확인한다. 붉은 배경과 흰색 계열 아이콘의 대비를 실제 적용 색으로 확인한다. [W3C 포커스 표시](https://www.w3.org/WAI/WCAG22/Understanding/focus-visible.html), [W3C 비텍스트 대비](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html)

편집기와 내보내기 입력을 연결할 때 클릭, 터치와 Tab 이동을 확인한다. 기존 입력 테두리의 색이나 굵기로 포커스를 표시하며 두 겹 테두리나 레이아웃 이동이 없는지 확인한다. 버튼과 입력의 상태 색은 `shared/styles/`의 테마 토큰으로 관리하고 JSX의 색상 리터럴을 점검한다.

헤더 버튼은 이름, 상태와 실행 콜백만 사용한다. 목록 페이지가 새 프로젝트 및 불러오기 동작을 연결하고, 공통 아이콘 버튼은 라우터나 저장소를 가져오지 않는지 확인한다. 목록과 편집기 헤더를 비교해 실제 동작과 변경 이유를 공유하는 요소만 공통화한다.

## 프로젝트 목록과 로컬 저장

상태: 빈 프로젝트 생성과 조회를 연결했다. 프로젝트, 원본, 배치와 메모 배치 정보는 하나의 트랜잭션으로 추가하고 삭제한다. Chromium에서 v1 프로젝트 보존, 다시 열었을 때 원본 바이트와 메모 연결 복원, 잘못된 참조 거부와 중복 메모 저장의 롤백을 확인했다. 배치 삭제 후 공유 원본 보존, 마지막 참조 삭제 후 원본 정리와 프로젝트 간 삭제 격리도 확인했다. 편집 화면에서 호출하는 연결은 편집기 절차에서 추가한다.

이미지 이동과 크기 조절 중에는 미리보기를 갱신하고, 조작을 완료하면 최종 값을 저장한다. 취소한 조작은 저장하지 않는다. 메모는 마지막 입력 이후 짧은 대기 시간을 두고 변경분을 저장한다. 입력이 이어지면 대기 시간을 다시 시작하고, 한글 조합이 끝난 뒤 저장을 예약한다. 구체적인 대기 시간은 연속 입력과 저장 요청 횟수를 확인해 정한다.

편집기 연결 뒤에는 드래그 중 저장 순서가 바뀌지 않고 완료 후 최종 위치 또는 크기가 한 번 저장되는지 확인한다. 메모는 연속 입력 중 저장을 미루고 입력을 멈추면 마지막 내용이 저장되는지 확인한다. 두 경우 모두 새로고침 후 커밋한 값을 복원한다.

목록 화면의 레이아웃은 `pages/projects/`에서 조립하고 목록 표시와 조작은 목록 위젯과 관련 기능에 둔다. 프로젝트 식별자와 문서 데이터는 `entities/project/model/`, 저장소 구현은 `app/composition/storage/`, 목록과 편집기 로더 연결은 `app/router/`에서 관리한다.

[로컬 프로젝트 관리](requirements.md#로컬-프로젝트-관리)와 라우팅 결정에 따라 목록과 편집 화면을 연결한다. 조회와 화면 이동은 React Router의 로더 및 오류 처리를 사용한다. 목록의 빈 상태, 조회 중, 조회 실패와 존재하지 않는 프로젝트를 구분한다. [React Router 경로 객체](https://reactrouter.com/start/data/route-object)

IndexedDB의 필드, 키와 인덱스는 [로컬 프로젝트 저장 스키마](references/local-storage-schema.md)를 기준으로 정의한다. 각 레코드는 하나의 대상을 나타내며 목록과 편집 화면에서 필요한 값을 조회해 조합한다.

`app/composition/storage/`에서 `idb`로 데이터베이스를 열고 조회, 저장과 버전별 업그레이드를 처리한다. `DBSchema`로 store별 키와 레코드 타입을 정의한다. 읽은 레코드는 저장된 버전에 맞게 검증하고, 쓰기는 `tx.done`이 완료된 뒤 성공으로 처리한다. [idb 문서](https://github.com/jakearchibald/idb)

- `projects`는 프로젝트 식별자, 제목, 수정 시각과 마지막으로 저장한 변경 순서를 관리한다.
- `assets`는 프로젝트에 속한 원본의 식별자, 파일 유형, 원본 크기와 `Blob`을 관리한다. 같은 원본을 다시 배치해도 같은 프로젝트 안에서는 기존 원본 레코드를 참조할 수 있다.
- `placements`는 프로젝트와 원본을 참조하며 좌표, 배치 크기, 겹침 순서와 개별 품질 설정을 관리한다.
- `memos`는 배치한 이미지를 참조하며 부착 위치, 너비와 높이를 관리한다. 텍스트 동시 편집에 필요한 변경 기록은 메모 식별자로 연결한 별도 store에서 관리한다.

목록 조회는 원본 이미지까지 읽지 않는다. 프로젝트별 배치와 배치별 메모를 식별자와 인덱스로 조회한다. IndexedDB는 참조 무결성을 자동으로 검사하지 않으므로 저장 구현에서 참조 대상의 존재와 같은 프로젝트에 속하는지를 확인한다.

프로젝트 생성 및 ZIP 불러오기는 프로젝트, 원본, 배치와 메모를 한 쓰기 트랜잭션에서 저장한다. 배치나 프로젝트를 삭제할 때는 관련 레코드도 같은 트랜잭션에서 정리한다. 남은 배치가 참조하는 원본은 보존한다. 트랜잭션이 완료된 뒤에만 목록이나 성공 상태에 반영한다. [IndexedDB object store와 트랜잭션](https://www.w3.org/TR/IndexedDB-3/#transaction-construct)

TDD를 적용한다. 실제 브라우저의 IndexedDB를 사용하는 저장소 통합 테스트에서 프로젝트, 원본, 배치와 메모를 저장한다. 연결을 닫고 다시 열어 프로젝트 목록과 문서를 조회하고 원본 바이트, 배치와 메모 연결을 확인한다. 저장과 조회가 구현되기 전에는 복원 검사가 실패해야 한다. 라우터를 연결한 뒤에는 존재하지 않는 프로젝트 주소에서 목록으로 돌아갈 수 있는지 확인한다.

첫 스키마에서는 빈 DB에 필요한 store와 인덱스가 생기고 프로젝트를 저장할 수 있는지 확인한다. 실제 스키마 변경이 생기면 이전 지원 버전에서 현재 버전으로 바로 열기, 변환 중단 후 기존 버전과 레코드 보존, 이전 탭의 연결 때문에 업그레이드가 대기했다가 연결 종료 후 재개되는 상황을 검증한다. [IndexedDB 업그레이드 트랜잭션](https://www.w3.org/TR/IndexedDB-3/#upgrade-transaction-construct)

**IndexedDB 이전 버전의 복원 확인.** 과거 커밋의 스키마에 맞춰 버전 1, 2와 3의 레코드를 브라우저에 저장하고 현재 버전 4의 목록과 편집기에서 열었다. 버전 1과 2의 ISO 시각은 같은 시각을 가리키는 밀리초 단위 타임스탬프로 변환됐고 버전 3의 시각은 유지됐다. 버전 2와 3에서 복원한 원본 바이트, 이미지 배치와 메모 부착 정보는 다시 저장한 ZIP과 일치했다. 버전 2 프로젝트에 메모 본문을 입력한 뒤 ZIP을 불러오자 별도 프로젝트에 해당 본문이 나타났다.

버전 2의 정상 레코드 다음에 잘못된 시각을 읽는 조건에서 업그레이드가 중단됐다. 먼저 읽은 프로젝트의 ISO 시각, 데이터베이스 버전과 object store가 보존됐다. 잘못된 시각만 수정한 뒤 원본과 배치를 다시 열었다. 이전 탭이 연결을 유지한 조건에서는 목록에 로딩이 표시됐고, 연결을 닫자 새로고침 없이 대기 중이던 목록이 열렸다. 코드 검토에서 시각 변환과 object store 추가가 같은 업그레이드 트랜잭션에 포함되는 것을 대조했다. Chromium, Firefox와 Playwright WebKit에서 [브라우저 테스트 다섯 개](../../../apps/canvas/tests/browser/storage-upgrade.test.ts)가 통과했다.

전체 검사에서는 ESLint, 타입 검사, 단위 테스트 65개와 Chromium 브라우저 테스트 41개가 통과했다.

로더의 목록 결과를 별도 Context나 스토어에 복제하지 않는다. 목록 항목은 표시할 프로젝트 요약과 실행할 조작만 받는다. 저장소 구현에서 저장을 완료한 뒤 목록 조회 결과가 갱신되는지, 오류 안내와 목록 항목이 직접 IndexedDB를 호출하지 않는지 확인한다.

실제 IndexedDB에서 다른 프로젝트의 원본을 참조하는 배치와 존재하지 않는 배치에 붙인 메모의 저장을 각각 시도한다. 저장이 거부되고 다시 열었을 때 기존 레코드와 저장 순서가 유지되는지 확인한다.

브라우저 통합 테스트에서 관련 레코드 중 일부를 쓴 뒤 트랜잭션이 중단되는 상황을 재현한다. 다시 조회했을 때 새 프로젝트가 목록에 없어야 하며, 기존 프로젝트의 배치와 원본을 계속 읽을 수 있어야 한다. 같은 원본을 참조하는 배치 두 개 중 하나를 삭제한 뒤 남은 배치의 원본과 메모가 복원되는지도 확인한다.

## 여러 탭에서 수정 반영

상태: IndexedDB v4에 메모 변경분을 저장하고 메모를 삭제하면 함께 정리한다. Chromium 두 탭에서 알림 직후 조회, 저장한 Yjs 변경분으로 본문 복원과 동일 변경 ID의 재시도를 확인했다.

이미지 위치와 크기 및 메모 크기 수정 명령을 추가했다. 각 수정은 트랜잭션에서 최신 값을 읽어 요청한 항목만 바꾼다. 편집 명령은 저장 순서 갱신과 커밋 알림을 공유한다. Chromium 두 탭에서 동시에 바꾼 이미지 위치와 크기가 모두 남고 같은 위치나 메모 크기의 수정은 마지막 커밋 값이 남는 것을 확인했다. 잘못된 크기와 삭제된 배치의 저장도 거부했다.

편집 화면의 라우터 로더가 프로젝트와 하위 레코드를 같은 읽기 트랜잭션에서 가져온다. 새 저장 알림이나 화면 복귀를 감지하면 로더를 다시 실행한다. Chromium 두 탭에서 제목 갱신과 이전 알림 무시를 확인했다. 알림 없이 커밋한 제목은 `visibilitychange`를 발생시켜 재조회하는 것을 확인했다. [React Router 재검증](https://reactrouter.com/api/hooks/useRevalidator)

기존 메모의 입력을 `Y.Text`에 연결했다. Chromium 두 탭에서 한 탭의 삭제와 다른 탭의 삽입이 합쳐지고 포커스와 다시 연 탭의 본문이 유지되는 것을 확인했다. 조합 이벤트를 발생시켜 다른 탭의 변경이 한글 조합이 끝난 뒤 반영되는 것도 확인했다. 저장 명령을 한 번 실패시키는 모델 검사에서 동일 변경 ID로 재시도한 뒤 새 입력도 저장했다.

다른 탭이 배치를 삭제하면 저장하지 못한 메모는 열린 편집 화면에서 읽기 전용으로 표시한다. Chromium에서 자동 저장 대기 중인 입력과 조합 중인 입력을 각각 삭제해, 입력을 복사할 수 있고 배치는 되살아나지 않음을 확인했다. 조합 검사는 합성 이벤트를 사용했다.

**Android Gboard 조합 중 다른 탭의 저장과 삭제.** Android 14 에뮬레이터의 Chrome 113에서 같은 프로젝트를 두 탭에 열었다. 첫 탭에서 기존 메모 끝에 두벌식 `ㅎ`을 입력한 상태로, 두 번째 탭에서 운영 저장 명령을 호출해 메모 앞에 `앞 `을 추가했다. 첫 탭이 저장 알림을 받은 뒤 750ms 동안 입력란의 초점과 `ㅎ`이 유지됐고, 첫 탭의 조합은 IndexedDB에 기록되지 않았다. 이어서 `한`을 조합해 공백으로 확정하자 두 수정이 `앞 BASE한 `으로 합쳐졌고 저장 순서가 한 번 증가했다.

첫 탭에서 `ㄱ`을 새로 조합하는 동안 두 번째 탭에서 같은 이미지의 배치를 삭제했다. 첫 탭의 읽기 전용 `저장하지 못한 메모`에 조합 중인 글자를 포함한 본문이 표시됐고, 키보드로 전체 문장을 선택할 수 있었다. 이미지 배치와 메모, 저장된 변경분은 IndexedDB에서 제거됐고 편집 주소를 새로고침해도 복원되지 않았다.

대단원 코드 리뷰에서 조합 시작 전에 예약된 자동 저장을 취소하고 조합이 끝나면 다시 예약하도록 수정했다. 탭을 다시 조회할 때는 메모마다 이미 적용한 변경 ID를 건너뛴다. Chromium 두 탭에서 조합 중 저장 순서가 유지되고 조합 종료 뒤 한 번 증가하는 것을 확인했다. 메모의 두 ref는 각각 입력 요소와 연결 객체를 가리킨다. 입력 상태와 로더 데이터의 중복 저장은 발견하지 않았다.

편집 동작과 병합 규칙은 `entities/project/model/`에 두고, 트랜잭션과 탭 간 알림은 `app/composition/storage/`에서 연결한다. 편집 기능이 입력과 드래그를 처리하고 편집기 위젯이 여러 화면 블록에서 쓰는 선택 상태를 공유한다.

두 탭에서 같은 대상의 위치나 크기를 바꾸면 IndexedDB에서 마지막으로 커밋된 값을 표시한다. 위치의 X와 Y는 한 묶음으로, 크기의 너비와 높이는 한 묶음으로 저장한다. 한 탭이 위치를 바꾸고 다른 탭이 크기를 바꾸면 두 수정이 모두 남는다.

각 저장은 `projects`와 수정할 object store를 포함하는 하나의 `readwrite` 트랜잭션에서 처리한다. IndexedDB는 같은 object store를 쓰는 트랜잭션을 순서대로 실행한다. 트랜잭션 안에서 프로젝트와 대상의 최신 레코드를 읽고, 요청에 포함된 값만 적용한다. 대상이 삭제됐으면 저장을 거부한다. 변경된 레코드와 1을 더한 프로젝트 저장 순서를 같은 트랜잭션으로 커밋한다. 이 순서가 어느 값이 마지막으로 저장됐는지를 결정한다. 탭의 시각이나 알림 도착 순서는 판정에 사용하지 않는다. [IndexedDB 트랜잭션 실행 순서](https://www.w3.org/TR/IndexedDB-3/#transaction-scheduling)

메모마다 Yjs 문서의 `Y.Text`에 삽입과 삭제를 적용한다. 자동 저장 시 메모 ID와 변경 ID로 바이너리 변경분을 기록하고 프로젝트 저장 순서를 같은 트랜잭션에서 갱신한다. 재시도에는 같은 변경 ID를 사용한다. 이미 저장한 변경의 재시도는 성공으로 처리하며 저장 순서를 올리지 않는다. 탭을 다시 열면 저장된 변경분을 적용해 본문을 복원한다. [Yjs 변경분 문서](https://docs.yjs.dev/api/document-updates)

트랜잭션의 `complete` 이벤트 이후에만 `BroadcastChannel`로 프로젝트 ID와 저장 순서를 알린다. 트랜잭션이 중단되면 변경과 저장 순서가 함께 취소된다. 알림을 보내지 못해도 성공한 저장은 유지한다. [트랜잭션 완료 이벤트](https://developer.mozilla.org/en-US/docs/Web/API/IDBTransaction/complete_event)

같은 프로젝트를 편집하는 탭은 현재 반영한 저장 순서보다 높은 알림을 받으면 프로젝트의 저장 순서와 변경된 값을 같은 읽기 트랜잭션에서 가져온다. 조회가 완료될 때 이미 더 최신 저장본을 반영했다면 이전 조회 응답을 무시한다. 새로 탭을 열거나 숨겨진 탭이 다시 표시되면 알림과 무관하게 저장 순서를 확인한다. 다른 탭의 변경을 화면에 반영하는 과정에서는 다시 저장하거나 알림을 보내지 않는다.

드래그 미리보기, 한글 조합 중인 입력과 아직 저장하지 못한 변경은 화면 갱신과 별도로 유지한다. 현재 편집 화면에서는 저장에 실패한 변경을 다시 저장할 수 있게 유지한다. 다른 탭이 대상을 삭제한 경우에도 열린 편집 화면에서 미저장 입력을 회수할 수 있어야 한다. [HTML BroadcastChannel 표준](https://html.spec.whatwg.org/multipage/web-messaging.html#broadcasting-to-other-browsing-contexts), [Yjs 변경 데이터 문서](https://docs.yjs.dev/api/document-updates)

TDD를 적용한다. 편집 화면을 연결하기 전에는 같은 브라우저 컨텍스트의 두 페이지에서 실제 저장 모듈을 호출해 병합, 커밋 순서와 롤백을 검증한다. 아래 시나리오 중 화면과 입력 상태를 확인하는 검사는 편집 화면과 저장 동작을 연결한 뒤 실행한다. 이미지별 품질을 변경하는 검사는 품질 동작을 확정하고 구현한 뒤 실행한다. [Playwright의 여러 페이지 사용](https://playwright.dev/docs/pages#multiple-pages)

- 한 탭은 이미지를 옮기고 다른 탭은 같은 이미지의 품질을 바꾼다. 두 탭과 다시 연 프로젝트에서 위치와 품질이 모두 유지되는지 확인한다. 다른 이미지에 동시에 적용한 수정도 각각 확인한다.
- 두 탭이 같은 저장본을 연 상태에서 같은 이미지를 서로 다른 위치로 옮긴다. 한 탭의 저장이 완료된 뒤 다른 탭의 저장을 진행하도록 제어한다. 두 탭과 다시 연 프로젝트에 두 번째로 커밋된 X와 Y가 함께 표시되는지 확인한다. 같은 이미지의 크기와 메모 크기도 이 순서로 검사한다. 두 번째 트랜잭션이 중단된 경우에는 첫 번째 값이 남아야 한다.
- 새 저장본을 표시한 탭에 같은 알림과 이전 저장 순서의 알림을 전달한다. 위치나 크기가 이전 값으로 돌아가지 않고 받는 탭에서 재저장과 알림이 발생하지 않는지 확인한다. 저장과 조회는 실제 IndexedDB에서 실행하고 테스트는 알림 전달 순서만 바꾼다.
- 같은 본문을 연 두 탭에서 각각 문자열을 삽입하거나 삭제한다. 두 탭과 다시 연 프로젝트에서 같은 본문을 확인한다. 같은 변경을 재시도하거나 알림을 중복 전달해도 본문이 중복되지 않고 저장 순서가 한 번만 증가하는지 확인한다. 실패한 트랜잭션의 알림이 다른 탭에 도착하지 않는지도 검증한다. 실제 입력에서는 원격 변경이 도착해도 포커스와 한글 조합이 유지되는지 확인한다.
- 변경 알림을 받지 못한 탭을 다시 표시한다. 빠진 저장 내용을 따라잡고 그 탭의 미저장 수정도 반영하는지 확인한다. 알림 누락은 전달만 차단해 재현하고 IndexedDB 읽기와 쓰기는 실제 구현을 사용한다.
- 한 탭에서 배치를 삭제한 뒤 다른 탭이 이전 상태로 저장한다. 배치가 되살아나지 않고, 삭제 전에 그 탭에서 입력한 미저장 메모를 회수할 수 있는지 확인한다.

## 캔버스 편집과 메모 부착

상태: 이미지 배치 너비를 원본 비율과 크기 상한에 맞춰 계산한다. 메모는 선택한 이미지 변의 중앙에 맞춰 배치한다. 두 이미지 비율과 네 부착 방향에서 이동과 크기 변경 뒤 메모가 이미지에 닿는지 검사했다.

Konva에서 저장된 원본 이미지와 메모를 표시하고 같은 그룹으로 이동한다. 이미지 선택은 속성 패널의 메모 입력과 연결한다. 드래그가 끝나면 위치만 저장한다. Chromium에서 이미지 픽셀 표시, 드래그한 위치의 저장과 새로고침 후 복원, 360px 화면에서 가로 넘침이 없는 것을 확인했다. [Konva 드래그](https://konvajs.org/docs/react/Drag_And_Drop.html)

편집 화면에서 이미지를 추가하면 브라우저가 해석한 이미지 크기로 배치한다. 원본과 배치를 함께 커밋하고 다른 탭에 알린다. Chromium에서 PNG 원본 바이트 보존, 다른 탭 반영, 새로고침 후 표시와 손상된 이미지의 저장 거부를 확인했다.

선택한 이미지 모서리의 조절점과 속성 패널의 너비 입력을 연결했다. 드래그하는 동안 이미지와 메모 위치를 함께 계산하고 조작을 마치면 크기를 저장한다. Chromium에서 축소, 새로고침 후 복원, 원본 크기 상한 및 숫자 입력 저장을 확인했다.

선택한 이미지에 메모를 추가하고 속성 패널에서 부착 방향을 고를 수 있다. Chromium 두 탭에서 같은 배치에 메모 추가를 다시 요청해도 한 개만 남고, 변경한 방향이 다른 탭과 새로고침 후에도 유지됨을 확인했다. 이미지와 메모는 같은 모서리 조절점 컴포넌트를 사용한다. 메모의 너비와 높이는 부착 방향을 유지하며 변경한다. 네 방향의 좌표 계산과 Chromium에서 아래에 붙인 메모의 드래그 저장 및 새로고침 후 재조절을 확인했다.

대단원 리뷰에서 편집 명령의 저장 후 재조회를 통합하고, 같은 탭의 메모 자동 저장 후에도 문서를 다시 읽도록 연결했다. Chromium에서 이미지 선택을 바꿔도 각 메모의 입력이 유지되고, 메모 자동 저장 후 캔버스의 본문이 갱신되며 포커스가 유지됨을 확인했다. 두 탭의 메모 병합도 다시 확인했다. 상태 훅과 ref는 선택, 조작 미리보기, DOM과 입력 연결 객체의 수명에 따라 검토했다. 실제 모바일 조작과 한글 IME, 시안 비교는 화면 통합에서 확인한다.

Konva 화면과 속성 패널은 편집기 위젯에서 구성하고 이미지와 메모 조작은 편집 기능에서 관리한다. 저장과 불러오기에서도 유지해야 하는 이미지 크기와 메모 부착 규칙은 `entities/project/model/`에서 관리한다.

[이미지 배치](requirements.md#이미지-배치), [메모 부착](requirements.md#이미지에-붙이는-메모)과 당시의 속성 조작 요구사항을 구현한다. 편집 문서를 상태의 기준으로 두고 Konva 화면과 우측 속성 패널이 같은 선택 및 배치 정보를 사용한다. 메모 입력은 브라우저의 텍스트 입력을 사용한다. 드래그로 바뀌는 값과 숫자로 정확히 지정할 값을 나눠 데스크톱과 모바일에서 확인한다. [Konva 저장 지침](https://konvajs.org/docs/data_and_serialization/Best_Practices.html), [속성별 조작 조사](references/property-controls.md)

TDD를 적용한다. 배치 규칙은 서로 다른 비율의 이미지와 네 부착 방향으로 검증한다. 이미지 이동과 크기 조절, 메모 너비와 높이 변경 뒤 같은 이미지와 접한 변이 유지되고 두 영역이 겹치지 않아야 한다. 축소 후 원본 크기로 복원할 때 원본 비율과 상한이 유지되는지도 확인한다. 실제 브라우저에서는 한 이미지를 이동한 뒤 다른 이미지를 선택해 메모와 속성이 해당 이미지로 바뀌는지 확인한다. 규칙이 연결되기 전에는 경계값이나 선택 대상이 기대와 달라 실패해야 한다.

확정된 좌표, 크기와 메모는 문서 모델에서 읽는다. 드래그 중 값이 필요하면 일시적인 미리보기로 관리하고 완료 시 문서 변경으로 확정한다. Konva 노드나 속성 패널이 확정된 값을 따로 관리하지 않는지 확인한다. 이미지 선택을 바꾼 뒤 이전 이미지의 메모나 품질 설정이 새 선택에 반영되지 않아야 한다.

## 편집용 ZIP 저장과 불러오기

[편집용 파일로 저장](requirements.md#편집용-파일로-저장)에 명시된 네 한도를 저장과 불러오기 양쪽에 적용한다. ZIP 파일 크기와 압축 해제 후 항목 합계, 원본 수와 총 원본 픽셀을 각각 검사한다. 불러오기에서 한도 초과가 확인되면 새 프로젝트를 만들기 전에 중단한다.

[1080p PNG 10장 측정](references/editable-file-format.md#1080p-png-10장-측정)에서는 공개 PNG를 두 집합에서 10장씩 무작위로 골라 CPU 제한 조건에서 각각 두 번 측정했다. 더 큰 ZIP은 30.39 MB였으며 불러오기 확인 뒤 첫 이미지 표시는 최대 2.88초였다.

Chromium에서 총 픽셀 한도에 도달하고 ZIP 용량 한도에 가까운 PNG 10장 프로젝트를 저장한다. 다운로드한 ZIP을 목록에서 미리 보고 새 프로젝트로 연다. 원본 바이트, 이미지 배치와 메모 원문을 확인한다. 저장과 불러오기에서 각 한도를 넘는 입력을 거부하는지도 확인한다. [저장과 복원 검증 결과](references/editable-file-format.md#한도에-가까운-zip의-저장과-복원)

구현분 코드 리뷰에서 불러오기 파일명, 검증 결과와 진행 상태를 한 상태로 통합했다. 취소 신호, 파일 입력과 모달 조작의 ref는 수명이 달라 분리했다. Chromium에서 취소, 미지원 버전과 누락된 원본 거부, 정상 파일 재선택과 새 프로젝트 복원을 다시 확인했다.

파일 치수 검사와 캔버스 원본 표시는 이미지 디코딩과 객체 URL 정리를 공유한다. 치수 검사는 불러오기가 취소되면 디코딩 중에도 이미지 소스와 URL을 해제한다. 캔버스는 원본을 표시하는 마지막 컴포넌트가 제거될 때 해제한다. Chromium에서 ZIP 원본의 디코딩 완료를 보류한 채 취소했을 때 변경 전에는 URL을 읽을 수 있었다. 변경 후에는 Chromium, Firefox와 Playwright WebKit에서 디코딩이 끝나기 전에도 URL을 읽을 수 없었다. 같은 ZIP을 다시 선택하자 42×30px 대표 이미지가 표시됐고 새 프로젝트로 복원할 수 있었다.

데스크톱에서 Pixel 7을 에뮬레이션한 Chromium과 iPhone 15를 에뮬레이션한 WebKit으로 터치 저장, 확인 창 취소, 파일 오류 안내와 새 프로젝트 복원을 확인했다. 이 검사는 모바일 화면과 조작을 확인한다. 모바일 실기기에서의 성능 측정은 [백로그](requirements.md#백로그)에 둔다.

상태: ZIP 쓰기 모듈과 편집기 다운로드를 연결했다. 저장 버튼을 누르면 열려 있는 메모의 변경을 먼저 저장한 뒤 최신 문서로 파일을 만든다. Chromium에서 다운로드 파일명, 자동 저장 대기 중이던 메모 원문, 스키마 버전, 배치와 무압축 원본 바이트를 확인했다.

편집 파일의 첫 스키마는 버전 `1`이다. ZIP에 형식 식별자와 편집 상태를 담은 JSON 및 별도의 원본 이미지 항목을 둔다. 기존 지원 버전을 읽을 수 있는지는 실제 파일을 불러와 확인한다. [편집 파일 형식 조사](references/editable-file-format.md#형식-식별-버전과-불러오기)

**이전 ZIP과 미지원 ZIP 검증.** 현재 Chromium 운영 빌드에서 첫 스키마에 맞춰 만든 버전 1 ZIP을 별도 프로젝트로 열었다. 이미지 배치와 메모 본문을 확인하고 다시 저장했을 때 버전 2 매니페스트에서 위치, 치수, 품질과 메모 연결을 확인했다. 원본 PNG 291바이트는 불러오기 전과 일치했다. 같은 내용의 버전 3 ZIP에서는 앱이 지원하지 않는 버전임을 알리고 불러오기를 비활성화했다. 취소 뒤 기존 프로젝트 한 개가 유지됐다.

**과거 저장 코드로 생성한 ZIP 복원.** 이미지 이름을 기록하기 전과 기록한 뒤의 버전 1 저장 코드(`5547a249`, `38badb8a`)를 각각 실행해 원본 PNG 두 장과 메모 두 개를 담았다. Chromium, Firefox와 Playwright WebKit에서 두 ZIP을 열고 버전 2로 다시 저장했다. 매니페스트에서 이미지 배치의 원본 참조를 따라 비교했을 때 원본 이름과 바이트가 일치했다. 배치 위치, 치수, 겹침 순서, JPG 품질과 메모 원문, 크기, 부착 방향도 유지됐다. 이미지 이름을 기록한 ZIP은 현재 속성 화면에도 같은 이름이 표시됐다. 이미지 시각과 자르기 정보가 없던 배치는 다시 저장해도 두 필드가 생기지 않았다.

같은 ZIP의 스키마 번호만 `3`으로 바꾸자 세 브라우저 모두 미지원 버전 안내를 표시하고 미리보기와 불러오기를 막았다. 취소한 뒤 목록에 새 카드가 생기지 않았고, 원래 버전 1 ZIP을 다시 선택하면 각각 별도 프로젝트로 열렸다.

읽기 모듈은 형식과 버전, 항목 이름, 원본 이미지와 문서의 참조를 확인한다. 검증한 문서는 새 식별자를 사용하며 저장은 호출부가 실행한다. Chromium에서 쓰기 모듈로 만든 ZIP을 읽어 기존 프로젝트와 같은 이름의 새 프로젝트를 저장했다. 원본 바이트, 배치와 메모 연결 및 원문을 복원했다. 목록의 확인 창은 파일명과 대표 이미지를 보여준다. Chromium에서 실제 다운로드 파일의 미리보기, 취소 후 포커스 복귀, 손상된 ZIP의 거부, 확인 후 새 프로젝트와 메모 복원을 검증했다. 확인 창을 닫으면 ZIP 읽기에 취소 신호를 전달한다. Chromium에서 진행 중인 읽기가 취소 오류로 종료되는 것을 확인했다. 미지원 정수 버전은 별도로 안내하고 불러오기를 비활성화한다. 버전 1만 지원하던 빌드에서 Chromium으로 당시 미지원 버전 2 ZIP과 원본 이미지 항목이 빠진 ZIP을 각각 거부하고 기존 프로젝트를 보존하는 것을 확인했다. 같은 화면에서 정상 파일을 다시 선택하면 새 프로젝트로 복원된다. Chromium에서 원본을 기록하는 중 IndexedDB 트랜잭션을 강제로 중단했다. 기존 프로젝트만 남고 같은 확인 창에서 다시 시도하면 새 프로젝트가 복원되는 것을 확인했다.

Chrome DevTools의 Performance 패널에서 CPU 제한을 보정한다. 동일한 빌드와 기존 세 작업량을 사용해 CPU 제한 없음, 중급 모바일, 저사양 모바일 조건에서 반복 측정한다. 네트워크 제한은 끄고 조건별 CPU 배율과 반복 횟수를 기록한다. [Chrome DevTools CPU 제한 보정](https://developer.chrome.com/docs/devtools/settings/throttling/)

저장 버튼을 누른 뒤 다운로드 완료까지, 파일을 선택한 뒤 미리보기까지, 불러오기 확인 뒤 첫 이미지 표시까지의 시간을 각각 잰다. ZIP 크기, 압축 해제 후 총량, 항목 수와 원본 픽셀 수를 함께 기록한다. 프레임 간격과 입력 지연을 구분하고, JS 힙과 브라우저 메모리 사용량을 따로 기록한다. [Chrome DevTools 메모리 측정](https://developer.chrome.com/docs/devtools/memory-problems)

데스크톱에서는 ZIP 쓰기와 읽기, 다운로드, 미리보기와 편집 재개를 세 작업량으로 측정했다. 프레임 간격, Chromium 프로세스 RSS 및 포인터 이벤트 전달 시간을 표본으로 기록했다. 이 기록을 CPU 제한 없음 조건의 비교 자료로 사용한다. CPU 제한 예비 측정도 기록했다. CPU 조건별 두 번의 순차 측정에서 59.40 MB와 237.50 MB 파일의 긴 화면 공백을 다시 확인했다. 저사양 조건에서 더 가벼운 작업량의 입력 지연과 JS 힙을 추가 측정했다. 5.14 MB 작업의 추가 측정에서는 약 600 ms의 프레임 공백이 클릭 이벤트 전달 전에 발생했다. 편집 화면이 안정된 상태에서는 59.40 MB 저장이 259~260 ms였고 불러오기 확인 뒤 첫 이미지 표시는 7.47~7.59초였다. 같은 해상도의 이미지 6장과 9장을 추가로 비교했다. [중간 작업량 비교](references/editable-file-format.md#이미지-6장과-9장의-작업량-비교) [편집 화면 표시 후 저장 측정](references/editable-file-format.md#편집-화면-표시-후-저장-시작) [클릭 시점 비교](references/editable-file-format.md#저장-클릭과-프레임-공백의-시점-비교) [소용량 ZIP 측정](references/editable-file-format.md#저사양-cpu-조건의-소용량-zip-측정) [CPU 제한 순차 재측정](references/editable-file-format.md#cpu-제한-순차-재측정) [CPU 제한 예비 측정](references/editable-file-format.md#cpu-제한-예비-측정) [데스크톱 ZIP 처리 시간](references/editable-file-format.md#데스크톱-zip-처리-시간)

ZIP 생성은 저장소에서 읽은 문서를 전달받은 Worker가 처리한다. Chromium에서 다운로드 및 불러오기를 다시 검증했다. 237.50 MB 파일을 저장 버튼으로 다운로드할 때 화면 공백을 관측했으나 단계별 실행에서는 재현하지 못했다. [단계별 프레임 간격](references/editable-file-format.md#zip-저장-단계별-프레임-간격)

불러오기 창과 확인 상태, ZIP 읽기와 쓰기는 프로젝트 가져오기 및 저장 기능에 둔다. 저장 동작은 편집기에서 시작한다. 앱 조립부는 ZIP 실행 환경을 연결하고 각 화면에는 필요한 읽기 또는 쓰기 동작을 주입한다.

[편집용 파일](requirements.md#편집용-파일로-저장)과 [불러오기 창](requirements.md#로컬-프로젝트-관리)을 연결한다. 파일 검증과 새 프로젝트 생성을 분리한다. 파일 이름과 미리보기를 `프로젝트 불러오기` 창에 표시하고 `불러오기`로 확정한다. 별도의 새 프로젝트 안내 문구는 생략한다. 모달을 닫으면 호출 지점으로 포커스를 돌린다. [편집 파일 형식 조사](references/editable-file-format.md), [W3C 모달 패턴](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/)

TDD를 적용한다. 실제 편집 파일을 저장해 같은 이름의 기존 프로젝트가 있는 목록에서 불러온다. 확인 전 목록이 바뀌지 않고, 확인 후 별도 프로젝트가 생성되며 기존 프로젝트와 원본 바이트, 메모 연결이 보존되는지 확인한다. 취소하거나 필수 원본이 빠졌거나 지원하지 않는 스키마 버전의 ZIP을 열었을 때는 새 항목이 생기지 않아야 한다. ZIP 처리와 목록 반영을 연결하기 전에는 복원 시나리오가 실패해야 한다.

불러오기 동작을 연결하는 곳은 주입받은 ZIP 읽기와 프로젝트 생성 기능을 호출한다. 미리보기와 확인 버튼은 검증 결과와 실행 콜백을 받는다. 창에서 zip.js, 프로젝트 저장소 또는 범용 DI 조회에 직접 접근하지 않는지, 검증이 끝나기 전에 쓰기 동작에 도달할 수 없는지 확인한다.

## 캔버스 화면 이동과 확대

Chromium에서 선택 전 이미지 위 드래그로 화면이 이동하고, 손가락을 뗀 뒤 선택된 이미지만 별도 드래그로 이동해 새로고침 후에도 좌표가 유지되는지 확인했다. 두 손가락 핀치, 마우스 휠 확대, 터치패드 입력 방식에서의 스크롤과 전체 보기 복귀도 확인했다. 포인터 아래 좌표와 터치 이동 대상은 모델 테스트에서 검사한다. 화면 상태와 활성 입력은 수명에 따라 상태와 ref로 관리하며 드래그 취소 처리를 공유한다.

시점 변경 전후의 파일 비교는 [배포 전 필수 확인](#배포-전-필수-확인)의 Safari 검증에 기록했다. 데스크톱 실제 터치패드에서 두 손가락을 밀어 시점을 옮기고 손가락을 모으거나 벌려 확대율을 바꾸는 검증은 남아 있다. 모바일 실기기 검증은 [백로그](requirements.md#백로그)에 둔다.

기존 터치패드 확대는 수정 키가 포함된 `wheel`을 처리했다. macOS Safari가 핀치에 전달하는 제스처를 `src/widgets/editor-canvas/model/use-viewport.ts`의 작업면에서 받아 기존 확대 계산에 연결했다. `gesturechange`의 누적 배율은 직전 값과의 비율로 적용한다. 제스처가 진행되는 동안 수정 키가 포함된 휠 이벤트의 확대 처리를 건너뛴다. 당시에는 터치패드 모드에서만 제스처 리스너를 등록했다. 코드 검토에서 휠과 제스처가 같은 배율 계산을 사용하는지 확인했다. ESLint, 타입 검사, 기존 테스트 43개와 운영 빌드가 통과했다. 실제 Safari 터치패드에서 두 입력의 전달 순서와 캔버스 및 페이지 확대율은 별도로 확인한다. [WebKit의 macOS 핀치 이벤트 기록](https://bugs.webkit.org/show_bug.cgi?id=233141)

[캔버스 화면 이동과 확대](requirements.md#캔버스-화면-이동과-확대)에 따라 마우스와 터치패드 선택 UI를 제거한다. 화면의 이동량과 확대율은 문서 좌표 및 저장 상태와 분리해 캔버스 조작을 맡는 하위 모듈에서 관리한다. 마우스 휠과 터치패드의 두 손가락 스크롤이 같은 이벤트 형태로 전달되는 경우를 포함해 지원 브라우저의 입력을 비교한다. 같은 편집 화면에서 두 장치를 번갈아 쓰며 휠 확대, 스크롤 이동, 핀치 확대가 입력 모드 변경 없이 각각 작동하는지 확인한다. [입력 방식 조사](references/canvas-navigation.md) [Konva 포인터 기준 확대](https://konvajs.org/docs/sandbox/Zooming_Relative_To_Pointer.html) [Konva 멀티터치 확대](https://konvajs.org/docs/sandbox/Multi-touch_Scale_Stage.html)

캔버스 전체 보기에는 기존 공용 아이콘 버튼과 Lucide 아이콘을 사용한다. 데스크톱과 모바일에서 배율 도구 옆을 배치 후보로 검토한다. 실제 화면에서 버튼을 쉽게 찾을 수 있는지, 이미지나 메모를 가리는지, 배율 숫자와 아이콘의 시각적 중심이 맞는지 확인한다. 전체 보기를 누르면 화면 밖으로 이동한 이미지와 메모가 작업면에 다시 들어오는지 확인한다.

전체 보기 아이콘은 확대 버튼 옆에 둔다. 데스크톱은 상단에, 모바일은 작업면 아래에 배율 도구를 표시한다. 두 화면에서 아이콘과 숫자의 중심 높이를 확인했다. Chromium에서 1440px, 390px, 320px 화면에 전체 보기를 적용하자 배율이 125%에서 100%로 돌아왔다. 320px에서 가로 스크롤은 생기지 않았다. 내보내기 패널에서도 미리보기와 형식 선택을 확인했다.

Chromium 운영 빌드의 터치패드 모드에서 작업면에 Safari 제스처와 같은 형태의 합성 이벤트를 보냈다. 누적 배율 1.5와 2를 차례로 보내자 캔버스 표시가 100%에서 150%, 200%로 바뀌었다. 그 사이에 넣은 Ctrl+휠은 150%를 유지했고 종료 뒤 같은 휠은 200%를 244%로 바꿨다. 입력 방식 버튼에 보낸 제스처 시작 이벤트의 기본 동작은 취소하지 않았다. 이 검사는 앱의 이벤트 처리만 확인했다. macOS 입력 장치의 이벤트 전달 순서와 Safari의 페이지 배율은 확인하지 않았다.

좌표 변환과 입력 전환에 TDD를 적용한다. 이동한 화면에서 포인터를 기준으로 확대해도 포인터 아래 문서 좌표가 유지돼야 한다. 확대율이 다른 화면에서 이미지를 끌면 화면 이동량을 문서 좌표로 변환한 값이 저장돼야 한다. 두 번째 손가락이 닿거나 터치가 취소되면 진행 중인 이미지 조작이 의도치 않게 저장되지 않아야 한다. 내보내기 절차에서는 같은 문서를 서로 다른 화면 위치와 확대율에서 저장해 결과의 치수와 내용이 같은지 확인한다.

모바일에서는 이미지 선택 여부와 드래그 시작 지점에 따라 이동 대상을 정한다. 아무 이미지도 선택하지 않은 상태에서 이미지 위를 끌면 화면 위치만 바뀌는지 확인한다. 이미지를 터치한 채 움직이지 않으면 손가락을 떼기 전까지 선택이 확정되지 않아야 한다. 손가락을 뗀 뒤 선택한 이미지를 다시 끌면 화면 위치는 그대로이고 이미지와 메모가 함께 이동해야 한다. [W3C 포인터를 뗄 때 동작 확정](https://www.w3.org/WAI/WCAG22/Understanding/pointer-cancellation.html#up-event-activation-or-completion)

브라우저에서 마우스, 터치패드와 모바일 터치로 각각 확인한다. 캔버스 밖의 스크롤, 메모 입력 중 Space, 손가락 하나에서 두 개로 전환했다가 떼는 경우, 화면 밖으로 이동한 작업을 전체 보기로 다시 찾는 경우를 포함한다. 자동화한 입력과 실제 기기에서 확인한 입력을 구분해 기록한다.

입력 방식 선택 UI를 제거했다. 핀치 신호를 우선 처리하고, 일반 휠의 방향과 단위 및 증분을 이용해 이동과 확대를 구분한다. 표준 WheelEvent는 마우스와 터치패드를 구별하는 값을 제공하지 않는다. 두 장치의 이벤트 값이 같으면 현재 분류기는 같은 동작을 적용한다. 최근에 사용한 장치나 입력 모드는 저장하지 않는다. [W3C WheelEvent 정의](https://w3c.github.io/uievents/#interface-wheelevent)

Chromium 운영 빌드에서 합성 이벤트를 한 편집 화면에 차례로 보냈다. 휠 입력으로 배율이 100%에서 127%로 바뀌었다. 이어서 두 손가락 밀기에 해당하는 입력을 보내자 이미지의 화면 위치가 이동했고 배율은 127%였다. 핀치에 해당하는 입력으로 배율이 132%가 됐다. Safari 형식의 합성 제스처도 확대를 적용했으며 중복 휠 입력은 배율을 바꾸지 않았다. 실물 마우스와 터치패드를 번갈아 쓰는 검증은 남아 있다.

## 이미지 내보내기와 여백

### 32px 고정 여백

전체 출력과 선택 영역 미리보기가 같은 문서 좌표의 사각형을 사용한다. 내보내기 코드 검토에서 기존 범위 계산을 재사용하고 여백 입력, 상태와 전용 스타일을 제거했다.

브라우저에서 콘텐츠 범위가 900×672px인 프로젝트를 PNG, JPG와 SVG로 저장했다. 세 형식 모두 964×736px였다. PNG 모서리의 알파값은 0이었고 JPG 모서리는 흰색이었다. SVG는 콘텐츠에서 상하좌우로 32px 확장한 `viewBox`를 사용했다. 왼쪽 조절점을 32px 안으로 옮겨 저장한 PNG는 932×736px였고, 전체 PNG에서 왼쪽 32px를 제외한 결과와 픽셀이 모두 일치했다.

출력 한도 계산에서는 콘텐츠 너비 12,288px에 여백을 더한 12,352px가 제한을 넘었다. 오른쪽 변을 안쪽으로 64px 옮긴 12,288px 선택 영역은 한도 안에 들어왔다. 이 경계값은 모델에서 확인했다. 린트, 타입 검사, 기존 테스트 43개와 운영 빌드가 통과했다.

운영 빌드에서도 너비 12,288px 이미지를 추가했다. 32px 여백이 포함된 전체 출력 12,352×138px에서는 한도 경고가 보이고 저장 버튼이 비활성화됐다. 선택 영역에서 오른쪽 변을 안쪽으로 64px 옮기자 저장 버튼이 활성화됐고, 다운로드한 PNG 헤더의 치수는 12,288×138px였다.

- 전체 내보내기와 범위 조절용 미리보기에 상하좌우 32px 여백을 포함한 같은 사각형을 사용한다. 기존 여백 입력과 입력값 상태를 제거한다. 내보내기 패널을 열면 이 사각형 전체가 기본 범위다. 꼭짓점이나 변을 안쪽으로 끌면 선택에 남은 여백과 콘텐츠만 저장한다.
- PNG, SVG와 JPG 전체 출력의 너비와 높이가 콘텐츠를 감싸는 사각형보다 각각 64px 큰지 확인한다. 조절점을 32px 안쪽으로 옮겨 해당 변의 여백이 출력에서 빠지는지 확인한다. PNG와 SVG의 여백이 투명하고 JPG의 여백이 흰색인지 확인한다. 32px 여백을 적용한 전체 범위가 출력 한도를 넘으면 저장이 비활성화되고, 선택 영역을 한도 안으로 줄이면 저장할 수 있는지도 확인한다.
- 설정 페이지에서 여백을 변경하는 기능은 [백로그](requirements.md#백로그)에 둔다. 아래에서 여백 입력을 사용한 검증은 32px 고정 여백 적용 전 기록이다.

### 패널 안에서 사각형 범위 조절

구현과 코드 검토를 마쳤다. 미리보기는 전체 장면을 낮은 해상도로 렌더링해 사각형 바깥의 내용을 보여 준다. 조절점마다 포인터 캡처를 사용해 드래그 중 좌표를 추적한다. 조절을 끝내면 문서 좌표의 사각형으로 출력 파일을 다시 계산한다. 별도 그리기 화면과 편집기의 그리기 상태를 제거했다. 기존 Worker와 출력 한도 검사를 재사용하고, 스크롤 이동과 조절점 입력은 각각 미리보기와 조절점 컴포넌트에서 처리한다. [MDN 포인터 캡처](https://developer.mozilla.org/en-US/docs/Web/API/Element/setPointerCapture)

데스크톱에서 꼭짓점을 끌어 801×597px로 줄였다. 미리보기를 125%로 확대하고 왼쪽 변을 끌자 752×597px가 됐다. 다운로드한 PNG 헤더의 치수도 752×597px였다. 모바일 너비에서는 아래쪽 조절점을 키보드로 1px 이동하고 드래그해 최종 900×605px를 확인했다.

운영 빌드에서 900×672px 전체 PNG를 저장했다. 왼쪽과 위 조절점을 각각 안쪽으로 10px 옮겨 890×662px 선택 PNG를 저장했다. 전체 PNG의 좌상단 (10, 10)부터 같은 치수로 잘라 비교한 결과 다른 픽셀은 0개였다. 미리보기 배율을 100%에서 125%로 바꿔 다시 저장한 선택 PNG의 SHA-256도 확대 전과 일치했다.

모바일 너비 390px에서 오른쪽과 아래 조절점을 각각 안쪽으로 10px 옮긴 뒤 JPG와 SVG를 저장했다. JPG를 디코딩한 치수와 SVG 문서의 치수는 모두 패널에 표시된 890×662px와 일치했다. SVG의 `viewBox`는 문서 좌표 (24, 24)에서 같은 크기의 영역을 가리켰다.

320px JPG 화면의 100% 품질 조절점은 테두리 때문에 트랙 바깥으로 1px 나갔다. 조절점 크기에 테두리를 포함하고 설정에만 세로 스크롤을 적용했다. 같은 화면에서 설정과 미리보기의 스크롤 너비는 각각 내부 너비와 같았고, 해상도와 용량은 같은 높이에 표시됐다. 모바일에서 용량은 바이트 단위로 표시한다.

- `image-export.tsx`의 모양 선택과 영역 그리기 시작 및 취소를 미리보기 위 사각형 조절점으로 대체한다. `export-preview.tsx`에서 조절점 드래그와 미리보기 시점 이동을 구분한다. 편집 작업면의 별도 선택 단계는 `editor.tsx`, `canvas-stage.tsx`, `region-picker.tsx`의 사용처를 확인해 정리한다.
- 조절점 입력을 미리보기 배율과 스크롤 위치에 맞춰 문서 좌표로 변환한다. 같은 사각형을 미리보기, 출력 치수, 예상 용량과 저장 요청에 사용한다. 드래그 중에는 범위를 표시하고 조절을 마치면 새 범위의 미리보기와 용량을 갱신한다. 배율이나 시점만 바꿨을 때는 선택 사각형의 문서 좌표와 출력 픽셀을 비교한다.
- 모바일에서 JPG 품질이 나타나면 스크롤이 생기는 요소와 필요한 스크롤 영역을 확인한다. 설정과 파일 정보의 너비 및 높이를 조정해 해결하고, `overflow-hidden`을 덧붙여 넘친 콘텐츠를 가리는 방식은 피한다. 파일명은 조금 더 굵게 표시하고 해상도와 예상 용량은 그 아래 한 줄에 배치한다.
- Chromium의 데스크톱과 모바일 너비에서 PNG에서 JPG로 바꿀 때 품질, 파일 정보, 저장 버튼에 접근할 수 있는지 확인한다. 서로 다른 배율에서 꼭짓점과 변 조절점을 각각 끌고 결과 파일의 치수와 내용을 비교한다. 범위를 조절하는 동안 편집 문서가 바뀌지 않는지와 초기 범위에 32px 여백이 적용되는지도 확인한다.

### 범위 선택 UI 제거와 조절점 정렬

기본 전체 범위에서 바로 조절할 수 있게 한다. 범위 초기화는 처음 범위를 복원한다. 미리보기의 시점은 스크롤바 없이 이동할 수 있게 한다. 위의 측정과 저장 결과는 이 변경 전 기록이다.

- `image-export.tsx`에서 전체와 선택 영역을 전환하는 UI와 범위 모드 분기를 제거한다. 기존 공용 버튼을 재사용해 범위 초기화를 배율 초기화와 구분한다. 기본 범위, 조절한 범위와 초기화한 범위는 모두 같은 출력 사각형으로 처리한다. 미리보기 배율, 파일 형식과 JPG 품질은 범위 초기화로 바꾸지 않는다.
- `export-preview.tsx`, `preview-selection.tsx`와 `export-preview.css`에서 테두리와 조절점이 같은 사각형을 따르게 한다. 조절점을 테두리 안쪽으로 밀어 넣는 보정을 제거하고, 전체 보기에 필요한 공간을 확보한다. 미리보기의 가로와 세로 스크롤바를 없앤다. 테두리와 조절점 이외의 부분에서 시작한 마우스 및 터치 드래그는 시점만 이동시킨다. 조절점 드래그는 범위만 바꾸고 테두리에서 시작한 드래그는 시점을 이동시키지 않는다. 미리보기에서 방향키로 이동하는 동작은 유지한다.
- 범위 상태와 출력 결과 검증에는 TDD를 적용한다. 최초 전체 범위, 변과 꼭짓점 조절 후 출력 치수, 범위 초기화 후 여백을 포함한 치수 복원 및 형식과 품질 유지 여부를 기존 TypeScript 검증 방식으로 확인한다. 전체 범위가 한도를 넘으면 조절로 저장 가능 상태가 되고, 범위를 초기화하면 다시 한도 안내가 나오는지도 확인한다.
- 조절점의 위치와 잘림 여부는 데스크톱과 모바일 너비의 브라우저에서 화면을 직접 확인한다. 전체 범위와 조절한 범위에서 네 꼭짓점과 네 변 가운데가 테두리와 일치하는지 보고, 미리보기 배율을 바꾼 뒤에도 같은 위치를 가리키는지 확인한다. 미리보기 내용이 표시 영역보다 클 때도 스크롤바가 보이지 않는지 확인한다. 이미지 위나 빈 공간을 끌어 가려졌던 내용을 볼 수 있고 출력 범위와 치수는 그대로인지 확인한다. 마우스와 터치로 조절점과 테두리에서 각각 드래그를 시작한다. 포인터를 미리보기 안쪽이나 바깥으로 옮겨도 드래그 도중과 종료 직후에 시점과 배율이 유지되는지 확인한다. 확대해서 시점을 옮긴 상태에서도 같은 검사를 진행한다.

운영 빌드에서 900×600px 이미지와 메모를 추가했다. Chromium 데스크톱 1,440×900과 모바일 화면 390×844에서 초기 범위는 모두 964×736px였다. 꼭짓점을 드래그한 뒤 패널 표시와 다운로드한 PNG의 치수는 각각 914×691px과 909×687px로 일치했다. 150%에서 미리보기 안쪽을 끌자 시점이 두 축에서 움직였고 테두리를 끌었을 때는 움직이지 않았다. 초기화 후에도 배율 150%와 JPG 품질 99%를 유지했다. 두 화면에서 JPG를 내려받고 SVG 문서의 초기화 후 치수도 확인했다. 스크린샷과 조절점 중심 좌표를 비교해 여덟 조절점의 위치를 확인했다.

너비가 12,288px인 이미지로 시작하면 여백을 포함한 12,352×210px에서 저장이 비활성화됐다. 오른쪽 변을 키보드로 조절해 12,282×210px로 줄였을 때 저장할 수 있었다. 범위를 초기화하면 한도 안내와 비활성화 상태가 돌아왔다. 패널을 닫았다 다시 열면 전체 범위로 시작했다.

대단원 코드 리뷰에서 내보내기 패널만 조절 범위를 관리하도록 하고 편집 위젯의 범위 상태와 전달 Props를 제거했다. 테두리와 조절점은 같은 사각형에서 위치를 계산한다. 전체 장면 미리보기는 범위를 조절해도 다시 생성하지 않는다. 저장 요청에서 사용처가 사라진 축소 이미지 인코딩과 객체 URL 생성을 제거했다. 기존 Worker 요청 및 취소 처리를 재사용한다. ESLint, 타입 검사, TypeScript 테스트 46개와 운영 빌드가 통과했다.

Firefox와 WebKit의 영구 프로필에서도 운영 빌드를 확인했다. 너비 1,440px와 390px에서 마우스로 왼쪽 위 조절점을 끌자 다운로드한 PNG는 각각 914×691px와 909×687px였다. 네 조건에서 150%로 확대하고 가로 38px, 세로 32px만큼 시점을 옮겼다. 각 조건에서 이동 전후 PNG는 바이트 단위로 일치했다. 초기화는 964×736px로 복원했고 배율은 150%였다. 조절점 중심과 테두리 기준 위치의 차이는 WebKit에서 0.01 CSS px 미만, Firefox에서 0.54 CSS px 미만이었다. 390px 검증에는 브라우저 화면 크기와 마우스 입력을 사용했다.

390×844 Chromium에서는 미리보기를 400%로 확대하고 오른쪽과 아래쪽 끝까지 옮겼다. 오른쪽 아래 조절점의 중심에서 안쪽으로 끌자 저장 치수가 964×736px에서 941×713px로 바뀌었다. 조절 버튼의 바깥쪽 끝은 화면 아래에 0.15 CSS px만큼 걸쳤고 정사각형과 조작 중심은 화면 안에 있었다.

1,440×900 Chromium 운영 빌드에서 1,920×1,080 PNG 그라데이션 10장을 일괄 업로드하고 기본 배치를 사용했다. 매번 편집 주소를 다시 열고 전체 보기로 맞췄다. 패널을 닫은 상태와 SVG가 준비된 뒤 JPG를 선택한 직후에 휠 입력을 각각 18회 전달했다. CPU 제한 없음과 12.1배 제한에서 조건별로 세 번씩 실행했다. 모든 실행에서 편집 캔버스 배율이 67%에서 1,194%로 바뀌었다.

조작 시작 직전부터 850ms 동안 수집한 프레임 콜백 간격의 95백분위는 CPU 제한 없음에서 패널 닫힘 13.4~14.2ms, JPG 전환 13.4~14.0ms였다. 12.1배 제한에서는 각각 14.2~14.3ms와 26.1~26.7ms였다. 제한 조건의 최대 간격은 패널을 닫았을 때 26.8ms, JPG로 바꿨을 때 66.2ms였다. JPG 조건은 형식 변경 클릭부터 포함하므로 이 차이에서 Worker가 차지한 시간은 알 수 없다. 이전 5열 2행 표본과 배치가 달라 변경 전후 성능 비교에는 사용하지 않는다.

추가 검증에서 Chromium 운영 빌드의 미리보기를 400%로 확대하고 위쪽 조절점의 중심이 왼쪽 가장자리에 오도록 시점을 옮겼다. 1,440×900 마우스와 390×844 브라우저 터치에서 조절점으로 시작해 미리보기 왼쪽 바깥에서 놓았다. 누른 직후, 드래그 도중과 종료 직후의 시점은 각각 가로 701.5px와 646px, 세로 0px로 유지됐다. 저장 범위 높이만 736px에서 각각 705px와 702px로 바뀌었다. 390×750 JPG 화면에서 테두리를 터치해 위로 끌었을 때는 100%와 300% 모두 미리보기와 설정 목록의 스크롤 위치가 유지됐다.

Firefox와 WebKit의 1,440×900 운영 빌드에서도 미리보기를 400%로 확대하고 위쪽 조절점과 테두리에서 각각 마우스 드래그를 시작해 미리보기 왼쪽 바깥에서 놓았다. 누른 직후, 끄는 중과 종료 직후의 시점과 배율은 각 브라우저에서 유지됐다. 조절점을 끌었을 때는 저장 범위가 964×736px에서 964×705px로 줄었다. 테두리를 끌었을 때는 저장 범위도 유지됐다.

### 기존 구현과 검증 기록

[내보내기 조작 비교](references/editor-visual-research.md#내보내기-조작-비교)를 바탕으로 모바일에서 미리보기와 설정만 스크롤하도록 배치했다. 패널 상단의 제목과 닫기 버튼, 하단의 파일 정보와 저장 버튼은 보이는 위치에 둔다. 미리보기의 전체 보기에는 편집기와 같은 아이콘을 쓰고 접근 가능한 이름은 ‘미리보기 전체 보기’로 표시한다. 두 곳에서 쓰는 도움말 스타일을 공용 스타일로 옮겼다.

변경된 운영 빌드에서 이미지 저장을 눌러 PNG를 다운로드했다. 파일은 PNG 헤더를 포함했고, 실제 치수 900×672px와 용량 1,032,203바이트는 패널에 표시된 값과 일치했다. JPG와 SVG로 형식을 바꿔 저장한 뒤 JPG 헤더와 SVG 문서의 출력 치수 900×672px를 확인했다.

내장 브라우저의 CSS 너비 320px에서 배율 도구가 한 줄에 놓였고 설정 영역에 가로 스크롤이 생기지 않았다. 균일 여백 입력을 누르자 설정 영역이 약 193px 스크롤됐고 저장 영역의 위치는 화면 아래에서 24px 떨어진 상태로 유지됐다. 같은 너비에서 저장 버튼으로 다운로드를 완료했다. 미리보기를 125%로 확대하고 전체 보기 버튼을 Enter로 실행하자 100%로 돌아왔다. JPG 품질은 키보드로 99%로 변경됐고, 영역 그리기를 취소하자 시작 버튼에 포커스가 돌아왔다.

PNG, SVG, JPG 내보내기와 영역 선택을 연결했다. 아래의 투명 영역 저장 제한은 흰색 배경을 적용하기 전 초기 검증 결과다. Chromium에서 PNG 여백 0px와 24px의 치수와 픽셀, PNG 다운로드 이름, SVG의 원본 내장, JPG 미리보기와 투명 영역의 저장 제한, 사각형과 원형 및 자유형 선택을 확인했다. 출력 한도의 경계값은 모델 테스트에서 검사한다. WebKit 27.2의 비영구 프로필에서 앱 코드 없이도 IndexedDB에 Blob을 기록할 때 오류가 재현됐다. 영구 프로필에서는 이미지 추가와 새로고침, 세 형식의 미리보기와 투명 영역의 JPG 제한을 확인했다. [브라우저의 기준 배치 확인](references/image-export-quality.md#브라우저의-기준-배치-확인)에서 1080p 10장 PNG와 SVG 합성이 현재 한도를 충족했다. Chromium과 WebKit에서 EXIF 회전 및 투명도가 있는 파일을 PNG로 내려받아 비교했다. [회전과 투명도가 있는 PNG 출력 확인](references/image-export-quality.md#회전과-투명도가-있는-png-출력-확인) 다른 배치와 렌더링 성능의 추가 검증은 남아 있다. 큰 SVG는 축소한 PNG로 미리 보고 다운로드에는 SVG를 사용한다. Chromium의 같은 CPU 제한 조건에서 Worker 응답 후 디코딩 시간이 8.8~9.3초에서 0.43~0.49초로 줄었으며 다운로드 치수와 바이트 수는 같았다.

내보내기 검토에서 선택 사각형과 겹치지 않는 원본도 디코딩하거나 SVG에 내장하는 동작을 수정했다. 이미지와 메모는 각각 겹치는지 검사한다. Chromium에서 이미지 두 장을 전체 SVG로 저장하면 원본 두 장이 들어가고 한 장만 포함한 선택 SVG를 다운로드하면 원본 한 장만 들어감을 확인했다.

Chromium 156에서 256×256 PNG를 추가하고 화면을 오른쪽으로 128px, 아래로 96px 끈 뒤 125%로 확대했다. 1,440×1,200 화면에서는 전체 PNG와 문서 좌표 (128, 128)에서 (208, 208)까지의 사각형 PNG가 각각 이동과 확대 전 파일과 바이트까지 일치했다.

1,440×900 화면의 첫 비교에서는 사각형 PNG에 1px 높이 차이가 있었다. 재검증에서 전체 미리보기가 나타나기 전후의 캔버스 높이는 675px와 757px였다. 이전 높이로 확대 중심을 계산하면 선택 좌표가 어긋났고 80×81px PNG가 다시 생성됐다. 미리보기가 표시된 뒤 실제 캔버스 높이를 사용하고 페이지 스크롤을 고정하자, 두 화면 크기 모두 포인터 위치가 같은 문서 좌표로 변환됐다. 전체 미리보기와 80×80px 사각형 미리보기의 PNG 바이트는 각각 이동과 확대 전후에 일치했다.

패널 UI와 내보내기 설정은 `features/export-image/`에 둔다. 합성 영역과 여백은 편집 문서 및 출력 설정을 입력으로 계산한다. Worker 실행과 메시지 연결은 `app/composition/export/`에서 관리한다.

[이미지 파일로 저장](requirements.md#이미지-파일로-저장)을 적용한다. 편집기 안에서 미리보기와 설정을 함께 확인한다. 파일 형식과 범위 초기화 조작에 역할이 드러나는 이름을 둔다. 전체와 선택 영역에 적용하는 여백 기준은 [32px 고정 여백](#32px-고정-여백)을 따른다. 라벨과 입력 사이, 설정 묶음 사이의 간격으로 구조를 드러낸다. 현재 문서와 내보내기 설정을 한 단위로 사용해 미리보기, 예상 용량과 실제 출력이 같은 설정을 반영하게 한다. 합성과 인코딩은 Worker에 맡긴다. [속성별 조작 조사](references/property-controls.md), [이미지 내보내기 품질 조사](references/image-export-quality.md), [WHATWG Canvas 표준](https://html.spec.whatwg.org/multipage/canvas.html)

TDD를 적용한다. 여러 이미지와 메모가 든 작업을 전체 PNG로 내보내 여백 0px와 24px의 파일을 디코딩해 비교한다. 너비와 높이는 각각 48px 늘고 모든 요소는 좌우와 상하에서 각각 24px 이동해야 한다. 선택 영역으로 전환하면 여백 입력이 사라지고 전체 여백이 결과에 적용되지 않아야 한다. 여백 계산 또는 범위 분기를 연결하기 전에는 출력 크기나 좌표가 달라 실패해야 한다.

실제 브라우저에서 사각형 출력 범위와 형식별 배경 처리, SVG의 이미지 내장, 원본 크기 PNG와 파일명을 확인한다. [요구사항의 초기 출력 한도](requirements.md#이미지-파일로-저장)와 정확히 같은 값 및 초과 값을 각각 확인한다. 각 변의 길이와 총 픽셀 수는 합성 전에 검사한다. 바이트 수는 현재 설정으로 인코딩한 결과에서 확인하고 미리보기와 다운로드는 동일한 합성 설정을 사용한다. 큰 SVG의 미리보기는 축소한 PNG를 쓰고, 용량과 다운로드는 SVG 결과를 사용한다. 설정 변경으로 다시 한도 이내가 되면 저장이 활성화되어야 한다. 빠르게 설정을 바꿨을 때 이전 계산 결과가 현재 상태를 덮지 않는지도 검증한다. 일반 크기 라벨 대비, 라벨과 입력의 연결 및 패널 간격은 실제 화면에서 확인한다.

JPG에서 이미지별 품질과 합성 이미지 전체의 저장 품질을 각각 조절할 수 있도록 한다. PNG와 SVG로 전환하면 품질 조절이 숨겨지고 JPG 품질 설정이 미리보기와 저장 결과에 적용되지 않는지 확인한다. 기본 PNG는 원본 크기의 불투명 8비트 sRGB 표본에서 치수와 RGB 값 일치를 확인한다. EXIF 회전 표본은 출력 방향과 회전 후 치수를 비교한다. 투명 영역은 알파가 0인지 확인하고 반투명 가장자리는 흰색과 검은색 배경에 합성한 RGB 값의 채널별 차이를 비교한다. 초기 검증 기준은 채널별 8비트 값 차이 최대 2다. 결정된 기준으로 품질을 바꾼 이미지와 그대로 둔 이미지가 각각 미리보기와 저장 파일에 반영되는지 확인한다. 용량 기준을 넘었다가 설정을 조정해 기준 이내로 돌아오면 저장이 다시 활성화되는지도 확인한다. [이미지 내보내기 품질 조사](references/image-export-quality.md)

Chromium에서 불투명 192×128 PNG 두 장을 붙여 JPG를 저장했다. 전체 품질 100%에서 첫 이미지만 1%로 낮추자 첫 이미지 안쪽의 채널 값 45,890개가 바뀌었고 두 번째 이미지의 비교 영역은 일치했다. 첫 이미지와 전체 품질을 차례로 낮춘 세 파일의 용량은 144,280, 76,085, 1,559바이트였다. 각 다운로드는 해당 미리보기와 바이트가 일치했다. PNG에서는 품질 조절이 표시되지 않고 JPG 설정 변경 전후의 다운로드 파일도 일치했다. 키보드와 접근성 도구에서 슬라이더 이름을 일관되게 식별하도록 표시용 백분율을 접근 가능한 이름에서 제외했다. 슬라이더의 현재 값은 네이티브 입력을 통해 전달한다.

Chromium 156 운영 빌드에서 12,288×2px PNG를 저장했다. 여백을 1px로 올려 12,290×4px가 되면 치수 경고와 함께 미리보기와 저장이 비활성화됐고, 0px로 돌아가면 다시 활성화됐다.

불투명한 무작위 색상으로 채운 5,000×5,600px 표본은 정확히 2,800만 픽셀이었다. PNG는 인코딩 후 91.86 MiB로 표시됐고 64 MiB 초과 경고와 함께 저장이 막혔다. 여백을 1px로 설정해 28,021,204픽셀로 늘리면 치수 경고가 표시됐다. 여백을 0px로 되돌리고 전체 품질 50%의 JPG로 변경하자 같은 치수의 미리보기가 표시됐고 10,733,838바이트 파일을 내려받았다.

Chromium 156에서 256×128px 원본 PNG에 픽셀을 바꾸지 않는 보조 청크를 추가해 SVG의 파일 용량만 조절했다. SVG 미리보기와 다운로드 모두 정확히 67,108,864바이트였다. 메모에 ASCII 문자 하나를 추가해 SVG가 1바이트 늘자 64 MiB 초과 경고가 표시되고 저장이 비활성화됐다. PNG로 전환하자 미리보기와 저장 버튼이 다시 활성화됐다.

1080p 이미지 10장으로 메모와 최대 여백을 포함한 5열 2행, 세로 배치, 이미지 사이가 넓은 배치를 비교한다. 사진과 세부 무늬가 많은 표본을 섞고 PNG, SVG, JPG에서 치수, 결과 용량, 미리보기 준비 시간, 입력 지연, 최대 메모리와 인코딩 실패를 기록한다. Chromium의 보정된 저사양 CPU 조건과 WebKit에서 확인한다. 기준 배치가 실패하거나 반복 내보내기 중 입력이 밀리면 실패한 단계와 수치를 근거로 초기 한도를 조정한다. 실기기 조건은 별도로 구분해 기록한다. [초기 한도 산정 근거](references/image-export-quality.md#통합-이미지의-초기-한도)

형식, 범위와 여백의 현재 값을 내보내기 설정 한 곳에서 관리한다. 패널의 필드는 필요한 값과 변경 동작만 받는다. 출력 요청을 만드는 코드와 Worker를 생성하는 코드의 책임을 분리한다. 미리보기와 예상 용량이 같은 설정에서 계산되고, Worker 응답이나 폼 상태 전체를 범용 Context로 전달하지 않는지 확인한다.

[1080p 이미지 10장의 배치 비교](references/image-export-quality.md#1080p-이미지-10장의-배치-비교)에서 Chromium과 WebKit은 5열 2행의 PNG와 SVG 미리보기를 표시했다. 세로 한 줄과 간격이 넓은 배치는 각각 높이와 총 픽셀 한도에서 차단됐다. JPG는 5열 2행의 투명 영역 때문에 차단됐다. PNG와 JPG 처리 중 관측한 프레임 공백의 원인, 최대 메모리와 실제 입력 지연은 추가로 확인한다.

[프레임 공백 추적](references/image-export-quality.md#프레임-공백이-발생한-구간)에서 PNG는 Worker 응답 이후에 최대 간격과 메인 스레드 지연이 반복됐다. JPG 투명 영역 경고는 미리보기 디코딩 없이도 응답 전후에 공백이 있었다. PNG 축소 미리보기의 효과와 추가 인코딩 비용을 비교하고, JPG는 별도로 Worker 처리와 브라우저 표시를 추적한다.

[PNG 축소 미리보기 적용](references/image-export-quality.md#png-축소-미리보기-적용)에서 다운로드 파일의 바이트를 유지하면서 Chromium의 최대 프레임 콜백 간격을 200~800ms에서 약 17ms로 줄였다. JPG의 공백 원인과 실제 입력 지연은 별도로 확인한다.

[JPG 투명도 검사 비용 분리](references/image-export-quality.md#jpg-투명도-검사-비용-분리)는 투명 영역이 있는 JPG를 차단하던 동작을 측정한 기록이다. [이미지 파일로 저장](requirements.md#이미지-파일로-저장)의 흰색 배경 요구사항을 적용한다. 기존 차단 동작의 검증은 아래 저장 시나리오로 대체한다.

전체 JPG에서 여백 0px와 24px로 각각 저장해 파일 치수 차이가 가로와 세로 각각 48px인지 확인한다. 디코딩한 JPG에서 외곽 여백, 이미지 사이의 빈 공간, 원본의 투명 및 반투명 픽셀에 흰색 배경이 반영되는지 확인한다. 손실 압축의 영향을 고려해 경계에서 떨어진 픽셀을 비교한다. 원형과 자유형 JPG는 선택 영역 밖이 흰색인지, 같은 설정의 PNG와 SVG는 투명도를 유지하는지 확인한다. 미리보기와 저장 파일의 배경, 기존 메모 잘림 경고, 치수 및 용량 한도도 검증한다.

JPG는 Worker에서 흰색 배경을 먼저 칠하고 선택 모양으로 이미지와 메모를 합성한다. 최종 합성본의 투명도 검사와 저장 차단을 제거했다. Chromium에서 반투명 빨간색을 담은 192×192 PNG를 JPG로 저장했다. 여백 0px와 24px는 각각 192×192px와 240×240px였다. 원형과 자유형에서도 JPG 선택을 유지했고, 네 파일 모두 흰색 배경과 흰색 위에 합성한 반투명 빨간색을 확인했다. 미리보기와 다운로드의 바이트도 각각 일치했다.

[흰색 배경 JPG의 10장 저장](references/image-export-quality.md#흰색-배경-jpg의-10장-저장)에서 Chromium의 5열 2행 결과를 저장했다. 전체 품질 100%에서 27,288,917바이트였고 최대 프레임 콜백 간격은 100~383ms였다. Worker에서 최종 JPG를 디코딩해 축소한 실험은 미리보기 준비 시간이 늘었고 최대 프레임 공백 개선이 일관되지 않아 기존 방식을 유지했다.

[JPG 생성 중 클릭 지연과 메모리](references/image-export-quality.md#jpg-생성-중-클릭-지연과-메모리)에서 실제 브라우저 클릭과 프로세스 RSS를 관측했다. 반복 생성에서 시작 RSS가 늘었고 클릭 표시까지 최대 656ms가 걸렸다. [반복 생성 후 메모리 회수](references/image-export-quality.md#반복-생성-후-메모리-회수)에서 패널을 닫은 뒤 미리보기 URL 해제를 확인했다. 브라우저 RSS는 탭을 닫을 때 가장 크게 줄었다. 탭이 열린 동안 남는 메모리의 종류와 지연 구간의 브라우저 작업은 추가 확인 대상이다.

### 내보내기 코드 검토

미리보기 요청을 취소할 때 디코딩 중인 이미지의 객체 URL을 해제한다. 이미 화면에 표시한 미리보기는 다음 결과가 준비될 때까지 유지한다. Chromium 운영 빌드에서 디코딩 완료를 보류한 채 URL을 읽어 확인했다. 변경 전에는 패널을 닫아도 디코딩이 끝날 때까지 URL을 읽을 수 있었다. 변경 후에는 패널 닫기가 끝나거나 JPG 요청을 SVG 요청으로 바꾸면, 취소된 요청의 디코딩이 끝나기 전에도 해당 URL을 읽을 수 없었다. JPG를 기다리는 동안 기존 PNG 미리보기가 유지됐고 SVG 미리보기가 준비됐을 때 저장 버튼이 활성화됐다.

WebKit 27.2 영구 프로필에서 192×192px 반투명 PNG를 24px 여백의 JPG로 내려받았다. 저장 파일은 240×240px였고 여백은 RGBA (255, 255, 255, 255), 반투명 빨간색의 중심은 (255, 127, 126, 255)였다. 원형 선택을 유지한 채 JPG에서 PNG로 전환하자 두 파일의 치수는 192×193px로 일치했고 바깥쪽 픽셀은 JPG에서 흰색, PNG에서 알파 0이었다. 재현 시 캔버스 상단은 화면 좌표 163.65625px였고 WebKit은 포인터의 세로 좌표를 187px와 379px로 전달했다. 캔버스 안의 세로 좌표는 23.34375px와 215.34375px였다. 선택 전체를 담도록 위쪽을 23px, 아래쪽을 216px로 잡은 결과가 193px이며, 미리보기 치수와 일치했다.

이전 구현에서는 편집 화면이 선택 모양과 확정 영역을 관리했다. 내보내기 패널은 형식, 여백, 품질과 현재 미리보기를 관리했다. 합성 요청은 이 값에서 계산하며 별도 상태에 복제하지 않는다. 미리보기 Effect는 요청 교체와 패널 닫기 시 요청을 취소하고 객체 URL을 해제한다. Worker 종료는 공통 요청 모듈에서 처리한다. 영역 그리기의 포인터 ref는 활성 입력과 다음 이벤트에서 읽을 좌표를 보존하고, 화면의 점 상태는 미리 그리기에 쓰인다. 확정 영역이나 Worker 응답을 ref로 다시 저장하는 코드는 확인되지 않았다.

## 기능 모델과 의존성 조립 리팩토링

디자인과 React Aria UI 정비를 재개하기 전에 앱의 브라우저 연결, 기능 모델과 편집 화면의 조립 책임을 분리한다. 기능 보존 기준은 [코드 구조](requirements.md#코드-구조)와 앞선 구현 절차의 동작 검증을 따른다.

내보내기 요청과 범위 초기화 판정은 같은 순서로 이미지 배치와 원본을 연결한다. 카드 썸네일 모델은 캔버스 앞에 있는 이미지부터 요청을 만들고 배치 불투명도 100%와 긴 변 320px 한도를 적용한다. 앱의 프로젝트 미리보기 Provider는 저장된 프로젝트를 읽고 Worker에 요청을 전달한다. 모델에서 입력 배열의 순서만 뒤집으면 범위 초기화 판정에 쓰는 값이 같고, 실제 겹침 순서를 바꾸면 값이 달라지는 것을 확인했다. 원본이 없는 배치의 제외, 내보내기와 카드에 적용하는 불투명도, 썸네일 배율도 확인했다. 운영 빌드에서 데스크톱 및 모바일 카드의 이미지 순서와 PNG, JPG, SVG 내보내기를 포함한 Chromium 테스트 62개가 통과했다. ESLint, 타입 검사와 단위 테스트 76개도 통과했다.

IndexedDB에서 JPG 품질, 불투명도, 이미지 배치와 메모 표시 상태를 저장할 때 대상 배치가 현재 프로젝트에 속하는지 같은 조회 함수로 확인한다. Chromium 운영 빌드에서 이미지 크기 저장, 메모 표시 전환과 두 숫자 설정의 저장 실패 및 재시도를 확인했다. ESLint, 타입 검사, 단위 테스트 76개와 Chromium 테스트 62개가 통과했다.

1. 라우터, 목록과 편집기에서 IndexedDB, ZIP, Worker를 호출하는 곳과 전달 전용 Props를 추적한다. 리팩토링 전 운영 빌드에서 저장 및 내보내기 동작을 확인하고, 각 동작의 소비자와 필요한 입력, 결과, 오류 및 취소 처리를 확인한다.
2. `app/composition/`의 어댑터와 `app/router/`의 데이터 연결을 재사용해 운영 Provider를 조립한다. 저장소, 알림과 Worker의 초기화와 정리는 현재 수명에 맞춘다. React Router의 loader와 action은 기존 데이터 조회와 변경을 맡으며 Provider에서 로더 문서를 다시 저장하지 않는다. [React Context](https://react.dev/reference/react/useContext), [React Router 7.18.5 Route Object](https://reactrouter.com/7.18.5/start/data/route-object)
3. 메모 편집, 이미지 배치, ZIP 읽기와 쓰기, 이미지 내보내기 모델이 호출하는 작업의 입력과 반환값을 타입으로 정의한다. 기능별 Provider에서 해당 모델에 필요한 구현만 주입한다. 외부에서 사용하는 명령과 조립 진입점을 구분하고, 취소 신호를 Worker까지 전달한다. 사용자 기능은 `features/`에 두고 기능을 조합하는 화면 블록은 `widgets/`에 둔다. 하위 레이어는 페이지와 앱 조립부를 참조하지 않는다. [FSD Public API](https://feature-sliced.design/docs/reference/public-api)
4. `EditorPage`는 레이아웃과 기능 사이의 흐름을 조립한다. `renderExport`, `saveMemo`, `updateMemoSide`처럼 페이지를 통과하는 구현 Props는 실제 소비 위치에서 연결한다. 화면이 직접 표시하는 값과 실행하는 이벤트는 Props로 유지한다. 목록에도 같은 기준을 적용한다. 공통 UI의 중복, 불필요하게 전달하는 함수와 중복된 상태를 정리한다.
5. 순수 구조 이동은 기존 검증으로 확인한다. 저장 완료와 재조회 순서처럼 책임이 이동하는 동작에 기존 검증 공백이 있으면 실패 사례부터 확인한다. 테스트 Provider에 같은 모델을 연결해 메모 저장 실패 시 입력이 보존되고 재시도 후 내보낼 수 있는지 확인한다. 운영 Provider로 이미지 이동과 크기 저장, 여러 탭의 메모 병합, 입력 직후 내보내기의 최신 본문, 기존 ZIP을 새 프로젝트로 복원하는 흐름, 내보내기 설정 변경 시 이전 요청의 취소를 브라우저에서 다시 검증한다.
6. 대단원 종료 리뷰에서 전달 전용 Props, FSD 참조 방향과 공개 API, 순환 참조, Provider 상태와 ref의 수명, 공통 UI 중복을 확인한다. 발견한 문제를 조치한 뒤 lint, 타입 검사, 운영 빌드와 기능 검증 결과를 기록하고 디자인 및 React Aria UI 정비를 재개한다.

이미지 내보내기를 `features/export-image/`로 옮겼다. 앱 조립부의 Provider가 Worker 실행 함수를 공급하고 미리보기 모델이 사용한다. `EditorPage`의 실행 함수 Props를 제거했다. ZIP과 이미지가 함께 쓰는 파일 다운로드 함수는 `shared/download/`에 둔다. 기능의 조립 진입점은 앱 조립부에서만 참조할 수 있다. Chromium 운영 빌드에서 메모 입력 직후 내보내기를 열어 SVG 미리보기에 최신 본문이 포함되고 `.nwlee.svg`가 다운로드되는 것을 확인했다. lint, 운영 빌드와 기존 테스트 15건이 통과했다. 나머지 기능의 주입 전환과 회귀 검증은 이어서 진행한다.

편집용 ZIP의 읽기, 복원과 쓰기를 `features/project-archive/`의 전용 접근 훅에 연결했다. 목록과 편집기의 운영 Provider는 라우터 로더와 같은 저장소 인스턴스를 사용한다. 편집기는 내보내기 직전 메모 저장을 조정하며, ZIP 생성은 저장 완료 후 문서를 다시 읽는다. Chromium 운영 빌드에서 메모 입력 직후 ZIP을 다운로드한 뒤 목록에서 불러오자 별도 프로젝트가 열렸고 최신 메모가 복원됐다. lint와 운영 빌드가 통과했다.

편집 명령을 `features/edit-project/`의 타입과 접근 훅으로 옮겼다. 운영 Provider는 프로젝트별 저장을 실행한 뒤 라우터를 다시 조회하며, 메모 본문 저장 함수는 프로젝트와 재조회 함수가 유지되는 동안 같은 참조를 사용한다. `EditorPage`는 로더에서 받은 문서를 Props로 받고, 메모 입력과 부착 조작은 각 소비 지점에서 명령을 얻는다. Chromium에서 이미지 추가, 메모 부착, 이미지 너비 300px 저장과 입력 직후 SVG 미리보기의 최신 본문을 확인했다. lint, 운영 빌드와 기존 테스트 15건이 통과했다. 저장 실패, 탭 간 병합, 조작 중 재조회와 전체 종료 리뷰는 이어서 검증한다.

프로젝트 카드 미리보기는 `widgets/project-preview/`에서 전용 조회 함수를 사용한다. 목록 페이지의 미리보기 전달 Props를 제거했다. 앱 조립부에서 저장된 문서를 읽어 기존 Worker로 축소하며, 카드가 화면에 들어올 때 읽기를 시작하고 카드가 제거되거나 조회 대상이 바뀌면 요청을 취소한다. Chromium 운영 빌드에서 저장된 프로젝트 카드의 320×195px 미리보기를 디코딩했다.

Chromium에서 메모 변경분을 쓰는 IndexedDB 트랜잭션을 강제로 중단했다. 내보내기가 열리지 않고 입력 본문이 유지됐으며, 중단을 해제해 재시도하자 SVG에 최신 본문이 포함됐다. 두 탭에서 메모 양끝에 각각 글자를 넣었을 때 두 변경이 양쪽에 반영됐다. 다른 탭에서 너비를 310px로 저장한 뒤에도 첫 탭의 메모 포커스와 커서 위치가 유지됐다. lint, 운영 빌드와 기존 테스트 15건이 통과했다.

Chromium 운영 빌드에서 한 탭이 이미지를 끄는 동안 다른 탭에서 너비를 290px로 저장했다. 드래그를 끝낸 뒤 위치 (79, 64)와 너비 290px가 함께 저장됐으며 새로고침 후에도 두 값이 유지됐다. 별도 검사에서 첫 PNG Worker의 작업 전달을 보류한 채 JPG로 바꿨다. 기존 Worker가 종료됐고 새 Worker가 JPG 미리보기를 만들었다.

대단원 코드 검토에서 페이지가 전달하던 저장, ZIP과 출력 함수가 소비 지점에 연결되고 로더 문서가 별도 상태에 복제되지 않는 것을 확인했다. 편집기의 메모 저장 등록 ref는 여러 입력의 저장 완료를 기다리는 데 쓰이며, 목록 카드의 DOM ref는 화면 진입을 관찰하는 데 쓰인다. 두 역할은 각각 유지한다. 기능별 Provider의 동작 참조와 미리보기 취소를 확인했으며, 공용 선택 목록과 다운로드 함수를 재사용한다. 운영 Provider의 저장 실패와 재시도를 확인했다. Chromium에서 메모 저장 Context에 첫 호출을 실패시키는 함수를 주입하고 기존 메모 입력과 모델을 실행했다. 자동 저장 실패 뒤 입력이 유지되고 재시도 버튼이 표시됐다. 버튼을 누른 뒤 저장 함수가 받은 Yjs 변경분으로 입력한 본문이 복원됐고 버튼이 사라졌다. 이 검증은 메모 입력과 재시도를 대상으로 했으며, 실패 뒤 SVG를 내보내는 흐름은 운영 Provider에서 검증했다.

## 편집 페이지 조립과 기능 모델 리팩토링

디자인 규칙 적용과 React Aria UI 정비를 재개하기 전에 이 절차를 완료한다. [코드 구조](requirements.md#코드-구조)와 [React 합성과 상태](requirements.md#react-합성과-상태)를 적용한다. 앞서 완료한 저장소, ZIP과 Worker 연결을 이번 작업의 기준으로 사용한다.

1. `app/composition/`, `app/router/`, `features/edit-project/`, `features/export-image/`, `features/project-archive/`와 `pages/editor/`에서 구현 생성, 호출, 상태 갱신과 정리 지점을 확인한다. `EditorPage`의 선택, 조작 오류, 모바일 패널과 내보내기 준비가 각각 어디에서 사용되는지 확인한다. 이동 전에 기존 검사와 브라우저 조작으로 회귀 비교 기준을 확보한다.
2. 앱 조립부에서 브라우저 구현과 수명을 관리하고 기능별 Provider가 타입으로 정의된 동작을 기능 모델에 주입하도록 정리한다. 운영 Provider를 사용하는 화면은 구현 교체용 Props 없이 조립한다. 저장 완료 후 재조회, 탭별 알림, Worker 취소와 프로젝트 전환 시 정리가 이어지는지 확인한다. 직접 함수 주입으로 충분한 소비 지점의 연결은 유지한다.
3. 편집 페이지는 편집기 위젯을 배치하고, 위젯은 헤더, 캔버스와 상세 패널을 조립한다. 각 블록은 조작과 오류 표시를 맡는다. 편집과 내보내기 모델은 저장과 내보내기 준비의 실행 순서를 관리한다. 공통 선택은 편집 세션에서 한 번 관리한다. 옮긴 책임의 기존 구현과 전달 전용 Props를 제거하고, 표시하거나 호출하는 지점의 Props는 유지한다.
4. 코드 이동은 기존 검사로 확인한다. 저장 준비나 프로젝트 전환의 처리 순서를 바꾸고 기존 검사로 실패를 재현할 수 없을 때만 TDD를 적용한다. 같은 기능 모델에 테스트 Provider를 연결해 메모 저장 실패 시 입력이 남고 내보내기가 열리지 않으며, 재시도 후 최신 본문을 내보낼 수 있는지 확인한다. 전환 처리를 변경한다면 이전 프로젝트의 지연된 미리보기 응답이 새 프로젝트에 표시되지 않는지도 확인한다.
5. 운영 빌드에서 데스크톱과 모바일의 이미지 추가, 이동과 크기 조절, 메모 부착과 편집을 확인한다. 드래그 종료와 메모 입력이 멈춘 뒤 저장, 여러 탭의 메모 병합과 위치 및 크기 저장, ZIP 저장 후 새 프로젝트 복원, PNG/SVG/JPG 및 영역 내보내기를 기존 수용 조건과 비교한다. 저장 실패, 취소, 포커스 복귀와 프로젝트 전환도 확인한다. lint, 타입 검사, 운영 빌드 및 회귀 검사 결과를 함께 확인한 뒤 UI 정비를 재개한다.

편집 페이지에서 헤더와 상세 패널을 분리했다. 헤더 조작은 `children`으로 조립하고, 이미지 업로드는 편집 Provider에서 저장 함수를 받는다. 메모 저장 완료 대기와 내보내기 준비는 각각 페이지의 모델에서 처리한다. 캔버스와 상세 패널이 쓰는 선택 상태는 한 곳에서 관리한다. 저장과 내보내기 순서를 유지하는 구조 변경이므로 기존 검사와 브라우저 조작을 사용했다.

변경 전 Chromium 운영 빌드에서 240×160px 이미지에 메모를 입력하고 즉시 내보내기 미리보기를 열었다. 변경 후 같은 순서로 편집해 PNG 다운로드, 내보내기 닫기 후 버튼 포커스 복귀, 메모 본문 보존을 확인했다. 390px 뷰포트에서 상세 패널을 열어 본문을 확인했다. lint와 타입 검사를 포함한 운영 빌드는 통과했다. 기존 테스트 15건이 통과했다.

Chromium 운영 빌드에서 메모 입력 직후 내려받은 ZIP을 목록에서 열었다. 다른 프로젝트 주소가 열렸고 복원된 이미지에 원래 메모가 표시됐다. 복원한 프로젝트를 두 탭에 열어 메모 앞뒤에 각각 입력하자 두 변경이 양쪽에 반영됐다. 한 탭에서 이미지 너비를 190px로 저장했을 때 다른 탭의 너비 입력에도 같은 값이 표시됐다. SVG와 JPG를 각각 저장했고, 사각형 선택 후 70×50px JPG 미리보기를 확인했다.

Chromium에서 메모 변경분을 추가하는 IndexedDB 트랜잭션을 중단한 상태로 이미지 내보내기를 눌렀다. 오류 안내가 표시되고 입력이 유지됐다. 중단을 해제하고 같은 조작을 하면 미리보기가 열렸고, 새로고침 뒤 저장된 본문을 확인했다. 운영 저장소에서 실패를 재현한 검사이며 테스트 Provider를 교체하는 검사는 앞선 의존성 조립 절차에 기록했다. Chromium에서 이미지를 원래 위치 (24, 24)에서 (64, 59)로 이동했다. 이미지 모서리를 끌어 너비를 약 169.7px에서 143.8px로 줄이고, 메모 모서리를 끌어 240×72px에서 288×88px로 늘렸다. IndexedDB와 새로고침 뒤 저장된 크기를 비교했다. 크기 변화는 편집 회귀 검증값이다.

내보내기 Worker의 요청을 보류한 상태에서 프로젝트 목록으로 돌아갔다. 편집기에서 시작한 Worker가 종료됐고 새 프로젝트에서는 이전 내보내기 패널이 표시되지 않았다.

대단원 코드 리뷰에서 선택과 모바일 패널 표시가 서로 다른 상태임을 확인했다. 이미지와 메모 저장 실패는 별도로 표시한다. 내보내기 버튼 ref는 포커스 복귀에, 메모 등록 ref는 마운트된 입력의 저장 명령 추적에 사용한다. 두 값의 수명과 쓰임이 달라 통합하지 않았다. 상세 패널은 React Aria 입력과 기존 공용 스타일을 사용하고 헤더는 `children`으로 조작 요소를 받는다. 신규 공통 UI를 만들 만큼 역할이 겹치는 구현은 발견하지 않았다. Provider와 라우터 연결을 유지했고 로더 문서를 상태에 복제하지 않았다. 기기별 터치와 화면 키보드 검증은 다음 UI 정비 절차에서 이어간다.

## 디자인 규칙 적용과 React Aria UI 정비

화면 통합과 배포 확인을 이어가기 전에 캔버스 앱의 기존 소스 전체를 확인하고, 프로젝트 목록, 불러오기, 편집기와 이미지 내보내기의 조작 UI를 React Aria 기반으로 정비한다. 당시 기기별 UI 요구사항과 [React 합성과 상태](requirements.md#react-합성과-상태)를 적용한다.

- `apps/canvas/src/`의 진입점과 사용처를 따라 모든 화면의 조작 요소, 상태, 키보드와 터치 동작을 파악한다. 최신 요구사항과 저장소의 디자인 규칙을 기준으로 현재 화면을 대조한다.
- [캔버스 디자인 체계](../../../apps/canvas/DESIGN.md)를 화면별 시각 기준으로 사용한다. 글자 위계, 색상 대비, 간격과 구분선, 도구의 상태, 포커스와 조작 영역을 대조한다. 320px 화면, 200% 글자 확대와 동작 감소 설정에서 확인할 항목을 포함한다.
- UI 배치를 확정하기 전에 데스크톱과 모바일 시안을 각각 정리한다. 프로젝트 목록에서 작업을 열고 이미지를 선택한 뒤 메모를 편집하고 내보내기까지 이어지는 흐름을 각 시안에서 확인한다. 캔버스와 속성을 함께 확인하는 방식, 도구에 접근하는 순서와 화면 키보드가 열린 상태의 배치를 기기별로 정한다. 두 시안을 비교해 화면별로 조립할 레이아웃과 재사용할 조작 요소를 정한다.
- 실제 사용처를 기준으로 공통 컴포넌트와 화면 전용 컴포넌트를 정한다. 반복되는 버튼과 입력은 역할과 동작이 같을 때 `shared/ui/`로 모은다. 프로젝트 카드, 불러오기 창, 캔버스 도구와 내보내기 패널은 해당 `pages/` 슬라이스에서 조립한다. 스타일은 기존 CSS 테마를 확장하고, 새 조작 요소로 대체한 마크업과 중복 스타일을 정리한다.
- 내보내기의 형식과 범위는 Select, 여백은 NumberField, JPG 품질은 Slider를 검토한다. 프로젝트 불러오기에는 Modal, Dialog와 FileTrigger의 합성을 검토한다. 화면 전용 조작에 필요한 경우 React Aria 훅을 사용한다. 각 값과 동작은 기존에 관리하는 곳에 연결하고, 저장과 합성 처리는 해당 기능에 둔다. [React Aria 구성](https://react-aria.adobe.com/getting-started), [Select](https://react-aria.adobe.com/Select), [NumberField](https://react-aria.adobe.com/NumberField), [Slider](https://react-aria.adobe.com/Slider), [Modal](https://react-aria.adobe.com/Modal), [FileTrigger](https://react-aria.adobe.com/FileTrigger)

- [캔버스 디자인 체계](../../../apps/canvas/DESIGN.md)를 선택 버튼의 값과 Chevron, 편집기 헤더의 텍스트와 이미지 추가 아이콘처럼 같은 줄에 놓인 요소에 적용한다. 데스크톱과 모바일에서 실제 크기로 렌더링한 화면을 비교한다. 중심 높이가 다르면 아이콘 그림의 위치를 보정하고 클릭 영역과 포커스 표시를 다시 확인한다.

공통 UI와 화면 전용 UI를 정비하는 같은 절차에서 디자인 규칙을 반영한다. 색상과 글자 및 여백 규칙은 공통 스타일로 적용하고 버튼, 입력과 선택 목록의 조작 상태는 React Aria 구성에 연결한다. 화면별 정보 우선순위와 패널 배치는 각 화면에서 구현한다. 기존에 삭제된 시안은 비교 기준에서 제외하고, 최신 요구사항과 디자인 규칙을 반영한 데스크톱 및 모바일 시안을 각각 마련해 완성 화면을 비교한다.

UI 교체에는 TDD를 적용하지 않는다. 기존 로컬 저장과 내보내기 검사를 실행하고, 데스크톱과 모바일 브라우저에서 시안의 배치, 간격, 아이콘의 시각적 중심과 포커스 표시를 비교한다. 모바일에서 터치 선택, 캔버스 이동, 화면 키보드가 열린 상태의 메모 입력과 편집 화면 복귀를 이어서 확인한다. 키보드와 터치로 형식 및 범위를 바꿔 JPG 품질 미리보기와 전체 여백이 반영되는지 확인한다. 파일 선택 취소와 불러오기 창 닫기 후 포커스, 편집기의 이미지 선택과 이동, 메모 입력과 자동 저장도 확인한다. 대단원 종료 리뷰에서 화면별 디자인 규칙 적용 내역과 남은 UI 중복을 확인하고 조치한다. 두 화면에서 320px 재배치 조건이 적용되는 구간, 200% 글자 확대, 포커스 표시와 주요 조작을 확인한 뒤 화면 통합과 배포 확인을 재개한다.

React Aria Components로 조작 버튼, 선택 목록, 여백과 품질 입력, 파일 선택과 불러오기 창을 연결했다. 편집기와 내보내기의 선택 목록 네 곳은 같은 `Choice`를 사용한다. 이미지별 품질과 전체 품질은 내보내기 안에서 슬라이더를 공유한다. 메모 입력은 기존 Yjs 연결이 DOM 값과 커서를 관리하므로 React Aria TextArea에 별도 TextField 상태를 붙이지 않는다.

Chromium 운영 빌드에서 ZIP 오류 창을 Esc로 닫고 불러오기 버튼으로 포커스가 돌아오는 것을 확인했다. 키보드로 전체 JPG 품질을 100%에서 99%로 바꿨고 여백을 24px로 입력했을 때 400×292px 합성본이 448×340px로 표시됐다. JPG 다운로드와 원형 선택 시 여백 입력이 사라지는 동작도 확인했다. 입력 직후 내보낸 SVG와 새로고침한 편집 화면에 메모가 남았고 변경한 이미지 너비가 유지됐다. 390px 화면에서 내보내기 패널을 열어 가로 넘침이 없음을 확인했다. 시안과의 최종 시각 비교와 실제 화면 키보드 검증은 남아 있다.

모바일 시안의 하단 편집 도구를 참고해 390px 화면에서는 캔버스를 먼저 표시하고, 이미지 선택 후 하단 도구에서 속성을 펼치게 했다. 캔버스 이동 도구는 캔버스 아래쪽에 놓고 주요 버튼의 높이는 44px로 적용했다. 1,053px 화면에서는 733px 캔버스와 320px 속성 패널이 나란히 표시됐다. Chromium 모바일 터치 에뮬레이션에서 속성 열기, 메모 추가와 입력, 캔버스 복귀, JPG 선택과 품질 변경을 확인했다. 품질을 20%로 변경한 뒤 미리보기가 표시됐고 가로 넘침은 없었다. 메모 입력은 브라우저 자동화로 실행했다.

UI 검토에서 선택 목록 네 곳과 품질 슬라이더 두 용도의 구현을 각각 공유하는 것을 확인했다. 모바일 패널을 접어도 같은 메모 입력과 저장 연결을 유지한다. 불러오기 요청의 ref는 진행 중 읽기를 취소하는 데 쓰며, 모바일 패널 상태는 선택된 이미지와 별도로 패널의 표시만 관리한다. 캔버스, 이미지 내보내기와 ZIP 저장은 같은 메모 본문 읽기 함수를 사용한다. Chromium에서 서로 다른 메모 두 개가 SVG와 ZIP 복원 후 SVG에 포함되는 것을 확인했다.

Vite 운영 빌드의 gzip JavaScript 크기는 도입 전 380.80kB에서 451.56kB로 늘었다. 같은 빌드 명령의 출력이며 실제 초기 로드 시간은 비교하지 않았다.

프로젝트 목록에 공통 글자 단계, 글자색, 구분선과 여백 토큰을 적용했다. 카드의 테두리를 하단 구분선으로 바꾸고 미리보기를 카드 너비에 맞췄다. 모바일 목록에서는 정보가 미리보기 아래로 읽히도록 단일 열과 4:3 미리보기 영역을 사용한다. Chromium 운영 빌드에서 1,200px에는 세 열, 390px와 320px에는 한 열이 표시됐다. 목록 제목은 24px이며 가로 넘침은 없었다. 편집기와 내보내기의 레이아웃, 글꼴 적용과 기기별 시안 비교는 이어서 진행한다.

캔버스 패키지가 Pretendard Variable 글꼴과 라이선스를 자체 제공한다. 편집기 속성 패널에 공통 여백과 구분선을 적용하고, 내보내기 제목, 닫기, 파일 정보와 저장 동작을 구분했다. Chromium에서 1,200px에는 캔버스 오른쪽에, 390px와 320px에는 캔버스 아래에 내보내기를 표시했다. 세 화면에서 Pretendard 로드, 제목 18px, 저장 버튼 44px, 가로 넘침 없음을 확인했다. 형식을 SVG와 PNG로 바꾸면 미리보기가 표시됐다. 실제 화면 키보드와 기기별 시안 비교는 남아 있다.

320px Chromium 화면에서 루트 글자 크기를 200%로 확대하자 확대 도구와 내보내기 버튼이 같은 줄에 고정돼 문서 스크롤 너비가 370px까지 늘었다. 버튼의 표시 크기를 줄이는 방법은 읽기와 조작에 영향을 주므로, 버튼의 조작 영역을 유지하고 너비가 부족하면 다음 줄로 보내는 방식을 적용했다. 같은 조건에서 편집기와 내보내기 화면의 문서 스크롤 너비는 308px, 목록은 305px이었다. 이 검사는 CSS 글자 확대를 사용했다.

키보드로 내보내기 패널을 닫으면 닫기 버튼이 제거되면서 포커스가 문서 본문으로 이동했다. 닫기 동작에 내보내기 버튼으로 포커스를 돌리는 처리를 연결했다. 1,200px와 390px Chromium에서 Enter로 열고 닫았을 때 두 화면 모두 내보내기 버튼이 포커스를 받고 2px 윤곽선이 표시됐다.

390×844px Chromium 화면에서 편집 파일 저장과 출력 조작이 각각 줄을 차지해 헤더가 165px였다. 버튼 높이를 낮추는 방식은 터치 영역을 줄이므로, 프로젝트 제목과 이미지 추가 및 편집 파일 저장을 첫 줄에 놓고 확대 도구와 이미지 내보내기를 둘째 줄로 묶었다. 같은 화면에서 헤더 높이는 113px로 줄었다. 320px에서 CSS 글자 크기를 200%로 높이면 확대 도구도 줄바꿈한다. 해당 조건에서 문서 스크롤 너비와 표시 영역이 모두 305px였고 헤더 버튼이 가로로 넘치지 않았다.

캔버스 이동 도구, 메모 입력, 이미지 너비와 내보내기 여백에 공통 입력 및 버튼 스타일을 적용했다. 메모와 여백의 중복 테두리 스타일은 공통 CSS로 이동했다. Chromium에서 이미지 너비 입력에 포커스를 주면 테마 색상의 테두리 한 겹이 표시됐다. 화면 이동 버튼을 누르면 선택 상태가 표시되고 보조 기술에도 전달됐다.

Android 14의 Pixel 6 Pro 에뮬레이터에서 운영 빌드를 Chrome으로 열고 모바일 상세 패널의 메모 입력을 터치했다. 412 CSS px 너비에서 Android 화면 키보드가 열리자 보이는 높이는 773px에서 461px로 줄었다. 입력란 하단까지 키보드 위에 보였고, 영문을 입력한 뒤 키보드를 닫으니 773px로 돌아왔다. 캔버스로 복귀했을 때 상세 패널이 접히고 메모 본문은 유지됐다. 한글 조합 입력과 실기기 동작은 이 검사에 포함하지 않았다.

선택 UI의 대체 글자를 공용 SVG Chevron으로 교체한다. 기기별 리뷰에서는 값과 Chevron을 실제 표시 크기로 보고 세로 중심이 같은 높이에 놓이는지 확인한다. Chromium 운영 빌드에서 1,200px와 390px 화면의 캔버스 입력 방식 선택 버튼을 캡처해 확인했다. 두 화면에서 글자와 Chevron이 같은 중심 높이로 보였고, 요소 상자의 세로 중심 차이는 0 CSS px였다. Chevron은 공통 선택 컴포넌트에서 제공한다.

Chromium 운영 빌드의 1,200px와 390px 화면에서 헤더의 이미지 추가 아이콘과 같은 줄의 텍스트, 확대율과 확대 및 축소 기호를 캡처해 시각적으로 비교했다. 모바일의 프로젝트 제목은 줄을 나눠 표시된다. 메모 부착 방향, 내보내기 형식과 범위는 선택값과 Chevron이 같은 높이로 보였다. 현재 내보내기 패널에는 닫기 텍스트가 표시되므로 제목과 닫기 글자의 배치를 확인했다.

Chromium DevTools Protocol로 메모 입력란에 한글 조합을 재현했다. ‘ㅎ’과 ‘한’을 조합한 상태에서 750ms를 기다려도 IndexedDB의 메모 변경분은 20건으로 유지됐다. ‘한글’을 확정한 뒤에는 21건이 됐고, 새로고침 후 확정한 두 글자가 기존 본문 끝에 한 번 추가된 것을 확인했다. 이 검사는 데스크톱 Chromium의 조합 이벤트와 저장을 확인했다.

기기별 배치 시안은 데스크톱에서 캔버스 옆에 설정을 두고, 모바일에서 캔버스 아래의 편집 도구로 상세 설정을 여는 구성으로 비교했다. Chromium 운영 화면에서 1,200px는 목록 카드 세 열과 캔버스 옆 320px 내보내기 패널을 표시했다. 390px는 목록 카드 한 열, 캔버스 아래의 속성 전환 버튼과 세로 내보내기 패널을 표시했다. 두 화면 모두 가로 넘침이 없었다. 시안과 운영 화면의 배치 및 시각적 정렬을 비교하고, 파일 선택과 포커스 복귀, 모바일 화면 키보드의 동작은 앞선 브라우저 검사로 확인했다.

UI 정비 종료 리뷰에서 선택값과 Chevron을 표시하는 공통 `Choice`, 품질 조절에 쓰는 슬라이더, 입력과 버튼의 공통 스타일을 확인했다. 목록과 편집기는 헤더의 탐색 대상과 실행할 동작이 다르므로 각각 조립한다. 모바일 패널의 표시 상태, 선택한 이미지와 내보내기 상태는 각 조작을 위해 따로 관리한다. 캔버스 DOM ref는 크기 관찰에, 내보내기 ref는 포커스 복귀에 사용한다. 같은 값을 여러 상태에 저장하거나 동일한 DOM 작업을 반복하는 연결은 발견하지 않았다. 화면 통합과 배포 확인을 재개한다.

## 편집 도구와 작업면 정비

[편집 화면의 디자인 사례](references/editor-visual-research.md)를 바탕으로 프로젝트 카드와 편집 도구의 배치를 정비했다. 기존 React Aria 버튼과 패널을 재사용했다. 편집기의 모바일 그리드와 도구 스타일은 `editor.css`에 두고, 패널을 열 때 가려진 이미지를 확인하는 동작은 `canvas-stage.tsx`에서 기존 시점 계산을 사용한다. 데스크톱 속성 패널 상태는 `use-inspector-panel.ts`와 `editor.tsx`에서 관리한다. 목록 카드와 내보내기 배율 표시는 각각 기존 `project-list.css`와 `export-preview.css`에서 조정했다.

기존 TypeScript 테스트 43건, lint, 타입 검사와 운영 빌드가 통과했다. 내장 브라우저의 1440×900 화면에서는 이미지를 선택하자 속성 패널이 열렸고 작업면 너비는 1120px이었다. 빈 작업면을 클릭해 선택을 해제하자 너비가 1440px로 돌아왔다.

390×844 화면에서는 작업면 높이가 732px이었다. 속성 패널을 열 때 사진이 전부 가려지던 배치에서는 사진이 패널 위에 표시됐다. 패널을 닫은 뒤 이미지 속성 버튼에 포커스가 돌아왔다. JPG를 선택하면 품질 조절이 표시됐고 미리보기 확대 시 배율이 100%에서 125%로 바뀌었다. 320px 화면에서는 페이지의 가로 스크롤이 생기지 않았다. 모바일 화면 검증은 브라우저 뷰포트에서 마우스로 수행했다.

## 최신 디자인 체계 적용과 기능 회귀 검증

이 절의 화면과 시안 비교는 기존 검증 기록이다. 이후 변경 작업의 시각 기준과 순서는 [변경된 요구사항 우선 적용](#변경된-요구사항-우선-적용)을 따른다.

[캔버스 디자인 체계](../../../apps/canvas/DESIGN.md)와 당시 기기별 UI 요구사항을 기준으로 다음 절차를 순서대로 진행한다. 앞선 검증 기록은 변경 전 동작을 확인하는 데 사용한다. 화면 또는 도구의 표현이 바뀌면 새 조작 위치에서 같은 기능을 다시 확인한다.

1. 데스크톱과 모바일 운영 화면에서 목록, 불러오기, 편집기, 상세 설정과 내보내기의 조작 및 상태를 확인한다. 화면별 디자인 규칙과 연결해 변경 대상, 재사용할 공용 UI와 유지할 동작을 정한다. 기존 프로젝트와 ZIP을 사용해 저장 상태와 출력의 비교 기준을 확보한다.
2. 공통 표면, 글자, 색상, 간격과 포커스를 먼저 정비한다. 목록은 메모 본문과 배경을 제외한 사진 배치 미리보기를 표시한다. 불러오기 창에는 밝고 불투명한 표면을 적용한다. 목록에서 프로젝트 열기, 오류 및 취소 뒤 포커스 복귀, 유효한 ZIP의 미리보기와 새 프로젝트 복원을 확인한다.
3. 편집기 작업면과 헤더의 겹침, 데스크톱 중앙 도구 모음과 우측 상세 패널, 모바일 하단 도구와 상세 패널을 적용한다. 두 화면에서 밝은 사진, 어두운 사진과 메모를 헤더 아래로 옮겨 콘텐츠 윤곽과 도구 대비를 비교한다. 이미지 추가, 단일 선택, 이동, 크기 조절, 캔버스 이동과 확대, 메모 부착과 자동 저장을 확인한다. 메모의 안쪽 여백은 좌우 12px, 상하 8px에서 비교를 시작한다. 화면 키보드가 열린 상태에서도 메모 입력과 패널 닫기를 확인한다.
4. 내보내기 패널의 미리보기와 조작을 상단에 배치한다. 투명 영역의 체크무늬, 확대 슬라이더, 현재 배율과 전체 보기를 확인한다. 마우스와 터치 드래그 및 키보드 방향키로 미리보기를 이동한 뒤에도 편집 캔버스, 출력 영역, 치수, 예상 용량과 같은 설정에서 내려받은 파일이 일치하는지 비교한다. PNG, SVG와 JPG의 품질 조작 위치, 전체 여백, 메모 안쪽 여백과 저장 제한을 다시 확인한다.
5. 데스크톱과 모바일의 목록부터 편집, 이미지 저장과 ZIP 복원까지 이어서 확인한다. 로딩, 빈 화면, 오류와 비활성 상태를 확인하고, 저장 실패 후 재시도 및 여러 탭의 변경 반영을 검증한다. 시각 검증에서는 광학 정렬, 포커스 한 겹, 좁은 화면과 글자 확대에서의 조작 가능 여부를 확인한다. 시각 변경은 브라우저 검증으로 확인한다. 미리보기 조작과 출력 설정의 독립성을 다루는 모델 규칙을 추가하거나 변경한다면 해당 동작에 TDD가 필요한지 판단한다.
6. 대단원 코드 리뷰에서 공용 UI와 상태 및 ref의 중복, 변경된 기능 접근 방법과 검증 누락을 확인한다. 화면마다 적용 결과와 회귀 검증 결과를 기록한다. 요구사항에 정한 기능을 끝까지 사용할 수 있고 확인된 회귀를 해결한 뒤 화면 통합 검증을 진행한다.

[편집 조작](requirements.md#편집-조작)과 [이미지 내보내기 조건](requirements.md#이미지-파일로-저장)을 3단계와 4단계에 적용한다. 3단계에서는 속성 패널을 오른쪽 패널과 하단 패널로 각각 구성한다. 두 화면에서 썸네일과 이름 수정, 배치 비율과 크기, 메모 표시와 부착 방향, 이미지별 JPG 품질을 확인한다. 메모 본문은 캔버스에서 직접 편집한다. 4단계에서는 내보내기의 미리보기 조작, 형식과 범위 선택, 조건부 여백과 품질, 파일 정보와 저장을 배치한다. 모바일에서 선택 영역을 그린 뒤 미리보기로 돌아오는 흐름을 확인한다.

5단계에서는 이름을 비워 저장한 후 값을 고쳐 재시도한다. 모바일에서 패널을 닫고 다시 열거나 영역을 그리기 위해 캔버스로 돌아와도 이미 반영한 편집과 현재 내보내기 설정을 확인할 수 있어야 한다. 키보드 및 터치로 네 패널의 닫기, 선택과 슬라이더를 조작하고 화면에 보이는 글자와 아이콘의 중심을 비교한다. 배치 비율의 반올림이나 상한 등 모델 동작을 변경할 때에는 기존 검사로 해당 조건을 확인할 수 있는지 살핀 뒤 TDD 적용 범위를 정한다.

3단계에서 메모 표시 스위치를 배치하고 표시 상태를 프로젝트에 저장한다. 메모를 숨긴 뒤 프로젝트를 다시 열어도 숨겨져 있어야 한다. 다시 표시하면 원문과 부착 상태가 돌아오는지 확인한다. 4단계에서는 합성본의 바깥 치수에 영향을 주는 메모 한 개를 숨긴다. 전체 및 선택 영역의 미리보기와 PNG, SVG, JPG 저장에서 메모의 본문과 배경이 빠지는지 검사한다. 전체 출력 치수는 표시 중인 요소로 계산한다.

같은 프로젝트의 편집용 ZIP을 새 프로젝트로 불러오면 메모는 숨겨진 상태여야 한다. 스위치를 켰을 때 원문, 방향, 크기와 이미지 연결이 유지되는지 확인한다. 표시 상태가 없는 기존 프로젝트와 ZIP은 메모가 보이는지 검사한다. 합성 대상 계산과 표시 상태가 있는 ZIP 및 기존 ZIP의 복원을 기존 검사로 확인할 수 없으면 TDD를 적용한다.

메모 표시 스위치는 React Aria Switch를 사용한다. 편집 Provider에 표시 상태 저장을 연결하고 기존 저장 완료 대기 함수에 포함했다. IndexedDB 메모 레코드와 ZIP에 선택 필드로 저장하므로 이전 레코드와 ZIP도 읽을 수 있다. 캔버스와 합성 요청은 표시 중인 메모만 그린다. ZIP은 메모 전체를 보존한다. [React Aria Switch](https://react-aria.adobe.com/Switch)

Chromium의 1,440px 화면과 390px 터치 화면에서 스위치 조작, 새로고침, ZIP 저장 및 새 프로젝트 복원, 키보드로 다시 표시를 확인했다. 재표시 후 합성본 치수는 900×600px에서 900×672px로 바뀌었다. 세 형식의 다운로드를 확인했고 SVG에 숨긴 본문이 없는지 검사했다. ZIP에서 표시 필드를 뺀 이전 형식도 가져와 메모가 표시되고 원문이 남는지 확인했다. 기존 테스트 15건, ESLint와 운영 빌드가 통과했다. 선택 영역과 래스터 파일의 픽셀 비교 및 자동 회귀 검사 추가는 남아 있다.

데스크톱 속성은 캔버스 오른쪽에서 열고 모바일 속성은 하단 도구에서 여는 고정 패널로 구성했다. 두 화면에 같은 속성 입력을 한 번만 배치한다. 배치 비율은 기존 슬라이더를 재사용하고 조절 중인 값만 임시로 보관한다. 확정한 값은 기존 크기 저장 동작에 전달한다. 부착 방향은 React Aria RadioGroup으로 구성해 Chevron 네 개 중 현재 방향을 표시하고 방향키로 바꿀 수 있게 했다. [React Aria Slider](https://react-aria.adobe.com/Slider), [React Aria RadioGroup](https://react-aria.adobe.com/RadioGroup)

Chromium 1,440px와 390px에서 배치 비율의 최솟값, 원본 크기 복원, 방향키로 아래에서 오른쪽으로 부착 방향 변경 및 닫기 뒤 포커스 복귀를 확인했다. 화면 캡처에서 데스크톱 우측 패널과 모바일 하단 패널을 비교했다. ESLint, 운영 빌드와 기존 테스트 15건이 통과했다. 실제 화면 키보드가 열린 상태의 입력과 패널 닫기는 남아 있다.

목록 카드와 이미지 내보내기는 기존 합성 처리를 공유한다. 카드용 입력에는 사진 배치만 담는다. Chromium 운영 빌드에서 240×160px 사진 아래에 메모를 붙인 뒤 확인한 카드 미리보기는 240×160px였고, 전체 PNG 미리보기는 메모를 포함해 240×232px였다. 운영 빌드, ESLint와 기존 테스트 15건이 통과했다.

프로젝트가 한 개일 때 데스크톱 목록에서 미리보기가 가로 공간을 모두 차지해 제목이 첫 화면 아래로 밀렸다. `auto-fit`이 비어 있는 열을 접으면서 남은 한 열에 전체 너비를 배정했다. 카드 최대 너비를 따로 지정하는 방식도 검토했다. 목록의 열 너비를 프로젝트 수와 무관하게 유지하고 기존 반응형 열 구성을 쓰기 위해 `auto-fill`을 적용했다. [CSS Grid의 자동 반복 열](https://www.w3.org/TR/css-grid-2/#auto-repeat)

같은 Chromium 세션에서 1,440×900 화면의 변경 전후 스타일을 비교했다. 프로젝트 한 개의 미리보기는 약 1,354×1,083px에서 320×256px로 줄었고 제목의 위쪽 위치는 화면 상단 기준 1,288px에서 461px로 이동했다. 프로젝트가 두 개여도 각각 같은 너비였다. 390px 화면에서는 변경 전후 모두 358×269px였고 두 프로젝트가 한 열에 표시됐다. 기존 CSS 동작과 화면 배치를 확인하는 절차라 새 테스트 파일은 추가하지 않았다.

이름을 비워 저장하면 React Aria가 입력에 네이티브 유효성 오류를 설정했다. 값을 고쳐도 브라우저가 폼 제출을 가로막아 다시 저장할 수 없었다. 이름 입력에 ARIA 검증을 적용해 폼의 기존 검증 함수가 저장 여부를 판단하게 했다. 사용자가 이름을 다시 입력하면 오류 메시지를 지운다. Chromium의 1,440px와 390px 화면에서 공백 제출 뒤 정상 이름으로 저장하고 이름 수정 버튼으로 포커스가 돌아오는 것을 확인했다. ESLint와 운영 빌드가 통과했다. 브라우저가 폼 제출을 막는 문제라 실제 브라우저에서 재현과 수정을 확인했다. [React Aria TextField 검증](https://react-aria.adobe.com/TextField#validation)

데스크톱 Chromium과 Pixel 7 터치 에뮬레이션에서 잘못된 ZIP의 오류와 불러오기 버튼 비활성, 취소, 정상 ZIP의 파일명과 대표 이미지, 새 프로젝트 복원을 확인했다. 불러오기 창은 흰색 불투명 표면이었고 데스크톱에서는 닫힌 뒤 목록의 불러오기 버튼으로 포커스가 돌아왔다. 원본과 복원 프로젝트의 사진 전용 카드 미리보기는 각각 240×160px였다.

모바일에서 상세 패널을 열었을 때 메모 추가 버튼이 두 개 나타났다. 메모 부착과 이미지 품질이 같은 배치 ID를 React 키로 사용했다. 두 컴포넌트의 키에 각각의 역할을 구분해 배치 변경 시 초기화되는 동작을 유지했다. 수정 뒤 두 화면에서 메모 추가 버튼이 하나만 표시됐고 메모를 작성한 프로젝트를 ZIP으로 저장하고 불러올 수 있었다.

편집기 헤더에 반투명 표면을 적용했다. 데스크톱은 선택, 화면 이동, 이미지 추가와 내보내기를 중앙에 둔다. 모바일은 내보내기를 상단 텍스트로 표시하고 화면 이동, 이미지 추가와 배율을 캔버스 아래에 둔다. 기존 배율과 도구 선택 상태는 같은 캔버스에서 관리한다. 메모 안쪽 여백의 비교값은 가로 12px, 세로 8px로 적용했다.

Chromium 운영 빌드의 1,440px 데스크톱과 320px 터치 에뮬레이션에서 이미지 추가, 메모 작성, 선택과 화면 이동 도구 전환, 125% 확대, 내보내기 미리보기와 닫기 뒤 포커스 복귀를 확인했다. 두 화면에서 문서에 가로 넘침은 없었다. 빌드, ESLint와 기존 테스트 15건은 통과했다. 밝고 어두운 사진과 메모가 헤더 아래를 지날 때의 시각 검사, 모바일 화면 키보드 및 최신 메모 여백의 출력 픽셀 비교는 남아 있다.

내보내기 패널 상단에서 체크무늬가 있는 미리보기를 제공한다. 확대는 맞춤 크기 기준 100~400%로 조절한다. 미리보기의 배율은 패널 내부에서 관리하고 이동에는 미리보기 요소의 스크롤 위치를 사용한다. 배율과 이동은 파일 생성 요청에 전달하지 않는다.

Chromium 운영 빌드의 1,440px 화면과 320px 모바일 에뮬레이션에서 키보드로 미리보기를 400%까지 확대하고 방향키로 이동했다. 데스크톱에서는 마우스 드래그도 확인했다. 조작 전후 PNG 다운로드는 두 화면 모두 1,437바이트였고 바이트가 일치했다. 편집 캔버스는 100%를 유지했다. 전체 보기를 누르자 미리보기는 100%와 스크롤 원점으로 돌아왔다. 터치 드래그와 나머지 출력 형식의 바이트 비교는 후속 검증에 포함한다.

Pixel 7을 에뮬레이션한 Chromium 운영 빌드에서 240×160px 이미지와 메모를 내보냈다. SVG와 JPG 미리보기를 각각 400%로 확대한 뒤 터치 입력으로 끌자 미리보기의 스크롤 위치가 가로 80px, 세로 35px 이동했다. 조작 전후에 내려받은 SVG는 각각 2,411바이트, JPG는 각각 2,488바이트였고 형식별로 바이트가 일치했다. 편집 캔버스의 배율은 100%를 유지했다.

Chromium 운영 빌드에서 240×160px 검정 이미지 아래에 메모를 붙여 PNG, SVG와 JPG를 다운로드했다. 세 파일의 치수는 240×232px였다. SVG의 메모 상자는 이미지 바로 아래에 있었고 본문 좌표는 상자의 왼쪽에서 12px, 위에서 8px 떨어져 있었다. PNG와 JPG 모두 이미지의 마지막 줄 다음에 흰색 메모 상자가 시작됐다. 검게 보이는 첫 글자 픽셀은 메모 상자의 왼쪽에서 13px, 위에서 8px 떨어져 있었다. 가로 1px 차이에는 글자 자체의 여백이 포함된다.

Chromium에서 밝은 황색과 어두운 남색 영역이 있는 이미지를 사용해 헤더가 겹친 화면을 확인했다. 데스크톱에서는 두 배경의 색과 경계가 반투명 헤더 너머로 보였다. 모바일에서는 작업면이 헤더 아래 행에서 시작해 이미지가 겹치지 않았다. 작업면을 헤더 행까지 배치한 뒤 Pixel 7 에뮬레이션에서 두 색의 경계와 프로젝트명, 내보내기 글자를 확인했다. 메모가 겹치는 상태와 화면 키보드는 추가로 확인한다.

Chromium 데스크톱과 Pixel 7 에뮬레이션에서 메모를 이미지 위에 붙이고 화면 이동 도구로 헤더와 겹치게 했다. 두 화면 모두 헤더 아래로 이어지는 메모 배경의 형태를 구별할 수 있었고, 헤더 도구와 글자는 읽을 수 있었다. 헤더 아래의 메모 글자는 흐리게 보였다. 실제 화면 키보드가 열린 상태는 확인하지 않았다.

Chromium 운영 빌드의 320px, 412px 모바일 에뮬레이션과 1,440px 데스크톱에서 이미지와 메모가 있는 편집기를 확인했다. 루트 글자 크기를 200%로 설정하고 상세 설정과 PNG 미리보기를 차례로 열었다. 문서의 스크롤 너비는 각각 320px, 412px, 1,440px였고 버튼, 메모 입력과 이미지의 오른쪽 가장자리가 화면 너비를 넘지 않았다. 이 확인에는 Android 화면 키보드가 포함되지 않았다.

공용 조작 UI를 검토해 이미지별 JPG 품질, 전체 JPG 품질과 미리보기 배율의 슬라이더 표시 및 키보드 연결을 하나의 React Aria 컴포넌트로 모았다. 값과 변경 시점은 사용하는 화면에서 각각 관리한다. 공용 선택 목록에서는 키보드로 접근할 때 기존 2px 포커스 윤곽을 표시하고 포인터 조작에서는 테두리 색으로 상태를 표시한다. Chromium 운영 빌드에서 Tab으로 형식에 접근했을 때 2px 윤곽을 확인했다. 키보드로 이미지별 품질과 전체 품질을 각각 99%로 조절하고 미리보기는 400%로 확대했다. 운영 빌드, ESLint와 기존 테스트 15건이 통과했다.

헤더를 작업면에 겹쳐 배치하면서 전체 보기가 캔버스 전체 높이를 기준으로 맞추면 콘텐츠가 상단 조작 아래에 놓일 수 있었다. 전체 보기에서 캔버스 상단과 화면 조작 영역 하단의 실제 위치를 읽어 남은 높이에 맞춘다. CSS 높이를 중복해서 정하는 방법은 줄바꿈이나 글자 확대에 대응하기 어려워 사용하지 않았다. 이 여백은 화면 배율과 시점 계산에 사용한다.

Chromium 데스크톱 1,440px와 Pixel 7 에뮬레이션 412px에서 세로로 긴 240×740px 이미지 위에 메모를 붙였다. 전체 보기 뒤 그려진 픽셀의 상단은 화면 조작 하단에서 두 화면 모두 약 24px 떨어졌다. 하단 역시 캔버스 끝에서 약 24px 떨어졌다. 운영 빌드, ESLint와 기존 테스트 15건이 통과했다.

Chromium 데스크톱과 Pixel 7 에뮬레이션에서 240×160px 사진과 메모를 편집한 뒤 PNG와 ZIP을 저장했다. 목록에서 ZIP을 새 프로젝트로 불러오고 PNG를 다시 저장했다. 복원 전후 PNG는 두 환경 모두 3,298바이트였고 파일의 바이트가 일치했다. 같은 브라우저 프로필에서 복원한 프로젝트를 두 탭으로 열고 두 번째 탭에서 메모를 수정하자 첫 번째 탭의 입력란에 새 본문이 반영됐다.

Chromium 1,440px 화면과 Pixel 7 에뮬레이션에서 너비 12,260px의 PNG를 열고 내보내기 여백을 0px에서 24px로 바꿨다. 출력 너비가 12,308px가 되자 크기 한도 안내가 표시되고 저장 버튼이 비활성화됐다. 여백을 다시 0px로 바꾸자 미리보기가 갱신됐고 PNG를 다운로드할 수 있었다.

Chromium의 1,440px 데스크톱과 Pixel 7 에뮬레이션에서 이미지를 추가한 뒤 네트워크를 끊었다. 오프라인 상태에서 메모를 작성하고 해당 세션의 첫 PNG와 편집용 ZIP을 차례로 저장했다. 두 환경 모두 다운로드 오류 없이 `.nwlee.png`와 `.nwlee.zip`을 생성했다. 앱이 이미 열린 상태를 대상으로 확인했다.

Chromium 운영 빌드에서 5,100×5,100px 불투명 무작위 색상 이미지를 전체 PNG로 내보냈다. 출력 치수와 픽셀 수는 한도 안에 있었으나 합성 파일의 예상 용량은 85.33 MiB였다. 64 MiB 초과 안내가 표시됐고 이미지 저장 버튼은 비활성 상태였다. 같은 입력에서 JPG로 전환한 뒤 20초 안에 다운로드를 관측하지 못했다. 형식 변경으로 용량 한도 안에 들어왔을 때 저장이 재개되는지는 이 실행에서 확인하지 못했다.

같은 5,100×5,100px 입력으로 다시 확인했다. PNG가 85.33 MiB로 차단된 상태에서 JPG로 전환하고 전체 품질을 1%로 낮췄다. 새 미리보기가 표시되자 예상 용량은 0.43 MiB였고 저장 버튼이 활성화됐다. 저장한 `.nwlee.jpg`는 446,622바이트였다.

Chromium 운영 빌드에서 메모에 한글을 입력한 뒤 캔버스의 본문 영역에 글자 픽셀이 그려지는 것을 확인했다. 프로젝트를 새로고침한 뒤 같은 이미지를 선택하자 입력란에 본문이 표시됐다. SVG 미리보기의 텍스트 요소에도 같은 본문이 포함됐다.

Pixel 7 터치 에뮬레이션에서 모바일 상세 설정을 열고 메모를 입력한 직후 내보내기를 열었다. 미리보기가 생성됐고, 닫자 헤더의 내보내기 조작으로 포커스가 돌아왔다. 상세 설정을 닫았다 다시 열어도 입력한 본문이 유지됐다. 이 검사는 브라우저의 터치 입력을 사용했다. Android 시스템 키보드가 열린 상태는 별도 확인이 필요하다.

코드 리뷰에서 모바일 도구 배치가 헤더 자식의 순서와 태그에 의존하는 부분을 수정했다. 편집 페이지가 도구별 배치 위치를 지정하고, 이미지 추가와 ZIP 저장 컴포넌트는 각 동작을 맡는다. 도구와 배율의 DOM 참조는 캔버스 조작을 배치하는 데 사용한다. 내보내기 미리보기의 참조는 스크롤 대상과 진행 중 드래그를 다루며 편집 캔버스의 상태와 독립적이다. Chromium의 320px와 1,440px 화면에서 도구의 배치와 ZIP 다운로드를 확인했다. 운영 빌드, ESLint와 기존 테스트 15건이 통과했다.

미리보기의 확대 기준을 가로와 세로가 모두 들어가는 맞춤 크기로 통일했다. 기존에는 세로로 긴 이미지에서 배율을 올리는 순간 높이 제한이 풀리고 패널 너비를 기준으로 확대됐다. Chromium의 1,440px 데스크톱과 412px 모바일 에뮬레이션에서 240×740px PNG 미리보기가 100%에서 약 288px 높이로 들어갔다. 125%에서는 약 360px로 확대됐고 전체 보기로 처음 크기가 복원됐다.

Pixel 7 에뮬레이션에서 Tab이 프로젝트 목록에서 캔버스 아래의 도구로 이동한 뒤 헤더의 내보내기로 되돌아오는 것을 확인했다. 모바일 그리드의 행 순서를 사용하자 Chromium에서 프로젝트 목록 다음으로 내보내기로 이동했고, 하단에서는 확대와 축소 뒤 편집 파일 저장에 도달했다. 캔버스 내부의 조작은 하단 도구 뒤에 남아 있다. 브라우저 간 탐색 순서는 추가 확인이 필요하다.

WebKit 27.2와 Firefox 157에서는 그리드 탐색 순서 속성을 지원하지 않아 프로젝트 목록에서 내보내기로 바로 이동하지 않았다. 모바일 헤더의 내보내기를 DOM에서도 하단 도구보다 앞에 배치했다. 412px 화면에서 Chromium 156, WebKit 27.2와 Firefox 157 모두 프로젝트 목록에서 Tab을 눌러 내보내기로 이동했다. Enter로 패널을 연 뒤 너비를 1,440px로 바꾸고 닫아도 현재 내보내기 조작으로 포커스가 돌아왔다. 세 브라우저에서 접근 가능한 내보내기 버튼은 하나였다.

Chromium의 412×320px 모바일 에뮬레이션에서 메모 입력란으로 스크롤하면 상세 설정을 닫는 조작의 위쪽 좌표가 화면 위쪽 기준 -162px로 벗어났다. 상세 설정이 열려 있을 때만 기존 전환 버튼을 화면 상단에 유지했다. 패널에 닫기 버튼을 하나 더 추가하는 방식도 가능하지만 같은 동작을 두 곳에서 표시하므로 기존 버튼을 사용했다. 입력란에 스크롤 여백을 두어 상단 도구가 본문을 가리지 않게 했다.

같은 화면 크기와 조작으로 확인했을 때 닫기 버튼의 위쪽 좌표는 85px, 메모 입력란의 위쪽과 아래쪽은 각각 184px와 280px였다. 버튼을 터치해 닫고 상세 설정을 다시 열었을 때 입력한 본문이 유지됐다. 화면 높이를 줄여 확인한 검사이며 실제 Android 화면 키보드가 열린 상태는 추가로 확인한다.

Android 14 에뮬레이터를 소프트웨어 그래픽 모드로 다시 실행했다. Chrome 주소창에서 시스템 키보드가 표시됐지만, 캔버스 프로젝트 목록은 DOM에서 확인할 수 있는 텍스트와 카드가 에뮬레이터 화면에 그려지지 않았다. 주소창에서 확인한 키보드 동작은 앱 안에서의 메모 입력과 패널 닫기 검증에 포함하지 않는다.

Chromium, WebKit과 Firefox의 412px 화면에서 키보드로 내보내기를 열었다. Tab으로 형식 선택에 도달했을 때 세 브라우저 모두 2px 실선 포커스 윤곽을 표시했다. 닫기 버튼에서 Enter를 누르자 헤더의 내보내기로 포커스가 돌아왔다.

내보내기 패널에서 예상 용량의 정확한 바이트 수를 표시한다. 1 MiB 이상이면 MiB 환산값도 함께 표시한다. Chromium의 412px 화면에서 240×160px 이미지를 PNG, SVG와 JPG로 저장했다. 표시한 1,438바이트, 2,092바이트와 1,208바이트는 각각 다운로드 파일의 크기와 일치했다.

상세 설정에서 메모 본문을 부착 방향 위로 옮겼다. Chromium 데스크톱 1,440px와 Pixel 7 에뮬레이션에서 본문을 입력하고 부착 방향을 위로 바꾼 뒤 본문이 그대로 유지되는지 확인했다.

사진 이름은 [이미지 배치 요구사항](requirements.md#이미지-배치)에 따라 상세 설정에서 수정한다. 이름은 원본 레코드와 ZIP 명세의 선택 필드로 저장한다. 기존 로컬 자료에 남아 있는 업로드 파일명을 읽을 수 있으며, 이름 정보가 없는 ZIP의 사진에는 이름을 지정할 수 있다. ZIP 원본 항목명과 스키마 버전은 유지한다. 이름 저장은 기존 편집 Provider의 저장 후 재조회 흐름을 사용하고, ZIP 저장은 진행 중인 이름 쓰기를 기다린다.

Chromium 1,440px 데스크톱과 320px 모바일 에뮬레이션에서 파일명 표시, 빈 이름 거부, 취소 후 포커스 복귀, 한글 이름 저장, 새로고침과 새 프로젝트로 ZIP 복원 뒤 이름 유지를 확인했다. 코드 리뷰에서 이름 입력의 임시 값은 폼에 두고 저장된 이름은 프로젝트 문서에서 읽음을 확인했다. 공용 React Aria 입력 및 버튼 스타일을 사용했고, 이름과 품질 쓰기의 완료 추적을 같은 Provider에서 관리한다. 기존 ZIP의 이름 없는 레코드를 받아들이는 처리는 코드에서 확인했으며 이번 브라우저 검증은 새로 생성한 ZIP을 대상으로 했다.

데스크톱 내보내기는 작업면 옆의 화면 상단부터 시작한다. 모바일은 캔버스 위 하단 패널을 사용하며, 영역 그리기 동안 취소 조작만 남겨 작업면을 드러낸다. 두 속성 및 내보내기 화면의 제목과 닫기 아이콘은 같은 컴포넌트를 사용한다. 형식과 범위는 React Aria RadioGroup으로 구성했다. 영역을 그리는 동안 패널을 유지하므로 형식과 품질을 다시 설정할 필요가 없다.

Chromium의 1,440px 데스크톱 마우스 및 390px 모바일 터치 검사에서 미리보기 확대가 파일 정보에 영향을 주지 않았다. 선택 영역에 들어가면 균일 여백이 사라졌다. 100×80px 영역을 그린 뒤 JPG 형식과 품질값이 유지됐으며 JPG 파일을 내려받았다. 닫으면 헤더의 내보내기로 포커스가 돌아왔다. ESLint, 운영 빌드와 기존 테스트 15건이 통과했다. 신규 계산 규칙 없이 기존 출력 모델을 연결한 화면 단계이므로 조작과 결과는 브라우저에서 검사했다.

영역 그리기를 열거나 취소할 때 기존 버튼이 숨거나 사라지면서 포커스가 문서 본문으로 이동했다. 그리기를 시작하면 취소 버튼에 포커스를 두고, 취소하거나 영역을 확정하면 영역 그리기 버튼으로 돌려보낸다. Chromium의 1,440px와 390px에서 Enter로 시작과 취소를 조작하고, 포인터로 영역을 확정한 뒤 포커스를 확인했다. 패널 닫기 시 헤더의 내보내기로 복귀하는 동작도 유지됐다. [W3C 키보드 포커스 순서](https://www.w3.org/WAI/WCAG22/Understanding/focus-order.html)

숨긴 메모의 영역을 포함하는 100×100px 선택 영역을 Chromium에서 PNG와 JPG로 내려받아 디코딩했다. 메모 자리의 표본은 PNG에서 투명했고 JPG에서 흰색이었다. 이미지 안쪽 표본은 원본 RGB (32, 64, 128)에 대해 PNG는 같은 값, JPG는 (33, 64, 128)이었다. 자동 검사에는 숨긴 메모가 합성 요청과 전체 출력 치수에서 빠지는 조건, ZIP 메타데이터에서 원문 및 숨김 상태 보존, 표시 필드가 없을 때의 재표시를 추가했다. 실제 ZIP 다운로드와 복원은 앞선 브라우저 검증에서 확인했다.

패널 통합 검사에서 모바일 속성과 내보내기의 고정 위치, 스크롤과 제목 고정 스타일이 중복돼 합쳤다. 패널별 최대 높이와 영역 그리기 상태는 각 화면의 역할에 따라 유지했다. Chromium의 1,440px, 390px와 320px에서 메모를 입력한 뒤 내보내기를 열고 다시 속성으로 돌아오면 입력한 본문이 유지됐으며 가로 스크롤이 없었다. 모바일은 보이는 높이를 460px로 줄인 뒤 스크롤로 입력란과 닫기 버튼에 접근할 수 있었다. 화면 크기를 조절한 검사이며 시스템 키보드를 연 검증은 남아 있다.

320×460px에서 루트 글자 크기를 200%로 설정하자 미리보기 배율 도구의 고정 최소 너비와 확대된 버튼이 같은 줄에 들어가지 않았다. 문서 너비는 320px로 보였지만 내보내기 패널 내부 스크롤 너비는 431px였다. 버튼 크기를 줄이는 대신, 폭이 부족한 화면에서 배율 숫자를 다음 줄에 두고 슬라이더가 남은 너비를 사용하도록 했다. Chromium과 Firefox에서 패널 스크롤 너비가 431px에서 320px로 줄었다. WebKit에서는 이 검사에서 미리보기 표시를 확인하지 못했다. [WCAG 글자 크기 조절](https://www.w3.org/WAI/WCAG22/Understanding/resize-text.html)

WebKit의 iPhone 15 에뮬레이션과 영구 프로필에서 운영 빌드로 다시 확인했다. PNG 원본을 포함한 프로젝트에서 합성본 미리보기와 PNG 다운로드가 동작했다. 일반 WebKit 세션에서는 파일 추가 뒤 속성 버튼이 활성화되지 않는 경우가 있어 별도로 남겨 둔다. 이전 미리보기 시간 초과를 내보내기 렌더러의 결함으로 단정할 수 없다.

320×460px, 글자 크기 200%에서 패널에 적용한 좌우 여백도 확대되면서 한국어 제목이 세 줄로 나뉘었다. 제목 크기나 닫기 버튼을 줄이는 대신 화면 폭에 맞게 좌우 여백을 제한하고 단어 사이에서 줄을 나눴다. Chromium, Firefox와 WebKit에서 같은 화면에 변경 전 스타일을 다시 적용해 비교했다. 내보내기 제목 높이는 162px에서 108px로 줄었고 패널 스크롤 너비는 320px를 유지했다. 세 브라우저에서 PNG를 저장했다.

WebKit에서 일반 자동화 컨텍스트로 이미지 추가 실패를 재현했다. 파일 선택은 완료됐고 별도의 PNG 디코딩 검사도 성공했다. 같은 컨텍스트의 IndexedDB에서 File과 Blob을 저장하면 `Error preparing Blob/File data to be stored in object store`로 트랜잭션이 중단됐고 Uint8Array 저장은 성공했다. 영구 프로필에서는 앞선 PNG 추가와 내보내기가 동작했다. WebKit은 임시 세션의 IndexedDB Blob 쓰기를 막는 동작을 기록하고 있다. [WebKit 임시 세션의 Blob 쓰기](https://bugs.webkit.org/show_bug.cgi?id=286561)

[사용 환경](requirements.md#사용-환경)에 따라 Safari의 초기 검증은 일반 브라우징을 기준으로 한다. 비공개 브라우징 지원을 검토할 때는 원본 바이트 저장 형식, 기존 Blob 호환과 대표 이미지 열 장의 메모리 사용량을 확인한다.

편집 작업면의 단색 배경을 옅은 회보라색 바탕과 반투명 표면의 두 층으로 바꿨다. 작업면 배경에만 적용해 사진과 메모의 렌더링은 기존과 같다. Chromium 1,440px와 390px 화면을 캡처해 작업면을 확인했다. 같은 프로젝트를 새 표면과 이전 단색 표면에서 PNG로 저장했고 두 화면 모두 각 파일이 1,024,860바이트로 내용도 일치했다. ESLint, 운영 빌드와 기존 테스트 17건이 통과했다. [CSS 색상 투명도](https://www.w3.org/TR/css-color-4/#alpha-syntax)

데스크톱에서 편집 작업면이 화면 아래까지 닿지 않았고, 오른쪽 패널이 길면 캔버스와 함께 늘어났다. 편집 영역에 화면 높이를 지정하고 패널 내부만 스크롤하도록 바꿨다. 전체 문서를 스크롤하는 방식도 검토했으나 패널 아래쪽을 편집할 때 캔버스가 시야에서 벗어날 수 있어 패널 내부 스크롤을 선택했다. Chromium의 1,440×900px 빈 편집 화면에서 작업면 높이는 675px에서 900px로 늘었다. 높이 550px에서 속성과 내보내기 패널을 각각 스크롤해도 캔버스 높이는 550px, 문서 스크롤 위치는 0px였다. 너비를 390px로 바꾸면 내보내기는 하단에 고정됐다. ESLint와 운영 빌드가 통과했다. [CSS 뷰포트 길이](https://www.w3.org/TR/css-values-4/#viewport-relative-lengths)

데스크톱에서 긴 패널을 아래로 스크롤하면 제목과 닫기 버튼이 함께 화면 밖으로 이동했다. 별도 닫기 버튼을 반복해서 두는 대신 두 패널의 기존 제목 줄을 스크롤 영역 상단에 고정했다. Chromium 1,440×480px에서 두 패널을 각각 끝까지 스크롤했다. 화면 상단 기준 닫기 버튼의 위쪽 좌표는 속성에서 −27px에서 152px로, 내보내기에서 −177px에서 24px로 바뀌었다. 변경 뒤 두 버튼의 중앙이 화면에 보이고 포인터 입력을 받는 것을 확인했다. ESLint와 운영 빌드가 통과했다. [CSS 고정 위치](https://www.w3.org/TR/css-position-3/#sticky-pos)

모바일 헤더의 프로젝트 목록 링크를 시안과 같이 왼쪽 Chevron으로 표시했다. 링크는 프로젝트 목록으로 이동하며 접근 가능한 이름과 44×44px 조작 영역을 제공한다. Chromium 320px와 390px에서 Tab으로 링크 다음의 내보내기에 도달했고, Enter로 목록에 돌아갔다. 1,440px 데스크톱에서는 기존 텍스트 링크가 표시됐다. ESLint와 운영 빌드가 통과했다. [WCAG 조작 영역 크기](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html)

형식을 바꾸면 새 이미지가 준비되는 동안 미리보기 컴포넌트가 사라져 배율과 스크롤 위치가 초기화됐다. 배율을 편집 페이지 상태로 옮기는 대신 미리보기의 DOM과 크기 상자를 유지하고, 생성 중에는 이미지 자리에서 상태를 표시한다. 저장 가능 여부는 계속 최신 요청의 파일로만 판단한다. Chromium 1,440px와 390px에서 PNG 미리보기를 400% 확대하고 오른쪽으로 32px 이동한 뒤 JPG로 바꿨다. 400%와 32px가 유지됐고, 전체 보기 전후에 내려받은 JPG는 397,493바이트로 내용도 같았다. ESLint, 운영 빌드와 테스트 17건이 통과했다. [React 컴포넌트 상태 보존](https://react.dev/learn/preserving-and-resetting-state)

모바일에서 키보드로 내보내기를 열고 Tab을 누르면 열린 패널 뒤의 선택 도구로 이동했다. 기존 패널 제목의 닫기 버튼을 초기 포커스로 지정해 그 다음 Tab이 설정으로 이어지도록 했다. Chromium, Firefox와 WebKit의 1,440px 및 390px 화면에서 Enter로 열기, 패널 안에서 Tab 이동, 닫기 후 헤더 조작으로 복귀를 확인했다. CSS 배치나 새 포커스 상태를 추가하지 않고 React Aria Button의 초기 포커스를 사용했다. ESLint와 운영 빌드가 통과했다. [React Aria Button](https://react-aria.adobe.com/Button), [WCAG 포커스 순서](https://www.w3.org/WAI/WCAG22/Understanding/focus-order.html)

모바일 이미지 속성을 열면 공용 제목의 닫기 버튼으로 포커스가 이동한다. 속성 입력은 접힌 동안에도 유지되므로 초기 마운트에만 적용되는 자동 포커스 대신 패널이 열릴 때 버튼 ref를 사용한다. Chromium과 Firefox의 390px 화면에서 키보드로 패널을 열고 Tab으로 이름 수정에 도달한 뒤, 패널을 닫아 속성 열기 조작에 포커스가 돌아오는 것을 확인했다. ESLint와 운영 빌드가 통과했다. [React DOM ref](https://react.dev/reference/react/useLayoutEffect)

공용 슬라이더에 시안의 붉은 진행 구간과 밝은 손잡이를 적용했다. 진행 구간은 기존 값과 최솟값, 최댓값으로 계산하고 별도 상태에 저장하지 않는다. 배치 비율, 이미지별 및 전체 JPG 품질과 미리보기 배율에 같은 표시를 사용한다. Chromium 1,440px와 390px에서 네 슬라이더를 각각 키보드로 최솟값과 최댓값에 두고 진행 구간 끝과 손잡이 중심이 일치하는지 확인했다. ESLint와 운영 빌드가 통과했다. [React Aria Slider](https://react-aria.adobe.com/Slider)

원본 너비 900px의 최소 배치 비율은 약 0.1111%다. 이 값을 0.01% 단위의 시작점으로 그대로 사용하면 100% 직전에서 조절이 끝났다. 최소 배치 비율을 슬라이더 단위에 맞춰 내리고, 크기를 계산할 때는 기존 최소 너비 1px를 지킨다. 조절 단위를 더 크게 하는 방법도 검토했으나 세밀한 비율 조절을 유지하기 위해 시작점을 조정했다. Chromium 1,440px와 390px에서 Home으로 1px를 지정하고 End로 정확히 900px를 저장했다. 100%에서 원본 크기 복원 버튼이 비활성화되는 것도 확인했다. 기존 크기 모델은 유지했으며 브라우저 입력의 단계 계산을 검증했다. ESLint, 운영 빌드와 테스트 17건이 통과했다. [ARIA Slider 키보드 조작](https://www.w3.org/WAI/ARIA/apg/patterns/slider/)

## 화면 통합과 배포 확인

최신 로컬 운영 빌드의 Chromium 두 탭에서 같은 프로젝트를 열었다. 둘째 탭에서 메모를 입력하는 동안 첫 탭에서 메모를 숨겼다. 둘째 탭에 숨김 상태가 반영되면서 입력과 포커스가 유지됐고, 자동 저장 뒤 첫 탭에도 본문이 나타났다. 첫 탭에서 이미지 너비를 450px로 저장한 뒤 둘째 탭에서 300px로 저장했다. 각 저장값은 상대 탭에 새로고침 없이 반영됐고 첫 탭의 합성본은 마지막 저장값인 300×200px로 표시됐다. 실제 IndexedDB와 탭 간 알림을 사용하는 검증이다.

너비 저장이 실패하면 입력란이 저장되지 않은 숫자를 계속 표시했다. 저장 결과를 너비 입력에 전달하고, 실패한 제출 뒤 새로운 편집이 없으면 입력을 마지막 저장값으로 다시 표시한다. 로더의 치수를 복제하는 대신 기존 입력을 다시 초기화한다. Chromium 1,440px와 390px에서 900px 원본을 450px로 줄이는 트랜잭션을 중단했다. 오류와 함께 입력이 900px로 돌아왔고, 재시도 뒤 450×300px로 표시됐다. [React 입력값과 초기값](https://react.dev/reference/react-dom/components/input)

배치 위치와 크기, 메모 부착 방향과 크기 변경을 기존 저장 완료 추적에 포함했다. 위치와 크기는 별도 키로 관리해 같은 배치에서 서로 다른 수정이 겹쳐도 각각의 저장을 기다린다. 화면에 로더 값을 복제하거나 패널마다 저장 상태를 추가하지 않았다. Chromium에서 너비 입력을 벗어나면서 내보내기를 눌렀고 해당 IndexedDB 저장을 중단하자 이전 치수로 내보내는 대신 오류가 표시됐다. 같은 450px 입력으로 재시도하면 450×300px 미리보기가 열렸다. ZIP도 저장 완료를 확인하는 같은 함수를 사용한다. ESLint, 운영 빌드와 테스트 18건이 통과했다. [IndexedDB 트랜잭션](https://www.w3.org/TR/IndexedDB-3/#transaction-lifetime)

선택 영역 검토에서 소수점 좌표의 같은 지점을 눌렀다 떼면 픽셀 경계를 정수로 반올림하면서 1×1px 출력이 생기는 문제를 확인했다. 최소 드래그 거리를 새로 정하는 대신 픽셀 경계를 계산하기 전에 가로와 세로의 범위가 모두 있는지 확인한다. 같은 지점에서 끝난 선택은 저장할 수 없고, 가로와 세로가 있는 1×1px 선택은 계속 저장할 수 있다. 구현 전 실패를 확인한 회귀 검사와 전체 테스트 18건, ESLint 및 운영 빌드가 통과했다.

최신 헤더와 네 패널을 포함한 로컬 운영 빌드에서 Chromium 1,440px와 390px 화면을 확인했다. 프로젝트를 연 뒤 네트워크를 끊고 메모 입력 직후 PNG를 저장했다. 모바일에서는 내보내기를 닫자 열려 있던 속성 패널과 메모 본문이 복원됐다. 속성을 닫은 뒤 편집용 ZIP을 저장했다. 두 화면 모두 목록에서 ZIP을 새 프로젝트로 불러와 주소를 새로고침한 뒤 PNG를 다시 저장했다. 원래 프로젝트와 복원 프로젝트의 PNG는 각 화면에서 1,033,385바이트였고 파일 내용도 일치했다. 오프라인 검사는 앱을 먼저 연 세션에서 진행했다.

목록에서 작업 열기, 메모 편집, 이미지 내보내기, ZIP으로 다시 열기를 이어서 확인한다. 정적 배포에서 편집 주소로 직접 진입하거나 새로고침할 때 앱이 열리고 Worker 파일을 로드하는지 확인한다. TDD는 적용하지 않는다. 앞 절차의 동작 검사를 통과한 운영 빌드를 대상으로 화면과 배포 환경을 확인한다. [Vite Worker 지원](https://vite.dev/guide/features#web-workers), [React Router SPA 배포](https://reactrouter.com/how-to/spa)

화면에서 원본과 메모를 추가해 저장한 뒤 새로고침한다. 목록에서 같은 프로젝트를 열어 원본과 메모를 확인하고, 두 탭에서 저장한 변경을 새로고침 없이 확인한다. 데스크톱 브라우저에서 실제 파일을 저장하고, 모바일 크기에서는 저장 버튼과 미리보기의 배치를 확인한다. 앱을 연 뒤 네트워크를 끊고 편집과 이미지 내보내기를 확인한다. 오프라인 새로고침과 재실행을 제공하기로 정하면 배포 검증에 그 시나리오도 포함한다.

Chromium 운영 빌드에서 데스크톱과 Pixel 7 에뮬레이션으로 원본 추가, 메모 작성, ZIP 다운로드, 편집 주소 새로고침과 목록에서 다시 열기를 확인했다. 각 환경에서 PNG를 내려받은 뒤 ZIP을 다른 프로젝트 ID로 불러왔다. 원래 프로젝트와 복원한 프로젝트의 PNG는 각각 3,814바이트였고 바이트가 일치했다.

Chromium 156 운영 빌드에서 같은 프로젝트를 두 탭에 열었다. 두 탭에서 메모의 처음과 끝에 문자를 각각 입력하자 두 변경이 합쳐져 양쪽에 새로고침 없이 표시됐다. 첫 탭에서 너비를 96px에서 72px로 저장한 뒤 두 번째 탭에서 48px로 저장했다. 각 저장값이 다른 탭에 반영됐고, 새로고침 후에도 합쳐진 메모와 48px 너비가 유지됐다.

[사용 환경](requirements.md#사용-환경)에 따라 편집 화면 렌더링을 내보내기와 별도로 측정한다. 1080p 이미지 10장에 메모를 붙인 같은 문서와 운영 빌드를 사용한다. 최초 진입부터 첫 이미지와 전체 이미지가 표시될 때까지를 각각 잰다. 화면 이동, 휠과 핀치 확대, 이미지 드래그와 크기 조절, 메모 입력을 같은 순서로 반복한다. 모든 요소가 보이는 화면과 일부가 화면 밖으로 나간 화면을 비교하고, 내보내기 Worker가 실행 중일 때도 같은 조작을 반복한다.

Chromium 156 운영 빌드에서 1080p 이미지 10장과 빈 메모 상자를 5열 2행으로 배치한 프로젝트를 새 탭에서 직접 열었다. 1,440×900 화면에서 탐색 시작부터 Konva 캔버스의 첫 원본 이미지와 열 번째 원본 이미지의 그리기 호출까지를 각각 측정했다. CPU 제한 없이 세 번 측정했을 때 첫 호출은 109~113ms, 열 번째는 109~134ms였다. CPU를 12.1배 제한한 세 번의 측정에서는 각각 1,386~1,436ms, 1,390~1,436ms였다. 기본 확대율에서는 일부 이미지가 화면 밖에 있었으므로 이 수치는 열 장의 그리기 호출 시각을 나타낸다. 화면에 실제로 표시된 시각은 측정하지 않았다.

Chromium에서 CPU 제한 없음과 보정한 저사양 조건을 비교한다. 프레임 간격의 중앙값과 95백분위, 누락 프레임 비율, 입력부터 화면 반영까지의 지연, 긴 메인 스레드 작업과 메모리를 기록한다. 연속 이동과 휠 조작은 클릭과 동일한 지표로 대체하지 않고 프레임 기록을 함께 확인한다. WebKit에서는 지원하는 지표와 제스처를 확인한다. 브라우저 버전, 화면 크기와 픽셀 비율, CPU 배율, 반복 횟수와 실기기 여부를 남긴다. 반복 조작이 끊기거나 화면 반영이 늦어지면 이미지 디코딩, Konva 다시 그리기와 React 갱신 중 지연이 발생한 단계를 확인해 수정한 뒤 같은 조건에서 비교한다. [Chrome DevTools 프레임 검사](https://developer.chrome.com/docs/devtools/rendering/performance) [Chromium 그래픽 지표](https://chromium.googlesource.com/chromium/src/+/a2b622c333dcb50f75aded93771bac39f82a56f6/docs/speed/graphics_metrics_definitions.md)

Chromium 156에서 1,440×900, 픽셀 비율 1의 화면으로 1080p 이미지 10장과 메모 상자 기준 배치를 전체 보기에 맞춘 뒤 화면 이동을 측정했다. CPU 제한 없음과 12.1배 제한에서 SVG 생성이 없는 경우와 겹치는 경우를 각각 세 번씩 비교했다. 매 실행에 마우스 이동 30건을 요청했다. SVG 생성 중에 전달된 이벤트는 실행당 23~28건이었다.

프레임 콜백 간격의 중앙값은 모든 실행에서 16.7ms였고 95백분위는 16.7~16.8ms였다. CPU 12.1배 제한에서 포인터 이벤트 시각부터 다음 프레임 콜백까지의 95백분위는 생성 전 14.5~14.7ms, 생성과 겹칠 때 12.4~15.6ms였다. 측정 구간에 50ms 이상의 메인 스레드 작업은 관측되지 않았다. 프레임 콜백 시각은 화면에 픽셀이 표시된 시각과 다르다. 누락 프레임과 실제 표시 지연, 메모리, 화면 이동 외 조작의 성능은 추가 측정한다.

Chromium 156 운영 빌드의 1,440×1,000 화면에서 1080p 그라데이션 이미지 10장과 빈 메모 상자를 전체 보기에 맞췄다. 휠 확대와 축소 18회 및 포인터 드래그를 조건별 세 번 실행했다. 대조군은 SVG 미리보기를 표시한 상태였고, 비교군은 SVG에서 JPG로 전환한 직후 조작을 시작했다. 모든 실행에서 휠 이벤트 18개를 받았다.

| CPU와 내보내기 조건 | 프레임 간격 중앙값 | 프레임 간격 95백분위 | 휠 이벤트부터 다음 콜백까지 95백분위 |
| --- | ---: | ---: | ---: |
| 제한 없음, JPG 생성 없음 | 16.7ms | 16.7~16.8ms | 33.4~34.6ms |
| 제한 없음, JPG 생성 시작 | 16.7ms | 16.7~16.8ms | 33.0~35.3ms |
| 12.1배 제한, JPG 생성 없음 | 16.7ms | 16.8~33.4ms | 36.7~65.4ms |
| 12.1배 제한, JPG 생성 시작 | 16.7ms | 50.0~50.1ms | 128.8~149.4ms |

CPU 제한과 JPG 생성이 겹친 실행에서 최대 프레임 간격은 100.1~116.7ms였다. 프레임 콜백으로 측정한 값이며 실제 화면 표시 시각을 포함하지 않는다. 이번에는 드래그 시작 지점의 대상을 별도로 확인하지 않아 이미지 이동으로 분류하지 않았다. 사진과 메모 본문이 있는 문서의 이미지 이동, 크기 조절과 입력 측정은 남아 있다.

Chromium 156 운영 빌드의 1,440×1,000 화면에서 1080p 사진 원본 10장과 빈 메모 상자를 사용했다. 기본 확대율에서 화면에 보이는 첫 이미지를 12단계로 끌고, 모서리 조절점도 12단계로 끌었다. 조건별 세 번씩 총 12회 실행했다. 매번 IndexedDB에서 이미지 위치가 (24, 24)에서 (44, 39)로 이동하고 너비가 240px에서 약 200.21px로 줄었음을 확인했다.

CPU 제한 없이 조작하거나 12.1배 제한에서 JPG 생성 없이 조작하면 최대 프레임 콜백 간격은 16.7~16.8ms였다. 12.1배 제한에서 JPG 생성을 시작한 직후에는 95백분위가 16.8ms였지만 최대 간격은 299.9~333.4ms였다. 이 구간에는 JPG 미리보기 요청과 저장된 배치의 재조회가 포함된다. 이 측정으로는 어느 작업에서 공백이 발생했는지 구분하지 못했다.

Chromium 156의 Pixel 7 에뮬레이션에서 1080p 이미지 10장과 빈 메모 상자를 전체 보기에 맞췄다. 두 손가락 간격을 18단계로 늘리는 동작을 CPU 조건별 세 번 실행했다. 표시 확대율은 매번 4%에서 14%로 바뀌었고 IndexedDB의 이미지 배치 레코드 열 개는 모두 일치했다. 프레임 콜백 간격의 95백분위는 제한 없이 16.7ms, CPU 12.1배 제한에서 33.4ms였다. 최대 간격은 각각 16.7~16.8ms와 33.4~50ms였다. 이 실행에서는 내보내기를 시작하지 않았다.

Chromium 156 운영 빌드에서 1080p 사진 원본 10장을 연 뒤 첫 이미지의 메모에 영문과 숫자를 입력했다. 1,440×1,000 화면에서 키 사이 24ms 간격을 주고 CPU 조건별 세 번 실행했다. 입력과 자동 저장 관찰 구간의 최대 프레임 콜백 간격은 모든 실행에서 16.8ms였다. 입력 이벤트부터 다음 프레임 콜백까지의 95백분위는 제한 없이 14.4~15.8ms, 12.1배 제한에서 8.4~14.6ms였다. 두 조건의 입력 수가 각각 실행당 15개와 18개로 달라 CPU 제한의 효과를 판단하는 비교값으로 사용하지 않는다. 새로고침 후 본문 99자가 모두 유지됐다. 내보내기 패널을 열면 메모 입력란이 닫히므로 같은 탭에서 메모 입력과 내보내기를 겹쳐 측정할 수 없다. 실제 한글 IME와 화면 표시 시각은 이 측정에 포함하지 않았다.

Chromium 156의 Pixel 7 에뮬레이션에서 SVG 미리보기가 표시된 상태와 JPG로 전환한 직후의 핀치 확대를 비교했다. 같은 1080p 이미지 10장과 두 손가락 이동 18단계를 사용해 CPU 조건별 세 번씩 측정했다. JPG를 요청한 경우 Worker 응답 전에 실행당 터치 이동 이벤트 18~26개가 전달됐다. 모든 실행에서 확대율은 4%에서 14%로 바뀌었고 저장된 배치 레코드 열 개가 유지됐다. CPU 제한이 없을 때 프레임 콜백 간격의 95백분위는 두 조건 모두 16.7~16.8ms였다. 12.1배 제한에서는 JPG 생성 없이 33.3~33.4ms, JPG 생성 중 33.4~50.0ms였다. 이 비교는 에뮬레이션에서 측정했으며 실제 화면 표시 시각은 포함하지 않았다.

Chromium 운영 빌드의 1,440×900 화면에서 1,920×1,080 PNG 그라데이션 10장과 본문이 있는 메모 10개를 열었다. 원본은 총 20,736,000픽셀이었다. 같은 탭에서 편집 주소를 다시 열고 전체 보기를 실행한 뒤 JPG 미리보기를 요청했다. CPU 조건별로 세 번 실행했다. Chrome DevTools `Runtime.getHeapUsage`로 전체 보기 직후 탭의 JavaScript 사용 힙을 읽고, JPG 저장 버튼이 활성화될 때까지 약 100ms 간격으로 표본을 수집했다.

CPU 제한이 없을 때 전체 보기 직후 사용 힙은 71.7~85.5 MiB, JPG 처리 구간에서 관측한 최대 사용 힙은 73.7~92.2 MiB였다. CPU 12.1배 제한에서는 각각 81.3~86.1 MiB와 81.3~89.1 MiB였다. 제한 없는 조건을 먼저 실행했으며 실행마다 탭이나 가비지 컬렉터를 초기화하지 않았다. 배율이 메모리 사용량을 늘리거나 줄였다고 판단할 수 없다. 이 값에는 Worker 힙, 브라우저 프로세스 전체 메모리와 GPU 메모리가 포함되지 않으며 표본 사이의 피크는 알 수 없다.

같은 1080p 이미지 10장과 메모 10개로 Chromium에서 1,440×900 화면의 휠 응답을 추가 확인했다. 전체 보기를 실행하고 SVG 미리보기가 준비된 뒤, SVG를 유지한 상태와 JPG로 전환한 직후에 각각 휠 조작 18회를 요청했다. 조건별 한 번 실행했다. 판정 기준은 연속 프레임 콜백 사이가 25ms 이상 벌어졌는지였다.

CPU 제한 없이 SVG를 유지하면 115개 간격 중 0개, JPG로 전환하면 116개 중 0개가 25ms 이상이었다. 12.1배 제한에서는 각각 103개 중 1개와 105개 중 6개였다. 같은 제한 조건의 최대 간격은 각각 26.0ms와 108.4ms였다. 콜백 간격을 관측한 수치이므로 실제로 표시가 누락된 프레임 수는 알 수 없다. 한 번의 비교로 지연 원인을 확정하거나 개선 여부를 판단할 수 없다.

같은 문서와 화면에서 CPU를 12.1배 제한하고 JPG 전환과 휠 조작을 Chrome DevTools로 두 번 추적했다. 첫 실행에서 JPG 선택 직전부터 저장 활성화까지 약 1,494ms가 걸렸다. 메인 스레드 이벤트 처리 한 건이 76.9ms였고, 둘째 실행에서는 형식 선택 클릭이 72.6ms, 개별 휠 이벤트가 최대 36.6ms였다. 첫 추적에서 레이아웃은 최대 7.8ms, 소규모 가비지 컬렉션은 6.4ms였다. 형식 전환 클릭 처리에 긴 작업이 포함됐음을 확인했다. 이 추적으로는 클릭 처리 안에서 React 갱신, Worker 초기화와 요청 전달이 각각 얼마나 걸렸는지 구분하지 못했다. [Chrome DevTools 이벤트 분석](https://developer.chrome.com/docs/devtools/performance/reference)

같은 문서에서 휠 조작 없이 CPU를 12.1배 제한하고 SVG에서 JPG로 전환하는 동작을 세 번 반복했다. 브라우저의 Worker 생성자와 메시지 전송 호출 앞뒤 시각을 기록했다. 클릭 이벤트 시작부터 Worker 생성자 호출 직전까지 42.4~43.9ms, 생성자 호출 자체는 0.1~3.3ms, 동기 메시지 전송 호출은 0~1.5ms였다. 클릭부터 응답 수신까지는 422.7~441.0ms, 자동화가 저장 활성화를 확인하기까지는 586.1~601.0ms였다. 활성화 확인은 관측 시각이며 화면에 표시된 시각과 차이가 날 수 있다. Worker 생성자 호출 이후 별도 스레드 초기화 시간은 이 수치에서 분리하지 않았다.

JPG로 바꾸면 전체 품질과 이미지별 품질 조작이 함께 렌더링된다. 생성자 호출 이전 구간에는 이 렌더링, Select 닫기와 효과 실행까지 포함된다. 동기 Worker 생성과 메시지 전송은 그 앞 구간보다 짧았으므로, 해당 구간을 줄이려면 먼저 UI 갱신 비용을 나누어 측정한다. 조작 요소를 미리 렌더링하거나 접는 방식은 초기 로딩과 조작 흐름을 바꾸므로, 이 측정만으로 적용하지 않는다.

같은 CPU 제한에서 JPG 선택을 세 번 반복하며 품질 슬라이더가 문서에 삽입되는 시점을 확인했다. 클릭 뒤 34.6~41.8ms에 전체 품질 슬라이더 하나와 이미지별 슬라이더 열 개가 같은 갱신에서 삽입됐다. Worker 생성 호출은 클릭 뒤 42.7~52.2ms에 시작했다. 슬라이더가 삽입된 뒤 생성 호출까지 실행별로 8.1~10.5ms가 걸렸다. 이 관찰은 UI 갱신이 Worker 호출보다 앞선다는 점을 보여 준다. 클릭부터 슬라이더 삽입까지의 시간에는 선택 목록 처리도 포함돼 슬라이더 자체 비용으로 볼 수 없다.

같은 10장 문서에서 CPU를 12.1배 제한하고 SVG에서 PNG와 JPG로 전환하는 동작을 각각 세 번 실행했다. 실행 순서를 섞고 매번 편집 주소를 다시 열어 SVG 미리보기를 먼저 준비했다. 클릭부터 Worker 생성 호출까지 PNG는 20.7~22.2ms, JPG는 42.5~55.3ms였다. 생성 호출 시 PNG에는 품질 슬라이더가 없었고 JPG에는 11개가 있었다. 형식별 요청 구성도 다르므로 두 시간의 차이 전부를 슬라이더에 귀속할 수 없다.

이미지별 품질은 선택한 이미지의 상세 설정으로 옮긴다. 내보내기 패널은 JPG 전체 품질 한 개만 제공한다. 위 전환 수치는 변경 전 비교 기준으로 사용한다.

이미지 편집 후 발생하던 프레임 공백은 같은 원본의 디코딩 결과를 재사용한 뒤 줄었다. 원인, 대안과 전후 수치는 [이미지 편집 후 프레임 공백](references/edit-rendering-performance.md)에 기록했다.

**메모 높이 조절 중 본문 계산.** 1,440×900 데스크톱 시안과 390×844 모바일 시안에서 메모 바깥쪽 조절점을 끌었다. 두 시안에서 메모의 높이만 바뀌고 본문과 이미지의 위치 및 치수는 유지됐다. 서비스에서도 메모의 줄바꿈 기준과 내보내기 결과를 유지하면서 중복되는 본문 계산을 줄였다. [편집 조작](requirements.md#편집-조작) [조작의 응답성과 렌더링](requirements.md#ui-조작의-응답성과-렌더링)

1080p 이미지 열 장을 표시한 Chromium에서 같은 드래그를 실행하자 텍스트 폭 측정은 11,886회에서 2,830회로 줄었다. CPU를 6배 제한했을 때의 긴 프레임 간격은 사진 그리기를 생략한 비교 실험에서 사라졌다. [메모 높이 조절의 텍스트 계산과 사진 그리기](references/edit-rendering-performance.md#메모-높이-조절의-텍스트-계산과-사진-그리기)

단위 테스트 76건과 브라우저 테스트 74건이 통과했다. 브라우저 검사에서 메모를 네 방향에 붙여 두께를 조절했고, 메모 줄바꿈과 잘림 안내가 내보내기에 반영됨을 확인했다. ESLint, 타입 검사와 운영 빌드도 통과했다.

**메모 조절 중 사진 다시 그리기.** 사진을 순서대로 레이어에 나눈 실험에서는 드래그 중 사진 그리기가 250회에서 25회로 줄었다. 겹치는 사진을 포함한 레이어 세 개를 준비하고 그리는 데 한 번의 실행에서 81.7ms가 들었다. 단일 캔버스에서 메모 주변만 다시 그린 실험에서는 같은 드래그의 최대 프레임 콜백 간격이 16.8ms였고, 영역 밖 사진의 불투명도를 바꾼 경우 10,723픽셀에 이전 색이 남았다. [사진 다시 그리기 대안 비교](references/edit-rendering-performance.md#사진-다시-그리기-대안-비교)

적용 후보는 첫 조작부터 프레임을 측정하고 레이어 준비 시간과 화면용 메모리 사용량을 포함해 비교한다. 겹친 사진과 반투명 영역, 자르기 가이드, 네 방향의 메모 조절점은 실제 화면에서 대조한다. 조작 도중 시점이나 배율이 바뀌거나 다른 탭에서 사진을 변경하면 변경 내용을 즉시 표시해야 한다. 드래그 취소와 핀치 전환, 저장 후 다시 열기와 내보내기도 같은 문서에서 검증한다. [사용 환경](requirements.md#사용-환경) [조작의 응답성과 렌더링](requirements.md#ui-조작의-응답성과-렌더링)

선택한 객체의 앞뒤를 기존 표시 순서대로 나눠, 메모와 이미지 크기 또는 위치를 바꿀 때 선택한 객체만 다시 그리게 했다. 자르기 모드에서는 가이드와 다른 사진을 한 캔버스에 그려 합성 순서를 유지한다. 그림의 일부가 한 캔버스에만 있을 수 있으므로 브라우저 검사는 표시 순서대로 합친 화면을 읽는다.

1080p 이미지 열 장을 연 운영 빌드에서 데스크톱 마우스와 모바일 터치로 각각 메모 조절을 세 번 확인했다. 두 화면에서 실행당 사진 그리기는 250회에서 25회로 줄었다. 겹친 사진 세 장 중 가운데 사진의 메모를 끄는 동안 다른 탭에서 앞쪽 사진의 불투명도를 바꾸자 두 변경이 함께 표시됐다. 드래그 종료 후 메모의 높이는 28 CSS px 늘었고, 자르기와 비율 유지 모드를 다시 선택해도 사진의 순서가 유지됐다. [운영 빌드의 레이어 분리 검증](references/edit-rendering-performance.md#운영-빌드의-레이어-분리-검증)

단위 테스트 76건과 브라우저 테스트 74건, ESLint, 타입 검사와 운영 빌드가 통과했다. 데스크톱에서 선택을 해제한 뒤 사진을 처음 끈 한 번의 실행에서는 최대 프레임 콜백 간격이 233.3ms였다. 선택이 이미 된 상태의 연속 조작과 최초 선택을 포함하는 조작은 별도로 측정한다.

**선택 해제 후 레이어 재사용.** 선택 표시를 지울 때 표시가 바뀐 사진만 다시 그린다. 1080p 사진 열 장과 CPU 6배 제한에서 선택을 해제할 때 사진 그리기가 10회에서 1회로, 같은 사진을 다시 끌 때 35회에서 26회로 줄었다. 다른 사진을 선택하면 사진 순서에 맞춰 레이어를 다시 배치한다. 이 경우 남는 지연과 화면 크기에 맞춘 비트맵을 재사용하는 실험은 [선택 변경의 그리기 비용](references/edit-rendering-performance.md#선택-변경의-그리기-비용)에 기록했다.

390×844 모바일 터치 에뮬레이션에서 빈 곳을 탭해 선택 표시를 지웠다. 같은 사진을 탭해 다시 선택한 뒤 오른쪽 32px, 아래쪽 20px로 끌었다. 데스크톱에서는 겹치는 사진을 선택하고 다른 탭에서 불투명도를 바꾼 뒤 자르기, 비율 유지 및 편집기 재진입을 확인했다. 단위 테스트 76건과 브라우저 테스트 74건, ESLint, 타입 검사와 운영 빌드가 통과했다.

**사진 선택의 캔버스 버퍼와 색상 읽기.** 사진 세 장이 겹친 상태에서 맨 뒤 사진을 선택하면 기본 레이어에 그려 레이어 수를 세 개에서 두 개로 줄였다. 앞쪽 사진의 색과 겹침 순서는 그대로였고, 가운데 사진을 선택할 때는 세 레이어를 사용했다. 색상을 읽는 비용은 그리기 비용과 함께 비교한다. Metal 가속 Chromium에서 테두리 대비를 위해 8×8 표본을 읽을 때 101.9~144.3ms가 걸렸다. 기존 대비 색상, 투명 이미지 및 자른 사진의 표현과 첫 선택 응답성을 함께 확인한다. [선택 시 버퍼와 색상 읽기](references/edit-rendering-performance.md#선택-시-버퍼와-색상-읽기)

**선택 테두리의 색상 읽기 분리.** 선택과 조절점은 즉시 표시한다. 사진에 따라 필요한 대비 보조선은 색상 표본이 준비되면 갱신한다. Chromium, Firefox와 390×844 WebKit 터치 화면에서 붉은색과 투명 영역이 섞인 사진을 선택했을 때 대비 보조선이 같은 구간에 표시됐다. 같은 사진을 다시 선택할 때는 보조선 표본을 재사용했다. Chromium과 Firefox에서는 사진을 자른 후 다른 사진을 선택해 이전 요청을 취소했고, 늦은 응답이 테두리에 적용되지 않는 것을 확인했다. Chromium에서 Worker 요청이 실패하도록 재현했을 때도 대비 보조선이 표시됐다. ESLint, 타입 검사, 단위 테스트 76건, 브라우저 테스트 74건과 운영 빌드가 통과했다.

Metal 가속 Chromium에서 1080p 사진 열 장을 연 뒤 CPU를 6배 제한하고 다른 사진을 선택해 끌었다. 메인 스레드의 동기 색상 읽기가 사라졌고 세 번의 최대 프레임 간격은 150.0~366.6ms에서 33.4~100.0ms로 줄었다. 레이어를 나누고 선택한 사진 앞뒤를 다시 그리는 구간의 지연은 별도로 조사한다. [선택 테두리의 Worker 적용 결과](references/edit-rendering-performance.md#선택-테두리의-worker-적용-결과)

**사진을 바꿔 끌 때의 합성 시간.** 소프트웨어 Chromium의 CPU 6배 제한에서는 화면용 레이어를 다시 그리는 작업과 이후 브라우저의 레이어 반영 단계가 모두 길어졌다. 객체 감지용 레이어 그리기는 최대 1.7ms였다. [그리기와 합성 추적](references/edit-rendering-performance.md#사진을-바꿔-끌-때의-그리기와-합성)

같은 레이어의 불투명 사진에 가린 부분만 제외한 실험에서 한 레이어 그리기의 최대 시간은 60.4~64.2ms에서 11.3~21.2ms로 줄었다. 투명 이미지와 자르기 가이드를 포함한 소프트웨어 화면은 기존 렌더링과 일치했다. Metal 가속 화면은 선택과 이동 뒤 6픽셀의 색상 채널 값이 최대 8만큼 달라졌다. 부분 클리핑은 실험 상태이며 운영 적용 판단은 가속 화면의 차이를 해소한 뒤 진행한다. [불투명 사진에 가린 영역 비교](references/edit-rendering-performance.md#같은-레이어의-불투명-사진에-가린-영역-제외)

화면 밖에 있는 사진만 제외한 실험에서는 그리기 호출이 줄었으나 가로 이동의 프레임 간격은 개선되지 않았다. 겹치는 사진을 선택할 때 걸리는 그리기와 합성 시간을 다음 비교의 기준으로 사용한다. [화면 밖 사진 비교](references/edit-rendering-performance.md#화면-밖-사진의-호출-생략)

**사진 전체가 가려지는 배치의 그리기.** 같은 레이어에서 불투명한 사진에 완전히 덮인 사진을 생략하자 CPU 6배 제한과 소프트웨어 Canvas 2D에서 화면 이동의 프레임 콜백 간격 95백분위가 83.4ms에서 50.0~50.1ms로 줄었다. 가속 환경에서 확대와 축소의 95백분위는 16.8ms로 같았다. 두 환경에서 반투명 사진과 투명 PNG 뒤는 계속 그렸으며 사진 선택, 자르기와 드래그 상태의 화면이 일치했다. [완전히 가린 사진의 그리기 비교](references/edit-rendering-performance.md#같은-레이어에서-완전히-가린-사진의-그리기-생략)

디코딩한 원본이 JPEG인지 확인하고 같은 레이어의 가장 앞 사진이 뒤 사진 전체를 덮을 때만 그리기를 생략하도록 적용했다. 브라우저 세 종류에서 화면 캡처와 저장한 PNG 파일의 일치를 확인했다. 390×844px Chromium 터치 화면에서는 다른 탭에서 불투명도를 바꿀 때 뒤 사진이 보이고 그 값을 되돌리면 이전 화면이 복구됐다. 같은 화면에서 이미지 선택과 터치 이동, PNG 저장을 확인했다. ESLint, 타입 검사, 단위 테스트 76건, 브라우저 테스트 75건과 운영 빌드가 통과했다. [운영 빌드 적용 및 검증](references/edit-rendering-performance.md#운영-빌드-적용)

사진 60개가 겹치지 않는 배치에서는 그리는 횟수가 같았다. 화면 이동의 프레임 콜백 간격 95백분위는 기존 16.8~33.4ms, 적용 후 33.4ms였다. 실기기에서는 터치 중의 프레임 간격과 겹침이 없는 문서에서 덮임을 판정하는 비용을 추가로 확인한다.

**닫힌 속성 패널의 JPG 품질 미리보기.** 데스크톱 1,440×900 시안에서 열린 패널의 품질 슬라이더와 미리보기를 확인했다. 모바일 390×844 시안에서는 속성 시트를 연 뒤 두 요소가 표시됐다. 운영 빌드에서 모바일 속성 시트를 닫은 채 PNG 세 장을 추가하고 네 차례 선택을 바꿨다. 미리보기 요청이 5건에서 0건으로 줄었다. Chromium과 WebKit에서 시트를 열거나 메모 탭에서 이미지 탭으로 돌아오면 현재 선택한 사진의 품질 미리보기가 표시됐다. 요청 진행 중에 시트를 닫았다가 다시 열어도 품질 값을 유지했다. ESLint, 타입 검사, 단위 테스트 76건, 브라우저 테스트 74건과 운영 빌드가 통과했다. [속성 패널 전후 측정](references/edit-rendering-performance.md#닫힌-속성-패널의-jpg-품질-미리보기)

Chromium 운영 빌드에서 편집 주소를 직접 열고 네트워크를 끊은 뒤 메모를 편집하고 첫 PNG 내보내기를 실행했다. 변경 전에는 Worker 스크립트 요청이 실패해 미리보기가 열리지 않았다. 이미지 내보내기 Worker를 초기 앱 번들에 포함한 뒤 미리보기와 PNG 다운로드를 확인했다. 이후 ZIP Worker와 읽기 모듈도 앱을 열 때 로드하도록 바꿨다. Chromium에서 ZIP을 처음 사용하기 전에 네트워크를 끊고 편집 파일을 다운로드했다. 같은 오프라인 세션에서 미리보기, 새 프로젝트로 불러오기와 메모 원문 복원을 확인했다. 초기 JS 번들은 gzip 기준 약 226kB에서 380kB로 늘었다. 브라우저를 다시 시작한 뒤 오프라인에서 앱을 여는 동작은 검증하지 않았다. [Vite 인라인 Worker](https://vite.dev/guide/features#web-workers)

로컬 정적 서버에서 운영 빌드의 실제 파일을 제공하고 편집 주소에 `index.html`을 반환하도록 설정했다. Chromium에서 편집 주소 직접 요청과 새로고침은 HTTP 200, 존재하지 않는 정적 파일은 404였다. 편집기를 연 뒤 네트워크를 끊고 메모를 변경한 다음 첫 PNG와 ZIP 다운로드를 확인했다. 실제 배포 호스트는 저장소에서 확인되지 않았다.

운영 빌드를 제공하는 로컬 서버에서 `/`와 `/projects/…`의 HTML 본문이 일치했다. HTML이 참조한 JavaScript와 CSS는 각각 HTTP 200과 올바른 미디어 유형으로 응답했고, 존재하지 않는 JavaScript는 404였다. 배포 주소가 정해지면 같은 응답을 확인한다. 브라우저에서 프로젝트를 생성해 편집 주소에 직접 접속하고 새로고침한다. 이어서 이미지와 메모를 추가해 PNG와 ZIP을 저장한다. 이미지와 ZIP Worker는 앱 번들에 포함되므로 다운로드 성공으로 호스트의 보안 정책 아래에서도 Worker가 실행되는지 확인한다.

통합 검토에서 이미지 내보내기와 ZIP 저장의 Worker 요청, 실패 처리와 종료를 한 모듈로 모았다. 형식별 응답 확인은 각 기능이 맡는다. 이미지 미리보기 상태와 영역 입력의 포인터 ref는 각각 표시 결과와 진행 중 입력을 관리한다. 공통 요청 처리에는 React 상태를 추가하지 않았다. 변경 뒤 Chromium에서 네트워크를 차단하고 첫 PNG 다운로드, ZIP 다운로드와 새 프로젝트 복원을 다시 확인했다.

Playwright WebKit의 iPhone 15 에뮬레이션과 영구 프로필에서 운영 빌드를 확인했다. 터치로 새 프로젝트에 240×160px PNG를 추가하고 메모를 붙였다. 편집 주소를 새로고침한 뒤 이미지와 메모 입력을 다시 열었다. 이 상태에서 네트워크를 끊고 메모를 편집한 뒤 첫 PNG 미리보기와 다운로드, 편집용 ZIP 다운로드를 확인했다. 별도 실행에서 목록으로 돌아가 네트워크를 끊은 상태로 ZIP의 대표 이미지를 확인하고, 새 프로젝트로 불러와 저장된 메모를 다시 읽었다. 실제 배포 호스트의 응답과 실기기 성능은 이 검사에 포함하지 않았다.

Firefox 157.0에서 로컬 서버의 운영 빌드를 열어 원본과 메모를 추가했다. 메모 입력 직후 PNG 미리보기를 만들고 `.nwlee.png`를 내려받았다. 같은 브라우저 프로필의 새 탭에서 편집 주소를 직접 요청하자 HTTP 200으로 열렸고, 이미지를 선택한 뒤 동일한 메모를 확인했다.

[정량 개선 기록](requirements.md#정량-개선-기록)에 따라 개선이 확인되면 관련 참고 문서에 문제, 원인과 근거, 조사한 대안, 선택 이유와 전후 측정값을 함께 기록한다. 이 플랜에는 검증 결과와 참고 문서 링크를 남긴다.

자동화 검사는 계획의 시나리오와 대응하되 계획 파일을 참조하지 않는다. 실제 브라우저 저장소, ZIP 입출력과 인코딩 결과를 관찰한다. 예상 결과를 대신 반환하는 모의 객체나 사용하지 않는 픽스처와 스크립트는 작성하지 않는다. [Playwright 검증 지침](https://playwright.dev/docs/best-practices)

### 편집 화면 헤더

데스크톱과 모바일에서 편집기 제목과 인접한 아이콘 버튼, 확대율과 확대 및 축소 기호를 실제 크기로 확인한다. 줄바꿈이 발생할 때는 같은 줄에서 세로 중앙 정렬하는 요소끼리 비교한다. [캔버스 디자인 체계](../../../apps/canvas/DESIGN.md)를 적용한다.

데스크톱 시안의 상단 작업 영역을 기준으로 프로젝트 제목과 목록 이동, 이미지 추가, 파일 저장과 이미지 내보내기를 한 헤더에 모았다. 기존 업로드와 저장 동작을 재사용했다. Chromium 운영 빌드에서 헤더 높이는 1,440px 화면에서 53px, Pixel 7의 412px 화면에서 두 줄로 표시돼 94px였다. 두 화면에서 내보내기 버튼은 헤더 오른쪽에 놓였고 가로 스크롤 없이 패널을 열었다.

속성 패널 위에 선택 이미지 썸네일과 원본 치수를 표시한다. 편집 파일 불러오기 창과 같은 이미지 요소를 사용해 객체 URL 생성과 해제를 한곳에서 관리한다. Chromium 운영 빌드에서 128px 이미지에서 96px 이미지로 선택을 바꾸자 썸네일이 바뀌고 이전 URL을 읽을 수 없었다. ZIP 불러오기 창의 대표 이미지도 표시됐다.

확대와 축소 조작 및 확대율을 헤더의 이미지 내보내기 옆에 배치했다. 캔버스가 관리하는 확대 상태를 그대로 사용하고 React 포털로 조작 요소만 헤더에 표시한다. 헤더는 DOM 연결 위치만 보관한다. Chromium 운영 빌드의 1,440px, 412px와 320px 화면에서 확대율 100% → 125% → 100%와 내보내기 패널 열기를 확인했다. 각 화면에서 가로 스크롤이 생기지 않았고 확대율과 내보내기 글자의 CSS 기준선을 맞췄다.

헤더에서 이미지 추가는 접근 가능한 이름이 있는 32×32 CSS px 아이콘 버튼으로 표시한다. 운영 빌드에서 데스크톱의 Enter 키와 Pixel 7 에뮬레이션의 터치로 파일 선택 창을 열고 64×64px PNG를 추가했다. 두 환경에서 추가 직후 선택 이미지가 표시됐고 가로 스크롤은 없었다. 이 빌드의 헤더 높이는 1,440px 화면에서 53px, 412px 화면에서 77.5px였다.

속성 패널에서 메모 본문과 부착 방향을 이미지 너비보다 위에 배치했다. 본문에 보이는 라벨을 붙이고 포커스 시 입력란 자체의 테두리 색을 바꾼다. Chromium 운영 빌드에서 두 이미지의 본문을 입력하고 번갈아 선택해 각각의 본문이 유지됨을 확인했다. 본문 입력란은 너비 입력 위에 표시됐고 포커스 시 추가 윤곽선이 없었다.

속성 패널의 원본 크기 복원 버튼은 기존 배치 크기 저장을 사용한다. Chromium 운영 빌드에서 96×64px 이미지의 너비를 48px로 줄인 뒤 버튼을 눌렀다. 너비 입력은 96px로 돌아갔고, PNG 미리보기는 96×64px였으며 원본 크기에서 복원 버튼은 비활성화됐다.

Chromium 운영 빌드에서 1,440px, 412px와 320px 화면의 이미지 내보내기 버튼을 키보드로 확인했다. 흰색 배경에서 글자색의 계산 대비는 6.94:1이고 클릭 영역은 약 96.4×24 CSS px였다. Tab으로 접근할 때 2px 포커스 윤곽선 한 겹이 표시됐고 Enter로 내보내기 패널을 열었다. 헤더 높이는 각각 53px, 77.5px와 107.5px였고 세 화면 모두 가로 넘침이 없었다. 이 확인은 CSS 측정과 키보드 조작을 대상으로 했다.

데스크톱 시안과 운영 빌드 헤더를 캡처해 아이콘과 텍스트 위치를 비교했다. 이미지 추가 아이콘의 그림이 클릭 영역 중앙보다 오른쪽 위로 치우쳐 SVG 표시 위치를 보정했다. 저장, 확대와 축소 버튼의 기본 배경과 테두리를 제거하고 헤더 글꼴을 적용했다. Chromium에서 1,440px, 412px와 320px 화면 모두 가로 넘침 없이 내보내기 패널이 열렸다. 320px에서는 헤더가 여러 줄로 표시돼 높이가 110px였다.

### 화면 통합 코드 검토

Konva 작업면과 도형에는 사용할 치수와 좌표를 명시한다. 공용 버튼과 입력 컴포넌트는 앱에서 쓰는 Props를 선언하고 React Aria에 명시적으로 전달한다. 크기 조절은 드래그가 시작될 때의 위치와 입력 처리 함수를 사용한다. 크기 조절과 내보내기 패널 테스트는 기존 접근 가능한 이름으로 캔버스 영역을 찾는다. 운영 빌드의 Chromium 테스트 62개에서 제목 편집, 이미지 추가, 크기 조절 취소와 내보내기 범위 적용을 다시 확인했다. ESLint, 타입 검사와 단위 테스트 76개도 통과했다.

메모 입력 직후 내보내기를 열면 자동 저장과 로더 갱신이 끝나기 전에 이전 본문으로 미리보기를 요청할 수 있었다. ZIP 저장과 이미지 내보내기는 같은 메모 저장 함수를 호출한다. 이미지 내보내기는 저장된 프로젝트 버전이 로더에 반영된 뒤 패널을 연다. 편집 화면에 문서를 복제하지 않고, 저장 완료를 판별할 버전 번호만 보관한다. 메모 저장이 실패하면 입력란을 유지하고 재시도를 안내한다. Chromium에서 입력 직후 내보내기를 열어 첫 Worker 요청과 SVG 다운로드에 최신 본문이 포함됨을 확인했다. Chromium 156 운영 빌드에서 편집기를 연 뒤 네트워크를 차단한 상태로 다시 확인했다. 메모를 입력하고 바로 내보내기를 열자 첫 PNG 합성 요청과 SVG 다운로드에 최신 본문이 들어갔다. 패널을 닫은 뒤에도 같은 본문을 편집할 수 있었다.

편집 화면은 ZIP 저장과 이미지 내보내기 버튼에 준비 함수를 직접 전달한다. Chromium 운영 빌드에서 메모 입력 직후 ZIP을 만들어 새 프로젝트의 본문을 확인했고, 모바일 내보내기에서는 입력 직후 저장한 PNG에 최신 본문이 반영됐다.

Chromium 운영 빌드에서 메모 변경분을 추가하는 IndexedDB 트랜잭션을 강제로 중단했다. 내보내기 패널은 닫힌 상태였고 재시도 안내와 입력한 본문이 남았다. 중단 조건을 해제한 뒤 내보내기를 다시 실행하자 경고가 사라졌고 다운로드한 SVG에 같은 본문이 포함됐다.

Chromium 156 운영 빌드에서 DevTools의 IME 입력으로 메모를 ㅎ → 하 → 한 순서로 조합했다. 자동 저장 대기 시간보다 긴 700ms 동안 메모 변경분이 저장되지 않았다. 한글로 조합을 확정하고 바로 내보내기를 열자 변경분 한 건이 저장됐고, 다운로드한 SVG에 확정된 본문이 들어갔다. 이 검증은 Chromium의 조합 입력을 사용했으며 운영체제의 실제 한글 입력기로는 확인하지 않았다.

프로젝트 목록과 편집기는 저장 알림 구독과 탭이 다시 표시될 때의 재조회를 공유한다. 목록은 아직 없는 프로젝트 또는 더 높은 저장 버전의 알림을 받으면 다시 조회한다. 새 프로젝트 생성과 ZIP 복원은 IndexedDB 커밋이 끝난 뒤 알린다. Chromium 운영 빌드에서 다른 탭으로 새 프로젝트 생성, 이미지와 메모 추가, ZIP 복원을 수행했다. 목록을 새로고침하지 않아도 카드, 마지막 편집 시각, 이미지와 메모 배치 미리보기 및 복원한 새 카드가 표시됐다.

Chromium 운영 빌드에서 목록 탭의 저장 알림 전달을 한 번 차단했다. 목록에 이미지가 나타나지 않는 상태에서 문서가 표시될 때 쓰는 이벤트를 발생시키자 320×160px 카드 미리보기가 나타났다. 같은 저장 버전과 이전 버전의 알림을 세 번 더 보내도 미리보기 URL이 바뀌지 않았다. 이 검증은 브라우저에서 표시 상태 변경 이벤트를 직접 발생시키는 방식으로 진행했다.

Chromium 운영 빌드의 두 편집 탭에서 한쪽에 메모를 입력하고 커서를 본문 중간에 둔 채 다른 탭에서 이미지 너비를 96px에서 72px로 저장했다. 메모를 입력한 탭에 새 너비가 반영된 뒤에도 입력란 포커스, 커서 위치와 저장 대기 중이던 본문이 유지됐다. 자동 저장 뒤 다른 탭에도 같은 본문이 표시됐다.

Chromium 운영 빌드의 두 편집 탭에서 같은 이미지를 열었다. 첫 탭에서 이미지를 끌어 놓기 전에 두 번째 탭에서 너비를 160px에서 120px로 줄였다. 첫 탭이 변경된 너비를 표시한 뒤 드래그를 이어서 마쳤다. 저장된 위치는 (64, 52), 크기는 120×72px였다. 새로고침 뒤에도 두 변경이 유지됐다.

Chromium 운영 빌드에서 두 탭이 같은 이미지의 위치를 차례로 저장했다. 첫 탭의 이동을 둘째 탭에서 확인하고 다시 끌자 마지막 위치 (74, 56)과 저장 버전 3이 기록됐다. 다음 위치 저장의 IndexedDB 트랜잭션을 강제로 중단하자 오류가 표시됐고 직전 위치와 저장 버전이 유지됐다. 새로고침한 탭에서도 직전 위치의 픽셀이 표시됐다.

Chromium 운영 빌드의 두 편집 탭에서 같은 메모의 모서리를 차례로 끌었다. 첫 탭에서 200×84px로 저장하자 둘째 탭의 조절점이 그 위치로 이동했고, 둘째 탭에서 조절점을 다시 끌어 224×92px로 저장했다. 첫 탭을 새로고침한 뒤 IndexedDB에서 마지막 너비와 높이가 함께 유지된 것을 확인했다. 별도 실행에서 둘째 탭의 메모 크기 저장 트랜잭션을 강제로 중단했다. 오류가 표시됐고, 두 탭과 새로고침 이후 모두 첫 탭이 저장한 200×84px와 저장 버전 3을 유지했다.

Chromium 운영 빌드에서 같은 이미지의 너비를 첫 탭에서 120px, 둘째 탭에서 80px로 저장했다. 두 변경은 상대 탭에 반영됐다. 둘째 탭에서 40px로 바꾸는 트랜잭션을 강제로 중단하자 오류가 표시됐다. 첫 탭은 추가 저장 알림을 받지 않았고, 새로고침 후에도 배치 크기는 80×48px였다.

Chromium 운영 빌드에서 1080p PNG를 열고 CPU를 12.1배 제한했다. PNG 미리보기가 준비된 뒤 JPG, SVG, 여백 24px 순으로 바꿨다. Worker에 각각의 요청이 전달됐고 마지막 미리보기가 표시된 뒤 내려받은 파일은 `.nwlee.svg`였다. SVG의 치수는 마지막 여백을 반영한 1,968×1,128px였다.

Chromium 운영 빌드에서 새 프로젝트의 저장 트랜잭션과 ZIP 복원 중 원본을 추가하는 트랜잭션을 각각 강제로 중단했다. 두 경우 모두 오류를 표시했고 다른 탭의 목록에 새 카드가 생기거나 저장 알림이 도착하지 않았다. ZIP 복원 실패 뒤 기존 카드는 남았고 같은 확인 창에서 재시도하자 새 카드와 미리보기가 나타났다.

메모 본문이 상자 모서리에서 시작하던 것을 수정했다. 캔버스와 PNG, SVG, JPG 합성에 같은 8px 본문 사각형 계산을 적용했다. 메모의 바깥 치수와 첨부 위치는 그대로 쓰고, 줄바꿈과 잘림 경고에는 여백 안쪽 치수를 사용한다. Chromium 운영 빌드에서 SVG 미리보기를 열어 각 축의 본문 좌표가 메모 배경보다 8px 안쪽에 있는지 확인했다. lint, 운영 빌드와 기존 테스트 15건이 통과했다.

Chromium 운영 빌드에서 240×160px 불투명 검정 이미지 아래에 240×72px 메모를 붙이고, 내보내기 여백 0px로 PNG와 JPG 미리보기를 디코딩했다. 두 형식 모두 240×232px이었다. 가로 중앙에서 이미지 마지막 줄은 검정, 바로 다음 메모 첫 줄은 흰색으로 표시됐다. 메모에서 처음 보이는 어두운 글자 픽셀은 상자 왼쪽에서 9px, 위쪽에서 8px 떨어져 있었다. 가로 1px 차이는 글자 자체의 여백을 포함한 결과다.

새 Chromium 프로필에서 240×160px 이미지 아래에 메모를 붙였다. 상자 안쪽에 들어가지 않는 긴 본문을 입력하고 바로 PNG 내보내기를 열자 잘림 경고가 나타났다. 패널을 닫고 같은 메모를 짧게 줄인 뒤 다시 열자 미리보기가 표시됐고 이전 경고는 사라졌다.

별도 Chromium 프로필에서 240×160px 이미지 아래의 메모를 조절점으로 끌어 너비와 높이를 모두 16px 미만으로 줄였다. 본문을 놓을 공간이 사라지자 PNG 내보내기에 잘림 경고가 표시됐다. 메모 상자가 포함된 240×165px 미리보기가 생성됐고 저장 버튼은 활성 상태였다.

## 단일 객체 선택과 JPG 품질 조절 위치 변경

이 절의 단일 객체 선택은 이전 구현 기록이다. 현재 선택과 크기 조절에는 [변경된 요구사항 우선 적용](#변경된-요구사항-우선-적용)을 적용하고 JPG 품질 조절 위치의 검증은 회귀 기준으로 사용한다.

[이미지 배치](requirements.md#이미지-배치)와 [이미지 파일로 저장](requirements.md#이미지-파일로-저장)에 따라 다음 순서로 작업한다. 이 절차의 회귀 검증과 코드 리뷰를 마친 뒤 배포 전 필수 절차를 확인한다.

1. 편집 세션에서 이미지와 메모를 구분해 선택한 객체 하나를 관리한다. 캔버스 상호작용은 클릭하거나 탭한 객체의 테두리와 크기 조절점만 갱신한다. 데스크톱과 모바일에서 같은 이미지에 붙은 메모와 이미지를 번갈아 선택하고, 다른 이미지로 바꿨을 때 이전 조절점이 사라지는지 확인한다. 메모 부착, 이미지 이동과 모바일의 선택 후 드래그 동작도 확인한다.
2. 기존 React Aria 품질 슬라이더를 재사용해 이미지별 조절을 선택 이미지의 상세 설정으로 옮긴다. 값은 해당 이미지 배치에 저장하고, 선택 전환과 새로고침 뒤 유지되는지 확인한다. 편집용 ZIP은 기존 품질 필드로 저장하고 새 프로젝트로 불러온 뒤 값을 확인한다. 내보내기 패널의 이미지별 조작과 임시 품질 상태를 제거하고, 저장된 이미지별 값과 별도의 JPG 전체 품질을 미리보기와 저장 요청에 연결한다.
3. 선택 전환과 저장 상태가 바뀌는 로직에 기존 검사가 다루지 않는 회귀가 있으면 TDD를 적용한다. 이미지 A와 B를 번갈아 선택해 A의 조절점과 품질 변경이 B에 적용되지 않는지 확인한다. JPG에서는 전체 품질 조절만 표시되고 이미지별 값도 출력에 반영되는지 확인한다. PNG와 SVG에는 영향이 없는지 확인한다. 투명하거나 반투명한 원본도 JPG에서 흰 배경과 겹침을 유지하면서 품질 변경에 반응하는지 확인한다.
4. 1080p 이미지 열 장과 같은 CPU 제한 조건에서 JPG 전환을 다시 측정한다. 포커스 및 터치 조작과 저장 동작을 확인한다. 개선이 확인되면 전후 수치와 원인, 검토한 대안과 선택 이유를 남긴다. 코드 리뷰에서는 선택 상태의 중복, 품질 슬라이더 구현의 중복과 편집 및 내보내기 모델의 책임을 확인한다.

단일 선택은 편집 세션의 한 값에 배치 ID와 객체 종류를 기록한다. Konva 적중 영역에서 이미지와 메모 배경을 구별하며, 기존 이미지와 메모의 이동 그룹은 유지한다. 선택 상태와 화면 입력만 다루므로 별도 Provider를 추가하지 않았다. 데스크톱 Chromium과 Pixel 7 터치 에뮬레이션에서 같은 이미지와 메모를 번갈아 선택했다. 두 환경에서 선택한 쪽에만 테마 색 테두리가 표시됨을 캔버스 픽셀로 확인했다. 운영 빌드, lint와 기존 테스트 15건이 통과했다. 다음 작업은 이미지별 품질 조절 이전이다.

이미지 상세 설정에 공용 React Aria 슬라이더를 연결했다. 키보드나 포인터 조작이 끝나면 기존 편집 Provider에 주입한 품질 저장 명령을 호출한다. IndexedDB 트랜잭션은 기존 배치에서 품질 필드만 바꾼다. 상세 설정의 미리보기는 최신 값을 기존 이미지 Worker에 전달하고 이전 요청을 취소한다. JPG 내보내기는 배치에 저장된 개별 값과 전체 품질을 사용하며, 패널에는 전체 품질 조작만 표시한다. Chromium 운영 빌드에서 키보드로 100%를 99%로 바꾸고 새로고침 뒤 같은 값을 확인했다. JPG 패널에는 슬라이더가 하나만 표시됐고 미리보기가 생성됐다. 운영 빌드와 lint가 통과했다. 다음 검증은 ZIP 품질값 복원, 투명 원본, 모바일 조작과 전환 성능이다.

반투명 색 무늬와 투명 모서리가 있는 192×128px PNG로 이미지별 품질 100%와 0%를 비교했다. 변경 전에는 알파가 있는 원본의 개별 인코딩을 건너뛰어 상세 미리보기의 픽셀 해시가 같았다. 변경 뒤 Worker는 색상만 JPG로 인코딩하고 원본 알파를 되돌린 다음 합성한다. 이미지별로 먼저 흰색에 합성하면 뒤에 배치한 이미지가 가려질 수 있어 알파를 유지하는 방식을 적용했다. Chromium 운영 빌드에서 상세 미리보기의 픽셀 해시와 통합 JPG 미리보기의 파일 해시가 모두 바뀌었다. 투명 모서리는 흰색으로 표시됐다. 겹친 이미지의 픽셀, ZIP 복원과 전환 성능은 이어서 확인한다. [W3C 알파 합성](https://www.w3.org/TR/compositing-1/#simplealphacompositing)

Chromium 운영 빌드에서 불투명 파랑 이미지 위에 투명 영역과 반투명 빨강 영역이 있는 PNG를 겹쳐 놓았다. 위 이미지를 선택해 JPG 품질을 0%로 낮췄을 때 뒤 이미지의 100% 값은 유지됐다. 통합 JPG 미리보기를 디코딩한 결과, 투명 영역 아래 파란 픽셀은 RGBA (0, 0, 254, 255), 반투명 영역은 (121, 0, 131, 255), 두 이미지가 없는 영역은 흰색이었다. 같은 작업을 ZIP으로 저장해 새 프로젝트로 복원한 뒤 두 품질값 100%와 0% 및 선택 이미지 상세 설정의 0% 표시를 확인했다.

Pixel 7을 에뮬레이션한 Chromium의 412px 화면에서 이미지 상세 패널을 열고 품질 트랙 가운데를 터치했다. 값이 50%로 바뀌고 새 미리보기 URL이 표시됐다. 캔버스로 돌아갔다가 상세 패널을 다시 열어 같은 값을 확인했고, 새로고침 뒤에도 50%가 유지됐다. JPG 내보내기 패널에는 전체 품질 슬라이더 하나만 있었다.

1080p 이미지와 메모 각각 열 개를 담은 기존 문서에서 1,440×900 화면, CPU 12.1배 제한과 SVG 미리보기 준비 뒤 JPG 전환 조건을 사용했다. 세 번 실행한 변경 후 클릭에서 Worker 생성 호출까지의 시간은 27.5, 33.2, 36.8ms였다. 같은 지표의 변경 전 범위는 42.5~55.3ms였다. 변경 후에는 JPG 패널에 품질 슬라이더가 열한 개에서 하나로 줄었다. 변경 전에는 형식 선택 직후 이미지별 조작이 모두 화면에 추가됐다. 접어서 같은 패널에 두는 방식도 검토했으나 선택한 이미지의 상세에서 바로 조절하고 내보내기는 전체 품질에 집중하도록 배치했다. 이 수치는 Worker 호출 전 지연이며 슬라이더에 소요된 시간만 분리하거나 JPG 생성 전체의 개선을 확인한 값은 아니다.

대단원 리뷰에서 이미지 품질을 바꾼 직후 내보내기를 누르면 저장이 끝나기 전에 로더 문서나 ZIP용 저장본을 읽을 수 있음을 확인했다. 프로젝트별 편집 Provider가 배치마다 마지막 품질 저장의 완료를 추적하도록 수정했다. PNG, SVG, JPG 내보내기와 ZIP 준비는 메모 저장과 품질 저장이 끝난 뒤 진행한다. IndexedDB 쓰기 실패를 재현하자 품질 저장 경고가 표시되고 내보내기는 열리지 않았다. 실패 조건을 풀고 값을 다시 조절한 직후에는 JPG 미리보기가 열렸고 패널을 닫은 뒤 변경된 98% 값이 표시됐다.

리뷰에서 전체 및 이미지별 품질에 같은 React Aria 슬라이더를 쓰는지 확인했다. 입력 중인 초안, 미리보기를 요청할 값과 로더에서 받은 저장값은 갱신 시점이 다르며 저장값을 별도 상태에 계속 복제하지 않는다. 미리보기 원본은 선택한 이미지가 바뀔 때 교체하며, 편집기의 ref는 포커스 복귀 및 입력 이벤트 추적에 사용한다. 운영 빌드, lint와 기존 테스트 15건이 통과했다. 실제 배포 호스트 검증은 배포 주소가 정해진 뒤 진행한다.

Chromium 운영 빌드에서 99% 품질을 기록하는 IndexedDB 트랜잭션을 중단하고 즉시 편집 파일 저장을 눌렀다. 실패 안내가 표시됐고 다운로드는 시작되지 않았다. 쓰기를 복구한 뒤 품질을 98%로 바꾸고 바로 ZIP을 저장했다. ZIP을 새 프로젝트에 불러와 이미지 상세 설정에서 98%를 확인했다. 단일 선택과 품질 조절 위치 변경 절차의 로컬 검증을 마쳤다.

최종 운영 빌드의 Chromium에서 240×160px 그라데이션 이미지를 추가한 뒤 네트워크를 끊었다. 이미지별 품질을 100%에서 0%로 바꾸기 전과 후에 PNG, SVG, JPG를 다운로드했다. PNG와 SVG 파일의 SHA-256은 각각 일치했고 JPG 파일은 달라졌다. 두 품질값에서 PNG와 SVG 내보내기에는 슬라이더가 없었고 JPG에는 통합 품질 슬라이더 하나가 표시됐다.

Chromium 운영 빌드에서 메모를 선택하고 조절점을 끌자 메모만 240×72px에서 280×92px로 바뀌었다. 이미지를 선택하고 조절점을 끌자 이미지만 240×160px에서 210×140px로 바뀌었다. IndexedDB에서 각 크기를 읽어 비교했으며 새로고침 뒤에도 두 값이 유지됐다.

Pixel 7을 에뮬레이션한 Chromium에서 선택하지 않은 이미지 위를 한 손가락으로 끌었다. 캔버스가 이동했고 상세 설정은 비활성 상태였다. 이미지를 탭하고 손을 떼자 상세 설정을 열 수 있었지만 이미지 좌표는 (24, 24)로 유지됐다. 같은 이미지를 다시 터치해 끌었을 때 좌표가 약 (56, 48)로 저장됐고, 새로고침 후에도 유지됐다.

최신 Chromium 운영 빌드에서 `#204080` 불투명 이미지 안에 100×80px 타원 영역을 지정해 PNG, SVG와 JPG를 각각 다운로드했다. 세 파일의 치수는 모두 100×80px이었다. 모서리의 알파는 PNG와 SVG에서 0이었고 JPG 모서리는 RGBA (255, 255, 255, 255)였다. 중앙은 PNG와 SVG에서 원본과 같은 (32, 64, 128, 255), JPG에서는 (33, 64, 128, 255)였다.

### 모바일 헤더 내보내기 아이콘

모바일 헤더의 내보내기 텍스트를 데스크톱과 같은 아이콘으로 바꾼다. 헤더 오른쪽에서 기존 내보내기 패널을 열고 접근 가능한 이름과 포커스 복귀를 유지한다.

320px와 390px 화면에서 제목과 아이콘의 시각적 중심, 조작 영역, 사진이나 메모가 겹친 헤더에서의 아이콘 대비를 확인한다. 브라우저의 모바일 크기에서 하단 패널을 열고 닫은 상태를 확인한다. 터치 입력은 백로그에서 확인한다. 데스크톱 중앙 아이콘도 같은 패널을 여는지 확인한다. 기존 동작을 유지하는 외형 변경이므로 브라우저 검증을 사용한다.

모바일과 데스크톱에서 같은 React Aria 내보내기 버튼을 사용한다. 모바일 텍스트와 표시 전환 스타일을 제거했다. Chromium 운영 빌드의 320px와 390px에서 가로 넘침 없이 20×20 CSS px 아이콘과 44×60 CSS px 조작 영역을 확인했다. 터치 입력으로 패널을 열고 닫기 조작 뒤 내보내기 버튼으로 포커스가 돌아왔다. ESLint, 운영 빌드와 기존 모델 테스트 18건이 통과했다. Chromium 320px와 390px에서 Tab 포커스가 2 CSS px 윤곽선 한 겹으로 표시됐다. Enter로 패널을 열고 닫은 뒤 아이콘으로 포커스가 돌아왔다. SVG 상자와 버튼의 중심 좌표는 일치했다. CSS 색을 검정과 흰색 바탕에 합성해 계산한 대비는 각각 4.16:1과 6.43:1이었다. 실제 겹침은 아래의 Chromium 캡처에서 확인했다.

390px Chromium 화면에서 어두운 이미지를 헤더 아래로 옮기자 내보내기 아이콘이 어두운 이미지에 묻혔다. 공통 버튼의 배경이 모바일 헤더의 배경보다 우선해 버튼 영역이 투명했다. 모바일 내보내기 버튼에 제목과 같은 반투명 표면 토큰을 적용했다. 변경 뒤 같은 화면에서 아이콘이 또렷하게 보였으며 이미지 색도 헤더를 통해 비쳤다. 운영 빌드와 ESLint가 통과했다. 같은 화면에서 터치로 메모를 아이콘 뒤까지 이동했다. 캔버스 픽셀에서 아이콘 중앙 아래의 메모 배경을 확인했고, 화면 캡처에서 아이콘과 제목을 읽을 수 있었다. 제목과 아이콘 그림이 같은 높이로 보였고 두 요소 상자의 세로 중심은 화면 위에서 30 CSS px였다.

### 이미지 속성 패널의 제목과 배경

데스크톱에서 고정 제목을 헤더 높이만큼 내리자 제목이 썸네일과 이름 수정 영역을 가렸다. 속성 패널의 스크롤 영역을 헤더 아래에서 시작하게 하고 제목은 그 영역의 상단에 고정했다. 모바일에서 편집 도구가 설정 뒤로 비치던 속성 패널에는 기존의 불투명한 표면 색을 적용했다. 공통 패널 제목과 스크롤 동작을 유지했다.

Chromium 운영 빌드의 1,440px와 500px 화면에서 스크롤을 맨 위로 두었을 때 제목 하단과 썸네일 영역 상단 사이의 간격은 16 CSS px였다. 1,440px, 390px와 320px에서 패널을 스크롤한 뒤 닫기 버튼 중앙에 다른 요소가 겹치지 않고 페이지에 가로 넘침이 없음을 확인했다. 500px 화면의 캡처에서는 패널 아래 편집 도구가 비치지 않았다. ESLint, 운영 빌드와 모델 테스트 18건이 통과했다. 실제 화면 키보드를 열어 확인하는 절차는 남아 있다.

## 로컬 실행과 조작 영상 확인

[로컬 서버와 조작 영상 분석](requirements.md#로컬-서버와-조작-영상-분석)을 로컬 브라우저 검증에 적용한다. 개발 서버와 빌드 미리보기의 포트를 5173으로 정하고 Vite의 `strictPort`를 두 실행 방식에 설정한다. 기존 실행 명령의 포트 덮어쓰기도 확인한다. 서버를 시작하기 전에 리스닝 프로세스를 확인한다. 충돌하면 실행 명령과 작업 디렉터리로 서비스를 식별해 프로세스 ID와 함께 알린다. 종료 승인을 받은 경우에는 대상이 그대로인지 재확인한 뒤 종료하고 5173에서 다시 실행한다. 종료 승인이 없거나 포트를 사용할 수 없으면 서버 실행을 중단한다. 기존 포트가 사용 중일 때 자동으로 다른 포트를 열지 않는지 확인한다.

영상 분석 전에 FFmpeg 설치 여부와 `temps/movies/`의 녹화 파일을 확인한다. 도구가 없으면 대기한다. 영상이 있으면 FFprobe 또는 FFmpeg로 프레임 시각을 확인하고 각 조작의 전후 프레임을 비교한다. 시점 이동, 확대와 축소, 드래그, 입력, 패널 변경과 내보내기에서 관찰한 동작을 타임스탬프와 함께 남긴다. 영상만으로 원인을 판단하기 어려우면 화면에서 확인한 증상과 추가로 재현할 조건을 기록한다. 프레임이나 분석용 임시 파일이 필요하면 `temps/movies/` 밖의 별도 작업 폴더에 둔다.

개발 서버와 빌드 미리보기는 기본 주소 `127.0.0.1:5173`과 `strictPort` 설정을 공유한다. Vite가 명령줄 옵션을 반영한 뒤 포트와 `strictPort` 값을 검사한다. 같은 주소에서 개발 서버가 실행 중일 때 두 기본 명령은 포트 충돌로 종료됐다. 두 명령에 5174를 지정해도 설정 검사에서 종료됐고 5174에 리스너가 생기지 않았다. 기존 개발 서버는 HTTP 200으로 응답했다.

ESLint, 타입 검사, 테스트 39개와 운영 빌드가 통과했다. 개발 서버를 종료한 뒤 기본 미리보기 명령이 `127.0.0.1:5173`에서 기동했다. 앱 HTML과 HTML이 참조한 JavaScript 및 CSS가 모두 HTTP 200으로 응답했다.

FFprobe로 21.58초 녹화를 확인하고 FFmpeg로 1초 간격 프레임을 비교했다. 2~4초에는 이미지와 오른쪽 메모가 이동하는 동안 분리된 세로선이 보였다. 8~12초에는 이미지 너비가 유지되면서 오른쪽 메모의 너비가 바뀌었다. 16~19초에는 객체 치수가 바뀌는 구간에서 분리된 세로선이 다시 보였고, 20~21초에는 좁아진 객체가 같은 위치와 크기로 표시됐다.

이 영상만으로 포인터를 놓은 시점이나 저장 응답과 세로선의 관계는 확인할 수 없다. 재현할 때는 드래그 시작부터 놓은 뒤 저장값이 반영될 때까지 렌더링을 비교한다. 영상에서 메모 입력이나 내보내기는 확인되지 않았다.

## 저장소 최상위 실행 명령

개발 서버, 운영 빌드, 로컬 미리보기와 정적 검사를 저장소 최상위에서 실행할 수 있도록 한다. [실행 명령과 배포](requirements.md#실행-명령과-배포)

최상위 명령은 [캔버스 패키지](../../../apps/canvas/package.json)의 기존 명령을 실행한다. [최상위 패키지](../../../package.json)의 테스트 명령에 적용된 패키지 선택 방식을 사용한다. [저장소 개발 지침](../../dev/README.md)

1. 최상위 `package.json`에 개발 서버의 `canvas:dev`, 운영 빌드의 `canvas:build`, 운영 빌드 로컬 미리보기의 `canvas:preview`를 추가한다. ESLint의 `canvas:lint`와 앱 및 테스트 타입 검사의 `canvas:typecheck`도 추가한다. 전체, 단위, 통합 및 E2E 테스트에는 기존 최상위 명령을 사용한다.

   **완료.** 최상위에 다섯 명령을 등록했다. 각 명령은 기존 캔버스 패키지의 스크립트를 실행한다.

2. 저장소 최상위에서 `pnpm canvas:lint`와 `pnpm canvas:typecheck`의 검사 대상과 종료 코드를 확인한다. `pnpm canvas:dev`로 5173번 포트에서 프로젝트 목록에 접속하고 개발 서버를 종료한다. `pnpm canvas:build`로 `apps/canvas/dist` 생성을 확인한 뒤 `pnpm canvas:preview`로 같은 포트에서 빌드 산출물을 제공한다. 실제 프로젝트를 생성하고 편집 주소로 직접 접속한 뒤 새로고침해 같은 프로젝트가 표시되는지 확인한다. 포트 점유 시 [로컬 서버와 조작 영상 분석](requirements.md#로컬-서버와-조작-영상-분석)의 기준을 적용한다.

   **완료.** 최상위 린트, 타입 검사와 운영 빌드가 통과했다. `apps/canvas/dist/index.html`이 생성됐으며 Vite는 500 kB를 초과한 번들 경고를 보고했다. 5173번 포트에서 개발 서버의 프로젝트 목록을 확인했다. 운영 빌드 미리보기에서는 프로젝트 목록, 편집 주소 직접 접속 및 새로고침 요청에 HTTP 200이 반환됐고 저장한 제목이 유지됐다. 검증을 마친 뒤 각 서버를 종료했다.

3. 수동 미리보기 서버를 종료한 후 `pnpm canvas:test`를 실행한다. Playwright가 운영 빌드를 생성하고 5173번 포트의 미리보기 서버를 시작해 테스트를 실행한 뒤 종료하는지 확인한다. 다섯 명령을 최상위에서 실행할 수 있고, 빌드 파일 생성과 로컬 접속 및 자동 테스트 통과가 확인되면 이 절차를 완료한다.

   **완료.** `pnpm canvas:test:unit` 58건과 `pnpm canvas:test` 205건이 각각 통과했다. 전체 실행에서 Vitest는 79건, Playwright는 운영 빌드의 브라우저 통합 및 E2E 126건을 검증했다. Playwright가 5173번 포트에서 미리보기 서버를 시작했다. 테스트 종료 후 5173번 포트에서 수신 대기 중인 서버가 없음을 확인했다.

실제 게시에는 배포 주소와 게시 방식의 확정이 필요하다. 호스팅 설정은 [Cloudflare 배포 설정](#cloudflare-배포-설정)에서 검증한다. 게시 후에는 [배포 이후 확인](#배포-이후-확인)의 기준을 적용한다.

## Cloudflare 배포 설정

Canvas의 Vite 운영 빌드를 Cloudflare Workers Static Assets로 제공할 수 있도록 구성한다. [실행 명령과 배포](requirements.md#실행-명령과-배포) 및 [저장소 개발 지침](../../dev/README.md)

1. `apps/canvas/wrangler.jsonc`에서 `dist`를 제공하는 정적 자산 설정을 구성한다. Entry처럼 Worker 스크립트 없이 정적 자산을 제공하는 구성을 적용한다. Notes의 OpenNext 구성은 서버 런타임이 필요한 경우에 적용한다. [Entry 설정](../../../apps/entry/wrangler.jsonc) 및 [Notes 설정](../../../apps/notes/wrangler.jsonc)

   **완료.** Canvas의 Worker 이름과 정적 자산 디렉터리를 지정했다. 호환 날짜는 Wrangler 4.136.0의 로컬 런타임이 허용하는 최신 날짜인 `2026-09-28`로 지정했다.

2. 편집 주소에만 앱 HTML을 제공하는 규칙을 `apps/canvas/public/_redirects`에 구성한다. 브라우저가 편집 주소를 유지해야 하며, 누락된 JavaScript 요청은 HTTP 404로 응답해야 한다. 전체 SPA 대체 응답을 지정하면 누락된 자산 요청에도 앱 HTML을 제공할 수 있다.

   **완료.** `/projects/:id`와 `/projects/:id/`는 주소를 유지하면서 앱 HTML을 HTTP 200으로 응답하도록 설정했다. Vite 빌드가 이 규칙을 운영 빌드 디렉터리에 복사하는 것을 확인했다.

3. `pnpm canvas:build`로 운영 빌드를 생성한 뒤 Wrangler의 배포 모의 실행으로 자산을 확인한다. 5173번 포트에서 Wrangler 로컬 서버를 실행해 프로젝트 목록과 편집 주소의 HTML 응답, 실제 JavaScript와 CSS의 미디어 유형, 누락된 JavaScript의 HTTP 404를 확인한다. 브라우저에서 프로젝트를 생성해 편집 주소로 직접 접속하고 새로고침했을 때 같은 프로젝트가 표시되면 이 절차를 완료한다.

   **완료.** 운영 빌드와 `wrangler deploy --dry-run`이 통과했다. Wrangler 로컬 서버에서 목록과 편집 주소는 HTTP 200으로 같은 HTML을 제공했다. HTML이 참조하는 JavaScript와 CSS는 각각 올바른 미디어 유형으로 응답했고, 누락된 JavaScript는 HTTP 404로 응답했다. Chromium에서 프로젝트를 생성하고 제목을 저장한 뒤 두 편집 주소 형태로 직접 접속하고 새로고침해 같은 제목이 표시되는 것을 확인했다.

## 배포 전 필수 확인

변경된 요구사항의 배치, 저장 호환과 기기별 검증을 먼저 완료한다.

배포용 파일 생성과 로컬 미리보기 접속은 [저장소 최상위 실행 명령](#저장소-최상위-실행-명령)의 기준으로 확인한다.

테스트 환경 전환 후에는 [테스트 환경 전환](#테스트-환경-전환)의 단위, 통합, E2E 실행 결과와 실제 기기 검증 범위를 확인한다.

macOS Safari 26.6.2 일반 창에서 5173 운영 빌드의 목록을 열고 새 프로젝트를 만들었다. 900×600px JPG를 추가하자 빈 메모가 표시됐고, 더블클릭으로 본문을 입력했다. PNG 미리보기는 900×672px로 표시됐다. 편집 주소를 새로고침한 뒤 메모를 다시 열자 입력한 본문이 남아 있었다.

같은 Safari 일반 창에서 원본 10장과 숨긴 메모 10개를 담은 기존 편집용 ZIP을 선택했다. 불러오기 창에 파일명과 대표 이미지가 표시됐다. 확인 후 새 프로젝트가 열렸으며 캔버스에서 이미지 배치를 확인했다. 앞에 놓인 이미지를 선택했을 때 메모 표시 스위치는 꺼져 있었다.

Safari 일반 창에서 로컬 사이트의 다운로드를 허용하고 같은 프로젝트를 PNG와 편집용 ZIP으로 저장했다. 내려받은 PNG 파일은 1,536×996px, 55,782바이트였고 미리보기의 치수와 예상 용량과 일치했다. 613,177바이트 ZIP에는 원본, 배치와 숨긴 메모가 각각 10개 있었으며 손상된 항목은 없었다. Safari에서 방금 받은 ZIP을 다시 선택하자 대표 이미지가 표시됐고 확인 뒤 다른 편집 주소가 열렸다. 캔버스에서 맨 앞의 이미지를 선택했을 때 파일명과 꺼진 메모 표시 상태가 복원됐다.

[코드 구조](requirements.md#코드-구조)에서 정한 컴포넌트 Props 선언 방식을 적용했다. 편집기, 프로젝트 목록, 편집 및 내보내기 조작과 Provider를 포함한 TSX 파일 17개에서 컴포넌트 인자에 직접 쓴 객체 타입을 각 파일의 별도 타입으로 옮겼다. 같은 필드를 쓰더라도 서로 다른 책임을 가진 컴포넌트의 타입은 합치지 않았다. 변경 전후 TypeScript가 변환한 JavaScript를 파일별로 비교해 17개 모두 일치했다. ESLint, 타입 검사, TypeScript 테스트 39개와 운영 빌드가 통과했다.

5173번 포트에서 실행한 운영 빌드를 내장 브라우저로 열었다. 1,440×900에서 목록의 새 프로젝트 버튼으로 편집기에 진입했다. JPG 한 장을 올리자 이미지 아래에 빈 메모가 붙었고 속성의 `메모 표시` 스위치가 켜져 있었다. 스위치를 키보드로 끄자 캔버스에서 메모가 사라졌다.

편집 주소를 새로고침하고 390×844에서 이미지 속성을 다시 열었을 때도 꺼진 상태였으며, 다시 켜자 스위치가 켜진 상태로 바뀌었다. 두 화면의 속성 패널에 별도의 메모 추가 버튼은 없었다. 이 실행은 브라우저 너비를 바꿔 확인했으며 터치와 ZIP 재불러오기는 포함하지 않았다.

현재 운영 빌드의 내장 브라우저에서 이미지 아래에 붙은 메모를 더블클릭해 본문을 입력했다. 메모를 숨긴 뒤 편집용 ZIP을 다운로드하고, 프로젝트 목록에서 같은 ZIP을 선택했다. 불러오기 창에 파일명과 대표 이미지가 표시됐으며 확인 후 다른 편집 주소가 열렸다. 복원된 이미지의 `메모 표시` 스위치는 꺼져 있었다. 다시 켜자 같은 이미지 아래에 입력한 본문이 표시됐다.

요구사항별로 로컬 운영 빌드의 검증 결과와 대단원 코드 리뷰를 확인한다. [최신 디자인 체계 적용과 기능 회귀 검증](#최신-디자인-체계-적용과-기능-회귀-검증)의 데스크톱 및 모바일 판정과 실제 저장 결과를 확인한다. 남은 필수 동작이나 증거가 있으면 해당 절차로 돌아가 구현 또는 검증한다.

목록 카드와 이미지 내보내기는 같은 배치 및 자르기 계산을 사용한다. 목록 카드의 요청은 표시 중인 메모도 제외하고, 이미지 내보내기 요청은 표시 중인 메모를 합성 치수에 포함한다. 편집용 ZIP은 숨긴 메모도 복원할 수 있도록 본문과 표시 상태를 보존한다. 현재 코드에서 이 처리를 확인했으며 배치 계산을 별도로 통합할 중복은 없었다. ESLint, 타입 검사와 TypeScript 테스트 39개가 통과했다. 테스트에는 카드 요청의 자르기와 메모 제외, 숨긴 메모의 합성 치수 및 ZIP 명세 복원이 포함된다.

현재 운영 빌드의 데스크톱 내장 브라우저에서 900×600px 사진의 오른쪽 조절점을 안으로 끌어 잘랐다. 자르기를 끄고 편집 주소를 새로고침했을 때 배치가 663.73×600px였고 사진 오른쪽이 잘린 상태였다. `원본 크기로 복원`을 누르자 900×600px와 가려졌던 오른쪽 부분이 돌아왔고 아래에 붙은 메모 본문도 유지됐다. PNG, SVG와 JPG의 자르기 픽셀 비교 및 ZIP 검증은 [카드, 미리보기와 저장 파일의 배치 일치](#4-카드-미리보기와-저장-파일의-배치-일치)에 기록했다.

통합 이미지에는 [메모 요구사항](requirements.md#이미지에-붙이는-메모)에 따라 식별 문자나 번호를 추가하지 않는다. 전체와 선택 영역의 미리보기 및 PNG, SVG, JPG 저장 파일에서 메모 본문은 표시되고 별도의 식별 문자는 생기지 않는지 확인한다.

첫 비교는 왼쪽 원에 붉은 유약 도자기, 오른쪽 삼각형에 노란 직조 천을 지정한 합성본을 사용한다. 두 입력의 배치와 메모 문구는 같게 하고, 표시형에만 각 이미지와 대응 메모에 각각 `A7`, `B4`를 넣는다. 생성 결과에서 원과 삼각형의 색 및 질감이 올바른지 각각 확인하고, 식별자나 메모 글자가 출력에 나타났는지도 별도로 센다. 이 표본은 연결 여부를 쉽게 판별하기 위한 첫 비교이며, 사진 기반 작업 전체의 결과로 일반화하지 않는다.

내장 이미지 생성 도구로 같은 프롬프트와 설정에서 조건별로 한 장씩 생성했다. 두 결과 모두 왼쪽 원은 붉은 유약 도자기, 오른쪽 삼각형은 노란 직조 천으로 표현됐다. 메모 적용은 두 조건 모두 2개 중 2개였고, 식별 문자와 메모 문구가 나타난 결과는 0장이었다. 도형 표본 한 쌍으로는 식별 표시의 추가 효과나 문자가 출력에 남을 가능성을 판단할 수 없다.

사진형 참조 보드는 청록색 그림자와 주황색 조명 및 필름 입자, 한쪽 팔과 무릎을 들어 올린 자세, 검은 점무늬가 있는 노란 우산을 각각 지정했다. 내장 이미지 생성 도구로 동일한 문구와 설정에서 조건별로 한 장씩 생성했다. 표시형에는 사진과 대응 메모에 각각 `A7`, `B4`, `C9`를 넣었다. 두 사진 모두 세 지시를 반영했고 식별 문자나 메모 문구는 나타나지 않았다. 도형과 사진형 참조 보드에서 각각 한 쌍을 비교했으며, 두 비교에서 식별 표시를 추가했을 때 더 많은 메모가 반영되지는 않았다.

Chromium 운영 빌드에서 320×180px 이미지에 `KEEP THIS MEMO`를 붙여 전체와 사각형 선택 영역의 PNG, SVG, JPG를 확인했다. 미리보기와 저장 버튼이 전달한 파일을 각각 디코딩했으며, 여섯 조합 모두 메모 글자에 해당하는 어두운 픽셀이 렌더링됐다. SVG 두 파일의 텍스트 요소에는 입력한 문장 한 줄만 있었다. PNG와 JPG는 글자 픽셀을 검사했으며 OCR로 문자를 판독하지 않았다. 선택 영역은 합성 포인터 이벤트로 지정했고, 저장 파일은 다운로드 링크에 전달된 Blob을 읽었다. 기존 모델 테스트 18건과 운영 빌드가 통과했다.

Chrome 157 운영 빌드에서 같은 프로젝트의 전체와 사각형 선택 영역을 저장 버튼으로 다시 다운로드했다. 전체는 320×252px이고 선택 영역은 1006×898px이었다. PNG와 JPG 네 파일의 OCR 판독문은 모두 `KEEP THIS MEMO`였다. SVG 두 파일에도 같은 본문을 담은 텍스트 요소가 하나씩 있었다. 이 표본에서 내보내기가 추가한 식별 문자나 번호는 발견되지 않았다.

Chromium의 320×640 CSS px 화면에서 헤더의 내보내기 아이콘을 터치하고 하단 패널을 위로 밀어 352px 스크롤했다. 가로 넘침 없이 이미지 저장 버튼까지 도달했다. 버튼을 터치하자 `.nwlee.png` 파일이 다운로드됐다. 이 검사는 Chrome의 터치 입력을 사용했다.

Chromium의 1,440px와 390px 화면에서 편집기로 저장한 ZIP을 프로젝트 목록에서 선택했다. 두 화면 모두 `프로젝트 불러오기` 제목, 대표 이미지와 취소 및 불러오기 버튼을 가로 넘침 없이 표시했다. 불러오기를 누르자 매번 새 프로젝트의 편집 화면이 열렸다.

최신 Chromium 운영 빌드의 같은 프로젝트를 두 탭에서 열어 빈 메모에 각기 다른 문구를 동시에 입력했다. 두 탭에서 포커스를 유지한 채 두 문구가 포함된 같은 본문을 새로고침 없이 확인했다. 이후 한 탭을 새로고침하고 메모를 다시 열었을 때도 병합한 본문이 복원됐다. 이 검증은 동일 메모 편집을 대상으로 했다.

Chromium 운영 빌드에서 두 탭이 같은 이미지 너비를 편집했다. 먼저 저장된 240px가 도착하면 기존에는 너비 입력이 다시 마운트돼 두 번째 탭에서 아직 입력 중인 280px와 포커스를 잃을 수 있었다. 현재 입력 중인 값은 저장된 너비와 별도로 유지하고, 입력을 마친 뒤 저장 결과를 표시하도록 수정했다. 첫 저장이 반영된 뒤에도 두 번째 탭에서 280px와 입력 포커스가 유지됐으며, 이어서 저장한 280px가 양쪽에 반영됐다. 두 탭에서 같은 이미지의 드래그를 시작한 뒤 첫 탭을 놓으면 x=64가 저장됐다. 그 변경이 도착한 상태에서 두 번째 탭을 놓자 기존에는 이동량 80px를 새 위치에 더해 x=144를 저장했다. 최신 저장 위치에 이동량을 적용하는 방식은 사용자가 드래그한 최종 위치를 바꾼다. 드래그 시작 위치를 보존해 화면과 저장에 같은 기준을 사용하도록 수정했다. Chromium 운영 빌드에서 마지막 저장 위치 x=104와 기존 너비 280px가 남았고, 두 탭의 캔버스도 새로고침 없이 x=104로 수렴했다. ESLint, 타입 검사, 테스트 25개와 운영 빌드가 통과했다.

Chromium 운영 빌드에서 높이 140px인 이미지와 메모가 맞닿는 변을 두 탭에서 끌었다. 첫 탭은 20px, 두 번째 탭은 40px 늘리고 차례로 놓았다. 수정 전에는 첫 탭이 저장한 160px에 두 번째 이동량이 더해져 최종 높이가 200px였다. 변 조절을 시작할 때의 선과 계산 기준을 유지하도록 공용 변 핸들을 수정했다. 수정 후 첫 저장은 160px, 최종 저장과 양쪽 화면은 180px였다. 비율 유지에 따라 너비는 약 257.14px가 됐고 이미지의 위치는 유지됐다. ESLint, 타입 검사, 테스트 25개와 운영 빌드가 통과했다. 이 검증은 메모와 맞닿는 변을 대상으로 했다.

메모가 없는 이미지의 오른쪽 아래 모서리에서도 두 탭의 드래그를 겹쳐 확인했다. 높이 140px에서 첫 탭은 약 20px, 두 번째 탭은 약 40px 늘렸다. 첫 저장 높이는 159.73px였으며, 두 번째 드래그를 마친 뒤 저장 높이는 179.93px, 너비는 257.05px였다. 두 탭의 너비 입력이 새로고침 없이 마지막 저장값을 표시했고 이미지 위치는 (24, 24)로 유지됐다. Chromium 운영 빌드에서 실제 포인터 조작과 IndexedDB 저장값을 확인했다.

Chromium 운영 빌드에서 두 탭이 같은 200×140px 이미지를 자르기 시작했다. 첫 탭은 오른쪽 변을 20px 안으로 끌어 너비 180px를 저장했다. 저장 알림이 도착한 뒤 두 번째 탭이 오른쪽 변을 40px 안으로 끈 상태에서 놓자 프레임 너비 160px와 원본 영역 (0, 0, 160, 140)이 저장됐다. 이미지 왼쪽 위치는 24px로 유지됐다. 두 탭에서 새로고침 없이 새 오른쪽 경계 안의 이미지 픽셀과 경계 밖의 투명 픽셀을 확인했다.

Chromium 운영 빌드의 한 탭에서 BroadcastChannel 수신을 차단해 다른 탭의 저장 알림을 놓치는 조건을 재현했다. 알림을 받지 못한 탭에서 메모를 입력한 직후 가시성 변경 이벤트를 발생시키자 저장된 원격 문구와 현재 입력 중인 문구가 한 본문으로 합쳐졌다. 입력 포커스가 유지됐고 자동 저장 뒤 새로고침해도 병합 결과가 복원됐다. 이 검증은 이벤트와 재조회 동작을 재현했다. 운영체제가 탭이나 브라우저를 실제로 중단했다가 재개하는 조건은 포함하지 않았다.

Chromium 운영 빌드의 두 탭에서 같은 이미지의 서로 다른 속성을 편집했다. 한 탭에서 너비 280px를 입력한 상태로 다른 탭에서 이미지를 60px 오른쪽으로 이동했다. 위치 변경이 도착한 뒤에도 너비 입력과 포커스가 유지됐다. 이어 너비를 저장하자 첫 탭에 280px가 표시됐으며 IndexedDB에는 이동한 위치 x=84와 배치 치수 280×196px가 함께 남았다.

최신 Chromium 운영 빌드에서 편집기를 연 뒤 브라우저 네트워크를 차단했다. 메모를 수정하고 곧바로 첫 SVG를 저장해 파일에 새 본문이 포함됐는지 확인했다. 편집용 ZIP을 저장한 뒤 오프라인 상태에서 프로젝트 목록으로 돌아가 같은 ZIP을 불러왔다. 새 프로젝트에서 메모를 열자 저장한 본문이 복원됐다.

Chromium 157 운영 빌드에서 1,920×1,080 PNG 10장을 편집 화면에 추가했다. 각 이미지의 일부 행에 난수 픽셀을 넣어 PNG의 총량을 한도에 가깝게 맞췄다. CPU를 12.1배 제한한 두 번의 실행에서 ZIP은 33,540,167 및 33,540,172바이트였다. 압축을 푼 11개 항목의 합계는 두 번 모두 33,541,198바이트였고 원본은 총 20,736,000픽셀이었다. 매번 목록에 미리보기가 표시됐고 불러오기를 확인하면 새 프로젝트가 열렸다. 저장 전과 복원 후 원본 10장의 SHA-256, 파일명, 치수, 이미지 위치와 겹침 순서가 일치했다. 숨긴 메모의 표시 상태와 부착 정보도 일치했다.

저장 버튼을 눌러 자동화 도구에서 다운로드 스트림을 모두 받을 때까지 635ms와 601ms가 걸렸다. 두 번째 실행에서 브라우저의 파일 선택 변경 이벤트부터 대표 이미지의 디코딩 확인까지는 1,332ms였다. 자동화 도구의 파일 전달을 포함하면 22,947ms였다. 불러오기 확인부터 편집 주소로 이동하기까지는 각각 134ms와 112ms였다. 첫 이미지 렌더링까지의 시간은 이 실행에서 측정하지 않았다.

같은 Chromium 버전과 CPU 제한으로 33,540,167바이트 ZIP을 한 번 더 복원했다. 불러오기 확인 버튼의 클릭 이벤트부터 애니메이션 프레임마다 복원된 편집 캔버스의 이미지 내부 좌표를 읽었다. 첫 불투명 픽셀을 확인하기까지 1,627ms가 걸렸다. 이 값은 캔버스 비트맵을 읽은 시점이며 모니터 표시나 이미지 10장 전체의 렌더링 완료 시점은 포함하지 않는다. 원본 해시, 배치와 숨긴 메모 상태는 다시 일치했다.

Chromium 157 모바일 에뮬레이션의 390×844px 화면에서 메모를 두 번 탭하고 DevTools Protocol로 ㅎ, 하, 한을 차례로 조합했다. 조합 중 750ms를 기다려도 IndexedDB에 메모 변경분이 없었다. 한을 확정한 뒤 표시 높이를 460px로 줄였을 때 메모 입력란은 위쪽 164px, 아래쪽 236px에 있었다. 확정 뒤 변경분 한 건이 저장됐으며 새로고침한 뒤 메모 본문은 한이었다. 같은 조건에서 조합을 취소하면 입력란은 빈 상태로 돌아왔고 IndexedDB에 변경분이 생기지 않았다. 새로고침한 뒤에도 메모는 비어 있었다. 이 검사는 터치와 브라우저 조합 이벤트로 수행했다. 실기기에서 화면 키보드와 운영체제 한글 입력기를 함께 사용하는 검증은 남아 있다.

Chromium 운영 빌드의 새 브라우저 컨텍스트에서 프로젝트를 하나 만들고 편집용 ZIP을 저장했다. ZIP에 저장된 원본 PNG의 한 바이트를 바꿔 불러오기 화면에 넣자 읽기 오류가 표시되고 확인 버튼이 비활성화됐다. 취소 뒤 IndexedDB에는 기존 프로젝트 한 건만 남았다. 그 프로젝트를 다시 열자 메모 본문이 유지됐다. 이후 손상되지 않은 ZIP을 불러와 새 프로젝트를 열고 같은 메모 본문을 확인했다.

Chromium 운영 빌드의 새 브라우저 컨텍스트에서 정상 ZIP을 불러오다가 원본 저장 요청의 성공 이벤트 직후 IndexedDB 트랜잭션을 한 번 중단했다. 불러오기 창은 저장 실패를 표시했다. 프로젝트, 원본, 배치, 메모와 메모 변경분의 object store에는 기존 레코드가 각각 한 건씩 남았다. 같은 창에서 다시 불러오자 새 프로젝트가 열렸고 기존 ZIP에 담긴 메모 본문도 복원됐다.

Chromium 운영 빌드에서 이미지 이름을 협곡 원본으로 바꾸고 이미지별 JPG 품질을 키보드로 99%로 조절했다. 메모를 숨긴 뒤 편집용 ZIP을 저장하고 새 프로젝트로 불러왔다. 복원된 이미지 속성에는 수정한 이름과 99%가 표시됐고 메모 표시 스위치는 꺼져 있었다. 다시 켜고 같은 이미지에 붙은 메모를 열자 원래 본문이 표시됐다.

메모 잘림 경고는 내보내기 미리보기를 요청하기 전에 표시한다. 변경 전에는 Worker가 합성과 인코딩을 마치고 반환한 결과로 경고를 표시했다. 이제 내보내기 화면은 현재 범위에 들어오는 메모를 먼저 확인하고 Worker와 같은 줄바꿈 및 치수 계산을 사용한다. 숨긴 메모와 범위 밖에 있는 메모는 검사에서 제외한다.

Chromium 운영 빌드에서 PNG 합성 요청이 Worker로 전달되는 순간 경고가 화면에 존재하는지 확인했다. 긴 메모에는 경고가 이미 있었고, 같은 메모를 숨기거나 한 줄로 줄이면 경고가 없었다. 긴 메모가 있는 PNG도 저장할 수 있었다. ESLint, 타입 검사, 기존 TypeScript 테스트 25개와 운영 빌드가 통과했다. 실기기 입력 확인은 [백로그](requirements.md#백로그)에 남긴다.

공용 UI 정비 후 Chromium 운영 빌드의 1,440×900, 390×844와 320×640 화면에서 목록부터 편집과 저장까지 이어서 확인했다. 이미지를 추가하고 이름과 너비 210.5px를 저장했다. 메모 표시를 끄고, 여백을 24px로 바꾼 뒤 PNG, SVG와 JPG를 다운로드했다. 파일의 형식과 확장자가 선택값과 일치했다. 편집용 ZIP은 불러오기 창의 대표 이미지를 확인하고 한 번 취소한 뒤, 다시 선택해 새 프로젝트로 열었다. 세 화면에서 이름, 너비와 메모 숨김 상태가 복원됐다.

320×640 화면에서 내보내기 패널의 표시 너비와 스크롤 너비는 모두 288px였다. 페이지도 표시 및 스크롤 너비가 모두 320px였다. 이 검증은 브라우저의 모바일 터치 모드를 사용했다.

Chromium 운영 빌드의 1,440×900 화면과 390×844 터치 모드에서 긴 메모를 입력하고 PNG, SVG와 JPG로 순서대로 전환했다. 세 형식 모두 Worker에 합성 요청을 보내는 시점에 잘림 경고가 표시됐다. 같은 메모를 숨긴 뒤 세 형식으로 다시 전환하자 합성 요청 시 경고가 없었고, 다운로드 파일의 형식과 확장자가 선택값과 일치했다.

Chromium 운영 빌드에서 같은 300×300px 외접 사각형으로 사각형과 원형 내보내기를 지정했다. 긴 메모는 사각형의 한쪽 모서리와만 겹쳤다. 원형 PNG를 디코딩하자 불투명하거나 반투명한 픽셀이 0개였지만 두 모양 모두 메모 잘림 경고가 나타났다. 영역은 포인터 이벤트로 지정했다. 현재 합성은 선택 모양으로 잘라내지만 합성 전 경고는 외접 사각형만 검사한다.

내보내기 절차에서 메모가 실제 선택 영역과 겹치는지 확인하도록 사전 판정을 수정한다. 원형은 타원 내부를, 자유형은 합성과 같은 채움 규칙을 기준으로 판단한다. 같은 외접 사각형에서 모서리에만 걸친 메모와 실제로 포함된 긴 메모를 비교한다. 원형 및 자유형에서 제외된 메모는 경고하지 않고, 포함된 긴 메모는 Worker 요청 전에 경고해야 한다. 실기기 입력 확인은 [백로그](requirements.md#백로그)에서 진행한다.

원형과 자유형은 긴 메모가 실제 선택 영역에 들어갈 때만 잘림을 경고하도록 수정했다. 원형은 합성과 같은 타원 치수로 메모와의 겹침을 계산한다. 자유형은 합성과 같은 Path2D로 메모와 겹치는 부분만 확인한다. 자유형 판정은 최대 64행씩 읽어 큰 출력 크기의 비트맵을 별도로 만들지 않는다.

Chromium 운영 빌드에서 같은 외접 사각형의 모서리에만 걸친 메모는 사각형에서 경고하고 원형과 자유형에서는 경고하지 않았다. 원형과 자유형 안에 메모가 걸치는 표본은 합성 요청 전에 경고했다. 선택 모양은 브라우저 포인터 이벤트를 발생시켜 지정했다. ESLint, 타입 검사, 기존 테스트 25개와 운영 빌드가 통과했다.

메모 본문 입력란을 열어 둔 채 영역 그리기를 시작하면 입력란에서 시작한 드래그가 선택 레이어에 전달되지 않았다. Chromium의 포인터 이벤트 기록에서 누르기는 텍스트 입력란에, 떼기는 선택 레이어에 도착했다. 선택 레이어를 입력란보다 위에 배치하고 헤더와 모바일 패널 아래에 유지했다. 입력을 강제로 닫는 방법도 가능하지만 그리기를 취소했을 때 입력란을 다시 열 필요가 없도록 배치 순서만 변경했다.

Chromium 운영 빌드의 1,440×900 마우스와 390×844 브라우저 터치 입력으로 같은 시작점에서 드래그했다. 수정 후 두 화면에서 선택 레이어가 누르기와 떼기를 모두 받았고 그리기가 종료됐다. 모바일 터치 모드에서는 이어서 선택 영역의 JPG를 다운로드했다.

영역 선택 레이어 수정 후 Chromium에서 사각형, 원형과 자유형을 그려 각각 JPG를 저장했다. 데스크톱 1,440×900은 마우스 드래그를, 모바일 390×844는 브라우저에 전달한 터치 입력을 사용했다. 두 화면에서 그리기를 취소하면 메모 입력란이 그대로 표시되고 본문도 유지됐다.

Chromium 운영 빌드의 390×844 터치 모드에서 SVG와 JPG 미리보기를 각각 400%로 확대하고 손가락 입력으로 옮겼다. 두 미리보기 모두 가로 50px, 세로 40px 이동했다. 조작 전후 SVG 1,790바이트와 JPG 2,074바이트는 각각 바이트 단위로 일치했다. 출력 치수, 예상 용량과 편집 캔버스 배율도 유지됐다. 전체 보기를 탭하자 미리보기 시점이 원점으로 돌아왔다.

Firefox와 WebKit의 영구 프로필에서 최신 운영 빌드를 1,440×900으로 열었다. 긴 메모를 입력한 상태에서 PNG, SVG와 JPG의 Worker 요청 전에 잘림 경고가 표시되는지 확인했다. 두 브라우저에서 마우스로 사각형, 원형과 자유형을 그려 각각 JPG를 저장했다. 그리기를 취소했을 때 메모 입력란과 본문이 유지됐다.

Safari 일반 창에서 같은 프로젝트를 78%로 확대하고 화면 이동 도구로 끈 상태와, 전체 보기로 62%에 맞춘 상태에서 PNG를 각각 저장했다. 두 실행에서 미리보기는 1,536×996px와 55,782바이트를 표시했다. Safari가 같은 파일명으로 저장했으므로 각 다운로드 직후 파일을 읽어 SHA-256을 비교했다. 두 값은 일치했다. 이 비교는 마우스 조작과 전체 PNG 저장을 대상으로 했다.

Chromium 운영 빌드에서 JPG 원본 한 장을 선택하지 않은 상태와 선택해 조절점이 표시된 상태로 각각 전체 PNG, SVG와 JPG를 다운로드했다. 형식마다 선택 전후 파일이 바이트 단위로 일치했다. 크기는 PNG 1,024,860바이트, SVG 187,836바이트, JPG 397,493바이트였다. 이 비교에서 선택선과 조절점은 저장 파일에 들어가지 않았다.

범위 직접 조절을 적용한 운영 빌드를 macOS Safari 일반 창에서 확인했다. 640×480px PNG와 기본 메모 상자가 있는 프로젝트에서 전체 내보내기 치수는 704×616px였다. 왼쪽 위 조절점을 안쪽으로 끌어 651×574px로 줄였다. 다운로드한 PNG 헤더의 치수와 파일 크기 8,571바이트가 패널 표시와 일치했다.

같은 프로젝트의 편집용 ZIP을 Safari에서 다운로드했다. ZIP 안의 원본 바이트는 업로드한 PNG와 일치했다. 다운로드한 파일을 다시 불러오자 새 프로젝트가 열렸다. 내보내기를 열면 전체 704×616px와 예상 용량 9,444바이트가 표시됐다. 조절한 내보내기 범위는 편집용 ZIP의 배치에 영향을 주지 않았다.

범위 직접 조절을 적용한 Chromium 운영 빌드에서 이미지를 추가한 뒤 첫 내보내기 전에 브라우저 네트워크를 차단했다. 왼쪽 조절점을 키보드로 안쪽으로 20px 옮겼고, 다운로드한 PNG는 패널과 같은 684×616px였다. 같은 오프라인 세션에서 편집용 ZIP을 저장하고 프로젝트 목록에서 다시 불러왔다. 복원한 편집 화면의 내보내기는 여백을 포함한 전체 704×616px로 열렸다.

### 배포 전 점검 결과

- 객체 선택, 크기 조절, 자르기와 메모 작업은 [객체 선택, 이동과 크기 조절 안정화](#객체-선택-이동과-크기-조절-안정화)의 모델 검사와 운영 빌드 검증을 적용한다. 다중 업로드의 메모 기본값과 11장 업로드, 업로드 직후 ZIP과 SVG 저장도 확인했다.
- 프로젝트 목록과 ZIP 복원은 Safari 일반 창에서 검증했다. [여러 탭에서 수정 반영](#여러-탭에서-수정-반영)의 충돌 및 재조회 기록과 이 절의 32 MiB 근접 ZIP 검증을 함께 적용한다.
- 편집기와 내보내기의 [기기별 화면 검사](#5-기기별-화면과-렌더링-검증), [이미지 저장 검사](#이미지-내보내기와-여백)와 [포트 및 영상 검사](#로컬-실행과-조작-영상-확인)를 확인했다. 범위 직접 조절을 적용한 빌드의 ESLint, 타입 검사, 테스트 46개와 운영 빌드가 통과했다.
- 데스크톱 터치패드의 실제 두 손가락 이동과 핀치는 브라우저에 전달한 입력으로 확인한 기록만 있다. 물리 터치패드에서 두 동작을 확인하기 전까지 이 입력 항목의 검증을 완료로 표시하지 않는다. 모바일 실기기 입력은 백로그다.

메모 편집과 크기 조절 변경을 포함한 최신 로컬 운영 빌드를 Chromium 1,440×900과 390×844에서 다시 확인했다. 편집 화면을 연 뒤 네트워크를 끊고 메모 두 줄을 작성했다. 두 화면 모두 PNG 384×376px와 편집용 ZIP을 저장했다. 연결을 복원해 ZIP을 새 프로젝트로 불러오고 편집 주소를 새로고침했다. 다시 받은 PNG는 원본 PNG와 같은 7,996바이트였으며 내용도 일치했다. 두 화면의 새 프로젝트에서 메모 두 줄을 다시 확인했다. 390px 검사는 페이지 너비를 바꾸고 마우스를 사용한 검사다.

같은 빌드에서 한 프로젝트를 Chromium 두 탭에 열었다. 한 탭은 메모 앞에, 다른 탭은 뒤에 문자를 추가했다. 두 변경을 병합한 메모가 양쪽에 표시됐다. 이미지 너비는 첫 탭에서 280px로 저장하고 둘째 탭에서 220px로 저장했다. 앞선 변경은 둘째 탭에 반영됐고 마지막 값 220px는 양쪽에서 확인했다. 편집 주소로 직접 들어가거나 새로고침하는 검사는 로컬 Vite 미리보기에서 진행했다. 실제 배포 호스트의 직접 접근과 저장 확인은 배포 이후 절차로 남는다.

최신 로컬 운영 빌드를 Chromium과 Playwright WebKit 일반 브라우징 프로필에서 열었다. 320×240px PNG에 메모 두 줄을 입력하고 오른쪽 80px을 자른 뒤 메모를 숨겼다. 편집 화면을 연 상태에서 네트워크를 차단하고 PNG와 편집용 ZIP을 내려받았다. 연결을 복원해 ZIP을 새 프로젝트로 불러온 뒤 편집 주소를 새로고침했다. 두 엔진 모두 자르기와 메모 숨김을 반영한 304×304px PNG를 다시 저장했으며 각 엔진에서 복원 전후 파일의 바이트가 일치했다. 복원된 속성에서 메모 표시가 꺼져 있었고 스위치를 켜자 원래 본문 두 줄을 읽을 수 있었다. WebKit 검사는 Playwright에서 수행했으며 Safari 앱의 다운로드 확인 기록은 위에 별도로 남겨 두었다.

최신 로컬 운영 빌드의 Chromium 156.0.8078.4에서 1,440×900과 픽셀 비율 1을 사용해 1,920×1,080 그라데이션 PNG 10장으로 휠 입력을 추가 측정했다. 영구 프로필에서 전체 보기를 실행한 뒤 SVG에서 JPG로 전환하며 휠 18회를 전달했다. CPU 조건별 세 번 모두 휠 18회가 관측됐다. 제한이 없을 때 프레임 콜백 간격의 95백분위는 16.7ms였다. CPU 12.1배 제한에서는 216.7~233.3ms, 최대 간격은 233.3~300.0ms였고 실행당 50ms 이상 작업이 18~19건 있었다. SVG 저장 버튼이 다시 활성화될 때까지 기다리지 않은 상태에서 JPG로 전환한 실행이므로 두 출력 요청의 영향을 분리할 수 없다.

별도 Chromium 컨텍스트에서는 SVG 저장 버튼이 활성화된 뒤 CPU를 12.1배 제한하고 기본 시점에서 SVG 유지와 JPG 전환을 번갈아 두 번씩 측정했다. 두 조건 모두 프레임 콜백 간격의 95백분위는 50ms였다. 50ms 이상 작업은 SVG 유지에서 2건과 6건, JPG 전환에서 6건과 9건이었다. 프로필, 시점과 SVG 준비 조건이 다른 두 실험의 수치를 개선 전후로 비교하지 않는다. 콜백 간격은 화면에 실제로 표시된 시각이 아니다. 같은 프로필과 시점에서 진행한 비교는 아래에 이어서 기록한다.

같은 Chromium 컨텍스트와 1,440×900 화면에서 SVG 저장 가능 상태와 전체 보기를 매번 복원했다. CPU 12.1배 제한에서 SVG 유지와 JPG 전환을 교차해 세 번씩 실행했다. 1080p 그라데이션 PNG 열 장을 일괄 업로드해 메모는 꺼진 상태였다. 매번 휠 이벤트 18건과 편집 캔버스의 이미지 그리기 호출 180건을 관찰했다.

SVG 유지 시 프레임 콜백 간격의 95백분위는 183.3~183.4ms, JPG 전환 시 183.4ms였다. 최댓값은 각각 183.4~200.1ms와 199.9~216.7ms였다. 이미지 그리기 API의 동기 호출 시간 합계는 실행당 각각 2.3~5.9ms와 3.8~12.3ms였다. JPG 전환에서 합성 및 미리보기 Worker로 메시지를 두 건 보냈다. 동기 전송은 최대 1.7ms였고 메인 스레드가 응답을 받기까지 287.9~684.6ms 걸렸다. SVG 유지에서는 Worker 요청이 없었지만 모든 실행에서 50ms 이상 메인 스레드 작업이 18건 있었다.

이 조건에서 JPG Worker가 없어도 긴 프레임 간격이 발생했다. 그리기 API의 동기 호출 시간에는 래스터 처리와 화면 합성이 포함되지 않을 수 있고 Worker 응답 시간에는 메인 스레드의 메시지 처리 대기도 포함될 수 있다. 콜백 간격의 원인을 구분하려면 같은 입력의 브라우저 추적으로 메인 스레드 이벤트 처리, 래스터 처리와 합성을 대조한다. 이 측정에는 메모가 표시되지 않았으므로 메모가 있는 사진 작업의 결과로 일반화하지 않는다.

Chrome DevTools 추적에서 앞선 비교에 사용한 휠 델타 26은 현재 입력 판별 기준에서 배율 변경이 아닌 화면 이동에 해당함을 확인했다. SVG를 유지한 채 같은 입력을 18회씩 전달했다. CPU 제한이 없을 때 개별 휠 이벤트 처리는 0.8~1.8ms였다. CPU 12.1배 제한 두 번의 실행에서는 9.2~16.2ms였다. 같은 제한에서 각 실행의 50ms 이상 작업 17건은 메인 스레드의 애니메이션 프레임 콜백과 겹쳤고, 메인 스레드 작업 최댓값은 203.3ms와 207.4ms였다. 추적에 기록된 레이어 커밋은 최대 5.9ms였다. 라스터 작업 표본은 적어 전체 그래픽 처리 비용을 확인하기에는 부족하다.

배율 변경은 전체 보기 48%에서 휠 델타 120과 -120을 번갈아 18회 전달해 따로 추적했다. 두 실행 모두 마지막 표시 배율은 48%였다. CPU 제한 없음과 12.1배 제한에서 개별 휠 이벤트 처리 최댓값은 각각 2.2ms와 18.1ms, 애니메이션 프레임 콜백 실행 시간의 최댓값은 20.5ms와 248.2ms였다. 제한 조건의 긴 함수 호출은 운영 번들의 Konva 프레임 콜백에 모였다. 이 콜백은 Layer의 화면 그리기와 포인터 대상 판별용 그리기를 함께 예약하므로, 이번 추적만으로 둘 중 어느 작업이 지연을 일으켰는지는 확인하지 못했다. 내보내기 Worker 재사용으로 이 구간이 줄어든다고 판단할 근거는 없었다.

같은 Chromium 156 운영 빌드, 1,440×900 화면과 픽셀 비율 1에서 Konva Layer의 화면 그리기와 포인터 대상 판별용 그리기를 따로 계측했다. 1080p 그라데이션 PNG 10장으로 전체 보기를 복원하고 SVG 준비 상태를 유지했다. 휠 확대와 축소를 18회 번갈아 전달했다. CPU 제한 없음과 12.1배 제한을 교차해 각각 세 번 실행했으며 두 함수는 매 실행 18회 호출됐다.

CPU 제한 없이 화면 그리기의 실행별 중앙값은 18.8~20.0ms, 최댓값은 20.8~23.5ms였다. 12.1배 제한에서는 중앙값 238.3~242.0ms, 최댓값 247.2~251.0ms였다. 포인터 대상 판별용 그리기는 제한 조건에서 중앙값 0.1~0.2ms, 최댓값 2.9~3.4ms였다. 같은 제한에서 프레임 콜백 간격의 최댓값은 266.6~283.4ms였다. 계측한 CPU 제한 환경에서는 포인터 대상 판별보다 화면 그리기에 시간이 집중됐다.

같은 문서에서 원본을 그리는 방식과 표시용 비트맵으로 바꾸는 방식을 비교했다. 축소 비트맵은 Konva의 화면 그리기 호출에서만 임시로 사용했다. 화면 그리기 시간은 감소했으나 최장 프레임 간격에 개선이 일관되지 않았고, 원본 크기까지 확대하면 한 픽셀 폭의 선을 잃었다. 고정 크기 비트맵은 앱에 적용하지 않는다. 측정 조건과 선택 이유는 [화면 표시용 비트맵 비교](references/edit-rendering-performance.md#화면-표시용-비트맵-비교)에 기록했다.

최신 로컬 Vite 미리보기에서 목록과 편집 주소는 둘 다 HTTP 200으로 같은 HTML을 반환했다. HTML에 지정된 JavaScript와 CSS는 각각 올바른 미디어 유형으로 응답했다. Chromium의 새 탭에서 기존 프로젝트의 편집 주소로 직접 접속하고 새로고침했을 때 두 요청 모두 200이었으며 저장한 원본이 캔버스에 그려졌다. ESLint, 타입 검사, TypeScript 테스트 46개, Chromium 크기 조절 회귀 테스트 1개와 운영 빌드가 통과했다.

Vite 미리보기는 존재하지 않는 JavaScript 파일에 `Accept: */*`를 보내면 200 HTML을, `Accept: text/javascript`를 보내면 404를 반환했다. 이는 Vite 미리보기의 SPA 대체 응답 조건이다. 앞서 404를 확인한 로컬 정적 서버의 응답과 구별한다. 실제 배포 호스트에서는 편집 주소가 HTML로 연결되는지와 별개로, 없는 정적 파일의 요청이 HTML로 대체되지 않고 404로 끝나는지 확인한다.

Chromium 운영 빌드를 320×720과 390×844에서 열고 PNG에서 JPG로 전환한 뒤 품질을 바꿨다. 두 화면 모두 파일명 글자 굵기는 600이었고 출력 치수와 예상 용량은 같은 줄에 표시됐다. 문서와 설정 영역에 가로 넘침이 없었으며, 미리보기 자체는 스크롤바를 표시하지 않았다. 화면에 들어오지 않는 설정만 세로로 스크롤할 수 있었다. 이미지 저장 버튼은 화면 안에 있고 다른 요소에 가리지 않았다. 패널을 Enter로 닫은 뒤 헤더의 내보내기 버튼으로 포커스가 돌아왔다.

#### 배포 전 코드 검토와 남은 확인

이미지 속성과 내보내기는 공용 패널 제목과 React Aria 슬라이더를 사용한다. 이미지별 품질과 전체 품질은 적용 대상과 저장 시점이 달라 각 기능에서 관리한다. 이미지 출력, 카드 미리보기와 ZIP 저장은 공용 Worker 요청 함수를 사용하며 응답 형식 검사는 각 연결 모듈에서 수행한다. 패널과 Worker 조립에서 새로 합칠 같은 역할의 구현은 확인되지 않았다.

데스크톱 터치패드에서는 프로젝트를 열고 동일한 배율에서 두 손가락으로 밀었을 때 시점만 이동하는지 확인한다. 이어서 손가락을 벌리고 모아 확대율이 양쪽 방향으로 바뀌는지 본다. 같은 세션에서 마우스 휠의 확대와 축소 및 입력 장치 선택 UI가 없는 상태를 확인한다. 사용한 브라우저와 조작별 결과를 기록한다. 자동화로 전달한 휠 이벤트는 터치패드의 실제 입력을 대신하지 않는다.

## 배포 이후 확인

배포 전 필수 절차가 끝나고 배포가 진행되면 실제 주소에서 편집 주소 직접 접속과 새로고침, PNG 및 ZIP 저장을 검증한다. 그 주소를 포트폴리오 진입 링크에 연결하고 실제 링크로 캔버스가 열리는지 확인한다.

## 진행 조건

2단계 프로젝트 정렬과 생성 시각 기록, 3단계 제목 편집과 화면 조립, 7단계 불투명도와 메모 배경색의 편집, 합성 및 ZIP 복원은 검증을 마쳤다. 메모 수정에 따른 이미지별 업데이트 시각 갱신은 [백로그](requirements.md#백로그)에 남아 있다.

[12단계](#12-최신-ui-명세에-따른-화면과-조작-갱신)의 목록에서 이미지 저장과 ZIP 복원까지의 통합 결과는 [내보내기 버튼의 글자색과 파일 저장 확인](#내보내기-버튼의-글자색과-파일-저장-확인)에 기록했다. 1,200×760 데스크톱과 390×844 모바일에서 최신 목록 시안과 서비스의 필터와 정렬 메뉴를 열었다. 두 화면에서 검색 입력과 확인 버튼 좌표가 일치했다. 목록에 최신 업데이트순, 생성 날짜순과 이름순이 같은 순서로 표시됐으며, 이름 검색과 생성 날짜순을 함께 적용했다.

같은 화면 크기에서 두 편집기 시안과 서비스의 내보내기를 열었다. 기본 미리보기의 크기와 위치는 같았다. 모바일의 최신 터치 동작과 검증 항목은 [모바일 미리보기 시점과 시트 스크롤](#모바일-미리보기-시점과-시트-스크롤)에 있다. 저장 버튼 위치와 경고 및 오류 표시의 검증은 [모바일 내보내기의 JPG 품질과 저장 버튼 간격](#모바일-내보내기의-jpg-품질과-저장-버튼-간격)에 기록했다. 제목, 닫기 및 돌아가기와 각 한도 값의 검증은 [내보내기 제목과 파일 한도 상세 목록](#내보내기-제목과-파일-한도-상세-목록)에 기록했다. 데스크톱의 배율, 형식, 품질, 파일 정보와 너비 변경은 [Offcanvas의 설정 간격과 너비 조절](#offcanvas의-설정-간격과-너비-조절)에 기록했다.

[물리 터치패드 확인](#배포-전-코드-검토와-남은-확인)에서는 실제 두 손가락 이동과 핀치를 확인해야 한다. 화면 대조와 입력 검증을 마치면 [개선 화면의 사용자 검토](requirements.md#디자인-사례-조사와-개선)를 기다린다. 배포는 필수 구현과 로컬 검증 및 코드 검토를 마친 뒤 별도로 진행한다. 모바일 실기기에서의 입력과 ZIP 성능, 미저장 편집 복구, SSR 및 실사용 성능 대응은 [백로그](requirements.md#백로그)에서 관리한다.
