import type { CoreInputs, CoreOutputs } from './core.js'
import type { ExtraInputs, ExtraOutputs } from './extra.js'
export { lodging, poolIds } from './lodging.js'
export type * from './extra.js'

export type * from './core.js'
export type Inputs = Omit<CoreInputs, 'expire'> & ExtraInputs
export type Outputs = CoreOutputs & ExtraOutputs
export type Variant = 'primary' | 'secondary' | 'tertiary' | 'destructive'
export type Size = 'sm' | 'md' | 'lg'
export const buttonClass = (variant: Variant = 'primary', size: Size = 'md') =>
  'rv-button rv-' + variant + ' rv-' + size
export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public code: string,
  ) {
    super(message)
  }
}
export async function api<K extends keyof Inputs>(
  action: K,
  input: Inputs[K],
  requestId: string = crypto.randomUUID(),
): Promise<Outputs[K]> {
  let response: Response
  try {
    const test = location.port === '5174' || location.port === '4322'
    response = await fetch('http://127.0.0.1:' + (test ? 3101 : 3100) + '/api/' + action, {
      method: 'POST',
      credentials: ['5173', '5174'].includes(location.port) ? 'include' : 'omit',
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': requestId },
      body: JSON.stringify(input),
      signal: AbortSignal.timeout(15000),
    })
  } catch {
    throw new ApiError('Brak połączenia. Sprawdź stan przed ponowieniem operacji.', 0, 'offline')
  }
  const result = await response.json()
  if (!response.ok)
    throw new ApiError(result.message || 'Operacja niedostępna.', response.status, result.code || 'unknown')
  return result
}
