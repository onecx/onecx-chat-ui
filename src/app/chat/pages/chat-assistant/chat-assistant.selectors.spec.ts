import { ChatMessage } from 'src/app/shared/components/chat/chat.viewmodel'
import { ChatType, MessageStatus, MessageType } from 'src/app/shared/generated'
import * as fromSelectors from './chat-assistant.selectors'
import { CHAT_AGENTS, ChatAssistantState, DEFAULT_AGENT_ID } from './chat-assistant.state'
import { ChatAssistantViewModel } from './chat-assistant.viewmodel'

describe('ChatAssistant Selectors', () => {
  const mockChats = [
    { id: '1', topic: 'Test Chat 1', type: ChatType.AiChat },
    { id: '2', topic: 'Test Chat 2', type: ChatType.HumanDirectChat }
  ]

  const mockMessages = [
    {
      id: 'msg1',
      text: 'Hello AI',
      userName: 'User1',
      type: MessageType.Human,
      creationDate: '2023-01-01T10:00:00Z'
    },
    {
      id: 'msg2',
      text: 'Hello Human',
      userName: 'AI Assistant',
      type: MessageType.Assistant,
      creationDate: '2023-01-01T10:01:00Z'
    }
  ]

  const mockCurrentChat = {
    id: 'current-chat',
    topic: 'Current Chat',
    type: ChatType.AiChat
  }

  const baseMockState: ChatAssistantState = {
    chatInitialized: false,
    user: undefined,
    chats: [],
    currentChat: undefined,
    currentMessages: undefined,
    selectedChatMode: ChatType.AiChat,
    searchQuery: '',
    totalAvailableChats: 0,
    settingsOpen: false,
    loadedChatPages: 0,
    loadedSearchQuery: undefined,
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

  describe('chatAssistantSelectors', () => {
    it('should exist and be defined', () => {
      expect(fromSelectors.chatAssistantSelectors).toBeDefined()
    })

    it('should have child selectors created from chatFeature', () => {
      expect(fromSelectors.chatAssistantSelectors.selectUser).toBeDefined()
      expect(fromSelectors.chatAssistantSelectors.selectChats).toBeDefined()
      expect(fromSelectors.chatAssistantSelectors.selectCurrentChat).toBeDefined()
      expect(fromSelectors.chatAssistantSelectors.selectCurrentMessages).toBeDefined()
      expect(fromSelectors.chatAssistantSelectors.selectSelectedChatMode).toBeDefined()
      expect(fromSelectors.chatAssistantSelectors.selectIsLoading).toBeDefined()
    })
  })

  describe('selectHasMore', () => {
    it('should be true when fewer chats are loaded than available', () => {
      const result = fromSelectors.selectHasMore.projector(mockChats, 42)

      expect(result).toBe(true)
    })

    it('should be false when all chats are already loaded', () => {
      const result = fromSelectors.selectHasMore.projector(mockChats, 2)

      expect(result).toBe(false)
    })

    it('should be false when no chats have been loaded yet and total is zero', () => {
      const result = fromSelectors.selectHasMore.projector([], 0)

      expect(result).toBe(false)
    })

    it('should be false when totalAvailableChats is undefined', () => {
      const result = fromSelectors.selectHasMore.projector(mockChats, undefined)

      expect(result).toBe(false)
    })
  })

  describe('selectChatAssistantViewModel', () => {
    it('should use currentChat.topic as chatTitleKey when topic is set', () => {
      const result = fromSelectors.selectChatAssistantViewModel.projector(
        mockChats,
        mockCurrentChat,
        mockMessages,
        baseMockState,
        fromSelectors.selectChatTopic.projector(mockCurrentChat, baseMockState)
      )

      const expected: ChatAssistantViewModel = {
        chats: mockChats,
        currentChat: mockCurrentChat,
        currentMessages: [
          {
            id: 'msg1',
            text: 'Hello AI',
            userNameKey: 'CHAT.PARTICIPANT.HUMAN',
            creationDate: new Date('2023-01-01T10:00:00Z'),
            type: MessageType.Human
          },
          {
            id: 'msg2',
            text: 'Hello Human',
            userNameKey: 'CHAT.PARTICIPANT.ASSISTANT',
            creationDate: new Date('2023-01-01T10:01:00Z'),
            type: MessageType.Assistant
          }
        ] as ChatMessage[],
        chatTitleKey: 'Current Chat',
        selectedChatMode: ChatType.AiChat,
        settingsOpen: false,
        agents: CHAT_AGENTS,
        selectedAgentId: DEFAULT_AGENT_ID,
        showAgentSelector: true,
        voiceChatEnabled: false,
        voiceChatStartPending: false,
        voiceChatStartError: undefined,
        sendMessageDisabled: false
      }

      expect(result).toEqual(expected)
    })

    it('should select the chat assistant view model with direct chat mode', () => {
      const mockState = {
        ...baseMockState,
        selectedChatMode: ChatType.HumanDirectChat
      }

      const result = fromSelectors.selectChatAssistantViewModel.projector(
        mockChats,
        undefined,
        mockMessages,
        mockState,
        fromSelectors.selectChatTopic.projector(undefined, mockState)
      )

      expect(result.chatTitleKey).toBe('CHAT.TITLE.DIRECT')
    })

    it('should select the chat assistant view model with group chat mode', () => {
      const mockState = {
        ...baseMockState,
        selectedChatMode: ChatType.HumanGroupChat
      }

      const result = fromSelectors.selectChatAssistantViewModel.projector(
        mockChats,
        undefined,
        mockMessages,
        mockState,
        fromSelectors.selectChatTopic.projector(undefined, mockState)
      )

      expect(result.chatTitleKey).toBe('CHAT.TITLE.GROUP')
    })

    it('should expose the voice startup error in the view model', () => {
      const failedState = { ...baseMockState, voiceChatStartError: 'VOICE.START_CLEANUP_FAILED' }
      const result = fromSelectors.selectChatAssistantViewModel.projector(
        mockChats,
        mockCurrentChat,
        mockMessages,
        failedState,
        fromSelectors.selectChatTopic.projector(mockCurrentChat, failedState)
      )

      expect(result.voiceChatStartError).toBe('VOICE.START_CLEANUP_FAILED')
    })

    it('should disable typed input and hide agent selection while voice is preparing', () => {
      const pendingState = { ...baseMockState, voiceChatStartPending: true }
      const result = fromSelectors.selectChatAssistantViewModel.projector(
        mockChats,
        mockCurrentChat,
        mockMessages,
        pendingState,
        fromSelectors.selectChatTopic.projector(mockCurrentChat, pendingState)
      )

      expect(result.sendMessageDisabled).toBe(true)
      expect(result.showAgentSelector).toBe(false)
    })

    it('should use default title key for unknown chat mode', () => {
      const mockState = {
        ...baseMockState,
        selectedChatMode: null
      }

      const result = fromSelectors.selectChatAssistantViewModel.projector(
        mockChats,
        undefined,
        mockMessages,
        mockState,
        fromSelectors.selectChatTopic.projector(undefined, mockState)
      )

      expect(result.chatTitleKey).toBe('CHAT.TITLE.DEFAULT')
    })

    it('should use default title key for unknown currentChat.type when topic is empty', () => {
      const unknownTypeChat = { id: 'unknown', topic: '', type: 'SOME_UNKNOWN_TYPE' as any }

      const result = fromSelectors.selectChatAssistantViewModel.projector(
        mockChats,
        unknownTypeChat,
        mockMessages,
        baseMockState,
        fromSelectors.selectChatTopic.projector(unknownTypeChat, baseMockState)
      )

      expect(result.chatTitleKey).toBe('CHAT.TITLE.DEFAULT')
    })

    it('should select selectedChatMode', () => {
      const result = fromSelectors.selectChatAssistantViewModel.projector(
        mockChats,
        undefined,
        mockMessages,
        baseMockState,
        fromSelectors.selectChatTopic.projector(undefined, baseMockState)
      )

      expect(result.selectedChatMode).toEqual(ChatType.AiChat)
    })

    it('should handle undefined currentMessages', () => {
      const result = fromSelectors.selectChatAssistantViewModel.projector(
        mockChats,
        mockCurrentChat,
        undefined,
        baseMockState,
        fromSelectors.selectChatTopic.projector(mockCurrentChat, baseMockState)
      )

      expect(result.currentMessages).toBeUndefined()
    })

    it('should handle empty currentMessages array', () => {
      const result = fromSelectors.selectChatAssistantViewModel.projector(
        mockChats,
        mockCurrentChat,
        [],
        baseMockState,
        fromSelectors.selectChatTopic.projector(mockCurrentChat, baseMockState)
      )

      expect(result.currentMessages).toEqual([])
    })

    it('should handle messages with missing optional fields', () => {
      const messagesWithMissingFields = [
        {
          type: MessageType.Human
        },
        {
          id: 'msg2',
          text: 'Complete message',
          userName: 'User',
          type: MessageType.Assistant,
          creationDate: '2023-01-01T10:00:00Z'
        }
      ]

      const result = fromSelectors.selectChatAssistantViewModel.projector(
        mockChats,
        mockCurrentChat,
        messagesWithMissingFields,
        baseMockState,
        fromSelectors.selectChatTopic.projector(mockCurrentChat, baseMockState)
      )

      expect(result.currentMessages).toHaveLength(2)

      expect(result.currentMessages?.[0]).toEqual({
        id: '',
        text: '',
        userNameKey: 'CHAT.PARTICIPANT.HUMAN',
        creationDate: expect.any(Date),
        type: MessageType.Human
      })

      expect(isNaN(result.currentMessages?.[0].creationDate.getTime() ?? 0)).toBe(true)

      expect(result.currentMessages?.[1]).toEqual({
        id: 'msg2',
        text: 'Complete message',
        userNameKey: 'CHAT.PARTICIPANT.ASSISTANT',
        creationDate: new Date('2023-01-01T10:00:00Z'),
        type: MessageType.Assistant
      })
    })

    it('should sort messages by creation date', () => {
      const unsortedMessages = [
        {
          id: 'msg3',
          text: 'Third message',
          type: MessageType.Human,
          creationDate: '2023-01-01T10:02:00Z'
        },
        {
          id: 'msg1',
          text: 'First message',
          type: MessageType.Human,
          creationDate: '2023-01-01T10:00:00Z'
        },
        {
          id: 'msg2',
          text: 'Second message',
          type: MessageType.Assistant,
          creationDate: '2023-01-01T10:01:00Z'
        }
      ]

      const result = fromSelectors.selectChatAssistantViewModel.projector(
        mockChats,
        mockCurrentChat,
        unsortedMessages,
        baseMockState,
        fromSelectors.selectChatTopic.projector(mockCurrentChat, baseMockState)
      )

      expect(result.currentMessages?.[0].id).toBe('msg1')
      expect(result.currentMessages?.[1].id).toBe('msg2')
      expect(result.currentMessages?.[2].id).toBe('msg3')
    })

    it('should contain chats array', () => {
      const result = fromSelectors.selectChatAssistantViewModel.projector(
        mockChats,
        mockCurrentChat,
        mockMessages,
        baseMockState,
        fromSelectors.selectChatTopic.projector(mockCurrentChat, baseMockState)
      )

      expect(result.chats).toEqual(mockChats)
    })

    it('should handle null selectedChatMode', () => {
      const mockState = {
        ...baseMockState,
        selectedChatMode: null
      }

      const result = fromSelectors.selectChatAssistantViewModel.projector(
        mockChats,
        undefined,
        mockMessages,
        mockState,
        fromSelectors.selectChatTopic.projector(undefined, mockState)
      )

      expect(result.chatTitleKey).toBe('CHAT.TITLE.DEFAULT')
    })

    describe('interruption indicator', () => {
      const project = (messages: Parameters<typeof fromSelectors.selectChatAssistantViewModel.projector>[2]) =>
        fromSelectors.selectChatAssistantViewModel.projector(
          mockChats,
          mockCurrentChat,
          messages,
          baseMockState,
          fromSelectors.selectChatTopic.projector(mockCurrentChat, baseMockState)
        ).currentMessages

      it('should mark a saved reply whose status is INTERRUPTED', () => {
        const result = project([
          { id: 'm1', type: MessageType.Assistant, text: 'cut off', status: MessageStatus.Interrupted }
        ])

        expect(result?.[0].isInterrupted).toBe(true)
      })

      it('should not mark completed or typed messages', () => {
        const result = project([
          { id: 'm1', type: MessageType.Assistant, text: 'done', status: MessageStatus.Completed },
          { id: 'm2', type: MessageType.Human, text: 'typed' }
        ])

        expect(result?.map((m) => m.isInterrupted)).toEqual([undefined, undefined])
      })

      it('should keep the marker of a reply interrupted live', () => {
        const result = project([{ id: 'voice-bot-1', type: MessageType.Assistant, text: 'live', isInterrupted: true }])

        expect(result?.[0].isInterrupted).toBe(true)
      })
    })

    it('should transform message type to uppercase for userNameKey', () => {
      const messageWithLowercaseType = [
        {
          id: 'test',
          text: 'test message',
          userName: 'testUser',
          type: MessageType.Human,
          creationDate: '2023-01-01T10:00:00Z'
        }
      ]

      const result = fromSelectors.selectChatAssistantViewModel.projector(
        mockChats,
        mockCurrentChat,
        messageWithLowercaseType,
        baseMockState,
        fromSelectors.selectChatTopic.projector(mockCurrentChat, baseMockState)
      )

      expect(result.currentMessages?.[0].userNameKey).toBe('CHAT.PARTICIPANT.HUMAN')
    })

    it('should return trimmed userName when participant is found with userName (happy path)', () => {
      const chatWithParticipants = {
        ...mockCurrentChat,
        participants: [
          { type: 'USER' as any, id: 'user1', userId: 'user1', userName: '  John Doe  ' },
          { type: 'USER' as any, id: 'user2', userId: 'user2', userName: 'Jane Smith' }
        ]
      }
      const messages = [
        {
          id: 'msg1',
          text: 'message from user1',
          userId: 'user1',
          type: MessageType.Human,
          creationDate: '2023-01-01T10:00:00Z'
        },
        {
          id: 'msg2',
          text: 'message from user2',
          userId: 'user2',
          type: MessageType.Assistant,
          creationDate: '2023-01-01T10:01:00Z'
        }
      ]

      const result = fromSelectors.selectChatAssistantViewModel.projector(
        mockChats,
        chatWithParticipants,
        messages,
        baseMockState,
        fromSelectors.selectChatTopic.projector(chatWithParticipants, baseMockState)
      )

      expect(result.currentMessages?.[0].userName).toBe('John Doe')
      expect(result.currentMessages?.[1].userName).toBe('Jane Smith')
    })

    it('should set sendMessageDisabled to true when current chat is AiChat and awaitingAssistantResponse is true', () => {
      const mockState: ChatAssistantState = {
        ...baseMockState,
        awaitingAssistantResponse: true
      }

      const result = fromSelectors.selectChatAssistantViewModel.projector(
        mockChats,
        mockCurrentChat,
        mockMessages,
        mockState,
        fromSelectors.selectChatTopic.projector(mockCurrentChat, mockState)
      )

      expect(result.sendMessageDisabled).toBe(true)
    })

    it('should set sendMessageDisabled to false when current chat is AiChat and awaitingAssistantResponse is false', () => {
      const mockState: ChatAssistantState = {
        ...baseMockState,
        awaitingAssistantResponse: false
      }

      const result = fromSelectors.selectChatAssistantViewModel.projector(
        mockChats,
        mockCurrentChat,
        mockMessages,
        mockState,
        fromSelectors.selectChatTopic.projector(mockCurrentChat, mockState)
      )

      expect(result.sendMessageDisabled).toBe(false)
    })

    it('should set sendMessageDisabled to false when current chat is not AiChat even if awaitingAssistantResponse is true', () => {
      const directChat = { ...mockCurrentChat, type: ChatType.HumanDirectChat }
      const mockState: ChatAssistantState = {
        ...baseMockState,
        awaitingAssistantResponse: true
      }

      const result = fromSelectors.selectChatAssistantViewModel.projector(
        mockChats,
        directChat,
        mockMessages,
        mockState,
        fromSelectors.selectChatTopic.projector(directChat, mockState)
      )

      expect(result.sendMessageDisabled).toBe(false)
    })
  })
})
