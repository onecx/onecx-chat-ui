import { provideHttpClient, withInterceptorsFromDi } from '@angular/common/http'
import { DoBootstrap, Injector, isDevMode, NgModule, provideAppInitializer, inject } from '@angular/core'
import { BrowserAnimationsModule } from '@angular/platform-browser/animations'
import { Router, RouterModule, Routes } from '@angular/router'
import { Actions, EffectsModule, EffectSources, EffectsRunner } from '@ngrx/effects'
import { StoreRouterConnectingModule } from '@ngrx/router-store'
import { StoreModule } from '@ngrx/store'
import { StoreDevtoolsModule } from '@ngrx/store-devtools'
import { provideMissingTranslationHandler, provideTranslateLoader, provideTranslateService } from '@ngx-translate/core'

import { AngularAuthModule } from '@onecx/angular-auth'
import { AngularAcceleratorModule } from '@onecx/angular-accelerator'
import { createAppEntrypoint, initializeRouter } from '@onecx/angular-webcomponents'
import { APP_CONFIG, AppStateService, ConfigurationService } from '@onecx/angular-integration-interface'
import {
  MultiLanguageMissingTranslationHandler,
  OnecxTranslateLoader,
  provideTranslationPathFromMeta
} from '@onecx/angular-utils'
import { provideThemeConfig } from '@onecx/angular-utils/theme/primeng'

import { Configuration } from 'src/app/shared/generated'
import { AppEntrypointComponent } from './app-entrypoint.component'
import { metaReducers, reducers } from './app.reducers'
import { apiConfigProvider } from './shared/utils/apiConfigProvider.utils'
import { environment } from 'src/environments/environment'
import { VoiceConfigService, voiceConfigInitializer } from './shared/services/voice-config.service'

const routes: Routes = [
  {
    path: '',
    loadChildren: () => import('./chat/chat.module').then((mod) => mod.ChatModule)
  }
]

// Workaround for the following issue:
// https://github.com/ngrx/platform/issues/3700
const effectProvidersForWorkaround = [EffectsRunner, EffectSources, Actions]
effectProvidersForWorkaround.forEach((p) => (p.ɵprov.providedIn = null))

@NgModule({
  declarations: [],
  imports: [
    AngularAcceleratorModule,
    AppEntrypointComponent,
    BrowserAnimationsModule,
    RouterModule.forRoot(routes),
    AngularAuthModule,
    StoreModule.forRoot(reducers, { metaReducers }),
    EffectsModule.forRoot(effectProvidersForWorkaround),
    StoreRouterConnectingModule.forRoot(),
    StoreDevtoolsModule.instrument({
      maxAge: 25, // Retains last 25 states
      logOnly: !isDevMode(), // Restrict extension to log-only mode
      autoPause: true, // Pauses recording actions and state changes when the extension window is not open
      trace: false, //  If set to true, will include stack trace for every dispatched action, so you can see it in trace tab jumping directly to that part of code
      traceLimit: 75 // maximum stack trace frames to be stored (in case trace option was provided as true)
    })
  ],
  exports: [],
  providers: [
    { provide: APP_CONFIG, useValue: environment },
    {
      provide: Configuration,
      useFactory: apiConfigProvider,
      deps: [ConfigurationService, AppStateService]
    },
    provideAppInitializer(() => {
      const initializerFn = initializeRouter(inject(Router), inject(AppStateService))
      return initializerFn()
    }),
    provideAppInitializer(() => voiceConfigInitializer(inject(AppStateService), inject(VoiceConfigService))()),
    provideTranslationPathFromMeta(import.meta.url, 'assets/i18n/'),
    provideTranslateService({
      fallbackLang: 'en',
      loader: provideTranslateLoader(OnecxTranslateLoader),
      missingTranslationHandler: provideMissingTranslationHandler(MultiLanguageMissingTranslationHandler)
    }),
    provideThemeConfig(),
    provideHttpClient(withInterceptorsFromDi())
  ]
})
export class OneCXChatModule implements DoBootstrap {
  private readonly injector = inject(Injector)

  ngDoBootstrap(): void {
    createAppEntrypoint(AppEntrypointComponent, 'ocx-chat-component', this.injector)
  }
}
