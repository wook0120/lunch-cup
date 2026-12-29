import { useState, useCallback, useEffect, useMemo } from 'react';
import type { User } from 'firebase/auth';
import { onAuthStateChanged, signInWithPopup, signInWithRedirect, getRedirectResult, signOut } from 'firebase/auth';
import { auth, googleProvider } from './lib/firebase';
import type { FoodCategory, TournamentRound, MenuItem, MatchHistory, VisitRecord, VisitSource, ToriFilterMode } from './types';
import { INITIAL_MENUS } from './data/menus';
import { Header } from './components/Header';
import { SetupModal } from './components/SetupModal';
import { BattleView } from './components/BattleView';
import { WinnerView } from './components/WinnerView';
import { RouletteView } from './components/RouletteView';
import { ManageView } from './components/ManageView';
import { HistoryView } from './components/HistoryView';
import { getUserMenus } from './services/menuService';
import {
  getVisitsFromFirestore,
  createVisitRecordFromMenu,
  saveVisitToFirestore,
  isVisitedWithinDays,
  confirmDuplicateBeforeSave,
  checkLegacyVisitsCount,
  migrateLegacyVisitsToUser,
} from './services/visitService';
import { playBattleSelect, playWinnerFanfare } from './utils/sound';
import confetti from 'canvas-confetti';

export function App() {
  const [mode, setMode] = useState<'tournament' | 'roulette' | 'history' | 'manage'>('roulette');
  const [gameState, setGameState] = useState<'setup' | 'battle' | 'winner'>('setup');
  const [soundEnabled, setSoundEnabled] = useState(true);

  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [menus, setMenus] = useState<MenuItem[]>(INITIAL_MENUS);
  const [excludedMasterIds, setExcludedMasterIds] = useState<string[]>([]);
  const [includedCatalogIds, setIncludedCatalogIds] = useState<string[]>([]);
  const [visits, setVisits] = useState<VisitRecord[]>([]);
  const [legacyVisitsCount, setLegacyVisitsCount] = useState(0);
  const [dataRefreshTick, setDataRefreshTick] = useState(0);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    getRedirectResult(auth).catch((error) => {
      console.error('Google redirect sign-in failed:', error);
    });
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (!authReady) return;
    let active = true;
    setIsLoading(true);

    Promise.all([
      getUserMenus(user?.uid),
      getVisitsFromFirestore(user?.uid),
      user?.uid ? checkLegacyVisitsCount(user.uid) : Promise.resolve(0),
    ]).then(([menuResult, fetchedVisits, legacyCount]) => {
      if (!active) return;
      setMenus(menuResult.menus);
      setExcludedMasterIds(menuResult.excludedMasterIds);
      setIncludedCatalogIds(menuResult.includedCatalogIds);
      setVisits(fetchedVisits);
      setLegacyVisitsCount(legacyCount);
      setIsLoading(false);
    });

    return () => {
      active = false;
    };
  }, [authReady, user?.uid, dataRefreshTick]);

  const handleLogin = useCallback(async () => {
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error: unknown) {
      const authError = error as { code?: string; message?: string };
      console.error('Google sign-in failed:', authError);

      if (
        authError?.code === 'auth/popup-blocked' ||
        authError?.code === 'auth/operation-not-supported-in-this-environment'
      ) {
        await signInWithRedirect(auth, googleProvider);
        return;
      }

      if (authError?.code === 'auth/operation-not-allowed') {
        alert(
          'Firebase 콘솔에서 Google 로그인이 아직 활성화되지 않았습니다.\n(Authentication → Sign-in method → Google 사용 설정을 켜주세요)'
        );
        return;
      }

      if (authError?.code === 'auth/unauthorized-domain') {
        alert(
          `허용되지 않은 도메인입니다 (${window.location.hostname}).\nFirebase 콘솔 Authentication → Settings → 승인된 도메인에 추가해 주세요.`
        );
        return;
      }

      alert(
        `Google 로그인 오류 (${authError?.code || 'unknown'}): ${authError?.message || '팝업 차단 해제 후 다시 시도해 주세요.'}`
      );
    }
  }, []);

  const handleLogout = useCallback(async () => {
    if (!window.confirm('로그아웃 하시겠습니까?')) return;
    await signOut(auth);
  }, []);

  const handleMigrateLegacyVisits = useCallback(async (): Promise<number> => {
    if (!user?.uid) return 0;
    const { migratedCount, visits: updatedVisits } = await migrateLegacyVisitsToUser(user.uid);
    setVisits(updatedVisits);
    setLegacyVisitsCount(0);
    return migratedCount;
  }, [user?.uid]);

  // Tournament states
  const [currentRound, setCurrentRound] = useState<number>(16);
  const [currentCandidates, setCurrentCandidates] = useState<MenuItem[]>([]);
  const [nextRoundCandidates, setNextRoundCandidates] = useState<MenuItem[]>([]);
  const [matchIndex, setMatchIndex] = useState<number>(0);
  const [history, setHistory] = useState<MatchHistory[]>([]);
  const [winner, setWinner] = useState<MenuItem | null>(null);
  const [rouletteWinner, setRouletteWinner] = useState<MenuItem | null>(null);
  const [previousMode, setPreviousMode] = useState<'tournament' | 'roulette' | null>(null);

  const recentVisitedCount = useMemo(
    () => menus.filter((m) => isVisitedWithinDays(m, visits, 7)).length,
    [menus, visits]
  );

  const toriAvailableCount = useMemo(
    () => menus.filter((m) => m.isGwacheonTori).length,
    [menus]
  );

  const handleAddVisit = useCallback(
    (newVisit: VisitRecord) => {
      const storageKey = user?.uid ? `lunch-cup-visits-${user.uid}` : 'lunch-cup-visits-guest';
      setVisits((prev) => {
        const updated = [newVisit, ...prev].sort((a, b) => {
          if (a.visitDate !== b.visitDate) return b.visitDate.localeCompare(a.visitDate);
          return b.createdAt - a.createdAt;
        });
        localStorage.setItem(storageKey, JSON.stringify(updated));
        return updated;
      });
    },
    [user?.uid]
  );

  const handleDeleteVisit = useCallback(
    (id: string) => {
      const storageKey = user?.uid ? `lunch-cup-visits-${user.uid}` : 'lunch-cup-visits-guest';
      setVisits((prev) => {
        const updated = prev.filter((v) => v.id !== id);
        localStorage.setItem(storageKey, JSON.stringify(updated));
        return updated;
      });
    },
    [user?.uid]
  );

  const handleRecordVisitFromMenu = useCallback(
    async (menu: MenuItem, source: VisitSource): Promise<boolean> => {
      if (!user) {
        if (window.confirm('나만의 방문 실적을 계정에 저장하려면 Google 로그인이 필요합니다.\n지금 로그인하시겠습니까?')) {
          await handleLogin();
        }
        return false;
      }
      const record = createVisitRecordFromMenu(menu, source);
      const shouldSave = confirmDuplicateBeforeSave(visits, {
        visitDate: record.visitDate,
        storeId: menu.id,
        storeName: menu.name,
      });
      if (!shouldSave) return false;
      await saveVisitToFirestore(record, user.uid);
      handleAddVisit(record);
      return true;
    },
    [user, visits, handleAddVisit, handleLogin]
  );

  // Shuffle array helper
  const shuffle = <T,>(arr: T[]): T[] => {
    const copy = [...arr];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  };

  // Weighted sampling without replacement: Gwacheon Tori stores have weight 2 when boost2x is active
  const sampleWeighted = (items: MenuItem[], count: number, boostTori: boolean): MenuItem[] => {
    const remaining = [...items];
    const result: MenuItem[] = [];

    while (result.length < count && remaining.length > 0) {
      if (!boostTori) {
        const idx = Math.floor(Math.random() * remaining.length);
        result.push(remaining.splice(idx, 1)[0]);
        continue;
      }

      const weights = remaining.map((m) => (m.isGwacheonTori ? 2 : 1));
      const totalWeight = weights.reduce((acc, w) => acc + w, 0);
      let r = Math.random() * totalWeight;
      let pickedIndex = 0;

      for (let i = 0; i < remaining.length; i++) {
        r -= weights[i];
        if (r <= 0) {
          pickedIndex = i;
          break;
        }
      }
      result.push(remaining.splice(pickedIndex, 1)[0]);
    }

    return shuffle(result);
  };

  const handleStartTournament = useCallback((
    requestedRound: TournamentRound,
    category: FoodCategory,
    customMenus: MenuItem[],
    excludeRecent: boolean,
    toriMode: ToriFilterMode = 'boost2x'
  ) => {
    const baseMenus = excludeRecent
      ? menus.filter((m) => !isVisitedWithinDays(m, visits, 7))
      : [...menus];

    let pool = category === 'all'
      ? [...baseMenus]
      : baseMenus.filter((m) => m.category === category);

    if (toriMode === 'only') {
      pool = pool.filter((m) => m.isGwacheonTori);
    }

    const filteredCustom =
      toriMode === 'only' ? customMenus.filter((m) => m.isGwacheonTori) : customMenus;
    pool = [...filteredCustom, ...pool];

    let targetSize = requestedRound;
    if (pool.length < targetSize) {
      if (pool.length >= 16) targetSize = 16;
      else if (pool.length >= 8) targetSize = 8;
      else if (pool.length >= 4) targetSize = 4;
      else if (pool.length >= 2 && toriMode === 'only') {
        targetSize = 2;
      } else {
        const extraNonVisited = baseMenus
          .filter((m) => (toriMode === 'only' ? m.isGwacheonTori : true))
          .filter((m) => !pool.find((p) => p.id === m.id));
        pool = [...pool, ...extraNonVisited];
        if (pool.length < 4) {
          const extraAll = menus
            .filter((m) => !pool.find((p) => p.id === m.id))
            .sort((a, b) => Number(Boolean(b.isGwacheonTori)) - Number(Boolean(a.isGwacheonTori)));
          pool = [...pool, ...extraAll];
        }
        targetSize = pool.length >= 4 ? 4 : (pool.length as TournamentRound);
      }
    }

    const selectedCandidates = sampleWeighted(pool, targetSize, toriMode === 'boost2x');

    setCurrentRound(targetSize);
    setCurrentCandidates(selectedCandidates);
    setNextRoundCandidates([]);
    setMatchIndex(0);
    setHistory([]);
    setWinner(null);
    setGameState('battle');
  }, [menus, visits]);

  const handleSelectWinner = useCallback((chosenItem: MenuItem) => {
    if (soundEnabled) playBattleSelect();

    setHistory((prev) => [
      ...prev,
      {
        round: currentRound,
        matchIndex,
        currentRoundItems: [...currentCandidates],
        nextRoundItems: [...nextRoundCandidates],
      },
    ]);

    const updatedNextRound = [...nextRoundCandidates, chosenItem];
    const totalMatchesInRound = currentCandidates.length / 2;

    if (matchIndex + 1 < totalMatchesInRound) {
      setNextRoundCandidates(updatedNextRound);
      setMatchIndex((prev) => prev + 1);
    } else {
      if (updatedNextRound.length === 1) {
        const champion = updatedNextRound[0];
        setWinner(champion);
        setGameState('winner');

        if (soundEnabled) playWinnerFanfare();

        try {
          confetti({
            particleCount: 100,
            spread: 90,
            origin: { y: 0.55 },
            colors: ['#FF5A1F', '#FF9F1C', '#FF4500', '#10B981', '#FDE047'],
          });
        } catch {
          // ignore
        }
      } else {
        const nextRoundSize = updatedNextRound.length;
        setCurrentRound(nextRoundSize);
        setCurrentCandidates(updatedNextRound);
        setNextRoundCandidates([]);
        setMatchIndex(0);
      }
    }
  }, [currentCandidates, currentRound, matchIndex, nextRoundCandidates, soundEnabled]);

  const handleUndo = useCallback(() => {
    if (history.length === 0) return;
    const last = history[history.length - 1];
    setHistory((prev) => prev.slice(0, -1));

    setCurrentRound(last.round);
    setMatchIndex(last.matchIndex);
    setCurrentCandidates(last.currentRoundItems);
    setNextRoundCandidates(last.nextRoundItems);
    setGameState('battle');
    setWinner(null);
  }, [history]);

  const handleReset = useCallback(() => {
    setGameState('setup');
    setWinner(null);
    setHistory([]);
  }, []);

  const getRoundDisplayName = (r: number): string => {
    if (r === 2) return '결승전 (FINAL)';
    if (r === 4) return '준결승 4강';
    return `${r}강 토너먼트`;
  };

  const totalMatchesInCurrentRound = currentCandidates.length / 2;
  const candidateA = currentCandidates[matchIndex * 2];
  const candidateB = currentCandidates[matchIndex * 2 + 1];

  const pendingResult = useMemo(() => {
    if (previousMode === 'tournament' && winner) {
      return { menu: winner, source: 'tournament' as const };
    }
    if (previousMode === 'roulette' && rouletteWinner) {
      return { menu: rouletteWinner, source: 'roulette' as const };
    }
    if (winner) {
      return { menu: winner, source: 'tournament' as const };
    }
    if (rouletteWinner) {
      return { menu: rouletteWinner, source: 'roulette' as const };
    }
    return null;
  }, [previousMode, winner, rouletteWinner]);

  const backTargetMode = useMemo<'tournament' | 'roulette' | null>(() => {
    if (previousMode) return previousMode;
    if (winner || gameState === 'battle') return 'tournament';
    if (rouletteWinner) return 'roulette';
    return null;
  }, [previousMode, winner, gameState, rouletteWinner]);

  const backLabel = useMemo(() => {
    if (backTargetMode === 'tournament') {
      if (gameState === 'winner' && winner) return `월드컵 우승 (${winner.name}) 화면으로 돌아가기`;
      if (gameState === 'battle') return '진행 중인 월드컵으로 돌아가기';
      return '점심 월드컵으로 돌아가기';
    }
    if (backTargetMode === 'roulette') {
      if (rouletteWinner) return `1초 룰렛 당첨 (${rouletteWinner.name}) 화면으로 돌아가기`;
      return '1초 룰렛 화면으로 돌아가기';
    }
    return '이전 화면으로 돌아가기';
  }, [backTargetMode, gameState, winner, rouletteWinner]);

  return (
    <div className="min-h-screen bg-[#09090B] text-[#FAFAFA] flex flex-col font-sans selection:bg-[#FF5A1F] selection:text-white">
      <Header
        mode={mode}
        onModeChange={(m) => {
          if (m === 'history' && (mode === 'tournament' || mode === 'roulette')) {
            setPreviousMode(mode);
          }
          setMode(m);
        }}
        onReset={handleReset}
        soundEnabled={soundEnabled}
        onToggleSound={() => setSoundEnabled((prev) => !prev)}
        user={user}
        onLogin={handleLogin}
        onLogout={handleLogout}
      />

      <main className="flex-1 flex flex-col items-center justify-start py-6 px-3 sm:px-6 relative bg-[radial-gradient(80%_35%_at_50%_0%,rgba(255,90,31,0.16),transparent_70%)]">
        {isLoading ? (
          <div className="absolute inset-0 flex items-center justify-center bg-[#09090B]/85 backdrop-blur-sm z-50">
            <div className="animate-spin rounded-full h-11 w-11 border-2 border-[#27272A] border-t-[#FF5A1F]"></div>
          </div>
        ) : mode === 'manage' ? (
          <ManageView
            menus={menus}
            onUpdateMenus={setMenus}
            user={user}
            onLogin={handleLogin}
            excludedMasterIds={excludedMasterIds}
            onUpdateExcludedIds={setExcludedMasterIds}
            includedCatalogIds={includedCatalogIds}
            onUpdateIncludedIds={setIncludedCatalogIds}
          />
        ) : mode === 'history' ? (
          <HistoryView
            menus={menus}
            visits={visits}
            onAddVisit={handleAddVisit}
            onDeleteVisit={handleDeleteVisit}
            onBack={() => setMode(backTargetMode || 'roulette')}
            backLabel={backLabel}
            pendingResult={pendingResult}
            user={user}
            onLogin={handleLogin}
            legacyVisitsCount={legacyVisitsCount}
            onMigrateLegacyVisits={handleMigrateLegacyVisits}
            onDataImported={() => setDataRefreshTick((prev) => prev + 1)}
          />
        ) : mode === 'roulette' ? (
          <RouletteView
            menus={menus}
            visits={visits}
            soundEnabled={soundEnabled}
            winner={rouletteWinner}
            onWinnerChange={setRouletteWinner}
            onRecordVisit={(menu) => handleRecordVisitFromMenu(menu, 'roulette')}
            onGoToHistory={() => {
              setPreviousMode('roulette');
              setMode('history');
            }}
          />
        ) : (
          <>
            {gameState === 'setup' && (
              <SetupModal
                menus={menus}
                visits={visits}
                totalAvailable={menus.length}
                toriAvailableCount={toriAvailableCount}
                recentVisitedCount={recentVisitedCount}
                onStart={handleStartTournament}
              />
            )}

            {gameState === 'battle' && candidateA && candidateB && (
              <BattleView
                roundName={getRoundDisplayName(currentRound)}
                matchIndex={matchIndex}
                totalMatches={totalMatchesInCurrentRound}
                candidateA={candidateA}
                candidateB={candidateB}
                onSelect={handleSelectWinner}
                canUndo={history.length > 0}
                onUndo={handleUndo}
              />
            )}

            {gameState === 'winner' && winner && (
              <WinnerView
                winner={winner}
                onRestart={handleReset}
                onRecordVisit={(menu) => handleRecordVisitFromMenu(menu, 'tournament')}
                onGoToHistory={() => {
                  setPreviousMode('tournament');
                  setMode('history');
                }}
              />
            )}
          </>
        )}
      </main>

      <footer className="border-t border-[#1F1F23] bg-[#09090B] py-4 text-center text-xs text-[#71717A]">
        점심메뉴 이상형 월드컵 & 1초 룰렛 • Gwacheon Lunch Cup
      </footer>
    </div>
  );
}

export default App;
