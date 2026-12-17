# 캔버스 상호작용, 그룹 기하와 렌더링 아키텍처 조사

다중 선택, 상용 드래그 앤 드랍 예외 상황, 복사 붙여넣기 배치와 도착 식별, 그룹 비례 크기 조절, 통합 겹침 순서, 월드 좌표 테두리와 3계층 Konva 렌더링에 관한 기술 조사 기록이다. 이 자료는 [이미지 배치](../requirements.md#이미지-배치), [이미지 그룹](../requirements.md#이미지-그룹), [코드 구조](../requirements.md#코드-구조)와 [아키텍처 결정](../decisions/group-and-detached-memo-architecture.md)의 근거로 사용한다.

## 상용 드래그 앤 드랍과 다중 선택 경계 사례

### 1차 자료에서 확인한 사실

- [W3C Pointer Events Level 3](https://www.w3.org/TR/pointerevents3/)은 `setPointerCapture(pointerId)`가 포인터가 요소 바깥으로 이동해도 후속 `pointermove`, `pointerup`과 `pointercancel`을 캡처 대상 요소로 전달한다고 규정한다. 터치 입력은 `pointerdown` 시 암시적 캡처가 시작되며 `lostpointercapture`는 비정상 상실뿐 아니라 정상 `pointerup`과 `pointercancel` 직후에도 연달아 발생한다.
- [tldraw Editor 구조 문서](https://github.com/tldraw/tldraw/blob/main/apps/docs/content/sdk-features/editor.mdx)와 [tldraw Tools 문서](https://github.com/tldraw/tldraw/blob/main/apps/docs/content/sdk-features/tools.mdx)는 `idle`에서 `pointing`, `brushing`(마키 선택), `translating`, `resizing`으로 전이하는 계층형 상태 머신(`StateNode`)으로 상호작용을 관리한다. [tldraw History 문서](https://github.com/tldraw/tldraw/blob/main/apps/docs/content/sdk-features/history.mdx)는 중단이나 취소 시 초기 기준점으로 원자적 복원하는 구조를 설명한다.
- [Excalidraw 유틸리티 문서](https://github.com/excalidraw/excalidraw/blob/master/dev-docs/docs/@excalidraw/excalidraw/api/utils/utils-intro.md)는 마키 영역과 일부라도 겹치는 요소를 AABB 교차(`overlap`)로 판정한다.
- [Konva 성능 지침](https://github.com/konvajs/site/blob/master/content/docs/performance/All_Performance_Tips.mdx)은 비대화형 오버레이 레이어에 `layer.listening(false)`를 적용해 히트 감지 비용을 제거하고, 다수 객체 드래그 시 전용 레이어 승격으로 배경 재그리기를 격리하도록 권장한다.

### 프로젝트에 적용할 통합 상태 머신과 예외 처리 규칙

기존 `use-viewport.ts`의 개별 불리언 플래그(`cancelled`, `suspended`)와 Konva 노드별 `draggable` 분산 제어를 제거하고 단일 판별 유니온 상태 머신(`idle`, `pointing`, `panning`, `marquee`, `moving`, `resizing`, `cropping`, `pinching`)과 불변 `SceneSnapshot`으로 통합한다.

- **데스크톱 마키 교차 선택.** 빈 캔버스에서 주 버튼으로 `pointerdown` 후 화면 기준 `dragSlop`(4~6px)을 초과하면 `marquee`로 전이한다. 역방향 드래그 좌표를 정규화한 뒤 월드 좌표 AABB 교차 판정으로 일부라도 겹치는 이미지, 그룹과 단독 메모를 모두 선택한다. 보조키(`Cmd` 또는 `Shift`) 조합 마키에서는 `pointing` 진입 시점의 기존 선택 스냅샷을 보존해 드래그 왕복 중 선택이 유실되지 않도록 한다.
- **macOS `Cmd+Click`.** `event.metaKey`와 주 버튼 클릭이 `dragSlop` 이내에 종료되면 대상의 선택 상태를 토글한다. 토글 직후 `dragSlop` 이상 이동하면 갱신된 선택 집합으로 `moving`에 진입한다.
- **모바일 롱프레스 다중 선택.** 터치 포인터 1개가 객체 위에서 `pointerdown`할 때 단일 타이머(`450ms`)를 시작한다. 만료 전 터치 이동 허용치(`8px`)를 넘으면 타이머를 취소하고 이미 선택된 대상은 `moving`, 미선택 대상은 `panning`으로 전이한다. 타이머 만료 시 `touchMultiSelect` 하위 모드를 활성화하고 해당 객체를 선택 집합에 추가하며 직후 `pointerup`에서 즉시 해제되지 않도록 차단한다. 다중 선택 중에는 텍스트 라벨 없이 `44×44px` 최소 아이콘 종료 버튼만 표시한다.
- **두 손가락 핀치 인터럽트.** 활성 포인터가 2개에 도달하면 진행 중이던 `pointing`, `panning`, `marquee`, `moving`, `resizing`, `cropping`에 `interrupt("pinch")`를 전달해 롱프레스 타이머를 취소하고 `SceneSnapshot`으로 위치, 크기와 자르기 상태를 즉시 복원한다. 핀치 종료 후 모든 손가락이 떨어질 때까지(`activePointers.size === 0`) 잔여 한 손가락 이동이나 탭 오동작을 잠근다.
- **비정상 종료와 외부 릴리스.** `pointerup` 직후 뒤따르는 `lostpointercapture`는 `activePointers.has(pointerId)` 검사로 정상 종료와 구별한다. `pointercancel`, 창 `blur`, `visibilitychange(hidden)`와 `Escape`는 모두 단일 `cancelAll()` 경로에서 `SceneSnapshot` 원복, 포인터 맵 초기화와 `idle` 복귀를 수행한다.

## 복사 붙여넣기 배치와 도착 식별

### 1차 자료에서 확인한 사실

- [tldraw Clipboard 문서](https://tldraw.dev/sdk-features/clipboard)는 복사 원본이 현재 뷰포트 안에 보이면 원래 위치를 기준으로 붙여넣고, 화면 밖에 있으면 뷰포트 가시 영역 중앙에 배치하며 원본 에셋 식별자를 재사용하고 객체 식별자만 새로 발급하는 방식을 설명한다.
- [Excalidraw 클립보드 액션 소스](https://github.com/excalidraw/excalidraw/blob/master/packages/excalidraw/actions/actionClipboard.tsx)와 [좌표 변환 유틸리티](https://github.com/excalidraw/excalidraw/blob/master/packages/common/src/utils.ts)는 현재 뷰포트 변환에서 가시 월드 사각형을 역산해 붙여넣기 기준점을 구한다.

### 적용 규칙

- **세션 인메모리 클립보드.** 현재 요구사항이 캔버스 내 객체 복사에 한정되므로 권한 요청 없이 모바일 터치 붙여넣기 UI 표시 여부를 즉시 판별할 수 있는 편집 세션 인메모리 클립보드(`entries`, `sourceBounds`, `pasteCount`)를 사용한다.
- **계단식과 중앙 배치.** 현재 카메라와 스테이지 크기에서 산출한 `viewportWorldRect`와 `sourceBounds`가 1px 이상 교차하면 `sourceBounds` 기준으로 반복 붙여넣기마다 배율 보정 계단식 오프셋(`round(24 / scale)`)을 누적한다. 연속 붙여넣기 결과가 뷰포트를 벗어나면 뷰포트 중앙 기준으로 순환한다. `sourceBounds`가 뷰포트 밖에 있으면 첫 붙여넣기는 뷰포트 중앙에 배치하고 반복 붙여넣기부터 계단식 오프셋을 적용한다.
- **라벨과 순번 유지.** 붙여넣은 이미지는 원본 `label`을 접미사 없이 그대로 유지하고 새 `registrationOrder`를 부여한다. 그룹 복사 시 그룹 `label`, 배치 방식, 테두리와 복제된 소속 이미지를 함께 생성한다. 단독 메모는 본문과 서식 설정을 복제한 새 `Y.Text`로 생성한다.
- **터치 UI와 도착 식별.** 클립보드에 항목이 있을 때 모바일 하단 도구에 `44×44px` 이상 `붙여넣기` 아이콘 버튼을 표시한다. 붙여넣기 직후 새 객체 집합으로 선택을 전환하고 `overlayLayer`(`listening={false}`)에서 `300ms` 동안 1회 감쇠하는 외곽 강조 링을 표시한다. `prefers-reduced-motion: reduce`에서는 확장 모션 없이 정적 강조 링만 `300ms` 표시한 뒤 제거한다.

## 월드 좌표 테두리, 그룹 비례 크기 조절과 통합 겹침 순서

### 테두리 정렬과 극소 축소 보정

Canvas 2D와 Konva `Rect`는 스트로크를 경로 중심선 기준으로 안쪽 절반, 바깥쪽 절반씩 분배한다. [Konva Node API 문서](https://github.com/konvajs/site/blob/master/content/api/Konva.Node.mdx)의 `strokeScaleEnabled` 속성을 목적에 따라 구분한다.

- **선택선과 조절점.** `strokeScaleEnabled={false}`로 화면 픽셀 크기를 고정한다.
- **이미지 안쪽 테두리와 그룹 바깥쪽 테두리.** `strokeScaleEnabled={true}`로 월드 좌표 기준(`1px`~`10px`)을 따르되, 화면 축소 시 선 소실을 방지하기 위해 화면 렌더링 유효 굵기를 $\max(t,\; 1 / (\text{scale} \times \text{pixelRatio}))$로 하한 보정한다.
- **안쪽과 바깥쪽 좌표 정규화.** 이미지 안쪽 테두리는 프레임 사각형에서 $t/2$만큼 안쪽으로 축소하고(프레임 치수가 $t$ 이하일 때 음수 너비 방지 클램핑 적용), 그룹 바깥쪽 테두리는 소속 이미지와 소속 이미지 바깥 뱃지 전체를 포함하는 그룹 사각형에서 $t/2$만큼 바깥으로 확장한다.

### 그룹 비례 크기 조절의 경계 조건

- **스냅샷 기반 분해 변환.** 드래그 시작 시 소속 이미지들의 초기 좌표, 크기, `crop`과 소속 이미지 합집합(`startGroupImageUnion`)을 불변 스냅샷으로 고정한다. 매 프레임 초기 스냅샷 대비 총 스케일을 계산해 누적 부동소수점 오차를 차단한다.
- **고정 크기 뱃지 분리.** 그룹 외곽 영역에는 소속 이미지 뱃지가 포함되지만 그룹 크기를 조절해도 뱃지 글자 크기는 변하지 않는다. 따라서 스케일 비율은 소속 이미지 합집합을 기준으로 계산하고, `Konva.Group`의 스케일은 항상 `1`로 유지한 채 각 소속 이미지의 `(x, y, width, height)`만 분해 갱신한다.
- **최소 치수 전역 클램프와 자르기 보존.** 소속 이미지 중 가장 작은 항목이 `1px` 미만이 되지 않도록 그룹 전체 스케일 하한($\max_i (1 / W_i)$, $\max_i (1 / H_i)$)을 먼저 적용해 멤버 간 상대 비율을 유지한다. 각 멤버의 기존 `crop` 원본 영역은 그대로 보존하고, 그룹 크기 조절로 자동 수평 또는 수직 재배치를 실행하지 않는다.

### 통합 겹침 순서와 불투명 JPEG 컬링 호환성

- **통합 겹침 순서.** `contentLayer` 안에서 단독 이미지, 그룹 단위(그룹 테두리 -> 소속 이미지 -> 소속 이미지 뱃지 -> 그룹 뱃지)와 단독 메모를 단일 `zIndex` 오름차순으로 정렬한다. 외부 이미지가 그룹보다 높은 `zIndex`를 가지면 그룹 소속 이미지와 그룹 테두리 및 뱃지가 함께 가려진다.
- **불투명 JPEG 컬링 개선.** 기존 `widgets/editor-canvas/model/photo-paint.ts`는 최상단 단일 이미지만 검사하고 `crop`이 있거나 `CropGuide`가 있으면 컬링을 중단한다. `CropGuide`를 `interactionLayer`로 분리하고, 역순 순회로 모든 불투명 사각형 이미지(`opacity === 1`, `source-over`, 축 정렬)의 가림 영역을 누적 검사하도록 개선한다. 테두리와 뱃지는 별도 도형이므로 아래 `Konva.Image`가 생략되어도 외곽 테두리와 뱃지 표시를 손상하지 않는다.

## 명령형 카메라 저장소와 3계층 역할 분리

- **`camera-store.ts`.** 뷰포트 상태(`x`, `y`, `scale`)를 외부 저장소로 관리하고 `Subscription` 인터페이스(`{ unsubscribe: () => void }`)를 제공한다. 팬과 줌 입력 시 `requestAnimationFrame` 한 프레임 안에서 Konva 3개 레이어 루트 `Group`과 DOM 오버레이(이미지 하단 트레이, 인라인 메모 편집기)의 CSS `transform`을 동시 갱신한다. 배율 `<output>` 문구만 `useSyncExternalStore`로 문자열 스냅샷을 선택 구독해 팬 중 재렌더링 0회와 줌 중 최소 말단 갱신을 달성한다.
- **3계층 Konva 레이어.** `contentLayer`(통합 `zIndex` 정적 콘텐츠), `interactionLayer`(드래그 및 리사이즈 승격 대상, 선택선, 8개 조절점, 마키 사각형, 자르기 가이드), `overlayLayer`(`listening={false}`, 붙여넣기 도착 강조 링)로 역할을 분리해 기존 단일 분할 인덱스 기반 `scene-layers.ts`를 대체한다.

## 한계와 후속 확인

실제 브라우저에서 1,920×1,080 이미지 10장, 그룹과 메모를 배치한 상태에서 팬과 줌 중 React 커밋 횟수 0회 여부, 그룹 통합 겹침 순서 픽셀 일치, 모바일 핀치 인터럽트 스냅샷 복원과 캔버스 바깥 릴리스 자동 저장을 Playwright 통합 테스트로 검증한다.
