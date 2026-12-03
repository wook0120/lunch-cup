# 🍱 과천 지정타 점심 월드컵 & 1초 룰렛 (Lunch Cup)

> **라이브 서비스:** [https://gwacheon-lunch-b1eee.web.app](https://gwacheon-lunch-b1eee.web.app)

과천 지식정보타운 직장인을 위한 점심 메뉴 결정 웹 애플리케이션입니다.

---

## ✨ 주요 기능
- **11:10 오늘의 AI 자동 추천**: 실시간 과천 날씨(기온·체감온도·풍속·강수) 및 복날/인파/방문 이력을 분석하여 매일 최적의 점심 메뉴 자동 계산
- **1초 룰렛 & 실시간 맛집 쇼케이스**: 버튼 한 번으로 1초 만에 당첨 식당 추첨
- **과천토리(지역화폐) 스마트 필터**: 토리 2배 가중치 확률 및 가맹점 전용 모드
- **7일 내 방문 식당 자동 제외**: 중복 방문 방지
- **점심 이상형 월드컵 (4강 / 8강 / 16강)**: 후보 맛집 토너먼트 대결
- **방문 기록 관리**: 실제 방문한 식당 달력/타임라인 기록 및 네이버 지도 원클릭 연동

---

## 📱 모바일에서 식당 추가 / 수정하는 방법

모바일 스마트폰에서도 GitHub 웹 또는 앱을 통해 언제든 손쉽게 식당을 추가하거나 수정할 수 있습니다.

### 방법 1: GitHub 웹/앱에서 직접 수정
1. GitHub 저장소의 `src/data/menus.ts` 파일로 이동합니다.
2. 우측 상단의 **연필 아이콘(Edit)**을 누릅니다.
3. 아래 형식에 맞추어 식당 객체를 추가하거나 정보를 수정합니다:
```typescript
{
  id: 'store-custom',
  name: '식당 이름 - 대표 메뉴',
  category: 'korean', // korean | japanese | chinese | western | asian
  emoji: '🍲',
  location: '스마트케이 A동 1층',
  tagline: '메뉴 한 줄 소개 및 특징',
  image: 'https://...',
  temperature: 'hot', // hot | warm | cold
  isGwacheonTori: true, // 과천토리 가능 여부
}
```
4. 하단 **Commit changes**를 누르면 저장됩니다.

### 방법 2: 모바일 브라우저에서 GitHub Codespaces 실행
1. 저장소 메인 화면에서 키보드의 `.` (온점)을 누르거나, 녹색 **`Code`** 버튼 ➡️ **`Codespaces`** ➡️ **`Create codespace on main`**을 누릅니다.
2. 모바일 브라우저 안에서 풀 VS Code 에디터가 실행되어 자유롭게 코드를 수정하고 터미널 명령어를 실행할 수 있습니다.

---

## 🛠️ 개발 및 배포

### 로컬 실행
```bash
npm install
npm run dev
```

### 프로덕션 빌드 & Firebase 배포
```bash
npm run build
npm run deploy
```
