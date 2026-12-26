import type { PoolClient } from 'pg'
import type { CatalogItem } from '@rive/shared/core'
import { type Action, type Context, lockInventory, requireThat } from './common.js'
import { postSale } from './ledger.js'

const products: Pick<CatalogItem, 'id' | 'name' | 'category'>[] = [
  { id: 'package', name: 'Pakiet SPA · 4 godziny', category: 'spa' },
  { id: 'minute', name: 'SPA · minuta', category: 'spa' },
  { id: 'coffee', name: 'Kawa', category: 'pos' },
  { id: 'tea', name: 'Herbata', category: 'pos' },
]

export async function priceContext(db: PoolClient, ctx: Context) {
  // Both settings are transaction-local, including when a pooled client is reused.
  await db.query("SELECT set_config('rive.price_actor',$1,true),set_config('rive.price_at',$2,true)", [
    ctx.actor,
    ctx.now.toISOString(),
  ])
}

export const catalog: Action<'catalog'> = async (db, _, ctx) => {
  // The price in effect at the start of the rolling window may have been
  // introduced much earlier. This internal minimum includes the current price.
  const { rows } = await db.query<Pick<CatalogItem, 'id' | 'amount' | 'version' | 'lowest'>>(
    `WITH history AS (
      SELECT *, max(version) FILTER (WHERE at <=
        (($1::timestamptz AT TIME ZONE 'Europe/Warsaw') - interval '30 days') AT TIME ZONE 'Europe/Warsaw'
      ) OVER (PARTITION BY id) AS carried FROM catalog_prices
    )
    SELECT DISTINCT ON (id) id,amount,version,min(amount) OVER (PARTITION BY id) AS lowest
    FROM history WHERE version >= coalesce(carried,1) ORDER BY id, version DESC`,
    [ctx.now],
  )
  const rooms = await db.query<{ id: string; name: string }>('SELECT id,name FROM room_types ORDER BY id')
  const stays = rooms.rows.map(({ id, name }) => ({
    id,
    name: name + ' · jednostka za noc',
    category: 'stay' as const,
  }))
  const items = [...stays, ...products].map((product) => {
    const price = rows.find((p) => p.id === product.id)
    requireThat(price, 'CATALOG', 'Nie udało się odczytać pełnego cennika.', 503)
    return { ...product, ...price }
  })
  return { items }
}

function checkVersion(current: number, version: number) {
  requireThat(current === version, 'PRICE_CHANGED', 'Cena uległa zmianie. Sprawdź aktualny cennik.')
}

export const setPrice: Action<'setPrice'> = async (db, { id, amount, version }, ctx) => {
  await lockInventory(db)
  const current = await catalog(db, {}, ctx)
  const item = current.items.find((product) => product.id === id)
  requireThat(item, 'PRODUCT', 'Nie znaleziono pozycji w cenniku.', 404)
  checkVersion(item.version, version)
  requireThat(id !== 'minute' || amount <= 10_000, 'AMOUNT', 'Sprawdź cenę minuty.', 400)
  // A one-night local-v1 deposit must still round to at least one grosz.
  requireThat(
    item.category !== 'stay' || amount >= 2,
    'AMOUNT',
    'Zaliczka musi wynosić co najmniej 1 gr.',
    400,
  )
  if (item.amount === amount) return current

  await priceContext(db, ctx)
  if (item.category === 'stay') {
    await db.query('UPDATE room_types SET nightly=$2 WHERE id=$1', [id, amount])
  } else if (id === 'minute') {
    await db.query('UPDATE spa_tariff SET minute_rate=$1', [amount])
  } else if (id === 'package') {
    await db.query('UPDATE spa_tariff SET package_price=$1', [amount])
  } else {
    await db.query('SELECT record_catalog_price($1,$2)', [id, amount])
  }
  const updated = await catalog(db, {}, ctx)
  requireThat(updated.items.find((i) => i.id === id)?.amount === amount, 'CATALOG', 'Nie zapisano ceny.', 503)
  return updated
}

export const sellProduct: Action<'sellProduct'> = async (db, input, ctx) => {
  const { productId, version, quantity, id, paid, payer, reference } = input
  await lockInventory(db)
  const item = (await catalog(db, {}, ctx)).items.find((p) => p.id === productId)
  requireThat(item?.category === 'pos', 'PRODUCT', 'Wybierz produkt gastronomiczny.', 400)
  // Replaying a completed sale keeps its original price even after a later
  // tariff change. A different sale must use the current catalog version.
  const { rows } = await db.query(
    `SELECT p.amount,s.product_id,s.version,s.quantity FROM product_sales s
     JOIN catalog_prices p ON p.id=s.product_id AND p.version=s.version WHERE s.reference=$1`,
    ['sale:' + reference],
  )
  const prior = rows[0]
  if (prior) {
    requireThat(
      prior.product_id === productId && prior.version === version && prior.quantity === quantity,
      'REFERENCE_CONFLICT',
      'Inne dane tej samej sprzedaży.',
    )
  } else checkVersion(item.version, version)

  return postSale(
    db,
    {
      id,
      paid,
      payer,
      reference,
      amount: quantity * (prior?.amount ?? item.amount),
      category: 'pos',
      label: item.name + ' × ' + quantity,
    },
    ctx,
    { productId, version, quantity },
  )
}
