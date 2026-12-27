import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { ArrowUpRight, Bot, CheckCheck, MessageSquare, Send, Sparkles, X } from 'lucide-react'
import { chatbotApi } from '@/api/endpoints'
import { extractApiErrorMessage } from '@/api/client'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useAuth } from '@/contexts/AuthContext'
import type { ChatbotQuickAction } from '@/types/api'

interface ChatMessage {
  id: string
  role: 'user' | 'assistant'
  text: string
  timestamp: string
  actions?: ChatbotQuickAction[]
}

const STARTER_PROMPTS = [
  'Which pincodes does Fixora serve?',
  'How much does smartphone cost?',
  'How does quotation approval work?',
  'How do I escalate to a supervisor?',
]

function formatChatTime(date = new Date()): string {
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

export function FixoraChatbotWidget() {
  const { isAuthenticated } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [open, setOpen] = useState(false)
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [messages, setMessages] = useState<ChatMessage[]>(() => [
    {
      id: 'welcome',
      role: 'assistant',
      text: "Hey there! Welcome to Fixora.\n\nAsk me anything about:\n• Repair cost estimates\n• Serviceable pincodes\n• Supported devices & booking\n• Your repair status",
      timestamp: formatChatTime(),
      actions: [
        { label: 'Estimate Repair Cost', route: '/services' },
        { label: 'Book a Repair', route: '/customer/book' },
      ],
    },
  ])
  const scrollRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight
    }
  }, [messages, loading, open])

  const sendQuestion = async (text: string) => {
    const trimmed = text.trim()
    if (trimmed.length < 2 || loading) return

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: trimmed,
      timestamp: formatChatTime(),
    }
    setMessages((prev) => [...prev, userMsg])
    setInput('')
    setLoading(true)

    try {
      const res = await chatbotApi.ask(trimmed)
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: res.answer,
          timestamp: formatChatTime(),
          actions: res.quick_actions,
        },
      ])
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: 'assistant',
          text: `Sorry, I couldn't process that right now.\n(${extractApiErrorMessage(err)})`,
          timestamp: formatChatTime(),
        },
      ])
    } finally {
      setLoading(false)
    }
  }

  const handleQuickAction = (action: ChatbotQuickAction) => {
    const targetPath = action.route.split('?')[0]
    navigate(action.route)
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' })
    }
    if (location.pathname === targetPath && !action.route.includes('?')) {
      setMessages((prev) => [
        ...prev,
        {
          id: `nav-${Date.now()}`,
          role: 'assistant',
          text: `You're right on this page!\nScroll up to pick your device category, model, or check your 6-digit pincode directly.`,
          timestamp: formatChatTime(),
        },
      ])
    }
  }

  return (
    <div className="fixed bottom-5 right-5 z-50 flex flex-col items-end gap-3">
      {open && (
        <div
          role="dialog"
          aria-label="Fixora Assistant"
          className="flex h-[500px] w-[360px] max-w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-2xl border border-border bg-card text-card-foreground shadow-2xl"
        >
          {/* Theme-matched Header with Live "online" / "typing..." Indicator */}
          <div className="flex items-center justify-between border-b border-border bg-primary px-4 py-3 text-primary-foreground">
            <div className="flex items-center gap-2.5">
              <div className="relative flex h-9 w-9 items-center justify-center rounded-full bg-primary-foreground/15">
                <Bot className="h-5 w-5" />
                <span className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full border-2 border-primary bg-emerald-400" />
              </div>
              <div>
                <p className="text-sm font-bold leading-tight">Fixora Assistant</p>
                <p className="text-[11px] opacity-85">
                  {loading ? 'typing...' : 'online'}
                </p>
              </div>
            </div>
            <button
              type="button"
              aria-label="Close assistant"
              onClick={() => setOpen(false)}
              className="rounded-lg p-1.5 hover:bg-primary-foreground/15"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Website-Themed Conversational Feed */}
          <div
            ref={scrollRef}
            className="flex-1 space-y-3 overflow-y-auto bg-secondary/35 p-3.5 text-xs"
          >
            {messages.map((msg) => {
              const isUser = msg.role === 'user'
              return (
                <div key={msg.id} className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}>
                  <div
                    className={`relative max-w-[86%] whitespace-pre-line rounded-2xl px-3.5 py-2.5 leading-relaxed shadow-sm ${
                      isUser
                        ? 'rounded-tr-sm bg-primary text-primary-foreground'
                        : 'rounded-tl-sm border border-border bg-card text-card-foreground'
                    }`}
                  >
                    <p>{msg.text}</p>
                    <div
                      className={`mt-1 flex items-center justify-end gap-1 text-[10px] ${
                        isUser ? 'text-primary-foreground/75' : 'text-muted-foreground'
                      }`}
                    >
                      <span>{msg.timestamp}</span>
                      {isUser && <CheckCheck className="h-3.5 w-3.5 opacity-90" />}
                    </div>
                  </div>
                  {msg.actions && msg.actions.length > 0 && (
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {msg.actions.map((act) => (
                        <Button
                          key={act.route}
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => handleQuickAction(act)}
                          className="h-7 gap-1 rounded-full bg-card px-3 text-[11px] font-medium shadow-xs"
                        >
                          {act.label}
                          <ArrowUpRight className="h-3 w-3" />
                        </Button>
                      ))}
                    </div>
                  )}
                </div>
              )
            })}

            {/* Conversational "typing..." Bubble */}
            {loading && (
              <div className="flex items-start">
                <div className="inline-flex items-center gap-2 rounded-2xl rounded-tl-sm border border-border bg-card px-3.5 py-2.5 text-muted-foreground shadow-sm">
                  <span className="flex items-center gap-1">
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-primary [animation-delay:0ms]" />
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-primary [animation-delay:150ms]" />
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-primary [animation-delay:300ms]" />
                  </span>
                  <span className="text-[11px] font-medium">typing...</span>
                </div>
              </div>
            )}
          </div>

          {/* Quick Starter Chips */}
          <div className="flex gap-1.5 overflow-x-auto border-t border-border bg-secondary/40 px-3 py-2">
            {(isAuthenticated
              ? ['What is my repair status?', ...STARTER_PROMPTS.slice(0, 3)]
              : STARTER_PROMPTS
            ).map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => void sendQuestion(q)}
                className="shrink-0 rounded-full border border-border bg-card px-2.5 py-1 text-[11px] font-medium text-foreground hover:border-primary hover:text-primary"
              >
                {q}
              </button>
            ))}
          </div>

          {/* Message Input Bar */}
          <form
            onSubmit={(e) => {
              e.preventDefault()
              void sendQuestion(input)
            }}
            className="flex items-center gap-2 border-t border-border bg-card p-2.5"
          >
            <Input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Type a message..."
              className="h-9 rounded-full text-xs"
              maxLength={500}
            />
            <Button
              type="submit"
              size="sm"
              disabled={loading || input.trim().length < 2}
              aria-label="Send message"
              className="h-9 w-9 shrink-0 rounded-full p-0"
            >
              <Send className="h-3.5 w-3.5" />
            </Button>
          </form>
        </div>
      )}

      <Button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="Open Fixora Assistant"
        className="h-12 gap-2 rounded-full px-4 shadow-lg"
      >
        {open ? <X className="h-4 w-4" /> : <Sparkles className="h-4 w-4" />}
        <span className="text-xs font-semibold">
          {open ? 'Close Helper' : 'Ask Fixora AI'}
        </span>
        {!open && <MessageSquare className="h-3.5 w-3.5 opacity-80" />}
      </Button>
    </div>
  )
}
