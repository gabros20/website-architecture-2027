// fluid-design 3.1.0 · GENERATED from fluid.config.json (range mode, frame 1440×900, phone 360) — do not edit. Run `fluid generate`.

export type FluidToken = 'space-section' | 'space-gutter' | 'step-0' | 'step-1' | 'step-2' | 'step-3'
export type FluidName = FluidToken | 'gutter' | 'screen' | 'k'

export declare const MODE: 'frame' | 'range' | 'static'
export declare const FRAME: Readonly<{ width: number; height: number }>
export declare const PHONE: Readonly<{ width: number }>
export declare const TABLET: Readonly<{ width: number; from: number }> | null
export declare const DESKTOP_FROM: number
export declare const DESKTOP_QUERY: string
export declare const PHONE_QUERY: string
export declare const TOKENS: readonly FluidToken[]

/** A token's current value in px where `el` is (default: the root). */
export declare function px(name: FluidName, el?: Element): number
/** `n` drawn px at the current scale. */
export declare function k(n: number, el?: Element): number
