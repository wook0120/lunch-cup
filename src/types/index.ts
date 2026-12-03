export type FoodCategory = 
  | 'all' 
  | 'korean' 
  | 'japanese' 
  | 'chinese' 
  | 'western' 
  | 'diet' 
  | 'asian';

export interface MenuItem {
  id: string;
  name: string;
  category: FoodCategory;
  emoji: string;
  tagline: string;
  image: string;
  location?: string; // e.g. "스마트케이 B동", "디테크타워", "상상자이타워"
  calories?: string;
  temperature?: 'hot' | 'cold' | 'warm';
  isGwacheonTori?: boolean; // 과천토리(과천지역화폐) 가맹점 여부
}

export type ToriFilterMode = 'boost2x' | 'only' | 'all';

export type TournamentRound = 32 | 16 | 8 | 4 | 2;

export interface MatchPair {
  item1: MenuItem;
  item2: MenuItem;
}

export interface MatchHistory {
  round: number; // e.g. 16, 8, 4, 2
  matchIndex: number;
  currentRoundItems: MenuItem[];
  nextRoundItems: MenuItem[];
}

export type VisitSource = 'tournament' | 'roulette' | 'manual';

export interface VisitRecord {
  id: string;
  visitDate: string; // YYYY-MM-DD
  createdAt: number; // timestamp
  storeId?: string; // Reference to MenuItem.id (optional if manually typed)
  storeName: string; // Snapshot of restaurant name (persists even if master is deleted)
  category?: FoodCategory;
  emoji?: string;
  location?: string;
  isGwacheonTori?: boolean;
  source: VisitSource;
  memo?: string;
}

