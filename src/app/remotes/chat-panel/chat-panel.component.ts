import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  HostListener,
  inject,
  Input
} from '@angular/core'
import { takeUntilDestroyed } from '@angular/core/rxjs-interop'
import { FormsModule } from '@angular/forms'
import { TranslateModule, TranslateService } from '@ngx-translate/core'
import { TooltipModule } from 'primeng/tooltip'
import { ReplaySubject } from 'rxjs'

import { ButtonModule } from 'primeng/button'
import { RippleModule } from 'primeng/ripple'

import { AngularAuthModule } from '@onecx/angular-auth'
import { PortalMessageService, UserService } from '@onecx/angular-integration-interface'
import { AngularAcceleratorModule } from '@onecx/angular-accelerator'
import { REMOTE_COMPONENT_CONFIG, RemoteComponentConfig } from '@onecx/angular-utils'
import {
  AngularRemoteComponentsModule,
  ocxRemoteComponent,
  ocxRemoteWebcomponent,
  SLOT_SERVICE,
  SlotService
} from '@onecx/angular-remote-components'

import { ChatAssistantComponent } from 'src/app/chat/pages/chat-assistant/chat-assistant.component'
import { ChatInternalService } from 'src/app/shared/services/chat-internal.service'
import { VoiceConfigService } from 'src/app/shared/services/voice-config.service'
import { ChatsService } from 'src/app/shared/generated'
import { ChatPanelSizeTopic } from 'src/app/shared/topics/chat-panel-size.topic'

export function slotInitializer(slotService: SlotService) {
  return () => slotService.init()
}

@Component({
  selector: 'app-chat-panel',
  imports: [
    AngularAuthModule,
    AngularRemoteComponentsModule,
    ChatAssistantComponent,
    FormsModule,
    RippleModule,
    AngularAcceleratorModule,
    TranslateModule,
    ButtonModule,
    TooltipModule
  ],
  providers: [
    {
      provide: SLOT_SERVICE,
      useExisting: SlotService
    },
    PortalMessageService,
    ChatsService
  ],
  host: {
    style: 'display: block; flex: 0 0 auto; height: 100dvh; min-height: 0; overflow: hidden; align-self: stretch;'
  },
  templateUrl: './chat-panel.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class OneCXChatPanelComponent implements ocxRemoteComponent, ocxRemoteWebcomponent, AfterViewInit {
  private readonly remoteComponentConfig = inject<ReplaySubject<RemoteComponentConfig>>(REMOTE_COMPONENT_CONFIG)
  private readonly chatInternal = inject(ChatInternalService)
  private readonly userService = inject(UserService)
  private readonly translateService = inject(TranslateService)
  private readonly hostRef = inject<ElementRef<HTMLElement>>(ElementRef)

  permissions: string[] = []
  loading = true
  private readonly voiceConfig = inject(VoiceConfigService)
  private fullscreen = false
  private readonly destroyRef = inject(DestroyRef)
  private readonly sizeTopic = new ChatPanelSizeTopic()

  @Input() set ocxRemoteComponentConfig(config: RemoteComponentConfig) {
    this.ocxInitRemoteComponent(config)
  }

  constructor() {
    this.translateService.use(this.userService.lang$.getValue())
    this.sizeTopic.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((size) => {
      this.fullscreen = size.fullscreen
      this.fitHeightToViewport()
    })
    this.destroyRef.onDestroy(() => this.sizeTopic.destroy())
  }

  ngAfterViewInit(): void {
    this.fitHeightToViewport()
  }

  // Shell slots are sized by their content, so a percentage height never resolves.
  // The panel therefore takes the viewport height that remains below its own top edge.
  @HostListener('window:resize')
  fitHeightToViewport(): void {
    const host = this.hostRef.nativeElement
    if (this.fullscreen) {
      this.applyFullscreenLayout(host)
      return
    }
    this.clearFullscreenLayout(host)
    host.style.height = `${Math.max(0, window.innerHeight - host.getBoundingClientRect().top)}px`
  }

  // Fullscreen covers the shell body: it starts below the shell header and stops above the shell footer.
  // Both are measured because the shell lays them out and this remote cannot know their heights.
  // The host leaves the header flow before measuring, otherwise the header still reserves the panel's height.
  private applyFullscreenLayout(host: HTMLElement): void {
    Object.assign(host.style, { position: 'fixed', top: '0', left: '0', width: '100vw', zIndex: '1000' })
    const headerBottom = document.getElementById('ocx_header')?.getBoundingClientRect().bottom ?? 0
    const footerTop =
      document.querySelector('.onecx-viewport-wrapper > footer')?.getBoundingClientRect().top ?? window.innerHeight
    Object.assign(host.style, {
      top: `${headerBottom}px`,
      height: `${Math.max(0, footerTop - headerBottom)}px`
    })
  }

  private clearFullscreenLayout(host: HTMLElement): void {
    Object.assign(host.style, { position: '', top: '', left: '', width: '', zIndex: '' })
  }

  ocxInitRemoteComponent(config: RemoteComponentConfig): void {
    this.remoteComponentConfig.next(config)
    this.permissions = config.permissions
    this.chatInternal.overwriteBaseURL(config.baseUrl)
    void this.voiceConfig.init(config.baseUrl)
  }
}
