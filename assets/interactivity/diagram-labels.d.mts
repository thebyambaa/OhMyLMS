export interface DiagramChoice {
	id: string;
	text: string;
	image_url: string;
	alt: string;
}

export function normalizeChoices(
	list: Array< string | Partial< DiagramChoice > >
): DiagramChoice[];

export function choiceName( choice: DiagramChoice ): string;

export interface DiagramTarget {
	id: string;
	x: number | string;
	y: number | string;
}

export function menuPlace(
	target: DiagramTarget,
	targets: DiagramTarget[]
): { left: boolean; room: number };

export function buildDiagramLabels(
	root: HTMLElement,
	stage: HTMLElement,
	config: {
		targets?: DiagramTarget[];
		choices?: Array< string | Partial< DiagramChoice > >;
	}
): void;
