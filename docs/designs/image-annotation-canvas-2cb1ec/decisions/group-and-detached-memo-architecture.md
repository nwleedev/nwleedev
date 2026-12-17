# 이미지 그룹, 분리 메모와 캔버스 엔진 아키텍처 결정

이미지 그룹, 분리된 마크다운 메모, 뱃지, 테두리와 다중 선택을 도입하기 위해 여섯 가지 구현 방향을 확정한다. 이 결정은 [이미지 배치](../requirements.md#이미지-배치), [이미지 그룹](../requirements.md#이미지-그룹), [메모](../requirements.md#메모), [코드 구조](../requirements.md#코드-구조)와 [UI](../requirements.md#ui)의 요구사항을 충족하면서 파편화된 설계 패턴을 방지하기 위한 기준이다.

## 1. 마크다운 메모 편집기 구현 방식

### 검토한 대안

- **자체 선형 마크다운 스캐너와 투명 입력 미러 레이어.** 외부 에디터 패키지를 추가하지 않고 기존 Yjs `Y.Text` 조합 가드와 한글 입력기 동작을 그대로 활용한다. 굵은 글꼴의 자폭 변화와 스크롤 동기화를 직접 검증해야 한다.
- **CodeMirror 6 최소 조합.** Lezer 마크다운 파서와 `y-codemirror.next`를 즉시 사용할 수 있으나 약 55~75 KB(gzip)의 의존성이 추가되고 캔버스 확대 축소 변환과 모바일 가상 키보드 보정에서 별도 조정이 필요하다.
- **`contenteditable`과 CSS Custom Highlight API.** `<textarea>` 내부 범위 지정이 Safari와 Firefox에서 지원되지 않으며 브라우저별 개행과 입력기 편차가 크다.

### 확정된 결정과 근거

현재 단계에서는 모든 마크다운 문법을 지원하지 않으므로 자체 구현 방식을 채택한다. 정규표현식 기반 파서의 역추적 지연과 한글 조사 인접 강조 오류를 방지하기 위해 [마크다운 메모와 색상 선택 조사](../references/markdown-memo-and-color-picker.md)에서 확인한 선형 스캐너, CommonMark 0.31.2 구분자 스택, 동일 메트릭 `<span>` 미러 레이어와 커스텀 오버레이 스크롤바 패턴을 적용한다.

### 예상 영향과 재검토 조건

`features/edit-project/model/memo-markdown.ts`에 DOM 비의존 토크나이저를 배치하고 단위 TDD로 검증한다. 향후 코드 블록 문법 강조, 표 편집이나 중첩 블록 인용처럼 전체 CommonMark 편집 기능이 요구되면 CodeMirror 6 전환을 재검토한다.

## 2. 테두리 굵기와 뱃지의 캔버스 배율 기준

### 검토한 대안

- **월드 좌표 픽셀 기준과 극소 축소 시 물리 1px 하한 보정.** 100% 배율 편집 화면과 통합 이미지 내보내기 결과의 테두리 및 뱃지 비율이 일치한다. 극소 축소 시 선이 사라지지 않도록 화면 표시 굵기에만 물리 1px 하한을 적용한다.
- **화면 픽셀 고정.** 어떤 배율에서도 동일한 화면 두께로 표시되나 배율에 따라 내보내기 결과와 비율이 크게 달라지고 축소 시 테두리와 뱃지가 이미지를 과도하게 가린다.

### 확정된 결정과 근거

이미지 안쪽 테두리(`1px`~`10px`), 그룹 바깥쪽 테두리(`1px`~`10px`)와 바깥쪽 뱃지는 월드 좌표 픽셀 기준으로 배치한다. 편집 화면에서 극도로 축소할 때만 물리 1px 하한 보정을 적용하고, 통합 이미지 내보내기(PNG, SVG, JPG)는 순수 월드 픽셀 굵기를 그대로 반영한다. 빨간색 선택선과 8개 조절점만 화면 픽셀 고정을 유지한다. 상세 기하 수식과 보정 기준은 [캔버스 상호작용과 그룹 설계 조사](../references/canvas-interaction-and-groups.md)에 기록한다.

### 예상 영향과 재검토 조건

`entities/project`의 단일 기하 모듈이 편집 캔버스와 내보내기 워커에 동일한 테두리와 뱃지 사각형을 제공한다. 실기기 고해상도 화면에서 극소 축소 시 가독성 문제가 확인되면 하한 보정 계수를 재조정한다.

## 3. 이미지 뱃지 등록 순번 저장 방식

### 검토한 대안

- **별도 `registrationOrder` 필드 분리 저장.** 겹침 순서(`zIndex`) 변경이나 그룹 생성으로 인해 이미지 등록 순번이 의도치 않게 바뀌지 않는다.
- **기존 `zIndex` 오름차순 겸용.** 스키마 필드가 늘지 않으나 겹침 순서 조정 시 라벨 없는 이미지 번호가 함께 변동한다.

### 확정된 결정과 근거

`Placement`에 별도의 `registrationOrder` 필드를 도입해 겹침 순서와 등록 순번의 책임을 분리한다. 중간 이미지를 삭제하면 남은 배치의 `registrationOrder`를 1부터 연속 정수로 재정렬한다. 기존 IndexedDB v4와 ZIP v1 및 v2 데이터는 기존 `zIndex` 오름차순으로 초기 순번을 부여한다.

### 예상 영향과 재검토 조건

IndexedDB v5와 ZIP v3 매니페스트에 `registrationOrder`를 포함한다. 사용자가 수동으로 순번 자체를 재지정하는 기능이 요구되면 순번 정책을 재검토한다.

## 4. 이미지 그룹 구조와 그룹 크기 조절 규칙

### 검토한 대안

- **1단계 평면 그룹.** 통합 겹침 순서, 외곽 테두리, 뱃지 영역과 수평 및 수직 정렬 계산이 단일 수준으로 확정된다.
- **다단계 중첩 그룹.** 계층 분류는 가능하나 중첩 테두리와 재귀 배치 규칙이 복잡해진다.
- **멤버 0개 자동 제거 및 1개 유지 대 1개 이하 즉시 해체.** 1개 유지 정책은 멤버 이미지 한 장을 교체하거나 삭제할 때 사용자가 지정한 그룹 라벨과 그룹 테두리를 보존한다.
- **그룹 외곽 드래그 크기 조절 시 소속 이미지 동시 크기 변경.** 수평 및 수직 배치 기능과 별개로 그룹 전체 외곽을 드래그해 소속 이미지의 크기와 상대 위치를 함께 조절한다.

### 확정된 결정과 근거

중첩 그룹은 현재 단계에서 도입하지 않고 1단계 평면 그룹으로 구성한다. 그룹 소속 이미지가 0개가 되면 그룹을 자동 제거하고 1개가 남으면 그룹을 유지한다. 그룹 외곽 조절점을 드래그해 크기를 조절하면 소속 이미지의 위치와 크기도 함께 변경되며, 이 조작은 수평 또는 수직 자동 재배치를 유발하지 않는다. 누적 오차와 테두리 왜곡을 방지하기 위해 [캔버스 상호작용과 그룹 설계 조사](../references/canvas-interaction-and-groups.md)의 불변 스냅샷 분해 변환을 적용한다.

### 예상 영향과 재검토 조건

`entities/project`에 그룹 경계, 수평 및 수직 정렬, 스냅샷 기반 비례 크기 조절 함수를 추가하고 단위 TDD로 최소 치수(`1px`) 전역 클램프와 자르기(`crop`) 보존을 검증한다. 향후 중첩 그룹 요구사항이 추가되면 그룹 스키마에 `parentGroupId` 도입을 별도로 검토한다.

## 5. 이벤트 전파 제어와 동기 Reflow 차단의 ESLint 규칙화

### 검토한 대안

- **ESLint Flat Config 스코프 분리와 단일 브라우저 줌 모듈 격리.** `src/**/*.{ts,tsx}` 전체에서 `stopPropagation`, `getBoundingClientRect`와 `preventDefault`를 `no-restricted-syntax` 오류로 차단하고, 브라우저 전체 페이지 확대를 방지하는 `src/shared/input/wheel-zoom.ts` 한 파일에서만 `preventDefault`를 허용한다. 소스 코드에 `eslint-disable` 주석을 남기지 않는다.
- **`preventDefault` 전면 무예외 금지.** 데스크톱 `Ctrl+Wheel`과 Safari 핀치 제스처 시 캔버스 배율 대신 브라우저 페이지 전체가 확대되는 결함이 발생한다.

### 확정된 결정과 근거

주석 기반 예외 대신 ESLint Flat Config 스코프 분리 방식을 채택한다. 기존 `use-viewport.ts`, `use-range-preview.ts`와 `shared/input/index.ts`에 분산된 브라우저 줌 방지 코드를 `src/shared/input/wheel-zoom.ts`로 통합하고, `src/widgets`, `src/features`, `src/shared`에 남아 있는 6개 파일의 `getBoundingClientRect` 호출을 `IntersectionObserver`와 `ResizeObserver` 기반 비동기 관찰로 교체한 뒤 전역 ESLint 규칙을 활성화한다. 상세 실사 위치는 [저장소, 아카이브, 내보내기와 정적 검사 조사](../references/storage-archive-and-export-v3.md)에 기록한다.

### 예상 영향과 재검토 조건

모든 신규 코드에서 `stopPropagation`, `getBoundingClientRect`와 임의 `preventDefault` 유입을 정적 단계에서 즉시 차단한다. 향후 표준 CSS만으로 데스크톱 `Ctrl+Wheel`과 Safari 핀치의 브라우저 확대를 차단할 수 있게 되면 `wheel-zoom.ts` 예외 블록을 제거한다.

## 6. 명령형 카메라 저장소, 3계층 Konva 레이어와 통합 상태 머신

### 검토한 대안

- **명령형 카메라 저장소, 3계층 역할 분리 레이어와 계층형 상태 머신.** 팬과 줌 중 React 트리 전체 재렌더링을 제거하고 줌 배율 `<output>` 문구만 `useSyncExternalStore`로 선택 구독한다. 드래그와 리사이즈 대상을 전용 레이어로 승격하고, 모든 제스처를 단일 상태 머신과 불변 스냅샷으로 관리한다.
- **기존 React 상태 기반 `useViewport`와 `scene-layers.ts` 확장.** 변경 폭은 작으나 팬과 줌마다 `CanvasStage`가 재렌더링되고 단일 분할 인덱스 기반 레이어 구조가 다중 선택 및 그룹 통합 겹침 순서와 충돌한다.

### 확정된 결정과 근거

명령형 카메라 저장소, 3계층 역할 분리 Konva 레이어(`contentLayer`, `interactionLayer`, `overlayLayer`)와 단일 계층형 상태 머신을 채택한다. 카메라 이동 시 Konva 레이어와 DOM 오버레이(이미지 트레이, 인라인 메모)의 변환을 동일한 `requestAnimationFrame` 프레임에서 갱신해 1프레임 지연 어긋남을 방지한다. 기존 8×8 픽셀 샘플링 명암비 대비 보정선 모듈 6개는 제거한다.

### 예상 영향과 재검토 조건

`widgets/editor-canvas`의 `use-viewport.ts`와 `scene-layers.ts`를 `camera-store.ts`, `interaction-machine.ts`, `scene-snapshot.ts`와 `hit-test.ts`로 재구성한다. 1,920×1,080 이미지 10장과 메모 기준 조작 중 React 재렌더링 횟수와 프레임 간격을 브라우저에서 검증하며, 추가 병목이 확인되면 [성능 개선 백로그](../requirements.md#백로그)에 따라 재평가한다.
