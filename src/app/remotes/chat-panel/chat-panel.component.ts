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

// Must match the width transition in chat-assistant.component.scss, so expand and fullscreen feel the same.
const SIZE_TRANSITION_MS = 300
const SIZE_TRANSITION_EASING = 'cubic-bezier(0.2, 0, 0, 1)'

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
      if (size.fullscreen === this.fullscreen) {
        this.fitHeightToViewport()
        return
      }
      this.applySizeChange(size.fullscreen)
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

  // Animates the host between its flow place and the fullscreen rectangle with the Web Animations API.
  // Entering grows from the panel's own right edge. Leaving keeps the host fixed on its final place until the
  // animation ends, so it does not jump when it returns to the flow. The shell applies the flow layout before the
  // message is sent, so the flow place can be measured right away.
  // The content width is animated with the same keyframes, so the chat is resized with the host instead of being
  // cropped while the host shrinks.
  private applySizeChange(fullscreen: boolean): void {
    const host = this.hostRef.nativeElement
    const from = host.getBoundingClientRect()
    this.fullscreen = fullscreen
    if (fullscreen) {
      this.fitHeightToViewport()
      this.animateHost(host, from, host.getBoundingClientRect())
      return
    }
    this.returnToFlow(host, from)
  }

  private returnToFlow(host: HTMLElement, from: DOMRect): void {
    this.fitHeightToViewport()
    const to = host.getBoundingClientRect()
    if (typeof host.animate !== 'function') {
      return
    }
    // The host paints its own surface while it shrinks, so the shell behind does not show through.
    Object.assign(host.style, {
      position: 'fixed',
      top: `${to.top}px`,
      left: `${to.left}px`,
      width: `${to.width}px`,
      height: `${to.height}px`,
      zIndex: '1000',
      background: 'var(--p-content-background, #ffffff)'
    })
    this.animateHost(host, from, to)
  }

  private animateHost(host: HTMLElement, from: DOMRect, to: DOMRect): void {
    if (typeof host.animate !== 'function') {
      return
    }
    const options: KeyframeAnimationOptions = { duration: SIZE_TRANSITION_MS, easing: SIZE_TRANSITION_EASING }
    host
      .querySelector<HTMLElement>('.chat-panel-content')
      ?.animate?.([{ width: `${from.width}px` }, { width: `${to.width}px` }], options)
    const animation = host.animate([this.frameOf(from), this.frameOf(to)], options)
    animation.onfinish = () => {
      // A newer fullscreen change may have started meanwhile; only the latest leave may return the host to the flow.
      if (!this.fullscreen) {
        this.clearFullscreenLayout(host)
        this.fitHeightToViewport()
      }
    }
  }

  private frameOf(rect: DOMRect): Keyframe {
    return { left: `${rect.left}px`, top: `${rect.top}px`, width: `${rect.width}px`, height: `${rect.height}px` }
  }

  // Both are measured because the shell lays them out and this remote cannot know their heights.
  // The host leaves the header flow before measuring, otherwise the header still reserves the panel's height.
  // The host paints its own surface for the whole fullscreen cycle, so the shell never shows through while the
  // fullscreen class is already removed and the size change is still on its way.
  private applyFullscreenLayout(host: HTMLElement): void {
    Object.assign(host.style, {
      position: 'fixed',
      top: '0',
      left: '0',
      width: '100vw',
      zIndex: '1000',
      background: 'var(--p-content-background, #ffffff)'
    })
    const headerBottom = document.getElementById('ocx_header')?.getBoundingClientRect().bottom ?? 0
    const footerTop =
      document.querySelector('.onecx-viewport-wrapper > footer')?.getBoundingClientRect().top ?? window.innerHeight
    Object.assign(host.style, {
      top: `${headerBottom}px`,
      height: `${Math.max(0, footerTop - headerBottom)}px`
    })
  }

  private clearFullscreenLayout(host: HTMLElement): void {
    Object.assign(host.style, { position: '', top: '', left: '', width: '', zIndex: '', background: '' })
  }

  ocxInitRemoteComponent(config: RemoteComponentConfig): void {
    this.remoteComponentConfig.next(config)
    this.permissions = config.permissions
    this.chatInternal.overwriteBaseURL(config.baseUrl)
    void this.voiceConfig.init(config.baseUrl)
  }
}
