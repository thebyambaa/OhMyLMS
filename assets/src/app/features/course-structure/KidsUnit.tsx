import { Button, SelectControl } from '@wordpress/components';
import { useState } from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { Link } from 'react-router-dom';
import {
	KidsStepFace,
	KidsStepView,
	KidsUnitView,
} from '../../components/kids-map/KidsMapView';
import { rememberCourse } from '../../lib/courseReturn';
import { openEditor } from './kidsEditor';
import type { Activity, Unit } from './model';
import { unitKey } from './reorder';
import { dragStyle, type DragState, type useDragMove } from './useDragMove';

import './KidsUnit.css';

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
	// Lessons and quizzes are written in the block editor; assignments keep their own screen.
	const written = 'lesson' === item.type || 'quiz' === item.type;
	const route = 'assignment' === item.type ? '/assignments/' : null;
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

	const face = (
		<KidsStepFace
			mark={ number }
			name={ name }
			status={ __( 'Ready to start', 'ohmylms' ) }
		/>
	);
	// The child's map marks the first unfinished step; a new child starts at the first one.
	const current = 1 === number ? 'step' : undefined;
	return (
		<KidsStepView
			status="ready"
			data-oml-drop={ item.id }
			tabIndex={ -1 }
			style={ dragStyle( drag, item.id ) }
		>
			{ written && (
				<a
					href={ openEditor.url( item.content_id, course ) }
					aria-label={ editLabel }
					aria-current={ current }
					onClick={ ( event ) => {
						event.preventDefault();
						openEditor.open(
							openEditor.url( item.content_id, course )
						);
					} }
				>
					{ face }
				</a>
			) }
			{ route && (
				<Link
					to={ `${ route }${ item.content_id }` }
					aria-label={ editLabel }
					aria-current={ current }
					onClick={ () =>
						rememberCourse( course, item.type, item.content_id )
					}
				>
					{ face }
				</Link>
			) }
			{ ! written && ! route && <div>{ face }</div> }
			{ null !== title && (
				<form
					className="oml-kids-builder-rename"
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
				<span
					className="oml-kids-builder-grip"
					aria-hidden="true"
					title={ __( 'Drag to reorder', 'ohmylms' ) }
					{ ...handle( item.id ) }
				>
					⠿
				</span>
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
		</KidsStepView>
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
 * @param props.onAdd     Opens the Add pop-up for this unit.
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
	onAdd: () => void;
	onDelete: () => void;
	onDetach: ( item: Activity ) => void;
} ) {
	const key = unitKey( unit.id );
	const at = units.indexOf( unit );
	// The server names a course's first unit "Untitled"; show it as unnamed until the author names it.
	const unnamed = [ '', 'Untitled', __( 'Untitled', 'ohmylms' ) ].includes(
		unit.title.trim()
	);
	const unitName = unnamed ? __( 'New unit', 'ohmylms' ) : unit.title;
	const neighbour = ( offset: number ) =>
		onReorder(
			key,
			unitKey( units[ at + offset ]!.id ),
			offset > 0,
			offset > 0 ? 'unit-down' : 'unit-up'
		);
	return (
		<KidsUnitView
			aria-label={ unitName }
			{ ...{ 'data-oml-drop': key } }
			tabIndex={ -1 }
			style={ dragStyle( drag, key ) }
			header={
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
						value={ unnamed ? '' : unit.title }
						onChange={ ( event ) =>
							onChange( { title: event.target.value } )
						}
					/>
					<span className="oml-kids-builder-unit-tools">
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
					</span>
				</header>
			}
			footer={
				<div className="oml-kids-builder-add">
					<Button
						className="oml-kids-builder-plus"
						label={ sprintf(
							/* translators: %s: unit name. */
							__( 'Add a lesson or quiz to %s', 'ohmylms' ),
							unitName
						) }
						onClick={ onAdd }
					>
						+
					</Button>
				</div>
			}
		>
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
		</KidsUnitView>
	);
}
