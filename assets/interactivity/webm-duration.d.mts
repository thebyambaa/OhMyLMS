/** A WebM recording with its duration written in, or the same blob when that is not possible. */
export function withDuration( blob: Blob, durationMs: number ): Promise< Blob >;
