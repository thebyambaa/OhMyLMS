export interface DrawPoint {
	x: number;
	y: number;
	start: boolean;
}

export const MAX_POINTS: number;

export function pointIn(
	rect: { left: number; top: number; width: number; height: number },
	x: number,
	y: number
): { x: number; y: number } | null;

export function addPoint(
	points: DrawPoint[],
	point: { x: number; y: number },
	start: boolean
): DrawPoint[];

export function undoStroke( points: DrawPoint[] ): DrawPoint[];

export function toPath(
	points: Array< { x: number; y: number; start?: boolean } >
): string;

export function mountPhotoDraw(
	layer: SVGSVGElement,
	path: SVGPathElement,
	options: { points?: DrawPoint[]; onChange: ( points: DrawPoint[] ) => void }
): {
	start: () => void;
	stop: () => void;
	undo: () => void;
	clear: () => void;
	points: () => DrawPoint[];
};
