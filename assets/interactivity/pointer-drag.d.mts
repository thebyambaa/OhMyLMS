export const DRAG_THRESHOLD: number;
export const DRAGGING_CLASS: string;
export const READY_CLASS: string;

export interface Transfer {
	effectAllowed: string;
	dropEffect: string;
	readonly types: string[];
	setData: ( type: string, value: string ) => void;
	getData: ( type: string ) => string;
}

export function startsFingerDrag( press: {
	pointerType?: string;
	button?: number;
	isPrimary?: boolean;
} ): boolean;

export function movedFarEnough(
	from: { x: number; y: number },
	to: { x: number; y: number },
	limit?: number
): boolean;

export function createTransfer(): Transfer;

export function dragEvent(
	type: string,
	point: { x: number; y: number },
	transfer: Transfer
): Event;

export function bridgeTouchDrag(
	root: HTMLElement,
	options: {
		itemSelector: string;
		targetSelector: string;
		handleSelector?: string;
		announce?: ( message: string ) => void;
	}
): () => void;
