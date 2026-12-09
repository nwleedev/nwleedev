# 캔버스 아이콘 라이브러리

캔버스 서비스의 UI 아이콘은 Lucide의 React 패키지인 `lucide-react`로 통일한다. Chevron, 이미지 추가, 손 도구와 확대 및 축소처럼 편집기에 필요한 기호를 동일한 선형 스타일로 표시할 수 있다. 아이콘 크기와 선 굵기를 조절할 수 있어 데스크톱과 모바일의 도구에 같은 기호를 적용할 수 있다. [Lucide React 문서](https://lucide.dev/guide/react/)

Phosphor는 한 기호의 굵기와 채움 상태를 여러 방식으로 표시할 수 있고, Tabler는 편집 도구가 늘어날 때 사용할 수 있는 기호가 많다. 현재 편집 도구에는 Lucide의 선형 아이콘으로 필요한 조작을 표현할 수 있다. [Phosphor React 문서](https://github.com/phosphor-icons/react), [Tabler React 문서](https://docs.tabler.io/icons/libraries/react)

기존 버튼의 아이콘을 교체한 뒤 접근 가능한 이름과 포커스를 유지하고, 렌더링한 화면에서 아이콘과 텍스트의 중심을 비교한다. 필요한 아이콘을 개별적으로 가져오고 운영 빌드에서 번들 변화를 확인한다. 접근 가능한 의미를 전달할 수 있는 기호가 부족해지면 선택을 다시 검토한다.
