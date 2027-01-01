import { sceneColours } from './palettes'
import { drawParticles } from './particles'
import { DISCS, HILLS, VERTEX, ZEN } from './shaders'
import type { Sky } from './sky'
import type { LockSeason, LockStyle } from './types'
import { DROP_POINT, LogoWriter, writingAt } from './writing'

/** One picture of the background: what to show, and at which second of the animation. */
export interface Frame {
  style: LockStyle
  season: LockSeason
  sky: Sky
  /** 0 day colours, 1 night colours */
  night: number
  time: number
  /** Zen: the square for the logo, in CSS pixels from the top left */
  logo: { x: number; y: number; size: number }
}

type Uniform = 'R' | 'T' | 'C' | 'N' | 'S' | 'M' | 'Z'
interface Program {
  program: WebGLProgram
  uniforms: Record<Uniform, WebGLUniformLocation | null>
}

// The backgrounds are soft, so more pixels than this cost battery without looking better
const MAX_PIXELS = 1.6e6

/** Draws the lock screen: a WebGL canvas, and a 2D one in front for what falls or floats. */
export class LockScene {
  private gl: WebGLRenderingContext | null
  private g: CanvasRenderingContext2D | null
  private writer?: LogoWriter
  private programs: Partial<Record<LockStyle, Program>> = {}

  constructor(
    private back: HTMLCanvasElement,
    private front: HTMLCanvasElement,
    /** Called when something has loaded that belongs in the picture */
    private onReady: () => void,
  ) {
    this.gl = back.getContext('webgl', { antialias: false, powerPreference: 'low-power' })
    this.g = front.getContext('2d')
    this.setUp()
  }

  /** Call again when the browser gives back a lost WebGL context. */
  setUp(): void {
    const gl = this.gl
    this.programs = {}
    if (!gl) return
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
    gl.enableVertexAttribArray(0)
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
  }

  resize(): void {
    const { clientWidth: width, clientHeight: height } = this.back
    const density = Math.min(window.devicePixelRatio || 1, 2)
    const scale = Math.min(density, Math.sqrt(MAX_PIXELS / Math.max(1, width * height)))
    this.back.width = Math.round(width * scale)
    this.back.height = Math.round(height * scale)
    this.front.width = Math.round(width * density)
    this.front.height = Math.round(height * density)
  }

  /** Returns false if the background itself couldn't be drawn (no WebGL). */
  draw(frame: Frame): boolean {
    this.drawFront(frame)
    return this.drawBack(frame)
  }

  dispose(): void {
    // Browsers allow only a few contexts at once and free them late on their own
    this.gl?.getExtension('WEBGL_lose_context')?.loseContext()
    this.gl = null
    this.g = null
  }

  private drawBack({ style, season, sky, night, time, logo }: Frame): boolean {
    const gl = this.gl
    if (!gl || gl.isContextLost()) return false
    const built = (this.programs[style] ??= this.build(style) ?? undefined)
    if (!built) return false
    const { program, uniforms } = built
    gl.viewport(0, 0, this.back.width, this.back.height)
    gl.useProgram(program)
    gl.uniform2f(uniforms.R, this.back.width, this.back.height)
    gl.uniform1f(uniforms.T, time)
    gl.uniform3fv(uniforms.C, sceneColours(style, season, night))
    gl.uniform1f(uniforms.N, night)
    gl.uniform4f(uniforms.S, sky.sun.x, sky.sun.y, 0, sky.warmth)
    gl.uniform4f(uniforms.M, sky.moon.x, sky.moon.y, sky.phase, -sky.moon.x * 0.6)
    if (style === 'zen') {
      const { clientWidth: width, clientHeight: height } = this.back
      gl.uniform3f(
        uniforms.Z,
        (logo.x + DROP_POINT.x * logo.size) / width,
        1 - (logo.y + DROP_POINT.y * logo.size) / height,
        writingAt(time).ripple ?? -1,
      )
    }
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    return true
  }

  private drawFront({ style, season, night, time, logo }: Frame): void {
    const g = this.g
    const { clientWidth: width, clientHeight: height } = this.back
    if (!g || !width || !height) return
    g.setTransform(this.front.width / width, 0, 0, this.front.height / height, 0, 0)
    g.clearRect(0, 0, width, height)
    if (style === 'zen') {
      this.writer ??= new LogoWriter(this.onReady)
      this.writer.draw(g, logo, writingAt(time), night > 0.5 ? '#f1f4f8' : '#14181f')
    }
    if (style !== 'hills') return
    if (night < 1) drawParticles(g, width, height, time, season, false, 1 - night)
    if (night > 0) drawParticles(g, width, height, time, season, true, night)
  }

  private build(style: LockStyle): Program | null {
    const gl = this.gl!
    const program = gl.createProgram()
    const sources: [number, string][] = [
      [gl.VERTEX_SHADER, VERTEX],
      [gl.FRAGMENT_SHADER, { discs: DISCS, hills: HILLS, zen: ZEN }[style]],
    ]
    for (const [type, source] of sources) {
      const shader = gl.createShader(type)
      if (!shader) return null
      gl.shaderSource(shader, source)
      gl.compileShader(shader)
      gl.attachShader(program, shader)
    }
    gl.bindAttribLocation(program, 0, 'a')
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      console.warn('Lock screen background unavailable:', gl.getProgramInfoLog(program))
      return null
    }
    const at = (name: Uniform) => gl.getUniformLocation(program, name)
    return {
      program,
      uniforms: {
        R: at('R'),
        T: at('T'),
        C: at('C'),
        N: at('N'),
        S: at('S'),
        M: at('M'),
        Z: at('Z'),
      },
    }
  }
}
