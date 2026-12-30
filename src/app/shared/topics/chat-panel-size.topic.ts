import { Topic } from '@onecx/accelerator'

export interface ChatPanelSize {
  expanded: boolean
  fullscreen: boolean
}

// Shares the panel size mode between the assistant (which owns the controls) and the panel host (which owns the layout).
export class ChatPanelSizeTopic extends Topic<ChatPanelSize> {
  constructor() {
    super('onecx-chat-panel-size', 1)
  }
}
