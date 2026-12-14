import * as T from 'three'
import { batchScene } from './batch'
import { buildCanopy } from './canopy'
import { buildCity } from './city'
import { buildDeck, opposite } from './deck'
import { transformToFuture } from './future'
import { obstacles } from './parts'
import { buildRails } from './rails'
import { buildStation } from './station'
import { yieldPage } from './startup'

async function buildRawStation() {
  obstacles.length = 0
  const raw = new T.Group()
  const opp = opposite(raw)
  await yieldPage()
  buildDeck(raw)
  buildCanopy(raw)
  await yieldPage()
  buildRails(raw)
  await yieldPage()
  await buildCity(raw)
  buildStation(raw, opp)
  return raw
}

export async function buildModels() {
  const presentRaw = await buildRawStation()
  const present = await batchScene(presentRaw)
  await yieldPage()
  const futureRaw = await buildRawStation()
  await transformToFuture(futureRaw)
  const future = await batchScene(futureRaw)
  return { present, future }
}
