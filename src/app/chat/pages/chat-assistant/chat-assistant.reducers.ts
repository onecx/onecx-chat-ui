import { createReducer, on } from '@ngrx/store'

import { Chat, ChatType, MessageType } from 'src/app/shared/generated'
import { ChatAssistantActions } from './chat-assistant.actions'
import {
  CHAT_AGENTS,
  ChatAgent,
  ChatAssistantState,
  DEFAULT_AGENT_ID,
  isLiveVoiceMessage,
  LiveMessage,
  VOICE_BOT_STREAMING_ID,
  VOICE_USER_STREAMING_ID
} from './chat-assistant.state'

export const initialState: ChatAssistantState = {
  user: undefined,
  chats: [],
  currentChat: undefined,
  currentMessages: undefined,
  selectedChatMode: null,
  chatInitialized: false,
  searchQuery: '',
  totalAvailableChats: undefined,
  loadedChatPages: 0,
  loadedSearchQuery: undefined,
  settingsOpen: false,
  agents: CHAT_AGENTS,
  selectedAgentId: DEFAULT_AGENT_ID,
  agentSelectionMade: false,
  currentAppId: undefined,
  voiceChatEnabled: false,
  voiceChatStartPending: false,
  voiceChatStartAttemptId: undefined,
  voiceChatStartError: undefined,
  awaitingAssistantResponse: false,
  isLoading: false
}

const cleanTemp = (m?: { id?: string }) => {
  return m?.id !== 'new' && !m?.id?.includes('temp')
}

const shouldShowLoadingMessage = (state: ChatAssistantState): boolean => {
  return state.currentChat?.type === ChatType.AiChat
}

const mergeChat = (currentChat: Chat | undefined, actionChat: Partial<Chat>): Chat => {
  return currentChat ? { ...currentChat, ...actionChat } : (actionChat as Chat)
}

const updateChatsInList = (chats: Chat[], updatedChat: Chat, actionChat: Partial<Chat>): Chat[] => {
  return updatedChat?.id ? chats.map((c) => (c.id === updatedChat.id ? mergeChat(c, actionChat) : c)) : chats
}

const chatTimestamp = (chat: Chat): number => {
  const time = new Date(chat.modificationDate ?? '').getTime()
  return Number.isNaN(time) ? 0 : time
}

const sortChats = (chats: Chat[]): Chat[] => [...chats].sort((a, b) => chatTimestamp(b) - chatTimestamp(a))

const resolveDefaultAgentId = (agents: ChatAgent[], appId?: string): string => {
  const contextAgent = appId
    ? agents.find((agent) => agent.filter?.key === 'APP_ID' && agent.filter.value === appId)
    : undefined
  return contextAgent?.id ?? agents[0]?.id ?? DEFAULT_AGENT_ID
}

export const chatAssistantReducer = createReducer(
  initialState,
  on(ChatAssistantActions.userProfileLoaded, (state, action) => ({
    ...state,
    user: action.user
  })),
  on(ChatAssistantActions.chatInitialized, (state: ChatAssistantState) => {
    return {
      ...state,
      chatInitialized: true
    }
  }),
  on(ChatAssistantActions.chatPanelClosed, (state) => ({
    ...state,
    voiceChatEnabled: false,
    voiceChatStartPending: false,
    voiceChatStartAttemptId: undefined,
    voiceChatStartError: undefined
  })),
  on(ChatAssistantActions.messageSent, (state: ChatAssistantState, action) => {
    const showLoadingMessage = shouldShowLoadingMessage(state)
    return {
      ...state,
      awaitingAssistantResponse: showLoadingMessage,
      currentMessages: [
        {
          type: MessageType.Human,
          id: 'new',
          text: action.message,
          creationDate: new Date().toISOString()
        },
        ...(showLoadingMessage
          ? [
              {
                creationDate: new Date().toISOString(),
                id: 'ai-temp',
                type: MessageType.Assistant,
                text: '',
                isLoadingInfo: true
              }
            ]
          : []),
        ...(state.currentMessages?.filter(cleanTemp) ?? [])
      ]
    }
  }),
  on(ChatAssistantActions.messageSendingFailed, (state: ChatAssistantState, action) => {
    return {
      ...state,
      awaitingAssistantResponse: false,
      currentMessages: [
        {
          type: MessageType.Human,
          id: 'new',
          text: action.message,
          creationDate: new Date().toISOString(),
          isFailed: true
        },
        ...(state.currentMessages?.filter(cleanTemp) ?? [])
      ]
    }
  }),
  on(ChatAssistantActions.fetchNextChatsPage, (state: ChatAssistantState) => ({
    ...state,
    isLoading: true
  })),
  on(ChatAssistantActions.chatsLoaded, (state: ChatAssistantState, action) => {
    const newChats = action.append
      ? [...state.chats, ...action.chats.filter((chat) => !state.chats.some((c) => c.id === chat.id))]
      : action.chats
    return {
      ...state,
      chats: sortChats(newChats),
      totalAvailableChats: action.totalElements,
      loadedChatPages: action.append ? state.loadedChatPages + 1 : 1,
      loadedSearchQuery: state.searchQuery,
      isLoading: false
    }
  }),
  on(ChatAssistantActions.chatsLoadingFailed, (state: ChatAssistantState) => ({
    ...state,
    isLoading: false
  })),
  on(ChatAssistantActions.messagesLoaded, (state: ChatAssistantState, action) => {
    if (action.chatId && state.currentChat?.id !== action.chatId) {
      return state
    }

    const currentMessages = state.currentMessages ?? []
    const pendingMessages = action.preservePendingMessages
      ? currentMessages.filter((message) => message.id === 'new' || message.id === 'ai-temp')
      : []
    // After a resume the saved history replaces the live voice messages from before it. Turns spoken
    // since the resume are kept until the next reload; one that was already saved when the history was
    // read shows twice until then.
    const liveVoiceMessages = action.preserveLiveVoice
      ? currentMessages.filter((message) => isLiveVoiceMessage(message) && !message.replaceOnReload)
      : []
    return {
      ...state,
      awaitingAssistantResponse: pendingMessages.some((message) => message.id === 'ai-temp')
        ? state.awaitingAssistantResponse
        : false,
      currentMessages: [...pendingMessages, ...action.messages, ...liveVoiceMessages]
    }
  }),
  on(ChatAssistantActions.chatSelected, (state: ChatAssistantState, action) => {
    return {
      ...state,
      awaitingAssistantResponse: false,
      voiceChatEnabled: false,
      voiceChatStartPending: false,
      voiceChatStartAttemptId: undefined,
      voiceChatStartError: undefined,
      currentChat: action.chat,
      currentMessages: [],
      settingsOpen: false
    }
  }),
  on(ChatAssistantActions.chatCreationSuccessful, (state: ChatAssistantState, action) => {
    return {
      ...state,
      currentChat: action.chat,
      currentMessages: []
    }
  }),
  on(ChatAssistantActions.chatUpdateSuccessful, (state: ChatAssistantState, action) => {
    return {
      ...state,
      currentChat: action.chat
    }
  }),
  on(ChatAssistantActions.chatDeletionSuccessful, (state: ChatAssistantState, action) => {
    const wasInList = state.chats.some((c) => c.id === action.chatId)

    return {
      ...state,
      currentChat: undefined,
      chats: state.chats.filter((c) => c.id !== action.chatId),
      totalAvailableChats:
        wasInList && state.totalAvailableChats != undefined
          ? Math.max(0, state.totalAvailableChats - 1)
          : state.totalAvailableChats,
      currentMessages: []
    }
  }),
  on(ChatAssistantActions.backButtonClicked, (state) => ({
    ...state,
    awaitingAssistantResponse: false,
    voiceChatEnabled: false,
    voiceChatStartPending: false,
    voiceChatStartAttemptId: undefined,
    voiceChatStartError: undefined,
    selectedChatMode: null,
    currentChat: undefined,
    currentMessages: [],
    searchQuery: '',
    settingsOpen: false
  })),
  on(ChatAssistantActions.settingsOpened, (state) => ({
    ...state,
    settingsOpen: true
  })),
  on(ChatAssistantActions.settingsClosed, (state) => ({
    ...state,
    settingsOpen: false
  })),
  on(ChatAssistantActions.newChatClicked, (state, action) => ({
    ...state,
    awaitingAssistantResponse: false,
    voiceChatEnabled: false,
    voiceChatStartPending: false,
    voiceChatStartAttemptId: undefined,
    voiceChatStartError: undefined,
    currentChat: {
      id: 'new',
      type: action.mode,
      topic: action.topic ?? '',
      participants: []
    },
    currentMessages: []
  })),
  on(ChatAssistantActions.updateCurrentChat, (state, action) => {
    const updatedChat = mergeChat(state.currentChat, action.chat)
    const updatedChats = updateChatsInList(state.chats, updatedChat, action.chat)
    return {
      ...state,
      currentChat: updatedChat,
      chats: updatedChats,
      settingsOpen: false
    }
  }),
  on(ChatAssistantActions.searchQueryChanged, (state, action) => ({
    ...state,
    searchQuery: action.query
  })),
  on(ChatAssistantActions.agentsLoaded, (state, action) => ({
    ...state,
    agents: action.agents,
    selectedAgentId:
      state.agentSelectionMade && action.agents.some((agent) => agent.id === state.selectedAgentId)
        ? state.selectedAgentId
        : resolveDefaultAgentId(action.agents, state.currentAppId)
  })),
  on(ChatAssistantActions.appContextChanged, (state, action) => ({
    ...state,
    currentAppId: action.appId,
    selectedAgentId: state.agentSelectionMade
      ? state.selectedAgentId
      : resolveDefaultAgentId(state.agents, action.appId)
  })),
  on(ChatAssistantActions.agentSelected, (state, action) => ({
    ...state,
    selectedAgentId: action.agentId,
    agentSelectionMade: true
  })),
  on(ChatAssistantActions.voiceChatEnabled, (state) => ({
    ...state,
    voiceChatEnabled: true,
    voiceChatStartPending: false,
    voiceChatStartAttemptId: undefined,
    voiceChatStartError: undefined
  })),
  on(ChatAssistantActions.voiceChatDisabled, (state) => ({
    ...state,
    voiceChatEnabled: false,
    voiceChatStartPending: false,
    voiceChatStartAttemptId: undefined
  })),
  on(ChatAssistantActions.voiceChatPreparationStarted, (state, action) => ({
    ...state,
    voiceChatStartPending: true,
    voiceChatStartAttemptId: action.attemptId,
    voiceChatStartError: undefined
  })),
  on(ChatAssistantActions.voiceChatStartSucceeded, (state, action) =>
    state.voiceChatStartAttemptId !== action.attemptId
      ? state
      : {
          ...state,
          voiceChatEnabled: true,
          voiceChatStartPending: false,
          voiceChatStartAttemptId: undefined,
          voiceChatStartError: undefined
        }
  ),
  on(ChatAssistantActions.voiceChatStartFailed, (state, action) => {
    if (state.voiceChatStartAttemptId !== action.attemptId) {
      return action.cleanupFailed
        ? {
            ...state,
            voiceChatStartError: 'VOICE.START_CLEANUP_FAILED'
          }
        : state
    }

    return {
      ...state,
      currentChat:
        action.chatDeleted && action.chat ? { ...action.chat, id: 'new', participants: [] } : state.currentChat,
      currentMessages: action.chatDeleted ? [] : state.currentMessages,
      voiceChatEnabled: false,
      voiceChatStartPending: false,
      voiceChatStartAttemptId: undefined,
      voiceChatStartError: action.cleanupFailed
        ? 'VOICE.START_CLEANUP_FAILED'
        : (action.messageKey ?? 'VOICE.START_FAILED')
    }
  }),
  on(ChatAssistantActions.voiceUserTranscriptReceived, (state, action) => {
    const withoutStreamingUser = (state.currentMessages ?? []).filter((m) => m.id !== 'voice-user-streaming')
    const withFinalizedBot = withoutStreamingUser.map((m) =>
      m.id === 'voice-bot-streaming' ? { ...m, id: `voice-bot-${Date.now()}` } : m
    )

    if (action.isFinal) {
      return {
        ...state,
        currentMessages: [
          ...withFinalizedBot,
          {
            id: `voice-user-${Date.now()}`,
            type: MessageType.Human,
            text: action.text,
            creationDate: new Date().toISOString()
          }
        ]
      }
    }

    return {
      ...state,
      currentMessages: [
        ...withFinalizedBot,
        action.text
          ? {
              id: 'voice-user-streaming',
              type: MessageType.Human,
              text: action.text,
              creationDate: new Date().toISOString()
            }
          : null
      ].filter((m): m is NonNullable<typeof m> => m !== null)
    }
  }),
  on(ChatAssistantActions.voiceBotTranscriptReceived, (state, action) => {
    if (action.spoken) {
      return state
    }
    const messages = state.currentMessages ?? []
    const hasStreamingBot = messages.some((m) => m.id === 'voice-bot-streaming')
    if (hasStreamingBot) {
      return {
        ...state,
        currentMessages: messages.map((m) =>
          m.id === 'voice-bot-streaming' ? { ...m, text: m.text + ' ' + action.text } : m
        )
      }
    }
    return {
      ...state,
      currentMessages: [
        ...messages,
        {
          id: 'voice-bot-streaming',
          type: MessageType.Assistant,
          text: action.text,
          creationDate: new Date().toISOString()
        }
      ]
    }
  }),
  on(ChatAssistantActions.voiceAssistantInterrupted, (state) => {
    const messages = state.currentMessages ?? []
    // The reply may already be closed by the barge-in's user turn, so the latest voice reply is marked.
    const isVoiceReply = (m: LiveMessage) => m.type === MessageType.Assistant && !!m.id?.startsWith('voice-bot')
    const index = messages.map(isVoiceReply).lastIndexOf(true)
    if (index < 0) return state
    return {
      ...state,
      currentMessages: messages.map((m, i) => (i === index ? { ...m, isInterrupted: true } : m))
    }
  }),
  on(ChatAssistantActions.voiceChatReconnecting, (state, action) => ({
    ...state,
    // The partial caption is never saved, and of a reply that was still arriving only the delivered part is.
    currentMessages: (state.currentMessages ?? []).filter(
      (m) => m.id !== VOICE_USER_STREAMING_ID && (!action.replyCut || m.id !== VOICE_BOT_STREAMING_ID)
    )
  })),
  on(ChatAssistantActions.voiceChatSessionResumed, (state) => ({
    ...state,
    currentMessages: (state.currentMessages ?? []).map((m) =>
      isLiveVoiceMessage(m) ? { ...m, replaceOnReload: true } : m
    )
  })),
  on(ChatAssistantActions.awaitAssistantResponseTimedOut, (state) => ({
    ...state,
    awaitingAssistantResponse: false
  }))
)
