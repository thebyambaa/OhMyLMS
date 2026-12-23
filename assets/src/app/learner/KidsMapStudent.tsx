import {
	KidsContinue,
	KidsHeading,
	KidsStepFace,
	KidsStepView,
	KidsUnitView,
	type KidsStatus,
} from '../components/kids-map/KidsMapView';

/** What templates/student-hub/kids-course.php sends. Locked steps have no address. */
export interface KidsMapData {
	back: { url: string; label: string };
	eyebrow: string;
	title: string;
	intro: string;
	done: number;
	total: number;
	progressLabel: string;
	summary: string;
	next: { url: string; name: string } | null;
	continueLabel: string;
	message: string;
	units: {
		title: string;
		items: {
			number: number;
			name: string;
			url: string;
			status: KidsStatus;
			statusLabel: string;
			current: boolean;
		}[];
	}[];
}

/**
 * The Kids map as the student sees it.
 *
 * @param props      Component props.
 * @param props.data Map of the course for this learner.
 */
export function KidsMapStudent( { data }: { data: KidsMapData } ) {
	return (
		<>
			<KidsHeading
				back={
					<a href={ data.back.url }>&larr; { data.back.label }</a>
				}
				eyebrow={ data.eyebrow }
				title={ data.title }
				intro={ data.intro }
				done={ data.done }
				total={ data.total }
				progressLabel={ data.progressLabel }
				summary={ data.summary }
			>
				{ data.next ? (
					<KidsContinue
						href={ data.next.url }
						label={ data.continueLabel }
						name={ data.next.name }
					/>
				) : (
					<p className="oml-kids-celebrate">{ data.message }</p>
				) }
			</KidsHeading>
			{ data.units.map( ( unit, index ) => (
				<KidsUnitView
					key={ index }
					id={ `hub-unit-${ index + 1 }` }
					aria-labelledby={ `kids-unit-${ index }` }
					header={
						<h2 id={ `kids-unit-${ index }` }>{ unit.title }</h2>
					}
				>
					{ unit.items.map( ( item ) => {
						const face = (
							<KidsStepFace
								mark={
									'complete' === item.status
										? '✓'
										: item.number
								}
								name={ item.name }
								status={ item.statusLabel }
							/>
						);
						return (
							<KidsStepView
								key={ item.number }
								status={ item.status }
							>
								{ 'locked' === item.status ? (
									<div aria-disabled="true">{ face }</div>
								) : (
									<a
										href={ item.url }
										aria-current={
											item.current ? 'step' : undefined
										}
									>
										{ face }
									</a>
								) }
							</KidsStepView>
						);
					} ) }
				</KidsUnitView>
			) ) }
		</>
	);
}
