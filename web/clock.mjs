import {key} from './model.mjs'
import {hours, time, span, sourceWindow, initialClock, profile, clockCsv, challenge} from './clock-model.mjs'

const $ = id => document.getElementById(id)
const fmt = n => n.toLocaleString('en-CA')
function node(tag, text) {
  const el = document.createElement(tag)
  el.textContent = text
  return el
}
function mark(tag, attrs) {
  const el = document.createElementNS('http://www.w3.org/2000/svg',tag)
  for (const [name,value] of Object.entries(attrs)) el.setAttribute(name,value)
  return el
}

// The chart and the native slider control the same hour. Length starts at the inner ring.
function makeDial(select) {
  const dial = $('dial')
  const bars = hours.map(h => {
    const angle = h * 15
    const bar = mark('line',{x1:0,x2:0,y1:-74,y2:-74,transform:`rotate(${angle})`})
    const angleRad = angle * Math.PI / 180
    const label = mark('text',{x:155*Math.sin(angleRad),y:-155*Math.cos(angleRad)+4})
    label.textContent = time(h).replace(' ','').slice(0,-1)
    const group = mark('g',{})
    group.append(bar,label)
    $('dialBars').append(group)
    return {bar,group}
  })
  function point(event) {
    const pos = new DOMPoint(event.clientX,event.clientY).matrixTransform(dial.getScreenCTM().inverse())
    if (Math.hypot(pos.x,pos.y) < 68) return
    select((24+Math.round(12*Math.atan2(pos.x,-pos.y)/Math.PI))%24)
  }
  dial.onpointerdown = e => {
    if (!e.isPrimary || e.button !== 0) return
    dial.setPointerCapture(e.pointerId)
    point(e)
  }
  dial.onpointermove = e => {
    if (dial.hasPointerCapture(e.pointerId)) point(e)
  }
  return ({counts,rank},a,b) => {
    const max = Math.max(...counts)
    for (const h of hours) {
      const {bar,group} = bars[h]
      bar.setAttribute('y2', -74-65*counts[h]/max)
      group.setAttribute('class',h === a ? 'hand-a' : h === b ? 'hand-b' : '')
    }
    $('dialTime').textContent = time(a)
    $('dialCount').textContent = fmt(counts[a])
    $('dialRank').textContent = 'Rank ' + rank(a) + ' / 24'
  }
}

function verdict(counts,a,b) {
  if (a === b) return 'Same hour. Pick another to compare.'
  if (counts[a] === counts[b]) return 'Both hours had the same ticket count.'
  const [high,low] = counts[a] > counts[b] ? [a,b] : [b,a]
  const ratio = counts[high]/counts[low]
  return ratio < 1.1 || !counts[low] ?
    `${time(high)} had ${fmt(counts[high]-counts[low])} more tickets than ${time(low)}.` :
    `${time(high)} had ${ratio.toFixed(1)}× as many tickets as ${time(low)}.`
}

function topOffences({first,second},a,b,name) {
  if (!first || !second || !first.hours[a] || !second.hours[b]) return 'No entries in one or both hours.'
  if (a === b) return `Most common at ${time(a)} — ${name(first)} (${fmt(first.hours[a])}).`
  return first === second ? `${name(first)} led both hours, with ${fmt(first.hours[a])} and ${fmt(first.hours[b])} tickets.` :
    `${name(first)} led at ${time(a)}. ${name(second)} led at ${time(b)}.`
}

export function mountClock(records,config,params,names,drill) {
  let {record,a,b} = initialClock(records,params,config)
  let expanded = false, timer, download
  const name = g => names.get(key(g)) ?? g.label
  const dial = makeDial(h => {
    stop()
    if (a !== h) compare(h,b)
  })
  for (const {year} of [...records].reverse()) $('clockYear').add(new Option(year,year))
  $('clockYear').value = record.year
  for (const h of hours) {
    for (const id of ['hourA','hourB']) $(id).add(new Option(span(h).replace(' – ','–'),h))
  }
  function source() {
    const {year,rows,url,unknownHour,files} = record
    const link = node('a','City of Toronto · '+year+' ZIP')
    link.href = $('clockZip').href = url
    $('clockZip').textContent = year+' ZIP'
    $('clockSource').replaceChildren(link,` · ${fmt(rows-unknownHour)} timed tickets. ${fmt(unknownHour)} missing or invalid times stay in the annual total of ${fmt(rows)}.`)
    $('clockMethod').textContent = `In ${Object.keys(files).join(', ')}, count tickets by TIME_OF_INFRACTION, grouped by INFRACTION_CODE and INFRACTION_DESCRIPTION. Skip invalid times. The comparison divides the larger hourly total by the smaller, rounded to one decimal. For a gap under 10% of the lower count, the comparison shows the difference in tickets.`
    const {rank,counts} = profile(record,a,b)
    $('clockAll').replaceChildren(...hours.map(h => {
      const row = node('tr','')
      row.append(node('th',span(h)),node('td',rank(h)),node('td',fmt(counts[h])))
      return row
    }))
  }

  function ranking({groups}) {
    $('colA').textContent = time(a)
    $('colB').textContent = time(b)
    $('clockTitleRows').textContent = 'Top offences at '+time(a)+' in '+record.year
    const limit = expanded ? groups.length : config.rows
    const peak = Math.max(1,...groups.flatMap(g => [g.hours[a],g.hours[b]]))
    $('clockRows').replaceChildren(...groups.slice(0,limit).map(g => {
      const row = node('tr',''), heading = node('th','')
      heading.scope = 'row'
      const action = node('button','')
      action.append(node('span',name(g)))
      const official = [g.code || 'No code']
      if (g.label !== name(g)) official.push(g.label)
      action.append(node('small',official.join(' · ')))
      action.onclick = () => { stop(); drill(key(g),record.year) }
      heading.append(action)
      row.append(heading)
      for (const h of [a,b]) {
        const cell = node('td',fmt(g.hours[h]))
        cell.style.setProperty('--pct', (100*g.hours[h]/peak)+'%')
        row.append(cell)
      }
      return row
    }))
    $('moreRanks').hidden = groups.length <= config.rows
    $('moreRanks').textContent = expanded ? 'Show top '+config.rows : 'All '+groups.length+' offences'
    $('moreRanks').setAttribute('aria-expanded',expanded)
  }

  function compare(hour,vs) {
    a=hour
    b=vs
    const data = profile(record,a,b)
    const {counts} = data
    $('clockFilter').textContent = `Filter TIME_OF_INFRACTION to ${sourceWindow(a)} and ${sourceWindow(b)}.`
    dial(data,a,b)
    $('hourA').value = $('scrubber').value = a
    $('scrubber').setAttribute('aria-valuetext',span(a)+', '+fmt(counts[a])+' tickets, rank '+data.rank(a)+' of 24')
    $('hourB').value = b
    $('totalA').textContent = fmt(counts[a])
    $('totalB').textContent = fmt(counts[b])
    const max = Math.max(...counts)
    $('meterA').style.width = counts[a]*100/max+'%'
    $('meterB').style.width = counts[b]*100/max+'%'
    $('verdict').textContent = verdict(counts,a,b)
    $('leadersNow').textContent = topOffences(data,a,b,name)
    const link = new URL(location.pathname,location.origin)
    link.search = new URLSearchParams({clock:record.year,hour:a,vs:b})
    $('clockCopied').replaceChildren()
    $('quickLink').href = link.href
    link.searchParams.set('quiz','1')
    $('quizLink').href = link.href
    $('quizLink').hidden = counts[a] === counts[b]
    ranking(data)
    if (download) URL.revokeObjectURL(download)
    download = URL.createObjectURL(new Blob([clockCsv(record,a,b,data.groups)],{type:'text/csv;charset=utf-8'}))
    $('rankCsv').href = download
    $('rankCsv').download = `toronto-${record.year}-hours-${a}-vs-${b}.csv`
  }
  $('copyHours').onclick = async () => {
    const url = $('quickLink').href
    try {
      await navigator.clipboard.writeText(url)
      if (url === $('quickLink').href) $('clockCopied').textContent = 'Comparison link copied.'
    } catch {
      const link = node('a','Open or copy the comparison link')
      link.href = url
      $('clockCopied').replaceChildren(link)
    }
  }
  $('moreRanks').onclick = () => {
    stop()
    expanded = !expanded
    ranking(profile(record,a,b))
    $('clockTitleRows').focus({preventScroll:true})
    $('clockTitleRows').scrollIntoView({block:'start'})
  }
  $('clockYear').onchange = e => {
    stop()
    record = records.find(r => r.year === +e.target.value)
    source()
    compare(a,b)
  }
  $('hourA').onchange = $('scrubber').oninput = e => { stop(); compare(+e.target.value,b) }
  $('hourB').onchange = e => { stop(); compare(a,+e.target.value) }
  $('swap').onclick = () => { stop(); compare(b,a) }
  $('rush').onclick = () => { stop(); compare(...config.rush) }
  $('extremes').onclick = () => {
    stop()
    const counts = record.all.hours.slice(0,24)
    compare(counts.indexOf(Math.max(...counts)),counts.indexOf(Math.min(...counts)))
  }
  function stop() {
    if (!timer) return
    clearInterval(timer)
    timer = null
    $('play').textContent = '▷ Play day'
    $('verdict').setAttribute('aria-live','polite')
  }
  $('play').onclick = () => {
    if (timer) return stop()
    $('play').textContent = 'Ⅱ Pause'
    $('verdict').setAttribute('aria-live','off')
    let steps = 0
    timer = setInterval(() => {
      compare((a+1)%24,b)
      if (++steps===24) stop()
    },1200)
  }
  document.addEventListener('visibilitychange',stop)
  document.addEventListener('pointerdown',e => {
    if (timer && e.target !== $('play')) stop()
  })
  window.addEventListener('pagehide',stop)
  document.addEventListener('focusin',e => { if (e.target !== $('play')) stop() })
  function playQuiz(opening) {
    stop()
    const rounds = challenge(record,config,opening)
    let index = 0, score = 0
    if (!rounds.length) return
    const dialog = $('clockGame')
    const buttons = [$('guessA'),$('guessB')]
    function showRound() {
      const [x,y] = rounds[index]
      const data = profile(record,x,y)
      $('quizYear').textContent = 'Toronto · '+record.year
      $('quizScore').textContent = `Round ${index+1} of ${rounds.length} · ${score} correct`
      $('quizResult').replaceChildren()
      $('nextRound').hidden = $('seeRound').hidden = true
      buttons.forEach((button,i) => {
        const h = rounds[index][i]
        button.textContent = span(h)
        button.disabled = false
        button.className = ''
        button.onclick = () => answer(h)
      })
      function answer(h) {
        const {counts} = data
        const winner = counts[x]>counts[y] ? x : y
        const correct = h === winner
        if (correct) score++
        buttons.forEach((button,i) => {
          const hour = rounds[index][i]
          button.disabled = true
          button.append(node('strong',fmt(counts[hour])))
          if (hour===winner) button.className = 'winner'
        })
        const last = index===rounds.length-1
        const source = node('a','Toronto '+record.year+' ZIP')
        source.href = record.url
        const proof = node('small','')
        proof.append(source, ` · TIME_OF_INFRACTION ${sourceWindow(x)} and ${sourceWindow(y)}. Count all offences in each hour.`)
        $('quizResult').replaceChildren(node('strong',(correct ? 'Correct! ' : 'The other hour wins. ')+verdict(counts,x,y)),
          node('p',topOffences(data,x,y,name)),proof)
        $('quizScore').textContent = (last?'Final score':`Round ${index+1}`)+` · ${score} of ${index+1} correct`
        $('nextRound').hidden = $('seeRound').hidden = false
        $('nextRound').textContent = last ? 'Play again' : 'Next round →'
        $('nextRound').onclick = () => {
          if (last) { playQuiz(); return }
          index++
          showRound()
        }
        $('seeRound').onclick = () => {
          dialog.close()
          compare(x,y)
          $('hourA').focus({preventScroll:true})
          $('clock').scrollIntoView({block:'start'})
        }
        $('nextRound').focus()
      }
      if (!dialog.open) dialog.showModal()
      $('guessTitle').focus()
    }
    showRound()
  }
  $('exitQuiz').onclick = () => $('clockGame').close()
  $('fastQuiz').hidden = false
  $('fastQuiz').onclick = $('guess').onclick = () => playQuiz()
  source()
  compare(a,b)
  if (params.get('quiz')==='1') playQuiz([a,b])
}
