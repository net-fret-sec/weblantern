import type { ToolId, ToolModule, ToolState } from '../shared/types'

class ToolRegistry {
  private readonly tools = new Map<ToolId, ToolModule>()

  register(tool: ToolModule): void {
    this.tools.set(tool.id, tool)
  }

  registerAll(toolset: Record<ToolId, ToolModule>): void {
    for (const tool of Object.values(toolset)) {
      this.register(tool)
    }
  }

  async start(id: ToolId): Promise<void> {
    const tool = this.tools.get(id)
    if (tool) await tool.enable()
  }

  async stop(id: ToolId): Promise<void> {
    const tool = this.tools.get(id)
    if (tool) await tool.disable()
  }

  async configure(id: ToolId, options: Record<string, unknown>): Promise<void> {
    const tool = this.tools.get(id)
    if (tool?.configure) await tool.configure(options)
  }

  async stopAll(): Promise<void> {
    await Promise.all([...this.tools.values()].map((tool) => tool.disable()))
  }

  async cleanupAll(): Promise<void> {
    await Promise.all([...this.tools.values()].map((tool) => tool.cleanup()))
  }

  getStates(): ToolState[] {
    return [...this.tools.values()].map((tool) => {
      const options = tool.getSnapshot?.()
      return {
        id: tool.id,
        active: activeIds.has(tool.id),
        ...(options ? { options } : {}),
      }
    })
  }
}

const activeIds = new Set<ToolId>()

export function setActive(id: ToolId, active: boolean): void {
  if (active) activeIds.add(id)
  else activeIds.delete(id)
}

export function isActive(id: ToolId): boolean {
  return activeIds.has(id)
}

export const registry = new ToolRegistry()
