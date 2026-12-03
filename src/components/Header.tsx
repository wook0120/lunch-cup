import React from 'react';
import { Trophy, Dices, Volume2, VolumeX, RefreshCw, Settings, CalendarCheck, Flame } from 'lucide-react';

interface HeaderProps {
  mode: 'tournament' | 'roulette' | 'history' | 'manage';
  onModeChange: (mode: 'tournament' | 'roulette' | 'history' | 'manage') => void;
  onReset: () => void;
  soundEnabled: boolean;
  onToggleSound: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  mode,
  onModeChange,
  onReset,
  soundEnabled,
  onToggleSound,
}) => {
  return (
    <header className="w-full border-b border-[#222226] bg-[#09090B]/90 backdrop-blur-xl sticky top-0 z-40">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        {/* Brand Identity */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              onClick={onReset}
              className="w-10 h-10 rounded-2xl original-orange-btn flex items-center justify-center text-xl cursor-pointer"
              title="처음으로 돌아가기"
            >
              <Flame className="w-5 h-5 text-white fill-white" />
            </button>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base sm:text-xl font-black tracking-tight flex items-center gap-2 text-[#FAFAFA]">
                  <span>지정타</span>
                  <span className="bg-gradient-to-r from-[#FF5A1F] to-[#FF9F1C] bg-clip-text text-transparent">
                    점심 월드컵
                  </span>
                </h1>
                <span className="text-[10px] font-black uppercase tracking-wider bg-[#FF5A1F]/15 text-[#FF7A45] border border-[#FF5A1F]/35 px-2.5 py-0.5 rounded-full hidden md:inline-block">
                  GWACHEON LIVE
                </span>
              </div>
              <p className="text-[11px] text-[#71717A] hidden lg:block">
                과천지식정보타운 실존 맛집 큐레이션 & 1초 룰렛
              </p>
            </div>
          </div>

          {/* Mobile utility controls */}
          <div className="flex sm:hidden items-center gap-1.5">
            <button
              onClick={onToggleSound}
              className={`p-2 rounded-full border text-xs transition-colors ${
                soundEnabled
                  ? 'bg-[#FF5A1F]/15 border-[#FF5A1F]/40 text-[#FF7A45]'
                  : 'bg-[#121215] border-[#27272A] text-[#A1A1AA] hover:text-white'
              }`}
              title={soundEnabled ? '효과음 켜짐' : '효과음 꺼짐'}
            >
              {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            </button>
            <button
              onClick={onReset}
              className="p-2 rounded-full border border-[#27272A] bg-[#121215] text-[#A1A1AA] hover:text-white hover:bg-[#1A1A1F] transition-colors"
              title="월드컵 처음부터 다시하기"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Mode Switcher (Sleek Carbon Pill Dock) & Desktop Controls */}
        <div className="flex items-center justify-between sm:justify-end gap-2.5">
          <div className="w-full sm:w-auto flex items-center justify-between sm:justify-start bg-[#121215] border border-[#27272A] p-1 rounded-full">
            <button
              onClick={() => onModeChange('roulette')}
              className={`flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-3.5 sm:px-4 py-2 rounded-full text-xs font-extrabold transition-all cursor-pointer ${
                mode === 'roulette'
                  ? 'original-orange-btn'
                  : 'text-[#A1A1AA] hover:text-white hover:bg-[#1A1A1F]'
              }`}
            >
              <Dices className="w-3.5 h-3.5" />
              <span>1초 룰렛</span>
            </button>

            <button
              onClick={() => onModeChange('tournament')}
              className={`flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-3.5 sm:px-4 py-2 rounded-full text-xs font-extrabold transition-all cursor-pointer ${
                mode === 'tournament'
                  ? 'original-orange-btn'
                  : 'text-[#A1A1AA] hover:text-white hover:bg-[#1A1A1F]'
              }`}
            >
              <Trophy className="w-3.5 h-3.5" />
              <span>토너먼트</span>
            </button>

            <button
              onClick={() => onModeChange('history')}
              className={`flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-3.5 sm:px-4 py-2 rounded-full text-xs font-extrabold transition-all cursor-pointer ${
                mode === 'history'
                  ? 'original-orange-btn'
                  : 'text-[#A1A1AA] hover:text-white hover:bg-[#1A1A1F]'
              }`}
            >
              <CalendarCheck className="w-3.5 h-3.5" />
              <span>방문 기록</span>
            </button>

            <button
              onClick={() => onModeChange('manage')}
              className={`flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-3.5 sm:px-4 py-2 rounded-full text-xs font-extrabold transition-all cursor-pointer ${
                mode === 'manage'
                  ? 'original-orange-btn'
                  : 'text-[#A1A1AA] hover:text-white hover:bg-[#1A1A1F]'
              }`}
            >
              <Settings className="w-3.5 h-3.5" />
              <span>음식점 관리</span>
            </button>
          </div>

          {/* Desktop Sound & Reset Controls */}
          <div className="hidden sm:flex items-center gap-2">
            <button
              onClick={onToggleSound}
              className={`p-2.5 rounded-full border text-xs transition-all cursor-pointer ${
                soundEnabled
                  ? 'bg-[#FF5A1F]/15 border-[#FF5A1F]/40 text-[#FF7A45]'
                  : 'bg-[#121215] border-[#27272A] text-[#A1A1AA] hover:text-white hover:bg-[#1A1A1F]'
              }`}
              title={soundEnabled ? '효과음 켜짐' : '효과음 꺼짐'}
            >
              {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            </button>

            <button
              onClick={onReset}
              className="p-2.5 rounded-full border border-[#27272A] bg-[#121215] text-[#A1A1AA] hover:text-white hover:bg-[#1A1A1F] transition-all cursor-pointer"
              title="월드컵 처음부터 다시하기"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </header>
  );
};
