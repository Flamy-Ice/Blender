import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { test } from 'node:test'
import * as Three from 'three'
import ts from 'typescript'

const require = createRequire(import.meta.url)

const sourceRoot = new URL('../src/', import.meta.url)
const compiledSources = new Map()

function loadSource(name, imports = {}) {
  const modules = new Map()
  function load(url) {
    if (modules.has(url.href)) return modules.get(url.href)
    if (!compiledSources.has(url.href)) {
      const source = readFileSync(url, 'utf8').replaceAll('import.meta.url', JSON.stringify(url.href))
      const { outputText } = ts.transpileModule(source, {
        compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ESNext },
      })
      compiledSources.set(url.href, new Function('require', 'exports', outputText))
    }
    const exports = {}
    modules.set(url.href, exports)
    compiledSources.get(url.href)(id => {
      if (Object.hasOwn(imports, id)) return imports[id]
      if (id === 'three') return Three
      if (!id.startsWith('.')) return require(id)
      const source = ['.ts', '.tsx', '/index.ts'].map(suffix => new URL(id + suffix, url)).find(existsSync)
      if (!source) throw new Error(`Missing source ${id} from ${url.href}`)
      return load(source)
    }, exports)
    return exports
  }
  return load(new URL(name, sourceRoot))
}

const width = 720
const height = 405
const course = loadSource('course/catalog.ts')
const depthDrawing = loadSource('simulator/scene/depth.ts')
const questions = {
  lessonSections: Object.fromEntries([...course.lessonsByNumber]
    .filter(([, { lesson }]) => lesson.topics.length).map(([number, { lesson }]) => [number, lesson.topics])),
  ...loadSource('course/lesson-questions.ts'),
  ...loadSource('quiz/session.ts'),
  ...loadSource('simulator/exercises/goals.ts'),
  ...loadSource('simulator/scene/types.ts'),
}
const drawing = {
  ...loadSource('simulator/scene/scene-drawing.tsx'),
  ...loadSource('simulator/scene/model.ts'),
  ...loadSource('simulator/scene/camera.ts'),
  ...loadSource('simulator/scene/movement-projection.ts'),
  ...loadSource('simulator/scene/mesh-selection.ts'),
  ...loadSource('simulator/commands/transforms.ts'),
  ...loadSource('simulator/commands/snapping.ts'),
  ...loadSource('simulator/commands/origin.ts'),
}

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
  const { SceneExercise } = loadSource('simulator/viewport/scene-exercise.tsx', {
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
    '../scene/scene-drawing': drawing,
    '../../quiz/exercise-draft': {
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
    outliner(command, ...args) {
      const { outliner } = tree.props
      if (command) { outliner.props[command](...args); render() }
      return tree.props.outliner.props
    },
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
      if (!stopped) find(tree, node => hasClass(node, 'practice-scene')).props.onKeyDown(event)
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
    pick(id, options) { scene().onPick(id, options); render() },
    contextMenu() { scene().onContextMenu({ preventDefault() {} }); render() },
    wheel(deltaY) { scene().onWheel({ deltaY, deltaMode: 0, preventDefault() {} }); render() },
    click(label) {
      const button = find(tree, node => node.type === 'button' && node.props['aria-label'] === label)
      assert.ok(button, label)
      button.props.onClick()
      render()
    },
    menuButton(label) {
      const byLabel = node => node.type === 'button' &&
        [node.props.children].flat().some(part => typeof part === 'string' && part.trim() === label)
      const popup = find(tree, node => hasClass(node, 'viewport-popup'))
      const button = find(popup, byLabel) ?? find(tree, byLabel)
      assert.ok(button, label)
      button.props.onClick()
      render()
    },
    setItemValue(label, value) {
      const panel = find(tree, node => typeof node.type === 'function' && node.props?.onSetTransform)
      assert.ok(panel)
      const content = panel.type(panel.props)
      assert.ok(hasClass(content, 'practice-item'))
      const input = find(content, node => node.props?.['aria-label'] === label)
      assert.ok(input, label)
      input.props.onKeyDown({ key: 'Enter', currentTarget: { value, blur() {} }, preventDefault() {}, stopPropagation() {} })
      render()
    },
    setDimension(axis, value) { this.setItemValue(`Dimensions ${axis}`, value) },
    setAbsoluteSnap() {
      const checkbox = find(tree, node => node.type === 'input' && node.props.type === 'checkbox')
      checkbox.props.onChange({ target: { checked: true } })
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

test('Outliner shares selection and lifecycle with the viewport and keeps hidden objects out of selection', t => {
  const viewport = mountViewport('scale')
  t.after(viewport.close)
  viewport.outliner('onSelect', new Set([2]), 2)
  assert.equal(viewport.scene().activeId, 2)
  viewport.pick(1)
  assert.equal(viewport.outliner().activeId, 1)
  viewport.outliner('onRename', 1, 'Cone')
  assert.equal(viewport.scene().bodies.find(body => body.id === 1).name, 'Cone.001')

  viewport.outliner('onVisibility', 1)
  assert.deepEqual(viewport.scene().bodies.map(body => body.id), [2])
  assert.equal(viewport.outliner().bodies.find(body => body.id === 1).hidden, true)
  viewport.key('KeyA')
  assert.deepEqual(viewport.outliner().bodies.filter(body => body.selected).map(body => body.id), [2])
  viewport.outliner('onUndo')
  assert.equal(viewport.scene().bodies.length, 2)

  viewport.outliner('onSelect', new Set([1]), 1)
  viewport.outliner('onDelete')
  assert.deepEqual(viewport.outliner().bodies.map(body => body.id), [2])
  viewport.outliner('onUndo')
  assert.equal(viewport.scene().activeId, 1)
})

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

test('topics and whole lessons shuffle questions within each phase and preserve correct options', () => {
  const original = Math.random
  Math.random = () => 0
  try {
    for (const [lesson, topics] of Object.entries(questions.lessonSections)) {
      const sets = [
        ...topics.map(topic => [topic.title, topic.questions]),
        ['Cała lekcja', questions.wholeLessonQuestions(Number(lesson))],
      ]
      for (const [name, items] of sets) {
        const theory = items.filter(question => question.kind === 'choice')
        const visual = items.filter(question => question.kind === 'region' || question.kind === 'match')
        const simulation = items.filter(question => question.kind === 'scene')
        const originalItems = structuredClone(items)
        const session = questions.randomizeSession(items)
        assert.ok(theory.length && (visual.length || simulation.length), name)

        // A zero draw moves the first item to the end of each Fisher–Yates shuffle.
        const expected = [theory, visual, simulation].flatMap(group => [...group.slice(1), ...group.slice(0, 1)])
        assert.deepEqual(session.map(question => question.id), expected.map(question => question.id), name)
        for (const question of theory) {
          const shuffled = session.find(item => item.id === question.id)
          assert.ok(shuffled, question.id)
          assert.deepEqual(shuffled.options, [...question.options.slice(1), question.options[0]], question.id)
          assert.equal(shuffled.options[shuffled.answer], question.options[question.answer], question.id)
        }
        assert.deepEqual(items, originalItems, name)
      }
    }
  } finally { Math.random = original }
})

function renderSceneCanvas(t, props) {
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
  const paths = new Map()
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
    stroke(path) {
      if (!path) return
      paths.set(this.strokeStyle, path)
      if (this.strokeStyle === '#ff899d') axisPath = path
    },
    getImageData(_x, _y, width, height) { return { width, height, data: new Uint8ClampedArray(width * height * 4) } },
    putImageData(image) { layer = image },
    fill() {},
    arc(...points) { assert.ok(points.every(Number.isFinite)) },
  }
  const { SceneDrawing } = loadSource('simulator/scene/scene-drawing.tsx', {
    react: { useRef: current => ({ current }), useLayoutEffect: effect => effects.push(effect) },
  })
  let picked
  const element = SceneDrawing({ label: 'Viewport', grid: true, onPick: id => { picked = id }, ...props })
  const canvas = {
    clientWidth: width, clientHeight: height, getContext: () => context, addEventListener() {}, removeEventListener() {},
    getBoundingClientRect: () => ({ left: 0, top: 0, width, height }),
  }
  element.props.ref.current = canvas
  const cleanup = effects.map(effect => effect()).filter(Boolean)
  t.after(() => cleanup.forEach(dispose => dispose()))
  frame()
  return {
    layer, segments, axisPath, paths,
    pick({ x, y }) {
      element.props.onClick({ currentTarget: canvas, clientX: x, clientY: y })
      return picked
    },
  }
}

test('front orthographic shows a vertical Z grid axis and a horizontal X axis', t => {
  const view = drawing.setViewpoint(drawing.defaultView, 'front')
  const { paths } = renderSceneCanvas(t, { bodies: [], view })
  const [[zx1, zy1], [zx2, zy2]] = paths.get('#4b78ad').points
  const [[xx1, xy1], [xx2, xy2]] = paths.get('#9e494b').points
  assert.ok(Math.abs(zx1 - zx2) < 1e-8 && Math.abs(zy1 - zy2) > 10)
  assert.ok(Math.abs(xy1 - xy2) < 1e-8 && Math.abs(xx1 - xx2) > 10)
})

test('canvas rendering stays finite and grid density is bounded when framing a large deformation', t => {
  const body = drawing.moveMeshPoint({ shape: 'Cube', x: 0, y: 0, scale: 1, selected: true }, '1,-1,-1', 'Z', 250)
  const view = drawing.frameBodies(drawing.defaultView, [body], width / height)
  const { layer, segments, axisPath } = renderSceneCanvas(t, {
    bodies: [body], view, editMode: true, vertexState: { xRay: false, selected: [] },
    axisGuide: { axis: 'X', origin: drawing.meshPointPosition(body, '1,-1,-1') },
  })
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
})

test('overlapping Object Mode solids render and select whichever face is in front at each point', t => {
  const view = { ...drawing.defaultView, azimuth: 0, elevation: 0, ortho: true }
  const large = { id: 2, shape: 'Cube', x: 0, y: 0, height: 1, scale: 1, selected: false }
  const small = drawing.rotateBody({ ...large, id: 1, y: 0.58, scale: 0.38, selected: true }, view, 'X', 45)
  const { layer, pick } = renderSceneCanvas(t, { bodies: [small, large], view })
  const screen = (x, height3D) => drawing.bodyScreenPosition({ x, y: 1, height: height3D }, view, width, height)
  const pixel = ({ x, y }) => {
    const channel = (Math.floor(y * 2) * layer.width + Math.floor(x * 2)) * 4
    return [...layer.data.slice(channel, channel + 4)]
  }
  const covered = screen(0, 1.42), exposed = screen(0, 1.05)
  assert.deepEqual(pixel(covered), pixel(screen(0.7, 1.42)))
  assert.notDeepEqual(pixel(exposed), pixel(screen(0.7, 1.05)))
  assert.equal(pick(covered), large.id)
  assert.equal(pick(exposed), small.id)
})

test('overlapping faces use pixel depth independently of their drawing order', () => {
  const { rasterizeFace, screenTriangles } = depthDrawing
  const rear = [{ x: 0, y: 0, z: 0.4 }, { x: 8, y: 0, z: 0.4 }, { x: 0, y: 8, z: 0.4 }]
  const angled = [{ x: 0, y: 0, z: 0.1 }, { x: 8, y: 0, z: 0.8 }, { x: 0, y: 8, z: 0.1 }]
  const colors = [[240, 160, 80], [95, 95, 95]]
  for (const order of [[0, 1], [1, 0]]) {
    const image = { width: 8, height: 8, data: new Uint8ClampedArray(8 * 8 * 4) }
    const depth = new Float64Array(64).fill(Infinity)
    for (const index of order) rasterizeFace(screenTriangles([rear, angled][index]), depth, image, colors[index])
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
  assert.equal(viewport.draft().adjustment.axis, 'X')
  viewport.key('KeyX', { key: 'x' })
  viewport.key('KeyX', { key: 'x' })
  assert.equal(viewport.draft().adjustment.axis, null)
  for (const digit of ['1', ',', '.', '5']) viewport.key(digit)
  assert.equal(viewport.draft().adjustment.input, '1,5')
  viewport.key('NumpadEnter', { key: 'Enter' })
  assert.equal(viewport.completions(), 1)
  assert.equal(viewport.draft().bodies[0].scale, 1.5)
  viewport.key('KeyZ', { ctrlKey: true })
  assert.equal(viewport.draft().bodies[0].scale, 1)
})

test('a saved scale exercise restores its preview from the previous draft format', t => {
  const original = mountViewport('confirm')
  const draft = { ...original.draft(), adjustment: undefined, menu: 'scale', input: '', mouseScale: 1.4 }
  original.close()
  const restored = mountViewport('confirm', { draft })
  t.after(restored.close)
  assert.equal(restored.scene().bodies[0].scale, 1.4)
  restored.key('Enter')
  assert.equal(restored.draft().bodies[0].scale, 1.4)
  assert.equal(restored.completions(), 1)
})

test('a viewpoint exercise offers object transforms, Dimensions, Snap and duplication without grading them', t => {
  const viewport = mountViewport('orbit')
  t.after(viewport.close)
  viewport.pick(1)
  viewport.key('KeyN')
  viewport.setDimension('X', '4')
  assert.equal(drawing.bodyDimensions(viewport.draft().bodies[0])[0], 4)

  viewport.menuButton('Object')
  viewport.menuButton('Transform')
  viewport.menuButton('Rotate')
  viewport.key('KeyZ')
  viewport.key('4')
  viewport.key('5')
  viewport.key('Enter')
  assert.ok(Math.abs(drawing.bodyTransformValues(viewport.draft().bodies[0]).rotation[2] - 45) < 1e-8)
  viewport.menuButton('Object')
  viewport.menuButton('Clear')
  viewport.menuButton('Rotation')
  assert.ok(drawing.bodyTransformValues(viewport.draft().bodies[0]).rotation.every(value => value === 0))

  viewport.key('Tab', { shiftKey: true })
  assert.equal(viewport.draft().snapEnabled, true)
  viewport.contextMenu()
  viewport.menuButton('Duplicate Objects')
  viewport.key('Escape')
  assert.ok(viewport.draft().bodies.some(body => body.sourceId === 1))
  assert.equal(viewport.completions(), 0)
})

test('Box Select in Object Mode can select a body through the Select menu', t => {
  const viewport = mountViewport('select')
  t.after(viewport.close)
  viewport.menuButton('Select')
  viewport.menuButton('Box Select')
  const { bodies, view } = viewport.scene()
  const { x, y } = drawing.bodyScreenPosition(bodies[0], view, width, height)
  viewport.pointer('onPointerDown', x - 8, y - 8)
  viewport.pointer('onPointerMove', x + 8, y + 8)
  viewport.pointer('onPointerUp', x + 8, y + 8, { type: 'pointerup' })
  assert.deepEqual(viewport.draft().bodies.filter(body => body.selected).map(body => body.id), [bodies[0].id])
  assert.equal(viewport.completions(), 1)
})

test('rotation in Edit Mode changes selected vertices and keeps object Rotation', t => {
  const viewport = mountViewport('enter-object-mode')
  t.after(viewport.close)
  viewport.key('KeyA')
  viewport.menuButton('Mesh')
  viewport.menuButton('Transform')
  viewport.menuButton('Rotate')
  viewport.key('KeyZ')
  viewport.key('9')
  viewport.key('0')
  viewport.key('Enter')
  const body = viewport.draft().bodies[0]
  assert.equal(Object.keys(body.vertexOffsets).length, 8)
  assert.deepEqual(drawing.bodyTransformValues(body).rotation, [0, 0, 0])
  assert.equal(viewport.completions(), 0)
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
    if (goal === 'context') viewport.contextMenu()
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
  assert.deepEqual(topic.questions.filter(question => question.kind === 'scene').map(question => question.action), [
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
  assert.ok(questions.lessonSections[1][0].questions.some(question => question.action === 'right'))
  assert.ok(first.some(question => question.id === 'l01-s4-right'))

  const second = questions.wholeLessonQuestions(2)
  assert.deepEqual(second.filter(question => question.action?.startsWith('shortcut-')).map(question => question.action), [
    'shortcut-extend-selection', 'shortcut-box-select', 'shortcut-grab',
  ])
  for (const action of ['enter-edit-mode', 'enter-object-mode', 'mesh-vertex', 'xray-enable', 'xray-visible', 'xray-all', 'move-vertex-X', 'move-vertex-X-2']) {
    assert.ok(second.some(question => question.action === action), action)
  }
})

test('identical choices with reordered options collapse while different goals stay in the set', () => {
  const choice = { id: 'one', kind: 'choice', prompt: 'Co zmienia G?', options: ['Położenie', 'Skalę'], answer: 0 }
  const same = { ...choice, id: 'two', prompt: 'Co  zmienia G?', options: ['Skalę', 'Położenie'], answer: 1 }
  const scale = { id: 'three', kind: 'scene', action: 'scale', prompt: 'Przeskaluj obiekt.', numericScale: 2 }
  const triple = { ...scale, id: 'four', numericScale: 3 }
  assert.deepEqual(questions.deduplicateQuestions([choice, same, scale, triple]), [choice, scale, triple])
})

test('lesson 3 includes all eight transform topics and their exercises', () => {
  const sections = questions.lessonSections[3]
  assert.deepEqual(sections.map(({ number, title }) => [number, title]), [
    [1, 'Precyzyjne transformacje'], [2, 'Zależność Scale i Dimensions'], [3, 'Resetowanie transformacji'],
    [4, 'Global i Local — orientacja transformacji'], [5, 'Object Origin i Pivot Point'],
    [6, 'Jednostki i rzeczywiste wymiary'], [7, 'Snap — przyciąganie'], [8, 'Duplikowanie i rozmieszczanie obiektów'],
  ])
  assert.deepEqual(questions.wholeLessonQuestions(3), sections.flatMap(section => section.questions))
  assert.deepEqual(questions.wholeLessonQuestions(3)
    .filter(question => question.kind === 'scene' && questions.precisionTask(question.action))
    .map(question => question.action).sort(),
    Object.keys(questions.precisionTasks).sort())
})

for (const length of ['0,4', '40cm']) {
  test(`metric dimensions accept ${length} and keep Item closed until N`, t => {
    const viewport = mountViewport('set-metric-width')
    t.after(viewport.close)
    assert.equal(viewport.draft().item, false)
    viewport.key('KeyN')
    viewport.setDimension('X', '40kg')
    assert.equal(drawing.bodyDimensions(viewport.scene().bodies[0])[0], 2)
    viewport.setDimension('X', length)
    assert.equal(drawing.bodyDimensions(viewport.scene().bodies[0])[0], 0.4)
    assert.equal(viewport.completions(), 1)
  })
}

function xDrag(viewport, distance) {
  const { bodies, view } = viewport.scene()
  const body = bodies[0]
  const start = drawing.bodyScreenPosition(body, view, width, height)
  const end = drawing.bodyScreenPosition(drawing.moveMeshPoint(body, '', 'X', distance), view, width, height)
  return { start, end }
}

test('Increment moves by a relative step and Ctrl temporarily inverts the magnet', t => {
  const viewport = mountViewport('snap-increment')
  t.after(viewport.close)
  const { start, end } = xDrag(viewport, 0.8)
  viewport.pointer('onPointerMove', start.x, start.y)
  viewport.key('Tab', { shiftKey: true })
  assert.equal(viewport.draft().snapEnabled, true)
  assert.equal(viewport.scene().editMode, false)
  viewport.key('KeyG')
  viewport.key('KeyX')
  viewport.pointer('onPointerMove', end.x, end.y, { ctrlKey: true })
  assert.ok(Math.abs(viewport.scene().bodies[0].x - 1.15) < 1e-8)
  viewport.pointer('onPointerMove', end.x, end.y)
  assert.ok(Math.abs(viewport.scene().bodies[0].x - 1.35) < 1e-8)
  viewport.key('Enter')
  assert.equal(viewport.completions(), 1)
})

test('Absolute Increment Snap aligns the off-grid origin to the grid', t => {
  const viewport = mountViewport('snap-increment')
  t.after(viewport.close)
  const { start, end } = xDrag(viewport, 0.8)
  viewport.click('Snapping')
  viewport.setAbsoluteSnap()
  viewport.key('Escape')
  viewport.click('Snap')
  viewport.pointer('onPointerMove', start.x, start.y)
  viewport.key('KeyG')
  viewport.key('KeyX')
  viewport.pointer('onPointerMove', end.x, end.y)
  assert.equal(viewport.scene().bodies[0].x, 1)
  viewport.key('Enter')
  assert.equal(viewport.completions(), 0)
})

for (const [mode, goal] of [['Vertex', 'snap-vertex'], ['Edge', 'snap-edge'], ['Face', 'snap-face']]) {
  test(`${mode} snaps to the corresponding part of the unselected mesh`, t => {
    const viewport = mountViewport(goal)
    t.after(viewport.close)
    viewport.click('Snapping')
    viewport.menuButton(mode)
    viewport.click('Snap')
    const { bodies, view } = viewport.scene()
    const [cube, target] = bodies
    const point = mode === 'Vertex' ? drawing.meshPointPosition(target, '1,1,1')
      : mode === 'Edge' ? [target.x, 2, 1] : [target.x, 2, 0]
    const end = drawing.bodyScreenPosition({ x: point[0], height: point[1], y: point[2] }, view, width, height)
    const start = drawing.bodyScreenPosition(cube, view, width, height)
    viewport.pointer('onPointerMove', start.x, start.y)
    viewport.key('KeyG')
    viewport.pointer('onPointerMove', end.x, end.y)
    const hit = viewport.scene().snapPoint
    assert.ok(hit, mode)
    point.forEach((value, index) => assert.ok(Math.abs(value - hit[index]) < 1e-8))
    assert.equal(viewport.completions(), 0)
    viewport.key('Enter')
    assert.equal(viewport.completions(), 1)
    const moved = viewport.scene().bodies[0]
    if (mode === 'Face') assert.ok(drawing.bodyHeight(moved) > point[1])
    const corner = drawing.closestMeshPoint(moved, point)
    point.forEach((value, index) => assert.ok(Math.abs(value - corner[index]) < 1e-8))
  })
}

for (const [mode, pointFor] of [
  ['Vertex', target => drawing.meshPointPosition(target, '1,-1,1')],
  ['Edge', target => [target.x + 1, 0.6, 1]],
]) {
  test(`${mode} snaps to the front corner without embedding the small cube`, t => {
    const viewport = mountViewport(`snap-${mode.toLowerCase()}`)
    t.after(viewport.close)
    viewport.click('Snapping')
    viewport.menuButton(mode)
    viewport.click('Snap')
    const { bodies: [cube, target], view } = viewport.scene()
    const [x, y, z] = pointFor(target)
    const start = drawing.bodyScreenPosition(cube, view, width, height)
    const end = drawing.bodyScreenPosition({ x, y: z, height: y }, view, width, height)
    viewport.pointer('onPointerMove', start.x, start.y)
    viewport.key('KeyG')
    viewport.pointer('onPointerMove', end.x, end.y)
    const { bodies: [moved], snapPoint } = viewport.scene()
    assert.ok(snapPoint?.every((value, index) => Math.abs(value - [x, y, z][index]) < 1e-8))
    const inner = drawing.meshVertexIds(moved).map(id => drawing.meshPointPosition(moved, id))
    const outer = drawing.meshVertexIds(target).map(id => drawing.meshPointPosition(target, id))
    assert.ok([0, 1, 2].some(axis => {
      const a = inner.map(point => point[axis]), b = outer.map(point => point[axis])
      return Math.max(...a) <= Math.min(...b) + 1e-8 || Math.min(...a) >= Math.max(...b) - 1e-8
    }), 'the snapped solids should touch without overlapping')
    viewport.key('Enter')
    assert.equal(viewport.completions(), 1)
  })
}

test('Vertex and Edge ignore targets hidden inside another solid', () => {
  const view = { ...drawing.defaultView, azimuth: 0, elevation: 0, ortho: true }
  const outer = { id: 2, shape: 'Cube', x: 0, y: 0, height: 1, scale: 1 }
  const inner = { ...outer, id: 3, scale: 0.25 }
  for (const [mode, x] of [['Vertex', 0.25], ['Edge', 0]]) {
    const screen = drawing.bodyScreenPosition({ x, y: 0.25, height: 1.25 }, view, width, height)
    assert.equal(drawing.snapPointAtPointer([inner], mode, view, width, height, screen.x, screen.y)?.bodyId, inner.id)
    assert.equal(drawing.snapPointAtPointer([outer, inner], mode, view, width, height, screen.x, screen.y), undefined)
  }
})

test('Face snapping keeps the entire dragged cube outside the front face', t => {
  const viewport = mountViewport('snap-face')
  t.after(viewport.close)
  viewport.key('Numpad1')
  viewport.click('Snapping')
  viewport.menuButton('Face')
  viewport.click('Snap')
  const { bodies, view } = viewport.scene()
  const [cube, target] = bodies
  const targetPixel = drawing.bodyScreenPosition({ x: target.x, height: 1, y: 1 }, view, width, height)
  const start = drawing.bodyScreenPosition(cube, view, width, height)
  viewport.pointer('onPointerMove', start.x, start.y)
  viewport.key('KeyG')
  viewport.pointer('onPointerMove', targetPixel.x, targetPixel.y)
  assert.ok(viewport.scene().snapPoint)
  viewport.key('Enter')
  const moved = viewport.scene().bodies[0]
  const depths = drawing.meshVertexIds(moved).map(id => drawing.meshPointPosition(moved, id)[2])
  assert.ok(Math.abs(Math.min(...depths) - 1) < 1e-8)
  assert.ok(depths.every(depth => depth >= 1 - 1e-8))
  assert.equal(viewport.completions(), 1)
})

test('Face snapping with a Z lock lands on the surface without changing X or Y', t => {
  const viewport = mountViewport('snap-face')
  t.after(viewport.close)
  viewport.key('KeyG')
  viewport.key('KeyX')
  for (const digit of '3.35') viewport.key(digit)
  viewport.key('Enter')
  viewport.click('Snapping')
  viewport.menuButton('Face')
  viewport.click('Snap')
  const { bodies, view } = viewport.scene()
  const cube = bodies[0]
  const targetPixel = drawing.bodyScreenPosition({ x: 1.05, height: 2, y: 0.1 }, view, width, height)
  const start = drawing.bodyScreenPosition(cube, view, width, height)
  viewport.pointer('onPointerMove', start.x, start.y)
  viewport.key('KeyG')
  viewport.key('KeyZ')
  viewport.pointer('onPointerMove', targetPixel.x, targetPixel.y)
  assert.ok(viewport.scene().snapPoint)
  viewport.key('Enter')
  const moved = viewport.scene().bodies[0]
  assert.equal(moved.x, cube.x)
  assert.equal(moved.y, cube.y)
  const heights = drawing.meshVertexIds(moved).map(id => drawing.meshPointPosition(moved, id)[1])
  assert.ok(Math.abs(Math.min(...heights) - 2) < 1e-8)
  assert.equal(viewport.completions(), 1)
})

test('Grid snap uses the grid under the cursor', () => {
  const view = drawing.defaultView
  const pixel = drawing.bodyScreenPosition({ x: 1.32, y: -0.74, height: 0 }, view, width, height)
  assert.deepEqual(drawing.snapPointAtPointer([], 'Grid', view, width, height, pixel.x, pixel.y)?.point, [1, 0, -1])
})

test('Shift+D starts moving the copy immediately and one undo removes it', t => {
  const viewport = mountViewport('duplicate-z')
  t.after(viewport.close)
  const original = viewport.scene().bodies[0]
  viewport.key('KeyD', { shiftKey: true })
  assert.deepEqual(viewport.scene().bodies.map(body => [body.name, body.selected]), [['Board', false], ['Board.001', true]])
  viewport.key('KeyZ')
  for (const digit of '0,6') viewport.key(digit)
  viewport.key('Enter')
  const [board, copy] = viewport.scene().bodies
  assert.equal(drawing.bodyHeight(board), drawing.bodyHeight(original))
  assert.ok(Math.abs(drawing.bodyHeight(copy) - drawing.bodyHeight(original) - 0.6) < 1e-8)
  assert.deepEqual(drawing.bodyDimensions(board), drawing.bodyDimensions(copy))
  assert.equal(viewport.completions(), 1)
  viewport.key('KeyZ', { ctrlKey: true })
  assert.deepEqual(viewport.scene().bodies, [original])
})

test('canceling movement after Duplicate Objects leaves the copy in place', t => {
  const viewport = mountViewport('duplicate-z')
  t.after(viewport.close)
  viewport.contextMenu()
  viewport.menuButton('Duplicate Objects')
  viewport.key('Escape')
  const [original, copy] = viewport.scene().bodies
  assert.deepEqual(drawing.meshPointPosition(original, ''), drawing.meshPointPosition(copy, ''))
  assert.equal(copy.selected, true)
  assert.equal(viewport.completions(), 0)
})

test('pressing the same axis twice switches Global movement to Local and a third press unlocks it', t => {
  const viewport = mountViewport('move-local-x')
  t.after(viewport.close)
  viewport.key('KeyG')
  viewport.key('KeyX')
  assert.equal(viewport.scene().axisGuide.localBody, undefined)
  viewport.key('KeyX')
  assert.ok(viewport.scene().axisGuide.localBody)
  viewport.key('KeyX')
  assert.equal(viewport.scene().axisGuide, undefined)
  viewport.key('KeyX')
  viewport.key('Digit2', { key: '2' })
  viewport.key('Enter')
  assert.equal(viewport.completions(), 0)
  viewport.key('KeyZ', { ctrlKey: true })
  viewport.key('KeyG')
  viewport.key('KeyX')
  viewport.key('KeyX')
  viewport.key('Digit2', { key: '2' })
  const preview = viewport.scene().bodies[0]
  assert.ok(Math.abs(preview.x - 2 * Math.cos(40 * Math.PI / 180)) < 1e-8)
  assert.ok(Math.abs(preview.y + 2 * Math.sin(40 * Math.PI / 180)) < 1e-8)
  assert.equal(viewport.completions(), 0)
  viewport.key('Enter')
  assert.equal(viewport.completions(), 1)
})

test('choosing Local in the viewport header scales the rotated body along its own X axis', t => {
  const viewport = mountViewport('scale-local-x')
  t.after(viewport.close)
  viewport.menuButton('Global')
  viewport.menuButton('Local')
  assert.equal(viewport.draft().orientation, 'Local')
  viewport.key('KeyS')
  viewport.key('KeyX')
  for (const digit of '1.5') viewport.key(digit)
  const before = drawing.bodyTransformValues(viewport.draft().bodies[0])
  const preview = drawing.bodyTransformValues(viewport.scene().bodies[0])
  assert.ok(Math.abs(preview.scale[0] - before.scale[0] * 1.5) < 1e-8)
  assert.ok(Math.abs(preview.scale[1] - before.scale[1]) < 1e-8)
  assert.ok(Math.abs(preview.rotation[2] - before.rotation[2]) < 1e-8)
  viewport.key('Enter')
  assert.equal(viewport.completions(), 1)
})

for (const menu of ['Object', 'context menu']) {
  test(`${menu} → Set Origin moves the origin to the 3D cursor and leaves the vertices in place`, t => {
    const viewport = mountViewport('origin-to-cursor')
    t.after(viewport.close)
    const before = viewport.scene().bodies[0]
    if (menu === 'Object') viewport.menuButton('Object')
    else viewport.contextMenu()
    viewport.menuButton('Set Origin')
    viewport.menuButton('Origin to 3D Cursor')
    const after = viewport.scene().bodies[0]
    assert.deepEqual(drawing.meshPointPosition(after, ''), [2, 0, 1])
    for (const vertex of drawing.meshVertexIds(before)) {
      const position = drawing.meshPointPosition(after, vertex)
      drawing.meshPointPosition(before, vertex).forEach((value, index) => assert.ok(Math.abs(position[index] - value) < 1e-8))
    }
    assert.equal(viewport.completions(), 1)
  })
}

test('rotating the door swings its geometry around the stationary hinge', t => {
  const viewport = mountViewport('rotate-at-origin')
  t.after(viewport.close)
  const before = viewport.scene().bodies[0]
  const vertex = '1,1,1'
  const start = drawing.meshPointPosition(before, vertex)
  const hinge = drawing.meshPointPosition(before, '')
  viewport.key('KeyR')
  viewport.key('KeyZ')
  for (const digit of '90') viewport.key(digit)
  viewport.key('Enter')
  const after = viewport.scene().bodies[0]
  assert.deepEqual(drawing.meshPointPosition(after, ''), hinge)
  const end = drawing.meshPointPosition(after, vertex)
  assert.ok(Math.abs(end[0] - hinge[0] - (start[2] - hinge[2])) < 1e-8)
  assert.ok(Math.abs(end[2] - hinge[2] + (start[0] - hinge[0])) < 1e-8)
  assert.equal(viewport.completions(), 1)
})

test('scaling to a target width uses the starting dimension rather than the base mesh size', t => {
  const viewport = mountViewport('scale-to-width')
  t.after(viewport.close)
  assert.equal(viewport.draft().item, false)
  viewport.key('KeyN')
  assert.equal(viewport.draft().item, true)
  assert.deepEqual(drawing.bodyDimensions(viewport.scene().bodies[0]), [6, 2, 2])
  viewport.key('KeyS')
  viewport.key('KeyX')
  for (const digit of '1,5') viewport.key(digit)
  assert.deepEqual(drawing.bodyDimensions(viewport.scene().bodies[0]), [9, 2, 2])
  assert.equal(viewport.completions(), 0)
  viewport.key('Enter')
  assert.deepEqual(drawing.bodyTransformValues(viewport.scene().bodies[0]).scale, [4.5, 1, 1])
  assert.equal(viewport.completions(), 1)
})

test('entering a dimension sets the absolute size and recalculates its scale', t => {
  const viewport = mountViewport('set-dimension-y')
  t.after(viewport.close)
  assert.equal(viewport.draft().item, false)
  viewport.key('KeyN')
  viewport.setDimension('Y', '0')
  assert.deepEqual(drawing.bodyDimensions(viewport.scene().bodies[0]), [2, 2, 2])
  viewport.setDimension('Y', '7')
  assert.equal(viewport.completions(), 0)
  viewport.setDimension('Y', '3,5')
  assert.deepEqual(drawing.bodyDimensions(viewport.scene().bodies[0]), [2, 3.5, 2])
  assert.deepEqual(drawing.bodyTransformValues(viewport.scene().bodies[0]).scale, [1, 1.75, 1])
  assert.equal(viewport.completions(), 1)
})

test('Alt+G clears object location and keeps the deformed mesh', t => {
  const viewport = mountViewport('clear-location')
  t.after(viewport.close)
  const start = viewport.scene().bodies[0]
  viewport.key('KeyR', { altKey: true })
  assert.equal(viewport.completions(), 0)
  viewport.key('KeyG', { altKey: true })
  const result = viewport.scene().bodies[0]
  assert.deepEqual(drawing.meshPointPosition(result, ''), [0, 0, 0])
  assert.deepEqual(result.vertexOffsets, start.vertexOffsets)
  assert.equal(viewport.completions(), 1)
  viewport.key('KeyZ', { ctrlKey: true })
  assert.deepEqual(drawing.meshPointPosition(viewport.scene().bodies[0], ''), drawing.meshPointPosition(start, ''))
})

for (const [goal, shortcut, cleared, preserved, values] of [
  ['clear-rotation', 'KeyR', 'rotation', 'scale', [0, 0, 0]],
  ['clear-scale', 'KeyS', 'scale', 'rotation', [1, 1, 1]],
]) {
  test(`${goal} resets only the requested transform in Object Mode`, t => {
    const viewport = mountViewport(goal)
    t.after(viewport.close)
    const start = viewport.scene().bodies[0]
    viewport.key('Tab')
    viewport.key(shortcut, { altKey: true })
    assert.deepEqual(viewport.scene().bodies[0], start)
    assert.equal(viewport.completions(), 0)
    viewport.key('Tab')
    viewport.key(shortcut, { altKey: true })
    const result = viewport.scene().bodies[0]
    const before = drawing.bodyTransformValues(start)
    const after = drawing.bodyTransformValues(result)
    for (const [index, value] of values.entries()) {
      assert.ok(Math.abs(after[cleared][index] - value) < 1e-8)
      assert.ok(Math.abs(after[preserved][index] - before[preserved][index]) < 1e-8)
    }
    assert.deepEqual(drawing.meshPointPosition(result, ''), drawing.meshPointPosition(start, ''))
    assert.equal(viewport.completions(), 1)
  })
}

test('numeric object movement adds to the initial position and checks the signed distance', t => {
  const viewport = mountViewport('precision-move-x')
  t.after(viewport.close)
  assert.equal(viewport.scene().editMode, false)
  assert.equal(viewport.scene().bodies[0].x, 3)
  viewport.key('KeyG')
  viewport.key('KeyX')
  viewport.key('Minus', { key: '-' })
  viewport.key('Digit2', { key: '2' })
  viewport.key('Enter')
  assert.equal(viewport.completions(), 0)
  viewport.key('KeyZ', { ctrlKey: true })
  viewport.key('KeyG', { deferRender: true })
  viewport.key('KeyX', { deferRender: true })
  viewport.key('Digit2', { key: '2' })
  assert.equal(viewport.scene().bodies[0].x, 5)
  assert.equal(viewport.draft().bodies[0].x, 3)
  viewport.key('Enter')
  assert.equal(viewport.draft().bodies[0].x, 5)
  assert.equal(viewport.completions(), 1)
})

test('plane movement tracks the mouse without changing the excluded coordinate', t => {
  const viewport = mountViewport('precision-move-xy')
  t.after(viewport.close)
  const start = viewport.draft().bodies[0]
  const { view } = viewport.scene()
  const origin = drawing.bodyScreenPosition(start, view, width, height)
  viewport.pointer('onPointerMove', 300, 180)
  viewport.key('KeyG')
  viewport.key('KeyZ', { shiftKey: true })
  assert.equal(viewport.scene().axisGuide.exclude, true)
  function checkPosition(body, dx, dy) {
    const point = drawing.bodyScreenPosition(body, view, width, height)
    assert.ok(Math.hypot(point.x - origin.x - dx, point.y - origin.y - dy) < 1e-8)
    assert.equal(drawing.bodyHeight(body), drawing.bodyHeight(start))
  }
  for (const [dx, dy] of [[50, 0], [0, -40], [-30, 20], [0, 0]]) {
    viewport.pointer('onPointerMove', 300 + dx, 180 + dy)
    checkPosition(viewport.scene().bodies[0], dx, dy)
  }
  viewport.pointer('onPointerDown', 350, 140)
  checkPosition(viewport.draft().bodies[0], 50, -40)
  assert.equal(viewport.completions(), 1)
})

test('plane movement also tracks an angled orthographic view and stays bounded near the horizon', () => {
  const body = { shape: 'Cube', x: 0, y: 0, height: 1, scale: 1 }
  const ortho = { ...drawing.defaultView, ortho: true }
  const start = drawing.bodyScreenPosition(body, ortho, width, height)
  const offset = drawing.meshPointViewOffset(body, '', ortho, width, height, -35, 40, 'Z')
  const end = drawing.bodyScreenPosition(drawing.offsetMeshPoint(body, '', offset), ortho, width, height)
  assert.ok(Math.hypot(end.x - start.x + 35, end.y - start.y - 40) < 1e-8)

  const front = { ...ortho, azimuth: 0, elevation: 0, y: 1 }
  const [x, y, z] = drawing.meshPointViewOffset(body, '', front, width, height, 45, -45, 'Z')
  assert.ok(x > 0)
  assert.equal(y, 0)
  assert.equal(z, 0)

  const nearHorizon = { ...front, ortho: false, elevation: 0.02 }
  const farOffset = drawing.meshPointViewOffset(body, '', nearHorizon, width, height, 65, -200, 'Z')
  assert.ok(Math.hypot(...farOffset) < nearHorizon.distance * 2)
  assert.equal(farOffset[1], 0)
})

test('rotating about global Z previews the signed angle on the mesh and grades once confirmed', t => {
  const viewport = mountViewport('precision-rotate-z')
  t.after(viewport.close)
  viewport.key('KeyR', { deferRender: true })
  viewport.key('KeyZ', { deferRender: true })
  viewport.key('Minus', { key: '-', deferRender: true })
  viewport.key('Digit4', { key: '4', deferRender: true })
  viewport.key('Digit5', { key: '5' })
  const [x, y, z] = drawing.meshPointPosition(viewport.scene().bodies[0], '1,-1,1')
  assert.ok(Math.abs(x) < 1e-10)
  assert.equal(y, 0)
  assert.ok(Math.abs(z - Math.SQRT2) < 1e-10)
  assert.equal(viewport.completions(), 0)
  viewport.key('NumpadEnter', { key: 'Enter' })
  assert.ok(Math.abs(drawing.bodyTransformValues(viewport.draft().bodies[0]).rotation[2] + 45) < 1e-10)
  assert.equal(viewport.completions(), 1)
})

for (const { goal, key, shiftKey, input, scales } of [
  { goal: 'precision-scale-x', key: 'KeyX', shiftKey: false, input: '0,5', scales: [0.5, 1, 1] },
  { goal: 'precision-scale-xy', key: 'KeyZ', shiftKey: true, input: '2', scales: [2, 2, 1] },
]) {
  test(`numeric scale changes only the requested axes (${goal})`, t => {
    const viewport = mountViewport(goal)
    t.after(viewport.close)
    viewport.key('KeyS')
    viewport.key(key, { shiftKey })
    for (const character of input) viewport.key(character)
    assert.deepEqual(drawing.bodyTransformValues(viewport.scene().bodies[0]).scale, scales)
    assert.equal(viewport.completions(), 0)
    viewport.key('Escape')
    assert.deepEqual(drawing.bodyTransformValues(viewport.scene().bodies[0]).scale, [1, 1, 1])
    viewport.key('KeyS')
    viewport.key(key, { shiftKey })
    for (const character of input.replace(',', '.')) viewport.key(character)
    viewport.key('Enter')
    assert.deepEqual(drawing.bodyTransformValues(viewport.draft().bodies[0]).scale, scales)
    assert.equal(viewport.completions(), 1)
  })
}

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
  viewport.menuButton('Select')
  viewport.menuButton('None')
  assert.ok(viewport.draft().bodies.every(body => body.selected))
  viewport.key('KeyB')
  viewport.pointer('onPointerDown', 1, 1)
  viewport.pointer('onPointerUp', 10, 10, { type: 'pointerup' })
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
  assert.equal(viewport.scene().editMode, false)
  viewport.menuButton('Edit Mode')
  assert.equal(viewport.scene().editMode, true)
  assert.equal(viewport.completions(), 0)
  viewport.key('Tab')
  viewport.key('Tab')
  assert.equal(viewport.completions(), 1)
})

test('adding a primitive honors the 3D Cursor picked with the toolbar and assigns the native name suffix', t => {
  const viewport = mountViewport('add')
  t.after(viewport.close)
  viewport.key('Numpad7')
  const { bodies, view } = viewport.scene()
  const { x, y } = drawing.bodyScreenPosition(bodies[0], view, width, height)
  viewport.click('Cursor')
  viewport.pointer('onPointerDown', x, y)
  const cursor = viewport.draft().cursor
  assert.equal(cursor.length, 3)
  assert.ok(cursor[1] > 1.5)
  viewport.key('KeyA', { shiftKey: true })
  viewport.menuButton('Mesh')
  viewport.menuButton('Cube')
  const added = viewport.draft().bodies.at(-1)
  assert.deepEqual([added.x, added.height, added.y], cursor)
  assert.equal(added.name, 'Cube.001')
  assert.equal(viewport.completions(), 1)
})

test('Item edits the active object and uses vertex coordinates in Edit Mode', t => {
  const viewport = mountViewport('orbit')
  t.after(viewport.close)
  viewport.pick(1)
  viewport.pick(2, { shiftKey: true })
  assert.equal(viewport.draft().activeId, 2)
  viewport.key('KeyN')
  viewport.setItemValue('Location X', '3,5 m')
  viewport.setItemValue('Rotation Z', '30')
  viewport.setItemValue('Scale Y', '2')
  const [unaffected, edited] = viewport.draft().bodies
  assert.notEqual(unaffected.x, 3.5)
  assert.equal(edited.x, 3.5)
  assert.ok(Math.abs(drawing.bodyTransformValues(edited).rotation[2] - 30) < 1e-8)
  assert.ok(Math.abs(drawing.bodyTransformValues(edited).scale[1] - 2) < 1e-8)
  viewport.key('Tab')
  viewport.setItemValue('Median X', '3')
  const editedMesh = viewport.draft().bodies[1]
  assert.equal(editedMesh.x, 3.5)
  assert.ok(Object.keys(editedMesh.vertexOffsets).length > 0)
  assert.equal(viewport.completions(), 0)
})

test('object scaling uses a shared median pivot until Individual Origins is selected', t => {
  const viewport = mountViewport('orbit')
  t.after(viewport.close)
  const start = viewport.draft().bodies.map(body => body.x)
  const median = (start[0] + start[1]) / 2
  viewport.key('KeyA')
  viewport.key('KeyS')
  viewport.key('Digit2', { key: '2' })
  viewport.key('Enter')
  const expanded = viewport.draft().bodies.map(body => body.x)
  expanded.forEach((value, index) => assert.ok(Math.abs(value - (2 * start[index] - median)) < 1e-8))
  viewport.click('Transform Pivot Point: Median Point')
  viewport.menuButton('Individual Origins')
  viewport.key('KeyS')
  viewport.key('Digit2', { key: '2' })
  viewport.key('Enter')
  assert.deepEqual(viewport.draft().bodies.map(body => body.x), expanded)
})

test('View menu and keypad share opposite orthographic views without completing the requested front view', t => {
  const viewport = mountViewport('front')
  t.after(viewport.close)
  viewport.menuButton('View')
  viewport.menuButton('Viewpoint')
  viewport.menuButton('Back')
  assert.equal(viewport.scene().view.ortho, true)
  assert.equal(viewport.scene().view.azimuth, Math.PI)
  assert.equal(viewport.completions(), 0)
  viewport.key('Numpad3', { ctrlKey: true })
  assert.equal(viewport.scene().view.azimuth, -Math.PI / 2)
  viewport.key('Numpad1')
  assert.equal(viewport.scene().view.azimuth, 0)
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
  assert.equal(viewport.draft().vertexMove.constraintOrientation, 'Local')
  assert.deepEqual(viewport.scene().bodies[0].vertexOffsets[point.id], [x, 0, 0])
  viewport.key('KeyX')
  assert.equal(viewport.draft().vertexMove.axis, null)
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
  const draft = loadSource('quiz/exercise-draft.ts', {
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

for (const [kind, correct] of [['choice', true], ['choice', false], ['region', true], ['region', false]]) {
  test(`interface quiz shares navigation, progress, card and feedback (${kind}, correct: ${correct})`, t => {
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
    const visual = loadSource('quiz/visual-exercises.tsx', {
      react, '../simulator/scene/scene-drawing': drawing,
      './exercise-draft': { useExerciseDraft: (_, initial) => initial(), useSaveExerciseDraft() {} },
    })
    let root
    loadSource('main.tsx', {
      react, './style.css': {},
      './course/catalog': {
        ...course,
        lessonsByNumber: new Map([[1, {
          ...course.lessonsByNumber.get(1),
          lesson: { ...course.lessonsByNumber.get(1).lesson, topics: [topic] },
        }]]),
      },
      './simulator/viewport/scene-exercise': {}, './quiz/visual-exercises': visual,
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
      const option = options.find(candidate =>
        (byClass(candidate, 'option-label')?.props.children === question.options[question.answer]) === correct)
      assert.ok(option)
      option.props.onClick()
      byClass(render(), 'quiz-actions').props.children[1].props.onClick()
    } else {
      const diagram = find(tree, node => node.type === visual.InterfaceExercise)
      slots = visualSlots
      index = 0
      const target = correct ? question.target : question.target === 'outliner' ? 'timeline' : 'outliner'
      const region = byClass(diagram.type(diagram.props), `sketch-${target}`)
      assert.equal(region.props.disabled, false)
      region.props.onClick()
    }

    tree = render()
    assert.ok(byClass(tree, 'quiz-back'))
    assert.equal(byClass(tree, 'progress-track').props['aria-valuenow'], 1)
    assert.ok(byClass(tree, correct ? 'feedback-correct' : 'feedback-incorrect'))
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
