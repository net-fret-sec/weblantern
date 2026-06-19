import type { ToolId, ToolModule } from '../shared/types'
import { accessibleNameExplorerTool } from './accessible-name-explorer/index'
import { contrastInspectorTool } from './contrast-inspector/index'
import { focusPathTool } from './focus-path/index'
import { pageOutlineTool } from './page-outline/index'
import { typographyTool } from './typography/index'
import { visualSimTool } from './visual-sim/index'

export const tools = {
  'focus-path': focusPathTool,
  'contrast-inspector': contrastInspectorTool,
  'page-outline': pageOutlineTool,
  'accessible-name-explorer': accessibleNameExplorerTool,
  typography: typographyTool,
  'visual-sim': visualSimTool,
} satisfies Record<ToolId, ToolModule>
