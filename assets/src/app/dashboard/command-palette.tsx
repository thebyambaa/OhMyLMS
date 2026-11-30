import {
	useEffect,
	useId,
	useMemo,
	useRef,
	useState,
} from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { api, boot } from './api';

const HUB: Record< string, string > = {
	home: 'studio-home',
	schools: 'studio-schools',
	classes: 'studio-classes',
	people: 'studio-people',
	courses: 'studio-courses',
	quizzes: 'studio-quizzes',
	skills: 'studio-skills',
	content: 'studio-content',
	gradebook: 'studio-gradebook',
	review: 'studio-review',
	settings: 'studio-settings',
	showcase: 'studio-design',
	reports: 'studio-home',
	commerce: 'studio-home',
};

const RECENT = 'ohmylms-recent';

export interface RecentItem {
	kind: 'course' | 'quiz' | 'skill';
	id: number;
	title: string;
}

interface Extra {
	create?: string;
	role?: string;
	pane?: string;
	course?: string;
	quiz?: string;
	attach?: string;
}

interface Hit {
	id: string;
	label: string;
	hint: string;
	section: string;
	extra: Extra;
}

/**
 * Open a dashboard section. Inside the hub this loads the matching studio screen.
 * On the standalone dashboard it updates the address and tells the shell.
 *
 * @param section App section.
 * @param extra   Query flags such as create, role, course or quiz.
 */
export function openDestination( section: string, extra: Extra = {} ) {
	const url = new URL( window.location.href );
	if ( boot().section && HUB[ section ] ) {
		url.searchParams.set( 'hub_role', 'studio' );
		url.searchParams.set( 'hub_section', HUB[ section ] );
	} else {
		url.searchParams.set( 'section', section );
	}
	Object.entries( extra ).forEach( ( [ key, value ] ) => {
		if ( value ) {
			url.searchParams.set( key, value );
		}
	} );
	if ( boot().section ) {
		window.location.assign( url.toString() );
		return;
	}
	window.history.pushState( {}, '', url );
	window.dispatchEvent(
		new CustomEvent( 'ohmylms-nav', { detail: { section, ...extra } } )
	);
}

/**
 * Remember a course, quiz or skill the person just opened.
 *
 * @param item Recent item.
 */
export function remember( item: RecentItem ) {
	try {
		const parsed = JSON.parse(
			window.localStorage.getItem( RECENT ) || '[]'
		) as RecentItem[];
		const prior = Array.isArray( parsed ) ? parsed : [];
		const next = [
			item,
			...prior.filter(
				( row ) => ! ( row.kind === item.kind && row.id === item.id )
			),
		].slice( 0, 6 );
		window.localStorage.setItem( RECENT, JSON.stringify( next ) );
	} catch {
		// Private mode has no storage. Recent items are a convenience.
	}
}

/** Recently opened courses, quizzes and skills on this browser. */
export function recentItems(): RecentItem[] {
	try {
		const parsed = JSON.parse(
			window.localStorage.getItem( RECENT ) || '[]'
		) as RecentItem[];
		return Array.isArray( parsed ) ? parsed.slice( 0, 6 ) : [];
	} catch {
		return [];
	}
}

function destinations(): Hit[] {
	const nav = boot().nav;
	const rows: Hit[] = [];
	const add = ( hit: Hit, gate: string ) => {
		if ( nav.includes( gate ) ) {
			rows.push( hit );
		}
	};
	add(
		{
			id: 'home',
			label: __( 'Home', 'ohmylms' ),
			hint: __( 'Go', 'ohmylms' ),
			section: 'home',
			extra: {},
		},
		'home'
	);
	add(
		{
			id: 'new-course',
			label: __( 'New course', 'ohmylms' ),
			hint: __( 'Create', 'ohmylms' ),
			section: 'courses',
			extra: { create: 'course' },
		},
		'content'
	);
	add(
		{
			id: 'courses',
			label: __( 'Courses', 'ohmylms' ),
			hint: __( 'Go', 'ohmylms' ),
			section: 'courses',
			extra: {},
		},
		'content'
	);
	add(
		{
			id: 'new-quiz',
			label: __( 'New quiz', 'ohmylms' ),
			hint: __( 'Create', 'ohmylms' ),
			section: 'quizzes',
			extra: { create: 'quiz' },
		},
		'content'
	);
	add(
		{
			id: 'quizzes',
			label: __( 'Quizzes', 'ohmylms' ),
			hint: __( 'Go', 'ohmylms' ),
			section: 'quizzes',
			extra: {},
		},
		'content'
	);
	add(
		{
			id: 'skills',
			label: __( 'Skills', 'ohmylms' ),
			hint: __( 'Go', 'ohmylms' ),
			section: 'skills',
			extra: {},
		},
		'content'
	);
	add(
		{
			id: 'lessons',
			label: __( 'Lessons', 'ohmylms' ),
			hint: __( 'Go', 'ohmylms' ),
			section: 'content',
			extra: {},
		},
		'content'
	);
	add(
		{
			id: 'new-class',
			label: __( 'New class', 'ohmylms' ),
			hint: __( 'Create', 'ohmylms' ),
			section: 'classes',
			extra: { create: 'class' },
		},
		'classes'
	);
	add(
		{
			id: 'classes',
			label: __( 'Classes', 'ohmylms' ),
			hint: __( 'Go', 'ohmylms' ),
			section: 'classes',
			extra: {},
		},
		'classes'
	);
	add(
		{
			id: 'invite-teacher',
			label: __( 'Add a teacher', 'ohmylms' ),
			hint: __( 'Create', 'ohmylms' ),
			section: 'people',
			extra: { role: 'teacher', create: 'invite' },
		},
		'people'
	);
	add(
		{
			id: 'people',
			label: __( 'People', 'ohmylms' ),
			hint: __( 'Go', 'ohmylms' ),
			section: 'people',
			extra: {},
		},
		'people'
	);
	add(
		{
			id: 'gradebook',
			label: __( 'Student progress', 'ohmylms' ),
			hint: __( 'Go', 'ohmylms' ),
			section: 'gradebook',
			extra: {},
		},
		'gradebook'
	);
	add(
		{
			id: 'review',
			label: boot().waiting
				? sprintf(
						/* translators: %d: journal posts waiting for review. */
						__( 'Review student work (%d waiting)', 'ohmylms' ),
						boot().waiting || 0
					)
				: __( 'Review student work', 'ohmylms' ),
			hint: __( 'Go', 'ohmylms' ),
			section: 'review',
			extra: {},
		},
		'review'
	);
	add(
		{
			id: 'branding',
			label: __( 'Branding', 'ohmylms' ),
			hint: __( 'Go', 'ohmylms' ),
			section: 'settings',
			extra: { pane: 'branding' },
		},
		'settings'
	);
	add(
		{
			id: 'schools',
			label: __( 'Schools', 'ohmylms' ),
			hint: __( 'Go', 'ohmylms' ),
			section: 'schools',
			extra: {},
		},
		'schools'
	);
	return rows;
}

/**
 * Create button and search palette. Cmd/Ctrl-K opens it from any staff screen.
 */
export function CommandPalette() {
	const [ open, setOpen ] = useState( false );
	const [ query, setQuery ] = useState( '' );
	const [ active, setActive ] = useState( 0 );
	const [ courses, setCourses ] = useState<
		Array< { id: number; title: string } >
	>( [] );
	const [ quizzes, setQuizzes ] = useState<
		Array< { id: number; title: string } >
	>( [] );
	const [ skills, setSkills ] = useState<
		Array< { id: number; name: string } >
	>( [] );
	const titleId = useId();
	const listId = useId();
	const searchRef = useRef< HTMLInputElement >( null );

	useEffect( () => {
		const onKey = ( event: KeyboardEvent ) => {
			if ( ( event.metaKey || event.ctrlKey ) && event.key === 'k' ) {
				event.preventDefault();
				setOpen( true );
			}
		};
		window.addEventListener( 'keydown', onKey );
		return () => window.removeEventListener( 'keydown', onKey );
	}, [] );

	useEffect( () => {
		if ( ! open || ! boot().nav.includes( 'content' ) ) {
			return;
		}
		let live = true;
		void api< { courses: Array< { id: number; title: string } > } >(
			'/studio/courses'
		).then( ( body ) => {
			if ( live ) {
				setCourses( body.courses );
			}
		} );
		void api< { quizzes: Array< { id: number; title: string } > } >(
			'/studio/quizzes'
		).then( ( body ) => {
			if ( live ) {
				setQuizzes( body.quizzes );
			}
		} );
		void api< { skills: Array< { id: number; name: string } > } >(
			'/studio/skills'
		).then( ( body ) => {
			if ( live ) {
				setSkills( body.skills );
			}
		} );
		return () => {
			live = false;
		};
	}, [ open ] );

	const hits = useMemo( () => {
		const needle = query.trim().toLowerCase();
		const rows = destinations().filter( ( hit ) =>
			hit.label.toLowerCase().includes( needle )
		);
		recentItems().forEach( ( item ) => {
			if ( needle && ! item.title.toLowerCase().includes( needle ) ) {
				return;
			}
			rows.push( {
				id: `recent-${ item.kind }-${ item.id }`,
				label: item.title,
				hint: __( 'Recent', 'ohmylms' ),
				section: item.kind === 'course' ? 'courses' : 'quizzes',
				extra:
					item.kind === 'course'
						? { course: String( item.id ) }
						: { quiz: String( item.id ) },
			} );
		} );
		if ( needle ) {
			courses.forEach( ( course ) => {
				if ( course.title.toLowerCase().includes( needle ) ) {
					rows.push( {
						id: `course-${ course.id }`,
						label: course.title,
						hint: __( 'Course', 'ohmylms' ),
						section: 'courses',
						extra: { course: String( course.id ) },
					} );
				}
			} );
			quizzes.forEach( ( quiz ) => {
				if ( quiz.title.toLowerCase().includes( needle ) ) {
					rows.push( {
						id: `quiz-${ quiz.id }`,
						label: quiz.title,
						hint: __( 'Quiz', 'ohmylms' ),
						section: 'quizzes',
						extra: { quiz: String( quiz.id ) },
					} );
				}
			} );
			skills.forEach( ( skill ) => {
				if ( skill.name.toLowerCase().includes( needle ) ) {
					rows.push( {
						id: `skill-${ skill.id }`,
						label: skill.name,
						hint: __( 'Skill', 'ohmylms' ),
						section: 'skills',
						extra: {},
					} );
				}
			} );
		}
		return rows.slice( 0, 12 );
	}, [ query, courses, quizzes, skills ] );

	useEffect( () => {
		setActive( 0 );
	}, [ query, open ] );

	useEffect( () => {
		if ( open ) {
			searchRef.current?.focus();
		}
	}, [ open ] );

	function choose( hit: Hit | undefined ) {
		if ( ! hit ) {
			return;
		}
		setOpen( false );
		setQuery( '' );
		openDestination( hit.section, hit.extra );
	}

	return (
		<>
			<div className="oml-dash-tools">
				<button
					type="button"
					className="oml-dash-btn is-primary"
					onClick={ () => setOpen( true ) }
				>
					{ __( 'Create', 'ohmylms' ) }
				</button>
				<button
					type="button"
					className="oml-dash-btn"
					onClick={ () => setOpen( true ) }
				>
					{ __( 'Search', 'ohmylms' ) }
				</button>
			</div>
			{ open && (
				<dialog
					className="oml-dash-dialog oml-command"
					open
					aria-modal="true"
					aria-labelledby={ titleId }
				>
					<h2 id={ titleId }>
						{ __( 'Create or jump', 'ohmylms' ) }
					</h2>
					<label className="oml-dash-field" htmlFor={ listId }>
						{ __( 'Search', 'ohmylms' ) }
						<input
							id={ listId }
							ref={ searchRef }
							value={ query }
							placeholder={ __(
								'Course, quiz, skill or task',
								'ohmylms'
							) }
							onChange={ ( event ) =>
								setQuery( event.target.value )
							}
							onKeyDown={ ( event ) => {
								if ( event.key === 'Escape' ) {
									setOpen( false );
								}
								if ( event.key === 'ArrowDown' ) {
									event.preventDefault();
									setActive( ( value ) =>
										Math.min(
											value + 1,
											Math.max( 0, hits.length - 1 )
										)
									);
								}
								if ( event.key === 'ArrowUp' ) {
									event.preventDefault();
									setActive( ( value ) =>
										Math.max( 0, value - 1 )
									);
								}
								if ( event.key === 'Enter' ) {
									event.preventDefault();
									choose( hits[ active ] );
								}
							} }
						/>
					</label>
					<ul className="oml-command-list" role="listbox">
						{ hits.map( ( hit, index ) => (
							<li key={ hit.id }>
								<button
									type="button"
									role="option"
									aria-selected={ index === active }
									className={
										index === active ? 'is-active' : ''
									}
									onMouseEnter={ () => setActive( index ) }
									onClick={ () => choose( hit ) }
								>
									<span>{ hit.label }</span>
									<span className="oml-command-hint">
										{ hit.hint }
									</span>
								</button>
							</li>
						) ) }
						{ ! hits.length && (
							<li>
								<p className="oml-dash-note">
									{ __( 'Nothing matches.', 'ohmylms' ) }
								</p>
							</li>
						) }
					</ul>
					<button
						type="button"
						className="oml-dash-btn"
						onClick={ () => setOpen( false ) }
					>
						{ __( 'Close', 'ohmylms' ) }
					</button>
				</dialog>
			) }
		</>
	);
}
