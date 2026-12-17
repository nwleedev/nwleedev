# 마크다운 메모 편집기, 커스텀 스크롤바와 React Aria 색상 선택 조사

VSCode 방식 마크다운 메모 편집기, 커스텀 오버레이 스크롤바, React Aria 1.22.1 공용 프리미티브(`ColorPicker`, `Checkbox`, `ToggleButtonGroup`, `Popover`)와 기기별 상세 UI 구성에 관한 기술 조사 기록이다. 이 자료는 [메모](../requirements.md#메모), [편집 조작](../requirements.md#편집-조작), [UI](../requirements.md#ui)와 [아키텍처 결정](../decisions/group-and-detached-memo-architecture.md)의 근거로 사용한다.

## 마크다운 구문 파싱과 투명 입력 미러 레이어

### 1차 자료에서 확인한 사실

- [CommonMark 0.31.2 명세 6.1절과 6.2절](https://spec.commonmark.org/0.31.2/)은 길이 $N$의 백틱 연속열이 동일한 길이 $N$의 종결 백틱 연속열을 만날 때까지 내부 기호를 일반 문자로 취급하고, 종결 쌍이 없으면 시작 연속열 전체를 리터럴로 처리하도록 규정한다. 강조 구분자(`*`, `**`)는 앞뒤 문자의 Unicode 공백과 구두점 여부로 좌우 인접(left-flanking, right-flanking)을 판정한다.
- [micromark 저장소](https://github.com/micromark/micromark)와 [markdown-it 저장소](https://github.com/markdown-it/markdown-it)의 파서 설계에 따르면 중첩되거나 종결되지 않은 강조 기호에 모호한 수량자 정규표현식을 적용하면 지수 시간 역추적(ReDoS)이 발생한다. 상태 전이 스캐너와 구분자 스택을 사용하면 입력 길이에 비례하는 $O(n)$ 선형 시간을 보장한다.
- [MDN `CompositionEvent` 문서](https://developer.mozilla.org/en-US/docs/Web/API/CompositionEvent)와 [`compositionstart` 문서](https://developer.mozilla.org/en-US/docs/Web/API/Element/compositionstart_event)에 따르면 한글 입력기(IME) 조합 중에 DOM 값을 외부에서 덮어쓰면 조합 세션이 중단된다. 기존 `features/edit-project/model/memo-input.ts`는 조합 중 Yjs 원격 병합을 지연 큐에 보관하고 `compositionend`에서 `Y.RelativePosition`으로 커서를 복원하는 가드를 이미 보유하고 있다.
- [MDN `font-synthesis-weight` 문서](https://developer.mozilla.org/en-US/docs/Web/CSS/font-synthesis-weight)에 따르면 Bold 글리프가 없는 글꼴에서 브라우저가 합성 굵기를 생성하면 글자 폭이 넓어진다. [하이라이트 줄 배치 조사](../../better-terms-showcase-6e2/references/highlight-layout.md)에서도 `inline-block` 요소가 여러 줄을 감쌀 때 줄 배치가 어긋나는 원인이 확인되었다.
- [MDN `Element.scrollTop` 문서](https://developer.mozilla.org/en-US/docs/Web/API/Element/scrollTop)와 [`Element.setPointerCapture()` 문서](https://developer.mozilla.org/en-US/docs/Web/API/Element/setPointerCapture)는 서브픽셀 스크롤 동기화와 썸 외부 포인터 드래그 유지의 표준 동작을 정의한다.

### 프로젝트에 적용할 단일 패턴

- **선형 $O(n)$ 마크다운 토크나이저 (`features/edit-project/model/memo-markdown.ts`).** 줄 단위 블록 스캔(`#` 1~6개와 공백은 글자 크기 고정 굵기 강조, `>` 인용, 목록 마커)과 줄 내부 단일 패스 스캔을 결합한다. 백슬래시 이스케이프와 동일 길이 백틱 코드 스팬을 최우선으로 소비하며 백틱 기호 자체를 코드 스타일 범위에 포함한다. `**` 굵은 글씨는 CJK와 한글 조사 인접(`**강조**와`)을 허용하는 구분자 스택으로 매칭하고, `**` 기호 자체를 스타일 범위에 포함하며 `font-style: normal`로 고정한다. 종결되지 않은 구분자는 일반 텍스트로 남겨 역추적을 원천 차단한다.
- **동일 메트릭 미러 레이어 (`features/edit-project/ui/memo-field.tsx`).** 투명 `<textarea>`(`caret-color` 유지)와 미러 레이어(`aria-hidden="true"`, `pointer-events: none`)에 동일한 `font-family`(시스템 산세리프), `font-size`(`12px`~`48px`), `line-height: 1`, `padding`, `white-space: pre-wrap`과 `overflow-wrap: break-word`를 적용한다. 미러 내부 토큰은 모두 `display: inline` `<span>`으로만 구성하고 수평 `padding`, `margin`, 별도 `font-family`와 `font-size`를 금지해 캐럿 밀림을 방지한다. 굵은 글씨의 자폭 팽창 여부는 `font-synthesis-weight: none`과 브라우저에서 직접 측정한 커서 좌표 비교로 검증한다.
- **IME 조합 가드 유지.** 미러 레이어는 조합 중인 미완성 한글(`input.value`)을 즉시 반영해 화면 글자와 커서를 일치시키고, Yjs 반영과 원격 병합은 기존 `bindMemoInput`의 조합 가드를 그대로 사용한다.
- **관찰 기반 커스텀 오버레이 스크롤바 (`shared/ui/overlay-scroll-area.tsx`).** 네이티브 스크롤바를 숨기고(`scrollbar-width: none`) `ResizeObserver` 구독(`unsubscribe()` 패턴)과 `scroll` 이벤트로 오버플로우가 있을 때만 오버레이 트랙과 썸을 표시해 가로 폭 변화를 차단한다. 썸 드래그는 `setPointerCapture`로 처리하고 상위 캔버스는 `event.target`으로 스크롤바 영역을 구별해 `preventDefault`와 `stopPropagation` 없이 충돌을 방지한다.

## React Aria 1.22.1 공용 프리미티브와 ColorPicker 설계

### 1차 자료에서 확인한 사실

- [React Aria ColorPicker 문서](https://react-aria.adobe.com/ColorPicker), [ColorArea 문서](https://react-aria.adobe.com/ColorArea), [ColorSlider 문서](https://react-aria.adobe.com/ColorSlider), [ColorField 문서](https://react-aria.adobe.com/ColorField)와 [ColorSwatchPicker 문서](https://react-aria.adobe.com/ColorSwatchPicker)는 `parseColor`로 제어하는 `ColorPicker` 아래에 HSB 채도 및 명도 `ColorArea`, HSB 색상환 `ColorSlider`, `channel`을 생략한 HEX `ColorField`와 추천 견본 `ColorSwatchPicker`를 조합하는 구조를 표준으로 안내한다.
- [React Aria Checkbox 문서](https://react-aria.adobe.com/Checkbox), [ToggleButtonGroup 문서](https://react-aria.adobe.com/ToggleButtonGroup)와 [Popover 문서](https://react-aria.adobe.com/Popover)는 키보드 탐색, 포커스 관리, `[data-selected]`와 `[data-focus-visible]` 상태를 내장한다.
- [W3C WAI-ARIA APG Dialog Modal 패턴](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/)과 [Checkbox 패턴](https://www.w3.org/WAI/ARIA/apg/patterns/checkbox/)은 모달과 서브뷰 해제 시 원래 실행 버튼으로 포커스를 복귀시키는 규칙과 Space 토글 동작을 규정한다.

### 프로젝트에 적용할 공용 UI와 색상 세션 패턴

- **도메인 독립 공용 프리미티브 (`shared/ui`).** `Checkbox`, `ToggleButtonGroup`, `Popover`(`observeSheetViewportRef` 내장), `ColorPicker`(`ColorArea` + `ColorSlider` + `ColorField` + `ColorSwatchPicker`), `OverlayScrollArea`를 `shared/ui`에 배치하고 모든 Props 타입을 `컴포넌트명 + Props` 규칙으로 정의한다.
- **드래그 프리뷰와 종료 저장 분리.** `ColorArea`와 `ColorSlider`의 `onChange`는 낙관적 미리보기(`draftColor`)만 갱신하고 `onChangeEnd`와 `ColorField` 확정에서만 IndexedDB 저장을 실행해 드래그 중 과도한 저장 쓰기를 방지한다. 메모 배경색, 이미지 테두리색과 그룹 테두리색이 동일한 최신성 토큰 기반 편집 훅(`useColorEdit`)을 공유한다.
- **데스크톱 팝오버와 모바일 시트 서브뷰 통합.** 데스크톱은 `Popover`로, 모바일은 `MobileSheet` 내부 서브뷰로 동일한 `ColorPicker` 콘텐츠를 배치한다. 색상 선택 UI가 표시된 동안 트리거 항목의 기본 배경색, 색상 견본과 HEX 표기를 유지하고, 해제 또는 뒤로가기 완료 후 원래 트리거 버튼으로 포커스를 복귀시킨다.
- **다크 프로스티드 토큰과 기기별 조작 크기.** `temps/canvas-ui/html/tokens.css`의 다크 프로스티드 글래스 표면, 하단 선 전용 투명 입력 필드, 외곽선 없는 색상 코드 트리거, 흰색 `13.5px` 섹션 제목(`라벨`, `크기`, `테두리`, `품질`, `객체 삭제`)과 `12px` 보조 캡션, 데스크톱 `28px`~`32px` 버튼과 모바일 `44×44px` 터치 버튼 기준을 `shared/styles/index.css`에 통합한다.

## 한계와 후속 확인

시스템 산세리프 글꼴은 운영체제(macOS, Windows, iOS, Android)마다 굵은 글씨의 자폭 차이가 다르므로, 브라우저 컴포넌트 테스트에서 `# ` 제목과 `**굵은 글씨**` 줄 끝의 실제 커서 위치와 미러 문자 위치 차이를 측정해 보정 방식이 유효한지 확인한다.
