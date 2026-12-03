# Design System — Real Black & Electric Orange (Open Visual Showcase Edition)

## 1. Visual Direction & Philosophy
- **Pure Onyx Black (푸른기 없는 리얼 블랙)**: 기존의 푸른빛이 도는 남색(`slate-900` / `#161B26`)을 완전히 제거하고, 순수한 카본·오닉스 블랙(`#09090B` 배경, `#121215` 카드, `#1A1A1F` 엘리베이션, `#27272A` 보더)을 사용해 음식 사진의 색감과 오렌지 포인트가 극명하게 살아나도록 설계합니다.
- **Electric Coral Orange (`#FF5A1F` → `#FF8A00`)**: 당근마켓·Nike SNKRS·Linear 다크모드처럼 선명하고 에너제틱한 네온 코랄 오렌지를 핵심 액션 컬러로 사용합니다.
- **Open Visual Showcase (첫 화면부터 맛집 사진이 펼쳐지는 개방형 와이드 레이아웃)**:
  - 기존의 좁은 단일 박스(`max-w-xl`) 구조를 탈피해 `max-w-6xl` 와이드 대시보드 레이아웃을 적용합니다.
  - **1초 룰렛**과 **점심 월드컵 대기실** 모두 좌측에는 핵심 컨트롤/스포트라이트 카드를, 우측에는 **현재 필터 조건에 해당하는 실존 맛집 포토 그리드(Live Candidate Showcase)** 를 배치하여 첫 화면부터 맛집 사진들을 한눈에 볼 수 있게 구성합니다.

## 2. Color Tokens
| Token | Hex | Purpose |
| :--- | :--- | :--- |
| `--bg-base` | `#09090B` | Pure Onyx Black outer background |
| `--bg-card` | `#121215` | Carbon Black card surface |
| `--bg-elevated` | `#1A1A1F` | Secondary surface / pills / inputs |
| `--bg-hover` | `#24242B` | Interactive hover surface |
| `--border-subtle` | `#27272A` | Crisp 1px Zinc hairline border |
| `--border-strong` | `#3F3F46` | Emphasized border |
| `--text-primary` | `#FAFAFA` | Pure crisp white headline text |
| `--text-secondary` | `#A1A1AA` | Neutral zinc gray body text (no blue cast) |
| `--text-muted` | `#71717A` | Muted metadata text |
| `--brand-orange` | `#FF5A1F` | Electric Coral Orange primary accent |
| `--brand-amber` | `#FF9F1C` | Warm Amber highlight |
| `--tori-emerald` | `#10B981` | Gwacheon Tori regional currency badge |
