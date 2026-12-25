// City descriptions change independently of the number. Keep them separate.
export const key = ({code, label}) => code + '|' + label
export const months = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ')
export const sum = values => values.reduce((a, b) => a + b, 0)
export const titles = {month: 'Month', hour: 'Hour (Toronto)', fine: 'Set fine (CAD)'}
export const money = n => '$' + n.toLocaleString('en-CA', {maximumFractionDigits: 2})
const zeros = size => Array(size).fill(0)

export function indexLedger(data) {
  const categories = new Map()
  const records = data.years.map(year => {
    const groups = new Map()
    for (const item of year.groups) {
      const k = key(item)
      const count = sum(item.hours)
      if (groups.has(k) || item.hours.length !== 25 || item.months.length !== 12 ||
          item.hours.some(n => !Number.isSafeInteger(n) || n < 0) ||
          !Number.isSafeInteger(count) || count <= 0 ||
          sum(item.months.map(month => sum(Object.values(month)))) !== count)
        throw Error('Unbalanced offence total')
      groups.set(k, item)
      if (!categories.has(k)) categories.set(k, {code:item.code, label:item.label, years:[], count:0})
      const category = categories.get(k)
      category.years.push(year.year)
      category.count += count
    }
    const all = aggregate(groups.values())
    if (all.count !== year.rows || all.hours[24] !== year.unknownHour) throw Error('Unbalanced year')
    return {...year, groups, all}
  })
  if (records.length < 2 || records.some((r,i) => r.year !== records[0].year + i) ||
      sum(records.map(r => r.rows)) !== data.count) throw Error('Unbalanced ledger')
  return {records, categories:[...categories.values()].sort((a,b) => b.count - a.count || key(a).localeCompare(key(b)))}
}

export function aggregate(groups) {
  const hours = zeros(25), monthly = zeros(12), fines = {}, monthlyValue = zeros(12)
  const byMonth = Array.from({length:12},() => ({}))
  for (const item of groups) {
    item.hours.forEach((n, h) => hours[h] += n)
    item.months.forEach((month, m) => {
      for (const [amount,n] of Object.entries(month)) {
        fines[amount] = (fines[amount] || 0) + n
        byMonth[m][amount] = (byMonth[m][amount] || 0) + n
        monthly[m] += n
        monthlyValue[m] += Number(amount) * n
      }
    })
  }
  const count = sum(hours)
  return count ? {hours, monthly, fines, byMonth, count, monthlyValue, total:sum(monthlyValue)} : null
}

export function projection(records, selected) {
  return records.map(r => ({year:r.year, result:selected === 'all' ? r.all :
    r.groups.has(selected) ? aggregate([r.groups.get(selected)]) : null}))
}

export function shortcuts(categories, config) {
  return config.shortcuts.map(([code, label, title]) => {
    const id = key({code,label})
    if (!categories.some(c => key(c) === id)) throw Error('Missing shortcut ' + title)
    return {id,title}
  })
}

export function prices(a,b) {
  return Object.keys({...a?.fines,...b?.fines}).sort((x,y) => Number(x) - Number(y))
}

export function breakdown(a,b,unit,amount='') {
  const both = [a,b]
  if (unit === 'hour') return Array.from({length:25}, (_,i) => [
    i === 24 ? 'Unknown' : String(i).padStart(2,'0') + ':00', ...both.map(v => v?.hours[i] ?? null)])
  if (unit === 'fine') {
    return prices(a,b).map(f => [money(Number(f)), ...both.map(v => v ? v.fines[f] || 0 : null)])
  }
  return months.map((month,i) => [month, ...both.map(v =>
    !v ? null : amount === '' ? v.monthly[i] : v.byMonth[i][amount] ?? 0)])
}

export function difference(a, b) {
  if (a == null || b == null || a === 0) return 'No comparison'
  if (a === b) return 'No change'
  const n = Math.abs(b - a) / a * 100
  return (n < 0.1 ? 'Under 0.1' : n.toFixed(1)) + '% ' + (a > b ? 'fewer' : 'more')
}

export function csvData(series, id) {
  const [code,label] = id === 'all' ? ['all','All offences'] : id.split('|')
  const rows = [['toronto_year','month','infraction_code','city_description','tickets','set_fines_cad','coverage']]
  for (const {year,result} of series) {
    for (let m = 0; m < 12; m++) {
      rows.push([year,m+1,code,label,result?.monthly[m] ?? '',result?.monthlyValue[m] ?? '',
        result ? 'matched' : 'no matching code and description'])
    }
  }
  return formatRows(rows)
}

export function breakdownCsv(data,id,unit,amount,from,to) {
  const [code,label] = id === 'all' ? ['all','All offences'] : id.split('|')
  return formatRows([
    ['infraction_code','city_description','monthly_filter_cad',titles[unit],'tickets_'+from,'tickets_'+to],
    ...data.map(([group,x,y]) => [code,label,amount,group,x ?? '',y ?? ''])
  ])
}

export function formatRows(rows) {
  const escape = cell => '"' + String(cell).replace(/^[=\-+@\t\r]/, "'$&").replaceAll('"', '""') + '"'
  return rows.map(row => row.map(escape).join(',')).join('\r\n') + '\r\n'
}
