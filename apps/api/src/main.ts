import 'reflect-metadata'
import { NestFactory } from '@nestjs/core'
import express from 'express'
import helmet from 'helmet'
import { ApiModule } from './api.js'
import { web, panel, origin } from './auth.js'
import { exportSite } from './publication.js'
import { closeOnSignal } from './db.js'
const app = await NestFactory.create(ApiModule, { bodyParser: false, logger: ['error', 'warn'] })
app.use(helmet({ strictTransportSecurity: false, crossOriginResourcePolicy: { policy: 'same-site' } }))
app.enableCors({
  origin: [web, panel],
  credentials: true,
  methods: ['GET', 'POST'],
  allowedHeaders: ['Content-Type', 'Idempotency-Key'],
})
app.use((_req: express.Request, res: express.Response, next: express.NextFunction) => {
  res.set('Cache-Control', 'no-store')
  next()
})
app.use(express.json({ limit: '16kb' }))
await exportSite()
await app.listen(Number(new URL(origin).port), '127.0.0.1')
console.log('API', origin)
closeOnSignal(() => app.close())
