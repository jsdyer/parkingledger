import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {compare,download,municipal} from '../web/vancouver-model.mjs'

const load=file=>JSON.parse(readFileSync(new URL('../web/'+file+'.json',import.meta.url)))
const data=load('vancouver-2026-12-24')
const index=data.leaders['2025'][0], block=data.blocks[index]
const details=load('vancouver-2026-12-24/'+block[2])[index]

test('Partial editions use common months and matching codes',()=>{
  const view=compare(details,data.periods,'2026','2025')
  assert.deepEqual(view.totals,[13227,13293])
  assert.equal(view.limit,9)
  assert.deepEqual(view.offences[0].slice(1),[7378,7674])
  assert.throws(()=>compare(details,data.periods,'2026','2025',10))
  const march=compare(details,data.periods,'2026','2025',3)
  assert.equal(march.offences.reduce((acc,r)=>acc+r[1],0),1548)
  const csv=download(data.codes,block,['2026','2025'],view.byCode,view.limit)
  assert.doesNotMatch(csv,/"2025","10"/)
})
test('December stops before the next January and absence is explicit',()=>{
  const url=municipal('parking-tickets-2020-2025','RICHARDS ST',800,'2025',12,12)
  assert.match(new URL(url).searchParams.get('where'),/entrydate<date'2026-01-01'/)
  assert.deepEqual(compare({},data.periods,'2024','2025').totals,[0,0])
})
