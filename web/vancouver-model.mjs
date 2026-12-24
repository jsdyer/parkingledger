export const monthLabels='Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ')
export const sum=values=>values.reduce((a,b)=>a+b,0)

export function compare(details,periods,year,base,month=0) {
  const limit=Math.min(periods[year],periods[base])
  if (month>limit || month<0) throw RangeError('Month outside shared coverage')
  const pair=[year,base]
  const months=monthLabels.slice(0,limit).map((_,m)=>pair.map(y=>details[y]?.[0][m]??0))
  const totals=pair.map((_,index)=>sum(months.map(row=>row[index])))
  const byCode=pair.map(y=>new Map(details[y]?.[1]||[]))
  const ids=new Set(byCode.flatMap(map=>[...map.keys()]))
  const offences=[...ids].map(id=>[id,...byCode.map(map=>{
    const values=map.get(id)
    return values?(month?values[month-1]:sum(values.slice(0,limit))):0
  })]).filter(([,a,b])=>a+b>0).sort((a,b)=>b[1]-a[1] || b[2]-a[2] || a[0]-b[0])
  return {limit,totals,offences,months,byCode}
}

export function municipal(source,street,block,year,limit,month) {
  const date=m=>m===13?(+year+1)+'-01-01':year+'-'+String(m).padStart(2,'0')+'-01'
  const conditions=['year='+year,'block='+block,'street='+JSON.stringify(street),
    "entrydate>=date'"+date(month||1)+"'","entrydate<date'"+date((month||limit)+1)+"'"]
  const url=new URL('https://opendata.vancouver.ca/api/explore/v2.1/catalog/datasets/'+source+'/records')
  url.search=new URLSearchParams({where:conditions.join(' AND '),select:'bylaw,section,count(*) as n',
    group_by:'bylaw,section',order_by:'n desc',limit:100})
  return url.href
}

const csv=value=>'"'+String(value).replace(/^[=+@\-]/,"'$&").replaceAll('"','""')+'"'
export function download(codes,[street,block],years,byCode,limit) {
  const lines=['street,block,year,month,bylaw,section,entries']
  byCode.forEach((map,j)=>{
    for (const [id,counts] of map) {
      const [bylaw,section]=codes[id]
      counts.slice(0,limit).forEach((n,k)=>lines.push([street,block,years[j],k+1,bylaw,section,n].map(csv).join(',')))
    }
  })
  return lines.join('\r\n')+'\r\n'
}
