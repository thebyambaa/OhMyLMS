import { useEffect, useState } from '@wordpress/element';
import { __ } from '@wordpress/i18n';
import { Branding } from './Branding';

/**
 * Settings: general note, branding, mascot and the role rules already enforced by the server.
 *
 * @param props        Props.
 * @param props.school Selected school.
 * @param props.pane   general, branding, mascot or roles.
 */
export function SettingsPanel( {
	school,
	pane,
}: {
	school: number;
	pane: string;
} ) {
	const [ tab, setTab ] = useState( pane );
	useEffect( () => {
		const asked = new URLSearchParams( window.location.search ).get(
			'pane'
		);
		if (
			asked === 'general' ||
			asked === 'branding' ||
			asked === 'mascot' ||
			asked === 'roles'
		) {
			setTab( asked );
			return;
		}
		setTab( pane );
	}, [ pane ] );
	const tabs: Array< [ string, string ] > = [
		[ 'general', __( 'General', 'ohmylms' ) ],
		[ 'branding', __( 'Branding', 'ohmylms' ) ],
		[ 'mascot', __( 'Mascot', 'ohmylms' ) ],
		[ 'roles', __( 'Roles & permissions', 'ohmylms' ) ],
	];
	const body = ( () => {
		if ( 'general' === tab ) {
			return (
				<section>
					<h2>{ __( 'General', 'ohmylms' ) }</h2>
					<p className="oml-dash-note">
						{ __(
							'The school and the period in the top bar apply to Home. WordPress settings, plugins and updates stay in wp-admin.',
							'ohmylms'
						) }
					</p>
				</section>
			);
		}
		if ( 'roles' === tab ) {
			return (
				<section>
					<h2>{ __( 'Roles & permissions', 'ohmylms' ) }</h2>
					<p className="oml-dash-note">
						{ __(
							'A site owner sees every school. A school admin sees only their school. A teacher sees only their classes and the content they can edit. WordPress capabilities and school memberships decide this. There is no separate role table.',
							'ohmylms'
						) }
					</p>
				</section>
			);
		}
		return (
			<Branding
				school={ school }
				focus={ 'mascot' === tab ? 'mascot' : 'branding' }
			/>
		);
	} )();
	return (
		<section>
			<div
				className="oml-dash-actions"
				role="tablist"
				aria-label={ __( 'Settings', 'ohmylms' ) }
			>
				{ tabs.map( ( [ id, label ] ) => (
					<button
						key={ id }
						type="button"
						role="tab"
						aria-selected={ tab === id }
						className={
							tab === id
								? 'oml-dash-btn is-primary'
								: 'oml-dash-btn'
						}
						onClick={ () => setTab( id ) }
					>
						{ label }
					</button>
				) ) }
			</div>
			{ body }
		</section>
	);
}
