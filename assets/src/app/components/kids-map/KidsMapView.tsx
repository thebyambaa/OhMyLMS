/**
 * The Kids map, shared by the student's course page and the course editor. The markup is styled by
 * assets/css/learner-journey.css; labels come from the caller.
 */
import type { CSSProperties, HTMLAttributes, ReactNode } from 'react';
import { COLUMNS, ROW, toCell } from './layout';

export type KidsStatus = 'ready' | 'complete' | 'locked';

/** Preset chapter colors and step shapes; the server accepts the same lists. */
export const COLORS = [
	'pink',
	'orange',
	'green',
	'purple',
	'blue',
	'teal',
] as const;
export const SHAPES = [ 'round', 'square', 'hexagon', 'star' ] as const;

/** Animated pictures an author can put between steps. */
export const DECORATIONS: Record< string, string > = {
	owl: '🦉',
	frog: '🐸',
	turtle: '🐢',
	butterfly: '🦋',
	tree: '🌳',
	flower: '🌻',
	rocket: '🚀',
	star: '🌟',
};

/**
 * Grid placement of the item at a position.
 *
 * @param position Position, left to right then top to bottom.
 */
export function gridPlace( position: number ): CSSProperties {
	const { row, col } = toCell( position );
	return { gridRow: row + 1, gridColumn: col + 1 };
}

const middle = ( position: number ) => ( {
	x: `${ ( ( toCell( position ).col + 0.5 ) / COLUMNS ) * 100 }%`,
	y: toCell( position ).row * ROW + 56,
} );

/**
 * A moving picture that only decorates the map.
 *
 * @param props      Component props.
 * @param props.kind One of DECORATIONS.
 */
export function KidsPicture( { kind }: { kind: string } ) {
	return (
		<span className={ `oml-kids-picture is-${ kind }` } aria-hidden="true">
			{ DECORATIONS[ kind ] }
		</span>
	);
}

/**
 * Top of the map.
 *
 * @param props               Component props.
 * @param props.back          Link back to the course list, on the student page.
 * @param props.eyebrow       Line above the title.
 * @param props.title         Course title.
 * @param props.intro         Line under the title.
 * @param props.done          Finished steps.
 * @param props.total         All steps.
 * @param props.progressLabel Accessible name of the progress bar.
 * @param props.summary       Progress in words.
 * @param props.children      Continue button or a message.
 */
export function KidsHeading( {
	back,
	eyebrow,
	title,
	intro,
	done,
	total,
	progressLabel,
	summary,
	children,
}: {
	back?: ReactNode;
	eyebrow: string;
	title: string;
	intro: string;
	done: number;
	total: number;
	progressLabel: string;
	summary: string;
	children?: ReactNode;
} ) {
	return (
		<header className="oml-kids-heading">
			{ back }
			<p className="oml-kids-eyebrow">{ eyebrow }</p>
			<h1>{ title }</h1>
			<p>{ intro }</p>
			<progress
				value={ done }
				max={ Math.max( 1, total ) }
				aria-label={ progressLabel }
			/>
			<p>{ summary }</p>
			{ children }
		</header>
	);
}

/**
 * The big button to the next step. Without an address it is only a picture of the button.
 *
 * @param props       Component props.
 * @param props.href  Address of the next step.
 * @param props.label Button text.
 * @param props.name  Name of the next step.
 */
export function KidsContinue( {
	href,
	label,
	name,
}: {
	href?: string;
	label: string;
	name: string;
} ) {
	const face = (
		<>
			{ label } <span aria-hidden="true">&rarr;</span>
			<small>{ name }</small>
		</>
	);
	return href ? (
		<a className="oml-kids-continue" href={ href }>
			{ face }
		</a>
	) : (
		<span className="oml-kids-continue">{ face }</span>
	);
}

/**
 * One unit: its heading and the grid of steps, linked in order by a dotted line.
 *
 * @param props          Component props; the rest goes to the section.
 * @param props.header   Unit heading.
 * @param props.color    Chapter color, when one was chosen.
 * @param props.shape    Step shape, when one was chosen.
 * @param props.path     Positions of the steps in order.
 * @param props.rows     Rows of the grid.
 * @param props.children List items placed on the grid, the steps first.
 * @param props.footer   Content under the grid.
 */
export function KidsUnitView( {
	header,
	color,
	shape,
	path,
	rows,
	children,
	footer,
	...section
}: Omit< HTMLAttributes< HTMLElement >, 'color' > & {
	header: ReactNode;
	color?: string;
	shape?: string;
	path: number[];
	rows: number;
	footer?: ReactNode;
} ) {
	const classes = [
		'oml-kids-unit',
		color && `is-color-${ color }`,
		shape && `is-shape-${ shape }`,
	];
	return (
		<section
			className={ classes.filter( Boolean ).join( ' ' ) }
			{ ...section }
		>
			{ header }
			<div className="oml-kids-board">
				<svg
					className="oml-kids-lines"
					width="100%"
					height={ rows * ROW }
					aria-hidden="true"
				>
					{ path.slice( 1 ).map( ( position, index ) => {
						const from = middle( path[ index ]! );
						const to = middle( position );
						return (
							<line
								key={ position }
								x1={ from.x }
								y1={ from.y }
								x2={ to.x }
								y2={ to.y }
							/>
						);
					} ) }
				</svg>
				<ol className="oml-kids-path">{ children }</ol>
			</div>
			{ footer }
		</section>
	);
}

/**
 * One step on the grid.
 *
 * @param props          Component props; the rest goes to the list item.
 * @param props.status   What the child can do with the step.
 * @param props.position Place on the grid.
 * @param props.quiz     Quizzes have their own shape.
 * @param props.style
 */
export function KidsStepView( {
	status,
	position,
	quiz,
	style,
	...item
}: HTMLAttributes< HTMLLIElement > & {
	status: KidsStatus;
	position: number;
	quiz?: boolean;
	'data-oml-drop'?: string;
} ) {
	return (
		<li
			className={ `oml-kids-step is-${ status }${
				quiz ? ' is-quiz' : ''
			}` }
			style={ { ...gridPlace( position ), ...style } }
			{ ...item }
		/>
	);
}

/**
 * The bubble, name and state of a step; put it inside the step's link.
 *
 * @param props        Component props.
 * @param props.mark   Step number, or a tick when finished.
 * @param props.name   Step name.
 * @param props.status State in words.
 */
export function KidsStepFace( {
	mark,
	name,
	status,
}: {
	mark: ReactNode;
	name: string;
	status: string;
} ) {
	return (
		<>
			<span className="oml-kids-node" aria-hidden="true">
				{ mark }
			</span>
			<span className="oml-kids-step-title">{ name }</span>
			<small>{ status }</small>
		</>
	);
}
