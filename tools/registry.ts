import type { AuditTool, ToolId, ToolState } from '../shared/types'

class ToolRegistry {
  private readonly tools = new Map<ToolId, AuditTool>()

  register(tool: AuditTool): void {
    this.tools.set(tool.id as ToolId, tool)
  }

  async activate(id: ToolId): Promise<void> {
    const tool = this.tools.get(id)
    if (tool) await tool.activate()
  }

  async deactivate(id: ToolId): Promise<void> {
    const tool = this.tools.get(id)
    if (tool) await tool.deactivate()
  }

  async update(id: ToolId, options: Record<string, unknown>): Promise<void> {
    const tool = this.tools.get(id)
    if (tool?.update) await tool.update(options)
  }

  async deactivateAll(): Promise<void> {
    await Promise.all([...this.tools.values()].map((t) => t.deactivate()))
  }

  getStates(): ToolState[] {
    return [...this.tools.values()].map((t) => {
      const options = t.getState?.()
      return {
        id: t.id as ToolId,
        active: activeIds.has(t.id as ToolId),
        ...(options ? { options } : {}),
      }
    })
  }
}

// Suivi de l'état actif en dehors des outils pour éviter les dépendances circulaires
const activeIds = new Set<ToolId>()

export function setActive(id: ToolId, active: boolean): void {
  if (active) activeIds.add(id)
  else activeIds.delete(id)
}

export function isActive(id: ToolId): boolean {
  return activeIds.has(id)
}

export const registry = new ToolRegistry()
