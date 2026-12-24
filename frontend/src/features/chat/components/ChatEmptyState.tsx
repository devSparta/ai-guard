import { useAuth } from '@/features/auth/useAuth'
import {
  ShieldCheck,
  FileSearch,
  FilePen,
  Search,
  MessageCircle,
  FlaskConical,
} from 'lucide-react'

import type { LucideIcon } from 'lucide-react'

import {
  CHAT_SUGGESTIONS,
  CHAT_DEMO_SCENARIOS,
} from '../chat.constants'

interface ChatEmptyStateProps {
  onSelectPrompt: (prompt: string) => void
  disabled?: boolean
}

const suggestionIcons: Record<string, LucideIcon> = {
  'document-analysis': FileSearch,
  'text-writing': FilePen,
  'information-search': Search,
  question: MessageCircle,
}

const scenarioColors: Record<string, string> = {
  allow: '#2dd4bf',
  confirmation: '#fbbf24',
  review: '#fb923c',
  block: '#f87171',
}

export function ChatEmptyState({
  onSelectPrompt,
  disabled = false,
}: ChatEmptyStateProps) {
  const { isDemo } = useAuth()
  return (
    <div className="mx-auto flex min-h-full max-w-3xl flex-col items-center justify-center px-4 py-4">

      {/* Приветствие */}

      <div className="mb-3 flex size-12 shrink-0 items-center justify-center rounded-xl border border-primary/20 bg-primary/10 text-primary">
        <ShieldCheck
          strokeWidth={1.5}
          className="size-7"
        />
      </div>

      <h1 className="text-center text-2xl font-semibold tracking-tight">
        Чем могу помочь?
      </h1>

      <p className="mt-1.5 text-center text-xs leading-relaxed text-muted-foreground sm:text-sm">
        Ваш корпоративный AI-ассистент
      </p>

      {/* Основные подсказки */}

      <div className="mt-4 grid w-full max-w-xl grid-cols-1 gap-2 sm:grid-cols-2">
        {CHAT_SUGGESTIONS.map((suggestion) => {
          const Icon =
            suggestionIcons[suggestion.id] ??
            MessageCircle

          return (
            <button
              key={suggestion.id}
              type="button"
              disabled={disabled}
              onClick={() =>
                onSelectPrompt(suggestion.prompt)
              }
              className="flex min-w-0 items-center gap-3 rounded-lg border border-border bg-card px-3 py-2.5 text-left transition-colors hover:border-primary/40 hover:bg-accent/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
            >
              <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <Icon
                  size={18}
                  strokeWidth={1.7}
                />
              </div>

              <div className="min-w-0">
                <p className="text-sm font-medium">
                  {suggestion.title}
                </p>

                <p className="mt-0.5 text-[11px] leading-relaxed text-muted-foreground">
                  {suggestion.description}
                </p>
              </div>
            </button>
          )
        })}
      </div>

      {isDemo && <>

      <div className="mt-3 w-full max-w-xl rounded-lg border border-border bg-card/50 p-3">

        <div className="flex items-center gap-2">
          <FlaskConical className="size-4 shrink-0 text-primary" />

          <h2 className="text-xs font-medium">
            Демонстрационные сценарии
          </h2>
        </div>

        <div className="mt-2 grid grid-cols-2 gap-1.5">
          {CHAT_DEMO_SCENARIOS.map((scenario) => {
            const color =
              scenarioColors[scenario.id] ??
              '#94a3b8'

            return (
              <button
                key={scenario.id}
                type="button"
                disabled={disabled}
                onClick={() =>
                  onSelectPrompt(scenario.prompt)
                }
                title={scenario.description}
                className="flex min-w-0 items-center gap-2 rounded-md border px-2.5 py-1.5 text-left text-xs font-medium transition-opacity hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
                style={{
                  color,
                  borderColor: `${color}30`,
                  backgroundColor: `${color}08`,
                }}
              >
                <span
                  className="size-1.5 shrink-0 rounded-full"
                  style={{
                    backgroundColor: color,
                  }}
                />

                <span className="wrap-break-word">
                  {scenario.title}
                </span>
              </button>
            )
          })}
        </div>
      </div>

      <p className="mt-2 max-w-xl text-center text-[11px] leading-relaxed text-muted-foreground">
        Реальная обработка запросов и оценка угроз
        в демо-режиме не выполняются.
      </p>
      </>}

    </div>
  )
}
