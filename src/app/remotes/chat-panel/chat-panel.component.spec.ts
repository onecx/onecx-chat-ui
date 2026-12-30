import { ComponentFixture, TestBed } from '@angular/core/testing'
import { provideHttpClient } from '@angular/common/http'
import { provideHttpClientTesting } from '@angular/common/http/testing'
import { provideMockStore } from '@ngrx/store/testing'
import { ReplaySubject, BehaviorSubject } from 'rxjs'

import { UserService } from '@onecx/angular-integration-interface'
import { SlotService } from '@onecx/angular-remote-components'
import { provideTranslateTestingService } from '@onecx/angular-testing'
import { REMOTE_COMPONENT_CONFIG, RemoteComponentConfig } from '@onecx/angular-utils'

import { ChatInternalService } from 'src/app/shared/services/chat-internal.service'
import { VoiceConfigService } from 'src/app/shared/services/voice-config.service'
import { ChatPanelSizeTopic } from 'src/app/shared/topics/chat-panel-size.topic'
import { initialState } from 'src/app/chat/pages/chat-assistant/chat-assistant.reducers'
import { OneCXChatPanelComponent, slotInitializer } from './chat-panel.component'

describe('OneCXChatPanelComponent', () => {
  let component: OneCXChatPanelComponent
  let fixture: ComponentFixture<OneCXChatPanelComponent>
  let rcConfig: ReplaySubject<RemoteComponentConfig>

  const defaultConfig: RemoteComponentConfig = {
    productName: 'chatProduct',
    appId: 'chatApp',
    baseUrl: 'https://api.example.com',
    permissions: ['CHAT#VIEW', 'CHAT#EDIT']
  }

  beforeEach(async () => {
    rcConfig = new ReplaySubject<RemoteComponentConfig>(1)

    await TestBed.configureTestingModule({
      imports: [OneCXChatPanelComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideMockStore({
          initialState: { chat: { assistant: initialState } }
        }),
        provideTranslateTestingService({
          de: require('src/assets/i18n/de.json'),
          en: require('src/assets/i18n/en.json')
        }),
        { provide: REMOTE_COMPONENT_CONFIG, useValue: rcConfig },
        { provide: ChatInternalService, useValue: { overwriteBaseURL: jest.fn() } },
        { provide: UserService, useValue: { lang$: new BehaviorSubject<string>('en') } }
      ]
    }).compileComponents()
  })

  function setUp() {
    fixture = TestBed.createComponent(OneCXChatPanelComponent)
    component = fixture.componentInstance
    fixture.detectChanges()
  }

  describe('creation', () => {
    it('should create the component', () => {
      setUp()
      expect(component).toBeTruthy()
    })

    it('should render the inline chat assistant', () => {
      setUp()

      expect(fixture.nativeElement.querySelector('app-chat-assistant .chat-panel')).not.toBeNull()
    })

    it('should render the panel collapsed until it is opened', () => {
      setUp()

      expect(fixture.nativeElement.querySelector('.chat-panel-open')).toBeNull()
    })

    it('should constrain overflow at the remote component host', () => {
      setUp()

      const hostStyles = fixture.nativeElement.style

      expect(hostStyles.display).toBe('block')
      expect(hostStyles.flex).toBe('0 0 auto')
      expect(hostStyles.overflow).toBe('hidden')
      expect(hostStyles.minHeight).toBe('0')
    })
  })

  describe('height', () => {
    afterEach(() => {
      jest.restoreAllMocks()
      document.body.innerHTML = ''
    })

    it('should fill viewport below the top edge of the host', () => {
      setUp()
      jest.spyOn(fixture.nativeElement, 'getBoundingClientRect').mockReturnValue({ top: 64 } as DOMRect)
      Object.defineProperty(window, 'innerHeight', { value: 800, configurable: true })

      window.dispatchEvent(new Event('resize'))

      expect(fixture.nativeElement.style.height).toBe('736px')
    })

    it('should cover the shell body between header and footer in fullscreen', async () => {
      document.body.innerHTML =
        '<div class="onecx-viewport-wrapper"><header id="ocx_header"></header><footer></footer></div>'
      jest
        .spyOn(document.getElementById('ocx_header')!, 'getBoundingClientRect')
        .mockReturnValue({ bottom: 60 } as DOMRect)
      jest
        .spyOn(document.querySelector('.onecx-viewport-wrapper > footer')!, 'getBoundingClientRect')
        .mockReturnValue({ top: 700 } as DOMRect)
      setUp()

      await new ChatPanelSizeTopic().publish({ expanded: false, fullscreen: true })
      await fixture.whenStable()

      const hostStyles = fixture.nativeElement.style
      expect(hostStyles.position).toBe('fixed')
      expect(hostStyles.top).toBe('60px')
      expect(hostStyles.height).toBe('640px')
    })

    it('should measure the header without the fullscreen panel in its flow', async () => {
      document.body.innerHTML =
        '<div class="onecx-viewport-wrapper"><header id="ocx_header"></header><footer></footer></div>'
      setUp()
      const host = fixture.nativeElement as HTMLElement
      // The header only shrinks once the panel is no longer in its flow.
      jest
        .spyOn(document.getElementById('ocx_header')!, 'getBoundingClientRect')
        .mockImplementation(() => ({ bottom: host.style.position === 'fixed' ? 56 : 582 }) as DOMRect)
      jest
        .spyOn(document.querySelector('.onecx-viewport-wrapper > footer')!, 'getBoundingClientRect')
        .mockReturnValue({ top: 720 } as DOMRect)

      await new ChatPanelSizeTopic().publish({ expanded: true, fullscreen: true })
      await fixture.whenStable()

      expect(host.style.top).toBe('56px')
      expect(host.style.height).toBe('664px')
    })

    it('should restore the viewport-fitted layout when fullscreen is left', async () => {
      setUp()
      await new ChatPanelSizeTopic().publish({ expanded: false, fullscreen: true })
      await fixture.whenStable()

      await new ChatPanelSizeTopic().publish({ expanded: false, fullscreen: false })
      await fixture.whenStable()

      expect(fixture.nativeElement.style.position).toBe('')
    })
  })

  describe('fullscreen animation', () => {
    // Drives the same path as the topic subscription, without depending on asynchronous message delivery.
    const setFullscreen = (fullscreen: boolean) =>
      (component as unknown as { applySizeChange(value: boolean): void }).applySizeChange(fullscreen)
    type Finish = { onfinish: (() => void) | null }
    let animations: Finish[]
    let host: HTMLElement

    beforeEach(() => {
      document.body.innerHTML =
        '<div class="onecx-viewport-wrapper"><header id="ocx_header"></header><footer></footer></div>'
      setUp()
      host = fixture.nativeElement
      animations = []
      Object.defineProperty(host, 'animate', {
        configurable: true,
        value: jest.fn(() => {
          const animation: Finish = { onfinish: null }
          animations.push(animation)
          return animation
        })
      })
    })

    afterEach(() => {
      jest.restoreAllMocks()
      document.body.innerHTML = ''
    })

    it('should animate the host between its flow place and the fullscreen rectangle', () => {
      setFullscreen(true)

      expect((host as unknown as { animate: jest.Mock }).animate).toHaveBeenCalledWith(
        [expect.objectContaining({ top: '0px' }), expect.objectContaining({ top: '0px' })],
        { duration: 300, easing: 'cubic-bezier(0.2, 0, 0, 1)' }
      )
    })

    it('should resize the chat content together with the host', () => {
      let content = host.querySelector<HTMLElement>('.chat-panel-content')
      if (!content) {
        content = document.createElement('div')
        content.className = 'chat-panel-content'
        host.appendChild(content)
      }
      const contentAnimate = jest.fn(() => ({ onfinish: null }))
      Object.defineProperty(content, 'animate', { configurable: true, value: contentAnimate })

      setFullscreen(true)

      expect(contentAnimate).toHaveBeenCalledWith(
        [{ width: expect.stringMatching(/px$/) }, { width: expect.stringMatching(/px$/) }],
        { duration: 300, easing: 'cubic-bezier(0.2, 0, 0, 1)' }
      )
    })

    it('should keep the host fixed while leaving fullscreen', () => {
      setFullscreen(true)
      setFullscreen(false)

      expect(host.style.position).toBe('fixed')
    })

    it('should release the host to the flow when the leave animation ends', () => {
      setFullscreen(true)
      setFullscreen(false)

      animations[1].onfinish?.()

      expect(host.style.position).toBe('')
      expect(host.style.background).toBe('')
    })

    it('should not release the host when fullscreen was entered again during the leave animation', () => {
      setFullscreen(true)
      setFullscreen(false)
      setFullscreen(true)

      animations[1].onfinish?.()

      expect(host.style.position).toBe('fixed')
      expect(animations).toHaveLength(3)
    })
  })

  describe('ocxInitRemoteComponent', () => {
    it('should emit config on remoteComponentConfig subject', () => {
      setUp()
      const nextSpy = jest.spyOn(rcConfig, 'next')

      component.ocxInitRemoteComponent(defaultConfig)

      expect(nextSpy).toHaveBeenCalledWith(defaultConfig)
    })

    it('should read the voice settings from the base URL of the remote component', () => {
      setUp()
      const init = jest.spyOn(TestBed.inject(VoiceConfigService), 'init').mockResolvedValue()

      component.ocxInitRemoteComponent(defaultConfig)

      expect(init).toHaveBeenCalledWith('https://api.example.com')
    })
  })

  describe('ocxRemoteComponentConfig @Input setter', () => {
    it('should delegate to ocxInitRemoteComponent when input is set', () => {
      setUp()
      const spy = jest.spyOn(component, 'ocxInitRemoteComponent')

      component.ocxRemoteComponentConfig = defaultConfig

      expect(spy).toHaveBeenCalledWith(defaultConfig)
    })
  })

  describe('slotInitializer', () => {
    it('should call slotService.init() when returned function is invoked', () => {
      const mockSlotService: Partial<SlotService> = { init: jest.fn() }

      const initializer = slotInitializer(mockSlotService as SlotService)
      initializer()

      expect(mockSlotService.init).toHaveBeenCalled()
    })
  })
})
