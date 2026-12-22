import { Button, SelectControl } from '@wordpress/components';
import { useState } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { Link } from 'react-router-dom';
import { rememberCourse } from '../../lib/courseReturn';
import type { ResourceType } from './api';
import type { Activity, Unit } from './model';
import { QuickAdd } from './QuickAdd';
import { unitKey } from './reorder';
import { dragStyle, type DragState, type useDragMove } from './useDragMove';

import './KidsUnit.css';

const EDIT_ROUTES: Record< string, string > = {
	quiz: '/quizzes/',
	assignment: '/assignments/',
};

/**
 * One lesson or other activity as a step on the map.
 *
 * @param props          Component props.
 * @param props.item     Placement.
 * @param props.number   Step number the child sees.
 * @param props.items    Placements of the same unit, in order.
 * @param props.units    All units, to move the step to another one.
 * @param props.unit     Unit of the step.
 * @param props.course   Course ID, so editors can lead back here.
 * @param props.drag     Current pointer drag.
 * @param props.handle   Pointer handlers for dragging.
 * @param props.onMove   Moves the step; see `dropOn`.
 * @param props.onRename Saves a new lesson title; resolves to false when it fails.
 * @param props.onRemove Asks to take the step out of the course.
 */
function KidsStep( {
	item,
	number,
	items,
	units,
	unit,
	course,
	drag,
	handle,
	onMove,
	onRename,
	onRemove,
}: {
	item: Activity;
	number: number;
	items: Activity[];
	units: Unit[];
	unit: Unit;
	course: number;
	drag: DragState | null;
	handle: ReturnType< typeof useDragMove >[ 'handle' ];
	onMove: (
		source: string,
		target: string,
		after: boolean,
		control: string
	) => void;
	onRename: ( item: Activity, title: string ) => Promise< boolean >;
	onRemove: () => void;
} ) {
	// null while the title is not being edited.
	const [ title, setTitle ] = useState< string | null >( null );
	const [ saving, setSaving ] = useState( false );
	const name = item.name || String( item.content_id );
	const index = items.indexOf( item );
	const route = EDIT_ROUTES[ item.type ];
	const editLabel = sprintf(
		/* translators: %s: activity name. */
		__( 'Edit %s', 'ohmylms' ),
		name
	);

	async function rename() {
		const next = ( title ?? '' ).trim();
		if ( ! next || next === name ) {
			setTitle( null );
			return;
		}
		setSaving( true );
		if ( await onRename( item, next ) ) {
			setTitle( null );
		}
		setSaving( false );
	}

	return (
		<li
			className="oml-kids-builder-step"
			data-oml-drop={ item.id }
			tabIndex={ -1 }
			style={ dragStyle( drag, item.id ) }
		>
			<span
				className="oml-kids-builder-node"
				aria-hidden="true"
				title={ __( 'Drag to reorder', 'ohmylms' ) }
				{ ...handle( item.id ) }
			>
				{ number }
			</span>
			{ null === title ? (
				<span className="oml-kids-builder-name">
					{ 'lesson' === item.type && (
						<a
							href={ `post.php?post=${
								item.content_id
							}&action=edit&ohmylms_return=${ encodeURIComponent(
								`/course-edit/${ course }/outline`
							) }` }
							aria-label={ editLabel }
						>
							{ name }
						</a>
					) }
					{ route && (
						<Link
							to={ `${ route }${ item.content_id }` }
							aria-label={ editLabel }
							onClick={ () =>
								rememberCourse(
									course,
									item.type,
									item.content_id
								)
							}
						>
							{ name }
						</Link>
					) }
					{ 'lesson' !== item.type && ! route && name }
					{ 'lesson' === item.type && (
						<Button
							size="small"
							icon="edit"
							label={ sprintf(
								/* translators: %s: activity name. */
								__( 'Rename %s', 'ohmylms' ),
								name
							) }
							onClick={ () => setTitle( name ) }
						/>
					) }
				</span>
			) : (
				<form
					className="oml-kids-builder-name"
					onSubmit={ ( event ) => {
						event.preventDefault();
						void rename();
					} }
				>
					<input
						type="text"
						// eslint-disable-next-line jsx-a11y/no-autofocus -- Focus follows the author's Rename click.
						autoFocus
						aria-label={ __( 'Lesson title', 'ohmylms' ) }
						value={ title }
						maxLength={ 200 }
						readOnly={ saving }
						onChange={ ( event ) => setTitle( event.target.value ) }
						onKeyDown={ ( event ) => {
							if ( 'Escape' === event.key ) {
								setTitle( null );
							}
						} }
					/>
					<Button
						type="submit"
						size="small"
						variant="secondary"
						isBusy={ saving }
					>
						{ __( 'Save title', 'ohmylms' ) }
					</Button>
				</form>
			) }
			<span className="oml-kids-builder-tools">
				{ units.length > 1 && (
					<SelectControl< string >
						__nextHasNoMarginBottom
						hideLabelFromVision
						size="small"
						label={ sprintf(
							/* translators: %s: activity name. */
							__( 'Unit for %s', 'ohmylms' ),
							name
						) }
						value={ String( unit.id ) }
						data-oml-control="unit"
						options={ units.map( ( row ) => ( {
							value: String( row.id ),
							label: row.title || __( 'New unit', 'ohmylms' ),
						} ) ) }
						onChange={ ( value ) =>
							onMove( item.id, unitKey( value ), true, 'unit' )
						}
					/>
				) }
				<Button
					size="small"
					icon="arrow-up-alt2"
					label={ sprintf(
						/* translators: %s: activity name. */
						__( 'Move %s up', 'ohmylms' ),
						name
					) }
					disabled={ 0 === index }
					data-oml-control="up"
					onClick={ () =>
						onMove( item.id, items[ index - 1 ]!.id, false, 'up' )
					}
				/>
				<Button
					size="small"
					icon="arrow-down-alt2"
					label={ sprintf(
						/* translators: %s: activity name. */
						__( 'Move %s down', 'ohmylms' ),
						name
					) }
					disabled={ index === items.length - 1 }
					data-oml-control="down"
					onClick={ () =>
						onMove( item.id, items[ index + 1 ]!.id, true, 'down' )
					}
				/>
				<Button
					size="small"
					icon="no-alt"
					label={ sprintf(
						/* translators: %s: activity name. */
						__( 'Detach %s', 'ohmylms' ),
						name
					) }
					onClick={ onRemove }
				/>
			</span>
		</li>
	);
}

/**
 * One unit of a Kids course, drawn like the map the child sees and edited in place.
 *
 * @param props           Component props.
 * @param props.unit      Unit.
 * @param props.units     All units.
 * @param props.items     Placements of this unit, in order.
 * @param props.first     Step number of the unit's first placement.
 * @param props.course    Course ID.
 * @param props.drag      Current pointer drag.
 * @param props.handle    Pointer handlers for dragging.
 * @param props.onChange  Changes unit fields in the draft.
 * @param props.onReorder Moves a unit or step.
 * @param props.onRename  Saves a new lesson title.
 * @param props.onAdd     Opens the picker for existing resources.
 * @param props.onCreated Places a draft that Quick add just created.
 * @param props.onDelete  Asks to delete the unit.
 * @param props.onDetach  Asks to take a step out of the course.
 */
export function KidsUnit( {
	unit,
	units,
	items,
	first,
	course,
	drag,
	handle,
	onChange,
	onReorder,
	onRename,
	onAdd,
	onCreated,
	onDelete,
	onDetach,
}: {
	unit: Unit;
	units: Unit[];
	items: Activity[];
	first: number;
	course: number;
	drag: DragState | null;
	handle: ReturnType< typeof useDragMove >[ 'handle' ];
	onChange: ( patch: Partial< Unit > ) => void;
	onReorder: (
		source: string,
		target: string,
		after: boolean,
		control: string
	) => void;
	onRename: ( item: Activity, title: string ) => Promise< boolean >;
	onAdd: ( type: ResourceType ) => void;
	onCreated: (
		type: ResourceType,
		resource: { id: number; title: string }
	) => void;
	onDelete: () => void;
	onDetach: ( item: Activity ) => void;
} ) {
	const key = unitKey( unit.id );
	const at = units.indexOf( unit );
	const unitName = unit.title.trim() || __( 'New unit', 'ohmylms' );
	const neighbour = ( offset: number ) =>
		onReorder(
			key,
			unitKey( units[ at + offset ]!.id ),
			offset > 0,
			offset > 0 ? 'unit-down' : 'unit-up'
		);
	return (
		<section
			className="oml-kids-builder-unit"
			aria-label={ unitName }
			data-oml-drop={ key }
			tabIndex={ -1 }
			style={ dragStyle( drag, key ) }
		>
			<header className="oml-kids-builder-header">
				<span
					className="oml-kids-builder-grip"
					aria-hidden="true"
					title={ __( 'Drag to reorder', 'ohmylms' ) }
					{ ...handle( key ) }
				>
					⠿
				</span>
				<input
					type="text"
					aria-label={ __( 'Unit title', 'ohmylms' ) }
					placeholder={ __( 'Name this unit', 'ohmylms' ) }
					value={ unit.title }
					onChange={ ( event ) =>
						onChange( { title: event.target.value } )
					}
				/>
				<Button
					size="small"
					icon="arrow-up-alt2"
					label={ __( 'Move unit up', 'ohmylms' ) }
					disabled={ 0 === at }
					data-oml-control="unit-up"
					onClick={ () => neighbour( -1 ) }
				/>
				<Button
					size="small"
					icon="arrow-down-alt2"
					label={ __( 'Move unit down', 'ohmylms' ) }
					disabled={ at === units.length - 1 }
					data-oml-control="unit-down"
					onClick={ () => neighbour( 1 ) }
				/>
				<Button
					size="small"
					icon="trash"
					isDestructive
					label={ __( 'Delete unit', 'ohmylms' ) }
					onClick={ onDelete }
				/>
			</header>
			<ol className="oml-kids-builder-path">
				{ items.map( ( item, index ) => (
					<KidsStep
						key={ item.id }
						item={ item }
						number={ first + index }
						items={ items }
						units={ units }
						unit={ unit }
						course={ course }
						drag={ drag }
						handle={ handle }
						onMove={ onReorder }
						onRename={ onRename }
						onRemove={ () => onDetach( item ) }
					/>
				) ) }
			</ol>
			<QuickAdd unitName={ unitName } onCreated={ onCreated } />
			<div className="oml-kids-builder-existing">
				<span>{ __( 'Or add existing:', 'ohmylms' ) }</span>
				<Button
					size="small"
					variant="tertiary"
					icon="plus"
					aria-label={ __( 'Attach lesson to unit', 'ohmylms' ) }
					onClick={ () => onAdd( 'lesson' ) }
				>
					{ __( 'Lesson', 'ohmylms' ) }
				</Button>
				<Button
					size="small"
					variant="tertiary"
					icon="plus"
					aria-label={ __( 'Add quiz to unit', 'ohmylms' ) }
					onClick={ () => onAdd( 'quiz' ) }
				>
					{ __( 'Quiz', 'ohmylms' ) }
				</Button>
			</div>
		</section>
	);
}
