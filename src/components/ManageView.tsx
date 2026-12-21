import React, { useState, useMemo } from 'react';
import type { User } from 'firebase/auth';
import { Pencil, Trash2, Plus, X, Save, CreditCard, ExternalLink, Search, ArrowUpDown, RotateCcw, Check, ListChecks, LogIn } from 'lucide-react';
import type { MenuItem, FoodCategory } from '../types';
import { CATEGORY_LABELS, INITIAL_MENUS, EXTRA_CATALOG_MENUS, ALL_MASTER_MENUS } from '../data/menus';
import {
  saveMenuToFirestore,
  deleteMenuFromFirestore,
  toggleMasterMenuForUser,
  setAllMasterMenusForUser,
  getUserMenus,
} from '../services/menuService';

type ToriManageFilter = 'all' | 'tori' | 'non-tori';
type ManageSortKey = 'name-asc' | 'name-desc' | 'category' | 'tori-first' | 'location';

interface ManageViewProps {
  menus: MenuItem[];
  onUpdateMenus: (menus: MenuItem[]) => void;
  user: User | null;
  onLogin: () => void;
  excludedMasterIds: string[];
  onUpdateExcludedIds: (ids: string[]) => void;
  includedCatalogIds: string[];
  onUpdateIncludedIds: (ids: string[]) => void;
}

export const ManageView: React.FC<ManageViewProps> = ({
  menus,
  onUpdateMenus,
  user,
  onLogin,
  excludedMasterIds,
  onUpdateExcludedIds,
  includedCatalogIds,
  onUpdateIncludedIds,
}) => {
  const [viewTab, setViewTab] = useState<'my' | 'master'>('my');
  const [masterSearch, setMasterSearch] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<Partial<MenuItem>>({});
  const [isAdding, setIsAdding] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // Filter & Sort states
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<FoodCategory>('all');
  const [toriFilter, setToriFilter] = useState<ToriManageFilter>('all');
  const [sortBy, setSortBy] = useState<ManageSortKey>('name-asc');

  const categories = (Object.keys(CATEGORY_LABELS) as FoodCategory[]).filter(c => c !== 'all');
  const allCategories = Object.keys(CATEGORY_LABELS) as FoodCategory[];
  const toriCount = menus.filter(m => m.isGwacheonTori).length;
  const nonToriCount = menus.length - toriCount;

  const filteredAndSortedMenus = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const filtered = menus.filter((menu) => {
      if (categoryFilter !== 'all' && menu.category !== categoryFilter) {
        return false;
      }
      if (toriFilter === 'tori' && !menu.isGwacheonTori) {
        return false;
      }
      if (toriFilter === 'non-tori' && menu.isGwacheonTori) {
        return false;
      }
      if (q) {
        const matchName = menu.name.toLowerCase().includes(q);
        const matchTagline = menu.tagline?.toLowerCase().includes(q);
        const matchLocation = menu.location?.toLowerCase().includes(q);
        if (!matchName && !matchTagline && !matchLocation) {
          return false;
        }
      }
      return true;
    });

    return [...filtered].sort((a, b) => {
      switch (sortBy) {
        case 'name-asc':
          return a.name.localeCompare(b.name, 'ko');
        case 'name-desc':
          return b.name.localeCompare(a.name, 'ko');
        case 'category': {
          const catCmp = a.category.localeCompare(b.category);
          return catCmp !== 0 ? catCmp : a.name.localeCompare(b.name, 'ko');
        }
        case 'tori-first': {
          const aTori = a.isGwacheonTori ? 1 : 0;
          const bTori = b.isGwacheonTori ? 1 : 0;
          if (bTori !== aTori) return bTori - aTori;
          return a.name.localeCompare(b.name, 'ko');
        }
        case 'location': {
          const locA = a.location || 'ㅎ';
          const locB = b.location || 'ㅎ';
          const locCmp = locA.localeCompare(locB, 'ko');
          return locCmp !== 0 ? locCmp : a.name.localeCompare(b.name, 'ko');
        }
        default:
          return 0;
      }
    });
  }, [menus, searchQuery, categoryFilter, toriFilter, sortBy]);

  const isFiltered = searchQuery.trim() !== '' || categoryFilter !== 'all' || toriFilter !== 'all';

  const handleResetFilters = () => {
    setSearchQuery('');
    setCategoryFilter('all');
    setToriFilter('all');
    setSortBy('name-asc');
  };

  const handleEdit = (menu: MenuItem) => {
    setEditingId(menu.id);
    setEditForm(menu);
    setIsAdding(false);
  };

  const handleToggleTori = async (menu: MenuItem) => {
    if (!user) {
      if (window.confirm('나만의 식당 설정을 저장하려면 Google 로그인이 필요합니다.\n지금 로그인하시겠습니까?')) {
        onLogin();
      }
      return;
    }
    const updated: MenuItem = { ...menu, isGwacheonTori: !menu.isGwacheonTori };
    onUpdateMenus(menus.map(m => (m.id === menu.id ? updated : m)));
    await saveMenuToFirestore(updated, user.uid);
  };

  const handleAdd = () => {
    if (!user) {
      onLogin();
      return;
    }
    if (isAdding) {
      handleCancel();
      return;
    }
    setViewTab('my');
    setEditingId('new');
    setEditForm({
      id: `store-${Date.now()}`,
      name: '',
      category: 'korean',
      emoji: '🍽️',
      tagline: '',
      image: 'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&w=800&q=80',
      location: '',
      temperature: 'hot',
      isGwacheonTori: true,
    });
    setIsAdding(true);
  };

  const handleSave = async () => {
    if (!editForm.name || !editForm.id || !user) return;

    setIsSaving(true);
    const itemToSave = editForm as MenuItem;
    await saveMenuToFirestore(itemToSave, user.uid);

    if (isAdding) {
      onUpdateMenus([...menus, itemToSave]);
    } else {
      onUpdateMenus(menus.map(m => m.id === editingId ? itemToSave : m));
    }
    setEditingId(null);
    setEditForm({});
    setIsAdding(false);
    setIsSaving(false);
  };

  const handleDelete = async (id: string) => {
    if (!user) {
      if (window.confirm('내 식당 목록을 수정하려면 Google 로그인이 필요합니다.\n지금 로그인하시겠습니까?')) {
        onLogin();
      }
      return;
    }
    const isMaster = ALL_MASTER_MENUS.some((m) => m.id === id);
    const confirmMsg = isMaster
      ? '내 식당 목록에서 이 매장을 제외하시겠습니까?\n(언제든 [마스터 목록에서 내 식당 선택] 탭에서 다시 추가할 수 있으며, 과거 방문 기록도 보존됩니다.)'
      : '직접 추가한 이 식당을 내 목록에서 삭제하시겠습니까?\n(삭제하더라도 과거 방문 기록 및 실적은 별도로 보존됩니다.)';
    if (window.confirm(confirmMsg)) {
      const { excludedMasterIds: nextExcluded, includedCatalogIds: nextIncluded } =
        await deleteMenuFromFirestore(id, user.uid, excludedMasterIds, includedCatalogIds);
      onUpdateExcludedIds(nextExcluded);
      onUpdateIncludedIds(nextIncluded);
      onUpdateMenus(menus.filter(m => m.id !== id));
    }
  };

  const excludedSet = useMemo(() => new Set(excludedMasterIds), [excludedMasterIds]);
  const includedCatalogSet = useMemo(() => new Set(includedCatalogIds), [includedCatalogIds]);
  const extraCatalogIdSet = useMemo(
    () => new Set(EXTRA_CATALOG_MENUS.map((m) => m.id)),
    []
  );

  const isMasterItemIncluded = (id: string) =>
    extraCatalogIdSet.has(id) ? includedCatalogSet.has(id) : !excludedSet.has(id);

  const selectedMasterCount =
    INITIAL_MENUS.length - excludedMasterIds.length + includedCatalogIds.length;

  const filteredMasterCatalog = useMemo(() => {
    const q = masterSearch.trim().toLowerCase();
    return ALL_MASTER_MENUS.filter((m) => {
      if (!q) return true;
      return (
        m.name.toLowerCase().includes(q) ||
        (m.location || '').toLowerCase().includes(q) ||
        (m.tagline || '').toLowerCase().includes(q)
      );
    }).sort((a, b) => a.name.localeCompare(b.name, 'ko'));
  }, [masterSearch]);

  const handleToggleMasterItem = async (masterItem: MenuItem) => {
    if (!user) {
      if (window.confirm('내 식당 선택을 저장하려면 Google 로그인이 필요합니다.\n지금 로그인하시겠습니까?')) {
        onLogin();
      }
      return;
    }
    const currentlyIncluded = isMasterItemIncluded(masterItem.id);
    const { excludedMasterIds: nextExcluded, includedCatalogIds: nextIncluded } =
      await toggleMasterMenuForUser(
        user.uid,
        masterItem.id,
        !currentlyIncluded,
        excludedMasterIds,
        includedCatalogIds
      );
    onUpdateExcludedIds(nextExcluded);
    onUpdateIncludedIds(nextIncluded);
    const { menus: refreshed } = await getUserMenus(user.uid);
    onUpdateMenus(refreshed);
  };

  const handleSetAllMaster = async (includeAll: boolean) => {
    if (!user) {
      if (window.confirm('내 식당 선택을 저장하려면 Google 로그인이 필요합니다.\n지금 로그인하시겠습니까?')) {
        onLogin();
      }
      return;
    }
    const { excludedMasterIds: nextExcluded, includedCatalogIds: nextIncluded } =
      await setAllMasterMenusForUser(user.uid, includeAll);
    onUpdateExcludedIds(nextExcluded);
    onUpdateIncludedIds(nextIncluded);
    const { menus: refreshed } = await getUserMenus(user.uid);
    onUpdateMenus(refreshed);
  };

  const handleCancel = () => {
    setEditingId(null);
    setEditForm({});
    setIsAdding(false);
  };

  return (
    <div className="w-full max-w-6xl mx-auto original-card rounded-3xl p-5 sm:p-8 space-y-6 overflow-hidden animate-fadeIn">
      {!user && (
        <div className="rounded-2xl border border-[#FF5A1F]/40 bg-[#1C1412] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-xs sm:text-sm text-[#E4E4E7] font-bold">
            🔐 Google 로그인을 하시면 마스터 목록에서 좋아하는 식당만 골라 담거나, 나만의 식당을 수기로 추가할 수 있습니다.
          </p>
          <button
            type="button"
            onClick={onLogin}
            className="px-4 py-2 original-orange-btn rounded-xl text-xs font-extrabold flex items-center gap-1.5 shrink-0 self-start sm:self-center cursor-pointer"
          >
            <LogIn className="w-3.5 h-3.5" />
            <span>Google 로그인</span>
          </button>
        </div>
      )}

      {/* Mode Switcher Tabs: My Menus vs Master Catalog Picker */}
      <div className="flex flex-wrap items-center gap-2 bg-[#09090B] p-1.5 rounded-2xl border border-[#27272A]">
        <button
          type="button"
          onClick={() => setViewTab('my')}
          className={`flex-1 sm:flex-initial px-4 py-2 rounded-xl text-xs sm:text-sm font-extrabold transition-all cursor-pointer ${
            viewTab === 'my' ? 'original-orange-btn' : 'text-[#A1A1AA] hover:text-white'
          }`}
        >
          🍽️ 내 식당 목록 ({menus.length}곳)
        </button>
        <button
          type="button"
          onClick={() => setViewTab('master')}
          className={`flex-1 sm:flex-initial px-4 py-2 rounded-xl text-xs sm:text-sm font-extrabold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
            viewTab === 'master' ? 'original-orange-btn' : 'text-[#A1A1AA] hover:text-white'
          }`}
        >
          <ListChecks className="w-4 h-4" />
          <span>마스터 목록에서 내 식당 선택 ({selectedMasterCount}/{ALL_MASTER_MENUS.length})</span>
        </button>
      </div>

      {viewTab === 'master' ? (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-lg sm:text-xl font-extrabold text-[#FAFAFA]">
                마스터 식당에서 내 목록 골라 담기
              </h2>
              <p className="text-xs text-[#A1A1AA] mt-0.5">
                원하는 식당만 체크하면 내 룰렛·월드컵·추천에 반영됩니다. (다른 직원에게는 영향을 주지 않습니다.)
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => handleSetAllMaster(true)}
                className="px-3 py-1.5 rounded-lg bg-[#1A1A1F] hover:bg-[#27272A] text-xs font-bold text-[#FAFAFA] border border-[#3F3F46] cursor-pointer"
              >
                전체 선택
              </button>
              <button
                type="button"
                onClick={() => handleSetAllMaster(false)}
                className="px-3 py-1.5 rounded-lg bg-[#1A1A1F] hover:bg-[#27272A] text-xs font-bold text-[#A1A1AA] border border-[#3F3F46] cursor-pointer"
              >
                전체 해제
              </button>
            </div>
          </div>

          <div className="relative">
            <Search className="w-4 h-4 text-[#A1A1AA] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={masterSearch}
              onChange={(e) => setMasterSearch(e.target.value)}
              placeholder="마스터 식당 이름, 위치, 메뉴 검색..."
              className="w-full bg-[#09090B] border border-[#3F3F46] rounded-full pl-10 pr-8 py-2.5 text-xs sm:text-sm text-[#FAFAFA] placeholder-[#71717A] focus:outline-none focus:border-[#FF5A1F]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 max-h-[60vh] overflow-y-auto pr-1">
            {filteredMasterCatalog.map((item) => {
              const isIncluded = isMasterItemIncluded(item.id);
              const isExtraCatalog = extraCatalogIdSet.has(item.id);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleToggleMasterItem(item)}
                  className={`text-left p-3.5 rounded-2xl border transition-all flex items-start justify-between gap-3 cursor-pointer ${
                    isIncluded
                      ? 'bg-[#17171B] border-[#FF5A1F]/50 hover:border-[#FF5A1F]'
                      : 'bg-[#0E0E11] border-[#27272A] opacity-60 hover:opacity-90'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-base">{item.emoji}</span>
                      <span className="text-sm font-extrabold text-[#FAFAFA] truncate">{item.name}</span>
                      {isExtraCatalog && (
                        <span className="px-1.5 py-0.5 rounded bg-[#27272A] text-[10px] font-bold text-[#FF9F1C]">
                          주변 추천
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-[#A1A1AA] mt-1 truncate">
                      {item.location || CATEGORY_LABELS[item.category]?.label}
                      {item.isGwacheonTori ? ' · 💳과천토리' : ''}
                    </p>
                  </div>
                  <span
                    className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 mt-0.5 border ${
                      isIncluded
                        ? 'bg-[#FF5A1F] border-[#FF5A1F] text-white'
                        : 'bg-[#1A1A1F] border-[#3F3F46] text-transparent'
                    }`}
                  >
                    <Check className="w-4 h-4" />
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      ) : (
        <>
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-[#27272A] pb-4">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-xl sm:text-2xl font-extrabold text-[#FAFAFA] tracking-tight">
              음식점 관리 ({menus.length}개)
            </h2>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-extrabold bg-[#06281E] text-[#34D399] border border-[#10B981]/40">
              <CreditCard className="w-3 h-3" /> 과천토리 가맹점 {toriCount}곳
            </span>
          </div>
          <p className="text-xs text-[#A1A1AA] mt-1">
            각 식당 우측의 <span className="text-[#34D399] font-bold">[과천토리]</span> 버튼을 클릭하면 가맹점 여부를 즉시 변경(ON/OFF)할 수 있습니다.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <a
            href="https://search.konacard.co.kr/payable-merchants"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1.5 px-3.5 py-2 bg-[#06281E] hover:bg-[#13392F] text-[#34D399] border border-[#10B981]/40 rounded-full text-xs font-bold transition-colors"
            title="코나카드/경기지역화폐 과천토리 공식 가맹점 조회 페이지 열기"
          >
            <CreditCard className="w-3.5 h-3.5" />
            <span>가맹점 공식 조회</span>
            <ExternalLink className="w-3 h-3 opacity-70" />
          </a>
          <button
            type="button"
            onClick={handleAdd}
            className="flex items-center gap-1.5 px-4 py-2 original-orange-btn rounded-full text-xs sm:text-sm font-extrabold cursor-pointer"
            disabled={editingId !== null && !isAdding}
          >
            {isAdding ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
            <span>{isAdding ? '입력 닫기' : '추가하기'}</span>
          </button>
        </div>
      </div>

      {isAdding && (
        <EditRow
          form={editForm}
          setForm={setEditForm}
          categories={categories}
          onSave={handleSave}
          onCancel={handleCancel}
          isSaving={isSaving}
        />
      )}

      {/* 필터링 & 정렬 컨트롤 영역 */}
      <div className="bg-[#1A1A1F]/70 border border-[#27272A] rounded-2xl p-4 space-y-3">
        {/* 상단: 검색창 + 정렬 셀렉트 + 초기화 */}
        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#A1A1AA] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="식당명, 대표메뉴, 한줄 설명, 위치 검색..."
              className="w-full bg-[#09090B] border border-[#3F3F46] rounded-full pl-10 pr-8 py-2 text-xs sm:text-sm text-[#FAFAFA] placeholder-[#71717A] focus:outline-none focus:border-[#FF5A1F] transition-colors"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[#A1A1AA] hover:text-white cursor-pointer"
                title="검색어 지우기"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="relative flex items-center">
              <ArrowUpDown className="w-3.5 h-3.5 text-[#A1A1AA] absolute left-3.5 pointer-events-none" />
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as ManageSortKey)}
                className="bg-[#09090B] border border-[#3F3F46] rounded-full pl-9 pr-4 py-2 text-xs font-bold text-[#FAFAFA] focus:outline-none focus:border-[#FF5A1F] cursor-pointer"
                title="정렬 기준 선택"
              >
                <option value="name-asc">이름 가나다순 (ㄱ→ㅎ)</option>
                <option value="name-desc">이름 역순 (ㅎ→ㄱ)</option>
                <option value="tori-first">💳 과천토리 가맹점 우선</option>
                <option value="category">카테고리별 정렬</option>
                <option value="location">위치별 정렬</option>
              </select>
            </div>

            {(isFiltered || sortBy !== 'name-asc') && (
              <button
                onClick={handleResetFilters}
                className="flex items-center gap-1 px-3.5 py-2 bg-[#09090B] hover:bg-[#24242B] text-[#FAFAFA] border border-[#3F3F46] rounded-full text-xs font-bold transition-colors cursor-pointer"
                title="필터 및 정렬 초기화"
              >
                <RotateCcw className="w-3.5 h-3.5 text-[#FF5A1F]" />
                <span className="hidden sm:inline">초기화</span>
              </button>
            )}
          </div>
        </div>

        {/* 중단: 과천토리 가맹 여부 필터 + 카테고리 필터 */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-2 border-t border-[#27272A]">
          {/* 과천토리 가맹 필터 */}
          <div className="flex items-center gap-1.5 flex-wrap">
            <button
              onClick={() => setToriFilter('all')}
              className={`px-3 py-1 rounded-full text-xs font-bold border transition-all cursor-pointer ${
                toriFilter === 'all'
                  ? 'original-orange-btn border-transparent'
                  : 'bg-[#09090B] text-[#A1A1AA] border-[#27272A] hover:text-white hover:border-[#3F3F46]'
              }`}
            >
              전체 ({menus.length})
            </button>
            <button
              onClick={() => setToriFilter('tori')}
              className={`px-3 py-1 rounded-full text-xs font-extrabold border transition-all cursor-pointer flex items-center gap-1 ${
                toriFilter === 'tori'
                  ? 'bg-[#10B981] text-[#052016] border-[#10B981]'
                  : 'bg-[#09090B] text-[#A1A1AA] border-[#27272A] hover:text-white hover:border-[#3F3F46]'
              }`}
            >
              💳 과천토리 가맹 ({toriCount})
            </button>
            <button
              onClick={() => setToriFilter('non-tori')}
              className={`px-3 py-1 rounded-full text-xs font-bold border transition-all cursor-pointer ${
                toriFilter === 'non-tori'
                  ? 'bg-[#24242B] text-white border-[#3F3F46]'
                  : 'bg-[#09090B] text-[#A1A1AA] border-[#27272A] hover:text-white hover:border-[#3F3F46]'
              }`}
            >
              일반 매장 ({nonToriCount})
            </button>
          </div>

          {/* 카테고리 필터 */}
          <div className="flex items-center gap-1.5 flex-wrap">
            {allCategories.map((cat) => {
              const info = CATEGORY_LABELS[cat];
              const isSelected = categoryFilter === cat;
              return (
                <button
                  key={cat}
                  onClick={() => setCategoryFilter(cat)}
                  className={`px-3 py-1 rounded-full text-xs font-bold border transition-all cursor-pointer ${
                    isSelected
                      ? 'original-orange-btn border-transparent'
                      : 'bg-[#09090B] text-[#A1A1AA] border-[#27272A] hover:text-white hover:border-[#3F3F46]'
                  }`}
                >
                  {info.icon} {info.label.split(' ')[0]}
                </button>
              );
            })}
          </div>
        </div>

        {/* 필터 결과 요약 */}
        {isFiltered && (
          <div className="flex items-center justify-between text-xs text-[#A1A1AA] pt-1">
            <span>
              검색/필터 결과: <strong className="text-[#FF7A45]">{filteredAndSortedMenus.length}개</strong> / 전체 {menus.length}개
            </span>
          </div>
        )}
      </div>

      <div className="space-y-2.5">
        {filteredAndSortedMenus.length === 0 ? (
          <div className="text-center py-12 bg-[#1A1A1F]/60 rounded-2xl border border-[#27272A] space-y-3">
            <p className="text-sm font-bold text-[#FAFAFA]">조건에 맞는 음식점이 없습니다.</p>
            <p className="text-xs text-[#A1A1AA]">검색어나 필터 조건을 변경해 보세요.</p>
            {isFiltered && (
              <button
                onClick={handleResetFilters}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 bg-[#09090B] hover:bg-[#24242B] text-[#FAFAFA] border border-[#3F3F46] rounded-full text-xs font-bold transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5 text-[#FF5A1F]" />
                필터 초기화
              </button>
            )}
          </div>
        ) : (
          filteredAndSortedMenus.map((menu) => (
            editingId === menu.id && !isAdding ? (
              <EditRow
                key={menu.id}
                form={editForm}
                setForm={setEditForm}
                categories={categories}
                onSave={handleSave}
                onCancel={handleCancel}
                isSaving={isSaving}
              />
            ) : (
              <div
                key={menu.id}
                className="flex flex-col sm:flex-row gap-4 items-center bg-[#1A1A1F]/75 hover:bg-[#1A1A1F] p-4 rounded-2xl border border-[#27272A] hover:border-[#3F3F46] transition-colors"
              >
                <div className="w-16 h-16 rounded-2xl bg-[#09090B] flex-shrink-0 overflow-hidden relative border border-[#27272A]">
                  <img src={menu.image} alt={menu.name} className="w-full h-full object-cover" />
                  <div className="absolute bottom-0.5 right-0.5 text-lg bg-[#0B0D12]/85 rounded-full w-6 h-6 flex items-center justify-center">
                    {menu.emoji}
                  </div>
                </div>
                <div className="flex-1 text-center sm:text-left">
                  <div className="flex items-center justify-center sm:justify-start gap-2 mb-1 flex-wrap">
                    <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-[#09090B] text-[#A1A1AA] border border-[#27272A]">
                      {CATEGORY_LABELS[menu.category]?.label.split(' ')[0]}
                    </span>
                    <h3 className="text-sm sm:text-base font-extrabold text-[#FAFAFA]">{menu.name}</h3>
                    {menu.isGwacheonTori ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-[#06281E] text-[#34D399] border border-[#10B981]/40">
                        💳 과천토리 가맹점
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-[#09090B] text-[#71717A] border border-[#27272A]">
                        일반 매장 (토리 미가맹)
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[#A1A1AA]">{menu.tagline}</p>
                  {menu.location && <p className="text-[11px] font-medium text-[#A1A1AA] mt-1">📍 {menu.location}</p>}
                </div>
                <div className="flex gap-2 w-full sm:w-auto justify-center items-center">
                  <button
                    onClick={() => handleToggleTori(menu)}
                    disabled={editingId !== null}
                    title="클릭하여 과천토리 가맹점 여부를 즉시 변경합니다"
                    className={`px-3 py-1.5 rounded-full text-xs font-bold border transition-all cursor-pointer flex items-center gap-1.5 ${
                      menu.isGwacheonTori
                        ? 'bg-[#06281E] hover:bg-[#13392F] text-[#34D399] border-[#10B981]/40'
                        : 'bg-[#09090B] hover:bg-[#24242B] text-[#A1A1AA] border-[#3F3F46]'
                    }`}
                  >
                    <CreditCard className="w-3.5 h-3.5" />
                    <span>{menu.isGwacheonTori ? '과천토리 ON' : '과천토리 OFF'}</span>
                  </button>
                  <button
                    onClick={() => handleEdit(menu)}
                    className="p-2 bg-[#09090B] hover:bg-[#24242B] text-[#FAFAFA] border border-[#3F3F46] rounded-full transition-colors cursor-pointer"
                    disabled={editingId !== null}
                    title="수정"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => handleDelete(menu.id)}
                    className="p-2 bg-[#09090B] hover:bg-[#2C1518] text-[#A1A1AA] hover:text-[#F15E6C] border border-[#3F3F46] hover:border-[#F15E6C]/50 rounded-full transition-colors cursor-pointer"
                    disabled={editingId !== null}
                    title="삭제"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )
          ))
        )}
      </div>
        </>
      )}
    </div>
  );
};

interface EditRowProps {
  form: Partial<MenuItem>;
  setForm: (form: Partial<MenuItem>) => void;
  categories: FoodCategory[];
  onSave: () => void;
  onCancel: () => void;
  isSaving?: boolean;
}

const EditRow: React.FC<EditRowProps> = ({ form, setForm, categories, onSave, onCancel, isSaving }) => {
  return (
    <div className="bg-[#1A1A1F] p-5 rounded-2xl border border-[#FF5A1F]/50 space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-bold text-[#A1A1AA] mb-1">식당 이름 & 대표메뉴</label>
          <input
            type="text"
            value={form.name || ''}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            className="w-full bg-[#09090B] border border-[#3F3F46] rounded-xl px-3 py-2 text-sm text-[#FAFAFA] focus:outline-none focus:border-[#FF5A1F]"
            placeholder="예: 백소정 - 마제소바"
          />
        </div>
        <div>
          <label className="block text-xs font-bold text-[#A1A1AA] mb-1">카테고리</label>
          <select
            value={form.category || 'korean'}
            onChange={(e) => setForm({ ...form, category: e.target.value as FoodCategory })}
            className="w-full bg-[#09090B] border border-[#3F3F46] rounded-xl px-3 py-2 text-sm text-[#FAFAFA] focus:outline-none focus:border-[#FF5A1F]"
          >
            {categories.map(c => (
              <option key={c} value={c}>{CATEGORY_LABELS[c]?.label}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs font-bold text-[#A1A1AA] mb-1">한줄 설명 (Tagline)</label>
          <input
            type="text"
            value={form.tagline || ''}
            onChange={(e) => setForm({ ...form, tagline: e.target.value })}
            className="w-full bg-[#09090B] border border-[#3F3F46] rounded-xl px-3 py-2 text-sm text-[#FAFAFA] focus:outline-none focus:border-[#FF5A1F]"
            placeholder="간단한 설명"
          />
        </div>
        <div>
          <label className="block text-xs font-bold text-[#A1A1AA] mb-1">위치 (Location)</label>
          <input
            type="text"
            value={form.location || ''}
            onChange={(e) => setForm({ ...form, location: e.target.value })}
            className="w-full bg-[#09090B] border border-[#3F3F46] rounded-xl px-3 py-2 text-sm text-[#FAFAFA] focus:outline-none focus:border-[#FF5A1F]"
            placeholder="예: 스마트케이 B동 1층"
          />
        </div>
        <div>
          <label className="block text-xs font-bold text-[#A1A1AA] mb-1">이미지 URL</label>
          <input
            type="text"
            value={form.image || ''}
            onChange={(e) => setForm({ ...form, image: e.target.value })}
            className="w-full bg-[#09090B] border border-[#3F3F46] rounded-xl px-3 py-2 text-sm text-[#FAFAFA] focus:outline-none focus:border-[#FF5A1F]"
          />
        </div>
        <div className="flex gap-2">
          <div className="w-1/3">
            <label className="block text-xs font-bold text-[#A1A1AA] mb-1">이모지</label>
            <input
              type="text"
              value={form.emoji || ''}
              onChange={(e) => setForm({ ...form, emoji: e.target.value })}
              className="w-full bg-[#09090B] border border-[#3F3F46] rounded-xl px-3 py-2 text-sm text-[#FAFAFA] focus:outline-none focus:border-[#FF5A1F] text-center"
            />
          </div>
          <div className="w-2/3">
            <label className="block text-xs font-bold text-[#A1A1AA] mb-1">온도</label>
            <select
              value={form.temperature || 'hot'}
              onChange={(e) => setForm({ ...form, temperature: e.target.value as any })}
              className="w-full bg-[#09090B] border border-[#3F3F46] rounded-xl px-3 py-2 text-sm text-[#FAFAFA] focus:outline-none focus:border-[#FF5A1F]"
            >
              <option value="hot">Hot (뜨거움)</option>
              <option value="warm">Warm (따뜻함)</option>
              <option value="cold">Cold (차가움)</option>
            </select>
          </div>
        </div>
        <div className="sm:col-span-2">
          <label className="flex items-center justify-between p-3.5 rounded-xl bg-[#09090B] border border-[#3F3F46] cursor-pointer hover:border-[#10B981] transition-colors">
            <div className="flex items-center gap-2.5">
              <CreditCard className="w-4 h-4 text-[#34D399] shrink-0" />
              <div>
                <span className="text-xs font-bold text-[#FAFAFA] block">
                  과천토리 (과천지역화폐) 가맹점 여부
                </span>
                <span className="text-[11px] text-[#A1A1AA]">
                  체크 시 과천토리 가맹점 배지가 표시되며 가맹점 우선 뽑기(2배 확률 / 전용 필터)가 적용됩니다.
                </span>
              </div>
            </div>
            <input
              type="checkbox"
              checked={Boolean(form.isGwacheonTori)}
              onChange={(e) => setForm({ ...form, isGwacheonTori: e.target.checked })}
              className="w-4 h-4 rounded border-[#3F3F46] bg-[#1A1A1F] text-[#10B981] focus:ring-[#10B981]"
            />
          </label>
        </div>
      </div>
      <div className="flex justify-end gap-2 pt-2">
        <button
          onClick={onCancel}
          className="px-4 py-2 bg-[#09090B] hover:bg-[#24242B] text-[#FAFAFA] border border-[#3F3F46] rounded-xl text-xs sm:text-sm font-bold transition-colors flex items-center gap-1 cursor-pointer"
        >
          <X className="w-4 h-4" /> 취소
        </button>
        <button
          onClick={onSave}
          disabled={isSaving}
          className="px-5 py-2 original-orange-btn disabled:opacity-50 rounded-xl text-xs sm:text-sm font-extrabold transition-colors flex items-center gap-1 cursor-pointer"
        >
          <Save className="w-4 h-4" /> {isSaving ? '저장 중...' : '저장'}
        </button>
      </div>
    </div>
  );
};
