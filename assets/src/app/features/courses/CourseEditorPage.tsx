import { Button, Modal, Notice } from '@wordpress/components';
import { lazy, Suspense, useEffect, useState } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { useBootstrap } from '../../bootstrap/BootstrapContext';
import { hasCapability } from '../../bootstrap/config';
import { BuilderSaveProvider } from '../../hooks/useBuilderSave';
import { getCourse } from './api';
import { CoursePlacement } from '../curriculum';
import { CourseForm } from './CourseForm';
import { CourseViewLink } from './CourseViewLink';
import type { CourseDetail } from './types';

const CourseOutline = lazy( () =>
	import(
		/* webpackChunkName: "admin-app-course-structure" */ '../course-structure/public'
	).then( ( module ) => ( { default: module.CourseOutline } ) )
);

const PublicationPanel = lazy( () =>
	import(
		/* webpackChunkName: "admin-app-course-structure" */ '../course-structure/public'
	).then( ( module ) => ( { default: module.PublicationPanel } ) )
);

type Tab = 'details' | 'outline';

const TABS: { id: Tab; label: () => string }[] = [
	{ id: 'details', label: () => __( 'Basics', 'ohmylms' ) },
	{ id: 'outline', label: () => __( 'Lessons', 'ohmylms' ) },
];

/**
 * Address of one step of the editor.
 *
 * @param id   Course id.
 * @param step Step id.
 */
function stepLink( id: number, step: Tab ) {
	return 'details' === step
		? `/courses/${ id }`
		: `/courses/${ id }/${ step }`;
}

function routeId( value: string | undefined ): number | null {
	return value && /^[1-9]\d*$/.test( value ) ? Number( value ) : null;
}

/**
 * View/Preview link for the builder bar. Loads the course once, and again when `refresh` changes, so the
 * label follows a publication.
 *
 * @param props         Component props.
 * @param props.id      Course id.
 * @param props.refresh Changes when the course may have changed status.
 * @param props.onLoad  Receives the loaded course.
 */
function CourseViewAction( {
	id,
	refresh,
	onLoad,
}: {
	id: number;
	refresh: number;
	onLoad?: ( course: CourseDetail ) => void;
} ) {
	const [ course, setCourse ] = useState< CourseDetail | null >( null );
	useEffect( () => {
		const controller = new AbortController();
		getCourse( id, controller.signal ).then(
			( loaded ) => {
				if ( ! controller.signal.aborted ) {
					setCourse( loaded );
					onLoad?.( loaded );
				}
			},
			() => undefined
		);
		return () => controller.abort();
	}, [ id, refresh, onLoad ] );
	return course ? <CourseViewLink course={ course } /> : null;
}

/**
 * Course editor at `#/courses/:id/:tab?`, shown as a builder with two steps: Basics (metadata and thumbnail) and Lessons (units and activity placements beside the
 * curriculum's skills). The bar has one Save, which runs the open step's own save, and Publish for
 * administrators, which opens the one-step publication of the saved course. Publication needs
 * `manage_options`, as on the server. The old `/settings` step opens Basics.
 */
export default function CourseEditorPage() {
	const navigate = useNavigate();
	const params = useParams();
	const id = routeId( params.id );
	const [ publishing, setPublishing ] = useState( false );
	const [ published, setPublished ] = useState( 0 );
	// Full screen: while the editor is open the admin menu and the hub's own header are hidden (see editors.css).
	useEffect( () => {
		document.body.classList.add( 'oml-builder-fullscreen' );
		return () => document.body.classList.remove( 'oml-builder-fullscreen' );
	}, [] );
	const { user } = useBootstrap();
	const admin = hasCapability( user.capabilities, 'manage_options' );
	const tab = TABS.find( ( row ) => row.id === ( params.tab ?? 'details' ) );
	const [ loaded, setLoaded ] = useState< CourseDetail | null >( null );
	// Steps the user has opened stay mounted, hidden, so their edits survive moving between steps.
	const [ openedOutline, setOpenedOutline ] = useState( false );

	const [ openedForm, setOpenedForm ] = useState( 'details' === tab?.id );
	useEffect( () => {
		if ( 'outline' === tab?.id ) {
			setOpenedOutline( true );
		} else if ( 'details' === tab?.id ) {
			setOpenedForm( true );
		}
	}, [ tab ] );
	const formStep = 'details' === tab?.id;

	const at = tab ? TABS.indexOf( tab ) : -1;
	const previous = at > 0 ? TABS[ at - 1 ] : undefined;
	const next = at >= 0 ? TABS[ at + 1 ] : undefined;
	// The former Additional and Skill coverage steps live on Basics and Curriculum now.
	if ( null !== id && 'settings' === params.tab ) {
		return <Navigate to={ stepLink( id, 'details' ) } replace />;
	}
	if ( null !== id && 'coverage' === params.tab ) {
		return <Navigate to={ stepLink( id, 'outline' ) } replace />;
	}
	if ( null === id || ! tab ) {
		return (
			<>
				<h2>{ __( 'Course', 'ohmylms' ) }</h2>
				<Notice status="error" isDismissible={ false }>
					{ __( 'This course link is invalid.', 'ohmylms' ) }
				</Notice>
				<Link to="/courses">
					{ __( 'Back to courses', 'ohmylms' ) }
				</Link>
			</>
		);
	}
	return (
		<BuilderSaveProvider
			render={ ( step ) => {
				// The Basics form holds the freshest saved course once it has been opened.
				const saved =
					( step?.course as CourseDetail | undefined ) ?? loaded;
				return (
					<div className="oml-editor" key={ id }>
						<header className="oml-builder-bar">
							<div className="oml-builder-lead">
								<p className="oml-editor-breadcrumb">
									<Link to="/courses">
										{ __( 'Back to courses', 'ohmylms' ) }
									</Link>
								</p>
								<strong className="oml-builder-title">
									{ __( 'Course builder', 'ohmylms' ) }
								</strong>
							</div>
							<nav
								className="oml-editor-tabs oml-editor-steps"
								aria-label={ __(
									'Course editor sections',
									'ohmylms'
								) }
							>
								{ TABS.map( ( row ) => (
									<Link
										key={ row.id }
										to={ stepLink( id, row.id ) }
										className={
											row.id === tab.id
												? 'oml-editor-tab is-active'
												: 'oml-editor-tab'
										}
										aria-current={
											row.id === tab.id
												? 'page'
												: undefined
										}
									>
										{ row.label() }
									</Link>
								) ) }
							</nav>
							<div className="oml-builder-end">
								{ step?.course && 0 === published ? (
									<CourseViewLink
										course={ step.course as CourseDetail }
									/>
								) : (
									( 'outline' === tab.id ||
										published > 0 ) && (
										<CourseViewAction
											key={ id }
											id={ id }
											refresh={ published }
											onLoad={ setLoaded }
										/>
									)
								) }
								<Button
									variant="secondary"
									disabled={
										! step || ! step.dirty || step.busy
									}
									isBusy={ Boolean( step?.busy ) }
									onClick={ () => step?.save() }
								>
									{ __( 'Save', 'ohmylms' ) }
								</Button>
								{ admin && (
									<Button
										variant="primary"
										onClick={ () => {
											// Publishing uses the saved course, so save what is open first.
											if ( step?.dirty && ! step.busy ) {
												step.save();
											}
											setPublishing( true );
										} }
									>
										{ __( 'Publish', 'ohmylms' ) }
									</Button>
								) }
							</div>
						</header>
						{ ( formStep || openedForm ) && (
							<div hidden={ ! formStep }>
								<CourseForm id={ id } />
								<details className="oml-course-placement">
									<summary>
										{ __(
											'Show in the student library (optional)',
											'ohmylms'
										) }
									</summary>
									<CoursePlacement course={ id } />
								</details>
							</div>
						) }
						<Suspense
							fallback={
								<p role="status">
									{ __( 'Loading…', 'ohmylms' ) }
								</p>
							}
						>
							{ ( 'outline' === tab.id || openedOutline ) && (
								<div hidden={ 'outline' !== tab.id }>
									<CourseOutline
										id={ id }
										kids={
											'kids' === saved?.course_experience
										}
										title={ saved?.title }
									/>
								</div>
							) }
						</Suspense>
						{ previous || next ? (
							<nav
								className="oml-editor-stepnav"
								aria-label={ __(
									'Course editor steps',
									'ohmylms'
								) }
							>
								{ previous ? (
									<Link to={ stepLink( id, previous.id ) }>
										{ sprintf(
											/* translators: %s: name of the previous step. */
											__( 'Previous: %s', 'ohmylms' ),
											previous.label()
										) }
									</Link>
								) : (
									<span />
								) }
								{ next && (
									<Link to={ stepLink( id, next.id ) }>
										{ sprintf(
											/* translators: %s: name of the next step. */
											__( 'Next: %s', 'ohmylms' ),
											next.label()
										) }
									</Link>
								) }
							</nav>
						) : null }
						{ publishing && admin && (
							<Modal
								title={ __( 'Publish course', 'ohmylms' ) }
								onRequestClose={ () => setPublishing( false ) }
								shouldCloseOnClickOutside={ false }
							>
								{ step?.busy && (
									<p role="status">
										{ __(
											'Saving your changes…',
											'ohmylms'
										) }
									</p>
								) }
								{ step?.dirty && ! step.busy && (
									<Notice
										status="warning"
										isDismissible={ false }
									>
										{ __(
											'Some changes could not be saved. Close this, fix the highlighted fields and save; publishing uses the saved course.',
											'ohmylms'
										) }
									</Notice>
								) }
								<Suspense
									fallback={
										<p role="status">
											{ __( 'Loading…', 'ohmylms' ) }
										</p>
									}
								>
									<PublicationPanel
										course={ id }
										disabled={ Boolean(
											step?.dirty || step?.busy
										) }
										onPublished={ () =>
											setPublished(
												( count ) => count + 1
											)
										}
										onClose={ () => setPublishing( false ) }
										onEdit={ () => {
											setPublishing( false );
											navigate(
												stepLink( id, 'outline' )
											);
										} }
										viewLink={
											<CourseViewAction
												id={ id }
												refresh={ published }
											/>
										}
									/>
								</Suspense>
							</Modal>
						) }
					</div>
				);
			} }
		/>
	);
}
