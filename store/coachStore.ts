import { create } from 'zustand';
import type { CoachMessage } from '@/types';

interface CoachState {
  messages: CoachMessage[];
  isTyping: boolean;
  setMessages: (messages: CoachMessage[]) => void;
  addMessage: (message: CoachMessage) => void;
  setTyping: (typing: boolean) => void;
  clearConversation: () => void;
}

export const useCoachStore = create<CoachState>((set) => ({
  messages: [],
  isTyping: false,

  setMessages: (messages) => set({ messages }),
  addMessage: (message) => set((s) => ({ messages: [...s.messages, message] })),
  setTyping: (isTyping) => set({ isTyping }),
  clearConversation: () => set({ messages: [] }),
}));
