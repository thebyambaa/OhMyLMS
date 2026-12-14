import { Suspense, lazy } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { Notice } from '@wordpress/components';

const ReviewQueue = lazy( () =>
	import( '../../dashboard/review-queue' ).then( ( mod ) => ( {
		default: mod.ReviewQueue,
	} ) )
);

/**
 * Progress book › Portfolio: the journal posts waiting for review and the approved work of the classes the
 * user teaches. It reuses the journal's own review queue and records, so nothing is stored twice. Reviewing
 * or approving a post never changes a skill level or a grade, and sharing with a family is a separate step.
 */
export default function PortfolioPage() {
	return (
		<>
			<Notice status="info" isDismissible={ false }>
				{ __(
					'Approved journal work is evidence to inspect. It does not change skill levels or grades, and a family only sees posts that were shared with them.',
					'ohmylms'
				) }
			</Notice>
			<Suspense fallback={ <p>{ __( 'Loading…', 'ohmylms' ) }</p> }>
				<ReviewQueue />
			</Suspense>
		</>
	);
}
