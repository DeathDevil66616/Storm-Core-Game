import { create } from 'zustand';
import type { ChatMessage, ChatState } from './types';

export const useChatStore = create<ChatState>((set) => ({
  chatMessages: [
    {
      id: 'welcome',
      sender: 'Sistema',
      text: 'Bem-vindo ao mundo! Use /locate biome <bioma> para encontrar biomas ou /tp @s <x> <y> <z> para teleportar.',
      type: 'info',
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    },
  ],
  addChatMessage: (msg) =>
    set((state) => {
      const newMsg: ChatMessage = {
        id: crypto.randomUUID(),
        sender: msg.sender || (msg.type === 'player' ? 'Você' : 'Sistema'),
        text: msg.text,
        type: msg.type || 'info',
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        teleportAction: msg.teleportAction,
      };
      return {
        chatMessages: [...state.chatMessages.slice(-50), newMsg],
      };
    }),
  clearChat: () => set({ chatMessages: [] }),
}));
