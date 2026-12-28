'use client';

import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
  useRef,
} from 'react';
import {
  Household,
  HouseholdMember,
  StoreCategory,
  CalendarEvent,
  ShoppingItem,
  HouseholdNeed,
  TodoCategory,
  TodoItem,
  TodoRecurrence,
  TodoScope,
  LeisureActivity,
  LeisureIdea,
  LeisureAudience,
  GoogleSyncConfig,
  TodoPriority,
  NeedPriority,
} from '@/types/family';
import {
  INITIAL_HOUSEHOLD,
  INITIAL_MEMBERS,
  INITIAL_STORE_CATEGORIES,
  INITIAL_SHOPPING_ITEMS,
  INITIAL_CALENDAR_EVENTS,
  INITIAL_HOUSEHOLD_NEEDS,
  INITIAL_TODO_CATEGORIES,
  INITIAL_TODOS,
  INITIAL_LEISURE_ACTIVITIES,
  INITIAL_GOOGLE_SYNC_CONFIG,
  MEMBER_SANDRO_ID,
  MEMBER_FRAU_ID,
  MEMBER_TOCHTER_ID,
} from '@/lib/seed-data';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/client';

const STORAGE_KEY = 'family_hub_offline_cache_v2';

export interface AddShoppingInput {
  name: string;
  quantity?: number | null;
  unit?: string | null;
  store_category_slug?: string;
  source_meal_plan_id?: string | null;
}

export interface AddTodoInput {
  title: string;
  notes?: string | null;
  category_slug?: string | null;
  priority: TodoPriority;
  scope?: TodoScope;
  assigned_member_id?: string | null;
  due_date?: string | null;
  recurrence_interval?: TodoRecurrence | null;
}

export const RECURRENCE_OPTIONS: { value: TodoRecurrence; label: string }[] = [
  { value: 'weekly', label: 'Wöchentlich' },
  { value: 'biweekly', label: 'Alle 2 Wochen' },
  { value: 'monthly', label: 'Monatlich' },
  { value: 'quarterly', label: 'Quartalsweise' },
  { value: 'semiannual', label: 'Halbjährlich' },
  { value: 'yearly', label: 'Jährlich' },
];

export function getRecurrenceLabel(interval?: TodoRecurrence | null): string | null {
  if (!interval) return null;
  return RECURRENCE_OPTIONS.find((o) => o.value === interval)?.label || null;
}

export function addRecurrenceInterval(baseDateIso: string, interval: TodoRecurrence): string {
  const [y, m, d] = baseDateIso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, d || 1));
  switch (interval) {
    case 'weekly':
      dt.setUTCDate(dt.getUTCDate() + 7);
      break;
    case 'biweekly':
      dt.setUTCDate(dt.getUTCDate() + 14);
      break;
    case 'monthly':
      dt.setUTCMonth(dt.getUTCMonth() + 1);
      break;
    case 'quarterly':
      dt.setUTCMonth(dt.getUTCMonth() + 3);
      break;
    case 'semiannual':
      dt.setUTCMonth(dt.getUTCMonth() + 6);
      break;
    case 'yearly':
      dt.setUTCFullYear(dt.getUTCFullYear() + 1);
      break;
  }
  return dt.toISOString().split('T')[0];
}

interface FamilyContextValue {
  household: Household;
  members: HouseholdMember[];
  activeMember: HouseholdMember;
  setActiveMemberId: (id: string) => void;
  isKioskMode: boolean;
  setIsKioskMode: (val: boolean) => void;
  isLiveSupabase: boolean;

  // Store Categories & Shopping List
  categories: StoreCategory[];
  reorderCategories: (orderedIds: string[]) => void;
  shoppingItems: ShoppingItem[];
  addOrMergeShoppingItems: (items: AddShoppingInput[]) => void;
  updateShoppingItem: (
    id: string,
    updates: Partial<Pick<ShoppingItem, 'name' | 'quantity' | 'unit' | 'store_category_slug'>>
  ) => void;
  toggleShoppingItem: (id: string) => void;
  completeShoppingItemAndRemove: (id: string) => ShoppingItem | null;
  restoreShoppingItem: (item: ShoppingItem) => void;
  deleteShoppingItem: (id: string) => void;
  clearCheckedShoppingItems: () => void;

  // Calendar Events & 2-Way Google Sync
  calendarEvents: CalendarEvent[];
  addCalendarEvent: (event: Omit<CalendarEvent, 'id' | 'household_id' | 'created_at' | 'created_by_member_id'>) => CalendarEvent;
  deleteCalendarEvent: (id: string) => void;
  googleSyncConfig: GoogleSyncConfig;
  updateGoogleSyncConfig: (partial: Partial<GoogleSyncConfig>) => void;
  isSyncingGoogle: boolean;
  syncWithGoogleCalendar: () => Promise<{ syncedCount: number; importedCount: number; mode: string; message: string }>;

  // Family ToDos & Categories
  todoCategories: TodoCategory[];
  addTodoCategory: (name: string, colorHex?: string) => TodoCategory;
  deleteTodoCategory: (id: string) => void;
  todos: TodoItem[];
  addTodo: (input: AddTodoInput) => TodoItem;
  updateTodo: (
    id: string,
    updates: Partial<
      Pick<
        TodoItem,
        | 'title'
        | 'notes'
        | 'category_slug'
        | 'priority'
        | 'scope'
        | 'assigned_member_id'
        | 'due_date'
        | 'recurrence_interval'
        | 'sort_order'
      >
    >
  ) => void;
  toggleTodoCompleted: (id: string) => void;
  completeTodoAndRemove: (id: string) => { previousTodo: TodoItem; nextDueDate: string | null } | null;
  restoreTodo: (todo: TodoItem) => void;
  reorderTodosWithinPriority: (priority: TodoPriority, orderedIds: string[]) => void;
  reorderPersonalTodos: (orderedIds: string[]) => void;
  claimTodo: (id: string, memberId: string | null) => void;
  deleteTodo: (id: string) => void;

  // Leisure Advisor & Bucket List
  leisureActivities: LeisureActivity[];
  leisureIdeas: LeisureIdea[];
  addLeisureIdea: (input: {
    title: string;
    audience: LeisureAudience;
    tags?: string[];
    url?: string | null;
    notes?: string | null;
  }) => void;
  deleteLeisureIdea: (id: string) => void;

  // Household Needs
  householdNeeds: HouseholdNeed[];
  addHouseholdNeed: (need: {
    title: string;
    product_url?: string | null;
    image_url?: string | null;
    merchant?: string | null;
    notes?: string | null;
    priority?: NeedPriority;
  }) => void;
  updateHouseholdNeed: (
    id: string,
    updates: Partial<Pick<HouseholdNeed, 'title' | 'notes' | 'priority' | 'product_url' | 'merchant'>>
  ) => void;
  toggleHouseholdNeedPurchased: (id: string) => void;
  completeNeedAndRemove: (id: string) => HouseholdNeed | null;
  restoreHouseholdNeed: (need: HouseholdNeed) => void;
  deleteHouseholdNeed: (id: string) => void;

  // iPad Kiosk Adult Profile Prompt (2-min session)
  isKioskActorPromptOpen: boolean;
  runWithKioskActor: (action: () => void) => void;
  confirmKioskActor: (memberId: string) => void;
  cancelKioskActor: () => void;

  // Helpers
  getMemberById: (id: string) => HouseholdMember | undefined;
  updateMemberColor: (memberId: string, colorHex: string) => void;
}

const FamilyContext = createContext<FamilyContextValue | null>(null);

function safeDb(promise: PromiseLike<{ error: any }>, actionName: string) {
  Promise.resolve(promise)
    .then(({ error }) => {
      if (error) console.error(`[Supabase] ${actionName} error:`, error);
    })
    .catch((err) => {
      console.error(`[Supabase] ${actionName} exception:`, err);
    });
}

function generateId(prefix: string): string {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export function normalizeIngredientName(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/^bio\s+/i, '');
}

export function detectStoreCategorySlug(rawName: string): string {
  const n = rawName.trim().toLowerCase();
  if (!n) return 'other';

  if (
    /(rüebli|karotte|apfel|äpfel|banane|tomate|gurke|salat|zwiebel|knoblauch|kartoffel|herdöpfel|zucchetti|zucchini|peperoni|paprika|brokkoli|blumenkohl|spinat|pilz|champignon|avocado|zitrone|limette|orange|mandarine|beere|erdbeere|himbeere|heidelbeere|traube|birne|mango|ananas|melone|kohl|lauch|sellerie|ingwer|kräuter|petersilie|basilikum|schnittlauch|koriander|obst|gemüse|früchte)/.test(
      n
    )
  ) {
    return 'produce';
  }
  if (
    /(brot|brötli|gipfeli|zopf|weggli|semmel|baguette|toast|tortilla|wrap|fladenbrot|pita|croissant|kuchen|gebäck|laugen|bürli|knäckebrot)/.test(
      n
    )
  ) {
    return 'bakery';
  }
  if (
    /(poulet|hähnchen|huhn|rind|schwein|kalb|hackfleisch|geschnetzeltes|steak|filet|wurst|bratwurst|cervelat|schinken|speck|salami|aufschnitt|lachs|forelle|thunfisch|fisch|crevetten|garnelen|tofu|seitan|tempeh|vegi|schnitzel|fleisch)/.test(
      n
    )
  ) {
    return 'meat_fish';
  }
  if (
    /(milch|käse|parmesan|mozzarella|gruyere|emmentaler|raclette|fondue|butter|bratbutter|rahm|vollrahm|halbrahm|sahne|joghurt|yogurt|quark|mascarpone|ricotta|frischkäse|hüttenkäse|crème fraîche|creme fraiche|ei|eier|hafermilch|sojamilch|margarine)/.test(
      n
    )
  ) {
    return 'dairy_eggs';
  }
  if (/(tiefkühl|tk-|glace|eiscreme|fischstäbli|tk\s|pommes)/.test(n)) {
    return 'frozen';
  }
  if (
    /(salz|pfeffer|paprikapulver|curry|oregano|zimt|muskat|bouillon|gemüsebouillon|hühnerbouillon|rindsbouillon|öl|olivenöl|rapsöl|sonnenblumenöl|essig|balsamico|senf|mayonnaise|ketchup|sojasauce|backpulver|hefe|vanillezucker|zucker|puderzucker|gewürz)/.test(
      n
    )
  ) {
    return 'spices_oils';
  }
  if (
    /(pasta|spaghetti|penne|teigwaren|nudeln|hörnli|lasagne|reis|risotto|risottoreis|basmatireis|mehl|haferflocken|müesli|cornflakes|linsen|kichererbsen|bohnen|mais|passata|pelati|tomatenmark|pesto|kokosmilch|konfitüre|marmelade|honig|nutella|schokolade|schoggi|chips|nüsse|mandeln|cracker|reiswaffeln|passierte)/.test(
      n
    )
  ) {
    return 'pantry';
  }
  if (
    /(wasser|mineralwasser|saft|orangensaft|apfelsaft|schorle|cola|rivella|eistee|kaffee|kaffeekapseln|tee|bier|wein|weisswein|rotwein|prosecco|sirup|getränk)/.test(
      n
    )
  ) {
    return 'beverages';
  }
  if (
    /(wc-papier|toilettenpapier|haushaltspapier|küchenrolle|spülmittel|abwaschmittel|tabs|geschirrspül|waschmittel|weichspüler|putzmittel|kehrichtsäcke|müllsäcke|alufolie|backpapier|frischhaltefolie|seife|duschgel|shampoo|zahnpasta|zahnbürste|deo|creme|windeln|feuchttücher|taschentücher)/.test(
      n
    )
  ) {
    return 'household_care';
  }

  return 'other';
}

const INITIAL_LEISURE_IDEAS: LeisureIdea[] = [
  {
    id: 'idea-date-therme',
    title: 'Abend in der Therme Zurzach oder Hürlimannbad',
    audience: 'couple',
    tags: ['Paar', 'Abend', 'Indoor'],
    url: 'https://www.thermalbad-zuerich.ch',
    notes: 'Perfekt für einen entspannten Freitagabend zu zweit',
    created_by_member_id: MEMBER_SANDRO_ID,
    created_at: new Date().toISOString(),
  },
  {
    id: 'idea-family-juckerhof',
    title: 'Zmorge & Hof-Spielplatz auf dem Juckerhof Seegräben',
    audience: 'family',
    tags: ['Familie', 'Halbtag', 'Outdoor'],
    url: 'https://www.juckerfarm.ch/hoefe/juckerhof/',
    notes: 'Nur ca. 10 Min. ab Grüt, ideal am Sonntagvormittag',
    created_by_member_id: MEMBER_FRAU_ID,
    created_at: new Date().toISOString(),
  },
];

export function FamilyProvider({ children }: { children: React.ReactNode }) {
  const [household, setHousehold] = useState<Household>(INITIAL_HOUSEHOLD);
  const [members, setMembers] = useState<HouseholdMember[]>(INITIAL_MEMBERS);
  const [activeMemberId, setActiveMemberIdState] = useState<string>(MEMBER_SANDRO_ID);
  const [isKioskMode, setIsKioskMode] = useState<boolean>(false);
  const [isKioskActorPromptOpen, setIsKioskActorPromptOpen] = useState<boolean>(false);
  const [categories, setCategories] = useState<StoreCategory[]>(INITIAL_STORE_CATEGORIES);
  const [shoppingItems, setShoppingItems] = useState<ShoppingItem[]>(INITIAL_SHOPPING_ITEMS);
  const [calendarEvents, setCalendarEvents] = useState<CalendarEvent[]>(
    INITIAL_CALENDAR_EVENTS.filter((e) => e.category !== 'meal' && e.category !== 'todo')
  );
  const [householdNeeds, setHouseholdNeeds] = useState<HouseholdNeed[]>(INITIAL_HOUSEHOLD_NEEDS);
  const [todoCategories, setTodoCategories] = useState<TodoCategory[]>(INITIAL_TODO_CATEGORIES);
  const [todos, setTodos] = useState<TodoItem[]>(INITIAL_TODOS);
  const [leisureActivities] = useState<LeisureActivity[]>(INITIAL_LEISURE_ACTIVITIES);
  const [leisureIdeas, setLeisureIdeas] = useState<LeisureIdea[]>(INITIAL_LEISURE_IDEAS);
  const [googleSyncConfig, setGoogleSyncConfig] = useState<GoogleSyncConfig>(INITIAL_GOOGLE_SYNC_CONFIG);
  const [isSyncingGoogle, setIsSyncingGoogle] = useState<boolean>(false);
  const [hydrated, setHydrated] = useState(false);

  const isSyncingRef = useRef<boolean>(false);
  const lastAutoSyncAtRef = useRef<number>(0);
  const activeMemberIdRef = useRef<string>(activeMemberId);
  const kioskSessionUntilRef = useRef<number>(0);
  const pendingKioskActionRef = useRef<(() => void) | null>(null);
  activeMemberIdRef.current = activeMemberId;
  const lastPendingSyncSigRef = useRef<string>('');
  const calendarEventsRef = useRef<CalendarEvent[]>(calendarEvents);
  const googleSyncConfigRef = useRef<GoogleSyncConfig>(googleSyncConfig);
  const membersRef = useRef<HouseholdMember[]>(members);

  calendarEventsRef.current = calendarEvents;
  googleSyncConfigRef.current = googleSyncConfig;
  membersRef.current = members;

  const isLiveSupabase = isSupabaseConfigured();

  // 1. Initial Load from LocalStorage Cache (for instant offline render)
  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.household) setHousehold(parsed.household);
        if (parsed.members) {
          const updatedMembers = (parsed.members as HouseholdMember[]).map((m) => {
            let next = m;
            if (m.id === MEMBER_FRAU_ID && (m.display_name === 'Frau' || m.short_code === 'FR')) {
              next = { ...next, display_name: 'Jenni', short_code: 'JE' };
            }
            if (m.id === MEMBER_TOCHTER_ID && (m.display_name === 'Tochter' || m.short_code === 'TO')) {
              next = { ...next, display_name: 'Chiara', short_code: 'CH' };
            }
            // Migrate old bright defaults to calm Stil C earth tones
            if (m.id === MEMBER_SANDRO_ID && next.color_hex === '#74956C') {
              next = { ...next, color_hex: '#5E7A61' };
            }
            if (m.id === MEMBER_FRAU_ID && next.color_hex === '#5CA6CE') {
              next = { ...next, color_hex: '#4B7A94' };
            }
            if (m.id === MEMBER_TOCHTER_ID && next.color_hex === '#EAB308') {
              next = { ...next, color_hex: '#C6923A' };
            }
            return next;
          });
          setMembers(updatedMembers);
        }
        if (parsed.activeMemberId) setActiveMemberIdState(parsed.activeMemberId);
        if (typeof parsed.isKioskMode === 'boolean') setIsKioskMode(parsed.isKioskMode);
        if (parsed.categories) setCategories(parsed.categories);
        if (parsed.shoppingItems) setShoppingItems(parsed.shoppingItems);
        if (parsed.calendarEvents) {
          setCalendarEvents(
            (parsed.calendarEvents as CalendarEvent[]).filter(
              (e) => e.category !== 'meal' && e.category !== 'todo'
            )
          );
        }
        if (parsed.householdNeeds) setHouseholdNeeds(parsed.householdNeeds);
        if (parsed.todoCategories) {
          const customCats = (parsed.todoCategories as TodoCategory[]).filter(
            (c) =>
              !c.is_default &&
              !['sandro', 'kita', 'family', 'household', 'child', 'admin_finance'].includes(
                c.slug.toLowerCase()
              ) &&
              c.name.trim().toLowerCase() !== 'sandro'
          );
          setTodoCategories([...INITIAL_TODO_CATEGORIES, ...customCats]);
        }
        if (parsed.todos) {
          const cleanedTodos = (parsed.todos as TodoItem[]).map((t) => {
            const slug = t.category_slug?.toLowerCase();
            if (slug === 'kita') return { ...t, category_slug: 'child' };
            if (slug === 'sandro' || slug === 'family') return { ...t, category_slug: null };
            return t;
          });
          setTodos(cleanedTodos);
        }
        if (parsed.leisureIdeas) setLeisureIdeas(parsed.leisureIdeas);
        if (parsed.googleSyncConfig) setGoogleSyncConfig(parsed.googleSyncConfig);
      }
    } catch (e) {
      console.warn('Could not load local state:', e);
    } finally {
      setHydrated(true);
    }

    const handleStorage = (event: StorageEvent) => {
      if (event.key === STORAGE_KEY && event.newValue) {
        try {
          const parsed = JSON.parse(event.newValue);
          if (parsed.shoppingItems) setShoppingItems(parsed.shoppingItems);
          if (parsed.calendarEvents) {
            setCalendarEvents(
              (parsed.calendarEvents as CalendarEvent[]).filter(
                (e) => e.category !== 'meal' && e.category !== 'todo'
              )
            );
          }
          if (parsed.householdNeeds) setHouseholdNeeds(parsed.householdNeeds);
          if (parsed.todoCategories) setTodoCategories(parsed.todoCategories);
          if (parsed.todos) setTodos(parsed.todos);
          if (parsed.leisureIdeas) setLeisureIdeas(parsed.leisureIdeas);
        } catch {
          // ignore
        }
      }
    };

    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  // 2. Persist to localStorage whenever state changes
  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          household,
          members,
          activeMemberId,
          isKioskMode,
          categories,
          shoppingItems,
          calendarEvents,
          householdNeeds,
          todoCategories,
          todos,
          leisureIdeas,
          googleSyncConfig,
        })
      );
    } catch (e) {
      console.warn('Could not persist local state:', e);
    }
  }, [
    hydrated,
    household,
    members,
    activeMemberId,
    isKioskMode,
    categories,
    shoppingItems,
    calendarEvents,
    householdNeeds,
    todoCategories,
    todos,
    leisureIdeas,
    googleSyncConfig,
  ]);

  const isFetchingSupabaseRef = useRef<boolean>(false);

  const fetchSupabaseData = useCallback(
    async (allowInitialSeed = false) => {
      if (!isLiveSupabase || isFetchingSupabaseRef.current) return;
      const supabase = createClient();
      if (!supabase) return;

      isFetchingSupabaseRef.current = true;
      try {
        const [shopRes, todoRes, eventRes, needRes] = await Promise.all([
          supabase.from('shopping_items').select('*').order('created_at', { ascending: false }),
          supabase.from('todos').select('*').order('created_at', { ascending: false }),
          supabase.from('calendar_events').select('*').order('start_at', { ascending: true }),
          supabase.from('household_needs').select('*').order('created_at', { ascending: false }),
        ]);

        if (!shopRes.error && Array.isArray(shopRes.data)) {
          if (shopRes.data.length > 0 || !allowInitialSeed) {
            setShoppingItems(shopRes.data as ShoppingItem[]);
          } else {
            await supabase.from('shopping_items').insert(INITIAL_SHOPPING_ITEMS);
          }
        }

        if (!todoRes.error && Array.isArray(todoRes.data)) {
          if (todoRes.data.length > 0 || !allowInitialSeed) {
            setTodos(todoRes.data as TodoItem[]);
          } else {
            await supabase.from('todos').insert(INITIAL_TODOS);
          }
        }

        if (!eventRes.error && Array.isArray(eventRes.data)) {
          const cleanEvents = (eventRes.data as CalendarEvent[]).filter(
            (e) => e.category !== 'meal' && e.category !== 'todo'
          );
          if (cleanEvents.length > 0 || !allowInitialSeed) {
            setCalendarEvents(cleanEvents);
          } else {
            const initialClean = INITIAL_CALENDAR_EVENTS.filter(
              (e) => e.category !== 'meal' && e.category !== 'todo'
            );
            await supabase.from('calendar_events').insert(initialClean);
          }
        }

        if (!needRes.error && Array.isArray(needRes.data)) {
          if (needRes.data.length > 0 || !allowInitialSeed) {
            setHouseholdNeeds(needRes.data as HouseholdNeed[]);
          } else {
            await supabase.from('household_needs').insert(INITIAL_HOUSEHOLD_NEEDS);
          }
        }
      } catch (err) {
        console.warn('Supabase fetch fallback to local cache:', err);
      } finally {
        isFetchingSupabaseRef.current = false;
      }
    },
    [isLiveSupabase]
  );

  // 3. Supabase Live Sync (Initial Data Fetch + 20s Background Polling + Focus/Online Refresh + Realtime)
  useEffect(() => {
    if (!isLiveSupabase) return;
    const supabase = createClient();
    if (!supabase) return;

    void fetchSupabaseData(true);

    const pollIntervalId = setInterval(() => {
      if (document.visibilityState === 'visible') {
        void fetchSupabaseData(false);
      }
    }, 20_000);

    const handleResumeSync = () => {
      if (document.visibilityState === 'visible') {
        void fetchSupabaseData(false);
      }
    };

    document.addEventListener('visibilitychange', handleResumeSync);
    window.addEventListener('focus', handleResumeSync);
    window.addEventListener('online', handleResumeSync);

    // Multi-table Realtime WebSocket
    const channel = supabase
      .channel('family-hub-sync-channel')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'shopping_items' }, (payload: any) => {
        if (payload.eventType === 'INSERT') {
          const newItem = payload.new as ShoppingItem;
          setShoppingItems((prev) => (prev.some((i) => i.id === newItem.id) ? prev : [newItem, ...prev]));
        } else if (payload.eventType === 'UPDATE') {
          const updated = payload.new as ShoppingItem;
          setShoppingItems((prev) => prev.map((i) => (i.id === updated.id ? updated : i)));
        } else if (payload.eventType === 'DELETE') {
          const oldId = payload.old.id;
          setShoppingItems((prev) => prev.filter((i) => i.id !== oldId));
        }
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'todos' }, (payload: any) => {
        if (payload.eventType === 'INSERT') {
          const newTodo = payload.new as TodoItem;
          setTodos((prev) => (prev.some((t) => t.id === newTodo.id) ? prev : [newTodo, ...prev]));
        } else if (payload.eventType === 'UPDATE') {
          const updated = payload.new as TodoItem;
          setTodos((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
        } else if (payload.eventType === 'DELETE') {
          const oldId = payload.old.id;
          setTodos((prev) => prev.filter((t) => t.id !== oldId));
        }
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'calendar_events' }, (payload: any) => {
        if (payload.eventType === 'INSERT') {
          const newEv = payload.new as CalendarEvent;
          if (newEv.category === 'meal' || newEv.category === 'todo') return;
          setCalendarEvents((prev) =>
            prev.some((e) => e.id === newEv.id)
              ? prev
              : [...prev, newEv].sort((a, b) => new Date(a.start_at).getTime() - new Date(b.start_at).getTime())
          );
        } else if (payload.eventType === 'UPDATE') {
          const updated = payload.new as CalendarEvent;
          if (updated.category === 'meal' || updated.category === 'todo') return;
          setCalendarEvents((prev) => prev.map((e) => (e.id === updated.id ? updated : e)));
        } else if (payload.eventType === 'DELETE') {
          const oldId = payload.old.id;
          setCalendarEvents((prev) => prev.filter((e) => e.id !== oldId));
        }
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'household_needs' }, (payload: any) => {
        if (payload.eventType === 'INSERT') {
          const newNeed = payload.new as HouseholdNeed;
          setHouseholdNeeds((prev) => (prev.some((n) => n.id === newNeed.id) ? prev : [newNeed, ...prev]));
        } else if (payload.eventType === 'UPDATE') {
          const updated = payload.new as HouseholdNeed;
          setHouseholdNeeds((prev) => prev.map((n) => (n.id === updated.id ? updated : n)));
        } else if (payload.eventType === 'DELETE') {
          const oldId = payload.old.id;
          setHouseholdNeeds((prev) => prev.filter((n) => n.id !== oldId));
        }
      })
      .subscribe();

    return () => {
      clearInterval(pollIntervalId);
      document.removeEventListener('visibilitychange', handleResumeSync);
      window.removeEventListener('focus', handleResumeSync);
      window.removeEventListener('online', handleResumeSync);
      supabase.removeChannel(channel);
    };
  }, [fetchSupabaseData, isLiveSupabase]);

  const activeMember =
    members.find((m) => m.id === activeMemberId) ||
    members.find((m) => m.is_selectable_actor) ||
    members[0];

  const nonKioskMemberIds = members.filter((m) => m.role !== 'kiosk').map((m) => m.id);
  const adultMemberIds = members.filter((m) => m.role === 'adult').map((m) => m.id);

  const setActiveMemberId = useCallback((id: string) => {
    setActiveMemberIdState(id);
  }, []);

  const getMemberById = useCallback(
    (id: string) => members.find((m) => m.id === id),
    [members]
  );

  // Category Reordering
  const reorderCategories = useCallback((orderedIds: string[]) => {
    setCategories((prev) =>
      orderedIds
        .map((id, idx) => {
          const found = prev.find((c) => c.id === id);
          return found ? { ...found, sort_order: (idx + 1) * 10 } : null;
        })
        .filter((c): c is StoreCategory => c !== null)
    );
  }, []);

  // Smart Merge Shopping Items
  const addOrMergeShoppingItems = useCallback(
    (newInputs: AddShoppingInput[]) => {
      const itemsToInsert: ShoppingItem[] = [];
      const itemsToUpdate: ShoppingItem[] = [];

      setShoppingItems((prev) => {
        const updated = [...prev];

        for (const input of newInputs) {
          if (!input.name.trim()) continue;
          const norm = normalizeIngredientName(input.name);
          const unitNorm = (input.unit || '').trim().toLowerCase();

          const existingIdx = updated.findIndex(
            (item) =>
              !item.is_checked &&
              item.normalized_name === norm &&
              (item.unit || '').trim().toLowerCase() === unitNorm
          );

          if (existingIdx > -1) {
            const existing = updated[existingIdx];
            const combinedQty =
              existing.quantity !== null && input.quantity !== undefined && input.quantity !== null
                ? Number((existing.quantity + input.quantity).toFixed(2))
                : existing.quantity ?? input.quantity ?? null;

            const modItem: ShoppingItem = {
              ...existing,
              quantity: combinedQty,
              created_by_member_id: activeMemberIdRef.current,
            };
            updated[existingIdx] = modItem;
            itemsToUpdate.push(modItem);
          } else {
            const autoCat =
              input.store_category_slug && input.store_category_slug !== 'auto'
                ? input.store_category_slug
                : detectStoreCategorySlug(input.name);

            const newItem: ShoppingItem = {
              id: generateId('shop'),
              household_id: household.id,
              name: input.name.trim(),
              normalized_name: norm,
              quantity: input.quantity ?? null,
              unit: input.unit ?? null,
              store_category_slug: autoCat,
              source_meal_plan_id: input.source_meal_plan_id ?? null,
              is_checked: false,
              created_by_member_id: activeMemberIdRef.current,
              created_at: new Date().toISOString(),
            };
            updated.unshift(newItem);
            itemsToInsert.push(newItem);
          }
        }
        return updated;
      });

      if (isLiveSupabase) {
        const supabase = createClient();
        if (supabase) {
          if (itemsToInsert.length > 0) {
            safeDb(supabase.from('shopping_items').insert(itemsToInsert), 'insert shopping_items');
          }
          for (const item of itemsToUpdate) {
            safeDb(
              supabase.from('shopping_items').update({ quantity: item.quantity }).eq('id', item.id),
              'update shopping_item'
            );
          }
        }
      }
    },
    [activeMember.id, household.id, isLiveSupabase]
  );

  const updateShoppingItem = useCallback(
    (
      id: string,
      updates: Partial<Pick<ShoppingItem, 'name' | 'quantity' | 'unit' | 'store_category_slug'>>
    ) => {
      const dbUpdates: Record<string, any> = { ...updates };
      if (updates.name !== undefined) {
        dbUpdates.name = updates.name.trim();
        dbUpdates.normalized_name = normalizeIngredientName(updates.name);
      }

      setShoppingItems((prev) =>
        prev.map((item) => (item.id === id ? { ...item, ...dbUpdates } : item))
      );

      if (isLiveSupabase) {
        const supabase = createClient();
        if (supabase) {
          safeDb(
            supabase.from('shopping_items').update(dbUpdates).eq('id', id),
            'update shopping_item fields'
          );
        }
      }
    },
    [isLiveSupabase]
  );

  const toggleShoppingItem = useCallback((id: string) => {
    const target = shoppingItems.find((item) => item.id === id);
    if (!target) return;

    const newChecked = !target.is_checked;
    const newCheckedAt = newChecked ? new Date().toISOString() : null;

    setShoppingItems((prev) =>
      prev.map((item) =>
        item.id === id
          ? {
              ...item,
              is_checked: newChecked,
              checked_at: newCheckedAt,
            }
          : item
      )
    );

    if (isLiveSupabase) {
      const supabase = createClient();
      if (supabase) {
        safeDb(
          supabase
            .from('shopping_items')
            .update({ is_checked: newChecked, checked_at: newCheckedAt })
            .eq('id', id),
          'toggle shopping_item'
        );
      }
    }
  }, [isLiveSupabase, shoppingItems]);

  const deleteShoppingItem = useCallback((id: string) => {
    setShoppingItems((prev) => prev.filter((item) => item.id !== id));

    if (isLiveSupabase) {
      const supabase = createClient();
      if (supabase) {
        safeDb(supabase.from('shopping_items').delete().eq('id', id), 'delete shopping_item');
      }
    }
  }, [isLiveSupabase]);

  const completeShoppingItemAndRemove = useCallback(
    (id: string): ShoppingItem | null => {
      const target = shoppingItems.find((item) => item.id === id);
      if (!target) return null;

      setShoppingItems((prev) => prev.filter((item) => item.id !== id));

      if (isLiveSupabase) {
        const supabase = createClient();
        if (supabase) {
          safeDb(supabase.from('shopping_items').delete().eq('id', id), 'complete+delete shopping_item');
        }
      }
      return target;
    },
    [isLiveSupabase, shoppingItems]
  );

  const restoreShoppingItem = useCallback(
    (item: ShoppingItem) => {
      const restored: ShoppingItem = { ...item, is_checked: false, checked_at: null };
      setShoppingItems((prev) => (prev.some((i) => i.id === restored.id) ? prev : [restored, ...prev]));

      if (isLiveSupabase) {
        const supabase = createClient();
        if (supabase) {
          safeDb(supabase.from('shopping_items').upsert(restored), 'restore shopping_item');
        }
      }
    },
    [isLiveSupabase]
  );

  const clearCheckedShoppingItems = useCallback(() => {
    setShoppingItems((prev) => prev.filter((item) => !item.is_checked));

    if (isLiveSupabase) {
      const supabase = createClient();
      if (supabase) {
        safeDb(supabase.from('shopping_items').delete().eq('is_checked', true), 'clearChecked shopping_items');
      }
    }
  }, [isLiveSupabase]);

  // Calendar Events
  const addCalendarEvent = useCallback(
    (eventInput: Omit<CalendarEvent, 'id' | 'household_id' | 'created_at' | 'created_by_member_id'>): CalendarEvent => {
      const newEvent: CalendarEvent = {
        ...eventInput,
        id: generateId('ev'),
        household_id: household.id,
        sync_status: eventInput.sync_status || 'pending',
        created_by_member_id: activeMemberIdRef.current,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      setCalendarEvents((prev) =>
        [...prev, newEvent].sort((a, b) => new Date(a.start_at).getTime() - new Date(b.start_at).getTime())
      );

      if (isLiveSupabase) {
        const supabase = createClient();
        if (supabase) {
          safeDb(supabase.from('calendar_events').insert(newEvent), 'insert calendar_event');
        }
      }

      return newEvent;
    },
    [activeMember.id, household.id, isLiveSupabase]
  );

  const deleteCalendarEvent = useCallback((id: string) => {
    const target = calendarEventsRef.current.find((e) => e.id === id);
    setCalendarEvents((prev) => prev.filter((e) => e.id !== id));

    if (target?.external_event_id && !target.external_event_id.startsWith('gcal-')) {
      fetch('/api/calendar/google-sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ deleteExternalEventId: target.external_event_id }),
      }).catch(() => null);
    }

    if (isLiveSupabase) {
      const supabase = createClient();
      if (supabase) {
        safeDb(supabase.from('calendar_events').delete().eq('id', id), 'delete calendar_event');
      }
    }
  }, [isLiveSupabase]);

  // ToDo Categories & ToDos (with Automatic Calendar Deadline Sync)
  const addTodoCategory = useCallback(
    (name: string, colorHex = '#74956C'): TodoCategory => {
      const slug =
        name
          .trim()
          .toLowerCase()
          .replace(/[^a-z0-9äöüß]+/g, '-')
          .replace(/^-|-$/g, '') || `cat-${Date.now()}`;

      const existing = todoCategories.find((c) => c.slug === slug);
      if (existing) return existing;

      const newCat: TodoCategory = {
        id: generateId('tcat'),
        household_id: household.id,
        slug,
        name: name.trim(),
        color_hex: colorHex,
        is_default: false,
      };
      setTodoCategories((prev) => [...prev, newCat]);
      return newCat;
    },
    [household.id, todoCategories]
  );

  const deleteTodoCategory = useCallback(
    (id: string) => {
      const target = todoCategories.find((c) => c.id === id);
      if (!target) return;
      setTodoCategories((prev) => prev.filter((c) => c.id !== id));
      setTodos((prev) =>
        prev.map((t) =>
          t.category_slug === target.slug ? { ...t, category_slug: null } : t
        )
      );
      if (isLiveSupabase) {
        const supabase = createClient();
        if (supabase) {
          safeDb(
            supabase
              .from('todos')
              .update({ category_slug: null })
              .eq('category_slug', target.slug),
            'clear deleted category from todos'
          );
        }
      }
    },
    [isLiveSupabase, todoCategories]
  );

  const addTodo = useCallback(
    (input: AddTodoInput): TodoItem => {
      const samePriorityItems = todos.filter((t) => t.priority === (input.priority || 'normal'));
      const minSortOrder = samePriorityItems.reduce(
        (min, t) => Math.min(min, typeof t.sort_order === 'number' ? t.sort_order : 0),
        0
      );

      const newTodo: TodoItem = {
        id: generateId('todo'),
        household_id: household.id,
        title: input.title.trim(),
        notes: input.notes?.trim() || null,
        category_slug: input.category_slug === undefined ? null : input.category_slug,
        priority: input.priority || 'normal',
        scope: input.scope || 'family',
        assigned_member_id: input.assigned_member_id || null,
        due_date: input.due_date || null,
        recurrence_interval: input.recurrence_interval || null,
        sort_order: minSortOrder - 10,
        is_completed: false,
        created_by_member_id: activeMemberIdRef.current,
        created_at: new Date().toISOString(),
      };

      setTodos((prev) => [newTodo, ...prev]);

      if (isLiveSupabase) {
        const supabase = createClient();
        if (supabase) {
          safeDb(supabase.from('todos').insert(newTodo), 'insert todo');
        }
      }

      return newTodo;
    },
    [household.id, isLiveSupabase, todos]
  );

  const toggleTodoCompleted = useCallback(
    (id: string) => {
      const target = todos.find((t) => t.id === id);
      if (!target) return;

      const nowCompleted = !target.is_completed;
      const completedAt = nowCompleted ? new Date().toISOString() : null;
      const completedBy = nowCompleted ? activeMemberIdRef.current : null;

      setTodos((prev) =>
        prev.map((t) =>
          t.id === id
            ? {
                ...t,
                is_completed: nowCompleted,
                completed_by_member_id: completedBy,
                completed_at: completedAt,
              }
            : t
        )
      );

      if (isLiveSupabase) {
        const supabase = createClient();
        if (supabase) {
          safeDb(
            supabase
              .from('todos')
              .update({
                is_completed: nowCompleted,
                completed_by_member_id: completedBy,
                completed_at: completedAt,
              })
              .eq('id', id),
            'toggle todo'
          );
        }
      }
    },
    [isLiveSupabase, todos]
  );

  const completeTodoAndRemove = useCallback(
    (id: string): { previousTodo: TodoItem; nextDueDate: string | null } | null => {
      const target = todos.find((t) => t.id === id);
      if (!target) return null;

      if (target.recurrence_interval) {
        const todayIso = new Date().toISOString().split('T')[0];
        const nextDueDate = addRecurrenceInterval(todayIso, target.recurrence_interval);
        const updatedTodo: TodoItem = {
          ...target,
          due_date: nextDueDate,
          is_completed: false,
          completed_by_member_id: null,
          completed_at: null,
        };

        setTodos((prev) => prev.map((t) => (t.id === id ? updatedTodo : t)));

        if (isLiveSupabase) {
          const supabase = createClient();
          if (supabase) {
            safeDb(
              supabase
                .from('todos')
                .update({
                  due_date: nextDueDate,
                  is_completed: false,
                  completed_by_member_id: null,
                  completed_at: null,
                })
                .eq('id', id),
              'reschedule recurring todo'
            );
          }
        }

        return { previousTodo: target, nextDueDate };
      }

      setTodos((prev) => prev.filter((t) => t.id !== id));

      if (isLiveSupabase) {
        const supabase = createClient();
        if (supabase) {
          safeDb(supabase.from('todos').delete().eq('id', id), 'complete+delete todo');
        }
      }

      return { previousTodo: target, nextDueDate: null };
    },
    [isLiveSupabase, todos]
  );

  const restoreTodo = useCallback(
    (todo: TodoItem) => {
      const restored: TodoItem = {
        ...todo,
        is_completed: false,
        completed_at: null,
        completed_by_member_id: null,
      };
      setTodos((prev) =>
        prev.some((t) => t.id === restored.id)
          ? prev.map((t) => (t.id === restored.id ? restored : t))
          : [restored, ...prev]
      );

      if (isLiveSupabase) {
        const supabase = createClient();
        if (supabase) {
          safeDb(supabase.from('todos').upsert(restored), 'restore todo');
        }
      }
    },
    [isLiveSupabase]
  );

  const reorderTodosWithinPriority = useCallback(
    (priority: TodoPriority, orderedIds: string[]) => {
      const orderMap = new Map<string, number>();
      orderedIds.forEach((id, idx) => orderMap.set(id, (idx + 1) * 10));

      setTodos((prev) =>
        prev.map((t) =>
          t.priority === priority && orderMap.has(t.id)
            ? { ...t, sort_order: orderMap.get(t.id)! }
            : t
        )
      );

      if (isLiveSupabase) {
        const supabase = createClient();
        if (supabase) {
          orderedIds.forEach((id, idx) => {
            safeDb(
              supabase
                .from('todos')
                .update({ sort_order: (idx + 1) * 10 })
                .eq('id', id),
              'reorder todo'
            );
          });
        }
      }
    },
    [isLiveSupabase]
  );

  const reorderPersonalTodos = useCallback(
    (orderedIds: string[]) => {
      const orderMap = new Map<string, number>();
      orderedIds.forEach((id, idx) => orderMap.set(id, (idx + 1) * 10));

      setTodos((prev) =>
        prev.map((t) =>
          orderMap.has(t.id) ? { ...t, sort_order: orderMap.get(t.id)! } : t
        )
      );

      if (isLiveSupabase) {
        const supabase = createClient();
        if (supabase) {
          orderedIds.forEach((id, idx) => {
            safeDb(
              supabase
                .from('todos')
                .update({ sort_order: (idx + 1) * 10 })
                .eq('id', id),
              'reorder personal todo'
            );
          });
        }
      }
    },
    [isLiveSupabase]
  );

  const claimTodo = useCallback(
    (id: string, memberId: string | null) => {
      setTodos((prev) =>
        prev.map((t) => (t.id === id ? { ...t, assigned_member_id: memberId } : t))
      );

      if (isLiveSupabase) {
        const supabase = createClient();
        if (supabase) {
          safeDb(
            supabase.from('todos').update({ assigned_member_id: memberId }).eq('id', id),
            'claim todo'
          );
        }
      }
    },
    [isLiveSupabase]
  );

  const updateTodo = useCallback(
    (
      id: string,
      updates: {
        title?: string;
        notes?: string | null;
        category_slug?: string | null;
        priority?: TodoPriority;
        scope?: TodoScope;
        assigned_member_id?: string | null;
        due_date?: string | null;
        recurrence_interval?: TodoRecurrence | null;
        sort_order?: number | null;
      }
    ) => {
      const existing = todos.find((t) => t.id === id);
      if (!existing) return;

      const sanitizedUpdates = {
        ...(updates.title !== undefined ? { title: updates.title.trim() } : {}),
        ...(updates.notes !== undefined ? { notes: updates.notes?.trim() || null } : {}),
        ...(updates.category_slug !== undefined ? { category_slug: updates.category_slug } : {}),
        ...(updates.priority !== undefined ? { priority: updates.priority } : {}),
        ...(updates.scope !== undefined ? { scope: updates.scope } : {}),
        ...(updates.assigned_member_id !== undefined
          ? { assigned_member_id: updates.assigned_member_id }
          : {}),
        ...(updates.due_date !== undefined ? { due_date: updates.due_date || null } : {}),
        ...(updates.recurrence_interval !== undefined
          ? { recurrence_interval: updates.recurrence_interval }
          : {}),
        ...(updates.sort_order !== undefined ? { sort_order: updates.sort_order } : {}),
      };

      const todoObj: TodoItem = {
        ...existing,
        ...sanitizedUpdates,
      };

      setTodos((prev) => prev.map((t) => (t.id === id ? todoObj : t)));

      if (isLiveSupabase) {
        const supabase = createClient();
        if (supabase) {
          safeDb(supabase.from('todos').update(sanitizedUpdates).eq('id', id), 'update todo');
        }
      }
    },
    [isLiveSupabase, todos]
  );

  const deleteTodo = useCallback((id: string) => {
    setTodos((prev) => prev.filter((t) => t.id !== id));

    if (isLiveSupabase) {
      const supabase = createClient();
      if (supabase) {
        safeDb(supabase.from('todos').delete().eq('id', id), 'delete todo');
      }
    }
  }, [isLiveSupabase]);

  // Bidirectional Google Calendar Sync
  const updateGoogleSyncConfig = useCallback((partial: Partial<GoogleSyncConfig>) => {
    setGoogleSyncConfig((prev) => ({ ...prev, ...partial }));
  }, []);

  const syncWithGoogleCalendar = useCallback(async () => {
    if (isSyncingRef.current) {
      return {
        syncedCount: 0,
        importedCount: 0,
        mode: 'skipped',
        message: 'Synchronisation läuft bereits.',
      };
    }

    isSyncingRef.current = true;
    setIsSyncingGoogle(true);
    try {
      const currentConfig = googleSyncConfigRef.current;
      const response = await fetch('/api/calendar/google-sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          calendarId:
            currentConfig.calendar_id && currentConfig.calendar_id !== 'primary'
              ? currentConfig.calendar_id
              : undefined,
          syncMeals: currentConfig.sync_meals,
          syncTodos: currentConfig.sync_todos,
          events: calendarEventsRef.current,
          members: membersRef.current.map((m) => ({
            id: m.id,
            display_name: m.display_name,
          })),
        }),
      });

      const data = await response.json();
      if (data.mergedEvents && Array.isArray(data.mergedEvents)) {
        const sortedEvents = [...(data.mergedEvents as CalendarEvent[])].sort(
          (a, b) => new Date(a.start_at).getTime() - new Date(b.start_at).getTime()
        );
        setCalendarEvents(sortedEvents);

        if (isLiveSupabase && sortedEvents.length > 0) {
          const supabase = createClient();
          if (supabase) {
            safeDb(
              supabase.from('calendar_events').upsert(sortedEvents),
              'upsert synced calendar_events'
            );
          }
        }
      }

      const nowIso = new Date().toISOString();
      lastAutoSyncAtRef.current = Date.now();
      setGoogleSyncConfig((prev) => ({ ...prev, last_synced_at: nowIso }));

      return {
        syncedCount: data.pushedCount ?? 0,
        importedCount: data.pulledCount ?? 0,
        mode: data.mode || 'local-bridge',
        message:
          data.message ||
          'Bidirektionale Synchronisation mit Google Kalender erfolgreich abgeschlossen.',
      };
    } catch (err: any) {
      return {
        syncedCount: 0,
        importedCount: 0,
        mode: 'error',
        message: err?.message || 'Synchronisation fehlgeschlagen.',
      };
    } finally {
      isSyncingRef.current = false;
      setIsSyncingGoogle(false);
    }
  }, [isLiveSupabase]);

  // Initial & periodic (5 min + window focus) automatic Google Calendar Sync
  useEffect(() => {
    if (!hydrated) return;

    const runAutoSync = () => {
      lastAutoSyncAtRef.current = Date.now();
      void syncWithGoogleCalendar();
    };

    const initTimer = setTimeout(runAutoSync, 400);
    const intervalId = setInterval(runAutoSync, 5 * 60 * 1000);

    const handleFocus = () => {
      if (Date.now() - lastAutoSyncAtRef.current > 60_000) {
        runAutoSync();
      }
    };
    window.addEventListener('focus', handleFocus);

    return () => {
      clearTimeout(initTimer);
      clearInterval(intervalId);
      window.removeEventListener('focus', handleFocus);
    };
  }, [hydrated, syncWithGoogleCalendar]);

  // Automatic push when local calendar events become pending
  useEffect(() => {
    if (!hydrated) return;
    const pendingEvents = calendarEvents.filter((e) => e.sync_status === 'pending');
    const sig = pendingEvents
      .map((e) => `${e.id}:${e.updated_at || ''}`)
      .sort()
      .join('|');

    if (!sig) {
      lastPendingSyncSigRef.current = '';
      return;
    }

    if (sig === lastPendingSyncSigRef.current) return;
    lastPendingSyncSigRef.current = sig;

    const timer = setTimeout(() => {
      lastAutoSyncAtRef.current = Date.now();
      void syncWithGoogleCalendar();
    }, 1200);

    return () => clearTimeout(timer);
  }, [calendarEvents, hydrated, syncWithGoogleCalendar]);

  // Household Needs (Bedarf)
  const addHouseholdNeed = useCallback(
    (needInput: {
      title: string;
      product_url?: string | null;
      image_url?: string | null;
      merchant?: string | null;
      notes?: string | null;
      priority?: NeedPriority;
    }) => {
      if (!needInput.title.trim()) return;
      const newNeed: HouseholdNeed = {
        id: generateId('need'),
        household_id: household.id,
        title: needInput.title.trim(),
        product_url: needInput.product_url || null,
        image_url: needInput.image_url || null,
        merchant: needInput.merchant || (needInput.product_url?.includes('galaxus') ? 'galaxus.ch' : null),
        notes: needInput.notes || null,
        priority: needInput.priority || 'normal',
        is_purchased: false,
        created_by_member_id: activeMemberIdRef.current,
        created_at: new Date().toISOString(),
      };
      setHouseholdNeeds((prev) => [newNeed, ...prev]);

      if (isLiveSupabase) {
        const supabase = createClient();
        if (supabase) {
          safeDb(supabase.from('household_needs').insert(newNeed), 'insert household_need');
        }
      }
    },
    [activeMember.id, household.id, isLiveSupabase]
  );

  const toggleHouseholdNeedPurchased = useCallback((id: string) => {
    const target = householdNeeds.find((n) => n.id === id);
    if (!target) return;

    const newPurchased = !target.is_purchased;
    const newPurchasedAt = newPurchased ? new Date().toISOString() : null;

    setHouseholdNeeds((prev) =>
      prev.map((n) =>
        n.id === id
          ? {
              ...n,
              is_purchased: newPurchased,
              purchased_at: newPurchasedAt,
            }
          : n
      )
    );

    if (isLiveSupabase) {
      const supabase = createClient();
      if (supabase) {
        safeDb(
          supabase
            .from('household_needs')
            .update({ is_purchased: newPurchased, purchased_at: newPurchasedAt })
            .eq('id', id),
          'toggle household_need'
        );
      }
    }
  }, [householdNeeds, isLiveSupabase]);

  const updateHouseholdNeed = useCallback(
    (
      id: string,
      updates: {
        title?: string;
        notes?: string | null;
        priority?: NeedPriority;
        product_url?: string | null;
      }
    ) => {
      setHouseholdNeeds((prev) =>
        prev.map((n) => {
          if (n.id !== id) return n;
          return {
            ...n,
            ...(updates.title !== undefined ? { title: updates.title.trim() } : {}),
            ...(updates.notes !== undefined ? { notes: updates.notes?.trim() || null } : {}),
            ...(updates.priority !== undefined ? { priority: updates.priority } : {}),
            ...(updates.product_url !== undefined ? { product_url: updates.product_url || null } : {}),
          };
        })
      );

      if (isLiveSupabase) {
        const supabase = createClient();
        if (supabase) {
          safeDb(
            supabase.from('household_needs').update(updates).eq('id', id),
            'update household_need'
          );
        }
      }
    },
    [isLiveSupabase]
  );

  const deleteHouseholdNeed = useCallback((id: string) => {
    setHouseholdNeeds((prev) => prev.filter((n) => n.id !== id));

    if (isLiveSupabase) {
      const supabase = createClient();
      if (supabase) {
        safeDb(supabase.from('household_needs').delete().eq('id', id), 'delete household_need');
      }
    }
  }, [isLiveSupabase]);

  const completeNeedAndRemove = useCallback(
    (id: string): HouseholdNeed | null => {
      const target = householdNeeds.find((n) => n.id === id);
      if (!target) return null;

      setHouseholdNeeds((prev) => prev.filter((n) => n.id !== id));

      if (isLiveSupabase) {
        const supabase = createClient();
        if (supabase) {
          safeDb(supabase.from('household_needs').delete().eq('id', id), 'complete+delete household_need');
        }
      }
      return target;
    },
    [householdNeeds, isLiveSupabase]
  );

  const restoreHouseholdNeed = useCallback(
    (need: HouseholdNeed) => {
      const restored: HouseholdNeed = { ...need, is_purchased: false, purchased_at: null };
      setHouseholdNeeds((prev) => (prev.some((n) => n.id === restored.id) ? prev : [restored, ...prev]));

      if (isLiveSupabase) {
        const supabase = createClient();
        if (supabase) {
          safeDb(supabase.from('household_needs').upsert(restored), 'restore household_need');
        }
      }
    },
    [isLiveSupabase]
  );

  // Leisure Bucket List
  const addLeisureIdea = useCallback(
    (input: {
      title: string;
      audience: LeisureAudience;
      tags?: string[];
      url?: string | null;
      notes?: string | null;
    }) => {
      if (!input.title.trim()) return;
      const newIdea: LeisureIdea = {
        id: generateId('idea'),
        title: input.title.trim(),
        audience: input.audience,
        tags: input.tags || [],
        url: input.url?.trim() || null,
        notes: input.notes?.trim() || null,
        created_by_member_id: activeMemberIdRef.current,
        created_at: new Date().toISOString(),
      };
      setLeisureIdeas((prev) => [newIdea, ...prev]);
    },
    []
  );

  const deleteLeisureIdea = useCallback((id: string) => {
    setLeisureIdeas((prev) => prev.filter((idea) => idea.id !== id));
  }, []);

  // iPad Kiosk Adult Profile Prompt (2-min session)
  const runWithKioskActor = useCallback(
    (action: () => void) => {
      if (!isKioskMode) {
        action();
        return;
      }
      if (Date.now() < kioskSessionUntilRef.current) {
        kioskSessionUntilRef.current = Date.now() + 2 * 60 * 1000;
        action();
        return;
      }
      pendingKioskActionRef.current = action;
      setIsKioskActorPromptOpen(true);
    },
    [isKioskMode]
  );

  const confirmKioskActor = useCallback((memberId: string) => {
    activeMemberIdRef.current = memberId;
    setActiveMemberIdState(memberId);
    kioskSessionUntilRef.current = Date.now() + 2 * 60 * 1000;
    setIsKioskActorPromptOpen(false);
    const pending = pendingKioskActionRef.current;
    pendingKioskActionRef.current = null;
    if (pending) pending();
  }, []);

  const cancelKioskActor = useCallback(() => {
    pendingKioskActionRef.current = null;
    setIsKioskActorPromptOpen(false);
  }, []);

  const updateMemberColor = useCallback((memberId: string, colorHex: string) => {
    setMembers((prev) => prev.map((m) => (m.id === memberId ? { ...m, color_hex: colorHex } : m)));
  }, []);

  return (
    <FamilyContext.Provider
      value={{
        household,
        members,
        activeMember,
        setActiveMemberId,
        isKioskMode,
        setIsKioskMode,
        isLiveSupabase,
        categories: [...categories].sort((a, b) => a.sort_order - b.sort_order),
        reorderCategories,
        shoppingItems,
        addOrMergeShoppingItems,
        updateShoppingItem,
        toggleShoppingItem,
        completeShoppingItemAndRemove,
        restoreShoppingItem,
        deleteShoppingItem,
        clearCheckedShoppingItems,
        calendarEvents,
        addCalendarEvent,
        deleteCalendarEvent,
        googleSyncConfig,
        updateGoogleSyncConfig,
        isSyncingGoogle,
        syncWithGoogleCalendar,
        todoCategories,
        addTodoCategory,
        deleteTodoCategory,
        todos,
        addTodo,
        updateTodo,
        toggleTodoCompleted,
        completeTodoAndRemove,
        restoreTodo,
        reorderTodosWithinPriority,
        reorderPersonalTodos,
        claimTodo,
        deleteTodo,
        leisureActivities,
        leisureIdeas,
        addLeisureIdea,
        deleteLeisureIdea,
        householdNeeds,
        addHouseholdNeed,
        updateHouseholdNeed,
        toggleHouseholdNeedPurchased,
        completeNeedAndRemove,
        restoreHouseholdNeed,
        deleteHouseholdNeed,
        isKioskActorPromptOpen,
        runWithKioskActor,
        confirmKioskActor,
        cancelKioskActor,
        getMemberById,
        updateMemberColor,
      }}
    >
      {children}
    </FamilyContext.Provider>
  );
}

export function useFamily() {
  const ctx = useContext(FamilyContext);
  if (!ctx) {
    throw new Error('useFamily must be used within a FamilyProvider');
  }
  return ctx;
}
