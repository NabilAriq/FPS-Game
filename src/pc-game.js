import Peer from 'peerjs'
import QRCode from 'qrcode'

const canvas = document.getElementById('gameCanvas')
const ctx = canvas.getContext('2d')
const peerIdEl = document.getElementById('peerId')
const qrCanvas = document.getElementById('qrCanvas')

let width, height
function resize() {
  width = canvas.width = window.innerWidth
  height = canvas.height = window.innerHeight
}
window.addEventListener('resize', resize)
resize()

let crosshair = { x: 0.5, y: 0.5, lx: 0.5, ly: 0.5 }
let score = 0
let ammo = 6
let wave = 1
let waveTimer = 0
let birds = []
let particles = []
let reloadCooldown = 0
let lastTime = 0

const peer = new Peer({ debug: 0, config: { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] } })
let conn

peer.on('open', (id) => {
  peerIdEl.textContent = id
  QRCode.toDataURL(`${window.location.origin}/?room=${id}`, { width: 260, margin: 1 }, (err, url) => {
    if (err) return
    const img = new Image()
    img.onload = () => qrCanvas.getContext('2d').drawImage(img, 0, 0)
    img.src = url
  })
})

peer.on('connection', (c) => {
  conn = c
  conn.on('data', onData)
})

function onData(data) {
  if (data.type === 'aim') {
    crosshair.lx = data.x
    crosshair.ly = data.y
  } else if (data.type === 'shoot') {
    handleShoot()
  } else if (data.type === 'reload') {
    ammo = 6
    reloadCooldown = 0
  }
}

function send(data) {
  if (conn && conn.open) conn.send(data)
}

function handleShoot() {
  if (ammo <= 0 || reloadCooldown > 0) return
  ammo--
  const cx = crosshair.x * width
  const cy = crosshair.y * height
  for (let i = birds.length - 1; i >= 0; i--) {
    const b = birds[i]
    const dx = cx - b.x
    const dy = cy - b.y
    if (dx * dx + dy * dy < b.r * b.r) {
      birds.splice(i, 1)
      score += 10
      spawnParticles(b.x, b.y, b.color)
      playHitSound()
      send({ type: 'hit' })
      break
    }
  }
  playShootSound()
}

function spawnBird() {
  const side = Math.random() < 0.5 ? -1 : 1
  const x = side === -1 ? -50 : width + 50
  const y = Math.random() * (height * 0.55) + height * 0.1
  const vx = side * (2.5 + Math.random() * 3.5 + wave * 0.4)
  const vy = (Math.random() - 0.5) * 1.5
  const r = 16 + Math.random() * 12
  const color = `hsl(${35 + Math.random() * 50}, 100%, 55%)`
  birds.push({ x, y, vx, vy, r, color, flap: 0 })
}

function spawnParticles(x, y, color) {
  for (let i = 0; i < 14; i++) {
    particles.push({
      x, y,
      vx: (Math.random() - 0.5) * 10,
      vy: (Math.random() - 0.5) * 10,
      life: 1,
      color
    })
  }
}

function update(dt) {
  crosshair.x += (crosshair.lx - crosshair.x) * 0.25
  crosshair.y += (crosshair.ly - crosshair.y) * 0.25

  waveTimer += dt
  const spawnRate = Math.max(80, 1600 - wave * 120)
  if (waveTimer > spawnRate) {
    waveTimer = 0
    spawnBird()
    if (birds.filter(b => b.x > -50 && b.x < width + 50).length === 0 && score > 0 && Math.floor(score / 50) > wave - 1) {
      wave++
    }
  }
  if (score > 0 && Math.floor(score / 50) + 1 > wave) wave = Math.floor(score / 50) + 1

  for (let i = birds.length - 1; i >= 0; i--) {
    const b = birds[i]
    b.x += b.vx
    b.y += b.vy
    b.flap += 0.35
    if (b.y <= 0 || b.y >= height || b.x < -120 || b.x > width + 120) birds.splice(i, 1)
  }

  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i]
    p.x += p.vx
    p.y += p.vy
    p.vx *= 0.92
    p.vy *= 0.92
    p.life -= dt * 0.0025
    if (p.life <= 0) particles.splice(i, 1)
  }

  if (reloadCooldown > 0) reloadCooldown -= dt
}

function draw() {
  ctx.fillStyle = '#0e2a1f'
  ctx.fillRect(0, 0, width, height)

  ctx.fillStyle = '#1e4a33'
  ctx.fillRect(0, height * 0.72, width, height * 0.28)
  ctx.fillStyle = '#163324'
  ctx.fillRect(0, height * 0.70, width, 6)

  for (const b of birds) {
    ctx.save()
    ctx.translate(b.x, b.y)
    ctx.scale(b.vx < 0 ? 1 : -1, 1)
    ctx.fillStyle = b.color
    ctx.beginPath()
    ctx.arc(0, 0, b.r, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#a67c00'
    ctx.beginPath()
    ctx.arc(b.r * 0.7, -b.r * 0.3, b.r * 0.45, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#ff9800'
    ctx.beginPath()
    ctx.moveTo(b.r * 1.1, -b.r * 0.3)
    ctx.lineTo(b.r * 1.6, -b.r * 0.3)
    ctx.lineTo(b.r * 1.1, -b.r * 0.05)
    ctx.fill()
    const w = Math.abs(Math.sin(b.flap)) * b.r * 0.9
    ctx.fillStyle = b.color
    ctx.beginPath()
    ctx.ellipse(-b.r * 0.55, b.r * 0.25, w, b.r * 0.4, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#000'
    ctx.beginPath()
    ctx.arc(b.r * 0.85, -b.r * 0.4, b.r * 0.12, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
  }

  for (const p of particles) {
    ctx.globalAlpha = p.life
    ctx.fillStyle = p.color
    ctx.fillRect(p.x, p.y, 4, 4)
  }
  ctx.globalAlpha = 1

  const cx = crosshair.x * width
  const cy = crosshair.y * height
  ctx.strokeStyle = '#ff3b30'
  ctx.lineWidth = 3
  ctx.beginPath()
  ctx.arc(cx, cy, 15, 0, Math.PI * 2)
  ctx.stroke()
  ctx.beginPath()
  ctx.moveTo(cx - 20, cy); ctx.lineTo(cx + 20, cy)
  ctx.moveTo(cx, cy - 20); ctx.lineTo(cx, cy + 20)
  ctx.stroke()

  ctx.fillStyle = '#fff'
  ctx.font = 'bold 26px monospace'
  ctx.fillText(`SCORE ${score}`, 20, 44)
  ctx.fillText(`WAVE ${wave}`, width - 150, 44)

  for (let i = 0; i < 6; i++) {
    ctx.fillStyle = i < ammo ? '#ff3b30' : '#222'
    ctx.beginPath()
    ctx.arc(20 + i * 24, height - 30, 9, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = '#000'
    ctx.lineWidth = 2
    ctx.stroke()
  }

  if (reloadCooldown > 0) {
    ctx.fillStyle = '#ff3b30'
    ctx.font = 'bold 22px monospace'
    ctx.fillText('RELOADING', width / 2 - 60, height / 2)
  }

  ctx.fillStyle = 'rgba(255,255,255,0.35)'
  ctx.font = '14px monospace'
  ctx.fillText('Move phone to aim  •  Tap FIRE to shoot  •  Shake to reload', 20, height - 60)
}

function loop(t) {
  const dt = t - lastTime
  lastTime = t
  update(dt)
  draw()
  requestAnimationFrame(loop)
}

const AudioCtx = window.AudioContext || window.webkitAudioContext
let audioCtx
function ensureAudio() {
  if (!audioCtx) audioCtx = new AudioCtx()
}
function playTone(freq, type, duration, vol) {
  ensureAudio()
  const osc = audioCtx.createOscillator()
  const gain = audioCtx.createGain()
  osc.type = type
  osc.frequency.setValueAtTime(freq, audioCtx.currentTime)
  gain.gain.setValueAtTime(vol, audioCtx.currentTime)
  gain.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + duration)
  osc.connect(gain)
  gain.connect(audioCtx.destination)
  osc.start()
  osc.stop(audioCtx.currentTime + duration)
}
function playShootSound() { playTone(160, 'square', 0.06, 0.08) }
function playHitSound() { playTone(700, 'square', 0.12, 0.12); playTone(1100, 'square', 0.08, 0.09) }

window.addEventListener('pointerdown', ensureAudio, { once: true })

export function initPC() {
  requestAnimationFrame(loop)
}
