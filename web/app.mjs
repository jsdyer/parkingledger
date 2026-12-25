import {mountClock} from './clock.mjs'
import {key,indexLedger,projection,sum,money,shortcuts,csvData,breakdown,breakdownCsv,prices,titles,difference} from './model.mjs'

const $ = id => document.getElementById(id)
const fmt = n => n == null ? '—' : n.toLocaleString('en-CA')
function el(tag, value, className) {
  const node = document.createElement(tag)
  if (value != null) node.textContent = value
  if (className) node.className = className
  return node
}
function button(title, onClick) {
  const b = el('button',title)
  b.addEventListener('click',onClick)
  return b
}
function row(...values) {
  const tr = el('tr')
  values.forEach((v,i) => {
    const cell = el(i ? 'td' : 'th')
    if (!i) cell.scope = 'row'
    cell.append(v)
    tr.append(cell)
  })
  return tr
}
function chart(series, from, to) {
  const max = Math.max(...series.map(y => y.result?.count ?? 0))
  const top = series.find(y => y.result?.count === max)
  $('peak').textContent = 'Peak · ' + fmt(max) + ' tickets in ' + top.year
  $('chart').replaceChildren()
  $('history').replaceChildren()
  for (const {year,result} of series) {
    const colour = year === from ? 'early' : year === to ? 'late' : ''
    const col = el('button',null,colour)
    col.setAttribute('aria-pressed','false')
    const shape = el('span',result ? '' : '—',result ? 'bar' : 'missing')
    if (result) shape.style.height = (100 * result.count / max) + '%'
    col.title = year + ' · ' + (result ? fmt(result.count) + ' tickets' : 'No match')
    col.setAttribute('aria-label',col.title)
    function show() {
      $('peak').textContent = col.title + (top.year === year ? ' · Peak' : '')
      for (const bar of $('chart').children) bar.setAttribute('aria-pressed',String(bar === col))
    }
    col.onclick = show
    col.onfocus = show
    col.onpointerenter = e => { if (e.pointerType === 'mouse') show() }
    col.append(shape, el('span', String(year).slice(-2),'year'))
    $('chart').append(col)
    const tr = row(String(year),fmt(result?.count), result ? money(result.total) : '—')
    if (colour) tr.classList.add(colour)
    $('history').append(tr)
  }
}
function comparison(a,b,from,to) {
  const heading = $('change')
  heading.replaceChildren()
  if (a && b) {
    heading.append(el('strong',a.count === b.count ? 'Same ticket count' : difference(a.count,b.count) + ' tickets'),
      el('span', 'in ' + to + ' compared with ' + from))
  } else {
    heading.append(el('strong','No like-for-like comparison'),
      el('span','A dash means no matching code and description in that year. Try a year with a bar below.'))
  }
  const facts = $('facts')
  const average = r => r ? '$' + (r.total / r.count).toFixed(2) : '—'
  facts.replaceChildren(
    row('Toronto',String(from),String(to)),
    row('Tickets',fmt(a?.count),fmt(b?.count)),
    row('Avg. set fine',average(a),average(b)),
    row('Total set fines',a ? money(a.total) : '—',b ? money(b.total) : '—'))
  for (const c of [...facts.firstChild.children].slice(1)) {
    const th = el('th', c.textContent)
    th.scope = 'col'
    c.replaceWith(th)
  }
}
function compareRows(unit,from,to,a,b,amount,options,showMonthly) {
  const label = el('tr')
  for (const text of [titles[unit],String(from),String(to)]) label.append(el('th',text))
  $('labels').replaceChildren(label)
  const data = breakdown(a,b,unit,amount)
  const scale = Math.max(1,...data.flatMap(r => r.slice(1)))
  $('detailInfo').textContent = {
    month:amount !== '' ? 'Only ' + money(Number(amount)) + ' tickets appear in this table. A dash means no matching offence that year.' : 'All tickets in each calendar month. Months differ in length.',
    hour:'Local hour starting at the time shown. Missing and invalid times appear as Unknown.',
    fine:'Select an amount to see its monthly counts. Zero-dollar entries remain as recorded.'
  }[unit]
  const table = $('breakdown')
  table.replaceChildren()
  for (const [index,[name,x,y]] of data.entries()) {
    const tr = row(name, fmt(x), fmt(y))
    if (unit === 'fine') {
      const link = button(name, () => showMonthly(options[index]))
      link.setAttribute('aria-label','View ' + name + ' tickets by month')
      tr.firstChild.replaceChildren(link)
    }
    if (x) tr.children[1].style.setProperty('--pct',(x * 100 / scale)+'%')
    if (y) tr.children[2].style.setProperty('--pct',(y * 100 / scale)+'%')
    table.append(tr)
  }
  if (!data.length) $('detailInfo').textContent = 'Neither year has a match. Choose another year.'
  return data
}
function evidence(data) {
  const years = data.years
  $('coverage').textContent = fmt(data.count) + ' ticket rows in ' + years.length +
    ' annual files. Checked ' + data.checked + '.'
  $('quality').textContent = fmt(sum(years.map(r => r.unknownHour))) +
    ' tickets stay in the totals with an unknown hour. ' +
    sum(years.map(r => r.addressQuotes)) + ' rows had broken quotes in unused location fields. All required ticket fields were intact.'
  for (const y of [...years].reverse()) {
    const link = el('a',String(y.year))
    link.href = y.url
    $('audit').append(row(link,fmt(y.rows),fmt(y.unknownHour)))
  }
}
async function get(url) {
  const response = await fetch(url)
  if (!response.ok) throw Error('Archive not available')
  return response.json()
}

async function start() {
  const [data,config] = await Promise.all([get('./data/ledger.json'),get('./config.json')])
  const {records,categories} = indexLedger(data)
  const quick = shortcuts(categories,config)
  const years = records.map(r => r.year)
  const valid = new Map(categories.map(c => [key(c),c]))
  const names = new Map(quick.map(c => [c.id,c.title]))
  for (const [code,label,title] of config.labels) names.set(key({code,label}),title)
  const describe = c => c ? (c.code || 'No code') + ' · ' + (names.get(key(c)) ?? c.label) : 'All offences'
  const available = c => c.years[0] === c.years.at(-1) ? String(c.years[0]) : c.years[0] + '–' + c.years.at(-1)
  const from = $('from'), to = $('to'), choice = $('offence')
  $('period').textContent = years[0] + '–' + years.at(-1)
  for (const y of years.slice(0,-1)) from.add(new Option(y, y))
  for (const y of years.slice(1)) to.add(new Option(y, y))
  choice.add(new Option('All offences','all'))
  for (const c of categories) choice.add(new Option(describe(c) + (names.has(key(c)) ? '' : ' · ' + available(c)),key(c)))
  const params = new URLSearchParams(location.search)
  let first = Number(params.get('from')), last = Number(params.get('to'))
  if (!years.includes(last) || last === years[0]) last = years.at(-1)
  if (!years.includes(first) || first >= last) first = Math.max(years[0],last-config.baselineYearsBack)
  from.value = first
  to.value = last
  let warning = ''
  if (params.has('code')) {
    const code = params.get('code')
    const target = params.has('label') ? key({code,label:params.get('label')}) :
      quick.find(s => valid.get(s.id).code === code)?.id
    if (valid.has(target)) choice.value = target
    else warning = 'The requested offence is unavailable. Showing all offences.'
  }
  if ((params.has('from') && from.value !== params.get('from')) || (params.has('to') && to.value !== params.get('to')))
    warning += ' The requested years were unavailable. Check the years shown.'
  let unit = ['hour','fine'].includes(params.get('unit')) ? params.get('unit') : 'month'
  let amount = unit === 'month' ? params.get('fine') || '' : ''
  let blob, detailBlob, url
  function showMonthly(price) {
    unit = 'month'
    amount = price
    render()
    $('amount').focus({preventScroll:true})
    $('details').scrollIntoView({block:'start'})
  }
  function select(id, focusResults=false) {
    choice.value = id
    $('finder').open = false
    render()
    if (focusResults) {
      choice.focus({preventScroll:true})
      choice.scrollIntoView({block:'start'})
    }
  }
  for (const preset of [{id:'all',title:'All offences'}, ...quick]) {
    const b = button(preset.title, () => select(preset.id))
    b.dataset.key = preset.id
    $('quick').append(b)
  }
  function search() {
    const query = $('search').value.trim().toLowerCase()
    const matches = categories.filter(c => query && (c.code === query ||
      (describe(c)+' '+c.label).toLowerCase().includes(query)))
    if (/^\d+$/.test(query)) matches.sort((a,b) => Number(b.code === query) - Number(a.code === query))
    $('matches').textContent = !query ? 'Search all ' + categories.length + ' code and description pairs.' :
      matches.length ? matches.length + ' results' : 'No matches. Try a shorter word or an offence number.'
    $('suggestions').replaceChildren(...matches.map(c =>
      button(describe(c) + ' · ' + available(c), () => select(key(c),true))))
  }
  $('search').addEventListener('input',search)
  search()
  function render() {
    $('notice').hidden = true
    $('feedback').textContent = ''
    const start = Number(from.value), end = Number(to.value)
    const id = choice.value, entry = valid.get(id)
    const series = projection(records,id)
    const a = series.find(r => r.year === start).result, b = series.find(r => r.year === end).result
    for (const button of $('quick').children) button.setAttribute('aria-pressed', String(button.dataset.key === id))
    $('chosen').textContent = entry ? 'City record · ' + (entry.code || 'No code') + ' · ' + entry.label : 'All Toronto parking offences'
    $('subject').textContent = describe(entry)
    $('detailSubject').textContent = describe(entry)
    comparison(a,b,start,end)
    chart(series,start,end)
    const options = prices(a,b)
    if (amount && !options.includes(amount)) {
      amount = ''
      $('feedback').textContent = 'That fine is unavailable for this comparison. Showing all amounts.'
    }
    for (const btn of $('units').children) btn.setAttribute('aria-pressed',String(btn.dataset.unit === unit))
    $('fine-control').hidden = unit !== 'month' || !options.length
    $('amount').replaceChildren(new Option('All amounts',''),...options.map(v => new Option(money(Number(v)),v)))
    $('amount').value = amount
    const detail = compareRows(unit,start,end,a,b,amount,options,showMonthly)
    const groups = records.find(r => r.year === end).groups
    const top = [...groups.values()].map(g => [g,sum(g.hours)]).sort((x,y) => y[1]-x[1]).slice(0,8)
    $('ranking').textContent = 'Top offences in ' + end
    $('leaders').replaceChildren(...top.map(([g,n]) => {
      const item = el('li')
      const b = button('',() => select(key(g),true))
      b.append(el('span',describe(g)),el('b',fmt(n)))
      item.append(b)
      return item
    }))
    const p = new URLSearchParams()
    if (entry) { p.set('code',entry.code); p.set('label',entry.label) }
    p.set('from',start)
    p.set('to',end)
    if (unit !== 'month') p.set('unit',unit)
    if (amount) p.set('fine',amount)
    url = location.origin + location.pathname + '?' + p
    $('viewLink').href = url + '#details'
    if (detailBlob) URL.revokeObjectURL(detailBlob)
    const tableCsv = breakdownCsv(detail,id,unit,amount,start,end)
    detailBlob = URL.createObjectURL(new Blob([tableCsv],{type:'text/csv;charset=utf-8'}))
    $('detailDownload').href = detailBlob
    $('detailDownload').download = 'toronto-' + unit + '-' + start + '-' + end + (amount ? '-' + amount + 'CAD' : '') + '.csv'
    if (blob) URL.revokeObjectURL(blob)
    blob = URL.createObjectURL(new Blob([csvData(series,id)],{type:'text/csv;charset=utf-8'}))
    $('download').href = blob
    $('download').download = 'toronto-' + (entry ? 'offence-' + (entry.code || 'uncoded') : 'all-offences') + '-' + years[0] + '-' + years.at(-1) + '.csv'
  }
  $('share').onclick = async () => {
    try {
      await navigator.clipboard.writeText(url)
      $('feedback').textContent = 'Link copied.'
    } catch {
      const link = el('a','Open or copy the comparison link')
      link.href = url
      $('feedback').replaceChildren(link)
    }
  }
  for (const btn of $('units').children) btn.onclick = () => {
    unit = btn.dataset.unit
    amount = ''
    render()
  }
  $('amount').onchange = () => { amount = $('amount').value; render() }
  choice.onchange = () => select(choice.value)
  from.onchange = () => { if (+from.value >= +to.value) to.value = +from.value+1; render() }
  to.onchange = () => { if (+to.value <= +from.value) from.value = +to.value-1; render() }
  $('policy').onclick = () => {
    from.value = '2023'
    to.value = '2024'
    select('207|PARK MACHINE-REQD FEE NOT PAID')
    $('units').querySelector('[data-unit=fine]').click()
    $('details').focus({preventScroll:true})
    $('details').scrollIntoView({block:'start'})
  }
  evidence(data)
  render()
  $('app').hidden = false
  function drill(id,year) {
    const base = Math.max(years[0],year-config.baselineYearsBack)
    from.value = base
    to.value = Math.max(year,base+1)
    unit = 'hour'
    amount = ''
    select(id)
    $('details').focus({preventScroll:true})
    $('details').scrollIntoView({block:'start'})
  }
  // Keep links to the original Toronto comparison opening directly on its controls.
  if (!params.has('clock') && ['code','from','to','fine','unit'].some(k => params.has(k))) {
    $('app').append($('clock'))
  }
  mountClock(records,config.clock,params,names,drill)
  $('notice').textContent = warning
  $('notice').hidden = !warning
  const target = location.hash.slice(1)
  if (['details','question','clock','clockTitleRows','sources','vancouver'].includes(target)) $(target).scrollIntoView({block:'start'})
}
start().catch(error => {
  console.error(error)
  $('app').hidden = true
  $('notice').hidden = false
  $('notice').textContent = 'The ticket totals could not be verified. Reload or use the city’s annual files below.'
})
