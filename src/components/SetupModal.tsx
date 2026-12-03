import React, { useState, useMemo } from 'react';
import type { FoodCategory, TournamentRound, MenuItem, ToriFilterMode, VisitRecord } from '../types';
import { CATEGORY_LABELS } from '../data/menus';
import { isVisitedWithinDays } from '../services/visitService';
import { Play, Plus, CalendarCheck, CreditCard, Flame, Swords } from 'lucide-react';

interface SetupModalProps {
  menus: MenuItem[];
  visits: VisitRecord[];
  totalAvailable: number;
  toriAvailableCount: number;
  recentVisitedCount: number;
  onStart: (
    round: TournamentRound,
    category: FoodCategory,
    customMenus: MenuItem[],
    excludeRecent: boolean,
    toriMode: ToriFilterMode
  ) => void;
}

export const SetupModal: React.FC<SetupModalProps> = ({
  menus,
  visits,
  totalAvailable,
  toriAvailableCount,
  recentVisitedCount,
  onStart,
}) => {
  const [selectedRound, setSelectedRound] = useState<TournamentRound>(16);
  const [selectedCategory, setSelectedCategory] = useState<FoodCategory>('all');
  const [excludeRecent, setExcludeRecent] = useState(true);
  const [toriMode, setToriMode] = useState<ToriFilterMode>('boost2x');
  const [customName, setCustomName] = useState('');
  const [customIsTori, setCustomIsTori] = useState(true);
  const [customList, setCustomList] = useState<MenuItem[]>([]);

  // Live candidate pool calculation for visual preview
  const liveCandidates = useMemo(() => {
    const base = excludeRecent
      ? menus.filter((m) => !isVisitedWithinDays(m, visits, 7))
      : [...menus];
    const catPool =
      selectedCategory === 'all'
        ? base
        : base.filter((m) => m.category === selectedCategory);
    const toriPool =
      toriMode === 'only' ? catPool.filter((m) => m.isGwacheonTori) : catPool;
    const customFiltered =
      toriMode === 'only' ? customList.filter((m) => m.isGwacheonTori) : customList;
    return [...customFiltered, ...toriPool];
  }, [menus, visits, excludeRecent, selectedCategory, toriMode, customList]);

  const handleAddCustom = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customName.trim()) return;

    const newItem: MenuItem = {
      id: `custom-${Date.now()}`,
      name: customName.trim(),
      category: 'korean',
      emoji: '✨',
      tagline: '우리 동네 / 회사 앞 특별 추천 메뉴!',
      image: 'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&w=800&q=80',
      isGwacheonTori: customIsTori,
    };

    setCustomList((prev) => [...prev, newItem]);
    setCustomName('');
  };

  const handleRemoveCustom = (id: string) => {
    setCustomList((prev) => prev.filter((item) => item.id !== id));
  };

  const rounds: { value: TournamentRound; num: string; title: string; desc: string; badge: string }[] = [
    { value: 4, num: '4', title: '4강 토너먼트', desc: '초고속 3판 결정', badge: 'FAST' },
    { value: 8, num: '8', title: '8강 토너먼트', desc: '가볍고 빠른 대결', badge: 'QUICK' },
    { value: 16, num: '16', title: '16강 토너먼트', desc: '본격 지정타 월드컵', badge: 'HOT' },
  ];

  const categories = (Object.keys(CATEGORY_LABELS) as FoodCategory[]).filter(
    (cat) => cat === 'all' || menus.some((m) => m.category === cat)
  );

  return (
    <div className="w-full max-w-6xl mx-auto space-y-6 animate-fadeIn">
      {/* Top Hero Banner */}
      <div className="original-card rounded-3xl p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1 text-left">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FF5A1F]/15 border border-[#FF5A1F]/35 text-[#FF7A45] text-xs font-extrabold">
            <Swords className="w-3.5 h-3.5 text-[#FF5A1F]" />
            <span>지정타 실존 매장 {totalAvailable}곳 1:1 토너먼트</span>
          </div>
          <h2 className="text-2xl sm:text-3xl font-black text-[#FAFAFA] tracking-tight">
            점심 이상형 월드컵 대기실
          </h2>
          <p className="text-xs sm:text-sm text-[#A1A1AA]">
            라운드와 필터를 설정하고 오른쪽에서 출전 대기 맛집 라인업을 확인한 뒤 대결을 시작하세요!
          </p>
        </div>

        <button
          onClick={() => onStart(selectedRound, selectedCategory, customList, excludeRecent, toriMode)}
          className="px-7 py-4 rounded-2xl original-orange-btn font-black text-base sm:text-lg flex items-center justify-center gap-2 shrink-0 cursor-pointer"
        >
          <Play className="w-5 h-5 fill-current" />
          <span>{selectedRound}강 월드컵 바로 시작!</span>
        </button>
      </div>

      {/* Main 2-Column Split: Left Setup Console + Right Live Bracket Pool Showcase */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT COLUMN: Tournament Setup Console */}
        <div className="lg:col-span-6 lg:sticky lg:top-24 original-card rounded-3xl p-5 sm:p-6 space-y-6">
          {/* Step 1: Select Round */}
          <div className="space-y-2.5">
            <label className="text-xs font-black text-[#A1A1AA] uppercase tracking-wider block">
              1. 토너먼트 라운드 규모
            </label>
            <div className="grid grid-cols-3 gap-2.5">
              {rounds.map((r) => {
                const isSelected = selectedRound === r.value;
                return (
                  <button
                    key={r.value}
                    type="button"
                    onClick={() => setSelectedRound(r.value)}
                    className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer ${
                      isSelected
                        ? 'border-[#FF5A1F] bg-[#FF5A1F]/15 ring-1 ring-[#FF5A1F]/50 shadow-lg'
                        : 'border-[#27272A] bg-[#09090B] hover:bg-[#1A1A1F] hover:border-[#3F3F46]'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-2xl font-black text-[#FAFAFA]">{r.num}<span className="text-xs font-extrabold text-[#A1A1AA] ml-0.5">강</span></span>
                      <span
                        className={`text-[10px] font-black px-2 py-0.5 rounded-full ${
                          isSelected
                            ? 'bg-[#FF5A1F] text-white'
                            : 'bg-[#1A1A1F] text-[#71717A] border border-[#27272A]'
                        }`}
                      >
                        {r.badge}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#A1A1AA] font-semibold">{r.desc}</p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Step 2: Select Category */}
          <div className="space-y-2.5 pt-4 border-t border-[#222226]">
            <label className="text-xs font-black text-[#A1A1AA] uppercase tracking-wider block">
              2. 음식 카테고리 필터
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {categories.map((cat) => {
                const info = CATEGORY_LABELS[cat];
                const isSelected = selectedCategory === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategory(cat)}
                    className={`flex items-center gap-2 p-2.5 rounded-xl border text-xs font-extrabold transition-all cursor-pointer ${
                      isSelected
                        ? 'border-[#FF5A1F] bg-[#FF5A1F]/15 text-[#FF7A45] ring-1 ring-[#FF5A1F]/40'
                        : 'border-[#27272A] bg-[#09090B] text-[#A1A1AA] hover:text-white hover:border-[#3F3F46]'
                    }`}
                  >
                    <span className="text-base">{info.icon}</span>
                    <span className="truncate">{info.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Step 3: Gwacheon Tori & 7-Day Exclude */}
          <div className="space-y-3 pt-4 border-t border-[#222226]">
            <div className="flex items-center justify-between">
              <label className="text-xs font-black text-[#A1A1AA] uppercase tracking-wider flex items-center gap-1.5">
                <CreditCard className="w-3.5 h-3.5 text-[#34D399]" />
                <span>3. 과천토리 & 최근 방문 필터</span>
              </label>
              <span className="text-[11px] font-extrabold px-2.5 py-0.5 rounded-full bg-[#06281E] text-[#34D399] border border-[#10B981]/40">
                💳 가맹점 {toriAvailableCount}곳
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => setToriMode('boost2x')}
                className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                  toriMode === 'boost2x'
                    ? 'border-[#10B981] bg-[#06281E]/80 ring-1 ring-[#10B981]/40'
                    : 'border-[#27272A] bg-[#09090B] hover:border-[#3F3F46]'
                }`}
              >
                <span className="text-xs font-black text-[#34D399] block">💳 2배 확률</span>
                <span className="text-[10px] text-[#A1A1AA] mt-0.5 block">토리 가맹점 우대</span>
              </button>

              <button
                type="button"
                onClick={() => setToriMode('only')}
                className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                  toriMode === 'only'
                    ? 'border-[#10B981] bg-[#06281E]/80 ring-1 ring-[#10B981]/40'
                    : 'border-[#27272A] bg-[#09090B] hover:border-[#3F3F46]'
                }`}
              >
                <span className="text-xs font-black text-[#34D399] block">✨ 가맹점만</span>
                <span className="text-[10px] text-[#A1A1AA] mt-0.5 block">토리 전용 대결</span>
              </button>

              <button
                type="button"
                onClick={() => setToriMode('all')}
                className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                  toriMode === 'all'
                    ? 'border-[#FF5A1F] bg-[#FF5A1F]/15 ring-1 ring-[#FF5A1F]/40'
                    : 'border-[#27272A] bg-[#09090B] hover:border-[#3F3F46]'
                }`}
              >
                <span className="text-xs font-black text-[#FAFAFA] block">🎲 전체 균등</span>
                <span className="text-[10px] text-[#A1A1AA] mt-0.5 block">모두 1배 확률</span>
              </button>
            </div>

            <label className="flex items-center justify-between p-3.5 rounded-2xl bg-[#09090B] border border-[#27272A] cursor-pointer hover:border-[#3F3F46] transition-colors">
              <div className="flex items-center gap-2.5">
                <CalendarCheck className="w-4 h-4 text-[#FF5A1F] shrink-0" />
                <div className="text-left">
                  <span className="text-xs font-extrabold text-[#FAFAFA] block">
                    최근 7일 내 방문한 식당 제외하기
                  </span>
                  <span className="text-[11px] text-[#71717A]">
                    일주일 이내 방문 실적이 저장된 식당을 대진표에서 제외합니다.
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {recentVisitedCount > 0 && (
                  <span className="text-[11px] font-extrabold px-2 py-0.5 rounded-full bg-[#FF5A1F]/15 text-[#FF7A45] border border-[#FF5A1F]/30">
                    -{recentVisitedCount}곳
                  </span>
                )}
                <input
                  type="checkbox"
                  checked={excludeRecent}
                  onChange={(e) => setExcludeRecent(e.target.checked)}
                  className="w-4 h-4 rounded border-[#3F3F46] bg-[#1A1A1F] text-[#FF5A1F] focus:ring-[#FF5A1F]"
                />
              </div>
            </label>
          </div>

          {/* Step 4: Custom Candidate */}
          <div className="space-y-2.5 pt-4 border-t border-[#222226]">
            <label className="text-xs font-black text-[#A1A1AA] block">
              4. 후보에 직접 메뉴 추가하기 (선택)
            </label>
            <form onSubmit={handleAddCustom} className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                placeholder="예: 회사 앞 해장국, 서브웨이"
                className="flex-1 bg-[#09090B] border border-[#27272A] rounded-xl px-3.5 py-2.5 text-xs text-[#FAFAFA] placeholder:text-[#71717A] focus:outline-none focus:border-[#FF5A1F]"
              />
              <div className="flex gap-2">
                <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#06281E] border border-[#10B981]/40 text-xs font-bold text-[#34D399] cursor-pointer shrink-0">
                  <input
                    type="checkbox"
                    checked={customIsTori}
                    onChange={(e) => setCustomIsTori(e.target.checked)}
                    className="rounded border-[#10B981]/50 bg-[#09090B] text-[#10B981] focus:ring-[#10B981]"
                  />
                  <span>💳 토리</span>
                </label>
                <button
                  type="submit"
                  className="bg-[#1A1A1F] hover:bg-[#27272A] text-white border border-[#3F3F46] px-4 py-2 rounded-xl text-xs font-extrabold flex items-center gap-1 transition-colors shrink-0 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>추가</span>
                </button>
              </div>
            </form>

            {customList.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {customList.map((c) => (
                  <span
                    key={c.id}
                    className="inline-flex items-center gap-1.5 bg-[#FF5A1F]/15 text-[#FF7A45] border border-[#FF5A1F]/35 text-xs font-bold px-2.5 py-1 rounded-full"
                  >
                    <span>{c.name}</span>
                    {c.isGwacheonTori && <span className="text-[10px] text-[#34D399] font-bold">(💳토리)</span>}
                    <button
                      type="button"
                      onClick={() => handleRemoveCustom(c.id)}
                      className="hover:text-white font-bold ml-1 cursor-pointer"
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          <button
            onClick={() => onStart(selectedRound, selectedCategory, customList, excludeRecent, toriMode)}
            className="w-full py-4 rounded-2xl original-orange-btn font-black text-base sm:text-lg flex items-center justify-center gap-2 cursor-pointer"
          >
            <Play className="w-5 h-5 fill-current" />
            <span>{selectedRound}강 대결 시작하기!</span>
          </button>
        </div>

        {/* RIGHT COLUMN: Live Bracket Pool Visual Preview */}
        <div className="lg:col-span-6 original-card rounded-3xl p-5 sm:p-6">
          <div className="flex items-center justify-between gap-2 pb-4 mb-4 border-b border-[#222226]">
            <div>
              <div className="flex items-center gap-2">
                <Flame className="w-4 h-4 text-[#FF5A1F] fill-[#FF5A1F]" />
                <h3 className="text-base sm:text-lg font-black text-[#FAFAFA]">
                  출전 대기 맛집 라인업
                </h3>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-extrabold bg-[#FF5A1F]/15 text-[#FF7A45] border border-[#FF5A1F]/35">
                  총 {liveCandidates.length}곳 중 {Math.min(selectedRound, Math.max(liveCandidates.length, 4))}곳 추첨
                </span>
              </div>
              <p className="text-xs text-[#71717A] mt-0.5">
                왼쪽에서 카테고리와 필터를 바꾸면 대진 후보가 실시간으로 업데이트됩니다.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {liveCandidates.map((menu) => (
              <div
                key={menu.id}
                className="rounded-2xl p-2.5 bg-[#09090B] border border-[#222226] hover:border-[#3F3F46] transition-all flex flex-col justify-between"
              >
                <div>
                  <div className="relative h-24 w-full rounded-xl overflow-hidden bg-[#1A1A1F] mb-2">
                    <img
                      src={menu.image}
                      alt={menu.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                      loading="lazy"
                      onError={(e) => {
                        e.currentTarget.src = 'https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&w=800&q=80';
                      }}
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent" />
                    {menu.isGwacheonTori && (
                      <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded-full bg-[#06281E]/95 text-[#34D399] border border-[#10B981]/40 text-[10px] font-extrabold">
                        {toriMode === 'boost2x' ? '💳 2X' : '💳 토리'}
                      </span>
                    )}
                    <span className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-[#09090B]/85 flex items-center justify-center text-xs">
                      {menu.emoji}
                    </span>
                  </div>
                  <h4 className="text-xs font-extrabold text-[#FAFAFA] line-clamp-1">
                    {menu.name}
                  </h4>
                  <p className="text-[10px] text-[#71717A] line-clamp-1 mt-0.5">
                    {menu.location || menu.tagline}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
