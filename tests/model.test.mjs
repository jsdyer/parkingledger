import {test} from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {indexLedger,key,projection,shortcuts,breakdown,breakdownCsv,prices,difference,csvData,sum} from '../web/model.mjs'

const load = name => JSON.parse(fs.readFileSync(new URL('../web/'+name,import.meta.url)))
const source = load('data/ledger.json')
const config = load('config.json')
const {records,categories} = indexLedger(source)
const id = '207|PARK MACHINE-REQD FEE NOT PAID'
const series = projection(records,id)
const year = y => series.find(r => r.year === y).result

test('all annual ticket counts, hours and set fines reconcile', () => {
  assert.equal(sum(records.map(r => r.all.count)),source.count)
  for (const y of records) {
    assert.equal(y.all.total,sum(Object.entries(y.all.fines).map(([f,n]) => +f*n)))
    assert.equal(y.all.count,sum(y.all.monthly))
    assert.equal(y.all.hours[24],y.unknownHour)
  }
  assert.equal(records.find(r => r.year===2025).all.total,164705020)
})
test('keeps the same offence at different fine amounts and distinguishes missing years', () => {
  assert.equal(year(2008),null)
  assert.equal(year(2023).count,366917)
  assert.deepEqual(year(2024).fines,{30:220662,50:108634})
  assert.equal(year(2025).count,270929)
  assert.equal(difference(year(2023).count,year(2025).count),'26.2% fewer')
  assert.equal(difference(null,1),'No comparison')
  assert.deepEqual(breakdown(null,year(2024),'fine'),[['$30',null,220662],['$50',null,108634]])
  assert.equal(breakdown(year(2023),year(2024),'hour').length,25)
  assert.equal(breakdown(year(2023),year(2024),'month').length,12)
  const csv = csvData(series,id)
  assert.match(csv,/"2008","1","207","PARK MACHINE-REQD FEE NOT PAID","","","no match/)
  assert.equal(csv.trim().split('\r\n').length,1+series.length*12)
})
test('changing presets never restricts all public offence pairs', () => {
  const current = shortcuts(categories,config)
  const extra = categories.find(c=>!current.some(s=>s.id===key(c)))
  const custom = {shortcuts:[...config.shortcuts,[extra.code,extra.label,'My example']]}
  assert.equal(shortcuts(categories,custom).at(-1).id,key(extra))
  for (const [code,label] of config.labels) assert(categories.some(c=>key(c)===key({code,label})))
})
test('invalid distributions and duplicate categories are rejected', () => {
  const data = structuredClone(source)
  const first = data.years[0].groups[0]
  data.years[0].groups.push(first)
  assert.throws(()=>indexLedger(data))
  data.years[0].groups.pop()
  first.hours[0]++
  assert.throws(()=>indexLedger(data))
})

test('monthly fine filters retain genuine zeroes, unmatched years and CSV context', () => {
  assert.deepEqual(prices(year(2023),year(2024)),['30','50'])
  const data = breakdown(year(2023),year(2024),'month','50')
  assert.deepEqual(data[7],['Aug',0,23579])
  assert.deepEqual(breakdown(null,year(2024),'month','30')[6],['Jul',null,26065])
  assert.match(breakdownCsv(data,id,'month','50',2023,2024), /"50","Aug","0","23579"/)
  for (const {all} of records) {
    for (const amount of prices(null,all)) {
      const rows = breakdown(null,all,'month',amount)
      assert.equal(sum(rows.map(row => row[2])), all.fines[amount])
    }
  }
})
