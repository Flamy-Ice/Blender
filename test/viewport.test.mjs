import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { test } from 'node:test'
import * as Three from 'three'
import ts from 'typescript'

const require = createRequire(import.meta.url)

function loadSource(name, imports = {}) {
  const url = new URL(`../src/${name}`, import.meta.url)
  const source = readFileSync(url, 'utf8').replaceAll('import.meta.url', JSON.stringify(url.href))
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ESNext },
  })
  const exports = {}
  new Function('require', 'exports', outputText)(id => imports[id] ?? require(id), exports)
  return exports
}

const width = 720
const height = 405
const course = loadSource('course.ts')
const questions = loadSource('questions.ts', { './course': course })
const depthDrawing = loadSource('scene-depth.ts')
const drawing = loadSource('scene-drawing.tsx', {
  three: Three, './scene-depth': depthDrawing, './scene-meshes': loadSource('scene-meshes.ts', { three: Three }),
})

function find(node, predicate) {
  if (!node || typeof node !== 'object') return undefined
  if (predicate(node)) return node
  return [node.props?.children].flat(Infinity).map(child => find(child, predicate)).find(Boolean)
}

function hasClass(node, name) {
  return typeof node.props?.className === 'string' && node.props.className.split(/\s+/).includes(name)
}

// Exercise the real viewport event handlers without a browser or a canvas implementation.
function mountViewport(goal, { draft = null, numericScale } = {}) {
  const wrapperSlots = []
  let practiceSlots = []
  let slots
  let activeKey
  let hookIndex = 0
  let effects = []
  let cleanup = []
  let present = true
  let listener
  let outsideMove
  let completions = 0
  let snapshot
  let tree
  const oldWindow = globalThis.window
  const oldInput = globalThis.HTMLInputElement
  const oldButton = globalThis.HTMLButtonElement
  const oldNode = globalThis.Node
  globalThis.HTMLInputElement = class {}
  globalThis.HTMLButtonElement = class {}
  globalThis.Node = class {}
  globalThis.window = {
    addEventListener(type, handler) {
      if (type === 'keydown') listener = handler
      if (type === 'pointermove') outsideMove = handler
    },
    removeEventListener(type, handler) {
      if (type === 'keydown' && listener === handler) listener = undefined
      if (type === 'pointermove' && outsideMove === handler) outsideMove = undefined
    },
  }
  const { SceneExercise } = loadSource('scene-exercise.tsx', {
    react: {
      useState(initial) {
        const index = hookIndex++
        const state = slots
        if (!(index in state)) state[index] = typeof initial === 'function' ? initial() : initial
        return [state[index], value => { state[index] = typeof value === 'function' ? value(state[index]) : value }]
      },
      useRef(initial) {
        const index = hookIndex++
        return slots[index] ??= { current: initial }
      },
      useLayoutEffect(effect) { effects.push(effect) },
    },
    'motion/react': { useIsPresent: () => present },
    './questions': questions,
    './scene-drawing': drawing,
    './exercise-draft': {
      useExerciseDraft: (_, initial, restore) => restore === false ? initial() : draft ?? initial(),
      useSaveExerciseDraft: (_, state) => { snapshot = state },
    },
  })

  const canvas = {
    clientWidth: width,
    clientHeight: height,
    getBoundingClientRect: () => ({ left: 30, top: 50, width, height }),
    setPointerCapture() {},
  }
  const stage = { ...canvas, contains: target => target === canvas, querySelector: () => canvas }
  function render() {
    cleanup.forEach(dispose => dispose())
    effects = []
    slots = wrapperSlots
    hookIndex = 0
    const wrapper = SceneExercise({ goal, numericScale, draftId: goal, done: completions > 0, onComplete: () => completions++ })
    if (activeKey !== wrapper.key) {
      practiceSlots = []
      activeKey = wrapper.key
    }
    slots = practiceSlots
    hookIndex = 0
    tree = wrapper.type(wrapper.props)
    find(tree, node => hasClass(node, 'practice-stage')).props.ref.current = stage
    cleanup = effects.map(effect => effect()).filter(Boolean)
  }
  render()

  const scene = () => find(tree, node => node.type === drawing.SceneDrawing).props
  return {
    scene,
    moveReadout() {
      return find(tree, node => hasClass(node, 'viewport-move-readout'))?.props.children.props.children
    },
    draft: () => snapshot,
    completions: () => completions,
    leave() { present = false; render() },
    key(code, { key = code, deferRender = false, ...modifiers } = {}) {
      let prevented = false
      let stopped = false
      const event = {
        key, code, target: canvas, preventDefault: () => { prevented = true }, stopPropagation: () => { stopped = true }, ...modifiers,
      }
      listener?.(event)
      if (!stopped) tree.props.onKeyDown(event)
      if (!deferRender) render()
      return prevented
    },
    pointer(name, x, y, { type = 'pointermove', deferRender = false, ...options } = {}) {
      scene()[name]({
        type, clientX: x + 30, clientY: y + 50, button: 0, pointerType: 'mouse',
        pointerId: 1, isPrimary: true, currentTarget: canvas, preventDefault() {}, ...options,
      })
      if (!deferRender) render()
    },
    moveOutside(x, y) {
      outsideMove({ clientX: x + 30, clientY: y + 50, target: new Node(), isPrimary: true, pointerType: 'mouse' })
      render()
    },
    pick(id) { scene().onPick(id); render() },
    wheel(deltaY) { scene().onWheel({ deltaY, deltaMode: 0, preventDefault() {} }); render() },
    click(label) {
      const button = find(tree, node => node.type === 'button' && node.props['aria-label'] === label)
      assert.ok(button, label)
      button.props.onClick()
      render()
    },
    menuButton(label) {
      const button = find(tree, node => node.type === 'button' &&
        [node.props.children].flat().some(part => typeof part === 'string' && part.trim() === label))
      assert.ok(button, label)
      button.props.onClick()
      render()
    },
    rename(value) {
      const input = find(tree, node => node.type === 'input')
      assert.ok(input)
      input.props.onChange({ target: { value } })
      render()
    },
    close() {
      cleanup.forEach(dispose => dispose())
      globalThis.window = oldWindow
      globalThis.HTMLInputElement = oldInput
      globalThis.HTMLButtonElement = oldButton
      globalThis.Node = oldNode
    },
  }
}

function pointOnCube(viewport) {
  const { bodies, view } = viewport.scene()
  return drawing.meshScreenVertices(bodies[0], view, width, height).find(vertex => vertex.visible)
}

function boxSelect(viewport, release = 'pointerup') {
  viewport.pointer('onPointerDown', width, height)
  viewport.pointer('onPointerMove', 0, 0)
  viewport.pointer('onPointerUp', 0, 0, { type: release })
}
function clickPoint(viewport, point, modifiers = {}) {
  viewport.pointer('onPointerDown', point.x, point.y, modifiers)
  viewport.pointer('onPointerUp', point.x, point.y, { type: 'pointerup', ...modifiers })
}

test('panning follows screen axes in perspective and orthographic views', () => {
  const body = { x: 0, y: 0, height: 1 }
  for (const ortho of [false, true]) {
    const view = { ...drawing.defaultView, ortho, y: 1, elevation: 0.9 }
    const start = drawing.bodyScreenPosition(body, view, width, height)
    const end = drawing.bodyScreenPosition(body, drawing.panView(view, 60, -35, height), width, height)
    assert.ok(Math.hypot(end.x - start.x - 60, end.y - start.y + 35) < 1e-8)
  }
})

test('mouse distance follows the projected axis, including near end-on views', () => {
  const body = { shape: 'Cube', x: 0, y: 0, scale: 1 }
  const view = { ...drawing.defaultView, y: 1 }
  const start = drawing.meshScreenVertices(body, view, width, height).find(vertex => vertex.visible)
  for (const axis of ['X', 'Y', 'Z']) {
    for (const delta of [2, -2]) {
      const moved = drawing.moveMeshPoint(body, start.id, axis, delta)
      const end = drawing.meshScreenVertices(moved, view, width, height).find(vertex => vertex.id === start.id)
      const distance = drawing.meshPointAxisDistance(body, start.id, axis, view, width, height, end.x - start.x, end.y - start.y)
      assert.ok(Math.abs(distance - delta) < 1e-8, `${axis} ${delta}: ${distance}`)
    }
  }
  const endOn = { ...view, azimuth: Math.PI / 2, elevation: 0, ortho: true }
  assert.ok(drawing.meshPointAxisDistance(body, start.id, 'X', endOn, width, height, 50, 0) > 0)
})

test('a long mouse motion along a near end-on axis cannot send the vertex behind the camera', () => {
  const body = { shape: 'Cube', x: 0, y: 0, scale: 1 }
  const view = { ...drawing.defaultView, azimuth: Math.PI / 2 + 0.02, elevation: 0.02, y: 1 }
  const vertex = drawing.meshScreenVertices(body, view, width, height).find(point => point.visible)
  const distance = drawing.meshPointAxisDistance(body, vertex.id, 'X', view, width, height, 5000, 0)
  assert.ok(Number.isFinite(distance) && distance > 0)
  const moved = drawing.moveMeshPoint(body, vertex.id, 'X', distance)
  assert.ok(drawing.meshScreenVertices(moved, view, width, height).some(point => point.id === vertex.id))
})

test('framing includes deformed vertices on a narrow viewport', () => {
  const body = drawing.moveMeshPoint({ shape: 'Cube', x: 0, y: 0, scale: 1 }, '1,-1,-1', 'X', 12)
  for (const ortho of [false, true]) {
    const aspect = 0.6
    const view = drawing.frameBodies({ ...drawing.defaultView, ortho }, [body], aspect)
    const vertices = drawing.meshScreenVertices(body, view, 300, 500)
    assert.equal(vertices.length, 8)
    assert.ok(vertices.every(vertex => vertex.x > 0 && vertex.x < 300 && vertex.y > 0 && vertex.y < 500))
  }
})

test('all mesh and X-Ray exercises remain eligible for randomization', () => {
  const original = Math.random
  Math.random = () => 0
  try {
    for (const section of questions.lessonSections[2].slice(2)) {
      const ids = section.questions.map(question => question.id)
      const randomized = questions.randomizeSession(section.questions).map(question => question.id)
      assert.notDeepEqual(randomized, ids)
      assert.deepEqual([...randomized].sort(), [...ids].sort())
    }
  } finally { Math.random = original }
})

test('canvas rendering stays finite and grid density is bounded when framing a large deformation', t => {
  const previous = new Map()
  function stub(name, value) {
    previous.set(name, globalThis[name])
    globalThis[name] = value
  }
  t.after(() => { for (const [name, value] of previous) globalThis[name] = value })
  const effects = []
  let frame
  let segments = 0
  let layer
  let axisPath
  stub('window', { devicePixelRatio: 2 })
  stub('requestAnimationFrame', callback => { frame = callback; return 1 })
  stub('cancelAnimationFrame', () => {})
  stub('ResizeObserver', class { observe() {} disconnect() {} })
  stub('Path2D', class {
    points = []
    moveTo(...points) { assert.ok(points.every(Number.isFinite)); this.points.push(points) }
    lineTo(...points) { assert.ok(points.every(Number.isFinite)); this.points.push(points); segments++ }
    closePath() {}
  })
  const context = {
    clearRect() {}, beginPath() {}, moveTo() {}, lineTo() {}, save() {}, restore() {}, setLineDash() {},
    stroke(path) { if (path && this.strokeStyle === '#ff899d') axisPath = path },
    getImageData(_x, _y, width, height) { return { width, height, data: new Uint8ClampedArray(width * height * 4) } },
    putImageData(image) { layer = image },
    fill() {},
    arc(...points) { assert.ok(points.every(Number.isFinite)) },
  }
  const { SceneDrawing } = loadSource('scene-drawing.tsx', {
    three: Three, './scene-meshes': loadSource('scene-meshes.ts', { three: Three }),
    './scene-depth': depthDrawing,
    react: { useRef: current => ({ current }), useLayoutEffect: effect => effects.push(effect) },
  })
  const body = drawing.moveMeshPoint({ shape: 'Cube', x: 0, y: 0, scale: 1, selected: true }, '1,-1,-1', 'Z', 250)
  const view = drawing.frameBodies(drawing.defaultView, [body], width / height)
  const element = SceneDrawing({
    bodies: [body], view, grid: true, editMode: true, vertexState: { xRay: false, selected: [] }, label: 'Cube',
    axisGuide: { axis: 'X', origin: drawing.meshPointPosition(body, '1,-1,-1') },
  })
  element.props.ref.current = {
    clientWidth: width, clientHeight: height, getContext: () => context, addEventListener() {}, removeEventListener() {},
  }
  const cleanup = effects.map(effect => effect()).filter(Boolean)
  try {
    frame()
    assert.ok(layer.data.some((value, index) => index % 4 === 3 && value === 255))
    assert.ok(segments < 3000)
    const [[x1, y1], [x2, y2]] = axisPath.points
    const origin = drawing.bodyScreenPosition({ x: 0, y: 0, height: 0 }, view, width * 2, height * 2)
    const vertex = drawing.meshScreenVertices(body, view, width * 2, height * 2).find(point => point.id === '1,-1,-1')
    const [x, y, z] = drawing.meshPointPosition(body, '1,-1,-1')
    const alongGlobalX = drawing.bodyScreenPosition({ x: x + 5, y: z, height: y }, view, width * 2, height * 2)
    const distanceToLine = point => Math.abs((x2 - x1) * (y1 - point.y) - (x1 - point.x) * (y2 - y1)) / Math.hypot(x2 - x1, y2 - y1)
    assert.ok(distanceToLine(vertex) < 1e-8)
    assert.ok(distanceToLine(alongGlobalX) < 1e-8)
    assert.ok(distanceToLine(origin) > 1)
  } finally { cleanup.forEach(dispose => dispose()) }
})

test('overlapping faces use pixel depth independently of their drawing order', () => {
  const { rasterizeFace } = depthDrawing
  const rear = [{ x: 0, y: 0, z: 0.4 }, { x: 8, y: 0, z: 0.4 }, { x: 0, y: 8, z: 0.4 }]
  const angled = [{ x: 0, y: 0, z: 0.1 }, { x: 8, y: 0, z: 0.8 }, { x: 0, y: 8, z: 0.1 }]
  const colors = [[240, 160, 80], [95, 95, 95]]
  for (const order of [[0, 1], [1, 0]]) {
    const image = { width: 8, height: 8, data: new Uint8ClampedArray(8 * 8 * 4) }
    const depth = new Float32Array(64).fill(Infinity)
    for (const index of order) rasterizeFace([rear, angled][index], depth, image, colors[index])
    assert.deepEqual([...image.data.slice(0, 3)], colors[1])
    assert.deepEqual([...image.data.slice(5 * 4, 5 * 4 + 3)], colors[0])
  }
})

test('a viewpoint task also supports object movement and mesh editing without grading either', t => {
  const viewport = mountViewport('front')
  t.after(viewport.close)
  viewport.pick(1)
  const start = viewport.draft().bodies[0].x
  viewport.key('KeyG')
  viewport.key('KeyX')
  viewport.key('Digit2', { key: '2' })
  viewport.key('Enter')
  assert.equal(viewport.draft().bodies[0].x, start + 2)
  viewport.key('Tab')
  viewport.key('Alt', { altKey: true })
  viewport.key('KeyA')
  assert.equal(viewport.draft().selectedVertices.length, 8)
  viewport.key('KeyS')
  viewport.key('Digit2', { key: '2' })
  viewport.key('Enter')
  assert.equal(viewport.draft().bodies[0].scale, 1)
  assert.equal(Object.keys(viewport.draft().bodies[0].vertexOffsets).length, 8)
  viewport.key('KeyA', { shiftKey: true })
  viewport.menuButton('Mesh')
  viewport.menuButton('Plane')
  assert.equal(viewport.draft().bodies.length, 2)
  assert.equal(viewport.draft().bodies[0].mesh.length, 7)
  viewport.key('KeyX')
  viewport.key('Enter')
  assert.equal(viewport.draft().bodies[0].mesh.length, 6)
  assert.equal(viewport.completions(), 0)
  viewport.key('Numpad1')
  assert.equal(viewport.completions(), 1)
})

test('the move readout shows the signed input and active global axis', t => {
  const viewport = mountViewport('move-vertex-Y')
  t.after(viewport.close)
  clickPoint(viewport, pointOnCube(viewport))
  viewport.key('KeyG')
  viewport.key('KeyY')
  assert.match(viewport.moveReadout().join(''), /0\.0000.*globalna oś Y/)
  for (const [code, key] of [['Minus', '-'], ['Digit2', '2'], ['Comma', ','], ['Digit5', '5']]) {
    viewport.key(code, { key })
  }
  assert.match(viewport.moveReadout().join(''), /-2,5.*globalna oś Y/)
  viewport.key('Escape')
  assert.equal(viewport.moveReadout(), undefined)
})

test('a mesh movement task also supports adding and renaming an object', t => {
  const viewport = mountViewport('move-vertex-Y')
  t.after(viewport.close)
  viewport.key('Tab')
  viewport.key('KeyA', { shiftKey: true })
  viewport.menuButton('Mesh')
  viewport.menuButton('Cone')
  viewport.key('F2')
  viewport.rename('Stożek')
  viewport.key('Enter')
  assert.equal(viewport.draft().bodies.at(-1).name, 'Stożek')
  viewport.key('Tab')
  const point = pointOnCube(viewport)
  assert.ok(point)
  assert.equal(viewport.completions(), 0)
})

test('a touch orbit cannot accidentally answer a selection question', t => {
  const viewport = mountViewport('select')
  t.after(viewport.close)
  viewport.pointer('onPointerDown', 150, 100, { pointerType: 'touch' })
  viewport.pointer('onPointerMove', 220, 100, { pointerType: 'touch' })
  viewport.pointer('onPointerUp', 220, 100, { pointerType: 'touch', type: 'pointerup' })
  viewport.pick(1)
  assert.equal(viewport.completions(), 0)
  viewport.pointer('onPointerDown', 220, 100, { pointerType: 'touch' })
  viewport.pointer('onPointerUp', 220, 100, { pointerType: 'touch', type: 'pointerup' })
  viewport.pick(1)
  assert.equal(viewport.completions(), 1)
})

test('a canceled orbit and unrelated touch cannot answer an orbit question', t => {
  const viewport = mountViewport('orbit')
  t.after(viewport.close)
  viewport.pointer('onPointerDown', 120, 100, { button: 1 })
  viewport.pointer('onPointerMove', 140, 100, { pointerId: 2, isPrimary: false })
  viewport.pointer('onPointerUp', 140, 100, { type: 'pointerup', pointerId: 2 })
  assert.equal(viewport.scene().view.azimuth, drawing.defaultView.azimuth)
  viewport.pointer('onPointerMove', 160, 100)
  viewport.pointer('onPointerUp', 160, 100, { type: 'lostpointercapture' })
  assert.equal(viewport.completions(), 0)
  viewport.pointer('onPointerDown', 120, 100, { button: 1 })
  viewport.pointer('onPointerMove', 160, 100)
  viewport.pointer('onPointerUp', 160, 100, { type: 'pointerup' })
  assert.equal(viewport.completions(), 1)
})

test('scale keeps its selection during the operation and accepts numpad Enter', t => {
  const viewport = mountViewport('scale', { numericScale: 1.5 })
  t.after(viewport.close)
  viewport.key('KeyS', { key: 's' })
  viewport.key('KeyX', { key: 'x' })
  assert.equal(viewport.draft().menu, 'scale')
  for (const digit of ['1', ',', '.', '5']) viewport.key(digit)
  assert.equal(viewport.draft().input, '1,5')
  viewport.key('NumpadEnter', { key: 'Enter' })
  assert.equal(viewport.completions(), 1)
  assert.equal(viewport.draft().bodies[0].scale, 1.5)
  viewport.key('KeyZ', { ctrlKey: true })
  assert.equal(viewport.draft().bodies[0].scale, 1)
})

const shortcutChecks = [
  ['front', 'Numpad1', {}, viewport => assert.equal(viewport.scene().view.azimuth, 0)],
  ['right', 'Numpad3', {}, viewport => assert.equal(viewport.scene().view.azimuth, Math.PI / 2)],
  ['top', 'Numpad7', {}, viewport => assert.ok(viewport.scene().view.elevation > 1.55)],
  ['projection', 'Numpad5', {}, viewport => assert.equal(viewport.scene().view.ortho, true)],
  ['frame', 'NumpadDecimal', {}, viewport => assert.ok(Math.abs(viewport.scene().view.x - viewport.draft().bodies[0].x) < 1e-8)],
  ['home', 'Home', {}, viewport => assert.notEqual(viewport.scene().view.x, -3)],
  ['all', 'KeyA', {}, viewport => assert.ok(viewport.draft().bodies.every(body => body.selected))],
  ['none', 'KeyA', { altKey: true }, viewport => assert.ok(viewport.draft().bodies.every(body => !body.selected))],
  ['item', 'KeyN', {}, viewport => assert.equal(viewport.draft().item, true)],
  ['reset', 'KeyC', { shiftKey: true }, viewport => assert.deepEqual(viewport.draft().cursor, [0, 0])],
  ['undo', 'KeyZ', { ctrlKey: true }, viewport => assert.equal(viewport.draft().bodies[0].scale, 1)],
  ['save', 'KeyS', { ctrlKey: true }],
  ['confirm', 'Enter', {}, viewport => assert.equal(viewport.draft().bodies[0].scale, 1.4)],
  ['cancel', 'Escape', {}, viewport => assert.equal(viewport.draft().bodies[0].scale, 1)],
]
for (const [goal, shortcut, modifiers, check] of shortcutChecks) {
  test(`lesson 1 shortcut: ${goal}`, t => {
    const viewport = mountViewport(goal)
    t.after(viewport.close)
    assert.equal(viewport.key(shortcut, modifiers), true)
    assert.equal(viewport.completions(), 1)
    check?.(viewport)
  })
}

for (const goal of ['add', 'delete', 'rename', 'context', 'pan', 'zoom']) {
  test(`lesson 1 viewport interaction: ${goal}`, t => {
    const viewport = mountViewport(goal)
    t.after(viewport.close)
    if (goal === 'add') {
      const cursor = viewport.draft().cursor
      viewport.key('KeyA', { shiftKey: true })
      viewport.menuButton('Mesh')
      viewport.menuButton('UV Sphere')
      assert.ok(viewport.draft().bodies.some(body => body.shape === 'UV Sphere'))
      assert.deepEqual(viewport.draft().cursor, cursor)
    }
    if (goal === 'delete') {
      viewport.key('KeyX')
      viewport.key('Enter')
      assert.equal(viewport.draft().bodies.some(body => body.shape === 'Cube'), false)
    }
    if (goal === 'rename') {
      viewport.key('F2')
      viewport.key('Enter')
      assert.equal(viewport.completions(), 0)
      viewport.rename('Nowa kostka')
      viewport.key('Enter')
      assert.equal(viewport.draft().bodies[0].name, 'Nowa kostka')
    }
    if (goal === 'context') viewport.scene().onContextMenu({ preventDefault() {} })
    if (goal === 'pan') {
      viewport.pointer('onPointerDown', 150, 100, { button: 1, shiftKey: true })
      viewport.pointer('onPointerMove', 150, 145)
      viewport.pointer('onPointerUp', 150, 145, { type: 'pointerup' })
      assert.notEqual(viewport.scene().view.y, drawing.defaultView.y)
      assert.equal(viewport.scene().view.azimuth, drawing.defaultView.azimuth)
    }
    if (goal === 'zoom') {
      viewport.wheel(-120)
      assert.ok(viewport.scene().view.distance < drawing.defaultView.distance)
    }
    assert.equal(viewport.completions(), 1)
  })
}

test('Tab works repeatedly after grading and stops when the viewport exits', t => {
  const viewport = mountViewport('enter-edit-mode')
  t.after(viewport.close)
  for (let index = 0; index < 6; index++) {
    assert.equal(viewport.key('Tab'), true)
    assert.equal(viewport.scene().editMode, index % 2 === 0)
    assert.equal(viewport.completions(), 1)
  }
  viewport.leave()
  assert.equal(viewport.key('Tab'), false)
})

test('reset restores the scene after grading without grading a second time', t => {
  const viewport = mountViewport('enter-edit-mode')
  t.after(viewport.close)
  viewport.key('Tab')
  assert.equal(viewport.scene().editMode, true)
  assert.equal(viewport.completions(), 1)
  viewport.click('Przywróć scenę')
  assert.equal(viewport.scene().editMode, false)
  viewport.key('Tab')
  assert.equal(viewport.scene().editMode, true)
  assert.equal(viewport.completions(), 1)
})

test('mesh selection shortcuts select the correct mode without answering for a wrong mode', t => {
  const viewport = mountViewport('mesh-face')
  t.after(viewport.close)
  viewport.key('Digit2', { key: '2' })
  assert.equal(viewport.scene().selectionMode, 'edge')
  assert.equal(viewport.completions(), 0)
  viewport.click('Face Select')
  assert.equal(viewport.scene().selectionMode, 'face')
  assert.equal(viewport.completions(), 1)
})

test('lesson 2 shortcut topic contains one practical exercise for each key or axis', () => {
  const topic = questions.lessonSections[2].at(-1)
  assert.equal(topic.title, 'Skróty')
  assert.equal(topic.number, 6)
  assert.deepEqual(topic.questions.map(question => question.action), [
    'shortcut-tab', 'shortcut-select-vertex', 'shortcut-select-edge', 'shortcut-select-face', 'shortcut-extend-selection',
    'shortcut-box-select', 'shortcut-xray', 'shortcut-grab', 'shortcut-grab-X', 'shortcut-grab-Y', 'shortcut-grab-Z',
  ])
})

test('whole lessons omit repeated tasks while keeping distinct practice and topic quizzes', () => {
  const first = questions.wholeLessonQuestions(1)
  const firstActions = first.filter(question => question.kind === 'scene').map(question => question.action)
  assert.equal(firstActions.length, new Set(firstActions).size)
  assert.equal(first.find(question => question.action === 'scale').numericScale, 1.5)
  assert.ok(first.some(question => question.kind === 'region' && question.target === 'viewport'))
  assert.equal(first.filter(question => ['l01-viewport', 'l01-ui-viewport'].includes(question.id)).length, 1)
  assert.equal(first.filter(question => ['l01-location', 'l01-item-location'].includes(question.id)).length, 1)

  const second = questions.wholeLessonQuestions(2)
  assert.deepEqual(second.filter(question => question.action?.startsWith('shortcut-')).map(question => question.action), [
    'shortcut-extend-selection', 'shortcut-box-select', 'shortcut-grab',
  ])
  for (const action of ['enter-edit-mode', 'enter-object-mode', 'mesh-vertex', 'xray-enable', 'xray-visible', 'xray-all', 'move-vertex-X', 'move-vertex-X-2']) {
    assert.ok(second.some(question => question.action === action), action)
  }
})

test('renaming the cube in Edit Mode completes the rename exercise', t => {
  const viewport = mountViewport('rename')
  t.after(viewport.close)
  viewport.pick(2)
  viewport.key('F2')
  viewport.rename('Inny stożek')
  viewport.key('Enter')
  assert.equal(viewport.completions(), 0)
  viewport.pick(1)
  viewport.key('Tab')
  assert.equal(viewport.scene().editMode, true)
  viewport.key('F2')
  viewport.rename('Nowa kostka')
  viewport.key('Enter')
  assert.equal(viewport.draft().bodies[0].name, 'Nowa kostka')
  assert.equal(viewport.completions(), 1)
})

test('only Alt+A clears the selection during the lesson 1 deselect exercise', t => {
  const viewport = mountViewport('none')
  t.after(viewport.close)
  viewport.pick(null)
  assert.ok(viewport.draft().bodies.every(body => body.selected))
  assert.equal(viewport.completions(), 0)
  viewport.key('KeyA', { altKey: true })
  assert.ok(viewport.draft().bodies.every(body => !body.selected))
  assert.equal(viewport.completions(), 1)
})

test('the Tab shortcut exercise distinguishes keyboard use from the toolbar', t => {
  const viewport = mountViewport('shortcut-tab')
  t.after(viewport.close)
  viewport.menuButton('Object Mode')
  assert.equal(viewport.scene().editMode, true)
  assert.equal(viewport.completions(), 0)
  viewport.key('Tab')
  viewport.key('Tab')
  assert.equal(viewport.completions(), 1)
})

test('the Alt+Z shortcut exercise requires an actual key press', t => {
  const viewport = mountViewport('shortcut-xray')
  t.after(viewport.close)
  viewport.click('X-Ray')
  assert.equal(viewport.scene().vertexState.xRay, true)
  assert.equal(viewport.completions(), 0)
  viewport.key('KeyZ', { altKey: true })
  viewport.key('KeyZ', { altKey: true })
  assert.equal(viewport.completions(), 1)
})

for (const [mode, index] of questions.meshSelectionModes.map((mode, index) => [mode, index + 1])) {
  test(`the selection shortcut requires Digit${index} for ${mode}`, t => {
    const viewport = mountViewport(`shortcut-select-${mode}`)
    t.after(viewport.close)
    viewport.click({ vertex: 'Vertex Select', edge: 'Edge Select', face: 'Face Select' }[mode])
    assert.equal(viewport.completions(), 0)
    viewport.key(`Numpad${index}`, { key: String(index) })
    assert.equal(viewport.completions(), 0)
    viewport.key(`Digit${index}`, { key: String(index) })
    assert.equal(viewport.completions(), 1)
  })
}

test('Shift+LMB must extend an existing vertex selection', t => {
  const viewport = mountViewport('shortcut-extend-selection')
  t.after(viewport.close)
  const { bodies, view } = viewport.scene()
  const [first, second] = drawing.meshScreenVertices(bodies[0], view, width, height).filter(vertex => vertex.visible)
  clickPoint(viewport, first, { shiftKey: true })
  assert.equal(viewport.completions(), 0)
  clickPoint(viewport, second)
  assert.deepEqual(viewport.draft().selectedVertices, [second.id])
  clickPoint(viewport, first, { shiftKey: true })
  assert.deepEqual(viewport.draft().selectedVertices, [second.id, first.id])
  assert.equal(viewport.completions(), 1)
})

test('Box Select must be armed with B and draw a box that selects geometry', t => {
  const viewport = mountViewport('shortcut-box-select')
  t.after(viewport.close)
  boxSelect(viewport)
  assert.ok(viewport.draft().selectedVertices.length)
  assert.equal(viewport.completions(), 0)
  viewport.key('KeyB')
  viewport.key('Escape')
  boxSelect(viewport)
  assert.equal(viewport.completions(), 0)
  viewport.key('KeyB')
  boxSelect(viewport)
  assert.equal(viewport.completions(), 1)
})

for (const axis of [null, 'X', 'Y', 'Z']) {
  test(`G shortcut exercise grades the requested ${axis || 'free'} movement`, t => {
    const viewport = mountViewport(axis ? `shortcut-grab-${axis}` : 'shortcut-grab')
    t.after(viewport.close)
    const point = pointOnCube(viewport)
    clickPoint(viewport, point)
    viewport.key('KeyG')
    if (axis) {
      viewport.key(`Key${axis}`)
      viewport.key('Digit2', { key: '2' })
    } else viewport.pointer('onPointerMove', point.x + 30, point.y - 20)
    assert.equal(viewport.completions(), 0)
    viewport.key('Enter')
    assert.equal(viewport.completions(), 1)
  })
}

for (const xRayFirst of [false, true]) {
  test(`Edit Mode and X-Ray may be enabled in either order (X-Ray first: ${xRayFirst})`, t => {
    const viewport = mountViewport('xray-enable')
    t.after(viewport.close)
    const xRay = () => viewport.key('KeyZ', { key: 'z', altKey: true })
    const edit = () => viewport.key('Tab')
    const steps = xRayFirst ? [xRay, edit] : [edit, xRay]
    steps[0]()
    assert.equal(viewport.completions(), 0)
    steps[1]()
    assert.equal(viewport.scene().editMode, true)
    assert.equal(viewport.scene().vertexState.xRay, true)
    assert.equal(viewport.completions(), 1)
  })
}

for (const [goal, target] of [['xray-visible', 7], ['xray-all', 8]]) {
  test(`${goal} requires the right X-Ray state and ignores canceled selection`, t => {
    const viewport = mountViewport(goal)
    t.after(viewport.close)
    const view = viewport.scene().view
    viewport.wheel(-120)
    viewport.pointer('onPointerDown', 20, 20, { button: 1 })
    viewport.pointer('onPointerMove', 240, 240)
    viewport.pointer('onPointerUp', 240, 240, { type: 'pointerup' })
    assert.notDeepEqual(viewport.scene().view, view)
    viewport.wheel(120)
    const { bodies, view: rotatedView } = viewport.scene()
    const visible = drawing.meshScreenVertices(bodies[0], rotatedView, width, height).filter(vertex => vertex.visible).length
    boxSelect(viewport, 'lostpointercapture')
    assert.equal(viewport.draft().selectedVertices.length, 0)
    if (target === 7) viewport.click('X-Ray')
    boxSelect(viewport)
    assert.equal(viewport.draft().selectedVertices.length, target === 7 ? 8 : visible)
    assert.equal(viewport.completions(), 0)
    viewport.click('X-Ray')
    boxSelect(viewport)
    assert.equal(viewport.draft().selectedVertices.length, target === 7 ? visible : 8)
    assert.equal(viewport.completions(), 1)
  })
}

test('free movement changes geometry without grading, and Escape and Ctrl+Z work', t => {
  const viewport = mountViewport('move-vertex-X-2')
  t.after(viewport.close)
  const start = pointOnCube(viewport)
  clickPoint(viewport, start)
  viewport.key('KeyG')
  viewport.pointer('onPointerMove', start.x + 50, start.y - 30)
  const preview = viewport.scene().bodies[0].vertexOffsets
  assert.ok(preview[start.id].some(value => value !== 0))
  assert.equal(viewport.draft().bodies[0].vertexOffsets, undefined)
  viewport.key('Escape')
  assert.equal(viewport.scene().bodies[0].vertexOffsets, undefined)
  clickPoint(viewport, start)
  viewport.key('KeyG')
  viewport.pointer('onPointerMove', start.x + 50, start.y - 30)
  viewport.key('Enter')
  assert.deepEqual(viewport.draft().bodies[0].vertexOffsets, preview)
  assert.equal(viewport.completions(), 0)
  viewport.key('KeyZ', { ctrlKey: true })
  assert.equal(viewport.scene().bodies[0].vertexOffsets, undefined)
  viewport.key('KeyG')
  viewport.key('KeyX')
  viewport.key('Digit2', { key: '2' })
  viewport.key('NumpadEnter')
  assert.equal(viewport.completions(), 1)
  assert.deepEqual(viewport.draft().bodies[0].vertexOffsets[start.id], [2, 0, 0])
})

test('restoring an active move keeps its preview on the first pointer event', () => {
  const before = mountViewport('move-vertex-Z')
  const start = pointOnCube(before)
  clickPoint(before, start)
  before.key('KeyG')
  before.pointer('onPointerMove', start.x + 50, start.y - 30)
  const draft = before.draft()
  const preview = before.scene().bodies[0].vertexOffsets
  before.close()
  const restored = mountViewport('move-vertex-Z', { draft })
  try {
    restored.pointer('onPointerMove', 10, 10)
    assert.deepEqual(restored.scene().bodies[0].vertexOffsets, preview)
    restored.pointer('onPointerMove', 10, 10)
    assert.deepEqual(restored.scene().bodies[0].vertexOffsets, preview)
  } finally { restored.close() }
})

test('switching from free G to an axis preserves the component on that axis', t => {
  const viewport = mountViewport('move-vertex-X')
  t.after(viewport.close)
  const point = pointOnCube(viewport)
  clickPoint(viewport, point)
  viewport.key('KeyG')
  viewport.pointer('onPointerMove', point.x + 60, point.y - 30)
  const [x] = viewport.scene().bodies[0].vertexOffsets[point.id]
  assert.ok(Math.abs(x) > 0.1)
  viewport.key('KeyX')
  assert.deepEqual(viewport.scene().bodies[0].vertexOffsets[point.id], [x, 0, 0])
  viewport.key('KeyX')
  assert.deepEqual(viewport.scene().bodies[0].vertexOffsets[point.id], [x, 0, 0])
  viewport.key('Enter')
  assert.equal(viewport.completions(), 0)
})

test('the guide follows the selected axis and disappears on cancel or confirm', t => {
  const viewport = mountViewport('move-vertex-X')
  t.after(viewport.close)
  const point = pointOnCube(viewport)
  const origin = drawing.meshPointPosition(viewport.scene().bodies[0], point.id)
  clickPoint(viewport, point)
  viewport.key('KeyG')
  assert.equal(viewport.scene().axisGuide, undefined)
  for (const axis of ['X', 'Y', 'Z']) {
    viewport.key(`Key${axis}`)
    assert.deepEqual(viewport.scene().axisGuide, { axis, origin })
  }
  viewport.key('Escape')
  assert.equal(viewport.scene().axisGuide, undefined)
  viewport.key('KeyG')
  viewport.key('KeyX')
  viewport.key('Digit2', { key: '2' })
  assert.deepEqual(viewport.scene().axisGuide, { axis: 'X', origin })
  viewport.key('Enter')
  assert.equal(viewport.scene().axisGuide, undefined)
  assert.equal(viewport.completions(), 1)
})

test('fast G, axis, distance and Enter work before React updates the preview', t => {
  const viewport = mountViewport('move-vertex-X-2')
  t.after(viewport.close)
  const point = pointOnCube(viewport)
  clickPoint(viewport, point)
  viewport.key('KeyG', { deferRender: true })
  viewport.key('KeyX', { deferRender: true })
  viewport.key('Digit2', { key: '2', deferRender: true })
  viewport.key('Enter')
  assert.deepEqual(viewport.draft().bodies[0].vertexOffsets[point.id], [2, 0, 0])
  assert.equal(viewport.completions(), 1)
})

test('confirmation uses the final pointer position without waiting for a render', t => {
  const viewport = mountViewport('move-vertex-Z')
  t.after(viewport.close)
  const point = pointOnCube(viewport)
  clickPoint(viewport, point)
  viewport.key('KeyG')
  viewport.pointer('onPointerMove', point.x + 45, point.y, { deferRender: true })
  viewport.key('Enter')
  const moved = viewport.draft().bodies[0]
  const end = drawing.meshScreenVertices(moved, viewport.scene().view, width, height).find(vertex => vertex.id === point.id)
  assert.ok(Math.abs(end.x - point.x - 45) < 1e-8)
  assert.equal(viewport.completions(), 0)
})

test('incomplete numeric input preserves the preview, and Ctrl+Z cancels only the active move', t => {
  const viewport = mountViewport('move-vertex-Z')
  t.after(viewport.close)
  const point = pointOnCube(viewport)
  clickPoint(viewport, point)
  viewport.key('KeyG')
  viewport.key('KeyX')
  viewport.pointer('onPointerMove', point.x + 40, point.y - 25)
  const preview = viewport.scene().bodies[0].vertexOffsets
  viewport.key('Minus', { key: '-' })
  assert.deepEqual(viewport.scene().bodies[0].vertexOffsets, preview)
  viewport.key('Enter')
  assert.ok(viewport.draft().vertexMove)
  viewport.key('KeyZ', { ctrlKey: true })
  assert.equal(viewport.draft().vertexMove, null)
  assert.equal(viewport.draft().bodies[0].vertexOffsets, undefined)
})

test('free movement follows the cursor outside the viewport and frames the result on confirmation', t => {
  const viewport = mountViewport('move-vertex-X-2')
  t.after(viewport.close)
  const point = pointOnCube(viewport)
  clickPoint(viewport, point)
  viewport.key('KeyG')
  viewport.moveOutside(width + 150, -40)
  const oldView = viewport.scene().view
  const preview = drawing.meshScreenVertices(viewport.scene().bodies[0], oldView, width, height)
    .find(vertex => vertex.id === point.id)
  assert.ok(Math.abs(preview.x - width - 150) < 1e-8)
  viewport.key('Enter')
  const reframed = viewport.scene().view
  assert.notDeepEqual(reframed, oldView)
  const vertices = drawing.meshScreenVertices(viewport.scene().bodies[0], reframed, width, height)
  assert.ok(vertices.every(vertex => vertex.x >= 0 && vertex.x <= width && vertex.y >= 0 && vertex.y <= height))
  assert.equal(viewport.completions(), 0)
})

test('scene drafts save after idle time and immediately when the page becomes hidden', t => {
  const oldWindow = globalThis.window
  const oldDocument = globalThis.document
  const oldStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  const values = new Map(), events = new Map()
  let timer
  let cleanup
  globalThis.window = {
    addEventListener: (name, callback) => events.set(name, callback),
    removeEventListener: name => events.delete(name),
    setTimeout(callback) { timer = callback; return 1 },
    clearTimeout() { timer = undefined },
  }
  globalThis.document = {
    addEventListener: (name, callback) => events.set(name, callback),
    removeEventListener: name => events.delete(name),
    visibilityState: 'visible',
  }
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true, value: { getItem: key => values.get(key), setItem: (key, value) => values.set(key, value) },
  })
  t.after(() => {
    cleanup?.()
    globalThis.document = oldDocument
    globalThis.window = oldWindow
    if (oldStorage) Object.defineProperty(globalThis, 'localStorage', oldStorage)
    else delete globalThis.localStorage
  })
  const draft = loadSource('exercise-draft.ts', {
    react: { useLayoutEffect: effect => { cleanup = effect() }, useState: initial => [initial()] },
  })
  draft.useSaveExerciseDraft('scene', { editMode: true })
  assert.equal(values.size, 0)
  timer()
  assert.deepEqual(draft.useExerciseDraft('scene', () => null), { editMode: true })
  cleanup()
  draft.useSaveExerciseDraft('scene', { editMode: false })
  globalThis.document.visibilityState = 'hidden'
  events.get('visibilitychange')()
  assert.deepEqual(draft.useExerciseDraft('scene', () => null), { editMode: false })
  assert.equal(draft.useExerciseDraft('another-scene', () => 'initial'), 'initial')
  cleanup()
  assert.equal(events.size, 0)
})

for (const kind of ['choice', 'region']) {
  test(`interface quiz shares navigation, progress, card and feedback (${kind})`, t => {
    const mainSlots = []
    const visualSlots = []
    let slots, index
    const react = {
      useState(initial) {
        const key = index++
        const state = slots
        if (!(key in state)) state[key] = typeof initial === 'function' ? initial() : initial
        return [state[key], value => { state[key] = typeof value === 'function' ? value(state[key]) : value }]
      },
      useRef(initial) {
        const key = index++
        return slots[key] ??= { current: initial }
      },
      useEffect() {},
      useLayoutEffect() {},
    }
    const question = questions.lessonSections[1][2].questions.find(item => item.kind === kind)
    const topic = { ...questions.lessonSections[1][2], questions: [question] }
    const oldDocument = globalThis.document
    const oldStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
    globalThis.document = { getElementById: () => ({}) }
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: {
        getItem: key => key === 'blender-na-pamiec-view-v1' ? JSON.stringify({
          page: 'session', index: 0, answers: [],
          session: { items: [question], setId: 'lesson-1-section-3', name: 'Interfejs Blendera' },
        }) : null,
      },
    })
    t.after(() => {
      globalThis.document = oldDocument
      if (oldStorage) Object.defineProperty(globalThis, 'localStorage', oldStorage)
      else delete globalThis.localStorage
    })
    const visual = loadSource('visual-exercises.tsx', {
      react, './questions': questions, './scene-drawing': drawing,
      './exercise-draft': { useExerciseDraft: (_, initial) => initial(), useSaveExerciseDraft() {} },
    })
    let root
    loadSource('main.tsx', {
      react, './course': course, './style.css': {},
      './questions': { ...questions, lessonSections: { 1: [topic] }, randomizeSession: items => items },
      './scene-exercise': {}, './visual-exercises': visual,
      'react-dom/client': { createRoot: () => ({ render(element) { root = element } }) },
      'motion/react': {
        AnimatePresence: 'motion-presence', MotionConfig: 'motion-config', useReducedMotion: () => true,
        motion: new Proxy({}, { get: (_, tag) => tag }),
      },
    })
    function render() {
      slots = mainSlots
      index = 0
      return root.type(root.props)
    }
    function byClass(tree, name) { return find(tree, node => hasClass(node, name)) }
    let tree = render()
    // A legacy saved quiz is ignored. Open the topic from the start screen.
    assert.ok(find(tree, node => node.props?.['data-page'] === 'home'))
    byClass(tree, 'nav-blender').props.onClick()
    byClass(render(), 'catalog-row').props.onClick()
    byClass(render(), 'catalog-row').props.onClick()
    find(render(), node => node.props?.['aria-label'] === 'Rozpocznij temat: Interfejs Blendera').props.onClick()
    tree = render()
    assert.ok(byClass(tree, 'quiz-back'))
    assert.equal(byClass(tree, 'progress-track').props['aria-valuenow'], 0)
    assert.ok(hasClass(byClass(tree, 'question'), 'panel'))
    assert.equal(byClass(tree, 'feedback-open'), undefined)

    if (kind === 'choice') {
      const options = byClass(tree, 'options').props.children
      assert.equal(options.length, 4)
      assert.ok(options.every(option => !option.props.disabled))
      options[question.answer].props.onClick()
      byClass(render(), 'quiz-actions').props.children[1].props.onClick()
    } else {
      const diagram = find(tree, node => node.type === visual.InterfaceExercise)
      slots = visualSlots
      index = 0
      const region = byClass(diagram.type(diagram.props), `sketch-${question.target}`)
      assert.equal(region.props.disabled, false)
      region.props.onClick()
    }

    tree = render()
    assert.ok(byClass(tree, 'quiz-back'))
    assert.equal(byClass(tree, 'progress-track').props['aria-valuenow'], 1)
    assert.ok(byClass(tree, 'feedback-correct'))
    assert.ok(byClass(tree, 'quiz-actions'))
    if (kind === 'choice') {
      assert.ok(byClass(tree, 'options').props.children.every(option => option.props.disabled))
    } else {
      const diagram = find(tree, node => node.type === visual.InterfaceExercise)
      slots = visualSlots
      index = 0
      assert.equal(byClass(diagram.type(diagram.props), 'region-right').props.disabled, true)
    }
  })
}
