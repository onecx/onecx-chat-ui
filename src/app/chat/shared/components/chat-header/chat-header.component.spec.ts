import { ComponentFixture, TestBed } from '@angular/core/testing'
import { TranslateService } from '@ngx-translate/core'
import { firstValueFrom } from 'rxjs/internal/firstValueFrom'

import { provideTranslateTestingService } from '@onecx/angular-testing'

import { ChatHeaderComponent } from './chat-header.component'

describe('ChatHeaderComponent', () => {
  let component: ChatHeaderComponent
  let fixture: ComponentFixture<ChatHeaderComponent>

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ChatHeaderComponent],
      providers: [
        provideTranslateTestingService({
          de: require('src/assets/i18n/de.json'),
          en: require('src/assets/i18n/en.json')
        })
      ]
    }).compileComponents()

    const translate = TestBed.inject(TranslateService)
    translate.setFallbackLang('en')
    await firstValueFrom(translate.use('en'))

    fixture = TestBed.createComponent(ChatHeaderComponent)
    component = fixture.componentInstance
    fixture.detectChanges()
  })

  it('should create', () => {
    expect(component).toBeTruthy()
  })

  it('should display the title', async () => {
    component.title = 'Test Title'
    fixture.componentRef.setInput('title', 'Test Title')
    fixture.detectChanges()
    await fixture.whenStable()

    const titleEl = fixture.nativeElement.querySelector('.chat-title')
    expect(titleEl?.textContent?.trim()).toContain('Test Title')
  })

  it('should emit closed event when close button is clicked', () => {
    component.showClose = true
    fixture.detectChanges()
    jest.spyOn(component.closed, 'emit')

    fixture.nativeElement.querySelector('#chat_header_close_button button')?.click()
    fixture.detectChanges()

    expect(component.closed.emit).toHaveBeenCalled()
  })

  it('should emit backClicked event when back button is clicked', async () => {
    fixture.componentRef.setInput('showBack', true)
    fixture.componentRef.setInput('showClose', false)
    await fixture.whenStable()
    fixture.detectChanges()
    jest.spyOn(component.backClicked, 'emit')

    fixture.nativeElement.querySelector('#chat_header_back_button button')?.click()
    fixture.detectChanges()

    expect(component.backClicked.emit).toHaveBeenCalled()
  })

  it('should not show settings button by default (showSettings=false)', () => {
    const compiled = fixture.nativeElement as HTMLElement
    expect(compiled.querySelector('#chat_header_settings_button')).toBeFalsy()
  })

  it('should emit settingsClicked event when settings button is clicked', async () => {
    fixture.componentRef.setInput('showSettings', true)
    fixture.componentRef.setInput('showClose', false)
    await fixture.whenStable()
    fixture.detectChanges()
    jest.spyOn(component.settingsClicked, 'emit')

    fixture.nativeElement.querySelector('#chat_header_settings_button button')?.click()
    fixture.detectChanges()

    expect(component.settingsClicked.emit).toHaveBeenCalled()
  })

  it('should render a custom back button aria label when provided', () => {
    fixture.componentRef.setInput('showBack', true)
    fixture.componentRef.setInput('showClose', false)
    fixture.componentRef.setInput('backLabelKey', 'CHAT.HEADER.BACK_TO_CHAT')
    fixture.detectChanges()

    const button = fixture.nativeElement.querySelector('#chat_header_back_button button')

    expect(button?.getAttribute('aria-label')).toBe('Go to Chat')
  })

  describe('expand and fullscreen controls', () => {
    const expandButton = () => fixture.nativeElement.querySelector('#chat_header_expand_button button')
    const fullscreenButton = () => fixture.nativeElement.querySelector('#chat_header_fullscreen_button button')

    it('should not show expand and fullscreen buttons by default', () => {
      expect(expandButton()).toBeFalsy()
      expect(fullscreenButton()).toBeFalsy()
    })

    it('should show expand and fullscreen labels when the panel is at its normal size', () => {
      fixture.componentRef.setInput('showExpand', true)
      fixture.detectChanges()

      expect(expandButton().getAttribute('aria-label')).toBe('Expand Chat Assistant')
      expect(fullscreenButton().getAttribute('aria-label')).toBe('Fullscreen Chat Assistant')
    })

    it('should hide expand and show the exit icon while fullscreen', () => {
      fixture.componentRef.setInput('showExpand', true)
      fixture.componentRef.setInput('expanded', true)
      fixture.componentRef.setInput('fullscreen', true)
      fixture.detectChanges()

      expect(expandButton()).toBeFalsy()
      expect(fullscreenButton().getAttribute('aria-label')).toBe('Exit fullscreen')
      expect(fixture.nativeElement.querySelector('#chat_header_fullscreen_button .pi-window-minimize')).toBeTruthy()
    })

    it('should show restore label and expand icon while expanded but not fullscreen', () => {
      fixture.componentRef.setInput('showExpand', true)
      fixture.componentRef.setInput('expanded', true)
      fixture.detectChanges()

      expect(expandButton().getAttribute('aria-label')).toBe('Restore Chat Assistant size')
      expect(fixture.nativeElement.querySelector('#chat_header_expand_button .pi-window-minimize')).toBeTruthy()
    })

    it('should emit expandClicked and fullscreenClicked when the buttons are clicked', () => {
      fixture.componentRef.setInput('showExpand', true)
      fixture.detectChanges()
      jest.spyOn(component.expandClicked, 'emit')
      jest.spyOn(component.fullscreenClicked, 'emit')

      expandButton().click()
      fullscreenButton().click()

      expect(component.expandClicked.emit).toHaveBeenCalled()
      expect(component.fullscreenClicked.emit).toHaveBeenCalled()
    })
  })
})
