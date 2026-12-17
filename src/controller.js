import Peer from 'peerjs'

const params = new URLSearchParams(window.location.search)
const room = params.get('room')

const statusEl = document.getElementById('status')
const calibrateBtn = document.getElementById('calibrateBtn')
const recenterBtn = document.getElementById('recenterBtn')
const reloadBtn = document.getElementById('reloadBtn')
const fireZone = document.getElementById('fireZone')

let conn
let centerAlpha = null
let centerBeta = null
let lastSend = 0
let lastShake = 0
let wakeLock = null

const peer = new Peer({ debug: 0, config: { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] } })

function onData(data) {
  if (data.type === 'hit') {
    navigator.vibrate?.(100)
    statusEl.textContent = 'HIT!'
    setTimeout(() => { statusEl.textContent = 'Connected — Aiming' }, 500)
  }
}

function connect() {
  return new Promise((resolve, reject) => {
    conn = peer.connect(room, { serialization: 'json' })
    conn.on('open', () => resolve())
    conn.on('error', reject)
    conn.on('data', onData)
  })
}

async function init() {
  try {
    if (DeviceOrientationEvent.requestPermission) {
      const perm = await DeviceOrientationEvent.requestPermission()
      if (perm !== 'granted') throw new Error('orientation permission denied')
    }
    wakeLock = await navigator.wakeLock.request('screen')
  } catch (e) {
    console.warn(e)
  }
  await connect()
  calibrateBtn.textContent = 'CONNECTED'
  calibrateBtn.disabled = true
  statusEl.textContent = 'Connected — Calibrate, then aim'
}

calibrateBtn.addEventListener('click', () => {
  centerAlpha = null
  centerBeta = null
  statusEl.textContent = 'Calibrating — hold phone steady'
  init()
})

window.addEventListener('deviceorientation', (e) => {
  if (e.alpha == null || e.beta == null) return
  if (centerAlpha == null) {
    centerAlpha = e.alpha
    centerBeta = e.beta
    statusEl.textContent = 'Calibrated — Aiming'
    return
  }
  let da = e.alpha - centerAlpha
  while (da > 180) da -= 360
  while (da < -180) da += 360
  const db = e.beta - centerBeta
  const x = Math.max(0, Math.min(1, 0.5 - da / 50))
  const y = Math.max(0, Math.min(1, 0.5 - db / 30))
  if (conn && conn.open && Date.now() - lastSend > 20) {
    conn.send({ type: 'aim', x, y })
    lastSend = Date.now()
  }
})

function fire() {
  navigator.vibrate?.(40)
  if (conn && conn.open) conn.send({ type: 'shoot' })
}

fireZone.addEventListener('touchstart', (e) => { e.preventDefault(); fire() }, { passive: false })
fireZone.addEventListener('mousedown', (e) => { e.preventDefault(); fire() })

recenterBtn.addEventListener('click', () => {
  centerAlpha = null
  centerBeta = null
  statusEl.textContent = 'Re-centering...'
  setTimeout(() => { if (centerAlpha == null) statusEl.textContent = 'Calibrated — Aiming' }, 400)
})

reloadBtn.addEventListener('click', () => {
  navigator.vibrate?.([30, 40, 30])
  if (conn && conn.open) conn.send({ type: 'reload' })
})

window.addEventListener('devicemotion', (e) => {
  const a = e.accelerationIncludingGravity
  if (!a) return
  const mag = Math.sqrt(a.x * a.x + a.y * a.y + a.z * a.z)
  if (mag > 15 && Date.now() - lastShake > 800) {
    lastShake = Date.now()
    navigator.vibrate?.([30, 40, 30])
    if (conn && conn.open) conn.send({ type: 'reload' })
  }
})

export function initController() {}
