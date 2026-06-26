import {
  isCaptureVisibleTabResult,
  sendCommandToBackground,
} from './messages'

function loadImage(dataUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('IMAGE_LOAD_FAILED'))
    image.src = dataUrl
  })
}

export async function captureVisibleTabImage(): Promise<HTMLImageElement | null> {
  const response = await sendCommandToBackground({
    type: 'CAPTURE_VISIBLE_TAB',
  }).catch(() => null)

  if (!isCaptureVisibleTabResult(response) || !response.dataUrl) return null
  return loadImage(response.dataUrl).catch(() => null)
}
