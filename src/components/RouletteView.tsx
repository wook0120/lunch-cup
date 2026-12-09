import React, { useState, useEffect, useRef } from 'react';
import type { MenuItem, FoodCategory, VisitRecord, ToriFilterMode } from '../types';
import { CATEGORY_LABELS } from '../data/menus';
import { playTick, playWinnerFanfare } from '../utils/sound';
import { isVisitedWithinDays } from '../services/visitService';
import { getGwacheonWeather, type GwacheonWeather } from '../services/weatherService';
import { getTodayAutoRecommendation, type AutoRecommendationResult } from '../services/recommendationEngine';
import confetti from 'canvas-confetti';
import {
  Dices,
  Sparkles,
  MapPin,
  ExternalLink,
  CalendarCheck,
  Check,
  PenLine,
  Flame,
  Eye,
  ThumbsUp,
} from 'lucide-react';

interface RouletteViewProps {
  menus: MenuItem[];
  visits: VisitRecord[];
  soundEnabled: boolean;
  winner: MenuItem | null;
  onWinnerChange: (winner: MenuItem | null) => void;
  onRecordVisit: (menu: MenuItem) => Promise<boolean>;
  onGoToHistory: () => void;
}

export const RouletteView: React.FC<RouletteViewProps> = ({
  menus,
  visits,
  soundEnabled,
  winner,
  onWinnerChange,
  onRecordVisit,
  onGoToHistory,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<FoodCategory>('all');
  const [excludeRecent, setExcludeRecent] = useState(true);
  const [toriMode, setToriMode] = useState<ToriFilterMode>('boost2x');
  const [isSpinning, setIsSpinning] = useState(false);
  const [currentItem, setCurrentItem] = useState<MenuItem>(winner || menus[0]);
  const [recorded, setRecorded] = useState(false);
  const [isRecording, setIsRecording] = useState(false);

  // Weather & AI 11:10 Auto-recommendation states
  const [weather, setWeather] = useState<GwacheonWeather | null>(null);
  const [autoRec, setAutoRec] = useState<AutoRecommendationResult | null>(null);
  const spotlightRef = useRef<HTMLDivElement>(null);

  // Auto-calculate recommendation on mount or when context changes
  useEffect(() => {
    if (recorded) return;
    let isMounted = true;
    getGwacheonWeather().then((w) => {
      if (!isMounted) return;
      setWeather(w);
      const rec = getTodayAutoRecommendation(menus, visits, w, toriMode);
      setAutoRec(rec);

      // If user hasn't selected or spun a winner yet, initialize spotlight with AI pick
      if (rec && !winner) {
        setCurrentItem(rec.menu);
      }
    });

    return () => {
      isMounted = false;
    };
  }, [menus, visits, toriMode, recorded]);

  const categoryFiltered =
    selectedCategory === 'all'
      ? menus
      : menus.filter((m) => m.category === selectedCategory);

  const visitFiltered = excludeRecent
    ? categoryFiltered.filter((m) => !isVisitedWithinDays(m, visits, 7))
    : categoryFiltered;

  const excludedCount = categoryFiltered.length - visitFiltered.length;

  const basePool = visitFiltered.length > 0 ? visitFiltered : categoryFiltered;

  const toriOnlyPool = basePool.filter((m) => m.isGwacheonTori);
  const activePool = toriMode === 'only' && toriOnlyPool.length > 0 ? toriOnlyPool : basePool;

  const weightedPool: MenuItem[] =
    toriMode === 'boost2x'
      ? activePool.flatMap((m) => (m.isGwacheonTori ? [m, m] : [m]))
      : activePool;

  const handleSpin = () => {
    const pool = weightedPool.length > 0 ? weightedPool : menus;
    if (isSpinning || pool.length === 0) return;
    setIsSpinning(true);
    onWinnerChange(null);
    setRecorded(false);

    let count = 0;
    const totalSpins = 30 + Math.floor(Math.random() * 15);
    let speed = 50;

    const runStep = () => {
      const randomIndex = Math.floor(Math.random() * pool.length);
      const picked = pool[randomIndex];
      setCurrentItem(picked);

      if (soundEnabled) playTick();

      count++;
      if (count < totalSpins) {
        if (count > totalSpins - 10) {
          speed += 30;
        } else if (count > totalSpins - 5) {
          speed += 60;
        }
        setTimeout(runStep, speed);
      } else {
        setIsSpinning(false);
        onWinnerChange(picked);

        if (soundEnabled) playWinnerFanfare();

        try {
          confetti({
            particleCount: 65,
            spread: 80,
            origin: { y: 0.6 },
            colors: ['#FF5A1F', '#FF9F1C', '#FF4500', '#10B981'],
          });
        } catch {
          // ignore
        }
      }
    };

    runStep();
  };

  const handleSelectFromGrid = (menu: MenuItem) => {
    if (isSpinning) return;
    setCurrentItem(menu);
    onWinnerChange(menu);
    setRecorded(false);
    if (window.innerWidth < 1024) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleRecordWinner = async () => {
    if (!winner || recorded || isRecording) return;
    setIsRecording(true);
    const saved = await onRecordVisit(winner);
    setIsRecording(false);
    if (saved) setRecorded(true);
  };

  const isAutoConfirmed = Boolean(autoRec && recorded && winner?.id === autoRec.menu.id);

  const handleConfirmAutoRec = async () => {
    if (!autoRec || isSpinning || isRecording || isAutoConfirmed) return;
    const picked = autoRec.menu;
    setCurrentItem(picked);
    onWinnerChange(picked);
    setIsRecording(true);
    const saved = await onRecordVisit(picked);
    setIsRecording(false);
    if (saved) {
      setRecorded(true);
      if (soundEnabled) playWinnerFanfare();
      try {
        confetti({
          particleCount: 65,
          spread: 80,
          origin: { y: 0.5 },
          colors: ['#FF5A1F', '#FF9F1C', '#FF4500', '#10B981'],
        });
      } catch {
        // ignore
      }
    }
  };

  // Filter out categories that have 0 menus (e.g. if salad was deleted)
  const categories = (Object.keys(CATEGORY_LABELS) as FoodCategory[]).filter(
    (cat) => cat === 'all' || menus.some((m) => m.category === cat)
  );

  return (
    <div className="w-full max-w-6xl mx-auto space-y-6 animate-fadeIn">
      {/* 11:10 AI Auto-Recommendation Briefing Card */}
      {autoRec && (
        <div className="relative overflow-hidden rounded-3xl border border-[#FF5A1F]/35 bg-gradient-to-br from-[#1C1816] via-[#121115] to-[#0A0A0D] p-5 sm:p-6 shadow-2xl">
          {/* Subtle Ambient Glows */}
          <div className="absolute -right-20 -top-20 w-64 h-64 bg-[#FF5A1F]/10 rounded-full blur-3xl pointer-events-none" />
          <div className="absolute -left-20 -bottom-20 w-64 h-64 bg-[#10B981]/10 rounded-full blur-3xl pointer-events-none" />

          {/* Header row */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-white/10">
            <div className="flex items-center gap-2 text-left">
              <div className="w-8 h-8 rounded-full bg-[#FF5A1F]/20 flex items-center justify-center border border-[#FF5A1F]/40 text-[#FF7A45] shrink-0">
                <Sparkles className="w-4 h-4" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-sm sm:text-base font-black text-white tracking-tight">
                    {autoRec.headline}
                  </span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-[#FF5A1F] text-white">
                    TODAY PICK
                  </span>
                </div>
                <p className="text-xs text-[#A1A1AA]">
                  매일 11시 10분, 실시간 과천 날씨 & 방문 이력을 분석해 자동 계산된 1차 추천입니다.
                </p>
              </div>
            </div>

            {weather && (
              <div className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#09090B]/90 border border-white/10 text-xs text-[#E4E4E7] self-start sm:self-center shrink-0">
                <span className="text-sm">{weather.weatherIcon}</span>
                <span className="font-bold">과천 {weather.temperature}℃</span>
                <span className="text-[#A1A1AA] text-[11px]">
                  (체감 {weather.apparentTemperature}℃ {weather.weatherLabel})
                </span>
              </div>
            )}
          </div>

          {/* Body */}
          <div className="mt-4 flex flex-col md:flex-row md:items-center justify-between gap-5">
            <div className="flex items-start sm:items-center gap-4">
              <div className="relative w-20 h-20 sm:w-24 sm:h-24 rounded-2xl overflow-hidden shrink-0 border border-white/15 bg-[#1F1F23] shadow-md">
                <img
                  src={autoRec.menu.image}
                  alt={autoRec.menu.name}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                  onError={(e) => {
                    e.currentTarget.src =
                      'https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&w=800&q=80';
                  }}
                />
                <span className="absolute top-1 right-1 w-6 h-6 rounded-full bg-black/75 flex items-center justify-center text-xs">
                  {autoRec.menu.emoji}
                </span>
              </div>

              <div className="space-y-1.5 text-left">
                <div className="flex items-center gap-2 flex-wrap">
                  <h4 className="text-base sm:text-xl font-black text-white hover:text-[#FF7A45] transition-colors">
                    {autoRec.menu.name}
                  </h4>
                  {autoRec.menu.isGwacheonTori && (
                    <span className="px-2 py-0.5 rounded-full bg-[#06281E] border border-[#10B981]/50 text-[#34D399] text-[10px] font-extrabold">
                      💳 과천토리
                    </span>
                  )}
                  {autoRec.menu.location && (
                    <span className="inline-flex items-center gap-1 text-[11px] text-[#A1A1AA]">
                      <MapPin className="w-3 h-3 text-[#FF5A1F]" />
                      {autoRec.menu.location}
                    </span>
                  )}
                </div>

                {/* Context Badges */}
                <div className="flex items-center gap-1.5 flex-wrap">
                  {autoRec.badges.map((b, i) => (
                    <span
                      key={i}
                      className="px-2 py-0.5 rounded-md bg-[#27272A]/80 border border-white/10 text-[11px] font-bold text-[#FAFAFA]"
                    >
                      {b}
                    </span>
                  ))}
                </div>

                {/* Tailored AI Context Rationale */}
                <p className="text-xs sm:text-sm text-[#D4D4D8] bg-[#09090B]/60 border border-white/5 rounded-xl px-3 py-2 leading-relaxed">
                  💡 {autoRec.reason}
                </p>
              </div>
            </div>

            {/* Action buttons */}
            <div className="flex flex-row md:flex-col gap-2 shrink-0 justify-end">
              <button
                type="button"
                onClick={handleConfirmAutoRec}
                disabled={isSpinning || isRecording || isAutoConfirmed}
                className={`flex-1 md:flex-none px-4 py-2.5 rounded-xl text-xs sm:text-sm font-black flex items-center justify-center gap-1.5 shadow-md transition-all cursor-pointer ${
                  isAutoConfirmed
                    ? 'bg-[#06281E] text-[#34D399] border border-[#10B981]/50'
                    : 'original-orange-btn hover:scale-[1.02] active:scale-95 disabled:opacity-60'
                }`}
              >
                {isAutoConfirmed ? (
                  <>
                    <Check className="w-4 h-4 text-[#34D399]" />
                    <span>오늘 점심 확정됨!</span>
                  </>
                ) : (
                  <>
                    <ThumbsUp className="w-4 h-4" />
                    <span>{isRecording ? '저장 중...' : '오늘 점심 확정'}</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  spotlightRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                  handleSpin();
                }}
                disabled={isSpinning}
                className="flex-1 md:flex-none px-4 py-2.5 rounded-xl bg-[#27272A] hover:bg-[#3F3F46] text-[#FAFAFA] text-xs sm:text-sm font-extrabold border border-white/10 flex items-center justify-center gap-1.5 transition-all cursor-pointer"
              >
                <Dices className={`w-4 h-4 text-[#FF7A45] ${isSpinning ? 'animate-spin' : ''}`} />
                <span>맘에 안 들면? 룰렛 돌리기 🎲</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Top Open Header & Filter Bar */}
      <div className="original-card rounded-3xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1 text-left">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FF5A1F]/15 text-[#FF7A45] text-xs font-extrabold border border-[#FF5A1F]/35">
              <Flame className="w-3.5 h-3.5 text-[#FF5A1F] fill-[#FF5A1F]" />
              <span>1초 룰렛 & 실시간 맛집 쇼케이스</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-black text-[#FAFAFA] tracking-tight">
              오늘 점심 뭐 먹지?
            </h2>
            <p className="text-xs sm:text-sm text-[#A1A1AA]">
              룰렛으로 1초 만에 뽑거나, 오른쪽 후보 맛집 카드를 눌러 바로 선택해 보세요.
            </p>
          </div>

          {/* Right Controls: Gwacheon Tori & 7-Day Exclude */}
          <div className="flex flex-col sm:items-end gap-2.5">
            <div className="inline-flex flex-wrap gap-1 p-1 rounded-full bg-[#09090B] border border-[#27272A]">
              <button
                type="button"
                onClick={() => {
                  if (isSpinning) return;
                  setToriMode('boost2x');
                  onWinnerChange(null);
                }}
                className={`px-3.5 py-1.5 rounded-full text-xs font-extrabold transition-all cursor-pointer ${
                  toriMode === 'boost2x'
                    ? 'bg-[#10B981] text-[#042319] shadow-sm'
                    : 'text-[#A1A1AA] hover:text-white'
                }`}
              >
                💳 과천토리 2배 확률
              </button>
              <button
                type="button"
                onClick={() => {
                  if (isSpinning) return;
                  setToriMode('only');
                  onWinnerChange(null);
                }}
                className={`px-3.5 py-1.5 rounded-full text-xs font-extrabold transition-all cursor-pointer ${
                  toriMode === 'only'
                    ? 'bg-[#10B981] text-[#042319] shadow-sm'
                    : 'text-[#A1A1AA] hover:text-white'
                }`}
              >
                ✨ 가맹점만
              </button>
              <button
                type="button"
                onClick={() => {
                  if (isSpinning) return;
                  setToriMode('all');
                  onWinnerChange(null);
                }}
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer ${
                  toriMode === 'all'
                    ? 'bg-[#27272A] text-white'
                    : 'text-[#A1A1AA] hover:text-white'
                }`}
              >
                🎲 전체 균등
              </button>
            </div>

            <label className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#09090B] border border-[#27272A] cursor-pointer text-xs font-bold text-[#A1A1AA] hover:text-white hover:border-[#3F3F46] transition-colors self-start sm:self-end">
              <input
                type="checkbox"
                checked={excludeRecent}
                onChange={(e) => setExcludeRecent(e.target.checked)}
                className="rounded border-[#3F3F46] bg-[#1A1A1F] text-[#FF5A1F] focus:ring-[#FF5A1F]"
              />
              <span>최근 7일 내 방문 식당 제외</span>
              {excludeRecent && excludedCount > 0 && (
                <span className="text-[11px] font-extrabold text-[#FF7A45] bg-[#FF5A1F]/15 px-2 py-0.5 rounded-full border border-[#FF5A1F]/30">
                  -{excludedCount}곳
                </span>
              )}
            </label>
          </div>
        </div>

        {/* Category Filter Strip */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1 pt-2 border-t border-[#222226] no-scrollbar">
          {categories.map((cat) => {
            const isSelected = selectedCategory === cat;
            return (
              <button
                key={cat}
                onClick={() => {
                  if (isSpinning) return;
                  setSelectedCategory(cat);
                  onWinnerChange(null);
                }}
                className={`px-4 py-2 rounded-full text-xs font-extrabold border transition-all shrink-0 cursor-pointer ${
                  isSelected
                    ? 'original-orange-btn border-transparent'
                    : 'bg-[#09090B] text-[#A1A1AA] border-[#27272A] hover:border-[#3F3F46] hover:text-white'
                }`}
              >
                {CATEGORY_LABELS[cat].icon} {CATEGORY_LABELS[cat].label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Split Dashboard: Left Spotlight Slot Machine + Right Live Photo Showcase */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT COLUMN: Roulette Spotlight Card */}
        <div ref={spotlightRef} className="lg:col-span-5 lg:sticky lg:top-24 space-y-4">
          {currentItem && (
            <div
              className={`rounded-3xl p-5 sm:p-6 transition-all duration-300 ${
                winner && !isSpinning
                  ? 'bg-[#121215] border-2 border-[#FF5A1F] shadow-[0_0_40px_-8px_rgba(255,90,31,0.4)]'
                  : 'original-card'
              }`}
            >
              <div className="flex items-center justify-between mb-3">
                <span className="inline-flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-[#FF7A45]">
                  <Sparkles className="w-3.5 h-3.5 text-[#FF5A1F]" />
                  {isSpinning
                    ? 'SPINNING...'
                    : winner
                    ? 'SELECTED WINNER!'
                    : autoRec?.menu.id === currentItem.id
                    ? '✨ 11:10 AI 추천 픽'
                    : 'SPOTLIGHT'}
                </span>
                <span className="text-xs font-bold text-[#71717A]">
                  {CATEGORY_LABELS[currentItem.category]?.icon} {CATEGORY_LABELS[currentItem.category]?.label}
                </span>
              </div>

              {/* Photography Frame */}
              <div className="relative h-64 sm:h-72 rounded-2xl overflow-hidden bg-[#1A1A1F] border border-white/10 shadow-2xl">
                <img
                  src={currentItem.image}
                  alt={currentItem.name}
                  referrerPolicy="no-referrer"
                  className={`w-full h-full object-cover transition-transform duration-300 ${
                    isSpinning ? 'scale-105 blur-[1px]' : 'scale-100'
                  }`}
                  onError={(e) => {
                    e.currentTarget.src =
                      'https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&w=800&q=80';
                  }}
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-black/20 pointer-events-none" />

                {/* Floating top-left badges */}
                <div className="absolute top-3 left-3 flex items-center gap-1.5 flex-wrap">
                  {currentItem.location && (
                    <div className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#09090B]/90 backdrop-blur-md text-[#FAFAFA] border border-white/15 text-xs font-bold shadow-md">
                      <MapPin className="w-3 h-3 text-[#FF5A1F] shrink-0" />
                      <span>{currentItem.location}</span>
                    </div>
                  )}
                  {currentItem.isGwacheonTori && (
                    <div className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#06281E]/95 backdrop-blur-md border border-[#10B981]/50 text-[#34D399] text-xs font-extrabold shadow-md">
                      <span>💳 과천토리</span>
                    </div>
                  )}
                </div>

                {/* Floating top-right emoji orb */}
                <div className="absolute top-3 right-3 w-11 h-11 rounded-full bg-[#09090B]/90 backdrop-blur-md border border-white/15 flex items-center justify-center text-2xl shadow-md">
                  {currentItem.emoji}
                </div>
              </div>

              {/* Clean Store Info Below Photo */}
              <div className="pt-4 pb-2 text-left">
                <h3 className="text-2xl font-black text-[#FAFAFA] tracking-tight">
                  {currentItem.name}
                </h3>
                <p className="text-xs sm:text-sm text-[#A1A1AA] line-clamp-2 mt-1.5 leading-relaxed">
                  {currentItem.tagline}
                </p>
              </div>

              {/* Spin CTA Button */}
              <div className="pt-4">
                <button
                  onClick={handleSpin}
                  disabled={isSpinning}
                  className="w-full py-4 rounded-2xl original-orange-btn disabled:opacity-50 font-black text-base sm:text-lg flex items-center justify-center gap-2 cursor-pointer shadow-lg"
                >
                  <Dices className={`w-5 h-5 ${isSpinning ? 'animate-spin' : ''}`} />
                  <span>
                    {isSpinning ? '맛집 추첨 중...' : winner ? '다시 돌리기!' : '1초 룰렛 돌리기!'}
                  </span>
                </button>
              </div>

              {/* Winner Quick Action Section */}
              {winner && !isSpinning && (
                <div className="mt-4 pt-4 border-t border-[#27272A] space-y-2.5 animate-fadeIn">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-[#FF9F1C]">
                      🎉 오늘의 점심 메뉴 확정!
                    </span>
                    <a
                      href={`https://map.naver.com/p/search/${encodeURIComponent(
                        `과천 ${
                          winner.name.includes('-')
                            ? winner.name.split('-')[0].trim()
                            : winner.name.split('(')[0].trim()
                        }`
                      )}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#03C75A] hover:bg-[#02b351] text-white text-xs font-extrabold transition-all"
                    >
                      <MapPin className="w-3 h-3" />
                      <span>네이버 지도</span>
                      <ExternalLink className="w-3 h-3 opacity-80" />
                    </a>
                  </div>

                  <button
                    onClick={handleRecordWinner}
                    disabled={recorded || isRecording}
                    className={`w-full py-3 px-4 rounded-xl font-extrabold text-xs sm:text-sm flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                      recorded
                        ? 'bg-[#06281E] text-[#34D399] border border-[#10B981]/50'
                        : 'bg-[#1A1A1F] hover:bg-[#24242B] text-[#FAFAFA] border border-[#FF5A1F]/50'
                    }`}
                  >
                    {recorded ? (
                      <>
                        <Check className="w-4 h-4 text-[#34D399]" />
                        <span>오늘 방문 실적으로 저장됨!</span>
                      </>
                    ) : (
                      <>
                        <CalendarCheck className="w-4 h-4 text-[#FF5A1F]" />
                        <span>{isRecording ? '저장 중...' : '오늘 점심 확정! (방문 기록 저장)'}</span>
                      </>
                    )}
                  </button>

                  <button
                    onClick={onGoToHistory}
                    className="w-full py-2.5 px-4 rounded-xl bg-[#09090B] hover:bg-[#1A1A1F] text-[#A1A1AA] hover:text-white border border-[#27272A] font-bold text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                  >
                    <PenLine className="w-3.5 h-3.5 text-[#FF5A1F]" />
                    <span>다른 식당 갔다면? 직접 기록하기</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* RIGHT COLUMN: Candidate Showcase Grid */}
        <div className="lg:col-span-7 original-card rounded-3xl p-5 sm:p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 mb-4 border-b border-[#222226]">
            <div className="text-left">
              <div className="flex items-center gap-2">
                <h3 className="text-base sm:text-lg font-black text-[#FAFAFA]">
                  현재 후보 맛집 프리뷰
                </h3>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-extrabold bg-[#FF5A1F]/15 text-[#FF7A45] border border-[#FF5A1F]/35">
                  {activePool.length}곳 대기 중
                </span>
              </div>
              <p className="text-xs text-[#71717A] mt-0.5">
                카드를 클릭하면 왼쪽 스포트라이트에서 바로 확인하고 선택할 수 있습니다.
              </p>
            </div>
            {toriMode === 'boost2x' && (
              <span className="text-[11px] font-extrabold px-2.5 py-1 rounded-full bg-[#06281E] text-[#34D399] border border-[#10B981]/40 self-start sm:self-center shrink-0">
                💳 토리 가맹점 2배 확률 적용 중
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3.5">
            {activePool.map((menu) => {
              const isSelected = currentItem?.id === menu.id;
              return (
                <button
                  key={menu.id}
                  type="button"
                  onClick={() => handleSelectFromGrid(menu)}
                  className={`group text-left rounded-2xl p-2.5 border transition-all cursor-pointer flex flex-col justify-between ${
                    isSelected
                      ? 'bg-[#1A1A1F] border-[#FF5A1F] ring-1 ring-[#FF5A1F]/50 shadow-lg'
                      : 'bg-[#09090B] border-[#222226] hover:border-[#3F3F46] hover:bg-[#16161A]'
                  }`}
                >
                  <div>
                    <div className="relative h-28 w-full rounded-xl overflow-hidden bg-[#1A1A1F] mb-2.5">
                      <img
                        src={menu.image}
                        alt={menu.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        loading="lazy"
                        onError={(e) => {
                          e.currentTarget.src =
                            'https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&w=800&q=80';
                        }}
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent" />

                      {menu.isGwacheonTori && (
                        <span className="absolute top-1.5 left-1.5 px-2 py-0.5 rounded-full bg-[#06281E]/90 text-[#34D399] border border-[#10B981]/40 text-[10px] font-extrabold">
                          {toriMode === 'boost2x' ? '💳 2X' : '💳 토리'}
                        </span>
                      )}

                      <span className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-[#09090B]/85 flex items-center justify-center text-xs">
                        {menu.emoji}
                      </span>

                      {menu.location && (
                        <span className="absolute bottom-1.5 left-1.5 text-[10px] font-bold text-white/90 bg-black/70 px-1.5 py-0.5 rounded-md truncate max-w-[90%]">
                          {menu.location}
                        </span>
                      )}
                    </div>

                    <h4 className="text-xs sm:text-sm font-extrabold text-[#FAFAFA] group-hover:text-[#FF7A45] transition-colors line-clamp-1">
                      {menu.name}
                    </h4>
                    <p className="text-[11px] text-[#71717A] line-clamp-1 mt-0.5">
                      {menu.tagline}
                    </p>
                  </div>

                  <div className="mt-2 pt-1.5 border-t border-[#1F1F23] flex items-center justify-between text-[10px] font-bold text-[#A1A1AA]">
                    <span>{CATEGORY_LABELS[menu.category]?.label.split(' ')[0]}</span>
                    <span className="inline-flex items-center gap-0.5 text-[#FF7A45] opacity-0 group-hover:opacity-100 transition-opacity">
                      <Eye className="w-3 h-3" /> 선택
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
