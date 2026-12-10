import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import { createSeed } from "./seed";
import { requireSupabase } from "./supabase";

let realtimeChannel;
const toMessage = (row, userId, ownerId) => ({
  id: row.id, from: row.sender_id === ownerId ? "A" : "B", senderId: row.sender_id,
  mine: row.sender_id === userId, text: row.text, at: row.created_at, type: row.type || "text"
});
const toMemory = row => ({ ...row, at: row.at || row.created_at, image: row.image || "" });

export const useStore = create(persist((set, get) => ({
  ...createSeed(), user: null, session: null, coupleId: null, coupleCode: null,
  coupleOwnerId: null, syncReady: false, dataError: "",
  setAuth: ({ session }) => set({ session, user: session?.user || null }),
  initSupabase: async () => {
    const db = requireSupabase();
    const { data: { session } } = await db.auth.getSession();
    set({ session, user: session?.user || null });
    if (!session?.user) return;
    const { data: profile, error } = await db.from("profiles").select("couple_id, display_name").eq("id", session.user.id).maybeSingle();
    if (error) throw error;
    if (!profile?.couple_id) { set({ syncReady: true }); return; }
    await get().loadCouple(profile.couple_id);
  },
  signUp: async (email, password, displayName) => requireSupabase().auth.signUp({ email: email.trim(), password, options: { data: { display_name: displayName.trim() } } }),
  signIn: async (email, password) => requireSupabase().auth.signInWithPassword({ email: email.trim(), password }),
  signOut: async () => {
    if (realtimeChannel) await requireSupabase().removeChannel(realtimeChannel);
    await requireSupabase().auth.signOut();
    set({ user: null, session: null, coupleId: null, coupleCode: null, coupleOwnerId: null, syncReady: false, messages: [], memories: [] });
  },
  loadCouple: async coupleId => {
    const db = requireSupabase();
    const user = get().user;
    const { data: couple, error: coupleError } = await db.from("couples").select("*").eq("id", coupleId).single();
    if (coupleError) throw coupleError;
    const [{ data: messages, error: msgError }, { data: memories, error: memoryError }] = await Promise.all([
      db.from("messages").select("*").eq("couple_id", coupleId).order("created_at", { ascending: true }),
      db.from("memories").select("*").eq("couple_id", coupleId).order("created_at", { ascending: false })
    ]);
    if (msgError) throw msgError;
    if (memoryError) throw memoryError;
    set(s => ({ coupleId, coupleCode: couple.invite_code, coupleOwnerId: couple.owner_id, syncReady: true,
      onboarded: true, couple: { ...s.couple, nameA: couple.name_a, nameB: couple.name_b, joined: Boolean(couple.partner_id) },
      messages: (messages || []).map(row => toMessage(row, user.id, couple.owner_id)), memories: (memories || []).map(toMemory) }));
    get().subscribeSharedData();
  },
  createCouple: async (nameA, nameB) => {
    const { data, error } = await requireSupabase().rpc("create_couple", { p_name_a: nameA.trim(), p_name_b: nameB.trim() });
    if (error) throw error;
    await get().loadCouple(data.id);
  },
  joinCouple: async (code, displayName) => {
    const { data, error } = await requireSupabase().rpc("join_couple", { p_invite_code: code.trim().toUpperCase(), p_display_name: displayName.trim() });
    if (error) throw error;
    await get().loadCouple(data.id);
  },
  subscribeSharedData: () => {
    const db = requireSupabase();
    const { coupleId } = get();
    if (!coupleId) return;
    if (realtimeChannel) db.removeChannel(realtimeChannel);
    realtimeChannel = db.channel(`couple-${coupleId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "messages", filter: `couple_id=eq.${coupleId}` }, () => get().refreshSharedData())
      .on("postgres_changes", { event: "*", schema: "public", table: "memories", filter: `couple_id=eq.${coupleId}` }, () => get().refreshSharedData())
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "couples", filter: `id=eq.${coupleId}` }, () => get().loadCouple(coupleId))
      .subscribe();
  },
  refreshSharedData: async () => {
    const { coupleId, user, coupleOwnerId } = get();
    if (!coupleId || !user) return;
    const db = requireSupabase();
    const [{ data: messages }, { data: memories }] = await Promise.all([
      db.from("messages").select("*").eq("couple_id", coupleId).order("created_at", { ascending: true }),
      db.from("memories").select("*").eq("couple_id", coupleId).order("created_at", { ascending: false })
    ]);
    set({ messages: (messages || []).map(row => toMessage(row, user.id, coupleOwnerId)), memories: (memories || []).map(toMemory) });
  },
  sendMessage: async (text, type = "text") => {
    const { coupleId, user } = get();
    if (!coupleId || !user) throw new Error("Pair your account before sending messages");
    const { error } = await requireSupabase().from("messages").insert({ couple_id: coupleId, sender_id: user.id, text: text.trim(), type });
    if (error) throw error;
  },
  addMemory: async memory => {
    const { coupleId, user } = get();
    if (!coupleId || !user) throw new Error("Pair your account before saving memories");
    const { error } = await requireSupabase().from("memories").insert({ couple_id: coupleId, creator_id: user.id, title: memory.title, note: memory.note || "", image: memory.image || "", type: memory.type || "note", at: memory.at || new Date().toISOString().slice(0, 10) });
    if (error) throw error;
  },
  switchPartner: () => {},
  addMessage: message => set(s => ({ messages: [...s.messages, message] })),
  answerPrompt: (id, answer) => set(s => ({ prompts: s.prompts.map(p => p.id === id ? { ...p, answerA: answer } : p) })),
  toggleFavorite: id => set(s => ({ favorites: s.favorites.includes(id) ? s.favorites.filter(x => x !== id) : [...s.favorites, id] })),
  saveGameResult: (id, score) => set(s => ({ games: { played: [...new Set([...s.games.played, id])], scores: { ...s.games.scores, [id]: score } } })),
  updateSettings: value => set(s => ({ settings: { ...s.settings, ...value } })),
  updateCouple: value => set(s => ({ couple: { ...s.couple, ...value } })),
  setOnboarded: () => set({ onboarded: true }),
  setJoined: () => set(s => ({ couple: { ...s.couple, joined: true } })),
  updateLocation: value => set(s => ({ location: { ...s.location, ...value } })),
  resetDemo: () => set(createSeed())
}), { name: "coupfie-state", storage: createJSONStorage(() => localStorage), partialize: state => ({ currentUser: state.currentUser, settings: state.settings }) }));
