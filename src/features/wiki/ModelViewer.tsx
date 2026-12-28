import { useEffect, useRef, type KeyboardEvent } from 'react'
import {
  AmbientLight,
  DirectionalLight,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  Scene,
  Vector3,
  WebGLRenderer,
  type BufferGeometry,
} from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'

const FIELD_OF_VIEW = 35
const KEY_STEP = Math.PI / 12

/** Loaded lazily: it brings in three.js. */
export default function ModelViewer({
  geometry,
  label,
  captureScroll = false,
}: {
  geometry: BufferGeometry
  label: string
  /** Zoom with the wheel and use every touch. Off inside a page, so scrolling past still works. */
  captureScroll?: boolean
}) {
  const container = useRef<HTMLDivElement>(null)
  const controlsRef = useRef<OrbitControls | null>(null)

  useEffect(() => {
    const host = container.current
    if (!host) return

    let renderer: WebGLRenderer
    try {
      renderer = new WebGLRenderer({ antialias: true, alpha: true })
    } catch {
      // React never puts children in this element, so its text is ours to set.
      host.textContent = 'This browser cannot show 3D models. You can still download the file.'
      return () => host.replaceChildren()
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    const canvas = renderer.domElement
    canvas.style.cssText = 'display:block;width:100%;height:100%;cursor:grab'
    host.append(canvas)

    geometry.computeBoundingSphere()
    const { center, radius } = geometry.boundingSphere!
    const size = radius || 1

    const scene = new Scene()
    const material = new MeshStandardMaterial({ color: '#b8aa95', roughness: 0.75 })
    scene.add(new Mesh(geometry, material))

    // STL files are Z up, with the figure usually facing -Y.
    const camera = new PerspectiveCamera(FIELD_OF_VIEW, 1, size / 100, size * 100)
    camera.up.set(0, 0, 1)
    const distance = (size * 1.05) / Math.sin((FIELD_OF_VIEW * Math.PI) / 360)
    camera.position.copy(center).addScaledVector(new Vector3(0.45, -1, 0.25).normalize(), distance)

    // Lights ride on the camera, so whichever side is in view is lit.
    const key = new DirectionalLight('#ffffff', 2.6)
    key.position.set(-1, 1.5, 1)
    const fill = new DirectionalLight('#ffffff', 0.7)
    fill.position.set(1.5, -0.5, 1)
    camera.add(key, key.target, fill, fill.target)
    key.target.position.set(0, 0, -1)
    fill.target.position.set(0, 0, -1)
    scene.add(camera, new AmbientLight('#ffffff', 0.7))

    const controls = new OrbitControls(camera, canvas)
    controls.target.copy(center)
    controls.enablePan = false
    controls.enableZoom = captureScroll
    controls.minDistance = size * 1.2
    controls.maxDistance = distance * 2
    if (!captureScroll) canvas.style.touchAction = 'pan-y'
    controlsRef.current = controls

    // Draw only when something changed.
    const render = () => renderer.render(scene, camera)
    controls.addEventListener('change', render)
    controls.update()

    const observer = new ResizeObserver(() => {
      const { clientWidth, clientHeight } = host
      if (!clientWidth || !clientHeight) return
      renderer.setSize(clientWidth, clientHeight, false)
      camera.aspect = clientWidth / clientHeight
      camera.updateProjectionMatrix()
      render()
    })
    observer.observe(host)

    return () => {
      observer.disconnect()
      controls.dispose()
      controlsRef.current = null
      geometry.dispose()
      material.dispose()
      renderer.dispose()
      canvas.remove()
    }
  }, [geometry, captureScroll])

  function onKeyDown(event: KeyboardEvent) {
    const controls = controlsRef.current
    if (!controls) return
    if (event.key === 'ArrowLeft') controls.rotateLeft(KEY_STEP)
    else if (event.key === 'ArrowRight') controls.rotateLeft(-KEY_STEP)
    else if (event.key === 'ArrowUp') controls.rotateUp(KEY_STEP)
    else if (event.key === 'ArrowDown') controls.rotateUp(-KEY_STEP)
    else if (event.key === '+' || event.key === '=') controls.dollyIn(0.85)
    else if (event.key === '-') controls.dollyOut(0.85)
    else return
    event.preventDefault()
  }

  return (
    <div
      ref={container}
      role="application"
      aria-label={`3D model of ${label}. Arrow keys turn it, plus and minus zoom.`}
      tabIndex={0}
      onKeyDown={onKeyDown}
      className="h-full w-full overflow-hidden"
    />
  )
}
