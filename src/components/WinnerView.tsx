import React, { useState } from 'react';
import type { MenuItem } from '../types';
import { Trophy, MapPin, Share2, RotateCcw, Check, ExternalLink, Sparkles, CalendarCheck, PenLine } from 'lucide-react';

interface WinnerViewProps {
  winner: MenuItem;
  onRestart: () => void;
  onRecordVisit: (menu: MenuItem) => Promise<boolean>;
  onGoToHistory: () => void;
}

export const WinnerView: React.FC<WinnerViewProps> = ({
  winner,
  onRestart,
  onRecordVisit,
  onGoToHistory,
}) => {
  const [copied, setCopied] = useState(false);
  const [recorded, setRecorded] = useState(false);
  const [isRecording, setIsRecording] = useState(false);

  const storeName = winner.name.includes('-')
    ? winner.name.split('-')[0].trim()
    : winner.name.split('(')[0].trim();
  const fullSearchQuery = `과천 ${storeName}`;

  const naverMapUrl = `https://map.naver.com/p/search/${encodeURIComponent(fullSearchQuery)}`;
  const kakaoMapUrl = `https://map.kakao.com/link/search/${encodeURIComponent(fullSearchQuery)}`;

  const handleRecordWinner = async () => {
    if (recorded || isRecording) return;
    setIsRecording(true);
    const saved = await onRecordVisit(winner);
    setIsRecording(false);
    if (saved) setRecorded(true);
  };

  const handleShare = async () => {
    const locText = winner.location ? ` (${winner.location})` : '';
    const toriText = winner.isGwacheonTori ? ' [💳과천토리 가맹점]' : '';
    const text = `🏆 [지정타 점심 월드컵 1위!]\n오늘의 추천 점심 메뉴는 "${winner.name}"${locText}${toriText} ${winner.emoji} 로 결정되었습니다!\n\n오늘 점심 같이 가실 분?! 🙋‍♂️`;

    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // fallback
    }
  };

  return (
    <div className="w-full max-w-2xl mx-auto p-3 sm:p-6 text-center animate-fadeIn">
      {/* Trophy Header */}
      <div className="relative inline-block mb-3">
        <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-full original-orange-btn p-1 mx-auto flex items-center justify-center animate-bounce">
          <Trophy className="w-10 h-10 sm:w-12 sm:h-12 text-white" />
        </div>
      </div>

      <div className="space-y-2 mb-6">
        <div className="flex items-center justify-center gap-2 flex-wrap">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FF5A1F]/15 text-[#FF9F1C] text-xs font-extrabold border border-[#FF5A1F]/40">
            <Sparkles className="w-3.5 h-3.5" />
            <span>오늘의 최종 1위 챔피언 메뉴</span>
          </div>
          {winner.location && (
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#1A1A1F] text-[#FAFAFA] text-xs font-bold border border-[#27272A]">
              <MapPin className="w-3.5 h-3.5 text-[#FF5A1F]" />
              <span>{winner.location}</span>
            </div>
          )}
          {winner.isGwacheonTori && (
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#06281E] text-[#34D399] text-xs font-extrabold border border-[#10B981]/40">
              <span>💳 과천토리 가맹점</span>
            </div>
          )}
        </div>
        <h2 className="text-3xl sm:text-5xl font-black text-[#FAFAFA] tracking-tight pt-1">
          {winner.name} {winner.emoji}
        </h2>
        <p className="text-sm sm:text-base text-[#A1A1AA] max-w-lg mx-auto pt-1 font-medium">
          "{winner.tagline}"
        </p>
      </div>

      {/* Winner Card Container */}
      <div className="bg-[#121215] border-2 border-[#FF5A1F] shadow-[0_0_45px_-10px_rgba(255,90,31,0.4)] rounded-3xl overflow-hidden mb-8 p-4 sm:p-6">
        <div className="relative h-64 sm:h-80 w-full rounded-2xl overflow-hidden bg-[#1A1A1F] border border-white/10 shadow-xl">
          <img
            src={winner.image}
            alt={winner.name}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
            onError={(e) => {
              e.currentTarget.src = 'https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&w=800&q=80';
            }}
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent" />
          <div className="absolute bottom-4 left-5 right-5 text-left">
            <span className="inline-block text-[11px] uppercase tracking-wider font-black original-orange-btn px-3 py-0.5 rounded-full mb-1.5">
              #DECISION COMPLETED
            </span>
            <div className="text-xl sm:text-2xl font-black text-white">
              오늘 점심 고민 끝!
            </div>
          </div>
        </div>

        {/* Action Buttons inside Card */}
        <div className="pt-6 space-y-4">
          <button
            onClick={handleRecordWinner}
            disabled={recorded || isRecording}
            className={`w-full py-4 px-4 rounded-2xl font-black text-sm sm:text-base flex items-center justify-center gap-2 transition-all cursor-pointer ${
              recorded
                ? 'bg-[#06281E] border border-[#10B981]/50 text-[#34D399] cursor-default'
                : 'original-orange-btn'
            }`}
          >
            {recorded ? (
              <>
                <Check className="w-5 h-5 text-[#34D399]" />
                <span>오늘의 점심 방문 실적으로 저장 완료!</span>
              </>
            ) : (
              <>
                <CalendarCheck className="w-5 h-5" />
                <span>{isRecording ? '방문 기록 저장 중...' : '오늘 점심 여기로 확정! (실적 저장)'}</span>
              </>
            )}
          </button>

          <div className="text-xs text-[#A1A1AA] font-semibold pt-1">
            내 주변에서 바로 맛집 위치를 확인해 보세요
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <a
              href={naverMapUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-[#03C75A] hover:bg-[#02b351] text-white font-bold text-xs sm:text-sm shadow-sm transition-all"
            >
              <MapPin className="w-4 h-4" />
              <span>네이버 지도에서 맛집 찾기</span>
              <ExternalLink className="w-3 h-3 opacity-80" />
            </a>

            <a
              href={kakaoMapUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-[#FEE500] hover:bg-[#fada0a] text-[#111827] font-extrabold text-xs sm:text-sm shadow-sm transition-all"
            >
              <MapPin className="w-4 h-4" />
              <span>카카오맵에서 맛집 찾기</span>
              <ExternalLink className="w-3 h-3 opacity-80" />
            </a>
          </div>

          <button
            onClick={handleShare}
            className="w-full py-3 px-4 rounded-xl bg-[#1A1A1F] hover:bg-[#24242B] text-[#FAFAFA] border border-[#27272A] font-bold text-xs sm:text-sm flex items-center justify-center gap-2 transition-all cursor-pointer"
          >
            {copied ? (
              <>
                <Check className="w-4 h-4 text-[#34D399]" />
                <span className="text-[#34D399]">점심 초대 메시지가 복사되었습니다! (Ctrl+V)</span>
              </>
            ) : (
              <>
                <Share2 className="w-4 h-4 text-[#FF7A45]" />
                <span>점심 파티원 소집용 메시지 복사</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Bottom buttons */}
      <div className="flex flex-wrap items-center justify-center gap-3">
        <button
          onClick={onRestart}
          className="inline-flex items-center gap-2 px-5 py-3 rounded-full bg-[#121215] hover:bg-[#1A1A1F] text-[#FAFAFA] border border-[#27272A] font-bold text-xs sm:text-sm transition-all cursor-pointer"
        >
          <RotateCcw className="w-4 h-4 text-[#FF5A1F]" />
          <span>다른 메뉴로 다시 대결하기</span>
        </button>

        <button
          onClick={onGoToHistory}
          className="inline-flex items-center gap-2 px-5 py-3 rounded-full bg-[#FF5A1F]/15 hover:bg-[#FF5A1F]/25 text-[#FF7A45] border border-[#FF5A1F]/35 font-bold text-xs sm:text-sm transition-all cursor-pointer"
        >
          <PenLine className="w-4 h-4" />
          <span>결과가 맘에 안 들면? 다른 방문 식당 직접 기록</span>
        </button>
      </div>
    </div>
  );
};
