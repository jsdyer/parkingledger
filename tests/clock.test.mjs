import {test} from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {indexLedger,key,sum} from '../web/model.mjs'
import {challenge, clockCsv, initialClock, hours, profile, sourceWindow, span} from '../web/clock-model.mjs'

const load = name => JSON.parse(fs.readFileSync(new URL('../web/'+name,import.meta.url)))
const source = load('data/ledger.json')
const config = load('config.json').clock
const {records} = indexLedger(source)
const toronto = records.find(r=>r.year===2025)

test('The 2025 noon and late hour match the publisher ZIP, including all wordings',()=>{
  const {counts,rank,first,second} = profile(toronto,12,23)
  assert.equal(counts[12],157398)
  assert.equal(counts[23],17209)
  assert.equal(rank(12),1)
  assert.equal(rank(23),24)
  assert.equal(sum(counts),2050753)
  assert.equal(toronto.unknownHour,422)
  assert.equal(key(first),'5|PARK-SIGNED HWY-PROHIBIT DY/TM')
  assert.equal(first.hours[12],28450)
  assert.equal(second.hours[23],5932)
  assert.equal(span(23),'11 pm – 12 am')
  assert.equal(span(0),'12 am – 1 am')
  assert.equal(sourceWindow(0),'0000–0059')
  assert.equal(sourceWindow(12),'1200–1259')
})

test('The most frequent offence changes at 4 pm and drilldown keeps the exact city wording',()=>{
  const {first,second} = profile(toronto,15,16)
  assert.equal(key(first),'207|PARK MACHINE-REQD FEE NOT PAID')
  assert.equal(key(second),'403|STOP-SIGNED HIGHWAY-RUSH HOUR')
  assert.equal(first.hours[15],20631)
  assert.equal(second.hours[16],27457)
  const data = clockCsv(toronto,16,15).trim().split('\r\n')
  assert.match(data[0],/"tickets_1600","tickets_1500_comparison"/)
  assert.equal(data[1],'"2025","403","STOP-SIGNED HIGHWAY-RUSH HOUR","27457","15551"')
})

test('Every ranked hour reconciles to its full annual file, removing only invalid times',()=>{
  for (const record of records) {
    for (const h of hours) {
      const b = (h+1)%24
      const {counts,groups} = profile(record,h,b)
      assert.equal(sum(counts),record.rows-record.unknownHour)
      assert.equal(sum(groups.map(g=>g.hours[h])),counts[h])
      assert.equal(sum(groups.map(g=>g.hours[b])),counts[b])
      assert(groups.every((g,i)=>!i || groups[i-1].hours[h]>=g.hours[h]))
    }
  }
  const invalid = structuredClone(source)
  const first = invalid.years[0].groups[0]
  first.hours[1] += first.hours[0]+1
  first.hours[0] = -1
  assert.throws(()=>indexLedger(invalid), /Unbalanced offence total/)
})

test('Shared hours allow midnight, recover malformed values and support changing defaults',()=>{
  const state = params => initialClock(records,new URLSearchParams(params),config)
  assert.deepEqual(state('clock=2025&hour=00&vs=03'),{record:toronto,a:0,b:3})
  assert.deepEqual(state('clock=2050&hour=24&vs=15.2'),state(''))
  assert.equal(state('clock=2008&hour=23&vs=0').record,records[0])
  const custom = initialClock(records,new URLSearchParams(),{opening:[3,8]})
  assert.equal(custom.a,3)
  assert.equal(custom.b,8)
})

test('Quiz uses unique, non-tied pairs and supports adding custom rounds',()=>{
  for (const record of records) {
    const rounds=challenge(record,config,[23,12],()=>.3)
    assert.equal(rounds.length,config.rounds)
    assert.deepEqual(rounds[0],[23,12])
    assert(rounds.every(([x,y]) => record.all.hours[x]!==record.all.hours[y]))
    assert.equal(new Set(rounds.map(pair=>[...pair].sort().join(','))).size,rounds.length)
  }
  const custom={rounds:12,pairs:[[0,1],[1,0],[25,3],[6,6],[3,8]]}
  assert.deepEqual(challenge(toronto,custom,null,()=>0),[[0,1],[3,8]])
})
