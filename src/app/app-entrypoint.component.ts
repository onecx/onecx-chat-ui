import { Component, OnInit, inject } from '@angular/core'
import { RouterModule } from '@angular/router'
import { TranslateService } from '@ngx-translate/core'
import { merge, mergeMap } from 'rxjs'

import { PrimeNG } from 'primeng/config'

@Component({
  selector: 'app-root',
  templateUrl: './app-entrypoint.component.html',
  imports: [RouterModule]
})
export class AppEntrypointComponent implements OnInit {
  private readonly translateService = inject(TranslateService)
  private readonly config = inject(PrimeNG)

  ngOnInit(): void {
    merge(
      this.translateService.onLangChange,
      this.translateService.onTranslationChange,
      this.translateService.onFallbackLangChange
    )
      .pipe(mergeMap(() => this.translateService.get('primeng')))
      .subscribe((res) => this.config.setTranslation(res))
  }
}
