export interface BloxdInputHooks {
  onMine: () => void;
  onPlace: () => void;
  onPick?: () => void;
  onHotbarWheel?: (direction: number) => void;
  onLockChange?: (locked: boolean) => void;
}
interface FirstPersonCamera { rotation: { x: number; y: number } }

/** Typed mouse and touch input for a responsive first-person voxel controller. */
export class BloxdInputController {
  private readonly canvas: HTMLCanvasElement;
  private readonly camera: FirstPersonCamera;
  private readonly hooks: BloxdInputHooks;
  private readonly sensitivity: number;
  private touchLookPointer: number | null = null;
  private lastTouchX = 0;
  private lastTouchY = 0;
  private disposed = false;

  constructor(canvas: HTMLCanvasElement, camera: FirstPersonCamera, hooks: BloxdInputHooks, sensitivity = 0.00225) {
    this.canvas = canvas;
    this.camera = camera;
    this.hooks = hooks;
    this.sensitivity = sensitivity;
    this.canvas.addEventListener("click", this.handleClick);
    this.canvas.addEventListener("pointerdown", this.handlePointerDown);
    this.canvas.addEventListener("pointermove", this.handlePointerMove);
    this.canvas.addEventListener("pointerup", this.handlePointerEnd);
    this.canvas.addEventListener("pointercancel", this.handlePointerEnd);
    this.canvas.addEventListener("contextmenu", this.handleContextMenu);
    this.canvas.addEventListener("wheel", this.handleWheel, { passive: false });
    document.addEventListener("pointerlockchange", this.handlePointerLockChange);
  }

  private readonly handleClick = (): void => {
    if (window.matchMedia("(pointer:fine)").matches && document.pointerLockElement !== this.canvas) {
      try {
        const result = this.canvas.requestPointerLock() as unknown as Promise<void> | undefined;
        if (result) void result.catch(() => undefined);
      } catch {
        // Pointer lock is optional; touch controls remain available.
      }
    }
  };

  private readonly handlePointerDown = (event: PointerEvent): void => {
    if (event.pointerType === "mouse") {
      if (document.pointerLockElement !== this.canvas) return;
      if (event.button === 0) this.hooks.onMine();
      else if (event.button === 2) this.hooks.onPlace();
      else if (event.button === 1) {
        event.preventDefault();
        this.hooks.onPick?.();
      }
      return;
    }
    // The left side is reserved for the movement stick; the right side controls the view.
    if (event.clientX <= window.innerWidth * 0.36) return;
    this.touchLookPointer = event.pointerId;
    this.lastTouchX = event.clientX;
    this.lastTouchY = event.clientY;
    try { this.canvas.setPointerCapture(event.pointerId); } catch { /* Interrupted gesture. */ }
  };

  private readonly handlePointerMove = (event: PointerEvent): void => {
    if (event.pointerType === "mouse" && document.pointerLockElement === this.canvas) {
      this.applyLook(event.movementX, event.movementY);
      return;
    }
    if (event.pointerId !== this.touchLookPointer) return;
    this.applyLook(event.clientX - this.lastTouchX, event.clientY - this.lastTouchY);
    this.lastTouchX = event.clientX;
    this.lastTouchY = event.clientY;
  };

  private applyLook(dx: number, dy: number): void {
    this.camera.rotation.y += dx * this.sensitivity;
    this.camera.rotation.x = Math.max(-1.48, Math.min(1.48, this.camera.rotation.x + dy * this.sensitivity));
  }

  private readonly handlePointerEnd = (event: PointerEvent): void => {
    if (event.pointerId === this.touchLookPointer) this.touchLookPointer = null;
  };
  private readonly handleContextMenu = (event: MouseEvent): void => { event.preventDefault(); };
  private readonly handleWheel = (event: WheelEvent): void => {
    if (Math.abs(event.deltaY) < 1) return;
    event.preventDefault();
    this.hooks.onHotbarWheel?.(event.deltaY > 0 ? 1 : -1);
  };
  private readonly handlePointerLockChange = (): void => {
    this.hooks.onLockChange?.(document.pointerLockElement === this.canvas);
  };

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.canvas.removeEventListener("click", this.handleClick);
    this.canvas.removeEventListener("pointerdown", this.handlePointerDown);
    this.canvas.removeEventListener("pointermove", this.handlePointerMove);
    this.canvas.removeEventListener("pointerup", this.handlePointerEnd);
    this.canvas.removeEventListener("pointercancel", this.handlePointerEnd);
    this.canvas.removeEventListener("contextmenu", this.handleContextMenu);
    this.canvas.removeEventListener("wheel", this.handleWheel);
    document.removeEventListener("pointerlockchange", this.handlePointerLockChange);
    this.touchLookPointer = null;
  }
}
