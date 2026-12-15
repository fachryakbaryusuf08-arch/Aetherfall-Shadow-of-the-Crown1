import { useState } from 'react';
import { MessageSquare, Send, Users, X } from 'lucide-react';
import { soundEngine } from '../audio/soundEngine';
import type { QuickChatMessage } from '../types/game';

interface QuickChatWidgetProps {
  messages: QuickChatMessage[];
  onSendMessage: (text: string) => void;
}

const TACTICAL_PRESETS = [
  'Fokus Boss!',
  'Hindari AoE Merah!',
  'Butuh Heal!',
  'Ultimate Siap!',
  'Mantap Tim!',
];

export function QuickChatWidget({ messages, onSendMessage }: QuickChatWidgetProps) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState('');

  const visibleFeed = messages.slice(-2);
  const latestMsg = visibleFeed[visibleFeed.length - 1];

  const sendText = (text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    soundEngine.playSfx('click');
    onSendMessage(trimmed.slice(0, 60));
    setDraft('');
    setOpen(false);
  };

  return (
    <div
      onPointerDown={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      className="pointer-events-auto relative flex flex-col items-start gap-1.5 z-30 touch-none"
    >
      {/* Compact upward messages when more than 1 recent message */}
      {visibleFeed.length > 0 && !open && (
        <div className="flex flex-col gap-1 max-w-[240px]">
          {visibleFeed.map((m) => (
            <div
              key={m.id}
              className="df-frame rounded-sm px-2.5 py-1 text-[10px] leading-snug text-stone-100"
            >
              <span className="font-bold text-[#e5c98b]">{m.sender}: </span>
              <span className="text-stone-200">{m.text}</span>
            </div>
          ))}
        </div>
      )}

      {/* Expandable quick-chat drawer */}
      {open && (
        <div className="df-frame w-[250px] rounded-sm p-2.5 space-y-2">
          <div className="flex items-center justify-between border-b border-[#C8A96E]/30 pb-1.5">
            <span className="font-display text-[11px] font-bold tracking-wide text-[#e5c98b]">
              Quick Chat Squad
            </span>
            <button
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                setOpen(false);
              }}
              className="text-stone-400 hover:text-stone-100"
              aria-label="Tutup Quick Chat"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="flex flex-wrap gap-1">
            {TACTICAL_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  sendText(preset);
                }}
                className="rounded-sm border border-[#C8A96E]/35 bg-[#141824]/90 px-2 py-1 text-[10px] font-semibold text-stone-200 hover:border-[#C8A96E] hover:text-amber-200"
              >
                {preset}
              </button>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendText(draft);
            }}
            className="flex gap-1"
          >
            <input
              type="text"
              maxLength={60}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onPointerDown={(e) => e.stopPropagation()}
              placeholder="Ketik pesan tim..."
              className="flex-1 min-w-0 rounded-sm border border-[#C8A96E]/35 bg-[#090b10] px-2 py-1 text-[11px] text-stone-100 outline-none focus:border-[#C8A96E]"
            />
            <button
              type="submit"
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-sm border border-[#C8A96E]/60 bg-amber-600/80 text-stone-950 hover:bg-amber-500"
              aria-label="Kirim"
            >
              <Send className="h-3 w-3" />
            </button>
          </form>
        </div>
      )}

      {/* Slim horizontal dark-iron Quick Chat bar matching reference HUD bottom-left */}
      <button
        type="button"
        onPointerDown={(e) => {
          e.stopPropagation();
          soundEngine.playSfx('click');
          setOpen((v) => !v);
        }}
        className="df-frame flex w-[195px] sm:w-[235px] items-center justify-between gap-2 rounded-sm px-2.5 py-1.5 text-[11px] font-semibold text-stone-300 hover:border-[#f0d48f] transition"
        title="Quick Chat Squad Mabar"
      >
        <span className="flex items-center gap-2 min-w-0">
          <MessageSquare className="h-3.5 w-3.5 shrink-0 text-[#C8A96E]" />
          <span className="truncate text-[10px] text-stone-300">
            {latestMsg ? `${latestMsg.sender}: ${latestMsg.text}` : 'Chat Tim...'}
          </span>
        </span>
        <Users className="h-3.5 w-3.5 shrink-0 text-[#C8A96E]/75" />
      </button>
    </div>
  );
}
