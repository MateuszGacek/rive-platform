import { Controller, Get, Post, Req, Res, Module } from '@nestjs/common'
import type { Request, Response } from 'express'
import { symmetricEncrypt, symmetricDecrypt } from 'better-auth/crypto'
import { z } from 'zod'
import { extraSchemas } from '@rive/shared/extra'
import type { Inputs, Staff } from '@rive/shared'
import { coreSchemas } from '@rive/shared/core'
import type { PoolClient } from 'pg'
import { policy, currentUser, type Action } from './access.js'
import { panel, web, authPaths, identity, auth } from './auth.js'
import { now, transaction, pool } from './db.js'
import { coreActions } from './core/index.js'
import { CoreError, requireThat } from './core/common.js'
import { operations, digest, changeDates } from './operations.js'
import { exportSite } from './publication.js'

const schemas = { ...coreSchemas, ...extraSchemas }
const reads = new Set<Action>([
  'eventPages',
  'catalog',
  'calendar',
  'marketingSummary',
  'reprice',
  'guestReprice',
  'clock',
  'me',
  'availability',
  'spaAvailability',
  'booking',
  'dashboard',
  'report',
  'rooms',
  'shifts',
  'staff',
  'services',
  'cms',
  'inbox',
  'audit',
  'privacyCases',
  'guestBooking',
])
const handlers = { ...coreActions, ...operations, reschedule: changeDates }
const forbidden = 'Brak dostępu do tej operacji.'
const limits = new Map<string, { count: number; until: number }>()
function rateLimit(request: Request, action: Action) {
  const login = action === 'login' || action === 'verify'
  const key = request.socket.remoteAddress + ':' + (login ? 'login' : reads.has(action) ? 'read' : 'write')
  const entry = limits.get(key)
  const window = entry && entry.until > Date.now() ? entry : { count: 0, until: Date.now() + 60000 }
  limits.set(key, window)
  requireThat(
    ++window.count <= (login ? 40 : reads.has(action) ? 600 : 150),
    'RATE',
    'Zbyt wiele prób. Poczekaj chwilę.',
    429,
  )
}
async function audit(client: Pick<PoolClient, 'query'>, actor: string, action: string, result: string) {
  await client.query('insert into audit_log(actor,action,result) values($1,$2,$3)', [actor, action, result])
}
async function session(req: Request, res: Response, action: keyof typeof authPaths, input: unknown) {
  const result = await identity(authPaths[action], input, req.headers.cookie ?? '')
  requireThat(result.ok, 'AUTH', 'Sprawdź dane logowania lub aktualny kod.', 401)
  if (action === 'login') {
    const data = await result.json()
    requireThat(data.twoFactorRedirect === true, 'MFA', 'Konto wymaga konfiguracji drugiego składnika.', 403)
  }
  const cookies = result.headers.getSetCookie()
  if (action === 'verify') {
    const cookie = cookies.map((item) => item.split(';')[0]).join('; ')
    await currentUser(cookie)
  }
  res.setHeader('Set-Cookie', cookies)
  await audit(pool, 'session', action, 'ok')
  res.status(200).json({ ok: true })
}
async function execute(
  client: PoolClient,
  action: Exclude<keyof typeof handlers, 'expire'>,
  input: Inputs[Action],
  user: Staff | undefined,
  requestId: string,
) {
  const actor = user?.id ?? 'guest'
  const ctx = { actor, now: now(), user }
  if (user) {
    const employee = await client.query('select 1 from staff where id=$1 and role=$2 and active for share', [
      actor,
      user.role,
    ])
    requireThat(employee.rowCount, 'ACCESS', forbidden, 403)
  }
  if (user?.role === 'housekeeping' && action === 'roomStatus')
    requireThat(!('blockedUntil' in input), 'ACCESS', forbidden, 403)
  if (action === 'payment' && 'method' in input)
    requireThat(input.method !== 'voucher', 'METHOD', 'Użyj funkcji realizacji vouchera.', 400)
  if (action === 'charge' && 'category' in input)
    requireThat(input.category !== 'event', 'TICKETS', 'Wybierz wydarzenie i liczbę miejsc.', 400)
  // Zod selected the matching input schema before dispatch. The combined map keeps handlers individually typed.
  const invoke = () => handlers[action](client, input as never, ctx)
  if (reads.has(action)) return invoke()
  requireThat(z.uuid().safeParse(requestId).success, 'KEY', 'Brak identyfikatora operacji.', 400)
  const hash = digest(JSON.stringify([action, input]))
  await client.query('select pg_advisory_xact_lock(hashtextextended($1, 0))', [actor + requestId])
  const prior = (
    await client.query('select digest,response from commands where actor=$1 and key=$2', [actor, requestId])
  ).rows[0]
  if (prior) {
    requireThat(prior.digest === hash, 'KEY_REUSED', 'Powtórne żądanie zawiera inne dane.')
    if (!user && action !== 'guestReserve' && action !== 'subscribe')
      return invokeGuestReplay(client, action, input, ctx)
    const result = JSON.parse(await symmetricDecrypt({ key: auth.options.secret!, data: prior.response }))
    if (action === 'guestReserve')
      result.booking = await operations.guestBooking(
        client,
        { id: result.booking.id, token: result.token },
        ctx,
      )
    return result
  }
  const result = await invoke()
  const encrypted = await symmetricEncrypt({ key: auth.options.secret!, data: JSON.stringify(result) })
  await client.query('insert into commands(actor,key,digest,response) values ($1,$2,$3,$4::jsonb)', [
    actor,
    requestId,
    hash,
    JSON.stringify(encrypted),
  ])
  await audit(client, actor, action, 'ok')
  return result
}
function invokeGuestReplay(
  client: PoolClient,
  action: Exclude<keyof typeof handlers, 'expire'>,
  input: Inputs[Action],
  ctx: { actor: string; now: Date },
) {
  if (action === 'guestCancel' || action === 'guestPayment' || action === 'guestReschedule')
    return operations.guestBooking(client, input as Inputs['guestBooking'], ctx)
  return { ok: true }
}
@Controller('api')
class ApiController {
  @Get('health')
  async health() {
    await pool.query('select 1')
    return { status: 'ok' }
  }
  @Get('openapi.json')
  openapi() {
    const paths = Object.fromEntries(
      (Object.keys(policy) as Action[]).map((name) => [
        '/api/' + name,
        {
          post: {
            operationId: name,
            'x-roles': policy[name],
            parameters:
              reads.has(name) || policy[name] === 'session'
                ? []
                : [
                    {
                      in: 'header',
                      name: 'Idempotency-Key',
                      required: true,
                      schema: { type: 'string', format: 'uuid' },
                    },
                  ],
            requestBody: {
              required: true,
              content: { 'application/json': { schema: z.toJSONSchema(schemas[name]) } },
            },
            responses: {
              200: { description: 'Result according to @rive/shared Outputs.' },
              400: { description: 'Invalid input' },
              403: { description: 'Access denied' },
              409: { description: 'State conflict' },
            },
          },
        },
      ]),
    )
    return { openapi: '3.1.0', info: { title: 'rivé local', version: '1.0.0' }, paths }
  }
  @Post(':action')
  async handle(@Req() req: Request, @Res() res: Response) {
    const action = req.params.action as Action
    let actor = 'anonymous'
    if (!Object.hasOwn(policy, action)) return res.status(404).json({ message: 'Nieznana operacja.' })
    try {
      const access = policy[action]
      requireThat(
        req.headers.origin === panel || (access === 'guest' && req.headers.origin === web),
        'ORIGIN',
        forbidden,
        403,
      )
      rateLimit(req, action)
      requireThat(req.is('application/json'), 'TYPE', 'Wymagany JSON.', 415)
      const parsed = schemas[action].safeParse(req.body)
      requireThat(parsed.success, 'INPUT', 'Sprawdź wymagane pola i format danych.', 400)
      if (access === 'session') return await session(req, res, action as keyof typeof authPaths, parsed.data)
      const user = access === 'guest' ? undefined : await currentUser(req.headers.cookie ?? '')
      if (user) {
        actor = user.id
        requireThat(Array.isArray(access) && access.includes(user.role), 'ACCESS', forbidden, 403)
      }
      const result = await transaction((client) =>
        execute(
          client,
          action as Exclude<keyof typeof handlers, 'expire'>,
          parsed.data,
          user,
          req.get('Idempotency-Key') ?? '',
        ),
      )
      if (action === 'publish' || action === 'publishEvent') await exportSite()
      return res.status(200).json(result)
    } catch (error) {
      const dbCode = (error as { code?: string }).code
      const conflict = dbCode && ['23505', '23514', '23P01', '55P03', '40P01'].includes(dbCode)
      const issue =
        error instanceof CoreError
          ? error
          : conflict
            ? new CoreError(409, 'CONFLICT', 'Konflikt danych. Sprawdź dostępność i zapisane operacje.')
            : new CoreError(503, 'OFFLINE', 'Operacja niedostępna. Sprawdź stan przed ponowieniem.')
      if (issue.status === 503)
        console.error('Operation failure', action, dbCode?.slice(0, 20) ?? 'unavailable')
      await audit(pool, actor, action, issue.code).catch(() => {})
      return res.status(issue.status).json({ message: issue.message, code: issue.code })
    }
  }
}
@Module({ controllers: [ApiController] })
export class ApiModule {}
