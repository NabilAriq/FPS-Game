import { initPC } from './pc-game.js'
import { initController } from './controller.js'

const params = new URLSearchParams(window.location.search)

if (params.has('room')) {
  initController(params.get('room'))
} else {
  initPC()
}
