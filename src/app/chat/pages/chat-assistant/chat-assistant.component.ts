import { AsyncPipe } from '@angular/common'
import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  DestroyRef,
  EventEmitter,
  HostListener,
  Input,
  OnChanges,
  Output,
  SimpleChanges,
  inject
} from '@angular/core'
import { takeUntilDestroyed } from '@angular/core/rxjs-interop'
import { FormsModule, ReactiveFormsModule } from '@angular/forms'
import { Store } from '@ngrx/store'
import { TranslateModule } from '@ngx-translate/core'
import { Observable } from 'rxjs'

import { ButtonModule } from 'primeng/button'
import { DatePickerModule } from 'primeng/datepicker'
import { DrawerModule } from 'primeng/drawer'
import { TooltipModule } from 'primeng/tooltip'
import { SelectModule } from 'primeng/select'

import { NotificationService } from '@onecx/angular-integration-interface'

import { ChatComponent } from 'src/app/shared/components/chat/chat.component'
import { Chat, ChatType } from 'src/app/shared/generated'
import { ChatPanelVisibilityTopic } from 'src/app/shared/topics/chat-panel-visibility.topic'
import { VoiceConfigService } from 'src/app/shared/services/voice-config.service'
import { ChatPanelSizeTopic } from 'src/app/shared/topics/chat-panel-size.topic'
import { ChatHeaderComponent } from 'src/app/chat/shared/components/chat-header/chat-header.component'
import { ChatListScreenComponent } from 'src/app/chat/shared/components/chat-list-screen/chat-list-screen.component'
import {
  ChatSettingsComponent,
  ChatSettingsFormValue
} from 'src/app/chat/shared/components/chat-settings/chat-settings.component'
import { ChatAssistantActions } from './chat-assistant.actions'
import { selectChatAssistantViewModel } from './chat-assistant.selectors'
import { ChatAssistantViewModel } from './chat-assistant.viewmodel'

@Component({
  selector: 'app-chat-assistant',
  imports: [
    AsyncPipe,
    FormsModule,
    ReactiveFormsModule,
    ButtonModule,
    DatePickerModule,
    DrawerModule,
    TranslateModule,
    ChatComponent,
    TooltipModule,
    SelectModule,
    ChatHeaderComponent,
    ChatListScreenComponent,
    ChatSettingsComponent
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './chat-assistant.component.html',
  styleUrls: ['./chat-assistant.component.scss']
})
export class ChatAssistantComponent implements OnChanges {
  private readonly store = inject(Store)
  private readonly notificationService = inject(NotificationService)
  private readonly cdr = inject(ChangeDetectorRef)

  readonly voiceAiEnabled = inject(VoiceConfigService).voiceAiEnabled
  viewModel$: Observable<ChatAssistantViewModel>
  private readonly destroyRef = inject(DestroyRef)
  protected readonly ChatType = ChatType
  private readonly visibilityTopic = new ChatPanelVisibilityTopic()
  private readonly sizeTopic = new ChatPanelSizeTopic()
  _sidebarVisible = false
  expanded = false
  fullscreen = false
  // Set only while the expand width transition runs; fullscreen changes never set it.
  resizing = false

  @Input()
  set sidebarVisible(val: boolean) {
    if (val) {
      this.store.dispatch(ChatAssistantActions.chatPanelOpened())
    }
    this._sidebarVisible = val
  }

  @Output() sidebarVisibleChange = new EventEmitter<boolean>()

  constructor() {
    this.viewModel$ = this.store.select(selectChatAssistantViewModel)
    this.notificationService.notificationTopic.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((notification) => {
      this.store.dispatch(ChatAssistantActions.notificationReceived({ notification }))
    })
    this.visibilityTopic.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((visible) => {
      if (visible !== this._sidebarVisible) {
        if (visible) {
          this.sidebarVisible = true
        } else {
          this.closeSidebar()
        }
        this.cdr.markForCheck()
      }
    })
    this.destroyRef.onDestroy(() => this.visibilityTopic.destroy())
  }

  sendMessage(message: string) {
    this.store.dispatch(
      ChatAssistantActions.messageSent({
        message
      })
    )
  }

  agentSelected(agentId: string) {
    this.store.dispatch(ChatAssistantActions.agentSelected({ agentId }))
  }

  chatSelected(chat: Chat) {
    this.store.dispatch(
      ChatAssistantActions.chatSelected({
        chat
      })
    )
  }

  deleteChat(chat: Chat) {
    this.store.dispatch(
      ChatAssistantActions.deleteChatClicked({
        chat
      })
    )
  }

  ngOnChanges(changes: SimpleChanges) {
    if (changes['sidebarVisible']) {
      this.sidebarVisibleChange.emit(changes['sidebarVisible'].currentValue)
    }
  }

  // NEW METHODS ONECX COMPANION
  selectChatMode(event: { mode: ChatType | 'close'; chatName?: string }) {
    if (event.mode === 'close') {
      this.closeSidebar()
      return
    }

    this.store.dispatch(
      ChatAssistantActions.newChatClicked({
        mode: event.mode,
        topic: event.chatName
      })
    )
  }

  goBack() {
    this.store.dispatch(ChatAssistantActions.backButtonClicked())
  }

  closeSidebar() {
    this._sidebarVisible = false
    this.expanded = false
    this.fullscreen = false
    this.sidebarVisibleChange.emit(false)
    this.store.dispatch(ChatAssistantActions.chatPanelClosed())
    this.visibilityTopic.publish(false).catch((err) => console.error(err))
    this.publishSize()
  }

  toggleExpanded() {
    this.expanded = !this.expanded
    this.resizing = true
    this.publishSize()
  }

  onContentTransitionEnd(event: TransitionEvent) {
    if (event.propertyName === 'width') {
      this.resizing = false
    }
  }

  toggleFullscreen() {
    this.fullscreen = !this.fullscreen
    // Leaving fullscreen: apply the normal layout before the panel host measures its flow place.
    if (!this.fullscreen) {
      this.cdr.detectChanges()
    }
    this.publishSize()
  }

  private publishSize() {
    this.sizeTopic.publish({ expanded: this.expanded, fullscreen: this.fullscreen }).catch((err) => console.error(err))
  }

  @HostListener('document:keydown.escape')
  onEscape() {
    // Escape leaves fullscreen first; a second press closes the panel.
    if (this.fullscreen) {
      this.toggleFullscreen()
    } else if (this._sidebarVisible) {
      this.closeSidebar()
    }
  }

  openSettings() {
    this.store.dispatch(ChatAssistantActions.settingsOpened())
  }

  closeSettings() {
    this.store.dispatch(ChatAssistantActions.settingsClosed())
  }

  onSaveSettings(formValue: ChatSettingsFormValue) {
    this.store.dispatch(
      ChatAssistantActions.saveSettingsClicked({
        chatName: formValue.chatName
      })
    )
  }

  voiceChatStarted() {
    this.store.dispatch(ChatAssistantActions.voiceChatEnabled())
  }

  voiceChatStopped() {
    this.store.dispatch(ChatAssistantActions.voiceChatDisabled())
  }

  voiceChatPreparationStarted(event: { attemptId: string }) {
    this.store.dispatch(ChatAssistantActions.voiceChatPreparationStarted(event))
  }

  voiceChatStartRequested(event: { attemptId: string; agentId: string }) {
    this.store.dispatch(ChatAssistantActions.voiceChatStartRequested(event))
  }

  voiceChatStartFailed(event: { attemptId: string; messageKey?: string }) {
    this.store.dispatch(ChatAssistantActions.voiceChatStartFailed(event))
  }

  voiceSessionEnded() {
    this.store.dispatch(ChatAssistantActions.voiceChatSessionEnded())
  }

  voiceAssistantInterrupted() {
    this.store.dispatch(ChatAssistantActions.voiceAssistantInterrupted())
  }

  voiceUserTranscriptReceived(event: { text: string; isFinal: boolean }) {
    this.store.dispatch(ChatAssistantActions.voiceUserTranscriptReceived(event))
  }

  voiceBotTranscriptReceived(event: { text: string; spoken: boolean }) {
    this.store.dispatch(ChatAssistantActions.voiceBotTranscriptReceived(event))
  }
}
