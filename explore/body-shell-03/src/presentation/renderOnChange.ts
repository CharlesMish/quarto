import type { Scene } from "@babylonjs/core/scene";
import type { ArcRotateCamera } from "@babylonjs/core/Cameras/arcRotateCamera";

/**
 * Keep Babylon's input and timing clocks running. Skip the much more expensive
 * traversal, shadow pass and screen effects once the visible scene settles.
 * The engine retains its drawing buffer. Input is sampled exactly once per tick.
 */
export function renderOnChange(scene: Scene, camera: ArcRotateCamera, playing: () => boolean): () => void {
  const engine = scene.getEngine();
  let pending = true;
  let waiting = false;
  const request = () => { pending = true; };
  // Post-processing can rebuild projection matrices for intermediate render
  // targets. Only a change in the actual orbit should wake a settled frame.
  let alpha = NaN, beta = NaN, radius = NaN;
  const target = camera.target.clone();
  const resize = engine.onResizeObservable.add(request);
  const restore = engine.onContextRestoredObservable.add(request);
  document.addEventListener("visibilitychange", request);
  scene.skipPointerMovePicking = true;
  const tick = (): void => {
    if (document.hidden || scene.isDisposed) return;
    camera.update();
    const sameView = alpha === camera.alpha && beta === camera.beta
      && radius === camera.radius && target.equals(camera.target);
    if (!pending && !playing() && sameView) return;
    alpha = camera.alpha;
    beta = camera.beta;
    radius = camera.radius;
    target.copyFrom(camera.target);
    pending = false;
    scene.render(false);
    // Switching material, section or shadow tiers may compile a shader
    // asynchronously. Paint the complete result even when the user stops.
    if (!pending && !playing() && !waiting && !scene.isReady()) {
      waiting = true;
      scene.executeWhenReady(() => { waiting = false; request(); });
    }
  };
  engine.runRenderLoop(tick);
  scene.onDisposeObservable.add(() => {
    engine.stopRenderLoop(tick);
    engine.onResizeObservable.remove(resize);
    engine.onContextRestoredObservable.remove(restore);
    document.removeEventListener("visibilitychange", request);
  });
  return request;
}
