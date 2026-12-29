import React, { useState, useMemo, useRef } from 'react';
import type { User } from 'firebase/auth';
import {
  CalendarCheck,
  Plus,
  Trash2,
  Trophy,
  Dices,
  PenLine,
  MapPin,
  Sparkles,
  Store,
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Check,
  LogIn,
  Download,
  Upload,
} from 'lucide-react';
import type { MenuItem, VisitRecord, FoodCategory } from '../types';
import { CATEGORY_LABELS } from '../data/menus';
import {
  getTodayDateString,
  createVisitRecordFromMenu,
  saveVisitToFirestore,
  deleteVisitFromFirestore,
  checkDuplicateVisit,
  confirmDuplicateBeforeSave,
  isSameStore,
} from '../services/visitService';
import {
  exportUserAccountData,
  importUserAccountData,
  parseAccountBackupJson,
} from '../services/accountBackupService';

interface HistoryViewProps {
  menus: MenuItem[];
  visits: VisitRecord[];
  onAddVisit: (visit: VisitRecord) => void;
  onDeleteVisit: (id: string) => void;
  onBack?: () => void;
  backLabel?: string;
  pendingResult?: { menu: MenuItem; source: 'tournament' | 'roulette' } | null;
  user: User | null;
  onLogin: () => void;
  legacyVisitsCount: number;
  onMigrateLegacyVisits: () => Promise<number>;
  onDataImported?: () => void;
}

export const HistoryView: React.FC<HistoryViewProps> = ({
  menus,
  visits,
  onAddVisit,
  onDeleteVisit,
  onBack,
  backLabel,
  pendingResult,
  user,
  onLogin,
  legacyVisitsCount,
  onMigrateLegacyVisits,
  onDataImported,
}) => {
  const [inputMode, setInputMode] = useState<'master' | 'custom'>('master');
  const [selectedStoreId, setSelectedStoreId] = useState<string>(menus[0]?.id || '');
  const [customStoreName, setCustomStoreName] = useState('');
  const [customCategory, setCustomCategory] = useState<FoodCategory>('korean');
  const [customLocation, setCustomLocation] = useState('');
  const [customIsTori, setCustomIsTori] = useState(true);
  const [visitDate, setVisitDate] = useState<string>(getTodayDateString());
  const [memo, setMemo] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [pendingSaved, setPendingSaved] = useState(false);
  const [pendingDuplicateConfirm, setPendingDuplicateConfirm] = useState<{
    record: VisitRecord;
    message: string;
  } | null>(null);
  const [saveSuccessMessage, setSaveSuccessMessage] = useState<string | null>(null);
  const [isMigrating, setIsMigrating] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const importFileInputRef = useRef<HTMLInputElement | null>(null);

  const categories = (Object.keys(CATEGORY_LABELS) as FoodCategory[]).filter(
    (c) => c !== 'all'
  );

  // Set of active master store IDs to check if a historical store was deleted
  const activeMasterIds = useMemo(() => new Set(menus.map((m) => m.id)), [menus]);

  // Top visited restaurants
  const topStores = useMemo(() => {
    const counts: Record<string, { name: string; emoji: string; count: number }> = {};
    visits.forEach((v) => {
      const key = v.storeName.trim();
      if (!counts[key]) {
        counts[key] = { name: key, emoji: v.emoji || '🍽️', count: 0 };
      }
      counts[key].count += 1;
    });
    return Object.values(counts)
      .sort((a, b) => b.count - a.count)
      .slice(0, 3);
  }, [visits]);

  // Real-time duplicate check for manual form
  const currentTargetStore = useMemo(() => {
    if (inputMode === 'master') {
      const targetMenu = menus.find((m) => m.id === selectedStoreId) || menus[0];
      return targetMenu
        ? { storeId: targetMenu.id, storeName: targetMenu.name }
        : { storeName: '' };
    }
    return { storeName: customStoreName.trim() };
  }, [inputMode, menus, selectedStoreId, customStoreName]);

  const liveDuplicateCheck = useMemo(() => {
    if (!visitDate || !currentTargetStore.storeName) {
      return { sameDaySameStore: [], sameDayOtherStores: [], recentSameStore: [] };
    }
    return checkDuplicateVisit(
      visits,
      {
        visitDate,
        storeId: currentTargetStore.storeId,
        storeName: currentTargetStore.storeName,
      },
      7
    );
  }, [visits, visitDate, currentTargetStore]);

  // Precompute date counts to highlight same-day duplicate records in history list
  const dateVisitCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    visits.forEach((v) => {
      counts[v.visitDate] = (counts[v.visitDate] || 0) + 1;
    });
    return counts;
  }, [visits]);

  const duplicateDates = useMemo(
    () => Object.entries(dateVisitCounts).filter(([, c]) => c > 1).map(([d]) => d),
    [dateVisitCounts]
  );

  const commitManualVisit = async (record: VisitRecord) => {
    if (!user) {
      if (window.confirm('방문 실적을 내 계정에 저장하려면 Google 로그인이 필요합니다.\n지금 로그인하시겠습니까?')) {
        onLogin();
      }
      return;
    }
    setIsSaving(true);
    try {
      await saveVisitToFirestore(record, user.uid);
      onAddVisit(record);
      setCustomStoreName('');
      setCustomLocation('');
      setMemo('');
      setPendingDuplicateConfirm(null);
      setSaveSuccessMessage(`'${record.storeName}' 방문 실적이 저장되었습니다!`);
      setTimeout(() => {
        setSaveSuccessMessage((prev) =>
          prev === `'${record.storeName}' 방문 실적이 저장되었습니다!` ? null : prev
        );
      }, 3500);
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveManualVisit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;

    let newRecord: VisitRecord | null = null;

    if (inputMode === 'master') {
      const targetMenu = menus.find((m) => m.id === selectedStoreId) || menus[0];
      if (!targetMenu) return;
      newRecord = createVisitRecordFromMenu(targetMenu, 'manual', visitDate, memo);
    } else {
      if (!customStoreName.trim()) return;
      newRecord = {
        id: `visit-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
        visitDate,
        createdAt: Date.now(),
        storeName: customStoreName.trim(),
        category: customCategory,
        emoji: CATEGORY_LABELS[customCategory]?.icon || '🍽️',
        location: customLocation.trim() ? customLocation.trim() : undefined,
        isGwacheonTori: customIsTori,
        source: 'manual',
        memo: memo.trim() ? memo.trim() : undefined,
      };
    }

    const dup = checkDuplicateVisit(
      visits,
      {
        visitDate: newRecord.visitDate,
        storeId: newRecord.storeId,
        storeName: newRecord.storeName,
      },
      7
    );

    if (dup.sameDaySameStore.length > 0) {
      setPendingDuplicateConfirm({
        record: newRecord,
        message: `선택하신 날짜(${newRecord.visitDate})에 이미 '${dup.sameDaySameStore[0].storeName}' 방문 기록이 있습니다. 중복으로 한 번 더 저장하시겠습니까?`,
      });
      return;
    }

    if (dup.sameDayOtherStores.length > 0) {
      const existingNames = dup.sameDayOtherStores.map((v) => `'${v.storeName}'`).join(', ');
      setPendingDuplicateConfirm({
        record: newRecord,
        message: `선택하신 날짜(${newRecord.visitDate})에는 이미 ${existingNames} 방문 기록이 있습니다. 같은 날에 '${newRecord.storeName}' 기록을 추가로 저장하시겠습니까?`,
      });
      return;
    }

    if (dup.recentSameStore.length > 0) {
      setPendingDuplicateConfirm({
        record: newRecord,
        message: `'${newRecord.storeName}'은(는) 최근 [${dup.recentSameStore[0].visitDate}]에 방문한 이력이 있습니다. 그래도 [${newRecord.visitDate}] 방문 기록으로 저장하시겠습니까?`,
      });
      return;
    }

    await commitManualVisit(newRecord);
  };

  const handleDelete = async (id: string, storeName: string, date: string) => {
    if (window.confirm(`[${date}] '${storeName}' 방문 기록을 삭제하시겠습니까?`)) {
      await deleteVisitFromFirestore(id, user?.uid);
      onDeleteVisit(id);
    }
  };

  const handleSavePendingResult = async () => {
    if (!pendingResult || pendingSaved || isSaving) return;
    if (!user) {
      if (window.confirm('방문 실적을 내 계정에 저장하려면 Google 로그인이 필요합니다.\n지금 로그인하시겠습니까?')) {
        onLogin();
      }
      return;
    }
    const record = createVisitRecordFromMenu(pendingResult.menu, pendingResult.source);
    const shouldSave = confirmDuplicateBeforeSave(visits, {
      visitDate: record.visitDate,
      storeId: record.storeId,
      storeName: record.storeName,
    });
    if (!shouldSave) return;

    setIsSaving(true);
    await saveVisitToFirestore(record, user.uid);
    onAddVisit(record);
    setPendingSaved(true);
    setIsSaving(false);
  };

  const handleExportAccountData = async () => {
    if (!user || isExporting) return;
    setIsExporting(true);
    try {
      const payload = await exportUserAccountData(user.uid, user.email);
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const emailPrefix = (user.email || user.uid).split('@')[0].replace(/[^a-zA-Z0-9_-]/g, '_');
      const filename = `lunch-cup-backup-${emailPrefix}-${getTodayDateString()}.json`;
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      setSaveSuccessMessage(
        `백업 완료: 방문 기록 ${payload.visits.length}건, 개인 식당 ${payload.menus.length}건 (${filename})`
      );
    } catch (error) {
      console.error('Account export failed:', error);
      alert('데이터 내보내기 중 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.');
    } finally {
      setIsExporting(false);
    }
  };

  const handleImportAccountFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !user || isImporting) return;

    try {
      const rawText = await file.text();
      const payload = parseAccountBackupJson(rawText);
      const sourceLabel = payload.sourceEmail ? `${payload.sourceEmail} 백업 파일` : '백업 파일';
      const confirmed = window.confirm(
        `[${sourceLabel}]\n방문 기록 ${payload.visits.length}건, 개인 식당 ${payload.menus.length}건을\n현재 로그인된 계정(${user.email || user.uid})으로 가져오시겠습니까?\n\n(기존 데이터는 유지되며 동일한 ID만 병합됩니다.)`
      );
      if (!confirmed) return;

      setIsImporting(true);
      const result = await importUserAccountData(user.uid, payload);
      setSaveSuccessMessage(
        `이관 완료: 방문 기록 ${result.visitsImported}건, 개인 식당 ${result.menusImported}건을 ${user.email || '현재 계정'}으로 가져왔습니다!`
      );
      onDataImported?.();
    } catch (error) {
      console.error('Account import failed:', error);
      const message = error instanceof Error ? error.message : '알 수 없는 오류가 발생했습니다.';
      alert(`데이터 가져오기 실패: ${message}`);
    } finally {
      setIsImporting(false);
    }
  };

  const getSourceBadge = (source: VisitRecord['source']) => {
    switch (source) {
      case 'tournament':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#2B2111] text-[#FBBF24] border border-[#FBBF24]/40">
            <Trophy className="w-3 h-3" /> 월드컵 우승
          </span>
        );
      case 'roulette':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#22120D] text-[#FF7A45] border border-[#FF5A1F]/40">
            <Dices className="w-3 h-3" /> 1초 룰렛
          </span>
        );
      case 'manual':
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#1A1A1F] text-[#A1A1AA] border border-[#3F3F46]">
            <PenLine className="w-3 h-3" /> 직접 등록
          </span>
        );
    }
  };

  return (
    <div className="w-full max-w-6xl mx-auto p-3 sm:p-6 space-y-6 animate-fadeIn">
      {/* Login prompt or Legacy Migration Banner */}
      {!user ? (
        <div className="rounded-3xl border border-[#FF5A1F]/40 bg-[#1C1412] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-sm font-extrabold text-white flex items-center gap-2">
              <LogIn className="w-4 h-4 text-[#FF7A45]" />
              Google 로그인 후 나만의 방문 실적을 기록해 보세요!
            </p>
            <p className="text-xs text-[#A1A1AA]">
              로그인하면 동료들과 섞이지 않고 본인만의 점심 방문 이력과 통계를 안전하게 보관할 수 있습니다.
            </p>
          </div>
          <button
            type="button"
            onClick={onLogin}
            className="px-5 py-2.5 original-orange-btn rounded-xl font-extrabold text-xs sm:text-sm flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
          >
            <LogIn className="w-4 h-4" />
            <span>Google 로그인</span>
          </button>
        </div>
      ) : legacyVisitsCount > 0 ? (
        <div className="rounded-3xl border border-[#10B981]/40 bg-[#071F17] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-sm font-extrabold text-[#34D399] flex items-center gap-2">
              <Download className="w-4 h-4" />
              기존 방문 실적 {legacyVisitsCount}건을 내 계정으로 가져올 수 있습니다!
            </p>
            <p className="text-xs text-[#A1A1AA]">
              로그인 기능 적용 전에 혼자 기록해 두셨던 방문 이력을 현재 로그인한 계정({user.email})으로 안전하게 복사합니다.
            </p>
          </div>
          <button
            type="button"
            disabled={isMigrating}
            onClick={async () => {
              setIsMigrating(true);
              try {
                const count = await onMigrateLegacyVisits();
                setSaveSuccessMessage(`기존 방문 실적 ${count}건을 내 계정으로 성공적으로 가져왔습니다!`);
              } catch (err) {
                console.error('Migration failed:', err);
                alert('기존 실적 가져오기 중 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.');
              } finally {
                setIsMigrating(false);
              }
            }}
            className="px-5 py-2.5 rounded-xl bg-[#10B981] hover:bg-[#059669] disabled:opacity-50 text-[#052E16] font-black text-xs sm:text-sm flex items-center justify-center gap-1.5 shrink-0 cursor-pointer transition-colors"
          >
            <Download className="w-4 h-4" />
            <span>{isMigrating ? '가져오는 중...' : '기존 실적 가져오기'}</span>
          </button>
        </div>
      ) : null}

      {/* Account Data Backup / Migration Card */}
      {user && (
        <div className="rounded-3xl border border-[#27272A] bg-[#141417] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-sm font-extrabold text-white flex items-center gap-2">
              <Download className="w-4 h-4 text-[#FF7A45]" />
              계정 데이터 백업 · 이관 (JSON)
            </p>
            <p className="text-xs text-[#A1A1AA]">
              현재 계정(<span className="text-[#E4E4E7] font-semibold">{user.email || user.uid}</span>)의 방문 기록·개인 식당·설정을 JSON으로 백업하거나 다른 계정 백업 파일을 가져올 수 있습니다.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={isExporting || isImporting}
              onClick={handleExportAccountData}
              className="px-4 py-2 rounded-xl bg-[#27272A] hover:bg-[#3F3F46] disabled:opacity-50 text-white font-bold text-xs sm:text-sm flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <Download className="w-4 h-4 text-[#FF7A45]" />
              <span>{isExporting ? '내보내는 중...' : 'JSON 내보내기'}</span>
            </button>
            <button
              type="button"
              disabled={isExporting || isImporting}
              onClick={() => importFileInputRef.current?.click()}
              className="px-4 py-2 rounded-xl bg-[#FF5A1F]/15 hover:bg-[#FF5A1F]/25 border border-[#FF5A1F]/40 disabled:opacity-50 text-[#FF7A45] font-bold text-xs sm:text-sm flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <Upload className="w-4 h-4" />
              <span>{isImporting ? '가져오는 중...' : 'JSON 가져오기'}</span>
            </button>
            <input
              ref={importFileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={handleImportAccountFile}
              className="hidden"
            />
          </div>
        </div>
      )}

      {/* Top Navigation / Quick Action Banner when arriving from Tournament or Roulette */}
      {(onBack || pendingResult) && (
        <div className="flex flex-col gap-3">
          {onBack && (
            <div>
              <button
                type="button"
                onClick={onBack}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-[#09090B] hover:bg-[#1A1A1F] text-[#FAFAFA] border border-[#27272A] text-xs sm:text-sm font-bold transition-all cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4 text-[#FF5A1F]" />
                <span>{backLabel || '이전 결과 화면으로 돌아가기'}</span>
              </button>
            </div>
          )}

          {pendingResult && (
            <div className="bg-[#1B1718] border border-[#FF5A1F]/45 rounded-3xl p-4 sm:p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-xl">
              <div className="flex items-center gap-3.5">
                <div className="w-12 h-12 rounded-2xl bg-[#22120D] border border-[#FF5A1F]/35 flex items-center justify-center text-2xl shrink-0">
                  {pendingResult.menu.emoji}
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[11px] font-extrabold px-2.5 py-0.5 rounded-full original-orange-btn">
                      {pendingResult.source === 'tournament' ? '방금 나온 월드컵 우승' : '방금 나온 룰렛 당첨'}
                    </span>
                    <span className="text-xs text-[#A1A1AA]">실수로 수기 입력으로 넘어오셨나요?</span>
                  </div>
                  <p className="text-base font-extrabold text-[#FAFAFA] mt-1">
                    {pendingResult.menu.name}
                    {pendingResult.menu.location && (
                      <span className="text-xs font-medium text-[#A1A1AA] ml-2">
                        ({pendingResult.menu.location})
                      </span>
                    )}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 w-full sm:w-auto shrink-0">
                {onBack && (
                  <button
                    type="button"
                    onClick={onBack}
                    className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-[#1A1A1F] hover:bg-[#24242B] text-[#FAFAFA] text-xs font-bold border border-[#3F3F46] transition-all cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>결과 화면 보기</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleSavePendingResult}
                  disabled={pendingSaved || isSaving}
                  className={`flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-extrabold transition-all cursor-pointer ${
                    pendingSaved
                      ? 'bg-[#06281E] text-[#34D399] border border-[#10B981]/50 cursor-default'
                      : 'original-orange-btn'
                  }`}
                >
                  {pendingSaved ? (
                    <>
                      <Check className="w-4 h-4" />
                      <span>오늘 방문 확정됨!</span>
                    </>
                  ) : (
                    <>
                      <CalendarCheck className="w-4 h-4" />
                      <span>'{pendingResult.menu.name}' 바로 방문 확정</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Header & Summary Stats */}
      <div className="original-card rounded-3xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#22120D] text-[#FF7A45] text-xs font-bold border border-[#FF5A1F]/35 mb-2">
              <CalendarCheck className="w-3.5 h-3.5 text-[#FF5A1F]" />
              <span>마스터와 독립 보관되는 점심 실적 DB</span>
            </div>
            <h2 className="text-2xl font-extrabold text-[#FAFAFA] tracking-tight">점심 방문 기록 & 실적</h2>
            <p className="text-xs text-[#A1A1AA] mt-1">
              음식점 마스터에서 식당이 폐업·삭제되더라도 과거 방문 실적은 영구적으로 보존됩니다.
            </p>
          </div>
          <div className="bg-[#1A1A1F] border border-[#3F3F46] px-5 py-3 rounded-2xl text-right shrink-0">
            <span className="text-xs text-[#A1A1AA] font-semibold block">누적 점심 기록</span>
            <span className="text-2xl font-black text-[#FBBF24]">{visits.length}회</span>
          </div>
        </div>

        {/* Top 3 Visited Stores */}
        {topStores.length > 0 && (
          <div className="pt-4 border-t border-[#27272A]">
            <div className="text-xs font-extrabold text-[#FAFAFA] mb-2.5 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-[#FBBF24]" />
              <span>최다 방문 단골 맛집 TOP 3</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {topStores.map((item, idx) => (
                <div
                  key={item.name}
                  className="flex items-center justify-between bg-[#1A1A1F] border border-[#27272A] px-3.5 py-2.5 rounded-2xl"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-xs font-extrabold px-2 py-0.5 rounded-full bg-[#22120D] text-[#FBBF24] border border-[#FF5A1F]/35">
                      {idx + 1}위
                    </span>
                    <span className="text-base">{item.emoji}</span>
                    <span className="text-xs font-bold text-[#FAFAFA] truncate">{item.name}</span>
                  </div>
                  <span className="text-xs font-extrabold text-[#FF7A45] shrink-0 ml-2">
                    {item.count}회
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Manual Visit Registration Box */}
      <div className="original-card rounded-3xl p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <div>
            <h3 className="text-base font-extrabold text-[#FAFAFA] flex items-center gap-2">
              <Plus className="w-4 h-4 text-[#FF5A1F]" />
              <span>별도 방문 식당 직접 기록하기</span>
            </h3>
            <p className="text-xs text-[#A1A1AA] mt-0.5">
              월드컵·룰렛 결과가 마음에 안 들어서 다른 곳에 다녀오셨거나, 지난 방문을 추가할 때 사용하세요.
            </p>
          </div>

          <div className="flex bg-[#1A1A1F] border border-[#27272A] p-1 rounded-full shrink-0 self-start">
            <button
              type="button"
              onClick={() => setInputMode('master')}
              className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer ${
                inputMode === 'master'
                  ? 'original-orange-btn'
                  : 'text-[#A1A1AA] hover:text-white'
              }`}
            >
              등록된 맛집에서 선택
            </button>
            <button
              type="button"
              onClick={() => setInputMode('custom')}
              className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer ${
                inputMode === 'custom'
                  ? 'original-orange-btn'
                  : 'text-[#A1A1AA] hover:text-white'
              }`}
            >
              목록에 없는 식당 입력
            </button>
          </div>
        </div>

        <form onSubmit={handleSaveManualVisit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {/* Date Picker */}
            <div>
              <label className="text-xs text-[#A1A1AA] block mb-1 font-bold">방문 일자</label>
              <input
                type="date"
                value={visitDate}
                onChange={(e) => setVisitDate(e.target.value)}
                required
                className="w-full bg-[#1A1A1F] border border-[#3F3F46] rounded-xl px-3 py-2 text-sm text-[#FAFAFA] focus:outline-none focus:border-[#FF5A1F]"
              />
            </div>

            {inputMode === 'master' ? (
              <div className="sm:col-span-2">
                <label className="text-xs text-[#A1A1AA] block mb-1 font-bold">
                  방문한 음식점 선택 (현재 마스터 {menus.length}곳)
                </label>
                <select
                  value={selectedStoreId}
                  onChange={(e) => setSelectedStoreId(e.target.value)}
                  className="w-full bg-[#1A1A1F] border border-[#3F3F46] rounded-xl px-3 py-2 text-sm text-[#FAFAFA] focus:outline-none focus:border-[#FF5A1F]"
                >
                  {menus.map((m) => {
                    const dupCheck = checkDuplicateVisit(
                      visits,
                      { visitDate, storeId: m.id, storeName: m.name },
                      7
                    );
                    const statusLabel =
                      dupCheck.sameDaySameStore.length > 0
                        ? ' [⚠️ 해당일 방문됨]'
                        : dupCheck.recentSameStore.length > 0
                        ? ` [최근 방문: ${dupCheck.recentSameStore[0].visitDate.slice(5)}]`
                        : '';
                    return (
                      <option key={m.id} value={m.id}>
                        {m.emoji} {m.name} {m.isGwacheonTori ? '[💳과천토리]' : ''}{' '}
                        {m.location ? `(${m.location})` : ''}
                        {statusLabel}
                      </option>
                    );
                  })}
                </select>
              </div>
            ) : (
              <>
                <div>
                  <label className="text-xs text-[#A1A1AA] block mb-1 font-bold">
                    식당 / 메뉴 이름 *
                  </label>
                  <input
                    type="text"
                    value={customStoreName}
                    onChange={(e) => setCustomStoreName(e.target.value)}
                    placeholder="예: 명동칼국수, 서브웨이"
                    required
                    className="w-full bg-[#1A1A1F] border border-[#3F3F46] rounded-xl px-3 py-2 text-sm text-[#FAFAFA] placeholder:text-[#71717A] focus:outline-none focus:border-[#FF5A1F]"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-xs text-[#A1A1AA] block mb-1 font-bold">분류</label>
                    <select
                      value={customCategory}
                      onChange={(e) => setCustomCategory(e.target.value as FoodCategory)}
                      className="w-full bg-[#1A1A1F] border border-[#3F3F46] rounded-xl px-2.5 py-2 text-sm text-[#FAFAFA] focus:outline-none focus:border-[#FF5A1F]"
                    >
                      {categories.map((cat) => (
                        <option key={cat} value={cat}>
                          {CATEGORY_LABELS[cat].icon} {CATEGORY_LABELS[cat].label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-xs text-[#A1A1AA] block mb-1 font-bold">
                      위치 (선택)
                    </label>
                    <input
                      type="text"
                      value={customLocation}
                      onChange={(e) => setCustomLocation(e.target.value)}
                      placeholder="예: 디테크타워"
                      className="w-full bg-[#1A1A1F] border border-[#3F3F46] rounded-xl px-2.5 py-2 text-sm text-[#FAFAFA] placeholder:text-[#71717A] focus:outline-none focus:border-[#FF5A1F]"
                    />
                  </div>
                </div>
              </>
            )}
          </div>

          {/* 실시간 중복 체크 경고 배너 */}
          {liveDuplicateCheck.sameDaySameStore.length > 0 ? (
            <div className="flex items-start gap-2.5 p-3.5 rounded-2xl bg-[#2C1518] border border-[#F15E6C]/50 text-[#F15E6C] text-xs">
              <AlertTriangle className="w-4 h-4 text-[#F15E6C] shrink-0 mt-0.5" />
              <div>
                <p className="font-extrabold">
                  중복 방문 기록 경고: 선택한 날짜({visitDate})에 이미 동일한 식당 방문 기록이 있습니다!
                </p>
                <p className="text-[#A1A1AA] mt-0.5">
                  기존 등록된 기록: <span className="font-semibold text-[#FAFAFA]">'{liveDuplicateCheck.sameDaySameStore[0].storeName}'</span>
                </p>
              </div>
            </div>
          ) : liveDuplicateCheck.sameDayOtherStores.length > 0 ? (
            <div className="flex items-start gap-2.5 p-3.5 rounded-2xl bg-[#2B2111] border border-[#FBBF24]/40 text-[#FBBF24] text-xs">
              <AlertTriangle className="w-4 h-4 text-[#FBBF24] shrink-0 mt-0.5" />
              <div>
                <p className="font-extrabold">
                  같은 날짜 중복 알림: 선택한 날짜({visitDate})에 이미 등록된 점심 기록이 있습니다.
                </p>
                <p className="text-[#A1A1AA] mt-0.5">
                  해당 일자 기존 기록:{' '}
                  <span className="font-semibold text-[#FAFAFA]">
                    {liveDuplicateCheck.sameDayOtherStores.map((v) => `'${v.storeName}'`).join(', ')}
                  </span>
                </p>
              </div>
            </div>
          ) : liveDuplicateCheck.recentSameStore.length > 0 ? (
            <div className="flex items-start gap-2.5 p-3 rounded-2xl bg-[#2B2111] border border-[#FBBF24]/40 text-[#FBBF24] text-xs">
              <AlertCircle className="w-4 h-4 text-[#FBBF24] shrink-0 mt-0.5" />
              <div>
                <span className="font-bold">최근 7일 내 방문 알림: </span>
                <span className="text-[#A1A1AA]">
                  이 식당은 최근 <strong className="text-[#FAFAFA]">[{liveDuplicateCheck.recentSameStore[0].visitDate}]</strong>에 방문한 이력이 있습니다.
                </span>
              </div>
            </div>
          ) : null}

          <div className="flex flex-col sm:flex-row gap-3">
            {inputMode === 'custom' && (
              <label className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-[#06281E] border border-[#10B981]/40 text-xs font-bold text-[#34D399] cursor-pointer shrink-0">
                <input
                  type="checkbox"
                  checked={customIsTori}
                  onChange={(e) => setCustomIsTori(e.target.checked)}
                  className="rounded border-[#10B981]/50 bg-[#09090B] text-[#10B981] focus:ring-[#10B981]"
                />
                <span>💳 과천토리 가맹점</span>
              </label>
            )}
            <input
              type="text"
              value={memo}
              onChange={(e) => setMemo(e.target.value)}
              placeholder="한줄 메모 (선택: 예 - 부대찌개 라면사리 추가, 대기 5분)"
              className="flex-1 bg-[#1A1A1F] border border-[#3F3F46] rounded-xl px-3.5 py-2.5 text-sm text-[#FAFAFA] placeholder:text-[#71717A] focus:outline-none focus:border-[#FF5A1F]"
            />
            <button
              type="submit"
              disabled={isSaving || (inputMode === 'custom' && !customStoreName.trim())}
              className="px-5 py-2.5 original-orange-btn disabled:opacity-50 rounded-xl font-extrabold text-sm flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
            >
              <CalendarCheck className="w-4 h-4" />
              <span>{isSaving ? '저장 중...' : '방문 실적 저장'}</span>
            </button>
          </div>

          {pendingDuplicateConfirm && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-2xl bg-[#2B2111] border border-[#FBBF24]/50 text-xs">
              <div className="flex items-start gap-2 text-[#FBBF24]">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span className="font-bold leading-relaxed">{pendingDuplicateConfirm.message}</span>
              </div>
              <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                <button
                  type="button"
                  onClick={() => setPendingDuplicateConfirm(null)}
                  disabled={isSaving}
                  className="px-3 py-1.5 rounded-lg bg-[#1A1A1F] hover:bg-[#27272A] text-[#A1A1AA] font-bold border border-[#3F3F46] cursor-pointer"
                >
                  취소
                </button>
                <button
                  type="button"
                  onClick={() => commitManualVisit(pendingDuplicateConfirm.record)}
                  disabled={isSaving}
                  className="px-3.5 py-1.5 rounded-lg original-orange-btn font-extrabold cursor-pointer"
                >
                  {isSaving ? '저장 중...' : '그래도 저장'}
                </button>
              </div>
            </div>
          )}

          {saveSuccessMessage && (
            <div className="flex items-center gap-2 p-3 rounded-2xl bg-[#06281E] border border-[#10B981]/50 text-[#34D399] text-xs font-extrabold">
              <Check className="w-4 h-4 shrink-0" />
              <span>{saveSuccessMessage}</span>
            </div>
          )}
        </form>
      </div>

      {/* Visit Records History List */}
      <div className="original-card rounded-3xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <h3 className="text-base font-extrabold text-[#FAFAFA] flex items-center gap-2">
            <Store className="w-4 h-4 text-[#FF5A1F]" />
            <span>전체 방문 히스토리 ({visits.length}건)</span>
          </h3>
          {duplicateDates.length > 0 && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-[#2B2111] text-[#FBBF24] border border-[#FBBF24]/40">
              <AlertTriangle className="w-3.5 h-3.5 text-[#FBBF24]" />
              같은 날짜 중복 기록 {duplicateDates.length}일 ({duplicateDates.join(', ')})
            </span>
          )}
        </div>

        {visits.length === 0 ? (
          <div className="text-center py-12 bg-[#1A1A1F]/60 border border-[#27272A] rounded-2xl space-y-2">
            <CalendarCheck className="w-8 h-8 text-[#71717A] mx-auto" />
            <p className="text-sm font-bold text-[#FAFAFA]">아직 저장된 점심 방문 기록이 없습니다.</p>
            <p className="text-xs text-[#A1A1AA]">
              토너먼트 우승 화면, 1초 룰렛 결과 화면, 또는 위 입력창에서 오늘 다녀온 식당을 기록해 보세요!
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {visits.map((visit) => {
              const isDeletedFromMaster =
                Boolean(visit.storeId) && !activeMasterIds.has(visit.storeId!);
              const isCustomUnlinked = !visit.storeId;
              const isSameDateDuplicate = (dateVisitCounts[visit.visitDate] || 0) > 1;
              const isSameStoreSameDateDuplicate =
                isSameDateDuplicate &&
                visits.some(
                  (other) =>
                    other.id !== visit.id &&
                    other.visitDate === visit.visitDate &&
                    isSameStore(other, { storeId: visit.storeId, storeName: visit.storeName })
                );

              return (
                <div
                  key={visit.id}
                  className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-2xl border transition-colors ${
                    isSameStoreSameDateDuplicate
                      ? 'border-[#F15E6C]/60 bg-[#2C1518]'
                      : isSameDateDuplicate
                      ? 'border-[#FBBF24]/50 bg-[#2B2111]'
                      : 'border-[#27272A] bg-[#1A1A1F]/75 hover:bg-[#1A1A1F]'
                  }`}
                >
                  <div className="flex items-start sm:items-center gap-3.5 min-w-0">
                    <div className="w-11 h-11 rounded-2xl bg-[#09090B] border border-[#27272A] flex items-center justify-center text-2xl shrink-0">
                      {visit.emoji || '🍽️'}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 flex-wrap mb-1">
                        <span className="text-xs font-mono font-bold text-[#FF7A45] bg-[#22120D] px-2.5 py-0.5 rounded-full border border-[#FF5A1F]/35">
                          {visit.visitDate}
                        </span>
                        {getSourceBadge(visit.source)}
                        {isSameStoreSameDateDuplicate ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#F15E6C] bg-[#2C1518] px-2 py-0.5 rounded-full border border-[#F15E6C]/40">
                            <AlertTriangle className="w-3 h-3" />
                            동일 식당 중복 등록
                          </span>
                        ) : isSameDateDuplicate ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#FBBF24] bg-[#2B2111] px-2 py-0.5 rounded-full border border-[#FBBF24]/40">
                            <AlertTriangle className="w-3 h-3" />
                            같은 날 중복 기록
                          </span>
                        ) : null}
                        {visit.location && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#A1A1AA] bg-[#09090B] px-2 py-0.5 rounded-full border border-[#27272A]">
                            <MapPin className="w-3 h-3 text-[#FF5A1F]" />
                            {visit.location}
                          </span>
                        )}
                        {visit.isGwacheonTori && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#34D399] bg-[#06281E] px-2 py-0.5 rounded-full border border-[#10B981]/40">
                            💳 과천토리
                          </span>
                        )}
                        {isDeletedFromMaster && (
                          <span
                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#F15E6C] bg-[#2C1518] border border-[#F15E6C]/40 px-2 py-0.5 rounded-full"
                            title="음식점 마스터 목록에서 삭제되었으나 실적 기록으로 보존된 매장입니다."
                          >
                            <AlertCircle className="w-3 h-3" />
                            마스터 제외/폐업 (실적 보존됨)
                          </span>
                        )}
                        {isCustomUnlinked && (
                          <span className="text-[11px] text-[#A1A1AA] bg-[#09090B] border border-[#27272A] px-2 py-0.5 rounded-full">
                            별도 식당
                          </span>
                        )}
                      </div>

                      <div className="flex items-baseline gap-2 flex-wrap">
                        <h4 className="font-extrabold text-[#FAFAFA] text-base">{visit.storeName}</h4>
                        {visit.category && CATEGORY_LABELS[visit.category] && (
                          <span className="text-xs text-[#A1A1AA]">
                            {CATEGORY_LABELS[visit.category].label}
                          </span>
                        )}
                      </div>

                      {visit.memo && (
                        <p className="text-xs text-[#A1A1AA] mt-1 bg-[#09090B] px-2.5 py-1 rounded-lg inline-block border border-[#27272A]">
                          💬 {visit.memo}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-2 shrink-0">
                    <button
                      onClick={() => handleDelete(visit.id, visit.storeName, visit.visitDate)}
                      className="p-2 bg-[#09090B] hover:bg-[#2C1518] text-[#A1A1AA] hover:text-[#F15E6C] rounded-full border border-[#27272A] hover:border-[#F15E6C]/50 transition-colors cursor-pointer"
                      title="기록 삭제"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
