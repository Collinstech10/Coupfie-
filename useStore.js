import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import { createSeed } from "./seed";
import { requireSupabase } from "./supabase";

let realtimeChannel;

export const useStore = create(persist((set, get) => ({
  ...createSeed(),
  user: null,
  session: null,
  coupleId: null,
  coupleCode: null,
  coupleOwnerId: null,
  syncReady: false,

  setAuth: ({ session }) => set({ session, user: session?.user || null }),

  initSupabase: async () => {
    const db = requireSupabase();
    const { data: { session } } = await db.auth.getSession();
    set({ session, user: session?.user || null });
    if (!session?.user) { set({ syncReady: true }); return; }

    const { data: profile, error } = await db.from("profiles").select("couple_id, display_name").eq("id", session.user.id).maybeSingle();
    if (error) throw error;
    if (!profile?.couple_id) { set({ syncReady: true, coupleId: null, onboarded: false }); return; }
    await get().loadCouple(profile.couple_id);
  },

  signUp: (email, password, displayName) => requireSupabase().auth.signUp({
    email: email.trim(), password,
    options: { data: { display_name: displayName.trim() } }
  }),
  signIn: (email, password) => requireSupabase().auth.signInWithPassword({ email: email.trim(), password }),
  resetPassword: email => requireSupabase().auth.resetPasswordForEmail(email.trim(), {
    redirectTo: `${window.location.origin}/`
  }),
  updatePassword: password => requireSupabase().auth.updateUser({ password }),

  signOut: async () => {
    if (realtimeChannel) await requireSupabase().removeChannel(realtimeChannel);
    realtimeChannel = null;
    await requireSupabase().auth.signOut();
    set({ user: null, session: null, coupleId: null, coupleCode: null, coupleOwnerId: null,
      syncReady: false, onboarded: false, messages: [], memories: [] });
  },

  loadCouple: async coupleId => {
    const db = requireSupabase();
    const user = get().user;
    const { data: couple, error } = await db.from("couples").select("*").eq("id", coupleId).maybeSingle();
    if (error) throw error;
    if (!couple) { set({ coupleId: null, coupleCode: null, coupleOwnerId: null, syncReady: true, onboarded: false }); return; }

    const { data: members } = await db.from("profiles").select("id, display_name").eq("couple_id", coupleId);
    const meRow = (members || []).find(row => row.id === user?.id);
    const otherRow = (members || []).find(row => row.id !== user?.id);
    const isOwner = couple.owner_id === user?.id;
    const myName = meRow?.display_name || (isOwner ? couple.name_a : couple.name_b) || "";
    const partnerName = otherRow?.display_name || (isOwner ? couple.name_b : couple.name_a) || "";

    const [{ data: messages }, { data: memories }] = await Promise.all([
      db.from("messages").select("*").eq("couple_id", coupleId).order("created_at", { ascending: true }),
      db.from("memories").select("*").eq("couple_id", coupleId).order("created_at", { ascending: false })
    ]);

    set(s => ({
      coupleId,
      coupleCode: couple.invite_code,
      coupleOwnerId: couple.owner_id,
      syncReady: true,
      onboarded: true,
      couple: {
        ...s.couple,
        nameA: couple.name_a,
        nameB: couple.name_b,
        myName,
        partnerName,
        joined: Boolean(couple.partner_id),
        createdAt: couple.created_at
      },
      messages: (messages || []).map(row => ({
        id: row.id,
        senderId: row.sender_id,
        mine: row.sender_id === user?.id,
        text: row.text,
        at: row.created_at,
        type: row.type || "text",
        mediaPath: row.media_path || "",
        mediaType: row.media_type || ""
      })),
      memories: (memories || []).map(row => ({ ...row, at: row.at || row.created_at, image: row.image || "" }))
    }));
    get().subscribeSharedData();
  },

  createCouple: async (nameA, nameB) => {
    const { data, error } = await requireSupabase().rpc("create_couple", {
      p_name_a: nameA.trim(), p_name_b: nameB.trim()
    });
    if (error) throw error;
    await get().loadCouple(data.id);
  },

  joinCouple: async (code, displayName) => {
    const { data, error } = await requireSupabase().rpc("join_couple", {
      p_invite_code: code.trim().toUpperCase(), p_display_name: displayName.trim()
    });
    if (error) throw error;
    await get().loadCouple(data.id);
  },

  subscribeSharedData: () => {
    const db = requireSupabase();
    const coupleId = get().coupleId;
    if (!coupleId) return;
    if (realtimeChannel) db.removeChannel(realtimeChannel);
    realtimeChannel = db.channel(`couple-${coupleId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "messages", filter: `couple_id=eq.${coupleId}` }, () => get().refreshSharedData())
      .on("postgres_changes", { event: "*", schema: "public", table: "memories", filter: `couple_id=eq.${coupleId}` }, () => get().refreshSharedData())
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "couples", filter: `id=eq.${coupleId}` }, () => get().loadCouple(coupleId))
      .subscribe();
  },

  refreshSharedData: async () => {
    const { coupleId, user } = get();
    if (!coupleId || !user) return;
    const db = requireSupabase();
    const [{ data: messages, error: messagesError }, { data: memories, error: memoriesError }] = await Promise.all([
      db.from("messages").select("*").eq("couple_id", coupleId).order("created_at", { ascending: true }),
      db.from("memories").select("*").eq("couple_id", coupleId).order("created_at", { ascending: false })
    ]);
    if (messagesError) throw messagesError;
    if (memoriesError) throw memoriesError;
    const messageIds = (messages || []).map(row => row.id);
    let receipts = [];
    if (messageIds.length) {
      const { data, error } = await db.from("message_receipts").select("message_id, reader_id, read_at").in("message_id", messageIds);
      if (error) throw error;
      receipts = data || [];
    }
    set({
      messages: (messages || []).map(row => ({
        id: row.id,
        senderId: row.sender_id,
        mine: row.sender_id === user.id,
        text: row.text,
        at: row.created_at,
        type: row.type || "text",
        mediaPath: row.media_path || "",
        mediaType: row.media_type || "",
        readByPartner: receipts.some(receipt => receipt.message_id === row.id && receipt.reader_id !== row.sender_id),
        readByMe: receipts.some(receipt => receipt.message_id === row.id && receipt.reader_id === user.id)
      })),
      memories: (memories || []).map(row => ({ ...row, at: row.at || row.created_at, image: row.image || "" }))
    });
  },

  markMessagesRead: async messageIds => {
    const { user } = get();
    if (!user || !messageIds?.length) return;
    const db = requireSupabase();
    const { data: existing, error: existingError } = await db.from("message_receipts")
      .select("message_id").eq("reader_id", user.id).in("message_id", messageIds);
    if (existingError) throw existingError;
    const alreadyRead = new Set((existing || []).map(receipt => receipt.message_id));
    const newReceipts = messageIds.filter(messageId => !alreadyRead.has(messageId))
      .map(message_id => ({ message_id, reader_id: user.id }));
    if (!newReceipts.length) return;
    const { error } = await db.from("message_receipts").insert(newReceipts);
    if (error) throw error;
  },

  sendMessage: async (text, type = "text") => {
    const { coupleId, user } = get();
    if (!coupleId || !user) throw new Error("Create or join a shared space first.");
    const clean = text.trim();
    if (!clean && type === "text") return;
    const { error } = await requireSupabase().from("messages").insert({ couple_id: coupleId, sender_id: user.id, text: clean || (type === "video" ? "Video" : "Photo"), type });
    if (error) throw error;
  },

  sendChatMedia: async (file, caption = "") => {
    const { coupleId, user } = get();
    if (!coupleId || !user) throw new Error("Create or join a shared space first.");
    if (!file.type.startsWith("image/") && !file.type.startsWith("video/")) throw new Error("Choose a photo or video.");
    if (file.size > 25 * 1024 * 1024) throw new Error("Choose a photo or video smaller than 25 MB.");
    const db = requireSupabase();
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "-").slice(-120);
    const mediaPath = `${coupleId}/${crypto.randomUUID()}-${safeName}`;
    const { error: uploadError } = await db.storage.from("couple-chat").upload(mediaPath, file, {
      cacheControl: "3600",
      upsert: false,
      contentType: file.type
    });
    if (uploadError) throw uploadError;
    const type = file.type.startsWith("video/") ? "video" : "image";
    const clean = caption.trim();
    const { error } = await db.from("messages").insert({
      couple_id: coupleId,
      sender_id: user.id,
      text: clean || (type === "video" ? "Video" : "Photo"),
      type,
      media_path: mediaPath,
      media_type: file.type
    });
    if (error) throw error;
  },

  addMemory: async memory => {
    const { coupleId, user } = get();
    if (!coupleId || !user) throw new Error("Create or join a shared space first.");
    let mediaPath = memory.image || "";
    let mediaType = memory.mediaType || "";
    if (memory.mediaFile) {
      const db = requireSupabase();
      const file = memory.mediaFile;
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "-").slice(-120);
      mediaPath = `${coupleId}/${crypto.randomUUID()}-${safeName}`;
      const { error: uploadError } = await db.storage.from("couple-memories").upload(mediaPath, file, {
        cacheControl: "3600",
        upsert: false,
        contentType: file.type
      });
      if (uploadError) throw uploadError;
      mediaType = file.type;
    }
    const { error } = await requireSupabase().from("memories").insert({
      couple_id: coupleId,
      creator_id: user.id,
      title: memory.title,
      note: memory.note || "",
      image: mediaPath,
      media_type: mediaType,
      type: memory.type || (mediaType.startsWith("video/") ? "video" : mediaType.startsWith("image/") ? "photo" : "note"),
      at: memory.at || new Date().toISOString().slice(0, 10)
    });
    if (error) throw error;
  },

  switchPartner: () => {},
  updateSettings: value => set(s => ({ settings: { ...s.settings, ...value } })),
  updateCouple: value => set(s => ({ couple: { ...s.couple, ...value } })),
  setOnboarded: () => set({ onboarded: true }),
  setJoined: () => set(s => ({ couple: { ...s.couple, joined: true } })),
  resetDemo: () => set(createSeed())
}), {
  name: "coupfie-state",
  storage: createJSONStorage(() => localStorage),
  partialize: state => ({ settings: state.settings })
}));
