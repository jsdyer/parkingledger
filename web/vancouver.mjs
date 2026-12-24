const $ = id => document.getElementById('vancouver-' + id)
const node = (tag, text, css) => {
  const el = document.createElement(tag)
  if (text != null) el.textContent = text
  if (css) el.className = css
  return el
}
const params = new URLSearchParams(location.search)
function link(state) {
  const url = new URL(location.href)
  url.search = new URLSearchParams(state)
  url.hash = 'vancouver'
  $('link').href = url.href
}

import { compare, monthLabels, municipal, download } from './vancouver-model.mjs'
const fmt=n=>n.toLocaleString('en-CA')
const defaultData=new URL('./vancouver-2026-12-24.json',import.meta.url)
function start(data) {
  const {years,blocks,periods,leaders,totals,defaults}=data
  const address=i=>blocks[i][1]+' '+blocks[i][0]
  const title=y=>y+(periods[y]===12?'':' · Jan–'+monthLabels[periods[y]-1])
  const cache=new Map()
  let generation=0, selected, details, month=0, csvURL
  for (const [id,name,fallback] of [['year','vanYear',defaults.year],['base','compare',defaults.compare]]) {
    $(id).replaceChildren(...years.slice().reverse().map(y=>new Option(title(y),y)))
    const target=params.get(name)
    if (years.includes(target)) $(id).value=target
    else if (years.includes(String(fallback))) $(id).value=fallback
  }
  function ensureDifferent(changed) {
    const other=changed==='base'?'year':'base'
    if ($(changed).value===$(other).value) $(other).value=years.slice().reverse().find(y=>y!==$(changed).value)
  }
  ensureDifferent('year')
  const chosen=blocks.findIndex(([street,block])=>street===params.get('street') && String(block)===params.get('block'))
  selected=chosen<0 ? leaders[$('year').value][0] : chosen
  if (/^([1-9]|1[012])$/.test(params.get('vanMonth'))) month=+params.get('vanMonth')
  function signs() {
    const year=$('year').value
    $('head').textContent='Top '+leaders[year].length+' blocks · '+title(year)+' · '+fmt(totals[year])+' citywide entries'
    $('signs').replaceChildren(...leaders[year].map((i,rank)=>{
      const btn=node('button')
      btn.append(node('span','#'+(rank+1)),node('b',address(i)),node('span',fmt(data.leaderCounts[year][rank])))
      btn.dataset.key=i
      btn.onclick=()=>select(i,true)
      return btn
    }))
  }
  async function select(i,move=false) {
    const request=++generation
    const [street,block,bucket]=blocks[i]
    selected=i
    const year=$('year').value, base=$('base').value
    if (month>Math.min(periods[year],periods[base])) month=0
    for (const btn of $('signs').children) btn.setAttribute('aria-pressed',String(+btn.dataset.key===i))
    $('search').value=''
    $('results').replaceChildren()
    $('found').textContent='Search '+fmt(blocks.length)+' block and street pairs.'
    const file=new URL('./vancouver-'+data.captured+'/'+bucket+'.json',import.meta.url)
    $('status').textContent='Loading '+address(i)+'…'
    $('view').hidden=true
    $('link').hidden=true
    try {
      if (!cache.has(bucket)) cache.set(bucket,fetch(file).then(response=>{
        if (!response.ok) throw Error('Missing group')
        return response.json()
      }))
      const group=await cache.get(bucket)
      if (request!==generation) return
      details=group[i]
      if (!details) throw Error('Block absent')
      $('local').href=file.href
      $('street').textContent=block+' block · '+street
      $('view').hidden=false
      $('link').hidden=false
      $('status').textContent=''
      render()
      if (move) {
        $('street').focus({preventScroll:true})
        $('street').scrollIntoView({block:'start'})
      }
    } catch {
      cache.delete(bucket)
      if (request!==generation) return
      $('view').hidden=true
      $('status').textContent='Could not load '+address(i)+'. Try selecting the street again.'
    }
  }
  function render() {
    const year=$('year').value, base=$('base').value
    const {limit,totals,offences,months,byCode}=compare(details,periods,year,base,month)
    const span=limit===12?'Jan–Dec':'Jan–'+monthLabels[limit-1]
    const scope=month?monthLabels[month-1]:span
    $('compare').textContent=span+' · '+fmt(totals[0])+' entries in '+year+' and '+fmt(totals[1])+' in '+base+'.'
    $('legend').replaceChildren(node('span',year+' above'), ' · ', node('span',base+' below'),' · Entries from zero on one scale.')
    const peak=Math.max(1,...months.flat())
    if ($('months').children.length!==limit) {
      $('months').replaceChildren(...monthLabels.slice(0,limit).map((name,k)=>{
        const btn=node('button',name)
        btn.onclick=()=>{month=k+1;render()}
        return btn
      }))
    }
    for (const [k,btn] of [...$('months').children].entries()) {
      const pair=node('span')
      for (const n of months[k]) {
        const bar=node('i'), line=node('span')
        bar.style.width=n/peak*100+'%'
        line.append(bar,fmt(n))
        pair.append(line)
      }
      btn.replaceChildren(monthLabels[k],pair)
      btn.setAttribute('aria-label',monthLabels[k]+' · '+year+' '+months[k][0]+' entries · '+base+' '+months[k][1]+' entries')
      btn.setAttribute('aria-pressed',String(month===k+1))
    }
    $('clear').setAttribute('aria-pressed',String(month===0))
    $('scope').textContent='Bylaw and section · '+scope
    const both=(a,b)=>year+' · '+fmt(a)+'   /   '+base+' · '+fmt(b)
    $('count').textContent=both(...(month?months[month-1]:totals))
    $('offences').replaceChildren(...offences.map(([id,a,b])=>{
      const [law,section,text]=data.codes[id]
      const line=node('p')
      line.append(node('b',law+' § '+section),node('span',text||'Description unavailable'),node('b',both(a,b)))
      return line
    }))
    $('offences').scrollTop=0
    if (!offences.length) $('offences').textContent='No matching entries in either period.'
    const [street,block]=blocks[selected]
    $('record').textContent='Check '+address(selected)+' · '+scope+' · '
    for (const y of [year,base]) {
      const anchor=node('a',y+' City query')
      anchor.href=municipal(data.sources.find(s=>s.counts[y]).id,street,block,y,limit,month)
      $('record').append(anchor,' ')
    }
    if (csvURL) URL.revokeObjectURL(csvURL)
    csvURL=URL.createObjectURL(new Blob([download(data.codes,blocks[selected],[year,base],byCode,limit)],{type:'text/csv'}))
    $('download').href=csvURL
    $('download').download='vancouver-'+block+'-'+year+'-'+base+'.csv'
    link({street,block,vanYear:year,compare:base,...(month?{vanMonth:month}:{})})
  }
  $('search').oninput=()=>{
    const term=$('search').value.trim().toUpperCase().replace(/\s+/g,' ')
    const hits=[]
    if (term) for (let i=0;i<blocks.length;i++) {
      if (address(i).includes(term)) hits.push(i)
    }
    $('found').textContent=term ? (hits.length ? fmt(hits.length)+' block matches. Pick a street below.' :
      'No matching block. Try a shorter street name, such as GEORGIA.') : 'Search '+fmt(blocks.length)+' block and street pairs.'
    const results=$('results')
    results.replaceChildren()
    results.scrollTop=0
    function addPage(start) {
      const last=start+defaults.resultsPerPage
      const buttons=hits.slice(start,last).map(i=>{
        const btn=node('button',address(i))
        btn.onclick=()=>select(i,true)
        return btn
      })
      results.append(...buttons)
      if (last<hits.length) {
        const next=node('button','More results ↓')
        next.onclick=()=>{next.remove();addPage(last)}
        results.append(next)
      }
      if (start) buttons[0]?.focus()
    }
    addPage(0)
  }
  $('clear').onclick=()=>{month=0;render()}
  for (const id of ['year','base']) $(id).onchange=()=>{
    ensureDifferent(id)
    signs()
    select(selected)
  }
  signs()
  select(selected)
}

fetch(defaultData)
  .then(response => {
    if (!response.ok) throw Error('Could not load capture')
    return response.json()
  })
  .then(start)
  .catch(() => {
    $('error').hidden = false
    $('error').textContent = 'This capture could not load. Try reloading or open the publisher’s source below.'
  })
