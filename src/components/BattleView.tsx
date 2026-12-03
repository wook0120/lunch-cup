import React, { useEffect } from 'react';
import type { MenuItem } from '../types';
import { Undo2, Swords, Flame, MapPin } from 'lucide-react';

interface BattleViewProps {
  roundName: string;
  matchIndex: number;
  totalMatches: number;
  candidateA: MenuItem;
  candidateB: MenuItem;
  onSelect: (winner: MenuItem) => void;
  canUndo: boolean;
  onUndo: () => void;
}

export const BattleView: React.FC<BattleViewProps> = ({
  roundName,
  matchIndex,
  totalMatches,
  candidateA,
  candidateB,
  onSelect,
  canUndo,
  onUndo,
}) => {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === '1') {
        onSelect(candidateA);
      } else if (e.key === 'ArrowRight' || e.key === '2') {
        onSelect(candidateB);
      } else if ((e.key === 'z' || e.key === 'Z') && (e.ctrlKey || e.metaKey) && canUndo) {
        onUndo();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [candidateA, candidateB, canUndo, onSelect, onUndo]);

  const progressPercent = Math.round(((matchIndex) / totalMatches) * 100);

  return (
    <div className="w-full max-w-6xl mx-auto flex flex-col items-center p-2 sm:p-4 select-none animate-fadeIn">
      {/* Top Match Progress Header */}
      <div className="w-full max-w-2xl flex items-center justify-between mb-3 px-1">
        <div className="flex items-center gap-2.5">
          <span className="original-orange-btn text-xs sm:text-sm px-4 py-1 rounded-full">
            {roundName}
          </span>
          <span className="text-[#A1A1AA] font-mono text-xs sm:text-sm font-black">
            MATCH {matchIndex + 1} / {totalMatches}
          </span>
        </div>

        <button
          onClick={onUndo}
          disabled={!canUndo}
          className="flex items-center gap-1.5 text-xs font-extrabold text-[#FAFAFA] hover:bg-[#1A1A1F] disabled:opacity-30 transition-all bg-[#121215] border border-[#27272A] px-3.5 py-1.5 rounded-full disabled:pointer-events-none cursor-pointer"
          title="이전 대결로 되돌리기 (Ctrl+Z)"
        >
          <Undo2 className="w-3.5 h-3.5 text-[#FF5A1F]" />
          <span>되돌리기</span>
        </button>
      </div>

      {/* Progress Bar */}
      <div className="w-full max-w-2xl bg-[#1A1A1F] h-2 rounded-full overflow-hidden mb-6 border border-[#27272A]">
        <div
          className="h-full bg-gradient-to-r from-[#FF4500] via-[#FF5A1F] to-[#FF9F1C] transition-all duration-300 rounded-full"
          style={{ width: `${progressPercent}%` }}
        />
      </div>

      {/* VS Battle Arena */}
      <div className="relative w-full grid grid-cols-1 md:grid-cols-2 gap-5 sm:gap-7 items-stretch">
        {/* Center Floating VS Emblem */}
        <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-20 pointer-events-none hidden md:flex items-center justify-center">
          <div className="w-16 h-16 rounded-full bg-[#09090B] p-1.5 shadow-2xl border border-[#27272A]">
            <div className="w-full h-full rounded-full original-orange-btn flex flex-col items-center justify-center text-white">
              <span className="font-black text-sm tracking-tighter leading-none">VS</span>
              <Swords className="w-3.5 h-3.5 text-white/90 mt-0.5" />
            </div>
          </div>
        </div>

        {/* CANDIDATE A */}
        <button
          onClick={() => onSelect(candidateA)}
          className="group relative flex flex-col rounded-3xl p-4 sm:p-6 original-card original-card-hover text-left focus:outline-none cursor-pointer"
        >
          <div className="relative w-full h-64 sm:h-80 rounded-2xl overflow-hidden bg-[#1A1A1F] border border-white/10 shadow-xl">
            <img
              src={candidateA.image}
              alt={candidateA.name}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
              loading="eager"
              onError={(e) => {
                e.currentTarget.src = 'https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&w=800&q=80';
              }}
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-black/20" />

            <span className="absolute top-3.5 left-3.5 bg-[#09090B]/90 backdrop-blur-md text-[#FAFAFA] border border-white/15 text-[11px] font-mono font-extrabold px-3 py-1 rounded-full shadow-md hidden sm:inline-block">
              1번 / ◀ 키
            </span>

            <span className="absolute top-3.5 right-3.5 w-11 h-11 rounded-full bg-[#09090B]/90 backdrop-blur-md border border-white/15 flex items-center justify-center text-2xl shadow-md">
              {candidateA.emoji}
            </span>
          </div>

          <div className="pt-5 flex-1 flex flex-col justify-between space-y-4">
            <div>
              <div className="flex items-center gap-1.5 flex-wrap mb-2">
                {candidateA.location && (
                  <div className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#1A1A1F] border border-[#27272A] text-[#FAFAFA] text-xs font-bold">
                    <MapPin className="w-3 h-3 text-[#FF5A1F] shrink-0" />
                    <span>{candidateA.location}</span>
                  </div>
                )}
                {candidateA.isGwacheonTori && (
                  <div className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#06281E] border border-[#10B981]/40 text-[#34D399] text-xs font-extrabold">
                    <span>💳 과천토리 가맹점</span>
                  </div>
                )}
              </div>
              <h3 className="text-xl sm:text-2xl font-black text-[#FAFAFA] group-hover:text-[#FF7A45] transition-colors tracking-tight">
                {candidateA.name}
              </h3>
              <p className="text-xs sm:text-sm text-[#A1A1AA] mt-1.5 line-clamp-2 leading-relaxed">
                {candidateA.tagline}
              </p>
            </div>

            <div className="pt-1">
              <div className="w-full py-3.5 rounded-2xl bg-[#1A1A1F] border border-[#27272A] group-hover:border-transparent group-hover:bg-gradient-to-r group-hover:from-[#FF4500] group-hover:via-[#FF5A1F] group-hover:to-[#FF8A00] text-[#FAFAFA] group-hover:text-white font-black text-sm text-center transition-all">
                이 맛집 선택하기
              </div>
            </div>
          </div>
        </button>

        {/* CANDIDATE B */}
        <button
          onClick={() => onSelect(candidateB)}
          className="group relative flex flex-col rounded-3xl p-4 sm:p-6 original-card original-card-hover text-left focus:outline-none cursor-pointer"
        >
          <div className="relative w-full h-64 sm:h-80 rounded-2xl overflow-hidden bg-[#1A1A1F] border border-white/10 shadow-xl">
            <img
              src={candidateB.image}
              alt={candidateB.name}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
              loading="eager"
              onError={(e) => {
                e.currentTarget.src = 'https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&w=800&q=80';
              }}
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-black/20" />

            <span className="absolute top-3.5 left-3.5 bg-[#09090B]/90 backdrop-blur-md text-[#FAFAFA] border border-white/15 text-[11px] font-mono font-extrabold px-3 py-1 rounded-full shadow-md hidden sm:inline-block">
              2번 / ▶ 키
            </span>

            <span className="absolute top-3.5 right-3.5 w-11 h-11 rounded-full bg-[#09090B]/90 backdrop-blur-md border border-white/15 flex items-center justify-center text-2xl shadow-md">
              {candidateB.emoji}
            </span>
          </div>

          <div className="pt-5 flex-1 flex flex-col justify-between space-y-4">
            <div>
              <div className="flex items-center gap-1.5 flex-wrap mb-2">
                {candidateB.location && (
                  <div className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#1A1A1F] border border-[#27272A] text-[#FAFAFA] text-xs font-bold">
                    <MapPin className="w-3 h-3 text-[#FF5A1F] shrink-0" />
                    <span>{candidateB.location}</span>
                  </div>
                )}
                {candidateB.isGwacheonTori && (
                  <div className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#06281E] border border-[#10B981]/40 text-[#34D399] text-xs font-extrabold">
                    <span>💳 과천토리 가맹점</span>
                  </div>
                )}
              </div>
              <h3 className="text-xl sm:text-2xl font-black text-[#FAFAFA] group-hover:text-[#FF7A45] transition-colors tracking-tight">
                {candidateB.name}
              </h3>
              <p className="text-xs sm:text-sm text-[#A1A1AA] mt-1.5 line-clamp-2 leading-relaxed">
                {candidateB.tagline}
              </p>
            </div>

            <div className="pt-1">
              <div className="w-full py-3.5 rounded-2xl bg-[#1A1A1F] border border-[#27272A] group-hover:border-transparent group-hover:bg-gradient-to-r group-hover:from-[#FF4500] group-hover:via-[#FF5A1F] group-hover:to-[#FF8A00] text-[#FAFAFA] group-hover:text-white font-black text-sm text-center transition-all">
                이 맛집 선택하기
              </div>
            </div>
          </div>
        </button>
      </div>

      {/* Mobile VS text */}
      <div className="mt-4 flex md:hidden items-center gap-2 text-xs font-extrabold text-[#FF7A45] bg-[#FF5A1F]/15 px-3.5 py-1.5 rounded-full border border-[#FF5A1F]/35">
        <Flame className="w-3.5 h-3.5 text-[#FF5A1F]" />
        <span>마음에 드는 카드를 터치하세요</span>
      </div>
    </div>
  );
};
