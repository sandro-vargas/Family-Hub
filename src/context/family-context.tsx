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
  Recipe,
  MealWish,
  MealPlan,
  ShoppingItem,
  HouseholdNeed,
  TodoCategory,
  TodoItem,
  LeisureActivity,
  GoogleSyncConfig,
  MealSlotType,
  TodoPriority,
  NeedPriority,
} from '@/types/family';
import {
  INITIAL_HOUSEHOLD,
  INITIAL_MEMBERS,
  INITIAL_STORE_CATEGORIES,
  INITIAL_RECIPES,
  INITIAL_MEAL_WISHES,
  INITIAL_MEAL_PLANS,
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
  category_slug: string;
  priority: TodoPriority;
  assigned_member_id?: string | null;
  due_date?: string | null;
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
  deleteShoppingItem: (id: string) => void;
  clearCheckedShoppingItems: () => void;

  // Meals, Wishes & Recipes
  recipes: Recipe[];
  addRecipe: (recipe: Omit<Recipe, 'id' | 'household_id' | 'created_at' | 'created_by_member_id'>) => Recipe;
  updateRecipe: (
    id: string,
    updates: Partial<Omit<Recipe, 'id' | 'household_id' | 'created_at' | 'created_by_member_id'>>
  ) => void;
  mealWishes: MealWish[];
  addMealWish: (title: string, preferred_cooking_method: 'standard' | 'thermomix', notes?: string) => void;
  deleteMealWish: (id: string) => void;
  mealPlans: MealPlan[];
  addMealPlan: (plan: Omit<MealPlan, 'id' | 'household_id' | 'created_at' | 'created_by_member_id'>) => MealPlan;
  updateMealPlan: (
    id: string,
    updates: Partial<Pick<MealPlan, 'planned_date' | 'slot_type' | 'custom_title' | 'portions' | 'cooking_method' | 'notes' | 'includes_next_day_lunch'>>
  ) => void;
  updateMealPlanPortions: (planId: string, portions: number) => void;
  deleteMealPlan: (id: string) => void;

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
  todos: TodoItem[];
  addTodo: (input: AddTodoInput) => TodoItem;
  updateTodo: (
    id: string,
    updates: Partial<Pick<TodoItem, 'title' | 'notes' | 'category_slug' | 'priority' | 'assigned_member_id' | 'due_date'>>
  ) => void;
  toggleTodoCompleted: (id: string) => void;
  claimTodo: (id: string, memberId: string | null) => void;
  deleteTodo: (id: string) => void;

  // Leisure Advisor
  leisureActivities: LeisureActivity[];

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
  deleteHouseholdNeed: (id: string) => void;

  // Helpers
  getMemberById: (id: string) => HouseholdMember | undefined;
  updateMemberColor: (memberId: string, colorHex: string) => void;
  updateDefaultPortions: (portions: number) => void;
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

function getNextDayIso(dateIso: string): string {
  const [y, m, d] = dateIso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, (d || 1) + 1));
  return dt.toISOString().split('T')[0];
}

function buildMealCalendarEvents(
  plan: MealPlan,
  householdId: string,
  allMemberIds: string[],
  createdByMemberId: string
): CalendarEvent[] {
  const events: CalendarEvent[] = [];
  const startHour = plan.slot_type === 'lunch' ? '12:00:00' : '18:30:00';
  const endHour = plan.slot_type === 'lunch' ? '13:00:00' : '19:30:00';
  const slotLabel = plan.slot_type === 'lunch' ? 'Mittagessen' : 'Abendessen';

  events.push({
    id: `ev-meal-${plan.id}-main`,
    household_id: householdId,
    title: `🍽️ ${slotLabel}: ${plan.custom_title} (${plan.portions} Portionen)`,
    description: `Essensplan (${
      plan.cooking_method === 'thermomix' ? 'Thermomix' : 'Herkömmlich'
    }) • ${plan.portions} Portionen${
      plan.includes_next_day_lunch ? ' (inkl. Mittagessen am Folgetag zum Aufwärmen)' : ''
    }`,
    location: 'Zuhause (8624 Grüt)',
    start_at: new Date(`${plan.planned_date}T${startHour}`).toISOString(),
    end_at: new Date(`${plan.planned_date}T${endHour}`).toISOString(),
    is_all_day: false,
    assigned_member_ids: allMemberIds,
    category: 'meal',
    source_meal_plan_id: plan.id,
    external_url: plan.cookidoo_url || null,
    sync_status: 'pending',
    created_by_member_id: createdByMemberId,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  });

  if (plan.includes_next_day_lunch) {
    const nextDay = getNextDayIso(plan.planned_date);
    events.push({
      id: `ev-meal-${plan.id}-warmup`,
      household_id: householdId,
      title: `🥡 Mittagessen (Aufwärmen): ${plan.custom_title} (${plan.portions} Port.)`,
      description: `Reste vom Vorabend aufwärmen (gekocht: ${plan.portions} Portionen)`,
      location: 'Zuhause (8624 Grüt)',
      start_at: new Date(`${nextDay}T12:00:00`).toISOString(),
      end_at: new Date(`${nextDay}T13:00:00`).toISOString(),
      is_all_day: false,
      assigned_member_ids: allMemberIds,
      category: 'meal',
      source_meal_plan_id: plan.id,
      sync_status: 'pending',
      created_by_member_id: createdByMemberId,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    });
  }

  return events;
}

export function FamilyProvider({ children }: { children: React.ReactNode }) {
  const [household, setHousehold] = useState<Household>(INITIAL_HOUSEHOLD);
  const [members, setMembers] = useState<HouseholdMember[]>(INITIAL_MEMBERS);
  const [activeMemberId, setActiveMemberIdState] = useState<string>(MEMBER_SANDRO_ID);
  const [isKioskMode, setIsKioskMode] = useState<boolean>(false);
  const [categories, setCategories] = useState<StoreCategory[]>(INITIAL_STORE_CATEGORIES);
  const [recipes, setRecipes] = useState<Recipe[]>(INITIAL_RECIPES);
  const [mealWishes, setMealWishes] = useState<MealWish[]>(INITIAL_MEAL_WISHES);
  const [mealPlans, setMealPlans] = useState<MealPlan[]>(INITIAL_MEAL_PLANS);
  const [shoppingItems, setShoppingItems] = useState<ShoppingItem[]>(INITIAL_SHOPPING_ITEMS);
  const [calendarEvents, setCalendarEvents] = useState<CalendarEvent[]>(INITIAL_CALENDAR_EVENTS);
  const [householdNeeds, setHouseholdNeeds] = useState<HouseholdNeed[]>(INITIAL_HOUSEHOLD_NEEDS);
  const [todoCategories, setTodoCategories] = useState<TodoCategory[]>(INITIAL_TODO_CATEGORIES);
  const [todos, setTodos] = useState<TodoItem[]>(INITIAL_TODOS);
  const [leisureActivities] = useState<LeisureActivity[]>(INITIAL_LEISURE_ACTIVITIES);
  const [googleSyncConfig, setGoogleSyncConfig] = useState<GoogleSyncConfig>(INITIAL_GOOGLE_SYNC_CONFIG);
  const [isSyncingGoogle, setIsSyncingGoogle] = useState<boolean>(false);
  const [hydrated, setHydrated] = useState(false);

  const isSyncingRef = useRef<boolean>(false);
  const lastAutoSyncAtRef = useRef<number>(0);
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
            if (m.id === MEMBER_FRAU_ID && (m.display_name === 'Frau' || m.short_code === 'FR')) {
              return { ...m, display_name: 'Jenni', short_code: 'JE' };
            }
            if (m.id === MEMBER_TOCHTER_ID && (m.display_name === 'Tochter' || m.short_code === 'TO')) {
              return { ...m, display_name: 'Chiara', short_code: 'CH' };
            }
            return m;
          });
          setMembers(updatedMembers);
        }
        if (parsed.activeMemberId) setActiveMemberIdState(parsed.activeMemberId);
        if (typeof parsed.isKioskMode === 'boolean') setIsKioskMode(parsed.isKioskMode);
        if (parsed.categories) setCategories(parsed.categories);
        if (parsed.recipes) setRecipes(parsed.recipes);
        if (parsed.mealWishes) setMealWishes(parsed.mealWishes);
        if (parsed.mealPlans) setMealPlans(parsed.mealPlans);
        if (parsed.shoppingItems) setShoppingItems(parsed.shoppingItems);
        if (parsed.calendarEvents) setCalendarEvents(parsed.calendarEvents);
        if (parsed.householdNeeds) setHouseholdNeeds(parsed.householdNeeds);
        if (parsed.todoCategories) setTodoCategories(parsed.todoCategories);
        if (parsed.todos) setTodos(parsed.todos);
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
          if (parsed.mealPlans) setMealPlans(parsed.mealPlans);
          if (parsed.mealWishes) setMealWishes(parsed.mealWishes);
          if (parsed.calendarEvents) setCalendarEvents(parsed.calendarEvents);
          if (parsed.householdNeeds) setHouseholdNeeds(parsed.householdNeeds);
          if (parsed.todoCategories) setTodoCategories(parsed.todoCategories);
          if (parsed.todos) setTodos(parsed.todos);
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
          recipes,
          mealWishes,
          mealPlans,
          shoppingItems,
          calendarEvents,
          householdNeeds,
          todoCategories,
          todos,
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
    recipes,
    mealWishes,
    mealPlans,
    shoppingItems,
    calendarEvents,
    householdNeeds,
    todoCategories,
    todos,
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
        const [
          shopRes,
          todoRes,
          eventRes,
          mealRes,
          needRes,
          wishRes,
          recipeRes,
        ] = await Promise.all([
          supabase.from('shopping_items').select('*').order('created_at', { ascending: false }),
          supabase.from('todos').select('*').order('created_at', { ascending: false }),
          supabase.from('calendar_events').select('*').order('start_at', { ascending: true }),
          supabase.from('meal_plans').select('*').order('planned_date', { ascending: true }),
          supabase.from('household_needs').select('*').order('created_at', { ascending: false }),
          supabase.from('meal_wishes').select('*').order('created_at', { ascending: false }),
          supabase.from('recipes').select('*').order('created_at', { ascending: false }),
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
          if (eventRes.data.length > 0 || !allowInitialSeed) {
            setCalendarEvents(eventRes.data as CalendarEvent[]);
          } else {
            await supabase.from('calendar_events').insert(INITIAL_CALENDAR_EVENTS);
          }
        }

        if (!mealRes.error && Array.isArray(mealRes.data)) {
          if (mealRes.data.length > 0 || !allowInitialSeed) {
            setMealPlans(mealRes.data as MealPlan[]);
          } else {
            await supabase.from('meal_plans').insert(INITIAL_MEAL_PLANS);
          }
        }

        if (!needRes.error && Array.isArray(needRes.data)) {
          if (needRes.data.length > 0 || !allowInitialSeed) {
            setHouseholdNeeds(needRes.data as HouseholdNeed[]);
          } else {
            await supabase.from('household_needs').insert(INITIAL_HOUSEHOLD_NEEDS);
          }
        }

        if (!wishRes.error && Array.isArray(wishRes.data)) {
          setMealWishes(wishRes.data as MealWish[]);
        }

        if (!recipeRes.error && Array.isArray(recipeRes.data) && recipeRes.data.length > 0) {
          setRecipes(recipeRes.data as Recipe[]);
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
          setCalendarEvents((prev) =>
            prev.some((e) => e.id === newEv.id)
              ? prev
              : [...prev, newEv].sort((a, b) => new Date(a.start_at).getTime() - new Date(b.start_at).getTime())
          );
        } else if (payload.eventType === 'UPDATE') {
          const updated = payload.new as CalendarEvent;
          setCalendarEvents((prev) => prev.map((e) => (e.id === updated.id ? updated : e)));
        } else if (payload.eventType === 'DELETE') {
          const oldId = payload.old.id;
          setCalendarEvents((prev) => prev.filter((e) => e.id !== oldId));
        }
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'meal_plans' }, (payload: any) => {
        if (payload.eventType === 'INSERT') {
          const newPlan = payload.new as MealPlan;
          setMealPlans((prev) => (prev.some((p) => p.id === newPlan.id) ? prev : [...prev, newPlan]));
        } else if (payload.eventType === 'UPDATE') {
          const updated = payload.new as MealPlan;
          setMealPlans((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
        } else if (payload.eventType === 'DELETE') {
          const oldId = payload.old.id;
          setMealPlans((prev) => prev.filter((p) => p.id !== oldId));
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
      .on('postgres_changes', { event: '*', schema: 'public', table: 'meal_wishes' }, (payload: any) => {
        if (payload.eventType === 'INSERT') {
          const newWish = payload.new as MealWish;
          setMealWishes((prev) => (prev.some((w) => w.id === newWish.id) ? prev : [newWish, ...prev]));
        } else if (payload.eventType === 'UPDATE') {
          const updated = payload.new as MealWish;
          setMealWishes((prev) => prev.map((w) => (w.id === updated.id ? updated : w)));
        } else if (payload.eventType === 'DELETE') {
          const oldId = payload.old.id;
          setMealWishes((prev) => prev.filter((w) => w.id !== oldId));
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
              created_by_member_id: activeMember.id,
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
              created_by_member_id: activeMember.id,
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

  const clearCheckedShoppingItems = useCallback(() => {
    setShoppingItems((prev) => prev.filter((item) => !item.is_checked));

    if (isLiveSupabase) {
      const supabase = createClient();
      if (supabase) {
        safeDb(supabase.from('shopping_items').delete().eq('is_checked', true), 'clearChecked shopping_items');
      }
    }
  }, [isLiveSupabase]);

  // Recipes
  const addRecipe = useCallback(
    (recipeInput: Omit<Recipe, 'id' | 'household_id' | 'created_at' | 'created_by_member_id'>): Recipe => {
      const newRecipe: Recipe = {
        ...recipeInput,
        id: generateId('rec'),
        household_id: household.id,
        created_by_member_id: activeMember.id,
        created_at: new Date().toISOString(),
      };
      setRecipes((prev) => [newRecipe, ...prev]);

      if (isLiveSupabase) {
        const supabase = createClient();
        if (supabase) {
          safeDb(supabase.from('recipes').insert(newRecipe), 'insert recipe');
        }
      }

      return newRecipe;
    },
    [activeMember.id, household.id, isLiveSupabase]
  );

  const updateRecipe = useCallback(
    (
      id: string,
      updates: Partial<Omit<Recipe, 'id' | 'household_id' | 'created_at' | 'created_by_member_id'>>
    ) => {
      setRecipes((prev) => prev.map((r) => (r.id === id ? { ...r, ...updates } : r)));

      if (isLiveSupabase) {
        const supabase = createClient();
        if (supabase) {
          safeDb(supabase.from('recipes').update(updates).eq('id', id), 'update recipe');
        }
      }
    },
    [isLiveSupabase]
  );

  // Meal Wishes
  const addMealWish = useCallback(
    (title: string, preferred_cooking_method: 'standard' | 'thermomix', notes?: string) => {
      if (!title.trim()) return;
      const newWish: MealWish = {
        id: generateId('mw'),
        household_id: household.id,
        title: title.trim(),
        notes: notes?.trim() || null,
        preferred_cooking_method,
        is_fulfilled: false,
        created_by_member_id: activeMember.id,
        created_at: new Date().toISOString(),
      };
      setMealWishes((prev) => [newWish, ...prev]);

      if (isLiveSupabase) {
        const supabase = createClient();
        if (supabase) {
          safeDb(supabase.from('meal_wishes').insert(newWish), 'insert meal_wish');
        }
      }
    },
    [activeMember.id, household.id, isLiveSupabase]
  );

  const deleteMealWish = useCallback((id: string) => {
    setMealWishes((prev) => prev.filter((w) => w.id !== id));

    if (isLiveSupabase) {
      const supabase = createClient();
      if (supabase) {
        safeDb(supabase.from('meal_wishes').delete().eq('id', id), 'delete meal_wish');
      }
    }
  }, [isLiveSupabase]);

  // Meal Plans + Automatic Calendar Sync (Category: 'meal') + Auto-Remove from Meal Wishes
  const addMealPlan = useCallback(
    (planInput: Omit<MealPlan, 'id' | 'household_id' | 'created_at' | 'created_by_member_id'>): MealPlan => {
      const newPlan: MealPlan = {
        ...planInput,
        id: generateId('mp'),
        household_id: household.id,
        created_by_member_id: activeMember.id,
        created_at: new Date().toISOString(),
      };
      setMealPlans((prev) => [...prev, newPlan]);

      // Automatically remove matching wish from mealWishes when scheduled
      const normPlannedTitle = newPlan.custom_title.trim().toLowerCase();
      const matchingWishIds: string[] = [];
      setMealWishes((prev) =>
        prev.filter((w) => {
          const matchesTitle = w.title.trim().toLowerCase() === normPlannedTitle;
          const matchesRecipe = Boolean(newPlan.recipe_id && w.linked_recipe_id === newPlan.recipe_id);
          if (matchesTitle || matchesRecipe) {
            matchingWishIds.push(w.id);
            return false;
          }
          return true;
        })
      );

      const generatedMealEvents = buildMealCalendarEvents(
        newPlan,
        household.id,
        nonKioskMemberIds,
        activeMember.id
      );

      setCalendarEvents((prev) =>
        [...prev, ...generatedMealEvents].sort(
          (a, b) => new Date(a.start_at).getTime() - new Date(b.start_at).getTime()
        )
      );

      if (isLiveSupabase) {
        const supabase = createClient();
        if (supabase) {
          safeDb(supabase.from('meal_plans').insert(newPlan), 'insert meal_plan');
          safeDb(supabase.from('calendar_events').insert(generatedMealEvents), 'insert meal calendar_events');
          if (matchingWishIds.length > 0) {
            safeDb(
              supabase.from('meal_wishes').delete().in('id', matchingWishIds),
              'auto-remove fulfilled meal_wishes'
            );
          }
        }
      }

      return newPlan;
    },
    [activeMember.id, household.id, isLiveSupabase, nonKioskMemberIds]
  );

  const updateMealPlan = useCallback(
    (
      id: string,
      updates: Partial<
        Pick<
          MealPlan,
          | 'planned_date'
          | 'slot_type'
          | 'custom_title'
          | 'portions'
          | 'cooking_method'
          | 'notes'
          | 'includes_next_day_lunch'
        >
      >
    ) => {
      const existing = mealPlans.find((p) => p.id === id);
      if (!existing) return;

      const updatedPlanObj: MealPlan = { ...existing, ...updates };

      setMealPlans((prev) =>
        prev.map((p) => (p.id === id ? updatedPlanObj : p))
      );

      const rebuiltEvents = buildMealCalendarEvents(
        updatedPlanObj,
        household.id,
        nonKioskMemberIds,
        activeMember.id
      );

      setCalendarEvents((prev) =>
        [...prev.filter((ev) => ev.source_meal_plan_id !== id), ...rebuiltEvents].sort(
          (a, b) => new Date(a.start_at).getTime() - new Date(b.start_at).getTime()
        )
      );

      if (isLiveSupabase) {
        const supabase = createClient();
        if (supabase) {
          safeDb(supabase.from('meal_plans').update(updates).eq('id', id), 'update meal_plan');
          safeDb(
            supabase.from('calendar_events').delete().eq('source_meal_plan_id', id),
            'delete old meal calendar_events'
          );
          safeDb(
            supabase.from('calendar_events').insert(rebuiltEvents),
            'insert updated meal calendar_events'
          );
        }
      }
    },
    [activeMember.id, household.id, isLiveSupabase, mealPlans, nonKioskMemberIds]
  );

  const updateMealPlanPortions = useCallback(
    (planId: string, newPortions: number) => {
      const existing = mealPlans.find((p) => p.id === planId);
      if (!existing) return;

      const clamped = Math.max(1, Math.min(12, newPortions));
      const targetTitle = existing.custom_title;
      const targetSlot: MealSlotType = existing.slot_type;
      const targetNextDayLunch = existing.includes_next_day_lunch;
      const notesToSave = existing.includes_next_day_lunch
        ? `${clamped} Portionen (inkl. Mittagessen am nächsten Tag zum Aufwärmen)`
        : `${clamped} Portionen`;

      setMealPlans((prev) =>
        prev.map((p) =>
          p.id === planId
            ? {
                ...p,
                portions: clamped,
                notes: notesToSave,
              }
            : p
        )
      );

      setCalendarEvents((prev) =>
        prev.map((ev) => {
          if (ev.source_meal_plan_id !== planId) return ev;
          const isWarmup = ev.id.endsWith('-warmup') || ev.title.includes('Aufwärmen');
          const baseTitle = targetTitle || ev.title;
          if (isWarmup) {
            return {
              ...ev,
              title: `🥡 Mittagessen (Aufwärmen): ${baseTitle} (${clamped} Port.)`,
              description: `Reste vom Vorabend aufwärmen (gekocht: ${clamped} Portionen)`,
              sync_status: 'pending',
              updated_at: new Date().toISOString(),
            };
          }
          const slotLabel = targetSlot === 'lunch' ? 'Mittagessen' : 'Abendessen';
          return {
            ...ev,
            title: `🍽️ ${slotLabel}: ${baseTitle} (${clamped} Portionen)`,
            description: `Essensplan • ${clamped} Portionen${
              targetNextDayLunch ? ' (inkl. Mittagessen am Folgetag zum Aufwärmen)' : ''
            }`,
            sync_status: 'pending',
            updated_at: new Date().toISOString(),
          };
        })
      );

      if (isLiveSupabase) {
        const supabase = createClient();
        if (supabase) {
          safeDb(
            supabase.from('meal_plans').update({ portions: clamped, notes: notesToSave }).eq('id', planId),
            'update meal_plan portions'
          );
        }
      }
    },
    [isLiveSupabase, mealPlans]
  );

  const deleteMealPlan = useCallback((id: string) => {
    setMealPlans((prev) => prev.filter((p) => p.id !== id));
    setCalendarEvents((prev) => prev.filter((e) => e.source_meal_plan_id !== id));

    if (isLiveSupabase) {
      const supabase = createClient();
      if (supabase) {
        safeDb(supabase.from('meal_plans').delete().eq('id', id), 'delete meal_plan');
        safeDb(supabase.from('calendar_events').delete().eq('source_meal_plan_id', id), 'delete linked calendar_events');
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
        created_by_member_id: activeMember.id,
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

  const addTodo = useCallback(
    (input: AddTodoInput): TodoItem => {
      const newTodo: TodoItem = {
        id: generateId('todo'),
        household_id: household.id,
        title: input.title.trim(),
        notes: input.notes?.trim() || null,
        category_slug: input.category_slug || 'family',
        priority: input.priority || 'normal',
        assigned_member_id: input.assigned_member_id || null,
        due_date: input.due_date || null,
        is_completed: false,
        created_by_member_id: activeMember.id,
        created_at: new Date().toISOString(),
      };

      setTodos((prev) => [newTodo, ...prev]);

      let deadlineEvent: CalendarEvent | null = null;
      if (newTodo.due_date) {
        const catObj = todoCategories.find((c) => c.slug === newTodo.category_slug);
        const catLabel = catObj ? catObj.name : 'ToDo';
        const assignedIds = newTodo.assigned_member_id
          ? [newTodo.assigned_member_id]
          : adultMemberIds;

        deadlineEvent = {
          id: `ev-todo-${newTodo.id}`,
          household_id: household.id,
          title: `📌 Deadline [${catLabel}]: ${newTodo.title}`,
          description: `${
            newTodo.notes ? `${newTodo.notes} • ` : ''
          }${
            newTodo.assigned_member_id
              ? 'Zugewiesenes Familien-ToDo'
              : 'Offen für alle (jeder kann übernehmen)'
          }`,
          location: '8624 Grüt (ZH)',
          start_at: `${newTodo.due_date}T00:00:00.000Z`,
          end_at: `${newTodo.due_date}T23:59:59.000Z`,
          is_all_day: true,
          assigned_member_ids: assignedIds,
          category: 'todo',
          source_todo_id: newTodo.id,
          sync_status: 'pending',
          created_by_member_id: activeMember.id,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        };

        setCalendarEvents((prev) =>
          [...prev, deadlineEvent!].sort(
            (a, b) => new Date(a.start_at).getTime() - new Date(b.start_at).getTime()
          )
        );
      }

      if (isLiveSupabase) {
        const supabase = createClient();
        if (supabase) {
          safeDb(supabase.from('todos').insert(newTodo), 'insert todo');
          if (deadlineEvent) {
            safeDb(supabase.from('calendar_events').insert(deadlineEvent), 'insert todo deadline event');
          }
        }
      }

      return newTodo;
    },
    [activeMember.id, adultMemberIds, household.id, isLiveSupabase, todoCategories]
  );

  const toggleTodoCompleted = useCallback(
    (id: string) => {
      const target = todos.find((t) => t.id === id);
      if (!target) return;

      const nowCompleted = !target.is_completed;
      const completedAt = nowCompleted ? new Date().toISOString() : null;
      const completedBy = nowCompleted ? activeMember.id : null;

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

      setCalendarEvents((prev) =>
        prev.map((ev) => {
          if (ev.source_todo_id !== id) return ev;
          const cleanTitle = ev.title.replace(/^✅ Erledigt:\s*/, '');
          return {
            ...ev,
            title: nowCompleted ? `✅ Erledigt: ${cleanTitle}` : cleanTitle,
            sync_status: 'pending',
            updated_at: new Date().toISOString(),
          };
        })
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
    [activeMember.id, isLiveSupabase, todos]
  );

  const claimTodo = useCallback(
    (id: string, memberId: string | null) => {
      setTodos((prev) =>
        prev.map((t) => (t.id === id ? { ...t, assigned_member_id: memberId } : t))
      );

      setCalendarEvents((prev) =>
        prev.map((ev) => {
          if (ev.source_todo_id !== id) return ev;
          return {
            ...ev,
            assigned_member_ids: memberId ? [memberId] : adultMemberIds,
            sync_status: 'pending',
            updated_at: new Date().toISOString(),
          };
        })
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
    [adultMemberIds, isLiveSupabase]
  );

  const updateTodo = useCallback(
    (
      id: string,
      updates: {
        title?: string;
        notes?: string | null;
        category_slug?: string;
        priority?: TodoPriority;
        assigned_member_id?: string | null;
        due_date?: string | null;
      }
    ) => {
      const existing = todos.find((t) => t.id === id);
      if (!existing) return;

      const sanitizedUpdates = {
        ...(updates.title !== undefined ? { title: updates.title.trim() } : {}),
        ...(updates.notes !== undefined ? { notes: updates.notes?.trim() || null } : {}),
        ...(updates.category_slug !== undefined ? { category_slug: updates.category_slug } : {}),
        ...(updates.priority !== undefined ? { priority: updates.priority } : {}),
        ...(updates.assigned_member_id !== undefined
          ? { assigned_member_id: updates.assigned_member_id }
          : {}),
        ...(updates.due_date !== undefined ? { due_date: updates.due_date || null } : {}),
      };

      const todoObj: TodoItem = {
        ...existing,
        ...sanitizedUpdates,
      };

      setTodos((prev) => prev.map((t) => (t.id === id ? todoObj : t)));

      if (todoObj.due_date) {
        const catObj = todoCategories.find((c) => c.slug === todoObj.category_slug);
        const catLabel = catObj ? catObj.name : 'ToDo';
        const assignedIds = todoObj.assigned_member_id
          ? [todoObj.assigned_member_id]
          : adultMemberIds;
        const prefix = todoObj.is_completed ? '✅ Erledigt: ' : '';
        const newEvent: CalendarEvent = {
          id: `ev-todo-${todoObj.id}`,
          household_id: household.id,
          title: `${prefix}📌 Deadline [${catLabel}]: ${todoObj.title}`,
          description: `${todoObj.notes ? `${todoObj.notes} • ` : ''}${
            todoObj.assigned_member_id
              ? 'Zugewiesenes Familien-ToDo'
              : 'Offen für alle (jeder kann übernehmen)'
          }`,
          location: '8624 Grüt (ZH)',
          start_at: `${todoObj.due_date}T00:00:00.000Z`,
          end_at: `${todoObj.due_date}T23:59:59.000Z`,
          is_all_day: true,
          assigned_member_ids: assignedIds,
          category: 'todo',
          source_todo_id: todoObj.id,
          sync_status: 'pending',
          created_by_member_id: todoObj.created_by_member_id,
          created_at: todoObj.created_at,
          updated_at: new Date().toISOString(),
        };
        setCalendarEvents((prev) => {
          const filtered = prev.filter((ev) => ev.source_todo_id !== id);
          return [...filtered, newEvent].sort(
            (a, b) => new Date(a.start_at).getTime() - new Date(b.start_at).getTime()
          );
        });
        if (isLiveSupabase) {
          const supabase = createClient();
          if (supabase) {
            safeDb(
              supabase.from('calendar_events').upsert(newEvent),
              'upsert todo deadline event'
            );
          }
        }
      } else {
        setCalendarEvents((prev) => prev.filter((ev) => ev.source_todo_id !== id));
        if (isLiveSupabase) {
          const supabase = createClient();
          if (supabase) {
            safeDb(
              supabase.from('calendar_events').delete().eq('source_todo_id', id),
              'delete todo deadline event'
            );
          }
        }
      }

      if (isLiveSupabase) {
        const supabase = createClient();
        if (supabase) {
          safeDb(supabase.from('todos').update(sanitizedUpdates).eq('id', id), 'update todo');
        }
      }
    },
    [adultMemberIds, household.id, isLiveSupabase, todoCategories, todos]
  );

  const deleteTodo = useCallback((id: string) => {
    setTodos((prev) => prev.filter((t) => t.id !== id));
    setCalendarEvents((prev) => prev.filter((ev) => ev.source_todo_id !== id));

    if (isLiveSupabase) {
      const supabase = createClient();
      if (supabase) {
        safeDb(supabase.from('todos').delete().eq('id', id), 'delete todo');
        safeDb(supabase.from('calendar_events').delete().eq('source_todo_id', id), 'delete todo deadline event');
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
        created_by_member_id: activeMember.id,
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

  const updateMemberColor = useCallback((memberId: string, colorHex: string) => {
    setMembers((prev) => prev.map((m) => (m.id === memberId ? { ...m, color_hex: colorHex } : m)));
  }, []);

  const updateDefaultPortions = useCallback((portions: number) => {
    setHousehold((prev) => ({ ...prev, default_portions: portions }));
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
        deleteShoppingItem,
        clearCheckedShoppingItems,
        recipes,
        addRecipe,
        updateRecipe,
        mealWishes,
        addMealWish,
        deleteMealWish,
        mealPlans,
        addMealPlan,
        updateMealPlan,
        updateMealPlanPortions,
        deleteMealPlan,
        calendarEvents,
        addCalendarEvent,
        deleteCalendarEvent,
        googleSyncConfig,
        updateGoogleSyncConfig,
        isSyncingGoogle,
        syncWithGoogleCalendar,
        todoCategories,
        addTodoCategory,
        todos,
        addTodo,
        updateTodo,
        toggleTodoCompleted,
        claimTodo,
        deleteTodo,
        leisureActivities,
        householdNeeds,
        addHouseholdNeed,
        updateHouseholdNeed,
        toggleHouseholdNeedPurchased,
        deleteHouseholdNeed,
        getMemberById,
        updateMemberColor,
        updateDefaultPortions,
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
