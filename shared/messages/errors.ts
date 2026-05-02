export type RuntimeErrorCode =
  | 'INVALID_MESSAGE'
  | 'UNKNOWN_COMMAND'
  | 'NO_ACTIVE_TAB'
  | 'BLOCKED_URL'
  | 'CAPTURE_FAILED'

export interface RuntimeErrorMessage {
  type: 'RUNTIME_ERROR'
  code: RuntimeErrorCode
  message: string
}
