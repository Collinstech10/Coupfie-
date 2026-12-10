import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import { createSeed } from "./seed";
import { requireSupabase } from "./supabase";

export const useStore = create(persist((set, get) => ({
  ...createSeed(),
  user: null,
  session: null,
  coupleId: null,
  coupleCode: null,
  syncReady: false,
  setAuth: ({ session }) => set({ session, user: session?.user || null }),
  initSupabase: async () => {
    const db = requireSupabase();
    const { data: { session } } = await db.auth.getSession();
    set({ session, user: session?.user || null });
    if (!session?.user) return;
    const { data: profile } = await db.from("profiles").select("couple_id, display_name").eq("id", session.user.id).maybeSingle();
    if (profile?.couple_id) {
      set({ coupleId: profile.couple_id, onboarded: true, syncReady: true });
      await get().loadSharedData();
      get().subscribeSharedData();
    }
  },
  signUp: async (email, password, displayName) => {
    const db = requireSupabase();
    return db.auth.signUp({
      email: email.trim(),
      password,
      options: { data: { display_name: displayName.trim() } }
    });
  },
  signIn: async (email, password) => {
    const db = requireSupabase();
    return db.auth.signInWithPassword({ email: email.trim(), password });
  },
  signOut: async () => {
    const db = requireSupabase();
    await db.auth.signOut();
    set({ user: null, session: null, coupleId: null, syncReady: false });
  },
  createCouple: async (nameA, nameB) => {
    const db = requireSupabase();
    const user = get().user;
    if (!user) throw new Error("Please sign in first");
    const code = crypto.randomUUID().slice(0, 8).toUpperCase();
    const { data: couple, error } = await db.from("couples").insert({ code, name_a: nameA, name_b: nameB, owner_id: user.id }).select().single();
    if (error) throw error;
    await db.from("profiles").upsert({ id: user.id, display_name: nameA, couple_id: couple.id });
    set({ coupleId: couple.id, coupleCode: code, onboarded: true, syncReady: true, couple: { ...get().couple, nameA, nameB } });
    await get().loadSharedData();
    get().subscribeSharedData();
  },
  joinCouple: async (code) => {
    const db = requireSupabase();
    const user = get().user;
    if (!user) throw new Error("Please sign in first");
    const { data: couple, error } = await db.from("couples").select("*").eq("code", code.trim().toUpperCase()).maybeSingle();
    if (error) throw error;
    if (!couple) throw new Error("That invite code was not found");
    await db.from("couples").update({ partner_id: user.id }).eq("id", couple.id);
    await db.from("profiles").upsert({ id: user.id, display_name: couple.name_b, couple_id: couple.id });
    set({ coupleId: couple.id, coupleCode: couple.code, onboarded: true, syncReady: true, couple: { ...get().couple, nameA: couple.name_a, nameB: couple.name_b } });
    await get().loadSharedData();
    get().subscribeSharedData();
  },
  loadSharedData: async () => {
    const db = requireSupabase();
    const coupleId = get().coupleId;
    if (!coupleId) return;
    const [{ data: messages }, { data: memories }] = await Promise.all([
      db.from("messages").select("*").eq("couple_id", coupleId).order("created_at", { ascending: true }),
      db.from("memories").select("*").eq("couple_id", coupleId).order("created_at", { ascending: false })
    ]);
    set(s => ({
      messages: (messages || []).map(m => ({ id: m.id, from: m.sender_id === s.user?.id ? s.currentUser : (s.currentUser === "A" ? "B" : "A"), text: m.text, at: m.created_at, type: m.type || "text" })),
      memories: memories || s.memories
    }));
  },
  subscribeSharedData: () => {
    const db = requireSupabase();
    const coupleId = get().coupleId;
    if (!coupleId) return;
    db.channel(`couple-${coupleId}`).on("postgres_changes", { event: "INSERT", schema: "public", table: "messages", filter: `couple_id=eq.${coupleId}` }, () => get().loadSharedData()).on("postgres_changes", { event: "INSERT", schema: "public", table: "memories", filter: `couple_id=eq.${coupleId}` }, () => get().loadSharedData()).subscribe();
  },
  switchPartner: () => set(s => ({ currentUser: s.currentUser === "A" ? "B" : "A" })),
  sendMessage: async (text, type = "text") => {
    if (!text.trim()) return;
    const db = requireSupabase();
    const { coupleId, user } = get();
    if (coupleId) await db.from("messages").insert({ couple_id: coupleId, sender_id: user.id, text: text.trim(), type });
    else set(s => ({ messages: [...s.messages, { id: crypto.randomUUID(), from: s.currentUser, text: text.trim(), at: new Date().toISOString(), type }] }));
  },
  addMemory: async memory => {
    const db = requireSupabase();
    const { coupleId, user } = get();
    if (coupleId) await db.from("memories").insert({ couple_id: coupleId, creator_id: user.id, title: memory.title, note: memory.note, image: memory.image, at: memory.at, type: memory.type });
    else set(s => ({ memories: [{ id: crypto.randomUUID(), at: new Date().toISOString(), ...memory }, ...s.memories] }));
  },
  answerPrompt: (id, answer) => set(s => ({ prompts: s.prompts.map(p => p.id === id ? { ...p, [s.currentUser === "A" ? "answerA" : "answerB"]: answer } : p) })),
  toggleFavorite: id => set(s => ({ favorites: s.favorites.includes(id) ? s.favorites.filter(x => x !== id) : [...s.favorites, id] })),
  saveGameResult: (id, score) => set(s => ({ games: { played: [...new Set([...s.games.played, id])], scores: { ...s.games.scores, [id]: score } } })),
  updateSettings: value => set(s => ({ settings: { ...s.settings, ...value } })),
  updateCouple: value => set(s => ({ couple: { ...s.couple, ...value } })),
  setOnboarded: () => set({ onboarded: true }),
  setJoined: () => set(s => ({ couple: { ...s.couple, joined: true } })),
  updateLocation: value => set(s => ({ location: { ...s.location, ...value } })),
  resetDemo: () => set(createSeed())
}), { name: "coupfie-state", storage: createJSONStorage(() => localStorage) }));
