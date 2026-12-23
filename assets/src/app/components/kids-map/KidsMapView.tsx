/**
 * The Kids map, shared by the student's course page and the course editor. The markup is styled by
 * assets/css/learner-journey.css; labels come from the caller.
 */
import type { HTMLAttributes, ReactNode } from 'react';

export type KidsStatus = 'ready' | 'complete' | 'locked';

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
 * One unit: its heading and the path of steps.
 *
 * @param props          Component props; the rest goes to the section.
 * @param props.header   Unit heading.
 * @param props.children Steps.
 * @param props.footer   Content under the path.
 */
export function KidsUnitView( {
	header,
	children,
	footer,
	...section
}: HTMLAttributes< HTMLElement > & {
	header: ReactNode;
	footer?: ReactNode;
} ) {
	return (
		<section className="oml-kids-unit" { ...section }>
			{ header }
			<ol className="oml-kids-path">{ children }</ol>
			{ footer }
		</section>
	);
}

/**
 * One step on the path.
 *
 * @param props        Component props; the rest goes to the list item.
 * @param props.status What the child can do with the step.
 */
export function KidsStepView( {
	status,
	...item
}: HTMLAttributes< HTMLLIElement > & {
	status: KidsStatus;
	'data-oml-drop'?: string;
} ) {
	return <li className={ `oml-kids-step is-${ status }` } { ...item } />;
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
