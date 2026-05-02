import type { ToolId, ToolModule } from '../shared/types'
import { contrastInspectorTool } from './contrast-inspector/index'
import { focusPathTool } from './focus-path/index'
import { typographyTool } from './typography/index'
import { visualSimTool } from './visual-sim/index'

export const tools = {
  'focus-path': focusPathTool,
  'contrast-inspector': contrastInspectorTool,
  typography: typographyTool,
  'visual-sim': visualSimTool,
} satisfies Record<ToolId, ToolModule>
