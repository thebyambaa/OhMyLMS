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

export function buildDiagramLabels(
	root: HTMLElement,
	stage: HTMLElement,
	config: {
		targets?: Array< {
			id: string;
			x: number | string;
			y: number | string;
		} >;
		choices?: Array< string | Partial< DiagramChoice > >;
	}
): void;
