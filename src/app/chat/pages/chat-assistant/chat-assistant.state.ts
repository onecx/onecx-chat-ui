import { Chat, Message, ChatType, ConfigurationFilter } from 'src/app/shared/generated'

/** A message in the store: a chat message plus the flags of live voice messages. */
export type LiveMessage = Message & {
  /** The user interrupted this voice reply while it was shown live. */
  isInterrupted?: boolean
  /** A live voice message from before a resume; the reloaded, saved history replaces it. */
  replaceOnReload?: boolean
}

/** Ids of the live messages of a voice session that are still being spoken. */
export const VOICE_USER_STREAMING_ID = 'voice-user-streaming'
export const VOICE_BOT_STREAMING_ID = 'voice-bot-streaming'

/** Whether a message was shown live during a voice session and is not loaded from the chat history. */
export const isLiveVoiceMessage = (message: LiveMessage): boolean => !!message.id?.startsWith('voice-')

export interface ChatAssistantState {
  user: string | undefined
  chats: Chat[]
  currentChat: Chat | undefined
  currentMessages: LiveMessage[] | undefined
  selectedChatMode: ChatType | null
  chatInitialized: boolean
  searchQuery: string
  totalAvailableChats: number | undefined
  loadedChatPages: number
  loadedSearchQuery: string | undefined
  settingsOpen: boolean
  agents: ChatAgent[]
  selectedAgentId: string
  agentSelectionMade: boolean
  currentAppId: string | undefined
  voiceChatEnabled: boolean
  voiceChatStartPending: boolean
  voiceChatStartAttemptId: string | undefined
  voiceChatStartError: string | undefined
  awaitingAssistantResponse: boolean
  isLoading: boolean
}

export interface ChatAgent {
  id: string
  labelKey: string
  agentName: string
  voiceEnabled?: boolean
  gatherContext: boolean
  filter: ConfigurationFilter | null
}

export const DEFAULT_AGENT_ID = 'default'

export const CHAT_AGENTS: ChatAgent[] = [
  {
    id: 'default',
    labelKey: 'CHAT.AGENTS.DEFAULT',
    agentName: 'assistant',
    gatherContext: false,
    filter: null
  }
]
