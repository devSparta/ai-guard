
import { useState } from 'react'
import type { FormEvent } from 'react'

import {
  ArrowUp,
  ShieldCheck,
  FileSearch,
  FilePen,
  Search,
  MessageCircle,
  Plus,
  Info,
  User,
} from 'lucide-react'

import { Button } from '@/components/ui/button'

const suggestions = [
  {
    title: 'Анализ документа',
    description: 'Выделить ключевые положения',
    prompt: 'Помоги проанализировать документ',
    icon: FileSearch,
  },
  {
    title: 'Работа с текстом',
    description: 'Подготовить или улучшить текст',
    prompt: 'Помоги подготовить деловой текст',
    icon: FilePen,
  },
  {
    title: 'Поиск информации',
    description: 'Разобраться в интересующей теме',
    prompt: 'Помоги разобраться в следующей теме: ',
    icon: Search,
  },
  {
    title: 'Задать вопрос',
    description: 'Получить помощь AI-ассистента',
    prompt: 'У меня есть вопрос: ',
    icon: MessageCircle,
  },
]

export function ChatPage() {
  const [input, setInput] = useState('')
  const [messages, setMessages] = useState<string[]>([])

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    const content = input.trim()

    if (!content) return

    setMessages((previous) => [...previous, content])
    setInput('')
  }

  function startNewChat() {
    setMessages([])
    setInput('')
  }

  return (
    <div className="flex h-full min-h-0 flex-col">

      {/* Панель управления диалогом */}
      <div className="flex items-center justify-between gap-3 px-4 py-4 md:px-8">
        <span className="text-xs text-muted-foreground">
          Рабочее пространство
        </span>

        <Button
          variant="outline"
          size="sm"
          onClick={startNewChat}
        >
          <Plus size={16} />
          Новый диалог
        </Button>
      </div>

      {/* Содержимое чата */}
      <div className="min-h-0 flex-1 overflow-y-auto">
        {messages.length === 0 ? (
          <div className="mx-auto flex min-h-full max-w-3xl flex-col items-center justify-center px-4 py-5 md:px-5 md:py-8">

            <div className="mb-4 flex size-14 md:mb-5 md:size-18 items-center justify-center rounded-2xl border border-primary/20 bg-primary/10 text-primary">
              <ShieldCheck
                strokeWidth={1.5}
                className="size-8 md:size-10"
            />
            </div>

            <h1 className="text-center text-2xl md:text-3xl font-semibold tracking-tight">
              Чем могу помочь?
            </h1>

            <p className="mt-3 max-w-md text-center text-sm leading-relaxed text-muted-foreground">
              Ваше рабочее пространство для взаимодействия
              с корпоративным AI-ассистентом.
            </p>

            <div className="mt-5 grid w-full md:mt-7 max-w-xl grid-cols-2 gap-2 md:gap-3">
              {suggestions.map((suggestion) => {
                const Icon = suggestion.icon

                return (
                  <button
                    key={suggestion.title}
                    type="button"
                    onClick={() => setInput(suggestion.prompt)}
                    className="group rounded-xl border border-border bg-card p-3 text-left md:p-4 transition-colors hover:border-primary/40 hover:bg-accent/40"
                  >
                    <Icon
                      size={21}
                      strokeWidth={1.7}
                      className="mb-3 text-primary"
                    />

                    <div className="text-sm font-medium">
                      {suggestion.title}
                    </div>

                    <div className="mt-1 text-xs leading-relaxed text-muted-foreground">
                      {suggestion.description}
                    </div>
                  </button>
                )
              })}
            </div>
          </div>
        ) : (
          <div
            className="mx-auto max-w-3xl space-y-6 px-5 py-6"
            aria-live="polite"
          >
            {messages.map((message, index) => (
              <div key={index} className="space-y-4">

                <div className="flex justify-end gap-3">
                  <div className="max-w-[85%] rounded-2xl rounded-tr-sm bg-secondary px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap wrap-break-word">
                    {message}
                  </div>

                  <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-secondary text-muted-foreground">
                    <User size={17} />
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                    <ShieldCheck size={20} />
                  </div>

                  <div className="rounded-xl border border-border bg-card p-4 text-sm leading-relaxed">
                    <div className="mb-2 flex items-center gap-2 text-warning">
                      <Info size={16} />
                      Демонстрационный режим
                    </div>

                    <p className="text-muted-foreground">
                      Сообщение добавлено в локальный диалог.
                      Backend не подключён, поэтому проверка
                      безопасности и генерация ответа
                      не выполнялись.
                    </p>
                  </div>
                </div>

              </div>
            ))}
          </div>
        )}
      </div>

      {/* Поле ввода */}
      <div className="shrink-0 px-4 pb-5 pt-3">
        <form
          onSubmit={handleSubmit}
          className="mx-auto max-w-3xl"
        >
          <div className="rounded-2xl border border-input bg-card p-3 shadow-lg transition-colors focus-within:border-primary/60">
            <textarea
              value={input}
              onChange={(event) => setInput(event.target.value)}
              onKeyDown={(event) => {
                if (
                  event.key === 'Enter' &&
                  !event.shiftKey &&
                  !event.nativeEvent.isComposing
                ) {
                  event.preventDefault()
                  event.currentTarget.form?.requestSubmit()
                }
              }}
              placeholder="Введите сообщение..."
              aria-label="Сообщение"
              maxLength={16000}
              rows={2}
              className="w-full resize-none bg-transparent px-2 py-2 text-sm leading-relaxed outline-none placeholder:text-muted-foreground"
            />

            <div className="flex items-center justify-between gap-3 px-1">
              <span className="text-[11px] text-muted-foreground">
                {input.length} / 16000
              </span>

              <Button
                type="submit"
                size="icon"
                disabled={!input.trim()}
                aria-label="Отправить сообщение"
              >
                <ArrowUp size={19} />
              </Button>
            </div>
          </div>

          <p className="mt-3 text-center text-[11px] text-muted-foreground">
            AI Guard · Демо-режим · Backend не подключён
          </p>
        </form>
      </div>
    </div>
  )
}
