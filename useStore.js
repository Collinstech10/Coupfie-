import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import { createSeed } from "./seed";

export const useStore = create(persist((set, get) => ({
  ...createSeed(),
  switchPartner: () => set(s => ({currentUser:s.currentUser==="A"?"B":"A"})),
  sendMessage: (text, type="text") => {
    if (!text.trim()) return;
    set(s => ({messages:[...s.messages,{id:crypto.randomUUID(),from:s.currentUser,text:text.trim(),at:new Date().toISOString(),type}]}));
  },
  addMessage: message => set(s => ({messages:[...s.messages,message]})),
  addMemory: memory => set(s => ({memories:[{id:crypto.randomUUID(),at:new Date().toISOString(),...memory},...s.memories]})),
  answerPrompt: (id, answer) => {
    const key=get().currentUser==="A"?"answerA":"answerB";
    set(s=>({prompts:s.prompts.map(p=>p.id===id?{...p,[key]:answer}:p)}));
  },
  toggleFavorite: id => set(s=>({favorites:s.favorites.includes(id)?s.favorites.filter(x=>x!==id):[...s.favorites,id]})),
  saveGameResult: (id, score) => set(s=>({games:{played:[...s.games.played,id],scores:{...s.games.scores,[id]:score}}})),
  updateSettings: value => set(s=>({settings:{...s.settings,...value}})),
  updateCouple: value => set(s=>({couple:{...s.couple,...value}})),
  setOnboarded: () => set({onboarded:true}),
  setJoined: () => set(s=>({couple:{...s.couple,joined:true}})),
  updateLocation: value => set(s=>({location:{...s.location,...value}})),
  resetDemo: () => set(createSeed())
}),{name:"coupfie-state",storage:createJSONStorage(()=>localStorage)}));
