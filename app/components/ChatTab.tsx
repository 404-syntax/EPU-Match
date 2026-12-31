"use client";

import React, { useState } from "react";
import { ChevronLeft, Send } from "lucide-react";
import type { Conversation } from "../types";

interface ChatTabProps {
  currentUserId: string;
  conversations: Conversation[];
  selectedChatId: string | null;
  onSelectChat: (id: string | null) => void;
  onSendMessage: (conversationId: string, text: string) => Promise<void>;
}

export default function ChatTab({
  currentUserId,
  conversations,
  selectedChatId,
  onSelectChat,
  onSendMessage,
}: ChatTabProps) {
  const [messageInput, setMessageInput] = useState("");
  const activeConversation = conversations.find((c) => c.id === selectedChatId) || null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeConversation || !messageInput.trim()) return;
    const txt = messageInput.trim();
    setMessageInput("");
    await onSendMessage(activeConversation.id, txt);
  };

  return (
    <div className="p-5 flex-1 flex flex-col">
      {!activeConversation ? (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h1 className="font-bold text-xl tracking-tight">Tin nhắn</h1>
            <span className="text-[11px] bg-white/10 px-2.5 py-1 rounded-full text-zinc-300">
              {conversations.length} Match
            </span>
          </div>

          {conversations.length === 0 ? (
            <p className="text-center text-xs text-zinc-400 py-12">
              Chưa có cuộc trò chuyện nào. Hãy quẹt phải trên tab Match hoặc bấm &quot;Rủ đi&quot; trên Bản đồ nhé!
            </p>
          ) : (
            <div className="space-y-2.5">
              {conversations.map((conv) => {
                const lastMsg = conv.messages[conv.messages.length - 1];
                return (
                  <button
                    key={conv.id}
                    type="button"
                    onClick={() => onSelectChat(conv.id)}
                    className="w-full p-3.5 rounded-3xl bg-zinc-900/80 border border-white/10 hover:bg-white/10 transition cursor-pointer flex items-center gap-3 text-left"
                  >
                    <div className="relative shrink-0">
                      <div
                        className={`w-12 h-12 rounded-full bg-gradient-to-br ${conv.gradient} flex items-center justify-center font-extrabold text-sm text-white`}
                      >
                        {conv.initials}
                      </div>
                      {conv.online && (
                        <span className="absolute bottom-0 right-0 w-3.5 h-3.5 rounded-full bg-emerald-400 border-2 border-zinc-950" />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between">
                        <p className="text-sm font-bold text-white truncate">{conv.name}</p>
                        <span className="text-[10px] text-zinc-500">{lastMsg?.time ?? ""}</span>
                      </div>
                      <p className="text-xs text-zinc-400 truncate mt-0.5">
                        {lastMsg?.text ?? conv.campus}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <div className="flex-1 flex flex-col gap-3 min-h-[calc(100vh-140px)]">
          <div className="flex items-center gap-3 pb-3 border-b border-white/10">
            <button
              type="button"
              aria-label="Quay lại danh sách tin nhắn"
              onClick={() => onSelectChat(null)}
              className="p-1.5 rounded-full bg-white/10 hover:bg-white/20 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <div
              className={`w-9 h-9 rounded-full bg-gradient-to-br ${activeConversation.gradient} flex items-center justify-center font-bold text-xs text-white`}
            >
              {activeConversation.initials}
            </div>
            <div>
              <p className="text-sm font-bold leading-tight">{activeConversation.name}</p>
              <p className="text-[10px] text-emerald-400">{activeConversation.campus}</p>
            </div>
          </div>

          <div className="flex-1 space-y-2.5 overflow-y-auto py-2">
            {activeConversation.messages.map((m) => {
              const isMe = m.senderId === currentUserId;
              return (
                <div
                  key={m.id}
                  className={`flex flex-col ${isMe ? "items-end" : "items-start"}`}
                >
                  <div
                    className={`max-w-[80%] px-3.5 py-2.5 rounded-2xl text-xs leading-relaxed ${
                      isMe
                        ? "bg-gradient-to-r from-rose-500 to-orange-500 text-white rounded-br-sm"
                        : "bg-zinc-800 text-zinc-100 rounded-bl-sm"
                    }`}
                  >
                    {m.text}
                  </div>
                  <span className="text-[9px] text-zinc-500 mt-1 px-1">{m.time}</span>
                </div>
              );
            })}
          </div>

          <form onSubmit={handleSubmit} className="flex items-center gap-2 pt-2">
            <input
              value={messageInput}
              onChange={(e) => setMessageInput(e.target.value)}
              placeholder="Nhắn tin..."
              className="flex-1 bg-zinc-900 border border-white/15 rounded-full px-4 py-2.5 text-xs text-white focus:outline-none focus:border-rose-400"
            />
            <button
              type="submit"
              aria-label="Gửi tin nhắn"
              className="w-10 h-10 rounded-full bg-rose-500 hover:bg-rose-600 flex items-center justify-center cursor-pointer shrink-0 transition"
            >
              <Send className="w-4 h-4 text-white" />
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
