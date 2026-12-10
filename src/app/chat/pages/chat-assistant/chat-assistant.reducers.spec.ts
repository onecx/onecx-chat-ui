import { Chat, ChatType, ConfigurationFilterKeyEnum, MessageStatus, MessageType } from 'src/app/shared/generated'
import { ChatAssistantActions } from './chat-assistant.actions'
import { chatAssistantReducer, initialState } from './chat-assistant.reducers'
import { CHAT_AGENTS, ChatAssistantState, DEFAULT_AGENT_ID } from './chat-assistant.state'

describe('ChatAssistant Reducer', () => {
  const mockChat = {
    id: 'chat1',
    topic: 'Test Chat',
    type: ChatType.AiChat
  }

  const mockChats = [
    { id: 'chat1', topic: 'Test Chat 1', type: ChatType.AiChat },
    { id: 'chat2', topic: 'Test Chat 2', type: ChatType.HumanDirectChat }
  ]

  const mockMessages = [
    {
      id: 'msg1',
      text: 'Hello',
      type: MessageType.Human,
      creationDate: '2023-01-01T10:00:00Z'
    },
    {
      id: 'msg2',
      text: 'Hi there',
      type: MessageType.Assistant,
      creationDate: '2023-01-01T10:01:00Z'
    }
  ]

  describe('initial state', () => {
    it('should have correct initial state', () => {
      expect(initialState).toEqual({
        chatInitialized: false,
        user: undefined,
        chats: [],
        currentChat: undefined,
        currentMessages: undefined,
        searchQuery: '',
        selectedChatMode: null,
        settingsOpen: false,
        totalAvailableChats: undefined,
        loadedChatPages: 0,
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
      })
    })

    it('should return initial state when no action is provided', () => {
      const result = chatAssistantReducer(undefined, { type: 'UNKNOWN' })
      expect(result).toEqual(initialState)
    })
  })

  describe('voice chat toggle actions', () => {
    it('should set voiceChatEnabled to true when voiceChatEnabled is dispatched', () => {
      const action = ChatAssistantActions.voiceChatEnabled()
      const result = chatAssistantReducer(initialState, action)
      expect(result.voiceChatEnabled).toBe(true)
    })

    it('should set voiceChatEnabled to false when voiceChatDisabled is dispatched', () => {
      const stateWithVoiceChat: ChatAssistantState = { ...initialState, voiceChatEnabled: true }
      const action = ChatAssistantActions.voiceChatDisabled()
      const result = chatAssistantReducer(stateWithVoiceChat, action)
      expect(result.voiceChatEnabled).toBe(false)
    })

    it('should clear pending voice state when the chat panel closes', () => {
      const state: ChatAssistantState = {
        ...initialState,
        voiceChatEnabled: true,
        voiceChatStartPending: true,
        voiceChatStartAttemptId: 'attempt-1',
        voiceChatStartError: 'VOICE.START_FAILED'
      }

      const result = chatAssistantReducer(state, ChatAssistantActions.chatPanelClosed())

      expect(result.voiceChatEnabled).toBe(false)
      expect(result.voiceChatStartPending).toBe(false)
      expect(result.voiceChatStartAttemptId).toBeUndefined()
      expect(result.voiceChatStartError).toBeUndefined()
    })
  })

  describe('new-chat voice start actions', () => {
    const pendingState: ChatAssistantState = {
      ...initialState,
      currentChat: { id: 'new', type: ChatType.AiChat, topic: 'Voice chat', participants: [] },
      voiceChatStartPending: true,
      voiceChatStartAttemptId: 'attempt-1'
    }

    it('should enable voice only for the matching successful start attempt', () => {
      const result = chatAssistantReducer(
        pendingState,
        ChatAssistantActions.voiceChatStartSucceeded({ attemptId: 'attempt-1' })
      )

      expect(result.voiceChatEnabled).toBe(true)
      expect(result.voiceChatStartPending).toBe(false)
      expect(result.voiceChatStartAttemptId).toBeUndefined()
    })

    it('should ignore a successful completion from an older voice attempt', () => {
      const state = { ...pendingState, voiceChatStartAttemptId: 'attempt-2' }

      const result = chatAssistantReducer(
        state,
        ChatAssistantActions.voiceChatStartSucceeded({ attemptId: 'attempt-1' })
      )

      expect(result).toBe(state)
    })

    it('should retain voice turns through placeholder promotion and successful start', () => {
      let state = chatAssistantReducer(initialState, ChatAssistantActions.newChatClicked({ mode: ChatType.AiChat }))
      state = chatAssistantReducer(state, ChatAssistantActions.voiceChatPreparationStarted({ attemptId: 'attempt-1' }))
      state = chatAssistantReducer(state, ChatAssistantActions.chatCreationSuccessful({ chat: mockChat as any }))
      state = chatAssistantReducer(state, ChatAssistantActions.voiceChatStartSucceeded({ attemptId: 'attempt-1' }))
      state = chatAssistantReducer(
        state,
        ChatAssistantActions.voiceUserTranscriptReceived({ text: 'first spoken message', isFinal: true })
      )

      expect(state.currentChat?.id).toBe(mockChat.id)
      expect(state.voiceChatEnabled).toBe(true)
      expect(state.currentMessages?.at(-1)?.text).toBe('first spoken message')
    })

    it('should mark the matching preparation attempt as pending', () => {
      const result = chatAssistantReducer(
        initialState,
        ChatAssistantActions.voiceChatPreparationStarted({ attemptId: 'attempt-1' })
      )

      expect(result.voiceChatStartPending).toBe(true)
      expect(result.voiceChatStartAttemptId).toBe('attempt-1')
      expect(result.voiceChatStartError).toBeUndefined()
    })

    it('should restore the new-chat placeholder after deleting a failed start chat', () => {
      const createdChat = { id: 'chat-1', type: ChatType.AiChat, topic: 'Voice chat', participants: [] }
      const result = chatAssistantReducer(
        { ...pendingState, currentChat: createdChat, currentMessages: [{ id: 'temp' } as any] },
        ChatAssistantActions.voiceChatStartFailed({
          attemptId: 'attempt-1',
          chat: createdChat,
          chatDeleted: true
        })
      )

      expect(result.currentChat).toEqual({ ...createdChat, id: 'new', participants: [] })
      expect(result.currentMessages).toEqual([])
      expect(result.voiceChatStartError).toBe('VOICE.START_FAILED')
      expect(result.voiceChatStartPending).toBe(false)
    })

    it('should retain a chat and expose an error when cleanup fails', () => {
      const createdChat = { id: 'chat-1', type: ChatType.AiChat, topic: 'Voice chat', participants: [] }
      const result = chatAssistantReducer(
        { ...pendingState, currentChat: createdChat },
        ChatAssistantActions.voiceChatStartFailed({
          attemptId: 'attempt-1',
          chat: createdChat,
          cleanupFailed: true
        })
      )

      expect(result.currentChat).toBe(createdChat)
      expect(result.voiceChatStartError).toBe('VOICE.START_CLEANUP_FAILED')
      expect(result.voiceChatStartPending).toBe(false)
    })

    it('should leave the new-chat placeholder and expose an error when preparation fails', () => {
      const result = chatAssistantReducer(
        pendingState,
        ChatAssistantActions.voiceChatStartFailed({ attemptId: 'attempt-1' })
      )

      expect(result.currentChat).toBe(pendingState.currentChat)
      expect(result.voiceChatStartError).toBe('VOICE.START_FAILED')
      expect(result.voiceChatStartPending).toBe(false)
    })

    it('should expose the typed reason of a failed start', () => {
      const result = chatAssistantReducer(
        pendingState,
        ChatAssistantActions.voiceChatStartFailed({
          attemptId: 'attempt-1',
          messageKey: 'VOICE.START_ERRORS.MICROPHONE'
        })
      )

      expect(result.voiceChatStartError).toBe('VOICE.START_ERRORS.MICROPHONE')
    })

    it('should prefer the cleanup failure over the typed reason', () => {
      const result = chatAssistantReducer(
        pendingState,
        ChatAssistantActions.voiceChatStartFailed({
          attemptId: 'attempt-1',
          cleanupFailed: true,
          messageKey: 'VOICE.START_ERRORS.MICROPHONE'
        })
      )

      expect(result.voiceChatStartError).toBe('VOICE.START_CLEANUP_FAILED')
    })

    it('should not let a stale failed attempt change the current chat', () => {
      const result = chatAssistantReducer(
        { ...pendingState, voiceChatStartAttemptId: 'attempt-2' },
        ChatAssistantActions.voiceChatStartFailed({ attemptId: 'attempt-1' })
      )

      expect(result).toEqual({ ...pendingState, voiceChatStartAttemptId: 'attempt-2' })
    })

    it('should expose a cleanup failure from a stale attempt without replacing current state', () => {
      const staleChat = { id: 'chat-1', type: ChatType.AiChat, topic: 'Voice chat', participants: [] }
      const result = chatAssistantReducer(
        { ...pendingState, voiceChatStartAttemptId: 'attempt-2' },
        ChatAssistantActions.voiceChatStartFailed({
          attemptId: 'attempt-1',
          chat: staleChat,
          cleanupFailed: true
        })
      )

      expect(result.currentChat).toBe(pendingState.currentChat)
      expect(result.voiceChatStartError).toBe('VOICE.START_CLEANUP_FAILED')
    })
  })

  describe('voiceUserTranscriptReceived action', () => {
    it('should add a streaming user message for a non-final transcript', () => {
      const action = ChatAssistantActions.voiceUserTranscriptReceived({
        text: 'Hello',
        isFinal: false
      })
      const result = chatAssistantReducer(initialState, action)
      const last = result.currentMessages?.at(-1)
      expect(last?.id).toBe('voice-user-streaming')
      expect(last?.text).toBe('Hello')
      expect(last?.type).toBe(MessageType.Human)
    })

    it('should not add a streaming message for an empty non-final transcript', () => {
      const action = ChatAssistantActions.voiceUserTranscriptReceived({ text: '', isFinal: false })
      const result = chatAssistantReducer(initialState, action)
      expect(result.currentMessages).toEqual([])
    })

    it('should replace a streaming user message with a permanent one when final', () => {
      const withStreaming: ChatAssistantState = {
        ...initialState,
        currentMessages: [
          {
            id: 'voice-user-streaming',
            type: MessageType.Human,
            text: 'Hello',
            creationDate: '2023-01-01T10:00:00Z'
          }
        ]
      }
      const action = ChatAssistantActions.voiceUserTranscriptReceived({
        text: 'Hello world',
        isFinal: true
      })
      const result = chatAssistantReducer(withStreaming, action)
      expect(result.currentMessages?.some((m) => m.id === 'voice-user-streaming')).toBe(false)
      const last = result.currentMessages?.at(-1)
      expect(last?.text).toBe('Hello world')
      expect(last?.id?.startsWith('voice-user-')).toBe(true)
    })

    it('should finalize a streaming bot message when the user transcript arrives', () => {
      const withBotStreaming: ChatAssistantState = {
        ...initialState,
        currentMessages: [
          {
            id: 'voice-bot-streaming',
            type: MessageType.Assistant,
            text: 'Hi there',
            creationDate: '2023-01-01T10:00:00Z'
          }
        ]
      }
      const action = ChatAssistantActions.voiceUserTranscriptReceived({ text: 'next', isFinal: false })
      const result = chatAssistantReducer(withBotStreaming, action)
      expect(result.currentMessages?.some((m) => m.id === 'voice-bot-streaming')).toBe(false)
      expect(result.currentMessages?.some((m) => m.id === 'voice-user-streaming')).toBe(true)
    })

    it('should leave other messages untouched when finalizing the bot message', () => {
      const withMessages: ChatAssistantState = {
        ...initialState,
        currentMessages: [
          {
            id: 'voice-bot-streaming',
            type: MessageType.Assistant,
            text: 'Hi there',
            creationDate: '2023-01-01T10:00:00Z'
          },
          {
            id: 'voice-user-1',
            type: MessageType.Human,
            text: 'earlier',
            creationDate: '2023-01-01T09:00:00Z'
          }
        ]
      }
      const action = ChatAssistantActions.voiceUserTranscriptReceived({ text: 'next', isFinal: false })
      const result = chatAssistantReducer(withMessages, action)
      expect(result.currentMessages?.some((m) => m.id === 'voice-user-1')).toBe(true)
      expect(result.currentMessages?.some((m) => m.id === 'voice-bot-streaming')).toBe(false)
      expect(result.currentMessages?.some((m) => m.id === 'voice-user-streaming')).toBe(true)
    })
  })

  describe('voiceBotTranscriptReceived action', () => {
    it('should start a new streaming bot message', () => {
      const action = ChatAssistantActions.voiceBotTranscriptReceived({ text: 'Hi', spoken: false })
      const result = chatAssistantReducer(initialState, action)
      const last = result.currentMessages?.at(-1)
      expect(last?.id).toBe('voice-bot-streaming')
      expect(last?.text).toBe('Hi')
      expect(last?.type).toBe(MessageType.Assistant)
    })

    it('should append to an existing streaming bot message', () => {
      const withStreaming: ChatAssistantState = {
        ...initialState,
        currentMessages: [
          {
            id: 'voice-bot-streaming',
            type: MessageType.Assistant,
            text: 'Hi',
            creationDate: '2023-01-01T10:00:00Z'
          }
        ]
      }
      const action = ChatAssistantActions.voiceBotTranscriptReceived({
        text: 'there',
        spoken: false
      })
      const result = chatAssistantReducer(withStreaming, action)
      const last = result.currentMessages?.at(-1)
      expect(last?.text).toBe('Hi there')
    })

    it('should ignore transcripts already marked as spoken', () => {
      const state: ChatAssistantState = { ...initialState, currentMessages: [] }
      const action = ChatAssistantActions.voiceBotTranscriptReceived({ text: 'Hi', spoken: true })
      const result = chatAssistantReducer(state, action)
      expect(result.currentMessages).toEqual([])
    })

    it('should preserve other messages while appending to the streaming bot message', () => {
      const withMessages: ChatAssistantState = {
        ...initialState,
        currentMessages: [
          {
            id: 'voice-user-1',
            type: MessageType.Human,
            text: 'earlier',
            creationDate: '2023-01-01T09:00:00Z'
          },
          {
            id: 'voice-bot-streaming',
            type: MessageType.Assistant,
            text: 'Hi',
            creationDate: '2023-01-01T10:00:00Z'
          }
        ]
      }
      const action = ChatAssistantActions.voiceBotTranscriptReceived({ text: 'there', spoken: false })
      const result = chatAssistantReducer(withMessages, action)
      expect(result.currentMessages?.find((m) => m.id === 'voice-user-1')?.text).toBe('earlier')
      expect(result.currentMessages?.find((m) => m.id === 'voice-bot-streaming')?.text).toBe('Hi there')
    })
  })

  describe('voiceAssistantInterrupted action', () => {
    const at = (id: string, type: MessageType, minute: number) => ({
      id,
      type,
      text: id,
      creationDate: `2026-11-19T10:0${minute}:00Z`
    })

    it('should mark the reply that is being streamed', () => {
      const state = {
        ...initialState,
        currentMessages: [
          at('voice-bot-1', MessageType.Assistant, 1),
          at('voice-bot-streaming', MessageType.Assistant, 2)
        ]
      }

      const result = chatAssistantReducer(state, ChatAssistantActions.voiceAssistantInterrupted())

      expect(result.currentMessages?.map((m) => (m as { isInterrupted?: boolean }).isInterrupted)).toEqual([
        undefined,
        true
      ])
    })

    it('should mark the latest voice reply when the barge-in already closed it', () => {
      const state = {
        ...initialState,
        currentMessages: [
          at('msg-1', MessageType.Assistant, 0),
          at('voice-bot-1', MessageType.Assistant, 1),
          at('voice-user-streaming', MessageType.Human, 2)
        ]
      }

      const result = chatAssistantReducer(state, ChatAssistantActions.voiceAssistantInterrupted())

      expect(result.currentMessages?.[1]).toEqual({
        ...at('voice-bot-1', MessageType.Assistant, 1),
        isInterrupted: true
      })
      expect(result.currentMessages?.[0]).toBe(state.currentMessages[0])
    })

    it('should not mark typed replies', () => {
      const state = { ...initialState, currentMessages: [at('msg-1', MessageType.Assistant, 0)] }

      expect(chatAssistantReducer(state, ChatAssistantActions.voiceAssistantInterrupted())).toBe(state)
      expect(
        chatAssistantReducer(
          { ...initialState, currentMessages: undefined },
          ChatAssistantActions.voiceAssistantInterrupted()
        ).currentMessages
      ).toBeUndefined()
    })
  })

  describe('voice session recovery', () => {
    const message = (id: string, type: MessageType, text = id) => ({
      id,
      type,
      text,
      creationDate: '2026-12-10T10:00:00Z'
    })
    const ids = (state: ChatAssistantState) => state.currentMessages?.map((m) => m.id)

    it('should drop the partial caption when the connection is lost', () => {
      const state = {
        ...initialState,
        currentMessages: [
          message('voice-user-1', MessageType.Human),
          message('voice-bot-streaming', MessageType.Assistant),
          message('voice-user-streaming', MessageType.Human)
        ]
      }

      const result = chatAssistantReducer(state, ChatAssistantActions.voiceChatReconnecting({ replyCut: false }))

      // The reply was complete, so it stays until the saved history replaces it.
      expect(ids(result)).toEqual(['voice-user-1', 'voice-bot-streaming'])
    })

    it('should drop the unfinished reply when the connection is lost while it arrives', () => {
      const state = {
        ...initialState,
        currentMessages: [
          message('voice-user-1', MessageType.Human),
          message('voice-bot-streaming', MessageType.Assistant)
        ]
      }

      const result = chatAssistantReducer(state, ChatAssistantActions.voiceChatReconnecting({ replyCut: true }))

      expect(ids(result)).toEqual(['voice-user-1'])
    })

    it('should mark the live voice messages for replacement when the session is resumed', () => {
      const state = {
        ...initialState,
        currentMessages: [message('msg-1', MessageType.Human), message('voice-user-1', MessageType.Human)]
      }

      const result = chatAssistantReducer(state, ChatAssistantActions.voiceChatSessionResumed())

      expect(result.currentMessages).toEqual([
        message('msg-1', MessageType.Human),
        { ...message('voice-user-1', MessageType.Human), replaceOnReload: true }
      ])
    })

    it('should handle the recovery of a session before any messages were loaded', () => {
      const state = { ...initialState, currentMessages: undefined }

      expect(
        chatAssistantReducer(state, ChatAssistantActions.voiceChatReconnecting({ replyCut: true })).currentMessages
      ).toEqual([])
      expect(chatAssistantReducer(state, ChatAssistantActions.voiceChatSessionResumed()).currentMessages).toEqual([])
    })

    it('should replay the saved history without duplicates and keep turns spoken since the resume', () => {
      let state: ChatAssistantState = {
        ...initialState,
        currentChat: mockChat,
        currentMessages: [message('msg-1', MessageType.Human, 'typed before')]
      }
      // A live voice turn, then the connection drops while the reply arrives.
      state = chatAssistantReducer(
        state,
        ChatAssistantActions.voiceUserTranscriptReceived({ text: 'Hello', isFinal: true })
      )
      state = chatAssistantReducer(
        state,
        ChatAssistantActions.voiceBotTranscriptReceived({ text: 'Hi, I', spoken: false })
      )
      state = chatAssistantReducer(
        state,
        ChatAssistantActions.voiceUserTranscriptReceived({ text: 'And', isFinal: false })
      )
      state = chatAssistantReducer(state, ChatAssistantActions.voiceChatReconnecting({ replyCut: true }))
      state = chatAssistantReducer(state, ChatAssistantActions.voiceChatSessionResumed())
      // The user speaks again before the history arrives.
      state = chatAssistantReducer(
        state,
        ChatAssistantActions.voiceUserTranscriptReceived({ text: 'Again', isFinal: true })
      )

      state = chatAssistantReducer(
        state,
        ChatAssistantActions.messagesLoaded({
          chatId: mockChat.id,
          preservePendingMessages: true,
          preserveLiveVoice: true,
          messages: [
            message('msg-1', MessageType.Human, 'typed before'),
            message('msg-2', MessageType.Human, 'Hello'),
            { ...message('msg-3', MessageType.Assistant, 'Hi'), status: MessageStatus.Interrupted }
          ]
        })
      )

      expect(state.currentMessages?.map((m) => m.text)).toEqual(['typed before', 'Hello', 'Hi', 'Again'])
      expect(
        state.currentMessages?.some((m) => m.id === 'voice-user-streaming' || m.id === 'voice-bot-streaming')
      ).toBe(false)
    })

    it('should keep a pending typed message and its wait when the history is reloaded after a resume', () => {
      const state: ChatAssistantState = {
        ...initialState,
        currentChat: mockChat,
        awaitingAssistantResponse: true,
        currentMessages: [message('new', MessageType.Human), message('ai-temp', MessageType.Assistant)]
      }

      const result = chatAssistantReducer(
        state,
        ChatAssistantActions.messagesLoaded({
          chatId: mockChat.id,
          preservePendingMessages: true,
          preserveLiveVoice: true,
          messages: mockMessages
        })
      )

      expect(ids(result)).toEqual(['new', 'ai-temp', 'msg1', 'msg2'])
      expect(result.awaitingAssistantResponse).toBe(true)
    })

    it('should drop all live voice messages when the history is reloaded after the session ended', () => {
      const state: ChatAssistantState = {
        ...initialState,
        currentChat: mockChat,
        currentMessages: [message('voice-user-1', MessageType.Human)]
      }

      const result = chatAssistantReducer(
        state,
        ChatAssistantActions.messagesLoaded({
          chatId: mockChat.id,
          preservePendingMessages: true,
          messages: mockMessages
        })
      )

      expect(ids(result)).toEqual(['msg1', 'msg2'])
    })
  })

  describe('userProfileLoaded action', () => {
    it('should set user when userProfileLoaded is dispatched', () => {
      const action = ChatAssistantActions.userProfileLoaded({
        user: 'test@example.com'
      })
      const result = chatAssistantReducer(initialState, action)
      expect(result.user).toEqual('test@example.com')
    })
  })

  describe('chatInitialized action', () => {
    it('should set chatInitialized to true when chatInitialized is dispatched', () => {
      const action = ChatAssistantActions.chatInitialized()
      const result = chatAssistantReducer(initialState, action)
      expect(result.chatInitialized).toBe(true)
    })
  })

  describe('messageSent action', () => {
    it('should add human message and AI loading message for AI chats', () => {
      const stateWithAiChat: ChatAssistantState = {
        ...initialState,
        currentChat: {
          id: 'ai-chat-1',
          type: ChatType.AiChat,
          topic: 'AI Chat',
          participants: []
        }
      }

      const action = ChatAssistantActions.messageSent({
        message: 'Hello AI'
      })

      const result = chatAssistantReducer(stateWithAiChat, action)

      expect(result.currentMessages).toHaveLength(2)
      expect(result.currentMessages?.[0]).toEqual(
        expect.objectContaining({
          type: MessageType.Human,
          id: 'new',
          text: 'Hello AI'
        })
      )
      expect(result.currentMessages?.[1]).toEqual(
        expect.objectContaining({
          type: MessageType.Assistant,
          id: 'ai-temp',
          text: '',
          isLoadingInfo: true
        })
      )
    })

    it('should only add human message for human-to-human chats', () => {
      const stateWithDirectChat: ChatAssistantState = {
        ...initialState,
        currentChat: {
          id: 'direct-chat-1',
          type: ChatType.HumanDirectChat,
          topic: 'Direct Chat',
          participants: []
        }
      }

      const action = ChatAssistantActions.messageSent({
        message: 'Hello direct chat'
      })

      const result = chatAssistantReducer(stateWithDirectChat, action)

      expect(result.currentMessages).toHaveLength(1)
      expect(result.currentMessages?.[0]).toEqual(
        expect.objectContaining({
          type: MessageType.Human,
          id: 'new',
          text: 'Hello direct chat'
        })
      )
      expect(result.currentMessages?.some((m) => m.id === 'ai-temp')).toBe(false)
    })

    it('should set awaitingAssistantResponse to true when current chat type is AiChat', () => {
      const stateWithAiChat: ChatAssistantState = {
        ...initialState,
        currentChat: {
          id: 'ai-chat-2',
          type: ChatType.AiChat,
          topic: 'AI Chat',
          participants: []
        }
      }

      const action = ChatAssistantActions.messageSent({
        message: 'Hello AI'
      })

      const result = chatAssistantReducer(stateWithAiChat, action)

      expect(result.awaitingAssistantResponse).toBe(true)
    })

    it('should keep awaitingAssistantResponse false when current chat type is not AiChat', () => {
      const stateWithDirectChat: ChatAssistantState = {
        ...initialState,
        currentChat: {
          id: 'direct-chat-2',
          type: ChatType.HumanDirectChat,
          topic: 'Direct Chat',
          participants: []
        }
      }

      const action = ChatAssistantActions.messageSent({
        message: 'Hello direct chat'
      })

      const result = chatAssistantReducer(stateWithDirectChat, action)

      expect(result.awaitingAssistantResponse).toBe(false)
    })

    it('should filter out temp messages when adding new message', () => {
      const stateWithTempMessages: ChatAssistantState = {
        ...initialState,
        currentMessages: [
          {
            id: 'temp-123',
            text: 'temp message',
            type: MessageType.Human,
            creationDate: '2023-01-01T09:00:00Z'
          },
          {
            id: 'msg1',
            text: 'real message',
            type: MessageType.Assistant,
            creationDate: '2023-01-01T09:01:00Z'
          },
          {
            id: 'new',
            text: 'another temp',
            type: MessageType.Human,
            creationDate: '2023-01-01T09:02:00Z'
          }
        ]
      }

      const action = ChatAssistantActions.messageSent({
        message: 'Hello AI'
      })

      const result = chatAssistantReducer(stateWithTempMessages, action)

      expect(result.currentMessages).toHaveLength(2)
      expect(result.currentMessages?.some((m) => m.id === 'temp-123')).toBe(false)
      expect(result.currentMessages?.some((m) => m.id === 'new' && m.text === 'another temp')).toBe(false)
      expect(result.currentMessages?.some((m) => m.id === 'msg1')).toBe(true)
    })
  })

  describe('messageSendingFailed action', () => {
    it('should add failed human message when messageSendingFailed is dispatched', () => {
      const action = ChatAssistantActions.messageSendingFailed({
        message: 'Failed message',
        error: 'Network error'
      })

      const result = chatAssistantReducer(initialState, action)

      expect(result.currentMessages).toHaveLength(1)
      expect(result.currentMessages?.[0]).toEqual(
        expect.objectContaining({
          type: MessageType.Human,
          id: 'new',
          text: 'Failed message',
          isFailed: true
        })
      )
    })

    it('should filter out temp messages when adding failed message', () => {
      const stateWithTempMessages: ChatAssistantState = {
        ...initialState,
        currentMessages: [
          {
            id: 'temp-456',
            text: 'temp message',
            type: MessageType.Human,
            creationDate: '2023-01-01T09:00:00Z'
          },
          {
            id: 'msg1',
            text: 'real message',
            type: MessageType.Assistant,
            creationDate: '2023-01-01T09:01:00Z'
          }
        ]
      }

      const action = ChatAssistantActions.messageSendingFailed({
        message: 'Failed message',
        error: 'Network error'
      })

      const result = chatAssistantReducer(stateWithTempMessages, action)

      expect(result.currentMessages).toHaveLength(2)
      expect(result.currentMessages?.some((m) => m.id === 'temp-456')).toBe(false)
      expect(result.currentMessages?.some((m) => m.id === 'msg1')).toBe(true)
    })

    it('should reset awaitingAssistantResponse to false', () => {
      const stateAwaitingResponse: ChatAssistantState = {
        ...initialState,
        awaitingAssistantResponse: true
      }

      const action = ChatAssistantActions.messageSendingFailed({
        message: 'Failed message',
        error: 'Network error'
      })

      const result = chatAssistantReducer(stateAwaitingResponse, action)

      expect(result.awaitingAssistantResponse).toBe(false)
    })

    it('should preserve pending typed messages when voice history is reloaded', () => {
      const state: ChatAssistantState = {
        ...initialState,
        currentChat: mockChat as Chat,
        currentMessages: [
          { id: 'new', text: 'Still sending', type: MessageType.Human } as any,
          { id: 'ai-temp', text: '', type: MessageType.Assistant } as any
        ],
        awaitingAssistantResponse: true
      }

      const result = chatAssistantReducer(
        state,
        ChatAssistantActions.messagesLoaded({
          messages: mockMessages,
          chatId: mockChat.id,
          preservePendingMessages: true
        })
      )

      expect(result.currentMessages).toEqual([...state.currentMessages!, ...mockMessages])
      expect(result.awaitingAssistantResponse).toBe(true)
    })

    it('should ignore a voice history reload after switching chats', () => {
      const state: ChatAssistantState = {
        ...initialState,
        currentChat: { ...mockChat, id: 'chat2' } as Chat
      }

      const result = chatAssistantReducer(
        state,
        ChatAssistantActions.messagesLoaded({
          messages: mockMessages,
          chatId: mockChat.id,
          preservePendingMessages: true
        })
      )

      expect(result).toBe(state)
    })
  })

  describe('chatsLoaded action', () => {
    it('should set chats when chatsLoaded is dispatched', () => {
      const action = ChatAssistantActions.chatsLoaded({
        chats: mockChats,
        totalElements: 42
      })

      const result = chatAssistantReducer(initialState, action)

      expect(result).toEqual({
        ...initialState,
        chats: mockChats,
        totalAvailableChats: 42,
        loadedChatPages: 1,
        loadedSearchQuery: ''
      })
    })

    it('should reset loadedChatPages to 1 on a non-append load', () => {
      const stateWithPages: ChatAssistantState = {
        ...initialState,
        loadedChatPages: 5
      }

      const action = ChatAssistantActions.chatsLoaded({
        chats: mockChats,
        totalElements: 42
      })

      const result = chatAssistantReducer(stateWithPages, action)

      expect(result.loadedChatPages).toBe(1)
    })

    it('should increment loadedChatPages when append is true', () => {
      const stateWithPages: ChatAssistantState = {
        ...initialState,
        chats: [{ id: 'existing', topic: 'Existing' } as any],
        loadedChatPages: 1
      }

      const action = ChatAssistantActions.chatsLoaded({
        chats: [{ id: 'n1', topic: 'Next' } as any],
        totalElements: 50,
        append: true
      })

      const result = chatAssistantReducer(stateWithPages, action)

      expect(result.loadedChatPages).toBe(2)
    })

    it('should append chats when append is true and update totalAvailableChats', () => {
      const existing = [{ id: 'existing', topic: 'Existing' } as any]
      const stateWithExisting = { ...initialState, chats: existing }

      const nextPage = [{ id: 'n1', topic: 'Next' } as any]
      const action = ChatAssistantActions.chatsLoaded({
        chats: nextPage,
        totalElements: 50,
        append: true
      })

      const result = chatAssistantReducer(stateWithExisting, action)

      expect(result.chats).toEqual([...existing, ...nextPage])
      expect(result.totalAvailableChats).toBe(50)
    })

    it('should not append chats that already exist in the list', () => {
      const existing = [{ id: 'a', topic: 'A' } as any, { id: 'b', topic: 'B' } as any]
      const stateWithExisting = { ...initialState, chats: existing }

      const nextPage = [{ id: 'b', topic: 'B' } as any, { id: 'c', topic: 'C' } as any]
      const action = ChatAssistantActions.chatsLoaded({
        chats: nextPage,
        totalElements: 50,
        append: true
      })

      const result = chatAssistantReducer(stateWithExisting, action)

      expect(result.chats).toEqual([...existing, { id: 'c', topic: 'C' }])
    })

    it('should reset isLoading to false when a page load succeeds', () => {
      const loading: ChatAssistantState = { ...initialState, isLoading: true }

      const result = chatAssistantReducer(
        loading,
        ChatAssistantActions.chatsLoaded({ chats: mockChats, totalElements: 42 })
      )

      expect(result.isLoading).toBe(false)
    })

    it('should sort chats by most recent modification date first', () => {
      const action = ChatAssistantActions.chatsLoaded({
        chats: [
          { id: 'c1', topic: 'A', modificationDate: '2023-01-01T09:00:00Z' } as any,
          { id: 'c2', topic: 'B', modificationDate: '2023-01-03T09:00:00Z' } as any,
          { id: 'c3', topic: 'C', modificationDate: '2023-01-02T09:00:00Z' } as any
        ],
        totalElements: 3
      })

      const result = chatAssistantReducer(initialState, action)

      expect(result.chats.map((c) => c.id)).toEqual(['c2', 'c3', 'c1'])
    })

    it('should keep chats with no modification date at the end without throwing', () => {
      const action = ChatAssistantActions.chatsLoaded({
        chats: [
          { id: 'c1', topic: 'A' } as any,
          { id: 'c2', topic: 'B', modificationDate: '2023-01-01T09:00:00Z' } as any
        ],
        totalElements: 2
      })

      const result = chatAssistantReducer(initialState, action)

      expect(result.chats.map((c) => c.id)).toEqual(['c2', 'c1'])
    })
  })

  describe('fetchNextChatsPage action', () => {
    it('should set isLoading to true when a page load is dispatched', () => {
      const idle: ChatAssistantState = { ...initialState, isLoading: false }

      const result = chatAssistantReducer(idle, ChatAssistantActions.fetchNextChatsPage())

      expect(result.isLoading).toBe(true)
    })
  })

  describe('chatsLoadingFailed action', () => {
    it('should reset isLoading to false so a failed fetch does not leave a stuck loader', () => {
      const loading: ChatAssistantState = {
        ...initialState,
        isLoading: true,
        chats: mockChats,
        totalAvailableChats: 42
      }

      const result = chatAssistantReducer(loading, ChatAssistantActions.chatsLoadingFailed({ error: 'boom' }))

      expect(result.isLoading).toBe(false)
      expect(result.chats).toEqual(mockChats)
      expect(result.totalAvailableChats).toBe(42)
    })
  })

  describe('messagesLoaded action', () => {
    it('should load saved voice history when no local messages have been loaded yet', () => {
      const result = chatAssistantReducer(
        { ...initialState, currentChat: mockChat },
        ChatAssistantActions.messagesLoaded({
          chatId: mockChat.id,
          messages: mockMessages,
          preservePendingMessages: true
        })
      )

      expect(result.currentMessages).toEqual(mockMessages)
      expect(result.awaitingAssistantResponse).toBe(false)
    })

    it('should set currentMessages when messagesLoaded is dispatched', () => {
      const action = ChatAssistantActions.messagesLoaded({
        messages: mockMessages
      })

      const result = chatAssistantReducer(initialState, action)

      expect(result).toEqual({
        ...initialState,
        currentMessages: mockMessages
      })
    })

    it('should reset awaitingAssistantResponse to false', () => {
      const stateAwaitingResponse: ChatAssistantState = {
        ...initialState,
        awaitingAssistantResponse: true
      }

      const action = ChatAssistantActions.messagesLoaded({
        messages: mockMessages
      })

      const result = chatAssistantReducer(stateAwaitingResponse, action)

      expect(result.awaitingAssistantResponse).toBe(false)
    })
  })

  describe('chatSelected and chatCreationSuccessful actions', () => {
    it('should set currentChat and clear messages when chatSelected is dispatched', () => {
      const stateWithMessages: ChatAssistantState = {
        ...initialState,
        currentMessages: mockMessages,
        settingsOpen: true
      }

      const action = ChatAssistantActions.chatSelected({
        chat: mockChat
      })

      const result = chatAssistantReducer(stateWithMessages, action)

      expect(result).toEqual({
        ...stateWithMessages,
        currentChat: mockChat,
        currentMessages: [],
        settingsOpen: false
      })
    })

    it('should set currentChat and clear messages when chatCreationSuccessful is dispatched', () => {
      const stateWithMessages: ChatAssistantState = {
        ...initialState,
        currentMessages: mockMessages,
        chats: mockChats
      }

      const action = ChatAssistantActions.chatCreationSuccessful({
        chat: mockChat
      })

      const result = chatAssistantReducer(stateWithMessages, action)

      expect(result).toEqual({
        ...stateWithMessages,
        currentChat: mockChat,
        currentMessages: []
      })
    })

    it('should set currentChat and set currentMessages to [] when currentMessages is undefined on chatCreationSuccessful', () => {
      const stateNoMessages: ChatAssistantState = {
        ...initialState,
        chats: mockChats
        // currentMessages is undefined by default
      }

      const action = ChatAssistantActions.chatCreationSuccessful({
        chat: mockChat
      })

      const result = chatAssistantReducer(stateNoMessages, action)

      expect(result).toEqual({
        ...stateNoMessages,
        currentChat: mockChat,
        currentMessages: [],
        chats: mockChats
      })
    })
  })

  describe('chatUpdateSuccessful action', () => {
    it('should update currentChat and preserve currentMessages when chatUpdateSuccessful is dispatched', () => {
      const stateWithMessages: ChatAssistantState = {
        ...initialState,
        currentChat: mockChat,
        settingsOpen: true
      }

      const updatedChat = { ...mockChat, topic: 'Updated Topic' }
      const action = ChatAssistantActions.chatUpdateSuccessful({
        chat: updatedChat
      })

      const result = chatAssistantReducer(stateWithMessages, action)

      expect(result).toEqual({
        ...stateWithMessages,
        currentChat: updatedChat
      })
    })
  })

  describe('chatDeletionSuccessful action', () => {
    it('should remove chat from chats array and clear current chat when chatDeletionSuccessful is dispatched', () => {
      const stateWithChats: ChatAssistantState = {
        ...initialState,
        chats: mockChats,
        currentChat: mockChats[0],
        currentMessages: mockMessages
      }

      const action = ChatAssistantActions.chatDeletionSuccessful({
        chatId: 'chat1'
      })

      const result = chatAssistantReducer(stateWithChats, action)

      expect(result).toEqual({
        ...stateWithChats,
        currentChat: undefined,
        chats: [mockChats[1]], // Only chat2 should remain
        currentMessages: []
      })
    })

    it('should not affect chats array when deleting non-existent chat', () => {
      const stateWithChats: ChatAssistantState = {
        ...initialState,
        chats: mockChats,
        currentMessages: mockMessages
      }

      const action = ChatAssistantActions.chatDeletionSuccessful({
        chatId: 'non-existent-chat'
      })

      const result = chatAssistantReducer(stateWithChats, action)

      expect(result).toEqual({
        ...stateWithChats,
        currentChat: undefined,
        chats: mockChats, // All chats should remain
        currentMessages: []
      })
    })

    it('should decrement totalAvailableChats when an existing chat is deleted', () => {
      const stateWithChats: ChatAssistantState = {
        ...initialState,
        chats: mockChats,
        totalAvailableChats: 42
      }

      const action = ChatAssistantActions.chatDeletionSuccessful({
        chatId: 'chat1'
      })

      const result = chatAssistantReducer(stateWithChats, action)

      expect(result.totalAvailableChats).toBe(41)
    })

    it('should not decrement totalAvailableChats when deleting a chat not in the list', () => {
      const stateWithChats: ChatAssistantState = {
        ...initialState,
        chats: mockChats,
        totalAvailableChats: 42
      }

      const action = ChatAssistantActions.chatDeletionSuccessful({
        chatId: 'non-existent-chat'
      })

      const result = chatAssistantReducer(stateWithChats, action)

      expect(result.totalAvailableChats).toBe(42)
    })

    it('should preserve loadedChatPages when a chat is deleted', () => {
      const stateWithChats: ChatAssistantState = {
        ...initialState,
        chats: mockChats,
        totalAvailableChats: 42,
        loadedChatPages: 3
      }

      const action = ChatAssistantActions.chatDeletionSuccessful({
        chatId: 'chat1'
      })

      const result = chatAssistantReducer(stateWithChats, action)

      expect(result.loadedChatPages).toBe(3)
    })
  })

  describe('newChatClicked action', () => {
    it('should set currentChat to a new chat object when newChatClicked is dispatched', () => {
      const action = ChatAssistantActions.newChatClicked({
        mode: ChatType.AiChat
      })
      const result = chatAssistantReducer(initialState, action)

      expect(result.currentChat).toEqual({
        id: 'new',
        topic: '',
        participants: [],
        type: ChatType.AiChat
      })
      expect(result.currentMessages).toEqual([])
    })

    it('should set currentChat with topic when chatName is provided', () => {
      const action = ChatAssistantActions.newChatClicked({
        mode: ChatType.HumanDirectChat,
        topic: 'My Direct Chat'
      })
      const result = chatAssistantReducer(initialState, action)

      expect(result.currentChat).toEqual({
        id: 'new',
        topic: 'My Direct Chat',
        participants: [],
        type: ChatType.HumanDirectChat
      })
      expect(result.currentMessages).toEqual([])
    })
  })

  describe('chatModeDeselected action', () => {
    it('should reset chat when backButtonClicked is dispatched', () => {
      const stateWithMode: ChatAssistantState = {
        ...initialState,
        selectedChatMode: ChatType.AiChat
      }

      const action = ChatAssistantActions.backButtonClicked()

      const result = chatAssistantReducer(stateWithMode, action)

      expect(result).toEqual({
        ...stateWithMode,
        selectedChatMode: null,
        currentChat: undefined,
        currentMessages: [],
        searchQuery: ''
      })
    })
  })

  describe('cleanTemp helper function behavior', () => {
    it('should preserve messages that are not temp when messageSent is dispatched', () => {
      const stateWithMixedMessages: ChatAssistantState = {
        ...initialState,
        currentMessages: [
          {
            id: 'real-msg-1',
            text: 'real message',
            type: MessageType.Human,
            creationDate: '2023-01-01T09:00:00Z'
          },
          {
            id: 'new',
            text: 'temp message',
            type: MessageType.Human,
            creationDate: '2023-01-01T09:01:00Z'
          },
          {
            id: 'ai-temp-123',
            text: 'ai temp message',
            type: MessageType.Assistant,
            creationDate: '2023-01-01T09:02:00Z'
          },
          {
            id: 'real-msg-2',
            text: 'another real message',
            type: MessageType.Assistant,
            creationDate: '2023-01-01T09:03:00Z'
          }
        ]
      }

      const action = ChatAssistantActions.messageSent({
        message: 'New message'
      })

      const result = chatAssistantReducer(stateWithMixedMessages, action)

      expect(result.currentMessages).toHaveLength(3)
      expect(result.currentMessages?.some((m) => m.id === 'real-msg-1')).toBe(true)
      expect(result.currentMessages?.some((m) => m.id === 'real-msg-2')).toBe(true)
      expect(result.currentMessages?.some((m) => m.id === 'new' && m.text === 'temp message')).toBe(false)
      expect(result.currentMessages?.some((m) => m.id === 'ai-temp-123')).toBe(false)
    })

    it('should keep message with undefined id (covers id?.includes optional chain) when messageSendingFailed is dispatched', () => {
      const stateWithUndefinedId: ChatAssistantState = {
        ...initialState,
        currentMessages: [
          {
            text: 'message without id',
            type: MessageType.Human,
            creationDate: '2023-01-01T09:00:00Z'
          } as any,
          {
            id: 'temp-888',
            text: 'temp message',
            type: MessageType.Assistant,
            creationDate: '2023-01-01T09:01:00Z'
          },
          {
            id: 'real-1',
            text: 'real message',
            type: MessageType.Assistant,
            creationDate: '2023-01-01T09:02:00Z'
          }
        ]
      }

      const action = ChatAssistantActions.messageSendingFailed({
        message: 'Failed message',
        error: 'Network error'
      })

      const result = chatAssistantReducer(stateWithUndefinedId, action)

      expect(result.currentMessages).toHaveLength(3)
      expect(result.currentMessages?.some((m) => m.id === 'temp-888')).toBe(false)
      expect(result.currentMessages?.some((m) => m.id === 'real-1')).toBe(true)
      expect(result.currentMessages?.some((m) => m.id === undefined)).toBe(true)
    })

    it('should handle undefined message entry (covers m?.id optional chain) when messageSent is dispatched', () => {
      const stateWithUndefinedMessage: ChatAssistantState = {
        ...initialState,
        currentMessages: [
          undefined as any,
          {
            id: 'real-2',
            text: 'real message',
            type: MessageType.Human,
            creationDate: '2023-01-01T09:02:00Z'
          }
        ]
      }

      const action = ChatAssistantActions.messageSent({
        message: 'New message'
      })

      const result = chatAssistantReducer(stateWithUndefinedMessage, action)

      expect(result.currentMessages).toHaveLength(3)
      expect(result.currentMessages?.filter((m) => m === undefined)).toHaveLength(1)
      expect(result.currentMessages?.some((m) => m?.id === 'real-2')).toBe(true)
    })
  })

  describe('mergeChat and updateChatsInList behavior (via reducer)', () => {
    it('updates the matching chat in the chats array when updateCurrentChat is dispatched', () => {
      const chats: Chat[] = [
        { id: 'c1', topic: 'Old', type: ChatType.AiChat },
        { id: 'c2', topic: 'Other', type: ChatType.AiChat }
      ]
      const state: ChatAssistantState = {
        ...initialState,
        chats,
        currentChat: chats[0]
      }

      const action = ChatAssistantActions.updateCurrentChat({
        chat: { id: 'c1', topic: 'Updated' }
      })

      const result = chatAssistantReducer(state, action)

      expect(result.chats).toEqual([
        { id: 'c1', topic: 'Updated', type: ChatType.AiChat },
        { id: 'c2', topic: 'Other', type: ChatType.AiChat }
      ])
    })

    it('does not modify chats when updated chat id does not exist in list', () => {
      const chats: Chat[] = [{ id: 'c1', topic: 'Old', type: ChatType.AiChat }]
      const state: ChatAssistantState = {
        ...initialState,
        chats,
        currentChat: { id: 'other', topic: 'Other', type: ChatType.AiChat }
      }

      const action = ChatAssistantActions.updateCurrentChat({
        chat: { id: 'other', topic: 'Updated Other' }
      })

      const result = chatAssistantReducer(state, action)

      expect(result.chats).toEqual(chats)
    })

    it('returns original chats when updatedChat.id is falsy (updatedChat?.id branch)', () => {
      const chats = [{ id: 'c1', topic: 'Old' } as any]
      const state: ChatAssistantState = {
        ...initialState,
        chats,
        currentChat: undefined
      }

      const action = ChatAssistantActions.updateCurrentChat({
        chat: undefined
      } as any)

      const result = chatAssistantReducer(state, action)

      expect(result.chats).toEqual(chats)
    })
  })

  describe('searchQueryChanged action', () => {
    it('should update searchQuery when searchQueryChanged is dispatched', () => {
      const action = ChatAssistantActions.searchQueryChanged({
        query: 'test query'
      })
      const result = chatAssistantReducer(initialState, action)

      expect(result.searchQuery).toBe('test query')
      expect(result.chats).toEqual(initialState.chats)
    })
  })

  describe('settingsOpened and settingsClosed actions', () => {
    it('should set settingsOpen to true when settingsOpened is dispatched', () => {
      const stateWithSettingsClosed: ChatAssistantState = {
        ...initialState,
        settingsOpen: false,
        currentChat: mockChat
      }

      const action = ChatAssistantActions.settingsOpened()
      const result = chatAssistantReducer(stateWithSettingsClosed, action)

      expect(result).toEqual({
        ...stateWithSettingsClosed,
        settingsOpen: true
      })
    })

    it('should set settingsOpen to false when settingsClosed is dispatched', () => {
      const stateWithSettingsOpen: ChatAssistantState = {
        ...initialState,
        settingsOpen: true,
        currentChat: mockChat,
        currentMessages: mockMessages
      }

      const action = ChatAssistantActions.settingsClosed()
      const result = chatAssistantReducer(stateWithSettingsOpen, action)

      expect(result).toEqual({
        ...stateWithSettingsOpen,
        settingsOpen: false
      })
    })
  })

  describe('agentsLoaded action', () => {
    const appAgent = {
      id: 'app-agent',
      labelKey: 'App Agent',
      agentName: 'App Agent',
      gatherContext: false,
      filter: { key: ConfigurationFilterKeyEnum.AppId, value: 'my-app' }
    }
    const otherAgent = {
      id: 'other-agent',
      labelKey: 'Other Agent',
      agentName: 'Other Agent',
      gatherContext: false,
      filter: null
    }

    it('should keep an explicitly selected agent when it is still present', () => {
      const state: ChatAssistantState = {
        ...initialState,
        selectedAgentId: 'other-agent',
        agentSelectionMade: true,
        currentAppId: 'my-app'
      }
      const action = ChatAssistantActions.agentsLoaded({ agents: [appAgent, otherAgent] })

      const result = chatAssistantReducer(state, action)

      expect(result.agents).toEqual([appAgent, otherAgent])
      expect(result.selectedAgentId).toBe('other-agent')
    })

    it('should select the context-matching agent over the untouched initial default on the initial load', () => {
      const defaultAgent = {
        id: DEFAULT_AGENT_ID,
        labelKey: 'CHAT.AGENTS.DEFAULT',
        agentName: 'assistant',
        gatherContext: false,
        filter: null
      }
      const state: ChatAssistantState = { ...initialState, currentAppId: 'my-app' }
      const action = ChatAssistantActions.agentsLoaded({ agents: [defaultAgent, appAgent] })

      const result = chatAssistantReducer(state, action)

      expect(result.selectedAgentId).toBe('app-agent')
    })

    it('should select the agent matching the application context as the default', () => {
      const state: ChatAssistantState = { ...initialState, currentAppId: 'my-app' }
      const action = ChatAssistantActions.agentsLoaded({ agents: [otherAgent, appAgent] })

      const result = chatAssistantReducer(state, action)

      expect(result.selectedAgentId).toBe('app-agent')
    })

    it('should fall back to the first agent when no context matches any agent', () => {
      const state: ChatAssistantState = { ...initialState, currentAppId: 'different-app' }
      const action = ChatAssistantActions.agentsLoaded({ agents: [otherAgent, appAgent] })

      const result = chatAssistantReducer(state, action)

      expect(result.selectedAgentId).toBe('other-agent')
    })

    it('should ignore agents whose filter key is not APP_ID', () => {
      const wrongKeyAgent = { ...appAgent, id: 'wrong-key', filter: { key: 'OTHER', value: 'my-app' } } as any
      const state: ChatAssistantState = { ...initialState, currentAppId: 'my-app' }
      const action = ChatAssistantActions.agentsLoaded({ agents: [otherAgent, wrongKeyAgent] })

      const result = chatAssistantReducer(state, action)

      expect(result.selectedAgentId).toBe('other-agent')
    })

    it('should fall back to the first agent when no application context is provided', () => {
      const action = ChatAssistantActions.agentsLoaded({ agents: [otherAgent, appAgent] })

      const result = chatAssistantReducer(initialState, action)

      expect(result.selectedAgentId).toBe('other-agent')
    })

    it('should fall back to the default agent id when no agents are loaded', () => {
      const state: ChatAssistantState = { ...initialState, currentAppId: 'my-app' }
      const action = ChatAssistantActions.agentsLoaded({ agents: [] })

      const result = chatAssistantReducer(state, action)

      expect(result.agents).toEqual([])
      expect(result.selectedAgentId).toBe(DEFAULT_AGENT_ID)
    })
  })

  describe('appContextChanged action', () => {
    const appAgent = {
      id: 'app-agent',
      labelKey: 'App Agent',
      agentName: 'App Agent',
      gatherContext: false,
      filter: { key: ConfigurationFilterKeyEnum.AppId, value: 'my-app' }
    }
    const otherAgent = {
      id: 'other-agent',
      labelKey: 'Other Agent',
      agentName: 'Other Agent',
      gatherContext: false,
      filter: null
    }

    it('should preselect the agent matching the new application context', () => {
      const state: ChatAssistantState = {
        ...initialState,
        agents: [otherAgent, appAgent],
        selectedAgentId: 'other-agent'
      }

      const result = chatAssistantReducer(state, ChatAssistantActions.appContextChanged({ appId: 'my-app' }))

      expect(result.currentAppId).toBe('my-app')
      expect(result.selectedAgentId).toBe('app-agent')
    })

    it('should fall back to the first agent when navigating to an app without a matching agent', () => {
      const state: ChatAssistantState = {
        ...initialState,
        agents: [otherAgent, appAgent],
        selectedAgentId: 'app-agent',
        currentAppId: 'my-app'
      }

      const result = chatAssistantReducer(state, ChatAssistantActions.appContextChanged({ appId: 'different-app' }))

      expect(result.selectedAgentId).toBe('other-agent')
    })

    it('should keep an explicitly selected agent', () => {
      const state: ChatAssistantState = {
        ...initialState,
        agents: [otherAgent, appAgent],
        selectedAgentId: 'other-agent',
        agentSelectionMade: true
      }

      const result = chatAssistantReducer(state, ChatAssistantActions.appContextChanged({ appId: 'my-app' }))

      expect(result.currentAppId).toBe('my-app')
      expect(result.selectedAgentId).toBe('other-agent')
    })
  })

  describe('agentSelected action', () => {
    it('should update selectedAgentId when agentSelected is dispatched', () => {
      const action = ChatAssistantActions.agentSelected({
        agentId: 'test-agent-id'
      })

      const result = chatAssistantReducer(initialState, action)

      expect(result).toEqual({
        ...initialState,
        selectedAgentId: 'test-agent-id',
        agentSelectionMade: true
      })
    })
  })

  describe('awaitAssistantResponseTimedOut action', () => {
    it('should reset awaitingAssistantResponse to false', () => {
      const stateAwaitingResponse: ChatAssistantState = {
        ...initialState,
        awaitingAssistantResponse: true
      }

      const action = ChatAssistantActions.awaitAssistantResponseTimedOut()

      const result = chatAssistantReducer(stateAwaitingResponse, action)

      expect(result.awaitingAssistantResponse).toBe(false)
    })
  })
})
