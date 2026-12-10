import { DatePipe, NgTemplateOutlet } from '@angular/common'
import {
  AfterViewChecked,
  AfterViewInit,
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  DestroyRef,
  ElementRef,
  EventEmitter,
  Input,
  OnChanges,
  Output,
  SimpleChanges,
  ViewChild,
  inject
} from '@angular/core'
import { takeUntilDestroyed } from '@angular/core/rxjs-interop'
import { FormControl, FormGroup, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms'
import { TranslateModule } from '@ngx-translate/core'

import { AvatarModule } from 'primeng/avatar'
import { ButtonModule } from 'primeng/button'
import { CardModule } from 'primeng/card'
import { InputTextModule } from 'primeng/inputtext'
import { SelectModule } from 'primeng/select'
import { TextareaModule } from 'primeng/textarea'

import { AngularAcceleratorModule } from '@onecx/angular-accelerator'

import { ChatAgent } from 'src/app/chat/pages/chat-assistant/chat-assistant.state'
import { ChatMessage } from './chat.viewmodel'
import { TooltipModule } from 'primeng/tooltip'
import { MarkdownPipe } from '../../pipes/markdown.pipe'
import { FloatLabelModule } from 'primeng/floatlabel'
import { NewMessageIndicatorComponent } from '../new-message-indicator/new-message-indicator.component'
import { VoiceComponent } from '../voice/voice.component'
import { ChatScrollService } from '../../services/chat-scroll.service'
import { ConnectionInterruption, voiceCaptureSupported } from '../../services/voice.service'

@Component({
  selector: 'app-chat',
  imports: [
    AngularAcceleratorModule,
    AvatarModule,
    ButtonModule,
    CardModule,
    DatePipe,
    InputTextModule,
    FloatLabelModule,
    SelectModule,
    ReactiveFormsModule,
    FormsModule,
    TextareaModule,
    TranslateModule,
    TooltipModule,
    MarkdownPipe,
    NgTemplateOutlet,
    NewMessageIndicatorComponent,
    VoiceComponent
  ],
  providers: [ChatScrollService],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './chat.component.html',
  styleUrls: ['./chat.component.scss', './chat-input.scss', './chat-message-content.scss', './chat-streaming.scss']
})
export class ChatComponent implements AfterViewInit, AfterViewChecked, OnChanges {
  private readonly chatScrollService = inject(ChatScrollService)
  private readonly changeDetectorRef = inject(ChangeDetectorRef)
  private readonly destroyRef = inject(DestroyRef)

  @Input()
  chatId: string | undefined

  @Input()
  chatMessages: ChatMessage[] = []

  @Input()
  sendMessageDisabled = false

  @Input()
  agents: ChatAgent[] = []

  @Input()
  selectedAgentId: string | undefined

  get selectedAgent(): ChatAgent | undefined {
    return this.agents.find((agent) => agent.id === this.selectedAgentId)
  }

  @Input()
  showAgentSelector = false

  @Input()
  voiceChatEnabled = false

  @Input()
  isAiChat = false

  @Input()
  voiceChatStartPending = false

  @Input()
  voiceChatStartError: string | undefined

  @Input()
  voiceAiEnabled = false

  /** Voice is only offered when this browser can capture and stream the microphone. */
  voiceCaptureSupported = voiceCaptureSupported()

  @Output()
  sendMessage = new EventEmitter<string>()

  @Output()
  retrySendMessage = new EventEmitter<string>()

  @Output()
  agentSelected = new EventEmitter<string>()

  @Output()
  voiceChatStarted = new EventEmitter<void>()

  @Output()
  voiceChatStopped = new EventEmitter<void>()

  @Output()
  voiceSessionEnded = new EventEmitter<void>()

  @Output()
  voiceAssistantInterrupted = new EventEmitter<void>()

  @Output()
  voiceConnectionInterrupted = new EventEmitter<ConnectionInterruption>()

  @Output()
  voiceSessionResumed = new EventEmitter<void>()

  @Output()
  voiceChatPreparationStarted = new EventEmitter<{ attemptId: string }>()

  @Output()
  voiceChatStartRequested = new EventEmitter<{ attemptId: string; agentId: string }>()

  @Output()
  voiceChatStartFailed = new EventEmitter<{ attemptId: string; messageKey?: string }>()

  @Output()
  userTranscript = new EventEmitter<{ text: string; isFinal: boolean }>()

  @Output()
  botTranscript = new EventEmitter<{ text: string; spoken: boolean }>()

  @ViewChild('scrollContainer') private readonly scrollContainer: ElementRef | undefined

  public formGroup: FormGroup
  public isAtBottom = true
  public unreadCount = 0
  private scrollAfterRender: ScrollBehavior | null = null

  constructor() {
    this.formGroup = new FormGroup({
      message: new FormControl(null, [Validators.minLength(1), Validators.maxLength(255), Validators.required])
    })

    this.chatScrollService.isAtBottom$.pipe(takeUntilDestroyed()).subscribe((isAtBottom) => {
      this.isAtBottom = isAtBottom
      if (isAtBottom) {
        this.unreadCount = 0
      }
      this.changeDetectorRef.markForCheck()
    })
  }

  ngOnChanges(changes: SimpleChanges): void {
    const chatIdChange = changes['chatId']
    if (chatIdChange && chatIdChange.previousValue !== chatIdChange.currentValue) {
      this.unreadCount = 0
      this.scrollAfterRender = 'auto'
      return
    }

    const messagesChange = changes['chatMessages']
    if (!messagesChange) return

    if (messagesChange.firstChange) {
      this.scrollAfterRender = 'auto'
      return
    }

    const previousMessages = messagesChange.previousValue as ChatMessage[]
    const currentMessages = messagesChange.currentValue as ChatMessage[]
    const addedMessageCount = Math.max(currentMessages.length - previousMessages.length, 0)
    if (addedMessageCount === 0) return

    if (previousMessages.length === 0) {
      this.scrollAfterRender = 'auto'
    } else if (this.isAtBottom) {
      this.scrollAfterRender = 'smooth'
    } else {
      this.unreadCount += addedMessageCount
      this.changeDetectorRef.markForCheck()
    }
  }

  ngAfterViewInit(): void {
    if (this.scrollContainer) {
      this.chatScrollService.init(this.scrollContainer.nativeElement)
      this.keepScrolledToBottomOnResize(this.scrollContainer.nativeElement)
    }
  }

  /**
   * Keeps the latest message visible while the container or its content changes size
   * (e.g. layout settling after opening a chat or streamed message text).
   */
  private keepScrolledToBottomOnResize(container: HTMLElement): void {
    if (typeof ResizeObserver === 'undefined') return

    const resizeObserver = new ResizeObserver(() => {
      if (this.isAtBottom) {
        this.chatScrollService.scrollToBottom('auto')
      }
    })
    resizeObserver.observe(container)
    if (container.firstElementChild) {
      resizeObserver.observe(container.firstElementChild)
    }
    this.destroyRef.onDestroy(() => resizeObserver.disconnect())
  }

  ngAfterViewChecked(): void {
    const scrollBehavior = this.scrollAfterRender
    if (!scrollBehavior) return

    this.scrollAfterRender = null
    this.scrollToLatest(scrollBehavior)
  }

  get agentsForDropdown() {
    return this.agents.map((a) => ({
      id: a.id,
      labelKey: a.labelKey
    }))
  }

  sendButtonClicked() {
    if (this.sendMessageDisabled) return
    if (!this.formGroup.value['message'] || this.formGroup.value['message'] === '') return
    this.sendMessage.emit(this.formGroup.value['message'])
    this.formGroup.reset()
  }

  retrySending(msg: ChatMessage) {
    this.retrySendMessage.emit(msg.text)
  }

  onVoiceChatStarted() {
    this.voiceChatStarted.emit()
  }

  onVoiceChatStopped() {
    this.voiceChatStopped.emit()
  }

  onVoiceChatPreparationStarted(event: { attemptId: string }) {
    this.voiceChatPreparationStarted.emit(event)
  }

  onVoiceChatStartRequested(event: { attemptId: string; agentId: string }) {
    this.voiceChatStartRequested.emit(event)
  }

  onVoiceChatStartFailed(event: { attemptId: string; messageKey?: string }) {
    this.voiceChatStartFailed.emit(event)
  }

  onVoiceSessionEnded() {
    this.voiceSessionEnded.emit()
  }

  onVoiceAssistantInterrupted() {
    this.voiceAssistantInterrupted.emit()
  }

  scrollToLatest(behavior: ScrollBehavior = 'smooth'): void {
    this.unreadCount = 0
    this.chatScrollService.scrollToBottom(behavior)
    this.chatScrollService.resetToBottom()
    this.changeDetectorRef.markForCheck()
  }

  isAgentTranslationKey(labelKey: string): boolean {
    return !!labelKey?.startsWith('CHAT.')
  }
}
