import {key, formatRows} from './model.mjs'

export function time(h) {
  return (h % 12 || 12) + (h < 12 ? ' am' : ' pm')
}
export const span = h => time(h) + ' – ' + time((h + 1) % 24)
export const hours = Array.from({length:24}, (_, i) => i)

export function sourceWindow(h) {
  const start = String(h).padStart(2,'0')
  return start + '00–' + start + '59'
}

export function initialClock(records, params, config) {
  const record = records.find(r => String(r.year) === params.get('clock')) ?? records.at(-1)
  const [a,b] = ['hour','vs'].map((field,i) => {
    const v = params.get(field)
    return /^(?:[01]?\d|2[0-3])$/.test(v) ? Number(v) : config.opening[i]
  })
  return {record,a,b}
}

export function profile(record, a, b) {
  const counts = record.all.hours.slice(0,24)
  const rank = h => 1 + counts.filter(v => v > counts[h]).length
  const order = (h,k) => (x,y) => y.hours[h] - x.hours[h] || y.hours[k] - x.hours[k] ||
    key(x).localeCompare(key(y))
  const groups = [...record.groups.values()].filter(g => g.hours[a] || g.hours[b]).sort(order(a,b))
  return {counts,rank,groups,first:groups[0],second:[...groups].sort(order(b,a))[0]}
}

export function clockCsv(record,a,b,groups = profile(record,a,b).groups) {
  const col = h => 'tickets_' + String(h).padStart(2,'0') + '00'
  return formatRows([
    ['toronto_year','infraction_code','city_description',col(a),col(b) + '_comparison'],
    ...groups.map(g => [record.year,g.code,g.label,g.hours[a],g.hours[b]])
  ])
}

// Preserve a shared opening question, then draw distinct pairs without tied counts.
export function challenge(record, config, opening, random=Math.random) {
  const counts = record.all.hours
  const rounds = []
  const seen = new Set()
  function add([a,b]) {
    const id = [Math.min(a,b),Math.max(a,b)].join('/')
    if (!hours.includes(a) || !hours.includes(b) || counts[a] === counts[b] || seen.has(id)) return
    seen.add(id)
    rounds.push([a,b])
  }
  if (opening) add(opening)
  const pairs = [...config.pairs]
  while (pairs.length && rounds.length < config.rounds) {
    const [pair] = pairs.splice(Math.floor(random()*pairs.length),1)
    add(random()<.5 ? pair : [...pair].reverse())
  }
  return rounds
}
