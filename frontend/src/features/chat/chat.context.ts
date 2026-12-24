import { createContext } from 'react'

import type {
  ChatContextValue,
} from './chat.types'

export const ChatContext =
  createContext<ChatContextValue | null>(null)
