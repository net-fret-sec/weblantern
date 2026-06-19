import type { AnalysisResult, ToolExportEnvelope, ToolId } from '../../shared/types'
import type { FocusEventRecordedEvent } from '../../shared/messages'

async function getActivePage(): Promise<{ url: string; title: string }> {
  try {
    const tabs = await browser.tabs.query({ active: true, currentWindow: true })
    const tab = tabs[0]
    return {
      url: tab?.url ?? '',
      title: tab?.title ?? '',
    }
  } catch {
    return { url: '', title: '' }
  }
}

function triggerDownload(filename: string, json: string): void {
  const blob = new Blob([json], { type: 'application/json' })
  const objectUrl = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = objectUrl
  anchor.download = filename
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  URL.revokeObjectURL(objectUrl)
}

function dateSlug(): string {
  return new Date().toISOString().slice(0, 10)
}

// Supprime les previews base64 (images) des résultats pour garder un export lisible.
function stripPreviews(results: AnalysisResult[]): AnalysisResult[] {
  return results.map((result) => {
    const { preview: _preview, analysisPreview: _analysis, maskedAnalysisPreview: _masked, ...rest } = result
    return rest
  })
}

export async function downloadContrastExport(results: AnalysisResult[]): Promise<void> {
  const page = await getActivePage()
  const envelope: ToolExportEnvelope<AnalysisResult[]> = {
    schemaVersion: '1',
    tool: 'contrast-inspector',
    createdAt: new Date().toISOString(),
    page,
    results: stripPreviews(results),
  }
  triggerDownload(
    `weblantern-contrast-${dateSlug()}.json`,
    JSON.stringify(envelope, null, 2),
  )
}

export async function downloadTypographyExport(results: AnalysisResult[]): Promise<void> {
  const page = await getActivePage()
  const envelope: ToolExportEnvelope<AnalysisResult[]> = {
    schemaVersion: '1',
    tool: 'typography',
    createdAt: new Date().toISOString(),
    page,
    results,
  }
  triggerDownload(
    `weblantern-typography-${dateSlug()}.json`,
    JSON.stringify(envelope, null, 2),
  )
}

export async function downloadFocusPathExport(
  events: FocusEventRecordedEvent[],
): Promise<void> {
  const page = await getActivePage()

  type FocusExportRecord = Omit<FocusEventRecordedEvent, 'type'>

  const records: FocusExportRecord[] = events.map(({ type: _type, ...rest }) => rest)
  const envelope: ToolExportEnvelope<FocusExportRecord[]> = {
    schemaVersion: '1',
    tool: 'focus-path',
    createdAt: new Date().toISOString(),
    page,
    results: records,
  }
  triggerDownload(
    `weblantern-focus-path-${dateSlug()}.json`,
    JSON.stringify(envelope, null, 2),
  )
}
