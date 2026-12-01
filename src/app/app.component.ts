import { Component } from '@angular/core'
import { AngularAcceleratorModule } from '@onecx/angular-accelerator'
import { StandaloneShellModule } from '@onecx/angular-standalone-shell'

@Component({
  selector: 'app-root',
  templateUrl: './app.component.html',
  imports: [AngularAcceleratorModule, StandaloneShellModule]
})
export class AppComponent {}
