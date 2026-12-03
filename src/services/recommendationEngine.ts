import type { MenuItem, VisitRecord, ToriFilterMode } from '../types';
import type { GwacheonWeather } from './weatherService';
import { isVisitedWithinDays } from './visitService';

export interface AutoRecommendationResult {
  menu: MenuItem;
  score: number;
  headline: string; // e.g. "11:10 오늘의 AI 자동 추천"
  reason: string; // Detailed context reason
  badges: string[]; // ['❄️ 칼바람 회피', '🏢 B1 실내 직행', '🍱 웰스토리']
  weatherSummary: string; // '과천 체감 -3.5℃ ❄️ 칼바람 한파'
  isUndergroundBonus: boolean;
  isSoupBonus: boolean;
}

// Boknal Dates (초복, 중복, 말복) Table for smart anti-crowd logic
const BOKNAL_DATES: Record<string, '초복' | '중복' | '말복'> = {
  // 2025
  '2025-07-20': '초복',
  '2025-07-30': '중복',
  '2025-08-09': '말복',
  // 2026
  '2026-07-15': '초복',
  '2026-07-25': '중복',
  '2026-08-14': '말복',
  // 2027
  '2027-07-16': '초복',
  '2027-07-26': '중복',
  '2027-08-15': '말복',
};

// Check if a date is near Boknal (within N days)
function checkBoknalContext(dateStr: string): {
  isExactBoknal: boolean;
  boknalName?: string;
  isPreBoknal: boolean;
  daysDiff?: number;
} {
  if (BOKNAL_DATES[dateStr]) {
    return { isExactBoknal: true, boknalName: BOKNAL_DATES[dateStr], isPreBoknal: false, daysDiff: 0 };
  }

  const curDate = new Date(dateStr);
  for (const [bDateStr, name] of Object.entries(BOKNAL_DATES)) {
    const bDate = new Date(bDateStr);
    const diffDays = Math.round((bDate.getTime() - curDate.getTime()) / (1000 * 60 * 60 * 24));
    // 1 to 3 days before Boknal
    if (diffDays >= 1 && diffDays <= 3) {
      return { isExactBoknal: false, boknalName: name, isPreBoknal: true, daysDiff: diffDays };
    }
  }

  return { isExactBoknal: false, isPreBoknal: false };
}

// Helper: check if store is underground or inside complex (no outdoor walking needed)
export function isUndergroundStore(menu: MenuItem): boolean {
  const loc = (menu.location || '').toLowerCase();
  const name = menu.name.toLowerCase();
  return (
    loc.includes('b1') ||
    loc.includes('지하') ||
    name.includes('구내식당') ||
    name.includes('웰스토리') ||
    name.includes('지하') ||
    loc.includes('스마트케이 b1')
  );
}

// Helper: check if food is hot soup/stew
export function isHotSoupStore(menu: MenuItem): boolean {
  const text = `${menu.name} ${menu.tagline}`.toLowerCase();
  return (
    text.includes('찌개') ||
    text.includes('국밥') ||
    text.includes('육개장') ||
    text.includes('곰탕') ||
    text.includes('전골') ||
    text.includes('탕') ||
    text.includes('짬뽕') ||
    text.includes('부대찌개')
  );
}

// Deterministic Pseudo-random hash from date string (to keep today's pick stable throughout the day)
function getDateSeed(dateStr: string): number {
  let hash = 0;
  for (let i = 0; i < dateStr.length; i++) {
    hash = (hash << 5) - hash + dateStr.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash);
}

export function evaluateMenuForContext(
  menu: MenuItem,
  weather: GwacheonWeather,
  dateStr: string,
  visits: VisitRecord[],
  toriMode: ToriFilterMode = 'boost2x'
): { score: number; reasons: string[]; badges: string[] } {
  let score = 20;
  const reasons: string[] = [];
  const badges: string[] = [];

  // 1. Recent visit penalty
  if (isVisitedWithinDays(menu, visits, 7)) {
    score -= 40; // Heavily penalize recently visited
  }

  // 2. Weather & Wind Chill Evaluation
  const isUnderground = isUndergroundStore(menu);
  const isSoup = isHotSoupStore(menu);

  // A. Extreme Cold / Gale Wind / Snow / Rain -> Zero-Outside Mode
  if (weather.isExtremeCold || weather.isRaining || weather.isSnowing) {
    if (isUnderground) {
      score += 35;
      badges.push('❄️ 외출 제로');
      badges.push('🏢 B1 실내 직행');
      if (menu.name.includes('구내식당') || menu.name.includes('웰스토리')) {
        reasons.push(
          `체감온도 ${weather.apparentTemperature}℃로 칼바람이 매섭습니다! 밖으로 나가지 않고 엘리베이터 타고 B1층 구내식당으로 직행하는 것을 추천해요.`
        );
      } else {
        reasons.push(
          `체감온도 ${weather.apparentTemperature}℃ 혹한 날씨! 건물 지하 통로로 편하게 이동 가능한 따뜻한 실내 식당입니다.`
        );
      }
    }
  }

  // B. Cold weather (<= 8°C) -> Hot soup/stew bonus
  if (weather.isCold) {
    if (isSoup) {
      score += 25;
      badges.push('🍲 뜨끈한 국물');
      if (!isUnderground) {
        reasons.push(
          `쌀쌀한 날씨(${weather.temperature}℃)에 언 몸을 녹여줄 얼큰하고 따끈한 국물 요리입니다.`
        );
      }
    }
  }

  // 3. Boknal / Anti-Crowd Smart Evaluation
  const boknal = checkBoknalContext(dateStr);
  const isSamgyetang = menu.name.includes('삼계탕') || menu.tagline.includes('삼계탕');

  if (boknal.isExactBoknal) {
    if (isSamgyetang) {
      // Avoid samgyetang on exact Boknal day due to severe queuing!
      score -= 50;
      reasons.push(`⚠️ 오늘(${boknal.boknalName})은 삼계탕집 웨이팅이 40분 이상 걸릴 수 있어 인파를 피하는 것을 추천해요.`);
    } else if (menu.category === 'korean' && (menu.name.includes('우장관') || menu.name.includes('육회') || menu.name.includes('고기'))) {
      score += 20;
      badges.push(`🥩 ${boknal.boknalName} 인파 회피 보양식`);
      reasons.push(`오늘은 ${boknal.boknalName}입니다! 삼계탕집 긴 대기열 대신 여유롭고 든든한 고기/비빔밥 보양식을 추천해요.`);
    }
  } else if (boknal.isPreBoknal) {
    if (isSamgyetang) {
      score += 40;
      badges.push(`🐔 ${boknal.boknalName} ${boknal.daysDiff}일 전 미리 보양`);
      reasons.push(`며칠 뒤 ${boknal.boknalName} 당일 극심한 인파를 피해, 지금 미리 쾌적하게 보양 삼계탕을 즐기는 꿀팁 추천!`);
    }
  }

  // 4. Gwacheon Tori preference
  if (toriMode === 'boost2x' && menu.isGwacheonTori) {
    score += 8;
  }

  // 5. Special spicy/fire-grill bonus (e.g. 손의손 직화 쭈꾸미)
  if (menu.name.includes('손의손') || menu.name.includes('쭈꾸미')) {
    badges.push('🔥 불향 직화');
    if (weather.isCold) {
      score += 15;
      badges.push('🌶️ 매콤 활력');
      reasons.push('추위를 잊게 해줄 불향 가득 매콤한 직화 쭈꾸미볶음과 든든한 비빔밥 한 상을 추천해요!');
    }
  }

  // Default fallback reason if no specific weather triggered
  if (reasons.length === 0) {
    if (menu.isGwacheonTori) {
      reasons.push('과천토리 혜택과 든든한 구성으로 만족도 높은 지정타 맛집입니다.');
    } else {
      reasons.push('오늘 점심으로 실패 없는 깔끔하고 든든한 추천 메뉴입니다.');
    }
  }

  return { score, reasons, badges };
}

export function getTodayAutoRecommendation(
  menus: MenuItem[],
  visits: VisitRecord[],
  weather: GwacheonWeather,
  toriMode: ToriFilterMode = 'boost2x',
  dateStr?: string
): AutoRecommendationResult | null {
  if (menus.length === 0) return null;

  const todayStr = dateStr || new Date().toISOString().split('T')[0];
  const seed = getDateSeed(todayStr);

  // Score all candidate menus
  const scoredList = menus.map((menu, idx) => {
    const { score, reasons, badges } = evaluateMenuForContext(menu, weather, todayStr, visits, toriMode);
    // Add subtle daily variance so different top-tier candidates get a chance on different days
    const pseudoRandomBonus = ((seed + idx * 17) % 7) - 3;
    const finalScore = score + pseudoRandomBonus;
    return {
      menu,
      score: finalScore,
      reason: reasons[0] || '오늘의 날씨와 컨텍스트에 맞춘 최적의 점심 메뉴입니다.',
      badges,
      isUndergroundBonus: isUndergroundStore(menu),
      isSoupBonus: isHotSoupStore(menu),
    };
  });

  scoredList.sort((a, b) => b.score - a.score);

  const best = scoredList[0];
  if (!best) return null;

  const weatherSummary = `과천 기온 ${weather.temperature}℃ (체감 ${weather.apparentTemperature}℃) ${weather.weatherIcon} ${weather.weatherLabel}`;

  return {
    menu: best.menu,
    score: best.score,
    headline: '11:10 오늘의 AI 자동 추천',
    reason: best.reason,
    badges: best.badges,
    weatherSummary,
    isUndergroundBonus: best.isUndergroundBonus,
    isSoupBonus: best.isSoupBonus,
  };
}
