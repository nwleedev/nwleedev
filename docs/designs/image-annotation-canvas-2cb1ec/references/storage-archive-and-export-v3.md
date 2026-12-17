# IndexedDB v5, ZIP v3, 복합 내보내기와 정적 검사 조사

IndexedDB v4에서 v5로의 스키마 마이그레이션, ZIP v3 하위 호환, 메모를 제외한 통합 이미지 내보내기와 썸네일 분리, 그리고 ESLint Flat Config 정적 차단과 `getBoundingClientRect` 대체에 관한 기술 조사 기록이다. 이 자료는 [로컬 프로젝트 관리](../requirements.md#로컬-프로젝트-관리), [편집용 파일로 저장](../requirements.md#편집용-파일로-저장), [이미지 파일로 저장](../requirements.md#이미지-파일로-저장), [코드 구조](../requirements.md#코드-구조)와 [아키텍처 결정](../decisions/group-and-detached-memo-architecture.md)의 근거로 사용한다.

## IndexedDB v4에서 v5로의 마이그레이션과 다중 탭 수렴

### 1차 자료와 코드베이스 실사 결과

- [W3C IndexedDB 3 규격](https://w3c.github.io/IndexedDB/)과 [idb 8 저장소](https://github.com/jakearchibald/idb)에 따르면 `createObjectStore`와 `deleteIndex`는 `versionchange` 업그레이드 트랜잭션 안에서만 실행할 수 있으며, `upgrade` 콜백 내부에서는 전달받은 `transaction`만 사용해야 하고 비-IDB 비동기 대기를 수행하면 `TransactionInactiveError`가 발생한다.
- [Yjs Document Updates 문서](https://docs.yjs.dev/api/document-updates)와 [Y.Text 문서](https://docs.yjs.dev/api/shared-types/y.text)에 따르면 `Y.applyUpdate`는 교환법칙, 결합법칙과 멱등성을 만족해 중복되거나 늦게 도착한 변경분도 동일 텍스트로 수렴한다.
- 코드베이스 실사(`apps/canvas/src/app/composition/storage/projects.ts`, `placement-storage.ts`, `document.ts`)에서 세 가지 주의 지점을 확인했다.
  - 기존 `addImage`가 이미지 추가마다 `{ hidden: true }` 부착 메모를 자동 생성했으므로 v4에서 v5로 변환할 때 모든 레거시 메모를 일괄 단독 메모로 승격하면 기존 프로젝트마다 빈 메모 상자가 대량 생성된다. 따라서 본문 업데이트(`memoUpdates`)가 없고 `hidden === true`인 레거시 메모는 정리하고, 본문이 있거나 표시 중이던 메모만 `attachedMemoRect`로 좌표를 계산해 단독 메모로 변환해야 한다.
  - 기존 `projects.ts`의 타임스탬프 변환 오류 분기는 `transaction.abort()`만 호출하고 예외를 다시 던지지 않는다. v5 업그레이드에서는 실패 시 예외를 재전파해 스키마 변경과 데이터 백필 전체를 원자적으로 롤백해야 한다.
  - 기존 `deleteDocument`와 `readDocument`가 `placements` 순회를 통해 `memos`에 접근하므로, 분리 메모와 `groups` 스토어는 `projectId` 인덱스로 직접 조회하고 삭제해야 고아 레코드 누수를 막을 수 있다.

### 통합 저장소 스키마와 커밋 패턴

- **v5 Object Store 구성.** `projects`, `assets`, `placements`(신규 필드 `registrationOrder`, `label?`, `border?`, `groupId?`), 신규 `groups`(키 `id`, 인덱스 `projectOrder: ["projectId", "zIndex"]`), `memos`(기존 unique `placement` 인덱스 제거, 신규 `projectOrder: ["projectId", "zIndex"]` 인덱스 추가, 필드 `projectId`, `x`, `y`, `zIndex`, `width`, `height`, `fontSize?`, `backgroundColor?`), `memoUpdates`(기존 `["memoId", "updateId"]` 유지)로 구성한다.
- **단일 `commitEdit` 트랜잭션 패턴.** `commit-edit.ts`의 스토어 목록에 `"groups"`를 추가하고 모든 배치, 그룹과 메모 편집을 단일 `readwrite` 트랜잭션 안에서 최신 레코드 재조회 후 수정 방식으로 직렬화한다. 커밋 완료 성공 시에만 `project.revision`을 1 증가시키고 `BroadcastChannel`로 `{ projectId, revision }`만 전파한다.

## ZIP v3 호환과 메모 제외 복합 내보내기

### 1차 자료에서 확인한 사실

- [zip.js 공식 문서](https://gildas-lormeau.github.io/zip.js/) 기준 ZIP 항목 추출과 크기 합계 검사는 기존 32 MiB, 원본 10장, 총 20,736,000픽셀 한도 검증 흐름을 유지할 수 있다.
- [WHATWG HTML Canvas 명세](https://html.spec.whatwg.org/multipage/canvas.html)에 따르면 `globalAlpha`는 `drawImage`와 `strokeRect`에 공통 적용된다. 또한 Canvas 2D와 [W3C SVG 2 Shapes 명세](https://svgwg.org/svg2-draft/shapes.html#RectElement) 모두 선을 경로 중심선 기준으로 양쪽 절반씩 분배하며, SVG `<rect>`의 `width` 또는 `height`가 0 이하이면 도형이 렌더링되지 않는다.

### ZIP v3와 내보내기 분리 규칙

- **ZIP 매니페스트 v3 및 v1/v2 복원.** 저장은 `version: 3`으로 기록하고 불러오기는 `1`, `2`, `3`을 모두 지원한다. v1과 v2 매니페스트를 불러올 때는 `groups`를 빈 배열로 초기화하고, `registrationOrder`를 `zIndex` 오름차순으로 부여하며, 레거시 부착 메모 중 표시 상태이거나 본문이 있는 메모만 `attachedMemoRect` 기준 단독 메모로 복원한다.
- **복합 이미지 내보내기(PNG, SVG, JPG)와 썸네일 분리.**
  - 통합 이미지 내보내기는 메모를 제외하고 이미지, 이미지 바깥 뱃지, 이미지 안쪽 테두리(자르기 반영), 그룹 바깥 테두리와 그룹 뱃지를 통합 겹침 순서대로 렌더링하며 상하좌우 32px 여백을 적용한다.
  - `exportContentKey`에서 `memos`와 `memoBodies` 의존성을 제거해 메모 편집이 데스크톱 사용자 지정 내보내기 범위와 배율을 초기화하지 않도록 하고, 기존 메모 잘림 경고(`hasClippedMemo`)를 제거한다.
  - 프로젝트 목록 카드 미리보기와 ZIP 불러오기 미리보기(`thumbnailRequest`, `thumbnailContentKey`)는 단독 메모를 포함한 통합 겹침 순서로 렌더링해 [편집 조작](../requirements.md#편집-조작)의 메모 서체 기준을 유지한다.
- **정합성 방어 규칙.** 이미지 불투명도(`globalAlpha`)가 안쪽 테두리를 흐리게 하지 않도록 이미지 그리기 `save()`/`restore()` 블록 바깥에서 테두리를 그린다. 자르기나 축소로 이미지 치수가 테두리 굵기 이하가 되면 음수 `<rect>` 대신 채우기 사각형으로 분기한다. 뱃지 너비 계산은 메인 스레드(`requestBounds`)와 워커(`OffscreenCanvas`)가 동일 순수 함수와 `system-ui, sans-serif` 측정 기준을 공유하고, SVG `<text>` 직렬화 시 사용자 입력 라벨의 XML 제어 문자 정제와 이스케이프를 적용한다. 데스크톱 출력 범위 바깥의 뱃지와 테두리는 SVG 생성 자체를 생략하거나 `<clipPath>`로 잘라 범위 밖 렌더링을 차단한다.

## ESLint Flat Config 정적 차단과 `getBoundingClientRect` 전수 대체

### 1차 자료와 코드베이스 실사 결과

- [ESLint Flat Config 문서](https://eslint.org/docs/latest/use/configure/configuration-files)와 [`no-restricted-syntax` 문서](https://eslint.org/docs/latest/rules/no-restricted-syntax)에 따르면 설정 배열의 순서와 파일 스코프 블록으로 주석(`eslint-disable`) 없이 특정 파일 예외를 선언할 수 있다. 선택적 체이닝과 메서드 참조 우회를 함께 막으려면 `CallExpression`, `OptionalCallExpression`과 `MemberExpression[property.name="getBoundingClientRect"]`를 조합한다.
- [MDN `IntersectionObserver` 문서](https://developer.mozilla.org/en-US/docs/Web/API/IntersectionObserver)와 [`ResizeObserver` 문서](https://developer.mozilla.org/en-US/docs/Web/API/ResizeObserver)는 동기 레이아웃 Reflow 없이 요소 크기와 뷰포트 경계(`entry.boundingClientRect`, `entry.rootBounds`)를 비동기로 관찰하는 방식을 정의한다.
- 코드베이스 전수 실사에서 기존에 파악된 위치 외 추가 위반 지점을 모두 식별했다.
  - `preventDefault` 호출 3곳: `widgets/editor-canvas/model/use-viewport.ts:228`, `features/export-image/ui/use-range-preview.ts:71`, `shared/input/index.ts:38, 43`(Safari `gesturestart`/`gesturechange`). 세 곳 모두 브라우저 전체 페이지 확대 방지 목적이므로 `src/shared/input/wheel-zoom.ts` 단일 파일로 통합한다.
  - `getBoundingClientRect` 호출 6개 파일: `widgets/editor-canvas/ui/canvas-stage.tsx`, `features/export-image/ui/export-scroll.tsx`, `features/edit-project/ui/memo-caret.ts`, `shared/input/track-bounds.ts`, `shared/ui/toast.tsx`, `shared/ui/mobile-sheet.tsx`. 전역 ESLint 오류 규칙을 활성화하려면 6개 파일 모두 Observer 기반 측정으로 전환해야 한다.

### 교체 시 주의 사항

- `memo-caret.ts`의 `Range` 객체는 `Element`가 아니므로 커서 위치에 폭 0의 마커 `<span>`을 배치하고 `IntersectionObserver`로 `entry.boundingClientRect.left`를 비동기 관찰하는 구조로 전환한다.
- `mobile-sheet.tsx`, `toast.tsx`와 `track-bounds.ts`는 시트 드래그 높이, 토스트 스와이프 폭과 포커스 가시 영역 스크롤에 경계값을 사용하므로 `ResizeObserver`와 `IntersectionObserver` 캐시 경계 전환 뒤 모바일 시트 스와이프, 토스트 50%/80% 이동 제한과 가상 키보드 커서 표시 테스트를 반드시 재검증한다.

## 한계와 후속 확인

구버전 JS 번들(v4)이 열린 탭이 v5 업그레이드 뒤 `database()`를 재호출할 때 발생하는 `VersionError` 복구 안내와, 모바일 실기기 Safari에서 `gesturestart`/`gesturechange` 통합 모듈의 동작은 브라우저 통합 테스트와 실기기 확인 항목으로 유지한다.
